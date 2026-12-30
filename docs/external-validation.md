# Independent document validation — 30 December 2026
Baseline: DocShift commit 2cc27df. This limited benchmark uses publicly published Microsoft sample documents, not private customer invoices, and is not evidence of real-world production accuracy. Five files represent only three distinct layouts, two of which have PDF/image variants.

| Public sample | Processing method | Baseline | Candidate |
|---|---|---|---|
| [Sample invoice PDF](https://raw.githubusercontent.com/Azure-Samples/cognitive-services-REST-api-samples/master/curl/form-recognizer/sample-invoice.pdf) | PDF text | Correct subtotal, tax and invoice total; missing number/date/vendor | Number and date now read correctly; vendor still missing |
| [Invoice image](https://raw.githubusercontent.com/Azure-Samples/cognitive-services-REST-api-samples/master/curl/form-recognizer/invoice_sample.jpg) | OCR | Correct subtotal, tax and invoice total; missing number/date/vendor | Number and date now read correctly; vendor still missing |
| [Compact invoice PDF](https://raw.githubusercontent.com/Azure/azure-sdk-for-python/main/sdk/documentintelligence/azure-ai-documentintelligence/samples/sample_forms/forms/Invoice_1.pdf) | PDF text | Incorrect number from table header; missing date | Number and issue date now read correctly; other fields still need review |
| [Compact invoice image](https://raw.githubusercontent.com/Azure-Samples/cognitive-services-REST-api-samples/master/curl/form-recognizer/simple-invoice.png) | OCR | Invoice recognized; missing structured fields | Unreadable headings still prevent safe extraction |
| [Sample receipt](https://raw.githubusercontent.com/Azure/azure-sdk-for-python/main/sdk/formrecognizer/azure-ai-formrecognizer/tests/sample_forms/receipt/contoso-receipt.png) | OCR | Unknown type and missing fields | Remains unknown; insufficient evidence for reliable classification |

Six invoice-number/date results improved across three files. Missing and ambiguous values must be reviewed; currency is not assumed from a dollar sign alone. The original 36 synthetic invoice/receipt fixture benchmark remains 246/252 exact field matches. No claim of accuracy for arbitrary layouts, handwriting, or real customer documents. The candidate does not include externally downloaded test documents; sources above allow independent reproduction.
