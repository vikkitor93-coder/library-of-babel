// =====================================================================
// A collection of books, inside the library (the format, the link and the screen that shows one: coll.js).
// Giving: the sheet "Share a collection". Receiving: the books on a shelf of their own ("Just look": read without keeping), and "Remove this shelf".
// What is given: the chosen books (title, author, line, text), and if asked for, finds, bookmarks and painted pictures. Never settings, Your Life,
// the last place, notes, other players, or anything that points at a book that was not chosen. Books that were received are never given on.
// =====================================================================
{
  const C = BabelColl, F = BabelFile, h = C.h, FULL = 'This device has no room for it. Nothing was changed.';
  const rnd = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => x.toString(16).padStart(2, '0')).join('');
  let testFull = false, fakeStore = null;
  const store = () => fakeStore || (shareStoreUp() ? BabelShare.store : null);
  const mineBooks = () => FP.own.filter(o => !o.from && !FP.pub.has(o.id));
  const givenShelf = r => (FP.lay.shelves.find(s => s.id === r) || {}).given;

  // ---------- giving ----------
  const sheet = document.createElement('section'); sheet.id = 'collShare'; sheet.className = 'sheet hidden'; sheet.setAttribute('aria-label', 'Share a collection');
  sheet.innerHTML = '<div class="sh-head"><h2>Share a collection</h2><button type="button" data-close aria-label="Close"><svg class="i"><use href="#i-close"/></svg></button></div><div class="sh-body">'
    + '<div class="card"><p style="margin-top:0">For friends and family.</p><p class="small">One book: <b>Share</b>, in the open book. For everyone: <b>Show it to everyone</b>.</p></div>'
    + '<div class="card"><div class="big">Which books</div><div class="row two"><button type="button" id="csAll" aria-pressed="true" class="on">All my books</button><button type="button" id="csSome" aria-pressed="false">Choose</button></div>'
    + '<div id="csPick" class="hidden"><div class="row two"><button type="button" id="csTick">All</button><button type="button" id="csNone">None</button></div><div id="csList"></div></div></div>'
    + '<div class="card"><label class="f">Name of the collection<input id="csName" maxlength="60" autocomplete="off"></label><label class="f">One line about it<input id="csLine" maxlength="200" autocomplete="off"></label><label class="f">From (may be left empty)<input id="csFrom" maxlength="40" autocomplete="off"></label></div>'
    + '<div class="card"><label class="chk"><input type="checkbox" id="csMarks"> <span id="csMarksT"></span></label><label class="chk"><input type="checkbox" id="csPics"> <span id="csPicsT"></span></label><p id="csSum"></p><p class="small">Nobody else sees it. Never in it: your settings, Your Life, where you are, your notes, other players here, or anything about books you left out.</p></div>'
    + '<div class="card"><div class="big">Save as a file</div><label class="chk"><input type="checkbox" id="csLock"> Lock it with a password</label><div id="csPwBox" class="hidden"><label class="f">Password<input type="password" id="csPw" autocomplete="new-password"></label><label class="f">The same again<input type="password" id="csPw2" autocomplete="new-password"></label><p class="small"><b>A forgotten password cannot be recovered.</b></p></div><button type="button" class="wide pri" id="csFile">Make the file</button><div id="csOut"></div></div>'
    + '<div class="card"><div class="big">Make a private link</div><p class="small" style="margin-top:0">Only somebody with this link can open it. We cannot read it. A link cannot be taken back yet, and whoever has it can pass it on.</p><button type="button" class="wide pri" id="csLink">Make a private link</button><p class="small" id="csNoLink"></p><div id="csLinkOut"></div></div>'
    + '<div id="csWork" class="card hidden" role="status"><p id="csDoing"></p><progress id="csProg" max="1" value="0" style="width:100%"></progress><button type="button" id="csStop">Cancel</button></div><p id="csMsg" role="status"></p></div>';
  $('finder').before(sheet); sheet.querySelector('[data-close]').onclick = () => goBack();
  document.head.insertAdjacentHTML('beforeend', '<style>#collShare label.f{display:block;margin:8px 0}#collShare input:not([type=checkbox]){width:100%}#collShare .wide{display:block;width:100%;min-height:48px;margin-top:9px}#collShare label.chk{display:flex;align-items:center;gap:8px;min-height:44px;margin:0}#collShare a.save{display:block;margin-top:9px}'
    + '#csList label.chk{overflow-wrap:anywhere;font:400 16px/1.3 var(--cond)}#csList label.head{font-weight:500;margin-top:8px}#csList label.one{padding-left:22px}#csMsg{font:500 17px/1.35 var(--cond)}#csMsg:empty,#csNoLink:empty{display:none}'
    + '#collShare button.pri{background:linear-gradient(180deg,rgba(255,255,255,.22),rgba(255,255,255,.04) 30%,rgba(0,0,0,.16)),#8f5145;border-color:#6b3930;color:#fdf6e6}'
    + '#fpColl,.fs .clGone{display:block;margin:0;padding:10px var(--pad);background:var(--night);text-align:left}#loading #fpColl button,#loading .clGone button{min-height:48px;padding:0 16px;border:1.5px solid #8d867a;border-radius:4px;background:rgba(12,14,21,.72);color:#f4ecd8;font:400 16px/1.2 var(--cond)}#fpColl span{display:inline-block;margin-left:10px;color:#cbc1ab;font:400 14px/1.3 var(--cond)}</style>');

  let all = true; const picked = new Set(), sizes = new Map();
  const chosen = () => mineBooks().filter(o => all || picked.has(o.id));
  const say = t => { $('csMsg').textContent = t; if (t) $('csMsg').scrollIntoView({ block: 'nearest' }); };
  // what else can go along, with the books that are chosen: what points at one that is not chosen stays here
  function extras(books, marks, pics, key) {
    const ids = new Map(books.map(o => [o.id, ':' + (key ? key(o.id) : 'aaaaaaaa')])), own = id => ids.get(id) || null, out = { finds: [], marks: [], pics: [] };
    const tryIt = (fn, v) => { try { return fn(v, own); } catch (e) { return null; } };
    out.finds = FP.finds.filter(f => !f.from).map(f => tryIt(C.find, f)).filter(Boolean).slice(0, C.LIMIT.finds); out.marks = (LS.get('bm', []) || []).filter(b => b && !b.from).map(b => tryIt(C.mark, b)).filter(Boolean).slice(0, C.LIMIT.marks);
    out.pics = (LS.get('hung', []) || []).filter(x => x && !x.from && x.preview).slice(0, C.LIMIT.pics);
    return out;
  }
  function drawList() {
    const books = mineBooks(), ids = new Set(books.map(o => o.id)), rows = FP.rowList().map(r => [r, FP.items(r).filter(b => ids.has(b.id))]).filter(x => x[1].length);
    const box = (label, on, cls, set) => { const i = h('input', { type: 'checkbox' }); i.checked = on; i.onchange = () => { set(i.checked); drawList(); sum(); }; return h('label', { class: 'chk ' + cls }, i, h('span', null, label)); };
    $('csList').replaceChildren(...rows.flatMap(([r, L]) => [box(FP.row(r).head, L.every(b => picked.has(b.id)), 'head', v => L.forEach(b => v ? picked.add(b.id) : picked.delete(b.id))),
      ...L.map(b => box(FP.ed(b).title, picked.has(b.id), 'one', v => v ? picked.add(b.id) : picked.delete(b.id)))]));
  }
  let turn = 0;
  async function sum() {
    const me = ++turn, books = chosen(), x = extras(books);
    $('csMarksT').textContent = 'Also bookmarks and finds (' + (x.finds.length + x.marks.length) + ')'; $('csPicsT').textContent = 'Also pictures painted in the library (' + x.pics.length + ')';
    $('csAll').textContent = 'All my books (' + mineBooks().length + ')';
    let n = 0; for (const o of books) { if (!sizes.has(o.id + o.at)) try { sizes.set(o.id + o.at, new TextEncoder().encode(await FP.ownText(o.id)).length); } catch (e) { sizes.set(o.id + o.at, 0); } n += sizes.get(o.id + o.at); if (me !== turn) return; }
    const also = [$('csMarks').checked && x.finds.length && C.many(x.finds.length, 'find'), $('csMarks').checked && x.marks.length && C.many(x.marks.length, 'bookmark'), $('csPics').checked && x.pics.length && C.many(x.pics.length, 'picture')].filter(Boolean).join(', ');
    $('csSum').textContent = books.length ? 'In it: ' + C.many(books.length, 'book') + ', ' + C.size(n) + (also ? ', and ' + also : '') + '.' : 'No book is chosen.';
  }
  function which(a) { all = a; for (const [id, on] of [['csAll', a], ['csSome', !a]]) { $(id).classList.toggle('on', on); $(id).setAttribute('aria-pressed', on); } $('csPick').classList.toggle('hidden', a); if (!a) drawList(); sum(); }
  $('csAll').onclick = () => which(true); $('csSome').onclick = () => which(false);
  $('csTick').onclick = () => { mineBooks().forEach(o => picked.add(o.id)); drawList(); sum(); }; $('csNone').onclick = () => { picked.clear(); drawList(); sum(); };
  $('csMarks').onchange = $('csPics').onchange = () => sum();
  $('csLock').onchange = () => $('csPwBox').classList.toggle('hidden', !$('csLock').checked);
  const forget = () => { const a = $('csOut').querySelector('a[href^=blob]'); if (a) URL.revokeObjectURL(a.href); $('csOut').innerHTML = ''; $('csLinkOut').innerHTML = ''; say(''); };
  $('collShare').addEventListener('input', forget);
  async function share() {
    await MyB.loaded; openSheet('collShare'); $('collShare').querySelector('.sh-body').scrollTop = 0; forget(); $('csPw').value = $('csPw2').value = '';
    const was = LS.get('collas', {}) || {}; $('csName').value = was.name || 'My books'; $('csLine').value = was.line || ''; $('csFrom').value = was.from != null ? was.from : String(LS.get('who', '') || '').slice(0, 40);
    for (const id of picked) if (!FP.own.some(o => o.id === id)) picked.delete(id);
    $('csMarks').checked = $('csPics').checked = false; which(all);
    const up = store(); $('csLink').disabled = !up; $('csNoLink').textContent = up ? '' : 'A link can only be made on the public page. Save it as a file here.';
  }

  async function giver(text) { let g = LS.get('giver', ''); if (!/^[0-9a-f]{32}$/.test(g)) { g = rnd(16); if (!LS.set('giver', g)) throw F.fail(FULL); } const d = await F.sha(new TextEncoder().encode(g + '|' + text)); return Array.from(d.subarray(0, 8), x => x.toString(16).padStart(2, '0')).join(''); }
  // the file: opt = { name, line, from, marks, pics }, books: the own books that go
  async function pack(books, opt, password, J) {
    if (!books.length) throw F.fail('Choose at least one book.'); if (books.length > C.LIMIT.books) throw F.fail('A collection holds at most 1,000 books. Choose fewer.');
    const name = String(opt.name || '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'My books', keys = new Map(); for (const o of books) keys.set(o.id, await giver(o.id));
    const x = extras(books, opt.marks, opt.pics, id => keys.get(id));
    const about = { kind: 'collection', cv: 1, cid: await giver('collection|' + name.toLowerCase()), name, line: String(opt.line || '').replace(/\s+/g, ' ').trim().slice(0, 200), from: String(opt.from || '').replace(/\s+/g, ' ').trim().slice(0, 40), with: { marks: !!opt.marks, pics: !!opt.pics } };
    const parts = books.map(o => ({ t: 'cbook', k: keys.get(o.id), load: async () => {
      let text; try { text = await FP.ownText(o.id); } catch (e) { throw F.fail('The text of \u201c' + o.title + '\u201d could not be read, so nothing was made.'); }
      if (text.length > C.LIMIT.text) throw F.fail('\u201c' + o.title + '\u201d is too long for a collection. Leave it out.');
      return { title: o.title.slice(0, 200), by: String(o.by || '').slice(0, 120), note: String(o.note || '').slice(0, 300), words: o.words | 0, text };
    } }));
    if (opt.marks) { x.finds.forEach((v, i) => parts.push({ t: 'cfind', k: String(i), load: () => v })); x.marks.forEach((v, i) => parts.push({ t: 'cmark', k: String(i), load: () => v })); }
    if (opt.pics) x.pics.forEach((w, i) => parts.push({ t: 'cpic', k: String(i), load: async () => {
      const e = {}; for (const k of ['title', 'painter', 'across', 'down', 'width', 'height', 'code', 'preview', 'rows', 'frames', 'shots', 'fw', 'fh']) if (w[k] != null) e[k] = w[k];
      const data = w.local ? await IDB.get('gal-' + w.id) : null; return Object.assign({ e }, data ? { data: { film: data.film, text: data.text } } : {});
    } }));
    const blob = await F.write(parts, about, password, J, 2);
    if (blob.size > C.LIMIT.file) throw F.fail('It would be larger than 100 MB. Choose fewer books.');
    return blob;
  }
  const options = () => { const o = { name: $('csName').value, line: $('csLine').value, from: $('csFrom').value, marks: $('csMarks').checked, pics: $('csPics').checked }; LS.set('collas', { name: o.name, line: o.line, from: o.from }); return o; };
  let J = null;
  async function long(doing, fn) {
    if (J) return; J = F.job(); const me = J; $('csDoing').textContent = doing; $('csProg').value = 0; $('csWork').classList.remove('hidden'); $('csWork').scrollIntoView({ block: 'nearest' }); say(''); J.say = f => { $('csProg').value = f; };
    try { await fn(me); }
    catch (e) { if (!e.why && !e.store) logError('Collection: ' + e.message); say(e.why || (e.store ? e.message + ' Nothing was changed.' : 'It did not work: ' + e.message)); }
    finally { J = null; $('csWork').classList.add('hidden'); }
  }
  $('csStop').onclick = () => { if (J) J.stop = true; };
  const fileName = name => 'Library of Babel - ' + (String(name || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim() || 'books') + '.babel';
  $('csFile').onclick = () => {
    const lock = $('csLock').checked, pw = lock ? $('csPw').value : '';
    if (lock && !pw) { say('Type a password, or take the lock off.'); $('csPw').focus(); return; }
    if (lock && pw !== $('csPw2').value) { say('The two passwords are not the same.'); $('csPw2').focus(); return; }
    forget(); long('Making the file\u2026', async J => {
      const o = options(), blob = await pack(chosen(), o, pw, J);
      await BabelProfile.offer($('csOut'), blob, fileName(o.name), say); say('The file is ready. Tap to keep it, or send it.'); recEvent('use', 'coll');
    });
  };
  async function makeLink(books, opt, J) {
    const to = store(); if (!to) throw F.fail('A link can only be made on the public page. Save it as a file here.');
    const big = 'Packed, this is too large for a link, which holds up to 3 MB. Save it as a file instead.';
    let letters = 0; for (const o of books) try { letters += (await FP.ownText(o.id)).length; } catch (e) { } if (letters > 30e6) throw F.fail(big);
    const blob = await pack(books, opt, '', { get stop() { return J.stop; }, say: f => J.say(f * 0.5) }); if (blob.size > C.LIMIT.link) throw F.fail(big);
    const s = await C.seal(new Uint8Array(await blob.arrayBuffer())), ids = [];
    for (let i = 0; i < s.pieces.length; i++) { await F.going(J, 0.5 + 0.5 * i / s.pieces.length); ids.push(await to.put(s.pieces[i])); }
    await F.going(J, 1); return (shareBase() || location.href.split(/[?#]/)[0]) + '#coll~' + ids.join('.') + '~' + s.key;
  }
  $('csLink').onclick = () => { forget(); long('Making the link\u2026', async J => {
    const link = await makeLink(chosen(), options(), J), input = h('input', { id: 'csUrl', readonly: '', 'aria-label': 'The private link' }); input.value = link; input.onfocus = () => input.select();
    const copy = h('button', { type: 'button', class: 'wide pri', id: 'csCopy', onclick: () => copyText(link, 'Link') }, 'Copy the link');
    $('csLinkOut').replaceChildren(input, copy, ...(navigator.share ? [h('button', { type: 'button', class: 'wide', id: 'csSend', onclick: async () => { try { await navigator.share({ url: link }); } catch (e) { if (e.name !== 'AbortError') say('It could not be shared. Use Copy.'); } } }, 'Send it')] : []));
    say('The link is ready.'); recEvent('use', 'coll'); $('csLinkOut').scrollIntoView({ block: 'nearest' });
  }); };

  // ---------- receiving ----------
  async function ready() { while (!FP.ready) await new Promise(r => setTimeout(r, 150)); await MyB.loaded; }
  // puts what a collection holds on a shelf of its own. The texts first, under new numbers; what points at them last: a failure changes nothing
  async function put(state, J) {
    await ready();
    const cid = state.about.cid, mine = new Map(FP.own.filter(o => o.from === cid).map(o => [o.sid, o])), map = new Map(), entries = [], written = [], got = { cfind: [], cmark: [], cpic: [] };
    const addedPics = [];
    try {
      const about = await C.each(state.blob, state.password, J, async p => {
        if (p.t !== 'cbook') { got[p.t].push(p.v); return; }
        const b = C.book(p.k, p.v), old = mine.get(b.sid); let id = old && await FP.ownText(old.id).catch(() => null) === b.text ? old.id : '';
        if (!id) {
          id = 'owng' + rnd(8); written.push(id); if (testFull && written.length > 1) throw F.fail(FULL);
          if (!await ownPut(id, b.text)) throw F.fail(FULL);
        }
        map.set(b.sid, id); entries.push(Object.assign({ id, sid: b.sid, from: cid, title: b.title, words: b.words, at: old && old.id === id ? old.at : Date.now() }, b.by ? { by: b.by } : {}, b.note ? { note: b.note } : {}));
      });
      await F.going(J, 0.99);
      const own = id => (id[0] === ':' && map.get(id.slice(1))) || null, renamed = new Map();
      for (const [sid, o] of mine) if (map.has(sid) && map.get(sid) !== o.id) renamed.set(o.id, map.get(sid));
      const was = { own: FP.own, finds: FP.finds, lay: FP.lay, bm: LS.get('bm', []) || [], hung: LS.get('hung', []) || [], read: Object.assign({}, FP.at) };
      const lay = JSON.parse(JSON.stringify(FP.lay)), taken = new Set(lay.shelves.filter(s => s.given !== cid).map(s => s.name));
      let shelf = lay.shelves.find(s => s.given === cid); if (!shelf) lay.shelves.push(shelf = { id: 'sg' + rnd(6), name: '', given: cid });
      const want = about.from ? 'From ' + about.from : about.name; shelf.name = taken.has(want) ? want + ': ' + about.name : want;
      const byId = new Map(entries.map(e => [e.id, e])), next = FP.own.map(o => { const n = o.from === cid && map.get(o.sid); return n ? byId.get(n) : o; }), have = new Set(next.map(o => o.id)); for (const e of entries) if (!have.has(e.id)) next.push(e);
      for (const r in lay.order) lay.order[r] = lay.order[r].map(id => renamed.get(id) || id);
      let finds = FP.finds, bm = was.bm.map(b => { const id = b.from === cid && b.r && b.r.b && renamed.get(b.r.b.id); return id ? Object.assign({}, b, { r: Object.assign({}, b.r, { b: Object.assign({}, b.r.b, { id }) }) }) : b; }), hung = was.hung, left = 0;
      finds = finds.map(f => { const w = f.from === cid && f.ref && f.ref.w, id = w && renamed.get(w[0]); return id ? Object.assign({}, f, { ref: Object.assign({}, f.ref, { w: [id, w[1]] }) }) : f; });
      const newFinds = [];
      if (about.with.marks) {
        const before = finds.filter(f => f.from === cid);   // a find that was here already keeps its number, so it keeps its place on the shelf
        for (const v of got.cfind) { const f = C.find(v, own); if (!f) continue; const i = before.findIndex(o => o.name === f.name && o.note === f.note); newFinds.push(Object.assign({ id: i < 0 ? 'findg' + rnd(8) : before.splice(i, 1)[0].id, from: cid }, f)); }
        finds = finds.filter(f => f.from !== cid).concat(newFinds);
        const sets = new Map(); bm = bm.filter(b => b.from !== cid);
        for (const v of got.cmark) { const b = C.mark(v, own); if (!b) continue; if (b.set) { if (!sets.has(b.set)) sets.set(b.set, 's' + rnd(6)); b.set = sets.get(b.set); } bm.push(Object.assign(b, { from: cid })); }
      }
      const oldPics = hung.filter(x => x.from === cid);
      if (about.with.pics) {
        hung = hung.filter(x => x.from !== cid);
        for (const v of got.cpic) {
          if (hung.length >= C.LIMIT.pics) { left++; continue; }
          const q = C.picture(v), e = Object.assign({ id: 'meg' + rnd(8) }, q.e, { from: cid }); if (!e.painter) e.painter = about.from.slice(0, 16);
          if (q.data) { addedPics.push(e.id); if (!await IDB.put('gal-' + e.id, q.data)) throw F.fail(FULL); }
          hung = hung.concat(e);
        }
      }
      // the shelf, in order: what stood there, then what is new
      const here = new Set(next.map(o => o.id).concat(finds.map(f => f.id))), order = (lay.order[shelf.id] || []).filter(id => here.has(id)); for (const id of entries.map(e => e.id).concat(newFinds.map(f => f.id))) if (!order.includes(id)) order.push(id); lay.order[shelf.id] = order;
      for (const k of Object.keys(FP.at)) { const i = k.indexOf('|'), id = renamed.get(k.slice(0, i)); if (id) { FP.at[id + k.slice(i)] = FP.at[k]; delete FP.at[k]; } }
      FP.own = next; FP.finds = finds; FP.lay = lay;
      const kept = LS.set('own', next) && LS.set('finds', finds) && LS.set('lay', lay) && LS.set('bm', bm) && LS.set('hung', hung) && LS.set('read', FP.at);
      if (!kept) { FP.own = was.own; FP.finds = was.finds; FP.lay = was.lay; FP.at = was.read; LS.set('own', was.own); LS.set('finds', was.finds); LS.set('lay', was.lay); LS.set('bm', was.bm); LS.set('hung', was.hung); LS.set('read', was.read); throw F.fail(FULL); }
      for (const id of renamed.keys()) { ownDrop(id); frontForget(id); }
      if (about.with.pics) for (const x of oldPics) IDB.del('gal-' + x.id);
      for (const e of entries) frontForget(e.id);
      marksShown(bm); if (about.with.pics) picsShown();
      MyB.changed();
      return { row: shelf.id, first: entries[0] && entries[0].id, name: shelf.name, books: entries.length, left };
    } catch (e) { testFull = false; for (const id of written) ownDrop(id); for (const id of addedPics) IDB.del('gal-' + id); throw e; }
  }
  const marksShown = L => { bookmarks = L; renderBookmarks(); try { loadGlowList(); } catch (e) { } };
  const picsShown = () => { if (LOB.built) { if (WALL.page === 1) wallLoad(1); } else WALL.state = 'new'; };
  async function keep(state) {
    const j = C.busy('Putting it on your shelves\u2026');
    try {
      const r = await put(state, j); C.close(); closeAll();
      if (!FP.on) frontShow('books'); else FP.page('books');
      FP.draw(); if (r.first) MyB.showOnShelf(r.row, r.first);
      toast(C.many(r.books, 'book') + ' on the shelf \u201c' + r.name + '\u201d.' + (r.left ? ' ' + C.many(r.left, 'picture') + ' did not fit: the library keeps 12.' : ''), 4500);
    } catch (e) { if (e.cancelled) { C.close(); toast('Cancelled. Nothing was changed.'); } else C.failed(e.why ? e : e.name === 'QuotaExceededError' ? F.fail(FULL) : e); }
  }
  // "Just look": one of its books, set and opened like any book, kept nowhere
  async function lookAt(state, i) {
    while (!FP.ready) await new Promise(r => setTimeout(r, 150));
    try {
      let part; const sid = state.books[i].sid;
      const b = await withWork('Setting the book\u2026', async () => {
        await C.each(state.blob, state.password, F.job(), p => { if (p.t === 'cbook' && p.k === sid) part = C.book(p.k, p.v); });
        await workerUp; const m = { id: 'shared', fill: 'blank', seed: 1, title: part.title, by: part.by }, s = frontSet(part.text, m), B = Object.assign({ key: 'look|' + sid, id: 'shared', lang: '', kind: 'own', fill: 'blank', ed: m, title: part.title, by: part.by, src: part.text }, s);
        const q = (await call('find', { text: B.str, start: 0, mode: 'unbroken', surround: 'blank', seed: 0 })).coords, c = { side: q.side, shelf: q.shelf, vol: q.vol, floor: BM.sNorm(q.floor), seg: BM.sNorm(q.seg) };
        const b = { c, runs: [], page: 0, why: null, set: null, fb: B, recipe: { b: { k: 'f', t: '', big: true }, df: 0, ds: 0 }, given: true }; let bytes = null; Object.defineProperty(b, 'content', { get: () => bytes || (bytes = strBytes(B.str)) }); return b;
      }, 60000);
      if (!FP.on && !START.done) frontShow();
      C.open(); showBook(b, { start: true });
    } catch (e) { if (!e.cancelled) toast('This book could not be opened: ' + (e.why || e.message), 4000); }
  }
  C.app = { keep, look: lookAt, open: () => openSheet('collIn'), shut: () => { if (!navStack.includes('collIn')) return false; closeSheet('collIn'); return true; }, log: logError, closed: () => { for (const k of Object.keys(FP.at)) if (k.startsWith('look|')) delete FP.at[k]; LS.set('read', FP.at); } };
  if (C.wanted) { const [what, s, i] = C.wanted; C.wanted = null; C.app[what](s, i); }

  async function removeShelf(row) {
    await ready(); const cid = givenShelf(row); if (!cid) return; const books = FP.own.filter(o => o.from === cid);
    if (!await ask({ head: 'Remove this shelf?', text: '\u201c' + FP.row(row).head + '\u201d and its ' + C.many(books.length, 'book') + ' will be deleted from this device. The one who gave them still has them.', yes: 'Remove it', no: 'Keep it' })) return;
    for (const o of books) { ownDrop(o.id); frontForget(o.id); for (const k of Object.keys(FP.at)) if (k.split('|')[0] === o.id) delete FP.at[k]; }
    LS.set('read', FP.at);
    FP.own = FP.own.filter(o => o.from !== cid); FP.finds = FP.finds.filter(f => f.from !== cid); FP.lay.shelves = FP.lay.shelves.filter(s => s.id !== row); delete FP.lay.order[row];
    const bm = (LS.get('bm', []) || []).filter(b => b.from !== cid), hung = LS.get('hung', []) || []; LS.set('bm', bm); marksShown(bm);
    if (hung.some(x => x.from === cid)) { for (const x of hung) if (x.from === cid) IDB.del('gal-' + x.id); LS.set('hung', hung.filter(x => x.from !== cid)); picsShown(); }
    MyB.changed(); FP.draw();
  }

  // ---------- the ways in ----------
  function onShelves() {
    if (FP.view !== 'books') return; let btn = $('fpColl'); const ids = new Set(mineBooks().map(o => o.id)), row = FP.rowList().find(r => FP.items(r).some(b => ids.has(b.id))), sec = row && $('fp' + row);
    if (!sec) { if (btn) btn.remove(); } else {
      if (!btn) { btn = h('div', { id: 'fpColl' }, h('button', { type: 'button', onclick: share }, 'Share a collection'), h('span', null, 'for friends and family')); }
      if (sec.nextSibling !== btn) sec.after(btn);
    }
    for (const r of FP.rowList()) { const s = $('fp' + r); if (s && givenShelf(r) && !s.querySelector('.clGone')) s.append(h('div', { class: 'clGone' }, h('button', { type: 'button', onclick: () => removeShelf(r) }, 'Remove this shelf'))); }
  }
  FP.after = (old => () => { if (old) old(); onShelves(); })(FP.after);
  // on "Your profile"
  $('pfHas').closest('.card').insertAdjacentHTML('afterend', '<div class="card"><div class="big">Share a collection</div><p class="small" style="margin-top:0">Give books to friends and family. Nobody else sees them.</p><button type="button" class="wide" id="pfColl">Share a collection</button></div>');
  $('pfColl').onclick = share;
  // and in "Add a book"
  const pick = h('input', { type: 'file', id: 'clFile', class: 'hidden' }); document.body.append(pick); pick.onchange = () => { const f = pick.files[0]; if (f) C.showBlob(f); };
  $('ownReal').insertAdjacentHTML('afterend', '<button type="button" class="wide" id="ownColl">Open a collection somebody sent</button>');
  $('ownColl').onclick = () => { pick.value = ''; pick.click(); };
  (function first() { if (!FP.ready) { setTimeout(first, 250); return; } for (const k of Object.keys(FP.at)) if (k.startsWith('look|') && !(C.state && C.state.books)) delete FP.at[k]; MyB.loaded.then(() => { if (FP.on) FP.draw(); }); })();

  /*@dev*/
  window.BabelCollApp = { pack, put, makeLink, share, remove: removeShelf, set testFull(v) { testFull = !!v; }, set store(v) { fakeStore = v; }, get store() { return fakeStore; } };
  // Dev tools: made-up collections, to try the screens. Nothing is sent anywhere
  {
    const kept = new Map(); let n = 0;
    const memory = { async put(b) { const id = 'DEVPIECE' + 'ABCDEFGH'[n++ % 8] + 'X'; kept.set(id, b); return id; }, async get(id) { if (!kept.has(id)) throw Object.assign(new Error('The online store does not have this link.'), { store: 'unknown' }); return kept.get(id); } };
    async function sample(how) {
      const words = 'the library book shelf floor stair light lamp rail night letter page word'.split(' '), text = i => Array.from({ length: 300 + i * 90 }, (_, k) => words[(k * 7 + i * 3 + (k >> 3)) % words.length] + (k % 13 === 12 ? '.\n\n' : ' ')).join('');
      const parts = Array.from({ length: 12 }, (_, i) => ({ t: 'cbook', k: 'devbook0' + String(i).padStart(2, '0'), load: () => ({ title: 'A sample book ' + (i + 1), by: i % 3 ? 'Somebody' : '', note: '', words: 300 + i * 90, text: text(i) }) }));
      const blob = await F.write(parts, { kind: 'collection', cv: 1, cid: 'devsample0001', name: 'Twelve sample books', line: 'Made up, to try the screens. <b>Tags stay text.</b>', from: 'A sample friend', with: {} }, '', null, 2);
      if (how === 'good') return C.showBlob(blob);
      const u = new Uint8Array(await blob.arrayBuffer());
      if (how === 'broken') { u[u.length >> 1] ^= 1; return C.showBlob(new Blob([u])); }
      const s = await C.seal(u), ids = []; for (const p of s.pieces) ids.push(await memory.put(p));
      if (how === 'piece') kept.delete(ids[0]);
      C.showLink({ ids, key: s.key }, null, how === 'away' ? { async get() { throw Object.assign(new Error('The online store could not be reached. Check the connection and try again.'), { store: 'offline' }); } } : memory);
    }
    const body = $('dev') && $('dev').querySelector('.sh-body');
    if (body) {
      const c = document.createElement('div'); c.className = 'card'; c.id = 'dColl';
      c.innerHTML = '<b>Collections of books</b><div class="row">' + [['good', '12 sample books'], ['broken', 'A broken one'], ['piece', 'A missing piece'], ['away', 'The store is away'], ['full', 'Full device at next shelf']].map(b => '<button type="button" data-m="' + b[0] + '">' + b[1] + '</button>').join('') + '</div>';
      body.appendChild(c); c.onclick = e => { const m = e.target.closest('[data-m]'); if (!m) return; if (m.dataset.m === 'full') { testFull = true; toast('The next collection meets a full device.'); } else sample(m.dataset.m); };
    }
  }
  /*@/dev*/
}
