// The Mac app replaces the entire extension directory with each signed update.
// Only read our local manifest. Never fetch extension code or inspect tabs.
const alarm = "check-bundled-version";

async function schedule() {
  if (!(await chrome.alarms.get(alarm))) {
    await chrome.alarms.create(alarm, { periodInMinutes: 30 });
  }
}

async function checkLocalVersion() {
  try {
    const response = await fetch(chrome.runtime.getURL("manifest.json"), {
      cache: "no-store",
    });
    if (!response.ok) return;
    const disk = await response.json();
    const current = chrome.runtime.getManifest();
    if (disk.key !== current.key || disk.version === current.version) return;
    const views = await chrome.runtime.getContexts({
      contextTypes: ["POPUP", "TAB"],
    });
    if (!views.length) chrome.runtime.reload();
  } catch {
    // An app replacement may be in progress. Retry at the next alarm.
  }
}

chrome.alarms.onAlarm.addListener(({ name }) => {
  if (name === alarm) return checkLocalVersion();
});
chrome.runtime.onStartup.addListener(checkLocalVersion);
schedule();
