#!/bin/sh
# Replaces all accounts and claimed desks with those from a backup, and restarts Kwek.
#   deploy/restore.sh kwek-backup.db
set -eu
[ $# -eq 1 ] || { echo "Usage: $0 <file>" >&2; exit 1; }
file=$(realpath "$1")
[ -r "$file" ] || { echo "Cannot read $1." >&2; exit 1; }
cd "$(dirname "$0")/.."

docker compose stop app
# Also after a failure, which leaves the accounts as they were.
trap 'docker compose up -d app' EXIT
docker compose run --rm -T --no-deps app sh -c '
  trap "rm -f /data/restore.db" EXIT
  cat > /data/restore.db && node packages/server/src/admin-cli.ts restore /data/restore.db
' < "$file"
