'use strict';
/* Runtime configuration, read once from the environment.

   Storage backends
   - "cloud": Supabase Postgres (content, history, activity, sessions) + Vercel Blob (images).
              Selected when SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and BLOB_READ_WRITE_TOKEN are set,
              and always on Vercel.
   - "file":  the original JSON files + uploads folder in DATA_DIR. For Docker / a single
              long-running Node server with a persistent volume, when none of the above are set. */

const ON_VERCEL = !!process.env.VERCEL;

function flag(name, fallback) {
  const v = (process.env[name] || '').trim().toLowerCase();
  if (v === 'true' || v === '1') return true;
  if (v === 'false' || v === '0') return false;
  return fallback;
}

function storageConfig() {
  const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
  const supabaseKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const blobToken = (process.env.BLOB_READ_WRITE_TOKEN || '').trim();
  // Any cloud variable (or running on Vercel) selects cloud storage; it then needs all three.
  // Vercel never falls back to files: its filesystem is read-only and not persistent.
  const mode = supabaseUrl || supabaseKey || blobToken || ON_VERCEL ? 'cloud' : 'file';
  let error = null;

  if (mode === 'cloud') {
    const missing = [];
    if (!supabaseUrl) missing.push('SUPABASE_URL');
    if (!supabaseKey) missing.push('SUPABASE_SERVICE_ROLE_KEY');
    if (!blobToken) missing.push('BLOB_READ_WRITE_TOKEN');
    if (missing.length) error = `Missing environment variable(s): ${missing.join(', ')}.`;
    else if (!/^https:\/\//i.test(supabaseUrl) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(supabaseUrl)) error = 'SUPABASE_URL must be an https:// URL.';
  }
  return { mode, error, supabaseUrl, supabaseKey, blobToken };
}

/* Express "trust proxy": which proxies may set X-Forwarded-For (used for the
   per-IP sign-in lockout). On Vercel the client IP is taken from the
   platform-set x-real-ip / x-forwarded-for headers instead (see clientIp). */
function trustProxy() {
  const v = (process.env.TRUST_PROXY || '').trim();
  if (!v) return 'loopback, linklocal, uniquelocal';
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (/^\d+$/.test(v)) return Number(v);
  return v;
}

module.exports = {
  ON_VERCEL,
  PORT: Number(process.env.PORT) || 3000,
  // Vercel always serves over HTTPS, so cookies are Secure there unless explicitly disabled.
  SECURE_COOKIES: flag('SECURE_COOKIES', ON_VERCEL),
  TRUST_PROXY: trustProxy(),
  storage: storageConfig(),
};
