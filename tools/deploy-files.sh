#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
LIST="${1:?usage: tools/deploy-files.sh LIST [go], LIST holds one site path per line}"
LIST="$(cd "$(dirname "$LIST")" && pwd)/$(basename "$LIST")"
find site -name "*.php" -not -name "._*" -exec php -l {} \; | grep -v "^No syntax errors" && exit 1
while read -r f; do case "$f" in *.js) node --check "site/$f";; esac; done < "$LIST"
while read -r f; do case "$f" in *.html)
  if [ "$f" = index.html ]; then
    [ "$(grep -c '<script[^>]*>' site/$f)" = 4 ] && [ "$(grep -c '<style' site/$f)" = 1 ] || { echo "index.html inline blocks changed"; exit 1; }
  else
    inline=$(( $(grep -c '<script[^>]*>' "site/$f" || true) - $(grep -c '<script[^>]*src=' "site/$f" || true) ))
    if { [ "$inline" -gt 0 ] || grep -q '<style' "site/$f"; } && ! grep -qx '.htaccess' "$LIST"; then
      csp=$(mktemp)
      rsync -a ostmedbolle:public_html/.htaccess "$csp" < /dev/null
      python3 - "site/$f" "$csp" <<'PY' || { rm -f "$csp"; echo "inline script or style in $f is not hashed in the live CSP"; exit 1; }
import base64, hashlib, re, sys
text = open(sys.argv[1], encoding='utf-8').read()
csp = open(sys.argv[2], encoding='utf-8').read()
sha = lambda body: "'sha256-" + base64.b64encode(hashlib.sha256(body.replace('\r\n', '\n').encode()).digest()).decode() + "'"
bodies = re.findall(r'<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>', text, re.S | re.I)
bodies += re.findall(r'<style[^>]*>(.*?)</style>', text, re.S | re.I)
sys.exit(any(sha(b) not in csp for b in bodies))
PY
      rm -f "$csp"
    fi
  fi;; esac; done < "$LIST"
grep -l -i 'example' $(sed 's#^#site/#' "$LIST") && { echo "host name in a deploy file"; exit 1; }
grep -l $'\xe2\x80\x94' $(sed 's#^#site/#' "$LIST") && { echo "em dash in a deploy file"; exit 1; }
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
rsync -a --exclude '._*' --exclude '.DS_Store' site/ "$tmp/"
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
if grep -qx '.htaccess' "$LIST"; then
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
live=$(mktemp)
rsync -a ostmedbolle:public_html/.htaccess "$live"
diff <(grep -v sha256 "$live") <(grep -v sha256 "$tmp/.htaccess") || { echo ".htaccess differs from live beyond the hashes"; exit 1; }
fi
rsync -anic --out-format="%i %n" --files-from="$LIST" "$tmp/" ostmedbolle:public_html/ > "$LIST.plan"
grep -c '' "$LIST.plan"; grep -v '^<f\|^cd' "$LIST.plan" || true
if [ "${2:-}" = go ]; then
  rsync -a --files-from="$LIST" "$tmp/" ostmedbolle:public_html/
  for u in https://ostmedbolle.dk/ https://ostmedbolle.dk/bag/ https://ostmedbolle.dk/bydel/ https://ostmedbolle.dk/horoskop/ https://ostmedbolle.dk/boersen/ https://ostmedbolle.dk/galaksen/ https://ostmedbolle.dk/taarnet/ https://ostmedbolle.dk/havet/ https://ostmedbolle.dk/jul/ https://ostmedbolle.dk/kort/ https://ostmedbolle.dk/indeks/ https://ostmedbolle.dk/regnskab/ https://ostmedbolle.dk/assets/js/town/universe.js https://ostmedbolle.dk/assets/js/page/site-menu.js https://ostmedbolle.dk/assets/css/site-menu.css https://ostmedbolle.dk/llms.txt https://ostmedbolle.dk/api/score.php; do curl -s -o /dev/null -w "%{http_code} %{redirect_url} $u\n" "$u"; done
fi
