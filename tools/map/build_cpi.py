import csv
import datetime
import io
import json
import pathlib
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
OUT = ROOT / 'site' / 'boersen' / 'cpi.js'
API = 'https://api.statbank.dk/v1'
HEADERS = {'User-Agent': 'bollekort-build/1.0'}
SERIES = {'total': 'Forbrugerprisindeks i alt', 'broed': 'Brød og bagværk'}


def call(request: urllib.request.Request) -> str:
    try:
        return urllib.request.urlopen(request, timeout=20).read().decode('utf-8-sig')
    except Exception:
        return urllib.request.urlopen(request, timeout=20).read().decode('utf-8-sig')


def find_codes() -> dict:
    info = json.loads(
        call(urllib.request.Request(f'{API}/tableinfo/PRIS01?format=JSON&lang=da', headers=HEADERS))
    )
    groups = next(v for v in info['variables'] if v['id'] == 'VAREGR')['values']
    return {
        key: next(g['id'] for g in groups if g['text'].endswith(text))
        for key, text in SERIES.items()
    }


def fetch(codes: dict) -> dict:
    body = {
        'table': 'PRIS01',
        'format': 'BULK',
        'lang': 'da',
        'valuePresentation': 'Code',
        'variables': [
            {'code': 'VAREGR', 'values': list(codes.values())},
            {'code': 'ENHED', 'values': ['100']},
            {'code': 'Tid', 'values': ['>=2021M01']},
        ],
    }
    request = urllib.request.Request(
        f'{API}/data',
        data=json.dumps(body).encode(),
        headers={**HEADERS, 'Content-Type': 'application/json'},
    )
    rows = list(csv.reader(io.StringIO(call(request)), delimiter=';'))[1:]
    key_of = {code: key for key, code in codes.items()}
    series = {key: [] for key in codes}
    for group, _, month, value in rows:
        if value not in ('..', ''):
            series[key_of[group]].append([month, float(value.replace(',', '.'))])
    return {key: sorted(values) for key, values in series.items()}


def main() -> None:
    try:
        series, fetched = fetch(find_codes()), datetime.date.today().isoformat()
    except Exception as error:
        print('fetch failed:', error)
        if OUT.exists():
            sys.exit(1)
        series, fetched = {'total': [], 'broed': []}, None
    data = {'kilde': 'Danmarks Statistik, PRIS01 (2025 = 100)', 'hentet': fetched, 'serier': series}
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(
        'export const cpi = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n',
        encoding='utf-8',
    )
    print({key: (len(values), values[-1][0] if values else None) for key, values in series.items()})


if __name__ == '__main__':
    main()
