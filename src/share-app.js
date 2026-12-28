// =====================================================================
// Share, inside the library: the buttons, the line that is handed on, and opening what somebody sent. The code itself: share.js
// =====================================================================
const SHARE_MINE = 'This text is only on this device, so a line would lead nowhere on another one.';
const shareNo = why => Object.assign(new Error(why), { why });
const shareIds = () => [...new Set([...FRONT_BOOKS.map(b => b.id), ...FRONT_CURIOS.map(c => c.id), 'life', ...FP.all().map(b => b.id)])];
// the address of the public page, or '' where there is none (inside an app, or a file, with no repository given to build.py)
function shareBase() {
  const l = location; if (BUILD.kind !== 'app' && /^https?:$/.test(l.protocol) && !/^(localhost$|127\.|\[)/.test(l.hostname)) return l.origin + l.pathname.replace(/\/dev\/(index\.html)?$/, '/').replace(/index\.html$/, '');
  if (!BUILD.repo) return ''; const [user, name] = BUILD.repo.split('/'), host = user.toLowerCase() + '.github.io'; return 'https://' + host + '/' + (name.toLowerCase() === host ? '' : name + '/');
}
// new entries are taken from the public site only: not from inside an app or from a file, where long ones get the plain message
const shareStoreUp = () => !!BabelShare.store && BUILD.kind !== 'app' && /^https?:$/.test(location.protocol);
// How can this book be handed on? { code } goes inside the line; { entry(), extra } goes into the store; { why } neither
async function sharePlan(b) {
  const S = BabelShare, page = () => readerPage(b) | 0, ls = layoutSig(), up = shareStoreUp();
  if (b.sent) return { code: '~' + b.sent + '~' + S.encode({ at: true, own: true, page: page() }, ls) };   // a text that came from the store: the same entry again
  if (!b.c && !b.fb && b.where) await b.where;
  const ref = refOf(b); if (!ref) throw shareNo('Its place is not known.');
  if (b.given || ref.w && FP.given(ref.w[0])) throw shareNo(GIVEN);
  if (ref.w) {
    const id = ref.w[0];
    if (/^own/.test(id) && up && FP.item(id)) return { own: id, lang: ref.w[1], extra: { at: true, own: true, page: page() } };
    if (/^(own|life)/.test(id)) throw shareNo(SHARE_MINE); return { code: S.show(S.encode(ref, ls)) };
  }
  let x = ref.r.b;
  if (x.k === 'h') { if (up && b.c) return { huge: b.c, page: page() }; throw shareNo('This place was picked by its numbers, which are far too long for a line.'); }
  if ((x.k === 'w' || x.k === 'c') && /^(own|life)/.test(x.id)) throw shareNo(SHARE_MINE);
  if (x.k === 'f' && (x.big || !x.t)) {
    const kept = longText && longText.sd === x.sd && up ? longText.t : ''; if (!kept) throw shareNo('The passage this book was found by is too long for a line.');
    x = Object.assign({}, x, { t: kept }); delete x.big; ref.r = Object.assign({}, ref.r, { b: x });
  }
  if (b.c) {   // the book the recipe leads to has to be this one
    await workerUp; const q = await resolveRecipe(ref.r);
    if (!BM.sEq(BM.sNorm(q.floor), b.c.floor) || !BM.sEq(BM.sNorm(q.seg), b.c.seg)) throw shareNo('Its place could not be written down.');
    if (x.k === 'f') ref.own = !ref.r.df && !ref.r.ds && q.side === ref.side && q.shelf === ref.shelf && q.vol === ref.vol;   // it stands where its passage was found: no need to write where on the shelves
  }
  const code = x.k !== 'f' || x.t.length <= 4000 ? S.encode(ref, ls) : '';
  if (code && code.length <= (up ? S.SHORT : S.MAX)) return { code: S.show(code) };
  if (x.k !== 'f' || !up) throw shareNo(code ? 'Its line would be ' + code.length + ' characters long, because of the passage it was found by.' : 'The passage this book was found by is too long for a line.');
  const extra = { at: true, page: ref.page, df: ref.r.df || 0, ds: ref.r.ds || 0, v: x.v || 0 }; if (ref.own) extra.own = true; else Object.assign(extra, { side: ref.side, shelf: ref.shelf, vol: ref.vol });
  return { found: x, extra, spare: code && code.length <= S.MAX ? S.show(code) : '' };   // spare: still short enough to hand on if the store cannot be reached
}
const sharedSegs = [];   // the segments kept in the store in this visit: all books of one, and of those near it, share its entry
async function shareStore(p) { // -> '~id~extra'
  const S = BabelShare, ls = layoutSig(), line = (id, extra) => '~' + id + '~' + S.encode(extra, ls);
  if (p.huge) {
    const c = p.huge, at = { at: true, side: c.side, shelf: c.shelf, vol: c.vol, page: p.page };
    for (const s of sharedSegs) { const df = BM.sDiff(c.floor, s.floor), ds = BM.sDiff(c.seg, s.seg); if (s.ls === ls && Math.abs(df) <= 1e6 && Math.abs(ds) <= 1e6) return line(s.id, Object.assign(at, { df, ds })); }
    const id = await S.store.put(S.packPlace(c.floor, c.seg, ls)); sharedSegs.push({ id, floor: c.floor, seg: c.seg, ls }); return line(id, at);
  }
  if (p.own) {
    const B = await FP.book(p.own, p.lang), m = FP.meta(FP.item(p.own), B.ed), head = {}; for (const k of ['id', 'fill', 'seed', 'title', 'by', 'year', 'note', 'lang']) if (m[k] != null) head[k] = m[k];
    return line(await S.store.put(await S.packEntry(S.OWN, head, B.src)), p.extra);
  }
  const x = p.found; return line(await S.store.put(await S.packEntry(S.FOUND, { st: x.st, md: x.md, fl: x.fl, sd: x.sd, flip: x.flip }, x.t)), p.extra);   // flip: a flipbook's frame size and timing (flipbook.js)
}
const GIVEN = 'This book was given to you. It stays on this device.';
async function shareBook(b) {
  let p, code; const w = b.recipe && b.recipe.b, own = b.fb && b.fb.id || w && w.k === 'w' && w.id;
  if (b.given || own && FP.given(own)) { toast(GIVEN, 4000); return; }
  try {
    p = await withWork('Making the line\u2026', () => sharePlan(b), 60000);
    if (p.own && !await ask({ head: 'Put this text online?', text: 'This text is only on this device. To share it, all of it is put online, where anyone with the link can read it. For several books that only friends can read, use Share a collection.', yes: 'Put it online', no: 'Keep it here' })) return;
    if (p.code) code = p.code;
    else try { code = await withWork('Putting it in the online store\u2026', () => shareStore(p), 90000); } catch (e) { if (e.cancelled || !p.spare) throw e; code = p.spare; }
  } catch (e) {
    if (e.cancelled) return; if (e.why || e.store) await shareCannot(b, e.why || e.message); else toast('It could not be shared: ' + e.message, 4000); return;
  }
  const at = shareBase(), line = at ? at + '#' + code : code, what = at ? 'Link' : 'Code', n = line.length + ' characters', page = (readerPage(b) | 0) + 1;
  if (navigator.share && window.matchMedia && matchMedia('(pointer:coarse)').matches) {
    try { await navigator.share(at ? { url: line } : { text: line }); toast(what + ' shared: ' + n + '.', 3500); return; } catch (e) { if (e && e.name === 'AbortError') return; }   // he closed the phone's own sheet: nothing more
  }
  if (await copyText(line, what, () => ask({ head: 'Copy this line', text: 'Copying is blocked here. It is ' + n + '. Hold a finger on the line, choose all of it and copy it.', value: line, yes: 'Done' })))
    toast(what + ' copied: ' + n + '. ' + (at ? 'Whoever opens it gets this book, at page ' + page + '.' : 'Whoever gets it can paste it under Map, Type numbers, and has this book at page ' + page + '.'), 5500);
}
async function shareCannot(b, why) {
  if (!b.c && b.where) try { await b.where; } catch (e) { }
  const c = b.c; if (!c) { toast(why, 5000); return; }
  if (await ask({ head: 'No short line for this book', text: why + ' What can be sent instead is its number, all its digits, as a file. Whoever gets it opens it under Map, Type numbers.', yes: 'Show its number', no: 'Close' })) openBookNumber(c);
}
// ---------- the buttons: in the open book, and under Use for the book you aim at or hold ----------
const SHARE_ICON = '<svg class="i" viewBox="0 0 24 24"><path d="M12 15V4M7.5 8 12 3.5 16.5 8M6 12H5v8h14v-8h-1"/></svg>';
{
  $('rBook').insertAdjacentHTML('beforebegin', '<button type="button" id="rShare" aria-label="Share this book">' + SHARE_ICON + '<span>Share</span></button>');
  // a book with a name has a long title: on a narrow screen both buttons are then signs only, as the bookmark already is
  document.head.insertAdjacentHTML('beforeend', '<style>@media (max-width:419px){#reader .sh-head:has(#rBook.slim) #rShare span{display:none}}</style>');
  let busy = false; $('rShare').onclick = async () => { const b = st.book; if (!b || busy) return; busy = true; try { await shareBook(b); } finally { busy = false; } };
  const o = document.createElement('button'); o.type = 'button'; o.id = 'actShare'; o.className = 'hidden'; o.style.cssText = 'margin-top:10px;min-height:48px'; $('actList').after(o);
}
function shareOffer(r) {
  const aimed = r && !r.person ? aimedBook(r) : null, b = aimed || (held && held.kind === 'book' ? held.book : null), o = $('actShare'); o.classList.toggle('hidden', !b);
  if (b) { o.textContent = aimed ? 'Share this book' : 'Share the book in your hand'; if (aimed) o.setAttribute('aria-label', 'Share ' + bookNo(b)); else o.removeAttribute('aria-label'); o.onclick = () => { closeAll(); shareBook({ c: b, page: 0, runs: [] }); }; }
}
// ---------- opening what somebody sent ----------
async function shareRead(got, loading) {   // what BabelShare.find made of a line -> a place (with a store entry: what was kept there, too)
  const S = BabelShare;
  if (got.old) return codeOpen(got.old);
  if (got.id == null) return S.decode(got.code, shareIds());
  if (!S.store) throw Object.assign(new Error(S.WHY.none), { store: 'none' });
  const data = await S.unpackEntry(await (loading || S.store.get(got.id))), x = got.extra ? S.decode(got.extra, []) : { at: true, page: 0, own: true };
  if (!x.at || data.type === S.PLACE && x.own || data.type === S.FOUND && !got.extra) throw new Error('bad code');
  if (data.type === S.OWN) return { text: data.text, head: data.head, page: x.page, entry: got.id };
  const slot = x.own ? { own: true } : { side: x.side, shelf: x.shelf, vol: x.vol };
  if (data.type === S.PLACE) return Object.assign({ huge: data, df: x.df || 0, ds: x.ds || 0, page: x.page, ls: data.ls }, slot);
  const h = data.head; return Object.assign({ r: { b: { k: 'f', t: data.text, st: h.st | 0, md: h.md, fl: h.fl, sd: h.sd >>> 0, v: x.v || 0, flip: h.flip }, df: x.df || 0, ds: x.ds || 0 }, page: x.page, ls: x.ls, mv: 2 }, slot);
}
function shareStand(c) { FP.pend = null; closeAll(); glow.find = { side: c.side, shelf: c.shelf, vol: c.vol, floor: c.floor, seg: c.seg, kind: 'find' }; teleport(c.floor, c.seg, c.side, c.r, c.vol, true); lookAtBook(c); }
// a name that somebody has given a book -> what BabelShare.find makes of the code it stands for
const NAMES_AWAY = 'Names cannot be reached now. A share code still works.';
async function shareName(got) {
  const S = BabelShare; if (!S.store) throw Object.assign(new Error(NAMES_AWAY), { store: 'none' });
  let r; try { r = await S.store.name(got.name); } catch (e) { const k = e.store === 'offline' || e.store === 'slow_down' ? e.store : 'busy'; throw Object.assign(new Error(k === 'slow_down' ? 'Too many tries at the names from here. A share code still works.' : NAMES_AWAY), { store: k }); }
  const found = r.code && S.find('#' + r.code); if (!found) throw Object.assign(new Error('No book has the name ' + got.name + ' yet.'), { noName: true });
  return found;
}
async function shareGo(ref) {   // goes there and opens the book at its page
  await workerUp; if (location.hash) try { history.replaceState(history.state, '', location.pathname + location.search); } catch (e) { }
  if (ref.ls && ref.ls !== layoutSig()) toast('This code was made with other shelves. The book here is a different one.', 4000);
  if (ref.head) return shareText(ref);
  const [c, runs] = await withWork('Finding the book\u2026', () => sharePlace(ref), 90000);
  shareStand(c); await openBookAt(c, { page: ref.page || 0, recipe: ref.w ? null : c.r, runs, start: true });
}
async function sharePlace(ref) {   // -> [where it stands, the marked passage]
    let c, runs; await workerUp;
    if (ref.huge) { const floor = BM.sAdd(BM.sNorm(ref.huge.floor), ref.df), seg = BM.sAdd(BM.sNorm(ref.huge.seg), ref.ds); c = { side: ref.side, shelf: ref.shelf, vol: ref.vol, floor, seg, r: placeRecipe(floor, seg) }; return [c]; }
    if (!ref.r || ref.r.b.k !== 'f' || ref.mv !== 2) return [await refCoords(ref)];
    const q = await resolveRecipe(ref.r), b = ref.r.b, v = q.found.vols[b.v || 0] || q.found.vols[0], x = ref.own ? q : ref;
    if (b.flip) BabelFlip.shared(b.flip, b, q.found);
    if (b.t.length > MAXSTORE) { longText = { sd: b.sd, t: b.t }; ref.r = Object.assign({}, ref.r, { b: Object.assign({}, b, { t: '', big: true }) }); }   // as after such a search: the text is not written into the small storage
    c = { side: x.side, shelf: x.shelf, vol: x.vol, floor: BM.sNorm(q.floor), seg: BM.sNorm(q.seg), r: ref.r };
    if (!ref.r.df && !ref.r.ds && c.side === q.side && c.shelf === q.shelf && c.vol === q.vol) runs = v.runs;   // the passage is marked, as after a search
    return [c, runs];
}
async function shareText(ref) {   // somebody's own text, from the store
  const { c, b } = await withWork('Setting the book\u2026', () => shareOwn(ref), 60000); shareStand(c); showBook(b, { page: ref.page, start: true });
}
async function shareOwn(ref) {   // set as a book exactly as on the sender's device, read here, and kept nowhere
    let B, c; await workerUp;
    const m = ref.head, s = frontSet(ref.text, m); B = Object.assign({ key: 'shared|' + ref.entry, id: 'shared', lang: m.lang || '', kind: 'own', fill: m.fill, ed: m, title: m.title, by: m.by, src: ref.text }, s);
    const q = (await call('find', { text: B.str, start: 0, mode: 'unbroken', surround: 'blank', seed: 0 })).coords, floor = BM.sNorm(q.floor), seg = BM.sNorm(q.seg);
    c = { side: q.side, shelf: q.shelf, vol: q.vol, floor, seg, r: placeRecipe(floor, seg) };
  const b = { c, runs: [], page: ref.page, why: null, set: null, fb: B, recipe: c.r, sent: ref.entry }; let bytes = null; Object.defineProperty(b, 'content', { get: () => bytes || (bytes = strBytes(B.str)) }); return { c, b };
}
async function shareTyped() {   // Map, Type numbers: a shared link or code in the box for codes. false: it is something else
  const v = $('gCode').value.trim(); if (!v || /babel:/.test(v)) return false;
  const coll = BabelColl.findLink(v); if (coll) { $('gCode').value = ''; BabelColl.showLink(coll); return true; }
  const S = BabelShare;
  let ref, got = S.find(v);
  // not a link or a whole code: it may be the name of a book
  const name = !(got && (got.id != null || got.name || got.old || got.code && S.valid(got.code))) && !/[#\/:~]/.test(v) && !S.nameProblem(S.nameFold(v)) ? S.nameFold(v) : '';
  const codeLike = /^[2-9A-HJKMNP-Z]+$/i.test(v.replace(/[\s\-_.]/g, ''));   // then a code that is not whole was more likely meant than a name
  if (name) try { got = await shareName({ name }); } catch (e) { if (!codeLike) throw new Error(e.noName ? e.message : e.message + ' (the name)'); }
  else if (got && got.name) got = await shareName(got);
  try { if (!got) throw 0; ref = await shareRead(got); }
  catch (e) { if (e && e.store) throw new Error(e.message + ' (place code)'); throw new Error(e && e.message === 'unknown book' ? 'The book of this place code is not here.' : 'That is not a share code or a place code. It has to be copied whole.'); }
  await shareGo(ref); $('gCode').value = ''; return true;
}
{
  let busy = false;
  BabelShare.open = async () => {
    const got = BabelShare.pending; if (!got || busy) return; busy = true; BabelShare.wanted = false; BabelShare.note.busy();
    try {
      while (!FP.ready) await new Promise(r => setTimeout(r, 150));
      let ref, at = got; try { if (got.name) at = await shareName(got); ref = await shareRead(at, at === got && got.id != null ? BabelShare.loading : null); }
      catch (e) { if (BabelShare.pending === got) { if (e.store) BabelShare.note.failed(got, e); else BabelShare.note.fail(e.noName ? e.message : e.message === 'unknown book' ? 'The book in this link is not here any more.' : ''); } return; }
      BabelShare.note.gone(); BabelShare.pending = null; await shareGo(ref); lobShared(at, lobName({ ref, c: null }));
    } catch (e) {
      BabelShare.pending = got; BabelShare.note.offer(); BabelShare.note.load(got); if (!e.cancelled) { logError('A shared book could not be opened: ' + e.message); toast('The shared book could not be opened.', 4000); }
    } finally { busy = false; }
  };
  BabelShare.arrived = () => { if (!FP.on && FP.ready) frontShow(); };
  // a page that did not begin with the front page shows it now; a tap that came before the library was there is carried out
  setTimeout(async function show() { if (!FP.ready) { setTimeout(show, 200); return; } if (BabelShare.pending && !FP.on) frontShow(); if (BabelShare.wanted) BabelShare.open(); }, 0);
}
