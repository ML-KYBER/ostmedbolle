import http.client, json, os, pathlib, shutil, signal, socket, sqlite3, subprocess, tempfile, threading, time

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = ROOT / 'coming-soon'
FPM = '/opt/homebrew/opt/php/sbin/php-fpm'
HTTPD = '/usr/sbin/httpd'
FILES = ['.htaccess', '404.html', 'index.html', 'side.php', 'api/_side.php', 'api/_stat.php', 'kort/.htaccess', 'kort/index.html', 'kort/side.php', 'indeks/index.html', 'indeks/side.php', 'wrapped/index.html', 'wrapped/side.php']
PAGES = [('/', '/index.html', 'forside'), ('/kort/', '/kort/index.html', 'kort'), ('/indeks/', '/indeks/index.html', 'indeks'), ('/wrapped/', '/wrapped/index.html', 'wrapped')]
SKIP = {'date', 'server', 'connection', 'keep-alive'}

CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36'
IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36'
CUBOT = 'Mozilla/5.0 (Linux; Android 10; CUBOT X30) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36'
INSTA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.31.98 (iPhone15,2; iOS 18_1; da_DK; da; scale=3.00; 1179x2556; 650000000)'
FB = IPHONE.replace('Safari/604.1', '[FBAN/FBIOS;FBAV/490.0.0.40.104;FBBV/1;FBDV/iPhone15,2;FBMD/iPhone;FBSN/iOS;FBSV/18.1;FBSS/3;FBID/phone;FBLC/da_DK;FBOP/5]')
TIKTOK = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_37.5.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/da Region/DK'
OLD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Safari/605.1.15'

ok = fail = 0
PORT = 0
DATA = None
SK = X25519PrivateKey.generate()
PK = SK.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)


def check(name, cond, info=''):
    global ok, fail
    if cond:
        ok += 1
    else:
        fail += 1
        print('FAIL', name, info)


def free_port():
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


def wait_port(port):
    for _ in range(100):
        try:
            socket.create_connection(('127.0.0.1', port), timeout=0.2).close()
            return True
        except OSError:
            time.sleep(0.1)
    return False


def build_site(dest):
    stamp = int(time.time()) - 86400
    for name in FILES:
        target = dest / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(SITE / name, target)
        if name == '.htaccess':
            text = target.read_text()
            https = 'RewriteCond %{HTTPS} off [OR]\nRewriteCond %{HTTP_HOST} ^www\\. [NC]\nRewriteRule ^ https://ostmedbolle.dk%{REQUEST_URI} [L,R=301]\n'
            if text.count(https) != 1:
                raise SystemExit('stat_api: the HTTPS rule in .htaccess changed')
            target.write_text(text.replace(https, ''))
        os.utime(target, (stamp, stamp))


def start(tmp):
    global PORT
    site = tmp / 'site'
    build_site(site)
    fpm_port, PORT = free_port(), free_port()
    (tmp / 'fpm.conf').write_text(f'''[global]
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
''')
    modules = ['mpm_prefork', 'unixd', 'authz_core', 'dir', 'mime', 'rewrite', 'headers', 'proxy', 'proxy_fcgi']
    (tmp / 'httpd.conf').write_text('\n'.join([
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
        '<Directory />', 'AllowOverride None', 'Require all denied', '</Directory>',
        f'<Directory "{site}">', 'Options FollowSymLinks', 'AllowOverride All', 'Require all granted', '</Directory>',
        'DirectoryIndex index.html',
        '<FilesMatch "\\.php$">', f'SetHandler "proxy:fcgi://127.0.0.1:{fpm_port}"', '</FilesMatch>',
        '',
    ]))
    procs = [
        subprocess.Popen([FPM, '-y', str(tmp / 'fpm.conf'), '-F'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True),
        subprocess.Popen([HTTPD, '-f', str(tmp / 'httpd.conf'), '-DFOREGROUND'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True),
    ]
    if not (wait_port(fpm_port) and wait_port(PORT)):
        raise SystemExit('stat_api: servers did not start: ' + (tmp / 'error.log').read_text(errors='replace')[-500:] if (tmp / 'error.log').exists() else 'stat_api: servers did not start')
    return procs


def stop(procs):
    for proc in procs:
        try:
            os.killpg(proc.pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
        proc.wait(timeout=10)


def req(path, method='GET', headers=None):
    c = http.client.HTTPConnection('127.0.0.1', PORT, timeout=15)
    c.putrequest(method, path, skip_accept_encoding=True)
    for k, v in (headers or {}).items():
        c.putheader(k, v)
    c.endheaders()
    r = c.getresponse()
    body = r.read()
    heads = sorted((k.lower(), v) for k, v in r.getheaders() if k.lower() not in SKIP)
    c.close()
    return r.status, heads, body


def head(heads, name):
    return next((v for k, v in heads if k == name), None)


def nav(site=None, ua=CHROME, ref=None, dest='document', mode='navigate', extra=None):
    h = {'User-Agent': ua, 'Accept': 'text/html', **ZIP}
    if site is not None:
        h.update({'Sec-Fetch-Site': site, 'Sec-Fetch-Mode': mode, 'Sec-Fetch-Dest': dest})
    if ref:
        h['Referer'] = ref
    h.update(extra or {})
    return h


def db():
    return sqlite3.connect(DATA / 'stat.sqlite', timeout=5, isolation_level=None)


def counts():
    with db() as c:
        return {(f, v): n for f, v, n in c.execute('SELECT felt, vaerdi, SUM(n) FROM taeller GROUP BY felt, vaerdi')}


def reset():
    with db() as c:
        c.execute('DELETE FROM taeller')
        c.execute('DELETE FROM minut')
        c.execute('DELETE FROM time')


def settle(expected, wait=3.0):
    end = time.time() + wait
    while time.time() < end:
        if counts() == expected:
            return True
        time.sleep(0.05)
    return counts() == expected


def quiet():
    time.sleep(0.5)
    return counts() == {}


def visit(side, kilde, enhed='computer', andet=None):
    out = {('side', side): 1, ('besoeg', ''): 1, ('indgang', side): 1, ('kilde', kilde): 1, ('enhed', enhed): 1}
    if andet:
        out[('andet', andet)] = 1
    return out


def view(side):
    return {('side', side): 1}


def open_box(t, box, aad=None):
    if box[0] != 1:
        raise ValueError('version')
    epk, iv, sealed = box[1:33], box[33:45], box[45:]
    shared = SK.exchange(X25519PublicKey.from_public_bytes(epk))
    key = HKDF(hashes.SHA256(), 32, salt=epk + PK, info=b'bmo-stat/v1').derive(shared)
    return AESGCM(key).decrypt(iv, sealed, (aad or f'bmo-stat/v1|{t}').encode())


def php(code, *args, env=None):
    return subprocess.run(['php', '-r', code, '--', *args], capture_output=True, text=True, env=dict(os.environ, **(env or {})), cwd=ROOT).stdout


ZIP = {'Accept-Encoding': 'gzip, deflate, br, zstd'}
LENGTH = {'content-length', 'transfer-encoding'}


def strip(answer):
    status, heads, body = answer
    return status, [h for h in heads if h[0] not in LENGTH], body


def via_php(answer):
    return head(answer[1], 'transfer-encoding') == 'chunked' and head(answer[1], 'content-length') is None


def same_as_static():
    for page, static, name in PAGES:
        a, b = req(page), req(static)
        check(f'{page} without compression is the static file, length and all', a == b and a[0] == 200 and not via_php(a), (a[0], b[0], set(a[1]) ^ set(b[1])))
        a, b = req(page, headers=ZIP), req(static, headers=ZIP)
        check(f'{page} for a browser goes through PHP', via_php(a), a[1])
        check(f'{page} for a browser is the same page with the same headers', strip(a) == strip(b) and a[0] == 200, (a[0], b[0], set(strip(a)[1]) ^ set(strip(b)[1])))
        etag = head(a[1], 'etag')
        modified = head(a[1], 'last-modified')
        for label, extra in [('strong etag', {'If-None-Match': etag}), ('weak etag', {'If-None-Match': 'W/' + etag}), ('date', {'If-Modified-Since': modified}), ('etag in a list', {'If-None-Match': '"nope", ' + etag}), ('any etag', {'If-None-Match': '*'})]:
            a, b = req(page, headers={**ZIP, **extra}), req(static, headers={**ZIP, **extra})
            check(f'{page} 304 by {label} like static', strip(a) == strip(b) and a[0] == 304, (a[0], b[0], set(a[1]) ^ set(b[1])))
        for label, extra in [('another etag', {'If-None-Match': '"nope"'}), ('an older date', {'If-Modified-Since': 'Mon, 01 Jan 2024 00:00:00 GMT'}), ('a future date', {'If-Modified-Since': 'Fri, 01 Jan 2100 00:00:00 GMT'}), ('a loose date word', {'If-Modified-Since': 'now'}), ('a date without a zone', {'If-Modified-Since': '2026-12-04'})]:
            a, b = req(page, headers={**ZIP, **extra}), req(static, headers={**ZIP, **extra})
            check(f'{page} with {label} gives the page like static', strip(a) == strip(b) and a[0] == b[0], (a[0], b[0]))
        for rng in ['bytes=0-10', 'bytes=-5', 'bytes=5-', 'bytes=999999-']:
            a, b = req(page, headers={**ZIP, 'Range': rng}), req(static, headers={**ZIP, 'Range': rng})
            check(f'{page} range {rng} is the static file', a == b and a[0] in (206, 416), (a[0], b[0], set(a[1]) ^ set(b[1])))
        for method in ['HEAD']:
            a, b = req(page, method, ZIP), req(static, method, ZIP)
            check(f'{page} {method} is the static file', a == b and a[2] == b'', set(a[1]) ^ set(b[1]))
        a, b = req(page + '?fra=ost&x=1', headers=ZIP), req(static + '?fra=ost&x=1', headers=ZIP)
        check(f'{page} with a query is the same page', strip(a) == strip(b) and via_php(a))
    kort = req('/kort/', headers=ZIP)[1]
    front = req('/', headers=ZIP)[1]
    check('the map keeps its own frame rule', head(kort, 'x-frame-options') == 'SAMEORIGIN' and "frame-ancestors 'self'" in (head(kort, 'content-security-policy') or ''))
    check('the front page keeps DENY', head(front, 'x-frame-options') == 'DENY')
    check('pages say no-cache', all(head(req(p, headers=ZIP)[1], 'cache-control') == 'no-cache' for p, _, _ in PAGES))
    check('no PHP banner', all(head(req(p, headers=ZIP)[1], 'x-powered-by') is None for p, _, _ in PAGES))
    s, h, _ = req('/kort', headers=ZIP)
    check('/kort still redirects to /kort/', s == 301 and (head(h, 'location') or '').endswith('/kort/'), (s, head(h, 'location')))
    for path in ['/side.php', '/kort/side.php', '/indeks/side.php', '/wrapped/side.php', '/api/_side.php', '/api/_stat.php', '/side.php/x', '/kort/side.php/', '/api/_side.php/x']:
        check(f'{path} is forbidden', req(path, headers=ZIP)[0] == 403)
    check('a missing page is still 404', req('/findes-ikke', headers=ZIP)[0] == 404)
    check('a missing map page is still 404', req('/kort/findes-ikke', headers=ZIP)[0] == 404)
    check('POST to the front page is still 405', req('/', 'POST', {**ZIP, 'Content-Length': '0'})[0] == 405)
    check('index.html is still served as it is', req('/index.html', headers=ZIP)[0] == 200 and not via_php(req('/index.html', headers=ZIP)))


def counting():
    own = f'http://127.0.0.1:{PORT}/'
    time.sleep(0.6)
    cases = [
        ('typed address', '/', nav('none'), visit('forside', 'direkte')),
        ('Instagram referrer on a phone', '/kort/', nav('cross-site', IPHONE, 'https://l.instagram.com/'), visit('kort', 'instagram', 'telefon')),
        ('Instagram app without referrer', '/', nav('cross-site', INSTA), visit('forside', 'instagram', 'telefon')),
        ('Facebook app', '/', nav('cross-site', FB), visit('forside', 'facebook', 'telefon')),
        ('TikTok app', '/', nav('cross-site', TIKTOK), visit('forside', 'tiktok', 'telefon')),
        ('Google Denmark', '/', nav('cross-site', ref='https://www.google.dk/'), visit('forside', 'google')),
        ('Gemini counts as AI', '/', nav('cross-site', ref='https://gemini.google.com/'), visit('forside', 'ai')),
        ('ChatGPT counts as AI', '/', nav('cross-site', ref='https://chatgpt.com/'), visit('forside', 'ai')),
        ('Bing is another search engine', '/', nav('cross-site', ref='https://www.bing.com/'), visit('forside', 'soeg')),
        ('ek.dk', '/', nav('cross-site', ref='https://www.ek.dk/uddannelser'), visit('forside', 'ek')),
        ('an ek.dk subdomain', '/', nav('cross-site', ref='https://kursus.ek.dk/'), visit('forside', 'ek')),
        ('LinkedIn short link', '/', nav('cross-site', ref='https://lnkd.in/'), visit('forside', 'linkedin')),
        ('YouTube mobile', '/', nav('cross-site', ref='https://m.youtube.com/'), visit('forside', 'youtube')),
        ('Reddit out link', '/', nav('cross-site', ref='https://out.reddit.com/'), visit('forside', 'reddit')),
        ('the Android Google app', '/', nav('cross-site', ANDROID, 'android-app://com.google.android.googlequicksearchbox/'), visit('forside', 'google', 'telefon')),
        ('another site keeps only its host', '/', nav('cross-site', ref='https://www.example.org/blog/hemmelig?x=1'), visit('forside', 'andet', andet='example.org')),
        ('a lookalike is not Google', '/', nav('cross-site', ref='https://google.dk.evil.com/'), visit('forside', 'andet', andet='google.dk.evil.com')),
        ('a lookalike is not Instagram', '/', nav('cross-site', ref='https://fakeinstagram.com/'), visit('forside', 'andet', andet='fakeinstagram.com')),
        ('an IP address is not kept', '/', nav('cross-site', ref='http://192.168.1.20:8080/admin'), visit('forside', 'andet', andet='ukendt')),
        ('localhost is not kept', '/', nav('cross-site', ref='http://localhost:3000/'), visit('forside', 'andet', andet='ukendt')),
        ('a host without a dot is not kept', '/', nav('cross-site', ref='https://constructor/'), visit('forside', 'andet', andet='ukendt')),
        ('a very long host is not kept', '/', nav('cross-site', ref='https://' + 'a' * 60 + '.example.com/'), visit('forside', 'andet', andet='ukendt')),
        ('a host of 64 characters is kept', '/', nav('cross-site', ref='https://' + 'b' * 52 + '.example.com/'), visit('forside', 'andet', andet='b' * 52 + '.example.com')),
        ('a click inside the site', '/kort/', nav('same-origin', ref=own), view('kort')),
        ('back from Studio', '/', nav('same-site'), view('forside')),
        ('a reload', '/', nav('none', extra={'Cache-Control': 'max-age=0'}), view('forside')),
        ('a hard reload', '/', nav('none', extra={'Cache-Control': 'no-cache', 'Pragma': 'no-cache'}), view('forside')),
        ('an old browser from Google', '/', nav(None, OLD, 'https://www.google.com/'), visit('forside', 'google')),
        ('an old browser inside the site', '/', nav(None, OLD, own), view('forside')),
        ('client hint says phone', '/', nav('none', extra={'Sec-CH-UA-Mobile': '?1'}), visit('forside', 'direkte', 'telefon')),
        ('client hint says computer', '/', nav('none', ANDROID, extra={'Sec-CH-UA-Mobile': '?0'}), visit('forside', 'direkte', 'computer')),
        ('a CUBOT phone is not a robot', '/', nav('none', CUBOT), visit('forside', 'direkte', 'telefon')),
        ('Indeks', '/indeks/', nav('none'), visit('indeks', 'direkte')),
        ('Wrapped', '/wrapped/', nav('none'), visit('wrapped', 'direkte')),
        ('curl is a robot', '/', {'User-Agent': 'curl/8.7.1', **ZIP}, {('robot', ''): 1}),
        ('Googlebot is a robot', '/', {'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', **ZIP}, {('robot', ''): 1}),
        ('GPTBot is a robot', '/', {'User-Agent': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)', **ZIP}, {('robot', ''): 1}),
        ('headless Chrome is a robot', '/', nav('none', CHROME.replace('Chrome/', 'HeadlessChrome/')), {('robot', ''): 1}),
        ('no user agent is a robot', '/', dict(ZIP), {('robot', ''): 1}),
        ('the build check is a robot', '/', {'User-Agent': 'bollekort-build/1.0', **ZIP}, {('robot', ''): 1}),
        ('WhatsApp preview', '/', {'User-Agent': 'WhatsApp/2.24.25.78 A', **ZIP}, {('deling', 'whatsapp'): 1}),
        ('Facebook and Messenger preview', '/', {'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)', **ZIP}, {('deling', 'facebook'): 1}),
        ('iMessage preview', '/', {'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0', **ZIP}, {('deling', 'facebook'): 1}),
        ('Slack preview', '/', {'User-Agent': 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)', **ZIP}, {('deling', 'slack'): 1}),
        ('Discord preview', '/', {'User-Agent': 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)', **ZIP}, {('deling', 'discord'): 1}),
        ('Telegram preview', '/', {'User-Agent': 'TelegramBot (like TwitterBot)', **ZIP}, {('deling', 'telegram'): 1}),
        ('LinkedIn preview', '/', {'User-Agent': 'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)', **ZIP}, {('deling', 'linkedin'): 1}),
        ('X preview', '/', {'User-Agent': 'Twitterbot/1.0', **ZIP}, {('deling', 'x'): 1}),
    ]
    for name, path, headers, expected in cases:
        reset()
        s, _, _ = req(path, headers=headers)
        check(f'counts {name}', s == 200 and settle(expected), (counts(), expected))
    for name, path, headers, method in [
        ('Global Privacy Control', '/', nav('none', extra={'Sec-GPC': '1'}), 'GET'),
        ('Do Not Track', '/', nav('none', extra={'DNT': '1'}), 'GET'),
        ('a prefetch', '/', nav('none', extra={'Sec-Purpose': 'prefetch'}), 'GET'),
        ('a prerender', '/', nav('none', extra={'Sec-Purpose': 'prefetch;prerender'}), 'GET'),
        ('an old prefetch', '/', nav('none', extra={'Purpose': 'prefetch'}), 'GET'),
        ('a Firefox prefetch', '/', nav('none', extra={'X-Moz': 'prefetch'}), 'GET'),
        ('a Safari preview', '/', nav('none', extra={'X-Purpose': 'preview'}), 'GET'),
        ('a HEAD request', '/', nav('none'), 'HEAD'),
        ('a part of the page', '/', nav('none', extra={'Range': 'bytes=0-10'}), 'GET'),
        ('a refused POST', '/', dict(nav('none'), **{'Content-Length': '0'}), 'POST'),
        ('a plain request without compression', '/', {'User-Agent': CHROME}, 'GET'),
        ('the map frame the front page loads on hover', '/kort/', nav('same-origin', ref='https://ostmedbolle.dk/', dest='iframe'), 'GET'),
    ]:
        reset()
        req(path, method, headers)
        check(f'does not count {name}', quiet(), counts())
    reset()
    etag = head(req('/', 'HEAD')[1], 'etag')
    s, _, _ = req('/', headers=nav('none', extra={'If-None-Match': etag}))
    check('a 304 is a view too', s == 304 and settle(visit('forside', 'direkte')), counts())
    reset()
    for i in range(25):
        req('/', headers=nav('cross-site', ref=f'https://site{i}.example/'))
    req('/', headers=nav('cross-site', ref='https://site0.example/'))
    time.sleep(0.8)
    got = {k[1]: v for k, v in counts().items() if k[0] == 'andet'}
    hosts = [k for k in got if k != 'flere']
    check('at most 20 other hosts an hour, the rest as flere', len(hosts) == 20 and got.get('flere') == 5 and got.get('site0.example') == 2 and sum(got.values()) == 26, got)
    reset()
    req('/', headers=nav('none'))
    req('/kort/', headers=nav('same-origin', ref=own))
    time.sleep(0.5)
    with db() as c:
        minutes = c.execute('SELECT SUM(n) FROM minut').fetchone()[0]
    check('every view adds to the minute count', minutes == 2, minutes)


def sealing():
    reset()
    now = int(time.time())
    hour = now // 3600 * 3600
    with db() as c:
        c.executemany('INSERT INTO taeller (t, felt, vaerdi, n) VALUES (?, ?, ?, ?)', [(hour - 7200, 'side', 'forside', 3), (hour - 7200, 'kilde', 'google', 2), (hour - 3600, 'side', 'kort', 1)])
        c.executemany('INSERT INTO minut (m, n) VALUES (?, ?)', [(now // 60 - 120, 5), (now // 60 - 1, 1)])
        c.execute('INSERT INTO time (t, boks) VALUES (?, ?)', (hour - 401 * 86400, b'old'))
    req('/', headers=nav('none'))
    time.sleep(0.6)
    with db() as c:
        rows = c.execute('SELECT t, boks FROM time ORDER BY t').fetchall()
        left = c.execute('SELECT DISTINCT t FROM taeller').fetchall()
        minutes = [m for (m,) in c.execute('SELECT m FROM minut ORDER BY m')]
    check('closed hours are sealed', [t for t, _ in rows] == [hour - 7200, hour - 3600], rows)
    check('their counters are gone', left == [(hour,)], left)
    check('hours older than 400 days are deleted', all(t > hour - 400 * 86400 for t, _ in rows))
    check('minutes older than an hour are deleted', minutes[0] >= now // 60 - 61, minutes)
    opened = []
    for t, box in rows:
        try:
            opened.append((t, open_box(t, box)))
        except Exception as error:
            check(f'hour {t} opens with the statistics key', False, error)
    if len(opened) == 2:
        first = json.loads(opened[0][1])
        second = json.loads(opened[1][1])
        check('an hour holds its totals', first == {'v': 1, 't': hour - 7200, 'taeller': {'side': {'forside': 3}, 'kilde': {'google': 2}}}, first)
        check('the next hour holds its own', second == {'v': 1, 't': hour - 3600, 'taeller': {'side': {'kort': 1}}}, second)
        check('the plaintext is padded to 256 bytes', all(len(p) % 256 == 0 for _, p in opened))
        check('each hour has its own one-time key', rows[0][1][1:33] != rows[1][1][1:33])
    try:
        open_box(rows[0][0], rows[0][1], aad=f'bmo-stat/v1|{rows[1][0]}')
        check('a sealed hour cannot be passed off as another hour', False)
    except InvalidTag:
        check('a sealed hour cannot be passed off as another hour', True)
    other = X25519PrivateKey.generate()
    try:
        epk = rows[0][1][1:33]
        shared = other.exchange(X25519PublicKey.from_public_bytes(epk))
        key = HKDF(hashes.SHA256(), 32, salt=epk + PK, info=b'bmo-stat/v1').derive(shared)
        AESGCM(key).decrypt(rows[0][1][33:45], rows[0][1][45:], f'bmo-stat/v1|{rows[0][0]}'.encode())
        check('another key cannot open an hour', False)
    except InvalidTag:
        check('another key cannot open an hour', True)
    studio = php('require "studio/app/config.php"; require "studio/app/stats.php"; echo bin2hex(stats_seal(hex2bin($argv[1]), (int) $argv[2], json_decode($argv[3], true)));', PK.hex(), str(hour - 3600), json.dumps({'side': {'indeks': 4}}))
    try:
        back = json.loads(open_box(hour - 3600, bytes.fromhex(studio)))
        check('Studio seals in the same format', back == {'v': 1, 't': hour - 3600, 'taeller': {'side': {'indeks': 4}}}, back)
    except Exception as error:
        check('Studio seals in the same format', False, (error, studio[:80]))


def fail_safe():
    body = req('/', headers=nav('none', extra={'Sec-GPC': '1'}))[2]
    reset()
    with db() as c:
        c.execute('DELETE FROM noegle')
    s, _, b = req('/', headers=nav('none'))
    check('without a key the page is served and nothing is counted', s == 200 and b == body and quiet(), counts())
    with db() as c:
        c.execute('INSERT INTO noegle (id, pk, sat) VALUES (1, ?, ?)', (PK, int(time.time())))
        c.execute('PRAGMA user_version = 0')
    s, _, b = req('/', headers=nav('none'))
    check('with an unknown schema nothing is counted', s == 200 and b == body and quiet(), counts())
    with db() as c:
        c.execute('PRAGMA user_version = 1')
    lock = db()
    lock.execute('BEGIN EXCLUSIVE')
    started = time.time()
    s, _, b = req('/', headers=nav('none'))
    took = time.time() - started
    check('a busy database does not slow the page', s == 200 and b == body and took < 0.8, took)
    time.sleep(max(0, 1.5 - took))
    lock.execute('COMMIT')
    lock.close()
    check('the count lands once the database is free', settle(visit('forside', 'direkte')), counts())
    leftovers = [p.name for p in DATA.iterdir() if p.name != 'stat.sqlite']
    check('no journal files are left behind', leftovers == [], leftovers)
    raw = (DATA / 'stat.sqlite').read_bytes()
    found = [w for w in [b'127.0.0.1', b'Chrome/141', b'iPhone', b'Instagram 350', b'hemmelig', b'FBAN', b'Mozilla'] if w in raw]
    check('no IP, user agent or referrer path is stored', found == [], found)
    garbage = DATA / 'stat.sqlite'
    garbage.write_bytes(os.urandom(4096))
    s, _, b = req('/', headers=nav('none'))
    check('a broken database still serves the page', s == 200 and b == body)


def run(tmp):
    global DATA
    DATA = tmp / 'data'
    DATA.mkdir()
    procs = start(tmp)
    try:
        same_as_static()
        req('/', headers=nav('none'))
        check('no database file is created by a visit', not (DATA / 'stat.sqlite').exists())
        php('require "studio/app/config.php"; require "studio/app/stats.php"; stats_db(true);', env={'BMO_DATA': str(DATA)})
        with db() as c:
            c.execute('INSERT INTO noegle (id, pk, sat) VALUES (1, ?, ?)', (PK, int(time.time())))
        check('Studio creates the database for the owner only', (DATA / 'stat.sqlite').stat().st_mode & 0o777 == 0o600)
        same_as_static()
        counting()
        sealing()
        fail_safe()
        log = tmp / 'php.log'
        check('no PHP errors', not log.exists() or log.read_text().strip() == '', log.read_text()[-400:] if log.exists() else '')
    finally:
        stop(procs)


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as folder:
        run(pathlib.Path(folder))
    print(f'stat_api: {ok} passed, {fail} failed')
