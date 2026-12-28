// =====================================================================
// People in the lobby: those who joined (lobby-mp.js), one's own body for a mirror, and any of the library's own. lobFigure(p) gives one figure of a person as npc.js describes them
// (name, height, skin, hair, seed, look): the same detailed body as in the library, drawn by the lobby's own shader in two draws. How it moves is lobby-body.js; here its joints
// become the bones of the body (nearPose, npc.js) and go to the graphics chip in a small picture, which bends the body there.
//   f.pose(q, dt)   q: x, y (the feet), z, yaw, pitch, vx, vz, vy, air, crouch, sprint, sit (a seat or null), gesture ({ n, t } or null); dt: seconds since the last time, 0 = at once
//   f.set(x, z, yaw, phase, stride)   on the floor, standing or on the way (stride 0 .. 1)      f.layers(n)   only for cameras that look at that layer      f.remove()
//   f.m, f.under: the body and the soft dark patch under it, both in LD.scene. LOBPEOPLE.cams: more cameras than one's own that show them (a mirror's)
// The body shapes come with the library: until START.done there are none, and lobFigure answers null.
// =====================================================================
const LOBPEOPLE = { list: [], n: 0, cams: [], ms: 0, cpu: false, drawn: 0 }, LOBSELF = 2;   // LOBSELF: the layer of one's own body: LD.cam does not look at it
const _lj = { cover: 0, book: 0, item: 0 }, _ls = { pose: 'stand' }, _lb = [0, 0], _lsp = typeof THREE !== 'undefined' ? new THREE.Sphere() : null, _lpm = typeof THREE !== 'undefined' ? new THREE.Matrix4() : null;
function lobLight(x, z, o) { // the light somebody stands in: that of the floor there. On a table or a bench the floor below lies in its shadow: then that of the open floor around it
  const under = (x, z, all) => LOB.B.solids.some(b => { if (!all && !lobLow(b)) return false; const dx = x - b.x, dz = z - b.z; return Math.abs(dx * b.c - dz * b.s) < b.hx + 0.14 && Math.abs(dx * b.s + dz * b.c) < b.hz + 0.14; }); if (!under(x, z)) return lobFloorLight(x, z, o);
  let n = 0, a = 0, b = 0; for (const r of [0.6, 0.95, 1.3, 1.7]) { for (let i = 0; i < 8; i++) { const X = x + Math.sin(i * Math.PI / 4) * r, Z = z + Math.cos(i * Math.PI / 4) * r; if (!lobInside(X, Z) || under(X, Z, true)) continue; lobFloorLight(X, Z, o); a += o[0]; b += o[1]; n++; } if (n > 2) break; } if (!n) return lobFloorLight(x, z, o); o[0] = a / n; o[1] = b / n; return o;
}
function lobFloorLight(x, z, o) { // between the four dots of the floor's light picture nearest to a place (daylight, lamps: 0 .. 1)
  const s = LOB.B.surfs.find(s => s.name === (x > 6.2 ? 'gfloor' : 'floor')), LM = LOB.B.LM, L = LOB.light.L, u = Math.max(0, Math.min(s.w - 1.001, 1 + (x - s.O[0]) / s.mw * (s.w - 3))), v = Math.max(0, Math.min(s.h - 1.001, 1 + (s.O[2] - z) / s.mh * (s.h - 3))), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
  for (let k = 0; k < 2; k++) { const at = (p, q) => L[((s.y + q) * LM.W + s.x + p) * 2 + k]; o[k] = ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b) / 255; } return o;
}
function lobSkinMat(tex) { return ldMaterial(tex, 'main', { u: { uLi: { value: new THREE.Vector2(0.5, 0.5) } }, m: { skinning: true, side: THREE.DoubleSide, defines: { INSIDE: '' } } }); }   // INSIDE: cloth has an inside, in the dark: somebody who crouches is seen from below and behind, too
function lobSpotMat() { // darkest in the middle, nothing at the rim. The same shader as the signs have
  if (!LOBPEOPLE.spot) { const n = 32, d = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const r = Math.min(1, Math.hypot(i - 15.5, j - 15.5) / 15.5), a = 1 - r; d[(j * n + i) * 4 + 3] = 165 * a * a * (3 - 2 * a); } const t = LOBPEOPLE.spot = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
  if (LOBPEOPLE.spotOf !== LD.scene) { LOBPEOPLE.spotOf = LD.scene; LOBPEOPLE.spotMat = ldMaterial(LOBPEOPLE.spot, 'main', { u: { uMode: { value: 1 } }, m: { transparent: true, depthWrite: false } }); } return LOBPEOPLE.spotMat;
}
// a small stand-in with every part of the figures' shader, so that it is ready before the first of them comes (lobReady). It is never seen
function lobSkinWarm() {
  if (LOBPEOPLE.warm) return LOBPEOPLE.warm; const g = new THREE.BufferGeometry(), z = (n, k) => new THREE.BufferAttribute(new Float32Array(3 * n).fill(k || 0), n); g.setAttribute('position', z(3)); g.setAttribute('normal', z(3, 1)); g.setAttribute('uv', z(2)); g.setAttribute('luv', z(2)); g.setAttribute('col', z(4, 1)); g.setAttribute('mat', z(4)); g.setAttribute('li', z(4)); g.setAttribute('skinIndex', z(4)); g.setAttribute('skinWeight', z(4, 0.25));
  const m = new THREE.SkinnedMesh(g, lobSkinMat(LD.tex.paper)); lobBones(m); m.frustumCulled = false; return LOBPEOPLE.warm = m;
}
function lobBones(m) { // the bones are written straight into their picture (nearPose); nothing of three.js's own is asked for them
  const N = PN.B.N, bones = Array.from({ length: N }, () => LOBPEOPLE.bone || (LOBPEOPLE.bone = new THREE.Bone())), sk = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())); sk.update = () => { }; m.bindMode = 'detached'; m.bind(sk, new THREE.Matrix4());
  if (renderer.capabilities.floatVertexTextures) { sk.boneMatrices = new Float32Array(1024); const t = new THREE.DataTexture(sk.boneMatrices, 16, 16, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; sk.boneTexture = t; sk.boneTextureSize = 16; } return sk;
}
function lobFigure(p) {
  if (!LOB.built || !START.done || !NPC.parts || !PN.ready) return null; p.d = p.d || npcDims(p); const body = npcBody(p), g0 = body.geo, a = g0.attributes, n = a.position.count, LM = LOB.B.LM, fin = a.fin && a.fin.array, W = LOBBY.PAPER.white, S = LOBBY.PAPER.S, cpu = LOBPEOPLE.cpu || !renderer.capabilities.floatVertexTextures;
  const used = new Uint8Array(n), ix = g0.index.array, face = g0.groups[0], uv = new Float32Array(a.uv.array), luv = new Float32Array(n * 2), col = new Uint8Array(n * 4), mat = new Uint8Array(n * 4); if (face) for (let i = face.start; i < face.start + face.count; i++) used[ix[i]] = 1;
  for (let i = 0; i < n; i++) { luv[i * 2] = (LM.W - 1.5) / LM.W; luv[i * 2 + 1] = (LM.H - 1.5) / LM.H; for (let k = 0; k < 3; k++) col[i * 4 + k] = Math.max(0, Math.min(1, a.color.array[i * 3 + k])) * 255; mat[i * 4] = used[i] ? 90 : 0; mat[i * 4 + 1] = used[i] ? 150 : 245; if (fin && fin[i * 3 + 1]) for (let k = 0; k < 3; k++) mat[i * 4 + k] = fin[i * 3 + k]; if (!used[i]) { uv[i * 2] = (W[0] + 8) / S; uv[i * 2 + 1] = 1 - (W[1] + 8) / S; } }
  const g = new THREE.BufferGeometry(), at = (k, d, z, norm) => { const q = new THREE.BufferAttribute(d, z, !!norm); g.setAttribute(k, q); return q; }; at('uv', uv, 2); at('luv', luv, 2); at('col', col, 4, true); at('mat', mat, 4, true); g.setIndex(new THREE.BufferAttribute(g0.index.array, 1));
  // a chip that cannot read such a picture: then the body is bent here, more seldom
  let P = null, N = null, li = null; if (cpu) { P = at('position', new Float32Array(n * 3), 3); N = at('normal', new Float32Array(n * 3), 3); li = at('li', new Uint8Array(n * 4), 4, true); for (const q of [P, N, li]) q.setUsage(THREE.DynamicDrawUsage); } else { at('position', a.position.array, 3); at('normal', a.normal.array, 3); at('skinIndex', a.skinIndex.array, 4); at('skinWeight', a.skinWeight.array, 4, true); }
  // all the triangles, and fewer for whoever is a few steps away (people-geo.js, build): f.close(on)
  const sets = body.sets.map(l => { const a = l.find(q => q.materialIndex === 0), end = Math.max(...l.map(q => q.materialIndex < 3 ? q.start + q.count : 0)); return [{ start: a.start, count: a.count, materialIndex: 0 }, { start: a.start + a.count, count: end - a.start - a.count, materialIndex: 1 }]; }); g.groups = sets[1]; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.85, 0), 1.35);
  const own = () => cpu ? [ldMaterial(PN.faceTex(0), 'main'), LD.matOf('paper', 'main')] : [lobSkinMat(PN.faceTex(0)), lobSkinMat(LD.tex.paper)], m = cpu ? new THREE.Mesh(g, own()) : new THREE.SkinnedMesh(g, own()), sk = cpu ? { boneMatrices: new Float32Array(PN.B.N * 16) } : lobBones(m); m.renderOrder = 0;
  // the soft dark patch under the feet, round
  const sh = new THREE.PlaneGeometry(0.75, 0.75).rotateX(-Math.PI / 2).toNonIndexed(); const under = new THREE.Mesh(ldGeometry([ldPiece({ n: 6, at: 0, fin: 'shade', g: sh }, new Uint8Array(12).fill(120), [luv[0], luv[1]])]), lobSpotMat()); under.renderOrder = 2; LD.scene.add(m, under);
  const e = { p, near2: true, chest: new THREE.Matrix4(), breath: 2.2, hands: ['rest', 'rest'], dtp: 1, slot: { sk, body, hq: [new THREE.Quaternion(), new THREE.Quaternion()], hv: [new Float32Array(PHAND.N + 1), new Float32Array(PHAND.N + 1)], look: [0, 0], fresh: true, m: { material: null } } }; body.used = true;
  const b = LBODY.make(p.d, p.seed), C = LBODY.C; let since = 0, scene = LD.scene, stands = 0;
  const f = {
    p, m, under, b, light: null, q: null, x: 0, y: 0, z: 0, idle: false,
    // draw: false only works out how it goes on (it is not in the picture, or its turn comes later: f.draw()); the body is taken along
    pose(q, dt, draw) {
      const v = LBODY.pose(b, q, dt); f.q = b.q; /* (its own copy: whoever asks may use one record for all) */ since += dt || 1; if (draw !== false) return f.draw(); const dx = v[C.px] - f.x, dz = v[C.pz] - f.z; m.position.x += dx; m.position.z += dz; under.position.x += dx; under.position.z += dz; f.x += dx; f.z += dz; return f; },
    draw() {
      const v = b.p, q = f.q, dt = since; if (scene !== LD.scene) { scene = LD.scene; scene.add(m, under); m.material = own(); under.material = lobSpotMat(); }   // (dev: the room was built anew)
      const x = v[C.px], z = v[C.pz], gy = lobTop(x, z, q.y + 0.27), y = q.air ? gy : q.y; stands += (Math.min(1, Math.max(0, q.y - gy) / 1.2) - stands) * (1 - Math.exp(-dt / 0.05));
      lobLight(x, z, _lb); if (!f.light) f.light = _lb.slice(); const w_ = 1 - Math.exp(-dt / 0.12); for (let k = 0; k < 2; k++) f.light[k] += (_lb[k] - f.light[k]) * w_;   // (it changes gently, also in a jump onto something)
      LBODY.fk(v, p.d, _M, e.chest, x, q.y, z); const ge = q.gesture && q.gesture.t < LBODY.GLEN[q.gesture.n] - 0.25 ? q.gesture.n : -1, sp = Math.hypot(b.vx, b.vz), way = q.sit ? 'lap' : b.run > 0.5 && !b.air ? 'run' : sp > 0.3 ? 'walk' : 'rest'; e.hands[0] = ge === LBODY.SHRUG ? 'open' : way; e.hands[1] = ge === LBODY.WAVE ? 'wave' : ge === LBODY.HOLD ? 'stop' : ge === LBODY.POINT ? 'point' : ge === LBODY.SHRUG || ge === LBODY.BECKON ? 'open' : way;
      e.dtp = since; since = 0; nearPose(e, _lj, _ls); if (cpu) f.bend(P.array, N.array, li.array, x, q.y, z); else sk.boneTexture.needsUpdate = true; m.position.set(cpu ? 0 : x, cpu ? 0 : q.y, cpu ? 0 : z); if (cpu) g.boundingSphere.center.set(x, q.y + 0.85, z);
      if (!cpu) for (const k of m.material) k.uniforms.uLi.value.set(f.light[0], f.light[1]);
      // the patch lies between the feet, on whatever they stand on, and never over its edge
      const fx = (v[C.x0] + v[C.x1]) / 2, fz = (v[C.z0] + v[C.z1]) / 2, k = Math.min(1 - 0.5 * stands, lobRim(fx, fz, y)); under.position.set(fx, y + (y > 0.02 ? 0.004 : 0.0135), fz); f.uk = k; if (f.shw) shadeSpot(f); else under.scale.set(k, 1, k); under.visible = k > 0.1; f.x = x; f.y = q.y; f.z = z; f.idle = !b.air && !q.sit && b.go === 0 && !q.gesture && !b.F[0].sw && !b.F[1].sw && b.ht > 1; if (cpu) { for (const w of [P, N, li]) w.needsUpdate = true; } LOB.bust++; return f; },
    set(x, z, yaw, phase, stride) { const o = stride && b.on ? f.q : null; return f.pose({ x, y: 0, z, yaw, vx: o ? (x - o.x) * 30 : 0, vz: o ? (z - o.z) * 30 : 0 }, o ? 1 / 30 : 0); },   // each call is a thirtieth of a second further
    // the bent body as numbers: for a chip that cannot do it itself, and for the tests
    bend(pos, nor, li, X, Y, Z) { const B = sk.boneMatrices, P0 = a.position.array, N0 = a.normal.array, bi = a.skinIndex.array, bw = a.skinWeight.array, lit = f.light; for (let i = 0; i < n; i++) { const x0 = P0[i * 3], y0 = P0[i * 3 + 1], z0 = P0[i * 3 + 2], u0 = N0[i * 3], u1 = N0[i * 3 + 1], u2 = N0[i * 3 + 2]; let x = 0, y = 0, z = 0, A = 0, C = 0, D = 0, w = 0; for (let k = 0; k < 4; k++) { const t = bw[i * 4 + k]; if (!t) continue; const b = bi[i * 4 + k] * 16; w += t; x += t * (B[b] * x0 + B[b + 4] * y0 + B[b + 8] * z0 + B[b + 12]); y += t * (B[b + 1] * x0 + B[b + 5] * y0 + B[b + 9] * z0 + B[b + 13]); z += t * (B[b + 2] * x0 + B[b + 6] * y0 + B[b + 10] * z0 + B[b + 14]); A += t * (B[b] * u0 + B[b + 4] * u1 + B[b + 8] * u2); C += t * (B[b + 1] * u0 + B[b + 5] * u1 + B[b + 9] * u2); D += t * (B[b + 2] * u0 + B[b + 6] * u1 + B[b + 10] * u2); }
      if (!w) { pos[i * 3] = X; pos[i * 3 + 1] = Y + 1; pos[i * 3 + 2] = Z; continue; }   /* a corner under the clothes, never drawn */ w = 1 / w; pos[i * 3] = X + x * w; pos[i * 3 + 1] = Y + y * w; pos[i * 3 + 2] = Z + z * w; if (!nor) continue; const h = 1 / (Math.hypot(A, C, D) || 1); nor[i * 3] = A * h; nor[i * 3 + 1] = C * h; nor[i * 3 + 2] = D * h; const k = (0.80 + 0.20 * C * h) * (0.86 + 0.14 * Math.min(1, Math.max(0, y * w))) * 255; li[i * 4] = lit[0] * k; li[i * 4 + 1] = lit[1] * k; } },
    show(on) { if (m.visible !== on) { m.visible = on; under.visible = on; LOB.bust++; } return f; },
    close(on) { g.groups = sets[on ? 0 : 1]; f.fine = !!on; return f; }, fine: false,
    layers(k) { m.layers.set(k); under.layers.set(k); return f; },
    remove() { if (m.parent) m.parent.remove(m, under); g.dispose(); under.geometry.dispose(); if (!cpu) { sk.boneTexture.dispose(); for (const k of m.material) k.dispose(); } body.used = false; const i = LOBPEOPLE.list.indexOf(f); if (i >= 0) LOBPEOPLE.list.splice(i, 1); LOB.bust++; }
  };
  LOBPEOPLE.list.push(f); return f;
}
// does any camera look there? lobLook once a picture, then lobSeen for each figure
function lobLook() { const L = LOBPEOPLE.fr || (LOBPEOPLE.fr = []); L.length = 0; for (const c of [LD.cam, ...LOBPEOPLE.cams]) { if (!c.parent) c.updateMatrixWorld(); L.push(new THREE.Frustum().setFromProjectionMatrix(_lpm.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse.copy(c.matrixWorld).invert()))); } }
function lobSeen(x, y, z) { _lsp.center.set(x, y + 0.9, z); _lsp.radius = 1.4; return (LOBPEOPLE.fr || []).some(f => f.intersectsSphere(_lsp)); }
/*@dev*/
function lobPeopleSample() { // three of them: one at the table, one before a bookcase, one on the way through the room
  while (LOBPEOPLE.list.length) LOBPEOPLE.list[0].remove(); const L = [['Ada', 1.66, '#e0b393', '#5a3a22', 1, 'Bun', 1.15, -1.35, 0.5], ['Emil', 1.79, '#b98560', '#1f1712', 0, 'Short', 4.3, -3.6, -1.7], ['Ida', 1.7, '#d9a98a', '#8a5a32', 1, 'Long', -0.35, 1.9, -0.25]];
  return L.map(([name, h, skin, hair, fem, cut, x, z, yaw], i) => { const f = lobFigure({ i: i + 1, key: 'lob' + i, name, h, w: 1, skin, hair, cloth: '#efede7', bed: 0, seed: 77 + i * 31, side: 0, look: { fem, hair: cut } }); if (f) { f.set(x, z, yaw, 0, 0); if (i === 2) for (let k = 0; k < 12; k++) f.set(x, z - k * 0.06, yaw, 0, 1); } return !!f; });
}
/*@/dev*/
