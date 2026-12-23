// =====================================================================
// map: 2D and 3D, zoom from one segment to the whole library (log zoom), tap anywhere to teleport.
// Positions are exact big integers (BigInt) for the centre, plus a small float offset; nothing is lost at any zoom.
// =====================================================================
let labelSpot = (x, y) => y;
const mp = { outlineReady: () => !!olm.r && olm.r.key === olKey(), ver: 0, side: 0, cF: 0n, cS: 0n, oF: 0, oS: 0, z: -1.4, sel: null, mode: '2d', marks: [], you: null, bounds: null, gl: null, dragPx: [0, 0], hold: 0, holdT: 0 };
const mapC = $('mapC');
// map colours and lettering: marble cells with brass lines on dark stone, oxblood for you and what you pick
const MC = { out: '#2b2824', edge: '#c9a063', edge2: '#6e5230', lib: '#efece5', cellA: '#f3f0ea', cellB: '#e4dfd5', gap: '#c9bfa9', door: '#3a2f22', stair: '#a8874f', note: '#5e503c', grid: 'rgba(120,86,40,.42)', gridTxt: '#4a3d2b', halo: 'rgba(243,240,234,.92)', you: '#8c1f23', sel: '#8c1f23', origin: '#231b13', find: '#c0661d', ink: '#231b13', lead: 'rgba(35,27,19,.5)', beyond: '#cbc1ab', f: (px, w) => (w || 400) + ' ' + px + 'px Oswald, "Arial Narrow", sans-serif' };
const L10_2 = Math.log10(2);
// up close every floor of a segment is a square cell, easy to tap; from a thousand segments a screen on the map is true to scale, and there the
// library is as tall as it is wide. zF: the zoom of the floors, log10(floors per pixel); mp.z is that of the segments
const zF = z => { const H = BM.shape(G.layout), t = Math.max(0, Math.min(1, z / 3)); return z + Math.log10(H.seg / H.floor) * t * t * (3 - 2 * t); }, zAx = key => key === 'F' ? zF(mp.z) : mp.z;
const P10M = new Map();
const P10B = new Map(), P10wait = new Set();
function pow10(k, sync) { // 10^k as BigInt, cached in steps; huge powers come from the worker so the page never stalls (null until ready)
  if (!(k > 0)) return 1n; k = Math.floor(k); let v = P10M.get(k); if (v) return v;
  const base = k - (k % 1024); let b = P10B.get(base);
  if (!b && base > 20000 && !sync) { if (!P10wait.has(base)) { P10wait.add(base); call('pow10', { k: base }).then(r => { P10B.set(base, r.v); P10wait.delete(base); drawMapAny(); }).catch(() => P10wait.delete(base)); } return null; }
  if (!b) { b = 10n ** big(base); P10B.set(base, b); }
  v = b * 10n ** big(k - base); if (P10M.size > 64) P10M.clear(); if (P10B.size > 16) P10B.delete(P10B.keys().next().value); P10M.set(k, v); return v;
}
function bigLog(d) { // log10 |d| (d BigInt), -Infinity for 0
  if (d === 0n) return -Infinity; if (d < 0n) d = -d; let n = 0;
  for (let k = 4194304; k >= 512; k /= 2) { const x = d >> BigInt(k); if (x >> 64n) { d = x; n += k; } } // cut it down to its top 64 to 600 bits: far quicker than writing a huge number out
  return Math.log10(Number(d)) + n * L10_2;
}
function bigSci(m, e) { // BigInt nearest to m * 10^e (null while a huge power of ten is still coming from the worker)
  if (!m || !isFinite(m) || !isFinite(e)) return 0n;
  // work in logs so nothing overflows: m * 10^e = mant * 10^E with 1 <= |mant| < 10
  const L = Math.log10(Math.abs(m)) + e, E = Math.floor(L), mant = Math.sign(m) * Math.pow(10, L - E);
  if (E < 0) return 0n;
  if (E <= 15) return big(Math.round(mant * Math.pow(10, E)));
  const p = pow10(E - 15); return p == null ? null : big(Math.round(mant * 1e15)) * p;
}
// every Number -> BigInt goes through here: a non-finite number is a bug, reported instead of crashing the map
function big(x) { if (!Number.isFinite(x)) { logError('Map: a position became ' + x + ' (zoom ' + mp.z + '); it was ignored.'); return 0n; } return BigInt(Math.trunc(x)); }
async function powReady(z) { for (const e of [z, zF(z)]) await powReady1(e); }
// a finger is up to a few thousand pixels, or a part of one, from the middle: the powers a little above and below are fetched, too. Always one
// breath (setTimeout) before whoever waits tries again: a chain of promises alone would keep the page from hearing the worker's answer
async function powReady1(e) { for (const d of [-19, -15, -10]) { const k = Math.floor(e) + d, base = k - (k % 1024); if (k > 20000 && !P10B.has(base)) { const r = await call('pow10', { k: base }); P10B.set(base, r.v); } } await new Promise(r => setTimeout(r, 0)); }
// pixels from the view centre to a big-integer position (on one axis)
// bigLog is cached per holder (marker) and per centre version; when one number dwarfs the other the huge subtraction is skipped
function lgHold(h, key, v) { const k = '_l' + key; let r = h[k]; if (r === undefined) r = h[k] = bigLog(v); return r; }
function centreLg(key) { if (mp._lv !== mp.ver) { mp._lv = mp.ver; mp._lc = {}; } const k = key; let r = mp._lc[k]; if (r === undefined) r = mp._lc[k] = bigLog(key === 'S' ? mp.cS : mp.cF); return r; }
function dLog(v, c, h, key) {
  if (h) { const lv = lgHold(h, key, v), lc = centreLg(key);
    if (lc > 40 && lv < lc - 17) return { sg: c < 0n ? 1 : -1, lg: lc };
    if (lv > lc + 17) return { sg: v < 0n ? -1 : 1, lg: lv }; }
  const d = v - c; return d === 0n ? { sg: 0, lg: 0 } : { sg: d < 0n ? -1 : 1, lg: bigLog(d) }; }
function pxFrom(D, o, z) { if (!D.sg) return -o / Math.pow(10, z); if (D.lg - z > 7) return D.sg * 1e7; return D.sg * Math.pow(10, D.lg - z) - o / Math.pow(10, z); }
function mPx(m, key) { if (m._v !== mp.ver) { m._v = mp.ver; m._S = dLog(m.S, mp.cS, m, 'S'); m._F = dLog(m.F, mp.cF, m, 'F'); } return key === 'S' ? pxFrom(m._S, mp.oS, mp.z) : pxFrom(m._F, mp.oF, zF(mp.z)); }
function cellAt(px, c, o, z) { const dc = px * Math.pow(10, z) + o; if (Math.abs(dc) < 1e15) return c + big(Math.round(dc)); const d = bigSci(px, z); return d == null ? null : c + d; }
function clampB(v, r) { return v < r[0] ? r[0] : v > r[1] ? r[1] : v; }
function bigText(v) { // readable label for a BigInt
  const neg = v < 0n, a = neg ? -v : v;
  if (a < 10n ** 15n) return (neg ? '\u2212' : '') + Number(a).toLocaleString('en-US');
  const lg = bigLog(a), e = Math.floor(lg); let m = Math.pow(10, lg - e);
  return (neg ? '\u2212' : '') + m.toFixed(3) + '\u00d710^' + BM.fmtInt(e);
}
const bigToS = v => { const neg = v < 0n; return { v, neg }; };
async function toBigs(list) { const r = await call('tobig', { list: list.map(plain) }); return r.v; }
async function openMap() {
  mp.wantAll = false; openSheet('map'); mp.side = sideOf(st.z); mp.sel = null; $('mGoHere').classList.add('hidden'); $('mapInfo').textContent = 'Loading…';
  const [F, S] = await toBigs([st.floor, st.seg]); mp.you = { F, S, side: sideOf(st.z), fx: st.x / G.segLen };
  if (!mp.bounds || mp.bounds.sig !== layoutSig()) { const b = await mapCall('bounds', {}); mp.bounds = { f: b.f, s: b.s, sig: layoutSig() }; olm.r = null; }
  mp.ver++; mp.cF = F; mp.cS = S; mp.oF = 0; mp.oS = st.x / G.segLen - 0.5;
  // markers: origin, bookmarks, finder results
  const marks = [{ F: 0n, S: 0n, side: -1, kind: 'origin', name: 'origin' }];
  for (const b of bookmarks) { try { const c = await bmPlace(b); const [bf, bs] = await toBigs([c.floor, c.seg]); marks.push({ F: bf, S: bs, side: b.side, kind: 'bm', name: b.name }); } catch (e) { } }
  if (lastFind) { const vs = lastFind.vols.slice(0, 12); const bb = await toBigs(vs.flatMap(v => [v.coords.floor, v.coords.seg])); vs.forEach((v, k) => marks.push({ F: bb[2 * k], S: bb[2 * k + 1], side: v.coords.side, kind: 'find', name: vs.length > 1 ? 'found vol ' + (k + 1) : 'found' })); }
  mp.marks = marks;
  mp.hush = true; setMapSide(mp.side); setMapMode(mp.mode); if (mp.wantAll) { mp.wantAll = false; $('mAll').onclick(); } mp.hush = false; infoLine(); // one drawing, in the next frame, instead of three in this task
}
function setMapSide(s) { mp.side = s; $('mSide0').classList.toggle('on', s === 0); $('mSide1').classList.toggle('on', s === 1); drawMapAny(); }
function setMapMode(m) {
  requestAnimationFrame(() => drawMapAny()); mp.mode = m; $('m2d').classList.toggle('on', m === '2d'); $('m3d').classList.toggle('on', m === '3d'); mapC.classList.toggle('hidden', m !== '2d'); $('map3').classList.toggle('hidden', m !== '3d'); if (m === '3d') map3Init(); drawMapAny(); }
function drawMapAny() { if (mp.hush || $('map').classList.contains('hidden')) return; if (mp.mode === '3d') map3Draw(); else drawMap(mapC, mp.side, true); }
function infoLine() {
  const [sw, sh] = viewPx(), N = mp.z + Math.log10(sw), M = zF(mp.z) + Math.log10(sh);
  $('mapScale').innerHTML = mp.z < 0 ? `1 segment = ${Math.round(Math.pow(10, -mp.z))} px` : `1 screen \u2248 ${bigExp(N).replace(/^10\^(.*)$/, '10<sup>$1</sup>')} segments \u00d7 ${bigExp(M).replace(/^10\^(.*)$/, '10<sup>$1</sup>')} floors`;
  if (!mp.sel && !mp.hold) { if (mp._ct !== mp.ver) { mp._ct = mp.ver; mp._ctx = 'Centre: floor ' + bigText(mp.cF) + ', segment ' + bigText(mp.cS) + '. Tap to pick a place.'; } $('mapInfo').textContent = mp._ctx; }
  updateZoomBar();
}
// ---- grid numbers: q = floor(c / 10^k) (small or just its last digits) and the fraction of the way to the next line.
// Small numbers are worked out here; huge ones in a private worker so the page never stalls.
function gridCalc(c, p) { const q0 = c / p, rem = c - q0 * p, aq = q0 < 0n ? -q0 : q0, small = aq < 1000000000000n, ar = rem < 0n ? -rem : rem;
  return { small, qn: small ? Number(q0) : 0, tail: Number(((q0 % 10000n) + 10000n) % 10000n), neg: q0 < 0n, fr: Number(ar * 1000000000000000n / p) / 1e15 * (rem < 0n ? -1 : 1) }; }
let gw = null; const gwPend = new Map(); let gwId = 0; const gridMem = { S: null, F: null, busy: { S: null, F: null } };
function gridWorker() {
  if (gw) return gw;
  const src = 'const gridCalc=' + gridCalc.toString() + ';const P=new Map();onmessage=e=>{const{id,c,k}=e.data;let p=P.get(k);if(!p){p=10n**BigInt(k);if(P.size>4)P.clear();P.set(k,p);}postMessage({id,r:gridCalc(c,p)});};';
  gw = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))); gw.onmessage = e => { const f = gwPend.get(e.data.id); if (f) { gwPend.delete(e.data.id); f(e.data.r); } }; return gw;
}
function gridRes(axis, c, k) {
  if (c === 0n) return { small: true, qn: 0, tail: 0, neg: false, fr: 0 };
  const key = mp.ver + ':' + k, m = gridMem[axis];
  if (m && m.key === key) return m.r;
  const dig = centreLg(axis); // digits of the centre
  if (k <= 20000 && (!(dig > 0) || dig * Math.max(1, k) < 2.5e7)) { const r = gridCalc(c, pow10(k, true)); gridMem[axis] = { key, k, r }; return r; }
  if (!gridMem.busy[axis]) { // one request at a time; the latest settings are asked for when it returns
    gridMem.busy[axis] = key; const id = ++gwId;
    gwPend.set(id, r => { gridMem.busy[axis] = null; gridMem[axis] = { key, k, r }; drawMapAny(); });
    gridWorker().postMessage({ id, c, k });
  }
  return m && m.k === k ? m.r : null; // slightly old numbers for this spacing, or none yet
}
// draw the map for one gallery side into a canvas (also used as the 3D map's wall texture)
function drawMap(cv, side, screen) {
  const dpr = screen ? (window.devicePixelRatio || 1) : 1, W = screen ? cv.clientWidth : cv.width, Hh = screen ? cv.clientHeight : cv.height;
  if (!W || !Hh) return;
  if (screen && (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(Hh * dpr))) { cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const z = mp.z, cpp = Math.pow(10, z), cx = W / 2 + mp.dragPx[0], cy = Hh / 2 + mp.dragPx[1];
  const txt_ = (t, x, y) => { g.save(); g.lineJoin = 'round'; g.lineWidth = 3.5; g.strokeStyle = MC.halo; g.strokeText(t, x, y); g.restore(); g.fillText(t, x, y); };
  g.fillStyle = MC.out; g.fillRect(0, 0, W, Hh); let regionParts = []; const pts = [], used = []; // marker spots; label boxes already drawn (later labels move until clear)
  // the library (outside it: beyond the end)
  if (mp.bounds) {
    // the library's real shape (a square: as tall as it is wide), with a solid edge
    const known = outlinePx(), bb = mp.bounds, zf = zF(z), hf = 0.5 / Math.pow(10, zf), ol = known || [[bPx(bb.s[0], mp.cS, mp.oS, z) - 0.5 / cpp, bPx(bb.s[1], mp.cS, mp.oS, z) + 0.5 / cpp, -bPx(bb.f[1], mp.cF, mp.oF, zf) - hf, -bPx(bb.f[0], mp.cF, mp.oF, zf) + hf]]; let x0, x1, y0, y1;
    { x0 = Infinity; x1 = -Infinity; y0 = Infinity; y1 = -Infinity; const R = ol.map(r => [Math.max(-10, cx + r[0]), Math.min(W + 10, cx + r[1]), Math.max(-10, cy + r[2]), Math.min(Hh + 10, cy + r[3])]).filter(r => r[1] > r[0] && r[3] > r[2]);
      g.strokeStyle = MC.edge2; g.lineWidth = 7; R.forEach(r => g.strokeRect(r[0], r[2], r[1] - r[0], r[3] - r[2])); g.strokeStyle = MC.edge; g.lineWidth = 4; R.forEach(r => g.strokeRect(r[0], r[2], r[1] - r[0], r[3] - r[2]));
      g.fillStyle = MC.lib; R.forEach(r => { g.fillRect(r[0] - 0.5, r[2] - 0.5, r[1] - r[0] + 1, r[3] - r[2] + 1); /* half a pixel over: no seam between two pieces */ x0 = Math.min(x0, r[0]); x1 = Math.max(x1, r[1]); y0 = Math.min(y0, r[2]); y1 = Math.max(y1, r[3]); });
      mp.olDrawn = known ? R.map(r => [r[0] - cx, r[1] - cx, r[2] - cy, r[3] - cy]) : null; if (!R.length) { x0 = y0 = 0; x1 = y1 = -1; } }
    // name the shaded part (outside the library) in the middle of its biggest piece, never at a marker
    const parts = [[0, 0, Math.max(0, x0), Hh], [Math.min(W, x1), 0, W - Math.min(W, x1), Hh], [0, 0, W, Math.max(0, y0)], [0, Math.min(Hh, y1), W, Hh - Math.min(Hh, y1)]].filter(p => p[2] > 90 && p[3] > 24).sort((a, b) => b[2] * b[3] - a[2] * a[3]);
    regionParts = parts; }
  // segment cells when zoomed in (with doorway and stairwell marks)
  const cs = 1 / cpp;
  if (cs >= 6) {
    const s0 = Math.floor((-cx) * cpp + mp.oS) - 1, s1 = Math.ceil((W - cx) * cpp + mp.oS) + 1, f0 = Math.floor(-(Hh - cy) * cpp + mp.oF) - 1, f1 = Math.ceil(cy * cpp + mp.oF) + 1;
    for (let f = f0; f <= f1; f++) for (let s = s0; s <= s1; s++) {
      const px = cx + (s - mp.oS) * cs - cs / 2, py = cy - (f - mp.oF) * cs - cs / 2;
      if (mp.olDrawn) { const mx = px + cs / 2 - cx, my = py + cs / 2 - cy; if (!mp.olDrawn.some(r => mx > r[0] && mx < r[1] && my > r[2] && my < r[3])) continue; } // past the end: stays shaded
      g.fillStyle = (s + f) & 1 ? MC.cellA : MC.cellB; g.fillRect(px + 0.5, py + 0.5, cs - 1, cs - 1);
      if (cs >= 26) { const a = side ? cs - cs * 0.06 : cs * 0.02; g.fillStyle = MC.door; g.fillRect(px + (side ? cs - cs * 0.05 : cs * 0.005), py + cs * 0.5, cs * 0.02, cs * 0.45); g.fillStyle = MC.stair; g.fillRect(px + (side ? cs - cs * 0.03 : cs * 0.03), py + cs * 0.5, cs * 0.02, cs * 0.45); if (cs > 60) { g.fillStyle = MC.note; g.font = MC.f(11); g.fillText('stairs, beds', px + (side ? cs * 0.55 : cs * 0.06), py + cs * 0.42); } }
    }
  }
  // grid lines at powers of ten, with labels
  g.strokeStyle = MC.grid; g.lineWidth = 1; g.fillStyle = MC.gridTxt; g.font = MC.f(12);
  const lines = (axis, c, o, span) => { const z = zAx(axis), k = Math.max(0, Math.ceil(z + Math.log10(90))), step = Math.pow(10, k - z); // pixels between lines
    // grid labels for one axis: the big-number part comes from gridRes (a worker when the numbers are huge)
    const out = [], R = gridRes(axis, c, k); if (!R) return out;
    const { small, qn, tail, neg, fr } = R; const off = -fr * step - (z < 300 ? o * Math.pow(10, -z) : 0); const n = Math.ceil(span / step) + 1;
    const lab = i => { if (small) { const q = qn + i; if (k === 0 || q === 0) return (q < 0 ? '\u2212' : '') + Math.abs(q).toLocaleString('en-US'); const e = k + Math.floor(Math.log10(Math.abs(q))); return k < 13 && Math.abs(q) * Math.pow(10, k) < 1e15 ? (q * Math.pow(10, k)).toLocaleString('en-US').replace('-', '\u2212') : (q < 0 ? '\u2212' : '') + (Math.abs(q) / Math.pow(10, e - k)).toFixed(2) + '\u00d710^' + BM.fmtInt(e); } const t = ((tail + (neg ? -i : i)) % 10000 + 10000) % 10000; return (neg ? '\u2212' : '') + '\u2026' + String(t).padStart(4, '0') + (k ? '\u00d710^' + BM.fmtInt(k) : ''); };
    if (n > 400) return out;
    for (let i = -n; i <= n; i++) { const pos = off + i * step; if (Math.abs(pos) > span) continue; out.push({ pos, t: lab(i) }); }
    return out;
  };
  lines('S', mp.cS, mp.oS, W / 2 + 40).forEach(l => { const x = cx + l.pos; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, Hh); g.stroke(); txt_(l.t, x + 4, Hh - 7); used.push({ x: x + 3 + g.measureText(l.t).width / 2, y: Hh - 6, w: g.measureText(l.t).width }); });
  lines('F', mp.cF, mp.oF, Hh / 2 + 40).forEach(l => { const y = cy - l.pos; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); if (y - 3 > Hh - 22 || y - 3 < 12) return; txt_(l.t, 5, y - 4); used.push({ x: 4 + g.measureText(l.t).width / 2, y: y - 3, w: g.measureText(l.t).width }); });
  // markers (clamped to the edge with an arrow when off screen)
  const mark = (m, col, label, big, glowing) => {
    let x = cx + mPx(m, 'S'), y = cy - mPx(m, 'F'); const off = x < 12 || x > W - 12 || y < 12 || y > Hh - 12;
    const ex = Math.max(14, Math.min(W - 14, x)), ey = Math.max(14, Math.min(Hh - 14, y)); pts.push([ex, ey]);
    if (glowing) { const gr = g.createRadialGradient(ex, ey, 0, ex, ey, 16); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(ex, ey, 16, 0, 7); g.fill(); }
    g.fillStyle = col; g.beginPath(); if (off) { const a = Math.atan2(y - ey, x - ex); g.moveTo(ex + Math.cos(a) * 10, ey + Math.sin(a) * 10); g.lineTo(ex + Math.cos(a + 2.5) * 8, ey + Math.sin(a + 2.5) * 8); g.lineTo(ex + Math.cos(a - 2.5) * 8, ey + Math.sin(a - 2.5) * 8); } else g.arc(ex, ey, big ? 6 : 5, 0, 7); g.fill();
    g.font = MC.f(13, big ? 600 : 400); g.fillStyle = MC.ink; const tw = g.measureText(label).width, lx = Math.max(4, Math.min(W - tw - 4, ex + 9)), ly = Math.max(12, labelSpot(lx + tw / 2, ey - 7, tw));
    if (ly !== ey - 7) { g.strokeStyle = MC.lead; g.lineWidth = 1; g.beginPath(); g.moveTo(ex, ey); g.lineTo(lx, ly - 4); g.stroke(); }
    txt_(label, lx, ly);
  };
  labelSpot = (x, y, w) => { const free = yy => !used.some(u => Math.abs(u.x - x) < (u.w + w) / 2 + 4 && Math.abs(u.y - yy) < 14); let yy = y; for (let k = 0; k < 40 && !free(yy); k++) yy = y + (k & 1 ? -1 : 1) * Math.ceil((k + 1) / 2) * 15; if (yy < 12 || yy > Hh - 4) yy = y; used.push({ x, y: yy, w }); return yy; };
  if (mp.you && mp.you.side === side) mark(mp.you, MC.you, 'you', true, false);
  mp.marks.forEach(m => { if (m.side !== -1 && m.side !== side) return; mark(m, m.kind === 'bm' ? T.glowColor : m.kind === 'find' ? MC.find : MC.origin, m.name.slice(0, 22), false, m.kind !== 'origin'); });
  if (mp.you && mp.you.side === side) { const x = Math.max(14, Math.min(W - 14, cx + mPx(mp.you, 'S'))), y = Math.max(14, Math.min(Hh - 14, cy - mPx(mp.you, 'F'))); if (Math.abs(cx + mPx(mp.you, 'S') - x) < 1 && Math.abs(cy - mPx(mp.you, 'F') - y) < 1) { g.fillStyle = MC.you; g.strokeStyle = MC.edge; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); g.stroke(); } }
  // name the shaded part last, inside its biggest piece, clear of marker labels, grid labels and the canvas edge
  g.font = MC.f(13, 300);
  outer: for (const p of regionParts) for (const txt of ['beyond the end of the library', 'beyond the end', 'beyond']) {
    const tw = g.measureText(txt).width; if (tw + 8 > p[2]) continue;
    const x = Math.max(p[0] + 4, Math.min(p[0] + p[2] - tw - 4, p[0] + p[2] / 2 - tw / 2)); if (x < 4 || x + tw > W - 4) continue;
    const top = Math.max(p[1] + 16, 18), bot = Math.min(p[1] + p[3] - 6, Hh - 22), mid = Math.max(top, Math.min(bot, p[1] + p[3] / 2));
    for (let k = 0; k < 40; k++) { const y = mid + (k & 1 ? -1 : 1) * Math.ceil(k / 2) * 15; if (y < top || y > bot) continue;
      if (used.some(u => Math.abs(u.x - (x + tw / 2)) < (u.w + tw) / 2 + 6 && Math.abs(u.y - y) < 16) || pts.some(q => q[0] > x - 10 && q[0] < x + tw + 10 && Math.abs(q[1] - y + 4) < 14)) continue;
      g.fillStyle = MC.beyond; g.fillText(txt, x, y); used.push({ x: x + tw / 2, y, w: tw }); break outer; }
  }
  if (mp.sel && mp.sel.side === side) { g.strokeStyle = MC.sel; g.lineWidth = 2; const x = cx + mPx(mp.sel, 'S'), y = cy - mPx(mp.sel, 'F'); g.beginPath(); g.arc(x, y, 9, 0, 7); g.stroke(); g.beginPath(); g.moveTo(x - 14, y); g.lineTo(x + 14, y); g.moveTo(x, y - 14); g.lineTo(x, y + 14); g.stroke(); }
}
// pan / pinch / wheel on the 2D map
// Zoom is stored as z = log10(segments per pixel). It moves on an accelerating scale: w = z + 2.2 up to 3, then w = 3 + 3 ln(zz / 3), so that
// one step of "w" multiplies the exponent itself by a fixed amount. That is how 1.3 million orders of magnitude fit in under a minute.
const ZMIN = -2.2;
const zzToW = zz => zz <= 3 ? zz : 3 + 3 * Math.log(zz / 3), wToZz = w => w <= 3 ? Math.max(0, w) : 3 * Math.exp((w - 3) / 3);
const zToW = z => zzToW(z - ZMIN), wToZ = w => wToZz(w) + ZMIN;
const wMaxNow = () => zToW(mapZMax());
const wGain = w => w < 3 ? 1 : Math.min(6, 1 + (w - 3) * 0.4); // wheel / pinch / button steps get bigger once the exponent is large
let zoomPrimeT = 0;
function setZ(nz, px, py) { // new zoom; (px, py) is the point under the fingers that should stay put (pixels from the centre)
  nz = Math.max(ZMIN, Math.min(mapZMax(), nz)); if (!Number.isFinite(nz) || nz === mp.z) return;
  if (px || py) { // keep the point under the fingers where it is: go there at the old scale, come back at the new one
    if (!shiftCenter(px, py)) { powReady(mp.z).catch(() => { }); px = py = 0; }
    mp.z = nz; if (px || py) shiftCenter(-px, -py);
  } else mp.z = nz;
  drawMapAny(); infoLine();
  clearTimeout(zoomPrimeT); zoomPrimeT = setTimeout(() => { if (mp.z > 20000) powReady(mp.z).then(() => drawMapAny()).catch(() => { }); }, 200);
}
function zoomW(dw, px, py) { setZ(wToZ(Math.max(0, Math.min(wMaxNow(), zToW(mp.z) + dw))), px, py); }
function zoomAt(px, py, factor, boost) { // factor > 1 zooms in (pinch / wheel / buttons); the exponent changes faster the larger it is
  zoomW(-Math.log10(factor) * wGain(zToW(mp.z)) * (boost || 1), px, py);
}
mp.setW = (w) => setZ(wToZ(w), 0, 0); mp.zoomAt = (x, y, f, b) => zoomAt(x, y, f, b); mp.wMax = wMaxNow; mp.w = () => zToW(mp.z);
// hold-to-zoom: speed grows the longer it is held (dir: -1 out, +1 in). mp.holdStep(dir, seconds) is also what the tests drive.
mp.holdStep = (dir, dt) => { mp.holdT += dt; const rate = Math.min(10, 1 + mp.holdT); zoomW(-dir * rate * dt, 0, 0); };
let holdRaf = 0, holdLast = 0;
function holdTick(t) { if (!mp.hold) { holdRaf = 0; return; } const dt = Math.min(0.1, (t - holdLast) / 1000); holdLast = t; mp.holdStep(mp.hold, dt); holdRaf = requestAnimationFrame(holdTick); }
function holdStart(dir) { if (mp.hold) return; mp.hold = dir; mp.holdT = 0; holdLast = performance.now(); holdRaf = requestAnimationFrame(holdTick); }
function holdStop() { if (!mp.hold) return; mp.hold = 0; mp.holdT = 0; drawMapAny(); infoLine(); }
function shiftCenter(dxPx, dyPx) { // move the centre by a screen offset (pixels, y down)
  let wait = false;
  const apply = (c, o, d, z) => { const t = o + d * Math.pow(10, z); if (Math.abs(t) < 1e12) { const w = Math.trunc(t); return [c + big(w), t - w]; } const b = bigSci(d, z); if (b == null) { wait = true; return [c, o]; } return [c + b, o]; };
  const pS = apply(mp.cS, mp.oS, dxPx, mp.z), pF = apply(mp.cF, mp.oF, -dyPx, zF(mp.z)); if (wait) return false;
  mp.ver++; [mp.cS, mp.oS] = pS; [mp.cF, mp.oF] = pF;
  if (mp.bounds) { mp.cS = clampB(mp.cS, mp.bounds.s); mp.cF = clampB(mp.cF, mp.bounds.f); }
  return true;
}
function mapZMax() { if (!mp.bounds) return 6; const b = mp.bounds; if (b._w === undefined) { b._w = bigLog(b.s[1] - b.s[0]); const H = BM.shape(G.layout); b._h = bigLog(b.f[1] - b.f[0]) - Math.log10(H.seg / H.floor); } return Math.max(b._w - Math.log10(Math.max(200, mapC.clientWidth || 360)), b._h - Math.log10(Math.max(200, mapC.clientHeight || 400))) + 0.15; }
// The library's shape comes from a worker of the map's own (so a teleport never waits for the map): pixel rectangles around
// one view centre at one zoom. While a new answer is on its way the last one is moved and scaled to the view.
const olm = { r: null, busy: false, w: null, id: 0, wait: new Map() };
function mapCall(op, data, part) {
  if (!olm.w) { olm.w = new Worker(URL.createObjectURL(new Blob([$('mathsrc').textContent + '\n' + $('wsrc').textContent], { type: 'text/javascript' }))); olm.w.onmessage = e => { const p = olm.wait.get(e.data.id); if (!p) return; if (e.data.partial) { p[2] && p[2](e.data); return; } olm.wait.delete(e.data.id); if (e.data.ok) p[0](e.data); else p[1](new Error(e.data.error || 'Map worker error')); }; olm.w.onerror = e => logError('Map worker: ' + (e.message || 'error')); }
  const id = ++olm.id; return new Promise((res, rej) => { olm.wait.set(id, [res, rej, part]); olm.w.postMessage(Object.assign({ id, op, L: G.layout }, data)); });
}
const olKey = () => mp.ver + ':' + mp.z;
// pixels from the view centre to a big position on one axis (a shift and one multiplication, however long the numbers are)
function bPx(v, c, o, z) { const s = Math.max(0, Math.floor(z / L10_2) - 60), n = Number(s ? (v - c) >> BigInt(s) : v - c) * Math.pow(10, s * L10_2 - z); return Math.max(-1e30, Math.min(1e30, n)) - o * Math.pow(10, -z); }
function outlinePx() { // [x0, x1, y0, y1] from the view centre, y down; null until the first answer
  const key = olKey(), r = olm.r;
  if ((!r || r.key !== key) && !olm.busy) {
    olm.busy = true; const a = { key, F: mp.cF, S: mp.cS, z: mp.z, zf: zF(mp.z) };
    mapCall('outline', { F: a.F, S: a.S, z: a.z, zf: a.zf }).then(x => { a.rects = x.rects; olm.r = a; olm.busy = false; drawMapAny(); }).catch(e => { olm.busy = false; logError('Map edges: ' + e.message); });
  }
  if (!r) return null; const k2 = key + ':' + mp.oS + ':' + mp.oF; if (r.k2 === k2) return r.now;
  const zf = zF(mp.z), k = Math.pow(10, r.z - mp.z), kf = Math.pow(10, r.zf - zf), dx = bPx(r.S, mp.cS, mp.oS, mp.z), dy = -bPx(r.F, mp.cF, mp.oF, zf); r.k2 = k2;
  return r.now = Math.abs(r.z - mp.z) < 3.5 && Math.abs(dx) + Math.abs(dy) < 5e6 ? r.rects.map(q => [q[0] * k + dx, q[1] * k + dx, q[2] * kf + dy, q[3] * kf + dy]) : null; // too old to be moved: the plain outer rectangle is drawn meanwhile
}
// a tap on or near the drawn edge snaps to the exact edge: which way on each axis (0 = no snap)
function edgeSnap(px, py) {
  const R = mp.olDrawn; if (!R || !R.length || Math.pow(10, -mp.z) >= 6) return { S: 0, F: 0 }; // zoomed in so far that a tap hits one segment: no snapping
  const inside = (x, y) => R.some(r => x >= r[0] && x <= r[1] && y >= r[2] && y <= r[3]), T = 14; let S = 0, F = 0, dS = T, dF = T;
  for (const r of R) {
    if (py >= r[2] - T && py <= r[3] + T) { if (Math.abs(px - r[1]) < dS && !inside(r[1] + 3, Math.max(r[2], Math.min(r[3], py)))) { dS = Math.abs(px - r[1]); S = 1; } if (Math.abs(px - r[0]) < dS && !inside(r[0] - 3, Math.max(r[2], Math.min(r[3], py)))) { dS = Math.abs(px - r[0]); S = -1; } }
    if (px >= r[0] - T && px <= r[1] + T) { if (Math.abs(py - r[2]) < dF && !inside(Math.max(r[0], Math.min(r[1], px)), r[2] - 3)) { dF = Math.abs(py - r[2]); F = 1; } if (Math.abs(py - r[3]) < dF && !inside(Math.max(r[0], Math.min(r[1], px)), r[3] + 3)) { dF = Math.abs(py - r[3]); F = -1; } }
  }
  return { S, F };
}
function pickAt(px, py, side) { // px, py: offset from the view centre in pixels
  const s0 = cellAt(px, mp.cS, mp.oS, mp.z), f0 = cellAt(-py, mp.cF, mp.oF, zF(mp.z)); if (s0 === null || f0 === null) { powReady(mp.z).then(() => pickAt(px, py, side)); $('mapInfo').textContent = 'Working…'; return null; }
  const S = clampB(s0, mp.bounds ? mp.bounds.s : [-(10n ** 9n), 10n ** 9n]), F = clampB(f0, mp.bounds ? mp.bounds.f : [-(10n ** 9n), 10n ** 9n]);
  mp.sel = { F, S, side, snap: edgeSnap(px, py), out: !!mp.olDrawn && !mp.olDrawn.some(r => px >= r[0] && px <= r[1] && py >= r[2] && py <= r[3]) }; showPick(); drawMapAny(); return mp.sel;
}
function showPick() {
  const s = mp.sel, sn = s.snap || {}, on = (sn.F ? (sn.F > 0 ? 'highest floor' : 'lowest floor') : '') + (sn.F && sn.S ? ', ' : '') + (sn.S ? (sn.S > 0 ? 'highest segment' : 'lowest segment') : '');
  $('mapInfo').innerHTML = `${esc(sideName(s.side))} · floor <b>${esc(bigText(s.F))}</b> · segment <b>${esc(bigText(s.S))}</b>` + (on ? ` · <b>on the edge</b> (${on})` : s.out ? ' · past the end: you will land at the edge' : '');
  $('mGoHere').classList.remove('hidden');
}
(function mapInput() {
  const pts = new Map(); let pinch0 = 0, moved = false, mid = null;
  mapC.addEventListener('pointerdown', e => { mapC.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY }); moved = false; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); } });
  mapC.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) return; const r = mapC.getBoundingClientRect();
    if (pts.size === 1) { mp.dragPx[0] += e.clientX - p.x; mp.dragPx[1] += e.clientY - p.y; }
    p.x = e.clientX; p.y = e.clientY; if (Math.hypot(p.x - p.sx, p.y - p.sy) > 8) moved = true;
    if (pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch0) { foldDrag(); zoomAt((a.x + b.x) / 2 - r.left - r.width / 2, (a.y + b.y) / 2 - r.top - r.height / 2, d / pinch0, 2); pinch0 = d; } }
    drawMapAny();
  });
  const up = e => {
    const p = pts.get(e.pointerId); pts.delete(e.pointerId); if (pts.size < 2) pinch0 = 0;
    foldDrag();
    if (p && !moved && e.type === 'pointerup') { const r = mapC.getBoundingClientRect(); pickAt(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2, mp.side); }
    drawMapAny(); infoLine(); if (mp.sel) showPick();
  };
  mapC.addEventListener('pointerup', up); mapC.addEventListener('pointercancel', up);
  mapC.addEventListener('wheel', e => { e.preventDefault(); const r = mapC.getBoundingClientRect(); zoomAt(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2, e.deltaY < 0 ? 1.25 : 0.8, wheelBoost()); }, { passive: false });
})();
let wheelN = 0, wheelT = 0; // a run of wheel ticks speeds up
function wheelBoost() { const t = performance.now(); wheelN = t - wheelT < 300 ? wheelN + 1 : 0; wheelT = t; return Math.min(8, 1 + wheelN * 0.3); }
function foldDrag() { if (mp.dragPx[0] || mp.dragPx[1]) { if (shiftCenter(-mp.dragPx[0], -mp.dragPx[1])) mp.dragPx = [0, 0]; else powReady(mp.z).then(() => { foldDrag(); drawMapAny(); infoLine(); }).catch(() => { }); } }
$('mZin').onclick = () => zoomAt(0, 0, 2); $('mZout').onclick = () => zoomAt(0, 0, 0.5);

// ---- zoom bar: hold buttons and a log-of-log slider (0 = one segment ... 100% = the whole library)
const expText = n => n < 10 ? n.toFixed(1).replace(/\.0$/, '') : BM.fmtInt(Math.round(n));
const bigExp = n => n < 4 ? Math.round(Math.pow(10, n)).toLocaleString('en-US') : '10^' + expText(n);
function viewPx() { return mp.mode === '3d' ? [768, 768] : [mapC.clientWidth || 360, mapC.clientHeight || 400]; }
(function zoomBar() {
  const bar = document.createElement('div'); bar.id = 'mapZoom';
  bar.innerHTML = '<button type="button" id="mHoldOut" aria-label="Hold to zoom out">Out</button><div id="mzW"><input type="range" id="mzS" min="0" max="1000" step="1" value="0" aria-label="Zoom, from one segment to the whole library"><div id="mzT"></div></div><button type="button" id="mHoldIn" aria-label="Hold to zoom in">In</button>';
  const mb = $('mapBar'); mb.parentNode.insertBefore(bar, mb);
  const hb = (id, dir) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) { } holdStart(dir); }); ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => b.addEventListener(n, holdStop)); b.addEventListener('contextmenu', e => e.preventDefault()); };
  hb('mHoldOut', -1); hb('mHoldIn', 1);
  const sl = $('mzS'); let busy = false;
  sl.addEventListener('pointerdown', () => { mp.sliding = 1; }); ['pointerup', 'pointercancel'].forEach(n => sl.addEventListener(n, () => { mp.sliding = 0; }));
  sl.addEventListener('input', () => { mp.dragPx = [0, 0]; if (busy) return; busy = true; requestAnimationFrame(() => { busy = false; const f = +sl.value / 1000; mp.setW(f * wMaxNow()); }); });
  sl.addEventListener('change', () => { const f = +sl.value / 1000; mp.setW(f * wMaxNow()); });
})();
let tickKey = '';
function updateZoomBar() {
  const sl = $('mzS'); if (!sl) return; const wm = wMaxNow(), [sw] = viewPx(), ls = Math.log10(sw);
  if (!mp.sliding) sl.value = Math.round(Math.max(0, Math.min(1, zToW(mp.z) / wm)) * 1000);
  const top = mapZMax() + ls, key = Math.round(top) + ':' + sw; if (key === tickKey) return; tickKey = key;
  const at = e => Math.max(0, Math.min(100, zToW(e - ls) / wm * 100)); // position of 10^e segments per screen
  const all = [[0, '1', 'translateX(0)', 0], [3, '10^3'], [1000, '10^1,000'], [100000, '10^100,000'], [top, '10^' + BM.fmtInt(Math.round(top)), 'translateX(-100%)', 100]].map(t => [t[0], t[1], t[2], t[3] != null ? t[3] : at(t[0])]);
  const ticks = []; let lastP = -99; all.forEach((t, i) => { const last = i === all.length - 1; if (i && !last && (t[3] - lastP < 17 || all[all.length - 1][3] - t[3] < 30 || t[0] > top * 0.8)) return; if (last && t[3] - lastP < 1) return; ticks.push(t); lastP = t[3]; });
  $('mzT').innerHTML = ticks.map(t => `<span style="left:${t[3]}%;${t[2] ? 'transform:' + t[2] : ''}">${t[1]}</span>`).join('');
}

$('mAll').onclick = () => { if (!mp.bounds) mp.wantAll = true;   // tapped before the size of the library is known: openMap() does it again when it is
  mp.ver++; mp.cF = 0n; mp.cS = 0n; mp.oF = mp.oS = 0; mp.z = mapZMax(); mp.dragPx = [0, 0]; powReady(mp.z).then(() => drawMapAny()).catch(() => {}); drawMapAny(); infoLine(); };
$('mMe').onclick = () => { mp.wantAll = false; if (!mp.you) return; mp.ver++; mp.cF = mp.you.F; mp.cS = mp.you.S; mp.oF = 0; mp.oS = mp.you.fx - 0.5; mp.z = -1.4; drawMapAny(); infoLine(); };
$('mSide0').onclick = () => setMapSide(0); $('mSide1').onclick = () => setMapSide(1);
$('m2d').onclick = () => setMapMode('2d'); $('m3d').onclick = () => setMapMode('3d');
$('bMap').onclick = openMap;
window.addEventListener('resize', () => drawMapAny());
// teleport to the picked place (exact floor and segment), standing on the walkway facing the shelves
$('mGoHere').onclick = () => { if (!mp.sel) return; openTele(mp.sel); };
function openTele(sel) {
  openSheet('goto'); $('gMsg').textContent = '';
  const fits = v => (v < 0n ? -v : v) < 10n ** 30n; // never write out huge numbers on the main thread
  $('gFloor').value = fits(sel.F) ? sel.F.toString() : ''; $('gSeg').value = fits(sel.S) ? sel.S.toString() : '';
  $('gFloor').placeholder = fits(sel.F) ? '' : 'the picked floor'; $('gSeg').placeholder = fits(sel.S) ? '' : 'the picked segment';
  $('gSide').value = String(sel.side); mp.tele = { F: sel.F, S: sel.S, side: sel.side, fText: $('gFloor').value, sText: $('gSeg').value, snap: sel.snap };
  const sn = sel.snap || {}; $('gPicked').innerHTML = `Picked on the map: ${esc(sideName(sel.side))}, ${sn.F ? 'the <b>' + (sn.F > 0 ? 'highest' : 'lowest') + ' floor</b> there' : 'floor <b>' + esc(bigText(sel.F)) + '</b>'}, ${sn.S ? 'the <b>' + (sn.S > 0 ? 'highest' : 'lowest') + ' segment</b> there' : 'segment <b>' + esc(bigText(sel.S)) + '</b>'}. <button type="button" class="num-btn" id="gFullF">all floor digits</button> <button type="button" class="num-btn" id="gFullS">all segment digits</button>`;
  $('gPicked').classList.remove('hidden');
  $('gFullF').onclick = async () => { const [f] = (await call('frombig', { list: [sel.F] })).s; openFullNumber(BM.sNorm(f), 'Floor'); };
  $('gFullS').onclick = async () => { const [s] = (await call('frombig', { list: [sel.S] })).s; openFullNumber(BM.sNorm(s), 'Segment'); };
}
$('mGoTo').onclick = () => { mp.tele = null; $('gFloor').placeholder = ''; $('gSeg').placeholder = ''; $('gPicked').classList.add('hidden'); $('gFloor').value = BM.isSmall(st.floor) ? BM.sNum(st.floor) : ''; $('gSeg').value = BM.isSmall(st.seg) ? BM.sNum(st.seg) : ''; $('gSide').value = String(sideOf(st.z)); $('gMsg').textContent = ''; openSheet('goto'); };
async function teleBig(F, S, side, shelf, vol, page, snap) { // floor and segment as BigInt (a pick on the map, or typed)
  const [f, s] = await withWork('Working out the place…', prog => call('frombig', { list: [F, S] }, m => prog(m.progress)).then(r => r.s.map(BM.sNorm)), 20000);
  return teleAt(f, s, side, shelf, vol, page, snap);
}
// go to an exact floor and segment. A pick on the library's edge line goes to the very last place there; a place past the
// end goes to the exact edge (one number moved, the other kept). Either way you stand next to the edge, looking at it.
async function teleAt(f, s, side, shelf, vol, page, snap) {
  const want = shelf >= 0 && vol >= 0, r = await withWork('Finding the place…', () => call('goto', { f: plain(f), s: plain(s), side, shelf, vol, snapF: snap ? snap.F : 0, snapS: snap ? snap.S : 0 }), 20000);
  f = BM.sNorm(r.f); s = BM.sNorm(r.s); mp.lastTele = { f, s, side, moved: r.moved, snap }; edgePrime(f, s, r.edge);
  closeAll(); teleport(f, s, side, placeRecipe(f, s), want && r.book ? vol : 800);
  if (!(want && r.book)) { const e = r.moved || (snap && (snap.F || snap.S)); if (e) { const F = snap && snap.F ? snap.F : /floor/.test(r.moved) ? (f.neg ? -1 : 1) : 0, S = snap && snap.S ? snap.S : /segment/.test(r.moved) ? (s.neg ? -1 : 1) : 0; faceEdge(F > 0 ? 'top' : F < 0 ? 'bottom' : 'mid', S > 0 ? 'high' : S < 0 ? 'low' : 'mid', side); } }
  if (r.moved) toast('That spot is past the end of the library. You are at its edge: the nearest ' + r.moved + ' there is.', 5000);
  if (want && !r.book) toast(r.moved ? 'That book is past the end of the library. You are at its edge.' : 'There is no book there: the library ended before it.', 5000);
  else if (want) { lookAtBook({ side, shelf, vol }); openBookAt({ side, shelf, vol, floor: f, seg: s }, { page }); } else if (shelf >= 0) openShelf({ side, shelf, vol: 0, floor: f, seg: s }, 0);
  return { f, s };
}
$('gGo').onclick = async () => {
  $('gMsg').textContent = 'Working…';
  try {
    const code = [$('gCode').value, $('gFloor').value, $('gSeg').value].find(v => /babel:/.test(v)); if (code) { await codeGo(code); $('gCode').value = ''; return; }   // a place code (front.js)
    if (numWanted()) { await goBookNumber(numWanted(), (+$('gPage').value || 1) - 1); numTyped = null; $('gNum').value = ''; return; }
    const side = +$('gSide').value, shelf = (+$('gShelf').value || 0) - 1, vol = (+$('gVol').value || 0) - 1, page = (+$('gPage').value || 1) - 1, t = mp.tele;
    if (shelf >= G.layout.shelves || vol >= G.layout.perShelf) throw new Error('Shelf 1-' + G.layout.shelves + ', book 1-' + G.layout.perShelf);
    const clean = v => (v || '0').replace(/[\s,_]/g, '').replace('\u2212', '-'), fs = $('gFloor').value.trim(), ss = $('gSeg').value.trim(), pf = !!t && fs === t.fText, ps = !!t && ss === t.sText;
    if ((!pf && !/^[-+]?\d+$/.test(clean(fs))) || (!ps && !/^[-+]?\d+$/.test(clean(ss)))) throw new Error('Floor and segment must be whole numbers');
    // each number is the picked one, exactly, unless its box was changed; long typed numbers are read in the worker
    const typed = v => withWork('Reading the numbers…', () => call('parse', { str: clean(v) }), 20000).then(r => BM.sNorm(r.s)), picked = v => withWork('Working out the place…', prog => call('frombig', { list: [v] }, m => prog(m.progress)), 20000).then(r => BM.sNorm(r.s[0]));
    if (pf && ps) await teleBig(t.F, t.S, side, shelf, vol, page, t.snap); else await teleAt(pf ? await picked(t.F) : await typed(fs), ps ? await picked(t.S) : await typed(ss), side, shelf, vol, page, null);
  } catch (e) { $('gMsg').textContent = e.cancelled ? 'Cancelled.' : (/book number|fewer books|book is number/.test(e.message) ? '' : 'Could not teleport: ') + e.message; if (!e.cancelled && !/place code|book number|fewer books|book is number/.test(e.message)) logError('Teleport failed: ' + e.message); }
};
$('mRand').onclick = async () => { const sd = nextSeed(); let c; try { c = (await withWork('Choosing a place…', () => call('addr', { kind: 'rand', seed: sd }))).coords; } catch (e) { return; } c.floor = BM.sNorm(c.floor); c.seg = BM.sNorm(c.seg); closeAll(); teleport(c.floor, c.seg, c.side, { b: { k: 'r', sd }, df: 0, ds: 0 }, 800); toast('Somewhere at random: ' + fmtPlace(c.floor, c.seg)); };

// ---------- 3D map: the two walls facing across the chasm, orbit with touch or mouse; zoom is the same log zoom ----------
const m3 = { r: null, scene: null, cam: null, orbit: null, walls: [], tex: [], cv: [], you: null };
function map3Init() {
  if (m3.r || typeof THREE === 'undefined') return;
  const cv = $('map3');
  try { m3.r = new THREE.WebGLRenderer({ canvas: cv, antialias: true }); } catch (e) { toast('3D map needs WebGL.'); setMapMode('2d'); return; }
  m3.r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  m3.scene = new THREE.Scene(); m3.scene.background = new THREE.Color(MC.out);
  m3.cam = new THREE.PerspectiveCamera(55, 1, 0.1, 200); m3.cam.position.set(-6.5, 2.2, 2.6); m3.cam.lookAt(0, 0, 0);
  m3.scene.add(new THREE.AmbientLight(0xffffff, 1));
  [0, 1].forEach(side => { const c = document.createElement('canvas'); c.width = 768; c.height = 768; const t = new THREE.CanvasTexture(c); t.anisotropy = 4; const m = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide })); m.position.z = side ? 2.2 : -2.2; if (side) m.rotation.y = Math.PI; m.userData.side = side; m3.scene.add(m); m3.walls.push(m); m3.tex.push(t); m3.cv.push(c); });
  // the chasm floor grid and "you" marker with a vertical line
  const yg = new THREE.Group(); yg.add(new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), new THREE.MeshBasicMaterial({ color: MC.you })));
  const lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -6, 0), new THREE.Vector3(0, 6, 0)]); yg.add(new THREE.Line(lg, new THREE.LineBasicMaterial({ color: MC.you }))); m3.you = yg; m3.scene.add(yg);
  if (THREE.OrbitControls) { m3.orbit = new THREE.OrbitControls(m3.cam, cv); m3.orbit.enableZoom = false; m3.orbit.screenSpacePanning = true; m3.orbit.addEventListener('change', () => m3Render()); m3.orbit.addEventListener('end', m3FoldPan); }
  cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(0, 0, e.deltaY < 0 ? 1.25 : 0.8, wheelBoost()); }, { passive: false });
  let d0 = null; cv.addEventListener('pointerdown', e => { d0 = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  cv.addEventListener('pointerup', e => {
    if (!d0 || Math.hypot(e.clientX - d0.x, e.clientY - d0.y) > 8 || performance.now() - d0.t > 450) { d0 = null; return; } d0 = null;
    const r = cv.getBoundingClientRect(), v = new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    const rc = new THREE.Raycaster(); rc.setFromCamera(v, m3.cam); const h = rc.intersectObjects(m3.walls)[0]; if (!h) return;
    const side = h.object.userData.side, u = h.uv.x, w = h.uv.y, W = m3.cv[0].width; // texture pixels from its centre
    pickAt((u - 0.5) * W, -(w - 0.5) * W, side);
  });
}
function m3FoldPan() { // panning moved the orbit target: move the map centre instead and recentre the target
  const t = m3.orbit.target; if (Math.abs(t.x) < 0.01 && Math.abs(t.y) < 0.01) return;
  const W = m3.cv[0].width, perUnit = W / 8; shiftCenter(t.x * perUnit, -t.y * perUnit);
  m3.cam.position.x -= t.x; m3.cam.position.y -= t.y; t.x = 0; t.y = 0; m3.orbit.update(); map3Draw(); infoLine();
}
// the two wall textures and the render are separate tasks, so a slow phone never freezes for long; a redraw asked for meanwhile is merged
function map3Draw() {
  if (!m3.r) return; if (m3.busy) { m3.dirty = true; return; } m3.busy = true; m3.dirty = false;
  const cv = $('map3'), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) { m3.busy = false; return; }
  m3.r.setSize(w, h, false); m3.cam.aspect = w / h; m3.cam.fov = w < h ? 68 : 55; m3.cam.updateProjectionMatrix();
  const step2 = () => {
    drawMap(m3.cv[1], 1, false); m3.tex[1].needsUpdate = true;
    if (mp.you) { const W = m3.cv[0].width, pu = W / 8; const x = mPx(mp.you, 'S') / pu, y = mPx(mp.you, 'F') / pu; m3.you.visible = Math.abs(x) < 4.5 && Math.abs(y) < 4.5; m3.you.position.set(mp.you.side ? -x : x, y, mp.you.side ? 2.15 : -2.15); }
    setTimeout(() => { m3Render(); m3.busy = false; if (m3.dirty) map3Draw(); }, 0);
  };
  drawMap(m3.cv[0], 0, false); m3.tex[0].needsUpdate = true; setTimeout(step2, 0);
}
function m3Render() { if (m3.r) m3.r.render(m3.scene, m3.cam); }

// ---------- quick teleport: one tap to the library's edges, corners, first and last book, origin, middle book ----------
// stand on the walkway: facing the end wall at a corridor end, the chasm (and the ground or ceiling) on the top or bottom floor
function faceEdge(row, col, side) {
  const sg = side ? 1 : -1, L = G.segLen;
  if (col === 'high' || col === 'low') { st.x = col === 'high' ? L - 1.2 : 1.2; st.z = sg * (railZ() + G.walkway * 0.45); st.yaw = col === 'high' ? -Math.PI / 2 : Math.PI / 2; st.pitch = row === 'top' ? 0.25 : row === 'bottom' ? -0.2 : 0; }
  else if (row !== 'mid') { st.z = sg * (railZ() + 1.0); st.yaw = side ? 0 : Math.PI; st.pitch = row === 'top' ? 0.45 : -0.45; }
  st.y = 0.03; ensureSafe();
}
// the library wall as 3 x 3 cells: rows top floor / floor 0 / bottom floor, columns lowest segment / segment 0 / highest segment
const QCELLS = [['top', 'low', 'Top left', 'corner'], ['top', 'mid', 'Top middle', ''], ['top', 'high', 'Top right', 'corner'], ['mid', 'low', 'Left end', ''], ['mid', 'mid', 'Origin', 'floor 0, segment 0'], ['mid', 'high', 'Right end', ''], ['bottom', 'low', 'Bottom left', 'corner'], ['bottom', 'mid', 'Bottom middle', ''], ['bottom', 'high', 'Bottom right', 'corner']];
let qSide = 0;
function quickHTML() {
  return `<div class="seg"><button type="button" data-qside="0" class="${qSide ? '' : 'on'}">Left gallery</button><button type="button" data-qside="1" class="${qSide ? 'on' : ''}">Right gallery</button></div>
  <div class="qwall" role="group" aria-label="The library wall. Tap a place to go there.">${QCELLS.map(([r, c, t, u]) => `<button type="button" class="qcell" data-q="${r}|${c}">${t}${u ? `<small>${u}</small>` : ''}</button>`).join('')}</div>
  <div class="cols" style="grid-template-columns:repeat(3,1fr);margin-top:9px"><button type="button" data-qb="first" style="padding:2px">First book</button><button type="button" data-qb="mid" style="padding:2px">Middle book</button><button type="button" data-qb="last" style="padding:2px">Last book</button></div><p class="small qmsg" role="status" style="margin:6px 0 0">The whole wall of one gallery, as on the map: left is the lowest segment, right the highest.</p>`;
}
function renderQuick(el) {
  el.innerHTML = quickHTML();
  el.querySelectorAll('[data-qside]').forEach(b => b.onclick = () => { qSide = +b.dataset.qside; renderQuick(el); });
  el.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { const [r, c] = b.dataset.q.split('|'); quickGo(r, c, qSide, el); });
  el.querySelectorAll('[data-qb]').forEach(b => b.onclick = () => quickBook(b.dataset.qb, qSide, el));
}
async function quickGo(row, col, side, el) {
  const msg = el && el.querySelector('.qmsg'); if (msg) msg.textContent = 'Working…';
  try {
    let f = BM.S(0), s = BM.S(0), recipe = { b: { k: 'o' }, df: 0, ds: 0 };
    if (row !== 'mid' || col !== 'mid') { const r = await withWork('Finding the edge…', () => call('edgePlace', { row, col }), 20000); f = BM.sNorm(r.f); s = BM.sNorm(r.s); recipe = { b: { k: 'g', row, col }, df: 0, ds: 0 }; edgePrime(f, s, r.edge); }
    mp.lastTele = { f, s, side }; closeAll(); teleport(f, s, side, recipe, null); faceEdge(row, col, side);
    const QN = { top: 'the top floor', mid: 'floor 0', bottom: 'the bottom floor' }, CN = { low: 'its lowest segment', mid: 'segment 0', high: 'its highest segment' };
    toast('You are on ' + QN[row] + ', ' + CN[col] + '.', 3500); recEvent('quick', row + '|' + col + '|' + side);
  } catch (e) { if (msg) msg.textContent = e.cancelled ? 'Cancelled.' : 'Could not go there: ' + e.message; if (!e.cancelled) logError('Quick teleport: ' + e.message); }
}
async function quickBook(kind, side, el) {
  const msg = el && el.querySelector('.qmsg'); if (msg) msg.textContent = 'Working…';
  try {
    let c;
    if (kind === 'first') c = { floor: BM.S(0), seg: BM.S(0), side: 0, shelf: 0, vol: 0 };
    else { const r = await withWork('Finding the book…', () => call('addr', { kind: kind === 'last' ? 'end' : 'mid' }), 20000); c = r.coords; c.floor = BM.sNorm(c.floor); c.seg = BM.sNorm(c.seg); edgePrime(c.floor, c.seg, r.edge); }
    const recipe = kind === 'first' ? { b: { k: 'o' }, df: 0, ds: 0 } : { b: { k: kind === 'last' ? 'e' : 'm' }, df: 0, ds: 0 };
    closeAll(); glow.find = { side: c.side, shelf: c.shelf, vol: c.vol, floor: c.floor, seg: c.seg, kind: 'find', name: kind };
    teleport(c.floor, c.seg, c.side, recipe, c.vol, true); lookAtBook(c); mp.lastTele = { f: c.floor, s: c.seg, side: c.side, book: kind };
    toast(kind === 'first' ? 'The first book: shelf 1, book 1 of the left gallery at floor 0, segment 0. It glows.' : kind === 'last' ? 'The last book of the library glows on shelf ' + (c.shelf + 1) + ', book ' + BM.fmtInt(c.vol + 1) + '. The shelves after it are empty.' : 'The middle book (halfway through the library\'s order) glows on shelf ' + (c.shelf + 1) + ', book ' + BM.fmtInt(c.vol + 1) + '.', 5000);
  } catch (e) { if (msg) msg.textContent = e.cancelled ? 'Cancelled.' : 'Could not go there: ' + e.message; if (!e.cancelled) logError('Quick teleport: ' + e.message); }
}
(function quickUI() {
  const card = document.createElement('div'); card.className = 'card'; card.innerHTML = '<div class="big">Quick teleport</div><div id="qtMenu"></div>';
  const menuBody = document.querySelector('#menu .sh-body'); if (menuBody) menuBody.insertBefore(card, menuBody.children[1] || null);
  const sh = document.createElement('section'); sh.id = 'quick'; sh.className = 'sheet hidden'; sh.setAttribute('aria-label', 'Quick teleport');
  sh.innerHTML = $('goto').querySelector('.sh-head').outerHTML.replace(/<h2>.*?<\/h2>/, '<h2>Quick teleport</h2>') + '<div class="sh-body"><div class="card" id="qtMap"></div></div>';
  document.body.appendChild(sh); sh.querySelector('[data-close]').onclick = () => closeAll(); sh.querySelector('[data-back]').onclick = () => goBack();
  const b = document.createElement('button'); b.type = 'button'; b.id = 'mQuick'; b.textContent = 'Quick teleport'; $('mRand').parentNode.insertBefore(b, $('mRand'));
  b.onclick = () => { qSide = mp.side; renderQuick($('qtMap')); openSheet('quick'); };
  $('bMenu').addEventListener('click', () => { qSide = sideOf(st.z); renderQuick($('qtMenu')); });
})();
