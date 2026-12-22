/* Library of Babel: the library's math. Runs in the page and in the worker.
   A place in the library is a number A with N base-95 digits (Uint8Array, little-endian).
   A book's text is scramble(A): a keyed, exactly reversible Feistel permutation of the digits.
   Digit d stands for the character with code 32 + d. */
var BM = (function () {
  'use strict';
  const PAGES = 410, LINES = 40, COLS = 80, PAGE = LINES * COLS, N = PAGES * PAGE; // 1,312,000
  // Default layout from A Short Stay in Hell: 8 shelves x 1,600 books per gallery side per segment.
  const DEF = { shelves: 8, perShelf: 1600 }; const SIDES = 2;
  function per(L) { L = L || DEF; return L.shelves * L.perShelf * SIDES; }
  const H = N / 2, ROUNDS = 4;
  const FMAX = (N - 1 + 1) >> 1;      // floor code digits: Q digits 0,2,4,... (656,000)
  const SMAX = (N - 1) >> 1;          // segment code digits: Q digits 1,3,5,... (655,999)
  const KEY = [0x6c696272, 0x61727920, 0x6f662062, 0x6162656c]; // the library's fixed key
  const LOG10_95 = Math.log10(95);

  // ---------- the scramble (address <-> text) ----------
  function hashRange(x, s, e, k) {
    let h1 = (0x811c9dc5 ^ k) | 0, h2 = (0x9747b28c + k) | 0;
    for (let i = s; i < e; i++) {
      const d = x[i];
      h1 = Math.imul(h1 ^ d, 0x01000193);
      h2 = Math.imul(h2 ^ d ^ (h1 >>> 15), 0x5bd1e995);
      h2 ^= h2 >>> 13;
    }
    h1 ^= h1 >>> 16; h1 = Math.imul(h1, 0x85ebca6b); h1 ^= h2; h1 ^= h1 >>> 13;
    h2 = Math.imul(h2 ^ (h1 >>> 16), 0xc2b2ae35); h2 ^= h2 >>> 15;
    return [h1 | 0, h2 | 0];
  }
  // dst[i] += stream(hash(src)) (sign 1) or -= (sign -1), mod 95
  function round(x, src, dst, len, r, sign) {
    const hh = hashRange(x, src, src + len, KEY[r] ^ Math.imul(r + 1, 0x9e3779b9));
    let a = hh[0], b = hh[1], c = KEY[(r + 1) & 3] ^ r, d = 1;
    for (let i = 0; i < 12; i++) { const t = (a + b | 0) + d | 0; d = d + 1 | 0; a = b ^ b >>> 9; b = c + (c << 3) | 0; c = (c << 21 | c >>> 11); c = c + t | 0; }
    for (let i = 0; i < len; i++) {
      const t = (a + b | 0) + d | 0; d = d + 1 | 0; a = b ^ b >>> 9; b = c + (c << 3) | 0; c = (c << 21 | c >>> 11); c = c + t | 0;
      const v = (t >>> 0) % 95, j = dst + i;
      let y = x[j] + (sign > 0 ? v : 95 - v); if (y >= 95) y -= 95; x[j] = y;
    }
  }
  function scramble(x) { for (let r = 0; r < ROUNDS; r++) { if (r % 2 === 0) round(x, 0, H, H, r, 1); else round(x, H, 0, H, r, 1); } return x; }
  function unscramble(x) { for (let r = ROUNDS - 1; r >= 0; r--) { if (r % 2 === 0) round(x, 0, H, H, r, -1); else round(x, H, 0, H, r, -1); } return x; }

  // ---------- digit arrays ----------
  function tlen(d) { let n = d.length; while (n > 0 && d[n - 1] === 0) n--; return n; }
  function trim(d) { const n = tlen(d); return n === d.length ? d : d.slice(0, n); }
  function divSmall(x, len, m) { let r = 0; for (let i = len - 1; i >= 0; i--) { const c = r * 95 + x[i]; const q = (c / m) | 0; x[i] = q; r = c - q * m; } return r; }
  function modSmall(d, m) { let r = 0; for (let i = d.length - 1; i >= 0; i--) r = (r * 95 + d[i]) % m; return r; }
  function addU(d, k) { // d + k, k >= 0 small
    const out = new Uint8Array(d.length + 4); out.set(d); let c = k, i = 0;
    while (c > 0) { const v = out[i] + c; out[i] = v % 95; c = Math.floor(v / 95); i++; }
    return trim(out);
  }
  function subU(d, k) { // d - k, needs d >= k
    const out = d.slice(); let b = k, i = 0;
    while (b > 0) { const take = b % 95; b = Math.floor(b / 95); let v = out[i] - take; if (v < 0) { v += 95; b += 1; } out[i] = v; i++; if (i > out.length && b > 0) throw new Error('subU underflow'); }
    return trim(out);
  }
  function cmpU(a, b) { if (a.length !== b.length) return a.length < b.length ? -1 : 1; for (let i = a.length - 1; i >= 0; i--) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1; return 0; }
  function subBig(a, b) { const out = a.slice(); let br = 0; for (let i = 0; i < out.length; i++) { let v = out[i] - (i < b.length ? b[i] : 0) - br; if (v < 0) { v += 95; br = 1; } else br = 0; out[i] = v; } return trim(out); }
  function numOf(d) { let v = 0; for (let i = d.length - 1; i >= 0; i--) v = v * 95 + d[i]; return v; }
  function digitsOf(n) { const out = []; n = Math.floor(Math.abs(n)); while (n > 0) { out.push(n % 95); n = Math.floor(n / 95); } return new Uint8Array(out); }

  // ---------- signed numbers {neg, d} (floors and segments) ----------
  const SMALL = 7; // up to 7 digits fits a double exactly (95^7 < 2^53)
  function S(n) { return { neg: n < 0, d: digitsOf(n) }; }
  function sNorm(s) { s.d = trim(s.d); if (s.d.length === 0) s.neg = false; return s; }
  function isSmall(s) { return s.d.length <= SMALL; }
  function sNum(s) { return isSmall(s) ? (s.neg ? -numOf(s.d) : numOf(s.d)) : (s.neg ? -Infinity : Infinity); }
  function sAdd(s, k) {
    if (k === 0) return s;
    if (isSmall(s)) return S(sNum(s) + k);
    if (!s.neg) return sNorm({ neg: false, d: k > 0 ? addU(s.d, k) : subU(s.d, -k) });
    return sNorm({ neg: true, d: k > 0 ? subU(s.d, k) : addU(s.d, -k) });
  }
  function sEq(a, b) { return a.neg === b.neg && cmpU(a.d, b.d) === 0; }
  function sDiff(a, b) { // a - b as a Number, or +/-Infinity when huge
    if (isSmall(a) && isSmall(b)) return sNum(a) - sNum(b);
    if (a.neg !== b.neg) return a.neg ? -Infinity : Infinity;
    const c = cmpU(a.d, b.d); if (c === 0) return 0;
    const big = c > 0 ? a.d : b.d, small = c > 0 ? b.d : a.d;
    if (big.length - small.length > 1) return (c > 0) !== a.neg ? Infinity : -Infinity;
    const m = subBig(big, small);
    const mag = m.length <= SMALL ? numOf(m) : Infinity;
    return ((c > 0) !== a.neg) ? mag : -mag;
  }
  function sMod(s, m) { const r = modSmall(s.d, m); return s.neg ? (m - r) % m : r; }

  // decimal display: exact when small, else lead digits + last digits + digit count
  function sInfo(s) {
    if (s._info) return s._info;
    let info;
    if (isSmall(s)) { const v = sNum(s); info = { small: true, str: String(v), digits: String(Math.abs(v)).length, neg: s.neg }; }
    else {
      const d = s.d, k = 7, top = numOf(d.subarray(d.length - k));
      const lg = Math.log10(top) + (d.length - k) * LOG10_95;
      const digits = Math.floor(lg) + 1;
      const lead = String(Math.floor(Math.pow(10, lg - Math.floor(lg) + 5))).slice(0, 6);
      const tail = modSmall(d, 1e6);
      info = { small: false, lead, tail, digits, neg: s.neg };
    }
    Object.defineProperty(s, '_info', { value: info, enumerable: false, writable: true });
    return info;
  }
  function fmtInt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function sShort(s, k) { // abbreviated decimal of s + k (k small)
    k = k || 0;
    const info = sInfo(s);
    if (info.small) { const v = Number(info.str) + k; return String(v).replace('-', '\u2212'); }
    let t = info.neg ? (info.tail - k) : (info.tail + k); t = ((t % 1e6) + 1e6) % 1e6;
    return (info.neg ? '\u2212' : '') + info.lead + '\u2026' + String(t).padStart(6, '0');
  }
  function sDigits(s) { return sInfo(s).digits; }

  // zigzag: 0,-1,1,-2,2 ... <-> 0,1,2,3,4 ...
  function zz(s) { // signed -> unsigned code
    const two = new Uint8Array(s.d.length + 1); let c = 0;
    for (let i = 0; i < s.d.length; i++) { const v = s.d[i] * 2 + c; two[i] = v % 95; c = v >= 95 ? 1 : 0; } two[s.d.length] = c;
    const t = trim(two);
    return s.neg ? subU(t, 1) : t;
  }
  function unzz(u) {
    let par = 0; for (let i = 0; i < u.length; i++) par += u[i] & 1; par &= 1; // 95 is odd, so parity = digit-sum parity
    const x = par ? addU(u, 1) : u.slice();
    divSmall(x, x.length, 2);
    return sNorm({ neg: !!par, d: x });
  }

  // ---------- address <-> coordinates ----------
  const QMAX = {};
  function qmax(P) { if (!QMAX[P]) { const x = new Uint8Array(N).fill(94); divSmall(x, N, P); QMAX[P] = x; } return QMAX[P]; }
  // coords: {side, shelf, vol, floor:{neg,d}, seg:{neg,d}}  (all 0-based; vol = book slot on the shelf)
  // A = Q * PER + r,  r = vol + perShelf * (shelf + shelves * side)
  function addrToCoords(A, L) {
    L = L || DEF; const P = per(L);
    const x = A.slice(0, N);
    const r = divSmall(x, N, P);
    const qlen = tlen(x);
    const fu = new Uint8Array((qlen + 1) >> 1), su = new Uint8Array(qlen >> 1);
    for (let i = 0; i < qlen; i++) { if (i & 1) su[i >> 1] = x[i]; else fu[i >> 1] = x[i]; }
    return {
      vol: r % L.perShelf, shelf: Math.floor(r / L.perShelf) % L.shelves, side: Math.floor(r / (L.perShelf * L.shelves)),
      floor: unzz(trim(fu)), seg: unzz(trim(su)), r: r, qlen: qlen
    };
  }
  function coordsToAddr(c, L) {
    L = L || DEF; const P = per(L);
    const fu = zz(c.floor), su = zz(c.seg);
    if (fu.length > ((N + 1) >> 1) || su.length > (N >> 1)) return null;
    const Q = new Uint8Array(N);
    for (let j = 0; j < fu.length; j++) Q[2 * j] = fu[j];
    for (let j = 0; j < su.length; j++) Q[2 * j + 1] = su[j];
    const M = qmax(P);
    for (let i = N - 1; i >= 0; i--) { if (Q[i] !== M[i]) { if (Q[i] > M[i]) return null; break; } }
    const r = (c.side * L.shelves + c.shelf) * L.perShelf + c.vol;
    const A = new Uint8Array(N); let carry = r;
    for (let i = 0; i < N; i++) { const v = Q[i] * P + carry; A[i] = v % 95; carry = Math.floor(v / 95); }
    if (carry !== 0) return null;
    return A;
  }

  // ---------- text ----------
  function mulberry(seed) { let a = seed >>> 0; return function () { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function cleanText(s) { // map to the 95 printable ASCII characters; keep newlines
    let changed = 0;
    s = s.replace(/\r\n?/g, '\n').replace(/\t/g, ' ').replace(/[\u2018\u2019\u201A\u2032]/g, "'").replace(/[\u201C\u201D\u201E\u2033]/g, '"')
      .replace(/[\u2013\u2014\u2212]/g, '-').replace(/\u2026/g, '...').replace(/[\u00A0\u2000-\u200B\u202F]/g, ' ');
    let out = '';
    for (const ch of s) { const c = ch.charCodeAt(0); if (ch === '\n' || (c >= 32 && c <= 126 && ch.length === 1)) out += ch; else { out += '?'; changed++; } }
    return { text: out, changed };
  }
  // ---------- placing a passage ----------
  // mode 'unbroken': one continuous run; typed line breaks become one space.
  // mode 'lines': each typed line starts a new 80-character row; the rest of the row is spaces; blank lines are rows of spaces.
  // mode 'wrap': like 'lines', but long lines wrap at word boundaries; row ends are spaces.
  // The result is one contiguous string (spaces included) that starts at `start`.
  function layoutPassage(text, start, mode) {
    if (!mode) mode = text.indexOf('\n') >= 0 ? 'lines' : 'unbroken';
    if (mode === 'unbroken') return text.replace(/\n/g, ' ');
    const out = []; let col = start % COLS;
    const pad = () => { out.push(' '.repeat(COLS - col)); col = 0; };
    text.split('\n').forEach(ln => {
      if (mode === 'lines') { out.push(ln); col = (col + ln.length) % COLS; if (col !== 0 || ln.length === 0) pad(); return; }
      if (!ln.length) { pad(); return; }
      const words = ln.split(' '); let rowLen = 0;
      for (let w of words) {
        const sep = rowLen > 0 ? 1 : 0;
        if (col + sep + w.length <= COLS) { if (sep) { out.push(' '); col++; } out.push(w); col += w.length; rowLen++; continue; }
        if (col > 0) pad();
        while (w.length > COLS - col) { const k = COLS - col; out.push(w.slice(0, k)); w = w.slice(k); col = 0; }
        out.push(w); col += w.length; rowLen = 1;
      }
      if (col !== 0) pad();
    });
    return out.join('');
  }
  // one book from a laid-out string. surround: 'random' (true Babel), 'page' (the pages it touches are blank, the rest random), 'blank'
  function buildFromStr(str, start, surround, seed) {
    if (start < 0 || start + str.length > N) return null;
    const x = new Uint8Array(N);
    if (surround !== 'blank') { const rnd = mulberry(seed); for (let i = 0; i < N; i++) x[i] = Math.floor(rnd() * 95); }
    if (surround === 'page') { const p0 = Math.floor(start / PAGE) * PAGE, p1 = Math.ceil((start + str.length) / PAGE) * PAGE; x.fill(0, p0, Math.min(N, p1)); }
    for (let i = 0; i < str.length; i++) x[start + i] = str.charCodeAt(i) - 32;
    return { content: x, runs: str.length ? [[start, start + str.length]] : [], fixed: str.length, span: str.length, str };
  }
  function buildBook(text, start, filler, seed, mode, surround) {
    return buildFromStr(layoutPassage(text, start, mode), start, surround || (filler === 'blank' ? 'blank' : 'random'), seed);
  }
  // a text longer than one book continues in the next volume, exactly where the last one ended (rows stay whole: books are 80-wide rows)
  function splitVolumes(str, start) {
    const vols = [{ str: str.slice(0, N - start), start }];
    for (let i = N - start; i < str.length; i += N) vols.push({ str: str.slice(i, i + N), start: 0 });
    return vols;
  }
  function layout(text, start) { const s = layoutPassage(text, start); return { runs: [[start, start + s.length]], fixed: s.length, span: s.length }; }

  // ---------- how many books contain a passage (each book counted once) ----------
  // Guibas–Odlyzko: length-n strings over q symbols that avoid pattern p have generating function c(z) / (z^L + (1 - qz) c(z)),
  // where c is the pattern's correlation polynomial (c_i = 1 when p overlaps itself shifted by i).
  function correlation(p) {
    const L = p.length, pi = new Int32Array(L);
    for (let i = 1; i < L; i++) { let k = pi[i - 1]; while (k > 0 && p[i] !== p[k]) k = pi[k - 1]; if (p[i] === p[k]) k++; pi[i] = k; }
    const c = new Uint8Array(L); if (L) c[0] = 1; let b = L ? pi[L - 1] : 0; while (b > 0) { c[L - b] = 1; b = pi[b - 1]; }
    return c;
  }
  // exact (BigInt) number of length-n strings that avoid p, from the same generating function; small n only
  function avoidExact(p, n, q) {
    const L = p.length, c = correlation(p), d = new Array(L + 1).fill(0n);
    for (let i = 0; i < L; i++) { d[i] += BigInt(c[i]); d[i + 1] -= BigInt(q * c[i]); } d[L] += 1n;
    const A = [];
    for (let m = 0; m <= n; m++) { let v = m < L ? BigInt(c[m]) : 0n; for (let k = 1; k <= Math.min(m, L); k++) if (d[k]) v -= d[k] * A[m - k]; A.push(v); }
    return A[n];
  }
  // log10 of the number of books (length n, q symbols) that hold p at least once, each book counted once
  function countContaining(p, n, q) {
    n = n || N; q = q || 95;
    const L = p.length, lq = Math.log10(q);
    if (L === 0) return { log10: n * lq, oneIn: 0, allBut: Infinity, method: 'empty', starts: n + 1 };
    if (L > n) return { log10: -Infinity, oneIn: Infinity, allBut: 0, method: 'none', starts: 0 };
    const c = correlation(p);
    const cAt = z => { let v = 0, zi = 1; for (let i = 0; i < L; i++) { if (c[i]) v += zi; zi *= z; if (zi < 1e-300) break; } return v; };
    const czAt = z => { let v = 0, zi = 1; for (let i = 0; i < L; i++) { if (c[i]) v += i * zi; zi *= z; if (zi < 1e-300) break; } return v; }; // z c'(z)
    const c1 = cAt(1 / q), logt0 = -L * lq - Math.log10(c1);
    if (logt0 + Math.log10(n) < -7) { // a rare passage: first order is exact to many digits
      const corr = n - L + 1 + czAt(1 / q) / c1, eps10 = logt0 + Math.log10(corr);
      return { log10: n * lq + eps10, oneIn: -eps10, allBut: 0, method: 'first-order', starts: n - L + 1 };
    }
    let t = Math.pow(10, logt0);
    for (let k = 0; k < 300; k++) { const nt = Math.exp(L * Math.log1p(t) - L * Math.log(q)) / cAt((1 + t) / q); if (Math.abs(nt - t) <= 1e-15 * t) { t = nt; break; } t = nt; }
    const rho = (1 + t) / q, g = 1 - L + czAt(rho) / cAt(rho);
    const lnf = -Math.log1p(t * g) - n * Math.log1p(t);    // ln(share of books that avoid it)
    const eps10 = Math.log10(-Math.expm1(lnf));             // log10(share that contain it)
    return { log10: n * lq + eps10, oneIn: -eps10, allBut: -lnf / Math.LN10, method: 'pole', starts: n - L + 1 };
  }
  function textOf(x, s, e) { let out = ''; for (let i = s; i < e; i++) out += String.fromCharCode(x[i] + 32); return out; }

  return {
    PAGES, LINES, COLS, PAGE, N, DEF, SIDES, per, ROUNDS, LOG10_95, FMAX, SMAX,
    scramble, unscramble, addrToCoords, coordsToAddr, qmax,
    S, sNorm, sNum, sAdd, sEq, sDiff, sMod, sShort, sInfo, sDigits, isSmall, zz, unzz, fmtInt,
    trim, tlen, numOf, digitsOf, addU, subU, cmpU, divSmall, modSmall,
    mulberry, cleanText, layout, layoutPassage, buildBook, buildFromStr, splitVolumes, countContaining, avoidExact, correlation, textOf, hashRange
  };
})();
if (typeof module !== 'undefined') module.exports = BM;
