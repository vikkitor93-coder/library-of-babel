// =====================================================================
// The whole book as one picture: every page in a grid, `pagesAcross` wide, so that a drawing spread over many pages shows as one.
//   BabelWhole.render(bookText, pagesAcross, canvas, view) -> { view, shape, ready(), done, cancel(), at(cssX, cssY), copy() }
// bookText: the 1,312,000 letters (a Uint8Array of codes 0..94, or a string). view: { x, y, k, lead } in CSS px of the canvas: where the grid's top left
// lies, how wide one letter is (null or no k: the whole grid fitted in), and how many empty places come before page 1. A letter is twice as high as wide.
// The letters themselves are drawn at every size, under the canvas (letterpic.js); the canvas takes the edges of the pages, and the fingers.
// =====================================================================
const BabelWhole = (() => {
  const COLS = 80, LINES = 40, PAGE = COLS * LINES, PAGES = 410; let layer = null, box = null, text = null, data = null;
  const shape = (across, lead) => ({ across, lead, rows: Math.ceil((PAGES + lead) / across), w: across * COLS, h: Math.ceil((PAGES + lead) / across) * LINES * 2 });   // w, h: in letter widths
  function render(book, pagesAcross, canvas, view) {
    const across = Math.max(1, Math.min(40, pagesAcross | 0)), lead = ((view && view.lead | 0) % across + across) % across, S = shape(across, lead), W = canvas.clientWidth || canvas.width, H = canvas.clientHeight || canvas.height, dpr = window.devicePixelRatio || 1;
    if (book !== text) { text = book; data = typeof book === 'string' ? Uint8Array.from({ length: PAGES * PAGE }, (_, i) => (book.charCodeAt(i) || 32) - 32) : book; } if (box !== canvas.parentNode) { box = canvas.parentNode; layer = BabelLetters.layer(box); canvas.style.zIndex = 1; }
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    let { x, y, k } = view || {}; if (!(k > 0)) { k = Math.min((W - 8) / S.w, (H - 8) / S.h); x = (W - S.w * k) / 2; y = (H - S.h * k) / 2; }
    const V = { x, y, k, lead }, cw = k * dpr, ox = x * dpr, oy = y * dpr, what = { data, base: 0, first: 0, count: PAGES, nx: across, ny: S.rows, lead, cw, ox, oy, ver: 0 }, g = canvas.getContext('2d');
    layer.draw(what, canvas.width, canvas.height); g.clearRect(0, 0, canvas.width, canvas.height);
    if (SCRIPTS.show() && k >= 2.4) { // words in their own letters, over the page's: where letters are large enough to be read. First the paper of all lines, then their letters, as thick as the ink is set
      const face = getComputedStyle(document.getElementById('pageText')).fontFamily; g.font = '100px ' + face; const f = Math.round(cw * Math.min(2, 100 / (g.measureText('n').width || 60)) * 100) / 100, c0 = Math.max(0, Math.floor(-ox / (COLS * cw))), c1 = Math.min(across - 1, Math.floor((canvas.width - ox) / (COLS * cw))), l0 = Math.max(0, Math.floor(-oy / (2 * cw))), l1 = Math.min(S.rows * LINES - 1, Math.floor((canvas.height - oy) / (2 * cw))), L = [];
      for (let r = l0; r <= l1; r++) for (let c = c0; c <= c1; c++) { const p = (r / LINES | 0) * across + c - lead; if (p < 0 || p >= PAGES) continue; const a = p * PAGE + (r % LINES) * COLS; let n = a; while (n < a + COLS && data[n] !== 91) n++; if (n === a + COLS) continue; let l = ''; for (let i = a; i < a + COLS; i++) l += String.fromCharCode(data[i] + 32); L.push([l, ox + c * COLS * cw, oy + r * 2 * cw]); }
      g.textBaseline = 'alphabetic'; g.font = f + 'px ' + face; g.fillStyle = 'rgb(255,252,244)'; for (const [l, x, y] of L) for (const q of SCRIPTS.groups(l)) { const u = Math.floor(x + q.a * cw), v = Math.floor(y); g.fillRect(u, v, Math.ceil(x + q.b * cw) - u, Math.ceil(y + 2 * cw) - v); }
      g.fillStyle = '#231b13'; for (const [l, x, y] of L) SCRIPTS.canvas(g, l, x, y + cw * 1.5, cw, () => { }, BabelLetters.thick());
    }
    if (COLS * cw > 24) { g.fillStyle = 'rgba(143,81,69,.45)'; for (let c = 0; c <= across; c++) g.fillRect(Math.round(ox + c * COLS * cw), oy, 1, S.h * cw); for (let r = 0; r <= S.rows; r++) g.fillRect(ox, Math.round(oy + r * LINES * 2 * cw), S.w * cw, 1); }
    /*@dev*/ if (window.BabelStage) { g.save(); g.scale(dpr, dpr); BabelStage.readout(g, { letters: cw }); g.restore(); } /*@/dev*/
    function at(cx, cy) { const u = (cx - V.x) / (V.k * COLS), v = (cy - V.y) / (V.k * LINES * 2), c = Math.floor(u), r = Math.floor(v), p = r * across + c - lead; return u < 0 || c >= across || v < 0 || p < 0 || p >= PAGES ? null : { page: p, u: u - c, v: v - r }; }
    return { view: V, shape: S, ready: () => true, done: Promise.resolve(true), cancel: () => { }, at, copy: o => layer.copy(Object.assign({}, what, o), canvas.width, canvas.height) };
  }
  return { render, shape, PAGES };
})();
window.BabelWhole = BabelWhole;
