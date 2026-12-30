# Deploy DocSift with public registration
The landing page and sample walkthrough need no account. Anyone can register a private workspace with a name, email address and password. Use synthetic documents only.

## 1. Persistent services
Use a dedicated PostgreSQL database and a **private** S3-compatible bucket. Do not use Render's ephemeral filesystem for either. One Supabase project can provide both:
- Create a private bucket named `docsift-originals`. Do not add anonymous/public bucket policies. Use server-only S3 credentials. Use a dedicated project because S3 access keys can have broad project scope.
- Create a non-public Postgres schema named `docsift` and a login that owns this schema and can run the bundled migrations. Do **not** expose this schema through Supabase's Data API. Disable the Data API if unused. Never use Supabase's anon or service-role HTTP keys as PostgreSQL passwords or S3 keys.
- Use a PostgreSQL direct URL (if reachable) or **session pooler**, not the transaction pooler for migrations. Copy the exact host, user, region and port from the project's Connect screen. Percent-encode the password. Include `schema=docsift`, `sslmode=require`, and `connection_limit=3` as query parameters. Keep this URL out of Git and screenshots.

## 2. Render
Put this candidate on a branch of your own repo, or a separate repo. In Render choose **New → Blueprint**, pick that repo and branch, and review the free Docker web service. This blueprint creates no database or storage. Enter:
- `DATABASE_URL`: the PostgreSQL connection above.
- `S3_ENDPOINT`: exact HTTPS S3-compatible endpoint shown in your storage provider's S3 settings, without the bucket name.
- `S3_BUCKET`: private bucket name. `AWS_REGION`: exact storage region.
- `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`: corresponding server-side S3 credentials.
- `APP_ORIGIN`: leave unset for the default Render address (the process reads `RENDER_EXTERNAL_URL`). For a custom domain, set its exact HTTPS origin without a trailing slash and visit that domain. Do not use a wildcard or localhost.
- Docker provides `STORAGE=s3` and reads Render's `PORT`. Health check: `/healthz`. Don't add a second web service or expose port 8211. Use one instance, one worker. No periodic keep-awake pings.

At every start, the supervisor applies Prisma migrations, waits for the authenticated local Python OCR processor, and starts Node. The container runs as an unprivileged user. A failed child exits the service; logs show which phase failed. Frontend and API share one domain. The health check confirms DB + processor availability, **not** read/write access to the bucket.
 
## 3. Verify before sharing
1. Open the HTTPS URL and refresh a deep link such as /features. Verify landing navigation and mobile layout.
2. Register with a name, email address and password. Upload a synthetic PDF from fixtures. Wait for extraction, review a field and export.
3. Verify the private bucket contains an object under originals/, and that its public URL cannot read the bytes. Restart the service; confirm the same account can still read/export the same document. Delete that document and check its stored object is removed.
4. Try a second account; it must not see the first account's documents.
5. If boot fails, check migrations/SSL/DB network access first. If upload fails, verify endpoint, access keys, private bucket and region (never log secrets).

Each production account can store up to 20 documents and 25 MiB of originals, with a 10 MiB limit per file. Registration is public, so monitor aggregate database and bucket usage. Request rate limits still apply. Cold starts and OCR memory use can interrupt a free deployment. Use sample files only. Review security and retention policies before handling sensitive data.

## Windows / VS Code
Open the folder containing package.json. For normal development follow [the local instructions](setup.md); no new cloud credentials are needed. For a production rehearsal using your own non-production services, use Docker Desktop:
```powershell
docker build -t docsift-demo .
docker run --rm --env-file .env.render.local -p 127.0.0.1:10000:10000 docsift-demo
```
Supply the variables above in the untracked file and put an HTTPS reverse proxy for APP_ORIGIN in front of port 10000. Plain HTTP localhost is only suitable for checking /healthz and public pages, not validating secure session cookies.
