/* CIHA Back Office — single-page admin app (no framework) */
(() => {
  'use strict';

  /* =========================================================
     Helpers
     ========================================================= */
  const $ = (s, c = document) => c.querySelector(s);
  const app = $('#app');

  /** el('div', {class:'x', onclick: fn}, child, 'text', ...) — text is always set safely. */
  function el(tag, attrs = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k === 'style') n.setAttribute('style', v);
      else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
      else if (k === 'dataset') Object.assign(n.dataset, v);
      else if (k in n && typeof v !== 'string') n[k] = v;
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      n.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
    return n;
  }



// Static Icon  
  const ICONS = {
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    ribbon: '<path d="M3 8h18v8H3z"/><path d="M7 8v8M17 8v8"/>',
    quote: '<path d="M7 7h4v4c0 3-2 5-4 6M15 7h4v4c0 3-2 5-4 6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    heart: '<path d="M12 20s-7-4.5-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.5-9 9-9 9z"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>',
    fire: '<path d="M12 3s5 4 5 9a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3 1-5.5 1-7.5z"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
    door: '<path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17M3 21h18M15 12h.01"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-5-6.7"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
    news: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h10M7 12h10M7 16h6"/>',
    megaphone: '<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1zM15 8a5 5 0 0 1 0 8M18 5a9 9 0 0 1 0 14"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    footer: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 15h18"/>',
    media: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
    logout: '<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l5-5-5-5M15 12H3"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
    up: '<path d="M6 15l6-6 6 6"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    chevron: '<path d="M9 6l6 6-6 6"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    rocket: '<path d="M5 15c-1 1-2 4-2 6 2 0 5-1 6-2M9 15l-3-3c2-6 7-9 13-9 0 6-3 11-9 13z"/><circle cx="14.5" cy="9.5" r="1.5"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  };
  function icon(name) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('fill', 'none');
    s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '1.8');
    s.setAttribute('stroke-linecap', 'round');
    s.setAttribute('stroke-linejoin', 'round');
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICONS[name] || ICONS.info; // static, trusted markup
    return s;
  }

  const clone = (o) => JSON.parse(JSON.stringify(o));
  const initials = (s) => String(s || '?').split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  /** Image path as stored in content -> URL: bundled/local paths are site-relative, uploads may be absolute (Vercel Blob). */
  const imgUrl = (p) => { const v = String(p || '').replace(/"/g, ''); return /^https:\/\//i.test(v) ? v : '/' + v.replace(/^\//, ''); };
  const fmtSize = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
  function ago(iso) {
    if (!iso) return '—';
    const s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
    if (s < 604800) return `${Math.floor(s / 86400)} d ago`;
    return new Date(iso).toLocaleDateString();
  }
  const fullDate = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—');

  /* =========================================================
     API
     ========================================================= */
  async function api(path, { method = 'GET', body, form } = {}) {
    const opts = { method, credentials: 'same-origin', headers: { 'X-Requested-With': 'ciha-admin' } };
    if (form) opts.body = form;
    else if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    const res = await fetch('/api' + path, opts);
    let data = null;
    try { data = await res.json(); } catch { /* empty */ }
    if (res.status === 401 && path !== '/login') { state.user = null; state.dirty = false; renderAuth(); throw new Error('Your session has expired. Please sign in again.'); }
    if (!res.ok) throw new Error((data && data.error) || `Request failed (${res.status})`);
    return data;
  }

  /* =========================================================
     Toasts & modals
     ========================================================= */
  function toast(msg, type = 'ok') {
    const t = el('div', { class: `toast${type === 'error' ? ' toast--error' : ''}`, text: msg });
    $('#toasts').append(t);
    setTimeout(() => { t.classList.add('is-leaving'); setTimeout(() => t.remove(), 300); }, type === 'error' ? 6000 : 3200);
  }

  function modal({ title, body, actions = [], wide = false, onClose }) {
    const close = () => { wrap.remove(); document.removeEventListener('keydown', esc); onClose && onClose(); };
    const esc = (e) => { if (e.key === 'Escape') close(); };
    const foot = actions.length ? el('div', { class: 'modal__foot' }, actions.map((a) => el('button', { class: `btn ${a.class || ''}`, type: 'button', onclick: () => a.onClick(close) }, a.label))) : null;
    const wrap = el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', onclick: (e) => { if (e.target === wrap) close(); } },
      el('div', { class: `modal__card${wide ? ' modal__card--wide' : ''}` },
        el('div', { class: 'modal__head' }, el('h3', { text: title }), el('button', { class: 'btn btn--ghost btn--icon', 'aria-label': 'Close', onclick: close }, icon('x'))),
        el('div', { class: 'modal__body' }, body),
        foot));
    document.body.append(wrap);
    document.addEventListener('keydown', esc);
    setTimeout(() => (wrap.querySelector('input, select, textarea, .modal__foot .btn--primary') || wrap.querySelector('button'))?.focus(), 30);
    return close;
  }

  function confirmBox(title, message, { okLabel = 'Confirm', danger = false } = {}) {
    return new Promise((resolve) => {
      let done = false;
      modal({
        title, body: el('p', { text: message }),
        actions: [
          { label: 'Cancel', onClick: (c) => { done = true; resolve(false); c(); } },
          { label: okLabel, class: danger ? 'btn--danger' : 'btn--primary', onClick: (c) => { done = true; resolve(true); c(); } },
        ],
        onClose: () => { if (!done) resolve(false); },
      });
    });
  }

  /* =========================================================
     State
     ========================================================= */
  const state = {
    user: null, configured: true, configError: null, schema: null, sections: [],
    content: null, draftMeta: {}, published: {}, hasUnpublished: false,
    dirty: false, saving: false, media: null, mediaMode: 'disk',
  };
  const openItems = new WeakSet();

  function sectionByKey(key) { return state.sections.find((s) => s.key === key); }

  async function loadContent() {
    const data = await api('/content');
    state.content = data.draft.content || {};
    state.draftMeta = { updatedAt: data.draft.updatedAt, updatedBy: data.draft.updatedBy };
    state.published = data.published;
    state.hasUnpublished = data.hasUnpublished;
    state.dirty = false;
  }

  function markDirty() {
    if (!state.dirty) { state.dirty = true; updateChrome(); }
  }

  async function saveDraft({ quiet = false } = {}) {
    if (state.saving) return;
    state.saving = true;
    updateChrome();
    try {
      const sec = currentRoute().name === 'edit' ? currentRoute().arg : '';
      const data = await api('/content', { method: 'PUT', body: { content: state.content, section: sec } });
      state.draftMeta = { updatedAt: data.draft.updatedAt, updatedBy: data.draft.updatedBy };
      state.hasUnpublished = data.hasUnpublished;
      state.dirty = false;
      if (!quiet) toast('Draft saved');
    } catch (e) { toast(e.message, 'error'); throw e; }
    finally { state.saving = false; updateChrome(); }
  }

  async function publish() {
    if (state.dirty) await saveDraft({ quiet: true });
    if (!state.hasUnpublished) { toast('Everything is already live'); return; }
    const note = el('input', { class: 'input', placeholder: 'e.g. Updated bootcamp price', maxlength: 140 });
    modal({
      title: 'Publish changes to the live website?',
      body: el('div', { class: 'fields' },
        el('p', { class: 'muted', text: 'Visitors will see your draft immediately. The current live version is kept in Version history, so you can restore it at any time.' }),
        el('div', { class: 'field' }, el('label', { text: 'What changed? (optional)' }), note)),
      actions: [
        { label: 'Cancel', onClick: (c) => c() },
        { label: 'Preview first', onClick: (c) => { c(); previewDraft(); } },
        {
          label: 'Publish now', class: 'btn--primary', onClick: async (c) => {
            try {
              const data = await api('/publish', { method: 'POST', body: { note: note.value } });
              state.published = data.published; state.hasUnpublished = false;
              c(); toast('Published. The live site is updated.'); updateChrome(); route();
            } catch (e) { toast(e.message, 'error'); }
          },
        },
      ],
    });
  }

  async function previewDraft() {
    const w = window.open('about:blank', '_blank');
    try { if (state.dirty) await saveDraft({ quiet: true }); } catch { /* shown */ }
    if (w) w.location = '/?preview=1';
  }

  async function discardDraft() {
    if (!(await confirmBox('Discard all unpublished changes?', 'The draft will be reset to exactly what is live on the website now. This cannot be undone.', { okLabel: 'Discard changes', danger: true }))) return;
    try {
      const data = await api('/discard', { method: 'POST' });
      state.content = data.draft.content; state.hasUnpublished = false; state.dirty = false;
      toast('Draft reset to the live version'); updateChrome(); route();
    } catch (e) { toast(e.message, 'error'); }
  }

  /* =========================================================
     Auth screens
     ========================================================= */
  function authLayout(card) {
    app.className = '';
    app.replaceChildren(el('div', { class: 'auth' },
      el('div', { class: 'auth__art' },
        el('img', { src: '/assets/img/logo-full-white.png', alt: 'Chef Identity Hospitality Academy' }),
        (() => { const h = el('h2'); h.append('Manage your website, ', el('em', { text: 'beyond seasoning.' })); return h; })(),
        el('p', { text: 'Edit every section, update images, preview drafts privately and publish when you are ready.' })),
      el('div', { class: 'auth__panel' }, card)));
  }

  function field(label, input, help) {
    return el('div', { class: 'field' }, el('label', { text: label }), input, help && el('div', { class: 'field__help', text: help }));
  }

  function renderAuth() {
    const pw = el('input', { class: 'input', type: 'password', autocomplete: 'current-password', required: true, 'aria-label': 'Password' });
    const err = el('div');
    const btn = el('button', { class: 'btn btn--primary btn--block', type: 'submit' }, 'Sign in');
    const form = el('form', {
      class: 'auth__card', onsubmit: async (e) => {
        e.preventDefault(); err.replaceChildren(); btn.disabled = true;
        try {
          const data = await api('/login', { method: 'POST', body: { password: pw.value } });
          state.user = data.user; await boot();
        } catch (ex) { err.replaceChildren(el('div', { class: 'form-error', text: ex.message })); btn.disabled = false; pw.select(); }
      },
    },
      el('h1', { text: 'Welcome back' }),
      el('p', { text: 'Enter the back-office password.' }),
      err,
      state.configured ? null : (() => {
        const n = el('div', { class: 'form-error' });
        n.append('Sign-in is switched off: ', state.configError || 'no password is set on the server.', ' Set ', el('code', { text: 'ADMIN_PASSWORD' }), ' on the server and restart it.');
        return n;
      })(),
      field('Password', pw), btn);
    authLayout(form);
    if (!state.configured) { pw.disabled = true; btn.disabled = true; }
    setTimeout(() => pw.focus(), 50);
  }

  /* =========================================================
     Shell (sidebar + top bar)
     ========================================================= */
  let shellRefs = null;

  function buildShell() {
    const nav = el('nav', { class: 'side__nav', 'aria-label': 'Back office' });
    const navLink = (hash, label, ic, extra) => el('a', { class: 'side__link', href: hash, dataset: { hash } }, icon(ic), el('span', { text: label }), extra);

    nav.append(navLink('#/dashboard', 'Dashboard', 'home'));
    for (const g of state.schema.groups) {
      nav.append(el('div', { class: 'side__label', text: g.label }));
      for (const s of g.sections) {
        const a = navLink(`#/edit/${s.key}`, s.label, s.icon);
        a.dataset.section = s.key;
        nav.append(a);
      }
    }
    nav.append(el('div', { class: 'side__label', text: 'Library' }), navLink('#/media', 'Media library', 'media'), navLink('#/history', 'Version history', 'history'));

    const status = el('span', { class: 'pill' });
    const saveBtn = el('button', { class: 'btn btn--primary', onclick: () => saveDraft() }, 'Save draft');
    const savebar = el('div', { class: 'savebar', role: 'region', 'aria-label': 'Unsaved changes' },
      (() => { const s = el('span', { text: 'You have unsaved changes' }); s.append(el('kbd', { text: 'Ctrl + S' })); return s; })(),
      el('div', { class: 'top__actions' },
        el('button', { class: 'btn', onclick: async () => { if (await confirmBox('Undo unsaved edits?', 'Changes made since your last save will be lost.', { okLabel: 'Undo edits', danger: true })) { await loadContent(); updateChrome(); route(); } } }, 'Undo edits'),
        saveBtn));

    const title = el('h1');
    const crumb = el('small');
    const shell = el('div', { class: 'shell' },
      el('aside', { class: 'side' },
        el('div', { class: 'side__brand' }, el('img', { src: '/assets/img/logo-mark.png', alt: '' }), el('div', {}, el('strong', { text: 'CIHA' }), el('small', { text: 'Back office' }))),
        nav,
        el('div', { class: 'side__foot' },
          el('div', { class: 'avatar', text: initials(state.user.name) }),
          el('div', { class: 'side__user' }, el('strong', { text: state.user.name }), el('small', { text: state.user.role })),
          el('button', { class: 'btn btn--ghost btn--icon', title: 'Sign out', 'aria-label': 'Sign out', onclick: logout }, icon('logout')))),
      el('div', { class: 'main' },
        el('header', { class: 'top' },
          el('button', { class: 'btn btn--icon menu-btn', 'aria-label': 'Menu', onclick: () => shell.classList.toggle('nav-open') }, icon('menu')),
          el('div', { class: 'top__title' }, crumb, title),
          el('div', { class: 'top__actions' },
            status,
            el('a', { class: 'btn hide-sm', href: '/', target: '_blank', rel: 'noopener', title: 'Open the live website' }, icon('external'), 'Live site'),
            el('button', { class: 'btn', onclick: previewDraft, title: 'Preview the draft privately' }, icon('eye'), el('span', { class: 'hide-sm', text: 'Preview' })),
            el('button', { class: 'btn btn--primary', onclick: publish }, icon('rocket'), 'Publish'))),
        el('main', { class: 'content', id: 'view' })),
      savebar);

    nav.addEventListener('click', () => shell.classList.remove('nav-open'));
    app.className = '';
    app.replaceChildren(shell);
    shellRefs = { shell, nav, status, savebar, saveBtn, title, crumb, view: $('#view') };
  }

  function updateChrome() {
    if (!shellRefs) return;
    const { status, savebar, saveBtn, nav } = shellRefs;
    if (state.dirty) { status.className = 'pill pill--warn'; status.textContent = 'Unsaved edits'; }
    else if (state.hasUnpublished) { status.className = 'pill pill--warn'; status.textContent = 'Draft not published'; }
    else { status.className = 'pill pill--ok'; status.textContent = 'Live site up to date'; }
    savebar.classList.toggle('is-visible', state.dirty);
    saveBtn.disabled = state.saving;
    saveBtn.textContent = state.saving ? 'Saving…' : 'Save draft';
    // Mark hidden sections in the sidebar
    nav.querySelectorAll('[data-section]').forEach((a) => {
      const sec = state.content?.[a.dataset.section];
      a.classList.toggle('is-hidden-sec', !!sec && !Array.isArray(sec) && sec.visible === false);
      a.title = a.classList.contains('is-hidden-sec') ? 'Hidden on the website' : '';
    });
  }

  function setTitle(title, crumb = '') {
    shellRefs.title.textContent = title;
    shellRefs.crumb.textContent = crumb;
    document.title = `${title} · CIHA Back Office`;
  }

  async function logout() {
    if (state.dirty && !(await confirmBox('Sign out with unsaved edits?', 'Your unsaved edits will be lost.', { okLabel: 'Sign out', danger: true }))) return;
    try { await api('/logout', { method: 'POST' }); } catch { /* ignore */ }
    state.user = null; state.dirty = false; shellRefs = null;
    renderAuth();
  }

  /* =========================================================
     Router
     ========================================================= */
  function currentRoute() {
    const [, name = 'dashboard', arg = ''] = (location.hash || '#/dashboard').split('/');
    return { name, arg: decodeURIComponent(arg) };
  }

  let lastHash = location.hash;
  window.addEventListener('hashchange', async () => {
    if (!state.user || !shellRefs) return;
    if (state.dirty) {
      // Keep edits: save the draft automatically before leaving the page
      try { await saveDraft({ quiet: true }); toast('Draft saved'); }
      catch { history.replaceState(null, '', lastHash); return; }
    }
    lastHash = location.hash;
    route();
  });

  function route() {
    const { name, arg } = currentRoute();
    shellRefs.nav.querySelectorAll('.side__link').forEach((a) => a.classList.toggle('is-active', a.dataset.hash === `#/${name}${arg ? '/' + arg : ''}`));
    const view = shellRefs.view;
    view.replaceChildren();
    window.scrollTo(0, 0);
    const views = { dashboard: viewDashboard, edit: viewEditor, media: viewMedia, history: viewHistory, };
    (views[name] || viewDashboard)(view, arg);
    updateChrome();
  }

  /* =========================================================
     Dashboard
     ========================================================= */
  async function viewDashboard(view) {
    setTitle('Dashboard', 'Overview');
    const first = (state.user.name || '').split(' ')[0];
    const hour = new Date().getHours();
    const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

    view.append(el('div', { class: 'card welcome' },
      el('div', {}, el('h2', { text: `${greet}, ${first}` }), el('p', { text: state.hasUnpublished ? 'You have draft changes that are not live yet. Preview them, then publish.' : 'Your live website is up to date. Pick a section below to start editing.' })),
      el('div', { class: 'top__actions' },
        el('button', { class: 'btn', onclick: previewDraft }, icon('eye'), 'Preview draft'),
        el('button', { class: 'btn btn--primary', onclick: publish }, icon('rocket'), 'Publish'))));

    const kpis = el('div', { class: 'grid grid--4 mb2' });
    const kpi = (label, value, sub, extra) => el('div', { class: 'card kpi' }, el('small', { text: label }), el('strong', { text: value }), el('span', { text: sub }), extra);
    kpis.append(
      kpi('Live site', ago(state.published.updatedAt), `Published by ${state.published.updatedBy || '—'}`),
      kpi('Draft', state.hasUnpublished ? 'Unpublished' : 'In sync', state.hasUnpublished ? `Last saved ${ago(state.draftMeta.updatedAt)}` : 'Draft matches the live site',
        state.hasUnpublished ? el('div', { style: 'margin-top:.6rem' }, el('button', { class: 'btn btn--sm btn--danger', onclick: discardDraft }, icon('undo'), 'Discard draft')) : null),
    );
    const mediaK = kpi('Media library', '…', 'images');
    const hiddenCount = state.sections.filter((s) => state.content?.[s.key]?.visible === false).length;
    const teamK = kpi('Sections', String(state.sections.length), hiddenCount ? `${hiddenCount} hidden on the website` : 'All sections visible');
    kpis.append(mediaK, teamK);
    view.append(kpis);

    const sc = el('div', { class: 'shortcuts' });
    for (const s of state.sections) {
      const hidden = state.content?.[s.key] && state.content[s.key].visible === false;
      sc.append(el('a', { class: 'shortcut', href: `#/edit/${s.key}`, style: 'text-decoration:none;color:inherit' }, icon(s.icon), el('span', { text: s.label }), hidden ? el('span', { class: 'pill pill--off', style: 'margin-left:auto' }, 'Hidden') : null));
    }
    const activityList = el('ul', { class: 'activity' }, el('li', { class: 'muted' }, 'Loading…'));
    view.append(el('div', { class: 'grid grid--2' },
      el('div', { class: 'card' }, el('div', { class: 'card__head' }, el('div', {}, el('h3', { text: 'Edit your website' }), el('p', { text: 'Every section of the homepage, plus site-wide settings.' }))), el('div', { class: 'card__body' }, sc)),
      el('div', { class: 'card' }, el('div', { class: 'card__head' }, el('h3', { text: 'Recent activity' })), el('div', { class: 'card__body', style: 'padding-top:.3rem;padding-bottom:.3rem' }, activityList))));

    api('/media').then((m) => { state.media = m; mediaK.querySelector('strong').textContent = String(m.length); mediaK.querySelector('span').textContent = `${m.filter((x) => x.removable).length} uploaded · ${m.filter((x) => !x.removable).length} built-in`; }).catch(() => {});
    api('/activity').then((items) => {
      activityList.replaceChildren();
      if (!items.length) activityList.append(el('li', { class: 'muted' }, 'No activity yet.'));
      items.slice(0, 12).forEach((a) => activityList.append(el('li', {}, el('span', { class: 'dot' }), el('div', {}, el('b', { text: a.user }), ` ${describe(a)}`, el('small', { text: `${ago(a.at)} · ${fullDate(a.at)}` })))));
    }).catch(() => {});
  }

  function describe(a) {
    const sec = a.detail && sectionByKey(a.detail);
    const map = {
      login: 'signed in', logout: 'signed out', setup: 'set up the back office',
      'save-draft': sec ? `edited “${sec.label}”` : 'saved the draft',
      publish: a.detail ? `published: “${a.detail}”` : 'published the website',
      'discard-draft': 'discarded the draft', 'restore-version': 'restored an older version to the draft',
      upload: `uploaded ${a.detail}`, 'delete-media': `deleted ${a.detail}`,
      'create-user': `added user ${a.detail}`, 'delete-user': `removed user ${a.detail}`, 'update-user': `updated user ${a.detail}`,
      'reset-password': 'reset a user password', 'change-password': 'changed their password',
    };
    return map[a.action] || a.action;
  }

  /* =========================================================
     Section editor (schema-driven forms)
     ========================================================= */
  function viewEditor(view, key) {
    const sec = sectionByKey(key);
    if (!sec) { location.hash = '#/dashboard'; return; }
    setTitle(sec.label, 'Edit section');

    view.append(el('div', { class: 'page-intro' }, el('h2', { text: sec.label }), sec.description && el('p', { text: sec.description })));

    const body = el('div', { class: 'fields' });
    if (sec.root === 'list') {
      if (!Array.isArray(state.content[sec.field.key])) state.content[sec.field.key] = [];
      body.append(renderField(sec.field, state.content, sec.field.key));
    } else {
      if (!state.content[key] || typeof state.content[key] !== 'object') state.content[key] = {};
      const obj = state.content[key];
      for (const f of sec.fields) body.append(renderField(f, obj, f.key));
    }
    view.append(el('div', { class: 'card editor-card' }, el('div', { class: 'card__body' }, body)));

    // Section-to-section navigation
    const idx = state.sections.indexOf(sec);
    const prev = state.sections[idx - 1], next = state.sections[idx + 1];
    view.append(el('div', { style: 'display:flex;justify-content:space-between;margin-top:1rem;gap:1rem' },
      prev ? el('a', { class: 'btn', href: `#/edit/${prev.key}` }, '← ', prev.label) : el('span'),
      next ? el('a', { class: 'btn', href: `#/edit/${next.key}` }, next.label, ' →') : el('span')));
  }

  function defaultFor(f) {
    switch (f.type) {
      case 'toggle': return f.key === 'visible' || f.key === 'whatsapp';
      case 'number': return 0;
      case 'strings': return [];
      case 'list': return [];
      case 'group': return Object.fromEntries(f.fields.map((x) => [x.key, defaultFor(x)]));
      case 'select': return f.options?.[0] ?? '';
      default: return '';
    }
  }
  const newItem = (fields) => Object.fromEntries(fields.map((f) => [f.key, defaultFor(f)]));

  function wrapField(f, control, { counter } = {}) {
    const label = el('label', { class: 'field__label' }, el('span', { text: f.label }), counter);
    return el('div', { class: 'field' }, label, control, f.help && el('div', { class: 'field__help', text: f.help }));
  }

  function renderField(f, obj, key, onTitle) {
    const set = (v) => { obj[key] = v; markDirty(); if (onTitle) onTitle(); };
    const val = obj[key];

    switch (f.type) {
      case 'text': case 'link': case 'textarea': {
        const isArea = f.type === 'textarea';
        const input = el(isArea ? 'textarea' : 'input', {
          class: isArea ? 'textarea' : 'input', value: val ?? '', rows: f.rows || 3,
          placeholder: f.placeholder || (f.type === 'link' ? 'https://… or #section' : ''),
          spellcheck: f.type === 'link' ? 'false' : 'true',
        });
        if (isArea) input.value = val ?? '';
        let counter = null;
        if (f.max) {
          counter = el('span', { class: 'field__count' });
          const upd = () => { const n = input.value.length; counter.textContent = `${n}/${f.max}`; counter.classList.toggle('is-over', n > f.max); };
          input.addEventListener('input', upd); upd();
        }
        input.addEventListener('input', () => set(input.value));
        return wrapField(f, input, { counter });
      }
      case 'number': {
        const input = el('input', { class: 'input', type: 'number', value: val ?? 0, style: 'max-width:180px' });
        input.addEventListener('input', () => set(input.value === '' ? 0 : Number(input.value)));
        return wrapField(f, input);
      }
      case 'toggle': {
        const checked = val !== false && (val === true || f.key === 'visible');
        const input = el('input', { type: 'checkbox', checked });
        const t = el('label', { class: 'toggle' }, input, el('span', { class: 'toggle__ui' }), el('span', { text: f.label }));
        if (f.key === 'visible') {
          const banner = el('div', { class: `vis-banner${checked ? '' : ' is-off'}` }, t, el('span', { class: `pill ${checked ? 'pill--ok' : 'pill--off'}`, text: checked ? 'Visible' : 'Hidden' }));
          input.addEventListener('change', () => {
            set(input.checked);
            banner.classList.toggle('is-off', !input.checked);
            const p = banner.querySelector('.pill'); p.className = `pill ${input.checked ? 'pill--ok' : 'pill--off'}`; p.textContent = input.checked ? 'Visible' : 'Hidden';
            updateChrome();
          });
          return banner;
        }
        input.addEventListener('change', () => set(input.checked));
        return el('div', { class: 'field' }, t, f.help && el('div', { class: 'field__help', text: f.help }));
      }
      case 'select': {
        let control;
        if (f.allowCustom) {
          const id = 'dl-' + Math.random().toString(36).slice(2);
          control = el('div', {}, el('input', { class: 'input', value: val ?? '', list: id, oninput: (e) => set(e.target.value) }), el('datalist', { id }, (f.options || []).map((o) => el('option', { value: o }))));
        } else {
          control = el('select', { class: 'select', onchange: (e) => set(e.target.value) }, (f.options || []).map((o) => el('option', { value: o, text: o, selected: o === val })));
        }
        return wrapField(f, control);
      }
      case 'image':
        return wrapField(f, imageControl(val, (v) => set(v)));
      case 'strings':
        return wrapField(f, stringsControl(f, obj, key));
      case 'list':
        return wrapField(f, listControl(f, obj, key));
      case 'group': {
        if (!val || typeof val !== 'object') obj[key] = {};
        return wrapField(f, el('div', { class: 'fields' }, f.fields.map((sf) => renderField(sf, obj[key], sf.key))));
      }
      default:
        return el('div', { class: 'muted', text: `Unsupported field: ${f.type}` });
    }
  }

  function imageControl(value, onChange) {
    const thumb = el('div', { class: 'imgfield__thumb' });
    const code = el('code');
    const paint = (v) => {
      const isLogo = /logo/i.test(v || '');
      thumb.classList.toggle('is-contain', isLogo);
      thumb.style.backgroundImage = v ? `url("${imgUrl(v)}")` : '';
      thumb.textContent = v ? '' : 'No image';
      code.textContent = v || 'No image selected';
    };
    paint(value);
    let current = value;
    return el('div', { class: 'imgfield' }, thumb,
      el('div', { class: 'imgfield__meta' }, code,
        el('div', { class: 'btns' },
          el('button', { class: 'btn btn--sm', type: 'button', onclick: async () => { const p = await pickImage(current); if (p) { current = p; paint(p); onChange(p); } } }, icon('image'), current ? 'Change' : 'Choose image'),
          el('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => { current = ''; paint(''); onChange(''); } }, 'Remove'))));
  }

  function moveBtn(dir, onClick, disabled) {
    return el('button', { class: 'btn btn--ghost btn--icon', type: 'button', title: dir === 'up' ? 'Move up' : 'Move down', 'aria-label': dir === 'up' ? 'Move up' : 'Move down', disabled, onclick: (e) => { e.stopPropagation(); onClick(); } }, icon(dir));
  }

  function stringsControl(f, obj, key) {
    if (!Array.isArray(obj[key])) obj[key] = [];
    const arr = obj[key];
    const box = el('div', { class: 'strings' });
    const draw = () => {
      box.replaceChildren();
      arr.forEach((v, i) => {
        const swap = (j) => { [arr[i], arr[j]] = [arr[j], arr[i]]; markDirty(); draw(); };
        let control;
        if (f.itemType === 'image') control = imageControl(v, (nv) => { arr[i] = nv; markDirty(); });
        else control = el('input', { class: 'input', value: v ?? '', oninput: (e) => { arr[i] = e.target.value; markDirty(); } });
        box.append(el('div', { class: 'string-row' }, control,
          moveBtn('up', () => swap(i - 1), i === 0),
          moveBtn('down', () => swap(i + 1), i === arr.length - 1),
          el('button', { class: 'btn btn--ghost btn--icon', type: 'button', title: 'Remove', 'aria-label': 'Remove', onclick: () => { arr.splice(i, 1); markDirty(); draw(); } }, icon('trash'))));
      });
      box.append(el('button', {
        class: 'btn btn--sm add-btn', type: 'button', onclick: async () => {
          if (f.itemType === 'image') { const p = await pickImage(''); if (!p) return; arr.push(p); }
          else arr.push('');
          markDirty(); draw();
          if (f.itemType !== 'image') box.querySelectorAll('.string-row .input')[arr.length - 1]?.focus();
        },
      }, icon('plus'), f.itemType === 'image' ? 'Add image' : 'Add item'));
    };
    draw();
    return box;
  }

  function listControl(f, obj, key) {
    if (!Array.isArray(obj[key])) obj[key] = [];
    const arr = obj[key];
    const box = el('div', { class: 'list' });
    const titleOf = (item) => {
      const t = item && f.titleKey ? item[f.titleKey] : '';
      return String(t ?? '').replace(/\*/g, '').trim();
    };
    const draw = () => {
      box.replaceChildren();
      arr.forEach((item, i) => {
        if (typeof item !== 'object' || item === null) arr[i] = item = newItem(f.fields);
        const titleEl = el('span', { class: 'item__title' });
        const paintTitle = () => { const t = titleOf(item); titleEl.textContent = t || `Untitled ${f.itemLabel?.toLowerCase() || 'item'}`; titleEl.classList.toggle('is-empty', !t); };
        paintTitle();
        const swap = (j) => { [arr[i], arr[j]] = [arr[j], arr[i]]; markDirty(); draw(); };
        const body = el('div', { class: 'item__body' });
        const wrap = el('div', { class: `item${openItems.has(item) ? ' is-open' : ''}` });
        const fillBody = () => { if (!body.childElementCount) f.fields.forEach((sf) => body.append(renderField(sf, item, sf.key, sf.key === f.titleKey ? paintTitle : null))); };
        if (openItems.has(item)) fillBody();
        const head = el('div', {
          class: 'item__head', role: 'button', tabindex: '0', 'aria-expanded': String(openItems.has(item)),
          onclick: () => { const open = !wrap.classList.contains('is-open'); wrap.classList.toggle('is-open', open); head.setAttribute('aria-expanded', String(open)); if (open) { openItems.add(item); fillBody(); } else openItems.delete(item); },
          onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); head.click(); } },
        },
          el('span', { class: 'item__num', text: String(i + 1) }),
          titleEl,
          el('span', { class: 'item__tools' },
            moveBtn('up', () => swap(i - 1), i === 0),
            moveBtn('down', () => swap(i + 1), i === arr.length - 1),
            el('button', { class: 'btn btn--ghost btn--icon', type: 'button', title: 'Duplicate', 'aria-label': 'Duplicate', onclick: (e) => { e.stopPropagation(); const copy = clone(item); arr.splice(i + 1, 0, copy); openItems.add(copy); markDirty(); draw(); } }, icon('copy')),
            el('button', {
              class: 'btn btn--ghost btn--icon', type: 'button', title: 'Delete', 'aria-label': 'Delete',
              onclick: async (e) => { e.stopPropagation(); if (await confirmBox(`Delete this ${f.itemLabel?.toLowerCase() || 'item'}?`, `“${titleOf(item) || 'Untitled'}” will be removed from the draft.`, { okLabel: 'Delete', danger: true })) { arr.splice(i, 1); markDirty(); draw(); } },
            }, icon('trash'))),
          el('span', { class: 'item__chev' }, icon('chevron')));
        wrap.append(head, body);
        box.append(wrap);
      });
      box.append(el('button', {
        class: 'btn btn--sm add-btn', type: 'button',
        onclick: () => { const it = newItem(f.fields); arr.push(it); openItems.add(it); markDirty(); draw(); box.querySelectorAll(':scope > .item')[arr.length - 1]?.scrollIntoView({ behavior: 'smooth', block: 'center' }); },
      }, icon('plus'), `Add ${f.itemLabel?.toLowerCase() || 'item'}`));
    };
    draw();
    return box;
  }

  /* =========================================================
     Media library
     ========================================================= */
  const UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  const UPLOAD_MAX = 8 * 1024 * 1024;
  let blobClient = null;
  function loadBlobClient() {
    if (window.CIHABlob) return Promise.resolve(window.CIHABlob);
    if (!blobClient) {
      blobClient = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = '/admin/vendor/blob-client.js';
        s.onload = () => (window.CIHABlob ? resolve(window.CIHABlob) : reject(new Error('The upload component failed to load.')));
        s.onerror = () => { blobClient = null; reject(new Error('The upload component failed to load.')); };
        document.head.append(s);
      });
    }
    return blobClient;
  }

  /* Cloud hosting: each image goes straight from the browser to Vercel Blob with a
     one-file token from the server (which fixes its name, type and 8 MB limit),
     then the server checks the stored file and adds it to the library. */
  async function uploadToBlob(files) {
    if (files.length > 10) throw new Error('Upload at most 10 images at a time.');
    for (const f of files) {
      if (!UPLOAD_TYPES.includes(f.type)) throw new Error('Only JPG, PNG, WEBP or GIF images are allowed.');
      if (f.size > UPLOAD_MAX) throw new Error('Each image must be 8 MB or smaller.');
    }
    const { put } = await loadBlobClient();
    const done = [];
    try {
      for (const f of files) {
        const t = await api('/media/upload-token', { method: 'POST', body: { filename: f.name, contentType: f.type, size: f.size } });
        await put(t.pathname, f, { access: 'public', token: t.token, contentType: f.type });
        done.push(await api('/media/complete', { method: 'POST', body: { pathname: t.pathname } }));
      }
    } catch (e) {
      state.media = null;
      if (done.length) e.message = `${done.length} of ${files.length} uploaded. ${e.message}`;
      throw e;
    }
    return done;
  }

  async function uploadFiles(fileList) {
    const files = [...fileList];
    if (!files.length) return [];
    let res;
    if (state.mediaMode === 'blob') res = await uploadToBlob(files);
    else {
      const form = new FormData();
      files.forEach((f) => form.append('files', f));
      res = await api('/media', { method: 'POST', form });
    }
    toast(`${res.length} image${res.length === 1 ? '' : 's'} uploaded`);
    state.media = null;
    return res;
  }

  function dropzone(onFiles) {
    const input = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/gif', multiple: true, class: 'sr', onchange: () => { onFiles(input.files); input.value = ''; } });
    const dz = el('div', { class: 'dropzone', tabindex: '0', role: 'button', onclick: () => input.click(), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } } },
      el('strong', {}, 'Drop images here or click to upload'),
      el('span', { text: 'JPG, PNG, WEBP or GIF · up to 8 MB each · large photos are best around 1600px wide' }), input);
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('is-over'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('is-over'));
    dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('is-over'); onFiles(e.dataTransfer.files); });
    return dz;
  }

  function mediaTile(m, { pick, selected, onDelete } = {}) {
    const img = el('div', { class: `media__img${/logo/i.test(m.name) ? ' is-logo' : ''}`, style: `background-image:url("${imgUrl(m.path)}")` }, el('span', { class: `pill pill--plain ${m.removable ? 'pill--info' : 'pill--off'}`, text: m.removable ? 'Uploaded' : 'Built-in' }));
    const tile = el('div', { class: `media${pick ? ' is-pickable' : ''}${selected ? ' is-selected' : ''}`, title: m.path }, img,
      el('div', { class: 'media__meta' }, el('b', { text: m.name }), el('span', { text: fmtSize(m.size) })));
    if (pick) { tile.tabIndex = 0; tile.addEventListener('click', () => pick(m.path)); tile.addEventListener('keydown', (e) => { if (e.key === 'Enter') pick(m.path); }); }
    else {
      tile.append(el('div', { class: 'media__tools' },
        el('button', { class: 'btn btn--sm', onclick: () => { navigator.clipboard?.writeText(m.path); toast('Path copied'); } }, icon('copy'), 'Copy path'),
        el('a', { class: 'btn btn--sm btn--icon', href: imgUrl(m.path), target: '_blank', rel: 'noopener', title: 'Open', 'aria-label': 'Open image' }, icon('external')),
        m.removable ? el('button', { class: 'btn btn--sm btn--icon btn--danger', title: 'Delete', 'aria-label': 'Delete image', onclick: () => onDelete(m) }, icon('trash')) : null));
    }
    return tile;
  }

  function filterTabs(onChange) {
    const tabs = el('div', { class: 'tabs', role: 'tablist' });
    ['All', 'Uploaded', 'Built-in'].forEach((label, i) => tabs.append(el('button', { class: i === 0 ? 'is-active' : '', type: 'button', onclick: (e) => { tabs.querySelectorAll('button').forEach((b) => b.classList.remove('is-active')); e.currentTarget.classList.add('is-active'); onChange(label); } }, label)));
    return tabs;
  }
  const applyFilter = (items, f) => (f === 'Uploaded' ? items.filter((m) => m.removable) : f === 'Built-in' ? items.filter((m) => !m.removable) : items);

  async function viewMedia(view) {
    setTitle('Media library', 'Library');
    view.append(el('div', { class: 'page-intro' }, el('h2', { text: 'Media library' }), el('p', { text: 'Upload photos once and reuse them anywhere on the site. Built-in images ship with the website and cannot be deleted.' })));
    const grid = el('div', { class: 'media-grid' });
    let filter = 'All';
    const load = async () => {
      grid.replaceChildren(el('div', { class: 'empty', text: 'Loading…' }));
      state.media = await api('/media');
      draw();
    };
    const draw = () => {
      grid.replaceChildren();
      const items = applyFilter(state.media || [], filter);
      if (!items.length) grid.append(el('div', { class: 'empty', text: 'No images here yet.' }));
      items.forEach((m) => grid.append(mediaTile(m, {
        onDelete: async (mm) => {
          if (!(await confirmBox('Delete this image?', `${mm.name} will be permanently deleted. Images used on the site cannot be deleted.`, { okLabel: 'Delete image', danger: true }))) return;
          try { await api(`/media/${encodeURIComponent(mm.name)}`, { method: 'DELETE' }); toast('Image deleted'); load(); } catch (e) { toast(e.message, 'error'); }
        },
      })));
    };
    view.append(
      el('div', { class: 'card mb2' }, el('div', { class: 'card__body' }, dropzone(async (files) => { try { await uploadFiles(files); load(); } catch (e) { toast(e.message, 'error'); } }))),
      el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem' }, filterTabs((f) => { filter = f; draw(); }), el('span', { class: 'muted', id: 'media-count' })),
      grid);
    load().catch((e) => toast(e.message, 'error'));
  }

  function pickImage(current) {
    return new Promise((resolve) => {
      let chosen = null;
      const grid = el('div', { class: 'media-grid', style: 'grid-template-columns:repeat(auto-fill,minmax(150px,1fr))' });
      let filter = 'All';
      const draw = () => {
        grid.replaceChildren();
        applyFilter(state.media || [], filter).forEach((m) => grid.append(mediaTile(m, { selected: m.path === current, pick: (p) => { chosen = p; close(); } })));
      };
      const load = async () => { if (!state.media) state.media = await api('/media'); draw(); };
      const close = modal({
        title: 'Choose an image', wide: true,
        body: el('div', { class: 'fields' },
          dropzone(async (files) => {
            try { const up = await uploadFiles(files); state.media = await api('/media'); if (up.length === 1) { chosen = up[0].path; close(); } else draw(); } catch (e) { toast(e.message, 'error'); }
          }),
          filterTabs((f) => { filter = f; draw(); }),
          grid),
        onClose: () => resolve(chosen),
      });
      load().catch((e) => toast(e.message, 'error'));
    });
  }

  /* =========================================================
     Version history
     ========================================================= */
  async function viewHistory(view) {
    setTitle('Version history', 'Library');
    view.append(el('div', { class: 'page-intro' }, el('h2', { text: 'Version history' }), el('p', { text: 'Every time the site is published, a copy is kept here (last 100). Restoring copies an older version into the draft so you can review it before publishing.' })));
    const tbody = el('tbody', {}, el('tr', {}, el('td', { colspan: '4', class: 'empty', text: 'Loading…' })));
    view.append(el('div', { class: 'card' }, el('table', { class: 'table' },
      el('thead', {}, el('tr', {}, el('th', { text: 'Published' }), el('th', { text: 'By' }), el('th', { text: 'Note' }), el('th', { class: 'actions', text: '' }))), tbody)));
    try {
      const items = await api('/history');
      tbody.replaceChildren();
      items.forEach((h, i) => tbody.append(el('tr', {},
        el('td', {}, el('b', { text: fullDate(h.at) }), i === 0 ? el('span', { class: 'pill pill--ok', style: 'margin-left:.5rem', text: 'Live' }) : null, el('div', { class: 'muted', style: 'font-size:.78rem', text: ago(h.at) })),
        el('td', { text: h.by }),
        el('td', { text: h.note || '—' }),
        el('td', { class: 'actions' }, i === 0 ? el('span', { class: 'muted', text: 'Current' }) : el('button', {
          class: 'btn btn--sm', onclick: async () => {
            if (!(await confirmBox('Restore this version to the draft?', `The draft will be replaced with the version from ${fullDate(h.at)}. The live site does not change until you publish.`, { okLabel: 'Restore to draft' }))) return;
            try { const d = await api(`/history/${h.id}/restore`, { method: 'POST' }); state.content = d.draft.content; state.hasUnpublished = d.hasUnpublished; state.dirty = false; toast('Version restored to the draft. Preview it, then publish.'); location.hash = '#/dashboard'; } catch (e) { toast(e.message, 'error'); }
          },
        }, icon('undo'), 'Restore')))));
      if (!items.length) tbody.append(el('tr', {}, el('td', { colspan: '4', class: 'empty', text: 'No versions yet.' })));
    } catch (e) { toast(e.message, 'error'); }
  }

  /* =========================================================
     Boot
     ========================================================= */
  async function boot() {
    try {
      const s = await api('/session');
      state.user = s.user; state.configured = s.configured; state.configError = s.configError; state.mediaMode = s.media || 'disk';
      if (!state.user) return renderAuth();
      state.schema = await api('/schema');
      state.sections = state.schema.groups.flatMap((g) => g.sections);
      await loadContent();
      buildShell();
      lastHash = location.hash || '#/dashboard';
      if (!location.hash) history.replaceState(null, '', '#/dashboard');
      route();
    } catch (e) {
      if (!state.user) return;
      app.className = 'boot';
      app.replaceChildren(el('div', { class: 'boot__inner' }, el('p', { text: `Could not load the back office: ${e.message}` })));
    }
  }

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && state.user && shellRefs) {
      e.preventDefault();
      if (state.dirty) saveDraft();
    }
  });
  window.addEventListener('beforeunload', (e) => { if (state.dirty) { e.preventDefault(); e.returnValue = ''; } });

  boot();
})();
