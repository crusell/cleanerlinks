import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
import { parsePairing, exchange, createLink } from "../safari/client.js";
test("Safari pairs to HTTPS and creates only one link without cookies", async () => {
  const origin = "https://manage.example.net";
  const code = "pair_" + "a".repeat(43);
  const access = "safari_" + "b".repeat(43);
  const pairing = parsePairing("CL1." + btoa(origin) + "." + code);
  assert.throws(() =>
    parsePairing("CL1." + btoa("http://insecure.example.net") + "." + code),
  );
  assert.throws(() => parsePairing("CL1." + btoa(origin) + ".BAD"));
  const pair = await exchange(pairing, async (url, o) => {
    assert.equal(url, origin + "/api/safari/pair");
    assert.equal(o.credentials, "omit");
    assert.equal(o.headers.Authorization, "Bearer " + code);
    return Response.json({ access });
  });
  let count = 0;
  const current = "https://example.net/docs?x=3#part";
  const result = await createLink(pair, current, async (url, o) => {
    count++;
    assert.equal(url, origin + "/api/links");
    assert.equal(o.credentials, "omit");
    assert.equal(o.redirect, "error");
    assert.equal(o.headers.Authorization, "Bearer " + access);
    assert.deepEqual(JSON.parse(o.body), { url: current });
    return Response.json({ short: "https://go.example.net/result" });
  });
  assert.equal(count, 1);
  assert.equal(result, "https://go.example.net/result");
  assert.equal(
    await createLink(
      pair,
      current,
      async () => new Response(null, { status: 401 }),
    ),
    null,
  );
  await assert.rejects(
    createLink(pair, origin, () => {
      count++;
    }),
  );
  assert.equal(count, 1);
});
