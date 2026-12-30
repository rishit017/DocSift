from io import BytesIO
from pathlib import Path
import unittest
from unittest.mock import patch

import pymupdf
from PIL import Image
from processor.engine import inspect, extract, preview
from processor.rules import parse


class ReaderTests(unittest.TestCase):
    def test_pdf_guards(self):
        for data in [b'%PDF-1.5', b'MZ', b'', bytes(10 * 1024**2 + 1)]:
            with self.assertRaises(ValueError):
                inspect(data, 'pdf')
        with pymupdf.open() as doc:
            doc.new_page()
            protected = doc.tobytes(encryption=pymupdf.PDF_ENCRYPT_AES_256, user_pw='example', owner_pw='secret')
            with self.assertRaisesRegex(ValueError, 'Unlock'):
                inspect(protected, 'pdf')
            for _ in range(12):
                doc.new_page()
            with self.assertRaisesRegex(ValueError, '12 pages'):
                inspect(doc.tobytes(), 'pdf')

    def test_images(self):
        buf = BytesIO()
        Image.new('L', (4001, 4000)).save(buf, format='PNG')
        with self.assertRaisesRegex(ValueError, 'megapixels'):
            inspect(buf.getvalue(), 'png')
        with self.assertRaisesRegex(ValueError, 'signature'):
            inspect(buf.getvalue(), 'jpg')
        buf = BytesIO()
        Image.new('L', (100, 100)).save(buf, format='JPEG')
        self.assertEqual(inspect(buf.getvalue(), 'jpeg'), 1)
        self.assertTrue(preview(buf.getvalue(), 'jpg', 1).startswith(b'\x89PNG'))

    def test_no_ocr(self):
        with patch('processor.engine.DATA', Path('nonexistent')):
            result = extract(Path('fixtures/invoice-15.pdf').read_bytes(), 'pdf', {})
            self.assertIn('OCR unavailable', result['warnings'][0])
            self.assertEqual(result['texts'], [''])

    def test_scans(self):
        for name in ('receipt-10.png', 'invoice-14.pdf'):
            source = Path('fixtures') / name
            result = extract(source.read_bytes(), source.suffix[1:], {})
            self.assertEqual(result['methods'], ['OCR'])
            self.assertEqual(result['evidence']['Date'][0]['page'], 1)
            self.assertEqual(result['flags']['Vendor'], 'OCR · check original')

    def test_ambiguous(self):
        data = parse(['Invoice\nVendor: A\nVendor: B\nDate: 04/06/2025\nSubtotal: 32\nTax: 2\nTotal: $36'])
        self.assertFalse(data['values']['Vendor'])
        self.assertEqual(len(data['evidence']['Vendor']), 2)
        for k in ['Date','Currency','Total','Vendor','Invoice number']:
            self.assertIn(k, data['flags'])
        self.assertEqual(parse(['An ordinary letter'])['kind'], 'Unknown')

    def test_line_items(self):
        data = 'Invoice\nDescription | Qty | Unit price | Amount\nPens | 2 | 4.00 | 8.00\nSubtotal: 8.00'
        self.assertEqual(len(parse([data])['items']), 1)
        self.assertFalse(parse([data.replace('2 |', '3 |')])['items'])
        self.assertFalse(parse([data.replace('Subtotal: 8', 'Subtotal: 9')])['items'])

    def test_other_types(self):
        for kind, key in [('Contract','Party A'), ('Form','Customer'), ('Report','Region')]:
            result = extract(Path('fixtures/'+kind.lower()+'.pdf').read_bytes(), 'pdf', {})
            self.assertEqual(result['kind'], kind)
            self.assertTrue(result['values'][key])
            self.assertEqual(result['methods'], ['PDF text','PDF text'])

    def test_wide_metadata_with_other_columns(self):
        result = parse(['Invoice\nSome company   Invoice: X-74\nSome street   Date: 2026-04-22\nSome town   Due date: 2026-05-01'])
        self.assertEqual(result['values']['Invoice number'], 'X-74')
        self.assertEqual(result['values']['Date'], '2026-04-22')
        self.assertFalse(result['values']['Vendor'])
        self.assertEqual(result['evidence']['Date'][0]['line'], 'Some street   Date: 2026-04-22')

    def test_summary_header_and_row(self):
        heading = 'Invoice Number   Invoice Date   Invoice Due Date   Charges'
        row = '7392   8/21/2025   9/21/2025   $10.50'
        result = parse([heading + '\n' + row])
        self.assertEqual(result['values']['Invoice number'], '7392')
        self.assertEqual(result['values']['Date'], '2025-08-21')
        self.assertFalse(result['values']['Total'])
        self.assertEqual([e['line'] for e in result['evidence']['Date']], [heading, row])
        for pages in ([heading], [heading, row], [heading + '\n7392  8/21/2025'],
                      ['Invoice Number Invoice Date']):
            result = parse(pages)
            self.assertFalse(result['values']['Invoice number'])
            self.assertIn('Invoice number', result['flags'])

    def test_unlabelled_scan_and_conflict(self):
        self.assertEqual(parse(['Market Street\n6/10/2019\nSales associate: Pat\n$99.00'])['kind'], 'Unknown')
        result = parse(['Invoice\nOffice   Invoice: A-1\nOffice   Invoice: B-1'])
        self.assertEqual(result['values']['Invoice number'], '')
        self.assertEqual(result['flags']['Invoice number'], 'Conflicting matches')
