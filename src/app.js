/* Library of Babel: the page. Sections: util, state, worker, 3D, input, loop, HUD, shelf, reader, finder, map, menu, dev, boot. */
(function () {
'use strict';
const VERSION = '1.0.0', RELEASE = '38';   // RELEASE: the number of the public page, for the menu and the speed test. It goes up with every release
const $ = id => document.getElementById(id);
const BUILD = window.BABEL_BUILD || { kind: 'app' };   // which page this is: 'app', 'site' or 'dev' (build.py)
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = {
  get(k, d) { try { const v = localStorage.getItem(BabelKeys.ls(k)); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { if (BabelKeys.frozen) return true; try { localStorage.setItem(BabelKeys.ls(k), JSON.stringify(v)); return true; } catch (e) { return false; } }
};

// ---------- errors: shown on screen and kept ----------
const errLog = LS.get('err', []);
function logError(msg) {
  const e = { t: new Date().toISOString(), msg: String(msg).slice(0, 800), v: VERSION };
  errLog.push(e); while (errLog.length > 50) errLog.shift(); LS.set('err', errLog);
  $('errText').textContent = e.msg; $('errbar').classList.remove('hidden');
  recEvent('error', e.msg);
}
window.addEventListener('error', ev => logError((ev.message || 'Error') + (ev.filename ? ' @' + ev.filename.split('/').pop() + ':' + ev.lineno : '')));
window.addEventListener('unhandledrejection', ev => logError('Promise: ' + (ev.reason && ev.reason.message || ev.reason)));
$('errClose').onclick = () => $('errbar').classList.add('hidden');

let toastT = 0;
function toast(msg, ms, hint) { const t = $('toast'); t.textContent = msg; t.style.opacity = 1; document.body.classList.add('said'); document.body.classList.toggle('hinting', !!hint); clearTimeout(toastT); if (window.notesLay) window.notesLay(); toastT = setTimeout(() => { t.style.opacity = 0; document.body.classList.remove('said'); }, ms || 2200); }   // while falling a message takes the readout's line (class said); a hint (how to walk) is not shown over an open sheet
async function copyText(s, what, blocked) {
  let ok = false; try { await navigator.clipboard.writeText(s); ok = true; } catch (e) { ok = copyOld(s); }
  if (ok) { toast((what || 'Text') + ' copied'); return true; } if (blocked) blocked(); else showCopy(s); return false;
}
function showCopy(s) { openSheet('copySheet'); $('copyText').value = s; toast('Copy was blocked. Hold a finger on the text, choose all and copy.', 3500); }
function copyOld(s) { // where the page may not use the clipboard directly (inside an app's frame) the old way often still works
  const t = document.createElement('textarea'), had = document.activeElement; t.value = s; t.readOnly = true; t.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;padding:0;border:0;min-height:0'; document.body.appendChild(t); let ok = false;
  try { t.select(); t.setSelectionRange(0, s.length); ok = document.execCommand('copy'); } catch (e) { } t.remove(); if (had && had.focus) try { had.focus({ preventScroll: true }); } catch (e) { } return ok;
}

// ---------- dev gate, seed, settings ----------
const params = new URLSearchParams(location.search);
let devOn = false;
/*@dev*/ devOn = BUILD.kind === 'dev' || params.get('dev') === '1' || LS.get('dev', false); /*@/dev*/
let seed = Number(params.get('seed')) || LS.get('seed', 0) || ((Math.random() * 2 ** 31) >>> 0) || 1;
LS.set('seed', seed);
let uiRand = BM.mulberry(seed ^ 0x5eed);
const nextSeed = () => (uiRand() * 2 ** 32) >>> 0;
const T = Object.assign({ speed: 1.5, fov: 72, pr: 1.25, segR: 3, floorR: 4, timeScale: 60, segRAuto: true, glowOn: true, glowColor: '#6fd3ff', sound: true, speedLines: true, people: true, sens: 1, gyro: false, maxBooks: 8, bookKg: 2 }, LS.get('tweaks', {}));
if (T.segR > 16) T.segR = 4; if (T.floorR > 16) T.floorR = 6;

// ---------- state ----------
// the segment template in use (applied); G = its global settings. Sizes: see segment.js
let TPL = (() => { if (BUILD.kind !== 'app') return SEGT.clone(SEGT.DEFAULT);   // the hosted pages get their layout from the site (boot)
  try { const t = LS.get('tpl', null); if (t && !(t.v >= 3)) { const P = LS.get('presets', {}); P['My layout (before the bedroom update)'] = t; LS.set('presets', P); LS.set('tpl', null); setTimeout(() => toast('The segment layout was updated (new bedroom). Your old layout is saved as a preset.', 5000), 2500); return SEGT.clone(SEGT.DEFAULT); } return t ? SEGT.clean(t) : SEGT.clone(SEGT.DEFAULT); } catch (e) { return SEGT.clone(SEGT.DEFAULT); } })();
let G = TPL.g;
const layoutSig = () => G.layout.shelves + 'x' + G.layout.perShelf;
const st = {
  floor: BM.S(0), seg: BM.S(0), segMod: 0,
  x: 9, y: 0.03, z: -16.8, yaw: 0, pitch: 0,
  recipe: { b: { k: 'o' }, df: 0, ds: 0 },
  time: 360, paused: false, fly: false,
  book: null, lastWhy: null, lastMs: 0
};
const sideOf = z => (z < 0 ? 0 : 1);
function clockStr(t) { const m = Math.floor(t) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
function dayStr(t) { const d = Math.floor(t / 1440); const y = Math.floor(d / 365); return 'YEAR ' + String(y).padStart(6, '0') + ', DAY ' + (d % 365 + 1); }
const sideName = s => (s ? 'Right gallery' : 'Left gallery');

// ---------- worker ----------
let worker = null, wid = 0; const pending = new Map();
function startWorker() {
  const src = $('mathsrc').textContent + '\n' + $('wsrc').textContent;
  worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  worker.onmessage = e => { const m = e.data, p = pending.get(m.id); if (!p) return; if (m.partial) { p.part && p.part(m); return; } pending.delete(m.id); if (m.ok) p.res(m); else p.rej(Object.assign(new Error(m.error || 'Worker error'), { beyond: m.beyond })); };
  worker.onerror = e => logError('Worker: ' + (e.message || 'error'));
}
// restart the worker (Cancel): every waiting job is rejected
function restartWorker() { try { worker.terminate(); } catch (e) { } const p = [...pending.values()]; pending.clear(); p.forEach(x => x.rej(Object.assign(new Error('Cancelled'), { cancelled: true }))); startWorker(); }
// long jobs: progress bar after 0.25 s, Cancel button, and a 10 s watchdog that gives up and reports
let workSeq = 0;
function withWork(msg, fn, limitMs) {
  const id = ++workSeq, box = $('work'); let done = false, timer = 0, dog = 0;
  $('workMsg').textContent = msg; const bar = $('workProg'); bar.removeAttribute('value');
  timer = setTimeout(() => { if (!done) box.classList.remove('hidden'); }, 250);
  const finish = () => { done = true; clearTimeout(timer); clearTimeout(dog); if (workSeq === id) box.classList.add('hidden'); };
  return new Promise((res, rej) => {
    $('workCancel').onclick = () => { if (done) return; finish(); restartWorker(); rej(Object.assign(new Error('Cancelled'), { cancelled: true })); toast('Cancelled. You stayed where you were.'); };
    dog = setTimeout(() => { if (done) return; finish(); restartWorker(); const e = new Error(msg + ' took more than ' + Math.round((limitMs || 10000) / 1000) + ' s and was stopped'); logError(e.message + ' (you stayed where you were)'); rej(Object.assign(e, { timeout: true })); }, limitMs || 10000);
    Promise.resolve().then(() => fn(f => { if (f != null) bar.value = f; })).then(v => { if (done) return; finish(); res(v); }, e => { if (done) return; finish(); rej(e); });
  });
}
// huge places (picked on the map or typed) are saved on this device in IndexedDB, not in the small local storage
const MEMP = new Map();
const IDB = { db: null,
  open() { if (this.db) return Promise.resolve(this.db); return new Promise((res, rej) => { try { const r = indexedDB.open(BabelKeys.db, 1); r.onupgradeneeded = () => r.result.createObjectStore('places'); r.onsuccess = () => res(this.db = r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } }); },
  async put(k, v) { if (BabelKeys.frozen) return true; try { const db = await this.open(); await new Promise((res, rej) => { const t = db.transaction('places', 'readwrite'); t.objectStore('places').put(v, k); t.oncomplete = res; t.onerror = t.onabort = () => rej(t.error); }); return true; } catch (e) { return false; } },
  async del(k) { if (BabelKeys.frozen) return; try { const db = await this.open(); db.transaction('places', 'readwrite').objectStore('places').delete(k); } catch (e) { } },
  async get(k) { try { const db = await this.open(); return await new Promise((res, rej) => { const q = db.transaction('places').objectStore('places').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); } catch (e) { return null; } } };
function placeRecipe(f, s) {
  if (BM.isSmall(f) && BM.isSmall(s)) return { b: { k: 'n', f: String(BM.sNum(f)), s: String(BM.sNum(s)) }, df: 0, ds: 0 };
  const id = 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
  MEMP.set(id, { f, s }); IDB.put(id, { v: 2, f: plain(f), s: plain(s) });   // v 2: the arrangement of the library these numbers belong to
  return { b: { k: 'h', id }, df: 0, ds: 0 };
}
function call(op, data, part, transfer) {
  const id = ++wid; data = Object.assign({ L: G.layout }, data);
  return new Promise((res, rej) => { pending.set(id, { res, rej, part }); worker.postMessage(Object.assign({ id, op }, data), transfer || []); });
}
const plain = s => ({ neg: s.neg, d: s.d });

// ---------- places: recipes that rebuild a place (huge numbers are not stored) ----------
async function resolveBase(b) {
  if (b.k === 'o') return { floor: BM.S(0), seg: BM.S(0) };
  if (b.k === 'h') { let v = MEMP.get(b.id); if (!v) { const d = await IDB.get(b.id); if (d && d.v !== 2) { const [q] = await recipesMoved(b, [[0, 0]]); v = MEMP.get(q.b.id); } else if (d) v = { f: BM.sNorm({ neg: d.f.neg, d: new Uint8Array(d.f.d) }), s: BM.sNorm({ neg: d.s.neg, d: new Uint8Array(d.s.d) }) }; } if (!v) throw new Error('this place was not saved on this device'); MEMP.set(b.id, v); return { floor: v.f, seg: v.s }; }
  if (b.k === 'n') {
    const f = await parseNum(b.f), s = await parseNum(b.s); return { floor: f, seg: s };
  }
  if (b.k === 'f') { if (b.big || !b.t) throw new Error('the passage was too long to keep; find it again'); const r = await call('find', { text: b.t, start: b.st, mode: b.md, surround: b.fl, seed: b.sd }); const v = r.vols[b.v || 0] || r.vols[0]; return Object.assign(v.coords, { found: r }); }
  if (b.k === 'r' || b.k === 'e' || b.k === 'm') { const r = await call('addr', { kind: b.k === 'e' ? 'end' : b.k === 'm' ? 'mid' : 'rand', seed: b.sd }); return { floor: BM.sNorm(r.coords.floor), seg: BM.sNorm(r.coords.seg) }; }
  if (b.k === 'w' || b.k === 'c') { const c = await frontCoords(b.id, b.lang); return { floor: c.floor, seg: c.seg }; }   // a book of the front page (front.js)
  if (b.k === 'd') return fallPlace(b);   // where a fast fall was stopped (fall-fast.js)
  if (b.k === 'g') { const r = await call('edgePlace', { row: b.row, col: b.col }); return { floor: BM.sNorm(r.f), seg: BM.sNorm(r.s) }; }
  throw new Error('Unknown place');
}
async function resolveRecipe(r) { const base = await resolveBase(r.b); return Object.assign({}, base, { floor: BM.sAdd(base.floor, r.df || 0), seg: BM.sAdd(base.seg, r.ds || 0) }); }
function numStr(s) { return BM.isSmall(s) ? String(BM.sNum(s)) : null; }
async function parseNum(str) {
  str = String(str).trim().replace(/[\s,_]/g, '').replace('\u2212', '-');
  if (/^[-+]?\d{1,15}$/.test(str)) return BM.S(Number(str));
  const r = await call('parse', { str }); return BM.sNorm(r.s);
}
// keep the recipe compact: small numbers are stored as plain numbers
function setPlace(floor, seg, recipe, step) {
  if (st.floor !== floor && st.floor._nr) st.floor._nr.clear(); if (st.seg !== seg && st.seg._nr) st.seg._nr.clear();   // the neighbours of the old place (carry.js)
  if (!step) lensTo(1, true);   // another place: back to the plain view
  st.floor = floor; st.seg = seg; st.segMod = 1; edgeMoved(step);
  if (BM.isSmall(floor) && BM.isSmall(seg)) st.recipe = { b: { k: 'n', f: numStr(floor), s: numStr(seg) }, df: 0, ds: 0 };
  else st.recipe = recipe || st.recipe;
  if (scene3) { refreshGlows(); cellsMoved(step); stateVer++; COL.key = ''; refreshOverlays(); NPC.dirty = true; gapsBuild(); }
  updateHud(true); saveSoon();
}
function stepPlace(df, ds) {
  const f = BM.sAdd(st.floor, df), s = BM.sAdd(st.seg, ds);
  const r = { b: st.recipe.b, df: (st.recipe.df || 0) + df, ds: (st.recipe.ds || 0) + ds };
  setPlace(f, s, r, [df, ds]);
}

// ---------- persistence ----------
let saveT = 0;
function saveSoon() { clearTimeout(saveT); saveT = setTimeout(saveNow, 600); }
function snapshotState(own) { const P = SPEED.keep ? SPEED.keep.st : st; /* the speed test stands elsewhere, at another hour */ return { ...(own ? {} : { books: booksState() }), v: VERSION, mv: 2, seed, recipe: FF.on && !FF.anchored ? ffPlaceNow().rec : st.recipe, pose: { x: +P.x.toFixed(3), y: +P.y.toFixed(3), z: +P.z.toFixed(3), yaw: +P.yaw.toFixed(4), pitch: +P.pitch.toFixed(4) }, time: Math.floor((SPEED.keep ? P.time : BabelTime.own()) * 100) / 100, fly: st.fly, been: !!START.been, lob: LOB.on || FP.on && FP.goal === 'lobby', lobAt: lobHere(), ls: layoutSig(), book: st.book && st.book.c && !FP.on ? { c: bookRef(st.book.c), page: readerPage(st.book), r: elsewhere(st.book.c) } : FP.pend || null, front: { up: FP.on, read: FP.on && st.book && st.book.fb ? [st.book.fb.id, st.book.fb.lang] : null } }; }
function elsewhere(c) { if (c.floor === st.floor && c.seg === st.seg) return undefined; const [df, ds] = offsetOf(c); return !df && !ds ? undefined : c.r || (isFinite(df) && isFinite(ds) ? recipeAt(df, ds) : undefined); }   // the place of a book that does not belong here
function saveNow() { LS.set('state', snapshotState(true)); }   // the books you carry have their own entry (carry.js)
window.addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
function bookRef(c) { return { side: c.side, shelf: c.shelf, vol: c.vol }; }
async function applyState(s, openBook) {
  if (!s || !s.recipe) return;
  if (s.ls && s.ls !== layoutSig()) toast('Saved with another library layout. The books here are different now.', 4000);
  s = await stateMoved(s); const r = await resolveRecipe(s.recipe);
  setPlace(r.floor, r.seg, s.recipe);
  if (s.pose) Object.assign(st, s.pose);
  if (typeof ensureSafe === 'function') ensureSafe();
  if (typeof s.time === 'number') BabelTime.restore(s.time);
  st.fly = !!s.fly && devOn;
  if (s.books) { clearBooks(); restoreBooks(s.books); }
  if (openBook && s.book && s.book.c) await bookBack(s.book);
}
async function bookBack(k) { try { const q = k.r ? await resolveRecipe(k.r) : { floor: st.floor, seg: st.seg }; openBookAt(Object.assign({}, k.c, { floor: q.floor, seg: q.seg }, k.r ? { r: k.r } : {}), { page: k.page || 0 }); } catch (e) { logError('Could not open your book again: ' + e.message); } }   // the book that was open

// ---------- recorder ----------
/*@dev*/ const rec = { on: false, t0: 0, frames: [], events: [] }; /*@/dev*/
function recEvent(type, data) { if (window.BabelVisits) window.BabelVisits.ev(type, data); /*@dev*/ if (rec.on) rec.events.push({ t: Math.round(performance.now() - rec.t0), type, data }); /*@/dev*/ }

/*@WORLD*/

/*@PHYSICS*/
/*@INTERACT*/
/*@NPC*/
/*@PLAY*/
/*@BOOKS*/
/*@MAP*/

// =====================================================================
// menu, bookmarks (single books or sets of volumes; bookmarked books glow)
// =====================================================================
let bookmarks = LS.get('bm', []);
function saveBookmarks() { if (!LS.set('bm', bookmarks)) toast('Could not save (storage is off).'); renderBookmarks(); loadGlowList(); }
function addBookmark(name, extra, c, recipe) {
  const base = recipe || (c && c.r) || st.recipe;
  const b = Object.assign({ name, mv: 2, r: base, side: c ? c.side : sideOf(st.z), at: new Date().toISOString(), where: fmtPlace(st.floor, st.seg) }, extra || {});
  if (!recipe && c && !c.r && (!BM.sEq(c.floor, st.floor) || !BM.sEq(c.seg, st.seg))) { const df = BM.sDiff(c.floor, st.floor), ds = BM.sDiff(c.seg, st.seg); if (isFinite(df) && isFinite(ds)) b.r = { b: st.recipe.b, df: (st.recipe.df || 0) + df, ds: (st.recipe.ds || 0) + ds }; }
  if (c) { b.where = fmtPlace(c.floor, c.seg); Object.defineProperty(b, '_c', { value: { floor: c.floor, seg: c.seg }, enumerable: false, writable: true }); }
  bookmarks.push(b); saveBookmarks(); toast('Bookmarked. The book glows on its shelf.');
  return b;
}
function bookmarkSet(name) {
  const f = lastFind; if (!f) return; const id = 's' + Date.now(), n = f.vols.length;
  f.vols.forEach((v, k) => { const c = v.coords, b = Object.assign({ mv: 2, name: n > 1 ? name + ' (vol ' + (k + 1) + ' of ' + n + ')' : name, r: f.recipeFor(k), side: c.side, shelf: c.shelf, vol: c.vol, page: Math.floor(v.runs[0][0] / BM.PAGE), at: new Date().toISOString(), where: fmtPlace(c.floor, c.seg) }, n > 1 ? { set: id, setName: name, k, of: n } : {}); Object.defineProperty(b, '_c', { value: { floor: c.floor, seg: c.seg }, enumerable: false, writable: true }); bookmarks.push(b); });
  saveBookmarks(); toast(n > 1 ? 'Bookmarked as a set: ' + name + ', ' + n + ' volumes.' : 'Bookmarked.');
}
function renderBookmarks() {
  const el = $('bmList'); if (!el) return;
  const rows = []; const seen = new Set();
  bookmarks.forEach((b, i) => {
    if (b.set) { if (seen.has(b.set)) return; seen.add(b.set); const all = bookmarks.map((x, j) => [x, j]).filter(([x]) => x.set === b.set);
      rows.push(`<div class="bm-row"><div><b>${esc(b.setName)}</b><br>A set of ${all.length} volumes</div><button type="button" class="ib" data-delset="${esc(b.set)}" aria-label="Delete set"><svg class="i"><use href="#i-close"/></svg></button></div>${all.map(([x, j]) => `<div class="bm-row sub"><div>Volume ${x.k + 1}: ${esc(x.where || '')}</div><button type="button" data-go="${j}">Go</button></div>`).join('')}`); return; }
    rows.push(`<div class="bm-row"><div><b>${esc(b.name)}</b><br>${esc(b.where || '')} · ${esc(b.vol != null ? bookPos(b) : sideName(b.side))}${b.vol != null && b._c ? '<br>Book number ' + bookNumHTML(Object.assign({ side: b.side, shelf: b.shelf, vol: b.vol }, b._c)) : ''}${b.r && b.r.b && b.r.b.big ? ' · needs the text again after reload' : ''}</div><button type="button" data-go="${i}">Go</button><button type="button" class="ib" data-del="${i}" aria-label="Delete bookmark"><svg class="i"><use href="#i-close"/></svg></button></div>`);
  });
  el.innerHTML = rows.length ? rows.join('') : '<p class="small">None yet. Use Bookmark in a book or below.</p>';
  el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => goBookmark(bookmarks[+b.dataset.go]));
  el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { bookmarks.splice(+b.dataset.del, 1); saveBookmarks(); });
  el.querySelectorAll('[data-delset]').forEach(b => b.onclick = () => { bookmarks = bookmarks.filter(x => x.set !== b.dataset.delset); saveBookmarks(); });
}
async function bmPlace(b) {
  if (b._c) return b._c; const old = b.mv !== 2, now = old ? await recipeMoved(b.r) : b.r, r = await resolveRecipe(now);
  if (old) { b.r = now; b.mv = 2; b.where = fmtPlace(r.floor, r.seg); LS.set('bm', bookmarks); }   // the same book, at its place in the square library
  Object.defineProperty(b, '_c', { value: { floor: r.floor, seg: r.seg }, enumerable: false, writable: true }); return b._c; }
async function goBookmark(b) {
  let r; try { r = await withWork('Finding the bookmark…', () => bmPlace(b), 20000); } catch (e) { if (!e.cancelled) toast('Could not find this bookmark again: ' + e.message, 4000); return; }
  closeAll(); teleport(r.floor, r.seg, b.side, b.r, b.vol);
  if (b.vol != null) lookAtBook(b); if (b.vol != null) openBookAt({ side: b.side, shelf: b.shelf, vol: b.vol, floor: r.floor, seg: r.seg }, { page: b.page || 0 });
}
// where the library ends, in words, worked out for the layout in use
function edgeFacts() {
  const b = edgeLastBook();
  return 'The library ends, because A cannot have more than 1,312,000 digits. It is as tall as it is wide: all its floors on top of each other are as high as one corridor is long. Every corridor has the same number of segments; only the very last floor stops earlier, where the books run out.'
    + ' The very last book is book ' + BM.fmtInt(b.vol + 1) + ' on shelf ' + (b.shelf + 1) + ' of the ' + sideName(b.side).toLowerCase() + ' there. After it the last floor goes on, but its shelves are empty: the books ran out before the shelves did.';
}
$('bMenu').onclick = () => {
  $('hereFull').innerHTML = 'Floor ' + numLink(st.floor, 'Floor') + '<br>Segment ' + numLink(st.seg, 'Segment') + '<br>' + esc(sideName(sideOf(st.z))) + '. Tap a number to see every digit.';
  $('seedLine').textContent = 'Seed ' + seed + ' · version ' + VERSION;
  $('totExp').textContent = BM.fmtInt(Math.floor(BM.N * BM.LOG10_95));
  const L = G.layout; document.querySelectorAll('.lPer').forEach(e => e.textContent = BM.fmtInt(2 * L.shelves * L.perShelf)); document.querySelectorAll('.lBooks').forEach(e => e.textContent = BM.fmtInt(L.perShelf)); document.querySelectorAll('.lShelves').forEach(e => e.textContent = L.shelves); document.querySelectorAll('.lSide').forEach(e => e.textContent = BM.fmtInt(L.shelves * L.perShelf)); $('edgeFacts').textContent = edgeFacts();
  $('sGlow').checked = !!T.glowOn; $('sGlowC').value = T.glowColor; $('sSound').checked = !!T.sound; $('sLines').checked = !!T.speedLines; $('sPeople').checked = T.people !== false; $('sGyro').checked = !!T.gyro; $('sSens').value = T.sens || 1;
  renderBookmarks(); openSheet('menu');
};
async function copyBig(s, what) {
  if (BM.isSmall(s)) return copyText(String(BM.sNum(s)), what);
  toast('Writing out ' + BM.fmtInt(BM.sDigits(s)) + ' digits…', 4000);
  const r = await mapCall('decimal', { s: plain(s) }); copyText(r.str, what + ' (' + BM.fmtInt(r.str.replace('-', '').length) + ' digits)');
}
$('cpFloor').onclick = () => copyBig(st.floor, 'Floor');
$('cpSeg').onclick = () => copyBig(st.seg, 'Segment');
$('bmHere').onclick = () => addBookmark('Floor ' + numShort(st.floor) + ', seg ' + numShort(st.seg));
$('bReset').onclick = () => { closeAll(); teleport(BM.S(0), BM.S(0), 0, { b: { k: 'o' }, df: 0, ds: 0 }, null); };
$('bFind').onclick = () => { openSheet('finder'); };
$('copySheet').querySelector('[data-close]').onclick = () => goBack();
// settings
function setGlow(on, colr) { if (on != null) T.glowOn = on; if (colr) T.glowColor = colr; LS.set('tweaks', T); refreshGlows(); }
$('sGlow').onchange = () => setGlow($('sGlow').checked); $('sGlowC').onchange = () => setGlow(null, $('sGlowC').value);
$('sLines').onchange = () => { T.speedLines = $('sLines').checked; LS.set('tweaks', T); };
$('sPeople').onchange = () => setPeople($('sPeople').checked);
$('sSound').onchange = () => { T.sound = $('sSound').checked; LS.set('tweaks', T); if (T.sound) audioWake(); soundApply(); };
$('sGyro').onchange = () => setGyro($('sGyro').checked);
$('sSens').oninput = () => { T.sens = +$('sSens').value; LS.set('tweaks', T); };
/*@dev*/
let menuTaps = 0; $('menuTitle').onclick = () => { if (++menuTaps >= 5) { menuTaps = 0; setDev(!devOn); } };
$('bDevT').onclick = () => { if (!devOn) setDev(true); openSheet('dev'); };
/*@/dev*/

// ---------- for everyone: straight to the places of the rest area you are by (the quick teleports of map.js go further) ----------
const PLACES = [   // x, metres past the wall face (minus) or short of it, yaw, pitch: left gallery; the right one is the same turned round
  ['Bedroom', 2.2, -0.9, 0, -0.1], ['Bathroom', 3.4, -12.2, Math.PI / 2, 0], ['Stairs', 0.9, -0.6, 0, 0.05], ['Food kiosk', 2.5, -0.75, Math.PI / 2, -0.35], ['Railing', 8, null, Math.PI, -0.2]];
function goPlace(i) {
  const [name, x, off, yaw, pitch] = PLACES[i], side = sideOf(st.z), m = side ? -1 : 1;
  closeAll(); if (pose) setPose(null); teleport(st.floor, st.seg, side, st.recipe, null);
  st.x = side ? G.segLen - x : x; st.z = m * (off == null ? -(railZ() + 0.4) : -(wallZ() - off)); st.yaw = yaw + (side ? Math.PI : 0); st.pitch = pitch; st.y = 0.03; ensureSafe(); recEvent('place', name); toast(name + '.');
}
(function placesUI() { // a row under "Quick teleport", in the menu and on the map's own sheet
  for (const host of [$('qtMenu'), $('qtMap')]) {
    if (!host) continue; const row = document.createElement('div'); row.className = 'cols places'; row.style.cssText = 'grid-template-columns:repeat(3,1fr);margin-top:9px';
    row.innerHTML = PLACES.map((p, i) => `<button type="button" data-place="${i}" style="padding:2px">${p[0]}</button>`).join(''); host.after(row);
    row.querySelectorAll('[data-place]').forEach(b => b.onclick = () => goPlace(+b.dataset.place));
  }
})();

/*@dev*/
// =====================================================================
// dev tools (gate: ?dev=1, or tap the menu title 5 times; always on in the dev page). The public page is built without this block.
// =====================================================================
let devHud = false, replay = null;
function setDev(on) {
  devOn = on; LS.set('dev', on); document.querySelectorAll('.devonly').forEach(e => e.classList.toggle('hidden', !on));
  $('devbtn').classList.toggle('hidden', !on); $('devhud').classList.toggle('hidden', !(on && devHud));
  if (!on) { st.fly = false; } toast(on ? 'Dev tools on' : 'Dev tools off');
}
$('devbtn').onclick = () => openSheet('dev');
$('dFly').onclick = () => { st.fly = !st.fly; if (!st.fly) { st.y = Math.max(0.03, st.y); pl.vy = 0; edgeComeIn(); } $('dFly').classList.toggle('on', st.fly); toast(st.fly ? 'Fly on: walk where you look; no walls' : 'Fly off'); };
$('dNpcFreeze').onclick = () => { NPC.frozen = !NPC.frozen; NPC.frozenAt = st.time; $('dNpcFreeze').classList.toggle('on', NPC.frozen); };
$('dNpcWhy').onclick = () => { NPC.why = !NPC.why; $('dNpcWhy').classList.toggle('on', NPC.why); if (!devHud) $('dHud').click(); };
$('dNpcAdd').onclick = () => { const k = valSeed(st.floor, 0) + '|' + valSeed(st.seg, 0) + '|' + sideOf(st.z); NPC.extra.set(k, (NPC.extra.get(k) || 0) + 1); NPC.cache.delete(k); NPC.dirty = true; toast('Added a person here.'); };
$('dNpcDel').onclick = () => { const k = valSeed(st.floor, 0) + '|' + valSeed(st.seg, 0) + '|' + sideOf(st.z); NPC.extra.set(k, (NPC.extra.get(k) || 0) - 1); NPC.cache.delete(k); NPC.dirty = true; toast('Removed a person here.'); };
$('dHud').onclick = () => { devHud = !devHud; $('dHud').classList.toggle('on', devHud); $('devhud').classList.toggle('hidden', !devHud); };
$('dErr').onclick = () => { setTimeout(() => { throw new Error('Test error from the dev menu'); }); };
$('dPause').onclick = () => { st.paused = !st.paused; $('dPause').classList.toggle('on', st.paused); };
document.querySelectorAll('[data-skip]').forEach(b => b.onclick = () => { BabelTime.set(BabelTime.now() + +b.dataset.skip); toast(dayStr(BabelTime.now()) + ' ' + clockStr(BabelTime.now())); });
document.querySelectorAll('[data-scene]').forEach(b => b.onclick = () => scene_(b.dataset.scene));
// dev: at the railing, looking through the glass at somebody across the chasm
function zoomScene(z) {
  teleport(BM.S(0), BM.S(0), 0, null, null); st.x = 8; st.z = -(railZ() + 0.42); st.y = 0.02; st.yaw = Math.PI - 0.3; st.pitch = 0; ensureSafe(); npcRender();
  const far = NPC.list.filter(e => e.side === 1 && Math.abs(e.fi) < 2 && Math.abs(e.si) < 2 && e.wz < wallZ()).sort((a, b) => a.d3 - b.d3)[0], p = far ? [far.wx, far.wy + 0.35, far.wz] : [-1.5, 1.4, wallZ()], dx = p[0] - st.x, dy = p[1] - st.y - PH.EYE_S, dz = p[2] - st.z;
  st.yaw = Math.atan2(-dx, -dz); st.pitch = Math.atan2(dy, Math.hypot(dx, dz)); lensTo(z, true); return far ? far.p.name + ', ' + far.p.doing : '';
}
async function scene_(name) {
  closeSheet('dev'); recEvent('scene', name); pl.railShow = false;
  if (name === 'front') { frontShow(); }
  else if (name === 'origin') { teleport(BM.S(0), BM.S(0), 0, { b: { k: 'o' }, df: 0, ds: 0 }, 40); }
  else if (name === 'find') { $('fText').value = 'hello world'; $('fFill').value = 'random'; openSheet('finder'); await runFind(false); await goFound(); }
  else if (name === 'far') { const sd = 12345; const c = (await call('addr', { kind: 'rand', seed: sd })).coords; c.floor = BM.sNorm(c.floor); c.seg = BM.sNorm(c.seg); teleport(c.floor, c.seg, c.side, { b: { k: 'r', sd }, df: 0, ds: 0 }, c.vol); }
  else if (name === 'end') { const c = (await call('addr', { kind: 'end' })).coords; c.floor = BM.sNorm(c.floor); c.seg = BM.sNorm(c.seg); teleport(c.floor, c.seg, c.side, { b: { k: 'e' }, df: 0, ds: 0 }, c.vol); toast('The last book is here. The floor beyond is refused.', 3500); openBookAt(c, { page: 0 }); }
  else if (name === 'bedroom') { teleport(BM.S(0), BM.S(0), 0, null, null); st.x = 2.2; st.z = -(wallZ() + 0.9); st.y = 0.02; st.yaw = 0.0; st.pitch = -0.1; ensureSafe(); }
  else if (name === 'bathroom') { teleport(BM.S(0), BM.S(0), 0, null, null); st.x = 3.4; st.z = -(wallZ() + 12.2); st.y = 0.02; st.yaw = Math.PI / 2; st.pitch = 0; ensureSafe(); }
  else if (name === 'kiosk') { teleport(BM.S(0), BM.S(0), 0, null, null); st.x = 2.5; st.z = -(wallZ() + 0.75); st.y = 0.02; st.yaw = Math.PI / 2; st.pitch = -0.35; ensureSafe(); }
  else if (name === 'zoom') { zoomScene(4); }
  else if (name === 'stairwell') { teleport(BM.S(0), BM.S(0), 0, null, null); st.x = 0.9; st.z = -(wallZ() + 0.6); st.yaw = 0; st.pitch = 0.05; toast('In the stairwell. Walk up the left flight, turn at the landing.'); }
  else if (name === 'railing') { teleport(BM.S(0), BM.S(0), 0, null, null); st.x = 20; st.z = -(railZ() + 0.4); st.yaw = Math.PI; st.pitch = -0.2; toast('At the railing. Jump to get up on it.'); }
  else if (name === 'railwalk') { teleport(BM.S(0), BM.S(0), 0, null, null); st.x = 8; st.z = -(railZ() + 0.7); st.y = 0.02; st.yaw = Math.PI; st.pitch = -0.35; ensureSafe(); if (!devHud) $('dHud').click(); pl.railShow = true; toast('Jump to get up on the rail. Turn and walk along it.', 3500); }
  else if (name === 'falling') { teleport(BM.S(0), BM.S(0), 0, null, null); st.x = 20; st.z = -(railZ() - 0.6); st.y = 1.5; st.yaw = Math.PI; st.pitch = -0.5; }
  else if (name === 'zero') { teleport(BM.S(-1), BM.S(0), 0, null, null); toast('Floor \u22121. The stairwell is behind the left opening by the clock.'); }
}
const TW = [['speed', 'Walk speed', 0.5, 40, 0.1], ['fov', 'Field of view', 45, 110, 1], ['pr', 'Pixel ratio', 0.5, 3, 0.25], ['segR', 'Segments shown (each way)', 1, 12, 1], ['floorR', 'Floors shown (each way)', 1, 16, 1], ['timeScale', 'Time speed ×', 0, 3600, 10], ['maxBooks', 'Books you can carry', 1, 40, 1], ['bookKg', 'Weight of a book, kg', 0.2, 5, 0.1]];
$('tweaks').innerHTML = TW.map(([k, l, a, b, s]) => `<label>${l}<input type="range" id="tw_${k}" min="${a}" max="${b}" step="${s}" value="${T[k]}"><span id="tv_${k}">${T[k]}</span></label>`).join('') + '<div class="row"><button type="button" id="twReset">Reset tweaks</button></div>';
TW.forEach(([k]) => $('tw_' + k).oninput = e => { T[k] = +e.target.value; $('tv_' + k).textContent = T[k]; LS.set('tweaks', T); if (k === 'pr') resize(); if (k === 'maxBooks' || k === 'bookKg') bagDraw(); if ((k === 'segR' || k === 'floorR') && scene3) { T.segRAuto = false; buildLibrary(); } });
$('twReset').onclick = () => { LS.set('tweaks', {}); location.reload(); };
// mark and note
let markRect = null;
$('dMark').onclick = () => { closeSheet('dev'); $('markLayer').classList.remove('hidden'); $('markBox').classList.add('hidden'); };
(function markInput() {
  const L = $('markLayer'), B = $('markBox'); let s = null;
  L.addEventListener('pointerdown', e => { s = { x: e.clientX, y: e.clientY }; B.classList.remove('hidden'); Object.assign(B.style, { left: s.x + 'px', top: s.y + 'px', width: '0', height: '0' }); });
  L.addEventListener('pointermove', e => { if (!s) return; const x = Math.min(s.x, e.clientX), y = Math.min(s.y, e.clientY); Object.assign(B.style, { left: x + 'px', top: y + 'px', width: Math.abs(e.clientX - s.x) + 'px', height: Math.abs(e.clientY - s.y) + 'px' }); });
  L.addEventListener('pointerup', e => { if (!s) return; const r = { x: Math.min(s.x, e.clientX), y: Math.min(s.y, e.clientY), w: Math.abs(e.clientX - s.x), h: Math.abs(e.clientY - s.y) }; s = null; if (r.w < 8 || r.h < 8) r.x = r.y = 0, r.w = innerWidth, r.h = innerHeight; markRect = r; L.classList.add('hidden'); $('noteText').value = ''; openSheet('noteSheet'); });
})();
function shot(rect, maxW) {
  try {
    if (!renderer) return null; render(); const src = renderer.domElement, k = src.width / innerWidth;
    const r = rect || { x: 0, y: 0, w: innerWidth, h: innerHeight }; const sc = Math.min(1, (maxW || 480) / (r.w * k));
    const c = document.createElement('canvas'); c.width = Math.max(1, r.w * k * sc); c.height = Math.max(1, r.h * k * sc);
    c.getContext('2d').drawImage(src, r.x * k, r.y * k, r.w * k, r.h * k, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.7);
  } catch (e) { return null; }
}
let notes = LS.get('notes', []), caps = LS.get('caps', []);
$('noteSave').onclick = () => {
  const n = { id: Date.now(), t: new Date().toISOString(), text: $('noteText').value, rect: markRect, img: shot(markRect, 360), state: snapshotState(), where: fmtPlace(st.floor, st.seg), seed, v: VERSION, book: st.book && st.book.c ? { c: bookRef(st.book.c), page: readerPage(st.book) } : null, tweaks: T };
  notes.push(n); while (notes.length > 20) notes.shift(); if (!LS.set('notes', notes)) { notes.forEach(x => x.img = null); LS.set('notes', notes); }
  closeSheet('noteSheet'); toast('Note saved'); renderNotes();
};
function capture() { const c = { id: Date.now(), t: new Date().toISOString(), img: shot(null, 240), state: snapshotState(), where: fmtPlace(st.floor, st.seg) }; caps.push(c); while (caps.length > 12) caps.shift(); if (!LS.set('caps', caps)) { caps.forEach(x => x.img = null); LS.set('caps', caps); } toast('State captured'); renderNotes(); }
$('dCap').onclick = capture;
function renderNotes() {
  $('noteList').innerHTML = (notes.length + caps.length) ? notes.map(n => `<div>Note ${esc(n.t.slice(5, 16))}: ${esc(n.text.slice(0, 60))} <span>(${esc(n.where)})</span></div>`).join('') + caps.map((c, i) => `<div class="row">Capture ${esc(c.t.slice(5, 16))} ${esc(c.where)} <button type="button" data-cap="${i}">Load</button></div>`).join('') : 'No notes or captures yet.';
  $('noteList').querySelectorAll('[data-cap]').forEach(b => b.onclick = () => { closeSheet('dev'); applyState(caps[+b.dataset.cap].state, true); });
}
function showOut(text, msg, applyable) {
  openSheet('dev'); const o = $('dOut'); o.classList.remove('hidden'); o.value = text; $('dCopyOut').classList.remove('hidden'); $('dApply').classList.toggle('hidden', !applyable); if (msg) toast(msg, 3500);
}
$('dExport').onclick = () => showOut(JSON.stringify({ v: VERSION, seed, notes, captures: caps }, null, 1));
$('dLog').onclick = () => showOut(JSON.stringify(errLog, null, 1));
$('dLoad').onclick = () => showOut('', 'Paste a state (JSON) and press Load this state', true);
$('dCopyOut').onclick = () => copyText($('dOut').value, 'Output');
$('dApply').onclick = () => { try { const j = JSON.parse($('dOut').value); closeSheet('dev'); applyState(j.state || j, true); } catch (e) { toast('That is not a state: ' + e.message); } };
$('dRec').onclick = () => { rec.on = !rec.on; if (rec.on) { rec.t0 = performance.now(); rec.frames = []; rec.events = []; rec.start = snapshotState(); } $('dRec').classList.toggle('on', rec.on); toast(rec.on ? 'Recording' : 'Recording stopped: ' + rec.frames.length + ' frames'); };
$('dRecExp').onclick = () => showOut(JSON.stringify({ v: VERSION, seed, ua: navigator.userAgent, start: rec.start, frames: rec.frames, events: rec.events }));
$('dReplay').onclick = async () => { if (!rec.frames.length) { toast('Nothing recorded yet'); return; } rec.on = false; $('dRec').classList.remove('on'); closeSheet('dev'); await applyState(rec.start, false); replay = { i: 0, t0: performance.now(), base: rec.start.recipe }; };
function replayStep(now) {
  const t = now - replay.t0; let f = null;
  while (replay.i < rec.frames.length && rec.frames[replay.i].t <= t) f = rec.frames[replay.i++];
  if (f) { const dd = f.df - (st.recipe.df || 0), ds = f.ds - (st.recipe.ds || 0); if (dd || ds) stepPlace(dd, ds); Object.assign(st, { x: f.x, y: f.y, z: f.z, yaw: f.yaw, pitch: f.pitch }); }
  if (replay.i >= rec.frames.length) { replay = null; toast('Replay done'); }
}
// self-tests
async function selfTests(quick) {
  const t0 = performance.now(); const r = await call('selftest', { seed: 99, quick: !!quick, layouts: [{ shelves: G.layout.shelves, perShelf: G.layout.perShelf }, { shelves: 5, perShelf: 37 }, { shelves: 20, perShelf: 20000 }, { shelves: 1, perShelf: 1 }] }); const rep = r.report;
  // main-thread checks: map labels and walking arithmetic agree with the worker
  const extra = [];
  const s = BM.S(-2); let w = s; for (let i = 0; i < 5; i++) w = BM.sAdd(w, 1); extra.push({ name: 'walking 5 segments from −2 reaches 3', pass: BM.sNum(w) === 3 });
  const far = (await call('addr', { kind: 'rand', seed: 4242 })).coords; far.seg = BM.sNorm(far.seg); far.floor = BM.sNorm(far.floor);
  const n1 = BM.sAdd(far.seg, 1), lab = BM.sShort(far.seg, 1), lab2 = BM.sShort(n1);
  extra.push({ name: 'scientific label of a huge floor', pass: /^\u2248 \u2212?\d\.\d{5} \u00d7 10\^[\d,]+ \([\d,]+ digits\)$/.test(numText(far.floor)), info: numText(far.floor) });
  extra.push({ name: 'map label of segment+1 matches the real segment+1', pass: lab === lab2, info: lab });
  const b1 = await call('open', { c: { side: far.side, shelf: far.shelf, vol: far.vol, floor: plain(far.floor), seg: plain(far.seg) } });
  const b2 = await call('open', { c: { side: far.side, shelf: far.shelf, vol: far.vol, floor: plain(far.floor), seg: plain(far.seg) } });
  let same = b1.content.length === BM.N; for (let i = 0; i < BM.N && same; i += 997) if (b1.content[i] !== b2.content[i]) same = false;
  extra.push({ name: 'the same place always gives the same book', pass: same, info: Math.round(b1.ms) + ' ms to open a far book' });
  if (scene3) extra.push(...await edSelfTests());
  rep.tests.push(...extra); rep.passed = rep.tests.filter(t => t.pass).length; rep.total = rep.tests.length; rep.ms = Math.round(performance.now() - t0);
  return rep;
}
$('dTest').onclick = async () => { $('testOut').textContent = 'Running…'; const rep = await selfTests(false); $('testOut').innerHTML = `<b>${rep.passed}/${rep.total} passed</b> in ${rep.ms} ms<br>` + rep.tests.map(t => (t.pass ? 'PASS ' : 'FAIL ') + esc(t.name) + (t.info ? ' (' + esc(t.info) + ')' : '')).join('<br>'); };
window.BabelTests = { touches: () => ({ pair: PAIR && { pinch: !!PAIR.pinch, late: PAIR.late }, n: FINGERS.size, joy: input.joyId, look: input.lookId, rest: input.restId, mx: input.mx, my: input.my }), ledNear: () => LEDZ, get RL() { return RL; }, eyeAt, hitAt, cellBoxes, get CB() { return CB; }, get THIN() { return THIN; }, lensTo, lensStep, LENS, zoomScene, get EDGE() { return EDGE; }, edgeAt, edgeStat, edgeBookExists, edgeShelfCount, edgeTick, edgeFacts, edgeDims, setPlace, slotXof: slotX, render, quickGo, quickBook, faceEdge, teleAt, get fallQ() { return fallQ; }, get lightDay() { return LK.day; }, npcRender, get held() { return held; }, get pose() { return pose; }, actionsFor, CELLS, NPC, npcState, peopleAt, spots, route, serveFood, openKiosk, takeBook, checkDawn, refreshOverlays, doorOpenAt, cellIndex, inRoomOf, get mirrorR() { return mirrorR; }, setSpeed: v => { T.speed = v; }, COL, withWork, restartWorker, pickAtAsync: async (x, y, s) => { await powReady(mp.z); return pickAt(x, y, s); }, get pl() { return pl; }, sim: (n, mx, my, yaw) => { if (yaw != null) st.yaw = yaw; input.mx = mx || 0; input.my = my || 0; for (let i = 0; i < n; i++) update(1 / 60); input.mx = input.my = 0; }, jump: () => { pl.jumpQ = true; }, interact, centerHit, grabRail, wakeInBed, inStairwell, canGrab, numText, openFullNumber, goBack, get navStack() { return navStack; }, mp, pickAt, teleBig, toBigs, zoomAt, get glow() { return glow; }, get bookmarks() { return bookmarks; }, addBookmark, saveBookmarks, loadGlowList, bookPoint, setCrouch, wallZ, railZ, get G() { return G; }, eff, bmSlotsOn, run: selfTests, get ed() { return ed; }, enterEditor, exitEditor, edSelect, edApply, get TPL() { return TPL; }, SEGT, call, st, BM, teleport, openBookAt, runFind, goFound, scene: scene_, openMap, openShelf };
/*@/dev*/

/*@EDITOR*/

// =====================================================================
// boot
// =====================================================================
async function boot(hot) {
  const again = !!(hot && hot.recipe) && !(hot.front && hot.front.up) && !START.tries;   // the page was updated while he plays: straight back into the library, not to the front page
  if (FP.late) { clearTimeout(FP.late); FP.late = 0; if (!again) FP.show(); } else if (!again && !FP.on && hot && hot.recipe && START.tries) { FP.show(); document.body.classList.add('infront'); } if (again && FP.on) { FP.skip(); document.body.classList.remove('infront'); }
  if (FP.direct && (START.tries || again)) { FP.direct = null; $('plFirst').classList.add('hidden'); if (!again) { FP.show('home'); document.body.classList.add('infront'); } }   // the last start broke off: not straight into the next one
  if (BUILD.kind !== 'app') try { const t = BabelStore.layout.unpack(await BabelStore.get('layout')); if (t) { TPL = t; G = TPL.g; } } catch (e) { logError('The saved room layout could not be used: ' + e.message); }   // before anything is built from it
  startWorker(); workerGo(); if (FP.wantIn || FP.direct) LK.load();      // the pictures are unpacked beside the page's own thread while the rest of this goes on
  const tm = LK.times = {}; LS.set('autoLevel', 1);   // nothing of the 3D view is touched here: that begins when he goes in (worldGo, start.js)
  /*@dev*/ if (devOn) setDev(true); /*@/dev*/
  const saved = (hot && hot.recipe) ? hot : LS.get('state', null);
  if (saved && saved.mv !== 2 && !LS.get('before-square', null)) LS.set('before-square', { state: saved, books: LS.get('books', null), bm: LS.get('bm', []), finds: LS.get('finds', []) });   // what was saved before the library became square: kept once, untouched
  try { if (saved) await applyState(saved, !FP.on && (!FP.direct || FP.direct === 'last')); else teleport(BM.S(0), BM.S(0), 0, { b: { k: 'o' }, df: 0, ds: 0 }, null); }
  catch (e) { logError('Could not restore your place: ' + e.message); teleport(BM.S(0), BM.S(0), 0, { b: { k: 'o' }, df: 0, ds: 0 }, null); }
  if (!saved || !saved.books) restoreBooks(LS.get('books', null)); syncHeld();
  setTimeout(loadGlowList, 3000);   // the bookmarked books glow again; places saved in the old arrangement are brought over
  if (!saved) { st.x = 9; st.z = -16.9; st.yaw = -Math.PI / 2 - 0.3; st.pitch = 0.08; }
  /*@dev*/ renderNotes(); /*@/dev*/
  tm.place = Math.round(performance.now());
  if (FP.on && saved && saved.book) FP.pend = saved.book;
  tm.ready = Math.round(performance.now()); updateHud(true);
  if (FP.on) { frontDone(saved); if (hot && hot.front && hot.front.read) frontRead(hot.front.read[0], hot.front.read[1]); } else { FP.ready = true; if (again && saved.lob) FP.direct = 'last'; if (FP.direct) directGo(saved); else worldGo(); }
  window.claude && window.claude.hot && window.claude.hot.snapshot && window.claude.hot.snapshot(() => snapshotState());
}
if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(d => boot(d)); else boot(window.claude && window.claude.hot && window.claude.hot.data || window.BabelKeep && BabelKeep.carried && BabelKeep.carried.state || null);
if (window.BabelKeep) BabelKeep.game = true;   // the last line: all of this script has run (keep.js)
})();
