// =====================================================================
// What the photo screen and the GIF screen share: a preview that keeps its size, settings in tabs that never need scrolling, the size in pages
// (a list, or one's own with - and +), and the placing of the picture: only in Position mode does a finger move it, with the picture itself as a ghost,
// the frame of the pages, lines at the middle and the thirds, and an Undo.
// =====================================================================
const BabelStage = (() => {
  const LP = BabelLetters, PC = BM.COLS, PL = BM.LINES, MOST = 20;   // MOST: pages each way
  const PRESETS = [[1, 1], [2, 2], [3, 3], [4, 4], [5, 5], [9, 9], [20, 20]], WIDE = [[2, 1], [3, 1], [3, 2], [4, 3], [6, 3], [8, 5], [16, 9]], TALL = [[1, 2], [1, 3], [2, 3], [3, 4], [3, 6], [5, 8], [9, 16]];
  const plural = (n, w) => BM.fmtInt(n) + ' ' + w + (n === 1 ? '' : 's');

  // ---------- tabs: all panels lie on one another, so the tallest sets the height and nothing jumps. The tab that is open, tapped again, closes: more room for the picture ----------
  function tabs(root, change) { // root holds [data-tab] buttons and [data-pane] panels
    let on = ''; const set = id => { on = id; root.dataset.open = id; root.querySelectorAll('[data-tab]').forEach(b => { const me = b.dataset.tab === id; b.classList.toggle('on', me); b.setAttribute('aria-selected', me); }); root.querySelectorAll('[data-pane]').forEach(p => p.classList.toggle('off', p.dataset.pane !== id)); root.classList.toggle('shut', !id); if (change) change(id); };
    root.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => set(on === b.dataset.tab ? '' : b.dataset.tab); }); return { set, get on() { return on; } };
  }
  const tabRow = list => '<div class="lp-tabs" role="tablist">' + list.map(([id, name]) => `<button type="button" role="tab" data-tab="${id}">${name}</button>`).join('') + '</div>';
  // a number with - and + (no keyboard needed), which can be typed as well
  const step = (id, name, max) => `<div class="lp-step"><span>${name}</span><button type="button" id="${id}Less" aria-label="${name}: one less">&minus;</button><input id="${id}" type="number" inputmode="numeric" min="1" max="${max || ''}" aria-label="${name}"><button type="button" id="${id}More" aria-label="${name}: one more">+</button></div>`;
  function stepper(id, get, set, range) {
    const inp = $(id), show = () => { if (document.activeElement !== inp) inp.value = get(); const [a, b] = range(); $(id + 'Less').disabled = get() <= a; $(id + 'More').disabled = get() >= b; }, put = v => { const [a, b] = range(); v = Math.round(v); if (v >= a) set(Math.min(b, v)); };
    let t = 0, n = 0; const hold = d => { put(get() + d); n++; t = setTimeout(() => hold(d), n < 2 ? 420 : 90); }, stop = () => { clearTimeout(t); n = 0; };
    for (const [b, d] of [[$(id + 'Less'), -1], [$(id + 'More'), 1]]) { b.addEventListener('pointerdown', e => { if (e.button) return; stop(); hold(d); }); for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, stop); b.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); put(get() + d); } }); b.addEventListener('click', e => { if (e.detail === 0) put(get() + d); }); }
    inp.addEventListener('focus', () => { try { inp.select(); } catch (e) { } }); inp.addEventListener('input', () => { if (inp.value) put(+inp.value); }); inp.addEventListener('change', () => { if (inp.value) put(+inp.value); inp.value = get(); }); inp.addEventListener('blur', () => { inp.value = get(); }); inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
    return show;
  }

  // ---------- the size. o: { id, get() -> [w, h], set(w, h), match() -> [w, h] or null, note(w, h) -> more words for a size, brief(w, h) -> the few that the closed box has, ok(w, h) } ----------
  const sizeHTML = id => `<select id="${id}Size" aria-label="Size in pages"></select><div class="lp-own" id="${id}Cust">${step(id + 'W', 'Wide', MOST)}${step(id + 'H', 'High', MOST)}</div><p class="lp-says" id="${id}Says" role="status"></p>`;
  function sizer(o) {
    const pick = $(o.id + 'Size'); let own = false, html = '', was = '';
    const says = (w, h) => (o.note ? '' : plural(w * h, 'page') + ', ') + BM.fmtInt(w * PC) + ' x ' + BM.fmtInt(h * PL) + ' letters' + (o.note ? ', ' + o.note(w, h) : ''), ok = (w, h) => !o.ok || o.ok(w, h);
    const set = (w, h) => { o.set(w, h); show(); };
    const W = stepper(o.id + 'W', () => o.get()[0], v => set(v, o.get()[1]), () => [1, MOST]), H = stepper(o.id + 'H', () => o.get()[1], v => set(o.get()[0], v), () => [1, MOST]);
    function show() {
      const [w, h] = o.get(), m = o.match && o.match(), now = [w, h, m, own, o.note && o.note(9, 9)].join(); if (now === was) return;
      const all = [...PRESETS, ...WIDE, ...TALL], known = all.some(q => q[0] === w && q[1] === h), fits = m && m[0] === w && m[1] === h; if (!known && !fits) own = true; const value = own ? 'own' : fits ? 'match' : w + 'x' + h;
      // the list says all about every size; the one that is chosen is short, because it is what the closed box shows, and the details stand under the box
      const brief = (a, b) => a + ' x ' + b + (a * b === 1 ? ' page' : ' pages') + (o.brief ? ', ' + o.brief(a, b) : ''), row = ([a, b]) => { const v = a + 'x' + b; return `<option value="${v}"${ok(a, b) ? '' : ' disabled'}>${v === value ? brief(a, b) : a + ' x ' + b + ': ' + says(a, b)}</option>`; };
      const next = (m ? `<option value="match">${value === 'match' ? 'Picture\u2019s shape: ' + brief(m[0], m[1]) : 'Match the picture\u2019s shape, ' + m[0] + ' x ' + m[1] + ': ' + says(m[0], m[1])}</option>` : '') + '<option value="own">' + (own ? 'Custom: ' + brief(w, h) : 'Custom: your own width and height') + '</option><optgroup label="Square">' + PRESETS.map(row).join('') + '</optgroup><optgroup label="Wide">' + WIDE.map(row).join('') + '</optgroup><optgroup label="Tall">' + TALL.map(row).join('') + '</optgroup>';
      if (next !== html) pick.innerHTML = html = next;
      pick.value = value; $(o.id + 'Cust').classList.toggle('off', !own); W(); H(); $(o.id + 'Says').textContent = says(w, h) + '. More pages give a finer picture in smaller letters.'; $(o.id + 'Says').classList.toggle('one', own); was = [w, h, m, own, o.note && o.note(9, 9)].join();
    }
    pick.onchange = () => { const v = pick.value; own = v === 'own'; was = ''; if (v === 'match') { const m = o.match(); if (m) set(m[0], m[1]); } else if (!own) set(...v.split('x').map(Number)); show(); };
    return { show, get own() { return own; }, set own(v) { own = v; was = ''; } };
  }

  // ---------- placing the picture. o: { pos: { zoom, x, y, fill, turn, quarter, mirror, shape }, grid() -> [nx, ny], pic() -> a canvas or null, changed(quick), view } ----------
  function mover(o) {
    const back = []; let on = false, from = null, moving = 0, snap = [0, 0], wheelT = 0; const pos = o.pos, SNAP = 8;
    const lay = p => { const c = o.pic(), [nx, ny] = o.grid(); return c && LP.lay(c.width, c.height, Object.assign({ nx, ny }, p || pos)); };
    const keep = () => { back.push(JSON.stringify(pos)); if (back.length > 60) back.shift(); }, V = () => o.view(), done = () => { moving = 0; snap = [0, 0]; V().over(); if (o.settled) o.settled(); };
    // the size the picture takes on the pages, turned as it is, in dots
    function span(p) { const c = o.pic(), L = lay(p), xs = [], ys = [], [a, b, c1, d, e, f] = L.to; for (const [x, y] of [[0, 0], [c.width, 0], [0, c.height], [c.width, c.height]]) { xs.push(a * x + c1 * y + e); ys.push(b * x + d * y + f); } return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; }
    function gently(p) { // the middle on the middle or on a third, an edge on the edge of the pages: held for the last few pixels
      const [nx, ny] = o.grid(), s = span(p), k = V().k, out = [0, 0]; [[s[0], s[1], nx * 640, 'x'], [s[2], s[3], ny * 640, 'y']].forEach(([a, b, W, ax], i) => { let best = null; for (const [at, to, line] of [[(a + b) / 2, W / 2, 0.5], [a, 0, 1e-3], [b, W, 1], [(a + b) / 2, W / 3, 1 / 3], [(a + b) / 2, W * 2 / 3, 2 / 3]]) { const d = (to - at) * k; if (Math.abs(d) < SNAP && (!best || Math.abs(d) < Math.abs(best[0]) - 0.5)) best = [d, line]; } if (best) { p[ax] += best[0] / k / W; out[i] = best[1]; } }); snap = out; return p;
    }
    const near = p => { p.x = Math.max(-3, Math.min(3, p.x)); p.y = Math.max(-3, Math.min(3, p.y)); return p; };
    const api = {
      get on() { return on; }, set on(v) { on = !!v; moving = 0; if (V()) { V().refit(); } }, get moving() { return !!moving; }, get snap() { return snap; }, get undos() { return back.length; }, lay, keep,
      margin: () => on ? 0.16 : 0, mine: () => on && !!o.pic(),
      down: (d, p) => { from = { p, x: pos.x, y: pos.y, kept: false }; },
      move: (d, p) => { if (!from) return; if (!from.kept) { keep(); from.kept = true; } moving = 1; const [nx, ny] = o.grid(), k = V().k; Object.assign(pos, near(gently(Object.assign({}, pos, { x: from.x + (p.x - from.p.x) / k / (nx * 640), y: from.y + (p.y - from.p.y) / k / (ny * 640) })))); V().over(); o.changed(true); },
      up: () => { const was = from; from = null; if (was && was.kept) done(); }, cancel: () => { from = null; moving = 0; },
      pinch: (f, x, y, dx, dy) => { if (!on || !o.pic()) return false; if (!moving) { keep(); moving = 2; } const [nx, ny] = o.grid(), v = V(), fx = (x - v.x) / v.k / (nx * 640), fy = (y - v.y) / v.k / (ny * 640), z = Math.max(0.2, Math.min(8, pos.zoom * f)), q = z / pos.zoom; near(Object.assign(pos, { zoom: z, x: fx - 0.5 - (fx - 0.5 - pos.x) * q + dx / v.k / (nx * 640), y: fy - 0.5 - (fy - 0.5 - pos.y) * q + dy / v.k / (ny * 640) })); snap = [0, 0]; v.over(); o.changed(true); return true; },
      pinched: wheel => { clearTimeout(wheelT); if (wheel) wheelT = setTimeout(done, 350); else done(); },
      put: p => { keep(); Object.assign(pos, p); o.changed(); V().over(); }, slide: (k, v) => { if (!moving) keep(); moving = 3; pos[k] = v; clearTimeout(wheelT); wheelT = setTimeout(done, 500); V().over(); o.changed(true); },
      undo: () => { const p = back.pop(); if (!p) return; Object.assign(pos, JSON.parse(p)); o.changed(); V().over(); }, clear: () => { back.length = 0; },
      // on top of the letters: what lies outside the pages, always while placing; the whole picture, the frame and the lines, while it moves
      over: (g, v) => {
        if (!on) return; const c = o.pic(); if (!c) return; const [nx, ny] = o.grid(), W = nx * 640 * v.k, H = ny * 640 * v.k, d = window.devicePixelRatio || 1, m = lay().to, w = v.cv.clientWidth, h = v.cv.clientHeight;
        const ghost = (alpha, rule) => { g.save(); g.beginPath(); if (rule) g.rect(0, 0, w, h); g.rect(v.x, v.y, W, H); g.clip('evenodd'); g.globalAlpha = alpha; g.transform(m[0] * v.k, m[1] * v.k, m[2] * v.k, m[3] * v.k, m[4] * v.k + v.x, m[5] * v.k + v.y); g.drawImage(c, 0, 0); g.restore(); };
        ghost(moving ? 0.6 : 0.35, true); if (moving) ghost(0.3, false);
        if (moving) { // the lines: the ones that hold the picture are drawn full
          for (const f of [1 / 3, 0.5, 2 / 3]) for (const ax of [0, 1]) { const hit = Math.abs(snap[ax] - f) < 1e-6; g.strokeStyle = hit ? '#d2151a' : f === 0.5 ? 'rgba(110,26,28,.6)' : 'rgba(110,26,28,.34)'; g.lineWidth = hit ? 2 : 1; g.setLineDash(hit ? [] : [5, 4]); g.beginPath(); if (ax === 0) { g.moveTo(v.x + W * f, v.y); g.lineTo(v.x + W * f, v.y + H); } else { g.moveTo(v.x, v.y + H * f); g.lineTo(v.x + W, v.y + H * f); } g.stroke(); }
          g.setLineDash([]); g.strokeStyle = 'rgba(28,20,10,.8)'; g.lineWidth = 1; g.beginPath(); const s = span(); g.strokeRect(s[0] * v.k + v.x, s[2] * v.k + v.y, (s[1] - s[0]) * v.k, (s[3] - s[2]) * v.k);
          g.strokeStyle = '#d2151a'; g.lineWidth = 2; for (const ax of [0, 1]) if (snap[ax] && (snap[ax] < 0.01 || snap[ax] === 1)) { g.beginPath(); const t = snap[ax] === 1 ? 1 : 0; if (ax === 0) { g.moveTo(v.x + W * t, v.y); g.lineTo(v.x + W * t, v.y + H); } else { g.moveTo(v.x, v.y + H * t); g.lineTo(v.x + W, v.y + H * t); } g.stroke(); }
        }
        g.strokeStyle = '#6e1a1c'; g.lineWidth = 2; g.strokeRect(v.x - 1, v.y - 1, W + 2, H + 2);
      }
    };
    return api;
  }

  // ---------- the ink of the picture views, wherever it is asked for: a list with the three strengths ----------
  const inkSel = id => `<select id="${id}" class="lp-ink" aria-label="Ink: how thick the letters are printed in the picture views">${LP.INKS.map(n => `<option value="${n}">${n} ink</option>`).join('')}</select>`;
  $('rLevels').querySelector('.ac').insertAdjacentHTML('beforeend', inkSel('wbInk'));   // the Whole book view
  function inkTick() { document.querySelectorAll('.lp-ink').forEach(s => { s.value = LP.ink; }); }
  document.addEventListener('change', e => { if (e.target.classList && e.target.classList.contains('lp-ink')) LP.setInk(e.target.value); }); LP.watchers.add(inkTick); inkTick();

  // ---------- the look, one setting at a time: a list of them, a slider, its number and Reset. list: [[key, name, from, to, step]] ----------
  const tuneHTML = (id, list) => `<div class="lp-row lp-tune"><select id="${id}Which" aria-label="Which setting">${list.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select><input type="range" id="${id}Range"><output id="${id}Num"></output><button type="button" id="${id}Reset" aria-label="Back to what the look has">Reset</button></div>`;
  function tuner(id, list, get, set, reset) {
    const sel = $(id + 'Which'), r = $(id + 'Range'), show = () => { const [k, n, a, b, s] = list.find(q => q[0] === sel.value); r.min = a; r.max = b; r.step = s; r.value = get(k); r.setAttribute('aria-label', n); $(id + 'Num').textContent = s >= 1 ? String(Math.round(get(k))) : Number(get(k)).toFixed(2); };
    sel.onchange = show; r.addEventListener('input', () => { set(sel.value, +r.value); show(); }); $(id + 'Reset').onclick = () => { reset(sel.value); show(); }; return { show, pick: k => { sel.value = k; show(); } };
  }

  // ---------- a keyboard on the screen: while something is typed only the picture and the row it is typed in stay. Chrome leaves the page as high as it was and covers its lower half (visualViewport tells), other browsers make the page lower ----------
  function typing(sheet) {
    const vv = window.visualViewport, typed = e => e && e.matches && e.matches('input[type=number],input[type=text]'), fit = () => { const low = !!(sheet.classList.contains('typing') && vv && vv.height < innerHeight - 80); sheet.classList.toggle('low', low); sheet.style.height = low ? vv.height + 'px' : ''; sheet.style.bottom = low ? 'auto' : ''; sheet.style.top = low ? vv.offsetTop + 'px' : ''; };
    sheet.addEventListener('focusin', e => { if (typed(e.target)) { sheet.classList.add('typing'); fit(); } }); sheet.addEventListener('focusout', () => setTimeout(() => { if (!sheet.contains(document.activeElement) || !typed(document.activeElement)) { sheet.classList.remove('typing'); fit(); } }, 0));
    if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
  }
  /*@dev*/
  // dev mode: how long the last picture took to make and to draw, and by what, in the corner of the preview
  function readout(g, v, more) { if (typeof devOn === 'undefined' || !devOn) return; const s = LP.stats, t = 'made ' + s.make.toFixed(1) + ' ms, drawn ' + s.draw.toFixed(1) + ' ms by ' + (s.by === 'chip' ? 'the chip' : 'hand') + ', letter ' + v.letters.toFixed(1) + ' px' + (more ? ', ' + more : ''); g.font = '11px Oswald,sans-serif'; const w = g.measureText(t).width; g.fillStyle = 'rgba(18,17,16,.82)'; g.fillRect(3, 3, w + 10, 17); g.fillStyle = '#f4eedf'; g.textBaseline = 'middle'; g.fillText(t, 8, 12); g.textBaseline = 'alphabetic'; }
  /*@/dev*/
  // The lists of these screens open large, in the page itself: beside the picture they fill what is free under the settings, else they lie over all above the buttons
  function lists(sheet) {
    let box = null, of = null;
    const shut = focus => { if (!box) return; box.remove(); box = null; if (focus) of.focus(); };
    function open(sel) {
      shut(); of = sel; box = document.createElement('div'); box.className = 'lp-list'; box.setAttribute('role', 'listbox'); box.setAttribute('aria-label', sel.getAttribute('aria-label') || '');
      for (const o of sel.options) { const b = document.createElement('button'), me = o.value === sel.value; b.type = 'button'; b.setAttribute('role', 'option'); b.setAttribute('aria-selected', me); b.textContent = o.text; if (me) b.className = 'on'; b.disabled = o.disabled;
        b.onclick = () => { shut(true); if (sel.value !== o.value) { sel.value = o.value; for (const k of ['input', 'change']) sel.dispatchEvent(new Event(k, { bubbles: true })); } }; box.appendChild(b); }
      sheet.appendChild(box);
      const all = sheet.getBoundingClientRect(), main = sheet.querySelector('.lp-main').getBoundingClientRect(), side = sheet.querySelector('.lp-side').getBoundingClientRect(), row = sel.closest('.lp-row').getBoundingClientRect(), bar = sheet.querySelector('.lp-bar').getBoundingClientRect();
      const free = bar.top - row.bottom >= 160, top = free ? row.bottom + 4 : main.top, left = side.left, width = side.width;
      Object.assign(box.style, { left: left - all.left - sheet.clientLeft + 'px', width: width + 'px', top: top - all.top - sheet.clientTop + 'px', height: bar.top - 4 - top + 'px' });
      const on = box.querySelector('.on') || box.firstChild; if (on) { on.focus(); on.scrollIntoView({ block: 'nearest' }); }
    }
    const list = e => e.target.tagName === 'SELECT' && e.target.closest('.lp-main') ? e.target : null;
    sheet.addEventListener('mousedown', e => { const s = list(e); if (s) { e.preventDefault(); s.focus(); open(s); } });
    sheet.addEventListener('keydown', e => {
      const s = list(e); if (s && ['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); e.stopPropagation(); open(s); return; }
      if (!box || !box.contains(e.target)) return; e.stopPropagation();
      const all = [...box.children], k = all.indexOf(e.target), to = { ArrowDown: k + 1, ArrowUp: k - 1, Home: 0, End: all.length - 1 }[e.key];
      if (to !== undefined) { e.preventDefault(); const b = all[Math.max(0, Math.min(all.length - 1, to))]; b.focus(); } else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); shut(true); }
    });
    document.addEventListener('pointerdown', e => { if (box && !box.contains(e.target)) shut(); }, true);
    window.addEventListener('resize', () => shut());
    new MutationObserver(() => { if (sheet.classList.contains('hidden')) shut(); }).observe(sheet, { attributes: true, attributeFilter: ['class'] });
  }
  return { zoomWord: window.matchMedia && matchMedia('(hover:hover) and (pointer:fine)').matches ? 'turn the wheel' : 'pinch', tabs, tabRow, step, stepper, sizer, sizeHTML, mover, inkSel, inkTick, tuneHTML, tuner, typing, lists, plural, MOST, /*@dev*/ readout, /*@/dev*/ };
})();
window.BabelStage = BabelStage;
