import { createLink, pattern } from "./client.js";
import { configure } from "./options.js";
const api = globalThis.browser || chrome;
const $ = (s) => document.querySelector(s);
const status = $("[role=status]");
$("#settings").onclick = () => api.runtime.openOptionsPage();
async function create() {
  const [{ pair }, [tab]] = await Promise.all([
    api.storage.local.get("pair"),
    api.tabs.query({ active: true, currentWindow: true }),
  ]);
  if (!pair || !(await api.permissions.contains(pattern(pair.origin))))
    return null;
  return createLink(pair, tab?.url);
}
function copied() {
  status.textContent = "Copied to clipboard";
  $("#copy").hidden = true;
  setTimeout(() => window.close(), 1300);
}
async function copy() {
  const field = $("#result");
  try {
    await navigator.clipboard.writeText(field.value);
    copied();
    return;
  } catch {}
  field.focus();
  field.select();
  try {
    if (document.execCommand("copy")) {
      copied();
      return;
    }
  } catch {}
  status.textContent = "Link created. Copy it below.";
  $("#copy").hidden = false;
}
$("#copy").onclick = copy;
async function start() {
  const result = create();
  // Start the clipboard operation immediately. WebKit accepts a promised Blob.
  let write;
  try {
    if (navigator.clipboard?.write && typeof ClipboardItem === "function") {
      const text = result.then((value) => {
        if (!value) throw Error("No short URL");
        return new Blob([value], { type: "text/plain" });
      });
      text.catch(() => {});
      write = navigator.clipboard
        .write([new ClipboardItem({ "text/plain": text })])
        .then(
          () => true,
          () => false,
        );
    }
  } catch {}
  const short = await result;
  if (!short) return configure("Pair your dashboard to continue.");
  $("#result").value = short;
  $("#result").hidden = false;
  if (await write) copied();
  else await copy();
}
start().catch((err) => {
  status.textContent =
    err.name === "TimeoutError"
      ? "Request timed out. Check your links before retrying."
      : err.message;
});
