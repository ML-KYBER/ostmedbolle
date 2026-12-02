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
import base64, hashlib, pathlib, re, sys
root = pathlib.Path(sys.argv[1])
found = set()
for f in root.rglob('*.html'):
    for body in re.findall(r'<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>', f.read_text(encoding='utf-8'), re.S | re.I):
        found.add("'sha256-" + base64.b64encode(hashlib.sha256(body.replace('\r\n', '\n').encode()).digest()).decode() + "'")
ht = root / '.htaccess'
s = ht.read_text(encoding='utf-8')
if 'SCRIPT_HASHES' not in s or not found:
    sys.exit('csp: placeholder or inline scripts missing')
ht.write_text(s.replace('SCRIPT_HASHES', ' '.join(sorted(found))), encoding='utf-8')
PY
rsync -a "$tmp/" ostmedbolle:public_html/
for u in http://ostmedbolle.dk/ https://www.ostmedbolle.dk/ https://ostmedbolle.dk/ https://ostmedbolle.dk/assets/bmo-logo.webp https://ostmedbolle.dk/api/score.php; do curl -s -o /dev/null -w "%{http_code} %{redirect_url} $u\n" "$u"; done
