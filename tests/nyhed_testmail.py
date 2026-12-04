import hashlib, json, os, sys, time, urllib.error, urllib.request

URL = 'https://ostmedbolle.dk/api/nyhedsbrev.php'
TIL = os.environ.get('BMO_TESTMAIL', '').strip()
if not TIL:
    sys.exit('Sæt BMO_TESTMAIL til den adresse, testmailen skal til.')


def post(body):
    r = urllib.request.Request(URL, data=json.dumps(body).encode(), method='POST', headers={'Content-Type': 'application/json', 'Origin': 'https://ostmedbolle.dk'})
    try:
        with urllib.request.urlopen(r, timeout=40) as resp:
            return resp.status, json.loads(resp.read() or b'{}')
    except urllib.error.HTTPError as e:
        return e.code, e.read()[:200].decode(errors='replace')


s, j = post({'action': 'start'})
if s != 200:
    sys.exit(f'start: {s} {j}')
n = 0
while int.from_bytes(hashlib.sha256(f"{j['c']}:{n}".encode()).digest()[:4], 'big') >> (32 - j['bits']):
    n += 1
time.sleep(4.6)
s, svar = post({'action': 'tilmeld', 'email': TIL, 'ja': True, 'c': j['c'], 'n': n})
if s == 200 and svar == {'ok': True}:
    print('Mailserveren tog imod mailen. Tjek indbakken og spam.')
elif s == 200:
    print('Adressen er skrevet op, men mailserveren tog ikke imod mailen:', svar)
else:
    print('Afvist:', s, svar)
