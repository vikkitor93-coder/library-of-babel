// =====================================================================
// What is written in the ledger (ledger.js): one function per page. Page units: 300 across, about 440 down; ink only
// (the canvas multiplies with the lit paper under it). Handwriting is Caveat ('Slip'), print is Xanh Mono, stamps Oswald.
// P.hot collects what a tap or a drag does: { x, y, w, h, fn(u, v) } or { ..., drag(u, v) -> { move(u, v), up(u, v, moved) -> true if done } }.
// =====================================================================
const LDI = { ink: '#2b231c', red: '#962a22', stamp: '#97302a', blue: 'rgba(64,92,132,.25)', pencil: '#6c5f51', soft: 'rgba(43,35,28,.62)' };
const LDF = { hand: "Slip, 'Segoe Print', cursive", print: "'Xanh Mono', 'Courier New', monospace", sign: "Oswald, 'Arial Narrow', sans-serif", cap: "Cinzel, Georgia, serif" };
function pgT(g, P, s, x, y, size, o) { // one line of text; o: { f: 'hand' | 'print' | 'sign' | 'cap', w, c, a: align, max: shrink into this width, min }
  o = o || {}; const face = o.f || 'hand', w = o.w || (face === 'hand' ? 600 : face === 'sign' ? 500 : 400); let z = size;
  const set = () => { g.font = w + ' ' + z + 'px ' + LDF[face]; }; set();
  if (o.max) while (z > (o.min || 12.5) && g.measureText(s).width > o.max) { z -= 0.5; set(); }
  g.fillStyle = o.c || LDI.ink; g.textAlign = o.a || 'left'; g.textBaseline = 'alphabetic'; g.fillText(s, x, y);
  P.min = Math.min(P.min, z * P.k); return g.measureText(s).width;
}
function pgNum(g, P, s, x, y, size, o) { // a floor or segment number by hand: plain when short, else 1.24 x 10 with the power raised
  const p = numParts(s); o = o || {};
  if (p.plain) return pgT(g, P, (o.pre || '') + p.text.replace('\u2212', '-'), x, y, size, o);
  const big = (o.pre || '') + p.sign.replace('\u2212', '-') + p.m.slice(0, 4) + ' x 10', e = p.e, z2 = Math.max(12.5, size * 0.6);
  g.font = (o.w || 600) + ' ' + size + 'px ' + LDF.hand; let z = size; const room = o.max || 999; while (z > 12 && g.measureText(big).width + z2 * 0.55 * e.length > room) { z -= 0.5; g.font = '600 ' + z + 'px ' + LDF.hand; }
  const a = pgT(g, P, big, x, y, z, Object.assign({}, o, { max: 0, a: 'left' })); pgT(g, P, e, x + a + 1, y - z * 0.42, Math.max(12.5, z * 0.6), Object.assign({}, o, { max: 0, a: 'left' }));
  return a + g.measureText(e).width;
}
const pgHot = (P, x, y, w, h, fn, drag) => { P.hot.push({ x, y, w, h, fn, drag }); };
function pgLine(g, x0, y0, x1, y1, w, c, wob) { g.strokeStyle = c || LDI.ink; g.lineWidth = w || 1; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 12)); for (let i = 1; i <= n; i++) { const t = i / n, j = wob == null ? 0.35 : wob; g.lineTo(x0 + (x1 - x0) * t + (i < n ? Math.sin(i * 7.3 + x0) * j : 0), y0 + (y1 - y0) * t + (i < n ? Math.cos(i * 5.1 + y0) * j : 0)); } g.stroke(); }
function pgTitle(g, P, s, note) { pgT(g, P, s, 24, 50, 36, { c: LDI.red, max: note ? 150 : 250 }); if (note) note.split('\n').forEach((l, i) => pgT(g, P, l, 282, 30 + i * 17, 15, { a: 'right', c: LDI.soft })); }
// paper: faint rules, a shade towards the gutter, the grain of the paper
let LDGRAIN = null;
function ledPaper(g, P) {
  if (!LDGRAIN) { const c = document.createElement('canvas'); c.width = c.height = 96; const x = keptPen(c), d = x.createImageData(96, 96), r = BM.mulberry(31); for (let i = 0; i < d.data.length; i += 4) { const v = r(); d.data[i] = 150; d.data[i + 1] = 128; d.data[i + 2] = 98; d.data[i + 3] = v < 0.5 ? v * 30 : 0; } x.putImageData(d, 0, 0); penBack(c, () => x.putImageData(d, 0, 0)); LDGRAIN = c; }
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.5; g.fillStyle = g.createPattern(LDGRAIN, 'repeat'); g.fillRect(0, 0, g.canvas.width, g.canvas.height); g.restore();
  const r = BM.mulberry(P.page * 13 + 7); for (let i = 0; i < 3; i++) { const x = 30 + r() * 240, y = 40 + r() * 360, s = 6 + r() * 18, q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, 'rgba(176,140,90,.10)'); q.addColorStop(1, 'rgba(176,140,90,0)'); g.fillStyle = q; g.fillRect(x - s, y - s, 2 * s, 2 * s); }
  if (!P.plain) { g.strokeStyle = LDI.blue; g.lineWidth = 0.7; for (let y = 76; y < P.h - 16; y += 27) { g.beginPath(); g.moveTo(10, y); g.lineTo(290, y); g.stroke(); } }
  const sh = P.side ? g.createLinearGradient(0, 0, 22, 0) : g.createLinearGradient(300, 0, 278, 0); sh.addColorStop(0, 'rgba(110,92,70,.22)'); sh.addColorStop(1, 'rgba(110,92,70,0)'); g.fillStyle = sh; g.fillRect(P.side ? 0 : 278, 0, 22, P.h);
}
// the tabs on the fore edge, each with the name of its section (the one open stands out in darker ink)
function ledTabs(g, P) {
  const s = 300 / (LEDG.W - LEDG.G), n = LD_TABS.length, h = (LEDG.H - 0.02) / n * s, x0 = 300 + 1, w = LEDG.TAB * s;
  LD_TABS.forEach(([name, page], i) => { const y0 = 0.01 * s + h * i, on = page === LEDG.page || (LEDG.two && Math.floor(page / 2) === Math.floor(LEDG.page / 2));
    g.save(); g.translate(x0 + w / 2, y0 + h / 2); g.rotate(Math.PI / 2); pgT(g, P, name, 0, 4.5, 12.5, { f: 'sign', c: on ? '#6e1a16' : LDI.stamp, a: 'center', w: on ? 600 : 400 }); g.restore();
    pgHot(P, 300, y0, w + 2, h, () => ledGo(page)); });
}
// a stamp in red ink: a small arched door and words beside it
function pgDoor(g, x, y, w, h, c) {
  const a = w / 2, t = h * 0.36; g.save(); g.translate(x, y); g.strokeStyle = c; g.fillStyle = c; g.lineJoin = 'round';
  g.lineWidth = 2.2; g.beginPath(); g.moveTo(-5, h); g.lineTo(-5, a); g.arc(a, a, a + 5, Math.PI, 0); g.lineTo(w + 5, h); g.closePath(); g.stroke();
  g.lineWidth = 1.3; g.beginPath(); g.moveTo(0, h); g.lineTo(0, a); g.arc(a, a, a, Math.PI, 0); g.lineTo(w, h); g.closePath(); g.stroke();
  g.beginPath(); g.moveTo(0, t); g.lineTo(w, t); g.moveTo(a, t); g.lineTo(a, 2); g.moveTo(a, t); g.lineTo(a - a * 0.7, a - a * 0.7); g.moveTo(a, t); g.lineTo(a + a * 0.7, a - a * 0.7); g.stroke();
  g.fillRect(0, t + 1.5, w, h - t - 1.5); g.strokeStyle = '#fff'; g.globalCompositeOperation = 'destination-out'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(a, t + 2); g.lineTo(a, h); g.stroke(); g.lineWidth = 1;
  for (const [px, py] of [[3, t + 5], [a + 3, t + 5], [3, t + (h - t) / 2 + 2], [a + 3, t + (h - t) / 2 + 2]]) g.strokeRect(px, py, a - 6, (h - t) / 2 - 8);
  g.globalCompositeOperation = 'source-over'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(-9, h + 1); g.lineTo(w + 9, h + 1); g.stroke(); g.restore();
}
function pgStamp(g, P, x, y, w, h, name, sub, rot, fn, off) { // a door stamp: press it, and you walk through
  const c = off ? 'rgba(151,48,42,.32)' : LDI.stamp; g.save(); g.translate(x + w / 2, y + h / 2); g.rotate((rot || 0) * Math.PI / 180); g.translate(-w / 2, -h / 2); g.globalAlpha = 0.92;
  pgDoor(g, 8, 10, Math.min(40, h * 0.5), h - 22, c); pgT(g, P, name, 60, h / 2 - 2, 18, { f: 'sign', c, max: w - 62, min: 12 });
  (sub || []).forEach((l, i) => pgT(g, P, l, 60, h / 2 + 15 + i * 14, 13, { f: 'sign', w: 400, c, max: w - 62 })); g.restore(); if (fn) pgHot(P, x, y, w, h, fn);
}
function pgBox(g, P, x, y, w, h, label, fn, rot, size) { // a small stamped box with a word in it
  g.save(); g.translate(x + w / 2, y + h / 2); g.rotate((rot || 0) * Math.PI / 180); g.strokeStyle = LDI.stamp; g.lineWidth = 1.8; g.strokeRect(-w / 2, -h / 2, w, h); pgT(g, P, label, 0, (size || 14) * 0.36, size || 14, { f: 'sign', c: LDI.stamp, a: 'center', max: w - 6, min: 12.5 }); g.restore(); if (fn) pgHot(P, x, y, w, h, fn);
}
function pgSlip(g, x, y, w, h, rot, tint) { // a slip of paper lying on the page: a soft shadow and a slightly warmer paper
  g.save(); g.translate(x + w / 2, y + h / 2); g.rotate((rot || 0) * Math.PI / 180); g.shadowColor = 'rgba(60,45,30,.28)'; g.shadowBlur = 5; g.shadowOffsetY = 2; g.fillStyle = tint || '#f7f0e2';
  g.beginPath(); g.moveTo(-w / 2, -h / 2); for (let i = 0; i <= 12; i++) g.lineTo(-w / 2 + w * i / 12, -h / 2 + (i % 2 ? 0.8 : -0.4)); g.lineTo(w / 2, h / 2); g.lineTo(-w / 2, h / 2); g.closePath(); g.fill(); g.restore();
}
function pgWrap(g, P, s, x, y, size, maxW, lh, o) { // wrapped handwriting; returns the y after it
  o = o || {}; g.font = (o.w || 600) + ' ' + size + 'px ' + LDF[o.f || 'hand']; const words = String(s).split(/\s+/); let line = '';
  for (const wd of words) { const t = line ? line + ' ' + wd : wd; if (g.measureText(t).width > maxW && line) { pgT(g, P, line, x, y, size, o); y += lh; line = wd; } else line = t; }
  if (line) { pgT(g, P, line, x, y, size, o); y += lh; } return y;
}
const ledTick = () => { const t = ledTime(), r = window.BabelTime ? BabelTime.rate : 1; return Math.floor(t / (r > 4 ? Math.ceil(r / 8) : 1)); };   // when a slip with the time is written again
const ledTime = () => window.BabelTime && typeof BabelTime.now === 'function' ? BabelTime.now() : st.time;
function ledDay(t) { const d = Math.floor(t / 1440), y = Math.floor(d / 365); return (y ? 'Year ' + y + ', day ' + (d % 365 + 1) : 'Day ' + (d + 1)) + ', ' + clockStr(t); }
const ledFloor = () => typeof fallQ !== 'undefined' && fallQ.shift ? numNear(st.floor, fallQ.shift) : st.floor;
const ledShortNum = s => { const p = numParts(s); return (p.plain ? p.text : p.sign + p.m.slice(0, 4) + 'x10^' + p.e).replace(/\u2212/g, '-'); };   // short enough for a slip
function ledHereKey() { return numShort(ledFloor()) + '|' + numShort(st.seg) + '|' + sideOf(st.z) + '|' + ledTick(); }

const LDP = {
  contents(g, P) {
    pgTitle(g, P, 'Contents');
    const rows = [['Where I am', 1], ['Map', 2], ['Doors', 3], ['Bookmarks', 4], ['Find', 5], ['What I carry', 6], ['Letters', 7], ['Drawings', 8], ['Guide', 10]];
    rows.forEach(([t, p], i) => { const y = 98 + i * 36; const w = pgT(g, P, t, 26, y, 27); pgT(g, P, String(p + 1), 276, y, 25, { a: 'right' });
      g.fillStyle = 'rgba(110,94,74,.7)'; for (let x = 32 + w; x < 256; x += 6) g.fillRect(x, y - 2, 1.4, 1.4); pgHot(P, 20, y - 26, 262, 34, () => ledGo(p)); });
    pgT(g, P, 'Tap a line, or a tab at the edge.', 70, 98 + 9 * 36 + 1, 15, { c: LDI.soft });
  },
  here(g, P) {
    pgTitle(g, P, 'Where I am');
    pgNum(g, P, ledFloor(), 28, 112, 40, { pre: 'Floor ', max: 250 }); pgNum(g, P, st.seg, 28, 160, 30, { pre: 'Segment ', max: 250 });
    pgT(g, P, sideName(sideOf(st.z)), 28, 202, 28); pgT(g, P, ledDay(ledTime()), 28, 244, 28, { max: 250 });
    // a sketch of the two galleries, and me on mine
    const me = sideOf(st.z), y0 = 286; g.save(); g.translate(30, y0);
    for (let k = 0; k < 4; k++) { const y = 18 + k * 26; pgLine(g, 0, y, 70, y, 1.8); pgLine(g, 170, y, 240, y, 1.8); pgLine(g, 0, y, 0, y - 22, 1.2); pgLine(g, 240, y, 240, y - 22, 1.2);
      for (let q = 0; q < 6; q++) { pgLine(g, 5 + q * 4, y - 4, 5 + q * 4, y - 17, 0.9, null, 0.1); pgLine(g, 235 - q * 4, y - 4, 235 - q * 4, y - 17, 0.9, null, 0.1); } pgLine(g, 68, y, 68, y - 9, 1.2); pgLine(g, 172, y, 172, y - 9, 1.2); }
    const mx = me ? 196 : 46, my = 18 + 2 * 26 - 8; g.fillStyle = LDI.red; g.beginPath(); g.arc(mx, my, 6, 0, Math.PI * 2); g.fill();
    g.strokeStyle = LDI.red; g.lineWidth = 2; g.beginPath(); g.moveTo(mx + (me ? -10 : 10), my - 6); g.bezierCurveTo(mx + (me ? -30 : 30), my - 30, mx + (me ? -44 : 44), my - 26, mx + (me ? -56 : 56), my - 20); g.stroke();
    pgT(g, P, 'me', mx + (me ? -60 : 60), my - 14, 24, { c: LDI.red, a: me ? 'right' : 'left' }); g.restore();
    pgBox(g, P, 22, 396, 124, 24, 'Bookmark this place', () => { addBookmark('Floor ' + numShort(st.floor) + ', seg ' + numShort(st.seg)); ledRefresh(4); }, -1.2, 13);
    pgBox(g, P, 154, 396, 78, 24, 'My watch', () => { ledClose(); immLookAgain(); watchShow(4); }, 1, 13);
  },
  doors(g, P) {
    pgTitle(g, P, 'Doors', 'press a door,\nwalk through');
    const back = !!prevPlace, lob = !!(window.BabelLobby && BabelLobby.go);
    pgStamp(g, P, 14, 66, 140, 86, 'START', ['floor 0,', 'the first book'], -1.6, () => ledJump(() => quickBook('first', 0, null)));
    pgStamp(g, P, 152, 66, 140, 86, 'LOBBY', lob ? ['the room', 'outside'] : ['not built', 'yet'], 1.2, lob ? () => ledJump(() => BabelLobby.go()) : null, !lob);
    pgStamp(g, P, 14, 160, 140, 86, 'LAST', back ? ['where I was', 'before'] : ['nowhere', 'yet'], 0.9, back ? ledBack : null, !back);
    pgStamp(g, P, 152, 160, 140, 86, 'RANDOM', ['anywhere', 'at all'], -1.1, () => ledJump(() => $('mRand').onclick()));
    pgT(g, P, 'The ends of the library', 26, 276, 22);
    const E = [['Top left', 'top', 'low'], ['Top', 'top', 'mid'], ['Top right', 'top', 'high'], ['Left end', 'mid', 'low'], ['Middle', 'mid', 'mid'], ['Right end', 'mid', 'high'], ['Bottom left', 'bottom', 'low'], ['Bottom', 'bottom', 'mid'], ['Bottom right', 'bottom', 'high']], r = BM.mulberry(3);
    E.forEach(([n, row, col], k) => pgBox(g, P, 22 + (k % 3) * 88, 290 + Math.floor(k / 3) * 34, 80, 26, n, () => ledJump(() => quickGo(row, col, sideOf(st.z), null)), (r() - 0.5) * 3, 13.5));
    if (pl.falling) pgBox(g, P, 186, 256, 96, 24, 'Wake in a bed', () => { ledClose(true); wakeInBed(); }, 1, 13);
    pgT(g, P, 'Another floor or a code:', 26, 404, 19); const line = { x: 26, y: 410, w: 206, h: 26 }; pgLine(g, 26, 432, 232, 432, 1.1, LDI.pencil, 0.2);
    const wr = LEDG.write && LEDG.write.page === P.page ? LEDG.write.value + (Math.floor(performance.now() / 500) % 2 ? '' : '|') : LEDG.typed || '';
    if (wr) pgT(g, P, wr, 30, 428, 21, { c: '#23305e', max: 200 }); else if (!LEDG.write) pgT(g, P, 'tap here and write', 30, 428, 15, { c: 'rgba(43,35,28,.35)' });
    pgHot(P, line.x, line.y - 6, line.w, line.h + 8, () => ledWrite(P.page, line, LEDG.typed || '', ledTyped, 'A floor number, a place code or a share code'));
  },
  map(g, P) {
    const f = ledFloor(), s = st.seg, me = sideOf(st.z), small = BM.isSmall(f) && BM.isSmall(s), fx = Math.max(0.02, Math.min(0.98, st.x / G.segLen));
    pgTitle(g, P, 'Map'); pgT(g, P, 'I am on floor ' + numShort(f).replace('\u2212', '-'), 282, 30, 15, { a: 'right', c: LDI.red, max: 150 }); pgT(g, P, 'segment ' + numShort(s).replace('\u2212', '-'), 282, 47, 15, { a: 'right', c: LDI.red, max: 150 });
    if (LEDG.mapZoom) { ledWholeMap(g, P); return; }
    const x0 = 52, y0 = 66, cw = 76, rh = 38, rows = [3, 2, 1, 0, -1, -2, -3], drag = LEDG.pin;
    rows.forEach((df, i) => { const y = y0 + (i + 1) * rh; pgLine(g, x0 - 3, y, x0 + 3 * cw + 4, y, 1.5); pgLine(g, x0 - 3, y + 3, x0 + 3 * cw + 4, y + 3, 0.7);
      for (let c = 0; c < 3; c++) { const X = x0 + c * cw; g.strokeStyle = LDI.ink; g.lineWidth = 0.9; for (const k of [0, 1]) { const a = X + 5 + k * 10; g.beginPath(); g.moveTo(a, y); g.lineTo(a, y - 13); g.quadraticCurveTo(a + 3.6, y - 21, a + 7.2, y - 13); g.lineTo(a + 7.2, y); g.fillStyle = 'rgba(43,35,28,.12)'; g.fill(); g.stroke(); }
        for (let q = 0; q < 3; q++) { const yy = y - 5 - q * 9; pgLine(g, X + 28, yy, X + cw - 4, yy, 0.55, null, 0.15); g.globalAlpha = 0.6; for (let x = X + 30; x < X + cw - 5; x += 2.3) pgLine(g, x, yy - 0.6, x + 0.2, yy - 6.5, 0.5, null, 0); g.globalAlpha = 1; }
        pgLine(g, X + cw - 1, y, X + cw - 1, y - rh + 5, 0.7); }
      const lab = small ? numShort(numNear(f, df)).replace('\u2212', '-') : (df > 0 ? '+' : df < 0 ? '-' : '') + (df ? Math.abs(df) : 'me');
      pgT(g, P, lab, x0 - 8, y - 8, lab.length > 4 ? 13 : 17, { a: 'right', c: df === 0 ? LDI.red : LDI.ink, max: 46, min: 12.5 }); });
    pgLine(g, x0 - 3, y0 + 2, x0 + 3 * cw + 4, y0 + 2, 1.5);
    [-1, 0, 1].forEach((ds, c) => { const lab = small ? numShort(numNear(s, ds)).replace('\u2212', '-') : (ds > 0 ? '+1' : ds < 0 ? '-1' : 'here'); pgT(g, P, lab, x0 + c * cw + cw / 2 + 4, y0 + 7 * rh + 22, 17, { a: 'center', c: ds === 0 ? LDI.red : LDI.ink, max: cw - 4, min: 12.5 }); });
    // the pin: me. Move it to another floor or segment and you are there
    const cell = (df, ds, u) => [x0 + (ds + 1) * cw + 26 + u * (cw - 32), y0 + (4 - df) * rh - 10], [px, py] = drag ? drag.at : cell(0, 0, fx);
    if (drag) { g.setLineDash([2, 5]); pgLine(g, ...cell(0, 0, fx), px, py, 2, LDI.red, 0); g.setLineDash([]); }
    g.strokeStyle = '#5a4a3a'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(px, py); g.lineTo(px - 3, py + 11); g.stroke(); g.fillStyle = LDI.red; g.beginPath(); g.arc(px, py, 6.5, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(px - 2, py - 2, 2, 0, Math.PI * 2); g.fill();
    pgHot(P, px - 22, py - 22, 44, 44, null, () => { LEDG.pin = { at: [px, py] }; return { move(u, v) { LEDG.pin.at = [Math.max(x0, Math.min(x0 + 3 * cw, u)), Math.max(y0 + 4, Math.min(y0 + 7 * rh, v))]; ledRefresh(P.page); },
      up(u, v, moved) { const at = LEDG.pin.at; LEDG.pin = null; ledRefresh(P.page); if (moved < 10) return false; const ds = Math.max(-1, Math.min(1, Math.floor((at[0] - x0) / cw) - 1)), df = Math.max(-3, Math.min(3, 3 - Math.floor((at[1] - y0) / rh))), u2 = Math.max(0.03, Math.min(0.97, ((at[0] - x0) % cw - 26) / (cw - 32)));
        if (!df && !ds) { st.x = u2 * G.segLen; return true; } ledJump(() => teleAt(numNear(f, df), numNear(s, ds), me, -1, -1, 0, null).then(() => { st.x = me ? G.segLen * (1 - u2) : G.segLen * u2; ensureSafe(); })); return true; } }; });
    // the whole library, small: tap it (or pinch) to see all of it
    const W = ledWholeInfo(); g.save(); g.translate(70, 368); pgLine(g, 0, 0, 56, 0, 1.3); pgLine(g, 56, 0, 56, 44, 1.3); pgLine(g, 56, 44, 0, 44, 1.3); pgLine(g, 0, 44, 0, 0, 1.3); g.globalAlpha = 0.5; for (let k = 1; k < 11; k++) pgLine(g, 2, k * 4, 54, k * 4, 0.45, null, 0.1); g.globalAlpha = 1;
    if (W.ok) { g.fillStyle = LDI.red; g.beginPath(); g.arc(4 + 48 * W.fx, 40 - 36 * W.fy, 3.4, 0, Math.PI * 2); g.fill(); } g.restore();
    pgT(g, P, 'the whole library', 136, 382, 18); if (W.ok) { if (W.exp) { const a = pgT(g, P, W.below, 136, 401, 16, { max: 120 }); pgT(g, P, W.exp, 137 + a, 393, 12.5); } else pgT(g, P, W.below, 136, 401, 16, { max: 150 }); pgT(g, P, W.word, 136, 420, 16); } else pgT(g, P, 'measuring\u2026', 136, 401, 16, { c: LDI.soft });
    pgHot(P, 64, 362, 222, 64, () => { LEDG.mapZoom = 1; ledRefresh(P.page); });
  },
  marks(g, P) {
    pgTitle(g, P, 'Bookmarks', 'pull a ribbon\nto go there');
    const all = bookmarks.filter(b => !b.set || b.k === 0), n = all.length, per = 4, off = Math.max(0, Math.min(LEDG.bmOff || 0, Math.max(0, n - per))), list = all.slice().reverse().slice(off, off + per), cols = ['#8e2620', '#22314a', '#23402f', '#8a6a3a', '#5b2c4a'];
    if (!n) { pgWrap(g, P, 'No bookmarks yet. Mark a place on the page Where I am, or a book in your hands.', 28, 110, 20, 246, 27); }
    list.forEach((b, i) => { const y = 68 + i * 76, rot = ((i * 37) % 5 - 2) * 0.5, wv = 230 - (i * 23) % 30, col = cols[(n - 1 - off - i) % cols.length];
      pgSlip(g, 46, y, wv, 58, rot); g.save(); g.translate(46 + wv / 2, y + 29); g.rotate(rot * Math.PI / 180); g.translate(-wv / 2, -29);
      pgT(g, P, b.setName || b.name || 'A place', 14, 22, 20, { max: wv - 22 }); pgT(g, P, (b.where || '').replace(' \u00b7 ', ', ').replace(/\u2212/g, '-'), 15, 38, 12.5, { f: 'print', c: LDI.soft, max: wv - 24 });
      pgT(g, P, b.vol != null ? 'shelf ' + (b.shelf + 1) + ', book ' + BM.fmtInt(b.vol + 1) + (b.set ? ', a set' : '') : sideName(b.side).toLowerCase(), 15, 53, 15, { c: LDI.soft, max: wv - 24 }); g.restore();
      // the ribbon: cloth, out at the left and down, two tails
      g.fillStyle = col; g.globalAlpha = 0.9; g.beginPath(); g.moveTo(30, y - 4); g.lineTo(40, y - 4); g.lineTo(40, y + 62); g.lineTo(35, y + 56); g.lineTo(30, y + 62); g.closePath(); g.fill(); g.globalAlpha = 0.25; g.fillStyle = '#000'; g.fillRect(38, y - 4, 2, 66); g.globalAlpha = 1;
      pgHot(P, 50, y, wv - 6, 56, () => ledReadMark(b));
      pgHot(P, 20, y - 8, 30, 74, () => ledGoMark(b), () => ({ move() { }, up(u, v, moved) { if (moved > 8) { ledGoMark(b); return true; } return false; } })); });
    if (n > per) { if (off + per < n) pgBox(g, P, 196, 380, 84, 22, 'older', () => { LEDG.bmOff = off + per; ledRefresh(P.page); }, 0, 13); if (off > 0) pgBox(g, P, 80, 380, 84, 22, 'newer', () => { LEDG.bmOff = Math.max(0, off - per); ledRefresh(P.page); }, 0, 13); }
    else pgBox(g, P, 80, 380, 140, 22, 'Bookmark this place', () => { addBookmark('Floor ' + numShort(st.floor) + ', seg ' + numShort(st.seg)); ledRefresh(P.page); }, -1, 13);
  },
  find(g, P) {
    pgTitle(g, P, 'Find', 'write any words,\nsome book has them');
    const wr = LEDG.write && LEDG.write.page === P.page, txt = wr ? LEDG.write.value + (Math.floor(performance.now() / 500) % 2 ? '' : '|') : LEDG.findText || '', area = { x: 24, y: 80, w: 258, h: 82 };
    if (txt) { let z = 25; g.font = '600 ' + z + 'px ' + LDF.hand; while (z > 15 && g.measureText(txt).width > 250 * 3) { z -= 1; g.font = '600 ' + z + 'px ' + LDF.hand; } const words = txt.split(/\s+/); let line = '', y = 100;
      for (const wd of words) { const tt = line ? line + ' ' + wd : wd; if (g.measureText(tt).width > 250 && line) { pgT(g, P, line, 28, y, z, { c: '#23305e' }); y += 27; line = wd; if (y > 160) break; } else line = tt; } if (line && y <= 160) pgT(g, P, line, 28, y, z, { c: '#23305e', max: 250 }); }
    else if (!wr) pgT(g, P, 'tap here and write', 28, 100, 16, { c: 'rgba(43,35,28,.35)' });
    pgHot(P, area.x, area.y, area.w, area.h, () => ledWrite(P.page, area, LEDG.findText || '', ledFind, 'Words to find'));
    const f = LEDG.found;
    if (LEDG.finding) { pgSlip(g, 34, 184, 236, 60, -1); pgT(g, P, 'Looking\u2026', 60, 222, 22, { c: LDI.soft }); return; }
    if (!f) { if (!txt) pgWrap(g, P, 'Every book is here, so some book holds any words at all. The slip tells you where.', 28, 222, 19, 244, 25, { c: LDI.soft }); if (window.BabelDict) { pgWrap(g, P, 'And to know what a word means:', 28, 330, 19, 244, 25, { c: LDI.soft }); pgBox(g, P, 28, 346, 150, 28, 'Dictionaries', () => { ledClose(true); BabelDict.list(); }, -1, 15); } return; }
    const v = f.vols[0], c = v.coords, pg = Math.floor(f.start / BM.PAGE) + 1, rot = -1.2; pgSlip(g, 30, 176, 246, 212, rot);
    g.save(); g.translate(30 + 123, 176 + 106); g.rotate(rot * Math.PI / 180); g.translate(-123, -106);
    pgT(g, P, 'BOOK SLIP', 14, 24, 16, { f: 'sign', w: 500 }); pgT(g, P, sideName(c.side), 232, 24, 13, { f: 'sign', w: 400, a: 'right' }); g.fillStyle = '#6f5f50'; g.fillRect(12, 34, 222, 1);
    [['Shelf', String(c.shelf + 1), 14], ['Book', BM.fmtInt(c.vol + 1), 66], ['Page', String(pg), 172]].forEach(([l, n, x]) => { pgT(g, P, l, x, 52, 12.5, { f: 'sign', w: 400, c: '#6a5a48' }); pgT(g, P, n, x, 86, 32, { f: 'sign', w: 500, max: 100 }); });
    g.fillStyle = '#6f5f50'; g.fillRect(12, 98, 222, 1);
    const num = bookNumNow(c); if (!num) bookNum(c).then(() => ledRefresh(P.page)).catch(() => { });
    pgT(g, P, 'Floor ' + ledShortNum(c.floor), 14, 118, 13, { f: 'print', max: 156 }); pgT(g, P, 'Segm. ' + ledShortNum(c.seg), 14, 136, 13, { f: 'print', max: 156 }); pgT(g, P, 'No. ' + (num ? num.text : '\u2026'), 14, 154, 13, { f: 'print', max: 156 });
    if (f.vols.length > 1) pgT(g, P, 'and ' + (f.vols.length - 1) + ' more volume' + (f.vols.length > 2 ? 's' : ''), 14, 176, 13, { f: 'print', c: LDI.soft });
    g.rotate(-4 * Math.PI / 180); pgDoor(g, 186, 128, 36, 50, LDI.stamp); pgT(g, P, 'GO THERE', 204, 198, 14, { f: 'sign', c: LDI.stamp, a: 'center' }); g.restore();
    pgHot(P, 170, 270, 110, 120, () => ledJump(() => ledGoFound(0)));
    const n = v.count && isFinite(v.count.log10) ? v.count.log10 : null;
    if (n != null) { const e = BM.fmtInt(Math.round(n)), a = pgT(g, P, '10', 28, 410, 19); pgT(g, P, e, 29 + a, 401, 13); pgT(g, P, 'books hold these words.', 36 + a + e.length * 7, 410, 19, { max: 204 - a - e.length * 7 }); pgT(g, P, 'This is one of them.', 28, 431, 19, { max: 204 }); }
  },
  carry(g, P) {
    const L = CARRY.list; pgTitle(g, P, 'What I carry', L.length + ' of ' + T.maxBooks + ' books,\n' + kg(L.length));
    if (!L.length) { pgWrap(g, P, 'Nothing yet. Tap a book on a shelf to have it in your hands; swipe up then to keep it.', 28, 106, 20, 246, 27); return; }
    if (L.some(b => b.head == null)) heads().then(() => ledRefresh(P.page)).catch(() => { });
    L.slice(0, 5).forEach((b, i) => { const y = 66 + i * 64, hand = held && held.book === b;
      pgT(g, P, cap1(bookNo(b)) + ', shelf ' + (b.shelf + 1), 26, y + 22, 21, { max: hand ? 180 : 250 }); if (hand) pgT(g, P, 'in my hand', 280, y + 20, 14, { a: 'right', c: LDI.red });
      pgT(g, P, b.head == null ? '\u2026' : (SCRIPTS.head(b.head) || ' ').slice(0, 34), 26, y + 39, 12.5, { f: 'print', c: LDI.soft, max: 250 });
      pgHot(P, 20, y + 2, 262, 40, () => bookFromCarry(b));
      [['hold', () => { handThing = null; CARRY.cur = CARRY.list.indexOf(b); syncHeld(); saveBooksSoon(); ledRefresh(P.page); }], ['read', () => openBookAt(b, { page: 0 })], ['put down', () => { ledClose(true); putAtFeet(b); toast(cap1(bookNo(b)) + ' lies in front of you.'); }], ['its place', () => ledJump(() => goToPlace(b))]]
        .forEach(([w, fn], k) => pgBox(g, P, 26 + k * 64, y + 44, 58, 19, w, fn, 0, 12.5)); });
    if (L.length > 5) pgT(g, P, 'and ' + (L.length - 5) + ' more (Menu, Your books)', 70, 404, 14, { c: LDI.soft });
  },
  letters(g, P) {
    pgTitle(g, P, 'Letters'); let y = pgWrap(g, P, 'Tear the slip off and give it to a friend. It opens the same book.', 26, 86, 19, 252, 23);
    const list = ledLetterBooks(), b = list[(LEDG.letterK || 0) % Math.max(1, list.length)];
    if (!b) { pgWrap(g, P, 'Take a book in your hands, or find one, and its letter is written here.', 26, y + 20, 19, 252, 25, { c: LDI.soft }); return; }
    const L = ledLetter(b), sy = y + 12;
    if (L.torn) { pgT(g, P, 'Torn off and copied.', 26, sy + 34, 21, { c: LDI.red }); pgWrap(g, P, 'Paste it to your friend. Whoever opens it stands in front of this book.', 26, sy + 62, 18, 252, 23); pgBox(g, P, 26, sy + 120, 120, 24, 'write it again', () => { L.torn = false; ledRefresh(P.page); }, -1, 13); }
    else {
      const lines = L.line ? L.line.match(/.{1,19}/g) : null, h = 52 + (lines ? lines.length * 22 : 44); pgSlip(g, 22, sy, 260, h, 0.6);
      g.strokeStyle = 'rgba(110,92,70,.5)'; g.setLineDash([3, 4]); g.lineWidth = 0.8; g.beginPath(); g.moveTo(24, sy + 2); g.lineTo(280, sy + 4); g.stroke(); g.setLineDash([]);
      pgT(g, P, cap1(bookNo(b)) + ', shelf ' + (b.shelf + 1) + ', page 1', 36, sy + 26, 14, { f: 'sign', w: 400, max: 230 });
      if (lines) lines.forEach((l, i) => pgT(g, P, l, 36, sy + 52 + i * 22, 17, { f: 'print', w: 400, c: '#1d1915' }));
      else pgWrap(g, P, L.err || (L.store ? 'This letter is kept online first. Tear it off to do that.' : 'Writing\u2026'), 36, sy + 52, 17, 230, 22, { c: LDI.soft });
      if (L.line || L.store) pgHot(P, 22, sy, 260, h, () => ledTear(b), () => ({ move() { }, up(u, v, moved) { if (moved > 14) { ledTear(b); return true; } return false; } }));
      pgT(g, P, 'tear here', 278, sy - 4, 12.5, { a: 'right', c: LDI.soft });
    }
    if (list.length > 1) pgBox(g, P, 110, 392, 110, 24, 'another book', () => { LEDG.letterK = ((LEDG.letterK || 0) + 1) % list.length; ledRefresh(P.page); }, 1, 13);
  },
  draw(g, P) {
    pgTitle(g, P, 'Drawings'); const on = !!(window.BabelPaint && BabelPaint.open);
    const y = pgWrap(g, P, 'Paint on a page. The library finds the book that holds your drawing, and you can go there.', 26, 104, 20, 250, 27);
    pgStamp(g, P, 52, y + 20, 196, 96, 'PAINT', on ? ['open my', 'drawing book'] : ['not here', 'yet'], -1.4, on ? () => { ledClose(true); BabelPaint.open(); } : null, !on);
  },
  notes(g, P) {
    const R = BabelRuleBoard.now(); if (!R) LEDG.rules = false; const turn = on => { LEDG.rules = on; ledRefresh(P.page); };
    if (LEDG.rules) { // what stands on the rule board
      pgTitle(g, P, 'Rule board'); if (R.h) pgT(g, P, R.h, 26, 92, 23, { max: 250 }); R.l.forEach((s, i) => pgT(g, P, s, 26, 122 + i * 26, 20, { max: 250, min: 9 }));
      pgBox(g, P, 172, 392, 104, 24, 'the notes', () => turn(false), 1, 13); return;
    }
    pgTitle(g, P, 'Notes'); if (R) pgBox(g, P, 172, 392, 104, 24, 'the rule board', () => turn(true), 1, 13);
    let y = pgWrap(g, P, IMM.touchDev ? 'Swipe left or right to turn a page. Swipe down to put the ledger away; swipe up from the bottom edge to take it out again.' : 'The arrow keys or the wheel turn the pages. Tab puts the ledger away and takes it out again.', 26, 104, 21, 250, 27);
    y = pgWrap(g, P, 'Esc' + (IMM.touchDev ? ' or the back button' : '') + ' opens the menu. Immersive mode can be turned off there, under Controls.', 26, y + 14, 21, 250, 27);
    pgWrap(g, P, 'Hold still and press' + (IMM.touchDev ? ' a moment' : ' H') + ' to look at your watch.', 26, y + 14, 21, 250, 27);
  }
};
// pages not written yet say so
for (const n of LD_PAGES) if (!LDP[n]) LDP[n] = (g, P) => { pgTitle(g, P, { map: 'Map', doors: 'Doors', marks: 'Bookmarks', find: 'Find', carry: 'What I carry', letters: 'Letters', draw: 'Drawings' }[n] || n); pgT(g, P, 'Not written yet.', 26, 110, 22, { c: LDI.soft }); };

// ---------- what the doors, the map and the bookmarks do ----------
function ledHere() { return { floor: st.floor, seg: st.seg, recipe: st.recipe, pose: { x: st.x, y: st.y, z: st.z, yaw: st.yaw, pitch: st.pitch } }; }
function ledJump(fn) { // a door acts at once: the ledger goes away and you go; where you were is kept for the stamp LAST
  const here = ledHere(); ledClose(true); immLookAgain();
  return Promise.resolve().then(fn).then(() => { if (!BM.sEq(st.floor, here.floor) || !BM.sEq(st.seg, here.seg) || Math.hypot(st.x - here.pose.x, st.z - here.pose.z) > 0.3) { prevPlace = here; $('bReturn').classList.remove('hidden'); ledRefresh(3); } },
    e => { if (!e || !e.cancelled) toast('Could not go there: ' + (e && e.message || e), 4500); });
}
function ledBack() { const p = prevPlace; if (!p) return; ledJump(() => { setPlace(p.floor, p.seg, p.recipe); Object.assign(st, p.pose); pl.vx = pl.vy = pl.vz = 0; pl.falling = false; glow.find = null; refreshGlows(); ensureSafe(); updateHud(true); toast('Back where you were.'); }); }
function ledTyped(v) { // the line on the page of doors: a floor number, a place code or a share code
  v = String(v || '').trim(); LEDG.typed = v; ledRefresh(3); if (!v) return; const clean = v.replace(/[\s,_]/g, '').replace(/\u2212/g, '-');
  if (/^[-+]?\d+$/.test(clean)) return ledJump(async () => { const f = BM.sNorm((await withWork('Reading the number\u2026', () => call('parse', { str: clean }), 20000)).s); await teleAt(f, st.seg, sideOf(st.z), -1, -1, 0, null); LEDG.typed = ''; });
  if (/babel:/.test(v)) return ledJump(async () => { await codeGo(v); LEDG.typed = ''; });
  return ledJump(async () => { $('gCode').value = v; if (await shareTyped()) LEDG.typed = ''; else throw new Error('that is not a floor, a place code or a share code'); });
}
async function ledReadMark(b) { // a tap on the slip: read the book here, without going
  if (b.vol == null) { ledGoMark(b); return; } let r;
  try { r = await withWork('Finding the bookmark\u2026', () => bmPlace(b), 20000); } catch (e) { if (!e.cancelled) toast('Could not find this bookmark again: ' + e.message, 4000); return; }
  openBookAt({ side: b.side, shelf: b.shelf, vol: b.vol, floor: r.floor, seg: r.seg, r: b.r }, { page: b.page || 0 });
}
function ledGoMark(b) { // pull the ribbon: go there, the book glowing in front of you
  ledJump(async () => { const r = await withWork('Finding the bookmark\u2026', () => bmPlace(b), 20000); closeAll(); teleport(r.floor, r.seg, b.side, b.r, b.vol, b.vol != null);
    if (b.vol != null) { lookAtBook(b); glow.find = { side: b.side, shelf: b.shelf, vol: b.vol, floor: r.floor, seg: r.seg, kind: 'find' }; refreshGlows(); } });
}
// the whole library: where I am in it (worked out once per place, in the background)
const LDW = { key: '', busy: false, ok: false };
const ledBigText = d => { if (d < 0n) d = -d; if (d < 1000000000000000n) return { m: BM.fmtInt(Number(d)), e: '' }; const lg = bigLog(d), e = Math.floor(lg); return { m: Math.pow(10, lg - e).toFixed(2), e: BM.fmtInt(e) }; };
function ledWholeInfo() {
  const k = numShort(ledFloor()) + '|' + numShort(st.seg) + '|' + layoutSig(); if (LDW.key === k || LDW.busy) return LDW.key === k ? LDW : { ok: false };
  LDW.busy = true; (async () => {
    try { if (!mp.bounds || mp.bounds.sig !== layoutSig()) { const b = await mapCall('bounds', {}); mp.bounds = { f: b.f, s: b.s, sig: layoutSig() }; olm.r = null; }
      const [F, S] = await toBigs([ledFloor(), st.seg]), b = mp.bounds, fr = (v, r) => { const d = r[1] - r[0]; return d > 0n ? Math.max(0, Math.min(1, Number((v - r[0]) * 1000000n / d) / 1e6)) : 0.5; };
      const below = F - b.f[0], t = ledBigText(below); Object.assign(LDW, { F, S, fx: fr(S, b.s), fy: fr(F, b.f), below: t.e ? t.m + ' x 10' : t.m, exp: t.e, word: below === 1n ? 'floor below me' : 'floors below me', ok: true });
    } catch (e) { LDW.ok = false; } LDW.key = k; LDW.busy = false; ledRefresh(2);
  })(); return { ok: false };
}
function ledWholeMap(g, P) { // pinched out: all of it, one gallery's wall; move the pin and you go there
  const W = ledWholeInfo(), x0 = 30, y0 = 70, w = 240, h = 290, me = sideOf(st.z);
  g.strokeStyle = LDI.ink; pgLine(g, x0, y0, x0 + w, y0, 1.5); pgLine(g, x0 + w, y0, x0 + w, y0 + h, 1.5); pgLine(g, x0 + w, y0 + h, x0, y0 + h, 1.5); pgLine(g, x0, y0 + h, x0, y0, 1.5);
  g.globalAlpha = 0.45; for (let k = 1; k < 29; k++) pgLine(g, x0 + 2, y0 + k * 10, x0 + w - 2, y0 + k * 10, 0.45, null, 0.15); g.globalAlpha = 1;
  pgT(g, P, 'the top floor', x0 + w / 2, y0 - 8, 14, { a: 'center', c: LDI.soft }); pgT(g, P, 'the bottom floor', x0 + w / 2, y0 + h + 18, 14, { a: 'center', c: LDI.soft });
  pgT(g, P, sideName(me) + ', all of it', 26, y0 + h + 44, 18);
  if (!W.ok) { pgT(g, P, 'measuring\u2026', x0 + w / 2, y0 + h / 2, 18, { a: 'center', c: LDI.soft }); return; }
  const at = LEDG.pin ? LEDG.pin.at : [x0 + W.fx * w, y0 + (1 - W.fy) * h];
  if (W.exp) { const a = pgT(g, P, W.below, 26, y0 + h + 68, 17); pgT(g, P, W.exp, 27 + a, y0 + h + 60, 12.5); pgT(g, P, W.word, 32 + a + 12 * 0.6 * W.exp.length, y0 + h + 68, 17); } else pgT(g, P, W.below + ' ' + W.word, 26, y0 + h + 68, 17);
  g.fillStyle = LDI.red; g.beginPath(); g.arc(at[0], at[1], 6.5, 0, Math.PI * 2); g.fill();
  pgHot(P, at[0] - 22, at[1] - 22, 44, 44, null, () => { LEDG.pin = { at: at.slice() }; return { move(u, v) { LEDG.pin.at = [Math.max(x0, Math.min(x0 + w, u)), Math.max(y0, Math.min(y0 + h, v))]; ledRefresh(P.page); },
    up(u, v, moved) { const p = LEDG.pin.at; LEDG.pin = null; ledRefresh(P.page); if (moved < 10 || !mp.bounds) return false; const b = mp.bounds, pick = (r, t) => r[0] + (r[1] - r[0]) * BigInt(Math.round(t * 1e6)) / 1000000n;
      const F = pick(b.f, 1 - (p[1] - y0) / h), S = pick(b.s, (p[0] - x0) / w); LEDG.mapZoom = 0; ledJump(() => teleBig(F, S, me, -1, -1, 0, null)); return true; } }; });
  pgBox(g, P, 170, 404, 110, 24, 'floors around me', () => { LEDG.mapZoom = 0; ledRefresh(P.page); }, 1, 13);
}

// ---------- what the finder, the books you carry and the letters do ----------
async function ledFind(v) {
  v = String(v || ''); LEDG.findText = v; if (!v.trim()) { ledRefresh(5); return; }
  const was = lastFind; LEDG.finding = true; LEDG.found = null; ledRefresh(5);
  try { findText = null; $('fText').value = v; await runFind(false); } catch (e) { toast('Could not find it: ' + e.message, 4000); }
  LEDG.finding = false; LEDG.found = lastFind !== was ? lastFind : null; if (!LEDG.found) { const m = $('fOut').textContent.trim(); if (m) toast(m.slice(0, 120), 4000); } ledRefresh(5);
}
function ledGoFound(k) { // to the book, which glows in front of you (no reader: tap it to have it in your hands)
  const set = volSet(); if (!set) return; k = k || 0; const v = set.vols[k], c = v.coords; closeAll(); teleport(c.floor, c.seg, c.side, set.recipeFor(k), c.vol, true); lookAtBook(c);
  glow.find = { side: c.side, shelf: c.shelf, vol: c.vol, floor: c.floor, seg: c.seg, kind: 'find', more: alsoFound(set.vols.filter((_, i) => i !== k).map(x => x.coords)) }; refreshGlows(); $('bResults').classList.remove('hidden');
}
function ledLetterBooks() { // the book in your hand first, then those you carry, the one you looked at last, the one found
  const out = [], add = b => { if (b && b.side != null && !out.some(x => sameBook(x, b))) out.push(b); };
  if (held && held.kind === 'book') add(held.book); CARRY.list.forEach(add); add(BK.c); if (lastFind && lastFind.vols[0]) add(Object.assign({ r: lastFind.recipeFor(0) }, lastFind.vols[0].coords)); return out;
}
const LDL = new Map();
function ledLetter(b) { // the line for one book, worked out once
  const key = keyOf(b.floor, b.seg, b.side) + '|' + b.shelf + '|' + b.vol; let L = LDL.get(key); if (L) return L; L = { key }; LDL.set(key, L);
  sharePlan({ c: b, page: 0, runs: [] }).then(p => { if (p.code) { const at = shareBase(); L.line = at ? at + '#' + p.code : p.code; L.what = at ? 'Link' : 'Code'; } else L.store = true; }, e => { L.err = e.why || e.message || 'It cannot be written down.'; }).then(() => ledRefresh(7));
  return L;
}
async function ledTear(b) {
  const L = ledLetter(b); if (L.line) { const ok = await copyText(L.line, L.what + ' (' + L.line.length + ' characters)'); LEDG.torn = { line: L.line, ok }; if (ok) { L.torn = true; ledRefresh(7); } return; }   // not copied: the copy panel offers the line to copy by hand
  if (L.store) { ledClose(true); await shareBook({ c: b, page: 0, runs: [] }); }
}
