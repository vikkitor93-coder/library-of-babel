// Books that stand side by side by the library's own maths (SERIES.md). Nothing here changes the library, and nothing in the library knows about it: this only works out
// an ADDRESS from a recipe. Book j = the book at address A + j, opened like any other. A was searched for (tools/mine): the noise around the texts was chosen so that the
// library's own rounds (math.js) put book j's text into book A + j. Used by the worker (the page) and by tools/mine/mine.js (the search).
//   rec: { seed, region, digits }     books: [{ at, pages }]  pages: whole typeset pages (3200 letters each), the first of them page `at` (0-based) of book j
// Volume 1 stands on the left half of its book (pages 1 to 205), every later one on the right half.
function rowSetup(BM, seed, books) {
  const N = BM.N, H = N / 2, KEY = [0x6c696272, 0x61727920, 0x6f662062, 0x6162656c], rkey = r => KEY[r] ^ Math.imul(r + 1, 0x9e3779b9), k = books.length;
  function stream(r, hh) { // the digits round r of math.js adds, from the hash value hh
    let a = hh[0], b = hh[1], c = KEY[(r + 1) & 3] ^ r, d = 1; const out = new Uint8Array(H);
    for (let i = -12; i < H; i++) { const t = (a + b | 0) + d | 0; d = d + 1 | 0; a = b ^ b >>> 9; b = c + (c << 3) | 0; c = (c << 21 | c >>> 11); c = c + t | 0; if (i >= 0) out[i] = (t >>> 0) % 95; }
    return out;
  }
  const hash = (r, x) => BM.hashRange(x, 0, x.length, rkey(r));
  const add = (x, y) => { const o = new Uint8Array(x.length); for (let i = 0; i < x.length; i++) { const v = x[i] + y[i]; o[i] = v >= 95 ? v - 95 : v; } return o; };
  const plusJ = (x, j) => { const o = x.slice(); o[0] += j; return o; };
  let rs = seed >>> 0; const rnd = () => { rs = rs + 0x6D2B79F5 | 0; let t = Math.imul(rs ^ rs >>> 15, 1 | rs); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return (t ^ t >>> 14) >>> 0; };
  // the digits each book wants, per half: [offset in the half, typeset pages]
  const want = books.map(b => { if (!b.pages || b.pages.length % BM.PAGE) throw new Error('texts are whole pages'); const g = b.at * BM.PAGE; if (g < H && g + b.pages.length > H) throw new Error('a volume must stand in one half of its book'); const left = g < H, off = left ? g : g - H, d = new Uint8Array(b.pages.length); for (let i = 0; i < d.length; i++) { const v = b.pages.charCodeAt(i) - 32; if (v < 0 || v > 94) throw new Error('a letter the library does not have'); d[i] = v; } return { left, off, d }; });
  if (want.some((w, j) => w.left !== (j === 0))) throw new Error('volume 1 stands on the left half, the others on the right');
  // targets: a hash value for every book, and one more for the book whose text is on the left half
  const t1 = want.map(() => [rnd() | 0, rnd() | 0]), t3 = want.map(w => w.left ? [rnd() | 0, rnd() | 0] : null);
  const S1 = t1.map(t => stream(1, t)), S3 = t3.map(t => t && stream(3, t));
  const L0 = new Uint8Array(H); for (let i = 0; i < H; i++) L0[i] = rnd() % 95; L0[0] = rnd() % (96 - k);
  want.forEach((w, j) => { if (w.left) for (let i = 0; i < w.d.length; i++) { const p = w.off + i, v = w.d[i] - S1[j][p] - S3[j][p] - (p === 0 ? j : 0); L0[p] = ((v % 95) + 95) % 95; } });
  if (L0[0] + k - 1 > 94) throw new Error('digit 0 would carry: take another seed');
  const S0 = want.map((w, j) => stream(0, hash(0, plusJ(L0, j)))), S2 = want.map((w, j) => stream(2, hash(2, add(plusJ(L0, j), S1[j]))));
  const R0 = new Uint8Array(H); for (let i = 0; i < H; i++) R0[i] = rnd() % 95;
  const used = new Uint8Array(H);
  want.forEach((w, j) => { if (!w.left) for (let i = 0; i < w.d.length; i++) { const p = w.off + i; if (used[p]) throw new Error('two books want one place'); used[p] = 1; R0[p] = ((w.d[i] - S0[j][p] - S2[j][p]) % 95 + 95) % 95; } });
  const machines = want.map((w, j) => ({ key: rkey(1), off: S0[j], t: t1[j] })); want.forEach((w, j) => { if (t3[j]) machines.push({ key: rkey(3), off: add(S0[j], S2[j]), t: t3[j] }); });
  return { H, L0, R0, used, machines };
}
// the address A of volume 1: the noise from the seed, the texts, and the digits the search found
function rowAddr(BM, rec, books) {
  const s = rowSetup(BM, rec.seed, books), p0 = rec.region; for (let i = 0; i < rec.digits.length; i++) { const d = rec.digits.charCodeAt(i) - 32; if (s.used[p0 + i]) throw new Error('the recipe does not fit its texts'); s.R0[p0 + i] = d; }
  // the recipe is only good for the texts it was searched for
  const R = s.R0; for (const m of s.machines) { let a = 0x811c9dc5 ^ m.key, b = 0x9747b28c + m.key | 0; const x = new Uint8Array(s.H); for (let i = 0; i < s.H; i++) { const v = R[i] + m.off[i]; x[i] = v >= 95 ? v - 95 : v; } const h = BM.hashRange(x, 0, x.length, m.key); if (h[0] !== m.t[0] || h[1] !== m.t[1]) throw new Error('the recipe does not match its texts'); }
  const A = new Uint8Array(BM.N); A.set(s.L0, 0); A.set(R, s.H); return A;
}
if (typeof module !== 'undefined') module.exports = { rowSetup, rowAddr };
