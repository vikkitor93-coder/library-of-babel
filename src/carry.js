// =====================================================================
// books in your arms, books lying about, books on wrong shelves, and the empty places they leave.
// CARRY holds what you carry. Any other book that is not where it belongs is kept with the segment it is in (CELLS, interact.js):
//   e.out     books of this segment that you took off their shelves ({ side, shelf, vol }), wherever they are now
//   e.strays  books standing in a place that is not theirs ({ shelf, vol, book })
//   e.items   loose things, books among them ({ kind: 'book', book, p, ry, up }; p is measured from that segment and floor). How they fall and lie: ragdraw.js
//   e.gaps    the places that are empty because of all that (worked out from the lists above)
// Books that people have taken are in NB.out (npc.js). At dawn every book nobody holds is back in its place.
// A book is { side, shelf, vol, floor, seg, r, df, ds }: r = the recipe of its place (as in bookmarks), df and ds = how many
// floors and segments its place is from here (Infinity = far away).
// =====================================================================

// ---------- how far a place is from here ----------
// a - b as a small number, or Infinity. It reads from the top digit and stops at the first ones that tell, so places far apart cost nothing
function nearDiff(a, b) {
  if (a === b) return 0; if (BM.isSmall(a) && BM.isSmall(b)) return BM.sNum(a) - BM.sNum(b);
  const p = a.d, q = b.d; if (a.neg !== b.neg || Math.abs(p.length - q.length) > 1) return Infinity; let v = 0;
  for (let i = Math.max(p.length, q.length) - 1; i >= 0; i--) { v = v * 95 + ((p[i] || 0) - (q[i] || 0)); if (v > 1e12 || v < -1e12) return Infinity; }
  return (a.neg ? -v : v) || 0;
}
// a place k steps from s; kept with the number, because each sum copies up to 650,000 digits
function numNear(s, k) { if (!k) return s; if (BM.isSmall(s)) return BM.sAdd(s, k); if (!s._nr) Object.defineProperty(s, '_nr', { value: new Map(), enumerable: false }); let v = s._nr.get(k); if (!v) s._nr.set(k, v = BM.sAdd(s, k)); return v; }
const sameBase = (a, b) => a === b || (!!a && !!b && a.k === b.k && a.sd === b.sd && a.id === b.id && a.lang === b.lang && a.f === b.f && a.s === b.s && a.st === b.st && a.v === b.v && a.md === b.md && a.fl === b.fl && a.row === b.row && a.col === b.col && a.t === b.t);
const recipeAt = (df, ds) => ({ b: st.recipe.b, df: (st.recipe.df || 0) + df, ds: (st.recipe.ds || 0) + ds });   // the recipe of a place near here
const low3 = s => { const d = s.d, v = (d[0] || 0) + 95 * (d[1] || 0) + 9025 * (d[2] || 0); return s.neg ? -v : v; }, lowFits = (a, b, k) => (low3(a) - low3(b) - k) % 857375 === 0;
// [floors, segments] from here to a place that knows its recipe. Two recipes from the same start differ by their steps: no digit is read (but the last three, to be sure)
function offsetOf(x) {
  const r = x.r, R = st.recipe; if (BM.isSmall(x.floor) && BM.isSmall(x.seg) && BM.isSmall(st.floor) && BM.isSmall(st.seg)) return [BM.sNum(x.floor) - BM.sNum(st.floor), BM.sNum(x.seg) - BM.sNum(st.seg)];
  if (r && R && sameBase(r.b, R.b)) { const df = (r.df || 0) - (R.df || 0), ds = (r.ds || 0) - (R.ds || 0); if (lowFits(x.floor, st.floor, df) && lowFits(x.seg, st.seg, ds)) return [df, ds]; }
  return [nearDiff(x.floor, st.floor), nearDiff(x.seg, st.seg)];
}
// the player's anchor moved: by whole steps, or (no step) to another place
function cellsMoved(step) {
  const mv = x => { if (step) { x.df -= step[0]; x.ds -= step[1]; } else [x.df, x.ds] = offsetOf(x); };
  for (const e of CELLS.values()) mv(e); CARRY.list.forEach(mv); npcBooksMoved(step);
}

// ---------- the empty places near the player (drawn by the shelf shader, see LOOK2.md) ----------
// list: [segment, floor, side, shelf, book]; segment and floor count from the anchor (st.seg, st.floor). A fall that the anchor has not caught
// up with yet (fallQ) is the shader's business
const GAPS = { ver: 0, list: [] };
let gapSig = '';
function gapsBuild() {
  const out = [], full = new Set(); let sig = '';
  const add = (si, fi, side, shelf, vol) => { out.push([si, fi, side, shelf, vol]); sig += si + ',' + fi + ',' + side + ',' + shelf + ',' + vol + ';'; };
  for (const e of CELLS.values()) {
    if (Math.abs(e.ds) > 1 || Math.abs(e.df) > 1) continue;
    for (const s of e.strays) full.add(e.ds + '|' + e.df + '|' + e.side + '|' + s.shelf + '|' + s.vol); for (const g of e.gaps) add(e.ds, e.df, e.side, g.shelf, g.vol);
  }
  for (const b of NB.out) if (Math.abs(b.si) <= 1 && Math.abs(b.fi) <= 1 && !full.has(b.si + '|' + b.fi + '|' + b.side + '|' + b.shelf + '|' + b.vol)) add(b.si, b.fi, b.side, b.shelf, b.vol);
  if (sig !== gapSig) { gapSig = sig; GAPS.list = out; GAPS.ver++; }
}
const isSlot = (shelf, vol) => q => q.shelf === shelf && q.vol === vol;
function holes(e) { e.gaps = e.out.filter(g => !e.strays.some(isSlot(g.shelf, g.vol))); }
// what is in a place near here (segments and floors from the anchor): nothing special (its own book), { stray: book } or { gap, who }
function slotState(si, fi, side, shelf, vol) {
  const e = REL.get(si + '|' + fi + '|' + side), at = isSlot(shelf, vol);
  if (e) { const s = e.strays.find(at); if (s) return { stray: s.book }; if (e.out.some(at)) return { gap: true }; }
  const n = NB.out.find(b => b.si === si && b.fi === fi && b.side === side && b.shelf === shelf && b.vol === vol); return n ? { gap: true, who: n } : {};
}
// the same for a place given by its floor and segment (the shelf panel)
function slotOf(c, vol) { const [df, ds] = offsetOf(c); return Math.abs(df) <= 1 && Math.abs(ds) <= 1 ? slotState(ds, df, c.side, c.shelf, vol) : {}; }
const gapText = (q, vol) => 'Empty. Book ' + BM.fmtInt(vol + 1) + ' is out.' + (q.who ? q.who.fell ? ' ' + q.who.p.name + ' threw it into the chasm.' : q.who.thrown && q.who.lying ? ' ' + q.who.p.name + ' threw it on the floor.' : q.who.lying ? ' ' + q.who.p.name + ' left it on the floor.' : ' ' + q.who.p.name + ' is reading it.' : '');

// ---------- the books you carry ----------
const CARRY = { list: [], cur: 0 };   // cur: the one in your hand (food or another thing goes in the hand instead: then all books are on your arm)
let handThing = null;
const bookNo = b => 'book ' + BM.fmtInt(b.vol + 1), sameBook = (a, b) => a === b || (a.vol === b.vol && a.shelf === b.shelf && a.side === b.side && BM.sEq(a.floor, b.floor) && BM.sEq(a.seg, b.seg));
function bookAt(si, fi, side, shelf, vol) { return { side, shelf, vol, floor: numNear(st.floor, fi), seg: numNear(st.seg, si), r: recipeAt(fi, si), df: fi, ds: si }; }
function fullBook(c) { // a book given by its address alone
  if (c.r && c.df != null) return c; const b = { side: c.side, shelf: c.shelf, vol: c.vol, floor: c.floor, seg: c.seg, r: c.r || null, df: 0, ds: 0, head: c.head, leaf: c.leaf }; [b.df, b.ds] = offsetOf(b);
  if (!b.r) b.r = isFinite(b.df) && isFinite(b.ds) ? recipeAt(b.df, b.ds) : placeRecipe(b.floor, b.seg); return b;
}
function syncHeld() { // what is in the right hand now
  const L = CARRY.list; CARRY.cur = Math.max(0, Math.min(L.length - 1, CARRY.cur)); const b = L[CARRY.cur];
  held = handThing || (b ? (held && held.book === b ? held : { kind: 'book', book: b }) : null); handShape(); bagDraw();
}
function armsFree() { if (CARRY.list.length < T.maxBooks) return true; toast('Your arms are full: ' + CARRY.list.length + ' books. Put one down first.', 3000); return false; }
function addBook(b) { CARRY.list.push(b); CARRY.cur = CARRY.list.length - 1; syncHeld(); }
function dropBook(b) { const i = CARRY.list.indexOf(b); if (i < 0) return; CARRY.list.splice(i, 1); if (i === CARRY.cur) CARRY.cur = CARRY.list.length - 1; else if (i < CARRY.cur) CARRY.cur--; syncHeld(); }   // it leaves your arms; the top one of the pile comes into the hand
function setHeld(h) { // put a thing in the right hand; null: what is in it is gone
  if (h && h.kind === 'book') { handThing = null; addBook(fullBook(h.book)); } else if (h) { handThing = h; syncHeld(); } else if (handThing) { handThing = null; syncHeld(); } else if (held) dropBook(held.book);
}
// after any change of where books are
function booksChanged() { gapsBuild(); LOOSE.dirty = true; LOOSE.ver++; saveBooksSoon(); }
function takeBook(c) { // off the shelf into your arms: the book that belongs there, or the one somebody put there
  const b0 = fullBook(c), q = slotOf(b0, b0.vol); if (q.gap) { toast(gapText(q, b0.vol), 3000); return false; } if (!armsFree()) return false;
  const e = entryAt(b0.floor, b0.seg, b0.side, true, b0.r), at = isSlot(b0.shelf, b0.vol), i = e.strays.findIndex(at); let b = b0;
  if (i >= 0) b = e.strays.splice(i, 1)[0].book; else e.out.push({ side: b0.side, shelf: b0.shelf, vol: b0.vol });
  holes(e); relIndex(); addBook(b); booksChanged(); recEvent('take', b.vol);
  toast(CARRY.list.length > 1 ? 'You take ' + bookNo(b) + '. You carry ' + CARRY.list.length + ' books.' : 'You take ' + bookNo(b) + '.'); return true;
}
function putBookBack(b) { // into its own place, which is empty
  const e = entryAt(b.floor, b.seg, b.side, false); if (e) { e.out = e.out.filter(g => !isSlot(b.shelf, b.vol)(g)); holes(e); }
  dropBook(b); booksChanged(); recEvent('return', b.vol); toast(cap1(bookNo(b)) + ' is back in its place.');
}
function putOnShelf(si, fi, side, shelf, vol) { // the book in your hand into an empty place of another book
  const b = held && held.kind === 'book' ? held.book : null; if (!b) return; const e = entryAt(numNear(st.floor, fi), numNear(st.seg, si), side, true, recipeAt(fi, si));
  e.strays.push({ shelf, vol, book: b }); holes(e); relIndex(); dropBook(b); booksChanged(); recEvent('stray', vol);
  toast(cap1(bookNo(b)) + ' of shelf ' + (b.shelf + 1) + ' now stands in place ' + BM.fmtInt(vol + 1) + ' of shelf ' + (shelf + 1) + '.', 3500);
}
function pickUp(it, e) { // a loose book from the floor, a bed, a counter
  if (!armsFree()) return; e.items.splice(e.items.indexOf(it), 1); MOV.delete(it); wakeAbove(it, e); addBook(it.book); booksChanged(); toast('You pick up ' + bookNo(it.book) + ' of shelf ' + (it.book.shelf + 1) + '.');
}
const leftLeaf = n => n.c && n.c.K && n.c.lie[7] > 0.5 ? n.c.fold : 0;      // where a book that somebody threw lies open
function pickLeft(n) { // a book that somebody left on the floor: from now on it is yours to carry about, and no longer theirs
  if (!armsFree()) return; const b = bookAt(n.si, n.fi, n.side, n.shelf, n.vol), e = entryAt(b.floor, b.seg, b.side, true, b.r); NB.taken.add(n.id); NB.slots.delete(n.id); e.out.push({ side: n.side, shelf: n.shelf, vol: n.vol }); holes(e); relIndex(); b.leaf = leftLeaf(n);
  wakeAbove({ p: n.at }, { df: 0, ds: 0 }); addBook(b); npcBooks(true); booksChanged(); toast('You pick up ' + bookNo(b) + ' of shelf ' + (b.shelf + 1) + '. ' + n.p.name + ' left it here.', 3000);
}

// ---------- loose things: falling, tumbling, lying flat ----------
const BH = GEO.BOOK.T / 2, BSZ = [GEO.BOOK.W / 2, BH, GEO.BOOK.L / 2];      // half a book: thickness; width, thickness, length
const MOV = new Set();                          // what is in the air right now: only these cost anything
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _c1 = new THREE.Vector3(), _c2 = new THREE.Vector3(), _e1 = new THREE.Euler(), YUP = new THREE.Vector3(0, 1, 0), FLIP = new THREE.Quaternion(0, 0, 1, 0);
const flatQ = (ry, up, q) => { q.setFromAxisAngle(YUP, ry); if (up < 0) q.multiply(FLIP); return q; };
function itemHalfH(it) { if (it.kind === 'book') return BH; if (it.kind === 'food') return 0; const o = TPL.objects.find(x => x.id === it.oid); return o ? eff(o, TPL).s[1] / 2 : 0.05; }
// the walkway's floor with whatever lies on it (carpet), at a distance z from the middle of the chasm
let _ft = null;
function floorTop(z) { if (!_ft || _ft.t !== TPL) { _ft = { t: TPL, l: TPL.objects.filter(o => /^seg/.test(o.fit)).map(o => { const e = eff(o, TPL); return [e.p[1] + e.s[1] / 2, e.p[2] - e.s[2] / 2, e.p[2] + e.s[2] / 2]; }).filter(b => b[0] > 0 && b[0] < 0.06) }; } let y = 0; for (const b of _ft.l) if (-Math.abs(z) > b[1] && -Math.abs(z) < b[2]) y = Math.max(y, b[0]); return y; }
const _dr = new THREE.Raycaster();
function surfaceY(x, y, z) { // the height of what is really drawn just below a point (sheets, carpet, a counter), or null
  if (!lib || sideOf(z) !== sideOf(camera.position.z)) return null; _dr.ray.origin.set(x, y + 0.16, z); _dr.ray.direction.set(0, -1, 0); _dr.near = 0; _dr.far = 0.4;
  let t = null; for (const h of rayLib(_dr)) if (h.face && h.face.normal.y > 0.5 && h.point.y < y + 0.12 && (t == null || h.point.y > t)) t = h.point.y; return t;
}
// loose books at rest near here, with their place seen from the anchor: fn(x, y, z, turn, item, entry)
function eachLying(fn) { // one that is not simply flat and shut also gives its state and its leaves on the left (ragdraw.js); y is then its top less half a thickness
  for (const e of CELLS.values()) if (Math.abs(e.ds) <= 1 && Math.abs(e.df) <= 1) for (const it of e.items) if (it.kind === 'book' && it.rest) if (it.o) { const s = itemState(it, e); fn(s[0] + it.p[0] - it.o[0], stateTop(s, it.leaf, it) - BH, it.p[2], it.ry || 0, it, e, s, it.leaf); } else fn(it.p[0] + e.ds * G.segLen, it.p[1] + e.df * G.floorH, it.p[2], it.ry || 0, it, e);
  for (const n of NB.out) if (n.lying && !(n.c && !n.c.K)) { const s = n.c && n.c.lies !== 'shut' ? leftState(n) : null; if (s) fn(n.at[0], stateTop(s, n.c.fold, n) - BH, n.at[2], n.ry, null, n, s, n.c.fold); else fn(n.at[0], n.at[1], n.at[2], n.ry, null, n); }
}
function stateTop(s, leaf, o) { if (o.hi == null || o.hs !== s[7]) { let t = -Infinity; for (const c of RAG.corners(s, leaf)) t = Math.max(t, c[1]); o.hi = t - s[1]; o.hs = s[7]; } return s[1] + o.hi; }
function stackTop(x, y, z, me) { let t = -Infinity; eachLying((bx, by, bz, ry, it) => { if (it !== me && Math.hypot(bx - x, bz - z) < 0.19 && by + BH <= y + 0.05 && by + BH > t) t = by + BH; }); return t; }   // the top of a book that lies here
function wakeAbove(it, e) { // the books that lay on this one drop
  const x = it.p[0] + e.ds * G.segLen, y = it.p[1] + e.df * G.floorH, z = it.p[2];
  eachLying((bx, by, bz, ry, o, oe) => { if (o && o !== it && by > y + 0.01 && by < y + 0.6 && Math.hypot(bx - x, bz - z) < 0.3) { wakeItem(o, oe); } });
}
function boxTop(x, y, z) { cellBoxes(); const B = CB; let t = -Infinity; for (let i = 0; i < B.length; i += 6) if (x > B[i] && x < B[i + 3] && z > B[i + 2] && z < B[i + 5] && B[i + 4] <= y && B[i + 4] > t) t = B[i + 4]; return t; }   // the highest solid top at or below y
function boxAt(x, y, z, r) { const B = CB; for (let i = 0; i < B.length; i += 6) if (x + r > B[i] && x - r < B[i + 3] && y + 0.02 > B[i + 1] && y - 0.015 < B[i + 4] && z + r > B[i + 2] && z - r < B[i + 5]) return i; return -1; }
function clearSpot(x, y, z) { // a book lying here must not stick in a wall, a shelf or the railing: push it out sideways
  const B = CB; for (let k = 0; k < 3; k++) { const i = boxAt(x, y, z, 0.15); if (i < 0) break; const d = [x + 0.15 - B[i], B[i + 3] - x + 0.15, z + 0.15 - B[i + 2], B[i + 5] - z + 0.15], m = d.indexOf(Math.min(...d)); if (d[m] > 0.4) break; if (m === 0) x -= d[0] + 1e-3; else if (m === 1) x += d[1] + 1e-3; else if (m === 2) z -= d[2] + 1e-3; else z += d[3] + 1e-3; } return [x, z];
}
function dropItem(it, p, v) { // let go of a thing at p (seen from the anchor), with speed v; a book also with its turn q and its spin w
  const e = hereEntry(true); it.p = [p.x, p.y, p.z]; if (it.kind === 'book') ragLet(it, e, { p: it.p.slice(), q: it.q || flatQ(0, 1, _q1).toArray(), v: v ? [v.x, v.y, v.z] : [0, 0, 0], w: it.w, open: it.open, g: it.s && it.s.slice(0, 3), th: it.s && it.s[7] }); it.v = v ? [v.x, v.y, v.z] : [0, 0, 0]; it.rest = false; it.uid = it.uid || ++itemSeq; it.e = e; e.items.push(it); MOV.add(it); relIndex(); if (it.kind === 'book') booksChanged(); else changed(); return it;
}
function layBook(b, x, y, z, ry) { // put a book down at rest, shut (it still knows its page): y is the surface under it
  cellBoxes(); [x, z] = clearSpot(x, y + BH, z); const e = hereEntry(true), it = { kind: 'book', book: b, p: [x, y + BH, z], ry, up: 1, rest: true, uid: ++itemSeq }; e.items.push(it); relIndex(); booksChanged(); return it;
}
function stepItems(dt) {
  if (!MOV.size) return; let things = false; cellBoxes(); const B = CB;
  for (const it of [...MOV]) {
    const e = it.e, far = Math.abs(e.ds) > 1 || Math.abs(e.df) > 1, ox = far ? 0 : e.ds * G.segLen, oy = far ? 0 : e.df * G.floorH, chasm = Math.abs(it.p[2]) < railZ() - 0.05;
    if (far && !chasm) { it.p[1] = Math.floor((it.p[1] + 0.3) / G.floorH) * G.floorH + itemHalfH(it) + (Math.abs(it.p[2]) < wallZ() ? floorTop(it.p[2]) : 0); it.rag = null; settle(it); continue; }   // you are far away: it has landed meanwhile
    if (it.rag) { if (ragStep(it, dt)) { ragRest(it); settle(it); } else if (it.p[1] < -60) { MOV.delete(it); e.items.splice(e.items.indexOf(it), 1); lost(it.book); toast('It fell into the chasm.'); } continue; }
    it.v[1] = Math.max(-40, it.v[1] - 9.81 * dt); const n = chasm ? 1 : Math.min(8, Math.ceil(Math.hypot(...it.v) * dt / 0.1)), h = dt / n; let top = -Infinity;
    for (let s = 0; s < n; s++) {
      const x = it.p[0] + ox, y = it.p[1] + oy, z = it.p[2]; let nx = x + it.v[0] * h, ny = y + it.v[1] * h, nz = z + it.v[2] * h;
      const hh = itemHalfH(it), low = hh, r = 0.02; top = -Infinity;
      if (!far) for (let i = 0; i < B.length; i += 6) {
        if (nx <= B[i] - r || nx >= B[i + 3] + r || nz <= B[i + 2] - r || nz >= B[i + 5] + r || ny - low >= B[i + 4] || ny + low <= B[i + 1]) { if (nx > B[i] && nx < B[i + 3] && nz > B[i + 2] && nz < B[i + 5] && ny - hh < B[i + 4] && ny - low >= B[i + 4] && B[i + 4] > top) top = B[i + 4]; continue; }
        if (y - low >= B[i + 4] - 0.12 && it.v[1] <= 0) { if (nx > B[i] && nx < B[i + 3] && nz > B[i + 2] && nz < B[i + 5] && B[i + 4] > top) top = B[i + 4]; continue; }   // it comes down on top of something
        const ix = x > B[i] - r && x < B[i + 3] + r, iz = z > B[i + 2] - r && z < B[i + 5] + r;   // a wall, the shelves, the railing: it drops along them
        if (ix && iz) { if (y + low <= B[i + 1] + 0.05) { it.v[1] = Math.min(0, it.v[1]); ny = y; } else { nx = x; nz = z; it.v[0] = it.v[2] = 0; } } else if (iz) { nx = x; it.v[0] *= -0.2; } else { nz = z; it.v[2] *= -0.2; }
      }
      if (top > -Infinity) { // on a floor, a bed
        if (it.v[1] < -2 && !it.hop) { it.hop = true; it.v[1] *= -0.2; it.v[0] *= 0.55; it.v[2] *= 0.55; ny = top + hh; }
        else { it.v[1] = 0; const f = Math.exp(-h * 20); it.v[0] *= f; it.v[2] *= f; ny = top + hh; }
      }
      it.p[0] = nx - ox; it.p[1] = ny - oy; it.p[2] = nz;
    }
    if (top > -Infinity && Math.hypot(it.v[0], it.v[2]) < 0.06 && it.v[1] === 0) { settle(it); continue; }
    if (it.p[1] < -60) { MOV.delete(it); e.items.splice(e.items.indexOf(it), 1); things = true; toast('It fell into the chasm.'); continue; }   // gone until dawn
    if (it.mesh && !far) it.mesh.position.set(it.p[0] + e.ds * G.segLen, it.p[1] + e.df * G.floorH, it.p[2]);
  }
  LOOSE.dirty = true; if (things) changed();
}
function settle(it) { MOV.delete(it); it.rest = true; it.v = [0, 0, 0]; if (it.q && it.kind !== 'book') it.ry = it.ry || 0; it.q = it.w = it.s = null; it.hop = false; it.e = null; if (it.kind === 'book') booksChanged(); }
function lost(b) { const e = entryAt(b.floor, b.seg, b.side, false), g = e && e.out.find(isSlot(b.shelf, b.vol)); if (g) g.gone = true; booksChanged(); }   // its place stays empty until dawn
function handQ(q) { const H = HOLD.book; return q.setFromEuler(_e1.set(st.pitch, st.yaw, 0, 'YXZ')).multiply(_q3.setFromEuler(_e1.set(H[3], H[4], H[5], 'XYZ'))); }   // how the book in your hand is turned in the world
// let go of what is in your hand, or throw it. A dropped thing never ends up inside a wall or in the chasm; a thrown one may
function dropHeld(throwIt) {
  if (!held) return; if (LOB.on) { lobLetGo(); return; } settleAnchor(); const h = held, f = fwd(), y0 = st.y + pl.eye - 0.3, p = new THREE.Vector3(st.x, y0, st.z), book = h.kind === 'book'; cellBoxes();
  const l = Math.hypot(f.x, f.z) || 1; for (let i = 1; i <= 5; i++) { // half an arm's length forward, unless something is in the way: a wall, and for a dropped thing also the railing
    const d = i / 10, x = st.x + (throwIt ? f.x : f.x / l) * d, y = y0 + (throwIt ? f.y * d : 0), z = st.z + (throwIt ? f.z : f.z / l) * d; if (boxAt(x, y, z, 0.1) >= 0 || (!throwIt && (boxAt(x, st.y + 0.5, z, 0.12) >= 0 || boxTop(x, y0, z) < st.y - 0.4))) break; p.set(x, y, z); }
  setHeld(null); const it = book ? { kind: 'book', book: h.book, seed: ragSeedOf(h.book), q: handQ(_q1).toArray(), w: [0, 0, 0] } : Object.assign({}, h);
  if (book) { const r = [Math.cos(st.yaw), 0, -Math.sin(st.yaw)], q = j => RAG.rnd(it.seed, 70 + j), k = throwIt ? -3 - 5 * q(0) : -1.6 + 2 * (q(0) - 0.5); it.w = [r[0] * k + (q(1) - 0.5) * 3, (q(2) - 0.5) * (throwIt ? 5 : 2), r[2] * k + (q(3) - 0.5) * 3]; }
  dropItem(it, p, throwIt ? f.multiplyScalar(6).add(new THREE.Vector3(0, 1.5, 0)) : null); recEvent('item', throwIt ? 'throw' : 'drop');
}
function putHere(s) { // what is in your hand onto the thing you aim at
  const h = held; if (!h) return; setHeld(null); if (h.kind === 'book') layBook(h.book, s.x, s.y, s.z, st.yaw + (Math.random() - 0.5) * 0.3); else dropItem(Object.assign({}, h), new THREE.Vector3(s.x, s.y + itemHalfH(h) + 0.02, s.z));
}
function putAtFeet(b, i) { // one of your books on the floor (or the counter) in front of you; more of them make a pile
  if (LOB.on) { lobLetGo(b); return; }
  settleAnchor(); cellBoxes(); const fx = -Math.sin(st.yaw), fz = -Math.cos(st.yaw); let x = st.x, z = st.z, y = boxTop(x, st.y + 0.3, z);
  for (const d of [0.62, 0.5, 0.4, 0.3]) { const X = st.x + fx * d, Z = st.z + fz * d, t = boxTop(X, st.y + 1.15, Z); if (t > st.y - 0.4 && boxAt(X, t + 0.03, Z, 0.12) < 0) { x = X; z = Z; y = t; break; } }
  if (!isFinite(y)) y = st.y; const s = surfaceY(x, y, z); if (s != null) y = Math.max(y, s); const t = stackTop(x, y + 0.9, z); if (t > y) y = t;
  dropBook(b); layBook(b, x + (Math.random() - 0.5) * 0.02, y, z + (Math.random() - 0.5) * 0.02, st.yaw + (Math.random() - 0.5) * 0.35);
}

// ---------- books as things you see: one shape for all of them, one draw per material ----------
let BKP = null; const LOOSE = { set: null, dirty: true, n: 0, warm: 3, ver: 0 }, HAND = { g: null, set: null, thing: null, of: null, n: 0, warm: 3, K: 0.25 };
function bookParts() { return BKP || (BKP = GEO.items.book().map(p => ({ geo: occOf(p.geo), mat: matFor({ color: p.color, tex: p.finish, text: '', params: {}, mat: { rough: p.rough, metal: p.metal, emissive: p.emissive, emi: p.emi, opacity: p.opacity } }, { flat: p.flat, loose: true }).m }))); }
function bookSet(cap) { // up to cap books; the parts share one list of places
  const g = new THREE.Group(), at = new THREE.BufferAttribute(new Float32Array(cap * 16), 16); at.setUsage(THREE.DynamicDrawUsage);
  const ms = bookParts().map(p => { const m = new THREE.InstancedMesh(p.geo, p.mat, 1); m.instanceMatrix = at; m.count = 0; m.visible = false; m.raycast = () => { }; g.add(m); return m; });
  return { g, at, ms, cap, show(n) { ms.forEach(m => { m.count = n; m.visible = n > 0; }); at.updateRange.count = n * 16; at.needsUpdate = true; } };
}
const _bm = new THREE.Matrix4(), _bo = new THREE.Matrix4().makeTranslation(0, -BH, 0), _one = new THREE.Vector3(1, 1, 1);
function setBook(set, i, x, y, z, q) { _bm.compose(_c1.set(x, y, z), q, _one).multiply(_bo).toArray(set.at.array, i * 16); }
// the soft dark edge under a book that lies on the floor (without it the book seems to float)
function shadeMesh(cap) {
  const W = BSZ[0] * 2 + 0.12, D = BSZ[2] * 2 + 0.12, c = document.createElement('canvas'), w = c.width = 48, h = c.height = 64, g = keptPen(c), im = g.createImageData(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const d = Math.min(1, Math.hypot(Math.max(0, Math.abs((i + 0.5) / w - 0.5) * W - BSZ[0]), Math.max(0, Math.abs((j + 0.5) / h - 0.5) * D - BSZ[2])) / 0.055); im.data[(j * w + i) * 4 + 3] = 150 * (1 - d) * (1 - d); }
  g.putImageData(im, 0, 0); const mt = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 1, transparent: true, depthWrite: false, map: new THREE.CanvasTexture(pixelsOf(c)), polygonOffset: true, polygonOffsetFactor: -0.6, polygonOffsetUnits: -2 }); mt.defines = Object.assign({}, mt.defines, { PEOPLE: '' });
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), mt, cap); m.count = 0; m.visible = false; m.frustumCulled = false; m.raycast = () => { }; return m;
}
function shadeAt(x, y, z, ry, w, d) { const b = y - BH, H = G.floorH, up = b - Math.round(b / H) * H, m = LOOSE.shade; if (Math.abs(up) > 0.05 || m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count++, _bm.compose(_c1.set(x, b + 0.003, z), flatQ(ry, 1, _q1), w ? _c2.set(w, 1, d || 1) : _one)); }
function shadeState(s, leaf) { // under a book that lies open, face down, aslant or on its edge: under each half, as wide and long as it is seen from above, on the floor or the carpet below it (also where one end of it is raised)
  let low = Infinity; for (const c of RAG.corners(s, leaf)) low = Math.min(low, c[1]); const fl = Math.round(low / G.floorH) * G.floorH; if (low - fl > 0.06 || low - fl < -0.02) return;     // (in the air, or on top of something)
  for (const o of RAG.plates(s, leaf)) { const e = Math.abs(o.s) * o.hw + Math.abs(o.c) * o.hl; shadeAt(o.x, fl + Math.max(floorTop(o.z - e), floorTop(o.z), floorTop(o.z + e)) + BH, o.z, Math.atan2(o.s, o.c), Math.max(o.hw, 0.035) / BSZ[0], o.hl / BSZ[2]); }
}
function looseDraw() { // the books lying about near here, and those in the air
  if (!overlay || !scene3) return; LOOSE.dirty = false; const L = [], cam = camera.position, now = performance.now() / 1000, add = (s, leaf, id, rest, act, book) => { if (s[7] > 0.03 && O.length < OB.cap && Math.abs(s[1] - cam.y) < 45) O.push({ s, leaf, id, rest, act, t: now, book }); else { const m = RAG.mid(s, leaf); L.push([m[0], m[1], m[2], s, rest, leaf]); } }, O = [];   // L: shut ones [x, y, z, state] or [x, y, z, turn, side up]; O: open ones (ragdraw.js); far down the chasm all are shut
  for (const e of CELLS.values()) if (Math.abs(e.ds) <= 1 && Math.abs(e.df) <= 14) for (const it of e.items) if (it.kind === 'book' && (Math.abs(e.df) <= 6 || !it.rest)) { const s = itemState(it, e); if (s) add(s, it.leaf, 'L' + it.uid, it.rest, it.rag ? it.rag.B.speed : 0, () => it.book); else L.push([it.p[0] + e.ds * G.segLen, it.p[1] + e.df * G.floorH, it.p[2], it.ry || 0, it.up || 1]); }
  for (const b of NB.out) { // those that people threw or left
    if (b.fell || b.c && !b.c.K) continue; const c = b.c, t = c && !b.lying ? thrownSec(b) : 1e9; if (!b.lying && !(c && t >= 0)) continue; if (!c) { L.push([b.at[0], b.at[1], b.at[2], b.ry, 1]); continue; }
    if (b.lying && c.lies === 'shut') { const s = thrownState(b, 1e9), m = RAG.mid(s, c.fold); L.push([m[0], m[1], m[2], s, true, c.fold]); continue; } const s = b.lying ? leftState(b) : thrownState(b, t), rest = t > c.K.t && !c.fix; let act = 0; if (!rest) { const p = RAG.at(c.K, t - 1 / 30), q = RAG.at(c.K, t); act = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) * 30; } add(s, c.fold, 'N' + b.id, rest, act, () => bookAt(b.si, b.fi, b.side, b.shelf, b.vol));
  }
  const n = L.length; obDraw(O); if (!n && !O.length && !LOOSE.set && !LOOSE.warm) return; if (!LOOSE.set || LOOSE.set.cap < n) { if (LOOSE.set && LOOSE.set.g.parent) LOOSE.set.g.parent.remove(LOOSE.set.g); if (LOOSE.shade) LOOSE.shade.geometry.dispose(); LOOSE.set = bookSet(Math.max(64, n * 2)); LOOSE.shade = shadeMesh(LOOSE.set.cap + 2 * OB.cap); LOOSE.set.g.add(LOOSE.shade); }
  LOOSE.shade.count = 0; if (n || O.length) LOOSE.warm = 0;
  if (LOOSE.set.g.parent !== overlay) overlay.add(LOOSE.set.g);
  LOOSE.set.ms.concat(LOOSE.shade).forEach(m => { m.frustumCulled = false; });
  if (LOOSE.warm) { LOOSE.warm--; LOOSE.dirty = true; LOOSE.set.at.array.fill(0, 0, 16); LOOSE.n = 0; LOOSE.set.show(LOOSE.warm ? 1 : 0); LOOSE.shade.setMatrixAt(0, _bm.makeScale(0, 0, 0)); LOOSE.shade.count = LOOSE.warm ? 1 : 0; LOOSE.shade.visible = !!LOOSE.warm; LOOSE.shade.instanceMatrix.needsUpdate = true; if (!LOOSE.warm) obDraw([]); return; }   // the first pictures (behind the loading screen) draw one of size 0: the first book that lands then stops nothing
  L.forEach((b, i) => { const s = b[3]; if (typeof s === 'number') { setBook(LOOSE.set, i, b[0], b[1], b[2], flatQ(s, b[4], _q1)); shadeAt(b[0], b[1], b[2], s); } else { setBook(LOOSE.set, i, b[0], b[1], b[2], _q1.set(s[3], s[4], s[5], s[6])); if (b[4]) shadeState(s, b[5]); } });
  for (const o of O) if (o.rest) shadeState(o.s, o.leaf);
  LOOSE.n = n + O.length; LOOSE.set.show(n); LOOSE.shade.visible = LOOSE.shade.count > 0; LOOSE.shade.instanceMatrix.needsUpdate = true;
}
// the loose book under the crosshair: a box a little larger than the book, so it is easy to aim at; the book you really point at comes first
// an open or leaning one: the box of each half in its own frame, exactly, and then a little larger
function openUnder(o, d, far, s, leaf) {
  const dx = o.x - s[0], dy = o.y - s[1] - fallQ.off, dz = o.z - s[2]; if (dx * dx + dy * dy + dz * dz > 25) return null; const [ta, tb] = RAG.thick(leaf); let best = null;
  for (let h = 0; h < 2; h++) { _q3.set(s[3], s[4], s[5], s[6]); if (h) _q3.multiply(_q2.setFromAxisAngle(_c1.set(0, 0, 1), s[7])); _q3.conjugate(); _pk.ray.origin.set(dx, dy, dz).applyQuaternion(_q3); _pk.ray.direction.copy(d).applyQuaternion(_q3);
    for (let k = 0; k < 2; k++) { const m = k ? 0.04 : 0.002; _pk.b2.min.set(-m, (h ? 0 : -tb) - m, -RAG.L / 2 - m); _pk.b2.max.set(RAG.W + m, (h ? ta : 0) + m, RAG.L / 2 + m); if (!_pk.ray.intersectBox(_pk.b2, _pk.v)) continue; const t = _pk.v.distanceTo(_pk.ray.origin); if (t <= far && (!best || k < best.k || (k === best.k && t < best.d))) best = { k, d: t }; break; } }
  return best;
}
const _pk = { b2: new THREE.Box3(), ray: new THREE.Ray(), v: new THREE.Vector3(), box: [[0.002, 0.002], [0.055, 0.08]].map(([m, t]) => new THREE.Box3(new THREE.Vector3(-BSZ[0] - m, -BH - m, -BSZ[2] - m), new THREE.Vector3(BSZ[0] + m, BH + t, BSZ[2] + m))) };
function bookUnder(rc) {
  let best = null; const o = rc.ray.origin, d = rc.ray.direction;
  eachLying((x, y, z, ry, it, e, how, leaf) => {
    if (how) { const h = openUnder(o, d, rc.far, how, leaf); if (h && (!best || h.k < best.k || (h.k === best.k && h.d < best.d))) best = { k: h.k, d: h.d, it, e, top: { x, y: y + BH, z } }; return; }
    const dx = o.x - x, dy = o.y - y - fallQ.off, dz = o.z - z; if (dx * dx + dy * dy + dz * dz > 25) return; const c = Math.cos(ry), s = Math.sin(ry);
    _pk.ray.origin.set(c * dx - s * dz, dy, s * dx + c * dz); _pk.ray.direction.set(c * d.x - s * d.z, d.y, s * d.x + c * d.z);
    for (let k = 0; k < 2; k++) { if (!_pk.ray.intersectBox(_pk.box[k], _pk.v)) continue; const t = _pk.v.distanceTo(_pk.ray.origin); if (t <= rc.far && (!best || k < best.k || (k === best.k && t < best.d))) best = { k, d: t, it, e, top: { x, y: y + BH, z } }; break; }
  });
  return best && { d: best.d, surf: best.top, item: best.it || { kind: 'book', left: best.e }, entry: best.it ? best.e : null };
}

// ---------- in front of the camera: the thing in your right hand, the pile of books on your left arm ----------
// where a thing sits: x and y as a share of half the picture, distance, turn. It stays in its corner in portrait and landscape
const HOLD = { book: [0.46, -0.5, 0.94, 0.95, -0.42, 0.22], plate: [0.4, -0.5, 0.62, 0.3, -0.35, 0.03], cup: [0.48, -0.46, 0.5, 0.12, 0.5, 0], obj: [0.16, -0.56, 1.15, 0.62, 1.25, 0.08] };
let heldBob = 0;
function handShape() { // the mesh of a thing that is not a book
  if (!scene3) return; if (!HAND.g) { HAND.g = new THREE.Group(); HAND.g.scale.setScalar(HAND.K); camera.add(HAND.g); }   // drawn four times smaller and four times nearer: it looks the same and never sticks in the shelf in front of you
  if (HAND.of === handThing) return; HAND.of = handThing; if (HAND.thing) { HAND.g.remove(HAND.thing); HAND.thing.traverse(x => { if (x.userData.own) x.geometry.dispose(); }); HAND.thing = null; }
  if (handThing) { HAND.thing = itemMesh(handThing); HAND.thing.traverse(x => { if (x.userData.tag || x.userData.pick) x.visible = false; }); HAND.g.add(HAND.thing); }
}
function handScale(k) { if (HAND.g) { HAND.g.scale.setScalar(k); HAND.g.updateMatrixWorld(true); } }   // the mirror shows everything in its true size
function heldPlace() { // every frame
  if (!HAND.g) return; HAND.g.visible = LENS.k < 1.9 && !(typeof LEDG !== 'undefined' && (LEDG.open > 0 || BK.open > 0)); HAND.g.position.y = -0.12 * (LENS.k - 1); if (!HAND.g.visible) return;   // looking through the glass, or with the ledger or a book open in both hands (ledger.js), what you hold is out of the picture
  const n = CARRY.list.length, t = Math.tan(camera.fov * Math.PI / 360), sp = pl.ground && !pose ? Math.min(1, Math.hypot(pl.vx, pl.vz) / 2) : 0; heldBob += sp * 0.16;
  const H = HOLD[!handThing ? 'book' : handThing.kind === 'food' ? (handThing.drink ? 'cup' : 'plate') : 'obj'], th = t * H[2], tw = Math.min(th * camera.aspect, th * 0.9), hx = H[0] * tw + Math.sin(heldBob * 0.5) * 0.006 * sp, hy = H[1] * th - Math.abs(Math.sin(heldBob * 0.5)) * 0.008 * sp;
  if (HAND.thing) { HAND.thing.position.set(hx, hy, -H[2]); HAND.thing.rotation.set(H[3], H[4], H[5]); }
  if (!HAND.set) { HAND.set = bookSet(16); HAND.g.add(HAND.set.g); } if (HAND.warm > 0) HAND.warm--;
  if (!n) { if (HAND.warm) { HAND.set.at.array.fill(0, 0, 16); HAND.n = 1; HAND.set.show(1); } else if (HAND.n) { HAND.n = 0; HAND.set.show(0); } return; } let k = 0;   // the first pictures (behind the loading screen) draw a book of size 0: its shader is then ready when you take one
  if (!handThing) setBook(HAND.set, k++, hx, hy, -H[2], _q1.setFromEuler(_e1.set(H[3], H[4], H[5], 'XYZ')));
  // the pile: its foot stays about at the edge of the picture and sinks a little with the weight, so it grows into the corner book by book.
  // On a wide screen it stands between the walking thumb and the bar
  const m = Math.min(12, n - k), D = 1.05, ph = t * D, land = Math.min(1, Math.max(0, camera.aspect - 0.6)), px = -ph * camera.aspect * (0.7 - 0.175 * land) + Math.sin(heldBob * 0.5 + 0.8) * 0.004 * sp, py = -ph * (0.80 + 0.036 * m) - Math.abs(Math.sin(heldBob * 0.5 + 0.8)) * 0.006 * sp;
  for (let i = 0; i < m; i++) { const w = hash01(i + 1, 77), v = hash01(i + 1, 78); setBook(HAND.set, k++, px + (w - 0.5) * 0.02, py + (i + 0.5) * (BH * 2 + 0.001), -D + (v - 0.5) * 0.02 - i * 0.008, _q1.setFromEuler(_e1.set(0.2, 0.42 + (w - 0.5) * 0.24, 0, 'XYZ'))); }
  HAND.n = k; HAND.set.show(k);
}
// the empty place of the book in your hand glows a little when you are near
const SLOT = { m: null, on: false };
function slotGlow(now) {
  const b = held && held.kind === 'book' ? held.book : null; let k = 0;
  if (b && Math.abs(b.df) <= 1 && Math.abs(b.ds) <= 1 && !fallQ.shift && slotState(b.ds, b.df, b.side, b.shelf, b.vol).gap) {
    const p = bookPoint(b.side, b.shelf, b.vol, b.ds, b.df), d = Math.hypot(p.x - st.x, p.y - st.y - pl.eye, p.z - st.z); k = Math.max(0, Math.min(1, (8 - d) / 1.5));
    if (k > 0) {
      if (!SLOT.m) { // a warm light deep in the empty place, with a faint shine around it
        const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = keptPen(c), id = g.createImageData(128, 128); for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const X = (x - 63.5) / 128 * 0.27, Y = (y - 63.5) / 128 * 0.54, v = Math.max(0, Math.abs(Y) - 0.11) / 0.05, r = Math.hypot(X / 0.12, Math.max(0, Math.abs(Y) - 0.12) / 0.14), a = Math.exp(-X * X / 1.3e-4 - v * v) + 0.13 * Math.max(0, 1 - r) ** 2, i = (y * 128 + x) * 4; id.data[i] = id.data[i + 1] = id.data[i + 2] = 255; id.data[i + 3] = Math.min(1, a) * 255; } g.putImageData(id, 0, 0);
        SLOT.m = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.54), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(pixelsOf(c)), color: 0xffdfae, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); SLOT.m.raycast = () => { }; SLOT.m.renderOrder = 4; scene.add(SLOT.m); }
      const s = b.side ? -1 : 1; SLOT.m.position.set(p.x, p.y - 0.005, p.z - s * 0.036); SLOT.m.rotation.y = b.side ? Math.PI : 0; SLOT.m.material.opacity = k * (0.42 + 0.10 * Math.sin(now * 0.0025));
    }
  }
  SLOT.on = k > 0; if (SLOT.m) SLOT.m.visible = SLOT.on;
}

// ---------- the panel "Your books" ----------
const kg = n => (n * T.bookKg).toFixed(1) + ' kg';
function bagDraw() { // the bar at the bottom: what is in your hand, how many books you carry
  const n = CARRY.list.length, h = held; $('heldBox').classList.toggle('hidden', !h); $('hBooks').classList.toggle('hidden', !n); $('hCount').textContent = n; $('hBooks').setAttribute('aria-label', 'Your books: ' + n);
  $('heldNum').classList.toggle('hidden', !(h && h.kind === 'book')); if (h && h.kind === 'book') $('heldNum').innerHTML = 'No. ' + bookNumHTML(h.book, true);
  if (h) $('heldText').textContent = h.kind === 'book' ? 'Shelf ' + (h.book.shelf + 1) + ' \u00b7 Book ' + BM.fmtInt(h.book.vol + 1) : 'Holding: ' + heldName(h);
  $('hRead').classList.toggle('hidden', !(h && h.kind === 'book')); $('hEat').classList.toggle('hidden', !(h && h.kind === 'food')); if (h && h.kind === 'food') $('hEat').textContent = h.drink ? 'Drink it' : 'Eat it';
  if (navStack.includes('bag')) bagList();
}
function bagList() {
  const L = CARRY.list; $('bagSum').textContent = L.length + ' of ' + T.maxBooks + (T.maxBooks === 1 ? ' book, ' : ' books, ') + kg(L.length); $('bagAll').classList.toggle('hidden', L.length < 2);
  $('bagList').innerHTML = L.map((b, i) => { const hand = held && held.book === b; return `<div class="card bk${hand ? ' hand' : ''}"><div class="bk-h"><b>${cap1(bookNo(b))}</b>${hand ? '<span class="sign">In your hand</span>' : ''}</div><div class="small">Shelf ${b.shelf + 1}, ${esc(sideName(b.side).toLowerCase())}<br>${shortPlace(b.floor, b.seg)}<br>Book number ${bookNumHTML(b)}</div><p class="pk" id="bk${i}">${b.head == null ? '\u2026' : esc(b.head) || ' '}</p><div class="row"><button type="button" data-bk="read" data-i="${i}">Read</button><button type="button" data-bk="hold" data-i="${i}"${hand ? ' disabled' : ''}>Hold</button><button type="button" data-bk="down" data-i="${i}">Put down</button><button type="button" data-bk="go" data-i="${i}">Go to its place</button></div></div>`; }).join('') || '<p class="small">You carry no books. Take some from the shelves.</p>';
  heads();
}
$('bagList').onclick = e => {
  const t = e.target.closest('[data-bk]'), b = t && CARRY.list[+t.dataset.i]; if (!b) return; const w = t.dataset.bk;
  if (w === 'read') openBookAt(b, { page: leafPage(b) }); else if (w === 'hold') { handThing = null; CARRY.cur = CARRY.list.indexOf(b); syncHeld(); saveBooksSoon(); } else if (w === 'down') { putAtFeet(b); toast(cap1(bookNo(b)) + ' lies in front of you.'); if (!CARRY.list.length) closeAll(); else bagList(); } else goToPlace(b);
};
$('bagAll').onclick = () => { const n = CARRY.list.length; while (CARRY.list.length) putAtFeet(CARRY.list[CARRY.list.length - 1]); closeAll(); toast('You put down ' + n + ' books in a pile.'); };
$('hBooks').onclick = () => { openSheet('bag'); bagList(); $('bag').querySelector('.sh-body').scrollTop = 0; };
// the first words of the books you carry, one after the other so that opening a book never waits long. Another peek (the shelf panel) cancels ours without a word: then ask again
let headsOn = false;
async function heads() {
  if (headsOn) return; headsOn = true;
  try { for (let tries = 0; tries < 40; tries++) {
    const b = CARRY.list.find(x => x.head == null); if (!b || !navStack.includes('bag')) break; let text;
    await Promise.race([call('peek', { c: { side: b.side, shelf: b.shelf, floor: plain(b.floor), seg: plain(b.seg) }, vols: [b.vol], chars: 60 }, m => { text = m.text; }).catch(() => { text = ''; }), new Promise(r => setTimeout(r, 2500))]);
    if (text === undefined) continue; b.head = text || ''; const i = CARRY.list.indexOf(b), el = i >= 0 && $('bk' + i); if (el) el.textContent = b.head; saveBooksSoon();
  } } finally { headsOn = false; }
}
function goToPlace(b) { // stand in front of its shelf, looking at its place; the books stay with you
  prevPlace = { floor: st.floor, seg: st.seg, recipe: st.recipe, pose: { x: st.x, y: st.y, z: st.z, yaw: st.yaw, pitch: st.pitch } }; $('bReturn').classList.remove('hidden');
  if (pose) setPose(null); closeAll(); CARRY.cur = Math.max(0, CARRY.list.indexOf(b)); syncHeld(); teleport(b.floor, b.seg, b.side, b.r, b.vol);
  const p = bookPoint(b.side, b.shelf, b.vol, 0, 0), dy = p.y - PH.EYE_S, back = Math.max(0.72, Math.min(1.7, Math.abs(dy) * 1.0)); st.z = (b.side ? 1 : -1) * (Math.abs(p.z) - 0.03 - back); ensureSafe(); st.pitch = Math.atan2(p.y - st.y - PH.EYE_S, Math.abs(st.z - p.z) + 0.04);
  toast('Here is the place of ' + bookNo(b) + ', shelf ' + (b.shelf + 1) + '.');
}

// other numbers of shelves or books (the segment editor): every address means another book, so nothing is out any more
let booksSig = '';
function booksLayout() { const s = layoutSig(), old = booksSig; booksSig = s; if (old && old !== s && (CARRY.list.length || CELLS.size)) clearBooks(); }

// ---------- dawn: everything goes back, except what you hold ----------
function dawnBooks() {
  CELLS.clear(); MOV.clear(); NB.taken.clear(); NB.slots.clear();
  for (const b of CARRY.list) { const e = entryAt(b.floor, b.seg, b.side, true, b.r); e.out.push({ side: b.side, shelf: b.shelf, vol: b.vol }); holes(e); }
  if (handThing && handThing.from) { const f = handThing.from; objState(entryAt(f.floor, f.seg, f.side, true, f.r), { id: handThing.oid }, true).hidden = true; }
  npcBooks(true); booksChanged();
}

// ---------- keeping it all when the page is closed ----------
// Places are kept as recipes, like bookmarks: a start (the numbers of a small place, a search, a random seed, a place saved on this device)
// and the steps from there. Many books share a start, so each is written once.
const today = () => Math.floor((BabelTime.own() - 360) / 1440);   // the saved books belong to the own time, also while the world clock is on the wall
let booksT = 0, booksWait = null; const bigPlaces = [];
function savedPlace(x) { let q = bigPlaces.find(p => p.floor === x.floor && p.seg === x.seg); if (!q) bigPlaces.push(q = { floor: x.floor, seg: x.seg, r: placeRecipe(x.floor, x.seg) }); return q.r; }   // found by a text too long to keep: the place itself is saved on this device, once
function saveBooksSoon() { clearTimeout(booksT); booksT = setTimeout(saveBooks, 500); }
function saveBooks() { clearTimeout(booksT); booksT = 0; if (!booksWait) LS.set('books', booksState()); }
function booksState() {
  if (booksWait) return booksWait; const bases = [], r3 = v => Math.round(v * 1000) / 1000;
  const at = x => { if (x.r.b.big) x.r = savedPlace(x); let i = bases.findIndex(b => sameBase(b, x.r.b)); if (i < 0) i = bases.push(x.r.b) - 1; return [i, x.r.df || 0, x.r.ds || 0]; }, bk = b => [...at(b), b.side, b.shelf, b.vol].concat(b.leaf ? [b.head || '', b.leaf] : b.head ? [b.head] : []);
  const o = { v: 1, mv: 2, ls: layoutSig(), day: today(), cur: CARRY.cur, carry: CARRY.list.map(bk), loose: [], strays: [], gone: [], taken: [...NB.taken] };
  for (const e of CELLS.values()) { if (!e.r || e.r.b.big && !e.items.length && !e.strays.length && !e.out.some(g => g.gone)) continue;
    for (const it of e.items) if (it.kind === 'book' && o.loose.length < 150) o.loose.push([at(e), e.side, bk(it.book), it.p.map(r3), r3(it.ry || 0), it.up || 1].concat(it.o ? [it.o.map(v => Math.round(v * 1e4) / 1e4), it.leaf] : []));
    for (const s of e.strays) o.strays.push([at(e), e.side, s.shelf, s.vol, bk(s.book)]); for (const g of e.out) if (g.gone) o.gone.push([...at(e), e.side, g.shelf, g.vol]); }
  o.bases = bases; return o;
}
async function restoreBooks(o) { // needs the saved place and time to be set already
  if (!o || o.v !== 1 || !Array.isArray(o.bases)) return; const sig = o.ls === layoutSig(), L = G.layout, got = [], nums = new Map(); booksWait = o; let missing = 0; if (o.mv !== 2) try { o = await booksMovedOver(o); } catch (e) { logError('Could not bring your books over: ' + e.message); }
  const same = sig && o.day === today(), fits = b => b[4] < L.shelves && b[5] < L.perShelf;
  const place = async a => { // [start, floors, segments] -> { floor, seg, r }
    const b = o.bases[a[0]], R = st.recipe, num = (ax, s, k) => { const key = a[0] + '|' + ax + '|' + k; let v = nums.get(key); if (!v) nums.set(key, v = BM.sAdd(s, k)); return v; };
    let q = got[a[0]]; if (!q) q = got[a[0]] = b.k !== 'n' && sameBase(b, R.b) ? { floor: BM.sAdd(st.floor, -(R.df || 0)), seg: BM.sAdd(st.seg, -(R.ds || 0)) } : resolveBase(b); q = await q; return { floor: num('f', q.floor, a[1]), seg: num('s', q.seg, a[2]), r: { b, df: a[1], ds: a[2] } };
  };
  const book = async a => { if (!fits(a)) return null; try { const q = await place(a); return fullBook(Object.assign(q, { side: a[3], shelf: a[4], vol: a[5] }, a[6] ? { head: a[6] } : {}, a[7] ? { leaf: a[7] } : {})); } catch (e) { missing++; return null; } };
  const own = b => { const e = entryAt(b.floor, b.seg, b.side, true, b.r); if (!e.out.some(isSlot(b.shelf, b.vol))) e.out.push({ side: b.side, shelf: b.shelf, vol: b.vol }); holes(e); return e; };
  try {
    const mine = []; for (const a of o.carry || []) { const b = await book(a); if (b) { b.head = a[6]; mine.push(b); } }
    CARRY.list.push(...mine.filter(b => !CARRY.list.some(x => sameBook(x, b)))); CARRY.cur = o.cur || 0; mine.forEach(b => { [b.df, b.ds] = offsetOf(b); own(b); });
    if (same) {
      (o.taken || []).forEach(i => NB.taken.add(i));
      for (const [c, side, a, p, ry, up, os, leaf] of o.loose || []) { const b = await book(a); if (!b) continue; own(b); const q = await place(c); entryAt(q.floor, q.seg, side, true, q.r).items.push({ kind: 'book', book: b, p, ry, up, rest: true, uid: ++itemSeq, ...(Array.isArray(os) && os.length === 8 && leaf ? { o: os, leaf } : {}) }); }
      for (const [c, side, shelf, vol, a] of o.strays || []) { const b = await book(a); if (!b) continue; own(b); const q = await place(c), e = entryAt(q.floor, q.seg, side, true, q.r); e.strays.push({ shelf, vol, book: b }); holes(e); }
      for (const a of o.gone || []) { const b = await book(a); if (b) own(b).out.find(isSlot(b.shelf, b.vol)).gone = true; }
    }
  } catch (e) { logError('Could not bring back your books: ' + e.message); }
  booksWait = null; syncHeld(); npcBooks(true); if (scene3) refreshOverlays(); booksChanged();
  if (missing) toast(missing === 1 ? 'One book you had could not be found again.' : missing + ' books you had could not be found again.', 4000);
}
function clearBooks() { CARRY.list = []; handThing = null; for (const e of CELLS.values()) { e.out = []; e.strays = []; e.gaps = []; e.items = e.items.filter(it => it.kind !== 'book'); } MOV.clear(); NB.taken.clear(); NB.slots.clear(); syncHeld(); booksChanged(); }
window.addEventListener('pagehide', () => { if (booksT) saveBooks(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && booksT) saveBooks(); });
/*@dev*/
$('dBooks').onclick = () => { closeAll(); const s = sideOf(st.z), c = Math.max(0, Math.min(G.layout.perShelf - 1, slotAt((s ? G.segLen - st.x : st.x) - eff(SEGT.shelvesOf(TPL), TPL).p[0] + eff(SEGT.shelvesOf(TPL), TPL).s[0] / 2, eff(SEGT.shelvesOf(TPL), TPL).s[0]))); for (let i = 0; i < 200 && CARRY.list.length < T.maxBooks; i++) { const v = c + (i & 1 ? 1 : -1) * ((i + 1) >> 1) * 3, sh = i % G.layout.shelves; if (v >= 0 && v < G.layout.perShelf && edgeBookExists(0, 0, s, sh, v) && !slotState(0, 0, s, sh, v).gap) takeBook(bookAt(0, 0, s, sh, v)); } };   // dev: fill your arms
window.BabelBooks = { GAPS, CARRY, LOOSE, HAND, SLOT, MOV, get NB() { return NB; }, slotState, slotOf, takeBook, putAtFeet, putOnShelf, putBookBack, goToPlace, booksState, saveBooks, restoreBooks, offsetOf, nearDiff, numNear, bagList, looseDraw, clearBooks, npcBooks: f => npcBooks(f), gapsBuild, armsFree, entryAt, get T() { return T; } };   // dev and tests
/*@/dev*/
