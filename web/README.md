# ConstructFlow – the real app

The confirmed prototype stays in `../prototype` and is not changed. This folder is the production version (see `../docs/ConstructFlow-Build-Plan.md`).

- `public/` – the app's screens. `public/js/rules.js` holds every money rule and is used by both the phone and the server.
- `src/` – the server (Next.js). `prisma/` – the MySQL tables.
- `tests/` – the rules by hand-worked examples, against the prototype, and through MySQL.

First time: copy `.env.example` to `.env`, then run `npm install` and `npm run db:migrate`. The app starts empty; `npm run db:sample` fills an empty development database with the prototype's sample data and gallery photos (`scripts/sample/`), and creates the sample owner if there is no owner yet.

Then `npm run dev` starts the app and `npm test` runs the tests. The tests empty and refill their own databases, whose names end in `_test`.

## Login

Create the owner once. The temporary PIN is the last 4 digits of the phone number; the app asks for a new one at the first login and opens nothing before that:

    npm run owner -- create "Full name" 9447100000

`npm run owner -- pin 9447100000` sets the temporary PIN again and logs out all devices. `npm run owner -- link 9447100000` prints a link to choose one instead. Whoever knows the phone number also knows the temporary PIN, so log in and replace it at once.

The PIN is kept as a plain number in the `users` table (`pin`, and `pinTemporary` = 1 until it is replaced), by the owner's decision. Whoever can read the database can log in, so keep it and its copies private. Backups made by the app leave the PIN out.
While developing, "Forgot PIN?" prints its link in the terminal instead of sending it.

- `src/lib/api.ts` – every route is made with `ownerRoute` (login needed) or `publicRoute`. A test fails if a new route has no login.
- `public/js/auth.js` – the PIN and fingerprint lock on the device.

## Records and sync

- `public/js/store.js` – the records, waiting entries and photos on the device (IndexedDB), and sending them.
- `src/app/api/sync/route.ts` – receives changes and returns what is new. `src/lib/sync/` checks and saves them, each change once and completely.
- `FIELDS` and `checkRecord` in `public/js/rules.js` – the checks used by both the forms and the server. A new field must be added there, in `src/lib/sync/tables.ts` and in `prisma/schema.prisma`.

## Photos and documents

- `public/js/store.js` keeps what is waiting and what was opened on the device, uploads files in parts after each sync, and fetches files of other devices.
- `src/app/api/files/[id]/route.ts` sends and receives the parts, only with a valid login. `src/lib/files.ts` checks them.
- `src/lib/storage.ts` decides where they are kept: a private folder (`FILES_DIR`, or `storage/` when it is empty), or private S3-type storage when the `S3_` lines in `.env` are filled in. On Vercel the S3 lines are needed. The bucket must not be public.
- Moving to other storage: copy everything under `files/` with the same names. The daily backup copies them too.

## Totals, backup and restore

- `src/lib/totals.ts` – totals added up by the database, without the money rules. The app's "Check the totals" and every restore compare against them.
- `src/lib/backup.ts` – makes, checks and restores backups. A new table must be added to `BACKED_UP` there; a test fails if it is forgotten.
- Where: `BACKUP_DIR` (`backups/` when it is empty) or the `BACKUP_S3_` lines in `.env`. Use another disk or bucket than for the database and photos: a backup on the same disk is lost with it.
- When: a server that keeps running starts it itself (`src/instrumentation.ts`, after 2:00 Indian time). On Vercel, `vercel.json` calls `/api/cron/backup` at that time; set `CRON_SECRET`.

By hand:

    npm run backup
    npm run backup -- list
    npm run backup -- check

To restore, use a new database name. The records in use are never touched:

    npm run backup -- restore latest --into constructflow_restored --files storage-restored

Instead of `latest`, give a name from the list or the path of a downloaded file. Then set `DATABASE_URL` to the new database and `FILES_DIR` to the new folder (or copy the files to the bucket), restart, and set a temporary PIN with `npm run owner -- pin <phone number>`, because PINs are not in a backup.
