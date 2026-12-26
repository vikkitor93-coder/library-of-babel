// =====================================================================
// One's own way through the lobby: walking, jumping onto things and off them, the bench. (The library has its own: physics.js.) LOB.me: the feet and the look.
// Things: every low box of the room (LOB.B.solids with a top) is a floor of its own as well as a wall. From above one lands on it, walks on it as on any floor, and steps off
// when one's middle passes its edge: no pull towards it, no push. Beside it one is a circle that it keeps out. Something lower than a hand's breadth is walked up by itself.
// In the air the stick steers as in the library (airSteer).
// =====================================================================
const LOBM = { R: 0.26, STEP: 0.25, SPEED: [1.9, 4.6, 0.9], LAMP: 0.14, EYE: PH.EYE_S, LOW: PH.EYE_C, DOWN: 0.95, OFF: 0.6, room: null };   // SPEED: walking, running, crouching
const lobLow = b => !b.no && !b.door && b.top < 1.5, lobFree = b => b.door && LOB.at[b.door] > 0.5;
// ---------- what one can stand on ----------
function lobTopOf(b, u, v) { // the height of a low thing at a place in its own frame, or -1 beside it
  if (Math.abs(u) > b.hx || Math.abs(v) > b.hz) return -1; let y = b.top; if (b.on) for (const q of b.on) { if (u < q.u0 || u > q.u1 || v < q.v0 || v > q.v1) continue; if (q.book != null) { const s = LOB.B.slots.find(s => s.id === b.id && s.n === q.book); if (!s || !LOB.put.has(s.no)) continue; } y = Math.max(y, q.y + q.k * (v - q.v)); } return y;
}
let _lobOn = null; function lobTop(x, z, yMax) { // the highest top at a place that is not above yMax: 0 is the floor. _lobOn: whose top it is
  let y = 0; _lobOn = null; for (const b of LOB.B.solids) { if (!lobLow(b) || b.top > yMax) continue; const dx = x - b.x, dz = z - b.z, t = lobTopOf(b, dx * b.c - dz * b.s, dx * b.s + dz * b.c); if (t > y) { y = Math.min(t, yMax); _lobOn = b; } } return y;
}
function lobFoot(x, z, y, X, Z, o) { // where a foot goes that wants to (x, z), of somebody who stands at (X, Z): on the same thing, not over its edge
  lobTop(X, Z, y); const b = _lobOn; o[0] = x; o[1] = 0; o[2] = z; if (!b) return o; const dx = x - b.x, dz = z - b.z, m = 0.05, u = Math.max(m - b.hx, Math.min(b.hx - m, dx * b.c - dz * b.s)), v = Math.max(m - b.hz, Math.min(b.hz - m, dx * b.s + dz * b.c)); o[0] = b.x + u * b.c + v * b.s; o[2] = b.z - u * b.s + v * b.c; o[1] = Math.min(y, lobTopOf(b, u, v)); return o;
}
function lobRim(x, z, y) { // how large a patch may lie there before it hangs over the edge (1: 0.75 m)
  if (y < 0.02) return 1; lobTop(x, z, y + 0.05); const b = _lobOn; if (!b) return 0; const dx = x - b.x, dz = z - b.z; return Math.max(0, Math.min(1, Math.min(b.hx - Math.abs(dx * b.c - dz * b.s), b.hz - Math.abs(dx * b.s + dz * b.c)) / 0.34 + 0.12));
}
LBODY.env.ground = lobTop; LBODY.env.foot = lobFoot;
// ---------- what one bumps into ----------
const lobInside = (x, z) => { const M = LOBBY.MAIN, G2 = LOBBY.GAL, A = LOBBY.ARCH; if (x > M.x0 && x < M.x1 && z > M.z0 && z < M.z1 || x > G2.x0 && x < G2.x1 && z > G2.z0 && z < G2.z1 || x >= M.x1 && x <= G2.x0 && Math.abs(z - A.z) < A.w / 2) return true; return LOB.B.doors.some(d => { const dx = x - d.x, dz = z - d.z, u = dx * d.c - dz * d.s, v = dx * d.s + dz * d.c; return Math.abs(u) < LOBBY.DOOR.w / 2 && v <= 0 && v > -0.9; }); };
function lobRoof(x, z) { // the lowest thing over one's head: the ceiling, a lamp, the crown of an arch
  const A = LOBBY.ARCH, D = LOBBY.DOOR; let y = LOBBY.H - 0.31, u = Math.abs(z - A.z); if (x > LOBBY.MAIN.x1 - 0.04 && x < LOBBY.GAL.x0 + 0.04) y = Math.min(y, A.spring + Math.sqrt(Math.max(0, A.w * A.w / 4 - u * u)));
  for (const l of LOB.B.lamps) if (!l.strip && !l.spot && Math.hypot(x - l.x, z - l.z) < l.r + LOBM.LAMP) y = Math.min(y, l.y - l.r);
  for (const d of LOB.B.doors) { const dx = x - d.x, dz = z - d.z, v = dx * d.s + dz * d.c; if (v > 0.04 || v < -1) continue; u = Math.abs(dx * d.c - dz * d.s); if (u < D.w / 2) y = Math.min(y, D.spring + Math.sqrt(Math.max(0, D.w * D.w / 4 - u * u))); } return y;
}
function lobPush(m, dt) { // out of everything solid: a circle against boxes that may be turned. A low thing that is under one's feet is no wall; one just stepped off, or missed in a jump, lets one go but no nearer, and does not push (soft: how near one is)
  const R = LOBM.R, y = m.y || 0, soft = LOB.soft || (LOB.soft = new Map()); let hit = false;
  for (let k = 0; k < 3; k++) for (const b of LOB.B.solids) {
    if (lobFree(b)) continue; const low = lobLow(b), dx = m.x - b.x, dz = m.z - b.z; if (Math.abs(dx) > b.hx + b.hz + 1 && Math.abs(dz) > b.hx + b.hz + 1) { if (low) soft.delete(b); continue; }
    let u = dx * b.c - dz * b.s, v = dx * b.s + dz * b.c; const cu = Math.max(-b.hx, Math.min(b.hx, u)), cv = Math.max(-b.hz, Math.min(b.hz, v)), du = u - cu, dv = v - cv, d = Math.hypot(du, dv); if (d >= R) { if (low) soft.delete(b); continue; }
    if (low && (y >= b.top - 0.02 || !LOB.air && b.top - y <= LOBM.STEP)) { if (!k) soft.set(b, d); continue; }
    let r = R; if (low && soft.has(b)) { r = Math.min(R, soft.get(b)); if (!k) { if (r >= R) soft.delete(b); else soft.set(b, Math.max(r, d)); } if (d >= r) continue; }
    hit = true; if (d > 1e-6) { u = cu + du / d * r; v = cv + dv / d * r; } else { const pu = b.hx - Math.abs(u), pv = b.hz - Math.abs(v); if (pu < pv) u = (u < 0 ? -1 : 1) * (b.hx + r); else v = (v < 0 ? -1 : 1) * (b.hz + r); } m.x = b.x + u * b.c + v * b.s; m.z = b.z - u * b.s + v * b.c;
  } return hit;
}
function lobPeoplePush(m, dt) { // nobody stands inside somebody else: whoever moves is led round the other, gently, so that no one can bar a door
  if (typeof MP === 'undefined' || !MP.players.size || performance.now() - (LOB.movedAt || 0) > 700) return; for (const p of MP.players.values()) { if (p.away || !p.fig || p.hidden || Math.abs((p.y || 0) - m.y) > 1.5) continue; const dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz), r = p.sit ? 0.34 : 0.44; if (d >= r) continue; const s = Math.min(r - d, 1.3 * dt), a = d > 1e-3 ? [dx / d, dz / d] : [Math.cos(m.yaw), -Math.sin(m.yaw)]; m.x += a[0] * s; m.z += a[1] * s; }
}
// ---------- one picture's way ----------
function lobWalk(dt, quiet) { // quiet: a panel is open. A jump still comes down, and one still sits down, but no key counts
  const m = LOB.me, K = input.keys; let mx = input.mx, my = input.my; if (K.has('w') || K.has('arrowup')) my = -1; if (K.has('s') || K.has('arrowdown')) my = 1; if (K.has('a')) mx = -1; if (K.has('d')) mx = 1; if (K.has('arrowleft')) m.yaw += 1.8 * dt / LENS.k; if (K.has('arrowright')) m.yaw -= 1.8 * dt / LENS.k;
  if (quiet) { mx = my = 0; pl.jumpQ = false; } let mag = Math.hypot(mx, my); if (mag < 0.06) mx = my = mag = 0; if (mag > 1) { mx /= mag; my /= mag; } const px = m.x, pz = m.z;
  /*@dev*/ if (LOB.tour) { [mx, my] = lobTourKeys(dt, mx, my); mag = Math.hypot(mx, my); } /*@/dev*/
  if (LOB.sit) { if ((mag > 0.3 || pl.jumpQ) && LOB.sit.phase !== 'up') lobStand(); pl.jumpQ = false; lobSitting(dt); }
  else {
    const g = LOB.glide; if (g && mag > 0.3) LOB.glide = null; if (pl.jumpQ) { pl.jumpQ = false; if (!LOB.air && !pl.crouch && !LOB.glide) { LOB.vy = PH.JUMP; LOB.air = true; LOB.movedAt = performance.now(); recEvent('lobby', 'jump'); } }
    const sp = mag && !LOB.glide ? (pl.crouch ? LOBM.SPEED[2] : pl.sprint ? LOBM.SPEED[1] : LOBM.SPEED[0]) * T.speed / 1.5 : 0, s = Math.sin(m.yaw), c = Math.cos(m.yaw), n = Math.max(1, Math.min(60, Math.ceil(Math.max(sp * dt / 0.10, dt / 0.0167)))), h = dt / n;
    if (LOB.glide) { const g = LOB.glide; g.t = Math.min(1, g.t + dt / g.d); const u = g.t * g.t * (3 - 2 * g.t); m.x = g.a.x + (g.b.x - g.a.x) * u; m.z = g.a.z + (g.b.z - g.a.z) * u; m.yaw = g.a.yaw + g.turn * u; m.pitch = g.a.pitch + (g.b.pitch - g.a.pitch) * u; if (LOB.soft) LOB.soft.clear(); lobFall(m, dt); if (g.t >= 1) { LOB.glide = null; lobPush(m, 0); } }
    else for (let i = 0; i < n && dt > 0; i++) { const ox = m.x, oz = m.z, V = LOB.v, ux = V.vx, uz = V.vz, wx = (s * my + c * mx) * sp, wz = (c * my - s * mx) * sp; if (LOB.air) airSteer(V, wx, wz, h); else { V.vx = wx; V.vz = wz; } m.x += (LOB.air ? (ux + V.vx) / 2 : wx) * h; m.z += (LOB.air ? (uz + V.vz) / 2 : wz) * h; lobPeoplePush(m, h); let hit = lobPush(m, h); if (m.y + (pl.crouch ? PH.HC : PH.HS) > lobRoof(m.x, m.z) && m.y > 0.02) { m.x = ox; m.z = oz; hit = true; }
      if (hit) { const l = Math.hypot(m.x - ox, m.z - oz) / h, k = Math.min(1, Math.hypot(V.vx, V.vz) / Math.max(l, 1e-6)); V.vx = (m.x - ox) / h * k; V.vz = (m.z - oz) / h * k; } /* a wall takes the speed that went into it */ lobFall(m, h); if (!lobInside(m.x, m.z)) { const q = LOB.good || LOBBY.SPAWN[0]; m.x = q[0]; m.z = q[1]; } else LOB.good = [m.x, m.z]; }
    if (mag) LOB.movedAt = performance.now();
  }
  const e = (LOB.sit ? LOB.sit.eye : null) || (pl.crouch && !LOB.air ? LOBM.LOW : LOBM.EYE); LOB.eye = LOB.sit ? e : LOB.eye + (e - LOB.eye) * (1 - Math.exp(-dt * 11)); if (Math.abs(e - LOB.eye) < 1e-3) LOB.eye = e;
  const q = LOB.q; if (dt > 0) { const j = Math.hypot(m.x - px, m.z - pz) > 1 ? 0 : 1 / dt; q.vx = (m.x - px) * j; q.vz = (m.z - pz) * j; }
}
function lobFall(m, h) { // down onto the highest thing under one's middle, or off its edge
  if (!LOB.air) { const g = lobTop(m.x, m.z, m.y + LOBM.STEP); if (g > m.y - LOBM.STEP) { if (Math.abs(g - m.y) > 1e-6) { LOB.eye -= g - m.y; m.y = g; } return; } LOB.air = true; LOB.vy = 0; LOB.movedAt = performance.now(); }   // (a small step up or down: the eye follows evenly)
  const y0 = m.y, H = pl.crouch ? PH.HC : PH.HS, top = lobRoof(m.x, m.z); m.y += LOB.vy * h - PH.GRAV * h * h / 2; LOB.vy -= PH.GRAV * h; if (LOB.vy > 0 && m.y + H > top) { m.y = Math.max(Math.min(y0, m.y), top - H); LOB.vy = 0; }
  if (LOB.vy <= 0) { const g = lobTop(m.x, m.z, y0 + 0.02); if (m.y <= g) { m.y = g; LOB.air = false; LOB.landed = performance.now(); LOB.hit = LOB.vy; LOB.vy = 0; LOB.movedAt = LOB.landed; } }
}
// ---------- the bench ----------
// one turns, sits down at the free place that is nearest, looks about, and any step or Use gets one up again. Nobody decides who sits where: whoever came later moves over
const lobTaken = (s, not) => typeof MP !== 'undefined' && [...MP.players.values()].some(p => p !== not && p.sit && !p.away && Math.hypot(p.sit.x - s.x, p.sit.z - s.z) < 0.3);
function lobSeat(id) { let best = null, bd = 1e9; const m = LOB.me; for (const s of LOB.B.seats) { if (id && s.id !== id || lobTaken(s)) continue; const d = Math.hypot(s.x - m.x, s.z - m.z); if (d < bd) { bd = d; best = s; } } return best; }
const lobBefore = s => ({ x: s.x - Math.sin(s.yaw) * 0.475, z: s.z - Math.cos(s.yaw) * 0.475 });        // where one's feet are, sitting there
function lobSit(id) {
  if (LOB.sit) { lobStand(); return; } const s = lobSeat(id); if (!s) { toast('Every place is taken just now.', 2500); return; } const m = LOB.me, q = lobBefore(s); if (pl.crouch) setCrouch(false); LOB.glide = null; if (LOB.soft) LOB.soft.clear();
  let t = (s.yaw - m.yaw) % (2 * Math.PI); if (t > Math.PI) t -= 2 * Math.PI; if (t < -Math.PI) t += 2 * Math.PI; const l = Math.hypot(q.x - m.x, q.z - m.z);
  LOB.sit = { s, phase: 'go', t: 0, a: Object.assign({}, m), b: q, turn: t, d: Math.max(0.35, Math.min(2.6, Math.max(l / 1.6, Math.abs(t) / 3.2))), eye: LOB.eye, at: 0 }; recEvent('lobby', 'sit');
}
function lobStand() { const S = LOB.sit; if (!S || S.phase === 'up') return; if (S.phase === 'go') { LOB.sit = null; return; } S.up = S.phase === 'down' ? S.t : 1; S.phase = 'up'; S.t = 0; S.a = Object.assign({}, LOB.me); S.eye0 = LOB.eye; LOB.movedAt = performance.now(); }
function lobSitting(dt) {
  const S = LOB.sit, m = LOB.me, s = S.s, E = LOBM.EYE, low = s.y + 0.72, ss = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u), fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw); LOB.movedAt = S.phase === 'on' ? LOB.movedAt : performance.now();
  if (S.phase === 'go') { S.t = Math.min(1, S.t + dt / S.d); const u = ss(S.t), w = ss((S.t - 0.15) / 0.85); m.x = S.a.x + (S.b.x - S.a.x) * ss(S.t / 0.92); m.z = S.a.z + (S.b.z - S.a.z) * ss(S.t / 0.92); m.yaw = S.a.yaw + S.turn * w; m.pitch = S.a.pitch * (1 - u) - 0.04 * u; lobFall(m, dt); S.eye += (E - S.eye) * (1 - Math.exp(-dt * 11)); if (S.t >= 1 && !LOB.air && m.y < 0.02) { S.phase = 'down'; S.t = 0; S.at = performance.now(); S.eye = E; m.y = 0; } return; }
  m.y = 0; if (S.phase === 'down') { S.t = Math.min(1, S.t + dt / LOBM.DOWN); const u = ss((S.t - 0.06) / 0.72), v = ss((S.t - 0.12) / 0.76), l = Math.sin(Math.PI * S.t) * 0.16; m.x = S.b.x + (s.x - S.b.x) * u + fx * l; m.z = S.b.z + (s.z - S.b.z) * u + fz * l; S.eye = E + (low - E) * v - l * 0.25; if (S.t >= 1) S.phase = 'on'; }
  else if (S.phase === 'on') { // somebody else in the same place: the one who came later moves over
    m.x += (s.x - m.x) * (1 - Math.exp(-dt / 0.16)); m.z += (s.z - m.z) * (1 - Math.exp(-dt / 0.16)); S.eye += (low - S.eye) * (1 - Math.exp(-dt * 8)); if ((S.look = (S.look || 0) + dt) > 0.3) { S.look = 0; const o = typeof MP !== 'undefined' && [...MP.players.values()].find(p => p.sit && !p.away && !p.fake && Math.hypot(p.sit.x - s.x, p.sit.z - s.z) < 0.3); if (o && (o.sitAt < S.at - 1500 || Math.abs(o.sitAt - S.at) <= 1500 && MP.slot > o.slot)) { const n = lobSeat(s.id); if (n) { S.s = n; S.b = lobBefore(n); S.at = performance.now(); } else { toast('Somebody sits there already.', 2500); lobStand(); } } }
  } else { S.t = Math.min(1, S.t + dt / LOBM.OFF); const u = ss((S.t - 0.10) / 0.80), l = Math.sin(Math.PI * S.t) * 0.12; m.x = S.a.x + (S.b.x - S.a.x) * u + fx * l; m.z = S.a.z + (S.b.z - S.a.z) * u + fz * l; S.eye = S.eye0 + (E - S.eye0) * ss((S.t - 0.15) / 0.8); if (S.t >= 1) { LOB.eye = E; LOB.sit = null; } }
}
const lobSeated = () => !!LOB.sit && (LOB.sit.phase === 'down' || LOB.sit.phase === 'on');
function lobStill() { LOB.sit = null; LOB.air = false; LOB.vy = LOB.v.vx = LOB.v.vz = 0; LOB.good = null; if (LOB.soft) LOB.soft.clear(); }   // arriving somewhere: nothing goes on from before
// ---------- what one's own body does now, for whoever draws it (a mirror) and for the others (lobby-mp.js) ----------
LOB.v = { vx: 0, vz: 0 };      // the speed over the floor
LOB.q = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vz: 0, vy: 0, air: false, crouch: false, sprint: false, sit: null, gesture: null };
function lobMe() { const m = LOB.me, q = LOB.q, g = LOB.ges, t = g ? (performance.now() - g.at) / 1000 : 0; q.x = m.x; q.y = m.y; q.z = m.z; q.yaw = m.yaw; q.pitch = m.pitch; q.vy = LOB.air ? LOB.vy : 0; q.air = !!LOB.air; q.crouch = !!pl.crouch; q.sprint = !!pl.sprint; q.sit = lobSeated() ? LOB.sit.s : null; q.gesture = g && t < LBODY.GLEN[g.n] ? { n: g.n, t } : null; return q; }
/*@dev*/
Object.assign(window.BabelLobby, { lobMe, lobSit, lobStand, lobStill, lobTop, lobFoot, lobRim, lobRoof, lobInside, lobPush, lobWalk, lobSeat, lobSeen, lobLook, LOBM, LBODY });
/*@/dev*/
