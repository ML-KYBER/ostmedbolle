#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
rsync -a --exclude '._*' --exclude '.DS_Store' coming-soon/ "$tmp/"
find "$tmp" -type d -exec chmod 755 {} +
find "$tmp" -type f -exec chmod 644 {} +
rsync -a "$tmp/" ostmedbolle:public_html/
for u in http://ostmedbolle.dk/ https://www.ostmedbolle.dk/ https://ostmedbolle.dk/ https://ostmedbolle.dk/assets/bmo-logo.webp; do curl -s -o /dev/null -w "%{http_code} %{redirect_url} $u\n" "$u"; done
