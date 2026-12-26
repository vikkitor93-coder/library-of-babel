// Search inside a book, the sums only (worker.js 'seek', no browser): passages over line and page ends, words that are cut or glued there, capitals, whole words, thousands of places, two
// spellings, several books kept, and how long 1,312,000 letters take.      node test/seek.js
const fs = require('fs'), path = require('path'), vm = require('vm'), S = path.join(__dirname, '..', 'src'), rd = f => fs.readFileSync(path.join(S, f), 'utf8');
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + (typeof i === 'string' ? i : JSON.stringify(i)) + ')' : '')); };
const got = [], self = { postMessage: m => got.push(m) }, box = { self, performance, TextDecoder, console, setTimeout }; vm.createContext(box); vm.runInContext(rd('math.js') + '\n' + rd('rows-math.js') + rd('worker.js') + '\nself.BM = BM;', box); const BM = self.BM;
const ask = (op, m) => { got.length = 0; self.onmessage({ data: Object.assign({ id: 1, op }, m) }); const r = got[got.length - 1]; if (!r.ok) throw new Error(r.error); return r; };
const form = s => { let q = '', gap = []; for (const c of s.replace(/\s+/g, ' ').trim()) if (c === ' ') gap.push(q.length - 1); else q += c; return { q, gap }; };
const bytes = s => Uint8Array.from({ length: BM.N }, (_, i) => (s.charCodeAt(i) || 32) - 32), noise = seed => { const r = BM.mulberry(seed), x = new Uint8Array(BM.N); for (let i = 0; i < BM.N; i++) x[i] = Math.floor(r() * 95); return x; };
const find = (key, s, o) => { const r = ask('seek', Object.assign({ key, forms: [form(o && o.exact ? s : s.toLowerCase())] }, o)); return Array.from(r.hits); };
{ // a passage put into noise at any place is found there and nowhere else, whatever its layout
  const text = 'The clock in the hall had stopped again, and this time nobody went to look at it, because the man who used to wind it was on the other side of the chasm.';
  for (const [mode, start] of [['unbroken', 3200 * 7 + 3150], ['lines', 80 * 95], ['wrap', 3200 * 3 - 80], ['unbroken', 0], ['unbroken', BM.N - text.length]]) {
    const b = BM.buildBook(text, start, null, 11, mode, 'random'); ask('seek', { key: 'n', content: b.content }); const h = find('n', text), at = b.runs[0]; let s = at[0], e = at[1]; while (!b.content[s]) s++; while (!b.content[e - 1]) e--; ok(`a passage of ${text.length} letters, ${mode}, from letter ${start}: found once, exactly there`, h.length === 2 && h[0] === s && h[1] === e, h);
    const w = find('n', 'NOBODY   went\nto look'); ok(`... and some of its words, in capitals, with other blanks (${mode})`, w.length === 2 && w[0] > s && w[1] < e, w); ok(`... not in the wrong capitals when the letters must be exact (${mode})`, !find('n', 'NOBODY went to look', { exact: true }).length && find('n', 'nobody went to look', { exact: true }).length === 2);
  }
}
{ // the end of a line: a word goes on, or a new one begins; both are found. Inside a line a blank is a blank
  const row = s => s.padEnd(80).slice(0, 80), a = 'x'.repeat(76) + 'libr', s = row(a) + row('ary of the') + row('y'.repeat(75) + ' king') + row('dom come') + row('so far--') + row('and on') + row('the king dom'); ask('seek', { key: 'r', content: bytes(s.padEnd(BM.N)) });
  ok('a word cut at the end of a line', find('r', 'library of').length === 2); ok('two words that meet at the end of a full line', find('r', 'king dom come').length === 2 && find('r', 'kingdom come').length === 2); ok('after a double dash the line may end', find('r', 'far--and').length === 2 && find('r', 'far-- and').length === 2);
  ask('seek', { key: 'cut', content: bytes(s.padEnd(BM.N)), cut: true }); ok('a book whose lines end where words end: no word goes on in the next line', find('cut', 'library of').length === 0 && find('cut', 'king dom come').length === 2);
  ok('inside a line blanks count', find('r', 'the kingdom').length === 0 && find('r', 'theking').length === 0 && find('r', 'the king').length === 2);
  const w = 'The other the bathe them THE the-end (the)'; ask('seek', { key: 'w', content: bytes(w.padEnd(BM.N)) }); ok('whole words', find('w', 'the', { words: true }).length / 2 === 5 && find('w', 'the').length / 2 === 8, [find('w', 'the', { words: true }).length / 2, find('w', 'the').length / 2]);
}
{ // two spellings of one letter: what a page writes with two may be looked for with one
  const s = 'schoen und schon'; ask('seek', { key: 'u', content: bytes(s.padEnd(BM.N)), soft: Uint32Array.of(4) }); const f = q => Array.from(ask('seek', { key: 'u', forms: [form(q), Object.assign(form(q), { soft: true })] }).hits);
  ok('schon finds sch\u00f6n and schon, schoen only sch\u00f6n', f('schon').join() === '0,6,11,16' && f('schoen').join() === '0,6', [f('schon'), f('schoen')]);
}
{ // a whole book of noise: every letter, and how long it takes
  const C = noise(5); let n = 0; for (const c of C) if (c === 69 || c === 37) n++; let t = performance.now(); ask('seek', { key: 'z', content: C }); const make = performance.now() - t; t = performance.now(); const h = ask('seek', { key: 'z', forms: [form('e')] }); const all = performance.now() - t;
  ok('a book of noise: every e, small or capital', h.hits.length / 2 === n, [h.hits.length / 2, n]); t = performance.now(); const none = find('z', 'the clock in the hall'); const one = performance.now() - t; ok('nothing where nothing is', !none.length); ok('getting ready, every e, and one passage take a moment', make < 400 && all < 200 && one < 100, [make, all, one].map(x => x.toFixed(1) + ' ms').join(', '));
  t = performance.now(); let k = 0; for (let i = 0; i < 60; i++) { const s = 3200 * 6 * i + 17 * i, q = BM.textOf(C, s, s + 9).trim(); const r = ask('seek', { key: 'z', forms: [form(q)], exact: true }).hits; let hit = false; for (let j = 0; j < r.length; j += 2) if (r[j] >= s && r[j + 1] <= s + 9) hit = true; if (hit || !q) k++; } ok('sixty strings of noise are found where they were taken', k === 60, k);
  const f = Array.from({ length: 3 }, (_, i) => BM.textOf(C, BM.N - 30 + i, BM.N)); ok('the last letters of the book, too', f.every(q => { const r = ask('seek', { key: 'z', forms: [form(q)], exact: true }).hits; return r.length === 2 && r[1] <= BM.N; }));
  const sn = ask('seek', { key: 'z', forms: [form('e')], snips: 5 }).snip; ok('the words around the first places', sn.length === 5 && sn.every(x => x.length === 3 && /^e$/i.test(x[1])), sn[0]);
}
{ // several volumes: kept, and asked for again when the worker has forgotten them
  const c = { side: 0, shelf: 2, vol: 77, floor: BM.S(5), seg: BM.S(-3) }, A = BM.coordsToAddr(c, BM.DEF), C = BM.scramble(A); let r = ask('seek', { key: 'v1', forms: [form('a')] }); ok('an unknown book is asked for', r.need === true && !r.hits); const q = BM.textOf(C, 5000, 5012); r = ask('seek', { key: 'v1', c: { side: c.side, shelf: c.shelf, vol: c.vol, floor: { neg: c.floor.neg, d: c.floor.d }, seg: { neg: c.seg.neg, d: c.seg.d } }, forms: [form(q)], exact: true });
  ok('a book by its place on the shelf', r.hits.length >= 2 && Array.from(r.hits).some(x => x >= 5000 && x < 5012), Array.from(r.hits)); for (let i = 0; i < 12; i++) ask('seek', { key: 'm' + i, content: bytes(' '.repeat(BM.N)) }); ok('twelve books are kept, the oldest goes', ask('seek', { key: 'v1', forms: [form('a')] }).need === true && !ask('seek', { key: 'm0', forms: [form('a')] }).need);
  ask('seekEnd', {}); ok('after the search all is let go', ask('seek', { key: 'm11', forms: [form('a')] }).need === true);
}
console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
