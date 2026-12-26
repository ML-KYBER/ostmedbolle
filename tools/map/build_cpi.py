import datetime
import json
import pathlib
import sys

from statbank import monthly_prices, table_info

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
OUT = ROOT / 'site' / 'boersen' / 'cpi.js'
SERIES = {'total': 'Forbrugerprisindeks i alt', 'broed': 'Brød og bagværk'}


def find_codes() -> dict:
    groups = next(v for v in table_info()['variables'] if v['id'] == 'VAREGR')['values']
    return {
        key: next(g['id'] for g in groups if g['text'].endswith(text))
        for key, text in SERIES.items()
    }


def fetch(codes: dict) -> dict:
    key_of = {code: key for key, code in codes.items()}
    series = {key: [] for key in codes}
    for group, _, month, value in monthly_prices(list(codes.values()), '2021M01', 'Code'):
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
