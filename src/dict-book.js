// =====================================================================
// Dictionaries as books: the words of one volume -> its 410 pages. No DOM; also loaded by Node (tools/dict/pack.js, which cuts a dictionary into volumes with the same code).
// A volume's text decides where it stands in the library, so what is made here may never change for a version of the data that is out: change nothing below without a new
// version of the data (DICT_DATA). test/dict.js holds the sums of some volumes.
//   dictArts(text, code)   the lines of a volume's file (word, Latin letters, kind, meaning ... between tabs) -> the articles, in their order. From version 2 of the data on, a line
//                          that begins with a tab names the letter that the articles after it stand under; their order is the file's (tools/dict/order.js). Without such lines: version 1
//   dictSet(arts, meta)    -> { str, first, last, words, toc, flow, spots }: as frontSet gives them. flow: the reading view, with the real letters. spots: where each article begins
//   dictFit(arts, from)    how many articles from this one on fill a volume
// The page: the first and the last word of the page and its number at the top, a rule, two columns of 38 letters; what goes on after the first line of an article stands two letters in.
// =====================================================================
const DB = { W: 38, GAP: 4, TOP: 2, FIRST: 2, ROWS: 38 };   // FIRST: the page index of the first page with words (0 = title, 1 = how to read it)
const DB_KIND = { n: 'n.', v: 'v.', a: 'adj.', r: 'adv.', pn: 'pron.', pp: 'prep.', po: 'postp.', c: 'conj.', i: 'interj.', nu: 'num.', N: 'prop.', ph: 'phr.', pr: 'proverb', 'x-': 'prefix', '-x': 'suffix', '-x-': 'affix', 'x-x': 'affix', d: 'det.', ar: 'article', pt: 'particle', ct: 'contr.', ab: 'abbr.', ch: 'char.', sy: 'sign', l: 'letter', rt: 'root', cl: 'counter' };
const DBO = typeof module !== 'undefined' && typeof SCRIPTS === 'undefined' ? require('./ownletters.js') : { get write() { return SCRIPTS.write; }, get scriptOf() { return SCRIPTS.scriptOf; } };
const DBT = typeof module !== 'undefined' && typeof frontFold === 'undefined' ? require('./front-type.js') : { get frontFold() { return frontFold; }, get frontCant() { return frontCant; }, get ftTitle() { return ftTitle; } };
// letters of the languages of the world that the library's spelling (front-type.js) does not know, and what comes nearest
const DB_ROUGH = (() => { const m = {}; '\u0253b \u0257d \u0199k \u01b4y \u0294\' \u02c0\' \u0241\' \u0242\' \u0268i \u026ai \u0269i \u0289u \u028au \u028bv \u0272ny \u0273n \u0263gh \u0283sh \u0292zh \u028ely \u027er \u027br \u027dr \u0279r \u0280r \u0282sh \u0290zh \u0288t \u0256d \u0250a \u0251a \u0252o \u0264o \u026fu \u0265w \u026d1l \u026bl \u026clh \u026eldh \u0278f \u03b2b \u03c7kh \u028cu \u0275o \u0261g \u0260g \u029bg \u0262g \u0127h \u0295\' \u01c0| \u01c1|| \u01c2| \u01c3! \u02d0 \u02b0h \u02b7w \u02b2y \u207fn \u02e0 \u02c8 \u02cc \u0237j \u025ce \u025ae \u029dy \u0255sh \u0291zh \u00f8o \u0111d \ua78c\' \u02bb\' \u1d7bi \u0180b \u019ap \u01a5p \u01adt \u0276oe \u0258e \u0271m \u0274n'.split(' ').forEach(x => { const c = [...x][0], t = x.slice(c.length).replace('1l', 'l'); m[c] = t; const C = c.toUpperCase(); if (C !== c && C.length === 1) m[C] = t.charAt(0).toUpperCase() + t.slice(1); }); return m; })();
const dbRough = s => /[\u0180-\u02e0\u03b2\u03c7\u1d7b\u207f\ua78b\ua78c]/.test(s) ? [...s].map(c => c in DB_ROUGH && DBT.frontCant(c).length ? DB_ROUGH[c] : c).join('') : s;
// How a word is read, in plain letters: the scholars' signs of the source become what a reader of English would write (sams with a hook -> shams, sakti -> shakti).
// One table for all, and what differs by language before it: "sign spelling", c also where the sign is a plain letter
const DB_READ = (() => {
  const T = s => { const m = new Map(); for (const x of s.normalize('NFC').split(' ')) { const [a, b] = x.split('='); m.set(a, b || ''); } return m; }, IND = 'ṣ=sh ŕ=ri r̥=ri r̥̄=ri l̥=li l̥̄=li x=kh';
  const o = { '': T('š=sh ş=sh ś=sh x̌=sh ž=zh ź=zh č=ch ç=ch ḵ=kh ḫ=kh ẖ=kh ḡ=gh ġ=gh ğ=gh ɣ=gh γ=gh ṯ=th ḏ=dh ǰ=j ǧ=j ǯ=j ŋ=ng ı=i ä=a å=a ö=o ü=u ʹ= ʺ= ⁿ=n ᵐ=m ʷ=w ʸ=y'),
    he: T('ṯ=t ḏ=d ḡ=g ḇ=v p̄=f ṣ=ts ś=s'), ps: T('x=kh c=ts ś=ts ź=dz ǧ=gh ǵ=zh'), fa: T('x=kh'), ka: T('c̣=ts c=ts č̣=ch ʒ=dz x=kh'), hy: T('c=ts j=dz x=kh w=v ʻ='), am: T('ä=e ə=i ǝ=i ñ=ny ś=s ṣ=ts ṣ́=ts ḫ=h x̣=kh č̣=ch'), mn: T('c=ts j=y x=kh q=kh'), kk: T('c=ts x=kh'), ky: T('c=ch'), zh: new Map(), ind: T(IND), ta: T(IND + ' ḻ=zh') };
  o.ti = o.am; o.ml = o.ta; for (const c of 'hi mr ne sa gu pa bn as or si te kn ur'.split(' ')) o[c] = o.ind; o.mr = new Map([...o.ind, ...T('ċ=ts j̈=z')]); return o;
})();
const DB_INDIC = /^(hi|mr|ne|sa|gu|pa|bn|as|or|si|ta|te|kn|ml|ur)$/;
function dbRead(latin, code) {
  let s = String(latin).normalize('NFC'); if (/^[ -~]*$/.test(s) && !/[cjwxq]/i.test(s)) return s;
  if (DB_INDIC.test(code)) s = s.normalize('NFD').replace(/([aeiou]\p{M}*?)[\u0303\u0360](\p{M}*)(?=(.?))/giu, (m, a, b, c) => a + b + (/[pbm]/i.test(c) ? 'm' : 'n')).normalize('NFC').replace(/cch?|ch?/gi, x => { const y = { cch: 'cch', cc: 'cch', ch: 'chh', c: 'ch' }[x.toLowerCase()]; return x[0] === 'C' ? 'C' + y.slice(1) : y; }).replace(/(^|[\s-]|(?![aeiouāīūēōæ])\p{L})ṛ(?=(?![aeiouāīūēōæh])\p{L})/giu, '$1ri').replace(/ṅ(?![gkGK])/g, 'ng');
  if (code === 'zh') s = s.replace(/([ln])[üǖǘǚǜ]/gi, '$1yu').replace(/[\u2070-\u209c\u00b9\u00b2\u00b3]+/g, x => x.includes('\u207f') ? 'n' : '');   // the figures of the tones go, as the accents do
  const A = DB_READ[''], B = DB_READ[code] || A;
  const up = c => !!c && c !== c.toLowerCase();
  return s.replace(/\p{L}\p{M}*|[ʹʺⁿᵐʷʸʻ]/gu, (x, at) => { const l = x.toLowerCase(), y = B.has(l) ? B.get(l) : A.has(l) ? A.get(l) : null, n = s[at + x.length]; return y == null ? x : x === l || !y ? y : up(n) || up(s[at - 1]) && !/\p{L}/u.test(n || '') ? y.toUpperCase() : y[0].toUpperCase() + y.slice(1); });
}
// a text on the page: words of other alphabets as marks (ownletters.js), Latin letters as the library spells them
const DB_OTHER = /[^\s!-~]*[^\s!-~\u0080-\u024f\u1e00-\u1eff\u02b0-\u02ff\u0300-\u036f\u2000-\u206f]+[^\s!-~]*/g;
function dbFold(s) { const f = DBT.frontFold; if (/^[ -~]*$/.test(s)) return s; s = dbRough(s.normalize('NFC')).replace(/([\u2e80-\u9fff\ud800-\udfff]) (?=[\/\uff0f][\u2e80-\u9fff\ud800-\udfff])/g, '$1').replace(DB_OTHER, w => { const c = DBO.scriptOf(w); return c && c !== 'l' ? DBO.write(w) : w; }); if (DBT.frontCant(s).length) { const b = new Set(DBT.frontCant(s)); s = [...s].filter(c => !b.has(c)).join('').replace(/\(\s*[,;]?\s*\)|\[\s*\]|"\s*"/g, ''); } return f(s).replace(/\s+/g, ' ').trim(); }
const dbHead = (word, latin, code) => (word = dbRough(word), DBT.frontCant(word).length ? latin ? dbFold(dbRead(latin, code)) : '' : DBT.frontFold(word).replace(/\s+/g, ' ').trim());   // how the word stands on the page; '' = it cannot
// what stands for a word on the page: its own letters, and after a word of another alphabet how it is read
const dbWord = (word, head) => { if (/^[ -~]*$/.test(word)) return word.replace(/\s+/g, ' ').trim(); const m = DBO.write(word), c = [...word].map(x => DBO.scriptOf(x)).find(Boolean) || 'u'; return c === 'l' || !head ? m : m + ' ' + head; };
const dbKey = head => head.toLowerCase().replace(/[^a-z0-9]+/g, '') || head;
// the same for the words in brackets after a word of another alphabet, inside a meaning
const dbSay = (t, code) => /^[ -~]*$/.test(t) ? t : t.normalize('NFC').replace(/([^\0-\u024f\u1e00-\u1eff\u2000-\u206f]) \(([^()",;]+)/g, (m, a, b) => a + ' (' + dbRead(b, code));
function dictArts(text, code) {
  const out = []; let a = null, sec = null; for (const l of text.split('\n')) { if (!l) continue; const f = l.split('\t'); if (!f[0]) { sec = f[1]; a = null; continue; } if (!a || a.word !== f[0]) { const head = dbHead(f[0], f[1], code); out.push(a = { code, word: f[0], latin: f[1], head, show: dbWord(f[0], head), key: head ? dbKey(head) : f[0], sec, kinds: [] }); } a.kinds.push([f[2], f.slice(3)]); } return out;
}
const dbKinds = (a, fold) => a.kinds.map(([k, m]) => { const n = m.map(fold).filter(Boolean), q = DB_KIND[k]; return (q ? q + ' ' : '') + (n.length > 1 ? n.map((x, i) => (i + 1) + '. ' + x.replace(/[.;]$/, '')).join('; ') : (n[0] || '').replace(/[.;]$/, '')); }).join('. -- ') + '.';
const dbLetter = k => /^[a-z]/.test(k) ? k[0].toUpperCase() : '0-9';
function dbCut(t, w) { // where a word that is too long for a line may be cut: never inside a mark, and a comma or a slash after a mark stays with it
  if (!t.includes('~')) return w; let k = 0, at = 0, m; const re = /\{[a-zA-Z]~[!-z|~]+?\}/g;
  while ((m = re.exec(t)) && m.index <= w) { if (m.index > at && !/^["'(\[]+$/.test(t.slice(at, m.index))) k = m.index; at = m.index + m[0].length; while (at < t.length && at <= w && /[!"'),.\/:;?\]]/.test(t[at])) at++; if (at > w) return k || w; k = at; } return w;
}
function dbLines(a) { // an article in lines of one column
  const out = []; let cur = '', w = DB.W; const cut = () => { out.push(out.length ? '  ' + cur : cur); cur = ''; w = DB.W - 2; };
  for (let t of (a.show + ', ' + dbKinds(a, x => dbFold(dbSay(x, a.code)))).split(' ')) { if (cur && cur.length + 1 + t.length <= w) { cur += ' ' + t; continue; } if (cur) cut(); while (t.length > w) { const k = dbCut(t, w); cur = t.slice(0, k); t = t.slice(k); cut(); } cur = t; } if (cur) cut(); return out;
}
// articles into columns and pages, from article `from` on. put(page, column, row, text) and at(article, page, column, row) are told where everything goes; -> the first article that has no room
function dbLay(arts, from, pages, put, at) {
  let p = 0, c = 0, y = 0, was = ''; const next = () => { y = 0; if (++c > 1) { c = 0; p++; } };
  for (let i = from; i < arts.length; i++) {
    const a = arts[i], L = dbLines(a), s = a.sec != null ? a.sec : dbLetter(a.key), sign = s !== was && (a.sec != null || s > was || !was), S = { p, c, y };
    if (sign) { if (y && y + 5 > DB.ROWS) next(); }
    else if (y && DB.ROWS - y < Math.min(2, L.length)) next();
    const h = sign ? (y ? 3 : 2) : 0; let q = p, d = c, r = y + h; const need = L.length - (DB.ROWS - r); if (need > 0) { const more = Math.ceil(need / DB.ROWS); q = p + ((c + more) >> 1); } if (q >= pages) { void S; return i; }
    if (sign) { was = s; const t = '- ' + (/^[ -~]*$/.test(s) ? s : DBO.write(s)) + ' -'; if (put) put(p, c, y + (y ? 1 : 0), ' '.repeat((DB.W - 4 - [...s].length) >> 1) + t); if (at) at(-1, p, c, y, s, i); y += h; }
    if (at) at(i, p, c, y); for (const l of L) { if (y >= DB.ROWS) next(); if (put) put(p, c, y, l); y++; } if (y >= DB.ROWS) next(); void d;
  }
  return arts.length;
}
const dictFit = (arts, from) => dbLay(arts, from || 0, 410 - DB.FIRST) - (from || 0);
function dictSet(arts, meta) {
  const blank = ' '.repeat(80), P = 410, page = Array.from({ length: P }, () => null), rows = p => page[p] || (page[p] = Array.from({ length: 40 }, () => ['', ''])), toc = [], spots = [], blocks = [], pages = []; let last = DB.FIRST;
  const end = dbLay(arts, 0, P - DB.FIRST, (p, c, y, t) => { rows(p + DB.FIRST)[y + DB.TOP][c] = t; last = p + DB.FIRST; }, (i, p, c, y, s, j) => {
    p += DB.FIRST; if (i < 0) { toc.push({ t: s, p }); blocks.push({ k: 'h', t: s, p }); if (!pages.length || pages[pages.length - 1].p !== p) pages.push({ p, b: blocks.length - 1, c: 0 }); return; } void j;
    const a = arts[i], h = a.word + (a.latin && a.latin !== a.word ? ' (' + a.latin + ')' : ''); spots.push([p, (y + DB.TOP) * 80 + c * (DB.W + DB.GAP)]); blocks.push({ k: 'p', t: h + ', ' + dbKinds(a, x => x), p, h: a.word.length, a: i }); if (!pages.length || pages[pages.length - 1].p !== p) pages.push({ p, b: blocks.length - 1, c: 0 });
  }); if (end < arts.length) throw new Error('too many words for one volume');
  // the words at the head of each page
  const on = new Map(); spots.forEach((s, i) => { const q = on.get(s[0]); if (q) q[1] = i; else on.set(s[0], [i, i]); }); let shown = 0; const out = [], line = s => { if (s.length > 80) throw new Error('a line is too long: ' + s); return s.padEnd(80); }, short = a => { const m = DBO.write(a.word); return m.length <= 32 ? m : a.head.length > 30 ? a.head.slice(0, 27) + '...' : a.head || m.slice(0, dbCut(m, 32)); };
  const T = DBT.ftTitle(meta), H = dbHow(meta, arts.length && arts[0].sec != null);
  for (let p = 0; p < P; p++) { const r = page[p]; if (!r) { for (let y = 0; y < 40; y++) out.push(p === 0 ? line(T[y] || '') : p === 1 ? line(H[y] || '') : blank); continue; }
    const q = on.get(p) || [shown, shown], a = short(arts[q[0]]), b = short(arts[q[1]]), n = String(p + 1); shown = q[1]; let top = a.padEnd((80 - n.length) >> 1) + n; top = top.padEnd(80 - b.length) + b; r.forEach((x, y) => out.push(y === 0 ? line(top) : y === 1 ? '-'.repeat(80) : line(x[0].padEnd(DB.W + DB.GAP) + x[1]))); }
  const str = out.join(''); if (str.length !== 1312000) throw new Error('the volume has ' + str.length + ' letters');
  return { str, toc: toc.length > 1 ? toc : [], first: DB.FIRST, last, words: arts.length, flow: { blocks, pages }, spots };
}
function dbHow(meta, own) { // page 2; own: the words stand in their language's own order
  const mid = t => ' '.repeat(Math.max(0, (80 - t.length) >> 1)) + t, o = ['', '', '', '', mid('HOW TO READ THIS BOOK'), ''], par = t => { let c = ''; for (const w of dbFold(t).split(' ')) { if (c.length + w.length + 1 > 60) { o.push(' '.repeat(10) + c); c = ''; } c += (c ? ' ' : '') + w; } o.push(' '.repeat(10) + c, ''); };
  const by = !own ? 'the alphabet, as they are spelled here: spaces, hyphens and accents do not count.' : meta.code === 'zh' ? 'Pinyin, the Latin spelling of how they are said; then of the tones.' : meta.code === 'ja' ? 'the kana, as the words are read; words in Latin letters stand first.'
    : 'the alphabet of their own language: spaces, hyphens and signs do not count, and a mark or a capital that makes no other letter only decides between words that are else alike.';
  par('The words stand in the order of ' + by + (own ? ' Each letter has a heading of its own.' : '') + ' At the head of each page stand its first and its last word.');
  par('This library has only the letters of the Latin alphabet, without accents. ' + (meta.latin ? 'The words of this language stand here in letters of their own, spelled in a way that can be turned back letter by letter, and after them how they are read. ' : 'A word with other letters is spelled in a way that can be turned back. ') + 'Such a word stands between braces, a letter for its alphabet before it. Whoever knows the rule sees it in its own letters.');
  par('n. noun, v. verb, adj. adjective, adv. adverb, pron. pronoun, prep. preposition, conj. conjunction, interj. interjection, num. number, det. determiner, phr. phrase, abbr. abbreviation, prop. a proper name.');
  if (meta.about) par(meta.about); for (const c of meta.credits || []) par(c); return o;
}
// what stands on the title page and on page 2 of volume k (from 1) of n. ed: 'c' the common words, 'v' all of them. l: the language as DICT_DATA has it
function dictMeta(l, ed, k, n, words) {
  const vol = n > 1 ? (ed === 'c' ? 'The common words, volume ' : 'Volume ') + k + ' of ' + n : ed === 'c' ? 'The common words' : '', num = String(words).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return { code: l.code, title: l.name + (l.list ? ' Word List' : ' Dictionary'), by: vol, year: '', credit: 'Words and meanings from Wiktionary, the free dictionary. Licence CC BY-SA 4.0. See page 2.', latin: l.latin,
    about: (l.code === 'en' ? 'English words, explained in English. ' : l.name + ' words, explained in English. ') + (l.list ? 'A short list, not a dictionary: free sources have only ' + num + ' words of this language.' : 'This volume has ' + num + ' of them.'),
    credits: ['Source: Wiktionary, the free dictionary (wiktionary.org), written by its many contributors' + (l.code === 'en' ? ', in its English and its Simple English edition' : '') + '; October 2026, shortened. Licence: Creative Commons Attribution-ShareAlike 4.0 (creativecommons.org/licenses/by-sa/4.0). This book is under the same licence.']
      .concat((l.src || []).includes(1) ? ['Also: The Intercontinental Dictionary Series, edited by Mary Ritchie Key and Bernard Comrie, 2023 (ids.clld.org), CC BY 4.0.'] : [], (l.src || []).includes(2) ? ['Also: World Loanword Database, edited by Martin Haspelmath and Uri Tadmor, 2009 (wold.clld.org), CC BY 4.0.'] : []) };
}
const dictSum = str => { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 0x01000193); return (h >>> 0).toString(36); };
if (typeof module !== 'undefined') module.exports = { dbLines, dbRough, dbRead, dbWord, dictMeta, dictSum, dictArts, dictSet, dictFit, dbHead, dbKey, dbFold, DB_KIND };
