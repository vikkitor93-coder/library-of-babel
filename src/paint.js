// =====================================================================
// Paint a page: strokes on pages of 40 lines of 80 characters turn into typed symbols; the finder then has a book with exactly those pages.
// Under the characters lies a fine drawing, 8 x 16 dots each: a line layer of one bit a dot, and one shade value a character. Each character the
// brush touches is compared with the shapes of the 95 characters in the page's own typeface. Pages are kept only where something is drawn.
// window.BabelPaint.open() opens it from anywhere. Paste and photo: paint-import.js.
// =====================================================================

// ---------- the arithmetic on characters. Uses nothing outside itself: the photo worker is made from its source ----------
function paintCore() {
  const CW = 8, CH = 16, DOTS = 128;
  const blurT = new Float32Array(DOTS);
  // a little blur on both sides makes a stroke that is a dot or two off still fit
  function blur(src, dst) {
    const t = blurT;
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) { const i = y * CW + x; t[i] = 0.5 * src[i] + 0.25 * ((x ? src[i - 1] : src[i]) + (x < CW - 1 ? src[i + 1] : src[i])); }
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) { const i = y * CW + x; dst[i] = 0.5 * t[i] + 0.25 * ((y ? t[i - CW] : t[i]) + (y < CH - 1 ? t[i + CW] : t[i])); }
    return dst;
  }
  // how welcome a character is in a line drawing when several fit about as well: strokes first, letters and figures last
  const prior = ch => ' ()/\\|_-\'.,`'.includes(ch) ? 0 : ':;^"~='.includes(ch) ? 0.25 : /[A-Za-z0-9]/.test(ch) ? ('oOvVLTY'.includes(ch) ? 1.6 : 3) : '#%@&$*'.includes(ch) ? 3.5 : '{}[]'.includes(ch) ? 8 : ch === '!' ? 4 : ch === '+' ? 2.4 : 0.8;
  // which way dots lie, from their sums: the angle (y down), and how much they agree on it, 0..1
  function lie(n, x, y, xx, yy, xy) {
    if (n < 4) return null; const a = xx / n - x / n * (x / n), b = yy / n - y / n * (y / n), c = xy / n - x / n * (y / n), d = Math.hypot(a - b, 2 * c);
    return a + b > 0.5 ? { a: 0.5 * Math.atan2(2 * c, a - b), w: d / (a + b) } : null;
  }
  // which way a character runs: flat, upright, a slant as the typeface draws it, or null for one that has no direction
  function runs(raw, i) {
    const ch = String.fromCharCode(32 + i); if ('-_=~"'.includes(ch)) return 0; if ('|()[]il:;!'.includes(ch)) return Math.PI / 2; if (ch !== '/' && ch !== '\\') return null;
    let n = 0, x = 0, y = 0, xx = 0, yy = 0, xy = 0; for (let k = 0; k < DOTS; k++) { const v = raw[i * DOTS + k]; if (v < 0.25) continue; const u = k % CW, t = k / CW | 0; n += v; x += v * u; y += v * t; xx += v * u * u; yy += v * t * t; xy += v * u * t; }
    const l = lie(n, x, y, xx, yy, xy); return l ? l.a : ch === '/' ? -1.05 : 1.05;
  }
  // raw: the ink of the 95 characters, 128 values each. set: the characters allowed (codes), or null for all. weigh: prefer stroke characters
  function shapes(raw, set, weigh) {
    const out = [];
    for (let i = 1; i < 95; i++) {
      if (set && !set.includes(32 + i)) continue;
      const ch = String.fromCharCode(32 + i), p = weigh ? (weigh.rare && weigh.rare[ch]) || prior(ch) : 0, a = runs(raw, i);
      for (let dy = -3; dy <= 3; dy++) for (let dx = -2; dx <= 2; dx++) {   // the same shape a little moved, at a small price
        const m = new Float32Array(DOTS); let lost = 0, has = 0;
        for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) { const v = Math.min(1, raw[i * DOTS + y * CW + x] * 1.7); if (!v) continue; has += v; const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= CW || Y >= CH) lost += v; else m[Y * CW + X] = v; }
        if (lost > has * 0.12) continue;
        const b = blur(m, new Float32Array(DOTS)); let n = 0; for (let k = 0; k < DOTS; k++) n += b[k] * b[k];
        out.push({ c: 32 + i, a, b, n, cost: p * 0.45 + dx * dx * 0.12 + dy * dy * 0.09 });
      }
    }
    return out;
  }
  const cellBlur = new Float32Array(DOTS);
  // l (from lie): the way the stroke runs here and around; a character running another way pays for it, so neighbours go on as one line
  function nearest(dots, list, l) { // the character nearest to these dots; a space if nothing comes closer than an empty place
    blur(dots, cellBlur); let empty = 0; for (let k = 0; k < DOTS; k++) empty += cellBlur[k] * cellBlur[k];
    let best = 32, score = empty;
    for (let s = 0; s < list.length; s++) {
      const q = list[s], b = q.b; let dot = 0; for (let k = 0; k < DOTS; k++) dot += cellBlur[k] * b[k];
      const k1 = dot / q.n, k = k1 < 0.8 ? 0.8 : k1 > 1.6 ? 1.6 : k1; let d = empty - 2 * k * dot + k * k * q.n + q.cost;
      if (l && d < score) { const w = l.w * l.w; if (q.a === null) d += w; else { const t = Math.sin(q.a - l.a); d += 5 * w * t * t; } }
      if (d < score) { score = d; best = q.c; }
    }
    return best;
  }
  const density = (raw, c) => { let v = 0, o = (c - 32) * DOTS; for (let k = 0; k < DOTS; k++) v += raw[o + k]; return v / DOTS; };
  // n shades out of a set of characters, evenly spread in the darkness they really have in the page's typeface; light to dark
  function ramp(raw, set, n) {
    const all = [...new Set([32].concat(set))].map(c => ({ c, d: density(raw, c), p: prior(String.fromCharCode(c)) })).sort((a, b) => a.d - b.d || a.p - b.p);
    n = Math.max(2, Math.min(n || all.length, all.length)); const top = all[all.length - 1].d, out = [];
    for (let i = 0; i < n; i++) { const want = top * i / (n - 1), step = top / (n - 1); let best = null, score = 1e9; for (const q of all) { if (out.includes(q)) continue; const s = Math.abs(q.d - want) / step + q.p * 0.12; if (s < score) { score = s; best = q; } } if (best) out.push(best); }
    return out.sort((a, b) => a.d - b.d).map(q => q.c);
  }

  // ---------- a photo: one page of it (80 x 40 characters) ----------
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function* boxBlur(a, w, h, out) { for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) { let v = 0, n = 0; for (let j = y > 0 ? -1 : 0; j <= (y < h - 1 ? 1 : 0); j++) for (let i = x > 0 ? -1 : 0; i <= (x < w - 1 ? 1 : 0); i++) { v += a[(y + j) * w + x + i]; n++; } out[y * w + x] = v / n; } if ((y & 15) === 15) yield; } return out; }
  // gray: light 0..1 a dot, -1 outside the picture; (640 + 2 m) x (640 + 2 m) dots, or with quick one value for 4 x 4 dots (160 x 160, no margin)
  function* photoSteps(gray, m, P, K, quick, px, py) { // yields often: a caller without a worker stops in between
    const W = quick ? 160 : 640 + 2 * m, H = W, n = W * H;
    let v = new Float32Array(n); const inside = new Uint8Array(n), lo = P.black, span = Math.max(0.02, P.white - P.black);
    for (let i = 0; i < n; i++) {
      let x = gray[i]; inside[i] = x >= 0 ? 1 : 0; if (x < 0) x = 1;
      if ((i & 32767) === 32767) yield;
      x = (x - lo) / span; x = x < 0 ? 0 : x > 1 ? 1 : x; if (P.gamma !== 1) x = Math.pow(x, 1 / P.gamma); x = (x - 0.5) * P.contrast + 0.5 + P.bright; v[i] = x < 0 ? 0 : x > 1 ? 1 : x;
    }
    if (!quick) {
      let t = new Float32Array(n);
      for (let k = 0; k < Math.floor(P.blur); k++) { yield* boxBlur(v, W, H, t); const s = v; v = t; t = s; }
      if (P.blur % 1) { yield* boxBlur(v, W, H, t); const f = P.blur % 1; for (let i = 0; i < n; i++) v[i] += (t[i] - v[i]) * f; }
      if (P.sharp) { const a = yield* boxBlur(yield* boxBlur(v, W, H, t), W, H, new Float32Array(n)); for (let i = 0; i < n; i++) { if ((i & 32767) === 32767) yield; const x = v[i] + P.sharp * 1.6 * (v[i] - a[i]); v[i] = x < 0 ? 0 : x > 1 ? 1 : x; } }
    }
    const D = new Float32Array(n); for (let i = 0; i < n; i++) D[i] = inside[i] ? (P.invert ? v[i] : 1 - v[i]) : 0;
    // edges: the slope of the softened picture, thinned to its crest, so that an outline is one stroke wide
    let E = null;
    if (!quick && P.edge > 0) {
      const s = yield* boxBlur(yield* boxBlur(D, W, H, new Float32Array(n)), W, H, new Float32Array(n)), gx = new Float32Array(n), gy = new Float32Array(n), g = new Float32Array(n); E = new Uint8Array(n);
      for (let y = 1; y < H - 1; y++, (y & 15) || (yield)) for (let x = 1; x < W - 1; x++) { const i = y * W + x; gx[i] = s[i - W + 1] + 2 * s[i + 1] + s[i + W + 1] - s[i - W - 1] - 2 * s[i - 1] - s[i + W - 1]; gy[i] = s[i + W - 1] + 2 * s[i + W] + s[i + W + 1] - s[i - W - 1] - 2 * s[i - W] - s[i - W + 1]; g[i] = Math.hypot(gx[i], gy[i]); }
      const least = 0.62 - 0.52 * P.edge;
      for (let y = 2; y < H - 2; y++, (y & 15) || (yield)) for (let x = 2; x < W - 2; x++) {
        const i = y * W + x; if (g[i] < least) continue;
        if (!P.bg && !(inside[i - 3] && inside[i + 3] && inside[i - 3 * W] && inside[i + 3 * W])) continue;   // the picture's own border is not a line in it
        const ax = Math.abs(gx[i]), ay = Math.abs(gy[i]), step = ax > 2.4 * ay ? 1 : ay > 2.4 * ax ? W : (gx[i] > 0) === (gy[i] > 0) ? W + 1 : W - 1;
        if (g[i] >= g[i - step] && g[i] > g[i + step]) { E[i] = 1; E[i + (ax > ay ? 1 : W)] = 1; }   // two dots wide, as a fine brush draws
      }
    }
    const out = new Uint8Array(3200).fill(32), R = K.ramp, top = R.length - 1, dens = K.dens, cw = quick ? 2 : CW, ch = quick ? 4 : CH, off = quick ? 0 : m;
    const fill = P.detail < 0.75 ? 1 : Math.max(0, (1 - P.detail) * 4), err = new Float32Array(82 * 42), cell = new Float32Array(DOTS), edge = new Float32Array(DOTS);
    for (let r = 0; r < 40; r++) for (let c = 0; c < 80; c++) {
      if ((c & 7) === 0) yield;
      let sum = 0, count = 0;
      for (let y = 0; y < ch; y++) for (let x = 0, o = (off + r * ch + y) * W + off + c * cw; x < cw; x++, o++) { sum += D[o]; if (!quick) { cell[y * CW + x] = D[o]; if (E) { edge[y * CW + x] = E[o]; count += E[o]; } } }
      const i = r * 80 + c, t = sum / (cw * ch) * fill;
      if (E && count >= 30 - 20 * P.edge) {
        let m = 0, sx = 0, sy = 0, xx = 0, yy = 0, xy = 0; const x0 = off + c * cw, y0 = off + r * ch;
        for (let y = Math.max(0, y0 - 5); y < Math.min(H, y0 + ch + 5); y++) for (let x = Math.max(0, x0 - 6); x < Math.min(W, x0 + cw + 6); x++) if (E[y * W + x]) { const u = x - x0, v2 = y - y0; m++; sx += u; sy += v2; xx += u * u; yy += v2 * v2; xy += u * v2; }
        const q = nearest(edge, K.lines, lie(m, sx, sy, xx, yy, xy)); if (q !== 32) { out[i] = q; continue; }
      }
      // the shade of this character, with the dithering's share
      let want = t * top; const at = (r + 1) * 82 + c + 1;
      if (P.dither === 'spread') want += err[at] * P.amount; else if (P.dither === 'pattern') want += ((BAYER[((py * 40 + r) % 4) * 4 + (px * 80 + c) % 4] + 0.5) / 16 - 0.5) * P.amount * 1.4;
      let k = Math.round(want); k = k < 0 ? 0 : k > top ? top : k;
      if (P.dither === 'spread') { const e = Math.max(-1, Math.min(1, want - k)); err[at + 1] += e * 7 / 16; err[at + 81] += e * 3 / 16; err[at + 82] += e * 5 / 16; err[at + 83] += e / 16; }
      if (t < 0.015) continue;
      let code = R[k];
      if (!quick && P.detail > 0 && code !== 32) { // among the characters about as dark, the one whose ink lies where the picture's does
        const reach = (0.6 / top + P.detail * 0.12) * K.max, target = dens[R[k] - 32];
        let mean = 0; for (let q = 0; q < DOTS; q++) mean += cell[q]; mean /= DOTS;
        let best = -1e9;
        for (const q of K.pool) { const d = dens[q - 32]; if (q === 32 || Math.abs(d - target) > reach) continue; const s = K.blurred[q - 32]; let fit = 0; for (let j = 0; j < DOTS; j++) fit += (cell[j] - mean) * s[j]; const score = fit * P.detail * 0.5 - Math.abs(d - target) * 30 - (q === R[k] ? 0 : 0.25); if (score > best) { best = score; code = q; } }
      }
      out[i] = code;
    }
    return out;
  }
  function photo(gray, m, P, K, quick, px, py) { const it = photoSteps(gray, m, P, K, quick, px, py); let r; do r = it.next(); while (!r.done); return r.value; }
  // what a photo job needs to know about a set of characters
  function kit(raw, set, shades, all) {
    const pool = [...new Set([32].concat(set))], blurred = [], dens = [];
    for (let i = 0; i < 95; i++) { dens[i] = density(raw, 32 + i); const m = new Float32Array(DOTS); for (let k = 0; k < DOTS; k++) m[k] = raw[i * DOTS + k] * 1.7; blurred[i] = blur(m, new Float32Array(DOTS)); }
    const R = ramp(raw, set, shades), strokes = ' ()/\\|_-\'.,`:;^"~=<>'.split('').map(s => s.charCodeAt(0)).filter(c => pool.includes(c));
    return { ramp: R, max: dens[R[R.length - 1] - 32], dens, blurred, pool, lines: shapes(raw, strokes.length > 2 ? strokes : pool, all) };
  }
  return { CW, CH, DOTS, blur, prior, lie, shapes, nearest, density, ramp, photo, photoSteps, kit };
}

// ---------- the drawing, its brushes, the screen, the finder ----------
const PT = {};   // what paint-import.js and the reader use
// The cover of a picture that takes several pages is ordinary text in the book, and one rule reads it in any book: a page whose third line says
// how many pages across and down, "starting on the next page". Its first line is the title, if there is one.
const COVER_HEAD = 'A picture in letters: ';
const COVER_RULE = /^A picture in letters: (\d{1,3}) across, (\d{1,3}) down, starting on the next page\. *$/;
function paintCoverIn(content) { // content: a whole book. The first cover in it whose pages all lie inside the book, or null
  const L = BM.COLS, at = 2 * L;
  for (let p = 0; p < BM.PAGES - 1; p++) {
    const s = p * BM.PAGE + at; let i = 0; while (i < COVER_HEAD.length && content[s + i] === COVER_HEAD.charCodeAt(i) - 32) i++; if (i < COVER_HEAD.length) continue;
    const m = COVER_RULE.exec(BM.textOf(content, s, s + L)); if (!m) continue; const nx = +m[1], ny = +m[2];
    if (nx < 1 || ny < 1 || p + 1 + nx * ny > BM.PAGES) continue;
    return { page: p, nx, ny, title: BM.textOf(content, p * BM.PAGE, p * BM.PAGE + L).trim() };
  }
  return null;
}
function paintLook(b) { PT.look(b); }   // the reader calls this when it shows a book
{
  const C = paintCore(), { CW, CH, DOTS } = C, PC = BM.COLS, PL = BM.LINES, PN = BM.PAGE, MAXPAGES = BM.PAGES - 1;
  const RAMPSET = ' .:-=+*#%@';
  const LINESET = ' /\\|()[]-_=~^\'`".,:;<>+';   // what a thin stroke may become
  const SIZES = { line: [1, 2.3, 10], shade: [9, 18, 34], erase: [4, 9, 22], sym: [0, 9, 22], type: [0, 0, 0] };
  const stats = { move: [], match: [], redraw: [], find: 0 }, keep = (a, v) => { a.push(v); if (a.length > 2000) a.shift(); };

  // ---------- the 95 characters in the page's typeface ----------
  const BW = 32, BH = 64; let big = null, family = '', raw = null, shapeList = null, shadeRamp = null, dens = null; const atlases = new Map();
  function glyphs() { // every character once, large, in one strip; the screen letters and the shapes are both made from it
    const fam = getComputedStyle($('pageText')).fontFamily || 'monospace'; if (big && fam === family) return; family = fam;
    big = document.createElement('canvas'); big.width = BW * 95; big.height = BH; const g = big.getContext('2d', { willReadFrequently: true });
    g.font = '64px ' + fam; const fs = Math.min(64, 64 * BW / (g.measureText('n').width || 32)); g.font = fs + 'px ' + fam; g.fillStyle = '#231b13'; g.textAlign = 'center';
    for (let i = 1; i < 95; i++) { g.save(); g.beginPath(); g.rect(i * BW, 0, BW, BH); g.clip(); g.fillText(String.fromCharCode(32 + i), i * BW + BW / 2, BH * 0.75); g.restore(); }
    const px = g.getImageData(0, 0, big.width, BH).data, kx = BW / CW, ky = BH / CH; raw = new Float32Array(95 * DOTS);
    for (let i = 1; i < 95; i++) for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) { let a = 0; for (let v = 0; v < ky; v++) for (let u = 0; u < kx; u++) a += px[((y * ky + v) * BW * 95 + i * BW + x * kx + u) * 4 + 3]; raw[i * DOTS + y * CW + x] = a / (255 * kx * ky); }
    shapeList = C.shapes(raw, [...LINESET].map(c => c.charCodeAt(0)), { rare: { '<': 4, '>': 4 } }); shadeRamp = C.ramp(raw, [...RAMPSET].map(c => c.charCodeAt(0))); atlases.clear();
    inked();
  }
  // on the screen the characters have the ink of all picture views (letterpic.js), and from afar each is as dark as that ink really is
  let strip = null; function inked() { const p = BabelLetters.print(BabelLetters.ink), c = document.createElement('canvas'), n = 95 * BW; c.width = n; c.height = BH; const g = keptPen(c), d = g.createImageData(n, BH); for (let i = 0; i < 95; i++) for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) { const o = (y * n + i * BW + x) * 4; d.data[o] = 35; d.data[o + 1] = 27; d.data[o + 2] = 19; d.data[o + 3] = p.small[(i * BH + y) * BW + x]; } g.putImageData(d, 0, 0); penBack(c, () => { g.putImageData(d, 0, 0); atlases.clear(); blockImg = null; }); strip = c; dens = Uint8Array.from(p.dens, v => Math.round(v * 255)); atlases.clear(); }
  BabelLetters.watchers.add(() => { if (!big) return; inked(); for (const t of D.tiles.values()) t.stale = true; if (view) view.all(); });
  function atlas(w) { let a = atlases.get(w); if (!a) { a = document.createElement('canvas'); a.width = w * 95; a.height = w * 2; const g = keptPen(a); g.imageSmoothingQuality = 'high'; for (let i = 1; i < 95; i++) g.drawImage(strip, i * BW, 0, BW, BH, i * w, 0, w, w * 2); if (atlases.size > 6) atlases.clear(); atlases.set(w, a); } return a; }

  // ---------- a surface: nx x ny pages; a page is made when something is put on it ----------
  const surface = (nx, ny) => ({ nx, ny, tiles: new Map() }), pkey = (px, py) => py * 512 + px;
  const newTile = () => ({ chars: new Uint8Array(PN).fill(32), lock: new Uint8Array(PN), tone: new Uint8Array(PN), line: null, img: null, stale: true });
  const copyTile = t => t && { chars: t.chars.slice(), lock: t.lock.slice(), tone: t.tone.slice(), line: t.line && t.line.slice(), img: null, stale: true };
  const tileAt = (s, gx, gy, make) => { const k = pkey(gx / PC | 0, gy / PL | 0); let t = s.tiles.get(k); if (!t && make) s.tiles.set(k, t = newTile()); return t; };
  const local = (gx, gy) => (gy % PL) * PC + gx % PC;
  const charOf = (s, gx, gy) => { const t = tileAt(s, gx, gy); return t ? t.chars[local(gx, gy)] : 32; };
  function setChar(s, gx, gy, c) { const t = tileAt(s, gx, gy, c !== 32); if (!t) return; const i = local(gx, gy); if (t.chars[i] !== c) { t.chars[i] = c; t.stale = true; } }
  const pageText = (s, px, py) => { const t = s.tiles.get(pkey(px, py)); return t ? String.fromCharCode.apply(null, t.chars) : ' '.repeat(PN); };
  function rowsOf(s) { const out = []; for (let py = 0; py < s.ny; py++) { const pages = []; for (let px = 0; px < s.nx; px++) pages.push(pageText(s, px, py)); for (let l = 0; l < PL; l++) { let r = ''; for (const p of pages) r += p.substr(l * PC, PC); out.push(r); } } return out; }
  const isBlank = s => [...s.tiles].every(([k, t]) => (k & 511) >= s.nx || (k >> 9) >= s.ny || t.chars.every(c => c === 32));

  // ---------- a surface on the screen: the characters themselves at every size. Zoomed out they are drawn by letterpic.js, closer one by one, so that a stroke redraws only what it touches ----------
  const LETTERS = 5.5;   // device pixels a character must be wide to be drawn one by one
  function makeView(box, surf, opt) {
    opt = opt || {};
    const cv = document.createElement('canvas'), over = document.createElement('canvas'); cv.className = 'ptv'; over.className = 'ptv pto'; box.prepend(cv, over); const far = BabelLetters.layer(box); let flat = null;   // far: under both
    for (const c of [cv, over]) penBack(c, () => V.all()); const g = cv.getContext('2d'), og = over.getContext('2d'), V = { cv, k: 0.5, x: 0, y: 0, fit: true, lines: true, letters: false };
    let raf = 0, all = true; const cells = new Set();
    const size = () => ({ W: surf().nx * PC * CW, H: surf().ny * PL * CH });
    const fitK = () => { const { W, H } = size(); return Math.min((cv.clientWidth - 6) / W, (cv.clientHeight - 6) / H); };
    V.queue = () => { if (!raf) raf = requestAnimationFrame(frame); };
    V.all = () => { all = true; V.queue(); };
    V.cell = (gx, gy) => { cells.add(gy * 32768 + gx); V.queue(); };
    function flatNow(s) { // the pages as one stretch of letters; only the ones that have changed are copied
      if (!flat || flat.of !== s || flat.nx !== s.nx || flat.ny !== s.ny) flat = { of: s, nx: s.nx, ny: s.ny, data: new Uint8Array(s.nx * s.ny * PN).fill(32), base: 32, ver: flat ? flat.ver + 1 : 0, had: [] }; let n = 0;
      for (let p = 0; p < s.nx * s.ny; p++) { const t = s.tiles.get(pkey(p % s.nx, p / s.nx | 0)); if (t ? !t.stale && flat.had[p] === t : !flat.had[p]) continue; if (t) { flat.data.set(t.chars, p * PN); t.stale = false; } else flat.data.fill(32, p * PN, p * PN + PN); flat.had[p] = t; n++; }
      if (n) flat.ver++; return flat;
    }
    function frame() {
      raf = 0; if (opt.before) opt.before(); if (!big || !cv.clientWidth || !cv.clientHeight) return; const t0 = performance.now();
      const dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight, s = surf(), { W, H } = size();
      for (const c of [cv, over]) if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); all = true; }
      if (V.fit) { const k = fitK(), x = (w - W * k) / 2, y = (h - H * k) / 2; if (k !== V.k || x !== V.x || y !== V.y) { V.k = k; V.x = x; V.y = y; all = true; } }
      const cw = CW * V.k * dpr, ch = 2 * cw, ox = V.x * dpr, oy = V.y * dpr, letters = V.letters = cw >= LETTERS;
      const put = (gx, gy, c) => { const x0 = Math.round(ox + gx * cw), x1 = Math.round(ox + (gx + 1) * cw), y0 = Math.round(oy + gy * ch), y1 = Math.round(oy + (gy + 1) * ch); g.fillStyle = '#fffcf4'; g.fillRect(x0, y0, x1 - x0, y1 - y0); if (c !== 32) { const aw = Math.max(4, Math.min(32, Math.ceil(cw))); g.drawImage(atlas(aw), (c - 32) * aw, 0, aw, aw * 2, x0, y0, x1 - x0, y1 - y0); } };
      if (!letters && cells.size) all = true;
      if (all) {
        all = false; g.clearRect(0, 0, cv.width, cv.height); far.show(!letters); if (!letters) { const f = flatNow(s); far.draw({ data: f.data, base: 32, first: 0, count: s.nx * s.ny, nx: s.nx, ny: s.ny, lead: 0, cw, ox, oy, ver: f.ver }, cv.width, cv.height); } else {
        g.fillStyle = '#fffcf4'; g.fillRect(Math.round(ox), Math.round(oy), Math.round(W * V.k * dpr), Math.round(H * V.k * dpr));
        const px0 = Math.max(0, Math.floor(-ox / (PC * cw))), px1 = Math.min(s.nx - 1, Math.floor((cv.width - ox) / (PC * cw))), py0 = Math.max(0, Math.floor(-oy / (PL * ch))), py1 = Math.min(s.ny - 1, Math.floor((cv.height - oy) / (PL * ch)));
        g.imageSmoothingQuality = 'high';
        for (let py = py0; py <= py1; py++) for (let px = px0; px <= px1; px++) {
          const t = s.tiles.get(pkey(px, py)); if (!t) continue;
          const gx0 = px * PC, gy0 = py * PL, c0 = Math.max(0, Math.floor(-ox / cw) - gx0), c1 = Math.min(PC - 1, Math.floor((cv.width - ox) / cw) - gx0), r0 = Math.max(0, Math.floor(-oy / ch) - gy0), r1 = Math.min(PL - 1, Math.floor((cv.height - oy) / ch) - gy0);
          for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const q = t.chars[r * PC + c]; if (q !== 32) put(gx0 + c, gy0 + r, q); }
        } }
      } else for (const k of cells) put(k % 32768, k / 32768 | 0, charOf(s, k % 32768, k / 32768 | 0));
      cells.clear(); overlay(); keep(stats.redraw, performance.now() - t0);
    }
    function overlay() { // page borders, edges, and whatever the caller adds (brush ring, caret, a block being placed)
      const dpr = window.devicePixelRatio || 1, s = surf(), { W, H } = size();
      og.setTransform(dpr, 0, 0, dpr, 0, 0); og.clearRect(0, 0, cv.clientWidth, cv.clientHeight);
      if (V.lines && (s.nx > 1 || s.ny > 1)) { og.strokeStyle = opt.edge || 'rgba(110,26,28,.28)'; og.lineWidth = 1; og.beginPath(); for (let i = 1; i < s.nx; i++) { const x = Math.round(V.x + i * PC * CW * V.k) + 0.5; og.moveTo(x, V.y); og.lineTo(x, V.y + H * V.k); } for (let j = 1; j < s.ny; j++) { const y = Math.round(V.y + j * PL * CH * V.k) + 0.5; og.moveTo(V.x, y); og.lineTo(V.x + W * V.k, y); } og.stroke(); }
      og.strokeStyle = 'rgba(110,82,48,.55)'; og.lineWidth = 1; og.strokeRect(V.x - 0.5, V.y - 0.5, W * V.k + 1, H * V.k + 1);
      if (opt.over) opt.over(og, V);
    }
    V.over = () => { if (big && cv.clientWidth) overlay(); };
    V.clamp = () => { const w = cv.clientWidth, h = cv.clientHeight, { W, H } = size(), pw = W * V.k, ph = H * V.k; V.x = Math.max(Math.min(60, w - pw - 3), Math.min(Math.max(w - 60 - pw, 3), V.x)); V.y = Math.max(Math.min(60, h - ph - 3), Math.min(Math.max(h - 60 - ph, 3), V.y)); };
    V.zoom = (f, px, py) => { const k0 = V.k, fit = fitK(), k = Math.max(fit, Math.min(4, k0 * f)); V.fit = false; V.x = px - (px - V.x) * k / k0; V.y = py - (py - V.y) * k / k0; V.k = k; if (k <= fit * 1.001) V.fit = true; else V.clamp(); V.all(); };
    V.pan = (dx, dy) => { V.fit = false; V.x += dx; V.y += dy; V.clamp(); V.all(); };
    V.refit = () => { V.fit = true; V.all(); };
    V.at = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    V.dots = p => ({ x: (p.x - V.x) / V.k, y: (p.y - V.y) / V.k });
    // one finger or the left button is the caller's (down, move, up); two fingers, the wheel and the other buttons zoom and move
    const pts = new Map(); let held = null, pinch = null, pan = null, blocked = false;
    const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
    cv.addEventListener('pointerdown', e => {
      e.preventDefault(); if (!big) return; try { cv.setPointerCapture(e.pointerId); } catch (err) { } const p = V.at(e); pts.set(e.pointerId, p);
      if (pts.size === 2) { if (held != null && opt.cancel) opt.cancel(); held = null; pan = null; pinch = two(); blocked = true; return; }
      if (pts.size > 2 || blocked) return;
      if (e.pointerType === 'mouse' && e.button !== 0 || !opt.down) { pan = { id: e.pointerId, p }; return; }
      held = e.pointerId; opt.down(V.dots(p), e);
    });
    cv.addEventListener('pointermove', e => {
      const p = V.at(e); if (e.pointerType === 'mouse' && opt.hover) opt.hover(V.dots(p));
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, p);
      if (pinch && pts.size === 2) { const n = two(); V.zoom(n.d / (pinch.d || n.d), n.x, n.y); if (!V.fit) V.pan(n.x - pinch.x, n.y - pinch.y); pinch = n; }
      else if (pan && pan.id === e.pointerId) { V.pan(p.x - pan.p.x, p.y - pan.p.y); pan.p = p; }
      else if (held === e.pointerId && opt.move) { const t0 = performance.now(), list = e.getCoalescedEvents ? e.getCoalescedEvents() : []; opt.move((list.length ? list : [e]).map(q => V.dots(V.at(q)))); keep(stats.move, performance.now() - t0); }
    });
    const up = e => { if (!pts.delete(e.pointerId)) return; if (held === e.pointerId) { held = null; if (opt.up) opt.up(); } if (pan && pan.id === e.pointerId) pan = null; if (pts.size < 2) pinch = null; if (!pts.size) blocked = false; if (e.pointerType !== 'mouse' && opt.hover) opt.hover(null); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', () => { if (!pts.size && opt.hover) opt.hover(null); });
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('wheel', e => { e.preventDefault(); const p = V.at(e); V.zoom(Math.exp(-e.deltaY * 0.0016), p.x, p.y); }, { passive: false });
    new ResizeObserver(() => { if (cv.clientWidth) V.all(); }).observe(box);
    return V;
  }

  // ---------- the drawing and its characters ----------
  let D = surface(1, 1), title = '', view = null;
  const dirty = new Set();   // characters to be worked out again: gy * 32768 + gx
  const cellDots = new Float32Array(DOTS);
  const bitsAt = (gx, gy) => { if (gx < 0 || gy < 0 || gx >= D.nx * PC || gy >= D.ny * PL) return 0; const t = tileAt(D, gx, gy); if (!t || !t.line) return 0; const o = local(gx, gy) * CH; let n = 0; for (let y = 0; y < CH; y++) { let v = t.line[o + y]; while (v) { v &= v - 1; n++; } } return n; };
  // a stroke that runs along the border of two characters is written once: the side that only got a little of it, close to the border, stays empty
  function sliver(gx, gy, mass) {
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      let far = false; const near = dx ? 2.5 : 3.5;
      for (let y = 0; y < CH && !far; y++) for (let x = 0; x < CW; x++) if (cellDots[y * CW + x] && (dx < 0 ? x : dx > 0 ? CW - 1 - x : dy < 0 ? y : CH - 1 - y) >= near) { far = true; break; }
      if (far) continue; const other = bitsAt(gx + dx, gy + dy); if (mass < other || mass === other && dx + dy < 0) return true;   // of two equal halves the one is kept
    }
    return false;
  }
  // thick: a full square of 7 x 7 dots here or next door (the big brush, or a place filled in). Strokes of the small and middle brush never make one
  function solid(gx, gy) {
    if (gx < 0 || gy < 0 || gx >= D.nx * PC || gy >= D.ny * PL) return false; const t = tileAt(D, gx, gy); if (!t || !t.line) return false; const o = local(gx, gy) * CH;
    for (let y = 0, run = 0, v = 255; y < CH; y++) { const w = v & t.line[o + y]; if (w & w >> 1 & w >> 2 & w >> 3 & w >> 4 & w >> 5 & w >> 6) { v = w; if (++run >= 7) return true; } else { v = t.line[o + y]; run = v & v >> 1 & v >> 2 & v >> 3 & v >> 4 & v >> 5 & v >> 6 ? 1 : 0; } }
    return false;
  }
  // the way the stroke runs in this character and a little around it
  function around(gx, gy) {
    let n = 0, sx = 0, sy = 0, xx = 0, yy = 0, xy = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const X = gx + i, Y = gy + j; if (X < 0 || Y < 0 || X >= D.nx * PC || Y >= D.ny * PL) continue; const t = tileAt(D, X, Y); if (!t || !t.line) continue; const o = local(X, Y) * CH;
      for (let y = 0; y < CH; y++) { const v = y + j * CH; if (v < -5 || v >= CH + 5) continue; let b = t.line[o + y]; for (let x = 0; b; x++, b >>= 1) { const u = x + i * CW; if (!(b & 1) || u < -6 || u >= CW + 6) continue; n++; sx += u; sy += v; xx += u * u; yy += v * v; xy += u * v; } }
    }
    return C.lie(n, sx, sy, xx, yy, xy);
  }
  function computed(t, i, gx, gy) {
    if (t.lock[i]) return t.lock[i];
    if (t.line) {
      let L = 0; const o = i * CH;
      for (let y = 0; y < CH; y++) { const v = t.line[o + y]; for (let x = 0; x < CW; x++) { const b = v >> x & 1; cellDots[y * CW + x] = b; L += b; } }
      const cover = L / DOTS;
      if (cover >= 0.72) return 64; /* @ */ if (cover >= 0.42 && (solid(gx, gy) || solid(gx - 1, gy) || solid(gx + 1, gy) || solid(gx, gy - 1) || solid(gx, gy + 1))) return cover >= 0.55 ? 35 /* # */ : 37; /* % */
      if (L >= 5 && !sliver(gx, gy, L)) { const c = C.nearest(cellDots, shapeList, around(gx, gy)); if (c !== 32) return c; }
    }
    return shadeRamp[Math.min(shadeRamp.length - 1, Math.round(t.tone[i] / 255 * (shadeRamp.length - 1)))];
  }
  function match() {
    if (!dirty.size || !shapeList) return; const t0 = performance.now();
    for (const k of [...dirty]) { const gx = k % 32768, gy = k / 32768 | 0; if (gx) dirty.add(k - 1); if (gx < D.nx * PC - 1) dirty.add(k + 1); if (gy) dirty.add(k - 32768); if (gy < D.ny * PL - 1) dirty.add(k + 32768); }   // a change in one character can change what its neighbours say
    for (const k of dirty) {
      const gx = k % 32768, gy = k / 32768 | 0, t = tileAt(D, gx, gy); if (!t) continue; const i = local(gx, gy), c = computed(t, i, gx, gy);
      if (c !== t.chars[i]) { t.chars[i] = c; t.stale = true; if (view) view.cell(gx, gy); }
    }
    dirty.clear(); keep(stats.match, performance.now() - t0);
  }

  // ---------- strokes ----------
  let tool = 'line', size = 0, symbol = 42, stroke = null;
  // the character as it is, before a stroke changes it: kept for undo
  function touch(S, k, t, i) { if (S.before.has(k)) return; const a = new Uint8Array(2 + CH); a[0] = t.lock[i]; a[1] = t.tone[i]; if (t.line) a.set(t.line.subarray(i * CH, i * CH + CH), 2); S.before.set(k, a); }
  // one piece of a stroke, from a to b (in dots of the whole drawing): page borders are nothing to it
  function segment(S, ax, ay, bx, by) {
    const tl = S.tool, r = SIZES[tl][S.size], reach = r + 1, GW = D.nx * PC, GH = D.ny * PL;
    const gx0 = Math.max(0, Math.floor((Math.min(ax, bx) - reach) / CW)), gx1 = Math.min(GW - 1, Math.floor((Math.max(ax, bx) + reach) / CW)), gy0 = Math.max(0, Math.floor((Math.min(ay, by) - reach) / CH)), gy1 = Math.min(GH - 1, Math.floor((Math.max(ay, by) + reach) / CH));
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy, dist = (px, py) => { let k = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0; k = k < 0 ? 0 : k > 1 ? 1 : k; const u = px - ax - k * dx, v = py - ay - k * dy; return Math.sqrt(u * u + v * v); };
    for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
      const cx = gx * CW, cy = gy * CH, mid = dist(cx + CW / 2, cy + CH / 2); if (mid > r + 9.5) continue;   // 9: from the middle of a character to its corner
      const k = gy * 32768 + gx; let t = tileAt(D, gx, gy); const i = local(gx, gy);
      if (tl === 'erase') {
        if (!t) continue; touch(S, k, t, i);
        if (t.line) for (let y = 0; y < CH; y++) { let v = t.line[i * CH + y]; if (!v) continue; for (let x = 0; x < CW; x++) if (v >> x & 1 && dist(cx + x + 0.5, cy + y + 0.5) <= r) v &= ~(1 << x); t.line[i * CH + y] = v; }
        if (mid <= Math.max(r, 6)) { t.tone[i] = 0; t.lock[i] = 0; }
      } else if (tl === 'sym') {
        let hit = false; const steps = Math.ceil(Math.sqrt(len2) / 3) + 1; for (let s = 0; s <= steps && !hit; s++) { const px = ax + dx * s / steps, py = ay + dy * s / steps; hit = Math.hypot(px - Math.max(cx, Math.min(cx + CW - 0.01, px)), py - Math.max(cy, Math.min(cy + CH - 0.01, py))) <= r; }
        if (!hit) continue; if (!t) t = tileAt(D, gx, gy, true); touch(S, k, t, i); t.lock[i] = symbol;
      } else if (tl === 'shade') {
        let m = 0; for (let q = 0; q < 8; q++) { const d = dist(cx + 2 + 4 * (q & 1), cy + 2 + 4 * (q >> 1)); if (d < r) m += 1 - (d / r) * (d / r); } m = Math.round(m / 8 * 255); if (m < 8) continue;
        const had = S.mask.get(k) || 0; if (m <= had) continue; if (!t) t = tileAt(D, gx, gy, true); touch(S, k, t, i); S.mask.set(k, m);
        if (t.lock[i] && m > 60) t.lock[i] = 0; const base = S.before.get(k)[1]; t.tone[i] = Math.min(255, base + Math.round(m * 0.2));
      } else {
        const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - reach - cx)), x1 = Math.min(CW - 1, Math.floor(Math.max(ax, bx) + reach - cx)); let set = 0;
        for (let y = 0; y < CH; y++) { let v = 0; for (let x = x0; x <= x1; x++) if (dist(cx + x + 0.5, cy + y + 0.5) <= r + 0.15) { v |= 1 << x; set++; }
          if (v) { if (!t) t = tileAt(D, gx, gy, true); touch(S, k, t, i); if (!t.line) t.line = new Uint8Array(PN * CH); t.line[i * CH + y] |= v; } }
        if (!set) continue; t.lock[i] = 0;
      }
      dirty.add(k);
    }
  }
  function begin(x, y, t, s) {
    const S = { tool: t || tool, size: s == null ? size : s, before: new Map(), mask: new Map(), x, y, mx: x, my: y, at: performance.now(), len: 0 };
    stroke = S; segment(S, x, y, x, y); return S;
  }
  function extend(x, y) { // through the middle points, so that a quick finger draws curves and not corners
    const S = stroke; if (!S) return; const mx = (S.x + x) / 2, my = (S.y + y) / 2, n = Math.max(1, Math.ceil(Math.hypot(x - S.x, y - S.y) / Math.max(6, SIZES[S.tool][S.size])));
    let px = S.mx, py = S.my; for (let i = 1; i <= n; i++) { const k = i / n, a = (1 - k) * (1 - k), b = 2 * k * (1 - k), c = k * k, qx = a * S.mx + b * S.x + c * mx, qy = a * S.my + b * S.y + c * my; segment(S, px, py, qx, qy); px = qx; py = qy; }
    S.len += Math.hypot(x - S.x, y - S.y); S.x = x; S.y = y; S.mx = mx; S.my = my;
  }
  function end() { const S = stroke; if (!S) return; segment(S, S.mx, S.my, S.x, S.y); stroke = null; match(); record(S.before); }
  function cancel() { const S = stroke; if (!S) return; stroke = null; for (const [k, a] of S.before) setCell(k, a, 0); match(); }

  // ---------- undo and redo: single characters for strokes and typing, whole pages for paste, photo and clear ----------
  const undoS = [], redoS = []; let undoBytes = 0; const BIG = 48e6;
  const unsaved = new Set();   // pages to be written into the draft
  const mark = k => unsaved.add(pkey((k % 32768) / PC | 0, (k / 32768 | 0) / PL | 0));
  function setCell(k, a, o) { const gx = k % 32768, gy = k / 32768 | 0, t = tileAt(D, gx, gy, true), i = local(gx, gy); t.lock[i] = a[o]; t.tone[i] = a[o + 1]; let any = 0; for (let y = 0; y < CH; y++) any |= a[o + 2 + y]; if (any && !t.line) t.line = new Uint8Array(PN * CH); if (t.line) t.line.set(a.subarray(o + 2, o + 2 + CH), i * CH); dirty.add(k); mark(k); }
  function record(before) {
    const n = 2 + CH, keys = [], a = [], b = [];
    for (const [k, was] of before) { const gx = k % 32768, gy = k / 32768 | 0, t = tileAt(D, gx, gy), i = local(gx, gy), now = new Uint8Array(n); now[0] = t.lock[i]; now[1] = t.tone[i]; if (t.line) now.set(t.line.subarray(i * CH, i * CH + CH), 2); mark(k); if (now.some((v, j) => v !== was[j])) { keys.push(k); a.push(was); b.push(now); } }
    if (!keys.length) return; const A = new Uint8Array(keys.length * n), B = new Uint8Array(keys.length * n); for (let j = 0; j < keys.length; j++) { A.set(a[j], j * n); B.set(b[j], j * n); }
    push({ keys: Int32Array.from(keys), a: A, b: B, bytes: keys.length * (2 * n + 4) });
  }
  function push(e) { undoS.push(e); undoBytes += e.bytes; while (undoS.length > 1 && (undoS.length > 100 || undoBytes > BIG)) undoBytes -= undoS.shift().bytes; redoS.length = 0; changed(); }
  // f changes whole pages (given as their keys); the pages before and after are kept
  function bulk(keys, f) {
    if (stroke) end(); const was = { nx: D.nx, ny: D.ny, tiles: new Map() }, list = new Set(keys);
    for (const k of list) { const t = D.tiles.get(k); was.tiles.set(k, t); if (t) D.tiles.set(k, copyTile(t)); }
    f(list); const now = { nx: D.nx, ny: D.ny, tiles: new Map() }; let bytes = 0;
    for (const k of list) { now.tiles.set(k, D.tiles.get(k)); unsaved.add(k); for (const t of [was.tiles.get(k), now.tiles.get(k)]) if (t) bytes += 3 * PN + (t.line ? PN * CH : 0); }
    push({ was, now, bytes }); resized();
  }
  function apply(s) { D.nx = s.nx; D.ny = s.ny; for (const [k, t] of s.tiles) { if (t) { t.stale = true; D.tiles.set(k, t); } else D.tiles.delete(k); unsaved.add(k); } resized(); }
  function step(from, to, back) {
    if (stroke) end(); const e = from.pop(); if (!e) return;
    if (e.keys) { const n = 2 + CH; for (let j = 0; j < e.keys.length; j++) setCell(e.keys[j], back ? e.a : e.b, j * n); match(); } else apply(back ? e.was : e.now);
    to.push(e); changed();
  }
  const undo = () => step(undoS, redoS, true), redo = () => step(redoS, undoS, false);
  const wipe = () => bulk([...D.tiles.keys()], list => list.forEach(k => D.tiles.delete(k)));
  // characters put down as they are: typed, pasted, from a photo. They can be painted over like any others
  let tones = null, tonesOf = null; const toneOfChar = c => { if (tonesOf !== shadeRamp) { tonesOf = shadeRamp; tones = Array.from({ length: 95 }, (_, i) => { const at = shadeRamp.map(q => Math.abs(dens[q - 32] - dens[i])); return Math.round(at.indexOf(Math.min(...at)) / (shadeRamp.length - 1) * 255); }); } return tones[c - 32]; };
  function lockAt(gx, gy, c) { const t = tileAt(D, gx, gy, c !== 32); if (!t) return; const i = local(gx, gy); t.lock[i] = c === 32 ? 0 : c; t.tone[i] = c === 32 ? 0 : toneOfChar(c); if (t.line) t.line.fill(0, i * CH, i * CH + CH); t.chars[i] = c; t.stale = true; }

  // ---------- the draft, kept on the device while unfinished: one record a page ----------
  let saveT = 0, loaded = null, touched = false; const savedKeys = new Set();
  function changed() { touched = true; buttons(); later(); }
  let galWanted = false;
  const galShow = () => $('ptGal').classList.toggle('hidden', isBlank(D) && !galWanted);   // there is something to hang
  function later() { clearTimeout(saveT); saveT = setTimeout(save, 300); }
  function save() {
    clearTimeout(saveT); saveT = 0; if (!touched) return; const jobs = [];
    for (const k of unsaved) { const t = D.tiles.get(k); if (t && (t.chars.some(c => c !== 32) || t.tone.some(v => v) || t.line && t.line.some(v => v))) { savedKeys.add(k); jobs.push(IDB.put('paint-t' + k, { chars: t.chars, lock: t.lock, tone: t.tone, line: t.line })); } else if (savedKeys.delete(k)) jobs.push(IDB.del('paint-t' + k)); }
    unsaved.clear(); jobs.push(IDB.put('paint-meta', { nx: D.nx, ny: D.ny, keys: [...savedKeys], title, page: $('ptPage').value, rest: $('ptRest').value })); return Promise.all(jobs);
  }
  addEventListener('pagehide', () => { if (saveT) save(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && saveT) save(); });
  function load() {
    return loaded || (loaded = (async () => {
      const m = await IDB.get('paint-meta'); if (!m || touched) return;
      D = surface(m.nx || 1, m.ny || 1); title = m.title || ''; $('ptPage').value = m.page || 1; $('ptRest').value = m.rest || 'page';
      for (const k of m.keys || []) { const d = await IDB.get('paint-t' + k); if (d && d.chars) { D.tiles.set(k, { chars: d.chars, lock: d.lock, tone: d.tone, line: d.line, img: null, stale: true }); savedKeys.add(k); } }
      resized();
    })());
  }

  // ---------- the panels ----------
  const svg = d => '<svg class="i" viewBox="0 0 24 24"><path d="' + d + '"/></svg>';
  const head = t => '<div class="sh-head"><button type="button" data-back class="hidden" aria-label="Back"><svg class="i"><use href="#i-back"/></svg>Back</button><h2>' + t + '</h2><button type="button" data-close aria-label="Close"><svg class="i"><use href="#i-close"/></svg></button></div>';
  const tb = (id, label, icon) => '<button type="button" data-t="' + id + '">' + svg(icon) + '<span>' + label + '</span></button>';
  function sheet(id, label, html, cls, small) { // small: a sheet that closes back to the one under it
    $('finder').insertAdjacentHTML('beforebegin', '<section id="' + id + '" class="sheet ' + (cls || '') + ' hidden" aria-label="' + label + '">' + html + '</section>');
    $(id).querySelector('[data-back]').onclick = () => goBack(); $(id).querySelector('[data-close]').onclick = () => (small ? goBack() : closeAll());
  }
  sheet('paint', 'Paint a page', head('Paint a page') +
    '<div class="pt-bar" id="ptTools">' + tb('line', 'Line', 'M4 19C8 5 14 19 20 5') + tb('shade', 'Shade', 'M5 9l4-4M5 15 15 5M7 19 19 7M13 19l6-6') + tb('sym', 'Symbol *', 'M12 5v14M6 8.5l12 7M18 8.5 6 15.5') + tb('erase', 'Eraser', 'M8 19h11M5 14l8-8 5 5-8 8H9z') + tb('type', 'Type', 'M5 7V5h14v2M12 5v14M9 19h6') + '</div>' +
    '<div class="pt-bar"><button type="button" id="ptSize" aria-label="Brush size"></button><button type="button" id="ptUndo">Undo</button><button type="button" id="ptRedo">Redo</button><button type="button" id="ptClear">Clear</button><button type="button" id="ptFit">See all</button></div>' +
    '<div class="pt-bar"><button type="button" id="ptPages">Size 1x1</button><button type="button" id="ptPaste">Paste</button><button type="button" id="ptPhoto">Photo</button><button type="button" id="ptLines" aria-pressed="true">Page lines</button></div>' +
    '<div id="ptNote" class="hidden" role="status"></div><div id="ptBox">' + /*@dev*/ '<button type="button" id="ptSample" class="hidden">Sample</button>' + /*@/dev*/ '</div>' +
    '<textarea id="ptKeys" rows="1" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="Type here"></textarea>' +
    '<div class="pt-bar" id="ptFind"><label><span>Page</span><input id="ptPage" type="number" inputmode="numeric" min="1" max="410" value="1"></label><label><span>Other pages</span><select id="ptRest"><option value="page">noise</option><option value="blank">blank</option></select></label><button type="button" class="pri" id="ptGo">Find this book</button><button type="button" id="ptGal" class="hidden">To the gallery</button></div>' +
    '<div class="pt-bar hidden" id="ptPlaceBar"><button type="button" id="ptNo">Cancel</button><button type="button" id="ptShrink">Shrink to one page</button><button type="button" class="pri" id="ptPut">Place it here</button></div>');
  sheet('paintSym', 'Choose a symbol', head('Brush symbol') + '<div class="sh-body"><div id="ptSyms"></div></div>', 'half', true);
  sheet('paintOut', 'Your book', head('Your book') + '<div class="sh-body" id="ptOut"></div>');

  // ---------- short messages: in the panel's own head, in the title's place, so they hide neither tools nor drawing ----------
  let hushT = 0;
  function say(msg, ms) { const h = $('paint').querySelector('h2'); clearTimeout(hushT); h.textContent = msg; h.classList.add('pt-say'); hushT = setTimeout(hush, ms || 3000); }
  function hush() { clearTimeout(hushT); const h = $('paint').querySelector('h2'); h.textContent = 'Paint a page'; h.classList.remove('pt-say'); }
  $('paint').querySelector('h2').setAttribute('role', 'status');

  // ---------- painting on the drawing ----------
  let cursor = null, typing = null, place = null, grab = null;
  view = makeView($('ptBox'), () => D, {
    before: match,
    down: p => {
      if (place) { grab = { x: p.x, y: p.y, gx: place.gx, gy: place.gy }; return; }
      if (tool === 'type') { const gx = Math.floor(p.x / CW), gy = Math.floor(p.y / CH); if (gx >= 0 && gy >= 0 && gx < D.nx * PC && gy < D.ny * PL) setTimeout(() => typeAt(gx, gy), 0); return; }
      cursor = p; begin(p.x, p.y); match(); view.over();
    },
    move: list => {
      if (place) { const p = list[list.length - 1]; if (grab) { place.gx = grab.gx + Math.round((p.x - grab.x) / CW); place.gy = grab.gy + Math.round((p.y - grab.y) / CH); view.over(); } return; }
      if (!stroke) return; for (const p of list) { extend(p.x, p.y); cursor = p; } match(); view.over();
    },
    up: () => { grab = null; if (stroke) end(); },
    cancel: () => { grab = null; if (!stroke) return; if (performance.now() - stroke.at < 300 || stroke.len < 30) cancel(); else end(); },
    hover: p => { cursor = p; view.over(); },
    over: (g, V) => {
      if (place) return drawPlace(g, V);
      if (tool === 'type' && typing) { g.fillStyle = 'rgba(110,26,28,.3)'; g.fillRect(V.x + typing.gx * CW * V.k, V.y + typing.gy * CH * V.k, Math.max(2, CW * V.k), Math.max(4, CH * V.k)); }
      else if (cursor && SIZES[tool][size]) { g.strokeStyle = 'rgba(110,26,28,.6)'; g.lineWidth = 1; g.beginPath(); g.arc(V.x + cursor.x * V.k, V.y + cursor.y * V.k, Math.max(3, SIZES[tool][size] * V.k), 0, 7); g.stroke(); }
    }
  });
  function resized() {
    $('ptPages').textContent = 'Size ' + D.nx + 'x' + D.ny; const n = D.nx * D.ny, max = n === 1 ? BM.PAGES : BM.PAGES - n; $('ptPage').max = max; if (+$('ptPage').value > max) $('ptPage').value = 1;
    $('ptPage').previousSibling.textContent = n === 1 ? 'Page' : 'Cover page';
    if (typing && (typing.gx >= D.nx * PC || typing.gy >= D.ny * PL)) typing = null; view.all(); galShow();
  }
  // a new size; what is drawn stays where it is (pages outside a smaller size are kept and come back with a bigger one)
  function setSize(nx, ny) { if (stroke) end(); nx = Math.max(1, Math.round(nx) || 1); ny = Math.max(1, Math.round(ny) || 1); if (nx * ny > MAXPAGES) return false; D.nx = nx; D.ny = ny; view.fit = true; resized(); touched = true; later(); return true; }

  // ---------- a block to be placed: dragged by hand, then merged with the drawing. Its spaces leave what is there ----------
  let blockImg = null;
  function drawPlace(g, V) {
    const x = V.x + place.gx * CW * V.k, y = V.y + place.gy * CH * V.k, cw = CW * V.k, ch = CH * V.k, W = V.cv.clientWidth, H = V.cv.clientHeight, dpr = window.devicePixelRatio || 1;
    g.fillStyle = 'rgba(232,203,147,.35)'; g.fillRect(x, y, place.w * cw, place.h * ch);
    if (cw * dpr >= 4) { const aw = Math.max(4, Math.min(32, Math.ceil(cw * dpr))), a = atlas(aw); for (let r = Math.max(0, Math.floor(-y / ch)); r < Math.min(place.h, Math.ceil((H - y) / ch)); r++) for (let c = Math.max(0, Math.floor(-x / cw)); c < Math.min(place.w, Math.ceil((W - x) / cw)); c++) { const q = place.chars[r * place.w + c]; if (q !== 32) g.drawImage(a, (q - 32) * aw, 0, aw, aw * 2, x + c * cw, y + r * ch, cw, ch); } }
    else { if (!blockImg || blockImg.p !== place) { const c = document.createElement('canvas'); c.width = place.w; c.height = place.h; const cx = keptPen(c), d = cx.createImageData(place.w, place.h); place.chars.forEach((q, i) => { d.data.set([35, 27, 19, dens[q - 32]], i * 4); }); cx.putImageData(d, 0, 0); blockImg = { p: place, c }; } g.drawImage(blockImg.c, x, y, place.w * cw, place.h * ch); }
    g.strokeStyle = 'rgba(110,26,28,.9)'; g.lineWidth = 2; g.setLineDash([5, 4]); g.strokeRect(x, y, place.w * cw, place.h * ch); g.setLineDash([]);
  }
  const placing = on => { $('ptPlaceBar').classList.toggle('hidden', !on); $('ptFind').classList.toggle('hidden', on); $('ptNote').classList.toggle('hidden', !on); };
  // a block of characters { w, h, chars }: the drawing grows to the pages it needs, and the block stands in its middle
  function offer(block, note, shrink) {
    if (stroke) end(); unplace(); const old = [D.nx, D.ny], bx = Math.max(1, Math.ceil(block.w / PC)), by = Math.max(1, Math.ceil(block.h / PL));
    const nx = isBlank(D) && (bx > D.nx || by > D.ny) ? bx : Math.max(D.nx, bx), ny = isBlank(D) && (bx > D.nx || by > D.ny) ? by : Math.max(D.ny, by);
    if (nx * ny > MAXPAGES) return false; D.nx = nx; D.ny = ny;
    place = Object.assign({ gx: Math.max(0, (nx * PC - block.w) >> 1), gy: Math.max(0, (ny * PL - block.h) >> 1), old, shrink }, block);
    view.fit = true; resized(); placing(true); $('ptNote').textContent = note || 'Drag it to its place.'; $('ptShrink').classList.toggle('hidden', !shrink); return true;
  }
  function unplace() { if (!place) return; [D.nx, D.ny] = place.old; place = null; placing(false); view.fit = true; resized(); }
  function commit() {
    const p = place; if (!p) return; place = null; placing(false); const keys = [], nx = D.nx, ny = D.ny; [D.nx, D.ny] = p.old;
    for (let py = Math.max(0, Math.floor(p.gy / PL)); py <= Math.floor((p.gy + p.h - 1) / PL) && py < ny; py++) for (let px = Math.max(0, Math.floor(p.gx / PC)); px <= Math.floor((p.gx + p.w - 1) / PC) && px < nx; px++) keys.push(pkey(px, py));
    bulk(keys, () => { D.nx = nx; D.ny = ny; for (let r = 0; r < p.h; r++) for (let c = 0; c < p.w; c++) { const q = p.chars[r * p.w + c], gx = p.gx + c, gy = p.gy + r; if (q !== 32 && gx >= 0 && gy >= 0 && gx < nx * PC && gy < ny * PL) lockAt(gx, gy, q); } });
  }
  $('ptPut').onclick = commit; $('ptNo').onclick = unplace; $('ptShrink').onclick = () => { const f = place && place.shrink; if (!f) return; unplace(); offer(f(), 'Shrunk to one page. Drag it to its place.'); };

  // ---------- typing at a place ----------
  function typeAt(gx, gy) { typing = { gx: Math.max(0, Math.min(D.nx * PC - 1, gx)), gy: Math.max(0, Math.min(D.ny * PL - 1, gy)) }; const k = $('ptKeys'); k.value = ' '; k.focus({ preventScroll: true }); try { k.setSelectionRange(1, 1); } catch (e) { } view.over(); }
  function type(codes) { // codes: characters, or 10 for a new line; one step for undo
    if (stroke) end(); const S = { before: new Map() }, x0 = typing.gx; let { gx, gy } = typing;
    for (const q of codes) {
      if (q === 10) { gy = Math.min(D.ny * PL - 1, gy + 1); gx = x0; continue; }
      const t = tileAt(D, gx, gy, true), i = local(gx, gy), k = gy * 32768 + gx; touch(S, k, t, i); if (t.line) t.line.fill(0, i * CH, i * CH + CH); t.lock[i] = q === 32 ? 0 : q; t.tone[i] = q === 32 ? 0 : toneOfChar(q); dirty.add(k); gx = Math.min(D.nx * PC - 1, gx + 1);
    }
    match(); record(S.before); typing = { gx, gy }; view.over();
  }
  function typeBack() { if (!typing || typing.gx <= 0) return; typing.gx--; const at = Object.assign({}, typing); type([32]); typing = at; view.over(); }
  $('ptKeys').addEventListener('input', () => { const k = $('ptKeys'), v = k.value; if (!typing) return; if (!v.length) typeBack(); else type([...BM.cleanText(v.startsWith(' ') ? v.slice(1) : v).text].map(c => c.charCodeAt(0))); k.value = ' '; try { k.setSelectionRange(1, 1); } catch (e) { } });
  $('ptKeys').addEventListener('keydown', e => { if (!typing) return; const s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (s) { e.preventDefault(); typeAt(typing.gx + s[0], typing.gy + s[1]); } });

  // ---------- the buttons ----------
  const names = ['Small', 'Medium', 'Big'];
  function buttons() {
    $('ptTools').querySelectorAll('[data-t]').forEach(b => { b.classList.toggle('on', b.dataset.t === tool); b.setAttribute('aria-pressed', b.dataset.t === tool); });
    $('ptTools').querySelector('[data-t="sym"] span').textContent = 'Symbol ' + String.fromCharCode(symbol);
    $('ptSize').innerHTML = '<i style="width:' + (5 + size * 6) + 'px;height:' + (5 + size * 6) + 'px"></i>' + names[size]; $('ptSize').disabled = tool === 'type';
    $('ptUndo').disabled = !undoS.length; $('ptRedo').disabled = !redoS.length; galShow();
  }
  function pick(t) { if (stroke) end(); hush(); tool = t; if (t !== 'type') { typing = null; $('ptKeys').blur(); } buttons(); view.over(); }
  $('ptTools').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; const t = b.dataset.t; if (t === 'sym') { pick(t); openSheet('paintSym'); return; } pick(t); if (t === 'type') { say('Tap a place on the page, then type.'); typeAt(typing ? typing.gx : 0, typing ? typing.gy : 0); } };
  $('ptSyms').innerHTML = Array.from({ length: 94 }, (_, i) => '<button type="button" data-c="' + (33 + i) + '">' + esc(String.fromCharCode(33 + i)) + '</button>').join('');
  $('ptSyms').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; symbol = +b.dataset.c; buttons(); goBack(); };
  $('ptSize').onclick = () => { size = (size + 1) % 3; buttons(); view.over(); };
  $('ptUndo').onclick = () => { unplace(); undo(); }; $('ptRedo').onclick = () => { unplace(); redo(); };
  $('ptClear').onclick = () => { // a clean start: one empty page, and the photo screen forgets its photo
    unplace(); if (window.BabelPaint.forgetPhoto) window.BabelPaint.forgetPhoto(); if (!D.tiles.size && D.nx * D.ny === 1) return; bulk([...D.tiles.keys()], list => { list.forEach(k => D.tiles.delete(k)); D.nx = D.ny = 1; }); view.refit(); say('Cleared. Undo brings it back.'); };
  $('ptFit').onclick = () => view.refit();
  $('ptLines').onclick = () => { view.lines = !view.lines; $('ptLines').setAttribute('aria-pressed', view.lines); $('ptLines').textContent = view.lines ? 'Page lines' : 'No page lines'; view.over(); };
  $('ptPage').onchange = $('ptRest').onchange = () => { $('ptPage').value = pageNo() + 1; touched = true; later(); };
  addEventListener('keydown', e => {
    if (navStack[navStack.length - 1] !== 'paint' || !(e.ctrlKey || e.metaKey)) return; const k = e.key.toLowerCase();
    if (k === 'z' || k === 'y') { e.preventDefault(); e.stopPropagation(); unplace(); if (k === 'y' || e.shiftKey) redo(); else undo(); }
  }, true);

  // ---------- the size ----------
  const PRESETS = [1, 2, 3, 5, 9, 20];
  const letters = (nx, ny) => BM.fmtInt(nx * PC) + ' x ' + BM.fmtInt(ny * PL);
  sheet('paintSize', 'Size of the drawing', head('Size') + '<div class="sh-body"><p class="small" style="margin-top:0">How many pages the drawing takes, across and down. More pages give finer detail. What is drawn stays where it is.</p>' +
    '<div id="ptPresets">' + PRESETS.map(n => '<button type="button" data-n="' + n + '"><b>' + n + 'x' + n + '</b><span>' + letters(n, n) + ' letters</span></button>').join('') + '</div>' +
    '<div class="pt-bar" id="ptFree"><label><span>Across</span><input id="ptNx" type="number" inputmode="numeric" min="1" max="' + MAXPAGES + '"></label><label><span>Down</span><input id="ptNy" type="number" inputmode="numeric" min="1" max="' + MAXPAGES + '"></label><button type="button" class="pri" id="ptSizeGo">Use this size</button></div>' +
    '<p class="small" id="ptSizeSays" role="status"></p><label class="f">Title on the cover (may be left empty)<input id="ptTitle" maxlength="80" autocomplete="off"></label>' +
    '<p class="small">One book holds at most ' + MAXPAGES + ' pages of picture, because one page is the cover. The cover says how to lay the pages, so anyone who has the book can put the picture together.</p></div>', 'half', true);
  // what a size costs: measured on a slowed test browser, so a real phone may differ
  function weight(nx, ny) {
    const n = nx * ny, shades = Math.max(nx, ny) > 12 ? ' In the saved picture the letters are too small to read.' : '';
    return (n > 100 ? ' Very large: long strokes drawn zoomed out can lag on a phone. Drawing zoomed in, photos and finding the book stay quick.' : '') + shades;
  }
  function says() {
    const nx = Math.round(+$('ptNx').value), ny = Math.round(+$('ptNy').value), good = nx >= 1 && ny >= 1 && nx * ny <= MAXPAGES; $('ptSizeGo').disabled = !good;
    $('ptSizeSays').textContent = good ? nx + ' x ' + ny + ' pages: ' + letters(nx, ny) + ' letters.' + weight(nx, ny) : nx >= 1 && ny >= 1 ? nx + ' x ' + ny + ' is ' + BM.fmtInt(nx * ny) + ' pages: more than one book holds (' + MAXPAGES + ' and the cover).' : 'Type how many pages across and down.';
  }
  function choose(nx, ny) { unplace(); if (setSize(nx, ny)) goBack(); }
  $('ptPages').onclick = () => { $('ptNx').value = D.nx; $('ptNy').value = D.ny; $('ptTitle').value = title; $('ptPresets').querySelectorAll('button').forEach(b => b.classList.toggle('on', D.nx === D.ny && +b.dataset.n === D.nx)); says(); openSheet('paintSize'); };
  $('ptPresets').onclick = e => { const b = e.target.closest('[data-n]'); if (b) choose(+b.dataset.n, +b.dataset.n); };
  $('ptNx').oninput = $('ptNy').oninput = says; $('ptSizeGo').onclick = () => choose(+$('ptNx').value, +$('ptNy').value);
  $('ptTitle').oninput = () => { title = $('ptTitle').value; touched = true; later(); };

  // ---------- the cover, and the whole picture of a book that has one ----------
  function cover(nx, ny, name) {
    const lines = [BM.cleanText(String(name || '')).text.replace(/\s+/g, ' ').trim().slice(0, PC), '', COVER_HEAD + nx + ' across, ' + ny + ' down, starting on the next page.', '',
      'Each page is one piece of the picture, ' + PC + ' letters wide and ' + PL + ' lines high.', 'Lay the pages in reading order: ' + nx + ' in the top row from left to right,', 'then the next ' + nx + ' under them, and so on for ' + ny + (ny > 1 ? ' rows.' : ' row.')];
    return Array.from({ length: PL }, (_, i) => (lines[i] || '').padEnd(PC)).join('');
  }
  let shownBook = null, shown = null, wholeView = null, wholeFlat = null, shownName = '';
  sheet('paintWhole', 'Whole picture', head('Whole picture') + '<div id="ptWholeBox"></div><div class="pt-bar"><button type="button" id="ptWFit">See all</button><button type="button" id="ptWLines" aria-pressed="true">Page lines</button><button type="button" id="ptWPng">Save as picture</button><button type="button" id="ptWCopy">Copy as text</button><button type="button" id="ptWGal">To the gallery</button></div><div id="ptWSaved"></div>');
  async function whole(s, name, book) { // book: where its cover stands, for the gallery
    shownBook = book || null; $('ptWGal').classList.toggle('hidden', !book); shown = s; shownName = name || ''; openSheet('paintWhole'); $('paintWhole').querySelector('h2').textContent = shownName || 'Whole picture'; $('ptWSaved').innerHTML = '';
    await window.FONTS_READY; glyphs();
    wholeFlat = BabelLetters.flat(s); if (!wholeView) wholeView = BabelLetters.view($('ptWholeBox'), () => wholeFlat, { tap: p => { if (wholeView.fit) wholeView.zoom(Math.max(4 / wholeView.k / 8, 2.5), p.x, p.y); else wholeView.refit(); } });   // the letters themselves, as in the Whole book view
    wholeView.refit();
  }
  $('ptWFit').onclick = () => wholeView.refit();
  $('ptWLines').onclick = () => { wholeView.lines = !wholeView.lines; $('ptWLines').setAttribute('aria-pressed', wholeView.lines); $('ptWLines').textContent = wholeView.lines ? 'Page lines' : 'No page lines'; wholeView.over(); };
  $('ptWPng').onclick = () => picture(shown, 'babel-picture', $('ptWSaved')); $('ptWCopy').onclick = () => copyText(rowsOf(shown).join('\n'), 'Picture');
  function fromBook(content, c) { // the pages after the cover, laid row by row
    const s = surface(c.nx, c.ny);
    for (let i = 0; i < c.nx * c.ny; i++) {
      const at = (c.page + 1 + i) * PN, t = newTile(); let ink = false;
      for (let j = 0; j < PN; j++) { t.chars[j] = content[at + j] + 32; if (content[at + j]) ink = true; }
      if (ink) s.tiles.set(pkey(i % c.nx, i / c.nx | 0), t);
    }
    return s;
  }
  const wholeDoor = document.createElement('button'); wholeDoor.type = 'button'; wholeDoor.id = 'rWhole'; wholeDoor.className = 'hidden'; $('why').before(wholeDoor);
  function look(b) {
    const c = b && !b.fb && b.content ? paintCoverIn(b.content) : null; wholeDoor.classList.toggle('hidden', !c); if (!c) return;
    wholeDoor.textContent = 'Whole picture (' + c.nx + ' x ' + c.ny + ' pages)'; wholeDoor.onclick = () => whole(fromBook(b.content, c), c.title, () => coverBook(b, c));
  }

  // ---------- finding the book ----------
  const pageNo = () => { const n = D.nx * D.ny; return Math.max(1, Math.min(n === 1 ? BM.PAGES : BM.PAGES - n, Math.round(+$('ptPage').value) || 1)) - 1; };
  let found = null, finding = false;
  async function locate(cut) { // -> the book that holds the drawing as it is now (also in found), or null. cut: a smaller size from the top left
    if (finding) return null; unplace(); if (stroke) end(); match();
    if (isBlank(D)) { say('Draw something first.'); return null; }
    const [nx, ny] = cut || [D.nx, D.ny], n = nx * ny, page = pageNo(), rest = $('ptRest').value, start = page * PN, sd = nextSeed(); $('ptPage').value = page + 1;
    const parts = []; if (n > 1) parts.push(cover(nx, ny, title)); for (let py = 0; py < ny; py++) for (let px = 0; px < nx; px++) parts.push(pageText(D, px, py)); const t = parts.join('');
    const snapshot = surface(nx, ny); for (const [k, tl] of D.tiles) snapshot.tiles.set(k, copyTile(tl));
    finding = true; let r; const t0 = performance.now();
    try { r = await withWork(n > 1 ? 'Finding your picture\u2026' : 'Finding your page\u2026', async prog => { await workerUp; return call('find', { text: t, start, mode: 'unbroken', surround: rest, seed: sd }, m => prog(m.progress)); }, 120000); }
    catch (e) { if (!e.cancelled) toast('It could not be found: ' + e.message, 4000); return null; } finally { finding = false; }
    stats.find = performance.now() - t0;
    const c = r.vols[0].coords; c.floor = BM.sNorm(c.floor); c.seg = BM.sNorm(c.seg);
    const recipe = { b: { k: 'f', t, st: start, md: 'unbroken', fl: rest, sd, v: 0 }, df: 0, ds: 0 }, long = t.length > MAXSTORE;   // too long for the small storage: the place itself is kept instead
    c.r = long ? placeRecipe(c.floor, c.seg) : recipe;
    found = { c, page, pages: n, text: t, rest, recipe: c.r, content: r.content, why: r.why, surf: snapshot, sd, long };
    return found;
  }
  async function find() {
    if (!await locate()) return;
    const { c, page, pages: n, rest, long } = found, others = Math.floor((BM.N - found.text.length) * BM.LOG10_95), where = n > 1 ? `the cover on page ${page + 1} and your picture on pages ${page + 2} to ${page + 1 + n}` : `your drawing on page ${page + 1}`;
    $('ptOut').innerHTML = `<div class="card"><div class="big">Found</div><p>Countless books have exactly ${where}: about 10<sup>${BM.fmtInt(others)}</sup> of them. This is one of them. Its other pages are ${rest === 'blank' ? 'blank' : 'noise'}.</p>
      <div>Floor ${numLink(c.floor, 'Floor')}<br>Segment ${numLink(c.seg, 'Segment')}</div><div>${esc(placeLine(c).replace(/ · /g, ', '))}, page ${page + 1}<br>Book number ${bookNumHTML(c)}</div>
      <button type="button" class="pri wide" id="ptOpen">Open at page ${page + 1}</button>
      ${n > 1 ? '<button type="button" class="wide" id="ptWhole">Whole picture</button>' : ''}
      <div class="row two"><button type="button" id="ptWalk">Walk to it</button><button type="button" id="ptShare">Share</button></div>
      <button type="button" class="wide" id="ptOutGal">To the gallery</button>
      <div class="row two"><button type="button" id="ptPng">Save as picture</button><button type="button" id="ptCopy">Copy as text</button></div><div id="ptSaved"></div></div>`;
    $('ptOutGal').onclick = () => $('ptGal').click();
    $('ptOpen').onclick = () => openBookAt(found.c, { content: found.content, why: found.why, page: found.page, recipe: found.recipe });
    if (n > 1) $('ptWhole').onclick = () => whole(found.surf, title, asBook);
    $('ptWalk').onclick = () => { if (!FP.ready) { toast('One moment, the library is still being built.'); return; } standBefore(found.c, n > 1 ? 'Your picture' : 'Your book'); };
    $('ptShare').onclick = share; $('ptPng').onclick = () => picture(found.surf, 'babel-page-' + (found.page + 1), $('ptSaved')); $('ptCopy').onclick = () => copyText(rowsOf(found.surf).join('\n'), found.pages > 1 ? 'Picture' : 'Page ' + (found.page + 1));
    openSheet('paintOut'); $('ptOut').scrollTop = 0; recEvent('paint', { page, pages: n });
  }
  $('ptGo').onclick = find;
  function asBook() { // the found book as the sharing wants it
    let recipe = found.recipe;
    if (found.long) { recipe = { b: { k: 'f', t: '', big: true, st: found.page * PN, md: 'unbroken', fl: found.rest, sd: found.sd, v: 0 }, df: 0, ds: 0 }; if (typeof longText !== 'undefined') longText = { sd: found.sd, t: found.text }; }
    return { c: found.c, page: found.page, runs: [], content: found.content, recipe };
  }
  async function share() {
    const b = asBook();
    if (window.BabelShare && typeof shareBook === 'function') { await shareBook(b); return; }
    try { const s = await codeOf(refOf(b)); if (await copyText(s, 'Place', () => ask({ head: 'Copy this code', text: 'Copying is blocked here. Hold a finger on the code, choose all of it and copy it.', value: s, yes: 'Done' }))) toast('Place copied: ' + s.length + ' letters. Whoever gets them can paste them under Map, Type numbers.', 4500); }
    catch (e) { toast(found.long ? 'A picture this large is too long for a code. Its number can still be copied.' : e.message || 'No code could be made.', 5000); }
  }
  // ---------- the gallery: only the letters and where their book stands are sent. A photo or GIF they were made from never does ----------
  const GAL_MAX = 400, HANG_MAX = 100;   // pages: the store's limit, and what the device's small storage can keep
  sheet('paintGal', 'How it hangs', head('How it hangs') + '<div class="sh-body"><div id="pgPic"></div><div id="hvBox" class="hidden"></div><div id="pgFields"><label class="f">Title<input id="pgTitle" maxlength="40" autocomplete="off"></label><label class="f">Your name (or nothing)<input id="pgName" maxlength="16" autocomplete="off"></label></div><p id="pgMsg" role="status"></p><button type="button" class="pri wide hidden" id="pgFix"></button><button type="button" class="wide hidden" id="hvGo">See it on the wall</button><div class="pgGo"><button type="button" id="pgBack">Back</button><button type="button" class="pri" id="pgSend"></button></div><p id="pgWhat"></p></div>', '', true);
  const galUp = () => !!wallStore() && shareStoreUp();
  // what goes to the gallery: the drawing without the empty pages on its right and at its bottom
  function galCut() {
    let nx = 1, ny = 1; for (const [k, t] of D.tiles) { const x = k & 511, y = k >> 9; if (x < D.nx && y < D.ny && t.chars.some(c => c !== 32)) { nx = Math.max(nx, x + 1); ny = Math.max(ny, y + 1); } }
    const s = surface(nx, ny); for (const [k, t] of D.tiles) s.tiles.set(k, copyTile(t)); return s;
  }
  // the store's own rules for a title, a name and a code (servers/share/worker.js: cleanText, cleanCode)
  const galText = (v, max) => { const t = v.normalize('NFKC').replace(/\s+/g, ' ').replace(/[\p{C}\u115f\u1160\u3164\uffa0]/gu, '').replace(/(\p{M}{2})\p{M}+/gu, '$1').trim(); return v.length > max * 4 || [...t].length > max || /:\/\/|www\.|https?:|mailto:|@|[\p{L}\p{N}-]\.\p{L}{2,}|\d{1,3}(\.\d{1,3}){3}/iu.test(t) ? null : t; };
  const galCode = v => { const c = String(v).replace(/[\s\-_.\u2010-\u2015\u2212]+/g, '').toUpperCase(); return v.length <= 300 && /^(~[2-9A-HJKMNP-Z]{7,32}(~[2-9A-HJKMNP-Z]{0,160})?|[2-9A-HJKMNP-Z]{3,200})$/.test(c); };
  const galField = f => f === 'title' ? 'The gallery did not take the title. Use at most 40 letters, and no link or e-mail address (a dot between two words counts as one).'
    : f === 'painter' ? 'The gallery did not take the name. Use at most 16 letters, and no link or e-mail address (a dot between two words counts as one).'
    : f === 'code' ? 'The place of this book cannot be written down, so the gallery cannot take it.'
    : f === 'across' || f === 'down' ? 'The drawing has too many pages: the gallery takes at most ' + GAL_MAX + '.'
    : 'Something went wrong with the small picture (' + String(f || 'unknown').slice(0, 20) + ').';
  const GAL_SAYS = { origin: 'The gallery takes pictures only from the public web page.', slow_down: 'That is enough for today: five pictures a day. Try again tomorrow.', full: 'The gallery is full for today. Try again tomorrow.', busy: 'The gallery is busy. Try again in a moment.', setup: 'The gallery is not set up yet.' };
  // what the sheet sends: { title, el() (its picture, where nothing can be set), pic, build (hang.js), max (pages), what, across, down, limit: null | { msg, label, fix() }, hang() -> the frame's fields and small picture,
  // local(hang) -> kept on this device, code() -> the book's line, or null when it was not found; extra() -> further fields (a GIF's moving picture) }
  let gal = null, galTurn = 0, galFrom = null;
  function galOpen(src) {
    if (galFrom && galFrom.change && !src.change) for (const k of ['change', 'old', 'painter', 'at']) src[k] = galFrom[k];   // made smaller while it was being changed: it still takes the old one's place
    gal = src; galTurn++; const up = galUp() && !src.here; $('pgPic').innerHTML = '';
    $('pgTitle').value = String(src.title || 'Untitled').slice(0, 40); $('pgName').value = src.painter != null ? src.painter : LS.get('painter', ''); $('pgWhat').textContent = (src.change === 'shared' ? 'It takes the place of the old one, on everybody\u2019s wall. ' : '') + src.what;
    src.send = src.change ? 'Hang it like this' : up ? 'Hang it' : 'Hang it in my lobby'; $('pgSend').textContent = src.limit ? src.limit.label : src.send; $('pgSend').classList.remove('hidden'); $('pgSend').disabled = false; $('pgMsg').textContent = src.limit ? src.limit.msg : ''; galFix(null);   // what does not fit is made to fit by the same one press
    if (navStack[navStack.length - 1] !== 'paintGal') openSheet('paintGal'); $('paintGal').querySelector('.sh-body').scrollTop = 0; hangOpen(src);
  }
  // said before anything is pressed: a GIF that will not fit the gallery whole. Worked out here, nothing is sent
  async function galKnow() {
    const src = gal, turn = galTurn, ver = HV.ver; if (!HV.on || HV.sending || src !== HV.src || !src.pic || src.pic.n < 2 || !galUp() || src.here) return;
    const out = await hangFinal(src, () => { }).catch(() => null); if (!out || turn !== galTurn || ver !== HV.ver || HV.sending || !HV.on) return;
    const was = HV.known && HV.known.L; HV.known = { src, ver, L: out.limit }; if (out.limit) { $('pgSend').textContent = out.limit.label; $('pgMsg').textContent = out.limit.msg; } else if (was && $('pgMsg').textContent === was.msg) { $('pgMsg').textContent = ''; $('pgSend').textContent = src.send; }
  }
  function galFix(label, act, quiet) { // quiet: no word that something is being changed
    const b = $('pgFix'); b.classList.toggle('hidden', !label); b.textContent = label || ''; b.onclick = act ? async () => { b.disabled = true; if (!quiet) $('pgMsg').textContent = 'Changing it\u2026'; galFrom = gal; try { await act(); } catch (e) { $('pgMsg').textContent = 'That did not work: ' + e.message + '.'; } galFrom = null; b.disabled = false; } : null; }
  // a picture that stands still: the surface s. book() -> what the sharing wants of the book that holds it, or null. o: { here (this device only), id (in the place of this one) }
  const surfaceOf = (chars, nx, ny) => { const s = surface(nx, ny); for (let i = 0; i < nx * ny; i++) { const t = newTile(), c = chars.subarray(i * PN, i * PN + PN); if (c.some(v => v !== 32)) { t.chars.set(c); s.tiles.set(pkey(i % nx, i / nx | 0), t); } } return s; };
  const bookOf = (s, name) => async () => { // the book with just these pages (a cover before them if there are several), blank after them
    const n = s.nx * s.ny, parts = n > 1 ? [cover(s.nx, s.ny, name)] : []; for (let py = 0; py < s.ny; py++) for (let px = 0; px < s.nx; px++) parts.push(pageText(s, px, py)); const t = parts.join(''); await workerUp;
    const r = await withWork(n > 1 ? 'Finding your picture\u2026' : 'Finding your page\u2026', prog => call('find', { text: t, start: 0, mode: 'unbroken', surround: 'blank', seed: 0 }, m => prog(m.progress)), 120000), v = r.vols[0], c = v.coords; c.floor = BM.sNorm(c.floor); c.seg = BM.sNorm(c.seg);
    const content = new Uint8Array(BM.N); for (let i = 0; i < t.length; i++) content[i] = t.charCodeAt(i) - 32; let recipe = { b: { k: 'f', t, st: 0, md: 'unbroken', fl: 'blank', sd: 0, v: 0 }, df: 0, ds: 0 }; c.r = t.length > MAXSTORE ? placeRecipe(c.floor, c.seg) : recipe;
    if (t.length > MAXSTORE) { recipe = { b: { k: 'f', t: '', big: true, st: 0, md: 'unbroken', fl: 'blank', sd: 0, v: 0 }, df: 0, ds: 0 }; if (typeof longText !== 'undefined') longText = { sd: 0, t }; } return { c, page: 0, runs: [], content, recipe };
  };
  function galWords(o) { const up = galUp() && !(o && o.here); return { up, max: up ? GAL_MAX : HANG_MAX, what: up ? 'It hangs in the lobby where everyone can see it. Sent are its letters and where their book stands; a photo you used stays here.' : galUp() ? 'It hangs in your own lobby, on this device: only you see it.' : 'This copy of the page cannot send to the shared gallery. It hangs in your own lobby, on this device: only you see it.' }; }
  function still(s, name, book, o) {
    o = o || {}; const { up, max, what } = galWords(o), size = s.nx * s.ny, rows = () => rowsOf(s), again = (chars, nx, ny) => { const q = surfaceOf(chars, nx, ny); return still(q, name, bookOf(q, name), o); };
    return {
      title: name, here: o.here, el: () => pictureCanvas(s).c, across: s.nx, down: s.ny, what, max,
      pic: { kind: 'letters', n: 1, nx: s.nx, ny: s.ny, at: (k, x, y) => charOf(s, x, y) - 32 }, build: async c => again(c.frames[0], c.gx, c.gy),
      limit: size > max ? { msg: up ? 'The gallery takes at most ' + GAL_MAX + ' pages; this one has ' + size + '.' : 'This device can keep at most ' + HANG_MAX + ' pages on its wall; this one has ' + size + '.', label: 'Hang it shrunk to one page', did: 'Shrunk to one page to fit.', fix: async () => { const cols = s.nx * PC, lines = s.ny * PL, chars = new Uint8Array(cols * lines); for (let y = 0; y < lines; y++) for (let x = 0; x < cols; x++) chars[y * cols + x] = charOf(s, x, y); const r = PT.shrink({ w: cols, h: lines, chars, changed: 0 }); galOpen(again(r.chars, 1, 1)); } } : null,
      hang() { const q = wallPreview((x, y) => charOf(s, x, y) - 32, s.nx, s.ny, this.style); return { across: s.nx, down: s.ny, width: q.width, height: q.height, preview: q.preview }; },
      local: async hang => { const id = o.id || 'me' + Date.now().toString(36); return wallHang(Object.assign({ rows: rows(), id }, hang)) && id; },
      code: async () => { const b = await book(); if (!b) return null; const p = await sharePlan(b); if (p.code) return p.code; try { return await shareStore(p); } catch (e) { if (!p.spare) throw e; return p.spare; } },
      extra: () => ({})
    };
  }
  // a photo, not letters yet: the letters come with the final cut (hang.js)
  function galSource(pic, name, o) { const { max, what } = galWords(o); return { title: name, here: o && o.here, pic, max, what, limit: null, build: async c => { const q = surfaceOf(c.frames[0], c.gx, c.gy); return still(q, name, bookOf(q, name), o); } }; }
  function galLetters(at, nx, ny, name, o) { const c = new Uint8Array(nx * ny * PN); for (let y = 0; y < ny * PL; y++) for (let x = 0; x < nx * PC; x++) c[((y / PL | 0) * nx + (x / PC | 0)) * PN + (y % PL) * PC + x % PC] = at(x, y) + 32; const s = surfaceOf(c, nx, ny); return still(s, name, bookOf(s, name), o); }   // out of a book that hangs
  const coverBook = async (b, c) => { if (!b.c && b.where) await b.where; return { c: b.c, page: c.page, runs: [], content: b.content, recipe: b.recipe }; };
  // a book that was kept: its whole picture where it has one, else the page it was kept at
  function galBook(got, name) {
    const cover = paintCoverIn(got.content), book = async () => ({ c: got.c, page: cover ? cover.page : got.page, runs: [], content: got.content, recipe: got.c.r });
    let s; if (cover) s = fromBook(got.content, cover); else { s = surface(1, 1); const t = newTile(), at = got.page * PN; for (let j = 0; j < PN; j++) t.chars[j] = got.content[at + j] + 32; s.tiles.set(pkey(0, 0), t); }
    galOpen(still(s, (cover && cover.title) || name, book));
  }
  $('ptGal').onclick = () => {
    commit(); if (stroke) end(); match(); if (isBlank(D)) { say('Draw something first.'); return; }
    const s = galCut(); galOpen(still(s, title, async () => await locate([s.nx, s.ny]) ? asBook() : null));
  };
  $('ptWGal').onclick = () => { if (shown && shownBook) galOpen(still(shown, shownName, shownBook)); };
  const galName = id => { if ($('paintGal').classList.contains('hv')) hvTab('plate'); $(id).focus({ preventScroll: true }); };   // what is wrong stands under this tab
  $('pgSend').onclick = async () => {
    const btn = $('pgSend'); let first = gal, turn = galTurn; const msg = t => { if (turn === galTurn) $('pgMsg').textContent = t; }; if (btn.disabled || !first) return;
    const name = $('pgTitle').value.replace(/\s+/g, ' ').trim(), painter = $('pgName').value.replace(/\s+/g, ' ').trim(), up = galUp() && !first.here; if (!name) { msg('Give it a title first.'); galName('pgTitle'); return; }
    if (up) { const t = galText(name, 40); if (t === '') { msg('Give it a title first.'); galName('pgTitle'); return; } if (t === null || galText(painter, 16) === null) { galName(t === null ? 'pgTitle' : 'pgName'); msg(galField(t === null ? 'title' : 'painter')); return; } }
    btn.disabled = true; hangBusy(true); galFix(null); msg('Getting it ready\u2026'); if (!first.change) LS.set('painter', painter); let done = false, id = '';
    try {
      let src, did = '';
      for (let i = 0; ; i++) {   // one press: what does not fit is made smaller here, and goes on
        let L = first.limit && (!first.pic || HV.on && HV.P.gx * HV.P.gy > first.max) ? first.limit : null;
        if (!L) { src = await hangFinal(first, msg); if (turn !== galTurn) return; L = src.limit; if (!L) break; }
        if (i >= 4) { msg(L.msg); return; }
        msg('Making it fit\u2026'); did = L.did || ''; const set = HV.on && Object.assign({}, HV.S); galFrom = first; try { await L.fix(); } finally { galFrom = null; }
        if (gal === first) { msg(L.msg); return; }   // nothing came of it
        first = gal; turn = galTurn; $('pgTitle').value = name; $('pgName').value = painter; if (set && HV.on) { Object.assign(HV.S, set); hvChanged(); } btn.disabled = true; hangBusy(true); msg('Getting it ready\u2026');
      }
      const was = LOB.on ? WALL.list[HV.i] : null;
      const hang = Object.assign({ title: name, painter }, src.hang());
      if (!up) {
        if (!(id = await src.local(hang))) throw new Error('it could not be kept on this device');
        msg('It hangs in your lobby\u2019s gallery now, on this device only.'); done = true; recEvent('use', 'hung');
      } else {
        const code = await src.code(); if (code == null) { msg('Not sent.'); return; }
        if (!galCode(code)) { msg(galField('code')); return; }
        msg('Sending\u2026'); const old = first.old, { status, j } = await hangSend(Object.assign({ code }, hang, src.extra()), wallStyleNo(src.style), old).catch(e => { throw Object.assign(e, { quiet: true }); });
        if (status !== 200) { msg(j.error === 'bad_field' ? galField(j.field) : old && j.error === 'slow_down' ? 'That is enough for today: ten changes a day. Try again tomorrow.' : HANGSAYS[j.error] || GAL_SAYS[j.error] || 'The gallery did not take it. Try again later.'); return; }
        if (!old && (j.status === 'shown' || j.status === 'waiting')) recEvent('use', 'hung');   // a change of one that hangs is not one more
        if (j.status === 'shown' || old) wallFresh(old && WALL.page); if (j.id && hangKeys.find(j.id) && j.mine) id = j.id;
        msg(j.status === 'refused' || j.status === 'hidden' ? 'This picture cannot hang here.' : j.mine === false && j.status === 'shown' ? hangKeys.find(j.id) ? 'This picture of yours hangs here already. Tap it to change how it hangs.' : 'Somebody hung this same picture before. It hangs once.' : old ? j.status === 'shown' ? 'It hangs like this now. Others see it within a minute.' : 'Sent. It is off the wall until the owner has looked at it. Then it hangs in its place again.' : j.status === 'shown' ? 'It hangs in the lobby now.' : 'Sent. It will hang in the lobby later.'); done = true;
      }
      if (id) await hangKeep(id); if (id && first.old && first.old.id !== id) IDB.del('gal-src-' + first.old.id); if (done && HV.wall && turn === galTurn) { const t = $('pgMsg').textContent + (did ? ' ' + did : ''); hvEnd({ was, stay: !!first.old }); closeAll(); toast(t, 3500); }   // he stands before it
    } catch (e) { msg(e.quiet ? 'Not sent: the gallery does not answer. Try again; it will not hang twice.' : 'Not sent: ' + (e.message || 'something went wrong') + '.'); }
    finally { hangBusy(false); if (turn === galTurn) { btn.disabled = done; if (done && LOB.on) { btn.classList.add('hidden'); galFix('Back to the gallery', async () => closeAll(), true); } } }
  };
  // the drawing as a PNG: letters as large as a phone's memory allows (4,000 pixels a side at most)
  function pictureCanvas(s) {
    const cols = s.nx * PC, lines = s.ny * PL, cw = Math.max(1, Math.min(16, Math.floor(3900 / Math.max(cols, lines * 2)))), m = Math.min(48, cw * 3), c = document.createElement('canvas'); c.width = cw * cols + 2 * m; c.height = cw * 2 * lines + 2 * m; const x = c.getContext('2d'); x.fillStyle = '#fffcf4'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high';
    if (cw < 4) { const f = BabelLetters.flat(s); x.drawImage(BabelLetters.copy({ data: f.data, base: 32, first: 0, count: s.nx * s.ny, nx: s.nx, ny: s.ny, lead: 0, cw, ox: 0, oy: 0 }, cw * cols, cw * 2 * lines), m, m); return { c, cw }; }   // too small to be read: each still as dark as its ink
    const aw = cw, a = atlas(aw);
    for (let gy = 0; gy < lines; gy++) for (let gx = 0; gx < cols; gx++) { const q = charOf(s, gx, gy); if (q === 32) continue; x.drawImage(a, (q - 32) * aw, 0, aw, aw * 2, m + gx * cw, m + gy * cw * 2, cw, cw * 2); }
    return { c, cw };
  }
  async function picture(s, base, box) {
    const made = pictureCanvas(s), blob = await new Promise(r => made.c.toBlob(r, 'image/png')), name = base + '.png'; if (!blob) { toast('The picture could not be made.'); return; }
    const note = made.cw < 4 ? ' Reduced: the letters are too small to read.' : made.cw < 16 && s.nx * s.ny > 1 ? ' Reduced to what a phone can hold.' : '';
    let cap = null; if (window.claude && typeof window.claude.use === 'function') try { cap = await Promise.race([window.claude.use('downloads'), new Promise(r => setTimeout(r, 2000, null))]); } catch (e) { }
    if (cap) { try { await cap.save({ filename: name, data: blob }); toast('Saved.' + note); } catch (e) { toast('This app could not save it. Open the page in Chrome.', 4000); } return; }
    const old = box.querySelector('a'); if (old) URL.revokeObjectURL(old.href);
    const a = document.createElement('a'); a.className = 'save'; a.href = URL.createObjectURL(blob); a.download = name; a.textContent = 'Save ' + name + ' (' + made.c.width + ' x ' + made.c.height + ', ' + Math.round(blob.size / 1024) + ' KB)'; box.innerHTML = ''; box.appendChild(a); a.click(); toast('Look in your downloads.' + note);
  }

  // ---------- opening; the buttons that lead here ----------
  async function ready() { await Promise.all([window.FONTS_READY, load()]); glyphs(); }
  // for the gallery: its button is then the main one, on every screen of the painter
  function galGoal(on) { galWanted = on === true; for (const [yes, no] of [['ptGal', 'ptGo'], ['phGal', 'phUse'], ['gfGal', 'gfGo']]) if ($(yes)) { $(yes).classList.toggle('pri', galWanted); $(no).classList.toggle('pri', !galWanted); } galShow(); }
  async function open(forGallery) {
    galGoal(forGallery); openSheet('paint'); buttons(); view.queue(); await ready(); /*@dev*/ $('ptSample').classList.toggle('hidden', !devOn); /*@/dev*/ view.all();
    if (PT.opened) PT.opened();
  }
  const door = (id, html) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = 'paintDoor'; b.innerHTML = html; b.onclick = open; return b; };
  $('finder').querySelector('.sh-body').prepend(door('fPaint', '<b>Paint a page</b><span>Draw, paste a text drawing or use a photo; find the book that holds it.</span>'));
  $('mPaint').onclick = $('fPaint').onclick;

  Object.assign(PT, {
    C, sheet, head, open, ready, makeView, surface, setChar, charOf, rowsOf, pageText, isBlank, pkey, offer, commit, unplace, bulk, lockAt, find, picture, setSize, wipe, glyphs, say, cover, whole, look, MAXPAGES, stats, view, galShow: galOpen, galBook, galUp, galFix, galKnow, galSource, galLetters
  });
  Object.defineProperties(PT, Object.getOwnPropertyDescriptors({   // looked up each time (Object.assign would copy what they are now: the sheet from before the kept drawing was read)
    get D() { return D; }, get title() { return title; }, set title(v) { title = String(v); touched = true; later(); }, get raw() { glyphs(); return raw; }, get dens() { return dens; }, get place() { return place; }, get found() { return found; }
  }));
  window.BabelPaint = {
    open, find, stats, view, undo, redo, pick, setSize, saved: () => save(), text: () => rowsOf(D).join(''), rows: () => rowsOf(D).join('\n'),
    get ready() { return !!big; }, get found() { return found; }, get tool() { return tool; }, get size() { return [D.nx, D.ny]; }, get ramp() { return String.fromCharCode(...shadeRamp); },
    get bytes() { let n = 0; for (const t of D.tiles.values()) n += 3 * PN + (t.line ? PN * CH : 0) + (t.img ? PN * 4 : 0); return { pages: D.tiles.size, tiles: n, undo: undoBytes }; }
  };

  /*@dev*/
  // a drawing ready to search: a circle, a face, a shaded ball. Drawn with the same brushes as by hand, one step for undo
  const arc = (cx, cy, rx, ry, a0, a1) => Array.from({ length: 49 }, (_, i) => { const a = a0 + (a1 - a0) * i / 48; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
  $('ptSample').onclick = () => bulk([...D.tiles.keys(), ...Array.from({ length: D.nx * D.ny }, (_, i) => pkey(i % D.nx, i / D.nx | 0))], list => {
    list.forEach(k => D.tiles.delete(k)); const f = Math.min(D.nx, D.ny), ox = (D.nx - f) * 320, oy = (D.ny - f) * 320;
    const path = (t, s, pts) => { const q = pts.map(p => [ox + p[0] * f, oy + p[1] * f]); begin(q[0][0], q[0][1], t, s); q.slice(1).forEach(p => extend(p[0], p[1])); segment(stroke, stroke.mx, stroke.my, stroke.x, stroke.y); stroke = null; };
    path('line', 0, arc(150, 160, 120, 120, 0, 2 * Math.PI));
    path('line', 0, arc(470, 170, 130, 140, 0, 2 * Math.PI)); path('line', 1, arc(422, 128, 9, 14, 0, 2 * Math.PI)); path('line', 1, arc(518, 128, 9, 14, 0, 2 * Math.PI)); path('line', 0, arc(470, 190, 70, 64, 0.2 * Math.PI, 0.8 * Math.PI));
    path('line', 0, arc(320, 470, 140, 140, 0, 2 * Math.PI));
    // the ball: each pass of the shading brush is smaller and lies further from the light
    for (let k = 0; k < 5; k++) { const R = 112 - k * 17; for (let q = R; q > 0; q -= 30 / f) path('shade', 1, arc(320 + k * 13, 470 + k * 13, q, q, 0, 2 * Math.PI)); }
    match();
  });
  /*@/dev*/
}
