// WebKit popup integration test. Safari's signed extension host is unavailable
// here, so provide deterministic test doubles for its permissions and clipboard.
import assert from "node:assert/strict";
import { webkit } from "playwright";
import { resolve } from "node:path";
const browser = await webkit.launch();
try {
  const page = await browser.newPage();
  const base = "https://extension.example.org";
  const dashboard = "https://manage.example.org";
  const short = "https://go.example.org/AbCD1234";
  const target = "https://example.org/article?a=1#heading";
  const access = "safari_" + "x".repeat(43);
  const code = "pair_" + "z".repeat(43);
  const errors = [];
  page.setDefaultTimeout(5000);
  page.on("pageerror", (err) => errors.push(err.message));
  let created = 0;
  await page.addInitScript(
    ({ target }) => {
      window.browser = {
        tabs: { query: async () => [{ url: target }] },
        storage: {
          local: {
            get: async () => JSON.parse(localStorage.state || "{}"),
            set: async (value) => (localStorage.state = JSON.stringify(value)),
            remove: async () => localStorage.clear(),
          },
        },
        permissions: {
          contains: async () => true,
          request: async () => true,
          remove: async () => true,
        },
        runtime: { openOptionsPage() {} },
      };
      Object.defineProperty(navigator, "clipboard", {
        value: {
          async write(items) {
            if (sessionStorage.block) throw Error("blocked");
            const blob = await items[0].getType("text/plain");
            sessionStorage.copied = await blob.text();
          },
          async writeText(text) {
            if (sessionStorage.block) throw Error("blocked");
            sessionStorage.copied = text;
          },
        },
      });
      document.execCommand = () => false;
    },
    { target },
  );
  await page.route("**/*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === base)
      return route.fulfill({
        path: resolve(process.env.SAFARI_DIR || "safari", "." + url.pathname),
      });
    assert.equal(url.origin, dashboard);
    const headers = {
      "Access-Control-Allow-Origin": base,
      "Access-Control-Allow-Methods": "POST",
      "Access-Control-Allow-Headers": "authorization, content-type",
    };
    if (req.method() === "OPTIONS")
      return route.fulfill({ headers, status: 204 });
    assert.equal(req.method(), "POST");
    const pair = url.pathname === "/api/safari/pair";
    assert.equal(
      req.headers().authorization,
      "Bearer " + (pair ? code : access),
    );
    if (!pair) {
      assert.equal(url.pathname, "/api/links");
      assert.deepEqual(req.postDataJSON(), { url: target });
      created++;
    }
    await route.fulfill({ headers, json: pair ? { access } : { short } });
  });
  await page.goto(base + "/popup.html");
  await page
    .locator("#code")
    .fill("CL1." + Buffer.from(dashboard).toString("base64") + "." + code);
  await page.locator("#pair").click();
  await page.getByText(/^Paired with/).waitFor();
  assert.equal(created, 0);
  await page.reload();
  await page.getByText("Copied to clipboard").waitFor();
  assert.equal(await page.evaluate(() => sessionStorage.copied), short);
  assert.equal(created, 1);
  assert.equal(page.context().pages().length, 1);
  await page.evaluate(() => {
    sessionStorage.block = "1";
    delete sessionStorage.copied;
  });
  await page.reload();
  await page.locator("#copy").waitFor();
  assert.equal(await page.locator("#result").inputValue(), short);
  await page.evaluate(() => delete sessionStorage.block);
  await page.locator("#copy").click();
  await page.getByText("Copied to clipboard").waitFor();
  assert.equal(created, 2);
  assert.equal(await page.evaluate(() => sessionStorage.copied), short);
  assert.deepEqual(errors, []);
  console.log(
    "WebKit passed pairing, automatic clipboard handoff, no new tabs and copy retry without duplicate creation.",
  );
} finally {
  await browser.close();
}
