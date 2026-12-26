import gzip
import math
import pathlib
import sys
import urllib.request
import xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
CACHE = ROOT / '.tmp' / 'Copenhagen.osm.gz'
SOURCE = 'https://download.bbbike.org/osm/bbbike/Copenhagen/Copenhagen.osm.gz'
OUT = ROOT / 'site' / 'kort' / 'gang.bin'
BOX = (55.60, 12.45, 55.74, 12.68)
WALKABLE = (
    'footway',
    'path',
    'pedestrian',
    'steps',
    'living_street',
    'residential',
    'service',
    'unclassified',
    'tertiary',
    'tertiary_link',
    'secondary',
    'secondary_link',
    'primary',
    'primary_link',
    'track',
    'corridor',
    'cycleway',
    'trunk',
    'trunk_link',
    'bridleway',
)
FOOT_OK = ('yes', 'designated', 'permissive', 'destination')
SCALE = 100000
TOLERANCE_M = 1.5
MAGIC = b'BMOG'
VERSION = 1


def download() -> None:
    CACHE.parent.mkdir(exist_ok=True)
    req = urllib.request.Request(SOURCE, headers={'User-Agent': 'bollekort-build/1.0'})
    with urllib.request.urlopen(req, timeout=900) as response, CACHE.open('wb') as out:
        while chunk := response.read(1 << 20):
            out.write(chunk)


def read_osm() -> tuple:
    wanted = {}
    with gzip.open(CACHE) as stream:
        for _, element in ET.iterparse(stream):
            if element.tag == 'way':
                tags = {t.get('k'): t.get('v') for t in element.iter('tag')}
                if walkable(tags):
                    wanted[int(element.get('id'))] = [int(n.get('ref')) for n in element.iter('nd')]
                element.clear()
            elif element.tag == 'node':
                element.clear()
    needed = {n for refs in wanted.values() for n in refs}
    coords = {}
    with gzip.open(CACHE) as stream:
        for _, element in ET.iterparse(stream):
            if element.tag == 'node':
                node = int(element.get('id'))
                if node in needed:
                    coords[node] = (float(element.get('lat')), float(element.get('lon')))
                element.clear()
            elif element.tag == 'way':
                element.clear()

    def inside(c: tuple) -> bool:
        return BOX[0] <= c[0] <= BOX[2] and BOX[1] <= c[1] <= BOX[3]

    ways = [
        refs for refs in wanted.values() if any(n in coords and inside(coords[n]) for n in refs)
    ]
    return coords, ways


def walkable(tags: dict) -> bool:
    kind = tags.get('highway')
    foot = tags.get('foot')
    access = tags.get('access')
    if kind not in WALKABLE or tags.get('area') == 'yes' and kind != 'pedestrian':
        return False
    if foot in ('no', 'private', 'use_sidepath'):
        return False
    if access in ('no', 'private') and foot not in FOOT_OK:
        return False
    if kind in ('cycleway', 'bridleway') and foot not in FOOT_OK:
        return False
    if kind in ('trunk', 'trunk_link'):
        sidewalk = tags.get('sidewalk', '')
        return foot in FOOT_OK or sidewalk in ('both', 'left', 'right', 'yes')
    return True


def metres(a: tuple, b: tuple) -> float:
    lat = math.radians((a[0] + b[0]) / 2)
    return math.hypot((a[0] - b[0]) * 111320, (a[1] - b[1]) * 111320 * math.cos(lat))


def simplify(points: list) -> list:
    if len(points) < 3:
        return points
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        first, last = stack.pop()
        a, b = points[first], points[last]
        lat = math.radians(a[0])
        ax, ay = a[1] * math.cos(lat) * 111320, a[0] * 111320
        bx, by = b[1] * math.cos(lat) * 111320, b[0] * 111320
        dx, dy = bx - ax, by - ay
        span = dx * dx + dy * dy
        worst, index = 0.0, -1
        for i in range(first + 1, last):
            px, py = points[i][1] * math.cos(lat) * 111320, points[i][0] * 111320
            if span == 0:
                d = math.hypot(px - ax, py - ay)
            else:
                t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / span))
                d = math.hypot(px - ax - t * dx, py - ay - t * dy)
            if d > worst:
                worst, index = d, i
        if worst > TOLERANCE_M:
            keep[index] = True
            stack += [(first, index), (index, last)]
    return [p for p, k in zip(points, keep) if k]


def graph(coords: dict, ways: list) -> tuple:
    uses = {}
    for refs in ways:
        for i, n in enumerate(refs):
            uses[n] = uses.get(n, 0) + (2 if i in (0, len(refs) - 1) else 1)
    edges = []
    for way in ways:
        refs = [n for n in way if n in coords]
        if len(refs) < 2:
            continue
        start = 0
        for i in range(1, len(refs)):
            if i == len(refs) - 1 or uses[refs[i]] > 1:
                part = refs[start : i + 1]
                if part[0] != part[-1] or len(part) > 2:
                    points = [coords[n] for n in part]
                    length = sum(metres(points[j], points[j + 1]) for j in range(len(points) - 1))
                    if length > 0:
                        edges.append((part[0], part[-1], length, simplify(points)[1:-1]))
                start = i
    return coords, edges


def largest(edges: list) -> tuple:
    parent = {}

    def find(x: int) -> int:
        while parent.setdefault(x, x) != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for a, b, _, _ in edges:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[ra] = rb
    size = {}
    for n in list(parent):
        r = find(n)
        size[r] = size.get(r, 0) + 1
    best = max(size, key=size.get)
    total = len(parent)
    kept = [e for e in edges if find(e[0]) == best]
    return kept, size[best], total


def varint(out: bytearray, value: int) -> None:
    while value >= 0x80:
        out.append((value & 0x7F) | 0x80)
        value >>= 7
    out.append(value)


def signed(out: bytearray, value: int) -> None:
    varint(out, (value << 1) ^ (value >> 63) if value < 0 else value << 1)


def encode(coords: dict, edges: list) -> tuple:
    used = sorted(
        {n for a, b, _, _ in edges for n in (a, b)},
        key=lambda n: (round(coords[n][0] * 200), coords[n][1]),
    )
    index = {n: i for i, n in enumerate(used)}
    fixed = [(round(coords[n][0] * SCALE), round(coords[n][1] * SCALE)) for n in used]
    rows = sorted(
        ((index[a], index[b], length, shape) for a, b, length, shape in edges),
        key=lambda e: (e[0], e[1]),
    )
    out = bytearray(MAGIC)
    for value in (VERSION, SCALE, len(fixed), len(rows)):
        varint(out, value)
    lat, lon = 0, 0
    for y, x in fixed:
        signed(out, y - lat)
        signed(out, x - lon)
        lat, lon = y, x
    previous = 0
    for a, b, length, shape in rows:
        varint(out, a - previous)
        signed(out, b - a)
        varint(out, max(1, round(length * 10)))
        varint(out, len(shape))
        y, x = fixed[a]
        for p in shape:
            py, px = round(p[0] * SCALE), round(p[1] * SCALE)
            signed(out, py - y)
            signed(out, px - x)
            y, x = py, px
        previous = a
    return bytes(out), len(fixed), len(rows)


def main() -> None:
    if not CACHE.exists() or '--fetch' in sys.argv:
        download()
    coords, edges = graph(*read_osm())
    kept, nodes, total = largest(edges)
    blob, n, e = encode(coords, kept)
    OUT.write_bytes(blob)
    print(
        f'{n} nodes, {e} edges, largest part '
        f'{nodes / total:.1%} of {total} nodes, {len(blob) / 1e6:.2f} MB'
    )


if __name__ == '__main__':
    main()
