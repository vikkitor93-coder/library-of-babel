// =====================================================================
// Immersive mode (immersive.js): no labels in the air. The book you look at slides a finger's width out of its shelf; a tap takes it in
// your hands, open at a plate inside its front board (how it begins, shelf and book, its number). Swipe to read, down to put it back,
// up to keep it. And the time is on a pocket watch: it floats up when you fall, with your speed, and its crown makes the fall faster.
// =====================================================================

// ---------- the book you look at: a finger's width out of the shelf ----------
const PEEK = { set: null, key: '', k: 0, t: 0, b: null, q: null, pos: null };
const _pv = typeof THREE !== 'undefined' ? { q: new THREE.Quaternion(), m: new THREE.Matrix4(), x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3() } : {};
function shelfPose(b, side, out) { // a book standing in its place: centre (anchor frame) and how it is turned (spine to the walkway, head up)
  const p = bookPoint(side, b.shelf, b.vol, b.ds || 0, b.df || 0), s = side ? -1 : 1, depth = 0.044 + GEO.BOOK.W / 2;
  _pv.m.makeBasis(_pv.x.set(0, 0, -s), _pv.y.set(s, 0, 0), _pv.z.set(0, -1, 0)); out.q.setFromRotationMatrix(_pv.m); out.p.set(p.x, p.y, p.z - s * depth); out.n.set(0, 0, s); return out;
}
function peekTarget() {
  const r = aim; if (!r || !r.books || r.empty || r.d > 3.2) return null; const c = r.cell, q = slotState(c.si, c.fi, c.side, r.shelf, r.slot); if (q.gap || q.stray) return null;
  return { si: c.si, fi: c.fi, side: c.side, shelf: r.shelf, vol: r.slot, ds: c.si, df: c.fi, key: c.si + '|' + c.fi + '|' + c.side + '|' + r.shelf + '|' + r.slot + '|' + st.recipe.df + '|' + st.recipe.ds };
}
function peekFrame(dt) {
  const ok = IMM.on && !LEDG.want && !BK.want && BK.open === 0 && !sheetOpen() && !FP.on && !pl.falling && !pose && !fallQ.shift && scene3, t = ok ? peekTarget() : null, calm = ledCalm();
  if (t && t.key !== PEEK.key) { if (PEEK.k > 0.02 && !calm) { PEEK.k = Math.max(0, PEEK.k - dt / 0.12); } else { PEEK.key = t.key; PEEK.b = t; PEEK.t = 0; PEEK.k = 0; } }
  else if (t) { PEEK.t += dt; if (PEEK.t > 0.18) PEEK.k = calm ? 1 : Math.min(1, PEEK.k + dt / 0.2); }
  else { PEEK.k = calm ? 0 : Math.max(0, PEEK.k - dt / 0.15); if (!PEEK.k) PEEK.key = ''; }
  const show = PEEK.k > 0.04 && PEEK.b; if (!PEEK.set && !show) return;
  if (!PEEK.set) { PEEK.set = bookSet(1); PEEK.set.g.renderOrder = 1; scene.add(PEEK.set.g); PEEK.pose = { p: new THREE.Vector3(), q: new THREE.Quaternion(), n: new THREE.Vector3() }; }
  if (!show) { if (PEEK.on) { PEEK.set.show(0); PEEK.on = false; PEEK.last = ''; } return; }
  const out = 0.004 + 0.018 * ledSmooth(PEEK.k), k = PEEK.key + '|' + out.toFixed(4); if (PEEK.on && PEEK.last === k) return; PEEK.last = k;   // a finger's width; written only when it moves (a still picture stays kept)
  const P = shelfPose(PEEK.b, PEEK.b.side, PEEK.pose); setBook(PEEK.set, 0, P.p.x + P.n.x * out, P.p.y, P.p.z + P.n.z * out, P.q); PEEK.set.show(1); PEEK.on = true;
}
function peekOff() { PEEK.k = 0; PEEK.key = ''; PEEK.last = ''; if (PEEK.set) { PEEK.set.show(0); PEEK.on = false; } }

// ---------- the book in your hands ----------
function bookTake(r) { // a tap (or E) on a book in its shelf: off the shelf, into your hands, open at the plate
  if (!IMM.on || !r || !r.books || r.empty || !scene3) return false; const c = r.cell, q = slotState(c.si, c.fi, c.side, r.shelf, r.slot); if (q.gap) return false;
  const b0 = bookAt(c.si, c.fi, c.side, r.shelf, r.slot), from = bookFrom(b0); if (!takeBook(b0)) return true;
  const b = CARRY.list[CARRY.list.length - 1]; bookShow(b, from, true); peekOff(); return true;
}
function bookFromCarry(b) { ledClose(true); bookShow(b, null, false); }
function bookFrom(b) { // where it stands, in the camera's frame (to fly from the shelf into your hands)
  bookBuild(); camera.updateMatrixWorld(); const P = shelfPose(b, b.side, { p: new THREE.Vector3(), q: new THREE.Quaternion(), n: new THREE.Vector3() }), o = BK.rig.o;
  // the closed rig: spine at x = 0, its round back to -x, the boards across z. Turn it so that its back faces the walkway and its head is up
  const R = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, b.side ? 1 : -1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(b.side ? -1 : 1, 0, 0)));
  const ctr = P.p.clone().addScaledVector(P.n, PEEK.key ? 0.02 : 0), org = ctr.sub(new THREE.Vector3(o.W / 2, 0, o.T).applyQuaternion(R));   // the shut rig's middle is at (W / 2, 0, T)
  const M = new THREE.Matrix4().compose(org, R, new THREE.Vector3(1, 1, 1)).premultiply(camera.matrixWorldInverse), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); M.decompose(p, q, s);
  return { p: p.multiplyScalar(LEDG.K), q };
}
function bookShow(b, from, fresh) {
  if (LEDG.want) ledClose(true); ledFar(); bookBuild(); watchHide(); BK.c = b; BK.from = from; BK.fresh = fresh; BK.want = 1; BK.open = 0; BK.back = false; BK.head = null; BK.text = null; bookRedraw();
  immInputOff(); lensTo(1, true); if (input.mouseLook) { if (document.pointerLockElement) IMM.unlock = true; stopMouseLook(); } $('ledTouch').classList.add('on'); immHintGone();
  const key = keyOf(b.floor, b.seg, b.side) + '|' + b.shelf + '|' + b.vol + '|' + layoutSig(); BK.key = key; BK.head = b.head != null ? b.head : null;
  if (!bookNumNow(b)) bookNum(b).then(() => bookRedraw()).catch(() => { });
  call('open', { c: { side: b.side, shelf: b.shelf, vol: b.vol, floor: plain(b.floor), seg: plain(b.seg) } }).then(r => { if (BK.c === b) { BK.text = BM.textOf(r.content, 0, BM.PAGE); BK.text2 = BM.textOf(r.content, BM.PAGE, BM.PAGE * 2); if (BK.head == null) BK.head = BM.textStart(BK.text, 60); bookRedraw(); } }).catch(() => { });
  recEvent('book', b.vol);
}
function bookRedraw() { if (BK.rig) BK.rig.pool.forEach(c => { c.page = -1; }); }
function bookDown(now, back) { // back: into its place on the shelf (it flies there); else it stays with you, in your hand
  if (!BK.want && !BK.open) return; const b = BK.c; BK.want = 0; BK.back = !!back && !!BK.from;
  BK.putBack = back && b ? b : null; if (!BK.back && BK.putBack) { putBookBack(b); BK.putBack = null; } if (!LEDG.want) $('ledTouch').classList.remove('on');
  if (now || ledCalm()) { BK.open = 0; BK.back = false; if (BK.putBack) { putBookBack(BK.putBack); BK.putBack = null; } if (BK.rig) { BK.rig.root.visible = false; ledInkFrame(BK.rig, false); } }
  if (!LEDG.want) immLookAgain();
}
function bookRead() { const b = BK.c; if (!b) return; openBookAt(b, { page: 0 }); }
function bookSwipe(dx, dy) {
  if (dy > 60 && dy > Math.abs(dx) * 1.2) bookDown(false, true);        // down: back into the shelf
  else if (-dy > 60 && -dy > Math.abs(dx) * 1.2) { bookDown(false, false); toast('You keep ' + bookNo(BK.c) + '. It is in your ledger, under What I carry.', 3500); }   // up: keep it
  else if (dx < -50) bookRead();                                          // to the left: turn the page, read it
}
function bookTap(h) { if (!h) { bookDown(false, false); return; } if (h.page === 1 || LEDG.two) bookRead(); }
function bookKey(e) { const k = e.key.toLowerCase(); if (k === 'arrowright' || k === 'enter' || k === 'e' || k === 'd') bookRead(); else if (k === 'arrowdown' || k === 's' || k === 'backspace') bookDown(false, true); else if (k === 'arrowup' || k === 'w') bookDown(false, false); else return false; return true; }
function bookFrame(dt) {
  if (!BK.rig) return; const r = BK.rig, sp = ledCalm() ? 1 : dt / 0.45; BK.open += Math.max(-sp, Math.min(sp, BK.want - BK.open)); if (BK.open < 0.001) BK.open = 0;
  const seen = IMM.on && (BK.open > 0) && !sheetCovers() && !FP.on; r.root.visible = seen; if (!seen) { ledInkFrame(r, false); if (!BK.want && BK.open === 0) r.pool.forEach(ledFree); if (!BK.want && BK.open === 0) { BK.back = false; if (BK.putBack) { putBookBack(BK.putBack); BK.putBack = null; } } return; }
  ledLamp(r); const f = ledFit(), W = r.o.W, G = r.o.G, ox = LEDG.two ? 0 : (G + W) / 2, u = ledSmooth(BK.open), k = BK.open;
  if (BK.from && (BK.want || BK.back)) { // between the shelf and your hands
    _lq.a.setFromEuler(_lq.e.set(-LEDG.TILT, 0, 0)); const pO = _lq.v.set(ox + LEDZ.x, f.y + LEDZ.y, -f.d / LEDZ.z).multiplyScalar(LEDG.K);
    r.root.position.copy(BK.from.p).lerp(pO, u); r.root.quaternion.copy(BK.from.q).slerp(_lq.a, u); r.root.scale.setScalar(LEDG.K); ledFold(r, 1 - ledSmooth(Math.max(0, Math.min(1, (k - 0.35) / 0.65)))); r.root.updateMatrix();
  } else ledPlace(r, k, ox, 1 - ledSmooth(Math.max(0, Math.min(1, (k - 0.3) / 0.7))));
  if (BK.head == null && BK.key) { const h = HEADS.get(BK.key); if (h != null) { BK.head = h; bookRedraw(); } }
  ledInkFrame(r, BK.open > 0.985, LEDG.two ? [0, 1] : [0, 1], null, bookPaint);
}
// the plate inside the front board, and the first page
function bookPaint(g, P) {
  const b = BK.c; if (!b) return; ledPaper(g, Object.assign({}, P, { plain: true }));
  if (P.page > 0) { // page 1, in the library's own small print; page 2 is only seen through it, against a lamp (ledGhost)
    const text = P.page === 1 ? BK.text : BK.text2; if (!text) return; g.font = '400 5.85px ' + LDF.print; g.fillStyle = '#26201a'; g.textAlign = 'left'; { const cw = g.measureText('0').width; for (let i = 0; i < 40; i++) SCRIPTS.canvas(g, text.slice(i * 80, i * 80 + 80), 12, 22 + i * 10.2, cw); }
    pgT(g, P, String(P.page), 150, P.h - 12, 12, { f: 'print', a: 'center', c: LDI.soft }); return;
  }
  const w = 214, h = 262, x = (300 - w) / 2, y = (P.h - h) / 2 - 8; g.strokeStyle = '#2b2522'; g.lineWidth = 2.2; g.strokeRect(x + 7, y + 7, w - 14, h - 14); g.lineWidth = 0.8; g.strokeRect(x + 12, y + 12, w - 24, h - 24);
  pgT(g, P, 'THIS BOOK BEGINS', 150, y + 40, 13.5, { f: 'cap', w: 600, a: 'center', c: '#2b2522' });
  const head = BK.head == null ? '\u2026' : SCRIPTS.head(BK.head) || '(blank)', lines = head.slice(0, 64).match(/.{1,16}/g) || [''];
  lines.slice(0, 4).forEach((l, i) => pgT(g, P, l, x + 26, y + 74 + i * 25, 17, { f: 'print', c: '#2b2522' }));
  g.fillStyle = '#2b2522'; g.fillRect(x + 24, y + 182, w - 48, 0.9);
  pgT(g, P, 'SHELF ' + (b.shelf + 1) + ' \u00b7 BOOK ' + BM.fmtInt(b.vol + 1), 150, y + 212, 17, { f: 'cap', w: 600, a: 'center', c: '#2b2522', max: w - 30 });
  const n = bookNumNow(b); pgT(g, P, 'No. ' + (n ? n.text : '\u2026'), 150, y + 240, 14, { f: 'cap', w: 600, a: 'center', c: '#2b2522', max: w - 30 });
  BK.minPx = P.min;
  const tip = IMM.touchDev ? ['swipe left to read it,', 'down to put it back, up to keep it'] : ['Enter reads it, Ctrl+F searches it,', 'S puts it back, W keeps it'];
  tip.forEach((l, i) => pgT(g, P, l, 165, P.h - 40 + i * 17, 13, { a: 'center', c: LDI.soft, max: 200 }));
}

// ---------- the watch: time, and when you fall your speed; its crown makes the fall faster ----------
const WT = { g: null, k: 0, want: 0, until: 0, c: null, ver: '', crown: null, turn: 0, drag: null, rot: 0 };
function watchBuild() {
  if (WT.g || !scene3) return; const g = new THREE.Group(), M = { steel: ledMat('#a9abac', 'steel', 0.32, 1), dial: ledMat('#f3efe6', 'none', 0.28, 0) };
  const R = 0.024, prof = [[0.0001, -0.006], [R * 0.86, -0.0062], [R * 0.98, -0.0045], [R, -0.002], [R, 0.002], [R * 0.985, 0.0045], [R * 0.93, 0.0058], [R * 0.9, 0.0058], [0.0001, 0.0058]].map(([r, y]) => new THREE.Vector2(r, y));
  const body = new THREE.LatheGeometry(prof, 32); body.rotateX(Math.PI / 2); ledMesh(body, M.steel, g);
  const dial = new THREE.CircleGeometry(R * 0.88, 40); dial.translate(0, 0, 0.0061); ledMesh(dial, M.dial, g);
  const ring = new THREE.TorusGeometry(R * 0.9, 0.0011, 6, 40); ring.translate(0, 0, 0.0062); ledMesh(ring, M.steel, g);
  const crown = new THREE.Group(), stem = new THREE.CylinderGeometry(0.0022, 0.0022, 0.004, 10); stem.rotateZ(Math.PI / 2); stem.translate(R + 0.002, 0, 0); ledMesh(stem, M.steel, g);
  const knob = new THREE.CylinderGeometry(0.0045, 0.0045, 0.0055, 14); knob.rotateZ(Math.PI / 2); ledMesh(knob, M.steel, crown); crown.position.set(R + 0.0068, 0, 0); g.add(crown);
  const bow = new THREE.TorusGeometry(0.0062, 0.0011, 6, 20); bow.translate(0, -R - 0.006, 0); ledMesh(bow, M.steel, g);
  for (let i = 0; i < 5; i++) { const l = new THREE.TorusGeometry(0.0028, 0.0006, 4, 10); if (i % 2) l.rotateY(Math.PI / 2); l.translate(0, -R - 0.0125 - i * 0.0046, 0); ledMesh(l, M.steel, g); }
  g.visible = false; camera.add(g); WT.g = g; WT.crown = crown; WT.R = R;
  WT.c = { el: null, g: null }; const el = document.createElement('canvas'); el.className = 'ldInk'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); WT.c = { el, g: el.getContext('2d'), w: 0, h: 0, on: false, mat: '', clip: '' };
}
function watchShow(sec) { if (!IMM.on || FP.on) return; watchBuild(); if (!WT.g) return; if (LEDG.want) ledClose(); WT.want = 1; WT.until = performance.now() + (sec || 5) * 1000; }
function watchHide(now) { WT.want = 0; WT.until = 0; if (now) { WT.k = 0; if (WT.g) WT.g.visible = false; if (WT.c && WT.c.el) ledSetQuad(WT.c, null); } }
const FFok = () => !!(window.BabelFall && typeof BabelFall.start === 'function');
function watchSpeed() { // metres a second, and whether the fall is being made faster
  if (FFok() && BabelFall.on && typeof BabelFall.L === 'number') { const lg = BabelFall.L + Math.log10(G.floorH || 4.3); return { lg, v: lg < 300 ? Math.pow(10, lg) : Infinity, fast: true }; }   // L: log10 of floors a second
  const v = pl.falling ? Math.max(0, -pl.vy) : 0; return { v, lg: Math.log10(Math.max(v, 1e-6)), fast: false };
}
function watchFrame(dt) {
  if (!WT.g) { if (pl.falling && IMM.on) watchBuild(); if (!WT.g) return; }
  const falling = IMM.on && pl.falling && pl.fallT > 0.5 && !FP.on, want = IMM.on && !LEDG.want && !BK.want && !sheetCovers() && (falling || (WT.want && performance.now() < WT.until));
  const sp = ledCalm() ? 1 : dt / 0.5; WT.k += Math.max(-sp, Math.min(sp, (want ? 1 : 0) - WT.k)); if (WT.k < 0.001) WT.k = 0;
  if (!WT.k) { if (WT.g.visible) { WT.g.visible = false; ledSetQuad(WT.c, null); } return; }
  // in front of you, a little below the middle: as large as it may be, it floats up from below and bobs a little
  const tv = Math.tan(camera.fov * Math.PI / 360) / (camera.zoom || 1), asp = camera.aspect, d = Math.max(0.07, 0.055 / (0.74 * 2 * tv * asp), 0.055 / (0.5 * 2 * tv)), u = ledSmooth(WT.k), t = performance.now() / 1000, bob = ledCalm() ? 0 : Math.sin(t * 1.3) * 0.0012;
  WT.g.position.set(0, -tv * d * 0.18 - (1 - u) * tv * d * 1.4 + bob, -d); WT.g.rotation.set(0.12 + Math.sin(t * 0.7) * (ledCalm() ? 0 : 0.03), 0.18, -0.08); WT.g.visible = true;
  WT.rot += (WT.turn - WT.rot) * Math.min(1, dt * 10); WT.crown.rotation.x = WT.rot; WT.g.updateMatrix(); WT.crown.updateMatrix();
  // the dial
  const s = watchSpeed(), key = ledTick() + '|' + (pl.falling ? Math.round(s.v * (s.fast ? 0.01 : 2)) : 0) + '|' + (s.fast ? Math.round(Math.min(s.lg, 9) * 20) : 0) + '|' + numShort(ledFloor()) + '|' + (pl.falling ? ETA.key : '');
  const M = _lq.m.multiplyMatrices(camera.projectionMatrix, WT.g.matrix), r = WT.R * 0.88, q = u > 0.97 ? ledProject(M, [[-r, r, 0.0062], [r, r, 0.0062], [r, -r, 0.0062], [-r, -r, 0.0062]]) : null;
  WT.dial = !!q; if (!q) { ledSetQuad(WT.c, null); return; }
  const span = ledSpan(q); if (key !== WT.ver || Math.abs(span / (WT.c.w || 1) - 1) > 0.2) { WT.ver = key; watchDial(span, s); }
  ledSetQuad(WT.c, q);
}
function watchDial(size, s) {
  const c = WT.c, w = Math.round(size), rs = Math.min(window.devicePixelRatio || 1, 2000 / w); if (c.el.width !== Math.round(w * rs)) { c.el.width = c.el.height = Math.round(w * rs); } c.el.style.width = c.el.style.height = w + 'px'; c.w = c.h = w;
  const g = c.g, P = { k: w / 300, min: 99 }; g.setTransform(c.el.width / 300, 0, 0, c.el.height / 300, 0, 0); g.clearRect(0, 0, 300, 300); g.save(); g.translate(150, 150);
  const red = '#9b241f', blk = '#1d1916', pol = (r, a) => [r * Math.sin(a * Math.PI / 180), -r * Math.cos(a * Math.PI / 180)], A0 = -140, A40 = -18, AE = 140;
  g.strokeStyle = red; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, 121, (A0 - 90) * Math.PI / 180, (AE - 90) * Math.PI / 180); g.stroke(); g.lineWidth = 7; g.globalAlpha = 0.85; g.beginPath(); g.arc(0, 0, 126, (A40 - 90) * Math.PI / 180, (AE - 90) * Math.PI / 180); g.stroke(); g.globalAlpha = 1;
  for (let v = 0; v <= 40; v += 2) { const a = A0 + (A40 - A0) * v / 40, big = v % 10 === 0, [x, y] = pol(121, a), [X, Y] = pol(big ? 134 : 128, a); g.lineWidth = big ? 2.4 : 1.2; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); if (big) { const [tx, ty] = pol(106, a); pgT(g, P, String(v), tx, ty + 6.5, 19, { f: 'sign', c: red, a: 'center' }); } }
  [['10\u00b3', 28], ['10\u2076', 74], ['light', 128]].forEach(([t, a]) => { const [tx, ty] = pol(106, a); pgT(g, P, t, tx, ty + 6, 17, { f: 'sign', c: red, a: 'center' }); });
  for (let h = 1; h <= 12; h++) { if (h >= 5 && h <= 7) continue; const [x, y] = pol(76, h * 30); pgT(g, P, String(h), x, y + 7.5, 22, { f: 'sign', w: 600, c: blk, a: 'center' }); }
  g.strokeStyle = blk; for (let m = 0; m < 60; m++) { const big = m % 5 === 0, [x, y] = pol(92, m * 6), [X, Y] = pol(big ? 86 : 88, m * 6); g.lineWidth = big ? 1.8 : 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); }
  // the floor, in a little window
  const f = ledFloor(), p = numParts(f), txt = p.plain ? p.text.replace(/\u2212/g, '-') : (p.sign.replace(/\u2212/g, '-') + p.m.slice(0, 4)); g.fillStyle = '#15120f'; g.fillRect(-46, 52, 92, 28); g.fillStyle = '#f4eee0'; g.fillRect(-44, 54, 88, 24);
  pgT(g, P, txt, 0, 73, 19, { f: 'sign', c: blk, a: 'center', max: 84, min: 12 }); pgT(g, P, 'floor', 0, 46, 16.5, { f: 'sign', w: 400, c: blk, a: 'center' }); if (!p.plain) pgT(g, P, 'x 10^' + p.e, 0, 98, 16.5, { f: 'sign', w: 400, c: blk, a: 'center' });
  pgT(g, P, 'metres a second', 0, p.plain ? 111 : 120, 16.5, { f: 'sign', w: 400, c: red, a: 'center' });
  WT.left = pl.falling && ETA.dial; if (WT.left) { pgT(g, P, 'to the bottom' + (WT.left[1] ? ', ' + WT.left[1] : ''), 0, -31, 15, { f: 'sign', w: 400, c: red, a: 'center', max: 110, min: 14.2 }); pgT(g, P, WT.left[0], 0, -12, 19, { f: 'sign', w: 600, c: red, a: 'center', max: 134, min: 14.2 }); }      // how long the fall still takes: under it, between the 9 and the 3, there is room for the longest number
  // the hands: hours and minutes in black, the speed in red
  const t = ledTime(), mi = t % 60, ho = (t / 60) % 12, hand = (a, l, wd, c) => { g.save(); g.rotate(a * Math.PI / 180); g.fillStyle = c; g.beginPath(); g.moveTo(-wd, 10); g.lineTo(-wd * 0.6, -l); g.lineTo(0, -l - 6); g.lineTo(wd * 0.6, -l); g.lineTo(wd, 10); g.closePath(); g.fill(); g.restore(); };
  hand(ho * 30, 52, 4, blk); hand(mi * 6, 80, 2.8, blk);
  const v = s.v, a = v <= 40 ? A0 + (A40 - A0) * v / 40 : A40 + (AE - A40) * Math.min(1, (s.lg - Math.log10(40)) / Math.log10(3e8 / 40)); hand(a, 112, 1.8, red);   // past 40 m/s the scale counts powers of ten, up to the speed of light
  g.fillStyle = blk; g.beginPath(); g.arc(0, 0, 6, 0, Math.PI * 2); g.fill(); g.fillStyle = red; g.beginPath(); g.arc(0, 0, 2.6, 0, Math.PI * 2); g.fill(); g.restore();
  // round: nothing beyond the dial
  g.save(); g.globalCompositeOperation = 'destination-in'; g.beginPath(); g.arc(150, 150, 149, 0, Math.PI * 2); g.fill(); g.restore(); WT.minPx = P.min;
}
function watchCrownAt(x, y) { // the crown on the screen, near enough to a finger
  if (!WT.g || !WT.g.visible || WT.k < 0.9) return false; const M = _lq.m.multiplyMatrices(camera.projectionMatrix, WT.g.matrix), q = ledProject(M, [[WT.R + 0.0068, 0, 0], [0, 0, 0], [WT.R, 0, 0]]); if (!q) return false;
  const r = Math.max(30, Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1]) * 0.45); return Math.hypot(x - q[0][0], y - q[0][1]) < r;
}
function watchTurn(d) { // turned up (d > 0): faster; down: slower again
  WT.turn += d * 0.9; if (!FFok()) return; const F = window.BabelFall;
  if (d > 0 && F.show && !F.on) { if (F.start() !== false) toast('Faster.', 1200); } else if (d < 0 && F.on && typeof F.stop === 'function') F.stop();
}
function watchTap(x, y) { if (!WT.g || !WT.g.visible) return false; if (watchCrownAt(x, y)) { watchTurn(1); return true; } return false; }
// the crown under a finger: drag it up to wind it on (faster), down to slow down; on a PC the wheel turns it
gl.addEventListener('pointerdown', e => { if (!IMM.on || !watchCrownAt(e.clientX, e.clientY)) return; e.stopImmediatePropagation(); WT.drag = { id: e.pointerId, y: e.clientY, acc: 0, moved: 0 }; try { gl.setPointerCapture(e.pointerId); } catch (x) { } }, true);
gl.addEventListener('pointermove', e => { const d = WT.drag; if (!d || e.pointerId !== d.id) return; e.stopImmediatePropagation(); const dy = d.y - e.clientY; d.y = e.clientY; d.acc += dy; d.moved += Math.abs(dy); WT.turn += dy * 0.04; if (Math.abs(d.acc) > 28) { watchTurn(Math.sign(d.acc)); d.acc = 0; } }, true);
const watchUp = e => { const d = WT.drag; if (!d || e.pointerId !== d.id) return; e.stopImmediatePropagation(); WT.drag = null; IMM.tap = null; if (e.type === 'pointerup' && d.moved < 10) watchTurn(1); }; gl.addEventListener('pointerup', watchUp, true); gl.addEventListener('pointercancel', watchUp, true);
gl.addEventListener('wheel', e => { if (!IMM.on || !WT.g || !WT.g.visible || WT.k < 0.5) return; e.preventDefault(); e.stopImmediatePropagation(); const now = performance.now(); if (now - (WT.wheelT || 0) < 300) return; WT.wheelT = now; watchTurn(e.deltaY < 0 ? 1 : -1); }, { passive: false, capture: true });
// what the tests and the dev menu look at
Object.assign(LEDG, { at: (x, y) => { const h = ledAt(x, y); return h && { page: h.page, u: Math.round(h.u), v: Math.round(h.v) }; }, go: i => ledGo(i), openIt: p => ledOpen(p), close: () => ledClose(), peek: PEEK, book: BK, watch: WT,
  closedAt: () => { if (!LEDG.rig || !LEDG.rig.root.visible) return null; const M = _lq.m.multiplyMatrices(camera.projectionMatrix, LEDG.rig.root.matrix), q = ledProject(M, [[LEDG.W / 2, 0, 2 * LEDG.T + LEDG.B]]); return q && q[0]; },
  letter: () => { const l = ledLetterBooks(), b = l[(LEDG.letterK || 0) % Math.max(1, l.length)], L = b && ledLetter(b); return L && L.line || null; } });
Object.defineProperty(LEDG, 'back', { get: () => !!prevPlace });
