// =====================================================================
// Found by visitors: books that visitors send in, for everyone (the store's side: servers/share, "found by visitors").
// The row on the front page, the full list, the form "Show it to everyone", opening an entry, reporting one.
// Every text that came from somebody is put on the page as plain text (esc), never as HTML.
// Nothing here is asked for before the game is ready, and an empty or unreachable collection shows nothing.
//   BabelFound.can()      may this page send a book in now
//   BabelFound.send(x)    the form, for a book of the reader ({ c | fb, recipe, page }), a real book ({ kind: 'source', src, id, title, ... }) or a web address ({ kind: 'link' })
//   BabelFound.entries()  what is on the shelf, chosen first (the lobby's bookcase)
//   BabelFound.list(id)   the full list, at entry id
// =====================================================================
const BabelFound = (function () {
  'use strict';
  const KINDS = ['place', 'source', 'text', 'link'], SOURCES = { ia: 'Internet Archive', gutenberg: 'Project Gutenberg', wikisource: 'Wikisource' };
  const PUBLIC = 'https://vikkitor93-coder.github.io/library-of-babel/', EACH = 12, IN_ROW = 12;
  let fake = null;   // the dev card's own store, in this page
  const online = () => !!fake || shareStoreUp(), inClaude = () => BUILD.kind === 'app' && !!window.claude;
  const net = async (path, body) => {
    if (fake) return fake(path, body);
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 8000);
    try { const r = await fetch(BUILD.store.replace(/\/+$/, '') + path, { method: body === undefined ? 'GET' : 'POST', body: body === undefined ? undefined : body && JSON.stringify(body), credentials: 'omit', signal: stop.signal }); return { status: r.status, j: await r.json().catch(() => null) }; }
    finally { clearTimeout(t); }
  };
  const good = e => !!e && typeof e.id === 'string' && KINDS.includes(e.kind) && typeof e.title === 'string' && (e.kind === 'link' ? /^https?:\/\//i.test(e.url) : e.kind === 'source' ? !!SOURCES[e.src] && typeof e.sid === 'string' : typeof e.code === 'string');
  // the last list is kept on the device: it shows at once next time, and while the store cannot be reached
  let data = LS.get('found', null), asked = 0, loading = null, sel = '';
  const reported = new Set(LS.get('freported', []));
  const keys = ownKeys(L => L ? LS.set('sentBooks', L) : LS.get('sentBooks', [])), taken = new Set(), whatOf = b => b.kind === 'link' ? b.url : b.kind === 'source' ? b.src + '|' + (b.sid || b.id) : b.code;   // the keys to what one has sent in (hang.js); taken back in this visit
  const entries = () => ((online() && data && data.list) || []).filter(e => good(e) && !taken.has(e.id));
  function load(force) {
    if (!online()) { draw(); return Promise.resolve(); }
    if (loading) return loading; if (!force && Date.now() - asked < 60000) return Promise.resolve(); asked = Date.now();
    return loading = (async () => {
      try {
        const r = await net('/f'); if (!fake && (r.status === 200 && r.j || r.status === 404)) BabelRuleBoard.take(r.status === 200 ? r.j.rule : null);   // (the owner's rule board comes along)
       
        if (r.status === 404) keep(null);   // a store that does not have the collection
        else if (r.status === 200 && r.j && Array.isArray(r.j.list)) keep({ once: r.j.once || {}, list: r.j.list.filter(good) });
      } catch (e) { }   // not reached: what was kept stays
      loading = null; draw(); if (!$('fnList').classList.contains('hidden')) drawList();
    })();
  }
  const keep = d => { data = d; if (!fake) LS.set('found', d); shelve(); };
  // the lobby's shelf, when the room is there
  const shelve = () => { if (typeof LOB !== 'undefined' && LOB.B && LOB.paper) lobContents(); };
  const can = () => online() && !!data;

  // ---------- words ----------
  const who = e => (e.name ? 'Sent in by ' + e.name : e.chosen ? 'Chosen for this shelf' : 'Sent in by a visitor') + (e.day ? ', ' + e.day : '');
  const about = e => e.kind === 'source' ? [e.author, e.year, SOURCES[e.src]].filter(Boolean).join(', ') : e.kind === 'link' ? host(e.url) : e.kind === 'text' ? 'A text somebody brought' : 'A book of the library';
  const host = u => { try { return new URL(u).hostname; } catch (e) { return 'A web page'; } };
  const sourceURL = e => e.src === 'ia' ? 'https://archive.org/details/' + encodeURIComponent(e.sid) : e.src === 'gutenberg' ? 'https://www.gutenberg.org/ebooks/' + encodeURIComponent(e.sid) : 'https://' + (e.lang ? e.lang + '.' : '') + 'wikisource.org/wiki/' + encodeURIComponent(e.sid.replace(/ /g, '_'));
  const walkable = e => e.kind !== 'link';
  const btn = (what, cls, text) => `<button type="button" class="${cls}" data-fn="${what}">${text}</button>`;
  const buttons = (e, cls1, cls2) => btn('read', cls1, e.kind === 'link' ? 'Open the page' : 'Read') + (walkable(e) ? btn('walk', cls2, 'Walk to it') : '');
  const reportBtn = e => keys.find(e.id, whatOf(e)) ? btn('take', 'ln', 'Take it down') : reported.has(e.id) ? '<span class="fn-done">Reported</span>' : btn('report', 'ln', 'Report');

  // ---------- the row on the front page ----------
  function draw() {
    const rows = $('fpRows'); if (!rows) return;
    if (FP.on && FP.view === 'home' && FP.home) FP.home();   // the first screen's card comes and goes with the list
    let s = $('fnRow'), end = $('fnEnd'); const L = entries();
    // inside the Claude app the page cannot reach the store: one line says where the collection is
    const away = inClaude();
    if (!L.length && !away) { if (s) s.remove(); s = null; }
    else {
      if (!s) { s = document.createElement('section'); s.className = 'fs'; s.id = 'fnRow'; }
      rows.appendChild(s);
      if (away) s.innerHTML = `<h2>Found by visitors</h2><p>Books that visitors send in are on <a href="${esc(shareBase() || PUBLIC)}" target="_blank" rel="noopener noreferrer">the public page</a>; this app cannot reach them.</p>`;
      else {
        const first = L.slice(0, IN_ROW); if (!first.some(e => e.id === sel)) sel = first[0].id;
        const old = s.querySelector('.fs-x'), x = old ? old.scrollLeft : 0;
        s.innerHTML = '<h2 id="fnH">Found by visitors</h2><p>Somebody sent each of these in.</p><div class="fs-w"><div class="fs-x"><div class="fs-r" role="group" aria-labelledby="fnH">'
          + first.map(e => `<button type="button" class="fb${e.id === sel ? ' on' : ''}${e.chosen ? ' chosen' : ''}" data-id="${esc(e.id)}" aria-pressed="${e.id === sel}"><span class="pull"><span class="slip"><span>${esc(short(e.title))}</span></span><i class="vol"></i></span></button>`).join('')
          + '<button type="button" class="fb none" data-id=""><span class="pull"><span class="slip"><span>All of them</span></span><i class="vol"></i></span></button></div></div></div><div class="fc" aria-live="polite"></div>';
        s.querySelector('.fs-x').scrollLeft = x; s.querySelectorAll('.slip>span').forEach(FP.fit); card();
      }
    }
    if (!can()) { if (end) end.remove(); return; }
    if (!end) { end = document.createElement('div'); end.id = 'fnEnd'; end.innerHTML = '<button type="button" class="ln">Send a web address to everyone</button>'; end.firstChild.onclick = () => send({ kind: 'link' }); }
    rows.appendChild(end);
  }
  const short = t => (t.length > 44 ? t.slice(0, 42).replace(/\s+\S*$/, '') + '\u2026' : t);
  function card() {
    const e = entries().find(x => x.id === sel), box = document.querySelector('#fnRow .fc'); if (!box || !e) return;
    box.dataset.id = e.id;
    box.innerHTML = `<h3>${esc(e.title)}</h3><p class="by"><span>${esc(about(e))}</span></p>` + (e.line ? `<p class="note">${esc(e.line)}</p>` : '') + `<div class="go">${buttons(e, 'rd', 'wk')}</div><p class="meta">${e.chosen ? '<span class="fn-chosen">Chosen</span> ' : ''}${esc(who(e))}</p><div class="more">${btn('all', 'ln', 'All of them')}${reportBtn(e)}</div>`;
  }

  // ---------- the full list ----------
  let tab = 'new', shown = EACH;
  function sheet(id, label, html, small) {
    $('finder').insertAdjacentHTML('beforebegin', `<section id="${id}" class="sheet hidden" aria-label="${label}"><div class="sh-head"><button type="button" data-back class="hidden" aria-label="Back"><svg class="i"><use href="#i-back"/></svg>Back</button><h2>${label}</h2><button type="button" data-close aria-label="Close"><svg class="i"><use href="#i-close"/></svg></button></div><div class="sh-body">${html}</div></section>`);
    $(id).querySelector('[data-back]').onclick = () => goBack(); $(id).querySelector('[data-close]').onclick = () => (small ? goBack() : closeAll());
  }
  sheet('fnList', 'Found by visitors', '<div id="fnTabs" role="group" aria-label="Which"><button type="button" data-tab="new">Newest</button><button type="button" data-tab="chosen">Chosen</button></div><div id="fnItems"></div><button type="button" id="fnMore" class="wide"></button>');
  function drawList() {
    const L = entries().filter(e => tab === 'new' || e.chosen);
    $('fnTabs').querySelectorAll('button').forEach(b => { b.classList.toggle('on', b.dataset.tab === tab); b.setAttribute('aria-pressed', b.dataset.tab === tab); });
    $('fnItems').innerHTML = L.slice(0, shown).map(e => `<div class="card fn-e${e.chosen ? ' chosen' : ''}" data-id="${esc(e.id)}">${e.chosen ? '<span class="fn-chosen">Chosen</span>' : ''}<h3>${esc(e.title)}</h3><p class="small">${esc(about(e))}</p>` + (e.line ? `<p>${esc(e.line)}</p>` : '') + `<div class="row">${buttons(e, 'pri', '')}</div><p class="small fn-foot"><span>${esc(who(e))}</span>${reportBtn(e)}</p></div>`).join('')
      || `<p class="small">${tab === 'chosen' ? 'No chosen books yet.' : 'Nothing is on this shelf yet.'}</p>`;
    $('fnMore').classList.toggle('hidden', L.length <= shown); $('fnMore').textContent = 'Show ' + Math.min(EACH, L.length - shown) + ' more';
  }
  function list(id) {
    const at = entries().findIndex(e => e.id === id); tab = 'new'; shown = Math.max(EACH, Math.ceil((at + 1) / EACH) * EACH); drawList(); openSheet('fnList'); load();
    const el = at >= 0 && $('fnItems').querySelector(`[data-id="${CSS.escape(id)}"]`); if (el) el.scrollIntoView({ block: 'center' }); else $('fnList').querySelector('.sh-body').scrollTop = 0;
  }
  $('fnTabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; shown = EACH; drawList(); } };
  $('fnMore').onclick = () => { shown += EACH; drawList(); };

  // ---------- opening an entry ----------
  async function open(e, how) {
    if (e.kind === 'link') { window.open(e.url, '_blank', 'noopener,noreferrer'); return; }
    if (e.kind === 'source') {
      const ref = { kind: 'source', src: e.src, id: e.sid, title: e.title, author: e.author, year: e.year, lang: e.lang };
      if (window.BabelReal && BabelReal.open) BabelReal.open(ref, e.page > 1 ? e.page - 1 : 0, how); else window.open(sourceURL(e), '_blank', 'noopener,noreferrer'); return;
    }
    try {
      const got = BabelShare.find(e.code); if (!got) throw new Error('its code is not a share code.');
      await workerUp;
      const ref = await withWork('Finding the book\u2026', () => shareRead(got), 90000);
      if (ref.ls && ref.ls !== layoutSig()) toast('This code was made with other shelves. The book here is a different one.', 4000);
      if (ref.head) {
        const { c, b } = await withWork('Setting the book\u2026', () => shareOwn(ref), 60000);
        if (how === 'walk') standBefore(c, e.title); else showBook(b, { page: ref.page, start: true });
        return;
      }
      const [c, runs] = await withWork('Finding the book\u2026', () => sharePlace(ref), 90000);
      if (how === 'walk') standBefore(c, e.title); else await openBookAt(c, { page: ref.page || 0, recipe: ref.w ? null : c.r, runs, start: true });
    } catch (x) { if (!x.cancelled) toast('This book could not be opened: ' + x.message, 4000); }
  }
  async function report(e) {
    if (!await ask({ head: 'Report this entry?', text: 'For something that should not be here. When three visitors report it, the owner is asked to look, and it may be hidden until then.', yes: 'Report', no: 'Keep' })) return;
    let r; try { r = await net('/f/report/' + e.id, ''); } catch (x) { toast('The collection could not be reached. Try again later.', 4000); return; }
    if (r.status !== 200 && r.status !== 404) { toast(r.status === 429 ? 'That is enough reports for one day.' : 'The report was not taken. Try again later.', 4000); return; }
    reported.add(e.id); LS.set('freported', [...reported].slice(-200)); toast('Reported. Thank you.', 3000); draw(); if (!$('fnList').classList.contains('hidden')) drawList();
  }
  // one's own: off the shelf again
  let taking = false;
  async function take(e) {
    const k = keys.find(e.id, whatOf(e)); if (!k || taking || !await ask({ head: 'Take this down?', text: '\u201c' + e.title + '\u201d goes off the shelf for everyone. The book itself stays where it is.', yes: 'Take it down', no: 'Keep it' })) return;
    taking = true; let r = { status: 0 }; try { r = await net('/f/take/' + e.id, { key: k.key }); } catch (x) { } taking = false;
    if (r.status !== 200) { toast(r.status === 403 ? 'The collection does not find this as yours. If you sent it in just now, wait a minute and try again.' : r.status === 429 ? 'That is enough for now. Try again in an hour.' : r.status ? 'It could not be taken down just now. Try again later.' : 'The collection could not be reached. Try again later.', 5000); return; }
    keys.drop(k.id); taken.add(e.id); const sent = LS.get('sent', {}); for (const x in sent) if (sent[x] && sent[x].id === e.id) delete sent[x]; LS.set('sent', sent);
    toast('It is off the shelf. Others may see it for a minute more.', 4000); shelve(); draw(); if (FP.on) FP.draw(); if (!$('fnList').classList.contains('hidden')) drawList();
  }
  function tap(e) {
    const b = e.target.closest('button'); if (!b) return; const box = b.closest('[data-id]'), it = box && entries().find(x => x.id === box.dataset.id);
    if (b.classList.contains('fb')) { if (!b.dataset.id) { list(); return; } sel = b.dataset.id; document.querySelectorAll('#fnRow .fb').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); card(); return; }
    const what = b.dataset.fn; if (what === 'all') list(it && it.id); else if (!it) return; else if (what === 'report') report(it); else if (what === 'take') take(it); else if (what) open(it, what);
  }
  $('fpRows').addEventListener('click', e => { if (e.target.closest('#fnRow')) tap(e); });
  $('fnItems').addEventListener('click', tap);

  // ---------- "Show it to everyone" ----------
  sheet('fnSend', 'Show it to everyone', '<div id="fnForm"><p id="fnWhat"></p><label class="f" id="fnUrlL">Web address<input id="fnUrl" type="url" maxlength="300" autocomplete="off" placeholder="https://"></label><label class="f">Title<input id="fnTitle" maxlength="80" autocomplete="off"></label><label class="f">One line on why it is worth a look<textarea id="fnLine" rows="3" maxlength="200"></textarea></label><label class="f">Your name (may be left empty)<input id="fnName" maxlength="24" autocomplete="off"></label><label class="f" id="fnPageL">It opens at page<input id="fnPage" type="number" inputmode="numeric" min="1" max="410"></label><p id="fnAll"><b>Everyone will see it.</b> <span></span></p><button type="button" class="pri wide" id="fnGo">Show it to everyone</button></div><p id="fnMsg" role="status"></p><button type="button" class="pri wide hidden" id="fnSee">See it there</button>', true);
  let draft = null, busy = false;
  const titleOf = b => b.name || b.fb && b.fb.title || (b.runs && b.runs.length ? SCRIPTS.head(BM.textOf(b.content, b.runs[0][0], Math.min(b.runs[0][1], b.runs[0][0] + 60))).replace(/\s+/g, ' ').trim() : '') || (b.c ? 'Book ' + BM.fmtInt(b.c.vol + 1) : 'A book');
  async function send(x) {
    if (!can()) { toast(inClaude() ? 'Books can be sent in from the public page only.' : 'The collection cannot be reached now.', 4000); return; }
    const kind = x.kind === 'link' || x.kind === 'source' ? x.kind : 'book';
    let d = { kind, x }, title = '', page = 0, words = false;
    if (kind === 'book') {
      // words somebody typed wait for the owner; the store decides this for itself, here it is only said beforehand
      const r = x.recipe || x.c && x.c.r, k = r && r.b && r.b.k, own = x.fb && /^own/.test(x.fb.id) || !!x.sent; words = own || k === 'f' || k === 'd';
      title = titleOf(x); page = (x.page | 0) + 1; d.own = own; d.words = words;
    } else if (kind === 'source') { title = x.title || ''; page = x.page | 0; }
    draft = d;
    $('fnForm').classList.remove('hidden'); $('fnSee').classList.add('hidden'); $('fnMsg').textContent = ''; $('fnGo').disabled = false;
    $('fnUrlL').classList.toggle('hidden', kind !== 'link'); $('fnPageL').classList.toggle('hidden', kind !== 'book');
    $('fnWhat').textContent = kind === 'link' ? 'A web page that others might like.' : kind === 'source' ? [x.author, x.year, SOURCES[x.src]].filter(Boolean).join(', ') : d.own ? 'All of this text is put online, so that others can read it.' : '';
    $('fnUrl').value = ''; $('fnTitle').value = [...title].slice(0, 80).join(''); $('fnLine').value = ''; $('fnName').value = LS.get('fname', '') || LS.get('who', ''); seeAll(kind === 'book' && d.own && x.fb ? x.fb.id : ''); $('fnPage').value = page || 1; d.page = page;
    // (a Wikisource page named with ":" goes by the switch of links as well)
    const by = kind === 'link' ? ['link'] : words ? ['text'] : kind === 'source' ? ['source'].concat(String(x.id).includes(':') ? ['link'] : []) : ['place'], wait = by.some(k => data.once && data.once[k] === false);
    $('fnAll').querySelector('span').textContent = 'The title, your line, your name and the ' + (kind === 'link' ? 'address' : 'book') + '. Put nothing private in them. For friends only, use Share a collection.' + (wait ? ' This one waits for a look first.' : '');
    openSheet('fnSend'); $('fnSend').querySelector('.sh-body').scrollTop = 0;
  }
  // a book of one's own goes in as all of its text: every letter of it can be looked at first
  async function seeAll(id) {
    let box = $('fnSeeText'); if (!box) { $('fnWhat').insertAdjacentHTML('afterend', '<details id="fnSeeText"><summary>See the text that will be sent</summary><textarea readonly rows="8" style="width:100%"></textarea></details>'); box = $('fnSeeText'); }
    box.open = false; box.classList.add('hidden'); const out = box.querySelector('textarea'); out.value = '';
    if (!id) return; try { out.value = await FP.ownText(id); box.classList.remove('hidden'); } catch (e) { }
  }
  const WHY = { slow_down: 'That is enough sending for now. Five a day are taken.', full: 'The shelf takes no more for now. Try again another day.', title: 'The title was not taken. Web addresses are not taken in titles, lines or names.', line: 'Your line was not taken. Web addresses are not taken in titles, lines or names.', name: 'The name was not taken. Web addresses are not taken in titles, lines or names.', url: 'That web address was not taken. It has to begin with https:// or http://.' };
  async function submit() {
    if (busy || !draft) return; const d = draft, x = d.x, say = t => { $('fnMsg').textContent = t; };
    const title = $('fnTitle').value.trim(), line = $('fnLine').value.replace(/\s+/g, ' ').trim(), name = $('fnName').value.trim(), url = $('fnUrl').value.trim();
    if (d.kind === 'link' && !url) { say('The web address is missing.'); $('fnUrl').focus(); return; }
    if (!title) { say('It needs a title.'); $('fnTitle').focus(); return; }
    busy = true; $('fnGo').disabled = true; say('Sending\u2026');
    try {
      const body = { title, line, name };
      if (d.kind === 'link') Object.assign(body, { kind: 'link', url });
      else if (d.kind === 'source') Object.assign(body, { kind: 'source', src: x.src, id: String(x.id), author: x.author || '', year: x.year || '', lang: x.lang || '', page: d.page });
      else {
        const page = Math.max(1, Math.min(BM.PAGES, Math.round(+$('fnPage').value) || 1)), at = Object.create(x); at.page = page - 1;
        const p = await sharePlan(at);
        Object.assign(body, { kind: p.own || p.found || d.words ? 'text' : 'place', page, code: p.code || await shareStore(p) });
      }
      const k = keys.begin(whatOf(body)); let r = await net('/f', Object.assign({ key: k.key }, body)), old = false;
      if (r.status === 400 && r.j && r.j.error === 'bad_data') { old = true; r = await net('/f', body); }   // an older store: no keys there
      const j = r.j || {}; if (r.status === 200) { keys.end(k, j.id, !old && j.mine); taken.delete(j.id); } else if (old || r.status < 500 && r.status !== 429) keys.undo(k);
      if (r.status !== 200) say(WHY[j.field] || WHY[j.error] || (r.status === 404 ? 'The collection is not there yet.' : 'It was not taken. Try again later.'));
      else {
        LS.set('fname', name); if (window.BabelProfile) BabelProfile.sent(d.kind === 'source' ? x.src + '|' + x.id : d.own && x.fb ? x.fb.id : x.key || '', j); draft = null; $('fnForm').classList.add('hidden');
        if (j.status === 'shown' && !j.again) recEvent('use', 'shown');
        if (j.status === 'shown') await load(true);   // so that the list and the row hold it already
        say(j.status === 'shown' ? (j.again ? 'It is on the shelf already.' : 'It is on the shelf.') : (j.again ? 'It was sent in before, and waits for a look.' : 'It waits for a look first.'));
        if (j.status === 'shown') { $('fnSee').classList.remove('hidden'); $('fnSee').onclick = () => { goBack(); list(j.id); }; }
      }
    } catch (e) { say(e.why || (e.store ? e.message : 'The collection could not be reached. Try again later.')); }
    busy = false; $('fnGo').disabled = false;
  }
  $('fnGo').onclick = submit;

  // ---------- from where a book is in hand ----------
  // the reader's "More"
  $('mPut').insertAdjacentHTML('afterend', '<button type="button" id="mShow" class="hidden"><b>Show it to everyone</b><span>Public: it goes on \u201cFound by visitors\u201d.</span></button>');
  // a real book that was fetched (realbooks.js, 'ownrb...') goes in as what it is, its source, never as its whole text; one from a pasted link has no source to name
  const realRef = id => LS.get('rbref', {})[id] || null, isReal = id => /^ownrb/.test(id);
  $('rMoreB').addEventListener('click', () => { const id = st.book && st.book.fb && st.book.fb.id; $('mShow').classList.toggle('hidden', !can() || !!id && (!/^own/.test(id) || FP.given(id) || isReal(id) && !realRef(id))); });   // the books of the front page are there for everybody already
  $('mShow').onclick = () => { const b = st.book; if (!b) return; const at = Object.create(b), r = b.fb && realRef(b.fb.id); at.page = readerPage(b); goBack(); send(r ? Object.assign({ page: at.page + 1 }, r) : at); };
  // under each result of the real books
  document.addEventListener('rbdraw', () => { if (can()) document.querySelectorAll('#rbOut .rbshow').forEach(box => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'wide fn-show'; b.textContent = 'Show it to everyone';
    b.onclick = () => send(JSON.parse(box.dataset.entry)); box.replaceChildren(b);
  }); });
  // a found passage
  function finder(box) {
    if (!can() || !lastFind) return; const found = lastFind;
    box.querySelectorAll('.card.vol').forEach((card, k) => {
      const v = found.vols[k], b = document.createElement('button'); if (!v) return; b.type = 'button'; b.className = 'wide fn-show'; b.textContent = 'Show it to everyone';
      b.onclick = () => send({ c: v.coords, recipe: found.recipeFor(k), page: Math.floor(v.runs[0][0] / BM.PAGE), runs: v.runs, name: found.text.replace(/\s+/g, ' ').trim().slice(0, 60) });
      card.appendChild(b);
    });
  }
  // a book the reader put on his own front page
  async function front(id) {
    const it = FP.item(id); if (!it || FP.given(id)) return; const f = it.find, w = f && f.ref && f.ref.w, own = /^own/.test(w ? w[0] : id) ? (w ? w[0] : id) : '';
    try {
      if (own && isReal(own)) { const r = realRef(own); if (r) send(Object.assign({ page: f && f.ref.page ? f.ref.page + 1 : 0 }, r)); else toast('A book from a pasted link can be sent in as its web address.', 4000); return; }
      if (own) { const o = FP.item(own), lang = FP.ed(o).lang; send({ fb: { id: own, lang, title: it.slip }, recipe: frontRecipe(own, lang), page: f && f.ref.page || 0, c: null, runs: [] }); return; }   // (kept as sent under the text's own id)
      const c = await withWork('Finding its place\u2026', () => frontCoords(id), 20000);
      send({ c, recipe: c.r, page: f && f.ref.page || 0, runs: [], name: it.slip, key: id });
    } catch (e) { if (!e.cancelled) toast('Its place could not be found: ' + e.message, 4000); }
  }

  document.head.insertAdjacentHTML('beforeend', '<style>'
    + '#fnRow .fb.chosen .slip{background-color:#f6e3ae}#fnRow>p a{color:#f4ecdb}.fn-chosen{display:inline-block;padding:0 7px;border-radius:3px;background:var(--ox);color:var(--ivory);font-size:13px;letter-spacing:.04em}'
    + '#fnEnd{padding:2px var(--pad) 10px;background:var(--night)}#fnRow .fn-done,#fnItems .fn-done{font:400 14px/44px var(--cond);color:inherit;opacity:.7}'
    + '#fnTabs{display:flex;gap:8px;margin:0 0 12px}#fnTabs button{flex:1}#fnItems .fn-e{margin:0 0 12px;overflow-wrap:anywhere}#fnItems .fn-e.chosen{border-left:3px solid var(--ox)}#fnItems h3{margin:2px 0;font:500 20px/1.25 var(--cond)}#fnItems p{margin:6px 0}#fnItems .row button{flex:1}'
    + '.fn-foot{display:flex;justify-content:space-between;align-items:center;gap:10px}.fn-foot button{flex:none}.fn-show{margin-top:8px;width:100%;min-height:46px}'
    + '#fnForm label.f{display:block;margin:10px 0}#fnAll b{font-weight:500}#fnMsg{font:500 17px/1.35 var(--cond)}#fnSend .wide,#fnList .wide{display:block;width:100%;min-height:48px}</style>');

  // the row can be made while the books page is not up: its slips are fitted when it is drawn
  FP.after = (old => () => { if (old) old(); if (FP.view === 'books') document.querySelectorAll('#fnRow .slip>span').forEach(FP.fit); })(FP.after);

  // asked for only when the game is ready, and again when the front page comes back
  (function ready() { if (!FP.ready) { setTimeout(ready, 250); return; } draw(); if (FP.on) FP.draw(); setTimeout(async () => { const had = can(); await load(true); if (had !== can() && FP.on) FP.draw(); }, 600); })();
  $('bFront').addEventListener('click', () => load());

  /*@dev*/
  // Dev tools: a made-up collection that lives in this page. Nothing is sent to the real one
  {
    const real = { data: null };
    const samples = () => {
      const out = [], day = '2026-01-0';
      for (let i = 0; i < 12; i++) {
        const base = { line: i % 3 ? 'A made-up line about why it is worth a look, number ' + (i + 1) + '.' : 'x'.repeat(8) + ' a very long made-up line that goes on and on, to show how the card takes two hundred letters without breaking apart, <b>and tags stay text</b>.', name: i % 4 ? 'Dev ' + i : '', page: i + 1, day: day + (i % 9 + 1), chosen: i < 2, pinned: false };
        out.push(Object.assign({ id: 'DEVPLACE' + i, kind: 'place', title: 'A made-up place ' + (i + 1), code: BabelShare.encode({ r: { b: { k: 'r', sd: i + 1 }, df: 0, ds: 0 }, side: i % 2, shelf: i % 8, vol: i * 31, page: i }, layoutSig()) }, base));
        out.push(Object.assign({ id: 'DEVSOURC' + i, kind: 'source', title: 'A made-up real book ' + (i + 1), src: ['ia', 'gutenberg', 'wikisource'][i % 3], sid: String(100 + i), author: 'Somebody', year: '1900', lang: 'en' }, base));
        out.push(Object.assign({ id: 'DEVTEXTT' + i, kind: 'text', title: 'A made-up text ' + (i + 1), code: BabelShare.encode({ r: { b: { k: 'f', t: 'made up words number ' + i, st: 0, md: 'unbroken', fl: 'blank', sd: 0, v: 0 }, df: 0, ds: 0 }, own: true, page: 0 }, layoutSig()) }, base));
        out.push(Object.assign({ id: 'DEVLINKK' + i, kind: 'link', title: 'A made-up web address ' + (i + 1), url: 'https://example.com/' + i }, base));
      }
      return out.sort((a, b) => b.chosen - a.chosen);
    };
    function use(mode) {
      let L = mode === 'empty' ? [] : samples(); const hidden = new Set();
      if (!fake) real.data = data;
      fake = async (path, body) => {
        if (mode === 'down') throw new Error('down');
        if (path === '/f' && body === undefined) return { status: 200, j: { once: { place: mode !== 'waiting', source: mode !== 'waiting', text: false, link: false }, list: L.filter(e => !hidden.has(e.id)) } };
        if (path.startsWith('/f/take/')) { hidden.add(path.slice(8)); return { status: 200, j: { ok: true } }; }
        if (path.startsWith('/f/report/')) { if (mode === 'reported') hidden.add(path.slice(10)); return { status: 200, j: { ok: true } }; }
        const waits = mode === 'waiting' || body.kind === 'text' || body.kind === 'link', id = 'DEVSENT' + L.length;
        if (!waits) L = [Object.assign({ id, day: '2026-01-01', chosen: false, sid: body.id }, body, { id })].concat(L);
        return { status: 200, j: { id, status: waits ? 'waiting' : 'shown', mine: true } };
      };
      data = mode === 'down' ? null : { once: {}, list: [] }; reported.clear(); asked = 0; sel = ''; shelve();
      load(true).then(() => { if (FP.on) FP.draw(); toast('Found by visitors: ' + mode + ' (made up, in this page only).', 3500); });
    }
    const off = () => { if (!fake) return; fake = null; data = real.data; asked = 0; shelve(); load(true).then(() => { if (FP.on) FP.draw(); }); };
    const body = $('dev') && $('dev').querySelector('.sh-body');
    if (body) {
      const c = document.createElement('div'); c.className = 'card'; c.id = 'dFound';
      c.innerHTML = '<b>Found by visitors</b><div class="row">' + [['samples', '12 of every kind'], ['empty', 'Empty'], ['down', 'Server down'], ['reported', 'Report hides at once'], ['waiting', 'Everything waits'], ['off', 'The real one']].map(m => `<button type="button" data-m="${m[0]}">${m[1]}</button>`).join('') + '<button type="button" data-m="list">Open the list</button></div><p class="small">A collection in this page only. Nothing is sent to the real one.</p>';
      body.appendChild(c);
      c.onclick = e => { const m = e.target.closest('[data-m]'); if (!m) return; if (m.dataset.m === 'off') off(); else if (m.dataset.m === 'list') list(); else use(m.dataset.m); };
    }
  }
  /*@/dev*/
  return { can, send, entries, list, open, finder, front, load };
})();
window.BabelFound = BabelFound;
