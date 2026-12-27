// =====================================================================
// what people do with their hands and heads while they stay at something (eating, looking about, washing hands...).
// Plans are in game minutes (npc.js), but a movement has its own speed: it is timed in seconds, so it is the same at every
// frame rate and however fast the library's clock runs.
// =====================================================================
// seconds into the stay of one plan step: added up from the game time that has passed, at the clock's speed. It is kept with
// the step, so asking twice moves nothing on. After a jump in time it is worked out afresh.
function actSec(e, m) {
  if (e.gm === m) return e.gs; const r = npcRate(), d = (m - e.gm) / r;
  if (!(r > 0)) { if (e.gs == null) e.gs = 0; } else if (d >= 0 && d < 2) e.gs += d; else e.gs = (m - e.tA - e.dIn) / r;
  e.gm = m; return e.gs;
}
const secLeft = (e, m) => { const r = npcRate(); return r > 0 ? (e.t1 - e.tA - e.dOut - (m - e.tA)) / r : 1e9; };
// one bite after another: up to the mouth, a short stop, down, then chewing with the hand at rest; now and then a look around.
// s seconds into the stay, len: how long the stay is (no bite is started that would not be finished). Returns how far the hand
// is up (0..1) and how the head moves
const _bite = { w: 0, nod: 0, turn: 0, n: 0 };
function eatAt(p, s, len) {
  const h = (k, j) => hash01(p.seed + k * 977, 7200 + j), pace = 0.85 + 0.3 * h(0, 0), o = _bite; o.w = o.nod = o.turn = 0; o.n = 0;
  let t = 0.5 + 1.5 * h(0, 1);
  for (let k = 1; k < 2000 && s >= t; k++) {
    const up = 1.05 + 0.35 * h(k, 2), stop = 0.3 + 0.3 * h(k, 3), down = 1.0 + 0.35 * h(k, 4), move = up + stop + down, look = h(k, 5) < 0.18;
    const chew = Math.max(look ? 5.5 : 4, Math.min(10, (4 + 4.5 * h(k, 6)) * pace + (look ? 2 : 0))), x = s - t;
    if (t + move <= len) { o.n = k; if (x < move) { o.w = x < up ? smooth(x / up) : x < up + stop ? 1 : smooth((move - x) / down); return o; } }
    const c = x - move; if (c >= 0 && c < chew) {
      o.nod = 0.03 * Math.sin(c * 6.9) * smooth(c / 0.6) * smooth((chew - c) / 1.2);
      if (look) o.turn = (h(k, 7) < 0.5 ? -0.6 : 0.6) * smooth((c - 0.6) / 1.1) * smooth((chew - 0.4 - c) / 1.1);
      return o; }
    t += move + chew;
  }
  return o;
}
ACTS.kiosk.anim = (p, e, js, sec, left) => {
  const b = eatAt(p, sec, sec + left), f = smooth(left / 0.7);
  blendJS(js, holdJS(p, e, false), holdJS(p, e, true), b.w * f);
  js.q[0].multiply(_qq[2].setFromEuler(_eu.set(b.nod * f, b.turn * f, 0, 'YXZ')));
};
// the others that move while they last: the same swing as before, in seconds, and eased in and out so that nobody's head or
// legs jump when they start or stop. rest: where the swing starts and ends (0 the first pose, 1 the second)
ACTS.dangle.rest = 0.5;
function actHold(p, e, js, sec, left) {
  const D = ACTS[e.act]; if (D.anim) return D.anim(p, e, js, sec, left);
  const rest = D.rest || 0, w = Math.max(0, Math.min(1, D.altW(sec + p.i * 1.7)));
  blendJS(js, holdJS(p, e, false), holdJS(p, e, true), rest + (w - rest) * smooth(sec) * smooth(left));
}
// the pose a stay ends on, from which getting up starts
function restJS(p, e) {
  const D = ACTS[e.act]; if (!D.rest) return holdJS(p, e, false);
  return e.js.hr || (e.js.hr = blendJS(newJS(), holdJS(p, e, false), holdJS(p, e, true), D.rest));
}
/*@dev*/
// dev: one press, one person in front of you doing the next activity, live (the pose viewer above holds them still)
const ACT_SHOW = ['kiosk', 'walk', 'stand', 'read', 'readSit', 'fountain', 'bath', 'sink', 'dangle', 'lean', 'stairs', 'sleep'];
NPCDev.live = act => {
  const walk = act === 'walk', S = spots(), r = NPCDev.show(walk ? 'stand' : act, 'hold', 0, walk ? { from: [20, S.laneA, 0], x: 30 } : {}), e = r.e;
  const shift = ((st.time - 360) % 1440 + 1440) % 1440 - (walk ? e.t0 : e.tA); e.t0 += shift; e.tA += shift; e.t1 += shift + 600; NPC.frozen = false;
  const x = walk ? 24 : e.A.x, y = walk ? 0 : e.A.y, z = walk ? S.laneA : r.pos[2];
  // where you stand and what you look at, from where they are: [dx, dz, look dx, how far down]
  const [dx, dz, ax, down] = { kiosk: [0.25, 1.25, -0.1, 0.45], sink: [-0.9, 1.0, 0.1, 0.45], bath: [1.1, 0.8, 0, 0.45], sleep: [0.3, 1.5, 1.4, 1.1], dangle: [1.6, -0.5, 0, 1], lean: [1.6, -0.5, 0, 0.45], stairs: [1.6, 0.8, 0, 1] }[act] || [1.6, 0.8, 0, 0.45];
  st.x = x + dx; st.z = z + dz; st.y = y + 0.02; st.yaw = Math.atan2(dx - ax, dz); st.pitch = -Math.atan2(down, Math.hypot(dx - ax, dz));
  return r;
};
(function () {
  const ref = typeof document !== 'undefined' && document.getElementById('dNpcFreeze'); if (!ref) return;
  const b = document.createElement('button'); b.type = 'button'; b.id = 'dNpcNext'; b.textContent = 'Show me a person: next activity'; let k = 0;
  b.onclick = () => { const a = ACT_SHOW[k++ % ACT_SHOW.length]; NPCDev.live(a); toast(a === 'walk' ? 'walking' : DOING[ACTS[a].pose]); };
  ref.parentNode.appendChild(b);
})();
/*@/dev*/
/*@dev*/
// dev: beside somebody who reads (the next one with every press; the clock goes on to a time when somebody does), what one is looking at, and the same pages in the reader (page-text.js)
NPCDev.readsAt = (p, t) => poseAt(p, t, _jsS, false) && _jsS.book === 2;
NPCDev.findReader = (k, act) => { // the k-th of the readings from now on: { p, t }
  const t0 = npcTime(); let n = 0; for (let t = t0; t < t0 + 1440; t += 2) for (const side of [0, 1]) for (const p of peopleAt(0, 0, side)) { const { e, m } = npcFind(p, t); if (act ? e.act !== act : !/^(read|readSit|search)$/.test(e.act)) continue; if (e._found === t0 || !NPCDev.readsAt(p, t) || !NPCDev.readsAt(p, t + 3 * npcScale())) continue; if (e.act !== 'search' && e.t1 - e.dOut - m < 25 * npcScale()) continue; e._found = t0; if (n++ === k) return { p, t, e }; } return null;
};
NPCDev.beside = (e, o) => { // you, looking at the open book of e (an entry of NPC.list). o.d: the eye alone, that far from the pages, straight before them
  o = o || {}; const m = new THREE.Matrix4(); NPC.parts[PI_.book].getMatrixAt(e.idx, m); m.premultiply(NPC.group.matrixWorld); const c = new THREE.Vector3(0, PG.BK.y0 + PG.BK.h / 2, 0.05).applyMatrix4(m), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(); m.extractBasis(X, Y, Z);
  if (o.along) { const n = new THREE.Vector3(Z.x, 0, Z.z).normalize(), q = c.clone().addScaledVector(n, o.along).addScaledVector(X, o.x || 0); q.y = o.y || 1.64; LK.view = { x: q.x, y: q.y, z: q.z, x0: st.x, z0: st.z }; const v = c.clone().sub(q); st.yaw = Math.atan2(-v.x, -v.z); st.pitch = Math.atan2(v.y, Math.hypot(v.x, v.z)); return c; }   // from so far behind them, at the height of somebody's eyes
  if (o.d) { const q = c.clone().addScaledVector(Z, o.d).addScaledVector(Y, o.up || 0).addScaledVector(X, o.x || 0); LK.view = { x: q.x, y: q.y, z: q.z, x0: st.x, z0: st.z }; const v = c.clone().sub(q); st.yaw = Math.atan2(-v.x, -v.z); st.pitch = Math.atan2(v.y, Math.hypot(v.x, v.z)); return c; }
  LK.view = null; const l = Math.hypot(Z.x, Z.z) || 1, s = Math.sign(c.z) || 1, ok = z => z * s > railZ() + 0.35 && z * s < wallZ() - 0.4, at = (a, b) => [c.x + Z.x / l * a + X.x * b, c.z + Z.z / l * a + X.z * b], q = [[0.5, 0.42], [0.5, -0.42], [0.3, 0.5], [0.3, -0.5], [0.1, 0.55], [0.1, -0.55]].map(([a, b]) => at(a, b)).find(q => ok(q[1])) || at(0.1, 0.6);
  Object.assign(st, { x: q[0], z: q[1] }); ensureSafe(); const dx = c.x - st.x, dz = c.z - st.z; st.yaw = Math.atan2(-dx, -dz); st.pitch = Math.atan2(c.y - (st.y + pl.eye), Math.hypot(dx, dz)); const k = 4 / (0.00211 * camera.projectionMatrix.elements[5] / camera.zoom * STILL.size() / camera.aspect / 2 / Math.max(0.2, Math.hypot(dx, dz, c.y - st.y - pl.eye))); lensTo([1, 2, 4].find(z => z >= k * 0.8) || 4, true); return c;   // as near as the binoculars must bring it for four dots a letter
};
NPCDev.reader = (k, act, o) => {
  if (npcGone()) return toast('People are switched off'), null; if (NPC.demo) NPCDev.clear(); const r = NPCDev.findReader(k || 0, act); if (!r) return toast('Nobody reads here today'), null; if (r.t > npcTime()) BabelTime.set(r.t);
  const s = npcState(r.p, npcTime()), v = new THREE.Vector3(s.x, 0, s.z).applyMatrix4(cellMatrix(0, 0, r.p.side)); Object.assign(st, { x: v.x, y: 0.02, z: v.z + (v.z > 0 ? -0.6 : 0.6) }); NPC.lastTime = null; npcRender(); npcBooks(true); const e = NPC.list.find(e => e.p === r.p); if (!e || !e.bookOpen) return null; NPCDev.beside(e, o); return e;
};
NPCDev.LK = LK; NPCDev.title = p => aimTitle({ person: p }); NPCDev.bookOf = p => { const b = npcBookOf(p); return b && Object.assign(bookAt(b.si, b.fi, b.side, b.shelf, b.vol), { id: b.id }); }; NPCDev.left = e => npcLeft(e, npcBookOf(e.p).id); window.BabelPageText = pageText;
NPCDev.lookedAt = () => { const a = pageText.at(), q = pageText.S.cur; return a && { book: q.b, name: bookNo(q.b) + ' of shelf ' + (q.b.shelf + 1) + ', ' + sideName(q.b.side).toLowerCase(), pages: [a.left + 1, a.left + 2], state: a.state, dots: +q.w.px.toFixed(1), fine: pageText.FINE[q.fine], mb: +(pageText.memory() / 1e6).toFixed(1) }; };
(function () {
  const ref = typeof document !== 'undefined' && document.getElementById('dNpcFreeze'); if (!ref) return; let k = 0;
  const b = (id, t, f) => { const x = document.createElement('button'); x.type = 'button'; x.id = id; x.textContent = t; x.onclick = f; ref.parentNode.appendChild(x); return x; }, none = 'Look at the pages of a book that somebody reads';
  b('dRead', 'Beside a reader', () => { closeSheet('dev'); const e = NPCDev.reader(k++ % 6) || NPCDev.reader(0); if (e) toast(e.p.name + ' reads'); });
  b('dReadWhat', 'Which pages am I looking at?', () => { closeSheet('dev'); const a = NPCDev.lookedAt(); toast(a ? cap1(a.name) + ', pages ' + a.pages.join(' and ') + ' (' + a.state + ', ' + a.dots + ' dots a letter, drawn with ' + a.fine + ', ' + a.mb + ' MB)' : none, 6000); });
  b('dReadSame', 'The same pages in the reader', async () => { const a = NPCDev.lookedAt(); if (!a) return toast(none); closeSheet('dev'); await openBookAt(a.book, { page: a.pages[0] - 1 }); spreadSet(true); });
  const t = b('dReadOff', 'Real pages: on', () => { pageText.on = !pageText.on; t.textContent = 'Real pages: ' + (pageText.on ? 'on' : 'off'); });
})();
/*@/dev*/
