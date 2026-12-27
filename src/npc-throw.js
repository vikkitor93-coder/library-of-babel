// =====================================================================
// People who search: some of the people in the library (THROW.part of them, from their seed) stand at a shelf, take a book, leaf through it, find nothing but
// letters, and toss it over the shoulder; then the next one. It is one more activity of the day plans (npc.js), 'search', made of rounds. A round is timed in
// real seconds (e.k = game minutes a second), and everything about it comes from the person and the plan step: whoever looks, whenever, sees the same.
// The books are the real ones of their places (NB.out, npc.js): out of the shelf from the pull on, on the floor after the throw, at most THROW.lie of them in
// one rest area. The oldest go back to the shelf when nobody looks. One in eight or so goes over the railing. How each of them flies, flaps, falls and lies: ragbook.js and ragdraw.js.
// =====================================================================
const THROW = { part: 0.17, lie: 12, over: 0.13, buf: null, forced: new Set() };
const throwsBooks = p => THROW.forced.has(p.key + '|' + p.i) || hash01(p.seed, 7300) < THROW.part;
const SR_T = { reach: 1.1, pull: 0.7, open: 0.7, shake: 1.2, wind: 0.5, toss: 0.42, lower: 0.8 }, REL_AT = 0.85;   // seconds; REL_AT: the hand lets go at this part of the toss
const SPOT = [[0, 0], [0.28, 0], [-0.12, 0], [0.12, -1], [0.3, 0], [-0.05, -1]];   // where the hand goes: to the right, and which shelf from the one at shoulder height
const SR_ROOT = d => ({ ryaw: 0.75, root: [0.03, d.hipH, 0.16] });
const SR = {
  stand: d => STAND(d),
  reach: v => d => Object.assign(STAND(d), { neck: [SPOT[v][1] ? -0.35 : 0.1, -0.12, 0], armR: { t: [0.12 + SPOT[v][0], reachY() + SPOT[v][1] * (SEGT.shelvesOf(TPL).params.pitch || 0.457), -0.5], f: 'act', pole: [1, -0.5, 0.3] } }),
  pull: SH_PULL,
  read: d => Object.assign(STAND(d), READ_ARMS(d, 0.335, -0.30), SR_ROOT(d), { neck: [-0.55, 0, 0], book: 2 }),
  wind: d => Object.assign(STAND(d), SR_ROOT(d), { neck: [-0.12, 0, 0], armR: { t: [0.17, 0.27 * d.h, -0.32], f: 'pelvis' }, book: 1, sw: 0.3 }),
  follow: d => Object.assign(STAND(d), SR_ROOT(d), { pitch: 0.05, neck: [0, -0.12, 0], armR: { t: [0.36, 0.67 * d.h, 0.17], f: 'pelvis', pole: [0.4, 0.3, -1] }, book: 1 })
};
ACTS.search = { w: 0, pose: 'search', in: [], hold: STAND, out: [], stay: [120, 300], play: searchPose };
DOING.search = 'looking for something in the books'; HANDS.search = HANDS.reach;
const srKey = (p, e, n, v) => { const c = e.js, id = 's' + n + (v == null ? '' : v); return c[id] || (c[id] = resolve((v == null ? SR[n] : SR[n](v))(p.d), p.d, e.A)); };
// the book in the right hand of a pose: its middle and how it is turned, in the segment (side 0)
function bookInHand(p, js) { const m = handM(p, js), e = m.elements, c = new THREE.Vector3().setFromMatrixPosition(m); for (let i = 0; i < 3; i++) c.setComponent(i, c.getComponent(i) + e[i] * CBOOK[0] + e[4 + i] * CBOOK[1]); return { c, q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(m)) }; }
// all rounds of one stay, in seconds from its start
function rounds(p, e) {
  if (e.cy && e.cy.a === e.tA && e.cy.b === e.t1) return e.cy; const L = [], S = spots(), len = (e.t1 - e.tA) / e.k, base = (p.seed ^ Math.imul(Math.floor(e.tA * 64) + 11, 0x2c1b3c6d)) | 0; L.a = e.tA; L.b = e.t1;
  const from = e.js.let || (e.js.let = bookInHand(p, blendJS(newJS(), srKey(p, e, 'wind'), srKey(p, e, 'follow'), smooth(REL_AT))));
  for (let j = 0, t = 0; j < 4000; j++) {
    const h = k => hash01(base + j * 131, 7310 + k), c = { j, t0: t, v: Math.floor(h(0) * SPOT.length), leaf: e.quick && !j ? 2 : 8 + 14 * h(1), page: 1.1 + 1.3 * h(2), no: h(3) < 0.5, over: !p.room.low && h(4) < THROW.over, from, stood: e.A };
    c.reach = t + (e.quick && !j ? 0.2 : 0.8 + 1.4 * h(5)); c.pull = c.reach + SR_T.reach; c.on = c.pull + unSmooth(0.04) * SR_T.pull; c.open = c.pull + SR_T.pull; c.read = c.open + SR_T.open; c.shake = c.read + c.leaf; c.wind = c.shake + SR_T.shake; c.toss = c.wind + SR_T.wind; c.rel = c.toss + REL_AT * SR_T.toss; c.lower = c.toss + SR_T.toss; c.rest = c.lower + SR_T.lower;
    c.wob = h(8) * 6.283; c.seed = (base + j * 7919) | 0; c.ry = 0; c.mates = L.slice(j - j % 6); c.floor = 0;
    if (c.over) { c.v0 = [0.5 * (h(9) + 0.1), 2.8 + 0.5 * h(10), 4.1 + 0.6 * h(11)]; c.fly = Infinity; c.vy = c.v0[1]; c.at = [e.A.x, -60, 0]; c.land = c.rel + 4.5; }
    else { // where it is meant to come to lie: behind them (they stand half turned: past the right shoulder), six places each in three stretches in turn. So no throw needs to know more than the five before it
      const n = [0, 3, 4, 1, 2, 5][j % 6], x = e.A.x + 0.72 + [0, 1.9, 0.95][Math.floor(j / 6) % 3] + (n & 1) * 0.46 + 0.1 * (h(9) - 0.5), z = Math.min(S.R - 0.45, e.A.z + 0.70 + (n >> 1) * 0.42 + 0.1 * (h(10) - 0.5)); c.aim = [x, z]; c.vy = 0.9 + 0.9 * h(11); c.fly = 0.7; c.at = [x, floorTop(z) + BH, z]; c.land = c.rel + 2; }      // at, ry, fly, land: a guess until it is worked out (throwing, ragdraw.js)
    c.end = Math.max(c.rest + (e.quick && !j ? 3 : 3 + 16 * h(13)), c.land + 1); if (Math.max(c.rest, c.land) + 0.5 > len) break; L.push(c); t = c.end;
  }
  return e.cy = L;
}
function roundAt(L, s) { let a = 0, b = L.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (L[m].t0 <= s) a = m; else b = m - 1; } return b < 0 ? null : L[a]; }
// where the thrown book is, t seconds after it left the hand: o.p its middle, o.q (segment, side 0)
const _tb = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: null };
function bookFlight(c, t, o) { const s = o.s = RAG.at(c.K, t); o.p.fromArray(RAG.mid(s, c.fold)); o.q.set(s[3], s[4], s[5], s[6]); return o; }
// a reader who lets the book fall at the end (e.toss): one throw, near where they stood
function tossRound(p, e, day) {
  if (e.tc) return e.tc; const js = newJS(), at = e.tRel; poseAt(p, 360 + day * 1440 + at - 0.02 * e.k, js); const from = bookInHand(p, js), a = e.tossAt, S = spots();
  return e.tc = { j: 0, seed: (p.seed ^ Math.imul(Math.floor(e.tA * 64) + 5, 0x3c6ef35f)) | 0, from, aim: [a[0], a[1]], vy: 0.9, floor: e.A.y || 0, rel: (at - e.tA) / e.k, land: (e.tLand - e.tA) / e.k, fly: 0.6, over: false, at: [a[0], floorTop(a[1]) + BH, a[1]], ry: e.tossR, mates: [], man: [0, 0], reader: true };
}
// the pose u game minutes into the stay
function searchPose(p, e, js, u, st0, day) {
  const s = u / e.k, c = roundAt(rounds(p, e), s), K = (n, v) => srKey(p, e, n, v), until = t => { st0.until = e.tA + t * e.k; }; st0.until = 0; if (!c || s >= c.end) { copyJS(js, K('stand')); st0.until = e.t1; return; }
  const go = (a, b, t0, d) => blendJS(js, a, b, smooth((s - t0) / d)); st0.round = c;
  if (s < c.reach) { copyJS(js, K('stand')); until(c.reach); }
  else if (s < c.pull) go(K('stand'), K('reach', c.v), c.reach, SR_T.reach);
  else if (s < c.open) go(K('reach', c.v), K('pull'), c.pull, SR_T.pull);
  else if (s < c.read) go(K('pull'), K('read'), c.open, SR_T.open);
  else if (s < c.wind) { // page after page, the eyes going down it; then the head says no
    copyJS(js, K('read')); const t = s - c.read, end = smooth((c.shake - s) / 0.6), tp = t % c.page; js.turn = s < c.shake && t > 0.5 && tp < 0.5 && t - tp + 0.5 < c.leaf ? tp / 0.5 : -1; let nod = 0.05 * Math.sin(t * 6.283 / c.page) * smooth(t) * end, yaw = 0;
    if (s >= c.shake) { const w = s - c.shake, env = Math.sin(Math.PI * Math.min(1, w / SR_T.shake)); if (c.no) yaw = 0.26 * Math.sin(w * 10.5) * env; else { nod = 0.5 * env; yaw = 0.12 * env; } } else until(c.shake);   // it shakes, or looks up to the ceiling
    js.q[0].multiply(_qq[2].setFromEuler(_eu.set(nod, yaw, 0, 'YXZ'))); }
  else if (s < c.toss) go(K('read'), K('wind'), c.wind, SR_T.wind);
  else if (s < c.lower) go(K('wind'), K('follow'), c.toss, SR_T.toss);
  else if (s < c.rest) go(K('follow'), K('stand'), c.lower, SR_T.lower);
  else { copyJS(js, K('stand')); const t = s - c.rest, w = smooth(t / 1.2) * smooth((c.end - s) / 1.2); js.q[0].multiply(_qq[2].setFromEuler(_eu.set(0.22 * Math.sin(t * 0.9 + c.wob) * w, 0.5 * Math.sin(t * 0.7) * w, 0, 'YXZ'))); if (s > c.land) until(c.end); }   // along the shelves, for the next one
  if (s >= c.rel) { js.book = 0; if (s < c.land + 0.15) { const id = searchId(p, day, p._k, c.j); if (!NB.taken.has(id)) { js.book = 3; st0.thrown = { id, c, t: s - c.rel }; } } }
}
const searchId = (p, day, k, j) => p.key + '|' + p.i + '|' + day + '|' + k + '|' + j;
// ---------- the books of it (npcBooks, npc.js) ----------
// the rounds of one plan step that count at minute m: { id, p, e, c, t, lying, fell }, the last ones first; returns when the next thing happens
function searchBooks(p, e, day, k, m, had, L) {
  const R = rounds(p, e), s = (m - e.tA) / e.k; let next = Infinity, n = 0;
  for (let j = R.length - 1; j >= 0; j--) { const c = R[j]; if (c.on > s) { next = c.on; continue; } if (s < c.land) next = Math.min(next, c.land); const id = searchId(p, day, k, j); if (++n > THROW.lie && !had.has(id)) { if (n > THROW.lie + 24) break; continue; } if (!NB.taken.has(id)) L.push({ id, p, e, c, t: e.tA + c.rel * e.k, lying: s >= c.land && !c.over, fell: s >= c.land && c.over }); }
  return e.tA + next * e.k;
}
// of one rest area: the newest stay, an older one only as long as somebody looks at it
function searchLeave(L, had, si, fi, side) {
  if (!L.length) return L; L.sort((a, b) => b.t - a.t); return L.filter((x, i) => i < THROW.lie || (had.has(x.id) && x.lying && inSight(lyingAt(x.c.at, si, fi, side)))).reverse();
}
const lyingAt = (a, si, fi, side) => [(side ? G.segLen - a[0] : a[0]) + si * G.segLen, a[1] + fi * G.floorH, side ? -a[2] : a[2]];
function inSight(a) { if (!camera) return false; const c = camera.position; if (Math.abs(a[1] - c.y) > G.floorH || Math.hypot(a[0] - c.x, a[2] - c.z) > 40) return false; _sph.center.set(a[0], a[1], a[2]); _sph.radius = 0.3; return _frus.intersectsSphere(_sph); }
// ---------- the player in the way, and the sound ----------
function searchTick(e, ox, oy) { // after somebody who searches has been posed
  const q = e.state.thrown, c = e.state.round; if (!c) return;
  if (audio && audio.A && !THROW.buf) thudInit();
  if (!q) return; if (!c.K) { const n = NB.out.find(b => b.id === q.id); if (!n) return; ragNow(n); }
  if (e.heard !== q.id) { e.heard = q.id; e.heardN = 0; } while (e.heardN < c.K.hits.length && q.t >= c.K.hits[e.heardN][0]) { const h = c.K.hits[e.heardN++]; if (q.t < h[0] + 0.4 && !NPC.frozen) knock(Math.sqrt(e.d3), h[1], c.seed + e.heardN); }
  if (c.K.l[7 + 8 * Math.min(c.K.n - 1, 20)] > 0.6 && q.t < 0.3 && e.beat !== q.id && !NPC.frozen) { e.beat = q.id; leavesBeat(Math.sqrt(e.d3), c.seed); }
  if (e.d3 > 25 || q.t < 0.12 || q.t > (c.over ? 0.6 : c.fly)) return;
  bookFlight(c, q.t, _tb); const w = _tb.p.applyMatrix4(e.cM), x = w.x + ox, y = w.y + oy, z = w.z, dx = x - st.x, dz = z - st.z, l = Math.hypot(dx, dz); if (l > 0.36 || y < st.y || y > st.y + 1.8 || st.fly) return;
  const n = NB.out.find(b => b.id === q.id); if (!n) return;   // it bounces off you: from now on it is a loose thing like those you throw yourself
  const b = bookAt(n.si, n.fi, n.side, n.shelf, n.vol), E = entryAt(b.floor, b.seg, b.side, true, b.r); NB.taken.add(n.id); NB.slots.delete(n.id); E.out.push({ side: n.side, shelf: n.shelf, vol: n.vol }); holes(E); relIndex();
  const nx = l > 0.02 ? dx / l : 0, nz = l > 0.02 ? dz / l : Math.sign(z) || 1, r = 0.4, to = new THREE.Vector3(st.x + nx * r, y, st.z + nz * r), s = sideState(_tb.s, n.si, n.fi, n.side), at = RAG.mid(s, c.fold); s[0] += to.x - at[0]; s[1] += to.y - at[1]; s[2] += to.z - at[2]; dropItem({ kind: 'book', book: b, s, q: s.slice(3, 7), leaf: c.fold, open: 0, w: [2 * nz, 1, -2 * nx] }, to, new THREE.Vector3(nx * 0.9, 0.4, nz * 0.9)); npcBooks(true); hidePart(e);
}
function hidePart(e) { setPart('cbook', e.idx, _Z); e.fresh = true; e.state.thrown = null; }
// a book on a carpet: a short dull knock, never twice the same; the noise in it is made once
function thudInit() { const A = audio.A, n = Math.floor(A.sampleRate * 0.22), b = THROW.buf = A.createBuffer(1, n, A.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) { const t = i / A.sampleRate; d[i] = ((Math.random() * 2 - 1) * 0.6 + Math.sin(t * 6.283 * 78) * 0.7) * Math.exp(-t * 26) * Math.min(1, t * 900); } }
function leavesBeat(dist, seed) { // leaves in the air: the same noise, thin and quick
  if (!THROW.buf || !T.sound || dist > 10) return; const A = audio.A, v = 0.10 * Math.pow(1 - dist / 10, 2); for (let i = 0; i < 5; i++) { const s = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain(), r = RAG.rnd(seed, 90 + i); s.buffer = THROW.buf; s.playbackRate.value = 2.6 + r; f.type = 'highpass'; f.frequency.value = 1300 + 900 * r; g.gain.value = v * (1 - i * 0.16); s.connect(f); f.connect(g); g.connect(audio.bus.water); s.start(A.currentTime + 0.02 + i * (0.06 + 0.015 * r)); }
}
function thud(dist, c, k0) {
  THROW.thuds = (THROW.thuds || 0) + 1; if (!THROW.buf || !T.sound || dist > 14) return; const A = audio.A, v = 0.5 * (k0 == null ? 1 : k0) * Math.pow(1 - dist / 14, 2), r = hash01(Math.floor(c.wob * 1e6), c.j);
  for (const [at, k] of [[0, 1]]) { const s = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain(); s.buffer = THROW.buf; s.playbackRate.value = 0.8 + 0.4 * r + (k < 1 ? 0.15 : 0); f.type = 'lowpass'; f.frequency.value = 300 + 260 * r; g.gain.value = v * k * (0.8 + 0.4 * r); s.connect(f); f.connect(g); g.connect(audio.bus.water); s.start(A.currentTime + at); }
}
/*@dev*/
// dev: the plan of one person from now on: they search at x (null: where they are, or the nearest shelf). first: seconds until the first round begins, quick: the first round is short
NPCDev.search = (p, x, o) => {
  o = o || {}; const { e: was, m, d } = npcFind(p, npcTime()), plan = dayPlan(p, d), k = plan.indexOf(was), S = spots(), s = npcState(p, npcTime()); if (k < 0) return null; const A = { x: x != null ? x : Math.max(4, Math.min(G.segLen - 4, s.x)), z: S.W + 0.85, y: 0, yaw: 0 };
  const e = mkEntry(p, 'search', x != null ? [A.x, A.z, 0, 0] : [s.x, s.z, s.y > 0.2 && s.z < S.W ? s.y : 0, s.yaw], A, m, (o.stay || 300) * npcScale(), () => 0.99); e.quick = !!o.quick; plan.length = k; const t = Math.min(1439, e.t1); e.t1 = Math.max(e.tA + 5, t);
  const sl = mkEntry(p, 'sleep', [A.x, A.z, 0, 0], approach('sleep', S, () => 0.5, p), e.t1, 0, () => 0.99); sl.t1 = 1440 + wakeAt(p, d + 1); plan.push(e, sl); p._k = 0; NPC.lastTime = null; npcBooks(true); return e;
};
NPCDev.throwNow = () => { // the nearest person on the walkway here
  if (npcGone()) return toast('People are switched off'), null; const e = NPC.list.filter(e => e.posed && e.fi === 0 && e.side === sideOf(st.z) && Math.abs(e.wz) < wallZ() - 0.1).sort((a, b) => a.d3 - b.d3)[0]; if (!e) return toast('Nobody on the walkway near here'), null;
  const s = NPCDev.search(e.p, null, { quick: true }), r = rounds(e.p, s)[0]; toast(e.p.name + ' throws one in ' + Math.round((s.tA - s.t0) / s.k + r.rel) + ' s'); return { e, s, r };
};
NPCDev.throwers = () => { // the test scene: three of them, side by side, and you behind them
  teleport(BM.S(0), BM.S(0), 0, { b: { k: 'o' }, df: 0, ds: 0 }, 40); BabelTime.set((BabelTime.day() - 1) * 1440 + 600); const k = valSeed(st.floor, 0) + '|' + valSeed(st.seg, 0) + '|0'; NPC.extra.delete(k); NPC.cache.delete(k); const n = 3 - peopleAt(0, 0, 0).length; if (n > 0) { NPC.extra.set(k, n); NPC.cache.delete(k); }
  const L = peopleAt(0, 0, 0).slice(0, 3); L.forEach((p, i) => { THROW.forced.add(p.key + '|' + p.i); NPCDev.search(p, 18 + i * 2.6, { stay: 500, quick: i === 1 }); }); NPC.dirty = true; Object.assign(st, { x: 16.2, z: -(railZ() + 0.55), y: 0.02, yaw: -0.95, pitch: -0.12 }); ensureSafe(); return L;
};
NPCDev.rounds = rounds; NPCDev.flight = (c, t, b) => { if (!c.K) runAll(throwing(c, b || { e: { A: c.stood || c.from.c }, si: 0, fi: 0, side: 0 })); bookFlight(c, t, _tb); return { p: _tb.p.toArray(), q: _tb.q.toArray(), s: _tb.s.slice() }; }; NPCDev.fly = b => ragNow(b); NPCDev.thrownAt = (b, t) => thrownState(b, t); NPCDev.THROW = THROW; NPCDev.step = () => npcBooks(false); NPCDev.pick = b => pickLeft(b); NPCDev.carry = () => CARRY.list; NPCDev.loose = () => [...CELLS.values()].flatMap(e => e.items.filter(i => i.kind === 'book')); NPCDev.gapAt = b => { const q = slotState(b.si, b.fi, b.side, b.shelf, b.vol); return q.gap ? gapText(q, b.vol) : ''; }; NPCDev.hasGap = b => GAPS.list.some(g => g[0] === b.si && g[1] === b.fi && g[2] === b.side && g[3] === b.shelf && g[4] === b.vol); NPCDev.throwsBooks = throwsBooks;
(function () {
  if (typeof document === 'undefined') return; const ref = document.getElementById('dNpcFreeze'); if (!ref) return;
  const b = (id, t, f) => { const x = document.createElement('button'); x.type = 'button'; x.id = id; x.textContent = t; x.onclick = f; ref.parentNode.appendChild(x); };
  b('dThrow', 'Throw a book now', () => { closeSheet('dev'); NPCDev.throwNow(); }); b('dThrow3', 'Three who throw books', () => { closeSheet('dev'); NPCDev.throwers(); });
  b('dRagTen', 'Ten falling books', () => { closeSheet('dev'); RAGDEV.ten(); }); b('dRagOpen', 'One that falls open before you', () => { closeSheet('dev'); if (!RAGDEV.open()) toast('Not here'); }); b('dRagBody', 'Show the bodies of books', e => { const on = RAGDEV.bodies(!OB.lines); e.target.classList.toggle('on', on); });
})();
/*@/dev*/
