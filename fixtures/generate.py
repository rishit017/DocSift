"""Expected results come from input values, independently of the reader."""
from pathlib import Path
import datetime
import json
import pymupdf as pdf

ROOT = Path(__file__).parent
cases = []
for i in range(36):
    kind = 'Invoice' if i < 18 else 'Receipt'
    n = i % 18
    day = datetime.date(2025, n % 12 + 1, 14 + n % 12)
    vendor = ['Northline Supply', 'Beacon Print', 'Atlas Works', 'Market Street Goods'][n % 4]
    code = ['USD','INR','GBP','EUR','CAD'][n % 5]
    ref = f'{72000 + i}'
    sub = (i + 1) * 85
    tax = sub / 10
    amount = sub + tax
    flags = []
    when = day.strftime(['%Y-%m-%d','%d %b %Y','%d/%m/%Y'][n % 3])
    if n in (5, 14):
        when = '03/04/2025'
        day = datetime.date(2025, 4, 3)
        flags.append('Date')
    lines = [kind.upper(), ('Vendor' if kind == 'Invoice' else 'Merchant') + ': ' + vendor,
             kind + [' No: ', ' number: ', ' # '][n % 3] + ref,
             'Date: ' + when, 'Currency: ' + code]
    if n in (0, 4):
        lines += ['Description | Qty | Unit price | Amount', f'Paper | {i+1} | 85.00 | {sub:.2f}']
    lines += [('Net amount' if n % 2 and n != 4 else 'Subtotal') + f': {sub:,.2f}']
    if n not in (3, 12):
        lines += [['Tax', 'GST', 'VAT'][n % 3] + f': {tax:.2f}']
    else:
        flags.append('Tax')
    lines += [('Grand total' if n % 2 else 'Total') + f': {amount:,.2f}']
    if n == 8:
        lines.append('Total: 911.00')
        flags.append('Total')
    expected = {'Vendor': vendor, kind + ' number': ref, 'Date': day.isoformat(),
                'Currency': code, 'Subtotal': f'{sub:.2f}', 'Tax': '' if 'Tax' in flags else f'{tax:.2f}',
                'Total': '' if n == 8 else f'{amount:.2f}'}
    # Challenge layouts with known targets and nonstandard labels or locales.
    if n == 6:
        lines[1] = vendor
    elif n == 7:
        lines[-1] = f'Total: {amount:.2f}'.replace('.', ',')
    elif n == 16:
        lines[2] = 'Transaction reference: ' + ref
    doc = pdf.open()
    page = doc.new_page(width=550, height=620)
    for j, s in enumerate(lines):
        page.insert_text((40 + (n % 3) * 14, 60 + j * (32 + n % 5)), s,
                         fontname=['helv','cour','tiro'][n % 3], fontsize=16 if j else 20)
    stem = kind.lower() + f'-{n:02}'
    if n < 10:
        path = ROOT / (stem + '.pdf')
        doc.save(path, no_new_id=True)
        mode = 'digital'
    else:
        pix = page.get_pixmap(matrix=pdf.Matrix(2, 2), colorspace=pdf.csGRAY)
        if n < 14:
            path = ROOT / (stem + '.png')
            pix.save(path)
            mode = 'image'
        else:
            path = ROOT / (stem + '.pdf')
            scan = pdf.open()
            scan.new_page(width=550,height=620).insert_image(page.rect, pixmap=pix)
            scan.save(path, deflate=True, no_new_id=True)
            mode = 'scan'
    cases.append(dict(name=path.name, mode=mode, kind=kind, expected=expected, flags=flags))
for name, lines in {
    'contract': ['SERVICE AGREEMENT','Title: Annual maintenance','Party A: Atlas Works',
                 'Party B: Beacon Print','Effective date: 2025-03-01','End date: 2026-03-01','Reference: M-800'],
    'form': ['ORDER FORM','Customer: Atlas Works','Order ID: AS-172','City: Chennai'],
    'report': ['MONTHLY REPORT','Region: East','Period: July','Orders: 120']
}.items():
    doc = pdf.open()
    doc.new_page().insert_text((50,60), '\n'.join(lines),fontsize=16)
    doc.new_page().insert_text((50,60), 'Page two of the synthetic example.')
    doc.save(ROOT / (name+'.pdf'), no_new_id=True)
(ROOT/'expected.json').write_text(json.dumps(cases, indent=2))
