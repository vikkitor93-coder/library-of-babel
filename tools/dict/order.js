// Dictionaries: the order of the entries in the books, and the letter each entry stands under. Version 2 of the data on. A build tool only: the page reads the finished
// order and the headings from the files and never sorts by itself.
// The order is that of Unicode CLDR, as Node's Intl.Collator has it (ICU; Unicode licence). The words of a version of the data may only be sorted by one release of it:
// the workflow pins Node, and checks PIN. The lookup files of the game stay in the order of DICT.key (src/dict.js): nobody reads them as a list.
//   order(code) -> { of(word, latin) -> { sec, ... }, cmp(a, b) }          node tools/dict/order.js  lists the languages by kind of order
'use strict';
const PIN = { icu: '78', cldr: '48' };
// another code for CLDR's rules of this language; after that: languages without rules of their own that take Spanish's, for its ñ is a letter of their alphabet too
const ALIAS = { sh: 'hr', tl: 'fil', kmr: 'ku' }, BORROW = { eu: 'es', qu: 'es', ay: 'es', ch: 'es', gug: 'es' };
// no rules known: CLDR has none, and the language's alphabet is not (or may not be) in the root order. They stand in the root order
const UNKNOWN = 'so nv nci yua quc oj crk iu arn tpw sm kab bm srn pap mh ty rap'.split(' ');
// two or more letters that are one letter of the alphabet
const JOINED = { cs: 'ch', sk: 'ch', hu: 'dzs dz cs gy ly ny sz ty zs', cy: 'ch dd ff ng ll ph rh th', sh: 'dž lj nj', sq: 'dh gj ll nj rr sh th xh zh', mt: 'għ', uz: 'ch sh oʻ gʻ', ha: "sh ts 'y", yo: 'gb', ig: 'ch gb gh gw kp kw nw ny sh', om: 'ch dh kh ny ph sh', ee: 'dz gb kp ny ts', tl: 'ng', to: 'ng', mr: 'क्ष ज्ञ', ta: 'க்ஷ' };
const APOSTROPHE = /^(ha|uz)$/;   // there it is part of a letter
// the letters that name their group where several signs count as one
const NAMES = { sv: 'å ä ö', fi: 'å ä ö', da: 'æ ø å', nb: 'æ ø å', nn: 'æ ø å', fo: 'æ ø å', kl: 'æ ø å', is: 'æ ö', hu: 'ö ü' };
const LATIN = 'abcdefghijklmnopqrstuvwxyz', TWO = [...LATIN].flatMap(a => [...LATIN].map(b => a + b));
const span = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String.fromCharCode(a + i));
const BOUNDS = { bo: [/^[\u0f40-\u0fbc]/, [...'ཀཁགངཅཆཇཉཏཐདནཔཕབམཙཚཛཝཞཟའཡརལཤསཧཨ']], th: [/^[\u0e01-\u0e4e]/, span(0xe01, 0xe2e)], lo: [/^[\u0e81-\u0edf]/, [...'ກຂຄງຈສຊຍດຕຖທນບປຜຝພຟມຢຣລວຫອຮ']],
  km: [/^[\u1780-\u17b3]/, span(0x1780, 0x17a2).concat(span(0x17ab, 0x17ae))], my: [/^[\u1000-\u102a\u103f\u1050-\u1055]/, span(0x1000, 0x1021).concat(span(0x1050, 0x1051))], ko: [/^[\p{Script=Hangul}\p{Script=Han}]/u, [...'가까나다따라마바빠사싸아자짜차카타파하'], [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ']] };
const ABC = 'абвгдежзийклмнопрстуфхцчшщъыьэюяαβγδεζηθικλμνξοπρστυφχψω';   // and, for Arabic, the bare alif, where the hamza's seats count as it
const PINYIN = [...'阿八嚓哒妸发旮哈讥咔垃妈拏噢妑七呥仨他穵夕丫帀'], PINYIN_AT = 'ABCDEFGHJKLMNOPQRSTWXYZ';
const less = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const KANAWORD = /^[\u3041-\u3096\u309d\u309e\u30a1-\u30fa\u30fc-\u30fe]+$/, SMALL = { 'ぁ': 'あ', 'ぃ': 'い', 'ぅ': 'う', 'ぇ': 'え', 'ぉ': 'お', 'っ': 'つ', 'ゃ': 'や', 'ゅ': 'ゆ', 'ょ': 'よ', 'ゎ': 'わ', 'ゕ': 'か', 'ゖ': 'け' };
// Latin spelling of Japanese (Hepburn) -> kana, to sort words in other signs as they are read; '' = it cannot
const toKana = (() => {
  const m = new Map(), put = (r, k) => r.split(' ').forEach((x, i) => { const c = [...k.split(' ')[i]].join(''); if (x !== '.') m.set(x, c); });
  put('a i u e o', 'あ い う え お'); put('ka ki ku ke ko', 'か き く け こ'); put('ga gi gu ge go', 'が ぎ ぐ げ ご'); put('sa shi su se so', 'さ し す せ そ'); put('za ji zu ze zo', 'ざ じ ず ぜ ぞ'); put('ta chi tsu te to', 'た ち つ て と'); put('da . . de do', 'だ ぢ づ で ど'); put('na ni nu ne no', 'な に ぬ ね の'); put('ha hi fu he ho', 'は ひ ふ へ ほ'); put('ba bi bu be bo', 'ば び ぶ べ ぼ'); put('pa pi pu pe po', 'ぱ ぴ ぷ ぺ ぽ'); put('ma mi mu me mo', 'ま み む め も'); put('ya yu yo', 'や ゆ よ'); put('ra ri ru re ro', 'ら り る れ ろ'); put('wa wo n', 'わ を ん');
  for (const [r, k] of [['ky', 'き'], ['gy', 'ぎ'], ['sh', 'し'], ['j', 'じ'], ['ch', 'ち'], ['ny', 'に'], ['hy', 'ひ'], ['by', 'び'], ['py', 'ぴ'], ['my', 'み'], ['ry', 'り']]) for (const [v, y] of [['a', 'ゃ'], ['u', 'ゅ'], ['o', 'ょ']]) m.set(r + v, k + y);
  put('she je che ti di fa fi fe fo', 'しぇ じぇ ちぇ てぃ でぃ ふぁ ふぃ ふぇ ふぉ');
  const LONG = { 'ā': 'aa', 'ī': 'ii', 'ū': 'uu', 'ē': 'ei', 'ō': 'ou', 'â': 'aa', 'î': 'ii', 'û': 'uu', 'ê': 'ei', 'ô': 'ou' };
  return latin => {
    const s = latin.normalize('NFC').toLowerCase().replace(/[āīūēōâîûêô]/g, c => LONG[c]).replace(/[^a-z']+/g, ''); let o = '';
    for (let i = 0; i < s.length;) {
      if (s[i] === "'") { i++; continue; }
      if (s[i] !== 'n' && !'aiueo'.includes(s[i]) && (s[i] === s[i + 1] || s.startsWith('tch', i))) { o += 'っ'; i++; continue; }
      if (s[i] === 'm' && /[bmp]/.test(s[i + 1] || '')) { o += 'ん'; i++; continue; }
      let n = 3, k; for (; n > 0; n--) if ((k = m.get(s.substr(i, n)))) break; if (!n) return ''; o += k; i += n;
    }
    return o;
  };
})();
const locale = code => BORROW[code] || ALIAS[code] || code;
function order(code) {
  // 'en' has no rules of its own: it is the root order, for every language that CLDR has nothing for (a missing locale would take the machine's own)
  const loc = Intl.Collator.supportedLocalesOf(locale(code)).length ? locale(code) : 'en', full = new Intl.Collator(loc), prim = new Intl.Collator(loc, { sensitivity: 'base' }), en = new Intl.Collator('en'), bare = new Intl.Collator('en', { sensitivity: 'base' });
  const same = (a, b) => prim.compare(a, b) === 0, up = s => { const c = [...s]; return c[0].toLocaleUpperCase(/^(tr|az)$/.test(code) ? code : 'en') + c.slice(1).join(''); };
  const joined = (JOINED[code] || '').split(' ').filter(d => d && (d === 'ng' && code === 'cy' ? full.compare('nga', 'h') < 0 : d[0] === "'" ? true : full.compare(d + 'a', d[0] + 'ω') > 0 || full.compare(d, d[0]) < 0)).sort((a, b) => b.length - a.length);
  const bounds = BOUNDS[code] && (BOUNDS[code][2] ? BOUNDS[code][1] : BOUNDS[code][1].slice().sort(full.compare));
  const names = [...LATIN, ...(NAMES[code] || '').split(' ').filter(Boolean), ...ABC, 'ا'], cache = new Map();
  // the letter of the alphabet that the sorted string s begins with
  function letter(s) {
    if (!s || /^\p{N}/u.test(s) || !/^[\p{L}']/u.test(s)) return '0-9';
    const B = BOUNDS[code]; if (B && B[0].test(s)) { let at = ''; (B[2] ? B[1] : bounds).forEach((c, i) => { if (full.compare(c, s) <= 0) at = B[2] ? B[2][i] : c; }); if (at) return at; }
    const low = s.normalize('NFC').toLocaleLowerCase(/^(tr|az)$/.test(code) ? code : 'en');
    if (/^(da|nb|nn|fo|kl)$/.test(code) && low.startsWith('aa') && same('aa', 'å')) return 'Å';
    // Hausa's hooked y is the letter that is also written 'y
    if (code === 'ha' && /^(ƴ|'y)/.test(low)) return "'Y";
    // Hungarian writes a doubled digraph short: ccs stands with cs
    if (code === 'hu') for (const d of joined) if (low.startsWith(d[0] + d) && full.compare(low, d) > 0) return up(d);
    for (const d of joined) if (low.startsWith(d) && (d[0] === "'" || same(s.normalize('NFC').slice(0, d.length), d))) return up(d);
    const g = /^.\p{M}*/u.exec(low)[0]; let got = cache.get(g), two; if (got !== undefined) return got;
    const d = g.normalize('NFD'), c = [...d][0], n = c.codePointAt(0);
    const name = names.find(x => same(x, g));
    if (name) got = up(name);
    else if (/\p{Script=Han}/u.test(c)) got = '漢';
    else if (n >= 0x1200 && n <= 0x1357) got = String.fromCodePoint(n - (n - 0x1200) % 8);
    else if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(c)) { const h = n >= 0x30a1 && n <= 0x30f6 ? String.fromCodePoint(n - 96) : c; got = SMALL[h] || h; }
    else if (/[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Armenian}]/u.test(c)) {
      // a letter of its own, or the plain one with a mark that does not make another letter
      // one sign that is sorted as two letters (æ, œ, ß): under the first
      if ((two = TWO.find(x => same(x, g)))) got = up(joined.includes(two) ? two : two[0]);
      else if (same(c, g)) got = up(c);
      else { const m = [...d].slice(1).map(x => (c + x).normalize('NFC')).find(x => same(x, g)); got = up(m || g.normalize('NFC')); }
    } else { const one = [...g.normalize('NFC')][0], plain = [...one.normalize('NFD')][0]; got = up(same(plain, one) || same(plain + plain, one) ? plain : one); }
    cache.set(g, got); return got;
  }
  // spaces, hyphens and other signs do not count
  const strip = s => s.normalize('NFC').replace(APOSTROPHE.test(code) ? /[^\p{L}\p{M}\p{N}'’ʼ]+|^['’ʼ]+(?!y)|\u0640/gu : /[^\p{L}\p{M}\p{N}]+|\u0640/gu, '').replace(APOSTROPHE.test(code) ? /[’ʼ]/g : /(?!)/g, "'");
  // an entry's place: the group it stands in (0 signs, figures and letters, 1 read by a spelling, 2 no reading), then what is compared
  function of(word, latin) {
    const s = strip(code === 'uz' ? word.replace(/([og])['’‘ʼ]/gi, '$1ʻ') : word), o = { w: word, s: s || word };
    if (code === 'zh' || code === 'ja') {
      const han = /[^\p{Script=Latin}\p{N}\p{M}]/u.test(s), own = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(s);
      if (code === 'zh') {
        if (!han) return Object.assign(o, { g: 0, a: s || word, t: s, r: 0, sec: letter(s) });
        const r = latin && /^[\p{Script=Latin}\p{M}\p{N}\p{P}\p{Zs}\p{Lm}\p{No}]+$/u.test(latin) ? strip(latin).replace(/[¹²³⁰-₟ˉ-˟]/g, '') : '', a = r.normalize('NFD').replace(/[\u0300-\u036f\p{N}]/gu, '');
        if (/^[a-z]/i.test(a)) return Object.assign(o, { g: 0, a, t: r, r: 0, sec: a[0].toUpperCase() });
        let at = ''; if (/^\p{Script=Han}/u.test(s)) PINYIN.forEach((c, i) => { if (full.compare(c, s) <= 0) at = PINYIN_AT[i]; });
        return at ? Object.assign(o, { g: 0, a: at, t: '', r: 1, sec: at }) : Object.assign(o, { g: 0, a: s || word, t: '', r: 1, sec: letter(s) });
      }
      const k = KANAWORD.test(s) ? s : han ? toKana(latin || '') : '';
      if (k) return Object.assign(o, { g: 1, a: k, sec: letter(k) });
      // no reading: kanji stand after the kana; what begins in kana is read so far, and stands there
      return Object.assign(o, { g: /^\p{Script=Han}/u.test(s) ? 2 : own ? 1 : 0, a: s || word, sec: letter(s) });
    }
    return Object.assign(o, { g: 0, a: o.s, sec: letter(s) });
  }
  // signs and figures first, then the letters in their order; marks and capitals only decide between what is else alike
  const rank = o => o.sec === '0-9' ? 0 : 1;
  const cmp = code === 'zh' ? (x, y) => rank(x) - rank(y) || x.g - y.g || bare.compare(x.sec, y.sec) || x.r - y.r || bare.compare(x.a, y.a) || en.compare(x.t, y.t) || full.compare(x.s, y.s) || full.compare(x.w, y.w) || less(x.w, y.w)
    : (x, y) => rank(x) - rank(y) || x.g - y.g || full.compare(x.a, y.a) || full.compare(x.s, y.s) || full.compare(x.w, y.w) || less(x.w, y.w);
  return { of, cmp, letter };
}
const SIGN = /^[\u1d00-\u1d7f\u2c60-\u2c7f\ua720-\ua78a\u0276\u0299\u0262\u029c\u029f\u0274\u0280\u028f\u026a\u0277]/;
// L: the articles' places in their order. Each letter stands once: the rules sort a few signs elsewhere than their first letter tells (a doubled or an old form, a contraction),
// and such a place takes the letter it stands among. -> the words that took another letter
function once(L) {
  const moved = [];
  // small capitals and other signs of phonetics and old manuscripts are no letter of any of these alphabets: no heading of their own
  L.forEach((o, i) => { if (!SIGN.test(o.sec)) return; let j = i - 1; while (j >= 0 && (SIGN.test(L[j].sec) || L[j].sec === '0-9')) j--; if (j < 0) { j = i + 1; while (j < L.length && SIGN.test(L[j].sec)) j++; } if (j >= 0 && j < L.length) { moved.push(o.w + ' ' + o.sec + ' -> ' + L[j].sec); o.sec = L[j].sec; } });
  for (;;) {
    const R = []; L.forEach((o, i) => { const r = R[R.length - 1]; if (r && r.sec === o.sec) r.n++; else R.push({ sec: o.sec, i, n: 1 }); });
    const last = new Map(); let a = -1, b = -1; R.forEach((r, j) => { const i = last.get(r.sec); if (i !== undefined && (a < 0 || j - i < b - a)) { a = i; b = j; } last.set(r.sec, j); });
    if (a < 0) return moved;
    const inner = R.slice(a + 1, b).reduce((s, r) => s + r.n, 0), set = (r, sec) => { for (let i = r.i; i < r.i + r.n; i++) { moved.push(L[i].w + ' ' + L[i].sec + ' -> ' + sec); L[i].sec = sec; } };
    if (inner <= Math.min(R[a].n, R[b].n)) for (let j = a + 1; j < b; j++) set(R[j], R[a].sec);
    else if (R[a].n < R[b].n) set(R[a], a ? R[a - 1].sec : R[a + 1].sec); else set(R[b], R[b - 1].sec);
  }
}
// 'own': CLDR has rules for the language; 'borrowed'; 'root': the root order is the language's order; 'unknown'
function kind(code) {
  if (BORROW[code]) return 'borrowed'; const loc = ALIAS[code] || code;
  if (Intl.Collator.supportedLocalesOf(loc).length) { const probe = [...'aàáâäåæbcčçdðeéêfgğhħiıíjklłmnñŋoóôöøœpqrsšşßtþuúüvwxyýzžʼʻабвгдеёжзийклмнопрстуфхцчшщъыьэюяєіїґ中啊아가あア', 'ch', 'cz', 'dz', 'lj', 'll', 'ng', 'ny', 'sh', 'sz', 'az'];
    probe.push(...'ɓɗƙƴẹọṣɛɔŋɣǝəʔƒʋ', 'gb', 'kp', 'ts', 'ch', 'dh', 'ñ', 'ng'); for (let c = 0x100; c < 0x2000; c += 3) { const s = String.fromCharCode(c); if (/\p{L}/u.test(s)) probe.push(s); }
    const root = new Intl.Collator('en'); if (probe.slice().sort(new Intl.Collator(loc).compare).join() !== probe.slice().sort(root.compare).join()) return 'own'; }
  return UNKNOWN.includes(code) ? 'unknown' : 'root';
}
module.exports = { order, once, kind, locale, toKana, PIN };
if (require.main === module) {
  const L = require('fs').readFileSync(__dirname + '/langs.txt', 'utf8').split('\n').filter(l => l && l[0] !== '#').map(l => l.split('\t')), by = {};
  for (const l of L) (by[kind(l[0])] = by[kind(l[0])] || []).push(l[2]);
  console.log('ICU', process.versions.icu, 'CLDR', process.versions.cldr, L.length, 'languages'); for (const k in by) console.log(k, by[k].length + ':', by[k].join(', '));
  if (process.argv[2] === '--check' && (process.versions.icu.split('.')[0] !== PIN.icu || process.versions.cldr.split('.')[0] !== PIN.cldr)) { console.log('not the pinned collation: ICU', PIN.icu, 'CLDR', PIN.cldr); process.exit(1); }
}
