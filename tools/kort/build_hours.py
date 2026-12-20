import difflib, json, math, pathlib, re, time, unicodedata, urllib.parse, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
STEDER = ROOT / 'site' / 'kort' / 'steder.js'
CACHE = pathlib.Path(__file__).resolve().parent / 'aabningstider.json'
SERVERS = ['https://overpass-api.de/api/interpreter', 'https://lz4.overpass-api.de/api/interpreter', 'https://z.overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter']
DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
DAY = r'(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)'
MONTH = r'(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|easter|\d{4}|week)'


def norm(t):
    t = unicodedata.normalize('NFKD', t.lower().replace('æ', 'ae').replace('ø', 'o').replace('å', 'aa'))
    t = ''.join(c for c in t if not unicodedata.combining(c))
    t = re.sub(r'\b(bageri|bakery|cafe|kaffe|coffee|og|the|aps|bager|bageriet|patisserie)\b', ' ', t)
    return re.sub(r'[^a-z0-9]+', '', t)


def meter(a, b):
    return math.hypot((a['lat'] - b['lat']) * 111000, (a['lon'] - b['lon']) * 111000 * math.cos(math.radians(a['lat'])))


def i_danmark(p):
    return 54.5 < p['lat'] < 57.8 and 8 < p['lon'] < 15.2


def parse(oh):
    oh = oh.strip()
    if oh == '24/7':
        return [[[0, 1440]] for _ in range(7)]
    uge = [None] * 7
    for rule in re.split(rf'\s*;\s*|\s*\|\|\s*|(?<=\d)\s*,\s*(?={DAY}\b)', oh):
        if not rule:
            continue
        if re.match(MONTH, rule):
            if re.search(r'\b(off|closed)$', rule):
                continue
            return None
        m = re.fullmatch(rf'({DAY}(?:-{DAY})?(?:\s*,\s*{DAY}(?:-{DAY})?)*)?\s*(.*)', rule)
        dage, rest = m.group(1), m.group(2).strip()
        valgt = set()
        if dage:
            for del_ in re.split(r'\s*,\s*', dage):
                if del_ == 'PH':
                    continue
                if '-' in del_:
                    a, b = (DAYS.index(x) for x in del_.split('-'))
                    valgt |= {(a + k) % 7 for k in range((b - a) % 7 + 1)}
                else:
                    valgt.add(DAYS.index(del_))
            if not valgt:
                continue
        else:
            valgt = set(range(7))
        if rest in ('off', 'closed'):
            iv = []
        else:
            iv = []
            for t in re.split(r'\s*,\s*', rest):
                tm = re.fullmatch(r'(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})', t)
                if not tm:
                    return None
                a, b = int(tm[1]) * 60 + int(tm[2]), int(tm[3]) * 60 + int(tm[4])
                if b <= a:
                    b += 1440
                iv.append([a, b])
        for d in valgt:
            uge[d] = iv
    if all(d is None for d in uge):
        return None
    return [d or [] for d in uge]


def overpass(steder):
    q = '[out:json][timeout:90];(' + ''.join(f'nwr(around:120,{p["lat"]},{p["lon"]})["name"]["amenity"];nwr(around:120,{p["lat"]},{p["lon"]})["name"]["shop"];' for p in steder) + ');out tags center;'
    for forsog in range(8):
        url = SERVERS[forsog % len(SERVERS)]
        try:
            r = urllib.request.Request(url, data=urllib.parse.urlencode({'data': q}).encode(), headers={'User-Agent': 'bollekort-build/1.0'})
            return json.load(urllib.request.urlopen(r, timeout=120))['elements']
        except Exception as e:
            print('  retry', forsog + 1, url.split('/')[2], str(e)[:60])
            time.sleep(10 + 5 * forsog)
    return None


def main():
    s = STEDER.read_text(encoding='utf-8')
    steder, _ = json.JSONDecoder().raw_decode(s[s.index('['):])
    steder = [p for p in steder if i_danmark(p) and not p.get('lukket')]
    cache = json.loads(CACHE.read_text(encoding='utf-8')) if CACHE.exists() else {}
    mangler = [p for p in steder if p['slug'] not in cache]
    for i in range(0, len(mangler), 20):
        bid = mangler[i:i + 20]
        els = overpass(bid)
        if els is None:
            print('batch failed, run again later:', [p['slug'] for p in bid])
            continue
        for p in bid:
            bedst = None
            for e in els:
                c = e.get('center') or e
                if 'lat' not in c or meter(p, c) > 120:
                    continue
                a, b = norm(p['navn']), norm(e['tags']['name'])
                sc = difflib.SequenceMatcher(None, a, b).ratio() if a and b else 0
                if a and b and (a in b or b in a):
                    sc = max(sc, 0.9)
                if sc >= 0.75 and (bedst is None or sc > bedst[0]):
                    bedst = (sc, e)
            if bedst:
                e = bedst[1]
                oh = e['tags'].get('opening_hours')
                cache[p['slug']] = {'osm': f'{e["type"]}/{e["id"]}', 'navn': e['tags']['name'], 'oh': oh, 'uge': parse(oh) if oh else None}
            else:
                cache[p['slug']] = {'osm': None}
        CACHE.write_text(json.dumps(cache, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
        time.sleep(3)
    for v in cache.values():
        if v.get('oh'):
            v['uge'] = parse(v['oh'])
    CACHE.write_text(json.dumps(cache, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    med = sum(1 for p in steder if cache.get(p['slug'], {}).get('uge'))
    print(f'{len(steder)} places in Denmark, {sum(1 for p in steder if p["slug"] in cache)} looked up, {med} with usable hours')
    for slug, v in cache.items():
        if v.get('oh') and not v.get('uge'):
            print('  not parsed:', slug, v['oh'])


if __name__ == '__main__':
    main()
