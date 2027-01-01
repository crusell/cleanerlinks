# Security policy

Report suspected vulnerabilities privately through GitHub private vulnerability reporting if enabled, or contact the maintainer privately through their profile. Do not post secrets, live short links or exploit details in public issues. Include the commit, impact and a minimal reproduction with dummy data.

## Boundaries

- Public redirects never read session cookies or issue application cookies. The Worker records a successful GET or successful password submission through Analytics Engine. HEAD, failed passwords, unavailable links and the root page do not count. The application sends no IP, user agent, destination, referrer or persistent visitor ID to Analytics Engine. Cloudflare sees traffic and may log it, enforce challenges or add cookies separately. Check zone settings and retention policies.
- The dashboard uses Secure, HttpOnly, SameSite=Lax, host-only cookies. Login state expires after five minutes. Approved dashboard sessions last 365 days and renew on dashboard loads or successful one-click extension requests, at most once per day. Browsers can remove cookies earlier. Only sign in on trusted devices. Ending an identity-provider session does not terminate an existing CleanerLinks session. Block accounts promptly when access should end. Pending sign-ins last ten minutes and cannot access links. The first administrator must write a session-specific proof to D1 and redeem it in the same browser before it expires. Sign-out ends the current session only. Identity-provider sessions are independent.
- OIDC validates the issuer, audience, signature, signing algorithm, nonce, timestamps and PKCE flow. New identities require approval. Verify issuer and subject before granting access. An identity provider can impersonate its own users. Protect it with MFA and restrict client access.
- D1 stores hashes of random session and API tokens. Passwords use PBKDF2-SHA256 with 100,000 iterations, random salt and a Worker secret. Use long random passwords. The password gate limits discovery of a destination. Anyone who has followed the redirect can redistribute the destination. Protect sensitive content at the destination itself.
- The rate limiter covers login and password attempts per connecting IP. Cloudflare rate limits are approximate and local to an edge location. Apply zone-level abuse controls where appropriate. Limit dashboard access to trusted users. A link owner can redirect visitors to harmful pages. The service does not fetch or classify destinations.
- Blocking an account revokes credentials but leaves existing links live. Pause suspicious links separately. Deleted aliases can be reused. Avoid recycling published paths.

## Operations

Keep .dev.vars, database backups and identity secrets out of Git. Avoid logging request bodies, callback parameters or Authorization headers. Review Worker observability settings and Cloudflare access policies. Use separate staging credentials. Rotate compromised API keys immediately. To invalidate a user's sessions and keys, block the account through People or delete its sessions in D1. For a provider compromise, disable the provider, purge affected sessions, review recent changes and revalidate accounts before restoring access. Back up PEPPER securely. Rotating it requires resetting all protected links.

Run npm audit and the test suite on dependency changes. The implementation has undergone a local code review and simulated tests. It has not received an independent security audit.

## Chromium toolbar

The extension sends the current URL to the selected management origin. The Worker accepts only a URL-only creation request from the exact Chromium extension origin alongside an active dashboard session. The public manifest key provides a stable origin, not a secret or proof of authenticity. Install unpacked extensions only from trusted sources. Never share sensitive URLs through the toolbar.

## Safari toolbar

Use API → Pair Safari on the signed-in dashboard to create a five-minute, single-use pairing code. Only paste codes issued to you into your own extension. The received credential is stored in Safari extension local storage and is limited to creating basic public links. It cannot list, edit or delete links, view statistics, manage users or create keys. The Worker stores only a digest. The credential has a renewable 365-day lifetime independent of dashboard sign-out. Generate a new code or choose Disconnect Safari to revoke it. Blocking the user also revokes access. Use only a trusted browser profile and avoid shortening sensitive URLs.

## Post-quantum protection

Release downloads have an additional [ML-DSA-65 signature](docs/extensions.md#verify-release-downloads) made with Apple CryptoKit. Pin the public key independently. Apple Developer ID, notarization and GitHub account access remain separate trust dependencies.

Cloudflare can negotiate [hybrid key exchange](https://developers.cloudflare.com/use-cases/solutions/protect-traffic-post-quantum-encryption/) with compatible clients. Test your own proxied hostnames with `npm run check:tls -- go.example.org manage.example.org` using Node with OpenSSL 3.5+. This checks TLS 1.3 and X25519MLKEM768 at the edge using Cloudflare trace. It does not enforce a minimum for visitors or test Worker-to-provider connections. Older clients may negotiate classical TLS. OIDC still uses RS256 or ES256. Short aliases are public identifiers, never secrets. These protections do not give end-to-end post-quantum security.

## Automatic updates

The Safari host uses Sparkle with a pinned Ed25519 public key, signed feeds bound to the app identifier and archive verification before extraction. Automatic checks contact GitHub independently of the browser and do not send the active tab URL, dashboard address or pairing credentials. GitHub receives normal network metadata. Disable automatic updates in the Mac app to stop scheduled checks. ML-DSA-65 covers the published checksums, including the feed from 0.4.0 onward. Its independent verification is manual. The automatic updater relies on Sparkle and Apple code signing.

For Chrome and Edge on macOS, load the Chromium directory directly from the signed app. The extension only reads its own local manifest on a timer and requests a browser reload after the version changes. Developer mode trusts the local files, so keep the app in a trusted directory and protect local write access. The extension never fetches scripts from GitHub. The standalone ZIP receives no automatic downloads.
