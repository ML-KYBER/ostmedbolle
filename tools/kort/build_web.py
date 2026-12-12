import json
import pathlib
import re
import unicodedata

from build_stations import afstand, fetch

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
COORDS = ROOT / 'tools' / 'kort' / 'steder.json'
OUT = ROOT / 'tools' / 'kort' / 'web.json'
NEAR = 80
SOCIAL = re.compile(r'(instagram|facebook|fb|tiktok|twitter|x|linktr)\.(com|ee|me)', re.I)
SKIP = {'Sct Peders|Indre by', 'Københavns Bageri|Vesterbro'}
GENERIC = {'coffee', 'kaffe', 'cafe', 'bakery', 'bageri', 'bager', 'bar', 'the', 'and', 'og', 'co', 'eatery', 'kaffebar', 'roasters', 'koebenhavn', 'copenhagen', 'cph'}


def ord(s):
    s = unicodedata.normalize('NFD', s.casefold()).replace('ø', 'oe').replace('æ', 'ae')
    s = ''.join(c for c in s if not unicodedata.combining(c))
    return {w for w in re.findall(r'[a-z0-9]+', s) if len(w) > 2 and w not in GENERIC}


def url(tags, *keys):
    for k in keys:
        v = (tags.get(k) or '').split(';')[0].strip()
        if not v or SOCIAL.search(v):
            continue
        if not v.startswith('http'):
            v = 'https://' + v
        return v
    return None


def main():
    steder = json.load(open(COORDS, encoding='utf-8'))
    sel = ''.join(f'nwr(around:{NEAR},{c["lat"]},{c["lon"]})["name"]["website"];nwr(around:{NEAR},{c["lat"]},{c["lon"]})["name"]["contact:website"];' for c in steder.values())
    els = fetch(f'[out:json][timeout:180];({sel});out center tags;')['elements']
    out, found = {}, 0
    for key, c in steder.items():
        navn = key.split('|')[0]
        mine = ord(navn)
        egen = c['kilde'].split(' ')[1] if c['kilde'].startswith('osm ') else None
        best = None
        for e in els:
            t = e.get('tags', {})
            pt = {'lat': e.get('lat', e.get('center', {}).get('lat')), 'lon': e.get('lon', e.get('center', {}).get('lon'))}
            if pt['lat'] is None:
                continue
            d = afstand(c, pt)
            ref = f"{e['type']}/{e['id']}"
            if d > NEAR or not (ref == egen or mine & ord(t['name'])):
                continue
            web = url(t, 'website', 'contact:website')
            if not web:
                continue
            score = (ref != egen, d)
            if best is None or score < best[0]:
                best = (score, {'web': web, 'menu': url(t, 'website:menu', 'contact:menu'), 'osm': ref, 'osm_navn': t['name'], 'afstand': round(d)})
        if best and key not in SKIP:
            out[key] = best[1]
            found += 1
            print(f'{key:45} {best[1]["osm_navn"][:28]:28} {best[1]["afstand"]:3} m  {best[1]["web"]}' + (f'  menu {best[1]["menu"]}' if best[1]['menu'] else ''))
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1, sort_keys=True) + '\n', encoding='utf-8')
    print(found, 'of', len(steder), 'places with a website ->', OUT)


if __name__ == '__main__':
    main()
