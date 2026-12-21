'use strict';
/* Helpers used by the site template. Every piece of editable text is escaped;
   the only markup editors can produce is *emphasis* (orange italic). */

const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => MAP[c]);

/** Escaped text with *word* → <em>word</em>. */
const t = (s) => esc(s).replace(/\*([^*]+)\*/g, '<em>$1</em>');

/** Like t() but newlines become <br/>. */
const tbr = (s) => t(s).replace(/\r?\n/g, '<br/>');

/** One <p> per non-empty line. */
const paras = (s, attrs = '') =>
  String(s ?? '')
    .split(/\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p${attrs ? ' ' + attrs : ''}>${t(p)}</p>`)
    .join('\n');

/** Safe link: http(s), mailto, tel, in-page anchors and relative paths only. */
const href = (s) => {
  const v = String(s ?? '').trim();
  if (/^(https?:\/\/|mailto:|tel:|#|\/)/i.test(v) || /^[\w\-./?=&%]+$/.test(v)) return esc(v);
  return '#';
};

/** Safe image path: bundled assets, uploads, or https URLs. */
const src = (s) => {
  const v = String(s ?? '').trim();
  if (/^\/?(assets|uploads)\/[\w\-./]+$/i.test(v)) return esc(v.replace(/^\//, ''));
  if (/^https:\/\/[^\s"'<>]+$/i.test(v)) return esc(v);
  return '';
};

/** Statement words: each word wrapped, words inside *...* get the highlight class. */
const words = (s) => {
  let on = false;
  return String(s ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      if (w.startsWith('*')) on = true;
      const hl = on;
      if (/\*[^\w]*$/.test(w)) on = false;
      return `<span class="w${hl ? ' hl' : ''}">${esc(w.replace(/\*/g, ''))}</span>`;
    })
    .join(' ');
};

/** Nigerian numbers: 07078865478 → digits for wa.me / tel and a readable form. */
const phoneDigits = (n) => {
  let d = String(n ?? '').replace(/\D/g, '');
  if (d.startsWith('0')) d = '234' + d.slice(1);
  return d;
};
const tel = (n) => 'tel:+' + phoneDigits(n);
const phonePretty = (n) => {
  const d = String(n ?? '').replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('0')) return `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`;
  return String(n ?? '');
};
const wa = (n, text) => `https://wa.me/${phoneDigits(n)}${text ? '?text=' + encodeURIComponent(text) : ''}`;

const pad2 = (n) => String(n).padStart(2, '0');
const list = (a) => (Array.isArray(a) ? a : []);
const shown = (section) => !!section && section.visible !== false;

module.exports = { esc, t, tbr, paras, href, src, words, tel, wa, phonePretty, phoneDigits, pad2, list, shown };
