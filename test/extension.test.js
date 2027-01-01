import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
for (const runtime of ["chrome", "browser"]) {
  test(
    runtime +
      " Safari fallback only shares a draft with a selected HTTPS dashboard",
    async () => {
      const fields = {},
        opened = [],
        stored = [];
      const url = "https://example.com/a?b=1#part";
      const api = {
        tabs: {
          query: async () => [{ url }],
          create: async (opts) => opened.push(opts.url),
        },
        storage: {
          local: {
            get: async () => ({}),
            set: async (data) => stored.push(data.dashboard),
          },
        },
      };
      await runInNewContext(readFileSync("safari/popup.js", "utf8"), {
        URL,
        [runtime]: api,
        window: { close() {} },
        document: { querySelector: (key) => (fields[key] ??= {}) },
      });
      const submit = () => fields.form.onsubmit({ preventDefault() {} });
      fields.input.value = "http://manage.example.org";
      await submit();
      assert.deepEqual(opened, []);
      fields.input.value = "https://manage.example.org";
      await submit();
      assert.deepEqual(stored, [fields.input.value]);
      assert.deepEqual(opened, [
        fields.input.value + "/#url=" + encodeURIComponent(url),
      ]);
    },
  );
}
import { createHash } from "node:crypto";
import { shorten } from "../extension/shorten.js";
import { extensionOrigin } from "../src/extension.js";
test("unpacked extension ID matches the only trusted Chromium origin", () => {
  const { key } = JSON.parse(readFileSync("extension/manifest.json"));
  const id = createHash("sha256")
    .update(Buffer.from(key, "base64"))
    .digest("hex")
    .slice(0, 32)
    .replace(/./g, (x) => String.fromCharCode(97 + parseInt(x, 16)));
  assert.equal(extensionOrigin, "chrome-extension://" + id);
});
test("one-click shortening preserves the whole URL and never follows redirects", async () => {
  const base = "https://manage.example.org",
    url = "https://example.net/docs?a=2#part";
  let calls = 0;
  const result = await shorten(base, url, async (endpoint, options) => {
    calls++;
    assert.equal(endpoint, base + "/api/links");
    assert.equal(options.credentials, "include");
    assert.equal(options.redirect, "error");
    assert.deepEqual(JSON.parse(options.body), { url });
    return Response.json({ short: "https://go.example.org/AbC" });
  });
  assert.equal(calls, 1);
  assert.equal(result, "https://go.example.org/AbC");
  assert.equal(
    await shorten(base, url, async () => new Response(null, { status: 401 })),
    null,
  );
  await assert.rejects(
    shorten(base, url, async () =>
      Response.json({ short: "javascript:alert(1)" }),
    ),
  );
  for (const value of [
    "chrome://settings",
    "file:///tmp/test",
    "https://a:b@example.org",
    base + "/callback",
    "https://example.org/?code=x&state=y",
    "https://example.org/#access_token=x",
  ]) {
    await assert.rejects(
      shorten(base, value, () => {
        calls++;
      }),
    );
  }
  assert.equal(calls, 1);
});
