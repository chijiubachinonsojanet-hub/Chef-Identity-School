'use strict';
/* Password-only back-office sign-in.
   - One admin password, supplied by the ADMIN_PASSWORD environment variable
     (set in the hosting platform's settings / a git-ignored .env file, never in code).
     It is removed from the environment at start-up and only its bcrypt hash is kept.
   - Cloud storage: the bcrypt hash is stored in the database, so every serverless
     instance shares it. When an instance sees that ADMIN_PASSWORD no longer
     matches the stored hash (the password was changed), it stores the new hash
     and signs everyone out, the same as "change it and restart" before.
     File storage: the hash lives in memory only; restarting signs everyone out.
   - Sessions: random 256-bit tokens in an HttpOnly, SameSite=Strict cookie. Only a
     SHA-256 of the token is stored server-side (database or memory), so it works
     across separate function instances. 8 hours of inactivity -> expired.
   - Throttling: 5 wrong passwords per IP -> 15 min lock; 30 site-wide in 15 min -> 15 min lock.
     Counters are kept in the store, so they hold across instances. */

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const store = require('./store');
const { UserError } = require('./store/shared');

const COOKIE = 'ciha_admin';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours of inactivity
const TOUCH_EVERY_MS = 60 * 1000; // extend the sliding expiry at most once a minute
const MIN_PASSWORD = 10;
const BCRYPT_COST = 12;
const HASH_KEY = 'admin_password_hash';
const LIMITS = { maxPerIp: 5, maxGlobal: 30, lockMs: 15 * 60 * 1000 };

const ADMIN = Object.freeze({ id: 'admin', name: 'Admin', email: 'Admin', role: 'admin' });

let pendingPassword = null; // plaintext, held only until it has been hashed
let adminHash = null;
let configError = null;
let hashReady = null;

function configure() {
  const pw = process.env.ADMIN_PASSWORD || '';
  delete process.env.ADMIN_PASSWORD;
  if (!pw) configError = 'ADMIN_PASSWORD is not set on the server.';
  else if (pw.length < MIN_PASSWORD) configError = `ADMIN_PASSWORD must be at least ${MIN_PASSWORD} characters.`;
  else if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) configError = 'ADMIN_PASSWORD must contain letters and numbers.';
  if (configError) {
    console.warn(`[back office] DISABLED: ${configError} Set it in the environment and restart/redeploy.`);
    return;
  }
  pendingPassword = pw;
}

const isConfigured = () => !configError && !store.configError;
const getConfigError = () => configError || store.configError;

/** Hash the password once per process (lazily, so public page views never pay
    for bcrypt), sharing the hash through the store. */
function ensureHash() {
  if (adminHash) return Promise.resolve();
  if (!hashReady) {
    hashReady = (async () => {
      const stored = await store.configGet(HASH_KEY);
      if (stored && await bcrypt.compare(pendingPassword, stored)) {
        adminHash = stored;
      } else {
        const fresh = await bcrypt.hash(pendingPassword, BCRYPT_COST);
        await store.configSet(HASH_KEY, fresh);
        await store.sessionDeleteAll(); // new password: everyone signs in again
        adminHash = fresh;
        if (stored) console.log('[back office] ADMIN_PASSWORD changed: all sessions signed out.');
      }
      pendingPassword = null;
    })().catch((e) => { hashReady = null; throw e; });
  }
  return hashReady;
}

const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const ipKey = (ip) => `ip:${sha256(ip || 'unknown').slice(0, 32)}`; // IPs are not stored in clear

async function login(password, ip) {
  if (!isConfigured()) throw new UserError(`The back office is not set up: ${getConfigError()}`);
  await ensureHash();
  const key = ipKey(ip);
  if (await store.loginLocked(key)) throw new UserError('Too many failed attempts. Try again in 15 minutes.');
  const ok = await bcrypt.compare(String(password || ''), adminHash);
  if (!ok) { await store.loginFailure(key, LIMITS); throw new UserError('Incorrect password.'); }
  await store.loginSuccess(key);
  const token = crypto.randomBytes(32).toString('hex');
  await store.sessionCreate(sha256(token), Date.now() + SESSION_TTL_MS);
  return { token, user: { ...ADMIN } };
}

/* ---------- Sessions & cookies ---------- */
function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 1) continue;
    const k = part.slice(0, i).trim();
    try { out[k] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* ignore malformed cookie */ }
  }
  return out;
}

const tokenFrom = (req) => {
  const t = parseCookies(req.headers.cookie)[COOKIE];
  return t && /^[0-9a-f]{64}$/.test(t) ? t : null;
};

async function userFromRequest(req) {
  if (!isConfigured()) return null;
  const token = tokenFrom(req);
  if (!token) return null;
  await ensureHash(); // applies a password change before any session is trusted
  const hash = sha256(token);
  const s = await store.sessionGet(hash);
  const now = Date.now();
  if (!s || s.expires < now) { if (s) await store.sessionDelete(hash); return null; }
  if (s.expires - now < SESSION_TTL_MS - TOUCH_EVERY_MS) await store.sessionTouch(hash, now + SESSION_TTL_MS); // sliding expiry
  return { ...ADMIN };
}

function setCookie(res, token, secure) {
  const parts = [`${COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${SESSION_TTL_MS / 1000}`];
  if (secure) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}
function clearCookie(res, secure) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`);
}
async function logout(req) {
  const token = tokenFrom(req);
  if (token) await store.sessionDelete(sha256(token));
}

async function requireUser(req, res, next) {
  try {
    const user = await userFromRequest(req);
    if (!user) return res.status(401).json({ error: 'Please sign in.' });
    req.user = user;
    next();
  } catch (e) { next(e); }
}

module.exports = { configure, isConfigured, getConfigError, login, logout, userFromRequest, setCookie, clearCookie, requireUser, COOKIE };
