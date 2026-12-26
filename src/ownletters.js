// =====================================================================
// Words in their own letters. The library has 95 characters, so a word in another alphabet stands in a book as a mark that says which alphabet, and a spelling that can be turned back
// letter by letter:  {c~kniga} = книга.  Wherever a page is drawn, the word is drawn in its own letters; the page itself, and so the book's place, stay as they are. This holds for every
// book of the library that has such a mark in it, whoever wrote it. No net, no table of books: the rule is all there is.
//   SCRIPTS.write(word)      a word of any language -> the mark, or the word itself where the library has its letters        SCRIPTS.pack(text)  the same for every word of a text
//   SCRIPTS.read(mark)       '{c~kniga}' -> { t: 'книга', s: 'c' }, or null: then it is no mark                               SCRIPTS.text(text)  a text with its marks turned back
//   SCRIPTS.line(line)       the marks in one line of a page: [{ a, b, t, rtl, s }], letters a to b of it. Neighbours that belong together are one
//   SCRIPTS.groups(line)     for drawing: what follows a word moves up to it, as far as the next gap of two blanks, so that columns stay where they are
//   SCRIPTS.html(text)       for the reading view       SCRIPTS.canvas(g, line, x, y, cw)   one line on a canvas       SCRIPTS.head(text)  a beginning cut short       SCRIPTS.show(true | false)   own letters, or the page as it is in the library
//   SCRIPTS.can(s, t)        has this device letters for that script? If not, the page's own spelling is shown, never empty boxes
// The letter before the ~ :
//   c Cyrillic (after GOST 7.79 B)   g Greek (Beta Code)   l Latin with accents   h Hebrew (Michigan-Claremont)   a Arabic (Buckwalter)   G Georgian   A Armenian   E Ethiopic (SERA)   C Cherokee
//   d Devanagari  b Bengali  p Gurmukhi  j Gujarati  t Tamil  e Telugu  n Kannada  m Malayalam  s Sinhala (Harvard-Kyoto)   T Thai  L Lao  K Khmer  M Burmese  B Tibetan   J kana   H Hangul
//   u Unicode numbers, four figures a letter: {u~732B} = 猫, for Chinese characters, which no spelling can give back
// In every spelling: # and four figures = the letter with this Unicode number; _ keeps two letters apart that would be read as one ({c~det_skij}); other signs and figures stand for themselves.
// =====================================================================
const SCRIPTS = (function () {
  'use strict';
  // a run of letters from `from` on, and how each is spelled ("." = no spelling of its own)
  const run = (from, list) => list.split(' ').map((t, i) => [String.fromCodePoint(from + i), t]).filter(x => x[1] !== '.'), pairs = list => list.split(' ').map(x => { const c = [...x]; return [c[0], c.slice(1).join('')]; });
  const up = t => t.charAt(0).toUpperCase() + t.slice(1);
  const cased = L => L.concat(L.filter(x => x[0].toUpperCase() !== x[0] && [...x[0].toUpperCase()].length === 1 && /^[a-z]/.test(x[1])).map(x => [x[0].toUpperCase(), up(x[1])]));

  // ---------- one letter, one spelling ----------
  const CYR = cased(pairs('аa бb вv гg дd еe ёyo жzh зz иi йj кk лl мm нn оo пp рr сs тt уu фf хx цc чch шsh щshh ъ`` ыy\' ь` эe` юyu яya іi` їyi єye ґg` ўu` јj^ љl^ њn^ ѓg^ ќk^ ѕz^ џd^ ђd~ ћc^ әa^ ғgh қq ңn^^ өo^ ұu~ үu^ һh ӣi^ ӯu^^ ҳh^ ҷj~ ѣe^ ѳf^ ѵi~ ӓa~ ӱu~~ ҙz~ ҫs^ ҡk~ ӑa~~ ӗe~ ӳu"'));
  const GRK = cased(pairs('αa βb γg δd εe ζz ηh θq ιi κk λl μm νn ξc οo πp ρr σs τt υu φf χx ψy ωw')).concat([['\u0313', ')'], ['\u0314', '('], ['\u0301', '/'], ['\u0300', '\\'], ['\u0342', '='], ['\u0345', '|'], ['\u0308', '+'], ['\u0304', '&'], ['\u0306', '\'']]);   // the end of a word: ς (below)
  const LAT = [['\u0301', '\''], ['\u0300', '`'], ['\u0302', '^'], ['\u0308', '"'], ['\u0303', '~'], ['\u030a', '*'], ['\u0327', ','], ['\u0328', ';'], ['\u030c', '<'], ['\u0306', '('], ['\u0304', '='], ['\u0307', ':'], ['\u030b', '%'], ['\u0309', '?'], ['\u0323', '!'], ['\u031b', '+'], ['\u0331', '&'], ['\u0325', '$'], ['\u030f', '``'], ['\u0311', '((']]
    .concat(cased(pairs('ðd/ þt/ æa/ øo/ łl/ đd| ħh| ŧt| œo| ıi/ ŋn/ ßs/ əe/ ɓb/ ɗd@ ƙk/ ƴy/ ɛe@ ɔo@ ɣg@ ʃs@ ʒz@ ƒf@ ĳi@ ŀl@')), [['\u0326', ',,'], ['\u02bb', '\\`'], ['\u02bc', '\\,'], ['\u2018', '\\<'], ['\u2019', '\\>'], ['\u00b7', '\\.'], ['\'', '\\\''], ['\ua78c', '\\:'], ['_', '\\_'], ['\u0294', '?/'], ['\u02b7', '\\w'], ['\u02b0', '\\h'], ['\u02b8', '\\y'], ['\u0138', 'k@'], ['\u0268', 'i@'], ['\u0289', 'u@']]);
  const HEB = run(0x5d0, ') b g d h w z x + y k1 k l m1 m n1 n s ( p1 p c1 c q r $ t').concat(run(0x5b0, ': E: A: F: I " E A F O . U .'), [['\u05c1', '>'], ['\u05c2', '<'], ['\u05bf', ','], ['\u05f3', '\''], ['\u05f4', '\'\''], ['\u05be', '-']]);   // finals by their place (below)
  const ARB = pairs('ء\' آ| أ> ؤ& إ< ئI اA بb ةp تt ثv جj حH خx د\u0064 ذ* رr زz سs ش$ صS ضD طT ظZ عE غg فf قq كk لl مm نn هh وw ىY يy پP چJ ژR گG ڤV کK یe ۀh^ ہh: ھh% ةp ےy% ۓy^ ٹt: ڈd: ڑr: ںn: ټt% ډd% ړr% ږz% ښs% ګg% ڼn% ېy@ ۍy: ځj% څc% ێY^ ۆo^ ڵl^ ڕr^ ەe^ ۇu^ ۋw^ ڭn^ ٱL').concat(run(0x64b, 'F N C a u i ~ o'), [['\u0670', '`'], ['\u0640', '='], ['\u200c', '-'], ['\u06f0', '0']]);
  const GEO = run(0x10d0, "a b g d e v z t i k' l m n o p' zh r s t' u p k gh q' sh ch ts dz ts' ch' kh j h e^ y^ w^ q^ o^ f^");
  const ARM = cased(pairs('աa բb գg դd եe զz էe\' ըy\' թt\' ժzh իi լl խx ծc կk հh ձj ղgh ճch մm յy նn շsh ոo չch\' պp ջj\' ռr\' սs վv տt րr ցc\' ւw փp\' քk\' օo\' ֆf')).concat([['և', 'ew'], ['՚', '^']]);
  const CHE = run(0x13a0, 'a e i o u v ga ka ge gi go gu gv ha he hi ho hu hv la le li lo lu lv ma me mi mo mu na hna nah ne ni no nu nv qua que qui quo quu quv sa s se si so su sv da ta de te di ti do du dv dla tla tle tli tlo tlu tlv tsa tse tsi tso tsu tsv wa we wi wo wu wv ya ye yi yo yu yv');
  const ETH = (() => { const V = ['e', 'u', 'i', 'a', 'E', '', 'o', 'Wa'], K = 'h l H m s` r s x q qW Q QW b v t c h` h`W n N \' k kW K KW w ` z Z y d D j g gW G T C P S S` f p'.split(' '), o = []; K.forEach((k, r) => V.forEach((v, i) => o.push([String.fromCharCode(0x1200 + r * 8 + i), k + (i === 7 && (K.includes(k + 'W') || /W$/.test(k)) ? 'oa' : v)]))); return o; })();
  const THAI = 'k kh kh^ g g^ gh G c ch j z jh J D. T. Th. D: Dh. N d t th dh% dh n b p ph f b% f% bh m y r R l L v S. S s h l. \' H'.split(' ');
  const THA = THAI.map((t, i) => [String.fromCharCode(0xe01 + i), t]).concat(run(0xe2f, '... a: a/ A am i I u: U: u U'), run(0xe40, 'e E o ai ay A^ + & ` ~ ^ * , M'), [['\u0e33', 'am']]).filter((x, i, L) => L.findIndex(y => y[0] === x[0]) === i);
  const LAO = run(0xe81, 'k kh . g . . G c . j . . J').concat([['\u0e94', 'd'], ['\u0e95', 't'], ['\u0e96', 'th'], ['\u0e97', 'dh'], ['\u0e99', 'n'], ['\u0e9a', 'b'], ['\u0e9b', 'p'], ['\u0e9c', 'ph'], ['\u0e9d', 'f'], ['\u0e9e', 'bh'], ['\u0e9f', 'f%'], ['\u0ea1', 'm'], ['\u0ea2', 'y'], ['\u0ea3', 'r'], ['\u0ea5', 'l'], ['\u0ea7', 'v'], ['\u0eaa', 's'], ['\u0eab', 'h'], ['\u0ead', '\''], ['\u0eae', 'H']], run(0xeaf, '... a: a/ A am i I u: U: u U . o/ y/ Y/'), run(0xec0, 'e E o ai ay . + . ` ~ ^ * , M'), [['\u0edc', 'hn'], ['\u0edd', 'hm']]);
  const KHM = run(0x1780, "k kh g gh G c ch j jh J D Th D: Dh N t th d dh n p ph b bh m y r l v z S s h L '").concat(run(0x17a5, "i/ I/ u/ uk/ U/ uv/ R/ RR/ l/ L/ e/ ai/ o/ o: au/"), run(0x17b6, 'A i I w W u U ua wa ia e E ai o au M H :'), run(0x17c9, '" ; ` ~ @ % . ^'), [['\u17d2', '+'], ['\u17d7', '..'], ['\u200b', '|']]);   // + : the letter after it stands below
  const BUR = run(0x1000, "k kh g gh G c ch j jh J JJ T Th D Dh N t th d dh n p ph b bh m y r l v s h L '").concat(run(0x1023, 'i/ I/ u/ U/ e/ . o/ O/ A: A i I u U e E'), run(0x1036, "M . : + ; Y R W H s^"), [['\u1037', '.'], ['\u103f', 'ss'], ['\u104c', 'nk/'], ['\u104d', 'rw/'], ['\u104e', 'l/'], ['\u104f', 'E/'], ['\u200b', '|']]);
  const TIB = run(0xf40, "k kh g gh ng c ch j . ny T Th D Dh N t th d dh n p ph b bh m ts tsh dz dzh w zh z ' y r l sh S s h a").concat(run(0xf71, 'A i . u . . . . . e E o O M H'), [['\u0f0b', '-'], ['\u0f0c', '--'], ['\u0f0d', '/'], ['\u0f80', 'I'], ['\u0f84', '?']], run(0xf90, "k kh g gh ng c ch j . ny T Th D Dh N t th d dh n p ph b bh m ts tsh dz dzh w zh z ' y r l sh S s h a").map(x => [x[0], '+' + x[1]]));   // + : it stands below
  // kana: ^ goes over to katakana and back
  const KANA = [['ん', 'N'], ['っ', 'Q'], ['ー', '-'], ['・', '.'], ['ゝ', '&'], ['ゞ', '&&'], ['ゔ', 'vu']]; { const rows = { '': 'あいうえお', k: 'かきくけこ', g: 'がぎぐげご', s: 'さしすせそ', z: 'ざじずぜぞ', t: 'たちつてと', d: 'だぢづでど', n: 'なにぬねの', h: 'はひふへほ', b: 'ばびぶべぼ', p: 'ぱぴぷぺぽ', m: 'まみむめも', y: 'や ゆ よ', r: 'らりるれろ', w: 'わゐ ゑを', x: 'ぁぃぅぇぉ' }, odd = { si: 'shi', zi: 'ji', ti: 'chi', tu: 'tsu', hu: 'fu', di: 'dji', du: 'dzu' };
    for (const k in rows) [...rows[k]].forEach((c, i) => { if (c !== ' ') KANA.push([c, odd[k + 'aiueo'[i]] || k + 'aiueo'[i]]); }); for (const [c, t] of KANA.filter(x => /^(ki|gi|shi|ji|chi|ni|hi|bi|pi|mi|ri)$/.test(x[1]))) [['ゃ', 'a'], ['ゅ', 'u'], ['ょ', 'o']].forEach(([y, v]) => KANA.push([c + y, (/^(shi|ji|chi)$/.test(t) ? t.slice(0, -1) : t[0] + 'y') + v])); KANA.push(['ゃ', 'xya'], ['ゅ', 'xyu'], ['ょ', 'xyo'], ['ゕ', 'xka'], ['ゖ', 'xke'], ['ゎ', 'xwa']); }

  // a table: spelling -> letters (longest first), letters -> spelling
  function table(L) { const to = new Map(), from = new Map(); let most = 0, wide = 1; for (const [c, t] of L) { if (!to.has(c)) to.set(c, t); if (!from.has(t)) from.set(t, c); if (t.length > most) most = t.length; if (c.length > wide) wide = c.length; } return { to, from, most, wide }; }
  const lazy = L => { let T = null; return () => T || (T = table(L())); };
  const HEX = /^[0-9A-F]{4}/, hex = c => c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0'), plainSign = c => c > ' ' && c < '\x7f' && !/[A-Za-z{}#_~]/.test(c);

  // letters -> pieces of spelling
  function spell(T, w) { const o = []; for (let i = 0; i < w.length;) { let n = Math.min(T.wide, w.length - i), t; for (; n > 0; n--) if ((t = T.to.get(w.substr(i, n)))) break; if (n) { o.push(t); i += n; continue; } const c = w[i++]; o.push(plainSign(c) && !T.from.has(c) ? c : '#' + hex(c)); } return o; }
  // spelling -> letters, or null
  function unspell(T, s) {
    let o = ''; for (let i = 0; i < s.length;) {
      const c = s[i]; if (c === '_') { i++; continue; } if (c === '#') { i++; if (!HEX.test(s.slice(i))) return null; while (HEX.test(s.slice(i))) { o += String.fromCharCode(parseInt(s.substr(i, 4), 16)); i += 4; } continue; }
      let n = Math.min(T.most, s.length - i), t; for (; n > 0; n--) if ((t = T.from.get(s.substr(i, n)))) break; if (n) { o += t; i += n; } else if (plainSign(c)) { o += c; i++; } else return null;
    } return o;
  }
  // pieces -> one spelling: apart only where they would be read as something else
  const same = (T, a, b, read) => { let r; try { r = read(a + b); } catch (e) { return false; } return r != null && r === read(a) + read(b); };
  function joined(T, P, read, want) {
    let s = P.join('').replace(/#([0-9A-F]{4})#(?=[0-9A-F]{4})/g, '#$1'); while (/#((?:[0-9A-F]{4})+)#(?=[0-9A-F]{4})/.test(s)) s = s.replace(/#((?:[0-9A-F]{4})+)#(?=[0-9A-F]{4})/g, '#$1'); if (read(s) === want) return s;
    let o = ''; P.forEach((p, i) => { o += (i && !same(T, P[i - 1], p, read) ? '_' : '') + p; }); if (read(o) === want) return o; o = P.join('_'); return read(o) === want ? o : null;
  }

  // ---------- the scripts of India: a letter has an a in it unless something else follows ----------
  function indic(base, more, longs) {
    const I = 'a A i I u U R lR e^ e e ai o^ o o au'.split(' '), ind = new Map(), sign = new Map(), cons = new Map(), rest = new Map(), at = n => String.fromCharCode(base + n); if (longs) { I[10] = 'E'; I[14] = 'O'; I[9] = 'e'; I[13] = 'o'; } else { I[9] = 'e:'; I[13] = 'o:'; }
    I.forEach((t, i) => { ind.set(at(5 + i), t); if (i) sign.set(at(0x3e + i - 1 + (i > 6 ? (i === 7 ? 99 : 0) : 0)), t); });
    // the signs do not follow the letters everywhere: 3e A 3f i 40 I 41 u 42 U 43 R 44 RR 45 e^ 46 e 47 E 48 ai 49 o^ 4a o 4b O 4c au
    sign.clear(); ['A', 'i', 'I', 'u', 'U', 'R', 'RR', 'e^', I[9], I[10], 'ai', 'o^', I[13], I[14], 'au'].forEach((t, i) => sign.set(at(0x3e + i), t)); ind.set(at(0x60), 'RR');
    'k kh g gh G c ch j jh J T Th D Dh N t th d dh n n^ p ph b bh m y r r^ l L L^ v z S s h'.split(' ').forEach((t, i) => cons.set(at(0x15 + i), t));
    [[1, '~'], [2, 'M'], [3, 'H'], [0x3d, '\''], [0x50, 'OM'], [0x64, '|'], [0x65, '||']].forEach(([n, t]) => rest.set(at(n), t)); for (const [c, t, k] of more || []) (k === 'c' ? cons : k === 's' ? sign : k === 'i' ? ind : rest).set(c, t); return abugida(ind, sign, cons, rest, at(0x4d), at(0x3c));
  }
  function abugida(ind, sign, cons, rest, virama, nukta) {
    const inv = m => { const o = new Map(); for (const [c, t] of m) if (!o.has(t)) o.set(t, c); return o; }, iS = inv(sign), iI = inv(ind), iC = inv(cons), iR = inv(rest), ZW = { '\u200d': '%', '\u200c': '&' };
    const read = s => { let o = '', open = false; const word = (m, i, most) => { for (let n = Math.min(most, s.length - i); n > 0; n--) if (m.has(s.substr(i, n))) return n; return 0; };
      for (let i = 0; i < s.length;) {
        const c = s[i]; if (c === '_') { if (open) o += virama; open = false; i++; continue; } if (c === '`' && open) { o += nukta; i++; continue; }
        if (open) { if (c === '%' || c === '&') { o += virama + (c === '%' ? '\u200d' : '\u200c'); open = false; i++; continue; } const n = word(iS, i, 3), a = c === 'a' && !(n > 1); if (n && !a) { o += iS.get(s.substr(i, n)); i += n; open = false; continue; } if (a) { i++; open = false; continue; } }
        if (c === '#') { i++; if (!HEX.test(s.slice(i))) return null; if (open) { o += virama; open = false; } while (HEX.test(s.slice(i))) { o += String.fromCharCode(parseInt(s.substr(i, 4), 16)); i += 4; } continue; }
        const nc = word(iC, i, 3), ni = word(iI, i, 3), nr = word(iR, i, 3), n = Math.max(nc, ni, nr); if (n) { const t = s.substr(i, n); if (open) o += virama; open = false; if (nc === n) { o += iC.get(t); open = true; } else o += ni === n ? iI.get(t) : iR.get(t); i += n; continue; }
        if (c === '%' || c === '&') { o += c === '%' ? '\u200d' : '\u200c'; i++; continue; } if (!plainSign(c)) return null; if (open) { o += virama; open = false; } o += c; i++;
      } return o + (open ? virama : ''); };
    const pieces = w => { const P = []; for (let i = 0; i < w.length;) { const c = w[i++]; if (cons.has(c)) { let t = cons.get(c); if (w[i] === nukta) { t += '`'; i++; } if (w[i] === virama) { i++; if (ZW[w[i]]) t += ZW[w[i++]]; } else if (sign.has(w[i])) t += sign.get(w[i++]); else t += 'a'; P.push(t); } else P.push(ind.get(c) || rest.get(c) || (plainSign(c) && !iR.has(c) && !/[%&`]/.test(c) ? c : '#' + hex(c))); } return P; };
    return { read, write: w => joined(null, pieces(w), read, w) };
  }
  const SIN = () => { const s = n => String.fromCharCode(0xd80 + n), M = (L) => new Map(L.map(([n, t]) => [s(n), t])); return abugida(M([[5, 'a'], [6, 'A'], [7, 'q'], [8, 'Q'], [9, 'i'], [10, 'I'], [11, 'u'], [12, 'U'], [13, 'R'], [14, 'RR'], [17, 'e'], [18, 'E'], [19, 'ai'], [20, 'o'], [21, 'O'], [22, 'au']]), M([[0x4f, 'A'], [0x50, 'q'], [0x51, 'Q'], [0x52, 'i'], [0x53, 'I'], [0x54, 'u'], [0x56, 'U'], [0x58, 'R'], [0x59, 'e'], [0x5a, 'E'], [0x5b, 'ai'], [0x5c, 'o'], [0x5d, 'O'], [0x5e, 'au'], [0x72, 'RR']]),
    M('k kh g gh G G^ c ch j jh J J^ j^ T Th D Dh N D^ t th d dh n'.split(' ').map((t, i) => [0x1a + i, t]).concat([[0x33, 'd^'], [0x34, 'p'], [0x35, 'ph'], [0x36, 'b'], [0x37, 'bh'], [0x38, 'm'], [0x39, 'b^'], [0x3a, 'y'], [0x3b, 'r'], [0x3d, 'l'], [0x40, 'v'], [0x41, 'z'], [0x42, 'S'], [0x43, 's'], [0x44, 'h'], [0x45, 'L'], [0x46, 'f']])), M([[2, 'M'], [3, 'H']]), s(0x4a), '\u0000'); };

  // ---------- Hangul: the letters of a syllable, syllables apart by - ----------
  const HA = 'g kk n d tt r m b pp s ss . j jj ch k t p h'.split(' '), HV = 'a ae ya yae eo e yeo ye o wa wae oe yo u wo we wi yu eu ui i'.split(' '), HE = ' g kk gs n nj nh d l lg lm lb ls lt lp lh m b bs s ss ng j ch k t p h'.split(' ');
  const HAN = { write: w => { const P = [...w].map(c => { const n = c.charCodeAt(0) - 0xac00; return n >= 0 && n < 11172 ? [HA[n / 588 | 0].replace('.', '') + HV[(n % 588) / 28 | 0] + HE[n % 28], 1] : plainSign(c) && c !== '-' ? [c, 0] : ['#' + hex(c), 0]; }); return P.map((p, i) => (i && p[1] && P[i - 1][1] ? '-' : i && (p[1] || P[i - 1][1]) ? '_' : '') + p[0]).join(''); },
    read: s => { let o = ''; for (const q of s.split(/[-_]/)) { if (!q) return null; const m = /^(kk|tt|pp|ss|jj|ch|[gndrmbsjktph])?(yae|yeo|wae|ae|ya|eo|ye|wa|oe|yo|wo|we|wi|yu|eu|ui|[aeoui])(kk|gs|nj|nh|lg|lm|lb|ls|lt|lp|lh|bs|ss|ng|ch|[gndlmbsjktph])?$/.exec(q); if (m) { o += String.fromCharCode(0xac00 + HA.indexOf(m[1] || '.') * 588 + HV.indexOf(m[2]) * 28 + HE.indexOf(m[3] || '')); continue; } const r = unspell(NONE, q); if (r == null) return null; o += r; } return o; } };
  const NONE = table([]);

  // ---------- the scripts ----------
  const by = (L, o) => { const T = lazy(L), r = o && o.read || (s => unspell(T(), s)); return { write: w => { const x = o && o.pre ? o.pre(w) : w; const s = joined(T(), spell(T(), x), r, w); return s; }, read: r }; };
  const nfc = f => s => { const r = f(s); return r == null ? null : r.normalize('NFC'); };
  const S = {
    c: by(() => CYR), G: by(() => GEO), A: by(() => ARM), C: by(() => CHE), E: by(() => ETH), T: by(() => THA), L: by(() => LAO), K: by(() => KHM), M: by(() => BUR), B: by(() => TIB), a: by(() => ARB),
    g: (() => { const T = lazy(() => GRK), r = nfc(s => { const x = unspell(T(), s.replace(/s1/g, '\u03c3#')); return x; }), read = s => { let q = s.replace(/s1/g, '#03C3').replace(/s2/g, '#03C2'), x = unspell(T(), q); if (x == null) return null; const fix = s.replace(/s[12]/g, '..'); if (/s(?![A-Za-z)(/\\=|+&'_#])/.test(fix)) { x = ''; const L = s.split(/(s[12])/); let o = ''; for (let i = 0; i < L.length; i++) { if (L[i] === 's1') { o += '\u03c3'; continue; } if (L[i] === 's2') { o += '\u03c2'; continue; } if (!L[i]) continue; let y = unspell(T(), L[i]); if (y == null) return null; const next = i + 1 < L.length ? L.slice(i + 1).join('') : ''; y = y.replace(/\u03c3(?![\p{L}\p{M}])/gu, (m, k) => k === y.length - 1 && /^[A-Za-z)(/\\=|+&']/.test(next) ? m : '\u03c2'); o += y; } x = o; } return x.normalize('NFC'); }; void r;
      return { read, write: w => { const P = []; for (const p of spell(T(), w.normalize('NFD'))) P.push(p === '#03C2' ? 's' : p); const a = joined(T(), P, read, w); if (a) return a; const Q = [...w.normalize('NFD')].map(c => c === '\u03c3' ? 's1' : c === '\u03c2' ? 's2' : spell(T(), c)[0]); return joined(T(), Q, read, w); } }; })(),
    h: (() => { const F = { '\u05db': '\u05da', '\u05de': '\u05dd', '\u05e0': '\u05df', '\u05e4': '\u05e3', '\u05e6': '\u05e5' }, B = {}; for (const k in F) B[F[k]] = k; const T = lazy(() => HEB.concat(Object.keys(F).map(k => [k, HEB.find(x => x[0] === k)[1] + '2'])).filter(x => true)), T0 = lazy(() => HEB);
      const read = s => { let o = '', q = s.replace(/([kmnpc])2/g, (m, c) => '#' + hex(T0().from.get(c))); const x = unspell(T0(), q); if (x == null) return null; const keep = new Set(); { let i = 0; for (const p of s.match(/[kmnpc]2|[^]/g) || []) void p; void i; void keep; } if (!/2/.test(s)) o = x.replace(/[\u05db\u05de\u05e0\u05e4\u05e6](?=\p{M}*(?![\p{L}\p{M}]))/gu, c => F[c]); else o = x; return o.normalize('NFC'); }; void T;
      return { read, write: w => { const x = w.replace(/[\u05da\u05dd\u05df\u05e3\u05e5](?=\p{M}*(?![\p{L}\p{M}]))/gu, c => B[c]), P = spell(T0(), x), a = joined(T0(), P, read, w); if (a) return a; const Q = [...w].map(c => F[c] ? T0().to.get(c) + '2' : spell(T0(), c)[0]); return joined(T0(), Q, read, w); } }; })(),
    l: (() => { const T = lazy(() => LAT.concat([...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(c => [c, c]))), read = nfc(s => unspell(T(), s)); return { read, write: w => joined(T(), spell(T(), w.normalize('NFD')), read, w) }; })(),
    J: (() => { const T = lazy(() => KANA), kata = s => s.replace(/[\u3041-\u3096\u309d\u309e]/g, c => String.fromCharCode(c.charCodeAt(0) + 96)), hira = s => s.replace(/[\u30a1-\u30f6\u30fd\u30fe]/g, c => String.fromCharCode(c.charCodeAt(0) - 96)), read = s => { let o = '', k = false; for (const q of s.split('^')) { if (q) { const x = unspell(T(), q); if (x == null) return null; o += k ? kata(x) : x; } k = !k; } return o; };
      return { read, write: w => { let o = ''; for (const q of w.match(/[\u30a1-\u30f6\u30fd\u30fe\u30fc\u30fb]*[\u30a1-\u30f6\u30fd\u30fe][\u30a1-\u30f6\u30fd\u30fe\u30fc\u30fb]*|[^\u30a1-\u30f6\u30fd\u30fe]+/g) || []) { const K = /[\u30a1-\u30f6\u30fd\u30fe]/.test(q), x = hira(q), s = joined(T(), spell(T(), x), y => unspell(T(), y), x); if (s == null) return null; o += K ? '^' + s + '^' : s; } if (o.endsWith('^')) o = o.slice(0, -1); return read(o) === w ? o : null; } }; })(),
    H: HAN, u: { read: s => /^(?:[0-9A-F]{4})+$/.test(s) ? s.replace(/.{4}/g, x => String.fromCharCode(parseInt(x, 16))) : null, write: w => { let o = ''; for (let i = 0; i < w.length; i++) o += hex(w[i]); return o; } },
    d: indic(0x900, [], false), b: indic(0x980, [['\u09ce', 't^'], ['\u09f0', 'r%%', 'c'], ['\u09f1', 'v', 'c']], false), p: indic(0xa00, [['\u0a70', 'M^'], ['\u0a71', '^'], ['\u0a01', '~'], ['\u0a5c', 'R^', 'c'], ['\u0a72', 'i^'], ['\u0a73', 'u^'], ['\u0a74', 'EK']], false), j: indic(0xa80, [], false), t: indic(0xb80, [], true), e: indic(0xc00, [], true), n: indic(0xc80, [], true), m: indic(0xd00, [['\u0d7a', 'N^'], ['\u0d7b', 'n~'], ['\u0d7c', 'r~'], ['\u0d7d', 'l~'], ['\u0d7e', 'L~'], ['\u0d7f', 'k~'], ['\u0d57', '^']], true), s: null
  }; S.s = SIN();
  const RANGE = [['c', /[\u0400-\u052f\u1c80-\u1c8f]/], ['g', /[\u0370-\u03ff\u1f00-\u1fff]/], ['A', /[\u0530-\u058f]/], ['h', /[\u0590-\u05ff]/], ['a', /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/], ['d', /[\u0900-\u097f]/], ['b', /[\u0980-\u09ff]/], ['p', /[\u0a00-\u0a7f]/], ['j', /[\u0a80-\u0aff]/], ['t', /[\u0b80-\u0bff]/], ['e', /[\u0c00-\u0c7f]/], ['n', /[\u0c80-\u0cff]/], ['m', /[\u0d00-\u0d7f]/], ['s', /[\u0d80-\u0dff]/],
    ['T', /[\u0e00-\u0e7f]/], ['L', /[\u0e80-\u0eff]/], ['B', /[\u0f00-\u0fff]/], ['M', /[\u1000-\u109f]/], ['G', /[\u10a0-\u10ff]/], ['E', /[\u1200-\u137f]/], ['C', /[\u13a0-\u13ff]/], ['K', /[\u1780-\u17ff]/], ['J', /[\u3040-\u30ff]/], ['H', /[\uac00-\ud7a3]/], ['u', /[\u2e80-\u303f\u3100-\ua4cf\uf900-\ufaff\ud800-\udfff]/], ['l', /[a-z\u00c0-\u02af\u1e00-\u1eff]/i]];
  const RTL = /[ah]/, scriptOf = w => { for (const [s, r] of RANGE) if (r.test(w)) return s; return ''; };

  // ---------- writing ----------
  const MOST = 34;   // a mark is never longer than this: a long word becomes two or three side by side
  const NOBEGIN = /[\u3001\u3002\u3005\u3009\u300b\u300d\u300f\u3011\u3015\u3041\u3043\u3045\u3047\u3049\u3063\u3083\u3085\u3087\u308e\u30a1\u30a3\u30a5\u30a7\u30a9\u30c3\u30e3\u30e5\u30e7\u30ee\u30fb\u30fc\uff01\uff09\uff0c\uff0e\uff0f\uff1a\uff1b\uff1f\u2019\u201d\u2026]/;
  function one(w, s) { // one word of one script -> its mark
    const t = S[s].write(w); return t && !/[{} ]/.test(t) ? '{' + s + '~' + t + '}' : one(w, 'u');
  }
  function write(w) { // a word, or several -> as the library can hold it
    w = String(w).normalize('NFC'); if (/^[ -~]*$/.test(w)) return w; if (/\s/.test(w)) return w.split(/(\s+)/).map(x => /^\s*$/.test(x) ? x && ' ' : write(x)).join('');
    const E = /^([!-\/:-@[-`{-~]*)([^]*?)([!-\/:-@[-`{-~]*)$/.exec(w); if (E[1] || E[3]) return E[1] + write(E[2]) + E[3];      // signs around it stay outside
    const s = scriptOf(w) || 'u'; let m = one(w, s); if (s === 'J') { const u = one(w, 'u'); if (u && u.length < m.length) m = u; } if (m.length <= MOST) return m;
    // in the middle, but after a slash if there is one; never inside a syllable, and as print does it: no piece begins with a comma or a closing sign, none ends with an opening one
    const C = [...w], VIR = /[\u094d\u09cd\u0a4d\u0acd\u0bcd\u0c4d\u0ccd\u0d4d\u0dca\u17d2\u1039]/, tied = k => /[\p{M}\u200c\u200d\u0e33\u0eb3]/u.test(C[k]) || NOBEGIN.test(C[k]) || VIR.test(C[k - 1] || '') || /[\u200c\u200d\uff08\u3008\u300a\u300c\u300e\u3010\u3014\u2018\u201c]/.test(C[k - 1] || '');
    const mid = C.length >> 1; let k = mid, far = 1e9; C.forEach((c, i) => { if (c === '\uff0f' && i + 1 < C.length && i && Math.abs(i + 1 - mid) < far) { far = Math.abs(i + 1 - mid); k = i + 1; } });
    while (k < C.length && tied(k)) k++; if (k >= C.length) { k = mid; while (k > 0 && tied(k)) k--; } return k > 0 && k < C.length ? write(C.slice(0, k).join('')) + write(C.slice(k).join('')) : m;
  }
  // every word of a text that has letters the library lacks; what stands around it stays
  const pack = t => String(t).normalize('NFC').replace(/[^\s!-\/:-@[-`{-~]*[^\s -~\u2000-\u206f][^\s!-\/:-@[-`{-~]*/g, write);

  // ---------- reading ----------
  const seen = new Map(); function read(m) { let r = seen.get(m); if (r !== undefined) return r; const x = /^\{([a-zA-Z])~([!-z|~]+)\}$/.exec(m), t = x && S[x[1]] ? S[x[1]].read(x[2]) : null; r = t ? { t, s: x[1] } : null; if (seen.size > 4000) seen.clear(); seen.set(m, r); return r; }
  const FIND = /\{[a-zA-Z]~[!-z|~]+?\}/g, has = t => t.includes('~') && t.search(FIND) >= 0;
  function line(l) { const o = []; if (!l.includes('~')) return o; let m; FIND.lastIndex = 0; while ((m = FIND.exec(l))) { const r = read(m[0]); if (!r) { FIND.lastIndex = m.index + 1; continue; } const p = o[o.length - 1], a = m.index, b = a + m[0].length, rtl = RTL.test(r.s); if (p && p.b === a) { p.t += r.t; p.b = b; p.rtl = p.rtl || rtl; if (p.s !== r.s) p.s += r.s; } else if (p && rtl && p.rtl && p.b === a - 1 && l[a - 1] === ' ') { p.t += ' ' + r.t; p.b = b; } else o.push({ a, b, t: r.t, rtl, s: r.s }); } return o; }
  const text = t => t.includes('~') ? String(t).replace(FIND, m => (read(m) || { t: m }).t) : t;
  // ---------- drawing ----------
  // the parts of a line that move together: from a word in its own letters to the next gap of two blanks. -> [{ a, b, L: [{ a, b, t, own, rtl, s }] }]
  function groups(l) {
    const P = line(l).filter(p => can(p.s, p.t)); if (!P.length) return []; const G = [], end = l.length; let g = null;
    for (const p of P) { if (g && p.a >= g.z) g = null; if (!g) { let z = l.slice(p.b).search(/ {2}/); z = z < 0 ? l.trimEnd().length : p.b + z; let b = Math.max(z, p.b); while (b < end && l[b] === ' ') b++; G.push(g = { a: p.a, b, z: Math.max(z, p.b), L: [], at: p.a }); } if (p.a > g.at) g.L.push({ a: g.at, b: p.a, t: l.slice(g.at, p.a) }); g.L.push(Object.assign({ own: true }, p)); g.at = p.b; }
    for (const q of G) if (q.at < q.z) q.L.push({ a: q.at, b: q.z, t: l.slice(q.at, q.z) }); return G;
  }
  // has this device these letters? One it lacks looks like one that does not exist: then the word is shown as it stands in the page. Each letter is tried once; of Chinese, kana and Hangul one stands for all of the
  // common block, and Latin, Greek and Cyrillic are everywhere
  const known = new Map(), BLOCK = [[/[\u3041-\u30ff]/, '\u304b'], [/[\u4e00-\u9fff]/, '\u4e2d'], [/[\uac00-\ud7a3]/, '\ud55c'], [/[\0-\u052f\u1e00-\u206f\u3000-\u3040\uff01-\uff5e]/, '']]; let pen = null, none = null;
  const look = c => { pen.clearRect(0, 0, 40, 40); pen.fillText(c, 4, 30); const d = pen.getImageData(0, 0, 40, 40).data; let h = 7, n = 0; for (let i = 3; i < d.length; i += 4) { h = Math.imul(h ^ d[i], 16777619); if (d[i]) n++; } return n ? h : 0; };
  const wide = t => pen.measureText(t).width;
  function letter(c) { const b = BLOCK.find(x => x[0].test(c)); if (b) { c = b[1]; if (!c) return true; } let v = known.get(c); if (v === undefined) { const a = look(c); if (!none) none = [look('\u0378'), look('\u{2ffff}')]; known.set(c, v = (a ? !none.includes(a) : /[\p{M}\p{Cf}]/u.test(c)) && !(/[\u0591-\u08ff]/.test(c) && /\p{Mn}/u.test(c) && wide('\u0646' + c) > wide('\u0646') + 4)); } return v; }   // a point over a letter takes no room: if it does, it is an empty box
  function can(s, t) {
    if (typeof document === 'undefined') return true;
    try { if (!pen) { const c = document.createElement('canvas'); c.width = c.height = 40; pen = c.getContext('2d', { willReadFrequently: true }); pen.font = '26px ' + FACE; } if (/^[cgl]+$/.test(s)) return true; for (const c of t) if (!letter(c)) return false; } catch (e) { } return true;
  }
  const FACE = 'system-ui,"Noto Sans","Noto Serif",sans-serif';
  let on = true; const show = v => { if (v !== undefined) on = !!v; return on; };
  // how large, so that it stays in the room its mark takes (cols letters, each w wide where the page's letters are px high)
  const SIZE = { u: 1, J: 1, H: 1, c: 1, g: 1, l: 1, G: 1, A: 1, C: 0.95 }, sizes = new Map();
  function size(p, w) { const k = p.t + '|' + (p.b - p.a) + '|' + w.toFixed(3); let v = sizes.get(k); if (v) return v; v = SIZE[p.s[0]] || 1.12; { if (pen) { pen.font = '26px ' + FACE; const m = pen.measureText(p.t).width / 26, room = (p.b - p.a) * w; if (m * v > room) v = Math.max(0.4, room / m); } } if (sizes.size > 3000) sizes.clear(); sizes.set(k, v); return v; }
  const esc = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // one word as HTML. w: how wide a letter of the page is, in its height (em)
  const word = (p, w) => { const z = w ? size(p, w) : 1; return `<span class="ow${/[cgl]/.test(p.s) ? ' ol' : ''}"${p.rtl ? ' dir="rtl"' : ''}${z !== 1 ? ` style="font-size:${z.toFixed(2)}em"` : ''}>${esc(p.t)}</span>`; };
  // a text for the reading view: letters -> HTML, marks turned back. put: what is done to the rest
  function html(t, put) { const f = put || esc; if (!on || !t.includes('~')) return f(t); let o = '', at = 0; for (const p of line(t)) { if (!can(p.s, p.t)) continue; if (p.a > at) o += f(t.slice(at, p.a)); o += word(p); at = p.b; } return o + (at < t.length || !at ? f(t.slice(at)) : ''); }
  // one line of a page on a canvas, y = its foot line, cw = how wide a letter is; the font of the page is set already. back: only the words in other letters and what moves with them (the rest is there already);
  // it is told of each place first. thick: how much wider a stroke is printed, in em
  function canvas(g, l, x, y, cw, back, thick) {
    const G = on ? groups(l) : [], f = g.font, m = /(\d+(?:\.\d+)?)px/.exec(f), px = m ? +m[1] : 10, put = (t, u) => { g.fillText(t, u, y); if (thick) { g.lineWidth = thick * px; g.lineJoin = 'round'; g.strokeStyle = g.fillStyle; g.strokeText(t, u, y); } }; if (!G.length) { if (!back) put(l, x); return false; } let at = 0;
    for (const q of G) { if (!back && q.a > at) put(l.slice(at, q.a), x + at * cw); if (back) back(q); let u = x + q.a * cw; for (const p of q.L) { if (p.own) { g.font = f.replace(/\d+(?:\.\d+)?px.*$/, (px * size(p, cw / px)).toFixed(2) + 'px ' + (/[cgl]/.test(p.s) ? f.slice(f.indexOf('px') + 2) + ',' : '') + FACE); const d = g.direction; g.direction = p.rtl ? 'rtl' : 'ltr'; const al = g.textAlign; g.textAlign = 'left'; put(p.t, u); u += g.measureText(p.t).width; g.direction = d; g.textAlign = al; g.font = f; } else { put(p.t, u); u += p.t.length * cw; } } at = q.b; }
    if (!back && at < l.length) put(l.slice(at), x + at * cw); return true;
  }
  // how a book begins, cut after so many letters: without half a mark at its end
  const head = t => on ? text(String(t).replace(/\{[a-zA-Z]?(~[!-z|~]*)?$/, '')) : t;
  return { write, pack, read, line, text, has, groups, word, html, canvas, head, show, can, scriptOf, S, FIND, FACE };
})();
if (typeof module !== 'undefined') module.exports = SCRIPTS; else window.SCRIPTS = SCRIPTS;
