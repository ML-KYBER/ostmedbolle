import datetime
import hashlib
import hmac
import json
import pathlib
import sqlite3
import sys
import threading
import time
import urllib.error
import urllib.request
from typing import Optional
from zoneinfo import ZoneInfo

B = 'http://127.0.0.1:8791/api/bedom.php'
ORIGIN = 'http://127.0.0.1:8791'
DATA = pathlib.Path(sys.argv[2])
STEDER = [
    k
    for k, v in json.loads(
        (pathlib.Path(__file__).parents[2] / 'site/api/steder.json').read_text()
    ).items()
    if v == 1
]
ok = fail = 0


def req(
    method: str = 'POST',
    body: Optional[dict] = None,
    raw: Optional[bytes] = None,
    headers: Optional[dict] = None,
) -> tuple:
    h = {'Content-Type': 'application/json', 'Origin': ORIGIN}
    h.update(headers or {})
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    r = urllib.request.Request(
        B, data=data, method=method, headers={k: v for k, v in h.items() if v is not None}
    )
    try:
        with urllib.request.urlopen(r) as resp:
            return resp.status, json.loads(resp.read() or b'{}')
    except urllib.error.HTTPError as e:
        b = e.read()
        try:
            return e.code, json.loads(b)
        except Exception:
            return e.code, b[:100]


def check(name: str, cond: bool, info: object = '') -> None:
    global ok, fail
    if cond:
        ok += 1
    else:
        fail += 1
        print('FAIL', name, info)


def solve(c: str, bits: int) -> int:
    n = 0
    while True:
        h = hashlib.sha256(f'{c}:{n}'.encode()).digest()
        z = 0
        for b in h:
            if b:
                z += 8 - b.bit_length()
                break
            z += 8
        if z >= bits:
            return n
        n += 1


def start() -> tuple:
    s, j = req(body={'action': 'start'})
    return j['c'], j['bits']


def device(k: object) -> str:
    return hashlib.sha256(str(k).encode()).hexdigest()


G = {'bolle': 2, 'ost': 5, 'smor': 4, 'kaffe': 2, 'sodt': 6}


def rate(
    dev: int,
    sted: str = 'hart',
    k: object = G,
    pris: object = None,
    c: str = None,
    n: object = None,
) -> tuple:
    return req(
        body={
            'action': 'bedom',
            'enhed': device(dev),
            'sted': sted,
            'k': k,
            'pris': pris,
            'c': c,
            'n': n,
        }
    )


def fresh(count: int) -> list:
    cs = [start() for _ in range(count)]
    time.sleep(4.3)
    return [(c, solve(c, b)) for c, b in cs]


def get() -> dict:
    return req('GET', headers={'Content-Type': None, 'Origin': None})[1]['steder']


NU = datetime.datetime.now(ZoneInfo('Europe/Copenhagen'))
DAG, IGAAR = NU.date().isoformat(), (NU.date() - datetime.timedelta(days=1)).isoformat()


def seed(sted: str, bmos: list, dag: str = DAG) -> None:
    with sqlite3.connect(DATA / 'bedom.sqlite') as db:
        for b in bmos:
            db.execute(
                'INSERT INTO bedom VALUES (?, ?, 3, 3, 3, NULL, NULL, NULL, ?, NULL, ?, ?)',
                (
                    hashlib.sha256(f'seed{time.time_ns()}{b}'.encode()).hexdigest(),
                    sted,
                    b,
                    dag,
                    dag,
                ),
            )


def seed_rl(dag: str, sted: str, count: int) -> None:
    s = (DATA / 'secret.key').read_text().strip().encode()
    ip = hmac.new(
        hmac.new(s, f'bedom-ip|{dag}'.encode(), hashlib.sha256).digest(),
        b'127.0.0.1',
        hashlib.sha256,
    ).hexdigest()[:32]
    with sqlite3.connect(DATA / 'bedom.sqlite') as db:
        db.executemany(
            'INSERT INTO rl VALUES (?, ?, ?)', [(ip, sted, int(time.time()) - 60)] * count
        )


mode = sys.argv[1]
if mode == 'funktion':
    s, j = req('GET', headers={'Content-Type': None, 'Origin': None})
    check('get empty, shows from 5', s == 200 and j['steder'] == {} and j['fra'] == 5, j)
    check('put 405', req('PUT', body={})[0] == 405)
    check(
        'wrong content type 403',
        req(body={'action': 'start'}, headers={'Content-Type': 'text/plain'})[0] == 403,
    )
    check(
        'wrong origin 403',
        req(body={'action': 'start'}, headers={'Origin': 'https://evil.example'})[0] == 403,
    )
    check(
        'cross-site fetch 403',
        req(body={'action': 'start'}, headers={'Sec-Fetch-Site': 'cross-site'})[0] == 403,
    )
    check('bad json 400', req(raw=b'{nope')[0] == 400)
    check(
        'huge body 400',
        req(raw=json.dumps({'action': 'start', 'x': 'a' * 5000}).encode())[0] == 400,
    )
    check('unknown action 400', req(body={'action': 'drop'})[0] == 400)
    c, bits = start()
    check('start gives bits 18', bits == 18 and c.count('.') == 4, c)
    n = solve(c, bits)
    s, j = rate(1, c=c, n=n)
    check('too fast -> tid', s == 400 and j['error'] == 'tid', (s, j))
    time.sleep(4.3)
    p = c.split('.')
    forged = '.'.join(p[:3] + ['1', p[4]])
    check('forged difficulty -> token', rate(1, c=forged, n=0) == (400, {'error': 'token'}))
    check('forged mac -> token', rate(1, c=c[:-4] + 'abcd', n=n)[1].get('error') == 'token')
    check('wrong pow -> arbejde', rate(1, c=c, n=n + 1)[1].get('error') == 'arbejde')
    check('pow as string -> arbejde', rate(1, c=c, n=str(n))[1].get('error') == 'arbejde')
    check('negative n -> arbejde', rate(1, c=c, n=-1)[1].get('error') == 'arbejde')
    for name, k in [
        ('zero', {**G, 'bolle': 0}),
        ('seven', {**G, 'ost': 7}),
        ('half', {**G, 'smor': 3.5}),
        ('string', {**G, 'bolle': '5'}),
        ('missing', {'ost': 5, 'smor': 4}),
        ('extra key', {**G, 'x': 1}),
        ('list', [1, 2, 3]),
    ]:
        s, j = rate(1, k=k, c=c, n=n)
        check(f'grades {name} 400', s == 400 and j['error'] == 'input', (s, j))
    for name, pr in [('4', 4), ('251', 251), ('str', '30'), ('float', 30.5)]:
        check(f'pris {name} 400', rate(1, pris=pr, c=c, n=n)[0] == 400)
    check('unknown place 400', rate(1, sted="hart' OR 1=1 --", c=c, n=n)[1].get('error') == 'input')
    check('closed place lukket', rate(1, sted='il-buco', c=c, n=n)[1].get('error') == 'lukket')
    check(
        'bad device 400',
        req(body={'action': 'bedom', 'enhed': 'abc', 'sted': 'hart', 'k': G, 'c': c, 'n': n})[0]
        == 400,
    )
    s, j = rate(1, pris=35, c=c, n=n)
    check(
        'valid -> 200, Hart example 3.1 / 3.6',
        s == 200 and j['bmo'] == 3.1 and j['kit'] == 3.6 and j['folk'] == [1, None],
        (s, j),
    )
    check('replay -> token', rate(2, c=c, n=n)[1].get('error') == 'token')
    (c1, n1), (c2, n2), (c3, n3), (c4, n4), (c5, n5), (c6, n6) = fresh(6)
    s, j = rate(1, k={'bolle': 6, 'ost': 6, 'smor': 6}, c=c1, n=n1)
    check(
        'same device updates, no kit',
        s == 200 and j['bmo'] == 6.0 and j['kit'] is None and j['folk'] == [1, None],
        j,
    )
    s, j = rate(2, k={'bolle': 3, 'ost': 3, 'smor': 3}, c=c2, n=n2)
    check('second device same network', j.get('folk') == [2, None], j)
    check(
        'third new rating from same network -> igen',
        rate(3, c=c3, n=n3) == (429, {'error': 'igen'}),
    )
    s, j = rate(1, k={'bolle': 5, 'ost': 4, 'smor': 3}, c=c3, n=n3)
    check(
        'own update still allowed after igen, formula 5/4/3',
        s == 200 and j['bmo'] == 4.2 and j['folk'] == [2, None],
        j,
    )
    check('get lists hart', get().get('hart') == [2, None], get())
    s, j = req(body={'action': 'slet', 'enhed': device(9), 'sted': 'hart'})
    check(
        'delete other device -> false', s == 200 and j['slettet'] is False and j['folk'][0] == 2, j
    )
    s, j = req(body={'action': 'slet', 'enhed': device(2), 'sted': 'hart'})
    check('delete own', s == 200 and j['slettet'] is True and j['folk'] == [1, None], j)
    check(
        're-rating after delete counts as new -> igen',
        rate(2, c=c4, n=n4) == (429, {'error': 'igen'}),
    )
    check(
        'delete needs json type',
        req(
            body={'action': 'slet', 'enhed': device(1), 'sted': 'hart'},
            headers={'Content-Type': 'text/plain'},
        )[0]
        == 403,
    )
    s, j = rate(4, sted='rondo', k={'bolle': 1, 'ost': 1, 'smor': 1}, c=c4, n=n4)
    check('min grades 1.0', j.get('bmo') == 1.0, j)
    s, j = rate(5, sted='benji', k={'bolle': 6, 'ost': 1, 'smor': 6}, c=c5, n=n5)
    check('uneven penalty 6/1/6', j.get('bmo') == round((18 + 2 + 6) / 6 - 5 / 12 + 1e-9, 1), j)
    seed('marigold', [1.0, 4.0, 4.5, 6.0])
    check('4 ratings: no score yet', get().get('marigold') == [4, None], get().get('marigold'))
    seed('marigold', [5.0])
    check(
        '5 ratings: drop top and bottom fifth',
        get().get('marigold') == [5, 4.5],
        get().get('marigold'),
    )
    seed('marigold', [2.0, 2.0, 5.5, 5.5, 3.0])
    check(
        '10 ratings: drop 2 each end',
        get().get('marigold') == [10, round((2.0 + 3.0 + 4.0 + 4.5 + 5.0 + 5.5) / 6, 1)],
        get().get('marigold'),
    )
    seed('mirabelle', [4.0] * 11)
    cs = fresh(2)
    check(
        '12th new on a place today ok', rate(50, sted='mirabelle', c=cs[0][0], n=cs[0][1])[0] == 200
    )
    check(
        '13th new on a place today -> travlt',
        rate(51, sted='mirabelle', c=cs[1][0], n=cs[1][1]) == (429, {'error': 'travlt'}),
    )
    seed('juno', [4.0] * 9, dag=IGAAR)
    check(
        'yesterday does not count for the place cap',
        rate(52, sted='juno', c=cs[1][0], n=cs[1][1])[0] == 200,
    )
    with sqlite3.connect(DATA / 'bedom.sqlite') as db:
        idag = db.execute('SELECT COUNT(*) FROM bedom WHERE oprettet = ?', (DAG,)).fetchone()[0]
    seed('berta', [4.0] * (199 - idag))
    cs = fresh(2)
    check(
        '200th new on the site today ok', rate(53, sted='riviera', c=cs[0][0], n=cs[0][1])[0] == 200
    )
    check(
        '201st new on the site today -> travlt',
        rate(54, sted='skruens', c=cs[1][0], n=cs[1][1]) == (429, {'error': 'travlt'}),
    )
    seed_rl(IGAAR, 'riviera', 10)
    check(
        'place action limit counts yesterday key',
        req(body={'action': 'slet', 'enhed': device(53), 'sted': 'riviera'})
        == (429, {'error': 'rate'}),
    )
    check(
        'other place still open',
        req(body={'action': 'slet', 'enhed': device(53), 'sted': 'skruens'})[0] == 200,
    )
    seed_rl(IGAAR, 'x', 30)
    check(
        'hour limit counts yesterday key',
        req(body={'action': 'slet', 'enhed': device(53), 'sted': 'skruens'})
        == (429, {'error': 'rate'}),
    )
elif mode == 'last':
    cs = fresh(20)
    res = []

    def w(i: int) -> None:
        c, n = cs[i]
        res.append(rate(100 + i, sted=STEDER[i], c=c, n=n)[0])

    ts = [threading.Thread(target=w, args=(i,)) for i in range(20)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    check('20 parallel all 200', res.count(200) == 20, res)
    g = get()
    check('1 each on 20 places', all(g.get(p) == [1, None] for p in STEDER[:20]), g)
    cs = fresh(10)
    r = [rate(200 + i, sted=STEDER[20 + i], c=c, n=n)[0] for i, (c, n) in enumerate(cs)]
    check('10 more on new places ok, 30 actions this hour', r == [200] * 10, r)
    c, n = fresh(1)[0]
    check('31st action -> rate', rate(300, sted=STEDER[40], c=c, n=n) == (429, {'error': 'rate'}))
print(f'{mode}: {ok} passed, {fail} failed')
