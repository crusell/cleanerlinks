import { Miniflare, Response as MockResponse } from "miniflare";
import { readFileSync } from "node:fs";
import { random, digest } from "../src/auth.js";
import assert from "node:assert/strict";
import { chromium } from "playwright";
const admin = "https://manage.go.example.net",
  pub = "https://go.example.net";
const mf = new Miniflare({
  modules: true,
  scriptPath: ".wrangler/smoke/index.js",
  compatibilityDate: "2026-06-01",
  d1Databases: ["DB"],
  outboundService: async (request) => {
    const issuer = "https://id.example.org";
    if (request.url !== issuer + "/.well-known/openid-configuration")
      return new MockResponse(null, { status: 404 });
    return new MockResponse(
      JSON.stringify({
        issuer,
        authorization_endpoint: issuer + "/authorize",
        token_endpoint: issuer + "/token",
        jwks_uri: issuer + "/keys",
      }),
    );
  },
  bindings: {
    PROVIDERS: JSON.stringify({
      Test: { issuer: "https://id.example.org", id: "client", secret: "fake" },
    }),
    ORIGIN: admin,
    DOMAINS: "go.example.net",
    PEPPER: random(),
  },
  ratelimits: {
    LIMIT: { namespace_id: "1001", simple: { limit: 15, period: 60 } },
  },
});
let browser;
try {
  const db = await mf.getD1Database("DB");
  await db.exec(readFileSync("migrations/0001.sql", "utf8"));
  for (const sql of readFileSync("migrations/0002.sql", "utf8").split(";"))
    if (sql.trim()) await db.prepare(sql).run();
  await db.exec("INSERT INTO users(id,role) VALUES(1,'admin')");
  const session = random();
  await db
    .prepare("INSERT INTO sessions VALUES(?,1,unixepoch()+500,'session')")
    .bind(await digest(session))
    .run();
  const send = (url, options = {}) =>
    mf.dispatchFetch(url, { redirect: "manual", ...options });
  const login = await send(admin + "/login?provider=Test");
  assert.equal(login.status, 302);
  assert.equal(
    new URL(login.headers.get("location")).origin,
    "https://id.example.org",
  );
  const result = await send(admin + "/api/links", {
    method: "POST",
    headers: {
      cookie: "__Host-session=" + session,
      origin: admin,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      slug: "test",
      url: "https://example.com",
      password: "example-password",
    }),
  });
  assert.equal(result.status, 200, await result.text());
  const unlock = (password) =>
    send(pub + "/test", {
      method: "POST",
      headers: { origin: pub },
      body: "password=" + password,
    });
  assert.equal((await unlock("bad")).status, 403);
  const success = await unlock("example-password");
  assert.equal(success.status, 303);
  assert.equal(success.headers.get("set-cookie"), null);
  console.log("Worker runtime, D1 and protected redirects passed");
  browser = await chromium.launch(
    process.env.CHROME ? { channel: "chrome" } : {},
  );
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page
    .context()
    .addCookies([
      { name: "__Host-session", value: session, url: admin, secure: true },
    ]);
  await page.route("**/*", async (route) => {
    const req = route.request(),
      u = new URL(req.url());
    if (u.origin !== admin) return route.abort();
    if (!u.pathname.startsWith("/api/"))
      return route.fulfill({
        path: "public" + (u.pathname === "/" ? "/index.html" : u.pathname),
      });
    const resp = await send(req.url(), {
      method: req.method(),
      headers: await req.allHeaders(),
      body: req.postData() || undefined,
    });
    await route.fulfill({
      status: resp.status,
      headers: resp.headers.has("set-cookie")
        ? { "set-cookie": resp.headers.get("set-cookie") }
        : {},
      body: await resp.text(),
      contentType: "application/json",
    });
  });
  page.setDefaultTimeout(5000);
  await page.goto(admin + "/#url=https%3A%2F%2Fexample.org");
  await page.getByText("Create link", { exact: true }).click();
  await page.getByText("https://example.org/", { exact: true }).waitFor();
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  const renewed = (await page.context().cookies(admin)).find(
    (c) => c.name === "__Host-session",
  );
  assert.ok(
    renewed.httpOnly &&
      renewed.secure &&
      renewed.expires > Date.now() / 1000 + 364 * 86400,
  );
  await page.selectOption("#filter", "protected");
  await page
    .getByText("https://example.org/", { exact: true })
    .waitFor({ state: "detached" });
  await page.getByText("Protected", { exact: true }).last().waitFor();
  await page.selectOption("#filter", "");
  await page.getByText("https://example.org/", { exact: true }).waitFor();
  {
    await page.setViewportSize({ width: 1320, height: 920 });

    await page.emulateMedia({ colorScheme: "dark" });
    await page.getByRole("button", { name: "New link" }).click();

    await page.getByRole("textbox", { name: "Destination" }).waitFor();
    await page.getByRole("button", { name: "Close" }).click();
  }
  await page.getByText("Got it", { exact: true }).click();
  await page.locator("#welcome").waitFor({ state: "detached" });
  await page.reload();
  await page.getByRole("button", { name: "API", exact: true }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Pair Safari" }).click();
  const pairing = await page
    .getByLabel("Pairing code", { exact: true })
    .inputValue();
  const code = pairing.split(".")[2];
  const redeem = () =>
    send(admin + "/api/safari/pair", {
      method: "POST",
      headers: { Authorization: "Bearer " + code },
    });
  const paired = await redeem();
  assert.equal(paired.status, 200);
  assert.equal((await redeem()).status, 401);
  const { access } = await paired.json();
  const create = () =>
    send(admin + "/api/links", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + access,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ url: "https://example.org/safari" }),
    });
  assert.equal((await create()).status, 200);
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "API", exact: true }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Disconnect Safari" }).click();
  await page.locator("dialog").waitFor({ state: "hidden" });
  assert.equal((await create()).status, 401);
  console.log("Dashboard Safari pairing, creation and revocation passed");
  await page.getByText("People", { exact: true }).click();
  assert.equal(await page.locator("#welcome").count(), 0);
  await page.getByText("People", { exact: true }).last().waitFor();
  await db.exec("UPDATE users SET role='pending' WHERE id=1");
  await db.exec(
    "UPDATE sessions SET kind='pending',expires=unixepoch()+600 WHERE uid=1",
  );
  await page.reload();
  const sql = await page.getByText(/^INSERT INTO setup_proofs/).innerText();
  assert.match(sql, /^INSERT INTO setup_proofs/);
  await db.prepare(sql).run();
  await page.getByRole("button", { name: "Verify ownership" }).click();
  await page.getByRole("button", { name: "People" }).waitFor();
  console.log("First-admin browser verification passed");
  assert.deepEqual(errors, []);
  console.log("Mobile dashboard, extension draft and link creation passed");
} finally {
  await browser?.close();
  await mf.dispose();
}
