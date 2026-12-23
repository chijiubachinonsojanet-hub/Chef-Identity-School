# Chef Identity Hospitality Academy (CIHA): website + back office

*Education Beyond Seasoning*

A one-page website. Every word, image, phone number and section on it can be edited from a back office at `/admin`.

It runs in two ways:

| | Vercel (serverless) | Docker / Railway / any Node host |
|---|---|---|
| Entry point | `api/index.js` (a Vercel Function) | `server.js` (`app.listen`) |
| Content, history, activity, sessions | Supabase Postgres | files in the `/data` volume, or Supabase if configured |
| Images | Vercel Blob | `/data/uploads`, or Vercel Blob if configured |

Both use the same Express app (`app.js`).

## Deploy on Vercel

One-time setup:

1. **Supabase.** Create a project at supabase.com. Open **SQL Editor**, click **New query**, paste all of `supabase/schema.sql` and click **Run**. Running it again is safe.
2. **Vercel Blob.** In the Vercel project, open **Storage**, click **Create** and choose **Blob**. Select **Public** access, then connect the store to this project for Production, Preview and Development. This adds `BLOB_READ_WRITE_TOKEN` automatically.
3. **Environment variables.** In the Vercel project, go to **Settings**, then **Environment Variables**. Add these for **Production** (and Preview if you use preview deployments):

   | Name | Value | Sensitive? |
   |---|---|---|
   | `ADMIN_PASSWORD` | the back-office password (10+ characters, letters and numbers) | yes |
   | `SUPABASE_URL` | Supabase, then **Project Settings**, then **API**: the Project URL (`https://<ref>.supabase.co`) | no |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase, then **Project Settings**, then **API Keys**: the `service_role` key or a `sb_secret_…` secret key | **yes** |
   | `BLOB_READ_WRITE_TOKEN` | added by step 2 (check that it is there) | yes |

   `SECURE_COOKIES` and `TRUST_PROXY` are not needed on Vercel. Cookies are always `Secure` there, and the client IP comes from Vercel's own headers.
4. **Deploy.** Push to the connected GitHub branch, or click **Redeploy**. `vercel.json` sets everything else:
   - no framework preset
   - `public/` served from the CDN
   - all other requests go to `api/index.js`
   - the views, content and admin files are bundled into the function
5. **Check.** Open `/healthz`. It should return `{"ok":true,"storage":"cloud"}`. Then sign in at `/admin`.

If a variable is missing, the site does not crash. It answers 503, and `/admin` says what is missing.

**Changing the password:** change `ADMIN_PASSWORD` in Vercel and redeploy. Everyone is signed out.

### Moving existing content (migration)

If the site already ran on Docker, copy its data out of the volume first:

```bash
docker run --rm -v ciha-data:/data -v "$PWD":/backup alpine tar czf /backup/ciha-data.tgz -C /data .
mkdir ciha-data && tar xzf ciha-data.tgz -C ciha-data
```

Then create `.env.migrate`. It is git-ignored. Put in it the production `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `BLOB_READ_WRITE_TOKEN`. In Vercel, the Blob store's **.env.local** tab shows the token. Then run:

```bash
npm ci
node --env-file=.env.migrate scripts/migrate.js --data-dir ./ciha-data --dry-run   # shows what would happen
node --env-file=.env.migrate scripts/migrate.js --data-dir ./ciha-data             # migrates and verifies
```

The script:
- uploads `uploads/` to Blob and rewrites image references to the Blob URLs
- imports the published content and the draft, version history and activity log
- verifies everything at the end

It is safe to run more than once. It never changes or deletes anything in the data folder. It never overwrites content that has been edited in production: content is imported only while the database is empty or still holds the untouched default content. Old `/uploads/<name>` links keep working, because they redirect to Blob.

## Run with Docker

```bash
docker compose up -d --build
```

- Website: http://localhost:8090
- Back office: http://localhost:8090/admin

### Set the back-office password

The back office uses **one password**: no username, no setup code.

1. In the project folder, create a file named `.env` containing one line:
   ```
   ADMIN_PASSWORD=YourStrongPassword123
   ```
   Use at least 10 characters, with letters and numbers. `.env` is git-ignored and is never copied into the image.
2. Apply it: `docker compose up -d`
3. Open `/admin` and enter the password.

**To change or reset the password:** edit `.env`, then run `docker compose up -d`. Restarting also signs everyone out.

**On a hosting platform:** set `ADMIN_PASSWORD` in the platform's *Environment variables* settings instead of a `.env` file. On Railway and similar hosts, also set `SECURE_COOKIES=true` and `TRUST_PROXY=1`. To use Supabase and Blob instead of a volume, set the three cloud variables as well (see `.env.example`).

If no password is set, the website still works but the back office stays locked.

## What the back office does

| Area | What you can do |
|---|---|
| **Settings** | Site name, SEO description, phone numbers (add as many as you like, choose which are on WhatsApp), email, address, social links, navigation menu |
| **Homepage** | Edit every section: text, images, lists, buttons. Show or hide whole sections |
| **Drafts** | Changes save as a private draft. **Preview** shows the draft only to signed-in users. **Publish** makes it live |
| **Version history** | Every publish is kept (last 100). Restore any version to the draft |
| **Media library** | Upload JPG/PNG/WEBP/GIF (max 8 MB). Images in use cannot be deleted |
| **Activity** | Dashboard log of what changed and when |

Formatting tip: wrap words in `*asterisks*` to show them in orange italics.

## Security

- The password is read from the environment and only its bcrypt hash is kept. On Docker with files, the hash lives in memory. With cloud storage, it is stored in the database so that all serverless instances share it. The plain password is never stored.
- Sessions use HttpOnly, SameSite=Strict cookies (`Secure` on HTTPS) and expire after 8 hours of inactivity. With cloud storage, sessions are kept in the database, so they work across Vercel instances. Only a SHA-256 of each token is stored.
- Sign-in locks for 15 minutes after 5 wrong passwords from one address, or 30 across the whole site. With cloud storage, the counters are shared by all instances.
- The Supabase service-role key and the Blob token are used only on the server. Every table has Row Level Security on and no public access.
- Uploads (JPG/PNG/WEBP/GIF, 8 MB max) on Vercel go from the browser straight to Blob. The server issues a short-lived token that allows one file, with a name the server picks, of that type, at most 8 MB. Afterwards the server checks the stored file's real type before adding it to the library. Files with a fake image type are refused on both Vercel and Docker.
- Write requests are protected against CSRF (Origin check plus a custom header).
- A strict Content-Security-Policy is applied.
- All content is HTML-escaped. Links and image paths are allow-listed. SVG uploads are refused.
- When serving over HTTPS (for example behind ngrok), set `SECURE_COOKIES: "true"` in `docker-compose.yml`.

## Data

**Vercel / cloud storage:** the data lives in Supabase tables (`ciha_content`, `ciha_history`, `ciha_audit`, `ciha_media`, `ciha_sessions`, `ciha_login_throttle`, `ciha_config`, defined in `supabase/schema.sql`) and in the Blob store's `uploads/` folder. Back up with Supabase's backups and Blob's dashboard. Nothing is written to the server's disk.

**Docker with file storage:** all editable data is stored in the Docker volume `ciha-data`, mounted at `/data`:

- `draft.json`, `published.json`, `history/`: content
- `uploads/`: images
- `audit.jsonl`: activity log

The volume survives rebuilds. **Back it up**:

```bash
docker run --rm -v ciha-data:/data -v "$PWD":/backup alpine tar czf /backup/ciha-data.tgz -C /data .
```

`data/` is git-ignored and must never be committed.

## Project layout

```
app.js              Express app (site rendering + admin API), shared by both entry points
server.js           long-running server (Docker / Railway / npm start)
api/index.js        Vercel Function entry point
vercel.json         Vercel config: static public/, rewrites to the function, bundled files, headers
lib/                render helpers, auth, security headers, config
lib/store/          storage: supabase.js (Postgres + Blob), file.js (JSON files), shared.js
supabase/schema.sql database tables + functions (run once in Supabase)
scripts/migrate.js  file data -> Supabase + Blob migration
content/            default.json (seed content) + schema.js (admin form definitions)
views/site.ejs      the website template
public/             CSS, JS, bundled images (served by Vercel's CDN)
admin/              back-office app (HTML/CSS/JS, no framework); vendor/blob-client.js is generated
test/               end-to-end tests
```

Local development needs Node 22 or later: `npm install && npm start`. The server runs on port 3000 and stores data in `./data`, unless the cloud variables are set.

## Tests

```bash
npm test                                   # file storage + Vercel misconfiguration checks
docker compose -p ciha-test -f test/cloud/docker-compose.yml up -d
npm test -- all                            # + cloud storage and migration
```

The cloud tests run two app instances: one through `server.js`, and one through the Vercel function entry with `VERCEL=1`. They use a real Postgres behind PostgREST (the engine Supabase uses) and a local imitation of the Vercel Blob API. They don't replace a check on the real Vercel deployment.

`admin/vendor/blob-client.js` is generated from `admin/src/blob-client.js`. Rebuild it with `npm run build:admin` after upgrading `@vercel/blob`.

## Before going public

The content still needs the owner's sign-off. Facts to confirm include fees, certification claims, the list of schools, the address and the social handles. Any public release also needs Brand & Communications review.
