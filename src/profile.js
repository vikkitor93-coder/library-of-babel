// =====================================================================
// Your profile: the name, what is kept here, one file with all of it (save, restore), several players on one device, start afresh.
// Which keys are the player's: keys.js. Nothing here sends anything anywhere.
//
// The file (.babel) and how it is written and checked: babelfile.js. A profile is version 1 of it.
// Restoring writes into a new, empty place on the device and only then moves the player there: a broken file or a full device changes nothing.
// =====================================================================
const BabelProfile = (function () {
  'use strict';
  const K = window.BabelKeys, F = window.BabelFile, FORMAT = 1, KINDS = ['app', 'site', 'dev'];
  const { BAD, isObj, fail, BROKEN, rest, parse, job, going, write } = F;
  let testFull = false;   // dev: the next restore meets a full device
  const read = (f, password, J, take, onlyAbout) => F.read(f, password, J, take, onlyAbout, { v: FORMAT, check });

  // ---------- is a part what it says it is? Never trusted: it came in a file ----------
  const ID = /^[A-Za-z0-9_:.,|~-]{1,90}$/, id = x => typeof x === 'string' && ID.test(x) && !BAD(x);
  const NUM = ['side', 'shelf', 'vol', 'page', 'words', 'df', 'ds', 'across', 'down', 'frames', 'shots', 'fw', 'fh', 'width', 'height', 'x', 'y', 'z', 'yaw', 'pitch'];
  const LISTS = ['own', 'rbtemp', 'finds', 'bm', 'recent', 'notes', 'caps', 'hung', 'sentPics', 'sentBooks', 'shared', 'freported', 'reported', 'myNames'];
  const MAPS = ['lay', 'life', 'read', 'lang', 'front', 'rbref', 'sent', 'presets', 'tweaks', 'state', 'before-square', 'mpMe', 'collas'];
  function walk(v, depth, draft) {
    if (depth > 40) throw fail(BROKEN); if (!v || typeof v !== 'object' || ArrayBuffer.isView(v)) return;
    for (const k of Object.keys(v)) {
      const x = v[k]; if (BAD(k)) throw fail(BROKEN);
      if (x != null && !draft && NUM.includes(k) && typeof x !== 'number') throw fail(BROKEN);
      if (x != null && (k === 'img' || k === 'pic') && !(typeof x === 'string' && /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]*$/.test(x))) throw fail(BROKEN);
      if (x != null && k === 'preview' && !(typeof x === 'string' && /^[A-Za-z0-9+/=]*$/.test(x))) throw fail(BROKEN);
      walk(x, depth + 1, draft);
    }
  }
  const known = p => p.t === 'ls' ? K.match(K.PROFILE, p.k) && !p.k.startsWith('own.') : p.t === 'db' ? K.match(K.PLACES, p.k) : p.t === 'store' ? p.k === 'layout' || p.k === 'lobby' : false;
  function check(p) {
    const no = () => { throw fail(BROKEN); }, v = p.v;
    if (typeof p.k !== 'string' || !['ls', 'db', 'store'].includes(p.t)) no();
    if (!known(p)) return;   // something a newer page keeps: it is left out, never written
    if (p.t === 'db') {
      if (!id(p.k)) no();
      if (p.k.startsWith('own:')) { if (typeof v !== 'string') no(); return; }
      if (!isObj(v)) no(); if (p.k === 'paint-meta' && !(Array.isArray(v.keys) && v.keys.every(x => ['string', 'number'].includes(typeof x)) && typeof v.nx === 'number' && typeof v.ny === 'number')) no();
      return;
    }
    if (p.t === 'store') { if (!isObj(v)) no(); walk(v, 0, true); return; }
    if (v === null) return;
    if (LISTS.includes(p.k) && !Array.isArray(v) || MAPS.includes(p.k) && !isObj(v)) no();
    if (['who', 'fname', 'painter', 'paper', 'ink', 'giver'].includes(p.k) && !(typeof v === 'string' && v.length <= 200)) no();
    if ((p.k === 'rsize' || p.k === 'seed' || p.k === 'timeRate') && typeof v !== 'number') no();
    if (p.k === 'open' && !(typeof v === 'string' && v.length <= 20)) no();
    if (['own', 'rbtemp', 'finds', 'hung', 'sentPics', 'sentBooks'].includes(p.k) && !v.every(x => isObj(x) && id(x.id))) no();
    if ((p.k === 'sentPics' || p.k === 'sentBooks') && !v.every(x => (x.key == null || /^[0-9a-f]{32}$/.test(x.key)) && (x.of == null || typeof x.of === 'string' && x.of.length <= 600))) no();
    if (p.k === 'own' || p.k === 'rbtemp') { if (!v.every(x => typeof x.title === 'string')) no(); }
    if (p.k === 'myNames' && !v.every(x => isObj(x) && typeof x.name === 'string' && /^[a-z0-9-]{3,40}$/.test(x.name) && typeof x.secret === 'string' && /^[0-9a-f]{32}$/.test(x.secret) && typeof x.code === 'string' && x.code.length <= 200)) no();
    if (p.k === 'finds' && !v.every(x => typeof x.name === 'string' && isObj(x.ref))) no();
    if (p.k === 'bm' && !v.every(x => isObj(x) && typeof x.name === 'string' && isObj(x.r) && (x.set == null || id(x.set)))) no();
    if (p.k === 'lay') {
      if (v.shelves != null && !(Array.isArray(v.shelves) && v.shelves.every(s => isObj(s) && /^s[a-z0-9]+$/.test(s.id)))) no();
      if (v.gone != null && !(Array.isArray(v.gone) && v.gone.every(id))) no();
      if (v.order != null && !(isObj(v.order) && Object.values(v.order).every(a => Array.isArray(a) && a.every(id)))) no();
      if (v.edits != null && !(isObj(v.edits) && Object.keys(v.edits).every(k => id(k) && isObj(v.edits[k])))) no();
    }
    if (p.k === 'tweaks' && !Object.values(v).every(x => x == null || typeof x === 'number' || typeof x === 'boolean' || typeof x === 'string' && /^#?[\w -]{0,32}$/.test(x))) no();
    walk(v, 0, p.k === 'tpl' || p.k === 'tpl.draft' || p.k === 'presets');
  }

  // ---------- the places on the device ----------
  const bases = new Map();
  function base(name, store) {
    let p = bases.get(name);
    if (!p) bases.set(name, p = new Promise((res, rej) => { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => r.result.createObjectStore(store); r.onsuccess = () => res(r.result); r.onerror = r.onblocked = () => rej(r.error || new Error('blocked')); setTimeout(() => rej(new Error('no database')), 4000); }));
    return p;
  }
  async function dbDo(name, store, mode, fn) { const d = await base(name, store); return new Promise((res, rej) => { const t = d.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => rej(t.error || new Error('not kept')); }); }
  const PL = 'places', KV = 'kv';
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsJSON = k => { try { return JSON.parse(lsGet(k)); } catch (e) { return null; } };
  function lsNames(prefix) { const out = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(prefix)) out.push(k.slice(prefix.length)); } return out.sort(); }
  const FULL = 'This device has no room for it. Nothing was changed.';
  // one slot, to write into
  function writer(slot) {
    const N = K.names(slot); let n = 0, noDB = false;
    const full = () => { if (testFull && ++n > 2) throw fail(FULL); };
    return {
      N,
      ls(k, v) { full(); try { localStorage.setItem(N.ls + k, JSON.stringify(v)); } catch (e) { throw fail(FULL); } },
      async db(k, v) {
        full(); if (!noDB) try { await dbDo(N.db, PL, 'readwrite', s => s.put(v, k)); return; } catch (e) { if (e && e.name === 'QuotaExceededError') throw fail(FULL); noDB = true; }
        if (k.startsWith('own:')) this.ls('own.' + k.slice(4), v); else throw fail(FULL);   // where there is no database, texts go into the small storage
      },
      async get(k) { let v; try { v = await dbDo(N.db, PL, 'readonly', s => s.get(k)); } catch (e) { } if (v === undefined && k.startsWith('own:')) v = lsJSON(N.ls + 'own.' + k.slice(4)); return v == null ? undefined : v; },
      async store(k, v) { full(); try { await dbDo(N.sdb, KV, 'readwrite', s => s.put({ v, base: null, t: Date.now() }, k)); } catch (e) { try { localStorage.setItem(N.sls + k, JSON.stringify({ v, base: null, t: Date.now() })); } catch (x) { throw fail(FULL); } } }
    };
  }
  // everything of the player in one slot goes away. The device's own things stay
  async function wipe(slot) {
    const N = K.names(slot);
    for (const k of lsNames(N.ls)) if (K.kindOf(k) !== 'device' || ['stored', 'unsaved', 'filed', 'nudged', 'nums', 'last'].includes(k)) localStorage.removeItem(N.ls + k);
    const records = KINDS.map(x => x + '.books').concat('app.layout', 'app.lobby');
    for (const k of records) localStorage.removeItem(N.sls + k);
    try { await dbDo(N.db, PL, 'readwrite', s => s.clear()); } catch (e) { }
    try { await dbDo(N.sdb, KV, 'readwrite', s => { for (const k of records) s.delete(k); }); } catch (e) { }
  }

  // ---------- what is here now, as parts ----------
  const lean = t => { const o = Object.assign({}, t); for (const k of K.GFX) delete o[k]; return o; };
  async function present() {
    await MyB.loaded; if (!K.frozen) { saveNow(); saveBooks(); }
    const N = K.names(K.slot), live = { own: FP.own, finds: FP.finds, lay: FP.lay }, parts = [], names = new Set(lsNames(N.ls).filter(k => K.kindOf(k) === 'profile' && !k.startsWith('own.')));
    for (const k in live) if (live[k].length || Object.keys(live[k]).length) names.add(k);
    for (const k of [...names].sort()) {
      let v = k in live ? live[k] : lsJSON(N.ls + k); if (k === 'tweaks' && isObj(v)) v = lean(v);
      if (v !== null) parts.push({ t: 'ls', k, load: () => v });
    }
    let keys = []; try { keys = (await dbDo(N.db, PL, 'readonly', s => s.getAllKeys())) || []; } catch (e) { }
    keys = keys.filter(k => typeof k === 'string' && K.match(K.PLACES, k));
    for (const k of lsNames(N.ls + 'own.')) if (!keys.includes('own:' + k)) keys.push('own:' + k);
    const W = writer(K.slot);
    for (const k of keys.sort()) parts.push({ t: 'db', k, load: async () => { const v = await W.get(k); if (v === undefined) throw fail('Something kept here could not be read (' + k + ').'); return v; } });
    if (window.BabelStore && BabelStore.kind === 'app') for (const k of ['layout', 'lobby']) { const v = await BabelStore.get(k); if (v) parts.push({ t: 'store', k, load: () => v }); }
    return parts;
  }
  async function counts(parts) {
    const c = { books: FP.own.length, bookmarks: (lsJSON(K.ls('bm')) || []).length, finds: FP.finds.length, pictures: (lsJSON(K.ls('hung')) || []).length + (parts.some(p => p.k === 'paint-meta') ? 1 : 0), notes: (lsJSON(K.ls('notes')) || []).length + (lsJSON(K.ls('caps')) || []).length, life: FP.life ? 1 : 0, settings: parts.some(p => ['tweaks', 'rsize', 'paper', 'easyread', 'imm', 'ink', 'open', 'timeRate'].includes(p.k)) ? 1 : 0, place: parts.some(p => p.k === 'state') ? 1 : 0 };
    return c;
  }
  const myName = () => String(LS.get('who', '') || '').slice(0, 40);
  async function makeFile(password, J) {
    const parts = await present(), about = { name: myName(), made: new Date().toISOString(), app: VERSION, counts: await counts(parts) };
    return write(parts, about, password, J);
  }
  const fileName = name => 'Library of Babel - ' + (String(name || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim() || 'my profile') + '.babel';

  // ---------- restoring. mode: 'add' | 'replace'. Returns what was left out ----------
  const hash = s => { let a = 2166136261, b = 52711; for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 16777619); b = Math.imul(b ^ s.charCodeAt(i), 2246822519); } return s.length + ':' + (a >>> 0) + ':' + (b >>> 0); };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const union = (mine, theirs, key, max) => { const have = new Set(mine.map(key)), out = mine.concat(theirs.filter(x => !have.has(key(x)) && have.add(key(x)))); return max ? out.slice(0, max) : out; };
  // two sets of the small things into one: what is here wins, what is only in the file is added
  function merge(mine, theirs, map) { // map: ids of the file's books that are kept under another name here
    const out = Object.assign({}, theirs, mine), both = k => mine[k] != null && theirs[k] != null, to = x => map.get(x) || x;
    const books = (k) => { const L = (mine[k] || []).slice(), have = new Set(L.map(x => x.id)), given = new Set(L.filter(x => x.from).map(x => x.from + ' ' + x.sid)); for (const b of theirs[k] || []) { if (b.from && given.has(b.from + ' ' + b.sid)) continue; const x = Object.assign({}, b, { id: to(b.id) }); if (!have.has(x.id)) { have.add(x.id); L.push(x); } } return L; };
    for (const k of ['own', 'rbtemp']) if (both(k)) out[k] = books(k); else if (theirs[k]) out[k] = theirs[k].map(b => Object.assign({}, b, { id: to(b.id) }));
    if (theirs.finds) {
      const L = (mine.finds || []).slice();
      for (const f of theirs.finds) {
        const x = JSON.parse(JSON.stringify(f)); if (x.ref && x.ref.w) x.ref.w[0] = to(x.ref.w[0]);
        const old = L.find(o => o.id === x.id); if (old && same(old, x) || L.some(o => o.name === x.name && same(o.ref, x.ref))) continue;
        if (old) { let n = 1; while (L.some(o => o.id === x.id + 'c' + n)) n++; x.id += 'c' + n; }
        L.push(x);
      }
      out.finds = L;
    }
    if (theirs.lay) {
      const a = mine.lay || {}, b = theirs.lay, order = Object.assign({}, a.order);
      for (const r in b.order || {}) { const L = (order[r] || []).slice(); for (const x of b.order[r].map(to)) if (!L.includes(x) && !Object.values(order).some(q => q.includes(x))) L.push(x); order[r] = L; }
      const edits = Object.assign({}, b.edits, a.edits);
      out.lay = { shelves: union(a.shelves || [], b.shelves || [], s => s.id), order, gone: mine.lay ? (a.gone || []) : (b.gone || []), edits };
    }
    if (both('bm')) out.bm = union(mine.bm, theirs.bm, b => JSON.stringify([b.name, b.r, b.side, b.shelf, b.vol, b.page]));
    if (both('myNames')) {   // one of each name; where this device has lost one and the file has not, the file's
      const by = new Map(mine.myNames.map(x => [x.name, x])); for (const x of theirs.myNames) { const old = by.get(x.name); if (!old || old.st === 'lost' && x.st !== 'lost') by.set(x.name, x); } out.myNames = [...by.values()];
    }
    for (const [k, max] of [['recent', 8], ['notes', 20], ['caps', 12], ['hung', 12], ['sentPics', 100], ['sentBooks', 100], ['shared', 4], ['freported', 200], ['reported', 200]]) if (both(k)) out[k] = union(mine[k], theirs[k], x => k === 'recent' ? x.t : x && x.id != null ? x.id : JSON.stringify(x), max);
    for (const k of ['sentPics', 'sentBooks']) if (both(k)) out[k] = out[k].map(x => x.key ? x : theirs[k].find(y => y.id === x.id && y.key) || x);   // a key that only one side has is not lost
    for (const k of ['read', 'lang', 'front', 'rbref', 'sent', 'presets', 'tweaks']) if (both(k)) out[k] = Object.assign({}, theirs[k], mine[k]);
    for (const [from, id] of map) for (const k of ['rbref', 'sent']) if (out[k] && theirs[k] && theirs[k][from] && !out[k][id]) out[k][id] = theirs[k][from];
    return out;
  }
  async function restore(file, password, mode, J) {
    J = J || job();
    const half = (a, b) => ({ get stop() { return J.stop; }, say: f => J.say(a + f * (b - a)) });
    // first all of it is read and checked, and nothing is written
    await read(file, password, half(0, mode === 'add' ? 0.35 : 0.45));
    const P = K.players(), slot = 's' + Date.now().toString(36), W = writer(slot), small = {}, map = new Map(), texts = new Map(), mine = new Map(), left = [], stores = {};
    try {
      localStorage.setItem('babel.told', JSON.stringify({ slot }));   // if the page is closed half way, the half is thrown away at the next start
      const before = await present();
      if (mode === 'add') for (let i = 0; i < before.length; i++) {
        await going(J, 0.35 + 0.2 * i / before.length);
        const p = before[i], v = await p.load();
        if (p.t === 'ls') mine.set(p.k, v); else if (p.t === 'store') stores[p.k] = v;
        else { await W.db(p.k, v); if (p.k.startsWith('own:') && !p.k.slice(4).includes(':')) texts.set(hash(v), p.k.slice(4)); }
      }
      const titles = new Map((FP.own.concat(FP.temp)).map(o => [o.id, o.title])), fileTitles = new Map();
      const hasPaint = mode === 'add' && before.some(p => p.k === 'paint-meta');
      const about = await read(file, password, half(mode === 'add' ? 0.55 : 0.45, 0.97), async p => {
        if (!known(p)) { left.push(p.k); return; }
        if (p.t === 'ls') { small[p.k] = p.v; if (p.k === 'own' || p.k === 'rbtemp') for (const o of p.v || []) fileTitles.set(o.id, o.title); return; }
        if (p.t === 'store') { if (!stores[p.k]) stores[p.k] = p.v; return; }
        if (mode === 'replace') { await W.db(p.k, p.v); return; }
        if (p.k.startsWith('paint-')) { if (!hasPaint) await W.db(p.k, p.v); return; }
        const old = await W.get(p.k);
        if (!p.k.startsWith('own:')) { if (old === undefined) await W.db(p.k, p.v); return; }
        const bid = p.k.slice(4);
        if (bid.includes(':')) { if (old === undefined) await W.db(p.k, p.v); return; }   // a changed text of a book of the page: the one here stays
        if (old === p.v) return;
        const twin = texts.get(hash(p.v));
        if (old === undefined && twin && titles.get(twin) === fileTitles.get(bid)) { map.set(bid, twin); return; }   // the same book under another number
        let to = bid;
        if (old !== undefined) { let n = 1, q; while ((q = await W.get('own:' + bid + 'c' + n)) !== undefined && q !== p.v) n++; to = bid + 'c' + n; map.set(bid, to); if (q === p.v) return; }
        await W.db('own:' + to, p.v);
      });
      let out = small;
      if (mode === 'add') out = merge(Object.fromEntries(mine), small, map);
      // the picture settings that suit this machine stay with it
      const t = lsJSON(K.ls('tweaks')); if (isObj(t)) { const g = {}; for (const k of K.GFX) if (k in t) g[k] = t[k]; if (Object.keys(g).length) out.tweaks = Object.assign({}, out.tweaks, g); }
      if (out.who == null && about.name) out.who = String(about.name).slice(0, 40);
      for (const k in out) if (out[k] !== null && K.match(K.PROFILE, k)) W.ls(k, out[k]);
      // the shelves as the store wants them (mybooks.js), without the texts: those are there already
      const lay = out.lay || {}, books = { v: 1, own: out.own || [], finds: out.finds || [], shelves: lay.shelves || [], order: lay.order || {}, gone: lay.gone || [], edits: lay.edits || {} };
      for (const kind of KINDS) await W.store(kind + '.books', books);
      for (const k in stores) await W.store('app.' + k, stores[k]);
      W.ls('stored', 1); const filed = lsJSON(K.ls('filed')) || (mode === 'replace' ? Date.parse(about.made) || Date.now() : 0); if (filed) W.ls('filed', filed); const nudged = lsJSON(K.ls('nudged')); if (nudged) W.ls('nudged', nudged);
      await going(J, 0.99);
    } catch (e) { testFull = false; await wipe(slot); try { localStorage.removeItem('babel.told'); } catch (x) { } throw e && e.why ? e : e && e.name === 'QuotaExceededError' ? fail(FULL) : e; }
    await move(P, slot, mode === 'add' ? 'Added what was in the file.' : 'Your profile is restored.');
    return { left };
  }
  // the player here moves to another slot, the old one is emptied, and the page is loaded anew
  async function move(P, slot, say) {
    const old = K.slot; K.frozen = true;
    try { const me = P.list.find(x => x.id === P.now); me.slot = slot; K.keep(P); } catch (e) { K.frozen = false; await wipe(slot); throw fail(FULL); }
    await wipe(old); leave(say);
  }
  function leave(say) { try { localStorage.setItem('babel.told', JSON.stringify({ say })); } catch (e) { } if (!api.stay) location.reload(); }
  const newSlot = () => 's' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  async function afresh() {
    const P = K.players(), slot = newSlot(), W = writer(slot), name = myName(); if (name) W.ls('who', name);
    await move(P, slot, 'Started afresh.');
  }
  function toPlayer(pid) {
    const P = K.players(); if (!P.list.some(x => x.id === pid) || pid === P.now) return;
    saveNow(); saveBooks(); K.frozen = true; P.now = pid; K.keep(P); leave('Now playing: ' + nameOf(P.list.find(x => x.id === pid), P) + '.');
  }
  function addPlayer(name) {
    const P = K.players(), slot = newSlot(), pid = slot; writer(slot).ls('who', String(name).slice(0, 40));
    P.list.push({ id: pid, slot }); K.keep(P); toPlayer(pid);
  }
  const nameOf = (x, P) => String(lsJSON(K.names(x.slot).ls + 'who') || '') || 'Player ' + (P.list.indexOf(x) + 1);
  function rename(name) {
    name = String(name).replace(/\s+/g, ' ').trim().slice(0, 40); LS.set('who', name);
    if (name) { LS.set('fname', name); const m = LS.get('mpMe', null); if (m) { m.name = name.slice(0, 16); LS.set('mpMe', m); if (typeof MP !== 'undefined' && MP.state === 'on') mpSay(['me', { name: m.name, look: m.look }]); } }
  }

  // ---------- only on this device, or shown to everyone ----------
  const STATE = { private: 'Only on this device', shown: 'Shown to everyone', waiting: 'Waits for a look', old: 'An earlier text is shown to everyone' };
  function stateOf(bid) {
    const sent = LS.get('sent', {}), ref = LS.get('rbref', {})[bid], s = sent[bid] || ref && sent[ref.src + '|' + ref.id];
    if (!s) return 'private';
    const listed = window.BabelFound && BabelFound.entries().some(e => e.id === s.id), shown = s.status === 'shown' || listed, o = FP.own.find(x => x.id === bid);
    return !shown ? 'waiting' : o && !ref && o.at > s.at ? 'old' : 'shown';
  }
  function mark(b) {
    if (!b || b.kind !== 'own' && b.kind !== 'find') return '';
    if (FP.given(b.id)) return '<p class="meta pf-mark" data-s="private">Received. Only on this device</p>';
    const w = b.find && b.find.ref && b.find.ref.w, s = stateOf(w && /^own/.test(w[0]) ? w[0] : b.id);
    return '<p class="meta pf-mark" data-s="' + s + '">' + STATE[s] + '</p>';
  }
  function sent(key, j) {
    if (!key || !j || !j.id) return; const all = LS.get('sent', {}); all[key] = { id: String(j.id), status: j.status === 'shown' ? 'shown' : 'waiting', at: Date.now() }; LS.set('sent', all);
    if (FP.on) FP.draw();
  }
  let asked = false;
  function keepSafe() { if (asked) return; asked = true; try { const s = navigator.storage; if (s && s.persist) s.persisted().then(y => { if (!y) return s.persist(); }).catch(() => { }); } catch (e) { } }

  // ---------- the menu's page ----------
  const esc_ = esc;
  $('finder').insertAdjacentHTML('beforebegin', '<section id="profileSheet" class="sheet hidden" aria-label="Your profile"><div class="sh-head"><button type="button" data-back class="hidden" aria-label="Back"><svg class="i"><use href="#i-back"/></svg>Back</button><h2>Your profile</h2><button type="button" data-close aria-label="Close"><svg class="i"><use href="#i-close"/></svg></button></div><div class="sh-body">'
    + '<div class="card"><label class="f">Your name<input id="pfName" maxlength="40" autocomplete="off"></label><p class="small">Used in the lobby and when you send something in.</p><button type="button" class="wide" id="pfLook">How you look: to the mirror in the lobby</button></div>'
    + '<div class="card"><div class="big">What is in it</div><div id="pfHas"></div></div>'
    + '<div class="card"><div class="big">Save to a file</div><p class="small" style="margin-top:0">One file with all of it. Keep it somewhere safe.</p><label class="chk"><input type="checkbox" id="pfLock"> Lock it with a password</label>'
    + '<div id="pfPwBox" class="hidden"><label class="f">Password<input type="password" id="pfPw" autocomplete="new-password"></label><label class="f">The same again<input type="password" id="pfPw2" autocomplete="new-password"></label><p class="small"><b>A forgotten password cannot be recovered.</b> Without it the file cannot be opened.</p></div>'
    + '<button type="button" class="wide pri" id="pfSave">Save to a file</button><div id="pfOut"></div></div>'
    + '<div class="card"><div class="big">Restore from a file</div><button type="button" class="wide" id="pfPick">Choose a file</button><input type="file" id="pfFile" class="hidden"><div id="pfIn"></div></div>'
    + '<div id="pfWork" class="card hidden" role="status"><p id="pfDoing"></p><progress id="pfProg" max="1" value="0" style="width:100%"></progress><button type="button" id="pfStop">Cancel</button></div>'
    + '<p id="pfMsg" role="status"></p>'
    + '<div class="card"><div class="big">Players on this device</div><div id="pfPlayers"></div><button type="button" class="wide" id="pfNew">New player</button></div>'
    + '<div class="card"><label class="chk"><input type="checkbox" id="pfNudge"> Remind me to save a file</label><button type="button" class="wide" id="pfFresh">Start afresh</button></div></div></section>');
  $('bFront').insertAdjacentHTML('afterend', '<button type="button" id="bProfile"><b>Your profile</b><span>Your name and your things, saved to a file</span></button>');
  document.head.insertAdjacentHTML('beforeend', '<style>#bProfile{display:block;width:100%;text-align:left;margin:0 0 12px;padding:9px 14px;min-height:48px}#bProfile b{display:block;font-weight:500}#bProfile span{display:block;font-size:14px;color:var(--mute)}'
    + '#profileSheet label.f{display:block;margin:8px 0}#profileSheet .wide{display:block;width:100%;min-height:48px;margin-top:9px}#profileSheet label.chk{display:flex;margin:6px 0}#profileSheet a.save{display:block;margin-top:9px}'
    + '#pfHas table{width:100%;border-collapse:collapse}#pfHas td{padding:2px 0;font:400 16px/1.35 var(--cond);vertical-align:top}#pfHas td+td{text-align:right;color:var(--mute);white-space:nowrap;padding-left:10px}#pfHas li{margin:3px 0;overflow-wrap:anywhere}#pfHas li span{color:var(--mute)}#pfMsg{font:500 17px/1.35 var(--cond)}#pfMsg:empty{display:none}'
    + '.pf-mark{font-style:italic}.pf-mark::before{content:"";display:inline-block;width:7px;height:7px;margin-right:6px;border-radius:50%;border:1.5px solid currentColor}.pf-mark:not([data-s=private])::before{background:currentColor}'
    + '#fpNudge{margin:0;padding:10px var(--pad);background:var(--night);color:#f4ecdb;font:400 15px/1.4 var(--cond)}#loading #fpNudge button{margin:6px 8px 0 0;min-height:44px;padding:0 16px;color:#2a1d0e;background:#f4ecdb;border:1px solid #b7a47c}'
    // the main buttons here wear what the menu\u2019s way to the first screen wears, not the black plate
    + '#profileSheet button.pri{background:linear-gradient(180deg,rgba(255,255,255,.22),rgba(255,255,255,.04) 30%,rgba(0,0,0,.16)),#8f5145;border-color:#6b3930;color:#fdf6e6}</style>');
  $('profileSheet').querySelector('[data-back]').onclick = () => goBack(); $('profileSheet').querySelector('[data-close]').onclick = () => closeAll();
  const say = t => { $('pfMsg').textContent = t; if (t) $('pfMsg').scrollIntoView({ block: 'nearest' }); };
  const size = n => n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
  let turn = 0;
  async function drawHas() {
    const me = ++turn; $('pfHas').textContent = 'Looking\u2026'; const parts = await present(); if (me !== turn) return;
    const n = { books: 0, pictures: 0, finds: 0, bookmarks: 0, life: 0, settings: 0, place: 0, names: 0, other: 0 }, group = { myNames: 'names', own: 'books', rbtemp: 'books', rbref: 'books', sent: 'books', lay: 'books', hung: 'pictures', finds: 'finds', bm: 'bookmarks', life: 'life', state: 'place', books: 'place', tweaks: 'settings', rsize: 'settings', paper: 'settings', easyread: 'settings', imm: 'settings', ink: 'settings', open: 'settings', timeRate: 'settings' };
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i], g = p.t === 'db' ? (p.k.startsWith('own:') ? 'books' : /^(gal-|paint-)/.test(p.k) ? 'pictures' : 'finds') : group[p.k] || 'other';
      let v; try { v = await p.load(); } catch (e) { continue; }
      n[g] += typeof v === 'string' ? v.length : JSON.stringify(v, (k, x) => ArrayBuffer.isView(x) ? '.'.repeat(x.byteLength) : x).length;
      if (i % 8 === 7) { await rest(); if (me !== turn) return; }
    }
    const c = await counts(parts), row = (name, what, bytes) => '<tr><td>' + name + '</td><td>' + what + (bytes ? ' \u00b7 ' + size(bytes) : '') + '</td></tr>';
    const books = FP.own.map(o => '<li>' + esc_(o.title) + ' <span>\u2013 ' + STATE[stateOf(o.id)] + '</span></li>').join('');
    $('pfHas').innerHTML = '<table>' + row('Your books', c.books, n.books) + row('Bookmarks', c.bookmarks, n.bookmarks) + row('Finds', c.finds, n.finds) + row('Pictures', c.pictures, n.pictures) + row('Your Life', c.life ? 'answered' : 'not yet', n.life) + row('Settings', c.settings ? 'yours' : 'as they come', n.settings) + row('Last place', c.place ? 'kept' : 'none yet', n.place) + (n.names ? row('Names for books', (lsJSON(K.ls('myNames')) || []).length, n.names) : '') + (n.other ? row('Other', 'notes and such', n.other) : '') + '</table>'
      + (books ? '<details><summary>Who can see your books</summary><ul class="small">' + books + '</ul></details>' : '');
  }
  function drawPlayers() {
    const P = K.players();
    $('pfPlayers').innerHTML = P.list.map(x => '<button type="button" class="wide' + (x.id === P.now ? ' on' : '') + '" data-p="' + x.id + '"' + (x.id === P.now ? ' aria-current="true"' : '') + '>' + esc_(nameOf(x, P)) + (x.id === P.now ? ' (playing)' : '') + '</button>').join('');
  }
  function show() {
    openSheet('profileSheet'); $('profileSheet').querySelector('.sh-body').scrollTop = 0; say('');
    $('pfName').value = myName(); $('pfNudge').checked = !LS.get('nonudge', false); drawPlayers(); drawHas().catch(e => { $('pfHas').textContent = 'It could not be read: ' + e.message; });
  }
  $('bProfile').onclick = show;
  $('pfLook').onclick = async () => { closeAll(); if (typeof LOB === 'undefined') return; if (!LOB.on) { if (FP.on) FP.goal = 'lobby'; await lobGo(); } if (LOB.on) { lobSpawn([0, 4.6, Math.PI]); mirOpen(); } };
  $('pfName').onchange = () => { rename($('pfName').value); $('pfName').value = myName(); drawPlayers(); };
  $('pfNudge').onchange = () => { LS.set('nonudge', !$('pfNudge').checked); if (!$('pfNudge').checked && $('fpNudge')) $('fpNudge').remove(); };
  $('pfLock').onchange = () => $('pfPwBox').classList.toggle('hidden', !$('pfLock').checked);
  if (!(window.crypto && crypto.subtle)) { $('pfSave').disabled = $('pfPick').disabled = true; $('pfSave').insertAdjacentHTML('afterend', '<p class="small">This page is not opened from a safe address, so the browser cannot make the file here.</p>'); }

  // one long job at a time, with a bar and Cancel
  let J = null;
  async function long(doing, fn) {
    if (J) return; J = job(); $('pfDoing').textContent = doing; $('pfProg').value = 0; $('pfWork').classList.remove('hidden'); $('pfWork').scrollIntoView({ block: 'nearest' }); say('');
    J.say = f => { $('pfProg').value = f; };
    try { return await fn(J); }
    catch (e) { if (!e.why) logError('Profile: ' + e.message); say(e.why || (e.name === 'QuotaExceededError' ? FULL : 'It did not work: ' + e.message + ' Nothing was changed.')); return { error: e }; }
    finally { J = null; $('pfWork').classList.add('hidden'); }
  }
  $('pfStop').onclick = () => { if (J) J.stop = true; };

  // ---------- saving ----------
  const dl = window.claude && typeof window.claude.use === 'function' ? Promise.resolve(window.claude.use('downloads')).catch(() => null) : null;
  const filed = () => { LS.set('filed', Date.now()); if ($('fpNudge')) $('fpNudge').remove(); };
  const clearOut = () => { const a = $('pfOut').querySelector('a[href^=blob]'); if (a) URL.revokeObjectURL(a.href); $('pfOut').innerHTML = ''; };
  $('pfSave').onclick = () => {
    const lock = $('pfLock').checked, pw = lock ? $('pfPw').value : '';
    if (lock && !pw) { say('Type a password, or take the lock off.'); $('pfPw').focus(); return; }
    if (lock && pw !== $('pfPw2').value) { say('The two passwords are not the same.'); $('pfPw2').focus(); return; }
    clearOut(); long('Making the file\u2026', async J => {
      const blob = await makeFile(pw, J), name = fileName(myName()); $('pfPw').value = $('pfPw2').value = '';
      await offerIn($('pfOut'), blob, name, say, filed); say('The file is ready. Tap to keep it.');
    });
  };
  // the way out for a file that was made, into box: saved (inside the Claude app, its own way), or straight into the phone's share sheet. done(): it went
  async function offerIn(box, blob, name, say, done) {
    offer(box, blob, name, await (dl ? Promise.race([dl, new Promise(r => setTimeout(r, 2000, null))]) : null), say, done || (() => { }));
  }
  function offer(box, blob, name, cap, say, filed) {
    const a = document.createElement('a'); a.className = 'save'; a.textContent = 'Save ' + name + ' (' + size(blob.size) + ')';
    if (cap) {
      a.href = '#'; a.setAttribute('role', 'button');
      a.onclick = async ev => {
        ev.preventDefault();
        try { await cap.save({ filename: name, data: blob }); filed(); say('Saved.'); }
        catch (e) { try { await cap.save({ filename: name + '.txt', data: blob }); filed(); say('Saved, with .txt at the end of its name. It restores the same.'); } catch (x) { say('This app could not save it. Open the page in Chrome.'); } }
      };
    } else { a.href = URL.createObjectURL(blob); a.download = name; a.addEventListener('click', () => { filed(); say('Look in your downloads.'); }); }
    box.appendChild(a);
    let file = null; try { file = new File([blob], name, { type: 'application/octet-stream' }); if (!(navigator.share && navigator.canShare && navigator.canShare({ files: [file] }))) file = null; } catch (e) { file = null; }
    if (file) { const s = document.createElement('button'); s.type = 'button'; s.className = 'wide'; s.textContent = 'Send it to another app'; s.onclick = async () => { try { await navigator.share({ files: [file] }); filed(); } catch (e) { if (e.name !== 'AbortError') say('It could not be shared. Use Save above.'); } }; box.appendChild(s); }
    a.scrollIntoView({ block: 'nearest' });
  }

  // ---------- restoring ----------
  $('pfPick').onclick = () => { $('pfFile').value = ''; $('pfFile').click(); };
  $('pfFile').onchange = () => { const f = $('pfFile').files[0]; if (f) look(f); };
  async function look(file, password) {
    const box = $('pfIn'); box.innerHTML = '';
    const h = await F.header(file).catch(() => null); if (h && h.head.v === 2) { BabelColl.showBlob(file); return; }   // a collection of books: its own screen (coll.js)
    const got = await long('Looking into the file\u2026', async J => {
      try { return { about: await read(file, password, J, null, true) }; }
      catch (e) { if (e.locked || e.password) return { locked: e }; throw e; }
    });
    if (!got || got.error) return;
    if (got.locked) {
      if (got.locked.password) say(got.locked.why);
      box.innerHTML = '<label class="f">This file is locked. Its password<input type="password" id="pfOpenPw" autocomplete="current-password"></label><button type="button" class="wide" id="pfOpen">Open it</button>';
      $('pfOpen').onclick = () => { const pw = $('pfOpenPw').value; if (pw) look(file, pw); }; $('pfOpenPw').onkeydown = e => { if (e.key === 'Enter') $('pfOpen').click(); }; return;
    }
    const a = got.about, c = a.counts || {}, when = new Date(a.made), num = k => Math.max(0, c[k] | 0);
    box.innerHTML = '<p><b>' + esc_(String(a.name || 'No name').slice(0, 40)) + '</b><br><span class="small">Saved ' + (isNaN(when) ? 'at an unknown time' : esc_(when.toLocaleString(navigator.language || undefined, { dateStyle: 'long', timeStyle: 'short' }))) + '</span></p><p class="small" id="pfCounts">'
      + 'Your books: ' + num('books') + ', bookmarks: ' + num('bookmarks') + ', finds: ' + num('finds') + ', pictures: ' + num('pictures') + ', notes: ' + num('notes') + (num('life') ? ', and Your Life' : '') + '.</p>'
      + '<div id="pfHow"><button type="button" class="wide pri" id="pfAdd">Add to what is here</button><button type="button" class="wide" id="pfRep">Replace what is here</button></div>';
    const go = mode => long(mode === 'add' ? 'Adding\u2026' : 'Restoring\u2026', async J => { await restore(file, password, mode, J); box.innerHTML = ''; say(mode === 'add' ? 'Added.' : 'Restored.'); });
    $('pfAdd').onclick = () => go('add');
    $('pfRep').onclick = () => {
      $('pfHow').innerHTML = '<p>What is here now will be gone. Save it first?</p><button type="button" class="wide pri" id="pfFirst">Save what is here first</button><button type="button" class="wide" id="pfNow">Replace without saving</button><button type="button" class="wide" id="pfNot">Cancel</button>';
      $('pfFirst').onclick = () => { $('pfSave').click(); $('pfSave').scrollIntoView({ block: 'center' }); }; $('pfNow').onclick = () => go('replace'); $('pfNot').onclick = () => { box.innerHTML = ''; say(''); };
    };
    box.scrollIntoView({ block: 'nearest' });
  }

  // ---------- players, and starting afresh ----------
  $('pfPlayers').onclick = e => { const b = e.target.closest('[data-p]'); if (b) toPlayer(b.dataset.p); };
  $('pfNew').onclick = async () => { const name = await ask({ head: 'New player', text: 'Each player on this device has their own books, bookmarks and place.', value: '', yes: 'Start' }); if (name) try { addPlayer(name); } catch (e) { say(e.why || FULL); } };
  $('pfFresh').onclick = async () => {
    if (!await ask({ head: 'Start afresh?', text: ((lsJSON(K.ls('myNames')) || []).length ? 'The names you gave books can then no longer be changed. ' : '') + (['sentPics', 'sentBooks'].some(k => (lsJSON(K.ls(k)) || []).length) ? 'What you hung for everyone or sent in can then no longer be changed or taken down by you. ' : '') + 'Your books, bookmarks, pictures, finds and place on this device will be deleted. This cannot be undone. Save them to a file first if you want them.', yes: 'Delete it all', no: 'Keep it' })) return;
    try { await afresh(); } catch (e) { say(e.why || FULL); }
  };

  // ---------- quietly, at most once a month: nothing of yours is in a file yet ----------
  const MONTH = 30 * 864e5;
  function nudge() {
    if ($('fpNudge') || !FP.on || FP.view !== 'books' || !FP.own.length || LS.get('filed', 0) || LS.get('nonudge', false) || Date.now() - LS.get('nudged', 0) < MONTH) return;
    LS.set('nudged', Date.now());
    $('fpRows').insertAdjacentHTML('beforebegin', '<div id="fpNudge">Your books are only on this device. You can save them to a file.<br><button type="button" data-n="save">Save a file</button><button type="button" data-n="later">Not now</button><button type="button" data-n="never">Do not remind me</button></div>');
    $('fpNudge').onclick = e => { const b = e.target.closest('[data-n]'); if (!b) return; if (b.dataset.n === 'never') LS.set('nonudge', true); $('fpNudge').remove(); if (b.dataset.n === 'save') show(); };
  }

  // at the start: what was said before the page was loaded anew, and a half restore that was broken off
  // what was noted before the page was loaded anew: read now, not when the page is ready, or a restore begun meanwhile would be taken for a broken one and thrown away
  const told = lsJSON('babel.told'); try { localStorage.removeItem('babel.told'); } catch (e) { }
  (function ready() {
    if (!FP.ready) { setTimeout(ready, 250); return; }
    $('bFront').after($('bProfile'));   // right under the front page, above what the map adds there
    if (told && told.say) toast(String(told.say), 4000);
    if (told && /^s[a-z0-9]+$/.test(told.slot) && !K.players().list.some(x => x.slot === told.slot)) wipe(told.slot);
    // the reminder waits for the page of books: the first screen stays as it is
    const page = FP.page; FP.page = (v, o) => { page(v, o); if (v === 'books') MyB.loaded.then(nudge); };
    MyB.loaded.then(() => { if (FP.own.length) keepSafe(); if (FP.on) FP.draw(); nudge(); });
  })();

  const api = { offer: offerIn, makeFile, write, read, restore, check, present, show, look, mark, stateOf, sent, keepSafe, rename, addPlayer, toPlayer, afresh, players: () => K.players(), fileName, stay: false, job,
    /*@dev*/ set testFull(v) { testFull = !!v; }, /*@/dev*/ FORMAT };

  /*@dev*/
  // Dev tools: made-up profiles and files, to try the page's answers
  {
    const words = 'the a of and library book shelf floor stair light lamp rail chasm noise word page letter night sleep search found nothing everything'.split(' ');
    const made = (n, seed) => { let x = seed * 2654435761 >>> 0, s = ''; const next = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; return x >>>= 0; }; const L = []; let len = 0; while (len < n) { const w = words[next() % words.length] + (next() % 11 ? ' ' : '.\n\n'); L.push(w); len += w.length; } return L.join('').slice(0, n); };
    async function books(n, chars) {
      await MyB.loaded; const W = writer(K.slot), at = Date.now();
      for (let i = 0; i < n; i++) { const bid = 'owndev' + at.toString(36) + i; await W.db('own:' + bid, made(chars, at + i)); FP.own.push({ id: bid, title: 'A sample book ' + (i + 1), words: Math.round(chars / 6), at: at + i }); if (i % 4 === 3) await rest(); }
      LS.set('own', FP.own); LS.set('stored', 1); LS.set('unsaved', 0); if (window.BabelStore) await writer(K.slot).store(BabelStore.kind + '.books', { v: 1, own: FP.own, finds: FP.finds, shelves: FP.lay.shelves, order: FP.lay.order, gone: FP.lay.gone, edits: FP.lay.edits });
      if (FP.on) FP.draw(); if (!$('profileSheet').classList.contains('hidden')) drawHas(); toast(n + ' sample books added.');
    }
    async function bad(how) {
      const u = new Uint8Array(await (await makeFile('')).arrayBuffer());
      if (how === 'broken') u[u.length >> 1] ^= 1;
      if (how === 'newer') { const i = String.fromCharCode(...u.subarray(12, 40)).indexOf('"v":' + FORMAT); u[12 + i + 4] = 57; }
      show(); await look(new Blob([u]));
    }
    const body = $('dev') && $('dev').querySelector('.sh-body');
    if (body) {
      const c = document.createElement('div'); c.className = 'card'; c.id = 'dProfile';
      c.innerHTML = '<b>Your profile</b><div class="row">' + [['five', '5 sample books'], ['big', '100 MB of books'], ['broken', 'A broken file'], ['newer', 'A newer file'], ['full', 'Full device at next restore']].map(b => '<button type="button" data-m="' + b[0] + '">' + b[1] + '</button>').join('') + '</div>';
      body.appendChild(c);
      c.onclick = e => { const m = e.target.closest('[data-m]'); if (!m) return; const k = m.dataset.m; if (k === 'five') { rename(myName() || 'Sample player'); books(5, 4000); } else if (k === 'big') books(84, 1250000); else if (k === 'full') { testFull = true; toast('The next restore meets a full device.'); } else bad(k); };
    }
    api.sample = books;
  }
  /*@/dev*/
  return api;
})();
window.BabelProfile = BabelProfile;
