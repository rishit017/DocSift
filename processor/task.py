"""Single-use child so stalled or crashing document readers can be terminated."""
import sys
import json
from .engine import inspect, extract, preview


def run():
    opts = json.loads(sys.stdin.buffer.readline())
    data = sys.stdin.buffer.read()
    ext = opts['ext']
    if opts['op'] == 'inspect':
        return json.dumps({'pages': inspect(data, ext)}).encode()
    if opts['op'] == 'preview':
        return preview(data, ext, opts['page'])
    return json.dumps(extract(data, ext, opts['config'])).encode()


if __name__ == '__main__':
    try:
        output = run()
    except ValueError as err:
        print(str(err)[:180])
        sys.exit(2)
    except Exception:
        sys.exit(1)
    sys.stdout.buffer.write(output)
