import { createRemoteJWKSet, jwtVerify, base64url } from "jose";
export const SESSION_SECONDS = 365 * 86400;
export const random = () =>
  base64url.encode(crypto.getRandomValues(new Uint8Array(32)));
export const digest = async (s) =>
  base64url.encode(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
  );
export function check(ok, status = 400, message = "Invalid request") {
  if (!ok) throw Response.json({ error: message }, { status });
}
export const cookie = (name, v, t) =>
  "__Host-" +
  name +
  "=" +
  v +
  "; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=" +
  t;
export const read = (r, name) =>
  (r.headers.get("Cookie") || "")
    .split(/; */)
    .find((x) => x.startsWith("__Host-" + name + "="))
    ?.split("=")[1];
export const go = (location, c) =>
  new Response(null, {
    status: 302,
    headers: { location, ...(c ? { "set-cookie": c } : {}) },
  });
async function remote(url, opts) {
  check(new URL(url).protocol === "https:");
  const r = await fetch(url, {
    ...opts,
    redirect: "manual",
    signal: AbortSignal.timeout(8000),
  });
  check(r.ok, 502, "Identity provider unavailable");
  return r.json();
}
export async function auth(r, e, u, q) {
  const cfg = JSON.parse(e.PROVIDERS || "{}");
  const callback = e.ORIGIN + "/callback";
  const start = u.pathname === "/login";
  let provider = u.searchParams.get("provider"),
    flow;
  if (!start) {
    const state = u.searchParams.get("state");
    check(
      state && state === read(r, "flow"),
      403,
      "Sign-in cookie missing or replaced. Start a new sign-in.",
    );
    flow = await q(
      "DELETE FROM flows WHERE state=? AND expires>unixepoch() RETURNING *",
      state,
    ).first();
    check(flow, 403, "Sign-in expired or already used. Start a new sign-in.");
    provider = flow.provider;
  }
  check(Object.hasOwn(cfg, provider));
  const { issuer, id, secret } = cfg[provider];
  const meta = await remote(
    issuer.replace(/\/$/, "") + "/.well-known/openid-configuration",
  );
  check(
    meta.issuer === issuer &&
      [meta.jwks_uri, meta.authorization_endpoint, meta.token_endpoint].every(
        (x) => new URL(x).protocol === "https:",
      ),
  );
  if (start) {
    const state = random(),
      nonce = random(),
      verifier = random();
    await q("DELETE FROM flows WHERE expires<=unixepoch()").run();
    await q(
      "INSERT INTO flows VALUES(?,?,?,?,unixepoch()+300)",
      state,
      verifier,
      nonce,
      provider,
    ).run();
    const url = new URL(meta.authorization_endpoint);
    for (const [k, v] of Object.entries({
      client_id: id,
      redirect_uri: callback,
      response_type: "code",
      scope: "openid profile email",
      state,
      nonce,
      code_challenge: await digest(verifier),
      code_challenge_method: "S256",
    }))
      url.searchParams.set(k, v);
    return go(url.href, cookie("flow", state, 300));
  }
  const code = u.searchParams.get("code");
  check(code);
  const token = await remote(meta.token_endpoint, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: id,
      client_secret: secret,
      code_verifier: flow.verifier,
      redirect_uri: callback,
    }),
  });
  const { payload: p } = await jwtVerify(
    token.id_token,
    createRemoteJWKSet(new URL(meta.jwks_uri)),
    {
      issuer,
      audience: id,
      algorithms: ["RS256", "ES256"],
      requiredClaims: ["sub", "exp", "iat"],
      maxTokenAge: 600,
    },
  );
  // jwtVerify already requires the configured client in aud, including array claims.
  const audiences = Array.isArray(p.aud) ? p.aud : [p.aud];
  check(
    p.azp === undefined ? audiences.length === 1 : p.azp === id,
    403,
    "Unexpected authorized client.",
  );
  check(
    p.nonce === flow.nonce,
    403,
    "Sign-in nonce mismatch. Start a new sign-in.",
  );
  check(typeof p.sub === "string" && p.sub, 403, "Missing account identifier.");
  const user = await q(
    "INSERT INTO users(issuer,subject,name) VALUES(?,?,?) ON CONFLICT(issuer,subject) DO UPDATE SET name=excluded.name RETURNING *",
    issuer,
    p.sub,
    String(p.email || p.name || p.sub).slice(0, 200),
  ).first();
  check(
    user.role !== "blocked",
    403,
    "Contact your administrator about access.",
  );
  const pending = user.role === "pending";
  const key = await createSession(q, user.id, pending);
  return go("/", cookie("session", key, pending ? 600 : SESSION_SECONDS));
}

export async function createSession(q, uid, pending = false) {
  const key = random();
  await q("DELETE FROM sessions WHERE expires<=unixepoch()").run();
  await q(
    "INSERT INTO sessions(hash,uid,expires,kind) VALUES(?,?,unixepoch()+?,?)",
    await digest(key),
    uid,
    pending ? 600 : SESSION_SECONDS,
    pending ? "pending" : "session",
  ).run();
  return key;
}
