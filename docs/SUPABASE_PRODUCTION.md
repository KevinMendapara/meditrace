# Supabase production setup and recovery

MediTrace keeps application accounts and business records in PostgreSQL. It uses a private Supabase Storage bucket for report, complaint, and uploaded alert files. The backend service role key is server-only; do not place it in a `VITE_` variable or frontend bundle.

## Configure the application

1. Create a Supabase project and a **private** Storage bucket named `meditrace-private` (or set another `SUPABASE_STORAGE_BUCKET`). Keep the bucket private; application downloads go through the authenticated MediTrace API.
2. In the Supabase project settings, copy the project URL and the server-side secret/service-role key. Keep both only in the backend hosting environment.
3. Set these backend environment variables in the deployment:

   - `DATABASE_URL`: Supabase PostgreSQL connection URI using `postgresql+psycopg://...`. For Vercel/serverless, copy the **Transaction pooler** string (port `6543`) from the Connect panel and add `?sslmode=require`; URL-encode special characters in the password. The backend disables psycopg prepared statements and uses `NullPool` for this mode.
   - `SUPABASE_URL`: project URL, such as `https://PROJECT_REF.supabase.co`.
   - `SUPABASE_SERVICE_ROLE_KEY`: server-only secret key.
   - `SUPABASE_STORAGE_BUCKET=meditrace-private`.
   - `MEDTRACE_REQUIRE_REMOTE_STORAGE=true` so deployment fails on missing storage credentials instead of writing files to an ephemeral local disk.
   - `MEDTRACE_SEED_DEMO_DATA=false` and a strong `MEDTRACE_JWT_SECRET`.
   - `MEDTRACE_SIGNING_KEY_PEM_B64` for an ephemeral host such as Render Free. This is the base64-encoded, unencrypted Ed25519 PEM private key. It takes precedence over `MEDTRACE_SIGNING_KEY_PATH` and must stay the same across deploys. If the database already has package signatures, encode and use the existing key file so those signatures continue to verify. From the repository root, encode it with:
     ```powershell
     python -c "import base64, pathlib; print(base64.b64encode(pathlib.Path(r'backend/.keys/ed25519_private.pem').read_bytes()).decode())"
     ```
     Paste the output into the backend host's secret environment variable field only. Never put it in Vercel's `VITE_` variables or commit it to Git.
   - `MEDTRACE_CORS_ORIGINS`: exact deployed frontend origin(s).
4. Deploy the FastAPI backend and frontend separately, then set frontend `VITE_API_URL` to the backend URL. Start the backend once against the empty project; SQLAlchemy creates the application tables. Confirm sign-in, upload, and authenticated download before moving real records.
5. Before accepting customer reports, create the first platform reviewer once from a trusted machine with the production `DATABASE_URL` configured: `python .\scripts\bootstrap_admin.py`. This interactively prompts for the account and password. The startup process creates the role catalog but does not seed demo accounts in production.
6. Keep the database URL and secrets in the host's secret manager. Do not commit `.env` files or the storage backup directory.

To preserve an existing local SQLite database, stop the local app, create a fresh empty Supabase database, set `SOURCE_DATABASE_URL` to the local SQLite URL and `DATABASE_URL` to the target PostgreSQL URL, then run `python .\scripts\migrate_sqlite_to_postgres.py` once. The script copies all model tables in foreign-key order and refuses to copy into non-empty application tables. It copies all local rows, including demo rows if the source was seeded; review and clean the source before migrating if those records should not move.

Supabase Storage requests from this backend use the service key and bypass Storage policies. This is why the bucket must remain private and the backend download endpoint must remain authenticated.

## Database backup

Use the Supabase dashboard's backup/PITR features when available on the selected plan, and keep an independent logical dump for recovery. Supabase database backups do not include Storage file contents, so perform both backup steps below.

From PowerShell with PostgreSQL client tools installed, set the connection values from the Supabase **direct** database connection (or another connection supported by `pg_dump`). Replace the placeholders locally; never save the password in this document:

```powershell
$env:PGPASSWORD = '<database-password>'
pg_dump --host '<db-host>' --port 5432 --username 'postgres.<project-ref>' --dbname 'postgres' --schema public --format custom --no-owner --no-acl --file '.\backup\meditrace-public.dump'
Remove-Item Env:PGPASSWORD
```

Store the dump in encrypted, access-controlled off-site storage. Record the project reference and backup time. Schedule this command with Windows Task Scheduler or your organization's backup runner; this repository does not create a hosted schedule automatically.

## Storage backup

Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_STORAGE_BUCKET` in a protected shell, then run from the repository root:

```powershell
python .\scripts\backup_supabase_storage.py backup .\backup\meditrace-private
```

The command downloads the bucket, writes a manifest with byte counts and SHA-256 hashes, and keeps the original object paths. Encrypt and copy this directory with the database dump. Run it on the same schedule as the database backup.

## Restore procedure

1. Pause application writes and choose a fresh Supabase project or a verified empty application database. Do not restore over a live database without an approved change window and a separate current backup.
2. Restore the application schema and rows:

   ```powershell
   $env:PGPASSWORD = '<target-database-password>'
   pg_restore --host '<target-db-host>' --port 5432 --username 'postgres.<target-project-ref>' --dbname 'postgres' --schema public --no-owner --no-acl '.\backup\meditrace-public.dump'
   Remove-Item Env:PGPASSWORD
   ```

3. Create the private bucket with the same configured name in the target project. Set the target project URL, target service key, and bucket name in the protected shell.
4. Restore objects and verify the printed object count:

   ```powershell
   python .\scripts\backup_supabase_storage.py restore .\backup\meditrace-private
   ```

5. Point the backend to the target database and Storage project. Check login, a known record, one report download, and a checksum from the storage manifest before reopening writes.
6. Keep the original backup unchanged until the restored app has been reviewed and a new backup has completed.

## Reports and recall notifications

Customer complaints are assigned to an admin account and create a durable in-app notification for the reviewer. If a batch match identifies a manufacturer account, that account also receives an in-app notice. A recall request stays pending until an admin approves it. Approval updates batch/package status, holds matching retailer inventory, and creates one notification per affected retailer account. The current notification channel is the in-app notification center; email/SMS delivery needs a separately configured provider and delivery monitoring.

## Safety wording

The result card separately reports a manufacturer-record check and the alert-data comparison. “Not found in available alert data” means only that the current alert set did not match the submitted details. A traceability check cannot establish that a medicine is safe or replace regulatory oversight.
