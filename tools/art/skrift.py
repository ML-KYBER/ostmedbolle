import json
import sys
from fontTools.pens.basePen import BasePen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

FONT = "site/assets/caveat-brush-400.woff2"
STEPS = 1


def set_steps(n):
    global STEPS
    STEPS = n


def number(v):
    text = ("%.1f" % (v / STEPS)).rstrip("0").rstrip(".")
    return "0" if text in ("", "-0") else text


class RelativePen(BasePen):
    def __init__(self, glyphs):
        super().__init__(glyphs)
        self.parts = []
        self.cx = self.cy = self.sx = self.sy = 0

    def rel(self, points):
        text = ""
        for x, y in points:
            a = number(round(x * STEPS) - self.cx)
            b = number(round(y * STEPS) - self.cy)
            text += (" " if text and not a.startswith("-") else "") + a + "," + b
        last = points[-1]
        self.cx, self.cy = round(last[0] * STEPS), round(last[1] * STEPS)
        return text

    def _moveTo(self, p):
        self.parts.append("m" + self.rel([p]))
        self.sx, self.sy = self.cx, self.cy

    def _lineTo(self, p):
        self.parts.append("l" + self.rel([p]))

    def _curveToOne(self, a, b, c):
        self.parts.append("c" + self.rel_all([a, b, c]))

    def _qCurveToOne(self, a, b):
        self.parts.append("q" + self.rel_all([a, b]))

    def rel_all(self, points):
        ox, oy = self.cx, self.cy
        text = ""
        for x, y in points:
            a = number(round(x * STEPS) - ox)
            b = number(round(y * STEPS) - oy)
            text += (" " if text and not a.startswith("-") else "") + a + "," + b
        last = points[-1]
        self.cx, self.cy = round(last[0] * STEPS), round(last[1] * STEPS)
        return text

    def _closePath(self):
        self.parts.append("z")
        self.cx, self.cy = self.sx, self.sy

    _endPath = _closePath


def outline(text, cx, cy, max_w, max_h, steps=1):
    set_steps(steps)
    font = TTFont(FONT)
    glyphs = font.getGlyphSet()
    cmap = font.getBestCmap()
    x = 0
    runs = []
    lo = hi = 0
    for ch in text:
        name = cmap[ord(ch)]
        runs.append((name, x))
        x += glyphs[name].width
        bp = BoundsPen(glyphs)
        glyphs[name].draw(bp)
        if bp.bounds:
            lo = min(lo, bp.bounds[1])
            hi = max(hi, bp.bounds[3])
    scale = min(max_w / x, max_h / (hi - lo))
    mid = (hi + lo) / 2
    pen = RelativePen(glyphs)
    left = cx - x * scale / 2
    for name, off in runs:
        t = (scale, 0, 0, -scale, left + off * scale, cy + mid * scale)
        glyphs[name].draw(TransformPen(pen, t))
    return "".join(pen.parts)


if __name__ == "__main__":
    jobs = json.load(sys.stdin)
    print(json.dumps([outline(**j) for j in jobs]))
