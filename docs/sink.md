# Moving go.example.net from Sink

No script here contacts Sink, changes DNS or deploys a Worker. Keep all exports outside the repository. Treat destinations, comments and backup data as confidential.

## Inventory and rehearse

1. Record the current Worker, custom domain or route, DNS, cache behavior, query forwarding, path case rules and rollback steps. Export all links, including expired links, from Sink as JSON. Keep a separate copy of historical statistics. Do not use a partial export page.
2. Review the [Sink export handler](https://github.com/ccbikai/Sink/blob/master/server/api/link/export.get.ts) and [link schema](https://github.com/ccbikai/Sink/blob/master/shared/schemas/link.ts) against your installed version. The importer accepts an array or a complete object with a links array. It validates a reported count and refuses list_complete=false.
3. Choose an existing owner ID in the target database. Put go.example.net first in vars.DOMAINS. The importer reads wrangler.jsonc using strict JSON. Keep it free of comments and trailing commas.
4. Run a dry validation first. Replace 123 with the verified owner ID.

```sh
node scripts/sink.js /private/path/sink.json 123
node scripts/sink.js /private/path/sink.json 123 /private/path/import.sql.local
```

The second command creates a new file without overwriting an existing one. Review the SQL locally. Use a disposable D1 database for the first import. Ensure that owner exists there. Compare every slug, hostname, destination, status and expiration against the export.

| Sink                        | CleanerLinks                                                                   |
| --------------------------- | ------------------------------------------------------------------------------ |
| slug                        | Preserved exactly, including case. One segment, up to 128 URL-safe characters. |
| url                         | Parsed and serialized as an HTTP(S) URL. Verify signed URLs carefully.         |
| domain                      | Configured host, or first configured host if absent                            |
| comment, description, title | First nonempty value becomes the private description                           |
| expiration, createdAt       | Unix seconds. Missing creation time defaults to import time.                   |
| owner                       | All rows assigned to the specified account                                     |

Passwords, warning pages, forwarding, proxying, cloaking and device or geography rules need individual review. The script stops on recognized incompatible settings. Keep those links out of the automatic batch and recreate their protections manually before switching traffic. Unknown fields can be ignored, so inspect your export before importing. Tags, media, preview overrides, historical counts and old internal IDs do not transfer. Check global Sink rules separately. There is no automatic alias for alternate casing or trailing slashes.

## Cutover and rollback

Freeze edits in Sink. Take a final export, repeat validation and back up D1. With the verified target selected, run the following once.

```sh
npx wrangler d1 execute cleanerlinks --remote --file=/private/path/import.sql.local
npx wrangler d1 execute cleanerlinks --remote --command="SELECT domain, count(*) FROM links GROUP BY domain"
```

Duplicate paths fail instead of overwriting records. Inspect the database after any failure before retrying. Test with a staging copy, then transfer the production hostname from Sink to CleanerLinks in Cloudflare. Match the management and public routes in your deployment configuration. Check redirects without following them.

```sh
curl -sS -D - -o /dev/null https://go.example.net/KNOWN_PATH
```

Expect HTTP 302, the correct Location, no Set-Cookie and no-store. Also check password forms, missing paths, expired links, dashboards and aggregate counts. If a check fails, restore Sink's original route and DNS, and verify known links again. Keep both data sets until the observation period ends. Reconcile any changes made after cutover before rolling back.
