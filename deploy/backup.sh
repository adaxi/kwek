#!/bin/sh
# Saves all accounts and claimed desks in a file. Kwek keeps running.
#   deploy/backup.sh kwek-backup.db
set -eu
[ $# -eq 1 ] || { echo "Usage: $0 <file>" >&2; exit 1; }
file=$(realpath "$1")
[ ! -e "$file" ] || { echo "$1 already exists." >&2; exit 1; }
cd "$(dirname "$0")/.."

umask 077
trap 'rm -f "$file.part"' EXIT
docker compose exec -T app sh -c '
  trap "rm -f /data/backup.db" EXIT
  rm -f /data/backup.db
  node packages/server/src/admin-cli.ts backup /data/backup.db >/dev/null && cat /data/backup.db
' > "$file.part"
mv "$file.part" "$file"
echo "Saved all accounts in $1."
