// =====================================================================
// Paint a page: a GIF. Every frame becomes a drawing in letters, made like a photo's; the frames stand on consecutive pages, frame after frame,
// W x H pages each, shown as letters on their pages (letterpic.js) before anything is looked for, and a GIF of more than 410 pages goes on in the next volumes, like any long text. Nothing leaves the device.
// Decoded by the browser's ImageDecoder where there is one, else by the small decoder below. Player: flipbook.js.
// =====================================================================
{
  const P = PT, PN = BM.PAGE, PAGES = BM.PAGES, MAXBOOKS = 10, MAXFRAMES = 2000, BUDGET = 16e6;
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
  const LP = BabelLetters, UI = BabelStage, TUNE = P.photoStyle.TUNE;
  P.sheet('gifSheet', 'GIF', P.head('GIF into books') + '<div id="gfBody" class="lp-main">' +
    '<div id="gfView" class="lp-view hidden"><div id="gfStage" class="lp-stage"><div id="gfSrcBox" class="lp-box"><canvas id="gfSrc" aria-label="The GIF"></canvas></div><div id="gfBox" class="lp-box" aria-label="The frame in letters"><div id="gfHint" class="lp-tip"></div></div></div>' +
    '<div class="lp-row lp-keys"><button type="button" id="gfPrevB" aria-label="One frame back">&#9664;&#10073;</button><button type="button" id="gfPlayB" class="pri">Pause</button><button type="button" id="gfNext" aria-label="One frame on">&#10073;&#9654;</button><label class="gf-at"><span id="gfAtSays"></span><input id="gfAt" type="range" min="0" step="1" aria-label="Which frame is shown"></label><button type="button" data-see="book">Letters</button><button type="button" data-see="gif">GIF</button><button type="button" data-see="both">Both</button></div></div>' +
    '<div id="gfMain" class="lp-side hidden">' + UI.tabRow([['size', 'Size'], ['look', 'Look'], ['place', 'Position'], ['frames', 'Frames']]) + '<div class="lp-panes">' +
    '<div data-pane="size">' + UI.sizeHTML('gf') + '</div>' +
    '<div data-pane="look"><div class="lp-row"><select id="gfLook" aria-label="Look"></select>' + UI.inkSel('gfInk') + '<button type="button" id="gfInvert">Invert</button></div>' + UI.tuneHTML('gfT', TUNE) + '</div>' +
    '<div data-pane="place"><div class="lp-row"><button type="button" id="gfFit">Fit</button><button type="button" id="gfFill">Fill</button><button type="button" id="gfMid">Centre</button><button type="button" id="gfUndo">Undo</button></div><label class="lp-line"><span id="gfZoomSays"></span><input id="gfZoom" type="range" min="0.3" max="6" step="0.05" aria-label="Zoom"></label></div>' +
    '<div data-pane="frames"><div class="lp-own">' + UI.step('gfFrom', 'From') + UI.step('gfTo', 'To') + '</div><div class="lp-row"><label class="lp-line"><span id="gfSpeedSays"></span><input id="gfSpeed" type="range" min="-2" max="2" step="0.25" aria-label="Speed"></label><button type="button" id="gfOther" style="flex:0 0 92px">Other GIF</button></div></div>' +
    '</div></div>' +
    '<div id="gfFiles" class="sh-body"><div class="row two"><button type="button" class="pri" id="gfPick">Choose a GIF</button>' + /*@dev*/ '<button type="button" id="gfTest" class="hidden">Test GIF</button>' + /*@/dev*/ '</div><input id="gfFile" type="file" accept="image/gif,.gif" hidden>' +
    '<p class="small" id="gfHello" role="status"></p></div>' +
    '<div id="gfBar" class="lp-bar hidden"><p id="gfMsg" role="status"></p><progress id="gfProg" max="1" value="0" class="hidden"></progress><div class="lp-row" id="gfDo"><button type="button" id="gfGal">To the gallery</button><button type="button" class="pri" id="gfGo">Find the book</button></div><button type="button" class="wide hidden" id="gfStop">Cancel</button></div></div>', 'lp', false);
  P.sheet('gifOut', 'The books of the GIF', P.head('Your flipbook') + '<div class="sh-body" id="gfOut"></div>');
  document.head.insertAdjacentHTML('beforeend', '<style>#gfSrc{position:absolute;inset:3px;width:calc(100% - 6px);height:calc(100% - 6px);object-fit:contain}#gfStage[data-see=book] #gfSrcBox,#gfStage[data-see=gif] #gfBox{display:none}' +
    '#gfView .lp-keys>button{flex:0 0 46px;padding:2px;font-size:14px}#gfView .lp-keys>#gfPlayB{flex-basis:58px}#gfView .lp-keys>[data-see]{flex-basis:56px}#gfView:not(.broad) button[data-see=book],#gfView:not(.broad) button[data-see=both]{display:none}.gf-at{flex:1 1 0;min-width:60px;position:relative;height:48px;font:400 13px/16px var(--cond)}.gf-at>span{position:absolute;left:4px;top:0;white-space:nowrap;pointer-events:none}.lp-main .gf-at>input{display:block;height:48px;width:100%;padding-top:16px;box-sizing:border-box}#gfFiles.hidden{display:none}</style>');

  let G = null, job = 0, busy = false;   // G: the GIF that was chosen; job: a newer number stops the older work
  const pos = { zoom: 1, x: 0, y: 0, fill: false, shape: 2 }, S = { w: 1, h: 1, look: 'Photo', own: {}, invert: false, pos, speed: 0, from: 0, to: 0 };
  // a GIF's grain stays where it is from frame to frame (Pattern), so that what stands still in the GIF keeps its letters
  const base = () => { const Y = P.photoStyle; return Object.assign({}, Y.BASE, { dither: 'pattern', amount: 0.8 }, G ? G.levels : null, Y.LOOKS[S.look] || {}); }, settings = () => Object.assign(base(), S.own, { invert: S.invert });
  const count = () => S.to - S.from + 1, per = () => S.w * S.h, pages = () => count() * per(), books = () => Math.ceil(pages() / PAGES);
  const rate = () => Math.pow(2, S.speed), delayAt = k => Math.max(20, Math.min(60000, Math.round(G.delays[k] / rate()))), delays = () => Array.from({ length: count() }, (_, k) => delayAt(S.from + k));
  const shape = () => G.frames[0].width / G.frames[0].height, shapeFit = () => P.pagesFor(shape(), S.w, S.h, 3);   // a page is as wide as it is high
  const booksFor = (w, h) => Math.ceil(count() * w * h / PAGES);

  // ---------- the letters of the frames: what the preview shows is what goes into the books ----------
  // Of no more pages than the books may hold, a byte a letter. A change begins anew (gen), the frame shown first and alone, the others behind it by another hand
  const BUDGETP = MAXBOOKS * PAGES, cache = new Map();   // frame -> its letters, page after page
  const sight = { nx: 1, ny: 1, data: null, base: 32, ver: 0 }; let view = null, gen = 0, cur = 0, playing = false, raf = 0, due = 0, shownGen = -1, shownAt = -1;
  const times = { changed: 0, frame: 0, all: 0, others: 0 };   // ms from the last change to the whole new frame on the screen, and to all frames made; how many frames there were by then
  const open_ = () => !$('gifSheet').classList.contains('hidden'), ready = () => { let n = 0; for (let k = S.from; k <= S.to; k++) if (cache.has(k)) n++; return n; };
  const lightOf = k => G.lum[k] || (G.lum[k] = LP.light(G.frames[k])), kit = () => LP.kitOf(Array.from({ length: 95 }, (_, i) => 32 + i), true);
  async function frameMade(hand, k, stop) { const g = G, mine = gen, f = g.frames[k], r = await LP.make(hand, lightOf(k), { nx: S.w, ny: S.h, at: LP.lay(f.width, f.height, Object.assign({ nx: S.w, ny: S.h }, pos)).at }, settings(), kit(), stop); return r && { g, mine, k, nx: S.w, ny: S.h, chars: r.chars }; }
  function put(r) { // a frame's letters are kept, if nothing has changed since
    if (!r || r.g !== G || r.mine !== gen) return; const n = per(); if (cache.size * n + n > BUDGETP) for (const k of cache.keys()) { if (cache.size * n + n <= BUDGETP) break; if (k !== cur) cache.delete(k); } cache.set(r.k, r.chars);
  }
  function see_(r) { // onto the screen. While a finger drags, letters that are one step behind are still better than the old ones
    if (!r || r.g !== G || r.k !== cur && r.mine === shownGen) return; sight.nx = r.nx; sight.ny = r.ny; sight.data = r.chars; sight.ver++; shownGen = r.mine; shownAt = r.k; if (view) view.now(); if (r.mine === gen && !times.frame) { times.frame = performance.now() - times.changed; times.others = ready(); /*@dev*/ if (view) view.over(); /*@/dev*/ }
  }
  let failed = -1; const wrong = e => { if (failed !== gen) { failed = gen; $('gfMsg').textContent = 'The frames could not be turned into letters.'; logError('GIF: ' + e.message); } };
  const front = LP.latest(async () => { const k = cur; if (!G || shownGen === gen && shownAt === k) return null; if (cache.has(k)) return { g: G, mine: gen, k, nx: S.w, ny: S.h, chars: cache.get(k) }; if (failed === gen) return null; try { sizeSeen(); return await frameMade(0, k); } catch (e) { wrong(e); return null; } }, r => { put(r); see_(r); if (r && r.mine !== gen) front(); else if (r) behind(); });
  function sizeSeen() { if (view && sight.data && (sight.nx !== S.w || sight.ny !== S.h)) view.fit = true; }
  let filling = false; async function behind() { // the other frames, the next ones first
    if (filling || !G || LP.alone && front.busy) return; filling = true;
    try { for (;;) { if (!G || failed === gen || !(open_() || busy)) break; const n = count(); let k = -1; for (let d = 1; d < n; d++) { const q = S.from + (Math.max(0, cur - S.from) + d) % n; if (!cache.has(q)) { k = q; break; } } if (k < 0 && !cache.has(cur)) k = cur; if (k < 0) break; if ((cache.size + 1) * per() > BUDGETP) break; const mine = gen; put(await frameMade(1, k, () => mine !== gen)); if (LP.alone) await rest(); } if (G && ready() === count() && !times.all) times.all = performance.now() - times.changed; }
    catch (e) { wrong(e); } finally { filling = false; }
  }
  function frameSays() { $('gfAt').value = cur; $('gfAtSays').textContent = 'Frame ' + (cur + 1) + ' of ' + G.frames.length; }
  function show(k) {
    cur = k; frameSays(); const f = G.frames[k], c = $('gfSrc'); if (c.width !== f.width || c.height !== f.height) { c.width = f.width; c.height = f.height; } const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); g.drawImage(f, 0, 0);
    if (cache.has(k) && !(shownGen === gen && shownAt === k)) { sizeSeen(); see_({ g: G, mine: gen, k, nx: S.w, ny: S.h, chars: cache.get(k) }); } else front();
  }

  // ---------- playing the preview ----------
  function tick(t) {
    raf = 0; if (!G || !playing || !open_()) return;
    if (t >= due && shownAt === cur && shownGen === gen && count() > 1) { const k = S.from + (cur - S.from + 1) % count(); show(k); const step = delayAt(k); due = t - due > step ? t + step : due + step; if (cache.size < count()) behind(); }
    raf = requestAnimationFrame(tick);
  }
  function play(on) { playing = on; $('gfPlayB').textContent = on ? 'Pause' : 'Play'; if (raf) cancelAnimationFrame(raf); raf = 0; if (on && G) { due = performance.now() + delayAt(cur); raf = requestAnimationFrame(tick); } }
  new MutationObserver(() => { if (G && open_()) { if (view) view.all(); play(playing); behind(); } }).observe($('gifSheet'), { attributes: true, attributeFilter: ['class'] });
  function see(mode) { $('gfStage').dataset.see = mode; $('gfView').querySelectorAll('button[data-see]').forEach(b => { b.classList.toggle('on', b.dataset.see === mode); b.setAttribute('aria-pressed', b.dataset.see === mode); }); if (view) view.all(); }

  // ---------- the preview: a tap looks closer and back. Only in Position does a finger move the picture ----------
  const mover = UI.mover({ pos, grid: () => [S.w, S.h], pic: () => G && G.frames[cur], view: () => view, changed: () => changed(), settled: () => { if (view && mover.on) view.all(); } });
  function makePreview() {
    if (view) return; view = LP.view($('gfBox'), () => sight, { margin: mover.margin, mine: mover.mine, down: mover.down, move: mover.move, up: mover.up, cancel: mover.cancel, pinch: mover.pinch, pinched: mover.pinched,
      tap: p => { if (mover.on) return; if (view.fit) view.zoom(Math.max(4 / view.k / 8, 2.5), p.x, p.y); else view.refit(); },
      over: (g, v) => { mover.over(g, v); $('gfHint').textContent = mover.on ? (mover.moving ? '' : 'Drag the picture, ' + UI.zoomWord + ' to zoom') : ''; /*@dev*/ UI.readout(g, v, 'frame in ' + Math.round(times.frame) + ' ms, ready ' + ready() + ' of ' + count()); /*@/dev*/ } });
  }
  const tabs = UI.tabs($('gfMain'), id => { mover.on = id === 'place'; });
  const size = UI.sizer({ id: 'gf', get: () => [S.w, S.h], set: (w, h) => { S.w = w; S.h = h; changed(); }, match: () => G && shapeFit(), note: (w, h) => { const n = booksFor(w, h); return UI.plural(count() * w * h, 'page') + ', ' + UI.plural(n, 'book') + (n > MAXBOOKS ? ': too many' : ''); }, brief: (w, h) => UI.plural(booksFor(w, h), 'book'), ok: (w, h) => booksFor(w, h) <= MAXBOOKS });
  const tune = UI.tuner('gfT', TUNE, k => settings()[k], (k, v) => { S.own[k] = v; changed(); }, k => { delete S.own[k]; changed(); });
  const fromStep = UI.stepper('gfFrom', () => S.from + 1, v => { S.from = v - 1; S.to = Math.max(S.from, S.to); cur = S.from; changed(false); }, () => [1, G ? G.frames.length : 1]);
  const toStep = UI.stepper('gfTo', () => S.to + 1, v => { S.to = v - 1; S.from = Math.min(S.from, S.to); cur = S.to; changed(false); }, () => [1, G ? G.frames.length : 1]);
  function summary() {
    const ms = delays().reduce((a, b) => a + b, 0), many = books(), over = many > MAXBOOKS; if (!busy) $('gfMsg').textContent = UI.plural(count(), 'frame') + ', ' + S.w + ' x ' + S.h + ', ' + UI.plural(pages(), 'page') + ' in ' + UI.plural(many, 'book') + ', ' + (ms / 1000).toFixed(1) + ' s a round';
    $('gfGo').disabled = $('gfGal').disabled = over || busy; $('gfGo').textContent = over ? 'Over ' + MAXBOOKS + ' books: fewer frames or pages' : many > 1 ? 'Find the ' + many + ' books' : 'Find the book';
  }
  function values() {
    $('gfLook').value = S.look; $('gfInvert').classList.toggle('on', S.invert); $('gfZoom').value = pos.zoom; $('gfZoomSays').textContent = 'Zoom ' + pos.zoom.toFixed(2) + 'x'; $('gfSpeed').value = S.speed; $('gfSpeedSays').textContent = 'Speed ' + +rate().toFixed(2) + 'x'; $('gfUndo').disabled = !mover.undos;
    const still = !pos.x && !pos.y && pos.zoom === 1; $('gfFit').classList.toggle('on', still && !pos.fill); $('gfFill').classList.toggle('on', still && pos.fill); const at = $('gfAt'); at.min = S.from; at.max = S.to; frameSays(); size.show(); tune.show(); fromStep(); toStep(); summary();
  }
  // a change that alters the letters (text), or only how they are played
  function changed(text) {
    if (!G) return; if (busy) stop(); result = null;
    if (text !== false) { gen++; cache.clear(); times.changed = performance.now(); times.frame = times.all = 0; }
    cur = Math.max(S.from, Math.min(S.to, cur)); values(); show(cur); if (text === false) behind();
  }

  function fit() { // at first: the GIF's own shape, three pages at most each way, in one book if that can be
    for (const most of [3, 2, 1]) { let best = null; for (let w = 1; w <= most; w++) for (let h = 1; h <= most; h++) { const d = Math.abs(Math.log(w / h / shape())); if (!best || d < best[2] - 0.02 || d < best[2] + 0.02 && w * h > best[0] * best[1]) best = [w, h, d]; } if (G.frames.length * best[0] * best[1] <= PAGES || most === 1) return best; }
  }
  async function load(buf, name) {
    const mine = ++job; busy = false; play(false); if (G) LP.forget(G.lum.filter(x => x).map(x => x.key)); G = null; cache.clear(); sight.data = null; shownGen = shownAt = -1; done_();
    for (const id of ['gfView', 'gfMain', 'gfBar']) $(id).classList.add('hidden'); $('gfFiles').classList.remove('hidden'); $('gfHello').textContent = 'Reading the GIF\u2026';
    try {
      await P.ready(); const gif = await decode(buf, t => { if (mine === job) $('gfHello').textContent = t + '\u2026'; }, () => mine === job); if (mine !== job) return false;
      G = Object.assign(gif, { name: name || 'GIF', lum: [], buf }); const n = G.frames.length, some = []; for (let i = 0; i < Math.min(n, 8); i++) { some.push(lightOf(Math.floor(i * n / Math.min(n, 8)))); await rest(); if (mine !== job) return false; } G.levels = LP.levels(some);
      S.from = 0; S.to = n - 1; cur = 0; [S.w, S.h] = fit(); size.own = false; Object.assign(pos, { zoom: 1, x: 0, y: 0, fill: false }); mover.clear(); S.speed = 0; S.own = {}; failed = -1;
      $('gfFiles').classList.add('hidden'); for (const id of ['gfView', 'gfMain', 'gfBar']) $(id).classList.remove('hidden'); makePreview(); $('gfOther').textContent = 'Other GIF';
      if (n >= MAXFRAMES) toast('Only the first ' + MAXFRAMES + ' frames are read.', 4000);
      const wide = $('gfStage').clientWidth >= 600; $('gfView').classList.toggle('broad', wide); see(wide ? 'both' : 'book'); if (!tabs.on || tabs.on === 'place') tabs.set('size'); changed(); view.refit(); play(true); return true;
    } catch (e) { if (mine === job) { busy = false; G = null; hello('This GIF could not be read: ' + e.message + '.'); } return false; }
  }
  const hello = t => { $('gfHello').textContent = t || 'Each frame becomes a drawing in letters, and the drawings stand on the pages of a book, one after another. The GIF stays on this device.'; };

  // ---------- all frames into letters, then their books ----------
  let result = null;
  function done_() { busy = false; $('gfProg').classList.add('hidden'); $('gfStop').classList.add('hidden'); $('gfGo').classList.remove('hidden'); $('gfGal').classList.remove('hidden'); if (G) summary(); }
  function stop() { job++; done_(); }
  // the GIF's frames to the gallery: its books are found first, then the sheet that sends it. A frame too large: the size is made smaller here, and it goes on
  const after = (gal, o) => gal ? toGallery(o) : shown();
  // the GIF's frames to the last step before the wall (hang.js), where they become letters for the cut that will hang; no book is looked for here
  function hangPic(g, from, n, set, w, h, p, times, more) { const q = Object.assign({}, set), at = Object.assign({}, p), light = k => g.lum[from + k] || (g.lum[from + k] = LP.light(g.frames[from + k])); return { kind: 'picture', n, nx: w, ny: h, canvas: k => g.frames[from + k], light, Q: q, kit, base: hvBase(g.frames[0].width, g.frames[0].height, at, w, h), times, keep: async () => g.buf && g.buf.byteLength < 8e6 ? { gif: true, bytes: new Uint8Array(g.buf), from, n, Q: q, w, h, pos: at, times, name: g.name } : null }; }
  async function hang(o) { if (!G || busy || books() > MAXBOOKS) return; play(false); await P.ready(); P.galShow(BabelGal.source(hangPic(G, S.from, count(), settings(), S.w, S.h, pos, delays()), G.name.replace(/\.gif$/i, '').slice(0, 40), o)); }
  async function from(k) { const buf = k.bytes.slice().buffer, g = Object.assign(await decode(buf, () => { }, () => true), { name: k.name, lum: [], buf }); return hangPic(g, k.from, k.n, k.Q, k.w, k.h, k.pos, k.times); }   // kept on this device when it was hung
  async function toGallery(o) {
    const R = result; if (!R) return; const nx = R.meta.w, ny = R.meta.h;
    const smaller = async () => { let best = [1, 1]; for (let w = 1; w <= nx; w++) for (let h = 1; h <= ny; h++) if (w * h <= 400 && Math.abs(Math.log(w / h / (nx / ny))) < 0.2 && w * h > best[0] * best[1]) best = [w, h]; S.w = best[0]; S.h = best[1]; size.own = true; goBack(); changed(); await go(true, o); };
    await BabelGal.flip(R.vols, R.meta, R.name, Object.assign({ shrink: smaller }, o));
  }
  async function go(gal, o) {
    gal = gal === true; if (!G || busy || books() > MAXBOOKS) return; if (result) { await after(gal, o); return; } const mine = ++job; busy = true; if (failed === gen) failed = -1; summary(); $('gfGo').classList.add('hidden'); $('gfGal').classList.add('hidden'); $('gfStop').classList.remove('hidden'); const bar = $('gfProg'); bar.classList.remove('hidden'); bar.value = 0;
    const nx = S.w, ny = S.h, from = S.from, n = count(), meta = { w: nx, h: ny, n, d: BabelFlip.pack(delays()) }, t0 = performance.now(); let text = '';
    // the letters the preview shows; the frames it has not come to yet are made now, by the same hand
    for (;;) { if (mine !== job) return; if (failed === gen) { stop(); $('gfMsg').textContent = 'The frames could not be turned into letters.'; return; } const k = ready(); if (k === n) break; bar.value = k / n * 0.2; $('gfMsg').textContent = 'Frame ' + (k + 1) + ' of ' + n + ' into letters\u2026'; front(); behind(); await new Promise(r => setTimeout(r, 30)); }
    const letters = performance.now() - t0;
    { const parts = []; for (let k = 0; k < n; k++) { const c = cache.get(from + k); for (let i = 0; i < c.length; i += PN) parts.push(String.fromCharCode.apply(null, c.subarray(i, i + PN))); if (k % 40 === 39) { await rest(); if (mine !== job) return; } } text = parts.join(''); }
    $('gfMsg').textContent = 'Finding the ' + (books() > 1 ? books() + ' books' : 'book') + '\u2026'; await rest(); const t1 = performance.now();
    let r; try { await workerUp; r = await call('find', { text, start: 0, mode: 'unbroken', surround: 'blank', seed: 0 }, m => { if (mine === job) bar.value = 0.2 + 0.8 * m.progress; }); }
    catch (e) { if (mine === job) { stop(); $('gfMsg').textContent = e.cancelled ? 'Cancelled.' : 'The books could not be found: ' + e.message; } return; }
    if (mine !== job) return; const finding = performance.now() - t1;
    const vols = [], keys = [];
    for (let k = 0; k < r.vols.length; k++) {
      const c = r.vols[k].coords; c.floor = BM.sNorm(c.floor); c.seg = BM.sNorm(c.seg); c.r = placeRecipe(c.floor, c.seg);
      // the letters of each volume as they were written: the same as the book at its place holds
      const content = new Uint8Array(BM.N), at = k * BM.N, len = Math.min(BM.N, text.length - at); for (let i = 0; i < len; i++) content[i] = text.charCodeAt(at + i) - 32;
      vols.push({ c, content }); keys.push(BabelFlip.hashOf(content)); await rest(); if (mine !== job) return;
    }
    BabelFlip.remember(meta, vols, keys);
    result = { meta, vols, keys, name: G.name.replace(/\.gif$/i, '').slice(0, 40), ms: performance.now() - t0, letters, finding };
    done_(); await after(gal, o);
  }
  function shown() {
    const R = result, many = R.vols.length;
    $('gfOut').innerHTML = `<div class="card"><div class="big">${many > 1 ? 'Found: ' + many + ' volumes' : 'Found: one book'}</div><p>${UI.plural(R.meta.n, 'frame')}, ${R.meta.w} x ${R.meta.h} ${R.meta.w * R.meta.h > 1 ? 'pages' : 'page'} each, on ${UI.plural(R.meta.n * R.meta.w * R.meta.h, 'page')}.</p><button type="button" class="pri wide" id="gfPlay">Play</button><button type="button" class="wide" id="gfOutGal">To the gallery</button><button type="button" class="wide" id="gfKeep">Keep in My books</button><button type="button" class="wide" id="gfShare">Share</button></div>` +
      R.vols.map((v, k) => `<div class="card vol"><b>${many > 1 ? 'Volume ' + (k + 1) + ' of ' + many : 'The book'}</b><div>Floor ${numLink(v.c.floor, 'Floor')}<br>Segment ${numLink(v.c.seg, 'Segment')}</div><div>${esc(placeLine(v.c).replace(/ \u00b7 /g, ', '))}<br>Frames from page 1${many > 1 ? ' (book ' + (k + 1) + ')' : ''}</div><button type="button" class="wide" data-open="${k}">Open this book</button></div>`).join('');
    $('gfPlay').onclick = () => BabelFlip.open({ vols: R.vols, meta: R.meta, name: R.name });
    $('gfShare').onclick = () => BabelFlip.shareGif(R.vols, R.meta, 0);
    $('gfKeep').onclick = keep; $('gfOutGal').onclick = () => toGallery();
    $('gfOut').querySelectorAll('[data-open]').forEach(b => b.onclick = () => { const v = R.vols[+b.dataset.open]; openBookAt(v.c, { content: v.content, page: 0, recipe: v.c.r }); });
    openSheet('gifOut'); $('gfOut').scrollTop = 0;
  }
  function keep() {
    const R = result, ref = v => ({ r: v.c.r, mv: 2, side: v.c.side, shelf: v.c.shelf, vol: v.c.vol, page: 0 });
    MyB.addFind({ id: 'find' + Date.now().toString(36), name: R.name || 'Flipbook', ref: ref(R.vols[0]), note: 'A flipbook of ' + R.meta.n + ' frames' + (R.vols.length > 1 ? ' in ' + R.vols.length + ' volumes' : '') + '.', at: Date.now(), flip: Object.assign({}, R.meta, { keys: R.keys, vols: R.vols.map(ref) }) });
  }

  // ---------- opening, controls ----------
  async function open() {
    openSheet('gifSheet'); await P.ready(); LP.warm();
    if (!$('gfLook').options.length) $('gfLook').innerHTML = Object.keys(P.photoStyle.LOOKS).map(n => '<option>' + n + '</option>').join(''); UI.inkTick(); if (!G) hello();
    /*@dev*/ $('gfTest').classList.toggle('hidden', !devOn); /*@/dev*/
  }
  UI.typing($('gifSheet')); UI.lists($('gifSheet'));
  $('gfLook').onchange = () => { S.look = $('gfLook').value; S.own = {}; changed(); }; $('gfInvert').onclick = () => { S.invert = !S.invert; changed(); };
  $('gfFit').onclick = () => mover.put({ fill: false, zoom: 1, x: 0, y: 0 }); $('gfFill').onclick = () => mover.put({ fill: true, zoom: 1, x: 0, y: 0 }); $('gfMid').onclick = () => mover.put({ x: 0, y: 0 }); $('gfUndo').onclick = () => mover.undo(); $('gfZoom').oninput = () => mover.slide('zoom', +$('gfZoom').value);
  $('gfSpeed').oninput = () => { S.speed = +$('gfSpeed').value; due = performance.now() + delayAt(cur); changed(false); };
  const step = d => { play(false); show(S.from + (cur - S.from + d + count()) % count()); };
  $('gfPrevB').onclick = () => G && step(-1); $('gfNext').onclick = () => G && step(1); $('gfPlayB').onclick = () => G && play(!playing);
  $('gfAt').oninput = () => { if (!G) return; const k = +$('gfAt').value; play(false); show(k); };
  $('gfView').querySelectorAll('button[data-see]').forEach(b => b.onclick = () => see(b.dataset.see === $('gfStage').dataset.see ? 'book' : b.dataset.see));
  $('gfGo').onclick = () => go(); $('gfGal').onclick = () => hang(); $('gfStop').onclick = () => { stop(); $('gfMsg').textContent = 'Cancelled.'; };
  $('gfPick').onclick = $('gfOther').onclick = () => $('gfFile').click();
  const take = async f => { if (f.size > 30e6) { if (G) toast('That file is over 30 MB.'); else hello('That file is over 30 MB.'); return; } stop(); load(await f.arrayBuffer(), f.name); };   // from the file button, or dropped (dropfile.js)
  $('gfFile').onchange = () => { const f = $('gfFile').files[0]; $('gfFile').value = ''; if (f) take(f); };
  const door = document.createElement('button'); door.type = 'button'; door.id = 'ptGif'; door.textContent = 'GIF'; door.onclick = open; $('ptPhoto').after(door);

  const str = c => { let t = ''; for (let i = 0; i < c.length; i += PN) t += String.fromCharCode.apply(null, c.subarray(i, i + PN)); return t; };
  Object.assign(window.BabelPaint, { gif: { open, take, load: async (buf, name) => { await open(); stop(); return load(buf, name); }, go, hang, from, settings: S, times, set: o => { Object.assign(S, o); changed(); }, mover, tabs, textOf: k => cache.has(k) ? str(cache.get(k)) : null, shownText: () => sight.data ? str(sight.data) : '', get preview() { return { frame: cur, shown: shownAt, fresh: shownGen === gen, playing, gen, ready: G ? ready() : 0, view, see: $('gfStage').dataset.see }; }, decode: buf => decode(buf, () => { }, () => true), get info() { return G && { frames: G.frames.length, delays: G.delays, via: G.via, count: count(), per: per(), pages: pages(), books: books(), busy }; }, get result() { return result; }, frame: i => G.frames[i] } });

  /*@dev*/
  // a GIF made here, 16 frames in 16 greys: a head that turns, softly lit, with dark and light parts (paint-import.js draws it). Uncompressed LZW (a clear code before the table grows), which every reader takes
  function testGif(n = 16, w = 180, h = 180, draw) { // draw(canvas, 0..1): another scene than the head
    const out = [...'GIF89a'].map(c => c.charCodeAt(0)), two = v => out.push(v & 255, v >> 8), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
    two(w); two(h); out.push(0xf3, 0, 0); for (let i = 0; i < 16; i++) out.push(i * 17, i * 17, i * 17);
    out.push(0x21, 0xff, 11, ...[...'NETSCAPE2.0'].map(c => c.charCodeAt(0)), 3, 1, 0, 0, 0);
    for (let f = 0; f < n; f++) {
      (draw || P.testScene)(c, f / n); const px = g.getImageData(0, 0, w, h).data;
      out.push(0x21, 0xf9, 4, 4, 10, 0, 0, 0, 0x2c); two(0); two(0); two(w); two(h); out.push(0, 4);
      const data = []; let acc = 0, have = 0, run = 0; const code = c => { acc |= c << have; have += 5; while (have >= 8) { data.push(acc & 255); acc >>= 8; have -= 8; } };
      code(16); for (let i = 0; i < w * h; i++) { code(Math.max(0, Math.min(15, Math.round(px[i * 4] / 17 + ((i % w + (i / w | 0)) % 2 - 0.5) * 0.5)))); if (++run === 14) { code(16); run = 0; } } code(17); if (have) data.push(acc & 255);
      for (let i = 0; i < data.length; i += 255) { const part = data.slice(i, i + 255); out.push(part.length, ...part); } out.push(0);
    }
    out.push(0x3b); return new Uint8Array(out);
  }
  async function runTest() { await open(); stop(); await load(testGif().buffer, 'turning-head.gif'); }
  $('gfTest').onclick = runTest;
  { const b = document.createElement('button'); b.type = 'button'; b.id = 'dGif'; b.className = 'wide'; b.textContent = 'Test GIF: a turning head'; b.onclick = () => { goBack(); runTest(); }; $('dev').querySelector('.sh-body').prepend(b); }
  window.BabelPaint.gif.testGif = testGif;
  /*@/dev*/
}
