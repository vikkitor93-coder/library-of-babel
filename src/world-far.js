// =====================================================================
// the endless view. Only the player's own gallery nearby is real geometry; the facing gallery and everything further away is
// ray-cast per pixel in one full-screen pass drawn behind it: railing plane, floor, ceiling, shelves (the same bookshelf
// function as up close), the rest-area wall with rooms seen through its openings. Railing, ceiling and wall are pictures taken
// at start-up from the real geometry in the real light, so an edit in the segment editor shows at every distance.
// No fog, no fade, no draw distance: the lines run on into the vanishing point. Every floor and every column of light is drawn by itself, as far as pixels can show them;
// what repeats more finely than about two pixels is its true mean, because whatever a pixel shows of it would be a pattern that is not there (facade, LINES).
// =====================================================================
const FAR = { crop: true, level: 0, mesh: null, mat: null, on: true, pics: null, U: null, rails: null, occ: null };
const REAL = { SR: 1, FR: 1 };                     // real cells: own side, this many segments and floors each way
function aabbLocal(o, t) { // object AABB in segment-local frame (side 0)
  const M = objMatrix(o, t), b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], v = new THREE.Vector3();
  for (const p of partSizes(o, t)) {
    let x0 = p.lo[0], x1 = p.hi[0]; if (p.repeat) { const r = p.repeat, e = r.x0 + (r.n - 1) * r.dx; x1 += Math.max(r.x0, e); x0 += Math.min(r.x0, e); }
    for (let i = 0; i < 8; i++) { v.set(i & 1 ? x1 : x0, i & 2 ? p.hi[1] : p.lo[1], i & 4 ? p.hi[2] : p.lo[2]).applyMatrix4(M); b[0] = Math.min(b[0], v.x); b[1] = Math.min(b[1], v.y); b[2] = Math.min(b[2], v.z); b[3] = Math.max(b[3], v.x); b[4] = Math.max(b[4], v.y); b[5] = Math.max(b[5], v.z); }
  }
  return b;
}
// behind the gallery wall (rooms, stairwell): real only near the player
function isInterior(o, t, bb) { bb = bb || aabbLocal(o, t); return bb[5] <= -(t.g.chasm / 2 + t.g.walkway) - 0.05; }
// what the far view needs to know about the segment: openings, the rooms behind them, beds
const farLayout = t => runAll(farLayoutSteps(t));
function* farLayoutSteps(t) {
  const g = t.g, R = g.chasm / 2, W = g.chasm / 2 + g.walkway, L = g.segLen;
  const objs = t.objects.map(o => ({ o, b: aabbLocal(o, t) }));
  yield; const sh = SEGT.shelvesOf(t), se = eff(sh, t), shX0 = se.p[0] - se.s[0] / 2, shX1 = se.p[0] + se.s[0] / 2, shZ = -(se.p[2] + se.s[2] / 2);
  const wallFace = objs.filter(x => x.o.solid && !isInterior(x.o, t, x.b) && x.b[2] < -W + 0.05 && x.b[5] > -W - 0.05 && x.o.fit !== 'segwalk');
  const covered = (x, y) => wallFace.some(w => x > w.b[0] && x < w.b[3] && y > w.b[1] && y < w.b[4]);
  const openings = []; let cur = null;
  for (let x = 0.025; x < Math.min(L, shX0 > 0.5 ? shX0 : L); x += 0.05) {
    const open = !covered(x, 1.0) && !(x > shX0 && x < shX1);
    if (open && !cur) cur = { x0: x - 0.025, x1: x + 0.025 }; else if (open) cur.x1 = x + 0.025; else if (cur) { openings.push(cur); cur = null; }
  }
  if (cur) openings.push(cur); yield;
  const inner = objs.filter(x => x.b[2] < -W - 0.3 && x.b[5] <= -W + 0.05);
  openings.forEach(op => {
    let top = 2.2; for (let y = 1.0; y < g.floorH; y += 0.05) if (covered((op.x0 + op.x1) / 2, y)) { top = y; break; } op.top = top;
    const cx = (op.x0 + op.x1) / 2, mine = inner.filter(x => x.b[0] < cx && x.b[3] > cx && x.o.solid && x.b[4] - x.b[1] < 0.35 && x.b[4] < 0.1);
    let x0 = op.x0, x1 = op.x1, depth = 3, ceil = g.floorH - 0.3;
    mine.forEach(f => { x0 = Math.min(x0, f.b[0]); x1 = Math.max(x1, f.b[3]); });
    inner.filter(x => x.b[0] < cx && x.b[3] > cx && x.o.solid).forEach(f => depth = Math.max(depth, -W - f.b[2]));
    inner.filter(x => x.b[0] < cx && x.b[3] > cx && x.b[4] - x.b[1] < 0.35 && x.b[1] > 2.0 && x.b[1] < 3.6).forEach(c => ceil = Math.min(ceil, c.b[1]));
    const walls = inner.filter(x => x.o.solid && x.b[4] - x.b[1] > 1.5 && x.b[5] - x.b[2] > 2 && x.b[3] - x.b[0] < 0.4);
    walls.forEach(w => { const wx = (w.b[0] + w.b[3]) / 2; if (wx < op.x0 + 0.01 && wx > x0 - 0.3) x0 = Math.max(x0, w.b[3]); if (wx > op.x1 - 0.01 && wx < x1 + 0.3) x1 = Math.min(x1, w.b[0]); });
    const cross = inner.filter(x => x.o.solid && x.o.inter !== 'door' && x.b[0] < op.x1 + 0.6 && x.b[3] > op.x0 && x.b[5] - x.b[2] < 0.4 && -W - x.b[5] > 0.5 && x.b[4] > 1.5 && x.b[1] < 0.3); cross.forEach(p => { depth = Math.min(depth, -W - p.b[5]); });
    Object.assign(op, { rx0: Math.min(x0, op.x0), rx1: Math.max(x1, op.x1), depth: Math.min(depth, 40), ceil: Math.max(op.top, ceil), stairs: inner.some(x => x.o.type === 'stairs' && x.b[0] < op.x1 + 1 && x.b[3] > op.x0 - 1.5) });
  });
  const beds = objs.filter(x => x.o.tag === 'bed' && x.o.solid && isInterior(x.o, t, x.b)).slice(0, 8).map(x => [x.b[0], x.b[3], -W - x.b[5], -W - x.b[2], x.b[4]]);
  return { R, W, L, H: g.floorH, shX0, shX1, shZ, openings: openings.slice(0, 4), beds, wallFace, objs };
}

// ---------- pictures of the real geometry ----------
// straight-on view of a piece of the segment. box: [x0, x1, a0, a1] across (a = y, or z for the ceiling); depth from zn to zf.
// dir: 'wall' looks at the wall, 'back' looks out over the chasm, 'up' looks at the ceiling. Written as linear light, square-root coded.
function* farPicture(rt, objs, t, box, zn, zf, dir, keep) { // keep: hold on to the pieces and return a function that takes the picture again (clock, day sign)
  const scn = farPicture.scn || (farPicture.scn = new THREE.Scene()), made = [];
  for (const o of objs) {
    yield; const om = objMatrix(o, t), px = om.elements[12];
    const have = PART.t === t && PART.geo && PART.geo.get(o);      // while the library is being built its shapes are there already (libSteps), else they are made for this
    (have || lkBaked(o, SEGT.matSrc(o, t), partsFor(o, t, true))).forEach(p => {
      let geo = p.geo; if (p.books || p.mat.opacity < 0.5) return;   // clear glass would be written into the picture as solid: it hid the face of the clock
      if (p.repeat) { const r = p.repeat, i0 = Math.max(0, Math.ceil((box[0] - 0.6 - px - r.x0) / r.dx)), i1 = Math.min(r.n - 1, Math.floor((box[1] + 0.6 - px - r.x0) / r.dx)); if (i1 < i0) return; geo = spread(geo, { x0: r.x0 + i0 * r.dx, dx: r.dx, n: i1 - i0 + 1, skip: r.skip && r.skip.map(i => i - i0) }); }
      if (!p.done) geo.applyMatrix4(om); else if (p.live && keep) geo = geo.clone(); const m = new THREE.Mesh(geo, p.mat); m.frustumCulled = false; if (p.live && !keep) m.userData.live = true; made.push(m);
    });
  }
  const w = box[1] - box[0], h = box[3] - box[2], cx = (box[0] + box[1]) / 2, cy = (box[2] + box[3]) / 2, cam = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0.001, Math.abs(zf - zn));
  if (dir === 'up') { cam.position.set(cx, zn, cy); cam.up.set(0, 0, -1); cam.lookAt(cx, zn + 1, cy); }   // image top = towards the wall
  else { cam.position.set(cx, cy, zn); cam.lookAt(cx, cy, zn + (dir === 'back' ? 1 : -1)); }
  cam.updateMatrixWorld(); const shoot = () => { made.forEach(m => scn.add(m)); const U = LK.U, was = { d: U.uDay.value.clone(), n: U.uNight.value.clone(), l: U.uLampC.value.map(v => v.clone()), z: U.uGS.value.z, nd: U.uNDyn.value, w: U.uGS.value.w, y: U.uLowY.value, q: U.uQ.value };
  U.uDay.value.set(1, 1, 1); U.uNight.value.set(0, 0, 0); U.uLampC.value.forEach(v => v.set(0, 0, 0)); U.uGS.value.z = 1; U.uGS.value.w = 1; U.uNDyn.value = 0; U.uLowY.value = -1e9; U.uQ.value = 2;      // always in full detail, as at the start: taken again at a coarser step of Auto (after a lost picture, or Safe) the red of the handrails across the chasm was gone
  const cc = renderer.getClearColor(new THREE.Color()).clone(), ca = renderer.getClearAlpha(), prt = renderer.getRenderTarget();
  renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scn, cam); renderer.setRenderTarget(prt); renderer.setClearColor(cc, ca);
  U.uDay.value.copy(was.d); U.uNight.value.copy(was.n); U.uLampC.value.forEach((v, i) => v.copy(was.l[i])); U.uGS.value.z = was.z; U.uGS.value.w = was.w; U.uNDyn.value = was.nd; U.uLowY.value = was.y; U.uQ.value = was.q;
  made.forEach(m => scn.remove(m)); };
  yield; if (!START.done && !waited()) for (const m of made) { // the first use of a shader and large shapes take the driver long: one after the other, each into a tiny picture, before the picture itself
    if (farPicture.used.has(m.material) && m.geometry.attributes.position.count < 2500) continue; farPicture.used.add(m.material); drawOnce(m, farPicture.rt || (farPicture.rt = new THREE.WebGLRenderTarget(16, 16)), cam); yield; }
  FAR.shots = (FAR.shots || 0) + 1; shoot(); const away = l => l.forEach(m => { if (!m.userData.live) m.geometry.dispose(); }); if (keep) { if (keep.old) away(keep.old); keep.old = made; return shoot; } away(made); return null;
}
farPicture.used = new WeakSet();
const farRT = (w, h) => new THREE.WebGLRenderTarget(w, h, { format: THREE.RGBAFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: 8, stencilBuffer: false });
const PIC = { rail: [4.92, 16, -0.47, 1.93], rest: [-0.2, 3.45, 0, 4.0], bay: [0, 3.048, 0, 4.0], ceil: [4.92, 3.2, 0, 0] };   // x from, width, y from, height
const farPics = () => FAR.pics || (FAR.pics = { rail: farRT(2048, 256), back: farRT(2048, 256), rest: farRT(512, 576), bay: farRT(512, 672), ceil: farRT(512, 512) });
const runAll = g => { let r; do r = g.next(); while (!r.done); return r.value; };   // building in steps: at the start with pauses in between (LK.boot3D), otherwise in one go
function farPictures(t, lay) { runAll(farPicSteps(t, lay)); }
function* farPicSteps(t, lay) {
  const g = t.g, H = g.floorH, R = lay.R, W = lay.W, P = farPics();
  PIC.rest[3] = PIC.bay[3] = H - 0.3; PIC.bay[0] = lay.shX0 + 3.048;
  const has = (b, x0, x1, y0, y1, z0, z1) => b[3] > x0 && b[0] < x1 && b[4] > y0 && b[1] < y1 && b[5] > z0 && b[2] < z1, pick = (x0, x1, y0, y1, z0, z1) => lay.objs.filter(x => has(x.b, x0, x1, y0, y1, z0, z1) && x.o.inter !== 'mirror').map(x => x.o), along = o => o.fit === 'seg' || o.fit === 'segwalk';
  const rr = PIC.rail, rb = [rr[0], rr[0] + rr[1], rr[2], rr[2] + rr[3]], railO = pick(rb[0], rb[1], rb[2], rb[3], -R - 0.3, -R + 0.5).filter(along);
  yield* farPicture(P.rail, railO, t, rb, -R + 0.6, -R - 0.28); yield;
  yield* farPicture(P.back, railO.filter(o => o.fit !== 'segwalk'), t, rb, -R - 0.28, -R + 0.6, 'back'); yield;
  const re = PIC.rest, eb = [re[0], re[0] + re[1], 0, H - 0.3]; FAR.restAgain = yield* farPicture(P.rest, pick(eb[0], eb[1], 0.02, H - 0.3, -W - 0.06, -W + 1.1).filter(o => !along(o)), t, eb, -W + 1.1, -W - 0.05, 'wall', FAR.restKeep = FAR.restKeep || {}); FAR.restMin = Math.floor(st.time / 5); yield;
  const ba = PIC.bay, bb = [ba[0], ba[0] + ba[1], 0, H - 0.3]; yield* farPicture(P.bay, pick(bb[0], bb[1], 0, H - 0.3, -lay.shZ - 0.05, -W + 1.1).filter(o => !along(o)), t, bb, -W + 1.1, -lay.shZ - 0.045); yield;
  const ce = PIC.ceil, cb = [ce[0], ce[0] + ce[1], -W, -R]; yield* farPicture(P.ceil, pick(cb[0], cb[1], H - 0.7, H - 0.29, -W, -R + 0.05).filter(o => along(o) && o.fit !== 'segwalk').concat(t.objects.filter(o => o.fit === 'segwalk' && o.solid).map(o => Object.assign({}, o, { pos: [o.pos[0], o.pos[1] + H, o.pos[2]] }))), t, cb, H - 0.62, H + 0.05, 'up');
}

// the lowest floor has no railing (edges.js, edgeLow). uEdge.zw: from where on, and which way, the floor above it is the lowest
const FAR_LOW = `float lowest(float x) { return uBnd.z + ((x - uEdge.z) * uEdge.w > 0.0 ? uG.y : 0.0) + 0.1; }
`;
// What repeats: floors, rest areas, beams, boards. Its mean over a pixel is worked out exactly, never sampled. n: how many of them there are to a pixel. Up to four pixels for one the filter is
// as wide as a pixel; then half as wide as one of them, which leaves the lines themselves and nothing finer (that would come out as a pattern of its own: the pixels are too coarse for it);
// and from two pixels on there is nothing left but the mean, for finer lines cannot be shown at all
const LINES = `
uniform float uSee;      // from dusk to dawn through the glass (from 1.3x on: 1): the lamps' light where it truly falls. Without a glass it is gathered into even columns (see shx below)
// How far behind the railing lies what a ray of slope m shows that comes in at height yy over the floor: ceiling, wall or floor. fy: floors to a pixel, for small ones the mean. The front of the floor edge: 0
float seenAt(float yy, float m, float fy) { float D = uG.w - uG.z, t = uG.y - 0.36, M = max(abs(m), 1e-3), w = max(0.0, t - M * D) / t; return mix(clamp((m > 0.0 ? t - yy : yy) / M, 0.0, D), w * D + (1.0 - w) * 0.5 * min(D, t / M), smoothstep(0.15, 0.4, fy)); }
float lines(float n) { return 1.0 - smoothstep(0.42, 0.52, n); }                                      // how much of the lines is left
float wideAs(float n) { return mix(min(n, 1.0), 0.5, smoothstep(0.18, 0.34, n)); }                                    // how wide the filter is, measured in what repeats. Never from more than 1: beside the line of the vanishing points n has no end, many chips work out mix(a, b, 1) as a + (b - a), and from 2^23 on that is 0 instead of .5: a filter of no width, 0 / 0, a black pixel
float colI(float x) { return 0.5 * (x / (1.0 + x * x) + atan(x)); }                                                     // the profile across a column of light, 1 / (1 + x x)^2, added up from its middle
float zoneC(float x) { float i = floor(x + 0.5), e = 0.5 * uG.x / 1.9; return (2.0 * i * colI(e) + colI((x - i) * 2.0 * e)) / (2.0 * e); }       // the light of all columns, added up along the gallery
// Rest areas so close together that a pixel holds a good part of one and more: the light of their lamps goes over into the even colour of the distance. p: rest areas to a pixel. The mean of the light itself would
// be right for a camera, but an eye takes a dark wall with thin bright lines on it for dark: beside them that mean stood as a pale band with an edge. So by night the share of the lit part is taken of the
// colours as they are seen (their roots), beginning where the lines are still wide apart
float lampsOff(float p) { return smoothstep(0.12, 0.46, p) * (1.0 - clamp(uGS.w, 0.0, 1.0)); }
float lampsLeft(float p) { return lines(p) * (1.0 - 0.94 * smoothstep(0.16, 0.48, p) * (1.0 - clamp(uGS.w, 0.0, 1.0))); }      // how much of the single columns is still to be seen: they fade out slowly
float zoneI(float x, float w) { float i = floor(x); return i * w + min(x - i, w); }
float band(float x, float n, float a, float b) { float w = clamp(b - a, 0.0, 1.0), h = 0.5 * wideAs(max(n, 1e-4)); x -= a; return mix(w, (zoneI(x + h, w) - zoneI(x - h, w)) / (2.0 * h), lines(n)); }      // how much of a pixel at x is taken by what goes from a to b and comes again at every whole number
`;
// The facing gallery from far off, out of the table (FTAB). Used by the far view, and once more at the screen's own resolution by the last pass (look.js, POST)
const FAR_LINES = `
uniform sampler2D tFac;
// how much of a pixel is rest area (by day), or how much light of their lamps falls into it (at night). x: place in segments, the rest area begins at 0; xc: from the middle of the light, p: segments to a pixel
float zoneS(float x, float xc, float p) { float w = uShelf.z / uG.x, h = 0.5 * wideAs(max(p, 1e-4)), k = lines(p), z = 0.0, c = 0.0; if (uGS.w > 0.01) z = band(x, p, 0.0, w);
  if (uGS.w < 0.99) c = mix(zoneC(0.5) * 2.0, (zoneC(xc + h) - zoneC(xc - h)) / (2.0 * h), lampsLeft(p)); return clamp(mix(c, z, uGS.w), 0.0, 1.0); }
vec3 facRead(float ph, float row, float lv) { float l0 = floor(lv); vec3 q = mix(texture2DLodEXT(tFac, vec2(ph, (l0 * 256.0 + row) / 2304.0), 0.0).rgb, texture2DLodEXT(tFac, vec2(ph, (min(5.0, l0 + 1.0) * 256.0 + row) / 2304.0), 0.0).rgb, lv - l0); return q * q; }
vec3 facEmpty(float ph, float row, float lv) { float l0 = floor(lv); vec3 q = mix(texture2DLodEXT(tFac, vec2(ph, (1536.0 + l0 * 128.0 + row) / 2304.0), 0.0).rgb, texture2DLodEXT(tFac, vec2(ph, (1536.0 + min(5.0, l0 + 1.0) * 128.0 + row) / 2304.0), 0.0).rgb, lv - l0); return q * q; }
vec3 facMix(float ph, float r, float lv, float z, float e, float s) { vec3 c = vec3(0.0); if (z < 0.999) { c = facRead(ph, r, lv); if (e > 0.001) c = mix(c, facEmpty(ph, r, lv), e); } if (z < 0.001) return c; vec3 a = facRead(ph, 128.0 + r, lv), q = mix(c, a, z); if (s > 0.0) { a = mix(sqrt(max(c, 0.0)), sqrt(max(a, 0.0)), z); q = mix(q, a * a, s); } return q; }      // z: share of the rest areas, e: of galleries without books, s: lampsOff, half of it without a glass, where the columns are even and bright from top to bottom
// yy, xl: place on floor k of segment si; m: slope of the ray, sx: how far it moves along per metre of depth (shx); fy, fx: floors and segments in a pixel; X: place along the gallery in segments (after the last book)
vec3 facade(float yy, float xl, float k, float X, float sx, float m, float fy, float fx) {
  float r = clamp((m < 0.0 ? -1.0 : 1.0) * log(abs(m) + sqrt(m * m + 1.0)) / 4.78756 * 63.5 + 64.0, 0.5, 127.5), ph = yy / uG.y, D = uG.w - uG.z, xw = (xl + sx * D) / uG.x, x0 = (xl - mix(0.5 * uShelf.z, uLampP[0].x, uSee)) / uG.x, z = zoneS(xw, x0 + sx * mix(D, seenAt(yy, m, fy), uSee) / uG.x, fx), cv = clamp(yy / max(fy * uG.y, 1e-3) + 0.5, 0.0, 1.0);      // the true slope: held at 4 (as it was) the floors near the line of the vanishing points were much too pale looking up and too grey looking down, and that looked like haze
  if (uSee > 0.0 && cv < 1.0 && fy < 0.4) z = mix(zoneS(xw, x0 + sx * mix(D, 0.0, uSee) / uG.x, fx), z, max(cv, smoothstep(0.15, 0.4, fy)));      // at the edge of the floor the light of both, before it and behind it, each by its share of the pixel. Looked up at a depth between them, the edge met the light of the lamp somewhere, and there stood a single bright dot
  // the table holds tents, as wide as 1/32 .. 1 floor to each side. 3/4 of a pixel is as sharp as a pixel itself, half a floor leaves only the lines (LINES), a whole one the mean
  float w = smoothstep(0.18, 0.34, fy), lv = clamp(log2(max(mix(0.75 * min(fy, 1.0), 0.5, w), 1e-4)) + 5.0, 0.0, 4.0), g = lines(fy) * (1.0 + 0.57 * w), s = lampsOff(fx) * mix(0.55, 1.0, uSee), e = uEmD.z > 0.5 ? emShare(vec2(X, k + uEmD.w + (yy - uPRail.z) / uG.y), vec2(max(0.5 * fx, 1e-4), max(0.5 * fy, 1e-3))) : 0.0;
  if (g < 0.01) return facMix(ph, r, 5.0, z, e, s); vec3 c = facMix(ph, r, lv, z, e, s); if (w < 0.01) return c; vec3 a = facMix(ph, r, 5.0, z, e, s); return max(a + g * (c - a), 0.0);
}
// the whole way to it, for the last pass. d: the ray, dx, dy: its change from one pixel to the next
uniform vec3 uAEye;
vec3 farAgain(vec3 d, vec3 dx, vec3 dy) {
  vec3 o = uAEye; if (abs(d.z) < 1e-6) d.z = 1e-6;
  float s = d.z > 0.0 ? 1.0 : -1.0; if (abs(o.z) > uG.z) { s = o.z > 0.0 ? -1.0 : 1.0; d.z = s * max(s * d.z, 1e-6); }      // from the walkway: always across, also for a pixel just beside the line where the far side ends
  float t = (s * uG.z - o.z) / d.z, L = uG.x, H = uG.y; vec3 q = o + d * t, gx = t * (dx - d * (dx.z / d.z)), gy = t * (dy - d * (dy.z / d.z)); float k = floor((q.y - uPRail.z) / H), xl = mod(q.x, L); if (s > 0.0) xl = L - xl;
  return facade(q.y - k * H, xl, k, (o.x + d.x * (s * uG.w - o.z) / d.z) / L, -s * d.x / abs(d.z), d.y / abs(d.z), length(vec2(gx.y, gy.y)) / H, length(vec2(gx.x, gy.x)) / L * (s * uG.w - o.z) / (s * uG.z - o.z)) * lkDim(t * length(d));
}
`;
const FAR_LIB = LINES + `
#define MARB ${LK.FINISH.marble.m.toFixed(4)}
#define MARBN vec3(${new THREE.Color(LK.FINISH.marble.tint).multiplyScalar(LK.FINISH.marble.gain).toArray().map(v => (v * (v * (v * 0.305306011 + 0.682171111) + 0.012522878)).toFixed(4)).join(', ')})
#define CARPM ${LK.FINISH.carpet.m.toFixed(4)}
#define CARPTINT vec3(${new THREE.Color(LK.FINISH.carpet.tint).toArray().map(v => Math.pow(v, 2.2).toFixed(4)).join(', ')})

uniform sampler2D tRail, tRest, tBay, tCeil, tMarble, tCarpet;
uniform vec4 uPRest, uPBay, uPCeil;             // x from, 1/width, y from, 1/height
uniform vec4 uRep;                              // player x, reach of the real pieces, own side, on
uniform vec4 uReal;                             // real cells: segments, floors, own side
uniform vec4 uRun;                              // carpet: from, to (from the railing plane)
uniform vec4 uKio;                              // kiosk: x from, x to, height, from the railing plane (front); 0.7 deep
uniform vec4 uSign;                             // day sign: x, y, half sizes
uniform vec4 uPost;                             // the railing: the first post, every so many metres; the first baluster, every so many metres
vec3 gD, gDX, gDY;                              // ray and its change per pixel
// Straight light: the rest areas stand exactly above each other, so their light must be a dead straight column. But from floor to floor another depth is
// seen (the arches on the wall, the ceiling, only the slab edge), and at a slant 3 m of depth move the light far along the gallery: the column would bow.
// So for everything seen across the chasm the light is looked up where the ray would meet the gallery wall. shx: how far this ray moves along per metre of depth
// slt: 0 looking straight across .. 1 at a slant. There a lamp lights its column evenly from top to bottom and only as wide as the rest area, round its middle (farLamp), or the
// brightest spot would wander along the slanted ledges and the column look like a rope. 2: the table, which stores the light in the middle of the column
// Through the glass (uSee) floors are large in the picture and the column would stand before them like a tube of light: there the light is looked up where it falls. shg, sltg: the slant itself, shm: how steep, colZ, colX: at which
// depth and where along the gallery the column stands
float shx, slt, lpH, shg, shm, sltg, colZ, colX;     // lpH: half a pixel, in metres along the gallery wall
float colK(float d, float h) { h = max(h, 0.05) / uG.x; d /= uG.x; return mix(zoneC(0.5) * 2.0, (zoneC(d + h) - zoneC(d - h)) / (2.0 * h), lampsLeft(2.0 * h)); }       // and averaged over a pixel: d metres from the middle, h half a pixel. The same in the exact part and in the table, so a column has one width from the floor to the vanishing point
void slant(vec3 D) { float z = max(abs(D.z), 1e-6); shg = D.x / z; shm = D.y / z; sltg = smoothstep(0.7, 2.2, length(D.xy) / z); shx = shg * (1.0 - uSee); slt = sltg * (1.0 - uSee); colZ = uG.w; colX = 0.5 * uShelf.z; }                 // D: the ray in the frame of the gallery it meets
float lpA(vec3 P) { if (slt > 1.5) return uLampP[0].x; float x = shx == 0.0 ? P.x : mod(P.x + shx * (colZ + P.z), uG.x); return x > 0.5 * uG.x ? x - uG.x : x; }     // place along the gallery (rest area at 0 .. 3) where to look up lamp light
vec3 farLamp(float A, vec3 lit, vec3 mid) { float s = min(slt, 1.0); return mix(lit, (0.4 * lkSoft(mid) + 0.36 * uLampC[0]) * (slt > 1.5 ? 1.0 : colK(A - mix(uLampP[0].x, colX, s), lpH)), s); }     // lit: true light at this place, mid: in the middle of the column
void lim(inout vec2 a, inout vec2 b) { float la = length(a), lb = length(b), m = max(la, lb) * 0.13;
#ifdef FARSHELF
  if (uTab.x < -0.5) { m = min(la, lb) / 0.13; if (la > m) a *= m / la; if (lb > m) b *= m / lb; return; }      // the reference: a shorter sample instead of a wider one, it has enough of them
#endif
  if (la < m) a = la > 1e-9 ? a * (m / la) : vec2(m, 0.0); if (lb < m) b = lb > 1e-9 ? b * (m / lb) : vec2(0.0, m); }
vec4 pic(sampler2D t, vec2 uv, vec2 a, vec2 b) { lim(a, b); vec4 c = texture2DGradEXT(t, uv, a, b); vec3 q = c.rgb / max(c.a, 0.004); return vec4(q * q * 2.0, c.a); }
// a picture was taken in plain day light: relight it for now (day level, night, the hall lamp)
vec3 relight(vec3 c, vec3 P, vec3 n) {
  vec3 k = uDay + uNight * 0.75; float A = lpA(P), d = abs(A - uLampP[0].x);
  if (d < uLampP[0].w || lpH > 3.0) { vec3 lit = vec3(0.0), mid = lit; if (slt < 0.99) lit = lkSoft(lampAt(vec3(A, P.yz), n, uLampP[0], uLampC[0], 0.35) * 1.5 + uLampC[0] * 0.05 * exp(-d * 0.35)); if (slt > 0.01) mid = lampAt(vec3(uLampP[0].x, P.yz), n, uLampP[0], uLampC[0], 0.35) * 1.5; k += farLamp(A, lit, mid); }
  return c * k;
}
// light in a gallery across the chasm: like giGallery, but the lamps' part is looked up at the wall (lpA); the daylight and the contact shadows stay in their true place
vec3 patchLamp(float A, float v, vec3 n, vec3 P, bool flat1) {
  float pa = (A - uGR.x) * uGR.y, pb = 0.0; vec3 la = vec3(0.0);
  if (flat1 && pa > 0.0 && pa < 1.0) { vec4 pr = texture2DLodEXT(tGR, vec2(pa, v), 0.0); pb = smoothstep(0.0, 0.07, min(pa, 1.0 - pa)); pr *= pr * uGS.x; la = pb * (pr.g * uLampC[0] + pr.b * uLampC[1] + pr.a * uLampC[2]); }
  if (pb < 1.0 && abs(A - uLampP[0].x) < uLampP[0].w) la += (lampAt(vec3(A, P.yz), n, uLampP[0], uLampC[0], 0.25) * 1.6 + uLampC[0] * 0.05 * exp(-abs(A - uLampP[0].x) * 0.35)) * (1.0 - pb);
  return la;
}
vec3 giFar(vec3 n, vec3 P) {
  if (shx == 0.0 && slt == 0.0) return giGallery(n, P);
  float X = P.x > 0.5 * uG.x ? P.x - uG.x : P.x, W = -P.z, A = lpA(P); if (X > -0.19 && X < uShelf.z + 0.16 && abs(n.y) < 0.6) W = min(W, uShelf.x - 0.08);
  vec3 e = giRaw(n, W, P.y, 0.0), lit = vec3(0.0), mid = lit; float pu = (X - uGR.x) * uGR.y, v = clamp((W - uG.z) / (uG.w - uG.z), 0.0157, 0.9843) * 0.5 + (n.y > 0.0 ? 0.0 : 0.5);
  bool flat1 = uGR.z > 0.5 && abs(n.y) > 0.6 && W > uG.z && (n.y > 0.0 ? abs(P.y) < 0.1 : P.y > 3.6 || P.y < -0.25);
  if (flat1 && uGS.w > 0.01 && pu > 0.0 && pu < 1.0) e *= texture2DLodEXT(tGR, vec2(pu, v), 0.0).r * 1.992;
  if (abs(A - uLampP[0].x) < 14.0 || lpH > 3.0) { if (slt < 0.99) lit = lkSoft(patchLamp(A, v, n, P, flat1)); if (slt > 0.01) mid = patchLamp(uLampP[0].x, v, n, P, flat1); lit = farLamp(A, lit, mid); }
  return lkFill(e) * uDay + uNight * (0.45 + 0.55 * min(1.5, lum(e))) + lit;
}
// Long lines far along our own gallery: the beams of the ceiling, closer and closer together, and the shadows under the shelf boards. Exactly averaged over a pixel (LINES), so they
// run on into the vanishing point and end in their mean. u: place in lines (one in the middle of every whole number), p: lines to a pixel, w: half its width, k: how dark. Gives the share
// of the pixel the dark lines take, and how bright it is between them and in them: mixed after the tone curve, as the eye does it (tone2), or they would get paler and paler with distance
vec3 ownLines(float u, float p, float w, float k) { return vec3(band(u, p, 0.5 - w, 0.5 + w), 1.0 + 2.0 * w * k, 1.0 + 2.0 * w * k - k); }
vec3 tone2(vec3 c, vec3 add, vec3 l) { return l.x > 0.0 ? mix(lkTone(c * l.y + add), lkTone(c * l.z + add), l.x) : lkTone(c * l.y + add); }
#define OWNCEIL ((uDay * 0.80 + uNight * 1.0) / (uDay + uNight * 0.75 + 1e-4))
vec3 ownBeams(float x, float fx) { return ownLines((x - 0.12) / 3.2 + 0.5, fx / 3.2, 0.16, 0.75); }
// Our own ceiling at a very low slant: a pixel is many times longer than wide there, and a texture is never read more than eight times finer one way than the other, so everything across the
// gallery was blurred too. Four reads, one for each quarter of the piece that repeats
vec3 ceilPic(vec2 uv, vec2 a, vec2 b) {
  float n = max(abs(a.x), abs(b.x)), w = smoothstep(0.2, 0.5, n); vec3 c = vec3(0.0); if (w < 0.999) c = pic(tCeil, uv, a, b).rgb; if (w < 0.001) return c;
  a.x = clamp(a.x, -0.25, 0.25); b.x = clamp(b.x, -0.25, 0.25); vec3 s = vec3(0.0); for (int i = 0; i < 4; i++) s += pic(tCeil, uv + vec2(0.25 * float(i), 0.0), a, b).rgb; return mix(c, 0.25 * s, w); }
vec4 railPic(float xl, float y, vec2 gx, vec2 gy, float back) {
  vec2 s = vec2(uPRail.y, uPRail.w), uv = (vec2(xl, y) - uPRail.xz) * s; uv.y = clamp(uv.y, 0.004, 0.996);
  if (back > 0.5) return pic(tBack, vec2(1.0 - uv.x, uv.y), vec2(-gx.x, gx.y) * s, vec2(-gy.x, gy.y) * s);
  return pic(tRail, uv, gx * s, gy * s); }
// The railing across the chasm. Its picture is flat, and at a slant the balusters in it are thin lines with holes between them; the real ones are round, and stand one behind the other as a closed row (railOwn).
// Through the glass at night one sees it: by the light of a lamp the lines stood there like hairs. So every baluster, and every ball on a post, is looked up as wide as it is from every side,
// and where there are many to a pixel their mean covers as much more
// The picture of the ceiling was taken by day: at night the strip of light in it is no lighter than the stone beside it (z: from the middle of the chasm, f: half a pixel). Without a glass it stays a fine pale line, as one knows it
vec3 stripOff(vec3 c, float z, float f) { return max(c - uSee * 0.85 * clamp((min(z + f, uStrip.x + 0.085) - max(z - f, uStrip.x - 0.085)) / (2.0 * f), 0.0, 1.0), min(c, vec3(0.12))); }
vec3 railN() { return mix(vec3(0.0, 0.0, 1.0), normalize(vec3(-shg, 0.0, 1.0)), uSee); }      // which way it faces: round, so towards the eye
vec4 railFar(float xl, float y, vec2 gx, vec2 gy) {
  float a = 1.0, h = y; if (uSee > 0.0 && uPost.y > 0.0 && y > 0.04 && (y < 1.0 || y > 1.135)) { bool low = y < 1.0;
    float f = max(length(vec2(gx.x, gy.x)), 1e-5), c = mix(1.0, 1.0 / sqrt(1.0 + shg * shg), uSee), s = low ? uPost.w : uPost.y, w = smoothstep(0.3, 0.8, f / s), k = mix(c, 1.0, w), b = uPost.x + floor((xl - uPost.x) / uPost.y + 0.5) * uPost.y, q = mix(1.0, 1.0 / (1.0 + abs(shg)), uSee) * (xl - b);
    bool post = low && abs(q) < mix(0.16, 0.118, uSee); if (low && !post) b = uPost.z + floor((xl - uPost.z) / uPost.w + 0.5) * uPost.w;      // a post is square, as wide as its front and its side together: up to its very edge no baluster, or a slit of light would stand there
    y -= (xl - b) * shg * shm / (1.0 + shg * shg) * (1.0 - w) * uSee; y = low ? clamp(y, 0.04, 0.999) : max(y, 1.135);      // how high the ray is where it passes the middle of it
    xl = b + mix(post ? mix(q, clamp(q, -0.085, 0.085), uSee) : (xl - b) * c, xl - b, w); k = min(k, s * 4.0 / f); gx.x *= k; gy.x *= k; a = mix(1.0, 1.0 / c, w); }
  vec4 r = railPic(xl, y, gx, gy, 0.0); r.a = min(1.0, r.a * a); if (h > -0.08 && h < 1.1) r.a = max(r.a, uSee * max(h < 0.056 ? 1.0 : h < 1.0 ? smoothstep(2.0, 4.0, abs(shg)) : 0.0, h > 0.94 ? smoothstep(0.1, 0.4, abs(shm)) : 0.0)); return r; }
  // no light where none comes through: under the balusters, at a slant between them (they stand closer than they are thick), and in the slit between the cap and the pipe over it, but seen level
// Our own railing seen from the walkway. The picture is flat, and along the gallery it is seen at a slant: its balusters and posts would be squeezed to thin lines with holes
// between them, where the real ones, which are round, stand one behind the other as a closed white row. So every baluster and every post is looked up at the place
// where this ray passes it: a round one is as wide from every side, a square one a little wider. d: the ray's direction in the frame of the gallery.
// al: how much of it is shown, of the balusters, the posts, and what runs on between them (pipe, cap, foot): where the real ones still stand it comes in over them (RAIL_FS)
#define RAILN 1.18
vec4 railOwn(float xl, float y, vec2 gx, vec2 gy, vec3 d, vec3 al) {
  if (uPost.y <= 0.0) return railPic(xl, y, gx, gy, 1.0) * vec4(1.0, 1.0, 1.0, al.x);
  vec3 nk = (uDay + uNight * RAILN) / (uDay + uNight * 0.75 + 1e-4);      // relight() is meant for what is seen across the chasm; on this side the walls send more of the night back
  vec2 h = abs(d.xz) / max(length(d.xz), 1e-6); float fx = max(length(vec2(gx.x, gy.x)), 1e-5), c = max(h.y, 0.004), b = uPost.z + floor((xl - uPost.z) / uPost.w + 0.5) * uPost.w, p = uPost.x + floor((xl - uPost.x) / uPost.y + 0.5) * uPost.y, k = y < 1.135 ? c / (c + h.x) : c, t = (xl - p) * k;
  vec4 r = railPic(b + (xl - b) * c, y, gx * vec2(c, 1.0), gy * vec2(c, 1.0), 1.0); float q = fx / uPost.w, w = smoothstep(0.3, 0.8, q); vec2 e = vec2(max(1.0, 2.5 / max(q, 1e-3)), 1.0);
  bool mid = y > 0.056 && y < 0.95; if (w > 0.0 && mid) r.rgb = mix(r.rgb, railPic(p + 0.5 * uPost.y, clamp(y, 0.14, 0.82), gx * e, gy * e, 1.0).rgb, w);      // many to a pixel: the mean colour of those halfway between two posts, or the veins in the marble of single ones would flicker
  r.rgb *= 1.0 - h.x * (0.05 + 0.18 * smoothstep(0.82, 0.92, y) * step(y, 0.945)); r.rgb *= nk;      // the ones behind stand in the shade of those before them, most of all at their necks under the rail
  float ra = r.a * (mid ? al.x : al.z), v = smoothstep(3.0, 1.5, uPost.y / fx), oa;      // v: the posts come so close together that there is no pixel between them: their mean
  vec4 o; e = vec2(k * max(1.0, v * uPost.y / fx), 1.0);
  if (y > 1.028 && y < 1.102) { // the painted pipe between them: seen over the cap of the post before it, a piece in every gap, shorter and shorter; the pieces melt into one even line before they are single dots
    float m = min(0.148 / c, (1.129 - y) * abs(d.x) / max(abs(d.y), 1e-4)) + 0.118, z = mod((xl - uPost.x) * (d.x < 0.0 ? -1.0 : 1.0) + 0.118, uPost.y); o = railPic(p, 1.06, vec2(0.02, 0.0), vec2(0.0, 0.02), 1.0);
    oa = mix(max(clamp((m - z) / fx + 0.5, 0.0, 1.0), clamp((z - uPost.y) / fx + 0.5, 0.0, 1.0)), min(m / uPost.y, 1.0), smoothstep(8.0, 3.5, uPost.y / fx));
  } else { if (abs(t) > 0.16 + 1.6 * k * v) return vec4(r.rgb, ra); o = railPic(p + t * (1.0 - v), y, gx * e, gy * e, 1.0); oa = o.a; }
  if (al.y <= 0.0) return vec4(r.rgb, ra);      // the real posts stand before it: what is beside them is filled up to their very edge, or a thin line of the far side would show there
  if (al.y < 1.0) oa = clamp(2.0 * oa - 1.0, 0.0, 1.0); float a = mix(ra, al.y, oa); return vec4((o.rgb * nk * oa * al.y + r.rgb * ra * (1.0 - oa)) / max(a, 0.004), a);
}
`;
// The walls that close the library at both ends of every gallery: the marble of the library in large courses, two to a floor, from the ground to the top. The same few lines draw it as a real wall
// near you (edges.js, 'end') and far off (both far views), so nothing changes where one gives way to the other. Joints and blocks are averaged like everything else that repeats (LINES).
// p: place on it (anchor frame), gx, gy: its change from pixel to pixel, s: 1 for the lower end, -1 for the upper. Turned round, the gallery whose rest area touches the wall lies at negative z at both
const FAR_END = `
#define SLOT 0.004
// light on it at height y over a floor, w from the middle of the chasm, z: which gallery. By day the baked light of a gallery. At night the lamps of the rest areas beside it: on the walkway the one of
// this floor; over the chasm those of the floors around, each only as far up and down as its own ceiling, floor edge and railing let it out. b: how far this floor lies over the lowest one, which has no
// railing: neither its shadow nor, by day, what the baked light has of it
vec3 endLight(float y, float w, float z, float b) {
  float H = uG.y, R = uG.z, yb = y > H - 0.3 ? y - H : y; vec3 n = vec3(1.0, 0.0, 0.0), e = giRaw(n, w, yb, 0.0), E, q = vec3(0.0); if (b < 0.1 && abs(w - R) < 0.5) e = mix(e, mix(giRaw(n, R - 0.5, yb, 0.0), giRaw(n, R + 0.5, yb, 0.0), w - R + 0.5), smoothstep(1.8, 1.3, y));
  E = (lkFill(e) * uDay + uNight * (0.45 + 0.55 * min(1.5, lum(e)))) * (0.98 + 0.12 * exp(min(0.0, w - R) / 4.0));
  if (z >= 0.0 || uLampP[0].w <= 0.0 || lum(uLampC[0]) < 1e-3 || -uLampP[0].z - w > uLampP[0].w) return E;      // by day, and out of reach of the lamps
  float lz = -uLampP[0].z, ly = uLampP[0].y, D = max(lz - w, 0.0), up = (H - 0.36 - ly) / max(lz - R, 0.1) * D, dn = ly / max(lz - R, 0.1) * D, soft = 0.15 + 0.12 * D, open = smoothstep(R + 0.1, R - 0.1, w);
  for (int i = -1; i < 4; i++) { float k = float(i), d = ly + k * H - y, rail = b + k * H < 0.1 ? 2.0 : ly - d * (lz - R) / max(D, 0.01), v = smoothstep(-up - soft, -up + soft, d) * (1.0 - smoothstep(dn - soft, dn + soft, d)) * mix(0.55, 1.0, smoothstep(0.95, 1.2, rail)); v = mix(i == 0 ? 1.0 : 0.0, v, open);
    if (v > 0.002) q += v * lampAt(vec3(0.0, y, -w), n, vec4(uLampP[0].x, ly + k * H, uLampP[0].zw), uLampC[0], 0.25) * 1.6; }
  return E + lkSoft(q + uLampC[0] * 0.05 * exp(-uLampP[0].x * 0.35) * smoothstep(R - 8.0, R - 0.3, w));
}
// the stone itself. q: metres along a course and across the courses, a, b: its change from pixel to pixel, B: length and height of a block. Every other course is moved by half a block
float slot(float d, float f) { return clamp((SLOT - abs(d)) / f + 0.5, 0.0, 1.0) * min(1.0, 2.0 * SLOT / f); }      // a single joint, true to its width however far off
vec3 endStone(vec2 q, vec2 a, vec2 b, vec2 B, float edge) {
  vec2 f = vec2(length(vec2(a.x, b.x)), length(vec2(a.y, b.y))) + 1e-5, n = f / B, u = q / B; float c = floor(u.y), o = 0.5 * mod(c, 2.0), h = SLOT / B.x, fade = smoothstep(0.15, 0.45, max(n.x, n.y));
  float jx = band(u.x + o, n.x, -h, h), far = smoothstep(0.2, 0.45, n.y), vein = 0.8 * smoothstep(0.008, 0.05, 0.7 * length(f)); if (far > 0.0) jx = mix(jx, 0.5 * (band(u.x, n.x, -h, h) + band(u.x + 0.5, n.x, -h, h)), far); float jy = band(u.y, n.y, -SLOT / B.y, SLOT / B.y);
  vec2 id = mod(vec2(floor(u.x + o), c), vec2(20.0, 128.0)); a /= MARB; b /= MARB; lim(a, b); vec3 mean = vec3(0.0), m; if (fade > 0.0 || vein > 0.0) mean = toLin(texture2DLodEXT(tMarble, vec2(0.5), 12.0).rgb); m = mean;      // every block is cut from another place; far off only its mean tone is left
  if (fade < 0.999) m = mix(mix(toLin(texture2DGradEXT(tMarble, q / MARB + fract(vec2(dot(id, vec2(0.37, 0.73)), dot(id, vec2(0.59, 0.21)))), a, b).rgb), mean, vein) * (1.0 + 0.10 * (fract(dot(id, vec2(0.754, 0.569))) - 0.5)), mean, fade);      // the veins go first, as in the ground: from across the chasm they would look like rough plaster
  return m * MARBN * (1.0 - 0.45 * (1.0 - (1.0 - jx) * (1.0 - jy) * (1.0 - edge)));
}
vec3 endWall(vec3 p, vec3 gx, vec3 gy, float s) {
  float H = uG.y, z = p.z * s, fy = length(vec2(gx.y, gy.y)) + 1e-5; vec3 m = endStone(vec2(z, p.y + uEdge.y), vec2(s * gx.z, gx.y), vec2(s * gy.z, gy.y), vec2(0.2 * uG.z, 0.5 * H), max(slot(p.y - uBnd.w, fy), slot(p.y - uBnd.z, fy)));      // a joint also where it meets the top and the ground
  float w = min(abs(z), uG.w - 0.1), y0 = floor(p.y / H) * H, yl = p.y - y0, l = lines(fy / H), b = y0 + 0.1 - lowest(p.x); vec3 E = vec3(0.0); if (l > 0.01) E = l * endLight(yl, w, z, b);
  if (l < 0.99) { vec3 q = vec3(0.0); for (int i = 0; i < 4; i++) q += endLight(H * (0.125 + 0.25 * float(i)), w, z, b); E += (1.0 - l) * 0.25 * q; }
  return lkDusk(m, E) * E;
}
// The ceiling over the topmost floor, seen from below: courses along the galleries, twenty blocks to a segment, so one of their joints lies where the end wall stands. No lamp shines on it from itself, their own ceilings
// are in the way; at night it has the warm light that comes back up from the lit floors of the last rest areas, X: along the gallery from the start of one, z: that gallery at negative z
vec3 roofPool(float X, float z) {
  float H = uG.y, R = uG.z; vec3 P = vec3(X, H - 0.3, z), n = vec3(0.0, -1.0, 0.0); vec4 l = vec4(uLampP[0].x, 0.3, -R - 1.2, 15.0);
  return lampAt(P, n, l, uLampC[0], 0.1) * 1.1 + lampAt(P, n, l - vec4(0.0, H, 0.0, 0.0), uLampC[0], 0.1) * 1.1 * smoothstep(R - 1.0, R - 3.0, -z);      // those of the floor below only past the edge of this one
}
vec3 endRoof(vec3 p, vec3 gx, vec3 gy) {
  float L = uG.x, w = min(abs(p.z), uG.w - 0.1), fx = length(vec2(gx.x, gy.x)) + 1e-5, l = lines(fx / L); vec3 m = endStone(p.xz, gx.xz, gy.xz, vec2(L / 20.0, 0.2 * uG.z), max(slot(p.x - uBnd.x, fx), slot(p.x - uBnd.y, fx)));
  vec3 e = giRaw(vec3(0.0, -1.0, 0.0), w, uG.y - 0.4, 0.0), E = (lkFill(e) * uDay + uNight * (0.45 + 0.55 * min(1.5, lum(e)))) * 1.7, q = vec3(0.0);
  if (uLampP[0].w > 0.0 && lum(uLampC[0]) > 1e-3) {
    if (l > 0.01) { float x = mod(p.x, L), y = L - x; q = l * (roofPool(x > 0.5 * L ? x - L : x, p.z) + roofPool(y > 0.5 * L ? y - L : y, -p.z)); }
    if (l < 0.99) for (int i = -3; i < 4; i++) { float x = uLampP[0].x + 4.0 * float(i); q += (1.0 - l) * 4.0 / L * (roofPool(x, p.z) + roofPool(x, -p.z)); } }
  E += lkSoft(q); return lkDusk(m, E) * E;
}
`;
// The lamps of the rest areas: a round globe on its rod, one rule for every place and for all far views. The lamps of a gallery hang in a row, so the ray is taken where it comes nearest to that row
// (across the chasm, straight up or along the gallery alike), and to the nearest lamp there. How far it goes past that lamp says how much of the pixel is globe: over 1.7 pixels from none to all, and
// never narrower than .85 pixels from the middle, so what all pixels together get stays the same wherever between them the lamp stands, or far lamps blink when the view moves by a hair.
// What the floors cut off is worked out from the eye: over the edge of its own floor (seen from below) and under the edge of the floor above. A lamp large in the picture is cut there pixel by pixel; of
// one smaller than a pixel just as much is left as shows, or it would come and go with the pixels.
// o: the eye, side, y0: which gallery, ta: from where on the ray is in it, te: where the library ends, chasm: it came in over the chasm, real: along our own gallery, where the real lamps hang near by. They give way to these as all of the building does, as a dither and by their distance alone (look.js, uRepF), whatever the anchor is; as long as some of one is there, this one is as small as it, hp: half a pixel up and down where it came in.
// Through the glass a near one has its true size, a far one is at least 2.4 pixels wide to each side: with 1.8 the halo of a lamp at 2x was a sixth dimmer and jumped half as much again while the zoom moved.
// Gives how much of the pixel is globe, how much rod and rose, how far from the middle (0 .. 1), and the size of a pixel there in metres
const FAR_LAMP = `
uniform vec4 uRepF;
vec2 place;      // at a slant a lamp stands in the middle of its column of light (farLamp): how far it is moved there, by the ray's slant and by slt. Nothing of it through the glass (uTab.z)
float unhid(float ray, float mid, float r, float h) { return clamp(0.5 + 0.5 * mix(mid, ray, smoothstep(0.5, 2.5, r / h)) / min(r, h), 0.0, 1.0); }      // ray, mid: how far the ray and the middle of the lamp pass clear of an edge, r: the lamp's radius, h: half a pixel, all at that edge
vec4 farGlobe(vec3 o, float side, float y0, float ta, float te, bool chasm, bool real, float hp) {
  vec2 u = vec2(y0 + uLampP[0].y - o.y, -side * uLampP[0].z - o.z), v = gD.yz; float v2 = dot(v, v), g2 = v2 + gD.x * gD.x, t = dot(u, v) / v2, px = max(t * length(gDX), 1e-4); if (t < ta || t > te || uLampP[0].w <= 0.0) return vec4(0.0);
  vec3 q = o + gD * t; float x = mod(q.x, uG.x), r = mix(max(1.13 * clamp(0.05 + 2.0 * px, 0.092, mix(0.15, clamp(2.4 * px, 0.092, 0.15), uTab.z)), 0.85 * px), 0.104, real ? clamp((uRepF.z - abs(q.x - uRep.x)) * uRepF.w, 0.0, 1.0) : 0.0), tn = side > 0.0 ? -1.0 : 1.0; if (side > 0.0) x = uG.x - x;
  x += place.x * (uG.w + uLampP[0].z) + place.y * (uLampP[0].x - 0.5 * uShelf.z) - uLampP[0].x; x -= uG.x * floor(x / uG.x + 0.5); x *= sqrt(v2 / g2);
  float y = (u.y * v.x - u.x * v.y) / sqrt(v2) * sign(v.y), d = length(vec2(x, y)), R = r + 0.85 * px; if (d > max(R, 0.3)) return vec4(0.0);      // nearly every pixel ends here
  float c = smoothstep(R, r - 0.85 * px, d) * (1.0 - 0.115 * px * px / (r * r)) / sqrt(1.0 + px * px * px * px * 82.0), rod = 0.0;
  if (px < 0.03 && d < 0.3) { // its collar, the rod and the rose at the ceiling, seen from any side
    vec2 e = vec2(-tn * gD.x * gD.y / sqrt(g2 * v2), abs(v.y) / sqrt(v2)); float k = max(length(e), 0.05), h = dot(vec2(x, y), e) / (k * k), w = h < 0.13 ? mix(0.062, 0.011, smoothstep(0.1, 0.125, h)) : mix(0.009, 0.05, smoothstep(0.175, 0.185, h));
    rod = clamp((w - abs(x * e.y - y * e.x) / k) / px + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / px) * clamp((h - 0.07) * k / px + 0.5, 0.0, 1.0) * clamp((uG.y - 0.3 - uLampP[0].y - h) * k / px + 0.5, 0.0, 1.0) * smoothstep(0.03, 0.015, px) * (1.0 - c); }
  if (c + rod < 0.002) return vec4(0.0);
  if (chasm) { float z = side * (uG.z - 0.235) - o.z, a = max(z / v.y, 0.0) * v.x + o.y - y0, f = max(z / u.y, 0.0), b = u.x * f + o.y - y0, s = 0.1 * f * sqrt(v2) / abs(v.y) + 1e-4, k = 0.1 / r; a = b + (a - b) * k; hp *= k; f = unhid(a + 0.06, b + 0.06, s, hp) * unhid(uG.y - 0.42 - a, uG.y - 0.42 - b, s, hp); c *= f; rod *= f; }      // k: a far lamp is drawn larger than it is (r), what the floors leave of it is that of the true one
  return vec4(c, rod, min(d / r, 1.0), px);
}
vec3 globeCol(vec4 g) { return uLampC[0] * mix(7.0, min(7.0, 2.3 / max(lum(uLampC[0]), 0.1)) * (1.0 - 0.58 * g.z * g.z), smoothstep(0.03, 0.012, g.w)); }      // small: a bright dot; large: opal glass, a little darker towards its rim, like the real one near you
#define GLOBEROD (uDay * 0.25 + uNight * 0.3 + uLampC[0] * 0.055)
float globeFeed(float a, float px) { return a * min(1.0, lum(uLampC[0])) * 0.8 / (1.0 + (1.0 - clamp(uGS.w, 0.0, 1.0)) * px * (3.0 + 13.0 * px)); }      // what of it feeds the bloom, a: how much of the picture's pixel it is. At night, when every bit of it counts (look.js, POST.down0), the smaller ones feed it less
// alpha of the picture: what feeds the bloom, at night in even steps from nothing on, beside the mark of the table (0 .. POST.mark). By day, for the strips of light, a trace is none
float feedCode(float g) { return uGS.w > 0.999 ? g * step(0.07, g) : g > 0.002 ? GLOWMARK + g * (1.0 - GLOWMARK) : 0.0; }
`;
const FAR_VS = `varying vec2 vNdc; void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 0.999999, 1.0); }`;
// The facade table: what one floor of the facing gallery looks like for every height at which a ray comes in (128) and every slope up or
// down (128), averaged along the gallery, once for shelves and once for rest areas. It is drawn by the very same shader as the picture, then
// blurred in six widths (1/32 floor .. 1 floor). Where floors get small on screen the picture reads it with the width of a pixel.
// Behind it, drawn only near the last book, the same for shelves without books.
const FTAB = { P: 128, S: 128, L: 6 };
// what is behind a doorway: a box with the beds, or the stairs. One description for the simple view and the full one. P: where the ray comes through the wall, D: its direction
// (both in the frame of the left gallery), f: half a pixel in metres. Gives the colour, the way the surface faces (n) and where the light is read (Q)
const FAR_ROOM = `
uniform vec4 uOpen[4]; uniform vec4 uRoom[4]; uniform int uNOpen; uniform vec4 uBed[8]; uniform float uBedTop; uniform int uNBed;
uniform vec3 cRoomWall, cRoomFloor, cRoomCeil, cBed, cBlanket;
uniform vec4 uFli; uniform float uFliH;      // the first flight of the stairs: x from, to, depth from, to, and its rise
vec4 roomOf(int i) { return i == 1 ? uRoom[1] : i == 2 ? uRoom[2] : i == 3 ? uRoom[3] : uRoom[0]; }
vec3 roomHit(int i, vec3 P, vec3 D, float f, out vec3 n, out vec3 Q) {
  vec4 rm = roomOf(i);
  bool well = uFli.w > 0.0 && rm.x < uFli.x + 0.2 && rm.y > uFli.y;
  float dw = max(-D.z, 1e-4), tu = D.x > 1e-6 ? (rm.y - P.x) / D.x : D.x < -1e-6 ? (rm.x - P.x) / D.x : 1e9, ty = D.y > 1e-6 ? (rm.w - P.y) / D.y : D.y < -1e-6 ? -P.y / D.y : 1e9, tw = rm.z / dw, tb = 1e9; vec3 bn = vec3(0.0, 1.0, 0.0), c; float bl = 0.0;
  if (!well) { float ys = P.y > uBedTop ? (D.y < -1e-6 ? (uBedTop - P.y) / D.y : 1e9) : 0.0, dx = abs(D.x) < 1e-6 ? 1e-6 : D.x;   // the beds: boxes that stand 0.28 m above the floor
    for (int k = 0; k < 8; k++) { if (k >= uNBed) break; vec4 e = uBed[k]; float x0 = ((dx > 0.0 ? e.x : e.y) - P.x) / dx, x1 = ((dx > 0.0 ? e.y : e.x) - P.x) / dx, z0 = e.z / dw, q = max(max(x0, z0), ys), y = P.y + D.y * q;
      if (q < tb && q < min(x1, e.w / dw) && y > 0.28 && y < uBedTop + 1e-3) { tb = q; bl = (P.x + D.x * q - e.x) / max(e.y - e.x, 1e-3); bn = ys >= max(x0, z0) ? vec3(0.0, 1.0, 0.0) : z0 > x0 ? vec3(0.0, 0.0, 1.0) : vec3(dx > 0.0 ? -1.0 : 1.0, 0.0, 0.0); } } }
  float k = 0.0, H = uG.y; bool st = false; float sh = 1.0, ra = 0.0;
  if (well) { k = uFliH / (uFli.w - uFli.z); if (D.y < -1e-6 && dw * ty > uFli.z && P.x + D.x * ty > uFli.y) ty = 1e9; }      // beside the first flight there is no floor behind its foot: there the stairs go down
  float t = max(0.0, min(min(tu, ty), min(tw, tb)));
  if (well) { // a slope with the front of each step (18 cm) and its top; from beside it, its side. The same slope goes on down beside it, and over both is the underside of the next flight
    float e = dw * k - D.y, q = e > 1e-5 ? (P.y + uFli.z * k) / e : -1.0, a = D.x < -1e-6 ? (uFli.y - P.x) / D.x : -1.0, d = dw * q, x = P.x + D.x * q, da = dw * a, ya = P.y + D.y * a, N = floor(uFliH / 0.18 + 0.5);
    float qd = D.y + dw * k < -1e-5 ? (k * uFli.z - P.y) / (D.y + dw * k) : -1.0;      // down
    float ql = D.y - dw * k > 1e-5 ? (H - k * uFli.z - P.y) / (D.y - dw * k) : -1.0, qr = D.y + dw * k > 1e-5 ? (H + k * uFli.z - P.y) / (D.y + dw * k) : -1.0;      // the undersides, left and right
    bool stair = false; float ds = 0.0;
    if (a > 0.0 && a < t && da > uFli.z && da < uFli.w && ya > 0.0 && ya < (da - uFli.z) * k) { t = a; st = true; n = vec3(1.0, 0.0, 0.0); sh = 0.8; }
    else if (q > 0.0 && q < t && d > uFli.z && d < uFli.w && x > uFli.x && x < uFli.y) { t = q; stair = true; ds = d; }
    else if (qd > 0.0 && qd < t && dw * qd > uFli.z && dw * qd < uFli.w && P.x + D.x * qd > uFli.y) { t = qd; stair = true; ds = dw * qd; }
    if (stair) { st = true; float u = fract((ds - uFli.z) / (uFli.w - uFli.z) * N), r = 1.0 / (1.0 + 1.5 * max(-D.y / dw, 0.0)), w = f * N / uFliH, front = mix(clamp((r - u) / max(2.0 * w, 0.02) + 0.5, 0.0, 1.0), r, clamp(2.0 * w - 0.5, 0.0, 1.0));      // steps finer than a pixel: their mean
      n = normalize(mix(vec3(0.0, 1.0, 0.0), vec3(0.0, 0.0, 1.0), front)); sh = mix(1.0, 0.45, clamp((0.10 - min(u, 1.0 - u)) / max(2.0 * w, 0.04) + 0.5, 0.0, 1.0) * min(1.0, 0.2 / max(2.0 * w, 1e-3))); }
    float du = dw * ql, dv = dw * qr;
    if (ql > 0.0 && ql < t && du > uFli.z && du < uFli.w && P.x + D.x * ql < uFli.y) { t = ql; st = true; n = vec3(0.0, -1.0, 0.0); sh = 0.85; }
    else if (qr > 0.0 && qr < t && dv > uFli.z && dv < uFli.w && P.x + D.x * qr > uFli.y) { t = qr; st = true; n = vec3(0.0, -1.0, 0.0); sh = 0.85; }
    a = abs(D.x) > 1e-5 ? (uFli.y + 0.025 - P.x) / D.x : -1.0; d = dw * a; if (a > 0.0 && a < t + 1e-3 && d > uFli.z - 0.05 && d < uFli.w) { float hh = P.y + D.y * a, y = hh - max(d - uFli.z, 0.0) * k; vec3 b = vec3(abs(y - 1.0) - 0.03, abs(y - 0.25) - 0.011, y > 0.25 && y < 1.0 ? abs(mod(d - uFli.z, 0.127) - 0.0635) - 0.0075 : 1.0); float g = min(b.x, b.y); ra = max(clamp(0.5 - g / (2.0 * f), 0.0, 1.0) * min(1.0, 0.045 / f), clamp(0.5 - b.z / (2.0 * f), 0.0, 1.0) * min(1.0, 0.0075 / f)); if (d < uFli.z + 0.03 && hh > 0.0 && hh < 1.1) ra = 1.0; }
    a = D.x > 1e-5 ? (rm.y - 0.09 - P.x) / D.x : -1.0; d = dw * a; if (a > 0.0 && a < t + 1e-3 && d > uFli.z && d < uFli.w) ra = max(ra, clamp(0.5 - (abs(P.y + D.y * a + (d - uFli.z) * k - 0.95) - 0.035) / (2.0 * f), 0.0, 1.0) * min(1.0, 0.07 / f));      // the handrail on the wall, going down with the stairs
  }
  Q = P + D * t; if (st) Q += n * 0.1;
  if (st) c = vec3(0.74) * sh; else if (tb <= t) { n = bn; Q += n * (n.y > 0.5 ? 0.0 : 0.18); c = bl < 0.62 ? cBlanket : cBed; if (n.y < 0.5) c = mix(c, vec3(0.159, 0.061, 0.047), clamp((0.39 - P.y - D.y * tb) / (2.0 * f) + 0.5, 0.0, 1.0)); } else if (ty <= t) { n = vec3(0.0, D.y < 0.0 ? 1.0 : -1.0, 0.0); c = D.y < 0.0 ? (well ? vec3(0.70) : cRoomFloor) : cRoomCeil; } else if (tu <= t) { n = vec3(D.x < 0.0 ? 1.0 : -1.0, 0.0, 0.0); c = cRoomWall; } else { n = vec3(0.0, 0.0, 1.0); c = cRoomWall; }
  Q.x = clamp(Q.x, rm.x + 0.35, rm.y - 0.35); if (n.y > 0.5) Q.y += 0.12;   // the light volume is coarse: right at a wall half of its cell lies in the dark inside of the wall
  return mix(c, vec3(0.159, 0.061, 0.047), ra);
}
`;
const FAR_FS = `
varying vec2 vNdc;
uniform mat3 uRot; uniform vec2 uTan, uRes;
uniform vec4 uPil;      // the two pilasters: right edge of the left one, left and right edge of the right one, on
uniform vec4 uBnd;                               // the library's edges: x low / high, y low / high
uniform float uOn, uFade, uSeam;
uniform sampler2D tKio;                          // the lettering of the kiosk
uniform vec4 uTab;                               // x: 1 = drawing the table, -1 = the reference (no table; dev, tests), y: rays per pixel, z: whether you look through the glass (0 at 1x, 1 from 1.3x on), w: pixels per CSS pixel (lines stay equally far apart on the screen at every quality)
uniform vec4 uEdge;                              // y: start of the courses of the end walls, so they stay with the library; zw: FAR_LOW
#define FARSHELF
#ifdef FARTAB
#define inTab true
#else
#define inTab false
#endif
${LK.GLSL}${LK.ENV}${FAR_LIB}${FAR_ROOM}${LK.SHELF}
#define TABMARK ${POST.mark}
#define GLOWMARK ${POST.glow}
${FAR_LOW}${FAR_LAMP}#define NOSE 0.235
#define LIP 0.10
#define UPFAR mix(0.70, 0.56, clamp(uGS.w, 0.0, 1.0))
#define FRZ 0.07
vec3 o, acc, dimK, two; float T, gL, glow, tab, part, tB, bk, mir; float soft, free; bool over;   // two: dark lines in the layer (ownLines); tab: how much of it came out of the table; over: this ray has crossed the chasm; soft: how much wider than a pixel the picture is blurred (the reflection in the ground)
void put(vec3 c, vec3 add, float a) { acc += T * a * tone2(c, add, two); T *= 1.0 - a; }
void grads(float t, float da, float dxa, float dya, out vec3 gx, out vec3 gy) { gx = t * (gDX - gD * (dxa / da)); gy = t * (gDY - gD * (dya / da)); }
float cover(float x, float f, float a, float b) { return clamp((min(x + f, b) - max(x - f, a)) / (2.0 * f), 0.0, 1.0); }
// One layer after the other: what the ray meets is only described (colour, which light, where), and shaded at one single place, lightOnce(). Before, the light was
// worked out at 25 places; a driver writes all of them out, and that made this shader seven times as slow to prepare as any other, on some devices slow enough to hang them.
// lK: 0 = the colour as it is, 1 = light across the chasm (giFar), 2 = a picture taken in day light (relight), 3 = light here (giGallery), 4 = light in the rooms
// lF: 1 = shelves, 2 = polished floor (lS: its bare share, lD: the ray), 3 = the day sign (lS: its lettering), 4 = a room (lD: its middle). lB: added at the end, lA: how solid it is
int lK; vec3 lC, lN, lP, lB, lD; float lA, lF, lS;
void layer(int kind, vec3 c, vec3 n, vec3 P, float a) { lK = kind; lC = c; lN = n; lP = P; lA = a; }
void farFloor(vec3 P, vec3 D, vec3 gx, vec3 gy) {
  float r = -P.z - uG.z, f = 0.5 * (abs(gx.z) + abs(gy.z)) + 1e-4; vec2 a = gx.xz / MARB, b = gy.xz / MARB; lim(a, b);
  vec3 c = toLin(texture2DGradEXT(tMarble, P.xz / MARB, a, b).rgb) * MARBN; float kr = cover(r, f, uRun.x, uRun.y), pol = 1.0 - kr;
  if (kr > 0.001) { float s = 1.0 / CARPM; a = gx.xz * s; b = gy.xz * s; lim(a, b); c = mix(c, toLin(texture2DGradEXT(tCarpet, P.xz * s, a, b).rgb) * CARPTINT, kr); }
  if (over) D.x = 0.0; lD = D; lF = 2.0; lS = pol; layer(1, c, vec3(0.0, 1.0, 0.0), P, 1.0);
}
void farCeil(vec3 P, vec3 gx, vec3 gy) { // P on the ceiling
  vec2 s = vec2(uPCeil.y, uPCeil.w), uv = vec2((P.x - uPCeil.x) * s.x, clamp(-P.z - uG.z, 0.02, uShelf.x - uG.z - 0.3) * s.y); vec3 c = !over && !inTab ? ceilPic(uv, vec2(gx.x, -gx.z) * s, vec2(gy.x, -gy.z) * s) : pic(tCeil, uv, vec2(gx.x, -gx.z) * s, vec2(gy.x, -gy.z) * s).rgb;
  float f = 0.5 * (abs(gx.z) + abs(gy.z)) + 1e-4, k = cover(-P.z, f, uStrip.x - uStrip.z, uStrip.x + uStrip.z); if (!inTab) glow = max(glow, k * uGS.w * T);
  if (uSee > 0.0) c = stripOff(c, -P.z, f); layer(2, c * dimK, vec3(0.0, -1.0, 0.0), P, 1.0); lB = uDay * 0.7 * k / (1.02 - k);      // the strip of light: k of it is as bright as k of the pixel (nine times k, as it was, made every far strip a whole bright pixel wide)
  if (!over && !inTab) { lC *= OWNCEIL; two = ownBeams(P.x, length(vec2(gx.x, gy.x))); }      // our own ceiling, always seen at a low slant: the sides of its beams make it darker than its picture taken from below
}
void lightOnce() { // the only place where light is worked out
  vec3 c = lC, E = vec3(1.0);
  if (lK == 2) E = relight(vec3(1.0), lP, lN);
  else if (lK == 4) { vec3 g = giRoom(lN, lP); if (lF > 3.5) g = max(g, 0.25 * giRoom(vec3(0.0, 1.0, 0.0), lD)); E = roomLight(g, isBath(lP)); }   // beside the beds and under the stairs the coarse cells lie inside things and are black: never darker than a quarter of the light in the middle of the room
  else if (lK != 0) { float a = shx, b = slt; if (lK == 3) shx = slt = 0.0; E = giFar(lN, lP); shx = a; slt = b; }
  if (lF > 0.5 && lF < 1.5) { float g = clamp(uGS.w, 0.0, 1.0); E = mix(E, vec3(lum(E)), 0.9 * g) * (1.0 + 0.32 * g); }
  if (lF > 1.5 && lF < 2.5) {
    vec3 V = -normalize(lD), R = reflect(-V, vec3(0.0, 1.0, 0.0)); float g = 1.0 - clamp(V.y, 0.0, 1.0), F = 0.10 + 0.72 * g * g * g * g; c *= mix(vec3(1.0), 0.80 * mix(vec3(1.0), c * 1.18, 0.65) * (1.0 - 0.8 * F), lS);
    c = lkDusk(c, E); c = (c * E + lS * F * 
#ifndef FARLITE
      (uQ > 1.5 ? lkEnv(lP, R, 0.16) : uDay * stripGloss(lP, R, 0.2) + E * 0.4)
#else
      (uDay * stripGloss(lP, R, 0.2) + E * 0.4)
#endif
      ) * dimK;
  } else c *= E;
  if (lF > 2.5 && lF < 3.5) c = mix(c * 0.25, max(c, lC * 1.5), lS);
  put(c, lB, lA); lK = -1; lF = 0.0; lB = vec3(0.0);
}
// a room seen through an opening (FAR_ROOM says what is in it), lit like the real one
void farRoom(int i, vec3 P, vec3 D, float f) {
  vec3 n, Q; vec3 c = roomHit(i, P, D, f, n, Q); vec4 rm = roomOf(i);
  layer(4, c, n, Q, 1.0); lF = 4.0; lD = vec3(0.5 * (rm.x + rm.y), 1.6, P.z - 0.4 * rm.z);
}
// what sticks out of the railing plane, seen steeply: from above the floor edge and the pipe of the handrail, from below their undersides
// One step after the other (q 6, 1, 3, 4), each at most one layer
void relief(int q, float yy, float xl, float m, float f, float near) { // near 0 .. 1: next to you, and through the glass at night, the true brightness, further off these edges a little darker, so the lines stay crisp
  float H = uG.y, M = abs(m), R = uG.z, c = 0.0; vec3 cm = vec3(0.75) * dimK, up = vec3(0.0, m < 0.0 ? 1.0 : -1.0, 0.0);
  if (q == 6) { // the front of the lip that stands out over the chasm: steeply up or down it is all that is seen between one floor and the next, a thin line for each, up to the vanishing point
    float a = m < 0.0 ? -NOSE * M - LIP : NOSE * M - 0.06; c = band(yy / H, 2.0 * f / H, a / H, (a + LIP) / H); layer(1, cm * (m < 0.0 ? mix(0.44, 0.8, near) : mix(0.52, 0.8, near)), vec3(0.0, 0.0, 1.0), vec3(xl, -0.05, -(R - 0.2)), c);
  } else if (q == 1) {
    if (m < 0.0) { float d = yy > 0.0 ? H - yy : -yy; c = NOSE * M >= H ? 1.0 : cover(d, f, 0.0, NOSE * M) + cover(d, f, H, H + NOSE * M); layer(1, cm * mix(0.44, 0.8, near), up, vec3(xl, 0.03, -(R - min(d / max(M, 1e-4), NOSE))), min(c, 1.0)); }
    else { float a = -0.06 + FRZ * M, b = -0.06 + NOSE * M; c = b - a >= H ? 1.0 : cover(yy, f, a, b) + cover(yy + H, f, a, b); layer(1, cm * mix(0.52, mix(1.3, 1.08, uGS.w), near), up, vec3(xl, -0.12, -(R - 0.2)), min(c, 1.0)); }
  } else if (q == 3) {
    if (m < 0.0) { c = cover(yy, f, 1.065 - 0.035 * M, 1.065 + 0.035 * M); layer(1, vec3(0.159, 0.061, 0.047) * dimK, up, vec3(xl, 1.1, -R - 0.02), c); lB = vec3(0.02) * uDay * dimK; }
  } else if (m < 0.0) { c = cover(yy, f, 0.98 - 0.07 * M, 0.98 + 0.07 * M); layer(1, cm, up, vec3(xl, 0.98, -R), c); }
  else { c = cover(yy, f, 0.95 - 0.07 * M, 0.95 + 0.07 * M); layer(1, cm * 0.8, up, vec3(xl, 0.9, -R - 0.05), c); }
  if (c <= 0.003) { lK = -1; lB = vec3(0.0); }
}
${FAR_LINES}${FAR_END}// the bottom of the library is plain on purpose. f: size of a pixel in metres
float ln(float d, float w, float f) { return clamp((w - abs(d)) / f + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / f); }    // a line, true to its width even when finer than a pixel
// the bottom: marble slabs of 1.6 x 1.5 m with thin joints, every slab cut from another place of the block
vec3 ground(vec3 p, vec3 gx, vec3 gy) {
#ifdef FARLITE
  return MARBN * 0.55;
#else
  float f = max(length(vec2(length(gx.xz), length(gy.xz))) * 0.7, 0.002); vec2 a = gx.xz / MARB, b = gy.xz / MARB, s = vec2(mod(p.x, uG.x) / uG.x * 40.0, p.z / uG.z * 10.0), i = floor(s), e = (0.5 - abs(fract(s) - 0.5)) * vec2(uG.x / 40.0, uG.z / 10.0); lim(a, b);
  vec3 m = toLin(texture2DGradEXT(tMarble, p.xz / MARB + fract(vec2(dot(i, vec2(0.37, 0.73)), dot(i, vec2(0.59, 0.21)))), a, b).rgb); m = mix(m, vec3(0.80, 0.79, 0.73), 0.8 * smoothstep(0.012, 0.09, f));   // from high above only its white is left of the veins, or they look like rough plaster
  return m * MARBN * 0.8 * (1.0 - 0.38 * max(ln(e.x, 0.003, f), ln(e.y, 0.003, f)));
#endif
}
// the kiosk behind the railing: a marble box with grey painted panels, 0.7 m deep. The ray is between t and te on the walkway; D: its direction in the frame of the left gallery
bool kiosk(float t, float te, vec3 D, float side, float y0, bool away) {
  float w0 = uG.z + uKio.w, ta = max(t, (side * (away ? w0 : w0 + 0.7) - o.z) / gD.z); vec3 q = o + gD * ta; float x = mod(q.x, uG.x), dz = max(abs(D.z), 1e-6); if (side > 0.0) x = uG.x - x; if (D.x > 0.0 ? x > uKio.y : x < uKio.x) x += D.x > 0.0 ? -uG.x : uG.x;   // the next one on the way
  float gap = D.x > 0.0 ? uKio.x - x : x - uKio.y; if (gap * dz > 0.7 * abs(D.x)) return false;
  float sx = gap > 0.0 ? gap / max(abs(D.x), 1e-6) : 0.0, h = q.y - y0 - uKio.z, sy = h > 0.0 ? (D.y < -1e-7 ? -h / D.y : 1e9) : 0.0, m = max(sx, sy), X = x + D.x * m, Y = q.y - y0 + D.y * m, Z = m * dz; if (Z > 0.7 || X < uKio.x - 1e-3 || X > uKio.y + 1e-3 || Y > uKio.z + 1e-3 || ta + m > te) return false;
  bool top = sy > sx, end = !top && sx > 0.0; vec3 n = top ? vec3(0.0, 1.0, 0.0) : end ? vec3(D.x > 0.0 ? -1.0 : 1.0, 0.0, 0.0) : vec3(0.0, 0.0, D.z < 0.0 ? 1.0 : -1.0); float e = end ? min(Z, 0.7 - Z) : min(X - uKio.x, uKio.y - X);
  vec3 kc = top || e < 0.1 || Y > uKio.z - 0.22 ? vec3(0.75) : vec3(0.62, 0.635, 0.615); vec2 sg = vec2((X - 0.5 * (uKio.x + uKio.y)) / (uKio.y - uKio.x - 0.3), (Y - uKio.z + 0.1315) * 10.0);
  if (!top && !end && abs(sg.x) < 0.5 && abs(sg.y) < 0.5 && ta * length(gDX) < 0.03) kc = toLin(texture2DLodEXT(tKio, vec2(away ? sg.x + 0.5 : 0.5 - sg.x, sg.y + 0.5), log2(max(ta * length(gDX) * 1024.0 / (uKio.y - uKio.x - 0.3), 1.0))).rgb);
  layer(1, kc * dimK, n, vec3(X, Y, -w0 - (away ? Z : 0.7 - Z)), 1.0); return true;
}
void trace(float t0) {
  acc = vec3(0.0); T = 1.0; mir = 0.0; glow = 0.0; free = 1.0; place = vec2(0.0); tab = 0.0; part = 0.0; two = vec3(0.0, 1.0, 1.0); over = false; if (!inTab) shx = slt = 0.0; gL = length(gD); dimK = vec3(1.0); if (abs(gD.z) < 1e-6) gD.z = 1e-6;
  // the nearest edge of the library along this ray
  tB = 1e30; bk = 0.0;
  if (!inTab && t0 <= 0.0) {
    if (gD.x < 0.0 && uBnd.x > -1e29) { float t = (uBnd.x - o.x) / gD.x; if (t > 0.0 && t < tB) { tB = t; bk = 3.0; } }
    if (gD.x > 0.0 && uBnd.y < 1e29) { float t = (uBnd.y - o.x) / gD.x; if (t > 0.0 && t < tB) { tB = t; bk = 3.0; } }
    if (gD.y < 0.0 && uBnd.z > -1e29) { float t = (uBnd.z - o.y) / gD.y; if (t > 0.0 && t < tB) { tB = t; bk = 1.0; } }
    if (gD.y > 0.0 && uBnd.w < 1e29) { float t = (uBnd.w - o.y) / gD.y; if (t > 0.0 && t < tB) { tB = t; bk = 2.0; } }
  } else if (!inTab) { // the mirrored view in the ground: only the end walls can still be in the way
    if (gD.x < 0.0 && uBnd.x > -1e29) { float t = (uBnd.x - o.x) / gD.x; if (t > t0 && t < tB) { tB = t; bk = 3.0; } }
    if (gD.x > 0.0 && uBnd.y < 1e29) { float t = (uBnd.y - o.x) / gD.x; if (t > t0 && t < tB) { tB = t; bk = 3.0; } }
  }
  float zs = o.z + gD.z * t0, R = uG.z, W = uG.w, L = uG.x, H = uG.y, az = abs(zs), so = zs < 0.0 ? -1.0 : 1.0, s = gD.z > 0.0 ? 1.0 : -1.0, t = t0, own = uReal.z > 0.5 ? 1.0 : -1.0, m = gD.y / abs(gD.z);
  int region = az < R ? 0 : 1;                    // 0 over the chasm, 1 in a gallery (or in a room behind it)
  float side = region == 1 ? so : s;
  // go: 0 at the railing plane across the chasm, 6, 1 .. 5 its parts from the front to the back, 10 in a gallery, 11 its lamp, 12 the kiosk, 13 where the ray leaves it or ends, 14 what stands behind a frame or an opening, 15 the edge of the library
  lK = -1; lF = 0.0; lB = vec3(0.0); bool last = false; int go = region == 0 ? 0 : 10, op = 0;
  if (az > W) { if (s == so) { layer(4, cRoomWall, vec3(0.0, 0.0, 1.0), vec3(mod(o.x, L), 1.5, -W - 5.0), 1.0); last = true; } else t = (so * W - o.z) / gD.z; }
  float yy = 0.0, xl = 0.0, f = 0.0, near = 0.0, k = 0.0, y0 = 0.0, yc = 0.0, ty = 0.0, tz = 0.0, tn = 1.0, si = 0.0; vec2 a2 = vec2(0.0), b2 = a2; vec3 D = gD, P = vec3(0.0), gx = P, gy = P; bool away = false, low = false;      // low: the lowest floor of the library, level with the ground: it has no railing
  for (int it = 0; it < 22; it++) {
    if (last) { }
    else if (go == 0) { // over the chasm to the next railing plane
      side = s; float tr = (side * R - o.z) / gD.z; if (tr < t || tr > tB) { go = 15; continue; } t = tr; vec3 p = o + gD * t; tn = side > 0.0 ? -1.0 : 1.0; over = true; if (!inTab) slant(vec3(tn * gD.x, gD.yz)); dimK = inTab ? vec3(1.0) : lkDim(t * gL);
      k = floor((p.y - uPRail.z) / H); yy = p.y - k * H; si = floor(p.x / L); xl = p.x - si * L; if (side > 0.0) xl = L - xl;
      grads(t, gD.z, gDX.z, gDY.z, gx, gy); float fy = length(vec2(gx.y, gy.y)), lod = 0.0; if (!inTab) { float a = mix(0.07, 0.028 / uTab.w, smoothstep(0.9, 2.2, m) * smoothstep(25.0, 45.0, t * gL) * (1.0 - uSee)); lod = smoothstep(a, 1.85 * a, fy / soft / H); }    // looking up steeply the table takes over early (not next to you): the cross beams of the ceilings would line up in arcs
      float px = length(vec2(gx.x, gy.x)) / L * (side * W - o.z) / (side * R - o.z); lpH = 0.5 * px * L; if (!inTab) lod = max(lod, smoothstep(0.7, 1.0, px / soft * 14.0 * uTab.w));    // rest areas closer than 14 pixels: the table at every height, so a column never ends halfway up
      if (!inTab) lod = max(lod, smoothstep(1.2, 2.4, length(vec2(gx.x, gy.x)) / soft) * smoothstep(0.026, 0.045, fy / soft / H));      // along the gallery at a low slant: posts and uprights are less than two pixels apart, so the table has all there is to see, and it is sharper up and down than the pictures of the pieces, which cannot be read so much finer one way than the other
      low = !inTab && k * H < lowest(p.x); if (low) lod = smoothstep(0.3, 0.6, fy / soft / H);      // the table knows only floors with a railing
      if (uTab.x < -0.5) lod = 0.0;      // the reference: every floor by itself, however small
      if (lod > 0.0) { acc += T * lod * facade(yy, xl, k, (o.x + gD.x * (side * W - o.z) / gD.z) / L, shg, m, fy / H, px) * dimK; tab += T * lod; T *= 1.0 - lod; if (T < 0.02) return; }
      if (!inTab) place = (1.0 - uTab.z) * vec2(shg, sltg);
      free = T; bool real = !inTab && t0 <= 0.0 && side == own && abs(si) <= uReal.x && abs(k) <= uReal.y; a2 = vec2(tn * gx.x, gx.y); b2 = vec2(tn * gy.x, gy.y); f = 0.5 * fy + 1e-4; near = max(uSee, inTab ? 0.0 : smoothstep(28.0, 12.0, t * gL));
      go = real ? 10 : 6;
    } else if (go < 7) { // the floor edge, the pipe of the handrail and the railing itself
      if (go == 3) free = T / max(free, 0.01);
      float yf = go == 2 ? yy - FRZ * m : yy; if (go == 2 && yf > 3.0) yf -= H;                          // the front of the floor edge stands a little before the railing
      if (go == 2 || go == 5) { if (go == 2 ? yf < 0.0 && yf > uPRail.z : yy >= 0.0 && yy < uPRail.z + 1.0 / uPRail.w) { vec4 c = railFar(xl, yf, a2, b2); layer(2, c.rgb * dimK, go == 5 ? railN() : vec3(0.0, 0.0, 1.0), vec3(xl, yf, -R), c.a); } }
      else relief(go, yy, xl, m, f, near);
      go = go == 6 ? 1 : go == 5 || (low && go == 2) ? 10 : go + 1;
    } else if (go == 10) { // inside a gallery, between a floor and the ceiling over it
      if (low) free = T / max(free, 0.01); vec3 p = o + gD * t; tn = side > 0.0 ? -1.0 : 1.0; D = vec3(tn * gD.x, gD.y, tn * gD.z);
      k = floor(p.y / H); y0 = k * H; yc = y0 + H - 0.36; away = s == side;
      ty = gD.y > 1e-7 ? (yc - o.y) / gD.y : gD.y < -1e-7 ? (y0 - o.y) / gD.y : 1e30; tz = away ? (side * uShelf.x - o.z) / gD.z : (side * R - o.z) / gD.z;
      if (tz < t) tz = t; if (ty < t) ty = t;
      dimK = inTab ? vec3(1.0) : lkDim(min(ty, tz) * gL); go = 11;
    } else if (go == 11) { // the lamp of the rest area (farGlobe). free: what the floor edges in front have left of this pixel, and they are counted in it already
      go = min(ty, tz) > tB * 1.0001 ? 15 : 12;      // a hair of room: the lowest floor lies in the very plane of the ground, and rounding showed now one, now the other while falling
      if (!inTab) { vec4 g = farGlobe(o, side, y0, t, tB, over, t0 <= 0.0 && !over && side == own, f); float a = g.x + g.y, k = min(1.0, a / max(free, 0.01)); if (a > 0.0) { layer(0, mix(GLOBEROD, globeCol(g), g.x / a), vec3(0.0), vec3(0.0), k); glow += globeFeed(T * k * g.x / a, g.w); } }
    } else if (go == 12) { go = 13; if (uKio.z > 0.0 && kiosk(t, min(ty, tz), D, side, y0, away)) last = true; }
    else if (go == 14) {
      last = true; if (op < 0) { // the books behind the wooden frames
        part = T;      // the table is read for what is far along the gallery: there one looks along the backs of the books, not into the joints between them
        vec2 cell = vec2(uSeed.x + k + (side > 0.0 ? 4000.0 : 0.0), uSeed.y + si); vec3 P5 = P + D * (0.05 / max(-D.z, 1e-4)); if (D.z > -0.05) P5 = P;
        layer(1, shelfShade(P5, inTab ? vec3(20.0, D.yz) : D, vec3(a2, tn * gx.z), vec3(b2, tn * gy.z), cell, inTab ? vec3(99.0) : vec3(si, k + uSeed.z, side > 0.0 ? 1.0 : 0.0), 0.05) * dimK, vec3(0.0, 0.0, 1.0), P5, 1.0); lF = 1.0;
        if (!over && !inTab) { vec3 u = shelfUp(P5.x - uShelf.z, D.x / max(-D.z, 1e-3), 0.06, length(vec2(a2.x, b2.x))); lC = mix(lC, vec3(0.785, 0.782, 0.772) * UPFAR * dimK, u.x); }      // the sides of the uprights: along our own gallery they hide the books
      } else farRoom(op, P, D, 0.5 * length(vec2(gx.y, gy.y)) + 1e-4);
    } else if (go == 15) { // the edge of the library
      if (tB > 1e29) return; last = true;
      vec3 pB = o + gD * min(tB, 1e7); dimK = lkDim(tB * gL); float w = min(abs(pB.z), W - 0.1);
      if (bk < 1.5) { // the ground, and seen at a low angle a soft mirror
        grads(tB, gD.y, gDX.y, gDY.y, gx, gy); float F = 0.5 * pow(1.0 - clamp(abs(gD.y) / gL, 0.0, 1.0), 5.0); mir = T * F; T *= 1.0 - F;
        xl = mod(pB.x, L); layer(3, ground(pB, gx, gy) * dimK, vec3(0.0, 1.0, 0.0), vec3(pB.z > 0.0 ? L - xl : xl, 0.02, -w), 1.0);      // at its true place along the gallery: at night the lamps of the lowest rest areas shine out onto it
      } else if (bk > 2.5) { grads(tB, gD.x, gDX.x, gDY.x, gx, gy); layer(0, endWall(pB, gx, gy, gD.x < 0.0 ? 1.0 : -1.0) * dimK, vec3(0.0), vec3(0.0), 1.0); }      // an end wall
      else { grads(tB, gD.y, gDX.y, gDY.y, gx, gy); layer(0, endRoof(pB, gx, gy) * dimK, vec3(0.0), vec3(0.0), 1.0); }      // the top
    } else if (ty < tz) { // the ceiling or the floor
      vec3 q = o + gD * ty; grads(ty, gD.y, gDX.y, gDY.y, gx, gy); si = floor(q.x / L); xl = q.x - si * L; if (side > 0.0) xl = L - xl; P = vec3(xl, q.y - y0, q.z * tn); vec3 a = vec3(tn * gx.x, gx.y, tn * gx.z), b = vec3(tn * gy.x, gy.y, tn * gy.z);
      if (uEmD.z > 0.5 || emT > 0.5) emR = inTab ? max(emT, 0.0) : emAt(vec2(si, k + uEmD.w));
      if (gD.y > 0.0) farCeil(P, a, b); else farFloor(P, D, a, b); last = true;
    } else if (!away) { // out over the chasm through our own railing
      t = tz; vec3 p = o + gD * t; float kk = floor((p.y - uPRail.z) / H); yy = p.y - kk * H; si = floor(p.x / L); xl = p.x - si * L; if (side > 0.0) xl = L - xl;
      bool real = t0 <= 0.0 && side == own && abs(si) <= uReal.x && abs(kk) <= uReal.y;
      if (yy < uPRail.z + 1.0 / uPRail.w && !real && (inTab || kk * H > lowest(p.x))) { grads(t, gD.z, gDX.z, gDY.z, gx, gy); vec4 c = railOwn(xl, yy, vec2(tn * gx.x, gx.y), vec2(tn * gy.x, gy.y), D, vec3(1.0)); layer(2, c.rgb * dimK, vec3(0.0, 0.0, -1.0), vec3(xl, yy, -R), c.a); }
      go = 0;
    } else { // the wall: first the pilasters, which stand as far out as the shelves, then the shelves, or the wall of the rest area with its openings
      vec3 q = o + gD * tz; float tw = tz; si = floor(q.x / L); xl = q.x - si * L; if (side > 0.0) xl = L - xl; float xp = xl > L * 0.5 ? xl - L : xl; vec4 c = vec4(0.0);
      bool pil = uPil.w > 0.5 && (xp < uPil.x ? xp > uPRest.x : xp > uPil.y && xp < uPil.z), sh = xl > uShelf.z && xl < uShelf.w, out1 = false; go = 14; last = true;
      for (int j = 0; j < 2; j++) {
        if (j == 0 && !pil) continue; bool rest = j == 0 || !sh; if (j == 1 && rest) { tw = (side * W - o.z) / gD.z; if (tw > tB) { out1 = true; break; } q = o + gD * tw; si = floor(q.x / L); xl = q.x - si * L; if (side > 0.0) xl = L - xl; xp = xl > L * 0.5 ? xl - L : xl; }
        grads(tw, gD.z, gDX.z, gDY.z, gx, gy); a2 = vec2(tn * gx.x, gx.y); b2 = vec2(tn * gy.x, gy.y); P = vec3(xl, q.y - y0, q.z * tn); vec2 sc = rest ? vec2(uPRest.y, uPRest.w) : vec2(uPBay.y, uPBay.w);
        if (rest) { c = pic(tRest, clamp((vec2(xp, P.y) - uPRest.xz) * sc, 0.002, 0.998), a2 * sc, b2 * sc); if (j == 0 && c.a > 0.5) { c.a = 1.0; break; } }
        else if (!over && !inTab) c = pic(tBay, vec2(1.524, P.y - uPBay.z) * sc, vec2(0.0, a2.y) * sc, vec2(0.0, b2.y) * sc);      // along our own gallery the boards run on as lines: looked up in the middle of a bay, sharp up and down (the uprights are drawn below)
        else c = pic(tBay, vec2(P.x - uShelf.z, P.y - uPBay.z) * sc, a2 * sc, b2 * sc);
      }
      if (out1) { go = 15; last = false; continue; }
      if (!over && !inTab && tw == tz) { float u = (P.y - uShelf.y) / uShelf2.y + 0.63; two = ownLines(u, (abs(a2.y) + abs(b2.y)) / uShelf2.y, 0.11, 0.80); }
      layer(2, c.rgb * dimK, vec3(0.0, 0.0, 1.0), P, c.a > 0.98 ? 1.0 : c.a);
      if (tw == tz) { op = -1; if (c.a < 0.98) last = false; }
      else if (q.y > yc && !(uSee > 0.0 && (xp < 0.16 || xp > uShelf.z - 0.14))) layer(3, vec3(0.7) * dimK, vec3(0.0, -1.0, 0.0), vec3(xl, H - 0.36, -W + 0.1), 1.0);
      else if (q.y < y0) layer(3, vec3(0.7) * dimK, vec3(0.0, 1.0, 0.0), vec3(xl, 0.02, -W + 0.1), 1.0);
      else if (xp < 0.16 || xp > uShelf.z - 0.14) layer(3, vec3(0.73 * 0.8) * dimK, vec3(xp < 1.0 ? 1.0 : -1.0, 0.0, 0.0), vec3(xp < 1.0 ? 0.16 : uShelf.z - 0.14, P.y - uSee * max(0.0, P.y - uG.y + 1.05), -uShelf.x + 0.3), 1.0);   // sides of the bookcases (through the glass not into the dark cells inside the cornice)
      else {
        vec2 sg = abs(vec2(xp, P.y) - uSign.xy); if (sg.x < uSign.z && sg.y < uSign.w) { lF = 3.0; lS = smoothstep(0.06, 0.34, c.g); }
        if (c.a < 0.98) { op = 0; for (int i = 0; i < 4; i++) { if (i >= uNOpen) break; if (xp > uOpen[i].x - 0.15 && xp < uOpen[i].y + 0.15) op = i; } last = false; }
      }
    }
    if (lK >= 0) { lightOnce(); if (T < 0.02) return; }
    if (last) return;
  }
}
void main() {
  if (uOn < 0.5) discard;
  if (!inTab && uFade < 0.999 && fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) >= uFade) discard;   // it comes in over half a second where it replaces a lighter view (farTick)
  vec3 sum = vec3(0.0); float sg = 0.0, sp = 0.0, st = 0.0; vec2 px = gl_FragCoord.xy;
  float N = max(1.0, uTab.y), zone = 0.0, m = 0.0, y = 0.0, f1 = 1.0; gD = vec3(0.0, 0.0, -1.0); gDX = vec3(0.0); gDY = vec3(0.0); shx = slt = lpH = shg = shm = sltg = 0.0; colZ = uG.w; colX = 0.0; o = vec3(0.0); mir = 0.0; tB = 0.0;
  if (inTab) { float r = px.y; zone = floor(r / 128.0); r -= zone * 128.0; emT = zone > 1.5 ? 1.0 : -1.0; float q = exp((r - 64.0) / 63.5 * 4.78756); m = 0.5 * (q - 1.0 / q); y = px.x / 128.0 * uG.y; }
  else { vec3 d = uRot * vec3(vNdc * uTan, -1.0); if (abs(d.z) < 6.0 * length(2.0 * uTan / uRes * vec2(uRot[0].z, uRot[1].z))) N = max(N, 4.0); }     // next to the axis the lines change within a pixel: more rays there
  if (N > 1.5) f1 = N > 2.5 ? 0.62 : 0.78;
  for (int j = 0; j < 16; j++) { // each ray, and after it what the polished ground mirrors, if it met that
    float i = floor(float(j) * 0.5 + 0.1), k = 1.0, t0 = 0.0; if (i > N - 0.5) break; bool second = float(j) - i * 2.0 > 0.5; soft = 1.0;
    if (second) { if (mir < 0.01) continue; k = mir; t0 = tB; o.y = 2.0 * uBnd.z - o.y; gD.y = -gD.y; gDX.y = -gDX.y; gDY.y = -gDY.y; soft = 3.0; gDX *= soft; gDY *= soft; }   // honed, not polished: a soft picture
    else if (inTab) { o = vec3(zone > 0.5 && zone < 1.5 ? (i + 0.5) / 8.0 * uShelf.z : 14.0 + 4.8 * i + 0.4 * i, y - m * 25.25, 25.25 - uG.z); gD = vec3(0.0, m, -1.0); gDX = vec3(0.4 / 25.25, 0.0, 0.0); gDY = vec3(0.0, uG.y / 128.0 / 25.25, 0.0); }
    else { vec2 off = N < 1.5 ? vec2(0.0) : N < 2.5 ? (i < 0.5 ? vec2(0.25, 0.25) : vec2(-0.25)) : (i < 0.5 ? vec2(0.125, 0.375) : i < 1.5 ? vec2(-0.375, 0.125) : i < 2.5 ? vec2(-0.125, -0.375) : vec2(0.375, -0.125));
      o = cameraPosition; gD = uRot * vec3((vNdc + off * 2.0 / uRes) * uTan, -1.0); if (abs(gD.z) < 1e-6) gD.z = gD.z < 0.0 ? -1e-6 : 1e-6; gDX = uRot * vec3(2.0 * uTan.x / uRes.x, 0.0, 0.0) * f1; gDY = uRot * vec3(0.0, 2.0 * uTan.y / uRes.y, 0.0) * f1; }
    if (inTab) slt = zone > 0.5 && zone < 1.5 ? 2.0 : 0.0; trace(t0); if (!inTab) acc /= max(1.0 - T, 0.05);   // the last hair of a pixel
    sum += acc * k; sg += glow * k; if (second) mir = 0.0; else { sp += part; st += tab; }
  }
  sum = clamp(sum / N, 0.0, 1.0); if (inTab) { gl_FragColor = vec4(sqrt(sum), sp / N); return; }
  if (uSeam > 0.5) sum = mix(sum, vec3(0.1, 0.25, 0.9) * lum(sum) * 1.6, 0.35);   // dev: what the far view paints
  gl_FragColor = vec4(lkSrgb(sum), 1.0 - max(feedCode(min(sg / N, 1.0)), uSeam > 0.5 ? 0.0 : st / N * TABMARK));
}`;
// The simple far view, there at once and on every device. One straight piece of code without loops: the railing across the chasm, behind it the shelves, the wall with its
// doorways, the ceiling or the floor, from the same pictures as the real one, and the light of the lamps in the same straight columns
const FAR_EASY_FS = `
varying vec2 vNdc;
uniform mat3 uRot; uniform vec2 uTan, uRes; uniform float uOn, uFade, uSeam; uniform vec4 uShelf2, uTab;
${LK.GLSL}${FAR_LIB}${FAR_ROOM}
float cov(float x, float f, float a, float b) { return clamp((min(x + f, b) - max(x - f, a)) / (2.0 * f), 0.0, 1.0); }
float lnE(float d, float w, float f) { return clamp((w - abs(d)) / f + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / f); }
uniform vec4 uBnd, uEdge;      // the library's ends: x low / high, y low / high (as in the full view), and where the slabs of the end walls begin
${FAR_LOW}${FAR_END}#define GLOWMARK ${POST.glow}
${FAR_LAMP}// the light e of many lamps in one pixel so that a surface of middle grey gets the share of the lit part as it is seen (lampsOff)
vec3 toneBack(vec3 y) { y = clamp(y, 0.0, 0.98); vec3 a = 2.51 - 2.43 * y, b = 0.03 - 0.59 * y; return (sqrt(b * b + 0.56 * a * y) - b) / (2.0 * a); }
vec3 lampMean(vec3 e, vec3 P) {
  vec3 d = uDay + uNight * 0.75, l = max(e - d, 0.0); float z = clamp(colK(lpA(P) - mix(uLampP[0].x, colX, min(slt, 1.0)), lpH), 0.004, 1.0); vec3 q = mix(sqrt(lkTone(0.5 * d)), sqrt(lkTone(0.5 * (d + l / z))), z);
  return toneBack(q * q) / (0.5 * uGS.y);
}
void main() {
  if (uOn < 0.5) discard;
  if (uFade < 0.999 && fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) >= uFade) discard;
  vec3 o = cameraPosition; gD = uRot * vec3(vNdc * uTan, -1.0); gDX = uRot * vec3(2.0 * uTan.x / uRes.x, 0.0, 0.0); gDY = uRot * vec3(0.0, 2.0 * uTan.y / uRes.y, 0.0); if (abs(gD.z) < 1e-4) gD.z = gD.z < 0.0 ? -1e-4 : 1e-4; shx = slt = 0.0;      // the smallest sideways part: beyond some hundred kilometres a place in 32 bits is metres off, and this view reads its light there
  // where the library ends along this ray: the plain bottom (1), the plain top (2), an end wall (3). Nothing of it is drawn past that
  float tB = 1e30, bk = 0.0;
  if (gD.x < 0.0 && uBnd.x > -1e29) { float u = (uBnd.x - o.x) / gD.x; if (u > 0.0 && u < tB) { tB = u; bk = 3.0; } }
  if (gD.x > 0.0 && uBnd.y < 1e29) { float u = (uBnd.y - o.x) / gD.x; if (u > 0.0 && u < tB) { tB = u; bk = 3.0; } }
  if (gD.y < 0.0 && uBnd.z > -1e29) { float u = (uBnd.z - o.y) / gD.y; if (u > 0.0 && u < tB) { tB = u; bk = 1.0; } }
  if (gD.y > 0.0 && uBnd.w < 1e29) { float u = (uBnd.w - o.y) / gD.y; if (u > 0.0 && u < tB) { tB = u; bk = 2.0; } }
  float R = uG.z, W = uG.w, L = uG.x, H = uG.y, az = abs(o.z), so = o.z < 0.0 ? -1.0 : 1.0, s = gD.z > 0.0 ? 1.0 : -1.0, side = s, t = 0.0, m = gD.y / abs(gD.z); vec4 rail = vec4(0.0); bool stop = false; float oy = o.y;      // oy: the height at which the ray is first in a gallery: from behind the wall (stairs, rest rooms) that is where it comes through the doorway, not where the eye is
  if (az > R) { // from our own gallery: does the ray end in it?
    side = so; if (az > W && s != so) oy += gD.y * (so * W - o.z) / gD.z; float k = floor(oy / H), y0 = k * H, tz = (s == so ? so * uShelf.x - o.z : so * R - o.z) / gD.z, ty = gD.y > 1e-7 ? (y0 + H - 0.36 - o.y) / gD.y : gD.y < -1e-7 ? (y0 - o.y) / gD.y : 1e30; stop = s == so || ty < tz; if (!stop) side = s;
  }
  float far = 0.0, xr = 0.0, slab = 0.0, glow = 0.0;      // slab: how much of the pixel is the edge of a floor
  float fn = 0.0, yr = 0.0;      // floors in a pixel, and where it lies in its floor
  bool endFirst = !stop && (side * R - o.z) / gD.z > tB; if (endFirst) stop = true;      // the end of the library comes before the railing across: nothing of the galleries on the way
  if (!stop) { // over the chasm: the railing there
    t = (side * R - o.z) / gD.z; vec3 p = o + gD * t; float tn = side > 0.0 ? -1.0 : 1.0; slant(vec3(tn * gD.x, gD.yz)); vec3 gx = t * (gDX - gD * (gDX.z / gD.z)), gy = t * (gDY - gD * (gDY.z / gD.z)); lpH = 0.5 * length(vec2(gx.x, gy.x));
    float k = floor((p.y - uPRail.z) / H), yy = p.y - k * H, x = mod(p.x, L), f = 0.5 * length(vec2(gx.y, gy.y)) + 1e-4; if (side > 0.0) x = L - x; vec2 a = vec2(tn * gx.x, gx.y), b = vec2(tn * gy.x, gy.y);
    bool real = side == (uReal.z > 0.5 ? 1.0 : -1.0) && abs(floor(p.x / L)) <= uReal.x && abs(k) <= uReal.y; fn = 2.0 * f / H; yr = yy / H; far = smoothstep(0.06, 0.16, fn); xr = x;
    float up = uPRail.z + 1.0 / uPRail.w; if (!real && (yy < up || fn > 0.03) && k * H > lowest(p.x)) { rail = railFar(x, min(yy, up), a, b); rail.a *= band(yr, fn, uPRail.z / H, up / H); }      // the lowest floor has no railing
    float ed = m < 0.0 ? band(yr, fn, 0.235 * m / H, 0.0) : band(yr, fn, (-0.06 + 0.07 * m) / H, (-0.06 + 0.235 * m) / H); slab = yy < 0.0 ? rail.a : 0.0; if (!real) { ed = min(ed, 1.0); slab += (1.0 - slab) * ed; rail = mix(rail, vec4(vec3(m < 0.0 ? 0.40 : 0.55), 1.0), ed); }      // the edge of the floor from above or below
  }
  // where it ends in the gallery on that side
  vec3 p = o + gD * t; float tn = side > 0.0 ? -1.0 : 1.0, k = floor((t > 0.0 ? p.y : oy) / H), y0 = k * H, yc = y0 + H - 0.36, ty = gD.y > 1e-7 ? (yc - o.y) / gD.y : gD.y < -1e-7 ? (y0 - o.y) / gD.y : 1e30, tz = stop && s != so ? 1e30 : (side * uShelf.x - o.z) / gD.z; if (tz < t) { tz = (side * W - o.z) / gD.z; if (tz <= t) tz = 1e30; } ty = max(ty, t);      // stop && s != so: it ends on our own floor or ceiling before it gets out over the railing. Between the front of the shelves and the wall of the rest area there is only the wall before one; the shelves' plane lies behind
  bool flat1 = ty < tz; float te = min(flat1 ? ty : tz, 1e6), da = flat1 ? gD.y : gD.z; vec3 q = o + gD * te, gx = te * (gDX - gD * ((flat1 ? gDX.y : gDX.z) / da)), gy = te * (gDY - gD * ((flat1 ? gDY.y : gDY.z) / da));
  float x = mod(q.x, L), xs; if (side > 0.0) x = L - x; vec3 P = vec3(x, q.y - y0, q.z * tn), n = vec3(0.0, 0.0, 1.0), c, add = vec3(0.0), two = vec3(0.0, 1.0, 1.0); xs = x > 0.5 * L ? x - L : x; vec2 a = vec2(tn * gx.x, gx.y), b = vec2(tn * gy.x, gy.y); float fy = 0.5 * length(b) + 0.5 * abs(a.y) + 1e-4;
  if (flat1 && gD.y > 0.0) { vec2 sc = vec2(uPCeil.y, uPCeil.w); c = ceilPic(vec2((x - uPCeil.x) * sc.x, clamp(-P.z - R, 0.02, uShelf.x - R - 0.3) * sc.y), vec2(tn * gx.x, -tn * gx.z) * sc, vec2(tn * gy.x, -tn * gy.z) * sc); float fz = 0.5 * (abs(gx.z) + abs(gy.z)) + 1e-4; { float ks = cov(-P.z, fz, uStrip.x - uStrip.z, uStrip.x + uStrip.z); add = uDay * 0.7 * ks / (1.02 - ks); if (uSee > 0.0) c = stripOff(c, -P.z, fz); } if (stop) { c *= (uDay * 0.80 + uNight * 1.0) / (uDay + uNight * 0.75 + 1e-4); two = ownBeams(x, length(vec2(gx.x, gy.x))); } n = vec3(0.0, -1.0, 0.0); }
  else if (flat1) { float r = -P.z - R, fz = 0.5 * (abs(gx.z) + abs(gy.z)) + 1e-4; c = mix(vec3(0.62), stop ? vec3(0.165, 0.168, 0.158) : vec3(0.17, 0.165, 0.16), cov(r, fz, uRun.x, uRun.y)); n = vec3(0.0, 1.0, 0.0); }
  else if (xs > -0.02 && xs < uShelf.z + 0.02 || xs > uPRest.x && xs <= 0.0) { // the rest area; where the picture is open: a lit room
    float tw = (side * W - o.z) / gD.z; vec3 w = o + gD * tw; float X = mod(w.x, L); if (side > 0.0) X = L - X; X = X > 0.5 * L ? X - L : X; vec2 sc = vec2(uPRest.y, uPRest.w); vec4 r = pic(tRest, clamp((vec2(X, w.y - y0) - uPRest.xz) * sc, 0.002, 0.998), a * sc, b * sc);
    c = r.rgb * r.a;
    if (r.a < 0.98) { int op = 0; for (int q = 0; q < 4; q++) { if (q >= uNOpen) break; if (X > uOpen[q].x - 0.15 && X < uOpen[q].y + 0.15) op = q; } vec3 n2, Q2, Pw = vec3(X, w.y - y0, -W), col = roomHit(op, Pw, vec3(tn * gD.x, gD.y, tn * gD.z), 0.5 * tw * length(gDY) + 1e-4, n2, Q2); vec4 rm = roomOf(op);
      vec3 g = max(giRoom(n2, Q2), 0.25 * giRoom(vec3(0.0, 1.0, 0.0), vec3(0.5 * (rm.x + rm.y), 1.6, -W - 0.4 * rm.z))); add = col * roomLight(g, isBath(Q2)) * (1.0 - r.a); }
  } else { // the shelves: rows of books with a dark gap over each, and the boards
    float pit = uShelf2.y, v = P.y - uShelf.y, y = v - floor(v / pit) * pit, w = smoothstep(0.4, 1.0, 2.0 * fy / pit), g = mix(cov(y, fy, 0.36, pit - 0.02), 0.17, w), S = abs(gD.x / gD.z); c = mix(vec3(0.74, 0.715, 0.665) * mix(1.0, 1.10, clamp(S * 0.05, 0.0, 1.0)), vec3(0.16), g); if (uEmD.z > 0.5) c = mix(c, vec3(0.50, 0.50, 0.49), emShare(vec2(q.x / L, k + uEmD.w + P.y / H), vec2(max(0.5 * length(vec2(gx.x, gy.x)) / L, 1e-4), max(fy / H, 1e-3))));      // after the last book: empty shelves
    if (v < 0.0 || v > pit * uShelf2.x) c = vec3(0.6); vec2 sc = vec2(uPBay.y, uPBay.w); vec4 r = stop ? pic(tBay, vec2(1.524, P.y - uPBay.z) * sc, vec2(0.0, a.y) * sc, vec2(0.0, b.y) * sc) : pic(tBay, vec2(x - uShelf.z, P.y - uPBay.z) * sc, a * sc, b * sc); c = mix(c, r.rgb, r.a);
    if (stop) { float u = v / pit + 0.63; two = ownLines(u, (abs(a.y) + abs(b.y)) / pit, 0.11, 0.80); }
    if (stop) c *= 1.0 - 0.32 * min((0.026 + 0.08 * S) / (uShelf2.z * uShelf2.w), 1.0);      // along our own gallery one sees the sides of the uprights between the books, as the full view draws them one by one
  }
  // through the glass at night the light where it truly falls, as in the full view; floors of a few pixels get an even column, at the depth where on the mean it is. And the lamps themselves
  float px = stop || endFirst ? 0.0 : 2.0 * lpH / L, cl = smoothstep(0.04, 0.16, px), off = lampsOff(px); far = max(far, cl); place = vec2(0.0); if (!stop) { place = (1.0 - uTab.z) * vec2(shg, sltg); if (uSee > 0.0) { float q = mix(1.0, max(far, cl), uSee); shx = shg * q; slt = sltg * q; colZ = mix(W, R + seenAt(0.0, m, 1.0), uSee); colX = mix(colX, uLampP[0].x, uSee); } }
  vec4 g = uTab.z > 0.0 ? farGlobe(o, side, y0, t, tB, !stop, stop && side == (uReal.z > 0.5 ? 1.0 : -1.0), 0.5 * fn * H + 1e-4) : vec4(0.0);
  vec3 E;
  if (endFirst || tB * 1.0001 < te) { // past this point there is no library: its plain bottom, top or end wall, lit as the full view lights them (the baked light at the edge of the gallery, without the lamps)
    vec3 pB = o + gD * tB, ge = tB * (gDX - gD * ((bk > 2.5 ? gDX.x : gDX.y) / (bk > 2.5 ? gD.x : gD.y))), he = tB * (gDY - gD * ((bk > 2.5 ? gDY.x : gDY.y) / (bk > 2.5 ? gD.x : gD.y))); float w = min(abs(pB.z), W - 0.1);
    vec2 qq = vec2(mod(pB.x, L) / L * 40.0, pB.z / R * 10.0), ej = (0.5 - abs(fract(qq) - 0.5)) * vec2(L / 40.0, R / 10.0); vec3 nn = vec3(0.0, 1.0, 0.0); float fe = max(length(vec2(length(ge.xz), length(he.xz))) * 0.7, 0.002), jt = max(lnE(ej.x, 0.003, fe), lnE(ej.y, 0.003, fe));
    c = vec3(0.80, 0.79, 0.73) * MARBN * 0.8 * (1.0 - 0.38 * jt); vec3 e = giRaw(nn, w, 0.02, 0.0); E = lkFill(e) * uDay + uNight * (0.45 + 0.55 * min(1.5, lum(e)));
    if (bk < 1.5) { float X = mod(pB.x, L); if (pB.z > 0.0) X = L - X; if (X > 0.5 * L) X -= L; if (abs(X - uLampP[0].x) < uLampP[0].w) E += lkSoft(lampAt(vec3(X, 0.02, -w), nn, uLampP[0], uLampC[0], 0.25) * 1.6 + uLampC[0] * 0.05 * exp(-abs(X - uLampP[0].x) * 0.35) * smoothstep(R - 8.0, R - 0.3, w)); }      // the lamps of the lowest rest areas shine out onto the ground
    if (bk > 1.5) { c = bk > 2.5 ? endWall(pB, ge, he, gD.x < 0.0 ? 1.0 : -1.0) : endRoof(pB, ge, he); E = vec3(1.0); }
    c *= E * lkDim(tB * length(gD)); far = 0.0; add = vec3(0.0); two = vec3(0.0, 1.0, 1.0);
  } else { E = relight(vec3(1.0), P, n); if (off > 0.0) E = mix(E, lampMean(E, P), off); c *= E; }
  c = tone2(c, add, two);
  if (far > 0.0) { // small floors: how much of the pixel is ceiling, its strip of light, floor, carpet and wall, exactly over its whole height instead of what a single ray meets
    float M = abs(m) / H, D = uShelf.x - R, top = (H - 0.36) / H, z = band((xr + shg * (W - R)) / L, 2.0 * lpH / L, 0.0, uShelf.z / L); vec3 wall = lkTone(mix(vec3(0.55), vec3(0.50), z) * E), flat2;
    if (m > 0.0) flat2 = lkTone(vec3(0.44) * E) * band(yr, fn, max(0.0, top - M * D), top) + (1.0 - lkTone(vec3(0.44) * E)) * clamp(uDay.x, 0.0, 1.0) * band(yr, fn, max(0.0, top - M * (uStrip.x + uStrip.z - R)), max(0.0, top - M * (uStrip.x - uStrip.z - R)));
    else { float a = min(M * uRun.x, top), b = min(M * uRun.y, top); flat2 = lkTone(vec3(0.62) * E) * (band(yr, fn, 0.0, min(M * D, top)) - band(yr, fn, a, b)) + lkTone(vec3(0.17, 0.165, 0.16) * E) * band(yr, fn, a, b); }
    c = mix(c, flat2 + wall * (1.0 - band(yr, fn, m > 0.0 ? max(0.0, top - M * D) : 0.0, m > 0.0 ? top : min(M * D, top))), far); }
  if (g.x + g.y > 0.0) { float a = g.x + g.y, k = min(1.0, a / max(1.0 - slab, 0.01)) * uTab.z; c = mix(c, lkTone(mix(GLOBEROD, globeCol(g), g.x / a)), k); glow = globeFeed(k * g.x / a * (1.0 - rail.a), g.w); }
  if (uSee > 0.0 && !stop) { float u = xr > 0.5 * L ? xr - L : xr, v = yr * H; E = mix(E, uDay + uNight * 0.75 + lkSoft(lampAt(vec3(u, v, -R), v > 0.0 ? railN() : vec3(0.0, 0.0, 1.0), uLampP[0], uLampC[0], 0.35) * 1.5 + uLampC[0] * 0.05 * exp(-0.35 * abs(u - uLampP[0].x))), uSee * (1.0 - cl)); }      // the floor edge and the railing stand with their backs to the lamp: no light of what lies behind them
  c = mix(c, lkTone(rail.rgb * E), rail.a); if (uSeam > 0.5) c = mix(c, vec3(0.1, 0.25, 0.9) * lum(c) * 1.6, 0.35); gl_FragColor = vec4(lkSrgb(c), 1.0 - feedCode(glow));
}`;
// the table blurred along the height of a floor: a tent of 1/32, 1/16 .. 1 floor half width
const FTAB_FS = `uniform sampler2D t; void main() {
  float row = floor(gl_FragCoord.y), e = step(1535.5, row), l = floor((row - e * 1536.0) / (256.0 - 128.0 * e)), r = row - e * 1536.0 - l * (256.0 - 128.0 * e) + e * 256.0, h = exp2(l + 2.0), n = min(32.0, h), st = h / n, lod = st > 2.5 ? 1.0 : 0.0, z0 = floor(r / 128.0) * 128.0, rr = lod > 0.5 ? clamp(r + 0.5, z0 + 1.0, z0 + 127.0) : r + 0.5; vec4 s = vec4(0.0); float w = 0.0;
  for (int i = -32; i <= 32; i++) { float d = float(i); if (abs(d) > n - 0.5) continue; float k = 1.0 - abs(d) / n; vec4 c = texture2DLodEXT(t, vec2((gl_FragCoord.x + d * st) / 128.0, rr / 384.0), lod); s += vec4(c.rgb * c.rgb, c.a) * k; w += k; }
  s /= max(w, 1e-4); gl_FragColor = vec4(sqrt(max(s.rgb, 0.0)), s.a); }`;
// draw the table again when the light or the segment has changed
// the wall as a real one, near you. Behind it lies what of the last stairwell reaches past the end of the library
// Over the galleries of the topmost floor the same mesh is their ceiling: elsewhere that is the underside of the floor above, and there is none. It shows what the far view paints there, the picture of the
// ceiling at its true height (a hand's breadth lower), but as a real thing, so the stairs and walls behind the gallery, which reach a little higher, are not seen over its edge
const END_FS = `varying vec3 vWp, vN; uniform vec4 uEdge, uBnd;
float glowC;      // how much the strip of light on it feeds the bloom
${LK.GLSL}${FAR_LIB}${FAR_LOW}${FAR_END}vec3 endCeil(vec3 p) {
  float R = uG.z, tn = p.z > 0.0 ? -1.0 : 1.0, yc = uBnd.w - 0.06; vec3 o = cameraPosition, d = p - o, q = o.y < yc ? o + d * ((yc - o.y) / d.y) : p, gx = dFdx(q), gy = dFdy(q), P = vec3(mod(q.x, uG.x), uG.y - 0.36, q.z * tn), two = vec3(0.0, 1.0, 1.0); if (tn < 0.0) P.x = uG.x - P.x;
  vec2 s = vec2(uPCeil.y, uPCeil.w); vec3 c = ceilPic(vec2((P.x - uPCeil.x) * s.x, clamp(-P.z - R, 0.02, uShelf.x - R - 0.3) * s.y), vec2(tn * gx.x, -tn * gx.z) * s, vec2(tn * gy.x, -tn * gy.z) * s) * lkDim(length(q - o));
  float f = 0.5 * (abs(gx.z) + abs(gy.z)) + 1e-4, z = -P.z, k = clamp((min(z + f, uStrip.x + uStrip.z) - max(z - f, uStrip.x - uStrip.z)) / (2.0 * f), 0.0, 1.0); lpH = 0.5 * length(vec2(gx.x, gy.x)); shx = slt = 0.0; glowC = k * uGS.w;
  if (abs(o.z) > R && o.z * p.z > 0.0) { c *= OWNCEIL; two = ownBeams(P.x, 2.0 * lpH); } else slant(vec3(tn * d.x, d.yz));      // as in the far view: our own ceiling, or one seen from over the chasm
  return tone2(c * relight(vec3(1.0), P, vec3(0.0, -1.0, 0.0)), uDay * 0.7 * k / (1.02 - k), two);
}
void main() {
  if (vN.y < -0.5) { vec3 c = endCeil(vWp); gl_FragColor = vec4(lkSrgb(c), 1.0 - glowC * step(0.07, glowC)); }
  else gl_FragColor = lkOut(endWall(vWp, dFdx(vWp), dFdy(vWp), vN.x > 0.0 ? 1.0 : -1.0) * lkDim(length(cameraPosition - vWp)), 0.0);
}`;
function farEndMat() { return new THREE.ShaderMaterial({ uniforms: Object.assign({}, LK.U, { uEdge: FAR.U.uEdge, uBnd: FAR.U.uBnd }), vertexShader: 'varying vec3 vWp, vN; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWp = w.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: farSource(END_FS, {}), extensions: { derivatives: true, shaderTextureLOD: true } }); }
// one of the far shaders. What a version leaves out and all remarks are taken out here, so the driver gets only what it needs
function farSource(src, defs) {
  const known = new Set(Object.keys(defs)), on = [true], out = [];
  for (const l of src.split('\n')) {
    const m = /^#(ifdef|ifndef|else|endif)\s*(\w*)/.exec(l), n = on.length - 1;
    if (!m) { if (on[n]) { const d = /^#define (\w+)/.exec(l), t = l.replace(/\/\/.*$/, '').trim(); if (d) known.add(d[1]); if (t) out.push(t); } }
    else if (m[1] === 'endif') on.pop(); else if (m[1] === 'else') on[n] = on[n] === null ? null : !on[n]; else on.push(on[n] ? known.has(m[2]) === (m[1] === 'ifdef') : null);
  }
  return out.join('\n');
}
// functions, constants and uniforms of the shared pieces that a shader never uses are not given to the driver (the simple view is compiled at once, on every device: no more of it than it needs)
function farUsed(src) {
  for (let found = true; found;) { found = false; const re = /^(?:float|int|bool|void|[biu]?vec[234]|mat[234]) (\w+)\s*\([^;{]*\)\s*\{/gm;
    for (let m; (m = re.exec(src));) { if (m[1] === 'main') continue; let j = m.index + m[0].length, d = 1; for (; j < src.length && d; j++) d += src[j] === '{' ? 1 : src[j] === '}' ? -1 : 0; const rest = src.slice(0, m.index) + src.slice(j); if (!new RegExp('\\b' + m[1] + '\\s*\\(').test(rest)) { src = rest; found = true; break; } } }
  const once = n => (src.match(new RegExp('\\b' + n + '\\b', 'g')) || []).length < 2;
  src = src.replace(/^#define (\w+)\b.*[^\\\n]\n/gm, (line, n) => once(n) ? '' : line);
  src = src.replace(/\buniform (\w+) ([\w, ]+);/g, (all, type, list) => { const kept = list.split(',').map(n => n.trim()).filter(n => !once(n)); return kept.length ? 'uniform ' + type + ' ' + kept.join(', ') + ';' : ''; });
  return src;
}
function farMat(defs, u) { return new THREE.ShaderMaterial({ uniforms: u || FAR.U, vertexShader: FAR_VS, fragmentShader: farSource(FAR_FS, defs), depthWrite: false, depthTest: true, depthFunc: THREE.LessEqualDepth, extensions: { derivatives: true, shaderTextureLOD: true } }); }
function farTabInit() { if (!FAR.t0) farTabMake(); return [FAR.tq, new THREE.Mesh(FAR.mesh.geometry, FAR.blurMat)]; }
function farTable(now1) {
  if (!FAR.mat || !FAR.pics || !(FAR.level > 0 || now1) || SAFE.on) return; const U = LK.U, q = v => Math.round(v * 60), k = [FAR.ver, q(U.uDay.value.x), q(U.uDay.value.z), q(U.uNight.value.z * 8), q(U.uGS.value.y), U.uQ.value, U.uLampC.value.map(v => q(v.x + v.z)).join(), q(U.uDim.value.x), U.uSee.value > 0.5, U.uEmD.value.z].join(), now = performance.now();
  const em = U.uEmD.value.z > 0.5; if (k === FAR.tkey || (FAR.tkey && FAR.tver === FAR.ver && FAR.tem === em && now - FAR.tnow < 300)) return; FAR.tem = em; FAR.tkey = k; FAR.tver = FAR.ver; FAR.tnow = now;
  if (!FAR.t0) farTabMake();
  FAR.t0.viewport.set(0, 0, FTAB.P, FTAB.S * (em ? 3 : 2)); FAR.t1.viewport.set(0, 0, FTAB.P, FTAB.S * (em ? 3 : 2) * FTAB.L);      // shelves without books only near the last book
  const rt = renderer.getRenderTarget(); FAR.tq.material = (now1 || FAR.level) > 1 ? FAR.tabMat : FAR.tabLite; renderer.setRenderTarget(FAR.t0); renderer.render(FAR.ts, FAR.tc); FAR.tq.material = FAR.blurMat; renderer.setRenderTarget(FAR.t1); renderer.render(FAR.ts, FAR.tc); renderer.setRenderTarget(rt);
}
function farTabMake() {
  {
    const o = { format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false };
    FAR.t0 = new THREE.WebGLRenderTarget(FTAB.P, FTAB.S * 3, Object.assign({ minFilter: THREE.LinearMipmapNearestFilter, generateMipmaps: true }, o)); FAR.t1 = new THREE.WebGLRenderTarget(FTAB.P, FTAB.S * 3 * FTAB.L, Object.assign({ minFilter: THREE.LinearFilter, generateMipmaps: false }, o));
    { const u = Object.assign({}, FAR.U, { uTab: { value: new THREE.Vector4(1, 8, 1, 1) }, tFac: { value: LKX.white }, uOn: { value: 1 } }); FAR.tabMat = farMat({ FARTAB: '' }, u); FAR.tabLite = farMat({ FARTAB: '', FARLITE: '' }, u); }
    FAR.blurMat = new THREE.ShaderMaterial({ uniforms: { t: { value: FAR.t0.texture } }, vertexShader: FAR_VS, fragmentShader: FTAB_FS, depthWrite: false, depthTest: false, extensions: { shaderTextureLOD: true } });
    FAR.tq = new THREE.Mesh(FAR.mesh.geometry, FAR.tabMat); FAR.tq.frustumCulled = false; FAR.ts = new THREE.Scene(); FAR.ts.add(FAR.tq); FAR.tc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); FAR.U.tFac.value = FAR.t1.texture;
  }
}
// railing pictures as flat pieces: our own railing from where the real pieces end, and in front of people everywhere else.
// Our own comes in over the real one, really blended (a dither shimmered there): it is given the depth of something a little nearer (gl_FragDepth), first the balusters
// at the end of their reach, further off, where a post is about five pixels wide (uRailB, repTick), all of it
const RAIL_VS = `varying vec3 vWp; varying vec2 vCell; varying float vPz; uniform vec4 uG; void main() { vec4 w = instanceMatrix * vec4(position, 1.0); vWp = w.xyz; vPz = projectionMatrix[3][2]; vCell = vec2(floor((instanceMatrix[3].x + (instanceMatrix[0][0] < -0.5 ? -0.5 : 0.5)) / uG.x), floor((instanceMatrix[3].y + 0.31) / uG.y)); gl_Position = projectionMatrix * viewMatrix * w; }`;
const RAIL_FS = `varying vec3 vWp; varying vec2 vCell; varying float vPz; uniform vec2 uPRef, uRailB; uniform vec4 uPFade, uRealK, uRepF;
${LK.GLSL}${FAR_LIB}
void main() {
  float sg = vWp.z > 0.0 ? -1.0 : 1.0; vec3 P = vec3(vWp.x - vCell.x * uG.x, vWp.y - vCell.y * uG.y, vWp.z * sg), D = vWp - cameraPosition, al = vec3(1.0); if (sg < 0.0) P.x = uG.x - P.x;
  float back = D.z * sg > 0.0 ? 1.0 : 0.0, k = clamp((uPFade.z - abs(vCell.y * uG.y - uPRef.y)) * uPFade.w, 0.0, 1.0), near = 0.0; D.xz *= sg;   // k: only on the floors where people have real bodies (they need it in front of them): over the last one it fades into the far pass's own railing, no row switches at once (npc.js, FADES). Along the gallery they end as before, so far off that a column of light does not bend there
  if ((sg < 0.0 ? 1.0 : 0.0) == uRep.z && abs(vCell.y) < 1.5) { // the cells where the real one stands: how much of it is gone (LK_VS, vRepK; look.js, uRealK, uRepF)
    float x = abs(vWp.x - uRep.x), rw = uRealK.x * mix(1.0, clamp((1.09 - abs(vCell.y - uRealK.y)) / 0.4, 0.0, 1.0), uRealK.z), b0 = max(back > 0.5 && vCell.y == 0.0 ? clamp((x - uRailB.x) * uRailB.y, 0.0, 1.0) : 0.0, 1.0 - clamp((uRepF.z - x) * uRepF.w, 0.0, 1.0)), a0 = max(b0, 1.0 - clamp(((vCell.y == 0.0 ? uRep.y : uRep.y * 0.8) - x) * uRepF.y, 0.0, 1.0));
    al = 1.0 - (1.0 - vec3(a0, vCell.y == 0.0 && back > 0.5 ? b0 : a0, b0)) * rw; near = b0 > 0.0 ? 0.165 : 0.066; }
  if (k < 0.01 || max(al.x, al.z) < 0.004) discard;
  shx = slt = lpH = 0.0; vec4 c; if (back > 0.5) c = railOwn(P.x, P.y, dFdx(P).xy, dFdy(P).xy, D, al); else { float x = D.x * (uG.w - abs(cameraPosition.z)) / max(abs(D.z), 1e-3); lpH = 0.5 * length(vec2(dFdx(x), dFdy(x))); slant(D); c = railFar(P.x, P.y, dFdx(P).xy, dFdy(P).xy); c.a *= P.y > 0.056 && P.y < 0.95 ? al.x : al.z; }
  float a = c.a * k; if (a < 0.004) discard;
#if defined(GL_EXT_frag_depth) || __VERSION__ >= 300
  gl_FragDepthEXT = max(0.0, gl_FragCoord.z + 0.5 * vPz * gl_FragCoord.w * (1.0 / max(1.0 - near / max(abs(D.z), 1e-3), 0.05) - 1.0));
#endif
  gl_FragColor = vec4(lkSrgb(lkTone(relight(c.rgb, P, vec3(0.0, 0.0, back > 0.5 ? -1.0 : 1.0)) * lkDim(length(cameraPosition - vWp)))), a); if (uRealK.w > 0.5) gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.1, 0.25, 1.0) * (0.3 + lum(gl_FragColor.rgb)), 0.6);
}`;
// the unseen solids: everywhere but where the real building stands. In the real cells beside you they begin where that gives way to the far view (mark in the matrix, farTick)
const OCC_VS = `varying float vD; uniform vec4 uRep; void main() { vec4 w = vec4((instanceMatrix * vec4(position, 1.0)).xyz, 1.0); vD = instanceMatrix[0][3] > 0.5 ? abs(w.x - uRep.x) : 1e9; gl_Position = projectionMatrix * viewMatrix * w; }`;
const OCC_FS = `varying float vD; uniform vec4 uRepF; void main() { if ((uRepF.z - vD) * uRepF.w > 1.0) discard; gl_FragColor = vec4(0.0); }`;
const farRailMat = () => new THREE.ShaderMaterial({ uniforms: LK.U, vertexShader: RAIL_VS, fragmentShader: RAIL_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, extensions: { derivatives: true, fragDepth: true } }), farOccMat = () => new THREE.ShaderMaterial({ uniforms: LK.U, vertexShader: OCC_VS, fragmentShader: OCC_FS, colorWrite: false });
function buildFar() { runAll(farSteps()); }
function* farSteps(ask) { // ask: at the start: the shaders for what follows are asked for as soon as they are known, and only the ones for the pictures are waited for
  if (!scene3) return; const t = TPL, g = t.g, lay = FAR.lay = yield* farLayoutSteps(t), first = !FAR.mesh, V4 = () => new THREE.Vector4();
  if (first) FAR.pics = null;
  yield; farPics(); yield;
  const col = (id, d) => { const o = t.objects.find(x => x.id === id), s = o && SEGT.matSrc(o, t), F = s && LK.FINISH[s.tex]; return lkLinCol(s ? (F && s.color === '#ffffff' && (F.base || F.far) || s.color) : d, 1, new THREE.Vector3()); };
  if (first) {
    Object.assign(LK.U, { tRail: { value: FAR.pics.rail.texture }, tRest: { value: FAR.pics.rest.texture }, tBay: { value: FAR.pics.bay.texture }, tCeil: { value: FAR.pics.ceil.texture }, tMarble: { value: lkTexture('marble') }, tCarpet: { value: lkTexture('carpet') }, uPRest: { value: V4() }, uPBay: { value: V4() }, uPCeil: { value: V4() }, uReal: { value: new THREE.Vector4(REAL.SR, REAL.FR, 0, 1) }, uRun: { value: V4() }, uSign: { value: V4() }, uKio: { value: V4() }, uPost: { value: V4() } });
    FAR.U = Object.assign({ uRot: { value: new THREE.Matrix3() }, uTan: { value: new THREE.Vector2(1, 1) }, uRes: { value: new THREE.Vector2(1, 1) }, uOpen: { value: [V4(), V4(), V4(), V4()] }, uRoom: { value: [V4(), V4(), V4(), V4()] }, uNOpen: { value: 0 }, uFli: { value: V4() }, uFliH: { value: 0 }, uPil: { value: V4() }, tKio: { value: TX.kiosk ? TX.kiosk.t : LKX.white }, uBed: { value: [0, 1, 2, 3, 4, 5, 6, 7].map(V4) }, uNBed: { value: 0 }, uBedTop: { value: 0.6 },
      cRoomWall: { value: new THREE.Vector3() }, cRoomFloor: { value: new THREE.Vector3() }, cRoomCeil: { value: new THREE.Vector3() }, cBed: { value: new THREE.Vector3() }, cBlanket: { value: new THREE.Vector3() }, uBnd: { value: new THREE.Vector4(-1e30, 1e30, -1e30, 1e30) }, tFac: { value: LKX.white }, uTab: { value: new THREE.Vector4(0, 1, 0.6, 1) }, uEdge: { value: new THREE.Vector4() }, uOn: { value: 1 }, uFade: { value: 1 }, uSeam: { value: 0 } }, LK.U);
    yield; FAR.mat = farMat({}); yield;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    FAR.lite = farMat({ FARLITE: '' }); yield;      // the same without what is only seen zoomed in, at the ends of the library or mirrored in the floor: half the work for the driver
    FAR.easy = new THREE.ShaderMaterial({ uniforms: FAR.U, vertexShader: FAR_VS, fragmentShader: farUsed(farSource(FAR_EASY_FS, {})), depthWrite: false, depthTest: true, depthFunc: THREE.LessEqualDepth, extensions: { derivatives: true, shaderTextureLOD: true } });   // stands in until the driver has finished the real one (farFull)
    FAR.mesh = new THREE.Mesh(geo, FAR.easy); FAR.mesh.frustumCulled = false; FAR.mesh.renderOrder = -10; FAR.mesh.raycast = () => { }; FAR.mesh.userData.far = true;
    const v = new THREE.Vector2(), U = FAR.U;
    FAR.mesh.onBeforeRender = (r, sc, cam) => {
      FAR.drawn = (FAR.drawn || 0) + 1;
      U.uTab.value.y = Math.min(LK.q.ns || 1, FAR.rays || 99); U.uTab.value.z = (z => z * z * (3 - 2 * z))(Math.max(0, Math.min(1, ((cam.zoom || 1) - 1) / 0.3))); LK.U.uSee.value = U.uTab.value.z * Math.max(0, Math.min(1, (1 - U.uGS.value.w) / 0.12));      // all of it as soon as the day light goes: a part of it is light at a wrong place
      U.uTab.value.w = Math.max(1, T.pr); cam.updateMatrixWorld(); U.uRot.value.setFromMatrix4(cam.matrixWorld); U.uOn.value = cam.isPerspectiveCamera ? 1 : 0; const P = cam.projectionMatrix.elements; U.uTan.value.set(1 / P[0], 1 / P[5]);
      if (P[8] || P[9]) { const m = U.uRot.value.elements, a = P[8] / P[0], b = P[9] / P[5]; for (let i = 0; i < 3; i++) m[6 + i] -= a * m[i] + b * m[3 + i]; }      // a camera that looks past its middle (a piece of a picture, or one moved by a part of a pixel)
      const E = EDGE.far, LL = G.segLen, HH = G.floorH, ok = n => isFinite(n) && Math.abs(n) < 1e5;
      U.uBnd.value.set(E && ok(E.sLo) ? E.sLo * LL : -1e30, E && ok(E.sHi) ? (E.sHi + 1) * LL : 1e30, E && ok(E.fLo) ? E.fLo * HH : -1e30, E && ok(E.fHi) ? (E.fHi + 1) * HH - 0.3 : 1e30);
      U.uEdge.value.set(0, ((((EDGE.oF || 0) + edgeShift()) % 64) + 64) % 64 * HH, E && E.step ? E.step[0] * LL : 0, E && E.step ? E.step[1] : 0);
      const rt = r.getRenderTarget(); if (rt) U.uRes.value.set(rt.width, rt.height); else { r.getDrawingBufferSize(v); U.uRes.value.copy(v); } if (FAR.truth) U.uRes.value.multiplyScalar(FAR.truth);      // the reference: each of its samples is as narrow as their distance
      U.uFade.value = FAR.fadeV == null ? 1 : FAR.fadeV; U.uSeam.value = LOD.seams || LOD.pops ? 1 : 0;
    };
    scene.add(FAR.mesh);
  }
  if (ask) { const g1 = new THREE.PlaneGeometry(1, 1); FAR.railMat = FAR.railMat || farRailMat(); FAR.occMat = FAR.occMat || farOccMat(); shaderAsk(postList().concat([FAR.mesh, new THREE.InstancedMesh(g1, FAR.railMat, 1), new THREE.InstancedMesh(g1, FAR.occMat, 1)])).catch(() => { }); yield* ask(); }
  LK.U.tBack.value = LKX.black; yield* farPicSteps(t, lay); LK.U.tBack.value = FAR.pics.back.texture; yield; FAR.ver = (FAR.ver || 0) + 1;
  const U = FAR.U, set4 = (u, p) => u.value.set(p[0], 1 / p[1], p[2], 1 / p[3]);
  set4(U.uPRail, PIC.rail); set4(U.uPRest, PIC.rest); set4(U.uPBay, [0, 3.048, 0, PIC.bay[3]]); set4(U.uPCeil, [PIC.ceil[0], PIC.ceil[1], 0, g.walkway]);
  const R = lay.R, ru = t.objects.find(o => o.id === 'carpet'), re = ru && eff(ru, t); if (re) U.uRun.value.set(-re.p[2] - re.s[2] / 2 - R, -re.p[2] + re.s[2] / 2 - R, 0, 0); else U.uRun.value.set(-9, -8, 0, 0);
  const sg = t.objects.find(o => o.tag === 'sign'), se = sg && eff(sg, t); if (se) U.uSign.value.set(se.p[0], se.p[1], se.s[0] / 2, se.s[1] / 2); else U.uSign.value.set(-99, 0, 0, 0);
  const ki = t.objects.find(o => o.inter === 'kiosk' && o.anchor === 'rail'), ke = ki && eff(ki, t); if (ke) U.uKio.value.set(ke.p[0] - ke.s[0] / 2, ke.p[0] + ke.s[0] / 2, ke.p[1] + ke.s[1] / 2, -ke.p[2] - ke.s[2] / 2 - R); else U.uKio.value.set(0, 0, 0, 0);
  const po = t.objects.find(o => o.type === 'posts' && o.fit === 'seg'), ba = t.objects.find(o => o.type === 'balusters' && o.fit === 'seg'), ps = po ? Math.max(0.5, po.params.spacing || 3.2) : 0; if (ba) U.uPost.value.set(0.12, ps && Math.abs(PIC.rail[1] / ps - Math.round(PIC.rail[1] / ps)) < 1e-6 ? ps : 0, 0.125, 0.25); else U.uPost.value.set(0, 0, 0, 0);
  const fl = lay.objs.filter(x => x.o.type === 'stairs' && isInterior(x.o, t, x.b)).sort((a, b) => a.b[1] - b.b[1])[0], pi = lay.objs.filter(x => x.o.type === 'pilaster' && x.b[5] < -R).sort((a, b) => a.b[0] - b.b[0]), W0 = R + g.walkway;
  if (TX.kiosk) U.tKio.value = TX.kiosk.t;
  if (fl) { U.uFli.value.set(fl.b[0], fl.b[3], -W0 - fl.b[5], -W0 - fl.b[2]); U.uFliH.value = fl.b[4]; } else U.uFli.value.set(0, 0, 0, 0);
  if (pi.length > 1 && pi[0].b[0] >= PIC.rest[0] && pi[pi.length - 1].b[3] <= PIC.rest[0] + PIC.rest[1]) U.uPil.value.set(pi[0].b[3], pi[pi.length - 1].b[0], pi[pi.length - 1].b[3], 1); else U.uPil.value.set(0, 0, 0, 0);
  U.uNOpen.value = lay.openings.length; U.uNBed.value = lay.beds.length; U.uBedTop.value = lay.beds.length ? lay.beds.reduce((a, b) => Math.max(a, b[4]), 0) + 0.04 : 0.6;
  lay.openings.forEach((o, i) => { U.uOpen.value[i].set(o.x0, o.x1, o.top, 0); U.uRoom.value[i].set(o.rx0, o.rx1, o.depth, o.ceil); }); lay.beds.forEach((b, i) => U.uBed.value[i].set(b[0], b[1], b[2], b[3]));
  U.cRoomWall.value.copy(col('bedWallR', '#efe8dc')); U.cRoomFloor.value.copy(col('bedFloor', '#d9cfbf')); U.cRoomCeil.value.copy(col('bedCeil', '#f6f2ea')); U.cBed.value.copy(col('bed1Sheet', '#fbfaf7')); U.cBlanket.value.copy(col('bed1Blanket', '#3E4C5E'));
  // flat railing pieces for every cell (sorted far to near), and unseen solids that hide people behind walls and floors where the far pass draws the building.
  // Order: the real building, the far pass in what is left of the picture, the unseen solids, and only then people and loose things (or they show through the walls)
  lib.renderOrder = -30;
  [FAR.rails, FAR.occ].forEach(m => { if (m) { scene.remove(m); m.geometry.dispose(); } });
  const cells = lib.userData.cells.slice(), far = c => Math.hypot(c.si * g.segLen, c.fi * g.floorH, c.side === ROOM.side ? 0 : 30); cells.sort((a, b) => far(b) - far(a));
  const pr = PIC.rail, rg = new THREE.PlaneGeometry(g.segLen, pr[3]); rg.translate(g.segLen / 2, pr[2] + pr[3] / 2, -R);
  FAR.railMat = FAR.railMat || farRailMat();
  yield; const im = (geo, mat, order) => { const m = new THREE.InstancedMesh(geo, mat, cells.length); cells.forEach((c, i) => m.setMatrixAt(i, c.M)); m.instanceMatrix.needsUpdate = true; m.frustumCulled = false; m.renderOrder = order; m.raycast = () => { }; m.userData = { far: true, cells }; scene.add(m); return m; };
  FAR.rails = im(rg, FAR.railMat, 30);
  const solids = [boxG(g.segLen, 0.42, g.walkway + 0.2, g.segLen / 2, -0.2, -(R + g.walkway / 2)), boxG(lay.shX1 - lay.shX0 + 0.3, g.floorH - 0.3, 0.3, (lay.shX0 + lay.shX1) / 2, (g.floorH - 0.3) / 2, -lay.shZ - 0.24)];
  lay.wallFace.forEach(w => { if (w.o.type !== 'shelves' && w.b[3] - w.b[0] < 6) solids.push(boxG(w.b[3] - w.b[0], w.b[4] - w.b[1], w.b[5] - w.b[2], (w.b[0] + w.b[3]) / 2, (w.b[1] + w.b[4]) / 2, (w.b[2] + w.b[5]) / 2)); });
  if (ke) solids.push(boxG(ke.s[0], ke.s[1], ke.s[2], ke.p[0], ke.p[1], ke.p[2]));   // somebody behind the kiosk stands behind it
  FAR.occMat = FAR.occMat || farOccMat(); FAR.occ = im(merge(solids), FAR.occMat, -8); FAR.key = '';
  FAR.mesh.visible = FAR.on;
}
// take the pictures again (light or graphics memory changed)
function farRefresh() { if (!FAR.lay || SAFE.on) return; LK.U.tBack.value = LKX.black; farPictures(TPL, FAR.lay); LK.U.tBack.value = FAR.pics.back.texture; FAR.ver = (FAR.ver || 0) + 1; }
// unseen solids and flat railings only for cells that exist and are not real; called when the cells around the player change
// A finer far view (farStep in start.js: simple -> real -> all) does not switch at once: for half a second the one before is drawn as well, under it, and the new one comes in
// as a fine dither over it (uFade). Back to a lighter one (too slow here) goes at once.
const LOD = { seams: false, pops: false, fadeMs: 500 };
function farFade() {
  const M = FAR.mesh.material, now = performance.now();
  if (M !== FAR.shown) { const was = FAR.shown; FAR.shown = M;
    if (was && M !== FAR.easy && LOD.fadeMs > 0 && !SAFE.on) { if (!FAR.old) { FAR.old = new THREE.Mesh(FAR.mesh.geometry, was); FAR.old.frustumCulled = false; FAR.old.renderOrder = -11; FAR.old.raycast = () => { }; FAR.old.userData.far = true; FAR.old.onBeforeRender = (r, sc, cam) => { FAR.mesh.onBeforeRender(r, sc, cam); FAR.U.uFade.value = 1; }; } FAR.old.material = was; scene.add(FAR.old); FAR.old.visible = true; FAR.fadeT = now; }
    else if (FAR.old) FAR.old.visible = false; }
  if (FAR.old && FAR.old.visible) { const u = (now - FAR.fadeT) / LOD.fadeMs; FAR.fadeV = Math.min(1, Math.max(0.02, u)); if (u >= 1 || !FAR.mesh.visible) { FAR.old.visible = false; FAR.fadeV = 1; } } else FAR.fadeV = 1;
}
function farTick() {
  if (FAR.mesh) farFade();
  // the clocks and day signs across the chasm go on too: once every five game minutes (five seconds)
  const m5 = Math.floor(st.time / 5); if (FAR.restAgain && !SAFE.on && m5 !== FAR.restMin && performance.now() - (FAR.restT || 0) > 4000) { FAR.restMin = m5; FAR.restT = performance.now(); updateDynamicTex(true); LK.U.tBack.value = LKX.black; FAR.shots++; FAR.restAgain(); LK.U.tBack.value = FAR.pics.back.texture; }
  if (!FAR.occ) return; const K = LK.U.uRealK.value, dith = K.x < 1 || K.z > 0, key = EDGE.key + '|' + ROOM.side + ROOM.out + dith; LK.U.uReal.value.set(ROOM.out || dith ? -1 : REAL.SR, REAL.FR, ROOM.side, 1); if (key === FAR.key) return; FAR.key = key;   // dith: the real gallery is fading (look.js, uRealK): the far view draws it all, and the unseen solids hide people behind its walls there too
  for (const m of [FAR.occ, FAR.rails]) { m.userData.cells.forEach((c, i) => { const gone = EDGE.gR && (edgeAt(c.fi, c.si) === 0 || (m === FAR.rails && edgeLow(c.fi, c.si))); const part = m === FAR.occ && !dith && realCell(c); m.setMatrixAt(i, gone || (part && (!c.si || SAFE.on)) ? ZM0 : c.M); if (part && c.si && !gone && !SAFE.on) m.instanceMatrix.array[i * 16 + 3] = 1; }); m.instanceMatrix.needsUpdate = true; }
}
if (window.BabelWorld) { window.BabelWorld.far = FAR; window.BabelWorld.lod = LOD; }
/*@dev*/
(function () { // dev: which model every upright, post, baluster and beam uses, and where one gives way to another; and a walk to look at it: along the shelves, along the railing, turning, once slowly and once running
  if (typeof document === 'undefined') return; const ref = document.getElementById('dNpcFreeze'); if (!ref) return; const $$ = id => document.getElementById(id), row = document.createElement('div'); row.className = 'row';
  row.innerHTML = '<button type="button" id="dPops">Pops: which model where</button><button type="button" id="dPopWalk">Test walk</button><button type="button" id="dPopOld">Hard switches (as before)</button>'; ref.parentNode.parentNode.appendChild(row);
  $$('dPops').onclick = () => { LOD.pops = !LOD.pops; $$('dPops').classList.toggle('on', LOD.pops); toast(LOD.pops ? 'Green: close model, yellow: lighter model, blue-green: only one model, blue: picture, pink: drawn by the shelf, red: one gives way to the other' : 'Pops off', 6000); };
  $$('dPopOld').onclick = () => { REP.soft = !REP.soft; $$('dPopOld').classList.toggle('on', !REP.soft); toast(REP.soft ? 'Soft: one model gives way to the other' : 'Hard: every model switches at its distance'); };
  let on = 0; const stop = say => { if (!on) return; on = 0; $$('dPopWalk').classList.remove('on'); removeEventListener('pointerdown', stop, true); removeEventListener('keydown', stop, true); if (say === true) toast('Test walk done'); };
  LOD.walk = () => { // half a minute; a touch or a key ends it
    if (on) { stop(); return; } if (!scene3 || pl.falling || pose) { toast('Stand on the walkway first'); return; } closeAll(); const id = on = Date.now(), side = sideOf(st.z) ? 1 : -1, d0 = side < 0 ? -Math.PI / 2 : Math.PI / 2; Object.assign(st, { x: 12, z: side * (railZ() + 1.6), y: 0.03, pitch: -0.03, fly: false }); $$('dPopWalk').classList.add('on'); setTimeout(() => { addEventListener('pointerdown', stop, true); addEventListener('keydown', stop, true); }, 300);
    let t = 0, last = performance.now(); const go = now => { if (on !== id) return; const dt = Math.min(0.1, (now - last) / 1000); last = now; t += dt; if (t > 30) { stop(true); return; } const run = t > 15, u = t % 15, look = u < 5 ? 0.25 : u < 10 ? -0.25 : 0.6 * Math.sin((u - 10) * 1.9); st.x -= side * dt * (run ? 4.5 : 1.5); st.yaw = d0 + look; requestAnimationFrame(go); }; requestAnimationFrame(go);
  };
  $$('dPopWalk').onclick = LOD.walk;
})();
/*@/dev*/
