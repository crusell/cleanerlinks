import { check, random } from "./auth.js";
export function normalize(b, domains) {
  check(b.active === undefined || [true, false, 1, 0].includes(b.active));
  const domain = b.domain ?? domains[0],
    slug = b.slug || random().slice(0, 8);
  check(
    domains.includes(domain) &&
      typeof slug === "string" &&
      /^[a-zA-Z0-9._~-]{1,128}$/.test(slug) &&
      ![".", ".."].includes(slug),
    400,
    "Check domain and short path",
  );
  check(
    typeof b.url === "string" && b.url.length <= 8192 && URL.canParse(b.url),
    400,
    "Invalid destination",
  );
  const url = new URL(b.url);
  check(
    ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password &&
      !domains.includes(url.hostname),
    400,
    "Use an external HTTP or HTTPS address without credentials",
  );
  check(
    typeof (b.description ?? "") === "string" &&
      (b.description || "").length <= 500,
  );
  check(
    b.expires == null ||
      (Number.isSafeInteger(b.expires) &&
        b.expires >= 0 &&
        b.expires < 253402300800),
  );
  return [
    domain,
    slug,
    url.href,
    b.description || "",
    b.expires ?? null,
    b.active === false || b.active === 0 ? 0 : 1,
  ];
}
