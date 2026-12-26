import csv
import json
import math
import pathlib
import re
import unicodedata
from typing import Optional

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
CSV = ROOT / 'tools' / 'map' / 'source' / 'bmo-reviews.csv'
COORDS = ROOT / 'tools' / 'map' / 'places.json'
OUT = ROOT / 'site' / 'kort' / 'steder.js'
STATIONS_OUT = ROOT / 'site' / 'kort' / 'stationer.js'
API = ROOT / 'site' / 'api' / 'steder.json'
STATIONS = ROOT / 'tools' / 'map' / 'stations.json'
WEB = ROOT / 'tools' / 'map' / 'web.json'
HOURS = ROOT / 'tools' / 'map' / 'opening-hours.json'
VOTES = ROOT / 'tools' / 'map' / 'peoples-choice.json'
DK = [(8.0, 54.55, 12.8, 57.8), (12.8, 55.3, 13.6, 56.3)]
CPH = (12.30, 55.55, 12.72, 55.85)
NEAR = 1200
ORDER = 'MSLT'
TOURIST_ONLY = {'node/7922151152'}
CLOSED = {'Il Buco|Amager', 'Delambo|Indre by'}


def slug(s: str) -> str:
    s = unicodedata.normalize('NFD', s.lower()).replace('æ', 'ae').replace('ø', 'o')
    s = ''.join(c for c in s if not unicodedata.combining(c))
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')


def num(v: str) -> Optional[float]:
    v = (v or '').strip().replace(',', '.')
    return float(v) if v else None


def inside(b: tuple, lon: float, lat: float) -> bool:
    return b[0] <= lon <= b[2] and b[1] <= lat <= b[3]


def dist(a: dict, b: dict) -> float:
    la = math.radians((a['lat'] + b['lat']) / 2)
    return math.hypot((a['lat'] - b['lat']) * 111320, (a['lon'] - b['lon']) * 111320 * math.cos(la))


def mode(s: dict) -> Optional[str]:
    if (
        s['osm'] in TOURIST_ONLY
        or s.get('usage') == 'tourism'
        or s.get('tourism')
        or s.get('historic')
        or s.get('railway:preserved') == 'yes'
    ):
        return None
    rw, st = s.get('railway'), s.get('station')
    if rw not in ('station', 'halt', 'tram_stop', 'stop') and (
        rw or not any(s.get(k) == 'yes' for k in ('subway', 'train', 'light_rail'))
    ):
        return None
    if st == 'subway' or s.get('subway') == 'yes':
        return 'M'
    if st == 'train' or s.get('train') == 'yes':
        return 'T'
    light = st == 'light_rail' or s.get('light_rail') == 'yes'
    tram = st == 'tram' or s.get('tram') == 'yes' or rw == 'tram_stop'
    if (light or tram) and any(inside(b, s['lon'], s['lat']) for b in DK):
        return 'L' if s.get('letbane') or not inside(CPH, s['lon'], s['lat']) else 'S'
    if light:
        return 'S'
    return None if tram else 'T'


def same(a: str, b: str, d: float) -> bool:
    a, b = a.casefold(), b.casefold()
    return (a == b and d < 500) or ((a.startswith(b + ' ') or b.startswith(a + ' ')) and d < 300)


def stations() -> list:
    pts = []
    for s in json.loads(STATIONS.read_text(encoding='utf-8')):
        m = mode(s)
        if m:
            pts.append(
                dict(s, m=m, n=re.sub(r'\s+(st\.?|station)$', '', s['name'].strip(), flags=re.I))
            )
    groups = []
    for p in sorted(pts, key=lambda p: ORDER.index(p['m'])):
        g = next(
            (g for g in groups if same(g['navn'], p['n'], min(dist(p, q) for q in g['pts']))), None
        )
        if g:
            g['pts'].append(p)
        else:
            groups.append({'navn': p['n'], 'pts': [p]})
    for g in groups:
        g['typer'] = ''.join(m for m in ORDER if any(q['m'] == m for q in g['pts']))
    return groups


def read_json(path: pathlib.Path) -> dict:
    return json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}


def review(row: dict) -> dict:
    return {
        'dato': row['Besøgt den'],
        'bolle': num(row['Bolle']),
        'smor': num(row['Smør']),
        'ost': num(row['Ost']),
        'kaffe': num(row['Kaffe']),
        'sodt': num(row['Sødt']),
        'bmo': num(row['BMO_Score']),
        'kit': num(row['KIT_Score']),
        'ostetype': row['Oste_type']
        if row['Oste_type'] and not row['Oste_type'].startswith('Ukendt')
        else None,
        'pris': num(row['Pris_BMO']),
        'prisKit': num(row['Pris_kit']),
        'link': row['Link'] if row['Link'].startswith('https://www.instagram.com/') else None,
    }


def new_place(row: dict, key: str, spot: dict, votes: dict, web: dict) -> dict:
    place = {
        'navn': row['Navn'],
        'slug': slug(row['Navn']),
        'by': row['By'],
        'lat': spot['lat'],
        'lon': spot['lon'],
        'besog': [],
    }
    if key in CLOSED:
        place['lukket'] = 1
    if key in votes:
        place['folket'] = [votes[key]['runde'], votes[key]['stemmer']]
    for f in ('web', 'menu'):
        if web.get(key, {}).get(f):
            place[f] = web[key][f]
    return place


def reviewed_places() -> tuple:
    coords = json.loads(COORDS.read_text(encoding='utf-8'))
    web, votes = read_json(WEB), read_json(VOTES)
    places, missing = {}, []
    with CSV.open(encoding='utf-8-sig') as f:
        rows = list(csv.DictReader(f, delimiter=';'))
    for row in rows:
        key = f'{row["Navn"]}|{row["By"]}'
        visit = review(row)
        if key not in places:
            if key not in coords:
                missing.append(key)
                continue
            places[key] = new_place(row, key, coords[key], votes, web)
        places[key]['besog'].append(visit)
    return list(places.values()), missing


def finish(places: list) -> list:
    hours = read_json(HOURS)
    groups, used = stations(), {}
    for i, place in enumerate(places):
        d, g = min(
            ((min(dist(place, q) for q in g['pts']), gi) for gi, g in enumerate(groups)),
            default=(NEAR + 1, None),
        )
        if d <= NEAR:
            place['st'] = [used.setdefault(g, len(used)), round(d)]
        place['besog'].sort(key=lambda v: v['dato'], reverse=True)
        place['bun'] = i % 6 + 1
        if not place.get('lukket') and hours.get(place['slug'], {}).get('uge'):
            place['t'] = hours[place['slug']]['uge']
    return [
        {
            'navn': groups[g]['navn'],
            'typer': groups[g]['typer'],
            'lat': groups[g]['pts'][0]['lat'],
            'lon': groups[g]['pts'][0]['lon'],
        }
        for g in used
    ]


def compact(value: list) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'))


def main() -> None:
    places, missing = reviewed_places()
    used = finish(places)
    slugs = [p['slug'] for p in places]
    assert len(set(slugs)) == len(slugs) and all(slugs), 'slugs must be unique and non-empty'
    API.write_text(
        json.dumps({p['slug']: 0 if p.get('lukket') else 1 for p in places}, ensure_ascii=False)
        + '\n',
        encoding='utf-8',
    )
    OUT.write_text(f'export const steder = {compact(places)};\n', encoding='utf-8')
    STATIONS_OUT.write_text(f'export const stationer = {compact(used)};\n', encoding='utf-8')
    print(
        len(places),
        'places,',
        sum(len(p['besog']) for p in places),
        'reviews;',
        len(missing),
        'without coordinates:',
        ', '.join(missing),
    )
    print(
        sum('st' in p for p in places),
        'places with a station within',
        NEAR,
        'm,',
        len(used),
        'stations;',
        sum('t' in p for p in places),
        'with opening hours',
    )


if __name__ == '__main__':
    main()
