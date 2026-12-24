// =====================================================================
// Paint a page: a GIF. Every frame becomes a drawing in letters, made like a photo's; the frames stand on consecutive pages, frame after frame,
// W x H pages each, and a GIF of more than 410 pages goes on in the next volumes, like any long text. Nothing leaves the device.
// Decoded by the browser's ImageDecoder where there is one, else by the small decoder below. Player: flipbook.js.
// =====================================================================
{
  const P = PT, C = P.C, PC = BM.COLS, PL = BM.LINES, PN = BM.PAGE, PAGES = BM.PAGES, MAXBOOKS = 10, MAXFRAMES = 2000, BUDGET = 24e6;
  const rest = () => new Promise(r => setTimeout(r, 0));
  const delayMs = ms => ms <= 10 ? 100 : Math.round(ms);   // as browsers play it: a delay of nothing means a tenth of a second

  // ---------- reading a GIF: the logical screen as it stands after every frame (disposal and transparency applied) ----------
  async function readGif(u, emit, alive) {
    if (u.length < 13 || String.fromCharCode(u[0], u[1], u[2], u[3]) !== 'GIF8') throw new Error('not a GIF');
    const W = u[6] | u[7] << 8, H = u[8] | u[9] << 8; if (!W || !H || W * H > 16e6) throw new Error('its size is ' + W + ' x ' + H);
    let at = 13; const table = n => { const t = u.subarray(at, at + n * 3); at += n * 3; return t; }, global = u[10] & 128 ? table(2 << (u[10] & 7)) : null;
    const screen = new Uint8ClampedArray(W * H * 4), skip = () => { while (at < u.length && u[at]) at += u[at] + 1; at++; };
    let gce = { disposal: 0, delay: 0, clear: -1 }, frames = 0;
    while (at < u.length && frames < MAXFRAMES && alive()) {
      const kind = u[at++];
      if (kind === 0x3b) break;
      if (kind === 0x21) { if (u[at++] === 0xf9 && u[at] >= 4) gce = { disposal: u[at + 1] >> 2 & 7, delay: (u[at + 2] | u[at + 3] << 8) * 10, clear: u[at + 1] & 1 ? u[at + 4] : -1 }; skip(); continue; }
      if (kind !== 0x2c) break;
      const x = u[at] | u[at + 1] << 8, y = u[at + 2] | u[at + 3] << 8, w = u[at + 4] | u[at + 5] << 8, h = u[at + 6] | u[at + 7] << 8, packed = u[at + 8]; at += 9;
      const pal = packed & 128 ? table(2 << (packed & 7)) : global; if (!pal || w * h > 16e6) break;
      const min = u[at++]; if (min < 1 || min > 8) break;
      const data = []; let len = 0; while (at < u.length && u[at]) { const n = u[at++]; data.push(u.subarray(at, at + n)); len += n; at += n; } at++;
      const bytes = new Uint8Array(len); let o = 0; for (const d of data) { bytes.set(d, o); o += d.length; }
      const px = lzw(bytes, min, w * h), before = gce.disposal === 3 ? screen.slice() : null;
      // interlaced: the rows come in four passes
      const rows = []; if (packed & 64) { for (const [a, s] of [[0, 8], [4, 8], [2, 4], [1, 2]]) for (let r = a; r < h; r += s) rows.push(r); }
      for (let i = 0; i < w * h; i++) {
        const c = px.out[i]; if (i >= px.n) break; if (c === gce.clear) continue; const row = i / w | 0, X = x + i % w, Y = y + (packed & 64 ? rows[row] : row); if (X >= W || Y >= H) continue;
        const q = (Y * W + X) * 4; screen[q] = pal[c * 3]; screen[q + 1] = pal[c * 3 + 1]; screen[q + 2] = pal[c * 3 + 2]; screen[q + 3] = 255;
      }
      await emit(screen, W, H, delayMs(gce.delay)); frames++;
      if (gce.disposal === 2) for (let Y = y; Y < Math.min(H, y + h); Y++) screen.fill(0, (Y * W + x) * 4, (Y * W + Math.min(W, x + w)) * 4);
      else if (before) screen.set(before);
      gce = { disposal: 0, delay: 0, clear: -1 };
    }
    if (!frames) throw new Error('no picture in it');
  }
  function lzw(bytes, min, size) {
    const out = new Uint8Array(size), prefix = new Int16Array(4096), suffix = new Uint8Array(4096), stack = new Uint8Array(4097), clear = 1 << min, end = clear + 1;
    for (let i = 0; i < clear; i++) suffix[i] = i;
    let bits = min + 1, next = clear + 2, prev = -1, first = 0, acc = 0, have = 0, at = 0, n = 0;
    while (n < size) {
      while (have < bits && at < bytes.length) { acc |= bytes[at++] << have; have += 8; }
      if (have < bits) break;
      let code = acc & ((1 << bits) - 1); acc >>>= bits; have -= bits;
      if (code === clear) { bits = min + 1; next = clear + 2; prev = -1; continue; }
      if (code === end || code > next || (code === next && prev < 0)) break;
      let sp = 0, c = code; if (code === next) { stack[sp++] = first; c = prev; }
      while (c >= clear + 2 && sp < 4096) { stack[sp++] = suffix[c]; c = prefix[c]; }
      first = suffix[c]; stack[sp++] = first;
      while (sp && n < size) out[n++] = stack[--sp];
      if (prev >= 0 && next < 4096) { prefix[next] = prev; suffix[next] = first; next++; if (next === 1 << bits && bits < 12) bits++; }
      prev = code;
    }
    return { out, n };
  }
  // -> { w, h, frames: [canvas], delays: [ms], via }. The frames are kept no larger than the letters can show, and all of them within a phone's memory
  async function decode(buf, note, alive) {
    const u = new Uint8Array(buf), frames = [], delays = [], head = () => u[6] | u[7] << 8;
    if (u.length < 13 || String.fromCharCode(u[0], u[1], u[2], u[3]) !== 'GIF8') throw new Error('not a GIF');
    let count = 0; const keep = (source, w, h, ms, n) => {
      const k = Math.min(1, 1280 / Math.max(w, h), Math.sqrt(BUDGET / (w * h * Math.max(1, n)))), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(source, 0, 0, c.width, c.height); frames.push(c); delays.push(ms);
    };
    let supported = false; try { supported = !!window.ImageDecoder && !window.__noImageDecoder && await ImageDecoder.isTypeSupported('image/gif'); } catch (e) { }
    if (supported) {
      let dec = null;
      try {
        dec = new ImageDecoder({ data: buf.slice(0), type: 'image/gif' }); await dec.tracks.ready; await dec.completed; count = Math.min(MAXFRAMES, dec.tracks.selectedTrack.frameCount);
        for (let i = 0; i < count && alive(); i++) { const { image } = await dec.decode({ frameIndex: i }); keep(image, image.displayWidth, image.displayHeight, delayMs((image.duration || 0) / 1000), count); image.close(); if (i % 4 === 3) { note('Reading frame ' + (i + 1) + ' of ' + count); await rest(); } }
        if (frames.length) return { frames, delays, via: 'ImageDecoder' };
      } catch (e) { logError('GIF: the browser\u2019s decoder failed (' + e.message + '); trying our own'); }
      finally { if (dec) dec.close(); }
      frames.length = 0; delays.length = 0;
    }
    const scratch = document.createElement('canvas'), sg = scratch.getContext('2d'); let t = performance.now();
    // how many frames there are is not written in a GIF: count them roughly from the file for the memory's share
    let guess = 0; for (let i = 13; i < u.length - 2; i++) if (u[i] === 0x21 && u[i + 1] === 0xf9 && u[i + 2] === 4) guess++;
    await readGif(u, async (rgba, w, h, ms) => { if (scratch.width !== w || scratch.height !== h) { scratch.width = w; scratch.height = h; } sg.putImageData(new ImageData(rgba, w, h), 0, 0); keep(scratch, w, h, ms, Math.min(MAXFRAMES, guess)); if (performance.now() - t > 40) { note('Reading frame ' + frames.length); await rest(); t = performance.now(); } }, alive);
    return { frames, delays, via: 'own decoder' };
  }

  // ---------- the panel ----------
  const LOOK_NAMES = () => Object.keys(P.photoStyle.LOOKS);
  P.sheet('gifSheet', 'GIF', P.head('GIF into books') + '<div class="sh-body" id="gfBody">' +
    '<div class="row two"><button type="button" id="gfPick">Choose a GIF</button>' + /*@dev*/ '<button type="button" id="gfTest" class="hidden">Test GIF</button>' + /*@/dev*/ '</div><input id="gfFile" type="file" accept="image/gif,.gif" hidden>' +
    '<p class="small" id="gfMsg" role="status">Each frame becomes a drawing in letters. The GIF stays on this device.</p>' +
    '<div id="gfMain" class="hidden"><canvas id="gfPrev" aria-label="One frame in letters"></canvas><label class="gf-line"><span id="gfAtSays"></span><input id="gfAt" type="range" min="0" step="1" aria-label="Which frame is shown"></label>' +
    '<div class="row gf-nums"><label>Pages across<input id="gfW" type="number" inputmode="numeric" min="1" max="20"></label><label>Pages down<input id="gfH" type="number" inputmode="numeric" min="1" max="20"></label><label>From frame<input id="gfFrom" type="number" inputmode="numeric" min="1"></label><label>To frame<input id="gfTo" type="number" inputmode="numeric" min="1"></label></div>' +
    '<div class="row gf-nums"><label>Look<select id="gfLook"></select></label><button type="button" id="gfFill">Whole frame</button><button type="button" id="gfInvert">Invert</button></div>' +
    '<label class="gf-line"><span id="gfConSays"></span><input id="gfCon" type="range" min="0.3" max="3" step="0.05" aria-label="Contrast"></label>' +
    '<div class="card" id="gfSum"></div><progress id="gfProg" max="1" value="0" class="hidden"></progress><button type="button" class="pri wide" id="gfGo">Turn into letters and find the books</button><button type="button" class="wide hidden" id="gfStop">Cancel</button></div><div id="gfOut"></div></div>', '', false);
  document.head.insertAdjacentHTML('beforeend', '<style>#gfPrev{display:block;margin:0 auto;max-width:100%;background:#fffcf4;box-shadow:0 0 0 1px var(--brass)}.gf-line{display:flex;align-items:center;gap:8px;font:14px/1.2 var(--cond)}.gf-line span{flex:0 0 7.5em}.gf-line input{flex:1;min-width:0;min-height:44px}' +
    '#gfBody .row{display:flex;gap:4px}#gfBody .row.gf-nums{flex-wrap:nowrap}#gfBody button{min-height:48px}#gfBody input[type=number],#gfBody select{min-height:44px;width:100%;padding:4px 6px}.gf-nums label{flex:1 1 0;min-width:0;display:flex;flex-direction:column;font:12px/1.3 var(--cond);color:var(--mute)}.gf-nums button{flex:1 1 0;min-width:44px;align-self:flex-end;padding:2px}#gfMain.hidden,#gfStop.hidden,#gfProg.hidden{display:none}#gfProg{width:100%}#gfSum{margin:8px 0}</style>');

  let G = null, job = 0, busy = false;   // G: the GIF that was chosen; job: a newer number stops the older work
  const S = { w: 1, h: 1, look: 'Photo', contrast: null, invert: false, fill: false, from: 0, to: 0 };
  const settings = () => { const Y = P.photoStyle, q = Object.assign({}, Y.BASE, Y.LOOKS[S.look] || {}, { invert: S.invert }); if (S.contrast != null) q.contrast = S.contrast; return q; };
  function setCodes(q) { const Y = P.photoStyle; if (q.set === 'all' || !Y.SETS[q.set]) return Array.from({ length: 95 }, (_, i) => 32 + i); return [...new Set([32].concat([...Y.SETS[q.set]].map(c => c.charCodeAt(0))))]; }
  const count = () => S.to - S.from + 1, per = () => S.w * S.h, pages = () => count() * per(), books = () => Math.ceil(pages() / PAGES);
  const delays = () => G.delays.slice(S.from, S.to + 1);
  function summary() {
    const ms = delays().reduce((a, b) => a + b, 0), n = count(), many = books(), over = many > MAXBOOKS;
    $('gfSum').innerHTML = `<strong>${BM.fmtInt(n)}</strong> frame${n > 1 ? 's' : ''}, <strong>${S.w} x ${S.h}</strong> = ${BM.fmtInt(per())} page${per() > 1 ? 's' : ''} a frame<br><strong>${BM.fmtInt(pages())}</strong> pages in <strong>${BM.fmtInt(many)}</strong> book${many > 1 ? 's (volumes)' : ''}<br>plays <strong>${(ms / 1000).toFixed(1)} s</strong> a round` +
      (over ? `<br><span>That is more than ${MAXBOOKS} books. Use fewer frames or fewer pages a frame.</span>` : '');
    $('gfGo').disabled = over || busy;
  }
  function values() {
    $('gfW').value = S.w; $('gfH').value = S.h; $('gfFrom').value = S.from + 1; $('gfTo').value = S.to + 1; $('gfLook').value = S.look; const q = settings(); $('gfCon').value = q.contrast; $('gfConSays').textContent = 'Contrast ' + q.contrast.toFixed(2);
    $('gfFill').textContent = S.fill ? 'Fill frame' : 'Whole frame'; $('gfInvert').classList.toggle('on', S.invert); $('gfAt').max = G.frames.length - 1; $('gfAtSays').textContent = 'Frame ' + (+$('gfAt').value + 1) + ' of ' + G.frames.length; summary();
  }

  // ---------- a frame into letters: the photo's own arithmetic, in a worker ----------
  // Where no worker starts (some frames forbid it) or one dies, the page does it itself, in short pieces
  let worker = null, jid = 0, noWorker = false, kit = null; const waiting = new Map();
  function workerNow() {
    if (worker) return worker;
    const code = paintCore.toString() + '\nconst C=paintCore();let K=null;onmessage=e=>{const d=e.data;if(d.kit){const k=d.kit;K=C.kit(k.raw,k.set,k.shades,k.all);return;}const out=C.photo(d.gray,d.m,d.P,K,false,d.px,d.py);postMessage({id:d.id,chars:out},[out.buffer]);};';
    worker = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))); worker.onmessage = e => { const f = waiting.get(e.data.id); if (f) f(e.data.chars); };
    worker.onerror = e => { if (e.preventDefault) e.preventDefault(); for (const f of [...waiting.values()]) f(null); };
    if (kit) worker.postMessage({ kit: kit.msg }); return worker;
  }
  function drop() { if (worker) worker.terminate(); worker = null; for (const f of [...waiting.values()]) f(null); }
  function kitFor(q) { const set = setCodes(q), key = set.join() + '|' + q.shades; if (kit && kit.key === key) return; kit = { key, msg: { raw: P.raw, set, shades: q.shades, all: q.set === 'all' }, K: null }; if (worker) worker.postMessage({ kit: kit.msg }); }
  // one page in the worker -> its letters, or null when there is no answer
  function ask(gray, m, q, px, py) {
    return new Promise(res => { const id = ++jid, done = v => { clearTimeout(t); waiting.delete(id); res(v); }, t = setTimeout(done, 20000, null); waiting.set(id, done); try { workerNow().postMessage({ id, gray, m, P: q, px, py }, [gray.buffer]); } catch (e) { done(null); } });
  }
  const work = document.createElement('canvas');
  function grayPage(frame, nx, ny, px, py, q) {
    const m = 3, n = 640 + 2 * m; if (work.width !== n) work.width = work.height = n; const g = work.getContext('2d', { willReadFrequently: true }); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, n, n); g.imageSmoothingQuality = 'high';
    const W = nx * 640, H = ny * 640, sq = 2 / q.shape, sc = (S.fill ? Math.max : Math.min)(W / frame.width, H / (frame.height * sq));
    g.translate(m - px * 640 + W / 2, m - py * 640 + H / 2); g.scale(sc, sc * sq); g.drawImage(frame, -frame.width / 2, -frame.height / 2);
    const d = g.getImageData(0, 0, n, n).data, gray = new Float32Array(n * n); for (let i = 0; i < n * n; i++) gray[i] = d[i * 4 + 3] < 128 ? -1 : (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255;
    return { gray, m };
  }
  async function page(frame, nx, ny, px, py, q) { // -> 3200 letters, or null when the work has been stopped
    const mine = job;
    if (!noWorker && !window.__noGifWorker) { const { gray, m } = grayPage(frame, nx, ny, px, py, q), out = await ask(gray, m, q, px, py); if (mine !== job) return null; if (out) return out; noWorker = true; drop(); }
    kit.K = kit.K || C.kit(kit.msg.raw, kit.msg.set, kit.msg.shades, kit.msg.all);
    const { gray, m } = grayPage(frame, nx, ny, px, py, q), it = C.photoSteps(gray, m, q, kit.K, false, px, py); let at = performance.now();
    for (;;) { const r = it.next(); if (r.done) return r.value; if (performance.now() - at > 8) { await rest(); if (mine !== job) return null; at = performance.now(); } }
  }

  // the one frame shown: a pixel a letter, as dark as its ink
  let soon = 0, seq = 0;
  function preview() { clearTimeout(soon); soon = setTimeout(async () => {
    if (!G || busy) return; const mine = ++seq, q = settings(), nx = S.w, ny = S.h, frame = G.frames[+$('gfAt').value]; await P.ready(); if (mine !== seq || busy) return; kitFor(q);
    const cv = $('gfPrev'), c = document.createElement('canvas'); c.width = nx * PC; c.height = ny * PL; const g = c.getContext('2d'), dens = P.dens;
    const box = Math.min($('gfBody').clientWidth - 30, 420), tall = Math.min(innerHeight * 0.3, 300), k = Math.min(box / nx, tall / ny); cv.width = Math.round(nx * k * (devicePixelRatio || 1)); cv.height = Math.round(ny * k * (devicePixelRatio || 1)); cv.style.width = Math.round(nx * k) + 'px'; cv.style.height = Math.round(ny * k) + 'px';
    const out = cv.getContext('2d');
    try { for (let py = 0; py < ny; py++) for (let px = 0; px < nx; px++) {
      const chars = await page(frame, nx, ny, px, py, q); if (!chars || mine !== seq || busy) return; const im = g.createImageData(PC, PL); for (let i = 0; i < PN; i++) im.data.set([35, 27, 19, dens[chars[i] - 32]], i * 4); g.putImageData(im, px * PC, py * PL);
      out.clearRect(0, 0, cv.width, cv.height); out.drawImage(c, 0, 0, cv.width, cv.height);
    } } catch (e) { }
  }, 60); }
  const changed = () => { values(); $('gfOut').innerHTML = ''; preview(); };

  function fit(gif) { // the size in pages nearest the GIF's own shape, small
    const a = gif.frames[0].width / gif.frames[0].height; return a >= 2.5 ? [3, 1] : a >= 1.6 ? [2, 1] : a <= 0.4 ? [1, 3] : a <= 0.625 ? [1, 2] : [1, 1];
  }
  async function load(buf, name) {
    const mine = ++job; busy = true; $('gfMain').classList.add('hidden'); $('gfOut').innerHTML = ''; $('gfMsg').textContent = 'Reading the GIF\u2026';
    try {
      await P.ready(); const gif = await decode(buf, t => { if (mine === job) $('gfMsg').textContent = t + '\u2026'; }, () => mine === job); if (mine !== job) return false;
      G = Object.assign(gif, { name: name || 'GIF' }); [S.w, S.h] = fit(G); S.from = 0; S.to = G.frames.length - 1; $('gfAt').value = 0; busy = false;
      $('gfMsg').textContent = G.name + ': ' + BM.fmtInt(G.frames.length) + ' frame' + (G.frames.length > 1 ? 's' : '') + ', read by ' + (G.via === 'ImageDecoder' ? 'the browser' : 'the page\u2019s own reader') + '.' + (G.frames.length >= MAXFRAMES ? ' Only the first ' + MAXFRAMES + ' are read.' : '');
      $('gfMain').classList.remove('hidden'); values(); preview(); return true;
    } catch (e) { if (mine === job) { busy = false; G = null; $('gfMsg').textContent = 'This GIF could not be read: ' + e.message + '.'; } return false; }
  }

  // ---------- all frames into letters, then their books ----------
  let result = null;
  function stop() { job++; busy = false; drop(); $('gfProg').classList.add('hidden'); $('gfStop').classList.add('hidden'); if (G) summary(); }
  async function go() {
    if (!G || busy || books() > MAXBOOKS) return; const mine = ++job; seq++; busy = true; summary(); $('gfOut').innerHTML = ''; $('gfStop').classList.remove('hidden'); const bar = $('gfProg'); bar.classList.remove('hidden'); bar.value = 0;
    const q = settings(), nx = S.w, ny = S.h, from = S.from, n = count(), meta = { w: nx, h: ny, n, d: BabelFlip.pack(delays()) }, parts = [], t0 = performance.now();
    try {
      await P.ready(); kitFor(q);
      let last = performance.now();
      for (let k = 0, done = 0; k < n; k++) for (let py = 0; py < ny; py++) for (let px = 0; px < nx; px++) {
        const chars = await page(G.frames[from + k], nx, ny, px, py, q); if (mine !== job) return; parts.push(String.fromCharCode.apply(null, chars)); done++;
        if (performance.now() - last > 80) { bar.value = done / (n * nx * ny); $('gfMsg').textContent = 'Frame ' + (k + 1) + ' of ' + n + ' into letters\u2026'; await rest(); last = performance.now(); }
      }
    } catch (e) { if (mine === job) { stop(); $('gfMsg').textContent = 'The frames could not be turned into letters.'; logError('GIF: ' + e.message); } return; }
    $('gfMsg').textContent = 'Finding the books\u2026'; const text = parts.join(''); await rest();
    let r; try { r = await withWork(books() > 1 ? 'Finding your ' + books() + ' books\u2026' : 'Finding your book\u2026', async prog => { await workerUp; return call('find', { text, start: 0, mode: 'unbroken', surround: 'blank', seed: 0 }, m => { prog(m.progress); bar.value = m.progress; }); }, 900000); }
    catch (e) { if (mine === job) { stop(); $('gfMsg').textContent = e.cancelled ? 'Cancelled.' : 'The books could not be found: ' + e.message; } return; }
    if (mine !== job) return;
    const vols = [], keys = [];
    for (let k = 0; k < r.vols.length; k++) {
      const c = r.vols[k].coords; c.floor = BM.sNorm(c.floor); c.seg = BM.sNorm(c.seg); c.r = placeRecipe(c.floor, c.seg);
      // the letters of each volume as they were written: the same as the book at its place holds
      const content = new Uint8Array(BM.N), at = k * BM.N, len = Math.min(BM.N, text.length - at); for (let i = 0; i < len; i++) content[i] = text.charCodeAt(at + i) - 32;
      vols.push({ c, content }); keys.push(BabelFlip.hashOf(content)); await rest(); if (mine !== job) return;
    }
    BabelFlip.remember(meta, vols, keys);
    result = { meta, vols, keys, name: G.name.replace(/\.gif$/i, '').slice(0, 40), ms: performance.now() - t0 };
    busy = false; bar.classList.add('hidden'); $('gfStop').classList.add('hidden'); $('gfMsg').textContent = 'Found.'; summary(); shown();
  }
  function shown() {
    const R = result, many = R.vols.length;
    $('gfOut').innerHTML = `<div class="card"><div class="big">${many > 1 ? 'Found: ' + many + ' volumes' : 'Found: one book'}</div><button type="button" class="pri wide" id="gfPlay">Play</button><button type="button" class="wide" id="gfKeep">Keep in My books</button><button type="button" class="wide" id="gfShare">Share</button></div>` +
      R.vols.map((v, k) => `<div class="card vol"><b>${many > 1 ? 'Volume ' + (k + 1) + ' of ' + many : 'The book'}</b><div>Floor ${numLink(v.c.floor, 'Floor')}<br>Segment ${numLink(v.c.seg, 'Segment')}</div><div>${esc(placeLine(v.c).replace(/ \u00b7 /g, ', '))}<br>Frames from page 1${many > 1 ? ' (book ' + (k + 1) + ')' : ''}</div><button type="button" class="wide" data-open="${k}">Open this book</button></div>`).join('');
    $('gfPlay').onclick = () => BabelFlip.open({ vols: R.vols, meta: R.meta, name: R.name });
    $('gfShare').onclick = () => BabelFlip.shareGif(R.vols, R.meta, 0);
    $('gfKeep').onclick = keep;
    $('gfOut').querySelectorAll('[data-open]').forEach(b => b.onclick = () => { const v = R.vols[+b.dataset.open]; openBookAt(v.c, { content: v.content, page: 0, recipe: v.c.r }); });
    $('gfOut').scrollIntoView({ block: 'nearest' });
  }
  function keep() {
    const R = result, ref = v => ({ r: v.c.r, mv: 2, side: v.c.side, shelf: v.c.shelf, vol: v.c.vol, page: 0 });
    MyB.addFind({ id: 'find' + Date.now().toString(36), name: R.name || 'Flipbook', ref: ref(R.vols[0]), note: 'A flipbook of ' + R.meta.n + ' frames' + (R.vols.length > 1 ? ' in ' + R.vols.length + ' volumes' : '') + '.', at: Date.now(), flip: Object.assign({}, R.meta, { keys: R.keys, vols: R.vols.map(ref) }) });
  }

  // ---------- opening, controls ----------
  async function open() {
    openSheet('gifSheet'); await P.ready();
    if (!$('gfLook').options.length) $('gfLook').innerHTML = LOOK_NAMES().map(n => '<option>' + n + '</option>').join('');
    /*@dev*/ $('gfTest').classList.toggle('hidden', !devOn); /*@/dev*/
  }
  const num = (id, a, b, was) => { const v = Math.round(+$(id).value); return v >= a ? Math.min(b, v) : was; };
  $('gfW').onchange = () => { S.w = num('gfW', 1, 20, S.w); changed(); }; $('gfH').onchange = () => { S.h = num('gfH', 1, 20, S.h); changed(); };
  $('gfFrom').onchange = () => { S.from = num('gfFrom', 1, G.frames.length, S.from + 1) - 1; S.to = Math.max(S.from, S.to); $('gfAt').value = S.from; changed(); };
  $('gfTo').onchange = () => { S.to = num('gfTo', 1, G.frames.length, S.to + 1) - 1; S.from = Math.min(S.from, S.to); $('gfAt').value = S.to; changed(); };
  $('gfLook').onchange = () => { S.look = $('gfLook').value; S.contrast = null; changed(); }; $('gfCon').oninput = () => { S.contrast = +$('gfCon').value; changed(); };
  $('gfFill').onclick = () => { S.fill = !S.fill; changed(); }; $('gfInvert').onclick = () => { S.invert = !S.invert; changed(); }; $('gfAt').oninput = () => { values(); preview(); };
  $('gfGo').onclick = go; $('gfStop').onclick = () => { stop(); $('gfMsg').textContent = 'Cancelled.'; };
  $('gfPick').onclick = () => $('gfFile').click();
  $('gfFile').onchange = async () => { const f = $('gfFile').files[0]; $('gfFile').value = ''; if (!f) return; if (f.size > 30e6) { $('gfMsg').textContent = 'That file is over 30 MB.'; return; } stop(); load(await f.arrayBuffer(), f.name); };
  const door = document.createElement('button'); door.type = 'button'; door.id = 'ptGif'; door.textContent = 'GIF'; door.onclick = open; $('ptPhoto').after(door);

  Object.assign(window.BabelPaint, { gif: { open, load: async (buf, name) => { await open(); stop(); return load(buf, name); }, go, settings: S, decode: buf => decode(buf, () => { }, () => true), get info() { return G && { frames: G.frames.length, delays: G.delays, via: G.via, count: count(), per: per(), pages: pages(), books: books(), busy }; }, get result() { return result; }, frame: i => G.frames[i] } });

  /*@dev*/
  // a small GIF made here: a ball that bounces, 12 frames. Uncompressed LZW (a clear code before the table grows), which every reader takes
  function testGif(n = 12, w = 96, h = 96) {
    const out = [...'GIF89a'].map(c => c.charCodeAt(0)), two = v => out.push(v & 255, v >> 8);
    two(w); two(h); out.push(0xf1, 0, 0); out.push(255, 255, 255, 20, 20, 20, 120, 120, 120, 200, 200, 200);
    out.push(0x21, 0xff, 11, ...[...'NETSCAPE2.0'].map(c => c.charCodeAt(0)), 3, 1, 0, 0, 0);
    for (let f = 0; f < n; f++) {
      const cx = w * (0.2 + 0.6 * f / Math.max(1, n - 1)), cy = h * (0.78 - 0.56 * Math.abs(Math.sin(f / n * Math.PI * 2))), r = w * 0.17;
      out.push(0x21, 0xf9, 4, 4, 8, 0, 0, 0, 0x2c); two(0); two(0); two(w); two(h); out.push(0, 2);
      const data = []; let acc = 0, have = 0, run = 0; const code = c => { acc |= c << have; have += 3; while (have >= 8) { data.push(acc & 255); acc >>= 8; have -= 8; } };
      code(4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { code(Math.hypot(x - cx, y - cy) < r ? 1 : y > h * 0.9 ? 2 : 0); if (++run === 2) { code(4); run = 0; } } code(5); if (have) data.push(acc & 255);
      for (let i = 0; i < data.length; i += 255) { const part = data.slice(i, i + 255); out.push(part.length, ...part); } out.push(0);
    }
    out.push(0x3b); return new Uint8Array(out);
  }
  async function runTest() { await open(); stop(); if (await load(testGif().buffer, 'bouncing-ball.gif')) { await go(); if (result) BabelFlip.open({ vols: result.vols, meta: result.meta, name: result.name }); } }
  $('gfTest').onclick = runTest;
  { const b = document.createElement('button'); b.type = 'button'; b.id = 'dGif'; b.className = 'wide'; b.textContent = 'Test GIF: a bouncing ball'; b.onclick = () => { goBack(); runTest(); }; $('dev').querySelector('.sh-body').prepend(b); }
  window.BabelPaint.gif.testGif = testGif;
  /*@/dev*/
}
