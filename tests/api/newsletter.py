import base64
import contextlib
import hashlib
import json
import os
import pathlib
import re
import signal
import socket
import sqlite3
import ssl
import stat
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.request
from typing import Optional

ROOT = pathlib.Path(__file__).parents[2]
EMNE = 'Du står på listen. Nyhedsbrevet er i ovnen.'
ok = fail = 0
server = None
PORT = 0
DATA = None
POOL = []
FORSKYD = 0
GAMMEL = 'test-gammel@example.dk'


def url() -> str:
    return f'http://127.0.0.1:{PORT}/api/nyhedsbrev.php'


def op(forskyd: int, nede: bool = False, smtp: str = '') -> None:
    global server, PORT, FORSKYD
    ned()
    FORSKYD = forskyd
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        PORT = s.getsockname()[1]
    env = dict(
        os.environ,
        BMO_DATA=str(DATA),
        BMO_FORSKYD=str(int(forskyd)),
        BMO_POST_NEDE='1' if nede else '0',
        BMO_SMTP_TEST=smtp,
        PHP_CLI_SERVER_WORKERS='4',
    )
    server = subprocess.Popen(
        ['php', '-S', f'127.0.0.1:{PORT}', '-t', str(ROOT / 'site')],
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
    )
    for _ in range(50):
        try:
            socket.create_connection(('127.0.0.1', PORT), timeout=0.2).close()
            return
        except OSError:
            time.sleep(0.1)


def ned() -> None:
    global server
    if server:
        os.killpg(server.pid, signal.SIGTERM)
        server.wait()
        time.sleep(0.3)
        server = None


def req(
    method: str = 'POST',
    body: Optional[dict] = None,
    raw: Optional[bytes] = None,
    headers: Optional[dict] = None,
) -> tuple:
    h = {'Content-Type': 'application/json', 'Origin': f'http://127.0.0.1:{PORT}'}
    h.update(headers or {})
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    r = urllib.request.Request(
        url(), data=data, method=method, headers={k: v for k, v in h.items() if v is not None}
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


def check(name: str, cond: object, info: object = '') -> None:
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
    POOL.clear()
    while len(POOL) < n:
        s, j = req(body={'action': 'start'})
        POOL.append((j['c'], solve(j['c'], j['bits'])))


def tilmeld(
    email: str, ja: object = True, bevis: Optional[tuple] = None, navn: object = 'Frida'
) -> tuple:
    c, n = bevis or POOL.pop(0)
    body = {'action': 'tilmeld', 'email': email, 'ja': ja, 'c': c, 'n': n}
    if navn is not None:
        body['navn'] = navn
    return req(body=body)


def gammel_liste() -> None:
    db = sqlite3.connect(DATA / 'nyhed.sqlite')
    db.executescript(
        'CREATE TABLE tilmeldt (noegle TEXT PRIMARY KEY, '
        'email TEXT NOT NULL, tid INTEGER NOT NULL, '
        'samtykke TEXT NOT NULL, '
        'kode TEXT NOT NULL UNIQUE, sendt INTEGER NOT NULL); '
        ''
        'CREATE TABLE brugt (nonce TEXT PRIMARY KEY, t INTEGER NOT NULL); '
        'CREATE TABLE rl (ip TEXT NOT NULL, t INTEGER NOT NULL); CREATE INDEX rl_ip ON rl (ip, t); '
        'PRAGMA user_version = 1;'
    )
    db.execute(
        'INSERT INTO tilmeldt VALUES (?, ?, ?, ?, ?, ?)',
        (GAMMEL, GAMMEL, 1764800000, '2026-12-04', 'f' * 48, 1764800000),
    )
    db.commit()
    db.close()


def afmeld(kode: str) -> tuple:
    return req(body={'action': 'afmeld', 'kode': kode})


def raekker() -> list:
    if not (DATA / 'nyhed.sqlite').exists():
        return []
    db = sqlite3.connect(DATA / 'nyhed.sqlite')
    try:
        return db.execute(
            'SELECT noegle, email, tid, samtykke, kode, sendt FROM tilmeldt '
            'WHERE noegle != ? ORDER BY tid, noegle',
            (GAMMEL,),
        ).fetchall()
    finally:
        db.close()


def breve() -> list:
    mappe = DATA / 'post'
    return sorted(mappe.glob('*.eml')) if mappe.is_dir() else []


def laes(besked: str) -> tuple:
    hoved, krop = besked.split('\r\n\r\n', 1)
    felter = dict(line.split(': ', 1) for line in hoved.split('\r\n'))
    graense = re.search(r'boundary="([^"]+)"', felter['Content-Type']).group(1)
    dele = [d for d in krop.split('--' + graense) if d.strip() not in ('', '--')]
    ud = {}
    for d in dele:
        h, b = d.strip('\r\n').split('\r\n\r\n', 1)
        ud[re.search(r'Content-Type: ([^;]+)', h).group(1)] = base64.b64decode(b).decode()
    return felter, ud


def cert(mappe: pathlib.Path, navn: str) -> tuple:
    cnf = mappe / f'{navn}.cnf'
    cnf.write_text(
        '[req]\ndistinguished_name = dn\nx509_extensions = v3\nprompt = no\n'
        '[dn]\nCN = 127.0.0.1\n'
        '[v3]\nsubjectAltName = IP:127.0.0.1\nbasicConstraints = CA:TRUE\n'
    )
    subprocess.run(
        [
            'openssl',
            'req',
            '-x509',
            '-newkey',
            'rsa:2048',
            '-nodes',
            '-keyout',
            str(mappe / f'{navn}.key'),
            '-out',
            str(mappe / f'{navn}.pem'),
            '-days',
            '2',
            '-config',
            str(cnf),
        ],
        check=True,
        capture_output=True,
    )
    return mappe / f'{navn}.pem', mappe / f'{navn}.key'


class Posthus(threading.Thread):
    def __init__(self, pem: pathlib.Path, key: pathlib.Path, kode: str) -> None:
        super().__init__(daemon=True)
        self.ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        self.ctx.load_cert_chain(pem, key)
        self.kode = kode
        self.sock = socket.socket()
        self.sock.bind(('127.0.0.1', 0))
        self.sock.listen(5)
        self.port = self.sock.getsockname()[1]
        self.set = []
        self.start()

    def stop(self) -> None:
        self.sock.close()

    def run(self) -> None:
        while True:
            try:
                conn, _ = self.sock.accept()
            except OSError:
                return
            s = {'tls': False, 'bruger': None, 'ind': False, 'fra': None, 'til': None, 'data': None}
            self.set.append(s)
            with contextlib.suppress(Exception):
                self.tal(conn, s)

    def tal(self, conn: socket.socket, s: dict) -> None:
        f = conn.makefile('rwb')

        def sig(tekst: str) -> None:
            f.write(tekst.encode() + b'\r\n')
            f.flush()

        sig('220 test ready')
        while True:
            linje = f.readline()
            if not linje:
                return
            k = linje.decode().strip()
            stor = k.upper()
            if stor.startswith('EHLO'):
                sig('250-test')
                sig('250 AUTH PLAIN LOGIN')
            elif stor == 'STARTTLS':
                sig('220 go')
                conn = self.ctx.wrap_socket(conn, server_side=True)
                f = conn.makefile('rwb')
                s['tls'] = True
            elif stor == 'AUTH LOGIN':
                sig('334 VXNlcm5hbWU6')
                s['bruger'] = base64.b64decode(f.readline().strip()).decode()
                sig('334 UGFzc3dvcmQ6')
                s['ind'] = s['tls'] and base64.b64decode(f.readline().strip()).decode() == self.kode
                sig('235 ok' if s['ind'] else '535 nej')
            elif stor.startswith('MAIL FROM:'):
                s['fra'] = k[10:]
                sig('250 ok' if s['ind'] else '530 login')
            elif stor.startswith('RCPT TO:'):
                s['til'] = k[8:]
                sig('250 ok')
            elif stor == 'DATA':
                sig('354 send')
                linjer = []
                while True:
                    d = f.readline()
                    if d in (b'.\r\n', b''):
                        break
                    linjer.append(d)
                s['data'] = b''.join(linjer).decode()
                sig('250 queued')
            elif stor == 'QUIT':
                sig('221 bye')
                conn.close()
                return
            else:
                sig('500 hvad')


def posthus_run() -> None:
    with tempfile.TemporaryDirectory() as cm:
        cm = pathlib.Path(cm)
        pem, key = cert(cm, 'a')
        fremmed, _ = cert(cm, 'b')
        hus = Posthus(pem, key, 'hemmelig')
        konto = DATA / 'smtp.json'
        rigtig = json.dumps(
            {
                'vaert': f'127.0.0.1:{hus.port}',
                'bruger': 'kontakt@ostmedbolle.dk',
                'kode': 'hemmelig',
            }
        )
        konto.write_text(rigtig)
        op(200000)
        fyld(7)
        op(200010, smtp=f'|{pem}')
        foer = len(breve())
        s, j = tilmeld('test-e@example.dk')
        r = [x for x in raekker() if x[0] == 'test-e@example.dk']
        m = hus.set[-1] if hus.set else {}
        check(
            'smtp: a signup goes out through the mail server',
            s == 200 and j == {'ok': True} and m.get('data') is not None,
            (s, j, m),
        )
        check(
            'smtp: the login happens inside TLS with the mailbox',
            m.get('tls') and m.get('ind') and m.get('bruger') == 'kontakt@ostmedbolle.dk',
            m,
        )
        check(
            'smtp: the envelope is from the site to the address',
            m.get('fra') == '<kontakt@ostmedbolle.dk>' and m.get('til') == '<test-e@example.dk>',
            m,
        )
        if m.get('data'):
            felter, dele = laes(m['data'])
            check(
                'smtp: the message has a date and an id',
                re.match(r'\w{3}, \d', felter.get('Date', ''))
                and re.fullmatch(r'<[0-9a-f]{32}@ostmedbolle\.dk>', felter.get('Message-ID', '')),
                felter,
            )
            check(
                'smtp: to, from and subject are set',
                felter.get('To') == 'test-e@example.dk'
                and felter.get('From') == 'ostmedbolle.dk <kontakt@ostmedbolle.dk>'
                and base64.b64decode(felter['Subject'][10:-2]).decode() == EMNE,
                felter,
            )
            check(
                "smtp: both parts carry this address's unsubscribe link",
                len(r) == 1
                and all(f'https://ostmedbolle.dk/#afmeld={r[0][4]}' in d for d in dele.values())
                and set(dele) == {'text/plain', 'text/html'},
                list(dele),
            )
        check('smtp: nothing lands in the local test folder', len(breve()) == foer, len(breve()))

        konto.write_text(
            json.dumps(
                {
                    'vaert': f'127.0.0.1:{hus.port}',
                    'bruger': 'kontakt@ostmedbolle.dk',
                    'kode': 'forkert',
                }
            )
        )
        s, j = tilmeld('test-f@example.dk')
        r = [x for x in raekker() if x[0] == 'test-f@example.dk']
        check(
            'smtp: a refused login signs up and says the mail did not go',
            s == 200 and j == {'ok': True, 'post': False} and hus.set[-1]['data'] is None,
            (s, j),
        )
        check('smtp: and marks the address for a new try', len(r) == 1 and r[0][5] == 0, r)

        antal = len(hus.set)
        for navn, tekst in [
            (
                'without a host',
                json.dumps({'bruger': 'kontakt@ostmedbolle.dk', 'kode': 'hemmelig'}),
            ),
            ('that is broken', '{'),
            ('that is missing', None),
        ]:
            if tekst is None:
                konto.unlink()
            else:
                konto.write_text(tekst)
            db = sqlite3.connect(DATA / 'nyhed.sqlite')
            db.execute("DELETE FROM tilmeldt WHERE noegle = 'test-g@example.dk'")
            db.commit()
            db.close()
            s, j = tilmeld('test-g@example.dk')
            check(
                f'smtp: with an account {navn} the mail counts as not sent',
                s == 200 and j == {'ok': True, 'post': False} and len(hus.set) == antal,
                (s, j),
            )

        konto.write_text(rigtig)
        op(200010, smtp=f'|{fremmed}')
        antal = len(hus.set)
        s, j = tilmeld('test-g@example.dk')
        check(
            'smtp: a server with a certificate we do not trust gets no login',
            s == 200
            and j == {'ok': True, 'post': False}
            and all(x['bruger'] is None for x in hus.set[antal:]),
            (s, j, hus.set[antal:]),
        )

        hus.stop()
        op(200010, smtp=f'|{pem}')
        s, j = tilmeld('test-h@example.dk')
        check(
            'smtp: an unreachable server still signs up and says so',
            s == 200 and j == {'ok': True, 'post': False},
            (s, j),
        )


def run() -> None:
    gammel_liste()
    op(0)
    s, j = req(method='GET')
    check('GET is refused', s == 405, (s, j))
    s, j = req(body={'action': 'start'}, headers={'Origin': 'https://evil.example'})
    check('a foreign origin is refused', s == 403, (s, j))
    s, j = req(body={'action': 'start'}, headers={'Sec-Fetch-Site': 'cross-site'})
    check('a cross-site fetch is refused', s == 403, (s, j))
    s, j = req(raw=b'action=start', headers={'Content-Type': 'application/x-www-form-urlencoded'})
    check('a form post is refused', s == 403, (s, j))
    s, j = req(raw=b'{"action":"start","x":"' + b'a' * 5000 + b'"}')
    check('an oversized body is refused', s == 400, (s, j))
    s, j = req(body={'action': 'andet'})
    check('an unknown action is refused', s == 400 and j.get('error') == 'input', (s, j))
    s, j = req(body={'action': 'start'})
    check(
        'start hands out a challenge',
        s == 200 and j.get('bits') == 18 and j.get('c', '').startswith('v1.'),
        (s, j),
    )
    fyld(11)
    s, j = tilmeld('test-a@example.dk', bevis=POOL[0])
    check(
        'a proof younger than four seconds is refused', s == 400 and j.get('error') == 'tid', (s, j)
    )
    check('nothing is stored before a valid signup', raekker() == [], '')

    op(10)
    s, j = tilmeld('ikke-en-adresse', bevis=POOL[0])
    check('a bad address is refused', s == 400 and j.get('error') == 'input', (s, j))
    s, j = tilmeld('test-a@example.dk', ja=False, bevis=POOL[0])
    check('a signup without the yes is refused', s == 400 and j.get('error') == 'input', (s, j))
    s, j = tilmeld('test-a@example.dk', ja='true', bevis=POOL[0])
    check('the yes must be a real true', s == 400 and j.get('error') == 'input', (s, j))
    s, j = tilmeld('test-a@example.dk\r\nBcc: test-b@example.dk', bevis=POOL[0])
    check('a header injection is refused', s == 400 and j.get('error') == 'input', (s, j))
    for adresse in [
        '"a b"@example.dk',
        '"a>b"@example.dk',
        '"a\\"b"@example.dk',
        '"a"@example.dk',
        '<a@example.dk>',
        'a\tb@example.dk',
        'a@example.dk\n',
    ]:
        s, j = tilmeld(adresse, bevis=POOL[0])
        check(f'the address {adresse!r} is refused', s == 400 and j.get('error') == 'input', (s, j))
    s, j = tilmeld('a' * 250 + '@example.dk', bevis=POOL[0])
    check('an overlong address is refused', s == 400 and j.get('error') == 'input', (s, j))
    for navn, hvad in [
        (None, 'a signup without a name'),
        ('', 'an empty name'),
        ('   ', 'a name of only spaces'),
        ('R2D2', 'a name with digits'),
        ('<b>Frida</b>', 'a name with markup'),
        ('A' * 51, 'a name over 50 letters'),
        (['Frida'], 'a name that is not text'),
        ('Fri\x00da', 'a name with a null byte'),
        ('Fri\x07da', 'a name with a control character'),
        ('-Frida', 'a name that starts with a dash'),
    ]:
        s, j = tilmeld('test-a@example.dk', navn=navn, bevis=POOL[0])
        check(f'{hvad} is refused', s == 400 and j.get('error') == 'input', (s, j))
    s, j = req(
        body={'action': 'tilmeld', 'navn': 'Frida', 'email': 'test-a@example.dk', 'ja': True}
    )
    check('a signup without proof is refused', s == 400 and j.get('error') == 'token', (s, j))
    s, j = req(
        body={
            'action': 'tilmeld',
            'navn': 'Frida',
            'email': 'test-a@example.dk',
            'ja': True,
            'c': POOL[0][0],
            'n': POOL[0][1] + 1,
        }
    )
    check('a wrong answer is refused', s == 400 and j.get('error') == 'arbejde', (s, j))
    check(
        'refusals store nothing and send nothing',
        raekker() == [] and breve() == [],
        (raekker(), breve()),
    )

    brugt = POOL[0]
    s, j = tilmeld('Test-A@Example.dk', navn=' Søren \t Ærø-Ågård ')
    check('a signup is accepted', s == 200 and j == {'ok': True}, (s, j))
    db = sqlite3.connect(DATA / 'nyhed.sqlite')
    try:
        version = db.execute('PRAGMA user_version').fetchone()[0]
        gammel = db.execute(
            'SELECT email, navn FROM tilmeldt WHERE noegle = ?', (GAMMEL,)
        ).fetchone()
        ny = db.execute(
            'SELECT navn FROM tilmeldt WHERE noegle = ?', ('test-a@example.dk',)
        ).fetchone()
    finally:
        db.close()
    check(
        'the old list is upgraded in place and the old signup is kept without a name',
        version == 2 and gammel == (GAMMEL, None),
        (version, gammel),
    )
    check('the first name is stored trimmed on one line', ny == ('Søren Ærø-Ågård',), ny)
    r = raekker()
    check('one row is stored', len(r) == 1, r)
    noegle, email, tid, samtykke, kode, sendt = r[0]
    check(
        'the address is stored as typed with a lower-case key',
        email == 'Test-A@Example.dk' and noegle == 'test-a@example.dk',
        r[0],
    )
    check(
        'the consent text version and the time are stored',
        samtykke == '2026-12-05b' and abs(tid - (time.time() + FORSKYD)) < 20 and sendt == tid,
        r[0],
    )
    check('the unsubscribe code is 48 hex', re.fullmatch(r'[0-9a-f]{48}', kode) is not None, kode)
    b = breve()
    check('one mail is written', len(b) == 1, b)
    felter, dele = laes(b[0].read_bytes().decode())
    check('the mail goes to the typed address', felter['To'] == 'Test-A@Example.dk', felter['To'])
    check(
        'the sender is the site',
        felter['From'] == 'ostmedbolle.dk <kontakt@ostmedbolle.dk>'
        and felter['Reply-To'] == 'kontakt@ostmedbolle.dk',
        felter,
    )
    check(
        'the subject is one short encoded word',
        len(felter['Subject']) <= 75
        and base64.b64decode(felter['Subject'][10:-2]).decode() == EMNE,
        felter['Subject'],
    )
    check(
        'the mail has a text and an html part', set(dele) == {'text/plain', 'text/html'}, list(dele)
    )
    for navn, del_ in dele.items():
        check(f'{navn}: says they are signed up', 'Du står nu på listen' in del_, '')
        check(
            f'{navn}: says the newsletter is not connected yet',
            'ikke koblet til endnu' in del_ and 'kommer snart' in del_,
            '',
        )
        check(
            f'{navn}: carries the unsubscribe link',
            f'https://ostmedbolle.dk/#afmeld={kode}' in del_,
            '',
        )
        check(
            f'{navn}: links to the privacy policy', 'https://ostmedbolle.dk/#privatliv' in del_, ''
        )
        check(
            f'{navn}: says who sends it',
            'holdet bag ostmedbolle.dk' in del_ and 'ikke Bolle med Ost' in del_,
            '',
        )
        check(
            f'{navn}: says the first name is stored but does not carry it',
            'dit fornavn' in del_ and 'Søren' not in del_,
            '',
        )
        check(
            f'{navn}: no em dash, no dot divider',
            chr(8212) not in del_ and ' ' + chr(183) + ' ' not in del_,
            '',
        )
    check(
        'the html part loads nothing from outside',
        not re.search(r'<(img|script|link|iframe)\b', dele['text/html']),
        '',
    )
    check(
        'the database is private',
        stat.S_IMODE((DATA / 'nyhed.sqlite').stat().st_mode) == 0o600,
        oct((DATA / 'nyhed.sqlite').stat().st_mode),
    )
    check('the mail folder is private', stat.S_IMODE((DATA / 'post').stat().st_mode) == 0o700, '')

    s, j = tilmeld('test-b@example.dk', bevis=brugt)
    check('a used proof is refused', s == 400 and j.get('error') == 'token', (s, j))
    s, j = tilmeld('test-a@example.dk')
    check('the same address again answers the same', s == 200 and j == {'ok': True}, (s, j))
    check(
        'and stores and sends nothing new',
        len(raekker()) == 1 and len(breve()) == 1,
        (len(raekker()), len(breve())),
    )

    s, j = afmeld('ikke-en-kode')
    check('a malformed unsubscribe code is refused', s == 400 and j.get('error') == 'input', (s, j))
    s, j = afmeld('0' * 48)
    check('an unknown code answers ok', s == 200 and j == {'ok': True}, (s, j))
    check('and removes nobody', len(raekker()) == 1, '')

    s, j = tilmeld('test-b@example.dk')
    check(
        'a second address is accepted',
        s == 200 and len(raekker()) == 2 and len(breve()) == 2,
        (s, j),
    )
    flere = [tilmeld(f'test-{i}@example.dk')[0] for i in range(7)]
    check(
        'ten signups in an hour from one network pass',
        flere == [200] * 7 and len(raekker()) == 9,
        (flere, len(raekker())),
    )
    s, j = tilmeld('test-x@example.dk', bevis=brugt)
    check('the eleventh try is refused', s == 429 and j.get('error') == 'rate', (s, j))
    check(
        'a refused try stores nothing',
        len(raekker()) == 9 and len(breve()) == 9,
        (len(raekker()), len(breve())),
    )
    s, j = afmeld(kode)
    check(
        'unsubscribing still works when signups are limited', s == 200 and j == {'ok': True}, (s, j)
    )
    check('and the address is gone', all(x[0] != 'test-a@example.dk' for x in raekker()), raekker())
    kode_b = [x[4] for x in raekker() if x[0] == 'test-b@example.dk'][0]

    op(90000)
    fyld(5)
    op(90010)
    foer = len(breve())
    s, j = tilmeld('test-b@example.dk')
    r = [x for x in raekker() if x[0] == 'test-b@example.dk']
    check(
        'after a day the same address gets the mail again',
        s == 200 and len(breve()) == foer + 1,
        (s, j, len(breve())),
    )
    check('with the same unsubscribe code', len(r) == 1 and r[0][4] == kode_b, r)

    op(90010, nede=True)
    foer = len(breve())
    s, j = tilmeld('test-c@example.dk')
    r = [x for x in raekker() if x[0] == 'test-c@example.dk']
    check(
        'a failed mail still signs up and says so',
        s == 200 and j == {'ok': True, 'post': False},
        (s, j),
    )
    check('and is marked for a new try', len(r) == 1 and r[0][5] == 0 and len(breve()) == foer, r)
    op(90010)
    s, j = tilmeld('test-c@example.dk')
    check(
        'the next try sends the mail',
        s == 200 and j == {'ok': True} and len(breve()) == foer + 1,
        (s, j, len(breve())),
    )

    db = sqlite3.connect(DATA / 'nyhed.sqlite')
    db.executemany(
        'INSERT INTO rl (ip, t) VALUES (?, ?)',
        [(f'fyld-{i}', int(time.time() + FORSKYD)) for i in range(300)],
    )
    db.commit()
    db.close()
    foer = len(breve())
    s, j = tilmeld('test-d@example.dk')
    r = [x for x in raekker() if x[0] == 'test-d@example.dk']
    check(
        'a full day still signs up and holds the mail back',
        s == 200
        and j == {'ok': True, 'post': False}
        and len(r) == 1
        and r[0][5] == 0
        and len(breve()) == foer,
        (s, j, r),
    )
    db = sqlite3.connect(DATA / 'nyhed.sqlite')
    db.execute("DELETE FROM rl WHERE ip LIKE 'fyld-%'")
    db.commit()
    db.close()
    s, j = tilmeld('test-d@example.dk')
    check(
        'the mail goes out at the next try, when the day is over',
        s == 200 and j == {'ok': True} and len(breve()) == foer + 1,
        (s, j, len(breve())),
    )
    s, j = afmeld(kode_b)
    check(
        'but unsubscribing still works',
        s == 200 and all(x[0] != 'test-b@example.dk' for x in raekker()),
        (s, j),
    )


with tempfile.TemporaryDirectory() as mappe:
    DATA = pathlib.Path(mappe)
    try:
        run()
        posthus_run()
    finally:
        ned()
print(f'nyhed_api: {ok} passed, {fail} failed')
