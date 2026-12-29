# Architecture

The React client uses a single origin and a Vite development proxy for /api. Express owns users, sessions, metadata, storage keys, validation, work dispatch and exports. Prisma migrations create PostgreSQL tables for users, sessions, documents, jobs, templates and exports. The Python service is stateless. It receives bytes from Express and never needs a storage key from the client.

### API

All routes below have the /api prefix. Mutations require the configured Origin and X-DocSift header set to 1. Authentication uses a random HttpOnly SameSite=Strict cookie with a seven-day expiry. PostgreSQL stores a digest of the token. Passwords use scrypt with a unique random salt. User IDs always come from the session.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | /session | Boolean sign-in status |
| POST | /register, /login, /logout | Start or end a session |
| GET, PUT | /me | Profile and extraction preferences |
| GET | /status | Language data availability, storage mode and account bytes |
| GET, POST | /templates | List or create a named Form or Report template |
| DELETE | /templates/:id | Remove a template without changing existing jobs |
| GET, POST | /documents | List summaries or upload one raw octet-stream body with name and optional template query parameters |
| GET, DELETE | /documents/:id | Fetch or remove a document and original |
| GET | /documents/:id/job, /documents/:id/extraction | Job status and immutable processor result |
| GET | /documents/:id/preview?page=1 | Rendered PNG, never active PDF content |
| POST | /documents/:id/retry | Requeue a failed record with current OCR preference |
| PUT | /documents/:id/review | Save draft, review or reopen with optimistic updated timestamp |
| GET, POST | /exports | Recent history or generate a download with format, optional ids, kind and columns |

### Processor contract

Express calls loopback FastAPI with the generated authorization token. GET /health reports English language data presence. POST /inspect, /preview and /extract receive bytes, an ext query parameter, optional 1-based page and a JSON X-Config header for OCR and a snapshotted template. Inspection returns page count, preview returns PNG and extraction returns the shared Zod extraction shape. This includes kind, reason, per-page texts and methods, field values, flags, source lines with page numbers, warnings and reconciled items. Document content never controls a command. Each operation uses a fixed Python child entry point. Its timeout is 15 seconds for inspection or rendering and 80 seconds for extraction. At most three children run per service instance.

PDFs require an intact signature and trailer, no password, acceptable page dimensions, bounded image counts by pixel area and at most 12 pages. PNG and JPEG must match their extension, be single-frame and contain at most 16 million pixels. Maximum file size is 10 MiB. Embedded text is read page by page. Below 24 non-whitespace characters, an enabled OCR pass attempts a bounded raster. Stored text is capped at 40,000 characters per page. Rules inspect the first 4,000 nonempty lines and up to 500 characters per line.

### State and consistency

Each original has a generated UUID. The account and SHA-256 hash are unique together. Concurrent duplicate inserts clean up the losing object. A new document and job are created together. Workers claim due jobs with a conditional transaction, assign a 130-second lease and verify the lease again when committing. Interrupted jobs become available at expiry. Two workers run by default, capped at three per API process. Transient failures retry after three and six seconds. Invalid reads fail immediately. Manual retry resets the attempt count. No successful job marks a record reviewed.

The extracted record remains separate from the editable draft. All fields need values before approval. Monetary values accept at most two decimal places. The subtotal plus tax must equal the total. A table must use the explicit pipe-separated Description, Qty, Unit price, Amount header and match both row arithmetic and subtotal. Shipping or discounts outside those fields can keep a record in draft. Do not enter a fictitious amount to make it balance.

Exports recheck ownership, reviewed status and revisions. JSON preserves text values and structured rows. CSV quotes and neutralizes spreadsheet formulas. Excel uses numeric financial amounts and text for other fields. History records generation, not confirmation that a browser saved the file. Dashboard counts and latest activity reflect current records. Exported counts distinct retained records ever exported. Date filtering and ten-row pagination run on the downloaded summaries.
