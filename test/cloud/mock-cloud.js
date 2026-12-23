'use strict';
/* Test-only stand-ins for the two cloud services, so the cloud code paths can be
   exercised end-to-end on a laptop:
   - /rest/v1/*   -> proxied to a local PostgREST (what Supabase runs), same URL layout as Supabase
   - /api/blob/*  -> a small Vercel Blob API emulation (put / head / delete), which
                     verifies client tokens the same way Blob does (HMAC, expiry,
                     pathname, content type, max size, no overwrite)
   - https://localhost:<tlsPort>/<pathname> -> serves the stored blobs (public URLs)
   This is NOT the real Vercel Blob service; production must be tested on Vercel. */

const http = require('http');
const https = require('https');
const crypto = require('crypto');

function startMockCloud({ port, tlsPort, postgrest, rwToken, tls }) {
  const blobs = new Map(); // pathname -> { bytes, contentType, uploadedAt }
  const blobUrl = (p) => `https://localhost:${tlsPort}/${p}`;
  const json = (res, status, obj) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
  const fail = (res, status, code, message) => json(res, status, { error: { code, message } });
  const body = (req) => new Promise((r) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => r(Buffer.concat(c))); });

  function auth(req) {
    const t = String(req.headers.authorization || '').replace(/^Bearer /, '');
    if (t === rwToken) return { kind: 'rw' };
    const m = /^vercel_blob_client_([^_]+)_(.+)$/.exec(t);
    if (!m) return null;
    const [sig, payload] = Buffer.from(m[2], 'base64').toString().split('.');
    const expect = crypto.createHmac('sha256', rwToken).update(payload).digest('hex');
    if (!sig || sig.length !== expect.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return null;
    return { kind: 'client', payload: JSON.parse(Buffer.from(payload, 'base64').toString()) };
  }

  const meta = (p, b) => ({ url: blobUrl(p), downloadUrl: blobUrl(p) + '?download=1', pathname: p, size: b.bytes.length, contentType: b.contentType, contentDisposition: 'inline', cacheControl: 'public, max-age=2592000', uploadedAt: b.uploadedAt, etag: '"x"' });
  const toPath = (s) => { try { return new URL(s).pathname.slice(1); } catch { return s; } };

  const api = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname.startsWith('/rest/v1/')) { // Supabase Data API -> PostgREST
      const target = new URL(postgrest + u.pathname.slice('/rest/v1'.length) + u.search);
      const headers = { ...req.headers, host: target.host };
      const up = http.request(target, { method: req.method, headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
      up.on('error', (e) => fail(res, 502, 'bad_gateway', e.message));
      return req.pipe(up);
    }
    if (!u.pathname.startsWith('/api/blob')) return fail(res, 404, 'not_found', 'nope');
    const who = auth(req);
    if (!who) return fail(res, 403, 'forbidden', 'Access denied');
    const sub = u.pathname.slice('/api/blob'.length).replace(/^\/$/, '');

    if (req.method === 'PUT' && sub === '') {
      const pathname = u.searchParams.get('pathname');
      const bytes = await body(req);
      const contentType = req.headers['x-content-type'] || 'application/octet-stream';
      if (req.headers['x-vercel-blob-access'] !== 'public') return fail(res, 400, 'bad_request', 'access must be public');
      let allowOverwrite = req.headers['x-allow-overwrite'] === '1';
      if (who.kind === 'client') {
        const p = who.payload;
        if (p.validUntil < Date.now()) return fail(res, 400, 'client_token_expired', 'Token expired');
        if (p.pathname !== pathname) return fail(res, 400, 'client_token_pathname_mismatch', 'The "pathname" does not match the token payload');
        if (p.allowedContentTypes && !p.allowedContentTypes.includes(contentType)) return fail(res, 400, 'content_type_not_allowed', `contentType ${contentType} is not allowed`);
        if (p.maximumSizeInBytes && bytes.length > p.maximumSizeInBytes) return fail(res, 400, 'file_too_large', `the file length cannot be greater than ${p.maximumSizeInBytes}`);
        allowOverwrite = !!p.allowOverwrite;
      }
      if (blobs.has(pathname) && !allowOverwrite) return fail(res, 400, 'bad_request', 'This blob already exists');
      blobs.set(pathname, { bytes, contentType, uploadedAt: new Date().toISOString() });
      const m = meta(pathname, blobs.get(pathname));
      return json(res, 200, { url: m.url, downloadUrl: m.downloadUrl, pathname, contentType, contentDisposition: 'inline', etag: '"x"' });
    }
    if (who.kind !== 'rw') return fail(res, 403, 'forbidden', 'Access denied');
    if (req.method === 'GET' && sub === '' && u.searchParams.get('url')) {
      const p = toPath(u.searchParams.get('url'));
      return blobs.has(p) ? json(res, 200, meta(p, blobs.get(p))) : fail(res, 404, 'not_found', 'The requested blob does not exist');
    }
    if (req.method === 'POST' && sub === '/delete') {
      const { urls } = JSON.parse((await body(req)).toString());
      urls.forEach((x) => blobs.delete(toPath(x)));
      return json(res, 200, {});
    }
    return fail(res, 400, 'bad_request', `unsupported ${req.method} ${u.pathname}`);
  });

  const files = https.createServer(tls, (req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'https://x').pathname.slice(1));
    const b = blobs.get(p);
    if (!b) { res.writeHead(404); return res.end('not found'); }
    const range = /^bytes=(\d+)-(\d+)?$/.exec(req.headers.range || '');
    if (range) {
      const start = Number(range[1]); const end = Math.min(Number(range[2] ?? b.bytes.length - 1), b.bytes.length - 1);
      res.writeHead(206, { 'content-type': b.contentType, 'content-range': `bytes ${start}-${end}/${b.bytes.length}` });
      return res.end(b.bytes.subarray(start, end + 1));
    }
    res.writeHead(200, { 'content-type': b.contentType, 'content-length': b.bytes.length });
    res.end(b.bytes);
  });

  return Promise.all([new Promise((r) => api.listen(port, r)), new Promise((r) => files.listen(tlsPort, r))])
    .then(() => ({ blobs, close: () => { api.close(); files.close(); } }));
}

module.exports = { startMockCloud };
