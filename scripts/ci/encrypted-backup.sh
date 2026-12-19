#!/usr/bin/env bash
# Makes the weekly encrypted database backup (.github/workflows/db-backup.yml,
# ROADMAP R-2). Reads production through a read-only role, writes a pg_dump and
# the repo's JSON backup into a private temporary folder, checks both, and
# encrypts them together with age to the owner's public key. Only the encrypted
# file leaves this script; the plaintext is shredded on the way out, pass or fail.
#
# Needs: DB_URL (a read-only Neon connection string), RECIPIENT (an age public
# key), PG_MAJOR (the pg_dump version on PATH), and the repo's npm dependencies.
# Writes `name` and `file` to GITHUB_OUTPUT for the upload step.
set -euo pipefail

: "${DB_URL:?DB_URL is not set}"
: "${RECIPIENT:?RECIPIENT is not set}"
: "${PG_MAJOR:?PG_MAJOR is not set}"

# Hide the password on its own too, in case a tool prints it without the rest of the URL.
node -e '
  const u = new URL(process.env.DB_URL);
  if (u.password) console.log(`::add-mask::${decodeURIComponent(u.password)}`);
'

umask 077
work="$(mktemp -d "${RUNNER_TEMP:-/tmp}/osp-backup.XXXXXX")"
plain="$work/plain"
mkdir "$plain"
cleanup() {
  find "$plain" -type f -exec shred -u {} + 2>/dev/null || true
  rmdir "$plain" 2>/dev/null || true
}
trap cleanup EXIT

sql() { psql "$DB_URL" -X -A -t -q -v ON_ERROR_STOP=1 -c "$1"; }

server_major=$(($(sql 'show server_version_num') / 10000))
if ((server_major > PG_MAJOR)); then
  echo "::error::The database runs Postgres $server_major; raise PG_MAJOR in db-backup.yml to match."
  exit 1
fi

# The backup must not be able to change anything: refuse a role that can write.
writable=$(sql "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r'
  and has_table_privilege(c.oid, 'INSERT, UPDATE, DELETE, TRUNCATE')")
if [[ "$writable" != "0" ]]; then
  echo "::error::BACKUP_DATABASE_URL can write to $writable table(s). Use the read-only role from docs/backup-restore.md."
  exit 1
fi

# 1. pg_dump, custom format. Logins and rate-limit counters are left out on purpose.
pg_dump "$DB_URL" --format=custom --no-owner --no-privileges \
  --exclude-table-data=public.sessions --exclude-table-data=public.rate_limits \
  --file "$plain/onesmallphoto.dump"
pg_restore --list "$plain/onesmallphoto.dump" > /dev/null
echo "pg_dump: $(stat -c %s "$plain/onesmallphoto.dump") bytes, readable by pg_restore $PG_MAJOR"

# 2. The repo's own JSON backup, which scripts/db-restore.mjs loads and checks.
DATABASE_URL="$DB_URL" node scripts/db-backup.mjs "$plain/onesmallphoto-db.json"
node scripts/verify-backup.mjs "$plain/onesmallphoto-db.json"

# 3. Both files in one tar, encrypted to the owner's public key.
stamp="$(date -u +%Y-%m-%d)"
out="$work/onesmallphoto-db-$stamp.tar.age"
tar -C "$plain" -cf - onesmallphoto.dump onesmallphoto-db.json | age -r "$RECIPIENT" -o "$out"
if ! head -c 21 "$out" | grep -q '^age-encryption.org/v1'; then
  echo "::error::The encrypted file does not look like age output."
  exit 1
fi
echo "Encrypted backup: $(stat -c %s "$out") bytes, SHA-256 $(sha256sum "$out" | cut -d' ' -f1)"

{
  echo "name=onesmallphoto-db-$stamp-run$GITHUB_RUN_ID"
  echo "file=$out"
} >> "$GITHUB_OUTPUT"
