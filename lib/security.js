'use strict';
/* Security headers. The same values are mirrored in vercel.json for files that
   Vercel serves straight from its CDN (public/); test/run.js checks they match. */

// The back office uploads images directly from the browser to Vercel Blob.
const BLOB_API = 'https://vercel.com/api/blob/';

const CSP_DIRECTIVES = [
  "default-src 'self'",
  "img-src 'self' data: https:",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "script-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
];

const CSP = CSP_DIRECTIVES.join('; ');
const ADMIN_CSP = CSP_DIRECTIVES.map((d) => (d === "connect-src 'self'" ? `connect-src 'self' ${BLOB_API}` : d)).join('; ');

const BASE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

function headers(req, res, next) {
  for (const [k, v] of Object.entries(BASE_HEADERS)) res.setHeader(k, v);
  res.setHeader('Content-Security-Policy', req.path === '/admin' || req.path.startsWith('/admin/') ? ADMIN_CSP : CSP);
  next();
}

module.exports = { headers, CSP, ADMIN_CSP, BASE_HEADERS, BLOB_API };
