import json
import math
import pathlib
import re
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
COORDS = ROOT / 'tools' / 'map' / 'places.json'
OUT = ROOT / 'tools' / 'map' / 'stations.json'
CPH = (55.55, 12.30, 55.85, 12.72)
SERVERS = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
]
KEEP = (
    'name',
    'railway',
    'station',
    'public_transport',
    'subway',
    'train',
    'light_rail',
    'tram',
    'network',
    'operator',
    'usage',
    'service',
    'tourism',
    'historic',
    'railway:preserved',
)
LETBANE = (
    '[out:json][timeout:120];rel["route"~"^(light_rail|tram)$"]["name"~"etbane"]({b})->.r;'
    'node(r.r)({b});out;'
)


def boxes() -> list:
    out = [CPH]
    for c in json.loads(COORDS.read_text(encoding='utf-8')).values():
        la, lo = c['lat'], c['lon']
        if not (CPH[0] <= la <= CPH[2] and CPH[1] <= lo <= CPH[3]):
            out.append((la - 0.03, lo - 0.05, la + 0.03, lo + 0.05))
    return out


def query() -> str:
    sel = ''
    for b in boxes():
        bb = ','.join(f'{v:.4f}' for v in b)
        sel += (
            f'nwr["railway"~"^(station|halt|tram_stop)$"]({bb});'
            f'nwr["public_transport"="station"]({bb});'
        )
    return f'[out:json][timeout:180];({sel});out center tags;'


def fetch(q: str) -> dict:
    wait = 20
    for _ in range(8):
        for url in SERVERS:
            try:
                req = urllib.request.Request(
                    url,
                    data=urllib.parse.urlencode({'data': q}).encode(),
                    headers={'User-Agent': 'bollekort-build/1.0'},
                )
                return json.load(urllib.request.urlopen(req, timeout=240))
            except (OSError, ValueError) as e:
                print(url, e, flush=True)
        time.sleep(wait)
        wait = min(wait * 2, 300)
    raise SystemExit('Overpass did not answer')


def bare_name(s: str) -> str:
    return re.sub(r'\s+(st\.?|station)$', '', s.strip(), flags=re.I).casefold()


def distance(a: dict, b: dict) -> float:
    la = math.radians((a['lat'] + b['lat']) / 2)
    return math.hypot((a['lat'] - b['lat']) * 111320, (a['lon'] - b['lon']) * 111320 * math.cos(la))


def stops(elements: list) -> list:
    out = []
    for e in elements:
        t = e.get('tags', {})
        la = e.get('lat', e.get('center', {}).get('lat'))
        lo = e.get('lon', e.get('center', {}).get('lon'))
        if la is None or not t.get('name'):
            continue
        out.append(
            {
                'osm': f'{e["type"]}/{e["id"]}',
                'lat': round(la, 6),
                'lon': round(lo, 6),
                **{k: t[k] for k in KEEP if k in t},
            }
        )
    return out


def mark_light_rail(found: list, members: list) -> None:
    light = [
        s
        for s in found
        if s.get('station') in ('light_rail', 'tram')
        or s.get('light_rail') == 'yes'
        or s.get('tram') == 'yes'
    ]
    for m in members:
        if not m.get('tags', {}).get('name'):
            continue
        name = bare_name(m['tags']['name'])
        hit = min(
            (s for s in light if bare_name(s['name']) == name),
            key=lambda s: distance(s, m),
            default=None,
        )
        if hit and distance(hit, m) < 400:
            hit['letbane'] = 'yes'


def main() -> None:
    out = stops(fetch(query())['elements'])
    mark_light_rail(out, fetch(LETBANE.format(b=','.join(f'{v:.4f}' for v in CPH)))['elements'])
    out.sort(key=lambda s: s['osm'])
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(len(out), 'stations and stops')


if __name__ == '__main__':
    main()
