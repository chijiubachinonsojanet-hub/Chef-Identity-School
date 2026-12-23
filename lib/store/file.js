'use strict';
/* File-based persistence in DATA_DIR (the original storage, for Docker / a
   single long-running server with a persistent volume. Never used on Vercel):
   draft.json / published.json  – site content
   history/<id>.json + history/index.json – every published version
   audit.jsonl – activity log
   uploads/ – media library
   Sessions, sign-in throttling and the password hash stay in this process's
   memory, exactly as before: restarting signs everyone out. */

const fs = require('fs');
const path = require('path');
const { MAX_HISTORY, bundledImages, defaultContent, historyId } = require('./shared');

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', '..', 'data'));
const HISTORY_DIR = path.join(DATA_DIR, 'history');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

const p = (name) => path.join(DATA_DIR, name);

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

/** Atomic write: temp file then rename, so a crash never leaves half a file. */
function writeJSON(file, data) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

function init() {
  for (const d of [DATA_DIR, HISTORY_DIR, UPLOADS_DIR]) fs.mkdirSync(d, { recursive: true });
  if (!fs.existsSync(p('published.json'))) {
    const seed = defaultContent();
    const doc = { content: seed, updatedAt: new Date().toISOString(), updatedBy: 'system' };
    writeJSON(p('published.json'), doc);
    writeJSON(p('draft.json'), doc);
    addHistory(seed, 'system', 'Initial content');
  }
  if (!fs.existsSync(p('draft.json'))) writeJSON(p('draft.json'), readJSON(p('published.json')));
}

/* ---------- Content ---------- */
const publishedSync = () => readJSON(p('published.json'), { content: {} });
const draftSync = () => readJSON(p('draft.json'), publishedSync());

function saveDraftSync(content, user) {
  const doc = { content, updatedAt: new Date().toISOString(), updatedBy: user };
  writeJSON(p('draft.json'), doc);
  return doc;
}

/* ---------- History ---------- */
const historyIndexSync = () => readJSON(path.join(HISTORY_DIR, 'index.json'), []);

function addHistory(content, user, note) {
  const id = historyId();
  writeJSON(path.join(HISTORY_DIR, `${id}.json`), content);
  const index = historyIndexSync();
  index.unshift({ id, at: new Date().toISOString(), by: user, note });
  for (const old of index.splice(MAX_HISTORY)) {
    try { fs.unlinkSync(path.join(HISTORY_DIR, `${old.id}.json`)); } catch { /* ignore */ }
  }
  writeJSON(path.join(HISTORY_DIR, 'index.json'), index);
  return id;
}

/* ---------- In-memory sessions / throttle / config (single process) ---------- */
const sessions = new Map(); // tokenHash -> expires (ms)
const config = new Map();
const perIp = new Map(); // key -> { count, until }
let globalT = { count: 0, since: Date.now(), until: 0 };

module.exports = {
  mode: 'file',
  DATA_DIR,
  UPLOADS_DIR,
  init,

  getPublished: async () => publishedSync(),
  getDraft: async () => draftSync(),
  saveDraft: async (content, user) => saveDraftSync(content, user),
  hasUnpublished: async () => JSON.stringify(draftSync().content) !== JSON.stringify(publishedSync().content),
  async publish(user, note) {
    const draft = draftSync();
    const doc = { content: draft.content, updatedAt: new Date().toISOString(), updatedBy: user };
    writeJSON(p('published.json'), doc);
    addHistory(draft.content, user, note || 'Published');
    return doc;
  },
  discardDraft: async (user) => saveDraftSync(publishedSync().content, user),

  historyIndex: async () => historyIndexSync(),
  async getHistoryVersion(id) {
    if (!/^[\w-]+$/.test(id)) return null;
    return readJSON(path.join(HISTORY_DIR, `${id}.json`), null);
  },

  async audit(user, action, detail = '') {
    fs.appendFileSync(p('audit.jsonl'), JSON.stringify({ at: new Date().toISOString(), user, action, detail }) + '\n');
  },
  async recentActivity(limit = 50) {
    try {
      const lines = fs.readFileSync(p('audit.jsonl'), 'utf8').trim().split('\n').filter(Boolean);
      return lines.slice(-limit).reverse().map((l) => JSON.parse(l));
    } catch { return []; }
  },

  /* Sessions */
  sessionCreate: async (hash, expires) => { sessions.set(hash, expires); },
  sessionGet: async (hash) => (sessions.has(hash) ? { expires: sessions.get(hash) } : null),
  sessionTouch: async (hash, expires) => { if (sessions.has(hash)) sessions.set(hash, expires); },
  sessionDelete: async (hash) => { sessions.delete(hash); },
  sessionDeleteAll: async () => { sessions.clear(); },

  /* Sign-in throttling: same algorithm as the original in-memory version */
  async loginLocked(key) {
    const now = Date.now();
    const a = perIp.get(key);
    return !!((a && a.until > now) || globalT.until > now);
  },
  async loginFailure(key, { maxPerIp, maxGlobal, lockMs }) {
    const now = Date.now();
    const a = perIp.get(key) || { count: 0, until: 0 };
    a.count += 1;
    if (a.count >= maxPerIp) { a.until = now + lockMs; a.count = 0; }
    perIp.set(key, a);
    if (now - globalT.since > lockMs) globalT = { count: 0, since: now, until: 0 };
    globalT.count += 1;
    if (globalT.count >= maxGlobal) { globalT.until = now + lockMs; globalT.count = 0; globalT.since = now; }
  },
  loginSuccess: async (key) => { perIp.delete(key); },

  configGet: async (key) => (config.has(key) ? config.get(key) : null),
  configSet: async (key, value) => { config.set(key, value); },

  /* Media (files on disk, served at /uploads) */
  async mediaList() {
    let uploads = [];
    try {
      uploads = fs.readdirSync(UPLOADS_DIR)
        .filter((f) => /\.(jpe?g|png|webp|gif)$/i.test(f))
        .map((f) => {
          const st = fs.statSync(path.join(UPLOADS_DIR, f));
          return { name: f, path: `uploads/${f}`, size: st.size, modified: st.mtime.toISOString(), removable: true };
        })
        .sort((a, b) => b.modified.localeCompare(a.modified));
    } catch { /* none yet */ }
    return [...uploads, ...bundledImages()];
  },
  async mediaGet(name) {
    const base = path.basename(String(name));
    if (!base || base.startsWith('.')) return null;
    if (!fs.existsSync(path.join(UPLOADS_DIR, base))) return null;
    return { name: base, refs: [`uploads/${base}`] };
  },
  async mediaRemove(name) {
    fs.unlinkSync(path.join(UPLOADS_DIR, path.basename(name)));
  },
};
