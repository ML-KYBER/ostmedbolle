import collections
import datetime
import gzip
import json
import pathlib
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET

from build_hours import parse as timer
from build_kandidater import BYDEL, punkt, ren
from build_places import NEAR, slug, stations
from build_stations import afstand
from build_web import url

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
KORT = ROOT / 'tools' / 'kort'
OSM = KORT / 'kandidater_osm.json'
VALG = KORT / 'flere_valg.json'
LISTE = KORT / 'flere.json'
REGISTER = ROOT / '.tmp' / 'Smileydata.xml'
REGISTER_URL = 'https://www.foedevarestyrelsen.dk/Media/638210239823191854/Smileydata.xml'
ADRESSER = ROOT / '.tmp' / 'Copenhagen.osm.gz'
SITE = ROOT / 'site' / 'kort'
OUT = SITE / 'flere.js'
API = ROOT / 'site' / 'api' / 'flere.json'
STUDIO = ROOT / 'studio' / 'app' / 'flere.json'
KONTROL_SIDEN = '2025-01-01'
SAMME_STED = 45
KAEDER = re.compile(r"lagkagehuset|emmery'?s|ole\s*&\s*steen", re.I)
SUPERMARKED = re.compile(r'f[øo]tex|bilka|kvickly|spar |netto|meny|superbrugsen|irma|lidl|rema|365', re.I)
FAELLESORD = {'bageri', 'bageriet', 'bakery', 'bager', 'bageren', 'konditori', 'cafe', 'kaffe', 'coffee', 'og', 'and', 'the', 'aps', 'as', 'brod', 'broed', 'conditori', 'cake', 'cakes', 'sweet'}


def js_liste(fil):
    tekst = fil.read_text(encoding='utf-8')
    return json.JSONDecoder().raw_decode(tekst[tekst.index('['):])[0]


def ord_(navn):
    return {w for w in re.findall(r'[a-z0-9]{2,}', ren(navn)) if w not in FAELLESORD}


def samme_navn(a, b):
    return {w.rstrip('s') for w in ord_(a)} & {w.rstrip('s') for w in ord_(b)}


def gade(tekst):
    m = re.match(r"\s*([a-z0-9 .'\-]*?[a-z.])\s*(\d+)\s*([a-z])?\b", ren(tekst))
    return (re.sub(r'[^a-z]', '', m[1]), int(m[2]), m[3] or '') if m else None


def register():
    if '--hent' in sys.argv or not REGISTER.exists():
        urllib.request.urlretrieve(REGISTER_URL, REGISTER)
    firmaer = collections.defaultdict(list)
    for _, e in ET.iterparse(REGISTER, events=('end',)):
        if e.tag != 'Row':
            continue
        r = {c.tag: (c.text or '').strip() for c in e}
        e.clear()
        if r.get('CVR_nummer') and r.get('Virksomhedstype') == 'Detail' and '1000' <= r.get('Postnummer', '') <= '2990':
            dato = r.get('Seneste_kontrol_dato')
            firmaer[r['CVR_nummer']].append({
                'enhed': r.get('P_nummer'),
                'adresse': r.get('Adresse', ''),
                'post': r.get('Postnummer', ''),
                'bager': r.get('Smileybranche', '').startswith('Bagere'),
                'branche': r.get('FVST_branche', '').split(' - ')[-1],
                'kontrol': datetime.datetime.strptime(dato, '%m/%d/%Y').date().isoformat() if dato else '',
            })
    return firmaer


def adresser():
    node = re.compile(r'lat="([\d.]+)" lon="([\d.]+)"')
    tag = re.compile(r'<tag k="addr:(street|housenumber|postcode)" v="([^"]*)"')
    paa_gade, punkter, nu = collections.defaultdict(list), [], None
    with gzip.open(ADRESSER, 'rt', encoding='utf-8', errors='replace') as f:
        for linje in f:
            if '<node' in linje:
                m = node.search(linje)
                nu = {'lat': float(m[1]), 'lon': float(m[2])} if m and not linje.rstrip().endswith('/>') else None
            elif nu is not None and '<tag' in linje:
                m = tag.search(linje)
                if m:
                    nu[m[1]] = m[2]
            elif '</node>' in linje:
                if nu and 'street' in nu and 'housenumber' in nu:
                    g = gade(f"{nu['street']} {nu['housenumber']}")
                    if g:
                        paa_gade[g[:2]].append({**nu, 'bogstav': g[2]})
                        punkter.append(nu)
                nu = None
            elif '<way' in linje:
                break
    return paa_gade


def find(adresse, post, paa_gade):
    g = gade(adresse)
    if not g:
        return None
    her = paa_gade.get(g[:2], [])
    her = [p for p in her if p.get('postcode') == post] or her
    return next((p for p in her if p['bogstav'] == g[2]), her[0] if her else None)


def main():
    raw = json.loads(OSM.read_text(encoding='utf-8'))
    valg = json.loads(VALG.read_text(encoding='utf-8'))
    foer = {p['osm']: p for p in json.loads(LISTE.read_text(encoding='utf-8'))['med']} if LISTE.exists() else {}
    steder, kandidater = js_liste(SITE / 'steder.js'), js_liste(SITE / 'kandidater.js')
    firmaer, paa_gade, stop = register(), adresser(), stations()
    bydele = set(BYDEL.values())
    ankre = [(BYDEL.get(e['tags']['name'], e['tags']['name']), punkt(e)) for e in raw['kbh'] if 'place' in e['tags']]
    ankre += [(s['by'], s) for s in steder if s['by'] in bydele]
    taget = {s['slug'] for s in steder} | {k[0] for k in kandidater} | {p['slug'] for p in foer.values()}
    med, venter, tael = [], [], collections.Counter()

    for omraade, els in raw.items():
        for e in els:
            t, osm = e['tags'], f"{e['type']}/{e['id']}"
            if t.get('shop') not in ('bakery', 'pastry') or 'place' in t:
                continue
            tael['bakeries on OpenStreetMap'] += 1
            her = punkt(e)
            if any(afstand(her, s) < 20 or afstand(her, s) < 90 and ord_(s['navn']) & ord_(t['name']) for s in steder):
                tael['rated by BMO'] += 1
                continue
            if SUPERMARKED.search(f"{t['name']} {t.get('brand', '')}"):
                tael['supermarket counters'] += 1
                continue
            if KAEDER.search(f"{t['name']} {t.get('brand', '')}"):
                tael['Lagkagehuset and Emmerys'] += 1
                continue
            firma = [r for nr in re.split(r'[;, ]+', t.get('ref:DK:cvr', '')) for r in firmaer.get(nr, [])]
            if not any(r['bager'] for r in firma):
                tael['no baker in the register'] += 1
                continue
            punkter = [(afstand(her, p), r, p) for r in firma if (p := find(r['adresse'], r['post'], paa_gade))]
            enhed = [x for x in punkter if x[1]['enhed'] == t.get('ref:DK:cvr:pnummer') and x[0] < 120]
            naer = sorted((x for x in punkter if x[0] <= SAMME_STED), key=lambda x: (not x[1]['bager'], x[0]))
            fundet = (enhed or naer or [None])[0]
            navn = valg['navne'].get(osm, t['name'].strip())
            sted = {'osm': osm, 'navn': navn}
            if fundet:
                _, r, p = fundet
                nummer = re.match(r'\s*[^\d]*(\d+\s*[A-Za-z]?)\b', r['adresse'])
                sted |= {'adresse': f"{re.sub(r'(?<= )Alle$', 'Allé', p['street'])} {p['housenumber']}", 'register': r['adresse'], 'branche': r['branche'], 'kontrol': r['kontrol'], 'meter': round(fundet[0])}
            grund = (
                valg['nej'].get(osm)
                or (not fundet and 'the company is a baker, but not at this address')
                or (fundet[1]['branche'].startswith('Dagligvare') and 'a grocer at this address')
                or (fundet[1]['kontrol'] < KONTROL_SIDEN and f"last inspected {fundet[1]['kontrol'] or 'never'}")
            )
            if osm in valg['ja']:
                grund = None
            if grund:
                venter.append({**sted, 'grund': grund})
                continue
            by = 'Frederiksberg' if omraade == 'frb' else min(ankre, key=lambda a: afstand(her, a[1]))[0]
            sted |= {'by': by, 'lat': round(her['lat'], 6), 'lon': round(her['lon'], 6)}
            selv = next((k for k in kandidater if len(k) < 7 and afstand(her, {'lat': k[4], 'lon': k[5]}) < 5 and samme_navn(k[1], t['name'])), None)
            stamme = selv or next((k for k in kandidater if len(k) > 6 and ord_(k[1]) and ord_(k[1]) <= ord_(t['name'])), None)
            if stamme:
                sted['kandidat'] = stamme[0]
            egen = next((s for s in steder if ord_(s['navn']) and ord_(s['navn']) <= ord_(t['name'])), None)
            if egen:
                sted['maerke'] = egen['slug']
            if osm in foer:
                sted['slug'] = foer[osm]['slug']
            elif selv:
                sted['slug'] = selv[0]
            else:
                bud = [slug(navn), f'{slug(navn)}-{slug(by)}', f"{slug(navn)}-{slug(p['street'])}"]
                sted['slug'] = next(s for s in bud + [f"{bud[-1]}-{n}" for n in range(2, 9)] if s not in taget)
                taget.add(sted['slug'])
            meter, g = min((min(afstand(her, q) for q in g['pts']), i) for i, g in enumerate(stop))
            if meter <= NEAR:
                sted['st'] = [stop[g]['navn'], stop[g]['typer'], round(meter)]
            hjemme = url(t, 'website', 'contact:website')
            if hjemme:
                sted['web'] = re.sub(r'^http:', 'https:', hjemme)
            uge = timer(t['opening_hours']) if t.get('opening_hours') else None
            if uge:
                sted['t'] = uge
            med.append(sted)

    med.sort(key=lambda p: (ren(p['navn']), p['by']))
    slugs = [p['slug'] for p in med]
    assert len(set(slugs)) == len(slugs) and not set(slugs) & {s['slug'] for s in steder}, 'slugs must be unique'
    felter = ('navn', 'slug', 'by', 'adresse', 'lat', 'lon', 'st', 'web', 't', 'maerke', 'kandidat')
    ud = [{k: p[k] for k in felter if k in p} for p in med]
    js = json.dumps(ud, ensure_ascii=False, separators=(',', ':'))
    OUT.write_text(f'export const flere = {js};\n', encoding='utf-8')
    API.write_text(json.dumps({s: 1 for s in slugs}, separators=(',', ':')) + '\n', encoding='utf-8')
    STUDIO.write_text(json.dumps([[p['slug'], p['navn'], p['lat'], p['lon']] for p in med], ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    LISTE.write_text(json.dumps({'med': med, 'venter': sorted(venter, key=lambda p: ren(p['navn']))}, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    for navn, n in tael.items():
        print(n, navn)
    print(len(med), 'in,', len(venter), 'waiting;', sum('t' in p for p in med), 'with hours,', sum('web' in p for p in med), 'with a website,', sum('st' in p for p in med), 'near a station,', sum('kandidat' in p for p in med), 'in the vote,', sum('maerke' in p for p in med), 'of a brand BMO has rated')


if __name__ == '__main__':
    main()
