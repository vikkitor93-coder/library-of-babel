// =====================================================================
// The rule board beside the clock, in every rest area alike. What stands on it is written by the site owner (the store: servers/share,
// "rule board") and comes with the answer that the page asks for once a visit anyway (found.js). Nothing written: bare marble.
// The text is drawn as text only, into one picture that all boards share, and only when it changes. It is kept on the device for the next visit.
//   BabelRuleBoard.take(rule)     what the store said: { h: heading, l: [lines] }, or nothing for a blank board. Anything else changes nothing
//   BabelRuleBoard.now()          what stands on the board, or null
//   BabelRuleBoard.paint(c, v)    draws v on a canvas as it would hang (the owner's desk)
// =====================================================================
const BabelRuleBoard = window.BabelRuleBoard = (function () {
  'use strict';
  const HEAD = 30, LINE = 40, LINES = 10, W = 878, H = 1090;   // the limits are the store's; W, H: millimetres of the board
  const OWN = /^[ -~\u2013\u2018\u2019\u201c\u201d\u2026\u00b7\u00b0\u00d7]*$/, OTHER = 'Georgia, "Times New Roman", "Noto Serif", serif';   // letters the engraved face does not have: then the whole board is in one other face
  const BAD = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Zl}\p{Zp}]/u, text = (s, max) => typeof s === 'string' && s.length <= max * 4 && [...s].length <= max && !BAD.test(s);
  const clean = x => x && typeof x === 'object' && text(x.h, HEAD) && Array.isArray(x.l) && x.l.length <= LINES && x.l.every(s => text(s, LINE)) && (x.h.trim() || x.l.some(s => s.trim())) ? { h: x.h.trim(), l: x.l.map(s => s.trim()).filter(Boolean) } : null;
  let cur = clean(LS.get('ruleboard', null)), key = JSON.stringify(cur), fake = false, fading = 0;
  const side = () => (cur ? 1024 : 512); TEXSIZE.rules = [side(), side()];

  // ---------- the letters: as large as they fit ----------
  // rows of s no wider than wide; a word too long for a row is cut (cut: true)
  function wrap(g, s, wide) {
    const rows = []; let row = '', cut = false;
    for (let w of s.split(/\s+/)) {
      if (row && g.measureText(row + ' ' + w).width <= wide) { row += ' ' + w; continue; }
      if (row) rows.push(row);
      while (g.measureText(w).width > wide) { const c = [...w]; let n = c.length - 1; while (n > 1 && g.measureText(c.slice(0, n).join('')).width > wide) n--; if (n < 1 || c.length < 2) break; rows.push(c.slice(0, n).join('')); w = c.slice(n).join(''); cut = true; }
      row = w;
    }
    if (row) rows.push(row); return { rows, cut };
  }
  function lay(g, v) { // [text, x, y, size, weight, spacing, align, face] for engrave(), and where the line under the heading goes
    const face = OWN.test(v.h + v.l.join('')) ? ROMAN : OTHER, L = [], X = 84, wide = W - 2 * X, font = (fs, wt) => { g.font = `${wt} ${fs}px ${face}`; }; let top = 110, rule = 0;
    if (v.h) {
      let fs = 80, r; for (; fs > 24; fs -= 2) { font(fs, 700); r = wrap(g, v.h, 730); if (!r.cut && r.rows.length <= (fs > 58 ? 1 : 2)) break; }
      r.rows.forEach((s, i) => L.push([s, W / 2, 150 + i * fs * 1.16, fs, 700, 0, 'center', face])); rule = 204 + (r.rows.length - 1) * fs * 1.16; top = rule + 36;
    }
    if (v.l.length) {
      const num = v.l.map(s => /^(\d{1,2}[.)])\s+(.+)$/.exec(s)), listed = num.some(Boolean), room = H - 80 - top; let fs = 60, all, tall;
      for (; ; fs -= 2) {
        font(fs, 600); const ind = listed ? Math.max(...num.map(m => m ? g.measureText(m[1]).width : 0)) + fs * 0.42 : 0; let cut = false;
        all = v.l.map((s, i) => { const r = wrap(g, num[i] ? num[i][2] : s, wide - (num[i] ? ind : 0)); cut = cut || r.cut; return { n: num[i] && num[i][1], ind: num[i] ? ind : 0, rows: r.rows }; });
        tall = all.reduce((a, r) => a + r.rows.length * fs * 1.3, 0) + (all.length - 1) * fs * 0.55; if (tall <= room && (!cut || fs <= 36) || fs <= 14) break;
      }
      let y = top + Math.max(0, room - tall) / 2 + fs * 0.98;
      for (const r of all) { if (r.n) L.push([r.n, X, y, fs, 600, 0, 'left', face]); for (const s of r.rows) { L.push([s, listed ? X + r.ind : W / 2, y, fs, 600, 0, listed ? 'left' : 'center', face]); y += fs * 1.3; } y += fs * 0.55; }
      lay.last = { fs, end: y - fs * 1.85, room: top + room };
    }
    return { L, rule };
  }
  function draw(g, w, h, v) {
    faceMM(g, w, h, W, H, () => {
      faceMarble(g, W, H, 0.31, 0.12); if (!v) return; const { L, rule } = lay(g, v);
      if (rule && v.l.length) groove(g, [[W * 0.14, rule], [W * 0.86, rule]], 3); if (L.length) engrave(g, L, W, H);
    });
  }
  FACES.rules = (g, w, h) => draw(g, w, h, cur);

  // ---------- on the wall ----------
  // the kept picture of a view that stands still, and the picture of the other side of the chasm, are made again
  const seen = () => { TX.rules.t.image = pixelsOf(TX.rules.c); TX.rules.t.needsUpdate = true; STILL.kept = false; STILL.dyn = ''; FAR.restMin = -1; };
  function hang() {
    clearTimeout(fading); TEXSIZE.rules = [side(), side()]; const x = TX.rules; if (!x) return; const c = x.c, g = c.getContext('2d'), n = side();
    const near = scene3 && !FP.on && !LOB.on && document.visibilityState === 'visible' && Math.abs(st.x - 0.8) < 9;   // somebody may be looking: letters come in softly, in a few steps
    if (!near) { c.width = c.height = n; draw(g, n, n, cur); seen(); return; }
    const old = document.createElement('canvas'), neu = document.createElement('canvas'); old.width = old.height = neu.width = neu.height = 1024;
    keptPen(old).drawImage(c, 0, 0, 1024, 1024); draw(keptPen(neu), 1024, 1024, cur); c.width = c.height = 1024; let k = 0;
    (function step() { k++; g.globalAlpha = 1; g.drawImage(old, 0, 0); g.globalAlpha = k / 6; g.drawImage(neu, 0, 0); g.globalAlpha = 1; seen(); if (k < 6) fading = setTimeout(step, 110); })();
  }
  // ---------- in the menu: the same words, and no such card while the board is empty ----------
  function card() {
    const say = $('mnSayAbout'); if (say) say.textContent = cur ? 'Rules, order, sizes' : 'Order, sizes, credits';   // (rules are named only while a text hangs on the board)
    const box = $('ruleCard'); if (!box) return; box.classList.toggle('hidden', !cur); const t = $('ruleText'); t.textContent = ''; if (!cur) return;
    if (cur.h) { const b = document.createElement('b'); b.textContent = cur.h; t.appendChild(b); }
    for (const s of cur.l) { const p = document.createElement('p'); p.className = 'small'; p.dir = 'auto'; p.textContent = s; t.appendChild(p); }
  }
  function set(v) { const k = JSON.stringify(v); if (k === key) return; cur = v; key = k; card(); hang(); if (LEDG.open > 0) ledRefresh(LD_PAGES.indexOf('notes')); }
  let real = cur;
  function take(x) { const v = x == null ? null : clean(x); if (x != null && !v) return false; real = v; LS.set('ruleboard', v); if (!fake) set(v); return true; }
  const words = () => (cur ? [cur.h].concat(cur.l).filter(Boolean).join('\n') : '');
  card();
  const api = { take, now: () => cur, words, lay: (g, v) => { lay(g, v); return lay.last; }, limits: { head: HEAD, line: LINE, lines: LINES }, paint(c, v) { c.width = 512; c.height = 636; const k = clean(v); draw(c.getContext('2d'), c.width, c.height, k); c.dataset.text = k ? '1' : '0'; } };
  /*@dev*/
  {
    const say = { sample: { h: 'The House Rules', l: ['1. Wipe your feet', '2. Shut the door', '3. A made-up rule for the test', '4. Hang up your hat', '5. Be kind to the others'] },
      few: { h: 'Welcome', l: ['Stay as long as you like'] }, full: { h: 'A heading of thirty characters', l: Array.from({ length: 10 }, (_, i) => ((i + 1) + '. A line that is forty characters long, all').slice(0, 40)) },
      other: { h: '\u00dea\u00f0 er b\u00f3k', l: ['\u00c6j, \u00fe\u00f6gn og r\u00f3', '\u0422\u0438\u0448\u0438\u043d\u0430', '\u9759\u304b\u306b', '\u0397\u03c3\u03c5\u03c7\u03af\u03b1', '<b>not bold</b> & plain'] } };
    api.show = k => { fake = k !== 'real'; set(k === 'real' ? real : clean(say[k])); toast(k === 'real' ? 'The board shows the real text again.' : 'The board shows a made-up text (in this page only).', 3000); }; api.samples = say;
    // for the tests: how dark the darkest letters of the hung picture are, its size, and what the ledger writes
    api.peek = () => { const x = TX.rules, n = x && x.c.width, d = x && x.c.getContext('2d').getImageData(0, 0, n, n).data; let dark = 0; if (x) for (let i = 0; i < d.length; i += 4) if (d[i] < 90) dark++; return { n: n || 0, dark, words: api.words() }; };
    api.ledger = on => { const g = document.createElement('canvas').getContext('2d'), out = [], f = g.fillText; g.fillText = function (s) { out.push(s); return f.apply(g, arguments); }; const was = LEDG.rules; LEDG.rules = on; LDP.notes(g, { hot: [], k: 1, min: 99, page: 9 }); LEDG.rules = was; return out; };
    const body = $('dev') && $('dev').querySelector('.sh-body');
    if (body) { const c = document.createElement('div'); c.className = 'card'; c.id = 'dRules'; c.innerHTML = '<b>Rule board</b><div class="row">' + [['sample', 'Sample text'], ['few', 'Two lines'], ['full', 'Full'], ['other', 'Other letters'], ['blank', 'Blank'], ['real', 'The real one']].map(m => `<button type="button" data-m="${m[0]}">${m[1]}</button>`).join('') + '</div><p class="small">In this page only. The real text is written on the owner\'s desk.</p>'; body.appendChild(c); c.onclick = e => { const m = e.target.closest('[data-m]'); if (m) api.show(m.dataset.m); }; }
  }
  /*@/dev*/
  return api;
})();
