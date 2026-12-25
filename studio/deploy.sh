#!/bin/bash
set -euo pipefail

host=ostmedbolle
here="$(cd "$(dirname "$0")" && pwd)"
root="$(dirname "$here")"
dist="$here/dist"

cd "$root"
node studio/build.mjs --strict

rsync -a --exclude='._*' --exclude='.DS_Store' "$dist/public/" "$host:studio/"
rsync -a --exclude='._*' --exclude='.DS_Store' "$dist/app/" "$host:studio-app/"
ssh "$host" 'mkdir -p ~/data/studio && chmod 700 ~/data/studio'

status=0
node tests/studio/headers.test.mjs https://studio.ostmedbolle.dk || status=$?

for pair in public:studio app:studio-app; do
  built="${pair%%:*}"
  remote="${pair##*:}"
  echo "In ~/$remote on the server but no longer in the build:"
  comm -13 \
    <(cd "$dist/$built" && find . -type f ! -name '._*' ! -name '.DS_Store' | LC_ALL=C sort) \
    <(ssh "$host" "cd $remote && find . -type f ! -name '._*' ! -name '.DS_Store' | LC_ALL=C sort")
done

exit "$status"
