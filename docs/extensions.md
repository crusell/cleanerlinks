# Browser extensions

[Mac app for Safari, Chrome and Edge](https://github.com/crusell/cleanerlinks/releases/latest/download/CleanerLinks-macOS.zip) · [Chrome and Edge ZIP](https://github.com/crusell/cleanerlinks/releases/latest/download/CleanerLinks-Chromium.zip) · [Safari source ZIP](https://github.com/crusell/cleanerlinks/releases/latest/download/CleanerLinks-Safari.zip) · [Release checksums](https://github.com/crusell/cleanerlinks/releases/latest/download/SHA256SUMS)

## Chrome and Edge

### Automatic updates on macOS

1. Install the signed [Mac app](https://github.com/crusell/cleanerlinks/releases/latest/download/CleanerLinks-macOS.zip) in Applications and open it. If you already have 0.4.0, use **Check for Updates…** to get 0.5.0 or later. Leave **Automatically install updates from GitHub** enabled. Choose **Start in the background at login** to resume checks after a restart. Safari is optional.
2. Select **Copy Chrome & Edge Folder Path**. In Chrome or Edge, open `chrome://extensions` or `edge://extensions` and enable **Developer mode**. Remove the old unpacked copy if installed. This may clear the saved dashboard address. Your dashboard session is separate.
3. Choose **Load unpacked**, press ⇧⌘G, paste the path and press Return. Select the Chromium folder. The default path is `/Applications/CleanerLinks.app/Contents/Resources/Chromium`. Keep Developer mode enabled and leave the app in place. Repeat in each browser.
4. Sign in to your dashboard, pin the extension, click the icon on a public page and connect your HTTPS dashboard. Grant access only to that host.

The Mac app checks GitHub daily while running and installs the signed release. An alarm checks the local extension version every 30 minutes. The browser reloads it when the popup and options are closed. Close those views and use the extension’s Reload button for an immediate refresh. Do not copy the folder elsewhere or modify files inside the signed app.

### Standalone ZIP (manual updates)

To upgrade a standalone copy, replace the files in the original folder with the new ZIP contents, then click Reload in the browser’s extension manager. The Mac app only updates the folder inside its own bundle.

1. Update your CleanerLinks server to the version that supports the Chromium extension. Sign in once in the same browser profile.
2. Extract the ZIP to a permanent folder. Open chrome://extensions or edge://extensions and enable Developer mode. Remove the old review-only version if installed. Its unpacked ID differs from the stable ID used by this release.
3. Choose Load unpacked, select the directory containing manifest.json and pin CleanerLinks. In a source checkout this is the extension directory.
4. On a public page you want to share, click the green link icon. Enter your HTTPS dashboard origin, select Connect and copy and allow access to that host. If the permission dialog closes the popup, click the icon again. You can also configure the server in Options without creating a link.
5. On subsequent clicks the popup creates one public short link, copies it and closes. Paste into a text field to verify. Use the dashboard when you want a custom path, password, expiration or an opportunity to edit the URL before sharing.

### Permissions and privacy

The extension uses activeTab on a toolbar click, storage for the dashboard origin and clipboardWrite to copy the result. It asks for optional HTTPS host access only for the chosen server. The manifest supports arbitrary self-hosted domains. The alarms permission schedules a local manifest check. The extension does not read the clipboard, store API keys, monitor browsing activity or contact GitHub.

The entire URL, including query parameters and fragments, is sent to the configured server. Avoid URLs with sensitive information. The extension rejects restricted browser pages, embedded credentials, the configured dashboard and some common sign-in URLs. These checks cannot identify all sensitive destinations. Every successful click creates a new publicly accessible link.

### Troubleshooting

- If the server requires sign-in, use the Sign in link in the popup, then return to the original page. Browser profiles do not share logins. Browser cookie restrictions can prevent an extension from using an otherwise valid login.
- An access denial can mean the server is outdated, or the extension ID differs from the one configured in src/extension.js. Check the manifest key and deployment. Never allow arbitrary extension origins.
- If copying is blocked, copy the displayed URL manually or press Copy link in the same popup. After a network timeout check the dashboard before retrying.
- Approved browser sessions last 365 days and renew on dashboard visits and successful one-click creation, at most once daily. Sign-out, clearing cookies, expiry or revocation require signing in again.

## Safari

On macOS 14 or later, [download the signed app](https://github.com/crusell/cleanerlinks/releases/latest/download/CleanerLinks-macOS.zip), unzip it and move **CleanerLinks.app** to **Applications**. Keep the app there. Launch it, click **Open Safari Settings** and enable CleanerLinks in **Safari → Settings → Extensions**. Disable any temporary copy to avoid duplicate toolbar buttons. If the icon is missing, choose **View → Customize Toolbar** in Safari and drag CleanerLinks to the toolbar.

Safari uses a separate, revocable credential for one-click creation. Update the server first. From the dashboard, choose **API → Pair Safari → Copy pairing code**. Open the Safari extension, paste the code, verify the displayed origin and choose **Pair Safari**. Allow access to the dashboard host. After setup, click the toolbar icon on any regular page to create a public link and copy it without opening the dashboard. If copying is blocked, click Copy link in the popup to reuse the result.

The code is valid once for five minutes. One Safari installation can be paired per account. Generating a new code replaces the old pairing. Use **API → Disconnect Safari** to revoke it. The local credential permits only basic creation and renews on use for up to another year. It remains valid when you sign out of the dashboard. As in Chrome, the full URL is shared with the server, so skip sensitive pages.

For a temporary test on macOS, use Safari → Settings → Developer → Add Temporary Extension and choose the extracted folder. [Apple’s testing guide](https://developer.apple.com/documentation/safariservices/running-your-safari-web-extension) describes developer settings and the 24-hour or browser-quit limit. To build and sign your own copy, follow the [Safari README](../safari/README.md) or run `npm run safari` in the repository with full Xcode installed.

To exercise the popup in WebKit, run `npx playwright install webkit` and `node scripts/safari-smoke.js`. This test substitutes browser extension permissions, clipboard and HTTPS endpoints. Verify real permissions, copy and paste on a Mac before distributing a signed build.

### Automatic updates

Starting with 0.4.0, the Mac app checks the latest stable GitHub release daily while running. **Automatically install updates from GitHub** is on by default. Close the window to keep checking in the background. A signed update can restart the host app when its window is closed. Quit with ⌘Q to stop checks until the next launch. Select **Start in the background at login** to resume after restarting. macOS may ask you to approve login items or authorize installation.

Open CleanerLinks from Applications and choose **Check for Updates…** for a manual check. The unsigned Safari source and standalone Chromium ZIP still require manual upgrades. For 0.3.0, quit the old app, replace it in Applications and launch the new copy once. Keep your existing pairing unless Safari asks you to reconnect.

## Packaging the unsigned source archives

Run `python3 scripts/package.py` from the repository root and commit both ZIPs and the updated checksum file. Verify downloads on macOS with `shasum -a 256 -c SHA256SUMS` from a directory containing both archives and the checksum file. The archives track main and are unsigned.

## Verify release downloads

For the optional post-quantum check, download all three ZIPs, [appcast.xml](https://github.com/crusell/cleanerlinks/releases/latest/download/appcast.xml) (0.4.0 and later), [SHA256SUMS](https://github.com/crusell/cleanerlinks/releases/latest/download/SHA256SUMS) and [SHA256SUMS.sig](https://github.com/crusell/cleanerlinks/releases/latest/download/SHA256SUMS.sig) from the **same release** into one directory. The signature covers the exact bytes of the checksum file. Use a trusted copy of the verifier and public key. From a current source checkout on macOS 26+ with Apple Command Line Tools, run the following, replacing the example directory.

```sh
dir="$HOME/Downloads/CleanerLinks-release"
shasum -a 256 mac/release.pub
swift mac/signature.swift verify "$dir/SHA256SUMS.sig" "$dir/SHA256SUMS" &&
  (cd "$dir" && shasum -a 256 -c SHA256SUMS)
```

Compare the public key fingerprint with a copy saved independently before trusting the check. The initial SHA-256 fingerprint is `f9f04317f97914abe978a215245fe4fd6bf941acc1551d87160816b938e01aa6`. Check the expected release version separately to avoid installing an old signed release. Safari installation itself still works on macOS 14+.

Maintainers can follow the [signed release procedure](releases.md).
