// front-type.js without a browser: source text -> book -> the same text again, page rules, pasted texts, packing, and every book in books/.   node test/front-type.js [-v]
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), F = require('../src/front-type.js');
const { FT, frontSet, frontFlow, frontFold, frontPlain, frontPack, frontUnpack, frontCant, ftParse, ftInflate, ftIsNoise, ftListed } = F;
const out = []; const ok = (n, p, i) => out.push((p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + i + ')' : ''));
const rnd = (seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; })(2026);
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), pick = a => a[int(0, a.length - 1)];
const blocksOf = src => ftParse(src).flatMap(x => x.b), line = (str, p, l) => str.slice(p * 3200 + l * 80, p * 3200 + l * 80 + 80).trimEnd(), textLines = (str, p) => { const a = []; for (let l = 0; l < 40; l++) { const raw = str.slice(p * 3200 + l * 80, p * 3200 + l * 80 + 80); if (raw.trim() && ftIsNoise(raw)) break; if (raw.trim()) a.push(l); } return a; };

// everything a book has to fulfil; gives back a list of what is wrong
function check(src, meta) {
  const bad = [], b = frontSet(src, meta), str = b.str, noise = meta && meta.fill === 'noise';
  if (str.length !== 1312000) bad.push('length ' + str.length); if (/[^ -~]/.test(str)) bad.push('letter outside 32..126'); if (frontSet(src, meta).str !== str) bad.push('not the same twice');
  const real = blocksOf(src), a = frontFlow(str, b.first, b.last), r = frontFlow(str, b.first, b.last, src), heads = ftListed(real);
  const cmp = (got, want, what) => { if (got.length !== want.length) { const i = want.findIndex((w, k) => !got[k] || w.k !== got[k].k || w.t !== got[k].t); bad.push(what + ': ' + got.length + ' blocks instead of ' + want.length + ', first at ' + i + ': ' + JSON.stringify(want[i]) + ' / ' + JSON.stringify(got[i])); return; } want.forEach((w, k) => { if (bad.length < 4 && (w.k !== got[k].k || w.t !== got[k].t)) bad.push(what + ' block ' + k + ': ' + JSON.stringify(w) + ' / ' + JSON.stringify(got[k])); }); };
  cmp(a.blocks.filter(x => !x.toc), real.filter(x => x.k !== 'toc').map(x => ({ k: x.k, t: frontFold(x.t) })), 'from the pages'); cmp(r.blocks.filter(x => !x.toc), real.filter(x => x.k !== 'toc').map(x => ({ k: x.k, t: x.o || x.t })), 'with the source');
  r.blocks.filter(x => x.toc).forEach(x => { if (JSON.stringify(x.toc) !== JSON.stringify(b.toc)) bad.push('contents ' + JSON.stringify(x.toc).slice(0, 200) + ' / ' + JSON.stringify(b.toc).slice(0, 200)); });
  if (JSON.stringify(b.toc.map(x => x.t)) !== JSON.stringify(heads.map(x => x.t))) bad.push('toc headings'); b.toc.forEach(x => { if (!r.blocks.some(q => q.k === 'h' && q.t === x.t && q.p === x.p)) bad.push('toc page of ' + x.t); });
  // where a page begins: the letters there are the first letters of the page
  for (const [flow, fold] of [[a, false], [r, true]]) for (const q of flow.pages) { const l = textLines(str, q.p)[0], t = line(str, q.p, l).trim(), x = flow.blocks[q.b]; if (x.toc) continue; let s = x.t.slice(q.c).split('\n')[0].trimStart(); s = fold ? frontFold(s) : s; if (s.slice(0, Math.min(t.length, 30)) !== t.slice(0, 30)) { bad.push('page ' + (q.p + 1) + ' begins with "' + t.slice(0, 30) + '", not "' + s.slice(0, 30) + '"'); break; } }
  if (a.pages[0].p !== b.first || a.pages[a.pages.length - 1].p !== b.last) bad.push('first or last page');
  // looks: no heading at the foot, no single first or last line of a paragraph
  const own = new Set(); real.forEach(x => own.add(x)); let single = 0, foot = 0;
  for (let i = 0; i < a.pages.length; i++) {
    const p = a.pages[i].p, ls = textLines(str, p), lastL = ls[ls.length - 1], s = line(str, p, lastL), nx = a.pages[i + 1] && a.pages[i + 1].p === p + 1 ? a.pages[i + 1] : null; if (!nx) continue;
    const endB = nx.c > 0 ? nx.b : nx.b - 1, x = a.blocks[endB]; if (x.k === 'h' && !blockIsNew(real, nx.b)) foot++;
    if (nx.c > 0 && x.k === 'p') { const n = (ls.length > 1 ? line(str, p, lastL - 1) : ''); if (/^ {4}\S/.test(s) || (!n && lastL > 0 && /^\S/.test(s))) single++; const l2 = textLines(str, p + 1), t2 = l2.length > 1 ? line(str, p + 1, l2[1]) : ''; if (!/^\S/.test(t2) || l2[1] !== l2[0] + 1) single++; }
  }
  if (foot) bad.push(foot + ' headings at the foot of a page'); if (single) bad.push(single + ' single lines');
  // noise: only outside the text, full lines, no gaps in it
  if (noise) { let n = 0, gap = 0; for (let p = 1; p < 410; p++) for (let l = 0; l < 40; l++) { const raw = str.slice(p * 3200 + l * 80, p * 3200 + l * 80 + 80); if (raw.trim() && ftIsNoise(raw)) { n++; if (/ {2}/.test(raw)) gap++; } } if (gap) bad.push(gap + ' gaps in the noise'); if (n < 10000) bad.push('too little noise: ' + n); if (/ {3}/.test(str.slice(3200, 6400))) bad.push('page 2 is not noise'); }
  else if (str.slice(3200, 6400).trim() || str.slice((b.last + 1) * 3200).trim()) bad.push('pages without text are not empty');
  return { bad, b, a, r };
}
const blockIsNew = (real, i) => { const x = real[i]; return !!x && !!x.np; };

// ------------------------------------------------ letters
const fold = { 'Größe Übel ÜBEL Äpfel': 'Groesse Uebel UEBEL Aepfel', 'Þórður Æsir ÆSIR ð': 'Thordur Aesir AESIR d', 'café Noël naïve Dvořák Łódź': 'cafe Noel naive Dvorak Lodz', '„So — nein“, »ja« ‚x‘ don’t…': '"So -- nein", "ja" \'x\' don\'t...', '1914–18 A – B': '1914-18 A -- B', '«\u00a0Oui\u00a0» 10² 10²³ 2½': '"Oui" 10^2 10^23 2 1/2', 'ﬁn Ａ': 'fin A', 'Библиотека Щука Ёж': 'Biblioteka Shchuka Yozh', 'Ζεύς βιβλιοθήκη': 'Zeus vivliothiki', 'a\u0308': 'ae' };
{ const bad = Object.entries(fold).filter(([a, b]) => frontFold(a) !== b).map(([a]) => a + ' -> ' + frontFold(a)); ok('letters are spelled out', !bad.length, bad.join('; ') || Object.keys(fold).length + ' samples'); }
ok('letters that cannot be spelled out are named', frontCant('ab 図書 é').join('') === '図書' && frontFold('図') === '?');

// ------------------------------------------------ one text with everything in it
const W = 'the of and a to in is I that it was for on with he be by at have are this not but had his they from she which or we an were as do been their has would there what will all if can her said who one so up them some when could him into its then two out time my about did your now me man any made'.split(' ');
const real = ['Bücherwürmer', 'naïve', 'Þingvellir', 'café', 'straße', 'Æon', 'self-made', '“so”', 'don’t', '10\u00a0000\u00a0000', 'word—word', 'yes--no', 'end.', 'x²', '–', '…'];
const words = n => Array.from({ length: n }, () => rnd() < 0.12 ? pick(real) : pick(W)).join(' '), cap = s => s[0].toUpperCase() + s.slice(1), para = n => cap(words(n)) + '.';
const all = ['# The beginning', para(60), para(9), '* * *', para(120), '| Roses are red,\n|    violets blue,\n|\n| and this is the last\n| line of it', para(30), '^ A sign on the door', '^ in two lines\n^ or three', para(300), '## A second chapter, with a title so long that it can only stand on two lines of the page', '^ under the title', para(80), '# Third', '# Fourth right after it', para(8), '@blank', para(10)].join('\n\n');
{ const c = check('@toc\n\n@blank\n\n' + all, { title: 'Test of the pages', by: 'Nobody', year: 2026, credit: 'Made for this test' }); ok('a text with everything comes back exactly', !c.bad.length, c.bad.join(' | ') || c.b.words + ' words, pages ' + (c.b.first + 1) + ' to ' + (c.b.last + 1)); if (process.argv.includes('-v')) for (let p = 0; p <= c.b.last; p++) { console.log('--- page ' + (p + 1)); for (let l = 0; l < 40; l++) console.log(line(c.b.str, p, l)); } }
// ------------------------------------------------ many random texts
function randomText() {
  const a = [], n = int(1, 60); for (let i = 0; i < n; i++) { const r = rnd();
    if (r < 0.62) a.push(para(rnd() < 0.3 ? int(1, 12) : int(5, 260))); else if (r < 0.70) a.push('# ' + cap(words(int(1, 14)))); else if (r < 0.74) a.push('## ' + cap(words(int(1, 5)))); else if (r < 0.80) a.push('* * *');
    else if (r < 0.90) a.push(Array.from({ length: int(1, rnd() < 0.2 ? 60 : 9) }, () => rnd() < 0.12 ? '|' : '| ' + ' '.repeat(rnd() < 0.3 ? int(1, 30) : 0) + words(int(1, 16))).join('\n')); else if (r < 0.96) a.push(Array.from({ length: int(1, 4) }, () => '^ ' + words(int(1, 14))).join('\n')); else a.push('@blank'); }
  if (rnd() < 0.3) a.unshift('# Contents', '@toc', '@blank'); return a.join('\n\n');
}
{ let bad = [], n = 0; for (let i = 0; i < 400; i++) { const src = randomText(); if (!blocksOf(src).some(b => b.t)) continue; n++; const c = check(src, { title: words(3), by: 'x', fill: i % 3 ? 'blank' : 'noise', seed: i }); if (c.bad.length) { bad.push('text ' + i + ': ' + c.bad.join(' | ')); if (bad.length > 3) break; } } ok('random texts come back exactly, with good pages', !bad.length, bad.join('\n     ') || n + ' texts'); }
// parts on fixed pages, in any order, with noise
{ let bad = []; for (let i = 0; i < 60; i++) { const at = new Set(); while (at.size < 30) at.add(int(8, 100) * 4 + int(0, 1)); const parts = [...at].map(p => '@page ' + p + '\n' + (rnd() < 0.5 ? '# ' + words(2) + '\n' : '') + Array.from({ length: int(1, 3) }, () => rnd() < 0.2 ? '| ' + words(4) + '\n| ' + words(3) : para(int(5, 330))).join('\n\n') + '\nTurn to page ' + pick([...at]) + '.');
    let c; try { c = check(para(100) + '\n\n' + parts.join('\n\n'), { title: 'Pages', fill: i % 4 ? 'noise' : 'blank', seed: 212 }); } catch (e) { if (!/is taken/.test(e.message)) bad.push(e.message); continue; } if (c.bad.length) bad.push(i + ': ' + c.bad.join(' | ')); }
  ok('parts on fixed pages (@page), any order, with noise around them', !bad.length, bad.slice(0, 3).join('\n     ') || '60 books'); }
// clear errors
const err = f => { try { f(); return ''; } catch (e) { return e.message; } };
{ const a = err(() => frontSet('@page 50\n' + para(900) + '\n\n@page 51\nx', {})), b = err(() => frontSet(Array.from({ length: 3000 }, () => para(150)).join('\n\n'), {})), c = err(() => frontSet('@page 411\nx', {})), d = err(() => frontSet('@foo', {})), e = err(() => frontSet('', {}));
  ok('clear errors', /"@page 51" is taken/.test(a) && /needs \d+ pages/.test(b) && /3 to 410/.test(c) && /Not understood/.test(d) && /no text/.test(e), [a, b, c, d, e].join(' ')); }

// ------------------------------------------------ pasted texts
const wrapAt = (t, w, ind = '') => { const o = []; let s = ind; for (const x of t.split(' ')) { if (s.trim() && s.length + 1 + x.length > w) { o.push(s); s = x; } else s += (s.trim() ? ' ' : '') + x; } o.push(s); return o.join('\n'); };
const P = Array.from({ length: 24 }, (_, i) => cap(Array.from({ length: i % 5 ? 90 + i : 6 }, () => pick(W)).join(' ')) + (i % 5 === 2 ? '?' : '.'));
const kinds = src => blocksOf(src).map(b => b.k).join(''), same = (raw, want, name) => { const r = frontPlain(raw), got = blocksOf(r.src).map(b => (b.k === 'p' ? '' : b.k + ':') + b.t), w = want.map(x => x); const i = w.findIndex((x, k) => x !== got[k]); ok('pasted: ' + name, got.length === w.length && i < 0, i < 0 && got.length === w.length ? got.length + ' parts, title "' + r.title + '"' : got.length + ' instead of ' + w.length + ', first different ' + i + ': ' + JSON.stringify(got[i] || '').slice(0, 160) + ' / ' + JSON.stringify(w[i] || '').slice(0, 160)); let c; try { c = check(r.src, { title: r.title }); } catch (e) { c = { bad: [e.message] }; } if (c.bad.length) ok('pasted: ' + name + ', as a book', false, c.bad.join(' | ')); return r; };
same(P.join('\n\n'), P, 'one line per paragraph, empty lines'); same(P.join('\n'), P, 'one line per paragraph, no empty lines'); same(P.join('\r\n\r\n'), P, 'Windows line ends');
for (const w of [60, 72, 80]) { same(P.map(p => wrapAt(p, w)).join('\n\n'), P, 'cut at ' + w + ', empty lines'); same(P.map(p => wrapAt(p, w, '    ')).join('\n'), P, 'cut at ' + w + ', indented, no empty lines'); same(P.map(p => wrapAt(p, w, '\t')).join('\n\n'), P, 'cut at ' + w + ', tabs and empty lines'); }
same(P.map(p => wrapAt(p, 66)).join('\n\n').split('\n').join('\r\n\r\n'), P, 'an empty line after every line');
const H = ['h:Chapter 1', ...P.slice(0, 5), 'h:Chapter 2', ...P.slice(5, 9), 'h:Chapter 3', ...P.slice(9, 14)], un = H.map(x => x.replace(/^h:/, ''));
same(un.map(p => wrapAt(p, 70)).join('\n\n'), H, 'chapters'); same(un.join('\n'), H, 'chapters, one line per paragraph'); same(un.map(x => x.replace(/^Chapter 1$/, 'I').replace(/^Chapter 2$/, 'II').replace(/^Chapter 3$/, 'III')).map(p => wrapAt(p, 70)).join('\n\n'), H.map(x => x.replace('Chapter 1', 'I').replace('Chapter 2', 'II').replace('Chapter 3', 'III')), 'chapters I, II, III');
same(un.map(x => x.replace(/^Chapter (\d)$/, 'THE STORY OF $1 MEN')).join('\n\n'), H.map(x => x.replace(/Chapter (\d)/, 'THE STORY OF $1 MEN')), 'chapters in capitals'); same(un.map(x => x.replace(/^Chapter (\d)$/, 'Chapter $1\n\nDown the Hole')).map(p => p.startsWith('Chap') ? p : wrapAt(p, 70)).join('\n\n'), H.map(x => x.replace(/Chapter (\d)/, 'Chapter $1. Down the Hole')), 'chapter and name on two lines');
{ // page numbers in the middle of sentences, a running title next to them
  const ls = P.map(p => wrapAt(p, 64, '   ')).join('\n').split('\n'), o = []; let n = 11; ls.forEach((l, i) => { o.push(l); if (i % 31 === 30) o.push('', String(n++), '', 'A BOOK OF WORDS', ''); }); same(o.join('\n'), P, 'page numbers and running titles');
}
same('“Schön—nicht wahr?” ﬁel der Größte ein…\u00a0Und sil\u00adben\u00ad\ntrennung ging auch.\n\n' + P[1], ['“Schön—nicht wahr?” fiel der Größte ein… Und silbentrennung ging auch.', P[1]], 'quotes, dashes, ligatures, soft hyphens');
{ const poem = 'Tyger Tyger, burning bright,\nIn the forests of the night;\nWhat immortal hand or eye,\nCould frame thy fearful symmetry?', p2 = 'When the stars threw down their spears\nAnd water’d heaven with their tears:\nDid he smile his work to see?\nDid he who made the Lamb make thee?'; same('The Tyger\n\n' + poem + '\n\n' + p2, ['The Tyger', 'v:' + poem + '\n\n' + p2], 'a poem'); }
{ const r = frontPlain('@page 88\n\n# not lost\n\n| table | x\n\nsome text'); ok('pasted: signs of the source format do no harm', !err(() => frontSet(r.src, {})) && /@page 88/.test(blocksOf(r.src).map(b => b.t).join(' '))); }
for (const s of ['', '   \n\n ', 'x', '?', '12', '\n\n\n#\n', '|', '@', '\u0000\u0001', '😀 hello', '図書館']) { const r = frontPlain(s); if (r.src.trim()) { const e = err(() => { const b = frontSet(r.src, { title: r.title }); frontFlow(b.str, b.first, b.last, r.src); }); if (e) ok('pasted: ' + JSON.stringify(s), false, e); } }
{ // copied from a PDF: lines of slightly different length, no empty lines, no indents, people talking
  const talk = Array.from({ length: 40 }, (_, i) => i % 3 ? '\u201c' + cap(Array.from({ length: int(4, 70) }, () => pick(W)).join(' ')) + (i % 2 ? '?\u201d' : '.\u201d') : cap(Array.from({ length: int(60, 160) }, () => pick(W)).join(' ')) + '.');
  const raw = talk.map(p => { const o = []; let s = '', w = int(72, 82); for (const x of p.split(' ')) { if (s && s.length + 1 + x.length > w) { o.push(s); s = x; w = int(72, 82); } else s += (s ? ' ' : '') + x; } o.push(s); return o.join('\n'); }).join('\n');
  const got = blocksOf(frontPlain('The Title of It\nSomebody\n' + raw).src).map(b => b.t), hit = talk.filter(p => got.includes(p)).length; ok('pasted: lines copied from a PDF', hit >= 30 && got[0] === 'The Title of It' && got.length < 48, hit + ' of 40 paragraphs whole, ' + got.length + ' in all'); }
{ const big = []; let n = 0, i = 0; while (n < 1700000) { if (i++ % 60 === 0) { big.push('Chapter ' + (1 + Math.floor(i / 60))); } const p = para(int(10, 200)).replace(/[—–…²\u00a0]/g, ' ').replace(/ +/g, ' '); big.push(p); n += p.length; }
  const t0 = Date.now(), r = frontPlain(big.map(p => wrapAt(p, 72)).join('\n\n')), t1 = Date.now(), b = frontSet(r.src, { title: 'Big' }), t2 = Date.now(), f = frontFlow(b.str, b.first, b.last, r.src), t3 = Date.now(), last = f.blocks[f.blocks.length - 1].t;
  ok('pasted: longer than one book is cut after a paragraph', r.more === true && b.last === 409 && big.includes(last), 'last page ' + (b.last + 1) + ', ' + b.toc.length + ' chapters in the contents; ' + (t1 - t0) + ' + ' + (t2 - t1) + ' + ' + (t3 - t2) + ' ms');
  const one = frontPlain('word and more. '.repeat(120000)); ok('pasted: one endless paragraph', one.more === true && !err(() => frontSet(one.src, {}))); }

// ------------------------------------------------ packing, and the books
(async () => {
  const src = all.repeat(9), z = frontPack(src); ok('packing', await frontUnpack(z) === src && new TextDecoder().decode(ftInflate(Uint8Array.from(Buffer.from(z, 'base64')))) === src, src.length + ' letters -> ' + z.length);
  const stored = require('zlib').deflateRawSync(Buffer.from(src), { level: 0 }), fixed = require('zlib').deflateRawSync(Buffer.from(src), { strategy: 4 }); ok('own unpacking: stored and fixed blocks', [stored, fixed].every(b => new TextDecoder().decode(ftInflate(new Uint8Array(b))) === src));
  const dir = path.join(ROOT, 'books'); let FRONT_BOOKS = null; try { FRONT_BOOKS = new Function(fs.readFileSync(path.join(ROOT, 'src/front-books.js'), 'utf8') + ';return FRONT_BOOKS')(); } catch (e) { ok('front-books.js', false, e.message); }
  if (fs.existsSync(dir) && FRONT_BOOKS && !/STUB/.test(fs.readFileSync(path.join(ROOT, 'src/front-books.js'), 'utf8'))) for (const x of FRONT_BOOKS) for (const e of x.ed) {
    const src = await frontUnpack(e.z), c = check(src, { ...e, fill: x.fill, seed: x.seed }), z = new TextDecoder().decode(ftInflate(Uint8Array.from(Buffer.from(e.z, 'base64')))); if (z !== src) c.bad.push('own unpacking'); if (c.b.words !== e.words) c.bad.push('words: ' + e.words + ' / ' + c.b.words); if (frontCant(src).length) c.bad.push('letters: ' + frontCant(src).join(' '));
    ok('book ' + x.id + (e.lang === 'en' ? '' : ' (' + e.lang + ')') + ': every block comes back from the pages', !c.bad.length, c.bad.join(' | ') || e.words + ' words, text on pages ' + (c.b.first + 1) + ' to ' + (c.b.last + 1) + ', ' + Math.round(e.words / 230) + ' min, ' + Math.round(e.z.length / 102.4) / 10 + ' KB');
  }
  console.log(out.join('\n')); const f = out.filter(l => l.startsWith('FAIL')).length; console.log(f ? f + ' FAILED' : 'all ' + out.length + ' passed'); process.exit(f ? 1 : 0);
})();
