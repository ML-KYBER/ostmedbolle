import json
import os
import pathlib
import random
import re
import signal
import sqlite3
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from collections.abc import Callable
from typing import Optional

ROOT = pathlib.Path(__file__).resolve().parents[2]
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8895
BASE = f'http://127.0.0.1:{PORT}'
API = f'{BASE}/api/score.php'
ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
YEAR = 366 * 86400
failures = []
passed = []


def check(ok: bool, label: str) -> None:
    print(('ok   ' if ok else 'FAIL ') + label)
    (passed if ok else failures).append(label)


def post(body: dict) -> tuple:
    req = urllib.request.Request(
        API,
        data=json.dumps(body).encode(),
        method='POST',
        headers={'Content-Type': 'application/json', 'Origin': BASE},
    )
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b'{}')


def board(game: str = 'ost') -> dict:
    with urllib.request.urlopen(f'{API}?g={game}') as r:
        return json.loads(r.read())


def new_key() -> str:
    return ''.join(random.choice(ALPHABET) for _ in range(16))


def runs(count: int, game: str = 'ost') -> list:
    ready = []
    while len(ready) < count:
        status, body = post({'action': 'start', 'game': game})
        out = subprocess.run(
            [
                'node',
                ROOT / 'tests' / 'support' / 'play-game.mjs',
                game,
                str(body['seed']),
                'quick',
            ],
            capture_output=True,
            check=True,
        )
        run = json.loads(out.stdout)
        if run['over'] and run['score'] >= 1:
            ready.append((body['token'], run, time.time()))
    time.sleep(max(0, max(t0 + r['end'] / 240 for _, r, t0 in ready) - time.time() + 0.3))
    for token, run, _ in ready:
        for seq, c in enumerate(run['chunks']):
            body = {
                'action': 'chunk',
                'game': game,
                'token': token,
                'seq': seq,
                'end': c['end'],
                'ev': c['ev'],
            }
            if seq == 0:
                body['head'] = {'v': 1, 'w': 390, 'h': 844, 'top': 64}
            if seq == len(run['chunks']) - 1:
                body['done'] = 1
            status, answer = post(body)
            assert status == 200, answer
    return [(token, run['score']) for token, run, _ in ready]


def submit(token: str, name: object, kode: object, game: str = 'ost', **extra: dict) -> tuple:
    return post(
        {'action': 'submit', 'game': game, 'token': token, 'name': name, 'kode': kode, **extra}
    )


def err(answer: tuple) -> str:
    return answer[1].get('error')


def sql(data: str, query: str, *args: tuple) -> list:
    db = sqlite3.connect(pathlib.Path(data) / 'navne.sqlite', timeout=5)
    try:
        with db:
            return db.execute(query, args).fetchall()
    finally:
        db.close()


def scores(data: str, edit: Optional[Callable] = None) -> dict:
    path = pathlib.Path(data) / 'scores.json'
    with path.open(encoding='utf-8') as f:
        db = json.load(f)
    if edit:
        edit(db)
        with path.open('w', encoding='utf-8') as f:
            json.dump(db, f, ensure_ascii=False)
    return db


def age(data: str, name: str) -> None:
    sql(
        data,
        'UPDATE navne SET sidst = sidst - ?, oprettet = oprettet - ? WHERE navn = ?',
        YEAR,
        YEAR,
        name,
    )

    def older(db: dict) -> None:
        for r in db['e_ost']:
            if r['n'] == name:
                r['t'] -= YEAR

    scores(data, older)


def tool(data: str, *args: tuple) -> tuple:
    out = subprocess.run(
        ['php', ROOT / 'tools' / 'navne.php', *args],
        env={**os.environ, 'BMO_DATA': data},
        capture_output=True,
        text=True,
    )
    return out.returncode, out.stdout + out.stderr


def names_shown(game: str = 'ost') -> tuple:
    b = board(game)
    return [r['n'] for r in b['day']], [r['n'] for r in b['all']]


def vectors() -> None:
    code = (
        'require $argv[1]; $v = json_decode(file_get_contents($argv[2]), true); $o = [];'
        'foreach ($v["fold"] as [$i, $e]) { $o[] = name_fold($i) === $e; }'
        'foreach ($v["valid"] as [$i, $e]) { $o[] = (name_clean($i) !== null) === $e; }'
        'echo json_encode($o);'
    )
    out = subprocess.run(
        [
            'php',
            '-r',
            code,
            ROOT / 'site' / 'api' / 'lib' / 'name-rules.php',
            ROOT / 'tests' / 'fixtures' / 'name-rules.json',
        ],
        capture_output=True,
        text=True,
    )
    results = json.loads(out.stdout)
    check(
        results and all(results),
        f'php fold and validation match tests/navn-vektorer.json '
        f'({sum(results)} of {len(results)})',
    )


def formats() -> None:
    status, token_body = post({'action': 'start', 'game': 'ost'})
    token = token_body['token']
    k = new_key()
    for name in [
        'FUK',
        'fuck1',
        'Sh1t',
        'F-U-C-K',
        'admin',
        'Adm1n',
        'BMO',
        'b-mo',
        'Bolle',
        'OST',
        'Nazi',
        'Hitler88',
        'Neger',
        'p0rno',
    ]:
        check(err(submit(token, name, k)) == 'name', f'blocked or reserved name {name!r} refused')
    for name in [
        'ab',
        'abcdefghijklm',
        ' abc',
        'abc ',
        'a b c',
        'a--b',
        '-abc',
        'ab_c',
        'Ost \U0001f9c0',
        123,
        None,
    ]:
        check(err(submit(token, name, k)) == 'name', f'malformed name {name!r} refused')
    for name in [
        'Lasse',
        'Pikachu',
        'Bollefan',
        'Ostemad',
        'Æble',
        'Über',
        'René',
        'Bo Bo',
        'x1-2',
        'ＡＢＣ',
    ]:
        check(
            err(submit(token, name, 'X')) == 'kode', f'allowed name {name!r} passes the name check'
        )
    for kode in [None, '', 'ABCD', 'ABCDEFGHIJKLMNOP', 'ABCDEFGHJKLMNPQ0', 12345]:
        check(err(submit(token, 'Gyldig', kode)) == 'kode', f'malformed key {kode!r} refused')
    forged = token[:-1] + ('0' if token[-1] != '0' else '1')
    check(
        err(submit(forged, 'Gyldig', k)) == 'token',
        'forged token refused before the name is looked at',
    )


def main() -> None:
    data = tempfile.mkdtemp(prefix='navne-', dir=os.environ.get('BMO_SCRATCH') or None)
    today = time.strftime('%Y-%m-%d')
    with (pathlib.Path(data) / 'scores.json').open('w', encoding='utf-8') as f:
        json.dump(
            {
                'e_ost': [
                    {'n': 'ABC', 's': 3, 'd': today, 't': int(time.time()) - 100},
                    {'n': 'ZZT', 's': 2, 'd': '2025-01-01', 't': int(time.time()) - YEAR},
                ],
                'rl': {},
            },
            f,
        )
    server = subprocess.Popen(
        ['php', '-S', f'127.0.0.1:{PORT}', '-t', ROOT / 'site'],
        env={**os.environ, 'BMO_DATA': data, 'PHP_CLI_SERVER_WORKERS': '4'},
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
    )
    time.sleep(0.8)
    try:
        vectors()
        formats()
        key_a, key_b, key_c, key_d, key_e, key_f, key_g = (new_key() for _ in range(7))
        r = runs(12)

        s = submit(r[0][0], 'Kaj', key_a, score=999999)
        check(
            s[0] == 200 and s[1].get('score') == r[0][1],
            f'first save claims Kaj with the replayed score, sent score ignored ({s})',
        )
        check('Kaj' in names_shown()[0], 'the board shows Kaj as typed')
        check(err(submit(r[0][0], 'Kaj', key_a)) == 'token', 'the same run cannot be saved twice')
        for name in ['KAJ', 'kaj', 'Ka-j', 'ka j']:
            check(
                err(submit(r[1][0], name, key_b)) == 'optaget',
                f'a second browser gets optaget for {name!r}',
            )
        s = submit(r[1][0], 'Bo-Bo', key_b)
        check(
            s[0] == 200,
            f'the refused run is still usable for another name ({s[0]} {s[1].get("error")})',
        )

        check(submit(r[2][0], 'Olle', key_a)[0] == 200, 'Olle claimed as the second name')
        for name in ['0lle', 'OL1E', 'o11e']:
            check(err(submit(r[3][0], name, key_b)) == 'optaget', f'look-alike {name!r} is optaget')
        check(submit(r[3][0], 'Tobi', key_a)[0] == 200, 'Tobi claimed as the third name')
        check(
            err(submit(r[4][0], 'Fire', key_a)) == 'graense', 'a fourth name for one key is graense'
        )
        s = submit(r[4][0], 'kaj', key_a.lower()[:4] + '-' + key_a[4:])
        check(
            s[0] == 200 and s[1].get('rank') is not None,
            f'an own name saves again with the key in another form, '
            f'run kept after graense ({s[0]})',
        )
        check(
            'kaj' in names_shown()[0] and 'Kaj' not in names_shown()[0],
            'the owner may change the case of the shown name',
        )

        check('ABC' in names_shown()[0], 'an old name with no owner shows as saved')
        check(submit(r[5][0], 'abc', key_c)[0] == 200, 'an old name on the board is free to claim')
        day, _ = names_shown()
        check(
            'abc' in day and 'ABC' not in day and day.count('abc') == 1,
            f'the old entries now show under the owner, once ({day})',
        )
        check(
            err(submit(r[6][0], 'ABC', key_d)) == 'optaget',
            'and the old name is then optaget for others',
        )

        k = post({'action': 'navne', 'kode': key_a})
        check(
            k == (200, {'navne': ['kaj', 'Olle', 'Tobi']}),
            f'recovery with the key returns its three names ({k})',
        )
        k = post(
            {'action': 'navne', 'kode': '-'.join(key_a[i : i + 4] for i in range(0, 16, 4)).lower()}
        )
        check(
            k[0] == 200 and len(k[1]['navne']) == 3,
            'recovery accepts the key as shown, in lower case',
        )
        wrong_before = sql(data, 'SELECT COUNT(*) FROM fejl')[0][0]
        p = post({'action': 'plads', 'navne': ['Kaj', 'Olle'], 'game': 'ost'})
        mine = {e['n']: e for e in p[1].get('plads', [])}
        check(
            p[0] == 200 and list(mine) == ['Kaj', 'Olle'],
            f'plads answers one entry per name asked ({p})',
        )
        check(
            mine['Kaj']['day']['rank'] >= 1 and mine['Kaj']['all']['s'] >= 1,
            'plads gives rank and score for a name on the list',
        )
        p = post({'action': 'plads', 'navne': ['KAJ', 'Ka-j', '0lle'], 'game': 'ost'})
        check(
            p[0] == 200 and [e['n'] for e in p[1]['plads']] == ['KAJ', '0lle'],
            f'plads folds names and answers a look-alike once ({p})',
        )
        p = post({'action': 'plads', 'navne': ['Kaj'], 'game': 'fang'})
        check(
            p[0] == 200 and all(e['day'] is None and e['all'] is None for e in p[1]['plads']),
            'plads in a game with no score gives null',
        )
        p = post({'action': 'plads', 'navne': ['Zzzzz', 'Kaj'], 'game': 'ost'})
        check(
            p[0] == 200
            and p[1]['plads'][0] == {'n': 'Zzzzz', 'day': None, 'all': None}
            and p[1]['plads'][1]['day'] is not None,
            f'an unknown name gives null, not an error ({p})',
        )
        p = post({'action': 'plads', 'navne': ['Kaj'], 'kode': new_key(), 'game': 'ost'})
        check(
            p[0] == 200 and p[1]['plads'][0]['day'] is not None,
            'a key in the request is not needed and is ignored',
        )
        for bad in [None, [], 'Kaj', ['Kaj', 'Olle', 'Tobi', 'Fire'], {'a': 'Kaj'}]:
            check(
                err(post({'action': 'plads', 'navne': bad, 'game': 'ost'})) == 'input',
                f'plads with navne {bad!r} is input',
            )
        for bad in ['ab', 'a' * 13, 'a b c', 'ab\n', 5]:
            check(
                err(post({'action': 'plads', 'navne': ['Kaj', bad], 'game': 'ost'})) == 'name',
                f'plads with the name {bad!r} is name',
            )
        check(
            err(post({'action': 'plads', 'game': 'ost'})) == 'input', 'plads without navne is input'
        )
        for _ in range(12):
            post({'action': 'plads', 'navne': ['Kaj'], 'game': 'ost'})
        check(
            sql(data, 'SELECT COUNT(*) FROM fejl')[0][0] == wrong_before,
            'plads never writes to the wrong-key counter',
        )

        check(
            err(post({'action': 'slip', 'kode': key_b, 'navn': 'Kaj'})) == 'kode',
            'a key cannot delete a name it does not own',
        )
        s = post({'action': 'slip', 'kode': key_b, 'navn': 'bobo'})
        check(s == (200, {'ok': True, 'navne': []}), f'slip deletes the own name in one step ({s})')
        check(
            not sql(data, "SELECT 1 FROM navne WHERE fold = 'bobo'"),
            'the name and its key hash are gone',
        )
        check(not any(x['n'] == 'Bo-Bo' for x in scores(data)['e_ost']), 'and its scores are gone')
        check(err(post({'action': 'navne', 'kode': key_b})) == 'kode', 'the key then owns nothing')

        results = {}

        def race(key: str, token: str) -> None:
            results[key] = submit(token, 'Duel', key)

        threads = [
            threading.Thread(target=race, args=(key_e, r[7][0])),
            threading.Thread(target=race, args=(key_f, r[8][0])),
        ]
        [t.start() for t in threads]
        [t.join() for t in threads]
        codes = sorted(v[0] for v in results.values())
        check(codes == [200, 400], f'two browsers saving one new name at once: one wins ({codes})')
        loser = key_e if results[key_e][0] == 400 else key_f
        token = r[7][0] if loser == key_e else r[8][0]
        check(
            err(results[loser]) == 'optaget' and submit(token, 'Duel2', loser)[0] == 200,
            'the loser gets optaget and its run is released',
        )

        sql(data, 'UPDATE nye SET antal = 20')
        check(
            submit(r[9][0], 'Nyt', key_g)[0] == 429,
            '21 new names from one network in a day is rate',
        )
        check(
            submit(r[9][0], 'Kaj', key_a)[0] == 200,
            'an own name still saves, and the run was not used up',
        )
        sql(data, 'UPDATE nye SET antal = 0')

        sql(data, 'DELETE FROM fejl')
        wrong = [err(post({'action': 'navne', 'kode': new_key()})) for _ in range(10)]
        check(wrong == ['kode'] * 10, 'ten wrong keys answer kode')
        check(
            post({'action': 'navne', 'kode': new_key()})[0] == 429
            and post({'action': 'navne', 'kode': key_a})[0] == 429,
            'the eleventh try waits, even with a right key',
        )
        check(
            post({'action': 'plads', 'navne': ['Kaj'], 'game': 'ost'})[0] == 200,
            'plads still answers while keys are rate limited',
        )
        sql(data, 'DELETE FROM fejl')

        sql(
            data,
            'INSERT INTO fejl (net, t) VALUES (?, ?), (?, ?)',
            'old',
            int(time.time()) - 700,
            'new',
            int(time.time()) - 5,
        )
        age(data, 'Olle')
        code, out = tool(data, 'expire')
        check(
            code == 0 and 'udløbet: 1' in out,
            f'the expiry job removes a name idle for 12 months ({out.strip()})',
        )
        check(
            not sql(data, "SELECT 1 FROM navne WHERE fold = 'olle'"),
            'the idle name and its hash are deleted',
        )
        check(
            [n for (n,) in sql(data, 'SELECT net FROM fejl')] == ['new'],
            'the expiry job drops wrong-key rows older than the window',
        )
        left = [x['n'] for x in scores(data)['e_ost']]
        check(
            'Olle' not in left and 'ZZT' not in left and 'kaj' in left,
            'its old scores and old unowned scores go, active names stay',
        )
        age(data, 'Tobi')
        sql(data, "UPDATE drift SET v = '2000-01-01'")
        check(
            submit(r[10][0], 'Kaj', key_a)[0] == 200
            and not sql(data, "SELECT 1 FROM navne WHERE fold = 'tobl'"),
            'a save runs the expiry once a day',
        )
        check(submit(r[11][0], 'Tobi', key_g)[0] == 200, 'an expired name is free again')

        total = sql(data, 'SELECT COUNT(*) FROM navne')[0][0]
        for med in ['junk', key_c, None, 5]:
            j = post({'action': 'navne', 'kode': key_c, 'med': med})
            check(
                j == (200, {'navne': ['abc']}), f'recovery with med {med!r} changes nothing ({j})'
            )
        check(
            err(post({'action': 'navne', 'kode': new_key(), 'med': key_a})) == 'kode'
            and post({'action': 'navne', 'kode': key_a}) == (200, {'navne': ['Kaj']}),
            'a wrong code moves no names',
        )
        j = post({'action': 'navne', 'kode': key_c, 'med': key_a})
        check(
            j == (200, {'navne': ['Kaj', 'abc']}) or j == (200, {'navne': ['abc', 'Kaj']}),
            f'recovery in a browser with its own name gathers both under the typed code ({j})',
        )
        check(
            err(post({'action': 'navne', 'kode': key_a})) == 'kode'
            and sql(data, 'SELECT COUNT(*) FROM navne')[0][0] == total,
            'the other code then owns nothing, and no name is lost',
        )
        sql(
            data,
            'INSERT INTO navne (fold, navn, kode, oprettet, sidst) '
            "SELECT 'ekstra', 'Ekstra', kode, oprettet, sidst FROM navne WHERE fold = 'abc'",
        )
        check(
            err(post({'action': 'navne', 'kode': key_c, 'med': key_g})) == 'graense',
            'more than three names together is graense',
        )
        check(
            'Tobi' in post({'action': 'navne', 'kode': key_g})[1]['navne']
            and len(post({'action': 'navne', 'kode': key_c})[1]['navne']) == 3,
            'and then nothing is moved',
        )
        sql(data, "DELETE FROM navne WHERE fold = 'ekstra'")

        raw = b''.join(
            f.read_bytes()
            for f in pathlib.Path(data).iterdir()
            if f.name.startswith('navne.sqlite')
        )
        cols = [c[1] for c in sql(data, 'PRAGMA table_info(navne)')]
        check(
            cols == ['id', 'fold', 'navn', 'kode', 'oprettet', 'sidst'],
            f'the name table holds name, key hash and dates only ({cols})',
        )
        check(
            all(k.encode() not in raw for k in (key_a, key_b, key_c, key_d, key_e, key_f, key_g))
            and b'127.0.0.1' not in raw,
            'no key and no address in the file',
        )
        check(
            all(len(h) == 64 for (h,) in sql(data, 'SELECT kode FROM navne')),
            'keys are stored as 64 character hashes',
        )

        code, out = tool(data, 'list')
        check(
            code == 0 and 'kaj' in out.lower() and not re.search(r'[0-9a-f]{32}', out),
            'the tool lists names without hashes',
        )
        code, out = tool(data, 'rename', 'abc', 'Abcd')
        check(
            code == 0 and 'Abcd' in names_shown()[0],
            f'the tool renames a name and its scores ({out.strip()})',
        )
        code, out = tool(data, 'free', 'Abcd')
        check(
            code == 0
            and 'Abcd' in names_shown()[0]
            and not sql(data, "SELECT 1 FROM navne WHERE fold = 'abcd'"),
            'the tool frees a name, its scores stay',
        )
        code, out = tool(data, 'remove', 'Kaj')
        check(
            code == 0 and not any(x['n'].lower() == 'kaj' for x in scores(data)['e_ost']),
            'the tool removes a name and its scores',
        )
        check(tool(data, 'remove', 'Ingen')[0] == 1, 'the tool refuses an unknown name')
    finally:
        os.killpg(server.pid, signal.SIGTERM)
        server.wait()
    print(f'ok {len(passed)}, fail {len(failures)}')
    sys.exit(1 if failures else 0)


main()
