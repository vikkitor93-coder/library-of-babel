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
      const n = numInfo(s.d), x = n.str, lead = x ? x.slice(0, 6) : n.lead, tail = x ? Number(x.slice(-6)) : n.tail, digits = n.digits;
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
  // The library is as tall as it is wide: floors x 4.3 m = segments x 64.01 m (to about one part in ten million).
  // A = Q * PER + r,  r = vol + perShelf * (shelf + shelves * side),  Q = the number of the cell (one floor of one segment, both galleries).
  // Q's lowest 2m digits are dealt out in turn (even places: floor code, odd ones: segment code), so everything near floor 0, segment 0 has
  // small numbers. What stands above them, hi (7 or 8 digits), lies in rows of w0: hi = fh * w0 + sh. The rows that are not full any more
  // (hi >= F0 * w0) are counted straight through, W = w0 * 95^m segments to a floor. So every floor has exactly W segments,
  // and only the very last one (code FM) is shorter: it ends at segment code SM. Everything is digit work: no long division anywhere.
  const SIZE = { floor: 4.3, book: 0.0381, rest: 3.05 };
  const LAST = {};
  function lastQ(P) { // the top digits (highest first) of Q's largest value (95^N - 1) / P, and how many digits it has
    if (LAST[P]) return LAST[P]; const d = []; let r = 0, q = 0;
    for (let i = N - 1; i >= 0 && d.length < 14; i--) { const c = r * 95 + 94, x = Math.floor(c / P); r = c - x * P; if (!d.length) { if (!x) continue; q = i + 1; } d.push(x); }
    return LAST[P] = { q, d };
  }
  const SHAPE = {};
  function shape(L) {
    L = L || DEF; const key = L.shelves + 'x' + L.perShelf; if (SHAPE[key]) return SHAPE[key];
    const P = per(L), { q, d } = lastQ(P), m = (q - 7) >> 1, seg = SIZE.rest + L.perShelf * SIZE.book;
    let hi = 0; for (let i = 0; i < q - 2 * m; i++) hi = hi * 95 + d[i];
    const w0 = Math.round(Math.sqrt(hi * SIZE.floor / seg)), F0 = Math.floor(hi / w0);
    return SHAPE[key] = { P, q, m, hi, w0, F0, base: F0 * w0, seg, floor: SIZE.floor };
  }
  function topNum(d, m) { let v = 0; for (let i = d.length - 1; i >= m; i--) v = v * 95 + d[i]; return v; }
  function withTop(d, m, top) { // the low m digits of d with the number `top` above them
    const out = new Uint8Array(m + 9); out.set(d.length > m ? d.subarray(0, m) : d); for (let i = m; top > 0; i++) { out[i] = top % 95; top = Math.floor(top / 95); } return trim(out);
  }
  // cell number Q (digits) -> { fu, su }: the codes of floor and segment
  function cellCodes(Q, L) {
    const H = shape(L), m = H.m, hi = topNum(Q.length > H.q ? Q.subarray(0, H.q) : Q, 2 * m), fl = new Uint8Array(m), sl = new Uint8Array(m);
    if (hi < H.base) {
      for (let j = 0, i = 0, n = Math.min(Q.length, 2 * m); i < n; j++) { fl[j] = Q[i++]; if (i < n) sl[j] = Q[i++]; }
      const sh = hi % H.w0; return { fu: withTop(fl, m, (hi - sh) / H.w0), su: withTop(sl, m, sh) };
    }
    const v = new Uint8Array(m + 9); v.set(Q.subarray(m, 2 * m)); let t = hi - H.base; for (let i = m; t > 0; i++) { v[i] = t % 95; t = Math.floor(t / 95); }
    const sh = divSmall(v, v.length, H.w0); return { fu: withTop(v, m, H.F0 + topNum(v, m)), su: withTop(Q.subarray(0, m), m, sh) };
  }
  // the other way; null where the library has no such cell (the last few numbers of the last floor are told apart by the caller: A runs over)
  function codesCell(fu, su, L) {
    const H = shape(L), m = H.m; if (fu.length > m + 8 || su.length > m + 8) return null;
    const fh = topNum(fu, m), sh = topNum(su, m), Q = new Uint8Array(N); if (sh >= H.w0 || fh > H.F0) return null; let hi;
    if (fh < H.F0) {
      for (let j = 0, n = Math.min(m, fu.length); j < n; j++) Q[2 * j] = fu[j]; for (let j = 0, n = Math.min(m, su.length); j < n; j++) Q[2 * j + 1] = su[j]; hi = fh * H.w0 + sh;
    } else {
      let c = sh; for (let j = 0; j < m; j++) { const v = (j < fu.length ? fu[j] : 0) * H.w0 + c; c = Math.floor(v / 95); Q[m + j] = v - c * 95; } Q.set(su.length > m ? su.subarray(0, m) : su); hi = H.base + c; if (hi > H.hi) return null;
    }
    for (let i = 2 * m; hi > 0; i++) { Q[i] = hi % 95; hi = Math.floor(hi / 95); } return Q;
  }
  // coords: {side, shelf, vol, floor:{neg,d}, seg:{neg,d}}  (all 0-based; vol = book slot on the shelf)
  function slotParts(r, L) { return { vol: r % L.perShelf, shelf: Math.floor(r / L.perShelf) % L.shelves, side: Math.floor(r / (L.perShelf * L.shelves)) }; }
  function rOf(c, L) { return (c.side * L.shelves + c.shelf) * L.perShelf + c.vol; }
  function addrToCoords(A, L) {
    L = L || DEF; const x = A.slice(0, N), r = divSmall(x, x.length, per(L)), k = cellCodes(x, L);
    return Object.assign(slotParts(r, L), { floor: unzz(k.fu), seg: unzz(k.su), r, qlen: tlen(x) });
  }
  function joinAddr(Q, r, P) { const A = new Uint8Array(N); let carry = r; for (let i = 0; i < N; i++) { const v = Q[i] * P + carry; carry = Math.floor(v / 95); A[i] = v - carry * 95; } return carry !== 0 ? null : A; }
  function coordsToAddr(c, L) { L = L || DEF; const Q = codesCell(zz(c.floor), zz(c.seg), L); return Q && joinAddr(Q, rOf(c, L), per(L)); }
  // the library's last floor code and the last segment code on it (digits); every other floor goes up to segment code W - 1
  function ends(L) {
    const H = shape(L); if (H.ends) return H.ends; const x = new Uint8Array(N).fill(94); divSmall(x, N, H.P); const k = cellCodes(x, L), w = new Uint8Array(H.m); w.fill(94);
    return H.ends = { FM: k.fu, SM: k.su, WM: withTop(w, H.m, H.w0 - 1) };
  }

  // The first arrangement (until 22 December 2026): all of Q's digits dealt out in turn, which made the library five times wider than tall.
  // Kept only to find the books of places saved back then.
  function addrToCoordsOld(A, L) {
    L = L || DEF; const x = A.slice(0, N), r = divSmall(x, N, per(L)), qlen = tlen(x), fu = new Uint8Array((qlen + 1) >> 1), su = new Uint8Array(qlen >> 1);
    for (let i = 0; i < qlen; i++) { if (i & 1) su[i >> 1] = x[i]; else fu[i >> 1] = x[i]; }
    return Object.assign(slotParts(r, L), { floor: unzz(trim(fu)), seg: unzz(trim(su)), r });
  }
  function coordsToAddrOld(c, L) {
    L = L || DEF; const fu = zz(c.floor), su = zz(c.seg), Q = new Uint8Array(N); if (fu.length > ((N + 1) >> 1) || su.length > (N >> 1)) return null;
    for (let j = 0; j < fu.length; j++) Q[2 * j] = fu[j]; for (let j = 0; j < su.length; j++) Q[2 * j + 1] = su[j]; return joinAddr(Q, rOf(c, L), per(L));
  }

  // ---------- book numbers ----------
  // A book's number is its address A + 1: 1 to 95^1,312,000. It belongs to the text alone, so it stays the same however the shelves are arranged.
  // Short form: exact up to 60 digits, else the first six and the last six digits and how many there are.
  const LOG95_40 = 19777236052888477663225945810324362911829n; // log10(95) x 10^40
  function numInfo(d) { // of a digit array
    const len = tlen(d); if (len <= 30) { let v = 0n; for (let i = len - 1; i >= 0; i--) v = v * 95n + BigInt(d[i]); return { str: String(v), digits: String(v).length }; }
    const k = 8, E = 10n ** 40n, lg = BigInt(len - k) * LOG95_40, fr = Number(lg % E) / 1e40, w = Math.pow(10, fr) * numOf(d.subarray(len - k, len)), e = Math.floor(Math.log10(w));   // the top 8 digits are good to 15 places
    let lead = Math.floor(w / Math.pow(10, e - 5)), n = Number(lg / E) + e + 1; if (lead >= 1000000) { lead = Math.floor(lead / 10); n++; } if (lead < 100000) { lead = Math.floor(w / Math.pow(10, e - 6)); n--; }
    return { lead: String(lead), tail: modSmall(d.length > len ? d.subarray(0, len) : d, 1e6), digits: n };
  }
  // the first book of a cell, for numbering all its books at once: number = base + r + 1
  function cellNumber(floor, seg, L) { L = L || DEF;
    if (floor.d.length < 20 && seg.d.length < 20) { const a = zz(floor), b = zz(seg); let v = 0n; for (let i = 2 * Math.max(a.length, b.length) - 1; i >= 0; i--) v = v * 95n + BigInt(((i & 1) ? b : a)[i >> 1] || 0); const s = String(v * BigInt(per(L))); if (s.length < 55) return { str: s, digits: s.length }; }   // small: no long arrays, the page may ask
    const Q = codesCell(zz(floor), zz(seg), L), A = Q && joinAddr(Q, 0, per(L)); return A && numInfo(A); }
  function bookNumber(base, r) { // short form of base + r + 1
    if (base.str) { const s = String(BigInt(base.str) + BigInt(r + 1)); return s.length <= 15 ? { text: fmtInt(s), full: s, digits: s.length } : { text: s.slice(0, 6) + '\u2026' + s.slice(-6), full: s, digits: s.length }; }
    return { text: base.lead + '\u2026' + String((base.tail + r + 1) % 1e6).padStart(6, '0'), digits: base.digits };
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
  // how a text begins, one rule wherever a book shows it: leading blanks skipped, runs of blanks closed up
  function textStart(s, n) { return String(s || '').replace(/\s+/g, ' ').trim().slice(0, n); }

  return {
    PAGES, LINES, COLS, PAGE, N, DEF, SIDES, per, ROUNDS, LOG10_95, SIZE, shape, ends, lastQ, cellCodes, codesCell,
    scramble, unscramble, addrToCoords, coordsToAddr, addrToCoordsOld, coordsToAddrOld, rOf, topNum, numInfo, cellNumber, bookNumber,
    S, sNorm, sNum, sAdd, sEq, sDiff, sMod, sShort, sInfo, sDigits, isSmall, zz, unzz, fmtInt,
    trim, tlen, numOf, digitsOf, addU, subU, cmpU, divSmall, modSmall,
    mulberry, cleanText, layout, layoutPassage, buildBook, buildFromStr, splitVolumes, countContaining, avoidExact, correlation, textOf, textStart, hashRange
  };
})();
if (typeof module !== 'undefined') module.exports = BM;
