/* Library of Babel worker: heavy work off the main thread. Uses BM from math.js (prepended). */
(function () {
'use strict';
const N = BM.N;
let peekToken = 0;
const rows = new Map();   // recipe -> address, worked out once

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
// The library is a rectangle: every floor has W segments, only the very last floor is shorter (math.js, "address <-> coordinates").
// In codes (0, 1, 2, 3 ... = 0, -1, 1, -2 ...): segment code <= WM on every floor below code FM, and <= SM on floor code FM.
// the furthest place along one axis in the direction of v's sign, no further than v, with the other number fixed; null if there is none
function edgeOf(which, f, s) {
  const E = BM.ends(LAY), onSeg = which !== 'floor', v = onSeg ? s : f, o = BM.zz(onSeg ? f : s); let u;
  if (onSeg) { const c = BM.cmpU(o, E.FM); if (c > 0) return null; u = c === 0 ? E.SM : E.WM; } else { if (BM.cmpU(o, E.WM) > 0) return null; u = BM.cmpU(o, E.SM) <= 0 ? E.FM : BM.subU(E.FM, 1); }
  const z = BM.zz(v); if (BM.cmpU(z, u) < 0) u = z;
  const odd = u.reduce((x, d) => x + (d & 1), 0) & 1; // 95 is odd: parity of the code = parity of its digit sum. Odd codes are negative numbers
  if (odd !== (v.neg ? 1 : 0)) { if (!u.length) return null; u = BM.subU(u, 1); }
  return BM.unzz(u);
}
// a floor or segment as a share of the whole height or width: only for telling which of two places is nearer
function share(v, ax) { const H = BM.shape(LAY); let x = BM.topNum(v.d, H.m); for (let i = 1; i <= 4; i++) x += (v.d[H.m - i] || 0) * Math.pow(95, -i); return (v.neg ? -x : x) / (ax ? H.w0 : H.F0); }
// what the page needs to tell, in O(1), whether any cell within +-400,000 floors and segments of (f, s) exists:
// how far the codes of f and s are from the last floor (rF), from the end of a full floor (rS) and from the end of the last floor (rL)
let RMAX = null;
function edgeInfo(f, s) {
  const E = BM.ends(LAY), P = BM.per(LAY), rel = (a, b) => BM.sDiff({ neg: false, d: a }, { neg: false, d: b }), cf = BM.zz(f), cs = BM.zz(s);
  if (RMAX == null || RMAX.P !== P) RMAX = { P, r: BM.modSmall(new Uint8Array(N).fill(94), P) };
  const small = v => BM.isSmall(v) && Math.abs(BM.sNum(v)) < 200000 ? BM.sNum(v) : null;
  return { rF: rel(cf, E.FM), rS: rel(cs, E.WM), rL: rel(cs, E.SM), sgF: f.neg ? -1 : 1, sgS: s.neg ? -1 : 1, fSmall: small(f), sSmall: small(s), rmax: RMAX.r, L: { shelves: LAY.shelves, perShelf: LAY.perShelf } };
}
// the library's shape on the map: one rectangle, and the last floor on top of it or under it. For a view (centre F, S; 10^z segments and
// 10^zf floors per pixel) in pixels from the centre, [x0, x1, y0, y1], y down.
let OL = null; const L2 = Math.log10(2);
function spanOf(c) { return [-((c + 1n) / 2n), c / 2n]; } // codes 0..c are the places from .. to
function outline(F, S, z, zf) {
  const P = BM.per(LAY); if (!OL || OL.P !== P) { const E = BM.ends(LAY), B = d => toBig(d, 0, d.length), fm = B(E.FM); OL = { P, last: fm & 1n ? -((fm + 1n) / 2n) : fm / 2n, f: spanOf(fm - 1n), s: spanOf(B(E.WM)), sl: spanOf(B(E.SM)) }; }
  const C = [2n * F, 2n * S], sh = [zf, z].map(z => BigInt(Math.max(0, Math.floor(z / L2) - 60))), k = [zf, z].map((z, ax) => Math.pow(10, (Number(sh[ax]) - 1) * L2 - z));
  const px = (ax, v, half) => Math.max(-1e30, Math.min(1e30, Number((2n * v + half - C[ax]) >> sh[ax]) * k[ax]));   // in half places, so the border between two places is exact
  const rect = (f, s) => [px(1, s[0], -1n), px(1, s[1], 1n), -px(0, f[1], 1n), -px(0, f[0], -1n)];
  return [rect(OL.f, OL.s), rect([OL.last, OL.last], OL.sl)].filter(r => r[1] > -1e7 && r[0] < 1e7 && r[3] > -1e7 && r[2] < 1e7);
}

// ---------- places saved before 22 December 2026 ----------
// Then all digits of the cell number were dealt out in turn, and the library was five times wider than tall, with a staircase at its end.
// A quick teleport to an edge was kept as "the top right corner" and the like: these two find where that was.
function oldQ() { const x = new Uint8Array(N).fill(94); BM.divSmall(x, N, BM.per(LAY)); return x; }
// the largest code for one axis (0 floor, 1 segment) that is <= the code A and keeps Q <= Qmax with the other code O fixed; null if none
function maxCodeOld(ax, A, O) {
  const M = oldQ(), q = BM.tlen(M);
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
function edgeOfOld(which, f, s) {
  const ax = which === 'floor' ? 0 : 1, v = ax ? s : f, o = ax ? f : s;
  let u = maxCodeOld(ax, BM.zz(v), BM.zz(o)); if (!u) return null;
  const odd = u.reduce((x, d) => x + (d & 1), 0) & 1; // 95 is odd: parity of the code = parity of its digit sum
  if (odd !== (v.neg ? 1 : 0)) { if (!u.length) return null; u = BM.subU(u, 1); }
  return BM.unzz(u);
}
// base = a place saved then (m.was: by its numbers; m.edge: as an edge) or a book that knows its place itself (its new numbers): where it is now, and
// for each of m.steps ([floors, segments] walked from it) the steps that lead to the same books now, or the place itself where steps do not do
function oldPlace(m) {
  const at0 = (f, s) => ({ side: 0, shelf: 0, vol: 0, floor: f, seg: s }), outside = () => new Error('This place was never inside the library'); let was, now, A;
  if (m.edge) { let f = BM.S(0), s = f; const huge = neg => ({ neg, d: new Uint8Array(N).fill(94) }), { row, col } = m.edge; if (row !== 'mid') f = edgeOfOld('floor', huge(row === 'bottom'), s); if (col !== 'mid') s = edgeOfOld('seg', f, huge(col === 'low')); was = at0(f, s); } else was = at0(BM.sNorm(m.f), BM.sNorm(m.s));
  if (m.was || m.edge) { A = BM.coordsToAddrOld(was, LAY); if (!A) throw outside(); now = BM.addrToCoords(A, LAY); } else { A = BM.coordsToAddr(was, LAY); if (!A) throw outside(); now = was; was = BM.addrToCoordsOld(A, LAY); }
  // nearly everywhere a step is still a step, up to its direction (the sign of a number hangs on its top digits); not near floor 0 or segment 0 of far places, nor in the last rows
  const H = BM.shape(LAY), far = v => v.d.length > 12, room = v => { const m3 = v.d.subarray(6, 12); return !m3.every(x => x === 0) && !m3.every(x => x === 94); };
  const plainSteps = far(was.floor) && far(was.seg) && far(now.floor) && far(now.seg) && room(was.floor) && room(was.seg) && room(now.floor) && room(now.seg) && BM.topNum(BM.zz(now.floor), H.m) < H.F0, ff = was.floor.neg === now.floor.neg ? 1 : -1, fs = was.seg.neg === now.seg.neg ? 1 : -1;
  const steps = (m.steps || []).map(([df, ds]) => {
    if (!df && !ds) return { df: 0, ds: 0 }; if (plainSteps && Math.abs(df) < 1e9 && Math.abs(ds) < 1e9) return { df: df * ff, ds: ds * fs };
    const B = BM.coordsToAddrOld(at0(BM.sAdd(was.floor, df), BM.sAdd(was.seg, ds)), LAY); if (!B) return { gone: true };
    const to = BM.addrToCoords(B, LAY), a = BM.sDiff(to.floor, now.floor), b = BM.sDiff(to.seg, now.seg); return Math.abs(a) < 1e9 && Math.abs(b) < 1e9 ? { df: a, ds: b } : { f: to.floor, s: to.seg };
  });
  return { f: now.floor, s: now.seg, steps, plain: plainSteps };
}

// ---------- search inside a book ----------
// The letters of the book in one long string, without its blanks, and the place of each letter. A passage is looked for in the same form, and only then are the blanks between its letters
// compared: at the end of a line (a page, too) a word may go on or a new one begin, so both count there. So one rule serves a book of noise, a found text whose lines are cut anywhere, and a
// text set in lines. how: 0 = small letters, 1 = the letters as they are, 2 = small letters without the second one of ae, oe, ue, aa where the text itself has a single letter (soft: the places
// of those, in order)
// own: words that stand on the page as marks in other letters (ownletters.js): from A[i] to B[i], to be read as W[i], or as V[i] with the bare letters. Such a word is found as a whole
const seekBooks = new Map(); let seekIdx = [];
const LOW = Uint8Array.from({ length: 95 }, (_, c) => c >= 33 && c <= 58 ? c + 64 : c + 32), PLAIN = Uint8Array.from({ length: 95 }, (_, c) => c + 32);
function seekIndex(key, how) {
  const id = key + '|' + how, had = seekIdx.find(x => x.id === id); if (had) return had;
  const B = seekBooks.get(key), C = B.C, soft = how === 2 && B.soft || [], own = how !== 1 && B.own || { A: [] }, low = how === 1 ? PLAIN : LOW, L = new Uint8Array(N), P = new Uint32Array(N), G = new Uint8Array(N), E = new Map(), edge = B.cut ? 1 : 2;
  // G: what stands between a letter and the next: 0 = nothing, 1 = blanks, 2 = the end of a line, which may be either (not in a book whose lines end where words end: cut; after a double dash also
  // when the line stops short: such words are cut there). E: where a letter ends that is more than one place long
  let n = 0, k = 0, w = 0, end = -1, i = 0, nextSoft = soft.length ? soft[0] : -1, nextOwn = own.A.length ? own.A[0] : -1;
  while (i < N) for (let col = i % BM.COLS; col < BM.COLS; col++, i++) {
    const c = C[i]; if (c === 0) continue; if (i === nextSoft) { k++; nextSoft = k < soft.length ? soft[k] : -1; if (n) E.set(n - 1, i + 1); end = i + 1; continue; }
    if (n) G[n - 1] = i === end ? col === 0 ? edge : 0 : n > 1 && L[n - 1] === 45 && L[n - 2] === 45 && end - 1 - (end - 1) % BM.COLS !== i - col ? 2 : 1;
    if (i !== nextOwn) { P[n] = i; L[n++] = low[c]; end = i + 1; continue; }
    const e = own.B[w], q = how === 2 ? own.V[w] : own.W[w]; w++; nextOwn = w < own.A.length ? own.A[w] : -1; for (let j = 0, m = 0; j < q.length; j++) { let x = q.charCodeAt(j); if (x === 32) { G[n - 1] = 1; continue; } if (x >= 65 && x <= 90) x += 32; if (m++ && q.charCodeAt(j - 1) !== 32) G[n - 1] = 0; E.set(n, e); P[n] = i; L[n++] = x; } end = e; col += e - i - 1; i = e - 1;
  }
  const x = { id, n, G, E, P: n < N / 2 ? P.slice(0, n) : P, s: new TextDecoder('latin1').decode(L.subarray(0, n)) }; seekIdx = [x].concat(seekIdx).slice(0, 2); return x;
}
const seekWord = c => c >= 48 && c <= 57 || c >= 65 && c <= 90 || c >= 97 && c <= 122;
// f: { q: the letters, gap: after which of them (numbers from 0, in order) a blank stands }
function seekIn(x, f, words, out) {
  const q = f.q, m = q.length, W = new Uint8Array(m), G = x.G; let last = -1; for (const g of f.gap) W[g] = 1;
  for (let i = x.s.indexOf(q); i >= 0;) {
    let ok = true; for (let j = 0; ok && j < m - 1; j++) { const g = G[i + j]; ok = g === 2 || g === W[j]; }
    if (ok && words) ok = !(i > 0 && seekWord(x.s.charCodeAt(i)) && seekWord(x.s.charCodeAt(i - 1)) && G[i - 1] === 0) && !(i + m < x.n && seekWord(x.s.charCodeAt(i + m - 1)) && seekWord(x.s.charCodeAt(i + m)) && G[i + m - 1] === 0);
    if (ok && x.P[i] >= last) { last = x.E.get(i + m - 1) || x.P[i + m - 1] + 1; out.push(x.P[i], last); } i = x.s.indexOf(q, ok ? i + m : i + 1);
  }
}
function seekAll(m) {
  const all = [], one = []; for (const f of m.forms) { if (!f.q) continue; const o = []; seekIn(seekIndex(m.key, m.exact ? 1 : f.soft ? 2 : 0), f, m.words, o); if (o.length) one.push(o); }
  if (one.length < 2) return Uint32Array.from(one[0] || []);
  for (const o of one) for (let i = 0; i < o.length; i += 2) all.push([o[i], o[i + 1]]); all.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const out = []; let end = -1; for (const [s, e] of all) if (s >= end) { out.push(s, e); end = e; } return Uint32Array.from(out);
}
// the words around a hit: [before, itself, after]
function seekAround(C, s, e) { const t = (a, b) => BM.textOf(C, Math.max(0, a), Math.min(N, b)).replace(/ +/g, ' '); return [t(s - 60, s), t(s, Math.min(e, s + 160)), t(e, e + 120)]; }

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
      case 'row': { // the address that a searched recipe stands for (rows-math.js), plus j; with content, the book there
        const t0 = performance.now(), key = m.rec.region + m.rec.digits.slice(0, 64); let A = rows.get(key);
        if (!A) { A = rowAddr(BM, m.rec, m.books); rows.set(key, A); }
        const x = new Uint8Array(N); x.set(BM.addU(BM.trim(A), m.j)); const c = BM.addrToCoords(x, LAY), content = m.content ? BM.scramble(x.slice()) : null;
        post({ id, ok: true, coords: pub(c), content, why: summary(x, c), ms: performance.now() - t0 }, content ? [content.buffer] : []);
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
      case 'peek': { // how some books on one shelf begin (BM.textStart, of the first page), one at a time so other jobs can cut in
        const tok = ++peekToken; let i = 0; const vols = m.vols;
        const step = () => {
          if (tok !== peekToken || i >= vols.length) return;
          const A = BM.coordsToAddr(Object.assign({}, m.c, { vol: vols[i] }), LAY);
          const text = A ? BM.textStart(BM.textOf(BM.scramble(A), 0, BM.PAGE), m.chars || 24) : null;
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
      case 'seek': { // search in a book: m.key names it; the first time also content (or c, its place); forms: see seekIn. Without forms: only get ready. snips: for so many hits also the words around them; around: only the words around these places
        if (m.content || m.c) { let C = m.content; if (!C) { const A = BM.coordsToAddr(m.c, LAY); if (!A) { post({ id, ok: false, beyond: true, error: 'Beyond the end of the library' }); return; } C = BM.scramble(A); } seekBooks.delete(m.key); seekBooks.set(m.key, { C, soft: m.soft || null, cut: !!m.cut, own: m.own || null }); while (seekBooks.size > 12) seekBooks.delete(seekBooks.keys().next().value); seekIdx = seekIdx.filter(x => x.id.split('|')[0] !== m.key); }
        const B = seekBooks.get(m.key); if (!B) { post({ id, ok: true, need: true }); return; } if (m.around) { post({ id, ok: true, snip: m.around.map(q => seekAround(B.C, q[0], q[1])) }); return; } if (!m.forms) { seekIndex(m.key, 0); post({ id, ok: true }); return; }
        const t0 = performance.now(), hits = seekAll(m), snip = []; for (let i = 0; i < Math.min(m.snips || 0, hits.length / 2); i++) snip.push(seekAround(B.C, hits[2 * i], hits[2 * i + 1])); post({ id, ok: true, hits, snip, ms: performance.now() - t0 }, [hits.buffer]); return;
      }
      case 'seekEnd': seekBooks.clear(); seekIdx = []; post({ id, ok: true }); return;   // the search is shut: its strings go
      case 'goto': { // the exact place for a wanted floor and segment: snapped to the library's edge (snapF, snapS: +1 / -1) or, when it does not exist, moved to the nearest edge
        let f = BM.sNorm(m.f), sg = BM.sNorm(m.s), moved = '';
        const has = (a, b) => !!a && !!b && !!BM.coordsToAddr({ side: 0, shelf: 0, vol: 0, floor: a, seg: b }, LAY), huge = n => ({ neg: n < 0, d: new Uint8Array(N).fill(94) });
        if (m.snapF || m.snapS) {
          let c = []; const f0 = has(f, sg) || has(f, BM.S(0)) ? f : edgeOf('floor', f, BM.S(0));
          if (!m.snapF) c = [[f0, edgeOf('seg', f0, huge(m.snapS))]];
          else if (!m.snapS) c = [[edgeOf('floor', huge(m.snapF), sg), sg]];
          else { // a corner: follow the row to its end, then up or down; or the other way round; the one nearer to what was picked
            const s1 = edgeOf('seg', f0, huge(m.snapS)), f1 = s1 && edgeOf('floor', huge(m.snapF), s1), f2 = edgeOf('floor', huge(m.snapF), sg), s2 = f2 && edgeOf('seg', f2, huge(m.snapS)); c = [[f1, s1], [f2, s2]]; }
          c = c.filter(p => has(p[0], p[1])); if (c.length > 1) { const far = p => Math.abs(share(p[0], 0) - share(f, 0)) + Math.abs(share(p[1], 1) - share(sg, 1)); if (far(c[1]) < far(c[0])) c.reverse(); }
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
        if (m.col === 'low' || m.col === 'high') sg = edgeOf('seg', f, huge(m.col === 'low'));   // first to the end of a full corridor, then up or down: a corner is a corner of the square, also where the last floor is shorter
        if (m.row === 'top' || m.row === 'bottom') f = edgeOf('floor', huge(m.row === 'bottom'), sg);
        if (!f || !sg || !BM.coordsToAddr({ side: 0, shelf: 0, vol: 0, floor: f, seg: sg }, LAY)) throw new Error('no such edge place');
        post({ id, ok: true, f, s: sg, edge: edgeInfo(f, sg) }); return;
      }
      case 'outline': post({ id, ok: true, rects: outline(m.F, m.S, m.z, m.zf) }); return;
      case 'tobig': post({ id, ok: true, v: m.list.map(sToBig) }); return;
      case 'frombig': { fbDone = 0; fbTotal = m.list.reduce((a, v) => a + Math.max(1, (v < 0n ? -v : v).toString(16).length * 4 / 6.57 / 32), 0); fbProg = f => post({ id, ok: true, partial: true, progress: Math.min(0.99, f) }); const s = m.list.map(bigToS); fbProg = null; post({ id, ok: true, s }); return; }
      case 'bounds': { // the outer edges: the lowest and highest floor and segment anywhere (the shape itself: 'outline')
        const E = BM.ends(LAY); post({ id, ok: true, f: spanOf(toBig(E.FM, 0, E.FM.length)), s: spanOf(toBig(E.WM, 0, E.WM.length)) }); return;
      }
      case 'cellNumber': { const base = BM.cellNumber(BM.sNorm(m.f), BM.sNorm(m.s), LAY); if (!base) post({ id, ok: false, beyond: true, error: 'Beyond the end of the library' }); else post({ id, ok: true, base }); return; } // short numbers for all books of a segment
      case 'number': { // every digit of a book's number: its address A + 1
        if (!coordsOk(m.c)) throw new Error('Bad coordinates'); const A = BM.coordsToAddr(m.c, LAY); if (!A) { post({ id, ok: false, beyond: true, error: 'Beyond the end of the library' }); return; }
        const n = { neg: false, d: BM.addU(BM.trim(A), 1) }, key = 'A' + sKey(n); let str = decCache.get(key);
        if (!str) { str = bigToDec(sToBig(n), f => post({ id, ok: true, partial: true, progress: f })); decCache.set(key, str); if (decCache.size > 12) decCache.delete(decCache.keys().next().value); }
        post({ id, ok: true, str }); return;
      }
      case 'byNumber': { // the book with a number, written in decimal digits
        const str = String(m.str).replace(/[\s,._\u2019']/g, ''); if (!/^\d+$/.test(str)) throw new Error('A book number has only digits');
        const top = 'The library has fewer books than that: the highest number has ' + BM.fmtInt(Math.floor(N * BM.LOG10_95) + 1) + ' digits'; if (str.replace(/^0+/, '').length > Math.floor(N * BM.LOG10_95) + 1) throw new Error(top);
        fbDone = 0; fbTotal = Math.max(1, str.length / BM.LOG10_95 / 32); fbProg = f => post({ id, ok: true, partial: true, progress: Math.min(0.99, f) }); let n; try { n = parseDecimal(str); } finally { fbProg = null; }
        if (!n.d.length) throw new Error('The first book is number 1'); const A = BM.subU(n.d, 1); if (A.length > N) throw new Error(top);
        const x = new Uint8Array(N); x.set(A); const c = BM.addrToCoords(x, LAY); post({ id, ok: true, coords: pub(c), edge: edgeInfo(c.floor, c.seg) }); return;
      }
      case 'moved': post(Object.assign({ id, ok: true }, oldPlace(m))); return;   // where the books of an old place stand now
      case 'parse': { const s = parseDecimal(m.str); post({ id, ok: true, s }); return; }
      /*@dev*/
      case 'selftest': post({ id, ok: true, report: selfTest(m.seed >>> 0, m.quick, m.layouts) }); return;
      /*@/dev*/
      default: throw new Error('Unknown op ' + m.op);
    }
  } catch (err) { post({ id, ok: false, error: String(err && err.message || err) }); }
};

/*@dev*/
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
  { const H = BM.shape(L); ok('as tall as wide' + tag, Math.abs(H.F0 * H.floor / (H.w0 * H.seg) - 1) < 3e-5, (H.F0 * H.floor / (H.w0 * H.seg)).toFixed(9)); }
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
/*@/dev*/
})();
