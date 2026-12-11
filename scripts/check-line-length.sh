#!/bin/sh
# Fails if a line is longer than 80 columns. Prettier keeps code within 80
# where it can, but it leaves long strings, attributes and URLs alone, so
# this catches what it misses. With no arguments it checks every tracked
# file Prettier formats; otherwise it checks the files given.

limit=80

if [ "$#" -eq 0 ]; then
  set -- $(git ls-files -- '*.html' '*.js' '*.css' '*.md' '*.json' \
    ':!vendor/' ':!package-lock.json')
fi

status=0
for file in "$@"; do
  [ -f "$file" ] || continue
  awk -v limit="$limit" '
    { n = length($0) }
    n > limit { printf "%s:%d: %d columns\n", FILENAME, FNR, n; bad = 1 }
    END { exit bad }
  ' "$file" || status=1
done

if [ "$status" -ne 0 ]; then
  echo "Lines above are longer than $limit columns." >&2
fi
exit "$status"
