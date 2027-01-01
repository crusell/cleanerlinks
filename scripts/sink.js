import { readFileSync, writeFileSync } from "node:fs";
import { normalize } from "../src/link.js";
const [file, owner, out] = process.argv.slice(2);
if (!file || !/^\d+$/.test(owner) || (out && !out.endsWith(".sql.local")))
  throw Error(
    "Usage: node scripts/sink.js export.json OWNER_ID [import.sql.local]",
  );
const data = JSON.parse(readFileSync(file, "utf8"));
const links = Array.isArray(data) ? data : data.links;
if (
  !links?.length ||
  data.list_complete === false ||
  (data.count != null && data.count !== links.length)
)
  throw Error("Expected a complete Sink export");
const domains = JSON.parse(
  readFileSync("wrangler.jsonc", "utf8"),
).vars.DOMAINS.split(",");
const seen = new Set();
function quote(v) {
  if (v == null) return "NULL";
  if (typeof v === "number" && Number.isSafeInteger(v)) return String(v);
  if (typeof v !== "string" || v.includes("\0")) throw Error("Invalid value");
  return "'" + v.replaceAll("'", "''") + "'";
}
const statements = links.map((l, i) => {
  try {
    if (
      !l.slug ||
      l.active === false ||
      l.active === 0 ||
      l.enabled === false ||
      l.enabled === 0 ||
      [
        "password",
        "protected",
        "hasPassword",
        "passwordHash",
        "isProtected",
        "passwordProtected",
        "disabled",
        "unsafe",
        "proxy",
        "cloaking",
        "apple",
        "google",
        "geo",
        "redirectWithQuery",
        "expires",
        "expiresAt",
      ].some((k) => l[k])
    )
      throw Error();
    const fields = normalize(
      {
        slug: l.slug,
        url: l.url,
        domain: l.domain || domains[0],
        description: l.comment || l.description || l.title,
        expires: l.expiration,
      },
      domains,
    );
    const key = fields[0] + "/" + fields[1];
    if (seen.has(key)) throw Error();
    seen.add(key);
    return (
      "INSERT INTO links(uid,domain,slug,url,description,expires,active,created) VALUES(" +
      [Number(owner), ...fields, l.createdAt ?? Math.floor(Date.now() / 1000)]
        .map(quote)
        .join(",") +
      ");"
    );
  } catch {
    throw Error(
      "Row " +
        (i + 1) +
        " requires review. Check unsupported settings, duplicates and field formats.",
    );
  }
});
if (out)
  writeFileSync(out, statements.join("\n") + "\n", { flag: "wx", mode: 0o600 });
console.log(
  statements.length +
    " links validated. " +
    (out ? "SQL saved." : "No file written."),
);
