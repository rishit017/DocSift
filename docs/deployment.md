# Deployment considerations

For the Render demo with public registration, follow [the Render guide](render.md). The notes below describe broader hosting considerations.
Use the development launcher on a trusted workstation only. It runs a Vite server, a bundled PostgreSQL cluster under the signed-in user and local workers. The MVP has no public deployment, email verification, password recovery, antivirus, centralized audit trail or tenant administration.

For a managed installation:

1. Install from the lockfiles and generate the Prisma client on the target platform. Build with npm run build. Serve client/dist as static content with SPA fallback and same-origin /api forwarding. Preserve the external Host and Origin, restrict allowed hosts, set APP_ORIGIN to the exact HTTPS origin without a trailing slash and terminate TLS at a trusted proxy. Apply CSP and framing restrictions to the frontend too.
2. Use a dedicated PostgreSQL database, a restricted runtime role and backed-up private storage. Supply DATABASE_URL via the environment. Run npx prisma migrate deploy with migration privileges before the rollout. Test restoration of data and originals together.
3. Provide a strong shared PROCESSOR_TOKEN from a secret manager, set an absolute DOCSIFT_HOME and install English data with npm run setup:ocr. Start the Python virtual environment's uvicorn processor.api:app on 127.0.0.1 port 8211. Run node --import tsx server/index.ts under supervision on the same host. Never proxy the processor. Restrict access to the internal listeners. Isolate parsing in a low-privilege environment with OS memory and CPU limits, restricted egress and updated native libraries.
4. STORAGE=local stores private originals under DOCSIFT_HOME. STORAGE=s3 selects the AWS SDK adapter. Supply S3_BUCKET, AWS_REGION, optional S3_ENDPOINT for compatible providers and narrowly scoped runtime credentials. Require block-public-access, encryption and restrictive policies. No browser credentials or public object URLs are used. Test the provider separately before use. The S3 adapter has not been verified against a live bucket.
5. Add operational monitoring, backups, account controls, quotas and a retention policy before shared use. Review dependencies regularly. The database and object store cannot participate in one atomic transaction. Reconcile orphaned or missing objects after infrastructure failures. Export history does not retain a downloadable copy. Large collections need server-side list pagination, batched summaries and streaming exports. Current uploads are rate limited to 100 requests per minute per visible client IP. Plan proxy and worker limits before scaling.

These are deployment notes. No hosted infrastructure is provisioned by this project.
