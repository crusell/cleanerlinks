# Browser extensions

[Chrome and Edge ZIP](https://github.com/crusell/cleanerlinks/raw/refs/heads/main/downloads/CleanerLinks-Chromium.zip) · [Safari source ZIP](https://github.com/crusell/cleanerlinks/raw/refs/heads/main/downloads/CleanerLinks-Safari.zip) · [Checksums](../downloads/SHA256SUMS)

## Chrome and Edge

1. Update your CleanerLinks server to the version that supports the Chromium extension. Sign in once in the same browser profile.
2. Extract the ZIP to a permanent folder. Open chrome://extensions or edge://extensions and enable Developer mode. Remove the old review-only version if installed. Its unpacked ID differs from the stable ID used by this release.
3. Choose Load unpacked, select the directory containing manifest.json and pin CleanerLinks. In a source checkout this is the extension directory.
4. On a public page you want to share, click the green link icon. Enter your HTTPS dashboard origin, select Connect and copy and allow access to that host. If the permission dialog closes the popup, click the icon again. You can also configure the server in Options without creating a link.
5. On subsequent clicks the popup creates one public short link, copies it and closes. Paste into a text field to verify. Use the dashboard when you want a custom path, password, expiration or an opportunity to edit the URL before sharing.

### Permissions and privacy

The extension uses activeTab on a toolbar click, storage for the dashboard origin and clipboardWrite to copy the result. It asks for optional HTTPS host access only for the chosen server. The manifest supports arbitrary self-hosted domains. It has no clipboard read permission, saved API key or background monitoring.

The entire URL, including query parameters and fragments, is sent to the configured server. Avoid URLs with sensitive information. The extension rejects restricted browser pages, embedded credentials, the configured dashboard and some common sign-in URLs. These checks cannot identify all sensitive destinations. Every successful click creates a new publicly accessible link.

### Troubleshooting

- If the server requires sign-in, use the Sign in link in the popup, then return to the original page. Browser profiles do not share logins. Browser cookie restrictions can prevent an extension from using an otherwise valid login.
- An access denial can mean the server is outdated, or the extension ID differs from the one configured in src/extension.js. Check the manifest key and deployment. Never allow arbitrary extension origins.
- If copying is blocked, copy the displayed URL manually or press Copy link in the same popup. After a network timeout check the dashboard before retrying.
- Approved browser sessions last 365 days and renew on dashboard visits and successful one-click creation, at most once daily. Sign-out, clearing cookies, expiry or revocation require signing in again.

## Safari

Safari retains the review flow. The action opens a draft in the dashboard. Review the full URL, including its query and fragment, then create the link and copy it there.

For the standalone ZIP follow its README. From a repository checkout run `npm run safari` with full Xcode installed. The [Safari web extension converter](https://developer.apple.com/documentation/safariservices/converting-a-web-extension-for-safari) copies the safari directory into SafariBuild. Check converter warnings and select the correct signing team for both targets. Set a unique bundle identifier before distribution. Build and run the host app in Xcode and enable the extension in Safari settings.

## Packaging

Run `python3 scripts/package.py` from the repository root and commit both ZIPs and the updated checksum file. Verify downloads on macOS with `shasum -a 256 -c SHA256SUMS` from a directory containing both archives and the checksum file. The archives track main and are unsigned.
