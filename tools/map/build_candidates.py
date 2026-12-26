import json
import pathlib
import re
import sys
import unicodedata

from build_places import slug
from build_stations import distance, fetch

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
COORDS = ROOT / 'tools' / 'map' / 'places.json'
RAW = ROOT / 'tools' / 'map' / 'candidates-osm.json'
OUT = ROOT / 'site' / 'kort' / 'kandidater.js'
API = ROOT / 'site' / 'api' / 'kandidater.json'
PLACES = ROOT / 'site' / 'api' / 'steder.json'
CENTRE = {'lat': 55.6761, 'lon': 12.5683}
TAGS = (
    'nwr["amenity"="cafe"]["name"](area.a);nwr["shop"~"^(bakery|pastry|coffee)$"]["name"](area.a);'
)
MUNICIPALITY = 'area["admin_level"="7"]["name"="{}"]->.a;'
GENERIC = {
    'coffee',
    'kaffe',
    'cafe',
    'caffe',
    'bakery',
    'bageri',
    'bager',
    'bagerudsalg',
    'bar',
    'the',
    'and',
    'og',
    'co',
    'eatery',
    'kaffebar',
    'roasters',
    'koebenhavn',
    'kobenhavn',
    'copenhagen',
    'cph',
    'shop',
}
DISTRICTS = {
    'Indre By': 'Indre by',
    'Frederiksstaden': 'Indre by',
    'Nyboder': 'Indre by',
    'Gammelholm': 'Indre by',
    'Østervold': 'Indre by',
    'Nørrevold': 'Indre by',
    'Vestervold': 'Indre by',
    'Christianshavn': 'Christianshavn',
    'Holmen': 'Christianshavn',
    'Refshaleøen': 'Refshaleøen',
    'Østerbro': 'Østerbro',
    'Lyngbyvejskvarteret': 'Østerbro',
    'Nordhavn': 'Nordhavn',
    'Nørrebro': 'Nørrebro',
    'De Gamles By': 'Nørrebro',
    'Bispebjerg': 'Nordvest',
    'Utterslev': 'Nordvest',
    'Emdrup': 'Emdrup',
    'Vesterbro': 'Vesterbro',
    'Kødbyen': 'Vesterbro',
    'Carlsberg Byen': 'Vesterbro',
    'Kongens Enghave': 'Sydhavn',
    'Sydhavnen': 'Sydhavn',
    'Frederiksholm': 'Sydhavn',
    'Den Gule By': 'Sydhavn',
    'Valby': 'Valby',
    'Vigerslev': 'Valby',
    'Vanløse': 'Vanløse',
    'Brønshøj': 'Brønshøj',
    'Tingbjerg': 'Brønshøj',
    'Husum': 'Husum',
    'Islands Brygge': 'Amager',
    'Ballonparken': 'Amager',
    'Amagerbro': 'Amager',
    'Sundbyøster': 'Amager',
    'Sundbyvester': 'Amager',
    'Ørestad': 'Ørestad',
}
STOP = {'la', 'le', 'den', 'det', 'de', 'of', 'cafe', 'cafeen'}
KINDS = {'cafe': 'c', 'bakery': 'b', 'pastry': 'k', 'coffee': 'r'}


SPELT = {'det rene brød': 'Det rene brød', 'grød': 'Grød'}


def download() -> None:
    cph = fetch(
        f'[out:json][timeout:180];{MUNICIPALITY.format("Københavns Kommune")}({TAGS}'
        f'node["place"~"^(suburb|quarter)$"](area.a);rel["place"~"^(suburb'
        f'|quarter)$"](area.a););out center tags;'
    )['elements']
    frb = fetch(
        f'[out:json][timeout:180];'
        f'{MUNICIPALITY.format("Frederiksberg Kommune")}({TAGS});out center tags;'
    )['elements']
    RAW.write_text(
        json.dumps({'kbh': cph, 'frb': frb}, ensure_ascii=False) + '\n', encoding='utf-8'
    )


def plain(s: str) -> str:
    s = unicodedata.normalize(
        'NFD', s.casefold().replace('ø', 'oe').replace('æ', 'ae').replace('å', 'aa')
    )
    return ''.join(c for c in s if not unicodedata.combining(c))


def tokens(s: str) -> list:
    return re.findall(r'[a-z0-9]+', plain(s))


def match_key(s: str) -> str:
    w = tokens(s)
    return ''.join(x for x in w if x not in GENERIC) or ''.join(w)


def first_word(s: str) -> str:
    w = [x for x in tokens(s) if x not in GENERIC and x not in STOP]
    return w[0] if w else ''


def long_words(s: str) -> set:
    return {w for w in re.findall(r'[a-z0-9]{3,}', plain(s)) if w not in GENERIC}


def point(e: dict) -> dict:
    return {
        'lat': e.get('lat', e.get('center', {}).get('lat')),
        'lon': e.get('lon', e.get('center', {}).get('lon')),
    }


def district_anchors(elements: list) -> list:
    return [
        (DISTRICTS.get(e['tags']['name'], e['tags']['name']), point(e))
        for e in elements
        if 'place' in e['tags']
    ]


def reviewed_places() -> list:
    return [
        dict(c, navn=k.split('|')[0], by=k.split('|')[1])
        for k, c in json.loads(COORDS.read_text(encoding='utf-8')).items()
    ]


def openings(reviewed: list) -> list:
    whole = {' '.join(tokens(r['navn'])) + ' ' for r in reviewed}
    short = (' '.join(w for w in tokens(r['navn']) if w not in GENERIC) + ' ' for r in reviewed)
    return sorted(whole | {x for x in short if x.count(' ') > 1})


def shops(raw: dict, anchors: list) -> list:
    out = []
    for area, elements in (('kbh', raw['kbh']), ('frb', raw['frb'])):
        for e in elements:
            t = e['tags']
            if 'place' in t or t.get('access') in ('private', 'no') or t.get('private'):
                continue
            p = point(e)
            if p['lat'] is None:
                continue
            district = (
                'Frederiksberg'
                if area == 'frb'
                else min(anchors, key=lambda b: distance(p, b[1]))[0]
            )
            kind = KINDS.get(t.get('shop')) or 'c'
            out.append(
                {
                    'navn': t['name'].strip(),
                    'brand': (t.get('brand') or '').strip(),
                    'by': district,
                    'slags': kind,
                    **p,
                    'cvr': t.get('ref:DK:cvr', ''),
                    'osm': f'{e["type"]}/{e["id"]}',
                }
            )
    return out


def chains(found: list) -> list:
    parent = list(range(len(found)))

    def root(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    first = {}
    for i, c in enumerate(found):
        k = ''.join(tokens(c['brand'] or c['navn']))
        parent[root(i)] = root(first.setdefault(k, i))
    for i, c in enumerate(found):
        word = first_word(c['brand'] or c['navn'])
        for j in range(i):
            d = found[j]
            if (
                c['cvr']
                and c['cvr'] == d['cvr']
                and word
                and word == first_word(d['brand'] or d['navn'])
            ):
                parent[root(i)] = root(j)
    groups = {}
    for i, c in enumerate(found):
        groups.setdefault(root(i), []).append(c)
    return list(groups.values())


def same_shop(c: dict, r: dict) -> bool:
    if c['osm'] == r['kilde'][4:]:
        return True
    if r['kilde'].startswith('osm '):
        return distance(c, r) < 80 and bool(long_words(c['navn']) & long_words(r['navn']))
    return distance(c, r) < 25


def unreviewed(group: list, reviewed: list, keys: set, starts: list) -> tuple:
    if any(match_key(c['brand'] or c['navn']) in keys for c in group):
        return [], (group[0]['navn'], len(group), 'reviewed name')
    start = next(
        (x for x in starts for c in group if (' '.join(tokens(c['navn'])) + ' ').startswith(x)),
        None,
    )
    if start:
        return [], (group[0]['navn'], len(group), f'starts like reviewed {start.strip()}')
    left = [c for c in group if not any(same_shop(c, r) for r in reviewed)]
    if not left:
        return [], (group[0]['navn'], 0, 'same OSM place or name nearby')
    return left, None


def shortest_first(names: set) -> list:
    return sorted(names, key=lambda n: (len(n), SPELT.get(n.casefold()) != n, n))


def common_start(names: list) -> list:
    shared = []
    for ws in zip(*[n.split() for n in names]):
        if len({w.casefold() for w in ws}) > 1:
            break
        shared.append(ws[0])
    while shared and plain(shared[-1]) in STOP | {'og', '&', 'and', 'the'}:
        shared.pop()
    return shared


def chain_name(group: list) -> str:
    brands = shortest_first({c['brand'] for c in group if c['brand']})
    own = shortest_first({c['navn'] for c in group})
    shared = ' '.join(common_start([c['navn'] for c in group]))
    prefix = next((n for n in own if all(m.casefold().startswith(n.casefold()) for m in own)), None)
    name = brands[0] if brands else prefix or (shared if long_words(shared) else own[0])
    return name[0].upper() + name[1:]


def candidate(group: list) -> dict:
    main_shop = group[0]
    name = chain_name(group) if len(group) > 1 else main_shop['navn']
    return {
        'navn': name,
        'by': main_shop['by'],
        'slags': main_shop['slags'],
        'lat': round(main_shop['lat'], 6),
        'lon': round(main_shop['lon'], 6),
        'antal': len(group),
    }


def give_slugs(candidates: list, taken: set) -> None:
    used = set(taken)
    for c in candidates:
        s = slug(c['navn']) or 'sted'
        if s in used:
            s = f'{s}-{slug(c["by"])}'
        n = 2
        base = s
        while s in used:
            s = f'{base}-{n}'
            n += 1
        used.add(s)
        c['slug'] = s


def write(candidates: list) -> None:
    rows = [
        [c['slug'], c['navn'], c['by'], c['slags'], c['lat'], c['lon']]
        + ([c['antal']] if c['antal'] > 1 else [])
        for c in candidates
    ]
    js = json.dumps(rows, ensure_ascii=False, separators=(',', ':'))
    OUT.write_text(f'export const kandidater = {js};\n', encoding='utf-8')
    API.write_text(
        json.dumps({c['slug']: 1 for c in candidates}, ensure_ascii=False, separators=(',', ':'))
        + '\n',
        encoding='utf-8',
    )


def check_districts(reviewed: list, anchors: list, names: set) -> None:
    checked = [r for r in reviewed if r['by'] in names]
    agree = 0
    for r in checked:
        b = min((a for a in anchors if a[1] is not r), key=lambda a: distance(r, a[1]))[0]
        agree += b == r['by']
        if b != r['by']:
            print('  district:', r['navn'], r['by'], '->', b)
    print(
        'district check, each reviewed place left out in turn:', agree, 'of', len(checked), 'agree'
    )


def main() -> None:
    if '--fetch' in sys.argv or not RAW.exists():
        download()
    raw = json.loads(RAW.read_text(encoding='utf-8'))
    unlabelled = sorted(
        {
            e['tags']['name']
            for e in raw['kbh']
            if 'place' in e['tags'] and e['tags']['name'] not in DISTRICTS
        }
    )
    reviewed = reviewed_places()
    keys = {match_key(r['navn']) for r in reviewed}
    starts = openings(reviewed)
    names = set(DISTRICTS.values()) - {'Frederiksberg'}
    anchors = district_anchors(raw['kbh']) + [(r['by'], r) for r in reviewed if r['by'] in names]
    taken = set(json.loads(PLACES.read_text(encoding='utf-8')))
    found = shops(raw, anchors)
    left_out, candidates = [], []
    for group in chains(found):
        group.sort(key=lambda c: distance(c, CENTRE))
        left, reason = unreviewed(group, reviewed, keys, starts)
        if reason:
            left_out.append(reason)
        else:
            candidates.append(candidate(left))
    candidates.sort(key=lambda c: (match_key(c['navn']), c['by']))
    give_slugs(candidates, taken)
    write(candidates)
    print(
        len(found),
        'OSM places,',
        len(candidates),
        'candidates,',
        sum(c['antal'] > 1 for c in candidates),
        'chains,',
        len(left_out),
        'groups left out as reviewed',
    )
    for u in sorted(left_out):
        print('  out:', *u)
    check_districts(reviewed, anchors, names)
    if unlabelled:
        print('district points without a label:', ', '.join(unlabelled))
    print(OUT, f'{OUT.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
