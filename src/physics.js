// =====================================================================
// walking physics: gravity, solid boxes from the template (walls, floors, railing, beds, stairs), step-up, jump,
// crouch, sprint, falling into the chasm, grabbing the railing, waking in a bed
// A jump is a jump: up with JUMP, down with GRAV, sideways with the speed you have and what the stick makes of it. Nothing pulls, pushes or lifts you,
// a press on the button counts in the next step and is not remembered, and the feet stand where they come down.
// =====================================================================
const PH = { R: 0.24, HS: 1.75, HC: 1.1, STEP: 0.4, GRAV: 9.81, JUMP: 4.9, AIR: 12, TERM: 40, EYE_S: 1.62, EYE_C: 1.0 };   // AIR: in the air the stick (also one let go) changes your speed by this much, m/s a second: a walk stops within 11 cm
const pl = { vx: 0, vy: 0, vz: 0, ground: false, crouch: false, sprint: false, jumpQ: false, fallT: 0, falling: false, fallFrom: null, eye: PH.EYE_S };
let CB = new Float64Array(0), CBkey = '';
// The railing and the ledge outside it are narrow: they hold you only while your middle is over them (elsewhere a part of your body is enough). The rail's top reaches HALF to each
// side of its middle (30 cm in all, as wide as the posts; the drawn pipe is 7 cm, the marble under it 14), the floor LIP past the rail's middle, as far as it is drawn. From the side
// they are walls like any other, 24 cm from your middle; but who comes down closer than that has missed them: he falls on beside them, may go away, and only no nearer.
// THIN: the narrow ones near by, each going on through the segments: x from, to; z from, to where it holds you; y from, to; how far a wall keeps you from there. RL: of these the rails,
// [x0, x1, z of the middle, top]. CBreach: how far from your middle a box of CB still holds you
const RAIL = { HALF: 0.15, LIP: 0.24 };
let RL = [], THIN = [], CBreach = new Float64Array(0);
// solid boxes of the 3 x 3 neighbouring cells, both galleries, in the anchor frame
function cellBoxes() {
  const key = COL.boxes.length + '|' + G.segLen + '|' + G.floorH + '|' + stateVer + '|' + EDGE.ckey + '|' + EDGE.ver;
  if (key === CBkey && COL.key === 'ok') return CB;
  const L = G.segLen, H = G.floorH, out = [], narrow = []; RL = []; THIN = [];
  for (let fi = -1; fi <= 1; fi++) for (let side = 0; side < 2; side++) for (let si = -1; si <= 1; si++) for (const b of COL.boxes) {
    if (b.railing && edgeLow(fi, si)) continue;   // the lowest floor has no railing
    const n = out.length;
    if (!side) out.push(b[0] + si * L, b[1] + fi * H, b[2], b[3] + si * L, b[4] + fi * H, b[5]);
    else out.push(L - b[3] + si * L, b[1] + fi * H, -b[5], L - b[0] + si * L, b[4] + fi * H, -b[2]);
    if (!b.narrow) continue; const z = (out[n + 2] + out[n + 5]) / 2, q = b.rail ? RAIL.HALF - (b[5] - b[2]) / 2 : RAIL.LIP - railZ() - b[5], r = [out[n], out[n + 3], out[n + 2] - q, out[n + 5] + q, out[n + 1], out[n + 4], PH.R - q]; narrow.push([n / 6, q]);
    const o = THIN.find(o => [2, 3, 4, 5].every(k => Math.abs(o[k] - r[k]) < 0.01) && o[0] <= r[1] + 0.05 && o[1] >= r[0] - 0.05); if (o) { o[0] = Math.min(o[0], r[0]); o[1] = Math.max(o[1], r[1]); } else { THIN.push(r); if (b.rail) RL.push(r); }
  }
  RL = RL.map(r => [r[0], r[1], (r[2] + r[3]) / 2, r[5]]);
  // doors: solid only where they are closed in that segment
  for (let si = -1; si <= 1; si++) for (let fi = -1; fi <= 1; fi++) for (let side = 0; side < 2; side++) for (const d of (COL.doors || [])) {
    if (doorOpenAt(d.o, si, fi, side)) continue; const b = d.closed;
    if (!side) out.push(b[0] + si * L, b[1] + fi * H, b[2], b[3] + si * L, b[4] + fi * H, b[5]);
    else out.push(L - b[3] + si * L, b[1] + fi * H, -b[5], L - b[0] + si * L, b[4] + fi * H, -b[2]);
  }
  // the library's edges: every missing cell around the player is solid (ground below the lowest floor, ceiling above the top, end walls)
  for (const b of edgeSolids()) out.push(...b);
  CB = new Float64Array(out); CBreach = new Float64Array(out.length / 6).fill(PH.R); for (const [k, q] of narrow) CBreach[k] = q;
  CBkey = key; COL.key = 'ok'; return CB;
}
function hitAt(x, y, z, h, wide) { // index of a solid box the player's box would overlap, or -1. wide: without the narrow ones
  const B = CB, R = PH.R;
  for (let i = 0, k = 0; i < B.length; i += 6, k++) { const q = CBreach[k]; if (x + R > B[i] && x - R < B[i + 3] && y + h > B[i + 1] && y < B[i + 4] && z + q > B[i + 2] && z - q < B[i + 5] && !(wide && q !== R)) return i; }
  return -1;
}
const plH = () => (pl.crouch ? PH.HC : PH.HS);
// how far a step goes before the side (or the end) of something narrow stops it. It never moves you: whoever is closer already may go away from it, not nearer
function narrowStop(axis, to) {
  const h = plH(), R = PH.R;
  for (const [x0, x1, z0, z1, y0, y1, keep] of THIN) {
    if (st.y >= y1 || st.y + h <= y0) continue; const inX = st.x + R > x0 && st.x - R < x1;
    if (axis === 2) { if (!inX) continue; if (st.z >= z1) to = Math.max(to, z1 + Math.min(keep, st.z - z1)); else if (st.z <= z0) to = Math.min(to, z0 - Math.min(keep, z0 - st.z)); }
    else if (!inX && st.z < z1 + keep - 1e-6 && st.z > z0 - keep + 1e-6) { if (st.x < x0) to = Math.min(to, x0 - R); else to = Math.max(to, x1 + R); }
  }
  return to;
}
function moveH(axis, d) { // true: something was in the way
  if (!d) return false;
  const h = plH(), want = (axis ? st.z : st.x) + d, to = narrowStop(axis, want); let x = axis ? st.x : to, z = axis ? to : st.z, hit = to !== want;
  for (let guard = 0; guard < 8; guard++) {
    const i = hitAt(x, st.y, z, h, true); if (i < 0) break;
    const top = CB[i + 4];
    if (pl.ground && top - st.y <= PH.STEP && top > st.y && hitAt(x, top + 0.002, z, h, true) < 0) { st.y = top + 0.001; continue; } // step up
    hit = true; if (axis === 0) x = d > 0 ? CB[i] - PH.R - 1e-4 : CB[i + 3] + PH.R + 1e-4; else z = d > 0 ? CB[i + 2] - PH.R - 1e-4 : CB[i + 5] + PH.R + 1e-4;
  }
  // being pushed out sideways by metres means the start was inside something big (a shelf, the stone past the end): the far
  // side of it could be outside the library, so go back to the walkway of this segment instead
  if (Math.abs(x - st.x) + Math.abs(z - st.z) > Math.abs(d) + 2) { rescue(''); return true; }
  st.x = x; st.z = z; return hit;
}
function moveV(d) {
  const h = plH(); pl.ground = false;
  const n = Math.max(1, Math.ceil(Math.abs(d) / 0.15));
  for (let k = 0; k < n; k++) {
    const y = st.y + d / n; let i = hitAt(st.x, y, st.z, h); if (i >= 0 && CBreach[i / 6] !== PH.R && st.y < CB[i + 4] && st.y + h > CB[i + 1]) i = hitAt(st.x, y, st.z, h, true);   // something narrow holds the feet that come down onto it, not somebody beside it
    if (i < 0) { st.y = y; continue; }
    if (d < 0) { st.y = CB[i + 4] + 1e-4; pl.ground = true; } else st.y = CB[i + 1] - h - 1e-4;
    pl.vy = 0; break;
  }
  if (!pl.ground && pl.vy <= 0 && hitAt(st.x, st.y - 0.03, st.z, h) >= 0) pl.ground = true;
}
const railUnder = () => RL.find(r => Math.abs(st.y - r[3]) < 0.05 && Math.abs(st.z - r[2]) <= RAIL.HALF && st.x + PH.R > r[0] && st.x - PH.R < r[1]) || null;   // the rail you stand on
function airSteer(v, x, z, dt) { const dx = x - v.vx, dz = z - v.vz, l = Math.hypot(dx, dz), k = l > PH.AIR * dt ? PH.AIR * dt / l : 1; v.vx += dx * k; v.vz += dz * k; }   // v: { vx, vz } goes towards the speed the stick asks for (also in the lobby)
function setCrouch(on) {
  if (!on && pl.crouch && hitAt(st.x, st.y, st.z, PH.HS) >= 0) { toast('No room to stand up here.'); return; }
  pl.crouch = on; const b = $('bCrouch'); if (b) b.classList.toggle('on', on);
}
// how a fall ends on the ground below the lowest floor: up to about 5 floors (20 m/s) you are just down; faster than that
// kills you, and by the novella's rule you wake in a bed at the next dawn, here on the bottom floor
function landBottom(speed) {
  recEvent('fall', 'bottom ' + speed.toFixed(1));
  if (fallQ.shift) { const k = fallQ.shift; fallQ.shift = 0; fallQ.t = 0; setFallOffset(0); stepPlace(k, 0); }
  pl.vx = pl.vy = pl.vz = 0; pl.falling = false; pl.fallFrom = null; pl.fallT = 0;
  if (speed < 20) { toast('You reached the bottom of the library.', 3500); return; }
  const dead = pl.dead = {}; toast('You hit the ground at the bottom of the library at ' + Math.round(speed) + ' m/s.', 3000);
  setTimeout(() => { if (pl.dead !== dead) return; pl.dead = null; wakeInBed('You died in the fall. You wake in a bed on the bottom floor at dawn.'); }, 900); // unless you teleported away meanwhile
}
function physicsStep(dt, mx, my) {
  if (!edgeReady() || pl.dead) { pl.vx = pl.vy = pl.vz = 0; return; }   // just teleported next to an edge: wait until we know where the library ends
  edgeTick(); if (edgeAt(0, 0) === 0) { edgeComeIn(); pl.vx = pl.vy = pl.vz = 0; return; }   // never walk about outside the library, whatever brought you there
  cellBoxes();
  const sp = (pl.crouch ? 0.9 : pl.sprint ? 4.6 : 1.6) * T.speed / 1.5;
  const fx = -Math.sin(st.yaw), fz = -Math.cos(st.yaw), rx = Math.cos(st.yaw), rz = -Math.sin(st.yaw);
  let wx = (fx * -my + rx * mx), wz = (fz * -my + rz * mx); const wl = Math.hypot(wx, wz); if (wl > 1) { wx /= wl; wz /= wl; }
  const ux = pl.vx, uz = pl.vz; if (pl.ground) { pl.vx = wx * sp; pl.vz = wz * sp; } else airSteer(pl, wx * sp, wz * sp, dt);
  const dx = pl.ground ? pl.vx * dt : (ux + pl.vx) / 2 * dt, dz = pl.ground ? pl.vz * dt : (uz + pl.vz) / 2 * dt;
  if (pl.jumpQ) { pl.jumpQ = false; if (pl.ground && !pl.crouch) { pl.vy = PH.JUMP; pl.ground = false; } }
  if (pl.settle > 0 && !COL.boxes.length) { pl.vy = 0; return; }   // wait for collision before gravity
  const v0 = pl.vy, vyIn = pl.vy = Math.max(-PH.TERM, v0 - PH.GRAV * dt);
  if (moveH(0, dx)) pl.vx = 0; if (moveH(2, dz)) pl.vz = 0; moveV((v0 + vyIn) / 2 * dt); pl.rail = pl.ground ? railUnder() : null;
  const wasFalling = pl.falling;
  if (wasFalling && pl.ground && edgeAt(-1, 0) === 0) { landBottom(-vyIn); return; }
  pl.falling = !pl.ground && pl.vy < -7;
  if (pl.falling && !wasFalling) { pl.fallT = 0; if (!pl.fallFrom) pl.fallFrom = { floor: st.floor, seg: st.seg, recipe: st.recipe, side: sideOf(st.z) }; pl.chose = Math.abs(st.z) < railZ() + 0.35 || pl.onRail; recEvent('fall', pl.chose ? 'start' : 'accident'); }
  if (pl.ground) pl.onRail = Math.abs(st.z) < railZ() + 0.3; // standing on or past the railing: a fall from here is the player's choice
  // a fall the player did not choose (a gap, a bad spawn): put them back on the walkway and report it
  if (pl.falling && !pl.chose && pl.fallT > 1.2) { logError('Fell without jumping over the railing (x ' + st.x.toFixed(2) + ', z ' + st.z.toFixed(2) + ', floor ' + numShort(st.floor) + '). Put back on the walkway.'); rescue('You were put back on the walkway.'); }
  if (pl.falling) pl.fallT += dt;
  if (pl.ground) { if (wasFalling) recEvent('fall', 'landed'); pl.fallFrom = null; pl.fallT = 0; }
  if (pl.settle > 0) { pl.settle--; }
  const eyeT = pl.crouch ? PH.EYE_C : PH.EYE_S; pl.eye += (eyeT - pl.eye) * Math.min(1, dt * 10);
}
// Grab catches the railing of the floor you are passing (or the next one down), at any speed, within reach of the edge
const GRAB_REACH = 3.5;
function canGrab() { const a = Math.abs(st.z); return pl.falling && a > railZ() - GRAB_REACH && a < railZ() + 0.4 && !edgeLow(Math.floor((st.y + 1.2) / G.floorH), 0); }   // the lowest floor has none
// standing spot on the walkway nearest to (x, side), at floor level y=0 of the current anchor floor
function walkwaySpot() { const sg = st.z < 0 ? -1 : 1, x = Math.min(Math.max(st.x, 0.5), G.segLen - 0.5); return { x: isFinite(x) ? x : 5, z: sg * (railZ() + Math.min(1.2, G.walkway / 2)) }; }
function rescue(msg) { const w = walkwaySpot(); st.x = w.x; st.z = w.z; st.y = 0.03; pl.vx = pl.vy = pl.vz = 0; pl.falling = false; pl.fallFrom = null; pl.fallT = 0; pl.chose = false; pl.settle = 20; if (msg) toast(msg, 3000); recEvent('fall', 'rescue'); }
// after any teleport or restore: hold still until the collision boxes exist, then make sure there is floor under the player
function ensureSafe() {
  if (typeof fallQ !== 'undefined' && fallQ.shift) { fallQ.shift = 0; setFallOffset(0); }   // a new place replaces any floors still pending from a fall
  pl.vx = pl.vy = pl.vz = 0; pl.falling = false; pl.fallT = 0; pl.settle = 20;
  if (!COL.boxes.length || st.fly) return;
  if (Math.abs(st.z) < railZ()) { if (!edgeReady()) { EDGE.safe = true; return; } edgeTick(); }   // out over the chasm, as after a fall to the bottom: whether there is ground is known when the edges are (edges.js, edgeRequest)
  cellBoxes(); const h = plH();
  const stuck = hitAt(st.x, st.y, st.z, h) >= 0;
  let floor = false; for (let d = 0; d <= 1.2 && !floor; d += 0.1) if (hitAt(st.x, st.y - d - 0.02, st.z, 0.02) >= 0) floor = true;
  if (stuck || !floor) { const w = walkwaySpot(); st.x = w.x; st.z = w.z; st.y = 0.03; recEvent('safe', 'snapped'); }
}
function grabRail() {
  if (!pl.falling) return false;
  if (FF.on && canGrab()) return ffStop(grabRail);   // a fast fall first comes to rest at an exact floor
  if (!canGrab()) { toast('Too far from the railing to grab it. Use Wake in a bed.', 3000); return false; }
  const sg = st.z < 0 ? -1 : 1, H = G.floorH;
  st.z = sg * (railZ() + 0.45); st.y = Math.floor((st.y + 1.2) / H) * H + 0.02; pl.vy = 0; pl.vx = pl.vz = 0; pl.falling = false; pl.fallFrom = null; pl.fallT = 0;
  toast('You caught the railing and pulled yourself up.'); recEvent('fall', 'grab'); return true;
}
// the novella's rule: you wake in a bed at the next dawn, on the floor you fell from
function wakeInBed(msg) {
  const f = pl.fallFrom || { floor: st.floor, seg: st.seg, recipe: st.recipe, side: sideOf(st.z) };
  setPlace(f.floor, f.seg, f.recipe);
  const bed = TPL.objects.find(o => o.tag === 'bed' && o.solid) || TPL.objects.find(o => o.tag === 'bed');
  const e = bed ? eff(bed, TPL) : { p: [3.2, 0, -wallZ() - 3], s: [2, 1, 1] }, lx = e.p[0] - e.s[0] / 2 - 0.45, lz = e.p[2]; // standing at the foot of the bed, in the aisle
  st.x = f.side ? G.segLen - lx : lx; st.z = f.side ? -lz : lz; st.y = 0.02; st.yaw = f.side ? Math.PI : 0; st.pitch = 0;
  pl.vx = pl.vy = pl.vz = 0; pl.falling = false; pl.fallFrom = null; pl.fallT = 0; pl.crouch = false;
  const dawn = BabelTime.toDawn();
  ensureSafe();
  toast((typeof msg === 'string' ? msg + ' ' : dawn ? 'You wake in a bed at dawn. ' : 'You wake in a bed. ') + dayStr(st.time) + '.', 4500); recEvent('fall', 'wake'); updateHud(true);
}
function inStairwell() {
  const sw = TPL.objects.filter(o => o.tag === 'stairs' && o.solid); if (!sw.length) return false;   // the solid ones: the linings of the walls are turned, their sizes would reach into the bedroom
  const side = sideOf(st.z), lx = side ? G.segLen - st.x : st.x, lz = side ? -st.z : st.z;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  sw.forEach(o => { const e = eff(o, TPL); x0 = Math.min(x0, e.p[0] - e.s[0] / 2); x1 = Math.max(x1, e.p[0] + e.s[0] / 2); z0 = Math.min(z0, e.p[2] - e.s[2] / 2); z1 = Math.max(z1, e.p[2] + e.s[2] / 2); });
  const inX = v => v > x0 && v < x1; return (inX(lx) || inX(lx - G.segLen)) && lz > z0 && lz < z1;
}

// =====================================================================
// glowing bookmarked books: one instanced glow mesh plus far markers (no real lights)
// =====================================================================
const glow = { list: [], mesh: null, pts: null, find: null, placed: [] };
function glowTex() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = keptPen(c); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(pixelsOf(c)); }
function refreshGlows() {
  if (!scene3) return;
  if (!glow.mesh) {
    // coloured light laid over the spine (mixed, not added: it has to show on white books) that also feeds the bloom, and a soft spot above it, seen from afar
    glow.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.0375, GEO.BOOK.L + 0.004, 0.012), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, depthWrite: false, fog: false }), 64);
    glow.mesh.frustumCulled = false; glow.mesh.setColorAt(0, new THREE.Color(1, 1, 1)); glow.mesh.count = 0; scene.add(glow.mesh);   // with a colour from the start, or its shader is built without
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(64 * 3), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(64 * 3), 3));
    glow.pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 26, sizeAttenuation: false, map: glowTex(), vertexColors: true, transparent: true, depthTest: false, depthWrite: false, fog: false }));
    glow.pts.onBeforeRender = r => { glow.pts.material.size = 26 * T.pr / r.getPixelRatio(); };      // the picture is not as fine as the canvas
    glow.pts.frustumCulled = false; glow.pts.renderOrder = 5; scene.add(glow.pts);
  }
  const { SR, FR } = radii(), M = new THREE.Matrix4(), col = new THREE.Color(), P = glow.pts.geometry.attributes.position, C = glow.pts.geometry.attributes.color;
  let n = 0; glow.placed = [];
  const items = (T.glowOn ? glow.list : []).concat(glow.find ? [glow.find] : [], glow.find && glow.find.more || []);   // more: the other volumes of what was found; those near enough glow too
  for (const b of items) {
    if (n >= 64) break;
    const df = BM.sDiff(b.floor, st.floor), ds = BM.sDiff(b.seg, st.seg);
    if (!isFinite(df) || !isFinite(ds) || Math.abs(df) > FR || Math.abs(ds) > SR) continue;
    if (b.shelf >= G.layout.shelves || b.vol >= G.layout.perShelf) continue;
    const p = bookPoint(b.side, b.shelf, b.vol, ds, df);
    M.makeTranslation(p.x, p.y, p.z + (b.side ? 0.036 : -0.036)); glow.mesh.setMatrixAt(n, M);
    col.set(b.kind === 'find' || b.kind === 'also' ? '#ff8a3d' : T.glowColor); if (b.kind === 'also') col.lerp(new THREE.Color(1, 1, 1), 0.45); glow.mesh.setColorAt(n, col);
    P.setXYZ(n, p.x, p.y + 0.35, p.z + (b.side ? -0.15 : 0.15)); C.setXYZ(n, col.r, col.g, col.b);
    glow.placed.push({ b, p: p.clone(), ds, df }); n++;
  }
  glow.mesh.count = n; glow.mesh.instanceMatrix.needsUpdate = true; if (glow.mesh.instanceColor) glow.mesh.instanceColor.needsUpdate = true;
  glow.pts.geometry.setDrawRange(0, n); P.needsUpdate = true; C.needsUpdate = true;
}
function pulseGlows(t) { if (!glow.mesh) return; const k = 0.65 + 0.35 * Math.sin(t * 0.004); glow.mesh.material.opacity = 0.9 * k; glow.pts.material.opacity = 0.55 + 0.45 * k; }
// bookmarks keep their exact place in memory (side, floor, segment, shelf, book) once resolved
async function loadGlowList() {
  const out = [];
  for (const b of bookmarks) {
    if (b.vol == null) continue;
    try {
      await bmPlace(b);
      out.push({ side: b.side, shelf: b.shelf, vol: b.vol, floor: b._c.floor, seg: b._c.seg, kind: 'bm', name: b.name });
    } catch (e) { }
  }
  glow.list = out; refreshGlows();
}
