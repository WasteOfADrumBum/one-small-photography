# Encrypted weekly database backup and restore drill

The **Database backup** workflow (`.github/workflows/db-backup.yml`, ROADMAP R-2) runs every Monday
at 08:23 UTC and on demand. It reads production through a read-only Neon role, makes a `pg_dump`
and the repo's JSON backup (`scripts/db-backup.mjs`), checks both, and encrypts them together with
[age](https://age-encryption.org) to your public key. Only the encrypted `.tar.age` file is uploaded,
as a workflow artifact kept for 56 days (the last 8 weeks). Logins (`sessions`) and rate-limit
counters are left out, as in every backup.

The repository is public, so artifacts can be downloaded by anyone signed in to GitHub. That's why
the file is encrypted before upload and the private key never goes to GitHub: without it the file
is unreadable, including to the workflow itself. A failed run opens a `production-alert` issue
("Weekly database backup failed"); the next good run closes it.

Until the secret and the variable below exist, the job prints "Backup skipped" and passes.

## One-time setup (owner)

### 1. A read-only role in Neon

In the Neon console open **Project OneSmallPhoto → SQL Editor**, pick the **production** branch
and the site's database (`neondb` unless you renamed it), and run this with a long random password
of your own (a password manager can make one; Neon wants about 60 bits of randomness):

```sql
CREATE ROLE backup_reader WITH LOGIN PASSWORD 'paste-a-long-random-password-here';
ALTER ROLE backup_reader SET default_transaction_read_only = on;
GRANT CONNECT ON DATABASE neondb TO backup_reader;
GRANT USAGE ON SCHEMA public, drizzle TO backup_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA public, drizzle TO backup_reader;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public, drizzle TO backup_reader;
-- Tables that future migrations add (they're created by neondb_owner):
ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public GRANT SELECT ON TABLES TO backup_reader;
ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public GRANT SELECT ON SEQUENCES TO backup_reader;
```

Its connection string is the production one with `backup_reader` and that password in place of
`neondb_owner` and its password. Use the **direct** host (no `-pooler` in the name):
`postgresql://backup_reader:<password>@<endpoint>.<region>.aws.neon.tech/neondb?sslmode=require`.
The workflow refuses to run if this role can write to any table.

### 2. An age key pair, made on your own computer

Install age (Windows: `winget install --id FiloSottile.age`; macOS: `brew install age`), then:

```sh
age-keygen -o onesmallphoto-backup-key.txt
```

It prints `Public key: age1...`. The **public** key goes to GitHub in the next step. The key file is
the **private** key: keep it offline and in two places (for example your password manager and the
`K:\` drive), never in the repo, email or a shared folder. Without it no backup can be read.

### 3. Tell GitHub

In [Settings → Secrets and variables → Actions](https://github.com/WasteOfADrumBum/one-small-photography/settings/secrets/actions):

- **Secrets** tab → **New repository secret**: name `BACKUP_DATABASE_URL`, value the read-only
  connection string from step 1.
- **Variables** tab → **New repository variable**: name `BACKUP_AGE_RECIPIENT`, value the
  `age1...` public key from step 2.

Then [Actions → Database backup → Run workflow](https://github.com/WasteOfADrumBum/one-small-photography/actions/workflows/db-backup.yml)
once and do the drill below.

## Restore drill (do it after setup, then every few months)

1. Open the latest successful **Database backup** run and download its artifact
   (`onesmallphoto-db-<date>-run<id>`). GitHub delivers it as a `.zip`; unzip it to get
   `onesmallphoto-db-<date>.tar.age`.
2. Decrypt and unpack it somewhere private:

   ```sh
   age -d -i onesmallphoto-backup-key.txt -o backup.tar onesmallphoto-db-<date>.tar.age
   tar -xf backup.tar   # onesmallphoto-db.json and onesmallphoto.dump
   node scripts/verify-backup.mjs onesmallphoto-db.json
   ```

3. In Neon create a throwaway branch (`restore-drill-<date>`) and in it a new empty database, as in
   [RECOVERY.md section 3](RECOVERY.md#3-restoring-the-database). Load the JSON backup:

   ```sh
   DATABASE_URL='<URL of the new empty database>' node scripts/db-restore.mjs onesmallphoto-db.json
   ```

   It applies the migrations, loads every row and checks the counts against the file; compare
   them with the live site's albums and photos. (The `pg_dump` copy is the fallback:
   `pg_restore --no-owner --no-privileges -d '<URL of another empty database>' onesmallphoto.dump`
   with `pg_restore` 18 or newer.)

4. Delete the throwaway branch and the decrypted files (`backup.tar`, the `.json`, the `.dump`).
5. Note the date in `docs/RELEASE.md` section 6.

## Good to know

- GitHub turns off scheduled workflows in a public repository after 60 days without activity and
  emails you first; re-enable it from the Actions tab.
- Rotating: run step 1's `ALTER ROLE backup_reader WITH PASSWORD '...'` and update the secret. A new
  key pair only affects new backups; keep the old private key until its backups have expired.
- If Neon moves to a newer Postgres, raise `PG_MAJOR` in the workflow; it stops with a clear message
  until then.
