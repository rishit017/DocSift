import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent))
from processor.engine import inspect, extract

scores = defaultdict(Counter)
errors = []
for case in json.loads((ROOT/'expected.json').read_text()):
    file = ROOT / case['name']
    data, ext = file.read_bytes(), file.suffix[1:]
    inspect(data, ext)
    result = extract(data, ext, {})
    stats = scores[case['kind']]
    stats['classified'] += int(result['kind'] == case['kind'])
    for key, expected in case['expected'].items():
        actual = result['values'].get(key)
        for group in (case['mode'], key, 'populated' if expected else 'blank'):
            stats[group] += int(actual == expected)
            stats[group + ' targets'] += 1
        if actual != expected:
            errors.append([file.name, key, expected, actual])
    for key in case['flags']:
        if key not in result['flags'] or result['flags'][key].startswith('OCR'):
            errors.append([file.name, key, 'missing flag'])
report = json.dumps(dict(scores=scores, mismatches=errors), indent=2)
print(report)
(ROOT/'results.json').write_text(report)
