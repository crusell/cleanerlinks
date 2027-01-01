import { auth, check, digest, random, cookie, read } from "./auth.js";
import { normalize } from "./link.js";
const json = Response.json.bind(Response);
const enc = (s) => new TextEncoder().encode(s);
async function readBody(r, max) {
  check(r.body);
  const reader = r.body.getReader();
  const bytes = new Uint8Array(max);
  let length = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    check(length + value.length <= max, 413);
    bytes.set(value, length);
    length += value.length;
  }
  return new TextDecoder().decode(bytes.subarray(0, length));
}
async function hash(password, pepper, salt = random()) {
  check(
    pepper && typeof password === "string" && password.length <= 256,
    400,
    "Check password and server configuration",
  );
  const key = await crypto.subtle.importKey(
    "raw",
    enc(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bytes = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      iterations: 100000,
      salt: enc(salt + pepper),
    },
    key,
    256,
  );
  return salt + "." + btoa(String.fromCharCode(...new Uint8Array(bytes)));
}
async function publicLink({ r, e, u, p, get, post, m, q, domains, limit }) {
  check(domains.includes(u.hostname) && (get || post || m === "HEAD"), 404);
  if (p === "/")
    return new Response("CleanerLinks", {
      headers: { "content-type": "text/plain;charset=utf-8" },
    });
  const l = await q(
    "SELECT * FROM links WHERE domain=? AND slug=? AND active AND (expires IS NULL OR expires>unixepoch())",
    u.hostname,
    p.slice(1),
  ).first();
  if (!l) return new Response("Link unavailable", { status: 404 });
  function redirect() {
    if (m !== "HEAD") {
      try {
        e.STATS?.writeDataPoint({ indexes: [String(l.id)], doubles: [1] });
      } catch {}
    }
    return new Response(null, {
      status: post ? 303 : 302,
      headers: { location: l.url },
    });
  }
  if (l.password) {
    if (post) {
      await limit();
      check(r.headers.get("Origin") === u.origin);
      const pw = new URLSearchParams(await readBody(r, 2000)).get("password");
      check(pw);
      const actual = await hash(pw, e.PEPPER, l.password.split(".")[0]);
      if (crypto.subtle.timingSafeEqual(enc(actual), enc(l.password)))
        return redirect();
    }
    return new Response(
      '<meta name="viewport" content="width=device-width"><title>CleanerLinks</title><form method="post" style="font:18px system-ui;margin:16vh auto;max-width:320px"><h2>Protected link</h2>' +
        (post ? "Incorrect password<br>" : "") +
        '<input type="password" placeholder="Password" required name="password"><button>Continue</button></form>',
      {
        status: post ? 403 : 200,
        headers: { "content-type": "text/html;charset=utf-8" },
      },
    );
  }
  check(!post, 405);
  return redirect();
}
async function route(r, e) {
  const u = new URL(r.url),
    p = u.pathname,
    m = r.method,
    get = m === "GET",
    post = m === "POST";
  const q = (sql, ...args) =>
    args.length ? e.DB.prepare(sql).bind(...args) : e.DB.prepare(sql);
  const rows = async (...args) => (await q(...args).all()).results;
  const domains = e.DOMAINS.split(",");
  async function limit() {
    check(
      (
        await e.LIMIT.limit({
          key: r.headers.get("CF-Connecting-IP") || "local",
        })
      ).success,
      429,
      "Try again later",
    );
  }
  check(
    !domains.includes(new URL(e.ORIGIN).hostname),
    500,
    "Separate the dashboard and public hosts",
  );
  if (u.origin !== e.ORIGIN)
    return publicLink({ r, e, u, p, get, post, m, q, domains, limit });
  if (get && ["/", "/app.js", "/style.css"].includes(p))
    return e.ASSETS.fetch(r);
  if (get && ["/login", "/callback"].includes(p)) {
    await limit();
    return auth(r, e, u, q);
  }
  const bearer = r.headers
    .get("Authorization")
    ?.match(/^Bearer ([\w-]{43})$/)?.[1];
  if (!get && !bearer) check(r.headers.get("Origin") === e.ORIGIN, 403);
  check(!r.headers.has("Authorization") || bearer, 401);
  const token = await digest(
    (bearer ? "api:" : "") + (bearer || read(r, "session") || ""),
  );
  const me = await q(
    "SELECT users.* FROM users JOIN sessions ON users.id=uid WHERE hash=? AND kind=? AND expires>unixepoch() AND role IN ('admin','member')",
    token,
    bearer ? "api" : "session",
  ).first();
  if (p === "/api/me" && get)
    return json({
      me,
      domains,
      providers: Object.keys(JSON.parse(e.PROVIDERS || "{}")),
    });
  check(me, 401, "Please sign in");
  const admin = me.role === "admin",
    uid = me.id;
  if (p === "/api/logout" && post) {
    await q("DELETE FROM sessions WHERE hash=?", token).run();
    return new Response(null, {
      headers: { "set-cookie": cookie("session", "", 0) },
    });
  }
  if (p === "/api/key" && !bearer && (post || m === "DELETE")) {
    const revoke = q("DELETE FROM sessions WHERE uid=? AND kind='api'", uid);
    if (!post) {
      await revoke.run();
      return json({});
    }
    const key = random();
    await e.DB.batch([
      revoke,
      q(
        "INSERT INTO sessions VALUES(?,?,unixepoch()+7776000,'api')",
        await digest("api:" + key),
        uid,
      ),
    ]);
    return json({ key });
  }
  async function body() {
    check(r.headers.get("content-type")?.startsWith("application/json"));
    return JSON.parse(await readBody(r, 20000));
  }
  if (p === "/api/users" && admin && !bearer) {
    if (get) return json(await rows("SELECT * FROM users ORDER BY id"));
    check(post);
    const { id, role } = (await body()) || {};
    check(
      Number.isInteger(id) &&
        id !== uid &&
        ["member", "blocked", "admin"].includes(role),
    );
    await e.DB.batch([
      q("UPDATE users SET role=? WHERE id=?", role, id),
      q("DELETE FROM sessions WHERE uid=?", id),
    ]);
    return json({});
  }
  const match = p.match(/^\/api\/links(?:\/(\d+)(\/stats)?)?$/);
  check(match, 404);
  const id = Number(match[1]),
    all = admin && !bearer ? 1 : 0;
  if (!match[1] && get) {
    const page = Number(u.searchParams.get("page") || 0);
    check(Number.isSafeInteger(page) && page >= 0);
    return json(
      await rows(
        "SELECT id,uid,domain,slug,url,description,active,expires,created,password IS NOT NULL AS protected FROM links l WHERE (uid=? OR ?) AND instr(lower(slug||url||description),lower(?)) ORDER BY id DESC LIMIT 50 OFFSET ?",
        uid,
        all,
        u.searchParams.get("q") || "",
        page * 50,
      ),
    );
  }
  const old = id
    ? await q(
        "SELECT * FROM links WHERE id=? AND (uid=? OR ?)",
        id,
        uid,
        all,
      ).first()
    : null;
  check(!match[1] || old, 404);
  if (match[2]) {
    check(get && Number.isSafeInteger(id), 405);
    check(
      e.ACCOUNT_ID && e.ANALYTICS_TOKEN,
      503,
      "Configure Cloudflare Analytics access first",
    );
    const result = await fetch(
      "https://api.cloudflare.com/client/v4/accounts/" +
        e.ACCOUNT_ID +
        "/analytics_engine/sql",
      {
        method: "POST",
        headers: { Authorization: "Bearer " + e.ANALYTICS_TOKEN },
        body:
          "SELECT toStartOfInterval(timestamp, INTERVAL '1' DAY) AS day, SUM(_sample_interval) AS hits FROM cleanerlinks WHERE index1 = '" +
          id +
          "' AND timestamp >= NOW() - INTERVAL '30' DAY GROUP BY day ORDER BY day DESC FORMAT JSON",
      },
    );
    check(
      result.ok,
      502,
      "Analytics unavailable. Check permissions and dataset.",
    );
    return json((await result.json()).data);
  }
  if (old && m === "DELETE") {
    await q("DELETE FROM links WHERE id=?", id).run();
    return json({});
  }
  check(old ? m === "PUT" : post, 405);
  const b = await body();
  check(b && typeof b === "object" && (!old || b.slug));
  const fields = normalize(b, domains);
  let password = old?.password ?? null;
  if (b.password === null) password = null;
  else if (b.password !== undefined) {
    check(b.password?.length >= 10, 400, "Use at least 10 characters");
    password = await hash(b.password, e.PEPPER);
  }
  const result = await (
    old
      ? q(
          "UPDATE OR IGNORE links SET domain=?,slug=?,url=?,description=?,expires=?,active=?,password=? WHERE id=? RETURNING id",
          ...fields,
          password,
          id,
        )
      : q(
          "INSERT OR IGNORE INTO links(domain,slug,url,description,expires,active,password,uid,created) VALUES(?,?,?,?,?,?,?,?,unixepoch()) RETURNING id",
          ...fields,
          password,
          uid,
        )
  ).first();
  check(result, 409, "Short path already taken");
  return json({ ...result, short: "https://" + fields[0] + "/" + fields[1] });
}
export default {
  async fetch(r, e) {
    let res;
    try {
      res = await route(r, e);
    } catch (err) {
      res =
        err instanceof Response
          ? err
          : Response.json(
              { error: "Request failed" },
              { status: err instanceof SyntaxError ? 400 : 500 },
            );
    }
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries({
      "Cache-Control": "private, no-store",
      "Referrer-Policy": res.headers
        .get("content-type")
        ?.startsWith("text/html")
        ? "same-origin"
        : "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy":
        "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'",
      "Strict-Transport-Security": "max-age=31536000",
    }))
      out.headers.set(k, v);
    return out;
  },
};
