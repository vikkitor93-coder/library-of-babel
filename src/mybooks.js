// =====================================================================
// Your own books: add one, put it on a shelf, give it its place in the library; edit, move, delete; save any book as a file.
// The shelves: front-page.js (FP.own, FP.finds, FP.lay). Texts and places: front.js. File formats: export.js.
// What is kept: BabelStore 'books' (store.js) where there is one, else this phone's own storage (the texts in IndexedDB either way).
// =====================================================================
const MyB = (function () {
  const val = id => $(id).value.replace(/\s+/g, ' ').trim(), tick = () => new Promise(r => setTimeout(r, 30)), ownOf = id => FP.own.find(x => x.id === id), findOf = id => FP.finds.find(x => x.id === id);
  const titleOf = b => b.kind === 'life' && FP.life ? FP.lifeTitle() : FP.ed(b).title;
  const asTitle = t => String(t || '').replace(/^Untitled$/, '').replace(/[\s.,;:]+$/, '');   // a title guessed from the first line

  // ---------- keeping ----------
  const remember = () => { const a = LS.set('own', FP.own), b = LS.set('finds', FP.finds), c = LS.set('lay', FP.lay); return a && b && c; };
  async function whole() { // everything, texts included
    const own = []; for (const o of FP.own) { const x = Object.assign({}, o); try { x.src = await FP.ownText(o.id); } catch (e) { } own.push(x); }   // a text that cannot be read just now does not take its book with it
    const edits = {}; for (const id in FP.lay.edits) { const x = FP.lay.edits[id], ed = {}; for (const lg in x.ed || {}) { const c = Object.assign({}, x.ed[lg]); if (c.hasSrc) try { c.src = await FP.editText(id, lg); } catch (e) { } ed[lg] = c; } edits[id] = Object.assign({}, x, { ed }); }
    return { v: 1, own, finds: FP.finds, shelves: FP.lay.shelves, order: FP.lay.order, gone: FP.lay.gone, edits };
  }
  const list = x => Array.isArray(x) ? x.filter(i => i && typeof i.id === 'string') : [];
  async function apply(d) { // what the store holds becomes what is on the shelves
    const own = [];
    for (const o of list(d.own)) { const m = Object.assign({}, o); delete m.src; if (typeof o.src === 'string') { if (await FP.ownText(o.id).catch(() => null) !== o.src) { await ownPut(o.id, o.src); frontForget(o.id); } } else if (!FP.own.some(x => x.id === o.id)) continue; own.push(m); }
    const edits = {}; for (const id in d.edits || {}) { const x = d.edits[id], ed = {}; for (const lg in x.ed || {}) { const c = Object.assign({}, x.ed[lg]); if (typeof c.src === 'string') { await ownPut(id + ':' + lg, c.src); delete c.src; c.hasSrc = true; } ed[lg] = c; } edits[id] = Object.assign({}, x, { ed }); frontForget(id); }
    for (const o of FP.own) if (!own.some(x => x.id === o.id)) frontForget(o.id);   // its text stays: only Delete throws a text away
    FP.own = own; FP.finds = list(d.finds).filter(f => f.ref);
    FP.lay = { shelves: list(d.shelves).filter(s => /^s[a-z0-9]+$/.test(s.id)), order: d.order && typeof d.order === 'object' ? d.order : {}, gone: Array.isArray(d.gone) ? d.gone : [], edits };
    WH.clear(); remember();
  }
  async function load() {
    const S = window.BabelStore; if (!S) return;
    if (S.kind === 'site') { const p = await S.published('books'); for (const x of list(p && p.own).concat(list(p && p.finds))) FP.pub.add(x.id); }
    let d = await S.get('books'), keep = false;
    if (LS.get('unsaved', 0)) { d = await whole(); keep = true; }   // the last change did not reach the store: what is on this phone is the newer
    else if (!LS.get('stored', 0) && (FP.own.length || FP.finds.length)) {   // books added before there was a store: they join what it has
      const mine = await whole(); keep = true; if (!d) d = mine; else for (const k of ['own', 'finds']) d[k] = list(d[k]).concat(mine[k].filter(x => !list(d[k]).some(y => y.id === x.id)));
    }
    if (d || S.kind !== 'app') await apply(d || {});   // hosted pages: localStorage is shared by the public and the dev page, so the store decides even when it is empty
    LS.set('stored', 1); if (keep) await write();
  }
  async function write() {
    const n = ++writes, kept = await window.BabelStore.set('books', await whole()); if (kept === false) toast(LOST, 6000); else if (n === writes) LS.set('unsaved', 0);
  }
  const LOST = 'This phone does not let the page keep it: it will be gone when you close the page.';
  let writes = 0, queue = Promise.resolve();
  // every change waits for this, so that nothing is overwritten by what was kept before
  const loaded = load().catch(e => { logError('The saved books could not be read: ' + e.message); }).then(() => { if (FP.on) FP.draw(); });
  function changed() {
    const ok = remember(); if (window.BabelProfile && FP.own.length) BabelProfile.keepSafe(); if (!window.BabelStore) { if (!ok) toast(LOST, 6000); return; }
    LS.set('unsaved', 1); queue = queue.then(write).catch(e => { logError('Could not save the books: ' + e.message); });
  }

  // ---------- panels ----------
  const sheet = (id, title, body) => { const s = document.createElement('section'); s.id = id; s.className = 'sheet hidden'; s.setAttribute('aria-label', title); s.innerHTML = `<div class="sh-head"><h2>${title}</h2><button type="button" data-close aria-label="Close"><svg class="i"><use href="#i-close"/></svg></button></div><div class="sh-body">${body}</div>`; document.body.appendChild(s); s.querySelector('[data-close]').onclick = () => goBack(); return s; };
  const card = html => `<div class="card">${html}</div>`, field = (id, label, extra) => `<label class="f" style="display:block;margin-top:12px">${label}<input id="${id}" autocomplete="off" ${extra || ''}></label>`;
  sheet('placeSheet', 'Where', card(
    `<div id="plShelf1"><label class="f">Shelf<select id="plRow"></select></label><label class="f hidden" id="plNewLab" style="display:block;margin-top:10px">Name of the new shelf<input id="plNew" maxlength="30" autocomplete="off"></label><p class="small">Where on it?</p><div id="plList"></div><button type="button" class="pri wide" id="plNext">Next</button></div>`
    + `<div id="plShelf2" class="hidden"><p class="small" style="margin-top:0">Where in the library does it stand?</p><button type="button" class="big2" id="plTrue"><b>Find its place</b><span>Its true place, worked out from the text.</span></button><button type="button" class="big2" id="plSay"><b>Put it where I say</b><span>You give the floor, the segment, the shelf and the book.</span></button>`
    + `<div id="plForm" class="hidden"><div class="row"><label>Floor<input id="plFloor" autocomplete="off" placeholder="where you stand"></label><label>Segment<input id="plSeg" autocomplete="off" placeholder="where you stand"></label></div><div class="row"><label>Gallery<select id="plSide"><option value="0">Left</option><option value="1">Right</option></select></label><label>Shelf<input id="plShelfNo" type="number" inputmode="numeric" min="1"></label><label>Book<input id="plVol" type="number" inputmode="numeric" min="1"></label></div>${field('plCode', 'Or paste a place code', 'autocapitalize="off" spellcheck="false" placeholder="babel:\u2026"')}<button type="button" class="pri wide" id="plPut">Put it there</button></div></div>`
    + `<p class="small" id="plMsg" role="status"></p>`));
  sheet('saveSheet', 'Save as a file', card(
    `<p id="svTitle" class="big" style="margin-top:0"></p><div class="row two" id="svWhat"><button type="button" data-w="text">The text</button><button type="button" data-w="pages">All 410 pages</button></div><div id="svForms">`
    + [['epub', 'EPUB', 'Phones and most e-book readers'], ['mobi', 'MOBI', 'Older Kindles'], ['pdf', 'PDF', 'To print, or to look the same everywhere'], ['txt', 'TXT', 'Plain text'], ['html', 'HTML', 'A web page']].map(f => `<button type="button" class="big2" data-f="${f[0]}"><b>${f[1]}</b><span>${f[2]}</span></button>`).join('')
    + `</div><p class="small" id="svMsg" role="status"></p><div id="svOut"></div>`));

  // ---------- step 1, and editing: the form (the sheet that was there for a text of his own) ----------
  const ownH = $('ownSheet').querySelector('h2'), lab = id => $(id).closest('label');
  lab('ownTitle').insertAdjacentHTML('afterend', field('ownBy', 'Author', 'maxlength="80"') + field('ownNote', 'Line on its card', 'maxlength="200"') + field('ownSlip', 'Slip that sticks out of the book', 'maxlength="44"'));
  const hint = $('ownGo').nextElementSibling; hint.id = 'ownHint'; hint.insertAdjacentHTML('afterend', '<button type="button" class="wide hidden" id="ownUndo">Back to the original</button>');
  let ownRaw = null, ownTitled = false, editing = null, pending = null;
  const msg = t => { $('ownMsg').textContent = t; };
  function clearForm() { ownRaw = null; ownTitled = false; for (const i of ['ownTitle', 'ownBy', 'ownNote', 'ownSlip', 'ownText', 'ownFile']) $(i).value = ''; $('ownText').readOnly = false; msg(''); }
  function formShow(what) { // what: 'new' | 'own' | 'book' | 'slip' (only a name and a line: finds, curiosities)
    ownH.textContent = what === 'new' ? 'Add a book, step 1 of 3' : 'Edit'; $('ownGo').textContent = what === 'new' ? 'Next' : 'Save';
    for (const i of ['ownBy', 'ownText', 'ownFile']) lab(i).classList.toggle('hidden', what === 'slip');
    lab('ownSlip').classList.toggle('hidden', what !== 'book' && what !== 'slip'); lab('ownTitle').classList.toggle('hidden', what === 'slip');
    hint.textContent = what === 'new' ? 'Up to 1.3 million letters fit into one book. Text files (.txt) work.' : what === 'slip' ? '' : 'Leave an empty line between paragraphs. # starts a heading, * * * is a break, | keeps a line as it is.';
    $('ownUndo').classList.toggle('hidden', !(editing && FP.lay.edits[editing.id])); $('ownReal').classList.toggle('hidden', what !== 'new'); if ($('ownColl')) $('ownColl').classList.toggle('hidden', what !== 'new');
  }
  const guess = () => { if (ownTitled || editing) return; try { $('ownTitle').value = asTitle(frontPlain((ownRaw != null ? ownRaw : $('ownText').value).slice(0, 6000)).title); } catch (e) { } };
  $('ownTitle').oninput = () => { ownTitled = !!$('ownTitle').value.trim(); }; $('ownText').oninput = () => { msg(''); if (!$('ownText').readOnly) { ownRaw = null; guess(); } };
  $('ownFile').onchange = async () => {
    const f = $('ownFile').files[0]; if (!f) return; if (f.size > 20 * 1024 * 1024) { msg('That file is over 20 MB. A book here holds about 1.3.'); return; }
    try { const u = new Uint8Array(await f.arrayBuffer()); if (u[0] === 0x50 && u[1] === 0x4b || String.fromCharCode(u[0], u[1], u[2], u[3]) === '%PDF') { msg('Only plain text files can be read (.txt). Open this one, copy the text and paste it above.'); return; }
      let t; if (u[0] === 0xff && u[1] === 0xfe || u[0] === 0xfe && u[1] === 0xff) t = new TextDecoder(u[0] === 0xff ? 'utf-16le' : 'utf-16be').decode(u); else try { t = new TextDecoder('utf-8', { fatal: true }).decode(u); } catch (e) { t = new TextDecoder('windows-1252').decode(u); }
      t = t.replace(/^\ufeff/, ''); ownRaw = t; $('ownText').value = t.length > 20000 ? t.slice(0, 20000) : t; $('ownText').readOnly = t.length > 20000; guess(); if (!$('ownTitle').value) $('ownTitle').value = f.name.replace(/\.[^.]*$/, '').replace(/[_-]+/g, ' '); msg(f.name + ': ' + BM.fmtInt(t.length) + ' letters.' + (t.length > 20000 ? ' The box shows the beginning.' : '')); }
    catch (e) { msg('This file could not be read.'); }
  };
  function add(withFile) { // a text not yet added stays in the form until it is
    if (editing) { editing = null; clearForm(); } formShow('new'); openSheet('ownSheet'); if (withFile) $('ownFile').click();
  }
  $('ownGo').onclick = async () => {
    if (editing) return saveEdit();
    const raw = ownRaw != null ? ownRaw : $('ownText').value; if (!raw.trim()) { msg('Paste a text first, or choose a file.'); return; } $('ownGo').disabled = true; msg('Setting it as a book\u2026'); await tick();
    try {
      const q = frontPlain(raw), title = val('ownTitle') || asTitle(q.title) || 'Untitled', by = val('ownBy') || q.by || '', s = frontSet(q.src, { title, by, fill: 'blank', seed: 1 });
      pending = { id: 'own' + Date.now().toString(36), title, by, note: val('ownNote'), words: s.words, src: q.src, more: !!q.more }; msg('');
      shelfStep('add', pending.id, title);
    } catch (e) { msg('This text cannot be made into a book: ' + e.message); } $('ownGo').disabled = false;
  };

  // ---------- step 2: which shelf, and where on it ----------
  let P = null;   // { mode: 'add' | 'move' | 'find' | 'place', id, title, row, before }
  function rowOf(id) { return FP.rowList().find(r => FP.items(r).some(b => b.id === id)) || null; }
  function shelfStep(mode, id, title) {
    const row = mode === 'add' ? 'A' : rowOf(id) || 'B', L = FP.items(row), i = L.findIndex(b => b.id === id), after = i >= 0 ? L.slice(i + 1).find(b => b.kind !== 'new') : null;
    P = { mode, id, title, row, before: after ? after.id : null };
    $('placeSheet').querySelector('h2').textContent = mode === 'add' ? 'Add a book, step 2 of 3' : mode === 'find' || mode === 'real' ? 'Which shelf?' : 'Move'; $('plNext').textContent = mode === 'add' ? 'Next' : 'Put it there';
    $('plShelf1').classList.remove('hidden'); $('plShelf2').classList.add('hidden'); $('plMsg').textContent = ''; $('plNew').value = '';
    $('plRow').innerHTML = FP.rowList().filter(r => !(FP.lay.shelves.find(s => s.id === r) || {}).given).map(r => `<option value="${r}">${esc(FP.row(r).head)}</option>`).join('') + '<option value="+">A new shelf\u2026</option>'; $('plRow').value = row; listDraw();
    openSheet('placeSheet'); $('placeSheet').querySelector('.sh-body').scrollTop = 0;
  }
  function listDraw() {
    $('plNewLab').classList.toggle('hidden', P.row !== '+'); const L = P.row === '+' ? [] : FP.items(P.row).filter(b => b.kind !== 'new' && b.id !== P.id); if (!L.some(b => b.id === P.before)) P.before = null;
    const gap = b => { const id = b ? b.id : '', on = (P.before || '') === id; return `<button type="button" data-before="${esc(id)}" class="${on ? 'on' : ''}" aria-pressed="${on}">${on ? esc(P.title) + ' goes here' : 'Put it here'}</button>`; };
    $('plList').innerHTML = L.map(b => gap(b) + `<p>${esc(titleOf(b))}</p>`).join('') + gap(null);
  }
  $('plRow').onchange = () => { P.row = $('plRow').value; P.before = null; listDraw(); };
  $('plList').onclick = e => { const b = e.target.closest('[data-before]'); if (!b) return; P.before = b.dataset.before || null; listDraw(); };
  function putOnShelf(id) {
    let row = P.row; if (row === '+') { row = 's' + Date.now().toString(36); FP.lay.shelves.push({ id: row, name: val('plNew') }); }
    const order = {}; for (const r of FP.rowList()) order[r] = FP.items(r).filter(b => b.kind !== 'new' && b.id !== id).map(b => b.id);
    const L = order[row] || (order[row] = []), i = P.before ? L.indexOf(P.before) : -1; L.splice(i < 0 ? L.length : i, 0, id); FP.lay.order = order; tidyShelves(); return row;
  }
  function tidyShelves() { FP.lay.shelves = FP.lay.shelves.filter(s => FP.items(s.id).length); for (const k in FP.lay.order) if (!FP.rowList().includes(k)) delete FP.lay.order[k]; }
  function showOnShelf(row, id) { // the front page with that book chosen and in view
    FP.sel[row] = id; if (!FP.on) return; FP.page('books'); FP.pick(row, id); const sec = $('fp' + row); if (!sec) return; const s = sec.querySelector('.fs-x'), on = s.querySelector('.on'); if (on) s.scrollTo({ left: on.offsetLeft - (s.clientWidth - on.offsetWidth) / 2, behavior: reduced() ? 'auto' : 'smooth' }); $('fp').scrollTo({ top: row === 'A' ? 0 : sec.offsetTop, behavior: reduced() ? 'auto' : 'smooth' });
  }
  $('plNext').onclick = async () => {
    if (P.row === '+' && !val('plNew')) { $('plMsg').textContent = 'Give the new shelf a name.'; $('plNew').focus(); return; }
    if (P.mode === 'add') { placeStep(); return; }
    if (P.mode === 'real') { $('plNext').disabled = true; await loaded; await keepReal(); $('plNext').disabled = false; return; }
    await loaded; const id = P.id, row = putOnShelf(id), name = FP.row(row).head; changed();
    if (P.mode === 'find') { goBack(); FP.sel[row] = id; if (FP.on) FP.draw(); toast('It is on the page Books worth reading, on the shelf \u201c' + name + '\u201d.', 3500); } else { closeAll(); showOnShelf(row, id); }
  };

  // ---------- step 3: its place in the library ----------
  function placeStep() {
    $('placeSheet').querySelector('h2').textContent = P.mode === 'add' ? 'Add a book, step 3 of 3' : 'Change its place'; $('plShelf1').classList.add('hidden'); $('plShelf2').classList.remove('hidden'); $('plForm').classList.add('hidden'); $('plMsg').textContent = '';
    $('plFloor').value = BM.isSmall(st.floor) ? BM.sNum(st.floor) : ''; $('plSeg').value = BM.isSmall(st.seg) ? BM.sNum(st.seg) : ''; $('plSide').value = sideOf(st.z); $('plShelfNo').value = 1; $('plShelfNo').max = G.layout.shelves; $('plVol').value = 1; $('plVol').max = G.layout.perShelf; $('plCode').value = '';
    $('placeSheet').querySelector('.sh-body').scrollTop = 0;
  }
  function changePlace(id) { const o = ownOf(id); if (!o) return; P = { mode: 'place', id, title: o.title, row: rowOf(id), before: null }; placeStep(); openSheet('placeSheet'); }
  $('plSay').onclick = () => { $('plForm').classList.remove('hidden'); $('plForm').scrollIntoView({ block: 'start' }); };
  $('plTrue').onclick = () => finish(null);
  // the numbers of where he stands, written out. In the far parts of the library they are over a million digits long: too long to keep with a book
  const SHORT = 3000, asText = async x => BM.isSmall(x) ? String(BM.sNum(x)) : x.d.length <= SHORT ? (await call('decimal', { s: plain(x) })).str : null;
  async function hereRecipe() { // where he stands, if it can be in a form that means something on another phone, too
    const b = st.recipe.b; if (b.k === 'h' || b.k === 'f' && b.big) { const f = await asText(st.floor), s = await asText(st.seg); if (f != null && s != null) return { b: { k: 'n', f, s }, df: 0, ds: 0 }; }
    return JSON.parse(JSON.stringify(st.recipe));   // else as it is: a very long typed place is kept under a short name on this phone
  }
  async function givenPlace() { // what the form says -> { r, side, shelf, vol } and the coordinates
    let r, side, shelf, vol; const code = $('plCode').value.trim(), L = G.layout;
    if (code) { const ref = await codeOpen(code); if (ref.w) throw new Error('That code is for one of the books worth reading, not for a place. Give a floor and a segment.'); r = ref.mv === 2 ? ref.r : await recipeMoved(ref.r); side = ref.side; shelf = ref.shelf; vol = ref.vol; }
    else {
      side = +$('plSide').value; shelf = Number($('plShelfNo').value) - 1; vol = Number($('plVol').value) - 1;
      if (!(Number.isInteger(shelf) && shelf >= 0 && shelf < L.shelves)) throw new Error('Shelf is a number from 1 to ' + L.shelves + '.'); if (!(Number.isInteger(vol) && vol >= 0 && vol < L.perShelf)) throw new Error('Book is a number from 1 to ' + BM.fmtInt(L.perShelf) + '.');
      const num = id => $(id).value.trim().replace(/[\s,_]/g, '').replace('\u2212', '-'), f = num('plFloor'), s = num('plSeg');
      if (!f && !s) r = await hereRecipe();
      else { if (f && !/^[-+]?\d+$/.test(f) || s && !/^[-+]?\d+$/.test(s)) throw new Error('Floor and segment are whole numbers.'); const F = f || await asText(st.floor), S = s || await asText(st.seg); if (F == null || S == null) throw new Error('The numbers of where you stand are too long to copy. Give both floor and segment, or leave both empty.'); r = { b: { k: 'n', f: F, s: S }, df: 0, ds: 0 }; }
    }
    const q = await resolveRecipe(r), c = { side, shelf, vol, floor: q.floor, seg: q.seg };
    try { await call('check', { c: { side, shelf, vol, floor: plain(c.floor), seg: plain(c.seg) } }); } catch (e) { throw new Error(e.beyond ? 'The library ends before that place. There is no book there.' : 'That place could not be checked: ' + e.message); }
    const other = await plantedAt(c); if (other && other.id !== P.id) throw new Error('\u201c' + other.title + '\u201d already stands there. Give another book number.');
    return { place: { r, mv: 2, side, shelf, vol }, c };   // mv: a place of the library as it is now (numbers.js)
  }
  $('plPut').onclick = async () => { $('plPut').disabled = true; $('plMsg').textContent = 'Looking\u2026'; try { await workerUp; const g = await givenPlace(); await finish(g.place, g.c); } catch (e) { $('plMsg').textContent = e.message; } $('plPut').disabled = false; };
  async function trueLine(id) { // the line on the card: where an own book stands
    const o = ownOf(id); if (!o || o.place) return; try { const c = await withWork('Finding its place\u2026', () => frontCoords(id), 20000); o.where = 'Its true place: ' + placeWords(c) + '.'; changed(); if (FP.on) FP.draw(); } catch (e) { if (!e.cancelled) toast('Its place could not be found: ' + e.message, 4000); }
  }
  async function finish(place, c) {
    $('plTrue').disabled = true; await loaded; const id = P.id; let o, row = P.row, kept = true, more = false;
    if (P.mode === 'add') {
      const d = pending; if (!d || d.id !== id) { $('plTrue').disabled = false; return; }
      kept = await ownPut(id, d.src); o = Object.assign({ id, title: d.title, words: d.words, at: Date.now() }, d.by ? { by: d.by } : {}, d.note ? { note: d.note } : {}); FP.own.push(o); row = putOnShelf(id); more = d.more; pending = null; clearForm();
    } else o = ownOf(id);
    if (!o) { $('plTrue').disabled = false; return; }
    if (place) { o.place = place; o.where = 'You put it at ' + placeWords(c) + '.'; } else { delete o.place; delete o.where; }
    frontForget(id); changed(); closeAll(); showOnShelf(row || 'A', id); $('plTrue').disabled = false;
    if (!place) await trueLine(id);
    toast(!kept ? 'This phone does not let the page keep texts, so it will be gone when you close the page.' : more ? 'It was longer than one book, so it stops after page 410.' : '\u201c' + o.title + '\u201d is on the shelf.', !kept || more ? 6000 : 3000);
  }

  // ---------- edit ----------
  async function edit(id) {
    await loaded; const it = FP.item(id); if (!it || !FP.can(it)) return; const e = FP.ed(it), what = it.kind === 'own' ? 'own' : it.kind === 'book' ? 'book' : 'slip'; let src = '';
    try { if (what === 'own') src = await FP.ownText(id); else if (what === 'book') src = await FP.source(it, e); } catch (err) { toast('Its text could not be read: ' + err.message, 4000); return; }
    clearForm(); pending = null; editing = { id, kind: it.kind, lang: e.lang, src };
    $('ownTitle').value = e.title; $('ownBy').value = e.by || ''; $('ownNote').value = it.kind === 'own' ? ownOf(id).note || '' : e.note || ''; $('ownSlip').value = it.slip || ''; $('ownText').value = src; editing.was = { title: val('ownTitle'), by: val('ownBy'), note: val('ownNote'), slip: val('ownSlip'), text: $('ownText').value };
    formShow(what); openSheet('ownSheet'); $('ownSheet').querySelector('.sh-body').scrollTop = 0;
  }
  const forgetPlaceRead = id => { for (const k of Object.keys(FP.at)) if (k.split('|')[0] === id) delete FP.at[k]; LS.set('read', FP.at); };
  async function saveEdit() {
    const E = editing, it = FP.item(E.id); if (!it) { goBack(); return; } const was = E.was, title = val('ownTitle'), by = val('ownBy'), note = val('ownNote'), slip = val('ownSlip');
    if (E.kind === 'own' || E.kind === 'book' ? !title : !slip) { msg(E.kind === 'own' || E.kind === 'book' ? 'It needs a title.' : 'The slip needs a few words.'); return; }
    $('ownGo').disabled = true; msg('Saving\u2026'); await tick();
    try {
      const textNew = ownRaw != null || $('ownText').value !== was.text, src = !textNew ? E.src : ownRaw != null ? frontPlain(ownRaw).src : $('ownText').value;
      if (E.kind === 'own') {
        const o = ownOf(E.id), s = frontSet(src, { title, by, fill: 'blank', seed: 1 }), other = textNew || title !== was.title || by !== was.by;
        if (textNew) await ownPut(E.id, src);
        Object.assign(o, { title, by, note, words: s.words, at: Date.now() }); if (!by) delete o.by; if (!note) delete o.note; if (other && !o.place) delete o.where;
        frontForget(E.id); if (other) forgetPlaceRead(E.id);
      } else if (E.kind === 'book') {
        const x = FP.lay.edits[E.id] || { ed: {} }, c = Object.assign({}, x.ed[E.lang]), ed = it.ed.find(q => q.lang === E.lang);
        if (textNew || title !== was.title || by !== was.by) { const s = frontSet(src, Object.assign({}, ed, { title, by, fill: it.fill, seed: it.seed })); if (textNew) { await ownPut(E.id + ':' + E.lang, src); c.hasSrc = true; c.words = s.words; } }
        if (title !== was.title) c.title = title; if (by !== was.by) c.by = by; if (note !== was.note) c.note = note;
        FP.lay.edits[E.id] = Object.assign({}, x, slip !== was.slip ? { slip } : {}, { at: Date.now(), ed: Object.assign({}, x.ed, { [E.lang]: c }) }); frontForget(E.id); if (textNew) forgetPlaceRead(E.id);
      } else if (E.kind === 'find') { Object.assign(findOf(E.id), { name: slip, note }); }
      else { const x = FP.lay.edits[E.id] || { ed: {} }, c = Object.assign({}, x.ed[E.lang]); if (note !== was.note) c.note = note; c.title = slip; FP.lay.edits[E.id] = Object.assign({}, x, { slip, ed: { [E.lang]: c } }); }
      changed(); editing = null; clearForm(); goBack(); if (FP.on) FP.draw(); await trueLine(E.id); toast('Saved.');
    } catch (e) { msg('This cannot be saved: ' + e.message); } $('ownGo').disabled = false;
  }
  $('ownUndo').onclick = async () => {
    const E = editing; if (!E) return; if (!await ask({ head: 'Back to the original?', text: 'Your changes to this book will be gone.', yes: 'Go back to it', no: 'Keep my changes' })) return;
    for (const lg in (FP.lay.edits[E.id] || {}).ed || {}) ownDrop(E.id + ':' + lg); delete FP.lay.edits[E.id]; frontForget(E.id); forgetPlaceRead(E.id); changed(); editing = null; clearForm(); goBack(); if (FP.on) FP.draw();
  };

  // ---------- move, delete ----------
  async function move(id) { await loaded; const it = FP.item(id); if (it && FP.can(it)) shelfStep('move', id, titleOf(it)); }
  async function remove(id) {
    await loaded; const it = FP.item(id); if (!it || !FP.can(it)) return; const o = ownOf(id), f = findOf(id);
    if (!await ask({ head: o ? 'Delete this book?' : 'Take it off its shelf?', text: o ? '\u201c' + o.title + '\u201d will be deleted. This cannot be undone.' : f ? '\u201c' + f.name + '\u201d stays where it is in the library. Only the slip goes.' : '\u201c' + titleOf(it) + '\u201d leaves the shelf. You can put it back at the bottom of the front page.', yes: o ? 'Delete' : 'Take it off', no: 'Keep it' })) return;
    if (o) { FP.own = FP.own.filter(x => x !== o); ownDrop(id); } else if (f) FP.finds = FP.finds.filter(x => x !== f); else FP.lay.gone.push(id);
    frontForget(id); if (o) forgetPlaceRead(id); for (const k in FP.lay.order) FP.lay.order[k] = FP.lay.order[k].filter(x => x !== id || !(o || f)); tidyShelves(); changed(); if (FP.on) FP.draw();
  }
  async function addFind(f) { // "Put on the front page" in the reader: then he says on which shelf
    await loaded; FP.finds.push(f); FP.sel.B = f.id; changed(); if (FP.on) FP.draw(); shelfStep('find', f.id, f.name);
  }

  // ---------- a fetched real book (realbooks.js): the same shelves and the same true place as any own text ----------
  async function addReal(ids) {
    await loaded; if (ids.every(id => ownOf(id))) { closeAll(); if (FP.on) showOnShelf(rowOf(ids[0]) || 'A', ids[0]); toast('It is already on the front page.', 3000); return; }
    const t = FP.temp.find(x => x.id === ids[0]) || ownOf(ids[0]); if (!t) return; shelfStep('real', ids[0], t.title); P.ids = ids;
  }
  async function keepReal() {
    const ids = P.ids.filter(id => !ownOf(id)); let row = P.row;
    for (let i = ids.length - 1; i >= 0; i--) {   // the last volume first: each then goes in before the one after it
      const t = FP.temp.find(x => x.id === ids[i]); if (!t) continue; FP.own.push(Object.assign({}, t)); P.row = row; row = putOnShelf(ids[i]); P.before = ids[i]; FP.temp = FP.temp.filter(x => x.id !== ids[i]);
    }
    LS.set('rbtemp', FP.temp); changed(); closeAll(); showOnShelf(row, ids[0]);
    for (const id of ids) await trueLine(id);
    toast(FP.on ? 'It is on the shelf.' : 'It is on the front page, on the shelf \u201c' + FP.row(row).head + '\u201d.', 3500);
  }

  // ---------- books put somewhere by hand: there, the library shows them ----------
  const spots = new Map();
  const planted = () => FP.own.filter(o => o.place && !FP.hidden(o.id));
  function spotOf(o) { const k = o.id + JSON.stringify(o.place.r); let p = spots.get(k); if (!p) { p = resolveRecipe(o.place.r); p.catch(() => spots.delete(k)); spots.set(k, p); } return p; }
  async function plantedAt(c) {
    for (const o of planted()) { const p = o.place; if (p.side !== c.side || p.shelf !== c.shelf || p.vol !== c.vol) continue; try { const q = await spotOf(o); if (BM.sEq(q.floor, c.floor) && BM.sEq(q.seg, c.seg)) return o; } catch (e) { } }
    return null;
  }
  const openWas = openBookAt;   // books.js: every way of taking a book from a shelf goes through here
  openBookAt = async function (c, opt) {
    opt = opt || {}; if (!opt.content && planted().length) try { const o = await plantedAt(c); if (o) { const B = await FP.book(o.id, ''); opt = Object.assign({}, opt, { content: strBytes(B.str) }); } } catch (e) { logError('Your book at this place could not be opened: ' + e.message); }
    return openWas(c, opt);
  };
  const shelfWas = openShelf;   // and in the close-up of its shelf, its spine shows how its own text begins
  openShelf = function (c, slot) {
    shelfWas(c, slot);
    for (const o of planted()) { const p = o.place; if (p.side !== c.side || p.shelf !== c.shelf) continue; Promise.all([spotOf(o), FP.book(o.id, '')]).then(([q, B]) => { if (shelfAt !== c || !BM.sEq(q.floor, c.floor) || !BM.sEq(q.seg, c.seg)) return; const put = () => { if (shelfAt !== c) return; peekDone.add(p.vol); const el = $('pk' + p.vol); if (el) el.textContent = BM.textStart(B.str.slice(0, BM.PAGE), 22); }; put(); setTimeout(put, 700); }).catch(() => { }); }
  };

  // ---------- save as a file ----------
  // the number of the book (numbers.js), short: its first and last digits
  async function numberLine(c) {
    if (typeof bookNum !== 'function') return null;
    try { const n = await bookNum(c); return 'Book number ' + n.text + ' (' + BM.fmtInt(n.digits) + ' digits)'; } catch (e) { return null; }
  }
  const langOf = src => /[\u00f0\u00fe\u00d0\u00de]/.test(src) ? 'is' : (src.match(/\b(und|der|das|nicht|ist|ein|ich)\b/g) || []).length > 3 && !/\b(the|and)\b/i.test(src.slice(0, 4000)) ? 'de' : 'en';
  function textChapters(B) { // the text as the reading view has it: real letters, headings, verses
    const F = flowMake(B), lang = B.lang || '', out = [], starts = new Set(F.sec.length > 1 ? F.sec.map(s => s.b0) : []); let cur = null;
    F.blocks.forEach((b, i) => {
      const next = F.blocks[i + 1]; if (b.toc || b.k === 'h' && next && next.toc) return;   // every file has contents of its own
      const t = typo(b.t, '', lang), head = b.k === 'h', sec = starts.has(i), anchors = (F.marks.get(i) || []).map(q => q.p + 1); if (sec && !anchors.includes(b.p + 1)) anchors.push(b.p + 1);
      if (!cur || head || sec) out.push(cur = { title: head ? t.replace(/\n/g, ' ') + (sec && F.sec.length > 1 ? ' (page ' + (b.p + 1) + ')' : '') : sec ? 'Page ' + (b.p + 1) : null, blocks: [] });
      cur.blocks.push({ k: b.k, t, anchors, links: pageRefs(t, B).map(r => ({ s: r.s, e: r.e, p: r.p + 1 })) });
    });
    if (out.length > 1 && !out[0].title) out[0].title = B.title; return out;
  }
  function pageChapters(line) { // all 410 pages, letter for letter
    const out = []; for (let p = 0; p < BM.PAGES; p++) { if (p % 10 === 0) out.push({ title: 'Pages ' + (p + 1) + ' to ' + Math.min(p + 10, BM.PAGES), blocks: [] }); const L = []; for (let l = 0; l < BM.LINES; l++) L.push(line(p * BM.PAGE + l * BM.COLS)); out[out.length - 1].blocks.push({ k: 'pg', page: p + 1, t: L.join('\n') }); } return out;
  }
  async function fromItem(id, lang) { // a book of the front page -> { id, title, by, lang, B | str | content, c }
    const it = FP.item(id); if (!it) throw new Error('this book is no longer on its shelf');
    if (it.code || it.find) { const ref = await refFor(it); if (ref.w && FP.item(ref.w[0])) return fromItem(ref.w[0], ref.w[1]); const c = await refCoords(ref), r = await call('open', { c: { side: c.side, shelf: c.shelf, vol: c.vol, floor: plain(c.floor), seg: plain(c.seg) } }); return { id, title: it.slip, content: r.content, c }; }
    if (it.make) return { id, title: it.ed[0].title, str: it.make(), c: await frontCoords(id) };
    const e = FP.ed(it, lang), B = await FP.book(id, e.lang); return { id: id + (B.lang ? '-' + B.lang : ''), title: B.title, by: B.by, lang: B.lang, B, str: B.str, c: await frontCoords(id, e.lang) };
  }
  async function fromBook(b) { // the book that is open in the reader
    let c = b.c; if (!c && b.where) c = await b.where.catch(() => null);
    if (b.fb) return { id: b.fb.id, title: b.fb.title, by: b.fb.by, lang: b.fb.lang, B: b.fb, str: b.fb.str, c };
    const words = b.runs.length ? SCRIPTS.head(BM.textOf(b.content, b.runs[0][0], Math.min(b.runs[0][1], b.runs[0][0] + 40))).replace(/\s+/g, ' ').trim() : '';
    return { id: 'book' + (c ? '-s' + (c.shelf + 1) + '-b' + (c.vol + 1) : ''), title: b.name || words || (c ? 'Shelf ' + (c.shelf + 1) + ', book ' + (c.vol + 1) : 'A book of the library'), content: b.content, c };
  }
  async function docFor(s, what) {
    const head = ['Library of Babel']; if (s.c) { head.push('Floor ' + numShort(s.c.floor) + ', segment ' + numShort(s.c.seg) + ', ' + sideName(s.c.side).toLowerCase(), 'Shelf ' + (s.c.shelf + 1) + ', book ' + BM.fmtInt(s.c.vol + 1)); const n = await numberLine(s.c); if (n) head.push(n); }
    if (s.B && s.B.ed.credit) head.push(s.B.ed.credit);
    const chapters = what === 'text' && s.B ? textChapters(s.B) : pageChapters(s.content ? a => BM.textOf(s.content, a, a + BM.COLS) : a => s.str.substr(a, BM.COLS));
    return { id: s.id, title: s.title, by: s.by || '', lang: s.lang || (s.B ? langOf(s.B.src) : 'en'), head, chapters };
  }
  let SV = null;   // { get, what, source, turn }
  const dl = window.claude && typeof window.claude.use === 'function' ? Promise.resolve(window.claude.use('downloads')).catch(() => null) : null;   // inside the Claude app, files go out through it
  function saveSheet(get, title, hasText) {
    SV = { get, what: hasText ? 'text' : 'pages', source: null, turn: 0 }; $('svTitle').textContent = title; $('svWhat').classList.toggle('hidden', !hasText); whatShow(); outClear(); $('svMsg').textContent = 'Choose a kind of file.'; openSheet('saveSheet'); $('saveSheet').querySelector('.sh-body').scrollTop = 0;
  }
  const whatShow = () => $('svWhat').querySelectorAll('[data-w]').forEach(b => { const on = b.dataset.w === SV.what; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  const outClear = () => { const a = $('svOut').querySelector('a[href]'); if (a) URL.revokeObjectURL(a.href); $('svOut').innerHTML = ''; };
  $('svWhat').onclick = e => { const b = e.target.closest('[data-w]'); if (!b) return; SV.what = b.dataset.w; SV.turn++; whatShow(); outClear(); $('svMsg').textContent = 'Choose a kind of file.'; };
  $('svForms').onclick = async e => {
    const b = e.target.closest('[data-f]'); if (!b) return; const S = SV, turn = ++S.turn, what = S.what; let fmt = b.dataset.f; outClear(); $('svMsg').textContent = 'Making the file\u2026'; await tick();
    try {
      if (!S.source) { S.source = S.get(); S.source.catch(() => { S.source = null; }); }
      const doc = await docFor(await S.source, what); let bytes = await BookFile.make(fmt, doc), name = BookFile.name(doc.title, fmt), note = '';
      const cap = dl ? await Promise.race([dl, new Promise(r => setTimeout(r, 2000, null))]) : null;
      if (turn !== S.turn || S !== SV) return;
      if (cap && fmt === 'mobi') { bytes = await BookFile.zip([{ name, data: bytes }]); name += '.zip'; fmt = 'zip'; note = 'This app cannot save .mobi files, so it is inside a zip.'; }
      const size = bytes.length < 1048576 ? Math.max(1, Math.round(bytes.length / 1024)) + ' KB' : (bytes.length / 1048576).toFixed(1) + ' MB', blob = new Blob([bytes], { type: BookFile.MIME[fmt] });
      $('svMsg').textContent = note || (window.claude && !cap ? 'If nothing is saved, this app cannot save files. Open the page in Chrome.' : 'Ready.');
      const a = document.createElement('a'); a.className = 'save'; a.textContent = 'Save ' + name + ' (' + size + ')';
      if (cap) { a.href = '#'; a.setAttribute('role', 'button'); a.onclick = async ev => { ev.preventDefault(); try { await cap.save({ filename: name, data: blob }); $('svMsg').textContent = 'Saved.'; } catch (err) { $('svMsg').textContent = err && err.code === 'declined' ? 'Not saved.' : err && err.code === 'rate_limited' ? 'One moment, then tap it again.' : 'This app could not save it (' + (err && (err.code || err.message) || 'unknown') + '). Open the page in Chrome.'; } }; }
      else { a.href = URL.createObjectURL(blob); a.download = name; a.addEventListener('click', () => { $('svMsg').textContent = 'Look in your downloads.'; }); }
      $('svOut').appendChild(a); a.scrollIntoView({ block: 'nearest' });
    } catch (err) { if (turn === S.turn) $('svMsg').textContent = 'The file could not be made: ' + err.message; }
  };
  function save(id) {
    const it = FP.item(id); if (!it) return; saveSheet(() => fromItem(id), titleOf(it), /^(book|life|own)$/.test(it.kind) || !!(it.find && it.find.ref.w));
  }
  const mSave = document.createElement('button'); mSave.type = 'button'; mSave.id = 'mSave'; mSave.innerHTML = '<b>Save as a file</b><span>EPUB, MOBI, PDF, text or web page.</span>'; $('rMore').querySelector('.sh-body').appendChild(mSave);
  mSave.onclick = () => { const b = st.book; if (!b) return; const title = $('rTitle').textContent; goBack(); saveSheet(() => fromBook(b), title, !!b.fb); };

  /*@dev*/
  // the site author's builds: every book of the front page can be changed, and what was taken off can be put back
  FP.dev = true;
  FP.after = () => {
    let b = $('fpBack'); const n = FP.lay.gone.length; if (!n) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('button'); b.type = 'button'; b.id = 'fpBack'; $('fpRows').after(b); b.onclick = async () => { const names = FP.lay.gone.map(id => FP.item(id)).filter(Boolean).map(titleOf); if (!await ask({ head: 'Put them back?', text: names.join(', '), yes: 'Put them back' })) return; await loaded; FP.lay.gone = []; changed(); FP.draw(); }; }
    b.textContent = 'Put back removed books (' + n + ')';
  };
  /*@/dev*/

  function act(what, id) {
    if (what === 'paste') add(false); else if (what === 'file') add(true); else if (what === 'save') save(id); else if (what === 'edit' || what === 'rename') edit(id); else if (what === 'move') move(id); else if (what === 'place') changePlace(id); else if (what === 'remove') remove(id);
  }
  if (FP.on) FP.draw();   // the links on the card that only now lead somewhere
  return { act, addFind, addReal, loaded, plantedAt, docFor, fromItem, fromBook, changed, showOnShelf };
})();
/*@dev*/ window.BabelMyB = Object.assign({ openShelf: (c, slot) => openShelf(c, slot) }, MyB); /*@/dev*/   // tests
