import contextlib
import http.client
import json
import os
import pathlib
import shutil
import signal
import socket
import sqlite3
import subprocess
import tempfile
import time
from collections.abc import Callable
from typing import Optional

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

ROOT = pathlib.Path(__file__).resolve().parents[2]
SITE = ROOT / 'site'
FPM = '/opt/homebrew/opt/php/sbin/php-fpm'
HTTPD = '/usr/sbin/httpd'
FILES = [
    '.htaccess',
    '404.html',
    'index.html',
    *(str(f.relative_to(SITE)) for f in sorted((SITE / 'api/lib').glob('*.php'))),
    'api/stat.php',
    'api/samtykke.php',
    'kort/.htaccess',
    'kort/index.html',
    'indeks/index.html',
    'regnskab/index.html',
]

CHROME = (
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) '
    'Chrome/141.0.0.0 Safari/537.36'
)
IPHONE = (
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 '
    '(KHTML, like Gecko) '
    'Version/18.1 Mobile/15E148 Safari/604.1'
)
INSTA = (
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 '
    '(KHTML, like Gecko) '
    'Mobile/15E148 Instagram 350.0.0.31.98 '
    '(iPhone15,2; iOS 18_1; da_DK; da; scale=3.00; 1179x2556; 650000000)'
)

ok = fail = 0
PORT = 0
DATA = None
SK = X25519PrivateKey.generate()
PK = SK.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)


def check(name: str, cond: bool, info: object = '') -> None:
    global ok, fail
    if cond:
        ok += 1
    else:
        fail += 1
        print('FAIL', name, info)


def free_port() -> int:
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


def wait_port(port: int) -> bool:
    for _ in range(100):
        try:
            socket.create_connection(('127.0.0.1', port), timeout=0.2).close()
            return True
        except OSError:
            time.sleep(0.1)
    return False


def build_site(dest: pathlib.Path) -> None:
    for name in FILES:
        target = dest / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(SITE / name, target)
        if name == '.htaccess':
            text = target.read_text()
            https = (
                'RewriteCond %{HTTPS} off [OR]\nRewriteCond %{HTTP_HOST} ^www\\. [NC]\n'
                'RewriteRule ^ https://ostmedbolle.dk%{REQUEST_URI} [L,R=301]\n'
            )
            if text.count(https) != 1:
                raise SystemExit('stat_api: the HTTPS rule in .htaccess changed')
            target.write_text(text.replace(https, ''))


def start(tmp: pathlib.Path) -> list:
    global PORT
    site = tmp / 'site'
    build_site(site)
    fpm_port, PORT = free_port(), free_port()
    (tmp / 'fpm.conf').write_text(f"""[global]
pid = {tmp}/fpm.pid
error_log = {tmp}/fpm.log
daemonize = no
[www]
listen = 127.0.0.1:{fpm_port}
pm = static
pm.max_children = 4
clear_env = yes
env[BMO_DATA] = {DATA}
php_admin_flag[log_errors] = on
php_admin_value[error_log] = {tmp}/php.log
""")
    modules = [
        'mpm_prefork',
        'unixd',
        'authz_core',
        'autoindex',
        'dir',
        'mime',
        'rewrite',
        'headers',
        'proxy',
        'proxy_fcgi',
    ]
    (tmp / 'httpd.conf').write_text(
        '\n'.join(
            [
                'ServerRoot "/usr"',
                f'Listen 127.0.0.1:{PORT}',
                'ServerName 127.0.0.1',
                f'PidFile "{tmp}/httpd.pid"',
                f'DefaultRuntimeDir "{tmp}"',
                f'Mutex file:{tmp} default',
                f'ErrorLog "{tmp}/error.log"',
                'LogLevel warn',
                *[f'LoadModule {m}_module libexec/apache2/mod_{m}.so' for m in modules],
                'TypesConfig "/private/etc/apache2/mime.types"',
                f'DocumentRoot "{site}"',
                '<Directory />',
                'AllowOverride None',
                'Require all denied',
                '</Directory>',
                f'<Directory "{site}">',
                'Options FollowSymLinks Indexes',
                'AllowOverride All',
                'Require all granted',
                '</Directory>',
                'DirectoryIndex index.html',
                '<FilesMatch "\\.php$">',
                f'SetHandler "proxy:fcgi://127.0.0.1:{fpm_port}"',
                '</FilesMatch>',
                '',
            ]
        )
    )
    procs = [
        subprocess.Popen(
            [FPM, '-y', str(tmp / 'fpm.conf'), '-F'],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
        ),
        subprocess.Popen(
            [HTTPD, '-f', str(tmp / 'httpd.conf'), '-DFOREGROUND'],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
        ),
    ]
    if not (wait_port(fpm_port) and wait_port(PORT)):
        raise SystemExit('stat_api: servers did not start')
    return procs


def stop(procs: list) -> None:
    for proc in procs:
        with contextlib.suppress(ProcessLookupError):
            os.killpg(proc.pid, signal.SIGTERM)
        proc.wait(timeout=10)


def req(
    path: str, method: str = 'GET', headers: Optional[dict] = None, body: Optional[str] = None
) -> tuple:
    c = http.client.HTTPConnection('127.0.0.1', PORT, timeout=15)
    c.putrequest(method, path, skip_accept_encoding=True)
    data = body.encode() if isinstance(body, str) else body
    for k, v in (headers or {}).items():
        c.putheader(k, v)
    if data is not None:
        c.putheader('Content-Length', str(len(data)))
    c.endheaders(data)
    r = c.getresponse()
    out = r.read()
    heads = {k.lower(): v for k, v in r.getheaders()}
    c.close()
    return r.status, heads, out


def own() -> str:
    return f'http://127.0.0.1:{PORT}'


def send(
    path: str,
    payload: object,
    ua: Optional[str] = CHROME,
    extra: Optional[dict] = None,
    raw: Optional[str] = None,
) -> tuple:
    h = {
        'User-Agent': ua,
        'Content-Type': 'application/json',
        'Origin': own(),
        'Sec-Fetch-Site': 'same-origin',
        'Sec-Fetch-Mode': 'cors',
        'Sec-Fetch-Dest': 'empty',
    }
    h.update(extra or {})
    h = {k: v for k, v in h.items() if v is not None}
    return req(path, 'POST', h, raw if raw is not None else json.dumps(payload))


def beacon(payload: object, **kw: dict) -> tuple:
    return send('/api/stat.php', payload, **kw)


def db() -> sqlite3.Connection:
    return sqlite3.connect(DATA / 'stat.sqlite', timeout=5, isolation_level=None)


def counts() -> dict:
    with db() as c:
        return {
            (f, v): n
            for f, v, n in c.execute(
                'SELECT felt, vaerdi, SUM(n) FROM taeller GROUP BY felt, vaerdi'
            )
        }


def reset() -> None:
    with db() as c:
        c.execute('DELETE FROM taeller')
        c.execute('DELETE FROM minut')
        c.execute('DELETE FROM time')


def visit(side: str, kilde: str, enhed: str = 'computer', andet: Optional[str] = None) -> dict:
    out = {
        ('side', side): 1,
        ('besoeg', ''): 1,
        ('indgang', side): 1,
        ('kilde', kilde): 1,
        ('enhed', enhed): 1,
    }
    if andet:
        out[('andet', andet)] = 1
    return out


def view(side: str) -> dict:
    return {('side', side): 1}


def open_box(t: int, box: bytes, aad: Optional[str] = None) -> Optional[bytes]:
    if box[0] != 1:
        raise ValueError('version')
    epk, iv, sealed = box[1:33], box[33:45], box[45:]
    shared = SK.exchange(X25519PublicKey.from_public_bytes(epk))
    key = HKDF(hashes.SHA256(), 32, salt=epk + PK, info=b'bmo-stat/v1').derive(shared)
    return AESGCM(key).decrypt(iv, sealed, (aad or f'bmo-stat/v1|{t}').encode())


def php(code: str, *args: tuple, env: Optional[dict] = None) -> str:
    return subprocess.run(
        ['php', '-r', code, '--', *args],
        capture_output=True,
        text=True,
        env=dict(os.environ, **(env or {})),
        cwd=ROOT,
    ).stdout


def pages_static() -> None:
    for path, file in [
        ('/', 'index.html'),
        ('/kort/', 'kort/index.html'),
        ('/indeks/', 'indeks/index.html'),
        ('/regnskab/', 'regnskab/index.html'),
    ]:
        s, h, b = req(path, headers={'User-Agent': CHROME, 'Accept-Encoding': 'gzip, br'})
        check(
            f'{path} is the static file',
            s == 200
            and b == (SITE / file).read_bytes()
            and 'etag' in h
            and 'x-powered-by' not in h,
            (s, sorted(h)),
        )
    for path in [
        '/api/',
        '/api/lib/',
        '/side.php',
        *(f'/api/lib/{f.name}' for f in sorted((SITE / 'api/lib').glob('*.php'))),
        '/api/lib/http.php/x',
        '/api/stat.php/x',
        '/api/samtykke.php/x',
    ]:
        check(f'{path} is forbidden', req(path)[0] == 403, req(path)[0])


def refusals() -> None:
    for name, path, method, expect in [
        ('GET on the statistics endpoint', '/api/stat.php', 'GET', 405),
        ('GET on the consent endpoint', '/api/samtykke.php', 'GET', 405),
        ('PUT on the statistics endpoint', '/api/stat.php', 'PUT', 405),
        ('POST to the counting code', '/api/lib/statistics.php', 'POST', 405),
    ]:
        s = req(path, method, {'Content-Length': '0'})[0]
        check(f'{name} is {expect}', s == expect, s)
    reset()
    good = {'side': 'forside', 'ny': False, 'fra': ''}
    for name, extra in [
        ('a foreign origin', {'Origin': 'https://evil.example'}),
        ('a cross-site fetch', {'Sec-Fetch-Site': 'cross-site'}),
        ('text instead of JSON', {'Content-Type': 'text/plain'}),
    ]:
        check(f'{name} is 403', beacon(good, extra=extra)[0] == 403)
    for name, payload in [
        ('an empty object', {}),
        ('a list', [1]),
        ('an unknown field', {'side': 'forside', 'hvem': 'x'}),
        ('an unknown page', {'side': 'studio'}),
        ('a number as page', {'side': 7}),
        ('ny as text', {'side': 'forside', 'ny': 'ja'}),
        ('fra as a number', {'side': 'forside', 'ny': True, 'fra': 5}),
        ('fra too long', {'side': 'forside', 'ny': True, 'fra': 'a' * 254}),
        ('an unknown event', {'brug': ['klik']}),
        ('events as text', {'brug': 'kort'}),
        ('21 events', {'brug': ['kort'] * 21}),
    ]:
        check(f'{name} is 400', beacon(payload)[0] == 400, beacon(payload)[:1])
    check('broken JSON is 400', beacon(None, raw='{"side":')[0] == 400)
    check(
        'a body over 1 KB is 413',
        beacon(None, raw=json.dumps({'side': 'forside', 'fra': 'x' * 1100}))[0] == 413,
    )
    check('refused requests count nothing', counts() == {}, counts())


def counting() -> None:
    cases = [
        ('a click inside the site', {'side': 'kort', 'ny': False, 'fra': ''}, {}, view('kort')),
        (
            'a direct visit',
            {'side': 'forside', 'ny': True, 'fra': ''},
            {},
            visit('forside', 'direkte'),
        ),
        (
            'from Instagram',
            {'side': 'forside', 'ny': True, 'fra': 'l.instagram.com'},
            {},
            visit('forside', 'instagram'),
        ),
        (
            'from Google in Denmark',
            {'side': 'kort', 'ny': True, 'fra': 'www.google.dk'},
            {},
            visit('kort', 'google'),
        ),
        (
            'from Bing',
            {'side': 'forside', 'ny': True, 'fra': 'www.bing.com'},
            {},
            visit('forside', 'soeg'),
        ),
        (
            'from ChatGPT',
            {'side': 'forside', 'ny': True, 'fra': 'chatgpt.com'},
            {},
            visit('forside', 'ai'),
        ),
        (
            'from EK',
            {'side': 'forside', 'ny': True, 'fra': 'www.ek.dk'},
            {},
            visit('forside', 'ek'),
        ),
        (
            'another site keeps its host',
            {'side': 'indeks', 'ny': True, 'fra': 'www.example.org'},
            {},
            visit('indeks', 'andet', andet='example.org'),
        ),
        (
            'a lookalike is not Google',
            {'side': 'forside', 'ny': True, 'fra': 'google.dk.evil.com'},
            {},
            visit('forside', 'andet', andet='google.dk.evil.com'),
        ),
        (
            'an IP address is not kept',
            {'side': 'forside', 'ny': True, 'fra': '192.168.1.20'},
            {},
            visit('forside', 'andet', andet='ukendt'),
        ),
        (
            'localhost is not kept',
            {'side': 'forside', 'ny': True, 'fra': 'localhost'},
            {},
            visit('forside', 'andet', andet='ukendt'),
        ),
        (
            'junk is not kept',
            {'side': 'forside', 'ny': True, 'fra': 'a b/c'},
            {},
            visit('forside', 'andet', andet='ukendt'),
        ),
        (
            'a very long host is not kept',
            {'side': 'forside', 'ny': True, 'fra': 'a' * 60 + '.example.com'},
            {},
            visit('forside', 'andet', andet='ukendt'),
        ),
        (
            'our own host is not a visit',
            {'side': 'forside', 'ny': True, 'fra': '127.0.0.1'},
            {},
            view('forside'),
        ),
        (
            'the Instagram app without a referrer',
            {'side': 'wrapped', 'ny': True, 'fra': ''},
            {'User-Agent': INSTA},
            visit('wrapped', 'instagram', 'telefon'),
        ),
        (
            'an iPhone',
            {'side': 'forside', 'ny': True, 'fra': ''},
            {'User-Agent': IPHONE},
            visit('forside', 'direkte', 'telefon'),
        ),
        (
            'a phone by client hint',
            {'side': 'forside', 'ny': True, 'fra': ''},
            {'Sec-CH-UA-Mobile': '?1'},
            visit('forside', 'direkte', 'telefon'),
        ),
        (
            'events',
            {'brug': ['kort', 'spil-fang', 'spil-fang', 'sang', 'quiz', 'disco']},
            {},
            {
                ('brug', 'kort'): 1,
                ('brug', 'spil-fang'): 2,
                ('brug', 'sang'): 1,
                ('brug', 'quiz'): 1,
                ('brug', 'disco'): 1,
            },
        ),
        (
            'a view with events',
            {'side': 'kort', 'brug': ['quiz']},
            {},
            {('side', 'kort'): 1, ('brug', 'quiz'): 1},
        ),
        (
            'the sun, more bakeries and Kiosken',
            {'brug': ['sol', 'flere', 'kiosk']},
            {},
            {('brug', 'sol'): 1, ('brug', 'flere'): 1, ('brug', 'kiosk'): 1},
        ),
    ]
    for name, payload, extra, expected in cases:
        reset()
        ua = extra.pop('User-Agent', CHROME) if extra else CHROME
        s = beacon(payload, ua=ua, extra=extra)[0]
        check(f'counts {name}', s == 204 and counts() == expected, (s, counts(), expected))
    for name, ua, extra in [
        ('Global Privacy Control', CHROME, {'Sec-GPC': '1'}),
        ('Do Not Track', CHROME, {'DNT': '1'}),
        ('a script without a browser', 'curl/8.7.1', {}),
        ('a headless browser', CHROME.replace('Chrome/', 'HeadlessChrome/'), {}),
        ('no user agent', None, {}),
    ]:
        reset()
        s = beacon({'side': 'forside', 'ny': True, 'fra': ''}, ua=ua, extra=extra)[0]
        check(f'does not count {name}', s == 204 and counts() == {}, (s, counts()))
    reset()
    for i in range(25):
        beacon({'side': 'forside', 'ny': True, 'fra': f'site{i}.example'})
    beacon({'side': 'forside', 'ny': True, 'fra': 'site0.example'})
    got = {k[1]: v for k, v in counts().items() if k[0] == 'andet'}
    check(
        'at most 20 other hosts an hour, the rest as flere',
        len(got) == 21 and got.get('flere') == 5 and got.get('site0.example') == 2,
        got,
    )
    reset()
    hour = int(time.time()) // 3600 * 3600
    with db() as c:
        c.execute(
            'INSERT INTO taeller (t, felt, vaerdi, n) VALUES (?, ?, ?, ?)',
            (hour, 'side', 'forside', 20000),
        )
    beacon({'side': 'kort', 'ny': False, 'fra': ''})
    check(
        'the ceiling of 20,000 views an hour holds',
        counts() == {('side', 'forside'): 20000},
        counts(),
    )
    reset()
    beacon({'side': 'forside', 'ny': False, 'fra': ''})
    with db() as c:
        minutes = c.execute('SELECT SUM(n) FROM minut').fetchone()[0]
    check('a view adds a minute count', minutes == 1, minutes)
    reset()
    beacon({'brug': ['kort']})
    with db() as c:
        minutes = c.execute('SELECT COUNT(*) FROM minut').fetchone()[0]
    check('events do not add minute counts', minutes == 0, minutes)


def sealing() -> None:
    reset()
    now = int(time.time())
    hour = now // 3600 * 3600
    with db() as c:
        c.executemany(
            'INSERT INTO taeller (t, felt, vaerdi, n) VALUES (?, ?, ?, ?)',
            [
                (hour - 7200, 'side', 'forside', 3),
                (hour - 7200, 'brug', 'sang', 2),
                (hour - 3600, 'side', 'kort', 1),
            ],
        )
        c.executemany(
            'INSERT INTO minut (m, n) VALUES (?, ?)', [(now // 60 - 120, 5), (now // 60 - 1, 1)]
        )
        c.execute('INSERT INTO time (t, boks) VALUES (?, ?)', (hour - 401 * 86400, b'old'))
        c.execute("INSERT INTO dag (dag, boks, rev, aendret) VALUES ('2000-01-01', x'00', 1, 0)")
    beacon({'side': 'forside', 'ny': False, 'fra': ''})
    with db() as c:
        rows = c.execute('SELECT t, boks FROM time ORDER BY t').fetchall()
        left = c.execute('SELECT DISTINCT t FROM taeller').fetchall()
        minutes = [m for (m,) in c.execute('SELECT m FROM minut ORDER BY m')]
        days = c.execute("SELECT COUNT(*) FROM dag WHERE dag = '2000-01-01'").fetchone()[0]
    check(
        'closed hours are sealed',
        [t for t, _ in rows] == [hour - 7200, hour - 3600],
        [t for t, _ in rows],
    )
    check('their counters are gone', left == [(hour,)], left)
    check(
        'minutes older than an hour are deleted', minutes and minutes[0] >= now // 60 - 61, minutes
    )
    check('day summaries older than 25 months are deleted', days == 0, days)
    opened = []
    for t, box in rows:
        try:
            opened.append((t, open_box(t, box)))
        except Exception as error:
            check(f'hour {t} opens with the statistics key', False, error)
    if len(opened) == 2:
        first = json.loads(opened[0][1])
        check(
            'an hour holds its totals',
            first
            == {'v': 1, 't': hour - 7200, 'taeller': {'side': {'forside': 3}, 'brug': {'sang': 2}}},
            first,
        )
        check('the plaintext is padded to 256 bytes', all(len(p) % 256 == 0 for _, p in opened))
        check('each hour has its own one-time key', rows[0][1][1:33] != rows[1][1][1:33])
    try:
        open_box(rows[0][0], rows[0][1], aad=f'bmo-stat/v1|{rows[1][0]}')
        check('a sealed hour cannot be passed off as another hour', False)
    except InvalidTag:
        check('a sealed hour cannot be passed off as another hour', True)
    studio = php(
        'require "studio/app/config.php"; require "studio/app/stats.php"; '
        'echo bin2hex(stats_seal(hex2bin($argv[1]), (int) $argv[2], json_decode($argv[3], true)));',
        PK.hex(),
        str(hour - 3600),
        json.dumps({'side': {'indeks': 4}}),
    )
    try:
        back = json.loads(open_box(hour - 3600, bytes.fromhex(studio)))
        check(
            'Studio seals in the same format',
            back == {'v': 1, 't': hour - 3600, 'taeller': {'side': {'indeks': 4}}},
            back,
        )
    except Exception as error:
        check('Studio seals in the same format', False, (error, studio[:80]))


def fail_safe() -> None:
    reset()
    with db() as c:
        c.execute('DELETE FROM noegle')
    s = beacon({'side': 'forside', 'ny': True, 'fra': ''})[0]
    check('without a key nothing is counted', s == 204 and counts() == {}, (s, counts()))
    with db() as c:
        c.execute('INSERT INTO noegle (id, pk, sat) VALUES (1, ?, ?)', (PK, int(time.time())))
    lock = db()
    lock.execute('BEGIN EXCLUSIVE')
    started = time.time()
    s = beacon({'side': 'forside', 'ny': True, 'fra': ''})[0]
    took = time.time() - started
    lock.execute('COMMIT')
    lock.close()
    check(
        'a busy database answers at once and drops the count',
        s == 204 and took < 0.5 and counts() == {},
        (s, took, counts()),
    )
    raw = (DATA / 'stat.sqlite').read_bytes()
    found = [
        w
        for w in [b'127.0.0.1', b'Chrome/141', b'iPhone', b'Instagram 350', b'Mozilla']
        if w in raw
    ]
    check('no IP or user agent is stored', found == [], found)


def consent() -> None:
    def record(payload: dict, **kw: dict) -> tuple:
        return send('/api/samtykke.php', payload, **kw)

    file = DATA / 'samtykke.sqlite'
    good = {'id': 'A' * 21 + 'b', 'valg': 'ja', 'v': 1}
    check('the consent record file does not exist before the first answer', not file.exists())
    for name, payload in [
        ('a short id', {**good, 'id': 'abc'}),
        ('an id with other characters', {**good, 'id': 'A' * 21 + '='}),
        ('another answer', {**good, 'valg': 'maaske'}),
        ('a version as text', {**good, 'v': '1'}),
        ('version 0', {**good, 'v': 0}),
        ('an extra field', {**good, 'ip': '1.2.3.4'}),
        ('a missing field', {'id': good['id'], 'valg': 'ja'}),
    ]:
        check(f'consent: {name} is 400', record(payload)[0] == 400, record(payload)[:1])
    check(
        'consent: a foreign origin is 403',
        record(good, extra={'Origin': 'https://evil.example'})[0] == 403,
    )
    check('consent: a yes is stored', record(good)[0] == 204)
    check('consent: a withdrawal is stored', record({**good, 'valg': 'nej'})[0] == 204)
    with sqlite3.connect(file) as c:
        rows = c.execute('SELECT id, valg, version FROM samtykke ORDER BY rowid').fetchall()
        columns = [r[1] for r in c.execute('PRAGMA table_info(samtykke)')]
    check(
        'consent: id, answer and version are kept',
        rows == [(good['id'], 'ja', 1), (good['id'], 'nej', 1)],
        rows,
    )
    check(
        'consent: only id, time, answer and version are stored',
        columns == ['id', 'tid', 'valg', 'version'],
        columns,
    )
    check(
        'consent: the file is for the owner only',
        file.stat().st_mode & 0o777 == 0o600,
        oct(file.stat().st_mode & 0o777),
    )
    for _ in range(12):
        record(good)
    with sqlite3.connect(file) as c:
        n = c.execute('SELECT COUNT(*) FROM samtykke WHERE id = ?', (good['id'],)).fetchone()[0]
        c.execute(
            'INSERT INTO samtykke (id, tid, valg, version) '
            "VALUES ('B' || substr(?, 2), ?, 'ja', 1)",
            (good['id'], int(time.time()) - 26 * 31 * 86400),
        )
    check('consent: at most 10 records per id', n == 10, n)
    record({**good, 'id': 'C' * 22})
    with sqlite3.connect(file) as c:
        old = c.execute("SELECT COUNT(*) FROM samtykke WHERE id LIKE 'B%'").fetchone()[0]
    check('consent: records older than 25 months are deleted', old == 0, old)
    consent_limits(file, record, good)
    raw = file.read_bytes()
    found = [w for w in [b'127.0.0.1', b'Chrome/141', b'Mozilla'] if w in raw]
    check('consent: no IP or user agent is stored', found == [], found)
    check('consent: a yes never touches the statistics', counts() == {}, counts())


def consent_limits(file: pathlib.Path, record: Callable, good: dict) -> None:
    now = int(time.time())
    fresh = iter(f'{i:022d}' for i in range(1000))

    def stored() -> tuple:
        return (
            record({**good, 'id': next(fresh)})[0],
            rows('SELECT COUNT(*) FROM samtykke')[0][0],
        )

    def rows(sql: str, *values: tuple) -> list:
        with sqlite3.connect(file) as c:
            return c.execute(sql, values).fetchall()

    codes = rows('SELECT net, dag FROM netvaerk')
    today = time.strftime('%Y-%m-%d')
    check(
        'consent: the network is a code of 32 characters and the day',
        len(codes) == 1 and len(codes[0][0]) == 32 and codes[0][1] == today,
        codes,
    )
    table = rows("SELECT sql FROM sqlite_master WHERE name = 'netvaerk'")[0][0]
    check(
        'consent: the networks have no time and no order',
        table.endswith(
            '(net TEXT PRIMARY KEY, dag TEXT NOT NULL, antal INTEGER NOT NULL) WITHOUT ROWID'
        ),
        table,
    )
    rows('DELETE FROM samtykke')
    rows('UPDATE netvaerk SET antal = 99')
    check('consent: the 100th of a network in a day is stored', stored() == (204, 1))
    check('consent: the 101st gets the same answer and is not stored', stored() == (204, 1))
    rows('UPDATE netvaerk SET net = ?', 'f' * 32)
    check('consent: another network still gets in', stored() == (204, 2))
    rows("UPDATE netvaerk SET dag = '2026-01-01'")
    check(
        'consent: a code is deleted the day after',
        stored() == (204, 3) and rows('SELECT antal FROM netvaerk') == [(1,)],
        rows('SELECT dag, antal FROM netvaerk'),
    )
    rows(
        'WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 19996) '
        "INSERT INTO samtykke SELECT 'mange', ?, 'ja', 1 FROM n",
        now - 60,
    )
    check('consent: the 20,000th of the day is stored', stored() == (204, 20000))
    check('consent: the 20,001st is not', stored() == (204, 20000))


def run(tmp: pathlib.Path) -> None:
    global DATA
    DATA = tmp / 'data'
    DATA.mkdir()
    procs = start(tmp)
    try:
        pages_static()
        s = beacon({'side': 'forside', 'ny': True, 'fra': ''})[0]
        check(
            'without a database a view is accepted and nothing is created',
            s == 204 and not (DATA / 'stat.sqlite').exists(),
            s,
        )
        php(
            'require "studio/app/config.php"; require "studio/app/stats.php"; stats_db(true);',
            env={'BMO_DATA': str(DATA)},
        )
        with db() as c:
            c.execute('INSERT INTO noegle (id, pk, sat) VALUES (1, ?, ?)', (PK, int(time.time())))
        check(
            'Studio creates the database for the owner only',
            (DATA / 'stat.sqlite').stat().st_mode & 0o777 == 0o600,
        )
        refusals()
        counting()
        sealing()
        reset()
        consent()
        fail_safe()
        log = tmp / 'php.log'
        check(
            'no PHP errors',
            not log.exists() or log.read_text().strip() == '',
            log.read_text()[-400:] if log.exists() else '',
        )
    finally:
        stop(procs)


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as folder:
        run(pathlib.Path(folder))
    print(f'stat_api: {ok} passed, {fail} failed')
