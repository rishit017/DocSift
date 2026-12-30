import os
import sys
import json
import secrets
import subprocess
import threading
from typing import Literal

from fastapi import FastAPI, HTTPException, Header, Body, Response
from .engine import DATA

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
slots = threading.BoundedSemaphore(1 if os.getenv("NODE_ENV") == "production" else 3)
token = os.environ['PROCESSOR_TOKEN']


def authorize(key):
    if not token or not secrets.compare_digest(key, token):
        raise HTTPException(403)


@app.get('/health')
def health(authorization: str = Header('')):
    authorize(authorization)
    return {'ocr': (DATA / 'eng.traineddata').is_file()}


@app.post('/{op}')
def handle(op: Literal['inspect', 'extract', 'preview'], ext: Literal['pdf','png','jpg','jpeg'],
           page: int = 1, authorization: str = Header(''), data: bytes = Body(),
           x_config: str = Header('{}')):
    authorize(authorization)
    if len(data) > 10 * 1024**2:
        raise HTTPException(413)
    if not slots.acquire(timeout=5):
        raise HTTPException(503, 'Processor busy. Retry shortly.')
    try:
        options = dict(op=op, ext=ext, page=page, config=json.loads(x_config))
        child_env = {k: v for k,v in os.environ.items() if k.upper() in
                     {'SYSTEMROOT', 'WINDIR', 'PATH', 'TEMP', 'TMP', 'TESSDATA_PREFIX', 'LANG'}}
        child = subprocess.run([sys.executable, '-m', 'processor.task'], env=child_env,
                               input=json.dumps(options).encode() + b'\n' + data,
                               capture_output=True, timeout=80 if op == 'extract' else 15)
    except subprocess.TimeoutExpired:
        raise HTTPException(504, 'Document reader timed out.')
    finally:
        slots.release()
    if child.returncode:
        message = child.stdout.decode(errors='replace').strip() if child.returncode == 2 else ''
        raise HTTPException(422, message or 'Cannot read this file. Check for damage or an invalid format.')
    return Response(child.stdout, media_type='image/png' if op == 'preview' else 'application/json')
