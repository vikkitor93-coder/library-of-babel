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
  const prev = P.surface(1, 1); let pv = null, gen = 0, busy = false, again = false; const times = { quick: 0, full: 0 };

  const row = ([k, label, a, b, s]) => `<div class="ph-s"><label for="ph_${k}"><span>${label}</span><output id="phv_${k}"></output></label><div><input type="range" id="ph_${k}" min="${a}" max="${b}" step="${s}"><button type="button" data-r="${k}" aria-label="Reset ${label}">Reset</button></div></div>`;
  P.sheet('paintPhoto', 'Photo', P.head('Photo into characters') +
    '<div id="phMain"><div id="phBox"><canvas id="phBefore" class="hidden"></canvas><div id="phBusy" class="hidden">Working\u2026</div></div>' +
    '<div class="sh-body" id="phCtl"><div class="row two"><button type="button" id="phPick">Choose a photo</button><button type="button" id="phCam">Take one</button></div>' +
    '<div class="ph-looks">' + Object.keys(LOOKS).map(n => `<button type="button" data-look="${n}">${n}</button>`).join('') + '</div>' +
    '<div class="row two"><label class="f">Size in pages<select id="phSize"></select></label><label class="f">Letters<select id="phSet"><option value="all">All 95</option><option value="classic">Classic .:-=+*#%@</option><option value="lines">Lines only</option><option value="letters">Letters only</option><option value="digits">Digits only</option><option value="own">My own set</option></select></label></div>' +
    '<label class="f hidden" id="phOwnL">My own set<input id="phOwn" type="text" maxlength="95" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></label>' +
    '<div class="row two"><button type="button" id="phFill">Whole photo</button><button type="button" id="phTurn">Turn 90</button><button type="button" id="phMirror">Mirror</button><button type="button" id="phInvert">Invert</button></div>' +
    '<p class="small">Drag the preview to move the photo in its frame. Two fingers look closer.</p>' + SLIDERS.slice(0, 12).map(row).join('') +
    '<label class="f">Dithering<select id="phDither"><option value="none">None</option><option value="spread">Spread</option><option value="pattern">Pattern</option></select></label>' + SLIDERS.slice(12).map(row).join('') + '</div></div>' +
    '<div class="pt-bar" id="phBar"><button type="button" id="phNo">Cancel</button><button type="button" id="phHold">Hold: before</button><button type="button" id="phAuto">Auto</button><button type="button" class="pri" id="phUse">Use it</button></div>' +
    '<input id="phFile" type="file" accept="image/*" hidden><input id="phShot" type="file" accept="image/*" capture="environment" hidden>', '', true);

  // the worker that does the arithmetic, made from paintCore itself
  const workers = []; let jid = 0, kitKey = '', lastKit = null; const jobs = new Map(), many = () => Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
  function workerAt(n) {
    if (!workers[n]) {
      const code = paintCore.toString() + '\nconst C=paintCore();let K=null;onmessage=e=>{const d=e.data;if(d.kit){const k=d.kit;K=C.kit(k.raw,k.set,k.shades,k.all);return;}const out=C.photo(d.gray,d.m,d.P,K,d.quick,d.px,d.py);postMessage({id:d.id,chars:out},[out.buffer]);};';
      const worker = workers[n] = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))); worker.onmessage = e => { const f = jobs.get(e.data.id); if (f) { jobs.delete(e.data.id); f(e.data.chars); } }; worker.onerror = e => logError('Photo worker: ' + (e.message || 'error'));
      if (lastKit) worker.postMessage(lastKit);
    }
    return workers[n];
  }
  const setCodes = () => { if (Q.set === 'all') return Array.from({ length: 95 }, (_, i) => 32 + i); const s = codesOf(BM.cleanText(Q.set === 'own' ? own : SETS[Q.set]).text).filter(c => c >= 32); return [...new Set([32].concat(s.length ? s : codesOf(SETS.classic)))]; };

  // the photo, at most 1600 dots a side, with its plain background taken out if asked
  function source() {
    const key = Q.bg + '|' + img.width + 'x' + img.height; if (src && srcKey === key) return src; srcKey = key;
    const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k)); const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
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
  function lay(g, k, ox, oy) {
    const s = source(), W = prev.nx * 640, H = prev.ny * 640, sq = 2 / Q.shape, turned = quarter % 2 === 1, bw = turned ? s.height : s.width, bh = (turned ? s.width : s.height) * sq, sc = (fill ? Math.max : Math.min)(W / bw, H / bh) * Q.zoom;
    g.setTransform(k, 0, 0, k, ox, oy); g.translate(W * (0.5 + pan.x), H * (0.5 + pan.y)); g.scale(1, sq); g.rotate((quarter * 90 + Q.turn) * Math.PI / 180); g.scale(mirror ? -sc : sc, sc); g.drawImage(s, -s.width / 2, -s.height / 2); g.setTransform(1, 0, 0, 1, 0, 0);
  }
  const work = document.createElement('canvas');
  function grayPage(px, py, quick) {
    const m = quick ? 0 : 3, n = quick ? 160 : 640 + 2 * m, k = quick ? 0.25 : 1; if (work.width !== n) work.width = work.height = n; const g = work.getContext('2d', { willReadFrequently: true }); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, n, n); g.imageSmoothingQuality = 'high';
    lay(g, k, m - px * 640 * k, m - py * 640 * k); const d = g.getImageData(0, 0, n, n).data, gray = new Float32Array(n * n); for (let i = 0; i < n * n; i++) gray[i] = d[i * 4 + 3] < 128 ? -1 : (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255;
    return { gray, m };
  }
  function job(px, py, quick, n) {
    const { gray, m } = grayPage(px, py, quick), id = ++jid;
    return new Promise(res => { jobs.set(id, res); workerAt(n || 0).postMessage({ id, gray, m, P: Q, quick, px, py }, [gray.buffer]); });
  }
  const order = () => { const out = []; for (let py = 0; py < prev.ny; py++) for (let px = 0; px < prev.nx; px++) out.push([px, py]); return out; };
  function show(px, py, chars) { let t = prev.tiles.get(P.pkey(px, py)); if (!t) { P.setChar(prev, px * PC, py * PL, 64); t = prev.tiles.get(P.pkey(px, py)); } t.chars.set(chars); t.stale = true; pv.all(); }
  // the newest settings are always worked out; a large picture first roughly (shades only), then page by page in full
  async function run() {
    gen++; if (!img) return; if (busy) { again = true; return; } busy = true; $('phBusy').classList.remove('hidden');
    try {
      do {
        again = false; const t0 = performance.now(), set = setCodes(), key = set.join() + '|' + Q.shades; await P.ready();
        if (key !== kitKey) { kitKey = key; lastKit = { kit: { raw: P.raw, set, shades: Q.shades, all: Q.set === 'all' } }; workers.forEach(w => w.postMessage(lastKit)); }
        const pages = order(), side = pages.length > 9 ? many() : 1;
        // every page once, `side` of them at a time, each on its own worker; a newer setting stops a picture of several pages
        const each = async (quick, note) => { let next = 0, done = 0; await Promise.all(Array.from({ length: side }, async (_, w) => { while (next < pages.length && !(again && pages.length > 1)) { const [x, y] = pages[next++]; show(x, y, await job(x, y, quick, w)); if (note) note(++done); if (pages.length > 4) await new Promise(r => setTimeout(r, 0)); } })); };
        if (pages.length > 2) { await each(true); times.quick = performance.now() - t0; }
        if (again) continue;
        await each(false, n => { $('phBusy').textContent = pages.length > 1 ? 'Working\u2026 page ' + n + ' of ' + pages.length : 'Working\u2026'; });
        if (!again) times.full = performance.now() - t0;
      } while (again);
    } finally { busy = false; $('phBusy').classList.add('hidden'); }
  }
  let soon = 0; const later = () => { if (!soon) soon = setTimeout(() => { soon = 0; run(); }, 30); };
  function values() {
    for (const [k, , , , s] of SLIDERS) { $('ph_' + k).value = Q[k]; $('phv_' + k).textContent = s >= 1 ? String(Math.round(Q[k])) : Number(Q[k]).toFixed(2); }
    $('phSet').value = Q.set; $('phDither').value = Q.dither; $('phOwnL').classList.toggle('hidden', Q.set !== 'own'); $('phInvert').classList.toggle('on', Q.invert); $('phMirror').classList.toggle('on', mirror); $('phFill').textContent = fill ? 'Fill frame' : 'Whole photo';
  }
  // black and white points and gamma from the photo's own darkest, lightest and middle
  function auto() {
    if (!img) return; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(source(), 0, 0, 128, 128); const d = g.getImageData(0, 0, 128, 128).data, v = [];
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) v.push((0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255); v.sort((a, b) => a - b); if (v.length < 9) return;
    const at = q => v[Math.floor(q * (v.length - 1))], lo = Math.min(0.8, at(0.02)), hi = Math.max(lo + 0.2, at(0.98)), mid = Math.max(0.03, Math.min(0.97, (at(0.5) - lo) / (hi - lo)));
    Q.black = Math.round(lo * 100) / 100; Q.white = Math.round(Math.min(1, hi) * 100) / 100; Q.gamma = Math.round(Math.max(0.6, Math.min(1.8, Math.log(mid) / Math.log(0.58))) * 20) / 20; Q.bright = 0; Q.contrast = 1; values(); later();
  }
  function frameSize(v) { const [nx, ny] = v.split('x').map(Number); if (nx === prev.nx && ny === prev.ny) return; prev.nx = nx; prev.ny = ny; prev.tiles.clear(); if (pv) pv.refit(); }
  function sizes() {
    const now = P.D.nx + 'x' + P.D.ny, list = [...new Set([now, '1x1', '2x2', '3x3', '5x5', '9x9', '20x20', prev.nx + 'x' + prev.ny])];
    $('phSize').innerHTML = list.map(v => { const [x, y] = v.split('x'); return `<option value="${v}">${v} (${x * PC} x ${y * PL} letters)</option>`; }).join(''); $('phSize').value = prev.nx + 'x' + prev.ny;
  }
  async function choose(file) {
    const url = URL.createObjectURL(file), im = new Image();
    try { im.src = url; await im.decode(); const c = document.createElement('canvas'), k = Math.min(1, 2000 / Math.max(im.naturalWidth, im.naturalHeight)); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); img = c; }
    catch (e) { toast('That picture could not be read.'); return; } finally { URL.revokeObjectURL(url); }
    src = null; pan = { x: 0, y: 0 }; quarter = 0; mirror = false; Q.zoom = 1; Q.turn = 0; prev.tiles.clear(); await open(); run();
  }
  async function open() {
    openSheet('paintPhoto'); await P.ready();
    if (!pv) {
      let from = null;
      pv = P.makeView($('phBox'), () => prev, {
        down: p => { from = { x: p.x, y: p.y, px: pan.x, py: pan.y }; },
        move: l => { const p = l[l.length - 1]; if (!from) return; pan.x = from.px + (p.x - from.x) / (prev.nx * 640); pan.y = from.py + (p.y - from.y) / (prev.ny * 640); later(); },
        up: () => { from = null; }, cancel: () => { from = null; }
      });
      pv.lines = true;
    }
    sizes(); values(); pv.all(); $('phUse').disabled = $('phHold').disabled = $('phAuto').disabled = !img;
  }
  $('ptPhoto').onclick = async () => { if (!img) { prev.nx = P.D.nx; prev.ny = P.D.ny; prev.tiles.clear(); } await open(); if (!img) $('phFile').click(); else run(); };
  $('phPick').onclick = () => $('phFile').click(); $('phCam').onclick = () => $('phShot').click();
  for (const id of ['phFile', 'phShot']) $(id).onchange = () => { const f = $(id).files[0]; $(id).value = ''; if (f) choose(f); };
  $('phCtl').addEventListener('input', e => { const k = e.target.id.slice(3); if (e.target.type === 'range') { Q[k] = +e.target.value; values(); later(); } });
  $('phCtl').addEventListener('click', e => {
    const r = e.target.closest('[data-r]'), l = e.target.closest('[data-look]');
    if (r) { Q[r.dataset.r] = BASE[r.dataset.r]; values(); later(); }
    if (l) { const keep = { zoom: Q.zoom, turn: Q.turn, shape: Q.shape, bg: Q.bg, invert: Q.invert }; Q = Object.assign({}, BASE, LOOKS[l.dataset.look], keep); values(); $('phCtl').querySelectorAll('[data-look]').forEach(b => b.classList.toggle('on', b === l)); later(); }
  });
  $('phSize').onchange = () => { frameSize($('phSize').value); later(); };
  $('phSet').onchange = () => { Q.set = $('phSet').value; values(); later(); }; $('phDither').onchange = () => { Q.dither = $('phDither').value; later(); };
  $('phOwn').value = own; $('phOwn').oninput = () => { own = $('phOwn').value; later(); };
  $('phFill').onclick = () => { fill = !fill; values(); later(); }; $('phTurn').onclick = () => { quarter = (quarter + 1) % 4; later(); }; $('phMirror').onclick = () => { mirror = !mirror; values(); later(); }; $('phInvert').onclick = () => { Q.invert = !Q.invert; values(); later(); };
  $('phAuto').onclick = auto; $('phNo').onclick = () => goBack();
  // before and after: the photo as it lies in the frame, for as long as the button is held
  const before = on => { const c = $('phBefore'); c.classList.toggle('hidden', !on); if (!on || !img) return; const dpr = window.devicePixelRatio || 1, w = $('phBox').clientWidth, h = $('phBox').clientHeight; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); const g = c.getContext('2d'); g.fillStyle = '#2b2824'; g.fillRect(0, 0, c.width, c.height); g.save(); g.beginPath(); g.rect(pv.x * dpr, pv.y * dpr, prev.nx * 640 * pv.k * dpr, prev.ny * 640 * pv.k * dpr); g.fillStyle = '#fffcf4'; g.fill(); g.clip(); lay(g, pv.k * dpr, pv.x * dpr, pv.y * dpr); g.restore(); };
  $('phHold').addEventListener('pointerdown', e => { e.preventDefault(); try { $('phHold').setPointerCapture(e.pointerId); } catch (err) { } before(true); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) $('phHold').addEventListener(ev, () => before(false));
  $('phHold').addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') before(true); }); $('phHold').addEventListener('keyup', () => before(false)); $('phHold').oncontextmenu = e => e.preventDefault();
  $('phUse').onclick = async () => {
    if (!img) return; while (busy) await new Promise(r => setTimeout(r, 50));
    goBack(); P.unplace(); const keys = [...P.D.tiles.keys(), ...order().map(([x, y]) => P.pkey(x, y))];
    P.bulk(keys, list => { list.forEach(k => P.D.tiles.delete(k)); P.D.nx = prev.nx; P.D.ny = prev.ny; for (let gy = 0; gy < prev.ny * PL; gy++) for (let gx = 0; gx < prev.nx * PC; gx++) { const c = P.charOf(prev, gx, gy); if (c !== 32) P.lockAt(gx, gy, c); } });
    P.view.refit(); P.say('On the page. Paint over it as you like.', 3500);
  };

  Object.assign(P, { parse, shrink, take, choose, looksDrawn, times, prev });
  Object.assign(window.BabelPaint, { parse, take, photo: choose, times, preview: () => P.rowsOf(prev).join('\n') });
  Object.defineProperty(window.BabelPaint, 'working', { get: () => busy || !!soon });
}
