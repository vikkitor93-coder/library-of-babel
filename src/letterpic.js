// =====================================================================
// Letter pictures: a whole picture into letters at once, and whole pages of letters onto the screen at once, at any zoom.
// Used by the photo screen, the GIF screen, the flipbook, the Whole picture and the Whole book view (paint-import.js, gif-import.js, flipbook.js, paint.js, wholebook.js).
//   Making:  the picture is read at 2 x 4 spots a letter; the darkness of the letter and the way its 8 spots differ from it make a number, and a table
//            (filled as it is needed) says which of the letters, measured in the book's own typeface, has that darkness and lies that way.
//   Drawing: always the letters themselves. A letter smaller than a pixel gives the pixel its share of ink, no more: from afar a page is as dark as
//            its letters are, close up they are the same letters. By the graphics chip (one rectangle, a small shader) or, without one, by adding up small prints.
//   Ink:     how thick the strokes are printed in these views. One setting for every book, kept on the device; it never changes a letter.
// =====================================================================

// ---------- the arithmetic. Uses nothing outside itself but what paintCore() gives it: the worker is made from its source ----------
function letterCore(PT) {
  const COLS = 80, LINES = 40, PAGE = COLS * LINES, SHAPES = 6561;
  // a picture: { w, h, lum }: a byte a dot, 0 dark to 254 light, 255 where there is nothing. holes: there is such a dot. mip: itself, then each time half as large
  function halves(p) {
    if (p.mip) return p.mip; const out = p.mip = [p];
    for (let q = p; Math.min(q.w, q.h) > 8 && out.length < 8;) {
      const w = q.w >> 1, h = q.h >> 1, s = q.lum, W = q.w, d = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0, a = y * 2 * W, i = y * w; x < w; x++, a += 2, i++) {
        const s0 = s[a], s1 = s[a + 1], s2 = s[a + W], s3 = s[a + W + 1];
        if (!p.holes) d[i] = s0 + s1 + s2 + s3 + 2 >> 2; else { let v = 0, n = 0; if (s0 < 255) { v += s0; n++; } if (s1 < 255) { v += s1; n++; } if (s2 < 255) { v += s2; n++; } if (s3 < 255) { v += s3; n++; } d[i] = n > 1 ? Math.min(254, Math.round(v / n)) : 255; }
      }
      out.push(q = { w, h, lum: d });
    }
    return out;
  }
  // raw: the ink of the 95 letters, 8 x 16 dots each (0..1), as these views print them; thin: as the book prints them. set: the letters allowed (codes). all: every letter is
  function kit(raw, thin, set, all) {
    const pool = [...new Set([32].concat(set))], dens = new Float32Array(95), spots = new Float32Array(95 * 8);
    for (let i = 0; i < 95; i++) { for (let y = 0; y < 16; y++) for (let x = 0; x < 8; x++) spots[i * 8 + (y >> 2) * 2 + (x >> 2)] += raw[i * 128 + y * 8 + x] / 16; for (let s = 0; s < 8; s++) dens[i] += spots[i * 8 + s] / 8; }
    let max = 0; for (const c of pool) max = Math.max(max, dens[c - 32]);
    const strokes = ' ()/\\|_-\'.,`:;^"~=<>'.split('').map(s => s.charCodeAt(0)).filter(c => pool.includes(c));
    return { thin, pool, all, dens, spots, max: max || 1, strokes: strokes.length > 2 ? strokes : pool, lines: null, lineT: new Uint8Array(16 * 25), tables: new Map() };
  }
  // the letter for a stroke through a letter's place: at angle n / 16 of half a turn, its middle `off` dots from the middle of the place
  function strokeLetter(K, n, o) {
    const got = K.lineT[n * 25 + o]; if (got) return got; K.lines = K.lines || PT.shapes(K.thin, K.strokes, K.all); const a = n * Math.PI / 16, nx = -Math.sin(a), ny = Math.cos(a), off = o - 12, d = new Float32Array(128);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 8; x++) if (Math.abs((x - 3.5) * nx + (y - 7.5) * ny - off) < 1.05) d[y * 8 + x] = 1;
    return K.lineT[n * 25 + o] = PT.nearest(d, K.lines, { a, w: 0.95 });
  }
  // which letter: k of n shades, the spots' pattern (three states each), how strong it is (0, 1)
  function pick(K, k, n, strong, code, detail) {
    const want = k / (n - 1) * K.max, amp = (strong ? 0.42 : 0.2) * K.max, goal = new Float64Array(8); for (let s = 0, c = code; s < 8; s++, c = c / 3 | 0) goal[s] = Math.max(0, Math.min(K.max * 1.15, want + (c % 3 - 1) * amp));
    let best = 32, score = 1e9;
    for (const c of K.pool) {
      const i = c - 32, off = K.dens[i] - want; let s = off * off * 9; if (s >= score) continue;
      if (detail > 0) { let f = 0; for (let j = 0; j < 8; j++) { const e = K.spots[i * 8 + j] - goal[j]; f += e * e; } s += f / 8 * detail * (code === 3280 ? 1.2 : 4); }
      s += PT.prior(String.fromCharCode(c)) * 4e-5; if (s < score) { score = s; best = c; }
    }
    return best;
  }
  // an even place: up to eight letters that do about as well, so that an even tone is a mixture, as in print, and not rows of one sign
  function even(K, k, n, detail, vary) {
    const want = k / (n - 1) * K.max, list = []; if (!k) return new Uint8Array(8).fill(32);
    for (const c of K.pool) { const i = c - 32, off = K.dens[i] - want; let f = 0; for (let j = 0; j < 8; j++) { const e = K.spots[i * 8 + j] - want; f += e * e; } list.push([off * off * 9 + f / 8 * detail * 1.2 + PT.prior(String.fromCharCode(c)) * 4e-5, c, Math.abs(off)]); }
    list.sort((a, b) => a[0] - b[0]); const reach = Math.max(0.5 / (n - 1), 0.03) * K.max * vary, good = list.filter((q, j) => !j || q[1] !== 32 && q[2] <= Math.max(reach, list[0][2]) && q[0] < list[0][0] + 0.02 * vary).slice(0, 8); return Uint8Array.from({ length: 8 }, (_, j) => good[j % good.length][1]);
  }
  const NOISE = (() => { const a = new Float32Array(4096); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const v = 0.06711056 * x + 0.00583715 * y, u = 52.9829189 * (v - Math.floor(v)); a[y * 64 + x] = u - Math.floor(u) - 0.5; } return a; })();   // an even, unordered grain
  // The whole picture. J: { nx, ny (pages), at: [a, b, c, d, e, f] } where dot (x, y) of the pages (640 a page each way) shows spot (a x + b y + e, c x + d y + f) of the picture;
  // Q: black, white, gamma, contrast, bright, invert, blur, sharp, edge, detail, vary, dither, amount, shades. -> the letters (codes 32..126), page after page; with from and to in J only those rows of pages. Stops in between (yield)
  function* steps(pic, J, Q, K) {
    const nx = J.nx, first = J.from || 0, last = J.to || J.ny, cols = nx * COLS, out = new Uint8Array(nx * (last - first) * PAGE).fill(32), [A, B, C, D, E0, F0] = J.at;
    const mips = halves(pic), size = 4 * Math.sqrt(Math.abs(A * D - B * C)), src = mips[Math.max(0, Math.min(mips.length - 1, Math.round(Math.log2(Math.max(1e-6, size)) - 0.1)))], kx = src.w / pic.w, ky = src.h / pic.h, holes = !!pic.holes, straight = Math.abs(B) < 1e-9 && Math.abs(C) < 1e-9;
    // light -> darkness 0..255
    const curve = new Uint8Array(256), span = Math.max(0.02, Q.white - Q.black); for (let i = 0; i < 255; i++) { let x = (i / 254 - Q.black) / span; x = x < 0 ? 0 : x > 1 ? 1 : x; if (Q.gamma !== 1) x = Math.pow(x, 1 / Q.gamma); x = (x - 0.5) * Q.contrast + 0.5 + Q.bright; x = x < 0 ? 0 : x > 1 ? 1 : x; curve[i] = Math.round(255 * (Q.invert ? x : 1 - x)); }
    const W = cols * 2 + 2 * PAD, BAND = LINES * 4 + 2 * PAD, dark = new Uint8Array(W * BAND), sharp = Q.sharp > 0 ? new Uint8ClampedArray(W * BAND) : dark, soft = Q.blur > 0.05 ? new Uint8Array(W * BAND) : null;
    const x0 = new Int32Array(W), x1 = new Int32Array(W), wx = new Int32Array(W); if (straight) for (let x = 0; x < W; x++) { let u = (A * ((x - PAD + 0.5) * 4) + E0) * kx - 0.5; u = u < 0 ? 0 : u > src.w - 1 ? src.w - 1 : u; x0[x] = u; x1[x] = Math.min(src.w - 1, x0[x] + 1); wx[x] = Math.round((u - x0[x]) * 128); }
    const P = { src, W, A, B, C, D, E0, F0, kx, ky, holes, curve, x0, x1, wx, dark, rows: [new Uint16Array(W), new Uint16Array(W)], held: [-1, -1] };
    const n = Math.max(2, Math.min(24, Math.round(Q.shades))), detail = Q.detail, vary = Q.vary === undefined ? 0.45 : Q.vary, key = n + '|' + detail + '|' + vary; let table = K.tables.get(key); if (!table) { if (K.tables.size > 7) K.tables.clear(); K.tables.set(key, table = { by: new Uint8Array(n * 2 * SHAPES), even: new Uint8Array(n * 8) }); for (let k = 0; k < n; k++) table.even.set(even(K, k, n, detail, vary), k * 8); }
    const dens = new Float32Array(127); for (let i = 0; i < 95; i++) dens[i + 32] = K.dens[i] / K.max; const err = [new Float32Array(cols + 2), new Float32Array(cols + 2)];
    // where the picture lies, in letters: from column c0 to c1, if it lies straight
    let c0 = 0, c1 = cols; if (straight) { const at = u => ((u - E0) / A) / 8 - 0.5, a = at(0), b = at(pic.w); c0 = Math.max(0, Math.ceil(Math.min(a, b) - 1e-6)); c1 = Math.min(cols, Math.ceil(Math.max(a, b) - 1e-6)); }
    const T = { K, n, detail, table, dens, dark, sharp, W, nx, first, out, pic, A, B, C, D, E0, F0, holes, ask: holes || !straight, c0, c1, full: detail < 0.75 ? 1 : Math.max(0, (1 - detail) * 4), spread: Q.dither === 'spread' ? Math.min(1, Q.amount * 1.5) : 0, grain: Q.dither === 'pattern' ? Q.amount / (n - 1) * 1.2 : 0, least: Q.edge > 0 ? 255 * Math.max(0.05, 0.42 - 0.38 * Q.edge) : 1e9 };
    for (let py = first; py < last; py++) {
      const top = py * LINES * 4; P.held[0] = P.held[1] = -1;
      for (let y = 0; y < BAND; y += 24) { (straight && !holes ? rowsStraight : rowsAny)(P, y, Math.min(BAND, y + 24), top); yield; }
      for (let b = Q.blur; b > 0.05; b -= 2) { blur(dark, soft, W, BAND, Math.min(1, b / 2) * 256 | 0); yield; }
      if (Q.sharp > 0) { for (let y = 1; y < BAND - 1; y += 41) sharpen(dark, sharp, W, y, Math.min(BAND - 1, y + 41), Q.sharp * 0.9 / 4); yield; }
      for (let l = 0; l < LINES; l++) { line(T, py, l, err[l & 1], err[1 - (l & 1)]); if ((l & 3) === 3) yield; }
    }
    return out;
  }
  const PAD = 3;
  // the picture under rows y0 to y1 of a band, in darkness: a straight picture is stretched across first, a row at a time, each row once
  function rowsStraight(P, y0, y1, top) {
    const { W, curve, x0, x1, wx, dark, rows, held } = P, lum = P.src.lum, sw = P.src.w, sh = P.src.h, D = P.D, F0 = P.F0, ky = P.ky;
    const wide = (r, slot) => { const o = rows[slot], a = r * sw; for (let x = 0; x < W; x++) { const f = wx[x]; o[x] = lum[a + x0[x]] * (128 - f) + lum[a + x1[x]] * f; } held[slot] = r; };
    for (let y = y0; y < y1; y++) {
      let v = (D * ((top + y - PAD + 0.5) * 4) + F0) * ky - 0.5; v = v < 0 ? 0 : v > sh - 1 ? sh - 1 : v; const r = v | 0, r2 = r + 1 < sh ? r + 1 : r, w = Math.round((v - r) * 128), z = 128 - w;
      let s = held[0] === r ? 0 : held[1] === r ? 1 : -1; if (s < 0) { s = held[0] === r2 ? 1 : 0; wide(r, s); } let q = r2 === r ? s : 1 - s; if (held[q] !== r2) wide(r2, q);
      const a = rows[s], b = rows[q], o = y * W; for (let x = 0; x < W; x++) dark[o + x] = curve[a[x] * z + b[x] * w + 8192 >> 14];
    }
  }
  function rowsAny(P, y0, y1, top) { // turned, or with places where there is nothing
    const { W, A, B, C, D, E0, F0, kx, ky, holes, curve, dark } = P, lum = P.src.lum, sw = P.src.w, sh = P.src.h;
    for (let y = y0; y < y1; y++) { const Y = (top + y - PAD + 0.5) * 4, o = y * W;
      for (let x = 0; x < W; x++) {
        const X = (x - PAD + 0.5) * 4; let u = (A * X + B * Y + E0) * kx - 0.5, v = (C * X + D * Y + F0) * ky - 0.5; u = u < 0 ? 0 : u > sw - 1 ? sw - 1 : u; v = v < 0 ? 0 : v > sh - 1 ? sh - 1 : v;
        if (holes) { dark[o + x] = curve[lum[Math.round(v) * sw + Math.round(u)]]; continue; } const i = u | 0, r = v | 0, f = (u - i) * 128 | 0, w = (v - r) * 128 | 0, j = i + 1 < sw ? 1 : 0, b = r + 1 < sh ? sw : 0, q = r * sw + i;
        dark[o + x] = curve[(lum[q] * (128 - f) + lum[q + j] * f) * (128 - w) + (lum[q + b] * (128 - f) + lum[q + b + j] * f) * w + 8192 >> 14];
      } }
  }
  function blur(d, s, W, H, m) { s.set(d); for (let y = 1; y < H - 1; y++) for (let x = 1, i = y * W + 1; x < W - 1; x++, i++) { const v = (s[i] * 4 + (s[i - 1] + s[i + 1] + s[i - W] + s[i + W]) * 2 + s[i - W - 1] + s[i - W + 1] + s[i + W - 1] + s[i + W + 1]) >> 4; d[i] = s[i] + ((v - s[i]) * m >> 8); } }
  function sharpen(d, o, W, y0, y1, m) { const k = m * 256 | 0; for (let y = y0; y < y1; y++) { let l = d[y * W], c = d[y * W + 1]; for (let i = y * W + 1, e = y * W + W - 1; i < e; i++) { const r = d[i + 1]; o[i] = c + (k * (4 * c - l - r - d[i - W] - d[i + W]) >> 8); l = c; c = r; } } }
  // one line of letters. err: what the line before left over (dithering), next: for the line after
  function line(T, py, l, err, next) {
    const { K, n, detail, dens, dark, W, nx, first, out, pic, A, B, C, D, E0, F0, holes, ask, full, spread, grain, least } = T, ink = T.sharp, by = T.table.by, even8 = T.table.even, row = py * LINES + l, Yc = (row + 0.5) * 16, at0 = (l * 4 + PAD) * W + PAD, grainRow = (row & 63) * 64, top = n - 1, scale = full / 2040;
    next.fill(0); let run = 0; if (!ask) { const v = D * Yc + F0; if (v < 0 || v >= pic.h) return; }
    for (let px = T.c0 / COLS | 0; px < nx; px++) {
      let c = Math.max(T.c0, px * COLS), to = ((py - first) * nx + px) * PAGE + l * COLS + c - px * COLS; const e = Math.min(T.c1, px * COLS + COLS);
      for (; c < e; c++, to++) {
        if (ask) { const Xc = (c + 0.5) * 8, u = A * Xc + B * Yc + E0, v = C * Xc + D * Yc + F0; if (u < 0 || v < 0 || u >= pic.w || v >= pic.h || holes && pic.lum[(v | 0) * pic.w + (u | 0)] === 255) { run = 0; continue; } }
        const i = at0 + c * 2, i1 = i + W, i2 = i1 + W, i3 = i2 + W, a0 = ink[i], a1 = ink[i + 1], a2 = ink[i1], a3 = ink[i1 + 1], a4 = ink[i2], a5 = ink[i2 + 1], a6 = ink[i3], a7 = ink[i3 + 1], sum = a0 + a1 + a2 + a3 + a4 + a5 + a6 + a7;
        let lo = a0, hi = a0; if (a1 < lo) lo = a1; else if (a1 > hi) hi = a1; if (a2 < lo) lo = a2; else if (a2 > hi) hi = a2; if (a3 < lo) lo = a3; else if (a3 > hi) hi = a3; if (a4 < lo) lo = a4; else if (a4 > hi) hi = a4; if (a5 < lo) lo = a5; else if (a5 > hi) hi = a5; if (a6 < lo) lo = a6; else if (a6 > hi) hi = a6; if (a7 < lo) lo = a7; else if (a7 > hi) hi = a7;
        const t = sum * scale, far = hi - lo;
        if (far > least * 0.4) { const q = edge(dark, i, W, least, K); if (q !== 32 && (full < 0.3 || dens[q] > t * 0.8 - 0.05 && t < 0.55)) { out[to] = q; run = 0; continue; } }
        if (t < 0.012) { run = 0; continue; }
        let want = t; if (spread) want += (err[c + 1] + run) * spread; else if (grain) want += NOISE[grainRow + (c & 63)] * grain;
        let k = want * top + 0.5 | 0; k = k < 0 ? 0 : k > top ? top : k; let q;
        let code = 3280; if (detail > 0 && far > 14) { // the spots against their mean: lighter, as dark, darker
          const m = sum / 8, u = m + 14, d = m - 14; code = (a0 > u ? 2 : a0 < d ? 0 : 1) + (a1 > u ? 6 : a1 < d ? 0 : 3) + (a2 > u ? 18 : a2 < d ? 0 : 9) + (a3 > u ? 54 : a3 < d ? 0 : 27) + (a4 > u ? 162 : a4 < d ? 0 : 81) + (a5 > u ? 486 : a5 < d ? 0 : 243) + (a6 > u ? 1458 : a6 < d ? 0 : 729) + (a7 > u ? 4374 : a7 < d ? 0 : 2187); }
        if (code === 3280) q = even8[k * 8 + ((Math.imul(row * 7919 + c, 0x9E3779B1) >>> 13 ^ Math.imul(c + row * 31, 0x85EBCA6B) >>> 9) & 7)]; else { const slot = (k * 2 + (far > 110 ? 1 : 0)) * SHAPES + code; q = by[slot]; if (!q) q = by[slot] = pick(K, k, n, far > 110, code, detail); }
        out[to] = q; if (spread) { let e = want - dens[q]; e = e < -0.25 ? -0.25 : e > 0.25 ? 0.25 : e; run = e * 0.4375; next[c] += e * 0.1875; next[c + 1] += e * 0.3125; next[c + 2] += e * 0.0625; }
      }
    }
  }
  // an outline through this place? The spots where the darkness changes fastest say how it lies: -> the letter of such a stroke, or a space
  function edge(d, i, W, least, K) {
    let n = 0, sx = 0, sy = 0, xx = 0, xy = 0, yy = 0;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 2; x++) {
      const o = i + y * W + x, gx = d[o + 1] - d[o - 1], gy = d[o + W] - d[o - W]; if (Math.abs(gx) + Math.abs(gy) < least) continue; const g = gx * gx + gy * gy; if (g < least * least) continue;
      // only its crest, and where between the spots that lies
      const ax = Math.abs(gx), ay = Math.abs(gy), s = ax > 2.4 * ay ? 1 : ay > 2.4 * ax ? W : (gx > 0) === (gy > 0) ? W + 1 : W - 1;
      const a = o - s, b = o + s, gax = d[a + 1] - d[a - 1], gay = d[a + W] - d[a - W], gbx = d[b + 1] - d[b - 1], gby = d[b + W] - d[b - W], ga = Math.sqrt(gax * gax + gay * gay), gb = Math.sqrt(gbx * gbx + gby * gby), gc = Math.sqrt(g); if (gc < ga || gc <= gb) continue;
      const f = (ga - gb) / (2 * (ga - 2 * gc + gb) || 1), dx = s === 1 ? f : s === W ? 0 : s === W + 1 ? f : -f, dy = s === 1 ? 0 : f; n++; sx += (x + 0.5 + dx) * 4; sy += (y + 0.5 + dy) * 4; xx += gx * gx; xy += gx * gy; yy += gy * gy;
    }
    if (n < 2) return 32; const nrm = 0.5 * Math.atan2(2 * xy, xx - yy); let a = nrm + Math.PI / 2; a = (a % Math.PI + Math.PI) % Math.PI; const q = Math.round(a * 16 / Math.PI) & 15, b = q * Math.PI / 16, off = (sx / n - 4) * -Math.sin(b) + (sy / n - 8) * Math.cos(b);
    return Math.abs(off) > 12 ? 32 : strokeLetter(K, q, Math.round(off) + 12);
  }
  function make(pic, J, Q, K) { const it = steps(pic, J, Q, K); let r; do r = it.next(); while (!r.done); return r.value; }
  return { halves, kit, steps, make };
}

const BabelLetters = (() => {
  const COLS = 80, LINES = 40, PAGE = COLS * LINES, PAPER = [255, 252, 244], INKC = [35, 27, 19], DOT = 8;   // DOT: a letter is 8 dots wide, 16 high
  const isIn = e => e.isConnected && e.clientWidth > 0;

  // ---------- the letters as they are printed here ----------
  const INKS = { Thin: 0, Bold: 0.06, Heavy: 0.11 }, NAMES = Object.keys(INKS), STD = 'Heavy';   // how much wider a stroke gets, in em. Letters are always chosen as STD prints them, so the text does not depend on the setting
  const prints = new Map(); let ink = 'Heavy', family = '', inkVer = 0; const watchers = new Set();
  function face() { return getComputedStyle(document.getElementById('pageText')).fontFamily || 'monospace'; }
  function pen(g, size, name) { // set g up so that a letter drawn at (0, 0) stands in a place `size` wide and twice as high
    g.font = '64px ' + family; const fs = Math.min(64, 64 * 32 / (g.measureText('n').width || 32)); g.font = fs * size / 32 + 'px ' + family; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = INKS[name] * fs * size / 32; g.fillStyle = g.strokeStyle = '#000';
  }
  function letterAt(g, i, x, size, name) { const s = String.fromCharCode(32 + i); g.save(); g.beginPath(); g.rect(x, 0, size, size * 2); g.clip(); g.fillText(s, x + size / 2, size * 1.5); if (INKS[name]) g.strokeText(s, x + size / 2, size * 1.5); g.restore(); }
  // -> { big: 64 x 128 a letter, small: 32 x 64, raw: 8 x 16 (0..1), dens }: how much of each dot is ink. Twelve letters at a time: whoever has no time takes the pieces one by one (printSoon)
  function* printing(name) {
    const S = 64, N = 12, c = document.createElement('canvas'), big = new Uint8Array(95 * S * S * 2), small = new Uint8Array(95 * 32 * 64), raw = new Float32Array(95 * 128), dens = new Float32Array(95); c.width = S * N; c.height = S * 2; const g = c.getContext('2d', { willReadFrequently: true });
    for (let from = 0; from < 95; from += N) {
      const to = Math.min(95, from + N); g.clearRect(0, 0, c.width, c.height); pen(g, S, name); for (let i = Math.max(1, from); i < to; i++) letterAt(g, i, (i - from) * S, S, name); const d = g.getImageData(0, 0, c.width, c.height).data;
      for (let i = Math.max(1, from); i < to; i++) {
        for (let y = 0; y < 128; y++) { let a = (y * c.width + (i - from) * S) * 4 + 3, o = (i * 128 + y) * S; for (let x = 0; x < S; x++, a += 4) big[o + x] = d[a]; }
        for (let y = 0; y < 64; y++) for (let x = 0; x < 32; x++) { const o = (i * 128 + y * 2) * S + x * 2, v = big[o] + big[o + 1] + big[o + S] + big[o + S + 1]; small[(i * 64 + y) * 32 + x] = v + 2 >> 2; raw[i * 128 + (y >> 2) * 8 + (x >> 2)] += v / 4 / 255 / 16; } let s = 0; for (let k = 0; k < 128; k++) s += raw[i * 128 + k]; dens[i] = s / 128;
      }
      yield;
    }
    return { name, big, small, raw, dens };
  }
  function strip(size, colour, name) { printOf(STD); const c = document.createElement('canvas'); c.width = size * 95; c.height = size * 2; const g = keptPen(c), draw = () => { pen(g, size, name); g.fillStyle = g.strokeStyle = colour; for (let i = 1; i < 95; i++) letterAt(g, i, i * size, size, name); }; draw(); penBack(c, draw); return c; }   // the letters side by side, as they are printed here
  function printOf(name) { const f = face(); if (f !== family) { family = f; prints.clear(); } return prints.get(name); }
  function print(name) { let p = printOf(name); if (p) return p; const it = printing(name); let r; do r = it.next(); while (!r.done); prints.set(name, r.value); return r.value; }
  async function printSoon(name, pause) { for (;;) { const p = printOf(name); if (p) return p; const f = family, it = printing(name); let r; while (!(r = it.next()).done) await pause(); if (f !== face()) continue; if (!prints.has(name)) prints.set(name, r.value); } }
  if (window.FONTS_READY) FONTS_READY.then(() => { if (!prints.size) return; prints.clear(); kits.clear(); tiles = { key: '', t: [] }; GL.ink = ''; for (const f of watchers) f(); });   // printed before the book's typeface was there
  function setInk(name) { if (!INKS.hasOwnProperty(name) || name === ink) return; ink = name; inkVer++; LS.set('ink', name); for (const f of watchers) f(); }
  { const was = LS.get('ink', ink); if (INKS.hasOwnProperty(was)) ink = was; }

  // ---------- drawing without the graphics chip: every letter adds its print, area for area, to a sheet of ink; the sheet becomes the picture ----------
  // o: { data, base (0 or 32), first (page), count (pages), nx, ny, lead (empty places before the first page), cw (device pixels a letter), ox, oy }
  const sheetLUT = (() => { const a = new Uint32Array(256); for (let i = 0; i < 256; i++) { const c = k => Math.round(PAPER[k] + (INKC[k] - PAPER[k]) * i / 255); a[i] = 255 << 24 | c(2) << 16 | c(1) << 8 | c(0); } return a; })();
  let wet = new Uint8ClampedArray(0), tiles = { key: '', t: [] };
  function tile(T, i, u, v) { // letter i with its left edge u / P and its top v / P of a pixel into the first one
    const { p, cw, P, w, h } = T, d = new Uint8Array(w * h);
    if (cw > 20) { const c = T.c || (T.c = document.createElement('canvas')); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.translate(u / P, v / P); pen(g, cw, p.name); letterAt(g, i, 0, cw, p.name); const q = g.getImageData(0, 0, w, h).data; for (let k = 0; k < d.length; k++) d[k] = q[k * 4 + 3]; return d; }
    const s = p.small, at = i * 2048, kx = 32 / cw, mid = new Float32Array(w * 64), spans = (n, a, m) => { const r = []; for (let x = 0; x < n; x++) { const from = Math.max(0, (x - a) * kx), to = Math.min(m, (x + 1 - a) * kx); if (to <= from) { r.push(null); continue; } const f = Math.floor(from), l = Math.min(m - 1, Math.ceil(to) - 1), z = []; for (let k = f; k <= l; k++) z.push(Math.min(to, k + 1) - Math.max(from, k)); r.push([f, z]); } return r; };
    const X = T.sx[u] || (T.sx[u] = spans(w, u / P, 32)), Y = T.sy[v] || (T.sy[v] = spans(h, v / P, 64));
    for (let x = 0; x < w; x++) { const q = X[x]; if (!q) continue; const [f, z] = q; for (let y = 0; y < 64; y++) { let n = 0; for (let k = 0, o = at + y * 32 + f; k < z.length; k++) n += s[o + k] * z[k]; mid[y * w + x] = n; } }
    const area = kx * kx; for (let y = 0; y < h; y++) { const q = Y[y]; if (!q) continue; const [f, z] = q; for (let x = 0; x < w; x++) { let n = 0; for (let k = 0; k < z.length; k++) n += mid[(f + k) * w + x] * z[k]; d[y * w + x] = Math.min(255, n / area + 0.5); } }
    return d;
  }
  function paper(o, W, H) { const x0 = Math.max(0, Math.round(o.ox)), y0 = Math.max(0, Math.round(o.oy)); return [x0, y0, Math.min(W, Math.round(o.ox + o.nx * COLS * o.cw)), Math.min(H, Math.round(o.oy + o.ny * LINES * 2 * o.cw))]; }
  function byHand(o, W, H, img) { // -> ImageData of W x H, clear where no page is
    const cw = o.cw, ch = cw * 2, P = cw < 1.5 ? 8 : cw < 14 ? 4 : 1, p = print(o.ink || ink), w = Math.floor(cw + (P - 1) / P - 1e-6) + 1 + (P === 1 ? 1 : 0), h = Math.floor(ch + (P - 1) / P - 1e-6) + 1 + (P === 1 ? 1 : 0), key = p.name + '|' + family + '|' + cw;
    if (tiles.key !== key) tiles = { key, p, cw, P, w, h, t: [], sx: [], sy: [] }; const T = tiles, S = W + 2 * w, need = S * (H + 2 * h); if (wet.length < need) wet = new Uint8ClampedArray(need); else wet.fill(0, 0, need);
    const c0 = Math.max(0, Math.floor(-o.ox / cw)), c1 = Math.min(o.nx * COLS - 1, Math.ceil((W - o.ox) / cw) - 1), r0 = Math.max(0, Math.floor(-o.oy / ch)), r1 = Math.min(o.ny * LINES - 1, Math.ceil((H - o.oy) / ch) - 1), n = c1 - c0 + 1;
    if (n > 0 && r1 >= r0) {
      const xi = new Int32Array(n), xp = new Int32Array(n); for (let k = 0; k < n; k++) { const q = Math.round((o.ox + (c0 + k) * cw) * P), i = Math.floor(q / P); xi[k] = i + w; xp[k] = q - i * P; }
      const { data, base, first, count, lead } = o, nx = o.nx, t = T.t;
      for (let r = r0; r <= r1; r++) {
        const q = Math.round((o.oy + r * ch) * P), yi = Math.floor(q / P), yp = (q - yi * P) * P, py = r / LINES | 0, line = (r - py * LINES) * COLS, at = (yi + h) * S;
        for (let px = c0 / COLS | 0; px <= (c1 / COLS | 0); px++) {
          const page = py * nx + px - lead; if (page < 0 || page >= count) continue; const from = (first + page) * PAGE + line, a = Math.max(c0, px * COLS), b = Math.min(c1, px * COLS + COLS - 1);
          for (let c = a; c <= b; c++) {
            const i = data[from + c - px * COLS] - base; if (i <= 0) continue; const k = c - c0, slot = (yp + xp[k]) * 95 + i, d = t[slot] || (t[slot] = tile(T, i, xp[k], yp / P));
            for (let y = 0, s = at + xi[k], e = 0; y < h; y++, s += S - w) for (let x = 0; x < w; x++) wet[s++] += d[e++];
          }
        }
      }
    }
    const out = img && img.width === W && img.height === H ? img : new ImageData(W, H), px = new Uint32Array(out.data.buffer), [x0, y0, x1, y1] = paper(o, W, H); if (x0 > 0 || y0 > 0 || x1 < W || y1 < H) px.fill(0);
    for (let y = y0; y < y1; y++) for (let i = y * W + x0, e = y * W + x1, s = (y + h) * S + w + x0; i < e; i++, s++) px[i] = sheetLUT[wet[s]];
    return out;
  }

  // ---------- drawing by the graphics chip: one rectangle. The letters' numbers are one texture (a page a row), their prints another, with every size below ----------
  const GL = { cv: null, gl: null, state: 'none', prog: null, u: {}, text: null, print: null, held: null, rows: 0, ink: -1, wait: null };   // state: none, making, ready, off (not to be had, or drawn wrongly), lost
  const VS = '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}';
  const FS = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DArray;
uniform sampler2D T;uniform sampler2DArray A;uniform vec4 O;uniform vec4 R;uniform ivec4 G;uniform int B;uniform float H,L;uniform int N;uniform vec3 paper,ink;out vec4 o;
void main(){
 vec2 at=vec2(gl_FragCoord.x,H-gl_FragCoord.y);
 if(at.x<R.x||at.y<R.y||at.x>R.z||at.y>R.w){o=vec4(0.);return;}
 float sum=0.;
 for(int j=0;j<N;j++)for(int i=0;i<N;i++){
  vec2 q=(at-.5+(vec2(float(i),float(j))+.5)/float(N)-O.xy)*O.zw,f=floor(q);ivec2 c=ivec2(f);
  if(c.x<0||c.y<0||c.x>=G.x*80||c.y>=G.y*40)continue;
  int page=(c.y/40)*G.x+c.x/80-G.z;if(page<0||page>=G.w)continue;
  int n=int(texelFetch(T,ivec2((c.y%40)*80+c.x%80,page),0).r*255.+.5)-B;if(n<1)continue;
  sum+=textureLod(A,vec3(q-f,float(n)),L).r;
 }
 o=vec4(mix(paper,ink,sum/float(N*N)),1.);
}`;
  function glStart() { // the shader is made while the screen is already being drawn by hand
    if (GL.state !== 'none') return; if (mode === 'hand' || typeof WebGL2RenderingContext === 'undefined') { GL.state = 'off'; return; }
    const cv = GL.cv || (GL.cv = document.createElement('canvas')); cv.className = 'lpv';
    let gl = null; try { gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' }); } catch (e) { }
    if (!gl) { GL.state = 'off'; return; } GL.gl = gl;
    if (!GL.heard) { GL.heard = true;
      cv.addEventListener('webglcontextlost', e => { e.preventDefault(); GL.state = 'lost'; for (const f of watchers) f(); });
      cv.addEventListener('webglcontextrestored', () => { GL.state = 'none'; for (const f of watchers) f(); }); }
    if (mode !== 'chip') { const x = gl.getExtension('WEBGL_debug_renderer_info'), who = x ? String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL)) : ''; if (/swiftshader|llvmpipe|software|basic render/i.test(who)) { GL.state = 'off'; return; } }   // a chip that is only acted: by hand it is quicker
    if (gl.getParameter(gl.MAX_TEXTURE_SIZE) < 4096) { GL.state = 'off'; return; }
    const sh = (k, s) => { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); return x; }, p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p);
    GL.prog = p; GL.state = 'making'; const par = gl.getExtension('KHR_parallel_shader_compile'), t0 = performance.now();
    const look = () => {
      if (GL.gl !== gl || GL.state !== 'making') return; if (gl.isContextLost()) { GL.state = 'lost'; return; } if (par && !gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR) && performance.now() - t0 < 8000) { setTimeout(look, 30); return; }
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { GL.state = 'off'; return; }
      gl.useProgram(p); gl.disable(gl.DITHER); GL.u = {}; for (const n of ['T', 'A', 'O', 'R', 'G', 'B', 'H', 'L', 'N', 'paper', 'ink']) GL.u[n] = gl.getUniformLocation(p, n); gl.uniform1i(GL.u.T, 0); gl.uniform1i(GL.u.A, 1); gl.uniform3fv(GL.u.paper, PAPER.map(v => v / 255)); gl.uniform3fv(GL.u.ink, INKC.map(v => v / 255));
      gl.bindVertexArray(gl.createVertexArray()); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); GL.text = gl.createTexture(); GL.print = gl.createTexture(); GL.rows = 0; GL.held = null; GL.ink = '';
      GL.state = 'ready'; if (!glTrue()) GL.state = 'off'; for (const f of watchers) f();
    };
    setTimeout(look, 0);
  }
  const mips = new Map();
  function glDraw(o, W, H, keep) { // keep: this picture is only a check, not the one on the screen
    const gl = GL.gl, cv = GL.cv, u = GL.u; if (gl.isContextLost()) return false; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const p = print(o.ink || ink), name = p.name + family;
    if (GL.ink !== name) {   // the prints and all their halves
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, GL.print); gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.R8, 64, 128, 95, 0, gl.RED, gl.UNSIGNED_BYTE, p.big); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); GL.ink = name;
    }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, GL.text);
    if (GL.rows < o.count) { GL.rows = Math.min(4096, Math.ceil(o.count * 1.2)); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, PAGE, GL.rows, 0, gl.RED, gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); GL.held = null; }
    const h = GL.held; if (!h || h.data !== o.data || h.first !== o.first || h.count !== o.count || h.ver !== o.ver) { gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PAGE, o.count, gl.RED, gl.UNSIGNED_BYTE, o.data.subarray(o.first * PAGE, (o.first + o.count) * PAGE)); GL.held = { data: o.data, first: o.first, count: o.count, ver: o.ver }; }
    const n = o.cw > 12 ? 1 : o.cw > 2 ? 2 : o.cw > 1 ? 3 : 4, r = paper(o, W, H); gl.viewport(0, 0, W, H); gl.uniform4f(u.O, o.ox, o.oy, 1 / o.cw, 0.5 / o.cw); gl.uniform4f(u.R, ...r); gl.uniform4i(u.G, o.nx, o.ny, o.lead, o.count); gl.uniform1i(u.B, o.base); gl.uniform1f(u.H, H); gl.uniform1i(u.N, n); gl.uniform1f(u.L, Math.max(0, Math.log2(64 / o.cw / n) - (n > 1 ? 0.35 : 0.5)));
    gl.drawArrays(gl.TRIANGLES, 0, 3); return !gl.isContextLost();
  }
  function glTrue() { // one small picture by both hands: a driver that draws it wrongly is not used
    try {
      const gl = GL.gl, data = new Uint8Array(PAGE); for (let i = 0; i < PAGE; i++) data[i] = (i * 7 + (i / 80 | 0) * 3) % 95; let ok = true;
      for (const cw of [0.8, 5]) { const o = { data, base: 0, first: 0, count: 1, nx: 1, ny: 1, lead: 0, cw, ox: 0, oy: 0, ver: -1 - cw }, W = 64, H = 64; if (!glDraw(o, W, H)) return false; const a = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a); const b = byHand(o, W, H).data;
        for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { let s = 0, t = 0; for (let v = 0; v < 16; v++) for (let q = 0; q < 16; q++) { s += a[((63 - y * 16 - v) * W + x * 16 + q) * 4]; t += b[((y * 16 + v) * W + x * 16 + q) * 4]; } if (Math.abs(s - t) / 256 > 10) ok = false; } }
      return ok && !gl.getError();
    } catch (e) { return false; }
  }

  // ---------- a layer: the pages in a box of the page, on whichever canvas serves ----------
  let mode = '';   // '' as it comes, 'hand' or 'chip': tests and the dev panel ask for one
  const stats = { draw: 0, by: '', make: 0, n: 0 };
  function layer(box) {
    const cv = document.createElement('canvas'); cv.className = 'lpv'; box.prepend(cv); const g = cv.getContext('2d'); let img = null, shown = null;
    return { cv,
      draw(o, W, H) {
        const t0 = performance.now(); glStart(); if (mode === 'chip' && GL.state === 'off' && GL.gl && !GL.off) GL.off = true;
        const chip = GL.state === 'ready' && mode !== 'hand' && o.cw >= 0.5 && o.count <= 4096; let done = false;
        if (chip) { if (GL.cv.parentNode !== box) box.prepend(GL.cv); done = glDraw(o, W, H); }
        if (!done) { if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } g.putImageData(img = byHand(o, W, H, img), 0, 0); } else img = null;
        const now = done ? 'chip' : 'hand'; if (shown !== now) { shown = now; cv.style.display = done ? 'none' : ''; } if (GL.cv && GL.cv.parentNode === box) GL.cv.style.display = done ? '' : 'none';
        stats.draw = performance.now() - t0; stats.by = now; stats.n++; stats.cw = o.cw;
      },
      show(on) { if (!on) { shown = null; cv.style.display = 'none'; if (GL.cv && GL.cv.parentNode === box) GL.cv.style.display = 'none'; } }, copy };
  }
  // the same picture on a canvas of its own (saved pictures, tests)
  function copy(o, W, H) { const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').putImageData(byHand(o, W, H), 0, 0); return c; }

  // ---------- a view: the pages in a box, fitted, zoomed and moved about; one finger or the left button is the caller's if it wants it ----------
  // src(): { nx, ny, data, base, first, count, lead, ver }, or null. opt: down, move, up, cancel, hover (places in dots of the pages), over (g, V) to draw on top, pinch (f, x, y, dx, dy) -> true if taken, margin(): the share of the box left free around the pages
  function view(box, src, opt) {
    opt = opt || {}; const L = layer(box), over = document.createElement('canvas'); over.className = 'lpv lpo'; L.cv.after(over); penBack(over, () => V.all()); const og = over.getContext('2d'), V = { cv: over, k: 0.5, x: 0, y: 0, fit: true, lines: opt.lines !== false, get letters() { return V.k * DOT * (window.devicePixelRatio || 1); } };
    let raf = 0; const none = { nx: 1, ny: 1, data: null }, now = () => src() || none, dprOf = () => window.devicePixelRatio || 1, size = () => { const s = now(); return { W: s.nx * COLS * DOT, H: s.ny * LINES * 2 * DOT }; };
    function fitted() { // the whole of the pages, a letter a whole or half number of the screen's dots high where that is possible: then they are all printed alike
      const w = over.clientWidth, h = over.clientHeight, d = dprOf(), { W, H } = size(), m = opt.margin ? opt.margin() : 0; let k = Math.min((w - 6) * (1 - m) / W, (h - 6) * (1 - m) / H); const high = 2 * DOT * k * d; const step = high >= 12 ? 1 : 2; if (high >= 3) k = Math.floor((high + 0.02) * step) / step / (2 * DOT * d); return k;
    }
    const place = () => { const { W, H } = size(), d = dprOf(), k = fitted(); V.k = k; V.x = Math.round((over.clientWidth - W * k) / 2 * d) / d; V.y = Math.round((over.clientHeight - H * k) / 2 * d) / d; };
    V.queue = V.all = () => { if (!raf) raf = requestAnimationFrame(V.now); };
    V.now = () => {
      if (raf) cancelAnimationFrame(raf); raf = 0; if (!isIn(over) || !over.clientHeight) return; const d = dprOf(), W = Math.round(over.clientWidth * d), H = Math.round(over.clientHeight * d); if (over.width !== W || over.height !== H) { over.width = W; over.height = H; }
      if (V.fit) place(); const s = now(); L.show(!!s.data); if (s.data) L.draw(V.what(), W, H); V.over(); if (opt.drawn) opt.drawn(V);
    };
    V.what = () => { const s = now(), d = dprOf(); return { data: s.data, base: s.base || 0, first: s.first || 0, count: s.count === undefined ? s.nx * s.ny : s.count, lead: s.lead || 0, nx: s.nx, ny: s.ny, ver: s.ver || 0, cw: V.k * DOT * d, ox: V.x * d, oy: V.y * d }; };
    V.copy = o => { if (V.fit) place(); const d = dprOf(); return L.copy(Object.assign(V.what(), o), Math.round(over.clientWidth * d), Math.round(over.clientHeight * d)); };
    V.over = () => {
      const d = dprOf(), s = now(), { W, H } = size(); og.setTransform(d, 0, 0, d, 0, 0); og.clearRect(0, 0, over.clientWidth, over.clientHeight); if (opt.under) opt.under(og, V);
      if (V.lines && (s.nx > 1 || s.ny > 1)) { og.strokeStyle = 'rgba(143,51,39,.4)'; og.lineWidth = 1 / d; og.beginPath(); for (let i = 1; i < s.nx; i++) { const x = (Math.round((V.x + i * 640 * V.k) * d) + 0.5) / d; og.moveTo(x, V.y); og.lineTo(x, V.y + H * V.k); } for (let j = 1; j < s.ny; j++) { const y = (Math.round((V.y + j * 640 * V.k) * d) + 0.5) / d; og.moveTo(V.x, y); og.lineTo(V.x + W * V.k, y); } og.stroke(); }
      og.strokeStyle = 'rgba(110,82,48,.55)'; og.lineWidth = 1; og.strokeRect(V.x - 0.5, V.y - 0.5, W * V.k + 1, H * V.k + 1); if (opt.over) opt.over(og, V);
    };
    V.clamp = () => { const w = over.clientWidth, h = over.clientHeight, { W, H } = size(), pw = W * V.k, ph = H * V.k; V.x = Math.max(Math.min(60, w - pw - 3), Math.min(Math.max(w - 60 - pw, 3), V.x)); V.y = Math.max(Math.min(60, h - ph - 3), Math.min(Math.max(h - 60 - ph, 3), V.y)); };
    V.zoom = (f, px, py) => { const k0 = V.k, fit = fitted(), k = Math.max(fit, Math.min(4, k0 * f)); V.fit = false; V.x = px - (px - V.x) * k / k0; V.y = py - (py - V.y) * k / k0; V.k = k; if (k <= fit * 1.001) V.fit = true; else V.clamp(); V.all(); };
    V.pan = (dx, dy) => { V.fit = false; V.x += dx; V.y += dy; V.clamp(); V.all(); };
    V.refit = () => { V.fit = true; V.all(); };
    V.at = e => { const r = over.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    V.dots = p => ({ x: (p.x - V.x) / V.k, y: (p.y - V.y) / V.k });
    const pts = new Map(); let held = null, pinch = null, pan = null, blocked = false;
    const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }, own = () => opt.down && (!opt.mine || opt.mine());
    let tap = null;
    over.addEventListener('pointerdown', e => {
      e.preventDefault(); try { over.setPointerCapture(e.pointerId); } catch (err) { } const p = V.at(e); pts.set(e.pointerId, p); tap = pts.size === 1 && (e.pointerType !== 'mouse' || e.button === 0) ? p : null;
      if (pts.size === 2) { if (held != null && opt.cancel) opt.cancel(); held = null; pan = null; pinch = two(); blocked = true; return; }
      if (pts.size > 2 || blocked) return; if (e.pointerType === 'mouse' && e.button !== 0 || !own()) { pan = { id: e.pointerId, p }; return; }
      held = e.pointerId; opt.down(V.dots(p), p);
    });
    over.addEventListener('pointermove', e => {
      const p = V.at(e); if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, p); if (tap && Math.hypot(p.x - tap.x, p.y - tap.y) > 9) tap = null;
      if (pinch && pts.size === 2) { const n = two(), f = n.d / (pinch.d || n.d); if (!(opt.pinch && opt.pinch(f, n.x, n.y, n.x - pinch.x, n.y - pinch.y))) { V.zoom(f, n.x, n.y); if (!V.fit) V.pan(n.x - pinch.x, n.y - pinch.y); } pinch = n; }
      else if (pan && pan.id === e.pointerId) { if (!V.fit && !tap) V.pan(p.x - pan.p.x, p.y - pan.p.y); if (!tap) pan.p = p; }   // all of it in sight: there is nothing to move
      else if (held === e.pointerId && opt.move && !tap) opt.move(V.dots(p), p);
    });
    const up = e => { if (!pts.delete(e.pointerId)) return; const t = tap; tap = null; if (held === e.pointerId) { held = null; if (opt.up) opt.up(); } if (pan && pan.id === e.pointerId) pan = null; if (pts.size < 2) { if (pinch && opt.pinched) opt.pinched(); pinch = null; } if (!pts.size) { blocked = false; if (t && e.type === 'pointerup' && opt.tap) opt.tap(t, V.dots(t)); } };
    over.addEventListener('pointerup', up); over.addEventListener('pointercancel', up); over.addEventListener('contextmenu', e => e.preventDefault());
    over.addEventListener('wheel', e => { e.preventDefault(); const p = V.at(e), f = Math.exp(-e.deltaY * 0.0016); if (opt.pinch && opt.pinch(f, p.x, p.y, 0, 0)) { if (opt.pinched) opt.pinched(true); return; } V.zoom(f, p.x, p.y); }, { passive: false });
    new ResizeObserver(() => { if (over.clientWidth) V.now(); }).observe(box); watchers.add(() => { if (isIn(over)) V.all(); });
    return V;
  }

  // ---------- making: in a worker; where none starts or one dies, here, in short pieces ----------
  const core = letterCore(paintCore()), rest = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
  const kits = new Map(), hands = [], asked = new Map(); let jid = 0, alone = false, patience = 20000;
  function kitOf(set, all) { const key = set.join() + family; let k = kits.get(key); if (!k) { const p = print(STD), t = print('Thin'); k = { key: key, msg: { raw: p.raw, thin: t.raw, set, all }, K: null }; if (kits.size > 12) kits.clear(); kits.set(key, k); } return k; }
  function hand(n) {
    let w = hands[n]; if (w) return w; const code = paintCore.toString() + '\n' + letterCore.toString() + '\nconst C=letterCore(paintCore()),P=new Map(),K=new Map();onmessage=e=>{const d=e.data;if(d.pic){P.set(d.key,d.pic);return;}if(d.drop){for(const k of d.drop)P.delete(k);return;}if(d.kit){K.set(d.key,C.kit(d.kit.raw,d.kit.thin,d.kit.set,d.kit.all));return;}const t=performance.now(),out=C.make(P.get(d.p),d.J,d.Q,K.get(d.k));postMessage({id:d.id,chars:out,ms:performance.now()-t},[out.buffer]);};';
    w = hands[n] = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))); w.has = new Set(); w.onmessage = e => { const f = asked.get(e.data.id); if (f) f.done(e.data); }; w.onerror = e => { if (e.preventDefault) e.preventDefault(); for (const f of [...asked.values()]) if (f.w === w) f.done(null); }; return w;
  }
  let epoch = 0; const dropHands = () => { epoch++; for (const w of hands) if (w) w.terminate(); hands.length = 0; for (const f of [...asked.values()]) f.done(null); };
  const lanes = () => Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
  // pic: { key, w, h, lum, holes }. n: which hand (0: what is looked at, 1: what comes later). -> { chars, ms }, or null if stop() says so. A large picture is made in four strips, by as many hands as there are
  async function make(n, pic, J, Q, kit, stop) {
    const lean = { black: Q.black, white: Q.white, gamma: Q.gamma, contrast: Q.contrast, bright: Q.bright, invert: !!Q.invert, blur: Q.blur, sharp: Q.sharp, edge: Q.edge, detail: Q.detail, dither: Q.dither, amount: Q.amount, shades: Q.shades, vary: Q.vary === undefined ? 0.45 : Q.vary };
    const parts = J.nx * J.ny >= 36 && J.ny >= 4 ? 4 : 1, t0 = performance.now(), cuts = Array.from({ length: parts + 1 }, (_, i) => Math.round(J.ny * i / parts)), jobs = cuts.slice(0, parts).map((from, i) => Object.assign({}, J, { from, to: cuts[i + 1] })); let got;
    if (alone || window.__noGifWorker) { got = []; for (const j of jobs) got.push(await part(n, pic, j, lean, kit, stop)); } else got = await Promise.all(jobs.map((j, i) => part((n + i) % lanes(), pic, j, lean, kit, stop)));
    if (got.some(g => !g)) return null; if (parts === 1) { stats.make = performance.now() - t0; return { chars: got[0], ms: stats.make }; }
    const chars = new Uint8Array(J.nx * J.ny * PAGE); got.forEach((g, i) => chars.set(g, cuts[i] * J.nx * PAGE)); stats.make = performance.now() - t0; return { chars, ms: stats.make };
  }
  async function part(n, pic, J, Q, kit, stop) {
    const born = epoch; if (!alone && !window.__noGifWorker) {
      let r = null; try {
        const w = hand(n), kk = 'kit' + kit.key; if (!w.has.has(kk)) { w.postMessage({ kit: kit.msg, key: kit.key }); w.has.add(kk); } if (!w.has.has(pic.key)) { w.postMessage({ key: pic.key, pic: { w: pic.w, h: pic.h, lum: pic.lum, holes: pic.holes } }); w.has.add(pic.key); }
        r = await new Promise(res => { const id = ++jid, t = setTimeout(() => done(null), patience), done = v => { clearTimeout(t); asked.delete(id); res(v); }; asked.set(id, { w, done }); w.postMessage({ id, p: pic.key, J, Q, k: kit.key }); });
      } catch (e) { r = null; }
      if (r) return r.chars; if (born !== epoch) return stop && stop() ? null : part(n, pic, J, Q, kit, stop);
      alone = true; dropHands(); try { recEvent('error', 'Letter pictures: no worker, working in the page'); } catch (e) { }
    }
    kit.K = kit.K || core.kit(kit.msg.raw, kit.msg.thin, kit.msg.set, kit.msg.all); const it = core.steps(pic, J, Q, kit.K); let t = performance.now(); for (;;) { const s = it.next(); if (s.done) return s.value; if (performance.now() - t > 10) { await rest(); if (stop && stop()) return null; t = performance.now(); } }
  }
  // the prints, both hands and the shader made ready while the screen opens, so that the first picture is as quick as the others
  let warmed = null; function warm() { return warmed || (warmed = (async () => { const all = Array.from({ length: 95 }, (_, i) => 32 + i), kit = kitOf(all, true), lum = Uint8Array.from({ length: 4096 }, (_, i) => (i % 64) * 3 + (i >> 6)), pic = { key: 'warm', w: 64, h: 64, lum, holes: false }; print(ink); glStart(); for (let n = 0; n < lanes(); n++) await make(n, pic, { nx: 2, ny: 2, at: [0.05, 0, 0, 0.05, 0, 0] }, { black: 0, white: 1, gamma: 1, contrast: 1, bright: 0, blur: 0, sharp: 0.6, edge: 0.35, detail: 0.3, dither: 'spread', amount: 0.6, shades: 24 }, kit); forget(['warm']); })()); }
  function forget(keys) { for (const w of hands) if (w) { w.postMessage({ drop: keys }); for (const k of keys) w.has.delete(k); } }
  let pid = 0;
  // the light of a canvas, a byte a dot
  function light(c) {
    const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data, lum = new Uint8Array(c.width * c.height); let holes = false;
    for (let i = 0, k = 0; i < lum.length; i++, k += 4) if (d[k + 3] < 128) { lum[i] = 255; holes = true; } else lum[i] = Math.min(254, (d[k] * 77 + d[k + 1] * 150 + d[k + 2] * 29) * 254 / 65280 + 0.5);
    return { key: 'p' + ++pid, w: c.width, h: c.height, lum, holes };
  }
  // where the picture lies in the pages. o: { nx, ny, shape (a letter's height for a width of 1), fill, zoom, x, y (shares of the pages), quarter, turn (degrees), mirror } -> { at: spots from dots (letterCore), to: the other way, for a canvas }
  function lay(w, h, o) {
    const W = o.nx * 640, H = o.ny * 640, sq = 2 / (o.shape || 2), q = (o.quarter || 0) & 3, bw = q & 1 ? h : w, bh = (q & 1 ? w : h) * sq, s = (o.fill ? Math.max : Math.min)(W / bw, H / bh) * (o.zoom || 1), a = (q * 90 + (o.turn || 0)) * Math.PI / 180, cos = Math.round(Math.cos(a) * 1e12) / 1e12, sin = Math.round(Math.sin(a) * 1e12) / 1e12, m = o.mirror ? -1 : 1;
    // dots = T(centre) . S(1, sq) . R(a) . S(m s, s) . T(-w/2, -h/2)
    const a1 = m * s * cos, b1 = m * s * sin * sq, c1 = -s * sin, d1 = s * cos * sq, X = W * (0.5 + (o.x || 0)), Y = H * (0.5 + (o.y || 0)), e1 = X - a1 * w / 2 - c1 * h / 2, f1 = Y - b1 * w / 2 - d1 * h / 2, det = a1 * d1 - b1 * c1;
    const ia = d1 / det, ic = -b1 / det, ib = -c1 / det, id = a1 / det; return { at: [ia, ib, ic, id, -(ia * e1 + ib * f1), -(ic * e1 + id * f1)], to: [a1, b1, c1, d1, e1, f1], scale: s, bw: bw * s, bh: bh * s };
  }
  // the darkest, lightest and middle light of pictures: -> black and white points and gamma that use the whole range
  function levels(pics) {
    const n = new Float64Array(255); let all = 0; for (const p of pics) { const step = Math.max(1, Math.floor(p.lum.length * pics.length / 4e5)); for (let i = 0; i < p.lum.length; i += step) if (p.lum[i] < 255) { n[p.lum[i]]++; all++; } } if (all < 9) return { black: 0, white: 1, gamma: 1 };
    const at = q => { let s = 0; for (let i = 0; i < 255; i++) { s += n[i]; if (s >= q * all) return i / 254; } return 1; }, lo = Math.min(0.8, at(0.004)), hi = Math.max(lo + 0.2, at(0.996)), mid = Math.max(0.03, Math.min(0.97, (at(0.5) - lo) / (hi - lo)));
    return { black: Math.round(lo * 100) / 100, white: Math.round(Math.min(1, hi) * 100) / 100, gamma: Math.round(Math.max(0.75, Math.min(1.35, Math.sqrt(Math.log(mid) / Math.log(0.5)))) * 20) / 20 };
  }
  // one job at a time, always for what is wanted now: ask() again while one runs, and the next begins with the newest wish. job(): the work (a promise); got(result)
  function latest(job, got) { let on = false, again = false; const go = async () => { if (on) { again = true; return; } on = true; try { do { again = false; const r = await job(); got(r); } while (again); } finally { on = false; } }; Object.defineProperty(go, 'busy', { get: () => on }); return go; }
  // a drawing kept page by page (paint.js), as one stretch of letters
  function flat(s) { const data = new Uint8Array(s.nx * s.ny * PAGE).fill(32); for (const [k, t] of s.tiles) { const x = k & 511, y = k >> 9; if (x < s.nx && y < s.ny) data.set(t.chars, (y * s.nx + x) * PAGE); } return { nx: s.nx, ny: s.ny, data, base: 32, ver: 0 }; }
  document.head.insertAdjacentHTML('beforeend', '<style>.lpv{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}.lpo{pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;z-index:1}</style>');
  const api = { INKS: NAMES, STD, thick: () => INKS[ink], PAPER, INKC, print, printSoon, strip, view, layer, copy, make, warm, kitOf, forget, light, lay, levels, latest, flat, stats, core, watchers, setInk, /*@dev*/ kill: () => { for (const w of hands) if (w) w.terminate(); }, /*@/dev*/ get ink() { return ink; }, get inkVer() { return inkVer; }, get GL() { return GL; }, get alone() { return alone; }, set alone(v) { alone = v; dropHands(); }, set patience(v) { patience = v; },
    get mode() { return mode; }, set mode(v) { mode = v; if (GL.state === 'off') GL.state = 'none'; for (const f of watchers) f(); } };
  window.BabelLetters = api; return api;
})();
