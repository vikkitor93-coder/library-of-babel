// =====================================================================
// Falling books in the library: what the solver (ragbook.js) works out is drawn here, and the books of the player and of the people go through it.
// A loose book { kind: 'book', book, p, ... } of a segment (carry.js) is one of three:
//   it.rag           on its way: { B: the body, off: where its segment stands, s0, s1: the last two states, acc }
//   it.o, it.leaf    at rest, but not simply flat: open, face down, aslant, on its edge. it.o is the state (ragbook.js), measured like it.p; it.leaf: how many leaves are on the left
//   neither          shut and flat: it.p, it.ry, it.up as always
// book.leaf is the place at which a book fell open (left page number = 2 leaf): it stays with the book, in your arms too, and there Read begins. A book that falls shut loses it.
// People's throws are worked out ahead (c.K, npc-throw.js), a little in every picture.
// =====================================================================
const leafPage = b => b && b.leaf ? 2 * b.leaf - 1 : 0;      // the page (from 0) at which this book is read first
const FLATB = new (typeof THREE !== 'undefined' ? THREE.Quaternion : Object)(Math.SQRT1_2, 0, 0, Math.SQRT1_2);      // from the frame of a book in somebody's hand (standing) to that of a book lying flat
const shiftS = (s, x, y, z, o) => { o = o || new Array(8); for (let i = 0; i < 8; i++) o[i] = s[i]; o[0] += x; o[1] += y; o[2] += z; return o; };
// ---------- what stands in the way ----------
const RW = { of: null, ft: null, boxes: null, ridges: null, tpl: null, rail: null };
function railShapes() { // the balustrade of one segment (side 0) for books: a wall as wide as its marble, and its posts, each with a ridge on top (ragbook.js)
  if (RW.tpl === TPL) return RW.rail; RW.tpl = TPL; const l = [], z = -railZ(), post = TPL.objects.find(o => o.type === 'posts' && isRailing(o)); if (TPL.objects.some(o => o.type === 'rail')) l.push([0, G.segLen, z, 0.085, -0.1, 1.025]);
  if (post) { let best = null; for (const p of partSizes(post, TPL)) if (!best || p.hi[1] - p.lo[1] > best.hi[1] - best.lo[1]) best = p; const r = best && best.repeat, x0 = eff(post, TPL).p[0]; if (best) for (let i = 0; i < (r ? r.n : 1); i++) { if (r && r.skip && r.skip.includes(i)) continue; const x = x0 + (best.lo[0] + best.hi[0]) / 2 + (r ? r.x0 + i * r.dx : 0); l.push([x - 0.15, x + 0.15, z, 0.15, -0.1, 1.22]); } } return RW.rail = l;
}
function carpets() { floorTop(0); return _ft.l; }      // [top, z from, z to] on side 0
function ragBoxes() { // the solid boxes round the player, and the carpets, which are thicker than the floor they lie on
  cellBoxes(); if (RW.of === CB && RW.ft === carpets()) return RW.boxes; RW.of = CB; RW.ft = carpets(); const o = [], L = G.segLen, H = G.floorH, R = RW.ridges = []; for (let i = 0; i < CB.length; i += 6) { const t = CB[i + 4] - Math.floor(CB[i + 4] / H + 0.05) * H; if (CBreach[i / 6] !== PH.R && t > 0.5 && t < 1.6) continue; for (let k = 0; k < 6; k++) o.push(CB[i + k]); }
  for (let f = -1; f <= 1; f++) for (let k = -1; k <= 1; k++) if (edgeStat(f, k) !== 0 && !edgeLow(f, k)) for (const [a, b, z, w, y0, y1] of railShapes()) R.push([a + k * L, b + k * L, z, w, y0 + f * H, y1 + f * H], [L - b + k * L, L - a + k * L, -z, w, y0 + f * H, y1 + f * H]);
  for (const [y, a, b] of RW.ft) for (let f = -1; f <= 1; f++) { if (edgeStat(f, 0) === 0) continue; o.push(-L, f * H - 0.1, a, 2 * L, f * H + y, b, -L, f * H - 0.1, -b, 2 * L, f * H + y, -a); } return RW.boxes = o;
}
function lyingPlates(me) { const l = []; eachLying((x, y, z, ry, it, e, s, leaf) => { if (it && it === me) return; if (s) l.push(...RAG.plates(s, leaf)); else l.push({ x, z, c: Math.cos(ry), s: Math.sin(ry), hw: BSZ[0], hl: BSZ[2], top: y + BH }); }); return l; }
// ---------- the player's books ----------
let ragSeed = 0;
const ragSeedOf = b => (Math.imul((b.vol | 0) + 1, 7919) ^ Math.imul((b.shelf | 0) * 2 + b.side + 1, 104729) ^ Math.imul(++ragSeed, 15485863)) | 0;
function ragLet(it, e, o) { // a loose book begins to fall. o: { p, q, v, w } or { g, q, th, v, w }, seen from the anchor
  const seed = it.seed != null ? it.seed : ragSeedOf(it.book), open = o.open != null ? o.open : RAG.rnd(seed, 60) < 0.3 ? 0 : 3 + 8 * RAG.rnd(seed, 61), B = RAG.make(Object.assign({ seed, open, leaf: it.leaf || it.book.leaf }, o)), s = RAG.state(B); it.seed = null; it.leaf = B.leaf; it.o = null; it.rag = { B, off: [e.ds * G.segLen, e.df * G.floorH], s0: s, s1: s.slice(), acc: 0, heard: 0 }; it.q = B.b.q; it.rest = false; it.e = e; MOV.add(it);
}
function ragShift(it, x, y) { const r = it.rag, dx = x - r.off[0], dy = y - r.off[1]; if (!dx && !dy) return; r.off = [x, y]; for (const s of [r.B.a, r.B.b]) { s.x[0] += dx; s.x[1] += dy; } for (const s of [r.s0, r.s1]) { s[0] += dx; s[1] += dy; } }
function ragStep(it, dt) { // true: it lies still now
  const e = it.e, r = it.rag, B = r.B, far = Math.abs(e.ds) > 1 || Math.abs(e.df) > 1, ox = far ? 0 : e.ds * G.segLen, oy = far ? 0 : e.df * G.floorH; ragShift(it, ox, oy); r.acc = Math.min(r.acc + dt, 0.2);
  const W = far ? {} : { boxes: ragBoxes(), ridges: RW.ridges, books: r.plates && r.pv === NB.ver + '|' + LOOSE.ver ? r.plates : (r.pv = NB.ver + '|' + LOOSE.ver, r.plates = lyingPlates(it)) };      // far away there is only the chasm
  while (r.acc >= 1 / 60 && !B.rest) { r.acc -= 1 / 60; r.s0 = r.s1; r.s1 = RAG.step(B, W) && RAG.state(B); }
  const m = RAG.mid(r.s1, B.leaf); it.p = [m[0] - ox, m[1] - oy, m[2]]; it.v = B.b.v; it.q = B.b.q; if (B.hits.length > r.heard) { r.heard = B.hits.length; if (!far) knock(Math.hypot(m[0] - st.x, m[1] - st.y, m[2] - st.z), B.hits[r.heard - 1][1], B.seed + r.heard); }
  return B.rest;
}
function ragRest(it) { // it has come to rest: put it exactly on what is drawn there, and remember how it lies
  const e = it.e, r = it.rag, B = r.B, s = r.s1.slice(), k = RAG.kind(s), C = RAG.corners(s, B.leaf), far = Math.abs(e.ds) > 1 || Math.abs(e.df) > 1; let low = Infinity, at = null; for (const c of C) if (c[1] < low) { low = c[1]; at = c; }
  const m = RAG.mid(s, B.leaf), y = far ? null : surfaceY(k === 'shut' ? m[0] : at[0], low, k === 'shut' ? m[2] : at[2]); if (y != null && Math.abs(y - low) < 0.09 && !onBook(B, m, low)) s[1] += y - low; ragLies(it, s, B.leaf, r.off); it.rag = null;
}
const onBook = (B, m, low) => { let y = false; eachLying((x, by, z) => { if (Math.hypot(x - m[0], z - m[2]) < 0.4 && Math.abs(by + BH - low) < 0.03) y = true; }); return y; };
function ragLies(it, s, leaf, off) { // a state at rest, seen from the anchor, becomes the item's own
  const k = RAG.kind(s), m = RAG.mid(s, leaf); it.p = [m[0] - off[0], m[1] - off[1], m[2]]; it.leaf = leaf; _q1.set(s[3], s[4], s[5], s[6]); _c1.set(0, 0, 1).applyQuaternion(_q1); it.ry = Math.atan2(_c1.x, _c1.z); it.up = _c1.set(0, 1, 0).applyQuaternion(_q1).y < 0 ? -1 : 1;
  if (k === 'shut') { it.o = null; it.leaf = 0; it.book.leaf = 0; } else { it.o = shiftS(s, -off[0], -off[1], 0); it.book.leaf = s[7] > 0.5 ? leaf : 0; }
}
function wakeItem(o, e) { const x = e.ds * G.segLen, y = e.df * G.floorH, s = o.o ? shiftS(o.o, x, y, 0) : null; if (s) ragLet(o, e, { g: s.slice(0, 3), q: s.slice(3, 7), th: s[7], v: [0, 0, 0], open: 0 }); else ragLet(o, e, { p: [o.p[0] + x, o.p[1] + y, o.p[2]], q: flatQ(o.ry || 0, o.up || 1, _q1).toArray(), v: [0, 0, 0], open: 0 }); }
// the state of a loose book seen from the anchor, or null (flat and shut)
function itemState(it, e) { const r = it.rag; if (r) { ragShift(it, Math.abs(e.ds) > 1 ? r.off[0] : e.ds * G.segLen, e.df * G.floorH); return RAG.mix(r.s0, 0, r.s1, 0, r.B.rest ? 1 : Math.min(1, r.acc * 60), new Array(8)); } return it.o ? shiftS(it.o, e.ds * G.segLen, e.df * G.floorH, 0) : null; }
// ---------- the books of the people ----------
// from the segment (side 0) to the anchor
function sideState(s, si, fi, side) { const o = shiftS(s, 0, 0, 0), L = G.segLen; if (side) { o[0] = L - s[0]; o[2] = -s[2]; const [x, y, z, w] = [s[3], s[4], s[5], s[6]]; o[3] = z; o[4] = w; o[5] = -x; o[6] = -y; } o[0] += si * L; o[1] += fi * G.floorH; return o; }      // half a turn about y: (0, 1, 0, 0) times q
function thrownSec(b) { return (npcTime() - 360 - NB.day * 1440 - b.e.tA) / b.e.k - b.c.rel; }      // seconds since it left the hand
function thrownState(b, t) { const c = b.c, f = c.fix; return sideState(f ? RAG.at(f.K, (performance.now() - f.t0) / 1000) : RAG.at(c.K, t), b.si, b.fi, b.side); }
function leftState(b) { if (!b.c || !b.c.K) return null; const f = b.c.fix; if (f && performance.now() - f.t0 < f.K.t * 1000 + 50) return thrownState(b, Infinity); const k = b.si + '|' + b.fi + (f ? '|f' : ''); if (b.ok !== k) { b.ok = k; b.o = thrownState(b, Infinity); } return b.o; }
const RAGW = { of: null, boxes: null };
function throwBoxes(si, fi, side, x0) { // the solid things of a rest area and its two neighbours, as somebody on side 0 has them, within reach of x0
  if (RAGW.of !== COL.boxes) { RAGW.of = COL.boxes; RAGW.boxes = COL.boxes.map(b => [b[0], b[1], b[2], b[3], b[4], b[5], b.railing, b.rail]).concat(carpets().map(([y, a, b]) => [0, -0.1, a, G.segLen, y, b])); }
  const o = [], L = G.segLen, low = edgeLowA(fi, si); for (let k = -1; k <= 1; k++) { if (edgeStatA(fi, si + (side ? -k : k)) === 0) { o.push(k * L, -1, -60, (k + 1) * L, 4, 0); continue; } for (const b of RAGW.boxes) if (b[3] + k * L > x0 - 5 && b[0] + k * L < x0 + 5 && b[4] < 4.5 && !(low && b[6]) && !b[7]) o.push(b[0] + k * L, b[1], b[2], b[3] + k * L, b[4], b[5]); } return o;
}
// works out the way of one throw, a few steps at a time: first those of the same dozen that lie there already
function* throwing(c, b) {
  if (c.K) return; const mates = []; for (const m of c.mates || []) { if (!m.K) yield* throwing(m, b); if (!m.over) mates.push(m); }
  const A = b.e.A, q = _q1.copy(c.from.q).multiply(FLATB).toArray(), B = RAG.toss({ p: c.from.c.toArray(), q, leaf: c.fold }, c.aim, c.vy, c.floor, c.seed, c.over ? c.v0 : null); c.fold = B.leaf; if (c.over) B.fell = true;
  const W = { boxes: throwBoxes(b.si, b.fi, b.side, A.x), ridges: throwRidges(b), men: [[A.x + (c.man ? c.man[0] : 0.03), A.z + (c.man ? c.man[1] : 0.16), 0.17, 0, 1.7]], books: mates.flatMap(m => RAG.plates(m.lie, m.fold, m.j)) }; const K = yield* RAG.tracking(B, W, c.over ? 4.5 : 6);
  const s = c.lie = RAG.at(K, Infinity), m = RAG.mid(s, c.fold); c.at = m; _q1.set(s[3], s[4], s[5], s[6]); _c1.set(0, 0, 1).applyQuaternion(_q1); c.ry = Math.atan2(_c1.x, _c1.z); c.lies = c.over ? '' : RAG.kind(s); c.fly = K.hits.length ? K.hits[0][0] : K.t; if (!c.over) c.land = c.rel + Math.max(K.t, 0.3); if (c.reader) b.e.tLand = b.e.tRel + K.t * b.e.k; c.K = K; NB.next = -1; LOOSE.dirty = true;
}
const throwRidges = b => { const l = []; if (!edgeLowA(b.fi, b.si)) for (let k = -1; k <= 1; k++) for (const o of railShapes()) l.push([o[0] + k * G.segLen, o[1] + k * G.segLen, ...o.slice(2)]); return l; };
const RAGQ = { job: null, of: null };
function ragTick(ms) { // every picture: work a little ahead, and see whether something is in the air
  const t0 = performance.now(); ms = ms || (START.done ? 1.6 : 12); for (;;) { if (!RAGQ.job) { let b = null; for (const x of NB.out) if (x.c && !x.c.K && (!b || Math.abs(x.fi) + Math.abs(x.si) < Math.abs(b.fi) + Math.abs(b.si))) b = x; if (!b) break; RAGQ.of = b; RAGQ.job = throwing(b.c, b); } if (RAGQ.job.next().done) RAGQ.job = null; if (performance.now() - t0 > ms) break; }
  if (!LOOSE.dirty) for (const b of NB.out) if (b.c && b.c.K && (b.c.fix && performance.now() - b.c.fix.t0 < b.c.fix.K.t * 1000 + 100 || !b.lying && !b.fell && thrownSec(b) > 0)) { LOOSE.dirty = true; break; }
}
function ragAll() { ragTick(1e9); }
function ragNow(b) { if (!b.c || b.c.K) return; RAGQ.job = null; runAll(throwing(b.c, b)); }      // it is needed at once
function ragUnder() { // people's books whose support is gone (picked up, back on its shelf) settle again
  const here = new Set(); for (const b of NB.out) if (b.c && b.c.K && b.lying) here.add(b.c); for (const b of here.size ? NB.out : []) { const c = b.c; if (!c || !c.K || !b.lying || !c.mates) continue; const K = c.fix ? c.fix.K : c.K, gone = K.on.filter(j => { const m = c.mates.find(m => m.j === j); return m && !here.has(m); }); if (!gone.length || b.lost === gone.join()) continue; b.lost = gone.join();
    const s = RAG.at(K, Infinity), B = RAG.make({ g: s.slice(0, 3), q: s.slice(3, 7), th: s[7], leaf: c.fold, seed: c.seed, open: 0 }), k = RAG.track(B, { boxes: throwBoxes(b.si, b.fi, b.side, b.e.A.x), ridges: throwRidges(b), books: c.mates.filter(m => here.has(m)).flatMap(m => RAG.plates(m.lie, m.fold, m.j)) }, 3); c.fix = { K: k, t0: inSight(b.at) ? performance.now() : -1e6 }; c.lie = RAG.at(k, Infinity); c.at = RAG.mid(c.lie, c.fold); b.at = lyingAt(c.at, b.si, b.fi, b.side); b.ok = ''; c.lies = RAG.kind(c.lie); LOOSE.dirty = true; }
}
// ---------- open books as things you see ----------
// Three shapes for all of them (leather, gilt, paper), written anew only for a book that moves. Per book the vertices stand in this order. leather: two boards (24 each), the back (2 x 12).
// gilt: of each half head, tail and fore edge. paper: the page on each half, then three leaves between them that beat in the air.
const OB = { cap: 40, S: 8, nL: 72, nG: 80, nP: 90, m: null, key: [], n: 0, flat: false, lines: null, grp: [], groups: 8 };
function obInit() {
  if (OB.m) return OB.m; const S = OB.S, C = OB.cap, mats = [bookParts()[0].mat, bookParts()[1].mat], paper = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0, vertexColors: true, map: PG.printTex(), side: THREE.DoubleSide }); paper.defines = Object.assign({}, paper.defines, { PEOPLE: '' }); mats.push(paper); OB.mats = mats;
  const T0 = {}; const P = new Float32Array(90 * 3), N = new Float32Array(90 * 3); const idx = [[], [], []], ring = (k, a, b, c, d) => idx[k].push([a, b, c, d]);
  for (let h = 0; h < 2; h++) for (let f = 0; f < 6; f++) { const o = h * 24 + f * 4; ring(0, o, o + 1, o + 2, o + 3); } for (const o of [48, 60]) for (let i = 0; i < 5; i++) ring(0, o + i, o + i + 1, o + 7 + i, o + 6 + i);
  for (let h = 0; h < 2; h++) { const o = h * 40; for (const q of [0, 18]) for (let i = 0; i < S; i++) ring(1, o + q + i, o + q + i + 1, o + q + 10 + i, o + q + 9 + i); ring(1, o + 36, o + 37, o + 38, o + 39); } for (let h = 0; h < 5; h++) for (let i = 0; i < S; i++) ring(2, h * 18 + i, h * 18 + i + 1, h * 18 + 10 + i, h * 18 + 9 + i);
  OB.n1 = [OB.nL, OB.nG, OB.nP]; OB.m = [0, 1, 2].map(k => { const n = OB.n1[k], g = new THREE.BufferGeometry(); for (const [a, z] of [['position', 3], ['normal', 3], ['uv', 2], [k < 2 ? 'occ' : 'color', k < 2 ? 1 : 3]]) g.setAttribute(a, new THREE.BufferAttribute(new Float32Array(n * C * z), z)); for (const a of ['position', 'normal']) g.attributes[a].setUsage(THREE.DynamicDrawUsage); const m = new THREE.InstancedMesh(g, mats[k], 1); m.setMatrixAt(0, new THREE.Matrix4()); m.frustumCulled = false; m.visible = false; m.raycast = () => { }; return m; });
  // which way round each four corners go: tried on one book half open
  obWrite(0, [0, 0, 0, 0, 0, 0, 1, 1], 100, 0, 0, 1); const v = (k, i) => OB.m[k].geometry.attributes.position.array.slice(i * 3, i * 3 + 3), nn = (k, i) => OB.m[k].geometry.attributes.normal.array.slice(i * 3, i * 3 + 3);
  OB.m.forEach((m, k) => { const n = OB.n1[k], one = []; for (const [a, b, c, d] of idx[k]) { const A = v(k, a), B = v(k, b), D = v(k, d), M = nn(k, a), x = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], y = [D[0] - A[0], D[1] - A[1], D[2] - A[2]], s = (x[1] * y[2] - x[2] * y[1]) * M[0] + (x[2] * y[0] - x[0] * y[2]) * M[1] + (x[0] * y[1] - x[1] * y[0]) * M[2]; one.push(...(s > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c])); }
    const I = new Uint16Array(one.length * C); for (let i = 0; i < C; i++) for (let j = 0; j < one.length; j++) I[i * one.length + j] = one[j] + i * n; m.geometry.setIndex(new THREE.BufferAttribute(I, 1)); m.userData.per = one.length; m.geometry.setDrawRange(0, 0); });
  const zh = RAG.L / 2, G0 = OB.m.map(m => m.geometry.attributes); // what never changes: the grain, the places on the page, the soft dark of the gutter
  for (let i = 0; i < C; i++) {
    for (let j = 0; j < OB.nL; j++) { const o = i * OB.nL + j; G0[0].uv.setXY(o, j < 48 ? (j % 4 === 1 || j % 4 === 2 ? 0.24 : 0) : (j % 6) * 0.007, j < 48 ? (j % 4 > 1 ? 0.34 : 0) : (j % 12 > 5 ? 0.34 : 0)); G0[0].occ.setX(o, j >= 48 ? 0.12 : 0.04); }
    for (let j = 0; j < OB.nG; j++) { const o = i * OB.nG + j, q = j % 40, top = q < 36 ? q % 18 > 8 : q > 37, s = q < 36 ? q % 9 / S : q % 2 ? 1 : 0; G0[1].uv.setXY(o, top ? 0.03 : 0, (q < 36 ? s * 0.24 : s * 0.33) * 0.035); G0[1].occ.setX(o, top ? 0.08 : 0.4); }
    for (let j = 0; j < OB.nP; j++) { const o = i * OB.nP + j, h = Math.floor(j / 18), s = j % 9 / S, c = h < 2 ? 0.58 + 0.42 * Math.min(1, s * 5) : 0.94; G0[2].uv.setXY(o, h === 0 ? 1 - s : s, j % 18 > 8 ? 1 : 0); G0[2].color.setXYZ(o, c * 0.985, c * 0.985, c * 0.98); }
  } return OB.m;
}
// one book into its place i. act: how much it moves (0 .. 1), t: seconds (the beating leaves), up: 0 face down .. 1 (then the pages stand up a little in the middle, as they do)
const _ob = { R: new Float64Array(9) };
function obWrite(i, s, leaf, act, t, up) {
  const { W, T, L } = RAG, S = OB.S, th = s[7], c = Math.cos(th), n = Math.sin(th), R = RAG.mat([s[3], s[4], s[5], s[6]], _ob.R), k2 = Math.sin(Math.min(Math.PI, th) / 2), o = T / 2 * k2, [ta, tb] = RAG.thick(leaf), bt = 0.0032, zb = L / 2, zp = L / 2 - 0.0034, X0 = 0.0055, k = k2 * k2, plain = OB.flat; let P, N, a;
  const ex = [R[0], R[3], R[6]], ey = [R[1], R[4], R[7]], ez = [R[2], R[5], R[8]], put = (x, y, z, nx, ny, nz) => { for (let q = 0; q < 3; q++) { P[a + q] = s[q] + ex[q] * x + ey[q] * y + ez[q] * z; N[a + q] = ex[q] * nx + ey[q] * ny + ez[q] * nz; } a += 3; };      // x, y: in the plane across the gutter, as the back half has them
  const H = [[c, n, n, -c, ta], [1, 0, 0, 1, tb]], on = (h, x, y, z, nx, ny, nz) => put(h[0] * x + h[2] * y, h[1] * x + h[3] * y, z, h[0] * nx + h[2] * ny, h[1] * nx + h[3] * ny, nz);      // a half: x from the gutter, y out of the open page
  const at = OB.m.map(m => m.geometry.attributes); P = at[0].position.array; N = at[0].normal.array; a = i * OB.nL * 3;
  for (const h of H) { const x0 = X0 + o, x1 = W + o * 0.5, y0 = -h[4], y1 = y0 + bt; for (const [q, nx, ny, nz] of [[[x0, y0, -zb, x1, y0, -zb, x1, y0, zb, x0, y0, zb], 0, -1, 0], [[x0, y1, -zb, x1, y1, -zb, x1, y1, zb, x0, y1, zb], 0, 1, 0], [[x1, y0, -zb, x1, y1, -zb, x1, y1, zb, x1, y0, zb], 1, 0, 0], [[x0, y0, -zb, x0, y1, -zb, x0, y1, zb, x0, y0, zb], -1, 0, 0], [[x0, y0, -zb, x1, y0, -zb, x1, y1, -zb, x0, y1, -zb], 0, 0, -1], [[x0, y0, zb, x1, y0, zb, x1, y1, zb, x0, y1, zb], 0, 0, 1]]) for (let j = 0; j < 12; j += 3) on(h, q[j], q[j + 1], q[j + 2], nx, ny, nz); }
  { const p = H.map(h => [h[0] * (X0 + o) - h[2] * h[4], h[1] * (X0 + o) - h[3] * h[4]]), dx = p[1][0] - p[0][0], dy = p[1][1] - p[0][1], l = Math.hypot(dx, dy) || 1; let mx = dy / l, my = -dx / l; if (mx * (c + 1 + n) + my * (n + 1 - c) > 0) { mx = -mx; my = -my; } const bow = X0 * Math.cos(Math.min(Math.PI, th) / 2);      // the back: a bow outwards when shut, flat when open
    for (const sd of [1, -1]) for (const z of [-zb, zb]) for (let j = 0; j < 6; j++) { const u = j / 5, b = Math.sin(Math.PI * u), g = Math.cos(Math.PI * u) * Math.PI * bow / l, sx = mx - dx / l * g, sy = my - dy / l * g, m = 1 / Math.hypot(sx, sy), e = sd > 0 ? 0 : -0.0008; put(p[0][0] + dx * u + mx * (bow * b + e), p[0][1] + dy * u + my * (bow * b + e), z, sx * m * sd, sy * m * sd, 0); } }
  const Y = (h, u, d) => plain ? 0 : k * (-Math.min(ta * 0.7, tb * 0.7, 0.010) * Math.exp(-u * 11) + 0.0065 * up * Math.sin(Math.PI * Math.pow(u, 0.75))), xe = W - 0.0036 + o * 0.5, x1 = 0;
  P = at[1].position.array; N = at[1].normal.array; a = i * OB.nG * 3;
  for (const h of H) { const lo = -h[4] + bt; for (const z of [-1, 1]) { for (let j = 0; j <= S; j++) on(h, x1 + (xe - x1) * j / S, lo, z * zp, 0, 0, z); for (let j = 0; j <= S; j++) on(h, x1 + (xe - x1) * j / S, Math.max(lo, Y(h, j / S)), z * zp, 0, 0, z); } const y = Math.max(lo, Y(h, 1)); on(h, xe, lo, -zp, 1, 0, 0); on(h, xe, lo, zp, 1, 0, 0); on(h, xe, y, zp, 1, 0, 0); on(h, xe, y, -zp, 1, 0, 0); }
  P = at[2].position.array; N = at[2].normal.array; a = i * OB.nP * 3;
  for (const h of H) for (const z of [1, -1]) for (let j = 0; j <= S; j++) { const u = j / S, e = 0.01, d = (Y(h, Math.min(1, u + e)) - Y(h, Math.max(0, u - e))) / ((Math.min(1, u + e) - Math.max(0, u - e)) * (xe - x1)), m = 1 / Math.hypot(1, d); on(h, x1 + (xe - x1) * u, Math.max(-h[4] + bt, Y(h, u)), z * zp, -d * m, m, 0); }
  const beat = plain ? 0 : Math.min(1, act) * Math.min(1, th); for (let q = 0; q < 3; q++) { // a leaf between the halves
    const w = (q + 1) / 4, f0 = beat < 0.03 ? -1 : th * ((q === 0 ? 0.02 : q === 2 ? 0.98 : leaf > 102 ? 0.98 : 0.02) * (1 - beat) + w * beat) + 0.22 * beat * Math.sin(t * 21 + q * 2.1 + leaf), b = 0.75 * beat * Math.sin(t * 15 + q * 1.7 + leaf); let x = 0, y = 0, f = Math.max(0.01, Math.min(th - 0.01, f0)), l = []; if (f0 < 0) { for (let j = 0; j < 18; j++) put(0, 0, 0, 0, 1, 0); continue; }
    for (let j = 0; j <= S; j++) { l.push([x, y, f]); const g = Math.max(0.005, Math.min(th - 0.005, f + b * (j / S - 0.3))); x += Math.cos(g) * (xe - 0.004) / S; y += Math.sin(g) * (xe - 0.004) / S; } for (const z of [1, -1]) for (const [px, py, g] of l) put(px, py, z * zp, -Math.sin(g), Math.cos(g), 0);
  }
}
// The light asks a drawn thing which side, floor and segment it is in, by its own place: so the open books of one stretch of gallery are one group of draws, measured from its middle. All groups share the shapes
function obGroup(g) { if (OB.grp[g]) return OB.grp[g]; return OB.grp[g] = !g ? OB.m : OB.m.map(m => { const q = new THREE.BufferGeometry(); for (const a in m.geometry.attributes) q.setAttribute(a, m.geometry.attributes[a]); q.setIndex(m.geometry.index); const c = new THREE.InstancedMesh(q, m.material, 1); c.setMatrixAt(0, new THREE.Matrix4()); c.frustumCulled = false; c.raycast = () => { }; c.userData.per = m.userData.per; return c; }); }
// what looseDraw() (carry.js) hands over: every loose book that is not simply flat. e: { s, leaf, id, rest, act, t }; the rest of them go into the plain shapes
function obDraw(l) {
  OPENS.l.length = 0;
  if (!l.length && !OB.m && !LOOSE.warm) return; const ms = obInit(), flat = SAFE.on || LK.q.uq === 0; if (flat !== OB.flat) { OB.flat = flat; OB.key.length = 0; } let a = Infinity, b = -1; for (const e of l) { const c = Math.floor(e.s[0] / G.segLen), f = Math.floor((e.s[1] + 0.31) / G.floorH), z = e.s[2] > 0 ? 1 : -1; e.o = [(c + 0.5) * G.segLen, f * G.floorH, z * wallZ()]; e.cell = c * 2000 + f * 4 + z; e.r = shiftS(e.s, -e.o[0], -e.o[1], -e.o[2]); } l.sort((x, y) => x.cell - y.cell || (y.rest ? 1 : 0) - (x.rest ? 1 : 0)); const n = Math.min(OB.cap, l.length);
  for (let i = 0; i < n; i++) { const e = l[i], key = e.rest ? e.id + '|' + e.o + '|' + e.s[0].toFixed(3) + '|' + e.s[1].toFixed(4) + '|' + e.s[2].toFixed(3) + '|' + e.s[7].toFixed(3) : ''; if (key && OB.key[i] === key) continue; OB.key[i] = key; const f = RAG.facing(e.s); obWrite(i, e.r, e.leaf, e.act || 0, e.t || 0, Math.max(0, Math.min(1, (f + 0.5) / 0.8))); a = Math.min(a, i); b = i; }
  for (let i = 0; i < n; i++) { const e = l[i]; e.i = i; if (!e.rest || e.leaf == null || RAG.kind(e.s) !== 'open') continue; const was = OPENS.had.get(e.id); if (was && was.key === OB.key[i]) e.geo = was.geo; else { if (was) shapesGo(was); OPENS.had.set(e.id, e); } e.key = OB.key[i]; OPENS.l.push(e); }
  if (OPENS.had.size > OPENS.l.length) for (const [id, w] of OPENS.had) if (!OPENS.l.some(e => e.id === id)) { shapesGo(w); OPENS.had.delete(id); }
  OB.n = n; let g = 0; for (let i = 0; i < n || g === 0; g++) { let j = i; while (j < n && (l[j].cell === l[i].cell || g === OB.groups - 1)) j++; obGroup(g).forEach((m, k) => { if (m.parent !== overlay) overlay.add(m); m.visible = n > 0 || !!LOOSE.warm; m.geometry.setDrawRange(i * m.userData.per, (j - i) * m.userData.per); if (n) { const e = m.instanceMatrix.array, o = l[i].o; if (e[12] !== o[0] || e[13] !== o[1] || e[14] !== o[2]) { e[12] = o[0]; e[13] = o[1]; e[14] = o[2]; m.instanceMatrix.needsUpdate = true; } } }); i = j; if (!n) { g++; break; } } for (; g < OB.grp.length; g++) for (const m of OB.grp[g]) m.visible = false;
  ms.forEach((m, k) => { if (b >= 0) for (const q of ['position', 'normal']) { const t = m.geometry.attributes[q], one = OB.n1[k] * 3; t.updateRange.offset = a * one; t.updateRange.count = (b - a + 1) * one; t.needsUpdate = true; } });
  if (OB.lines) obLines(l);
}
// ---------- real text on the pages (page-text.js, if it is there): every open book near by that lies with its pages up says so in every picture ----------
const OPENS = { l: [], had: new Map() };
function pagesFrame(s, M) { // +z out of the pages, +y to the head, x = 0 the gutter
  const R = RAG.mat(s.slice(3, 7), _ob.R), c = Math.cos(s[7]), n = Math.sin(s[7]); let x = n, y = 1 - c; const l = Math.hypot(x, y) || 1; x /= l; y /= l; const Z = [0, 3, 6].map(i => R[i] * x + R[i + 1] * y), Y = [-R[2], -R[5], -R[8]], X = [Y[1] * Z[2] - Y[2] * Z[1], Y[2] * Z[0] - Y[0] * Z[2], Y[0] * Z[1] - Y[1] * Z[0]];
  return M.set(X[0], Y[0], Z[0], s[0], X[1], Y[1], Z[1], s[1], X[2], Y[2], Z[2], s[2], 0, 0, 0, 1);
}
function pageShapes(e, i) { // its two pages as they are drawn, in that frame
  const m = OB.m[2].geometry.attributes, inv = pagesFrame(e.r, new THREE.Matrix4()).invert(), S = OB.S, out = {}; for (let h = 0; h < 2; h++) { const g = new THREE.BufferGeometry(), o = i * OB.nP + h * 18, cut = (a, z) => new THREE.BufferAttribute(a.array.slice(o * z, (o + 18) * z), z), I = []; g.setAttribute('position', cut(m.position, 3)); g.setAttribute('normal', cut(m.normal, 3)); g.setAttribute('uv', cut(m.uv, 2)); g.setAttribute('color', cut(m.color, 3)); g.applyMatrix4(inv);
    for (let j = 0; j < S; j++) h ? I.push(j, j + 1, j + 10, j, j + 10, j + 9) : I.push(j, j + 10, j + 1, j, j + 9, j + 10); g.setIndex(I); out[h ? 'R' : 'L'] = g; } return out;
}
const realPages = () => typeof pageText !== 'undefined' && pageText.offer ? pageText : null;      // without that module the name is only the reader's page element
function shapesGo(e) { if (e.geo) { e.geo.L.dispose(); e.geo.R.dispose(); e.geo = null; } const t = realPages(); if (t) t.free(e.id); }
function pagesOffer() { // every picture
  const t = realPages(); if (!t || !overlay) return; for (const e of OPENS.l) { const d = Math.hypot(e.s[0] - camera.position.x, e.s[1] + fallQ.off - camera.position.y, e.s[2] - camera.position.z); if (d > 12) continue; if (d < 5 && !e.geo) { e.geo = pageShapes(e, e.i); const w = OPENS.had.get(e.id); if (w) w.geo = e.geo; } pagesFrame(e.s, e.M || (e.M = new THREE.Matrix4())).premultiply(overlay.matrixWorld); t.offer({ id: e.id, book: e.book, left: 2 * e.leaf - 1, M: e.M, geo: e.geo }); }
}
// ---------- the knock, and the leaves in the air ----------
function knock(dist, speed, seed) { if (audio && audio.A && !THROW.buf) thudInit(); thud(dist, { wob: RAG.rnd(seed, 3), j: seed }, Math.min(1.2, speed / 4)); }
/*@dev*/
function obLines(l) { // dev: the two bodies of every book, as the solver has them
  const v = []; for (const e of l) { const C = RAG.corners(e.s, e.leaf); for (let h = 0; h < 2; h++) for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) if (!(i & b)) v.push(...C[h * 8 + i], ...C[h * 8 + (i | b)]); } const g = OB.lines.geometry; g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); if (OB.lines.parent !== overlay) overlay.add(OB.lines);
}
const RAGDEV = {
  bodies(on) { if (on && !OB.lines) { OB.lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xff3020, depthTest: false })); OB.lines.renderOrder = 9; OB.lines.frustumCulled = false; OB.lines.raycast = () => { }; } else if (!on && OB.lines) { if (OB.lines.parent) OB.lines.parent.remove(OB.lines); OB.lines = null; } LOOSE.dirty = true; return on; },
  some(n) { const s = sideOf(st.z), e = hereEntry(true), l = []; for (let i = 0; i < 400 && l.length < n; i++) { const v = (i * 37 + 400) % G.layout.perShelf, sh = i % G.layout.shelves; if (edgeBookExists(0, 0, s, sh, v) && !slotState(0, 0, s, sh, v).gap) { e.out.push({ side: s, shelf: sh, vol: v }); l.push(bookAt(0, 0, s, sh, v)); } } holes(e); relIndex(); return l; },      // real books from the shelves here
  start(b, seed, o) { const f = fwd(), h = k => RAG.rnd(seed, 80 + k), it = { kind: 'book', book: b, seed }; return dropItem(Object.assign(it, { q: (o && o.q) || handQ(_q1).toArray(), w: (o && o.w) || [8 * (h(0) - 0.5), 4 * (h(1) - 0.5), 8 * (h(2) - 0.5)] }), (o && o.p) || new THREE.Vector3(st.x + f.x * 0.45, st.y + 1.25, st.z + f.z * 0.45), (o && o.v) || new THREE.Vector3(f.x * (1.2 + 2 * h(3)) + h(4) - 0.5, 1 + h(5), f.z * (1.2 + 2 * h(3)) + h(6) - 0.5)); },
  ten() { RAGDEV.some(10).forEach((b, i) => setTimeout(() => RAGDEV.start(b, 1000 + i * 17 + ragSeed++), i * 260)); },
  open(want) { // tries seeds ahead until one comes to lie as wanted, a step before you; then it falls
    want = want || 'open'; const f = fwd(), l = Math.hypot(f.x, f.z) || 1, p = [st.x + f.x / l * 0.75, st.y + 1.1, st.z + f.z / l * 0.75], b = RAGDEV.some(1)[0]; if (!b) return null; const W = { boxes: ragBoxes(), ridges: RW.ridges, books: lyingPlates() };
    for (let k = 0; k < 400; k++) { const seed = 5000 + k + ragSeed, h = j => RAG.rnd(seed, 80 + j), q = _q1.setFromEuler(_e1.set(1.6 * (h(7) - 0.5), st.yaw + 0.5 * (h(8) - 0.5), 3 * (h(9) - 0.5), 'YXZ')).toArray(), w = [6 * (h(0) - 0.5), 3 * (h(1) - 0.5), 6 * (h(2) - 0.5)], v = [0.3 * (h(3) - 0.5), 0.5, 0.3 * (h(4) - 0.5)], open = 4 + 8 * h(5), B = RAG.make({ p, q, v, w, seed, open }), K = RAG.track(B, W, 6), s = RAG.at(K, Infinity); if (RAG.kind(s) !== want) continue;
      if (want === 'open') { const y = _c1.set(0, 0, -1).applyQuaternion(_q2.set(s[3], s[4], s[5], s[6])); if (y.x * f.x / l + y.z * f.z / l < 0.8) continue; }      // the right way round for you
      ragSeed += k + 1; const it = { kind: 'book', book: b, seed, q, w, open }; dropItem(it, _c2.fromArray(p), _c1.fromArray(v)); return it; } return null;
  },
  RAG, OB, OPENS, NB: () => NB, tick: ragTick, all: ragAll, state: itemState, left: leftState, sec: thrownSec, boxes: ragBoxes, ridges: () => { ragBoxes(); return RW.ridges; }, plates: lyingPlates
};
window.BabelRag = RAGDEV;
/*@/dev*/
