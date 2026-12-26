import datetime
import json
import math
import pathlib
from collections.abc import Callable
from fractions import Fraction
from typing import Optional

import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
PLACES = ROOT / 'site' / 'kort' / 'steder.js'
DATA = ROOT / 'site' / 'indeks' / 'data.js'
OUT = ROOT / 'tests' / 'fixtures' / 'price-index-reference.json'
DISTRICTS = ['Nørrebro', 'Østerbro', 'Indre by', 'Frederiksberg', 'Amager', 'Vesterbro', 'Nordvest']
CENTRE = (55.676, 12.568)
Z95 = 1.959963984540054
REPLICATES = 1999
SEED = 20221
BANDS = [
    ('Under 30', 0, 30),
    ('30-34', 30, 35),
    ('35-39', 35, 40),
    ('40-49', 40, 50),
    ('50+', 50, math.inf),
]


def js_value(path: pathlib.Path, name: str) -> object:
    text = path.read_text(encoding='utf-8')
    start = text.index('export const ' + name + ' = ') + len('export const ' + name + ' = ')
    return json.JSONDecoder().raw_decode(text[start:])[0]


def distance(lat: float, lon: float) -> float:
    r = math.pi / 180
    h = (
        math.sin((CENTRE[0] - lat) * r / 2) ** 2
        + math.cos(lat * r) * math.cos(CENTRE[0] * r) * math.sin((CENTRE[1] - lon) * r / 2) ** 2
    )
    return 12742000 * math.asin(math.sqrt(h))


def area(place: dict) -> Optional[str]:
    if place['by'] in DISTRICTS:
        return place['by']
    if distance(place['lat'], place['lon']) < 15000:
        return 'Resten af KBH'
    if place['by'] == 'Aarhus':
        return 'Aarhus'
    if 54.5 < place['lat'] < 57.8 and 8 < place['lon'] < 15.2:
        return 'Resten af Danmark'
    return None


def priced_visits(places: list) -> list:
    out = []
    for place in places:
        omr = area(place)
        if not omr:
            continue
        for visit in place['besog']:
            if visit.get('pris') is None:
                continue
            out.append(
                {
                    'slug': place['slug'],
                    'navn': place['navn'],
                    'omr': omr,
                    'dato': visit['dato'],
                    'pris': visit['pris'],
                    'bmo': visit.get('bmo'),
                    'prisKit': visit.get('prisKit'),
                }
            )
    return sorted(out, key=lambda v: v['dato'])


def weibull_quantile(values: list, p: float) -> float:
    return float(np.quantile(np.array(values, float), p, method='weibull'))


def exact_interval(values: list, p: float, level: float = 0.95) -> Optional[dict]:
    s = sorted(values)
    n = len(s)
    q = Fraction(p).limit_denominator(1000)
    pmf = [math.comb(n, k) * q**k * (1 - q) ** (n - k) for k in range(n + 1)]
    cdf = [sum(pmf[: k + 1]) for k in range(n + 1)]
    tail = Fraction(1 - level).limit_denominator(10**6) / 2
    candidates = [r for r in range(1, n + 1) if cdf[r - 1] <= tail]
    uppers = [t for t in range(1, n + 1) if 1 - cdf[t - 1] <= tail]
    if not candidates or not uppers:
        return None
    r, t = max(candidates), min(uppers)
    if r >= t:
        return None
    return {
        'lower': s[r - 1],
        'upper': s[t - 1],
        'ranks': [r, t],
        'coverage': float(cdf[t - 1] - cdf[r - 1]),
    }


def mid_rank(values: list, value: int) -> float:
    return (sum(x < value for x in values) + 0.5 * sum(x == value for x in values)) / len(values)


def mulberry32(seed: int) -> Callable:
    state = seed & 0xFFFFFFFF

    def imul(a: int, b: int) -> int:
        return (a * b) & 0xFFFFFFFF

    def draw() -> float:
        nonlocal state
        state = (state + 0x6D2B79F5) & 0xFFFFFFFF
        t = imul(state ^ (state >> 15), 1 | state)
        t = ((t + imul(t ^ (t >> 7), 61 | t)) & 0xFFFFFFFF) ^ t
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296

    return draw


def periods_of(visits: list, minimum: int = 10) -> list:
    years = sorted({int(v['dato'][:4]) for v in visits})
    counts = {y: sum(int(v['dato'][:4]) == y for v in visits) for y in years}
    groups = []
    for y in years:
        if counts[y] < minimum and groups and groups[-1]['small']:
            groups[-1]['years'].append(y)
            groups[-1]['n'] += counts[y]
        else:
            groups.append({'years': [y], 'n': counts[y], 'small': counts[y] < minimum})
    return [{'years': g['years'], 'n': g['n']} for g in groups]


def series_at(series: dict, month: str) -> float:
    month = month[:7]
    if month in series:
        return series[month]
    keys = sorted(series)
    earlier = [m for m in keys if m <= month]
    return series[earlier[-1] if earlier else keys[0]]


def decimal_year(date: str) -> float:
    d = datetime.date.fromisoformat(date)
    start = datetime.date(d.year, 1, 1)
    return d.year + (d - start).days / (datetime.date(d.year + 1, 1, 1) - start).days


def design(
    visits: list,
    periods: Optional[list] = None,
    trend: bool = False,
    with_area: bool = True,
    with_score: bool = True,
    deflator: Optional[dict] = None,
    base: str = 'Nørrebro',
) -> tuple:
    rows = [v for v in visits if v['pris'] > 0 and (not with_score or v['bmo'] is not None)]
    if not trend:
        rows = [v for v in rows if any(int(v['dato'][:4]) in p['years'] for p in periods)]
    y = np.array(
        [
            math.log(v['pris'] * 100 / series_at(deflator, v['dato']) if deflator else v['pris'])
            for v in rows
        ]
    )
    columns, names = [np.ones(len(rows))], ['constant']
    if trend:
        origin = min(int(v['dato'][:4]) for v in rows)
        columns.append(np.array([decimal_year(v['dato']) - origin for v in rows]))
        names.append('trend')
    else:
        for p in periods[1:]:
            columns.append(np.array([float(int(v['dato'][:4]) in p['years']) for v in rows]))
            names.append('period:' + '-'.join(map(str, p['years'])))
    if with_area:
        for a in sorted({v['omr'] for v in rows}):
            if a != base:
                columns.append(np.array([float(v['omr'] == a) for v in rows]))
                names.append('area:' + a)
    if with_score:
        s = np.array([float(v['bmo']) for v in rows])
        columns.append(s - s.mean())
        names.append('score')
    return rows, np.column_stack(columns), y, names


def hc3(design_matrix: np.ndarray, y: np.ndarray) -> tuple:
    beta = np.linalg.lstsq(design_matrix, y, rcond=None)[0]
    e = y - design_matrix @ beta
    inverse = np.linalg.inv(design_matrix.T @ design_matrix)
    h = np.einsum('ij,jk,ik->i', design_matrix, inverse, design_matrix)
    meat = (design_matrix * ((e / (1 - h)) ** 2)[:, None]).T @ design_matrix
    cov = inverse @ meat @ inverse
    r2 = 1 - (e @ e) / ((y - y.mean()) @ (y - y.mean()))
    sigma = math.sqrt((e @ e) / (len(y) - design_matrix.shape[1]))
    return beta, np.sqrt(np.diag(cov)), r2, sigma


def pairs_bootstrap(design_matrix: np.ndarray, y: np.ndarray) -> tuple:
    n, k = design_matrix.shape
    draw = mulberry32(SEED)
    samples, rejected = [], 0
    while len(samples) < REPLICATES:
        idx = [math.floor(draw() * n) for _ in range(n)]
        resampled = design_matrix[idx]
        if np.linalg.matrix_rank(resampled) < k:
            rejected += 1
            continue
        samples.append(np.linalg.lstsq(resampled, y[idx], rcond=None)[0])
    raw = np.array(samples)
    samples = np.sort(raw, axis=0)
    lo = int((REPLICATES + 1) * 0.025)
    return samples[lo - 1], samples[REPLICATES - lo], rejected, raw


def bootstrap_p(column: np.ndarray) -> float:
    below = int(np.sum(column <= 0))
    above = int(np.sum(column >= 0))
    return min(1.0, 2 * (1 + min(below, above)) / (len(column) + 1))


def holm(p_values: list) -> list:
    order = sorted(range(len(p_values)), key=lambda i: (p_values[i], i))
    adjusted, running = [0.0] * len(p_values), 0.0
    for rank, i in enumerate(order):
        running = max(running, min(1.0, (len(p_values) - rank) * p_values[i]))
        adjusted[i] = running
    return adjusted


def model(visits: list, **options: dict) -> dict:
    rows, design_matrix, y, names = design(visits, **options)
    beta, se, r2, sigma = hc3(design_matrix, y)
    lo, hi, rejected, raw = pairs_bootstrap(design_matrix, y)
    effects = {}
    for j, name in enumerate(names[1:], start=1):
        effects[name] = {
            'ratio': math.exp(beta[j]),
            'hc3': {
                'lower': math.exp(beta[j] - Z95 * se[j]),
                'upper': math.exp(beta[j] + Z95 * se[j]),
            },
            'bootstrap': {'lower': math.exp(lo[j]), 'upper': math.exp(hi[j])},
            'p': bootstrap_p(raw[:, j]),
        }
    counts = {
        name: int(design_matrix[:, j].sum())
        for j, name in enumerate(names)
        if name.startswith(('area:', 'period:'))
    }
    return {
        'n': len(rows),
        'effects': effects,
        'counts': counts,
        'rSquared': r2,
        'sigma': sigma,
        'rejected': rejected,
    }


def wilson(k: int, n: int) -> dict:
    share = k / n
    a = 1 + Z95**2 / n
    b = -(2 * share + Z95**2 / n)
    c = share**2
    roots = sorted(np.roots([a, b, c]).real) if k not in (0, n) else None
    if k == 0:
        roots = [0.0, Z95**2 / (n + Z95**2)]
    if k == n:
        roots = [n / (n + Z95**2), 1.0]
    return {'share': share, 'lower': float(roots[0]), 'upper': float(roots[1])}


def newcombe(k1: int, n1: int, k2: int, n2: int) -> dict:
    a, b = wilson(k1, n1), wilson(k2, n2)
    d = a['share'] - b['share']
    return {
        'difference': d,
        'lower': d - math.hypot(a['share'] - a['lower'], b['upper'] - b['share']),
        'upper': d + math.hypot(a['upper'] - a['share'], b['share'] - b['lower']),
    }


def average_ranks(values: list) -> np.ndarray:
    values = np.asarray(values, float)
    order = np.argsort(values, kind='mergesort')
    ranks = np.empty(len(values))
    i = 0
    while i < len(values):
        j = i
        while j + 1 < len(values) and values[order[j + 1]] == values[order[i]]:
            j += 1
        ranks[order[i : j + 1]] = (i + j) / 2 + 1
        i = j + 1
    return ranks


def spearman(x: list, y: list) -> dict:
    rho = float(np.corrcoef(average_ranks(x), average_ranks(y))[0, 1])
    half = Z95 * math.sqrt(1.06 / (len(x) - 3))
    return {
        'n': len(x),
        'rho': rho,
        'lower': math.tanh(math.atanh(rho) - half),
        'upper': math.tanh(math.atanh(rho) + half),
    }


def year_of(visit: dict) -> int:
    return int(visit['dato'][:4])


def yearly(visits: list, priser: dict, year: int) -> dict:
    prices = [v['pris'] for v in visits if year_of(v) == year]
    kits = [k for v in visits if year_of(v) == year for k in [v.get('prisKit')] if k is not None]
    cpi = priser['alt']['data']
    return {
        'n': len(prices),
        'median': weibull_quantile(prices, 0.5),
        'min': min(prices),
        'max': max(prices),
        'realMedian': weibull_quantile(
            [v['pris'] * 100 / series_at(cpi, v['dato']) for v in visits if year_of(v) == year], 0.5
        ),
        'kit': weibull_quantile(kits, 0.5) if kits else None,
        'kitN': len(kits),
        'cpi': {
            key: float(
                np.mean([x for m, x in priser[key]['data'].items() if m.startswith(str(year))])
            )
            for key in priser
        },
    }


def median_intervals(visits: list) -> dict:
    prices = [v['pris'] for v in visits]
    years = sorted({year_of(v) for v in visits})
    areas = sorted({v['omr'] for v in visits})
    return {
        'all': exact_interval(prices, 0.5),
        **{
            str(y): exact_interval([v['pris'] for v in visits if year_of(v) == y], 0.5)
            for y in years
        },
        **{a: exact_interval([v['pris'] for v in visits if v['omr'] == a], 0.5) for a in areas},
    }


def index_models(visits: list, periods: list, cpi: dict, bread: dict) -> dict:
    return {
        'nominal': model(visits, periods=periods),
        'areaOnly': model(visits, periods=periods, with_score=False),
        'plain': model(visits, periods=periods, with_area=False, with_score=False),
        'real': model(visits, periods=periods, deflator=cpi),
        'bread': model(visits, periods=periods, deflator=bread),
        'upTo55': model([v for v in visits if v['pris'] <= 55], periods=periods),
    }


def trend_models(visits: list, cpi: dict, bread: dict) -> dict:
    return {
        'nominal': model(visits, trend=True),
        'real': model(visits, trend=True, deflator=cpi),
        'bread': model(visits, trend=True, deflator=bread),
    }


def bands(scored: list) -> list:
    out = [
        {
            'band': label,
            'k': sum(v['bmo'] >= 5 for v in scored if lo <= v['pris'] < hi),
            'n': sum(lo <= v['pris'] < hi for v in scored),
        }
        for label, lo, hi in BANDS
    ]
    for band in out:
        band.update(wilson(band['k'], band['n']))
    return out


def differences(rows: list) -> list:
    return [
        {'a': a['band'], 'b': b['band'], **newcombe(a['k'], a['n'], b['k'], b['n'])}
        for i, a in enumerate(rows)
        for b in rows[i + 1 :]
        if a['n'] and b['n']
    ]


def area_adjusted(nominal: dict) -> dict:
    p_values = {name: e['p'] for name, e in nominal['effects'].items() if name.startswith('area:')}
    return dict(zip(p_values, holm(list(p_values.values()))))


def build_fixture(places: list, priser: dict) -> dict:
    visits = priced_visits(places)
    prices = [v['pris'] for v in visits]
    years = sorted({year_of(v) for v in visits})
    periods = periods_of(visits)
    cpi, bread = priser['alt']['data'], priser['brod']['data']
    latest = sorted(bread)[-1]
    draw = mulberry32(SEED)
    scored = [v for v in visits if v['bmo'] is not None]
    fixture = {
        'source': {
            'steder': 'site/kort/steder.js',
            'data': 'site/indeks/data.js',
            'hentet': js_value(DATA, 'hentet'),
            'senesteMaaned': latest,
        },
        'visits': visits,
        'series': {key: priser[key]['data'] for key in priser},
        'yearly': {str(y): yearly(visits, priser, y) for y in years},
        'missing': sum(
            1
            for place in places
            if area(place)
            for visit in place['besog']
            if visit.get('pris') is None
        ),
        'repeated': sum(
            1
            for place in places
            if area(place) and sum(visit.get('pris') is not None for visit in place['besog']) > 1
        ),
        'mulberry32': [draw() for _ in range(5)],
        'quantiles': {str(p): weibull_quantile(prices, p) for p in (0.25, 0.5, 0.75)},
        'quantileIntervals': {str(p): exact_interval(prices, p) for p in (0.25, 0.75)},
        'medianIntervals': median_intervals(visits),
        'midRank': {str(x): mid_rank(prices, x) for x in (20, 25, 30, 35, 40, 45, 50, 95)},
        'periods': periods,
        'index': index_models(visits, periods, cpi, bread),
        'trend': trend_models(visits, cpi, bread),
        'trendBy': {key: model(visits, trend=True, deflator=priser[key]['data']) for key in priser},
        'wilson': bands(scored),
        'spearman': spearman([v['pris'] for v in scored], [v['bmo'] for v in scored]),
        'todayLevel': {
            'month': latest,
            'prices': [v['pris'] * bread[latest] / series_at(bread, v['dato']) for v in visits],
        },
        'real': [v['pris'] * 100 / series_at(cpi, v['dato']) for v in visits],
    }
    fixture['newcombe'] = differences(fixture['wilson'])
    fixture['holm'] = area_adjusted(fixture['index']['nominal'])
    return fixture


def main() -> None:
    fixture = build_fixture(js_value(PLACES, 'steder'), js_value(DATA, 'priser'))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(fixture, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print('wrote', OUT.relative_to(ROOT), len(fixture['visits']), 'visits')


if __name__ == '__main__':
    with np.errstate(divide='ignore', over='ignore', invalid='ignore'):
        main()
