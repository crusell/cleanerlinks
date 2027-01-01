# CleanerLinks

A private URL shortener for Cloudflare Workers. Choose your own short domain and a separate hostname for management. Visitors can follow a link without signing in or running JavaScript.

[Deployment](docs/deploy.md) · [Sink migration](docs/sink.md) · [API](docs/api.md) · [Browser extensions](docs/extensions.md) · [Security](SECURITY.md)

## Downloads

[Chrome and Edge ZIP](https://github.com/crusell/cleanerlinks/raw/refs/heads/main/downloads/CleanerLinks-Chromium.zip) · [Safari source ZIP](https://github.com/crusell/cleanerlinks/raw/refs/heads/main/downloads/CleanerLinks-Safari.zip) · [SHA-256 checksums](downloads/SHA256SUMS)

Extract the ZIP and follow its README. For Chrome or Edge, enter your dashboard origin. For Safari, use **API → Pair Safari** on your dashboard. Safari supports temporary testing on macOS. Permanent signed builds require Xcode.

## What it does

- Create, find, copy, edit, pause and delete redirects. Choose a domain and case-sensitive path, or generate a path automatically.
- Add a private description, expiration time or password. Anyone who knows an unprotected URL can use it.
- Sign in with Pocket ID, single-tenant Microsoft Entra ID or another compatible OpenID Connect provider. An administrator approves accounts and can manage all links.
- View estimated daily redirects over the last 30 days through Cloudflare Analytics Engine.
- Shorten and copy in one click from Chrome, Edge or Safari without opening the dashboard. The dashboard follows your system light or dark theme.

This is an independent implementation. It intentionally omits public registration, local passwords, anonymous shortening and theme plugins. Kutt API clients require adaptation. Safari packaging requires Xcode. Treat this first release as a staging candidate until your real identity providers, zone settings, analytics and exported links have passed acceptance testing.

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
