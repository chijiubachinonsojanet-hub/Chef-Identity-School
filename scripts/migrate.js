#!/usr/bin/env node
'use strict';
/* =====================================================================
   Migrate the original file-based data (DATA_DIR) to Supabase + Vercel Blob.

   Usage (from the project folder, Node 22+):
     node --env-file=.env.migrate scripts/migrate.js --data-dir ./ciha-data --dry-run
     node --env-file=.env.migrate scripts/migrate.js --data-dir ./ciha-data

   .env.migrate (git-ignored) must contain SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
   and BLOB_READ_WRITE_TOKEN for the PRODUCTION project/store.

   What it does (safe to run more than once):
     1. uploads/*         -> Vercel Blob (uploads/<name>) + ciha_media rows
                             (skips files already migrated)
     2. image references  -> "uploads/<name>" in content is replaced by the Blob URL
     3. published/draft   -> ciha_content, ONLY if the database has no content yet or
                             still holds the untouched default seed. Content edited in
                             production is never overwritten.
     4. history/          -> ciha_history (same ids; existing ids are left alone)
     5. audit.jsonl       -> ciha_audit (each line imported once, keyed by its hash)
     6. verifies the result and prints a report
   It only reads DATA_DIR: nothing there is changed or deleted.
   ===================================================================== */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');
const blob = require('@vercel/blob');
const { MAX_UPLOAD_BYTES, UPLOAD_NAME, sniffImage, defaultContent, canonical } = require('../lib/store/shared');

/* ---------- arguments ---------- */
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const DRY = args.includes('--dry-run');
const DATA_DIR = path.resolve(opt('--data-dir') || process.env.DATA_DIR || 'data');
if (args.includes('--help') || args.includes('-h')) {
  console.log('node --env-file=.env.migrate scripts/migrate.js --data-dir <path> [--dry-run]');
  process.exit(0);
}

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, BLOB_READ_WRITE_TOKEN } = process.env;
const missing = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'BLOB_READ_WRITE_TOKEN'].filter((k) => !process.env[k]);
if (missing.length) { console.error(`Missing environment variable(s): ${missing.join(', ')}`); process.exit(2); }
if (!fs.existsSync(DATA_DIR)) { console.error(`Data directory not found: ${DATA_DIR}`); process.exit(2); }

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const token = BLOB_READ_WRITE_TOKEN;

const report = { media: { uploaded: 0, reused: 0, skipped: [] }, content: '', history: { imported: 0, existing: 0, missing: [] }, audit: { imported: 0, existing: 0, bad: 0 }, unresolvedRefs: new Set(), problems: [] };
const log = (...a) => console.log(...a);

async function q(promise, what) {
  const { data, error } = await promise;
  if (error) throw new Error(`${what}: ${error.message}${error.hint ? ` (${error.hint})` : ''}`);
  return data;
}
const readJSON = (f, fallback) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fallback; } };

/* ---------- 1. Media ---------- */
function targetName(file, used) {
  if (UPLOAD_NAME.test(file) && !used.has(file)) return file;
  const ext = { '.jpeg': '.jpg', '.jpg': '.jpg', '.png': '.png', '.webp': '.webp', '.gif': '.gif' }[path.extname(file).toLowerCase()];
  const base = path.parse(file).name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'image';
  // Deterministic, so a re-run maps the same file to the same name.
  const tag = crypto.createHash('sha256').update(file).digest('hex').slice(0, 8);
  return `${base}-${tag}${ext}`;
}

async function migrateMedia() {
  const dir = path.join(DATA_DIR, 'uploads');
  const urlFor = new Map(); // "uploads/<original file name>" -> Blob URL
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => fs.statSync(path.join(dir, f)).isFile()) : [];
  const existing = new Map((await q(db.from('ciha_media').select('name, url'), 'read ciha_media')).map((r) => [r.name, r.url]));
  const used = new Set();
  log(`\n[1/5] Media: ${files.length} file(s) in ${dir}`);

  for (const file of files) {
    const full = path.join(dir, file);
    const bytes = fs.readFileSync(full);
    const type = sniffImage(bytes);
    if (!type) { report.media.skipped.push(`${file} (not a JPG/PNG/WEBP/GIF image)`); continue; }
    if (bytes.length > MAX_UPLOAD_BYTES) { report.media.skipped.push(`${file} (larger than 8 MB)`); continue; }
    let name = targetName(file, used);
    const ext = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' }[type];
    if (path.extname(name) !== ext) name = name.replace(/\.[a-z]+$/, ext); // real type wins over the extension
    used.add(name);
    const pathname = `uploads/${name}`;

    if (existing.has(name)) { urlFor.set(`uploads/${file}`, existing.get(name)); report.media.reused++; log(`  = ${file} (already migrated)`); continue; }
    if (DRY) { urlFor.set(`uploads/${file}`, `https://<blob>/${pathname}`); log(`  + ${file} -> ${pathname} (dry run)`); report.media.uploaded++; continue; }

    let url;
    try {
      const h = await blob.head(pathname, { token });
      if (h.size !== bytes.length) throw new Error(`a different file already exists in Blob at ${pathname}`);
      url = h.url; report.media.reused++;
      log(`  = ${file} (found in Blob)`);
    } catch (e) {
      if (!(e instanceof blob.BlobNotFoundError)) throw e;
      const r = await blob.put(pathname, bytes, { access: 'public', contentType: type, addRandomSuffix: false, allowOverwrite: false, token });
      url = r.url; report.media.uploaded++;
      log(`  + ${file} -> ${url}`);
    }
    await q(db.from('ciha_media').upsert({
      name, url, pathname, size: bytes.length, content_type: type,
      created_at: fs.statSync(full).mtime.toISOString(), created_by: 'migration',
    }, { onConflict: 'name', ignoreDuplicates: true }), `record media ${name}`);
    urlFor.set(`uploads/${file}`, url);
  }
  return urlFor;
}

/* ---------- 2. Reference rewriting ---------- */
function rewrite(value, urlFor) {
  if (typeof value === 'string') {
    const m = /^\/?(uploads\/.+)$/.exec(value.trim());
    if (!m) return value;
    if (urlFor.has(m[1])) return urlFor.get(m[1]);
    report.unresolvedRefs.add(value);
    return value;
  }
  if (Array.isArray(value)) return value.map((v) => rewrite(v, urlFor));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, rewrite(v, urlFor)]));
  return value;
}

/* ---------- 3. Content ---------- */
async function migrateContent(urlFor) {
  log('\n[2/5] Content (published + draft)');
  const published = readJSON(path.join(DATA_DIR, 'published.json'), null);
  const draft = readJSON(path.join(DATA_DIR, 'draft.json'), null) || published;
  if (!published || !published.content) { report.content = 'no published.json in the data directory: nothing imported'; log(`  ${report.content}`); return null; }

  const rows = await q(db.from('ciha_content').select('slot, content, updated_by'), 'read ciha_content');
  const edited = await q(db.from('ciha_history').select('id').neq('created_by', 'system').limit(1), 'read ciha_history');
  const seedOnly = rows.length > 0 && rows.every((r) => r.updated_by === 'system') && edited.length === 0
    && rows.every((r) => canonical(r.content) === canonical(defaultContent()));
  const sourcePub = rewrite(published.content, urlFor);
  const sourceDraft = rewrite(draft.content, urlFor);

  if (rows.length && !seedOnly) {
    const live = rows.find((r) => r.slot === 'published');
    report.content = live && canonical(live.content) === canonical(sourcePub)
      ? 'already migrated (database content matches the source)'
      : 'KEPT existing production content (it has been edited since; not overwritten)';
    log(`  ${report.content}`);
    return null;
  }
  if (DRY) { report.content = rows.length ? 'would replace the untouched default seed' : 'would import (database empty)'; log(`  ${report.content}`); return { sourcePub, sourceDraft }; }

  const at = (d) => (d && d.updatedAt) || new Date().toISOString();
  await q(db.from('ciha_content').upsert([
    { slot: 'published', content: sourcePub, updated_at: at(published), updated_by: published.updatedBy || 'migration' },
    { slot: 'draft', content: sourceDraft, updated_at: at(draft), updated_by: draft.updatedBy || 'migration' },
  ], { onConflict: 'slot' }), 'write ciha_content');
  // Drop the automatic "Initial content" version created by the seed; the source has its own.
  if (seedOnly) await q(db.from('ciha_history').delete().eq('created_by', 'system').eq('note', 'Initial content'), 'remove seed history');
  report.content = rows.length ? 'imported (replaced the untouched default seed)' : 'imported';
  log(`  ${report.content}`);
  return { sourcePub, sourceDraft };
}

/* ---------- 4. History ---------- */
async function migrateHistory(urlFor) {
  const index = readJSON(path.join(DATA_DIR, 'history', 'index.json'), []);
  log(`\n[3/5] Version history: ${index.length} version(s)`);
  const have = new Set((await q(db.from('ciha_history').select('id'), 'read ciha_history')).map((r) => r.id));
  for (const h of index) {
    if (!/^[\w-]+$/.test(h.id)) { report.history.missing.push(h.id); continue; }
    if (have.has(h.id)) { report.history.existing++; continue; }
    const content = readJSON(path.join(DATA_DIR, 'history', `${h.id}.json`), null);
    if (!content) { report.history.missing.push(h.id); continue; }
    if (!DRY) {
      await q(db.from('ciha_history').upsert({
        id: h.id, content: rewrite(content, urlFor), created_at: h.at || new Date().toISOString(), created_by: h.by || 'unknown', note: h.note || '',
      }, { onConflict: 'id', ignoreDuplicates: true }), `write version ${h.id}`);
    }
    report.history.imported++;
  }
  log(`  imported ${report.history.imported}, already present ${report.history.existing}, missing files ${report.history.missing.length}`);
  return index;
}

/* ---------- 5. Activity ---------- */
async function migrateAudit() {
  const file = path.join(DATA_DIR, 'audit.jsonl');
  const lines = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()) : [];
  log(`\n[4/5] Activity log: ${lines.length} record(s)`);
  const rows = [];
  for (const line of lines) {
    let a; try { a = JSON.parse(line); } catch { report.audit.bad++; continue; }
    if (!a || !a.action) { report.audit.bad++; continue; }
    rows.push({ at: a.at || new Date().toISOString(), actor: String(a.user || 'unknown'), action: String(a.action), detail: String(a.detail || ''), import_key: crypto.createHash('sha256').update(line).digest('hex') });
  }
  // Identical duplicate lines collapse into one row.
  const unique = [...new Map(rows.map((r) => [r.import_key, r])).values()];
  const have = new Set();
  for (let i = 0; i < unique.length; i += 200) {
    const keys = unique.slice(i, i + 200).map((r) => r.import_key);
    (await q(db.from('ciha_audit').select('import_key').in('import_key', keys), 'read ciha_audit')).forEach((r) => have.add(r.import_key));
  }
  const todo = unique.filter((r) => !have.has(r.import_key));
  report.audit.existing = unique.length - todo.length;
  if (!DRY) {
    for (let i = 0; i < todo.length; i += 500) {
      await q(db.from('ciha_audit').upsert(todo.slice(i, i + 500), { onConflict: 'import_key', ignoreDuplicates: true }), 'write ciha_audit');
    }
  }
  report.audit.imported = todo.length;
  log(`  imported ${report.audit.imported}, already present ${report.audit.existing}, unreadable ${report.audit.bad}`);
  return unique;
}

/* ---------- 6. Verify ---------- */
async function verify(imported, index, auditRows) {
  log('\n[5/5] Verifying');
  const check = (ok, msg) => { log(`  ${ok ? '✓' : '✗'} ${msg}`); if (!ok) report.problems.push(msg); };

  if (imported) {
    const rows = await q(db.from('ciha_content').select('slot, content'), 'read ciha_content');
    const by = Object.fromEntries(rows.map((r) => [r.slot, r.content]));
    check(canonical(by.published) === canonical(imported.sourcePub), 'published content matches the source');
    check(canonical(by.draft) === canonical(imported.sourceDraft), 'draft content matches the source');
  }
  const ids = new Set((await q(db.from('ciha_history').select('id'), 'read ciha_history')).map((r) => r.id));
  const expected = index.filter((h) => !report.history.missing.includes(h.id));
  check(expected.every((h) => ids.has(h.id)), `all ${expected.length} history version(s) present`);

  const keys = new Set();
  for (let i = 0; i < auditRows.length; i += 200) {
    (await q(db.from('ciha_audit').select('import_key').in('import_key', auditRows.slice(i, i + 200).map((r) => r.import_key)), 'read ciha_audit')).forEach((r) => keys.add(r.import_key));
  }
  check(keys.size === auditRows.length, `all ${auditRows.length} activity record(s) present`);

  const media = await q(db.from('ciha_media').select('name, url, size'), 'read ciha_media');
  let reachable = 0;
  for (const m of media) {
    const r = await fetch(m.url, { method: 'HEAD' }).catch(() => null);
    if (r && r.ok) reachable++; else report.problems.push(`media not reachable: ${m.url}`);
  }
  check(reachable === media.length, `${reachable}/${media.length} media file(s) reachable at their Blob URL`);
}

(async () => {
  log(`CIHA migration ${DRY ? '(DRY RUN: nothing will be written)' : ''}\n  source: ${DATA_DIR}\n  target: ${new URL(SUPABASE_URL).host}`);
  try {
    await q(db.from('ciha_content').select('slot').limit(1), 'The database schema is missing. Run supabase/schema.sql in the Supabase SQL editor first');
    const urlFor = await migrateMedia();
    const imported = await migrateContent(urlFor);
    const index = await migrateHistory(urlFor);
    const auditRows = await migrateAudit();
    if (!DRY) await verify(imported, index, auditRows);
  } catch (e) {
    console.error(`\nMigration stopped: ${e.message}\nNothing in ${DATA_DIR} was changed. Fix the problem and run it again (it is safe to re-run).`);
    process.exit(1);
  }

  log('\n=== Summary ===');
  log(`Media:    ${report.media.uploaded} uploaded, ${report.media.reused} already there, ${report.media.skipped.length} skipped`);
  report.media.skipped.forEach((s) => log(`          skipped ${s}`));
  log(`Content:  ${report.content}`);
  log(`History:  ${report.history.imported} imported, ${report.history.existing} already there${report.history.missing.length ? `, ${report.history.missing.length} missing file(s)` : ''}`);
  log(`Activity: ${report.audit.imported} imported, ${report.audit.existing} already there${report.audit.bad ? `, ${report.audit.bad} unreadable line(s)` : ''}`);
  if (report.unresolvedRefs.size) log(`Image references with no matching file (left as-is): ${[...report.unresolvedRefs].join(', ')}`);
  if (report.problems.length) { log(`\nPROBLEMS:\n  ${report.problems.join('\n  ')}`); process.exit(1); }
  log(DRY ? '\nDry run complete. Run again without --dry-run to migrate.' : '\nMigration complete and verified.');
})();
