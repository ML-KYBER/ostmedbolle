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
rsync -a "$tmp/" ostmedbolle:public_html/
for u in http://ostmedbolle.dk/ https://www.ostmedbolle.dk/ https://ostmedbolle.dk/ https://ostmedbolle.dk/assets/bmo-logo.webp https://ostmedbolle.dk/api/score.php; do curl -s -o /dev/null -w "%{http_code} %{redirect_url} $u\n" "$u"; done
