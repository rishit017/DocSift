"""Deterministic English document rules. All matches retain source lines."""
import re
from datetime import datetime
from decimal import Decimal

KINDS = {
    'Receipt': r'\b(?:sales |payment )?receipt\b',
    'Invoice': r'\binvoice\b',
    'Contract': r'\b(?:contract|agreement)\b',
    'Report': r'\breport\b',
    'Form': r'\bform\b'
}
MONEY = r'(?:\d{1,3}(?:,\d{3})+|\d{1,14})(?:\.\d{1,2})?'
CODE = r'USD|INR|CAD|GBP|AUD|EUR|NZD|JPY|CHF|SGD'
SYMBOLS = {'€': 'EUR', '£': 'GBP', '₹': 'INR'}
LABEL = re.compile(r"^([A-Za-z][\w ()#./-]{0,54}):\s*(.+)$")
DATES = ('%Y-%m-%d', '%d %B %Y', '%d %b %Y', '%B %d, %Y', '%b %d, %Y',
         '%d/%m/%Y', '%d-%m-%Y', '%m/%d/%Y')


def normal_date(value):
    for fmt in DATES:
        try:
            d = datetime.strptime(value, fmt)
        except ValueError:
            continue
        ambiguous = fmt in DATES[5:7] and d.day <= 12 and d.day != d.month
        return d.date().isoformat(), 'Ambiguous day and month' if ambiguous else ''
    return '', 'Unrecognized date'


def parse(pages, template=None):
    lines = [(p, s.strip()[:500]) for p, text in enumerate(pages, 1)
             for s in text.splitlines() if s.strip()][:4000]
    kind, reason = 'Unknown', 'No recognized heading'
    for page, line in lines[:15]:
        found = next((k for k, rx in KINDS.items() if re.search(rx, line, re.I)), None)
        if found:
            kind, reason = found, f'Page {page} · {line}'
            break
    if template:
        kind, reason = template['type'], 'Template · ' + template['name']

    values, evidence, flags, items = {}, {}, {}, []

    def collect(key, matches):
        sources = []
        choices = set()
        for value, page, line, issue in matches:
            if issue:
                flags[key] = issue
            if value:
                choices.add(value)
            if len(sources) < 5:
                sources.append(dict(page=page, line=line))
        evidence[key] = sources
        values[key] = next(iter(choices)) if len(choices) == 1 else ''
        if len(choices) > 1:
            flags[key] = 'Conflicting matches'
        elif not choices:
            flags.setdefault(key, 'Missing')

    def labeled(key, pattern, date=False):
        rx = re.compile(r'^(?:' + pattern + r')\s*(?::|#|\s)\s*(.+)$', re.I)
        matches = []
        for p, line in lines:
            if m := rx.match(line):
                value, issue = normal_date(m[1]) if date else (m[1], '')
                matches.append((value, p, line, issue))
        collect(key, matches)

    if kind in ('Invoice', 'Receipt'):
        labeled('Vendor', 'vendor|supplier|seller|merchant|store|from')
        labeled('Invoice number' if kind == 'Invoice' else 'Receipt number',
                kind + r'\s*(?:number|no\.?|id)|' + kind + r'(?=\s*[:#])')
        labeled('Date', r'(?:invoice |receipt |transaction )?date|issued(?: on)?', True)
        currencies = []
        for p, line in lines:
            for code in re.findall(r'\b(?:' + CODE + r')\b|[€£₹]', line.upper()):
                currencies.append((SYMBOLS.get(code, code), p, line, ''))
            if '$' in line and not currencies:
                flags['Currency'] = 'Dollar symbol alone is ambiguous'
        if currencies:
            flags.pop('Currency', None)
        collect('Currency', currencies)
        labels = {'Subtotal': 'sub[ -]?total|net amount',
                  'Tax': 'tax|total tax|vat|gst|sales tax',
                  'Total': 'total|grand total|invoice total|amount due|balance due|total amount'}
        for key, label in labels.items():
            matches = []
            for p, line in lines:
                m = re.fullmatch(r'(?:' + label + r')\b\s*(?:\(?\d+(?:\.\d+)?%\)?)?\s*:?\s*'
                                 r'(?:(?:' + CODE + r'|[$€£₹])\s*)?(' + MONEY +
                                 r')(?:\s*(?:' + CODE + r'))?', line, re.I)
                if m:
                    matches.append((format(Decimal(m[1].replace(',', '')), '.2f'), p, line, ''))
            collect(key, matches)
        if all(values[k] for k in labels):
            if Decimal(values['Subtotal']) + Decimal(values['Tax']) != Decimal(values['Total']):
                flags['Total'] = 'Subtotal plus tax differs from total'
        # Only accept an explicit table with exact row and subtotal reconciliation.
        rows = []
        for i, (_, line) in enumerate(lines):
            if re.fullmatch(r'Description\s*\|\s*Qty\s*\|\s*Unit price\s*\|\s*Amount', line, re.I):
                for p, row in lines[i+1:]:
                    if re.match(r'sub[ -]?total\b', row, re.I):
                        if rows and values['Subtotal'] and sum(Decimal(x['amount']) for x in rows) == Decimal(values['Subtotal']):
                            items = rows
                        break
                    cols = [v.strip() for v in row.split('|')]
                    if (len(cols) != 4 or not cols[0] or not re.fullmatch(r'[1-9]\d{0,5}', cols[1])
                            or not all(re.fullmatch(r'\d{1,10}\.\d{2}', s) for s in cols[2:])
                            or int(cols[1]) * Decimal(cols[2]) != Decimal(cols[3]) or len(rows) >= 50):
                        break
                    rows.append(dict(description=cols[0], qty=cols[1], price=cols[2], amount=cols[3], page=p, line=row))
                break
    elif kind == 'Contract':
        for key, rx in {'Title': 'title|contract title', 'Party A': 'party a|first party',
                        'Party B': 'party b|second party', 'Effective date': 'effective date|start date',
                        'End date': 'end date|expiry date', 'Reference': r'reference(?: number| no\.?)?|contract number'}.items():
            labeled(key, rx, key.endswith('date'))
    else:
        pairs = [(m[1].strip(), m[2], p, s) for p, s in lines if (m := LABEL.match(s))]
        keys = template['labels'] if template else list(dict.fromkeys(k for k, *_ in pairs))[:30]
        for key in keys or ['Title']:
            collect(key, [(v, p, s, '') for k, v, p, s in pairs if k.casefold() == key.casefold()])
    return dict(kind=kind, reason=reason, values=values, evidence=evidence, flags=flags, items=items)
