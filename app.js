(() => {
  const doc = document.documentElement;
  doc.classList.add('js');
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduceMQ = matchMedia('(prefers-reduced-motion: reduce)');
  const isReduced = () => reduceMQ.matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const markLoaded = (img) => img.classList.add('is-loaded');
  const bindImgLoad = (root = document) => {
    $$('img[loading="lazy"]', root).forEach((img) => {
      if (img.complete && img.naturalWidth > 0) { markLoaded(img); return; }
      img.addEventListener('load', () => markLoaded(img), { once: true });
      img.addEventListener('error', () => markLoaded(img), { once: true });
    });
  };
  bindImgLoad();
  const themeBtn = $('#theme-btn'), themeMeta = $('#theme-meta');
  let activeVT = null, fallbackTimer = 0, prewarmed = false;
  const setMetaTheme = (dark) => {
    if (themeMeta) themeMeta.content = dark ? '#0C0C0D' : '#F9F8F6';
  };
  const syncThemeUI = (t, updateMeta = true) => {
    const dark = t === 'dark';
    doc.dataset.theme = t;
    if (updateMeta) setMetaTheme(dark);
    if (themeBtn) {
      themeBtn.setAttribute('aria-pressed', String(dark));
      themeBtn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    }
  };
  syncThemeUI(doc.dataset.theme === 'dark' ? 'dark' : 'light');
  const releaseVTState = (dark) => {
    const reelEl = $('#reel');
    doc.classList.remove('vt-active');
    if (reelEl) reelEl.classList.remove('is-paused');
    prewarmed = false;
    setMetaTheme(dark);
  };
  const prewarmVT = () => {
    if (isReduced() || typeof document.startViewTransition !== 'function' || activeVT || prewarmed) return;
    prewarmed = true;
    const reelEl = $('#reel');
    doc.classList.add('vt-active');
    if (reelEl) reelEl.classList.add('is-paused');
  };
  const cancelPrewarm = () => {
    if (!prewarmed || activeVT) return;
    prewarmed = false;
    const reelEl = $('#reel');
    doc.classList.remove('vt-active');
    if (reelEl) reelEl.classList.remove('is-paused');
  };
  const toggleTheme = () => {
    const next = doc.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('ac-theme', next); } catch {}
    if (isReduced()) { cancelPrewarm(); syncThemeUI(next); return; }
    // Read layout once BEFORE any style writes (zero layout thrash)
    const rect = themeBtn.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const vw = Math.max(innerWidth, window.visualViewport ? window.visualViewport.width : 0);
    const vh = Math.max(innerHeight, window.visualViewport ? window.visualViewport.height : 0);
    const r = Math.ceil(Math.hypot(Math.max(x, vw - x), Math.max(y, vh - y))) + 2;
    if (typeof document.startViewTransition === 'function') {
      if (activeVT) { try { activeVT.skipTransition(); } catch {} activeVT = null; }
      const reelEl = $('#reel');
      if (!prewarmed) {
        doc.classList.add('vt-active');
        if (reelEl) reelEl.classList.add('is-paused');
      }
      prewarmed = false;
      const vt = document.startViewTransition(() => {
        // Defer <meta name="theme-color"> until after animation completes
        syncThemeUI(next, false);
      });
      activeVT = vt;
      vt.ready.then(() => {
        doc.animate(
          { clipPath: [`circle(1px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`, `circle(${r}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`] },
          { duration: 500, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'both', pseudoElement: '::view-transition-new(root)' }
        );
      }).catch(() => {});
      vt.finished.finally(() => {
        if (activeVT !== vt) return;
        activeVT = null;
        requestAnimationFrame(() => releaseVTState(doc.dataset.theme === 'dark'));
      });
    } else {
      cancelPrewarm();
      clearTimeout(fallbackTimer);
      doc.classList.add('theme-fallback');
      requestAnimationFrame(() => {
        syncThemeUI(next, true);
        fallbackTimer = setTimeout(() => doc.classList.remove('theme-fallback'), 290);
      });
    }
  };
  if (themeBtn) {
    themeBtn.addEventListener('pointerdown', prewarmVT, { passive: true });
    themeBtn.addEventListener('pointercancel', cancelPrewarm, { passive: true });
    themeBtn.addEventListener('pointerleave', cancelPrewarm, { passive: true });
    themeBtn.addEventListener('click', toggleTheme);
  }
  const reel = $('#reel'), viewport = $('#reel-viewport');
  const slides = $$('.reel-slide', reel);
  const dots = $$('.reel-dots button');
  const rIdx = $('#reel-idx'), rCap = $('#reel-cap'), rMeta = $('#reel-meta');
  let cur = 0, timer = 0, paused = false;
  const warmReelSlide = (idx) => {
    const s = slides[(idx + slides.length) % slides.length];
    const im = s && $('img', s);
    if (im && im.loading === 'lazy') im.loading = 'eager';
  };
  const setSlide = (n, dir = 1) => {
    const next = (n + slides.length) % slides.length;
    if (next === cur) return;
    const prevEl = slides[cur], nextEl = slides[next];
    prevEl.classList.remove('is-active', 'from-left', 'from-right');
    dots[cur].setAttribute('aria-selected', 'false');
    cur = next;
    if (!isReduced()) { nextEl.classList.add(dir >= 0 ? 'from-right' : 'from-left'); nextEl.offsetWidth; }
    nextEl.classList.remove('from-left', 'from-right');
    nextEl.classList.add('is-active');
    dots[cur].setAttribute('aria-selected', 'true');
    const barEl = $('span', dots[cur]);
    barEl.style.animation = 'none'; barEl.offsetHeight; barEl.style.animation = '';
    rCap.classList.add('swap'); rMeta.classList.add('swap');
    setTimeout(() => {
      rIdx.textContent = String(cur + 1).padStart(2, '0') + ' / ' + String(slides.length).padStart(2, '0');
      rCap.textContent = nextEl.dataset.caption; rMeta.textContent = nextEl.dataset.meta;
      rCap.classList.remove('swap'); rMeta.classList.remove('swap');
    }, 120);
    warmReelSlide(cur + 1);
    schedule();
  };
  const schedule = () => {
    clearTimeout(timer);
    if (!paused && !isReduced() && !document.hidden) timer = setTimeout(() => setSlide(cur + 1, 1), 5800);
  };
  dots.forEach((b, i) => b.addEventListener('click', () => setSlide(i, i > cur ? 1 : -1)));
  $('#reel-prev').addEventListener('click', () => setSlide(cur - 1, -1));
  $('#reel-next').addEventListener('click', () => setSlide(cur + 1, 1));
  reel.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { paused = true; reel.classList.add('is-paused'); clearTimeout(timer); warmReelSlide(cur + 1); } });
  reel.addEventListener('pointerleave', () => { paused = false; reel.classList.remove('is-paused'); schedule(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(timer); else schedule(); });
  let rx = null, rdx = 0;
  viewport.addEventListener('touchstart', (e) => { rx = e.touches[0].clientX; rdx = 0; clearTimeout(timer); reel.classList.add('is-paused'); warmReelSlide(cur + 1); warmReelSlide(cur - 1); }, { passive: true });
  viewport.addEventListener('touchmove', (e) => {
    if (rx === null || isReduced()) return;
    rdx = e.touches[0].clientX - rx;
    slides[cur].style.transition = 'none';
    slides[cur].style.transform = `translate3d(${(rdx * 0.22).toFixed(1)}px, 0, 0)`;
  }, { passive: true });
  viewport.addEventListener('touchend', () => {
    if (rx === null) return;
    const moved = rdx; rx = null; rdx = 0;
    slides[cur].style.transition = ''; slides[cur].style.transform = '';
    reel.classList.remove('is-paused');
    if (Math.abs(moved) > 42) { reelDragged = true; setSlide(cur + (moved < 0 ? 1 : -1), moved < 0 ? 1 : -1); }
    else schedule();
  });
  // Warm only the next hero slide well after initial paint so cold mobile stays fast
  addEventListener('load', () => {
    setTimeout(() => warmReelSlide(1), 3200);
  }, { once: true });
  schedule();
  const CAT = { stage: 'Stage', architecture: 'Architecture', art: 'Sculpture and art', installation: 'Installation' };
  const CURATED_COUNT = 9;
  const works = [
    ['work-ceremonial', 'stage', 'Ceremonial stages and ornament', 1344, 528, 680, 'span-4 is-wide'],
    ['work-temple', 'architecture', 'Temple architecture and heritage', 1024, 1024, 540, ''],
    ['work-sculpture-face', 'art', 'Sculptures and relief art', 756, 1344, 480, 'is-tall is-face'],
    ['work-objects', 'installation', 'Artistic installations and design objects', 864, 1152, 480, 'is-tall'],
    ['work-wallart', 'art', 'Contemporary wall art', 864, 1152, 520, 'is-tall'],
    ['work-mural', 'art', 'Devotional reception wall mural', 1344, 615, 680, 'span-4 is-wide'],
    ['work-sculpture', 'art', 'Narrative relief panel', 1248, 832, 600, ''],
    ['work-theme-stage', 'installation', 'Immersive theme environments', 1248, 832, 560, ''],
    ['work-stagecraft', 'stage', 'Large-scale stagecraft', 1344, 528, 680, 'span-4 is-wide'],
    ['metal-totems', 'installation', 'Lit outdoor metal pillars', 864, 1152, 480, 'is-tall'],
    ['metal-leaf', 'installation', 'Weathered steel leaf sculpture', 864, 1152, 480, 'is-tall'],
    ['metal-wall', 'installation', 'Backlit weathered steel wall', 1024, 1024, 480, 'is-tall is-m-wide'],
    ['work-devotional', 'stage', 'Devotional stage under canopy', 1344, 524, 680, 'span-3 is-pano'],
    ['work-illuminated', 'architecture', 'Illuminated architecture', 1344, 528, 680, 'span-3 is-pano'],
    ['work-thematic', 'stage', 'Thematic sets and backdrops', 1344, 528, 680, 'span-3 is-pano'],
    ['work-gateway', 'architecture', 'Mahakumbh entrance gateway', 1344, 528, 680, 'span-3 is-pano'],
    ['work-campus', 'architecture', 'Mahakumbh campus from above', 1344, 524, 680, 'span-3 is-pano'],
    ['work-cultural', 'architecture', 'Mahelav Mandir Rajat Jayanti gateway', 1344, 528, 680, 'span-3 is-pano'],
    ['work-theme', 'installation', 'Theme sculptures', 1344, 467, 680, 'span-6 is-finale'],
  ];
  const grid = $('#grid'), workIndex = $('#work-index'), previewEl = $('#work-preview'), previewImg = $('#work-preview-img');
  grid.innerHTML = works.map(([src, cat, title, w, h, smW, cls], i) => {
    const aSet = smW ? `assets/img/${src}-sm.avif ${smW}w, assets/img/${src}.avif ${w}w` : `assets/img/${src}.avif`;
    const wSet = smW ? `assets/img/${src}-sm.webp ${smW}w, assets/img/${src}.webp ${w}w` : `assets/img/${src}.webp`;
    const isWide = cls.includes('span-4') || cls.includes('span-3') || cls.includes('span-6');
    const sizes = smW ? (cls.includes('span-6') ? 'sizes="(max-width: 1024px) 94vw, 94vw"' : cls.includes('span-4') ? 'sizes="(max-width: 1024px) 94vw, 63vw"' : cls.includes('span-3') ? 'sizes="(max-width: 1024px) 94vw, 47vw"' : 'sizes="(max-width: 860px) 46vw, 31vw"') : '';
    const mob = smW && isWide ? `<source media="(max-width: 860px)" srcset="assets/img/${src}-sm.avif" type="image/avif"><source media="(max-width: 860px)" srcset="assets/img/${src}-sm.webp" type="image/webp">` : '';
    return `
    <figure class="tile focus-item ${cls}" data-cat="${cat}"${i >= CURATED_COUNT ? ' hidden' : ''}>
      <button type="button" data-i="${i}" aria-label="Open ${title}">
        <div class="ph"><picture>${mob}<source srcset="${aSet}" ${sizes} type="image/avif"><source srcset="${wSet}" ${sizes} type="image/webp"><img src="assets/img/${src}.jpg" alt="${title}" width="${w}" height="${h}" loading="lazy" decoding="async"></picture></div>
      </button>
      <figcaption><span>${title}</span><small>${CAT[cat]}</small></figcaption>
    </figure>`;
  }).join('');
  if (workIndex) {
    workIndex.innerHTML = works.map(([src, cat, title, , , smW, cls], i) => {
      const thumb = smW ? `assets/img/${src}-sm.webp` : `assets/img/${src}.webp`;
      const prev = smW ? `assets/img/${src}-sm.avif` : `assets/img/${src}.avif`;
      const face = cls.includes('is-face') ? ' is-face' : '';
      return `
      <div class="idx-row focus-item" data-cat="${cat}">
        <button class="idx-btn" type="button" data-i="${i}" data-prev="${prev}" data-prev-fb="${thumb}" data-face="${face ? 1 : 0}" aria-label="Open ${title}">
          <span class="idx-n">${String(i + 1).padStart(2, '0')}</span>
          <span class="idx-thumb${face}"><img src="${thumb}" alt="" loading="lazy" decoding="async"></span>
          <span class="idx-title">${title}</span>
          <span class="idx-cat">${CAT[cat]}</span>
          <span class="idx-arr" aria-hidden="true">&#8594;</span>
        </button>
      </div>`;
    }).join('');
  }
  const tiles = $$('.tile', grid);
  const idxRows = workIndex ? $$('.idx-row', workIndex) : [];
  bindImgLoad(grid);
  if (workIndex) bindImgLoad(workIndex);
  const bar = $('.bar'), readRail = $('#read-rail'), dock = $('#dock'), hero = $('.hero'), contact = $('#contact');
  const navLinks = $$('.nav a');
  let contactVisible = false;
  const navIO = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      navLinks.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id));
    });
  }, { rootMargin: '-40% 0px -55% 0px' });
  ['about', 'kumbh', 'work', 'process', 'contact'].forEach((id) => { const el = document.getElementById(id); if (el) navIO.observe(el); });
  new IntersectionObserver(([e]) => { contactVisible = e.isIntersecting; onScroll(); }, { threshold: 0.12 }).observe(contact);
  const menuBtn = $('.menu-btn'), drawer = $('#drawer');
  let drawerTimer = 0;
  const setMenu = (open) => {
    clearTimeout(drawerTimer);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    if (open) {
      drawer.hidden = false;
      requestAnimationFrame(() => drawer.classList.add('is-open'));
      document.body.style.overflow = 'hidden';
    } else {
      drawer.classList.remove('is-open');
      document.body.style.overflow = '';
      drawerTimer = setTimeout(() => { drawer.hidden = true; }, isReduced() ? 0 : 210);
    }
  };
  menuBtn.addEventListener('click', () => setMenu(drawer.hidden));
  $$('a', drawer).forEach((a) => a.addEventListener('click', () => setMenu(false)));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !drawer.hidden) setMenu(false); });
  const filterBar = $('#filters'), fbtns = $$('button', filterBar);
  const viewToggle = $('#view-toggle'), vbtns = viewToggle ? $$('button', viewToggle) : [];
  const workMore = $('#work-more'), workCount = $('#work-count'), workExpand = $('#work-expand');
  let currentFilter = 'all', currentView = 'grid', expanded = false;
  const moveLine = (btn) => {
    if (!btn) return;
    filterBar.style.setProperty('--fx', btn.offsetLeft + 'px');
    filterBar.style.setProperty('--fw', String(Math.max(1, btn.offsetWidth)));
  };
  const syncMoreBar = () => {
    if (!workMore) return;
    const showBar = currentView === 'grid' && currentFilter === 'all';
    workMore.hidden = !showBar;
    if (workCount) workCount.textContent = expanded ? `Showing all ${works.length} works` : `Showing ${CURATED_COUNT} of ${works.length} works`;
    if (workExpand) {
      workExpand.setAttribute('aria-expanded', String(expanded));
      workExpand.textContent = expanded ? `Show ${CURATED_COUNT} highlights` : `View all ${works.length} works`;
    }
  };
  let filterTimer = 0, viewTimer = 0;
  function applyFilter(f) {
    currentFilter = f;
    let active = fbtns[0];
    fbtns.forEach((b) => {
      const on = b.dataset.f === f;
      b.setAttribute('aria-selected', String(on));
      if (on) active = b;
    });
    moveLine(active);
    if (filterBar.scrollWidth > filterBar.clientWidth) {
      filterBar.scrollTo({ left: Math.max(0, active.offsetLeft - (filterBar.clientWidth - active.offsetWidth) / 2), behavior: isReduced() ? 'auto' : 'smooth' });
    }
    const updateTiles = () => {
      grid.classList.toggle('is-filtered', f !== 'all');
      grid.dataset.f = f;
      tiles.forEach((t, i) => {
        t.hidden = f === 'all' ? (!expanded && i >= CURATED_COUNT) : t.dataset.cat !== f;
      });
      let n = 0;
      idxRows.forEach((r) => {
        const show = f === 'all' || r.dataset.cat === f;
        r.hidden = !show;
        if (show) {
          n++;
          const numEl = $('.idx-n', r);
          if (numEl) numEl.textContent = String(n).padStart(2, '0');
        }
      });
      syncMoreBar();
    };
    const host = currentView === 'index' && workIndex ? workIndex : grid;
    clearTimeout(filterTimer);
    if (isReduced()) { updateTiles(); return; }
    host.classList.add('switching');
    filterTimer = setTimeout(() => { updateTiles(); host.classList.remove('switching'); }, 140);
  }
  if (workExpand) {
    workExpand.addEventListener('click', () => {
      expanded = !expanded;
      tiles.forEach((t, i) => { t.hidden = !expanded && i >= CURATED_COUNT; });
      syncMoreBar();
      if (!expanded) $('#work').scrollIntoView({ behavior: isReduced() ? 'auto' : 'smooth', block: 'start' });
    });
  }
  const setView = (v) => {
    if (!workIndex || v === currentView) return;
    currentView = v;
    vbtns.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.v === v)));
    viewToggle.style.setProperty('--vx', v === 'index' ? '100%' : '0%');
    if (previewEl) previewEl.classList.remove('show');
    syncMoreBar();
    clearTimeout(viewTimer);
    const showEl = v === 'index' ? workIndex : grid;
    const hideEl = v === 'index' ? grid : workIndex;
    if (isReduced()) {
      hideEl.hidden = true;
      showEl.hidden = false;
      return;
    }
    hideEl.classList.add('switching');
    viewTimer = setTimeout(() => {
      hideEl.hidden = true;
      hideEl.classList.remove('switching');
      showEl.classList.add('switching');
      showEl.hidden = false;
      requestAnimationFrame(() => requestAnimationFrame(() => showEl.classList.remove('switching')));
    }, 130);
  };
  fbtns.forEach((b) => b.addEventListener('click', () => applyFilter(b.dataset.f)));
  vbtns.forEach((b) => b.addEventListener('click', () => setView(b.dataset.v)));
  $$('.svc-row[data-filter]').forEach((a) => a.addEventListener('click', () => applyFilter(a.dataset.filter)));
  syncMoreBar();
  requestAnimationFrame(() => moveLine($('button[aria-selected="true"]', filterBar)));
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (workIndex && previewEl && finePointer) {
    workIndex.addEventListener('pointermove', (e) => {
      const btn = e.target.closest('button[data-prev]');
      if (!btn) { previewEl.classList.remove('show'); return; }
      const src = btn.dataset.prev, fb = btn.dataset.prevFb;
      if (previewImg.dataset.cur !== src) {
        previewImg.dataset.cur = src;
        previewImg.onerror = () => { previewImg.onerror = null; previewImg.src = fb; };
        previewImg.src = src;
      }
      previewEl.classList.toggle('is-face', btn.dataset.face === '1');
      const px = Math.min(innerWidth - 320, Math.max(Math.round(innerWidth * 0.56), e.clientX + 28));
      const py = Math.min(innerHeight - 208, Math.max(76, e.clientY - 92));
      previewEl.style.transform = `translate3d(${px.toFixed(0)}px, ${py.toFixed(0)}px, 0) scale(1)`;
      previewEl.classList.add('show');
    }, { passive: true });
    workIndex.addEventListener('pointerleave', () => previewEl.classList.remove('show'), { passive: true });
  }
  const lb = $('#lb'), lbImg = $('#lb-img'), lbCap = $('#lb-cap'), lbN = $('#lb-n'), lbThumbs = $('#lb-thumbs');
  let list = [], at = 0, lastFocus = null, singleMode = false;
  const preloaded = new Set();
  const warm = (idx) => {
    if (singleMode || !list.length) return;
    const item = list[(idx + list.length) % list.length];
    if (preloaded.has(item.src)) return;
    preloaded.add(item.src);
    const im = new Image(); im.decoding = 'async'; im.src = item.src;
  };
  const renderThumbs = () => {
    if (singleMode) { lbThumbs.innerHTML = ''; return; }
    lbThumbs.innerHTML = list.map((it, i) => `
      <button class="lb-thumb" type="button" role="tab" aria-selected="${i === at}" aria-label="${it.cap}" data-ti="${i}">
        <img src="${it.thumb}" alt="" decoding="async">
      </button>`).join('');
  };
  const syncThumbs = () => {
    $$('.lb-thumb', lbThumbs).forEach((el, i) => {
      el.setAttribute('aria-selected', String(i === at));
      if (i === at && el.scrollIntoView) el.scrollIntoView({ behavior: isReduced() ? 'auto' : 'smooth', inline: 'center', block: 'nearest' });
    });
  };
  const showLb = (dir = 0) => {
    const item = list[at];
    const apply = () => {
      lbImg.src = item.src;
      lbImg.onerror = () => { lbImg.onerror = null; lbImg.src = item.fallback; };
      lbImg.alt = item.alt; lbCap.textContent = item.cap;
      lbN.textContent = singleMode ? '' : String(at + 1).padStart(2, '0') + ' / ' + String(list.length).padStart(2, '0');
      lbImg.style.transform = '';
      lbImg.classList.remove('exit-left', 'exit-right');
      syncThumbs();
      warm(at + 1); warm(at - 1);
    };
    if (dir !== 0 && !isReduced()) {
      lbImg.classList.add(dir > 0 ? 'exit-left' : 'exit-right');
      setTimeout(apply, 110);
    } else apply();
  };
  const openList = (items, index, trigger) => {
    list = items; at = Math.max(0, index); singleMode = items.length <= 1;
    lastFocus = trigger || document.activeElement;
    lb.classList.remove('ui-hidden');
    $('.lb-prev').hidden = singleMode; $('.lb-next').hidden = singleMode;
    renderThumbs();
    showLb(0); lb.hidden = false; requestAnimationFrame(() => lb.classList.add('open'));
    document.body.style.overflow = 'hidden'; $('.lb-x').focus();
  };
  const closeLb = () => {
    lb.classList.remove('open'); document.body.style.overflow = '';
    setTimeout(() => { lb.hidden = true; }, isReduced() ? 0 : 200);
    if (lastFocus) lastFocus.focus({ preventScroll: true });
  };
  const stepLb = (d) => { if (singleMode) return; at = (at + d + list.length) % list.length; showLb(d); };
  lbThumbs.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-ti]'); if (!b) return;
    const target = +b.dataset.ti;
    if (target === at) return;
    const dir = target > at ? 1 : -1;
    at = target; showLb(dir);
  });
  const openWorkIndex = (idx, trigger) => {
    const vis = (currentView === 'index' ? idxRows : tiles).map((el, k) => (!el.hidden ? k : -1)).filter((k) => k >= 0);
    const items = vis.map((k) => {
      const [slug, , title, , , smW] = works[k];
      return {
        src: `assets/img/${slug}.avif`,
        fallback: `assets/img/${slug}.webp`,
        thumb: smW ? `assets/img/${slug}-sm.webp` : `assets/img/${slug}.webp`,
        cap: title, alt: title
      };
    });
    if (previewEl) previewEl.classList.remove('show');
    openList(items, vis.indexOf(idx), trigger);
  };
  grid.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-i]'); if (!b) return;
    openWorkIndex(+b.dataset.i, b);
  });
  if (workIndex) {
    workIndex.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-i]'); if (!b) return;
      openWorkIndex(+b.dataset.i, b);
    });
  }
  $$('.media-btn[data-lb-src]').forEach((b) => {
    b.addEventListener('click', () => {
      const btns = $$('.media-btn[data-lb-src]');
      const items = btns.map((el) => ({ src: el.dataset.lbSrc, fallback: el.dataset.lbFallback, thumb: el.dataset.lbThumb, cap: el.dataset.lbCap, alt: el.dataset.lbAlt }));
      openList(items, btns.indexOf(b), b);
    });
  });
  const procBtns = $$('[data-proc-src]');
  const openProcLb = (idx, trigger) => {
    const items = procBtns.map((el) => ({ src: el.dataset.procSrc, fallback: el.dataset.procFallback, thumb: el.dataset.procThumb, cap: el.dataset.procCap, alt: el.dataset.procAlt }));
    openList(items, idx, trigger);
  };
  procBtns.forEach((b) => b.addEventListener('click', () => openProcLb(procBtns.indexOf(b), b)));
  const stripToggle = $('#strip-toggle'), stripWrap = $('#site-strip-wrap'), stripLbBtn = $('#strip-lb-btn');
  if (stripToggle && stripWrap) {
    stripToggle.addEventListener('click', () => {
      const open = stripWrap.hidden;
      stripWrap.hidden = !open;
      stripToggle.setAttribute('aria-expanded', String(open));
      stripToggle.textContent = open ? 'Hide on-site build photos' : 'Show on-site build photos (4)';
    });
  }
  if (stripLbBtn) stripLbBtn.addEventListener('click', () => openProcLb(0, stripLbBtn));
  const heroReelMap = [
    ['hero', 'Shatabdi Samaroh 2026', 'Illuminated ornamental stage with carved golden arches'],
    ['work-gateway', 'Mahakumbh entrance gateway', 'Aerial view of the Mahakumbh architectural gateway'],
    ['work-illuminated', 'Illuminated palace facade', 'Temporary palace-style structure illuminated at night'],
    ['work-mural', 'Sant Haridas Ji reception mural', 'Forest mural of Sant Haridas Ji in a reception space'],
  ];
  const openHeroLb = () => {
    const items = heroReelMap.map(([slug, cap, alt]) => ({
      src: `assets/img/${slug}.avif`, fallback: `assets/img/${slug}.webp`, thumb: `assets/img/${slug}-sm.webp`, cap, alt
    }));
    openList(items, cur, viewport);
  };
  let reelDragged = false;
  viewport.addEventListener('click', () => { if (!reelDragged) openHeroLb(); reelDragged = false; });
  viewport.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openHeroLb(); } });
  $('.lb-x').addEventListener('click', closeLb);
  $('.lb-prev').addEventListener('click', () => stepLb(-1));
  $('.lb-next').addEventListener('click', () => stepLb(1));
  lbImg.addEventListener('click', () => { if (innerWidth <= 860) lb.classList.toggle('ui-hidden'); });
  lb.addEventListener('click', (e) => { if (e.target === lb) closeLb(); });
  addEventListener('keydown', (e) => {
    if (lb.hidden) return;
    if (e.key === 'Escape') closeLb(); else if (e.key === 'ArrowLeft') stepLb(-1); else if (e.key === 'ArrowRight') stepLb(1);
  });
  let sx = null, dx = 0;
  lb.addEventListener('touchstart', (e) => { if (e.target.closest('.lb-thumbs')) return; sx = e.touches[0].clientX; dx = 0; }, { passive: true });
  lb.addEventListener('touchmove', (e) => {
    if (sx === null || singleMode || isReduced()) return;
    dx = e.touches[0].clientX - sx;
    lbImg.style.transition = 'none';
    lbImg.style.transform = `translate3d(${(dx * 0.25).toFixed(1)}px, 0, 0)`;
  }, { passive: true });
  lb.addEventListener('touchend', () => {
    if (sx === null) return;
    const moved = dx; sx = null; dx = 0;
    lbImg.style.transition = ''; lbImg.style.transform = '';
    if (Math.abs(moved) > 46) stepLb(moved < 0 ? 1 : -1);
  });
  const engraves = $$('[data-engrave]');
  if (engraves.length) {
    const engraveIO = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('engrave-on');
        engraveIO.unobserve(e.target);
      });
    }, { rootMargin: '480px 0px' });
    engraves.forEach((el) => engraveIO.observe(el));
  }
  const footEngrave = $('.foot-engrave'), footLit = $('.foot-engrave-lit');
  if (footEngrave && footLit && finePointer) {
    const footEl = $('.foot');
    footEl.addEventListener('pointermove', (e) => {
      const r = footEngrave.getBoundingClientRect();
      const px = clamp((e.clientX - r.left) / Math.max(1, r.width)) * 100;
      const py = clamp((e.clientY - r.top) / Math.max(1, r.height)) * 100;
      footLit.style.setProperty('--ex', `${px.toFixed(1)}%`);
      footLit.style.setProperty('--ey', `${py.toFixed(1)}%`);
    }, { passive: true });
    footEl.addEventListener('pointerleave', () => {
      footLit.style.removeProperty('--ex');
      footLit.style.removeProperty('--ey');
    }, { passive: true });
  }
  const contactGlow = $('.contact-glow');
  if (contactGlow && finePointer) {
    contact.addEventListener('pointermove', (e) => {
      const r = contact.getBoundingClientRect();
      contactGlow.style.setProperty('--sx', `${(e.clientX - r.left).toFixed(0)}px`);
      contactGlow.style.setProperty('--sy', `${(e.clientY - r.top).toFixed(0)}px`);
    }, { passive: true });
  }
  const toast = $('#toast');
  let toastTimer = 0;
  const showToast = (msg) => {
    toast.textContent = msg; toast.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 2100);
  };
  const copyText = async (val) => {
    try { await navigator.clipboard.writeText(val); }
    catch {
      const ta = document.createElement('textarea'); ta.value = val; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
  };
  $$('.copy-ic').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await copyText(btn.dataset.copy);
      btn.classList.add('done'); showToast(`Copied ${btn.dataset.copy}`);
      setTimeout(() => btn.classList.remove('done'), 1800);
    });
  });
  $$('.share-trigger').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const url = location.href.split('#')[0];
      if (navigator.share) {
        try { await navigator.share({ title: 'Abhinav Creations', text: 'Stage design, sculptures, murals and temple architecture.', url }); return; } catch {}
      }
      await copyText(url);
      showToast('Site link copied');
    });
  });
  const revealIO = new IntersectionObserver((entries) => {
    let k = 0;
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target;
      if (el.classList.contains('svc') || el.classList.contains('stage')) {
        el.style.transitionDelay = Math.min(k++, 3) * 45 + 'ms';
        setTimeout(() => { el.style.transitionDelay = ''; }, 700);
      }
      el.classList.add('in');
      revealIO.unobserve(el);
    });
  }, { rootMargin: '0px 0px 6% 0px', threshold: 0.01 });
  $$('.rv').forEach((el) => revealIO.observe(el));
  $$('a[href="#top"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      scrollTo({ top: 0, behavior: isReduced() ? 'auto' : 'smooth' });
    });
  });
  let ticking = false;
  function onScroll() {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      bar.classList.toggle('scrolled', scrollY > 8);
      const maxS = Math.max(1, doc.scrollHeight - innerHeight);
      readRail.style.transform = `scaleX(${clamp(scrollY / maxS).toFixed(4)})`;
      if (scrollY < innerHeight * 0.4) navLinks.forEach((a) => a.classList.remove('on'));
      dock.classList.toggle('show', hero.getBoundingClientRect().bottom < innerHeight * .32 && !contactVisible);
    });
  }
  const layout = () => { moveLine($('button[aria-selected="true"]', filterBar)); onScroll(); };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', layout);
  addEventListener('load', layout);
  if (document.fonts) document.fonts.ready.then(layout);
  layout();
})();