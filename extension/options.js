import { originFor } from "./shorten.js";
export const pattern = (origin) => ({ origins: [origin + "/*"] });
export async function configure(done) {
  const form = document.querySelector("form");
  const input = document.querySelector("#dashboard");
  const message = document.querySelector("[role=status]");
  const { dashboard } = await chrome.storage.local.get("dashboard");
  input.value = dashboard || "";
  form.hidden = false;
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const button = form.querySelector("button");
    button.disabled = true;
    try {
      const origin = originFor(input.value);
      if (!(await chrome.permissions.request(pattern(origin))))
        throw Error("Allow access to your dashboard to continue.");
      const previous = (await chrome.storage.local.get("dashboard")).dashboard;
      await chrome.storage.local.set({ dashboard: origin });
      if (previous && new URL(previous).hostname !== new URL(origin).hostname)
        await chrome.permissions.remove(pattern(originFor(previous)));
      await done(origin);
    } catch (err) {
      message.textContent = err.message;
    } finally {
      button.disabled = false;
    }
  };
}
if (location.pathname === "/options.html")
  configure(() => {
    document.querySelector("[role=status]").textContent = "Dashboard saved.";
  });
