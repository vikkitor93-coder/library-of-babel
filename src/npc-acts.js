// =====================================================================
// what people do with their hands and heads while they stay at something (eating, looking about, washing hands...).
// Plans are in game minutes (npc.js), but a movement has its own speed: it is timed in seconds, so it is the same at every
// frame rate and however fast the library's clock runs.
// =====================================================================
// seconds into the stay of one plan step: added up from the game time that has passed, at the clock's speed. It is kept with
// the step, so asking twice moves nothing on. After a jump in time it is worked out afresh.
function actSec(e, m) {
  if (e.gm === m) return e.gs; const r = BabelTime.rate, d = (m - e.gm) / r;
  if (!(r > 0)) { if (e.gs == null) e.gs = 0; } else if (d >= 0 && d < 2) e.gs += d; else e.gs = (m - e.tA - e.dIn) / r;
  e.gm = m; return e.gs;
}
const secLeft = (e, m) => { const r = BabelTime.rate; return r > 0 ? (e.t1 - e.tA - e.dOut - (m - e.tA)) / r : 1e9; };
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
