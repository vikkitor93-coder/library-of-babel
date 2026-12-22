// =====================================================================
// the library's edges. The library is finite: below the lowest floor there is a marble ground, above the highest a
// ceiling, walls at the corridor ends, and around the last segment (only part-filled) plain walls on every side that has no
// more books. Every cell (floor, segment) that does not exist is a solid block: what you see is what stops you.
// Which cells exist: far from every edge the page knows at once (edgeFarAway); near one the worker works it out
// (edgeInfo) once per teleport. After that each test is a few multiplications, exact within 400,000 cells.
// =====================================================================
const EDGE = { nF: 0, nS: 0, info: null, oF: 0, oS: 0, req: null, ver: 0, key: '', grid: null, gR: null, any: false, shown: false, far: null, grp: null, lastBooks: null, ckey: '', prime: null, dim: null };
const EB3 = 857375; // 95^3
function edgeShift() { return typeof fallQ !== 'undefined' ? fallQ.shift || 0 : 0; }
// the top 14 digits (highest first) of the last valid Q = (95^N - 1) / P, and how many digits it has
const ETOP = {};
function edgeTop(P) {
  if (ETOP[P]) return ETOP[P]; const d = []; let r = 0, q = 0;
  for (let i = BM.N - 1; i >= 0 && d.length < 14; i--) { const c = r * 95 + 94, x = Math.floor(c / P); r = c - x * P; if (!d.length) { if (!x) continue; q = i + 1; } d.push(x); }
  return ETOP[P] = { q, d };
}
// true when every place within 500,000 floors and segments of (f, s) certainly exists. Nearly every place in the library
// passes, so an ordinary teleport never waits for the worker. It compares the largest Q in that square with the last Q.
function edgeFarAway(f, s) {
  const { q, d } = edgeTop(BM.per(G.layout)), lo = q - d.length;
  const top = [f, s].map((v, ax) => {
    const kl = (lo - ax + 1) >> 1, n = ((q - 1 - ax) >> 1) - kl + 1; let p = 0;
    for (let k = v.d.length - 1; k >= kl; k--) p = p * 95 + v.d[k];
    let m = 2 * p + 3; if (m >= Math.pow(95, n)) return null;   // code = 2 |v| (or 2 |v| - 1); + 3 covers the 500,000 and the cut-off digits
    const out = []; for (let j = 0; j < n; j++) { out.push(m % 95); m = Math.floor(m / 95); } return { kl, out };
  });
  if (!top[0] || !top[1]) return false;
  for (let i = q - 1, j = 0; j < d.length; i--, j++) { const a = top[i & 1], x = a.out[(i >> 1) - a.kl]; if (x !== d[j]) return x < d[j]; }
  return false;
}
// the last book of the library: r = (95^N - 1) mod (books per segment)
function edgeLastBook() {
  const L = G.layout, P = BM.per(L); let r = 1, b = 95 % P, e = BM.N; while (e > 0) { if (e & 1) r = r * b % P; b = b * b % P; e = Math.floor(e / 2); }
  r = (r - 1 + P) % P; return { r, vol: r % L.perShelf, shelf: Math.floor(r / L.perShelf) % L.shelves, side: Math.floor(r / (L.perShelf * L.shelves)) };
}
// a job that already worked out the edges of a place it returns hands them over, so arriving there is instant
function edgePrime(f, s, info) { if (info) EDGE.prime = { f, s, info }; }
// find out where the library ends around the place we are at; keep = use the old answer until the new one comes (a long walk)
function edgeRequest(keep) {
  const r = { oF: 0, oS: 0 }, done = info => { EDGE.info = info; EDGE.oF = r.oF; EDGE.oS = r.oS; EDGE.req = null; EDGE.ver++; EDGE.key = ''; if (typeof NPC !== 'undefined') NPC.dirty = true; edgeComeIn(); };
  if (!keep) { EDGE.info = null; EDGE.oF = EDGE.oS = 0; EDGE.key = ''; EDGE.any = false; EDGE.ckey = ''; }
  const p = EDGE.prime; EDGE.prime = null;
  if (p && p.f === st.floor && p.s === st.seg) { done(p.info); return; }
  if (edgeFarAway(st.floor, st.seg)) { done({ all: true }); return; }
  EDGE.req = r; if (!worker) return;
  call('edgeInfo', { f: plain(st.floor), s: plain(st.seg) }).then(m => { if (EDGE.req === r) done(m.info); }).catch(e => {
    if (EDGE.req !== r) return; EDGE.req = null; if (!e.cancelled) logError('Could not work out the library edges here: ' + e.message);
    setTimeout(() => { if (!EDGE.info && !EDGE.req) edgeRequest(false); }, e.cancelled ? 100 : 1500); });
}
// called by setPlace: a step of (df, ds) keeps the answer; anything else (teleport, wake, load) asks again
function edgeMoved(step) {
  if (step) { EDGE.nF += step[0]; EDGE.nS += step[1]; }       // running numbers of floor and segment, never set back: the far pass groups floors by them
  if (step && (EDGE.info || EDGE.req)) {
    EDGE.key = ''; EDGE.oF += step[0]; EDGE.oS += step[1]; if (EDGE.req) { EDGE.req.oF += step[0]; EDGE.req.oS += step[1]; }
    if (EDGE.info && !EDGE.req && (Math.abs(EDGE.oF) > 150000 || Math.abs(EDGE.oS) > 150000)) edgeRequest(true);
    return;
  }
  pl.dead = null; edgeRequest(false);
}
const edgeReady = () => !!EDGE.info;
// the place we are at does not exist (saved before the library had edges, or the dev camera was left outside): the nearest one that does
function edgeComeIn() {
  if (st.fly || EDGE.coming || !EDGE.info || edgeStat(0, 0) > 0) return;
  if (edgeShift()) { const k = fallQ.shift; fallQ.shift = 0; setFallOffset(0); stepPlace(k, 0); }
  const f = st.floor, s = st.seg; EDGE.coming = true;
  call('goto', { f: plain(f), s: plain(s), side: sideOf(st.z) }).then(r => {
    EDGE.coming = false; if (st.floor !== f || st.seg !== s) return; const nf = BM.sNorm(r.f), ns = BM.sNorm(r.s);
    edgePrime(nf, ns, r.edge); setPlace(nf, ns, placeRecipe(nf, ns)); const w = walkwaySpot(); st.x = w.x; st.z = w.z; st.y = 0.03; ensureSafe();
    toast('That place is outside the library. You are at the nearest place inside.', 5000);
  }).catch(e => { EDGE.coming = false; if (!e.cancelled) logError('Could not bring you back inside the library: ' + e.message); });
}
function codeLow(ax, d) { // [carry, low 3 digits] of the zigzag code of (place + d) on one axis
  const E = EDGE.info, sm = ax ? E.sSmall : E.fSmall;
  let c; if (sm != null) { const v = sm + d; c = v >= 0 ? 2 * v : -2 * v - 1; } else c = (ax ? E.ls : E.lf) + 2 * d * (ax ? E.sgS : E.sgF);
  const k = Math.floor(c / EB3); return [k, c - k * EB3];
}
// 0: no such place (past an edge), 1: a place, 2: the very last segment (part-filled). dF, dS: from the answer's place.
function edgeStatAbs(dF, dS) {
  if (!EDGE.info || EDGE.info.all) return 1;
  const [kf, lf] = codeLow(0, dF), [ks, ls] = codeLow(1, dS);
  if (kf < -1 || kf > 1 || ks < -1 || ks > 1) return 1; // too far from here to say (never near the player)
  const h = EDGE.info.hi[(kf + 1) * 3 + ks + 1]; if (h == null) return 0; if (h < 0) return 1; if (h > 0) return 0;
  const Q = lf % 95 + (ls % 95) * 95 + (Math.floor(lf / 95) % 95) * 9025 + (Math.floor(ls / 95) % 95) * 857375 + Math.floor(lf / 9025) * 81450625 + Math.floor(ls / 9025) * 7737809375;
  return Q < EDGE.info.Mlow ? 1 : Q === EDGE.info.Mlow ? 2 : 0;
}
const edgeStat = (fi, si) => edgeStatAbs(EDGE.oF + edgeShift() + fi, EDGE.oS + si);   // from where the player really is (falls included)
const edgeStatA = (fi, si) => edgeStatAbs(EDGE.oF + fi, EDGE.oS + si);                // from the anchor floor (people)
// how many books a shelf really holds: all its places, except in the last segment (and none past the end)
function edgeBooksOn(v, side, shelf) {
  const L = G.layout; if (v === 1) return L.perShelf; if (!v) return 0;
  return Math.max(0, Math.min(L.perShelf, EDGE.info.rmax - (side * L.shelves + shelf) * L.perShelf + 1));
}
function edgeBookExists(fi, si, side, shelf, slot) { return slot < edgeBooksOn(edgeStat(fi, si), side, shelf); }
function edgeShelfCount(c) { // the same for any shelf near the player, by its floor and segment
  if (!EDGE.info || EDGE.info.all) return G.layout.perShelf;
  const df = BM.sDiff(c.floor, st.floor), ds = BM.sDiff(c.seg, st.seg); if (!isFinite(df) || !isFinite(ds)) return G.layout.perShelf;
  return edgeBooksOn(edgeStatAbs(EDGE.oF + df, EDGE.oS + ds), c.side, c.shelf);
}
// how far the library goes along one axis from here (last cell inside), or Infinity when further than we can tell
function edgeScan(df, ds, bF, bS) {
  if (!EDGE.info || EDGE.info.all) return Infinity;
  const f0 = EDGE.oF + edgeShift() + (bF || 0), s0 = EDGE.oS + (bS || 0), at = k => edgeStatAbs(f0 + df * k, s0 + ds * k) > 0;
  if (!at(0)) return -1;
  let k = 1; for (; k <= 64; k++) if (!at(k)) return k - 1;
  let lo = 64, hi = 0; for (k = 128; k <= 131072; k *= 2) { if (!at(k)) { hi = k; break; } lo = k; }
  if (!hi) return Infinity;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (at(m)) lo = m; else hi = m; }
  return lo;
}
// the far view draws the edges as flat planes past the real cells. Near the very end of the library the edge is a
// staircase; the planes use the furthest of a few samples (beside and beyond the real cells), which the real cells correct.
function edgeFar(SR, FR) {
  const so = [0, SR + 1, -SR - 1], fo = [0, FR + 1, -FR - 1], mx = (a) => a.reduce((x, y) => Math.max(x, y), -1);
  const fHi = mx(so.map(s => edgeScan(1, 0, 0, s))), fLo = mx(so.map(s => edgeScan(-1, 0, 0, s))), sHi = mx(fo.map(f => edgeScan(0, 1, f, 0))), sLo = mx(fo.map(f => edgeScan(0, -1, f, 0)));
  return { fLo: -fLo, fHi, sLo: -sLo, sHi };
}
// ---------- each frame: when the cells around us change, hide the ones that do not exist and build the stone ----------
const EZ = typeof THREE !== 'undefined' ? new THREE.Matrix4().makeScale(0, 0, 0) : null;
function edgeTick() {
  if (!scene3 || !lib) return;
  const { SR, FR } = radii(), sh = edgeShift();
  const key = EDGE.ver + '|' + (EDGE.info ? 1 : 0) + '|' + (EDGE.oF + sh) + '|' + EDGE.oS + '|' + SR + '|' + FR + '|' + lib.uuid + '|' + G.segLen + '|' + G.floorH;
  if (key === EDGE.key) return; EDGE.key = key;
  const R = { SR: SR + 1, FR: FR + 1 }, W = 2 * R.SR + 1, grid = new Uint8Array(W * (2 * R.FR + 1)).fill(1); let any = false;
  if (EDGE.info && !EDGE.info.all) for (let fi = -R.FR; fi <= R.FR; fi++) for (let si = -R.SR; si <= R.SR; si++) { const v = edgeStat(fi, si); grid[(fi + R.FR) * W + si + R.SR] = v; if (v !== 1) any = true; }
  EDGE.grid = grid; EDGE.gR = R; EDGE.any = any;
  let ck = ''; if (any) for (let fi = -2; fi <= 2; fi++) for (let si = -2; si <= 2; si++) ck += edgeAt(fi, si); EDGE.ckey = ck; // what the solid stone around the player depends on
  EDGE.far = EDGE.info && !EDGE.info.all ? edgeFar(SR, FR) : null;
  if (any || EDGE.shown) { edgeMask(); edgeMeshes(); EDGE.shown = any; }
}
function edgeAt(fi, si) { const R = EDGE.gR; if (!EDGE.key || !R || Math.abs(fi) > R.FR || Math.abs(si) > R.SR) return edgeStat(fi, si); return EDGE.grid[(fi + R.FR) * (2 * R.SR + 1) + si + R.SR]; }
// instances of cells that do not exist are hidden (and the full shelves of the last segment: it gets its own, part-filled)
function edgeMask() {
  for (const m of lib.children) {
    if (!m.isInstancedMesh || m.userData.lastBooks || m.userData.rep) continue; const list = m.userData.cells || lib.userData.cells, ud = m.userData;
    for (let i = 0; i < list.length; i++) {
      const c = list[i], v = edgeAt(c.fi, c.si), M = v === 0 || (v === 2 && ud.books) || !cellShown(m, c) ? EZ : c.M;
      const h = hiddenInst.find(x => x[0] === m && x[1] === i); if (h) { h[2] = M.clone(); continue; }   // something the player moved: stays hidden, comes back right
      m.setMatrixAt(i, M);
    }
    m.instanceMatrix.needsUpdate = true;
  }
}
// sizes the stone has to respect: how deep the rooms go (ZF), the back of the gallery wall (WB), and how far the rooms
// reach past the segment's own ends (lo, hi: the stairwell sticks out 1.1 m on its left)
function edgeDims() {
  if (EDGE.dim && EDGE.dim.lib === lib.uuid) return EDGE.dim;
  let ZF = wallZ() + 1, lo = 0, hi = 0; const W = wallZ();
  TPL.objects.forEach(o => { const b = aabbLocal(o, TPL); ZF = Math.max(ZF, Math.abs(b[2]), Math.abs(b[5])); if (b[2] < -W - 0.3) { lo = Math.max(lo, -b[0]); hi = Math.max(hi, b[3] - G.segLen); } });
  return EDGE.dim = { lib: lib.uuid, ZF: ZF + 0.4, WB: W + 0.2, lo: Math.min(lo, G.segLen * 0.45), hi: Math.min(hi, G.segLen * 0.45) };
}
// how far the rooms of an existing cell reach into the next cell, dir -1 (lower segments) or 1 (the right gallery is turned round)
function edgeReach(D, side, dir) { return (dir < 0) === (side === 0) ? D.lo : D.hi; }
// the stone of one missing cell: [x0, y0, z0, x1, y1, z1] in the anchor frame. Three parts: across the chasm and both
// walkways, and behind each gallery wall, where it leaves room for a stairwell that sticks out of an existing neighbour.
function edgeBlock(D, fi, si, top) {
  const L = G.segLen, H = G.floorH, x0 = si * L, x1 = x0 + L, y0 = fi * H - 0.3, y1 = (fi + 1) * H, has = (f, s) => edgeAt(f, s) !== 0, out = [];
  out.push([x0, y0, -D.WB, x1, has(fi + 1, si) ? y1 - top : y1 - 0.3, D.WB]);
  for (let side = 0; side < 2; side++) {
    const a = has(fi, si - 1) ? edgeReach(D, side, 1) : 0, b = has(fi, si + 1) ? edgeReach(D, side, -1) : 0;
    const up = has(fi + 1, si) || (has(fi + 1, si - 1) && edgeReach(D, side, 1) > 0) || (has(fi + 1, si + 1) && edgeReach(D, side, -1) > 0);
    out.push([x0 + a, y0, side ? D.WB : -D.ZF, x1 - b, up ? y1 - top : y1 - 0.3, side ? D.ZF : -D.WB]);
  }
  return out;
}
function edgeBlocks(R, top) { // the stone of every missing cell that touches an existing one
  const D = edgeDims(), out = [];
  for (let fi = -R.FR; fi <= R.FR; fi++) for (let si = -R.SR; si <= R.SR; si++) {
    if (edgeAt(fi, si) !== 0) continue; let near = false;
    for (let a = -1; a <= 1 && !near; a++) for (let b = -1; b <= 1; b++) if (edgeAt(fi + a, si + b) !== 0) { near = true; break; }
    if (near) out.push(...edgeBlock(D, fi, si, top));
  }
  return out;
}
// The far pass draws the ground, the top and the end walls (world-far.js). Out there these solids show only where the edge is a staircase, around the
// very last segment; everywhere else they only write depth, so that nothing beyond them shows through. They look the same: white marble underfoot, elsewhere flat pale paint, softly and
// evenly lit. Behind the gallery walls the far pass draws nothing, so there their floors and ceilings always show (the bottom and the top of the stairwells), in the light of the room.
const EMAT = {}, EGI = { ground: 125, wall: 95, ceil: 89 };   // that light, stored like the baked one: 255 * sqrt(light / 6)
function edgeMat(kind) {
  if (EMAT[kind]) return EMAT[kind];
  if (kind === 'unseen') return EMAT.unseen = new THREE.MeshBasicMaterial({ colorWrite: false });
  if (kind === 'ground') return EMAT.ground = lkFinish(new THREE.MeshStandardMaterial({ color: '#f2f2f1', roughness: 0.25, metalness: 0 }), 'marble');
  return EMAT.wall = EMAT.ceil = new THREE.MeshStandardMaterial({ color: '#e7e7e6', roughness: 0.95, metalness: 0 });
}
// true when the edges near us are plain planes (one lowest or highest floor, one first or last segment)
function edgePlain() { const E = EDGE.far, R = EDGE.gR; if (!E || SAFE.on) return false; for (let f = -R.FR; f <= R.FR; f++) for (let s = -R.SR; s <= R.SR; s++) if ((edgeAt(f, s) === 1) !== (f >= E.fLo && f <= E.fHi && s >= E.sLo && s <= E.sHi)) return false; return true; }
function edgeMeshes() {
  if (EDGE.grp) { scene.remove(EDGE.grp); EDGE.grp.children.forEach(m => m.geometry.dispose()); EDGE.grp = null; }
  if (EDGE.lastBooks) { EDGE.lastBooks.forEach(m => { lib.remove(m); m.geometry.dispose(); }); EDGE.lastBooks = null; }
  if (!EDGE.any) return;
  let room = false; const F = {}, quad = (kind, a, b, c, d, n) => { const k = room ? 'room ' + kind : kind, f = F[k] = F[k] || { kind, room, p: [], n: [] }; for (const v of [a, b, c, a, c, d]) { f.p.push(v[0], v[1], v[2]); f.n.push(n[0], n[1], n[2]); } };
  for (const [x0, y0, z0, x1, y1, z1] of edgeBlocks(EDGE.gR, 0.012)) {   // 12 mm under the walkway level, so it never flickers with the floor edge
    room = z0 > 0 || z1 < 0;                                                                 // a part behind one of the gallery walls
    quad('ground', [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]);
    quad('ceil', [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
    quad('wall', [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]);
    quad('wall', [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
    quad('wall', [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
    quad('wall', [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]);
  }
  const grp = new THREE.Group(), plainE = EDGE.plain = edgePlain(); grp.userData.edges = true;
  for (const f of Object.values(F)) {
    if (plainE && f.room && f.kind === 'wall') continue;    // the rooms have walls of their own
    const g = new THREE.BufferGeometry(), c = f.p.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(f.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(f.n, 3));
    if (!f.room) { const a = new Uint8Array(c * 4); for (let i = 0; i < c; i++) a[i * 4] = EGI[f.kind]; g.setAttribute('gi', new THREE.BufferAttribute(a, 4, true)); }
    const un = plainE && !f.room, m = new THREE.Mesh(g, edgeMat(un ? 'unseen' : f.kind)); if (un) m.renderOrder = -8; m.frustumCulled = false; m.userData.edge = f.kind; grp.add(m);   // -8: right after the far pass (world-far.js)
  }
  scene.add(grp); EDGE.grp = grp;
  edgeLastBooks();
}
// the last segment: books only up to the very last one; the rest of its shelves are empty (one mesh per gallery side). Next to the player the
// shelf shader knows the empty places (look.js, lkGaps) and shows them from inside; further off the rows simply stop there
function edgeLastBooks() {
  const src = lib.children.find(m => m.userData.books); if (!src) return;
  const sh = SEGT.shelvesOf(TPL), e = eff(sh, TPL), L = G.layout, n = L.shelves, per = L.perShelf, pitch = sh.params.pitch || 0.457, H = n * pitch, W = e.s[0], D = e.s[2], om = objMatrix(sh, TPL);
  EDGE.lastBooks = [];
  for (const c of lib.userData.cells) {
    if (edgeAt(c.fi, c.si) !== 2) continue; const parts = [], real = !SAFE.on && realCell(c);
    for (let shelf = 0; shelf < n; shelf++) {
      const cnt = edgeBooksOn(2, c.side, shelf), fr = real ? 1 : cnt < per ? (slotU(cnt - 1, W) + SHELFQ(W).q / 2) / W : 1; if (!cnt && !real) continue;
      const g = new THREE.PlaneGeometry(W * fr, pitch), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * per * fr / 80, uv.getY(i));
      g.translate(-W / 2 + W * fr / 2, H / 2 - (shelf + 0.5) * pitch, D / 2 - 0.07); parts.push(g);
    }
    if (!parts.length) continue;
    const m = new THREE.InstancedMesh(merge(parts).applyMatrix4(om), src.material, 1); m.setMatrixAt(0, c.M); m.instanceMatrix.needsUpdate = true; m.frustumCulled = false;
    m.userData = { obj: sh, books: true, om, cells: [c], lastBooks: true }; lib.add(m); EDGE.lastBooks.push(m);
  }
}
// solid boxes for walking: the stone of every missing cell of the 3 x 3 around the player
function edgeSolids() { return EDGE.any ? edgeBlocks({ SR: 1, FR: 1 }, 0) : []; }
// is the dev's free camera outside the library?
function edgeOutside() { return edgeAt(Math.floor(st.y / G.floorH + 0.0001), Math.floor(st.x / G.segLen)) === 0; }
