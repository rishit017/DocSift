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
| Total | 17/18 | 17/18 |
| Populated targets | 120/123 | 120/123 |
| Expected blanks | 3/3 | 3/3 |
| All fields | 123/126 | 123/126 |
| Digital PDF fields | 68/70 | 68/70 |
| PNG fields | 28/28 | 28/28 |
| Scanned PDF fields | 27/28 | 27/28 |

For each type, example 06 has a vendor without a label. Example 07 uses a decimal comma for the total. Example 16 labels a transaction reference rather than the document number. Those six targets remained empty. The three expected blanks per type consist of two missing taxes and one conflict between totals. Ambiguous dates were checked against a day-first convention and required a review flag. They still need human confirmation.

All 36 headings were classified as expected. These are clean synthetic layouts using three fonts, several labels, page offsets, five currencies, different dates and rendered scans. The two types share patterns. The results do not measure performance on real customer documents, degraded photos, handwriting or unseen languages. Contract, report, template, malformed-file and line-item checks are separate functional tests and are outside the table.
