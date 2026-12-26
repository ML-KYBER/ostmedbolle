import io
import math
import shutil
from pathlib import Path

import numpy as np
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent.parent
SRC = ROOT / 'site/assets/caveat-brush-400.woff2'
FALLBACK = ROOT / 'site/kort/fonts/Noto Sans Medium'
NAME = 'Caveat Brush Regular'
OUT = ROOT / 'site/kort/fonts' / NAME

SCALE = 1.25
SS = 8
BUF = 3
RADIUS = 8
CUTOFF = 0.25
TOP = 25


def varint(v: int) -> bytes:
    out = bytearray()
    while True:
        b = v & 0x7F
        v >>= 7
        if v:
            out.append(b | 0x80)
        else:
            out.append(b)
            return bytes(out)


def key(field: int, wire: int) -> bytes:
    return varint(field << 3 | wire)


def zz(v: int) -> int:
    return (v << 1) ^ (v >> 31)


def msg(field: int, data: bytes) -> bytes:
    return key(field, 2) + varint(len(data)) + data


def uint(field: int, v: int) -> bytes:
    return key(field, 0) + varint(v)


def read_varint(b: bytes, i: int) -> tuple:
    r = s = 0
    while True:
        x = b[i]
        i += 1
        r |= (x & 0x7F) << s
        s += 7
        if x < 0x80:
            return r, i


def fields(b: bytes) -> list:
    i, out = 0, []
    while i < len(b):
        k, i = read_varint(b, i)
        f, t = k >> 3, k & 7
        if t == 0:
            v, i = read_varint(b, i)
        elif t == 2:
            n, i = read_varint(b, i)
            v = b[i : i + n]
            i += n
        elif t == 5:
            v = b[i : i + 4]
            i += 4
        else:
            v = b[i : i + 8]
            i += 8
        out.append((f, v))
    return out


def fallback_glyphs(path: Path) -> dict:
    glyphs = {}
    if not path.exists():
        return glyphs
    for f, stack in fields(path.read_bytes()):
        if f != 1:
            continue
        for g, raw in fields(stack):
            if g == 3:
                glyphs[dict(fields(raw))[1]] = raw
    return glyphs


def sdf(mask: np.ndarray, w: int, h: int) -> bytes:
    inside = mask >= 0.5
    edge = np.zeros_like(inside)
    edge[1:, :] |= inside[1:, :] != inside[:-1, :]
    edge[:-1, :] |= inside[1:, :] != inside[:-1, :]
    edge[:, 1:] |= inside[:, 1:] != inside[:, :-1]
    edge[:, :-1] |= inside[:, 1:] != inside[:, :-1]
    ey, ex = np.nonzero(edge)
    width, height = w + 2 * BUF, h + 2 * BUF
    cy, cx = np.mgrid[0:height, 0:width]
    px = ((cx + 0.5) * SS).ravel()
    py = ((cy + 0.5) * SS).ravel()
    if len(ex):
        pts = np.stack([ex + 0.5, ey + 0.5], 1).astype(np.float32)
        best = np.full(px.shape, np.inf, dtype=np.float32)
        for a in range(0, len(pts), 2048):
            p = pts[a : a + 2048]
            d = (px[:, None] - p[None, :, 0]) ** 2 + (py[:, None] - p[None, :, 1]) ** 2
            best = np.minimum(best, d.min(1))
        dist = np.sqrt(best) / SS
    else:
        dist = np.full(px.shape, RADIUS * 2.0)
    block = (
        mask[: height * SS, : width * SS].reshape(height, SS, width, SS).mean(axis=(1, 3)).ravel()
    )
    signed = np.where(block >= 0.5, -dist, dist)
    val = np.clip(np.round(255 - 255 * (signed / RADIUS + CUTOFF)), 0, 255).astype(np.uint8)
    return val.tobytes()


def glyph(font: ImageFont.FreeTypeFont, cp: int) -> bytes:
    ch = chr(cp)
    adv = round(font.getlength(ch) / SS)
    box = font.getbbox(ch, anchor='ls')
    if box[2] <= box[0] or box[3] <= box[1]:
        return (
            uint(1, cp)
            + uint(3, 0)
            + uint(4, 0)
            + key(5, 0)
            + varint(0)
            + key(6, 0)
            + varint(zz(-TOP))
            + uint(7, adv)
        )
    x0, x1 = box[0] / SS, box[2] / SS
    ytop, ybot = -box[1] / SS, -box[3] / SS
    left, right = math.floor(x0), math.ceil(x1)
    top, bottom = math.ceil(ytop), math.floor(ybot)
    w, h = right - left, top - bottom
    img = Image.new('L', ((w + 2 * BUF) * SS, (h + 2 * BUF) * SS), 0)
    ImageDraw.Draw(img).text(
        ((BUF - left) * SS, (top + BUF) * SS), ch, font=font, fill=255, anchor='ls'
    )
    mask = np.asarray(img, dtype=np.float32) / 255
    return (
        uint(1, cp)
        + msg(2, sdf(mask, w, h))
        + uint(3, w)
        + uint(4, h)
        + key(5, 0)
        + varint(zz(left))
        + key(6, 0)
        + varint(zz(top - TOP))
        + uint(7, adv)
    )


def main() -> None:
    tt = TTFont(SRC)
    tt.flavor = None
    buf = io.BytesIO()
    tt.save(buf)
    font = ImageFont.truetype(io.BytesIO(buf.getvalue()), round(24 * SCALE * SS))
    cmap = sorted(cp for cp in tt.getBestCmap() if cp >= 32 and not 0x7F <= cp < 0xA0)
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    own = {}
    for cp in cmap:
        own.setdefault(cp // 256, {})[cp] = glyph(font, cp)
    for r in range(256):
        rng = f'{r * 256}-{r * 256 + 255}'
        src = FALLBACK / f'{rng}.pbf'
        if r not in own:
            if src.exists():
                shutil.copyfile(src, OUT / f'{rng}.pbf')
            continue
        merged = fallback_glyphs(src)
        merged.update(own[r])
        body = (
            msg(1, NAME.encode())
            + msg(2, rng.encode())
            + b''.join(msg(3, merged[c]) for c in sorted(merged))
        )
        (OUT / f'{rng}.pbf').write_bytes(msg(1, body))
    print(len(cmap), 'glyphs in', len(own), 'ranges ->', OUT)


if __name__ == '__main__':
    main()
