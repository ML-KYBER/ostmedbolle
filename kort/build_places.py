import csv
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
CSV = ROOT / 'materiale' / 'BMO_data.csv'
COORDS = ROOT / 'kort' / 'steder.json'
OUT = ROOT / 'coming-soon' / 'map' / 'steder.js'


def num(v):
    v = (v or '').strip().replace(',', '.')
    return float(v) if v else None


def main():
    rows = list(csv.DictReader(open(CSV, encoding='utf-8-sig'), delimiter=';'))
    coords = json.load(open(COORDS, encoding='utf-8'))
    places, order, missing = {}, [], []
    for r in rows:
        key = f"{r['Navn']}|{r['By']}"
        visit = {
            'dato': r['Besøgt den'],
            'bolle': num(r['Bolle']), 'smor': num(r['Smør']), 'ost': num(r['Ost']), 'kaffe': num(r['Kaffe']), 'sodt': num(r['Sødt']),
            'bmo': num(r['BMO_Score']), 'kit': num(r['KIT_Score']),
            'ostetype': r['Oste_type'] if r['Oste_type'] and not r['Oste_type'].startswith('Ukendt') else None,
            'pris': num(r['Pris_BMO']), 'prisKit': num(r['Pris_kit']),
            'link': r['Link'] if r['Link'].startswith('https://www.instagram.com/') else None,
        }
        if key not in places:
            if key not in coords:
                missing.append(key)
                continue
            c = coords[key]
            places[key] = {'navn': r['Navn'], 'by': r['By'], 'lat': c['lat'], 'lon': c['lon'], 'besog': []}
            order.append(key)
        places[key]['besog'].append(visit)
    info, feats = [], []
    for i, key in enumerate(order):
        p = places[key]
        p['besog'].sort(key=lambda v: v['dato'], reverse=True)
        p['bun'] = i % 6 + 1
        info.append(p)
        s = p['besog'][0]['bmo']
        feats.append({'type': 'Feature', 'id': i, 'geometry': {'type': 'Point', 'coordinates': [p['lon'], p['lat']]},
                      'properties': {'i': i, 'b': p['bun'], 'n': s if s is not None else 0, 's': f'{s:.1f}'.replace('.', ',') if s is not None else ''}})
    geo = {'type': 'FeatureCollection', 'features': feats}
    OUT.write_text('export const steder = ' + json.dumps(info, ensure_ascii=False, separators=(',', ':')) + ';\nexport const punkter = ' + json.dumps(geo, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')
    print(len(info), 'places,', sum(len(p['besog']) for p in info), 'reviews;', len(missing), 'without coordinates:', ', '.join(missing))


if __name__ == '__main__':
    main()
