import json
import os
import pathlib
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from typing import Optional

ROOT = pathlib.Path(__file__).resolve().parents[2]
PORT = int(os.environ.get('BMO_PORT') or 8700 + os.getpid() % 200)
BASE = f'http://127.0.0.1:{PORT}'
API = f'{BASE}/api/score.php'
ORIGIN = BASE
KODE = 'ABCDEFGHJKLMNPQR'
failures = []


def check(ok: bool, label: str) -> None:
    print(('ok   ' if ok else 'FAIL ') + label)
    if not ok:
        failures.append(label)


def post(body: dict, origin: str = ORIGIN, raw: Optional[bytes] = None) -> tuple:
    data = raw if raw is not None else json.dumps(body).encode()
    req = urllib.request.Request(
        API,
        data=data,
        method='POST',
        headers={'Content-Type': 'application/json', 'Origin': origin},
    )
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e:
        text = e.read()
        try:
            return e.code, json.loads(text)
        except ValueError:
            return e.code, {'raw': text[:80]}


def start(game: str = 'ost') -> tuple:
    status, body = post({'action': 'start', 'game': game})
    assert status == 200, body
    return body['token'], body['seed']


def bot(game: str, seed: int, policy: str = 'quick') -> dict:
    out = subprocess.run(
        ['node', ROOT / 'tests' / 'support' / 'play-game.mjs', game, str(seed), policy],
        capture_output=True,
        check=True,
    )
    return json.loads(out.stdout)


def chunk(game: str, token: str, seq: int, c: dict, **flags: dict) -> tuple:
    body = {
        'action': 'chunk',
        'game': game,
        'token': token,
        'seq': seq,
        'end': c['end'],
        'ev': c['ev'],
        **flags,
    }
    if seq == 0:
        body['head'] = {'v': 1, 'w': 390, 'h': 844, 'top': 64}
    return post(body)


def stream(
    game: str,
    token: str,
    chunks: list,
    pace: float = 1.0,
    t0: Optional[float] = None,
    done: bool = True,
) -> tuple:
    t0 = t0 or time.time()
    for seq, c in enumerate(chunks):
        due = t0 + c['end'] / 240 * pace
        if pace and due > time.time():
            time.sleep(due - time.time())
        last = seq == len(chunks) - 1
        status, body = chunk(game, token, seq, c, **({'done': 1} if last and done else {}))
        if status != 200:
            return status, body
    return 200, {}


def submit(game: str, token: str, name: str = 'KAT') -> tuple:
    return post({'action': 'submit', 'game': game, 'token': token, 'name': name, 'kode': KODE})


def honest_run(game: str = 'ost', policy: str = 'quick') -> tuple:
    token, seed = start(game)
    t0 = time.time()
    run = bot(game, seed, policy)
    return token, seed, run, t0


def medium_run() -> tuple:
    while True:
        token, seed, run, t0 = honest_run('ost', 'bot')
        if 5 < run['end'] / 240 < 20:
            return token, seed, run, t0


def rows(data: str, sql: str, *args: tuple) -> list:
    db = sqlite3.connect(pathlib.Path(data) / 'spil.sqlite', timeout=5)
    try:
        with db:
            return db.execute(sql, args).fetchall()
    finally:
        db.close()


def nonce(token: str) -> str:
    return token.split('.')[1]


def stored(data: str, token: str) -> int:
    return rows(data, 'SELECT COUNT(*) FROM chunks WHERE nonce = ?', nonce(token))[0][0]


def late_runs(data: str) -> None:
    slow, _ = start('ost')
    stalled = medium_run()
    frozen = medium_run()
    t0 = stalled[3]
    chunk('ost', slow, 0, {'end': 240, 'ev': []})
    chunk('ost', stalled[0], 0, stalled[2]['chunks'][0])
    chunk('ost', frozen[0], 0, frozen[2]['chunks'][0])
    wait = max(32, stalled[2]['end'] / 240 + 1)
    time.sleep(t0 + wait - time.time())
    status, body = chunk('ost', slow, 1, {'end': 480, 'ev': []})
    check(status == 200, f'one late chunk is not judged yet ({status} {body})')
    status, body = stream('ost', stalled[0], stalled[2]['chunks'], pace=0)
    check(
        status == 200,
        f'chunks held back by the network for {wait:.0f} s accepted in one go ({status} {body})',
    )
    status, body = submit('ost', stalled[0])
    check(
        body.get('score') == stalled[2]['score'],
        f'score after a stalled network saved ({status} {body.get("score") or body})',
    )
    parts = frozen[2]['chunks']
    chunk('ost', frozen[0], 1, parts[1])
    chunk('ost', frozen[0], 2, {'end': parts[1]['end'], 'ev': []}, p=1)
    chunk('ost', frozen[0], 3, {'end': parts[1]['end'], 'ev': []})
    for seq, c in enumerate(parts[2:], start=4):
        status, body = chunk('ost', frozen[0], seq, c, **({'done': 1} if c is parts[-1] else {}))
    status, body = submit('ost', frozen[0])
    check(
        body.get('score') == frozen[2]['score'],
        f'score after a phone slept in the middle of a game saved '
        f'({status} {body.get("score") or body})',
    )
    time.sleep(1)
    status, body = chunk('ost', slow, 2, {'end': 720, 'ev': []})
    check(
        body.get('error') == 'sen',
        f'slow motion (over 30 s behind the clock) refused ({status} {body})',
    )
    check(stored(data, slow) == 0, 'a refused run keeps no chunks')
    status, body = chunk('ost', slow, 3, {'end': 960, 'ev': []})
    check(
        body.get('error') == 'sen' and stored(data, slow) == 0,
        f'nothing is stored after a refusal ({status} {body})',
    )


def limits(data: str) -> None:
    token, _ = start('fang')
    part = {'end': 0, 'ev': [[0, 'u']] * 4000}
    seq = 0
    while seq < 400:
        part['end'] = seq + 1
        status, body = chunk('fang', token, seq, part)
        if status != 200:
            break
        seq += 1
    check(
        body.get('error') == 'lang' and 100 < seq < 250,
        f'a run over 6 MB refused ({status} {body} after {seq} chunks)',
    )
    check(stored(data, token) == 0, 'a run over 6 MB keeps no chunks')

    token, _ = start('fang')
    for n in range(seq):
        part['end'] = n + 1
        status, body = chunk('fang', token, n, part, **({'done': 1} if n == seq - 1 else {}))
    status, body = submit('fang', token)
    check(
        status == 400 and body.get('error') == 'score',
        f'the largest run is judged without running out of memory ({status} {body})',
    )

    token, _ = start('fang')
    chunk('fang', token, 0, {'end': 10, 'ev': []})
    rows(data, 'UPDATE runs SET size = 100000001 WHERE nonce = ?', nonce(token))
    status, body = chunk('fang', token, 1, {'end': 20, 'ev': []})
    check(
        status == 429 and body.get('error') == 'rate',
        f'an address over 100 MB waits ({status} {body})',
    )
    rows(data, "UPDATE runs SET ip = 'other', size = 400000001 WHERE nonce = ?", nonce(token))
    other, _ = start('fang')
    status, body = chunk('fang', other, 0, {'end': 10, 'ev': []})
    check(
        status == 429 and body.get('error') == 'rate',
        f'everyone waits when 400 MB are stored ({status} {body})',
    )
    rows(data, 'UPDATE runs SET size = 0 WHERE nonce = ?', nonce(token))


def saving(data: str) -> None:
    path = pathlib.Path(data) / 'scores.json'
    token, seed, run, t0 = honest_run()
    stream('ost', token, run['chunks'], t0=t0)
    with path.open(encoding='utf-8') as f:
        kept = f.read()
    full = json.loads(kept)
    full['rl'] = {k: [int(time.time())] * 120 for k in full['rl']}
    with path.open('w', encoding='utf-8') as f:
        json.dump(full, f)
    status, body = submit('ost', token)
    check(
        status == 429 and body.get('error') == 'rate',
        f'120 saves in ten minutes is the limit ({status} {body})',
    )
    with path.open('w', encoding='utf-8') as f:
        f.write('{"e_ost": [')
    status, body = submit('ost', token)
    check(status == 500, f'a broken score file is an error ({status} {body})')
    with path.open(encoding='utf-8') as f:
        check(f.read() == '{"e_ost": [', 'a broken score file is left alone')
    with path.open('w', encoding='utf-8') as f:
        f.write(kept)
    status, body = submit('ost', token)
    check(
        body.get('score') == run['score'],
        f'the score can be saved after the wait ({status} {body.get("score") or body})',
    )
    check(stored(data, token) == 0, 'a saved run keeps no chunks')

    for _ in range(12):
        token, seed = start('slange')
        t0 = time.time()
        idle = bot('slange', seed, 'straight')
        if idle['over'] and idle['score'] == 0:
            break
    check(idle['over'] and idle['score'] == 0, 'a game with 0 points found')
    stream('slange', token, idle['chunks'], t0=t0)
    status, body = submit('slange', token)
    check(
        status == 400 and body.get('error') == 'nul',
        f'0 points are replayed and not saved ({status} {body})',
    )


def main() -> None:
    data = tempfile.mkdtemp(prefix='bmo-spil-')
    server = subprocess.Popen(
        ['php', '-S', f'127.0.0.1:{PORT}', '-t', ROOT / 'site'],
        env={**os.environ, 'BMO_DATA': data},
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    time.sleep(0.8)
    try:
        token, seed, run, t0 = honest_run()
        check(
            run['over'] and run['score'] >= 1,
            f'bot game for seed {seed}: score {run["score"]}, {run["end"]} ticks',
        )
        status, body = stream('ost', token, run['chunks'], t0=t0)
        check(status == 200, f'honest chunks accepted ({status} {body})')
        status, body = post(
            {
                'action': 'submit',
                'game': 'ost',
                'token': token,
                'name': 'KAT',
                'kode': KODE,
                'score': 999999,
            }
        )
        check(
            status == 200 and body.get('score') == run['score'],
            f'sent score 999999 ignored, server replay saved {body.get("score")}',
        )
        check(
            any(r['n'] == 'KAT' and r['s'] == run['score'] for r in body.get('day', [])),
            'board shows the replayed score',
        )
        status, body = submit('ost', token, 'HUN')
        check(
            status == 400 and body.get('error') == 'token',
            f'same run twice refused ({status} {body})',
        )

        token, seed, run, t0 = honest_run('flugt', 'bot')
        check(
            run['over'] and run['score'] >= 1,
            f'flugt bot game for seed {seed}: {run["score"]} m, {run["end"]} ticks',
        )
        status, body = stream('flugt', token, run['chunks'], t0=t0)
        check(status == 200, f'honest flugt chunks accepted ({status} {body})')
        status, body = post(
            {
                'action': 'submit',
                'game': 'flugt',
                'token': token,
                'name': 'KAT',
                'kode': KODE,
                'score': 999999,
            }
        )
        check(
            status == 200 and body.get('score') == run['score'],
            f'flugt saved with the replayed score {body.get("score")} ({status})',
        )

        token, seed, run, t0 = honest_run()
        for seq in range(6):
            status, body = chunk('ost', token, seq, {'end': (seq + 1) * 240, 'ev': []})
            if status != 200:
                break
        check(
            body.get('error') == 'hurtig',
            f'game played faster than the clock refused ({status} {body})',
        )
        status, body = submit('ost', token)
        check(body.get('error') == 'hurtig', f'and not saved ({status} {body})')

        token, seed, run, t0 = medium_run()
        parts = run['chunks']
        chunk('ost', token, 0, parts[0])
        time.sleep(max(0, t0 + parts[0]['end'] / 240 - time.time()))
        chunk('ost', token, 1, {'end': parts[0]['end'], 'ev': []}, p=1)
        time.sleep(5)
        chunk('ost', token, 2, {'end': parts[0]['end'], 'ev': []})
        resumed = time.time() - 4.5
        for seq, c in enumerate(parts[1:], start=3):
            time.sleep(max(0, resumed + (c['end'] - parts[0]['end']) / 240 - time.time()))
            status, body = chunk('ost', token, seq, c, **({'done': 1} if c is parts[-1] else {}))
        status, body = submit('ost', token)
        check(
            body.get('score') == run['score'],
            f'score after a resume delivered 4.5 s late saved '
            f'({status} {body.get("score") or body})',
        )

        late_runs(data)
        limits(data)
        saving(data)

        token, seed, run, t0 = honest_run()
        c0 = run['chunks'][0]
        chunk('ost', token, 0, c0, p=1)
        time.sleep(0.3)
        status, body = chunk('ost', token, 1, run['chunks'][1])
        for seq, c in enumerate(run['chunks'][2:], start=2):
            chunk('ost', token, seq, c, **({'done': 1} if seq == len(run['chunks']) - 1 else {}))
        status, body = submit('ost', token)
        check(body.get('error') == 'pause', f'playing on through a pause refused ({status} {body})')

        token, seed, run, t0 = honest_run()
        seq = 0
        first = run['chunks'][0]
        chunk('ost', token, seq, first)
        for _ in range(21):
            seq += 1
            chunk('ost', token, seq, {'end': first['end'], 'ev': []}, p=1)
            seq += 1
            chunk('ost', token, seq, {'end': first['end'], 'ev': []})
        for c in run['chunks'][1:]:
            seq += 1
            chunk('ost', token, seq, c, **({'done': 1} if c is run['chunks'][-1] else {}))
        status, body = submit('ost', token)
        check(body.get('error') == 'pauser', f'21 pauses refused ({status} {body})')

        token, seed = start('fang')
        t0 = time.time()
        other = bot('fang', seed ^ 0xFFFF, 'idle')
        status, body = stream('fang', token, other['chunks'], t0=t0)
        status, body = submit('fang', token)
        local = json.loads(
            subprocess.run(
                [
                    'node',
                    ROOT / 'tests' / 'support' / 'play-game.mjs',
                    'fang',
                    str(seed),
                    'replay',
                ],
                input=json.dumps(other['chunks']).encode(),
                capture_output=True,
                check=True,
            ).stdout
        )
        same = (
            body.get('score') == local.get('score')
            if 'score' in local
            else body.get('error') == 'score'
        )
        check(
            same,
            f"inputs played on another seed are judged on the server's seed "
            f'(server {body.get("score") or body.get("error")}, local replay {local})',
        )

        token, seed, run, t0 = honest_run()
        check(len(run['chunks']) >= 2, 'bot game spans two chunks')
        status, body = stream('ost', token, run['chunks'][:-1], t0=t0)
        status, body = submit('ost', token)
        check(
            status == 400 and body.get('error') == 'score',
            f'game over claimed before it happened refused ({status} {body})',
        )

        token, seed, run, t0 = honest_run()
        status, body = stream('ost', token, run['chunks'][:-1], t0=t0, done=False)
        status, body = submit('ost', token)
        check(
            body.get('error') == 'unfinished', f'submit before game over refused ({status} {body})'
        )
        status, body = chunk('ost', token, len(run['chunks']) + 3, run['chunks'][-1])
        check(body.get('error') == 'seq', f'gap in chunks refused ({status} {body})')

        token, seed = start('ost')
        forged = token[:-1] + ('0' if token[-1] != '0' else '1')
        status, body = chunk('ost', forged, 0, {'end': 10, 'ev': []})
        check(body.get('error') == 'token', f'forged token refused ({status} {body})')
        status, body = chunk('fang', token, 0, {'end': 10, 'ev': []})
        check(body.get('error') == 'token', f'token for another game refused ({status} {body})')
        status, body = post(
            {
                'action': 'chunk',
                'game': 'ost',
                'token': token,
                'seq': 0,
                'end': 10,
                'ev': [],
                'head': {'v': 0, 'w': 390, 'h': 844, 'top': 64},
            }
        )
        check(body.get('error') == 'version', f'old game version refused ({status} {body})')
        status, body = chunk('ost', token, 0, {'end': 10, 'ev': [[0, 'd', 0.5]]})
        check(body.get('error') == 'input', f'fractional input refused ({status} {body})')
        status, body = chunk('ost', token, 0, {'end': 900, 'ev': []})
        check(body.get('error') == 'input', f'chunk longer than 2 s refused ({status} {body})')
        status, body = chunk('ost', token, 0, {'end': 10, 'ev': [[11, 'd']]})
        check(body.get('error') == 'input', f'input after the chunk end refused ({status} {body})')
        status, body = post({}, raw=b'{"action":"chunk","ev":[[[[1]]]]}')
        check(status == 400, f'deep json refused ({status})')
        status, body = post({'action': 'start', 'game': 'ost'}, origin='https://evil.example')
        check(status == 403, f'other origin refused ({status})')
        status, body = post(
            {
                'action': 'submit',
                'game': 'ost',
                'token': 'abc.123.def',
                'name': 'KAT',
                'kode': KODE,
                'score': 50,
            }
        )
        check(
            status == 400 and body.get('error') == 'token',
            f'old style submit refused ({status} {body})',
        )
        status, body = submit('ost', token, 'FUK')
        check(
            body.get('error') == 'name', f'blocked name refused before the replay ({status} {body})'
        )
    finally:
        server.terminate()
    print(f'{len(failures)} failures' if failures else 'all api checks pass')
    sys.exit(1 if failures else 0)


main()
