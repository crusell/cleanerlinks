# CleanerLinks for Safari

One toolbar click creates a public short link for the current page and copies it. The dashboard stays closed. If Safari blocks automatic clipboard access, use Copy link in the popup. This reuses the result.

## Install on a Mac

This ZIP contains unsigned Safari web extension source. Extract it first.

- For a temporary test, open Safari → Settings → Developer → Add Temporary Extension and select the extracted directory containing manifest.json. If Developer is hidden, enable developer features under Advanced. Follow [Apple’s instructions](https://developer.apple.com/documentation/safariservices/running-your-safari-web-extension). Safari removes temporary extensions after 24 hours or when you quit.
- For a lasting installation, use full Xcode. From the parent of the extracted folder run the command below, replacing the example bundle identifier. Choose a signing team and build the app and extension, run the app, then enable CleanerLinks in Safari settings.

```sh
xcrun safari-web-extension-converter ./CleanerLinks-Safari --app-name CleanerLinks --bundle-identifier org.example.cleanerlinks --copy-resources
```

## Pair once

1. On your updated CleanerLinks dashboard, select **API → Pair Safari → Copy pairing code**. Keep the code private. Creating another code revokes the previous Safari pairing.
2. Open CleanerLinks in Safari, paste the code, check the displayed server and select **Pair Safari** within five minutes. Allow access to the dashboard host. If the popup closes during the permission prompt, reopen it and complete pairing in Settings.
3. On a regular web page, click the toolbar icon. Paste the result to verify. Each new click creates a separate public link with no password or expiration.

Avoid sensitive pages. The full URL, including its query and fragment, goes to the paired server. The extension stores a create-only credential locally. It renews during use and expires after a year of inactivity. Dashboard sign-out does not revoke it. Use **API → Disconnect Safari** to revoke access, especially before uninstalling or switching servers.
