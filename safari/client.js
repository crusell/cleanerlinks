import { originFor, shorten } from "./shorten.js";

export function parsePairing(text) {
  const parts = text.trim().split(".");
  if (
    parts.length !== 3 ||
    parts[0] !== "CL1" ||
    !/^pair_[\w-]{43}$/.test(parts[2])
  )
    throw Error("Paste a pairing code from API → Pair Safari.");
  return { origin: originFor(atob(parts[1])), code: parts[2] };
}
export function pattern(origin) {
  return { origins: ["https://" + new URL(origin).hostname + "/*"] };
}
export async function exchange({ origin, code }, request = fetch) {
  const response = await request(originFor(origin) + "/api/safari/pair", {
    method: "POST",
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    headers: { Authorization: "Bearer " + code },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok)
    throw Error("Pairing failed. Get a fresh code from API → Pair Safari.");
  const { access } = await response.json();
  if (!/^safari_[\w-]{43}$/.test(access))
    throw Error("Invalid pairing response.");
  return { origin, access };
}
export async function createLink(pair, url, request = fetch) {
  if (!/^safari_[\w-]{43}$/.test(pair.access))
    throw Error("Pair Safari again.");
  return shorten(pair.origin, url, (endpoint, opts) =>
    request(endpoint, {
      ...opts,
      credentials: "omit",
      headers: { ...opts.headers, Authorization: "Bearer " + pair.access },
    }),
  );
}
