# Automatic backups

The backend runs an encrypted database backup at startup and every hour while the process is running. It also syncs new or changed images from the Cloudinary `evocore/` folder. Database dumps and Cloudinary media are kept locally for seven days by default.

Configure these values in `evocore-backend/.env`:

```env
BACKUP_ENABLED=true
BACKUP_DIRECTORY=./backups
BACKUP_RETENTION_DAYS=7
BACKUP_ENCRYPTION_KEY=<a private random value of at least 32 bytes>
```

Generate a key locally with:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Keep the key separately and do not lose it: encrypted backups cannot be restored without it. The backup directory is ignored by Git. PostgreSQL client tools are required; `pg_dump` is detected from `PATH` or a standard Windows PostgreSQL installation. Set `PG_DUMP_PATH` if it is installed elsewhere.

To run a backup immediately:

```powershell
npm run backup:run
```

To decrypt a database dump before restoring it:

```powershell
npm run backup:decrypt -- "backups/database/<backup-file>.dump.enc"
```

Restore the decrypted custom-format dump into an empty PostgreSQL database using the matching `pg_restore` client:

```powershell
$env:PGDATABASE = $env:DATABASE_URL
pg_restore --no-owner --no-acl --dbname="$env:PGDATABASE" "backups/database/<backup-file>.dump.enc.dump"
```

The decrypted file contains sensitive data. Store and remove it securely after restoration. Local backups do not protect against loss of the server itself.
