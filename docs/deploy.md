# Deploying CleanerLinks

Use a Cloudflare account with Workers, D1, Analytics Engine and a zone you control. Start with a separate test hostname. Keep Sink serving the production domain until you have verified the import. The checked-in configuration disables workers.dev and preview URLs and contains no routes or usable database ID.

## 1. Create the database

```sh
npm ci
npx wrangler login
npx wrangler d1 create cleanerlinks
```

Replace the placeholder database_id in wrangler.jsonc, retaining the DB binding. Set vars.ORIGIN to the exact HTTPS dashboard origin without a trailing slash. Set vars.DOMAINS to comma-separated lower-case short domains with no whitespace, ports or wildcards. Never include the management host. Add vars.ACCOUNT_ID for Analytics Engine queries.

```sh
npx wrangler d1 migrations apply cleanerlinks --remote
npx wrangler deploy --dry-run
npx wrangler deploy
```

The initial deployment has no public hostname. Keep the Worker private while provisioning secrets. Check that the selected account and database are correct before each remote command.

## 2. Configure sign-in

Register a confidential web application with each provider and use the exact redirect URI `https://manage.go.example.net/callback`. For staging substitute the staging management domain. Allow the authorization code flow, S256 PKCE, client_secret_post and scopes openid, profile and email. Use providers with HTTPS discovery and RS256 or ES256 signing. Only add providers you control or trust.

- **[Pocket ID](https://pocket-id.org/docs/reference/oidc)** — create an OIDC client, restrict it to the relevant users or groups and copy its issuer, client ID and secret.
- **[Microsoft Entra](https://learn.microsoft.com/en-us/entra/identity-platform/v2-protocols-oidc)** — register a single-tenant Web app. Use its application ID, tenant GUID and client secret **value**. Avoid common and organizations. Require assignment and MFA in the tenant where available.

Enter the following structure at the PROVIDERS secret prompt, replacing all placeholders. Remove providers you do not use. Keys appear on the login screen. The issuer must match discovery exactly.

```json
{
  "Pocket ID": {
    "issuer": "https://id.example.org",
    "id": "CLIENT_ID",
    "secret": "CLIENT_SECRET"
  },
  "Microsoft Entra": {
    "issuer": "https://login.microsoftonline.com/TENANT_GUID/v2.0",
    "id": "APPLICATION_ID",
    "secret": "SECRET_VALUE"
  }
}
```

```sh
npx wrangler secret put PROVIDERS
npx wrangler secret put PEPPER
npx wrangler secret put ANALYTICS_TOKEN
```

Use a new random PEPPER of at least 32 bytes, generated with a password manager or `openssl rand -base64 32`. Store a separate recovery copy. Changing it invalidates existing link passwords. Use a Cloudflare API token scoped only to the relevant account with Account Analytics Read permission. Never use a global API key. The STATS dataset is populated by the first successful redirect. Allow ingestion time before querying it. Read [Cloudflare's SQL API guide](https://developers.cloudflare.com/analytics/analytics-engine/sql-api/).

## 3. Bind hosts and bootstrap

Add a top-level routes array to your private Wrangler configuration and redeploy. Example for an unoccupied staging short host and the intended management host follows. Match DOMAINS to your test plan. Only bind hostnames you own.

```json
"routes": [
  {"pattern":"manage.go.example.net","custom_domain":true},
  {"pattern":"test.go.example.net","custom_domain":true}
]
```

Sign in once. An approval message is expected. Verify the issuer and exact subject against the identity provider and the account number shown. Inspect the records in the D1 console.

```sql
SELECT id,issuer,subject,name,role FROM users;
UPDATE users SET role='admin' WHERE id=123 AND issuer='EXPECTED_ISSUER' AND subject='EXPECTED_SUBJECT' AND role='pending';
```

Replace all example values. Check that exactly one row changed. Sign in again. Use People for subsequent approvals. Names and email addresses are display hints only. Separate provider identities remain separate accounts. Keep the verified bootstrap procedure for emergency recovery.

## 4. Production acceptance

- Enforce HTTPS for both hosts. Avoid cache rules overriding no-store. Exclude the public host from script injection, Web Analytics beacons and any unnecessary cookie-setting rules. Review [Cloudflare cookies](https://developers.cloudflare.com/fundamentals/reference/policies-compliances/cloudflare-cookies/) before changing security controls.
- Check normal, missing, expired, paused and protected links in a clean browser profile. Confirm the public response has no Set-Cookie. A destination site controls its own cookies. Inspect domain-wide cookies from sibling applications too.
- Verify login, sign-out, member isolation, blocking, API key rotation and Stats. Run a small production-like load test on staging, including password checks. Monitor Worker CPU limits, D1 quotas and analytics ingestion.
- Export D1 before changes, restrict backup access and test restoration in isolation. After a restore verify link IDs still correspond to the same analytics data. Use a separate dataset for independent environments.
- Follow the [cutover guide](sink.md) before binding go.example.net. Retain the previous Worker version for rollback.
