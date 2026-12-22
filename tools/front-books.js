// books/*.txt -> src/front-books.js (FRONT.md).   node tools/front-books.js
// A new book is one text file in books/. A file with the same id and another lang is another edition of the same book (universal.txt, universal.de.txt). Stops with a clear message if something is wrong.
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), DIR = path.join(ROOT, 'books'), F = require('../src/front-type.js');
const ORDER = ['universal', 'machine', 'tortoise', 'stormfield', 'bottle', 'judgment', 'page212'];   // the shelf from left to right; any other book follows by name
const NAMES = { en: 'English', de: 'Deutsch', fr: 'Français', es: 'Español', it: 'Italiano', nl: 'Nederlands', da: 'Dansk', no: 'Norsk', sv: 'Svenska', is: 'Íslenska', fi: 'Suomi', pl: 'Polski', cs: 'Čeština', pt: 'Português', sm: 'Gagana Samoa', haw: 'ʻŌlelo Hawaiʻi', la: 'Latina', ru: 'Русский', el: 'Ελληνικά', eo: 'Esperanto' };
const KEYS = ['id', 'lang', 'slip', 'title', 'by', 'year', 'note', 'fact', 'credit', 'fill', 'seed'], stop = m => { console.error('front-books: ' + m); process.exit(1); };
const books = new Map();
for (const f of fs.existsSync(DIR) ? fs.readdirSync(DIR).filter(f => f.endsWith('.txt')).sort() : []) {
  const all = fs.readFileSync(path.join(DIR, f), 'utf8').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'), end = all.search(/\n[ \t]*\n/); if (end < 0) stop(f + ' has no empty line after its head.');
  const h = {}; for (const l of all.slice(0, end).split('\n')) { if (/^%/.test(l) || !l.trim()) continue; const m = /^([a-z]+) *:(.*)$/.exec(l); if (!m || !KEYS.includes(m[1])) stop(f + ': this line of the head is not understood: "' + l + '"'); h[m[1]] = m[2].trim(); }
  const src = all.slice(end).replace(/^%.*\n/gm, '').replace(/^\n+/, '').replace(/\s*$/, '\n'), lang = h.lang || 'en'; for (const k of ['id', 'title', 'year']) if (!h[k]) stop(f + ': "' + k + ':" is missing in the head.');
  const bad = F.frontCant(src + Object.values(h).join(' ')); if (bad.length) stop(f + ' has letters that cannot be spelled out: ' + bad.map(c => c + ' (U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0') + ')').join(', '));
  const year = /^\d+$/.test(h.year) ? +h.year : h.year, meta = { title: h.title, by: h.by || '', year, credit: h.credit || '', fill: h.fill || 'blank', seed: +h.seed || 1 }; let b; try { b = F.frontSet(src, meta); } catch (e) { stop(f + ': ' + e.message); }
  const back = F.frontFlow(b.str, b.first, b.last, src).blocks.filter(x => !x.toc).map(x => x.k + x.t).join('\n'), want = F.ftParse(src).flatMap(x => x.b).filter(x => x.k !== 'toc').map(x => x.k + (x.o || x.t)).join('\n'); if (back !== want) stop(f + ': the text does not come back from its pages unchanged.');
  const x = books.get(h.id) || { ed: [] }; if (x.ed.some(e => e.lang === lang)) stop(f + ': there are two files for ' + h.id + ' in ' + lang + '.');
  if (lang === 'en' || !x.id) Object.assign(x, { id: h.id, slip: h.slip || (lang === 'en' ? h.title : x.slip || h.title), fill: meta.fill, seed: meta.seed });
  x.ed.push({ lang, name: NAMES[lang] || lang, title: h.title, by: meta.by, year, note: h.note || '', fact: h.fact || '', credit: meta.credit, words: b.words, pages: b.last + 1, z: F.frontPack(src) }); books.set(h.id, x);
  console.log((h.id + ' ' + lang).padEnd(16), String(b.words).padStart(6), 'words  ', String(b.last + 1).padStart(4), 'pages  ', String(Math.max(1, Math.round(b.words / 230))).padStart(3), 'min  ', (x.ed[x.ed.length - 1].z.length / 1024).toFixed(1).padStart(6), 'KB' + (h.fact ? '' : '   no fact yet'));
}
if (!books.size) stop('there is nothing in books/.');
const rank = id => { const i = ORDER.indexOf(id); return i < 0 ? ORDER.length : i; }, list = [...books.values()].sort((a, b) => rank(a.id) - rank(b.id) || (a.id < b.id ? -1 : 1)); for (const x of list) x.ed.sort((a, b) => (b.lang === 'en') - (a.lang === 'en') || (a.lang < b.lang ? -1 : 1));
const js = v => JSON.stringify(v).replace(/<\//g, '<\\/').replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const out = '// GENERATED from books/*.txt by tools/front-books.js: change the texts there, not here. z = the packed source text (frontUnpack in front-type.js)\nconst FRONT_BOOKS = [\n' + list.map(x => '{ "id": ' + js(x.id) + ', "slip": ' + js(x.slip) + ', "fill": ' + js(x.fill) + ', "seed": ' + js(x.seed) + ', "ed": [\n' + x.ed.map(e => js(e)).join(',\n') + '\n] }').join(',\n') + '\n];\n';
fs.writeFileSync(path.join(ROOT, 'src/front-books.js'), out); console.log(list.map(x => x.id).join(', ') + ': ' + (out.length / 1024).toFixed(0) + ' KB in src/front-books.js');
