# Synthetic extraction evaluation

The [generator](../fixtures/generate.py) builds expected values from its inputs before processing. The [evaluator](../fixtures/evaluate.py) runs file inspection and extraction, compares the seven exact strings and checks for expected flags. See the [machine-readable output](../fixtures/results.json) and [expected values](../fixtures/expected.json).

| Exact matches | Invoices (18) | Receipts (18) |
| --- | ---: | ---: |
| Vendor | 17/18 | 17/18 |
| Document number | 17/18 | 17/18 |
| Date | 18/18 | 18/18 |
| Currency | 18/18 | 18/18 |
| Subtotal | 18/18 | 18/18 |
| Tax | 18/18 | 18/18 |
| Total | 18/18 | 18/18 |
| Populated targets | 121/123 | 121/123 |
| Expected blanks | 3/3 | 3/3 |
| All fields | 124/126 | 124/126 |
| Digital PDF fields | 69/70 | 69/70 |
| PNG fields | 28/28 | 28/28 |
| Scanned PDF fields | 27/28 | 27/28 |

For each type, example 06 has a vendor without a label. Example 07 uses a decimal comma for the total. Example 16 labels a transaction reference rather than the document number. The decimal-comma totals now match. The two unlabeled vendors lack corroborating seller details and the two transaction references are ambiguous. Those four targets stayed blank. The three expected blanks per type consist of two missing taxes and one conflict between totals. Ambiguous dates were checked against a day-first convention and required a review flag. They still need human confirmation.

All 36 headings were classified as expected. These are clean synthetic layouts using three fonts, several labels, page offsets, five currencies, different dates and rendered scans. The two types share patterns. The results do not measure performance on real customer documents, degraded photos, handwriting or unseen languages. Contract, report, template, malformed-file and line-item checks are separate functional tests and are outside the table.


## Four additional synthetic invoices

The two digital PDFs and two camera simulations were evaluated locally before and after the layout changes. The supplied folder contained no EXPECTED_RESULTS.csv, so the comparison below uses a manual transcription from the documents. These layouts informed development and are not a held-out accuracy estimate.

| Seller | Number | Issue date | Currency | Subtotal | Tax | Total | Before | After |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| Cedarline Office Supply | CL-2026-0427 | 2026-12-16 | INR | 5030.00 | 905.40 | 5935.40 | 2/7 | 7/7 |
| Vectorwell Components | VW-88419 | 2026-12-08 | GBP | 419.00 | 83.80 | 502.80 | 2/7 | 7/7 |
| Marigold Printworks | MPW-91382 | 2026-12-22 | INR | 3200.00 | 576.00 | 3776.00 | 2/7 | 7/7 |
| Bayshore Electrical Supply | BES-66087 | 2026-12-19 | USD | 393.00 | 27.51 | 420.51 | 1/7 | 7/7 |

Previously only the currencies and the first three totals matched. All other fields were missing. No populated target was incorrect in either run. All 12 item rows reconciled after processing. The Marigold photo produced “AS” for “A5” in a description, outside the seven fields. Arithmetic cannot verify description text.

[Independent tests](../tests/test_layout.py) generate different layouts and exercise conflict handling, source boxes, photo geometry and rejection of inconsistent rows.
