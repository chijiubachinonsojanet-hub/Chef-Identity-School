'use strict';
/* End-to-end tests (real HTTP against real app processes).

     npm test               -> file storage (Docker-style), no services needed
     npm test -- cloud      -> cloud storage: needs the local test stack first:
                               docker compose -p ciha-test -f test/cloud/docker-compose.yml up -d
     npm test -- all

   Cloud mode runs the app against a real Postgres via PostgREST (the engine behind
   Supabase's Data API) and a local emulation of the Vercel Blob API. It starts TWO
   app instances: A via server.js, B via api/index.js (the Vercel function entry)
   with VERCEL=1, to prove sessions, lockouts and content are shared between
   separate instances. It does NOT replace testing the real deployment on Vercel. */

const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const assert = require('assert/strict');

const ROOT = path.join(__dirname, '..');
const PASSWORD = 'TestPassword123';
const which = process.argv[2] || 'file';
let passed = 0;
const failures = [];

/* ---------- tiny HTTP client with a cookie jar ---------- */
function client(base, extraHeaders = {}) {
  const jar = {};
  const c = async (p, { method = 'GET', body, headers = {}, form, raw } = {}) => {
    const h = { ...extraHeaders, ...headers };
    const cookie = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
    if (cookie) h.cookie = cookie;
    if (method !== 'GET' && h['x-requested-with'] === undefined) h['x-requested-with'] = 'ciha-admin';
    let payload;
    if (form) payload = form;
    else if (body !== undefined) { h['content-type'] = 'application/json'; payload = JSON.stringify(body); }
    const res = await fetch(base + p, { method, headers: h, body: payload, redirect: 'manual' });
    for (const sc of res.headers.getSetCookie()) {
      const [kv] = sc.split(';'); const i = kv.indexOf('=');
      const k = kv.slice(0, i); const v = kv.slice(i + 1);
      if (v) jar[k] = v; else delete jar[k];
    }
    const text = raw ? null : await res.text();
    let data = null; try { data = JSON.parse(text); } catch { /* html */ }
    return { status: res.status, headers: res.headers, text, data, res };
  };
  c.jar = jar;
  return c;
}

async function test(name, fn) {
  try { await fn(); passed++; console.log(`  ✓ ${name}`); } catch (e) { failures.push(name); console.log(`  ✗ ${name}\n      ${e.message.split('\n').join('\n      ')}`); }
}

/* ---------- process helpers ---------- */
const children = [];
function startApp({ port, env, vercelEntry = false }) {
  const args = vercelEntry
    ? ['-e', `require('http').createServer(require(${JSON.stringify(path.join(ROOT, 'api/index.js'))})).listen(${port})`]
    : [path.join(ROOT, 'server.js')];
  const child = spawn(process.execPath, args, { cwd: ROOT, env: { PATH: process.env.PATH, SYSTEMROOT: process.env.SYSTEMROOT, PORT: String(port), ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  child.log = '';
  child.stdout.on('data', (d) => { child.log += d; });
  child.stderr.on('data', (d) => { child.log += d; });
  children.push(child);
  return waitFor(`http://127.0.0.1:${port}/healthz`).then(() => child);
}
async function waitFor(url, ms = 15000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { await fetch(url); return; } catch { await new Promise((r) => setTimeout(r, 150)); }
  }
  throw new Error(`timeout waiting for ${url}`);
}
const stop = (c) => new Promise((r) => { if (c.exitCode !== null) return r(); c.once('exit', r); c.kill(); });

/* Test images (real file headers) */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const NOT_AN_IMAGE = Buffer.from('this is plain text pretending to be a jpeg image file');

/* Snapshot of the project tree (minus node_modules/.git) to prove nothing is written there. */
function tree(dir = ROOT, out = []) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git'].includes(f.name)) continue;
    const p = path.join(dir, f.name);
    if (f.isDirectory()) tree(p, out); else out.push(`${p}:${fs.statSync(p).size}:${fs.statSync(p).mtimeMs}`);
  }
  return out.sort().join('\n');
}

/* =========================================================
   Shared scenario: runs against instance A, cross-checks on B
   ========================================================= */
async function scenario({ A, B, mode, blobPut }) {
  const a = client(A);
  const marker = `Marker ${crypto.randomBytes(4).toString('hex')}`;

  await test('public homepage renders with all sections', async () => {
    const r = await client(A)('/');
    assert.equal(r.status, 200);
    assert.match(r.text, /Chef Identity Hospitality Academy/);
    for (const id of ['academics', 'admissions', 'contact']) assert.match(r.text, new RegExp(`id="${id}"`), `section #${id}`);
    assert.match(r.headers.get('content-security-policy'), /default-src 'self'/);
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(r.headers.get('x-frame-options'), 'SAMEORIGIN');
  });

  await test('static assets and back office load', async () => {
    assert.equal((await client(A)('/css/style.css')).status, 200);
    assert.equal((await client(A)('/js/main.js')).status, 200);
    assert.equal((await client(A)('/assets/img/logo-mark.png', { raw: true })).status, 200);
    const adm = await client(B)('/admin/');
    assert.equal(adm.status, 200);
    assert.match(adm.text, /CIHA Back Office/);
    assert.match(adm.headers.get('content-security-policy'), /connect-src 'self' https:\/\/vercel\.com\/api\/blob\//);
    assert.equal((await client(B)('/admin/admin.js')).status, 200);
    assert.equal((await client(B)('/admin/vendor/blob-client.js')).status, 200);
    assert.equal((await client(B)('/nope')).status, 404);
  });

  await test('session endpoint reports signed-out + storage mode', async () => {
    const r = await client(A)('/api/session');
    assert.deepEqual(r.data, { user: null, configured: true, configError: null, media: mode === 'cloud' ? 'blob' : 'disk' });
  });

  await test('API rejects unauthenticated access', async () => {
    assert.equal((await client(A)('/api/content')).status, 401);
    assert.equal((await client(B)('/api/media')).status, 401);
  });

  await test('CSRF: missing header and foreign Origin are blocked', async () => {
    assert.equal((await client(A)('/api/login', { method: 'POST', body: { password: PASSWORD }, headers: { 'x-requested-with': '' } })).status, 403);
    assert.equal((await client(A)('/api/login', { method: 'POST', body: { password: PASSWORD }, headers: { origin: 'https://evil.example' } })).status, 403);
  });

  await test('wrong password is refused', async () => {
    const r = await client(A)('/api/login', { method: 'POST', body: { password: 'WrongPassword999' } });
    assert.equal(r.status, 400); assert.equal(r.data.error, 'Incorrect password.');
  });

  await test('login sets HttpOnly SameSite=Strict 8h cookie', async () => {
    const r = await a('/api/login', { method: 'POST', body: { password: PASSWORD } });
    assert.equal(r.status, 200, r.text);
    const sc = r.headers.get('set-cookie');
    assert.match(sc, /^ciha_admin=[0-9a-f]{64}; Path=\/; HttpOnly; SameSite=Strict; Max-Age=28800/);
    assert.equal((await a('/api/session')).data.user.role, 'admin');
  });

  // The same cookie on the other instance (cloud: shared DB sessions).
  const b = client(B); Object.assign(b.jar, a.jar);
  if (mode === 'cloud') {
    await test('session works on a second, separate instance (Vercel entry)', async () => {
      assert.equal((await b('/api/session')).data.user?.role, 'admin');
      assert.equal((await b('/api/content')).status, 200);
    });
  }

  let original;
  await test('settings + homepage edits save as a draft', async () => {
    const r = await a('/api/content');
    assert.equal(r.status, 200);
    original = r.data.draft.content;
    const content = structuredClone(original);
    content.site.tagline = `Tagline ${marker}`;
    content.hero.lead = `${marker} lead text <script>alert(1)</script>`;
    const s = await a('/api/content', { method: 'PUT', body: { content, section: 'hero' } });
    assert.equal(s.status, 200, s.text);
    assert.equal(s.data.hasUnpublished, true);
    assert.ok((await b('/api/content')).data.draft.content.hero.lead.includes(marker), 'draft visible on the other instance');
  });

  await test('draft is NOT public; preview shows it only to signed-in users', async () => {
    assert.doesNotMatch((await client(A)('/')).text, new RegExp(marker));
    assert.doesNotMatch((await client(A)('/?preview=1')).text, new RegExp(marker));
    const pv = await a('/?preview=1');
    assert.match(pv.text, new RegExp(marker));
    assert.match(pv.text, /Draft preview/);
    assert.match(pv.text, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/, 'HTML is escaped');
    assert.doesNotMatch(pv.text, /<script>alert\(1\)<\/script>/);
  });

  await test('publish makes the draft live', async () => {
    const r = await a('/api/publish', { method: 'POST', body: { note: `Publish ${marker}` } });
    assert.equal(r.status, 200, r.text);
    assert.equal(r.data.hasUnpublished, false);
    assert.match((await client(A)('/')).text, new RegExp(marker));
    assert.match((await client(B)('/')).text, new RegExp(mode === 'cloud' ? marker : 'Chef Identity'));
  });

  let history;
  await test('version history lists the publish', async () => {
    history = (await a('/api/history')).data;
    assert.ok(history.length >= 2);
    assert.equal(history[0].note, `Publish ${marker}`);
    assert.equal(history[0].by, 'Admin');
    assert.equal(history.at(-1).note, 'Initial content');
  });

  await test('restore a previous version into the draft, then discard', async () => {
    const r = await a(`/api/history/${history[1].id}/restore`, { method: 'POST' });
    assert.equal(r.status, 200, r.text);
    assert.equal(r.data.hasUnpublished, true);
    assert.doesNotMatch(JSON.stringify(r.data.draft.content), new RegExp(marker));
    assert.match((await client(A)('/')).text, new RegExp(marker), 'live site unchanged until publish');
    const d = await a('/api/discard', { method: 'POST' });
    assert.equal(d.data.hasUnpublished, false);
    assert.match(JSON.stringify(d.data.draft.content), new RegExp(marker));
    assert.equal((await a('/api/history/../../etc/restore', { method: 'POST' })).status, 404);
    assert.equal((await a('/api/history/does-not-exist/restore', { method: 'POST' })).data.error, 'Version not found.');
  });

  /* ---------- Media ---------- */
  async function upload(c, name, type, bytes) {
    if (mode === 'file') {
      const form = new FormData();
      form.append('files', new Blob([bytes], { type }), name);
      const r = await c('/api/media', { method: 'POST', form });
      if (r.status !== 200) throw Object.assign(new Error(r.data?.error || r.text), { status: r.status });
      return r.data[0];
    }
    const t = await c('/api/media/upload-token', { method: 'POST', body: { filename: name, contentType: type, size: bytes.length } });
    if (t.status !== 200) throw Object.assign(new Error(t.data?.error), { status: t.status });
    await blobPut(t.data.pathname, bytes, { access: 'public', token: t.data.token, contentType: type });
    const r = await c('/api/media/complete', { method: 'POST', body: { pathname: t.data.pathname } });
    if (r.status !== 200) throw Object.assign(new Error(r.data?.error), { status: r.status });
    return r.data;
  }

  let img;
  await test('image upload works and appears in the media library', async () => {
    img = await upload(mode === 'cloud' ? b : a, 'My Photo!.png', 'image/png', PNG);
    assert.match(img.name, /^my-photo-[0-9a-f]{8}\.png$/);
    if (mode === 'cloud') assert.match(img.path, /^https:\/\/localhost:\d+\/uploads\/my-photo-[0-9a-f]{8}\.png$/);
    else assert.equal(img.path, `uploads/${img.name}`);
    const list = (await a('/api/media')).data;
    assert.equal(list[0].name, img.name); assert.equal(list[0].removable, true);
    assert.ok(list.some((m) => m.path === 'assets/img/logo-mark.png' && m.removable === false), 'built-in images listed');
  });

  await test('uploaded image is served and usable on the public site', async () => {
    const url = mode === 'cloud' ? img.path : `${A}/${img.path}`;
    const got = Buffer.from(await (await fetch(url)).arrayBuffer());
    assert.ok(got.equals(PNG));
    const content = (await a('/api/content')).data.draft.content;
    content.about.image1 = img.path;
    await a('/api/content', { method: 'PUT', body: { content } });
    await a('/api/publish', { method: 'POST', body: { note: 'image' } });
    const home = await client(A)('/');
    assert.ok(home.text.includes(`src="${img.path}"`), 'image on homepage');
  });

  if (mode === 'cloud') {
    await test('legacy /uploads/<name> link redirects to the Blob URL', async () => {
      const r = await client(B)(`/uploads/${img.name}`);
      assert.equal(r.status, 301); assert.equal(r.headers.get('location'), img.path);
      assert.equal((await client(B)('/uploads/missing-00000000.png')).status, 404);
    });
  }

  await test('upload validation: type, size, fake image content', async () => {
    await assert.rejects(upload(a, 'x.svg', 'image/svg+xml', Buffer.from('<svg/>')), /Only JPG, PNG, WEBP or GIF/);
    await assert.rejects(upload(a, 'fake.jpg', 'image/jpeg', NOT_AN_IMAGE), /not a valid image/);
    if (mode === 'cloud') {
      const big = await a('/api/media/upload-token', { method: 'POST', body: { filename: 'big.jpg', contentType: 'image/jpeg', size: 8 * 1024 * 1024 + 1 } });
      assert.equal(big.data.error, 'Each image must be 8 MB or smaller.');
      // A token is bound to its one pathname / type / size: try to abuse it.
      const t = (await a('/api/media/upload-token', { method: 'POST', body: { filename: 'a.png', contentType: 'image/png', size: 10 } })).data;
      await assert.rejects(blobPut('uploads/evil.png', PNG, { access: 'public', token: t.token, contentType: 'image/png' }), /pathname/i);
      await assert.rejects(blobPut(t.pathname, PNG, { access: 'public', token: t.token, contentType: 'text/html' }), /content ?type/i);
      await assert.rejects(blobPut(t.pathname, Buffer.alloc(8 * 1024 * 1024 + 10, 1), { access: 'public', token: t.token, contentType: 'image/png' }), /too large|length|8388608/i);
      assert.equal((await a('/api/media/complete', { method: 'POST', body: { pathname: '../secret.png' } })).data.error, 'Invalid upload.');
      assert.equal((await a('/api/media/upload-token', { method: 'POST', body: { filename: 'a.png', contentType: 'image/png', size: 10 }, headers: { origin: 'https://evil.example' } })).status, 403);
    } else {
      const form = new FormData();
      form.append('files', new Blob([Buffer.alloc(8 * 1024 * 1024 + 1)], { type: 'image/png' }), 'big.png');
      assert.equal((await a('/api/media', { method: 'POST', form })).data.error, 'Each image must be 8 MB or smaller.');
    }
    const names = (await a('/api/media')).data.filter((m) => m.removable).map((m) => m.name);
    assert.deepEqual(names, [img.name], 'rejected files were not kept');
  });

  await test('an image in use cannot be deleted; unused can', async () => {
    const r = await a(`/api/media/${encodeURIComponent(img.name)}`, { method: 'DELETE' });
    assert.match(r.data.error, /used on the site/);
    const content = (await a('/api/content')).data.draft.content;
    content.about.image1 = original.about.image1;
    await a('/api/content', { method: 'PUT', body: { content } });
    await a('/api/publish', { method: 'POST', body: { note: 'revert image' } });
    const d = await a(`/api/media/${encodeURIComponent(img.name)}`, { method: 'DELETE' });
    assert.equal(d.status, 200, d.text);
    assert.equal((await a('/api/media')).data.filter((m) => m.removable).length, 0);
    const gone = await fetch(mode === 'cloud' ? img.path : `${A}/${img.path}`);
    assert.equal(gone.status, 404, 'file removed from storage');
    assert.equal((await a('/api/media/..%2F..%2Fpackage.json', { method: 'DELETE' })).data.error, 'File not found.');
  });

  await test('activity log records the actions', async () => {
    const acts = (await (mode === 'cloud' ? b : a)('/api/activity')).data.map((x) => x.action);
    for (const k of ['login', 'save-draft', 'publish', 'restore-version', 'discard-draft', 'upload', 'delete-media']) assert.ok(acts.includes(k), `missing ${k}`);
    assert.equal(acts[0], 'delete-media', 'newest first');
  });

  await test('logout ends the session (on every instance)', async () => {
    const r = await a('/api/logout', { method: 'POST' });
    assert.equal(r.status, 200);
    assert.match(r.headers.get('set-cookie'), /ciha_admin=; Path=\/; HttpOnly; SameSite=Strict; Max-Age=0/);
    assert.equal((await a('/api/content')).status, 401);
    assert.equal((await b('/api/content')).status, 401, 'old cookie rejected on the other instance');
  });

  await test('sign-in lockout after 5 wrong passwords (shared across instances in cloud)', async () => {
    const ip = `203.0.113.${crypto.randomInt(1, 250)}`;
    const onA = client(A, { 'x-forwarded-for': ip });
    for (let i = 0; i < 5; i++) assert.equal((await onA('/api/login', { method: 'POST', body: { password: 'bad-password-1' } })).data.error, 'Incorrect password.');
    assert.match((await onA('/api/login', { method: 'POST', body: { password: PASSWORD } })).data.error, /Too many failed attempts/);
    if (mode === 'cloud') {
      const onB = client(B, { 'x-real-ip': ip, 'x-forwarded-for': ip });
      assert.match((await onB('/api/login', { method: 'POST', body: { password: PASSWORD } })).data.error, /Too many failed attempts/, 'locked on B too');
    }
    const other = client(A, { 'x-forwarded-for': '198.51.100.9' });
    assert.equal((await other('/api/login', { method: 'POST', body: { password: PASSWORD } })).status, 200, 'other IPs unaffected');
  });
}

/* =========================================================
   Runs
   ========================================================= */
async function runFile() {
  console.log('\n[file storage: Docker / plain Node]');
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ciha-file-'));
  const env = { DATA_DIR: dataDir, ADMIN_PASSWORD: PASSWORD };
  const A = await startApp({ port: 3931, env });
  try {
    await scenario({ A: 'http://127.0.0.1:3931', B: 'http://127.0.0.1:3931', mode: 'file' });
  } finally { await stop(A); fs.rmSync(dataDir, { recursive: true, force: true }); }
}

async function runCloud() {
  console.log('\n[cloud storage: Postgres/PostgREST + Blob emulation, 2 instances]');
  const secret = 'test-only-jwt-secret-at-least-32-characters-long';
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ role: 'service_role', iss: 'test', exp: Math.floor(Date.now() / 1000) + 3600 })}`;
  const serviceKey = `${unsigned}.${crypto.createHmac('sha256', secret).update(unsigned).digest('base64url')}`;
  const anonUnsigned = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ role: 'anon', exp: Math.floor(Date.now() / 1000) + 3600 })}`;
  const anonKey = `${anonUnsigned}.${crypto.createHmac('sha256', secret).update(anonUnsigned).digest('base64url')}`;
  const rwToken = 'vercel_blob_rw_teststore_' + crypto.randomBytes(12).toString('hex');

  try { await fetch('http://127.0.0.1:47330/'); } catch {
    throw new Error('Local test database not running. Start it with:\n  docker compose -p ciha-test -f test/cloud/docker-compose.yml up -d');
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ciha-tls-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', path.join(tmp, 'k.pem'), '-out', path.join(tmp, 'c.pem'), '-days', '1', '-subj', '/CN=localhost'], { stdio: 'ignore' });
  const { startMockCloud } = require('./cloud/mock-cloud');
  const mock = await startMockCloud({ port: 47331, tlsPort: 47332, postgrest: 'http://127.0.0.1:47330', rwToken, tls: { key: fs.readFileSync(path.join(tmp, 'k.pem')), cert: fs.readFileSync(path.join(tmp, 'c.pem')) } });

  // Fresh database state for a repeatable run.
  const rest = (p, init = {}) => fetch(`http://127.0.0.1:47330${p}`, { ...init, headers: { authorization: `Bearer ${serviceKey}`, 'content-type': 'application/json', ...(init.headers || {}) } });
  async function resetDb(keep = ['ciha_sessions', 'ciha_config', 'ciha_login_throttle']) {
    for (const [t, col] of [['ciha_content', 'slot'], ['ciha_history', 'id'], ['ciha_audit', 'action'], ['ciha_media', 'name'], ['ciha_sessions', 'token_hash'], ['ciha_login_throttle', 'key'], ['ciha_config', 'key']]) {
      if (keep.includes(t)) continue;
      const r = await rest(`/${t}?${col}=not.is.null`, { method: 'DELETE' });
      if (!r.ok) throw new Error(`reset ${t}: ${r.status} ${await r.text()}`);
    }
  }
  await resetDb([]);

  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'; // test-only self-signed blob host
  process.env.VERCEL_BLOB_API_URL = 'http://127.0.0.1:47331/api/blob';
  const { put } = require('@vercel/blob/client'); // the same function the browser bundle exposes
  const blobPut = (p, bytes, opts) => put(p, new Blob([bytes], { type: opts.contentType }), opts);

  const env = {
    ADMIN_PASSWORD: PASSWORD,
    SUPABASE_URL: 'http://127.0.0.1:47331',
    SUPABASE_SERVICE_ROLE_KEY: serviceKey,
    BLOB_READ_WRITE_TOKEN: rwToken,
    VERCEL_BLOB_API_URL: 'http://127.0.0.1:47331/api/blob',
    NODE_TLS_REJECT_UNAUTHORIZED: '0',
    DATA_DIR: path.join(tmp, 'must-not-exist'),
  };
  const before = tree();
  const A = await startApp({ port: 3941, env });
  const B = await startApp({ port: 3942, env: { ...env, VERCEL: '1' }, vercelEntry: true });
  const AU = 'http://127.0.0.1:3941'; const BU = 'http://127.0.0.1:3942';
  try {
    await scenario({ A: AU, B: BU, mode: 'cloud', blobPut });

    await test('Vercel instance sends Secure cookies', async () => {
      const r = await client(BU)('/api/login', { method: 'POST', body: { password: PASSWORD } });
      assert.match(r.headers.get('set-cookie'), /; Secure$/);
    });

    await test('database is locked down: anon key cannot read or write any table/function', async () => {
      for (const t of ['ciha_content', 'ciha_sessions', 'ciha_config', 'ciha_media', 'ciha_audit', 'ciha_history', 'ciha_login_throttle']) {
        const r = await fetch(`http://127.0.0.1:47331/rest/v1/${t}?select=*`, { headers: { apikey: anonKey, authorization: `Bearer ${anonKey}` } });
        assert.ok(r.status === 401 || r.status === 403, `${t} readable by anon (${r.status})`);
      }
      const rpc = await fetch('http://127.0.0.1:47331/rest/v1/rpc/ciha_publish', { method: 'POST', headers: { apikey: anonKey, authorization: `Bearer ${anonKey}`, 'content-type': 'application/json' }, body: '{"p_user":"x","p_note":"x","p_history_id":"x"}' });
      assert.ok(rpc.status === 401 || rpc.status === 403, `rpc callable by anon (${rpc.status})`);
    });

    await test('session tokens are stored hashed, never in clear', async () => {
      const c = client(AU);
      await c('/api/login', { method: 'POST', body: { password: PASSWORD } });
      const rows = await (await rest('/ciha_sessions?select=token_hash')).json();
      assert.ok(!rows.some((r) => r.token_hash === c.jar.ciha_admin));
      assert.ok(rows.some((r) => r.token_hash === crypto.createHash('sha256').update(c.jar.ciha_admin).digest('hex')));
      const cfg = await (await rest('/ciha_config?select=value')).json();
      assert.match(cfg[0].value, /^\$2[aby]\$12\$/, 'bcrypt hash stored');
      assert.ok(!JSON.stringify(cfg).includes(PASSWORD));
    });

    await test('changing ADMIN_PASSWORD signs everyone out', async () => {
      const c = client(AU);
      await c('/api/login', { method: 'POST', body: { password: PASSWORD } });
      assert.equal((await c('/api/content')).status, 200);
      const C = await startApp({ port: 3943, env: { ...env, VERCEL: '1', ADMIN_PASSWORD: 'NewPassword456' }, vercelEntry: true });
      const onC = client('http://127.0.0.1:3943'); Object.assign(onC.jar, c.jar);
      assert.equal((await onC('/api/content')).status, 401, 'old session rejected after password change');
      assert.equal((await c('/api/content')).status, 401, 'and on the other instances');
      assert.equal((await client('http://127.0.0.1:3943')('/api/login', { method: 'POST', body: { password: 'NewPassword456' } })).status, 200);
      await stop(C);
    });

    await test('no application data written to the local filesystem', async () => {
      assert.equal(fs.existsSync(env.DATA_DIR), false);
      assert.equal(tree(), before, 'project files changed during cloud run');
    });

    /* ---------- Migration from the original file storage ---------- */
    console.log('\n[migration: file data -> Supabase + Blob]');
    // Produce a genuine legacy data directory with the file-storage app.
    const legacy = fs.mkdtempSync(path.join(os.tmpdir(), 'ciha-legacy-'));
    const F = await startApp({ port: 3961, env: { DATA_DIR: legacy, ADMIN_PASSWORD: PASSWORD } });
    const f = client('http://127.0.0.1:3961');
    await f('/api/login', { method: 'POST', body: { password: PASSWORD } });
    const form = new FormData(); form.append('files', new Blob([PNG], { type: 'image/png' }), 'Legacy Photo.png');
    const legacyImg = (await f('/api/media', { method: 'POST', form })).data[0];
    let lc = (await f('/api/content')).data.draft.content;
    lc.about.image1 = legacyImg.path; lc.hero.slides = [`/${legacyImg.path}`, 'assets/img/chef-at-stove.jpg']; lc.hero.lead = 'Legacy published lead';
    await f('/api/content', { method: 'PUT', body: { content: lc } });
    await f('/api/publish', { method: 'POST', body: { note: 'Legacy publish' } });
    lc = structuredClone(lc); lc.hero.lead = 'Legacy unpublished draft';
    await f('/api/content', { method: 'PUT', body: { content: lc } });
    await stop(F);
    fs.writeFileSync(path.join(legacy, 'uploads', 'notes.txt.png'), 'not an image'); // must be skipped
    const legacyBefore = tree(legacy);

    // Async spawn: the Supabase/Blob stand-ins run inside this process.
    const migrate = (...extra) => new Promise((resolve) => {
      const p = spawn(process.execPath, [path.join(ROOT, 'scripts/migrate.js'), '--data-dir', legacy, ...extra], { cwd: ROOT, env: { ...process.env, ...env } });
      let out = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
      p.on('close', (code) => resolve({ code, out }));
    });
    const count = async (t) => (await (await rest(`/${t}?select=*`)).json()).length;

    await test('migration never overwrites edited production content', async () => {
      const liveBefore = (await client(AU)('/')).text;
      const dry = await migrate('--dry-run');
      assert.equal(dry.code, 0, dry.out);
      const r = await migrate();
      assert.equal(r.code, 0, r.out);
      assert.match(r.out, /KEPT existing production content/);
      assert.match(r.out, /skipped notes\.txt\.png/);
      assert.equal((await client(AU)('/')).text, liveBefore, 'live site unchanged');
      assert.ok((await (await rest('/ciha_history?select=note')).json()).some((h) => h.note === 'Legacy publish'), 'history still imported');
    });

    await test('migration into a fresh (seeded) database imports everything with Blob URLs', async () => {
      await resetDb();
      assert.equal((await client(AU)('/')).status, 200); // the app seeds default content
      const r = await migrate();
      assert.equal(r.code, 0, r.out);
      assert.match(r.out, /imported \(replaced the untouched default seed\)/);
      assert.match(r.out, /Migration complete and verified/);
      const media = await (await rest('/ciha_media?select=*')).json();
      assert.equal(media.length, 1);
      assert.equal(media[0].name, legacyImg.name);
      const home = (await client(AU)('/')).text;
      assert.match(home, /Legacy published lead/);
      assert.ok(home.includes(`src="${media[0].url}"`), 'image reference rewritten to the Blob URL');
      assert.ok(home.includes(`url('${media[0].url}')`), 'leading-slash reference rewritten too');
      assert.ok(Buffer.from(await (await fetch(media[0].url)).arrayBuffer()).equals(PNG));
      const c = client(AU); await c('/api/login', { method: 'POST', body: { password: PASSWORD } });
      const d = (await c('/api/content')).data;
      assert.equal(d.draft.content.hero.lead, 'Legacy unpublished draft');
      assert.equal(d.hasUnpublished, true);
      const hist = (await c('/api/history')).data;
      assert.deepEqual(hist.map((h) => h.note), ['Legacy publish', 'Initial content']);
      const acts = (await c('/api/activity')).data.map((a) => a.action);
      for (const k of ['upload', 'publish', 'save-draft']) assert.ok(acts.includes(k), k);
      const restored = await c(`/api/history/${hist[0].id}/restore`, { method: 'POST' });
      assert.equal(restored.data.draft.content.about.image1, media[0].url);
    });

    await test('migration is safe to re-run (no duplicates) and never touches the source', async () => {
      const counts = {}; for (const t of ['ciha_media', 'ciha_history', 'ciha_audit']) counts[t] = await count(t);
      const r = await migrate();
      assert.equal(r.code, 0, r.out);
      assert.match(r.out, /Media:\s+0 uploaded, 1 already there/);
      assert.match(r.out, /History:\s+0 imported/);
      assert.match(r.out, /Activity: 0 imported/);
      for (const t of Object.keys(counts)) assert.equal(await count(t), counts[t], t);
      assert.equal(tree(legacy), legacyBefore, 'legacy data directory unchanged');
    });
    fs.rmSync(legacy, { recursive: true, force: true });
  } finally {
    await stop(A); await stop(B); mock.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

async function runVercelMisconfigured() {
  console.log('\n[Vercel entry without cloud configuration]');
  const before = tree();
  const child = await startApp({ port: 3951, env: { VERCEL: '1', ADMIN_PASSWORD: PASSWORD }, vercelEntry: true });
  try {
    await test('does not crash; explains the missing configuration; writes nothing', async () => {
      const h = await fetch('http://127.0.0.1:3951/healthz');
      assert.equal(h.status, 503);
      const home = await fetch('http://127.0.0.1:3951/');
      assert.equal(home.status, 503);
      assert.match(await home.text(), /not configured/);
      const s = await (await fetch('http://127.0.0.1:3951/api/session')).json();
      assert.match(s.configError, /SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, BLOB_READ_WRITE_TOKEN/);
      assert.equal(fs.existsSync(path.join(ROOT, 'data')), false);
      assert.equal(tree(), before);
    });
  } finally { await stop(child); }
}

async function runStatic() {
  console.log('\n[configuration]');
  await test('vercel.json static-file CSP matches the app CSP', async () => {
    const v = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
    const hs = Object.fromEntries(v.headers[0].headers.map((h) => [h.key, h.value]));
    const sec = require('../lib/security');
    assert.equal(hs['Content-Security-Policy'], sec.CSP);
    for (const [k, val] of Object.entries(sec.BASE_HEADERS)) assert.equal(hs[k], val, k);
  });
  await test('every file needed at runtime is in the function bundle (includeFiles)', async () => {
    const v = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
    const inc = v.functions['api/index.js'].includeFiles;
    for (const d of ['views', 'content', 'admin', 'public/assets/img']) assert.ok(inc.includes(d), d);
    assert.equal(v.rewrites[0].destination, '/api/index');
    assert.equal(v.outputDirectory, 'public');
  });
}

(async () => {
  try {
    await runStatic();
    if (which === 'file' || which === 'all') await runFile();
    await runVercelMisconfigured();
    if (which === 'cloud' || which === 'all') await runCloud();
  } catch (e) {
    failures.push(e.message); console.error(`\n${e.message}`);
  } finally {
    for (const c of children) if (c.exitCode === null) c.kill();
  }
  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) {
    for (const c of children) if (/error|fail/i.test(c.log)) console.log('\n--- app log ---\n' + c.log.slice(-3000));
    process.exit(1);
  }
})();
