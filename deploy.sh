#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
find coming-soon -name "*.php" -not -name "._*" -exec php -l {} \; | grep -v "^No syntax errors" && exit 1
find coming-soon -name "*.js" -not -name "._*" -exec node --check {} \;
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
rsync -a --exclude '._*' --exclude '.DS_Store' coming-soon/ "$tmp/"
find "$tmp" -type d -exec chmod 755 {} +
find "$tmp" -type f -exec chmod 644 {} +
python3 - "$tmp" <<'PY'
import pathlib, sys
root = pathlib.Path(sys.argv[1])
lines = []
for line in (root / 'index.html').read_text(encoding='utf-8').split('\n'):
    if not (line.startswith('<!--') and line.endswith('-->')):
        break
    lines.append(line)
if not any(line[4:-3].strip() for line in lines):
    sys.exit('stamp: no credit box at the top of index.html')
code = ['/*' + line[4:-3] + '*/' for line in lines]
boxes = {'.html': '\n'.join(lines), '.css': '\n'.join(code), '.js': '\n'.join(code)}
for f in sorted(root.rglob('*')):
    rel = f.relative_to(root).as_posix()
    if not f.is_file() or f.suffix not in boxes or rel.startswith(('assets/three/', 'kort/lib/')):
        continue
    text = f.read_text(encoding='utf-8')
    bom = '\ufeff' if text.startswith('\ufeff') else ''
    text = text[len(bom):]
    if not text.startswith(boxes[f.suffix]):
        f.write_text(bom + boxes[f.suffix] + '\n\n' + text, encoding='utf-8')
PY
python3 - "$tmp" <<'PY'
import base64, hashlib, pathlib, re, sys
root = pathlib.Path(sys.argv[1])
sha = lambda body: "'sha256-" + base64.b64encode(hashlib.sha256(body.replace('\r\n', '\n').encode()).digest()).decode() + "'"
found, styles = set(), set()
for f in root.rglob('*.html'):
    text = f.read_text(encoding='utf-8')
    found |= {sha(b) for b in re.findall(r'<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>', text, re.S | re.I)}
    styles |= {sha(b) for b in re.findall(r'<style[^>]*>(.*?)</style>', text, re.S | re.I)}
ht = root / '.htaccess'
s = ht.read_text(encoding='utf-8')
if 'SCRIPT_HASHES' not in s or 'STYLE_HASHES' not in s or not found or not styles:
    sys.exit('csp: placeholder, inline scripts or styles missing')
ht.write_text(s.replace('SCRIPT_HASHES', ' '.join(sorted(found))).replace('STYLE_HASHES', ' '.join(sorted(styles))), encoding='utf-8')
PY
rsync -a "$tmp/" ostmedbolle:public_html/
for u in http://ostmedbolle.dk/ https://www.ostmedbolle.dk/ https://ostmedbolle.dk/ https://ostmedbolle.dk/assets/bmo-logo.webp https://ostmedbolle.dk/api/score.php https://ostmedbolle.dk/robots.txt https://ostmedbolle.dk/findes-ikke https://ostmedbolle.dk/kort/findes-ikke; do curl -s -o /dev/null -w "%{http_code} %{redirect_url} $u\n" "$u"; done
