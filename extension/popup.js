import { shorten, originFor } from "./shorten.js";
import { configure, pattern } from "./options.js";
const $ = (s) => document.querySelector(s);
const status = $("[role=status]");
$("#settings").onclick = () => chrome.runtime.openOptionsPage();
async function copy() {
  try {
    await navigator.clipboard.writeText($("#result").value);
    status.textContent = "Copied to clipboard";
    $("#copy").hidden = true;
    setTimeout(() => window.close(), 1300);
  } catch {
    status.textContent = "Link created. Copy it below.";
    $("#copy").hidden = false;
    $("#result").select();
  }
}
$("#copy").onclick = copy;
async function run(origin, url) {
  $("form").hidden = true;
  status.textContent = "Creating short link…";
  try {
    const short = await shorten(origin, url);
    if (!short) {
      status.textContent =
        "Sign in in this browser, then try the toolbar again.";
      $("#login").href = origin + "/";
      $("#login").hidden = false;
      return;
    }
    $("#result").value = short;
    $("#result").hidden = false;
    await copy();
  } catch (err) {
    status.textContent =
      err.name === "TimeoutError"
        ? "Request timed out. Check your dashboard before retrying."
        : err.message;
  }
}
async function start() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const { dashboard } = await chrome.storage.local.get("dashboard");
  if (
    !dashboard ||
    !(await chrome.permissions.contains(pattern(originFor(dashboard))))
  ) {
    status.textContent = "Connect your dashboard once.";
    return configure((origin) => run(origin, tab?.url));
  }
  await run(dashboard, tab?.url);
}
start().catch(() => {
  status.textContent = "Check your dashboard address in Settings.";
});
