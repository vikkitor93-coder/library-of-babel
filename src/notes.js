// =====================================================================
// One place for every short word on the screen, in the library and in the lobby: the box that says what one aims at, the notices, what is said and the names over
// the figures. One rule for all of them: what one looks at stays free, and nothing lies over a button or over another box.
//   notesThing  where the thing aimed at lies on the screen (its box in the room, seen through the camera)
//   noteSpot    where a box of a size may stand: under the thing, in the lower left corner, beside it, over it. Plain numbers, no page
//   notesLay    puts them there: the aim box first, then one's own words (small, at the lower left), then the column of notices under the sign at the top
// The boxes keep their place as long as it is free, so that they do not wander while one walks. In a fall and over an open sheet the style sheet places the notices.
// =====================================================================
const NOTES = { thing: null, x: null, fixed: [], fixedT: -1e9, boxes: [], top: 72, was: null, col: null, key: '', still: { k: '', t: 0 } }, NOTEGAP = 5;
const noteHit = (a, b, g) => a[0] < b[2] + g && a[2] > b[0] - g && a[1] < b[3] + g && a[3] > b[1] - g, noteOver = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

// a box in the room, given by its eight corners, as a rectangle on the screen: [left, top, right, bottom] in CSS pixels, or null (behind one's back). What lies behind the eye is cut off first
const _noteV = typeof THREE !== 'undefined' ? Array.from({ length: 8 }, () => new THREE.Vector3()) : [];
function noteRect(cam, corners) { // corners: 8 of [x, y, z], bit 0: x, bit 1: y, bit 2: z
  const W = innerWidth, H = innerHeight, P = cam.projectionMatrix.elements, near = -0.06; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; cam.updateMatrixWorld(); const inv = cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
  const add = (x, y, z) => { const u = (P[0] * x + P[8] * z) / -z, v = (P[5] * y + P[9] * z) / -z, X = (u + 1) / 2 * W, Y = (1 - v) / 2 * H; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); };
  corners.forEach((c, i) => { const v = _noteV[i].set(c[0], c[1], c[2]).applyMatrix4(inv); if (v.z < near) add(v.x, v.y, v.z); });
  for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) { if (i & b) continue; const p = _noteV[i], q = _noteV[i | b]; if (p.z < near === q.z < near) continue; const t = (near - p.z) / (q.z - p.z); add(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, near); }
  return x1 < x0 ? null : [x0, y0, x1, y1];
}
const noteCorners = (M, cx, cy, cz, hx, hy, hz) => Array.from({ length: 8 }, (_, i) => { const v = new THREE.Vector3(cx + (i & 1 ? hx : -hx), cy + (i & 2 ? hy : -hy), cz + (i & 4 ? hz : -hz)); if (M) v.applyMatrix4(M); return [v.x, v.y, v.z]; });
// the thing under the dot in the library (centerHit, play.js)
function noteThing(r) {
  if (!r) return null; const p = r.point; if (r.person && p) { const y = Math.floor((p.y + 0.05) / G.floorH) * G.floorH; return noteRect(camera, noteCorners(null, p.x, y + 0.88, p.z, 0.28, 0.9, 0.28)); }
  if (r.item) return p ? noteRect(camera, noteCorners(null, p.x, p.y, p.z, 0.15, 0.08, 0.15)) : null; if (!r.o || !r.cell) return null; const e = eff(r.o, TPL), M = r.cell.M.clone().multiply(objMatrix(r.o, TPL));
  if (r.books) { const q = bookPitch(), n = G.layout.shelves, h = r.o.params.pitch || 0.457, y0 = n * h / 2 - (r.shelf + 1) * h, L = GEO.BOOK.L; return noteRect(camera, noteCorners(M, slotU(r.slot, e.s[0]) - e.s[0] / 2, y0 + 0.02 + L / 2, e.s[2] / 2 - SPINE_D, q / 2, L / 2, 0.005)); }
  return e.s ? noteRect(camera, noteCorners(M, 0, 0, 0, e.s[0] / 2, e.s[1] / 2, e.s[2] / 2)) : null;
}

// Where may a box of w x h stand? o: { W, H (the screen), left, right, top, bottom (what of it may be used), thing (or null), avoid: [rectangles], x (where one aims), touch, was: { k, x, y } the place it had, fresh: another thing than before }
function noteSpot(w, h, o) {
  const T = o.thing && noteOver(o.thing, [0, 0, o.W, o.H]) > 0 ? o.thing : null, A = o.avoid, at = (x, y) => [x, y, x + w, y + h], x0 = o.x == null ? o.W / 2 : o.x;
  const inside = (x, y) => x >= o.left - 0.5 && x + w <= o.right + 0.5 && y >= o.top - 0.5 && y + h <= o.bottom + 0.5, first = (x, y) => A.find(r => noteHit(at(x, y), r, NOTEGAP)), clear = (x, y) => inside(x, y) && !first(x, y), free = (x, y) => clear(x, y) && !(T && noteHit(at(x, y), T, 3));
  // at this height, as near to where one aims as the buttons allow
  const row = (y, ok) => { const x = Math.max(o.left, Math.min(o.right - w, x0 - w / 2)); if (ok(x, y)) return [x, y]; const L = A.flatMap(r => [r[0] - NOTEGAP - 1 - w, r[2] + NOTEGAP + 1]).filter(v => ok(v, y)).sort((a, b) => Math.abs(a - x) - Math.abs(b - x)); return L.length ? [L[0], y] : null; };
  const lift = (x, ok) => { let y = o.bottom - h; for (let n = 0; n < 12; n++) { const r = first(x, y); if (!r) return ok(x, y) ? [x, y] : null; y = r[1] - NOTEGAP - 1 - h; } return null; };
  const near = o.was && o.was.k === 'under' && !o.fresh;   // it has to move because one walks: then with some room to spare, so that it does not move again at the next step
  const mid = T ? Math.max(o.top, Math.min(o.bottom - h, Math.max(T[1], Math.min(T[3], o.H / 2)) - h / 2)) : 0;
  const ways = { under: () => T && (near && row(T[3] + 34, free) || row(T[3] + 10, free)), corner: () => lift(o.left, free), right: () => T && free(T[2] + 12, mid) && [T[2] + 12, mid], left: () => T && free(T[0] - 12 - w, mid) && [T[0] - 12 - w, mid], over: () => T && row(T[1] - 10 - h, free) };
  const W0 = o.was; if (W0 && W0.k !== 'tight') { // where it stands already, if that is still a good place
    if (W0.k === 'under' && T && W0.y - T[3] >= 4 && W0.y - T[3] < 64) { const p = row(W0.y, free); if (p) return { k: 'under', x: p[0], y: p[1] }; }
    if (!o.fresh && ways[W0.k]) { if (W0.k === 'over' && T && T[1] - W0.y - h >= 4 && T[1] - W0.y - h < 64) { const p = row(W0.y, free); if (p) return { k: 'over', x: p[0], y: p[1] }; } const p = ways[W0.k](); if (p) return { k: W0.k, x: p[0], y: p[1] }; }
  }
  for (const k of o.touch ? ['under', 'corner', 'right', 'left', 'over'] : ['under', 'right', 'left', 'over', 'corner']) { const p = ways[k](); if (p) return { k, x: p[0], y: p[1] }; }
  // it fills the picture: then the corner beside the round buttons; without them, the place that hides least of it
  const L = [lift(o.left, clear), row(o.bottom - h, clear), row(o.top, clear)].filter(Boolean); if (!L.length) return { k: 'tight', x: o.left, y: Math.max(o.top, o.bottom - h) }; if (!T || o.touch) return { k: 'tight', x: L[0][0], y: L[0][1] };
  const cost = p => noteOver(at(p[0], p[1]), T); L.sort((a, b) => cost(a) - cost(b)); return { k: 'tight', x: L[0][0], y: L[0][1] };
}
// The column of notices: under the sign at the top; if the thing one looks at is there, under or beside it
function noteColumn(w, h, o) {
  const T = o.thing, A = o.avoid, at = (x, y) => [x, y, x + w, y + h], hit = (x, y) => A.find(r => noteHit(at(x, y), r, NOTEGAP)), free = (x, y) => x >= o.left - 0.5 && x + w <= o.right + 0.5 && y >= o.top - 0.5 && y + h <= o.bottom + 0.5 && !hit(x, y) && !(T && noteHit(at(x, y), T, 3));
  if (o.was && free(o.was[0] - w / 2, o.was[1])) return [o.was[0] - w / 2, o.was[1]];
  const drop = x => { let y = o.top; for (let n = 0; n < 12; n++) { const r = hit(x, y); if (!r) return [x, y]; y = r[3] + NOTEGAP + 1; } return null; }, X = Math.max(o.left, Math.min(o.right - w, o.W / 2 - w / 2)), a = drop(X), near = A.filter(r => noteHit(at(X, o.top), r, NOTEGAP)).map(r => drop(Math.min(X, r[0] - NOTEGAP - 1 - w))).filter(p => p && p[0] >= o.left - 0.5 && free(...p)).sort((p, q) => p[1] - q[1])[0]; if (near && (!a || !free(...a) || near[1] < a[1] - 20)) return near;   // a little to the left of what stands in the way, rather than under it
  if (a && free(...a)) return a;
  for (const x of T ? [T[0] - 12 - w, T[2] + 12, o.left, o.right - w] : [o.left, o.right - w]) { const p = drop(x); if (p && p[1] < o.H * 0.6 && free(...p)) return p; }
  for (const x of [X, o.left]) { let y = o.bottom - h; for (let n = 0; n < 12; n++) { const r = hit(x, y); if (!r) break; y = r[1] - NOTEGAP - 1 - h; } if (free(x, y)) return [x, y]; }
  return a && a[1] + h <= o.bottom ? a : [X, o.top];
}

// ---------- the page ----------
const NOTEFIXED = '#where,#hudbtns,#ctrl button,#sayB,#bHang,.bar:not(.hidden),#stairs,#backBox button,#fallBox button,#speedBox,#hint,#gdLine,#lobEd' + /*@dev*/ ',#devbtn,#devhud' + /*@/dev*/ '';
function noteFixed() { // the buttons and signs that stand where they stand
  const now = performance.now(); if (now - NOTES.fixedT < 240) return NOTES.fixed; NOTES.fixedT = now; const L = []; let top = 0, box = null;
  for (const e of document.querySelectorAll(NOTEFIXED)) { const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue; const s = getComputedStyle(e); if (s.visibility === 'hidden' || +s.opacity < 0.05 && e.id !== 'bHang') continue; if (e.id === 'speedBox') { box = e; continue; } L.push([r.left, r.top, r.right, r.bottom]); if (e.id === 'where' || e.id === 'hudbtns') top = Math.max(top, r.bottom); }
  if (box) { // the readout at the lower left: narrower, in more lines, where the round buttons come close
    const s = box.style, w = innerWidth; s.maxWidth = ''; s.whiteSpace = 'pre'; let r = box.getBoundingClientRect(), q = [r.left, r.top, r.right, r.bottom]; if (L.some(b => noteHit(q, b, 1))) { const x = Math.min(...L.filter(b => b[3] > innerHeight - 90 && b[0] > 60).map(b => b[0])); if (x < w) { s.maxWidth = x - 34 + 'px'; s.whiteSpace = 'pre-wrap'; r = box.getBoundingClientRect(); q = [r.left, r.top, r.right, r.bottom]; } } L.push(q);
  }
  const v = getComputedStyle($('hud')), px = k => parseFloat(v[k]) || 0; NOTES.edge = { left: px('paddingLeft'), right: innerWidth - px('paddingRight'), bottom: innerHeight - 8 - Math.max(0, (parseFloat(getComputedStyle($('ctrl')).bottom) || 18) - 18) }; NOTES.top = top || px('paddingTop'); return NOTES.fixed = L;
}
const notePut = (e, x, y) => { const s = e.style, l = Math.round(x) + 'px', t = Math.round(y) + 'px'; if (s.left !== l) s.left = l; if (s.top !== t) s.top = t; if (s.bottom !== 'auto') { s.bottom = 'auto'; s.transform = 'none'; } }, noteLet = e => { if (e.style.left) e.style.left = e.style.top = e.style.bottom = e.style.transform = e.style.maxWidth = ''; };
const noteOpen = e => e && e.childElementCount > 0 && e.getBoundingClientRect().height > 0;
function notesLay() { // a few times a second (aimShow, lobAim), and when something is said
  const el = $('aim'), t = $('toast'), S = $('sayLines'), O = $('sayOwn'), Q = $('slowBox') || $('keepBox'), B = document.body.classList, before = NOTES.picture === true && !!NOTES.thing, loose = B.contains('falling') || B.contains('editing') || FP.on || sheetOpen();
  B.toggle('atpic', before && !loose);   // before a picture the notice is small, and what others say goes to the lower left with one's own words
  if (loose) { NOTES.boxes = []; NOTES.was = NOTES.col = null; NOTES.key = ''; noteLet(el); noteLet(t); if (Q) noteLet(Q); return; }
  const A = noteFixed().slice(), T = NOTES.thing, E = NOTES.edge, W = innerWidth, H = innerHeight, touch = !hasKeys(), base = { W, H, left: E.left, right: E.right, top: NOTES.top + 8, bottom: E.bottom, touch, thing: T };
  const aimOn = !el.classList.contains('hidden') && !!el._html, said = B.contains('said'), key = [W, H, NOTES.x, before, aimOn && el._html, said && t.textContent, S && S.textContent, S && S.childElementCount, O && O.childElementCount, Q && Q.textContent + Q.offsetHeight, T && T.map(v => Math.round(v / 2)), A.map(r => r.map(Math.round))].join('|'); if (key === NOTES.key) return; NOTES.key = key;
  NOTES.boxes = A.slice(); const put = r => { A.push(r); NOTES.boxes.push(r); };
  if (Q) { // the question whether to change back (good.js), or the note about a new version (keep-app.js; never both): under the signs, below every button that stands there, and it stays put while one turns. All else gives way to it
    const r = Q.getBoundingClientRect(), w = Math.ceil(r.width), h = Math.ceil(r.height), drop = x => { let y = NOTES.top + 8; for (let n = 0; n < 12; n++) { const q = A.find(a => noteHit([x, y, x + w, y + h], a, NOTEGAP)); if (!q) break; y = q[3] + NOTEGAP + 1; } return [x, y]; };
    let q = drop(Math.max(E.left, (W - w) / 2)); if (q[1] + h > E.bottom) q = drop(E.left); notePut(Q, q[0], q[1]); put([q[0], q[1], q[0] + w, q[1] + h]);
  }
  if (aimOn) {
    const w = Math.ceil(el.getBoundingClientRect().width), h = Math.ceil(el.getBoundingClientRect().height), more = NOTES.x == null ? [] : [[NOTES.x - 2, NOTES.y - 2, NOTES.x + 13, NOTES.y + 20]], p = noteSpot(w, h, Object.assign({}, base, { avoid: A.concat(more), x: NOTES.x, was: NOTES.was, fresh: NOTES.of !== NOTES.last })); NOTES.last = NOTES.of;
    notePut(el, p.x, p.y); NOTES.was = p; put([p.x, p.y, p.x + w, p.y + h]);
  } else NOTES.was = null; el.classList.toggle('tight', aimOn && NOTES.was.k === 'tight' && NOTES.picture === true);
  const low = e => { while (noteOpen(e)) { // low at the left. Where there is little room the oldest of one's own lines goes, and what others say finds another free place
    e.style.maxWidth = ''; const r = e.getBoundingClientRect(), w = Math.ceil(r.width), h = Math.ceil(r.height), p = noteSpot(w, h, Object.assign({}, base, { avoid: A, thing: T, x: E.left + w / 2, touch: true, was: { k: 'corner' } })); if (before && e.childElementCount > 1 && (p.k === 'tight' || e === O && p.k !== 'corner')) { e.firstChild.remove(); continue; } notePut(e, p.x, p.y); put([p.x, p.y, p.x + w, p.y + h]); break; } };
  low(O); noteStack([said && t, !before && S], T, A, E, base, put, !before && S); if (before) low(S);   // (before a picture the notice comes first, over the lamp)
}
function noteStack(all, T, A, E, base, put, S) { // the column of notices: what of it is to be seen, one under the other. S: the lines of which the oldest may go
  let list, size, w, h, p; const wide = v => { for (const e of all) if (e) e.style.maxWidth = v; }; wide(''); for (let narrow = false; ;) { // where there is little room: narrower, beside the thing; then the oldest lines go first
    list = all.filter(e => e && (e.id === 'toast' || noteOpen(e))); if (!list.length) { NOTES.col = null; return; } size = list.map(e => { const r = e.getBoundingClientRect(); return [Math.ceil(r.width), Math.ceil(r.height)]; }); w = Math.max(...size.map(s => s[0])); h = size.reduce((s, q) => s + q[1] + 6, -6); p = noteColumn(w, h, Object.assign({}, base, { avoid: A, was: NOTES.col }));
    const r = [p[0], p[1], p[0] + w, p[1] + h]; if (r[3] <= E.bottom + 1 && !(T && noteHit(r, T, 1)) && !A.some(b => noteHit(r, b, 1))) break;
    const room = T ? Math.max(T[0] - 12 - E.left, E.right - T[2] - 12) : 0; if (!narrow && room >= 130 && room < w) { narrow = true; wide(Math.floor(room) + 'px'); NOTES.col = null; continue; } if (!S || S.childElementCount < 2) break; S.firstChild.remove();
  }
  NOTES.col = [p[0] + w / 2, p[1]]; let y = p[1]; list.forEach((e, i) => { const x = p[0] + (w - size[i][0]) / 2; notePut(e, x, y); put([x, y, x + size[i][0], y + size[i][1]]); y += size[i][1] + 6; });
}
const noteFree = r => !NOTES.boxes.some(b => noteHit(r, b, 1));   // for the names over the figures: they give way to every box
// one stands still before a picture: what is not needed for looking steps back (body.looking, lobby.css)
function notesLook(k) { // k: what one looks at and from where; '' for nothing
  const S = NOTES.still, now = performance.now(); if (S.k !== k) { S.k = k; S.t = now; } document.body.classList.toggle('looking', !!k && now - S.t > 900);
}
window.notesLay = notesLay;   // app.js: a notice may come before all of this is there
/*@dev*/ window.BabelNotes = { NOTES, slow: on => on === false ? goodBox(null) : goodBox('Slow: 2 pictures a second.', [['Change back', () => {}, true], ['Keep', () => {}]]), toast, say: (t, own) => sayLine(t, own), noteSpot, noteColumn, noteRect, noteHit, noteThing }; /*@/dev*/
