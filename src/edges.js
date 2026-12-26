// =====================================================================
// the library's edges. The library is finite: below the lowest floor there is a marble ground, above the highest a
// ceiling, and walls at the corridor ends. Every cell (floor, segment) that does not exist is a solid block: what you see is what stops you.
// The books run out part of the way along the last floor. Nothing is closed off there: that floor simply goes on with empty shelves (answer 3).
// Which cells exist: far from every edge the page knows at once (edgeFarAway); near one the worker works it out
// (edgeInfo) once per teleport. After that each test is a few additions, exact within 400,000 cells.
// =====================================================================
const EDGE = { nF: 0, nS: 0, info: null, oF: 0, oS: 0, req: null, ver: 0, key: '', grid: null, gR: null, any: false, shown: false, far: null, grp: null, em: null, ckey: '', prime: null, dim: null, place: 0, safe: false };
function edgeShift() { return typeof fallQ !== 'undefined' ? fallQ.shift || 0 : 0; }
// true when every place within 500,000 floors and segments of (f, s) certainly exists. Nearly every place in the library passes, so an
// ordinary teleport never waits for the worker. It looks at the top digits only: a code is 2 |v| or 2 |v| - 1, the numbers above digit m
// count the blocks of the arrangement (math.js), and 2 blocks of room are far more than 500,000 places
function edgeFarAway(f, s) { const H = BM.shape(G.layout); return 2 * BM.topNum(f.d, H.m) + 3 < H.F0 && 2 * BM.topNum(s.d, H.m) + 3 < H.w0; }
// the last book of the library: r = (95^N - 1) mod (books per segment)
function edgeLastBook() {
  const L = G.layout, P = BM.per(L); let r = 1, b = 95 % P, e = BM.N; while (e > 0) { if (e & 1) r = r * b % P; b = b * b % P; e = Math.floor(e / 2); }
  r = (r - 1 + P) % P; return { r, vol: r % L.perShelf, shelf: Math.floor(r / L.perShelf) % L.shelves, side: Math.floor(r / (L.perShelf * L.shelves)) };
}
// a job that already worked out the edges of a place it returns hands them over, so arriving there is instant
function edgePrime(f, s, info) { if (info) EDGE.prime = { f, s, info }; }
// find out where the library ends around the place we are at; keep = use the old answer until the new one comes (a long walk)
function edgeRequest(keep) {
  const r = { oF: 0, oS: 0 }, done = info => { EDGE.info = info; EDGE.oF = r.oF; EDGE.oS = r.oS; EDGE.req = null; EDGE.ver++; EDGE.key = ''; if (typeof NPC !== 'undefined') NPC.dirty = true; edgeComeIn(); if (EDGE.safe) { EDGE.safe = false; ensureSafe(); } };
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
  if (step) { EDGE.nF += step[0]; EDGE.nS += step[1]; }       // running numbers of floor and segment, never set back: the time to the bottom is counted with them (fall-fast.js)
  if (step && (EDGE.info || EDGE.req)) {
    EDGE.key = ''; EDGE.oF += step[0]; EDGE.oS += step[1]; if (EDGE.req) { EDGE.req.oF += step[0]; EDGE.req.oS += step[1]; }
    if (EDGE.info && !EDGE.req && (Math.abs(EDGE.oF) > 150000 || Math.abs(EDGE.oS) > 150000)) edgeRequest(true);
    return;
  }
  if (!step) EDGE.place++;                                     // counts the jumps from place to place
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
// 0: no such place (past an edge), 1: a place, 2: the very last segment (part-filled), 3: a gallery after the last book: it is there, but its shelves are empty.
// The empty ones go on for 50,000 segments (3,200 km, far out of sight from the last book); beyond that the last floor is closed off. dF, dS: from the answer's place.
const EMPTY_SEGS = 50000;
function edgeStatAbs(dF, dS) {
  const E = EDGE.info; if (!E || E.all) return 1;
  const f = E.fSmall != null ? -Infinity : E.rF + 2 * dF * E.sgF, step = E.sSmall != null ? null : 2 * dS * E.sgS, s = step == null ? -Infinity : E.rS + step;
  if (f > 0 || s > 0) return 0; if (f < 0) return 1; const l = step == null ? -Infinity : E.rL + step; return l < 0 ? 1 : l === 0 ? 2 : l <= 2 * EMPTY_SEGS ? 3 : 0;   // a full floor; the last floor, where the books end earlier
}
// Where the books end, for the shaders, counted from the anchor floor and segment in the direction sgF, sgS: k: the last floor, b: its first segment without any book,
// last: floor and segment of the last book (null on the side where a full segment comes last). null = nowhere near
function edgeEmpties() {
  const E = EDGE.info; if (!E || E.all || E.fSmall != null || E.sSmall != null) return null;
  const f = E.rF + 2 * EDGE.oF * E.sgF, l = E.rL + 2 * EDGE.oS * E.sgS; if (!isFinite(f) || !isFinite(l) || f % 2 || l > 2 * EMPTY_SEGS + 1000 || Math.abs(l) > 4e5) return null;
  return { sgF: E.sgF, sgS: E.sgS, k: -f / 2, b: Math.ceil((1 - l) / 2), last: l % 2 ? null : [-f / 2 * E.sgF, -l / 2 * E.sgS] };
}
function edgeUniforms() {
  const q = edgeEmpties(), U = LK.U; EDGE.em = q; U.uEmD.value.set(0, 0, q ? 1 : 0, edgeShift()); if (!q) { U.uLast.value.w = 0; return; }
  U.uEmA.value.set(q.b, q.k, q.sgS, q.sgF); U.uLast.value.set(q.last ? q.last[0] : 0, q.last ? q.last[1] : 0, EDGE.info.rmax, q.last ? 1 : 0);
}
const edgeStat = (fi, si) => edgeStatAbs(EDGE.oF + edgeShift() + fi, EDGE.oS + si);   // from where the player really is (falls included)
const edgeStatA = (fi, si) => edgeStatAbs(EDGE.oF + fi, EDGE.oS + si);                // from the anchor floor (people)
// The lowest floor, wherever it is: a place with only the ground under it. Its walkway lies level with the ground of the chasm, so it has no railing: none drawn, near
// (edgeMask, repTick) or far (the far shaders, farTick), nothing to bump into, climb, catch (physics.js) or lean on (npc.js). You walk from the gallery onto the ground
const edgeLow = (fi, si) => !!EDGE.info && !EDGE.info.all && edgeAt(fi, si) !== 0 && edgeAt(fi - 1, si) === 0;
const edgeLowA = (fi, si) => !!EDGE.info && !EDGE.info.all && edgeStatA(fi, si) !== 0 && edgeStatA(fi - 1, si) === 0;
// how many books a shelf really holds: all its places, except in the last segment (and none after it or past an edge)
function edgeBooksOn(v, side, shelf) {
  const L = G.layout; if (v === 1) return L.perShelf; if (v !== 2) return 0;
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
  // the last floor, which is the lowest one, is closed off long after its last book (EMPTY_SEGS): there the lowest floor is the one above it. [segment, direction] where that begins
  let step = null; const row = isFinite(fLo) ? so.find(s => edgeStat(-fLo, s) > 0) : null; if (row != null) { const a = edgeScan(0, 1, -fLo, row), b = edgeScan(0, -1, -fLo, row); if (Math.min(a, b) < Infinity) step = a < b ? [row + a + 1, 1] : [row - b, -1]; }
  return { fLo: -fLo, fHi, sLo: -sLo, sHi, step };
}
// ---------- each frame: when the cells around us change, hide the ones that do not exist and build the stone ----------
const EZ = typeof THREE !== 'undefined' ? new THREE.Matrix4().makeScale(0, 0, 0) : null;
function edgeTick() {
  if (!scene3 || !lib) return;
  const { SR, FR } = radii(), sh = edgeShift();
  const key = EDGE.ver + '|' + (EDGE.info ? 1 : 0) + '|' + (EDGE.oF + sh) + '|' + EDGE.oS + '|' + SR + '|' + FR + '|' + lib.uuid + '|' + G.segLen + '|' + G.floorH + (FAR.U ? '' : '|');
  if (key === EDGE.key) return; EDGE.key = key;
  const R = { SR: SR + 1, FR: FR + 1 }, W = 2 * R.SR + 1, grid = new Uint8Array(W * (2 * R.FR + 1)).fill(1); let any = false;
  if (EDGE.info && !EDGE.info.all) for (let fi = -R.FR; fi <= R.FR; fi++) for (let si = -R.SR; si <= R.SR; si++) { const v = edgeStat(fi, si); grid[(fi + R.FR) * W + si + R.SR] = v; if (v !== 1) any = true; }
  EDGE.grid = grid; EDGE.gR = R; EDGE.any = any;
  let ck = ''; if (any) for (let fi = -2; fi <= 2; fi++) for (let si = -2; si <= 2; si++) ck += edgeAt(fi, si); EDGE.ckey = ck; // what the solid stone around the player depends on
  EDGE.far = EDGE.info && !EDGE.info.all ? edgeFar(SR, FR) : null; edgeUniforms();
  if (any || EDGE.shown) { edgeMask(); edgeMeshes(); EDGE.shown = any; }
}
function edgeAt(fi, si) { const R = EDGE.gR; if (!EDGE.key || !R || Math.abs(fi) > R.FR || Math.abs(si) > R.SR) return edgeStat(fi, si); return EDGE.grid[(fi + R.FR) * (2 * R.SR + 1) + si + R.SR]; }
// instances of cells that do not exist are hidden (which shelves are empty is the business of the shelf shader)
function edgeMask() {
  for (const m of lib.children) {
    if (!m.isInstancedMesh || m.userData.rep) continue; const list = m.userData.cells || lib.userData.cells;
    for (let i = 0; i < list.length; i++) {
      const c = list[i], M = edgeAt(c.fi, c.si) === 0 || !cellShown(m, c) || (m.userData.railing && edgeLow(c.fi, c.si)) ? EZ : c.M;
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
function edgeBlocks(R, top, cells) { // the stone of every missing cell that touches an existing one. cells: with the floor and segment of that cell at the end of each
  const D = edgeDims(), out = [];
  for (let fi = -R.FR; fi <= R.FR; fi++) for (let si = -R.SR; si <= R.SR; si++) {
    if (edgeAt(fi, si) !== 0) continue; let near = false;
    for (let a = -1; a <= 1 && !near; a++) for (let b = -1; b <= 1; b++) if (edgeAt(fi + a, si + b) !== 0) { near = true; break; }
    if (near) out.push(...edgeBlock(D, fi, si, top).map(b => cells ? b.concat(fi, si) : b));
  }
  return out;
}
// The far pass draws the ground, the top and the end walls (world-far.js). These solids only write depth, so that nothing beyond them shows through; should an
// edge near you ever not be one straight line, they show, and look the same: white marble underfoot, elsewhere pale stone without joints, softly and evenly lit. Behind the gallery walls the far pass draws nothing, so there their floors and ceilings always show (the bottom and the top of the stairwells), in the light of the room.
// The ends of the galleries are real walls near you, wherever a cell stands beside one that does not exist: 'end' (world-far.js, FAR_END), and so are the ceilings of the galleries on the topmost floor. What reaches past
// the end of the library behind them (the last stairwell, by 1.1 m to the side and up to 0.3 m over the ceiling) is never seen from the walkway or the chasm. The solids that only write depth come too late for that: the building is drawn before them.
const EMAT = {}, EGI = { ground: 125, wall: 95, ceil: 89 };   // that light, stored like the baked one: 255 * sqrt(light / 6)
function edgeMat(kind) {
  if (EMAT[kind]) return EMAT[kind];
  if (kind === 'unseen') return EMAT.unseen = new THREE.MeshBasicMaterial({ colorWrite: false });
  if (kind === 'end') return FAR.U ? EMAT.end = farEndMat() : edgeMat('wall');
  if (kind === 'ground') return EMAT.ground = lkFinish(new THREE.MeshStandardMaterial({ color: '#f2f2f1', roughness: 0.25, metalness: 0 }), 'marble');
  return EMAT.wall = EMAT.ceil = new THREE.MeshStandardMaterial({ color: '#e7e7e6', roughness: 0.95, metalness: 0 });
}
// true when the edges near us are plain planes (one lowest or highest floor, one first or last segment)
function edgePlain() { const E = EDGE.far, R = EDGE.gR; if (!E || SAFE.on) return false; for (let f = -R.FR; f <= R.FR; f++) for (let s = -R.SR; s <= R.SR; s++) if ((edgeAt(f, s) !== 0) !== (f >= E.fLo && f <= E.fHi && s >= E.sLo && s <= E.sHi)) return false; return true; }
// the stone over and under the rooms behind the walls shows only where these rooms are built. Across the chasm the far pass draws what you see of them, and the stone (it gets no light there) would be black in the doorways
function edgeRooms() { if (EDGE.grp) for (const m of EDGE.grp.children) if (m.userData.side != null) m.visible = SAFE.on || !EDGE.plain || (!ROOM.out && m.userData.side === (ROOM.side < 0 ? 0 : ROOM.side)); }
function edgeMeshes() {
  if (EDGE.grp) { scene.remove(EDGE.grp); EDGE.grp.children.forEach(m => m.geometry.dispose()); EDGE.grp = null; }
  if (!EDGE.any) return;
  let room = false, side = 0; const F = {}, quad = (kind, a, b, c, d, n) => { const k = room ? 'room ' + kind + side : kind, f = F[k] = F[k] || { kind, room, side, p: [], n: [] }; for (const v of [a, b, c, a, c, d]) { f.p.push(v[0], v[1], v[2]); f.n.push(n[0], n[1], n[2]); } };
  for (const [x0, y0, z0, x1, y1, z1, fi, si] of edgeBlocks(EDGE.gR, 0.012, true)) {   // 12 mm under the walkway level, so it never flickers with the floor edge
    room = z0 > 0 || z1 < 0; side = z0 > 0 ? 1 : 0; if (room && !SAFE.on && (y1 < -(REAL.FR + 0.5) * G.floorH || y0 > (REAL.FR + 1.5) * G.floorH)) continue;   // over and under rooms that are not built
                                                                   // a part behind one of the gallery walls
    quad('ground', [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]);
    const ceil = (kind, a, b) => quad(kind, [x0, y0, a], [x1, y0, a], [x1, y0, b], [x0, y0, b], [0, -1, 0]), RZ = railZ();
    if (room || edgeAt(fi - 1, si) === 0) ceil('ceil', z0, z1); else { ceil('ceil', -RZ, RZ); ceil('end', z0, -RZ); ceil('end', RZ, z1); }      // over the topmost floor: the top of the chasm, and the ceilings of both galleries
    const g0 = Math.max(y0, edgeAt(fi - 1, si + 1) === 0 ? fi * G.floorH : y0), g1 = Math.max(y0, edgeAt(fi - 1, si - 1) === 0 ? fi * G.floorH : y0);      // beside the lowest floor it stands on the ground, not in it
    quad(!room && edgeAt(fi, si + 1) !== 0 ? 'end' : 'wall', [x1, g0, z1], [x1, g0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]);
    quad(!room && edgeAt(fi, si - 1) !== 0 ? 'end' : 'wall', [x0, g1, z0], [x0, g1, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
    quad('wall', [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
    quad('wall', [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]);
  }
  if (!Object.keys(F).length) return;                       // nothing missing near by (around the last book the galleries go on)
  const grp = new THREE.Group(), plainE = EDGE.plain = edgePlain(); grp.userData.edges = true;
  for (const f of Object.values(F)) {
    if (plainE && f.room && f.kind === 'wall') continue;    // the rooms have walls of their own
    const g = new THREE.BufferGeometry(), c = f.p.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(f.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(f.n, 3));
    if (!f.room) { const a = new Uint8Array(c * 4); for (let i = 0; i < c; i++) a[i * 4] = EGI[f.kind] || EGI.wall; g.setAttribute('gi', new THREE.BufferAttribute(a, 4, true)); }
    const end = f.kind === 'end' && !SAFE.on, un = plainE && !f.room && !end, m = new THREE.Mesh(g, edgeMat(un ? 'unseen' : f.kind === 'end' && !end ? 'wall' : f.kind)); if (un) m.renderOrder = -8; if (end) m.renderOrder = -31; m.frustumCulled = false; m.userData.edge = f.kind; if (f.room) m.userData.side = f.side; grp.add(m);   // -8: right after the far pass (world-far.js)
  }
  scene.add(grp); EDGE.grp = grp; edgeRooms();
}
// solid boxes for walking: the stone of every missing cell of the 3 x 3 around the player
function edgeSolids() { return EDGE.any ? edgeBlocks({ SR: 1, FR: 1 }, 0) : []; }
// is the dev's free camera outside the library?
function edgeOutside() { return edgeAt(Math.floor(st.y / G.floorH + 0.0001), Math.floor(st.x / G.segLen)) === 0; }
/*@dev*/
// dev: a walk to each of the eight ends in turn (four corners, four sides): towards the wall and along it, looking about. A touch or a key ends it
EDGE.tourMs = 6000; EDGE.tour = async seen => {
  const E = [['top', 'low', 'Top left corner'], ['top', 'mid', 'Top'], ['top', 'high', 'Top right corner'], ['mid', 'high', 'Right end'], ['bottom', 'high', 'Bottom right corner'], ['bottom', 'mid', 'Bottom'], ['bottom', 'low', 'Bottom left corner'], ['mid', 'low', 'Left end']], id = EDGE.touring = Date.now(), side = sideOf(st.z), stop = () => { if (EDGE.touring === id) EDGE.touring = 0; };
  for (const [k, [row, col, name]] of E.entries()) {
    if (EDGE.touring !== id) return; await quickGo(row, col, side); for (let i = 0; i < 100 && (EDGE.req || !EDGE.info); i++) await new Promise(r => setTimeout(r, 50)); if (EDGE.touring !== id) return; edgeTick(); if (seen) seen(name); toast((k + 1) + ' of 8: ' + name, EDGE.tourMs);
    if (!k) setTimeout(() => { addEventListener('pointerdown', stop, { once: true, capture: true }); addEventListener('keydown', stop, { once: true, capture: true }); }, 300);
    const sg = side ? 1 : -1, dir = col === 'low' ? -1 : 1, x0 = col === 'mid' ? 14 : dir < 0 ? 7 : G.segLen - 7, look = dir < 0 ? Math.PI / 2 : -Math.PI / 2, t0 = performance.now();
    await new Promise(done => { const go = () => { const u = (performance.now() - t0) / EDGE.tourMs; if (u >= 1 || EDGE.touring !== id) { done(); return; } const a = Math.min(1, u * 1.7);
      Object.assign(st, { x: x0 + dir * (col === 'mid' ? 8 : 6.3) * a, z: sg * (railZ() + 0.6 + 1.9 * Math.max(0, u * 2.4 - 1.4)), yaw: look + 0.7 * Math.sin(u * 9), pitch: row === 'mid' ? 0 : (row === 'top' ? 0.5 : -0.6) * Math.sin(Math.min(1, u * 1.2) * Math.PI) }); requestAnimationFrame(go); }; go(); });
  }
  if (EDGE.touring === id) { EDGE.touring = 0; toast('That was the eighth'); }
};
if (typeof document !== 'undefined') { const at = document.getElementById('dNpcFreeze'); if (at) { const row = document.createElement('div'); row.className = 'row'; row.innerHTML = '<button type="button" id="dEnds">Walk to the eight ends</button>'; at.parentNode.parentNode.appendChild(row); document.getElementById('dEnds').onclick = () => { closeAll(); EDGE.tour().catch(e => { if (!e.cancelled) logError('The ends: ' + e.message); }); }; } }
/*@/dev*/
