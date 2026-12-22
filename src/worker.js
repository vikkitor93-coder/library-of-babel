/* Library of Babel worker: heavy work off the main thread. Uses BM from math.js (prepended). */
(function () {
'use strict';
const N = BM.N;
let peekToken = 0;

// ---- BigInt helpers, only for full decimal values of huge floors/segments ----
const POW = [95n];
function pw(k) { while (POW.length <= k) POW.push(POW[POW.length - 1] * POW[POW.length - 1]); return POW[k]; }
function toBig(d, s, len) {
  if (len <= 32) { let v = 0n; for (let i = s + len - 1; i >= s; i--) v = v * 95n + BigInt(d[i]); return v; }
  let k = 0; while ((2 << k) < len) k++; const h = 1 << k;
  return toBig(d, s + h, len - h) * pw(k) + toBig(d, s, h);
}
let fbProg = null, fbDone = 0, fbTotal = 1;
function fromBig(v, out, s, len) {
  if (len <= 32) { if (fbProg && (++fbDone & 1023) === 0) fbProg(fbDone / fbTotal); for (let i = s; i < s + len; i++) { out[i] = Number(v % 95n); v /= 95n; } return; }
  let k = 0; while ((2 << k) < len) k++; const h = 1 << k;
  const hi = v / pw(k); fromBig(v - hi * pw(k), out, s, h); fromBig(hi, out, s + h, len - h);
}
// exact decimal digits of a huge floor/segment number, split into pieces so progress can be shown; cached per value
const decCache = new Map(); const P10 = new Map();
function p10(k) { let v = P10.get(k); if (!v) { v = 10n ** BigInt(k); P10.set(k, v); } return v; }
function bigToDec(v, onProg) {
  const neg = v < 0n; if (neg) v = -v;
  const bits = v.toString(16).length * 4, digits = Math.ceil(bits * 0.30103) + 1;
  if (digits < 20000) return (neg ? '-' : '') + v.toString();
  let leaf = 16384, k = leaf; while (k * 2 < digits) k *= 2;
  const total = Math.ceil(digits / leaf); let done = 0;
  const parts = [];
  const rec = (x, size, top) => { // x < 10^size (size a power-of-two multiple of leaf)
    if (size <= leaf) { const s = x.toString(); parts.push(top ? s : s.padStart(size, '0')); done++; if (onProg && done % 8 === 0) onProg(Math.min(0.99, done / total)); return; }
    const h = size / 2, d = p10(h), hi = x / d, lo = x - hi * d;
    if (top && hi === 0n) { rec(lo, h, true); return; }
    rec(hi, h, top); rec(lo, h, false);
  };
  rec(v, k * 2, true);
  return (neg ? '-' : '') + parts.join('');
}
function sToBig(s) { if (!s.d.length) return 0n; const v = toBig(s.d, 0, s.d.length); return s.neg ? -v : v; }
function bigToS(v) { const neg = v < 0n; if (neg) v = -v; if (v === 0n) return BM.S(0); const len = Math.ceil(v.toString(16).length * 4 / Math.log2(95)) + 2; const out = new Uint8Array(len); fromBig(v, out, 0, len); return BM.sNorm({ neg, d: out }); }
function sKey(s) { const h = BM.hashRange(s.d, 0, s.d.length, 7); return (s.neg ? '-' : '+') + s.d.length + ':' + h[0] + ':' + h[1]; }

function sToDecimal(s) { if (!s.d.length) return '0'; return (s.neg ? '-' : '') + toBig(s.d, 0, s.d.length).toString(); }
function parseDecimal(str) {
  str = String(str).replace(/[\s,_]/g, '').replace('\u2212', '-');
  if (!/^[-+]?\d+$/.test(str)) throw new Error('Not a whole number');
  const neg = str[0] === '-'; const body = str.replace(/^[-+]/, '').replace(/^0+/, '');
  if (!body) return BM.S(0);
  if (body.length <= 15) return BM.S((neg ? -1 : 1) * Number(body));
  const v = BigInt(body); const len = Math.ceil(body.length / BM.LOG10_95) + 2;
  const out = new Uint8Array(len); fromBig(v, out, 0, len);
  return BM.sNorm({ neg, d: out });
}


// ---------- the library's edges ----------
// A place (floor, segment) exists when Q <= Qmax, where Q interleaves the zigzag codes: floor code digits at even positions,
// segment code digits at odd ones. Odd codes are negative numbers.
function Mq() { return BM.qmax(BM.per(LAY)); }
// the largest code for one axis (0 floor, 1 segment) that is <= the code A and keeps Q <= Qmax with the other code O fixed; null if none
function maxCode(ax, A, O) {
  const M = Mq(), q = BM.tlen(M);
  const top = Math.max(q - 1, A.length ? 2 * (A.length - 1) + ax : 0, O.length ? 2 * (O.length - 1) + 1 - ax : 0);
  const out = new Uint8Array((top >> 1) + 2);
  const dig = (D, i) => (i >> 1) < D.length ? D[i >> 1] : 0;
  let tight = true, tightA = true, lastJ = -1;
  for (let i = top; i >= 0; i--) {
    const mi = i < q ? M[i] : 0;
    if ((i & 1) !== ax) { // the fixed number's digit
      if (!tight) continue; const d = dig(O, i);
      if (d < mi) tight = false;
      else if (d > mi) { if (lastJ < 0) return null; out[lastJ >> 1]--; for (let k = lastJ - 2; k >= 0; k -= 2) out[k >> 1] = 94; tight = false; break; }
      continue;
    }
    let d = tightA ? dig(A, i) : 94;
    if (tight && d > mi) { d = mi; tightA = false; }
    out[i >> 1] = d; if (tight && d < mi) tight = false; if (tight && d > 0) lastJ = i;
    if (!tight && !tightA) { for (let k = i - 2; k >= 0; k -= 2) out[k >> 1] = 94; break; }
  }
  return BM.trim(out);
}
// the edge value of one number with the other fixed: the place furthest out in the direction of v's sign, no further than v
function edgeOf(which, f, s) {
  const ax = which === 'floor' ? 0 : 1, v = ax ? s : f, o = ax ? f : s;
  let u = maxCode(ax, BM.zz(v), BM.zz(o)); if (!u) return null;
  const odd = u.reduce((x, d) => x + (d & 1), 0) & 1; // 95 is odd: parity of the code = parity of its digit sum
  if (odd !== (v.neg ? 1 : 0)) { if (!u.length) return null; u = BM.subU(u, 1); }
  return BM.unzz(u);
}
// a floor or segment as a share of the largest one (-0.5 ... 0.5), good to about 14 digits: only for telling which of two places is nearer
function share(v) { const K = (BM.tlen(Mq()) + 1) >> 1; let x = 0; for (let k = Math.max(0, K - 8); k < v.d.length; k++) x += v.d[k] * Math.pow(95, k - K); return v.neg ? -x : x; }
// what the page needs to tell, in O(1), whether any cell within +-400,000 floors and segments of (f, s) exists:
// the codes' last 3 digits, and how the rest compares with Qmax for each carry (-1, 0, +1) on either code
let RMAX = null;
function edgeInfo(f, s) {
  const M = Mq(), q = BM.tlen(M), cf = BM.zz(f), cs = BM.zz(s);
  const low = d => (d[0] || 0) + 95 * (d[1] || 0) + 9025 * (d[2] || 0);
  const high = d => d.length > 3 ? BM.trim(d.slice(3)) : new Uint8Array(0);
  const adj = (H, c) => c === 0 ? H : c > 0 ? BM.addU(H, 1) : (BM.tlen(H) ? BM.subU(H, 1) : null);
  const cmpHigh = (HF, HS) => {
    if (!HF || !HS) return null;
    const top = Math.max(q - 1, HF.length ? 2 * (HF.length - 1) + 6 : 0, HS.length ? 2 * (HS.length - 1) + 7 : 0);
    for (let i = top; i >= 6; i--) { const d = (i & 1) ? (((i - 7) >> 1) < HS.length ? HS[(i - 7) >> 1] : 0) : (((i - 6) >> 1) < HF.length ? HF[(i - 6) >> 1] : 0), mi = i < q ? M[i] : 0; if (d !== mi) return d < mi ? -1 : 1; }
    return 0;
  };
  const hf = high(cf), hs = high(cs), hi = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) hi.push(cmpHigh(adj(hf, a), adj(hs, b)));
  let Mlow = 0; for (let i = 5; i >= 0; i--) Mlow = Mlow * 95 + (M[i] || 0);
  if (RMAX == null || RMAX.P !== BM.per(LAY)) { const A = new Uint8Array(N).fill(94); RMAX = { P: BM.per(LAY), r: BM.modSmall(A, BM.per(LAY)) }; }
  const small = v => BM.isSmall(v) && Math.abs(BM.sNum(v)) < 200000 ? BM.sNum(v) : null;
  return { lf: low(cf), ls: low(cs), sgF: f.neg ? -1 : 1, sgS: s.neg ? -1 : 1, fSmall: small(f), sSmall: small(s), hi, Mlow, rmax: RMAX.r, L: { shelves: LAY.shelves, perShelf: LAY.perShelf } };
}
// the library's shape on the map. Every existing place lies in one of a chain of rectangles: compare Q with the last Q digit
// by digit from the top; at each digit, everything with a smaller one is a rectangle that exists, and what ties goes on to
// the next digit. Each is 95 times smaller in one direction, so the end of the library is a staircase of ever smaller steps
// that closes in on the last segment (and, the codes being zigzag, its mirror images: +- floor, +- segment).
// For a view (centre F, S; 10^z segments per pixel) only the steps between about 10^14 views and a tenth of a pixel matter.
// Returns the rectangles in pixels from the centre, [x0, x1, y0, y1], y down; the last, tied one counts as existing.
let OL = null; const L2 = Math.log10(2);
function lg10(v) { if (v < 0n) v = -v; if (v === 0n) return 0; let n = 0; for (let k = 4194304; k >= 512; k /= 2) { const x = v >> BigInt(k); if (x > 0n) { v = x; n += k; } } return Math.log10(Number(v)) + n * L2; } // log10, to within 0.3
function outline(F, S, z) {
  const P = BM.per(LAY), M = Mq(), q = BM.tlen(M);
  if (!OL || OL.P !== P) { const d = [new Uint8Array((q + 1) >> 1), new Uint8Array(q >> 1)]; for (let i = 0; i < q; i++) d[i & 1][i >> 1] = M[i]; OL = { P, d, c: d.map(x => toBig(x, 0, x.length)), win: null }; }
  const abs = v => v < 0n ? -v : v, below = (i, ax) => (i + 2 - ax) >> 1;  // how many digits a number has at positions 0..i of Q
  const dist = Math.max(lg10(abs(F) - OL.c[0] / 2n), lg10(abs(S) - OL.c[1] / 2n)), w = Math.max(z + 3.2, dist);
  const i0 = Math.min(q - 1, Math.max(3, Math.ceil(2 * (w + 14) / BM.LOG10_95))), i1 = Math.min(i0, Math.max(0, Math.floor(2 * (z - 1) / BM.LOG10_95) - 1, dist > z + 5 ? Math.floor(2 * (dist - 6) / BM.LOG10_95) : 0));
  let W = OL.win;
  if (!W || W.i0 !== i0 || W.i1 > i1) { // the powers of 95 and the tied part of both codes for this range of digits (kept while panning)
    const k1 = i1 >> 1, k0 = below(i0, 0), pow = new Map(); let p = 1n, b = 95n; for (let e = k1; e > 0; e = Math.floor(e / 2)) { if (e & 1) p *= b; if (e > 1) b *= b; }
    for (let k = k1; k <= k0; k++) { pow.set(k, p); p *= 95n; }
    W = OL.win = { i0, i1, pow, base: [0, 1].map(ax => OL.c[ax] - toBig(OL.d[ax], 0, Math.min(OL.d[ax].length, below(i0, ax)))) };
  }
  const sh = BigInt(Math.max(0, Math.floor(z / L2) - 60)), f = Math.pow(10, (Number(sh) - 1) * L2 - z), C2 = [2n * F, 2n * S];
  // the border before code c, in pixels: codes 0, 1, 2, 3 are places 0, -1, 1, -2; worked out in half places, so it is exact
  const px = (ax, c, neg) => { const e = BigInt.asUintN(1, c) === 0n ? 1n : 0n, v = Number(((neg ? -(c + e) : c - e) - C2[ax]) >> sh) * f; return Math.max(-1e30, Math.min(1e30, v)); };
  const both = (ax, c0, c1) => [[px(ax, c0, false), px(ax, c1, false)], [px(ax, c1, true), px(ax, c0, true)]];
  const A = W.base.slice(), out = [];
  for (let i = i0; i >= i1; i--) {
    const ax = i & 1, o = 1 - ax, B = W.pow.get(i >> 1), m = BigInt(M[i]), hi = A[ax] + (i === i1 ? m + 1n : m) * B;
    if (hi > A[ax]) { const r = []; r[ax] = both(ax, A[ax], hi); r[o] = both(o, A[o], A[o] + (W.pow.get(below(i, o)) || 95n ** BigInt(below(i, o)))); for (const [f0, f1] of r[0]) for (const [s0, s1] of r[1]) if (s1 > -1e7 && s0 < 1e7 && -f0 > -1e7 && -f1 < 1e7) out.push([s0, s1, -f1, -f0]); }
    A[ax] += m * B;
  }
  return out;
}

let LAY = BM.DEF; // current library layout (shelves, books per shelf)
function setLayout(L) { if (L && L.shelves > 0 && L.perShelf > 0) LAY = { shelves: L.shelves | 0, perShelf: L.perShelf | 0 }; }
function coordsOk(c) { return c && Number.isInteger(c.side) && c.side >= 0 && c.side < 2 && c.shelf >= 0 && c.shelf < LAY.shelves && c.vol >= 0 && c.vol < LAY.perShelf; }
const pub = c => ({ side: c.side, shelf: c.shelf, vol: c.vol, floor: c.floor, seg: c.seg });
function summary(A, c) {
  // a short view of the address and how the coordinates come from it
  const t = BM.tlen(A);
  const hi = []; for (let i = Math.max(0, t - 6); i < t; i++) hi.unshift(A[i]);
  const lo = []; for (let i = 0; i < Math.min(6, t); i++) lo.push(A[i]);
  return { alen: t, ahi: hi, alo: lo, r: c.r, qlen: c.qlen, flen: c.floor.d.length, slen: c.seg.d.length };
}
function post(msg, tr) { self.postMessage(msg, tr || []); }

self.onmessage = function (e) {
  const m = e.data, id = m.id;
  try {
    if (m.L) setLayout(m.L);
    switch (m.op) {
      case 'open': {
        if (!coordsOk(m.c)) throw new Error('Bad coordinates');
        const t0 = performance.now();
        const A = BM.coordsToAddr(m.c, LAY);
        if (!A) { post({ id, ok: false, beyond: true, error: 'Beyond the end of the library' }); return; }
        const c = BM.addrToCoords(A, LAY);
        const content = BM.scramble(A.slice());
        post({ id, ok: true, content, why: summary(A, c), ms: performance.now() - t0 }, [content.buffer]);
        return;
      }
      case 'find': { // place a passage (possibly over several volumes), invert each book to its address
        const t0 = performance.now();
        const str = BM.layoutPassage(m.text, m.start, m.mode);
        const vols = BM.splitVolumes(str, m.start), out = [];
        if (vols.length > 1 && m.mode === 'lines' && m.start % BM.COLS) { /* rows stay whole: books are made of 80-wide rows */ }
        let first = null;
        for (let k = 0; k < vols.length; k++) {
          const v = vols[k], last = k === vols.length - 1;
          // filler only before the text in volume 1 and after it in the last volume
          const b = BM.buildFromStr(v.str, v.start, m.surround || 'random', (m.seed + k * 7919) >>> 0);
          if (!b) { post({ id, ok: false, error: 'The text does not fit from there' }); return; }
          const A = BM.unscramble(b.content.slice()); const c = BM.addrToCoords(A, LAY);
          out.push({ coords: pub(c), runs: b.runs, fixed: b.fixed, count: BM.countContaining(v.str), why: summary(A, c) });
          if (k === 0) first = b.content;
          if (vols.length > 1) post({ id, ok: true, partial: true, progress: (k + 1) / vols.length, vol: k + 1, of: vols.length });
        }
        const r0 = out[0];
        post({ id, ok: true, vols: out, coords: r0.coords, runs: r0.runs, fixed: r0.fixed, count: r0.count, why: r0.why, content: first, passage: vols.length === 1 ? str : null, ms: performance.now() - t0 }, [first.buffer]);
        return;
      }
      case 'addr': { // address from a recipe: random / end
        const A = new Uint8Array(N);
        if (m.kind === 'end') A.fill(94);
        else if (m.kind === 'mid') A.fill(47);   // (95^N - 1) / 2: the book halfway through the library's order
        else { const rnd = BM.mulberry(m.seed); for (let i = 0; i < N; i++) A[i] = Math.floor(rnd() * 95); }
        const c = BM.addrToCoords(A, LAY);
        post({ id, ok: true, coords: pub(c), edge: m.kind === 'end' ? edgeInfo(c.floor, c.seg) : null });
        return;
      }
      case 'peek': { // first characters of some books on one shelf, one at a time so other jobs can cut in
        const tok = ++peekToken; let i = 0; const vols = m.vols;
        const step = () => {
          if (tok !== peekToken || i >= vols.length) return;
          const A = BM.coordsToAddr(Object.assign({}, m.c, { vol: vols[i] }), LAY);
          const text = A ? BM.textOf(BM.scramble(A), 0, m.chars || 24) : null;
          post({ id, ok: true, partial: true, vol: vols[i], text });
          i++; if (i >= vols.length) post({ id, ok: true }); else setTimeout(step, 0);
        };
        step();
        return;
      }
      case 'check': { if (!coordsOk(m.c)) throw new Error('Bad coordinates'); const A = BM.coordsToAddr(m.c, LAY); if (!A) post({ id, ok: false, beyond: true, error: 'Beyond the end of the library' }); else post({ id, ok: true }); return; }
      case 'stopPeek': peekToken++; return;
      case 'decimal': {
        const key = sKey(m.s); let str = decCache.get(key);
        if (!str) { str = bigToDec(sToBig(m.s), f => post({ id, ok: true, partial: true, progress: f })); decCache.set(key, str); if (decCache.size > 12) decCache.delete(decCache.keys().next().value); }
        post({ id, ok: true, str }); return;
      }
      case 'pow10': post({ id, ok: true, v: p10(m.k) }); return;
      case 'occ': { // every place a passage occurs in a book
        const s = BM.textOf(m.content, 0, N), out = []; let i = s.indexOf(m.p); while (i >= 0 && out.length < 200) { out.push([i, i + m.p.length]); i = s.indexOf(m.p, i + 1); } post({ id, ok: true, runs: out }); return; }
      case 'goto': { // the exact place for a wanted floor and segment: snapped to the library's edge (snapF, snapS: +1 / -1) or, when it does not exist, moved to the nearest edge
        let f = BM.sNorm(m.f), sg = BM.sNorm(m.s), moved = '';
        const has = (a, b) => !!a && !!b && !!BM.coordsToAddr({ side: 0, shelf: 0, vol: 0, floor: a, seg: b }, LAY), huge = n => ({ neg: n < 0, d: new Uint8Array(N).fill(94) });
        if (m.snapF || m.snapS) {
          let c = []; const f0 = has(f, sg) || has(f, BM.S(0)) ? f : edgeOf('floor', f, BM.S(0));
          if (!m.snapF) c = [[f0, edgeOf('seg', f0, huge(m.snapS))]];
          else if (!m.snapS) c = [[edgeOf('floor', huge(m.snapF), sg), sg]];
          else { // a corner: follow the row to its end, then up or down; or the other way round; the one nearer to what was picked
            const s1 = edgeOf('seg', f0, huge(m.snapS)), f1 = s1 && edgeOf('floor', huge(m.snapF), s1), f2 = edgeOf('floor', huge(m.snapF), sg), s2 = f2 && edgeOf('seg', f2, huge(m.snapS)); c = [[f1, s1], [f2, s2]]; }
          c = c.filter(p => has(p[0], p[1])); if (c.length > 1) { const far = p => Math.abs(share(p[0]) - share(f)) + Math.abs(share(p[1]) - share(sg)); if (far(c[1]) < far(c[0])) c.reverse(); }
          if (c.length) { f = c[0][0]; sg = c[0][1]; }
        }
        if (!has(f, sg)) {
          const s2 = edgeOf('seg', f, sg), f2 = s2 ? null : edgeOf('floor', f, sg);
          if (s2) { sg = s2; moved = 'segment'; } else if (f2) { f = f2; moved = 'floor'; } else { f = edgeOf('floor', f, BM.S(0)); sg = f && edgeOf('seg', f, sg); moved = 'floor and segment'; }
          if (!has(f, sg)) throw new Error('could not find a place inside the library');
        }
        const book = m.vol >= 0 && m.shelf >= 0 ? !!BM.coordsToAddr({ side: m.side | 0, shelf: m.shelf, vol: m.vol, floor: f, seg: sg }, LAY) : null;
        post({ id, ok: true, f, s: sg, moved, book, edge: edgeInfo(f, sg) }); return;
      }
      case 'edgeInfo': post({ id, ok: true, info: edgeInfo(BM.sNorm(m.f), BM.sNorm(m.s)) }); return;
      case 'edgePlace': { // exact places on the library's edges: rows top / middle / bottom floor, columns lowest / 0 / highest segment
        let f = BM.S(0), sg = BM.S(0);
        const huge = neg => ({ neg, d: new Uint8Array(N).fill(94) });
        if (m.row === 'top' || m.row === 'bottom') f = edgeOf('floor', huge(m.row === 'bottom'), BM.S(0));
        if (m.col === 'low' || m.col === 'high') sg = edgeOf('seg', f, huge(m.col === 'low'));
        if (!f || !sg || !BM.coordsToAddr({ side: 0, shelf: 0, vol: 0, floor: f, seg: sg }, LAY)) throw new Error('no such edge place');
        post({ id, ok: true, f, s: sg, edge: edgeInfo(f, sg) }); return;
      }
      case 'outline': post({ id, ok: true, rects: outline(m.F, m.S, m.z) }); return;
      case 'tobig': post({ id, ok: true, v: m.list.map(sToBig) }); return;
      case 'frombig': { fbDone = 0; fbTotal = m.list.reduce((a, v) => a + Math.max(1, (v < 0n ? -v : v).toString(16).length * 4 / 6.57 / 32), 0); fbProg = f => post({ id, ok: true, partial: true, progress: Math.min(0.99, f) }); const s = m.list.map(bigToS); fbProg = null; post({ id, ok: true, s }); return; }
      case 'bounds': { // the outer edges: the lowest and highest floor and segment anywhere (the shape itself: 'outline')
        const all = new Uint8Array(N).fill(94), none = new Uint8Array(0), f = maxCode(0, all, none), g = maxCode(1, all, none), F = toBig(f, 0, f.length), S = toBig(g, 0, g.length);
        post({ id, ok: true, f: [-(F + 1n) / 2n, F / 2n], s: [-(S + 1n) / 2n, S / 2n] }); return;
      }
      case 'parse': { const s = parseDecimal(m.str); post({ id, ok: true, s }); return; }
      case 'selftest': post({ id, ok: true, report: selfTest(m.seed >>> 0, m.quick, m.layouts) }); return;
      default: throw new Error('Unknown op ' + m.op);
    }
  } catch (err) { post({ id, ok: false, error: String(err && err.message || err) }); }
};

function selfTest(seed, quick, layouts) {
  layouts = layouts && layouts.length ? layouts : [BM.DEF];
  const rnd = BM.mulberry(seed || 1);
  const out = []; let lt = performance.now(); const ok = (name, pass, info) => { const nt = performance.now(); out.push({ name, pass: !!pass, info: info || "", ms: Math.round(nt - lt) }); lt = nt; };
  const t0 = performance.now();
  const books = quick ? 2 : 4;
  // (a) content -> address -> content, random books
  for (let k = 0; k < books; k++) {
    const x = new Uint8Array(N); for (let i = 0; i < N; i++) x[i] = Math.floor(rnd() * 95);
    const A = BM.unscramble(x.slice()); const y = BM.scramble(A.slice());
    let same = true; for (let i = 0; i < N; i++) if (x[i] !== y[i]) { same = false; break; }
    ok('round trip text>address>text, random book ' + (k + 1), same);
  }
  // (a) finder texts
  const texts = ['hello world', 'Call me Ishmael.', 'line one\nline two\n\nafter a blank line', '~!@#$%^&*()_+{}|:"<>? `-=[]\\;\',./', 'x'.repeat(3200)];
  for (let k = 0; k < texts.length; k++) {
    for (const filler of ['blank', 'random']) {
      const start = k === 4 ? 0 : Math.floor(rnd() * (N - 4000));
      const b = BM.buildBook(texts[k], start, filler, 1234 + k);
      const A = BM.unscramble(b.content.slice()); const c = BM.addrToCoords(A, LAY); const A2 = BM.coordsToAddr(c, LAY);
      const back = BM.scramble(A2.slice());
      let good = true; let p = start;
      for (const ch of texts[k]) { if (ch === '\n') { p = (Math.floor(p / 80) + 1) * 80; continue; } if (back[p] !== ch.charCodeAt(0) - 32) { good = false; break; } p++; }
      ok('finder text ' + (k + 1) + ' (' + filler + ') found at its place', good);
    }
  }
  // (b), (c) for every layout asked for
  for (const L of layouts) {
  const tag = ' [' + L.shelves + ' shelves x ' + L.perShelf + ' books]';
  const addrs = [new Uint8Array(N), new Uint8Array(N).fill(94)];
  for (let k = 0; k < books; k++) { const a = new Uint8Array(N); for (let i = 0; i < N; i++) a[i] = Math.floor(rnd() * 95); addrs.push(a); }
  for (let k = 0; k < 20; k++) { const a = new Uint8Array(N); const len = 1 + Math.floor(rnd() * 12); for (let i = 0; i < len; i++) a[i] = Math.floor(rnd() * 95); addrs.push(a); }
  let fails = 0;
  for (const a of addrs) { const c = BM.addrToCoords(a, L); const b = BM.coordsToAddr(c, L); if (!b || BM.cmpU(BM.trim(a), BM.trim(b)) !== 0) fails++; }
  ok('address>coords>address (' + addrs.length + ' addresses incl. origin and last book)' + tag, fails === 0, fails + ' failed');
  const end = BM.addrToCoords(new Uint8Array(N).fill(94), L);
  const past = Object.assign({}, end, { floor: BM.sAdd(end.floor, end.floor.neg ? -1 : 1) });
  ok('a floor past the last one is refused' + tag, BM.coordsToAddr(past, L) === null);
  let nf = 0;
  for (let k = 0; k < (quick ? 8 : 16); k++) {
    const big = k % 2 === 0; const a = new Uint8Array(N);
    const len = big ? N : 1 + Math.floor(rnd() * 8); for (let i = 0; i < len; i++) a[i] = Math.floor(rnd() * 95);
    if (big) a[N - 1] = Math.floor(rnd() * 40);
    const c = BM.addrToCoords(a, L);
    if (c.vol < L.perShelf - 1) { const c2 = Object.assign({}, c, { vol: c.vol + 1 }); const a2 = BM.coordsToAddr(c2, L); const plus = BM.addU(BM.trim(a), 1); if (!a2 || BM.cmpU(BM.trim(a2), plus) !== 0) nf++; }
    for (const [df, ds] of [[1, 0], [-1, 0], [0, 1], [0, -1], [3, -5]]) {
      const c3 = Object.assign({}, c, { floor: BM.sAdd(c.floor, df), seg: BM.sAdd(c.seg, ds) });
      const a3 = BM.coordsToAddr(c3, L); if (!a3) continue;
      const c4 = BM.addrToCoords(a3, L);
      if (BM.sDiff(c4.floor, c.floor) !== df || BM.sDiff(c4.seg, c.seg) !== ds || c4.side !== c.side || c4.shelf !== c.shelf || c4.vol !== c.vol) nf++;
    }
  }
  for (let v = -3; v <= 3; v++) { const s = BM.S(v); if (BM.sNum(BM.sAdd(s, 1)) !== v + 1 || BM.sNum(BM.unzz(BM.zz(s))) !== v) nf++; }
  ok('neighbour arithmetic (next book, floor and segment +-1, crossing zero)' + tag, nf === 0, nf + ' failed');
  if (L === layouts[0]) var hugeAddr = addrs[2];
  }
  // finder layouts: every mode and surrounding gives a real book that round-trips, with the passage unbroken (no filler inside)
  const rt = (b) => { const A = BM.unscramble(b.content.slice()); const c = BM.addrToCoords(A, LAY); const A2 = BM.coordsToAddr(c, LAY); return A2 ? BM.scramble(A2) : null; };
  const sample = 'Hello there\nsecond line that is long enough to wrap past the end of an eighty character row for sure, yes\n\nlast';
  for (const mode of ['unbroken', 'lines', 'wrap']) for (const sur of ['random', 'page', 'blank']) {
    const start = 3200 * 5 + 80 * 3; const b = BM.buildBook(sample, start, null, 77, mode, sur); const back = rt(b);
    const got = back && BM.textOf(back, start, start + b.str.length);
    const noFill = mode === 'unbroken' ? b.str === sample.replace(/\n/g, ' ') : !/[^ -~]/.test(b.str) && b.str.replace(/ +/g, ' ').trim().startsWith('Hello there');
    ok('finder mode ' + mode + ' / ' + sur + ': round trip, passage in one piece', got === b.str && noFill);
  }
  { const txt = 'this is\na\ntest\n\nexample\n\nblabla\n'; const b = BM.buildBook(txt, 0, null, 5, 'lines', 'random'); const back = rt(b);
    const rows = []; for (let r = 0; r < 8; r++) rows.push(BM.textOf(back, r * 80, r * 80 + 80));
    const want = ['this is', 'a', 'test', '', 'example', '', 'blabla', ''].map(x => x.padEnd(80, ' '));
    ok('regression: typed line breaks give spaces, not gibberish (rows 1-8)', rows.every((r, i) => r === want[i]), JSON.stringify(rows.map(r => r.trimEnd()))); }
  { let t = ''; for (let i = 0; i < 200; i++) t += String.fromCharCode(97 + (i * 7) % 26); const b = BM.buildBook(t, 1000, null, 9, 'unbroken', 'random'); const back = rt(b);
    ok('a 200-character passage (Unbroken) is one contiguous run', BM.textOf(back, 1000, 1200) === t); }
  { const len = Math.floor(N * 1.5), parts = []; const r2 = BM.mulberry(3); let t = ''; const chunk = []; for (let i = 0; i < len; i++) chunk.push(String.fromCharCode(32 + Math.floor(r2() * 95))); t = chunk.join('');
    const vols = BM.splitVolumes(t, 0); let good = vols.length === 2;
    for (const v of vols) { const b = BM.buildFromStr(v.str, v.start, 'random', 1); const back = rt(b); const got = BM.textOf(back, v.start, v.start + v.str.length); parts.push(got); if (got !== v.str) good = false; }
    ok('a text 1.5 books long becomes 2 volumes; their passages joined give the input back', good && parts.join('') === t, vols.length + ' volumes'); }
  // counting books that contain a passage, each book once: formula vs brute force on tiny alphabets
  { let bad = 0; const al = 'abc';
    for (const [p, q] of [['aa', 2], ['ab', 2], ['aba', 2], ['aaa', 2], ['aba', 3], ['abc', 3]]) for (const n of [1, 4, 8, 12]) {
      let cnt = 0n; const tot = q ** n; for (let i = 0; i < tot; i++) { let s = '', v = i; for (let k = 0; k < n; k++) { s += al[v % q]; v = Math.floor(v / q); } if (!s.includes(p)) cnt++; }
      if (BM.avoidExact(p, n, q) !== cnt) bad++;
    }
    ok('book count: exact formula matches brute force (alphabet 2-3, n up to 12)', bad === 0, bad + ' mismatches');
    const lg = b => { const s = b.toString(); return s.length - 1 + Math.log10(Number(s.slice(0, 16)) / 1e15); };
    let worst = 0; for (const [p, q, n] of [['aab', 2, 200], ['aaaa', 2, 300], ['abcab', 3, 150], ['a', 3, 400]]) { const ex = BigInt(q) ** BigInt(n) - BM.avoidExact(p, n, q); worst = Math.max(worst, Math.abs(lg(ex) - BM.countContaining(p, n, q).log10)); }
    ok('book count: the fast formula matches the exact count (n 150-400)', worst < 1e-8, 'max error ' + worst.toExponential(1));
    const long = 'It was a dark and stormy night', c = BM.countContaining(long), approx = Math.log10(N - long.length + 1) + (N - long.length) * BM.LOG10_95;
    ok('book count: a long passage is about positions x 95^(n-L)', Math.abs(c.log10 - approx) < 1e-6); }
  { const hf = BM.addrToCoords(hugeAddr, layouts[0]).floor, v = sToBig(hf), d = bigToDec(v); const info = BM.sInfo(hf);
    ok('full digits of a ' + BM.fmtInt(info.digits) + '-digit floor match the exact conversion', d === v.toString() && d.replace('-', '').length === info.digits && d.replace('-', '').startsWith(info.lead)); }
  // decimal conversion of a huge value
  const huge = BM.addrToCoords(hugeAddr, layouts[0]).floor; const dec = sToDecimal(huge); const back = parseDecimal(dec);
  const info = BM.sInfo(huge);
  ok('huge floor number: decimal round trip and short form', BM.sEq(back, huge) && dec.replace('-', '').startsWith(info.lead) && dec.endsWith(String(info.tail).padStart(6, '0')) && dec.replace('-', '').length === info.digits, info.digits + ' digits');
  return { tests: out, passed: out.filter(t => t.pass).length, total: out.length, ms: Math.round(performance.now() - t0) };
}
})();
