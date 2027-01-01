import { parsePairing, pattern, exchange } from "./client.js";
const $ = (s) => document.querySelector(s);
const api = globalThis.browser || chrome;
export function configure(message) {
  const form = $("form");
  form.hidden = false;
  const input = $("#code");
  const status = $("[role=status]");
  status.textContent = message;
  input.oninput = () => {
    try {
      $("#server").textContent =
        "Connect to " + parsePairing(input.value).origin;
    } catch {
      $("#server").textContent = "";
    }
  };
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    $("#pair").disabled = true;
    try {
      const data = parsePairing(input.value);
      if (!(await api.permissions.request(pattern(data.origin))))
        throw Error("Allow access to the selected server to pair.");
      const pair = await exchange(data);
      const { pair: old } = await api.storage.local.get("pair");
      await api.storage.local.set({ pair });
      input.value = "";
      form.hidden = true;
      status.textContent =
        "Paired with " +
        pair.origin +
        ". Click CleanerLinks on a page to shorten it.";
      if ($("#forget")) $("#forget").hidden = false;
      if (old && new URL(old.origin).hostname !== new URL(pair.origin).hostname)
        await api.permissions.remove(pattern(old.origin)).catch(() => {});
    } catch (err) {
      status.textContent = err.message;
    } finally {
      $("#pair").disabled = false;
    }
  };
}
if (location.pathname === "/options.html") {
  const { pair } = await api.storage.local.get("pair");
  configure(
    pair ? "Paired with " + pair.origin : "Connect your dashboard once.",
  );
  $("#forget").hidden = !pair;
  $("#forget").onclick = async () => {
    const { pair } = await api.storage.local.get("pair");
    await api.storage.local.remove("pair");
    if (pair)
      await api.permissions.remove(pattern(pair.origin)).catch(() => {});
    $("#forget").hidden = true;
    configure(
      "Removed locally. Use API → Disconnect Safari in your dashboard to revoke access.",
    );
  };
}
