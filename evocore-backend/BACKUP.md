# Automatic backups

The backend runs an encrypted database backup at startup and every hour while the process is running. It also syncs images from the Cloudinary `evocore/` folder. Database dumps and Cloudinary media are kept locally for seven days by default. When Neon Object Storage is configured, encrypted database dumps, encrypted media, and manifests are also uploaded to a private S3-compatible bucket. Remote synchronization must complete before the backup run is reported as successful.

## Monitoring, retry, and email alerts

The scheduler emits one-line JSON events to the application log with an ISO-8601 timestamp, event name, duration, attempt number, and media counts when available. Events include `backup_succeeded`, `backup_retry_scheduled`, and `backup_failed`. Error messages are truncated and connection credentials are never logged.

A single retry is attempted after a five-second backoff for likely transient network, connection, rate-limit, and HTTP 5xx failures. Configuration errors, authentication/permission failures, and PostgreSQL server-parameter errors are not retried automatically. The hourly scheduler prevents overlapping runs.

To receive an email after a backup has definitively failed (including after the configured retry), set `BACKUP_ALERT_EMAIL` to an operational mailbox. The existing Resend integration must also have `RESEND_API_KEY` and `RESEND_FROM_EMAIL` configured. If no alert recipient is configured, the scheduler records `backup_alert_skipped` and continues. If email delivery fails, `backup_alert_failed` is logged; email delivery never interrupts backup scheduling. The alert contains the time, attempt count, a short error summary, and directs the operator to Railway logs. It does not contain credentials or backup contents.

Configure these values in `evocore-backend/.env`:

```env
BACKUP_ENABLED=true
BACKUP_DIRECTORY=./backups
BACKUP_RETENTION_DAYS=7
BACKUP_ENCRYPTION_KEY=<a private random value of at least 32 bytes>
BACKUP_ALERT_EMAIL=<operational mailbox for backup failure alerts>
RESEND_API_KEY=<Resend API key>
RESEND_FROM_EMAIL=<verified sender address>
AWS_ENDPOINT_URL_S3=<Neon branch S3 endpoint>
AWS_REGION=us-east-2
AWS_ACCESS_KEY_ID=<Neon branch access key>
AWS_SECRET_ACCESS_KEY=<Neon branch secret key>
BACKUP_S3_BUCKET=evocore-backups
BACKUP_REMOTE_REQUIRED=true
```

Generate a key locally with:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Keep the key separately and do not lose it: encrypted backups cannot be restored without it. The backup directory is ignored by Git. For remote backups, create a **private** bucket on the intended Neon production branch and provide that branch's S3 credentials through the AWS-standard variables above. Neon exposes these credentials through its branch environment (`neon env pull`); do not commit them, put them in source control, or reuse credentials from another branch. Set `BACKUP_REMOTE_REQUIRED=true` in production so a missing or failed remote upload makes the scheduled backup fail visibly instead of being treated as a successful off-site backup. If remote storage is not configured and this flag is not true, the service retains local-only behavior. The application does not create buckets or modify cloud credentials automatically.

Remote objects use the `evocore-backups/` prefix. Database dumps and manifests follow the configured retention period; media objects still referenced by retained manifests are preserved. Remote uploads use streaming request bodies and AWS Signature Version 4. Each media manifest records the Cloudinary `asset_id`, `public_id`, `resource_type`, delivery `type`, version, format, and encrypted file name. The `public_id` and resource/delivery types are required to recreate assets under their original Cloudinary identifiers; manifests created before these fields were added are not sufficient for a guaranteed identity-preserving media restore. A successful upload is not a substitute for a periodic restore drill.

PostgreSQL client tools are required; `pg_dump` is detected from `PATH` or a standard Windows PostgreSQL installation. Set `PG_DUMP_PATH` if it is installed elsewhere.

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
$env.PGDATABASE = $env.DATABASE_URL
pg_restore --no-owner --no-acl --dbname="$env:PGDATABASE" "backups/database/<backup-file>.dump.enc.dump"
```

The decrypted file contains sensitive data. Store and remove it securely after restoration. Local backups do not protect against loss of the server itself. Remote backups are the off-site copy; periodically test downloading, decrypting, and restoring a database dump and the media manifest in an isolated environment before relying on them for disaster recovery.

## Cloudinary media restore drill

Run the isolated media restore drill with:

```powershell
npm run backup:media-restore-drill
```

The command reads the latest remote media manifest, downloads each encrypted object from the private bucket, authenticates/decrypts it with `BACKUP_ENCRYPTION_KEY`, uploads the bytes under a unique `evocore-drill/<run-id>/` Cloudinary prefix, downloads each temporary asset again, and compares SHA-256 hashes. It then deletes only the temporary drill assets. It does not overwrite or delete original `evocore/` assets. Run it only in a one-off isolated service with references to the production backup-storage and Cloudinary credentials; do not configure a production database URL.

A successful drill proves that the remote media objects can be downloaded, decrypted, uploaded to Cloudinary, and recovered byte-for-byte. The temporary prefix is intentionally different from the original `public_id` so the test cannot overwrite a live asset. The original `public_id`, resource type, and delivery type remain available in the manifest for a controlled recovery when needed.

**Restore drill executed 2026-12-21:** 2 media assets were downloaded from the remote manifest, decrypted, uploaded under an isolated temporary prefix, downloaded again, and SHA-256 verified. Cleanup of the temporary Cloudinary assets completed successfully. No original Cloudinary assets or production database records were modified.
