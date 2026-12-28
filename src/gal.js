// =====================================================================
// To the gallery, from wherever a picture is in hand. The sheet that sends it is paint.js's (PT.galShow); here: what a GIF sends (its books' letters,
// and a small moving picture made from them), a kept book of My books, and the lobby wall's "Hang your own". The wall that plays them: lobby-wall.js.
// =====================================================================
const BabelGal = (function () {
  const P = PT, PN = BM.PAGE, PAGES = BM.PAGES, rest = () => new Promise(r => setTimeout(r, 0));
  // the store's limits (servers/share/worker.js): a GIF's books packed, a frame's pages, the small frames
  const ENTRY_MAX = 1300000, FRAME_PAGES = 400, FILM_MAX = 200000, SHOTS = 48, SIDE = 96;
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
  const sum = (d, a, z) => { let t = 0; for (let k = a; k < z; k++) t += Array.isArray(d) ? d[k % d.length] : d; return t; };
  const lettersAt = (text, w, h, k) => (x, y) => text.charCodeAt((k * w * h + (y / 40 | 0) * w + (x / 80 | 0)) * PN + (y % 40) * 80 + x % 80) - 32;

  // ---------- the small moving picture: width, height, how many, a time each, then 4 bits a dot (each small frame from a whole byte on) ----------
  function filmPlan(meta) {
    const m = Math.max(meta.w, meta.h), n = Math.min(SHOTS, meta.n), of = side => { const fw = Math.max(8, Math.round(side * meta.w / m)), fh = Math.max(8, Math.round(side * meta.h / m)); return { fw, fh, bytes: Math.ceil(fw * fh / 2) }; }, f = [128, 120, 112, 104].map(of).find(q => q.bytes * n <= FILM_MAX) || of(SIDE);   // a short GIF gets finer small frames
    return Object.assign(f, { shots: Math.min(n, Math.floor(FILM_MAX / f.bytes)) });
  }
  async function film(text, meta) {
    const { fw, fh, bytes, shots } = filmPlan(meta), dots = new Uint8Array(shots * bytes), times = []; let t = performance.now();
    for (let s = 0; s < shots; s++) {
      const a = Math.floor(s * meta.n / shots), z = Math.floor((s + 1) * meta.n / shots); times.push(Math.max(20, Math.min(60000, Math.round(sum(meta.d, a, z)))));
      const o = wallShade(lettersAt(text, meta.w, meta.h, a), meta.w * 80, meta.h * 40, fw, fh);
      for (let i = 0; i < fw * fh; i++) { const v = Math.round(15 * (1 - o[i])); dots[s * bytes + (i >> 1)] |= i & 1 ? v : v << 4; }
      if (performance.now() - t > 12) { await rest(); t = performance.now(); }
    }
    return { fw, fh, shots, times, dots, bytes, total: times.reduce((a, b) => a + b, 0) };
  }
  function filmPack(f) { const at = 6 + 2 * f.shots, u = new Uint8Array(at + f.dots.length), v = new DataView(u.buffer); v.setUint16(0, f.fw); v.setUint16(2, f.fh); v.setUint16(4, f.shots); f.times.forEach((t, i) => v.setUint16(6 + 2 * i, t)); u.set(f.dots, at); return u; }
  function filmRead(u) { // -> { fw, fh, shots, times, dots, bytes (a frame), total (ms) }, or null if it makes no sense
    if (!u || u.length < 6) return null; const v = new DataView(u.buffer, u.byteOffset, u.byteLength), fw = v.getUint16(0), fh = v.getUint16(2), shots = v.getUint16(4), bytes = Math.ceil(fw * fh / 2), at = 6 + 2 * shots;
    if (fw < 1 || fh < 1 || fw > 128 || fh > 128 || shots < 1 || shots > 64 || u.length !== at + shots * bytes) return null; const times = []; let total = 0; for (let i = 0; i < shots; i++) { const t = Math.max(20, v.getUint16(6 + 2 * i)); times.push(t); total += t; }
    return { fw, fh, shots, times, total, bytes, dots: u.subarray(at) };
  }
  const shotAt = (f, ms) => { let t = ms % f.total, i = 0; while (i < f.shots - 1 && t >= f.times[i]) t -= f.times[i++]; return i; };
  // it moves in the sheet, until it is taken out of the page
  function moving(f) {
    const c = document.createElement('canvas'); c.width = f.fw; c.height = f.fh; c.className = 'gal-film'; c.style.width = f.fw >= f.fh ? '240px' : Math.round(240 * f.fw / f.fh) + 'px'; const g = c.getContext('2d'), id = g.createImageData(f.fw, f.fh); let shown = -1, born = false;
    const draw = now => {
      if (born && !c.isConnected) return; born = born || c.isConnected; const k = shotAt(f, now);
      if (k !== shown) { shown = k; c.dataset.shot = k; for (let i = 0; i < f.fw * f.fh; i++) { const b = f.dots[k * f.bytes + (i >> 1)], v = wallTone((i & 1 ? b & 15 : b >> 4) / 15); id.data.set([v, v, v, 255], i * 4); } g.putImageData(id, 0, 0); }
      requestAnimationFrame(draw);
    };
    draw(performance.now()); return c;
  }

  // ---------- the books of a GIF ----------
  async function lettersOf(vols, meta) { // the frames' letters, one after another, as characters
    const out = [], pages = meta.w * meta.h * meta.n;
    for (let p = 0; p < pages; p++) { const C = await BabelFlip.contentOf(vols[p / PAGES | 0]), at = (p % PAGES) * PN; out.push(String.fromCharCode.apply(null, C.subarray(at, at + PN).map(d => d + 32))); if (p % 40 === 39) await rest(); }
    return out.join('');
  }
  const headOf = meta => ({ st: 0, md: 'unbroken', fl: 'blank', sd: 0, flip: meta });
  // fewer frames: n of them, spread evenly, each lasting as long as the ones it stands for
  function fewer(text, meta, n) {
    const per = meta.w * meta.h * PN, parts = [], d = [];
    for (let k = 0; k < n; k++) { const a = Math.floor(k * meta.n / n), z = Math.floor((k + 1) * meta.n / n); parts.push(text.substr(a * per, per)); d.push(Math.max(20, Math.min(60000, Math.round(sum(meta.d, a, z))))); }
    return { text: parts.join(''), meta: { w: meta.w, h: meta.h, n, d: BabelFlip.pack(d) } };
  }
  async function smaller(text, meta) { // one page a frame
    const parts = [], cols = meta.w * 80, lines = meta.h * 40;
    for (let k = 0; k < meta.n; k++) { const at = lettersAt(text, meta.w, meta.h, k), chars = new Uint8Array(cols * lines); for (let y = 0; y < lines; y++) for (let x = 0; x < cols; x++) chars[y * cols + x] = at(x, y) + 32; const r = P.shrink({ w: cols, h: lines, chars, changed: 0 }); parts.push(String.fromCharCode.apply(null, r.chars)); await rest(); }
    return { text: parts.join(''), meta: { w: 1, h: 1, n: meta.n, d: meta.d } };
  }
  const GIFSAYS = (up, n) => up ? 'It hangs in the lobby where everyone can see it. Sent are the letters of its ' + n + ' frames and a small moving picture of them; the GIF itself stays here.' : P.galUp() ? 'It hangs in your own lobby, on this device: only you see it.' : 'This copy of the page cannot send to the shared gallery. It hangs in your own lobby, on this device: only you see it.';
  const textOf = async frames => { const parts = []; for (let k = 0; k < frames.length; k++) { const c = frames[k]; for (let i = 0; i < c.length; i += 3200) parts.push(String.fromCharCode.apply(null, c.subarray(i, i + 3200))); if (k % 40 === 39) await rest(); } return parts.join(''); };
  // the frames of a GIF that are not letters yet: they become letters with the final cut (hang.js). pic: gif-import.js
  function source(pic, name, o) { o = o || {}; const up = P.galUp() && !o.here; return { title: name, here: o.here, pic, max: FRAME_PAGES, what: GIFSAYS(up, pic.n), limit: null, build: async c => make(await textOf(c.frames), { w: c.gx, h: c.gy, n: pic.n, d: BabelFlip.pack(pic.times) }, name, o) }; }
  async function make(text, meta, name, o) { // o.id: it takes the place of this one
    o = o || {}; const up = P.galUp() && !o.here, f = await film(text, meta), packed = await BabelShare.packEntry(BabelShare.FOUND, headOf(meta), text), per = meta.w * meta.h, mb = v => (v / 1e6).toFixed(1) + ' MB', next = async (t, m) => P.galShow(await make(t, m, name, o));
    let limit = null;
    if (per > FRAME_PAGES) limit = { msg: 'A frame is ' + meta.w + ' x ' + meta.h + ' = ' + per + ' pages. The gallery takes at most ' + FRAME_PAGES + ' pages a frame.', label: 'Hang it with smaller frames', did: 'Its frames were made smaller to fit.', fix: o.shrink || (async () => { const s = await smaller(text, meta); await next(s.text, s.meta); }) };
    else if (up && packed.length > ENTRY_MAX) {   // how a GIF too large for the store is made to fit is chosen here alone: frames are left out (of two or fewer: made smaller)
      const n = Math.max(2, Math.min(meta.n - 1, Math.floor(meta.n * ENTRY_MAX * 0.95 / packed.length))); limit = { msg: 'The gallery takes at most ' + mb(ENTRY_MAX) + ' a picture; this one is ' + mb(packed.length) + ' packed. ' + (meta.n > 2 ? 'So only ' + n + ' of its ' + meta.n + ' frames are kept, spread evenly, each shown longer: it runs as long, less smoothly. With fewer pages a frame more of them fit.' : 'So its frames are made smaller, one page each.'), label: meta.n > 2 ? 'Hang it with ' + n + ' of ' + meta.n + ' frames' : 'Hang it with smaller frames', did: meta.n > 2 ? n + ' of its ' + meta.n + ' frames, to fit.' : 'Its frames were made smaller to fit.', fix: async () => { const s = meta.n > 2 ? fewer(text, meta, n) : await smaller(text, meta); await next(s.text, s.meta); } }; }
    return {
      title: name, here: o.here, limit, el: () => moving(f), across: meta.w, down: meta.h, max: FRAME_PAGES, what: GIFSAYS(up, meta.n),
      pic: limit ? null : { kind: 'letters', n: meta.n, nx: meta.w, ny: meta.h, at: (k, x, y) => lettersAt(text, meta.w, meta.h, k)(x, y), times: meta.d }, build: async c => make(await textOf(c.frames), { w: c.gx, h: c.gy, n: meta.n, d: meta.d }, name, o),
      hang() { const q = wallPreview(lettersAt(text, meta.w, meta.h, 0), meta.w, meta.h, this.style); return { across: meta.w, down: meta.h, width: q.width, height: q.height, preview: q.preview }; },
      local: async hang => {
        const id = o.id || 'me' + Date.now().toString(36), extra = meta.n > 1 ? { frames: meta.n, shots: f.shots, fw: f.fw, fh: f.fh } : {};
        if (!await IDB.put('gal-' + id, { film: filmPack(f), text: packed })) wallMemory.set(id, { film: filmPack(f), text: packed });
        return wallHang(Object.assign({ id, local: true }, extra, hang)) && id;
      },
      code: async () => {
        const extra = { at: true, page: 0, df: 0, ds: 0, v: 0, own: true };
        return shareStore({ found: Object.assign(headOf(meta), { t: text }), extra });
      },
      extra: () => meta.n > 1 ? { frames: meta.n, fw: f.fw, fh: f.fh, times: f.times, film: b64(f.dots) } : {}
    };
  }
  const send = async (text, meta, name, o) => P.galShow(await make(text, meta, name, o));
  async function flip(vols, meta, name, o) { // the books of a GIF, or of any flipbook
    meta = BabelFlip.clean(meta); if (!meta) return;
    try { await withWork('Getting it ready\u2026', async () => { await P.ready(); await send(await lettersOf(vols, meta), meta, name || 'Flipbook', o); }, 120000); }
    catch (e) { if (!e.cancelled) toast('It could not be made ready: ' + e.message, 4000); }
  }

  // ---------- a book kept in My books: its GIF, its whole picture, or its page ----------
  async function kept(id) {
    const it = FP.item(id), f = it && it.find; if (!it) return;
    if (f && f.flip && Array.isArray(f.flip.vols)) return flip(f.flip.vols.map(ref => ({ ref })), f.flip, f.name, {});
    try {
      const got = await withWork('Finding the book\u2026', async () => { await workerUp; await P.ready(); const ref = await refFor(it); if (ref.w) return null; const c = await frontCoords(id), r = await call('open', { c: { side: c.side, shelf: c.shelf, vol: c.vol, floor: plain(c.floor), seg: plain(c.seg) } }); return { c, content: r.content, page: ref.page || 0 }; }, 60000);
      if (!got) { toast('Open it, then send a picture from its page.', 4000); return; }
      P.galBook(got, (it.ed && it.ed[0].title) || it.slip);
    } catch (e) { if (!e.cancelled) toast('This book could not be opened: ' + e.message, 4000); }
  }

  // ---------- "Hang your own", from the gallery ----------
  P.sheet('hangSheet', 'Hang your own', P.head('Hang your own') + '<div class="sh-body"><p>Make a picture for the gallery and press \u201cTo the gallery\u201d. Then you see it on the wall and set how it hangs.</p><button type="button" class="big2" id="hgDraw"><b>Draw</b><span>Paint it with a finger or the mouse</span></button><button type="button" class="big2" id="hgPhoto"><b>Photo</b><span>A photo, turned into letters</span></button><button type="button" class="big2" id="hgGif"><b>GIF</b><span>A moving picture: it moves on the wall, too</span></button><div id="hgMine"></div></div>', 'half', true);
  function choose() { // with one's own pictures under the three ways
    const L = wallMine().concat(WALL.list.filter(w => w && !w.mine && hangMine(w))), box = $('hgMine'); box.textContent = ''; if (L.length) { box.innerHTML = '<h3>Your pictures here</h3>'; for (const w of L.slice(0, 12)) { const own = WALL.list.find(q => q && q.id === w.id) || w, r = document.createElement('div'), n = document.createElement('span'), b = document.createElement('button'); r.className = 'hgRow'; n.textContent = (w.title || 'Without a title') + (w.mine ? '' : ', for everybody'); b.type = 'button'; b.textContent = 'Change'; b.setAttribute('aria-label', 'Change how it hangs: ' + (w.title || 'Without a title')); b.onclick = () => hangChange(own); r.append(n, b); box.appendChild(r); } }
    openSheet('hangSheet');
  }
  const start = () => { closeAll(); P.open(true); };
  $('hgDraw').onclick = start;
  $('hgPhoto').onclick = () => { start(); $('ptPhoto').click(); };
  $('hgGif').onclick = () => { start(); BabelPaint.gif.open(); $('gfFile').click(); };
  document.head.insertAdjacentHTML('beforeend', '<style>.gal-film{display:block;margin:0 auto;max-width:100%;image-rendering:auto;box-shadow:0 0 0 1px var(--brass)}#hangSheet .big2{margin-top:8px}#hgMine h3{margin:16px 0 4px;font:500 17px/1.2 var(--cond)}.hgRow{display:flex;align-items:center;gap:8px;min-height:50px;border-top:1px solid var(--line)}.hgRow span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:400 16px/1.2 var(--cond)}.hgRow button{flex:none;min-height:44px;margin:0;padding:0 14px}#bHang{position:fixed;right:calc(var(--sr) + 8px);top:calc(var(--st) + 72px);z-index:3;display:none;width:60px;min-height:62px;padding:4px 2px;flex-direction:column;align-items:center;justify-content:center;gap:2px;font:400 11px/1.12 var(--cond);letter-spacing:.03em}#bHang .i{width:22px;height:22px;color:var(--brass2)}body.inlobby.ingal:not(.photo) #bHang{display:flex}body.looking #bHang{opacity:.3}body #bHang.away{opacity:0;pointer-events:none}</style>');
  { const b = document.createElement('button'); b.type = 'button'; b.id = 'bHang'; b.className = 'enamel'; b.innerHTML = '<svg class="i"><use href="#i-frame"/></svg><span>Hang<br>your own</span>'; b.setAttribute('aria-label', 'Hang your own'); b.onclick = choose; document.body.appendChild(b); }
  /*@dev*/
  async function testHang() { // a GIF made here, hung in your own lobby
    closeAll(); await P.open(); await BabelPaint.gif.load(BabelPaint.gif.testGif(16).buffer, 'turning-head.gif'); await BabelPaint.gif.hang({ here: true }); $('pgTitle').value = 'Test GIF'; $('pgSend').click();
    for (let i = 0; i < 200 && !/hangs|Not sent/.test($('pgMsg').textContent); i++) await new Promise(r => setTimeout(r, 50));
    closeAll(); toast('A test GIF hangs in your lobby\u2019s gallery.', 3000);
  }
  { const b = document.createElement('button'); b.type = 'button'; b.id = 'dHang'; b.className = 'wide'; b.textContent = 'Hang a test GIF in my lobby'; b.onclick = testHang; $('dev').querySelector('.sh-body').prepend(b); }
  /*@/dev*/
  return { send, make, source, lettersOf, flip, kept, choose, film, filmPack, filmRead, shotAt, filmPlan, fewer };
})();
window.BabelGal = BabelGal;
