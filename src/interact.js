// =====================================================================
// using things: every object in a segment can do something (crosshair + E / Use).
// Changes are kept per segment (doors, lights, blankets, things moved or taken) and everything goes back at dawn.
// =====================================================================
let stateVer = 0;
const CELLS = new Map();            // key -> { floor, seg, side, r, df, ds, o: { id: {...} }, lights: {}, items: [], out: [], strays: [], gaps: [] }; the books: see carry.js
const REL = new Map();              // "si|fi|side" -> entry, for entries near the player
let held = null;                    // what is in the right hand: { kind: 'obj'|'book'|'food', ... }; all the books you carry: CARRY (carry.js)
let pose = null;                    // lying, sitting or leaning: { kind, ... }
let overlay = null, hiddenInst = [], waterFx = [], itemSeq = 0;
const SIGS = new WeakMap(), sigOf = s => { let v = SIGS.get(s.d); if (!v) SIGS.set(s.d, v = s.d.length + ':' + BM.hashRange(s.d, 0, s.d.length, 3).join(':')); return (s.neg ? '-' : '+') + v; };   // kept with the digits: there can be thousands, and the lamps ask every frame
const keyOf = (floor, seg, side) => sigOf(floor) + '|' + sigOf(seg) + '|' + side;
function entryAt(floor, seg, side, create, r) { // r: the recipe of the place, needed when it is far from here
  const k = keyOf(floor, seg, side); let e = CELLS.get(k);
  if (!e && create) { e = { k, floor, seg, side, r: r || null, df: 0, ds: 0, o: {}, lights: {}, items: [], out: [], strays: [], gaps: [] }; [e.df, e.ds] = offsetOf(e); if (!r && isFinite(e.df) && isFinite(e.ds)) e.r = recipeAt(e.df, e.ds); CELLS.set(k, e); }
  return e;
}
function cellEntry(cell, create) { return entryAt(numNear(st.floor, cell.fi), numNear(st.seg, cell.si), cell.side, create, recipeAt(cell.fi, cell.si)); }
function hereEntry(create) { return entryAt(st.floor, st.seg, sideOf(st.z), create); }
function objState(e, o, create) { if (!e) return null; let s = e.o[o.id]; if (!s && create) s = e.o[o.id] = {}; return s; }
function doorOpenAt(o, si, fi, side) { const e = REL.get(si + '|' + fi + '|' + side), s = e && e.o[o.id]; if (s && s.open != null) return s.open; if (NPC.bathBusy && si === 0 && fi === 0 && side === sideOf(st.z) && o.tag === 'bath') return false; return !!o.params.open; }
function lightFactor(o) {
  const g = o.params.group; if (g == null) return 1;
  const e = hereEntry(false); if (e && e.lights[g]) return 0;
  const m = Math.floor(st.time) % 1440; if (g === 1 && BabelTime.quick && LK.day != null) return 0.3 + 0.7 * LK.day;   // days fly: they dim with the daylight, not at a stroke
  return g === 1 && (m >= 22 * 60 || m < 6 * 60) ? 0.3 : 1;  // bedroom lights dim at night
}
function changed() { stateVer++; COL.key = ''; refreshOverlays(); }
// ---------- drawing the changes ----------
const darkMat = new (typeof THREE !== 'undefined' ? THREE.MeshStandardMaterial : Object)({ color: 0xcfc9bc, roughness: 0.3 });   // the glass of a lamp that is switched off
function cellIndex(si, fi, side) { const { SR, FR } = radii(); if (Math.abs(si) > SR || Math.abs(fi) > FR) return -1; return ((si + SR) * (2 * FR + 1) + (fi + FR)) * 2 + side; }
function singlesOf(o) { return lib ? lib.children.filter(m => m.userData.single && m.userData.obj === o) : []; }
const ZERO = new (typeof THREE !== 'undefined' ? THREE.Matrix4 : Object)();
const entryEmpty = e => !e.items.length && !e.out.length && !e.strays.length && !Object.keys(e.o).length && !Object.keys(e.lights).length;
function relIndex() { const { SR, FR } = radii(); REL.clear(); for (const e of CELLS.values()) if (Math.abs(e.df) <= FR && Math.abs(e.ds) <= SR) REL.set(e.ds + '|' + e.df + '|' + e.side, e); }
function refreshOverlays(rebuilt) {
  if (!scene3 || !lib) return; if (rebuilt === true) booksLayout();
  hiddenInst.forEach(([m, i, M]) => { m.setMatrixAt(i, M); m.instanceMatrix.needsUpdate = true; }); hiddenInst = [];
  if (overlay) { scene.remove(overlay); overlay.traverse(x => { if (x.userData.own) x.geometry.dispose(); }); }
  overlay = new THREE.Group(); waterFx = []; REL.clear();
  if (ZERO.makeScale) ZERO.makeScale(0, 0, 0);
  const { SR, FR } = radii();
  const here = NPC.bathBusy ? hereEntry(true) : null;
  for (const e of CELLS.values()) {
    // entries with nothing changed in them (made while someone was in the bathroom) are dropped: comparing each one's
    // floor with ours is slow for huge floor numbers, and while falling they piled up one per floor
    if (e !== here && entryEmpty(e)) { CELLS.delete(e.k); continue; }
    const df = e.df, ds = e.ds; if (Math.abs(df) > FR || Math.abs(ds) > SR) continue;
    REL.set(ds + '|' + df + '|' + e.side, e);
    const ci = cellIndex(ds, df, e.side), cM = cellMatrix(ds, df, e.side);
    const hide = o => singlesOf(o).forEach(m => { const ci = meshCell(m, ds, df, e.side); if (ci < 0) return; const M = new THREE.Matrix4(); m.getMatrixAt(ci, M); hiddenInst.push([m, ci, M]); m.setMatrixAt(ci, ZERO); m.instanceMatrix.needsUpdate = true; });
    const show = (o, newM, mat) => singlesOf(o).forEach(m => { if (!cellShown(m, { si: ds, fi: df, side: e.side })) return; const mm = new THREE.Mesh(m.geometry, mat && m.material.emissive && m.material.emissive.getHex() ? mat : m.material); mm.matrixAutoUpdate = false; mm.matrix.multiplyMatrices(cM, newM).multiply(m.userData.om.clone().invert()); mm.userData.obj = o; mm.userData.cell = { si: ds, fi: df, side: e.side }; overlay.add(mm); });
    for (const o of TPL.objects) {
      const s = e.o[o.id]; const g = o.params.group;
      if (g != null && e.lights[g] && (o.type === 'light' || o.mat.emi > 0)) { hide(o); show(o, objMatrix(o, TPL), darkMat); continue; }
      if (o.inter === 'wear' && !(s && s.hidden) && /Smock$/.test(o.id)) { const b = e.o[o.id.replace(/Smock$/, 'Blanket')]; if (b && b.folded) { hide(o); show(o, new THREE.Matrix4().makeTranslation(0, 0.07, 0).multiply(objMatrix(o, TPL))); } }   // the smock lies on top of the folded blanket
      if (!s && !(o.inter === 'door' && NPC.bathBusy && ds === 0 && df === 0)) continue;
      if (o.inter === 'door') { const op = doorOpenAt(o, ds, df, e.side); if (op !== !!o.params.open) { hide(o); show(o, objMatrix(o, TPL, op)); } continue; }
      if (s.hidden) { hide(o); continue; }
      if (o.inter === 'blanket' && s.folded) {
        hide(o); const c = { si: ds, fi: df, side: e.side };
        if (o.type === 'blanket') { if (!singlesOf(o).length || cellShown(singlesOf(o)[0], c)) partsFor(Object.assign({}, o, { params: Object.assign({}, o.params, { folded: 1 }) }), TPL).forEach(p => { const mm = new THREE.Mesh(p.geo, p.mat); mm.matrixAutoUpdate = false; mm.matrix.multiplyMatrices(cM, objMatrix(o, TPL)); Object.assign(mm.userData, { own: true, obj: o, cell: c }); overlay.add(mm); }); }   // its own shape: a pile at the foot of the bed
        else { const ef = eff(o, TPL); show(o, objMatrix(o, TPL).multiply(new THREE.Matrix4().makeTranslation(-ef.s[0] * 0.3, 0.035, 0)).multiply(new THREE.Matrix4().makeScale(0.4, 1.8, 1))); }
      }
      if (s.water) waterFx.push({ o, cM, kind: o.inter });
    }
    for (const it of e.items) { if (it.kind === 'book') continue; const m = itemMesh(it); m.position.set(it.p[0] + ds * G.segLen, it.p[1] + df * G.floorH, it.p[2]); m.rotation.y = it.ry || 0; it.mesh = m; m.userData.item = it; m.userData.entry = e; overlay.add(m); }
  }
  scene.add(overlay); overlay.updateMatrixWorld(true); LOOSE.dirty = true;   // the loose books hang on it (carry.js)
  updateWaterFx(true);
}
// ---------- loose items (things put down, thrown, ordered at the kiosk, books carried off) ----------
// a small ivory name card with a gilt line, floating just over the dish
const TAGMAT = new Map();   // name -> card, made once (the overlays are rebuilt often)
function labelSprite(text) {
  const old = TAGMAT.get(text); if (old) { const q = new THREE.Sprite(old.m); q.scale.set(old.w, 0.034, 1); return q; } if (TAGMAT.size > 60) { TAGMAT.forEach(x => { x.m.map.dispose(); x.m.dispose(); }); TAGMAT.clear(); }
  const c = document.createElement('canvas'), g = keptPen(c), F = '600 34px Cinzel, "Times New Roman", serif', t = text.length > 22 ? text.slice(0, 21) + '…' : text; g.font = F; const w = Math.ceil(g.measureText(t).width) + 56; c.width = w; c.height = 64;
  const box = (x, r) => { g.beginPath(); g.moveTo(x + r, x); g.arcTo(w - x, x, w - x, 64 - x, r); g.arcTo(w - x, 64 - x, x, 64 - x, r); g.arcTo(x, 64 - x, x, x, r); g.arcTo(x, x, w - x, x, r); g.closePath(); };
  g.fillStyle = '#f7f1e2'; box(2, 10); g.fill(); g.strokeStyle = '#b48f4c'; g.lineWidth = 2; box(7, 6); g.stroke(); g.fillStyle = '#2c241b'; g.font = F; g.textAlign = 'center'; g.fillText(t, w / 2, 44);
  const tx = new THREE.CanvasTexture(pixelsOf(c)); tx.minFilter = THREE.LinearFilter; tx.generateMipmaps = false; const e = { m: new THREE.SpriteMaterial({ map: tx, depthWrite: false }), w: 0.034 * w / 64 }, sp = new THREE.Sprite(e.m); TAGMAT.set(text, e); sp.scale.set(e.w, 0.034, 1); return sp;
}
// shapes come from GEO.items (props.js) and the template
function itemParts(g, parts) { parts.forEach(p => { const m = new THREE.Mesh(occOf(p.geo), matFor({ color: p.color, tex: p.finish, text: '', params: {}, mat: { rough: p.rough, metal: p.metal, emissive: p.emissive, emi: p.emi, opacity: p.opacity } }, { flat: p.flat }).m); m.userData.own = true; g.add(m); }); }
function itemMesh(it) {
  const g = new THREE.Group();
  if (it.kind === 'food') { itemParts(g, GEO.items.food(it.name, it.drink)); const b = new THREE.Box3().setFromObject(g), sp = labelSprite(it.name); sp.position.y = b.max.y + 0.05; sp.userData.tag = true; g.add(sp); }
  else { const o = TPL.objects.find(x => x.id === it.oid); if (o) partsFor(o, TPL).forEach(p => { const m = new THREE.Mesh(p.geo, p.mat); m.userData.own = true; g.add(m); }); }
  const pick = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.26, 0.3), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); pick.position.y = 0.1; pick.userData.own = pick.userData.pick = true; g.add(pick); // easier to aim at
  g.traverse(x => { x.userData.item = it; });
  return g;
}
function heldName(h) { return h.kind === 'book' ? bookNo(h.book) + ', shelf ' + (h.book.shelf + 1) : h.kind === 'food' ? h.name : (TPL.objects.find(o => o.id === h.oid) || { name: 'something' }).name.toLowerCase(); }
function fwd() { return new THREE.Vector3(-Math.sin(st.yaw) * Math.cos(st.pitch), Math.sin(st.pitch), -Math.cos(st.yaw) * Math.cos(st.pitch)); }
function eatHeld() { if (!held || held.kind !== 'food') return; toast((held.drink ? 'You drink the ' : 'You eat the ') + held.name + '. It is exactly as you wanted.'); setHeld(null); }
function readHeld() { if (held && held.kind === 'book') openBookAt(held.book, { page: leafPage(held.book) }); }
$('hDrop').onclick = () => dropHeld(false); $('hThrow').onclick = () => dropHeld(true); $('hEat').onclick = eatHeld; $('hRead').onclick = readHeld;
// ---------- poses: lying in bed, sitting, leaning on the railing ----------
function setPose(p) { pose = p; $('poseBox').classList.toggle('hidden', !p); if (p) $('poseName').textContent = { lie: 'Lying in bed', sit: 'Sitting', lean: 'Leaning on the railing' }[p.kind]; recEvent('pose', p ? p.kind : 'none'); }
function endPose() { if (!pose) return; const p = pose; if (p.back) { st.x = p.back.x; st.z = p.back.z; st.y = p.back.y; } setPose(null); ensureSafe(); }
function poseCamera() { // camera position for the current pose (or null)
  if (!pose) return null;
  if (pose.kind === 'lie') return { x: pose.x, y: pose.y, z: pose.z };
  if (pose.kind === 'sit') return { x: st.x, y: st.y + 1.05, z: st.z };
  if (pose.kind === 'lean') { const sg = st.z < 0 ? -1 : 1; return { x: st.x, y: st.y + 1.35, z: sg * (railZ() + 0.1) }; }
  return null;
}
$('poseUp').onclick = () => endPose();
$('poseSleep').onclick = () => sleepUntilDawn();
function sleepUntilDawn() { if (!BabelTime.toDawn()) return toast(BabelTime.real ? 'You rest. The shared clock runs in real time (UTC) and cannot be moved.' : 'You rest. The shared clock goes on and cannot be moved.', 4000); checkDawn(); toast('You sleep. Dawn: ' + dayStr(st.time) + '. Everything is back in its place.', 4000); updateHud(true); }
// the novella's rule: at dawn everything goes back where it was (except what you hold)
let lastDay = null;
function checkDawn() { if (BabelTime.mode === 'world' && typeof LOB !== 'undefined' && LOB.on) return; /* the shared clock's dawn puts nothing back in one's own library */ const d = Math.floor((st.time - 360) / 1440); if (lastDay === null) lastDay = d; if (d !== lastDay) { lastDay = d; const any = CELLS.size || NB.taken.size; dawnBooks(); if (any) { changed(); recEvent('dawn', d); } if (st.smock) { st.smock = null; $('sleeves').classList.add('hidden'); } } }
// ---------- water: shower, sink and fountains ----------
// thin streaks and drops, one draw: the rain head, the tap's stream and the arc of a fountain
const lerpN = (a, b, u) => a + (b - a) * u;
let waterInst = null; const WN = 260, _wm = typeof THREE !== 'undefined' ? { M: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), d: new THREE.Vector3(), Y: new THREE.Vector3(0, 1, 0), L: new THREE.Matrix4() } : null;
function updateWaterFx(rebuild) {
  if (!scene3) return;
  const list = waterFx.concat(drinking ? [drinking] : []);
  if (waterInst || list.length) waterDraw(list);
  if (audio && audio.wg) { let near = 0; for (const w of list) { const p = new THREE.Vector3().setFromMatrixPosition(w.cM); near = Math.max(near, 1 - Math.min(1, Math.hypot(p.x + 3 - st.x, p.z - st.z) / 20)); } soundRamp(audio.wg, near * 0.12); }
}
function waterDraw(list) {
  if (!waterInst) {
    waterInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 5, 1, false), new THREE.MeshStandardMaterial({ color: 0xa6cbd8, roughness: 0.08, transparent: true, opacity: 0.62, depthWrite: false }), WN);
    waterInst.frustumCulled = false; waterInst.raycast = () => {}; waterInst.renderOrder = 5; waterInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(waterInst);
  }
  const t = performance.now() / 1000, W = _wm, fr = v => v - Math.floor(v), typed = (o, ty) => TPL.objects.find(x => x.type === ty && x.inter === o.inter) || o; let n = 0;
  const put = (cM, ax, ay, az, bx, by, bz, r) => { if (n >= WN) return; W.d.set(bx - ax, by - ay, bz - az); const l = W.d.length() || 1e-4; W.q.setFromUnitVectors(W.Y, W.d.multiplyScalar(1 / l)); W.M.compose(W.p.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), W.q, W.s.set(r * 2, l, r * 2)).premultiply(cM); waterInst.setMatrixAt(n++, W.M); };
  for (const w of list) {
    const k = w.kind; let o = k === 'shower' ? typed(w.o, 'showerhead') : k === 'sink' ? typed(w.o, 'tap') : w.o; if (o.type === 'fountain') { const far = b => Math.hypot(b.pos[0] - o.pos[0], b.pos[2] - o.pos[2]); o = TPL.objects.filter(x => x.type === 'bowl').sort((a, b) => far(a) - far(b))[0] || o; }
    const L = W.L.multiplyMatrices(w.cM, objMatrix(o, TPL));
    if (k === 'shower') { // from the rain head to the tray
      const own = o.type === 'showerhead', y0 = own ? -0.013 : 0, z0 = own ? 0.25 : 0, fall = eff(o, TPL).p[1] - 0.05;
      for (let i = 0; i < 130; i++) { const a = i * 2.39996, r = 0.104 * Math.sqrt((i % 65) / 65 + 0.01), ph = fr(t * 1.75 + i * 0.6180339), y = -ph * (0.55 + 0.45 * ph) * fall, sp = 1 + 0.22 * ph, x = Math.cos(a) * r * sp, z = Math.sin(a) * r * sp; put(L, x, y0 + y, z0 + z, x * 1.004, y0 + Math.max(-fall, y - 0.05 - 0.1 * ph), z0 + z * 1.004, 0.0017); }
      for (let i = 0; i < 34; i++) { const q = t * 2.6 + i * 0.7548, ph = fr(q), a = i * 2.1 + Math.floor(q) * 1.7, r = 0.13 * Math.sqrt(fr(a * 3.3)) + 0.045 * ph, x = Math.cos(a) * r, z = Math.sin(a) * r, y = y0 - fall + 0.18 * ph * (1 - ph); put(L, x, y, z0 + z, x + 0.002, y + 0.007 * (1 - ph) + 0.001, z0 + z, 0.0022); }
    } else if (k === 'sink') { // the stream narrows as it falls, and wobbles a little
      const tap = o.type === 'tap', x = tap ? -0.13 : -0.1, y0 = tap ? 0.005 : 0.02, y1 = tap ? -0.224 : -0.1, wob = u => Math.sin(t * 19 + u * 40) * 0.0035 * (y0 - u);
      for (let i = 0; i < 7; i++) { const a = lerpN(y0, y1, i / 7), b = lerpN(y0, y1, (i + 1) / 7); put(L, x + wob(a), a, wob(a + 0.3), x + wob(b), b - 0.002, wob(b + 0.3), 0.0062 - 0.0004 * i); }
      for (let i = 0; i < 22; i++) { const q = t * 3.1 + i * 0.7548, ph = fr(q), a = i * 2.39 + Math.floor(q), r = 0.006 + 0.05 * ph, y = y1 + 0.05 * ph * (1 - ph); put(L, x + Math.cos(a) * r, y, Math.sin(a) * r, x + Math.cos(a) * (r + 0.003), y + 0.005 * (1 - ph) + 0.001, Math.sin(a) * (r + 0.003), 0.0013); }
    } else { // an arc from the spout into the bowl
      const q = eff(o, TPL).s, R = q[2] / 2, bowl = o.type === 'bowl', y0 = q[1] / 2 + (bowl ? 0.07 : 0.03), z0 = bowl ? 0.11 - R : -0.05, z1 = bowl ? R * 0.34 : 0.12, y1 = bowl ? 0.018 - q[1] / 2 : 0, at = u => [Math.sin(t * 23 + u * 9) * 0.0008 * u, y0 + 0.28 * u * (1 - u) + (y1 - y0) * u * u, z0 + (z1 - z0) * u];
      for (let i = 0; i < 16; i++) { const a = at(i / 16), b = at((i + 1) / 16); put(L, a[0], a[1], a[2], b[0], b[1], b[2], 0.005 - 0.0001 * i); }
      for (let i = 0; i < 16; i++) { const ph = fr(t * 2.7 + i * 0.7548), a = i * 2.39, r = 0.004 + 0.035 * ph, y = y1 + 0.05 * ph * (1 - ph); put(L, Math.cos(a) * r, y, z1 + Math.sin(a) * r, Math.cos(a) * (r + 0.002), y + 0.004, z1 + Math.sin(a) * (r + 0.002), 0.0012); }
    }
  }
  waterInst.count = n; waterInst.visible = n > 0; waterInst.instanceMatrix.needsUpdate = true;
}
let drinking = null;
function startDrink(r) { drinking = { o: r.o, cM: r.cell.M, kind: 'drink', t: performance.now() }; toast('You drink. The water is cold and clean.'); }
function stopDrink() { if (drinking && performance.now() - drinking.t < 1500) { const d = drinking; setTimeout(() => { if (drinking === d) drinking = null; }, 1500 - (performance.now() - d.t)); } else drinking = null; }
function waterSoundInit() { if (!audio || !audio.A || audio.wg) return; const A = audio.A, len = A.sampleRate, b = A.createBuffer(1, len, A.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; const s = A.createBufferSource(); s.buffer = b; s.loop = true; const f = A.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1800; const g = A.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(audio.bus.water); s.start(); audio.wg = g; }
function flushSound() { if (!audio || !audio.A) return; const A = audio.A, len = A.sampleRate * 2, b = A.createBuffer(1, len, A.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / len * 3); const s = A.createBufferSource(); s.buffer = b; const f = A.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; const g = A.createGain(); g.gain.value = 0.35; s.connect(f); f.connect(g); g.connect(audio.bus.water); s.start(); }
// ---------- the mirror: a live reflection while you are in the bathroom ----------
let mirrorR = null, body = null;
function inRoomOf(o, pad) { const side = sideOf(st.z), lx = side ? G.segLen - st.x : st.x, lz = side ? -st.z : st.z; const e = eff(o, TPL); return Math.abs(lx - e.p[0]) < e.s[0] / 2 + (pad || 0) && Math.abs(lz - e.p[2]) < e.s[2] / 2 + (pad || 0); }
function preRender() {
  const mo = TPL.objects.find(o => o.inter === 'mirror'), room = TPL.objects.find(o => o.id === 'bathFloor') || TPL.objects.find(o => o.tag === 'bath' && o.solid);
  const want = !!(mo && room && THREE.Reflector && inRoomOf(room, 0.1) && Math.abs(st.y) < 1.5);
  if (want && !mirrorR) { // sharp enough to see yourself; a cool, slightly dark silvering (0x7f7f7f = exactly as bright as the room)
    const e = eff(mo, TPL), k = Math.min(1.5, T.pr); mirrorR = new THREE.Reflector(new THREE.PlaneGeometry(e.s[0], e.s[1]), { textureWidth: Math.round(420 * k), textureHeight: Math.round(900 * k), color: 0x7a7e7e, clipBias: 0.003 }); mirrorR.getRenderTarget().stencilBuffer = true; mirrorR.matrixAutoUpdate = false; scene.add(mirrorR);   // stencil: gives it 24-bit depth
    const draw = mirrorR.onBeforeRender; mirrorR.onBeforeRender = function (r, sc, cam) { // your own body is drawn in the mirror only; the endless view and the still mirror behind this one are not needed in there
      const far = typeof FAR !== 'undefined' && FAR.mesh, fv = far && far.visible, still = singlesOf(TPL.objects.find(o => o.inter === 'mirror')); if (body) body.visible = true; if (far) far.visible = false; still.forEach(m => m.visible = false); handScale(1); draw.call(this, r, sc, cam); handScale(HAND.K); if (body) body.visible = false; if (far) far.visible = fv; still.forEach(m => m.visible = true); };
  }
  if (mirrorR) { mirrorR.visible = want; if (want) { const side = sideOf(st.z); mirrorR.matrix.multiplyMatrices(cellMatrix(0, 0, side), objMatrix(mo, TPL)).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.004)); mirrorR.matrixWorldNeedsUpdate = true; } }
  if (body) body.visible = false; if (want) selfPose(); heldPlace(); ragTick(); if (LOOSE.dirty) looseDraw(); pagesOffer(); slotGlow(performance.now());
}
// the body you see in the mirror: one more person made of the people's own shapes, standing or walking where you are.
// It is drawn only inside the mirror (see mirrorR.onBeforeRender). You wear the same smock as everybody.
const selfB = { p: null, e: null, key: '', ph: 0, lx: 0, lz: 0, kit: [], js: null };
function selfPose() {
  if (typeof npcKit !== 'function' || !NPC.parts || NPC.top >= NK.CAP) return; const me = typeof lookPerson === 'function' ? mpMe() : null, key = me ? me.look.join() + me.name : 'smock';   // as you chose to look in the lobby's mirror (what is worn over the smock stays there)
  if (!body || selfB.key !== key) {
    if (body) { scene.remove(body); selfB.kit.forEach(m => m.dispose && m.dispose()); }
    selfB.key = key; const p = selfB.p = { i: 0, key: 'you', name: 'You', h: 1.72, w: 1, skin: '#d9a98a', hair: '#3b2a1e', cloth: '#efede7', bed: 0, seed: seed >>> 0, side: 0, look: { fem: 0, hair: 'Short' } }; if (me && lookOpen(me.look)) { const q = lookPerson(me.look, { name: me.name, id: 'me' }); for (const k of ['h', 'skin', 'hair', 'cloth', 'seed', 'look']) p[k] = q[k]; p.wear = { cloth: q.cloth, sleeve: q.wear.sleeve }; }
    p.d = npcDims(p); selfB.js = newJS(); selfB.e = { p, cM: new THREE.Matrix4(), idx: NK.CAP - 1, t: -1, px: 0, pz: 0 };
    body = new THREE.Group(); body.visible = false; const c = new THREE.Color(); selfB.kit = npcKit(p).map(it => { const m = new THREE.InstancedMesh(it.q.geo, it.q.mat, 1); m.setColorAt(0, c.setRGB(it.r, it.g, it.b)); m.frustumCulled = false; m.raycast = () => {}; m.userData.k = it.k; body.add(m); return m; }); scene.add(body);
  }
  const d = Math.hypot(st.x - selfB.lx, st.z - selfB.lz), v = Math.min(1, Math.hypot(pl.vx, pl.vz) / 1.3); selfB.lx = st.x; selfB.lz = st.z; if (d < 1) selfB.ph += d * 4.1;
  walkJS(selfB.p.d, selfB.js, st.x, st.y, st.z, st.yaw, selfB.ph, NK.AMP * (st.fly ? 0 : v)); selfB.js.q[0].setFromAxisAngle(XAX, Math.max(-0.6, Math.min(0.6, st.pitch)));
  drawPerson(selfB.e, selfB.js, null); const at = selfB.e.idx; for (const m of selfB.kit) { NPC.parts[m.userData.k].getMatrixAt(at, _wm.M); m.setMatrixAt(0, _wm.M); m.instanceMatrix.needsUpdate = true; } hidePerson(at);
  body.scale.y = pl.crouch ? 0.65 : 1; body.position.y = pl.crouch ? st.y * 0.35 : 0;
}
// ---------- what can be done with the thing under the crosshair ----------
const INTER_LABEL = { read: 'Read', lie: 'Lie down', sit: 'Sit down', lean: 'Lean on the railing', blanket: 'Pull the blanket', pickup: 'Pick up', wear: 'Put on the smock', drink: 'Drink (hold)', kiosk: 'Order food or drink', shower: 'Shower on/off', sink: 'Tap on/off', toilet: 'Flush', mirror: 'Look in the mirror', light: 'Lights on/off', door: 'Open/close the door' };
// A list of [what it says, what it does, for: 'hand' = the thing in your right hand, 'put' = lay it down where you aim].
// What you carry never hides what you aim at: its own prompts come last
function actionsFor(r) {
  const A = []; aimActions(r, A); if (held) handActions(r, A); return A;
}
function handActions(r, A) {
  const book = held.kind === 'book'; if (r && r.surf) A.push(['Put it here', () => putHere(r.surf), 'put']);
  if (book) A.push(['Read it', readHeld, 'hand']); if (held.kind === 'food') A.push([held.drink ? 'Drink it' : 'Eat it', eatHeld, 'hand']);
  A.push(['Drop it', () => dropHeld(false), 'hand'], ['Throw it', () => dropHeld(true), 'hand']);
}
function pickThing(it) { if (handThing) dropHeld(false); setHeld(it); }   // one hand: what was in it goes down first
const bookPitch = () => SHELFQ(eff(SEGT.shelvesOf(TPL), TPL).s[0]).q;
// a book of yours that belongs on this shelf and whose empty place is under the crosshair, or not more than a metre away (a place is
// only 3.8 cm wide): the one aimed at exactly comes first, then the one in your hand, then the nearest
function belongsHere(r) {
  const c = r.cell, w = bookPitch(), rank = b => b.vol === r.slot ? -1 : held && b === held.book ? 0 : Math.abs(b.vol - r.slot);
  return CARRY.list.filter(b => b.df === c.fi && b.ds === c.si && b.side === c.side && b.shelf === r.shelf && Math.abs(b.vol - r.slot) * w <= 1 && slotState(c.si, c.fi, b.side, b.shelf, b.vol).gap).sort((a, b) => rank(a) - rank(b))[0] || null;
}
function shelfActions(r, A) {
  const c = r.cell, q = slotState(c.si, c.fi, c.side, r.shelf, r.slot), back = belongsHere(r), putBack = back && ['Put ' + bookNo(back) + ' back', () => putBookBack(back)], b = q.gap ? null : q.stray || bookAt(c.si, c.fi, c.side, r.shelf, r.slot);
  if (q.gap) {
    if (putBack) A.push(putBack); if (held && held.kind === 'book' && !(back && held.book === back && back.vol === r.slot) && !(q.who && !q.who.lying)) A.push(['Put it here on the shelf', () => putOnShelf(c.si, c.fi, c.side, r.shelf, r.slot)]);
  }
  const browse = ['Browse shelf ' + (r.shelf + 1), () => openShelf({ side: c.side, shelf: r.shelf, floor: numNear(st.floor, c.fi), seg: numNear(st.seg, c.si) }, r.slot)];
  if (!b) { A.push(browse); return; }
  const n = bookNo(b) + (q.stray ? ' of shelf ' + (b.shelf + 1) : ''); A.push(['Read ' + n, () => openBookAt(b, { page: 0 })], ['Take ' + n + ' with you', () => takeBook(q.stray ? bookAt(c.si, c.fi, c.side, r.shelf, r.slot) : b)], browse); if (putBack) A.push(putBack);
}
// on an empty shelf: where the last book is, as you would walk there
function lastBookFrom(c) {
  const b = edgeLastBook(), l = EDGE.em && EDGE.em.last, no = 'book ' + BM.fmtInt(b.vol + 1) + ' on shelf ' + (b.shelf + 1) + ' of the ' + sideName(b.side).toLowerCase(); if (!l) return 'No book here. The books of the library ran out before the shelves did.';
  const df = l[0] - edgeShift() - c.fi, ds = l[1] - c.si, n = (v, w) => BM.fmtInt(Math.abs(v)) + ' ' + w + (Math.abs(v) === 1 ? '' : 's'), way = [df ? n(df, 'floor') + (df > 0 ? ' up' : ' down') : '', ds ? n(ds, 'segment') + (ds > 0 === (st.z < 0) ? ' to the right' : ' to the left') + ', facing the shelves' : ''].filter(Boolean);
  return 'No book here. The last book of the library is ' + no + (way.length ? ', ' + way.join(' and ') + '.' : '.');
}
function aimActions(r, A) {
  if (!r) return;
  if (r.person) { A.push(['Greet ' + r.person.name, () => npcGreet(r.person)]); return; }
  if (r.item) {
    const it = r.item, e = r.entry;
    if (it.kind === 'book') { const b = it.left ? it.left : it.book; A.push(['Pick up ' + bookNo(b), () => it.left ? pickLeft(it.left) : pickUp(it, e)], ['Read ' + bookNo(b), () => openBookAt(it.left ? bookAt(b.si, b.fi, b.side, b.shelf, b.vol) : b, { page: leafPage(it.left ? { leaf: leftLeaf(b) } : b) })]); return; }
    A.push(['Pick up ' + (it.kind === 'food' ? 'the ' + it.name : 'it'), () => { e.items.splice(e.items.indexOf(it), 1); MOV.delete(it); changed(); pickThing(it); }]);
    if (it.kind === 'food') A.push([it.drink ? 'Drink it' : 'Eat it', () => { e.items.splice(e.items.indexOf(it), 1); MOV.delete(it); changed(); toast((it.drink ? 'You drink the ' : 'You eat the ') + it.name + '.'); }]);
    return;
  }
  if (r.books && r.empty) { A.push(['the books ran out before the shelves did', () => toast(lastBookFrom(r.cell), 5000)]); return; }
  if (r.books) { shelfActions(r, A); return; }
  const o = r.o; if (!o) return; const now = cellEntry(r.cell, false), s0 = objState(now, o) || {}, e = () => cellEntry(r.cell, true), s = () => objState(e(), o, true);   // s0: how it is; s(): the same, to change it
  switch (o.inter) {
    case 'read': A.push(o.tag === 'rules' && !BabelRuleBoard.now() ? ['Look at the board', () => toast(TAGMSG.rules())] : ['Read', () => readPanel(o)]); break;
    case 'lie': A.push(['Lie down', () => lieDown(r)], ['Sleep until dawn', () => { lieDown(r); sleepUntilDawn(); }]);
      if (st.smock) A.push(['Take off the smock and leave it here', takeOffSmock]); break;
    case 'sit': A.push(['Sit down', () => setPose({ kind: 'sit', back: { x: st.x, y: st.y, z: st.z } })]); break;
    case 'lean': A.push(['Lean on the railing', () => { setPose({ kind: 'lean', back: { x: st.x, y: st.y, z: st.z } }); st.pitch = -0.75; }], ['Sit with your legs over the edge', () => { setPose({ kind: 'sit', back: { x: st.x, y: st.y, z: st.z } }); st.z = (st.z < 0 ? -1 : 1) * (railZ() + 0.35); st.pitch = -0.6; }]); break;
    case 'blanket': A.push([s0.folded ? 'Pull the blanket over' : 'Pull the blanket back', () => { const q = s(); q.folded = !q.folded; changed(); }]); break;
    case 'pickup': A.push(['Pick up the ' + o.name.replace(/^Bed \d+ /, '').toLowerCase(), () => { const c = e(); s().hidden = true; changed(); pickThing({ kind: 'obj', oid: o.id, from: { floor: c.floor, seg: c.seg, side: c.side, r: c.r } }); }]); break;
    case 'wear': A.push(st.smock ? ['Take off your smock', takeOffSmock] : ['Put on the smock', () => { s().hidden = true; st.smock = { k: e().k, id: o.id }; changed(); $('sleeves').classList.remove('hidden'); toast('You put on the smock. It fits.'); }]); break;
    case 'drink': A.push(['Drink', () => startDrink(r)]); break;
    case 'kiosk': A.push(['Order food or drink', () => openKiosk(r)]); break;
    case 'shower': A.push([s0.water ? 'Turn the shower off' : 'Turn the shower on', () => { const q = s(); q.water = !q.water; changed(); waterSoundInit(); }]); break;
    case 'sink': A.push([s0.water ? 'Turn the tap off' : 'Turn the tap on', () => { const q = s(); q.water = !q.water; changed(); waterSoundInit(); }]); break;
    case 'toilet': A.push(['Flush', () => { flushSound(); toast('Flushed.'); }]); break;
    case 'mirror': A.push(['Look in the mirror', () => toast('You, in ' + lookSmock() + ' smock. You look tired.')]); break;
    case 'light': A.push(['Switch the lights ' + (now && now.lights[o.params.group] ? 'on' : 'off'), () => { const q = e(); q.lights[o.params.group] = !q.lights[o.params.group]; changed(); }]); break;
    case 'door': { const open = s0.open != null ? s0.open : !!o.params.open; A.push([open ? 'Close the door' : 'Open the door', () => { s().open = !open; changed(); }]); break; }
    default: { const f = TAGMSG[o.tag]; if (f) A.push(['Look', () => toast(f(), 4500)]); }
  }
}
function lieDown(r) {
  const o = r.o, e = eff(o, TPL), M = cellMatrix(r.cell.si, r.cell.fi, r.cell.side); const pil = new THREE.Vector3(e.p[0] + e.s[0] / 2 - 0.35, 0.95, e.p[2]).applyMatrix4(M);
  setPose({ kind: 'lie', x: pil.x, y: pil.y, z: pil.z, back: { x: st.x, y: st.y, z: st.z } }); st.pitch = 1.2;
}
function takeOffSmock() { const sm = st.smock; if (!sm) return; const e = CELLS.get(sm.k); if (e && e.o[sm.id]) { e.o[sm.id].hidden = false; } st.smock = null; $('sleeves').classList.add('hidden'); changed(); toast('You fold the smock and leave it on the bed.'); }
function readPanel(o) {
  const txt = o.tag === 'rules' ? BabelRuleBoard.words() : o.tag === 'clock' ? 'The clock says ' + clockStr(st.time) + '.\n' + dayStr(st.time) + '.' : o.tag === 'sign' ? dayStr(st.time) + '.' : o.tag === 'stairs' ? 'The stairs go up and down, to the same place on every floor.' : o.text || o.name;
  $('readText').textContent = txt; openSheet('readSheet');
}
// the kiosk: name any food or drink and it is there
let kioskAt = null;
const DRINKS = /coffee|tea|water|juice|milk|wine|beer|soda|cola|lemonade|cocoa|chocolate milk|drink|smoothie|espresso|latte|broth/i;
function openKiosk(r) { kioskAt = r; $('kName').value = ''; openSheet('kioskSheet'); setTimeout(() => $('kName').focus(), 50); }
function serveFood(name) {
  name = String(name || '').trim().slice(0, 40); if (!name || !kioskAt) return; const r = kioskAt; closeAll();
  const o = r.o, e = eff(o, TPL), M = cellMatrix(r.cell.si, r.cell.fi, r.cell.side), inWall = o.type === 'dispenser';
  const p = (inWall ? new THREE.Vector3((Math.random() - 0.5) * 0.16, 0.08 - e.s[1] / 2, 0).applyMatrix4(objMatrix(o, TPL)) : new THREE.Vector3(e.p[0] + (Math.random() - 0.5) * 0.4, e.p[1] + e.s[1] / 2 + 0.01, e.p[2])).applyMatrix4(M);
  const hue = (BM.hashRange(new Uint8Array([...name].map(c => c.charCodeAt(0) & 255)), 0, name.length, 1)[0] >>> 0) % 360;
  dropItem({ kind: 'food', name, drink: DRINKS.test(name), col: new THREE.Color().setHSL(hue / 360, 0.5, 0.55).getHex() }, p); toast('A ' + name.toLowerCase() + (inWall ? ' is in the dispenser.' : ' is on the counter.'));
}
$('kGo').onclick = () => serveFood($('kName').value);
$('kName').addEventListener('keydown', e => { if (e.key === 'Enter') serveFood($('kName').value); });
document.querySelectorAll('[data-food]').forEach(b => b.onclick = () => serveFood(b.dataset.food));
// the Use button / E: one action runs at once; several open a short list
function runAct(a) { a[1](); if (drinking) stopDrink(); }   // from a list nobody holds a button down: one good gulp
function interact() {
  if (LOB.on) { lobUse(lobHit()); return; } if (pose) { endPose(); return; } settleAnchor();
  const r = centerHit(); const A = actionsFor(r); recEvent('use', r ? (r.o ? r.o.id : r.person ? 'person' : 'item') : null);
  if (!A.length) { toast('Nothing here. Aim the dot at something.'); return; }
  if (A.length === 1) { A[0][1](); return; } offerActs(A, r);
}
function offerActs(A, r, title) { // several things to choose from: a short list
  $('actSheet').querySelector('h2').textContent = title || 'What to do'; const mine = A.findIndex(a => a[2]), row = (a, i) => `<button type="button" data-act="${i}" aria-label="${esc(a[0])}">${esc(shortAct(a[0], true))}<kbd>${i + 1}</kbd></button>`;
  $('actList').innerHTML = A.map((a, i) => (i === mine ? `<p class="act-h">In your hand: ${esc(heldName(held))}</p>` : '') + row(a, i)).join('');
  $('actList').querySelectorAll('[data-act]').forEach(b => b.onclick = () => { closeAll(); runAct(A[+b.dataset.act]); });
  pendingActs = A; shareOffer(r); openSheet('actSheet'); $('actList').scrollTop = 0;
}
let pendingActs = null;
function quickAct(i) { // the number keys, without opening the list
  if (LOB.on) { lobQuick(i); return; } if (pose) return; settleAnchor(); const A = actionsFor(centerHit()); if (A[i]) runAct(A[i]);
}
const hasKeys = () => !!(window.matchMedia && matchMedia('(hover:hover) and (pointer:fine)').matches);
function aimTitle(r) { // the first line of the label: what you aim at
  if (r.person) { const b = npcBookOf(r.person), e = b && NPC.list.find(e => e.p === r.person && e.bookOpen && e.state), l = e && npcLeft(e, b.id); return r.person.name + ', ' + (b && /^(reading|looking for)/.test(r.person.doing) ? 'reading ' + bookNo(b) + ' of shelf ' + (b.shelf + 1) + (e ? ', pages ' + (l + 1) + ' and ' + (l + 2) : '') : r.person.doing); }
  if (r.item) { const it = r.item; return it.kind === 'food' ? it.name : it.kind === 'book' ? it.left ? 'Book left by ' + it.left.p.name : cap1(bookNo(it.book)) + ', shelf ' + (it.book.shelf + 1) : 'Something'; }
  if (r.books) { if (r.empty) return 'Empty shelf'; const c = r.cell, q = slotState(c.si, c.fi, c.side, r.shelf, r.slot); return q.gap ? gapText(q, r.slot) : 'Shelf ' + (r.shelf + 1) + (q.stray ? ', place ' + BM.fmtInt(r.slot + 1) + ': a stray book' : ', book ' + BM.fmtInt(r.slot + 1)); }
  return r.o ? r.o.name : '';
}
function aimedBook(r) { // the book itself (its own place, also when it lies about or stands on a wrong shelf)
  if (r.item && r.item.kind === 'book') { const b = r.item.left; return b ? bookAt(b.si, b.fi, b.side, b.shelf, b.vol) : r.item.book; }
  if (r.books && !r.empty) { const c = r.cell, q = slotState(c.si, c.fi, c.side, r.shelf, r.slot); return q.gap ? null : q.stray || bookAt(c.si, c.fi, c.side, r.shelf, r.slot); } return null;
}
// Every book shows how its text begins and its number, by one rule for all. Blank stretches are closed up, so that the first letters written in it show
const HEADS = new Map(); let headAsk = null, aimKept = null;
function headOf(b, key) { // asked for once, when you first look at the book; null: not here yet
  if (HEADS.has(key)) return HEADS.get(key);
  if (!headAsk || performance.now() - headAsk > 3000) { // one at a time; another peek (the shelf panel) cancels ours without a word, so ask again later
    headAsk = performance.now();
    const done = t => { HEADS.set(key, BM.textStart(t, 60)); if (HEADS.size > 300) HEADS.delete(HEADS.keys().next().value); headAsk = null; };
    const peek = () => call('peek', { c: { side: b.side, shelf: b.shelf, floor: plain(b.floor), seg: plain(b.seg) }, vols: [b.vol], chars: BM.PAGE }, m => done(m.text)).catch(() => done(''));
    MyB.plantedAt(b).then(o => o ? FP.book(o.id, '').then(B => done(B.str.slice(0, BM.PAGE))) : peek()).catch(() => done(''));   // a book you put there by hand holds your text (mybooks.js)
  }
  return null;
}
// the aimed book, looked up again only when you look at another one
function aimedText(r) {
  const b = r.item ? r.item.book : null, q = r.books && !r.empty ? slotState(r.cell.si, r.cell.fi, r.cell.side, r.shelf, r.slot) : null;
  const all = r.item ? [r.item, r.item.left, b] : q ? [r.cell.fi, r.cell.si, r.cell.side, r.shelf, r.slot, q.gap, q.stray, st.floor, st.seg] : null; if (!all) return null;
  if (!aimKept || aimKept.all.length !== all.length || !all.every((x, i) => x === aimKept.all[i])) { const a = aimedBook(r); aimKept = { all, b: a, key: a && keyOf(a.floor, a.seg, a.side) + '|' + a.shelf + '|' + a.vol + '|' + layoutSig() }; }
  return aimKept.b ? aimKept : null;
}
// What can be done, in short words: the label and the list do not say the book's numbers again (screen readers get the whole words). [what it says, label, list]
const SHORT_ACTS = [[/^Read book /, 'Read'], [/^Take book .* with you$/, 'Take', 'Take with you'], [/^Browse shelf /, 'Browse', 'Browse this shelf'], [/^Pick up (book |the )/, 'Pick up'],
  [/^Put book .* back$/, 'Put back'], [/^Put it here on the shelf$/, 'Put here', 'Put it here on the shelf'], [/^Greet /, 'Greet']];
function shortAct(full, list) { const s = SHORT_ACTS.find(x => x[0].test(full)); return s ? list && s[2] || s[1] : full; }
// a book that lies there with its pages up says where it is open
function openAt(it) { const n = it && it.left, o = n ? n.c && n.c.K && n.c.lies === 'open' && n.c.fold : it && it.o && RAG.kind(it.o) === 'open' && it.leaf; return o ? esc('Open at page ' + 2 * o) + '\n' : ''; }
// the lines above what you can do (HTML). Of a book: how its text begins, shelf and book, number (the floor is on the sign at the top)
function aimHead(r) {
  const a = aimedText(r); if (!a) return esc(aimTitle(r)) + '\n';
  const t = headOf(a.b, a.key), gap = t === '' ? '' : `<span class="tx">${t == null ? '\u2026' : esc(t)}</span>\n`, stray = r.books && slotState(r.cell.si, r.cell.fi, r.cell.side, r.shelf, r.slot).stray;
  return gap + esc('Shelf ' + (a.b.shelf + 1) + ' \u00b7 Book ' + BM.fmtInt(a.b.vol + 1) + (stray ? ' \u00b7 stray' : '')) + '\n<span class="no">' + esc('No. ' + bookNumText(a.b)) + '</span>\n' + (r.item && r.item.left ? esc('Left by ' + r.item.left.p.name) + '\n' : '') + openAt(r.item);
}
// The label of a book, or of a place on a shelf: those lines, then what can be done, in one row. For every room that has books
// (the lobby calls it with { item: { kind: 'book', book } }). A: [what it says, what it does] each, may be empty
function bookLabel(r, A) { return (aimHead(r) + actsHTML(A, true)).replace(/\n$/, ''); }
function actsHTML(A, row) {
  if (!A.length) return ''; const key = hasKeys(), n = Math.min(4, A.length), more = A.length > n ? ' +' + (A.length - n) : '';
  const words = A.slice(0, n).map((a, i) => { const w = (key ? (i + 1) + ' ' : '') + shortAct(a[0]); return row ? w.replace(/ /g, '\u00a0') : w; }).join(row ? '\u00a0\u00b7 ' : '\n');
  return `<span class="acts" data-full="${esc(A.slice(0, n).map(a => a[0]).join(', ') + more)}">${esc(words) + more}</span>`;
}
// The mouse pointer, while it is free (not looking about): on a book, the label is that book's and stands by the pointer
const HOVER = { x: 0, y: 0, on: false };
(function hover() {
  const gl = $('gl'), move = e => { HOVER.on = e.pointerType === 'mouse'; HOVER.x = e.clientX; HOVER.y = e.clientY; };
  gl.addEventListener('pointermove', move); gl.addEventListener('pointerdown', move); gl.addEventListener('pointerleave', () => { HOVER.on = false; });
})();
function aimPut(el, html) { if (el._html === html) return; el.innerHTML = el._html = html; const a = el.querySelector('.acts'); el.setAttribute('role', 'group'); el.setAttribute('aria-label', a ? el.textContent.slice(0, -a.textContent.length) + a.dataset.full : el.textContent); }
function aimShow() { // play.js calls this a few times a second
  const el = $('aim'); let hov = null;
  if (HOVER.on && !input.mouseLook && !pose) { const h = centerHit({ x: HOVER.x / innerWidth * 2 - 1, y: 1 - HOVER.y / innerHeight * 2 }); if (h && aimedBook(h)) hov = h; }
  aim = centerHit(); const html = hov ? bookLabel(hov, []) : aimLabel(aim);
  aimPut(el, html); el.classList.toggle('hidden', !html); el.classList.toggle('hov', !!hov); $('cross').classList.toggle('hot', !hov && !!html);
  const r = hov || aim; NOTES.thing = html && !pose ? noteThing(r) : null; NOTES.x = hov ? HOVER.x : null; NOTES.y = HOVER.y; NOTES.picture = false; NOTES.of = hov || !r ? '' : r.o ? r.o.id : 'x'; notesLook(''); notesLay();   // where it stands: notes.js
}
// what stands under the crosshair: the thing, then what you can do with it (up to four lines). What is in your hand has its own buttons
function aimLabel(r) {
  if (pose) return 'Get up'; if (!r) return '';   // HTML
  const A = actionsFor(r).filter(a => a[2] !== 'hand'); if (!A.length) return ''; const own = !A[0][2], book = r.books && !r.empty || r.item && r.item.kind === 'book';
  if (own && book) return bookLabel(r, A);   // also an empty place: its row is Put back, Browse
  return (own ? aimHead(r) : '') + actsHTML(A, false);
}
