import csv, datetime, io, json, pathlib, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'coming-soon' / 'indeks' / 'data.js'
SERIER = {'alt': ('000000', 'Alle priser'), 'brod': ('01113', 'Brød og bagværk'), 'ost': ('01145', 'Ost'), 'smor': ('01152', 'Smør'), 'kaffe': ('01220', 'Kaffe'), 'cafe': ('11111', 'Caféer og restauranter')}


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
    serier = dst()
    js = lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':'))
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(f'export const priser = {js(serier)};\nexport const hentet = {js(datetime.date.today().isoformat())};\n', encoding='utf-8')
    print({k: max(v['data']) for k, v in serier.items()})


main()
