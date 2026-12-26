// =====================================================================
// A collection of books for friends and family. First part, on the first screen already: what a collection is, how it is checked, the private link,
// and the screen that shows one. The sheet that makes one, and putting it on the shelves: coll-app.js.
//
// A collection is a .babel file (babelfile.js, version 2). Part 0: { kind: 'collection', cv: 1, cid, name, line, from, with: { marks, pics } }.
// Then 'cbook' (k: the book's key; title, by, note, words, text), 'cfind', 'cmark' (finds and bookmarks) and 'cpic' (pictures).
// A book of one's own is named in a find or a bookmark as ':' + its key, never by its number on the device.
//
// A private link:  <page>#coll~<id>[.<id>[.<id>]]~<key>. The file is encrypted with a new key before it leaves the device (AES-GCM, 256 bits), cut into
// pieces and kept in the online store ('B' 'L' 1, 5, piece, pieces, bytes). The key stands behind the #, which a browser never sends anywhere.
// Nothing out of a file or a link is ever put on the page as HTML.
// =====================================================================
const BabelColl = (function () {
  'use strict';
  const F = window.BabelFile, { fail, isObj, BAD } = F;
  const LIMIT = { books: 1000, file: 100 * 1048576, link: 3000000, piece: 1299000, text: 4000000, finds: 200, marks: 500, pics: 12 };
  const PIECE = 5, AAD = new TextEncoder().encode('babel collection 1');
  const NOT = ' Nothing was changed.', BROKEN = F.BROKEN;
  const NEWER = 'This collection was made by a newer version of the library. Load this page again to get the newest one.' + NOT;

  // ---------- is it what it says it is? ----------
  const no = () => { throw fail(BROKEN); };
  const str = (x, max, need) => { if (x == null && !need) return ''; if (typeof x !== 'string' || x.length > max || need && !x.trim()) no(); return x; };
  const int = (x, lo, hi) => { if (!Number.isInteger(x) || x < lo || x > hi) no(); return x; };
  const KEY = /^[a-z0-9]{8,32}$/, KINDS = ['o', 'n', 'f', 'r', 'e', 'm', 'g', 'w', 'c', 'd'];
  // a recipe of a place, rebuilt field by field. own(id): what an id of one's own book becomes, or null (then the whole thing is left out: -> null)
  function recipe(r, own, depth) {
    if (!isObj(r) || !isObj(r.b) || (depth || 0) > 100) return null; const b = r.b, k = b.k; if (!KINDS.includes(k)) return null;
    const step = v => (v == null ? 0 : Number.isFinite(v) ? v : null), df = step(r.df), ds = step(r.ds); if (df === null || ds === null) return null;
    const o = { k }, num = v => typeof v === 'string' && /^-?\d{1,3100}$/.test(v) || Number.isInteger(v), u = v => Number.isFinite(v) && v >= 0;
    const name = id => { if (typeof id !== 'string') return null; if (id[0] === ':' || /^own/.test(id)) return own(id); return /^[A-Za-z0-9_-]{1,60}$/.test(id) && id !== 'life' && !BAD(id) ? id : null; };
    if (k === 'n') { if (!num(b.f) || !num(b.s)) return null; o.f = b.f; o.s = b.s; }
    else if (k === 'r' || k === 'e' || k === 'm') { if (b.sd != null) { if (!u(b.sd)) return null; o.sd = b.sd; } }
    else if (k === 'g') { if (!/^(top|mid|bottom)$/.test(b.row) || !/^(low|mid|high)$/.test(b.col)) return null; o.row = b.row; o.col = b.col; }
    else if (k === 'w' || k === 'c') { o.id = name(b.id); if (!o.id) return null; if (k === 'w') { if (!/^([a-z]{2})?$/.test(b.lang || '')) return null; o.lang = b.lang || ''; } }
    else if (k === 'f') {
      if (b.big || typeof b.t !== 'string' || !b.t || b.t.length > 100000) return null; o.t = b.t;
      for (const x of ['st', 'v', 'sd']) if (b[x] != null) { if (!u(b[x])) return null; o[x] = b[x]; }
      if (!/^(lines|unbroken|wrap)$/.test(b.md) || !/^(random|page|blank)$/.test(b.fl)) return null; o.md = b.md; o.fl = b.fl;
      if (isObj(b.flip) && Object.keys(b.flip).length <= 12 && Object.values(b.flip).every(v => Number.isFinite(v) || typeof v === 'boolean')) o.flip = Object.assign({}, b.flip);
    } else if (k === 'd') {
      const from = recipe(b.from, own, (depth || 0) + 1); if (!from || !u(b.e) || !u(b.m) || !u(b.sd || 0)) return null; Object.assign(o, { from, up: !!b.up, e: b.e, m: b.m, sd: b.sd || 0 });
    }
    return { b: o, df, ds };
  }
  const spot = (x, own) => { // a place on a shelf: { r, mv, side, shelf, vol, page }
    const r = recipe(x.r, own); if (!r) return null; const o = { r, side: int(x.side, 0, 1), page: x.page == null ? 0 : int(x.page, 0, 409) };
    if (x.shelf != null) o.shelf = int(x.shelf, 0, 999); if (x.vol != null) o.vol = int(x.vol, 0, 1e6); if (x.mv != null) o.mv = int(x.mv, 1, 2); return o;
  };
  // a find: { name, note, ref }. -> null when it points at a book that is not in the collection
  function find(v, own) {
    if (!isObj(v) || !isObj(v.ref)) return null; const out = { name: str(v.name, 200, true), note: str(v.note, 500) }, x = v.ref;
    if (x.w) { if (!Array.isArray(x.w)) return null; const q = recipe({ b: { k: 'w', id: x.w[0], lang: x.w[1] || '' } }, own); if (!q) return null; out.ref = { w: [q.b.id, q.b.lang], page: x.page == null ? 0 : int(x.page, 0, 409) }; }
    else { const s = spot(x, own); if (!s) return null; out.ref = s; }
    return out;
  }
  function mark(v, own) {
    if (!isObj(v)) return null; const s = spot(v, own); if (!s) return null; const o = Object.assign({ name: str(v.name, 200, true) }, s);
    if (v.where != null) o.where = str(v.where, 300); if (v.set != null) { o.set = str(v.set, 40); o.setName = str(v.setName, 200); o.k = int(v.k, 0, 1000); o.of = int(v.of, 1, 1000); }
    return o;
  }
  const bytesOrText = v => typeof v === 'string' && v.length <= 4000000 || ArrayBuffer.isView(v);
  function picture(v) { // as it hangs in the library (lobby-wall.js), with its own pages when it keeps them
    if (!isObj(v) || !isObj(v.e)) return null; const x = v.e, e = { title: str(x.title, 40), painter: str(x.painter, 16), across: int(x.across, 1, 400), down: int(x.down, 1, 400), width: int(x.width, 1, 320), height: int(x.height, 1, 320), code: str(x.code, 8000), preview: str(x.preview, 60000, true) };
    if (!/^[A-Za-z0-9+/=]+$/.test(e.preview)) no();
    if (x.rows != null) { if (!(Array.isArray(x.rows) && x.rows.length <= 20000 && x.rows.every(r => typeof r === 'string' && r.length <= 400) || typeof x.rows === 'string' && x.rows.length <= 4000000)) no(); e.rows = x.rows; }
    for (const k of ['frames', 'shots', 'fw', 'fh']) if (x[k] != null) e[k] = int(x[k], 0, 100000);
    let data = null; if (v.data != null) { if (!isObj(v.data) || !Object.keys(v.data).every(k => (k === 'film' || k === 'text') && bytesOrText(v.data[k]))) no(); data = v.data; e.local = true; }
    return { e, data };
  }
  const book = (k, v) => { if (!KEY.test(k) || !isObj(v)) no(); return { sid: k, title: str(v.title, 200, true), by: str(v.by, 120), note: str(v.note, 300), words: v.words == null ? 0 : int(v.words, 0, 1e7), text: str(v.text, LIMIT.text, true) }; };
  const keepAll = id => id;   // when only the shape is looked at
  function checker() {
    const seen = new Set(); const n = { cbook: 0, cfind: 0, cmark: 0, cpic: 0 };
    return p => {
      if (!Object.prototype.hasOwnProperty.call(n, p.t) || typeof p.k !== 'string') no(); n[p.t]++;
      if (n.cbook > LIMIT.books) throw fail('This collection has more than 1,000 books.' + NOT);
      if (n.cfind > LIMIT.finds || n.cmark > LIMIT.marks || n.cpic > LIMIT.pics) no();
      if (p.t === 'cbook') { book(p.k, p.v); if (seen.has(p.k)) no(); seen.add(p.k); }
      else if (p.t === 'cfind') find(p.v, keepAll); else if (p.t === 'cmark') mark(p.v, keepAll); else picture(p.v);
    };
  }
  function aboutOf(a) {
    if (!isObj(a) || a.kind !== 'collection') no(); if (a.cv !== 1) throw fail(NEWER); if (!KEY.test(a.cid)) no();
    return { cid: a.cid, name: str(a.name, 60, true), line: str(a.line, 200), from: str(a.from, 40), with: { marks: !!(a.with && a.with.marks), pics: !!(a.with && a.with.pics) }, locked: !!a.locked };
  }
  // every part is read and checked; each is handed to take()
  async function each(blob, password, J, take) {
    if (blob.size > LIMIT.file) throw fail('This file is larger than 100 MB.' + NOT);
    let about = null;
    try { about = await F.read(blob, password, J, take, false, { v: 2, check: checker() }); }
    catch (e) { if (e.why && /made by a newer version/.test(e.why)) throw fail(NEWER); throw e; }
    return aboutOf(about);
  }
  // what the screen shows: the head, and every title with its size
  async function look(blob, password, J) {
    const books = [], n = { finds: 0, marks: 0, pics: 0 };
    const about = await each(blob, password, J, p => { if (p.t === 'cbook') books.push({ sid: p.k, title: p.v.title, by: p.v.by || '', size: new TextEncoder().encode(p.v.text).length }); else n[p.t === 'cfind' ? 'finds' : p.t === 'cmark' ? 'marks' : 'pics']++; });
    return { about, books, n, blob, password };
  }

  // ---------- the private link ----------
  const b64u = u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  async function seal(plain) { // -> { pieces, key }
    const raw = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']), all = F.join([iv, new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: AAD }, key, plain))]);
    const n = Math.ceil(all.length / LIMIT.piece), pieces = [];
    for (let i = 0; i < n; i++) pieces.push(F.join([new Uint8Array([0x42, 0x4C, 1, PIECE, i, n]), all.subarray(i * LIMIT.piece, (i + 1) * LIMIT.piece)]));
    return { pieces, key: b64u(raw) };
  }
  // what a pasted line or the part after # holds: { ids, key }, { bad: true } for a broken collection link, or null
  function findLink(s) {
    let t = String(s || '').trim(); const h = t.lastIndexOf('#'); if (h >= 0) t = t.slice(h + 1).split(/\s/)[0]; try { t = decodeURIComponent(t); } catch (e) { }
    if (!/^coll~/.test(t)) return null; const m = /^coll~([2-9A-HJKMNP-Z]{7,32}(?:\.[2-9A-HJKMNP-Z]{7,32}){0,2})~([A-Za-z0-9_-]{43})$/.exec(t);
    return m ? { ids: m[1].split('.'), key: m[2] } : { bad: true };
  }
  const CUT = 'This link is cut off or not whole. Ask for it again and copy all of it.' + NOT;
  async function fetchLink(link, store, J) { // -> the file, as a Blob
    if (link.bad) throw fail(CUT); if (!store) throw fail('This link needs the online store, which this page does not have. Open it on the public page.' + NOT);
    const got = [];
    for (let i = 0; i < link.ids.length; i++) {
      J.say(i / link.ids.length); if (J.stop) throw Object.assign(fail('Cancelled.' + NOT), { cancelled: true });
      let u; try { u = await store.get(link.ids[i]); }
      catch (e) { throw Object.assign(fail(e.store === 'unknown' ? 'A piece of this collection is missing from the online store. A new link may need a minute: try again shortly. If it still fails, ask for a new link.' + NOT : (e.message || 'The online store could not be reached.') + NOT), { again: true }); }
      if (u.length < 7 || u[0] !== 0x42 || u[1] !== 0x4C || u[2] !== 1 || u[3] !== PIECE || u[4] !== i) throw fail(CUT);
      if (u[5] !== link.ids.length) throw fail(CUT); got.push(u.subarray(6));
    }
    const all = F.join(got);
    try {
      const key = await crypto.subtle.importKey('raw', unb64u(link.key), 'AES-GCM', false, ['decrypt']);
      return new Blob([await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.subarray(0, 12), additionalData: AAD }, key, all.subarray(12))]);
    } catch (e) { throw fail(CUT); }
  }

  // ---------- the screen that shows a collection ----------
  let el = null, state = null, turn = 0, J = null;
  const h = (tag, attrs, ...kids) => { const e = document.createElement(tag); for (const k in attrs || {}) if (k === 'onclick') e.onclick = attrs[k]; else e.setAttribute(k, attrs[k]); for (const c of kids) if (c != null && c !== false) e.append(c); return e; };
  const size = n => n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
  const many = (n, one, more) => n + ' ' + (n === 1 ? one : more || one + 's');
  // the game's own script is closed to this one: what it can do for this screen it hands over itself (C.app, coll-app.js)
  const inApp = () => !!(window.FP && FP.ready && C.app);
  function screen() {
    if (el) return el;
    document.head.append(h('style', null, '#collIn{z-index:58}#collIn .sh-head [data-shut]{padding:0}#collIn .card{overflow-wrap:anywhere}#collIn h3{margin:0 0 4px;font:500 24px/1.25 var(--cond)}#collIn p{margin:6px 0}#collIn button.wide{display:block;width:100%;min-height:48px;margin-top:9px}#collIn ul{list-style:none;margin:0;padding:0}#collIn li{display:flex;gap:10px;align-items:center;justify-content:space-between;min-height:34px;padding:4px 0;border-top:1px solid rgba(90,70,40,.22);font:400 16px/1.35 var(--cond)}#collIn li small{flex:none;font-size:14px;color:var(--mute)}#collIn li button{min-height:44px;min-width:64px}#collIn progress{width:100%}#collIn input{width:100%}#collIn button.pri{background:linear-gradient(180deg,rgba(255,255,255,.22),rgba(255,255,255,.04) 30%,rgba(0,0,0,.16)),#8f5145;border-color:#6b3930;color:#fdf6e6}'));
    el = h('section', { id: 'collIn', class: 'sheet hidden', 'aria-label': 'A collection of books' });
    el.innerHTML = '<div class="sh-head"><h2>A collection</h2><button type="button" data-shut aria-label="Close"><svg class="i"><use href="#i-close"/></svg></button></div><div class="sh-body"></div>';
    el.querySelector('[data-shut]').onclick = close;   // (not data-close: the game takes those for its own, and this screen may stand before the game does)
    document.body.append(el); return el;
  }
  const body = () => screen().querySelector('.sh-body');
  function open() { screen(); if (inApp()) C.app.open(); else el.classList.remove('hidden'); }
  function close() {
    turn++; if (J) J.stop = true; state = null; C.wanted = null;
    if (!(inApp() && C.app.shut()) && el) el.classList.add('hidden');
    if (C.app && C.app.closed) C.app.closed();
  }
  function show(...kids) { body().replaceChildren(h('div', { class: 'card' }, ...kids)); body().scrollTop = 0; }
  function busy(words) {
    J = F.job(); const bar = h('progress', { max: '1', value: '0' }); J.say = f => { bar.value = f; };
    show(h('p', { role: 'status' }, words), bar, h('button', { type: 'button', class: 'wide', onclick: close }, 'Cancel')); return J;
  }
  function failed(e, again) {
    const why = e.why || 'This could not be opened: ' + e.message + NOT;
    if (!e.why && C.app) C.app.log('Collection: ' + e.message);
    state = { error: why }; show(h('p', { role: 'alert', id: 'clWhy' }, why), again && h('button', { type: 'button', class: 'wide pri', onclick: again }, 'Try again'), h('button', { type: 'button', class: 'wide', onclick: close }, 'Close'));
  }
  // get: () -> the file. done: called once it is shown
  async function present(get, done, password) {
    const me = ++turn; open(); state = { loading: true };
    try {
      const j = busy('Opening the collection\u2026'), blob = await get(j); if (me !== turn) return;
      if (!password) { const head = await F.header(blob); if (head.head.v === 2 && head.head.lock) return locked(() => Promise.resolve(blob), done); }
      const got = await look(blob, password || '', j); if (me !== turn) return;
      state = got; details(); if (done) done();
    } catch (e) {
      if (me !== turn || e.cancelled) return;
      if (e.password || e.locked) return locked(get, done, e.password && e.why);
      failed(e, e.again ? () => present(get, done, password) : null);
    }
  }
  function locked(get, done, why) {
    const pw = h('input', { type: 'password', id: 'clPw', autocomplete: 'current-password' }), go = () => { if (pw.value) present(get, done, pw.value); }; pw.onkeydown = e => { if (e.key === 'Enter') go(); };
    state = { locked: true }; show(why && h('p', { role: 'alert' }, why), h('label', { class: 'f' }, 'This collection is locked. Its password', pw), h('button', { type: 'button', class: 'wide pri', id: 'clOpen', onclick: go }, 'Open it'));
  }
  function details(reading) {
    const s = state, a = s.about, total = s.books.reduce((n, b) => n + b.size, 0);
    const also = [s.n.finds && many(s.n.finds, 'find'), s.n.marks && many(s.n.marks, 'bookmark'), s.n.pics && many(s.n.pics, 'picture')].filter(Boolean).join(', ');
    const act = (name, i) => { if (C.app) C.app[name](s, i); else { C.wanted = [name, s, i]; const b = body().querySelector('#clKeep'); if (b) b.textContent = 'One moment\u2026'; } };
    const rows = s.books.map((b, i) => h('li', null, h('span', null, b.title + (b.by ? ', ' + b.by : '')), h('small', null, size(b.size)), reading && h('button', { type: 'button', class: 'clRead', onclick: () => act('look', i) }, 'Read')));
    body().replaceChildren(
      h('div', { class: 'card' },
        h('h3', { id: 'clName' }, a.name), a.from && h('p', { id: 'clFrom' }, 'From ' + a.from), a.line && h('p', { id: 'clLine' }, a.line),
        h('p', { class: 'small', id: 'clSum' }, many(s.books.length, 'book') + ', ' + size(total) + (also ? ', and ' + also : '') + '.'),
        h('button', { type: 'button', class: 'wide pri', id: 'clKeep', onclick: () => act('keep') }, 'Put on my shelves'),
        h('button', { type: 'button', class: 'wide', id: 'clLook', onclick: () => { details(true); if (s.books.length === 1) act('look', 0); else body().querySelector('#clList').scrollIntoView({ block: 'start' }); } }, 'Just look'),
        h('p', { class: 'small' }, reading ? 'Read any of them. Nothing is kept.' : 'On your shelves they stay on this device, and only you see them.')),
      h('div', { class: 'card', id: 'clList' }, h('ul', null, ...rows)));
    if (!reading) body().scrollTop = 0;
  }

  const C = {
    LIMIT, recipe, find, mark, picture, book, each, look, seal, findLink, fetchLink, size, many, h,
    get state() { return state; }, app: null, wanted: null, open, close, failed, busy, details,
    showBlob: blob => present(() => Promise.resolve(blob)),
    // a link; store: the online store (a stand-in in the tests of the dev card)
    showLink(link, done, store) { const s = store === undefined ? (window.BabelShare && BabelShare.store) : store; return present(j => fetchLink(link, s, j), done); }
  };
  return C;
})();
window.BabelColl = BabelColl;

// ---------- a link in the address: the collection shows at once, on the first screen ----------
if (typeof document !== 'undefined' && document.getElementById('fpTop')) (function () {
  function arrive(url) {
    const at = String(url).indexOf('#'); if (at < 0) return false; const link = BabelColl.findLink(String(url).slice(at)); if (!link) return false;
    // the key leaves the address once the collection is open; until then a reload tries again
    BabelColl.showLink(link, () => { try { history.replaceState(history.state, '', location.pathname + location.search); } catch (e) { } });
    return true;
  }
  arrive(location.href);
  addEventListener('hashchange', e => { arrive(e.newURL || location.href); });
})();
