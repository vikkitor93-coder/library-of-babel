// =====================================================================
// Share: one short line that opens the same book at the same page somewhere else. First part: the code, and the note on the front page.
// It runs before three.js has been asked for (with the front page); share-app.js, inside the app, does the rest.
//
// A code is one big number written with 31 letters and digits (no 0, O, 1, I, L), plus two check characters. The number holds, in mixed radix:
// version, kind of place, page, place on the shelf, and what that kind needs. A found passage is packed with a small model of English
// (share-model.js). EVERY CODE HANDED OUT MUST KEEP WORKING: the fields, the alphabet, the model and its text must not change under version 1.
// =====================================================================
const BabelShare = (function () {
  'use strict';
  const ABC = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', P = 31, ALPHA = 3, VERSION = 1;
  const KINDS = ['o', 'n', 'f', 'r', 'e', 'm', 'g', 'w', 'c', 'book', 'at', 'd'], MDS = ['lines', 'unbroken', 'wrap'], FLS = ['random', 'page', 'blank'], ROWS = ['top', 'mid', 'bottom'], COLS = ['low', 'mid', 'high'];
  const MAXFALLS = 100;   // falls on top of falls in one place ('d': fall-fast.js)
  const MAXTEXT = 4000;   // no longer passage is read from a code (a longer one makes no short line anyway)

  // ---------- the model of letters: prediction from the letters before (orders 4 to 0, escape to the next shorter), whole numbers only ----------
  const ORDER = 4, NSYM = 96, sym = c => (c === 10 ? 0 : c - 31), chr = s => (s === 0 ? '\n' : String.fromCharCode(s + 31));
  let base = null;
  function learn(get, put, hist, s, from) { // counts symbol s after the history, in every order from `from` up
    for (let k = from; k <= Math.min(ORDER, hist.length); k++) {
      const key = hist.slice(hist.length - k); let c = get(key); if (!c) put(key, c = { m: new Map(), n: 0 });
      c.m.set(s, (c.m.get(s) || 0) + 1); if (++c.n > 8000) { c.n = 0; for (const [a, v] of c.m) { const h = (v + 1) >> 1; c.m.set(a, h); c.n += h; } }
    }
  }
  function primed() {
    if (base) return base; base = new Map(); const text = SHARE_MODEL, get = k => base.get(k), put = (k, v) => base.set(k, v); let hist = '\n';
    for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); if (c !== 10 && (c < 32 || c > 126)) continue; learn(get, put, hist, sym(c), 0); hist = (hist + text[i]).slice(-ORDER); }
    return base;
  }
  // one pass over a text, to write it or to read it. pick(total, find) does the arithmetic: find(t) -> [symbol or -1 for escape, low, high]
  function model() {
    const B = primed(), over = new Map(), put = (k, v) => over.set(k, v); let hist = '\n';
    const own = k => { let c = over.get(k); if (!c) { const b = B.get(k); if (b) over.set(k, c = { m: new Map(b.m), n: b.n }); } return c; };
    return function step(code) { // code(list, total) -> the symbol of the list it chose; list: [symbol, low, high]
      const out = new Set(); let s = -1, order = Math.min(ORDER, hist.length);
      for (; order >= 0; order--) {
        const c = over.get(hist.slice(hist.length - order)) || B.get(hist.slice(hist.length - order)); if (!c) continue;
        const list = []; let t = 0; for (const [a, v] of c.m) if (!out.has(a)) { list.push([a, t, t += 2 * v - 1]); }
        if (!list.length) continue; list.push([-1, t, t += list.length]); s = code(list, t); if (s >= 0) break; for (const x of list) if (x[0] >= 0) out.add(x[0]);
      }
      if (s < 0) { const list = []; let t = 0; for (let a = 0; a < NSYM; a++) if (!out.has(a)) list.push([a, t, ++t]); s = code(list, t); order = 0; }
      learn(own, put, hist, s, order < 0 ? 0 : order); hist = (hist + chr(s)).slice(-ORDER); return s;
    };
  }
  // arithmetic coding, 32 bits
  const TOP = 4294967296, HALF = TOP / 2, QTR = TOP / 4;
  function packText(text) { // -> the bits, as one number: the first bit is its lowest
    const step = model(), bits = []; let lo = 0, hi = TOP - 1, pend = 0;
    const emit = b => { bits.push(b); for (; pend; pend--) bits.push(1 - b); };
    for (let i = 0; i < text.length; i++) {
      const want = sym(text.charCodeAt(i));
      step((list, total) => {
        const x = list.find(e => e[0] === want) || list[list.length - 1], r = hi - lo + 1; hi = lo + Math.floor(r * x[2] / total) - 1; lo = lo + Math.floor(r * x[1] / total);
        for (;;) { if (hi < HALF) emit(0); else if (lo >= HALF) { emit(1); lo -= HALF; hi -= HALF; } else if (lo >= QTR && hi < HALF + QTR) { pend++; lo -= QTR; hi -= QTR; } else break; lo *= 2; hi = hi * 2 + 1; }
        return x[0];
      });
    }
    for (let k = 32; k >= 0; k--) { const u = 2 ** k, v = Math.ceil(lo / u) * u; if (v <= hi) { for (let j = 31; j >= k; j--) { emit(Math.floor(v / 2 ** j) % 2); } break; } }   // the shortest end: zeros follow by themselves
    while (bits.length && !bits[bits.length - 1]) bits.pop();
    return bits.length ? BigInt('0b' + bits.reverse().join('')) : 0n;
  }
  function unpackText(N, len) {
    const step = model(), bits = N.toString(2); let at = bits.length - 1, lo = 0, hi = TOP - 1, val = 0, out = '';
    const next = () => (at >= 0 ? +bits[at--] : 0); for (let i = 0; i < 32; i++) val = val * 2 + next();
    for (let i = 0; i < len; i++) {
      out += chr(step((list, total) => {
        const r = hi - lo + 1, t = Math.floor(((val - lo + 1) * total - 1) / r), x = list.find(e => t >= e[1] && t < e[2]); if (!x) throw 0; hi = lo + Math.floor(r * x[2] / total) - 1; lo = lo + Math.floor(r * x[1] / total);
        for (;;) { if (hi < HALF) { } else if (lo >= HALF) { lo -= HALF; hi -= HALF; val -= HALF; } else if (lo >= QTR && hi < HALF + QTR) { lo -= QTR; hi -= QTR; val -= QTR; } else break; lo *= 2; hi = hi * 2 + 1; val = val * 2 + next(); }
        return x[0];
      }));
    }
    return out;
  }

  // ---------- the number: fields in mixed radix ----------
  function writer() {
    const f = [], put = (v, radix) => { v = BigInt(v); radix = BigInt(radix); if (v < 0n || v >= radix) throw new Error('This place cannot be written as a code.'); f.push([v, radix]); };
    const num = v => { v = BigInt(v) + 1n; const k = v.toString(2).length - 1; if (k < 31) put(k, 32); else { put(31, 32); num(k); } put(v - (1n << BigInt(k)), 1n << BigInt(k)); };   // any size: how many bits, then the bits
    return { put, num, int: v => { v = BigInt(v); num(v < 0n ? -2n * v - 1n : 2n * v); }, flag: b => { put(b ? 1 : 0, 2); return !!b; }, done: (rest = 0n) => f.reduceRight((n, [v, r]) => n * r + v, rest) };
  }
  function reader(N) {
    const get = radix => { const r = BigInt(radix), v = N % r; N /= r; return Number(v); };
    const big = () => { let k = get(32); if (k === 31) { k = Number(big()); if (k > 4096) throw 0; } const r = 1n << BigInt(k), v = N % r; N /= r; return r + v - 1n; };
    return { get, big, num: () => Number(big()), int: () => { const u = big(); return u % 2n ? -(u + 1n) / 2n : u / 2n; }, flag: () => get(2) === 1, rest: () => N };
  }
  // a name (of a book of the front page) as 24 bits, and a language as two letters
  const hash = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return (h >>> 8) ^ (h & 255); };
  const langNum = l => { if (!l) return 0; if (!/^[a-z]{2}$/.test(l)) throw new Error('This language cannot be written as a code.'); return 1 + (l.charCodeAt(0) - 97) * 26 + l.charCodeAt(1) - 97; };
  const langOf = n => (n ? String.fromCharCode(97 + Math.floor((n - 1) / 26), 97 + (n - 1) % 26) : '');

  // ---------- the check characters: two sums over the 31 characters. One wrong character, or two neighbours swapped, never passes ----------
  const powA = n => { let x = 1; for (let i = 0; i < n % 30; i++) x = x * ALPHA % P; return x; }, inv = a => { let r = 1; for (let i = 0; i < P - 2; i++) r = r * a % P; return r; };
  const sums = d => d.reduce((s, v, i) => [(s[0] + v) % P, (s[1] + v * powA(i)) % P], [0, 0]);
  function seal(N) {
    const d = []; do { d.push(Number(N % 31n)); N /= 31n; } while (N > 0n);
    const [a, b] = sums(d), n = d.length, c0 = (((a * powA(n + 1) - b) % P + P) % P) * inv(powA(n) * (P + 1 - ALPHA) % P) % P, c1 = (2 * P - a - c0) % P;
    return d.concat(c0, c1).map(v => ABC[v]).join('');
  }
  const clean = s => String(s).replace(/[\s\-\u2010-\u2015\u2212_.]+/g, '').toUpperCase();
  function unseal(code) { // -> the number, or null
    const s = clean(code); if (s.length < 3 || s.length > 6000) return null; const d = Array.from(s, c => ABC.indexOf(c)); if (d.indexOf(-1) >= 0) return null;
    const [a, b] = sums(d); if (a || b) return null; d.length -= 2; if (d.length > 1 && !d[d.length - 1]) return null;
    let N = 0n; for (let i = d.length - 1; i >= 0; i--) N = N * 31n + BigInt(d[i]); return N;
  }

  // ---------- a place <-> its code ----------
  // ref, as front.js has it: { w: [id, lang], page } or { r: { b, df, ds }, side, shelf, vol, page }. ls: the layout of the shelves ('8x1600').
  // own: the book stands where its passage was found, so its place on the shelf is not written
  function encode(ref, ls) {
    const w = writer(); w.put(VERSION, 8); const kind = ref.w ? 'book' : ref.at ? 'at' : ref.r.b.k, k = KINDS.indexOf(kind); if (k < 0 || (ref.r && ref.r.b.big)) throw new Error('This place has no code.');
    w.put(k, 16); const page = ref.page | 0; if (w.flag(page)) w.put(page - 1, 409);
    const shelves = () => { const [sh, per] = String(ls || '8x1600').split('x').map(Number); if (w.flag(sh !== 8 || per !== 1600)) { w.num(sh); w.num(per); } return [sh, per]; };
    const slot = (sh, per) => { w.put(ref.side, 2); w.put(ref.shelf, sh); w.put(ref.vol, per); };
    if (ref.at) {   // what goes with an entry of the store: page, place on the shelves, steps from the saved segment, volume
      const [sh, per] = shelves(); if (!w.flag(ref.own)) slot(sh, per); if (w.flag(ref.df || ref.ds)) { w.int(ref.df || 0); w.int(ref.ds || 0); } if (w.flag(ref.v)) w.num(ref.v); return seal(w.done());
    }
    if (ref.w) { w.put(hash(ref.w[0]), 1 << 24); w.put(langNum(ref.w[1]), 677); return seal(w.done()); }
    const b = ref.r.b, [sh, per] = shelves();
    if (!(kind === 'f' && w.flag(ref.own))) slot(sh, per);
    const df = ref.r.df || 0, ds = ref.r.ds || 0; if (w.flag(df || ds)) { w.int(df); w.int(ds); }
    // what the kind needs. A passage is packed into what is left of the number, so it comes last
    const put = (b, kind, depth) => {
      if (kind === 'n') { w.int(b.f); w.int(b.s); }
      else if (kind === 'r') w.put(b.sd >>> 0, TOP);
      else if (kind === 'g') { w.put(ROWS.indexOf(b.row), 3); w.put(COLS.indexOf(b.col), 3); }
      else if (kind === 'w') { w.put(hash(b.id), 1 << 24); w.put(langNum(b.lang), 677); }
      else if (kind === 'c') w.put(hash(b.id), 1 << 24);
      else if (kind === 'd') {   // where a fast fall was stopped: the fall, then the place it counts from (any kind of place, a fall too)
        const f = b.from, k = f && f.b ? KINDS.indexOf(f.b.k) : -1; if (depth >= MAXFALLS || k < 0 || f.b.k === 'book' || f.b.k === 'at' || f.b.big) throw new Error('This place has no code.');
        w.flag(b.up); w.num(b.e); w.num(b.m); w.put(b.sd >>> 0, TOP); if (w.flag(f.df || f.ds)) { w.int(f.df || 0); w.int(f.ds || 0); }
        w.put(k, 16); return put(f.b, f.b.k, depth + 1);
      } else if (kind === 'f') {
        const t = String(b.t); if (!t || t.length > MAXTEXT || /[^\n -~]/.test(t)) throw new Error('This passage cannot be written as a code.');
        if (w.flag(b.st)) w.num(b.st); w.put(MDS.indexOf(b.md), 3); w.put(FLS.indexOf(b.fl), 3); if (w.flag(b.v)) w.num(b.v); if (b.fl !== 'blank') w.put(b.sd >>> 0, TOP); w.num(t.length);
        return packText(t);
      }
      return 0n;
    };
    return seal(w.done(put(b, kind, 0)));
  }
  // ids: the books of the front page there are (their names are written as 24 bits)
  function decode(code, ids) {
    const N = unseal(code), bad = () => new Error('bad code'); if (N === null) throw bad();
    const x = reader(N); if (x.get(8) !== VERSION) throw bad(); const kind = KINDS[x.get(16)]; if (!kind) throw bad(); const page = x.flag() ? x.get(409) + 1 : 0;
    const name = () => { const h = x.get(1 << 24), id = (ids || []).find(i => hash(i) === h); if (id == null) throw new Error('unknown book'); return id; };
    let ref, ls = '8x1600';
    const get = (b, kind, depth) => {
      if (kind === 'n') { b.f = String(x.int()); b.s = String(x.int()); }
      else if (kind === 'r') b.sd = x.get(TOP);
      else if (kind === 'g') { b.row = ROWS[x.get(3)]; b.col = COLS[x.get(3)]; }
      else if (kind === 'w') { b.id = name(); b.lang = langOf(x.get(677)); }
      else if (kind === 'c') b.id = name();
      else if (kind === 'd') {
        b.up = x.flag(); b.e = x.num(); b.m = x.num(); b.sd = x.get(TOP); if (!(b.e < 7e5 && b.m < 2 ** 50) || depth >= MAXFALLS) throw bad();
        const f = { b: {}, df: 0, ds: 0 }; b.from = f; if (x.flag()) { f.df = Number(x.int()); f.ds = Number(x.int()); }
        const k = KINDS[x.get(16)]; if (!k || k === 'book' || k === 'at') throw bad(); f.b.k = k; get(f.b, k, depth + 1);
      } else if (kind === 'f') { b.st = x.flag() ? x.num() : 0; b.md = MDS[x.get(3)]; b.fl = FLS[x.get(3)]; b.v = x.flag() ? x.num() : 0; b.sd = b.fl !== 'blank' ? x.get(TOP) : 0; const len = x.num(); if (!len || len > MAXTEXT) throw bad(); b.t = unpackText(x.rest(), len); }
    };
    if (kind === 'book') ref = { w: [name(), langOf(x.get(677))], page };
    else {
      let sh = 8, per = 1600; if (x.flag()) { sh = x.num(); per = x.num(); if (!sh || !per || sh > 1000 || per > 1e6) throw bad(); ls = sh + 'x' + per; }
      const own = (kind === 'f' || kind === 'at') && x.flag(), b = { k: kind }; ref = kind === 'at' ? { at: true, page } : { r: { b, df: 0, ds: 0 }, page }; if (own) ref.own = true; else Object.assign(ref, { side: x.get(2), shelf: x.get(sh), vol: x.get(per) });
      const steps = kind === 'at' ? ref : ref.r; if (kind === 'at') Object.assign(ref, { df: 0, ds: 0, v: 0 }); if (x.flag()) { steps.df = Number(x.int()); steps.ds = Number(x.int()); }
      if (kind === 'at') ref.v = x.flag() ? x.num() : 0;
      else get(b, kind, 0);
    }
    // only the one way of writing a place is read: anything else is a damaged copy
    if (encode(ref, ls) !== clean(code)) throw bad();
    return Object.assign(ref, { ls, mv: 2 });
  }
  // in groups, to be read and typed
  const show = c => c.match(new RegExp('.{1,' + (c.length > 24 ? 8 : 4) + '}', 'g')).join('-');
  // ---------- names that people give their books. The store keeps the code a name stands for; the server has the same rules (servers/share) ----------
  const NAME_MIN = 3, NAME_MAX = 40, FOLD = { '\u00fe': 'th', '\u00e6': 'ae', '\u00f0': 'd', '\u00f8': 'o', '\u00df': 'ss', '\u0153': 'oe', '\u0111': 'd', '\u0142': 'l', '\u0127': 'h', '\u0131': 'i' };
  const RESERVED = ['admin', 'owner', 'help', 'lobby', 'library', 'babel', 'library-of-babel', 'librarian', 'official', 'moderator', 'support', 'name', 'names', 'share', 'home', 'menu', 'map', 'settings', 'desk', 'found', 'test', 'null', 'undefined'];
  // what is typed, brought into the form of a name: small letters a to z, digits, single hyphens inside
  const nameFold = s => String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f'\u2019]/g, '').replace(/[^\x00-\x7f]/g, c => FOLD[c] || ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  // does it read as a share code: do its two check characters fit?
  const readsAsCode = n => { const d = Array.from(clean(n), c => ABC.indexOf(c)); if (d.length < 3 || d.indexOf(-1) >= 0) return false; const [a, b] = sums(d); return !a && !b; };
  // '' when a name can be had, else why not. A name has a letter, so it is never a floor or a book number
  const nameProblem = n => (n.length < NAME_MIN ? 'short' : n.length > NAME_MAX ? 'long' : !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(n) ? 'shape' : !/[a-z]/.test(n) ? 'digits' : readsAsCode(n) ? 'code' : RESERVED.includes(n) ? 'reserved' : '');

  // what a pasted line or the part of an address after # holds: { code } | { old: 'babel:...' } | { id } (kept in a store) | { name } (after "name=") | null
  function find(s) {
    let t = String(s || '').trim(); const h = t.lastIndexOf('#'); if (h >= 0) t = t.slice(h + 1).split(/\s/)[0]; try { t = decodeURIComponent(t); } catch (e) { }
    if (/^name=/i.test(t)) { const name = nameFold(t.slice(5)); return nameProblem(name) ? null : { name }; }
    const old = /babel:[A-Za-z0-9_-]{4,}/.exec(t.replace(/\s+/g, '')); if (old) return { old: old[0] };
    if (t[0] === '~') { const [id, extra, more] = t.slice(1).split('~'), up = String(id).toUpperCase(); return more == null && /^[2-9A-HJKMNP-Z]{7,32}$/.test(up) ? { id: up, extra: extra ? clean(extra) : '' } : null; }
    return /^[A-Za-z0-9\s\-\u2010-\u2015]{6,}$/.test(t) ? { code: clean(t) } : null;
  }
  const valid = c => { const N = unseal(c); return N !== null && N % 8n === BigInt(VERSION); };

  // ---------- the online store, for what makes no short line: build.py --store <address>. Without one, store is null ----------
  // API: POST <store>/s with the bytes -> { id }, made from the content; GET <store>/s/<id> -> the bytes; errors: { error: ... }
  // The store takes new entries only from the public site; they can be read from anywhere
  const WHY = {
    offline: 'The online store could not be reached. Check the connection and try again.', unknown: 'The online store does not have this link. A new link may need a minute: try again shortly. If it still fails, ask for it again and copy all of it.',
    full: 'The online store is full for now. Try again later.', slow_down: 'Too much has been saved from here in the last hour. Try again later.', busy: 'The online store is busy. Try again in a moment.', size: 'This is too large for the online store.',
    origin: 'The online store takes nothing from this page.', bad: 'What the online store sent could not be read.', none: 'This link needs the online store, which this page does not have.', other: 'The online store did not take the request. Try again later.'
  };
  const storeErr = k => Object.assign(new Error(WHY[k]), { store: k });
  const errKind = (status, what) => status === 404 ? 'unknown' : what === 'too_big' ? 'size' : /^(full|slow_down|busy|origin|taken|not_yours)$/.test(what) ? what : 'other';
  function httpStore(address) {
    const at = address.replace(/\/+$/, '');
    async function ask(path, opt, take) {
      const stop = new AbortController(), t = setTimeout(() => stop.abort(), 80000); let r, body;
      try { r = await fetch(at + path, Object.assign({ signal: stop.signal, credentials: 'omit' }, opt)); if (r.ok) body = await take(r); } catch (e) { throw storeErr('offline'); } finally { clearTimeout(t); }
      if (r.ok) return body; let what = ''; try { what = (await r.json()).error; } catch (e) { }
      throw storeErr(errKind(r.status, what));
    }
    return {
      async put(bytes) { if (bytes.length > MAXBYTES) throw storeErr('size'); const j = await ask('/s', { method: 'POST', body: bytes }, r => r.json()); if (!j || !/^[2-9A-HJKMNP-Z]{7,32}$/.test(j.id)) throw storeErr('other'); return j.id; },
      async get(id) { return new Uint8Array(await ask('/s/' + id, {}, r => r.arrayBuffer())); },
      // names: { code } | { free: true } | { held: true }; a change: POST /n (take) or /n/<name>
      async name(name) { const j = await ask('/n/' + name, {}, r => r.json()); if (!j || !(typeof j.code === 'string' || j.free || j.held)) throw storeErr('other'); return j; },
      async nameSend(name, body) { return ask(name ? '/n/' + name : '/n', { method: 'POST', body: JSON.stringify(body) }, r => r.json()); }
    };
  }
  // what is kept there: 'B' 'L', version 1, the type, then
  //   2 a found passage: packed?, length of the head, head (JSON: start, layout, surround, seed), the text     4 a text of one's own: the same, head = title and so on
  //   3 a segment too far to write: signs, shelves, books a shelf, the digits of floor and segment (base 95, seven to 46 bits)
  const MAXBYTES = 1300000, FOUND = 2, PLACE = 3, OWN = 4;
  const squeeze = async (u, how) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new how('deflate-raw'))).arrayBuffer());
  async function packEntry(type, head, text) {
    const h = new TextEncoder().encode(JSON.stringify(head)); let t = new TextEncoder().encode(text), z = 0; if (typeof CompressionStream !== 'undefined') { const s = await squeeze(t, CompressionStream); if (s.length < t.length) { t = s; z = 1; } }
    const u = new Uint8Array(9 + h.length + t.length); u.set([0x42, 0x4C, VERSION, type, z]); new DataView(u.buffer).setUint32(5, h.length); u.set(h, 9); u.set(t, 9 + h.length); return u;
  }
  const G = 8388608;   // 2^23: a group of seven digits is 46 bits, written as two halves
  function packPlace(floor, seg, ls) { // floor, seg: { neg, d: base-95 digits, lowest first }
    const [sh, per] = String(ls).split('x').map(Number), groups = Math.ceil(floor.d.length / 7) + Math.ceil(seg.d.length / 7), u = new Uint8Array(21 + Math.ceil(groups * 46 / 8)), v = new DataView(u.buffer);
    u.set([0x42, 0x4C, VERSION, PLACE, (floor.neg ? 1 : 0) + (seg.neg ? 2 : 0)]); v.setUint32(5, sh); v.setUint32(9, per); v.setUint32(13, floor.d.length); v.setUint32(17, seg.d.length); let at = 21, acc = 0, bits = 0;
    const put = x => { acc = acc * G + x; bits += 23; while (bits >= 8) { const p = 2 ** (bits - 8); u[at++] = Math.floor(acc / p); acc %= p; bits -= 8; } };
    for (const d of [floor.d, seg.d]) for (let i = 0; i < d.length; i += 7) { let x = 0; for (let k = Math.min(d.length, i + 7) - 1; k >= i; k--) x = x * 95 + d[k]; put(Math.floor(x / G)); put(x % G); }
    if (bits) u[at] = acc * 2 ** (8 - bits); return u;
  }
  async function unpackEntry(u) {
    const bad = () => storeErr('bad'); if (!u || u.length < 9 || u[0] !== 0x42 || u[1] !== 0x4C || u[2] !== VERSION) throw bad(); const type = u[3], v = new DataView(u.buffer, u.byteOffset, u.byteLength);
    if (type === FOUND || type === OWN) {
      const n = v.getUint32(5); if (9 + n > u.length) throw bad(); try { let t = u.subarray(9 + n); if (u[4]) t = await squeeze(t, DecompressionStream); if (t.length > 4e7) throw 0; return { type, head: JSON.parse(new TextDecoder().decode(u.subarray(9, 9 + n))), text: new TextDecoder().decode(t) }; } catch (e) { throw bad(); }
    }
    if (type !== PLACE || u.length < 21) throw bad(); const nf = v.getUint32(13), ns = v.getUint32(17), groups = Math.ceil(nf / 7) + Math.ceil(ns / 7); if (nf + ns > 1400000 || u.length !== 21 + Math.ceil(groups * 46 / 8)) throw bad();
    let at = 21, acc = 0, bits = 0; const get = () => { while (bits < 23) { acc = acc * 256 + u[at++]; bits += 8; } const p = 2 ** (bits - 23), x = Math.floor(acc / p); acc %= p; bits -= 23; return x; };
    const [floor, seg] = [[nf, 1], [ns, 2]].map(([len, sign]) => { const d = new Uint8Array(len); for (let i = 0; i < len; i += 7) { let x = get() * G; x += get(); for (let k = i; k < Math.min(len, i + 7); k++) { d[k] = x % 95; x = Math.floor(x / 95); } if (x) throw bad(); } return { neg: !!(u[4] & sign), d }; });
    return { type, floor, seg, ls: v.getUint32(5) + 'x' + v.getUint32(9) };
  }

  // SHORT: with a store, a longer code is kept there. MAX: without one (or when it cannot be reached), the longest code still handed on
  const address = typeof window !== 'undefined' && window.BABEL_BUILD && window.BABEL_BUILD.store;
  return { ABC, NAME_MAX, nameFold, nameProblem, SHORT: 100, MAX: 130, FOUND, PLACE, OWN, WHY, store: address ? httpStore(address) : null, encode, decode, show, clean, find, valid, hash, packText, unpackText, packEntry, packPlace, unpackEntry };
})();
if (typeof window !== 'undefined') window.BabelShare = BabelShare;

// ---------- the note on the front page: somebody has sent a book ----------
// Nothing heavy happens here. The code is only looked over; it is read and the library entered when the button is tapped (share-app.js)
if (typeof document !== 'undefined' && document.getElementById('fpTop')) (function () {
  const S = BabelShare; let box = null;
  S.pending = null;
  const gone = () => { if (box) box.remove(); box = null; S.wanted = false; };
  function card(head, text, label, act) {
    if (!box) { box = document.createElement('div'); box.id = 'shNote'; box.setAttribute('role', 'status'); box.style.cssText = 'position:absolute;z-index:4;left:12px;right:12px;top:calc(var(--st) + 10px);max-width:440px;margin:0 auto;box-shadow:0 8px 30px rgba(0,0,0,.6);padding:12px 14px;border:1px solid #c9a063;border-radius:8px;background:#1d1a16;color:#f4eedf;text-align:center;overflow-wrap:anywhere'; document.getElementById('loading').appendChild(box); }
    box.innerHTML = '<div style="font:500 19px/1.3 Oswald,sans-serif;letter-spacing:.02em"></div><p style="margin:6px 0 10px;font:14px/1.4 Oswald,sans-serif;color:#cbc1ab"></p><button type="button" style="width:100%;max-width:280px;min-height:48px;font:500 17px/1.2 Oswald,sans-serif;border-radius:6px;background:#e8cb93;color:#1c140a;border:1px solid #fff0cf"></button>';
    box.children[0].textContent = head; box.children[1].textContent = text; box.children[2].textContent = label; box.children[2].onclick = act; if (!text) box.children[1].style.display = 'none';
  }
  const offer = () => card('A book was shared with you', S.pending && S.pending.name ? 'Its name is ' + S.pending.name + '.' : '', 'Open it', () => { if (S.open) S.open(); else { S.wanted = true; S.note.busy(); } });
  const load = got => { if (got.id == null || !S.store) return; S.loading = S.store.get(got.id); S.loading.catch(e => { if (S.pending === got) S.note.failed(got, e); }); };
  S.note = {
    offer, gone, load,
    busy() { if (box) box.children[2].textContent = 'One moment\u2026'; },
    fail(msg) { S.pending = null; S.wanted = false; card('This link does not open', msg || 'It is not a whole share code. Ask for it again and copy all of it.', 'Close', gone); },
    failed(got, e) { // the store: what may pass (no connection, full, busy, a link not there yet) can be tried again
      const k = e && e.store; if (!k || k === 'bad' || k === 'none') { S.note.fail(e && e.message); return; }
      S.wanted = false; card('This link does not open yet', e.message, 'Try again', () => { S.pending = got; offer(); load(got); if (S.open) S.open(); else { S.wanted = true; S.note.busy(); } });
    }
  };
  function arrive(url) {
    const at = String(url).indexOf('#'), h = at < 0 ? '' : String(url).slice(at + 1); if (!h) return false;
    const named = /^name=/i.test(h);
    if (!named && (!/^[\w~%:.\-]+$/.test(h) || /^coll~/.test(h))) return false;   // coll~: a collection (coll.js)
    const got = S.find('#' + h);
    if (named) { if (!got) S.note.fail('There is no book with such a name.'); else if (!S.store) S.note.fail('Names cannot be reached from this copy of the page.'); else { S.pending = got; offer(); } return true; }
    if (!got || got.code && !S.valid(got.code) || got.extra && !S.valid(got.extra)) S.note.fail(); else if (got.id != null && !S.store) S.note.fail(S.WHY.none); else { S.pending = got; offer(); load(got); }
    return true;
  }
  arrive(location.href);
  addEventListener('hashchange', e => { if (arrive(e.newURL || location.href) && S.arrived) S.arrived(); });
})();
if (typeof module !== 'undefined') module.exports = BabelShare;
