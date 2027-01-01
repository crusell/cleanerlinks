const api = globalThis.browser || chrome;
const field = document.querySelector("input");
const message = document.querySelector("[role=status]");
async function setup() {
  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  const url = new URL(tab.url);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw Error();
  document.querySelector("#source").textContent = url.href.slice(0, 140);
  field.value = (await api.storage.local.get("dashboard")).dashboard || "";
  document.querySelector("form").onsubmit = async (ev) => {
    ev.preventDefault();
    try {
      const dashboard = new URL(field.value);
      if (
        dashboard.protocol !== "https:" ||
        dashboard.href !== dashboard.origin + "/"
      )
        throw Error();
      await api.storage.local.set({ dashboard: dashboard.origin });
      await api.tabs.create({
        url: dashboard.origin + "/#url=" + encodeURIComponent(url.href),
      });
      window.close();
    } catch {
      message.textContent = "Enter the HTTPS dashboard origin without a path.";
    }
  };
}
document.querySelector("form").onsubmit = (ev) => ev.preventDefault();
setup().catch(() => {
  message.textContent = "Open a regular web page first.";
  document.querySelector("button").disabled = true;
});
