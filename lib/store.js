'use strict';
/* File-based persistence in DATA_DIR:
   draft.json / published.json  – site content
   history/<id>.json + history/index.json – every published version
   audit.jsonl – activity log
   uploads/ – media library */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const DEFAULT_CONTENT = path.join(__dirname, '..', 'content', 'default.json');
const HISTORY_DIR = path.join(DATA_DIR, 'history');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const MAX_HISTORY = 100;

const p = (name) => path.join(DATA_DIR, name);

function ensureDirs() {
  for (const d of [DATA_DIR, HISTORY_DIR, UPLOADS_DIR]) fs.mkdirSync(d, { recursive: true });
}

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
  ensureDirs();
  if (!fs.existsSync(p('published.json'))) {
    const seed = readJSON(DEFAULT_CONTENT, {});
    const doc = { content: seed, updatedAt: new Date().toISOString(), updatedBy: 'system' };
    writeJSON(p('published.json'), doc);
    writeJSON(p('draft.json'), doc);
    addHistory(seed, 'system', 'Initial content');
  }
  if (!fs.existsSync(p('draft.json'))) writeJSON(p('draft.json'), readJSON(p('published.json')));
}

const getPublished = () => readJSON(p('published.json'), { content: {} });
const getDraft = () => readJSON(p('draft.json'), getPublished());

function saveDraft(content, user) {
  const doc = { content, updatedAt: new Date().toISOString(), updatedBy: user };
  writeJSON(p('draft.json'), doc);
  return doc;
}

function hasUnpublished() {
  return JSON.stringify(getDraft().content) !== JSON.stringify(getPublished().content);
}

function publish(user, note) {
  const draft = getDraft();
  const doc = { content: draft.content, updatedAt: new Date().toISOString(), updatedBy: user };
  writeJSON(p('published.json'), doc);
  addHistory(draft.content, user, note || 'Published');
  return doc;
}

function discardDraft(user) {
  const pub = getPublished();
  return saveDraft(pub.content, user);
}

/* ---------- History ---------- */
function historyIndex() { return readJSON(path.join(HISTORY_DIR, 'index.json'), []); }

function addHistory(content, user, note) {
  const id = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  writeJSON(path.join(HISTORY_DIR, `${id}.json`), content);
  const index = historyIndex();
  index.unshift({ id, at: new Date().toISOString(), by: user, note });
  // Trim old versions
  for (const old of index.splice(MAX_HISTORY)) {
    try { fs.unlinkSync(path.join(HISTORY_DIR, `${old.id}.json`)); } catch { /* ignore */ }
  }
  writeJSON(path.join(HISTORY_DIR, 'index.json'), index);
  return id;
}

function getHistoryVersion(id) {
  if (!/^[\w-]+$/.test(id)) return null;
  return readJSON(path.join(HISTORY_DIR, `${id}.json`), null);
}

/* ---------- Users ---------- */

/* ---------- Audit log ---------- */
function audit(user, action, detail = '') {
  const line = JSON.stringify({ at: new Date().toISOString(), user, action, detail }) + '\n';
  fs.appendFileSync(p('audit.jsonl'), line);
}

function recentActivity(limit = 50) {
  try {
    const lines = fs.readFileSync(p('audit.jsonl'), 'utf8').trim().split('\n').filter(Boolean);
    return lines.slice(-limit).reverse().map((l) => JSON.parse(l));
  } catch { return []; }
}

/* ---------- Persistent secret (session signing etc.) ---------- */
function secret() {
  const file = p('secret');
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  return fs.readFileSync(file, 'utf8').trim();
}

module.exports = {
  DATA_DIR, UPLOADS_DIR, init, getPublished, getDraft, saveDraft, publish, discardDraft, hasUnpublished,
  historyIndex, getHistoryVersion, audit, recentActivity, secret,
};
