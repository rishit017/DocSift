# DocSift

DocSift turns PDFs and scans into records that a person can check and export. The default installation runs on your machine, including PostgreSQL, English Tesseract OCR and private file storage. No cloud credentials or hosted AI are required.

## Windows quick start

Open the project root in VS Code. Use Node.js 24 x64 and Python 3.13 x64. Run the following once in PowerShell. Installation downloads dependencies.

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r processor\requirements.lock
npm ci
```

Run this from the project root on each start.

```powershell
npm run dev
```

Open [DocSift](http://127.0.0.1:5173) using the numeric loopback address. Register a local account with a password of at least 10 characters. Leave the terminal open and stop the services with Ctrl+C. Stop before reinstalling packages or regenerating Prisma on Windows. See [local setup](docs/setup.md) for ports, storage, troubleshooting and testing.

## First review

1. Upload `fixtures/invoice-00.pdf`, `fixtures/receipt-14.pdf` and `fixtures/contract.pdf`. Try uploading a file again to open its existing record.
2. Open **Review queue**. Compare candidate fields with the original. Select the source text under a field to jump to its page. Check raw text if a value looks wrong. Use Alt + Left or Right to change pages.
3. Edit the fields, name, tags or notes. Use Ctrl + S to save a draft. Only mark reviewed after verifying the original. Reopen the record to edit again.
4. In **Exports**, select records or leave the selection empty for all reviewed records of the chosen type. Choose fields and CSV, Excel or JSON. Export history stores metadata.
5. For forms, create an Order template with labels `Customer, Order ID, City` and select it when uploading `fixtures/form.pdf`.

## Scope

The review queue and job state persist across restarts. Extraction uses explicit English patterns. Missing values stay blank. Ambiguous numeric dates use a flagged day-first candidate. A bare dollar sign never decides the currency. The account currency is an optional manual shortcut. A document with unreadable text enters Failed and retains its original for preview or retry. The reader uses PDF and OCR word positions to link nearby labels and values. It flags inferred seller headings for review and accepts simple decimal commas with two fractional digits. Single-page item tables require positive integer quantities, matching line amounts and a matching subtotal. Handwriting, complex tables and mixed number formats still need manual review.

The [evaluation report](docs/evaluation.md) covers 36 synthetic financial documents and identifies misses. See [architecture](docs/architecture.md) for the API, validation, storage and job design, and [deployment](docs/deployment.md) before any shared use. Local development is not a hardened deployment.

Hosted demo: [Render deployment and verification](docs/render.md). Local setup is unchanged.
