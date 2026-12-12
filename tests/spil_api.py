import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
PORT = 8700 + os.getpid() % 200
BASE = f'http://127.0.0.1:{PORT}'
API = f'{BASE}/api/score.php'
ORIGIN = BASE
failures = []


def check(ok, label):
    print(('ok   ' if ok else 'FAIL ') + label)
    if not ok:
        failures.append(label)


def post(body, origin=ORIGIN, raw=None):
    data = raw if raw is not None else json.dumps(body).encode()
    req = urllib.request.Request(API, data=data, method='POST', headers={'Content-Type': 'application/json', 'Origin': origin})
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e:
        text = e.read()
        try:
            return e.code, json.loads(text)
        except ValueError:
            return e.code, {'raw': text[:80]}


def start(game='ost'):
    status, body = post({'action': 'start', 'game': game})
    assert status == 200, body
    return body['token'], body['seed']


def bot(game, seed, policy='quick'):
    out = subprocess.run(['node', os.path.join(HERE, 'spil_play.mjs'), game, str(seed), policy], capture_output=True, check=True)
    return json.loads(out.stdout)


def chunk(game, token, seq, c, **flags):
    body = {'action': 'chunk', 'game': game, 'token': token, 'seq': seq, 'end': c['end'], 'ev': c['ev'], **flags}
    if seq == 0:
        body['head'] = {'v': 1, 'w': 390, 'h': 844, 'top': 64}
    return post(body)


def stream(game, token, chunks, pace=1.0, t0=None, done=True):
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


def submit(game, token, name='KAT'):
    return post({'action': 'submit', 'game': game, 'token': token, 'name': name})


def honest_run(game='ost', policy='quick'):
    token, seed = start(game)
    t0 = time.time()
    run = bot(game, seed, policy)
    return token, seed, run, t0


def main():
    data = tempfile.mkdtemp(prefix='bmo-spil-')
    server = subprocess.Popen(['php', '-S', f'127.0.0.1:{PORT}', '-t', os.path.join(ROOT, 'coming-soon')], env={**os.environ, 'BMO_DATA': data}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    try:
        token, seed, run, t0 = honest_run()
        check(run['over'] and run['score'] >= 1, f"bot game for seed {seed}: score {run['score']}, {run['end']} ticks")
        status, body = stream('ost', token, run['chunks'], t0=t0)
        check(status == 200, f'honest chunks accepted ({status} {body})')
        status, body = post({'action': 'submit', 'game': 'ost', 'token': token, 'name': 'KAT', 'score': 999999})
        check(status == 200 and body.get('score') == run['score'], f"sent score 999999 ignored, server replay saved {body.get('score')}")
        check(any(r['n'] == 'KAT' and r['s'] == run['score'] for r in body.get('day', [])), 'board shows the replayed score')
        status, body = submit('ost', token, 'HUN')
        check(status == 400 and body.get('error') == 'token', f'same run twice refused ({status} {body})')

        token, seed, run, t0 = honest_run()
        status, body = stream('ost', token, run['chunks'], pace=0)
        check(status == 200, 'instant chunks accepted at the door')
        status, body = submit('ost', token)
        check(body.get('error') == 'hurtig', f'game played faster than the clock refused ({status} {body})')

        token, seed, run, t0 = honest_run()
        status, body = chunk('ost', token, 0, run['chunks'][0])
        time.sleep(12.5)
        rest = run['chunks'][1:]
        for seq, c in enumerate(rest, start=1):
            chunk('ost', token, seq, c, **({'done': 1} if seq == len(run['chunks']) - 1 else {}))
        status, body = submit('ost', token)
        check(body.get('error') == 'sen', f'slow motion (over 10 s behind the clock) refused ({status} {body})')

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
        for i in range(21):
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
        local = json.loads(subprocess.run(['node', os.path.join(HERE, 'spil_play.mjs'), 'fang', str(seed), 'replay'], input=json.dumps(other['chunks']).encode(), capture_output=True, check=True).stdout)
        same = body.get('score') == local.get('score') if 'score' in local else body.get('error') == 'score'
        check(same, f"inputs played on another seed are judged on the server's seed (server {body.get('score') or body.get('error')}, local replay {local})")

        token, seed, run, t0 = honest_run()
        check(len(run['chunks']) >= 2, 'bot game spans two chunks')
        status, body = stream('ost', token, run['chunks'][:-1], t0=t0)
        status, body = submit('ost', token)
        check(status == 400 and body.get('error') == 'score', f'game over claimed before it happened refused ({status} {body})')

        token, seed, run, t0 = honest_run()
        status, body = stream('ost', token, run['chunks'][:-1], t0=t0, done=False)
        status, body = submit('ost', token)
        check(body.get('error') == 'unfinished', f'submit before game over refused ({status} {body})')
        status, body = chunk('ost', token, len(run['chunks']) + 3, run['chunks'][-1])
        check(body.get('error') == 'seq', f'gap in chunks refused ({status} {body})')

        token, seed = start('ost')
        forged = token[:-1] + ('0' if token[-1] != '0' else '1')
        status, body = chunk('ost', forged, 0, {'end': 10, 'ev': []})
        check(body.get('error') == 'token', f'forged token refused ({status} {body})')
        status, body = chunk('fang', token, 0, {'end': 10, 'ev': []})
        check(body.get('error') == 'token', f'token for another game refused ({status} {body})')
        status, body = post({'action': 'chunk', 'game': 'ost', 'token': token, 'seq': 0, 'end': 10, 'ev': [], 'head': {'v': 0, 'w': 390, 'h': 844, 'top': 64}})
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
        status, body = post({'action': 'submit', 'game': 'ost', 'token': 'abc.123.def', 'name': 'KAT', 'score': 50})
        check(status == 400 and body.get('error') == 'token', f'old style submit refused ({status} {body})')
        status, body = submit('ost', token, 'FUK')
        check(body.get('error') == 'name', f'blocked name refused before the replay ({status} {body})')
    finally:
        server.terminate()
    print(f'{len(failures)} failures' if failures else 'all api checks pass')
    sys.exit(1 if failures else 0)


main()
