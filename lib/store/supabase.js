'use strict';
/* Cloud persistence for serverless hosting (Vercel):
   - Supabase Postgres: content (draft/published), version history, activity log,
     media index, admin sessions, sign-in throttling, password hash.
   - Vercel Blob: the uploaded image files.
   Tables and functions: supabase/schema.sql. Server-side only: the service-role
   key and the Blob read-write token never leave this process. Nothing is
   written to the local filesystem. */

const { createClient } = require('@supabase/supabase-js');
const blob = require('@vercel/blob');
const { generateClientTokenFromReadWriteToken } = require('@vercel/blob/client');
const {
  ALLOWED, MAX_UPLOAD_BYTES, MAX_HISTORY, UPLOAD_NAME,
  uploadName, sniffImage, bundledImages, defaultContent, historyId, canonical, UserError,
} = require('./shared');

const UPLOAD_TOKEN_TTL_MS = 10 * 60 * 1000;

module.exports = function createSupabaseStore({ supabaseUrl, supabaseKey, blobToken }) {
  const db = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { 'x-client-info': 'ciha-website' } },
  });

  /** Run a Supabase query; log the real error server-side, show a generic one. */
  async function q(promise, what) {
    const { data, error } = await promise;
    if (error) {
      console.error(`[db] ${what} failed:`, error.message || error);
      const e = new Error('The database is unavailable right now. Please try again.');
      e.status = 503;
      throw e;
    }
    return data;
  }

  const toDoc = (row) => ({ content: row.content, updatedAt: new Date(row.updated_at).toISOString(), updatedBy: row.updated_by });

  async function slots() {
    let rows = await q(db.from('ciha_content').select('slot, content, updated_at, updated_by'), 'read content');
    if (!rows.some((r) => r.slot === 'published') || !rows.some((r) => r.slot === 'draft')) {
      // First run: seed the default content (no-op if another instance just did).
      await q(db.rpc('ciha_seed', { p_content: defaultContent(), p_history_id: historyId() }), 'seed content');
      rows = await q(db.from('ciha_content').select('slot, content, updated_at, updated_by'), 'read content');
    }
    const by = Object.fromEntries(rows.map((r) => [r.slot, toDoc(r)]));
    return { published: by.published || { content: {} }, draft: by.draft || by.published || { content: {} } };
  }

  async function saveDraft(content, user) {
    const row = { slot: 'draft', content, updated_at: new Date().toISOString(), updated_by: user };
    await q(db.from('ciha_content').upsert(row, { onConflict: 'slot' }), 'save draft');
    return { content, updatedAt: row.updated_at, updatedBy: user };
  }

  async function mediaRow(name) {
    if (!UPLOAD_NAME.test(String(name))) return null;
    return q(db.from('ciha_media').select('*').eq('name', name).maybeSingle(), 'read media');
  }

  return {
    mode: 'cloud',
    init() { /* nothing to create: the schema is applied once with supabase/schema.sql */ },

    /* ---------- Content ---------- */
    getPublished: async () => (await slots()).published,
    getDraft: async () => (await slots()).draft,
    saveDraft,
    async hasUnpublished() {
      const s = await slots();
      return canonical(s.draft.content) !== canonical(s.published.content);
    },
    async publish(user, note) {
      await slots(); // make sure a draft exists
      const r = await q(db.rpc('ciha_publish', { p_user: user, p_note: note || 'Published', p_history_id: historyId(), p_max: MAX_HISTORY }), 'publish');
      return { updatedAt: new Date(r.updatedAt).toISOString(), updatedBy: r.updatedBy };
    },
    async discardDraft(user) {
      return saveDraft((await slots()).published.content, user);
    },

    /* ---------- History ---------- */
    async historyIndex() {
      const rows = await q(db.from('ciha_history').select('id, created_at, created_by, note')
        .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(MAX_HISTORY), 'read history');
      return rows.map((r) => ({ id: r.id, at: new Date(r.created_at).toISOString(), by: r.created_by, note: r.note }));
    },
    async getHistoryVersion(id) {
      if (!/^[\w-]+$/.test(String(id))) return null;
      const row = await q(db.from('ciha_history').select('content').eq('id', id).maybeSingle(), 'read version');
      return row ? row.content : null;
    },

    /* ---------- Activity ---------- */
    async audit(user, action, detail = '') {
      await q(db.from('ciha_audit').insert({ actor: String(user), action: String(action), detail: String(detail || '') }), 'write activity');
    },
    async recentActivity(limit = 50) {
      const rows = await q(db.from('ciha_audit').select('at, actor, action, detail')
        .order('at', { ascending: false }).order('id', { ascending: false }).limit(limit), 'read activity');
      return rows.map((r) => ({ at: new Date(r.at).toISOString(), user: r.actor, action: r.action, detail: r.detail }));
    },

    /* ---------- Sessions (token hashes only) ---------- */
    async sessionCreate(hash, expires) {
      // Opportunistic cleanup of expired sessions.
      await q(db.from('ciha_sessions').delete().lt('expires_at', new Date().toISOString()), 'clean sessions');
      await q(db.from('ciha_sessions').insert({ token_hash: hash, expires_at: new Date(expires).toISOString() }), 'create session');
    },
    async sessionGet(hash) {
      const row = await q(db.from('ciha_sessions').select('expires_at').eq('token_hash', hash).maybeSingle(), 'read session');
      return row ? { expires: new Date(row.expires_at).getTime() } : null;
    },
    async sessionTouch(hash, expires) {
      await q(db.from('ciha_sessions').update({ expires_at: new Date(expires).toISOString() }).eq('token_hash', hash), 'touch session');
    },
    async sessionDelete(hash) {
      await q(db.from('ciha_sessions').delete().eq('token_hash', hash), 'delete session');
    },
    async sessionDeleteAll() {
      await q(db.from('ciha_sessions').delete().neq('token_hash', ''), 'delete sessions');
    },

    /* ---------- Sign-in throttling (atomic SQL functions) ---------- */
    loginLocked: async (key) => !!(await q(db.rpc('ciha_login_locked', { p_ip_key: key }), 'check lockout')),
    async loginFailure(key, { maxPerIp, maxGlobal, lockMs }) {
      await q(db.rpc('ciha_login_failure', { p_ip_key: key, p_max_ip: maxPerIp, p_max_global: maxGlobal, p_lock_seconds: Math.round(lockMs / 1000) }), 'record failure');
    },
    async loginSuccess(key) {
      await q(db.from('ciha_login_throttle').delete().eq('key', key), 'clear lockout');
    },

    /* ---------- Config ---------- */
    async configGet(key) {
      const row = await q(db.from('ciha_config').select('value').eq('key', key).maybeSingle(), 'read config');
      return row ? row.value : null;
    },
    async configSet(key, value) {
      await q(db.from('ciha_config').upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' }), 'write config');
    },

    /* ---------- Media (Vercel Blob + ciha_media index) ---------- */
    async mediaList() {
      const rows = await q(db.from('ciha_media').select('name, url, size, created_at').order('created_at', { ascending: false }), 'list media');
      const uploads = rows.map((r) => ({ name: r.name, path: r.url, size: Number(r.size), modified: new Date(r.created_at).toISOString(), removable: true }));
      return [...uploads, ...bundledImages()];
    },
    async mediaGet(name) {
      const row = await mediaRow(name);
      // Content may reference the Blob URL, or the old /uploads/<name> path (redirected).
      return row ? { name: row.name, url: row.url, refs: [row.url, `uploads/${row.name}`] } : null;
    },
    async mediaRemove(name) {
      const row = await mediaRow(name);
      if (!row) return;
      await blob.del(row.url, { token: blobToken });
      await q(db.from('ciha_media').delete().eq('name', name), 'delete media');
    },
    mediaUrl: async (name) => (await mediaRow(name))?.url || null,

    /** Step 1 of an upload: a short-lived token that lets the browser upload ONE
        file, to a name we choose, of an allowed type, at most 8 MB, straight to Blob
        (Vercel Functions cannot receive request bodies over 4.5 MB). */
    async mediaUploadToken({ filename, contentType, size }) {
      if (!ALLOWED[contentType]) throw new UserError('Only JPG, PNG, WEBP or GIF images are allowed.');
      if (!(Number(size) > 0)) throw new UserError('The file is empty.');
      if (Number(size) > MAX_UPLOAD_BYTES) throw new UserError('Each image must be 8 MB or smaller.');
      const name = uploadName(filename, contentType);
      const pathname = `uploads/${name}`;
      const token = await generateClientTokenFromReadWriteToken({
        token: blobToken,
        pathname,
        allowedContentTypes: [contentType],
        maximumSizeInBytes: MAX_UPLOAD_BYTES,
        addRandomSuffix: false,
        allowOverwrite: false,
        validUntil: Date.now() + UPLOAD_TOKEN_TTL_MS,
      });
      return { name, pathname, token };
    },

    /** Step 2: verify what actually landed in Blob, then add it to the library. */
    async mediaComplete(pathname, user) {
      const m = /^uploads\/([a-z0-9-]+\.(jpg|png|webp|gif))$/.exec(String(pathname || ''));
      if (!m) throw new UserError('Invalid upload.');
      const name = m[1];
      const existing = await mediaRow(name);
      if (existing) return { name, path: existing.url, size: Number(existing.size), created: false };

      let meta;
      try { meta = await blob.head(pathname, { token: blobToken }); } catch (e) {
        if (e instanceof blob.BlobNotFoundError) throw new UserError('Upload not found.');
        throw e;
      }
      const reject = async (msg) => { await blob.del(meta.url, { token: blobToken }).catch(() => {}); throw new UserError(msg); };
      const ct = String(meta.contentType || '').split(';')[0].trim().toLowerCase();
      if (!ALLOWED[ct] || ALLOWED[ct] !== `.${m[2]}`) return reject('Only JPG, PNG, WEBP or GIF images are allowed.');
      if (!(meta.size > 0) || meta.size > MAX_UPLOAD_BYTES) return reject('Each image must be 8 MB or smaller.');
      // Check the file really is that kind of image (first bytes), not just labelled as one.
      const head = await fetch(meta.url, { headers: { Range: 'bytes=0-31' } }).then((r) => r.arrayBuffer()).then((b) => Buffer.from(b)).catch(() => null);
      if (sniffImage(head) !== ct) return reject('That file is not a valid image.');

      await q(db.from('ciha_media').upsert({
        name, url: meta.url, pathname: meta.pathname, size: meta.size, content_type: ct, created_by: String(user),
      }, { onConflict: 'name', ignoreDuplicates: true }), 'record media');
      return { name, path: meta.url, size: meta.size, created: true };
    },
  };
};
