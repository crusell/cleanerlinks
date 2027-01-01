# CleanerLinks for Chrome and Edge

1. Extract the ZIP to a permanent folder. Open chrome://extensions or edge://extensions, turn on Developer mode, select Load unpacked and select the directory containing manifest.json. If upgrading from the old review-only version, remove the old extension first because the new build uses a stable extension ID.
2. Sign in to your CleanerLinks dashboard once in this browser profile. The server must include the one-click extension update.
3. Pin CleanerLinks. Open a public page you want to share. Click the green link icon, enter your trusted HTTPS management origin and select Connect and copy. Allow the requested access to that host. If the permission dialog closes the popup, click the icon again.
4. From now on a click creates a new short link, replaces your clipboard with its HTTPS address and shows a brief confirmation. No dashboard tab opens. For a different server, right-click the icon and select Options.

The full current URL, including its query and fragment, is sent to your server. Avoid private pages, signed URLs and pages containing secrets. A new short link is public and has no password or expiration. Use the dashboard for custom paths or protected links.

The extension stores the server address locally. It uses the dashboard session without reading cookies or storing API keys. If your session is unavailable, choose Sign in and retry from the original page. If automatic copying fails, the popup lets you copy the existing result without creating another link.

## Automatic updates on macOS

This standalone ZIP needs manual file replacements. For automatic updates on macOS 14+, install the signed [CleanerLinks app](https://github.com/crusell/cleanerlinks/releases/latest/download/CleanerLinks-macOS.zip) in Applications. Open it and choose **Copy Chrome & Edge Folder Path**. Remove the old unpacked copy in each browser, then choose **Load unpacked**, press ⇧⌘G, paste the path, press Return and select the folder. Keep Developer mode on. Reconnect your dashboard once. Keep the app in place and enable **Start in the background at login** for checks after restarts.

The app checks GitHub daily. The extension uses the alarms permission to read its own local manifest every 30 minutes. It reloads when the version changes and the popup and options are closed. It never downloads executable code.
