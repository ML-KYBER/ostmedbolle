import csv, datetime, io, json, pathlib, re, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
OUT = ROOT / 'site' / 'indeks' / 'data.js'
URL = 'https://api.statbank.dk/v1/data'
TABEL = 'PRIS01'
BASIS = '2025 = 100'
BASIS_KILDE = 'https://www.dst.dk/da/Statistik/dokumentation/statistikdokumentation/forbrugerprisindeks/indhold'
KILDE = 'Kilde: Danmarks Statistik'
SERIER = {
    'alt': ('000000', 'Alle priser'),
    'brod': ('01113', 'Brød og bagværk'),
    'ost': ('01145', 'Ost'),
    'smor': ('01152', 'Smør'),
    'kaffe': ('01220', 'Kaffe'),
    'cafe': ('11111', 'Caféer og restauranter'),
}


def fetch():
    body = {
        'table': TABEL,
        'format': 'BULK',
        'lang': 'da',
        'valuePresentation': 'CodeAndValue',
        'variables': [
            {'code': 'VAREGR', 'values': [v[0] for v in SERIER.values()]},
            {'code': 'ENHED', 'values': ['100']},
            {'code': 'Tid', 'values': ['>=2022M01']},
        ],
    }
    r = urllib.request.Request(URL, data=json.dumps(body).encode(), headers={'User-Agent': 'bollekort-build/1.0', 'Content-Type': 'application/json'})
    text = urllib.request.urlopen(r, timeout=60).read().decode('utf-8-sig')
    return list(csv.reader(io.StringIO(text), delimiter=';'))[1:]


def build(rows):
    kode = {v[0]: k for k, v in SERIER.items()}
    ud = {k: {'navn': None, 'kort': v[1], 'kode': v[0], 'ecoicop': None, 'data': {}} for k, v in SERIER.items()}
    for vg, _, tid, val in rows:
        m = re.match(r'(\S+) (\S+) (.+)$', vg)
        k = kode[m.group(1)]
        ud[k]['navn'] = m.group(3)
        if m.group(2) != m.group(1):
            ud[k]['ecoicop'] = m.group(2)
        t = tid.split()[0]
        if val not in ('..', ''):
            ud[k]['data'][f'{t[:4]}-{t[5:]}'] = float(val.replace(',', '.'))
    for v in ud.values():
        v['data'] = dict(sorted(v['data'].items()))
    return ud


def main():
    serier = build(fetch())
    maaneder = sorted(serier['alt']['data'])
    for k, v in serier.items():
        assert sorted(v['data']) == maaneder, k
    pr_aar = {}
    for m in maaneder:
        pr_aar[m[:4]] = pr_aar.get(m[:4], 0) + 1
    js = lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':'))
    felter = {
        'priser': serier,
        'hentet': datetime.date.today().isoformat(),
        'senesteMaaned': maaneder[-1],
        'foersteMaaned': maaneder[0],
        'maanederPrAar': pr_aar,
        'basis': BASIS,
        'basisKilde': BASIS_KILDE,
        'tabel': TABEL,
        'kilde': KILDE,
    }
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(''.join(f'export const {k} = {js(v)};\n' for k, v in felter.items()), encoding='utf-8')
    print(maaneder[-1], pr_aar, {k: v['navn'] for k, v in serier.items()})


main()
