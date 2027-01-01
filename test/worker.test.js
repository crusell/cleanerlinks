import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "../src/index.js";
import { digest, random } from "../src/auth.js";
import { normalize } from "../src/link.js";
const db = new DatabaseSync(":memory:");
db.exec(readFileSync("migrations/0001.sql", "utf8"));
db.exec(readFileSync("migrations/0002.sql", "utf8"));
const DB = {
  prepare(sql) {
    const stmt = db.prepare(sql);
    let args = [];
    return {
      bind(...values) {
        args = values;
        return this;
      },
      first: () => stmt.get(...args) ?? null,
      all: () => ({ results: stmt.all(...args) }),
      run: () => stmt.run(...args),
    };
  },
  batch: (stmts) => stmts.map((s) => s.run()),
};
const events = [],
  ORIGIN = "https://manage.go.example.net";
const env = {
  ORIGIN,
  DB,
  DOMAINS: "go.example.net",
  PEPPER: random(),
  LIMIT: { limit: () => ({ success: true }) },
  STATS: { writeDataPoint: (x) => events.push(x) },
};
const owner = random(),
  other = random();
for (const [i, key] of [owner, other].entries()) {
  db.prepare("INSERT INTO users(id,role) VALUES(?,?)").run(
    i + 1,
    i ? "member" : "admin",
  );
  db.prepare("INSERT INTO sessions VALUES(?,?,unixepoch()+800,'session')").run(
    await digest(key),
    i + 1,
  );
}
const call = (url, options = {}) =>
  worker.fetch(new Request(url, options), env);
function api(path, method = "GET", data, session = owner, origin = ORIGIN) {
  const body = JSON.stringify(data);
  return call(ORIGIN + "/api/" + path, {
    method,
    body,
    headers: {
      Origin: origin,
      Cookie: "__Host-session=" + session,
      "Content-Type": "application/json",
      "Content-Length": String(body?.length || 0),
    },
  });
}
test("rejects unsafe destinations and ambiguous paths", () => {
  for (const url of [
    "javascript:1",
    "https://x:y@a.com",
    "https://go.example.net/a",
    "data:,abc",
  ])
    assert.throws(() => normalize({ url }, ["go.example.net"]));
  for (const slug of ["..", "a/b", "a?b"])
    assert.throws(() => normalize({ url: "https://example.org", slug }, ["x"]));
});
test("public redirect is cookie-free and only emits link ID and count", async () => {
  const data = { url: "https://example.com/", slug: "AbC" };
  assert.equal(
    (await api("links", "POST", data, owner, "https://evil.test")).status,
    403,
  );
  assert.equal((await api("links", "POST", data, "")).status, 401);
  const { id, short } = await (await api("links", "POST", data)).json();
  assert.equal((await api("links", "POST", data)).status, 409);
  assert.equal(
    (await api("links/" + id, "DELETE", undefined, other)).status,
    404,
  );
  const r = await call(short + "?secret=1");
  assert.equal(r.status, 302);
  assert.equal(r.headers.get("location"), data.url);
  assert.equal(r.headers.get("set-cookie"), null);
  assert.deepEqual(events, [{ indexes: [String(id)], doubles: [1] }]);
  assert.equal((await call(short.toLowerCase())).status, 404);
  assert.equal((await call(short, { method: "HEAD" })).status, 302);
  assert.equal(events.length, 1);
  for (const change of [{ expires: 1 }, { active: false }]) {
    await api("links/" + id, "PUT", { ...data, ...change });
    assert.equal((await call(short)).status, 404);
  }
});
test("personal keys cannot be replayed as privileged cookies", async () => {
  const { key } = await (await api("key", "POST")).json();
  const use = (path) =>
    call(ORIGIN + "/api/" + path, {
      headers: { Authorization: "Bearer " + key },
    });
  assert.equal((await use("links")).status, 200);
  assert.equal((await use("users")).status, 404);
  assert.equal(
    (await api("users", "GET", undefined, "api:" + key)).status,
    401,
  );
  await api("key", "DELETE");
  assert.equal((await use("links")).status, 401);
});
test("OIDC rejects an unbound callback", async () =>
  assert.equal((await call(ORIGIN + "/callback?state=x")).status, 403));
test("OIDC binds state, PKCE and signed claims, requires approval and prevents replay", async (t) => {
  const { generateKeyPair, exportJWK, SignJWT } = await import("jose");
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const issuer = "https://id.example.org";
  env.PROVIDERS = JSON.stringify({
    Pocket: { issuer, id: "client", secret: "test" },
  });
  let nonce,
    challenge,
    audience = "client",
    azp;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    const path = new URL(url).pathname;
    if (path === "/keys")
      return Response.json({ keys: [await exportJWK(publicKey)] });
    if (path === "/token") {
      assert.equal(await digest(opts.body.get("code_verifier")), challenge);
      const id_token = await new SignJWT({
        nonce,
        azp,
        email: "test@example.org",
      })
        .setProtectedHeader({ alg: "RS256" })
        .setIssuer(issuer)
        .setAudience(audience)
        .setSubject("u1")
        .setIssuedAt()
        .setExpirationTime("5m")
        .sign(privateKey);
      return Response.json({ id_token });
    }
    return Response.json({
      issuer,
      authorization_endpoint: issuer + "/authorize",
      token_endpoint: issuer + "/token",
      jwks_uri: issuer + "/keys",
    });
  });
  async function login() {
    const res = await call(ORIGIN + "/login?provider=Pocket");
    const params = new URL(res.headers.get("location")).searchParams;
    nonce = params.get("nonce");
    challenge = params.get("code_challenge");
    const callback = () =>
      call(ORIGIN + "/callback?code=example&state=" + params.get("state"), {
        headers: { cookie: res.headers.get("set-cookie").split(";")[0] },
      });
    const result = await callback();
    assert.equal((await callback()).status, 403);
    return result;
  }
  const waiting = await login();
  assert.equal(waiting.status, 302);
  const pendingCookie = waiting.headers
    .get("set-cookie")
    .split(";")[0]
    .split("=")[1];
  const pending = await (
    await api("me", "GET", undefined, pendingCookie)
  ).json();
  assert.equal(pending.pending.command, null);
  assert.equal(
    (await api("links", "GET", undefined, pendingCookie)).status,
    401,
  );
  db.exec("UPDATE users SET role='member' WHERE subject='u1'");
  audience = ["client", "other"];
  assert.equal((await login()).status, 403);
  audience = ["client"];
  azp = "other";
  assert.equal((await login()).status, 403);
  azp = undefined;
  const result = await login();
  assert.equal(result.status, 302);
  assert.match(
    result.headers.get("set-cookie"),
    /^__Host-session=.*Secure; HttpOnly; SameSite=Lax/,
  );
});
test("first admin requires a live, single-use, browser-bound D1 proof", async () => {
  db.exec(
    "UPDATE users SET role='member'; INSERT INTO users(id,role) VALUES(50,'pending'),(51,'pending')",
  );
  const seed = async (uid) => {
    const key = random();
    db.prepare(
      "INSERT INTO sessions VALUES(?,?,unixepoch()+600,'pending')",
    ).run(await digest(key), uid);
    return key;
  };
  const command = async (key) =>
    (await (await api("me", "GET", undefined, key)).json()).pending.command;
  const verify = (key) => api("setup", "POST", undefined, key);
  const first = await seed(50),
    second = await seed(51),
    another = await seed(50),
    expired = await seed(51);
  assert.equal((await verify(first)).status, 403);
  db.exec(await command(expired));
  db.prepare("UPDATE sessions SET expires=0 WHERE hash=?").run(
    await digest(expired),
  );
  assert.equal((await verify(expired)).status, 401);
  db.exec(await command(first));
  assert.equal((await verify(another)).status, 403);
  assert.equal((await verify(second)).status, 403);
  db.exec(await command(second));
  const result = await verify(first);
  assert.equal(result.status, 200);
  const key = result.headers.get("set-cookie").split(";")[0].split("=")[1];
  assert.notEqual(key, first);
  assert.equal((await verify(first)).status, 401);
  assert.equal((await verify(second)).status, 403);
  assert.equal(await command(second), null);
  assert.equal((await api("users", "GET", undefined, key)).status, 200);
  assert.equal((await api("welcome", "POST", undefined, key)).status, 200);
  assert.equal(
    (await (await api("me", "GET", undefined, key)).json()).me.welcomed,
    1,
  );
});
test("approved sessions upgrade, survive months, renew, and respect logout and expiry", async () => {
  const key = random(),
    hash = await digest(key);
  db.prepare("INSERT INTO sessions VALUES(?,2,unixepoch()+3600,'session')").run(
    hash,
  );
  const open = () => api("me", "GET", undefined, key);
  const upgraded = await open();
  assert.match(
    upgraded.headers.get("set-cookie"),
    /Secure; HttpOnly; SameSite=Lax; Path=\/; Max-Age=31536000/,
  );
  assert.equal((await open()).headers.get("set-cookie"), null);
  db.prepare("UPDATE sessions SET expires=expires-180*86400 WHERE hash=?").run(
    hash,
  );
  const back = await open();
  assert.equal((await back.json()).me.id, 2);
  assert.match(back.headers.get("set-cookie"), /Max-Age=31536000/);
  assert.ok(
    db
      .prepare(
        "SELECT expires-unixepoch() AS remaining FROM sessions WHERE hash=?",
      )
      .get(hash).remaining >
      364 * 86400,
  );
  await api("logout", "POST", undefined, key);
  assert.equal((await (await open()).json()).me, null);
  db.prepare("INSERT INTO sessions VALUES(?,2,unixepoch()-1,'session')").run(
    hash,
  );
  const stale = await open();
  assert.equal(stale.headers.has("set-cookie"), false);
  assert.equal((await stale.json()).me, null);
});
test("only the pinned extension can create basic links with a live session", async () => {
  const { extensionOrigin } = await import("../src/extension.js");
  const url = "https://example.org/current";
  const create = (body, key = other, origin = extensionOrigin) =>
    api("links", "POST", body, key, origin);
  assert.equal((await create({ url }, "missing")).status, 401);
  assert.equal(
    (
      await create(
        { url },
        other,
        "chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      )
    ).status,
    403,
  );
  assert.equal((await create({ url, slug: "chosen" })).status, 403);
  assert.equal(
    (await api("key", "POST", {}, other, extensionOrigin)).status,
    403,
  );
  const r = await create({ url });
  assert.equal(r.status, 200);
  assert.match(r.headers.get("set-cookie"), /Max-Age=31536000/);
  const { id, short } = await r.json();
  assert.equal((await call(short)).headers.get("location"), url);
  assert.equal(
    (await api("links/" + id, "DELETE", undefined, other, extensionOrigin))
      .status,
    403,
  );
});
test("Safari pairing is single-use, URL-only, revocable and separate from API keys", async () => {
  const request = (key, path, method = "POST", body) =>
    call(ORIGIN + "/api/" + path, {
      method,
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  const issue = async () => {
    const r = await api("safari", "POST", undefined, other);
    assert.equal(r.status, 200);
    return (await r.json()).code.split(".")[2];
  };
  const redeem = (code) => request(code, "safari/pair");
  const code = await issue();
  const { access } = await (await redeem(code)).json();
  assert.match(access, /^safari_[\w-]{43}$/);
  assert.equal((await redeem(code)).status, 401);
  const url = "https://example.org/page";
  const send = () => request(access, "links", "POST", { url });
  const response = await send();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("set-cookie"), null);
  const { id, short } = await response.json();
  assert.equal((await call(short)).headers.get("location"), url);
  assert.equal(
    (await request(access, "links", "POST", { url, password: "test-password" }))
      .status,
    403,
  );
  for (const [path, m] of [
    ["users", "GET"],
    ["links", "GET"],
    ["me", "GET"],
    ["links/" + id, "DELETE"],
    ["links/" + id + "/stats", "GET"],
    ["key", "POST"],
    ["safari", "POST"],
  ])
    assert.equal((await request(access, path, m)).status, 403);
  const { key } = await (await api("key", "POST", undefined, other)).json();
  assert.equal((await send()).status, 200);
  assert.equal((await api("safari", "DELETE", undefined, other)).status, 200);
  assert.equal((await send()).status, 401);
  assert.equal((await request(key, "links", "GET")).status, 200);
  const expired = await issue();
  db.exec("UPDATE sessions SET expires=0 WHERE kind='pair'");
  assert.equal((await redeem(expired)).status, 401);
});
