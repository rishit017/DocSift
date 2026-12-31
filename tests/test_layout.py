"""Independent layouts, generated in memory without invoice-specific strings in the reader."""

import unittest
from io import BytesIO

import pymupdf
from PIL import Image, ImageDraw

from processor.camera import prepare
from processor.engine import extract, photo


def read(rows):
    with pymupdf.open() as doc:
        page = doc.new_page(width=600, height=800)
        for y, cells in rows:
            for x, text in cells:
                page.insert_text((x, y), text, fontsize=11)
        return extract(doc.tobytes(), 'pdf', {})


class LayoutTests(unittest.TestCase):
    def test_seller_context(self):
        result = read(
            [
                (35, [(30, 'Inkwell Design'), (440, 'INVOICE')]),
                (54, [(30, 'sales@inkwell.example')]),
                (90, [(30, 'BILL TO')]),
                (110, [(30, 'Birch Lane LLC')]),
                (160, [(30, 'Invoice No.'), (460, 'D-101')]),
            ]
        )
        self.assertEqual(result['values']['Vendor'], 'Inkwell Design')
        self.assertIn('Inferred', result['flags']['Vendor'])
        self.assertEqual(result['values']['Invoice number'], 'D-101')

    def test_stacked_columns(self):
        result = read(
            [
                (40, [(30, 'INVOICE')]),
                (75, [(30, 'Buyer'), (230, 'Supplier')]),
                (94, [(30, 'Ocean Imports'), (230, 'Hillcrest Tools')]),
                (
                    135,
                    [(30, 'Due date'), (170, 'Invoice ID'), (330, 'Date issued'), (500, 'Currency')],
                ),
                (154, [(30, '2027-03-01'), (170, 'R-90'), (330, '12 Jan 2027'), (500, 'CAD')]),
                (200, [(30, 'Previous balance'), (400, '25.00')]),
                (230, [(30, 'Net amount'), (400, '50.00')]),
                (260, [(30, 'Sales tax'), (400, '5.00')]),
                (290, [(30, 'Invoice total'), (400, '55.00')]),
                (320, [(30, 'Balance due'), (400, '80.00')]),
            ]
        )
        self.assertEqual(
            result['values'],
            {
                'Vendor': 'Hillcrest Tools',
                'Invoice number': 'R-90',
                'Date': '2027-01-12',
                'Currency': 'CAD',
                'Subtotal': '50.00',
                'Tax': '5.00',
                'Total': '55.00',
            },
        )
        src = result['evidence']['Date'][0]
        self.assertGreater(src['bbox'][1], src['labelBox'][1])

    def test_receipt_columns(self):
        def sale(quantity, subtotal):
            return read(
                [
                    (30, [(25, 'Receipt # 00198'), (350, 'Date: 04/06/2025')]),
                    (60, [(25, 'Merchant: Signal Books')]),
                    (100, [(25, 'Product'), (270, 'Quantity'), (370, 'Rate'), (475, 'Total')]),
                    (123, [(25, 'Ink set 12'), (270, quantity), (370, '2.50'), (475, '7.50')]),
                    (146, [(25, 'Folders'), (270, '2'), (370, '1.00'), (475, '2.00')]),
                    (190, [(270, 'Subtotal'), (475, subtotal)]),
                    (220, [(270, 'VAT (10%)'), (475, '0.95')]),
                    (250, [(270, 'Grand total'), (475, 'EUR 10.45')]),
                ]
            )

        result = sale('3', '9.50')
        self.assertEqual(result['values']['Total'], '10.45')
        self.assertEqual(result['values']['Receipt number'], '00198')
        self.assertIn('Ambiguous', result['flags']['Date'])
        self.assertEqual([i['description'] for i in result['items']], ['Ink set 12', 'Folders'])
        self.assertFalse(sale('4', '9.50')['items'])
        self.assertFalse(sale('3', '10.00')['items'])

    def test_shipping_and_conflicts(self):
        result = read(
            [
                (30, [(20, 'Invoice')]),
                (60, [(20, 'Ship to')]),
                (80, [(20, 'Store floor 2')]),
                (110, [(20, 'Due date: 2026-11-20')]),
                (155, [(20, 'Previous balance: 170.00')]),
                (180, [(20, 'Total'), (430, '120.00')]),
                (220, [(20, 'Total'), (430, '125.00')]),
            ]
        )
        for key in ('Date', 'Vendor', 'Total'):
            self.assertFalse(result['values'][key])
        self.assertEqual(result['flags']['Total'], 'Conflicting matches')

    def test_exif_and_photo_mapping(self):
        im = Image.new('RGB', (500, 700), '#252525')
        ImageDraw.Draw(im).polygon([(40, 60), (60, 640), (450, 670), (475, 35)], fill='white')
        _, project = prepare(im)
        self.assertAlmostEqual(project(0, 0)[0], 0.08, delta=0.015)
        self.assertAlmostEqual(project(1, 1)[1], 670 / 700, delta=0.015)
        exif = im.getexif()
        exif[274] = 6
        data = BytesIO()
        im.save(data, 'JPEG', exif=exif)
        pix, _ = photo(data.getvalue())
        self.assertEqual((pix.width, pix.height), (700, 500))

    def test_ocr_coordinates(self):
        from pathlib import Path

        result = extract(Path('fixtures/receipt-10.png').read_bytes(), 'png', {})
        x, y, right, bottom = result['evidence']['Date'][0]['bbox']
        self.assertTrue(0 <= x < right <= 1 and 0 <= y < bottom <= 1)
