// =====================================================================
// Dictionaries: looking a word up. No DOM here. The data lies in small files in the game's own repository (refs/dictionaries/..., made by tools/dict),
// is fetched only when somebody looks something up or opens a dictionary, and stays on the device. The word itself never leaves it: what is asked for is the
// file with the part of the alphabet that holds the word.
//   DICT.look(word, lang)  -> { word, lang, name, state: 'ok' | 'none' | 'away' | 'off', say, entries, near, credit, link }    never throws
//   DICT.near(word, lang)  -> words spelled alike        DICT.langs(), DICT.has(lang)        DICT.kind  'full' | 'sample'
// A file is text, one entry a line, its parts between tabs:  word, kind, Latin letters, sound, meaning, meaning ...    or, for a word that only points to another:  word, >how, base
// The lines stand in the order of DICT.key(word): the word as the library's pages spell it (front-type.js), letters and figures only, small. That is the order of the files only:
// the books have the language's own order, made with the data (tools/dict/order.js); the page reads it and never sorts words by itself.
// =====================================================================
const DICT = (function () {
  'use strict';
  const D = typeof window !== 'undefined' && window.DICT_TEST ? window.DICT_TEST : typeof DICT_DATA !== 'undefined' ? DICT_DATA : { name: '', langs: [] }, FTY = typeof module !== 'undefined' && typeof frontFold === 'undefined' ? require('./front-type.js') : { frontFold, frontCant, frontUnzip, ftInflate }, rough = typeof dbRough !== 'undefined' ? dbRough : require('./dict-book.js').dbRough;
  const KIND = { n: 'noun', v: 'verb', a: 'adjective', r: 'adverb', pn: 'pronoun', pp: 'preposition', po: 'postposition', c: 'conjunction', i: 'interjection', nu: 'number', N: 'name', ph: 'phrase', pr: 'proverb', 'x-': 'prefix', '-x': 'suffix', '-x-': 'part of a word', 'x-x': 'part of a word',
    d: 'determiner', ar: 'article', pt: 'particle', ct: 'contraction', ab: 'abbreviation', ch: 'character', sy: 'sign', l: 'letter', rt: 'root', cl: 'counting word', ro: 'in Latin letters' };
  const PARTS = ['Europe', 'Asia', 'Africa', 'North America', 'South America', 'Oceania', 'Old languages'], CREDIT = 'Wiktionary, CC BY-SA 4.0', full = () => !!D.name || !!W.DICT_BASE, W = typeof window !== 'undefined' ? window : {};
  const byCode = new Map(D.langs.map(l => [l.code, l]));

  // ---------- the order of the words ----------
  // as the pages of the library spell it: schön -> schoen, þú -> thu, кот -> kot. Letters they have no spelling for stay what they are
  const MARKS = /[\u0591-\u05c7\u0610-\u061a\u064b-\u065f\u0670\u0640\u200b-\u200f\u00ad]/g, REST = /[^\p{L}\p{M}\p{N}]+/gu;
  function key(w) {
    let s = String(w).normalize('NFC').toLowerCase(); if (/^[a-z0-9]*$/.test(s)) return s; s = rough(s.replace(MARKS, ''));
    let o = s; if (!/^[ -~]*$/.test(s)) o = FTY.frontCant(s).length ? [...s].map(c => { const r = FTY.frontFold(c); return r === '?' || r === '*' ? c : r; }).join('') : FTY.frontFold(s);
    const k = o.toLowerCase().replace(REST, ''); return k || s.trim();
  }
  const less = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  // the last of the sorted list L that is not after k
  const under = (L, k) => { let a = 0, b = L.length; while (a < b) { const m = (a + b) >> 1; if (L[m] <= k) a = m + 1; else b = m; } return a - 1; };

  // ---------- the files: from the device, else from the net ----------
  const CACHE = 'babel-dict', REPO = 'vikkitor93-coder/library-of-babel';
  // the data lies in a few parts, refs/dictionaries/<version>-<part> (none over 50 MB, or the second place would not take it). A version that is out never changes. Read from GitHub; when GitHub does not
  // give it, from jsDelivr, which reads GitHub
  const PLACES = [(v, at, p) => 'https://raw.githubusercontent.com/' + REPO + '/refs/dictionaries/' + v + '-' + at + '/' + p, (v, at, p) => 'https://cdn.jsdelivr.net/gh/' + REPO + '@refs%2Fdictionaries%2F' + v + '-' + at + '/' + p];
  const partOf = path => { const f = path.split('/'); if (f[0] === 'a') return D.also; const l = byCode.get(f[0] === 'b' ? f[1] : f[0]); return f[0] === 'b' ? l.bat : l.at; };
  const mem = new Map(), KEEP = 24;   // the last pieces read, unpacked
  const off = () => !!(W.claude && typeof W.claude.use === 'function');   // inside the Claude app the page may not reach other sites
  const away = code => Object.assign(new Error(code), { code });
  async function bytes(path) {
    // '@b/...': a volume of the version before this one
    const old = path[0] === '@', p = old ? path.slice(1) : path, from = W.DICT_BASE ? [W.DICT_BASE + path] : PLACES.map(f => f(old ? D.old.name : D.name, old ? D.old.langs[p.split('/')[1]][2] : partOf(p), p)), name = from[0]; let c = null; try { c = await caches.open(CACHE); const r = await c.match(name); if (r) return new Uint8Array(await r.arrayBuffer()); } catch (e) { }
    let why = 'away';
    for (const url of from) {
      const stop = new AbortController(), t = setTimeout(() => stop.abort(), 15000);
      try { const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: stop.signal }); if (!r.ok) { if (r.status === 429) why = 'often'; continue; } const b = new Uint8Array(await r.arrayBuffer()); if (c) c.put(name, new Response(b)).catch(() => { }); return b; } catch (e) { } finally { clearTimeout(t); }
    }
    throw away(why);
  }
  const unzip = b => typeof frontUnzip !== 'undefined' ? frontUnzip(b) : FTY.frontUnzip(b);
  function file(path) { // the text of one file
    let p = mem.get(path); if (p) { mem.delete(path); mem.set(path, p); return p; }
    p = full() ? bytes(path).then(unzip) : Promise.resolve(DICT_SAMPLE[path] || ''); mem.set(path, p); p.catch(() => mem.delete(path)); if (mem.size > KEEP) mem.delete(mem.keys().next().value); return p;
  }
  const inflate = async b => { try { return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); } catch (e) { return FTY.ftInflate(b); } }, kindOf = () => full() ? 'full' : 'sample';
  const index = async lang => { const t = await file(lang + '/i.z'); return t.keys || JSON.parse(t); };
  const lines = new Map();   // the lines of a piece, with their keys worked out as they are needed
  async function piece(lang, n) { const p = lang + '/' + n + '.z', t = await file(p); let x = lines.get(p); if (!x) { x = { l: t.split('\n').filter(Boolean), k: [] }; lines.set(p, x); if (lines.size > KEEP) lines.delete(lines.keys().next().value); } return x; }
  const keyAt = (x, i) => x.k[i] != null ? x.k[i] : (x.k[i] = key(x.l[i].slice(0, x.l[i].indexOf('\t'))));
  async function find(lang, k) { // every line with this key
    const I = await index(lang), n = under(I.keys, k); if (n < 0) return []; const x = await piece(lang, n); let a = 0, b = x.l.length; while (a < b) { const m = (a + b) >> 1; if (keyAt(x, m) < k) a = m + 1; else b = m; }
    const out = []; for (; a < x.l.length && keyAt(x, a) === k; a++) out.push(x.l[a]); return out;
  }

  // ---------- one entry ----------
  const LISTS = { '=1': 'The Intercontinental Dictionary Series', '=2': 'World Loanword Database' };
  function entry(line, lang) {
    const f = line.split('\t'), to = f[1][0] === '>';
    return to ? { lang, word: f[0], latin: '', sound: '', kind: '', mean: [], base: { word: f[2], how: f[1].slice(1) || 'form of' }, via: null, source: 'Wiktionary' }
      : { lang, word: f[0], latin: f[2], sound: f[3], kind: LISTS[f[1]] ? '' : KIND[f[1]] || f[1], mean: f.slice(4), base: null, via: null, source: LISTS[f[1]] || 'Wiktionary' };
  }
  const bare = w => String(w == null ? '' : w).normalize('NFC').replace(/[\u00ad\u200b-\u200f]/g, '').replace(/[\u2018\u2019\u02bc]/g, '\'').replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, '');
  async function get(w, lang) { // the entries of a word, best first
    const L = (await find(lang, key(w))).map(l => entry(l, lang)), low = w.toLowerCase(), first = w[0] !== low[0] && w.slice(1) === low.slice(1);   // "The" at the beginning of a sentence is also "the"
    const rank = e => e.word === w || first && e.word === low ? 0 : e.word.toLowerCase() === low ? 1 : 2; const S = L.map((e, i) => [rank(e), i, e]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), n = S.filter(x => !x[0]).length; return (n ? S.slice(0, n + 4) : S).map(x => x[2]);   // the word itself, and a few written almost like it
  }
  async function follow(L, lang) { // what a form points to stands right behind it; a form of a form goes one step on
    const out = [], seen = new Set(), had = new Set(), put = e => { const k = [e.word, e.kind, e.mean[0] || '', e.base ? e.base.word : ''].join('\t'); if (had.has(k)) return; had.add(k); out.push(e); }, self = new Set(L.map(e => e.word));
    for (const e of L) {
      put(e); if (!e.base || seen.has(e.base.word) || seen.size > 3) continue; seen.add(e.base.word); const via = { word: e.word, how: e.base.how };
      let B = []; try { B = (await get(e.base.word, lang)).filter(x => x.word === e.base.word); const own = B.filter(x => x.mean.length), on = !own.length && B.find(x => x.base && !self.has(x.base.word)); if (on) B = (await get(on.base.word, lang)).filter(x => x.word === on.base.word && x.mean.length); else B = own; } catch (x) { if (!out.some(q => q.mean.length)) throw x; B = []; }
      B.slice(0, 5).forEach(x => put(Object.assign(x, { via })));
    }
    return out;
  }

  // ---------- looking up ----------
  const link = w => 'https://en.wiktionary.org/wiki/' + encodeURIComponent(w.replace(/ /g, '_'));
  async function look(word, lang) {
    lang = lang || 'en'; const l = byCode.get(lang), w = bare(word), a = { word: w, lang, name: l ? l.name : '', state: 'none', say: '', entries: [], near: [], credit: CREDIT, link: link(w) };
    if (off()) return Object.assign(a, { state: 'off', say: 'The dictionaries are on the public page. This app cannot reach them.' });
    if (!l) return Object.assign(a, { state: 'off', say: 'There is no dictionary for this language.' }); if (!w) return Object.assign(a, { say: 'There is no word here.' });
    try {
      let L = await get(w, lang); const s = /^(.{2,})'s?$/i.exec(w); if (!L.length && s) L = await get(s[1], lang);   // the cat's
      a.entries = (await follow(L.slice(0, 14), lang)).slice(0, 24); if (a.entries.length) { a.state = 'ok'; const o = [...new Set(a.entries.map(e => e.source))].filter(x => x !== 'Wiktionary'); if (o.length) a.credit = (a.entries.some(e => e.source === 'Wiktionary') ? CREDIT + '; ' : '') + o.join(' and ') + ', CC BY 4.0'; a.link = link(a.entries[0].word); return a; }
      a.near = await near(w, lang); a.say = 'Not in the ' + l.name + ' dictionary.'; return a;
    } catch (e) { return Object.assign(a, { state: 'away', say: e.code === 'often' ? 'Too many requests from here just now. Try again in a few minutes.' : 'This part of the dictionary is not on this device yet, and the net cannot be reached.' }); }
  }
  // how many letters have to be changed, put in, left out or swapped; more than most: most + 1
  function apart(a, b, most) {
    if (Math.abs(a.length - b.length) > most) return most + 1; let p2 = null, p = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) { const c = [i]; let low = i; for (let j = 1; j <= b.length; j++) { let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (p2 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1); c.push(v); if (v < low) low = v; } if (low > most) return most + 1; p2 = p; p = c; }
    return p[b.length];
  }
  async function near(word, lang) { // from the commonest words of the language, and from the words around it in the alphabet
    lang = lang || 'en'; if (!byCode.has(lang) || off()) return []; const k = key(bare(word)), most = k.length < 5 ? 1 : 2, got = new Map(); if (!k) return [];
    const take = (w, q, order) => { const d = apart(k, q, most); if (d <= most && (d || w !== word)) { const v = d * 1e6 + (w[0] === word[0] ? 0 : 2e5) + order, old = got.get(w); if (old == null || v < old) got.set(w, v); } };
    try { const t = await file(lang + '/w.z'); t.split('\n').forEach((w, i) => { if (w && Math.abs(w.length - k.length) < 4) take(w, key(w), i); }); } catch (e) { }
    try { const I = await index(lang), x = await piece(lang, Math.max(0, under(I.keys, k))); x.l.forEach((l, i) => take(l.slice(0, l.indexOf('\t')), keyAt(x, i), 1e5 + (l.includes('\t>') ? 5e4 : 0))); } catch (e) { }
    return [...got].sort((a, b) => a[1] - b[1]).slice(0, 8).map(x => x[0]);
  }
  // ---------- is it a word at all: one file of marks for a language (a Bloom filter: about 1 in 1,000 is wrongly called a word), and one small file that says in which languages ----------
  const ALSO = 64, hash = (k, seed) => { let h = 0x811c9dc5 ^ seed; for (let i = 0; i < k.length; i++) { h = Math.imul(h ^ k.charCodeAt(i), 0x01000193); } h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); return (h ^ h >>> 13) >>> 0; };
  const spots = (k, n) => { const a = hash(k, 1), b = hash(k, 2) | 1, o = []; for (let i = 0; i < 10; i++) o.push(((a + Math.imul(i, b)) >>> 0) % n); return o; };
  const marks = new Map();
  async function many(words, lang) { // -> { word as asked: true }
    lang = lang || 'en'; const o = {}; if (!byCode.has(lang) || off()) return o; let p = marks.get(lang);
    if (!p) { p = kindOf() === 'full' ? bytes(lang + '/b.z').then(inflate) : index(lang).then(async I => { const s = new Set(); for (let i = 0; i < I.keys.length; i++) { const x = await piece(lang, i); x.l.forEach((l, j) => s.add(keyAt(x, j))); } return s; }); marks.set(lang, p); p.catch(() => marks.delete(lang)); }
    let b; try { b = await p; } catch (e) { return o; } for (const w of words) { const k = key(bare(w)); if (k && (b instanceof Set ? b.has(k) : spots(k, b.length * 8).every(i => b[i >> 3] >> (i & 7) & 1))) o[w] = true; } return o;
  }
  async function also(word) { // -> [{ code, name }], at most 12, in the order of DICT.langs()
    const k = key(bare(word)); if (!k || off() || kindOf() !== 'full') return []; let t; try { t = await file('a/' + hash(k, 7) % ALSO + '.z'); } catch (e) { return []; }
    const i = t.startsWith(k + '\t') ? 0 : t.indexOf('\n' + k + '\t') + 1; if (!i && !t.startsWith(k + '\t')) return []; const e = t.indexOf('\n', i); return [...t.slice(i + k.length + 1, e < 0 ? undefined : e)].map(c => D.langs[c.charCodeAt(0) - 35]).filter(Boolean).slice(0, 12).map(l => ({ code: l.code, name: l.name }));
  }
  // ---------- as books: a volume of a dictionary is a book like any other, its text decides where it stands (dict-book.js). id: dict<version>-<language>-<c: the common words, v: all><volume> ----------
  // the volumes of the version before this one (D.old: its name, and for each language [volumes, of common words, part]) stay books of the library: they open and are known by their names
  const item = id => {
    const m = /^dict([a-z0-9]+)-([a-z]+)-([cv])(\d+)$/.exec(id || ''); let l = m && byCode.get(m[2]), old = false; if (!l) return null;
    if (m[1] !== String(D.name || '')) { const o = D.old && m[1] === D.old.name && D.old.langs[m[2]]; if (!o) return null; old = true; l = Object.assign({}, l, { vols: o[0], common: o[1] }); }
    const ed = m[3], k = +m[4], n = ed === 'c' ? l.common || 0 : l.vols || 0; if (k < 1 || k > n) return null;
    const a = dictMeta(l, ed, k, n, 0); return { id, kind: 'dict', slip: l.name, vol: true, home: '', fill: 'blank', seed: 1, dict: { code: l.code, ed, k, n, old }, ed: [{ lang: 'en', name: 'English', title: a.title + (a.by ? ', ' + a.by.charAt(0).toLowerCase() + a.by.slice(1) : ''), by: '', year: '', note: l.where, credit: a.credit }] };
  };
  const bookId = (code, ed, k) => 'dict' + D.name + '-' + code + '-' + ed + k;
  // the volumes of one language: [{ ed, vols: [id, ...] }], the common words first
  const books = code => { const l = byCode.get(code), ids = (ed, n) => Array.from({ length: n || 0 }, (_, i) => bookId(code, ed, i + 1)); return l ? [{ ed: 'c', vols: ids('c', l.common) }, { ed: 'v', vols: ids('v', l.vols) }].filter(x => x.vols.length) : []; };
  async function volume(id) { // the book, as FP.book gives it
    const it = item(id); if (!it) throw new Error('This page does not have this dictionary.'); if (off()) throw new Error('The dictionaries are on the public page. This app cannot reach them.');
    const { code, ed, k, n, old } = it.dict, l = byCode.get(code), e = it.ed[0]; let t; try { t = await file((old ? '@' : '') + 'b/' + code + '/' + ed + k + '.z'); } catch (x) { throw new Error(x.code === 'often' ? 'too many requests from here just now. Try again in a few minutes.' : 'this volume is not on this device yet, and the net cannot be reached.'); }
    const arts = dictArts(t, code), s = dictSet(arts, dictMeta(l, ed, k, n, arts.length)), flow = s.flow; delete s.flow;
    return Object.assign({ key: id + '|en', id, lang: 'en', kind: 'dict', fill: 'blank', ed: e, title: e.title, by: '', src: null, arts, mkFlow: () => flow, code }, s);
  }
  // in which volume of the whole dictionary a word stands, without fetching the volume: { id, ed, k, of, word }, or null. No order is worked out here: the file beside the word's lookup file says
  // it. In the common words first; ed 'v': in the volumes of all words. a: what look() gave, when the caller has it
  async function volOf(code, word, a, ed) {
    const l = byCode.get(code); if (!l || !word) return null; const e = (a || await look(word, code)).entries.find(x => x.mean.length); if (!e) return null;
    const I = await index(code), n = under(I.keys, key(e.word)); if (n < 0) return null; const x = await piece(code, n), words = [...new Set(x.l.map(q => q.split('\t', 2)).filter(q => q[1][0] !== '>').map(q => q[0]))], j = words.indexOf(e.word); if (j < 0) return null;
    const q = ((await file(code + '/' + n + 'v.z')).split('\n')[j] || '').split(','), c = q[1] && ed !== 'v' ? 'c' : 'v', k = +(c === 'c' ? q[1] : q[0]); return k ? { id: bookId(code, c, k), ed: c, k, of: c === 'c' ? l.common : l.vols, word: e.word } : null;
  }
  // where a word stands: { id, page, run: [from, to] }, or null
  async function where(code, word, ed) {
    const v = await volOf(code, word, null, ed); if (!v) return null; const id = v.id, B = await FP.book(id, 'en'), i = B.arts.findIndex(y => y.word === v.word); if (i < 0) return null; const [p, at] = B.spots[i]; return { id, i, page: p, run: [p * 3200 + at, p * 3200 + at + Math.min(38, B.arts[i].show.split(' ')[0].length)] };
  }
  // a volume that was taken from its shelf in the library: known by its title page
  function byTitle(head) {
    const w = head.replace(/\s+/g, ' ').trim(); for (const l of D.langs) { const t = frontFold(l.name.toUpperCase()) + (l.list ? ' WORD LIST' : ' DICTIONARY'); if (!w.startsWith(t)) continue; const m = /[Vv]olume (\d+) of (\d+)/.exec(w), ed = /common words/.test(w) ? 'c' : 'v'; return bookId(l.code, ed, m ? +m[1] : 1); } return null;
  }
  // every volume that may bear this title page: of this version, and of the one before
  function byTitles(head) { const id = byTitle(head); if (!id) return []; return [id].concat(D.old ? id.replace('dict' + D.name + '-', 'dict' + D.old.name + '-') : []).filter(item); }
  return { item, books, volume, volOf, where, byTitle, byTitles, credits: true, look, near, many, also, hash, spots, ALSO, key, langs: () => D.langs.map(l => Object.assign({}, l)), has: c => byCode.has(c), parts: PARTS, get kind() { return kindOf(); }, credit: CREDIT, KIND, less, file, index, _: { mem, lines, apart, bare } };
})();
if (typeof module !== 'undefined') module.exports = DICT; else window.DICT = DICT;
