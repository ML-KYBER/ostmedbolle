import json
import pathlib
import re
import sys
import unicodedata

from build_places import slug
from build_stations import afstand, fetch

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
COORDS = ROOT / 'tools' / 'kort' / 'steder.json'
RAW = ROOT / 'tools' / 'kort' / 'kandidater_osm.json'
OUT = ROOT / 'site' / 'kort' / 'kandidater.js'
API = ROOT / 'site' / 'api' / 'kandidater.json'
PLACES = ROOT / 'site' / 'api' / 'steder.json'
CENTRUM = {'lat': 55.6761, 'lon': 12.5683}
TAGS = 'nwr["amenity"="cafe"]["name"](area.a);nwr["shop"~"^(bakery|pastry|coffee)$"]["name"](area.a);'
KOMMUNE = 'area["admin_level"="7"]["name"="{}"]->.a;'
GENERIC = {'coffee', 'kaffe', 'cafe', 'caffe', 'bakery', 'bageri', 'bager', 'bagerudsalg', 'bar', 'the', 'and', 'og', 'co', 'eatery', 'kaffebar', 'roasters', 'koebenhavn', 'kobenhavn', 'copenhagen', 'cph', 'shop'}
BYDEL = {
    'Indre By': 'Indre by', 'Frederiksstaden': 'Indre by', 'Nyboder': 'Indre by', 'Gammelholm': 'Indre by', 'Østervold': 'Indre by', 'Nørrevold': 'Indre by', 'Vestervold': 'Indre by',
    'Christianshavn': 'Christianshavn', 'Holmen': 'Christianshavn', 'Refshaleøen': 'Refshaleøen',
    'Østerbro': 'Østerbro', 'Lyngbyvejskvarteret': 'Østerbro', 'Nordhavn': 'Nordhavn',
    'Nørrebro': 'Nørrebro', 'De Gamles By': 'Nørrebro',
    'Bispebjerg': 'Nordvest', 'Utterslev': 'Nordvest', 'Emdrup': 'Emdrup',
    'Vesterbro': 'Vesterbro', 'Kødbyen': 'Vesterbro', 'Carlsberg Byen': 'Vesterbro',
    'Kongens Enghave': 'Sydhavn', 'Sydhavnen': 'Sydhavn', 'Frederiksholm': 'Sydhavn', 'Den Gule By': 'Sydhavn',
    'Valby': 'Valby', 'Vigerslev': 'Valby', 'Vanløse': 'Vanløse', 'Brønshøj': 'Brønshøj', 'Tingbjerg': 'Brønshøj', 'Husum': 'Husum',
    'Islands Brygge': 'Amager', 'Ballonparken': 'Amager', 'Amagerbro': 'Amager', 'Sundbyøster': 'Amager', 'Sundbyvester': 'Amager', 'Ørestad': 'Ørestad',
}
STOP = {'la', 'le', 'den', 'det', 'de', 'of', 'cafe', 'cafeen'}
SLAGS = {'cafe': 'c', 'bakery': 'b', 'pastry': 'k', 'coffee': 'r'}


def hent():
    kbh = fetch(f'[out:json][timeout:180];{KOMMUNE.format("Københavns Kommune")}({TAGS}node["place"~"^(suburb|quarter)$"](area.a);rel["place"~"^(suburb|quarter)$"](area.a););out center tags;')['elements']
    frb = fetch(f'[out:json][timeout:180];{KOMMUNE.format("Frederiksberg Kommune")}({TAGS});out center tags;')['elements']
    RAW.write_text(json.dumps({'kbh': kbh, 'frb': frb}, ensure_ascii=False) + '\n', encoding='utf-8')


def ren(s):
    s = unicodedata.normalize('NFD', s.casefold().replace('ø', 'oe').replace('æ', 'ae').replace('å', 'aa'))
    return ''.join(c for c in s if not unicodedata.combining(c))


def nogle(s):
    w = re.findall(r'[a-z0-9]+', ren(s))
    return ''.join(x for x in w if x not in GENERIC) or ''.join(w)


def forste(s):
    w = [x for x in re.findall(r'[a-z0-9]+', ren(s)) if x not in GENERIC and x not in STOP]
    return w[0] if w else ''


def ord_(s):
    return {w for w in re.findall(r'[a-z0-9]{3,}', ren(s)) if w not in GENERIC}


def punkt(e):
    return {'lat': e.get('lat', e.get('center', {}).get('lat')), 'lon': e.get('lon', e.get('center', {}).get('lon'))}


def main():
    if '--hent' in sys.argv or not RAW.exists():
        hent()
    raw = json.load(open(RAW, encoding='utf-8'))
    bydele = [(BYDEL.get(e['tags']['name'], e['tags']['name']), punkt(e)) for e in raw['kbh'] if 'place' in e['tags']]
    ukendt = sorted({e['tags']['name'] for e in raw['kbh'] if 'place' in e['tags'] and e['tags']['name'] not in BYDEL})
    reviewed = [dict(c, navn=k.split('|')[0], by=k.split('|')[1]) for k, c in json.load(open(COORDS, encoding='utf-8')).items()]
    rnogle = {nogle(r['navn']) for r in reviewed}
    rstart = {' '.join(re.findall(r'[a-z0-9]+', ren(r['navn']))) + ' ' for r in reviewed}
    rstart |= {x for x in (' '.join(w for w in re.findall(r'[a-z0-9]+', ren(r['navn'])) if w not in GENERIC) + ' ' for r in reviewed) if x.count(' ') > 1}
    navne = set(BYDEL.values()) - {'Frederiksberg'}
    ankre = bydele + [(r['by'], r) for r in reviewed if r['by'] in navne]
    taget = set(json.load(open(PLACES, encoding='utf-8')))
    alle = []
    for omr, els in (('kbh', raw['kbh']), ('frb', raw['frb'])):
        for e in els:
            t = e['tags']
            if 'place' in t or t.get('access') in ('private', 'no') or t.get('private'):
                continue
            p = punkt(e)
            if p['lat'] is None:
                continue
            by = 'Frederiksberg' if omr == 'frb' else min(ankre, key=lambda b: afstand(p, b[1]))[0]
            slags = SLAGS.get(t.get('shop')) or 'c'
            alle.append({'navn': t['name'].strip(), 'brand': (t.get('brand') or '').strip(), 'by': by, 'slags': slags, **p, 'cvr': t.get('ref:DK:cvr', ''), 'osm': f"{e['type']}/{e['id']}"})
    far = list(range(len(alle)))

    def rod(i):
        while far[i] != i:
            far[i] = far[far[i]]
            i = far[i]
        return i

    forst = {}
    for i, c in enumerate(alle):
        k = ''.join(re.findall(r'[a-z0-9]+', ren(c['brand'] or c['navn'])))
        far[rod(i)] = rod(forst.setdefault(k, i))
    for i, c in enumerate(alle):
        for j in range(i):
            d = alle[j]
            if c['cvr'] and c['cvr'] == d['cvr'] and forste(c['brand'] or c['navn']) and forste(c['brand'] or c['navn']) == forste(d['brand'] or d['navn']):
                far[rod(i)] = rod(j)
    grupper = {}
    for i, c in enumerate(alle):
        grupper.setdefault(rod(i), []).append(c)
    ude, kandidater = [], []
    for g in grupper.values():
        g.sort(key=lambda c: afstand(c, CENTRUM))
        hoved = g[0]
        if any(nogle(c['brand'] or c['navn']) in rnogle for c in g):
            ude.append((hoved['navn'], len(g), 'reviewed name'))
            continue
        start = next((x for x in rstart for c in g if (' '.join(re.findall(r'[a-z0-9]+', ren(c['navn']))) + ' ').startswith(x)), None)
        if start:
            ude.append((hoved['navn'], len(g), f'starts like reviewed {start.strip()}'))
            continue
        g = [c for c in g if not any(c['osm'] == r['kilde'][4:] or (r['kilde'].startswith('osm ') and afstand(c, r) < 80 and ord_(c['navn']) & ord_(r['navn'])) or (not r['kilde'].startswith('osm ') and afstand(c, r) < 25) for r in reviewed)]
        if not g:
            ude.append((hoved['navn'], 0, 'same OSM place or name nearby'))
            continue
        hoved = g[0]
        navn = hoved['navn']
        if len(g) > 1:
            brands = sorted({c['brand'] for c in g if c['brand']}, key=len)
            egne = sorted({c['navn'] for c in g}, key=len)
            faelles = []
            for ws in zip(*[c['navn'].split() for c in g]):
                if len({w.casefold() for w in ws}) > 1:
                    break
                faelles.append(ws[0])
            while faelles and ren(faelles[-1]) in STOP | {'og', '&', 'and', 'the'}:
                faelles.pop()
            praefiks = next((n for n in egne if all(m.casefold().startswith(n.casefold()) for m in egne)), None)
            navn = brands[0] if brands else praefiks or (' '.join(faelles) if ord_(' '.join(faelles)) else egne[0])
            navn = navn[0].upper() + navn[1:]
        kandidater.append({'navn': navn, 'by': hoved['by'], 'slags': hoved['slags'], 'lat': round(hoved['lat'], 6), 'lon': round(hoved['lon'], 6), 'antal': len(g)})
    kandidater.sort(key=lambda c: (nogle(c['navn']), c['by']))
    brugt = set(taget)
    for c in kandidater:
        s = slug(c['navn']) or 'sted'
        if s in brugt:
            s = f"{s}-{slug(c['by'])}"
        n = 2
        base = s
        while s in brugt:
            s = f'{base}-{n}'
            n += 1
        brugt.add(s)
        c['slug'] = s
    rows = [[c['slug'], c['navn'], c['by'], c['slags'], c['lat'], c['lon']] + ([c['antal']] if c['antal'] > 1 else []) for c in kandidater]
    js = json.dumps(rows, ensure_ascii=False, separators=(',', ':'))
    OUT.write_text(f'export const kandidater = {js};\n', encoding='utf-8')
    API.write_text(json.dumps({c['slug']: 1 for c in kandidater}, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(len(alle), 'OSM places,', len(kandidater), 'candidates,', sum(c['antal'] > 1 for c in kandidater), 'chains,', len(ude), 'groups left out as reviewed')
    for u in sorted(ude):
        print('  out:', *u)
    tjek = [r for r in reviewed if r['by'] in navne]
    enig = 0
    for r in tjek:
        b = min((a for a in ankre if a[1] is not r), key=lambda a: afstand(r, a[1]))[0]
        enig += b == r['by']
        if b != r['by']:
            print('  district:', r['navn'], r['by'], '->', b)
    print('district check, each reviewed place left out in turn:', enig, 'of', len(tjek), 'agree')
    if ukendt:
        print('district points without a label:', ', '.join(ukendt))
    print(OUT, f'{OUT.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
