# CleanerLinks

A private URL shortener for Cloudflare Workers. Choose your own short domain and a separate hostname for management. Visitors can follow a link without signing in or running JavaScript.

[Deployment](docs/deploy.md) · [Sink migration](docs/sink.md) · [API](docs/api.md) · [Browser extensions](docs/extensions.md) · [Security](SECURITY.md) · [Release automation](docs/releases.md)

## Downloads

[Mac app for Safari, Chrome and Edge](https://github.com/crusell/cleanerlinks/releases/latest/download/CleanerLinks-macOS.zip) · [Chrome and Edge](https://github.com/crusell/cleanerlinks/releases/latest/download/CleanerLinks-Chromium.zip) · [Safari extension source](https://github.com/crusell/cleanerlinks/releases/latest/download/CleanerLinks-Safari.zip) · [SHA-256 checksums](https://github.com/crusell/cleanerlinks/releases/latest/download/SHA256SUMS) · [Verify signature](docs/extensions.md#verify-release-downloads)

### Install Safari for Mac

The signed, Apple-notarized app runs on macOS 14 or later on Apple silicon and Intel Macs. You can install it without Xcode or developer mode.

1. [Download CleanerLinks for Mac](https://github.com/crusell/cleanerlinks/releases/latest/download/CleanerLinks-macOS.zip) and unzip it. Move **CleanerLinks.app** to **Applications** and keep it there.
2. Launch the app, click **Open Safari Settings** and enable **CleanerLinks** under **Extensions**.
3. Sign in to your CleanerLinks dashboard and choose **API → Pair Safari → Copy pairing code**. The code expires after five minutes. Generating a new code replaces any existing Safari pairing for your account.
4. Click the CleanerLinks icon in Safari’s toolbar, paste the code, check the dashboard address and select **Pair Safari**. Allow access to your dashboard host.

On a page you want to share, click the toolbar icon once to create a public short link and copy it. The full URL goes to your server, so avoid pages with private tokens in the address.

**Updates** — From version 0.4.0, the Mac app checks GitHub daily and installs signed updates in the background. Select **Start in the background at login** to resume checks after restarting your Mac. If you have 0.3.0, replace the app in Applications once and open the new copy. See [update settings](docs/extensions.md#automatic-updates).

### Install Chrome or Edge

**Automatic updates on macOS 14+** — Install the [signed Mac app](https://github.com/crusell/cleanerlinks/releases/latest/download/CleanerLinks-macOS.zip) in Applications. Open it and choose **Copy Chrome & Edge Folder Path**. In each browser, open `chrome://extensions` or `edge://extensions`, enable **Developer mode** and remove the previous unpacked copy if present. Click **Load unpacked**, press ⇧⌘G, paste the path, press Return and select the folder. Connect your dashboard once. Keep Developer mode enabled. You can leave Safari disabled.

The Mac app checks GitHub daily. Enable **Start in the background at login** for automatic checks after restarting. Both browsers pick up changes within about 30 minutes while running. [How updates work](docs/extensions.md#automatic-updates-on-macos)

**Standalone install on any platform** — Extract the Chromium ZIP to a permanent folder. Open `chrome://extensions` or `edge://extensions`, enable **Developer mode** and select **Load unpacked**. Choose the folder containing `manifest.json`. Sign in to your dashboard, then click the extension on a page you want to share and enter your dashboard origin. See the [browser guide](docs/extensions.md) for permissions and troubleshooting.

## What it does

- Create, find, copy, edit, pause and delete redirects. Choose a domain and case-sensitive path, or generate a path automatically.
- Add a private description, expiration time or password. Anyone who knows an unprotected URL can use it.
- Sign in with Pocket ID, single-tenant Microsoft Entra ID or another compatible OpenID Connect provider. An administrator approves accounts and can manage all links.
- View estimated daily redirects over the last 30 days through Cloudflare Analytics Engine.
- Shorten and copy in one click from Chrome, Edge or Safari without opening the dashboard. The dashboard follows your system light or dark theme.

Before going live, test sign-in, redirects, analytics and exported links with your own configuration.

## First sign-in

Open the management hostname to start the setup guide. Sign in with your identity provider, run the verification statement from your own browser in your Cloudflare D1 console and select **Verify ownership**. The first administrator must demonstrate database access. Future accounts require approval under People. See [installation and upgrades](docs/deploy.md).

## Architecture

| Request             | Handling                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------- |
| Public short path   | Indexed D1 lookup by host and slug. Temporary redirect, or a password form.                 |
| Dashboard           | Static HTML, CSS and JavaScript served behind Worker host checks.                           |
| Management API      | Same Worker, with a host-only session or personal bearer key.                               |
| Successful redirect | A Cloudflare Analytics Engine data point containing the numeric link ID and a count of one. |

D1 stores accounts, credentials, temporary login state and links. There is no visit table, analytics script, visitor identifier or third-party font. Counts include automated clients that issue GET requests and may be sampled. Cloudflare infrastructure can process additional request data independently.

## Development

Use Node.js 22.19+ and npm. The lockfile pins the tools. No Cloudflare login is needed for local tests.

```sh
npm ci
npm test
npm run check
npx playwright install chromium
npm run smoke
```

With Google Chrome installed, use `CHROME=1 npm run smoke` instead of installing Chromium. The smoke test bundles the Worker, seeds an isolated D1 simulator and exercises the mobile dashboard through Playwright with intercepted requests. No test account is built into production.

For manual local development, create a private config copy in the project root, set ORIGIN to your local dashboard origin and DOMAINS to a different local hostname. Use HTTPS for session cookies and register an exact development callback with a test provider. Apply migrations with `npx wrangler d1 migrations apply cleanerlinks --local` and start `npx wrangler dev --config wrangler.local.jsonc --local --local-protocol https`. Use .dev.vars for test secrets. Local analytics do not represent production traffic.

## Contributing

Run `npm run format` and the checks above. Include tests for changes to authorization, data validation and redirect behavior. Never submit production data, identity tokens, D1 exports or real visitor URLs. Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © Cristoffer Crusell
