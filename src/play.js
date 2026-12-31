// =====================================================================
// input: phone joystick + swipe look + buttons; desktop pointer-lock mouse look + keys. Interact with the centre crosshair.
// =====================================================================
const input = { mx: 0, my: 0, joyId: null, joyX: 0, joyY: 0, lookId: null, lx: 0, ly: 0, restId: null, keys: new Set(), mouseLook: false, gyro: false };
const gl = $('gl');
const lookK = () => 0.0038 * (T.sens || 1) / LENS.k;   // zoomed in, the same swipe moves the picture by the same number of pixels
// ---------- zoom: looking through a glass (the button, Z, the mouse wheel, two fingers) ----------
// It is camera.zoom, so camera.fov stays the field of view of the settings. z: where it goes, k: where it is now (what you hold sinks out of the picture: heldPlace, carry.js)
const LENS = { z: 1, k: 1, from: 1, t: 1, max: 8, held: 0, timer: 0 };
function lensTo(z, now, raw) { // now: at once, without gliding; raw: two fingers hold it, every value counts
  z = Math.max(1, Math.min(LENS.max, z)); if (z < 1.08 && !raw) z = 1; if (z === LENS.z && (!now || LENS.k === z)) return; LENS.z = z; LENS.from = LENS.k; LENS.t = now ? 1 : 0; if (now) lensSet(z);
  $('zStep').textContent = z > 1 ? +z.toFixed(1) + 'x' : ''; $('bZoom').classList.toggle('on', z > 1); $('bZoom').setAttribute('aria-label', z > 1 ? 'Zoom in, now ' + $('zStep').textContent : 'Zoom in');
}
function lensSet(k) { LENS.k = k; if (camera && camera.zoom !== k) { camera.zoom = k; camera.updateProjectionMatrix(); } }
function lensStep() { lensTo([2, 4, 8].find(v => v > LENS.z * 1.08) || 1); }                 // 1x, 2x, 4x, 8x, 1x
function lensTick(dt) { if (LENS.t >= 1) return; LENS.t = Math.min(1, LENS.t + dt / 0.25); const u = LENS.t * LENS.t * (3 - 2 * LENS.t); lensSet(LENS.t < 1 ? LENS.from * Math.pow(LENS.z / LENS.from, u) : LENS.z); }
gl.addEventListener('pointerdown', e => {
  if (ed.on) return;
  hideHint(); audioWake();
  if (e.pointerType === 'mouse') { // desktop: one click starts mouse look (pointer lock); Esc leaves
    if (!input.mouseLook) startMouseLook();
    return;
  }
  gl.setPointerCapture && gl.setPointerCapture(e.pointerId);
  const now = performance.now(), f = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: now, left: e.clientX < window.innerWidth * 0.45 }, has = [...FINGERS.values()].filter(o => o.id === input.joyId || o.id === input.lookId || o.id === input.restId); FINGERS.set(f.id, f);
  if (PAIR && PAIR.pinch) return;                       // a third finger while two hold the zoom
  const o = has.length === 1 ? has[0] : has.length === 2 && !f.left ? FINGERS.get(input.lookId) : null, still = o && Math.hypot(o.x - o.x0, o.y - o.y0) < (now - o.t < 200 ? 8 : 3);      // o: the finger that could belong to this one, if it does not walk or look yet (3 px of the stick is no step)
  if (o && (!f.left && !o.left || still && (now - o.t < 200 || o.id === input.joyId || o.id === input.restId))) { for (const q of [o, f]) { q.x0 = q.x; q.y0 = q.y; } PAIR = { a: o, b: f, t: now, d: Math.hypot(f.x - o.x, f.y - o.y), one: !f.left && !o.left, rest: o.id === input.restId, late: 0 }; if (o.id === input.joyId) input.mx = input.my = 0; return; }
  fingerRole(f);
});
// ---------- fingers on the view ----------
// The left thumb walks, the right one looks. Two fingers that come down together (or beside a left thumb that only rests) can be that, or a pinch: what they do in their first
// millimetres decides, once a picture, when both have been heard (pairTick): apart from each other or towards each other in one line is a pinch, anything else walks and looks. A left thumb that
// walks already is never half of a pinch, so walking and looking stay as they are. Both on the right half are a pinch at any time: nothing else is done with two there
const FINGERS = new Map(); let PAIR = null;
function fingerRole(f) { // from here on this finger walks or looks
  if (f.left && input.joyId == null) { input.joyId = f.id; input.joyX = f.x0; input.joyY = f.y0; input.mx = input.my = 0; const j = $('joy'); j.style.left = f.x0 + 'px'; j.style.top = f.y0 + 'px'; j.classList.remove('hidden'); $('knob').style.transform = ''; }
  else if (input.lookId == null) { input.lookId = f.id; input.lx = f.x; input.ly = f.y; }
}
function joyMove(f) { let dx = f.x - input.joyX, dy = f.y - input.joyY; const L = Math.hypot(dx, dy), R = 50; if (L > R) { dx *= R / L; dy *= R / L; } input.mx = dx / R; input.my = dy / R; $('knob').style.transform = `translate(${dx}px,${dy}px)`; }
function joyOff() { input.joyId = null; input.mx = input.my = 0; $('joy').classList.add('hidden'); }
function fingersOff() { FINGERS.clear(); PAIR = null; input.lookId = input.restId = null; joyOff(); }
function pairTick() { // before every picture
  const P = PAIR; if (!P) return; if (sheetOpen() || ed.on) { PAIR = null; return; } const { a, b } = P;
  if (!P.pinch) {
    const ux = (b.x0 - a.x0) / (P.d || 1), uy = (b.y0 - a.y0) / (P.d || 1), ax = a.x - a.x0, ay = a.y - a.y0, bx = b.x - b.x0, by = b.y - b.y0, pa = -(ax * ux + ay * uy), pb = bx * ux + by * uy, la = Math.hypot(ax, ay), lb = Math.hypot(bx, by), most = Math.max(la, lb), d = Math.hypot(b.x - a.x, b.y - a.y) - P.d;      // pa, pb: how far each has gone away from the other
    const line = (la < 3 || Math.abs(pa) > 0.7 * la) && (lb < 3 || Math.abs(pb) > 0.7 * lb), both = pa * pb > 0 && Math.min(la, lb) > 0.2 * most, wide = P.d > 220 && d > 0;      // line: each goes along the line between them; wide: two thumbs that far apart that go on apart are not a pinch
    const near = P.d < 150 && ax * bx + ay * by <= 0 && (most < 30 || Math.abs(d) >= 10);     // a hand's fingers, near each other and not going the same way: a pinch may also turn
    if (Math.abs(d) >= 10 && (P.one || near && !P.late || line && P.rest && !P.late || line && !wide && both && (!P.late || Math.min(la, lb) >= 8))) { pinchOn(P); return; }
    if (P.late) { if (performance.now() - P.late > 300) PAIR = null; return; }                 // already walking and looking, but only just: it can still turn out to be a pinch
    if (P.one || near && most >= 3 && Math.min(la, lb) >= 2 || most < (line && !wide ? performance.now() - P.t < 250 ? 14 : 8 : 6)) return;
    for (const f of [a, b]) if (f.id !== input.joyId && f.id !== input.lookId) fingerRole(f); for (const f of [a, b]) if (f.id === input.joyId) joyMove(f); else if (f.id === input.lookId) { look((f.x - f.x0) * 1.15, (f.y - f.y0) * 1.15); input.lx = f.x; input.ly = f.y; } P.late = performance.now(); return;
  }
  // the zoom follows the fingers, and what was between them stays between them
  const d = Math.max(40, Math.hypot(b.x - a.x, b.y - a.y)); lensTo(LENS.k * d / P.d, true, true); P.d = d; pinchAim(lobEyes(), P.dir, (a.x + b.x) / 2, (a.y + b.y) / 2);
}
function pinchOn(P) { const { a, b } = P; P.pinch = true; P.d = Math.max(40, Math.hypot(b.x - a.x, b.y - a.y)); for (const f of [a, b]) { if (f.id === input.joyId) joyOff(); if (f.id === input.lookId) input.lookId = null; if (f.id === input.restId) input.restId = null; } P.dir = pinchDir(lobEyes(), (a.x + b.x) / 2, (a.y + b.y) / 2); lensTo(LENS.k, true, true); recEvent('pinch'); }
function pinchRay(x, y) { const F = gl.clientHeight / 2 / Math.tan((LOB.on ? T.fov : camera ? camera.fov : T.fov) * Math.PI / 360) * LENS.k, u = (x - gl.clientWidth / 2) / F, v = -(y - gl.clientHeight / 2) / F, l = Math.hypot(u, v, 1); return [u / l, v / l, -1 / l]; }      // a place of the screen as a direction from the eye
function pinchDir(s, x, y) { const [u, v, w] = pinchRay(x, y), c = Math.cos(s.pitch), n = Math.sin(s.pitch), Y = v * c - w * n, Z = v * n + w * c, cy = Math.cos(s.yaw), sy = Math.sin(s.yaw); return [u * cy + Z * sy, Y, -u * sy + Z * cy]; }
function pinchAim(s, D, x, y) { // turn the eyes so that the direction D of the world is at (x, y)
  const [u, v, w] = pinchRay(x, y), r = Math.hypot(v, w), q = D[1] / r; if (Math.abs(q) < 1) s.pitch = Math.max(-1.5, Math.min(1.5, Math.atan2(-w, v) - Math.acos(q)));
  const Z = v * Math.sin(s.pitch) + w * Math.cos(s.pitch), t = Math.atan2(D[0], D[2]) - Math.atan2(u, Z); s.yaw += Math.atan2(Math.sin(t - s.yaw), Math.cos(t - s.yaw));
}
gl.addEventListener('pointermove', e => {
  if (ed.on) return;
  if (e.pointerType === 'mouse') { if (input.mouseLook) look(e.movementX || 0, e.movementY || 0); return; }
  const f = FINGERS.get(e.pointerId); if (!f) return; f.x = e.clientX; f.y = e.clientY; if (PAIR && !PAIR.late && (f === PAIR.a || f === PAIR.b)) return;      // pairTick
  if (f.id === input.joyId) joyMove(f);
  else if (f.id === input.lookId) { look((f.x - input.lx) * 1.15, (f.y - input.ly) * 1.15); input.lx = f.x; input.ly = f.y; }
  else if (f.id === input.restId && Math.hypot(f.x - f.x0, f.y - f.y0) > 12) { input.restId = null; if (input.lookId == null) { input.lookId = f.id; input.lx = f.x; input.ly = f.y; } }
});
function look(dx, dy) { const s = lobEyes(); s.yaw -= dx * lookK(); s.pitch = Math.max(-1.5, Math.min(1.5, s.pitch - dy * lookK())); }
function endPointer(e) {
  if (ed.on) return;
  if (PAIR && !PAIR.pinch) pairTick(); const f = FINGERS.get(e.pointerId); FINGERS.delete(e.pointerId); const P = PAIR;
  if (P && f && (f === P.a || f === P.b)) { const o = f === P.a ? P.b : P.a; PAIR = null;
    if (P.pinch) { o.x0 = o.x; o.y0 = o.y; input.restId = o.id; if (LENS.z < 1.2) lensTo(1); return; }      // the finger that stays goes on looking once it moves again
    if (!P.late && o.id !== input.joyId && o.id !== input.lookId) { if (f.id === input.joyId) joyOff(); if (f.id === input.lookId) input.lookId = null; fingerRole(o); if (o.id === input.joyId) joyMove(o); return; }
    if (!P.late && o.id === input.lookId) { input.lx = o.x; input.ly = o.y; } }
  if (e.pointerId === input.joyId) joyOff(); if (e.pointerId === input.lookId) input.lookId = null; if (e.pointerId === input.restId) input.restId = null;
}
gl.addEventListener('pointerup', endPointer); gl.addEventListener('pointercancel', endPointer);
gl.addEventListener('wheel', e => { if (ed.on || sheetOpen()) return; e.preventDefault(); lensTo(LENS.z * (e.deltaY < 0 ? 1.25 : 0.8)); }, { passive: false });
gl.addEventListener('touchend', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
function startMouseLook() {
  input.mouseLook = true; $('cross').classList.add('on');
  try { const p = gl.requestPointerLock && gl.requestPointerLock(); if (p && p.catch) p.catch(() => mouseSaid('Mouse look on (the frame blocked pointer lock). Move the mouse to look. Esc to stop.', 3500)); } catch (err) { }
  mouseSaid('Mouse look on. Esc to stop.', 1800);
}
let mouseTold = false; function mouseSaid(msg, ms) { if (!mouseTold) toast(msg, ms); mouseTold = true; }   // once a visit
function stopMouseLook() { input.mouseLook = false; $('cross').classList.remove('on'); try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { } }
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && input.mouseLook && input.lockedOnce) stopMouseLook(); if (document.pointerLockElement) input.lockedOnce = true; });
window.addEventListener('keydown', e => {
  if (e.target.matches && e.target.matches('input,textarea,select')) return;
  const k = e.key.toLowerCase(); input.keys.add(k);
  if (k === ' ' || k === 'arrowup' || k === 'arrowdown') e.preventDefault();
  if (ed.on) return;
  if (k === ' ' && !e.repeat) { if (canGrab()) grabRail(); else pl.jumpQ = true; }
  if ((k === 'control' || k === 'c') && !e.repeat) setCrouch(!pl.crouch);
  if (k === 'shift') pl.sprint = true;
  if (k === 'e' && !e.repeat) { if (canGrab()) grabRail(); else interact(); }
  if (k === 'q' && !e.repeat) dropHeld(false);
  if (k === 't' && !e.repeat) { if (LOB.on) sayOpen(); else dropHeld(true); }
  if (/^[1-9]$/.test(k) && !e.repeat) { if (navStack[navStack.length - 1] === 'actSheet') { const a = pendingActs && pendingActs[+k - 1]; if (a) { closeAll(); runAct(a); } } else if (!sheetOpen()) quickAct(+k - 1); }   // the numbers in the label and in the list
  if (k === 'b' && !e.repeat && CARRY.list.length && !sheetOpen()) $('hBooks').click();
  if (k === 'g' && !e.repeat) grabRail();
  if (k === 'z' && !e.repeat && !e.ctrlKey && !e.metaKey && !sheetOpen()) lensStep();
  if (k === 'r' && !e.repeat && pl.falling) wakeInBed();
  /*@dev*/ if (k === 'f9' || (k === 'p' && devOn)) { capture(); e.preventDefault(); } /*@/dev*/
  if (k === 'escape') { if (input.mouseLook) { stopMouseLook(); return; } if (navStack.length) { goBack(); return; } /*@dev*/ if (devOn) openSheet('dev'); /*@/dev*/ }
});
window.addEventListener('keyup', e => { const k = e.key.toLowerCase(); input.keys.delete(k); if (k === 'e') stopDrink(); if (k === 'shift' && !T.sprintToggle) pl.sprint = false; });
let hintGone = false;
setTimeout(() => hideHint(), 9000);
function hideHint() { if (hintGone) return; hintGone = true; setTimeout(() => $('hint').style.opacity = 0, 2500); }
// phone buttons
$('bJump').addEventListener('pointerdown', e => { e.preventDefault(); audioWake(); if (canGrab()) grabRail(); else pl.jumpQ = true; });
$('bCrouch').onclick = () => setCrouch(!pl.crouch);
$('bSprint').onclick = () => { pl.sprint = !pl.sprint; $('bSprint').classList.toggle('on', pl.sprint); };
// zoom: a tap is one step, holding it goes straight back to 1x
$('bZoom').addEventListener('pointerdown', () => { hideHint(); LENS.held = false; clearTimeout(LENS.timer); LENS.timer = setTimeout(() => { LENS.held = true; lensTo(1); }, 480); });
['pointerup', 'pointercancel', 'pointerleave'].forEach(n => $('bZoom').addEventListener(n, () => clearTimeout(LENS.timer))); $('bZoom').addEventListener('contextmenu', e => e.preventDefault());
$('bZoom').onclick = () => { if (LENS.held) LENS.held = false; else lensStep(); };
$('bUse').onclick = () => { interact(); if (drinking) stopDrink(); };   // the finger is already off the button
$('bUse').addEventListener('pointerup', () => stopDrink()); $('bUse').addEventListener('pointerleave', () => stopDrink());
$('bGrab').onclick = () => grabRail();
$('bWake').onclick = () => wakeInBed();
// optional gyro look (often blocked inside the app's frame)
function setGyro(on) {
  input.gyro = on; T.gyro = on; LS.set('tweaks', T); let got = false, last = null;
  if (!on) { window.removeEventListener('deviceorientation', input.gyroFn || (() => {})); return; }
  input.gyroFn = e => { if (e.alpha == null) return; got = true; if (last) { let da = e.alpha - last.a; if (da > 180) da -= 360; if (da < -180) da += 360; const s = lobEyes(); s.yaw += da * Math.PI / 180 / LENS.k; s.pitch = Math.max(-1.5, Math.min(1.5, s.pitch + (e.beta - last.b) * Math.PI / 180 / LENS.k)); } last = { a: e.alpha, b: e.beta }; };
  try { if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) DeviceOrientationEvent.requestPermission().catch(() => {}); } catch (e) { }
  window.addEventListener('deviceorientation', input.gyroFn);
  setTimeout(() => { if (input.gyro && !got) toast('No motion data: this frame blocks the motion sensor. Swipe to look instead.', 4000); }, 1500);
}

// ---------- the centre crosshair: what you look at, and E / Use ----------
let aim = null, aimT = 0;
function centerHit(at) { // at: a point of the picture (-1..1) instead of the middle: the mouse pointer (interact.js)
  if (!scene3 || !lib) return null;
  const pc = poseCamera();
  camera.position.set(pc ? pc.x : st.x, pc ? pc.y : st.y + pl.eye, pc ? pc.z : st.z); camera.rotation.set(st.pitch, st.yaw, 0); camera.updateMatrixWorld();
  raycaster.setFromCamera(new THREE.Vector2(at ? at.x : 0, at ? at.y : 0), camera); raycaster.far = 4.5;
  const targets = (overlay ? overlay.children : []).concat(npcPickables());
  const hits = rayLib(raycaster).concat(raycaster.intersectObjects(targets, true)).sort((a, b) => a.distance - b.distance).filter(h => !h.object.isSprite && !(h.object.isInstancedMesh && h.object.userData.single && isHiddenInst(h.object, h.instanceId)));
  const h = hits[0], bk = bookUnder(raycaster); raycaster.far = Infinity;
  if (bk && (!h || bk.d < h.distance + 0.01)) return { item: bk.item, entry: bk.entry, surf: bk.surf, point: new THREE.Vector3(bk.surf.x, bk.surf.y, bk.surf.z), d: bk.d };   // a loose book: yours, or one that somebody left
  if (!h) return null;
  const point = h.point.clone().addScaledVector(fwd(), -0.12);
  if (h.object.userData.item) return { item: h.object.userData.item, entry: overlayEntryOf(h.object), point, d: h.distance };
  if (h.object.userData.npc) { const p = npcFromHit(h); return p ? { person: p, point, d: h.distance } : null; }
  if (h.object.userData.cell) { const c = h.object.userData.cell, cell = lib.userData.cells[cellIndex(c.si, c.fi, c.side)], o = h.object.userData.obj; return cell ? { o, cell, point, d: h.distance, surf: surfOf(h, o) } : null; }
  const cell = (h.object.userData.cells || lib.userData.cells)[h.instanceId]; if (!cell) return null;
  const local = h.point.clone().applyMatrix4(cell.M.clone().invert());
  let o = h.object.userData.obj;
  if (!o && h.object.userData.items) { const it = h.object.userData.items.find(i => local.x >= i.box[0] - 0.03 && local.x <= i.box[3] + 0.03 && local.y >= i.box[1] - 0.03 && local.y <= i.box[4] + 0.03 && local.z >= i.box[2] - 0.03 && local.z <= i.box[5] + 0.03); o = it && it.o; }
  if (!o) return { point, d: h.distance, surf: surfOf(h, null) };
  const r = { o, cell, local, point, d: h.distance, surf: surfOf(h, o) };
  if (o.type === 'shelves') { // the books or the shelf boards: work out which book. The spines stand behind the boards: follow the line of sight to them
    const Mi = objMatrix(o, TPL).invert(), p = local.clone().applyMatrix4(Mi), e = eff(o, TPL), dir = fwd().transformDirection(cell.M.clone().invert()).transformDirection(Mi), back = (e.s[2] / 2 - SPINE_D - p.z) / dir.z; r.surf = null;
    if (dir.z < -0.05 && back > 0) p.addScaledVector(dir, back);
    const n = G.layout.shelves, pitch = o.params.pitch || 0.457;
    r.slot = slotAt(p.x + e.s[0] / 2, e.s[0]);
    r.shelf = Math.max(0, Math.min(n - 1, Math.floor((n * pitch / 2 - p.y) / pitch)));
    r.books = true;
    if (!edgeBookExists(cell.fi, cell.si, cell.side, r.shelf, r.slot)) r.empty = true;   // the last segment: past the last book
  }
  return r;
}
const SPINE_D = 0.074;   // how far behind the front of the shelf the spines stand (look.js, LK.SHELF)
// a level place where a book or a plate stays where you put it (not the railing, a basin or a fountain), or null
function surfOf(h, o) { if (!h.face || (o && ['lean', 'drink', 'sink', 'toilet', 'shower'].includes(o.inter))) return null; const n = h.face.normal; let y = n.y; if (!h.object.isInstancedMesh) y = n.clone().transformDirection(h.object.matrixWorld).y; return y > 0.6 ? { x: h.point.x, y: h.point.y, z: h.point.z } : null; }
// the crosshair reaches 4.5 m: test only the instances of the cells around the player (own gallery), not all of them
const _rm = typeof THREE !== 'undefined' ? new THREE.Mesh() : null, _rM = typeof THREE !== 'undefined' ? new THREE.Matrix4() : null;
const _rR = _rM && new THREE.Ray(), _rI = _rM && new THREE.Matrix4(), _rB = _rM && new THREE.Box3(), _rP = _rM && new THREE.Vector3();
function rayLib(rc) {
  const out = [], side = sideOf(camera.position.z), tmp = [];
  for (const m of lib.children) {
    if (!m.isInstancedMesh) { if (!m.userData.far) rc.intersectObject(m, false, out); continue; }
    const list = m.userData.cells || lib.userData.cells;
    for (let i = 0; i < list.length; i++) {
      const c = list[i]; if (c.side !== side || Math.abs(c.si) > 1 || Math.abs(c.fi) > 1) continue;
      m.getMatrixAt(i, _rM); const e = _rM.elements; if (e[0] === 0 && e[1] === 0 && e[2] === 0) continue;   // hidden instance
      _rm.geometry = m.geometry; _rm.material = m.material; _rm.matrixWorld.copy(_rM); tmp.length = 0;
      const its = m.userData.items, g = m.geometry; if (its && its[0].n && !g.index) { // a batch of many things: only the triangles of those whose box the ray meets
        _rR.copy(rc.ray).applyMatrix4(_rI.copy(_rM).invert()); let at = 0; for (const t of its) { const b = t.box; _rB.min.set(b[0] - 0.01, b[1] - 0.01, b[2] - 0.01); _rB.max.set(b[3] + 0.01, b[4] + 0.01, b[5] + 0.01); const p = _rR.intersectBox(_rB, _rP); if (p && p.distanceTo(_rR.origin) < rc.far + 0.02 || _rB.containsPoint(_rR.origin)) { g.setDrawRange(at, t.n); _rm.raycast(rc, tmp); } at += t.n; } g.setDrawRange(0, Infinity);
      } else _rm.raycast(rc, tmp); for (const h of tmp) { h.instanceId = i; h.object = m; out.push(h); }
    }
  }
  return out;
}
function isHiddenInst(m, i) { return hiddenInst.some(x => x[0] === m && x[1] === i); }
function overlayEntryOf(obj) { let x = obj; while (x && !x.userData.entry) x = x.parent; return x ? x.userData.entry : null; }
const TAGMSG = { clock: () => 'The clock says ' + clockStr(st.time) + '. ' + dayStr(st.time) + '.', sign: () => dayStr(st.time) + '.', rules: () => BabelRuleBoard.words() || 'The board is empty.', kiosk: () => 'Food kiosk. Think of any food and it appears.', fountain: () => 'A drinking fountain. The water is cold.', bed: () => 'A neatly made bed: mattress, fitted sheet, pillow, blanket and a folded smock.', bath: () => 'The bathroom: shower, sink, toilet, and a full-length mirror opposite the sink.', stairs: () => 'The stairwell. Up and down to the same place on every floor.', door: () => 'The bedroom: seven beds along the right-hand wall.' };

// =====================================================================
// loop: fixed time step
// =====================================================================
const STEP = 1 / 60; let acc = 0, lastT = performance.now(), fpsN = 0, fpsT = 0, fps = 0, recT = 0;
// The game goes in steps of a sixtieth of a second, whatever the screen does: a jump is the same at 20 and at 120 pictures a second. The eye glides from the last step but one to the
// last, so that a picture that comes with none, one or three new steps does not tremble. a: where the eye was before the last step, b: after it (moved since by something else: no gliding)
const EYES = { a: [0, 0, 0], b: [0, 0, 0] }, eyeNow = o => { o[0] = st.x; o[1] = st.y + pl.eye; o[2] = st.z; };
function gameStep(dt) { eyeNow(EYES.a); update(dt); eyeNow(EYES.b); /*@dev*/ if (pl.railShow && devOn) jumpNote(); if (window.__step) window.__step(); /*@/dev*/ }
function eyeGlide(p) {
  const { a, b } = EYES, L = G.segLen, H = G.floorH, u = 1 - Math.min(1, acc / STEP); if (b[0] !== st.x || b[1] !== st.y + pl.eye || b[2] !== st.z) return;
  let dx = a[0] - b[0], dy = a[1] - b[1]; const dz = a[2] - b[2]; dx -= L * Math.round(dx / L); dy -= H * Math.round(dy / H);      // the anchor went on to the next segment or floor
  if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) < 0.8) { p.x += dx * u; p.y += dy * u; p.z += dz * u; }
}
/*@dev*/ const eyeAt = () => { const p = { x: st.x, y: st.y + pl.eye, z: st.z }; eyeGlide(p); return p; }; /*@/dev*/
function update(dt) {
  BabelTime.tick(dt);
  checkDawn(); npcBooks(false);
  if (sheetOpen() || ed.on) return;
  let mx = input.mx, my = input.my;
  const K = input.keys; if (K.has('w') || K.has('arrowup')) my = -1; if (K.has('s') || K.has('arrowdown')) my = 1; if (K.has('a')) mx = -1; if (K.has('d')) mx = 1;
  if (K.has('arrowleft')) st.yaw += 1.8 * dt / LENS.k; if (K.has('arrowright')) st.yaw -= 1.8 * dt / LENS.k;
  const mag = Math.min(1, Math.hypot(mx, my));
  if (pose) { if (mag > 0.35) endPose(); else { stepItems(dt); npcTick(dt); return; } }
  stepItems(dt); npcTick(dt);
  if (st.fly) {
    const sp = T.speed * 6 * dt, fx = -Math.sin(st.yaw), fz = -Math.cos(st.yaw), rx = Math.cos(st.yaw), rz = -Math.sin(st.yaw);
    st.x += (fx * -my + rx * mx) * sp; st.z += (fz * -my + rz * mx) * sp; st.y += Math.sin(st.pitch) * -my * sp;
    if (K.has(' ')) st.y += sp; if (K.has('c') || K.has('control')) st.y -= sp;
  } else if (FF.on) ffStep(dt);
  else physicsStep(dt, mag < 0.06 ? 0 : mx, mag < 0.06 ? 0 : my);
  // recycle: the player stays in the anchor segment and floor; the anchor moves instead
  // (at the end of a corridor there is no next segment to step into: the stairwell that sticks out there still belongs to the last one)
  const next = d => st.fly || edgeAt(0, d) !== 0;
  while (st.x >= G.segLen && next(1)) { st.x -= G.segLen; stepPlace(0, 1); }
  while (st.x < 0 && next(-1)) { st.x += G.segLen; stepPlace(0, -1); }
  const H = G.floorH; let n = 0;
  while (st.y >= H - 0.4 && n++ < 50) { st.y -= H; stepFloor(1); }
  while (st.y < -0.6 && n++ < 50) { st.y += H; stepFloor(-1); }
  fallFlush(dt);
}
// Falling passes a floor every few frames. Moving the anchor is cheap for the library (it repeats) but re-placing the
// people, glows and overlays and re-adding huge floor numbers is not, so during a fall the anchor only moves in
// batches: in between, the people, glows and overlays are shifted to stay put in the world (no rebuild).
const fallQ = { shift: 0, base: null, t: 0, off: 0 };
function fallMeshes() { const a = []; /* people: npcRender adds fallQ.off to its own shift */ if (glow.mesh) a.push(glow.mesh, glow.pts); if (overlay) a.push(overlay); return a; }
function setFallOffset(y) { fallQ.off = y; for (const m of fallMeshes()) { m.position.y = y; m.updateMatrix(); m.matrixWorldNeedsUpdate = true; } }
function stepFloor(d) {
  if (!pl.falling || st.fly || ed.on) { stepPlace(d, 0); return; }
  if (!fallQ.shift) { fallQ.base = st.floor; fallQ.t = 0; }
  fallQ.shift += d; setFallOffset(-fallQ.shift * G.floorH);
}
// before anything that needs to know the exact floor: let the anchor catch up with a fall
function settleAnchor() { if (!fallQ.shift) return; const k = fallQ.shift; fallQ.shift = 0; fallQ.t = 0; setFallOffset(0); stepPlace(k, 0); }
function fallFlush(dt) {
  if (!fallQ.shift) return;
  if (st.floor !== fallQ.base) { fallQ.shift = 0; setFallOffset(0); return; }   // a teleport or wake replaced the place
  fallQ.t += dt;
  // small floor numbers: catch up every 2 floors (people and glows of the floors ahead appear in time).
  // huge floor numbers (up to a million digits): a catch-up re-reads the whole number many times (people, lamps,
  // the HUD), a long stall on a phone, so it waits until the fall ends; meanwhile the floors ahead show no people
  const huge = !BM.isSmall(st.floor);
  if (pl.falling && ((huge && Math.abs(fallQ.shift) < 100000) || (Math.abs(fallQ.shift) < 2 && fallQ.t < 0.3))) { updateFallHud(); return; }
  const k = fallQ.shift; fallQ.shift = 0; fallQ.t = 0; setFallOffset(0); stepPlace(k, 0);
}
function fallFloorText() { return BM.isSmall(st.floor) ? numShort(BM.S(BM.sNum(st.floor) + fallQ.shift)) : numShort(st.floor); }
let fallHudLast = '';
function updateFallHud() { if (!BM.isSmall(st.floor)) return; const t = fallFloorText(); if (t === fallHudLast) return; fallHudLast = t; const el = $('wLine'); if (el && el.firstElementChild) el.firstElementChild.textContent = t; }
// the loop rests while the front page is up (front.js)
let looping = false;
// He stands waiting for the lobby, which is not made yet (lobGo): the library's picture stays as it is and nothing moves, so that all the time goes to the lobby. A screen turned meanwhile is drawn once
let doorTurned = false; window.addEventListener('resize', () => { doorTurned = true; });
function doorHolds() { if (!LOB.opening || LOB.built) { doorTurned = false; return false; } if (doorTurned) { doorTurned = false; return false; } acc = 0; return true; }      // (no size is asked for here: that would make the browser lay the page out in every frame)
function startLoop() { if (looping) return; looping = true; lastT = performance.now(); acc = 0; requestAnimationFrame(frame); }
function frame(now) {
  if (FP.on) { looping = false; return; }
  requestAnimationFrame(frame); if (SPEED.run) return; const f0 = performance.now(); if (PAIR) pairTick();
  let dt = (now - lastT) / 1000; lastT = now; if (dt > 0.25) dt = 0.25; if (LOB.on) { lobFrame(now, dt); shotTick(now); SPEED.js += (performance.now() - f0 - SPEED.js) * 0.1; return; }
  if (doorHolds()) return;
  acc += dt; while (acc >= STEP) { gameStep(STEP); acc -= STEP; }
  fpsN++; fpsT += dt; if (fpsT >= 0.5) { fps = fpsN / fpsT; fpsN = 0; fpsT = 0; updateHud(false); speedShow(); }
  /*@dev*/
  if (rec.on && now - recT > 250) { recT = now; rec.frames.push({ t: Math.round(now - rec.t0), x: +st.x.toFixed(2), y: +st.y.toFixed(2), z: +st.z.toFixed(2), yaw: +st.yaw.toFixed(3), pitch: +st.pitch.toFixed(3), df: st.recipe.df, ds: st.recipe.ds }); }
  if (replay) replayStep(now);
  if (pl.railShow || JT.c) jumpDraw();
  /*@/dev*/
  if (scene3) { updateDynamicTex(); pulseGlows(now); edgeTick(); edgeBadge(); }
  fallFx(dt); ffTick(dt); frTick(now); lensTick(dt); lkAutoTick(dt); startWatch(); safeTick(dt); if (typeof immFrame === 'function') immFrame(dt, now);   // immersive mode: the ledger, the watch, the book in your hands (immersive.js)
  if (now - aimT > 150 && scene3 && !LATER.names.includes('aim') && !sheetOpen() && !ed.on && !FF.on) { aimT = now; aimShow(); }
  if (!sheetCovers() || mnBare()) { if (sheetOpen() && !ed.on) renderBehind(now); else if (!goodRests(now)) { render(); goodDrawn(now); shotTick(now); } }
  SPEED.js += (performance.now() - f0 - SPEED.js) * 0.1;
}
// Behind a half-open panel (shelf, note, kiosk) the view may use about a fifth of the graphics chip's time. At full rate a
// heavy picture held up the panel itself: the first words on the spines came many seconds late. A fence tells when the
// last picture was really finished; then it rests four times as long as that picture took (at least 66 ms).
const behind = { at: 0, cost: 16, sync: null, gl: null };
function renderBehind(now) {
  const gl = renderer && renderer.getContext();
  if (behind.gl !== gl) { behind.gl = gl; behind.sync = null; }   // a new graphics context: the old fence means nothing
  if (behind.sync) {
    const done = gl.getSyncParameter(behind.sync, gl.SYNC_STATUS) === gl.SIGNALED; if (!done && now - behind.at < 5000) return;
    gl.deleteSync(behind.sync); behind.sync = null; behind.cost = Math.max(1, now - behind.at);
  }
  if (now - behind.at < Math.max(66, Math.min(3000, behind.cost * 5))) return;
  behind.at = now; render(); if (gl && gl.fenceSync && !gl.isContextLost()) { behind.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); }
}
// dev free camera: say when it is outside the library
let edgeBadgeOn = false;
function edgeBadge() {
  /*@dev*/
  const on = !!st.fly && edgeOutside(); if (on === edgeBadgeOn) return; edgeBadgeOn = on;
  let b = $('outsideLib'); if (!b) { b = document.createElement('div'); b.id = 'outsideLib'; b.textContent = 'Outside the library'; b.className = 'enamel'; b.style.cssText = 'position:fixed;left:50%;top:84px;transform:translateX(-50%);color:#ffc9a8;padding:6px 14px;font-size:14px;z-index:30;pointer-events:none'; document.body.appendChild(b); }
  b.classList.toggle('hidden', !on);
  /*@/dev*/
}
// falling: wind, speed lines, wider view; Grab near a railing; Wake in a bed (the novella's rule)
let audio = null;
function audioWake() {
  if (audio || !T.sound) return;
  try {
    const A = new (window.AudioContext || window.webkitAudioContext)(), len = A.sampleRate * 2, buf = A.createBuffer(1, len, A.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = A.createBufferSource(); src.buffer = buf; src.loop = true; const f = A.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 0.6;
    const bus = soundGraph(A), g = A.createGain(); g.gain.value = 0; src.connect(f); f.connect(g); g.connect(bus.wind); src.start(); audio = { A, g, f, bus };
  } catch (e) { audio = { failed: true }; }
}
// speed lines: faint vertical streaks in the world around you (one small draw call). The old full-screen CSS stripes
// forced a full repaint every frame on phones and looked like vertical lines stuck on the screen.
const streak = { mesh: null, n: 70, seed: [], t: 0 };
if (window.BabelWorld) Object.assign(window.BabelWorld, { streak, fallQ: () => fallQ });
function streaks(dt, k) {
  if (!scene3) return;
  if (!streak.mesh) {
    const r = BM.mulberry(77); for (let i = 0; i < streak.n; i++) { const a = r() * Math.PI * 2, d = 1.5 + r() * 9; streak.seed.push([Math.cos(a) * d, Math.sin(a) * d, r() * 40]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(streak.n * 6), 3));
    streak.mesh = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    streak.mesh.frustumCulled = false; streak.mesh.raycast = () => {}; scene.add(streak.mesh);
  }
  streak.mesh.visible = k > 0.01; if (!streak.mesh.visible) return;
  const v = -pl.vy; streak.t += dt * v; const P = streak.mesh.geometry.attributes.position, len = Math.min(6, v * 0.09), cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
  for (let i = 0; i < streak.n; i++) { const s = streak.seed[i], y = ((s[2] + streak.t) % 40 + 40) % 40 - 20; P.setXYZ(i * 2, cx + s[0], cy + y, cz + s[1]); P.setXYZ(i * 2 + 1, cx + s[0], cy + y - len, cz + s[1]); }
  P.needsUpdate = true; streak.mesh.material.opacity = k * 0.5;
}
let fallNowLast = '';
function fallFx(dt) {
  const sp = pl.falling ? Math.min(1, -pl.vy / PH.TERM) : 0;
  const w = $('wind'); if (w && w.style.display !== 'none') w.style.display = 'none';
  streaks(dt, T.speedLines && pl.fallT > 1 ? Math.min(1, pl.fallT - 1) * sp * 0.3 : 0);
  const fallUi = pl.falling && !sheetOpen();
  document.body.classList.toggle('falling', fallUi);
  $('bGrab').classList.toggle('hidden', !fallUi); $('bGrab').textContent = canGrab() ? 'Grab the railing' + (hasKeys() ? ' (G)' : '') : 'Too far to grab'; $('bGrab').disabled = !canGrab(); $('bWake').classList.toggle('hidden', !fallUi);
  $('fallInfo').classList.toggle('hidden', !fallUi);
  if (fallUi) { const t = 'Falling ' + Math.round(-pl.vy) + ' m/s · ' + Math.round(pl.fallT) + ' s'; if (t !== fallNowLast) $('fallNow').textContent = fallNowLast = t; }      // under it the time to the bottom: fall-fast.js, etaTick
  if (camera) { const want = T.fov + sp * 18; if (Math.abs(camera.fov - want) > 0.05) { camera.fov += (want - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix(); } }
  if (audio && audio.g && !FF.on) { soundRamp(audio.g, T.sound ? sp * sp * SND_WIND : 0); audio.f.frequency.value = 300 + sp * 900; }   // the speed squared: it comes up gently
}

// =====================================================================
// HUD and numbers
// =====================================================================
// readable numbers: plain with separators when short, else scientific with the exact digit count; tap for every digit
function numParts(s) {
  const i = BM.sInfo(s);
  if (i.small || i.digits <= 15) { const v = i.small ? Number(i.str) : null; if (v != null) return { plain: true, text: v.toLocaleString('en-US').replace('-', '\u2212') }; }
  const m = i.lead[0] + '.' + i.lead.slice(1, 6), e = BM.fmtInt(i.digits - 1);
  return { plain: false, sign: i.neg ? '\u2212' : '', m, e, digits: i.digits, text: (i.neg ? '\u2212' : '') + m + ' \u00d7 10^' + e };
}
function numText(s) { const p = numParts(s); return p.plain ? p.text : '\u2248 ' + p.text + ' (' + BM.fmtInt(p.digits) + ' digits)'; }
function numShort(s) { const p = numParts(s); return p.plain ? p.text : '\u2248' + p.sign + p.m + '\u00d710^' + p.e; }
function numHTML(s, label, cls) { const p = numParts(s); const inner = p.plain ? esc(p.text) : `\u2248 ${p.sign}${p.m} \u00d7 10<sup>${p.e}</sup> <span class="small">(${BM.fmtInt(p.digits)} digits)</span>`; return `<button type="button" class="num-btn ${cls || ''}" data-full="${esc(label)}">${inner}</button>`; }
const numRefs = new Map(); let numSeq = 0;
function numLink(s, label) { const k = 'n' + (++numSeq); numRefs.set(k, { s, label }); if (numRefs.size > 400) numRefs.delete(numRefs.keys().next().value); return numHTML(s, k); }
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-full]'); if (!b) return; const r = numRefs.get(b.dataset.full); if (r) openFullNumber(r.s, r.label); });
function fmtPlace(floor, seg) { return 'Floor ' + numShort(floor) + ' · Segment ' + numShort(seg); }
function placeHTML(floor, seg) { return 'Floor ' + numLink(floor, 'Floor') + ' · Segment ' + numLink(seg, 'Segment'); }
let lastHudKey = '';
function updateHud(force) {
  if (LOB.on) { lastHudKey = ''; lobHud(); return; }
  const side = sideOf(st.z);
  const key = numShort(st.floor) + '|' + numShort(st.seg) + '|' + side;
  if (force || key !== lastHudKey) { lastHudKey = key; $('wLine').innerHTML = hudPlace(st.floor, st.seg); $('wSide').textContent = sideName(side); }
  $('wClock').textContent = clockStr(st.time); $('wDay').textContent = dayStr(st.time);
  $('stairs').classList.toggle('hidden', !inStairwell() || !!pose || sheetOpen() || ed.on || st.fly);
  /*@dev*/
  if (railMark || pl.railShow) railMarks(devOn && devHud && pl.railShow);
  if (devOn && devHud) {
    const info = renderer ? renderer.info.render : { calls: 0, triangles: 0 };
    const w = st.lastWhy;
    $('devhud').textContent = `fps ${fps.toFixed(0)}  calls ${info.calls}  tris ${info.triangles}\npos x ${st.x.toFixed(2)} y ${st.y.toFixed(2)} z ${st.z.toFixed(2)} yaw ${st.yaw.toFixed(2)}\nfloor ${numShort(st.floor)}  seg ${numShort(st.seg)}\nedges ${EDGE.info ? 'known' : 'asking'} here ${edgeAt(0, 0)} far F ${EDGE.far ? EDGE.far.fLo + '..' + EDGE.far.fHi : '-'} S ${EDGE.far ? EDGE.far.sLo + '..' + EDGE.far.sHi : '-'}\nground ${pl.ground} vy ${pl.vy.toFixed(1)} crouch ${pl.crouch} sprint ${pl.sprint} ${st.fly ? 'FLY' : ''}\nfeet ${Math.round(st.y * 100)} cm  rail top ${Math.round(((RL.find(r => r[3] > 0 && r[3] < G.floorH) || [])[3] || 0) * 100)} cm${pl.rail ? '  ON RAIL' : ''}\n${pl.railShow ? railNote() : ''}${FINGERS.size ? 'fingers ' + FINGERS.size + (input.joyId != null ? ' walk' : '') + (input.lookId != null ? ' look' : '') + (PAIR ? PAIR.pinch ? ' pinch ' + LENS.k.toFixed(2) + 'x' : PAIR.late ? '' : ' not yet clear' : '') + '\n' : ''}layout ${layoutSig()}  tpl objs ${TPL.objects.length}  boxes ${COL.boxes.length}  glows ${glow.placed.length}\npeople drawn ${NPC.count || 0} (near ${NPC.list.filter(e => e.near).length})  changed segments ${CELLS.size}  held ${held ? held.kind : '-'}  books ${CARRY.list.length} carried, ${LOOSE.n} lying, ${GAPS.list.length} gaps\n` + (NPC.why ? NPC.list.filter(e => e.si === 0 && e.fi === 0).slice(0, 5).map(e => '  ' + e.p.name + ': ' + (e.state ? e.state.act + ' (' + e.state.pose + ')' : '')).join('\n') + '\n' : '') + `seed ${seed}  v${VERSION}  last job ${st.lastMs.toFixed(0)} ms\n` +
      (w ? `book A: ${w.alen} digits, top [${w.ahi.join(',')}] low [${w.alo.join(',')}]\nr=${w.r} Q ${w.qlen}d floor code ${w.flen}d seg code ${w.slen}d` : 'book A: none open');
  }
  /*@/dev*/
}
/*@dev*/
// the "Rail walk" scene: two lines on the edges of where you can stand, and how far you are from them
let railMark = null;
const railHere = () => RL.find(r => r[3] > 0 && r[3] < G.floorH && Math.abs(Math.abs(st.z) - Math.abs(r[2])) < 2 && r[2] * st.z > 0);
function railMarks(on) {
  const r = on && railHere();
  if (!railMark) {
    if (!r) return; const p = []; for (const s of [-1, 1]) p.push(-200, 0, s * RAIL.HALF, 264, 0, s * RAIL.HALF);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    railMark = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x00c853, depthTest: false, fog: false })); railMark.renderOrder = 9; railMark.frustumCulled = false; scene.add(railMark);
  }
  railMark.visible = !!r; if (r) railMark.position.set(0, r[3] + 0.005, r[2]);
}
function railNote() {
  const r = railHere(); if (!r) return ''; const d = (Math.abs(st.z) - Math.abs(r[2])) * 100, w = RAIL.HALF * 100;
  return `edges ${-w}..+${w} cm (+ walkway side)\nyou ${d >= 0 ? '+' : ''}${d.toFixed(1)}  ${Math.abs(d) <= w ? (w - Math.abs(d)).toFixed(1) + ' cm to the nearer edge' : 'off it'}\n`;
}
// ... and the last three seconds as curves (they stop while you stand still): the height of the feet (brass, with the rail's top) and the place across the rail (white, the grey band is where it holds you), one dot a step.
// Under them the last flight: how high, how long, and the largest change from one step to the next, of the height and of the place
const JT = { h: new Float32Array(180), d: new Float32Array(180), n: 0, rest: 0, air: null, last: null, c: null };
function jumpNote() {
  const r = railHere() || RL[0]; if (!r) return; const y = st.y, d = Math.abs(st.z) - Math.abs(r[2]), was = (JT.n + 179) % 180; JT.rest = pl.ground && JT.n && Math.abs(y - JT.h[was]) + Math.abs(d - JT.d[was]) < 1e-3 ? JT.rest + 1 : 0; if (JT.rest > 30) return; const i = JT.n++ % 180, j = (i + 179) % 180, dy = JT.n > 1 ? Math.abs(y - JT.h[j]) : 0, dd = JT.n > 1 ? Math.abs(d - JT.d[j]) : 0; JT.h[i] = y; JT.d[i] = d;
  if (!pl.ground && !JT.air && pl.vy > 1) JT.air = { from: JT.h[j], top: y, n: 0, dy: 0, dd: 0 }; const A = JT.air; if (!A) return;
  A.n++; A.top = Math.max(A.top, y); if (dy < 1) A.dy = Math.max(A.dy, dy); if (dd < 1) A.dd = Math.max(A.dd, dd); if (pl.ground || A.n > 240) { JT.last = Object.assign(A, { on: pl.rail ? 'on the rail' : 'beside it', at: d }); JT.air = null; }
}
function jumpDraw() {
  const on = devOn && devHud && pl.railShow && !sheetOpen(); if (!JT.c) { if (!on) return; const c = JT.c = document.createElement('canvas'); c.id = 'jumpCurve'; c.width = 360; c.height = 220; c.style.cssText = 'position:fixed;left:8px;top:calc(var(--st,0px) + 150px);width:180px;height:110px;background:rgba(20,16,10,.8);pointer-events:none;z-index:20'; document.body.appendChild(c); }
  JT.c.classList.toggle('hidden', !on); if (!on) return; const c = JT.c.getContext('2d'), r = railHere() || RL[0], X = i => i * 2, Y = h => 160 - h * 100, D = d => 80 + d * 100; c.clearRect(0, 0, 360, 220);
  c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(0, D(-RAIL.HALF), 360, RAIL.HALF * 200); c.fillStyle = 'rgba(216,178,95,.6)'; if (r) c.fillRect(0, Y(((r[3] % G.floorH) + G.floorH) % G.floorH), 360, 1);
  for (let k = 0; k < 180; k++) { const i = (JT.n + k) % 180; if (JT.n < 180 && i >= JT.n) continue; c.fillStyle = '#fff'; c.fillRect(X(k), D(JT.d[i]) - 1, 2, 2); c.fillStyle = '#e9c46a'; c.fillRect(X(k), Y(JT.h[i]) - 1, 2, 2); }
  c.font = '17px sans-serif'; const L = JT.last; c.fillStyle = '#f4ecdb'; if (L) { c.fillText('up ' + (L.top - L.from).toFixed(2) + ' m, ' + (L.n / 60).toFixed(2) + ' s, ' + L.on + ' at ' + (L.at * 100).toFixed(0) + ' cm', 6, 186); c.fillText('largest step: height ' + (L.dy * 100).toFixed(1) + ', place ' + (L.dd * 100).toFixed(1) + ' cm', 6, 208); } else c.fillText('Jump: the curve is drawn here', 6, 186);
}
/*@/dev*/
function stairsJump(dir) { // phone shortcut inside the stairwell: the same spot one floor up or down
  const fade = $('fade'); fade.style.opacity = 1; recEvent('stairs', dir);
  setTimeout(() => { stepPlace(dir, 0); st.y = Math.max(st.y, 0.02); pl.vy = 0; toast((dir > 0 ? 'Up to floor ' : 'Down to floor ') + numShort(st.floor), 1400); fade.style.opacity = 0; }, 220);
}
$('bUp').onclick = () => stairsJump(1); $('bDown').onclick = () => stairsJump(-1);

// ---------- every digit of a huge number (virtual list: only the rows on screen are in the page) ----------
const fullNum = { str: '', rowLen: 50, rowH: 20 };
function openFullNumber(s, label) {
  const i = BM.sInfo(s); return openDigits(label || 'Number', BM.fmtInt(i.digits) + ' digits' + (i.neg ? ', negative' : ''), BM.isSmall(s) ? null : part => mapCall('decimal', { s: plain(s) }, m => part(m.progress)).then(r => r.str), String(label || 'number').toLowerCase(), BM.isSmall(s) ? String(BM.sNum(s)) : '');
}
let digitsJob = 0;
async function openDigits(label, info, job, file, str) { // job(progress) -> the digits; it runs in a worker of its own, so books can still be opened meanwhile
  openSheet('numSheet'); $('numTitle').textContent = label; $('numInfo').textContent = info; fullNum.file = file; const me = ++digitsJob;
  fullNum.str = str || ''; $('numRows').innerHTML = ''; $('numSpacer').style.height = '0px'; $('numBox').scrollTop = 0; $('numSave').disabled = $('numCopy').disabled = !!job;
  if (!job) { drawFullNum(); return; }
  const bar = $('numProg'); bar.classList.remove('hidden'); bar.value = 0; const t0 = performance.now();
  try { const r = await job(f => { if (me === digitsJob && performance.now() - t0 > 300) bar.value = f; }); if (me !== digitsJob) return; fullNum.str = r; $('numSave').disabled = $('numCopy').disabled = false; $('numInfo').textContent = BM.fmtInt(r.replace('-', '').length) + ' digits' + (r[0] === '-' ? ', negative' : ''); }
  catch (e) { if (me !== digitsJob) return; $('numInfo').textContent = 'Could not write out the digits: ' + e.message; }
  bar.classList.add('hidden'); drawFullNum();
}
function drawFullNum() {
  const box = $('numBox'), str = fullNum.str.replace('-', ''), rows = Math.ceil(str.length / fullNum.rowLen);
  $('numSpacer').style.height = rows * fullNum.rowH + 'px';
  const first = Math.max(0, Math.floor(box.scrollTop / fullNum.rowH) - 5), last = Math.min(rows, first + Math.ceil(box.clientHeight / fullNum.rowH) + 10);
  let h = ''; for (let r = first; r < last; r++) { const seg = str.slice(r * fullNum.rowLen, (r + 1) * fullNum.rowLen).replace(/(.{10})/g, '$1 '); h += `<div style="top:${r * fullNum.rowH}px"><span>${BM.fmtInt(r * fullNum.rowLen + 1)}</span>${seg}</div>`; }
  $('numRows').innerHTML = (fullNum.str[0] === '-' ? '<div style="top:-18px">\u2212 (negative)</div>' : '') + h;
}
$('numBox').addEventListener('scroll', () => requestAnimationFrame(drawFullNum));
$('numJump').onchange = () => { const d = Math.max(1, +$('numJump').value || 1); $('numBox').scrollTop = Math.floor((d - 1) / fullNum.rowLen) * fullNum.rowH; drawFullNum(); };
$('numSave').onclick = () => { const u = URL.createObjectURL(new Blob([fullNum.str], { type: 'text/plain' })), a = document.createElement('a'); a.href = u; a.download = 'babel-' + (fullNum.file || 'number') + '.txt'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); toast('Saving ' + a.download); };
$('numCopy').onclick = () => copyText(fullNum.str, 'All ' + BM.fmtInt(fullNum.str.replace('-', '').length) + ' digits');

// =====================================================================
// panels with a back stack (Back button, Esc, and the phone/browser back gesture)
// =====================================================================
const navStack = [];
function sheetOpen() { return !!document.querySelector('.sheet:not(.hidden)'); }
function sheetCovers() { return !!document.querySelector('.sheet:not(.hidden):not(.half)'); }
function openSheet(id) {
  lensTo(1, true);   // a panel opens: back to the plain view
  const top = navStack[navStack.length - 1];
  if (top === id) { $(id).classList.remove('hidden'); return; }
  if (top && !$(id).classList.contains('over')) $(top).classList.add('hidden');   // a small sheet lies over the panel that opened it
  const i = navStack.indexOf(id); if (i >= 0) navStack.splice(i, 1);
  navStack.push(id); $(id).classList.remove('hidden'); recEvent('open', id);
  if (navStack.length === 1) { try { history.pushState({ babel: 1 }, ''); } catch (e) { } }
  if (input.mouseLook) stopMouseLook();
  updateHud(false); syncBack(); mnShown(id);
}
function hideSheet(id) { $(id).classList.add('hidden'); if (id === 'shelf') call('stopPeek', {}).catch(() => {}); if (id === 'reader') { wdShut(); WD.page = false; skClose(); if (RV.on) flowWhere(); flowForget(); st.book = null; saveSoon(); frontAfterRead(); } }
function goBack() {
  if (navStack[navStack.length - 1] === 'reader' && (wdShut() || skBackKey())) return true;   // the card of a word goes first, then a search in the open book
  if (navStack[navStack.length - 1] === 'guide' && gdUpOne()) return true;   // the guide: one of its pages up (guide.js)
  const id = navStack.pop(); if (!id) return false; hideSheet(id);
  const prev = navStack[navStack.length - 1]; if (prev) $(prev).classList.remove('hidden');
  updateHud(false); syncBack(); if (prev === 'map') requestAnimationFrame(drawMapAny); if (prev) mnShown(prev, true); return true;
}
function closeSheet(id) { // close one panel (and everything above it)
  const i = navStack.indexOf(id);
  if (i < 0) { hideSheet(id); return; }
  while (navStack.length > i) hideSheet(navStack.pop());
  const prev = navStack[navStack.length - 1]; if (prev) $(prev).classList.remove('hidden'); updateHud(false); syncBack(); if (prev) mnShown(prev, true);
}
function closeAll() { while (navStack.length) hideSheet(navStack.pop()); updateHud(false); }
function syncBack() { document.querySelectorAll('[data-back]').forEach(b => b.classList.toggle('hidden', navStack.length < 2)); }
window.addEventListener('popstate', () => { if (navStack.length) { goBack(); if (navStack.length) { try { history.pushState({ babel: 1 }, ''); } catch (e) { } } } });
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => closeAll());
document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => goBack());
