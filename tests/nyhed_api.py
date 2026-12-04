import base64, hashlib, json, os, pathlib, re, signal, socket, sqlite3, stat, subprocess, tempfile, time, urllib.error, urllib.request

ROOT = pathlib.Path(__file__).parent.parent
EMNE = 'Du står på listen. Nyhedsbrevet er i ovnen.'
ok = fail = 0
server = None
PORT = 0
DATA = None
POOL = []
FORSKYD = 0


def url():
    return f'http://127.0.0.1:{PORT}/api/nyhedsbrev.php'


def op(forskyd, nede=False):
    global server, PORT, FORSKYD
    ned()
    FORSKYD = forskyd
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        PORT = s.getsockname()[1]
    env = dict(os.environ, BMO_DATA=str(DATA), BMO_FORSKYD=str(int(forskyd)), BMO_POST_NEDE='1' if nede else '0', PHP_CLI_SERVER_WORKERS='4')
    server = subprocess.Popen(['php', '-S', f'127.0.0.1:{PORT}', '-t', str(ROOT / 'coming-soon')], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    for _ in range(50):
        try:
            socket.create_connection(('127.0.0.1', PORT), timeout=0.2).close()
            return
        except OSError:
            time.sleep(0.1)


def ned():
    global server
    if server:
        os.killpg(server.pid, signal.SIGTERM)
        server.wait()
        time.sleep(0.3)
        server = None


def req(method='POST', body=None, raw=None, headers=None):
    h = {'Content-Type': 'application/json', 'Origin': f'http://127.0.0.1:{PORT}'}
    h.update(headers or {})
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    r = urllib.request.Request(url(), data=data, method=method, headers={k: v for k, v in h.items() if v is not None})
    try:
        with urllib.request.urlopen(r) as resp:
            return resp.status, json.loads(resp.read() or b'{}')
    except urllib.error.HTTPError as e:
        b = e.read()
        try:
            return e.code, json.loads(b)
        except Exception:
            return e.code, b[:100]


def check(name, cond, info=''):
    global ok, fail
    if cond:
        ok += 1
    else:
        fail += 1
        print('FAIL', name, info)


def solve(c, bits):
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


def fyld(n):
    POOL.clear()
    while len(POOL) < n:
        s, j = req(body={'action': 'start'})
        POOL.append((j['c'], solve(j['c'], j['bits'])))


def tilmeld(email, ja=True, bevis=None):
    c, n = bevis or POOL.pop(0)
    return req(body={'action': 'tilmeld', 'email': email, 'ja': ja, 'c': c, 'n': n})


def afmeld(kode):
    return req(body={'action': 'afmeld', 'kode': kode})


def raekker():
    if not (DATA / 'nyhed.sqlite').exists():
        return []
    db = sqlite3.connect(DATA / 'nyhed.sqlite')
    try:
        return db.execute('SELECT noegle, email, tid, samtykke, kode, sendt FROM tilmeldt ORDER BY tid, noegle').fetchall()
    finally:
        db.close()


def breve():
    mappe = DATA / 'post'
    return sorted(mappe.glob('*.eml')) if mappe.is_dir() else []


def laes(fil):
    hoved, krop = fil.read_bytes().decode().split('\r\n\r\n', 1)
    felter = dict(l.split(': ', 1) for l in hoved.split('\r\n'))
    graense = re.search(r'boundary="([^"]+)"', felter['Content-Type']).group(1)
    dele = [d for d in krop.split('--' + graense) if d.strip() not in ('', '--')]
    ud = {}
    for d in dele:
        h, b = d.strip('\r\n').split('\r\n\r\n', 1)
        ud[re.search(r'Content-Type: ([^;]+)', h).group(1)] = base64.b64decode(b).decode()
    return felter, ud


def run():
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
    check('start hands out a challenge', s == 200 and j.get('bits') == 18 and j.get('c', '').startswith('v1.'), (s, j))
    fyld(11)
    s, j = tilmeld('test-a@example.dk', bevis=POOL[0])
    check('a proof younger than four seconds is refused', s == 400 and j.get('error') == 'tid', (s, j))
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
    s, j = tilmeld('a' * 250 + '@example.dk', bevis=POOL[0])
    check('an overlong address is refused', s == 400 and j.get('error') == 'input', (s, j))
    s, j = req(body={'action': 'tilmeld', 'email': 'test-a@example.dk', 'ja': True})
    check('a signup without proof is refused', s == 400 and j.get('error') == 'token', (s, j))
    s, j = req(body={'action': 'tilmeld', 'email': 'test-a@example.dk', 'ja': True, 'c': POOL[0][0], 'n': POOL[0][1] + 1})
    check('a wrong answer is refused', s == 400 and j.get('error') == 'arbejde', (s, j))
    check('refusals store nothing and send nothing', raekker() == [] and breve() == [], (raekker(), breve()))

    brugt = POOL[0]
    s, j = tilmeld('Test-A@Example.dk')
    check('a signup is accepted', s == 200 and j == {'ok': True}, (s, j))
    r = raekker()
    check('one row is stored', len(r) == 1, r)
    noegle, email, tid, samtykke, kode, sendt = r[0]
    check('the address is stored as typed with a lower-case key', email == 'Test-A@Example.dk' and noegle == 'test-a@example.dk', r[0])
    check('the consent text version and the time are stored', samtykke == '2026-12-04' and abs(tid - (time.time() + FORSKYD)) < 20 and sendt == tid, r[0])
    check('the unsubscribe code is 48 hex', re.fullmatch(r'[0-9a-f]{48}', kode) is not None, kode)
    b = breve()
    check('one mail is written', len(b) == 1, b)
    felter, dele = laes(b[0])
    check('the mail goes to the typed address', felter['To'] == 'Test-A@Example.dk', felter['To'])
    check('the sender is the site', felter['From'] == 'ostmedbolle.dk <kontakt@ostmedbolle.dk>' and felter['Reply-To'] == 'kontakt@ostmedbolle.dk', felter)
    check('the subject is one short encoded word', len(felter['Subject']) <= 75 and base64.b64decode(felter['Subject'][10:-2]).decode() == EMNE, felter['Subject'])
    check('the mail has a text and an html part', set(dele) == {'text/plain', 'text/html'}, list(dele))
    for navn, del_ in dele.items():
        check(f'{navn}: says they are signed up', 'Du står nu på listen' in del_, '')
        check(f'{navn}: says the newsletter is not connected yet', 'ikke koblet til endnu' in del_ and 'kommer snart' in del_, '')
        check(f'{navn}: carries the unsubscribe link', f'https://ostmedbolle.dk/#afmeld={kode}' in del_, '')
        check(f'{navn}: links to the privacy policy', 'https://ostmedbolle.dk/#privatliv' in del_, '')
        check(f'{navn}: says who sends it', 'holdet bag ostmedbolle.dk' in del_ and 'ikke Bolle med Ost' in del_, '')
        check(f'{navn}: no em dash, no dot divider', chr(8212) not in del_ and ' ' + chr(183) + ' ' not in del_, '')
    check('the html part loads nothing from outside', not re.search(r'<(img|script|link|iframe)\b', dele['text/html']), '')
    check('the database is private', stat.S_IMODE((DATA / 'nyhed.sqlite').stat().st_mode) == 0o600, oct((DATA / 'nyhed.sqlite').stat().st_mode))
    check('the mail folder is private', stat.S_IMODE((DATA / 'post').stat().st_mode) == 0o700, '')

    s, j = tilmeld('test-b@example.dk', bevis=brugt)
    check('a used proof is refused', s == 400 and j.get('error') == 'token', (s, j))
    s, j = tilmeld('test-a@example.dk')
    check('the same address again answers the same', s == 200 and j == {'ok': True}, (s, j))
    check('and stores and sends nothing new', len(raekker()) == 1 and len(breve()) == 1, (len(raekker()), len(breve())))

    s, j = afmeld('ikke-en-kode')
    check('a malformed unsubscribe code is refused', s == 400 and j.get('error') == 'input', (s, j))
    s, j = afmeld('0' * 48)
    check('an unknown code answers ok', s == 200 and j == {'ok': True}, (s, j))
    check('and removes nobody', len(raekker()) == 1, '')

    s, j = tilmeld('test-b@example.dk')
    check('a second address is accepted', s == 200 and len(raekker()) == 2 and len(breve()) == 2, (s, j))
    flere = [tilmeld(f'test-{i}@example.dk')[0] for i in range(7)]
    check('ten signups in an hour from one network pass', flere == [200] * 7 and len(raekker()) == 9, (flere, len(raekker())))
    s, j = tilmeld('test-x@example.dk', bevis=brugt)
    check('the eleventh try is refused', s == 429 and j.get('error') == 'rate', (s, j))
    check('a refused try stores nothing', len(raekker()) == 9 and len(breve()) == 9, (len(raekker()), len(breve())))
    s, j = afmeld(kode)
    check('unsubscribing still works when signups are limited', s == 200 and j == {'ok': True}, (s, j))
    check('and the address is gone', all(x[0] != 'test-a@example.dk' for x in raekker()), raekker())
    kode_b = [x[4] for x in raekker() if x[0] == 'test-b@example.dk'][0]

    op(90000)
    fyld(4)
    op(90010)
    foer = len(breve())
    s, j = tilmeld('test-b@example.dk')
    r = [x for x in raekker() if x[0] == 'test-b@example.dk']
    check('after a day the same address gets the mail again', s == 200 and len(breve()) == foer + 1, (s, j, len(breve())))
    check('with the same unsubscribe code', len(r) == 1 and r[0][4] == kode_b, r)

    op(90010, nede=True)
    foer = len(breve())
    s, j = tilmeld('test-c@example.dk')
    r = [x for x in raekker() if x[0] == 'test-c@example.dk']
    check('a failed mail still signs up and says so', s == 200 and j == {'ok': True, 'post': False}, (s, j))
    check('and is marked for a new try', len(r) == 1 and r[0][5] == 0 and len(breve()) == foer, r)
    op(90010)
    s, j = tilmeld('test-c@example.dk')
    check('the next try sends the mail', s == 200 and j == {'ok': True} and len(breve()) == foer + 1, (s, j, len(breve())))

    db = sqlite3.connect(DATA / 'nyhed.sqlite')
    db.executemany('INSERT INTO rl (ip, t) VALUES (?, ?)', [(f'fyld-{i}', int(time.time() + FORSKYD)) for i in range(300)])
    db.commit()
    db.close()
    foer = len(raekker())
    s, j = tilmeld('test-d@example.dk')
    check('a full day refuses new signups', s == 429 and j.get('error') == 'travlt' and len(raekker()) == foer, (s, j))
    s, j = afmeld(kode_b)
    check('but unsubscribing still works', s == 200 and all(x[0] != 'test-b@example.dk' for x in raekker()), (s, j))


with tempfile.TemporaryDirectory() as mappe:
    DATA = pathlib.Path(mappe)
    try:
        run()
    finally:
        ned()
print(f'nyhed_api: {ok} passed, {fail} failed')
