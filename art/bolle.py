import math
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'coming-soon' / 'assets'
INK = '#2B1D14'

A, CUT, H, NT = 80, 10, 60, 2.1
BA, BH, NB = 77, 40, 2.3
TOP = CUT - H
GAP = 14

VARIANTS = [
    dict(seed=101, cracks=16, mirror=False, flour=1.0, min_d=22, crust=('#CB9257', '#A86C38', '#7E4820'), plate=('#E8BD84', '#E0B074', '#D8A466'), base=('#D9A667', '#A86A35'), cheese=[(0, 22, -3.5), (3.4, 15, 2.5)]),
    dict(seed=202, cracks=14, mirror=True, flour=0.8, min_d=22, crust=('#C78D52', '#A36634', '#79441D'), plate=('#E4B67C', '#DCAA6C', '#D29E5F'), base=('#D5A061', '#A46632'), cheese=[(0, 20, -3), (3.4, 13, 2.5)]),
    dict(seed=303, cracks=18, mirror=False, flour=1.3, min_d=21, crust=('#CF975C', '#AC7140', '#824B22'), plate=('#ECC28A', '#E3B57B', '#DBA96C'), base=('#DCAB6C', '#AC6F39'), cheese=[(1.6, 24, -2)]),
    dict(seed=404, cracks=15, mirror=False, flour=0.9, min_d=22, crust=('#C38A50', '#9E6432', '#74401B'), plate=('#DFAE70', '#D6A263', '#CD9758'), base=('#CF9959', '#9C5F2D'), cheese=[(0, 16, -3), (3.4, 12, 2.5, 'l')]),
    dict(seed=505, cracks=13, mirror=True, flour=1.6, min_d=21, crust=('#CB9256', '#A76A37', '#7C4620'), plate=('#EAC08A', '#E1B278', '#D8A668'), base=('#D8A566', '#A76935'), cheese=[(0, 18, -2.5), (3.4, 23, 2)]),
    dict(seed=606, cracks=20, mirror=False, flour=0.6, min_d=19, crust=('#C68C51', '#A36734', '#78441D'), plate=('#E3B378', '#DAA769', '#D09B5C'), base=('#D3A060', '#A26532'), cheese=[(0, 23, -3.5), (3.4, 16, 3)]),
]


def num(v):
    s = f'{v:.1f}'
    if s.endswith('.0'):
        s = s[:-2]
    return '0' if s in ('-0', '') else s


def path(pts, closed=True):
    n = len(pts)
    out = [f'M{num(pts[0][0])},{num(pts[0][1])}']
    for i in range(n if closed else n - 1):
        p0 = pts[(i - 1) % n] if (closed or i > 0) else pts[0]
        p1, p2 = pts[i % n], pts[(i + 1) % n]
        p3 = pts[(i + 2) % n] if (closed or i + 2 < n) else pts[n - 1]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        out.append(f'C{num(c1[0])},{num(c1[1])} {num(c2[0])},{num(c2[1])} {num(p2[0])},{num(p2[1])}')
    return ''.join(out) + ('Z' if closed else '')


def poly(pts):
    return 'M' + 'L'.join(f'{num(x)},{num(y)}' for x, y in pts) + 'Z'


def sup(t, n):
    c, s = math.cos(t), math.sin(t)
    return math.copysign(abs(c) ** (2 / n), c), math.copysign(abs(s) ** (2 / n), s)


def lumps(rnd, amp, k=5):
    ph = [rnd.uniform(0, 6.3) for _ in range(3)]
    return lambda t: amp * (math.sin(t * k + ph[0]) * 0.6 + math.sin(t * (k * 2.3) + ph[1]) * 0.3 + math.sin(t * (k * 4.1) + ph[2]) * 0.15)


def dome_pts(rnd):
    bump = lumps(rnd, 2.8)
    pts = []
    for i in range(33):
        t = math.pi - math.pi * i / 32
        cx, sy = sup(t, NT)
        r = 1 + bump(t) / 60 * sy
        pts.append((A * cx * r, CUT - H * sy * r))
    pts.append((A - 3, CUT + 3))
    for i in range(1, 7):
        x = (A - 6) - 2 * (A - 6) * i / 7
        pts.append((x, CUT + 3.6 + 0.8 * (1 - (x / A) ** 2)))
    pts.append((-(A - 3), CUT + 3))
    return pts


def bowl_pts(rnd):
    bump = lumps(rnd, 1.6, 4)
    top = CUT + GAP
    pts = []
    for i in range(1, 7):
        x = -(BA - 6) + 2 * (BA - 6) * i / 7
        pts.append((x, top - 0.6 * (1 - (x / BA) ** 2)))
    pts.append((BA - 3, top + 0.5))
    for i in range(25):
        t = math.pi * i / 24
        cx, sy = sup(t, NB)
        r = 1 + bump(t) / 60 * sy
        pts.append((BA * cx * r, top + 3 + BH * sy * r))
    pts.append((-(BA - 3), top + 0.5))
    return pts


def dome_x(y):
    t = min(1.0, max(0.0, (CUT - y) / H))
    return A * (1 - t ** NT) ** (1 / NT)


def bowl_x(y):
    t = min(1.0, max(0.0, (y - CUT - GAP - 3) / BH))
    return BA * (1 - t ** NB) ** (1 / NB)


def crack_lines(rnd, n, y0, y1, xw):
    out = []
    for _ in range(n):
        y = rnd.uniform(y0, y1)
        w = xw(y) - 9
        if w < 6:
            continue
        x = rnd.uniform(-w, w)
        ang = rnd.uniform(-0.6, 0.6) + (math.pi if rnd.random() < 0.5 else 0)
        pts = [(x, y)]
        for _ in range(rnd.randint(3, 5)):
            ang += rnd.uniform(-0.7, 0.7)
            step = rnd.uniform(4, 8)
            x += step * math.cos(ang)
            y += step * math.sin(ang) * 0.55
            pts.append((x, y))
        out.append(pts)
        if rnd.random() < 0.5:
            bx, by = pts[len(pts) // 2]
            ba = ang + rnd.choice((-1.3, 1.3))
            out.append([(bx, by), (bx + 4 * math.cos(ba), by + 2.4 * math.sin(ba)), (bx + 7 * math.cos(ba + 0.3), by + 4 * math.sin(ba + 0.3))])
    return out


def crack_svg(lines, dark, op):
    res = []
    for pts in lines:
        d = path(pts, False)
        res.append(f'<path d="{path([(x + 0.7, y + 1.1) for x, y in pts], False)}" fill="none" stroke="#F4D7A4" stroke-width="1" stroke-linecap="round" opacity=".8"/>')
        res.append(f'<path d="{d}" fill="none" stroke="{dark}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity="{op}"/>')
    return ''.join(res)


def mottle(rnd, n, y0, y1, xw, cols):
    res = []
    for _ in range(n):
        y = rnd.uniform(y0, y1)
        w = xw(y) - 6
        if w < 4:
            continue
        x = rnd.uniform(-w, w)
        c, op = rnd.choice(cols)
        res.append(f'<ellipse cx="{num(x)}" cy="{num(y)}" rx="{num(rnd.uniform(5, 13))}" ry="{num(rnd.uniform(2.5, 6))}" transform="rotate({rnd.randint(-25, 25)} {num(x)} {num(y)})" fill="{c}" opacity="{op}"/>')
    return ''.join(res)


def cheese_pts(dy, over, tip, side, rnd):
    y0, th = CUT + 4.6 + dy, 3.6
    x1 = A + over
    j = lambda: rnd.uniform(-0.35, 0.35)
    top = [(-(A - 7), y0 + j()), (-20, y0 - 0.3 + j()), (A - 12, y0 + j()), (A + over * 0.55, y0 + tip * 0.4 + j()), (x1, y0 + tip)]
    bot = [(x1 - 1.5, y0 + tip + th), (A + over * 0.55, y0 + tip * 0.4 + th + j()), (A - 12, y0 + th + j()), (-20, y0 + th + 0.3 + j()), (-(A - 7), y0 + th + j())]
    pts = top + bot
    return pts if side == 'r' else [(-x, y) for x, y in pts]


def bun(v):
    rnd = random.Random(v['seed'])
    mir = -1 if v['mirror'] else 1
    sides = [c[3] if len(c) > 3 else 'r' for c in v['cheese']]
    sides = [s if mir > 0 else ('l' if s == 'r' else 'r') for s in sides]
    shift = 0 if len(set(sides)) > 1 else (-7 if sides[0] == 'r' else 7)
    defs, g = [], []
    c0, c1, c2 = v['crust']
    tp = dome_pts(rnd)
    bp = bowl_pts(rnd)
    defs.append(f'<path id="T" d="{path(tp)}"/><path id="B" d="{path(bp)}"/>')
    defs.append(f'<radialGradient id="gc" cx="{-22 * mir}" cy="{TOP + 18}" r="112" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="{c0}"/><stop offset=".6" stop-color="{c1}"/><stop offset="1" stop-color="{c2}"/></radialGradient>')
    defs.append(f'<linearGradient id="gb" x1="0" y1="{CUT + GAP}" x2="0" y2="{CUT + GAP + BH + 6}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="{v["base"][0]}"/><stop offset="1" stop-color="{v["base"][1]}"/></linearGradient>')
    defs.append('<clipPath id="kt"><use href="#T"/></clipPath><clipPath id="kb"><use href="#B"/></clipPath>')
    defs.append(f'<mask id="mt"><use href="#T" fill="#fff"/><use href="#T" fill="#000" transform="translate({-12 * mir} -9)"/></mask>')
    defs.append(f'<mask id="mb"><use href="#B" fill="#fff"/><use href="#B" fill="#000" transform="translate({-10 * mir} -8)"/></mask>')

    g.append('<use href="#B" fill="url(#gb)"/>')
    sp = []
    for _ in range(44):
        y = rnd.uniform(CUT + GAP + 4, CUT + GAP + 40)
        w = bowl_x(y) - 5
        if w > 3:
            light = rnd.random() < 0.55
            sp.append(f'<circle cx="{num(rnd.uniform(-w, w))}" cy="{num(y)}" r="{num(rnd.uniform(0.5, 1.2))}" fill="{"#FFF7E6" if light else "#6E3C17"}" opacity="{".8" if light else ".45"}"/>')
    g.append(f'<g clip-path="url(#kb)">{mottle(rnd, 8, CUT + GAP + 6, CUT + GAP + 34, bowl_x, [(v["base"][0], ".35"), ("#9C6230", ".15")])}{"".join(sp)}{crack_svg(crack_lines(rnd, 4, CUT + GAP + 10, CUT + GAP + 30, bowl_x), "#7A4219", ".55")}</g>')
    g.append('<use href="#B" fill="#3E1C08" opacity=".3" mask="url(#mb)"/>')
    g.append(f'<path d="M{-64 * mir},{CUT + GAP + 9}Q{-58 * mir},{CUT + GAP + 24} {-40 * mir},{CUT + GAP + 32}" fill="none" stroke="#FFF4DC" stroke-width="2.2" stroke-linecap="round" opacity=".4"/>')
    g.append(f'<use href="#B" fill="none" stroke="{INK}" stroke-width="2.6" stroke-linejoin="round"/>')
    heavy = bp[7:20] if mir > 0 else bp[19:32]
    g.append(f'<path d="{path(heavy, False)}" fill="none" stroke="{INK}" stroke-width="4" stroke-linecap="round"/>')

    gap = [(-(BA - 2), CUT + 2.5), (-(A - 30), CUT + 2), (0, CUT + 2), (A - 30, CUT + 2), (BA - 2, CUT + 2.5), (BA - 3, CUT + GAP + 1), (0, CUT + GAP + 1.2), (-(BA - 3), CUT + GAP + 1)]
    g.append(f'<path d="{path(gap)}" fill="#3B1F0B"/>')

    for k, (c, s) in enumerate(zip(v['cheese'], sides)):
        dy, over, tip = c[:3]
        cp = cheese_pts(dy, over, tip, s, rnd)
        cd = poly(cp)
        g.append(f'<path d="{cd}" fill="{"#F7E9A8" if k == 0 else "#EED98A"}"/>')
        g.append(f'<path d="{poly([(x, y + 1.6) for x, y in cp[:5]])[:-1]}" fill="none" stroke="#FFF8D6" stroke-width="1.2" stroke-linecap="round"/>')
        g.append(f'<path d="M{num(cp[6][0])},{num(cp[6][1] - 1.3)}L{num(cp[8][0])},{num(cp[8][1] - 1.3)}" stroke="#D9BE62" stroke-width="1.2" stroke-linecap="round"/>')
        g.append(f'<path d="{cd}" fill="none" stroke="{INK}" stroke-width="1.9" stroke-linejoin="round"/>')

    g.append('<use href="#T" fill="url(#gc)"/>')
    g.append(f'<g clip-path="url(#kt)">{mottle(rnd, 16, TOP + 4, CUT - 4, dome_x, [(v["plate"][0], ".45"), (v["plate"][0], ".3"), (v["plate"][2], ".35"), ("#9C6230", ".18")])}{crack_svg(crack_lines(rnd, v["cracks"], TOP + 6, CUT - 12, dome_x), "#6B3816", ".75")}</g>')
    fl = []
    for _ in range(int(1 + 1.5 * v['flour'])):
        cx, cy, r = rnd.uniform(-40, 40), rnd.uniform(TOP + 6, TOP + 24), rnd.uniform(8, 13)
        for scale, op in ((1.3, '.14'), (0.95, '.24'), (0.6, '.36')):
            blob = [(cx + r * scale * (0.8 + 0.3 * rnd.random()) * math.cos(2 * math.pi * i / 9), cy + r * scale * (0.45 + 0.2 * rnd.random()) * math.sin(2 * math.pi * i / 9)) for i in range(9)]
            fl.append(f'<path d="{path(blob)}" fill="#FFFBF2" opacity="{op}"/>')
    for _ in range(int(55 * v['flour'] + 15)):
        y = rnd.uniform(TOP + 2, CUT - 10)
        w = dome_x(y) - 4
        fl.append(f'<circle cx="{num(rnd.uniform(-w, w))}" cy="{num(y)}" r="{num(rnd.uniform(0.5, 1.35))}" fill="#FFFBF2" opacity="{rnd.choice([".7", ".85", ".95"])}"/>')
    for _ in range(16):
        y = rnd.uniform(TOP + 8, CUT - 6)
        w = dome_x(y) - 6
        fl.append(f'<circle cx="{num(rnd.uniform(-w, w))}" cy="{num(y)}" r="{num(rnd.uniform(0.5, 1.1))}" fill="#5E3010" opacity=".45"/>')
    g.append(f'<g clip-path="url(#kt)">{"".join(fl)}</g>')
    g.append('<use href="#T" fill="#3E1C08" opacity=".3" mask="url(#mt)"/>')
    g.append(f'<path d="M{-71 * mir},{CUT - 8}Q{-67 * mir},{CUT - 30} {-50 * mir},{CUT - 44}" fill="none" stroke="#FFF4DC" stroke-width="2.4" stroke-linecap="round" opacity=".35"/>')
    g.append(f'<use href="#T" fill="none" stroke="{INK}" stroke-width="2.6" stroke-linejoin="round"/>')
    heavy = tp[16:34] if mir > 0 else tp[0:17]
    g.append(f'<path d="{path(heavy, False)}" fill="none" stroke="{INK}" stroke-width="4" stroke-linecap="round"/>')
    dash = ' '.join(str(rnd.randint(20, 70)) for _ in range(6))
    sketch = [(x + rnd.uniform(-1.2, 1.2), y + rnd.uniform(-1.2, 1.2)) for x, y in tp]
    g.append(f'<path d="{path(sketch)}" fill="none" stroke="{INK}" stroke-width="1" stroke-linecap="round" stroke-dasharray="{dash}" opacity=".4"/>')

    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-100 -62 200 142" width="200" height="142">'
            f'<defs>{"".join(defs)}</defs><g transform="translate({shift} 0)">{"".join(g)}</g></svg>')


if __name__ == '__main__':
    for i, v in enumerate(VARIANTS, 1):
        svg = bun(v)
        (OUT / f'bolle-{i}.svg').write_text(svg, encoding='utf-8')
        print(f'bolle-{i}.svg', len(svg), 'bytes')
