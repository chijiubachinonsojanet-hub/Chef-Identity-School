# Chef Identity Hospitality Academy (CIHA): website + back office

*Education Beyond Seasoning*

A one-page website. Every word, image, phone number and section on it can be edited from a back office at `/admin`.

## Run it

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

**On a hosting platform:** set `ADMIN_PASSWORD` in the platform's *Environment variables* settings instead of a `.env` file.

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

- The password is read from the environment, hashed with bcrypt in memory, and never stored in the code or the data volume.
- Sessions use httpOnly, SameSite=Strict cookies and expire after 8 hours of inactivity.
- Sign-in locks for 15 minutes after 5 wrong passwords from one address, or 30 across the whole site.
- Write requests are protected against CSRF (Origin check plus a custom header).
- A strict Content-Security-Policy is applied.
- All content is HTML-escaped. Links and image paths are allow-listed. SVG uploads are refused.
- When serving over HTTPS (for example behind ngrok), set `SECURE_COOKIES: "true"` in `docker-compose.yml`.

## Data

All editable data is stored in the Docker volume `ciha-data`, mounted at `/data`:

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
server.js           Express server (site rendering + admin API)
lib/                render helpers, storage, authentication
content/            default.json (seed content) + schema.js (admin form definitions)
views/site.ejs      the website template
public/             CSS, JS, bundled images
admin/              back-office app (HTML/CSS/JS, no framework)
```

Local development without Docker needs Node 20 or later: `npm install && npm start`. The server runs on port 3000 and stores data in `./data`.

## Before going public

The content still needs the owner's sign-off. Facts to confirm include fees, certification claims, the list of schools, the address and the social handles. Any public release also needs Brand & Communications review.
