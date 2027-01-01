# Browser extensions

The shared Manifest V3 extension uses activeTab to read the selected page and storage to remember the dashboard origin. Click the toolbar action on an HTTP or HTTPS page, enter your trusted HTTPS dashboard origin and choose Review link. Review the destination, remove any sensitive query parameters or fragments and select Create link. Copy the result in the dashboard. No background monitoring, host-wide permissions or saved API keys are needed.

The complete current URL is passed through a fragment to the management tab. Fragments are not sent in the initial HTTP request. The dashboard clears the fragment and temporarily holds the draft in sessionStorage across sign-in. Browser history, sync or other extensions may still see it. Avoid using the action on pages with secrets in the URL. Change the server at any time in the popup.

Download and extract the [Chrome and Edge archive](https://github.com/crusell/cleanerlinks/raw/refs/heads/main/downloads/CleanerLinks-Chromium.zip) or [Safari source archive](https://github.com/crusell/cleanerlinks/raw/refs/heads/main/downloads/CleanerLinks-Safari.zip). Both contain the same web extension and standalone installation instructions.

## Staying signed in

The extension uses the dashboard session in the same browser profile. Sign in once per profile. Closing Chrome, Edge or Safari normally preserves the session. Approved sessions last a year and are renewed on dashboard visits, at most once a day. Clearing site data, private browsing, an expiry after prolonged inactivity, administrator revocation or signing out can require another login. The extension stores no access token.

## Chrome and Edge

1. Open chrome://extensions or edge://extensions and enable Developer mode.
2. Select Load unpacked and choose the extension directory containing manifest.json.
3. Pin CleanerLinks and try a public test page. Confirm the draft and cancel it. Verify no link was created.
4. Repeat while signed out, complete sign-in and create a test link. Confirm restricted browser pages are rejected.

## Safari

Install full Xcode and select it as the active developer directory. For the standalone ZIP follow its README. From a full repository checkout run `npm run safari`. The [Safari web extension converter](https://developer.apple.com/documentation/safariservices/converting-a-web-extension-for-safari) copies the shared resources into SafariBuild. Check converter warnings and select the correct signing team for both the app and extension targets. Use your own bundle identifier if distributing a fork.

Build and run the host app in Xcode. Enable the extension in Safari settings and run the same acceptance tests. Regenerate the project after changing copied resources. Packaging, signing, notarization and store submission are separate release steps. The repository ships source only.

## Maintainer packaging

After changing the extension, run `python3 scripts/package.py` from the project root and commit both ZIPs and the updated checksum file. Verify downloads on macOS with `shasum -a 256 -c SHA256SUMS` from a directory containing both archives and the checksum file. These archives track main and are unsigned.
