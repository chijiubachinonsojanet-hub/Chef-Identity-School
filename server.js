'use strict';
/* CIHA website + back office server */

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');

const store = require('./lib/store');
const auth = require('./lib/auth');
const render = require('./lib/render');
const schema = require('./content/schema');

const PORT = Number(process.env.PORT) || 3000;
const SECURE_COOKIES = process.env.SECURE_COOKIES === 'true';
const MAX_CONTENT_BYTES = 2 * 1024 * 1024;

store.init();
auth.configure();

const app = express();
app.disable('x-powered-by');
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.set('trust proxy', 'loopback, linklocal, uniquelocal');

/* ---------- Security headers ---------- */
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "img-src 'self' data: https:",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "script-src 'self'",
      "connect-src 'self'",
      "frame-ancestors 'self'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ')
  );
  next();
});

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

/* ---------- Static files ---------- */
const staticOpts = { maxAge: '7d', index: false };
app.use('/css', express.static(path.join(__dirname, 'public/css'), staticOpts));
app.use('/js', express.static(path.join(__dirname, 'public/js'), staticOpts));
app.use('/assets', express.static(path.join(__dirname, 'public/assets'), staticOpts));
app.use('/uploads', express.static(store.UPLOADS_DIR, { ...staticOpts, dotfiles: 'deny' }));
app.use('/admin', express.static(path.join(__dirname, 'admin'), { index: 'index.html', maxAge: 0 }));

/* ---------- Public site ---------- */
app.get('/', (req, res) => {
  const user = req.query.preview ? auth.userFromRequest(req) : null;
  const doc = user ? store.getDraft() : store.getPublished();
  res.setHeader('Cache-Control', 'no-cache');
  res.render('site', { c: doc.content, h: render, preview: !!user, year: new Date().getFullYear() });
});

app.get('/healthz', (req, res) => res.json({ ok: true }));

/* =========================================================
   BACK OFFICE API
   ========================================================= */
const api = express.Router();
const ip = (req) => req.ip || req.socket.remoteAddress || 'unknown';
const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => res.status(400).json({ error: e.message || 'Request failed.' }));

/* ---------- Session ---------- */
api.get('/session', (req, res) => {
  res.json({ user: auth.userFromRequest(req), configured: auth.isConfigured(), configError: auth.getConfigError() });
});

api.post('/login', wrap(async (req, res) => {
  const { token, user } = await auth.login(req.body.password, ip(req));
  auth.setCookie(res, token, SECURE_COOKIES);
  store.audit(user.email, 'login');
  res.json({ user });
}));

api.post('/logout', (req, res) => {
  const user = auth.userFromRequest(req);
  auth.logout(req);
  auth.clearCookie(res);
  if (user) store.audit(user.email, 'logout');
  res.json({ ok: true });
});

/* Everything below requires a signed-in user */
api.use(auth.requireUser);

api.get('/schema', (req, res) => res.json(schema));

/* ---------- Content ---------- */
api.get('/content', (req, res) => {
  const draft = store.getDraft();
  const pub = store.getPublished();
  res.json({ draft, published: { updatedAt: pub.updatedAt, updatedBy: pub.updatedBy }, hasUnpublished: store.hasUnpublished() });
});

api.put('/content', wrap(async (req, res) => {
  const content = req.body?.content;
  if (!content || typeof content !== 'object' || Array.isArray(content)) throw new Error('Invalid content.');
  const doc = store.saveDraft(content, req.user.email);
  const section = typeof req.body.section === 'string' ? req.body.section.slice(0, 40) : '';
  store.audit(req.user.email, 'save-draft', section);
  res.json({ draft: doc, hasUnpublished: store.hasUnpublished() });
}));

api.post('/publish', wrap(async (req, res) => {
  const note = String(req.body?.note || '').slice(0, 140);
  const doc = store.publish(req.user.email, note || 'Published');
  store.audit(req.user.email, 'publish', note);
  res.json({ published: { updatedAt: doc.updatedAt, updatedBy: doc.updatedBy }, hasUnpublished: false });
}));

api.post('/discard', wrap(async (req, res) => {
  const doc = store.discardDraft(req.user.email);
  store.audit(req.user.email, 'discard-draft');
  res.json({ draft: doc, hasUnpublished: false });
}));

/* ---------- History ---------- */
api.get('/history', (req, res) => res.json(store.historyIndex()));

api.post('/history/:id/restore', wrap(async (req, res) => {
  const content = store.getHistoryVersion(req.params.id);
  if (!content) throw new Error('Version not found.');
  const doc = store.saveDraft(content, req.user.email);
  store.audit(req.user.email, 'restore-version', req.params.id);
  res.json({ draft: doc, hasUnpublished: store.hasUnpublished() });
}));

/* ---------- Media library ---------- */
const ALLOWED = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
const upload = multer({
  storage: multer.diskStorage({
    destination: store.UPLOADS_DIR,
    filename: (req, file, cb) => {
      const base = path.parse(file.originalname).name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'image';
      cb(null, `${base}-${crypto.randomBytes(4).toString('hex')}${ALLOWED[file.mimetype]}`);
    },
  }),
  limits: { fileSize: 8 * 1024 * 1024, files: 10 },
  fileFilter: (req, file, cb) => cb(ALLOWED[file.mimetype] ? null : new Error('Only JPG, PNG, WEBP or GIF images are allowed.'), !!ALLOWED[file.mimetype]),
});

function listDir(dir, prefix, removable) {
  try {
    return fs.readdirSync(dir)
      .filter((f) => /\.(jpe?g|png|webp|gif)$/i.test(f))
      .map((f) => {
        const st = fs.statSync(path.join(dir, f));
        return { name: f, path: `${prefix}/${f}`, size: st.size, modified: st.mtime.toISOString(), removable };
      });
  } catch { return []; }
}

api.get('/media', (req, res) => {
  const uploads = listDir(store.UPLOADS_DIR, 'uploads', true).sort((a, b) => b.modified.localeCompare(a.modified));
  const bundled = listDir(path.join(__dirname, 'public/assets/img'), 'assets/img', false);
  res.json([...uploads, ...bundled]);
});

api.post('/media', (req, res) => {
  upload.array('files', 10)(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Each image must be 8 MB or smaller.' : err.message });
    const files = (req.files || []).map((f) => ({ name: f.filename, path: `uploads/${f.filename}`, size: f.size }));
    files.forEach((f) => store.audit(req.user.email, 'upload', f.name));
    res.json(files);
  });
});

api.delete('/media/:name', wrap(async (req, res) => {
  const name = path.basename(req.params.name);
  const file = path.join(store.UPLOADS_DIR, name);
  if (!fs.existsSync(file)) throw new Error('File not found.');
  const ref = `uploads/${name}`;
  const inUse = JSON.stringify(store.getDraft().content).includes(ref) || JSON.stringify(store.getPublished().content).includes(ref);
  if (inUse) throw new Error('This image is used on the site (draft or live). Replace it first, then delete.');
  fs.unlinkSync(file);
  store.audit(req.user.email, 'delete-media', name);
  res.json({ ok: true });
}));

/* ---------- Activity ---------- */
api.get('/activity', (req, res) => res.json(store.recentActivity(60)));

app.use('/api', api);

app.use((req, res) => res.status(404).send('Not found'));

app.listen(PORT, () => console.log(`CIHA site on http://localhost:${PORT}  ·  back office on /admin`));
