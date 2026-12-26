import gzip
import hashlib
import math
import pathlib
import struct
import sys
import urllib.request
from typing import Optional

SRC = 'https://build.protomaps.com/20261202.pmtiles'
UA = {'User-Agent': 'map-build-script/1.0'}


def get(url: str, a: int, n: int) -> bytes:
    r = urllib.request.Request(url, headers={**UA, 'Range': f'bytes={a}-{a + n - 1}'})
    with urllib.request.urlopen(r, timeout=300) as f:
        b = f.read()
    if len(b) != n:
        raise OSError(f'range {a}+{n} gave {len(b)}')
    return b


def read_varint(b: bytes, i: int) -> tuple:
    v = s = 0
    while True:
        c = b[i]
        i += 1
        v |= (c & 0x7F) << s
        s += 7
        if c < 0x80:
            return v, i


def write_varint(out: bytearray, v: int) -> None:
    while v >= 0x80:
        out.append((v & 0x7F) | 0x80)
        v >>= 7
    out.append(v)


def rotate(n: int, x: int, y: int, rx: int, ry: int) -> tuple:
    if ry == 0:
        if rx != 0:
            x = n - 1 - x
            y = n - 1 - y
        return y, x
    return x, y


def tile_id(z: int, x: int, y: int) -> int:
    acc = ((1 << (z * 2)) - 1) // 3
    a = z - 1
    while a >= 0:
        s = 1 << a
        rx = s & x
        ry = s & y
        acc += ((3 * rx) ^ ry) << a
        x, y = rotate(s, x, y, rx, ry)
        a -= 1
    return acc


def header(b: bytes) -> dict:
    q = struct.unpack_from('<QQQQQQQQQQQ', b, 8)
    k = [
        'root_off',
        'root_len',
        'meta_off',
        'meta_len',
        'leaf_off',
        'leaf_len',
        'data_off',
        'data_len',
        'n_addr',
        'n_entries',
        'n_contents',
    ]
    h = dict(zip(k, q))
    h['clustered'], h['icomp'], h['tcomp'], h['ttype'], h['minz'], h['maxz'] = struct.unpack_from(
        '<BBBBBB', b, 96
    )
    return h


def read_directory(b: bytes) -> list:
    b = gzip.decompress(b)
    n, i = read_varint(b, 0)
    ids, runs, lens, offs = [], [], [], []
    last = 0
    for _ in range(n):
        d, i = read_varint(b, i)
        last += d
        ids.append(last)
    for _ in range(n):
        v, i = read_varint(b, i)
        runs.append(v)
    for _ in range(n):
        v, i = read_varint(b, i)
        lens.append(v)
    for k in range(n):
        v, i = read_varint(b, i)
        offs.append(offs[k - 1] + lens[k - 1] if v == 0 and k > 0 else v - 1)
    return list(zip(ids, runs, lens, offs))


def write_directory(entries: list) -> bytes:
    out = bytearray()
    write_varint(out, len(entries))
    last = 0
    for e in entries:
        write_varint(out, e[0] - last)
        last = e[0]
    for e in entries:
        write_varint(out, e[1])
    for e in entries:
        write_varint(out, e[2])
    for k, e in enumerate(entries):
        if k > 0 and e[3] == entries[k - 1][3] + entries[k - 1][2]:
            write_varint(out, 0)
        else:
            write_varint(out, e[3] + 1)
    return (
        gzip.compress(bytes(out), 9, mtime=0)
        if sys.version_info >= (3, 8)
        else gzip.compress(bytes(out))
    )


class Reader:
    def __init__(self, url: str = SRC) -> None:
        self.url = url
        b = get(url, 0, 16384)
        self.h = header(b)
        h = self.h
        self.root = read_directory(b[h['root_off'] : h['root_off'] + h['root_len']])
        self.leaves = {}
        self.meta = gzip.decompress(get(url, h['meta_off'], h['meta_len']))

    def leaf(self, off: int, n: int) -> list:
        if off not in self.leaves:
            self.leaves[off] = read_directory(get(self.url, self.h['leaf_off'] + off, n))
        return self.leaves[off]

    def find(self, t: int) -> Optional[tuple]:
        d = self.root
        for _ in range(4):
            lo, hi = 0, len(d) - 1
            if not d or t < d[0][0]:
                return None
            while lo < hi:
                m = (lo + hi + 1) // 2
                if d[m][0] <= t:
                    lo = m
                else:
                    hi = m - 1
            e = d[lo]
            if e[1] == 0:
                d = self.leaf(e[3], e[2])
                continue
            if t < e[0] + e[1]:
                return (self.h['data_off'] + e[3], e[2])
            return None
        return None


def lon2x(lon: float, z: int) -> int:
    return int((lon + 180) / 360 * (1 << z))


def lat2y(lat: float, z: int) -> int:
    r = math.radians(lat)
    return int((1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * (1 << z))


def cover(boxes: list, z0: int, z1: int) -> set:
    out = set()
    for z in range(z0, z1 + 1):
        n = 1 << z
        for w, s, e, nn in boxes:
            for x in range(max(0, lon2x(w, z)), min(n - 1, lon2x(e, z)) + 1):
                for y in range(max(0, lat2y(nn, z)), min(n - 1, lat2y(s, z)) + 1):
                    out.add((z, x, y))
    return out


def plan(rd: Reader, tiles: set) -> dict:
    locs = {}
    for z, x, y in tiles:
        f = rd.find(tile_id(z, x, y))
        if f:
            locs[(z, x, y)] = f
    return locs


def fetch(rd: Reader, locs: dict, gap: int = 256 * 1024) -> dict:
    spans = sorted(set(locs.values()))
    data, i = {}, 0
    while i < len(spans):
        a = spans[i][0]
        end = a + spans[i][1]
        j = i + 1
        while j < len(spans) and spans[j][0] - end <= gap:
            end = max(end, spans[j][0] + spans[j][1])
            j += 1
        blob = get(rd.url, a, end - a)
        for o, n in spans[i:j]:
            data[(o, n)] = blob[o - a : o - a + n]
        i = j
    return {k: data[v] for k, v in locs.items()}


def directory(tiles: dict) -> tuple:
    by_id = sorted((tile_id(*k), v) for k, v in tiles.items())
    blobs, seen, entries, off = [], {}, [], 0
    for t, b in by_id:
        digest = hashlib.sha1(b).digest()
        if digest in seen:
            o, n = seen[digest]
            if entries and entries[-1][3] == o and entries[-1][0] + entries[-1][1] == t:
                entries[-1][1] += 1
                continue
            entries.append([t, 1, n, o])
            continue
        seen[digest] = (off, len(b))
        blobs.append(b)
        entries.append([t, 1, len(b), off])
        off += len(b)
    return len(by_id), entries, blobs


def split_directory(entries: list) -> tuple:
    leafsize = 4096
    while True:
        if len(entries) <= leafsize:
            root, leaves = write_directory(entries), b''
        else:
            parts, pointers, lo = [], [], 0
            for k in range(0, len(entries), leafsize):
                chunk = write_directory(entries[k : k + leafsize])
                pointers.append([entries[k][0], 0, len(chunk), lo])
                parts.append(chunk)
                lo += len(chunk)
            root, leaves = write_directory(pointers), b''.join(parts)
        if len(root) <= 16384 - 127:
            return root, leaves
        leafsize *= 2


def write(
    path: str, tiles: dict, meta: bytes, minz: int, maxz: int, bounds: tuple, center: tuple
) -> int:
    addressed, entries, blobs = directory(tiles)
    data = b''.join(blobs)
    root, leaves = split_directory(entries)
    packed_meta = gzip.compress(meta, mtime=0)
    root_at = 127
    meta_at = root_at + len(root)
    leaves_at = meta_at + len(packed_meta)
    data_at = leaves_at + len(leaves)
    head = bytearray(b'PMTiles\x03')
    head += struct.pack(
        '<QQQQQQQQQQQ',
        root_at,
        len(root),
        meta_at,
        len(packed_meta),
        leaves_at,
        len(leaves),
        data_at,
        len(data),
        addressed,
        len(entries),
        len(blobs),
    )
    head += struct.pack('<BBBBBB', 1, 2, 2, 1, minz, maxz)
    head += struct.pack('<iiii', *[round(v * 1e7) for v in bounds])
    head += struct.pack('<Bii', center[2], round(center[0] * 1e7), round(center[1] * 1e7))
    assert len(head) == 127
    with pathlib.Path(path).open('wb') as f:
        f.write(bytes(head) + root + packed_meta + leaves + data)
    return len(head) + len(root) + len(packed_meta) + len(leaves) + len(data)
