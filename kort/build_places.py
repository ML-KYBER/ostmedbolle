import csv
import json
import math
import pathlib
import re
import unicodedata

ROOT = pathlib.Path(__file__).resolve().parent.parent
CSV = ROOT / 'materiale' / 'BMO_data.csv'
COORDS = ROOT / 'kort' / 'steder.json'
OUT = ROOT / 'coming-soon' / 'kort' / 'steder.js'
API = ROOT / 'coming-soon' / 'api' / 'steder.json'
STATIONS = ROOT / 'kort' / 'stationer.json'
WEB = ROOT / 'kort' / 'web.json'
HOURS = ROOT / 'kort' / 'aabningstider.json'
FOLKET = ROOT / 'kort' / 'folket.json'
DK = [(8.0, 54.55, 12.8, 57.8), (12.8, 55.3, 13.6, 56.3)]
CPH = (12.30, 55.55, 12.72, 55.85)
NEAR = 1200
ORDER = 'MSLT'
TURIST = {'node/7922151152'}
LUKKET = {'Il Buco|Amager', 'Delambo|Indre by'}


def slug(s):
    s = unicodedata.normalize('NFD', s.lower()).replace('æ', 'ae').replace('ø', 'o')
    s = ''.join(c for c in s if not unicodedata.combining(c))
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')


def num(v):
    v = (v or '').strip().replace(',', '.')
    return float(v) if v else None


def inside(b, lon, lat):
    return b[0] <= lon <= b[2] and b[1] <= lat <= b[3]


def dist(a, b):
    la = math.radians((a['lat'] + b['lat']) / 2)
    return math.hypot((a['lat'] - b['lat']) * 111320, (a['lon'] - b['lon']) * 111320 * math.cos(la))


def mode(s):
    if s['osm'] in TURIST or s.get('usage') == 'tourism' or s.get('tourism') or s.get('historic') or s.get('railway:preserved') == 'yes':
        return None
    rw, st = s.get('railway'), s.get('station')
    if rw not in ('station', 'halt', 'tram_stop', 'stop') and (rw or not any(s.get(k) == 'yes' for k in ('subway', 'train', 'light_rail'))):
        return None
    if st == 'subway' or s.get('subway') == 'yes':
        return 'M'
    if st == 'train' or s.get('train') == 'yes':
        return 'T'
    lys = st == 'light_rail' or s.get('light_rail') == 'yes'
    tram = st == 'tram' or s.get('tram') == 'yes' or rw == 'tram_stop'
    if (lys or tram) and any(inside(b, s['lon'], s['lat']) for b in DK):
        return 'L' if s.get('letbane') or not inside(CPH, s['lon'], s['lat']) else 'S'
    if lys:
        return 'S'
    return None if tram else 'T'


def same(a, b, d):
    a, b = a.casefold(), b.casefold()
    return (a == b and d < 500) or ((a.startswith(b + ' ') or b.startswith(a + ' ')) and d < 300)


def stations():
    pts = []
    for s in json.load(open(STATIONS, encoding='utf-8')):
        m = mode(s)
        if m:
            pts.append(dict(s, m=m, n=re.sub(r'\s+(st\.?|station)$', '', s['name'].strip(), flags=re.I)))
    groups = []
    for p in sorted(pts, key=lambda p: ORDER.index(p['m'])):
        g = next((g for g in groups if same(g['navn'], p['n'], min(dist(p, q) for q in g['pts']))), None)
        if g:
            g['pts'].append(p)
        else:
            groups.append({'navn': p['n'], 'pts': [p]})
    for g in groups:
        g['typer'] = ''.join(m for m in ORDER if any(q['m'] == m for q in g['pts']))
    return groups


def main():
    rows = list(csv.DictReader(open(CSV, encoding='utf-8-sig'), delimiter=';'))
    coords = json.load(open(COORDS, encoding='utf-8'))
    web = json.load(open(WEB, encoding='utf-8')) if WEB.exists() else {}
    hours = json.load(open(HOURS, encoding='utf-8')) if HOURS.exists() else {}
    folket = json.load(open(FOLKET, encoding='utf-8')) if FOLKET.exists() else {}
    places, order, missing = {}, [], []
    for r in rows:
        key = f"{r['Navn']}|{r['By']}"
        visit = {
            'dato': r['Besøgt den'],
            'bolle': num(r['Bolle']), 'smor': num(r['Smør']), 'ost': num(r['Ost']), 'kaffe': num(r['Kaffe']), 'sodt': num(r['Sødt']),
            'bmo': num(r['BMO_Score']), 'kit': num(r['KIT_Score']),
            'ostetype': r['Oste_type'] if r['Oste_type'] and not r['Oste_type'].startswith('Ukendt') else None,
            'pris': num(r['Pris_BMO']), 'prisKit': num(r['Pris_kit']),
            'link': r['Link'] if r['Link'].startswith('https://www.instagram.com/') else None,
        }
        if key not in places:
            if key not in coords:
                missing.append(key)
                continue
            c = coords[key]
            places[key] = {'navn': r['Navn'], 'slug': slug(r['Navn']), 'by': r['By'], 'lat': c['lat'], 'lon': c['lon'], 'besog': []}
            if key in LUKKET:
                places[key]['lukket'] = 1
            if key in folket:
                places[key]['folket'] = [folket[key]['runde'], folket[key]['stemmer']]
            for f in ('web', 'menu'):
                if web.get(key, {}).get(f):
                    places[key][f] = web[key][f]
            order.append(key)
        places[key]['besog'].append(visit)
    groups, used = stations(), {}
    info, feats = [], []
    for i, key in enumerate(order):
        p = places[key]
        d, g = min(((min(dist(p, q) for q in g['pts']), gi) for gi, g in enumerate(groups)), default=(NEAR + 1, None))
        if d <= NEAR:
            p['st'] = [used.setdefault(g, len(used)), round(d)]
        p['besog'].sort(key=lambda v: v['dato'], reverse=True)
        p['bun'] = i % 6 + 1
        if not p.get('lukket') and hours.get(p['slug'], {}).get('uge'):
            p['t'] = hours[p['slug']]['uge']
        info.append(p)
        s = p['besog'][0]['bmo']
        props = {'i': i, 'b': p['bun'], 'n': -1 if p.get('lukket') else s if s is not None else 0, 's': f'{s:.1f}'.replace('.', ',') if s is not None else ''}
        if p.get('lukket'):
            props['l'] = 1
        if p.get('folket'):
            props['f'] = 1
        feats.append({'type': 'Feature', 'id': i, 'geometry': {'type': 'Point', 'coordinates': [p['lon'], p['lat']]},
                      'properties': props})
    geo = {'type': 'FeatureCollection', 'features': feats}
    st = [{'navn': groups[g]['navn'], 'typer': groups[g]['typer'], 'lat': groups[g]['pts'][0]['lat'], 'lon': groups[g]['pts'][0]['lon']} for g in used]
    js = lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':'))
    slugs = [p['slug'] for p in info]
    assert len(set(slugs)) == len(slugs) and all(slugs), 'slugs must be unique and non-empty'
    API.write_text(json.dumps({p['slug']: 0 if p.get('lukket') else 1 for p in info}, ensure_ascii=False) + '\n', encoding='utf-8')
    OUT.write_text(f'export const steder = {js(info)};\nexport const punkter = {js(geo)};\nexport const stationer = {js(st)};\n', encoding='utf-8')
    print(len(info), 'places,', sum(len(p['besog']) for p in info), 'reviews;', len(missing), 'without coordinates:', ', '.join(missing))
    print(sum('st' in p for p in info), 'places with a station within', NEAR, 'm,', len(st), 'stations;', sum('t' in p for p in info), 'with opening hours')


if __name__ == '__main__':
    main()
