// The order of the entries in the dictionaries' books and the letters they stand under (tools/dict/order.js), against lists written by hand; how such a volume's pages
// name the letters; and that a volume of the version before is still laid out letter for letter as it was (test/dict-v1.json).
//     node test/dict-order.js
const { order, kind } = require('../tools/dict/order.js'), BOOK = require('../src/dict-book.js'), SCRIPTS = require('../src/ownletters.js'), V1 = require('./dict-v1.json');
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (!p && i !== undefined ? ' (' + JSON.stringify(i) + ')' : '')); };
// each list: "letter: words | letter: words", in the order the book has to have them; a word/its reading
const LISTS = {
  is: '0-9: 2x | A: að api | Á: á ár | B: bað | D: dalur dýr | Ð: ðe | E: eða | É: él | I: ilmur | Í: ís | O: ost | Ó: óp | U: ull | Ú: úr | Y: yfir | Ý: ýsa | Z: zeta | Þ: þú | Æ: æða | Ö: öl ör',
  sv: 'A: apa | V: vas vy | W: wok | Y: über yta | Z: zon | Å: åka | Ä: ära | Ö: öl',
  fi: 'A: apu | V: vesi | Z: zen | Å: åbo | Ä: äiti | Ö: öljy',
  da: 'A: abe | Z: zoo | Æ: æble | Ø: øl | Å: aa åre',
  nb: 'A: ape | Z: zoo | Æ: ære | Ø: øl | Å: ål',
  nn: 'A: apa | Z: zoo | Æ: æra | Ø: øl | Å: år',
  es: 'C: chico cosa | L: llave luz | N: nube nuez | Ñ: ñu | O: oso',
  et: 'S: sokk | Š: šokk | Z: zoo | Ž: žanr | T: tee | V: vana | Õ: õun | Ä: äke | Ö: öö | Ü: üks',
  lv: 'C: cits | Č: četri | G: gads | Ģ: ģimene | K: koks | Ķ: ķēde | L: labs | Ļ: ļoti',
  lt: 'A: ačiū ąsotis | I: įdomu yla ilgas | J: jis | S: sala | Š: šalis',
  pl: 'A: auto | Ą: ą | L: las | Ł: łąka | M: mama | Z: zebra | Ź: źródło | Ż: żaba',
  cs: 'C: cena | Č: čaj | H: hrad | Ch: chata | I: ihned | R: ryba | Ř: řeka',
  sk: 'H: hora | Ch: chlieb | I: ihla | L: ľad les',
  hu: 'C: cukor | Cs: csak | D: dal | Dz: dzéta | Dzs: dzsungel | G: gomb | Gy: gyere | L: ló | Ly: lyuk | S: só | Sz: szó | Z: zab | Zs: zsák',
  ro: 'A: apă | Ă: ăsta | Â: âmbar | I: inel | Î: în | S: sat | Ș: șapte | T: tare | Ț: țară',
  sh: 'C: cvijet | Č: čaj | Ć: ćup | D: dan | Dž: džep | Đ: đak | L: luk | Lj: ljeto | N: nos | Nj: njiva',
  sl: 'C: cena | Č: čas | S: sin | Š: šola | Z: zima | Ž: žaba',
  sq: 'C: ceremoni | Ç: çaj | D: det | Dh: dhe | E: emër | Ë: ëndërr | S: sot | Sh: shok | X: xixë | Xh: xham | Z: zog | Zh: zhurmë',
  tr: 'C: cam | Ç: çay | G: göz | H: hız | I: ılık | İ: ip | J: jet | O: oda | Ö: öz | S: su | Ş: şu | U: un | Ü: üç',
  az: 'E: ev | Ə: əl | F: fil | H: hava | X: xalq | I: ışıq | İ: it | K: kitab | Q: qara',
  cy: 'C: cath | Ch: chwaer | D: dafad | Dd: ddoe | F: fy | Ff: ffrind | G: gafr | Ng: ngwlad | H: haf | L: lol | Ll: llaw',
  mt: 'G: gżira | Għ: għada | H: hu | Ħ: ħobż | Ż: żarbun | Z: zunnarija',
  vi: 'A: an | Ă: ăn | Â: ấm ân | B: bà | D: da | Đ: đi | E: em | Ê: êm | O: o | Ô: ô | Ơ: ơ | U: u | Ư: ư',
  de: 'A: apfel Äpfel | O: Öl | S: Straße | Z: zug',
  fr: 'C: cote coté côte côté | E: été | Z: zoo',
  en: '0-9: 3D | A: a æon apple | C: café | N: naive | Z: zoo',
  eu: 'N: nabar | Ñ: ñabar | O: ohe',
  ru: '0-9: 1 | Е: ёж ель енот | Ж: жук | И: игла | Й: йод | Я: яд | D: dog',
  uk: 'Г: гора | Ґ: ґанок | Д: дім | І: ім\'я | Ї: їжак | Й: йод | Ю: юнак | Я: яр',
  el: 'Α: αλφα άνεμος | Β: βήτα | Ω: ώρα',
  th: 'ก: กา เก ไก่ | ข: ขา ไข่ | ค: คน',
  lo: 'ກ: ກາ ເກ ໄກ່ | ຂ: ຂາ',
  bo: 'ཀ: ཀ བཀའ རྐང | ཁ: ཁ | ག: ག | བ: བ | མ: མ',
  ko: 'ㄱ: 가 나비 | ㄴ: 나 | ㅎ: 하늘',
  hi: 'अ: अब | आ: आम | क: क कि क्ष | ख: खग',
  ar: 'ا: آخر أب إبل ابن | ب: باب | ت: تمر | ي: يد',
  he: 'א: אבא | ב: בית | ש: שלום | ת: תה',
  am: 'ሀ: ሀገር ሁሉ | ለ: ለምን ሊቅ | መ: መልክ',
  zh: '0-9: 3D | A: 啊/ā 爱/ài | B: 北京/Běijīng 本/běn | D: DVD | Z: 中/zhōng 中国/Zhōngguó',
  mr: 'क: कमळ | ळ: ळ | क्ष: क्षण | ज्ञ: ज्ञान',
  ta: 'க: கடல் | ஹ: ஹரி | க்ஷ: க்ஷணம்',
  to: 'N: nu | Ng: ngata',
  ja: 'C: CD | あ: アイ/ai 青/ao | い: 犬/inu | か: がっこう 学校/gakkō | き: きょう | と: 東京/Tōkyō',
  ha: 'S: sa | Sh: sha | Y: ya | \'Y: \'ya | Z: zama',
  haw: 'A: aloha | H: hale | W: wai | ʻ: ʻāina',
};
LISTS.ko = 'ㄱ: 가 가나 | ㄴ: 나비 | ㅎ: 하늘';
for (const c in LISTS) {
  const want = LISTS[c].split(' | ').flatMap(g => { const [sec, rest] = [g.slice(0, g.indexOf(': ')), g.slice(g.indexOf(': ') + 2)]; return rest.split(' ').map(x => [sec, x]); });
  const O = order(c), got = want.map(x => x[1].split('/')).map(([w, l]) => O.of(w, l || '')).reverse().sort(O.cmp);
  const a = got.map(o => o.sec + ':' + o.w).join(' '), b = want.map(x => x[0] + ':' + x[1].split('/')[0]).join(' '); ok(c + ': order and letters', a === b, a);
  // in a volume: the letters are printed once each, in that order, and can be read back as they are
  const text = got.map((o, i) => (!i || o.sec !== got[i - 1].sec ? '\t' + o.sec + '\n' : '') + [o.w, '', 'n', 'x'].join('\t')).join('\n'), A = BOOK.dictArts(text, c);
  const S = BOOK.dictSet(A, BOOK.dictMeta({ code: c, name: 'X', src: [] }, 'v', 1, 1, A.length)), secs = [...new Set(got.map(o => o.sec))], F = S.flow.blocks.filter(x => x.k === 'h').map(x => x.t);
  let printed = ''; for (let p = S.first; p <= S.last; p++) for (const col of [0, 42]) for (let y = 2; y < 40; y++) printed += SCRIPTS.text(S.str.slice(p * 3200 + y * 80 + col, p * 3200 + y * 80 + col + 38)).trim() + '\n';
  const heads = printed.split('\n').map(x => /^- (.+) -$/.exec(x)).filter(Boolean).map(m => m[1]);
  ok(c + ': the volume has a heading for each letter', F.join() === secs.join() && heads.join() === secs.join() && A.length === got.length && /^[ -~]*$/.test(S.str) && /order of/.test(S.str.slice(3200, 6400)), [heads, F]);
}
ok('25 languages and more', Object.keys(LISTS).length >= 25, Object.keys(LISTS).length);
ok('kinds of order', kind('is') === 'own' && kind('en') === 'root' && kind('eu') === 'borrowed' && kind('nv') === 'unknown' && kind('yo') === 'own', ['is', 'en', 'eu', 'nv', 'yo'].map(kind));
ok('the same words in any order come out the same', (() => { const O = order('fr'), W = 'a A à á côte Cote coté co-te cote'.split(' '); const s = L => L.map(w => O.of(w)).sort(O.cmp).map(o => o.w).join(); return s(W) === s(W.slice().reverse()); })());
for (const c in V1) { const v = V1[c], A = BOOK.dictArts(v.text, c), s = BOOK.dictSet(A, BOOK.dictMeta(v.l, 'v', 1, v.n, A.length)); ok(c + ': a volume of version 1 is laid out as it was', BOOK.dictSum(s.str) === v.sum, BOOK.dictSum(s.str)); }
console.log(fails ? fails + ' FAILED' : 'all good'); process.exit(fails ? 1 : 0);
