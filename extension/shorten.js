export function originFor(value) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.href !== url.origin + "/")
    throw Error("Enter an HTTPS origin without a path.");
  return url.origin;
}
export function pageUrl(value, origin) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw Error("Open a regular web page first.");
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.origin === origin
  )
    throw Error("Choose an HTTP or HTTPS page outside CleanerLinks.");
  if (
    (url.searchParams.has("code") && url.searchParams.has("state")) ||
    /(?:^|[#&?])(access_token|id_token|refresh_token)=/i.test(url.href)
  )
    throw Error("This page appears to contain sign-in credentials.");
  return url.href;
}
export async function shorten(origin, value, request = fetch) {
  const base = originFor(origin);
  const url = pageUrl(value, base);
  const response = await request(base + "/api/links", {
    method: "POST",
    credentials: "include",
    redirect: "error",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 401) return null;
  if (response.status === 403)
    throw Error(
      "Access denied. Check your extension version and dashboard settings.",
    );
  if (response.status === 429)
    throw Error("Too many requests. Please try again later.");
  if (!response.ok)
    throw Error(
      response.status === 400
        ? "This address cannot be shortened."
        : "Could not create a link. Check your dashboard.",
    );
  const data = await response.json();
  const short = new URL(data.short);
  if (
    short.protocol !== "https:" ||
    short.username ||
    short.password ||
    short.search ||
    short.hash ||
    !/^\/[A-Za-z0-9._~-]+$/.test(short.pathname)
  )
    throw Error("The server returned an invalid short link.");
  return short.href;
}
