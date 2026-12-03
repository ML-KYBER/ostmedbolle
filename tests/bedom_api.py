import hashlib, json, sys, threading, time, urllib.request, urllib.error
B = 'http://127.0.0.1:8791/api/bedom.php'
ORIGIN = 'http://127.0.0.1:8791'
ok = fail = 0
def req(method='POST', body=None, raw=None, headers=None):
    h = {'Content-Type': 'application/json', 'Origin': ORIGIN}
    h.update(headers or {})
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    r = urllib.request.Request(B, data=data, method=method, headers={k: v for k, v in h.items() if v is not None})
    try:
        with urllib.request.urlopen(r) as resp:
            return resp.status, json.loads(resp.read() or b'{}')
    except urllib.error.HTTPError as e:
        b = e.read()
        try: return e.code, json.loads(b)
        except Exception: return e.code, b[:100]
def check(name, cond, info=''):
    global ok, fail
    if cond: ok += 1
    else: fail += 1; print('FAIL', name, info)
def solve(c, bits):
    n = 0
    while True:
        h = hashlib.sha256(f'{c}:{n}'.encode()).digest()
        z = 0
        for b in h:
            if b: z += 8 - b.bit_length(); break
            z += 8
        if z >= bits: return n
        n += 1
def start():
    s, j = req(body={'action': 'start'})
    return j['c'], j['bits']
DEV = lambda k: hashlib.sha256(str(k).encode()).hexdigest()
G = {'bolle': 2, 'ost': 5, 'smor': 4, 'kaffe': 2, 'sodt': 6}
def rate(dev, sted='hart', k=G, pris=None, c=None, n=None):
    return req(body={'action': 'bedom', 'enhed': DEV(dev), 'sted': sted, 'k': k, 'pris': pris, 'c': c, 'n': n})
def fresh(count):
    cs = [start() for _ in range(count)]
    time.sleep(4.3)
    return [(c, solve(c, b)) for c, b in cs]
def get():
    return req('GET', headers={'Content-Type': None, 'Origin': None})[1]['steder']

mode = sys.argv[1]
if mode == 'funktion':
    s, j = req('GET', headers={'Content-Type': None, 'Origin': None}); check('get empty', s == 200 and j['steder'] == {} and j['fra'] == 3, j)
    check('put 405', req('PUT', body={})[0] == 405)
    check('wrong content type 403', req(body={'action': 'start'}, headers={'Content-Type': 'text/plain'})[0] == 403)
    check('wrong origin 403', req(body={'action': 'start'}, headers={'Origin': 'https://evil.example'})[0] == 403)
    check('cross-site fetch 403', req(body={'action': 'start'}, headers={'Sec-Fetch-Site': 'cross-site'})[0] == 403)
    check('bad json 400', req(raw=b'{nope')[0] == 400)
    check('huge body 400', req(raw=json.dumps({'action': 'start', 'x': 'a' * 5000}).encode())[0] == 400)
    check('unknown action 400', req(body={'action': 'drop'})[0] == 400)
    c, bits = start(); check('start gives bits 16', bits == 16 and c.count('.') == 4, c)
    n = solve(c, bits)
    s, j = rate(1, c=c, n=n); check('too fast -> tid', s == 400 and j['error'] == 'tid', (s, j))
    time.sleep(4.3)
    p = c.split('.'); forged = '.'.join(p[:3] + ['1', p[4]])
    check('forged difficulty -> token', rate(1, c=forged, n=0) == (400, {'error': 'token'}))
    check('forged mac -> token', rate(1, c=c[:-4] + 'abcd', n=n)[1].get('error') == 'token')
    check('wrong pow -> arbejde', rate(1, c=c, n=n + 1)[1].get('error') in ('arbejde',) or hashlib.sha256(f'{c}:{n+1}'.encode()).digest()[:2] == b'\0\0')
    check('pow as string -> arbejde', rate(1, c=c, n=str(n))[1].get('error') == 'arbejde')
    check('negative n -> arbejde', rate(1, c=c, n=-1)[1].get('error') == 'arbejde')
    for name, k in [('zero', {**G, 'bolle': 0}), ('seven', {**G, 'ost': 7}), ('half', {**G, 'smor': 3.5}), ('string', {**G, 'bolle': '5'}), ('missing', {'ost': 5, 'smor': 4}), ('extra key', {**G, 'x': 1}), ('list', [1, 2, 3])]:
        s, j = rate(1, k=k, c=c, n=n); check(f'grades {name} 400', s == 400 and j['error'] == 'input', (s, j))
    for name, pr in [('4', 4), ('251', 251), ('str', '30'), ('float', 30.5)]:
        check(f'pris {name} 400', rate(1, pris=pr, c=c, n=n)[0] == 400)
    check('unknown place 400', rate(1, sted="hart' OR 1=1 --", c=c, n=n)[1].get('error') == 'input')
    check('closed place lukket', rate(1, sted='il-buco', c=c, n=n)[1].get('error') == 'lukket')
    check('bad device 400', req(body={'action': 'bedom', 'enhed': 'abc', 'sted': 'hart', 'k': G, 'c': c, 'n': n})[0] == 400)
    s, j = rate(1, pris=35, c=c, n=n); check('valid -> 200, Hart example 3.1 / 3.6', s == 200 and j['bmo'] == 3.1 and j['kit'] == 3.6 and j['folk'] == [1, None], (s, j))
    check('replay -> token', rate(2, c=c, n=n)[1].get('error') == 'token')
    (c1, n1), (c2, n2), (c3, n3), (c4, n4), (c5, n5) = fresh(5)
    s, j = rate(1, k={'bolle': 6, 'ost': 6, 'smor': 6}, c=c1, n=n1); check('same device updates, no kit', s == 200 and j['bmo'] == 6.0 and j['kit'] is None and j['folk'] == [1, None], j)
    s, j = rate(2, k={'bolle': 3, 'ost': 3, 'smor': 3}, c=c2, n=n2); check('second device', j['folk'] == [2, None], j)
    s, j = rate(3, k={'bolle': 5, 'ost': 4, 'smor': 3}, c=c3, n=n3); check('third device shows score', j['folk'] == [3, round((6.0 + 3.0 + j['bmo']) / 3, 1)], j)
    check('formula 5/4/3', j['bmo'] == 4.2, j['bmo'])
    check('get lists hart', get().get('hart') == j['folk'], get())
    s, j = req(body={'action': 'slet', 'enhed': DEV(9), 'sted': 'hart'}); check('delete other device -> false', s == 200 and j['slettet'] is False and j['folk'][0] == 3, j)
    s, j = req(body={'action': 'slet', 'enhed': DEV(2), 'sted': 'hart'}); check('delete own', s == 200 and j['slettet'] is True and j['folk'] == [2, None], j)
    check('delete without origin header still needs json type', req(body={'action': 'slet', 'enhed': DEV(1), 'sted': 'hart'}, headers={'Content-Type': 'text/plain'})[0] == 403)
    s, j = rate(4, k={'bolle': 1, 'ost': 1, 'smor': 1}, c=c4, n=n4); check('min grades 1.0', j['bmo'] == 1.0, j)
    s, j = rate(5, k={'bolle': 6, 'ost': 1, 'smor': 6}, c=c5, n=n5); check('uneven penalty 6/1/6', j['bmo'] == round((18 + 2 + 6) / 6 - 5 / 12 + 1e-9, 1), j)
elif mode == 'last':
    cs = fresh(20)
    res = []
    def w(i):
        c, n = cs[i]
        res.append(rate(100 + i, sted=['rondo', 'hart', 'benji', 'marigold'][i % 4], c=c, n=n)[0])
    ts = [threading.Thread(target=w, args=(i,)) for i in range(20)]
    [t.start() for t in ts]; [t.join() for t in ts]
    check('20 parallel all 200', res.count(200) == 20, res)
    g = get(); check('5 each on 4 places', all(g[p][0] == 5 for p in ['rondo', 'hart', 'benji', 'marigold']), g)
    cs = fresh(6)
    r = [rate(200 + i, sted='rondo', c=c, n=n)[0] for i, (c, n) in enumerate(cs)]
    check('place limit: 5 more ok then 429', r == [200] * 5 + [429], r)
    cs = fresh(6)
    r = [rate(300 + i, sted='mirabelle', c=c, n=n)[0] for i, (c, n) in enumerate(cs)]
    check('hour limit: 30 total then 429', r == [200] * 5 + [429], r)
print(f'{mode}: {ok} passed, {fail} failed')
