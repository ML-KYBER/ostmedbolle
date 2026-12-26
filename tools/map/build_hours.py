import difflib
import json
import math
import pathlib
import re
import time
import unicodedata
import urllib.parse
import urllib.request
from typing import Optional

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
PLACES = ROOT / 'site' / 'kort' / 'steder.js'
CACHE = pathlib.Path(__file__).resolve().parent / 'opening-hours.json'
SERVERS = [
    'https://overpass-api.de/api/interpreter',
    'https://lz4.overpass-api.de/api/interpreter',
    'https://z.overpass-api.de/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
]
DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
DAY = r'(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)'
MONTH = r'(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|easter|\d{4}|week)'


def normalise(t: str) -> str:
    t = unicodedata.normalize(
        'NFKD', t.lower().replace('æ', 'ae').replace('ø', 'o').replace('å', 'aa')
    )
    t = ''.join(c for c in t if not unicodedata.combining(c))
    t = re.sub(
        r'\b(bageri|bakery|cafe|kaffe|coffee|og|the|aps|bager|bageriet|patisserie)\b', ' ', t
    )
    return re.sub(r'[^a-z0-9]+', '', t)


def metres(a: dict, b: dict) -> float:
    return math.hypot(
        (a['lat'] - b['lat']) * 111000,
        (a['lon'] - b['lon']) * 111000 * math.cos(math.radians(a['lat'])),
    )


def in_denmark(p: dict) -> bool:
    return 54.5 < p['lat'] < 57.8 and 8 < p['lon'] < 15.2


def days_of(spec: str) -> set:
    chosen = set()
    for part in re.split(r'\s*,\s*', spec):
        if part == 'PH':
            continue
        if '-' in part:
            a, b = (DAYS.index(x) for x in part.split('-'))
            chosen |= {(a + k) % 7 for k in range((b - a) % 7 + 1)}
        else:
            chosen.add(DAYS.index(part))
    return chosen


def intervals(rest: str) -> Optional[list]:
    if rest in ('off', 'closed'):
        return []
    out = []
    for t in re.split(r'\s*,\s*', rest):
        tm = re.fullmatch(r'(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})', t)
        if not tm:
            return None
        a, b = int(tm[1]) * 60 + int(tm[2]), int(tm[3]) * 60 + int(tm[4])
        if b <= a:
            b += 1440
        out.append([a, b])
    return out


def parse(oh: str) -> Optional[list]:
    oh = oh.strip()
    if oh == '24/7':
        return [[[0, 1440]] for _ in range(7)]
    week = [None] * 7
    for rule in re.split(rf'\s*;\s*|\s*\|\|\s*|(?<=\d)\s*,\s*(?={DAY}\b)', oh):
        if not rule:
            continue
        if re.match(MONTH, rule):
            if re.search(r'\b(off|closed)$', rule):
                continue
            return None
        m = re.fullmatch(rf'({DAY}(?:-{DAY})?(?:\s*,\s*{DAY}(?:-{DAY})?)*)?\s*(.*)', rule)
        chosen = days_of(m.group(1)) if m.group(1) else set(range(7))
        if not chosen:
            continue
        hours = intervals(m.group(2).strip())
        if hours is None:
            return None
        for d in chosen:
            week[d] = hours
    if all(d is None for d in week):
        return None
    return [d or [] for d in week]


def ask_overpass(places: list) -> list:
    q = (
        '[out:json][timeout:90];('
        + ''.join(
            f'nwr(around:120,{p["lat"]},{p["lon"]})["name"]["amenity"];nwr(around:120,{p["lat"]},{p["lon"]})["name"]["shop"];'
            for p in places
        )
        + ');out tags center;'
    )
    for attempt in range(8):
        url = SERVERS[attempt % len(SERVERS)]
        try:
            r = urllib.request.Request(
                url,
                data=urllib.parse.urlencode({'data': q}).encode(),
                headers={'User-Agent': 'bollekort-build/1.0'},
            )
            return json.load(urllib.request.urlopen(r, timeout=120))['elements']
        except Exception as e:
            print('  retry', attempt + 1, url.split('/')[2], str(e)[:60])
            time.sleep(10 + 5 * attempt)
    return None


def likeness(a: str, b: str) -> float:
    if not (a and b):
        return 0
    score = difflib.SequenceMatcher(None, a, b).ratio()
    return max(score, 0.9) if a in b or b in a else score


def entry(place: dict, elements: list) -> dict:
    best = None
    for e in elements:
        c = e.get('center') or e
        if 'lat' not in c or metres(place, c) > 120:
            continue
        score = likeness(normalise(place['navn']), normalise(e['tags']['name']))
        if score >= 0.75 and (best is None or score > best[0]):
            best = (score, e)
    if not best:
        return {'osm': None}
    e = best[1]
    oh = e['tags'].get('opening_hours')
    return {
        'osm': f'{e["type"]}/{e["id"]}',
        'navn': e['tags']['name'],
        'oh': oh,
        'uge': parse(oh) if oh else None,
    }


def save(cache: dict) -> None:
    CACHE.write_text(json.dumps(cache, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')


def look_up(places: list, cache: dict) -> None:
    missing = [p for p in places if p['slug'] not in cache]
    for i in range(0, len(missing), 20):
        batch = missing[i : i + 20]
        elements = ask_overpass(batch)
        if elements is None:
            print('batch failed, run again later:', [p['slug'] for p in batch])
            continue
        for p in batch:
            cache[p['slug']] = entry(p, elements)
        save(cache)
        time.sleep(3)


def main() -> None:
    s = PLACES.read_text(encoding='utf-8')
    places, _ = json.JSONDecoder().raw_decode(s[s.index('[') :])
    places = [p for p in places if in_denmark(p) and not p.get('lukket')]
    cache = json.loads(CACHE.read_text(encoding='utf-8')) if CACHE.exists() else {}
    look_up(places, cache)
    for v in cache.values():
        if v.get('oh'):
            v['uge'] = parse(v['oh'])
    save(cache)
    usable = sum(1 for p in places if cache.get(p['slug'], {}).get('uge'))
    print(
        f'{len(places)} places in Denmark, '
        f'{sum(1 for p in places if p["slug"] in cache)} looked up, '
        f'{usable} with usable hours'
    )
    for slug, v in cache.items():
        if v.get('oh') and not v.get('uge'):
            print('  not parsed:', slug, v['oh'])


if __name__ == '__main__':
    main()
