// =====================================================================
// The ledger of immersive mode (immersive.js). One book in the white leather of the library's books, a little larger and thicker than they
// are, with a red ribbon that always hangs out of it and a small door pressed blind into its front board: so it is never taken for one of them.
// It rests in your left hand at your waist (look down: it is there) and opens in both hands in front of you, lit by the light of the place.
// Its pages are drawn on canvases at the screen's own pixel size and laid exactly over the 3D page (a homography, CSS matrix3d). They
// multiply with the lit paper under them, so the ink is as bright or as dark as the place: day, night, a lamp beside you.
// Cost: about 1,500 triangles in the materials of the carried books (no texture, no shader of its own), and canvases drawn only when a
// page changes. Sizes in metres; drawn four times smaller and nearer, as the things in your hand (carry.js), so it never sticks in a shelf.
// =====================================================================
const LEDG = {
  rig: null, open: 0, want: 0, page: 0, spread: 0, turn: null, slideX: null, slideT: null, slideFrom: 0, two: false, pose: null, fitKey: '', ink: {}, pool: [], minPx: 99,
  drag: null, ptr: new Map(), stamp: 0, mapZoom: 0, write: null, dirty: new Set(), lastDraw: 0, hereKey: '',
  W: 0.26, H: 0.355, T: 0.021, B: 0.004, G: 0.018, TAB: 0.016, K: 0.25, TILT: 0.24
};
const LD_PAGES = ['contents', 'here', 'map', 'doors', 'marks', 'find', 'carry', 'letters', 'draw', 'notes', 'guide', 'guide2'];
const LD_TABS = [['Here', 1], ['Map', 2], ['Doors', 3], ['Marks', 4], ['Find', 5], ['Carry', 6], ['Letters', 7], ['Draw', 8], ['Guide', 10]];
const ledIsOpen = () => LEDG.want > 0 || LEDG.open > 0.001;
const ledCalm = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const ledSmooth = t => t * t * (3 - 2 * t);

// ---------- the book itself ----------
function ledMat(color, tex, rough, metal, own) { return matFor({ color, tex, text: '', params: {}, mat: Object.assign({ rough, metal, emissive: '#000000', emi: 0, opacity: 1 }, own ? { own } : {}) }, { loose: true }).m; }   // own: a material of its own (the same shader)
// at night the ledger is read as if by a small lamp: a floor on its brightness and a warmer tint, on the ledger and the book in your hands only
function ledLamp(rig) { const k = Math.max(0, Math.min(1, 1 - (LK.day == null ? 1 : LK.day))); if (rig.lamp === k) return; rig.lamp = k; for (const [m, f] of [[rig.M.paper, 0.34], [rig.M.leaf, 0.34], [rig.M.leather, 0.2], [rig.M.skin, 0.14], [rig.M.nail, 0.14]]) { m.emissive.set('#ffd9a8'); m.lk.uFin2.value.z = k * f; } }
function ledMetres(g) { // the leather grain lies on the mesh uv, in metres (as on the library's books)
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i)); if (z >= x && z >= y) uv.setXY(i, p.getX(i), p.getY(i)); else if (x >= y) uv.setXY(i, p.getZ(i), p.getY(i)); else uv.setXY(i, p.getX(i), p.getZ(i)); }
  uv.needsUpdate = true; return g;
}
function ledMesh(geo, m, parent) { const x = new THREE.Mesh(geo, m); x.raycast = () => { }; parent.add(x); return x; }
// a hand holding a corner from below: the thumb on the page, the ball of the hand under the board, a sleeve of the smock
function ledHand(M, side) { // a hand holding a corner from below: the thumb on the page, the ball of the hand under the board, a sleeve of the smock going down
  const g = new THREE.Group(), th = new THREE.Group(), p = []; g.add(th);
  for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + Math.PI / 2 * i / 6; p.push(new THREE.Vector2(Math.cos(a) * 0.0098, Math.sin(a) * 0.0098)); }
  for (let i = 0; i <= 6; i++) { const a = Math.PI / 2 * i / 6; p.push(new THREE.Vector2(Math.max(1e-4, Math.cos(a) * 0.009), 0.03 + Math.sin(a) * 0.009)); }
  const thumb = new THREE.LatheGeometry(p, 10); thumb.scale(1, 1, 0.72); ledMesh(thumb, M.skin, th);
  const nail = new THREE.SphereGeometry(0.0068, 10, 6); nail.scale(1, 1.3, 0.3); ledMesh(nail, M.nail, th).position.set(0, 0.0305, 0.0053);
  const ball = new THREE.SphereGeometry(0.03, 12, 8); ball.scale(1.05, 1.3, 0.6); g.userData.ball = ledMesh(ball, M.skin, g);
  const arm = new THREE.CylinderGeometry(0.034, 0.044, 0.4, 12, 1, true); g.userData.arm = ledMesh(arm, M.sleeve, g);
  g.userData.thumb = th; return g;
}
function ledRig(o) {
  const { W, H, T, B, G } = o, P = GEO.props, root = new THREE.Group();
  const M = { leather: ledMat('#ffffff', 'leather', 0.42, 0, 'ledger'), gilt: ledMat('#ffffff', 'gilt', 0.34, 1), paper: ledMat('#f6f3ec', 'none', 0.92, 0, 'ledger'), leaf: ledMat('#f6f3ec', 'none', 0.92, 0, 'leaf'), red: ledMat('#8e2620', 'none', 0.72, 0), skin: ledMat('#d39f82', 'none', 0.55, 0, 'ledger'), nail: ledMat('#efcfc4', 'none', 0.3, 0, 'ledger'), sleeve: ledMat('#f2f1ee', 'linen', 0.95, 0) };
  const zTop = x => { x = Math.abs(x); return x >= G ? T : 0.006 + (T - 0.006) * Math.sin(Math.PI / 2 * x / G); };   // the top page dips into the gutter
  const xs = [0, 0.003, 0.0065, 0.010, 0.014, G];
  const half = s => {
    const g = new THREE.Group(), bw = W + 0.004, bh = H + 0.012;
    ledMesh(ledMetres(P.cbox(bw, bh, B, 0.0011, s * (bw / 2 - 0.0008), 0, -B / 2)), M.leather, g);
    ledMesh(P.grid([-H / 2, H / 2].map(y => xs.concat([W]).map(x => [s * x, y, zTop(x)])), { dir: [0, 0, 1] }), M.paper, g);   // the dip at the gutter and the flat page
    const cols = xs.concat([W * 0.5, W]), edge = [];   // gilt edges: head, tail and the fore edge
    for (const y of [-H / 2, H / 2]) edge.push(P.grid([0.0004, 1].map(k => cols.map(x => [s * x, y, 0.0004 + (zTop(x) - 0.0004) * k])), { dir: [0, Math.sign(y), 0] }));
    edge.push(P.grid([0.0004, T].map(z => [-H / 2, H / 2].map(y => [s * W, y, z])), { dir: [s, 0, 0] }));
    ledMesh(GEO.merge(edge), M.gilt, g);
    return g;
  };
  const right = half(1), left = new THREE.Group(), leftIn = half(-1); left.add(leftIn); leftIn.position.z = -T; left.position.z = T;   // the left half turns about the top of the pages at the spine
  root.add(right, left);
  // the spine: a flat strip under the gutter when open, a round back when closed (rebuilt with the fold: 22 points)
  const spG = new THREE.BufferGeometry(), N = 10, n = (N + 1) * 2; spG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); spG.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); spG.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  const idx = []; for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } spG.setIndex(idx);
  ledMesh(spG, M.leather, root);
  // the mark: a small arched door pressed blind into the front board (shaded lines in the leather; no ink, no gold)
  if (o.mark) {
    const L = [], cx = -W / 2, cy = H * 0.17, w = 0.026, h = 0.04, z = -T - B - 0.00007;
    const line = (a, b, d) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * d, ny = dx / l * d; L.push(P.grid([[[a[0] - nx, a[1] - ny, z], [b[0] - nx, b[1] - ny, z]], [[a[0] + nx, a[1] + ny, z], [b[0] + nx, b[1] + ny, z]]], { dir: [0, 0, -1], ao: () => 0.45 })); };
    for (const [k, d] of [[1, 0.0007], [0.76, 0.00045]]) { const rr = w * k / 2, y0 = cy - h / 2 + (1 - k) * 0.004, top = y0 + h * k - rr, q = [[cx - rr, y0], [cx - rr, top]]; for (let i = 1; i <= 10; i++) { const a = Math.PI - Math.PI * i / 10; q.push([cx + Math.cos(a) * rr, top + Math.sin(a) * rr]); } q.push([cx + rr, y0]); for (let i = 0; i < q.length - 1; i++) line(q[i], q[i + 1], d); }
    line([cx - w / 2 - 0.005, cy - h / 2 - 0.0014], [cx + w / 2 + 0.005, cy - h / 2 - 0.0014], 0.0007); line([cx, cy - h / 2 + 0.003], [cx, cy + h * 0.2], 0.00045);
    ledMesh(occOf(ledMetres(GEO.merge(L))), M.leather, leftIn);
  }
  // tabs on the fore edge of the right page
  const tabs = new THREE.Group(); right.add(tabs);
  if (o.tabs) { const n = o.tabs, h = (H - 0.02) / n, L = []; for (let i = 0; i < n; i++) L.push(P.cbox(o.tab + 0.004, h - 0.004, 0.0016, 0.0006, W + o.tab / 2 - 0.001, H / 2 - 0.01 - h * (i + 0.5), T - 0.0008 - 0.0011 * (i % 2))); ledMesh(ledMetres(GEO.merge(L)), M.leather, tabs); }   // one draw for all
  // the ribbon: lies in the gutter and hangs out at the foot, also when the book is shut
  if (o.ribbon) {
    const rw = 0.0042, pts = [[0.0004, H / 2 + 0.004, 0.0062], [0.0004, -H / 2 + 0.01, 0.0062], [0.0006, -H / 2 - 0.006, 0.002], [0.0018, -H / 2 - 0.03, -0.008], [0.0026, -H / 2 - 0.07, -0.016], [0.003, -H / 2 - 0.11, -0.02]];
    const rows = pts.map(([x, y, z]) => [[x - rw, y, z], [x + rw, y, z]]);
    ledMesh(GEO.merge([P.grid(rows, { dir: [0, 0, 1] }), P.grid(rows, { dir: [0, 0, -1] })]), M.red, root);
  }
  // a leaf being turned: two single-sided sheets back to back (no two-sided shader), turning about the top of the pages at the spine
  const leaf = new THREE.Group(), lf = new THREE.PlaneGeometry(W - G, H); lf.translate((W + G) / 2, 0, 0.0009); const lb = lf.clone(); lb.rotateY(Math.PI); lb.translate(W + G, 0, 0.0018);
  ledMesh(lf, M.leaf, leaf); ledMesh(lb, M.leaf, leaf); M.paper.lk.uThin.value.set(3, 0.7); M.leaf.lk.uThin.value.set(3, 0.9); leaf.position.z = T + 0.0011; leaf.visible = false; root.add(leaf);
  const hands = [ledHand(M, 1), ledHand(M, -1)]; root.add(hands[0], hands[1]);
  root.scale.setScalar(LEDG.K); root.visible = false; root.matrixAutoUpdate = true;
  const rig = { o, root, right, left, leftIn, spG, tabs, leaf, hands, M, fold: -1, ink: {}, pool: [] };
  ledFold(rig, 1); return rig;
}
// fold 0: open flat; 1: shut, the front board up
function ledFold(rig, f) {
  if (rig.fold === f) return; rig.fold = f; const { W, T, B, H } = rig.o; rig.left.rotation.y = Math.PI * f; rig.left.updateMatrix();
  const p = rig.spG.attributes.position, nm = rig.spG.attributes.normal, N = p.count / 2 - 1, R = T + B;
  for (let i = 0; i <= N; i++) {
    const t = i / N, th = Math.PI / 2 + Math.PI * t, x = (t - 0.5) * 0.02 * (1 - f) + Math.cos(th) * R * 0.55 * f, z = (-B - 0.0002) * (1 - f) + (T + Math.sin(th) * R) * f;
    let nx = Math.cos(th) * f, nz = -(1 - f) + Math.sin(th) * f; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    for (const k of [0, 1]) { p.setXYZ(i * 2 + k, x, (k ? 1 : -1) * (H / 2 + 0.006), z); nm.setXYZ(i * 2 + k, nx, 0, nz); }
  }
  p.needsUpdate = nm.needsUpdate = true; rig.spG.computeBoundingSphere();
  // the hands: two thumbs on the open pages; shut, the right thumb lies on the board
  const [hr, hl] = rig.hands, th = 0.0098 * 0.72;
  // open: the thumb on the very corner of the page, the ball of the hand and the sleeve below the book. Shut: the thumb comes round the fore edge onto the
  // board, the rest of the hand is under the book, the sleeve shows beyond its foot
  const l = (a, b) => a + (b - a) * f;
  hr.position.set(W - 0.012, -H / 2 + 0.005, l(T + th, 2 * T + B + th)); hr.userData.thumb.rotation.set(0, 0, 0.75);   // the same hand open and shut: thumb on the corner, the heel of the hand below it, the sleeve to you
  hr.userData.ball.position.set(0.01, -0.028, l(-0.024, -(2 * T + B + th))); hr.userData.arm.position.set(0.04, -0.22, l(-0.08, -(2 * T + B + th) - 0.06)); hr.userData.arm.rotation.set(-0.5, 0, 0.18);
  hl.position.set(-W + 0.012, -H / 2 + 0.005, T + th); hl.userData.thumb.rotation.set(0, 0, -0.75); hl.userData.ball.position.set(-0.01, -0.028, -0.024); hl.userData.arm.position.set(-0.04, -0.22, -0.08); hl.userData.arm.rotation.set(-0.5, 0, -0.18); hl.visible = f < 0.35;
}

// ---------- where it is: in the left hand at the waist, or open in front of the eyes ----------
const _lq = typeof THREE !== 'undefined' ? { a: new THREE.Quaternion(), b: new THREE.Quaternion(), c: new THREE.Quaternion(), e: new THREE.Euler(), v: new THREE.Vector3(), w: new THREE.Vector3(), x: new THREE.Vector3(1, 0, 0), m: new THREE.Matrix4(), n: new THREE.Matrix4(), p: new THREE.Vector4() } : {};
function ledFit() { // the open pose for this screen: one page at a time on a phone, both on a wide screen. Camera space, metres (before K)
  const asp = camera.aspect, tv = Math.tan(camera.fov * Math.PI / 360) / (camera.zoom || 1), W = LEDG.W, H = LEDG.H, key = asp.toFixed(3) + tv.toFixed(4) + innerHeight;
  if (LEDG.pose && LEDG.fitKey === key) return LEDG.pose;
  const c = Math.cos(LEDG.TILT), s = Math.sin(LEDG.TILT), z = LEDG.T;
  const box = (xs, d, y) => { let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const x of xs) for (const py of [-H / 2, H / 2]) { const Y = y + py * c + z * s, Z = -d - py * s + z * c, X = x / (-Z * tv * asp), V = Y / (-Z * tv); x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, V); y1 = Math.max(y1, V); } return [x0, x1, y0, y1]; };
  const fit = (xs, fw, fh, bottom) => { // distance and height so that the pages fill fw of the width or fh of the height, their foot at `bottom` (NDC)
    let d = 0.35, y = -0.1; for (let i = 0; i < 6; i++) { const b = box(xs, d, y), k = Math.max((b[1] - b[0]) / (2 * fw), (b[3] - b[2]) / (2 * fh)); d *= k; const b2 = box(xs, d, y); y += (bottom - b2[2]) * d * tv * 0.9; }
    return { d, y, b: box(xs, d, y) };
  };
  const two = fit([-W, W + LEDG.TAB], 0.95, 0.9, -0.95), pxTwo = (two.b[1] - two.b[0]) / 2 * innerWidth * W / (2 * W + LEDG.TAB);   // CSS px across one page, both shown
  const isTwo = asp > 1.05 && pxTwo >= 300, one = isTwo ? two : fit([LEDG.G - (LEDG.G + W + LEDG.TAB) / 2, W + LEDG.TAB - (LEDG.G + W + LEDG.TAB) / 2], 0.985, 0.92, -0.97);
  LEDG.fitKey = key; LEDG.two = isTwo; return LEDG.pose = { d: one.d, y: one.y, two: isTwo };
}
function ledFocusX(page) { // sideways: on a phone the page he reads is in the middle (the right one with its tabs)
  if (LEDG.two) return 0; return (page == null ? LEDG.page : page) % 2 ? -(LEDG.G + LEDG.W + LEDG.TAB) / 2 : (LEDG.G + LEDG.W) / 2;
}
// two fingers bring the open pages nearer (z times), so that what was between them stays there (x0, y0: where that was before, x, y: where it is now); one finger then moves them
const LEDZ = { z: 1, x: 0, y: 0 }; function ledFar() { LEDZ.z = 1; LEDZ.x = LEDZ.y = 0; }
function ledNear(f, x0, y0, x, y) {
  const F = ledFit(), t = Math.tan(camera.fov * Math.PI / 360) / (camera.zoom || 1), at = (X, Y) => { const D = F.d / LEDZ.z * t; return [(X / LK.vw() * 2 - 1) * camera.aspect * D, (1 - Y / LK.vh() * 2) * D]; }, a = at(x0, y0); LEDZ.z = Math.max(1, Math.min(2.6, LEDZ.z * f)); const b = at(x, y), m = 1 - 1 / LEDZ.z, lim = (v, l) => Math.max(-l, Math.min(l, v));
  LEDZ.x = lim(LEDZ.x + b[0] - a[0], LEDG.W * m); LEDZ.y = lim(LEDZ.y + b[1] - a[1], LEDG.H * m);
}
function ledPlace(rig, k, ox, fold) { // k: 0 in the left hand at the waist .. 1 open in front of the eyes; ox: sideways (the page in the middle)
  const f = ledFit(), r = rig.root, { W, T } = rig.o, u = ledSmooth(k);
  _lq.a.setFromEuler(_lq.e.set(-LEDG.TILT, 0, 0)); const pO = _lq.v.set(ox + LEDZ.x, f.y + LEDZ.y, -f.d / LEDZ.z);
  // shut: lying in the left hand below the eyes, its head away from you. That place moves with the body, not with the eyes
  _lq.c.setFromAxisAngle(_lq.x, -st.pitch); _lq.b.setFromEuler(_lq.e.set(-1.1, 0.1, 0.38)).premultiply(_lq.c);
  const body = _lq.w.set(-0.05, -0.46, -0.3).applyQuaternion(_lq.c).sub(new THREE.Vector3(W / 2, 0, T).applyQuaternion(_lq.b));
  r.position.copy(body).lerp(pO, u).multiplyScalar(LEDG.K); r.quaternion.copy(_lq.b).slerp(_lq.a, u); r.scale.setScalar(LEDG.K);
  ledFold(rig, fold != null ? fold : 1 - ledSmooth(Math.min(1, k * 1.2))); r.updateMatrix();
}

// ---------- the ink: canvases over the pages ----------
function ledCanvas(rig) { const el = document.createElement('canvas'); el.className = 'ldInk'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); penBack(el, () => ledRefresh()); const c = { el, g: el.getContext('2d'), page: -1, w: 0, h: 0, k: 1, ver: -1, mat: '', clip: '', on: false, rig }; rig.pool.push(c); return c; }
function ledInk(rig, role) { return rig.ink[role] || (rig.ink[role] = ledCanvas(rig)); }
function ledProject(M, pts) { // points of the rig -> CSS pixels of the screen; null if one is behind the eye
  const out = [], vw = LK.vw(), vh = LK.vh();
  for (const p of pts) { _lq.p.set(p[0], p[1], p[2], 1).applyMatrix4(M); if (_lq.p.w <= 0.001) return null; out.push([(_lq.p.x / _lq.p.w + 1) / 2 * vw, (1 - _lq.p.y / _lq.p.w) / 2 * vh]); }
  return out;
}
function ledH(q, w, h) { // the homography taking the canvas (w x h CSS px) to the quad q (TL, TR, BR, BL), row major
  const [x0, y0] = q[0], [x1, y1] = q[1], [x2, y2] = q[2], [x3, y3] = q[3], dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
  let g = 0, k = 0; if (Math.abs(sx) > 1e-9 || Math.abs(sy) > 1e-9) { const den = dx1 * dy2 - dx2 * dy1; g = (sx * dy2 - dx2 * sy) / den; k = (dx1 * sy - sx * dy1) / den; }
  return [(x1 - x0 + g * x1) / w, (x3 - x0 + k * x3) / h, x0, (y1 - y0 + g * y1) / w, (y3 - y0 + k * y3) / h, y0, g / w, k / h, 1];
}
function ledHinv(m) {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C || 1e-12;
  return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, -(a * f - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
}
const ledApplyH = (m, x, y) => { const w = m[6] * x + m[7] * y + m[8]; return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w]; };
function ledSetQuad(c, q) { // lay the canvas over the quad (or take it away)
  if (!c) return; if (!q) { if (c.on) { c.el.style.display = 'none'; c.on = false; } c.H = null; return; }
  const m = ledH(q, c.w, c.h); c.H = m; c.Hi = ledHinv(m);
  const s = 'matrix3d(' + [m[0], m[3], 0, m[6], m[1], m[4], 0, m[7], 0, 0, 1, 0, m[2], m[5], 0, m[8]].map(v => +v.toPrecision(7)).join(',') + ')';
  if (c.mat !== s) { c.el.style.transform = s; c.mat = s; } if (!c.on) { c.el.style.display = 'block'; c.on = true; }
}
function ledClip(c, poly) { const s = poly ? 'polygon(' + poly.map(p => p[0].toFixed(1) + 'px ' + p[1].toFixed(1) + 'px').join(',') + ')' : ''; if (c.clip !== s) { c.el.style.clipPath = s; c.clip = s; } }
const ledSpan = q => Math.max(Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), Math.hypot(q[2][0] - q[3][0], q[2][1] - q[3][1]));
// a page drawn into a canvas at the size it has on the screen. Page units: 300 across the flat page (the right one has its tabs beyond)
function ledDrawInto(c, page, q, rig, kind, paint) {
  const t0 = performance.now();
  const tab = (kind === 'R' || kind === 'F') && rig.o.tab ? rig.o.tab : 0, Wp = rig.o.W - rig.o.G, units = 300 * (Wp + tab) / Wp, Hu = 300 * rig.o.H / Wp;
  const k = q ? ledSpan(q) / units : 1, w = Math.max(8, Math.round(units * k)), h = Math.max(8, Math.round(Hu * k)), focus = LEDG.two || page === LEDG.page || rig !== LEDG.rig;
  const rs = Math.min((window.devicePixelRatio || 1) * (focus ? 1 : 0.6), 2400 / w, 2400 / h, Math.sqrt(3.6e6 / (w * h)));
  const bw = Math.max(8, Math.round(w * rs)), bh = Math.max(8, Math.round(h * rs));
  if (c.el.width !== bw || c.el.height !== bh) { c.el.width = bw; c.el.height = bh; } c.el.style.width = w + 'px'; c.el.style.height = h + 'px';
  Object.assign(c, { w, h, k, page, kind, ver: LEDG.stamp, rs });
  const g = c.g; g.setTransform(bw / units, 0, 0, bh / Hu, 0, 0); g.clearRect(0, 0, units, Hu);
  const kMin = q ? Math.min(Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), Math.hypot(q[2][0] - q[3][0], q[2][1] - q[3][1])) / units : k;   // the far edge of a tilted page is a little smaller: letters are measured there
  const P = { w: 300, h: Hu, units, k: kMin, hot: [], min: 99, side: kind === 'L' || kind === 'B' ? 0 : 1, page, rig, c };
  try { paint(g, P); } catch (e) { logError('Ledger page ' + page + ': ' + e.message); }
  // the thumbs hold the bottom corners: no ink on them
  if (kind === 'L' || kind === 'R') { const R = kind === 'R', s = 300 / Wp; g.save(); g.globalCompositeOperation = 'destination-out'; g.translate(R ? (rig.o.W - 0.012 - rig.o.G) * s : 0.012 * s, Hu - 0.005 * s); g.rotate(R ? -0.75 : 0.75); g.beginPath(); g.ellipse(0, -0.019 * s, 0.0122 * s, 0.027 * s, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
  c.hot = P.hot; c.min = P.min; if (rig === LEDG.rig && P.min < 99) LEDG.minPx = Math.min(LEDG.minPx, P.min);
  const ms = performance.now() - t0; LEDG.drawMs = Math.max(LEDG.drawMs || 0, ms); LEDG.draws = (LEDG.draws || 0) + 1;   // what a page costs to write (measured by test/immersive.js)
}
const ledResized = (c, q) => q && c.w && Math.abs(ledSpan(q) / (c.w / c.k) / c.k - 1) > 0.2;
// which page each canvas shows now, and where it lies on the screen. pages: [left, right]; t: a leaf on its way
function ledInkFrame(rig, show, pages, t, paint) {
  if (!show) { for (const c of rig.pool) ledSetQuad(c, null); return; }
  const M = _lq.m.multiplyMatrices(camera.projectionMatrix, rig.root.matrix), { W, H, G, T } = rig.o, tab = rig.o.tab || 0, z = T + 0.0002;
  const qL = ledProject(_lq.n.multiplyMatrices(M, rig.left.matrix), [[-W, H / 2, z - T], [-G, H / 2, z - T], [-G, -H / 2, z - T], [-W, -H / 2, z - T]]), qR = ledProject(M, [[G, H / 2, z], [W + tab, H / 2, z], [W + tab, -H / 2, z], [G, -H / 2, z]]);
  let qF = null, qB = null;
  if (t) { rig.leaf.rotation.y = t.a; rig.leaf.updateMatrix(); const ML = _lq.n.multiplyMatrices(M, rig.leaf.matrix); qF = ledProject(ML, [[G, H / 2, 0.0009], [W, H / 2, 0.0009], [W, -H / 2, 0.0009], [G, -H / 2, 0.0009]]); qB = ledProject(ML, [[W, H / 2, 0.0009], [G, H / 2, 0.0009], [G, -H / 2, 0.0009], [W, -H / 2, 0.0009]]); }
  const want = [['L', qL, pages[0]], ['R', qR, pages[1]]].concat(t ? [['F', qF, t.front], ['B', qB, t.back]] : []);
  for (const [r, q, p] of want) { const c = ledInk(rig, r), leaf = r === 'F' || r === 'B'; if (p == null) { ledSetQuad(c, null); continue; } if (c.page !== p || (rig === LEDG.rig && LEDG.dirty.has(p)) || c.ver < (rig.stale || 0) || (!leaf && ledResized(c, q))) ledDrawInto(c, p, r === 'F' ? qR : r === 'B' ? qL : q, rig, r, paint); }   // a leaf is written once, at the size of the page it lies on
  if (rig === LEDG.rig) LEDG.dirty.clear();
  ledSetQuad(rig.ink.L, pages[0] == null ? null : qL); ledSetQuad(rig.ink.R, pages[1] == null ? null : qR); ledClip(rig.ink.L, null); ledClip(rig.ink.R, null);
  if (t) {
    const up = t.a < Math.PI / 2; ledSetQuad(rig.ink.F, up ? qF : null); ledSetQuad(rig.ink.B, up ? null : qB);
    const c = up ? rig.ink.R : rig.ink.L, e = up ? (qF && [qF[1], qF[2]]) : (qB && [qB[0], qB[3]]);   // the page under the leaf shows only beyond the leaf's edge
    if (c && c.Hi && e) { const p = e.map(x => ledApplyH(c.Hi, x[0], x[1])), at = v => p[0][0] + (p[1][0] - p[0][0]) * (v - p[0][1]) / ((p[1][1] - p[0][1]) || 1e-6), u0 = at(0), u1 = at(c.h); ledClip(c, up ? [[u0, 0], [c.w, 0], [c.w, c.h], [u1, c.h]] : [[0, 0], [u0, 0], [u1, c.h], [0, c.h]]); }
  } else { ledSetQuad(rig.ink.F, null); ledSetQuad(rig.ink.B, null); }
  const see = !t && rig.root.visible && SHADE.thin ? shadeThrough(rig.root) : 0, one = LEDG.two || rig !== LEDG.rig ? -1 : LEDG.page % 2; ledGhost(rig, 'X', see && one !== 0 ? pages[1] : null, 1, see, M, paint); ledGhost(rig, 'Y', see && one !== 1 && rig === LEDG.rig ? pages[0] : null, -1, see, M, paint);
}
// With a lamp behind it a page lets a little of the print on its other side through, the wrong way round (the switch "Light through paper and cloth", shade.js). s: 1 the right page, -1 the left. That side is
// written once, on a canvas of its own, when it is first seen; how strongly it shows follows the light
function ledGhost(rig, role, page, s, k, M, paint) {
  let c = rig.ink[role]; if (page == null || k < 0.012 || page + s < 0) { if (c && c.on) ledSetQuad(c, null); return; } const { W, H, G, T } = rig.o, z = T + 0.0002, a = s > 0 ? W : -G, b = s > 0 ? G : -W, q = ledProject(M, [[a, H / 2, z], [b, H / 2, z], [b, -H / 2, z], [a, -H / 2, z]]);
  c = ledInk(rig, role); if (c.page !== page + s || c.ver < (rig.stale || 0) || ledResized(c, q)) ledDrawInto(c, page + s, q, rig, 'B', paint); ledSetQuad(c, q); ledClip(c, null); const o = k.toFixed(2); if (c.see !== o) c.el.style.opacity = c.see = o;
}
function ledPaint(g, P) { ledPaper(g, P); const f = LDP[LD_PAGES[P.page]]; if (f) f(g, P); if (P.side === 1 && P.rig.o.tab) ledTabs(g, P); }

// ---------- turning pages ----------
function ledGo(i) {
  i = Math.max(0, Math.min(LD_PAGES.length - 1, i)); if (i === LEDG.page && !LEDG.turn) return; const s = Math.floor(i / 2);
  if (LEDG.write) ledWriteEnd(); if (LEDG.turn) ledTurnEnd();
  ledFar(); const from = LEDG.spread, was = LEDG.page; LEDG.page = i; recEvent('ledger', LD_PAGES[i]);
  if (!LEDG.two) ledSlideTo(was);
  if (s === from) return;
  if (ledCalm()) { LEDG.spread = s; return; }
  const dir = s > from ? 1 : -1;   // forward: the right leaf goes over to the left; back: the left one comes over to the right
  LEDG.turn = dir > 0 ? { dir, a: 0, front: from * 2 + 1, back: s * 2, L: from * 2, R: s * 2 + 1, to: s } : { dir, a: Math.PI, front: s * 2 + 1, back: from * 2, L: s * 2, R: from * 2 + 1, to: s };
  LEDG.rig.leaf.visible = true;
}
function ledSlideTo(was) { if (ledCalm()) { LEDG.slideX = null; LEDG.slideT = null; return; } LEDG.slideFrom = LEDG.slideX != null ? LEDG.slideX : ledFocusX(was); LEDG.slideT = 0; LEDG.slideX = LEDG.slideFrom; }
function ledTurnEnd() { // the canvas of the leaf becomes the page it now covers
  const t = LEDG.turn, rig = LEDG.rig, keep = t.dir > 0 ? 'B' : 'F', to = t.dir > 0 ? 'L' : 'R', c = rig.ink[keep];
  if (c && c.page === (t.dir > 0 ? t.back : t.front)) { rig.ink[keep] = rig.ink[to]; rig.ink[to] = c; c.kind = to; ledClip(c, null); }
  LEDG.spread = t.to; LEDG.turn = null; rig.leaf.visible = false; ledSetQuad(rig.ink[keep], null); ledFree(rig.ink[keep]);
}
function ledFree(c) { if (c && c.el.width > 1) { c.el.width = c.el.height = 1; c.page = -1; } }   // a canvas not shown gives its memory back
function ledTurnTick(dt) {
  if (LEDG.slideT != null) { LEDG.slideT = Math.min(1, LEDG.slideT + dt / 0.34); const to = ledFocusX(); LEDG.slideX = LEDG.slideFrom + (to - LEDG.slideFrom) * ledSmooth(LEDG.slideT); if (LEDG.slideT >= 1) { LEDG.slideT = null; LEDG.slideX = null; } }
  const t = LEDG.turn; if (!t) return; t.a += t.dir * dt * Math.PI / 0.42;
  if ((t.dir > 0 && t.a >= Math.PI) || (t.dir < 0 && t.a <= 0)) { t.a = t.dir > 0 ? Math.PI : 0; ledTurnEnd(); }
}

// ---------- open and shut ----------
function ledOpen(page) {
  if (!scene3 || ed.on || FP.on || sheetOpen()) return false; ledBuild(); if (!LEDG.rig) return false; if (BK.want) bookDown(true); watchHide();
  if (page != null) { LEDG.page = page; LEDG.spread = Math.floor(page / 2); }
  LEDG.want = 1; ledFar(); LEDG.stamp++; LEDG.rig.stale = LEDG.stamp; immInputOff(); lensTo(1, true);
  if (input.mouseLook) { if (document.pointerLockElement) IMM.unlock = true; stopMouseLook(); }
  $('ledTouch').classList.add('on'); if (document.fonts && document.fonts.load) document.fonts.load('600 20px Slip').then(() => { if (LEDG.want) { LEDG.stamp++; LEDG.rig.stale = LEDG.stamp; } }).catch(() => { });
  immHintGone(); recEvent('ledger', 'open'); return true;
}
function ledClose(now) {
  if (!LEDG.rig) return; LEDG.want = 0; LEDG.shutAt = performance.now(); if (LEDG.write) ledWriteEnd(); if (!BK.want) $('ledTouch').classList.remove('on'); LEDG.drag = null; LEDG.ptr.clear();
  if (LEDG.turn) ledTurnEnd(); if (now) { LEDG.open = 0; LEDG.rig.root.visible = false; for (const c of LEDG.rig.pool) ledSetQuad(c, null); }
}
function ledToggle() { if (LEDG.want) { ledClose(); immLookAgain(); } else ledOpen(); }
function ledRefresh(page) { if (!LEDG.rig) return; if (page == null) { LEDG.stamp++; LEDG.rig.stale = LEDG.stamp; } else LEDG.dirty.add(page); }
function ledBuild() { if (LEDG.rig || !scene3) return; LEDG.rig = ledRig({ W: LEDG.W, H: LEDG.H, T: LEDG.T, B: LEDG.B, G: LEDG.G, tab: LEDG.TAB, tabs: LD_TABS.length, ribbon: true, mark: true }); camera.add(LEDG.rig.root); }
function* ledWarm() { try { ledBuild(); yield; bookBuild(); yield; watchBuild(); yield; } catch (e) { logError('Ledger: ' + e.message); } }   // start.js: made before the shaders are prepared (its materials are the carried books' own)
function ledFrame(dt) {
  if (!LEDG.rig) { if (IMM.on && scene3 && !FP.on) ledBuild(); if (!LEDG.rig) return; }
  const r = LEDG.rig, sp = ledCalm() ? 1 : dt / 0.38; LEDG.open += Math.max(-sp, Math.min(sp, LEDG.want - LEDG.open)); if (LEDG.open < 0.001) LEDG.open = 0;
  // shut, it is there only when you look down; open, it is in front of you
  const seen = IMM.on && !FP.on && !ed.on && !sheetCovers() && (LEDG.open > 0 || (st.pitch < -0.42 && !pl.falling && !pose && !BK.want && BK.open === 0));
  r.root.visible = seen; if (!seen) { ledInkFrame(r, false); if (!LEDG.want && performance.now() - (LEDG.shutAt || 0) > 15000) r.pool.forEach(ledFree); return; }
  ledLamp(r); ledTurnTick(dt); ledPlace(r, LEDG.open, LEDG.slideX != null ? LEDG.slideX : ledFocusX());
  ledInkFrame(r, LEDG.open > 0.985, LEDG.turn ? [LEDG.turn.L, LEDG.turn.R] : [LEDG.spread * 2, LEDG.spread * 2 + 1], LEDG.turn, ledPaint);
  if (LEDG.write) { ledWritePlace(); if (performance.now() - (LEDG.caretT || 0) > 500) { LEDG.caretT = performance.now(); ledRefresh(LEDG.write.page); } }
  if (LEDG.open > 0.5 && LEDG.spread === 0 && performance.now() - LEDG.lastDraw > 500) { LEDG.lastDraw = performance.now(); const k = ledHereKey(); if (k !== LEDG.hereKey) { LEDG.hereKey = k; ledRefresh(1); } }
}
// the shut ledger, under your eyes when you look down: a tap on it opens it
function ledHitClosed(x, y) {
  if (!LEDG.rig || !LEDG.rig.root.visible || LEDG.open > 0) return false; const M = _lq.m.multiplyMatrices(camera.projectionMatrix, LEDG.rig.root.matrix), { W, H, T } = LEDG.rig.o, q = ledProject(M, [[0, H / 2, 2 * T], [W, H / 2, 2 * T], [W, -H / 2, 2 * T], [0, -H / 2, 2 * T]]);
  if (!q) return false; const xs = q.map(p => p[0]), ys = q.map(p => p[1]); return x > Math.min(...xs) - 24 && x < Math.max(...xs) + 24 && y > Math.min(...ys) - 24 && y < Math.max(...ys) + 24;
}

// ---------- touching the pages ----------
function ledAt(x, y) { // which canvas and where on it (page units), the one on top first
  const rig = BK.want ? BK.rig : LEDG.rig; if (!rig) return null;
  for (const r of ['B', 'F', 'R', 'L']) { const c = rig.ink[r]; if (!c || !c.on || !c.Hi) continue; const [u, v] = ledApplyH(c.Hi, x, y); if (u >= 0 && v >= 0 && u <= c.w && v <= c.h) return { c, u: u / c.k, v: v / c.k, page: c.page, rig }; }
  return null;
}
const ledHotAt = (h, u, v) => (h.c.hot || []).slice().reverse().find(q => u >= q.x - 4 && u <= q.x + q.w + 4 && v >= q.y - 4 && v <= q.y + q.h + 4);
(function ledInput() {
  const el = document.createElement('div'); el.id = 'ledTouch'; document.body.appendChild(el);
  const P = LEDG.ptr, onMap = () => !BK.want && (LEDG.page === 2 || LEDG.two && LEDG.spread === 1); let pinch = 0, mid = null;
  el.addEventListener('pointerdown', e => {
    if (e.button > 0) return; if (e.isPrimary) P.clear(); try { el.setPointerCapture(e.pointerId); } catch (x) { } P.set(e.pointerId, { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now() });
    if (P.size === 2) { const [a, b] = [...P.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); mid = [(a.x + b.x) / 2, (a.y + b.y) / 2]; LEDG.drag = null; return; }
    const h = ledAt(e.clientX, e.clientY), q = h && ledHotAt(h, h.u, h.v); LEDG.drag = q && q.drag ? { h, d: q.drag(h.u, h.v) } : null;
  });
  el.addEventListener('pointermove', e => {
    const p = P.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') { const h = ledAt(e.clientX, e.clientY), q = h && ledHotAt(h, h.u, h.v); el.style.cursor = q && (q.fn || q.drag) ? 'pointer' : 'default'; } return; } const lx = p.x, ly = p.y; p.x = e.clientX; p.y = e.clientY;
    if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (!onMap()) { const m = [(a.x + b.x) / 2, (a.y + b.y) / 2]; ledNear(d / (pinch || d), mid[0], mid[1], m[0], m[1]); pinch = d; mid = m; return; } if (pinch && Math.abs(Math.log(d / pinch)) > 0.3) { ledPinch(d < pinch ? -1 : 1); pinch = d; } return; }
    if (LEDG.drag && LEDG.drag.d && LEDG.drag.h.c.Hi) { const c = LEDG.drag.h.c, [u, v] = ledApplyH(c.Hi, e.clientX, e.clientY); LEDG.drag.d.move(u / c.k, v / c.k); } else if (LEDZ.z > 1.02 && Math.hypot(p.x - p.x0, p.y - p.y0) > 10) ledNear(1, lx, ly, p.x, p.y);
  });
  const up = e => {
    const p = P.get(e.pointerId); if (!p) return; P.delete(e.pointerId); if (P.size) return; const was2 = pinch > 0; pinch = 0; if (was2) return;
    const dx = p.x - p.x0, dy = p.y - p.y0, dt = performance.now() - p.t0, d = Math.hypot(dx, dy), drag = LEDG.drag; LEDG.drag = null;
    if (drag && drag.d && drag.h.c.Hi) { const c = drag.h.c, [u, v] = ledApplyH(c.Hi, p.x, p.y); if (drag.d.up(u / c.k, v / c.k, d)) return; }
    if (d < 12) { ledTap(p.x, p.y); return; }   // a finger that stays put is a tap, however long it rests (pages have no long press)
    if (LEDZ.z > 1.02) return;      // nearer: the finger has moved the page
    if (BK.want) { bookSwipe(dx, dy); return; }
    if (dy > 60 && dy > Math.abs(dx) * 1.3) { ledClose(); immLookAgain(); return; }    // swipe down: put it away
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) ledStep(dx < 0 ? 1 : -1);
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', e => { P.delete(e.pointerId); LEDG.drag = null; pinch = 0; });
  el.addEventListener('wheel', e => { e.preventDefault(); if (BK.want) return; const now = performance.now(); if (now - (LEDG.wheelT || 0) < 240) return; LEDG.wheelT = now; if (LEDG.page === 2 && (e.ctrlKey || e.shiftKey)) { ledPinch(e.deltaY > 0 ? -1 : 1); return; } ledStep(e.deltaY > 0 ? 1 : -1); }, { passive: false });
  el.addEventListener('contextmenu', e => e.preventDefault());
})();
function ledStep(d) { if (LEDG.two) ledGo(Math.floor(LEDG.page / 2) * 2 + d * 2 + (d > 0 ? 0 : 1)); else ledGo(LEDG.page + d); }
function ledTap(x, y) {
  if (BK.want) { bookTap(ledAt(x, y)); return; }
  const h = ledAt(x, y);
  if (!h) { if (y > LK.vh() * 0.1) { ledClose(); immLookAgain(); } return; }   // beside the book: put it away
  const q = ledHotAt(h, h.u, h.v); LEDG.lastTap = { page: h.page, u: Math.round(h.u), v: Math.round(h.v), hot: q ? q.x + ',' + q.y + (q.fn ? ' fn' : '') + (q.drag ? ' drag' : '') : null }; if (q && q.fn) { q.fn(h.u, h.v); return; }
  if (!LEDG.two && h.page !== LEDG.page) ledGo(h.page);   // the page beside: turn to it
}
function ledPinch(dir) { if (LEDG.page !== 2 && !(LEDG.two && LEDG.spread === 1)) return; const z = Math.max(0, Math.min(1, LEDG.mapZoom - dir)); if (z !== LEDG.mapZoom) { LEDG.mapZoom = z; ledRefresh(2); } }
function ledKey(e) { // keys while it is open (PC)
  const k = e.key; if (k === 'ArrowRight' || k === 'PageDown') ledStep(1); else if (k === 'ArrowLeft' || k === 'PageUp') ledStep(-1); else if (k === 'Home') ledGo(0); else return false; return true;
}
// writing on a line: a real text box lies over the line, so the phone's keyboard comes up; what is typed is written by hand on the page
function ledWrite(page, rect, value, done, label) {
  let i = $('ldInput'); if (!i) { i = document.createElement('input'); i.id = 'ldInput'; i.type = 'text'; i.autocomplete = 'off'; i.spellcheck = false; i.setAttribute('autocapitalize', 'off'); i.setAttribute('enterkeyhint', 'go'); document.body.appendChild(i);
    i.addEventListener('input', () => { if (LEDG.write) { LEDG.write.value = i.value; ledRefresh(LEDG.write.page); } });
    i.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); const w = LEDG.write; if (w) { ledWriteEnd(); w.done(w.value); } } else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); ledWriteEnd(); } });
    i.addEventListener('blur', () => setTimeout(() => { if (LEDG.write && document.activeElement !== i) ledWriteEnd(true); }, 200)); }
  LEDG.write = { page, rect, value: value || '', done }; i.value = value || ''; i.setAttribute('aria-label', label || 'Write here'); ledWritePlace(); i.style.display = 'block'; try { i.focus({ preventScroll: true }); } catch (e) { i.focus(); } ledRefresh(page);
}
function ledWritePlace() { const w = LEDG.write, i = $('ldInput'), c = LEDG.rig && [LEDG.rig.ink.L, LEDG.rig.ink.R].find(x => x && x.page === w.page && x.H); if (!i || !c) return; const r = w.rect, a = ledApplyH(c.H, r.x * c.k, r.y * c.k), b = ledApplyH(c.H, (r.x + r.w) * c.k, (r.y + r.h) * c.k); i.style.left = a[0] + 'px'; i.style.top = a[1] + 'px'; i.style.width = Math.max(40, b[0] - a[0]) + 'px'; i.style.height = Math.max(24, b[1] - a[1]) + 'px'; }
function ledWriteEnd(blur) { const w = LEDG.write, i = $('ldInput'); LEDG.write = null; if (i) { i.style.display = 'none'; if (!blur) i.blur(); } if (w) ledRefresh(w.page); }

// ---------- the library book you take in your hands: the same rig in the library's size, open at the plate inside its front board ----------
const BK = { rig: null, want: 0, open: 0, c: null, head: null, from: null, t: 0, page: 0 };
function bookBuild() { if (BK.rig || !scene3) return; const b = GEO.BOOK; BK.rig = ledRig({ W: b.W, H: b.L, T: b.T / 2 - 0.0032, B: 0.0032, G: 0.014, tab: 0, tabs: 0, ribbon: false, mark: false }); camera.add(BK.rig.root); }
window.BabelLedger = LEDG;
// for tests and the dev menu: where a point of a page (page units) is on the screen, if that page is showing
LEDG.screenOf = (page, u, v, rig) => { rig = rig || (BK.want ? BK.rig : LEDG.rig); const c = rig && ['L', 'R', 'F', 'B'].map(r => rig.ink[r]).find(x => x && x.on && x.page === page && x.H); return c ? ledApplyH(c.H, u * c.k, v * c.k) : null; };
