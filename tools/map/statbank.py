"""Consumer prices from Statistics Denmark's open API."""

import csv
import io
import json
import urllib.request

API = 'https://api.statbank.dk/v1'
TABLE = 'PRIS01'
HEADERS = {'User-Agent': 'bollekort-build/1.0'}


def ask(request: urllib.request.Request) -> str:
    try:
        return urllib.request.urlopen(request, timeout=30).read().decode('utf-8-sig')
    except Exception:
        return urllib.request.urlopen(request, timeout=30).read().decode('utf-8-sig')


def table_info() -> dict:
    address = f'{API}/tableinfo/{TABLE}?format=JSON&lang=da'
    return json.loads(ask(urllib.request.Request(address, headers=HEADERS)))


def monthly_prices(groups: list, since: str, presentation: str) -> list:
    """One row a month for each group: the group, the unit, the month and the index, 2025 = 100."""
    body = {
        'table': TABLE,
        'format': 'BULK',
        'lang': 'da',
        'valuePresentation': presentation,
        'variables': [
            {'code': 'VAREGR', 'values': groups},
            {'code': 'ENHED', 'values': ['100']},
            {'code': 'Tid', 'values': [f'>={since}']},
        ],
    }
    request = urllib.request.Request(
        f'{API}/data',
        data=json.dumps(body).encode(),
        headers={**HEADERS, 'Content-Type': 'application/json'},
    )
    return list(csv.reader(io.StringIO(ask(request)), delimiter=';'))[1:]
