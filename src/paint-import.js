// =====================================================================
// Paint a page, two ways in: pasting a text drawing (never wrapped, never cut), and a photo turned into characters.
// Both stay on the device. They put their characters into the drawing of paint.js, where they can be painted over.
// =====================================================================
{
  const P = PT, C = P.C, PC = BM.COLS, PL = BM.LINES, DOTS = C.DOTS;
  const codesOf = s => [...s].map(c => c.charCodeAt(0));

  // ---------- characters the library does not have: the most similar of the 95, by shape ----------
  const WIDE = c => c >= 0x1100 && (c <= 0x115f || c >= 0x2e80 && c <= 0xa4cf || c >= 0xac00 && c <= 0xd7a3 || c >= 0xf900 && c <= 0xfaff || c >= 0xfe30 && c <= 0xfe4f || c >= 0xff00 && c <= 0xff60 || c >= 0xffe0 && c <= 0xffe6 || c >= 0x1f300 && c <= 0x1faff || c >= 0x20000 && c <= 0x3fffd);
  let allShapes = null, alikeMemo = new Map();
  function fromDots(dots) { // dots 0..1, one character: the same rules as for a painted one
    let L = 0; for (let i = 0; i < DOTS; i++) L += dots[i]; const cover = L / DOTS;
    if (cover >= 0.72) return 64; if (cover >= 0.55) return 35; if (cover >= 0.42) return 37; if (L < 2) return 32;
    allShapes = allShapes || C.shapes(P.raw, null, true); return C.nearest(dots, allShapes);
  }
  const box = (d, x0, y0, x1, y1, v) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) d[y * 8 + x] = v === undefined ? 1 : v; };
  function alike(ch) { // -> one or two codes (two for a double-width character, so that the columns stay straight)
    let r = alikeMemo.get(ch); if (r) return r; const c = ch.codePointAt(0), d = new Float32Array(DOTS);
    const one = s => codesOf(s);
    if ('\u2018\u2019\u201a\u2032\u00b4'.includes(ch)) r = one("'"); else if ('\u201c\u201d\u201e\u2033\u00ab\u00bb'.includes(ch)) r = one('"'); else if (/[\u2010-\u2015\u2212\u00af\u203e]/.test(ch)) r = one(ch === '\u00af' || ch === '\u203e' ? '"' : '-'); else if ('\u2022\u00b7\u2219\u2024\u2026'.includes(ch)) r = one('.'); else if (ch === '\u00d7') r = one('x');
    else if (c >= 0x2500 && c <= 0x257f) {   // box drawing: by the way its strokes run
      r = one('\u2500\u2501\u2504\u2505\u2508\u2509\u254c\u254d\u2574\u2576\u2578\u257a\u257c\u257e'.includes(ch) ? '-' : ch === '\u2550' ? '=' : '\u2502\u2503\u2506\u2507\u250a\u250b\u254e\u254f\u2551\u2575\u2577\u2579\u257b\u257d\u257f'.includes(ch) ? '|' : ch === '\u2571' ? '/' : ch === '\u2572' ? '\\' : ch === '\u2573' ? 'X' : '\u256d\u256e'.includes(ch) ? '.' : '\u256f\u2570'.includes(ch) ? "'" : '+');
    } else if (c >= 0x2800 && c <= 0x28ff) {   // braille: its dots are drawn, then matched
      const bits = c - 0x2800; [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [0, 3], [1, 3]].forEach(([x, y], i) => { if (bits >> i & 1) box(d, x * 4, y * 4 + 1, x * 4 + 4, y * 4 + 4); }); r = [fromDots(d)];
    } else if (c >= 0x2580 && c <= 0x259f) {   // blocks and shades
      if (c >= 0x2591 && c <= 0x2593) { const want = (c - 0x2590) / 4, ramp = C.ramp(P.raw, codesOf(' .:-=+*#%@'), 10); r = [ramp[Math.round(want * (ramp.length - 1))]]; }
      else {
        if (c === 0x2580) box(d, 0, 0, 8, 8); else if (c >= 0x2581 && c <= 0x2588) box(d, 0, 16 - (c - 0x2580) * 2, 8, 16); else if (c >= 0x2589 && c <= 0x258f) box(d, 0, 0, 0x2590 - c, 16); else if (c === 0x2590) box(d, 4, 0, 8, 16); else if (c === 0x2594) box(d, 0, 0, 8, 2); else if (c === 0x2595) box(d, 7, 0, 8, 16);
        else { const q = [4, 8, 1, 13, 9, 7, 11, 2, 6, 14][c - 0x2596]; if (q & 1) box(d, 0, 0, 4, 8); if (q & 2) box(d, 4, 0, 8, 8); if (q & 4) box(d, 0, 8, 4, 16); if (q & 8) box(d, 4, 8, 8, 16); }
        r = [fromDots(d)];
      }
    } else {
      const plain = ch.normalize(c >= 0xff00 && c <= 0xff5e ? 'NFKC' : 'NFD').replace(/\p{M}/gu, ''), wide = WIDE(c);
      if (/^[ -~]$/.test(plain)) r = wide ? [plain.charCodeAt(0), 32] : [plain.charCodeAt(0)];
      else {   // anything else is drawn with whatever font the device has, and matched
        const n = wide ? 2 : 1, cv = document.createElement('canvas'); cv.width = 32 * n; cv.height = 64; const g = cv.getContext('2d', { willReadFrequently: true }); g.font = '52px monospace'; g.textAlign = 'center'; g.fillStyle = '#000';
        const w = g.measureText(ch).width, k = Math.min(1, 32 * n / (w || 1)); g.translate(16 * n, 48); g.scale(k, 1); g.fillText(ch, 0, 0); const px = g.getImageData(0, 0, cv.width, 64).data; r = [];
        for (let h = 0; h < n; h++) { for (let y = 0; y < 16; y++) for (let x = 0; x < 8; x++) { let a = 0; for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) a += px[((y * 4 + v) * cv.width + h * 32 + x * 4 + u) * 4 + 3]; d[y * 8 + x] = Math.min(1, a / 4080 * 1.5); } r.push(fromDots(d)); }
      }
    }
    alikeMemo.set(ch, r); return r;
  }
  // a pasted text -> its lines, every one as it was: nothing wrapped, nothing cut, spaces and empty lines kept
  function parse(text, tab) {
    let lines = String(text).replace(/\x1b\[[0-?]*[ -\/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[@-_]/g, '').split(/\r\n|\r|\n|\u2028|\u2029|\u0085/);
    if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();   // the line break that ends the last line
    let a = 0, z = lines.length - 1; while (a < z && !lines[a].trim()) a++; while (z > a && !lines[z].trim()) z--;
    if (z > a && /^\s*(```|~~~)[\w+-]*\s*$/.test(lines[a]) && /^\s*(```|~~~)\s*$/.test(lines[z])) lines = lines.slice(a + 1, z);
    let changed = 0, w = 0;
    const rows = lines.map(line => {
      const out = [];
      for (const ch of line.normalize('NFC')) {
        const c = ch.codePointAt(0);
        if (c >= 32 && c <= 126) out.push(c);
        else if (c === 9) { do out.push(32); while (out.length % tab); }
        else if (c === 0xa0 || c === 0x1680 || c >= 0x2000 && c <= 0x200a || c === 0x202f || c === 0x205f) out.push(32);
        else if (c === 0x3000) out.push(32, 32);
        else if (c < 32 || c >= 0x7f && c < 0xa0 || c >= 0x200b && c <= 0x200f || c === 0x2060 || c === 0xfeff || c >= 0xfe00 && c <= 0xfe0f || c >= 0x1f3fb && c <= 0x1f3ff || /\p{M}/u.test(ch)) continue;
        else { changed++; out.push(...alike(ch)); }
      }
      w = Math.max(w, out.length); return out;
    });
    const h = rows.length, chars = new Uint8Array(Math.max(1, w) * h).fill(32); rows.forEach((r, y) => chars.set(r, y * w));
    return { w: Math.max(1, w), h, chars, changed };
  }
  // a block too large for one page, drawn small and matched again
  function shrink(b) {
    const raw = P.raw, src = document.createElement('canvas'), k = Math.min(1, 2400 / Math.max(b.w * 8, b.h * 16)), cw = 8 * k, ch = 16 * k; src.width = Math.ceil(b.w * cw); src.height = Math.ceil(b.h * ch);
    const gl = document.createElement('canvas'); gl.width = 8 * 95; gl.height = 16; const g0 = gl.getContext('2d'), im = g0.createImageData(gl.width, 16); for (let i = 1; i < 95; i++) for (let y = 0; y < 16; y++) for (let x = 0; x < 8; x++) im.data[(y * gl.width + i * 8 + x) * 4 + 3] = Math.min(255, raw[i * DOTS + y * 8 + x] * 434); g0.putImageData(im, 0, 0);
    const g = src.getContext('2d'); g.imageSmoothingQuality = 'high'; for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) { const q = b.chars[y * b.w + x]; if (q !== 32) g.drawImage(gl, (q - 32) * 8, 0, 8, 16, x * cw, y * ch, cw, ch); }
    const out = document.createElement('canvas'); out.width = out.height = 640; const o = out.getContext('2d', { willReadFrequently: true }), s = Math.min(640 / src.width, 640 / src.height), W = src.width * s, H = src.height * s; o.imageSmoothingQuality = 'high'; o.drawImage(src, (640 - W) / 2, (640 - H) / 2, W, H);
    const px = o.getImageData(0, 0, 640, 640).data, chars = new Uint8Array(PC * PL), d = new Float32Array(DOTS), boost = Math.min(3, 1 / Math.sqrt(s * k));
    for (let r = 0; r < PL; r++) for (let c = 0; c < PC; c++) { for (let y = 0; y < 16; y++) for (let x = 0; x < 8; x++) d[y * 8 + x] = Math.min(1, px[((r * 16 + y) * 640 + c * 8 + x) * 4 + 3] / 255 * boost); chars[r * PC + c] = fromDots(d); }
    return { w: PC, h: PL, chars, changed: b.changed };
  }
  const sizeWords = b => b.w + ' x ' + b.h + (b.w > PC || b.h > PL ? ': ' + Math.ceil(b.w / PC) + ' x ' + Math.ceil(b.h / PL) + ' pages' : ': one page');
  function place(b) {
    if (!b.chars.some(c => c !== 32)) { toast('There is nothing to see in that text.'); return false; }
    const big = b.w > PC || b.h > PL, note = sizeWords(b) + '.' + (b.changed ? ' ' + b.changed + ' character' + (b.changed > 1 ? 's' : '') + ' not in the library\u2019s 95 became the nearest in shape.' : '') + ' Drag it to its place.';
    if (P.offer(b, note, big ? () => shrink(b) : null)) return true;
    if (!P.offer(shrink(b), sizeWords(b) + ' is more than one book holds, so it was shrunk to one page.')) return false; return true;
  }
  let tab = 8;
  async function take(text) { await P.open(); return place(parse(text, tab)); }

  P.sheet('paintPaste', 'Paste a drawing', P.head('Paste a drawing') + '<div class="sh-body"><textarea id="ptArt" rows="10" wrap="off" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" aria-label="Your text drawing" placeholder="Paste your text drawing here"></textarea>' +
    '<div class="row two"><button type="button" id="ptClip">Read the clipboard</button><button type="button" id="ptFileBtn">Text file</button><button type="button" id="ptTab">Tabs: 8</button></div><input id="ptTxt" type="file" accept=".txt,.asc,.nfo,.md,text/*" hidden><button type="button" class="pri wide" id="ptArtGo">Put it on the page</button><p class="small">Lines stay as they are: none is wrapped or cut. A drawing wider than 80 or longer than 40 lines takes more pages, or can be shrunk to one.</p></div>', '', true);
  $('ptPaste').onclick = () => { $('ptArt').value = ''; openSheet('paintPaste'); };
  $('ptTab').onclick = () => { tab = tab === 8 ? 4 : 8; $('ptTab').textContent = 'Tabs: ' + tab; };
  $('ptClip').onclick = async () => { try { const t = await navigator.clipboard.readText(); if (t) $('ptArt').value = t; else toast('The clipboard is empty.'); } catch (e) { toast('This page may not read the clipboard. Hold a finger in the box and choose Paste.', 4000); } };
  $('ptFileBtn').onclick = () => $('ptTxt').click();
  $('ptTxt').onchange = async () => { const f = $('ptTxt').files[0]; $('ptTxt').value = ''; if (!f) return; if (f.size > 4e6) { toast('That file is over 4 MB.'); return; } const t = await f.text(); goBack(); place(parse(t, tab)); };
  $('ptArtGo').onclick = () => { const t = $('ptArt').value; if (!t) { toast('Paste or type something first.'); return; } goBack(); place(parse(t, tab)); };
  addEventListener('paste', e => {   // Ctrl+V on the drawing
    if (navStack[navStack.length - 1] !== 'paint' || e.target.id === 'ptArt') return; const t = e.clipboardData && e.clipboardData.getData('text/plain'); if (!t || e.target.id === 'ptKeys' && !/[\n\t]/.test(t)) return; e.preventDefault(); place(parse(t, tab));
  });

  // in the finder: a text that looks like a drawing can be kept as one instead of being laid out again
  function looksDrawn(t) {
    const lines = String(t).split(/\r\n|\r|\n/); if (lines.length < 4) return false; const spaced = lines.filter(l => /^\s{2,}\S|\S\s{3,}\S|\t/.test(l)).length, ink = String(t).replace(/\s/g, ''), signs = ink.replace(/[\p{L}\p{N}]/gu, '').length;
    return /[\u2500-\u259f\u2800-\u28ff]/.test(t) || spaced >= lines.length * 0.3 && signs >= ink.length * 0.25 || signs >= ink.length * 0.55;
  }
  {
    const b = document.createElement('button'); b.type = 'button'; b.id = 'fKeep'; b.className = 'wide hidden'; b.innerHTML = 'Keep it as a drawing'; $('fText').after(b);
    const text = () => (findText != null ? findText : $('fText').value); let t = 0;
    const look = () => { clearTimeout(t); t = setTimeout(() => b.classList.toggle('hidden', !looksDrawn(text().slice(0, 20000))), 200); };
    $('fText').addEventListener('input', look); $('fFile').addEventListener('change', () => setTimeout(look, 400)); $('fClearFile').addEventListener('click', look); $('fRecent').addEventListener('click', look);
    b.onclick = () => take(text());
  }

  // =====================================================================
  // the photo: made by letterpic.js, shown by it, placed and sized with the parts of letterpic-ui.js
  // =====================================================================
  const LP = BabelLetters, UI = BabelStage, SETS = { all: null, classic: ' .:-=+*#%@', lines: ' .\'`,-_|/\\()=+:^~"<>', letters: ' abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ', digits: ' 0123456789', own: null };
  const TUNE = [['contrast', 'Contrast', 0.3, 3, 0.05], ['bright', 'Brightness', -0.6, 0.6, 0.02], ['gamma', 'Gamma', 0.3, 3, 0.05], ['black', 'Black point', 0, 0.8, 0.01], ['white', 'White point', 0.2, 1, 0.01], ['sharp', 'Sharpen', 0, 3, 0.1], ['blur', 'Blur', 0, 4, 0.25], ['edge', 'Outlines', 0, 1, 0.05], ['detail', 'Shape of letters', 0, 1, 0.05], ['vary', 'Mix of letters', 0, 1, 0.05], ['amount', 'Dithering', 0, 1, 0.05], ['shades', 'Shades', 2, 24, 1]];
  const BASE = { bright: 0, contrast: 1, gamma: 1, black: 0, white: 1, sharp: 0.6, blur: 0, edge: 0.35, detail: 0.3, vary: 0.45, amount: 0.6, shades: 24, dither: 'spread', set: 'all', invert: false };
  const LOOKS = { Photo: {}, Portrait: { contrast: 1.15, blur: 0.5, sharp: 1.2, edge: 0.45, detail: 0.25, amount: 0.4 }, 'Line drawing': { set: 'lines', edge: 0.75, detail: 1, blur: 0.5, sharp: 0, dither: 'none' }, 'Strong contrast': { contrast: 1.8, shades: 4, edge: 0.3, detail: 0, vary: 0, dither: 'none' }, Soft: { contrast: 0.85, blur: 1.5, sharp: 0, edge: 0, detail: 0, amount: 1, shades: 10 } };
  let look = 'Photo', Q = Object.assign({}, BASE), own = ' .oO@', bg = 0, img = null, src = null, srcKey = '', pic = null, levels = {};
  const pos = { zoom: 1, x: 0, y: 0, fill: false, turn: 0, quarter: 0, mirror: false, shape: 2 };
  const sight = { nx: 1, ny: 1, data: null, base: 32, ver: 0 }; let pv = null, grid = [1, 1]; const times = { changed: 0, full: 0, make: 0 }, ACROSS = UI.MOST;
  const canvas2d = (c, o) => c.getContext('2d', Object.assign({ willReadFrequently: true }, o)), FIELD = [...TUNE, ['bg', 'Remove background', 0, 1, 0.05], ['shape', 'Letter shape', 1.4, 2.6, 0.05]];
  P.sheet('paintPhoto', 'Photo', P.head('Photo into letters') + '<div class="lp-main">' +
    '<div class="lp-view" id="phMain"><div class="lp-stage"><div id="phBox" class="lp-box" aria-label="The photo in letters"><div id="phHint" class="lp-tip"></div></div></div></div>' +
    '<div class="lp-side" id="phCtl">' + UI.tabRow([['size', 'Size'], ['look', 'Look'], ['place', 'Position'], ['set', 'Letters'], ['photo', 'Photo']]) + '<div class="lp-panes">' +
    '<div data-pane="size">' + UI.sizeHTML('ph') + '</div>' +
    '<div data-pane="look"><div class="lp-row"><select id="phLook" aria-label="Look">' + Object.keys(LOOKS).map(n => '<option>' + n + '</option>').join('') + '</select>' + UI.inkSel('phInk') + '<button type="button" id="phInvert">Invert</button></div>' + UI.tuneHTML('phT', FIELD) + '</div>' +
    '<div data-pane="place"><div class="lp-row" id="phPlace"><button type="button" id="phFit">Fit</button><button type="button" id="phFill">Fill</button><button type="button" id="phMid">Centre</button><button type="button" id="phTurn">Turn</button><button type="button" id="phMirror">Mirror</button><button type="button" id="phUndo">Undo</button></div>' + UI.tuneHTML('phP', [['zoom', 'Zoom', 0.3, 6, 0.05], ['turn', 'Tilt', -45, 45, 1]]) + '</div>' +
    '<div data-pane="set"><div class="lp-row"><select id="phSet" aria-label="Letters"><option value="all">All 95 letters</option><option value="classic">Classic .:-=+*#%@</option><option value="lines">Lines only</option><option value="letters">Letters only</option><option value="digits">Digits only</option><option value="own">My own set</option></select><select id="phDither" aria-label="Dithering"><option value="none">No dithering</option><option value="spread">Spread</option><option value="pattern">Pattern</option></select></div><input class="off" id="phOwn" type="text" maxlength="95" aria-label="My own set of letters" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"><p class="lp-says" id="phSetSays">Which letters it may be made of, and how tones between two of them are mixed.</p></div>' +
    '<div data-pane="photo"><div class="lp-row"><button type="button" id="phPick">Choose a photo</button><button type="button" id="phCam">Take one</button></div><div class="lp-row"><button type="button" id="phHold">Hold: before</button><button type="button" id="phAuto">Auto</button>' +
    /*@dev*/ '<span id="phTest" class="lp-row hidden" style="flex:2 1 0"><button type="button" data-test="l">Test: wide</button><button type="button" data-test="p">Test: tall</button></span>' + /*@/dev*/ '</div></div>' +
    '</div></div>' +
    '<div class="lp-bar" id="phBar"><p id="phMsg" role="status"></p><div class="lp-row"><button type="button" id="phNo">Cancel</button><button type="button" id="phGal">To the gallery</button><button type="button" class="pri" id="phUse">Use it</button></div></div></div>' +
    '<input id="phFile" type="file" accept="image/*" hidden><input id="phShot" type="file" accept="image/*" capture="environment" hidden>', 'lp', true);

  const setCodes = () => { if (Q.set === 'all') return Array.from({ length: 95 }, (_, i) => 32 + i); const s = codesOf(BM.cleanText(Q.set === 'own' ? own : SETS[Q.set]).text).filter(c => c >= 32); return [...new Set([32].concat(s.length ? s : codesOf(SETS.classic)))]; };

  // the photo, at most 1600 dots a side, with its plain background taken out if asked
  function source() {
    const key = bg + '|' + img.width + 'x' + img.height; if (src && srcKey === key) return src; srcKey = key; if (pic) { LP.forget([pic.key]); pic = null; }
    const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k)); const g = canvas2d(c); g.drawImage(img, 0, 0, c.width, c.height);
    if (bg > 0) {   // from the border inwards, everything near the border's colour
      const s = Math.min(1, 320 / Math.max(c.width, c.height)), m = document.createElement('canvas'); m.width = Math.max(1, Math.round(c.width * s)); m.height = Math.max(1, Math.round(c.height * s)); const mg = m.getContext('2d', { willReadFrequently: true }); mg.drawImage(c, 0, 0, m.width, m.height);
      const W = m.width, H = m.height, d = mg.getImageData(0, 0, W, H).data, edge = []; for (let x = 0; x < W; x++) edge.push(x, (H - 1) * W + x); for (let y = 0; y < H; y++) edge.push(y * W, y * W + W - 1);
      const mid = ch => { const v = edge.map(i => d[i * 4 + ch]).sort((a, b) => a - b); return v[v.length >> 1]; }, back = [mid(0), mid(1), mid(2)], tol = 12 + bg * 170, near = i => Math.hypot(d[i * 4] - back[0], d[i * 4 + 1] - back[1], d[i * 4 + 2] - back[2]) < tol, seen = new Uint8Array(W * H), stack = edge.filter(near); stack.forEach(i => seen[i] = 1);
      while (stack.length) { const i = stack.pop(), x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && !seen[j] && near(j)) { seen[j] = 1; stack.push(j); } }
      const cut = mg.createImageData(W, H); for (let i = 0; i < W * H; i++) cut.data[i * 4 + 3] = seen[i] ? 255 : 0; mg.putImageData(cut, 0, 0); g.globalCompositeOperation = 'destination-out'; g.drawImage(m, 0, 0, c.width, c.height);
    }
    return (src = c);
  }

  // ---------- every change makes the whole picture anew, at once; while one is being made only the newest wish is kept ----------
  let gen = 0, doneGen = 0, failed = -1;
  const front = LP.latest(async () => {
    const mine = gen, of = img; if (!img || doneGen === gen || failed === gen) return null;
    try { await P.ready(); const c = source(); pic = pic || LP.light(c); const [nx, ny] = grid, r = await LP.make(0, pic, { nx, ny, at: LP.lay(c.width, c.height, Object.assign({ nx, ny }, pos)).at }, Q, LP.kitOf(setCodes(), Q.set === 'all'), () => mine !== gen); return r ? { mine, of, nx, ny, chars: r.chars, ms: r.ms } : { mine: -1 }; }
    catch (e) { failed = mine; if (mine === gen) { doneGen = gen; toast('The photo could not be turned into letters: ' + e.message, 4000); } logError('Photo: ' + e.message); return null; }
  }, r => { if (!r || !img) return; if (r.mine !== gen) front(); if (r.mine < 0 || r.of !== img || r.nx !== grid[0] || r.ny !== grid[1]) return; if (sight.nx !== r.nx || sight.ny !== r.ny) pv.fit = true; Object.assign(sight, { nx: r.nx, ny: r.ny, data: r.chars, ver: sight.ver + 1 }); pv.now(); times.make = r.ms; if (r.mine === gen) { doneGen = gen; times.full = performance.now() - times.changed; /*@dev*/ pv.over(); /*@/dev*/ } });
  function change() { gen++; if (!img) { doneGen = gen; return; } times.changed = performance.now(); times.full = 0; front(); }
  let holding = false; const hold = on => { holding = on && !!img; if (pv) pv.over(); };
  const mover = UI.mover({ pos, grid: () => grid, pic: () => img && source(), view: () => pv, changed: () => { values(); change(); }, settled: () => { if (mover.on) pv.all(); } });
  const tabs = UI.tabs($('phCtl'), id => { mover.on = id === 'place'; });
  const size = UI.sizer({ id: 'ph', get: () => grid, set: (w, h) => resize(w, h), match: () => fitting() });
  const tune = UI.tuner('phT', FIELD, k => k === 'bg' ? bg : k === 'shape' ? pos.shape : Q[k], (k, v) => { if (k === 'bg') bg = v; else if (k === 'shape') pos.shape = v; else Q[k] = v; if (k === 'shape') size.show(); change(); }, k => { if (k === 'bg') bg = 0; else if (k === 'shape') pos.shape = 2; else Q[k] = Object.assign({}, BASE, levels, LOOKS[look])[k]; values(); change(); });
  const placed = UI.tuner('phP', [['zoom', 'Zoom', 0.3, 6, 0.05], ['turn', 'Tilt', -45, 45, 1]], k => pos[k], (k, v) => mover.slide(k, v), k => mover.put({ [k]: k === 'zoom' ? 1 : 0 }));
  function values() {
    $('phLook').value = look; $('phSet').value = Q.set; $('phDither').value = Q.dither; $('phOwn').classList.toggle('off', Q.set !== 'own'); $('phSetSays').classList.toggle('off', Q.set === 'own'); $('phInvert').classList.toggle('on', Q.invert); $('phMirror').classList.toggle('on', pos.mirror);
    const still = !pos.x && !pos.y && pos.zoom === 1; $('phFit').classList.toggle('on', still && !pos.fill); $('phFill').classList.toggle('on', still && pos.fill); $('phUndo').disabled = !mover.undos; tune.show(); placed.show(); size.show();
    $('phUse').disabled = $('phGal').disabled = $('phHold').disabled = $('phAuto').disabled = !img; $('phMsg').textContent = img ? grid[0] + ' x ' + grid[1] + ' pages, ' + BM.fmtInt(grid[0] * PC) + ' x ' + BM.fmtInt(grid[1] * PL) + ' letters' : 'Choose a photo, or take one. It stays on this device.';
  }
  // black and white points and gamma from the photo's own darkest, lightest and middle
  function auto() { if (!img) return; pic = pic || LP.light(source()); levels = LP.levels([pic]); Object.assign(Q, levels, { bright: 0, contrast: Object.assign({}, BASE, LOOKS[look]).contrast }); }
  function style(name) { look = name; Q = Object.assign({}, BASE, levels, LOOKS[name], { invert: Q.invert }); }
  // the pages whose shape is the photo's: a page is 80 x 40 letters, each pos.shape times as high as wide, so a page is 2 wide for pos.shape high
  function fitting() { if (!img) return null; const turned = pos.quarter % 2 === 1; return pagesFor((turned ? img.height : img.width) / (turned ? img.width : img.height) * pos.shape / 2, grid[0], grid[1]); }
  function pagesFor(r, nx, ny, least) { // r: the picture's width to height, in pages. nx, ny: the size now, kept if it fits
    const off = (x, y) => Math.abs(Math.log(x / y / r));
    if (off(nx, ny) < 0.08) return [nx, ny];
    const most = Math.min(ACROSS, Math.max(least || 4, nx, ny)); let best = [1, 1];
    for (let x = 1; x <= most; x++) for (let y = 1; y <= most; y++) { const d = off(x, y) - off(best[0], best[1]); if (d < -0.02 || d < 0.02 && Math.max(x, y) > Math.max(...best)) best = [x, y]; }
    return best;
  }
  function resize(nx, ny) { nx = Math.max(1, Math.min(ACROSS, nx)); ny = Math.max(1, Math.min(ACROSS, ny)); if (nx !== grid[0] || ny !== grid[1]) { grid = [nx, ny]; if (!img) Object.assign(sight, { nx, ny, data: null }); change(); } values(); }
  let loads = 0, coming = 0;   // coming: photos being read
  async function choose(file) { coming++; try { await take1(await file); } finally { coming--; } }
  async function take1(file) {
    const url = URL.createObjectURL(file), im = new Image(), mine = ++loads; let c;
    try { im.src = url; await im.decode(); c = document.createElement('canvas'); const k = Math.min(1, 2000 / Math.max(im.naturalWidth, im.naturalHeight)); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k)); canvas2d(c).drawImage(im, 0, 0, c.width, c.height); }
    catch (e) { toast('That picture could not be read.'); return; } finally { URL.revokeObjectURL(url); }
    if (mine !== loads) return;   // a later photo was chosen meanwhile
    img = c; src = null; srcKey = ''; if (pic) LP.forget([pic.key]); pic = null; bg = 0; Object.assign(pos, { zoom: 1, x: 0, y: 0, turn: 0, quarter: 0, mirror: false }); mover.clear(); sight.data = null; await P.ready(); auto(); size.own = false; grid = fitting(); await open(); change(); if (!tabs.on || tabs.on === 'photo') tabs.set('size');
  }
  async function open() {
    openSheet('paintPhoto'); await P.ready(); LP.warm();
    if (!pv) pv = LP.view($('phBox'), () => sight, { margin: mover.margin, mine: mover.mine, down: mover.down, move: mover.move, up: mover.up, cancel: mover.cancel, pinch: mover.pinch, pinched: mover.pinched,
      tap: p => { if (mover.on || !img) return; if (pv.fit) pv.zoom(Math.max(4 / pv.k / 8, 2.5), p.x, p.y); else pv.refit(); },
      over: (g, v) => {
        mover.over(g, v); $('phHint').textContent = mover.on && img ? (mover.moving ? '' : 'Drag the photo, ' + UI.zoomWord + ' to zoom') : '';
        if (holding) { const c = source(), m = mover.lay().to; g.save(); g.beginPath(); g.rect(v.x, v.y, grid[0] * 640 * v.k, grid[1] * 640 * v.k); g.fillStyle = '#fffcf4'; g.fill(); g.clip(); g.transform(m[0] * v.k, m[1] * v.k, m[2] * v.k, m[3] * v.k, m[4] * v.k + v.x, m[5] * v.k + v.y); g.drawImage(c, 0, 0); g.restore(); }
        /*@dev*/ UI.readout(g, v, 'change to picture ' + Math.round(times.full) + ' ms'); /*@/dev*/
      } });
    if (!tabs.on && !img) tabs.set('photo'); UI.inkTick(); values(); pv.all(); /*@dev*/ $('phTest').classList.toggle('hidden', !devOn); /*@/dev*/
  }
  UI.typing($('paintPhoto')); UI.lists($('paintPhoto'));
  window.BabelPaint.forgetPhoto = () => { loads++; if (pic) LP.forget([pic.key]); img = src = pic = null; srcKey = ''; grid = [1, 1]; Object.assign(sight, { nx: 1, ny: 1, data: null }); size.own = false; tabs.set('photo'); mover.clear(); change(); values(); };   // Clear on the Paint screen
  $('ptPhoto').onclick = async () => { if (!img) { grid = [Math.min(ACROSS, P.D.nx), Math.min(ACROSS, P.D.ny)]; Object.assign(sight, { nx: grid[0], ny: grid[1], data: null }); } await open(); if (!img) $('phFile').click(); };
  $('phPick').onclick = () => $('phFile').click(); $('phCam').onclick = () => $('phShot').click();
  for (const id of ['phFile', 'phShot']) $(id).onchange = () => { const f = $(id).files[0]; $(id).value = ''; if (f) choose(f); };
  $('phLook').onchange = () => { style($('phLook').value); values(); change(); }; $('phInvert').onclick = () => { Q.invert = !Q.invert; values(); change(); };
  $('phSet').onchange = () => { Q.set = $('phSet').value; values(); change(); }; $('phDither').onchange = () => { Q.dither = $('phDither').value; change(); };
  $('phOwn').value = own; $('phOwn').oninput = () => { own = $('phOwn').value; change(); };
  $('phFit').onclick = () => mover.put({ fill: false, zoom: 1, x: 0, y: 0 }); $('phFill').onclick = () => mover.put({ fill: true, zoom: 1, x: 0, y: 0 }); $('phMid').onclick = () => mover.put({ x: 0, y: 0 }); $('phUndo').onclick = () => mover.undo(); $('phTurn').onclick = () => mover.put({ quarter: (pos.quarter + 1) % 4 }); $('phMirror').onclick = () => mover.put({ mirror: !pos.mirror });
  $('phAuto').onclick = () => { auto(); values(); change(); }; $('phNo').onclick = () => goBack();
  /*@dev*/
  // a made-up photo, wide or tall, to try the importer with: soft light on a head, dark hair, a bright sky with a dark edge
  function testPhoto(tall) { const c = document.createElement('canvas'); c.width = tall ? 900 : 1600; c.height = tall ? 1600 : 900; P.testScene(c, 0.3); return choose(new Promise(r => c.toBlob(r, 'image/png'))); }
  P.testScene = (c, u) => { // u: 0..1, the time in a GIF: the head turns, the light moves
    const g = c.getContext('2d'), W = c.width, H = c.height, s = Math.min(W, H), cx = W / 2 + Math.sin(u * 2 * Math.PI) * s * 0.06, cy = H * 0.48, t = Math.sin(u * 2 * Math.PI), rad = (x, y, r, x2, y2, r2, stops) => { const q = g.createRadialGradient(x, y, r, x2, y2, r2); stops.forEach(([a, v]) => q.addColorStop(a, `rgb(${v},${v},${v})`)); return q; }, oval = (x, y, rx, ry, fill, a) => { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, a || 0, 0, 7); g.fill(); };
    const sky = g.createLinearGradient(0, 0, W, H); sky.addColorStop(0, '#dcdcdc'); sky.addColorStop(0.5, '#8a8a8a'); sky.addColorStop(1, '#4c4c4c'); g.fillStyle = sky; g.fillRect(0, 0, W, H); oval(W * 0.14, H * 0.16, s * 0.09, s * 0.09, '#fafafa');
    oval(cx, H * 1.04, s * 0.52, s * 0.36, rad(cx - s * 0.2, H * 0.8, 10, cx, H, s * 0.55, [[0, 120], [1, 40]]));   // shoulders
    oval(cx, cy - s * 0.05, s * 0.3, s * 0.33, rad(cx - s * 0.1, cy - s * 0.3, 5, cx, cy, s * 0.4, [[0, 86], [1, 16]]));   // hair
    oval(cx + t * s * 0.03, cy + s * 0.04, s * 0.22, s * 0.28, rad(cx - s * 0.1, cy - s * 0.08, 5, cx, cy, s * 0.33, [[0, 246], [0.5, 200], [1, 74]]));   // face
    for (const e of [-1, 1]) { const x = cx + t * s * 0.05 + e * s * 0.085, y = cy; oval(x, y - s * 0.055, s * 0.05, s * 0.011, '#2a2a2a', e * 0.12); oval(x, y, s * 0.04, s * 0.021, '#f4f4f4'); oval(x + t * s * 0.016, y, s * 0.017, s * 0.019, '#101010'); }
    oval(cx + t * s * 0.06, cy + s * 0.09, s * 0.024, s * 0.06, 'rgba(60,60,60,.32)'); oval(cx + t * s * 0.05, cy + s * 0.19, s * 0.075, s * 0.02, '#6a4a4a'); g.strokeStyle = '#222'; g.lineWidth = s * 0.006; g.beginPath(); g.moveTo(cx + t * s * 0.05 - s * 0.07, cy + s * 0.19); g.lineTo(cx + t * s * 0.05 + s * 0.07, cy + s * 0.19); g.stroke();
  };
  $('phTest').onclick = e => { const d = e.target.closest('[data-test]'); if (d) testPhoto(d.dataset.test === 'p'); };
  for (const [t, n] of [['p', 'tall'], ['l', 'wide']]) { const b = document.createElement('button'); b.type = 'button'; b.id = 'dPhoto' + t; b.className = 'wide'; b.textContent = 'Test photo: ' + n; b.onclick = () => { goBack(); testPhoto(t === 'p'); }; $('dev').querySelector('.sh-body').prepend(b); }
  /*@/dev*/
  // before and after: the photo as it lies in the frame, for as long as the button is held
  $('phHold').addEventListener('pointerdown', e => { e.preventDefault(); try { $('phHold').setPointerCapture(e.pointerId); } catch (err) { } hold(true); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) $('phHold').addEventListener(ev, () => hold(false));
  $('phHold').addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') hold(true); }); $('phHold').addEventListener('keyup', () => hold(false)); $('phHold').oncontextmenu = e => e.preventDefault();
  let using = false;
  const use = async () => {
    if (!img || using) return; using = true; try { while (doneGen !== gen) await new Promise(r => setTimeout(r, 20)); } finally { using = false; }
    if (navStack[navStack.length - 1] !== 'paintPhoto' || !sight.data) return; goBack(); P.unplace(); const { nx, ny, data } = sight, keys = [...P.D.tiles.keys()]; for (let i = 0; i < nx * ny; i++) keys.push(P.pkey(i % nx, i / nx | 0));
    P.bulk(keys, list => { list.forEach(k => P.D.tiles.delete(k)); P.D.nx = nx; P.D.ny = ny; for (let p = 0, i = 0; p < nx * ny; p++) for (let l = 0; l < PL; l++) for (let c = 0; c < PC; c++, i++) if (data[i] !== 32) P.lockAt(p % nx * PC + c, (p / nx | 0) * PL + l, data[i]); });
    P.view.refit(); P.say('On the page. Paint over it as you like.', 3500);
    return true;
  };
  $('phUse').onclick = use;
  // straight from the photo to the last step before the wall (hang.js): its letters are made there, for the cut that will hang. The drawing on the page stays as it is
  const kitNow = (set, mine) => { const was = [Q.set, own]; Q.set = set; own = mine; const codes = setCodes(); [Q.set, own] = was; return LP.kitOf(codes, set === 'all'); };
  function hangPic(c, q, p, g, mine) { const lit = LP.light(c), keep = () => new Promise(r => c.toBlob(r, 'image/webp', 0.92)).then(async b => ({ photo: true, type: b.type, bytes: new Uint8Array(await b.arrayBuffer()), Q: q, pos: p, grid: g, own: mine })); return { kind: 'picture', n: 1, nx: g[0], ny: g[1], canvas: () => c, light: () => lit, Q: q, kit: () => kitNow(q.set, mine), base: hvBase(c.width, c.height, p, g[0], g[1]), times: null, keep }; }
  $('phGal').onclick = async () => { if (!img) return; await P.ready(); P.galShow(P.galSource(hangPic(source(), Object.assign({}, Q), Object.assign({}, pos), grid.slice(), own), P.title)); };
  P.photoFrom = async k => { const im = await createImageBitmap(new Blob([k.bytes], { type: k.type })), c = document.createElement('canvas'); c.width = im.width; c.height = im.height; canvas2d(c).drawImage(im, 0, 0); return hangPic(c, k.Q, k.pos, k.grid, k.own); };   // kept on this device when it was hung

  Object.assign(P, { pagesFor, parse, shrink, take, choose, looksDrawn, times });
  P.photoStyle = { BASE, LOOKS, SETS, TUNE };   // gif-import.js: a GIF's frames are made like a photo
  const rowsNow = () => { const { nx, ny, data } = sight, out = []; if (data) for (let l = 0; l < ny * PL; l++) { let s = ''; for (let p = 0; p < nx; p++) { const at = ((l / PL | 0) * nx + p) * BM.PAGE + l % PL * PC; s += String.fromCharCode.apply(null, data.subarray(at, at + PC)); } out.push(s); } return out.join('\n'); };
  /*@dev*/ window.BabelPaint.testScene = P.testScene; /*@/dev*/
  Object.assign(window.BabelPaint, { parse, take, photo: choose, times, preview: rowsNow, stage: { get view() { return pv; }, pos, mover, tabs, tune, get Q() { return Q; }, get size() { return grid.slice(); }, resize } });
  Object.defineProperty(window.BabelPaint, 'working', { get: () => coming > 0 || !!img && doneGen !== gen });
}
