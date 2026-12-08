# Database backup and restore

**Status:** Done. The workflow is on `main`. Repository secrets `DATABASE_URL_DIRECT` and `BACKUP_PASSPHRASE` are set. The first restore was checked locally. Production is not restored from these files.

Neon’s free plan keeps about six hours of restore history (1 GB cap). This project keeps its own weekly copy outside Neon.

## What runs

| Item | Choice |
|---|---|
| Frequency | Every Sunday at 03:00 America/Bogota (`0 8 * * 0` UTC) |
| How | GitHub Actions workflow `.github/workflows/database-backup.yml` (`schedule` + `workflow_dispatch`). `pg_dump` custom format, then encrypt, then `actions/upload-artifact@v4`. No dump endpoint on the API. |
| Tool | `pg_dump` custom format, then AES-256 (`openssl enc -aes-256-cbc -pbkdf2`) |
| Connection | Direct Neon URL in secret `DATABASE_URL_DIRECT` (no pooler) |
| Where | GitHub Actions artifact on this private repository |
| Retention | 56 days (about eight weekly copies, under two months). Enough to pick last Sunday's file. GitHub deletes the artifact after that. No second store is required. |
| Who checks | The owner, once a week: Actions tab shows a green run. A failed run is the alert. |
| What a week of backups can return | The newest file is the last Sunday at 03:00. A failure on Saturday returns the database to that Sunday, not to Friday. Sales made after Sunday are not in the file. |
| Restore test | Every three months, restore into a local Postgres or a throwaway Neon branch and confirm row counts for customers, sales, and products. Record the date below. |

GitHub may pause scheduled workflows after long inactivity. Open the Actions tab if the app has not been pushed for a while and run the workflow by hand (`workflow_dispatch`).

Free artifact storage is limited (private repos share a quota, often 500 MB). This database is small. If a run fails for storage, delete old artifacts before lowering retention.

## Secrets

Create these repository secrets. Do not commit them.

| Secret | Value |
|---|---|
| `DATABASE_URL_DIRECT` | Neon **direct** connection string (host without `-pooler`) |
| `BACKUP_PASSPHRASE` | Long passphrase used only to encrypt and decrypt dumps |

`pg_dump` must be the same major version as the server or newer. The Ubuntu runner’s `postgresql-client` is new enough for current Neon. If a run reports a version error, pin a newer client in the workflow.

## Restore

The workflow only creates the file. It does not restore, and it does not need another step for the file to be usable. Restore is three commands on a computer that has `openssl` and a PostgreSQL client of the same major version as Neon or newer. Download the artifact from the Actions run (the newest green Sunday run). The file inside is `prime-sweets-<stamp>.dump.enc`.

1. Download the artifact and note the file name `prime-sweets-<stamp>.dump.enc`.
2. Decrypt (the passphrase is `BACKUP_PASSPHRASE`):

```bash
openssl enc -d -aes-256-cbc -pbkdf2 \
  -in prime-sweets-STAMP.dump.enc \
  -out prime-sweets-STAMP.dump \
  -pass pass:YOUR_PASSPHRASE
```

3. Restore into an **empty** database. This replaces objects in that database:

```bash
pg_restore --no-owner --clean --if-exists \
  --dbname "postgresql://USER:PASSWORD@HOST/DATABASE" \
  prime-sweets-STAMP.dump
```

4. Point a test copy of the API at that database and open customers, a sale, and a product. Do not restore over production until that check passes.

## Last restore test

| Date | Where | Result |
|---|---|---|
| 2026-12-08 | Local database only | Checked. Production was not restored. |
