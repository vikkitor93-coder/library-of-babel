// =====================================================================
// 3D: the library is built from the segment template (SEGT). Every template object becomes one InstancedMesh
// with one instance per visible cell (segment x floor x gallery side). An edit to the template shows everywhere.
// =====================================================================
let scene3 = null, renderer, camera, scene, raycaster, lib = null, sky = {};
const COL = { boxes: [], key: '' };   // solid boxes for physics (from the template)
const MAXL = 8;                                        // the four standard lamps (baked) plus four live ones; any more only glow
const railZ = () => G.chasm / 2, wallZ = () => G.chasm / 2 + G.walkway;
// ---------- textures (all drawn on canvases; no image files) ----------
const TX = {};   // painted faces only (clock, day sign, plaque, kiosk, texts); marble, cloth and metal are LOOK finishes
function drawTex(name, g, w, h, o) { const f = FACES[name] || (name.startsWith('text:') ? FACES.text : null); g.clearRect(0, 0, w, h); if (f) f(g, w, h, o, name.slice(5)); else { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); } }
{ const f = GEO.faces; Object.assign(FACES.sizes, f.sizes); for (const k in f) if (k !== 'sizes') FACES[k] = f[k]; }   // printed faces that belong to gallery shapes (shelf labels)
const isFace = n => !!FACES[n] || n === 'text';
const TEXSIZE = Object.assign({ books: [1024, 96], balusters: [512, 128], rules: [512, 512], kiosk: [256, 256], clock: [256, 256], daysign: [512, 96] }, FACES.sizes || {});
function baseTex(name, o) {
  if (TX[name]) return TX[name].t;
  const [w, h] = TEXSIZE[name] || (name.startsWith('text:') ? [512, 128] : [256, 256]);
  const c = document.createElement('canvas'); c.width = w; c.height = h; drawTex(name, keptPen(c), w, h, o);
  const t = new THREE.CanvasTexture(pixelsOf(c)); t.anisotropy = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  TX[name] = { c, t, name }; return t;
}
function texAgain(x) { drawTex(x.name, keptPen(x.c), x.c.width, x.c.height); x.t.image = pixelsOf(x.c); x.t.needsUpdate = true; }
let texMinute = -1;
let texDay = -1, texT = 0;
function updateDynamicTex(all) { // the clock once a minute, but only while one is in sight (all: before the far view takes its picture); the sign once a day
  const m = Math.floor(st.time), d = Math.floor(st.time / 1440), go = n => { const x = TX[n]; if (x) texAgain(x); };
  if (d !== texDay && TX.daysign) { texDay = d; go('daysign'); } if (m !== texMinute && (all || CULL.clock || !CULL.on || SAFE.on || (mirrorR && mirrorR.visible)) && !(BabelTime.quick && !all && performance.now() - texT < 100)) { texMinute = m; texT = performance.now(); go('clock'); }
}
function redrawAllTex() { texDay = texMinute = -1;  Object.values(TX).forEach(texAgain); }
// ---------- geometry ----------
const { boxG, merge, uvScale, stepCount } = GEO;
// effective size and segment-local position (gallery side 0) after anchor and fit
function eff(o, t) {
  const g = t.g, s = o.size.slice(), p = o.pos.slice();
  if (o.fit === 'seg' || o.fit === 'segwalk') { s[0] = g.segLen; p[0] = g.segLen / 2; }
  let z = o.anchor === 'wall' ? -(g.chasm / 2 + g.walkway) + p[2] : o.anchor === 'rail' ? -g.chasm / 2 + p[2] : p[2];
  if (o.fit === 'walk' || o.fit === 'segwalk') { s[2] = g.walkway + 0.3; z = -(g.chasm / 2 + g.walkway / 2) + 0.15; }
  if (o.type === 'shelves') s[1] = SEGT.shelfHeight(t);
  return { s, p: [p[0], p[1], z] };
}
function objMatrix(o, t, open) {
  const e = eff(o, t), D = Math.PI / 180;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rot[0] * D, o.rot[1] * D, o.rot[2] * D, 'XYZ'));
  const M = new THREE.Matrix4().compose(new THREE.Vector3(e.p[0], e.p[1], e.p[2]), q, new THREE.Vector3(o.scale[0], o.scale[1], o.scale[2]));
  if (o.inter === 'door' && (open == null ? !!o.params.open : open)) { // swing 90 degrees on the hinge (left edge)
    const h = e.s[0] / 2; M.multiply(new THREE.Matrix4().makeTranslation(-h, 0, 0)).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)).multiply(new THREE.Matrix4().makeTranslation(h, 0, 0));
  }
  return M;
}
// objects whose look changes per segment (doors, things you pick up, blankets, smocks, lights, the mirror) are not batched
function isStateful(o) { return ['door', 'pickup', 'wear', 'blanket', 'mirror'].includes(o.inter) || o.params.group != null; }
// shared materials: one per look (colour, texture, finish), so equal-looking objects batch into one draw call
const MATC = new Map(); let mirrorEnv = null;
function matFor(src, opts) {
  opts = opts || {}; const face = isFace(src.tex);
  const key = JSON.stringify([src.color, src.tex, src.tex === 'text' ? src.text : '', src.mat, opts.flat ? 1 : 0, opts.mirror ? 1 : 0, opts.strip ? 1 : 0, opts.loose ? 1 : 0]);
  let m = MATC.get(key);
  if (!m) {
    const F = LK.FINISH[src.tex] || {}, glow = src.mat.emi > 0;
    m = new THREE.MeshStandardMaterial({ color: new THREE.Color(F.base && src.color.toLowerCase() === '#ffffff' ? F.base : src.color), roughness: src.mat.rough, metalness: src.mat.metal, emissive: new THREE.Color(glow ? src.mat.emissive : '#000000'), emissiveIntensity: 1, transparent: src.mat.opacity < 1, opacity: src.mat.opacity, map: face ? baseTex(src.tex === 'text' ? 'text:' + src.text : src.tex, src) : null, side: opts.flat ? THREE.DoubleSide : THREE.FrontSide });
    lkFinish(m, face ? 'none' : src.tex, { strip: opts.strip, emi: glow ? src.mat.emi * (opts.strip ? 7 : face ? 1.6 : 5) : 0 });
    if (src.mat.opacity < 1) m.depthWrite = false;
    if (opts.loose) m.defines = Object.assign({}, m.defines, { PEOPLE: '' });   // things that move about (books): lit by where they are, whichever way they are turned
    if (opts.mirror) { m.userData.mirror = true; if (mirrorEnv) m.envMap = mirrorEnv; }
    MATC.set(key, m);
  }
  return { m, key };
}
// geometry parts for a template object, in the object's own frame: [{geo, mat, key, books}]
// Things that repeat along the corridor come as one piece plus `repeat`; partsFor spreads them out unless raw is asked for.
// What the editor changes on an object made of several materials (colour, texture, roughness) goes to its main material, the one
// the standard layout names; brass, glass and lettering keep theirs. Untouched objects keep every colour as designed.
const PLAIN = new Map();
function plainOf(o) { if (!PLAIN.size) SEGT.DEFAULT.objects.forEach(x => { PLAIN.set(x.id, x); if (!PLAIN.has(x.type + ':')) PLAIN.set(x.type + ':', x); }); return PLAIN.get(o.id) || PLAIN.get(o.type + ':') || o; }
function partsFor(o, t, raw) {
  const e = eff(o, t), src = SEGT.matSrc(o, t), own = src !== o, d = plainOf(o), main = p => !own && (!p.finish || p.finish === d.tex), nc = o.color.toLowerCase() !== d.color.toLowerCase(), nt = o.tex !== d.tex, nr = o.mat.rough !== d.mat.rough, nm = o.mat.metal !== d.mat.metal;
  return GEO.build(o, e.s, t).filter(p => raw || !(p.repeat && p.repeat.max)).map(p => {   // max: the close-up version of a repeated piece
    const mn = main(p), look = { color: (own || (nc && mn) ? src.color : p.color || src.color), tex: (own || (nt && mn) ? src.tex : p.finish || src.tex), text: src.text, params: o.params, mat: { rough: p.rough != null && !own && !(nr && mn) ? p.rough : src.mat.rough, metal: p.metal != null && !own && !(nm && mn) ? p.metal : src.mat.metal, emissive: p.emissive || src.mat.emissive, emi: p.emi != null ? p.emi : src.mat.emi, opacity: p.opacity != null ? p.opacity : src.mat.opacity } };
    const mm = matFor(look, { flat: p.flat, mirror: !!o.params.mirror, strip: o.type === 'lightline' && !p.finish });
    let geo = occOf(p.geo); if (p.repeat && !raw) geo = spread(geo, p.repeat);
    return { geo, mat: mm.m, key: mm.key, books: p.books, collide: p.collide, repeat: p.repeat, look };
  });
}
// How large the shapes of an object are is asked for many times while the library is made: is it behind the wall, what does the far view see of it, where does one bump into it, where are
// the ends of the library. Making them again for each question took a fifth of the whole building. So libSteps, which makes all of them anyway, notes the sizes here (for this very
// template, until the next building) and keeps the finished shapes themselves for the pictures of the far view, until those are taken
const PART = { t: null, box: new Map(), geo: null };
function partBoxes(ps, keep) { // [{ lo, hi, repeat, collide }], each shape's own box
  return ps.map(p => { const a = p.geo.attributes.position, A = a.array, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0, n = a.count * 3; i < n; i += 3) for (let k = 0; k < 3; k++) { const v = A[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } if (!keep) p.geo.dispose(); return { lo, hi, repeat: p.repeat, collide: p.collide }; });
}
const partSizes = (o, t) => { let l = PART.t === t && PART.box.get(o); if (!l) { l = partBoxes(partsFor(o, t, true)); if (PART.t === t) PART.box.set(o, l); } return l; };
// `ao` (1 open .. 0 shaded) becomes `occ` (0 open): geometry without it then simply reads 0
function occOf(g) { const a = g.attributes.ao; if (a) { const n = a.array.length, o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = 1 - a.array[i]; g.setAttribute('occ', new THREE.BufferAttribute(o, 1)); g.deleteAttribute('ao'); } return g; }
function spread(g, r) { // copies of one piece along x, as one geometry
  const a = g.index ? g.toNonIndexed() : g, n = a.attributes.position.count, out = new THREE.BufferGeometry(), ids = []; for (let i = 0; i < r.n; i++) if (!(r.skip && r.skip.includes(i))) ids.push(i);
  for (const k of Object.keys(a.attributes)) { const A = a.attributes[k], sz = A.itemSize, d = new Float32Array(n * sz * ids.length); ids.forEach((i, j) => { d.set(A.array.subarray(0, n * sz), j * n * sz); if (k === 'position') for (let v = 0; v < n; v++) d[(j * n + v) * 3] += r.x0 + i * r.dx; }); out.setAttribute(k, new THREE.BufferAttribute(d, sz)); }
  return out;
}
// doors: their closed and open boxes (collision depends on each segment's door state)
function doorBoxes(t) {
  const v = new THREE.Vector3();
  return t.objects.filter(o => o.inter === 'door' && o.solid).map(o => {
    const s = eff(o, t).s, box = M => { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = 0; i < 8; i++) { v.set((i & 1 ? 1 : -1) * s[0] / 2, (i & 2 ? 1 : -1) * s[1] / 2, (i & 4 ? 1 : -1) * s[2] / 2).applyMatrix4(M); b[0] = Math.min(b[0], v.x); b[1] = Math.min(b[1], v.y); b[2] = Math.min(b[2], v.z); b[3] = Math.max(b[3], v.x); b[4] = Math.max(b[4], v.y); b[5] = Math.max(b[5], v.z); } return b; };
    return { o, closed: box(objMatrix(o, t, false)), open: box(objMatrix(o, t, true)) };
  });
}
// what belongs to the railing: the lowest floor has none of it (edges.js, edgeLow)
const isRailing = o => o.anchor === 'rail' && ['rail', 'railstone', 'balusters', 'posts'].includes(o.type);
// solid boxes (axis-aligned, segment-local, gallery side 0) for walking physics
function solidBoxes(t) {
  const out = [], v = new THREE.Vector3();
  out.push([0, -0.3, -(t.g.chasm / 2 + t.g.walkway), t.g.segLen, 0, -t.g.chasm / 2]); // the walkway floor is always solid, whatever the layout says
  const addBox = (M, mn, mx) => { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = 0; i < 8; i++) { v.set(i & 1 ? mx[0] : mn[0], i & 2 ? mx[1] : mn[1], i & 4 ? mx[2] : mn[2]).applyMatrix4(M); b[0] = Math.min(b[0], v.x); b[1] = Math.min(b[1], v.y); b[2] = Math.min(b[2], v.z); b[3] = Math.max(b[3], v.x); b[4] = Math.max(b[4], v.y); b[5] = Math.max(b[5], v.z); } out.push(b); };
  t.objects.forEach(o => {
    if (!o.solid || o.inter === 'door') return; const M = objMatrix(o, t), s = eff(o, t).s;
    if (o.type === 'stairs') { const n = stepCount(s), h = s[1] / n, d = s[2] / n; for (let i = 0; i < n; i++) { const zc = s[2] / 2 - (i + 0.5) * d; addBox(M, [-s[0] / 2, -s[1] / 2, zc - d / 2], [s[0] / 2, -s[1] / 2 + (i + 1) * h, zc + d / 2]); } }
    else for (const p of partSizes(o, t)) {
      const r = p.repeat, lo = p.lo.slice(), hi = p.hi.slice(); if (p.collide === false || r && r.max) continue;      // max: the close-up version of a repeated piece
      if (r) { let i0 = 0, i1 = r.n - 1; if (r.skip) { while (r.skip.includes(i0)) i0++; while (r.skip.includes(i1)) i1--; } const a = r.x0 + i0 * r.dx, b = r.x0 + i1 * r.dx; lo[0] = Math.fround(p.lo[0] + Math.min(a, b)); hi[0] = Math.fround(p.hi[0] + Math.max(a, b)); }      // from the first to the last of them, as spread() sets them out
      addBox(M, lo, hi); const b = out[out.length - 1]; if (o.type === 'rail') b.rail = b.narrow = 1; if (o.type === 'slab' && o.anchor !== 'rail' && b[5] > -t.g.chasm / 2) b.narrow = 1; if (isRailing(o)) b.railing = 1;
    }
  });
  return out;
}
function triCount(geo) { return (geo.index ? geo.index.count : geo.attributes.position.count) / 3; }
// ---------- cells ----------
function cellMatrix(si, fi, side) {
  const g = G, M = new THREE.Matrix4().makeTranslation(si * g.segLen, fi * g.floorH, 0);
  if (side) M.multiply(new THREE.Matrix4().makeTranslation(g.segLen / 2, 0, 0)).multiply(new THREE.Matrix4().makeRotationY(Math.PI)).multiply(new THREE.Matrix4().makeTranslation(-g.segLen / 2, 0, 0));
  return M;
}
function radii() { const SR = T.segRAuto ? Math.max(1, Math.min(12, Math.ceil(G.fogFar / G.segLen))) : T.segR; return { SR, FR: T.floorR }; }
function disposeGroup(grp) { if (!grp) return; scene.remove(grp); grp.traverse(m => { if (m.isMesh || m.isPoints) m.geometry.dispose(); }); }
function applySky(t, scn) { scn.background = scn === scene ? null : new THREE.Color('#d9d2c6'); scn.fog = null; LK.lampTpl = null; }   // the far pass fills everything behind the real geometry
const aabbOf = geo => { geo.computeBoundingBox(); const b = geo.boundingBox; return [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z]; };
// ---------- which cells get which geometry ----------
// cells: every segment x floor x side around the player (instance order = cellIndex). Rooms behind the wall are real only where
// they can be seen: own side, the nearer rest area along the walkway (the other one is over 32 m away), the stairwell also a floor up and
// down. Elsewhere the far pass draws them through the openings. Cells that are drawn come first in every list and count = how many,
// so cells that are not drawn cost nothing.
// out: the eye is out over the chasm, more than 6 m from any railing: then nothing is real, the far pass draws both sides alike.
const ROOM = { side: -1, seg: 0, near: true, out: false };
function roomCell(c, stairs) { return !ROOM.out && ROOM.near && c.side === (ROOM.side < 0 ? 0 : ROOM.side) && c.si === ROOM.seg && Math.abs(c.fi) <= (stairs ? 1 : 0); }
function roomSeg(s) { const L = G.segLen, x = s ? L - st.x : st.x, n = s ? -1 : 1, h = L / 2 + (ROOM.side === s ? (ROOM.seg ? -1 : 1) : 0); return x < h ? 0 : n; }   // 1 m of slack, so it does not flip back and forth
function roomNear(s, g) { const L = G.segLen, x = s ? L - st.x : st.x, d = g ? L - x : x; return d < (ROOM.near ? 17 : 16) || Math.abs(st.z) > wallZ(); }   // rooms are real within 16 m of the doorways
function roomSort() { const s = ROOM.side, r = c => (c.side === s ? 0 : 1000) + (c.si === ROOM.seg ? 0 : 100), a = c => (c.side === s ? 0 : 1000) + Math.abs(c.si) * 10 + Math.abs(c.fi); lib.userData.inner.sort((p, q) => r(p) + Math.abs(p.fi) - r(q) - Math.abs(q.fi)); lib.userData.real.sort((p, q) => a(p) - a(q)); }
function roomFill(m) { const u = m.userData; let n = 0; u.cmap = null; u.cells.forEach((c, i) => { const on = cellShown(m, c); if (on) n = i + 1; m.setMatrixAt(i, on ? c.M : ZM0); }); m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; }
function realCell(c) { return !ROOM.out && c.side === (ROOM.side < 0 ? 0 : ROOM.side) && Math.abs(c.si) <= REAL.SR && Math.abs(c.fi) <= REAL.FR; }
function cellShown(m, c) { const u = m.userData; return u.interior ? roomCell(c, u.stairs) : realCell(c); }        // is this instance drawn at all (before the library's edges)?
function innerCells() { const l = []; for (let side = 0; side < 2; side++) for (const si of (side ? [0, -1] : [0, 1])) for (let fi = -1; fi <= 1; fi++) l.push({ si, fi, side, M: cellMatrix(si, fi, side) }); return l; }
// index of a cell inside one mesh (-1: that mesh has no instance there)
function meshCell(m, si, fi, side) { const u = m.userData, l = u.cells || lib.userData.cells; if (!u.cmap) { u.cmap = new Map(); l.forEach((c, i) => u.cmap.set(c.si + '|' + c.fi + '|' + c.side, i)); } const i = u.cmap.get(si + '|' + fi + '|' + side); return i == null ? -1 : i; }
const ZM0 = typeof THREE !== 'undefined' ? new THREE.Matrix4().makeScale(0, 0, 0) : null;
function roomTick(out) { // the player changed sides (fell across, teleported) or came closer to the other rest area: move the real rooms over
  if (!lib) return; const s = sideOf(st.z), g = roomSeg(s), nr = roomNear(s, g); out = !!out; if (s === ROOM.side && g === ROOM.seg && nr === ROOM.near && out === ROOM.out) return; ROOM.out = out; ROOM.side = s; ROOM.seg = g; ROOM.near = nr; hiddenInst = [];
  roomSort(); for (const m of lib.children) if (m.isInstancedMesh && !m.userData.rep) roomFill(m);
  EDGE.key = ''; if (typeof refreshOverlays === 'function') refreshOverlays();
}
// ---------- things that repeat along the corridor: real pieces near the player, the far drawing further away ----------
// Nothing here may switch: it was a row of uprights, posts and beams that stood there all at once at a fixed distance, a new one every few steps. Now
//  - where one model gives way to another (the round baluster to the light one, the light one to the picture of the railing, an upright to the one the shelf shader
//    draws) both are there for a stretch and share the pixels between them: each has a range in its matrix (lo, hi, see LK_VS), worked out in the shader from
//    where you are in that very picture (uRep), so the list below may be a step old. What one leaves out the other shows: never a hole
//  - a piece without a stand-in further off (posts, beams) goes on to the end of the real gallery; `reach` in gallery-geo.js
//  - at END metres along the gallery all that is real gives way to the far view, over EF metres. The real segments reach 64 m at least, so where they end is never seen
// NF, FF: over how many metres it changes, near and at the end of the reach; M: how much further the list goes than anything shown
const REP = { list: [], key: '', R: 17, NF: 0.9, FF: 3, M: 0.5, END: 62, EF: 14, soft: true };
// how many pixels a metre is wide one metre away, in a picture in motion (not T.pr: a large screen that stands still draws a finer one, and what changed with it would count as motion again)
const repPx = () => LK.vh() * (window.__forcePR || LK.prFor(LK.q.pr)) * camera.projectionMatrix.elements[5] / 2;
// from where on the whole railing is drawn from its picture, posts and pipe too (world-far.js, RAIL_FS), and over how many metres it comes in: there a post is 5.5 to 4 pixels wide
const railFrom = rr => Math.round(Math.max(rr, Math.min(REP.END - REP.EF - 12, 0.236 * repPx() / 5.5))), railOver = f => Math.min(12, Math.max(4, f * 0.35));
// how far a piece goes on: on the floors over and under you a little less far; r.reach: 'rail': to where the railing's picture has replaced it, else so many metres; r.thin: until something so thick (metres) is a pixel and a half wide
const repReach = (r, fi, rr) => fi ? rr * 0.8 : r.thin ? Math.max(rr, Math.min(45, Math.max(14, Math.round(r.thin * repPx() / 1.5)))) : r.reach === 'rail' ? (Math.abs(st.z) > railZ() ? railFrom(rr) + railOver(railFrom(rr)) + REP.FF + 0.5 : 1e4) : r.reach ? Math.max(r.reach, rr) : rr;
const REP_THIN = { thin: 0.08 }, REP_RAIL = { reach: 'rail' };
function repTick() {
  if (!REP.list.length || !lib) return;
  const L = G.segLen, H = G.floorH, side = sideOf(st.z), rr = LK.repR || REP.R, soft = REP.soft && !SAFE.on, M = soft ? REP.M : 0, NF = soft ? REP.NF : 0;
  LK.U.uRep.value.set(st.x, ROOM.out ? 0 : rr, side, st.y); LK.U.uRepF.value.set(soft ? 1 / REP.NF : 1e6, soft ? 1 / REP.FF : 1e6, soft ? Math.min(REP.END, REAL.SR * L - 1.5) : 1e9, Math.max(1, camera.zoom || 1) / REP.EF); /* as wide on the screen through the glass as without it: a lamp's light on the ceiling would else be full of the dither's dots */ { const f = railFrom(rr); LK.U.uRailB.value.set(soft ? f : 1e9, 1 / railOver(f)); }
  const key = Math.round(st.x / 0.8) + '|' + Math.round(st.y / 0.8) + '|' + side + '|' + EDGE.key + '|' + rr + ROOM.out + soft + repReach(REP_THIN, 0, rr) + '|' + repReach(REP_RAIL, 0, rr); if (key === REP.key) return; REP.key = key;
  for (const q of REP.list) {
    const a = q.mesh.instanceMatrix.array, r = q.repeat; let n = 0;
    if (!ROOM.out) for (let fi = -1; fi <= 1; fi++) for (let si = -1; si <= 1; si++) {
      if (typeof edgeAt === 'function' && EDGE.gR && (edgeAt(fi, si) === 0 || (q.railing && edgeLow(fi, si)))) continue;
      const dy = Math.abs(fi * H - 1.05 - st.y), near = (m, d) => Math.sqrt(Math.max(0, m * m - d * d)), far = repReach(r, fi, rr) + (r.behind && soft ? 0.3 : 0), lo = r.min ? Math.max(0, near(r.min - NF, dy + M) - M) / r.dx : 0, mx = r.max ? Math.min(r.max, far) : 0, reach = mx ? near(mx, Math.max(0, dy - M)) + M : far + M, ox = side ? si * L + L : si * L, sg = side ? -1 : 1;
      // piece i sits at ox + sg * (x0 + i dx): only the ones within reach of the player
      const c = ((st.x - ox) * sg - r.x0 - q.px) / r.dx, w = reach / r.dx, i0 = Math.max(0, Math.ceil(c - w)), i1 = Math.min(r.n - 1, Math.floor(c + w));
      for (let i = i0; i <= i1 && n < q.cap; i++) { if (r.skip && r.skip.includes(i) || Math.abs(i - c) < lo) continue; const k = n++ * 16; a.fill(0, k, k + 16); a[k] = sg; a[k + 5] = 1; a[k + 10] = sg; a[k + 15] = 1; a[k + 12] = ox + sg * (r.x0 + i * r.dx); a[k + 13] = fi * H; a[k + 3] = r.min || 0; a[k + 7] = mx ? -mx : r.behind ? far + M + REP.FF : far; a[k + 11] = sg * q.px; }
    }
    q.mesh.count = n; q.mesh.instanceMatrix.needsUpdate = true;
  }
}
// build the whole visible library from the applied template: one instanced mesh per look (batched)
function buildLibrary() { runAll(libSteps()); }
function* libSteps(first) {
  if (!scene3) return; PART.t = TPL; PART.box = new Map(); const kept = PART.geo = new Map();
  disposeGroup(lib); lib = new THREE.Group(); ROOM.out = false; ROOM.side = -1; ROOM.seg = roomSeg(sideOf(st.z)); ROOM.side = sideOf(st.z); ROOM.near = roomNear(ROOM.side, ROOM.seg);
  const { SR, FR } = radii(); const cells = [];
  for (let si = -SR; si <= SR; si++) for (let fi = -FR; fi <= FR; fi++) for (let side = 0; side < 2; side++) cells.push({ si, fi, side, M: cellMatrix(si, fi, side) });
  const inner = innerCells(), real = []; for (let side = 0; side < 2; side++) for (let si = -REAL.SR; si <= REAL.SR; si++) for (let fi = -REAL.FR; fi <= REAL.FR; fi++) real.push({ si, fi, side, M: cellMatrix(si, fi, side) });
  lib.userData.cells = cells; lib.userData.inner = inner; lib.userData.real = real; roomSort(); let tris = 0, calls = 0;
  const batches = new Map(), singles = []; REP.list = []; REP.key = '';
  if (first) for (const n of ['rules', 'kiosk', 'clock', 'daysign']) { yield; baseTex(n); }      // the printed faces are drawn one by one before the things that carry them
  for (const o of TPL.objects) {
    yield; const om = objMatrix(o, TPL), ps = partsFor(o, TPL, true); PART.box.set(o, partBoxes(ps, true)); const inside = isInterior(o, TPL), stairs = o.tag === 'stairs', mine = []; kept.set(o, mine); if (first) matAsk(ps);
    lkBaked(o, SEGT.matSrc(o, TPL), ps).forEach(p => {
      if (p.repeat) { mine.push({ geo: p.geo.clone(), mat: p.mat, repeat: p.repeat }); REP.list.push({ geo: p.geo.applyMatrix4(om), mat: p.mat, repeat: p.repeat, o, px: om.elements[12], railing: isRailing(o) }); return; }
      if (p.books) { singles.push({ geo: p.geo, mat: lkShelfMaterial(), ud: { obj: o, books: true, om } }); return; }
      if (isStateful(o)) { singles.push({ geo: p.geo, mat: p.mat, ud: { obj: o, om, single: true, interior: inside, stairs } }); return; }
      p.geo.applyMatrix4(om); mine.push({ geo: p.geo, mat: p.mat, done: true });
      const railing = isRailing(o), key = p.key + (inside ? stairs ? '|st' : '|in' : railing ? '|rail' : '');      // the railing by itself: the lowest floor has none
      let b = batches.get(key); if (!b) batches.set(key, b = { mat: p.mat, geos: [], items: [], inside, stairs, railing });
      b.geos.push(p.geo); b.items.push({ o, box: aabbOf(p.geo), n: triCount(p.geo) * 3 });
    });
  }
  yield;
  const add = (geo, mat, ud, list) => {
    const m = new THREE.InstancedMesh(geo, mat, list.length); m.frustumCulled = false; m.userData = ud; ud.cells = list;
    roomFill(m); lib.add(m); tris += triCount(geo) * m.count; calls++; return m;
  };
  // books: picking needs the object's own frame. Stateful things keep one instance per cell so their state can hide or move them
  for (const sg of singles) { const g = sg.geo.clone().applyMatrix4(sg.ud.om); if (!sg.ud.books) kept.get(sg.ud.obj).push({ geo: g, mat: sg.mat, done: true, live: true }); add(g, sg.mat, sg.ud, sg.ud.interior ? inner : real); yield; }
  for (const b of batches.values()) { add(merge(b.geos), b.mat, { items: b.items, interior: b.inside, stairs: b.stairs, railing: b.railing }, b.inside ? inner : real); yield; }
  REP.list.forEach(q => { q.cap = Math.min(4000, q.repeat.n * 9); q.mesh = new THREE.InstancedMesh(q.geo, q.mat, q.cap); q.mesh.count = 0; q.mesh.frustumCulled = false; q.mesh.userData = { rep: true, obj: q.o, cells: [] }; q.mesh.raycast = () => { }; lib.add(q.mesh); calls++; tris += triCount(q.geo) * Math.min(q.cap, 60); });
  lib.matrixAutoUpdate = false; lib.children.forEach(m => { m.matrixAutoUpdate = false; });   // nothing in it ever moves as a whole
  scene.add(lib); lib.userData.tris = tris; lib.userData.calls = calls; applySky(TPL, scene);
  lkUniforms(TPL); yield* farSteps(first); PART.geo = null; yield;
  COL.boxes = solidBoxes(TPL); COL.doors = doorBoxes(TPL); COL.key = '';
  EDGE.key = '';
  refreshGlows(); if (typeof refreshOverlays === 'function') refreshOverlays(true); yield; if (!first || !later('aim', () => inPieces(sphereSteps(), 'world', null, 'aim'))) yield* sphereSteps(); if (first && later('people', npcLater)) NPC.hold = true; else if (typeof npcRebuild === 'function') { NPC.hold = false; yield* npcShapes(); npcRebuild(); } if (!first || !later('shadows', shadeReady)) shadeWarm(); yield 'draw';
  if (!first || Math.abs(st.z) > wallZ() || !later('mirror', () => inPieces(mirrorSteps(true), 'world', null, 'mirror'))) yield* mirrorSteps();
}
// how far each shape reaches, before the first look at what he aims at asks for all of them at once
function* sphereSteps() { for (const m of lib.children) if (m.geometry && !m.geometry.boundingSphere) { m.geometry.computeBoundingSphere(); yield; } }
// the mirror reflects a snapshot of the bathroom (one small cube render per rebuild) until you are in the room (then it is live)
function bakeMirror() { runAll(mirrorSteps()); }
function* mirrorSteps(soft) { // soft: he is in the library already: the shaders with a mirrored picture are asked for before they are needed
  const mo = TPL.objects.find(o => o.params.mirror); if (!mo || !renderer) return;
  try {
    const rt = new THREE.WebGLCubeRenderTarget(128, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const cc = new THREE.CubeCamera(0.05, 40, rt); const p = new THREE.Vector3().setFromMatrixPosition(objMatrix(mo, TPL)); p.z += 1.6; p.y = 1.5; cc.position.copy(p);
    cc.updateMatrixWorld(true); rt.texture.generateMipmaps = false;
    for (let i = 0; i < 6; i++) { // one side of the cube at a time
      const z = st.z, away = sideOf(z) !== 0, was = renderer.getRenderTarget(); if (away) { st.z = -1; roomTick(); } if (i === 5) rt.texture.generateMipmaps = true;
      renderer.setRenderTarget(rt, i); renderer.render(scene, cc.children[i]); renderer.setRenderTarget(was); if (away) { st.z = z; roomTick(); } yield;
    }
    if (soft) { const l = []; for (const m of lib.children) if (m.material.userData && m.material.userData.mirror) { const q = Object.create(m); Object.defineProperty(q, 'material', { value: Object.create(m.material, { envMap: { value: rt.texture } }) }); l.push(q); } let on = true; shaderAsk(l).then(() => { on = false; }, () => { on = false; }); while (on) yield 'wait'; }
    if (mirrorEnv && mirrorEnv !== rt.texture) mirrorEnv.dispose();
    mirrorEnv = rt.texture; MATC.forEach(m => { if (m.userData.mirror) { m.envMap = mirrorEnv; m.needsUpdate = true; } });
  } catch (e) { logError('Mirror: ' + e.message); }
}
// ---------- only what the camera can see ----------
// Every mesh holds one instance per cell around the player. Before a picture the instances outside the view are left out, and so are the rooms behind the
// wall while no doorway to them is in view. Picking and hiding go on working with the full lists: they are swapped back right after the picture.
const CULL = { on: true, list: [], f: null, b: null, n: 0, lean: [], twice: null, tick: 0 };
function cullBox(m) { const u = m.userData; if (u.cbox) return u.cbox; const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox(); return u.cbox = g.boundingBox.clone().expandByScalar(0.02); }
function cullDoors(cam) { // can the rooms behind the wall be seen? In a room yes; from the gallery only through an opening
  if (Math.abs(cam.position.z) > wallZ() - 0.3) return true; const lay = FAR.lay; if (!lay || !lay.openings.length) return true; const b = CULL.b, L = G.segLen, W = lay.W, s = ROOM.side < 0 ? 0 : ROOM.side;
  for (const o of lay.openings) for (let fi = -1; fi <= 1; fi++) { const x0 = o.x0 - 0.2, x1 = o.x1 + 0.2, X0 = ROOM.seg * L + (s ? L - x1 : x0); b.min.set(X0, fi * G.floorH - 0.1, s ? W - 0.3 : -W - 0.6); b.max.set(X0 + x1 - x0, fi * G.floorH + o.top + 0.2, s ? W + 0.6 : -W + 0.3); if (CULL.f.intersectsBox(b)) return true; }
  return false;
}
function cullIn(cam) {
  CULL.list.length = 0; CULL.n = 0; CULL.clock = false; if (!CULL.on || !cam || !lib || SAFE.on) return; if (!CULL.f) { CULL.f = new THREE.Frustum(); CULL.b = new THREE.Box3(); CULL.m = new THREE.Matrix4(); }
  cam.updateMatrixWorld(); CULL.m.copy(cam.matrixWorld).invert().premultiply(cam.projectionMatrix); CULL.f.setFromProjectionMatrix(CULL.m); const f = CULL.f, b = CULL.b, doors = cullDoors(cam), inside = Math.abs(cam.position.z) > wallZ();
  if (CULL.tick++ % 120 === 0 || CULL.kids !== lib.children.length || CULL.lib !== lib) { CULL.kids = lib.children.length; CULL.lib = lib; leanShared(); }
  for (const m of lib.children.concat(FAR.rails || [], FAR.occ || [])) {
    const u = m.userData, far = m === FAR.rails || m === FAR.occ; if (!m.isInstancedMesh || !m.visible || !m.count || !(u.rep || u.cells)) continue; const inner = !!u.interior; if (!far) m.renderOrder = inner === inside ? 0 : 1;   // what is nearer first, so what lies behind it costs nothing
    const src = m.instanceMatrix, a = src.array, N = m.count, box = cullBox(m); let n = 0, sig = 0, d = u.draw; if (!d || d.a.array.length < a.length) { const q = new THREE.InstancedBufferAttribute(new Float32Array(a.length), 16); q.setUsage(THREE.DynamicDrawUsage); d = u.draw = { a: q, sig: NaN, ver: -1, src: null, n: 0 }; }
    const ids = CULL.ids || (CULL.ids = new Uint16Array(8192));
    if (!inner || doors) for (let i = 0; i < N; i++) {
      const k = i * 16, s = a[k], c = a[k + 10]; if (s === 0 && a[k + 2] === 0) continue;                                                  // hidden
      if (Math.abs(Math.abs(s) - 1) < 1e-6 && Math.abs(a[k + 5] - 1) < 1e-6) { const x = a[k + 12], y = a[k + 13], z = a[k + 14]; if (s > 0) { b.min.set(x + box.min.x, y + box.min.y, z + box.min.z); b.max.set(x + box.max.x, y + box.max.y, z + box.max.z); } else { b.min.set(x - box.max.x, y + box.min.y, z - box.max.z); b.max.set(x - box.min.x, y + box.max.y, z - box.min.z); } if (!f.intersectsBox(b)) continue; }
      ids[n++] = i; sig = (sig * 31 + i + 1) % 4294967291;
    }
    if (d.sig !== sig || d.n !== n || d.ver !== src.version || d.src !== src) { const t = d.a.array; for (let j = 0; j < n; j++) { const k = ids[j] * 16; for (let e = 0; e < 16; e++) t[j * 16 + e] = a[k + e]; } d.sig = sig; d.n = n; d.ver = src.version; d.src = src; d.a.updateRange.offset = 0; d.a.updateRange.count = n * 16; d.a.version++; }
    if (n && TX.clock && m.material.map === TX.clock.t) CULL.clock = true;
    CULL.list.push(m, src, N, m.visible); CULL.n += n; m.instanceMatrix = d.a; m.count = n; if (!n) m.visible = false;
    if (n) leanIn(m);
  }
  if (NPC.group && NPC.group.visible) for (const m of NPC.group.children) if (m.isInstancedMesh && m.visible) leanIn(m);
}
function cullOut() { const l = CULL.list; for (let i = 0; i < l.length; i += 4) { const m = l[i]; m.instanceMatrix = l[i + 1]; m.count = l[i + 2]; m.visible = l[i + 3]; } l.length = 0; for (const m of CULL.lean) delete m.isInstancedMesh; CULL.lean.length = 0; }
// three.js r128 describes the vertex data of every instanced mesh anew in each picture, because the list of places could be another one: about 15 calls to the
// driver per mesh, the largest single part of our own work. We know which list was used last (it is noted when the mesh has really been drawn). If it is the
// same, the mesh says 'yes' in a way three.js reads as instanced but not as changed: 1 instead of true.
// The note holds only for the memory it was made in: after a lost picture three.js starts with new books (renderer.properties), and what is still to be built must be asked for as 'true',
// or its shader is built for a single thing, not for many
// And it holds only as long as three.js need not choose the shader anew. It does after the same finish was drawn in a scene of its own (start.js, drawOnce), which has its own count of the
// lights: so only the game's scene is noted, with that count
function leanNote(r, sc, cam, geo, mat) { geo.userData.last = sc === scene ? { m: this.instanceMatrix, c: this.instanceColor, mat, v: mat.version, p: r.properties, l: r.properties.get(mat).lightsStateVersion } : null; }
function leanIn(m) {
  if (!Object.prototype.hasOwnProperty.call(m, 'onAfterRender')) { m.onAfterRender = leanNote; return; } const k = m.geometry.userData.last, t = m.material;
  if (!k || k.p !== renderer.properties || CULL.plain || Array.isArray(t) || t.transparent || k.m !== m.instanceMatrix || k.c !== m.instanceColor || k.mat !== t || k.v !== t.version || CULL.twice.has(m.geometry) || renderer.properties.get(t).instancing !== true || renderer.properties.get(t).lightsStateVersion !== k.l) return; m.isInstancedMesh = 1; CULL.lean.push(m);
}
function leanShared() { const seen = new Set(); CULL.twice = new Set(); scene.traverse(m => { if (!m.isInstancedMesh || NPC.parts && NPC.parts.includes(m)) return; if (seen.has(m.geometry)) CULL.twice.add(m.geometry); seen.add(m.geometry); }); }   // one shape in two meshes: always described anew
const GLWANTS = { alpha: false, depth: true, stencil: true, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false };      // as three.js asks for it
function init3D() {
  if (typeof THREE === 'undefined') { toast('3D could not load. Map, finder and books still work.', 5000); return false; }
  renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  renderer.setPixelRatio(T.pr); safeContext($('gl'));
  lkInit(renderer); LK.setQuality(START.as || LS.get('quality', 'Auto'), true); scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(T.fov, 1, 0.05, 900); camera.rotation.order = 'YXZ';
  raycaster = new THREE.Raycaster();
  renderer.debug.checkShaderErrors = false;   // asking would make the page wait for the driver; safeLook (safe.js) asks when the shaders are done
  scene.add(camera); return true;
}
// the editor's own scene: same materials, its draft's sizes and lamps (three.js lights are not used any more)
function makeLights(t) { LK.lampTpl = null; return []; }
function resize(e) {
  if (e || !LK.area0) LK.sized(); if (!renderer) return; const w = LK.vw(), h = LK.vh(); if (LK.warmed && !window.__forcePR && Math.abs(LK.area0 / (w * h) - 1) > 0.02) T.pr = LK.prFor(LK.q.pr); LK.area0 = w * h;   // a turned tablet keeps its budget, a window that grew gets a new one
  if (!LOB.on) { const c = LK.sizeOf(LK.outFor(T.pr), new THREE.Vector2()), k = (c.x + 0.02) / w; renderer.setDrawingBufferSize(w, (c.y + 0.02) / k, k); STILL.kept = false; STILL.dyn = ''; /* exactly c.x x c.y pixels */ } camera.aspect = w / h; camera.updateProjectionMatrix();
  if (typeof ed !== 'undefined' && ed.cam) { ed.cam.aspect = w / h; ed.cam.updateProjectionMatrix(); }
}
function render() {
  if (!scene3 || window.__noRender || START.hold3D) return;
  if (LK.fit && START.done) { LK.fit = false; if (!LOB.on) resize(); }      // the canvas gets another size right before it is drawn, or it would be empty for a moment
  if (ed.on) { LK.U.uLowY.value = -1e9; edRender(); return; }
  if (FF.k >= 1 && ffDraw()) return;   // a fast fall: the streaks alone (fall-fast.js)
  const pc = poseCamera(); if (pc) camera.position.set(pc.x, pc.y, pc.z); else camera.position.set(st.x, st.y + (st.fly ? PH.EYE_S : pl.eye), st.z); if (!pc && !st.fly) eyeGlide(camera.position); camera.rotation.set(st.pitch, st.yaw, 0);
  if (LK.view) { const v = LK.view; if (Math.hypot(st.x - v.x0, st.z - v.z0) > 0.25 || pl.falling) LK.view = null; else camera.position.set(v.x, v.y, v.z); }
  if (camera.fov !== T.fov) { camera.fov = T.fov; camera.updateProjectionMatrix(); }
  // out over the chasm the real gallery gives way to the far view: over one metre, as a fine dither (it was a switch at once, with a metre of hysteresis: a pop of a quarter of the picture)
  // Beside your own gallery (falling, flying) the real floors over and under you fade by their distance, so the next one comes in softly when you pass a floor (it was a switch of a whole floor). Only then: who stands on the railing stays at one height, and the dither stood there as a pattern of dots
  const az = Math.abs(camera.position.z), free = SAFE.on || ROOM.keep, rk = free ? 1 : Math.min(1, Math.max(0, az - (railZ() - 6.5))), rg = free || !(pl.falling || st.fly) ? 0 : Math.min(1, Math.max(0, (railZ() - az) / 0.8));
  LK.U.uRealK.value.set(rk, st.y / G.floorH, rg, LOD.pops ? 1 : 0); roomTick(rk <= 0); if (!EDGE.key) edgeTick();   // the rooms have moved: hide what is past the library's edges again before it is seen
  LK.U.uLowY.value = EDGE.any && EDGE.plain && isFinite(EDGE.far.fLo) ? EDGE.far.fLo * G.floorH : -1e9;
  repTick(); farTick(); lkUniforms(TPL); lkSeeds(); farTable();
  preRender(); updateWaterFx(); npcRender(); shadeTick(); pageText.tick(performance.now()); lkDust(performance.now());
  lkRender(scene, camera);
  if (FF.k > 0) ffDraw();
}
// positions in segment-local x (side 1 is turned round)
function tagX(tag, side) { const d = TPL.objects.find(o => o.tag === tag); const x = d ? eff(d, TPL).p[0] : 1.5; return side ? G.segLen - x : x; }
// Where book `slot` stands on a shelf of length W (metres from its start to the middle of the book), and which place is at u metres. The books stand in
// bays of 80 between uprights 2.6 cm thick, so inside a bay they are a hair closer together than their share of the shelf. look.js draws them the same way.
const SHELFQ = W => { const bay = 80 * W / G.layout.perShelf; return { bay, q: (bay - 0.026) / 80 }; };
function slotU(slot, W) { const { bay, q } = SHELFQ(W), b = Math.floor(slot / 80); return b * bay + 0.013 + (slot - b * 80 + 0.5) * q; }
function slotAt(u, W) { const { bay, q } = SHELFQ(W), b = Math.floor(u / bay); return Math.max(0, Math.min(G.layout.perShelf - 1, b * 80 + Math.max(0, Math.min(79, Math.floor((u - b * bay - 0.013) / q))))); }
function slotX(slot, side) { const s = SEGT.shelvesOf(TPL), e = eff(s, TPL); const lx = e.p[0] - e.s[0] / 2 + slotU(slot, e.s[0]); return side ? G.segLen - lx : lx; }
// world point (anchor frame) of a book on its shelf
function bookPoint(side, shelf, slot, si, fi) {
  const s = SEGT.shelvesOf(TPL), e = eff(s, TPL), n = G.layout.shelves, pitch = s.params.pitch || 0.457, H = n * pitch;
  const v = new THREE.Vector3(-e.s[0] / 2 + slotU(slot, e.s[0]), H / 2 - (shelf + 1) * pitch + 0.0175 + GEO.BOOK.L / 2, e.s[2] / 2 - 0.03);
  return v.applyMatrix4(objMatrix(s, TPL)).applyMatrix4(cellMatrix(si, fi, side));
}
/*@dev*/
// dev/test handle for the world renderer (perf counters, scene)
window.BabelWorld = { CULL, drawOnce, REP, ROOM, get mats() { return MATC; }, get renderer() { return renderer; }, get scene() { return scene; }, get camera() { return camera; }, get lib() { return lib; }, render, radii, buildLibrary };
/*@/dev*/
