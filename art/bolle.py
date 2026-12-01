import math
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'coming-soon' / 'assets'
INK = '#2B1D14'

A, H, BASE, N_TOP = 86, 60, 10, 2.15
BA, BH, BTOP, N_BOT = 82, 25, 32, 2.6

VARIANTS = [
    dict(seed=11, score='slash', mirror=False, flour=1.2, seeds=None, crust=('#E2A257', '#B66A2C', '#7C3C14'), base=('#C27E3B', '#7A3A14'), s1=('right', 17), s2=('left', 6)),
    dict(seed=23, score='slash', mirror=True, flour=0.8, seeds=None, crust=('#DD9B50', '#AE6127', '#763812'), base=('#BD7836', '#763713'), s1=('left', 15), s2=('right', 5)),
    dict(seed=37, score=None, mirror=False, flour=0.0, seeds='sesam', crust=('#E8AC60', '#C17838', '#874619'), base=('#C8853F', '#824118'), s1=('right', 13), s2=('right', 4)),
    dict(seed=41, score='cross', mirror=False, flour=1.6, seeds=None, crust=('#E0A055', '#B3682B', '#7A3B14'), base=('#C07C3A', '#793914'), s1=('left', 18), s2=('left', 5)),
    dict(seed=53, score='slash', mirror=False, flour=2.0, seeds=None, crust=('#D69148', '#A55A22', '#6E3210'), base=('#B8722F', '#6F3310'), s1=('right', 14), s2=('left', 7)),
    dict(seed=67, score=None, mirror=True, flour=0.4, seeds='poppy', crust=('#E4A65B', '#BA6F30', '#814016'), base=('#C4813D', '#7D3C15'), s1=('left', 14), s2=('right', 6)),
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


def wob(pts, rnd, amp):
    ph = [rnd.uniform(0, 6.3) for _ in range(4)]
    n = len(pts)
    return [(x + amp * (math.sin(i / n * 6 + ph[0]) + 0.4 * math.sin(i / n * 15 + ph[1])),
             y + amp * (math.sin(i / n * 7 + ph[2]) + 0.4 * math.sin(i / n * 16 + ph[3]))) for i, (x, y) in enumerate(pts)]


def sup(t, n):
    c, s = math.cos(t), math.sin(t)
    return math.copysign(abs(c) ** (2 / n), c), math.copysign(abs(s) ** (2 / n), s)


def dome_pts(lean):
    pts = []
    for i in range(27):
        t = math.pi - math.pi * i / 26
        cx, sy = sup(t, N_TOP)
        y = BASE - H * sy
        pts.append((A * cx + lean * (BASE - y) / H, y))
    pts.append((A - 3, BASE + 3.5))
    for i in range(1, 7):
        x = (A - 6) - 2 * (A - 6) * i / 7
        pts.append((x, BASE + 4.5 + 1.5 * (1 - (x / A) ** 2)))
    pts.append((-(A - 3), BASE + 3.5))
    return pts


def bowl_pts():
    pts = []
    for i in range(1, 7):
        x = -(BA - 6) + 2 * (BA - 6) * i / 7
        pts.append((x, BTOP - 0.5 * (1 - (x / BA) ** 2)))
    pts.append((BA - 3, BTOP + 0.5))
    for i in range(21):
        t = math.pi * i / 20
        cx, sy = sup(t, N_BOT)
        pts.append((BA * cx, BTOP + 4 + BH * sy))
    pts.append((-(BA - 3), BTOP + 0.5))
    return pts


def dome_x(y):
    t = min(1.0, max(0.0, (BASE - y) / H))
    return A * (1 - t ** N_TOP) ** (1 / N_TOP) * 0.98


def lens(x0, x1, yc, up, down, tilt=0.0, k=7):
    top, bot = [], []
    for i in range(k + 1):
        u = i / k
        x, y = x0 + (x1 - x0) * u, yc + tilt * (u - 0.5)
        b = math.sin(math.pi * u) ** 0.9
        top.append((x, y - up * b))
        bot.append((x, y + down * b))
    return top, bot


def rot(pts, ang, cx, cy):
    c, s = math.cos(ang), math.sin(ang)
    return [(cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c) for x, y in pts]


def blob(cx, cy, r, rnd, k=10):
    return [(cx + r * (0.8 + 0.3 * rnd.random()) * math.cos(2 * math.pi * i / k),
             cy + r * (0.5 + 0.25 * rnd.random()) * math.sin(2 * math.pi * i / k)) for i in range(k)]


def slice_pts(x0, x1, yt, th, side, droop):
    if side == 'right':
        top = [(x0 - 3, yt + th * 0.55 + 2), (x0 + 8, yt + 0.4)]
        top += [(x0 + 8 + (x1 - 26 - x0 - 8) * i / 5, yt + 0.5 * math.sin(i * 1.9)) for i in range(1, 6)]
        top += [(x1 - 12, yt + droop * 0.25), (x1 - 3, yt + droop * 0.7)]
        tip = (x1 + 1, yt + droop + th * 0.6)
        bot = [(x1 - 5, yt + droop + th * 0.9), (x1 - 14, yt + th + droop * 0.4), (x1 - 26, yt + th)]
        bot += [(x1 - 26 - (x1 - 26 - x0 - 10) * i / 5, yt + th + 0.5 * math.sin(i * 2.3)) for i in range(1, 6)]
        bot += [(x0 + 4, yt + th - 0.5)]
        return top + [tip] + bot
    pts = slice_pts(-x1, -x0, yt, th, 'right', droop)
    return [(-x, y) for x, y in pts]


def bun(v):
    rnd = random.Random(v['seed'])
    mir = -1 if v['mirror'] else 1
    lean = rnd.uniform(-5, 5)
    defs, g = [], []
    c0, c1, c2 = v['crust']
    top_pts = wob(dome_pts(lean), rnd, 0.9)
    bot_pts = wob(bowl_pts(), rnd, 0.7)
    defs.append(f'<path id="T" d="{path(top_pts)}"/><path id="B" d="{path(bot_pts)}"/>')
    defs.append(f'<radialGradient id="gc" cx="{-26 * mir}" cy="-36" r="122" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="{c0}"/><stop offset=".52" stop-color="{c1}"/><stop offset="1" stop-color="{c2}"/></radialGradient>')
    defs.append(f'<linearGradient id="gb" x1="0" y1="{BTOP}" x2="0" y2="{BTOP + BH + 6}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="{v["base"][0]}"/><stop offset="1" stop-color="{v["base"][1]}"/></linearGradient>')
    defs.append('<clipPath id="kt"><use href="#T"/></clipPath><clipPath id="kb"><use href="#B"/></clipPath>')
    defs.append(f'<mask id="mt"><use href="#T" fill="#fff"/><use href="#T" fill="#000" transform="translate({-14 * mir} -10)"/></mask>')
    defs.append(f'<mask id="mb"><use href="#B" fill="#fff"/><use href="#B" fill="#000" transform="translate({-12 * mir} -8)"/></mask>')

    g.append('<use href="#B" fill="url(#gb)"/>')
    band = [(x, BTOP + 0.3 * math.sin(x / 9)) for x in range(-(BA - 4), BA - 3, 14)]
    band += [(x, BTOP + 8 * (1 - (abs(x) / (BA - 6)) ** 4)) for x in range(BA - 6, -(BA - 5), -14)]
    holes = ''.join(f'<ellipse cx="{num(rnd.uniform(-68, 68))}" cy="{num(BTOP + rnd.uniform(1.8, 6))}" rx="{num(rnd.uniform(1, 2.8))}" ry="{num(rnd.uniform(0.6, 1.4))}" fill="#C4955B"/>' for _ in range(13))
    g.append(f'<g clip-path="url(#kb)"><path d="{path(band)}" fill="#F4E1B8"/>{holes}<path d="{path(band[len(band) // 2:], False)}" fill="none" stroke="#A86D38" stroke-width="1.2"/></g>')
    g.append('<use href="#B" fill="#3E1B07" opacity=".28" mask="url(#mb)"/>')
    specks = ''.join(f'<circle cx="{num(rnd.uniform(-66, 66))}" cy="{num(rnd.uniform(BTOP + 12, BTOP + 30))}" r="{num(rnd.uniform(0.5, 1.1))}" fill="#4E230A" opacity=".45"/>' for _ in range(10))
    hatch = ''.join(f'<path d="M{num(mir * (52 + 6 * k))},{num(BTOP + 16 + 2 * k)}l{num(mir * 4)},{6 - k}" stroke="{INK}" stroke-width="1.2" stroke-linecap="round" opacity=".4"/>' for k in range(4))
    g.append(f'<g clip-path="url(#kb)">{specks}{hatch}</g>')
    g.append(f'<path d="M{-71 * mir},{BTOP + 11}Q{-64 * mir},{BTOP + 24} {-48 * mir},{BTOP + 29}" fill="none" stroke="#FFF3DC" stroke-width="2.2" stroke-linecap="round" opacity=".45"/>')
    g.append(f'<use href="#B" fill="none" stroke="{INK}" stroke-width="2.8" stroke-linejoin="round"/>')
    low = bot_pts[7:28]
    g.append(f'<path d="{path(low if mir > 0 else low, False)}" fill="none" stroke="{INK}" stroke-width="4.4" stroke-linecap="round" stroke-dasharray="0 {num(30 if mir > 0 else 0)} 400"/>')

    butter = [(x, BTOP - 2.8 + 0.5 * math.sin(x / 7)) for x in range(-(BA - 3), BA - 2, 12)]
    butter += [(x, BTOP + 0.9) for x in range(BA - 3, -(BA - 2), -20)]
    g.append(f'<path d="{path(butter)}" fill="#FFF0B2"/><path d="M{-(BA - 5)},{BTOP + 0.7}H{BA - 5}" stroke="#DDB458" stroke-width="1.1"/>')

    sl = [(v['s1'], 21, 10, '#FFC23A', '#E89A1E', -95, 94), (v['s2'], 12.5, 9, '#FFD65E', '#F0AC30', -93, 97)]
    for k, ((side, droop), yt, th, fill, shade, x0, x1) in enumerate(sl):
        if v['mirror']:
            side = 'left' if side == 'right' else 'right'
        sid = f'S{k}'
        defs.append(f'<path id="{sid}" d="{path(wob(slice_pts(x0, x1, yt, th, side, droop), rnd, 0.3))}"/>')
        defs.append(f'<mask id="m{sid}"><use href="#{sid}" fill="#fff"/><use href="#{sid}" fill="#000" transform="translate(0 {num(-th * 0.45)})"/></mask>')
        g.append(f'<use href="#{sid}" fill="{fill}"/><use href="#{sid}" fill="{shade}" mask="url(#m{sid})"/>')
        dx = x1 - 8 if side == 'right' else x0 + 8
        dy = yt + droop * 0.75 + th * 0.35
        g.append(f'<ellipse cx="{num(dx)}" cy="{num(dy)}" rx="2.1" ry="1.5" fill="{shade}"/><ellipse cx="{num(dx + (-8 if side == "right" else 8))}" cy="{num(dy - 3)}" rx="1.3" ry=".9" fill="{shade}"/>')
        g.append(f'<path d="M{x0 + 16},{num(yt + 1.8)}H{x1 - 26 if side == "right" else x1 - 12}" stroke="#FFF5BE" stroke-width="1.4" stroke-linecap="round"/>')
        g.append(f'<use href="#{sid}" fill="none" stroke="{INK}" stroke-width="2.5" stroke-linejoin="round"/>')

    g.append('<use href="#T" fill="url(#gc)"/>')
    tb = [(x, BASE + 4.6 + 1.5 * (1 - (x / A) ** 2)) for x in range(-(A - 6), A - 5, 14)]
    tb += [(x, BASE - 3.5 + 2.5 * (abs(x) / (A - 8)) ** 6) for x in range(A - 8, -(A - 7), -14)]
    th_ = ''.join(f'<ellipse cx="{num(rnd.uniform(-70, 70))}" cy="{num(BASE + rnd.uniform(-1.8, 3.8))}" rx="{num(rnd.uniform(1, 2.6))}" ry="{num(rnd.uniform(0.6, 1.3))}" fill="#C4955B"/>' for _ in range(13))
    g.append(f'<g clip-path="url(#kt)"><path d="{path(tb)}" fill="#F4E1B8"/>{th_}<path d="{path(tb[len(tb) // 2:], False)}" fill="none" stroke="#A86D38" stroke-width="1.2"/></g>')
    g.append('<use href="#T" fill="#3E1B07" opacity=".27" mask="url(#mt)"/>')

    dots = []
    for _ in range(28):
        y = rnd.uniform(-30, -2)
        w = dome_x(y) - 8
        dots.append(f'<circle cx="{num(rnd.uniform(-w, w))}" cy="{num(y)}" r="{num(rnd.uniform(0.6, 1.5))}" fill="#4E230A" opacity="{rnd.choice([".35", ".5", ".6"])}"/>')
    for _ in range(9):
        y = rnd.uniform(-36, -6)
        w = dome_x(y) - 10
        dots.append(f'<circle cx="{num(rnd.uniform(-w, w))}" cy="{num(y)}" r="{num(rnd.uniform(0.7, 1.4))}" fill="#F3C47C" opacity=".75"/>')
    for sgn in (-1, 1):
        for _ in range(2):
            x, y = sgn * rnd.uniform(56, 72), rnd.uniform(-26, -6)
            dots.append(f'<path d="M{num(x)},{num(y)}q{num(-3 * sgn)},{num(rnd.uniform(3, 6))} {num(-sgn)},{num(rnd.uniform(8, 12))}" fill="none" stroke="#4E230A" stroke-width="1.2" stroke-linecap="round" opacity=".55"/>')
    hatch = ''.join(f'<path d="M{num(mir * (60 + 5 * k))},{num(-2 + 3 * k)}l{num(mir * 3)},{num(5 - k)}" stroke="{INK}" stroke-width="1.2" stroke-linecap="round" opacity=".4"/>' for k in range(4))
    g.append(f'<g clip-path="url(#kt)">{"".join(dots)}{hatch}</g>')

    if v['flour']:
        fl = []
        for _ in range(int(3 + 2.5 * v['flour'])):
            cx, cy, r = rnd.uniform(-48, 48), rnd.uniform(-50, -30), rnd.uniform(9, 16)
            for scale, op in ((1.35, '.22'), (1.0, '.42'), (0.62, '.65')):
                fl.append(f'<path d="{path(blob(cx, cy, r * scale, rnd))}" fill="#FFFDF6" opacity="{op}"/>')
        for _ in range(int(26 * v['flour'] + 10)):
            y = rnd.uniform(-50, -24)
            w = dome_x(y) - 6
            fl.append(f'<circle cx="{num(rnd.uniform(-w, w))}" cy="{num(y)}" r="{num(rnd.uniform(0.5, 1.2))}" fill="#FFFDF6" opacity=".9"/>')
        g.append(f'<g clip-path="url(#kt)">{"".join(fl)}</g>')

    if v['score']:
        cuts = [lens(-44, 46, -24, 11, 4.2, tilt=-5)] if v['score'] == 'slash' else [tuple(rot(p, ang, 0, -26) for p in lens(-30, 30, -26, 8, 3)) for ang in (0.45, -0.45)]
        for upper, lower in cuts:
            if v['mirror']:
                upper, lower = [(-x, y) for x, y in upper], [(-x, y) for x, y in lower]
            shape = upper + lower[-2:0:-1]
            g.append(f'<path d="{path(shape)}" fill="#F2D7A2"/>')
            inner = [(x, y + 3.6) for x, y in upper[1:-1]] + lower[-2:0:-1]
            g.append(f'<path d="{path(inner)}" fill="#C88B4C"/>')
            g.append(f'<path d="{path([(x, y + 2) for x, y in upper[1:-1]], False)}" fill="none" stroke="#5B2A0D" stroke-width="2.4" stroke-linecap="round" opacity=".5"/>')
            g.append(''.join(f'<circle cx="{num(x)}" cy="{num(y + 1.2)}" r=".9" fill="#6B3414" opacity=".6"/>' for x, y in lower[2:-2:2]))
            g.append(f'<path d="{path([(x, y - 2.4) for x, y in upper], False)}" fill="none" stroke="#FAD493" stroke-width="5" stroke-linecap="round"/>')
            g.append(f'<path d="{path(upper, False)}" fill="none" stroke="{INK}" stroke-width="2.3" stroke-linecap="round"/>')
            g.append(f'<path d="{path(lower, False)}" fill="none" stroke="{INK}" stroke-width="1.5" stroke-linecap="round"/>')

    if v['seeds'] == 'sesam':
        seeds = []
        for _ in range(32):
            y = rnd.uniform(-50, -16)
            w = dome_x(y) - 9
            x = rnd.uniform(-w, w)
            seeds.append(f'<ellipse cx="{num(x)}" cy="{num(y)}" rx="2.8" ry="1.4" transform="rotate({rnd.randint(-60, 60)} {num(x)} {num(y)})" fill="#FBF0D8" stroke="{INK}" stroke-width=".8"/>')
        g.append(f'<g clip-path="url(#kt)">{"".join(seeds)}</g>')
    if v['seeds'] == 'poppy':
        seeds = []
        for _ in range(80):
            y = rnd.uniform(-51, -14)
            w = dome_x(y) - 7
            x = rnd.uniform(-w, w)
            seeds.append(f'<ellipse cx="{num(x)}" cy="{num(y)}" rx="1" ry=".65" transform="rotate({rnd.randint(0, 180)} {num(x)} {num(y)})" fill="{INK}" opacity=".85"/>')
        g.append(f'<g clip-path="url(#kt)">{"".join(seeds)}</g>')

    g.append(f'<path d="M{-75 * mir},-6Q{-71 * mir},-26 {-54 * mir},-38" fill="none" stroke="#FFF6E4" stroke-width="2.6" stroke-linecap="round" opacity=".4"/>')
    g.append(f'<use href="#T" fill="none" stroke="{INK}" stroke-width="2.8" stroke-linejoin="round"/>')
    side = top_pts[13:28] if mir > 0 else top_pts[0:14]
    g.append(f'<path d="{path(side, False)}" fill="none" stroke="{INK}" stroke-width="4.6" stroke-linecap="round"/>')
    sketch = path(wob(dome_pts(lean), rnd, 1.6))
    dash = ' '.join(str(rnd.randint(20, 70)) for _ in range(6))
    g.append(f'<path d="{sketch}" fill="none" stroke="{INK}" stroke-width="1.1" stroke-linecap="round" stroke-dasharray="{dash}" opacity=".45"/>')

    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-100 -62 200 142" width="200" height="142">'
            f'<defs>{"".join(defs)}</defs>{"".join(g)}</svg>')


if __name__ == '__main__':
    for i, v in enumerate(VARIANTS, 1):
        svg = bun(v)
        (OUT / f'bolle-{i}.svg').write_text(svg, encoding='utf-8')
        print(f'bolle-{i}.svg', len(svg), 'bytes')
