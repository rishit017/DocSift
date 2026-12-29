# Local setup and testing

Use the [Windows quick start](../README.md). No Docker installation is required. The development launcher uses the PostgreSQL 17 binaries installed by npm, an isolated Python virtual environment, and a random processor token. It checks migrations on every launch. Configuration is optional. Copy `.env.example` to `.env` for overrides and keep it private.

| Listener | Purpose |
| --- | --- |
| 127.0.0.1:5173 | Vite UI and same-origin API proxy |
| 127.0.0.1:4100 | Internal Express listener |
| 127.0.0.1:8211 | Token-protected Python service |
| 127.0.0.1:55439 | Local PostgreSQL unless DATABASE_URL is supplied |

### Data

By default Windows stores business data under `%LOCALAPPDATA%\DocSift`, away from the source tree. The directory contains the PostgreSQL cluster, a generated development password file, logs and the private originals folder. Protect that directory with OS permissions and disk encryption. For a separate test installation, set `$env:DOCSIFT_HOME = "$env:LOCALAPPDATA\DocSift-Test"` **before** starting the launcher. Use a separate database too if overriding DATABASE_URL. Do not run two instances on the same ports.

Stop the application and database before taking a complete local backup. Preserve both the cluster and the original files. Changing storage modes does not migrate existing objects. The project does not read any earlier SQLite installation.

### Troubleshooting

- Use the exact URL printed in the quick start. Origin and host checks reject aliases. If a port is busy, stop the earlier instance before restarting.
- If Windows leaves the bundled database running after an interrupted terminal, confirm the data directory belongs to this installation. For the default directory, use `& .\node_modules\@embedded-postgres\windows-x64\native\bin\pg_ctl.exe -D "$env:LOCALAPPDATA\DocSift\postgres" -m fast -w stop`. Never remove a running server's lock file.
- With the server stopped, use `npx prisma generate` after changing the Prisma schema. Apply schema changes via migrations. The launcher automatically deploys pending migrations.
- OCR uses PyMuPDF's Tesseract integration. `npm run setup:ocr` unpacks English trained data from the installed npm package into `.local/tessdata`. If TESSDATA_PREFIX overrides that path, point it to a directory containing eng.traineddata or unset it. Restart, enable OCR in Settings and retry the failed job.
- The report in Settings checks for English data and service connectivity. Run the scan tests below to verify actual recognition.
- The development server reloads client changes. Restart after changes to server code, the service or environment variables.

### Verification

Start an isolated test workspace with `npm run dev`. In another PowerShell terminal run the following. Tests create synthetic accounts on the local instance. Chrome is required for the UI test. Set `$env:CHANNEL = 'msedge'` to use an installed Edge browser instead.

```powershell
npm run build
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
npm run fixtures
npm run evaluate
npm test
npm run ui
```

The fixtures command regenerates the synthetic examples. The evaluation writes results.json and lists mismatches. The integration test uses two accounts and tests protected endpoints, duplicate imports, persistence, failed processing and retry, templates and exports. The Playwright test saves desktop and mobile captures under .local. The browser test uses synthetic local registrations only.
