// The address maths: place <-> book number <-> text, the library's shape and its edges, old places, speed. No browser: node test/address.js [seed]
const BM = require('../src/math.js'), fs = require('fs'), path = require('path');
const N = BM.N, L0 = BM.DEF, rnd = BM.mulberry(Number(process.argv[2]) || 1), int = n => Math.floor(rnd() * n);
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + (typeof i === 'string' ? i : JSON.stringify(i)) + ')' : '')); };
const same = (a, b) => !!a && !!b && BM.cmpU(BM.trim(a), BM.trim(b)) === 0, big = d => { let r = 0n; const s = BM.trim(d); const go = (i, n) => { if (n <= 24) { let v = 0n; for (let k = i + n - 1; k >= i; k--) v = v * 95n + BigInt(s[k]); return v; } const h = 1 << (31 - Math.clz32(n - 1)); return go(i + h, n - h) * 95n ** BigInt(h) + go(i, h); }; return s.length ? go(0, s.length) : r; };
const randA = n => { const a = new Uint8Array(N); for (let i = 0; i < n; i++) a[i] = int(95); return a; };
const LAYS = [L0, { shelves: 5, perShelf: 37 }, { shelves: 20, perShelf: 20000 }, { shelves: 1, perShelf: 1 }, { shelves: 7, perShelf: 1024 }];
const cell = (A, L) => BM.addrToCoords(A, L), back = (c, L) => BM.coordsToAddr(c, L);
// Q * P + r as an address, from Q's digits
const addrOf = (Q, r, P) => { const A = new Uint8Array(N); let c = r; for (let i = 0; i < N; i++) { const v = Q[i] * P + c; c = Math.floor(v / 95); A[i] = v - c * 95; } return c ? null : A; };

for (const L of LAYS) {
  const tag = ` [${L.shelves} x ${L.perShelf}]`, H = BM.shape(L), E = BM.ends(L), P = H.P;
  // the shape
  const floors = H.F0 + BM.topNum(E.FM, H.m) - H.F0, ratio = floors * H.floor / (H.w0 * H.seg);
  ok('as tall as wide' + tag, Math.abs(ratio - 1) < 3e-5 && (H.w0 < 1e6 || Math.abs(ratio - 1) < 3e-7), { height_by_width: ratio.toFixed(12), blocks: H.w0 + ' x ' + H.F0 });
  // round trips: random, tiny, first and last, and the numbers around every seam of the arrangement
  const list = [new Uint8Array(N), new Uint8Array(N).fill(94), new Uint8Array(N).fill(47)];
  for (let k = 0; k < 4; k++) list.push(randA(N)); for (let k = 0; k < 30; k++) list.push(randA(1 + int(14)));
  const seam = new Uint8Array(N); { let t = H.base; for (let i = 2 * H.m; t > 0; i++) { seam[i] = t % 95; t = Math.floor(t / 95); } } const S0 = addrOf(seam, 0, P);
  for (const k of [0, 1, P - 1, P, P * 2 + 3]) list.push(BM.addU(BM.trim(S0), k)); for (const k of [1, 2, P, P + 1]) list.push(BM.subU(BM.trim(S0), k));
  for (let k = 0; k < 6; k++) { const Q = seam.slice(); for (let i = 0; i < 2 * H.m; i++) Q[i] = int(95); const A = addrOf(Q, int(P), P); if (A) list.push(A); }   // in the rows counted straight through
  let bad = 0; const pad = a => { const x = new Uint8Array(N); x.set(a); return x; };
  for (const a0 of list) { const a = pad(a0), c = cell(a, L); if (c.r !== BM.modSmall(a, P) || !same(back(c, L), a)) bad++; } ok('number > place > number, ' + list.length + ' books' + tag, !bad, bad + ' wrong');
  // place > number > place: the neighbours of a place are its neighbours (also across the seam, zero and signs)
  bad = 0; for (const a0 of list) { const c = cell(pad(a0), L); for (const [df, ds] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, -3], [95, 9025]]) { const q = Object.assign({}, c, { floor: BM.sAdd(c.floor, df), seg: BM.sAdd(c.seg, ds) }), A = back(q, L); if (!A) continue; const b = cell(A, L); if (!BM.sEq(b.floor, q.floor) || !BM.sEq(b.seg, q.seg) || b.vol !== c.vol || b.shelf !== c.shelf || b.side !== c.side) bad++; } }
  ok('place > number > place around them' + tag, !bad, bad + ' wrong');
  // edges: codes just inside and just outside, against plain big whole numbers
  const FM = big(E.FM), SM = big(E.SM), W = big(E.WM) + 1n, cells = (95n ** BigInt(N) - 1n) / BigInt(P) + 1n;
  ok('all places counted: full floors x width + last floor = every book' + tag, FM * W + SM + 1n === cells);
  const dig = v => { const d = []; while (v > 0n) { d.push(Number(v % 95n)); v /= 95n; } return new Uint8Array(d); };
  const at = (f, s) => !!BM.codesCell(f, s, L) && !!back({ side: 0, shelf: 0, vol: 0, floor: BM.unzz(f), seg: BM.unzz(s) }, L), up = d => BM.addU(d, 1), dn = d => BM.subU(d, 1);
  ok('the edges are exact' + tag, at(E.FM, E.SM) && !at(E.FM, up(E.SM)) && at(E.FM, dn(E.SM)) && !at(up(E.FM), dig(0n)) && at(dn(E.FM), E.WM) && !at(dn(E.FM), up(E.WM)) && at(dig(0n), E.WM) && !at(dig(0n), up(E.WM)) && at(E.FM, dig(0n)) && at(dn(E.FM), up(E.SM)));
  const last = cell(new Uint8Array(N).fill(94), L); ok('the last book is on the last floor, and the next one is refused' + tag, BM.cmpU(BM.zz(last.floor), E.FM) === 0 && BM.cmpU(BM.zz(last.seg), E.SM) === 0 && (last.r + 1 >= P || back(Object.assign({}, last, last.vol + 1 < L.perShelf ? { vol: last.vol + 1 } : last.shelf + 1 < L.shelves ? { vol: 0, shelf: last.shelf + 1 } : { vol: 0, shelf: 0, side: 1 }), L) === null));
}
// no two places share a book: a whole small library worked out by the same rules would need other constants, so take a dense patch around the seam and the origin
{ const H = BM.shape(), seen = new Set(); let twice = 0, n = 0; for (const top of [0, 1, H.w0 - 1, H.w0, H.base - 1, H.base]) for (let lo = 0; lo < 400; lo++) { const Q = new Uint8Array(N); let t = top; for (let i = 2 * H.m; t > 0; i++) { Q[i] = t % 95; t = Math.floor(t / 95); } Q[0] = lo % 95; Q[1] = Math.floor(lo / 95); const k = BM.cellCodes(Q), key = BM.hashRange(k.fu, 0, k.fu.length, 1).join() + '|' + k.fu.length + '|' + BM.hashRange(k.su, 0, k.su.length, 1).join() + '|' + k.su.length; if (seen.has(key)) twice++; seen.add(key); n++; const Q2 = BM.codesCell(k.fu, k.su); if (!same(Q, Q2)) twice++; } ok('no place twice, dense patches', !twice, n + ' cells'); }
// near the start nothing moved
{ let bad = 0; for (let k = 0; k < 60; k++) { const n = 1 + int(k < 50 ? 16 : 5000), A = randA(n), a = cell(A), b = BM.addrToCoordsOld(A); if (!BM.sEq(a.floor, b.floor) || !BM.sEq(a.seg, b.seg) || a.vol !== b.vol) bad++; } const c = cell(new Uint8Array(N)); ok('places near floor 0, segment 0 hold the same books as before', !bad && c.vol + c.shelf + c.side === 0); }
{ let bad = 0; for (let k = 0; k < 4; k++) { const A = k ? randA(N) : new Uint8Array(N).fill(94); if (!same(BM.coordsToAddrOld(BM.addrToCoordsOld(A)), A)) bad++; } ok('the old arrangement still reads back', !bad); }
// text > number > text
{ let bad = 0; for (const t of ['hello world', 'Call me Ishmael.', '~!@#$%^&*()']) for (const sur of ['random', 'blank']) { const b = BM.buildBook(t, 5000, null, 3, 'unbroken', sur), A = BM.unscramble(b.content.slice()), y = BM.scramble(back(cell(A))); for (let i = 0; i < N; i++) if (y[i] !== b.content[i]) { bad++; break; } } ok('text > number > place > number > text', !bad); }
// the numbers people see
{ const W = require('vm').createContext({ self: {}, performance, postMessage() { }, setTimeout, console, BM }); const src = fs.readFileSync(path.join(__dirname, '../src/worker.js'), 'utf8'); require('vm').runInContext(src, W); let got = null; W.self.postMessage = m => { got = m; };
  const ask = m => { got = null; W.self.onmessage({ data: Object.assign({ id: 1, L: L0 }, m) }); return got; }, P = c => ({ side: c.side, shelf: c.shelf, vol: c.vol, floor: c.floor, seg: c.seg });
  const first = ask({ op: 'number', c: P(cell(new Uint8Array(N))) }); ok('the first book is number 1', first.ok && first.str === '1', first.str || first.error);
  { const A = BM.digitsOf(25600 * 3 + 40), c = cell(Object.assign(new Uint8Array(N), {})), q = cell((() => { const x = new Uint8Array(N); x.set(A); return x; })()); ok('book number 76,841 is where it should be', ask({ op: 'number', c: P(q) }).str === '76841' && c.vol === 0, { floor: BM.sNum(q.floor), seg: BM.sNum(q.seg), shelf: q.shelf + 1, book: q.vol + 1 }); }
  let bad = 0, info = '', tn = 0, tb = 0; const cases = [randA(N), randA(N), new Uint8Array(N).fill(94), randA(8), randA(9), randA(20), randA(30), randA(31), randA(32), randA(200), randA(40000)]; const nines = BM.trim(BM.subU(BM.trim(BM.digitsOf(25600 * 95)), 1)); cases.push((() => { const x = new Uint8Array(N); x.set(nines); return x; })());
  for (const A of cases) { const c = cell(A); let t = performance.now(); const r = ask({ op: 'number', c: P(c) }); tn = Math.max(tn, performance.now() - t); if (!r || !r.ok) { bad++; info += r && r.error; continue; }
    const base = BM.cellNumber(c.floor, c.seg), sh = BM.bookNumber(base, c.r), s = r.str; if (sh.digits !== s.length || (s.length > 15 ? sh.text !== s.slice(0, 6) + '\u2026' + s.slice(-6) : sh.text.replace(/,/g, '') !== s)) { bad++; info += ' short ' + sh.text + ' ' + sh.digits + ' vs ' + s.slice(0, 7) + '..' + s.slice(-6) + ' ' + s.length; }
    t = performance.now(); const p = ask({ op: 'byNumber', str: s }); tb = Math.max(tb, performance.now() - t); if (!p.ok || !BM.sEq(p.coords.floor, c.floor) || !BM.sEq(p.coords.seg, c.seg) || p.coords.vol !== c.vol || p.coords.shelf !== c.shelf || p.coords.side !== c.side) { bad++; info += ' back ' + s.length + ' ' + (p.error || ''); } }
  ok('number written out in full, its short form, and back to the same book, ' + cases.length + ' sizes', !bad, info || 'slowest: write ' + Math.round(tn) + ' ms, read ' + Math.round(tb) + ' ms');
  const A = randA(N), c = cell(A), s = BigInt(ask({ op: 'number', c: P(c) }).str); ok('the number is A + 1, checked by whole numbers', s === big(A) + 1n, String(s).length + ' digits');
  const end = String(95n ** BigInt(N)); ok('the highest number is 95^1,312,000', ask({ op: 'number', c: P(cell(new Uint8Array(N).fill(94))) }).str === end, BM.fmtInt(end.length) + ' digits'); ok('0, one too many and nonsense are refused', !ask({ op: 'byNumber', str: '0' }).ok && !ask({ op: 'byNumber', str: String(95n ** BigInt(N) + 1n) }).ok && !ask({ op: 'byNumber', str: '12x' }).ok && !ask({ op: 'byNumber', str: '-5' }).ok && ask({ op: 'byNumber', str: '1,000' }).ok);
  // old places
  { let bad = 0, flips = 0, n = 0, plain = 0; const why = [];
    // the places: random, near the start, the last book, and mixed ones (few floors up but far along, and the other way), where a walk crosses zero
    const mixed = k => { const big = () => { const d = new Uint8Array(655900); for (let i = 0; i < d.length; i++) d[i] = 1 + int(94); return { neg: k % 2 === 0, d }; }; return BM.coordsToAddrOld(k < 2 ? { side: 0, shelf: 0, vol: 0, floor: BM.S(5), seg: big() } : { side: 0, shelf: 0, vol: 0, floor: big(), seg: BM.S(-4) }); };
    const list = [...Array(6)].map(() => randA(N)).concat([randA(9), randA(300), new Uint8Array(N).fill(94)], [0, 1, 2, 3].map(mixed));
    for (const A of list) { const now = cell(A), old = BM.addrToCoordsOld(A), steps = [[0, 0], [1, 0], [0, -1], [-7, 5], [12, -9], [int(2000) - 1000, int(2000) - 1000]];
      for (const r of [ask({ op: 'moved', f: now.floor, s: now.seg, steps }), ask({ op: 'moved', was: true, f: old.floor, s: old.seg, steps })]) { if (!r.ok || !BM.sEq(r.f, now.floor) || !BM.sEq(r.s, now.seg)) { bad++; why.push(r.error || 'base'); continue; } if (r.plain) plain++;
        steps.forEach(([df, ds], i) => { const at = (f, s) => ({ side: 0, shelf: 0, vol: 3, floor: f, seg: s }), want = BM.coordsToAddrOld(at(BM.sAdd(old.floor, df), BM.sAdd(old.seg, ds))), x = r.steps[i]; n++; if (!want) { if (!x.gone) { bad++; why.push('should be gone'); } return; }
          const got = x.gone ? null : x.f ? BM.coordsToAddr(at(x.f, x.s)) : BM.coordsToAddr(at(BM.sAdd(now.floor, x.df), BM.sAdd(now.seg, x.ds))); if (!same(got, want)) { bad++; why.push([df, ds, JSON.stringify(x).slice(0, 60)].join()); } if (x.df === -df && df || x.ds === -ds && ds) flips++; }); } }
    ok('old places and steps from them lead to the same books, ' + n + ' steps from ' + list.length + ' places', !bad && plain > 4 && plain < 2 * list.length, bad ? why.slice(0, 5) : flips + ' now count the other way, ' + (2 * list.length - plain) + ' lookups needed the long way'); }
  // speed: the plain address work, without the scramble
  const T = f => { const t = performance.now(); for (let i = 0; i < 5; i++) f(); return +((performance.now() - t) / 5).toFixed(1); }, x = randA(N), y = cell(x); console.log('speed here, ms:', JSON.stringify({ numberToPlace: T(() => cell(x)), placeToNumber: T(() => back(y)), before: { numberToPlace: T(() => BM.addrToCoordsOld(x)), placeToNumber: T(() => BM.coordsToAddrOld(BM.addrToCoordsOld(x))) }, scramble: T(() => BM.scramble(x.slice())), numbersOfASegment: T(() => BM.cellNumber(y.floor, y.seg)) })); }
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
