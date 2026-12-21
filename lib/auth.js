'use strict';
/* Password-only back-office sign-in.
   - One admin password, supplied by the ADMIN_PASSWORD environment variable
     (set on the server / in a git-ignored .env file, never in code).
   - It is hashed with bcrypt at startup and removed from the environment.
   - To change it (or recover a forgotten one): change ADMIN_PASSWORD and restart.
     Restarting also signs everyone out.
   - Sessions: random 256-bit tokens kept server-side, httpOnly + SameSite=Strict cookie.
   - Throttling: 5 wrong passwords per IP -> 15 min lock; 30 site-wide in 15 min -> 15 min lock. */

const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const COOKIE = 'ciha_admin';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours of inactivity
const MIN_PASSWORD = 10;
const sessions = new Map(); // token -> { expires }

const ADMIN = Object.freeze({ id: 'admin', name: 'Admin', email: 'Admin', role: 'admin' });

let adminHash = null;
let configError = null;

function configure() {
  const pw = process.env.ADMIN_PASSWORD || '';
  delete process.env.ADMIN_PASSWORD;
  if (!pw) configError = 'ADMIN_PASSWORD is not set on the server.';
  else if (pw.length < MIN_PASSWORD) configError = `ADMIN_PASSWORD must be at least ${MIN_PASSWORD} characters.`;
  else if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) configError = 'ADMIN_PASSWORD must contain letters and numbers.';
  if (configError) {
    console.warn(`\n[back office] DISABLED: ${configError}\n  Set it (e.g. in .env next to docker-compose.yml) and restart.\n`);
    return;
  }
  adminHash = bcrypt.hashSync(pw, 12);
  console.log('[back office] Password sign-in enabled on /admin');
}

const isConfigured = () => !!adminHash;
const getConfigError = () => configError;

/* ---------- Throttling ---------- */
const MAX_PER_IP = 5;
const MAX_GLOBAL = 30;
const LOCK_MS = 15 * 60 * 1000;
const perIp = new Map(); // ip -> { count, until }
let global = { count: 0, since: Date.now(), until: 0 };

function checkLocked(ip) {
  const now = Date.now();
  const a = perIp.get(ip);
  if ((a && a.until > now) || global.until > now) throw new Error('Too many failed attempts. Try again in 15 minutes.');
}
function recordFailure(ip) {
  const now = Date.now();
  const a = perIp.get(ip) || { count: 0, until: 0 };
  a.count += 1;
  if (a.count >= MAX_PER_IP) { a.until = now + LOCK_MS; a.count = 0; }
  perIp.set(ip, a);
  if (now - global.since > LOCK_MS) global = { count: 0, since: now, until: 0 };
  global.count += 1;
  if (global.count >= MAX_GLOBAL) { global.until = now + LOCK_MS; global.count = 0; global.since = now; }
}

async function login(password, ip) {
  if (!adminHash) throw new Error(`The back office is not set up: ${configError}`);
  checkLocked(ip);
  const ok = await bcrypt.compare(String(password || ''), adminHash);
  if (!ok) { recordFailure(ip); throw new Error('Incorrect password.'); }
  perIp.delete(ip);
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { expires: Date.now() + SESSION_TTL_MS });
  return { token, user: { ...ADMIN } };
}

/* ---------- Sessions & cookies ---------- */
function parseCookies(header = '') {
  return Object.fromEntries(header.split(';').map((c) => c.trim().split('=')).filter((x) => x[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
}

function userFromRequest(req) {
  if (!adminHash) return null;
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (!token) return null;
  const s = sessions.get(token);
  if (!s || s.expires < Date.now()) { sessions.delete(token); return null; }
  s.expires = Date.now() + SESSION_TTL_MS; // sliding expiry
  return { ...ADMIN };
}

function setCookie(res, token, secure) {
  const parts = [`${COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${SESSION_TTL_MS / 1000}`];
  if (secure) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}
function clearCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`);
}
function logout(req) {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (token) sessions.delete(token);
}

function requireUser(req, res, next) {
  const user = userFromRequest(req);
  if (!user) return res.status(401).json({ error: 'Please sign in.' });
  req.user = user;
  next();
}

module.exports = { configure, isConfigured, getConfigError, login, logout, userFromRequest, setCookie, clearCookie, requireUser };
