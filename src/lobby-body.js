// =====================================================================
// How the people in the lobby move: walking, running, crouching, jumping and landing, turning on the spot, sitting down and standing up, standing about, gestures.
// A body is told where it is and what it does (lobby-people.js: f.pose), and works out everything between by itself. Nothing here draws, and nothing knows the page.
//   Feet: one that stands is nailed to the ground until it steps (so nothing slides), a stepping one swings to where the body will be. The legs follow the feet (two bones, bent
//   at the knee), the hips are as high as the legs allow. Time: it is worked out in steps of a sixtieth of a second and shown between the last two, so it is the same at any
//   number of pictures a second. Lengths in metres for a body of 1.72 m, times h. Angles: a plus tilts back or up (as npc.js), limbs a plus swings forward.
// =====================================================================
const LBODY = (function () {
  'use strict';
  const H = 1 / 60, GR = 9.81, TAU = Math.PI * 2, { sin, cos, abs, min, max, sqrt, hypot, sign } = Math;
  const smo = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u), mix = (a, b, u) => a + (b - a) * u, lim = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => a - TAU * Math.round(a / TAU), near = (a, b) => b + wrap(a - b), frac = v => v - Math.floor(v);
  const to = (v, w, s) => v + lim(w - v, -s, s), soft = s => 1 - Math.exp(-H / s);        // a steady way to w in s seconds for the whole of it; the share of a sixtieth in a soft following
  const rnd = (a, b) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 4294967296; };
  // what a pose is: hips (place, turn, tilt, lean to the side), chest (its own tilt; its turn), head (turn and tilt in the room), feet (place, turn, heel up), arms (forward, out, twist, elbow)
  const NAMES = 'px py pz pw pp pr cp cw cr hp hw hr x0 y0 z0 w0 p0 x1 y1 z1 w1 p1 s0 a0 t0 e0 s1 a1 t1 e1 out'.split(' '), C = {}; NAMES.forEach((n, i) => { C[n] = i; }); const NC = NAMES.length, FT = [C.x0, C.x1], AR = [C.s0, C.s1];
  const LEG = 0.85 * 0.998, HIP = 0.914, BALL = 0.12, HEEL = 0.05, ANK = 0.07;
  const UP = 0.95, OFF = 0.75, GATHER = 0.20;          // seconds to sit down, to stand up; how long before a jump one goes down for it, where that is known
  // gestures: how long, which arm goes where. The first three are the server's; the others go with phrases (lobby-say.js)
  const WAVE = 0, POINT = 1, NOD = 2, SHAKE = 3, BECKON = 4, HOLD = 5, SHRUG = 6, GLEN = [2.4, 2.2, 1.3, 1.5, 2.2, 2.0, 1.7];
  // the page says what is under them. ground(x, z, y): the height of what one can stand on there, not higher than y. foot(x, z, y, X, Z, out): the place nearest to (x, z) on what somebody at (X, Z) stands on
  const A = { ground: () => 0, foot: null };

  // where the ankle is, for a foot that stands at (x, z), turned by w, its heel lifted by p (or its toes, below 0): [forward, up]
  function ankle(p, h, o) { const s = sin(p), c = cos(p); if (p >= 0) { o[0] = (BALL - BALL * c + ANK * s) * h; o[1] = (BALL * s + ANK * c) * h; } else { o[0] = (-HEEL + HEEL * c + ANK * s) * h; o[1] = (-HEEL * s + ANK * c) * h; } return o; }
  const _a = [0, 0], _f = [0, 0, 0], _g = { sw: 0 };

  function make(d, seed) {
    const foot = s => ({ s, x: 0, y: 0, z: 0, w: 0, p: 0, sw: false, u: 0, ph: null, dur: 0.3, fx: 0, fy: 0, fz: 0, fw: 0, fp: 0, lp: 0, lift: 0.05 });
    return { d, seed: seed || 1, on: false, t: rnd(seed || 1, 5) * 40, acc: 0, q: null, p0: new Float64Array(NC), p1: new Float64Array(NC), p: new Float64Array(NC), s: new Float64Array(NC).fill(NaN), F: [foot(-1), foot(1)], vx: 0, vz: 0, ax: 0, yaw: 0, wv: 0, y: 0, hy: HIP * d.h, ly: 0, pw: 0, cw: 0, cr: 0, run: 0, go: 0, gait: false, ph: 0, still: 9, back: false, air: false, at: 0, ga: 0, y0: 0, jump: false, re: 0, fv: 0, hit: 0, ht: 9, lead: 1, si: 0, seat: null, sx: 0, sy: 0, sz: 0, sw: 0, kn: -9, gx: 0, gz: 0, dip: 0, h0: 0 };
  }
  const want = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vz: 0, vy: 0, air: false, pre: 0, crouch: false, sprint: false, sit: null, gesture: null };
  const take = q => { const o = Object.assign({}, want); for (const k in o) if (q[k] != null) o[k] = q[k]; o.crouch = !!o.crouch; o.air = !!o.air; return o; };
  function home(b, q, F, o) { // where this foot stands when nothing moves
    const h = b.d.h, k = smo(b.cr), s = F.s; let x = q.x, z = q.z, w = b.yaw, f = 0.022 * s * (b.seed % 2 ? 1 : -1) - 0.10 * k * (s > 0 ? 1 : -0.4), r = mix(0.095, b.d.sk ? 0.105 : 0.135, k);
    if (b.seat && b.si > 0) { x = b.sx; z = b.sz; w = b.sw; f = 0.475 + 0.02 * s * (b.seed % 2 ? 1 : -1); r = b.d.sk ? 0.085 : 0.11; }
    f *= h; r *= s * h; const S = sin(w), K = cos(w); o[0] = x - S * f + K * r; o[1] = z - K * f - S * r; o[2] = w; return o;
  }
  function plant(b, F, x, z, w, y, X, Z) { const t = A.foot ? A.foot(x, z, y, X, Z, _f) : null; F.x = t ? t[0] : x; F.z = t ? t[2] : z; F.y = t ? t[1] : 0; F.w = w; F.sw = false; }
  function reset(b, q) { // there at once
    q = take(q); const h = b.d.h; b.s.fill(NaN); Object.assign(b, { on: true, acc: 0, vx: q.vx, vz: q.vz, ax: 0, yaw: q.yaw, wv: 0, y: q.y, ly: q.yaw, pw: q.yaw, cw: q.yaw, cr: q.crouch ? 1 : 0, run: 0, go: 0, gait: false, still: 9, air: false, ga: 0, re: 0, hit: 0, ht: 9, si: q.sit ? 1 : 0, seat: null, hy: HIP * h });
    if (q.sit) sitAt(b, q.sit, true); for (const F of b.F) { const o = home(b, q, F, [0, 0, 0]); plant(b, F, o[0], o[1], o[2], b.y + 0.3, q.x, q.z); F.p = 0; } b.q = q; if (b.cr) b.hy = 0.55 * h; if (q.sit) b.pw = b.cw = b.sw; const s = Object.assign({}, q, { vx: 0, vz: 0, pre: 0 }); for (let i = 0; i < 20; i++) step(b, s); b.p0.set(b.p1); b.p.set(b.p1);
  }
  function sitAt(b, s, now) { if (now || !b.seat) { b.sx = s.x; b.sy = s.y; b.sz = s.z; b.sw = near(s.yaw, b.yaw); } b.seat = s; }

  // one sixtieth of a second: q is where it is and what it does
  function step(b, q) {
    const d = b.d, h = d.h, P = b.p1, F = b.F, X = q.x, Z = q.z; b.p0.set(P); b.t += H; const t = b.t;
    const kv = soft(0.075), vx0 = b.vx, vz0 = b.vz; b.vx += (q.vx - b.vx) * kv; b.vz += (q.vz - b.vz) * kv; const sp = hypot(b.vx, b.vz), yaw1 = near(q.yaw, b.yaw); b.wv += ((yaw1 - b.yaw) / H - b.wv) * soft(0.10); const yaw = b.yaw = yaw1;
    const fwx = -sin(yaw), fwz = -cos(yaw), acc = ((b.vx - vx0) * fwx + (b.vz - vz0) * fwz) / H; b.ax += (lim(acc, -12, 12) - b.ax) * soft(0.12);

    // ---------- leaving the ground, and landing ----------
    if (q.air && !b.air && b.si < 0.3) { b.air = true; b.at = 0; b.jump = q.vy > 1.2; b.known = t - b.kn < 0.05; b.h0 = b.hy; b.y0 = b.y; b.gait = false; b.seat = null; b.si = 0; b.run0 = lim((sp - 1.3) / 2.4, 0, 1); const lx = -sin(b.ly), lz = -cos(b.ly), a0 = (F[0].x - X) * lx + (F[0].z - Z) * lz, a1 = (F[1].x - X) * lx + (F[1].z - Z) * lz; b.lead = F[0].sw ? 0 : F[1].sw ? 1 : a0 > a1 ? 0 : 1; for (const f of F) { f.fx = f.x; f.fy = f.y; f.fz = f.z; f.fw = f.w; f.fp = f.p; f.sw = false; } }
    if (!q.air && b.air) { b.air = false; b.y = q.y; b.hit = min(0.27, 0.025 + 0.042 * max(0, b.fv)); b.ht = 0; b.re = 0; b.still = 0; for (const f of F) { f.lp = lim(f.p, -0.3, 0.6); plant(b, f, f.x, f.z, f.w, q.y + 0.26, X, Z); f.p = f.lp; } }
    b.cr = to(b.cr, q.crouch && !b.air && !q.sit ? 1 : 0, H / 0.32); const k = smo(b.cr);
    if (!b.air) { if (q.pre > 0 && q.pre < GATHER) { b.kn = t; b.ga = q.pre > 0.07 ? smo((GATHER - q.pre) / 0.11) : 1 - pow2(1 - q.pre / 0.07); } else b.ga = to(b.ga, 0, H / 0.12); }   // down, and up again so quickly that it carries into the jump
    // sitting
    const down = !!q.sit && !b.air; if (down) { if (!b.seat || b.si === 0) { b.seat = null; sitAt(b, q.sit); } else if (b.seat !== q.sit) sitAt(b, q.sit); if (b.si === 0) { b.gx = P[C.px]; b.gz = P[C.pz]; } const e = soft(0.16); b.sx += (b.seat.x - b.sx) * e; b.sy += (b.seat.y - b.sy) * e; b.sz += (b.seat.z - b.sz) * e; b.sw = near(b.seat.yaw, yaw); } b.si = to(b.si, down ? 1 : 0, H / (down ? UP : OFF)); if (b.si === 0) b.seat = null; const sit = !!b.seat, S = b.si;
    if (!b.air) b.y += (q.y - b.y) * (abs(q.y - b.y) > 0.45 ? 1 : soft(0.05));

    // ---------- the feet ----------
    const moving = !b.air && !sit && sp > (b.gait ? 0.10 : 0.22); b.still = moving || abs(b.wv) > 0.5 ? 0 : b.still + H; b.run = to(b.run, sp > 3 && !q.crouch ? 1 : sp > 2.5 && b.run > 0.5 && !q.crouch ? 1 : 0, H / 0.26); b.go = to(b.go, moving ? 1 : 0, H / 0.24); const r = smo(b.run), g = smo(b.go);
    if (moving) { const way = Math.atan2(-b.vx, -b.vz), rel = wrap(way - yaw); if (abs(rel) > (b.back ? 1.5 : 1.95)) b.back = true; else b.back = false; const e = b.back ? wrap(rel - Math.PI) : rel; b.ly += wrap(yaw + lim(e, -1.05, 1.05) * 0.85 - b.ly) * soft(0.10); } else b.ly += wrap((sit ? b.sw : yaw) - b.ly) * soft(0.10); b.ly = near(b.ly, yaw);
    const stride = mix(0.40 + 0.53 * sp, 0.55 + 0.50 * sp, r) * (1 - 0.14 * k) * (b.back ? 0.82 : 1) * h, freq = max(0.55, sp / stride), beta = mix(mix(0.60, 0.66, k), 0.30, r), fore = mix(0.44, 0.38, r), lx = -sin(b.ly), lz = -cos(b.ly), rx = cos(b.ly), rz = -sin(b.ly);
    if (moving && !b.gait) { b.gait = true; // the foot that is further behind goes first; one already in the air goes on
      const v = a => ((a.x - X) * b.vx + (a.z - Z) * b.vz), i = F[0].sw ? 0 : F[1].sw ? 1 : v(F[0]) < v(F[1]) - 0.004 ? 0 : v(F[1]) < v(F[0]) - 0.004 ? 1 : b.seed % 2; b.ph = (F[i].sw ? beta + F[i].u * (1 - beta) : max(beta + 0.19 * (1 - r) * min(1, hypot(q.vx, q.vz) / 1.9), 0.52)) - (i ? 0 : 0.5) + 1; }   // (the first step is a short one: the other foot is already under the body)   // (running, there is a moment with both in the air: the other one has only just come down)
    if (!moving) b.gait = false; if (b.gait) b.ph += freq * H;
    if (!b.air) for (let i = 0; i < 2; i++) {
      const f = F[i], o = F[1 - i], ph = frac(b.ph + (i ? 0 : 0.5));
      if (b.gait) {
        const reach = hypot(f.x - X, f.z - Z);
        if (!f.sw && (ph >= beta && (ph - beta) / (1 - beta) < 0.6 || reach > mix(0.78, 0.95, r) * h && ph < beta && (!o.sw || r > 0.5))) { swing(f, mix(0.055, 0.16, r) + 0.02 * k); f.ph = ph; f.dur = (1 - beta) / freq; }
      } else if (!f.sw && !o.sw) { // standing: a step where the body has turned or shifted away from its feet
        const a = off(b, q, f), c = off(b, q, o), n = a > 1 || b.still > 0.30 && a > 0.30; if (n && (a > c || a === c && (b.wv > 0) === (f.s < 0))) { swing(f, 0.05); f.dur = 0.30; }
      }
      if (f.sw) {
        if (b.gait) { if (f.ph == null) f.ph = beta; f.u = ph < f.ph - 0.05 ? 1 : max(f.u, (ph - f.ph) / (1 - f.ph)); } else f.u = min(1, f.u + H / f.dur);   // on the way it is down when its turn in the stride begins
        let tx, tz, tw; if (b.gait) { const T = f.u < 1 ? (1 - ph) / freq : 0, ts = beta / freq * fore, w = mix(mix(0.078, 0.12, k), 0.055, r) * h * f.s, sx = b.vx * (T + ts), sz = b.vz * (T + ts); tx = X + sx + rx * w; tz = Z + sz + rz * w; tw = b.ly; } else { const m = home(b, q, f, _f); tx = m[0]; tz = m[1]; tw = m[2] + (sit ? 0 : lim(b.wv * 0.12, -0.5, 0.5)); }
        // the last part of a step no longer changes its aim
        if (f.u < 0.72 || f.tx == null) { f.tx = tx; f.tz = tz; f.tw = tw; const away = b.gait && b.y > 0.3 && A.ground(X + b.vx * (1 - ph) / freq, Z + b.vz * (1 - ph) / freq, b.y + 0.26) < b.y - 0.27, g_ = A.foot && !away ? A.foot(tx, tz, b.y + 0.26, X, Z, _f) : null; if (away) f.ty = b.y; /* walking off an edge: the foot goes on into the air */ else if (g_) { f.tx = g_[0]; f.ty = g_[1]; f.tz = g_[2]; } else f.ty = 0; }
        const u = f.u, s0 = b.gait ? 0.9 * (1 - (f.ph || beta)) : 0, e = u * (s0 + u * (3 - 2 * s0 + u * (s0 - 2))); f.x = mix(f.fx, f.tx, e);   /* on the way it leaves with the body, and comes down at rest */ f.z = mix(f.fz, f.tz, e); f.w = f.fw + wrap(f.tw - f.fw) * e; f.y = mix(f.fy, f.ty, e) + f.lift * h * sin(Math.PI * Math.pow(u, mix(1, 0.8, r))) + max(0, f.ty - f.fy) * 0.5 * sin(Math.PI * u);
        const hp = b.gait ? mix(b.back ? 0.45 : 0.85, 1.25, r) * min(1, 0.3 + sp / 1.6) : 0.35, dn = b.gait ? mix(-0.20, -0.04, r) * (b.back || k > 0.5 ? 0.3 : 1) : 0; f.p = mix(mix(f.fp, hp, smo(u / mix(0.22, 0.5, r))), dn, smo((u - mix(0.18, 0.35, r)) / mix(0.68, 0.6, r)));
        if (u >= 1) { f.sw = false; f.lp = f.p; f.y = f.ty; f.tx = null; }
      } else { // it stands: the toes come down, later the heel comes up
        if (b.gait) { const e = ph / beta, hp = mix(b.back ? 0.30 : 0.80, 0.95, r) * min(1, sp / 1.4) * (1 - 0.35 * k); const dn = f.lp * (1 - smo(e / 0.16)), up_ = e < 1.05 ? hp * smo((e - mix(0.56, 0.42, r)) / mix(0.42, 0.50, r)) : 0; const w = abs(up_) > abs(dn) ? up_ : dn; f.p += (w - f.p) * soft(mix(0.018, 0.008, r)); } else f.p += (0 - f.p) * soft(0.05);
      }
    }

    // ---------- the hips: how high, how tilted ----------
    let hx = down ? b.gx : X, hz = down ? b.gz : Z, tilt = 0, chest = 0, roll = 0, croll = 0, low = HIP - 0.012 * g - 0.066 * r; const sway = idle(b, t) * (1 - g) * (1 - k * 0.7) * (b.air || sit ? 0 : 1), pr = frac(b.ph), beat = cos(TAU * pr), bob = cos(2 * TAU * (pr - beta / 2)), both = cos(2 * TAU * (pr - (beta - 0.5) / 2));
    low -= 0.375 * k; tilt -= 0.30 * k; chest -= 0.40 * k; hx -= fwx * 0.10 * k * h; hz -= fwz * 0.10 * k * h;
    // walking, the hips are lowest while both feet are down, just as much as the legs ask for: the one in front has come down with its toes up, the one behind stands on its toes
  if (g > 0 && r < 1) { const T = sp / freq, e2 = LEG * h, m = (e, p) => { ankle(p, h, _a); const x = max(0, e - abs(_a[0])); return (_a[1] + sqrt(max(0.05, e2 * e2 - x * x))) / h; }, f = T * beta * fore, D = low - min(m(f, -0.2), m(T * 0.5 - f, 0.55 * min(1, sp / 1.4))) + 0.006; b.dip += (lim(D, 0, 0.13) - b.dip) * soft(0.08); low -= 1.06 * b.dip * (0.5 + 0.5 * both) * g * (1 - r) * (1 - k); } else b.dip = 0;
  low -= 0.030 * r * bob * g; tilt -= (0.025 * (1 - r) * sp / 1.9 + 0.10 * r) * g * (b.back ? -0.5 : 1); chest -= (0.02 + 0.10 * r) * g * (b.back ? 0 : 1); chest -= lim(b.ax * 0.018, -0.12, 0.14);
    { const m = 0.032 * h * sway; hx += cos(yaw) * m; hz -= sin(yaw) * m; roll -= 0.055 * sway; croll += 0.075 * sway; low -= 0.006 * abs(sway); roll += 0.035 * g * beat * (1 - r); } // weight on one leg: the other hip sinks, the shoulders level out
    low -= 0.19 * b.ga; tilt -= 0.18 * b.ga; chest -= 0.30 * b.ga;
    let lnd = 0; if (b.ht < 1.2) { b.ht += H; const e = b.ht / 0.10; lnd = e * Math.exp(1 - e); const m = b.hit * lnd * (1 - 0.35 * g); low -= m; tilt -= 0.8 * m; chest -= 1.1 * m; }
    let py, arms = null; const pwT = b.air ? b.ly : sit ? b.sw : moving ? b.ly : near((near(F[0].w, yaw) + near(F[1].w, yaw)) / 2, yaw) * 0.6 + yaw * 0.4; b.pw = near(b.pw, yaw); b.pw += wrap(pwT - b.pw) * soft(0.075);

    if (b.air) { // ---------- in the air ----------
      b.at += H; const tau = b.at, gy = A.ground(X, Z, q.y + 0.05), drop = max(0, q.y - gy), tl = (q.vy + sqrt(q.vy * q.vy + 2 * GR * drop)) / GR; b.fv = -q.vy; b.re = to(b.re, 1 - smo((tl - 0.03) / 0.27), H / 0.12); const re = b.re * (tau > 0.25 || !b.jump ? 1 : 0);
      // nobody told us of the jump before: one still goes down for it, and the push is all the quicker
      const own = b.jump && !b.known, lag = own ? (q.y - b.y0) * (1 - smo((tau - 0.06) / 0.20)) : 0, ga = own ? (tau < 0.06 ? smo(tau / 0.06) : 1 - smo((tau - 0.06) / 0.09)) : to(b.ga, 0, H / 0.09); b.ga = ga; const Y = q.y - lag;
      const tuck = (b.jump ? smo((tau - 0.13) / 0.26) : 0.45 * smo(tau / 0.22)) * (1 - re), R = b.run0, push = b.jump ? smo(tau / 0.05) * (1 - smo((tau - 0.10) / 0.22)) : 0;
      py = Y + mix(b.h0, (0.905 + 0.012 * push - 0.035 * tuck - 0.045 * re) * h, smo(tau / 0.13)) - (own ? 0.15 * h * ga : 0); tilt = -0.06 * tuck - 0.10 * R * tuck - (own ? 0.18 * ga : 0); chest = -0.12 * tuck - 0.12 * re - (own ? 0.30 * ga : 0); b.y = q.y; b.hy = py - q.y;
      for (let i = 0; i < 2; i++) { const f = F[i], lead = i === b.lead, fw = mix(-0.09 * tuck, lead ? mix(0.36, 0.13, re) : mix(-0.42, -0.16, re), R * smo(tau / 0.2)) * h, u_ = (mix(0.21, lead ? 0.20 : 0.26, R) * tuck) * h, sd = 0.10 * f.s * h, e = smo(tau / (0.10 + 0.08 * R)), tp = mix(mix(0.55, lead ? 0.05 : 1.0, R) * tuck + 0.75 * push * (lead ? 1 - R : 1), -0.02, re);
        const ex = X - sin(b.ly) * fw + cos(b.ly) * sd, ez = Z - cos(b.ly) * fw - sin(b.ly) * sd; f.x = mix(f.fx, ex, e); f.z = mix(f.fz, ez, e); f.y = max(mix(f.fy, Y + u_, e), gy); f.w = f.fw + wrap(b.ly - f.fw) * e; f.p = mix(f.fp, tp, smo(tau / 0.09)); f.tx = null; }
    } else {
      const st = low * h; let top = 9, hard = 9, ground = b.y; const K = cos(b.pw), W = sin(b.pw), e2 = LEG * h;
      for (const f of F) { ankle(f.p, h, _a); const ax = f.x - sin(f.w) * _a[0], az = f.z - cos(f.w) * _a[0], ex = ax - (hx + K * f.s * d.hipX), ez = az - (hz - W * f.s * d.hipX), y = f.y + _a[1] + sqrt(max(0.05, e2 * e2 - ex * ex - ez * ez)) - ground, m = max(y, (HIP - 0.17 - 0.30 * k) * h); top = min(top, m + (f.sw ? 1.4 * pow2(min(f.u, 1 - f.u)) * h : 0)); if (!f.sw) hard = min(hard, m); }
      const w = min(st, top - 0.004); b.hy += (w - b.hy) * soft(b.ht < 0.5 || b.ga ? 0.012 : 0.04); b.hy = min(b.hy, hard); py = ground + b.hy;
      if (sit) { // ---------- sitting down, sitting, standing up: lean forward, go down over the feet, lean back ----------
        const fx = -sin(b.sw), fz = -cos(b.sw), feet = 0.475 * h, u = smo((S - 0.06) / 0.72), v = smo((S - 0.12) / 0.76), sx = b.sx + fx * feet, sz = b.sz + fz * feet, seat = b.sy + 0.095 * h + 0.045, e = smo(S / 0.12); hx = mix(hx, mix(sx - fx * 0.02, b.sx, u), e); hz = mix(hz, mix(sz - fz * 0.02, b.sz, u), e); py = mix(py, mix(HIP * h, seat, v), e); b.hy = py - ground;
        const lean = sin(Math.PI * lim(S / 0.98, 0, 1)); tilt = mix(tilt, 0.05 * v - 0.26 * lean, e); chest = mix(chest, -0.03 - 0.42 * lean, e); arms = S; roll *= 1 - S; croll *= 1 - S; }
    }

    // ---------- chest and head ----------
    const cwT = sit ? near(b.sw, yaw) + lim(wrap(yaw - b.sw), -1.2, 1.2) * 0.28 * S : g > 0 || b.air ? yaw - 0.11 * beat * g * mix(1, 1.9, r) * (b.back ? -1 : 1) : b.pw + wrap(yaw - b.pw) * 0.7; b.cw = near(b.cw, yaw); b.cw += wrap(cwT - b.cw) * soft(0.055);
    const ges = q.gesture, gn = ges ? ges.n : -1, gt = ges ? ges.t : 0, ge = gn >= 0 && gn < GLEN.length ? smo(gt / 0.28) * smo((GLEN[gn] - gt) / 0.38) : 0; let hp = lim(q.pitch, -1.2, 1.1) * 0.72 - 0.05 * k, hw = b.cw + lim(wrap(yaw - b.cw), -1.15, 1.15) + 0.10 * look(b, t) * (1 - g) * (1 - ge), hr = -0.03 * sway;
    if (ge) { if (gn === NOD) hp -= 0.30 * ge * pow2(sin(Math.PI * gt / 0.52)); else if (gn === SHAKE) hw += 0.30 * ge * sin(TAU * gt / 0.62); else if (gn === WAVE) { hr -= 0.05 * ge; croll -= 0.04 * ge; } else if (gn === SHRUG) hr += 0.13 * ge; }

    // ---------- arms ----------
    const kn = 0.10 * k; for (let i = 0; i < 2; i++) { const s = i ? 1 : -1, c = -beat * s * (b.back ? -0.7 : 1), at = AR[i]; // c: 1 when this arm is in front (its leg is behind)
      let sw = 0.03 + g * (mix(0.30 * min(1.2, sp / 1.7), 0.62, r) * c + mix(0.02, -0.02, r)) + 0.30 * k, ab = 0.075 + 0.05 * r * g + 0.10 * k - 0.02 * sway * s, tw = 0, el = 0.20 + g * mix(0.13 + 0.16 * max(0, c), 1.25 + 0.22 * c, r) + 0.65 * k; el += 0.012 * sin(t * 1.1 + i + b.seed);
      sw -= 0.75 * b.ga; el += 0.35 * b.ga; ab += 0.10 * b.ga;
      if (b.air) { const tau = b.at, re = b.re, up_ = b.jump ? smo((tau - 0.04) / 0.18) : smo(tau / 0.3), R = b.run0, opp = (i === b.lead ? -1 : 1); sw = mix(mix(sw, b.jump ? 0.95 : 0.35, up_), 0.42, re); sw = mix(sw, mix(0.75 * opp + 0.15, 0.3, re), R * up_); ab = mix(ab, mix(b.jump ? 0.34 : 0.52, 0.34, re), up_); el = mix(el, mix(b.jump ? 0.75 : 0.65, 0.55, re), up_); }
      if (lnd && !b.air) { const e = min(1, b.hit / 0.2) * (b.ht < 0.1 ? 1 : 1 - smo((b.ht - 0.1) / 0.45)); sw = mix(sw, 0.42 - 0.75 * lnd * 0.5, e * (1 - 0.6 * g)); ab = mix(ab, 0.34, e * (1 - 0.5 * g)); el = mix(el, 0.60, e * (1 - 0.6 * g)); }
      if (arms != null) { const e = smo((arms - 0.42) / 0.5), m = sin(Math.PI * lim(arms, 0, 1)); sw = mix(sw + 0.45 * m, 0.13, e); el = mix(el + 0.25 * m, 0.88, e); ab = mix(ab, 0.05, e); tw = -0.30 * e; }
      if (ge && (i || gn === SHRUG)) { let T = null; if (gn === WAVE) T = [0.18, 1.22, 1.45, 1.72 + 0.36 * sin(TAU * gt / 0.56)]; else if (gn === POINT) T = [1.52 + lim(q.pitch, -0.9, 0.7) - (tilt + chest), -0.02, 0, 0.06]; else if (gn === BECKON) T = [0.95, 0.16, 0.1, 1.30 + 0.50 * sin(TAU * gt / 0.62)]; else if (gn === HOLD) T = [0.80, 0.20, 0.08, 1.80]; else if (gn === SHRUG) T = [0.22, 0.34, 0.42, 1.45]; if (T) { sw = mix(sw, T[0], ge); ab = mix(ab, T[1], ge); tw = mix(tw, T[2], ge); el = mix(el, T[3], ge); } }
      P[at] = ease(b, at, sw); P[at + 1] = ease(b, at + 1, ab); P[at + 2] = tw; P[at + 3] = ease(b, at + 3, max(0.03, el)); }

    P[C.px] = hx; P[C.py] = py; P[C.pz] = hz; P[C.pw] = b.pw + 0.085 * beat * g * (1 - 0.3 * r) * (b.back ? -1 : 1); P[C.pp] = ease(b, C.pp, tilt); P[C.pr] = ease(b, C.pr, roll); P[C.cp] = ease(b, C.cp, chest); P[C.cw] = b.cw; P[C.cr] = ease(b, C.cr, croll); P[C.hp] = ease(b, C.hp, hp); P[C.hw] = hw; P[C.hr] = hr; P[C.out] = kn;
    for (let i = 0; i < 2; i++) { const f = F[i], o = FT[i]; P[o] = f.x; P[o + 1] = f.y; P[o + 2] = f.z; P[o + 3] = near(f.w, yaw); P[o + 4] = f.p; }
  }
  const pow2 = v => v * v, SOFT = soft(0.028), ease = (b, i, v) => { const s = b.s; return s[i] = s[i] === s[i] ? s[i] + (v - s[i]) * SOFT : v; };        // the last roughness off: 28 thousandths of a second
  function swing(f, lift) { f.sw = true; f.u = 0; f.ph = null; f.lift = lift; f.fx = f.x; f.fy = f.y; f.fz = f.z; f.fw = f.w; f.fp = f.p; f.tx = null; }
  function off(b, q, f) { const o = home(b, q, f, _f); return max(hypot(f.x - o[0], f.z - o[1]) / 0.13, abs(wrap(f.w - o[2])) / 0.48); } // 1: time for a step
  // standing about: the weight goes from one leg to the other every few seconds (-1 .. 1), and now and then a look to the side
  function idle(b, t) { const T = 6.5, n = Math.floor(t / T), e = (t / T - n) * T, v = i => (i % 2 ? 1 : -1) * (0.45 + 0.55 * rnd(b.seed, i)) * (rnd(b.seed, i + 50) < 0.18 ? 0 : 1); return mix(v(n - 1), v(n), smo((e - 2.5 * rnd(b.seed, n + 90)) / 1.5)); }
  function look(b, t) { const T = 5.3, n = Math.floor(t / T), e = (t / T - n) * T, v = i => rnd(b.seed, i + 200) < 0.55 ? 0 : 2 * rnd(b.seed, i + 300) - 1; return mix(v(n - 1), v(n), smo((e - 2 * rnd(b.seed, n + 400)) / 0.7)); }

  // height and speed between two moments: whoever is in the air falls as everything does, so the moment of the jump and of the landing are known, however seldom pictures come
  function fly(o, q, dt, s, m) { // s: seconds after o
    const e = dt - s; m.air = false; m.vy = 0; m.y = q.y; if (o.air && q.air && abs(o.y + o.vy * dt - GR * dt * dt / 2 - q.y) > 0.15) { m.air = true; m.y = mix(o.y, q.y, s / dt); m.vy = mix(o.vy, q.vy, s / dt); return; }
    if (o.air) { const y = o.y + o.vy * s - GR * s * s / 2, vy = o.vy - GR * s; if (q.air || vy > 0 || y > q.y) { m.air = true; m.y = y; m.vy = vy; } return; }
    if (!q.air) return; const g = lim((sqrt(max(0, q.vy * q.vy + 2 * GR * (q.y - o.y))) - q.vy) / GR, 0, dt); if (e > g + 1e-9) { m.y = o.y; return; } m.air = true; m.y = q.y - q.vy * e - GR * e * e / 2; m.vy = q.vy + GR * e;
  }
  // the pose at this moment. dt: seconds since the last time (0: at once). q: x, y, z, yaw, pitch, vx, vz, vy, air, pre (seconds to a jump that is known), crouch, sprint, sit, gesture
  const _m = Object.assign({}, want), _ges = { n: 0, t: 0 };
  function pose(b, q, dt) {
    q = take(q); if (!b.on || !dt || dt > 0.6 || hypot(q.x - b.q.x, q.z - b.q.z) > max(1.2, 9 * dt) && !q.sit && !b.seat) { reset(b, q); return b.p; }
    const o = b.q, far = hypot(q.x - o.x, q.z - o.z) > 9 * dt + 0.02, vx = far ? q.vx : (q.x - o.x) / dt, vz = far ? q.vz : (q.z - o.z) / dt, n0 = b.acc, all = n0 + dt; let k = 0; const m = _m; Object.assign(m, q); if (q.gesture) m.gesture = _ges;
    for (; (k + 1) * H <= all + 1e-9; k++) { const u = lim(((k + 1) * H - n0) / dt, 0, 1); m.x = mix(o.x, q.x, u); m.z = mix(o.z, q.z, u); m.yaw = o.yaw + wrap(q.yaw - o.yaw) * u; m.pitch = mix(o.pitch, q.pitch, u); m.vx = vx; m.vz = vz; fly(o, q, dt, u * dt, m); m.pre = m.air ? 0 : q.pre ? q.pre + (1 - u) * dt : o.pre > u * dt ? o.pre - u * dt : 0; if (q.gesture) { _ges.n = q.gesture.n; _ges.t = max(0, q.gesture.t - (1 - u) * dt); } step(b, m); }
    b.acc = all - k * H; b.q = q; const u = lim(b.acc / H, 0, 1), p = b.p, a = b.p0, c = b.p1; for (let i = 0; i < NC; i++) p[i] = a[i] + (c[i] - a[i]) * u; return p;
  }

  // ---------- from a pose to the joints, as npc.js names them: hips, neck, then shoulder, elbow, wrist and hip, knee, ankle, left and right. (ox, oy, oz) is where the body's own zero is ----------
  let V = null; function fk(p, d, M, chest, ox, oy, oz) {
    if (!V) V = { q: Array.from({ length: 4 }, () => new THREE.Quaternion()), e: new THREE.Euler(), v: new THREE.Vector3(), one: new THREE.Vector3(1, 1, 1), t: new THREE.Matrix4(), X: new THREE.Vector3(1, 0, 0) };
    const { q, e, v, one, t, X } = V, h = d.h, [R, Nk, SL, EL, HL, SR, ER, HR, TL, KL, AL, TR, KR, AR_] = M;
    R.compose(v.set(p[C.px] - ox, p[C.py] - oy, p[C.pz] - oz), q[0].setFromEuler(e.set(p[C.pp], p[C.pw], p[C.pr], 'YXZ')), one);
    const wy = 0.17 * h; q[1].setFromEuler(e.set(p[C.cp], wrap(p[C.cw] - p[C.pw]), p[C.cr], 'YXZ')); chest.multiplyMatrices(R, t.makeTranslation(0, wy, 0)).multiply(t.makeRotationFromQuaternion(q[1])).multiply(t.makeTranslation(0, -wy, 0));
    q[0].multiply(q[1]).invert(); q[2].setFromEuler(e.set(p[C.hp], p[C.hw], p[C.hr], 'YXZ')).premultiply(q[0]); Nk.multiplyMatrices(chest, t.compose(v.set(0, d.neckY, 0), q[2], one));
    for (let i = 0; i < 2; i++) { const s = i ? 1 : -1, a = AR[i], S = i ? SR : SL, E = i ? ER : EL, W = i ? HR : HL; q[3].setFromEuler(e.set(p[a], -s * p[a + 2], s * p[a + 1], 'XZY')); S.multiplyMatrices(chest, t.compose(v.set(s * d.shX, d.shY, 0), q[3], one)); E.multiplyMatrices(S, t.compose(v.set(0, -d.ua, 0), q[3].setFromAxisAngle(X, p[a + 3]), one)); W.multiplyMatrices(E, t.makeTranslation(0, -d.fa, 0)); }
    for (let i = 0; i < 2; i++) { const s = i ? 1 : -1, o = FT[i], T = i ? TR : TL, K = i ? KR : KL, N = i ? AR_ : AL, w = p[o + 3], re = R.elements; ankle(p[o + 4], h, _a);
      let ax = p[o] - ox - sin(w) * _a[0], ay = p[o + 1] - oy + _a[1], az = p[o + 2] - oz - cos(w) * _a[0]; const hx = re[0] * s * d.hipX + re[12], hy = re[1] * s * d.hipX + re[13], hz = re[2] * s * d.hipX + re[14];
      let dx = ax - hx, dy = ay - hy, dz = az - hz, l = hypot(dx, dy, dz) || 1e-6; const a = d.thigh, c = d.shin, L = (a + c) * 0.9995; if (l > L) { const f = L / l; dx *= f; dy *= f; dz *= f; ax = hx + dx; ay = hy + dy; az = hz + dz; l = L; } const m = max(l, 0.10 * h);
      // the knee points where the leg does: between the hips and the foot, a little outwards
      const kw = p[C.pw] + wrap(w - p[C.pw]) * 0.5 - s * (0.05 + p[C.out]), ux = dx / l, uy = dy / l, uz = dz / l; let kx = -sin(kw), ky = 0.15, kz = -cos(kw); const dt = kx * ux + ky * uy + kz * uz; kx -= dt * ux; ky -= dt * uy; kz -= dt * uz; const n = hypot(kx, ky, kz) || 1; kx /= n; ky /= n; kz /= n;
      const ca = (a * a + m * m - c * c) / (2 * a * m), sa = sqrt(max(0, 1 - ca * ca)), X_ = hx + ux * a * ca + kx * a * sa, Y_ = hy + uy * a * ca + ky * a * sa, Z_ = hz + uz * a * ca + kz * a * sa;
      const rx = -uy * kz + uz * ky, ry = -uz * kx + ux * kz, rz = -ux * ky + uy * kx, te = T.elements; te[0] = -rx; te[1] = -ry; te[2] = -rz; te[3] = 0; te[4] = -ux; te[5] = -uy; te[6] = -uz; te[7] = 0; te[8] = -kx; te[9] = -ky; te[10] = -kz; te[11] = 0; te[12] = hx; te[13] = hy; te[14] = hz; te[15] = 1;
      K.copy(T); K.elements[12] = X_; K.elements[13] = Y_; K.elements[14] = Z_; N.compose(v.set(ax, ay, az), q[3].setFromEuler(e.set(-p[o + 4], w, 0, 'YXZ')), one); }
  }
  // how far off the ground, and where the soft dark patch lies: between the feet
  return { C, NAMES, NC, H, GLEN, WAVE, POINT, NOD, SHAKE, BECKON, HOLD, SHRUG, GATHER, make, pose, reset, fk, ankle, env: A, smo, rnd };
})();
