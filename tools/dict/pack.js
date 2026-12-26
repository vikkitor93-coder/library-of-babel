// Dictionaries, step 2: the small files of step 1 -> the files the game reads (src/dict.js says what is in them).
//   node --max-old-space-size=12000 tools/dict/pack.js DATA SIMPLE OUT [codes]
// OUT/<code>/<n>.z  the words, in the order of DICT.key     OUT/<code>/i.z  which file begins where     OUT/<code>/w.z  the commonest words     OUT/<code>/b.z  is this a word at all (DICT.many)
// OUT/<code>/v1.z ...   a volume of the dictionary as a book (src/dict-book.js): word, Latin letters, kind, meanings     OUT/<code>/c1.z ...   the same for the common words, where all of them fill many volumes
// OUT/a/<n>.z       in which languages a word is found (DICT.also)     OUT/langs.json  what there is
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), ROOT = path.join(__dirname, '..', '..'), [DATA, SIMPLE, OUT, only] = process.argv.slice(2);
const DICT = require(path.join(ROOT, 'src', 'dict.js')), { key, less } = DICT, BOOK = require(path.join(ROOT, 'src', 'dict-book.js')), COMMON = { en: 3 }, MANY = 2, PIECE = 200000, FORMS = 250000, FEWEST = +process.env.FEWEST || 1950;
const LANGS = fs.readFileSync(path.join(__dirname, 'langs.txt'), 'utf8').split('\n').filter(l => l && l[0] !== '#').map(l => { const [code, part, name, own, where] = l.split('\t'); return { code, part, name, own, where }; });
const text = p => fs.existsSync(p) ? zlib.gunzipSync(fs.readFileSync(p), { maxOutputLength: 4e9 }) : null;
function* rows(p) { const b = text(p); if (!b) return; for (let a = 0, e; a < b.length; a = e + 1) { e = b.indexOf(10, a); if (e < 0) e = b.length; if (e > a) yield JSON.parse(b.toString('utf8', a, e)); } }
const flat = s => String(s).replace(/[\t\n\r]+/g, ' ').normalize('NFC').trim(), z = s => zlib.deflateRawSync(Buffer.from(s, 'utf8'), { level: 9, memLevel: 9 });
const put = (p, b) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, b); return b.length; };
const ALSO = Array.from({ length: DICT.ALSO }, () => new Map());
function one(l, no) {
  const c = l.code, f = k => path.join(DATA, k, c + '.jsonl.gz'), R = [], own = new Set(), ptr = new Map(), order = new Map(), names = new Set(); let n = 0;
  const fp = path.join(DATA, 'freq', c + '.txt'); if (fs.existsSync(fp)) fs.readFileSync(fp, 'utf8').split('\n').forEach((w, i) => { if (!order.has(w)) order.set(w, i); }); const freq = w => { const a = order.get(w.toLowerCase()); return a == null ? 1e9 : a; };
  // Simple English first: short, clear sentences, made for learners. Then what the large one says
  const easy = new Map(); if (c === 'en') for (const e of rows(path.join(SIMPLE, 'w', 'en.jsonl.gz'))) if (e[5].length) { const k = e[1] + '\t' + e[2]; easy.set(k, (easy.get(k) || []).concat(e[5])); }
  const line = (w, k, latin, sound, mean) => [w, k, latin, sound].concat(mean).map(flat).join('\t');
  const add = (seq, w, s) => { R.push([key(w), w, seq, s]); };
  const point = (seq, w, base, how) => { w = flat(w); base = flat(base); if (!w || w === base) return; let s = ptr.get(w); if (!s) ptr.set(w, s = new Set()); if (s.has(base) || s.size > 5) return; s.add(base); add(seq, w, w + '\t>' + (how === 'form of' ? '' : flat(how)) + '\t' + base); };
  for (const e of rows(f('w'))) {
    const w = flat(e[1]); if (!w || w.length > 90) continue; let mean = e[5]; const k = w + '\t' + e[2], s = easy.get(k); if (s && mean.length) { mean = s.slice(0, 8).concat(mean.filter(m => !s.includes(m))); easy.delete(k); }
    if (mean.length) { if (e[2] === 'N' && !own.has(w)) names.add(w); else if (e[2] !== 'N') names.delete(w); own.add(w); n++; add(e[0] * 2, w, line(w, e[2], e[3] === w ? '' : e[3], e[4], mean)); } for (const [b, how] of e[6]) point(e[0] * 2 + 1, w, b, how);
  }
  for (const [k, mean] of easy) { const [w, kind] = k.split('\t'); own.add(w); add(9e15, w, line(w, kind, '', '', mean.slice(0, 12))); }
  // words that only stand in the lists of translations: their meaning is the English word
  const tr = new Map(); let more = 0; for (const [, w0, latin, en, kind, sense] of rows(f('t'))) { const w = flat(w0); if (!w || own.has(w) || ptr.has(w) || w.length > 40 || w.split(' ').length > 3 || /[[\]{}<>|]/.test(w)) continue; const k = w + '\t' + kind; let t = tr.get(k); if (!t) tr.set(k, t = { w, kind, latin: '', m: new Map() }); t.latin = t.latin || latin; if (!t.m.has(en) && t.m.size < 6) t.m.set(en, sense); }
  for (const t of tr.values()) { if (!own.has(t.w)) { own.add(t.w); more++; } add(9.0e15 + 1, t.w, line(t.w, t.kind, t.latin === t.w ? '' : t.latin, '', [...t.m].map(([en, s]) => s && s.toLowerCase() !== en.toLowerCase() ? en + ' (' + s + ')' : en))); }
  // word lists, for languages Wiktionary has little of
  const xs = new Map(); let listed = 0; for (const [w0, m, s] of rows(f('x'))) { const w = flat(w0); if (own.has(w)) continue; const k = w + '\t' + s; if (!xs.has(k)) xs.set(k, []); if (!xs.get(k).includes(m)) xs.get(k).push(m); }
  const src = new Set(); for (const [k, m] of xs) { const [w, s] = k.split('\t'); if (!own.has(w)) { own.add(w); listed++; } src.add(+s); add(9.0e15 + 2, w, line(w, '=' + s, '', '', m.slice(0, 8))); }
  if (own.size < FEWEST) { console.log(c.padEnd(4), l.name.padEnd(22), 'SHORT', own.size, 'words, of these', more, 'from translations,', listed, 'from word lists'); return { short: own.size }; }
  // inflected forms from the tables: first those that are met in real texts, then the rest of the commonest words, up to a limit
  const F = []; for (const [seq, b, list] of rows(f('f'))) { const fb = freq(b); for (const w of list) if (!own.has(w) && !ptr.has(w) && (w[0] !== '-' || b[0] === '-') && !/[\d()[\]/]/.test(w)) F.push([freq(w), fb, seq, w, b]); }
  F.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]); let forms = 0; for (const [, , seq, w, b] of F) { if (forms >= FORMS) break; point(seq * 2 + 1, w, b, 'form of'); forms++; }
  // words in other letters can be asked for as they are written in Latin ones
  let lat = 0; for (const r of R.slice()) { const q = r[3].split('\t'); if (q[1][0] === '>' || !q[2]) continue; const k = key(q[2]); if (k && k !== r[0]) { R.push([k, q[2], 9.0e15 + 3, q[2] + '\t>in Latin letters\t' + r[1]]); lat++; } }
  // sorted: by key; the same key: words in the order they came, each word's lines together
  const first = new Map(); for (const r of R) { const v = first.get(r[1]); if (v == null || r[2] < v) first.set(r[1], r[2]); } R.sort((a, b) => less(a[0], b[0]) || first.get(a[1]) - first.get(b[1]) || less(a[1], b[1]) || a[2] - b[2]);
  const dir = path.join(OUT, c); fs.rmSync(dir, { recursive: true, force: true }); const keys = []; let cur = [], size = 0, bytes = 0, big = 0; const shut = () => { if (!cur.length) return; const b = put(path.join(dir, keys.length - 1 + '.z'), z(cur.join('\n'))); bytes += b; big = Math.max(big, b); cur = []; size = 0; };
  let was = null, last = ''; for (const r of R) { if (r[0] !== was) { if (size > PIECE) shut(); was = r[0]; } if (!cur.length) keys.push(r[0]); if (r[3] === last) continue; last = r[3]; cur.push(r[3]); size += Buffer.byteLength(r[3]) + 1; } shut();
  // the commonest words (for DICT.near); is this a word (DICT.many): the commonest 200,000, names only where they are common
  const known = [...order.keys()].filter(w => own.has(w) || ptr.has(w)), common = known.slice(0, 20000); if (common.length) bytes += put(path.join(dir, 'w.z'), z(common.join('\n')));
  const B = new Set(); for (const L of [known, own, ptr.keys()]) for (const w of L) { if (B.size >= 200000) break; if (w.length < 25 && !w.includes(' ') && (L === known || !names.has(w))) B.add(key(w)); } const bits = Buffer.alloc(Math.ceil(B.size * 14 / 8 / 4) * 4 || 4); for (const k of B) for (const i of DICT.spots(k, bits.length * 8)) bits[i >> 3] |= 1 << (i & 7); bytes += put(path.join(dir, 'b.z'), zlib.deflateRawSync(bits));
  // in which languages is it a word: the commonest 20,000 of each
  { const T = new Set(); for (const L of [common, own]) for (const w of L) { if (T.size >= 20000) break; if (w.length < 25 && !names.has(w)) T.add(key(w)); } for (const k of T) { const m = ALSO[DICT.hash(k, 7) % DICT.ALSO]; m.set(k, (m.get(k) || '') + String.fromCharCode(35 + no)); } }
  // ---------- the books ----------
  const by = new Map(), latinOnly = { n: 0 }; for (const r of R) { const q = r[3].split('\t'); if (q[1][0] === '>') continue; let a = by.get(r[1]); if (!a) { const head = BOOK.dbHead(r[1], q[2]); by.set(r[1], a = { w: r[1], head, k: BOOK.dbKey(head), l: [], m: 0, f: freq(r[1]) }); if (head !== BOOK.dbFold(r[1])) latinOnly.n++; }
    const m = q.slice(4, 10).map(x => x.length > 200 ? x.slice(0, x.lastIndexOf(' ', 197)).replace(/[ ,;:]+$/, '') + '...' : x); a.m += q.length - 4; a.l.push([r[1], q[2], q[1]].concat(m).join('\t')); }
  const all = [...by.values()].filter(a => a.head), lost = by.size - all.length, sorted = L => L.slice().sort((a, b) => less(a.k, b.k) || less(a.head, b.head) || less(a.w, b.w)), meta = { code: c, name: l.name, latin: latinOnly.n > all.length / 2, src: [...src] }, books = {};
  const arts = L => BOOK.dictArts(L.map(a => a.l.join('\n')).join('\n'));
  const cut = L => { const A = arts(L), o = []; for (let i = 0; i < A.length;) { const n = BOOK.dictFit(A, i); if (!n) throw new Error(c + ': an article has no room'); o.push([i, i + n]); i += n; } return o; };
  const write = (ed, L) => { const V = cut(L); books[ed] = V.map(([a, b], i) => { const part = L.slice(a, b), t = part.map(x => x.l.join('\n')).join('\n'); bytes += put(path.join(dir, ed + (i + 1) + '.z'), z(t)); const r = BOOK.dictSet(BOOK.dictArts(t), BOOK.dictMeta(meta, ed, i + 1, V.length, b - a)); return [part[0].k, b - a, BOOK.dictSum(r.str)]; }); };
  const whole = sorted(all); write('v', whole); if (books.v.length > MANY) { const want = COMMON[c] || 1, rank = all.slice().sort((a, b) => a.f - b.f || b.m - a.m || less(a.k, b.k)); let lo = 1000, hi = rank.length; while (hi - lo > 100) { const mid = (lo + hi) >> 1; if (cut(sorted(rank.slice(0, mid))).length <= want) lo = mid; else hi = mid; } write('c', sorted(rank.slice(0, lo))); }
  bytes += put(path.join(dir, 'i.z'), z(JSON.stringify({ keys, common: common.length, books })));
  const o = { code: c, name: l.name, own: l.own, part: l.part, where: l.where, words: own.size, forms: ptr.size, latin: meta.latin, vols: books.v.length, common: (books.c || []).length, cwords: (books.c || []).reduce((a, v) => a + v[1], 0), files: keys.length, kb: Math.round(bytes / 1024), src: [...src] };
  console.log(c.padEnd(4), l.name.padEnd(22), String(own.size).padStart(8), 'words', String(more).padStart(6), 'transl', String(listed).padStart(5), 'lists', String(ptr.size).padStart(8), 'forms', String(lat).padStart(7), 'latin', String(keys.length).padStart(4), 'files', String(o.kb).padStart(6), 'KB, largest', big >> 10, 'KB,', o.vols, 'volumes, common', o.common, '(' + o.cwords + ' words), not in the books', lost); return o;
}
const done = [], short = []; for (const l of LANGS) { if (only && !only.split(',').includes(l.code)) continue; const o = one(l, done.length); if (o.short != null) short.push({ code: l.code, name: l.name, part: l.part, words: o.short }); else done.push(o); }
let ab = 0; ALSO.forEach((m, i) => { ab += put(path.join(OUT, 'a', i + '.z'), z([...m].sort((a, b) => less(a[0], b[0])).map(x => x[0] + '\t' + x[1]).join('\n'))); });
put(path.join(OUT, 'langs.json'), Buffer.from(JSON.stringify({ langs: done, short }, null, 1))); console.log(done.length, 'languages,', done.reduce((a, l) => a + l.words, 0), 'words,', Math.round(done.reduce((a, l) => a + l.kb, 0) / 1024 + ab / 1048576), 'MB (in which languages:', ab >> 10, 'KB);', short.length, 'fall short');
