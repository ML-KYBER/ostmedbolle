import csv, datetime, io, json, math, pathlib, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
STEDER = ROOT / 'coming-soon' / 'kort' / 'steder.js'
OUT = ROOT / 'coming-soon' / 'indeks' / 'data.js'
BYDELE = ['Nørrebro', 'Østerbro', 'Indre by', 'Frederiksberg', 'Amager', 'Vesterbro', 'Nordvest']
SERIER = {'alt': ('000000', 'Alle priser'), 'brod': ('01113', 'Brød og bagværk'), 'ost': ('01145', 'Ost'), 'smor': ('01152', 'Smør'), 'kaffe': ('01220', 'Kaffe'), 'cafe': ('11111', 'Caféer og restauranter')}


def meter(a, b):
    r = math.pi / 180
    h = math.sin((b[0] - a['lat']) * r / 2) ** 2 + math.cos(a['lat'] * r) * math.cos(b[0] * r) * math.sin((b[1] - a['lon']) * r / 2) ** 2
    return 12742000 * math.asin(math.sqrt(h))


def omraade(p):
    if p['by'] in BYDELE:
        return p['by']
    if meter(p, (55.676, 12.568)) < 15000:
        return 'Resten af KBH'
    if p['by'] == 'Aarhus':
        return 'Aarhus'
    if 54.5 < p['lat'] < 57.8 and 8 < p['lon'] < 15.2:
        return 'Resten af Danmark'
    return None


def dst():
    body = {'table': 'PRIS01', 'format': 'BULK', 'lang': 'da', 'valuePresentation': 'Code', 'variables': [{'code': 'VAREGR', 'values': [v[0] for v in SERIER.values()]}, {'code': 'ENHED', 'values': ['100']}, {'code': 'Tid', 'values': ['>=2022M01']}]}
    r = urllib.request.Request('https://api.statbank.dk/v1/data', data=json.dumps(body).encode(), headers={'User-Agent': 'bollekort-build/1.0', 'Content-Type': 'application/json'})
    rows = list(csv.reader(io.StringIO(urllib.request.urlopen(r, timeout=60).read().decode('utf-8-sig')), delimiter=';'))[1:]
    kode = {v[0]: k for k, v in SERIER.items()}
    ud = {k: {'navn': v[1], 'data': {}} for k, v in SERIER.items()}
    for vg, _, tid, val in rows:
        if val not in ('..', ''):
            ud[kode[vg]]['data'][f'{tid[:4]}-{tid[5:]}'] = float(val.replace(',', '.'))
    return ud


def main():
    s = STEDER.read_text(encoding='utf-8')
    steder, _ = json.JSONDecoder().raw_decode(s[s.index('['):])
    besog = []
    for p in steder:
        omr = omraade(p)
        if not omr:
            continue
        for v in p['besog']:
            if v['pris'] is None:
                continue
            besog.append({'navn': p['navn'], 'slug': p['slug'], 'by': p['by'], 'omr': omr, 'dato': v['dato'], 'pris': v['pris'], 'bmo': v['bmo'], 'prisKit': v['prisKit']})
    besog.sort(key=lambda b: b['dato'])
    serier = dst()
    js = lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':'))
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(f'export const besog = {js(besog)};\nexport const priser = {js(serier)};\nexport const hentet = {js(datetime.date.today().isoformat())};\n', encoding='utf-8')
    print(len(besog), 'priced visits in Denmark;', {k: max(v['data']) for k, v in serier.items()})


main()
