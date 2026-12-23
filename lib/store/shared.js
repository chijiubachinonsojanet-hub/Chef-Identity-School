'use strict';
/* Helpers shared by both storage backends. */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..', '..');
const DEFAULT_CONTENT_FILE = path.join(ROOT, 'content', 'default.json');
const BUNDLED_IMG_DIR = path.join(ROOT, 'public', 'assets', 'img');
const MAX_HISTORY = 100;

/* ---------- Media rules (unchanged from the original server) ---------- */
const ALLOWED = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const MAX_FILES = 10;
const IMAGE_EXT = /\.(jpe?g|png|webp|gif)$/i;
const UPLOAD_NAME = /^[a-z0-9-]+\.(jpg|png|webp|gif)$/;

/** Same naming scheme as the original multer config: <slug>-<8 hex>.<ext> */
function uploadName(originalName, mime) {
  const base = path.parse(String(originalName || '')).name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'image';
  return `${base}-${crypto.randomBytes(4).toString('hex')}${ALLOWED[mime]}`;
}

/** Detect the real image type from the first bytes, so a renamed non-image is refused. */
function sniffImage(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.slice(0, 6).toString('latin1') === 'GIF87a' || buf.slice(0, 6).toString('latin1') === 'GIF89a') return 'image/gif';
  if (buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

/** Built-in images that ship with the site (read-only in the media library). */
function bundledImages() {
  try {
    return fs.readdirSync(BUNDLED_IMG_DIR)
      .filter((f) => IMAGE_EXT.test(f))
      .map((f) => {
        const st = fs.statSync(path.join(BUNDLED_IMG_DIR, f));
        return { name: f, path: `assets/img/${f}`, size: st.size, modified: st.mtime.toISOString(), removable: false };
      });
  } catch { return []; }
}

function defaultContent() {
  return JSON.parse(fs.readFileSync(DEFAULT_CONTENT_FILE, 'utf8'));
}

const historyId = () => `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

/** JSON with sorted object keys, so two equal documents always compare equal
    (Postgres jsonb does not keep key order). */
function canonical(v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
  return JSON.stringify(v ?? null);
}

/** Error whose message is safe to show in the back office. */
class UserError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; this.expose = true; }
}

module.exports = {
  ROOT, ALLOWED, MAX_UPLOAD_BYTES, MAX_FILES, MAX_HISTORY, UPLOAD_NAME,
  uploadName, sniffImage, bundledImages, defaultContent, historyId, canonical, UserError,
};
