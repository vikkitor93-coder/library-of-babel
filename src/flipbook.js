// =====================================================================
// Flipbook: any book can be played, frame after frame. One rule: frame k is the pages k x P to k x P + P - 1 (P pages a frame), laid row by row
// with A pages across; past page 410 it goes on in the next volume. Every frame is drawn from the letters of the books themselves (letterpic.js).
// A GIF turned into books (gif-import.js) leaves its frame size and timing with them; My books and Share links carry them along.
// =====================================================================
const BabelFlip = (function () {
  const P = PT, LP = BabelLetters, PN = BM.PAGE, PAGES = BM.PAGES;

  // ---------- what is known about a book: { w, h, n, d (ms: one number, or one for each frame) } ----------
  const int = (v, a, b) => { v = Math.round(+v); return v >= a && v <= b ? v : null; };
  function clean(m) { // what came from a store or another device is checked before it is used
    if (!m || typeof m !== 'object') return null; const w = int(m.w, 1, PAGES), h = int(m.h, 1, PAGES), n = int(m.n, 1, 100000); if (!w || !h || !n || w * h > PAGES * 4) return null;
    const ms = v => Math.max(20, Math.min(60000, Math.round(+v) || 100)); return { w, h, n, d: Array.isArray(m.d) ? m.d.slice(0, n).map(ms) : ms(m.d) };
  }
  const delayOf = (m, k) => Array.isArray(m.d) ? m.d[k % m.d.length] || 100 : m.d || 100;
  const lengthOf = m => { let t = 0; for (let k = 0; k < m.n; k++) t += delayOf(m, k); return t; };
  const pack = d => d.every(v => v === d[0]) ? d[0] : d.slice();
  const hashOf = c => { let h = 2166136261; for (let i = 0; i < c.length; i++) h = Math.imul(h ^ c[i], 16777619); return (h >>> 0).toString(36); };
  const session = new Map();   // hash of a volume's letters -> { meta, vols, k }
  const saved = () => FP.finds.filter(f => f.flip && Array.isArray(f.flip.keys) && Array.isArray(f.flip.vols));
  function remember(meta, vols, keys) { keys.forEach((key, k) => { if (key) session.set(key, { meta, vols, k }); }); }
  function known(content) {
    if (!content || !session.size && !saved().length) return null; const key = hashOf(content), s = session.get(key); if (s) return s;
    for (const f of saved()) { const k = f.flip.keys.indexOf(key), meta = clean(f.flip); if (k >= 0 && meta) return { meta, vols: f.flip.vols.map((ref, i) => ({ ref, content: i === k ? content : null })), k, name: f.name }; }
    return null;
  }

  // ---------- the letters of a volume: kept, asked from the worker, or looked up by its place ----------
  async function contentOf(v) {
    if (v.content) return v.content; if (v.wait) return v.wait;
    return v.wait = (async () => { await workerUp; const c = v.c || await refCoords(Object.assign({}, v.ref)); const r = await call('open', { c: { side: c.side, shelf: c.shelf, vol: c.vol, floor: plain(c.floor), seg: plain(c.seg) } }); v.content = r.content; return r.content; })().finally(() => { v.wait = null; });
  }

  // ---------- the panel ----------
  P.sheet('flipSheet', 'Flipbook', P.head('Flipbook') + '<div id="flBox"><div id="flWait" class="hidden" role="status">Opening the book\u2026</div></div>' +
    '<div id="flCtl"><div class="row fl-keys"><button type="button" id="flPrev" aria-label="One frame back">&#9664;&#10073;</button><button type="button" id="flPlay" class="pri">Play</button><button type="button" id="flNext" aria-label="One frame on">&#10073;&#9654;</button><button type="button" id="flLoop" aria-pressed="true">Loop</button></div>' +
    '<label class="fl-line"><span id="flAt">Frame 1</span><input id="flSeek" type="range" min="0" max="0" step="1" aria-label="Frame"></label>' +
    '<label class="fl-line"><span id="flSpeedSays">Speed 1x</span><input id="flSpeed" type="range" min="-2" max="2" step="0.25" value="0" aria-label="Speed">' + BabelStage.inkSel('flInk') + '</label>' +
    '<div class="row fl-nums"><label>Pages a frame<input id="flPer" type="number" inputmode="numeric" min="1" max="1640"></label><label>Pages across<input id="flAcross" type="number" inputmode="numeric" min="1" max="410"></label><label>Frames<input id="flN" type="number" inputmode="numeric" min="1"></label><button type="button" id="flShare">Share</button><button type="button" id="flGal">To the gallery</button><button type="button" id="flAbout" class="hidden">About this picture</button></div>' +
    '<p class="small" id="flSays" role="status"></p></div>', 'flip', false);
  document.head.insertAdjacentHTML('beforeend', '<style>#flipSheet{display:flex;flex-direction:column;padding-bottom:calc(var(--sb) + 4px)}#flipSheet.hidden{display:none}' +
    '#flBox{position:relative;flex:1;min-height:120px;margin:2px 4px;overflow:hidden;background:#cbbfa8}#flWait{position:absolute;left:8px;top:8px;z-index:3;font:14px var(--cond);background:var(--enamel);color:var(--ivory);padding:3px 8px;border-radius:3px}#flWait.hidden{display:none}' +
    '#flCtl{flex:none;margin:0 calc(var(--sr) + 8px) 0 calc(var(--sl) + 8px)}#flCtl .row{display:flex;gap:4px;margin:4px 0}#flCtl button{min-height:48px;min-width:44px;flex:1 1 0;padding:2px}' +
    '.fl-line{display:flex;align-items:center;gap:8px;font:14px/1.2 var(--cond)}.fl-line span{flex:0 0 7.5em}.fl-line input{flex:1;min-width:0;min-height:44px}.fl-line select{flex:0 0 104px;min-height:44px;padding:2px 6px;font:400 15px/1.2 var(--cond)}' +
    '.fl-nums label{flex:1 1 0;min-width:0;display:flex;flex-direction:column;font:12px/1.3 var(--cond);color:var(--mute)}.fl-nums input{width:100%;min-height:44px;padding:4px 6px}.fl-nums button{align-self:flex-end}#flCtl .fl-nums{flex-wrap:nowrap}#flCtl .fl-nums button.hidden{display:none}#flCtl #flGal,#flCtl #flAbout{flex:1.25 1 0;font-size:14px;line-height:1.15;white-space:normal}#flSays{margin:2px 0}' +
    '#rFlip{flex:none;min-height:44px;margin:2px 10px}#rFlip.hidden{display:none}' +
    '@media (min-width:900px) and (min-height:521px) and (hover:hover) and (pointer:fine){#flipSheet{width:min(900px,calc(100vw - 48px));margin-left:max(-450px,calc(24px - 50vw))}}</style>');

  let F = null, view = null, raf = 0;   // F: what is being played
  const joined = new Map(), stats = { drawn: 0, log: [] };   // joined: frames that lie across the border of two volumes, put together
  // frame k: which stretch of which book it is. The letters are drawn straight from there; null while a volume is still being opened
  function frameOf(k) {
    const per = F.per, first = k * per, a = first / PAGES | 0, b = (first + per - 1) / PAGES | 0, out = { nx: F.across, ny: Math.ceil(per / F.across), base: 0, first: first % PAGES, count: per, ver: 0 };
    for (let v = a; v <= b; v++) if (F.vols[v] && !F.vols[v].content) return null; if (!F.vols[a]) return Object.assign(out, { data: new Uint8Array(per * PN), first: 0 });
    if (a === b) return Object.assign(out, { data: F.vols[a].content }); let data = joined.get(k);
    if (!data) { data = new Uint8Array(per * PN); for (let v = a; v <= b; v++) { if (!F.vols[v]) continue; const from = Math.max(first, v * PAGES), to = Math.min(first + per, (v + 1) * PAGES); data.set(F.vols[v].content.subarray((from - v * PAGES) * PN, (to - v * PAGES) * PN), (from - first) * PN); } joined.set(k, data); if (joined.size > 40) joined.delete(joined.keys().next().value); }
    return Object.assign(out, { data, first: 0 });
  }
  async function need(k) { const want = F, per = F.per; for (let v = k * per / PAGES | 0; v <= ((k + 1) * per - 1) / PAGES && v < want.vols.length; v++) await contentOf(want.vols[v]); }
  const speed = () => Math.pow(2, +$('flSpeed').value);
  function labels() {
    $('flAt').textContent = 'Frame ' + (F.k + 1) + ' of ' + F.n; $('flSeek').value = F.k; $('flPlay').textContent = F.playing ? 'Pause' : 'Play'; $('flLoop').setAttribute('aria-pressed', F.loop); $('flLoop').textContent = F.loop ? 'Loop on' : 'Loop off';
    $('flSpeedSays').textContent = 'Speed ' + +speed().toFixed(2) + 'x';
  }
  function says() { const m = F.meta, books = Math.ceil(F.n * F.per / PAGES); $('flSays').textContent = F.across + ' x ' + Math.ceil(F.per / F.across) + ' pages a frame, ' + BM.fmtInt(F.n * F.per) + ' pages in ' + books + (books > 1 ? ' books' : ' book') + ', ' + (lengthOf({ n: F.n, d: m.d }) / 1000 / speed()).toFixed(1) + ' s a round.'; }
  function show(k) {
    F.k = k; labels(); const s = frameOf(k);
    if (s) { F.sight = s; F.shown = k; stats.drawn++; stats.log.push([k, performance.now()]); if (stats.log.length > 600) stats.log.shift(); if (view) view.now(); $('flWait').classList.add('hidden'); return true; }
    $('flWait').classList.remove('hidden'); const want = F; need(k).then(() => { if (F === want && F.k === k) { show(k); F.due = performance.now() + delayOf(F.meta, k) / speed(); } }).catch(e => { if (F === want) { pause(); $('flWait').textContent = 'The book could not be opened.'; logError('Flipbook: ' + e.message); } }); return false;
  }
  function tick(t) {
    raf = 0; if (!F || !F.playing) return; if ($('flipSheet').classList.contains('hidden')) { pause(); return; }
    if (t >= F.due && F.shown === F.k) {
      let k = F.k + 1; if (k >= F.n) { if (!F.loop) { pause(); return; } k = 0; }
      const late = t - F.due > 250; if (show(k)) F.due = (late ? t : F.due) + delayOf(F.meta, k) / speed();   // a phone that falls behind goes on from where it is; no frame is left out
    }
    raf = requestAnimationFrame(tick);
  }
  function play() { if (!F) return; if (F.k >= F.n - 1 && !F.loop) show(0); F.playing = true; F.due = performance.now() + delayOf(F.meta, F.k) / speed(); labels(); if (!raf) raf = requestAnimationFrame(tick); }
  function pause() { if (!F) return; F.playing = false; if (raf) cancelAnimationFrame(raf); raf = 0; labels(); }
  const step = d => { pause(); show((F.k + d + F.n) % F.n); };
  function settings(per, across, n) {
    F.per = Math.max(1, Math.min(F.vols.length * PAGES, Math.round(per) || 1)); F.across = Math.max(1, Math.min(F.per, Math.round(across) || 1)); F.n = Math.max(1, Math.min(Math.ceil(F.vols.length * PAGES / F.per), Math.round(n) || 1));
    $('flPer').value = F.per; $('flAcross').value = F.across; $('flN').value = F.n; $('flGal').classList.toggle('hidden', F.n < 2 || !!F.about); $('flSeek').max = F.n - 1; joined.clear(); says(); if (view) view.fit = true; show(Math.min(F.k, F.n - 1));
  }
  // o: { vols: [{ content } | { c } | { ref }], meta: { w, h, n, d } or null, name }
  async function open(o) {
    let m = o.meta && clean(o.meta); const vols = o.vols;
    if (!m) { // nothing known: a page a frame, up to the last page that has anything on it
      const last = await contentOf(vols[vols.length - 1]); let i = BM.N - 1; while (i > 0 && !last[i]) i--; m = { w: 1, h: 1, n: (vols.length - 1) * PAGES + (i / PN | 0) + 1, d: 100 };
    }
    pause(); F = { vols, meta: m, gif: !!o.meta, name: o.name || '', about: o.about || null, k: 0, shown: -1, loop: true, playing: false, per: 1, across: 1, n: 1, sight: null, due: 0 };
    openSheet('flipSheet'); $('flipSheet').querySelector('h2').textContent = F.name || 'Flipbook'; $('flShare').classList.toggle('hidden', !F.gif); $('flAbout').classList.toggle('hidden', !F.about); $('flGal').classList.toggle('hidden', F.n < 2 || !!F.about); $('flSpeed').value = 0; $('flWait').textContent = 'Opening the book\u2026';
    await P.ready(); BabelStage.inkTick(); if (!view) view = LP.view($('flBox'), () => F && F.sight, { lines: false, tap: p => { if (view.fit) view.zoom(Math.max(4 / view.k / 8, 2.5), p.x, p.y); else view.refit(); }, /*@dev*/ over: (g, v) => BabelStage.readout(g, v) /*@/dev*/ });
    settings(m.w * m.h, m.w, m.n); const want = F; await need(0); if (F !== want) return; play();
    for (let v = 1; v < vols.length; v++) { try { await contentOf(vols[v]); } catch (e) { break; } }   // the other volumes, quietly, so that the first round does not wait
  }
  $('flPlay').onclick = () => { if (F) F.playing ? pause() : play(); }; $('flPrev').onclick = () => F && step(-1); $('flNext').onclick = () => F && step(1);
  $('flLoop').onclick = () => { F.loop = !F.loop; labels(); }; $('flSeek').oninput = () => { const k = +$('flSeek').value; pause(); show(k); };
  $('flSpeed').oninput = () => { if (!F) return; F.due = performance.now() + delayOf(F.meta, F.k) / speed(); labels(); says(); };
  $('flPer').onchange = () => { const per = +$('flPer').value || 1; settings(per, Math.min(F.across, per), Math.ceil(F.n * F.per / Math.max(1, per))); };
  $('flAcross').onchange = () => settings(F.per, +$('flAcross').value, F.n); $('flN').onchange = () => settings(F.per, F.across, +$('flN').value);
  addEventListener('keydown', e => { if (!F || navStack[navStack.length - 1] !== 'flipSheet' || e.target.matches && e.target.matches('input,textarea,select,button')) return; if (e.key === ' ') { e.preventDefault(); F.playing ? pause() : play(); } else if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1); });

  // ---------- sharing: the letters of all frames are one long passage; the link's entry in the store keeps the frame size and timing, too ----------
  async function shareGif(vols, meta, k) {
    let text; try {
      text = await withWork('Reading the books\u2026', async () => { const out = [], pages = meta.w * meta.h * meta.n; for (let p = 0; p < pages; p++) { const C = await contentOf(vols[p / PAGES | 0]), at = (p % PAGES) * PN; out.push(String.fromCharCode.apply(null, C.subarray(at, at + PN).map(d => d + 32))); if (p % 40 === 39) await new Promise(r => setTimeout(r, 0)); } return out.join(''); }, 120000);
    } catch (e) { if (!e.cancelled) toast('It could not be shared: ' + e.message, 4000); return; }
    const v = vols[k], c = v.c || await refCoords(Object.assign({}, v.ref)), content = await contentOf(v), short = text.length <= 4000;
    const recipe = { b: { k: 'f', t: short ? text : '', st: 0, md: 'unbroken', fl: 'blank', sd: 0, v: k, flip: meta }, df: 0, ds: 0 }; if (!short) { recipe.b.big = true; longText = { sd: 0, t: text }; }
    await shareBook({ c, page: 0, runs: [], content, recipe });
  }
  $('flGal').onclick = () => { if (!F) return; pause(); if (F.per % F.across) { toast('To send it, the pages of a frame have to fill whole rows.', 4000); return; } BabelGal.flip(F.vols, { w: F.across, h: F.per / F.across, n: F.n, d: F.meta.d }, F.name); };
  $('flAbout').onclick = () => { if (F && F.about) { pause(); F.about(); } };
  $('flShare').onclick = () => { if (!F) return; pause(); shareGif(F.vols, F.meta, 0); };
  // a shared link that came with a frame size and timing (share-app.js)
  function shared(flip, b, found) {
    const meta = clean(flip); if (!meta || !found) return; const vols = found.vols.map((v, k) => { const c = Object.assign({}, v.coords, { floor: BM.sNorm(v.coords.floor), seg: BM.sNorm(v.coords.seg) }); return { c, content: k === 0 ? found.content : null }; });
    const key = found.content && hashOf(found.content); if (key) session.set(key, { meta, vols, k: 0 }); session.set('place|' + placeKey(vols[b.v || 0] && vols[b.v || 0].c), { meta, vols, k: b.v || 0 });
  }
  const placeKey = c => c ? [c.side, c.shelf, c.vol, sKeyOf(c.floor), sKeyOf(c.seg)].join('|') : '';
  const sKeyOf = s => { const h = BM.hashRange(s.d, 0, s.d.length, 7); return (s.neg ? '-' : '+') + s.d.length + ':' + h[0]; };

  // ---------- in the reader: a button under a book that is a flipbook, and "Play as flipbook" in More for any book ----------
  const door = document.createElement('button'); door.type = 'button'; door.id = 'rFlip'; door.className = 'hidden'; $('why').before(door);
  const found = b => b && b.content ? (b.c && session.get('place|' + placeKey(b.c))) || known(b.content) : null;
  function openFor(b) {
    const s = found(b); if (s) { if (!s.vols[s.k].content) s.vols[s.k].content = b.content; return open({ vols: s.vols, meta: s.meta, name: s.name }); }
    const set = b.set && b.set.vols.length > 1 ? b.set : null; return open({ vols: set ? set.vols.map((v, i) => ({ c: v.coords, content: i === set.k ? b.content : null })) : [{ content: b.content }], meta: null, name: b.name || (b.fb ? b.fb.title : '') });
  }
  const oldLook = P.look;
  P.look = b => { oldLook(b); const s = found(b); door.classList.toggle('hidden', !s); if (s) { door.textContent = 'Play the flipbook (' + s.meta.n + ' frames)'; door.onclick = () => openFor(b); } };
  $('mText').insertAdjacentHTML('afterend', '<button type="button" id="mFlip" class="wide">Play as flipbook</button>');
  $('mFlip').onclick = () => { const b = st.book; goBack(); if (b) openFor(b); };

  const api = { open, play, pause, step, clean, lengthOf, pack, hashOf, remember, known, shareGif, shared, contentOf, stats, delayOf, found,
    get state() { return F && { k: F.k, shown: F.shown, n: F.n, per: F.per, across: F.across, playing: F.playing, loop: F.loop, speed: speed(), vols: F.vols.length, delays: F.meta.d, gif: F.gif }; },
    get view() { return view; }, get surface() { return F && F.sight; } };
  window.BabelFlip = api; return api;
})();
