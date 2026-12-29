/* PantryPulse prototype: screen flow, carousel, recipe matching, timer. No dependencies. */
(function () {
  'use strict';
  const { CATALOG, STAPLES, RECIPES, RECEIPT, byId, freshness, detectItems, LOW_CONFIDENCE } = window.PP;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const app = $('#app');

  const state = {
    screen: 'home',
    scanMode: 'fridge',                     // 'fridge' | 'receipt'
    receipt: [],                            // parsed receipt lines (working copy)
    readTimers: [],
    available: CATALOG.map((c) => c.id),   // what the carousel offers
    detection: null,                        // last detection result
    picks: [],                              // selected ingredient ids (max 4)
    staples: [],                            // selected staple ids (max 2)
    index: 0,                               // carousel centre index
    recipe: null,
    timer: { running: false, left: 0, handle: null }
  };

  /* ---------- helpers ---------- */
  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }

  // Illustration with an emoji fallback if assets/illustrations/<key>.svg is missing.
  function art(key, cls) {
    const item = byId(key);
    const wrap = el('span', 'art-wrap' + (cls ? ' ' + cls : ''));
    const img = new Image();
    img.alt = '';
    img.draggable = false;
    img.src = 'assets/illustrations/' + key + '.svg';
    img.onerror = () => {
      img.remove();
      wrap.appendChild(el('span', 'emoji', item ? item.emoji : '🍲'));
    };
    wrap.appendChild(img);
    return wrap;
  }

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }

  /* ---------- navigation ---------- */
  function go(name) {
    if (name === state.screen) return;
    state.screen = name;
    app.dataset.screen = name;
    $$('.screen').forEach((s) => s.classList.toggle('active', s.id === 'screen-' + name));
    if (name === 'review') renderReview();
    if (name === 'pick') renderPick();
    if (name === 'recipes') renderRecipes();
    if (name === 'detail') renderDetail();
  }
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-go]');
    if (t) go(t.dataset.go);
  });

  /* ---------- HOME ---------- */
  const VARIANTS = [
    { key: 'salad',  g: 'g-leaf',     label: 'Salad kit · use tonight' },
    { key: 'tomato', g: 'g-tomato',   label: 'Tomatoes · 1 day left' },
    { key: 'lemon',  g: 'g-marigold', label: 'Lemon · 2 days left' }
  ];
  let variantIndex = 0;
  function setupHome() {
    const host = $('[data-variants]');
    VARIANTS.forEach((v, i) => host.appendChild(el('div', 'bg-layer ' + v.g + (i === 0 ? ' on' : ''))));
    const stats = $('#home-stats');
    const expiring = CATALOG.filter((c) => c.days <= 2).length;
    [[CATALOG.length, 'items'], [String(expiring).padStart(2, '0'), 'expiring'], ['15', 'min']].forEach(([n, l]) => {
      stats.appendChild(el('div', 'stat', '<b>' + n + '</b><span>' + l + '</span>'));
    });
    showVariant(0);
    setInterval(() => showVariant((variantIndex + 1) % VARIANTS.length), 3600);
  }
  function showVariant(i) {
    variantIndex = i;
    $$('.bg-layer').forEach((l, k) => l.classList.toggle('on', k === i));
    const v = VARIANTS[i];
    const holder = $('#featured-art');
    holder.classList.add('swap');
    setTimeout(() => {
      holder.replaceChildren(art(v.key));
      $('#featured-label').textContent = v.label;
      holder.classList.remove('swap');
    }, 220);
  }

  /* ---------- SCAN ---------- */
  const canvas = $('#photo-canvas');
  const ctx = canvas.getContext('2d');

  function drawDemoPhoto() {
    const W = canvas.width, H = canvas.height;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#dfe7e2'); g.addColorStop(1, '#bfcdc4');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#9fb0a6';
    [H * 0.34, H * 0.68].forEach((y) => ctx.fillRect(14, y, W - 28, 6));
    const colors = ['#d9472f', '#e3a02a', '#2e6b45', '#f5f0e6', '#c98317', '#7b9ec9', '#e8d5c6'];
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 6; i++) {
        const x = 24 + i * 88 + (row % 2) * 18, y = 26 + row * (H * 0.34) + (i % 2) * 6;
        ctx.fillStyle = colors[(i + row * 2) % colors.length];
        ctx.beginPath();
        ctx.roundRect(x, y, 62, 70 - (i % 3) * 8, 12);
        ctx.fill();
      }
    }
  }

  function drawUploaded(img) {
    const W = canvas.width, H = canvas.height;
    const r = Math.max(W / img.width, H / img.height);
    const w = img.width * r, h = img.height * r;
    ctx.fillStyle = '#111'; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
  }

  function resetScan() {
    state.readTimers.forEach(clearTimeout);
    state.readTimers = [];
    state.detection = null;
    $('#photo-empty').hidden = false;
    $('#receipt').hidden = true;
    $('#receipt').replaceChildren();
    canvas.hidden = true;
    $('#boxes').replaceChildren();
    $('#scanline').hidden = true;
    $('#dark-chip').hidden = true;
    $('#photo').classList.remove('dim');
    const receipt = state.scanMode === 'receipt';
    $('#scan-title').textContent = receipt ? 'Scan your receipt' : 'Snap your fridge';
    $('#empty-text').textContent = receipt ? 'Lay the receipt flat and take a photo' : 'Take a photo of your open fridge';
    $('#btn-demo').textContent = receipt ? 'Use demo receipt' : 'Use demo photo';
    $('#sheet').classList.remove('open');
  }

  function setMode(mode) {
    state.scanMode = mode;
    $$('#scan-mode button').forEach((b) => {
      const on = b.dataset.mode === mode;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
    });
    resetScan();
  }
  $('#scan-mode').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) setMode(b.dataset.mode);
  });
  document.addEventListener('click', (e) => {
    const m = e.target.closest('[data-scan-mode]');
    if (m) setMode(m.dataset.scanMode);
  });

  function darkSheet(kind) {
    const tips = kind === 'receipt'
      ? ['Lay the receipt flat on a table', 'Make sure there is enough light on the paper', 'Hold the phone steady']
      : ['Open the door fully', 'Make sure the light in the fridge is on and bright enough', 'Hold the phone steady'];
    const other = kind === 'receipt' ? 'Scan the open fridge instead' : 'Add from a receipt instead';
    $('#scan-title').textContent = 'Let’s try that again';
    const sheet = $('#sheet');
    sheet.innerHTML = `<div class="handle"></div>
      <h3>${kind === 'receipt' ? 'Too dark to read the receipt' : 'Too dark to read the shelves'}</h3>
      <ul class="tips">${tips.map((t, i) => `<li><i>${i + 1}</i>${t}</li>`).join('')}</ul>
      <button class="cta ink" id="retake" type="button">Retake photo</button>
      <button class="link" id="other" type="button">${other}</button>`;
    sheet.classList.add('open');
    $('#retake').onclick = resetScan;
    $('#other').onclick = () => setMode(kind === 'receipt' ? 'fridge' : 'receipt');
  }

  async function analyze() {
    $('#photo-empty').hidden = true;
    canvas.hidden = false;
    $('#scanline').hidden = false;
    $('#boxes').replaceChildren();
    $('#scan-title').textContent = 'Reading your shelves…';
    const sheet = $('#sheet');
    sheet.innerHTML = '<div class="handle"></div><p class="sheet-sub">Looking for ingredients and estimating how long they will last.</p>';
    sheet.classList.add('open');

    const result = await detectItems(canvas, { forceDark: $('#sim-dark').checked, forceFew: $('#sim-few').checked });
    $('#scanline').hidden = true;
    state.detection = result;
    renderDetection();
  }

  function sortedItems() {
    return state.detection.items.slice().sort((a, b) => byId(a.id).days - byId(b.id).days);
  }

  function renderDetection() {
    const d = state.detection, sheet = $('#sheet');
    $('#boxes').replaceChildren();
    $('#dark-chip').hidden = d.status !== 'dark';
    $('#photo').classList.toggle('dim', d.status === 'dark');

    if (d.status === 'dark') { darkSheet('fridge'); return; }

    drawBoxes();
    const low = d.items.find((i) => i.confidence < LOW_CONFIDENCE);

    if (d.status === 'few') {
      $('#scan-title').textContent = 'Found ' + d.items.length + ' items';
      sheet.innerHTML = `<div class="handle"></div>
        <h3>That looks like a partial view</h3>
        <p class="sheet-sub">Pick how to add the rest.</p>
        <button class="cta ink" id="again" type="button">Scan again</button>
        <button class="cta outline" id="receipt" type="button">Add from a receipt</button>
        <button class="cta outline" id="byhand" type="button">Add by hand</button>`;
      $('#again').onclick = resetScan;
      $('#receipt').onclick = () => setMode('receipt');
      $('#byhand').onclick = () => { state.available = CATALOG.map((c) => c.id); go('pick'); };
      return;
    }

    if (low) return renderConfirm(low);

    $('#scan-title').textContent = 'Found ' + d.items.length + ' items';
    const rows = sortedItems().map((i) => {
      const it = byId(i.id), f = freshness(it.days);
      return `<li><span>${it.name}</span><em class="chip ${f.tone}">${f.label}</em></li>`;
    }).join('');
    sheet.innerHTML = `<div class="handle"></div><h3>Sorted by what spoils first</h3><ul class="list">${rows}</ul>
      <button class="cta ink" id="to-pick" type="button">Choose what to rescue</button>`;
    $('#to-pick').onclick = () => {
      state.available = d.items.map((i) => i.id);
      state.index = 0;
      go('pick');
    };
  }

  function drawBoxes() {
    const host = $('#boxes');
    state.detection.items.forEach((i) => {
      const it = byId(i.id), f = freshness(it.days);
      const low = i.confidence < LOW_CONFIDENCE;
      const b = el('div', 'box ' + (low ? 'amber dashed' : f.tone));
      Object.assign(b.style, { left: i.box.x + '%', top: i.box.y + '%', width: i.box.w + '%', height: i.box.h + '%' });
      b.appendChild(el('span', 'tag', it.name + (low ? '?' : '')));
      host.appendChild(b);
    });
  }

  function renderConfirm(low) {
    const it = byId(low.id), sheet = $('#sheet');
    $('#scan-title').textContent = 'Checking ' + state.detection.items.length + ' items';
    sheet.innerHTML = `<div class="handle"></div>
      <h3>Is this ${it.name.toLowerCase()}?</h3>
      <p class="sheet-sub">We are not sure about this one. Confirm it so your recipes stay right.</p>
      <div class="row"><button class="cta ink" id="yes" type="button">Yes, ${it.name.toLowerCase()}</button>
      <button class="cta outline" id="change" type="button">Change</button></div>
      <p class="mini muted">1 more to check</p>`;
    $('#yes').onclick = () => { low.confidence = 1; renderDetection(); };
    $('#change').onclick = () => renderChange(low);
  }

  function renderChange(low) {
    const sheet = $('#sheet');
    sheet.innerHTML = `<div class="handle"></div><h3>What is it?</h3>
      <input class="search" id="q" type="search" placeholder="Search ingredient" autocomplete="off" />
      <ul class="list pick" id="options"></ul>`;
    const opts = $('#options');
    const draw = (q) => {
      opts.replaceChildren();
      CATALOG.filter((c) => c.name.toLowerCase().includes(q.toLowerCase())).forEach((c) => {
        const li = el('li', c.id === low.id ? 'on' : '', `<span>${c.name}</span><em>${c.id === low.id ? '✓' : ''}</em>`);
        li.onclick = () => { low.id = c.id; low.confidence = 1; renderDetection(); };
        opts.appendChild(li);
      });
    };
    $('#q').oninput = (e) => draw(e.target.value);
    draw('');
    $('#q').focus();
  }

  $('#btn-demo').onclick = () => {
    if (state.scanMode === 'receipt') return analyzeReceipt();
    drawDemoPhoto(); analyze();
  };
  $('#file').onchange = (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    if (state.scanMode === 'receipt') { e.target.value = ''; toast('Receipt reading is simulated. Showing a sample receipt.'); return analyzeReceipt(); }
    const img = new Image();
    img.onload = () => { drawUploaded(img); URL.revokeObjectURL(img.src); analyze(); };
    img.src = URL.createObjectURL(f);
    e.target.value = '';
  };


  /* ---------- RECEIPT ---------- */
  function receiptPaper() {
    const p = $('#receipt');
    p.replaceChildren();
    p.appendChild(el('div', 'r-head', '<b>' + RECEIPT.store + '</b><span>' + RECEIPT.address + '</span><span>' + RECEIPT.stamp + '</span>'));
    RECEIPT.lines.forEach((l, i) => {
      const row = el('div', 'r-line', '<span>' + l.raw + '</span><span>' + l.price + '</span>');
      row.dataset.i = i;
      p.appendChild(row);
    });
    p.appendChild(el('div', 'r-total', '<span>TOTAL</span><span>45.42</span>'));
    p.appendChild(el('div', 'r-foot', 'THANK YOU · SHOP LOCAL'));
    p.hidden = false;
  }

  function analyzeReceipt() {
    state.readTimers.forEach(clearTimeout);
    state.readTimers = [];
    $('#photo-empty').hidden = true;
    canvas.hidden = true;
    receiptPaper();
    $('#scanline').hidden = false;
    $('#scan-title').textContent = 'Reading receipt…';
    const sheet = $('#sheet');
    const total = RECEIPT.lines.length;
    const dark = $('#sim-dark').checked;
    sheet.classList.add('open');
    const counts = { good: 0, amber: 0, skip: 0 };
    const draw = (n) => {
      sheet.innerHTML = `<div class="handle"></div>
        <div class="reading"><strong>Reading receipt… ${n} of ${total} lines</strong><span>Hold steady</span></div>
        <div class="legend"><span><i class="dot leaf"></i>${counts.good} perishable</span><span><i class="dot amber"></i>${counts.amber} to confirm</span><span><i class="dot grey"></i>${counts.skip} skipped</span></div>`;
    };
    draw(0);
    if (dark) {
      $('#photo').classList.add('dim');
      $('#dark-chip').hidden = false;
      state.readTimers.push(setTimeout(() => { $('#scanline').hidden = true; darkSheet('receipt'); }, 1400));
      return;
    }
    RECEIPT.lines.forEach((l, i) => {
      state.readTimers.push(setTimeout(() => {
        const row = $('.r-line[data-i="' + i + '"]');
        const low = !l.skip && l.conf < 0.8;
        const kind = l.skip ? 'skip' : low ? 'amber' : 'good';
        counts[kind === 'skip' ? 'skip' : kind]++;
        row.classList.add('read', kind);
        draw(i + 1);
        if (i === total - 1) {
          $('#scanline').hidden = true;
          $('#scan-title').textContent = 'Receipt read';
          state.readTimers.push(setTimeout(() => {
            sheet.innerHTML = `<div class="handle"></div><h3>${counts.good + counts.amber} perishables found</h3>
              <p class="sheet-sub">${counts.amber} to confirm · ${counts.skip} lines skipped (pantry staples and non-food).</p>
              <button class="cta ink" id="to-review" type="button">Review items</button>`;
            $('#to-review').onclick = () => {
              state.receipt = RECEIPT.lines.filter((x) => !x.skip).map((x) => Object.assign({ confirmed: x.conf >= 0.8 }, x));
              go('review');
            };
          }, 500));
        }
      }, 450 + i * 260));
    });
  }

  function renderReview() {
    const ul = $('#review-list');
    ul.replaceChildren();
    state.receipt.forEach((l) => {
      const it = byId(l.id), f = freshness(it.days);
      const unsure = !l.confirmed;
      const li = el('li', 'rcard' + (unsure ? ' unsure' : ''));
      li.tabIndex = 0;
      li.innerHTML = `<div class="rtop"><code>${l.raw}</code><em>${unsure ? Math.round(l.conf * 100) + '% · confirm' : Math.round(l.conf * 100) + '% match'}</em></div>
        <div class="rmain"><span class="arrow">→</span><span class="rart"></span>
        <span class="rtext"><strong>${unsure ? l.name + '?' : l.name}</strong><small>${unsure ? 'Tap to confirm · Produce' : l.qty}</small></span>
        <span class="chip ${f.tone}">${f.label}</span></div>`;
      $('.rart', li).appendChild(art(l.id));
      const confirm = () => { if (!l.confirmed) { l.confirmed = true; l.conf = 1; renderReview(); } };
      li.onclick = confirm;
      li.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); confirm(); } };
      ul.appendChild(li);
    });
    const n = state.receipt.length;
    $('#review-title').textContent = 'Found ' + n + ' perishables';
    $('#review-add').textContent = 'Add ' + n + ' items to my kitchen';
    $('#review-note').textContent = '✓ Rice saved as pantry staple · paper towels skipped';
  }
  $('#review-add').onclick = () => {
    const open = state.receipt.find((l) => !l.confirmed);
    if (open) return toast('Tap the ' + open.name.toLowerCase() + ' card to confirm it first.');
    state.available = state.receipt.map((l) => l.id);
    state.index = 0;
    go('pick');
  };

  /* ---------- PICK ---------- */
  const PITCH = 86;
  const track = $('#track');

  function items() { return state.available.map(byId); }

  function renderPick() {
    track.replaceChildren();
    items().forEach((it, i) => {
      const b = el('button', 'item', '');
      b.type = 'button';
      b.setAttribute('aria-label', it.name);
      b.appendChild(art(it.id));
      b.onclick = () => { if (i === state.index) toggle(it.id); else setIndex(i); };
      track.appendChild(b);
    });
    renderStaples();
    setIndex(Math.min(state.index, items().length - 1), true);
    renderTray();
  }

  function setIndex(i, instant) {
    const n = items().length;
    state.index = Math.max(0, Math.min(n - 1, i));
    track.style.transition = instant ? 'none' : '';
    track.style.transform = 'translateX(' + (-state.index * PITCH) + 'px)';
    const it = items()[state.index];
    const hl = $('#highlight');
    hl.replaceChildren(art(it.id));
    $('#badge').hidden = !state.picks.includes(it.id);
    $$('.item', track).forEach((b, k) => b.classList.toggle('near', Math.abs(k - state.index) === 1));
  }

  function toggle(id) {
    const at = state.picks.indexOf(id);
    if (at >= 0) state.picks.splice(at, 1);
    else if (state.picks.length >= 4) return toast('Four picks is plenty. Tap one in the tray to swap it.');
    else state.picks.push(id);
    $('#badge').hidden = !state.picks.includes(items()[state.index].id);
    renderTray();
  }

  function renderTray() {
    const tray = $('#tray');
    tray.replaceChildren();
    for (let i = 0; i < 4; i++) {
      const id = state.picks[i];
      const s = el('button', 'slot' + (id ? ' full' : ''));
      s.type = 'button';
      if (id) { s.appendChild(art(id)); s.setAttribute('aria-label', 'Remove ' + byId(id).name); s.onclick = () => toggle(id); }
      else s.setAttribute('aria-label', 'Empty slot');
      tray.appendChild(s);
    }
  }

  function renderStaples() {
    const host = $('#staples');
    host.replaceChildren();
    STAPLES.forEach((s) => {
      const b = el('button', 'staple' + (state.staples.includes(s.id) ? ' on' : ''), s.name);
      b.type = 'button';
      b.onclick = () => {
        const at = state.staples.indexOf(s.id);
        if (at >= 0) state.staples.splice(at, 1);
        else if (state.staples.length >= 2) return toast('Up to two staples.');
        else state.staples.push(s.id);
        renderStaples();
      };
      host.appendChild(b);
    });
  }

  $('#prev').onclick = () => setIndex(state.index - 1);
  $('#next').onclick = () => setIndex(state.index + 1);
  $('#highlight').onclick = () => toggle(items()[state.index].id);
  $('#carousel').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') setIndex(state.index - 1);
    if (e.key === 'ArrowRight') setIndex(state.index + 1);
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(items()[state.index].id); }
  });
  // swipe / drag
  (function () {
    const c = $('#carousel');
    let x0 = null, moved = false;
    c.addEventListener('pointerdown', (e) => { x0 = e.clientX; moved = false; });
    c.addEventListener('pointermove', (e) => { if (x0 !== null && Math.abs(e.clientX - x0) > 8) moved = true; });
    c.addEventListener('pointerup', (e) => {
      if (x0 === null) return;
      const dx = e.clientX - x0; x0 = null;
      if (Math.abs(dx) > 30) setIndex(state.index + (dx < 0 ? 1 : -1));
    });
    c.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); } }, true);
  })();

  $('#see-recipes').onclick = () => {
    if (state.picks.length < 2) return toast('Pick at least two items first.');
    go('recipes');
  };

  /* ---------- RECIPES ---------- */
  function matchRecipes() {
    const picks = new Set(state.picks);
    const full = RECIPES.filter((r) => r.needs.every((n) => picks.has(n)));
    if (full.length) return { exact: true, list: full.sort((a, b) => a.time - b.time).slice(0, 3) };
    const scored = RECIPES.map((r) => ({ r, have: r.needs.filter((n) => picks.has(n)).length }))
      .filter((x) => x.have > 0).sort((a, b) => b.have / b.r.needs.length - a.have / a.r.needs.length).slice(0, 3);
    return { exact: false, list: scored.map((x) => x.r) };
  }

  function renderRecipes() {
    const { exact, list } = matchRecipes();
    const ul = $('#recipe-list');
    ul.replaceChildren();
    list.forEach((r) => {
      const missing = r.needs.filter((n) => !state.picks.includes(n)).map((n) => byId(n).name);
      const li = el('li', 'recipe');
      const b = el('button', '', '');
      b.type = 'button';
      b.appendChild(art(r.art));
      b.appendChild(el('span', 'rt', '<strong>' + r.title + '</strong>' + (missing.length ? '<small>Missing: ' + missing.join(', ') + '</small>' : '<small>Uses only your picks</small>')));
      b.appendChild(el('span', 'time', r.time + ' min'));
      b.onclick = () => { state.recipe = r; go('detail'); };
      li.appendChild(b);
      ul.appendChild(li);
    });
    const exp = state.picks.filter((id) => byId(id).days <= 2).length;
    $('#recipes-note').textContent = list.length
      ? (exact ? 'Rescues ' + exp + ' expiring item' + (exp === 1 ? '' : 's') : 'No exact match. Showing the closest recipes.')
      : 'Nothing matches yet. Go back and pick more items.';
  }

  /* ---------- DETAIL ---------- */
  const fmt = (s) => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');

  function renderDetail() {
    const r = state.recipe;
    stopTimer();
    $('#detail-art').replaceChildren(art(r.art));
    $('#detail-title').textContent = r.title;
    const exp = r.needs.filter((id) => byId(id).days <= 2).length;
    const st = $('#detail-stats');
    st.replaceChildren();
    [[r.time, 'min'], [2, 'servings'], [exp, 'expiring']].forEach(([n, l]) => st.appendChild(el('div', 'stat', '<b>' + n + '</b><span>' + l + '</span>')));
    const staples = (state.staples.length ? r.staples.filter((s) => state.staples.includes(s)) : r.staples)
      .map((id) => STAPLES.find((s) => s.id === id).name).join(', ');
    $('#detail-table').innerHTML =
      '<li><span>From your fridge</span><b>' + r.needs.map((n) => byId(n).name).join(', ') + '</b></li>' +
      '<li><span>Staples</span><b>' + (staples || 'None') + '</b></li>' +
      '<li><span>Steps</span><b>' + r.steps.length + ' steps · about ' + r.time + ' min</b></li>';
    $('#detail-steps').innerHTML = r.steps.map((s) => '<li><label><input type="checkbox" /> <span>' + s + '</span></label></li>').join('');
    state.timer.left = r.time * 60;
    $('#btn-cook').textContent = 'Start cooking · ' + fmt(state.timer.left);
  }

  function stopTimer() {
    clearInterval(state.timer.handle);
    state.timer.running = false;
  }
  $('#btn-cook').onclick = () => {
    const b = $('#btn-cook'), t = state.timer;
    if (t.running) { stopTimer(); b.textContent = 'Resume · ' + fmt(t.left); return; }
    t.running = true;
    b.textContent = 'Cooking · ' + fmt(t.left);
    t.handle = setInterval(() => {
      t.left -= 1;
      b.textContent = 'Cooking · ' + fmt(Math.max(t.left, 0));
      if (t.left <= 0) { stopTimer(); b.textContent = 'Done. Enjoy!'; toast('Dinner is ready.'); }
    }, 1000);
  };


  /* ---------- MENU ---------- */
  const menu = $('#menu'), scrim = $('#scrim');
  function openMenu(open) {
    menu.classList.toggle('open', open);
    menu.setAttribute('aria-hidden', String(!open));
    scrim.hidden = false;
    requestAnimationFrame(() => scrim.classList.toggle('show', open));
    if (!open) setTimeout(() => { if (!menu.classList.contains('open')) scrim.hidden = true; }, 300);
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-menu]')) openMenu(true);
    else if (e.target.closest('#menu-close') || e.target === scrim) openMenu(false);
    else if (e.target.closest('#menu [data-go]')) openMenu(false);
  });
  // keep the menu checkboxes and the desktop simulator in sync
  [['#menu-dark', '#sim-dark'], ['#menu-few', '#sim-few']].forEach(([m, s]) => {
    $(m).addEventListener('change', () => { $(s).checked = $(m).checked; });
    $(s).addEventListener('change', () => { $(m).checked = $(s).checked; });
  });
  $('#menu-restart').onclick = () => { openMenu(false); restart(); };

  /* ---------- restart + fit-to-screen ---------- */
  function restart() {
    stopTimer();
    state.picks = []; state.staples = []; state.index = 0; state.recipe = null; state.available = CATALOG.map((c) => c.id);
    ['#sim-dark', '#sim-few', '#menu-dark', '#menu-few'].forEach((s) => { $(s).checked = false; });
    state.scanMode = 'fridge'; state.receipt = [];
    setMode('fridge');
    app.dataset.screen = 'home'; state.screen = '';
    go('home');
    $$('.screen').forEach((s) => s.classList.toggle('active', s.id === 'screen-home'));
  }
  $('#btn-restart').onclick = restart;

  function fit() {
    const phone = $('#phone');
    const narrow = window.innerWidth < 760;
    document.body.classList.toggle('narrow', narrow);
    if (narrow) {
      // Mobile first: the app fills the real screen at 1:1, no scaling.
      phone.style.removeProperty('--s');
      phone.style.width = '';
      phone.style.height = '';
      return;
    }
    const W = 390, H = 844;
    const s = Math.min(1, (window.innerHeight - 48) / H);
    phone.style.setProperty('--s', s);
    phone.style.width = W * s + 'px';
    phone.style.height = H * s + 'px';
  }
  window.addEventListener('resize', fit);

  setupHome();
  fit();
  $('#screen-home').classList.add('active');
})();
