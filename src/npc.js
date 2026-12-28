// =====================================================================
// people: 2-4 per rest area (novella), the same people at the same place every visit (from the location and the day).
// Each follows a day plan driven by the in-game clock, so people out of sight cost nothing: their place is worked out
// from the time. Every plan step is: walk there along a path (real walking speed, speeding up and slowing down),
// then a few key poses to get into the activity (sit down, climb into bed...), the activity, and key poses to get out.
// Bodies are jointed (thigh/shin/foot, upper arm/forearm/hand); hands and feet are placed with two-bone IK where they
// must touch something (rail, shelf, book, floor). Drawn with one instanced mesh per body part.
// Time: plans are in game minutes; at the default clock (60x) one game minute is one real second, so the walking
// speed WALK (metres per game minute) is the real walking speed in m/s.
// Other speeds (time.js): what a body does takes real seconds, so every walk and every getting up or down is that many times longer or
// shorter in game minutes (npcScale). Above NPC_MAX the days fly past faster than anyone could live them: people then keep a clock of
// their own at that speed, and nobody runs.
// =====================================================================
const NPC = { frozen: false, frozenAt: 0, extra: new Map(), why: false, cache: new Map(), list: [], parts: null, frame: 0, bathBusy: false, greet: new Map(), demo: null, ms: 0, posed: 0 };
const SYL = ['an', 'be', 'cor', 'da', 'el', 'fen', 'ga', 'hal', 'in', 'jo', 'ka', 'li', 'mar', 'no', 'ol', 'pe', 'ra', 'sa', 'ti', 'ul', 've', 'wen', 'ya', 'zo', 'ri', 'mi', 'th', 'ast', 'ber', 'son'];
const SKIN = ['#e4b696', '#d8a580', '#c69069', '#aa7853', '#85543a', '#633e2b', '#deab8b', '#b7835e'], HAIR = ['#211c19', '#3a2a20', '#5f4430', '#94703f', '#cdb68a', '#a19c95', '#6a3522'], CLOTH = ['#66747f', '#8d7f66', '#5d6b59', '#83635b', '#a39c8d', '#4c5a6c', '#8a8670', '#6d5f52'];
const NK = { WALK: 1.3, ACC: 0.6, AMP: 0.36, CAP: 560, FLY: 0.45 }, CAP = NK.CAP;
// a number for "anchor + k" that is the same whichever anchor you start from, without copying huge numbers
function valSeed(s, k) {
  if (BM.isSmall(s)) return 'n' + (BM.sNum(s) + k);
  // memo per number object: near a digit carry each call costs a full add + hash of a number up to a million digits
  if (!s._vsm) Object.defineProperty(s, '_vsm', { value: new Map(), enumerable: false }); const hit = s._vsm.get(k); if (hit !== undefined) return hit;
  const v = valSeedRaw(s, k); s._vsm.set(k, v); return v;
}
function valSeedRaw(s, k) {
  let low = s.neg ? s.d[0] - k : s.d[0] + k, q;
  if (low >= 0 && low < 95) { if (!s._qh) Object.defineProperty(s, '_qh', { value: BM.hashRange(s.d, 1, s.d.length, 17).join('.'), enumerable: false }); q = s._qh; }
  else { // across a digit carry: the higher digits are the same for every k with the same carry, so they are added and hashed once per carry (the far figures ask for 80 floors each way)
    const c = Math.floor(low / 95); if (!s._qc) Object.defineProperty(s, '_qc', { value: new Map(), enumerable: false }); let e = s._qc.get(c);
    if (!e) { const t = BM.sAdd(s, k); e = { q: BM.hashRange(t.d, 1, t.d.length, 17).join('.'), neg: t.neg, ok: t.d[0] === low - 95 * c }; s._qc.set(c, e); if (!e.ok) { s._qc.delete(c); return (t.neg ? '-' : '+') + e.q + '.' + t.d[0]; } }
    return (e.neg ? '-' : '+') + e.q + '.' + (low - 95 * c); }
  return (s.neg ? '-' : '+') + q + '.' + low;
}
function strSeed(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 0x01000193); return h >>> 0; }
function hash01(a, b) { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 4294967296; }
let _sigMemo = null;
// the setting "People in the library". Off: nobody is there, near or far, and no book is out because of them (those you picked up stay yours).
// NPC.off is for the moment only (the fast fall, a measurement). The dev tools can still show a single person
const npcGone = () => !!NPC.off || (T.people === false && !NPC.demo);
function setPeople(on) { T.people = !!on; LS.set('tweaks', T); const s = $('sPeople'); if (s) s.checked = T.people; NPC.dirty = true; npcBooks(true); if (window.FP && FP.hall) FP.hall(); }
const NPC_MAX = 4;
function npcRate() { return Math.min(BabelTime.rate, NPC_MAX); }   // game minutes a real second, for people
function npcScale() { const r = npcRate(); if (r > 0) NPC.scale = Math.max(1 / 60, r); return NPC.scale || 1; }   // (time standing still: as they last were)
function npcSig() { const k = npcScale(); if (_sigMemo && _sigMemo.t === TPL && _sigMemo.g === G && _sigMemo.k === k) return _sigMemo.v; _sigMemo = { t: TPL, g: G, k, v: TPL.objects.length + '|' + G.segLen + '|' + G.walkway + '|' + G.chasm + '|' + k }; return _sigMemo.v; }
function peopleAt(fi, si, side) { // the residents of one rest area (same every visit)
  const key = valSeed(st.floor, fi) + '|' + valSeed(st.seg, si) + '|' + side, low = edgeLowA(fi, si); let p = NPC.cache.get(key); if (p) { if (p.length && p[0].room.low !== low) { p[0].room.low = low; p[0].room.days.clear(); }   // the edges were not known yet when they were made
    if (NPC.cache.size > 600) { NPC.cache.delete(key); NPC.cache.set(key, p); } return p; }   // kept in the order of use (the far figures ask for many)
  const r = BM.mulberry(strSeed(key)), mn = G.peopleMin != null ? G.peopleMin : 2, mx = Math.max(mn, G.peopleMax != null ? G.peopleMax : 4);
  const n = Math.max(0, mn + Math.floor(r() * (mx - mn + 1)) + (NPC.extra.get(key) || 0));
  p = []; const room = { key, low, people: p, days: new Map() };   // low: the lowest floor, without a railing
  for (let i = 0; i < n; i++) {
    const nm = SYL[Math.floor(r() * SYL.length)] + SYL[Math.floor(r() * SYL.length)] + (r() < 0.4 ? SYL[Math.floor(r() * SYL.length)] : '');
    const q = { i, key, name: nm[0].toUpperCase() + nm.slice(1), h: 1.55 + r() * 0.35, w: 0.85 + r() * 0.35, skin: SKIN[Math.floor(r() * SKIN.length)], hair: HAIR[Math.floor(r() * HAIR.length)], cloth: r() < 0.4 ? '#efe8d8' : CLOTH[Math.floor(r() * CLOTH.length)], bed: i % 7, seed: Math.floor(r() * 2 ** 31), side };
    Object.defineProperty(q, 'room', { value: room, enumerable: false }); Object.defineProperty(q, 'd', { value: npcDims(q), enumerable: false });
    p.push(q);
  }
  if (NPC.cache.size > 1600) for (const k of NPC.cache.keys()) { if (NPC.cache.size <= 1400) break; if (!(NPC.rooms && NPC.rooms.has(k))) NPC.cache.delete(k); }   // the least used go; never the rooms drawn now (npcSync knows them by these very lists)
  NPC.cache.set(key, p); return p;
}
function npcDims(p) {
  const h = p.h / 1.72, w = p.w;
  return { m: hash01(p.seed, 7060) < 0.5 ? 1 : -1, get sk() { const L = npcLook(p); return L.smock || L.skirt; },   // m: which side they lean to; sk: wears a smock or a skirt, so they sit with their knees together
    h, w, thigh: 0.43 * h, shin: 0.42 * h, ankle: 0.07 * h, hipH: 0.92 * h, shY: 0.5 * h, neckY: 0.56 * h, shX: 0.17 * w + 0.045, hipX: 0.085 * w, ua: 0.29 * h, fa: 0.25 * h, faIK: 0.29 * h, head: 0.11 * h };
}
// places in the rest area (segment-local, gallery side 0)
let _spots = null, _spotsSig = '';
function spots() {
  if (_spots && _spots.tpl === TPL && _spots.g === G) return _spots; // the template object is replaced on every change, so identity is enough
  const sig = npcSig();
  const W = -(G.chasm / 2 + G.walkway), R = -G.chasm / 2, mid = (W + R) / 2, bed = TPL.objects.filter(o => /Mattress$/.test(o.id)).map(o => eff(o, TPL).p);
  const k = TPL.objects.find(o => o.inter === 'kiosk'), kp = k ? eff(k, TPL).p : [2.3, 0, R - 0.55], inWall = !!k && k.type === 'dispenser';   // set into the bedroom's left wall, or a counter at the railing (old layouts)
  const hf = TPL.objects.find(o => o.id === 'hallFountain'), hp = hf ? eff(hf, TPL).p : [1.55, 0, W + 0.19];
  const toil = TPL.objects.find(o => o.inter === 'toilet'), tp = toil ? eff(toil, TPL).p : [2.05, 0, W - 14.25];
  const sk = TPL.objects.find(o => o.inter === 'sink'), sp = sk ? eff(sk, TPL).p : [4.78, 0, W - 12.2];
  _spots = { tpl: TPL, g: G, W, R, mid, bed, door: [2.3, W + 1.0], inside: [2.42, W - 0.7], aisleX: 2.42, bathDoor: [2.3, W - 10.2], bathIn: [2.3, W - 11.3], toilet: [tp[0], tp[2] + 0.75], sink: [sp[0] - 0.58, sp[2]], kiosk: inWall ? [kp[0] + 0.43, kp[2]] : [kp[0], kp[2] - 0.75], kioskInWall: inWall, fountain: [hp[0], hp[2] + 0.55], fountainZ: hp[2], stair: [0.8, W - 0.7], stairTop: [-0.4, W - 4.62, G.floorH / 2], laneA: W + 1.05, laneB: W + 1.35 };
  _spotsSig = sig; return _spots;
}
// ---------- paths ----------
function npcArea(q) { const S = spots(); if (q[1] >= S.W - 0.05) return 'walk'; if (q[0] < 1.5) return (q[2] || 0) > 0.5 ? 'stairTop' : 'stair'; return q[1] < S.W - 10.65 ? 'bath' : 'bed'; }
function route(a, b) { // waypoints [x, z, y] from a to b through the doorways (side 0 local)
  const S = spots(), W = S.W, P = [[a[0], a[1], a[2] || 0]], A = npcArea(a), B = npcArea(b), add = q => P.push([q[0], q[1], q[2] || 0]);
  const toWalk = { bed: [[S.aisleX, a[1]], S.inside, S.door], bath: [S.bathIn, S.bathDoor, [S.aisleX, W - 1.5], S.inside, S.door], stair: [[0.8, W - 0.6], [0.8, W + 0.6]], stairTop: [[S.stairTop[0], W - 4.3, S.stairTop[2]], [S.stairTop[0], W - 1.3, 0], [-0.3, W - 0.9], [0.8, W - 0.6], [0.8, W + 0.6]], walk: [] };
  const fromWalk = { bed: [S.door, S.inside, [S.aisleX, b[1]]], bath: [S.door, S.inside, [S.aisleX, W - 1.5], S.bathDoor, S.bathIn], stair: [[0.8, W + 0.6], [0.8, W - 0.6]], stairTop: [[0.8, W + 0.6], [0.8, W - 0.6], [-0.3, W - 0.9], [S.stairTop[0], W - 1.3, 0], [S.stairTop[0], W - 4.3, S.stairTop[2]]], walk: [] };
  if (A === B) {
    if (A === 'bed' && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > 0.3) { add([S.aisleX, a[1]]); add([S.aisleX, b[1]]); }
    else if (A === 'walk') walkLane(P, a, b);
    add(b); return dedupe(P);
  }
  const mids = (A === 'bed' && B === 'bath') ? [[S.aisleX, a[1]], [S.aisleX, W - 1.5], S.bathDoor, S.bathIn] : (A === 'bath' && B === 'bed') ? [S.bathIn, S.bathDoor, [S.aisleX, W - 1.5], [S.aisleX, b[1]]] : null;
  if (mids) mids.forEach(add);
  else { toWalk[A].forEach(add); const last = P[P.length - 1], first = fromWalk[B][0] || b; if (A !== 'walk' || B !== 'walk') walkLane(P, last, first); fromWalk[B].forEach(add); }
  add(b); return dedupe(P);
}
// along the walkway people keep to a lane (one for each direction), so they pass readers and each other
function walkLane(P, a, b) { const S = spots(); if (Math.abs(b[0] - a[0]) < 1.2) return; const lz = b[0] > a[0] ? S.laneA : S.laneB; P.push([a[0] + Math.sign(b[0] - a[0]) * 0.4, lz, 0], [b[0] - Math.sign(b[0] - a[0]) * 0.4, lz, 0]); }
function dedupe(P) { const o = [P[0]]; for (let i = 1; i < P.length; i++) { const q = o[o.length - 1]; if (Math.hypot(P[i][0] - q[0], P[i][1] - q[1], P[i][2] - q[2]) > 0.02) o.push(P[i]); } return o; }
function pathLen(P) { let l = 0; for (let i = 1; i < P.length; i++) l += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return l; }
function pathAt(e, f, out) { // point at distance f along the entry's path (x, z, y)
  const P = e.P, C = e.C; if (f <= 0) { out[0] = P[0][0]; out[1] = P[0][1]; out[2] = P[0][2]; return out; }
  let i = 1; while (i < P.length - 1 && C[i] < f) i++;
  const a = P[i - 1], b = P[i], sl = C[i] - C[i - 1] || 1, u = Math.min(1, Math.max(0, (f - C[i - 1]) / sl));
  out[0] = a[0] + (b[0] - a[0]) * u; out[1] = a[1] + (b[1] - a[1]) * u; out[2] = a[2] + (b[2] - a[2]) * u; return out;
}
// ---------- poses ----------
// joints: 0 neck, 1 shoulderL, 2 elbowL, 3 shoulderR, 4 elbowR, 5 hipL, 6 kneeL, 7 hipR, 8 kneeR, 9 ankleL, 10 ankleR
// A pose spec is made in an "activity frame": origin at the approach point (floor level), facing the activity (forward = -z),
// x to the right. root = pelvis (hip joint) position in that frame; ryaw turns the body; pitch tilts it (minus = lean forward,
// plus = lean back). Limbs: {e:[x,y,z], el} angles, or {t:[x,y,z], f:'act'|'floor'|'pelvis', pole} for IK, or {elb, t, f} to
// point the upper arm at a spot (elbow on a rail) and the forearm at another.
const V3 = () => new THREE.Vector3(), Q4 = () => new THREE.Quaternion();
const _v = [V3(), V3(), V3(), V3(), V3(), V3(), V3()], _qq = [Q4(), Q4(), Q4(), Q4()], _eu = new THREE.Euler(), DOWN = new THREE.Vector3(0, -1, 0), XAX = new THREE.Vector3(1, 0, 0), ONE = new THREE.Vector3(1, 1, 1);
function newJS() { return { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, q: Array.from({ length: 11 }, Q4), book: 0, sw: 0.5, cover: 0, item: 0, fly: -1, turn: null }; }
function actToLocal(A, x, y, z, out) { const c = Math.cos(A.yaw), s = Math.sin(A.yaw); out.set(A.x + x * c + z * s, (A.y || 0) + y, A.z - x * s + z * c); return out; }
function resolve(spec, d, A) {
  const js = newJS(), r = spec.root || [0, d.hipH, 0], pv = _v[0];
  actToLocal(A, r[0], r[1], r[2], pv); js.x = pv.x; js.y = pv.y; js.z = pv.z; js.yaw = A.yaw + (spec.ryaw || 0); js.pitch = spec.pitch || 0;
  js.book = spec.book || 0; js.sw = spec.sw == null ? 0.5 : spec.sw; js.cover = spec.cover || 0; js.item = spec.item || 0;
  const n = spec.neck || [0, 0, 0]; js.q[0].setFromEuler(_eu.set(n[0], n[1], n[2], 'YXZ'));
  const toPelvis = (t, f, out) => { // a target point into the pelvis frame
    if (f === 'pelvis') return out.set(t[0], t[1], t[2]);
    if (f === 'floor') { const c = Math.cos(js.yaw), s = Math.sin(js.yaw); out.set(js.x + t[0] * c + t[2] * s, (A.y || 0) + t[1], js.z - t[0] * s + t[2] * c); }
    else actToLocal(A, t[0], t[1], t[2], out);
    out.x -= js.x; out.y -= js.y; out.z -= js.z; out.applyAxisAngle(_v[6].set(0, 1, 0), -js.yaw).applyAxisAngle(XAX, -js.pitch); return out;
  };
  const limb = (L, side, arm, i1, i2) => {
    const q1 = js.q[i1], q2 = js.q[i2];
    if (!L || L.e) { const e = L ? L.e : [0, 0, arm ? side * 0.06 : 0]; q1.setFromEuler(_eu.set(e[0], e[1], e[2], 'XYZ')); q2.setFromAxisAngle(XAX, L ? (arm ? L.el || 0 : L.kn || 0) : (arm ? 0.2 : 0)); return; }
    const S = arm ? _v[1].set(side * d.shX, d.shY, 0) : _v[1].set(side * d.hipX, 0, 0), a = arm ? d.ua : d.thigh, b = arm ? d.faIK : d.shin + 0.02 * d.h;
    const T = toPelvis(L.t, L.f || 'act', _v[2]);
    let E;
    if (L.elb) { // upper arm towards an elbow spot (moved forward/back so the upper arm keeps its length)
      E = toPelvis(L.elb, L.f || 'act', _v[3]); const dx = E.x - S.x, dy = E.y - S.y, rem = a * a - dx * dx - dy * dy;
      if (rem > 0) { const dz = Math.sqrt(rem); E.z = Math.abs(S.z - dz - E.z) < Math.abs(S.z + dz - E.z) ? S.z - dz : S.z + dz; } else E.sub(S).setLength(a).add(S);
    } else {
      const D = _v[4].subVectors(T, S); let dist = D.length(); const u = D.normalize(); dist = Math.min(a + b - 1e-3, Math.max(Math.abs(a - b) + 1e-3, dist));
      const ca = (a * a + dist * dist - b * b) / (2 * a * dist), sa = Math.sqrt(Math.max(0, 1 - ca * ca));
      const pole = L.pole ? _v[5].set(L.pole[0] * (L.mirror === false ? 1 : side), L.pole[1], L.pole[2]) : arm ? _v[5].set(side * 0.5, -1, 0.5) : _v[5].set(0, 0.2, -1);
      pole.addScaledVector(u, -pole.dot(u)); if (pole.lengthSq() < 1e-6) pole.set(0, 0, -1); pole.normalize();
      E = _v[3].copy(S).addScaledVector(u, a * ca).addScaledVector(pole, a * sa);
    }
    const d1 = _v[4].subVectors(E, S).normalize(); q1.setFromUnitVectors(DOWN, d1);
    const d2 = _v[5].subVectors(T, E).normalize().applyQuaternion(_qq[0].copy(q1).invert()); q2.setFromUnitVectors(DOWN, d2);
  };
  limb(spec.armL, -1, true, 1, 2); limb(spec.armR, 1, true, 3, 4); limb(spec.legL, -1, false, 5, 6); limb(spec.legR, 1, false, 7, 8);
  // feet: flat on the ground unless a relative angle is given
  for (const [hi, ki, fi] of [[5, 6, 9], [7, 8, 10]]) {
    if (typeof spec.feet === 'number') js.q[fi].setFromAxisAngle(XAX, spec.feet);
    else js.q[fi].setFromAxisAngle(XAX, js.pitch).multiply(js.q[hi]).multiply(js.q[ki]).invert();
  }
  return js;
}
function copyJS(o, a) { o.x = a.x; o.y = a.y; o.z = a.z; o.yaw = a.yaw; o.pitch = a.pitch; for (let i = 0; i < 11; i++) o.q[i].copy(a.q[i]); o.book = a.book; o.sw = a.sw; o.cover = a.cover; o.item = a.item; o.fly = -1; o.turn = null; return o; }
function angLerp(a, b, u) { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return a + d * u; }
function blendJS(o, a, b, u) {
  if (u <= 0) return copyJS(o, a); if (u >= 1) return copyJS(o, b);
  o.x = a.x + (b.x - a.x) * u; o.y = a.y + (b.y - a.y) * u; o.z = a.z + (b.z - a.z) * u; o.yaw = angLerp(a.yaw, b.yaw, u); o.pitch = a.pitch + (b.pitch - a.pitch) * u;
  for (let i = 0; i < 11; i++) o.q[i].copy(a.q[i]).slerp(b.q[i], u);
  o.book = u < b.sw ? a.book : b.book; o.sw = b.sw; o.cover = a.cover + (b.cover - a.cover) * u; o.item = u < b.sw ? a.item : b.item; o.fly = -1; o.turn = null; return o;
}
const smooth = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
// walking (and standing: amplitude 0): legs swing with the distance walked, so feet do not slide
function walkJS(d, o, x, y, z, yaw, phase, a) {
  const k = a / NK.AMP, s = Math.sin(phase), c = Math.cos(phase), thL = a * s, thR = -a * s;
  const kL = -0.95 * k * Math.pow(Math.max(0, c), 1.4), kR = -0.95 * k * Math.pow(Math.max(0, -c), 1.4), stance = c < 0 ? thL : thR;
  o.x = x; o.z = z; o.y = y + (d.thigh + d.shin) * Math.cos(stance) + d.ankle; o.yaw = yaw; o.pitch = -0.05 * k;
  o.q[0].setFromAxisAngle(XAX, 0.04 * k);
  o.q[1].setFromEuler(_eu.set(-0.75 * thL, 0, -0.06, 'XYZ')); o.q[2].setFromAxisAngle(XAX, 0.2 + 0.35 * k * Math.max(0, -thL / NK.AMP));
  o.q[3].setFromEuler(_eu.set(-0.75 * thR, 0, 0.06, 'XYZ')); o.q[4].setFromAxisAngle(XAX, 0.2 + 0.35 * k * Math.max(0, -thR / NK.AMP));
  o.q[5].setFromAxisAngle(XAX, thL); o.q[6].setFromAxisAngle(XAX, kL); o.q[7].setFromAxisAngle(XAX, thR); o.q[8].setFromAxisAngle(XAX, kR);
  o.q[9].setFromAxisAngle(XAX, -(o.pitch + thL + kL) + (c > 0 ? 0.25 * k * c : 0)); o.q[10].setFromAxisAngle(XAX, -(o.pitch + thR + kR) + (c < 0 ? -0.25 * k * c : 0));
  o.book = 0; o.cover = 0; o.item = 0; o.fly = -1; o.turn = null; return o;
}
// ---------- the activities ----------
const STAND = d => ({ root: [0, d.hipH, 0], armL: { e: [0, 0, -0.06], el: 0.2 }, armR: { e: [0, 0, 0.06], el: 0.2 } });
const KN = (d, x) => d.sk ? 0.085 : x;   // how far apart the feet are when sitting
const SQUAT = (rz, ry) => d => ({ root: [0, d.hipH * 0.55, rz], ryaw: ry || 0, pitch: -0.55, legL: { t: [-KN(d, 0.12), d.ankle, -0.18], f: 'floor', pole: [d.sk ? 0.03 : 0.2, 0.6, -1] }, legR: { t: [KN(d, 0.12), d.ankle, -0.18], f: 'floor', pole: [d.sk ? 0.03 : 0.2, 0.6, -1] }, armL: { t: [-0.18, 0.2 * d.h, -0.35], f: 'pelvis' }, armR: { t: [0.18, 0.2 * d.h, -0.35], f: 'pelvis' }, neck: [0.2, 0, 0] });
// hands holding an open book in front of the chest, at reading distance (pelvis frame)
const READ_ARMS = (d, y, z) => ({ armL: { t: [-0.142, y * d.h, z], f: 'pelvis', pole: [0.5, -1, 0.35] }, armR: { t: [0.142, y * d.h, z], f: 'pelvis', pole: [0.5, -1, 0.35] } });
let _rY = null; function reachY() { // the hand goes to the middle of a book on the shelf nearest to shoulder height
  if (!_rY || _rY.t !== TPL) { const s = SEGT.shelvesOf(TPL), f = eff(s, TPL), n = G.layout.shelves, p = s.params.pitch || 0.457, y0 = f.p[1] - n * p / 2 + 0.17; _rY = { t: TPL, y: y0 + p * Math.max(0, Math.min(n - 1, Math.round((1.5 - y0) / p))) }; } return _rY.y; }
const SH_REACH = (d, x) => Object.assign(STAND(d), { neck: [0.25, 0, 0], armR: { t: [0.12, reachY(), x], f: 'act', pole: [1, -0.5, 0.3] } });
const SH_PULL = d => Object.assign(STAND(d), { neck: [-0.2, 0, 0], armR: { t: [0.14, 0.3 * d.h, -0.24], f: 'pelvis' }, book: 1, sw: 0.04 });
const SH_READ = d => Object.assign(STAND(d), READ_ARMS(d, 0.335, -0.30), { ryaw: 1.75, root: [0.05, d.hipH, 0.12], neck: [-0.55, 0, 0], book: 2, sw: 0.5 });
const TOSS = d => Object.assign(STAND(d), { neck: [-0.1, 0.4, 0], armR: { t: [0.5, 0.42 * d.h, -0.2], f: 'pelvis', pole: [1, -0.6, 0.5] }, book: 1 });
const SIT_READ = d => d.sk ? ({ root: [0, 0.1, -0.27 + 0.045 * Math.max(0, d.h - 1) / 0.105], ryaw: Math.PI, pitch: 0.14, ...READ_ARMS(d, 0.375, -0.335), neck: [-0.62, 0, 0], book: 2, sw: 0.5,   // in a smock: both knees up and together, the book on the thighs
  legL: { t: [-0.075, d.ankle, -0.69 * d.h], f: 'floor', pole: [0.02, 1, -0.6] }, legR: { t: [0.075, d.ankle, -0.75 * d.h], f: 'floor', pole: [0.02, 1, -0.6] } }) : ({ root: [0, 0.106, -0.27], ryaw: Math.PI, pitch: 0.14, ...READ_ARMS(d, 0.235, -0.32), neck: [-0.55, 0, 0], book: 2, sw: 0.5,
  legL: { t: [-0.11, 0.06, -0.86], f: 'floor', pole: [0, 1, 0] }, legR: { t: [0.13, d.ankle, -0.5], f: 'floor', pole: [0.3, 1, -0.6] }, feet: 0.15 });
// leaning on the railing: hips near the rail, elbows on the top rail, forearms over it, looking out
function LEAN(d) {
  const rail = 1.162 + 0.024 * Math.max(0, Math.min(1, (1 - d.h) / 0.1)), hipY = d.hipH - 0.02, wantSh = rail + 0.86 * d.ua, c = Math.max(0.55, Math.min(1, (wantSh - hipY) / d.shY)), p = -Math.acos(c), dy = Math.max(0, hipY + d.shY * c - rail);
  const shFwd = Math.sqrt(Math.max(0, d.ua * d.ua - dy * dy)), shZ = -0.7 + shFwd, hipZ = shZ + d.shY * Math.sin(-p) + 0.02;
  return { root: [0, hipY, hipZ], pitch: p, neck: [-0.25, 0, 0], legL: { t: [-0.11, d.ankle, 0.06], f: 'floor' }, legR: { t: [0.12, d.ankle, 0.1], f: 'floor' },
    armL: { elb: [-0.2, rail, -0.7], t: [-0.03, rail + 0.03, -0.95], f: 'act' }, armR: { elb: [0.2, rail, -0.7], t: [0.03, rail + 0.03, -0.95], f: 'act' } };
}
// sitting on the walkway edge, legs through the balusters (over the bottom rail) and hanging over the chasm
const DANGLE_SIT = d => ({ root: [0, 0.13, -0.18], pitch: 0.05, legL: { t: [-0.12, d.ankle, -0.27], f: 'floor', pole: [0, 1, -0.4] }, legR: { t: [0.12, d.ankle, -0.27], f: 'floor', pole: [0, 1, -0.4] }, armL: { t: [-0.27, 0.05, 0.05], f: 'floor' }, armR: { t: [0.27, 0.05, 0.05], f: 'floor' } });
// the person sits astride one baluster (approach() puts x on it): the legs spread just enough to pass on both sides of it
// (thigh in the middle of the gap, 0.12 m from the baluster's axis, where it crosses the railing plane)
const SPREAD = (d, dz) => Math.max(0.03, Math.min(0.34, Math.atan((0.121 - d.hipX) / dz)));
const DANGLE_LEG = (d, s, dz, psi) => { const c = Math.cos(psi), q = Math.sin(psi); return psi + s * Math.max(0, Math.atan((0.100 + 0.1 * Math.max(0, d.w - 1) - d.hipX * c) / Math.max(0.05, dz - s * d.hipX * q))); };   // sideways angle of a thigh, for a pelvis turned by psi
const DANGLE_OUT = d => { const a = SPREAD(d, 0.42); return { root: [0, 0.175 + 0.19 * Math.max(0, d.h - 1), -0.28], pitch: 0.10, legL: { e: [1.70, 0, -a], kn: 0 }, legR: { e: [1.70, 0, a], kn: 0 }, feet: 0, armL: { t: [-0.27, 0.05, 0.08], f: 'floor' }, armR: { t: [0.27, 0.05, 0.08], f: 'floor' } }; };
// turned a little to one side, so the head is in the gap and not behind the baluster; knees and ankles close together
const DANGLE = (sw) => d => { const dz = 0.055 + 0.07 * d.w, k = 0.32 + 0.08 * Math.max(0, d.w - 1), psi = 0.42 * d.m, tw = d.sk ? 0.22 : 0.10; return { root: [0, 0.175 + 0.19 * Math.max(0, d.h - 1), -(0.645 - 0.07 * d.w)], ryaw: psi, pitch: k, neck: [-0.26 - k, 0.15 * sw - 0.85 * psi, -0.30 * d.m], legL: { e: [1.78 - k, tw, DANGLE_LEG(d, -1, dz, psi)], kn: -1.36 - 0.13 * sw }, legR: { e: [1.77 - k, -tw, DANGLE_LEG(d, 1, dz, psi)], kn: -1.36 + 0.13 * sw }, feet: -0.45,
  armL: { t: [-0.298, 0.262, -0.678], f: 'act', pole: [0.9, -0.2, 1] }, armR: { t: [0.298, 0.262, -0.678], f: 'act', pole: [0.9, -0.2, 1] } }; };   // leaning back a little, so the baluster clears the belly; hands round the slender stems of the neighbouring balusters, from outside
// bed: approach at the foot (aisle), sit on the foot end, lie back, slide up to the pillow; blanket over
const BED_SIT = d => ({ root: [0, 0.71, -0.6], ryaw: Math.PI, legL: { e: [1.5, 0, 0.05], kn: -1.45 }, legR: { e: [1.5, 0, -0.05], kn: -1.5 }, feet: -0.2, armL: { t: [-0.26, 0.6, 0.02], f: 'floor' }, armR: { t: [0.26, 0.6, 0.02], f: 'floor' } });
const BED_BACK = d => ({ root: [0, 0.705, -0.78], ryaw: Math.PI, pitch: 1.4, neck: [-0.4, 0, 0], legL: { e: [0.25, 0, 0.05], kn: -1.2 }, legR: { e: [0.25, 0, -0.05], kn: -1.25 }, feet: 0, armL: { e: [0.1, 0, -0.2], el: 0.3 }, armR: { e: [0.1, 0, 0.2], el: 0.3 } });
const LIEZ = h => 2.08 + Math.max(0, h - 1) * 0.56;   // tall people lie a little further up, so their feet stay inside the footboard
const BED_LIE = () => d => ({ root: [0, 0.705, -(LIEZ(d.h) - 0.66 * d.h)], ryaw: Math.PI, pitch: 1.54, neck: [-0.34, 0, 0], legL: { e: [0.03, 0, -0.05], kn: -0.03 }, legR: { e: [0.03, 0, 0.05], kn: -0.04 }, feet: -1.0, armL: { e: [0.02, 0, -0.11], el: 0.06 }, armR: { e: [0.02, 0, 0.11], el: 0.06 }, cover: 1, sw: 0.5 });   // flat on the mattress, only the head raised by the pillow
const TOILET = d => ({ root: [0, 0.54, -0.62], ryaw: Math.PI, pitch: 0.04, legL: { t: [-KN(d, 0.13), d.ankle, -0.42], f: 'floor', pole: [d.sk ? 0.03 : 0.2, 1, -1] }, legR: { t: [KN(d, 0.13), d.ankle, -0.42], f: 'floor', pole: [d.sk ? 0.03 : 0.2, 1, -1] }, armL: { t: [-0.14, 0.12, -0.3], f: 'pelvis' }, armR: { t: [0.14, 0.12, -0.3], f: 'pelvis' }, neck: [-0.3, 0, 0] });
const SINK = (x) => d => ({ root: [0, d.hipH - 0.02, -0.06], pitch: -0.32, neck: [-0.35, 0, 0], legL: { t: [-0.11, d.ankle, 0.08], f: 'floor' }, legR: { t: [0.11, d.ankle, 0.08], f: 'floor' }, armL: { t: [-0.07 + x, 0.92, -0.47], f: 'act' }, armR: { t: [0.07 - x, 0.92, -0.47], f: 'act' } });
const DRINK = d => ({ root: [0, d.hipH - 0.03, -0.1], pitch: -0.85, neck: [-0.1, 0, 0], legL: { t: [-0.11, d.ankle, 0.12], f: 'floor' }, legR: { t: [0.11, d.ankle, 0.12], f: 'floor' }, armL: { t: [-0.17, 0.93, -0.4], f: 'act' }, armR: { t: [0.17, 0.93, -0.4], f: 'act' } });
const EAT_REACH = (side) => d => Object.assign(STAND(d), side > 0 ? { armR: { t: [0.1, 1.2, -0.4], f: 'act' } } : { armL: { t: [-0.1, 1.2, -0.4], f: 'act' }, item: 1, sw: 0.96 });
const EAT = (m) => d => Object.assign(STAND(d), { neck: [-0.35 + 0.25 * m, 0, 0], item: 1, sw: 0.1, armL: { t: [-0.07, 0.3 * d.h, -0.3], f: 'pelvis' }, armR: { t: m ? [0.085, 0.535 * d.h, -0.235] : [0.05, 0.36 * d.h, -0.27], f: 'pelvis', pole: [0.8, -1, 0.4] } });
const STAIR_SIT = d => ({ root: [0, 0.1, 0.24], ryaw: Math.PI, pitch: 0.03, legL: { t: [-KN(d, 0.12), -0.36 + d.ankle, -0.45], f: 'floor', pole: [0, 1, -0.5] }, legR: { t: [KN(d, 0.12), -0.36 + d.ankle, -0.47], f: 'floor', pole: [0, 1, -0.5] }, armL: { t: [-0.12, 0.22, -0.33], f: 'pelvis' }, armR: { t: [0.12, 0.22, -0.33], f: 'pelvis' }, neck: [-0.15, 0, 0] });
const TURN = (ry) => d => Object.assign(STAND(d), { ryaw: ry });
const LOOK = d => Object.assign(STAND(d), { neck: [0.05, 0.7, 0] });
// [duration (game minutes), pose spec]; enter keys start from STAND at the approach point, exit keys end there
const ACTS = {
  stand: { w: 3, pose: 'stand', in: [], hold: STAND, alt: LOOK, altW: s => smooth(0.5 + 0.5 * Math.sin(s * 0.4)) * 0.8 - 0.4,   /* altW: s is in seconds (npc-acts.js) */ out: [], stay: [8, 30] },
  read: { w: 4, pose: 'read', in: [[1.1, d => SH_REACH(d, -0.4)], [0.8, SH_PULL], [0.8, SH_READ]], hold: SH_READ, out: [[0.7, SH_PULL], [1.0, d => Object.assign(SH_REACH(d, -0.4), { book: 1 })], [0.9, d => Object.assign(STAND(d), { sw: 0.03 })]],
    outToss: [[0.7, SH_PULL], [0.8, TOSS], [0.8, STAND]], toss: 0.5, stay: [60, 240] },
  readSit: { w: 3, pose: 'readSit', in: [[1.1, d => SH_REACH(d, -0.5)], [0.8, SH_PULL], [1.0, d => Object.assign(SQUAT(-0.2, Math.PI)(d), { book: 1 })], [1.0, SIT_READ]], hold: SIT_READ,
    out: [[1.0, d => Object.assign(SQUAT(-0.2, Math.PI)(d), { book: 1, sw: 0.05 })], [1.0, d => Object.assign(SH_PULL(d), { sw: 0.5 })], [1.0, d => Object.assign(SH_REACH(d, -0.5), { book: 1 })], [0.9, d => Object.assign(STAND(d), { sw: 0.03 })]],
    outToss: [[1.0, d => Object.assign(SQUAT(-0.2, Math.PI)(d), { book: 1, sw: 0.05 })], [1.0, d => Object.assign(SH_PULL(d), { sw: 0.5 })], [0.8, TOSS], [0.8, STAND]], toss: 0.5, stay: [90, 300] },
  kiosk: { w: 2, pose: 'eat', in: [[1.0, EAT_REACH(1)], [0.9, EAT(0)]], hold: EAT(0), alt: EAT(1), out: [[1.0, EAT_REACH(-1)], [0.8, d => Object.assign(STAND(d), { sw: 0.02 })]], stay: [40, 90], res: 'kiosk' },
  fountain: { w: 1.5, pose: 'drink', in: [[1.2, DRINK]], hold: DRINK, out: [[1.1, STAND]], stay: [8, 20], res: 'fountain' },
  bath: { w: 1.5, pose: 'toilet', in: [[0.9, TURN(Math.PI)], [1.4, TOILET]], hold: TOILET, out: [[1.3, TURN(Math.PI)], [0.8, STAND]], stay: [40, 120], res: 'toilet' },
  sink: { w: 0, pose: 'sink', in: [[1.0, SINK(0)]], hold: SINK(0), alt: SINK(0.05), altW: s => 0.5 + 0.5 * Math.sin(s * 9.4),   /* rubbing hands, one and a half times a second */ out: [[0.9, STAND]], stay: [10, 20], res: 'sink' },
  dangle: { w: 2, pose: 'dangle', in: [[1.6, SQUAT(-0.12)], [1.0, DANGLE_SIT], [1.2, DANGLE_OUT], [1.3, DANGLE(0)]], hold: DANGLE(-1), alt: DANGLE(1), altW: m => 0.5 + 0.5 * Math.sin(m * 2.5), out: [[1.3, DANGLE_OUT], [1.2, DANGLE_SIT], [1.0, SQUAT(-0.12)], [1.2, STAND]], stay: [60, 240] },
  lean: { w: 2, pose: 'lean', in: [[1.5, LEAN]], hold: LEAN, alt: d => Object.assign(LEAN(d), { neck: [-0.3, 0.6, 0] }), altW: m => 0.5 + 0.5 * Math.sin(m * 0.3), out: [[1.3, STAND]], stay: [30, 120] },
  stairs: { w: 0.6, pose: 'sitStair', in: [[0.9, TURN(Math.PI)], [1.0, d => Object.assign(SQUAT(0.2, Math.PI)(d), { legL: { t: [-0.12, -0.11 + d.ankle, -0.3], f: 'floor', pole: [0, 1, -0.5] }, legR: { t: [0.12, -0.11 + d.ankle, -0.3], f: 'floor', pole: [0, 1, -0.5] } })], [1.0, STAIR_SIT]], hold: STAIR_SIT, out: [[1.2, TURN(Math.PI)], [0.9, STAND]], stay: [60, 180] },
  sleep: { w: 0, pose: 'sleep', in: [[1.4, BED_SIT], [1.5, BED_BACK], [1.8, BED_LIE()]], hold: BED_LIE(), out: [[1.6, BED_BACK], [1.4, BED_SIT], [1.3, STAND]] }
};
const DOING = { walk: 'walking', stand: 'standing', read: 'reading', readSit: 'reading, sitting by the shelves', eat: 'eating by the food dispenser', drink: 'drinking', dangle: 'sitting with legs over the edge', lean: 'leaning on the railing', sleep: 'asleep', toilet: 'in the bathroom', sink: 'washing hands', sitStair: 'sitting on the stairs', hidden: '' };
// approach point for an activity: {x, z, y, yaw}
function approach(act, S, r, p) {
  const n = Math.max(1, p.room.people.length), lo = 4, span = (G.segLen - 8) / n, bx = () => lo + (p.i + 0.15 + r() * 0.7) * span;
  const posts = x => { const sp = 3.2, k = Math.round((x - 0.12) / sp - 0.5); return 0.12 + sp * (k + 0.5) + (r() - 0.5) * 1.6; }; // between railing posts
  if (act === 'stand') return { x: bx(), z: S.W + 1.95 + r() * Math.max(0.1, S.R - S.W - 2.75), yaw: r() * 6.283 };
  if (act === 'read') return { x: bx(), z: S.W + 0.75, yaw: 0 };
  if (act === 'search') return { x: bx(), z: S.W + 0.85, yaw: 0 };   // npc-throw.js
  if (act === 'readSit') return { x: bx(), z: S.W + 0.85, yaw: 0 };
  if (act === 'kiosk') return S.kioskInWall ? { x: S.kiosk[0], z: S.kiosk[1], yaw: Math.PI / 2 } : { x: S.kiosk[0] + (p.i % 2 ? 0.3 : -0.3), z: S.kiosk[1], yaw: Math.PI };
  if (act === 'fountain') return { x: S.fountain[0], z: S.fountainZ + 0.55, yaw: 0 };
  if (act === 'bath') return { x: S.toilet[0], z: S.toilet[1], yaw: 0 };
  if (act === 'sink') return { x: S.sink[0], z: S.sink[1], yaw: -Math.PI / 2 };
  if (act === 'dangle' || act === 'lean') { let x = posts(bx()); x = Math.max(lo, Math.min(G.segLen - lo, x)); if (act === 'dangle') x = 0.125 + 0.25 * Math.round((x - 0.125) / 0.25); return { x, z: S.R - 0.7, yaw: Math.PI }; }
  if (act === 'stairs') return { x: S.stairTop[0], z: S.stairTop[1], y: S.stairTop[2], yaw: 0 };
  const b = S.bed[p.bed % Math.max(1, S.bed.length)] || [3.98, 0, S.W - 3]; return { x: b[0] - 1.36, z: b[2], yaw: -Math.PI / 2 };
}
function wakeAt(p, day) { return 5 + hash01(p.seed, day) * 40; }
const ACT_LIST = Object.keys(ACTS).filter(k => ACTS[k].w > 0), ACT_TOT = ACT_LIST.reduce((a, k) => a + ACTS[k].w, 0);
function keysDur(K) { return K.reduce((a, k) => a + k[0], 0); }
function mkEntry(p, act, from, A, t, stay, r) {
  const D = ACTS[act], P = route(from, [A.x, A.z, A.y || 0]), C = [0]; for (let i = 1; i < P.length; i++) C.push(C[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]));
  const k = npcScale(), L = C[C.length - 1], walk = L > 0.05 ? (L / NK.WALK + NK.ACC) * k : 0, toss = D.toss != null && r() < D.toss, out = toss ? D.outToss : D.out;
  const e = { act, t0: t, tA: t + walk, L, A: { x: A.x, z: A.z, y: A.y || 0, yaw: A.yaw }, yaw0: from[3] != null ? from[3] : A.yaw, toss, k, dIn: keysDur(D.in) * k, dOut: keysDur(out) * k };
  e.t1 = e.tA + e.dIn + stay + e.dOut;
  if (toss) { setToss(e); const a = r() * 6.283, dist = 0.5 + r() * 0.5; e.tossAt = [A.x + Math.sin(a) * dist * 0.8, Math.min(spots().R - 0.3, Math.max(spots().W + 0.45, A.z + 0.45 + Math.abs(Math.cos(a)) * dist))]; e.tossR = r() * 3; }
  Object.defineProperty(e, 'P', { value: P, enumerable: false }); Object.defineProperty(e, 'C', { value: C, enumerable: false }); Object.defineProperty(e, 'out', { value: out, enumerable: false }); Object.defineProperty(e, 'js', { value: [], enumerable: false });
  return e;
}
function setToss(e) { if (!e.toss) return; const out = ACTS[e.act].outToss, ks = e.t1 - e.dOut + (out[0][0] + (out.length > 3 ? out[1][0] : 0)) * e.k; e.tRel = ks + 0.45 * e.k; e.tLand = e.tRel + NK.FLY * e.k; }
// the day plans of all people of one rest area, made together so they take turns at the kiosk, fountain and bathroom
function roomDay(room, day) {
  const sig = npcSig(); if (room.sig !== sig) { room.days.clear(); room.sig = sig; }
  let plans = room.days.get(day); if (plans) return plans;
  const S = spots(), busy = { kiosk: [], fountain: [], toilet: [], sink: [] }, cap = { kiosk: S.kioskInWall ? 1 : 2, fountain: 1, toilet: 1, sink: 1 };
  const free = (res, a, b) => busy[res].filter(([x, y]) => x < b + 0.5 && y > a - 0.5).length < cap[res];
  plans = room.people.map(p => {
    const r = BM.mulberry((p.seed ^ Math.imul(day + 7, 0x2c1b3c6d)) >>> 0), out = [], bedA = approach('sleep', S, r, p);
    let t = wakeAt(p, day), pos = [bedA.x, bedA.z, 0, bedA.yaw];
    while (t < 16 * 60 - 10) {
      let u = r() * ACT_TOT, act = ACT_LIST[0]; for (const a of ACT_LIST) { u -= ACTS[a].w; if (u <= 0) { act = a; break; } }
      if ((act === 'read' || act === 'readSit' || act === 'stand') && throwsBooks(p)) act = 'search';   // npc-throw.js
      if (room.low && (act === 'lean' || act === 'dangle')) act = 'stand';      // no railing there to lean on, no edge to sit on
      const D = ACTS[act]; let A = approach(act, S, r, p), stay = D.stay[0] + r() * (D.stay[1] - D.stay[0]);
      let e = mkEntry(p, act, pos, A, t, stay, r);
      if (D.res && !free(D.res, e.tA, e.t1)) { act = 'stand'; A = approach(act, S, r, p); stay = 8 + r() * 20; e = mkEntry(p, act, pos, A, t, stay, r); }
      if (e.t1 > 16 * 60 + 20) { if (e.tA + e.dIn + e.dOut + 5 > 16 * 60 + 20) break; e.t1 = 16 * 60 + 20; setToss(e); }
      if (D.res) busy[D.res].push([e.tA, e.t1]);
      out.push(e); pos = [A.x, A.z, A.y || 0, A.yaw]; t = e.t1;
      if (act === 'bath') { const As = approach('sink', S, r, p), es = mkEntry(p, 'sink', pos, As, t, 10 + r() * 10, r); if (free('sink', es.tA, es.t1)) { busy.sink.push([es.tA, es.t1]); out.push(es); pos = [As.x, As.z, 0, As.yaw]; t = es.t1; } }
    }
    const es = mkEntry(p, 'sleep', pos, bedA, t, 0, r); es.t1 = 1440 + wakeAt(p, day + 1); out.push(es);
    return out;
  });
  if (room.days.size > 3) room.days.delete(room.days.keys().next().value);
  room.days.set(day, plans); return plans;
}
function dayPlan(p, day) { return roomDay(p.room, day)[p.i]; }
function inRoom(z) { return z < spots().W - 0.1; }
// which plan step a person is in at game time (minutes), and the minute within that day's plan
function npcFind(p, time) {
  const d = Math.floor((time - 360) / 1440), m = time - 360 - d * 1440, plan = dayPlan(p, d);
  if (!plan.length || m < plan[0].t0) { const pp = dayPlan(p, d - 1); return { e: pp[pp.length - 1], m: m + 1440, d: d - 1 }; }
  let k = p._k != null && p._k < plan.length && plan[p._k].t0 <= m ? p._k : 0; while (k < plan.length - 1 && plan[k].t1 <= m) k++;
  p._k = k; return { e: plan[k], m, d };
}
// body pose at a moment: fills js, returns a small state
const _pt = [0, 0, 0], _pt2 = [0, 0, 0], _pt3 = [0, 0, 0], _jsA = newJS(), _jsB = newJS();
function keyJS(p, e, K, i) { const c = e.js, id = (K === ACTS[e.act].in ? 'i' : K === e.out ? 'o' : 'h') + i; let j = c[id]; if (!j) { j = c[id] = resolve(K[i][1](p.d), p.d, e.A); } return j; }
function holdJS(p, e, alt) { const c = e.js, id = alt ? 'ha' : 'h'; let j = c[id]; if (!j) { const D = ACTS[e.act]; j = c[id] = resolve((alt ? D.alt : D.hold)(p.d), p.d, e.A); } return j; }
function standJS(p, A, out) { return walkJS(p.d, out, A.x, A.y || 0, A.z, A.yaw, 0, 0); }
function poseAt(p, time, js, detail) {
  const { e, m, d: day } = npcFind(p, time), D = ACTS[e.act], d = p.d, st0 = { x: 0, y: 0, z: 0, yaw: 0, pose: D.pose, act: e.act, s: e, speed: 0 };
  if (m < e.tA) { // walking along the path: speed up, cruise, slow down
    const T = e.tA - e.t0, ta = Math.min(NK.ACC * e.k, T / 2), v = e.L / Math.max(1e-6, T - ta), tau = m - e.t0;
    let f, sp; if (tau < ta) { f = 0.5 * v / ta * tau * tau; sp = v * tau / ta; } else if (tau < T - ta) { f = 0.5 * v * ta + v * (tau - ta); sp = v; } else { const rem = T - tau; f = e.L - 0.5 * v / ta * rem * rem; sp = v * rem / ta; }
    f = Math.max(0, Math.min(e.L, f)); pathAt(e, f, _pt); pathAt(e, Math.min(e.L, f + 0.35), _pt2); pathAt(e, Math.max(0, f - 0.15), _pt3);
    let yaw = Math.atan2(-(_pt2[0] - _pt3[0]), -(_pt2[1] - _pt3[1]));
    yaw = angLerp(e.yaw0, yaw, smooth(f / 0.55)); yaw = angLerp(e.A.yaw, yaw, smooth((e.L - f) / 0.55));
    const stepLen = 2 * (d.thigh + d.shin) * Math.sin(NK.AMP);
    walkJS(d, js, _pt[0], _pt[2], _pt[1], yaw, f / stepLen * Math.PI + p.i, NK.AMP * Math.min(1, sp * e.k / NK.WALK));
    st0.pose = 'walk'; st0.speed = sp;
  } else {
    if (js !== _jsS) st0.sec = actSec(e, m);   // seconds, for the movements (npc-acts.js); asking where someone is (npcState) does not touch it
    const u = m - e.tA, K = D.in, O = e.out, hold0 = e.dIn, hold1 = e.t1 - e.tA - e.dOut;
    if (u < hold0) { let a = 0, i = 0; while (i < K.length - 1 && u >= a + K[i][0] * e.k) { a += K[i][0] * e.k; i++; } const from = i ? keyJS(p, e, K, i - 1) : standJS(p, e.A, _jsA); blendJS(js, from, keyJS(p, e, K, i), smooth((u - a) / (K[i][0] * e.k))); }
    else if (u < hold1 || !O.length) { st0.until = e.t1 - e.dOut; if (D.play) D.play(p, e, js, u, st0, day); else if (D.alt && detail) actHold(p, e, js, st0.sec || 0, secLeft(e, m)); else copyJS(js, holdJS(p, e, false)); }
    else { const v = u - hold1; let a = 0, i = 0; while (i < O.length - 1 && v >= a + O[i][0] * e.k) { a += O[i][0] * e.k; i++; } const from = i ? keyJS(p, e, O, i - 1) : restJS(p, e); const to = keyJS(p, e, O, i); blendJS(js, from, to, smooth((v - a) / (O[i][0] * e.k))); }
    if (e.toss) { if (m >= e.tRel && m < e.tLand + 0.2 * e.k) { js.book = 3; js.fly = Math.min(1, (m - e.tRel) / (NK.FLY * e.k)); } else if (m >= e.tLand) js.book = 0; }
  }
  st0.x = js.x; st0.y = js.y; st0.z = js.z; st0.yaw = js.yaw; st0.m = m;
  return st0;
}
const _jsS = newJS();
// where a person is and what they are doing at game time t (minutes)
function npcState(p, time) { const s = poseAt(p, time, _jsS, false); return { x: s.x, z: s.z, y: s.y, yaw: s.yaw, pose: s.pose, act: s.act, s: s.s, speed: s.speed }; }
// ---------- the books people read are real books ----------
// Every reading takes one definite book: the one at the right hand when it pulls. From that moment its place on the shelf is empty,
// until the book is put back; a tossed one lies on the floor until dawn. The same person takes the same book at the same hour of
// the same day, whoever is there to see it. NB.out: the books that are out near the player right now ({ id, p, e, si, fi, side, shelf,
// vol, lying, at, ry }, si and fi from the anchor), worked out again only when the next one is taken or put back, or the place changes.
// NB.slots: which book a reading took (settled once a day), NB.taken: tossed books that the player picked up: no longer theirs.
const NB = { out: [], day: 0, ver: 0, from: 0, next: -1, t: 0, key: [], late: false, slots: new Map(), taken: new Set() };
const unSmooth = y => 0.5 - Math.sin(Math.asin(1 - 2 * y) / 3);   // smooth(u) = y
function bookTimes(p, e) { // minutes of the day's plan: on = pulled from the shelf, off = back in it (never, when it is tossed)
  if (e.bt) return e.bt; const D = ACTS[e.act], first = (K, want, t) => { for (let i = 0; i < K.length; i++) { const j = keyJS(p, e, K, i); if (j.book > 0 === want) return t + unSmooth(j.sw) * K[i][0] * e.k; t += K[i][0] * e.k; } return Infinity; };
  return e.bt = { on: first(D.in, true, e.tA), off: e.toss ? Infinity : first(e.out, false, e.t1 - e.dOut) };
}
function handM(p, js) { // the right hand of a pose (the arms as drawPerson() draws them), in the segment
  const d = p.d, L = npcLook(p), [R, , , , , SR, ER, HR] = _M, q = R.elements, x = L.shX, y = d.shY * .936;
  R.compose(_P.set(js.x, js.y, js.z), _Q.setFromEuler(_eu.set(js.pitch, js.yaw, 0, 'YXZ')), ONE); child(SR, R, d.shX, d.shY, 0, js.q[3]); child(ER, SR, 0, -d.ua, 0, js.q[4]); child(HR, ER, 0, -d.fa, 0, _qq[2].identity()); const E = ER.elements, H = HR.elements;
  hinge(q[0] * x + q[4] * y + q[12], q[1] * x + q[5] * y + q[13], q[2] * x + q[6] * y + q[14], E[12], E[13], E[14], H[12], H[13], H[14], SR, 1); const o = limbBone(_B[2], E[12], E[13], E[14], H[12], H[13], H[14], _hg[0], _hg[1], _hg[2], d.h, .25); o.elements[12] = H[12]; o.elements[13] = H[13]; o.elements[14] = H[14]; return o;
}
function handSlot(p, js) { // shelf and place of the book that is in the right hand when it pulls
  const m = handM(p, js).elements, X = m[12] + m[0] * CBOOK[0] + m[4] * CBOOK[1], Y = m[13] + m[1] * CBOOK[0] + m[5] * CBOOK[1], s = SEGT.shelvesOf(TPL), f = eff(s, TPL), n = G.layout.shelves, pitch = s.params.pitch || 0.457, cl = (v, a) => Math.max(0, Math.min(a - 1, Math.floor(v)));
  return { shelf: cl((f.p[1] + n * pitch / 2 - Y) / pitch, n), vol: slotAt(X - f.p[0] + f.s[0] / 2, f.s[0]) };
}
// which book this reading took: the one at the hand, or the nearest one that is still there (you or somebody else may have had it first)
function bookOf(p, e, id, si, fi, side, out, round) {
  let b = NB.slots.get(id); if (b) return b; const bk = round ? 'k' + round.v : 'k'; b = e.js[bk] || (e.js[bk] = handSlot(p, round ? srKey(p, e, 'reach', round.v) : keyJS(p, e, ACTS[e.act].in, 0))); let mine = null; for (const c of CELLS.values()) if (c.ds === si && c.df === fi && c.side === side) mine = c;
  const gone = v => (mine && mine.out.some(g => g.shelf === b.shelf && g.vol === v)) || out.some(o => o.si === si && o.fi === fi && o.side === side && o.shelf === b.shelf && o.vol === v);
  let v = b.vol; for (let j = 1; gone(v) && j < 60; j++) { v = b.vol + (j & 1 ? 1 : -1) * ((j + 1) >> 1); if (v < 0 || v >= G.layout.perShelf || !edgeBookExists(fi, si, side, b.shelf, v)) v = b.vol; }
  b = { shelf: b.shelf, vol: v }; NB.slots.set(id, b); return b;
}
function npcBooks(force) {
  if (!NPC.parts && !NPC.hold) return; if (NB.late && !pl.falling) force = true; const time = npcTime(), K = NB.key, all = npcGone() || !!(NPC.demo && NPC.demo.only), sig = npcSig();
  if (!force && time >= NB.from && time < NB.next && K[0] === EDGE.ver && K[1] === sig && K[2] === all && K[3] === NPC.extra.size) return;
  NB.key = [EDGE.ver, sig, all, NPC.extra.size]; NB.from = time; NB.t = performance.now(); NB.late = false; const day = NB.day = Math.floor((time - 360) / 1440), m = time - 360 - day * 1440, out = [], had = new Set(NB.out.map(b => b.id)); let next = 1440;
  if (!all) for (let fi = -1; fi <= 1; fi++) for (let si = -1; si <= 1; si++) { if (edgeStatA(fi, si) !== 1) continue; for (let side = 0; side < 2; side++) { const S = []; for (const p of peopleAt(fi, si, side)) {
    const plan = dayPlan(p, day); for (let k = 0; k < plan.length; k++) {
      const e = plan[k]; if (e.act === 'search') { next = Math.min(next, m < e.tA ? e.tA : searchBooks(p, e, day, k, m, had, S)); if (m < e.tA) break; continue; } if (ACTS[e.act].toss == null) continue; if (e.tA > m) { next = Math.min(next, bookTimes(p, e).on); break; }
      const t = bookTimes(p, e), id = p.key + '|' + p.i + '|' + day + '|' + k; if (m < t.on) { next = Math.min(next, t.on); continue; } if (m >= t.off || NB.taken.has(id)) continue;
      const lying = e.toss && m >= e.tLand; next = Math.min(next, e.toss ? (lying ? 1440 : e.tLand) : t.off); const b = bookOf(p, e, id, si, fi, side, out); if (!edgeBookExists(fi, si, side, b.shelf, b.vol)) continue;
      const c = e.toss ? tossRound(p, e, day) : null; out.push({ id, p, e, si, fi, side, shelf: b.shelf, vol: b.vol, lying, c, ry: c ? (c.ry || 0) + (side ? Math.PI : 0) : 0, at: c ? lyingAt(c.at, si, fi, side) : null });
    } }
    for (const x of searchLeave(S, had, si, fi, side)) { const b = bookOf(x.p, x.e, x.id, si, fi, side, out, x.c); if (edgeBookExists(fi, si, side, b.shelf, b.vol)) out.push({ id: x.id, p: x.p, e: x.e, si, fi, side, shelf: b.shelf, vol: b.vol, lying: x.lying, fell: x.fell, thrown: true, c: x.c, ry: x.c.ry + (side ? Math.PI : 0), at: x.c.at ? lyingAt(x.c.at, si, fi, side) : null }); }   // npc-throw.js
  } }
  NB.next = 360 + day * 1440 + next; NB.out = out; NB.ver++; LOOSE.dirty = true; gapsBuild(); ragUnder();
}
// ---------- which pages lie open ----------
// They open the book somewhere in its first third or so and turn a leaf every now and then: the same pages at the same moment for whoever looks. The text on them: page-text.js
const npcBookOf = p => NB.out.find(b => b.p === p && !b.lying && !b.fell);
function leavesTurned(e) { // since they opened it; a leaf that is on its way does not count yet
  const s = e.state, c = s.round, way = e.turnU >= 0 ? 1 : 0; if (!c) return Math.floor(((s.sec || 0) + e.p.i * 3.1) / 9) - way;   // as drawPerson() turns them
  return Math.max(0, Math.min(Math.ceil((c.leaf - 0.5) / c.page) - 1, Math.floor(((s.m - s.s.tA) / s.s.k - c.read) / c.page))) - way;   // npc-throw.js, searchPose
}
function npcLeft(e, id) { const h = hash01(strSeed(id), 7400); return 1 + 2 * ((2 + Math.floor(h * h * 150) + leavesTurned(e)) % 204); }   // the left page, counted from 0
function npcPages(ox, oy) { // everybody close by who holds an open book, for page-text.js
  for (const e of NPC.list) {
    if (!e.bookOpen || !e.posed || !e.near2 || !e.vis || !e.state) continue; const b = npcBookOf(e.p); if (!b) continue;
    const o = e.pages || (e.pages = { id: '', M: new THREE.Matrix4(), turn: null, leaf: { u: 0, M: new THREE.Matrix4() } }), get = (k, m) => { NPC.parts[PI_[k]].getMatrixAt(e.idx, m); m.elements[12] += ox; m.elements[13] += oy; };
    o.id = b.id; o.book = () => bookAt(b.si, b.fi, b.side, b.shelf, b.vol); o.left = npcLeft(e, b.id); get('book', o.M); o.turn = null; if (e.turnU >= 0) { get('page', o.leaf.M); o.leaf.u = e.turnU; o.turn = o.leaf; } pageText.offer(o);
  }
}
function npcBooksMoved(step) { // the anchor moved: the same books, seen from the new place; and those of the rest areas that came near (in a fall at most once a second, like the people)
  if (step) for (const b of NB.out) { b.fi -= step[0]; b.si -= step[1]; if (b.at) { b.at[0] -= step[1] * G.segLen; b.at[1] -= step[0] * G.floorH; } b.ok = ''; } else NB.out = [];
  NB.ver++; LOOSE.dirty = true; if (!step || !pl.falling || performance.now() - NB.t > 1000) npcBooks(true); else NB.late = true;
}

// ---------- how a person looks: build, clothes, hair (from their seed; the same person always looks the same) ----------
const SMOCK = '#efede7';   // all smocks are identical: white, short sleeves, to the knee, bare feet
const HAIRS = ['Short', 'Side', 'Bun', 'Long', 'Curly', 'Bob', 'Ring', 'Bald'];
function npcLook(p) {
  if (p.lk) return p.lk; const o = p.look || {}, r = k => hash01(p.seed, 7000 + k), pick = (a, k) => a[Math.floor(r(k) * a.length) % a.length], d = p.d;
  const fem = o.fem != null ? o.fem : r(1) < 0.5 ? 1 : 0, u = r(3);
  const hair = o.hair || (fem ? (u < .12 ? 'Short' : u < .20 ? 'Side' : u < .46 ? 'Bun' : u < .70 ? 'Long' : u < .86 ? 'Bob' : 'Curly') : (u < .36 ? 'Short' : u < .66 ? 'Side' : u < .70 ? 'Bun' : u < .82 ? 'Curly' : u < .92 ? 'Ring' : 'Bald'));
  const lk = { fem, smock: 1, hair, heavy: (d.w - 1) / 0.2, sleeve: p.wear && p.wear.sleeve ? 1 : 0, skirt: 0, beard: o.beard != null ? o.beard : !fem && r(8) < 0.3 ? 1 : 0, top: p.wear ? p.wear.cloth : SMOCK, legs: p.wear ? p.wear.cloth : SMOCK,   // wear: a player's own clothes (lobby-look.js)
    shX: d.shX * (fem ? .744 : .828) * (p.wear && p.wear.wide || 1), sx: d.shX / .215, sz: 1 + 1.05 * (d.w - 1) };
  Object.defineProperty(p, 'lk', { value: lk, enumerable: false, configurable: true }); return lk;
}
// ---------- drawing ----------
// NPC.parts holds every person's body part matrices (one InstancedMesh per part, slot = e.idx). It is not drawn: it is
// what the crosshair, the tests and the draw lists read. Drawn are NPC.draw: one compact InstancedMesh per part and
// variant, filled each frame with the people in view.
const PARTS = ['torso', 'head', 'hair', 'uArmL', 'uArmR', 'fArmL', 'fArmR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'book', 'page', 'cbook', 'item', 'cover', 'spoon', 'shadow', 'lowL', 'lowR', 'bareL', 'bareR'];   // tests read some parts by number: add new ones at the end
const PI_ = {}; PARTS.forEach((k, i) => PI_[k] = i);
const PICK = new Set(['torso', 'head', 'thighL', 'thighR']);
const HANDB = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0)), CBOOK = [-.036, .001 - GEO.BOOK.W / 2, 0]; // a carried book in the hand's frame: its spine in the palm
let _npcG = null;
const thinOf = (m, kind, k) => { if (m.lk) m.lk.uThin.value.set(kind, k); };   // light through it (look.js, LK.THIN): 1 cloth, 2 skin, 3 paper
const npcGeo = () => _npcG || runAll(npcGeoSteps());
function* npcGeoSteps() { // shapes and materials, made once
  const L = npcGeo.L || PG.light(), M = (rough, o) => { const m = new THREE.MeshStandardMaterial(Object.assign({ color: 0xffffff, roughness: rough, metalness: 0, vertexColors: true }, o || {})); m.defines = Object.assign({}, m.defines, { PEOPLE: '', FADES: '' }); return m; };
  yield; const two_ = { side: THREE.DoubleSide }, skin = M(.55, two_), cloth = M(.95, two_), hair = M(.6, two_), paper = M(.85, { map: PG.printTex() }), page = M(.85, { side: THREE.DoubleSide, map: PG.printTex() }), ware = M(.35), hide = lkFinish(M(.42), 'leather'), gilt = lkFinish(M(.34, { metalness: 1 }), 'gilt'), g = {}; thinOf(skin, 2, 1); thinOf(cloth, 1, 1); thinOf(paper, 3, 0.30); thinOf(page, 3, 0.60); hide.color.set(LK.FINISH.leather.base); gilt.color.set(LK.FINISH.gilt.base);
  for (const k of ['torsoM', 'torsoF', 'robeM', 'robeF', 'headM', 'headF']) if (PN.light(k)) L[k] = PN.light(k);
  yield; const cb = PG.closedBook().applyMatrix4(HANDB), D = (name, part, geo, mat, per) => { g[name] = { name, part: [].concat(part).map(k => PI_[k]), geo, mat, per: per || 1 }; };
  ['torsoM', 'torsoF', 'robeM', 'robeF'].forEach(k => D(k, 'torso', L[k], cloth)); D('headM', 'head', L.headM, skin); D('headF', 'head', L.headF, skin);
  HAIRS.forEach(k => { const z = PN.light('hair' + k), q = z && z.index.count < 330 ? z : L['hair' + k]; if (q) D('hair' + k, 'hair', q, hair); }); if (PN.light('beard')) D('beard', 'hair', PN.light('beard'), hair);
  yield;
  // limbs come from the detailed bodies (right side, mirrored for the left); the simple lofts stand in if those are missing
  const limbs = (name, a, b, piece, alt, mat) => { const q = PN.light(piece); if (!q) { D(name, [a, b], alt, mat, 2); return; } D(name + 'R', b, q, mat); D(name + 'L', a, PN.light(piece, true), mat); };
  yield; for (const F of ['M', 'F', 'S']) { limbs('uarm' + F, 'uArmL', 'uArmR', 'uarm' + F, L.uarm, cloth); limbs('fslv' + F, 'fArmL', 'fArmR', 'fslv' + F, L.fsleeve, cloth); } limbs('farm', 'fArmL', 'fArmR', 'farm', L.farm, skin); limbs('hand', 'handL', 'handR', 'hand', L.hand, skin);
  yield; limbs('thigh', 'thighL', 'thighR', 'thigh', L.thigh, cloth); for (const s of [-1, 1]) { const e = s < 0 ? 'L' : 'R'; D('bare' + e, 'bare' + e, L.shinB, skin); D('skirt' + e, 'thigh' + e, L.skirt(s, .2)[0], cloth); for (const [n, hem] of [['smockM', .252], ['smockF', .300], ['tunicM', .075], ['tunicF', .085], ['skirt', .158]]) D(n + 'low' + e, 'low' + e, L.skirt(s, hem)[1], cloth); } /* as long as the detailed ones */ D('shin', ['shinL', 'shinR'], L.shin, cloth, 2); limbs('shinB', 'shinL', 'shinR', 'shinB', L.shinB, skin); limbs('foot', 'footL', 'footR', 'foot', L.foot, skin);
  yield; D('book', 'book', PG.openBook(4, 'pages'), [paper, gilt]); D('bookC', 'book', PG.openBook(4, 'cover'), hide); D('spoon', 'spoon', PG.spoon(), ware);
  yield; { const sh = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mt = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 1, transparent: true, depthWrite: false, map: PG.shadowTex(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); mt.defines = Object.assign({}, mt.defines, { PEOPLE: '', FADES: '' }); D('shadow', 'shadow', sh, mt); } yield; D('page', 'page', PG.turningPage(), page); D('cbook', 'cbook', cb.clone().translate(CBOOK[0], CBOOK[1], CBOOK[2]), [hide, gilt]); D('item', 'item', PG.bowl(12), ware); const bc = (TPL.objects.find(o => /Blanket$/.test(o.id)) || {}).color; yield; D('cover', 'cover', PN.blanket('coverL', bc) || PG.lightBlanket(), cloth); yield; if (PN.ready) { D('coverN', 'cover', PN.blanket('cover', bc), lkFinish(M(.95), 'wool')); D('bookN', 'book', PG.openBook(9, 'pages'), [paper, gilt]); }
  if (_npcG) return _npcG; _npcG = { L, g, M, mats: { skin, cloth, hair, paper, page, ware, hide, gilt } }; return _npcG;
}
const PROXY = { torso: 'torsoM', head: 'headM', hair: 'hairShort', uArm: 'uarm', fArm: 'farm', hand: 'hand', thigh: 'thigh', shin: 'shin', low: 'shin', bare: 'shin', foot: 'foot' };   // plain shapes for the crosshair
function npcRebuild() {
  if (!scene3) return;
  if (!NPC.parts) {
    const { g, L } = npcGeo(), pm = new THREE.MeshBasicMaterial(), c = new THREE.Color(1, 1, 1);
    NPC.parts = PARTS.map(k => { const pr = PROXY[k.replace(/[LR]$/, '')], m = new THREE.InstancedMesh(pr ? L[pr] : g[k].geo, pm, NK.CAP); m.visible = false; m.frustumCulled = false; if (PICK.has(k)) m.userData.npc = k; m.userData.part = k; m.count = 0; return m; });
    NPC.group = new THREE.Group(); NPC.group.matrixAutoUpdate = true; NPC.draw = Object.values(g).map(q => { const cap = NK.CAP * q.per, m = new THREE.InstancedMesh(q.geo, q.mat, cap); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, c); m.count = 0; m.visible = false; m.userData.npcDraw = q.name; NPC.group.add(m); q.mesh = m; q.n = 0; q.who = new Int32Array(cap); q.dirty = false; return q; });
  }
  NPC.parts.forEach(m => scene.add(m)); scene.add(NPC.group); farpBuild();   // and the far figures (npc-far.js)
  NPC.frame = 0; NPC.built = null; NPC.cur = null; NPC.dirty = true;
}
// which drawn shapes a person is made of, with their colours: [draw list, part, r, g, b]
const KITCOL = new Map();
function npcKit(p) {
  const L = npcLook(p), g = npcGeo().g, K = [], c = _col, add = (name, col, lv) => { let v = KITCOL.get(col); if (!v) { c.set(col); if (KITCOL.size > 400) KITCOL.clear(); KITCOL.set(col, v = [c.r, c.g, c.b]); } const q = g[name]; if (q) q.part.forEach(k => K.push({ q, k, lv: lv || 0, r: v[0], g: v[1], b: v[2] })); };   // lv: 1 only close by, 2 only further away
  const S = L.fem ? 'F' : 'M', two = (n, col) => { if (g[n]) add(n, col); else { add(n + 'L', col); add(n + 'R', col); } }; add((L.smock ? 'robe' : 'torso') + S, L.top); add('head' + S, p.skin); if (g['hair' + L.hair]) add('hair' + L.hair, p.hair); if (L.beard && g.beard) add('beard', p.hair);
  const U = L.smock || L.fem ? S : 'S'; two('uarm' + U, L.top); if (L.sleeve) two('fslv' + U, L.top); else two('farm', p.skin); two('hand', p.skin);
  if (L.smock || L.skirt) { const c1 = L.smock ? L.top : L.legs; two('skirt', c1); two((L.smock ? (L.sleeve ? 'smock' : 'tunic') + S : 'skirt') + 'low', c1); two('shinB', p.skin); two('bare', p.skin); } else { two('thigh', L.legs); two('shin', L.legs); }
  two('foot', p.skin); add('book', '#ffffff', 2); add('bookN', '#ffffff', 1); add('bookC', '#ffffff'); add('spoon', '#d9d4c8', 1); add('shadow', '#000000'); add('page', '#ffffff'); add('cbook', '#ffffff'); add('item', '#f1ece1'); add('cover', '#ffffff', 2); add('coverN', '#ffffff', 1); return K;
}
let npcUid = 0;
// ---------- the detailed set: up to 12 skinned bodies for the people closest to the camera ----------
// Each has its own shape (PN.build: seed -> build, clothes, hair, face) and a skeleton of 38 bones. The bones follow the
// same joints as the light parts; half-bones between them make shoulders, elbows, hips and knees bend smoothly.
const NEAR = { max: 12, in: 12, out: 13.5, fine: 3, fineIn: 3.4, fineOut: 4, slots: [], cache: new Map(), first: true };
const IRIS = [[.30, .20, .13], [.24, .16, .11], [.36, .27, .16], [.33, .37, .30], [.35, .42, .47], [.28, .19, .12]];
const npcBody = p => { const it = npcBodySteps(p); let r; do r = it.next(); while (!r.done); return r.value; };
function* npcBodySteps(p) { // the finished body of a person (kept for a while after they are out of sight)
  let b = NEAR.cache.get(p); if (b) { NEAR.cache.delete(p); NEAR.cache.set(p, b); return b; }
  const L = npcLook(p), d = p.d, h = d.h, r = k => hash01(p.seed, 7100 + k), c = hex => { _col.set(hex); return [_col.r, _col.g, _col.b]; }, sr = r(1) * 2 - 1, hair = c(p.hair), skin = c(p.skin);
  const wear = L.smock ? [[(L.sleeve ? 'smock' : 'tunic') + (L.fem ? 'F' : 'M'), c(L.top)]] : [[L.fem ? 'shirtF' : 'shirtM', c(L.top)], [L.skirt ? 'skirt' : 'trousers', c(L.legs)]];
  const k = { fem: L.fem, wear, sleeve: L.smock ? L.sleeve : L.fem ? 0 : 1, bare: L.smock || L.skirt, skin, hair: L.hair === 'Bald' ? '' : L.hair, hairCol: hair, brow: hair.map((v, i) => v * .72 * (.75 + .25 * skin[i])), beard: L.beard, iris: IRIS[Math.floor(r(2) * IRIS.length)], heavy: Math.max(-.8, Math.min(1.1, L.heavy)), sx: L.shX / h / PN.R.SX[L.fem], sz: L.sz, shX: L.shX / h, hipX: d.hipX / h, ga: (L.fem ? .98 : 1) * (1 + (L.heavy > 0 ? .13 : .10) * L.heavy), gl: 1 + (L.heavy > 0 ? .13 : .08) * L.heavy, vol: .012 + .03 * r(3), ph: r(4) * 6.28,
    face: { jaw: .07 * sr, cheek: .04 * (r(5) - .4), nose: (r(6) - .45) * 1.1, nosew: .22 * (r(7) - .45), chin: r(8) * 2 - 1 } };
  if (p.wear && typeof LOOKWEAR !== 'undefined') LOOKWEAR.wear(k, p.wear, c, r); b = yield* PN.steps(k); yield* gripSteps(b, h, L.fem); const had = NEAR.cache.get(p); if (had) { b.geo.dispose(); return had; } NEAR.cache.set(p, b); if (NEAR.cache.size > 22) { const o = NEAR.cache.keys().next().value, q = NEAR.cache.get(o); NEAR.cache.delete(o); if (!q.used) q.geo.dispose(); } return b;
}
function nearMats(asleep, rail) { if (!NEAR.mats) { const M = npcGeo().M, cl = lkFinish(M(.95, { skinning: true, side: THREE.DoubleSide }), 'linen'), hr = M(.6, { skinning: true }); cl.defines.DARKIN = ''; thinOf(cl, 1, 1); NEAR.mats = [0, 1].map(i => [M(.58, { skinning: true, map: PN.faceTex(i) }), cl, hr]); NEAR.mats.forEach(a => thinOf(a[0], 2, 1)); NEAR.mats.forEach(a => { const off = a[0].clone(); off.visible = false; a.push(off); }); NEAR.mats.push(...NEAR.mats.map(a => [a[0], a[1], a[2], a[0]])); }   /* the fourth: the thighs, drawn only when they are bare */ return NEAR.mats[(asleep ? 1 : 0) + (rail ? 2 : 0)]; }
function nearSlot() { // a free body in the scene
  for (const q of NEAR.slots) if (!q.e) return q; if (NEAR.slots.length >= NEAR.max) return null;
  const bones = Array.from({ length: PN.B.N }, () => new THREE.Bone()), sk = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())); sk.update = function () { if (this.boneTexture) this.boneTexture.needsUpdate = true; };   // the matrices are written directly
  const m = new THREE.SkinnedMesh(new THREE.BufferGeometry(), nearMats()); m.bindMode = 'detached'; m.bind(sk, new THREE.Matrix4()); m.frustumCulled = false; m.visible = false; m.raycast = () => { }; m.matrixAutoUpdate = false; NPC.group.add(m);
  const q = { m, sk, e: null, body: null, hq: [new THREE.Quaternion(), new THREE.Quaternion()], hv: [new Float32Array(PHAND.N + 1), new Float32Array(PHAND.N + 1)], look: [0, 0], fresh: true }; NEAR.slots.push(q); return q;
}
function npcNearReset() { NEAR.slots.forEach(q => { if (q.e) npcNearDrop(q.e); }); NEAR.first = true; }
function npcNearDrop(e) { const q = e.slot; e.near2 = false; e.slot = null; if (q) { q.m.visible = false; q.e = null; if (q.body) q.body.used = false; q.body = null; } }
// Bodies are made ahead, a piece in each picture: first for whoever ought to have one already, then for the next ones a few metres further off, so that they are ready when these come near
function npcAhead(C) {
  let J = NEAR.job; if (J && NEAR.cache.has(J.p)) J = NEAR.job = null;
  if (!J) { let e = null; for (const x of C) if (!x.near2 && !NEAR.cache.has(x.p)) { e = x; break; }
    if (!e && C.length < NEAR.max && (NPC.frame & 7) === 0) { const r = (NEAR.in + 5) * LENS.k; let d = r * r; for (const x of NPC.list) if (x.posed && !x.near2 && x.d3 < d && !NEAR.cache.has(x.p)) { d = x.d3; e = x; } }
    if (!e) return; J = NEAR.job = { p: e.p, it: npcBodySteps(e.p) }; }
  const t = performance.now(); do { if (J.it.next().done) { NEAR.job = null; break; } } while (performance.now() - t < 1.2);
}
function npcNear(time) { // who gets a detailed body this frame
  if (!PN.ready || NEAR.off) { if (NEAR.slots.some(q => q.e)) npcNearReset(); return; }
  // zoomed in, the distance counts as it looks (distance / zoom), and only people in the picture get one
  const C = NEAR.pick || (NEAR.pick = []), z = LENS.k, zz = z * z; C.length = 0; for (const e of NPC.list) { const r = e.near2 ? NEAR.out : NEAR.in; if (e.posed && e.d3 < r * r * zz && (z < 1.05 || e.vis) && !(e.born && npcClock() - e.born < 0.55)) C.push(e); }
  C.sort((a, b) => a.d3 - b.d3); if (C.length > NEAR.max) C.length = NEAR.max; NEAR.tag = (NEAR.tag || 0) + 1; for (const e of C) e.nt = NEAR.tag;
  for (const q of NEAR.slots) if (q.e && q.e.nt !== NEAR.tag) npcNearDrop(q.e);
  if (!NEAR.first && !NEAR.one) npcAhead(C);
  let built = 0; NEAR.more = false; for (const e of C) { if (e.near2) continue; const have = NEAR.cache.has(e.p); if (!NEAR.first && !NEAR.one && (built || !have && e.d3 > 30 * zz)) continue; if (!have && built && NEAR.one) { NEAR.more = true; continue; } const q = nearSlot(); if (!q) break; if (!have || !NEAR.first && !NEAR.one) built++;   // a new body comes when it is finished (npcAhead; whoever is suddenly right there gets one at once); after a teleport all at once, behind the loading screen one at a time
    const b = npcBody(e.p); b.used = true; q.e = e; q.body = b; q.m.geometry = b.geo; q.m.visible = true; q.fresh = true; e.near2 = true; e.slot = q; poseEntry(e, time, true); }
  // the few who are nearest are drawn with all their triangles, the others with fewer over the same points: from there on the difference is less than a dot
  for (let i = 0; i < C.length; i++) { const e = C[i], q = e.slot; if (!q) continue; const r = q.close ? NEAR.fineOut : NEAR.fineIn, on = i < NEAR.fine && e.d3 < r * r * zz && !NEAR.plain; if (on !== q.close || q.m.geometry.groups !== q.body.sets[on ? 0 : 1]) { q.close = on; q.m.geometry.groups = q.body.sets[on ? 0 : 1]; } }
  NEAR.first = false; NPC.nearTris = 0; for (const q of NEAR.slots) if (q.e) { NPC.nearTris += q.close ? q.body.tris : q.body.few; }
}
// what the hands do, by activity: [roll (palm turned down is plus), wrist bend back, finger curl, finger end curl, thumb across, thumb lifted off the palm]
const HANDS = { rest: [.12, .05, .16, .22, .15], walk: [.10, .02, .22, .30, .20], carry: [0, 0, -.12, .10, .75], read: [0, 0, -.16, -.26, .95, .42], reach: [.1, .15, .05, .35, .5], lean: [.95, .10, .30, .45, .30], dangle: [.15, -.10, .75, 1.05, .8], stem: [0, 0, .20, .15, .9, .2], sleep: [1.0, .05, .05, .10, .10], toilet: [1.25, .35, .10, .15, .10], sink: [.2, .1, .15, .20, .1], drink: [.8, .3, .25, .35, .3], bowl: [-1.25, .45, .10, .25, .2], spoon: [.7, .2, .75, .9, .9], stairs: [1.2, .4, .15, .2, .1], floor: [1.35, 1.0, .02, .05, .05],
  wave: [.10, -.05, -.06, -.04, .20], point: [1.10, .02, .02, .05, .25], run: [.10, .05, .80, .95, .70], lap: [1.25, .30, .14, .20, .12], open: [-1.0, .30, .10, .15, .10], stop: [1.35, .30, -.06, -.04, .20] };   // the last line: in the lobby (lobby-people.js)
// a grip from a line of HANDS (PHAND, people-geo.js). The outer fingers bend a little more than the forefinger, the thumb goes along
const CURL = [.88, 1, 1.08, 1.16], NAT = new Map(); function natural(K) { let v = NAT.get(K); if (v) return v; v = new Float32Array(PHAND.N); for (let f = 0; f < 4; f++) { v[f * 2] = K[2] * CURL[f]; v[f * 2 + 1] = K[3] * CURL[f]; } v[8] = -.08 + K[4] * .7; v[9] = -.12 + (K[5] || 0); v[10] = .12 + .30 * Math.max(0, K[2]); v[11] = .12 + .30 * Math.max(0, K[3]); v[12] = Math.min(1, .6 + K[2]); NAT.set(K, v); return v; }
// how a hand holds the open book: a frame at its outer edge, given along the page (u, away from the back), up the page (y) and out of it (n). The palm lies behind the board, the fingers up
// and across it, the thumb comes round the edge on to the page. Hands differ in size and the book does not: the hand lies as far out and as far behind as it is thick
const BOOKHOLD = (() => { const t = .075, c = Math.cos(t), s = Math.sin(t), F = [-.6 * c, .8 * c, s], N = [.6 * s, -.8 * s, c], Z = [N[1] * F[2] - N[2] * F[1], N[2] * F[0] - N[0] * F[2], N[0] * F[1] - N[1] * F[0]]; return { F, N, Z, at: (h, H) => [PG.BK.w + .0050 + .0145 * h * H.sx, -.097, -.004 - .0225 * h * H.sx] }; })();
const boxFar = (a, b, c) => { const x = Math.max(a, 0), y = Math.max(b, 0), z = Math.max(c, 0); return Math.sqrt(x * x + y * y + z * z) + Math.min(0, Math.max(a, b, c)); };
const pageTop = u => { const v = Math.min(1, Math.max(0, u / (PG.BK.w - .009))); return .010 + .021 * Math.sin(Math.min(1, v * 1.6) * Math.PI / 2) * (1 - .55 * v * v); };   // as PG.openBook has it
const bookFar = (u, y, n) => { const b = PG.BK, cy = Math.abs(y - b.y0 - b.h / 2) - b.h / 2; return Math.min(boxFar(u - b.w, cy, Math.abs(n + .002) - .002), boxFar(u - b.w + .009, cy + .0034, Math.max(n - pageTop(u), -n))); };   // from the surface of the open book (one side of it)
const STEM = [[.055, .0575], [.106, .0575], [.113, .064], [.136, .0535], [.158, .0305], [.192, .0305], [.355, .0585], [.626, .033], [.818, .025], [.843, .0385], [.866, .0265]], stemAt = y => { let i = 0; while (i < STEM.length - 2 && y > STEM[i + 1][0]) i++; const [a, b] = [STEM[i], STEM[i + 1]], t = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0]))); return a[1] + (b[1] - a[1]) * t; };   // a baluster (gallery-geo.js)
const CARRYUP = .071;   // how far up the arm the hand sits that carries a shut book: its back then lies between thumb and fingers
const GRIPS = {   // what the fingers close on; worked out once for each body
  read: function* (H, h) { const W = BOOKHOLD.at(h, H), { F, N, Z } = BOOKHOLD, uyn = p => [0, 1, 2].map(j => W[j] + h * (-p[0] * N[j] - p[1] * F[j] + p[2] * Z[j])), v = natural(HANDS.read); return yield* PHAND.closing(H, p => { const q = uyn(p); return bookFar(q[0], q[1], q[2]) / h; }, v, { thumb: p => { const q = uyn(p), a = Math.max(0, q[0] - .184), b = Math.max(0, .012 - q[2]); return 2 * a * a + 4 * b * b; } }); },
  carry: function* (H, h, fem) { const s = fem ? .94 : 1.02, T = GEO.BOOK, v = yield* PHAND.closing(H, p => boxFar(Math.abs(p[0] - CBOOK[0] * s) - T.T / 2 * s, Math.abs(p[1] + CARRYUP - CBOOK[1] * s) - T.W / 2 * s, Math.abs(p[2]) - T.L / 2 * s), natural(HANDS.carry), { thumb: p => { const a = Math.max(0, p[0] - (CBOOK[0] - T.T / 2) * s), b = Math.max(0, p[1] + CARRYUP + .006); return 4 * a * a + b * b; } }); v[13] = CARRYUP; return v; },
  spoon: H => PHAND.closing(H, p => Math.hypot(p[0] + .030, p[2] + .040, Math.max(0, Math.abs(p[1] + .088) - .065)) - .004, natural(HANDS.spoon), { free: true }) };   // (the fingers make a loose fist, only the thumb looks for the handle)
const gripOf = (body, name, h, fem) => body.hand.grips[name] || (body.hand.grips[name] = PHAND.all(GRIPS[name](body.hand, h, fem)));
function* gripSteps(b, h, fem) { for (const k of ['read', 'carry']) { if (!b.hand.grips[k]) b.hand.grips[k] = yield* GRIPS[k](b.hand, h, fem); yield; } }   // the grips most often needed, with the body
const _air = new Float32Array(PHAND.N), _el = [0, 0, 0];
// the elbow for a wrist that has moved a little: arm and forearm keep their lengths, it stays on the side where it was
function elbowTo(ax, ay, az, E, H, x, y, z, o) {
  const a = Math.hypot(E[12] - ax, E[13] - ay, E[14] - az), b = Math.hypot(H[12] - E[12], H[13] - E[13], H[14] - E[14]), dx = x - ax, dy = y - ay, dz = z - az, d = Math.hypot(dx, dy, dz) || 1e-6, D = Math.min(a + b - 1e-4, d), c = (a * a + D * D - b * b) / (2 * D), r = Math.sqrt(Math.max(0, a * a - c * c)), ux = dx / d, uy = dy / d, uz = dz / d;
  let px = E[12] - ax, py = E[13] - ay, pz = E[14] - az; const k = px * ux + py * uy + pz * uz; px -= k * ux; py -= k * uy; pz -= k * uz; const l = Math.hypot(px, py, pz) || 1e-6; o[0] = ax + ux * c + px / l * r; o[1] = ay + uy * c + py / l * r; o[2] = az + uz * c + pz / l * r; return o;
}
const _nqh = new THREE.Quaternion(), _hold = { f: [0, 0, 0], n: [0, 0, 0], z: [0, 0, 0], p: [0, 0, 0], a: [0, 0, 0] };
const _n = Array.from({ length: 10 }, () => new THREE.Matrix4()), _nq = Array.from({ length: 8 }, Q4), _nv = [V3(), V3(), V3(), V3()], ZAX = new THREE.Vector3(0, 0, 1), YAX = new THREE.Vector3(0, 1, 0);
function rotOf(M, q) { _n[9].extractRotation(M); return q.setFromRotationMatrix(_n[9]); }
// The skirt of a smock. Standing and walking, each half follows its thigh. Seated (thigh raised), the front lies over the
// thighs and its middle drops as a curtain to the seat, and the back lies flat on the seat: nothing goes below it.
// At the railing (rail) the smock is pulled up: it ends just behind the balusters, which stand between the legs.
// Bones that are not a joint are written straight into the skeleton: T is the trunk, R the pelvis at size 1.
function thighUp(t, H, K) { const dx = K[12] - H[12], dy = K[13] - H[13], dz = K[14] - H[14]; return smooth(Math.max(0, Math.min(1, (Math.atan2(-(dx * t[8] + dy * t[9] + dz * t[10]), -(dx * t[4] + dy * t[5] + dz * t[6])) - .55) / .65))); }   // how far a thigh is raised, 0 hanging .. 1 as when sitting
function skirtBones(set, out, side, T, H, K, h, C, w, rail, cap) { // cap: never more seated than that (in the lobby: one raised leg of somebody who runs is no seat)
  const t = T.elements, B = PN.B, dx = K[12] - H[12], dy = K[13] - H[13], dz = K[14] - H[14], up = Math.min(cap == null ? 1 : cap, thighUp(t, H, K));
  const flat = Math.hypot(dx, dz) || 1, fx = dx / flat, fz = dz / flat, seat = H[13] - .095 * h - .045, short = Math.max(.008, .07 * w - .062), reach = rail ? short : .72 * flat / h, s = rail ? 1 + (short / .44 - 1) * up : 1;
  set(B.SFL + side, limbBone(_n[6], H[12], H[13], H[14], H[12] + dx * s, H[13] + dy * s, H[14] + dz * s, t[0], t[1], t[2], h, C.TH));
  const wide = (o, k) => { const ax = (side ? 1 : -1) * C.HX * (1 - k), az = 0; for (let r = 0; r < 3; r++) { const a = out[o + r], c = out[o + 8 + r]; out[o + 12 + r] += a * ax + c * az; out[o + r] = a * k; out[o + 8 + r] = c * k; } }, loose = 1 + .16 * up;   // around the leg's own axis
  const sf = (B.SFL + side) * 16, sb = (B.SBL + side) * 16, hm = (B.HML + side) * 16, cur = B.CUR * 16, b2 = ((side ? B.LR : B.LL) + 2) * 16;
  if (!rail) wide(sf, loose);
  // a flat piece: rest x stays across the body, the rest point (0, ry, rz) lands at P, and the rest is squeezed around it
  const piece = (o, ry, rz, px, py, pz, ky, kz) => { for (let r = 0; r < 3; r++) { out[o + r] = t[r]; out[o + 4 + r] = t[4 + r] * ky; out[o + 8 + r] = t[8 + r] * kz; out[o + 12 + r] = [px, py, pz][r] - t[4 + r] * ky * ry - t[8 + r] * kz * rz; } out[o + 3] = out[o + 7] = out[o + 11] = 0; out[o + 15] = 1; };
  const cx = t[12] + fx * reach * h, cz = t[14] + fz * reach * h;
  // the back: from the hips forwards, flat on the seat
  const k = (rail ? short : .6 * flat / h) / .46;
  for (let r = 0; r < 3; r++) { out[sb + r] = t[r]; out[sb + 4 + r] = -[fx, 0, fz][r] * h * k; out[sb + 8 + r] = [0, .08, 0][r] * h; out[sb + 12 + r] = [t[12], seat, t[14]][r]; } out[sb + 3] = out[sb + 7] = out[sb + 11] = 0; out[sb + 15] = 1;
  for (let j = 0; j < 16; j++) out[sb + j] = out[sf + j] + (out[sb + j] - out[sf + j]) * up;
  // the hem over the legs: over the knee, or at the railing straight down to the seat
  for (let j = 0; j < 16; j++) out[hm + j] = out[b2 + j] + (out[b2 + 16 + j] - out[b2 + j]) * .5;
  if (rail && up > 0) { const a = out.slice(hm, hm + 16); piece(hm, -.45, -.09, cx, seat + .01 * h, cz, .25, .25); for (let j = 0; j < 16; j++) out[hm + j] = a[j] + (out[hm + j] - a[j]) * up; }
  if (!rail) wide(hm, loose);
  // the middle of the front hem (made once both thighs are known)
  if (side) { const a = new Float32Array(16), o = (B.SFL) * 16; for (let j = 0; j < 16; j++) a[j] = (out[o + j] + out[o + 16 + j]) / 2; piece(cur, -.45, -.09, rail ? cx : t[12] + fx * .42 * flat, seat, rail ? cz : t[14] + fz * .42 * flat, .25, .25); for (let j = 0; j < 16; j++) out[cur + j] = a[j] + (out[cur + j] - a[j]) * up; }
  return rail ? up : 0;
}
// at the railing the hands lie round the stems beside the one between the legs, the palm on the outside of the stem, the fingers forward round it. o: the frame to fill in, as for the book
function railHold(e, side, sg, h, HD, s, o) {
  const A = s.s.A, c = Math.cos(A.yaw), n = Math.sin(A.yaw), m = e.cM.elements, y = .262, r = stemAt(y) + .0235 * h * HD.sx, way = (q, x, y, z) => { const X = x * c + z * n, Z = -x * n + z * c; for (let j = 0; j < 3; j++) q[j] = m[j] * X + m[4 + j] * y + m[8 + j] * Z; };
  way(o.f, -sg * .10, -.16, -.982); way(o.n, -sg * .995, 0, .10 * 1.013); const P = o.p; way(P, sg * (.25 + r), y, -.7 + .062 * h); for (let j = 0; j < 3; j++) P[j] += m[j] * A.x + m[4 + j] * (A.y || 0) + m[8 + j] * A.z + m[12 + j]; P[0] += e.px || 0; P[2] += e.pz || 0;
  const d = o.f[0] * o.n[0] + o.f[1] * o.n[1] + o.f[2] * o.n[2]; for (let j = 0; j < 3; j++) o.f[j] -= d * o.n[j]; const l = Math.hypot(...o.f); for (let j = 0; j < 3; j++) o.f[j] /= l; way(o.a, sg * .25, 0, -.7); for (let j = 0; j < 3; j++) o.a[j] += m[j] * A.x + m[4 + j] * (A.y || 0) + m[8 + j] * A.z + m[12 + j]; o.a[0] += e.px || 0; o.a[2] += e.pz || 0;
}
function railGrip(body, side, sg, h, o) {
  const g = body.hand.grips; if (g['stem' + side]) return g['stem' + side]; const { p: W, f: F, n: N, z: Z, a: A } = o;
  return g['stem' + side] = PHAND.close(body.hand, p => { const q = j => W[j] + h * (-p[0] * N[j] - p[1] * F[j] + p[2] * Z[j]); return (Math.hypot(q(0) - A[0], q(2) - A[2]) - stemAt(q(1) - A[1])) / h; }, natural(HANDS.stem));
}
// 0 .. 1: how far the thumb of a side is lifted because a leaf goes by under it (the leaf: drawPerson)
function leafing(e, js, side) {
  if (js.turn != null) { const t = performance.now() / 1000; if (js.turn >= 0) e.leafT = t; return e.leafT != null && t - e.leafT < .7 && !NPC.frozen || js.turn >= 0 ? 1 : 0; }
  if (!e.state || e.state.round) return 0; const tp = (((e.state.sec || 0) + e.p.i * 3.1) % 9 + 9) % 9; return side ? tp > 8.65 || tp < .45 ? 1 : 0 : tp > .25 && tp < 1.05 ? 1 : 0;
}
function nearPose(e, js, s) {   // e.chest, e.breath, e.hands: only in the lobby, where the chest turns and bends by itself (lobby-people.js)
  const Ch = e.chest || _M[0], q = e.slot, out = q.sk.boneMatrices, RI = q.body.inv, L = npcLook(e.p), d = e.p.d, h = d.h, [R, Nk, SL, EL, HL, SR, ER, HR, TL, KL, AL, TR, KR, AR] = _M, B = PN.B, C = PN.R, now = performance.now() / 1000;
  const set = (b, M) => { const a = M.elements, o = b * 16; for (let c = 0; c < 4; c++) { const x = RI[o + c * 4], y = RI[o + c * 4 + 1], z = RI[o + c * 4 + 2], w = RI[o + c * 4 + 3]; for (let r = 0; r < 4; r++) out[o + c * 4 + r] = a[r] * x + a[4 + r] * y + a[8 + r] * z + a[12 + r] * w; } };
  const at = (M, x, y, z, Q) => { _n[8].compose(_nv[0].set(x, y, z), Q, _nv[1].set(h, h, h)); return M.multiplyMatrices(R, _n[8]); };
  const T = _n[0].copy(R).scale(_nv[1].set(h, h, h)); set(B.TOR, T);
  const br = NPC.frozen ? 0 : Math.sin(now * 1.5 + e.p.i * 2), bk = e.breath || 1, ch = _n[1].copy(T); if (e.chest) ch.copy(Ch).scale(_nv[1].set(h, h, h)); ch.multiply(_n[8].makeTranslation(0, .0012 * br * bk, -.0022 * br * bk)); set(B.CHE, ch);
  // neck and head
  rotOf(Ch, _nq[0]); rotOf(Nk, _nq[1]); _nv[2].setFromMatrixPosition(Nk); _nv[1].set(h, h, h); set(B.HEA, _n[2].compose(_nv[2], _nq[1], _nv[1])); set(B.NKH, _n[3].compose(_nv[2], _nq[2].copy(_nq[0]).slerp(_nq[1], .5), _nv[1]));
  // eyes: open and blinking, lowered over a book, closed in sleep
  const pose = s ? s.pose : 'stand', asleep = js.cover > .55, down = js.book === 2 ? .42 : pose === 'eat' ? .30 : pose === 'lean' || pose === 'dangle' ? .16 : .04, bt = (now * .27 + e.p.i * .37 + (e.p.seed % 97) / 97) % 1, blink = NPC.frozen ? 0 : bt < .035 ? Math.sin(bt / .035 * Math.PI) : 0, lid = asleep ? .80 : Math.max(down * .62 + .13, blink * .82); 
  for (let i = 0; i < 2; i++) { const sg = i ? 1 : -1; for (const [b, a] of [[i ? B.EYR : B.EYL, -down * .75], [i ? B.LDR : B.LDL, -lid]]) { _n[8].compose(_nv[0].set(sg * C.EYE[0], C.EYE[1] - C.NY, C.EYE[2]), _nq[3].setFromAxisAngle(XAX, a), ONE); set(b, _n[4].multiplyMatrices(_n[2], _n[8])); } }
  // arms
  const kind = js.book === 2 ? 'read' : pose === 'walk' ? 'walk' : asleep ? 'sleep' : HANDS[pose] ? pose : pose === 'eat' ? 'bowl' : pose === 'sitStair' ? 'stairs' : pose === 'read' || pose === 'readSit' ? 'reach' : 'rest', re = Ch.elements;
  for (let side = 0; side < 2; side++) {
    const sg = side ? 1 : -1, bb = side ? B.AR : B.AL, xb = side ? B.XR : B.XL, S = side ? SR : SL, E = (side ? ER : EL).elements, H = (side ? HR : HL).elements, x = sg * L.shX, y = d.shY * .936, ax = re[0] * x + re[4] * y + re[12], ay = re[1] * x + re[5] * y + re[13], az = re[2] * x + re[6] * y + re[14];
    let hx1 = H[12], hy1 = H[13], hz1 = H[14], ex = E[12], ey = E[13], ez = E[14], fix = false; const hold = js.book === 2, stem = !hold && pose === 'dangle' && s.until > 0, hq = q.hq[side], hv = q.hv[side], f = q.fresh || NPC.frozen ? 1 : Math.min(1, Math.max(0, (e.dtp == null ? 1 : e.dtp)) * 5), HD = q.body.hand;   // hands turn over a fifth of a second or so
    const what = e.hands ? e.hands[side] : side && js.book === 1 ? 'carry' : side && pose === 'eat' ? 'spoon' : kind, K = HANDS[what]; hv[PHAND.N] += ((hold || stem ? 1 : 0) - hv[PHAND.N]) * f;
    if (hold || stem) {
      const F_ = _hold.f, N_ = _hold.n, Z_ = _hold.z; if (stem) railHold(e, side, sg, h, HD, s, _hold); else { const k = _bookM.elements, ca = Math.cos(PG.BK.ang), sa = Math.sin(PG.BK.ang), W = BOOKHOLD.at(h, HD); for (let j = 0; j < 3; j++) { const u = sg * k[j] * ca + k[8 + j] * sa, n = -sg * k[j] * sa + k[8 + j] * ca, v = k[4 + j]; F_[j] = BOOKHOLD.F[0] * u + BOOKHOLD.F[1] * v + BOOKHOLD.F[2] * n; N_[j] = BOOKHOLD.N[0] * u + BOOKHOLD.N[1] * v + BOOKHOLD.N[2] * n; _hold.p[j] = k[12 + j] + u * W[0] + v * W[1] + n * W[2]; } }
      const w = hv[PHAND.N]; hx1 += (_hold.p[0] - hx1) * w; hy1 += (_hold.p[1] - hy1) * w; hz1 += (_hold.p[2] - hz1) * w; fix = true;   // the wrist: the book's edge then sits between thumb and fingers
      for (let j = 0; j < 3; j++) { const a = (j + 1) % 3, b = (j + 2) % 3; Z_[j] = -sg * N_[a] * -F_[b] - -sg * N_[b] * -F_[a]; }
      _n[9].set(-sg * N_[0], -F_[0], Z_[0], 0, -sg * N_[1], -F_[1], Z_[1], 0, -sg * N_[2], -F_[2], Z_[2], 0, 0, 0, 0, 1);
    } else if (hv[13] > .001) { const g = (side ? _B[5] : _B[4]).elements, l = Math.hypot(g[4], g[5], g[6]) || 1, w = hv[13] * h / l; hx1 += g[4] * w; hy1 += g[5] * w; hz1 += g[6] * w; fix = true; }
    if (fix) { elbowTo(ax, ay, az, E, H, hx1, hy1, hz1, _el); ex = _el[0]; ey = _el[1]; ez = _el[2]; }
    hinge(ax, ay, az, ex, ey, ez, hx1, hy1, hz1, S, 1); const hx = _hg[0], hy = _hg[1], hz = _hg[2], U = limbBone(_n[4], ax, ay, az, ex, ey, ez, hx, hy, hz, h, C.UA), F = limbBone(_n[5], ex, ey, ez, hx1, hy1, hz1, hx, hy, hz, h, C.FA); if (hold || stem) _nqh.setFromRotationMatrix(_n[9]); else if (what === 'carry') rotOf(_B[5], _nqh);   // a carried book goes with the arm of the pose, and the hand with the book
    set(bb + 1, U); rotOf(U, _nq[1]); _nv[1].set(h, h, h); set(bb, _n[6].compose(_nv[2].set(ax, ay, az), _nq[2].copy(_nq[0]).multiply(_nq[3].setFromAxisAngle(ZAX, sg * C.A * 0)).slerp(_nq[1], .5), _nv[1]));
    rotOf(F, _nq[4]); set(bb + 3, F); set(bb + 2, _n[6].compose(_nv[2].set(ex, ey, ez), _nq[2].copy(_nq[1]).slerp(_nq[4], .5), _nv[1]));
    const want = hold || stem || what === 'carry' ? _nq[5].copy(_nq[4]).invert().multiply(_nqh) : _nq[5].setFromAxisAngle(YAX, sg * K[0]).multiply(_nq[3].setFromAxisAngle(ZAX, sg * K[1]));
    let G = stem ? railGrip(q.body, side, sg, h, _hold) : GRIPS[what] ? gripOf(q.body, what, h, L.fem) : natural(K);
    if (hold) { const up = leafing(e, js, side); if (up > 0) { _air.set(G); _air[9] += .30 * up; _air[10] -= .22 * up; _air[11] -= .18 * up; G = _air; } }   // the thumb lets the leaf through
    hq.slerp(want, f); for (let j = 0; j < PHAND.N; j++) hv[j] += (G[j] - hv[j]) * f;
    _nq[6].copy(_nq[4]).multiply(hq); set(bb + 4, _n[6].compose(_nv[2].set(ex, ey, ez), _nq[2].copy(_nq[4]).multiply(_nq[3].set(0, hq.y, 0, hq.w).normalize().slerp(_nq[7].identity(), .5)), _nv[1].set(h, h * 1, h)));
    const HM = _n[7].compose(_nv[2].set(hx1, hy1, hz1), _nq[6], _nv[1].set(h, h, h)); set(bb + 5, HM); if (side && pose === 'eat') _spoonM.makeTranslation(-.030, -.098, -.040).premultiply(HM);
    const m = PHAND.bones(HD, side, hv, RI, (bb + 5) * 16), a = HM.elements; for (let b = 0; b < 11; b++) { const o = (b < 2 ? bb + 6 + b : b === 8 ? bb + 8 : b > 8 ? xb + b - 3 : xb + b - 2) * 16, i = b * 12; for (let c = 0; c < 4; c++) { const x = m[i + c * 3], y = m[i + c * 3 + 1], z = m[i + c * 3 + 2], w = c === 3 ? 1 : 0; for (let r = 0; r < 3; r++) out[o + c * 4 + r] = a[r] * x + a[4 + r] * y + a[8 + r] * z + a[12 + r] * w; out[o + c * 4 + 3] = w; } }
  }
  // legs
  if (e.chest) rotOf(R, _nq[0]); const cap = e.chest ? Math.min(thighUp(T.elements, TL.elements, KL.elements), thighUp(T.elements, TR.elements, KR.elements)) : null; let bare = 0;
  for (let side = 0; side < 2; side++) {
    const bb = side ? B.LR : B.LL, TM = side ? TR : TL, t = TM.elements, K = (side ? KR : KL).elements, A = side ? AR : AL, a = A.elements; hinge(t[12], t[13], t[14], K[12], K[13], K[14], a[12], a[13], a[14], TM, -1); const hx = _hg[0], hy = _hg[1], hz = _hg[2];
    const U = limbBone(_n[4], t[12], t[13], t[14], K[12], K[13], K[14], hx, hy, hz, h, C.TH), F = limbBone(_n[5], K[12], K[13], K[14], a[12], a[13], a[14], hx, hy, hz, h, C.SH); set(bb + 1, U); rotOf(U, _nq[1]); set(bb + 3, F); rotOf(F, _nq[4]); _nv[1].set(h, h, h);
    set(bb, _n[6].compose(_nv[2].set(t[12], t[13], t[14]), _nq[2].copy(_nq[0]).slerp(_nq[1], .5), _nv[1])); set(bb + 2, _n[6].compose(_nv[2].set(K[12], K[13], K[14]), _nq[2].copy(_nq[1]).slerp(_nq[4], .5), _nv[1]));
    if (L.smock || L.skirt) bare = Math.max(bare, skirtBones(set, out, side, T, t, K, h, C, d.w, pose === 'dangle', cap));   // after the knee: the hem is made from it
    _n[8].multiplyMatrices(A, FOOT_OUT[side]); rotOf(_n[8], _nq[5]); if (js.cover > .01) _nq[5].slerp(_nq[3].copy(_nq[4]).multiply(_nq[7].setFromEuler(_eu.set(-.35, 0, 0))).multiply(_nq[7].setFromAxisAngle(YAX, side ? -.45 : .45)), Math.min(1, js.cover * 1.5)); { const f = h * (1 - .45 * Math.min(1, js.cover * 1.5)); set(bb + 5, _n[6].compose(_nv[2].set(a[12], a[13], a[14]), _nq[5], _nv[3].set(f, f, f))); } set(bb + 4, _n[6].compose(_nv[2], _nq[2].copy(_nq[4]).slerp(_nq[5], .5), _nv[1]));
  }
  const mt = nearMats(asleep, bare > .5); if (q.m.material !== mt) q.m.material = mt;
  if (js.cover > .01) { // under the blanket: skirts and sleeves are pressed flat, so they do not poke through
    const y0 = R.elements[13] - .055 * h, g = Math.min(1, js.cover * 1.4), f = 1 - .42 * g, flat = (b, k) => { const o = b * 16; out[o + 1] *= k; out[o + 5] *= k; out[o + 9] *= k; out[o + 13] = y0 + (out[o + 13] - y0) * k; };
    flat(B.TOR, f); flat(B.CHE, 1 - .20 * g); for (let b = B.LL; b < B.EYL; b++) flat(b, 1 - ((b - B.LL) % 6 < 4 ? .60 : .35) * g); for (let b = B.SFL; b <= B.CUR; b++) flat(b, 1 - .60 * g); for (let b = B.XL; b < B.N; b++) flat(b, 1 - .34 * g); for (const a of [B.AL, B.AR]) for (let j = 0; j < 9; j++) flat(a + j, 1 - (j < 3 ? .22 : .34) * g);
  }
  q.fresh = false;
}
function npcFill() { // copy the matrices of the people in view into the draw lists
  const P = NPC.parts, DR = NPC.draw, BK0 = PI_.book, F0 = PI_.fArmL, F1 = PI_.footR, LOW = PI_.lowL; let full = NPC.filled !== NPC.list; NPC.filled = NPC.list;
  if (!full) for (const e of NPC.list) if ((e.posed && (e.vis || e.d2 < 225)) !== e.fOn || (e.fOn && (e.near2 !== e.fNear || e.covered !== e.fCov))) { full = true; break; }
  if (!full) same: for (const e of NPC.list) { // the same people as in the last frame: only those who moved
    if (!e.fOn || !e.fresh) continue; const o = e.idx * 16, K = e.kit, at = e.at;
    for (let j = 0; j < K.length; j++) { const n = at[j]; if (n === -2) continue; const it = K[j], a = P[it.k].instanceMatrix.array, none = a[o] === 0 && a[o + 1] === 0 && a[o + 2] === 0; if (none !== (n === -1)) { full = true; break same; } if (none) continue; const b = it.q.mesh.instanceMatrix.array, t = n * 16; for (let i = 0; i < 16; i++) b[t + i] = a[o + i]; b[t + 3] = e.born || 0; it.q.moved = true; }
    e.fresh = false;
  }
  if (full) {
    for (const q of DR) { q.moved = q.n > 0; q.n = 0; }
    for (const e of NPC.list) {
      e.fOn = e.posed && (e.vis || e.d2 < 225); e.fNear = e.near2; e.fCov = e.covered; if (!e.fOn) continue; if (e.young) { e.young = false; e.born = npcClock(); } e.fresh = false; const o = e.idx * 16, K = e.kit, at = e.at || (e.at = new Int16Array(K.length));
      for (let j = 0; j < K.length; j++) { const it = K[j]; if (e.near2 ? it.k < BK0 || it.k >= LOW || it.lv === 2 : it.lv === 1 || (e.covered && (it.k >= F0 && it.k <= F1 || it.k >= LOW))) { at[j] = -2; continue; }
        const a = P[it.k].instanceMatrix.array; if (a[o] === 0 && a[o + 1] === 0 && a[o + 2] === 0) { at[j] = -1; continue; } const q = it.q, n = at[j] = q.n++, b = q.mesh.instanceMatrix.array, t = n * 16; for (let i = 0; i < 16; i++) b[t + i] = a[o + i]; b[t + 3] = e.born || 0; q.moved = true;
        const id = e.uid * 32 + it.k; if (q.who[n] !== id) { q.who[n] = id; const c = q.mesh.instanceColor.array, l = n * 3; c[l] = it.r; c[l + 1] = it.g; c[l + 2] = it.b; q.dirty = true; }
      }
    }
  }
  for (const q of DR) { if (!q.moved) continue; q.moved = false; const m = q.mesh; m.count = q.n; m.visible = q.n > 0; if (!q.n) continue; m.instanceMatrix.updateRange.count = q.n * 16; m.instanceMatrix.needsUpdate = true; if (q.dirty) { q.dirty = false; m.instanceColor.needsUpdate = true; } }
}
function npcPickables() { return NPC.parts ? NPC.parts.filter(m => m.userData.npc) : []; }
function npcFromHit(h) { const e = (NPC.bySlot || [])[h.instanceId]; return e ? e.p : null; }
function npcGreet(p) { NPC.greet.set(p.key + '|' + p.i, performance.now()); toast(p.name + ' nods at you, and says nothing.'); recEvent('greet', p.name); }
let npcT = 0;
function npcTick(dt) { npcT += dt; if (NPC.own != null && !st.paused) NPC.own += dt * NPC_MAX; }
function npcTime() { if (NPC.frozen) return NPC.frozenAt; if (!BabelTime.quick) { NPC.own = null; return st.time; } if (NPC.own == null) NPC.own = st.time; return NPC.own; }
// matrices
const _M = Array.from({ length: 16 }, () => new THREE.Matrix4()), _Z = new THREE.Matrix4().makeScale(0, 0, 0), _P = V3(), _S = V3(), _Q = Q4(), _Qb = Q4(), _js = newJS(), _frus = new THREE.Frustum(), _pm = new THREE.Matrix4(), _sph = new THREE.Sphere();
function setPart(k, i, m) { NPC.parts[PI_[k]].setMatrixAt(i, m); }
function partScaled(k, i, J, sx, sy, sz) { const m = _M[15].copy(J); if (sx !== 1 || sy !== 1 || sz !== 1) m.scale(_S.set(sx, sy, sz)); NPC.parts[PI_[k]].setMatrixAt(i, m); }
function child(out, parent, x, y, z, q) { return out.multiplyMatrices(parent, _M[14].compose(_P.set(x, y, z), q, ONE)); }
// a limb bone from joint A to joint B (matrices), rolled so its x axis is the hinge axis hx,hy,hz; s = thickness scale, len = canonical length
function limbBone(o, ax, ay, az, bx, by, bz, hx, hy, hz, s, len) {
  let yx = ax - bx, yy = ay - by, yz = az - bz; const l = Math.hypot(yx, yy, yz) || 1e-6; yx /= l; yy /= l; yz /= l;
  const t = hx * yx + hy * yy + hz * yz; hx -= t * yx; hy -= t * yy; hz -= t * yz; const n = Math.hypot(hx, hy, hz) || 1e-6; hx /= n; hy /= n; hz /= n;
  const zx = hy * yz - hz * yy, zy = hz * yx - hx * yz, zz = hx * yy - hy * yx, k = l / len, e = o.elements;
  e[0] = hx * s; e[1] = hy * s; e[2] = hz * s; e[3] = 0; e[4] = yx * k; e[5] = yy * k; e[6] = yz * k; e[7] = 0; e[8] = zx * s; e[9] = zy * s; e[10] = zz * s; e[11] = 0; e[12] = ax; e[13] = ay; e[14] = az; e[15] = 1; return o;
}
const _hg = [0, 0, 0];
// the hinge axis of a bent elbow or knee (A top, B joint, C end); nearly straight limbs use the x axis of frame F. dir +1 elbow, -1 knee
function hinge(ax, ay, az, bx, by, bz, cx, cy, cz, F, dir) {
  const ux = bx - ax, uy = by - ay, uz = bz - az, fx = cx - bx, fy = cy - by, fz = cz - bz, k = dir / ((Math.hypot(ux, uy, uz) || 1) * (Math.hypot(fx, fy, fz) || 1));
  let x = (uy * fz - uz * fy) * k, y = (uz * fx - ux * fz) * k, z = (ux * fy - uy * fx) * k; const sn = Math.hypot(x, y, z), w = smooth((sn - .10) / .35), e = F.elements, fl = Math.hypot(e[0], e[1], e[2]) || 1;
  if (sn > 1e-5) { x /= sn; y /= sn; z /= sn; } _hg[0] = e[0] / fl * (1 - w) + x * w; _hg[1] = e[1] / fl * (1 - w) + y * w; _hg[2] = e[2] / fl * (1 - w) + z * w; return sn;
}
const _B = Array.from({ length: 12 }, () => new THREE.Matrix4());
const _bookM = new THREE.Matrix4(), _spoonM = new THREE.Matrix4(), AL_ = [0, 0, 0], AR_ = [0, 0, 0];
const FOOT_OUT = [new THREE.Matrix4().makeRotationY(.11), new THREE.Matrix4().makeRotationY(-.11)];
// one person's body: forward kinematics from the joint set, then the bones the shapes hang on. The joints that touch
// things (elbow, wrist, knee, ankle) are exactly the ones of the pose; only the drawn shoulder sits a little closer to
// the neck than the pose's (bodies narrow towards the arm), and every limb is rolled so that it bends about its hinge.
function drawPerson(e, js, s) {
  const p = e.p, d = p.d, h = d.h, i = e.idx, L = npcLook(p), [R, Nk, SL, EL, HL, SR, ER, HR, TL, KL, AL, TR, KR, AR] = _M;
  _Q.setFromEuler(_eu.set(js.pitch, js.yaw, 0, 'YXZ'));
  R.multiplyMatrices(e.cM, _M[14].compose(_P.set(js.x, js.y, js.z), _Q, ONE));
  // step aside smoothly (at most 0.25 m/s) when the player is in the way
  const push = s ? pushFor(e, s, R) : null, tx = push ? push[0] : 0, tz = push ? push[1] : 0, dtp = e.t >= 0 && s ? Math.max(0, s.m - (e.lastM == null ? s.m : e.lastM)) / npcScale() : 1;   // seconds
  if (e.px == null || dtp > 0.5) { e.px = tx; e.pz = tz; } else { const mx = 0.25 * dtp, ddx = tx - e.px, ddz = tz - e.pz, dl = Math.hypot(ddx, ddz); if (dl > mx) { e.px += ddx / dl * mx; e.pz += ddz / dl * mx; } else { e.px = tx; e.pz = tz; } }
  if (s) e.lastM = s.m; R.elements[12] += e.px; R.elements[14] += e.pz;
  const S0 = spots(), rz = js.z - S0.R; if (rz > -2.4 && rz < -.3 && (!s || !s.s || !s.s.A.y || js.y < 1.4)) R.elements[13] += .012 * smooth((rz + 2.385) / .07) * smooth((-.325 - rz) / .07);   // the carpet (rail z -0.36 .. -2.35) is 12 mm thick: stand on it, not in it
  e.wx = R.elements[12]; e.wy = R.elements[13]; e.wz = R.elements[14];
  partScaled('torso', i, R, L.sx, h, h * L.sz * (1 + .10 * Math.max(0, L.heavy)) * (1 - .24 * Math.min(1, js.cover)));
  const greetT = NPC.greet.get(p.key + '|' + p.i), nod = greetT && performance.now() - greetT < 1500 ? Math.sin((performance.now() - greetT) / 1500 * Math.PI * 3) * 0.35 : 0;
  let qn = js.q[0]; if (nod) qn = _Qb.copy(qn).multiply(_qq[1].setFromAxisAngle(XAX, -Math.abs(nod)));
  child(Nk, R, 0, d.neckY, 0, qn); partScaled('head', i, Nk, h, h, h); partScaled('hair', i, Nk, h, h, h);
  child(SL, R, -d.shX, d.shY, 0, js.q[1]); child(EL, SL, 0, -d.ua, 0, js.q[2]); child(HL, EL, 0, -d.fa, 0, _qq[2].identity());
  child(SR, R, d.shX, d.shY, 0, js.q[3]); child(ER, SR, 0, -d.ua, 0, js.q[4]); child(HR, ER, 0, -d.fa, 0, _qq[2].identity());
  child(TL, R, -d.hipX, 0, 0, js.q[5]); child(KL, TL, 0, -d.thigh, 0, js.q[6]); child(AL, KL, 0, -d.shin, 0, js.q[9]);
  child(TR, R, d.hipX, 0, 0, js.q[7]); child(KR, TR, 0, -d.thigh, 0, js.q[8]); child(AR, KR, 0, -d.shin, 0, js.q[10]);
  const P = NPC.parts, re = R.elements, g1 = L.heavy > 0 ? 1 + .10 * L.heavy : 1 + .08 * L.heavy, ga = h * g1 * (L.fem ? .90 : 1), gl = h * g1 * (L.fem ? .98 : 1);
  for (let side = 0; side < 2; side++) { // arms
    const sg = side ? 1 : -1, S = side ? SR : SL, E = (side ? ER : EL).elements, H = (side ? HR : HL).elements, u = side ? 4 : 3, x = sg * L.shX, y = d.shY * .936, ax = re[0] * x + re[4] * y + re[12], ay = re[1] * x + re[5] * y + re[13], az = re[2] * x + re[6] * y + re[14];
    hinge(ax, ay, az, E[12], E[13], E[14], H[12], H[13], H[14], S, 1); const hx = _hg[0], hy = _hg[1], hz = _hg[2];
    P[u].setMatrixAt(i, limbBone(_B[side], ax, ay, az, E[12], E[13], E[14], hx, hy, hz, ga, .29)); P[u + 2].setMatrixAt(i, limbBone(_B[2 + side], E[12], E[13], E[14], H[12], H[13], H[14], hx, hy, hz, ga, .25));
    const m = _B[4 + side].copy(_B[2 + side]), q = m.elements, k = h * (L.fem ? .94 : 1.02) / ga; for (let j = 0; j < 3; j++) { q[j] *= k; q[8 + j] *= k; } q[12] = H[12]; q[13] = H[13]; q[14] = H[14]; P[u + 4].setMatrixAt(i, m);
  }
  let bend = 0; for (let j = 0; j < 3; j++) { AL_[j] = AL.elements[12 + j]; AR_[j] = AR.elements[12 + j]; }
  for (let side = 0; side < 2; side++) { // legs
    const T = (side ? TR : TL), t = T.elements, K = (side ? KR : KL).elements, A = side ? AR : AL, a = A.elements, u = side ? 10 : 9;
    const sn = hinge(t[12], t[13], t[14], K[12], K[13], K[14], a[12], a[13], a[14], T, -1); bend = Math.max(bend, sn); const hx = _hg[0], hy = _hg[1], hz = _hg[2], th = limbBone(_B[6 + side], t[12], t[13], t[14], K[12], K[13], K[14], hx, hy, hz, gl, .43);
    P[u + 2].setMatrixAt(i, limbBone(_B[8 + side], K[12], K[13], K[14], a[12], a[13], a[14], hx, hy, hz, gl, .42)); _B[10 + side].multiplyMatrices(A, FOOT_OUT[side]).scale(_S.set(h, h, h)); P[u + 4].setMatrixAt(i, _B[10 + side]);
    if (L.smock || L.skirt) { const r = R.elements, up = smooth(Math.max(0, Math.min(1, (Math.atan2(-((K[12] - t[12]) * r[8] + (K[13] - t[13]) * r[9] + (K[14] - t[14]) * r[10]), -((K[12] - t[12]) * r[4] + (K[13] - t[13]) * r[5] + (K[14] - t[14]) * r[6])) - .55) / .65))); const rail = s && s.pose === 'dangle', short = Math.max(.03, .07 * d.w - .03); _M[15].copy(th).scale(_S.set(L.sx / (h * g1) * (1 + .30 * up), rail ? 1 - (1 - short / .42) * up : 1, L.sz / g1)); P[u].setMatrixAt(i, _M[15]); P[PI_.lowL + side].setMatrixAt(i, rail && up > .3 ? _Z : _B[8 + side]); P[PI_.bareL + side].setMatrixAt(i, rail && up > .3 ? th : _Z); } else P[u].setMatrixAt(i, th);   // seated, the two halves of the skirt meet across the lap; at the railing the far shape of the thigh is bare
  }
  const hp = (H, out) => out.set(0, -0.045 * h, 0).applyMatrix4(H);
  if (js.book === 2) { // open book: faces the eyes, held near its lower corners
    const a = hp(HL, _v[0]), b = hp(HR, _v[1]), mid = _v[2].addVectors(a, b).multiplyScalar(0.5), head = _v[3].set(0, 0.12 * h, -.05 * h).applyMatrix4(Nk);
    const nz = _v[4].subVectors(head, mid).normalize(), up = _v[5].set(re[4], re[5], re[6]).normalize(), nx = _v[6].crossVectors(up, nz).normalize(); up.crossVectors(nz, nx);
    mid.addScaledVector(nz, 0.012).addScaledVector(up, 0.056); _bookM.makeBasis(nx, up, nz).setPosition(mid);
  }
  e.dtp = dtp; if (e.near2) nearPose(e, js, s);
  // book: open between the hands, closed in the right hand, or flying to where it lands
  e.bookOpen = js.book === 2;
  if (js.book === 2) {
    setPart('book', i, _bookM); const tp = (((e.state && e.state.sec || 0) + p.i * 3.1) % 9 + 9) % 9, turn = js.turn != null ? (js.turn < 0 ? -1 : smooth(js.turn)) : e.state && e.state.round ? -1 : tp < 0.8 ? smooth(tp / 0.8) : -1; e.turnU = turn; // a page turns every 9 seconds
    if (turn >= 0) { child(_M[12], _bookM, 0, 0, 0.012, _qq[3].setFromAxisAngle(_v[0].set(0, 1, 0), -.40 - (Math.PI - .80) * turn)); _M[12].scale(_S.set(1, 1, 1 - 2 * turn || .01)); setPart('page', i, _M[12]); } else setPart('page', i, _Z);
  } else { setPart('book', i, _Z); setPart('page', i, _Z); }
  const cb = _B[5]; // the right hand
  if (js.book === 1) setPart('cbook', i, cb);
  else setPart('cbook', i, _Z);      // once it has left the hand it is a loose book (ragdraw.js)
  // the spoon goes with the right hand; near the mouth its bowl is turned towards it
  if (js.item && e.near2) { const m = _M[12].copy(_spoonM), t = _v[0].set(0, .056 * h, -.098 * h).applyMatrix4(Nk), o = _v[1].setFromMatrixPosition(m), y = _v[2].subVectors(o, t), l = y.length() || 1; y.multiplyScalar(1 / l); const x = _v[3].set(re[0], re[1], re[2]).normalize(); x.addScaledVector(y, -x.dot(y)).normalize(); const z = _v[4].crossVectors(x, y); m.makeBasis(x, y, z).setPosition(o); setPart('spoon', i, m); } else setPart('spoon', i, _Z);
  // soft shadow on the floor: under the feet, or under someone sitting on the floor
  { const ps = s ? s.pose : 'stand', a = AL_, b = AR_, sitting = ps === 'dangle' || ps === 'readSit' || (js.y - (s && s.s ? s.s.A.y : 0)) < .30, bed = s && s.act === 'sleep' && ps !== 'walk';
    if (bed || e.d2 > 1600) setPart('shadow', i, _Z); else {
      const cx = Math.cos(js.yaw) * (e.side ? -1 : 1), sx = Math.sin(js.yaw) * (e.side ? -1 : 1), fx = -sx, fz = -cx; let x, z, w, l, y;
      const floorY = re[13] - js.y + (s && s.s ? s.s.A.y || 0 : 0); if (ps === 'dangle' || ps === 'sitStair') { const q = ps === 'dangle' ? .05 : .13; x = re[12] - fx * q; z = re[14] - fz * q; w = .66; l = ps === 'dangle' ? .60 : .46; y = floorY; }   /* not beyond the edge: it would darken the legs in front of it */
      else if (sitting) { const k = .5; x = re[12] * (1 - k) + (a[0] + b[0]) * .5 * k; z = re[14] * (1 - k) + (a[2] + b[2]) * .5 * k; l = Math.hypot((a[0] + b[0]) * .5 - re[12], (a[2] + b[2]) * .5 - re[14]) + .62; w = .74; y = floorY; }
      else { x = (a[0] + b[0]) * .5 + fx * .05; z = (a[2] + b[2]) * .5 + fz * .05; const dx = a[0] - b[0], dz = a[2] - b[2]; w = .50 + Math.abs(dx * cx - dz * sx); l = .58 + Math.abs(dx * fx + dz * fz) * .9; y = Math.min(a[1], b[1]) - d.ankle; if (y < floorY && y > floorY - .035) y = floorY; }      // (a foot that comes down heel first dips a little: the patch went under the carpet and blinked at every step)
      if (e.shk) { w *= e.shk; l *= e.shk; }   /* (it gives way to the soft shadow, shade.js) */ const m = _M[12].elements; m[0] = cx * w; m[1] = 0; m[2] = -sx * w; m[3] = 0; m[4] = 0; m[5] = 1; m[6] = 0; m[7] = 0; m[8] = sx * l; m[9] = 0; m[10] = cx * l; m[11] = 0; m[12] = x; m[13] = y + .008; m[14] = z; m[15] = 1; setPart('shadow', i, _M[12]);
    } }
  if (js.item) { const c = hp(HL, _v[0]); c.y += 0.02; _qq[0].setFromAxisAngle(_v[1].set(0, 1, 0), js.yaw); _M[12].compose(c, _qq[0], ONE); setPart('item', i, _M[12]); } else setPart('item', i, _Z);
  e.covered = js.cover > .9;
  if (js.cover > 0.01) { // the blanket lies level, whatever the body's tilt; it ends at the foot of the mattress and is drawn up from there
    child(_M[12], R, 0, 0, 0, _qq[2].setFromAxisAngle(XAX, Math.PI / 2 - js.pitch)); const kz = 1 + .34 * Math.max(0, L.heavy) + .5 * Math.max(0, h - 1); const back = LIEZ(h) - 0.41 - 0.66 * h; _M[12].multiply(_M[11].makeTranslation(0, -back, .06 * (1 - kz))).scale(_S.set(1, js.cover * (back + 0.38 * h), kz)); setPart('cover', i, _M[12]);   // higher over heavy people, level with the bed at its foot
  } else setPart('cover', i, _Z);
}
function hidePerson(i) { for (let k = 0; k < PARTS.length; k++) NPC.parts[k].setMatrixAt(i, _Z); }
// player in the way: people on their feet step a little aside (worked out from where they would be without the push)
function pushFor(e, s, R) {
  if (!(s.pose === 'walk' || s.pose === 'stand' || s.pose === 'read' || s.pose === 'eat') || e.fi !== NPC.dfi) return null;
  const px = st.x + NPC.dsi * G.segLen, py = st.y + NPC.dfi * G.floorH, wx = R.elements[12], wy = R.elements[13], wz = R.elements[14];
  if (Math.abs(wy - py - 0.9) > 1.5) return null; const dx = wx - px, dz = wz - st.z, dd = Math.hypot(dx, dz);
  if (dd < 0.75 && dd > 1e-3) { const k = (0.75 - dd) * 0.5; return [dx / dd * k, dz / dd * k]; } return null;
}
function poseEntry(e, time, detail) {
  const s = poseAt(e.p, time, _js, detail); e.state = s;
  drawPerson(e, _js, s); e.t = time; e.posed = true; e.fresh = true; e.stale = false;
  const p = e.p; p.doing = DOING[s.pose === 'walk' && s.act !== 'stand' ? 'walk' : s.pose] || s.act; p.goal = s.act; NPC.posed++;
}
// rough place of a person without posing them (for the in-view test of people not drawn yet)
function approxPos(e, time) {
  const { e: en, m } = npcFind(e.p, time); let x = en.A.x, y = en.A.y || 0, z = en.A.z;
  if (m < en.tA && en.tA > en.t0) { pathAt(en, en.L * (m - en.t0) / (en.tA - en.t0), _pt); x = _pt[0]; z = _pt[1]; y = _pt[2]; }
  _v[0].set(x, y + 0.9, z).applyMatrix4(e.cM); e.wx = _v[0].x; e.wy = _v[0].y; e.wz = _v[0].z;
}
// rest areas ordered by distance, so the cap keeps the nearest people
function roomOrder(SR, FR) { const k = SR + '|' + FR + '|' + G.segLen + '|' + G.floorH; if (NPC._ro && NPC._ro.k === k) return NPC._ro.l; const l = []; for (let si = -SR; si <= SR; si++) for (let fi = -FR; fi <= FR + 1; fi++) l.push([si, fi, Math.hypot(si * G.segLen, fi * G.floorH * 3)]); l.sort((a, b) => a[2] - b[2]); NPC._ro = { k, l }; return l; }
// The drawn people are kept per rest area. When the player steps to the next segment or floor (walking, falling),
// rest areas that stay in range keep their slots and poses (the meshes are shifted instead), new ones are added into
// free slots and the ones out of range are dropped. A full rebuild only happens after a teleport or a layout change.
function cellStep() { // whole segments / floors moved since the last frame (null: a jump, e.g. a teleport)
  const C = NPC.cur; if (!C) return null; if (C.segRef === st.seg && C.floorRef === st.floor) return [0, 0];
  const find = (old, now) => { if (old === now) return 0; const v = valSeed(now, 0); for (let k = 1; k <= 3; k++) { if (valSeed(old, k) === v) return k; if (valSeed(old, -k) === v) return -k; } return valSeed(old, 0) === v ? 0 : null; };
  const ds = find(C.segRef, st.seg), df = find(C.floorRef, st.floor); C.segRef = st.seg; C.floorRef = st.floor; return ds == null || df == null ? null : [ds, df];
}
const _col = typeof THREE !== 'undefined' ? new THREE.Color() : null;
// People are kept for SR segments and FR floors each way (and one floor more above). Towards the ends of that range they fade out, so
// that nobody pops in or out in view; someone who turns up late (rest areas are refilled at most once a second in a fall) fades in.
// The fade itself is in the shader (look.js, FADES). Here: whoever is on a floor that is faded out entirely is not worked out either.
const npcClock = () => performance.now() / 1000 + 1;
function npcFloorGone(e, py) { const H = G.floorH; return Math.abs(Math.floor((e.wy - 0.59) / H) * H - py) >= LK.U.uPFade.value.z; }
function npcReset(keep) {   // keep: the same place, filled afresh: those who were there before do not fade in again
  NPC.had = keep && NPC.list ? new Map(NPC.list.map(e => [e.p, e.born || 0])) : null;
  NPC.rooms = new Map(); NPC.bySlot = []; NPC.free = []; NPC.top = 0; NPC.list = []; NPC.count = 0; NPC.dsi = 0; NPC.dfi = 0;
  NPC.cur = { segRef: st.seg, floorRef: st.floor }; NPC.parts.forEach(m => { m.position.set(0, 0, 0); m.count = 0; }); NPC.group.position.set(0, 0, 0); npcNearReset();
  const { SR, FR } = radii(); NPC.built = { sr: SR, fr: FR, sig: npcSig(), demo: NPC.demo }; NPC.full = false;
}
const npcSyncEnd = () => { const j = NPC.job; NPC.job = null; if (j) runAll(j); };
const npcSync = time => { runAll(npcSyncSteps(time)); };
function* npcSyncSteps(time) { // (in steps only while the people are held back, npcLater: nothing draws them meanwhile)
  // which rest areas are drawn, after a step or a change. Nobody lives where the books have run out, and nobody next to the very last one
  const { SR, FR } = radii(), want = new Map(); let cnt = 0;
  const addRoom = (si, fi, side, ppl, key) => { if (cnt + ppl.length > NK.CAP) return; cnt += ppl.length; want.set(key, { si, fi, side, ppl }); };
  if (NPC.demo) { const f0 = NPC.demo.floor, df = f0 && BM.isSmall(f0) && BM.isSmall(st.floor) ? BM.sNum(f0) - BM.sNum(st.floor) : 0; addRoom(0, NPC.demo.fi + df, 0, NPC.demo.ps || [NPC.demo.p], 'demo'); }
  if (!NPC.demo || !NPC.demo.only) for (const [si, fi] of roomOrder(SR, FR)) for (let side = 0; side < 2; side++) { if (edgeStatA(fi, si) !== 1) continue; const ppl = peopleAt(fi, si, side); if (ppl.length) addRoom(si, fi, side, ppl, ppl[0].room.key); }
  let changedSlots = false;
  for (const [key, R] of NPC.rooms) { const w = want.get(key); if (w && w.ppl === R.ppl) { R.si = w.si; R.fi = w.fi; continue; }
    for (const e of R.list) { for (let k = 0; k < PARTS.length; k++) NPC.parts[k].setMatrixAt(e.idx, _Z); if (e.near2) npcNearDrop(e); NPC.bySlot[e.idx] = null; NPC.free.push(e.idx); } NPC.rooms.delete(key); changedSlots = true; }
  if (changedSlots) NPC.list = NPC.list.filter(e => NPC.bySlot[e.idx] === e);   // who has gone is gone before the pauses below
  const had = NPC.had, late = !!had || !NPC.blank; NPC.had = null; NPC.blank = false;   // after a jump everyone is simply there
  for (const [key, w] of want) { if (NPC.rooms.has(key)) continue; const cM = cellMatrix(w.si + NPC.dsi, w.fi + NPC.dfi, w.side), R = { si: w.si, fi: w.fi, side: w.side, ppl: w.ppl, list: [] };
    for (const p of w.ppl) { const idx = NPC.free.length ? NPC.free.pop() : NPC.top++; const e = { p, uid: ++npcUid, kit: npcKit(p), near2: false, slot: null, d2: 1e9, d3: 1e9, si: w.si, fi: w.fi, side: w.side, cM, idx, near: false, wx: 0, wy: 0, wz: 0, vis: false, t: -1, posed: false, room: R, born: had && had.get(p) || 0, young: late && !(had && had.has(p)) };
      R.list.push(e); NPC.bySlot[idx] = e; approxPos(e, time); for (let k = 0; k < PARTS.length; k++) NPC.parts[k].setMatrixAt(idx, _Z); }
    NPC.rooms.set(key, R); changedSlots = true; yield; }
  while (NPC.top > 0 && !NPC.bySlot[NPC.top - 1]) { NPC.top--; const i = NPC.free.indexOf(NPC.top); if (i >= 0) NPC.free.splice(i, 1); }
  const list = []; for (const R of NPC.rooms.values()) for (const e of R.list) { e.si = R.si; e.fi = R.fi; list.push(e); }
  NPC.list = list; NPC.count = list.length;
  NPC.parts.forEach(m => { m.count = NPC.top; });
}
// Everything about the people near you that takes long the first time, in steps: their shapes, who lives in the rest areas around, what they do today, how they look, and one by one the detailed bodies
// of those who are close. npcRender finds it all made
function* npcPlans(near) { // near: only what one needs to know about the books they have taken out
  if (npcGone() || NPC.demo) return; const time = npcTime(), { SR, FR } = radii(), m = (time - 360) % 1440;
  for (const [si, fi] of roomOrder(SR, FR)) for (let side = 0; side < 2; side++) {
    if (edgeStatA(fi, si) !== 1 || near && (Math.abs(si) > 1 || Math.abs(fi) > 1)) continue; for (const p of peopleAt(fi, si, side)) { const { d } = npcFind(p, time); npcLook(p); if (Math.abs(si) <= 1 && Math.abs(fi) <= 1) for (const q of dayPlan(p, d)) if (ACTS[q.act].toss != null && q.tA <= m) { bookTimes(p, q); if (!q.js.k) q.js.k = handSlot(p, keyJS(p, q, ACTS[q.act].in, 0)); } if (!near && Math.abs(si) + Math.abs(fi) < 2) poseAt(p, time, _js, true); yield; }
  }
}
function* npcSteps() {
  if (!NPC.parts || !lib || npcGone() || NPC.demo) return; yield* npcPlans(); camera.position.set(st.x, st.y + pl.eye, st.z); camera.rotation.set(st.pitch, st.yaw, 0);
  const time = npcTime(); npcReset(false); NPC.blank = true; NPC.dirty = false; NPC.lastSync = performance.now(); yield; yield* npcSyncSteps(time); yield;      // as npcRender does it after a jump, but a room and then a person at a time
  yield* npcPoses(time); yield* npcBodies();
  const was = NEAR.first; for (let i = 0; i < 40; i++) { NEAR.one = true; try { npcRender(); } finally { NEAR.one = false; } if (NPC.hold) NPC.group.visible = false; yield; if (!NEAR.more) break; } NEAR.first = was;
}
// Somebody waited for the library, so it was shown without its people: they are made now, and when everything of theirs is there they come in together, softly
async function npcLater() {
  NPC.hold = true; LK.U.uPAll.value = 0; await inPieces(npcShapes(), 'world', null, 'npcShapes'); npcRebuild(); NPC.group.visible = false; FARP.mesh.visible = false;      /* the far figures: out of the picture while their shader is made, or the next frame stands still waiting for it */ const l = []; { const q = PN.ready && nearSlot(); if (q && !q.e) { const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) g.setAttribute(k, new THREE.Float32BufferAttribute(new Float32Array(9), 3)); q.m.geometry = g; } }
  NPC.group.traverse(m => { if (m.material) l.push(m); }); l.push(FARP.mesh); try { await shaderAsk(l); await breath('world'); await useOnce(FARP.mesh); } finally { FARP.mesh.visible = true; } await breath('world'); await inPieces(npcSteps(), 'world', null, 'npcSteps'); await inPieces(useSteps(NPC.group), 'world', null, 'useSteps'); NPC.hold = false; NPC.fadeT = performance.now();
}
function* npcBodies() { const l = PN.ready && !NEAR.off ? NPC.list.filter(e => e.posed && (e.wx - st.x) ** 2 + (e.wy - st.y) ** 2 + (e.wz - st.z) ** 2 < NEAR.in * NEAR.in && !NEAR.cache.has(e.p)).slice(0, NEAR.max) : []; for (const e of l) if (!NEAR.cache.has(e.p)) yield* npcBodySteps(e.p); }   // the bodies of those close by, a small piece at a time
function* npcPoses(time) { for (const e of NPC.list) e.stale = true; NPC.lastTime = time; for (const e of NPC.list) { const dx = e.wx - st.x, dy = e.wy - st.y, dz = e.wz - st.z; if (!e.stale || npcFloorGone(e, st.y)) continue; poseEntry(e, time, dx * dx + 4 * dy * dy + dz * dz < 900); yield; } }
// He comes back into the library after a while elsewhere (through the lobby's door): everybody has gone on meanwhile. Worked out while the picture goes dark; what is left then comes in the first pictures
function* npcAgain() {
  if (!NPC.parts || !lib || npcGone() || NPC.demo || NPC.hold) return; if (!NPC.cur || NPC.cur.segRef !== st.seg || NPC.cur.floorRef !== st.floor || !NPC.built || NPC.dirty || NPC.full) { yield* npcSteps(); return; }
  const time = npcTime(); for (const e of NPC.list) { npcFind(e.p, time); approxPos(e, time); } yield; yield* npcPoses(time); yield* npcBodies(); for (let i = 0; i < 14; i++) { NEAR.one = true; NEAR.first = false; try { npcRender(); } finally { NEAR.one = false; } yield; if (!NEAR.more) break; }
}
/*@dev*/ window.BabelPeopleSteps = { today: near => { runAll(npcPlans(near)); }, all: () => { runAll(npcSteps()); }, later: () => npcLater(), at: m => { NPC.frozen = true; NPC.frozenAt = st.time = m; } }; /*@/dev*/      // for test/hours.js
function* npcShapes() { // the pieces everybody is made of (npcGeo): kept once they are made
  if (_npcG) return; PN.pieces(); yield; const S = ['torsoM', 'torsoF', 'robeM', 'robeF', 'headM', 'headF', 'beard'].concat(HAIRS.map(k => 'hair' + k)); for (const k of S) { PN.light(k); yield; }
  for (const k of ['uarmM', 'uarmF', 'uarmS', 'fslvM', 'fslvF', 'fslvS', 'farm', 'hand', 'thigh', 'shinB', 'foot']) { PN.light(k); PN.light(k, true); yield; } npcGeo.L = PG.light(); yield; PG.printTex(); yield; yield* npcGeoSteps();
}
function npcRender() {
  if (!NPC.parts || !lib || NPC.hold && !NEAR.one) return; NPC.frame++; if (NPC.fadeT) { const u = Math.min(1, (performance.now() - NPC.fadeT) / 600); LK.U.uPAll.value = u; if (u === 1) NPC.fadeT = 0; }
  if (npcGone()) { if (NPC.group.visible || NPC.cur) { NPC.parts.forEach(m => m.count = 0); NPC.group.visible = false; NPC.list = []; NPC.count = 0; NPC.cur = null; if (NPC.bathBusy) { NPC.bathBusy = false; changed(); } } farpTick(0); NPC.ms = 0; NPC.posed = 0; return; }
  const t0 = performance.now(), time = npcTime(); NPC.posed = 0; NPC.group.visible = true;
  const { SR, FR } = radii(), B = NPC.built, step = cellStep();
  if (NPC.job && (!step || step[0] || step[1] || NPC.full || NPC.dirty)) npcSyncEnd();   // before anything else moves
  if (!step || !B || NPC.full || B.sr !== SR || B.fr !== FR || B.sig !== npcSig() || B.demo !== NPC.demo || Math.abs(NPC.dsi + step[0]) > 40 || Math.abs(NPC.dfi + step[1]) > 40) { const same = !!step && NPC.demo === (B && B.demo); npcReset(same); NPC.blank = !same; NPC.dirty = true; }
  else if (step[0] || step[1]) { NPC.dsi += step[0]; NPC.dfi += step[1]; NPC.dirty = true; }
  // while falling, floors stream past every few frames: refill the rooms at most once a second (the shift keeps the rest in place)
  if (NPC.dirty && !(pl.falling && performance.now() - (NPC.lastSync || 0) < 1000)) { NPC.dirty = false; NPC.lastSync = performance.now(); if (NPC.blank || NPC.had || NPC.demo || pl.falling || !step || !(step[0] || step[1])) npcSync(time); else NPC.job = npcSyncSteps(time); }   // walking over into the next segment: the new rooms fill one after the other, far from here
  if (NPC.job) { const t = performance.now(); do { if (NPC.job.next().done) { NPC.job = null; break; } } while (performance.now() - t < 1.5); }
  // the slots were filled around an earlier segment/floor: shift the meshes instead of re-posing everyone
  // one shift for both reasons: slots filled around an earlier anchor, and a fall that has not moved the anchor yet (play.js fallQ)
  const ox = -NPC.dsi * G.segLen, oy = -NPC.dfi * G.floorH + (typeof fallQ !== 'undefined' ? fallQ.off : 0); for (const m of NPC.parts) if (m.position.x !== ox || m.position.y !== oy) m.position.set(ox, oy, 0); NPC.group.position.set(ox, oy, 0);
  if (camera) { camera.updateMatrixWorld(); _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _frus.setFromProjectionMatrix(_pm); }
  const { segLen: L, floorH: H } = G, x1 = SR * L - 5, x0 = Math.max(0, x1 - 40);
  LK.U.uPRef.value.set(st.x, st.y); LK.U.uPFade.value.set(x1, 1 / (x1 - x0), (FR + 1) * H - 0.1, 1 / (H - 0.2)); LK.U.uPT.value = npcClock();
  const px = st.x - ox, py = st.y - oy, pz = st.z, side = sideOf(st.z), jump = NPC.lastTime == null || Math.abs(time - NPC.lastTime) > 0.5; let bath = false; NPC.lastTime = time;
  for (const e of NPC.list) {
    if (jump) e.stale = true; if (jump || !e.posed && (NPC.frame + e.idx) % 32 === 0) approxPos(e, time);      // another hour (sleep, a long look elsewhere): where everyone is now
    const dx = e.wx - px, dy = e.wy - py, dz = e.wz - pz, d2 = dx * dx + dy * dy * 4 + dz * dz;
    _sph.center.set(e.wx + ox, e.wy + oy, e.wz); _sph.radius = 1.6; const vis = !camera || _frus.intersectsSphere(_sph);
    const close = d2 < 30 * 30 || (vis && e.near2); e.near = close; e.vis = vis; e.d2 = d2; e.d3 = dx * dx + dy * dy + dz * dz;
    if (npcFloorGone(e, py)) { if (e.posed) { hidePerson(e.idx); e.posed = false; } continue; }
    // close: every frame; in view: every 3rd; out of view: every 8th (so nobody is far from where they should be when they come into view).
    // someone who keeps their place (reading, sitting, asleep) and is 10 m away or out of view: a third of that, until the moment they get up
    const q = e.state && e.state.until > e.state.m + time - e.t && (e.d3 > 100 * LENS.k * LENS.k || !vis) ? 3 : 1, turn = NPC.frame + e.idx;
    if (e.stale) { e.stale = false; if (vis || close) { poseEntry(e, time, close); if (close && e.state.round) searchTick(e, ox, oy); } else if (e.posed) { hidePerson(e.idx); e.posed = false; } }      // after such a jump whoever can be seen or is close is worked out at once, the others when they come into view
    else if ((close && turn % q === 0) || (vis && (!e.posed || turn % (3 * q) === 0)) || (e.posed && turn % (8 * q) === 0)) { poseEntry(e, time, close); if (close && e.state.round) searchTick(e, ox, oy); }
    if (e.state && e.state.pose === 'toilet' && e.si === 0 && e.fi === 0 && e.side === side) bath = true;
  }
  npcNear(time); npcFill(); npcPages(ox, oy); farpTick(time);
  if (bath !== NPC.bathBusy) { NPC.bathBusy = bath; changed(); }
  NPC.ms = performance.now() - t0;
}
/*@dev*/
// ---------- dev: pose viewer (shows one person doing one activity, at a chosen moment, next to the real objects) ----------
const NPCDev = {
  acts: Object.keys(ACTS),
  // phase: 'walk' | 'in' | 'hold' | 'out'; u: 0..1 through that phase
  show(act, phase, u, opt) {
    opt = opt || {}; const S = spots(), p0 = { i: 0, key: 'demo', name: 'Demo', h: opt.h || 1.75, w: opt.w || 1, skin: '#e8bf9f', hair: '#3b2a1e', cloth: opt.cloth || '#6f7c86', bed: opt.bed || 2, seed: opt.pseed || 1, side: 0, look: opt.look };
    ['skin', 'hair', 'w', 'h'].forEach(k => { if (opt[k]) p0[k] = opt[k]; });
    const room = { key: 'demo', people: [p0], days: new Map() }; Object.defineProperty(p0, 'room', { value: room, configurable: true }); Object.defineProperty(p0, 'd', { value: npcDims(p0) });
    const r = BM.mulberry(opt.seed || 5), A = approach(act, S, r, p0); if (opt.x != null) A.x = act === 'dangle' ? 0.125 + 0.25 * Math.round((opt.x - 0.125) / 0.25) : opt.x;
    const from = opt.from || (act === 'sleep' || act === 'sink' || act === 'bath' ? [S.aisleX, S.W - 1.2, 0] : [A.x - 3, S.laneA, 0]);
    const e = mkEntry(p0, act, from, A, 0, 30, () => (opt.toss ? 0 : 0.99));
    const m = phase === 'walk' ? e.t0 + (e.tA - e.t0) * u : phase === 'in' ? e.tA + e.dIn * u : phase === 'out' ? e.t1 - e.dOut + e.dOut * u : e.tA + e.dIn + 30 * u;
    p0._k = 0;
    // a fixed plan: the day is this one entry, frozen at minute m
    const plan = [e];
    NPC.demo = { p: p0, e, m, only: opt.only !== false, A, fi: opt.fi || 0, floor: st.floor }; NPC.frozen = true; NPC.frozenAt = 360 + m; NPC.full = true;
    NPC._demoPlan = plan; const ps = npcState(p0, 360 + m); return { A: e.A, m, e, pos: [ps.x, ps.y, ps.z, ps.yaw] };
  },
  // how far the smock's lower edge of the people near you is from their hips (m), the farthest first: cloth that stretches away from its wearer
  cloth() { const B = PN.B, r = []; for (const q of NEAR.slots) { if (!q.e) continue; const o = q.sk.boneMatrices, at = (b, x, y, z) => [0, 1, 2].map(k => o[b * 16 + k] * x + o[b * 16 + 4 + k] * y + o[b * 16 + 8 + k] * z + o[b * 16 + 12 + k]), hip = at(B.TOR, 0, 0, 0); let d = 0;
    for (let b = B.SFL; b <= B.CUR; b++) for (const x of [-.17, .17]) for (const z of [-.13, .13]) { const p = at(b, x, -.45, z), l = Math.hypot(p[0] - hip[0], p[1] - hip[1], p[2] - hip[2]) / q.e.p.d.h; if (!(l <= d)) d = l; } r.push({ d: +d.toFixed(3), name: q.e.p.name }); } return r.sort((a, b) => b.d - a.d); },
  // the detailed body of the demo person, once they are near enough to have one (for the skin test)
  body() { const q = NEAR.slots.find(q => q.e && NPC.demo && q.e.p === NPC.demo.p); return q ? { mesh: q.m, bones: q.sk.boneMatrices, B: PN.B } : null; },
  gone: () => npcGone(), books: () => NB.out, gaps: () => GAPS.list.length, far: () => ({ n: FARP.n, shown: !!(FARP.mesh && FARP.mesh.visible) }),
  // several at once: list of [act, phase, u, opt]; all of them at the moment asked for. walkOn(m) lets them go on by so many minutes
  crowd(list) { const all = list.map(q => { this.show(...q); const d = NPC.demo, k = 60 - d.m; for (const n of ['t0', 'tA', 't1']) d.e[n] += k; return d; }), room = all[0].p.room; all.forEach((d, i) => { d.p.i = i; Object.defineProperty(d.p, 'room', { value: room, configurable: true }); }); room.people = all.map(d => d.p); NPC._demoPlans = all.map(d => [d.e]); Object.assign(NPC.demo, { ps: room.people, m: 60 }); NPC.frozenAt = 420; NPC.full = true; return all.map(d => { d.p._k = 0; const s = npcState(d.p, 420); return [s.x, s.y, s.z, s.yaw]; }); },
  walkOn(m) { NPC.frozenAt = 420 + m; },     // (NPCDev.step is the books' own, npc-throw.js)
  clear() { NPC.demo = null; NPC._demoPlans = null; NPC._demoPlan = null; NPC.frozen = false; NPC.full = true; },
  bodyBoxes() { // world-space corners of every drawn body part of the demo person (for clipping checks)
    const out = []; const de = NPC.list.find(e => NPC.demo && e.p === NPC.demo.p); if (!de) return out; const i = de.idx, m = new THREE.Matrix4(), v = new THREE.Vector3();
    NPC.parts.forEach((mesh, k) => { if (PARTS[k] === 'shadow' || PARTS[k] === 'spoon') return; mesh.getMatrixAt(i, m); if (Math.abs(m.determinant()) < 1e-9) return; const it = de.kit.find(q => q.k === k), g = (it ? it.q.geo : mesh.geometry).attributes.position, pts = []; if (!it) return; // the drawn shape's own surface points
      for (let a = 0; a < g.count; a++) { v.fromBufferAttribute(g, a).applyMatrix4(m); v.x += mesh.position.x; v.y += mesh.position.y; pts.push([v.x, v.y, v.z]); }
      out.push({ part: PARTS[k], pts }); });
    return out;
  },
  partPos(k, idx) { const m = new THREE.Matrix4(), mesh = NPC.parts[PI_[k]], de = NPC.list.find(e => NPC.demo && e.p === NPC.demo.p); mesh.getMatrixAt(idx != null ? idx : de ? de.idx : 0, m); const v = new THREE.Vector3().setFromMatrixPosition(m); v.x += mesh.position.x; v.y += mesh.position.y; return [v.x, v.y, v.z, Math.abs(m.determinant()) > 1e-9]; },
  get cam() { return camera; }, resolve, poseAt, walkJS, ACTS, NK, route, approach, spots
};
// the demo person's plan is the one entry made in show()
const _roomDayReal = roomDay;
roomDay = function (room, day) { if (room.key === 'demo' && NPC._demoPlan) return NPC._demoPlans || [NPC._demoPlan]; return _roomDayReal(room, day); };
window.NPCDev = NPCDev;
// a small dev panel row: pose viewer
(function () {
  if (typeof document === 'undefined') return; const ref = document.getElementById('dNpcFreeze'); if (!ref) return;
  const row = document.createElement('div'); row.className = 'row';
  row.innerHTML = '<select id="dNpcAct">' + NPCDev.acts.map(a => '<option>' + a + '</option>').join('') + '</select><select id="dNpcPh"><option>in</option><option selected>hold</option><option>out</option><option>walk</option></select><input aria-label="Phase" id="dNpcU" type="range" min="0" max="1" step="0.01" value="0.5" style="width:90px"><button type="button" id="dNpcShow">Pose viewer</button><button type="button" id="dNpcOff">Viewer off</button>';
  ref.parentNode.parentNode.appendChild(row);
  const go = () => { const r = NPCDev.show(document.getElementById('dNpcAct').value, document.getElementById('dNpcPh').value, +document.getElementById('dNpcU').value); toast('Pose viewer: ' + r.e.act + ' — walk to x ' + r.A.x.toFixed(1)); };
  document.getElementById('dNpcShow').onclick = go; document.getElementById('dNpcU').oninput = () => { if (NPC.demo) go(); };
  document.getElementById('dNpcOff').onclick = () => NPCDev.clear();
})();
/*@/dev*/
