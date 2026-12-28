// =====================================================================
// people far away: beyond the range in which people have real bodies (npc.js: radii(), FR floors and SR segments each way), everybody is drawn as a small
// flat figure that always faces the camera: white smock, head and hair, bare arms and shins, in one of eight poses (standing from the front and the back,
// two steps of walking, reading at the shelf, leaning on the railing, sitting with the legs over the edge, sitting on the floor). The same people at the
// same places as up close: peopleAt() and their day plans (npcFind). Where the real bodies fade out at the end of their range, the figures fade in by as
// much (the same formula as the fade in look.js), so one turns into the other. One instanced quad per person, one small picture for all poses.
// What the far pass paints (floors, railings) does not hide anything by depth, so the figure's shader works out itself whether a floor or the railing of
// the person's own gallery is in the way. The day plans of rooms that come into view are made a few at a time (FARP.budget ms a picture); the figures of
// a room fade in when its plans are ready.
// =====================================================================
const FARP = { on: true, seams: false, mesh: null, cap: 1500, budget: 0.4, list: [], queue: [], cur: null, cam: null, frame: 0, pass: 0, n: 0, ms: 0, msPlan: 0, rooms: 0, planned: 0, maxFloors: 80, maxSegs: 20, minPx: 1.2, maxRooms: 300, roomMap: new Map(), passMs: 0.35 };
const FARP_POSE = { stand: 0, walk: 1, read: 2, lean: 3, dangle: 4, readSit: 5, kiosk: 0, fountain: 2, search: 0 };   // others are behind the wall (bath, sink, stairs, sleep)
// the picture of the poses: 8 cells of 64 x 128 px, 64 px a metre, the feet 0.1 m above the bottom (sitting on the edge: the floor 0.75 m above it).
// R = smock, G = skin, B = hair (each with its shade), A = cover. The shader puts in the colours
function farpAtlas() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = keptPen(c), K = 64, sm = v => `rgb(${v},0,0)`, sk = v => `rgb(0,${v},0)`, hr = v => `rgb(0,0,${v})`;
  const cell = (i, y0, f) => { g.save(); g.translate(i * 64 + 32, 128 + y0 * K); g.scale(K, -K); f(); g.restore(); };   // metres, y up, feet at 0
  const ell = (x, y, rx, ry, col) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI); g.fill(); };
  const poly = (col, ...p) => { g.fillStyle = col; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
  const limb = (col, w, ...p) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  const smock = (top, hem, wt, wh, dx) => { const gr = g.createLinearGradient(0, hem, 0, top); gr.addColorStop(0, sm(196)); gr.addColorStop(1, sm(246)); g.fillStyle = gr; g.beginPath(); g.moveTo(-wt / 2 + (dx || 0), top); g.lineTo(wt / 2 + (dx || 0), top); g.lineTo(wh / 2, hem); g.lineTo(-wh / 2, hem); g.closePath(); g.fill(); };
  const head = (x, y, front, s) => { s = s || 1; ell(x, y - 0.012, 0.012 * s + 0.03, 0.06, sk(200)); if (front) { ell(x, y + 0.08, 0.085, 0.105, sk(232)); g.fillStyle = hr(255); g.beginPath(); g.ellipse(x, y + 0.115, 0.092, 0.085, 0, 0, Math.PI); g.fill(); } else ell(x, y + 0.085, 0.09, 0.11, hr(255)); };
  const standing = (front) => () => { // from the front or the back: smock to the knee, short sleeves, bare forearms and shins
    limb(sk(206), 0.085, -0.08, 0.60, -0.08, 0.06); limb(sk(206), 0.085, 0.08, 0.60, 0.08, 0.06); ell(-0.085, 0.035, 0.06, 0.035, sk(196)); ell(0.085, 0.035, 0.06, 0.035, sk(196));
    smock(1.43, 0.56, 0.40, 0.46); limb(sm(226), 0.10, -0.21, 1.38, -0.25, 1.10); limb(sm(226), 0.10, 0.21, 1.38, 0.25, 1.10); limb(sk(214), 0.075, -0.25, 1.08, -0.26, 0.80); limb(sk(214), 0.075, 0.25, 1.08, 0.26, 0.80);
    ell(-0.265, 0.76, 0.045, 0.06, sk(206)); ell(0.265, 0.76, 0.045, 0.06, sk(206)); head(0, 1.50, front); };
  const walking = (a) => () => { // from the side, facing +x; a: 1 = legs apart, 0 = passing
    const st = 0.17 * a; limb(sk(190), 0.085, 0, 0.62, -st - 0.02, 0.06); ell(-st + 0.04, 0.035, 0.08, 0.035, sk(186)); limb(sm(204), 0.10, 0.02, 1.36, -0.12 * a + 0.02, 1.12); limb(sk(196), 0.07, -0.12 * a + 0.02, 1.10, -0.16 * a + 0.06, 0.84);
    smock(1.43, 0.56, 0.24, 0.30 + 0.12 * a, 0.01); limb(sk(214), 0.085, 0, 0.62, st + 0.03, 0.06); ell(st + 0.08, 0.035, 0.08, 0.035, sk(206));
    limb(sm(228), 0.10, 0.0, 1.36, 0.12 * a, 1.12); limb(sk(216), 0.07, 0.12 * a, 1.10, 0.16 * a + 0.05, 0.84); ell(0.0, 1.488, 0.045, 0.06, sk(200)); ell(0.03, 1.58, 0.075, 0.105, sk(230)); g.fillStyle = hr(255); g.beginPath(); g.ellipse(0.005, 1.60, 0.085, 0.09, 0, 0.2, Math.PI + 1.3); g.fill(); };
  const reading = () => { // from the back, the arms up holding a book in front
    limb(sk(206), 0.085, -0.08, 0.60, -0.08, 0.06); limb(sk(206), 0.085, 0.08, 0.60, 0.08, 0.06); smock(1.43, 0.56, 0.40, 0.46); limb(sm(220), 0.10, -0.21, 1.38, -0.27, 1.16, -0.16, 1.12); limb(sm(220), 0.10, 0.21, 1.38, 0.27, 1.16, 0.16, 1.12); head(0, 1.47, false); };
  const leaning = () => { // from the front, bent over the railing, forearms on it
    limb(sk(200), 0.085, -0.09, 0.60, -0.10, 0.06); limb(sk(200), 0.085, 0.09, 0.60, 0.10, 0.06); smock(1.30, 0.56, 0.42, 0.46); limb(sm(226), 0.10, -0.21, 1.26, -0.26, 1.13); limb(sm(226), 0.10, 0.21, 1.26, 0.26, 1.13);
    limb(sk(218), 0.08, -0.27, 1.12, -0.05, 1.12); limb(sk(218), 0.08, 0.27, 1.12, 0.05, 1.12); head(0, 1.30, true); };
  const dangling = () => { // from the front: sitting on the edge, knees over it, shins hanging down
    limb(sk(206), 0.085, -0.075, 0.02, -0.085, -0.50); limb(sk(206), 0.085, 0.075, 0.02, 0.085, -0.50); ell(-0.09, -0.54, 0.05, 0.04, sk(196)); ell(0.09, -0.54, 0.05, 0.04, sk(196));
    smock(0.86, 0.0, 0.40, 0.42); poly(sm(214), -0.21, 0.08, 0.21, 0.08, 0.20, -0.02, -0.20, -0.02); limb(sm(224), 0.10, -0.21, 0.82, -0.27, 0.56); limb(sm(224), 0.10, 0.21, 0.82, 0.27, 0.56); limb(sk(212), 0.075, -0.27, 0.54, -0.29, 0.22); limb(sk(212), 0.075, 0.27, 0.54, 0.29, 0.22); head(0, 0.93, true); };
  const sitting = () => { // from the front: sitting on the floor, knees up, a book on them
    limb(sk(206), 0.09, -0.10, 0.48, -0.11, 0.04); limb(sk(206), 0.09, 0.10, 0.48, 0.11, 0.04); smock(0.80, 0.06, 0.40, 0.46); poly(sm(230), -0.18, 0.50, 0.18, 0.50, 0.16, 0.36, -0.16, 0.36);
    limb(sk(214), 0.075, -0.24, 0.74, -0.16, 0.46); limb(sk(214), 0.075, 0.24, 0.74, 0.16, 0.46); poly(sm(250), -0.11, 0.52, 0.11, 0.52, 0.11, 0.42, -0.11, 0.42); head(0, 0.86, true); };
  [[0, -0.1, standing(true)], [1, -0.1, standing(false)], [2, -0.1, walking(1)], [3, -0.1, walking(0.15)], [4, -0.1, reading], [5, -0.1, leaning], [6, -0.75, dangling], [7, -0.1, sitting]].forEach(([i, y, f]) => cell(i, y, f));
  const t = new THREE.CanvasTexture(pixelsOf(c)); t.premultiplyAlpha = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
const FARP_VS = `
attribute vec4 iA, iB, iC;              // A: feet (NPC frame), at game minute w; B: velocity x, z (m a game minute), facing (world angle), pose; C: skin + 8 hair, height, 0 or 1 + since when a real body is drawn for this person (it fades the other way), shown since (s)
uniform vec4 uG, uPFade, uSil; uniform vec2 uPRef; uniform vec3 uSkin[8], uHair[8];   // uSil: game minutes, real seconds, radians a pixel, show the seams
varying vec2 vU0, vU1; varying float vW, vA, vYb, vSg, vNear; varying vec3 vWp, vSk, vHr;
void main() {
  vec3 P = iA.xyz + vec3(iB.x, 0.0, iB.y) * clamp(uSil.x - iA.w, 0.0, 30.0);   // walkers go on by themselves until the next update
  vec3 W = (modelMatrix * vec4(P, 1.0)).xyz; vec2 tc = cameraPosition.xz - W.xz; float dh = max(length(tc), 1e-3); vec2 f = tc / dh; vec3 r = vec3(f.y, 0.0, -f.x);
  float pose = iB.w, s = iC.y, c0 = 0.0, c1 = -1.0, w = 0.0, mir = 1.0, y0 = -0.1; bool front = dot(vec2(sin(iB.z), cos(iB.z)), f) > 0.0;
  if (pose < 0.5) c0 = front ? 0.0 : 1.0;
  else if (pose < 1.5) { vec2 v = iB.xy / max(length(iB.xy), 1e-5); c0 = 2.0; c1 = 3.0; w = abs(fract(dot(P.xz, v) / 0.62) * 2.0 - 1.0); mir = dot(v, r.xz) < 0.0 ? -1.0 : 1.0; }
  else if (pose < 2.5) c0 = front ? 0.0 : 4.0;
  else if (pose < 3.5) c0 = front ? 5.0 : 1.0;
  else if (pose < 4.5) { c0 = 6.0; y0 = -0.75; }
  else c0 = 7.0;
  if (c1 < 0.0) c1 = c0;
  float u = position.x * mir + 0.5; vU0 = vec2((c0 + u) / 8.0, position.y); vU1 = vec2((c1 + u) / 8.0, position.y); vW = w;
  vec3 Wp = W + r * position.x * s + vec3(0.0, (y0 + 2.0 * position.y) * s, 0.0); vWp = Wp; vYb = W.y; vSg = W.z < 0.0 ? -1.0 : 1.0;
  float d = length(cameraPosition - (W + vec3(0.0, 0.9, 0.0))), px = 1.72 * s / max(d * uSil.z, 1e-6), a = smoothstep(1.0, 2.0, px) * clamp((uSil.y - iC.w) * 1.6, 0.0, 1.0);
  vNear = iC.z;
  if (iC.z > 0.5) a *= 1.0 - clamp((uSil.y - iC.z + 1.0) * 2.0, 0.0, 1.0) * clamp((uPFade.x - abs(W.x - uPRef.x)) * uPFade.y, 0.0, 1.0) * clamp((uPFade.z - abs(floor((W.y + 1.21) / uG.y) * uG.y - uPRef.y)) * uPFade.w, 0.0, 1.0);   // the real body's fade (look.js, FADES), the other way round
  vA = a; float k = floor(iC.x / 8.0 + 0.01); vSk = uSkin[int(iC.x - 8.0 * k + 0.01)]; vHr = uHair[int(k)];
  gl_Position = a < 0.003 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(Wp, 1.0);
}`;
const FARP_FS = `
uniform sampler2D tSil, tRail; uniform vec4 uSil; uniform vec3 uSmock;
varying vec2 vU0, vU1; varying float vW, vA, vYb, vSg, vNear; varying vec3 vWp, vSk, vHr;
${LK.GLSL}
void main() {
  vec4 m = mix(texture2D(tSil, vU0), texture2D(tSil, vU1), vW); float a = m.a * vA; if (a < 0.004) discard;
  // what the far pass paints in front of this person: the floor under them, the one over them, the railing of their gallery
  float R = uG.z, H = uG.y, ac = vSg * cameraPosition.z, ap = vSg * vWp.z;
  if (ac > R - 0.05) { if (abs(vYb) > 1.0) discard; }          // the camera stands in a gallery on this side: only its own floor can be seen
  else if (ap > R) {
    float t = (R - ac) / (ap - ac); vec3 E = mix(cameraPosition, vWp, t); float ye = E.y - vYb, fw = max(fwidth(ye), 1e-4), k = clamp(ye / fw + 0.5, 0.0, 1.0) * clamp((H - 0.42 - ye) / fw + 0.5, 0.0, 1.0);
    if (ye < 1.45 && k > 0.0) { float xl = E.x - floor(E.x / uG.x) * uG.x; if (vSg > 0.0) xl = uG.x - xl; vec2 uv = vec2((xl - uPRail.x) * uPRail.y, (ye - uPRail.z) * uPRail.w); if (uv.y > 0.0 && uv.y < 1.0) k *= 1.0 - texture2D(tRail, uv).a; }
    a *= k; if (a < 0.004) discard;
  }
  vec3 alb = (m.r * uSmock + m.g * vSk + m.b * vHr) / max(m.a, 1e-3);
  float xl = vWp.x - floor(vWp.x / uG.x) * uG.x; if (vSg > 0.0) xl = uG.x - xl; vec3 P = vec3(xl, clamp(vWp.y - vYb, 0.1, 2.0), -max(ap, R + 0.05));
  vec3 E = giGallery(normalize(vec3(0.0, 0.3, 1.0)), P); alb = lkDusk(alb, E);
  vec3 col = alb * E * lkDim(length(cameraPosition - vWp));
  if (uSil.w > 0.5) col = mix(col, vNear > 0.5 ? vec3(0.1, 0.9, 0.2) : vec3(1.0, 0.15, 0.1), 0.65);
  gl_FragColor = vec4(lkSrgb(lkTone(col)) * a, a);
}`;
function farpBuild() {
  if (FARP.mesh) { scene.add(FARP.mesh); return; }
  const N = FARP.cap, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); q.translate(0, 0.5, 0); g.index = q.index; g.setAttribute('position', q.attributes.position);
  for (const k of ['iA', 'iB', 'iC']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
  g.attributes.iC.array[3] = 1e9; g.instanceCount = 1;   // one that is never seen, so the shader is used once at the start (start.js, drawEach)
  const pal = (a, n) => { const l = a.map(h => { const c = new THREE.Color(h); c.convertSRGBToLinear(); return new THREE.Vector3(c.r, c.g, c.b); }); while (l.length < n) l.push(l[0]); return l; };
  const sm = new THREE.Color(SMOCK); sm.convertSRGBToLinear();
  const U = Object.assign({}, LK.U, { tSil: { value: farpAtlas() }, uSil: { value: new THREE.Vector4(0, 0, 0.002, 0) }, uSkin: { value: pal(SKIN, 8) }, uHair: { value: pal(HAIR, 8) }, uSmock: { value: new THREE.Vector3(sm.r, sm.g, sm.b) } });
  if (!U.tRail) U.tRail = { value: LKX.black };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: FARP_VS, fragmentShader: FARP_FS, transparent: true, premultipliedAlpha: true, depthWrite: false, depthTest: true, extensions: { derivatives: true } });
  const m = FARP.mesh = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 31; m.raycast = () => { }; m.matrixAutoUpdate = true; m.count = 1; m.userData.farPeople = true; FARP.U = U;
  scene.add(m);
}
// where one person is at a game minute, for the figure: position in the segment (side 0 frame), velocity, pose, facing, until when that holds (absolute game minute)
const _fp = [0, 0, 0];
function farpState(p, time, o) {
  const f = npcFind(p, time), e = f.e, m = f.m, base = time - m, S = spots();
  if (m < e.tA && e.L > 0.05 && e.tA > e.t0) { // walking: along the path at its mean speed (as approxPos)
    const T = e.tA - e.t0, fd = e.L * (m - e.t0) / T, C = e.C, P = e.P; let i = 1; while (i < P.length - 1 && C[i] < fd) i++;
    const a = P[i - 1], b = P[i], sl = C[i] - C[i - 1] || 1, u = Math.max(0, Math.min(1, (fd - C[i - 1]) / sl)), sp = e.L / T;
    o.x = a[0] + (b[0] - a[0]) * u; o.z = a[1] + (b[1] - a[1]) * u; o.y = a[2] + (b[2] - a[2]) * u; o.vx = (b[0] - a[0]) / sl * sp; o.vz = (b[1] - a[1]) / sl * sp; o.pose = 1; o.yaw = Math.atan2(o.vx, o.vz);
    let uc = 1; if ((a[1] - S.W) * (b[1] - S.W) < 0) { const q = (S.W - a[1]) / (b[1] - a[1]); if (q > u) uc = q; }   // through a doorway: only until the wall
    o.until = base + e.t0 + (C[i - 1] + uc * sl) / e.L * T; o.hid = o.z < S.W - 0.05 || o.y > 0.3 || Math.abs(b[2] - a[2]) > 0.01; o.at = time; return o;
  }
  const A = e.A, pose = FARP_POSE[ACTS[e.act].pose] != null ? FARP_POSE[ACTS[e.act].pose] : FARP_POSE[e.act]; o.vx = o.vz = 0; o.y = A.y || 0; o.until = base + e.t1; o.at = time;
  o.hid = pose == null || A.z < S.W - 0.05 || o.y > 0.3; o.pose = pose == null ? 0 : pose; o.x = A.x; o.z = A.z + (pose === 4 ? 0.58 : pose === 3 ? 0.35 : pose === 5 ? -0.27 : 0);
  const yw = pose === 5 ? A.yaw + Math.PI : A.yaw; o.yaw = Math.atan2(-Math.sin(yw), -Math.cos(yw)); return o;   // facing, as an angle of (x, z)
}
// the figure of one person into its place in the lists
function farpWrite(r, k, time) {
  const g = FARP.mesh.geometry, A = g.attributes.iA.array, B = g.attributes.iB.array, C = g.attributes.iC.array, s = r.s, L = G.segLen, o = k * 4, X0 = (r.si + NPC.dsi) * L, Y0 = (r.fi + NPC.dfi) * G.floorH, sd = r.side ? -1 : 1;
  A[o] = r.side ? X0 + L - s.x : X0 + s.x; A[o + 1] = Y0 + s.y; A[o + 2] = sd * s.z; A[o + 3] = s.at;
  B[o] = sd * s.vx; B[o + 1] = sd * s.vz; B[o + 2] = r.side ? s.yaw + Math.PI : s.yaw; B[o + 3] = s.pose;
  C[o] = r.col; C[o + 1] = r.p.d.h; C[o + 2] = r.nz = farpNearZ(r); C[o + 3] = r.born;
}
// the real body of someone in the range of real people: 0 = none is drawn, else 1 + since when (real seconds; it fades in over half a second, npcFill)
function farpNearZ(r) { if (!r.near) return 0; const R = NPC.rooms && NPC.rooms.get(r.p.room.key), e = R && R.list[r.p.i]; r.ne = e; return !e || e.young || !e.posed ? 0 : 1 + (e.born || 0); }
// make the day plans of the rooms that wait for them (the costly part), nearest first, within the budget of this picture
function farpPlans(time) {
  const t0 = performance.now(), day = Math.floor((time - 360) / 1440); let n = 0; FARP.tokens = Math.min(3 * FARP.budget, (FARP.tokens || 0) + FARP.budget);   // a room's plans cost about half a millisecond, four times that on a phone: on average no more than the budget a picture
  while (FARP.queue.length && FARP.tokens > 0) { const q = FARP.queue.shift(); if (q.ppl[0].room.days.has(day)) continue; const a = performance.now(); for (const p of q.ppl) npcFind(p, time); FARP.tokens -= performance.now() - a; n++; }
  if (n) { FARP.planned += n; FARP.soon = true; } FARP.msPlan = performance.now() - t0;
}
// which rest areas are in view, near enough to be more than a pixel tall and not (wholly) drawn with real bodies: their people into the lists
const _fb = typeof THREE !== 'undefined' ? { f: new THREE.Frustum(), m: new THREE.Matrix4(), b: new THREE.Box3() } : null;
function farpPass(time) {
  const t00 = performance.now();
  const L = G.segLen, H = G.floorH, Rr = G.chasm / 2, Ww = Rr + G.walkway, gp = FARP.mesh.position, c = camera.position, cx = c.x, cy = c.y, cz = c.z;   // all in the world of the picture; the people's own frame is that of NPC.group (gp)
  const rad = FARP.mesh.material.uniforms.uSil.value.z, dmax = 1.72 / (FARP.minPx * rad), F = _fb.f;
  camera.updateMatrixWorld(); const pc = _fb.pc || (_fb.pc = new THREE.PerspectiveCamera()); pc.fov = Math.min(170, camera.fov + 16);  const D2R = Math.PI / 180, hv = camera.fov * D2R / 2 + 8 * D2R, hh = Math.atan(Math.tan(camera.fov * D2R / 2) * camera.aspect) + 8 * D2R; pc.aspect = Math.tan(Math.min(1.5, hh)) / Math.tan(Math.min(1.5, hv)); pc.near = 0.1; pc.far = 2000; pc.updateProjectionMatrix();
  _fb.m.multiplyMatrices(pc.projectionMatrix, camera.matrixWorldInverse); F.setFromProjectionMatrix(_fb.m);   // a little wider than the picture: what turns into view is there already
  const U = LK.U.uPFade.value, ref = LK.U.uPRef.value, real = (x0, x1, y) => Math.min(1, Math.max(0, (U.x - Math.max(Math.abs(x0 - ref.x), Math.abs(x1 - ref.x))) * U.y)) * Math.min(1, Math.max(0, (U.z - Math.abs(y - ref.y)) * U.w));   // the least weight of the real bodies in a room (look.js, FADES)
  const dsi = NPC.dsi, dfi = NPC.dfi, cfi = Math.round((Math.floor((cy - 1.0) / H) * H - gp.y) / H) - dfi, csi = Math.floor((cx - gp.x) / L) - dsi, KF = Math.min(FARP.maxFloors, Math.ceil(dmax / H)), KS = Math.min(FARP.maxSegs, Math.ceil(dmax / L));
  const day = Math.floor((time - 360) / 1440), want = FARP.want || (FARP.want = []), queue = [], cand = FARP.cand || (FARP.cand = []), pool = FARP.pool || (FARP.pool = []), now = npcClock(), first = FARP.fresh; FARP.fresh = false; let rooms = 0, np = 0; want.length = 0; cand.length = 0;   // the same objects every pass: no garbage to collect
  const put = (fi, si, side, d, X0, Y0) => { let q = pool[np++]; if (!q) pool.push(q = {}); q.fi = fi; q.si = si; q.side = side; q.d = d; q.X0 = X0; q.Y0 = Y0; cand.push(q); };
  const S2 = [0, 1].map(side => { const ac = (side ? 1 : -1) * cz, mine = ac > Rr - 0.05, fr = mine ? 0 : 0.25 / (Rr + 0.25 - ac);   // mine: the camera is in a gallery on this side, so only its own floor can be seen there
    return { side, z0: side ? Rr - 0.7 : -Ww, z1: side ? Ww : -Rr + 0.7, mine, up: mine ? 0 : Math.min(dmax, 1.7 / fr + 2), dn: mine ? 0 : Math.min(dmax, 3.6 / fr + 2) }; });   // how far up and down someone at the railing can be seen through the gap between the floors
  const row = (S, fi) => { // the rooms of one floor of one side that are in view
    if (S.mine && fi !== cfi) return; const Y0 = (fi + dfi) * H + gp.y; if (Y0 - cy > S.up || cy - Y0 > S.dn) return; const dy = Math.max(0, Y0 - 0.8 - cy, cy - Y0 - 2.0), dz = Math.max(0, S.z0 - cz, cz - S.z1), rx = dmax * dmax - dy * dy - dz * dz; if (rx <= 0) return;
    let xa = cx - Math.sqrt(rx) - L, xb = cx + Math.sqrt(rx);   // within reach, and in view: each side of the view cuts the row's start x to an interval (as intersectsBox, without trying every segment)
    for (const pl of F.planes) { const n = pl.normal, K = pl.constant + (n.y > 0 ? n.y * (Y0 + 2.0) : n.y * (Y0 - 0.8)) + (n.z > 0 ? n.z * S.z1 : n.z * S.z0); if (n.x > 1e-9) xa = Math.max(xa, -K / n.x - L); else if (n.x < -1e-9) xb = Math.min(xb, -K / n.x); else if (K < 0) return; }
    if (xa > xb) return; const sa = Math.max(csi - KS, Math.ceil((xa - gp.x) / L - dsi - 1e-9)), sb = Math.min(csi + KS, Math.floor((xb - gp.x) / L - dsi + 1e-9));
    for (let si = sa; si <= sb; si++) { const X0 = (si + dsi) * L + gp.x, dx = Math.max(0, X0 - cx, cx - X0 - L); put(fi, si, S.side, Math.sqrt(dx * dx + dy * dy + dz * dz), X0, Y0); }
  };
  for (let k = 0; k <= KF && cand.length < 1.3 * FARP.maxRooms; k++) for (const S of S2) { row(S, cfi + k); if (k) row(S, cfi - k); }   // floor by floor outwards: enough rooms near by, and the far ones are not even looked at
  const tA = performance.now(); cand.sort((a, b) => a.d - b.d); if (cand.length > FARP.maxRooms) cand.length = FARP.maxRooms;   // the nearest; further off they are specks anyway
  const RM = FARP.roomMap, pass = FARP.pass, tEnd = performance.now() + FARP.passMs; FARP.more = false; if (RM.size > 3 * FARP.maxRooms) for (const [k, v] of RM) if (pass - v.pass > 20) RM.delete(k);   // rooms not seen for a while (the day plans go with them)
  for (const q of cand) {
    const { fi, si, side, d, X0, Y0 } = q, rk = ((fi + dfi) * 8192 + si + dsi) * 2 + side; let rm = RM.get(rk);
    if (!rm) { if (performance.now() > tEnd) { FARP.more = true; continue; } rm = { ppl: edgeStatA(fi, si) !== 1 ? [] : peopleAt(fi, si, side), nk: null, near: false }; RM.set(rk, rm); } rm.pass = pass; const ppl = rm.ppl;   // new rooms: as many as there is time for, the rest in the next pictures
    if (!ppl.length) continue; const room = ppl[0].room; if (rm.nk !== FARP.nearKey) { rm.nk = FARP.nearKey; rm.near = !!(NPC.rooms && NPC.rooms.has(room.key)); } const near = rm.near;
    if (near && real(X0, X0 + L, Y0 + 0.9) > 0.999) continue;   // wholly real
    rooms++; if (!room.days.has(day)) { queue.push({ ppl, d }); continue; }
    q.ppl = ppl; q.near = near; want.push(q);
  }
  queue.sort((a, b) => a.d - b.d); FARP.queue = queue.slice(0, 400); FARP.waiting = queue.length;
  const tB = performance.now(); const list = []; let k = 0;
  for (const w of want) for (const wp of w.ppl) {   // w: a room (fi, si, side, near, ppl)
    if (k >= FARP.cap) break; let r = wp._far; if (!r) { r = { p: wp, s: {}, born: first ? 0 : now, col: Math.max(0, SKIN.indexOf(wp.skin)) + 8 * Math.max(0, HAIR.indexOf(wp.hair)) }; Object.defineProperty(wp, '_far', { value: r, writable: true }); }
    r.si = w.si; r.fi = w.fi; r.side = w.side; r.near = w.near;
    const s = r.s; if (!(s.until > time && s.at <= time)) { if (s.at == null && performance.now() > tEnd + 0.3) { FARP.more = true; continue; } farpState(wp, time, s); }   // new ones as there is time for
    if (s.hid || !farpSeen(r, c, gp, Rr, H)) continue; r.k = k; list.push(r); farpWrite(r, k++, time);
  }
  const tC = performance.now(); FARP.prof = [tA - t00, tB - tA, tC - tB, cand.length, want.length, k]; FARP.list = list; FARP.rooms = rooms; if (FARP.more) FARP.soon = true; const g = FARP.mesh.geometry; g.instanceCount = Math.max(1, k); FARP.n = k; if (!k) g.attributes.iC.array[3] = 1e9;
  for (const a of ['iA', 'iB', 'iC']) { const x = g.attributes[a]; x.updateRange.offset = 0; x.updateRange.count = Math.max(1, k) * 4; x.needsUpdate = true; }
}
// can this person be seen at all through the gap between the floors of their gallery (the shader does it exactly, per pixel)
function farpSeen(r, c, gp, R, H) {
  const s = r.s, ap = -s.z, ac = (r.side ? 1 : -1) * c.z, Y0 = (r.fi + NPC.dfi) * H + gp.y + s.y;
  if (ac > R - 0.05) return Math.abs(Y0 - Math.floor((c.y - 1.0) / H) * H) < 1;
  if (s.pose === 4 || ap <= R + 0.05) return true;   // at the edge: the legs hang in the open
  const t = (R - ac) / (ap - ac); for (const y of [Y0 + 0.1, Y0 + 0.9, Y0 + 1.6]) { const v = c.y + (y - c.y) * t - Y0; if (v > 0 && v < H - 0.42) return true; } return false;
}
function farpTick(time) {
  LOD.seams = FARP.seams;   // one switch for the seams of people and of the far view (world-far.js)
  if (!FARP.mesh) return; const t0 = performance.now(), m = FARP.mesh;
  const off = !FARP.on || npcGone() || !NPC.group || (NPC.demo && NPC.demo.only) || SAFE.on || ed.on;
  if (off) { if (m.visible) { m.visible = false; FARP.list = []; FARP.n = 0; } FARP.ms = 0; return; }
  m.visible = true; FARP.frame++; m.position.copy(NPC.group.position); m.updateMatrix();
  const U = FARP.U.uSil.value; U.x = time; U.y = npcClock(); U.z = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, SAFE.on ? renderer.domElement.height : POST.h || renderer.domElement.height); U.w = FARP.seams ? 1 : 0;
  if (NPC.cur !== FARP.cur) { FARP.cur = NPC.cur; FARP.list = []; FARP.roomMap.clear(); FARP.dirty = true; FARP.fresh = !NPC.had && !NPC.hold; }   // a jump: everything anew
  const c = camera.position, gp = m.position, pos = Math.round((c.x - gp.x) * 1.5) * 1e8 + Math.round((c.y - gp.y) * 1.5) * 1e4 + Math.round((c.z - gp.z) * 1.5), key = Math.round(st.yaw * 12) * 1e3 + Math.round(st.pitch * 12) + camera.fov * 1e-3, K = FARP.nk || (FARP.nk = [0, 0, 0, 0]);
  if (K[0] !== NPC.dsi || K[1] !== NPC.dfi || K[2] !== NPC.count || K[3] !== (NPC.lastSync || 0)) { K[0] = NPC.dsi; K[1] = NPC.dfi; K[2] = NPC.count; K[3] = NPC.lastSync || 0; FARP.nearKey = (FARP.nearKey || 0) + 1; FARP.dirty = true; }   // the real people changed (a step, a refill): at once, or a figure and a body would both be missing or both be there for a picture
  farpPlans(time);
  const since = FARP.frame - FARP.last;
  if (FARP.dirty || (FARP.soon && since > 2) || ((key !== FARP.key || pos !== FARP.pos) && since > (pos !== FARP.pos ? 1 : 3)) || since > 30) { FARP.soon = false;   /* dirty: at once; soon (more rooms, plans ready): every third picture */ FARP.pos = pos;   /* turning only: every 4th picture (the rooms are taken a little wider than the view) */ FARP.dirty = false; FARP.key = key; FARP.last = FARP.frame; FARP.pass++; const t1 = performance.now(); farpPass(time); FARP.msPass = performance.now() - t1; }
  else { // between passes: only those whose step ended
    const g = m.geometry; let ch = false;
    for (const r of FARP.list) { const s = r.s; if (r.near && farpNearZ(r) !== r.nz) { farpWrite(r, r.k, time); ch = true; } if (s.until > time && s.at <= time) continue; farpState(r.p, time, s); if (s.hid) { FARP.dirty = true; continue; } farpWrite(r, r.k, time); ch = true; }
    if (ch) for (const a of ['iA', 'iB', 'iC']) { const x = g.attributes[a]; x.updateRange.offset = 0; x.updateRange.count = FARP.n * 4; x.needsUpdate = true; }
  }
  // the kept picture (look.js, STILL) has to be made again when the figures change or walk
  const walk = FARP.list.some(r => r.s.pose === 1 && !r.s.hid), sig = FARP.pass + '|' + FARP.n + '|' + (walk ? time : 0);
  if (sig !== FARP.sig) { FARP.sig = sig; m.geometry.attributes.position.needsUpdate = true; }
  m.count = FARP.n; FARP.ms = performance.now() - t0;
}
/*@dev*/
window.BabelFarPeople = FARP;
(function () { // dev: far people on or off, the LOD seams in colour, the range of the real bodies
  if (typeof document === 'undefined') return; const ref = document.getElementById('dNpcFreeze'); if (!ref) return;
  const row = document.createElement('div'); row.className = 'row';
  row.innerHTML = '<button type="button" id="dFarP" class="on">Far people</button><button type="button" id="dLodSeam">Show LOD seams</button><label class="small">Real people, floors each way <input aria-label="Real people, floors each way" id="dLodFR" type="range" min="1" max="12" step="1" style="width:90px"> <span id="dLodFRv"></span></label>';
  ref.parentNode.parentNode.appendChild(row); const $$ = id => document.getElementById(id);
  $$('dFarP').onclick = () => { FARP.on = !FARP.on; $$('dFarP').classList.toggle('on', FARP.on); toast('Far people ' + (FARP.on ? 'on' : 'off')); };
  $$('dLodSeam').onclick = () => { FARP.seams = !FARP.seams; LOD.seams = FARP.seams; $$('dLodSeam').classList.toggle('on', FARP.seams); toast(FARP.seams ? 'LOD seams: blue = drawn by the far view, red = far figures, green = figures fading into real people' : 'LOD seams off'); };
  const fr = $$('dLodFR'); fr.value = T.floorR; $$('dLodFRv').textContent = T.floorR;
  fr.oninput = () => { $$('dLodFRv').textContent = fr.value; const tw = $$('tw_floorR'); if (tw) { tw.value = fr.value; tw.dispatchEvent(new Event('input')); } else { T.floorR = +fr.value; } };
})();
/*@/dev*/
