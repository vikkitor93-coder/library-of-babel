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
  // the photo
  // =====================================================================
  const SETS = { all: null, classic: ' .:-=+*#%@', lines: ' .\'`,-_|/\\()=+:^~"<>', letters: ' abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ', digits: ' 0123456789', own: null };
  const SLIDERS = [['zoom', 'Zoom', 0.5, 6, 0.05], ['turn', 'Turn', -45, 45, 1], ['shape', 'Letter shape (height for width 1)', 1.4, 2.6, 0.05], ['bright', 'Brightness', -0.6, 0.6, 0.02], ['contrast', 'Contrast', 0.3, 3, 0.05], ['gamma', 'Gamma', 0.3, 3, 0.05], ['black', 'Black point', 0, 0.8, 0.01], ['white', 'White point', 0.2, 1, 0.01],
    ['sharp', 'Sharpen', 0, 3, 0.1], ['blur', 'Blur (removes noise)', 0, 4, 0.25], ['edge', 'Edge strength', 0, 1, 0.05], ['detail', 'Shape against shade', 0, 1, 0.05], ['amount', 'Dithering strength', 0, 1, 0.05], ['shades', 'Number of shades', 2, 24, 1], ['bg', 'Remove background', 0, 1, 0.05]];
  const BASE = { zoom: 1, turn: 0, shape: 2, bright: 0, contrast: 1, gamma: 1, black: 0, white: 1, sharp: 0.6, blur: 0, edge: 0.35, detail: 0.3, amount: 0.6, shades: 12, bg: 0, dither: 'spread', set: 'all', invert: false };
  const LOOKS = { Photo: {}, Portrait: { gamma: 1.15, contrast: 1.15, blur: 0.5, sharp: 1.2, edge: 0.45, detail: 0.25, amount: 0.4, shades: 14 }, 'Line drawing': { set: 'lines', edge: 0.75, detail: 1, blur: 0.5, sharp: 0, dither: 'none' }, 'Strong contrast': { contrast: 1.8, black: 0.12, white: 0.88, shades: 4, edge: 0.3, detail: 0, dither: 'none' }, Soft: { contrast: 0.85, blur: 1.5, sharp: 0, edge: 0, detail: 0, amount: 1, shades: 8 } };
  let Q = Object.assign({}, BASE), own = ' .oO@', quarter = 0, mirror = false, fill = false, pan = { x: 0, y: 0 }, img = null, src = null, srcKey = '';
  const prev = P.surface(1, 1); let pv = null; const times = { quick: 0, full: 0 }, ACROSS = 20;   // pages each way at most
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const canvas2d = (c, o) => c.getContext('2d', Object.assign({ willReadFrequently: true }, o));   // kept in ordinary memory: a canvas on the graphics chip would be read back for every page

  const row = ([k, label, a, b, s]) => `<div class="ph-s"><label for="ph_${k}"><span>${label}</span><output id="phv_${k}"></output></label><div><input type="range" id="ph_${k}" min="${a}" max="${b}" step="${s}"><button type="button" data-r="${k}" aria-label="Reset ${label}">Reset</button></div></div>`;
  P.sheet('paintPhoto', 'Photo', P.head('Photo into characters') +
    '<div id="phMain"><div id="phBox"><canvas id="phBefore" class="hidden"></canvas><div id="phBusy" class="hidden">Working\u2026</div></div>' +
    '<div class="sh-body" id="phCtl"><div class="row two"><button type="button" id="phPick">Choose a photo</button><button type="button" id="phCam">Take one</button></div>' +
    '<div class="ph-looks">' + Object.keys(LOOKS).map(n => `<button type="button" data-look="${n}">${n}</button>`).join('') + '</div>' +
    '<div class="row two"><label class="f">Pages across<select id="phNx"></select></label><label class="f">Pages down<select id="phNy"></select></label></div>' +
    '<div id="phQuick">' + [1, 2, 3, 5, 9, 20].map(n => `<button type="button" data-size="${n}">${n}x${n}</button>`).join('') + '</div>' +
    '<button type="button" id="phMatch" class="wide">Match the photo\u2019s shape</button><p class="small" id="phLetters" role="status"></p>' +
    /*@dev*/ '<div class="row two hidden" id="phTest"><button type="button" data-test="l">Test photo: wide</button><button type="button" data-test="p">Test photo: tall</button></div>' + /*@/dev*/
    '<label class="f">Letters<select id="phSet"><option value="all">All 95</option><option value="classic">Classic .:-=+*#%@</option><option value="lines">Lines only</option><option value="letters">Letters only</option><option value="digits">Digits only</option><option value="own">My own set</option></select></label>' +
    '<label class="f hidden" id="phOwnL">My own set<input id="phOwn" type="text" maxlength="95" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></label>' +
    '<div class="row two"><button type="button" id="phFill">Whole photo</button><button type="button" id="phTurn">Turn 90</button><button type="button" id="phMirror">Mirror</button><button type="button" id="phInvert">Invert</button></div>' +
    '<p class="small">Drag the preview to move the photo in its frame. Two fingers look closer.</p>' + SLIDERS.slice(0, 12).map(row).join('') +
    '<label class="f">Dithering<select id="phDither"><option value="none">None</option><option value="spread">Spread</option><option value="pattern">Pattern</option></select></label>' + SLIDERS.slice(12).map(row).join('') + '</div></div>' +
    '<div class="pt-bar" id="phBar"><button type="button" id="phNo">Cancel</button><button type="button" id="phHold">Hold: before</button><button type="button" id="phAuto">Auto</button><button type="button" class="pri" id="phUse">Use it</button><button type="button" id="phGal">Put in the gallery</button></div>' +
    '<input id="phFile" type="file" accept="image/*" hidden><input id="phShot" type="file" accept="image/*" capture="environment" hidden>', '', true);

  const setCodes = () => { if (Q.set === 'all') return Array.from({ length: 95 }, (_, i) => 32 + i); const s = codesOf(BM.cleanText(Q.set === 'own' ? own : SETS[Q.set]).text).filter(c => c >= 32); return [...new Set([32].concat(s.length ? s : codesOf(SETS.classic)))]; };

  // the photo, at most 1600 dots a side, with its plain background taken out if asked
  function source() {
    const key = Q.bg + '|' + img.width + 'x' + img.height; if (src && srcKey === key) return src; srcKey = key;
    const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k)); const g = canvas2d(c); g.drawImage(img, 0, 0, c.width, c.height);
    if (Q.bg > 0) {   // from the border inwards, everything near the border's colour
      const s = Math.min(1, 320 / Math.max(c.width, c.height)), m = document.createElement('canvas'); m.width = Math.max(1, Math.round(c.width * s)); m.height = Math.max(1, Math.round(c.height * s)); const mg = m.getContext('2d', { willReadFrequently: true }); mg.drawImage(c, 0, 0, m.width, m.height);
      const W = m.width, H = m.height, d = mg.getImageData(0, 0, W, H).data, edge = []; for (let x = 0; x < W; x++) edge.push(x, (H - 1) * W + x); for (let y = 0; y < H; y++) edge.push(y * W, y * W + W - 1);
      const mid = ch => { const v = edge.map(i => d[i * 4 + ch]).sort((a, b) => a - b); return v[v.length >> 1]; }, bg = [mid(0), mid(1), mid(2)], tol = 12 + Q.bg * 170, near = i => Math.hypot(d[i * 4] - bg[0], d[i * 4 + 1] - bg[1], d[i * 4 + 2] - bg[2]) < tol, seen = new Uint8Array(W * H), stack = edge.filter(near); stack.forEach(i => seen[i] = 1);
      while (stack.length) { const i = stack.pop(), x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && !seen[j] && near(j)) { seen[j] = 1; stack.push(j); } }
      const cut = mg.createImageData(W, H); for (let i = 0; i < W * H; i++) cut.data[i * 4 + 3] = seen[i] ? 255 : 0; mg.putImageData(cut, 0, 0); g.globalCompositeOperation = 'destination-out'; g.drawImage(m, 0, 0, c.width, c.height);
    }
    return (src = c);
  }
  // the photo laid into the frame of the pages (640 dots a page each way), onto g, scaled by k and moved by (ox, oy)
  function lay(g, k, ox, oy, ky) {
    const s = source(), W = prev.nx * 640, H = prev.ny * 640, sq = 2 / Q.shape, turned = quarter % 2 === 1, bw = turned ? s.height : s.width, bh = (turned ? s.width : s.height) * sq, sc = (fill ? Math.max : Math.min)(W / bw, H / bh) * Q.zoom;
    g.setTransform(k, 0, 0, ky || k, ox, oy); g.translate(W * (0.5 + pan.x), H * (0.5 + pan.y)); g.scale(1, sq); g.rotate((quarter * 90 + Q.turn) * Math.PI / 180); g.scale(mirror ? -sc : sc, sc); g.drawImage(s, -s.width / 2, -s.height / 2); g.setTransform(1, 0, 0, 1, 0, 0);
  }
  const work = document.createElement('canvas'), small = document.createElement('canvas');
  const lightOf = d => { const n = d.length / 4, gray = new Float32Array(n); for (let i = 0; i < n; i++) gray[i] = d[i * 4 + 3] < 128 ? -1 : (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255; return gray; };
  function grayPage(px, py) { // one page of the frame, 640 dots each way and a margin of 3
    const m = 3, n = 640 + 2 * m; if (work.width !== n) work.width = work.height = n; const g = canvas2d(work); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, n, n); g.imageSmoothingQuality = 'high';
    lay(g, 1, m - px * 640, m - py * 640); return { gray: lightOf(g.getImageData(0, 0, n, n).data), m };
  }

  // ---------- who does the arithmetic: a worker made from paintCore itself; where none starts or one dies, this page, in short pieces ----------
  const workers = [], jobs = new Map(); let jid = 0, mode = '', probing = null, patience = 30000;
  const lanes = () => mode === 'worker' ? Math.max(1, Math.min(2, (navigator.hardwareConcurrency || 2) - 1)) : 1;   // two at most: each holds some 20 MB while it works
  function spawn(n) {
    const code = paintCore.toString() + '\nconst C=paintCore();let K=null;onmessage=e=>{const d=e.data;if(d.ping){postMessage({id:d.id,pong:1});return;}if(d.kit){const k=d.kit;K=C.kit(k.raw,k.set,k.shades,k.all);return;}const out=C.photo(d.gray,d.m,d.P,K,false,d.px,d.py);postMessage({id:d.id,chars:out},[out.buffer]);};';
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })), w = workers[n] = new Worker(url);
    w.onmessage = e => { const f = jobs.get(e.data.id); if (f) f.done(e.data.chars || true); };
    w.onerror = e => { if (e.preventDefault) e.preventDefault(); for (const f of [...jobs.values()]) if (f.w === w) f.done(null); };
    return w;
  }
  function ask1(w, msg, transfer, ms) { // -> the answer, or null when the worker fails or stays silent
    return new Promise(res => { const id = ++jid, t = setTimeout(() => done(null), ms), done = v => { clearTimeout(t); jobs.delete(id); res(v); }; jobs.set(id, { w, done }); try { w.postMessage(Object.assign({ id }, msg), transfer); } catch (e) { done(null); } });
  }
  const dropWorkers = () => { for (const w of workers) if (w) w.terminate(); workers.length = 0; for (const f of [...jobs.values()]) f.done(null); };
  function probe() { // can a worker made from a blob start here? (some frames forbid it)
    return probing || (probing = (async () => { let ok = false; try { ok = !!await ask1(spawn(0), { ping: 1 }, [], 5000); } catch (e) { } if (!ok) dropWorkers(); if (!mode) mode = ok ? 'worker' : 'slices'; })());
  }
  const pause = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
  let kitNow = null;
  async function kitFor() {
    await P.ready(); const set = setCodes(), key = set.join() + '|' + Q.shades + '|' + (Q.set === 'all');
    if (!kitNow || kitNow.key !== key) kitNow = { key, set, ramp: C.ramp(P.raw, set, Q.shades), msg: { kit: { raw: P.raw, set, shades: Q.shades, all: Q.set === 'all' } }, K: null };
    return kitNow;
  }
  async function convert(px, py, S, kit, lane, g) { // one page in full -> its characters, or null if a newer job has begun
    await probe(); if (g !== gen) return null;
    if (mode === 'worker') {
      const { gray, m } = grayPage(px, py); let w = workers[lane], out = null;
      try { w = w || spawn(lane); if (w.kit !== kit.key) { w.postMessage(kit.msg); w.kit = kit.key; } out = await ask1(w, { gray, m, P: S, px, py }, [gray.buffer], patience); } catch (e) { }
      if (out) return out;
      if (mode === 'worker') { mode = 'slices'; dropWorkers(); logQuiet('Photo worker failed: working in the page'); }
      if (g !== gen) return null;
    }
    await pause(); if (g !== gen) return null;
    kit.K = kit.K || C.kit(P.raw, kit.set, kit.msg.kit.shades, kit.msg.kit.all);
    const { gray, m } = grayPage(px, py), it = C.photoSteps(gray, m, S, kit.K, false, px, py); let t = performance.now();
    for (;;) { const r = it.next(); if (r.done) return r.value; if (performance.now() - t > 4) { await pause(); if (g !== gen) return null; t = performance.now(); } }
  }
  const logQuiet = m => { try { recEvent('error', m); } catch (e) { } };

  // ---------- latest wins: every change begins a new job (gen); a rough picture at once, the full one when things are quiet ----------
  let gen = 0, doneGen = 0, fullT = 0, roughP = null, drag = false, at = { page: 0, of: 0 };
  const order = () => { const out = []; for (let py = 0; py < prev.ny; py++) for (let px = 0; px < prev.nx; px++) out.push([px, py]); return out; };
  function show(px, py, chars) { let t = prev.tiles.get(P.pkey(px, py)); if (!t) { P.setChar(prev, px * PC, py * PL, 64); t = prev.tiles.get(P.pkey(px, py)); } t.chars.set(chars); t.stale = true; }
  const busy = text => { $('phBusy').textContent = text || ''; $('phBusy').classList.toggle('hidden', !text); };
  function stop() { gen++; clearTimeout(fullT); fullT = 0; at = { page: 0, of: 0 }; busy(''); }
  function change(quiet) { // something that shows in the picture has changed
    stop(); if (!img) { doneGen = gen; return; }
    if (drag) return; busy('Working\u2026'); rough(); const g = gen; fullT = setTimeout(() => { fullT = 0; full(g); }, quiet === undefined ? 180 : quiet);
  }
  function rough() { if (!roughP) roughP = (async () => { let g; try { do { g = gen; await roughOnce(); } while (g !== gen && !drag && img); } catch (e) { logError('Photo preview: ' + e.message); } finally { roughP = null; } })(); return roughP; }
  async function roughOnce() { // one dot a letter for the whole picture, in shades: ready in a moment at any size
    const t0 = performance.now(), kit = await kitFor(), nx = prev.nx, ny = prev.ny, W = nx * PC, H = ny * PL, R = kit.ramp, top = R.length - 1;
    if (small.width !== W || small.height !== H) { small.width = W; small.height = H; } const g = canvas2d(small); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.imageSmoothingQuality = 'medium'; lay(g, 1 / 8, 0, 0, 1 / 16);
    const d = g.getImageData(0, 0, W, H).data, S = Object.assign({}, Q), lo = S.black, span = Math.max(0.02, S.white - S.black), ink = S.detail < 0.75 ? 1 : 0.6; let t = performance.now();
    for (let py = 0; py < ny; py++) for (let px = 0; px < nx; px++) {
      const chars = new Uint8Array(PC * PL).fill(32);
      for (let r = 0; r < PL; r++) for (let c = 0; c < PC; c++) {
        const i = ((py * PL + r) * W + px * PC + c) * 4; if (d[i + 3] < 128) continue;
        let x = ((0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255 - lo) / span; x = x < 0 ? 0 : x > 1 ? 1 : x; if (S.gamma !== 1) x = Math.pow(x, 1 / S.gamma); x = (x - 0.5) * S.contrast + 0.5 + S.bright; x = x < 0 ? 0 : x > 1 ? 1 : x;
        chars[r * PC + c] = R[Math.round((S.invert ? x : 1 - x) * ink * top)];
      }
      show(px, py, chars);
      if (performance.now() - t > 8) { pv.all(); await sleep(0); t = performance.now(); if (prev.nx !== nx || prev.ny !== ny || drag) return; }
    }
    pv.all(); times.quick = performance.now() - t0; if (!drag) before(false);
  }
  async function full(g) {
    try {
      await rough(); if (g !== gen) return; const t0 = performance.now(), kit = await kitFor(); await probe(); if (g !== gen) return;
      const S = Object.assign({}, Q), pages = order(); let next = 0, done = 0; at = { page: 0, of: pages.length };
      const count = () => busy(pages.length > 1 ? 'Working\u2026 drawing page ' + done + ' of ' + pages.length : 'Working\u2026'); count();
      await Promise.all(Array.from({ length: Math.min(lanes(), pages.length) }, async (_, lane) => {
        while (next < pages.length && g === gen) { const [x, y] = pages[next++], chars = await convert(x, y, S, kit, lane, g); if (g !== gen || !chars) return; show(x, y, chars); pv.all(); at.page = ++done; count(); await sleep(0); }
      }));
      if (g === gen) { doneGen = g; times.full = performance.now() - t0; busy(''); }
    } catch (e) { if (g === gen) { doneGen = g; busy(''); toast('The photo could not be turned into letters: ' + e.message, 4000); } logError('Photo: ' + e.message); }
  }

  // ---------- while the photo is being moved: the photo itself in its pages, at the screen's pace ----------
  let liveRaf = 0, liveT = 0;
  function live() { if (!drag) { drag = true; stop(); } if (!liveRaf) liveRaf = requestAnimationFrame(() => { liveRaf = 0; if (drag) before(true); }); }
  function settle() { clearTimeout(liveT); if (!drag) return; drag = false; change(0); }
  function values() {
    for (const [k, , , , s] of SLIDERS) { $('ph_' + k).value = Q[k]; $('phv_' + k).textContent = s >= 1 ? String(Math.round(Q[k])) : Number(Q[k]).toFixed(2); }
    $('phSet').value = Q.set; $('phDither').value = Q.dither; $('phOwnL').classList.toggle('hidden', Q.set !== 'own'); $('phInvert').classList.toggle('on', Q.invert); $('phMirror').classList.toggle('on', mirror); $('phFill').textContent = fill ? 'Fill frame' : 'Whole photo';
  }
  // black and white points and gamma from the photo's own darkest, lightest and middle
  function auto() {
    if (!img) return; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(source(), 0, 0, 128, 128); const d = g.getImageData(0, 0, 128, 128).data, v = [];
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) v.push((0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255); v.sort((a, b) => a - b); if (v.length < 9) return;
    const at = q => v[Math.floor(q * (v.length - 1))], lo = Math.min(0.8, at(0.02)), hi = Math.max(lo + 0.2, at(0.98)), mid = Math.max(0.03, Math.min(0.97, (at(0.5) - lo) / (hi - lo)));
    Q.black = Math.round(lo * 100) / 100; Q.white = Math.round(Math.min(1, hi) * 100) / 100; Q.gamma = Math.round(Math.max(0.6, Math.min(1.8, Math.log(mid) / Math.log(0.58))) * 20) / 20; Q.bright = 0; Q.contrast = 1; values(); change();
  }
  function frameSize(nx, ny) { if (nx === prev.nx && ny === prev.ny) return false; stop(); prev.nx = nx; prev.ny = ny; prev.tiles.clear(); if (pv) pv.refit(); return true; }
  // the pages whose shape is the photo's: a page is 80 x 40 letters, each Q.shape times as high as wide, so a page is 2 wide for Q.shape high
  function fitting() {
    if (!img) return null; const turned = quarter % 2 === 1; return pagesFor((turned ? img.height : img.width) / (turned ? img.width : img.height) * Q.shape / 2, prev.nx, prev.ny);
  }
  function pagesFor(r, nx, ny, least) { // r: the picture's width to height, in pages. nx, ny: the size now, kept if it fits
    const off = (x, y) => Math.abs(Math.log(x / y / r));
    if (off(nx, ny) < 0.08) return [nx, ny];
    const most = Math.min(ACROSS, Math.max(least || 4, nx, ny)); let best = [1, 1];
    for (let x = 1; x <= most; x++) for (let y = 1; y <= most; y++) { const d = off(x, y) - off(best[0], best[1]); if (d < -0.02 || d < 0.02 && Math.max(x, y) > Math.max(...best)) best = [x, y]; }
    return best;
  }
  function sizes() {
    const opt = n => Array.from({ length: Math.max(ACROSS, n) }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('');
    $('phNx').innerHTML = opt(prev.nx); $('phNy').innerHTML = opt(prev.ny); $('phNx').value = prev.nx; $('phNy').value = prev.ny;
    $('phLetters').textContent = prev.nx + ' x ' + prev.ny + ' pages: ' + BM.fmtInt(prev.nx * PC) + ' x ' + BM.fmtInt(prev.ny * PL) + ' letters.';
    $('phQuick').querySelectorAll('button').forEach(b => b.classList.toggle('on', prev.nx === +b.dataset.size && prev.ny === +b.dataset.size));
    const f = fitting(); $('phMatch').disabled = !f || f[0] === prev.nx && f[1] === prev.ny; $('phMatch').textContent = !f ? 'Match the photo\u2019s shape' : $('phMatch').disabled ? 'The pages match the photo\u2019s shape' : 'Match the photo\u2019s shape: ' + f[0] + ' x ' + f[1];
  }
  function resize(nx, ny) { if (frameSize(Math.min(ACROSS, nx), Math.min(ACROSS, ny))) change(0); sizes(); }
  let loads = 0;
  async function choose(file) {
    const url = URL.createObjectURL(file), im = new Image(), mine = ++loads; let c;
    try { im.src = url; await im.decode(); c = document.createElement('canvas'); const k = Math.min(1, 2000 / Math.max(im.naturalWidth, im.naturalHeight)); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k)); canvas2d(c).drawImage(im, 0, 0, c.width, c.height); }
    catch (e) { toast('That picture could not be read.'); return; } finally { URL.revokeObjectURL(url); }
    if (mine !== loads) return;   // a later photo was chosen meanwhile
    stop(); img = c; src = null; pan = { x: 0, y: 0 }; quarter = 0; mirror = false; Q.zoom = 1; Q.turn = 0; prev.tiles.clear(); const f = fitting(); frameSize(f[0], f[1]); await open(); change(0);
  }
  async function open() {
    openSheet('paintPhoto'); await P.ready();
    if (!pv) {
      let from = null;
      const drop = () => { from = null; settle(); };
      pv = P.makeView($('phBox'), () => prev, {
        down: p => { from = { x: p.x, y: p.y, px: pan.x, py: pan.y }; },
        move: l => { const p = l[l.length - 1]; if (!from || !img) return; pan.x = from.px + (p.x - from.x) / (prev.nx * 640); pan.y = from.py + (p.y - from.y) / (prev.ny * 640); live(); },
        up: drop, cancel: drop
      });
      pv.lines = true;
    }
    sizes(); values(); pv.all(); $('phUse').disabled = $('phGal').disabled = $('phHold').disabled = $('phAuto').disabled = !img;
    /*@dev*/ $('phTest').classList.toggle('hidden', !devOn); /*@/dev*/
  }
  $('ptPhoto').onclick = async () => { if (!img) { frameSize(Math.min(ACROSS, P.D.nx), Math.min(ACROSS, P.D.ny)); prev.tiles.clear(); } await open(); if (!img) $('phFile').click(); else change(0); };
  $('phPick').onclick = () => $('phFile').click(); $('phCam').onclick = () => $('phShot').click();
  for (const id of ['phFile', 'phShot']) $(id).onchange = () => { const f = $(id).files[0]; $(id).value = ''; if (f) choose(f); };
  const MOVES = { zoom: 1, turn: 1 };   // these move the photo: shown live like a drag, drawn in letters on letting go
  $('phCtl').addEventListener('input', e => { const k = e.target.id.slice(3); if (e.target.type !== 'range') return; Q[k] = +e.target.value; values(); if (MOVES[k] && img) { live(); clearTimeout(liveT); liveT = setTimeout(settle, 500); } else change(); });
  $('phCtl').addEventListener('change', e => { if (e.target.type !== 'range') return; if (MOVES[e.target.id.slice(3)]) settle(); else if (e.target.id === 'ph_shape') sizes(); });
  $('phCtl').addEventListener('click', e => {
    const r = e.target.closest('[data-r]'), l = e.target.closest('[data-look]'), s = e.target.closest('[data-size]');
    if (r) { Q[r.dataset.r] = BASE[r.dataset.r]; values(); change(); sizes(); }
    if (l) { const keep = { zoom: Q.zoom, turn: Q.turn, shape: Q.shape, bg: Q.bg, invert: Q.invert }; Q = Object.assign({}, BASE, LOOKS[l.dataset.look], keep); values(); $('phCtl').querySelectorAll('[data-look]').forEach(b => b.classList.toggle('on', b === l)); change(); }
    if (s) resize(+s.dataset.size, +s.dataset.size);
    /*@dev*/ const d = e.target.closest('[data-test]'); if (d) testPhoto(d.dataset.test === 'p'); /*@/dev*/
  });
  $('phNx').onchange = $('phNy').onchange = () => resize(+$('phNx').value, +$('phNy').value);
  $('phMatch').onclick = () => { const f = fitting(); if (f) resize(f[0], f[1]); };
  $('phSet').onchange = () => { Q.set = $('phSet').value; values(); change(); }; $('phDither').onchange = () => { Q.dither = $('phDither').value; change(); };
  $('phOwn').value = own; $('phOwn').oninput = () => { own = $('phOwn').value; change(); };
  $('phFill').onclick = () => { fill = !fill; values(); change(); }; $('phTurn').onclick = () => { quarter = (quarter + 1) % 4; sizes(); change(); }; $('phMirror').onclick = () => { mirror = !mirror; values(); change(); }; $('phInvert').onclick = () => { Q.invert = !Q.invert; values(); change(); };
  $('phAuto').onclick = auto; $('phNo').onclick = () => goBack();
  /*@dev*/
  // a made-up photo, wide or tall, to try the importer with
  function testPhoto(tall) {
    const c = document.createElement('canvas'); c.width = tall ? 900 : 1600; c.height = tall ? 1600 : 900; const W = c.width, H = c.height, g = c.getContext('2d'), s = Math.min(W, H), sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#fafafa'); sky.addColorStop(1, '#9a9a9a'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    const ball = g.createRadialGradient(W * 0.4, H * 0.4, s * 0.02, W * 0.5, H * 0.5, s * 0.4); ball.addColorStop(0, '#eee'); ball.addColorStop(1, '#111'); g.fillStyle = ball; g.beginPath(); g.arc(W / 2, H / 2, s * 0.38, 0, 7); g.fill(); g.strokeStyle = '#000'; g.lineWidth = s * 0.02; g.strokeRect(s * 0.04, s * 0.04, W - s * 0.08, H - s * 0.08); g.beginPath(); g.moveTo(0, H); g.lineTo(W, 0); g.stroke();
    c.toBlob(b => choose(b), 'image/png');
  }
  /*@/dev*/
  // before and after: the photo as it lies in the frame, for as long as the button is held
  const before = on => { const c = $('phBefore'); c.classList.toggle('hidden', !on); if (!on || !img) return; const dpr = window.devicePixelRatio || 1, w = $('phBox').clientWidth, h = $('phBox').clientHeight; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); const g = c.getContext('2d'); g.fillStyle = '#2b2824'; g.fillRect(0, 0, c.width, c.height); g.save(); g.beginPath(); g.rect(pv.x * dpr, pv.y * dpr, prev.nx * 640 * pv.k * dpr, prev.ny * 640 * pv.k * dpr); g.fillStyle = '#fffcf4'; g.fill(); g.clip(); lay(g, pv.k * dpr, pv.x * dpr, pv.y * dpr); g.restore();
    g.strokeStyle = 'rgba(110,26,28,.5)'; g.beginPath(); for (let i = 0; i <= prev.nx; i++) { const x = (pv.x + i * 640 * pv.k) * dpr; g.moveTo(x, pv.y * dpr); g.lineTo(x, (pv.y + prev.ny * 640 * pv.k) * dpr); } for (let j = 0; j <= prev.ny; j++) { const y = (pv.y + j * 640 * pv.k) * dpr; g.moveTo(pv.x * dpr, y); g.lineTo((pv.x + prev.nx * 640 * pv.k) * dpr, y); } g.stroke(); };
  $('phHold').addEventListener('pointerdown', e => { e.preventDefault(); try { $('phHold').setPointerCapture(e.pointerId); } catch (err) { } before(true); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) $('phHold').addEventListener(ev, () => before(false));
  $('phHold').addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') before(true); }); $('phHold').addEventListener('keyup', () => before(false)); $('phHold').oncontextmenu = e => e.preventDefault();
  let using = false;
  const use = async () => {
    if (!img || using) return; using = true; try { settle(); while (doneGen !== gen) await sleep(50); } finally { using = false; }
    if (navStack[navStack.length - 1] !== 'paintPhoto') return; goBack(); P.unplace(); const keys = [...P.D.tiles.keys(), ...order().map(([x, y]) => P.pkey(x, y))];
    P.bulk(keys, list => { list.forEach(k => P.D.tiles.delete(k)); P.D.nx = prev.nx; P.D.ny = prev.ny; for (let gy = 0; gy < prev.ny * PL; gy++) for (let gx = 0; gx < prev.nx * PC; gx++) { const c = P.charOf(prev, gx, gy); if (c !== 32) P.lockAt(gx, gy, c); } });
    P.view.refit(); P.say('On the page. Paint over it as you like.', 3500);
    return true;
  };
  $('phUse').onclick = use;
  $('phGal').onclick = async () => { if (await use()) $('ptGal').click(); };   // straight from the photo: on the page, then the gallery's own panel

  Object.assign(P, { pagesFor, parse, shrink, take, choose, looksDrawn, times, prev });
  P.photoStyle = { BASE, LOOKS, SETS };   // gif-import.js: a GIF's frames are made like a photo
  Object.assign(window.BabelPaint, { parse, take, photo: choose, times, preview: () => P.rowsOf(prev).join('\n') });
  Object.defineProperty(window.BabelPaint, 'working', { get: () => !!img && doneGen !== gen });
  /*@dev*/ window.BabelPaint.engine = { get mode() { return mode; }, set mode(v) { dropWorkers(); mode = v; }, set patience(v) { patience = v; }, get job() { return gen; }, get done() { return doneGen; }, get at() { return at; }, get pan() { return pan; }, kill: () => { for (const w of workers) if (w) w.terminate(); } }; /*@/dev*/
}
