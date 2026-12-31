from pathlib import Path
from io import BytesIO
import os
import pymupdf as pdf
from PIL import Image, ImageOps
from .rules import parse
from .camera import prepare
from .layout import words, apply_layout

DATA = Path(os.getenv('TESSDATA_PREFIX', '.local/tessdata'))
LIMIT = 16_000_000


def inspect(data, ext):
    if not 0 < len(data) <= 10 * 1024**2:
        raise ValueError('Use a non-empty file up to 10 MB.')
    if ext == 'pdf':
        if not data.startswith(b'%PDF-') or b'%%EOF' not in data[-2048:]:
            raise ValueError('Invalid or truncated PDF.')
        with pdf.open(stream=data, filetype='pdf') as doc:
            if doc.needs_pass:
                raise ValueError('Unlock the PDF before uploading.')
            if not doc.is_pdf or doc.is_repaired or not 1 <= len(doc) <= 12:
                raise ValueError('Choose an intact PDF with 1–12 pages.')
            for page in doc:
                if not all(1 <= d <= 10000 for d in page.rect[2:]):
                    raise ValueError('Unsupported page dimensions.')
                images = page.get_images()
                if sum(i[2] * i[3] for i in images) > LIMIT * 2:
                    raise ValueError('PDF page contains too much image data.')
            return len(doc)
    with Image.open(BytesIO(data), formats=['JPEG', 'PNG']) as im:
        if im.format != {'jpg': 'JPEG', 'jpeg': 'JPEG', 'png': 'PNG'}.get(ext):
            raise ValueError('Image signature does not match extension.')
        if im.width * im.height > LIMIT or getattr(im, 'n_frames', 1) != 1:
            raise ValueError('Use a single image up to 16 megapixels.')
        im.load()
    return 1


def raster(page, width=2200):
    z = min(3, width / max(page.rect.width, page.rect.height))
    return page.get_pixmap(matrix=pdf.Matrix(z, z), colorspace=pdf.csRGB, alpha=False)


def image(data):
    with Image.open(BytesIO(data)) as im:
        upright = ImageOps.exif_transpose(im)
        upright.thumbnail((2200, 2200))
        rgb = upright.convert('RGB')
        return pdf.Pixmap(pdf.csRGB, rgb.width, rgb.height, rgb.tobytes(), False)


def preview(data, ext, page):
    if ext == 'pdf':
        with pdf.open(stream=data, filetype='pdf') as doc:
            return raster(doc[page-1], 1800).tobytes('png')
    return image(data).tobytes('png')


def photo(data):
    with Image.open(BytesIO(data)) as im:
        im.thumbnail((2048, 2048))
        ImageOps.exif_transpose(im, in_place=True)
        gray, original = prepare(im)
    rgb = gray.convert('RGB')
    return pdf.Pixmap(pdf.csRGB, *rgb.size, rgb.tobytes(), False), original


def ocr(pix, original=None):
    if not (DATA / 'eng.traineddata').is_file():
        raise ValueError('English OCR unavailable. Run npm run setup:ocr, then retry.')
    pix.set_dpi(200, 200)
    with pdf.open(stream=pix.pdfocr_tobytes(language='eng', tessdata=str(DATA)), filetype='pdf') as doc:
        page = doc[0]
        return page.get_text(sort=True), words(page, original)


def extract(data, ext, config):
    texts, methods, warnings, layouts = [], [], [], []

    def read(text, tokens, render):
        method = 'PDF text'
        if len(''.join(text.split())) < 24:
            if config.get('ocr', True):
                try:
                    alternative, boxes = ocr(*render())
                    if alternative.strip():
                        text, method = alternative, 'OCR'
                        tokens = boxes
                except Exception:
                    warnings.append('OCR unavailable or failed. Check English data and retry.')
            else:
                warnings.append('OCR disabled in settings.')
        if len(text) > 40000:
            warnings.append(f'Page {len(texts)+1} truncated after 40,000 characters.')
        texts.append(text[:40000].replace('\x00','\ufffd'))
        layouts.append(tokens)
        methods.append(method if text.strip() else 'No text')
        if not text.strip():
            warnings.append(f'No text on page {len(texts)}.')
    if ext == 'pdf':
        with pdf.open(stream=data, filetype='pdf') as doc:
            for page in doc:
                read(page.get_text(sort=True), words(page), lambda: (raster(page),))
    else:
        read('', [], lambda: photo(data))
    result = parse(texts, config.get('template'))
    apply_layout(result, layouts)
    if 'OCR' in methods:
        for k, v in result['values'].items():
            if v:
                result['flags'].setdefault(k, 'OCR · check original')
    return dict(**result, texts=texts, methods=methods, warnings=list(dict.fromkeys(warnings)))
