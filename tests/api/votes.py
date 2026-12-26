import datetime
import hashlib
import json
import os
import pathlib
import signal
import sqlite3
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from typing import Optional
from zoneinfo import ZoneInfo

ROOT = pathlib.Path(__file__).parents[2]
B = 'http://127.0.0.1:8791/api/stem.php'
ORIGIN = 'http://127.0.0.1:8791'
DATA = pathlib.Path(sys.argv[2])
TZ = ZoneInfo('Europe/Copenhagen')
K = list(json.loads((ROOT / 'site/api/kandidater.json').read_text()))
ok = fail = 0
server = None
POOL = []


def op(forskyd: float = 0) -> None:
    global server
    ned()
    POOL.clear()
    env = dict(
        os.environ, BMO_DATA=str(DATA), BMO_FORSKYD=str(int(forskyd)), PHP_CLI_SERVER_WORKERS='8'
    )
    server = subprocess.Popen(
        ['php', '-S', '127.0.0.1:8791', '-t', str(ROOT / 'site')],
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
    )
    for _ in range(50):
        try:
            urllib.request.urlopen(B)
            return
        except Exception:
            time.sleep(0.1)


def ned() -> None:
    global server
    if server:
        os.killpg(server.pid, signal.SIGTERM)
        server.wait()
        time.sleep(0.3)
        server = None


def til(aar: int, md: int, dag: int, t: int, m: int = 0, s: int = 0) -> float:
    return datetime.datetime(aar, md, dag, t, m, s, tzinfo=TZ).timestamp() - time.time()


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


def fyld(n: int) -> None:
    while len(POOL) < n:
        s, j = req(body={'action': 'start'})
        POOL.append((j['c'], solve(j['c'], j['bits']), time.time()))


def bevis() -> tuple:
    fyld(1)
    c, n, t = POOL.pop(0)
    time.sleep(max(0, 4.2 - (time.time() - t)))
    return c, n


def device(k: object) -> str:
    return hashlib.sha256(str(k).encode()).hexdigest()


def stem(dev: int, sted: str, c: Optional[str] = None, n: Optional[int] = None) -> tuple:
    if c is None:
        c, n = bevis()
    return req(body={'action': 'stem', 'enhed': device(dev), 'sted': sted, 'c': c, 'n': n})


def antal(j: dict, sted: str) -> int:
    return dict(j.get('stemmer', [])).get(sted, 0)


def db() -> sqlite3.Connection:
    return sqlite3.connect(DATA / 'stem.sqlite')


def seed(rows: list) -> None:
    with db() as d:
        d.executemany(
            'INSERT INTO stemme (runde, ejer, sted, tid, dag) VALUES (?, ?, ?, ?, ?)', rows
        )


def funktion() -> None:
    op(til(2026, 12, 10, 12))
    s, j = req('GET')
    check(
        'get ok',
        s == 200
        and j['runde'] == '2026-12'
        and j['aaben']
        and j['stemmer'] == []
        and j['forrige'] is None,
        j,
    )
    check(
        'slut is 31 Dec 20:00',
        j['slut'] == int(datetime.datetime(2026, 12, 31, 20, tzinfo=TZ).timestamp()),
        j.get('slut'),
    )
    s, j = req(body={'action': 'start'}, headers={'Origin': 'https://evil.example'})
    check('foreign origin', s == 403, (s, j))
    s, j = req(body={'action': 'start'}, headers={'Sec-Fetch-Site': 'cross-site'})
    check('cross-site fetch', s == 403, (s, j))
    s, j = req(body={'action': 'start'}, headers={'Content-Type': 'text/plain'})
    check('wrong type', s == 403, (s, j))
    s, j = req(raw=b'{' + b'"a":' * 10 + b'1' + b'}' * 10)
    check('deep json', s == 400, (s, j))
    s, j = req(raw=b'x' * 5000)
    check('big body', s == 400, (s, j))
    s, j = req('PUT', body={})
    check('method', s == 405, (s, j))
    fyld(12)
    a, b2, c3 = K[0], K[1], K[2]
    s, j = stem(1, a)
    check('vote', s == 200 and j['din'] == a and antal(j, a) == 1, (s, j))
    s, j = stem(1, a)
    check('same vote again keeps one', s == 200 and antal(j, a) == 1, (s, j))
    s, j = stem(1, b2)
    check('move', s == 200 and j['din'] == b2 and antal(j, a) == 0 and antal(j, b2) == 1, (s, j))
    s, j = req(body={'action': 'fortryd', 'enhed': device(1)})
    check('withdraw', s == 200 and j['din'] is None and antal(j, b2) == 0, (s, j))
    s, j = req(body={'action': 'fortryd', 'enhed': device(1)})
    check('withdraw twice is fine', s == 200, (s, j))
    s, j = stem(2, 'ikke-et-sted')
    check('unknown place', s == 400 and j['error'] == 'input', (s, j))
    s, j = stem(2, 'rondo')
    check('reviewed place is not a candidate', s == 400 and j['error'] == 'input', (s, j))
    s, j = req(body={'action': 'stem', 'enhed': 'abc', 'sted': a, 'c': 'x', 'n': 1})
    check('bad browser code', s == 400 and j['error'] == 'input', (s, j))
    s, j = stem(2, a, c='v1.00.1.18.ff', n=1)
    check('forged token', s == 400 and j['error'] == 'token', (s, j))
    s, jj = req(body={'action': 'start'})
    s, j = stem(2, a, c=jj['c'], n=solve(jj['c'], jj['bits']))
    check('too fast', s == 400 and j['error'] == 'tid', (s, j))
    time.sleep(4.2)
    s, j = stem(2, a, c=jj['c'], n=0)
    check('bad work', s == 400 and j['error'] == 'arbejde', (s, j))
    c, n = bevis()
    s, j = stem(3, a, c=c, n=n)
    check('fresh vote', s == 200 and antal(j, a) == 1, (s, j))
    s, j = stem(4, a, c=c, n=n)
    check('token used once', s == 400 and j['error'] == 'token', (s, j))
    s, j = stem(4, a)
    check('second fresh vote', s == 200 and antal(j, a) == 2, (s, j))
    s, j = stem(5, a)
    check(
        'fourth arrival from one network, the withdrawn one counted',
        s == 429 and j['error'] == 'igen',
        (s, j),
    )
    s, j = stem(5, c3)
    check('same network, other place', s == 200 and antal(j, c3) == 1, (s, j))
    s, j = stem(3, c3)
    check(
        'move counts on the new place', s == 200 and antal(j, c3) == 2 and antal(j, a) == 1, (s, j)
    )
    s, j = stem(6, c3)
    check('third arrival at a place', s == 200 and antal(j, c3) == 3, (s, j))
    s, j = stem(1, c3)
    check('the move was counted toward the cap', s == 429 and j['error'] == 'igen', (s, j))
    with db() as d:
        rows = d.execute('SELECT ejer FROM stemme').fetchall()
    check(
        'owner is not the browser code', all(device(k) not in r[0] for r in rows for k in range(10))
    )
    dag = datetime.datetime.fromtimestamp(time.time() + til(2026, 12, 10, 12), TZ).strftime(
        '%Y-%m-%d'
    )
    seed([('2026-12', f'x{i}', K[5], 1, dag) for i in range(60)])
    s, j = stem(7, K[5])
    check('place day cap', s == 429 and j['error'] == 'travlt', (s, j))
    seed([('2026-12', f'y{i}', K[10 + i % 50], 1, dag) for i in range(1000)])
    s, j = stem(8, K[6])
    check('site day cap for new votes', s == 429 and j['error'] == 'travlt', (s, j))
    s, j = stem(5, K[7])
    check('a move still works at the site cap', s == 200 and j['din'] == K[7], (s, j))
    with db() as d:
        d.execute("DELETE FROM stemme WHERE ejer LIKE 'x%' OR ejer LIKE 'y%'")
        d.execute('DELETE FROM rl')
    for i in range(30):
        s, j = req(body={'action': 'fortryd', 'enhed': device(100 + i)})
    check('30 an hour pass', s == 200, (s, j))
    s, j = req(body={'action': 'fortryd', 'enhed': device(200)})
    check('31st in an hour', s == 429 and j['error'] == 'rate', (s, j))
    with db() as d:
        d.execute('DELETE FROM rl')
    seed(
        [('2026-12', 'w1', K[20], int(time.time() + til(2026, 12, 2, 9)), dag)]
        + [
            ('2026-12', f'w{i}', K[21], int(time.time() + til(2026, 12, 3, 9)), dag)
            for i in range(2, 13)
        ]
        + [
            ('2026-12', f'v{i}', K[22], int(time.time() + til(2026, 12, 4, 9)), dag)
            for i in range(11)
        ]
    )
    s, j = req('GET')
    check(
        'tie goes to first to reach the count',
        j['stemmer'][0][0] == K[21] and j['stemmer'][1][0] == K[22],
        j['stemmer'][:3],
    )

    op(til(2026, 12, 31, 19, 59, 50))
    fyld(1)
    s, j = req('GET')
    check('still open 10 s before', j['aaben'], j)
    time.sleep(12)
    s, j = req('GET')
    check(
        'closed at 20:00', not j['aaben'] and j['forrige'] and j['forrige']['runde'] == '2026-12', j
    )
    check('winner first', j['forrige']['top'][0] == [K[21], 11], j['forrige'])
    check('top 5 kept', len(j['forrige']['top']) == 5, j['forrige'])
    check('current list empty after closing', j['stemmer'] == [], j['stemmer'][:3])
    with db() as d:
        left = (
            d.execute('SELECT COUNT(*) FROM stemme').fetchone()[0],
            d.execute('SELECT COUNT(*) FROM spor').fetchone()[0],
        )
        res = d.execute("SELECT COUNT(*) FROM resultat WHERE runde = '2026-12'").fetchone()[0]
    check('owners and traces deleted, totals kept', left == (0, 0) and res >= 5, (left, res))
    s, j = stem(9, a)
    check('vote after close', s == 400 and j['error'] == 'lukket', (s, j))
    s, j = req(body={'action': 'fortryd', 'enhed': device(9)})
    check('withdraw after close', s == 400 and j['error'] == 'lukket', (s, j))

    op(til(2027, 1, 1, 0, 0, 5))
    fyld(3)
    s, j = req('GET')
    check(
        'new round',
        j['runde'] == '2027-01' and j['aaben'] and j['forrige']['runde'] == '2026-12',
        j,
    )
    s, j = stem(1, a)
    check('same browser votes again next round', s == 200 and antal(j, a) == 1, (s, j))
    seed([('2027-01', f'z{i}', K[30], 1, '2027-01-01') for i in range(4)])
    op(til(2027, 2, 3, 12))
    s, j = req('GET')
    check(
        'round with no visitor at closing still closes',
        j['runde'] == '2027-02'
        and j['forrige']['runde'] == '2027-01'
        and j['forrige']['top'][0] == [K[30], 4],
        j,
    )

    with db() as d:
        d.execute('DELETE FROM stemme')
    out = []

    def en(i: int) -> None:
        out.append(req('GET')[0])

    for f in pathlib.Path(DATA).glob('stem.*'):
        f.unlink()
    ts = [threading.Thread(target=en, args=(i,)) for i in range(20)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    check('20 parallel first requests', out.count(200) == 20, out)
    ned()


try:
    if sys.argv[1] == 'funktion':
        funktion()
finally:
    ned()
print(f'{sys.argv[1]}: {ok} passed, {fail} failed')
