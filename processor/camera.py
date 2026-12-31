"""Bounded photo correction. Return an inverse map to original upright pixels."""

from math import cos, radians, sin
from statistics import median

from PIL import Image, ImageFilter, ImageOps
import itertools


def edge(im, vertical, reverse):
    width, height = im.size
    if vertical:
        width, height = height, width
    pixels = im.load()
    samples = []
    for u in range(width // 5, width * 4 // 5, max(1, width // 100)):
        for j in range(height // 3):
            v = height - 1 - j if reverse else j
            point = (v, u) if vertical else (u, v)
            if pixels[point]:
                samples.append((u, v))
                break
    if len(samples) < 30:
        return None
    mid = median(y for x, y in samples)
    if min(mid, height - mid) < 4:
        return None
    mx = sum(x for x, y in samples) / len(samples)
    slope = sum((x - mx) * (y - mid) for x, y in samples) / sum((x - mx) ** 2 for x, y in samples)
    offset = median(y - slope * x for x, y in samples)
    if abs(slope) > 0.32 or sum(abs(slope * x + offset - y) < 3 for x, y in samples) < 0.85 * len(
        samples
    ):
        return None
    return slope, offset


def corners(gray):
    small = gray.copy()
    small.thumbnail((420, 420))
    mask = small.point(lambda v: 255 if v > 175 else 0)
    sides = [edge(mask, v, r) for v in (False, True) for r in (False, True)]
    if not all(sides):
        return
    points = []
    for i, j in [(0, 2), (1, 2), (1, 3), (0, 3)]:
        a, b = sides[i]
        c, d = sides[j]
        x = (c * b + d) / (1 - a * c)
        y = a * x + b
        x, y = x / small.width, y / small.height
        if not 0 <= min(x, y) <= max(x, y) <= 1:
            return
        points.append((x, y))
    if (
        min(
            points[3][0] - points[0][0],
            points[2][0] - points[1][0],
            points[1][1] - points[0][1],
            points[2][1] - points[3][1],
        )
        > 0.52
    ):
        return points


def tilt(gray):
    tiny = gray.copy()
    tiny.thumbnail((380, 380))
    ink = tiny.point(lambda v: 255 if v < 135 else 0)

    def score(angle):
        rows = ink.rotate(angle).resize((1, ink.height), Image.Resampling.BOX).tobytes()
        return sum((a - b) ** 2 for a, b in itertools.pairwise(rows))

    base = score(0)
    best = max(range(-7, 8), key=score)
    if best and score(best) > base * 1.35:
        return best
    return 0


def prepare(im):
    gray = im.convert('L')
    w, h = gray.size
    quad = corners(gray)
    if quad:
        tl, bl, br, tr = quad

        def original(x, y):
            return tuple(
                (1 - y) * ((1 - x) * tl[k] + x * tr[k]) + y * ((1 - x) * bl[k] + x * br[k])
                for k in (0, 1)
            )

        gray = gray.transform(
            (w, h),
            Image.Transform.QUAD,
            tuple(t for x, y in quad for t in (x * w, y * h)),
            Image.Resampling.BILINEAR,
        )
    else:
        angle = tilt(gray)
        if not angle:
            low, high = gray.getextrema()
            if 15 < high - low < 150:
                gray = ImageOps.autocontrast(gray)
            return gray, lambda x, y: (x, y)
        gray = gray.rotate(angle, Image.Resampling.BILINEAR, fillcolor=255)
        a, b = cos(radians(angle)), sin(radians(angle))

        def original(x, y):
            return (
                0.5 + a * (x - 0.5) - b * (y - 0.5) * h / w,
                0.5 + b * (x - 0.5) * w / h + a * (y - 0.5),
            )

    gray = ImageOps.autocontrast(gray, cutoff=(1, 2))
    return gray.filter(ImageFilter.UnsharpMask(1, 90, 3)), original
