import csv
import datetime
import io
import json
import pathlib
import re
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
OUT = ROOT / 'site' / 'indeks' / 'data.js'
URL = 'https://api.statbank.dk/v1/data'
TABLE = 'PRIS01'
BASE = '2025 = 100'
SOURCE = 'Kilde: Danmarks Statistik'
SERIES = {
    'alt': ('000000', 'Alle priser'),
    'brod': ('01113', 'Brød og bagværk'),
    'ost': ('01145', 'Ost'),
    'smor': ('01152', 'Smør'),
    'kaffe': ('01220', 'Kaffe'),
    'cafe': ('11111', 'Caféer og restauranter'),
}


def fetch() -> list:
    body = {
        'table': TABLE,
        'format': 'BULK',
        'lang': 'da',
        'valuePresentation': 'CodeAndValue',
        'variables': [
            {'code': 'VAREGR', 'values': [v[0] for v in SERIES.values()]},
            {'code': 'ENHED', 'values': ['100']},
            {'code': 'Tid', 'values': ['>=2022M01']},
        ],
    }
    r = urllib.request.Request(
        URL,
        data=json.dumps(body).encode(),
        headers={'User-Agent': 'bollekort-build/1.0', 'Content-Type': 'application/json'},
    )
    text = urllib.request.urlopen(r, timeout=60).read().decode('utf-8-sig')
    return list(csv.reader(io.StringIO(text), delimiter=';'))[1:]


def build(rows: list) -> dict:
    key_of = {v[0]: k for k, v in SERIES.items()}
    out = {
        k: {'navn': None, 'kort': v[1], 'kode': v[0], 'ecoicop': None, 'data': {}}
        for k, v in SERIES.items()
    }
    for group, _, period, value in rows:
        m = re.match(r'(\S+) (\S+) (.+)$', group)
        k = key_of[m.group(1)]
        out[k]['navn'] = m.group(3)
        if m.group(2) != m.group(1):
            out[k]['ecoicop'] = m.group(2)
        t = period.split()[0]
        if value not in ('..', ''):
            out[k]['data'][f'{t[:4]}-{t[5:]}'] = float(value.replace(',', '.'))
    for v in out.values():
        v['data'] = dict(sorted(v['data'].items()))
    return out


def compact(value: object) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'))


def main() -> None:
    series = build(fetch())
    months = sorted(series['alt']['data'])
    for k, v in series.items():
        assert sorted(v['data']) == months, k
    per_year = {}
    for m in months:
        per_year[m[:4]] = per_year.get(m[:4], 0) + 1
    exports = {
        'priser': series,
        'hentet': datetime.date.today().isoformat(),
        'senesteMaaned': months[-1],
        'foersteMaaned': months[0],
        'maanederPrAar': per_year,
        'basis': BASE,
        'tabel': TABLE,
        'kilde': SOURCE,
    }
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(
        ''.join(f'export const {k} = {compact(v)};\n' for k, v in exports.items()), encoding='utf-8'
    )
    print(months[-1], per_year, {k: v['navn'] for k, v in series.items()})


if __name__ == '__main__':
    main()
