import { chromium } from "playwright";
import { cp, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const root = await mkdtemp(join(tmpdir(), "cleanerlinks-update-"));
const app = join(root, "CleanerLinks.app");
const relative = "Contents/Resources/Chromium";
const folder = join(app, relative);
const manifest = join(folder, "manifest.json");
let browser;
try {
  await cp("extension", folder, { recursive: true });
  const latest = JSON.parse(await readFile(manifest, "utf8"));
  await cp(app, app + ".next", { recursive: true });
  await writeFile(manifest, JSON.stringify({ ...latest, version: "0.0.1" }));
  browser = await chromium.launchPersistentContext(join(root, "profile"), {
    channel: process.argv[2] || "chromium",
    ignoreDefaultArgs: ["--disable-extensions"],
    args: ["--load-extension=" + folder],
  });
  const worker =
    browser.serviceWorkers()[0] ||
    (await browser.waitForEvent("serviceworker"));

  const origin = new URL(worker.url()).host;
  if (process.argv[2] !== "msedge") {
    const settings = await browser.newPage();
    await settings.goto("chrome://extensions");
    const mode = settings.locator("#devMode");
    if ((await mode.getAttribute("aria-checked")) !== "true")
      await mode.click();
    await settings.close();
  }
  assert.equal(origin, "loojdigpgjahibhdmcgaamonpidajebe");
  await worker.evaluate(() =>
    chrome.storage.local.set({ dashboard: "https://manage.example.org" }),
  );
  const options = await browser.newPage();
  await options.goto("chrome-extension://" + origin + "/options.html");
  await rename(app, app + ".previous");
  await rename(app + ".next", app);
  assert.equal(
    await worker.evaluate(
      async () =>
        (
          await (
            await fetch(chrome.runtime.getURL("manifest.json"), {
              cache: "no-store",
            })
          ).json()
        ).version,
    ),
    latest.version,
  );
  await worker.evaluate(() => checkLocalVersion());
  assert.equal(
    await worker.evaluate(() => chrome.runtime.getManifest().version),
    "0.0.1",
  );
  await options.close();
  const next = browser.waitForEvent("serviceworker", {
    predicate: (w) => w.url() === worker.url(),
    timeout: 10000,
  });
  await worker.evaluate(() =>
    chrome.alarms.create("check-bundled-version", { when: Date.now() + 500 }),
  );
  const reloaded = await next;
  assert.equal(
    await reloaded.evaluate(() => chrome.runtime.getManifest().version),
    latest.version,
  );
  assert.equal(
    await reloaded.evaluate(
      async () => (await chrome.storage.local.get("dashboard")).dashboard,
    ),
    "https://manage.example.org",
  );
  console.log(
    "Reloaded the bundled extension after replacement and preserved the dashboard.",
  );
} finally {
  await browser?.close();
  await rm(root, { recursive: true, force: true });
}
