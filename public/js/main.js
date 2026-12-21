/* CIHA — interactions */
(() => {
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Preloader ---------- */
  document.body.classList.add('is-loading');
  const finishLoad = () => {
    $('#preloader')?.classList.add('is-done');
    document.body.classList.remove('is-loading');
    setTimeout(() => document.body.classList.add('is-ready'), 250);
  };
  const minTime = reduce ? 0 : 1500;
  const t0 = performance.now();
  window.addEventListener('load', () => setTimeout(finishLoad, Math.max(0, minTime - (performance.now() - t0))));
  setTimeout(finishLoad, 4500); // safety net

  /* ---------- Year ---------- */
  const yearEl = $('#year'); if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ---------- Header: scrolled / hide on scroll down ---------- */
  const header = $('#header');
  const wa = $('.wa-float');
  let lastY = 0;
  const onScrollHeader = () => {
    const y = window.scrollY;
    header.classList.toggle('is-scrolled', y > 40);
    header.classList.toggle('is-hidden', y > lastY && y > 600 && !document.body.classList.contains('menu-open'));
    wa.classList.toggle('is-visible', y > 700);
    lastY = y;
  };

  /* ---------- Mobile menu ---------- */
  const burger = $('#burger');
  const menu = $('#mobileMenu');
  const toggleMenu = (open) => {
    const isOpen = open ?? !menu.classList.contains('is-open');
    menu.classList.toggle('is-open', isOpen);
    burger.setAttribute('aria-expanded', isOpen);
    burger.setAttribute('aria-label', isOpen ? 'Close menu' : 'Open menu');
    menu.setAttribute('aria-hidden', !isOpen);
    document.body.classList.toggle('menu-open', isOpen);
    document.body.style.overflow = isOpen ? 'hidden' : '';
  };
  burger.addEventListener('click', () => toggleMenu());
  $$('#mobileMenu a').forEach(a => a.addEventListener('click', () => toggleMenu(false)));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { toggleMenu(false); closeLightbox(); } });

  /* ---------- Hero slideshow ---------- */
  const slides = $$('.hero__slide');
  const dots = $$('.hero__dots button');
  let current = 0, timer;
  const goTo = (i) => {
    if (slides.length < 2) return;
    slides[current].classList.remove('is-active');
    dots[current]?.classList.remove('is-active');
    current = (i + slides.length) % slides.length;
    slides[current].classList.add('is-active');
    if (dots[current]) { void dots[current].offsetWidth; dots[current].classList.add('is-active'); } // restart progress animation
  };
  const play = () => { clearInterval(timer); if (!reduce && slides.length > 1) timer = setInterval(() => goTo(current + 1), 6000); };
  dots.forEach((d, i) => d.addEventListener('click', () => { goTo(i); play(); }));
  play();

  /* ---------- Reveal on scroll ---------- */
  const io = new IntersectionObserver((entries) => {
    entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    });
  }, { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });
  // stagger siblings
  $$('.reveal').forEach(el => {
    const sibs = $$(':scope > .reveal', el.parentElement);
    const idx = sibs.indexOf(el);
    if (sibs.length > 1 && idx > 0) el.style.setProperty('--d', `${Math.min(idx * 0.08, 0.6)}s`);
    io.observe(el);
  });
  $$('.reveal-img').forEach(el => io.observe(el));

  /* ---------- Counters ---------- */
  const countIO = new IntersectionObserver((entries) => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      const el = e.target, end = +el.dataset.count, dur = reduce ? 0 : 1800, start = performance.now();
      const tick = (now) => {
        const p = dur ? Math.min((now - start) / dur, 1) : 1;
        el.textContent = Math.round(end * (1 - Math.pow(1 - p, 4)));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      countIO.unobserve(el);
    });
  }, { threshold: 0.6 });
  $$('[data-count]').forEach(el => countIO.observe(el));

  /* ---------- Statement: scroll-lit words ---------- */
  const statement = $('[data-words]');
  // Words are wrapped server-side (highlighted words come from *asterisks* in the back office)
  const words = statement ? $$('.w', statement) : [];
  const lightWords = () => {
    if (!statement) return;
    const r = statement.getBoundingClientRect();
    const vh = window.innerHeight;
    const p = Math.min(Math.max((vh * 0.85 - r.top) / (r.height + vh * 0.35), 0), 1);
    const n = Math.round(p * words.length);
    words.forEach((w, i) => w.classList.toggle('is-lit', reduce || i < n));
  };

  /* ---------- Admission steps progress ---------- */
  const steps = $('.steps');
  const stepItems = steps ? $$('li', steps) : [];
  const stepsProgress = () => {
    if (!steps) return;
    const r = steps.getBoundingClientRect();
    const p = Math.min(Math.max((window.innerHeight * 0.6 - r.top) / r.height, 0), 1);
    steps.style.setProperty('--prog', p);
    stepItems.forEach((li, i) => li.classList.toggle('is-on', p >= (i + 0.3) / stepItems.length));
  };

  /* ---------- Parallax ---------- */
  const parallaxEls = $$('[data-parallax]');
  const bandBg = $('[data-parallax-bg]');
  const founderImg = $('.founder__portrait img');
  const parallax = () => {
    if (reduce) return;
    const vh = window.innerHeight;
    if (window.innerWidth < 860) { parallaxEls.forEach(el => { el.style.transform = ''; }); return; }
    parallaxEls.forEach(el => {
      const r = el.getBoundingClientRect();
      const offset = (r.top + r.height / 2 - vh / 2) * parseFloat(el.dataset.parallax);
      el.style.transform = `translate3d(0, ${offset}px, 0)`;
    });
    if (bandBg) {
      const r = bandBg.parentElement.getBoundingClientRect();
      bandBg.style.transform = `translate3d(0, ${(r.top + r.height / 2 - vh / 2) * -0.18}px, 0)`;
    }
    if (founderImg) {
      const r = founderImg.parentElement.getBoundingClientRect();
      founderImg.style.transform = `translate3d(0, ${(r.top - vh / 2) * -0.06 - 30}px, 0)`;
    }
  };

  /* ---------- Horizontal gallery ---------- */
  const hs = $('.hscroll');
  const track = $('.hscroll__track');
  const hsBar = $('.hscroll__progress i');
  let hsDistance = 0;
  const sizeHS = () => {
    if (!hs) return;
    if (reduce) { hs.style.height = ''; track.style.overflowX = 'auto'; return; }
    hsDistance = Math.max(track.scrollWidth - window.innerWidth, 0);
    hs.style.height = `${window.innerHeight + hsDistance}px`;
  };
  const moveHS = () => {
    if (!hs || reduce) return;
    const r = hs.getBoundingClientRect();
    const p = Math.min(Math.max(-r.top / (hs.offsetHeight - window.innerHeight || 1), 0), 1);
    track.style.transform = `translate3d(${-p * hsDistance}px, 0, 0)`;
    hsBar.style.transform = `scaleX(${p})`;
  };

  /* ---------- Active nav link ---------- */
  const navLinks = $$('.nav a');
  const sections = navLinks.map(a => $(a.getAttribute('href'))).filter(Boolean);
  const activeNav = () => {
    const y = window.innerHeight * 0.35;
    let active = null;
    sections.forEach(s => { const r = s.getBoundingClientRect(); if (r.top <= y && r.bottom > y) active = s.id; });
    navLinks.forEach(a => a.classList.toggle('is-current', a.getAttribute('href') === `#${active}`));
  };

  /* ---------- Scroll loop ---------- */
  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      onScrollHeader(); lightWords(); stepsProgress(); parallax(); moveHS(); activeNav();
      ticking = false;
    });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => { sizeHS(); onScroll(); });
  window.addEventListener('load', () => { sizeHS(); onScroll(); });
  sizeHS(); onScroll();

  /* ---------- Schools tabs ---------- */
  const tabs = $$('.schools__tabs [role="tab"]');
  const activate = (tab) => {
    tabs.forEach(t => { t.classList.remove('is-active'); t.setAttribute('aria-selected', 'false'); t.tabIndex = -1; });
    $$('.panel').forEach(p => { p.classList.remove('is-active'); p.hidden = true; });
    tab.classList.add('is-active'); tab.setAttribute('aria-selected', 'true'); tab.tabIndex = 0;
    const panel = $('#' + tab.getAttribute('aria-controls'));
    panel.hidden = false; void panel.offsetWidth; panel.classList.add('is-active');
    const img = $('.panel__img img', panel);
    if (img) { img.style.animation = 'none'; void img.offsetWidth; img.style.animation = ''; }
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => activate(t));
    t.addEventListener('keydown', e => {
      const k = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (k) { e.preventDefault(); const n = tabs[(i + k + tabs.length) % tabs.length]; n.focus(); activate(n); }
    });
  });

  /* ---------- Lightbox ---------- */
  const lb = document.createElement('div');
  lb.className = 'lightbox';
  lb.setAttribute('role', 'dialog');
  lb.setAttribute('aria-modal', 'true');
  lb.innerHTML = '<img alt="" /><button aria-label="Close image">✕</button>';
  document.body.appendChild(lb);
  function closeLightbox() { lb.classList.remove('is-open'); }
  lb.addEventListener('click', closeLightbox);
  $$('.shot').forEach(s => s.addEventListener('click', () => {
    const img = $('img', s);
    $('img', lb).src = img.src; $('img', lb).alt = img.alt;
    lb.classList.add('is-open');
    $('button', lb).focus();
  }));

  /* ---------- Magnetic buttons + cursor ---------- */
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (fine && !reduce) {
    $$('.magnetic').forEach(btn => {
      btn.addEventListener('mousemove', e => {
        const r = btn.getBoundingClientRect();
        btn.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.25}px, ${(e.clientY - r.top - r.height / 2) * 0.35}px)`;
      });
      btn.addEventListener('mouseleave', () => { btn.style.transform = ''; });
    });
    const cursor = $('.cursor');
    let cx = 0, cy = 0, tx = 0, ty = 0;
    window.addEventListener('mousemove', e => { tx = e.clientX; ty = e.clientY; cursor.classList.add('is-active'); });
    document.addEventListener('mouseleave', () => cursor.classList.remove('is-active'));
    const loop = () => {
      cx += (tx - cx) * 0.18; cy += (ty - cy) * 0.18;
      cursor.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
      requestAnimationFrame(loop);
    };
    loop();
    $$('a, button, .shot, summary, select').forEach(el => {
      el.addEventListener('mouseenter', () => cursor.classList.add('is-hover'));
      el.addEventListener('mouseleave', () => cursor.classList.remove('is-hover'));
    });
  }

  /* ---------- WhatsApp line picker (all academy WhatsApp numbers) ---------- */
  const waModal = $('#waModal');
  const waLines = waModal ? $$('.wa-line', waModal) : [];
  let waReturnFocus = null;
  function openWA(text, trigger) {
    if (!waModal || !waLines.length) return false;
    // Only one line? Go straight to it.
    if (waLines.length === 1) {
      window.open(`https://wa.me/${waLines[0].dataset.num}${text ? `?text=${encodeURIComponent(text)}` : ''}`, '_blank', 'noopener');
      return true;
    }
    waLines.forEach(a => {
      a.href = `https://wa.me/${a.dataset.num}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
    });
    waReturnFocus = trigger || document.activeElement;
    waModal.hidden = false;
    requestAnimationFrame(() => waModal.classList.add('is-open'));
    waLines[0].focus();
    return true;
  }
  function closeWA() {
    if (!waModal || waModal.hidden) return;
    waModal.classList.remove('is-open');
    setTimeout(() => { waModal.hidden = true; }, 350);
    waReturnFocus?.focus?.();
  }
  $$('[data-wa]').forEach(a => a.addEventListener('click', e => {
    if (openWA(a.dataset.wa, a)) e.preventDefault();
  }));
  if (waModal) {
    $('.wa-modal__close', waModal).addEventListener('click', closeWA);
    waModal.addEventListener('click', e => { if (e.target === waModal) closeWA(); });
    waLines.forEach(a => a.addEventListener('click', () => setTimeout(closeWA, 150)));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeWA(); });
  }

  /* ---------- Prefill interest from CTAs ---------- */
  const interest = $('#f-interest');
  if (interest) {
    $$('[data-interest]').forEach(a => a.addEventListener('click', () => {
      const v = a.dataset.interest;
      if ([...interest.options].some(o => o.value === v)) interest.value = v;
    }));
  }

  /* ---------- Enquiry form → WhatsApp / email ---------- */
  const form = $('#enquiryForm');
  if (!form) return;
  const EMAIL = form.dataset.email || '';
  const status = $('.form__status', form);
  const buildMessage = () => {
    const d = Object.fromEntries(new FormData(form));
    return [
      `Hello CIHA, my name is ${d.name.trim()}.`,
      `I'm interested in: ${d.interest}.`,
      d.message.trim() && `\n${d.message.trim()}`,
      (d.phone.trim() || d.email.trim()) && `\nContact: ${[d.phone.trim(), d.email.trim()].filter(Boolean).join(' · ')}`
    ].filter(Boolean).join('\n');
  };
  const valid = () => {
    const name = $('#f-name');
    const ok = name.value.trim().length > 1;
    name.parentElement.classList.toggle('is-error', !ok);
    status.textContent = ok ? '' : 'Please enter your name so we know who to reply to.';
    if (!ok) name.focus();
    return ok;
  };
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (!valid()) return;
    if (openWA(buildMessage(), form.querySelector('[type="submit"]'))) {
      status.textContent = waLines.length > 1 ? 'Choose a WhatsApp line to send your message. Thank you for reaching out!' : 'Opening WhatsApp… thank you for reaching out!';
    } else {
      status.textContent = 'WhatsApp is not available right now. Please call or email us.';
    }
  });
  $('#sendEmail')?.addEventListener('click', () => {
    if (!valid() || !EMAIL) return;
    const subject = `Website enquiry: ${interest.value}`;
    window.location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(buildMessage())}`;
    status.textContent = 'Opening your email app…';
  });
})();
