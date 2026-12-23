'use strict';
/* CIHA website + back office: the Express application.
   - Vercel: api/index.js exports this app as a serverless function.
   - Docker / plain Node: server.js imports it and calls listen(). */

const path = require('path');
const fs = require('fs');
const express = require('express');
const multer = require('multer');

const config = require('./lib/config');
const store = require('./lib/store');
const auth = require('./lib/auth');
const render = require('./lib/render');
const security = require('./lib/security');
const schema = require('./content/schema');
const { ALLOWED, MAX_UPLOAD_BYTES, MAX_FILES, uploadName, sniffImage, UserError } = require('./lib/store/shared');

const MAX_CONTENT_BYTES = 2 * 1024 * 1024;

if (store.configError) console.error(`[storage] NOT CONFIGURED: ${store.configError}`);
else store.init();
auth.configure();

const app = express();
app.disable('x-powered-by');
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.set('trust proxy', config.TRUST_PROXY);

/* ---------- Security headers ---------- */
app.use(security.headers);

/* ---------- CSRF defence for the API ----------
   Session cookie is SameSite=Strict; additionally every state-changing API call
   must come from this origin and carry the X-Requested-With header. */
app.use('/api', (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.headers.origin;
  if (origin) {
    try {
      if (new URL(origin).host !== req.headers.host) return res.status(403).json({ error: 'Cross-origin request blocked.' });
    } catch { return res.status(403).json({ error: 'Bad origin.' }); }
  }
  if (req.headers['x-requested-with'] !== 'ciha-admin') return res.status(403).json({ error: 'Missing request header.' });
  next();
});

app.use(express.json({ limit: MAX_CONTENT_BYTES }));

/* ---------- Static files ----------
   On Vercel, public/ (css, js, assets) is served by the CDN before this function
   runs; these handlers serve the same files under Docker / plain Node. */
const staticOpts = { maxAge: '7d', index: false };
app.use('/css', express.static(path.join(__dirname, 'public/css'), staticOpts));
app.use('/js', express.static(path.join(__dirname, 'public/js'), staticOpts));
app.use('/assets', express.static(path.join(__dirname, 'public/assets'), staticOpts));
app.use('/admin', express.static(path.join(__dirname, 'admin'), { index: 'index.html', maxAge: 0 }));

app.get('/healthz', (req, res) => res.status(store.configError ? 503 : 200).json({ ok: !store.configError, storage: store.mode }));

/* ---------- Storage not configured: explain instead of crashing ---------- */
app.use((req, res, next) => {
  if (!store.configError) return next();
  if (req.path.startsWith('/api/')) {
    if (req.path === '/api/session') return res.json({ user: null, configured: false, configError: store.configError, media: null });
    return res.status(503).json({ error: `Storage is not configured: ${store.configError}` });
  }
  res.status(503).type('text').send('The website is not configured yet (storage). The site owner has been notified in the server logs.');
});

/* ---------- Uploaded images ---------- */
if (store.mode === 'file') {
  app.use('/uploads', express.static(store.UPLOADS_DIR, { ...staticOpts, dotfiles: 'deny' }));
} else {
  // Images live in Vercel Blob. Old /uploads/<name> links keep working via a redirect.
  app.get('/uploads/:name', async (req, res, next) => {
    try {
      const url = await store.mediaUrl(req.params.name);
      if (!url) return res.status(404).send('Not found');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.redirect(301, url);
    } catch (e) { next(e); }
  });
}

/* ---------- Public site ---------- */
app.get('/', async (req, res, next) => {
  try {
    const user = req.query.preview ? await auth.userFromRequest(req) : null;
    const doc = user ? await store.getDraft() : await store.getPublished();
    res.setHeader('Cache-Control', 'no-cache');
    res.render('site', { c: doc.content, h: render, preview: !!user, year: new Date().getFullYear() });
  } catch (e) { next(e); }
});

/* =========================================================
   BACK OFFICE API
   ========================================================= */
const api = express.Router();

/** Client IP for the sign-in lockout. Vercel sets x-real-ip / x-forwarded-for
    itself (client-supplied values are overwritten); elsewhere Express applies
    the TRUST_PROXY setting. */
function clientIp(req) {
  if (config.ON_VERCEL) {
    const v = req.headers['x-real-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (v) return String(v);
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => {
  const status = e.status || 400;
  if (!e.expose) console.error(`[api] ${req.method} ${req.originalUrl}:`, e.message || e);
  res.status(status).json({ error: e.message || 'Request failed.' });
});

/* ---------- Session ---------- */
api.get('/session', wrap(async (req, res) => {
  res.json({
    user: await auth.userFromRequest(req),
    configured: auth.isConfigured(),
    configError: auth.getConfigError(),
    media: store.mode === 'cloud' ? 'blob' : 'disk',
  });
}));

api.post('/login', wrap(async (req, res) => {
  const { token, user } = await auth.login(req.body?.password, clientIp(req));
  auth.setCookie(res, token, config.SECURE_COOKIES);
  await store.audit(user.email, 'login');
  res.json({ user });
}));

api.post('/logout', wrap(async (req, res) => {
  const user = await auth.userFromRequest(req);
  await auth.logout(req);
  auth.clearCookie(res, config.SECURE_COOKIES);
  if (user) await store.audit(user.email, 'logout');
  res.json({ ok: true });
}));

/* Everything below requires a signed-in user */
api.use(auth.requireUser);

api.get('/schema', (req, res) => res.json(schema));

/* ---------- Content ---------- */
api.get('/content', wrap(async (req, res) => {
  const [draft, pub, hasUnpublished] = await Promise.all([store.getDraft(), store.getPublished(), store.hasUnpublished()]);
  res.json({ draft, published: { updatedAt: pub.updatedAt, updatedBy: pub.updatedBy }, hasUnpublished });
}));

api.put('/content', wrap(async (req, res) => {
  const content = req.body?.content;
  if (!content || typeof content !== 'object' || Array.isArray(content)) throw new UserError('Invalid content.');
  const doc = await store.saveDraft(content, req.user.email);
  const section = typeof req.body.section === 'string' ? req.body.section.slice(0, 40) : '';
  await store.audit(req.user.email, 'save-draft', section);
  res.json({ draft: doc, hasUnpublished: await store.hasUnpublished() });
}));

api.post('/publish', wrap(async (req, res) => {
  const note = String(req.body?.note || '').slice(0, 140);
  const doc = await store.publish(req.user.email, note || 'Published');
  await store.audit(req.user.email, 'publish', note);
  res.json({ published: { updatedAt: doc.updatedAt, updatedBy: doc.updatedBy }, hasUnpublished: false });
}));

api.post('/discard', wrap(async (req, res) => {
  const doc = await store.discardDraft(req.user.email);
  await store.audit(req.user.email, 'discard-draft');
  res.json({ draft: doc, hasUnpublished: false });
}));

/* ---------- History ---------- */
api.get('/history', wrap(async (req, res) => res.json(await store.historyIndex())));

api.post('/history/:id/restore', wrap(async (req, res) => {
  const content = await store.getHistoryVersion(req.params.id);
  if (!content) throw new UserError('Version not found.');
  const doc = await store.saveDraft(content, req.user.email);
  await store.audit(req.user.email, 'restore-version', req.params.id);
  res.json({ draft: doc, hasUnpublished: await store.hasUnpublished() });
}));

/* ---------- Media library ---------- */
api.get('/media', wrap(async (req, res) => res.json(await store.mediaList())));

if (store.mode === 'file') {
  // Docker / plain Node: files are posted to this server and kept on disk.
  const upload = multer({
    storage: multer.diskStorage({
      destination: store.UPLOADS_DIR,
      filename: (req, file, cb) => cb(null, uploadName(file.originalname, file.mimetype)),
    }),
    limits: { fileSize: MAX_UPLOAD_BYTES, files: MAX_FILES },
    fileFilter: (req, file, cb) => cb(ALLOWED[file.mimetype] ? null : new UserError('Only JPG, PNG, WEBP or GIF images are allowed.'), !!ALLOWED[file.mimetype]),
  });

  api.post('/media', (req, res) => {
    upload.array('files', MAX_FILES)(req, res, async (err) => {
      const saved = req.files || [];
      if (err) {
        saved.forEach((f) => fs.rm(f.path, { force: true }, () => {}));
        return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Each image must be 8 MB or smaller.' : err.message });
      }
      try {
        // Refuse files whose content is not really the declared image type.
        const bad = saved.filter((f) => {
          const buf = Buffer.alloc(32);
          const fd = fs.openSync(f.path, 'r');
          try { fs.readSync(fd, buf, 0, 32, 0); } finally { fs.closeSync(fd); }
          return sniffImage(buf) !== f.mimetype;
        });
        if (bad.length) {
          saved.forEach((f) => fs.rmSync(f.path, { force: true }));
          return res.status(400).json({ error: 'That file is not a valid image.' });
        }
        const files = saved.map((f) => ({ name: f.filename, path: `uploads/${f.filename}`, size: f.size }));
        for (const f of files) await store.audit(req.user.email, 'upload', f.name);
        res.json(files);
      } catch (e) {
        console.error('[api] upload failed:', e);
        res.status(500).json({ error: 'Upload failed.' });
      }
    });
  });
} else {
  // Vercel: the browser uploads straight to Vercel Blob with a one-file token
  // (function request bodies are limited to 4.5 MB), then asks us to verify it.
  api.post('/media/upload-token', wrap(async (req, res) => {
    const { filename, contentType, size } = req.body || {};
    res.json(await store.mediaUploadToken({ filename: String(filename || ''), contentType: String(contentType || ''), size: Number(size) }));
  }));

  api.post('/media/complete', wrap(async (req, res) => {
    const file = await store.mediaComplete(req.body?.pathname, req.user.email);
    if (file.created) await store.audit(req.user.email, 'upload', file.name);
    res.json({ name: file.name, path: file.path, size: file.size });
  }));
}

api.delete('/media/:name', wrap(async (req, res) => {
  const media = await store.mediaGet(req.params.name);
  if (!media) throw new UserError('File not found.');
  const [draft, pub] = await Promise.all([store.getDraft(), store.getPublished()]);
  const used = JSON.stringify(draft.content) + JSON.stringify(pub.content);
  if (media.refs.some((r) => used.includes(r))) throw new UserError('This image is used on the site (draft or live). Replace it first, then delete.');
  await store.mediaRemove(media.name);
  await store.audit(req.user.email, 'delete-media', media.name);
  res.json({ ok: true });
}));

/* ---------- Activity ---------- */
api.get('/activity', wrap(async (req, res) => res.json(await store.recentActivity(60))));

app.use('/api', api);

app.use((req, res) => res.status(404).send('Not found'));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(`[error] ${req.method} ${req.originalUrl}:`, err && (err.stack || err.message || err));
  if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'Request too large.' });
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
  const status = err && err.status >= 400 && err.status < 600 ? err.status : 500;
  if (req.path.startsWith('/api/')) return res.status(status).json({ error: err && err.expose ? err.message : 'Something went wrong. Please try again.' });
  res.status(status).type('text').send('Sorry, the website is temporarily unavailable. Please try again shortly.');
});

module.exports = app;
