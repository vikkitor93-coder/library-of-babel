// =====================================================================
// book numbers. Every book has one: its address A + 1 (math.js), from 1 to 95^1,312,000, up to 2.6 million digits. It hangs on the text alone,
// so it is the same number wherever the shelves stand. Shown short (first six ... last six digits); a tap opens every digit, to copy or save.
// For other parts of the page: BabelNumber.get(c) -> Promise of { text, digits }, BabelNumber.html(c) -> a button that fills itself in,
// BabelNumber.open(c) -> all digits, BabelNumber.go(text) -> to the book with that number. c = { side, shelf, vol, floor, seg }.
// =====================================================================
// the number of a segment's first book is worked out once (in the worker, unless it is small); all others there follow by adding
const bnBases = new WeakMap(), bnWait = new Set(), bnRefs = new Map(); let bnSeq = 0, bnSig = '';
function bnBase(c) { // { v: the base, or null while it is worked out, p: its promise }
  let m = bnBases.get(c.floor); if (!m) bnBases.set(c.floor, m = new WeakMap()); let e = m.get(c.seg); if (e && e.sig === layoutSig()) return e;
  e = { sig: layoutSig(), v: null, p: null }; m.set(c.seg, e);
  if (BM.isSmall(c.floor) && BM.isSmall(c.seg)) { e.v = BM.cellNumber(c.floor, c.seg, G.layout); e.p = Promise.resolve(e.v); return e; }
  e.p = workerUp.then(() => call('cellNumber', { f: plain(c.floor), s: plain(c.seg) })).then(r => e.v = r.base); e.p.catch(() => m.delete(c.seg)); return e;
}
const bnOf = (c, base) => BM.bookNumber(base, BM.rOf(c, G.layout));
function bookNumNow(c) { const v = bnBase(c).v; return v ? bnOf(c, v) : null; }   // null: not known yet, ask again a little later
async function bookNum(c) { return bnOf(c, await bnBase(c).p); }
function bookNumText(c) { const n = bookNumNow(c); return n ? n.text : '\u2026'; }
function bookNumHTML(c, still) { // still: only to read, not to tap
  const k = 'b' + (++bnSeq); bnRefs.set(k, c); if (bnRefs.size > 400) bnRefs.delete(bnRefs.keys().next().value); const n = bookNumNow(c);
  if (!n) bookNum(c).then(n => document.querySelectorAll(`[data-bn="${k}"]`).forEach(el => { el.textContent = n.text; })).catch(() => document.querySelectorAll(`[data-bn="${k}"]`).forEach(el => { el.textContent = 'not known'; }));
  if (still) return `<span data-bn="${k}">${n ? n.text : '\u2026'}</span>`;
  return `<button type="button" class="num-btn bn" data-bn="${k}" aria-label="Book number, all digits">${n ? n.text : '\u2026'}</button>`;
}
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('button[data-bn]'), c = b && bnRefs.get(b.dataset.bn); if (c) openBookNumber(c); });
const bookPos = c => sideName(c.side) + ', shelf ' + (c.shelf + 1) + ', book ' + BM.fmtInt(c.vol + 1);
// one line for the label of what you aim at: its floor and its number
const floorHTML = c => { const p = numParts(c.floor); return 'Floor ' + (p.plain ? p.text : p.sign + p.m.slice(0, 4) + '\u00d710<sup>' + p.e + '</sup>'); };
function numAimLine(c) { const p = numParts(c.floor); return 'Floor ' + (p.plain ? p.text : p.sign + p.m.slice(0, 4) + '\u00d710^' + p.e) + ', number ' + bookNumText(c); }
async function openBookNumber(c) {
  const x = { side: c.side, shelf: c.shelf, vol: c.vol, floor: plain(c.floor), seg: plain(c.seg) };
  openDigits('Book number', 'Working it out\u2026', part => mapCall('number', { c: x }, m => part(m.progress)).then(r => r.str), 'book-number');
}
// to the book with a number, typed, pasted or read from a file
async function goBookNumber(str, page) {
  str = String(str).replace(/[\s,._\u2019']/g, ''); if (!/^\d+$/.test(str)) throw new Error('A book number has only digits');
  const r = await withWork('Finding book number ' + (str.length > 15 ? str.slice(0, 6) + '\u2026' + str.slice(-6) : BM.fmtInt(str)) + '\u2026', prog => mapCall('byNumber', { str }, m => prog(m.progress)), 60000), c = r.coords;
  c.floor = BM.sNorm(c.floor); c.seg = BM.sNorm(c.seg); c.r = placeRecipe(c.floor, c.seg); edgePrime(c.floor, c.seg, r.edge);
  closeAll(); glow.find = { side: c.side, shelf: c.shelf, vol: c.vol, floor: c.floor, seg: c.seg, kind: 'find' }; teleport(c.floor, c.seg, c.side, c.r, c.vol, true); lookAtBook(c); await openBookAt(c, { page: page || 0 }); return c;
}
$('gNumFile').onchange = async () => { const f = $('gNumFile').files[0]; if (!f) return; if (f.size > 12e6) { toast('That is not a book number: the longest has 2.6 million digits.'); return; } $('gNum').dataset.long = ''; const t = (await f.text()).replace(/\s+/g, ''); if (!/^\d+$/.test(t)) { toast('This file holds more than a number.'); return; } numTyped = t; $('gNum').value = t.length > 60 ? t.slice(0, 20) + '\u2026' + t.slice(-20) : t; $('gMsg').textContent = f.name + ': ' + BM.fmtInt(t.length) + ' digits.'; };
let numTyped = null; $('gNum').oninput = () => { numTyped = null; };
// a pasted number of millions of digits would make the box itself slow: it is kept aside and the box shows its ends
$('gNum').addEventListener('paste', e => { const t = e.clipboardData && e.clipboardData.getData('text').replace(/[\s,]/g, ''); if (t && t.length > 2000 && /^\d+$/.test(t)) { e.preventDefault(); numTyped = t; $('gNum').value = t.slice(0, 20) + '\u2026' + t.slice(-20); $('gMsg').textContent = BM.fmtInt(t.length) + ' digits pasted.'; } });
function numWanted() { return numTyped || $('gNum').value.trim(); }

// ---------- places saved before 22 December 2026 (the library was wider than tall then): every recipe is brought over once, to the same books ----------
// A book that is found by its text (a search, a front page book) needs nothing. Steps walked from it can point the other way now; places kept by
// their numbers, and edges, are looked up in the old arrangement. Saved things carry mv: 2 when that is done
const stepful = r => !!(r && r.b && (r.df || r.ds)), movedBases = new Map();
function needsMove(r) { return !!(r && r.b) && !/^[on]$/.test(r.b.k) && (r.b.k === 'g' || r.b.k === 'h' || stepful(r)); }
async function recipesMoved(b, steps) { // one start b, many [floors, segments]: their new recipes
  if (!needsMove({ b, df: 1 })) return steps.map(([df, ds]) => ({ b, df, ds })); let q, base = b;
  if (b.k === 'g') q = { edge: { row: b.row, col: b.col } };
  else if (b.k === 'h') { const d = await IDB.get(b.id); if (!d) { if (MEMP.has(b.id)) return steps.map(([df, ds]) => ({ b, df, ds })); throw new Error('this place was not saved on this device'); } if (d.v === 2) return steps.map(([df, ds]) => ({ b, df, ds })); q = { was: true, f: { neg: d.f.neg, d: new Uint8Array(d.f.d) }, s: { neg: d.s.neg, d: new Uint8Array(d.s.d) } }; }
  else { if (!steps.some(([df, ds]) => df || ds)) return steps.map(([df, ds]) => ({ b, df, ds })); const p = await resolveBase(b); q = { f: plain(p.floor), s: plain(p.seg) }; }
  await workerUp; const m = await call('moved', Object.assign({ steps }, q));
  if (b.k === 'g' || b.k === 'h') { const key = b.k + '|' + (b.id || b.row + '|' + b.col); let r = movedBases.get(key); if (!r) movedBases.set(key, r = placeRecipe(BM.sNorm(m.f), BM.sNorm(m.s))); base = r.b; }
  return m.steps.map(x => x.gone ? null : x.f ? placeRecipe(BM.sNorm(x.f), BM.sNorm(x.s)) : { b: base, df: x.df, ds: x.ds });
}
async function recipeMoved(r) { if (!needsMove(r)) return r; const [x] = await recipesMoved(r.b, [[r.df || 0, r.ds || 0]]); if (!x) throw new Error('this place was never inside the library'); return x; }
async function stateMoved(s) { if (!s || s.mv === 2) return s; const o = Object.assign({}, s, { recipe: await recipeMoved(s.recipe), mv: 2 }); if (s.book && s.book.r) o.book = Object.assign({}, s.book, { r: await recipeMoved(s.book.r) }); return o; }
async function booksMovedOver(o) { // the books you carry and those lying about: { bases, carry, loose, strays, gone }, each place [start, floors, segments, ...]
  if (!o || o.mv === 2) return o; const all = [...(o.carry || [])], out = Object.assign({}, o, { mv: 2, bases: [] }); (o.loose || []).forEach(x => all.push(x[0], x[2])); (o.strays || []).forEach(x => all.push(x[0], x[4])); (o.gone || []).forEach(x => all.push(x));
  const put = r => { let i = out.bases.findIndex(b => sameBase(b, r.b)); if (i < 0) i = out.bases.push(r.b) - 1; return [i, r.df, r.ds]; }, now = new Map();
  for (let i = 0; i < o.bases.length; i++) { const st = [...new Map(all.filter(a => a[0] === i).map(a => [a[1] + '|' + a[2], [a[1], a[2]]])).values()]; if (!st.length) continue; let r; try { r = await recipesMoved(o.bases[i], st); } catch (e) { r = st.map(([df, ds]) => ({ b: { k: 'lost' }, df, ds })); } st.forEach((s, k) => now.set(i + '|' + s[0] + '|' + s[1], put(r[k] || { b: { k: 'lost' }, df: 0, ds: 0 }))); }
  const f = a => [...now.get(a[0] + '|' + a[1] + '|' + a[2]), ...a.slice(3)]; out.carry = (o.carry || []).map(f); out.loose = (o.loose || []).map(x => [f(x[0]), x[1], f(x[2]), ...x.slice(3)]); out.strays = (o.strays || []).map(x => [f(x[0]), ...x.slice(1, 4), f(x[4])]); out.gone = (o.gone || []).map(f); return out;
}
window.BabelNumber = { get: bookNum, now: bookNumNow, html: bookNumHTML, open: openBookNumber, go: goBookNumber, pos: bookPos, recipeMoved, booksMovedOver, stateMoved };
