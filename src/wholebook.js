// =====================================================================
// The whole book as one picture: every page in a grid, `pagesAcross` wide, so that a drawing spread over many pages shows as one.
//   BabelWhole.render(bookText, pagesAcross, canvas, view) -> { view, ready(), done, cancel(), at(cssX, cssY) }
// bookText: the 1,312,000 letters (a string, or a Uint8Array of codes 0..94). view: { x, y, k, lead } in CSS px of the canvas: where the grid's top left
// lies, how wide one letter is (null or no k: the whole grid fitted in), and how many empty places come before page 1. A letter is twice as high as wide.
// Far out each letter is one dot, as dark as its ink; close up the letters themselves are drawn. All in slices of a few milliseconds; a new call drops the old.
// Uses nothing of the page but the two sizes of a book, so that other things can draw books with it.
// =====================================================================
const BabelWhole = (() => {
  const COLS = 80, LINES = 40, PAGE = COLS * LINES, PAGES = 410, SLICE = 6, LETTERS = 5.5;   // LETTERS: device pixels a letter must be wide to be drawn as one
  const INK = [35, 27, 19], PAPER = '#fffcf4';
  let dens = null, atlas = null, AW = 0, base = null, job = 0;
  const codeAt = (t, i) => typeof t === 'string' ? t.charCodeAt(i) - 32 : t[i];
  function glyphs(w) { // the 95 letters, once for each size; their ink, once
    if (atlas && AW === w) return; AW = w; atlas = document.createElement('canvas'); atlas.width = w * 95; atlas.height = w * 2; const g = atlas.getContext('2d', { willReadFrequently: !dens });
    g.font = w * 1.6 + 'px "Courier Prime",Courier,monospace'; g.fillStyle = `rgb(${INK})`; g.textAlign = 'center';
    for (let i = 1; i < 95; i++) { g.save(); g.beginPath(); g.rect(i * w, 0, w, w * 2); g.clip(); g.fillText(String.fromCharCode(32 + i), i * w + w / 2, w * 1.5); g.restore(); }
  }
  function ink() {
    if (dens) return; AW = 0; glyphs(16); const d = atlas.getContext('2d').getImageData(0, 0, atlas.width, atlas.height).data, sum = new Float64Array(95); let max = 1;
    for (let y = 0; y < 32; y++) for (let x = 0; x < 95 * 16; x++) sum[x >> 4] += d[(y * 95 * 16 + x) * 4 + 3];
    for (const s of sum) max = Math.max(max, s); dens = Uint8Array.from(sum, s => Math.round(255 * Math.pow(s / max, 0.75)));
  }
  const shape = (across, lead) => ({ across, lead, rows: Math.ceil((PAGES + lead) / across), w: across * COLS, h: Math.ceil((PAGES + lead) / across) * LINES * 2 });   // w, h: in letter widths
  function baseFor(text, across, lead) { // one dot a letter, filled page by page
    if (base && base.text === text && base.across === across && base.lead === lead) return base;
    const s = shape(across, lead), cv = document.createElement('canvas'); cv.width = s.w; cv.height = s.h / 2; const g = cv.getContext('2d'); g.fillStyle = PAPER; g.fillRect(0, 0, cv.width, cv.height);
    return base = { text, across, lead, cv, g, img: g.createImageData(COLS, LINES), next: 0 };
  }
  function basePage(b, p) {
    const d = b.img.data, at = p * PAGE, paper = [255, 252, 244], q = p + b.lead;
    for (let i = 0; i < PAGE; i++) { const a = dens[codeAt(b.text, at + i)] / 255; d[i * 4] = paper[0] + (INK[0] - paper[0]) * a; d[i * 4 + 1] = paper[1] + (INK[1] - paper[1]) * a; d[i * 4 + 2] = paper[2] + (INK[2] - paper[2]) * a; d[i * 4 + 3] = 255; }
    b.g.putImageData(b.img, (q % b.across) * COLS, (q / b.across | 0) * LINES);
  }
  function render(text, pagesAcross, canvas, view) {
    const me = ++job, across = Math.max(1, Math.min(40, pagesAcross | 0)), lead = ((view && view.lead | 0) % across + across) % across, S = shape(across, lead);
    const W = canvas.clientWidth || canvas.width, H = canvas.clientHeight || canvas.height, dpr = Math.min(window.devicePixelRatio || 1, 3);
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    let { x, y, k } = view || {}; if (!(k > 0)) { k = Math.min((W - 8) / S.w, (H - 8) / S.h); x = (W - S.w * k) / 2; y = (H - S.h * k) / 2; }
    const V = { x, y, k, lead }; ink(); const b = baseFor(text, across, lead), g = canvas.getContext('2d');
    const cw = k * dpr, ch = 2 * cw, ox = x * dpr, oy = y * dpr, letters = cw >= LETTERS;
    const picture = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); g.imageSmoothingEnabled = cw < 1.5; g.imageSmoothingQuality = 'high'; g.drawImage(b.cv, ox, oy, S.w * cw, (S.h / 2) * ch);
      if (COLS * cw > 24) { g.fillStyle = 'rgba(143,81,69,.45)'; for (let c = 0; c <= across; c++) g.fillRect(Math.round(ox + c * COLS * cw), oy, 1, S.h * cw); for (let r = 0; r <= S.rows; r++) g.fillRect(ox, Math.round(oy + r * LINES * ch), S.w * cw, 1); } };
    // the letters in sight, one line of one page at a time
    const rows = [], out = { view: V, shape: S, ready: () => b.next >= PAGES && !rows.length, cancel: () => { if (job === me) job++; }, at };
    function at(cx, cy) { const u = (cx - x) / (k * COLS), v = (cy - y) / (k * LINES * 2), c = Math.floor(u), r = Math.floor(v), p = r * across + c - lead; return u < 0 || c >= across || v < 0 || p < 0 || p >= PAGES ? null : { page: p, u: u - c, v: v - r }; }
    if (letters) { glyphs(Math.max(6, Math.min(32, Math.ceil(cw))));
      for (let r = Math.max(0, Math.floor(-oy / (LINES * ch))); r < S.rows && oy + r * LINES * ch < canvas.height; r++) for (let c = Math.max(0, Math.floor(-ox / (COLS * cw))); c < across && ox + c * COLS * cw < canvas.width; c++) { const p = r * across + c - lead; if (p < 0 || p >= PAGES) continue;
        for (let l = 0; l < LINES; l++) { const top = oy + (r * LINES + l) * ch; if (top + ch > 0 && top < canvas.height) rows.push([p, l, c * COLS, r * LINES + l]); } } }
    let n = 0;
    out.done = new Promise(res => {
      const step = () => {
        if (job !== me) return res(false); const t0 = performance.now(), was = b.next;
        while (b.next < PAGES && performance.now() - t0 < SLICE) basePage(b, b.next++);
        if (b.next !== was) picture();
        if (b.next >= PAGES) while (rows.length && performance.now() - t0 < SLICE) { const [p, l, gx, gy] = rows.pop(), y0 = Math.round(oy + gy * ch), y1 = Math.round(oy + (gy + 1) * ch);
          const c0 = Math.max(0, Math.floor(-ox / cw) - gx), c1 = Math.min(COLS - 1, Math.floor((canvas.width - ox) / cw) - gx);
          for (let c = c0; c <= c1; c++) { const q = codeAt(text, p * PAGE + l * COLS + c), x0 = Math.round(ox + (gx + c) * cw), x1 = Math.round(ox + (gx + c + 1) * cw); g.fillStyle = PAPER; g.fillRect(x0, y0, x1 - x0, y1 - y0); if (q) g.drawImage(atlas, q * AW, 0, AW, AW * 2, x0, y0, x1 - x0, y1 - y0); } n++; }
        if (b.next < PAGES || rows.length) setTimeout(step, 0); else res(true);
      };
      picture(); setTimeout(step, 0);
    });
    return out;
  }
  return { render, shape, PAGES };
})();
window.BabelWhole = BabelWhole;
