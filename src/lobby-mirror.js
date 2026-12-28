// =====================================================================
// The mirror in the lobby: a tall round-headed glass in a dark wood frame, in the empty bay between the two lamps of the near wall. One sees oneself in it, the room behind and
// everybody else, and can change how one looks (lobby-look.js).
// How it is drawn: no second picture is kept. Before the room is drawn, it is drawn once as the glass shows it, into the same picture and only inside the glass's own rectangle
// (mirDraw, from lobDraw): the eye is put behind the glass, the near plane lies in the glass. Then the depth is emptied and the room is drawn as always, the glass first: it
// only darkens what is there a little and keeps the wall behind it away. So the mirror is as sharp as the room, costs nothing while it is out of view, and cannot mirror itself.
// Simple (Easy, Safe, or a machine that turns out slow): behind the figures stands a still picture of the room, taken beforehand, instead of the room itself.
// Its light comes from the baked light of the wall it hangs on. Nothing here is part of LOBBY.build: the baked light fits as before.
// Camera layers: 0 the room, 2 one's own body (LOBSELF), 4 all figures (for the simple way), 5 the still picture, 6 what only one's own eyes see (the books in the hands).
// =====================================================================
const MIR = { ready: false, open: false, f: null, key: '', eye: null, lift: 0, turn: 0, spin: 0, demo: null, tab: 'figure', back: null, view: null, slow: false, bad: 0, n: 0, sum: 0, cam: null, glass: null, still: null, job: null, day: -9, books: null, tw: null, sharp: 0, warm1: false, n0: 0, rect: null, stats: { ms: 0, calls: 0, tris: 0, kind: '' }, sendT: 0 };
const MIRROR = { w: 1.62, y0: 0.27, spring: 1.72, z: 6.975, D: 0.115 };   // the glass: its width, lower edge, where the arch begins (it ends w / 2 higher), its plane in the room
const mirTop = () => MIRROR.spring + MIRROR.w / 2;
const mirArc = (w, y0, sp, n) => { const o = [[w / 2, y0]]; for (let i = 0; i <= n; i++) { const a = Math.PI * i / n; o.push([Math.cos(a) * w / 2, sp + Math.sin(a) * w / 2]); } o.push([-w / 2, y0]); return o; };

// ---------- its place in the room (lobPrep): something to aim at, something one does not walk through ----------
function mirPut(B) {
  const W = MIRROR.w / 2 + 0.17; B.picks.push({ id: 'mirror', what: 'mirror', room: 'main', x: 0, y: (mirTop() + 0.1) / 2, z: 6.95, hx: W, hy: (mirTop() + 0.3) / 2, hz: 0.06, c: -1, s: 0 });
  B.solids.push({ x: 0, z: 7, hx: W, hz: 0.13, c: 1, s: 0, top: 2.7 });
}
function mirWallLight(x, y) { // the baked light of the near wall at this place
  const s = LOB.B.surfs.find(q => q.name === 'near'), LM = LOB.B.LM, L = LOB.light.L, u = (s.O[0] - x) / s.mw, v = y / s.mh, i = Math.max(0, Math.min(s.w - 1, Math.round(u * (s.w - 3) + 1.5))), j = Math.max(0, Math.min(s.h - 1, Math.round(v * (s.h - 3) + 1.5))), o = ((s.y + j) * LM.W + s.x + i) * 2; return [L[o], L[o + 1]];
}
// ---------- its shapes (lobReady) ----------
function* mirBuild() {
  const { cbox, mould, poly } = GEO.props, B = LOB.B, M = new THREE.Matrix4().makeTranslation(0, 0, 7).multiply(new THREE.Matrix4().makeRotationY(Math.PI)), w = MIRROR.w, y0 = MIRROR.y0, sp = MIRROR.spring, path = mirArc(w, y0, sp, 28), gz = 7 - MIRROR.z, S = LOBBY.PAPER.S, spot = [(LOBBY.PAPER.white[0] + 8) / S, 1 - (LOBBY.PAPER.white[1] + 8) / S], white = [(B.LM.W - 1.5) / B.LM.W, (B.LM.H - 1.5) / B.LM.H];
  const WOOD = { c: [64, 40, 31], g: 0.62, r: 0.30, m: 0 }, BRASS = { c: [226, 190, 122], g: 1, r: 0.30, m: 1 }, SATIN = { c: [226, 190, 122], g: 1, r: 0.78, m: 1 }, STONE = { c: [240, 241, 246], g: 0.5, r: 0.32, m: 0 }, list = [];
  const part = (g, F) => { g = g.index ? g.toNonIndexed() : g; g.applyMatrix4(M); const n = g.attributes.position.count, P = g.attributes.position.array, N = g.attributes.normal.array, col = new Uint8Array(n * 4), mat = new Uint8Array(n * 4), li = new Uint8Array(n * 4), nor = new Int8Array(n * 4), uv = new Float32Array(n * 2), luv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const x = P[i * 3], y = P[i * 3 + 1], ny = N[i * 3 + 1], l = mirWallLight(x, y), k = (0.86 + 0.20 * ny) * (0.80 + 0.20 * Math.min(1, y / 0.25)); for (let j = 0; j < 3; j++) { col[i * 4 + j] = F.c[j]; nor[i * 4 + j] = Math.round(N[i * 3 + j] * 127); } mat[i * 4] = F.g * 255; mat[i * 4 + 1] = F.r * 255; mat[i * 4 + 2] = F.m * 255; li[i * 4] = Math.min(255, l[0] * k); li[i * 4 + 1] = Math.min(255, l[1] * k); uv[i * 2] = spot[0]; uv[i * 2 + 1] = spot[1]; luv[i * 2] = white[0]; luv[i * 2 + 1] = white[1]; }
    list.push({ n, position: P, uv, luv, normal: nor, col, mat, li }); };
  // the moulding goes round the glass and stands on a stone foot; a brass bead lies against the glass (satin: polished, so narrow a round strip mirrors another corner of the room in every dot, and glitters)
  const PRO = [[0.000, gz - 0.004], [0.000, 0.052], [0.006, 0.058], [0.022, 0.056], [0.030, 0.046], [0.044, 0.046], [0.060, 0.074], [0.082, 0.088], [0.104, 0.084], [0.116, 0.070], [0.122, 0.048], [0.134, 0.044], [0.140, 0.034], [0.140, 0]];
  part(mould(path, PRO, { closed: true }), WOOD); yield; part(mould(path, [[-0.0175, gz - 0.002], [-0.0115, 0.040], [-0.002, 0.0455], [0.0055, 0.0385]], { closed: true, deg: 170 }), SATIN); part(mould(path, [[0.0290, 0.0455], [0.0335, 0.0530], [0.0405, 0.0530], [0.0450, 0.0455]], { closed: true, deg: 170 }), SATIN); yield;
  part(cbox(w + 0.42, 0.105, 0.20, 0.008, 0, 0.0525, 0.10, 'bk'), STONE); part(cbox(w + 0.36, 0.030, 0.165, 0.008, 0, 0.118, 0.0825, 'bk'), STONE);
  { const o = [], R = 0.055, y = mirTop() + 0.075; for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; o.push([Math.cos(a) * R, y + Math.sin(a) * R]); } part(GEO.props.prism(o, 0.05, 0.105, 0.012), WOOD); part(GEO.props.prism(o.map(p => [p[0] * 0.66, y + (p[1] - y) * 0.66]), 0.10, 0.117, 0.008), BRASS); }
  const frame = MIR.frame = new THREE.Mesh(ldGeometry(list), LD.matOf('paper', 'main')); frame.renderOrder = 0; LD.scene.add(frame); LD.batches.push(frame); yield;
  // a soft dark edge on the wall round it: the outer part of the same dark spot that lies under the books
  { const q = B.signs.find(x => x.style === 'shade'), G = B.SG, P = [], U = [], out = mirArc(w + 0.26, 0, sp, 28), far = mirArc(w + 0.26 + 0.17, 0, sp, 28), uv = d => [(q.x + 2 + d * 64) / G.W, 1 - (q.y + 2 + 32) / G.H], a = uv(0.845), b = uv(0.975), f = (p, u) => { P.push(p[0], p[1], 0.002); U.push(u[0], u[1]); }; for (let i = 0; i < out.length - 1; i++) { f(out[i], a); f(far[i], b); f(far[i + 1], b); f(out[i], a); f(far[i + 1], b); f(out[i + 1], a); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length).map((_, i) => i % 3 === 2 ? 1 : 0), 3)); g.applyMatrix4(M); const n = P.length / 3, m = new THREE.Mesh(ldGeometry([ldPiece({ n, at: 0, fin: 'shade', g }, new Uint8Array(n * 2).fill(120), white)]), LD.matOf('signs', 'main')); m.renderOrder = 2; LD.scene.add(m); LD.batches.push(m); MIR.shade = m; }
  // the glass itself
  const g = poly(mirArc(w - 0.012, y0 + 0.006, sp, 28), p => [p[0], p[1], gz], [0, 0, 1]); g.applyMatrix4(M); g.computeBoundingSphere();
  MIR.glass = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uB: { value: new THREE.Vector4(w / 2, y0, sp, 0) } }, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, depthWrite: true,
    vertexShader: 'varying vec2 vQ; void main() { vQ = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',   // old silvering: a breath darker and cooler than the room, more so near the edge
    fragmentShader: 'varying vec2 vQ; uniform vec4 uB; void main() { float e = vQ.y > uB.z ? uB.x - length(vec2(vQ.x, vQ.y - uB.z)) : min(uB.x - abs(vQ.x), vQ.y - uB.y); float k = 1.0 - 0.16 * exp(-max(e, 0.0) / 0.018) - 0.07 * exp(-max(e, 0.0) / 0.10); gl_FragColor = vec4(vec3(0.925, 0.945, 0.940) * k, 1.0); }' }));
  MIR.glass.renderOrder = -10; MIR.glass.layers.set(6); LD.scene.add(MIR.glass);
  // the still picture for the simple way: the walls as they were when it was taken, seen where the mirrored ray meets them
  const E = LD.env.main; MIR.still = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { tS: { value: null }, uB0: E.uB0, uB1: E.uB1, uBC: E.uBC, uX: LD.U.uX }, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); gl_Position.z = 0.0; }',
    fragmentShader: 'varying vec3 vP; uniform samplerCube tS; uniform vec3 uB0, uB1, uBC; uniform vec4 uX; void main() { vec3 R = normalize(vP - cameraPosition), q = (mix(uB0, uB1, step(0.0, R)) - vP) / (R + vec3(1e-5)); float d = max(0.0, min(q.x, min(q.y, q.z))); vec3 c = textureCube(tS, vP + R * d - uBC).rgb; c *= c * 4.0 * uX.x; c = clamp(c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0); c = mix(1.055 * pow(max(c, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055, c * 12.92, step(c, vec3(0.0031308))); gl_FragColor = vec4(c, 1.0); }' }));
  LD.halo.material.side = THREE.DoubleSide;   // the glow of the lamps always faces the eye, so its front is where it was, also in the glass
  MIR.still.renderOrder = -11; MIR.still.layers.set(5); MIR.still.frustumCulled = false; LD.scene.add(MIR.still);
  const c = MIR.cam = new THREE.PerspectiveCamera(); c.matrixAutoUpdate = false; c.updateMatrixWorld = () => { }; LD.cam.layers.enable(6); MIR.f = null; MIR.key = ''; MIR.day = -9; MIR.sharp = 0; MIR.warm1 = true; MIR.ready = true; yield;
}
function mirWarm() { // soon after one has come in, with one's back to the glass: its shaders once, very small, so that the first look into it does not have to wait for them
  MIR.warm1 = false; const c = LD.cam, p = c.position.clone(), r = c.rotation.clone(), keep = renderer.getRenderTarget(), auto = renderer.autoClear, rt = new THREE.WebGLRenderTarget(16, 16), m = c.layers.mask; c.position.set(0, 1.62, 5); c.rotation.set(0, Math.PI, 0); c.updateMatrixWorld();
  renderer.autoClear = true; renderer.setRenderTarget(rt); if (MIR.still.material.uniforms.tS.value) { mirEye(c); MIR.cam.layers.mask = 1 << 5; renderer.render(LD.scene, MIR.cam); } c.layers.set(6); renderer.render(LD.scene, c); c.layers.mask = m; renderer.setRenderTarget(keep); renderer.autoClear = auto; rt.dispose(); c.position.copy(p); c.rotation.copy(r); c.updateMatrixWorld(); LOB.bust++;
}
const mirSimple = () => MIR.force != null ? MIR.force : LK.quality === 'Low' || LK.quality === 'Safe' || SAFE.on || LK.quality === 'Auto' && MIR.slow;
function mirTwins() { // what stands free in the room (desks, table, easel, the books on the table) would lie flat on the floor of a still picture: the simple way draws it for itself, out of the room's own buffers, only that part of them
  if (MIR.tw && MIR.tw.a === LD.batches && MIR.tw.b === LD.books) return; if (MIR.tw) for (const m of MIR.tw.l) { const g = m.geometry; m.parent.remove(m); for (const k of Object.keys(g.attributes)) g.deleteAttribute(k); g.dispose(); }   // (the buffers stay the room's)
  const l = mirLoose().map(m => { const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(m.geometry.attributes)) g.setAttribute(k, a); g.boundingSphere = m.geometry.boundingSphere; g.setDrawRange(m.userData.free, Infinity); const q = new THREE.Mesh(g, m.material); q.renderOrder = m.renderOrder; q.layers.set(4); LD.scene.add(q); return q; }); MIR.tw = { a: LD.batches, b: LD.books, l };
}
const mirLoose = () => LD.batches.concat(LD.books).filter(m => m.userData.free != null);
function* mirStill() { // the room without its people and without what stands free in it, six pictures, one at a time
  if (!MIR.sharp && !LOB.opening && LOB.built) { MIR.sharp = 1; shadersFirst([MIR.still], null, 60000).then(() => { MIR.sharp = 2; }, () => { MIR.sharp = 2; }); }   // its shader is made aside, the first time it is wanted; until then the glass shows the room itself
  while (MIR.sharp === 1) yield;
  mirTwins(); const books = LD.books;
  const U = LD.U.uX.value, size = 512, S = MIR.cube || (MIR.cube = {}); if (!S.rt) { S.rt = new THREE.WebGLCubeRenderTarget(size, { generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, stencilBuffer: true }); S.cam = new THREE.CubeCamera(0.2, 40, S.rt);   /* stencil: only with it the depth has 24 bits; with 16 the panel shows through the little doors that stand 7 mm before it */ S.cam.position.copy(LD.env.main.uBC.value); S.cam.updateMatrixWorld(true); }
  for (let i = 0; i < 6; i++) { const keep = U.clone(), was = renderer.getRenderTarget(), hid = LOBPEOPLE.list.filter(f => f.m.visible); for (const f of hid) f.m.visible = f.under.visible = false; const h = LD.halo.visible; LD.halo.visible = false; const cut = mirLoose(); for (const m of cut) m.geometry.setDrawRange(0, m.userData.free); U.z = 2; renderer.setRenderTarget(S.rt, i); renderer.autoClear = true; renderer.render(LD.scene, S.cam.children[i]); renderer.setRenderTarget(was); U.copy(keep); for (const m of cut) m.geometry.setDrawRange(0, Infinity); LD.halo.visible = h; for (const f of hid) f.m.visible = f.under.visible = true; yield; }
  MIR.still.material.uniforms.tS.value = S.rt.texture; MIR.day = LD.day; MIR.books = books; LOB.bust++;
}

// ---------- seeing it ----------
const _mirV = typeof THREE !== 'undefined' ? [0, 1, 2, 3].map(() => new THREE.Vector3()) : [], _mirM = typeof THREE !== 'undefined' ? { R: new THREE.Matrix4(), p: new THREE.Plane(), n: new THREE.Vector3(), a: new THREE.Vector3(), c: new THREE.Vector4(), q: new THREE.Vector4() } : null;
function mirSeen(c) { // the part of the picture the glass takes: [x0, y0, x1, y1] in 0..1 from the lower left, or null
  if (!MIR.ready || c.position.z > MIRROR.z - 0.01) return null; const m = LOB.me, W = MIRROR.w / 2, T2 = mirTop(); if (m.x > (LOBBY.MAIN.x1 + LOBBY.GAL.x0) / 2 && ![-W, 0, W].some(x => mpSees(x, MIRROR.z))) return null;
  const P = [[-W, MIRROR.y0], [W, MIRROR.y0], [W, T2], [-W, T2]].map(([x, y], i) => _mirV[i].set(x, y, MIRROR.z).applyMatrix4(c.matrixWorldInverse)), e = c.projectionMatrix.elements, near = -0.05, B = [1, 1, -1, -1]; let n = 0;
  const take = (x, y, z) => { const w = -z, X = (e[0] * x + e[8] * z) / w, Y = (e[5] * y + e[9] * z) / w; B[0] = Math.min(B[0], X); B[1] = Math.min(B[1], Y); B[2] = Math.max(B[2], X); B[3] = Math.max(B[3], Y); n++; };
  B[0] = B[1] = 9; B[2] = B[3] = -9; for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4]; if (a.z < near) take(a.x, a.y, a.z); if ((a.z < near) !== (b.z < near)) { const t = (near - a.z) / (b.z - a.z); take(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, near); } }
  if (!n) return null; const r = B.map(v => (Math.max(-1, Math.min(1, v)) + 1) / 2); return r[2] - r[0] < 1e-3 || r[3] - r[1] < 1e-3 ? null : r;
}
function mirEye(c) { // the eye behind the glass; what lies between it and the glass is cut off in the very plane of the glass
  const v = MIR.cam, R = _mirM.R.set(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 2 * MIRROR.z, 0, 0, 0, 1); v.matrixWorld.multiplyMatrices(R, c.matrixWorld); v.matrixWorldInverse.multiplyMatrices(c.matrixWorldInverse, R); v.projectionMatrix.copy(c.projectionMatrix);
  const p = _mirM.p.setFromNormalAndCoplanarPoint(_mirM.n.set(0, 0, -1), _mirM.a.set(0, 0, MIRROR.z)).applyMatrix4(v.matrixWorldInverse), k = _mirM.c.set(p.normal.x, p.normal.y, p.normal.z, p.constant), e = v.projectionMatrix.elements, q = _mirM.q; q.set((Math.sign(k.x) + e[8]) / e[0], (Math.sign(k.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); k.multiplyScalar(2 / k.dot(q)); e[2] = k.x; e[6] = k.y; e[10] = k.z + 1; e[14] = k.w; v.projectionMatrixInverse.copy(v.projectionMatrix).invert();
}
function mirDraw(c, rt) { // lobDraw, before the room: true if something was drawn (then the room must not clear the picture)
  c.updateMatrixWorld(); const r = MIR.rect = mirSeen(c), S = MIR.stats; if (!r) { S.kind = ''; return false; } const t0 = performance.now(), simple = mirSimple() && !!MIR.still.material.uniforms.tS.value, gl = renderer.getContext(), D = renderer.domElement, W = rt ? rt.width : D.width, H = rt ? rt.height : D.height;
  const x = Math.max(0, Math.floor(r[0] * W) - 1), y = Math.max(0, Math.floor(r[1] * H) - 1), w = Math.min(W - x, Math.ceil((r[2] - r[0]) * W) + 2), h = Math.min(H - y, Math.ceil((r[3] - r[1]) * H) + 2); mirEye(c); if (simple) mirTwins(); MIR.cam.layers.mask = simple ? 1 << 2 | 1 << 4 | 1 << 5 : 1 << 0 | 1 << 2; for (const f of LOBPEOPLE.list) if (!f.mir4) { f.mir4 = true; if (f !== MIR.f) { f.m.layers.enable(4); f.under.layers.enable(4); } }
  renderer.autoClear = false; renderer.setRenderTarget(rt || null); renderer.clear(); const pr = renderer.getPixelRatio(); if (rt) { rt.scissor.set(x, y, w, h); rt.scissorTest = true; renderer.setRenderTarget(rt); } else { renderer.setScissor(x / pr, y / pr, w / pr, h / pr); renderer.setScissorTest(true); }
  // everything is the other way round: so is the side of a face that counts as its front. (rt: several dots for each point; they are put together once, after the room is drawn, not here too)
  const ff = gl.frontFace; renderer.state.setFlipSided(false); ff.call(gl, gl.CW); gl.frontFace = m => ff.call(gl, m === gl.CW ? gl.CCW : gl.CW); const multi = rt && rt.isWebGLMultisampleRenderTarget;
  try { if (multi) rt.isWebGLMultisampleRenderTarget = false; renderer.render(LD.scene, MIR.cam); } finally { if (multi) rt.isWebGLMultisampleRenderTarget = true; renderer.state.setFlipSided(false); delete gl.frontFace; ff.call(gl, gl.CCW); if (rt) { rt.scissorTest = false; renderer.setRenderTarget(rt); } else renderer.setScissorTest(false); renderer.clearDepth(); }
  S.tris = renderer.info.render.triangles; S.calls = renderer.info.render.calls; S.kind = simple ? 'simple' : 'live'; S.px = w * h; S.ms = performance.now() - t0; return true;
}

// ---------- oneself ----------
const mirLook = () => { const me = mpMe(); return lookPerson(me.look, { name: me.name, id: MP.id || 'me', slot: MP.state === 'on' ? MP.slot : -1 }); };
const mirKey = () => { const me = mpMe(); return me.look.join() + '|' + me.name + (lookOpen(me.look) ? '' : '|' + (MP.state === 'on' ? MP.id + MP.slot : '')); };
function mirSelf(now, dt) { // the own figure, only while the glass can show it
  const m = LOB.me, near = Math.abs(m.x) < MIRROR.w / 2 + 0.45 && m.x < LOBBY.MAIN.x1; let f = MIR.f; if (f && !LOBPEOPLE.list.includes(f)) f = MIR.f = null;
  if (!near && !MIR.open || !MIR.rect && !MIR.open) { if (f) f.show(false); return; }
  const k = mirKey(); if (k !== MIR.key || !f) { const n = lobFigure(mirLook()); if (!n) return; if (f) f.remove(); f = MIR.f = n; MIR.key = k; f.close(true); f.layers(LOBSELF); f.mir4 = true; dt = 0; }
  if (!f.m.visible) { f.show(true); dt = 0; }
  f.pose(MIR.open ? mirDemo(dt) : lobMe(), dt);
}
function mirDemo(dt) { // before the open panel: turned by hand; Jump, Crouch and Wave show how it looks
  const q = { x: LOB.me.x, y: 0, z: LOB.me.z, yaw: Math.PI + MIR.turn, pitch: 0, vx: 0, vz: 0, vy: 0, air: false, crouch: false, sprint: false, sit: null, gesture: null }, D = MIR.demo; if (!D) return q; D.t += dt;
  if (D.k === 'jump') { const t = D.t - 0.3, G = PH.GRAV, V = PH.JUMP; if (t < 0) q.pre = -t < LBODY.GATHER ? -t : 0; else if (t < 2 * V / G) { q.y = V * t - G * t * t / 2; q.vy = V - G * t; q.air = true; } else if (t > 2 * V / G + 0.6) MIR.demo = null; }
  else if (D.k === 'crouch') { q.crouch = D.t < 1.7; if (D.t > 2.4) MIR.demo = null; } else if (D.t < LBODY.GLEN[LBODY.WAVE]) q.gesture = { n: LBODY.WAVE, t: D.t }; else MIR.demo = null;
  return q;
}
// ---------- every picture (lobFrame) ----------
function mirFrame(now, dt) {
  if (!MIR.ready) return; if (MIR.warm1 && (MIR.rect || ++MIR.n0 > 12)) mirWarm(); if (MIR.open && START.done && MIR.f) { const fem = MIR.f.p.look.fem, W = MIR.warm || (MIR.warm = {}); if (!W[fem]) W[fem] = LOOKWEAR.ready(fem); if (W[fem] !== 'done' && W[fem].next().done) W[fem] = 'done'; } const shown = !$('mirSheet').classList.contains('hidden'); if (MIR.open && !shown) mirClose(); if (LOBHAND.m && LOBHAND.m.layers.mask !== 64) LOBHAND.m.layers.set(6);
  if (MIR.open) mirStand(dt); else if (MIR.view) mirAway(dt);
  const c = LD.cam, m = LOB.me; c.position.set(m.x, m.y + LOB.eye + MIR.lift, m.z); c.rotation.set(m.pitch, m.yaw, 0); c.updateMatrixWorld(); MIR.rect = mirSeen(c); { const L = LOBPEOPLE.cams, i = L.indexOf(MIR.cam); if (MIR.rect) { mirEye(c); if (i < 0) L.push(MIR.cam); } else if (i >= 0) L.splice(i, 1); } mirSelf(now, dt); if (MIR.open && MIR.view) mirRise();
  // the simple way needs its picture of the room, and a new one when day turns to night
  if (!MIR.job && MIR.rect && mirSimple() && (MIR.books !== LD.books || Math.abs(LD.day - MIR.day) > (MIR.day < -1 ? 0 : LD.day === 0 || LD.day === 1 ? 0.001 : 0.12))) MIR.job = mirStill(); if (MIR.job && MIR.job.next().done) MIR.job = null;
  // Auto: too slow with the mirror in view, although the picture is already drawn with few points -> the simple way from now on
  if (LK.quality === 'Auto' && !MIR.slow && MIR.stats.kind === 'live' && LOB.kind === 'full' && dt > 0 && dt < 0.5 && !window.__forcePR) { MIR.n++; MIR.sum += dt; if (MIR.n >= 24) { const ms = MIR.sum / MIR.n * 1000; MIR.n = MIR.sum = 0; MIR.bad = ms > 36 && LOB.lv <= 1 ? MIR.bad + 1 : 0; if (MIR.bad >= 2) MIR.slow = true; } }
}

// ---------- the panel ----------
const mirFree = () => { const r = $('mirSheet').getBoundingClientRect(), W = innerWidth, H = innerHeight, top = 58; return r.width < W * 0.72 ? { x: r.left / 2, y: (top + H) / 2, w: r.left, h: H - top } : { x: W / 2, y: (top + r.top) / 2, w: W, h: Math.max(80, r.top - top) }; };   // what the panel leaves of the picture
function mirAim() { // where to stand and look so that the whole figure, or its head, fills what the panel leaves free
  const f = mirFree(), H = innerHeight, t = Math.tan(T.fov * Math.PI / 360), h = MIR.f ? MIR.f.p.h : 1.72, head = MIR.tab === 'hair' && !MIR.demo, span = head ? 0.60 : h + 0.27, wide = head ? 0.56 : 0.95, cy = head ? h * 0.925 : h * 0.5 + 0.05, far = Math.max(span * H / (2 * t * f.h), wide * H / (2 * t * f.w)), D = Math.max(head ? 0.42 : 1.15, Math.min(3.4, far / 2)), eye = head ? h * 0.935 : 1.30;
  return { z: MIRROR.z - D, eye, pitch: Math.atan2(cy - eye, 2 * D), ox: innerWidth / 2 - f.x, oy: H / 2 - f.y };
}
function mirStand(dt) {
  const v = MIR.view, a = mirAim(), k = dt ? 1 - Math.exp(-dt * 5.5) : 0, m = LOB.me; for (const q of ['z', 'eye', 'pitch', 'ox', 'oy']) { v[q] += (a[q] - v[q]) * k; if (Math.abs(a[q] - v[q]) < 1e-4) v[q] = a[q]; } v.x += -v.x * k; if (Math.abs(v.x) < 1e-4) v.x = 0; let t = (Math.PI - v.yaw) % (2 * Math.PI); if (t > Math.PI) t -= 2 * Math.PI; if (t < -Math.PI) t += 2 * Math.PI; v.yaw += Math.abs(t) < 1e-4 ? t : t * k;
  m.x = v.x; m.z = v.z; m.yaw = v.yaw; m.pitch = v.pitch; m.y = 0; LOB.vy = 0; MIR.lift = v.eye - LOB.eye;
  if (MIR.spin) MIR.turn += MIR.spin * 2.4 * dt;
}
function mirRise() { // once the figure stands as it does in this picture: in a jump the view goes up with the head, before that would leave it
  const v = MIR.view, f = MIR.f, c = LD.cam; let up = 0; if (f && f.y > 0) { const p = _mirV[0].set(f.x, f.y + f.p.h + 0.05, 2 * MIRROR.z - f.z).applyMatrix4(c.matrixWorldInverse); up = Math.max(0, 72 - (innerHeight / 2 * (1 - p.y / -p.z / Math.tan(T.fov * Math.PI / 360)) - v.oy)); } mirShift(v.ox, v.oy - up);
}
function mirShift(x, y) { const c = LD.cam, w = innerWidth, h = innerHeight, k = [w, h, Math.round(x * 2) / 2, Math.round(y * 2) / 2].join(); if (MIR.shift === k) return; MIR.shift = k; if (x || y) c.setViewOffset(w, h, Math.round(x * 2) / 2, Math.round(y * 2) / 2, w, h); else c.clearViewOffset(); LOB.bust++; }
function mirAway(dt) { const v = MIR.view, k = 1 - Math.exp(-dt * 8); MIR.lift -= MIR.lift * k; v.ox -= v.ox * k; v.oy -= v.oy * k; if (Math.abs(MIR.lift) < 0.002 && Math.abs(v.ox) + Math.abs(v.oy) < 0.6) { MIR.lift = 0; MIR.view = null; mirShift(0, 0); return; } mirShift(v.ox, v.oy); }
async function mirOpen() {
  if (!LOB.on || !MIR.ready || MIR.open || LOB.leaving) return; const m = LOB.me; lobStill(); LOB.glide = null; if (pl.crouch) setCrouch(false); MIR.back = { look: mpMe().look.slice() }; MIR.turn = 0; MIR.spin = 0; MIR.demo = null; closeAll(); MIR.view = { x: m.x, z: m.z, yaw: m.yaw, pitch: m.pitch, eye: LOB.eye + MIR.lift, ox: 0, oy: 0 }; MIR.open = true; mirTab('figure'); openSheet('mirSheet'); mirPaint();
  if (!START.done) toast('You appear in the mirror as soon as the library is ready.', 3500);
}
function mirClose() { MIR.open = false; MIR.spin = 0; MIR.demo = null; mirTell(true); const m = LOB.me; if (MIRROR.z - m.z < 1.1) lobGlide(m.x, MIRROR.z - 1.35, Math.PI, 0); else { m.pitch = 0; } }
function mirReset() { MIR.view = null; MIR.lift = 0; if (MIR.cam) mirShift(0, 0); if (MIR.open) { MIR.open = false; mirTell(true); } }   // leaving the lobby
const mirChoice = () => lookFrom(mpMe().look, MP.id || 'me');
function mirSet(c) { const me = mpMe(); me.look = Array.isArray(c) ? c : lookPack(c); LS.set('mpMe', me); mirPaint(); mirTell(); }
function mirTell(at) { // the others see it a moment later; not every step on the way
  clearTimeout(MIR.sendT); const go = () => { const me = mpMe(), k = me.look.join(); if (MP.state !== 'on' || MIR.told === MP.id + k) return; MIR.told = MP.id + k; mpSay(['me', { name: me.name, look: me.look }]); }; if (MIR.told == null) MIR.told = MP.id + (MIR.back ? MIR.back.look.join() : ''); if (at) go(); else MIR.sendT = setTimeout(go, 900);
}
function mirTab(t) { MIR.tab = t; document.querySelectorAll('#mirTabs button').forEach(b => { const on = b.dataset.tab === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }); document.querySelectorAll('#mirSheet .mirPage').forEach(p => p.classList.toggle('on', p.dataset.page === t)); }
function mirPaint() { // shows what is chosen
  const c = mirChoice(), S = $('mirSheet'); S.querySelectorAll('[data-k]').forEach(b => { const k = b.dataset.k, v = +b.dataset.v, on = k === 'smock' ? c.cloth * 2 + c.shade === v : k === 'with' ? (v ? c.more === v || c.also === v : !c.more) : c[k] === v; if (b.tagName === 'INPUT') { b.value = c.h * 3 + c.fine; return; } const flip = b.dataset.flip != null, is = flip ? !!c[k] : on; b.classList.toggle('on', is); b.setAttribute('aria-pressed', is); });
  $('mirH').textContent = (LOOKS.H[c.h] + c.fine * 0.05).toFixed(2) + ' m'; $('mirFace').textContent = c.face < 0 ? 'Yours' : (c.face + 1) + ' of ' + LOOKS.FACES.length; $('mirBeard').disabled = c.fig !== 1; S.querySelectorAll('[data-k="hair"]').forEach(b => { b.disabled = c.cut === 7; }); $('mirWas').disabled = !MIR.back || MIR.back.look.join() === mpMe().look.join();
}
{
  const s = document.createElement('section'); s.id = 'mirSheet'; s.className = 'sheet half hidden'; s.setAttribute('aria-label', 'How you look'); const chip = (k, v, t) => '<button type="button" data-k="' + k + '" data-v="' + v + '">' + t + '</button>', dot = (k, v, c, t) => '<button type="button" class="mirDot" data-k="' + k + '" data-v="' + v + '" title="' + t + '" aria-label="' + t + '"><i style="background:' + c + '"></i></button>', row = (h, b, c) => '<div class="mirRow ' + (c || '') + '" role="group" aria-label="' + h + '"><span>' + h + '</span><div>' + b + '</div></div>';
  s.innerHTML = '<div class="sh-head"><h2>How you look</h2><div id="mirTabs" role="tablist">' + [['figure', 'Figure'], ['hair', 'Hair'], ['clothes', 'Clothes']].map(([k, t]) => '<button type="button" role="tab" data-tab="' + k + '">' + t + '</button>').join('') + '</div><button type="button" id="mirX" aria-label="Close"><svg class="i"><use href="#i-close"/></svg></button></div><div id="mirMoves">' + [['jump', 'Jump'], ['crouch', 'Crouch'], ['wave', 'Wave']].map(([k, t]) => '<button type="button" data-move="' + k + '">' + t + '</button>').join('') + '</div><div class="sh-body">'
    + '<div class="mirPage" data-page="figure">' + row('Figure', LOOKS.FIG.map((t, i) => chip('fig', i, t)).join(''), 'mirMany') + row('Height', '<input type="range" id="mirHR" data-k="tall" min="0" max="9" step="1" aria-label="Height"><output id="mirH"></output>', 'mirSlide') + row('Skin', LOOKS.TONE.map((t, i) => dot('skin', i, SKIN[t], 'Skin ' + (i + 1))).join(''), 'mirDots') + '</div>'
    + '<div class="mirPage" data-page="hair">' + row('Hair', LOOKS.CUTNAME.map((t, i) => chip('cut', i, t)).join(''), 'mirMany') + row('Hair colour', HAIR.map((c, i) => dot('hair', i, c, LOOKS.HAIRNAME[i])).join(''), 'mirDots') + row('Face', '<button type="button" id="mirPrev" class="mirStep" aria-label="The face before">\u2039</button><output id="mirFace"></output><button type="button" id="mirNext" class="mirStep" aria-label="The next face">\u203a</button><button type="button" id="mirBeard" data-k="beard" data-v="1" data-flip>Beard</button><button type="button" data-k="glasses" data-v="1" data-flip>Glasses</button>') + '</div>'
    + '<div class="mirPage" data-page="clothes">' + row('Smock', chip('sleeve', 0, 'Short sleeves') + chip('sleeve', 1, 'Long sleeves')) + row('Colour', LOOKS.CLOTH.map((c, i) => dot('smock', i, c, LOOKS.CLOTHNAME[i])).join(''), 'mirDots mirTwo') + row('With it', LOOKS.MORE.map((t, i) => chip('with', i, t)).join(''), 'mirMany') + '</div></div>'
    + '<div class="row" id="mirFoot"><button type="button" id="mirAny">Surprise me</button><button type="button" id="mirWas">As it was</button><button type="button" id="mirDone" class="pri">Done</button></div>';
  document.body.appendChild(s); $('mirX').onclick = $('mirDone').onclick = () => closeAll(); $('mirAny').onclick = () => mirSet(lookRandom()); $('mirWas').onclick = () => { if (MIR.back) mirSet(MIR.back.look.slice()); };
  s.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => mirTab(b.dataset.tab); }); s.querySelectorAll('[data-move]').forEach(b => { b.onclick = () => { MIR.demo = { k: b.dataset.move, t: 0 }; }; });
  s.querySelectorAll('[data-k]').forEach(b => { const k = b.dataset.k, page = b.closest('.mirPage').dataset.page, near = () => { if (MIR.tab !== page) mirTab(page); }; if (b.tagName === 'INPUT') { b.oninput = () => { near(); mirSet(Object.assign(mirChoice(), { h: Math.floor(+b.value / 3), fine: +b.value % 3 })); }; return; } b.onclick = () => { near(); const c = mirChoice(), v = +b.dataset.v; if (k === 'smock') { c.cloth = v >> 1; c.shade = v & 1; } else if (k === 'with') { if (!v) c.more = c.also = 0; else if (c.more === v) { c.more = c.also; c.also = 0; } else if (c.also === v) c.also = 0; else if (!c.more) c.more = v; else { if (c.also) c.more = c.also; c.also = v; } } else if (b.dataset.flip != null) c[k] = c[k] ? 0 : 1; else c[k] = v; mirSet(c); }; });   // with it: two things at most, a third takes the place of the first
  for (const [id, d] of [['mirPrev', -1], ['mirNext', 1]]) $(id).onclick = () => { if (MIR.tab !== 'hair') mirTab('hair'); const c = mirChoice(), n = LOOKS.FACES.length + 1; c.face = (c.face + 1 + d + n) % n - 1; mirSet(c); };
  // turning oneself: a swipe over the picture, or the arrow keys
  let d = null; const gl = $('gl'), eat = e => { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); };
  addEventListener('pointerdown', e => { if (!MIR.open || e.target !== gl) return; eat(e); d = { id: e.pointerId, x: e.clientX }; try { gl.setPointerCapture(e.pointerId); } catch (_) { } }, true);
  addEventListener('pointermove', e => { if (!d || e.pointerId !== d.id) return; eat(e); MIR.turn -= (e.clientX - d.x) * 0.0095; d.x = e.clientX; }, true); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (d && e.pointerId === d.id) { eat(e); d = null; } }, true);
  addEventListener('keydown', e => { if (!MIR.open || !/^Arrow(Left|Right)$/.test(e.key) || e.target.matches && e.target.matches('input,select,textarea')) return; eat(e); MIR.spin = e.key === 'ArrowLeft' ? 1 : -1; }, true); addEventListener('keyup', e => { if (MIR.spin && /^Arrow/.test(e.key)) { eat(e); MIR.spin = 0; } }, true);
}
/*@dev*/
// dev: what the glass costs: the same picture with it and without, the graphics chip made to finish each
function mirCost(n) {
  const c = LD.cam, keep = window.__noRender, seen = mirSeen, gl = renderer.getContext(), px = new Uint8Array(4), run = off => { const t = performance.now(); for (let i = 0; i < n; i++) { LOB.key = ''; if (off) MIR.ready = false; lobDraw(performance.now()); MIR.ready = true; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return (performance.now() - t) / n; }; void c; void keep; void seen; n = n || 20; run(false); run(true);
  const a = run(true), b = run(false), S = MIR.stats; return { without: +a.toFixed(2), with: +b.toFixed(2), cost: +(b - a).toFixed(2), kind: S.kind, tris: S.tris, calls: S.calls, share: +(S.px / (renderer.domElement.width * renderer.domElement.height)).toFixed(3), own: S.ms.toFixed(2) };
}
/*@/dev*/
/*@dev*/
Object.assign(window.BabelLobby, { MIR, MIRROR, mirOpen, mirSeen, mirSet, mirCost });
{
  const say = t => { $('dMirSay').textContent = t; }, here = async () => { closeAll(); if (!LOB.on) { if (FP.on) FP.goal = 'lobby'; await lobGo(); } return LOB.on; }, wait = ms => new Promise(r => setTimeout(r, ms)); let row = [], turn = 0;
  $('dMirGo').onclick = async () => { if (await here()) { lobSpawn([0, 4.6, Math.PI]); mirOpen(); } };
  window.lookRow = async (list, o) => { // people side by side, two rows, facing the mirror or away from it
    for (const f of row) f.remove(); row = []; o = o || {}; for (let i = 0; i < list.length; i++) { const f = lobFigure(lookPerson(list[i], { name: 'Reader ' + (i + 1), id: 'row' + i, slot: i })); if (!f) return null; row.push(f); f.set((i % 10 - 4.5) * 0.62, (o.z != null ? o.z : -4.2) + (i / 10 | 0) * -0.95, o.yaw != null ? o.yaw : Math.PI, 0, 0); if (!o.quick) await wait(20); } return row; };
  $('dMirRow').onclick = async () => { if (!await here()) return; if (row.length) { for (const f of row) f.remove(); row = []; return; } if (!START.done) { toast('The library is still getting ready: they come with it.'); return; } lobSpawn([0, -1.6, 0]); const t = performance.now(); await lookRow(Array.from({ length: 20 }, () => lookPack(lookRandom()))); say('20 people made in ' + Math.round(performance.now() - t) + ' ms'); };
  $('dMirAll').onclick = async () => { if (turn) { turn = 0; return; } if (!await here()) return; if (!MIR.open) await mirOpen(); const me = turn = Date.now(), c0 = mirChoice(), was = mpMe().look.slice(); for (const [k, n, t] of [['fig', 4, 'figure'], ['h', 4, 'figure'], ['skin', 7, 'figure'], ['face', 12, 'hair'], ['cut', 8, 'hair'], ['hair', 7, 'hair'], ['beard', 2, 'hair'], ['glasses', 2, 'hair'], ['sleeve', 2, 'clothes'], ['cloth', 6, 'clothes'], ['more', 6, 'clothes']]) for (let v = 0; v < n; v++) { if (turn !== me || !MIR.open) break; if (MIR.tab !== t) mirTab(t); mirSet(Object.assign({}, c0, k === 'beard' ? { fig: 1 } : {}, { [k]: v })); await wait(900); } if (turn === me) { turn = 0; mirSet(was); } };
  $('dMirCost').onclick = async () => { if (!await here()) return; lobSpawn([0, 4.6, Math.PI]); await wait(700); const r = mirCost(20); toast('Mirror (' + r.kind + '): ' + r.cost + ' ms a picture, ' + r.with + ' with it, ' + r.without + ' without; ' + r.tris + ' triangles', 9000); say(JSON.stringify(r)); };
  $('dMirWay').onclick = () => { MIR.force = MIR.force == null ? true : MIR.force ? false : null; $('dMirWay').textContent = 'Way: ' + (MIR.force == null ? 'by itself' : MIR.force ? 'simple' : 'full'); LOB.bust++; };
}
/*@/dev*/
