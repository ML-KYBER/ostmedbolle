import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from pmt import Reader, cover, fetch, plan, write

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
CACHE = ROOT / 'tools' / 'map' / '.cache'
OUT = ROOT / 'site' / 'kort' / 'tiles'
CPH = (12.36, 55.58, 12.68, 55.81)
DK = [(8.0, 54.55, 12.8, 57.8), (12.8, 55.3, 13.6, 56.3)]


def inside(b: tuple, lon: float, lat: float) -> bool:
    return b[0] <= lon <= b[2] and b[1] <= lat <= b[3]


def spec() -> dict:
    pts = [
        (c['lon'], c['lat'])
        for c in json.loads(
            (ROOT / 'tools' / 'map' / 'places.json').read_text(encoding='utf-8')
        ).values()
    ]
    far = [(x, y) for x, y in pts if not any(inside(b, x, y) for b in DK)]
    near = [(x, y) for x, y in pts if not inside(CPH, x, y)]
    return {
        'verden': (0, 5, [(-180, -85, 180, 85)]),
        'region': (6, 10, DK + [(x - 0.6, y - 0.4, x + 0.6, y + 0.4) for x, y in far]),
        'detalje': (
            11,
            14,
            [CPH] + [(x - 0.045, y - 0.025, x + 0.045, y + 0.025) for x, y in near],
        ),
    }


def tile(z: int, x: int, y: int) -> pathlib.Path:
    return CACHE / str(z) / str(x) / str(y)


def main() -> None:
    rd = None
    OUT.mkdir(parents=True, exist_ok=True)
    CACHE.mkdir(parents=True, exist_ok=True)
    meta_path = CACHE / 'meta.json'
    for name, (z0, z1, boxes) in spec().items():
        tiles = cover(boxes, z0, z1)
        todo = {t for t in tiles if not tile(*t).exists()}
        if todo:
            rd = rd or Reader()
            if not meta_path.exists():
                meta_path.write_bytes(rd.meta)
            for (z, x, y), b in fetch(rd, plan(rd, todo)).items():
                tile(z, x, y).parent.mkdir(parents=True, exist_ok=True)
                tile(z, x, y).write_bytes(b)
        have = {t: tile(*t).read_bytes() for t in tiles if tile(*t).exists()}
        w, s = (min(b[i] for b in boxes) for i in (0, 1))
        e, n = (max(b[i] for b in boxes) for i in (2, 3))
        size = write(
            str(OUT / f'{name}.pmtiles'),
            have,
            meta_path.read_bytes(),
            z0,
            z1,
            (w, s, e, n),
            (12.57, 55.68, z0),
        )
        print(name, len(have), 'tiles', len(todo), 'new', round(size / 1e6, 1), 'MB')


if __name__ == '__main__':
    main()
