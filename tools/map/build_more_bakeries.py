import collections
import datetime
import gzip
import json
import pathlib
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from typing import Optional

from build_candidates import DISTRICTS, plain, point
from build_hours import parse as week_of
from build_places import NEAR, slug, stations
from build_stations import distance
from build_web import url

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
MAP = ROOT / 'tools' / 'map'
OSM = MAP / 'candidates-osm.json'
CHOICES = MAP / 'more-bakeries-choices.json'
LIST = MAP / 'more-bakeries.json'
REGISTER = ROOT / '.tmp' / 'Smileydata.xml'
REGISTER_URL = 'https://www.foedevarestyrelsen.dk/Media/638210239823191854/Smileydata.xml'
ADDRESSES = ROOT / '.tmp' / 'Copenhagen.osm.gz'
SITE = ROOT / 'site' / 'kort'
OUT = SITE / 'flere.js'
API = ROOT / 'site' / 'api' / 'flere.json'
STUDIO = ROOT / 'studio' / 'app' / 'flere.json'
INSPECTED_SINCE = '2025-01-01'
SAME_PLACE = 45
CHAINS = re.compile(r"lagkagehuset|emmery'?s|ole\s*&\s*steen", re.I)
SUPERMARKETS = re.compile(
    r'f[øo]tex|bilka|kvickly|spar |netto|meny|superbrugsen|irma|lidl|rema|365', re.I
)
SHARED_WORDS = {
    'bageri',
    'bageriet',
    'bakery',
    'bager',
    'bageren',
    'konditori',
    'cafe',
    'kaffe',
    'coffee',
    'og',
    'and',
    'the',
    'aps',
    'as',
    'brod',
    'broed',
    'conditori',
    'cake',
    'cakes',
    'sweet',
}


def js_list(path: pathlib.Path) -> list:
    text = path.read_text(encoding='utf-8')
    return json.JSONDecoder().raw_decode(text[text.index('[') :])[0]


def own_words(name: str) -> set:
    return {w for w in re.findall(r'[a-z0-9]{2,}', plain(name)) if w not in SHARED_WORDS}


def same_name(a: str, b: str) -> set:
    return {w.rstrip('s') for w in own_words(a)} & {w.rstrip('s') for w in own_words(b)}


def street(text: str) -> tuple:
    m = re.match(r"\s*([a-z0-9 .'\-]*?[a-z.])\s*(\d+)\s*([a-z])?\b", plain(text))
    return (re.sub(r'[^a-z]', '', m[1]), int(m[2]), m[3] or '') if m else None


def register() -> dict:
    if '--fetch' in sys.argv or not REGISTER.exists():
        urllib.request.urlretrieve(REGISTER_URL, REGISTER)
    companies = collections.defaultdict(list)
    for _, e in ET.iterparse(REGISTER, events=('end',)):
        if e.tag != 'Row':
            continue
        r = {c.tag: (c.text or '').strip() for c in e}
        e.clear()
        if (
            r.get('CVR_nummer')
            and r.get('Virksomhedstype') == 'Detail'
            and '1000' <= r.get('Postnummer', '') <= '2990'
        ):
            date = r.get('Seneste_kontrol_dato')
            companies[r['CVR_nummer']].append(
                {
                    'enhed': r.get('P_nummer'),
                    'adresse': r.get('Adresse', ''),
                    'post': r.get('Postnummer', ''),
                    'bager': r.get('Smileybranche', '').startswith('Bagere'),
                    'branche': r.get('FVST_branche', '').split(' - ')[-1],
                    'kontrol': datetime.datetime.strptime(date, '%m/%d/%Y').date().isoformat()
                    if date
                    else '',
                }
            )
    return companies


def addresses() -> dict:
    node = re.compile(r'lat="([\d.]+)" lon="([\d.]+)"')
    tag = re.compile(r'<tag k="addr:(street|housenumber|postcode)" v="([^"]*)"')
    by_street, now = collections.defaultdict(list), None
    with gzip.open(ADDRESSES, 'rt', encoding='utf-8', errors='replace') as f:
        for line in f:
            if '<node' in line:
                m = node.search(line)
                now = (
                    {'lat': float(m[1]), 'lon': float(m[2])}
                    if m and not line.rstrip().endswith('/>')
                    else None
                )
            elif now is not None and '<tag' in line:
                m = tag.search(line)
                if m:
                    now[m[1]] = m[2]
            elif '</node>' in line:
                if now and 'street' in now and 'housenumber' in now:
                    g = street(f'{now["street"]} {now["housenumber"]}')
                    if g:
                        by_street[g[:2]].append({**now, 'bogstav': g[2]})
                now = None
            elif '<way' in line:
                break
    return by_street


def locate(address: str, postcode: str, by_street: dict) -> dict:
    g = street(address)
    if not g:
        return None
    here = by_street.get(g[:2], [])
    here = [p for p in here if p.get('postcode') == postcode] or here
    return next((p for p in here if p['bogstav'] == g[2]), here[0] if here else None)


def skipped(e: dict, rated: list) -> Optional[str]:
    t = e['tags']
    here = point(e)
    if any(
        distance(here, s) < 20
        or distance(here, s) < 90
        and own_words(s['navn']) & own_words(t['name'])
        for s in rated
    ):
        return 'rated by BMO'
    if SUPERMARKETS.search(f'{t["name"]} {t.get("brand", "")}'):
        return 'supermarket counters'
    if CHAINS.search(f'{t["name"]} {t.get("brand", "")}'):
        return 'Lagkagehuset and Emmerys'
    return None


def register_unit(t: dict, here: dict, company: list, by_street: dict) -> Optional[tuple]:
    points = [
        (distance(here, p), r, p)
        for r in company
        if (p := locate(r['adresse'], r['post'], by_street))
    ]
    unit = [x for x in points if x[1]['enhed'] == t.get('ref:DK:cvr:pnummer') and x[0] < 120]
    near = sorted(
        (x for x in points if x[0] <= SAME_PLACE), key=lambda x: (not x[1]['bager'], x[0])
    )
    return (unit or near or [None])[0]


def described(osm: str, name: str, found: Optional[tuple]) -> dict:
    place = {'osm': osm, 'navn': name}
    if found:
        _, r, p = found
        place |= {
            'adresse': f'{re.sub(r"(?<= )Alle$", "Allé", p["street"])} {p["housenumber"]}',
            'register': r['adresse'],
            'branche': r['branche'],
            'kontrol': r['kontrol'],
            'meter': round(found[0]),
        }
    return place


def doubt(osm: str, found: Optional[tuple], choices: dict) -> object:
    if osm in choices['ja']:
        return None
    return (
        choices['nej'].get(osm)
        or (not found and 'the company is a baker, but not at this address')
        or (found[1]['branche'].startswith('Dagligvare') and 'a grocer at this address')
        or (
            found[1]['kontrol'] < INSPECTED_SINCE
            and f'last inspected {found[1]["kontrol"] or "never"}'
        )
    )


def nearest_station(here: dict, stops: list) -> Optional[list]:
    meters, i = min((min(distance(here, q) for q in g['pts']), i) for i, g in enumerate(stops))
    return [stops[i]['navn'], stops[i]['typer'], round(meters)] if meters <= NEAR else None


def vote_entries(t: dict, here: dict, candidates: list) -> tuple:
    own = next(
        (
            k
            for k in candidates
            if len(k) < 7
            and distance(here, {'lat': k[4], 'lon': k[5]}) < 5
            and same_name(k[1], t['name'])
        ),
        None,
    )
    stem = own or next(
        (
            k
            for k in candidates
            if len(k) > 6 and own_words(k[1]) and own_words(k[1]) <= own_words(t['name'])
        ),
        None,
    )
    return own, stem


def free_slug(place: dict, street_name: str, taken: set) -> str:
    name = slug(place['navn'])
    tries = [name, f'{name}-{slug(place["by"])}', f'{name}-{slug(street_name)}']
    free = next(s for s in tries + [f'{tries[-1]}-{n}' for n in range(2, 9)] if s not in taken)
    taken.add(free)
    return free


def extras(t: dict) -> dict:
    out = {}
    home = url(t, 'website', 'contact:website')
    if home:
        out['web'] = re.sub(r'^http:', 'https:', home)
    week = week_of(t['opening_hours']) if t.get('opening_hours') else None
    if week:
        out['t'] = week
    return out


class Sorter:
    def __init__(self) -> None:
        self.choices = json.loads(CHOICES.read_text(encoding='utf-8'))
        self.before = (
            {p['osm']: p for p in json.loads(LIST.read_text(encoding='utf-8'))['med']}
            if LIST.exists()
            else {}
        )
        self.rated, self.candidates = js_list(SITE / 'steder.js'), js_list(SITE / 'kandidater.js')
        self.companies, self.by_street, self.stops = register(), addresses(), stations()
        self.raw = json.loads(OSM.read_text(encoding='utf-8'))
        self.anchors = [
            (DISTRICTS.get(e['tags']['name'], e['tags']['name']), point(e))
            for e in self.raw['kbh']
            if 'place' in e['tags']
        ]
        self.anchors += [(s['by'], s) for s in self.rated if s['by'] in set(DISTRICTS.values())]
        self.taken = (
            {s['slug'] for s in self.rated}
            | {k[0] for k in self.candidates}
            | {p['slug'] for p in self.before.values()}
        )
        self.listed, self.waiting, self.tally = [], [], collections.Counter()

    def run(self) -> None:
        for area, elements in self.raw.items():
            for e in elements:
                if e['tags'].get('shop') in ('bakery', 'pastry') and 'place' not in e['tags']:
                    self.sort_out(area, e)

    def sort_out(self, area: str, e: dict) -> None:
        t, osm = e['tags'], f'{e["type"]}/{e["id"]}'
        self.tally['bakeries on OpenStreetMap'] += 1
        reason = skipped(e, self.rated)
        if reason:
            self.tally[reason] += 1
            return
        company = [
            r
            for nr in re.split(r'[;, ]+', t.get('ref:DK:cvr', ''))
            for r in self.companies.get(nr, [])
        ]
        if not any(r['bager'] for r in company):
            self.tally['no baker in the register'] += 1
            return
        here = point(e)
        found = register_unit(t, here, company, self.by_street)
        place = described(osm, self.choices['navne'].get(osm, t['name'].strip()), found)
        why = doubt(osm, found, self.choices)
        if why:
            self.waiting.append({**place, 'grund': why})
            return
        district = (
            'Frederiksberg'
            if area == 'frb'
            else min(self.anchors, key=lambda a: distance(here, a[1]))[0]
        )
        place |= {'by': district, 'lat': round(here['lat'], 6), 'lon': round(here['lon'], 6)}
        self.link(place, here, t, found)
        self.listed.append(place)

    def link(self, place: dict, here: dict, t: dict, found: tuple) -> None:
        osm = place['osm']
        own, stem = vote_entries(t, here, self.candidates)
        if stem:
            place['kandidat'] = stem[0]
        brand = next(
            (
                s
                for s in self.rated
                if own_words(s['navn']) and own_words(s['navn']) <= own_words(t['name'])
            ),
            None,
        )
        if brand:
            place['maerke'] = brand['slug']
        if osm in self.before:
            place['slug'] = self.before[osm]['slug']
        elif own:
            place['slug'] = own[0]
        elif found:
            place['slug'] = free_slug(place, found[2]['street'], self.taken)
        else:
            raise SystemExit(
                f"{place['navn']} ({osm}) is a 'ja' in {CHOICES.name}, but the register has no "
                'address for it. Move it to "nej", or correct the address on OpenStreetMap.'
            )
        station = nearest_station(here, self.stops)
        if station:
            place['st'] = station
        place |= extras(t)


def compact(value: object) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'))


def write(listed: list, waiting: list) -> None:
    slugs = [p['slug'] for p in listed]
    fields = ('navn', 'slug', 'by', 'adresse', 'lat', 'lon', 'st', 'web', 't', 'maerke', 'kandidat')
    shown = [{k: p[k] for k in fields if k in p} for p in listed]
    OUT.write_text(f'export const flere = {compact(shown)};\n', encoding='utf-8')
    API.write_text(compact(dict.fromkeys(slugs, 1)) + '\n', encoding='utf-8')
    STUDIO.write_text(
        compact([[p['slug'], p['navn'], p['lat'], p['lon']] for p in listed]) + '\n',
        encoding='utf-8',
    )
    LIST.write_text(
        json.dumps(
            {'med': listed, 'venter': sorted(waiting, key=lambda p: plain(p['navn']))},
            ensure_ascii=False,
            indent=1,
        )
        + '\n',
        encoding='utf-8',
    )


def main() -> None:
    sorter = Sorter()
    sorter.run()
    listed, waiting = sorter.listed, sorter.waiting
    listed.sort(key=lambda p: (plain(p['navn']), p['by']))
    slugs = [p['slug'] for p in listed]
    assert len(set(slugs)) == len(slugs) and not set(slugs) & {s['slug'] for s in sorter.rated}, (
        'slugs must be unique'
    )
    write(listed, waiting)
    for name, n in sorter.tally.items():
        print(n, name)
    print(
        len(listed),
        'in,',
        len(waiting),
        'waiting;',
        sum('t' in p for p in listed),
        'with hours,',
        sum('web' in p for p in listed),
        'with a website,',
        sum('st' in p for p in listed),
        'near a station,',
        sum('kandidat' in p for p in listed),
        'in the vote,',
        sum('maerke' in p for p in listed),
        'of a brand BMO has rated',
    )


if __name__ == '__main__':
    main()
