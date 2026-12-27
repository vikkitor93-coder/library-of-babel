// =====================================================================
// The first screen, the part that needs the game (its page: first.js, its look: first.css). Here: the picture of the place where he was, going straight somewhere ("Open with"),
// the start of the library, and "Write anything": the same search as Find, but the same words always lead to the same book.
// =====================================================================
const LOBGAL = [7.4, 0, -Math.PI / 2];   // in the lobby: before the pictures of the gallery
// ---------- where he was, in words and as a picture ----------
const dayLine = t => { const d = Math.floor(t / 1440), y = Math.floor(d / 365); return (y ? 'Year ' + y + ', day ' : 'Day ') + (d % 365 + 1) + ', ' + clockStr(t); };
function lastLine(lobby) { const f = numParts(st.floor); return ((lobby == null ? FP.goal === 'lobby' : lobby) ? 'The lobby' : 'Floor ' + (f.plain ? esc(f.text) : f.sign + f.m.slice(0, 4) + '\u00d710<sup>' + f.e + '</sup>')) + '. ' + dayLine(BabelTime.own()); }
// The picture is taken from one that has just been drawn, about every two minutes if he has moved, and when he leaves for the first screen. It is small, and it stays in this browser (LS 'last')
const SHOT = { next: 0, key: '', busy: false, ms: 0, n: 0, every: 120000, ft: 0, prev: 0, sharp: 0, small: !!LS.get('shotSmall', 0) };
// The picture is wanted about 640 wide. Where the pictures on the screen are smaller, this one is drawn larger, once, and the screen's own size is drawn again right after it.
// Only where pictures come quickly (the estimate stays well under a stop); a device that was slow with it once keeps its own size from then on
function shotSharpen(k) {
  const lob = LOB.on, cur = lob ? LOB.pr : T.pr, pr = Math.min(cur * k * 1.01, Math.max(cur, Math.min(window.devicePixelRatio || 1, 2))), more = (pr / cur) ** 2;
  if (SHOT.small || SAFE.on || !cur || pr < cur * 1.05 || !window.__shotSharp && !(SHOT.ft && SHOT.ft < 25 && SHOT.ft * more < 80)) return null;
  const set = lob ? v => { LOB.sharp = v === cur ? 0 : v; lobSize(); lobDraw(performance.now()); } : v => { LK.holdLight = true; try { T.pr = v; resize(); STILL.dyn = ''; render(); } finally { LK.holdLight = false; } };
  set(pr); SHOT.sharp = pr; return () => set(cur);
}
const shotPlace = () => LOB.on ? 'lobby ' + Math.round(LOB.me.x) + ' ' + Math.round(LOB.me.z) + ' ' + Math.round(LOB.me.yaw * 2) : [st.recipe && JSON.stringify(st.recipe).length < 400 ? JSON.stringify(st.recipe) : '', Math.round(st.x), Math.round(st.z), Math.round(st.yaw * 2)].join(' ');
function shotGrab(now) { // now: written at once, not a moment later (the page is being put away)
  const q = renderer && renderer.domElement; if (!q || q.width < 40 || q.height < 40 || SHOT.busy) return false; const t0 = performance.now(), wide = q.width > q.height, asp = wide ? 1.5 : 1.36, sw0 = Math.min(q.width, q.height * asp), back = sw0 < 640 && !now ? shotSharpen(640 / sw0) : null, sw = Math.min(q.width, q.height * asp), sh = sw / asp, w = Math.min(640, Math.round(sw)), h = Math.round(w / asp), lob = LOB.on, line = lastLine(lob);
  const c = SHOT.c || (SHOT.c = document.createElement('canvas')); c.width = w; c.height = h; try { c.getContext('2d').drawImage(q, (q.width - sw) / 2, (q.height - sh) * (wide ? 0.5 : 0.46), sw, sh, 0, 0, w, h); } catch (e) { if (back) back(); return false; }
  if (back) { back(); if (performance.now() - t0 > 150 && !window.__shotSharp) { SHOT.small = true; LS.set('shotSmall', 1); } }
  SHOT.busy = true; SHOT.key = shotPlace(); const done = () => { SHOT.busy = false; };
  // WebP, or JPEG where the browser cannot write WebP (it hands out a PNG then); under about 60 KB
  if (now) { done(); const pic = placeURL(c, 0.72, 83000); if (pic) { FP.last = { pic, lob, line }; LS.set('last', FP.last); SHOT.n++; } return true; }
  const keep = (type, q) => c.toBlob(b => { if (!b) { done(); return; } if (type === 'image/webp' && b.type !== type) { keep('image/jpeg', q); return; } if (b.size > 61000 && q > 0.45) { keep(type, q - 0.15); return; } const r = new FileReader(); r.onerror = done; r.onload = () => { done(); if (r.result.length > 160000) return; FP.last = { pic: r.result, lob, line }; LS.set('last', FP.last); SHOT.n++; FP.home(); }; r.readAsDataURL(b); }, type, q);
  keep('image/webp', 0.72);
  SHOT.ms = Math.max(SHOT.ms, Math.round((performance.now() - t0) * 10) / 10); return true;
}
function shotTick(now) { // after every picture of the game loop (play.js)
  const gap = now - SHOT.prev; SHOT.prev = now; if (gap > 0 && gap < 250) SHOT.ft = SHOT.ft ? SHOT.ft * 0.95 + gap * 0.05 : gap;   // how quickly pictures come
  if (now < SHOT.next || SHOT.busy) return; if (!SHOT.next) { SHOT.next = now + 12000; return; }
  if (document.hidden || window.__noRender || SPEED.run || sheetOpen() || START.left > 0 || ed.on || !LOB.on && (pl.falling || pl.dead || FF.on || !scene3)) { SHOT.next = now + 1500; return; }
  if (shotPlace() === SHOT.key) { SHOT.next = now + 15000; return; }
  const p = LOB.on ? LOB.me : st, pose = p.x + ' ' + p.z + ' ' + p.yaw + ' ' + p.pitch; if (pose !== SHOT.pose) { SHOT.pose = pose; SHOT.since = now; } if (now - SHOT.since < 700 && now < SHOT.next + 90000) return;   // while he stands still for a moment, so that nobody sees the picture being taken
  if (!LK.stats || LK.stats.kind !== 'full' && LK.stats.kind !== 'keep') { if (LOB.on) LOB.bust++; else STILL.dyn = ''; if (LK.stats && LK.stats.kind === 'skip') return; }   // nothing new was drawn: once more next time
  shotGrab(); SHOT.next = now + SHOT.every;
}
function placeShot(away) { // he leaves for the first screen, or (away) puts the page away: the view as it is now
  if (SPEED.run || SPEED.keep) { if (away) placeNone(); return; }      // the speed test stands somewhere else
  if (FP.on || document.hidden && !away || window.__noRender || SAFE.on && !scene3 || pl.falling && !LOB.on) { if (away && !FP.on) placeNone(); return; }
  try { if (LOB.on) { LOB.bust++; lobDraw(performance.now()); } else { if (!scene3 || !START.been || START.hold3D) return; STILL.dyn = ''; LK.holdLight = true; try { render(); } finally { LK.holdLight = false; } } shotGrab(away); placeTake(); } catch (e) { safeLog('the picture of the last place: ' + e.message); }
}
// The same view once more, the whole of it, for the next opening (first.js, placeUp): there the living view comes up through it. So only a view that he will find again: standing on the floor, not
// zoomed in, nothing half done. Falling, on a bench or a table in the lobby, or in the editor there is none, and an older one goes, because he is no longer there.
// An open book: the place behind it. The book itself opens again as soon as the game is here, over the picture, before the library is built
const placeURL = (c, q, max) => { for (; q > 0.3; q -= 0.15) { let u = c.toDataURL('image/webp', q); if (!u.startsWith('data:image/webp')) u = c.toDataURL('image/jpeg', q); if (u.length <= max) return u; } return null; };
const placeNone = () => { if (LS.get('lastFull', null)) LS.set('lastFull', null); };
function placeTake() {
  const lob = LOB.on, at = lob ? lobHere() : [st.x, st.z, st.yaw, st.pitch, st.y].map(v => +v.toFixed(3)), t0 = performance.now();
  if (!at || ed.on || Math.abs(LENS.k - 1) > 0.01 || !lob && (pl.falling || pl.dead || FF.on || st.fly || !START.done) || renderer.getContext().isContextLost()) { placeNone(); return; }
  const q = renderer.domElement, k = Math.min(1, 1000 / Math.max(q.width, q.height)), c = SHOT.f || (SHOT.f = document.createElement('canvas')); c.width = Math.round(q.width * k); c.height = Math.round(q.height * k); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(q, 0, 0, c.width, c.height);
  const pic = placeURL(c, 0.64, 190000); LS.set('lastFull', pic ? { pic, w: innerWidth, h: innerHeight, lob, at, key: lob ? '' : FP.placeKey(st.recipe), day: Math.round((lob ? LD.day : LK.day) * 100) / 100, world: lob && BabelTime.mode === 'world' && BabelTime.real } : null); SHOT.full = Math.round(performance.now() - t0);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) placeShot(true); });
// ---------- going in somewhere else than where he was ----------
function libraryStart() { // the first book of floor 0; where he was stays one tap away
  if (FP.used && !FP.direct) { prevPlace = { floor: st.floor, seg: st.seg, recipe: st.recipe, pose: { x: st.x, y: st.y, z: st.z, yaw: st.yaw, pitch: st.pitch } }; $('bReturn').classList.remove('hidden'); }
  FP.pend = null; closeAll(); teleport(BM.S(0), BM.S(0), 0, { b: { k: 'o' }, df: 0, ds: 0 }, null); Object.assign(st, { x: 9, z: -16.9, yaw: -Math.PI / 2 - 0.3, pitch: 0.08 }); updateHud(true); saveSoon();
}
// "Open with" the library, the lobby or the last place: straight there. Whatever cannot be shown leads to the first screen
function directGo(saved) {
  const c = FP.direct; START.been = !!saved && saved.been !== false; FP.used = START.been;
  if ((c === 'lobby' || c === 'last' && saved && saved.lob) && !window.__noLobby) { lobGo(c === 'last' ? lobSavedSpot(saved) : undefined); return; } if (c === 'library') libraryStart(); worldGo();
}
FP.leave = () => { START.want = false; startWay(null); frontShow(); };   // the button "First screen" during that start
if (FP.on && FP.wish === 'found') (async () => { for (let i = 0; i < 24 && FP.on && FP.view === 'home'; i++) { if (window.BabelFound && BabelFound.entries().length) { if (!sheetOpen()) BabelFound.list(); return; } await new Promise(r => setTimeout(r, 250)); } })();
for (const t of [1500, 4000, 9000]) setTimeout(() => { if (FP.on && FP.view === 'home') FP.home(); }, t);   // what visitors sent in comes over the network, a little later
$('bMenu').addEventListener('click', () => FP.withDraw()); FP.withDraw();
if ($('ownReal')) { $('fpReal').classList.remove('hidden'); $('fpReal').onclick = () => $('ownReal').click(); }   // the search for real books, where the game has it (in "Add a book" as well)

// ---------- "Write anything" ----------
// Where the words stand hangs on the words alone: their page, line and column, and all the letters around them. So whoever writes them finds the same book
const WORDS = { n: 0, at: null };
function wordsPlace(str) { const seed = strSeed(str), r = BM.mulberry(seed), lines = Math.ceil(str.length / BM.COLS), page = Math.floor(r() * BM.PAGES), line = 3 + Math.floor(r() * Math.max(1, BM.LINES - 6 - lines)), col = str.length < BM.COLS ? Math.floor(r() * (BM.COLS - str.length + 1)) : 0; return { seed, page, line, col, start: page * BM.PAGE + line * BM.COLS + col }; }
const wordsTop = '<div class="top"><button type="button" data-w="home"><svg class="i"><use href="#i-back"/></svg>First screen</button></div>';
async function frontWords(text) {
  const n = ++WORDS.n, box = $('fw'); if (FP.view !== 'words') FP.page('words'); box.innerHTML = wordsTop + '<p class="busy" role="status">Looking for it\u2026</p>';
  const str = BM.cleanText(String(text || '')).text.replace(/\s+/g, ' ').trim().slice(0, 2000); if (!str) { box.innerHTML = wordsTop + '<p class="busy" role="status">Write a few letters first.</p>'; return; }
  const p = wordsPlace(str); let r; try { await workerUp; r = await call('find', { text: str, start: p.start, mode: 'unbroken', surround: 'random', seed: p.seed }); } catch (e) { if (n === WORDS.n) box.innerHTML = wordsTop + '<p class="busy" role="status">It could not be found: ' + esc(e.message) + '</p>'; return; }
  if (n !== WORDS.n) return; const v = r.vols[0], c = Object.assign({}, v.coords, { floor: BM.sNorm(v.coords.floor), seg: BM.sNorm(v.coords.seg), r: { b: { k: 'f', t: str, st: p.start, md: 'unbroken', fl: 'random', sd: p.seed, v: 0 }, df: 0, ds: 0 } });
  WORDS.at = { str, p, c, content: r.content, why: v.why, runs: v.runs }; addRecent(str, { mode: 'auto', surround: 'random', page: p.page, line: p.line, col: p.col }); wordsDraw(true);
}
function wordsDraw(first) {
  const w = WORDS.at, box = $('fw'); if (!w) return; const num = s => { const q = numParts(s); return q.plain ? esc(q.text) : q.sign + q.m.slice(0, 4) + '\u2009\u00d7\u200910<sup>' + q.e + '</sup>'; }, row = (a, b) => `<dt>${a}</dt><dd>${b}</dd>`;
  if (first) box.innerHTML = wordsTop + `<h1 class="sr">Here are your words</h1><div class="fleaf" aria-label="Page ${w.p.page + 1} of the book"><p></p></div><dl>${row('Floor', num(w.c.floor))}${row('Segment', num(w.c.seg))}${row('Shelf', w.c.shelf + 1 + ', in the ' + sideName(w.c.side).toLowerCase())}${row('Book', BM.fmtInt(w.c.vol + 1))}${row('Page', w.p.page + 1 + ', line ' + (w.p.line + 1))}</dl><div class="go"><button type="button" class="walk" data-w="walk">Walk to it</button><button type="button" class="rd" data-w="read">Read</button><button type="button" class="wk2" data-w="again">Write again</button></div><button type="button" class="ln" data-w="more">More ways to search</button>`;
  // as many letters of each line as fit, with the words in view
  const leaf = box.querySelector('.fleaf p'); if (!leaf) return; leaf.style.fontSize = ''; const len = Math.min(w.str.length, BM.COLS), room = (leaf.clientWidth || 340) * 2, fs = Math.max(11.5, Math.min(parseFloat(getComputedStyle(leaf).fontSize), room / (len + 1))), wide = Math.max(20, Math.min(BM.COLS, Math.floor(room / fs)));   // a letter is half as wide as high; a line a little too long gets smaller letters
  leaf.style.fontSize = fs.toFixed(2) + 'px'; const c0 = w.str.length > wide ? Math.min(w.p.col, BM.COLS - wide) : Math.max(0, Math.min(BM.COLS - wide, w.p.col - Math.floor((wide - len) / 2)));
  const more = Math.ceil((w.p.col + w.str.length) / BM.COLS), from = w.p.line - 3, to = Math.min(BM.LINES, w.p.line + Math.min(more, 4) + 3), a = w.p.start, z = a + w.str.length; let h = '';
  for (let l = from; l < to; l++) { const s0 = w.p.page * BM.PAGE + l * BM.COLS + c0, t = BM.textOf(w.content, s0, s0 + wide), x = Math.max(0, Math.min(wide, a - s0)), y = Math.max(0, Math.min(wide, z - s0)), far = Math.max(w.p.line - l, l - w.p.line - more + 1, 0); h += `<span style="opacity:${(1 - 0.17 * far).toFixed(2)}">${esc(t.slice(0, x))}${y > x ? '<mark>' + esc(t.slice(x, y)) + '</mark>' + esc(t.slice(y)) : esc(t.slice(x))}</span>`; }
  leaf.innerHTML = h;
}
$('fw').addEventListener('click', e => {
  const b = e.target.closest('[data-w]'), w = WORDS.at; if (!b) return; const k = b.dataset.w; if (k === 'home') { WORDS.n++; FP.goHome(); } else if (k === 'again') { $('fhText').value = w.str; FP.goHome(); setTimeout(() => $('fhText').select(), 60); }
  else if (k === 'walk') standBefore(w.c, 'Your book'); else if (k === 'read') openBookAt(w.c, { content: w.content, why: w.why, runs: w.runs, page: w.p.page, passage: w.str, recipe: w.c.r, start: true });
  else if (k === 'more') { $('fClearFile').click(); if ($('fTabAny')) $('fTabAny').click();   // not the tab of the real books, if that was up last
    $('fText').value = w.str; openSheet('finder'); }
});
window.addEventListener('resize', () => { if (FP.on && FP.view === 'words') wordsDraw(false); });
/*@dev*/
// dev: the states of the first screen, one after the other, without having to play for them
const firstDev = {
  first() { closeAll(); START.been = false; frontShow(); FP.goal = 'library'; FP.isBack = false; FP.setIn('Walk in', ''); FP.home(); },
  back() { closeAll(); frontShow(); START.been = true; FP.isBack = true; if (!FP.last) FP.last = { pic: '', lob: false, line: lastLine(false) }; FP.setIn('Go on where you were', lastLine()); FP.home(); },
  slow() { closeAll(); frontShow(); FP.ready = false; FP.msg = 'Opening the library\u2026'; $('loading').classList.remove('still'); FP.home(); FP.say(FP.msg); setTimeout(() => { FP.ready = true; $('loading').classList.add('still'); frontGoal(FP.goal === 'lobby'); const w = FP.wait; FP.wait = null; if (FP.wantIn) { FP.wantIn = false; frontIn(); } else if (w) frontAct(w[0], w[1]); }, 7000); },
  open() { const v = $('dFirstWith').value; FP.openWith(v); FP.withDraw(); saveNow(); location.reload(); },
  shot() { SHOT.next = 1; SHOT.key = ''; closeAll(); toast('A picture of this place is taken as soon as something is drawn.'); },
  place() { // the picture of now laid over the living view for four seconds: does it lie exactly over it?
    closeAll(); placeShot(true); const l = $('loading'); l.classList.remove('gone', 'hidden', 'front', 'still'); if (!FP.placeUp(LOB.on, snapshotState())) { l.classList.add('hidden', 'gone'); toast('No picture here: falling, zoomed in, on a table, or not in the library.'); return; } setTimeout(() => { l.classList.add('hidden'); setTimeout(() => l.classList.add('gone'), 900); }, 4000); },
  reset() { for (const k of ['open', 'last', 'lastFull']) try { localStorage.removeItem(BabelKeys.ls(k)); } catch (e) { } FP.last = null; FP.withDraw(); if (FP.on) FP.home(); toast('"Open with" and the picture of the last place are cleared.'); }
};
document.querySelectorAll('[data-first]').forEach(b => { b.onclick = () => firstDev[b.dataset.first](); });
window.BabelFirst = { SHOT, WORDS, shotGrab, shotPlace, shotTick, placeShot, frontWords, wordsPlace, directGo, libraryStart, lastLine, dev: firstDev };
/*@/dev*/
