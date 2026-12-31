"""Page-local spatial rules. Boxes are fractions of the original upright page."""

import re
from collections import defaultdict
from dataclasses import dataclass
from decimal import Decimal
from statistics import median

from .rules import CODE, MONEY, SYMBOLS, normal_date


@dataclass(frozen=True, slots=True)
class Word:
    x: float
    y: float
    right: float
    h: float
    text: str
    box: tuple


def words(page, original=None):
    w, h = page.rect.width, page.rect.height
    result = []
    for x, y, r, b, text, *_ in page.get_text('words')[:5000]:
        # Embedded PDF text is returned in unrotated coordinates.
        if page.rotation:
            import pymupdf

            x, y, r, b = pymupdf.Rect(x, y, r, b) * page.rotation_matrix
        x, y, r, b = x / w, y / h, r / w, b / h
        box = (x, y, r, b)
        if original:
            xs, ys = zip(*(original(i, j) for i in (x, r) for j in (y, b)), strict=False)
            box = min(xs), min(ys), max(xs), max(ys)
        result.append(Word(x, y, r, b - y, text[:500].replace('\0', '�'), box))
    return result


def lines(tokens):
    center = height = 0.0
    row = []
    for word in sorted(tokens, key=lambda v: v.y + v.h / 2):
        if row and (
            abs(word.y + word.h / 2 - center) > 0.48 * min(word.h, height) or len(row) >= 120
        ):
            yield sorted(row, key=lambda v: v.x)
            row = []
        if not row:
            center, height = word.y + word.h / 2, word.h
        row.append(word)
    if row:
        yield sorted(row, key=lambda v: v.x)


def phrase(row):
    return ' '.join(w.text for w in row)


def box(row):
    return [
        round(max(0, min(1, fn(w.box[i] for w in row))), 5)
        for i, fn in enumerate((min, min, max, max))
    ]


def source(page, row, label=None):
    src = dict(page=page, line=phrase((label or []) + row)[:500], bbox=box(row))
    if label:
        src['labelBox'] = box(label)
    return src


def cells(row):
    group = []
    for word in row:
        if group and word.x - group[-1].right > 0.032:
            yield group
            group = []
        group.append(word)
    if group:
        yield group


def header(rows):
    """Require a prominent heading and independent seller context."""
    typical = median(w.h for row in rows for w in row)
    context = ' '.join(phrase(r) for r in rows[:10]).lower()
    for row in rows[:5]:
        if row[0].y > 0.24 or re.search(
            r'\b(bill(?:ed)? to|ship to|customer|buyer|client)\b', phrase(row), re.I
        ):
            break
        for group in cells(row):
            # OCR can merge a small emblem with a large title.
            if (
                len(group) > 2
                and re.fullmatch('[a-z][A-Z]', group[0].text)
                and '@' + group[1].text.lower() in context
            ):
                group = group[1:]
            title = phrase(group)
            if not re.fullmatch(r"[^\W\d_][\w &.,’'()-]{2,79}", title):
                continue
            if re.search(
                r'\b(invoice|receipt|statement|date|original|copy|tax|billing|address|payment|order|phone|email)\b',
                title,
                re.I,
            ):
                continue
            brand = re.sub('[^a-z0-9]', '', title.lower().split()[0])
            domain = len(brand) >= 4 and '@' + brand in context
            legal = re.search(r'\b(ltd|llc|inc|limited|corp|gmbh|plc)\b', title, re.I)
            prominent = group[0].h > typical * 1.24
            if domain or (prominent and (legal or re.search(r'\bbill to\b', context))):
                return group


def amount(text):
    # Only a single decimal comma with exactly two digits is unambiguous.
    if re.fullmatch(r'\d{1,14},\d{2}', text):
        text = text.replace(',', '.')
    m = re.fullmatch(
        r'(?:(?:' + CODE + r'|[$€£₹])\s*)?(' + MONEY + r')(?:\s*(?:' + CODE + r'))?', text, re.I
    )
    return format(Decimal(m[1].replace(',', '')), '.2f') if m else ''


def table(rows, page, subtotal):
    if not subtotal:
        return []
    for index, row in enumerate(rows):
        names = [w.text.lower().rstrip('.:') for w in row]

        def find(options, names=names):
            return next((i for i, n in enumerate(names) if n in options), -1)

        desc = find(('description', 'item', 'product', 'service'))
        qty = find(('qty', 'quantity', 'units'))
        price = find(('unit', 'rate', 'price'))
        total = find(('amount', 'total', 'extended'))
        if not 0 <= desc < qty < price < total or '|' in names:
            continue
        anchors = [row[j].x for j in (desc, qty, price, total)]
        start = (row[desc - 1].right + anchors[0]) / 2 if desc else 0
        items = []
        for line in rows[index + 1 :]:
            if re.search(
                r'\b(?:sub[ -]?total|net amount|tax|vat|gst|grand total)\b', phrase(line), re.I
            ):
                break
            cols = [
                [w for w in line if lo <= (w.x + w.right) / 2 < hi]
                for lo, hi in zip(
                    [start] + [a - 0.025 for a in anchors[1:]],
                    [a - 0.025 for a in anchors[1:]] + [1.1],
                    strict=False,
                )
            ]
            name, count, unit, value = map(phrase, cols)
            unit, value = amount(unit), amount(value)
            if (
                not name
                or len(name) > 500
                or not re.fullmatch(r'[1-9]\d{0,5}', count)
                or not unit
                or not value
                or int(count) * Decimal(unit) != Decimal(value)
                or len(items) >= 50
            ):
                return []
            items.append(
                dict(description=name, qty=count, price=unit, amount=value, **source(page, line))
            )
        if items and sum(Decimal(i['amount']) for i in items) == Decimal(subtotal):
            return items
    return []


LABELS = {
    'Vendor': r'vendor|seller|supplier|merchant|store|from',
    'Date': r'invoice date|receipt date|transaction date|issue date|date issued|date of issue|issued(?: on)?|date',
    'Currency': r'currency|prices in',
    'Subtotal': r'sub[ -]?total|net amount|net total',
    'Tax': r'(?:sales |total )?tax|vat|gst',
    'Total': r'grand total|invoice total|total amount|total due|amount due|balance due|total',
}


def normalize(key, number, raw):
    issue = ''
    if key == 'Date':
        value, issue = normal_date(raw)
    elif key == number:
        value = (
            raw
            if re.fullmatch(r'[\w][\w./-]{0,63}', raw)
            and re.search(r'\d', raw)
            and not normal_date(raw)[0]
            else ''
        )
    elif key == 'Vendor':
        value = (
            raw
            if re.search('[a-z]', raw, re.I)
            and not re.search(
                r'\b(bill to|ship to|customer|buyer|date|invoice|receipt|currency|subtotal|tax|total)\b',
                raw,
                re.I,
            )
            else ''
        )
    elif key == 'Currency':
        value = raw.upper() if re.fullmatch(CODE, raw, re.I) else ''
    else:
        value = amount(raw)
    return value, issue


def match_rows(rows, page, kind, add):
    number = kind + ' number'
    labels = {**LABELS, number: kind + r'(?: (?:no\.?|number|id)|\s*#)'}
    for i, row in enumerate(rows):
        # A table's Total column labels per-item amounts, never the invoice.
        if re.search(r'\b(qty|quantity|units)\b', phrase(row), re.I) and re.search(
            r'\b(rate|price|unit)\b', phrase(row), re.I
        ):
            continue
        groups = list(cells(row))
        for j, group in enumerate(groups):
            for key, pattern in labels.items():
                for n in range(min(4, len(group)), 0, -1):
                    label = group[:n]
                    name = phrase(label).lower().rstrip(':#').strip()
                    if not re.fullmatch(pattern, name, re.I) and not (
                        key == number and re.fullmatch(kind + r'\s*[:#]', phrase(label), re.I)
                    ):
                        continue
                    if name in ('store', 'from') and group[n:] and not phrase(label).endswith(':'):
                        if label[0].y > 0.25 or re.search(
                            r'\b(?:ship to|bill to|buyer|customer)\b',
                            ' '.join(phrase(r) for r in rows[max(0, i - 3) : i]),
                            re.I,
                        ):
                            continue
                    rest = group[n:]
                    if rest and rest[0].text in (':', '#', '-'):
                        rest = rest[1:]
                    if (
                        key == 'Tax'
                        and rest
                        and re.fullmatch(r'\(?\d+(?:\.\d+)?%\)?:?', rest[0].text)
                    ):
                        label = label + rest[:1]
                        rest = rest[1:]
                    if (
                        key in ('Tax', 'Subtotal', 'Total')
                        and rest
                        and re.fullmatch(CODE, rest[0].text, re.I)
                    ):
                        add('Currency', rest[0].text.upper(), source(page, rest[:1], label), 2, '')
                        rest = rest[1:]
                    options = [rest] if rest else []
                    if not rest and j + 1 < len(groups):
                        options.append(groups[j + 1])
                    if not rest and i + 1 < len(rows) and rows[i + 1][0].y - label[0].y < 0.06:
                        options.extend(
                            g for g in cells(rows[i + 1]) if abs(g[0].x - label[0].x) < 0.025
                        )
                    for candidate in options:
                        raw = phrase(candidate)
                        value, issue = normalize(key, number, raw)
                        if value and len(value) <= 500:
                            rank = (
                                1 if name in ('date', 'amount due', 'balance due', 'total due') else 2
                            )
                            add(key, value, source(page, candidate, label), rank, issue)
                            break
                    break


def apply_layout(result, pages):
    kind = result['kind']
    if kind not in ('Invoice', 'Receipt'):
        return
    hits = defaultdict(list)

    def add(key, value, src, rank, issue):
        hits[key].append((rank, value, src, issue))

    grouped = []
    for p, tokens in enumerate(pages, 1):
        rows = list(lines(tokens))
        grouped.append(rows)
        if not rows:
            continue
        match_rows(rows, p, kind, add)
        if p == 1 and not hits['Vendor'] and not result['values']['Vendor']:
            vendor = header(rows)
            if vendor:
                add(
                    'Vendor',
                    phrase(vendor),
                    source(p, vendor),
                    1,
                    'Inferred from heading · verify seller',
                )
        for w in tokens:
            if re.fullmatch(CODE, w.text, re.I) or w.text in SYMBOLS:
                add('Currency', SYMBOLS.get(w.text, w.text.upper()), source(p, [w]), 1, '')
    values, flags = result['values'], result['flags']
    for key, found in hits.items():
        if not found:
            continue
        rank = max(h[0] for h in found)
        best = [h for h in found if h[0] == rank]
        choices = {h[1] for h in best}
        result['evidence'][key] = [h[2] for h in best[:5]]
        values[key] = best[0][1] if len(choices) == 1 else ''
        flags.pop(key, None)
        if len(choices) > 1:
            flags[key] = 'Conflicting matches'
        elif issue := next((h[3] for h in best if h[3]), ''):
            flags[key] = issue
    if all(values[k] for k in ('Subtotal', 'Tax', 'Total')):
        if Decimal(values['Subtotal']) + Decimal(values['Tax']) != Decimal(values['Total']):
            flags['Total'] = 'Subtotal plus tax differs from total'
    if result['items'] and (
        not values['Subtotal']
        or sum(Decimal(i['amount']) for i in result['items']) != Decimal(values['Subtotal'])
    ):
        result['items'] = []
    if not result['items']:
        tables = [table(rows, p, values['Subtotal']) for p, rows in enumerate(grouped, 1)]
        valid = [items for items in tables if items]
        if len(valid) == 1:
            result['items'] = valid[0]
