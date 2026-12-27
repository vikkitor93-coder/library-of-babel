// BabelStore: the site author's own books, their order on the shelves, and the room layout.
//
//   BabelStore.get(name)        Promise of JSON, or null when there is nothing. name: 'books' | 'layout'
//   BabelStore.set(name, obj)   Promise: keeps obj on this device. true = kept for good, false = only until the page is closed
//
// Three builds (build.py), told apart by BabelStore.kind:
//   'app'   the one-file page (inside the Claude app, and in tests). Everything stays on this device; nothing is fetched.
//   'site'  the public page. get() gives what the site author saved to the site. A visitor's own set() stays on that visitor's device,
//           and later saves by the site author are still taken in (merge below). No editing of the site author's things belongs on this page.
//   'dev'   the site author's page. set() is a draft on this device until "Save to site" (publish.js) puts it on the site.
// Also: published(name) what is on the site, changed() names with changes that are only on this device, discard(name), on(fn).
// Data that merges well: objects, arrays of objects that each have their own string `id`, arrays of different strings (an order).
// Anything else that was changed both here and on the site: the copy on this device wins.
// Code that only the site author should have (editing, deleting, saving) goes between /*@dev*/ and /*@/dev*/ (HTML: <!--@dev--> and
// <!--@/dev-->) in any source file: the public page is built without it.
window.BabelStore = (function () {
  'use strict';
  const B = window.BABEL_BUILD || {}, kind = B.kind === 'site' || B.kind === 'dev' ? B.kind : 'app';
  const NAMES = ['books', 'layout', 'lobby'], BRANCH = 'data';

  // which repository the page came from: given to build.py with --repo, else read off a github.io address
  function repo() {
    /*@dev*/ try { const r = localStorage.getItem('babel.dev.repo'); if (kind === 'dev' && r) return r; } catch (e) { } /*@/dev*/
    if (B.repo) return B.repo;
    const h = location.hostname, m = /^([a-z0-9-]+)\.github\.io$/i.exec(h); if (!m) return '';
    const seg = location.pathname.split('/').filter(Boolean); if (/\.html?$/i.test(seg[seg.length - 1] || '')) seg.pop(); if (kind === 'dev' && seg[seg.length - 1] === 'dev') seg.pop();
    return m[1] + '/' + (seg[0] || h);
  }

  // ---------- keeping things on this device: IndexedDB, else localStorage, else only while the page is open ----------
  const dbs = new Map();   // one for each player (keys.js), and the common one for what belongs to the device
  const open = name => dbs.get(name) || dbs.set(name, new Promise(res => { try { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = r.onblocked = () => res(null); setTimeout(() => res(null), 3000); } catch (e) { res(null); } })).get(name);
  async function tx(mode, k, fn) { const d = await open(BabelKeys.store(k).db); if (!d) throw new Error('no database'); return new Promise((res, rej) => { const t = d.transaction('kv', mode), q = fn(t.objectStore('kv')); t.oncomplete = () => res(q.result); t.onerror = t.onabort = () => rej(t.error); }); }
  const mem = new Map();
  async function read(k) {
    if (mem.has(k)) return mem.get(k);
    let v; try { v = await tx('readonly', k, s => s.get(k)); } catch (e) { }
    if (v === undefined) try { const s = localStorage.getItem(BabelKeys.store(k).ls); if (s != null) v = JSON.parse(s); } catch (e) { }
    if (!mem.has(k)) mem.set(k, v === undefined ? null : v); return mem.get(k);
  }
  async function write(k, v) {
    if (BabelKeys.frozen) return true; mem.set(k, v); const ls = BabelKeys.store(k).ls;
    try { await tx('readwrite', k, s => v == null ? s.delete(k) : s.put(v, k)); try { localStorage.removeItem(ls); } catch (e) { } return true; }
    catch (e) { try { await tx('readwrite', k, s => s.delete(k)); } catch (x) { } try { if (v == null) localStorage.removeItem(ls); else localStorage.setItem(ls, JSON.stringify(v)); return true; } catch (x) { return false; } }
  }

  // ---------- taking in changes from both sides: base = what this device started from, mine = here, theirs = on the site ----------
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k), isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  function eq(a, b) {
    if (a === b) return true; if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
    const k = Object.keys(a); return k.length === Object.keys(b).length && k.every(x => has(b, x) && eq(a[x], b[x]));
  }
  const unique = a => new Set(a).size === a.length;
  function listKey(lists) { // how to tell the entries of a list apart, or null when it has to be taken as one value
    if (lists.every(a => a.every(x => isObj(x) && typeof x.id === 'string') && unique(a.map(x => x.id)))) return x => x.id;
    if (lists.every(a => a.every(x => typeof x === 'string') && unique(a))) return x => x;
    return null;
  }
  function merge(base, mine, theirs) { // undefined = not there
    if (eq(mine, base)) return theirs; if (eq(theirs, base) || eq(mine, theirs)) return mine;
    if (isObj(mine) && isObj(theirs)) {
      const b = isObj(base) ? base : {}, out = {};
      for (const k of new Set(Object.keys(theirs).concat(Object.keys(mine)))) { const v = merge(has(b, k) ? b[k] : undefined, has(mine, k) ? mine[k] : undefined, has(theirs, k) ? theirs[k] : undefined); if (v !== undefined) out[k] = v; }
      return out;
    }
    if (Array.isArray(mine) && Array.isArray(theirs)) { const b = Array.isArray(base) ? base : [], id = listKey([b, mine, theirs]); if (id) return mergeList(b, mine, theirs, id); }
    return mine;
  }
  function mergeList(base, mine, theirs, id) {
    const map = a => new Map(a.map(x => [id(x), x])), Bm = map(base), M = map(mine), Tm = map(theirs);
    const iMoved = !eq(mine.map(id).filter(k => Bm.has(k)), base.map(id).filter(k => M.has(k)));   // whose order: mine if I moved things about
    const first = iMoved ? mine : theirs, second = (iMoved ? theirs : mine).map(id), order = first.map(id), seen = new Set(order);
    second.forEach((k, i) => { if (seen.has(k)) return; let at = -1; for (let j = i - 1; j >= 0 && at < 0; j--) at = order.indexOf(second[j]); order.splice(at + 1, 0, k); seen.add(k); });   // the other side's new ones go after their neighbour
    return order.map(k => merge(Bm.get(k), M.get(k), Tm.get(k))).filter(v => v !== undefined);
  }

  // ---------- what is on the site ----------
  // Nothing there, no network, or a repository that is still private: all of these are quiet, and the page starts with what it has.
  const clone = v => v == null ? null : JSON.parse(JSON.stringify(v));
  const pubKey = name => 'pub.' + repo() + '.' + name;
  async function fetchJSON(url, headers) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 6000);
    try { const r = await fetch(url, { cache: 'no-cache', headers, signal: c.signal }); if (r.status === 404) return { v: null }; if (!r.ok) throw new Error('HTTP ' + r.status); return { v: await r.json() }; }
    finally { clearTimeout(t); }
  }
  async function fetchPublished(name) {
    const R = repo(); if (!R || !NAMES.includes(name)) return null;
    const kept = await read(pubKey(name)); let got = null;
    /*@dev*/
    if (kind === 'dev') try { // the site author's page asks GitHub itself: the plain file address can be 5 minutes behind
      let tok = ''; try { tok = sessionStorage.getItem('babel.dev.token') || localStorage.getItem('babel.dev.token') || ''; } catch (e) { }
      got = await fetchJSON('https://api.github.com/repos/' + R + '/contents/' + name + '.json?ref=' + BRANCH, Object.assign({ Accept: 'application/vnd.github.raw+json' }, tok ? { Authorization: 'Bearer ' + tok } : {}));
      // to somebody without the key a private repository looks exactly like an empty one: keep what this device saw
      if (got.v === null && !tok && kept && kept.v != null) return kept.v;
    } catch (e) { }
    /*@/dev*/
    if (!got) try { // no headers of our own here: this address refuses them
      // what this device saw last time opens the page at once: the net gets a short moment, then the kept copy is taken, and what comes later is kept for the next opening
      const ask = fetchJSON('https://raw.githubusercontent.com/' + R + '/' + BRANCH + '/' + name + '.json'); got = kept && kind === 'site' ? await Promise.race([ask, new Promise(r => setTimeout(r, 300, 'late'))]) : await ask;
      if (got === 'late') { ask.then(x => write(pubKey(name), { v: x.v, at: Date.now() }), () => { }); return kept.v; }
      if (kept && kept.saved && Date.now() - kept.at < 360000) return kept.v;   // saved from this device a moment ago: that address may still show the old one
    } catch (e) { }
    if (!got) return kept ? kept.v : null;   // no network: the last one seen
    write(pubKey(name), { v: got.v, at: Date.now() }); return got.v;
  }
  const pubs = {}, seen = {};
  const published = name => kind === 'app' ? Promise.resolve(null) : pubs[name] || (pubs[name] = fetchPublished(name).catch(() => null));

  // ---------- get and set ----------
  const recKey = name => kind + '.' + name, subs = [];
  const emit = name => subs.forEach(f => { try { f(name); } catch (e) { console.error(e); } });
  let chain = Promise.resolve();   // writes happen in the order they were asked for
  async function get(name) {
    await chain; const pub = await published(name), rec = await read(recKey(name)); seen[name] = pub;
    if (!rec) return clone(pub);
    const v = kind === 'app' ? rec.v : merge(rec.base, rec.v, pub); return v === undefined ? null : clone(v);
  }
  function set(name, obj) {
    let v; try { v = clone(obj); } catch (e) { return Promise.reject(e); }
    const p = chain.then(async () => {
      // base = the site's copy that the caller was working from (never waits for the network)
      let base = null; if (kind !== 'app') { if (name in seen) base = seen[name]; else { const k = await read(pubKey(name)); base = k ? k.v : null; } }
      const ok = await write(recKey(name), kind !== 'app' && eq(v, base) ? null : { v, base: clone(base), t: Date.now() });
      emit(name); return ok;
    });
    chain = p.catch(() => { }); return p;
  }
  async function changed() {
    await chain; const out = [];
    for (const n of NAMES) { const rec = await read(recKey(n)); if (!rec) continue; const pub = await published(n); if (kind === 'app' || !eq(merge(rec.base, rec.v, pub), pub)) out.push(n); }
    return out;
  }
  async function discard(name) { await chain; await write(recKey(name), null); emit(name); }

  // ---------- the room layout is kept as what differs from the standard one, so that later changes to the game still arrive ----------
  const layout = {
    pack(tpl) {
      const D = SEGT.DEFAULT, t = SEGT.clean(tpl), g = {}, ch = {}, del = [], mine = new Map(t.objects.map(o => [o.id, o])), std = new Set(D.objects.map(o => o.id));
      for (const k in t.g) if (!eq(t.g[k], D.g[k])) g[k] = t.g[k];
      D.objects.forEach(d => { const o = mine.get(d.id); if (!o) { del.push(d.id); return; } const c = {}; for (const k in o) if (!eq(o[k], d[k])) c[k] = o[k]; if (Object.keys(c).length) ch[d.id] = c; });
      return { kind: 'babel-layout', v: 2, name: t.name, g, set: ch, add: t.objects.filter(o => !std.has(o.id)), del };
    },
    unpack(p) {
      if (!p) return null; if (p.objects) return SEGT.clean(p);   // a whole layout, as "Export JSON" writes it
      if (p.kind !== 'babel-layout') throw new Error('not a room layout');
      const t = SEGT.clone(SEGT.DEFAULT), del = new Set(p.del || []); Object.assign(t.g, p.g || {});
      t.objects = t.objects.filter(o => !del.has(o.id)); t.objects.forEach(o => { let c = (p.set || {})[o.id];
        if (c && o.id === 'kiosk' && !(p.v >= 2)) { c = Object.assign({}, c); ['anchor', 'fit', 'pos', 'rot', 'size', 'scale'].forEach(k => delete c[k]); }   // saved for the old counter at the railing: its place means nothing in the wall
        if (c) Object.assign(o, c, { id: o.id }); });
      const ids = new Set(t.objects.map(o => o.id)); (p.add || []).forEach(o => { if (o && !ids.has(o.id)) t.objects.push(o); });
      return SEGT.clean(t);
    }
  };

  if (kind !== 'app') NAMES.forEach(published);   // ask early: the page wants them when it starts
  const api = { kind, canEdit: kind !== 'site', NAMES, get, set, published, changed, discard, on: f => { subs.push(f); }, layout, merge };
  /*@dev*/
  // for publish.js only: the drafts, and what is now on the site
  api.draft = { repo, BRANCH, eq, read: n => chain.then(() => read(recKey(n))), write: (n, rec) => { const p = chain.then(() => write(recKey(n), rec)); chain = p.catch(() => { }); return p; },
    saved(name, v) { pubs[name] = Promise.resolve(v); seen[name] = v; return write(pubKey(name), { v, at: Date.now(), saved: true }); },
    forget() { NAMES.forEach(n => { delete pubs[n]; delete seen[n]; }); }, emit };
  /*@/dev*/
  return api;
})();
