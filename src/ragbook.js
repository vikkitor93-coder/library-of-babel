// =====================================================================
// A falling book. RAG is a small solver of its own: a book is two slabs (each a board with its share of the leaves) that hang together at the gutter, where they
// swing with a little friction. Slabs meet boxes (floor, stairs, bed, bench, railing, shelves, walls), books that lie there already, and people (upright rounds).
// Position based, fixed steps, no dice but the seed: the same throw always ends the same way. It knows nothing of three.js, so node can test it.
//   RAG.make({ p: middle, q: turn, v, w, leaf: leaves on the left, seed, open: how fast it is let go open }) -> a book in the air
//   RAG.step(b, W)      a sixtieth of a second in the world W = { boxes: [x0, y0, z0, x1, y1, z1, ...], ridges: [...], books: [...], men: [[x, z, r, y0, y1]] }; b.rest when it lies still
//   RAG.track(b, W, T)  all of it at once, as a list of states (RAG.at reads it at any time)
// A state is eight numbers: the middle of the gutter, how the back half is turned (four), the angle between the halves (0 shut, about PI open flat).
// The back half in its own frame: gutter along z (the head at -z) at x = 0, the leaves' open side is +y, its board lies under it. The front half is the same with the leaves
// from y = 0 up, turned by the angle about z: shut it lies on the back half, open it is on the left. leaf: leaves on the left, 0 .. 205; the left page is number 2 leaf, the right one 2 leaf + 1.
// =====================================================================
const RAG = (function () {
  const W = 0.25, T = 0.036, L = 0.345, LEAVES = 205, KG = 2, H = 1 / 240, G = 9.81, MU = 0.5, BOUNCE = 0.13, WIDE = Math.PI + 0.12, N = 8;
  const rnd = (s, k) => { let h = Math.imul(s | 0, 0x9E3779B1) ^ Math.imul(k + 1, 0x85EBCA6B); h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; h = Math.imul(h, 0x297A2D39); h ^= h >>> 15; return (h >>> 0) / 4294967296; };
  // ---------- one slab: x, q, v, w; im: 1 / mass, ii: 1 / inertia in its own frame; pts: where it can touch something, from its middle ----------
  function slab(m, t, s) { // s: 1 the front half (above the gutter plane), -1 the back half
    const b = { m, t, s, x: [0, 0, 0], q: [0, 0, 0, 1], v: [0, 0, 0], w: [0, 0, 0], x0: [0, 0, 0], q0: [0, 0, 0, 1], im: 1 / m, ii: [12 / (m * (t * t + L * L)), 12 / (m * (W * W + L * L)), 12 / (m * (W * W + t * t))], pts: [], R: new Float64Array(9), R0: new Float64Array(9) };
    for (const x of [-W / 2, 0, W / 2]) for (const z of [-L / 2, 0, L / 2]) b.pts.push([x, s * t / 2, z]);          // the board
    for (const z of [-L / 2, 0, L / 2]) b.pts.push([W / 2, -s * t / 2, z]); for (const x of [-W / 2, 0]) for (const z of [-L / 2.05, L / 2.05]) b.pts.push([x, -s * t / 2, z]);       // the open pages
    b.a = b.pts.map(() => [0, 0, 0]); b.p0 = b.pts.map(() => [0, 0, 0]); b.hit = b.pts.map(() => 0); b.n = b.pts.map(() => [0, 1, 0]); b.hg = [[-W / 2, -s * t / 2, -L / 2], [-W / 2, -s * t / 2, L / 2]]; return b;
  }
  const rot = (R, a, o) => { const x = a[0], y = a[1], z = a[2]; o[0] = R[0] * x + R[1] * y + R[2] * z; o[1] = R[3] * x + R[4] * y + R[5] * z; o[2] = R[6] * x + R[7] * y + R[8] * z; return o; };
  const mat = (q, R) => { const x = q[0], y = q[1], z = q[2], w = q[3]; R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - w * z); R[2] = 2 * (x * z + w * y); R[3] = 2 * (x * y + w * z); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - w * x); R[6] = 2 * (x * z - w * y); R[7] = 2 * (y * z + w * x); R[8] = 1 - 2 * (x * x + y * y); return R; };
  const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const _i = [0, 0, 0];
  function inv(b, a, o) { const R = b.R, u = (R[0] * a[0] + R[3] * a[1] + R[6] * a[2]) * b.ii[0], v = (R[1] * a[0] + R[4] * a[1] + R[7] * a[2]) * b.ii[1], w = (R[2] * a[0] + R[5] * a[1] + R[8] * a[2]) * b.ii[2]; _i[0] = u; _i[1] = v; _i[2] = w; return rot(R, _i, o); }   // the inverse inertia in the world
  function spin(b, d, k) { const q = b.q, x = d[0] * k * 0.5, y = d[1] * k * 0.5, z = d[2] * k * 0.5, a = q[0], c = q[1], e = q[2], w = q[3]; q[0] += w * x + y * e - z * c; q[1] += w * y + z * a - x * e; q[2] += w * z + x * c - y * a; q[3] += -x * a - y * c - z * e; const l = 1 / Math.hypot(q[0], q[1], q[2], q[3]); q[0] *= l; q[1] *= l; q[2] *= l; q[3] *= l; mat(q, b.R); }
  const cross = (a, b, o) => { const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0]; o[0] = x; o[1] = y; o[2] = z; return o; }, _r = [0, 0, 0], _s = [0, 0, 0], _c = [0, 0, 0], _d = [0, 0, 0], _e = [0, 0, 0], _f = [0, 0, 0], _n = [0, 0, 0], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function weight(b, r, n) { cross(r, n, _c); inv(b, _c, _d); return b.im + dot(_c, _d); }      // how easily a push along n at r moves that point
  function push(b, r, n, k, vel) { cross(r, n, _c); inv(b, _c, _d); if (vel) { for (let i = 0; i < 3; i++) { b.v[i] += n[i] * k * b.im; b.w[i] += _d[i] * k; } } else { for (let i = 0; i < 3; i++) b.x[i] += n[i] * k * b.im; spin(b, _d, k); } }
  // ---------- a book ----------
  function make(o) {
    const leaf = Math.max(1, Math.min(LEAVES - 1, o.leaf || 1 + Math.floor(rnd(o.seed || 0, 1) * (LEAVES - 1)))), f = leaf / LEAVES, ta = T * (0.1 + 0.8 * f), tb = T - ta, ma = KG * (0.1 + 0.8 * f), a = slab(ma, ta, 1), b = slab(KG - ma, tb, -1), th = o.th || 0, R = mat(o.q, new Float64Array(9)), g = o.g || rot(R, [-W / 2, T / 2 - ta, 0], [0, 0, 0]).map((v, i) => v + o.p[i]);
    const B = { a, b, leaf, f, n: 0, still: 0, rest: false, near: null, hits: [], on: [], t: 0, seed: o.seed || 0, stiff: (o.stiff != null ? o.stiff : rnd(o.seed || 0, 2)) * 1.1 * Math.min(ma, KG - ma) * G * W / 2, wide: WIDE - 0.75 * Math.pow(o.stiff != null ? o.stiff : rnd(o.seed || 0, 2), 2) }; put(B, g, o.q, th);
    const c = g.map((v, i) => v + 0), mid = o.p || a.x.map((v, i) => (v * ma + b.x[i] * (KG - ma)) / KG), w = o.w || [0, 0, 0], ax = [a.R[2], a.R[5], a.R[8]], k = o.open || 0, ia = 1 / (ma + 0.05), ib = 1 / (KG - ma + 0.05);
    for (const s of [a, b]) { const r = s.x.map((v, i) => v - mid[i]), u = cross(w, r, [0, 0, 0]), sg = s === a ? k * ia / (ia + ib) : -k * ib / (ia + ib), h = s.x.map((v, i) => v - c[i]), e = cross(ax.map(v => v * sg), h, [0, 0, 0]); for (let i = 0; i < 3; i++) { s.v[i] = (o.v ? o.v[i] : 0) + u[i] + e[i]; s.w[i] = w[i] + ax[i] * sg; } }
    return B;
  }
  function put(B, g, q, th) { // both halves from a state
    const a = B.a, b = B.b; b.q = q.slice(); mat(b.q, b.R); a.q = mul(q, [0, 0, Math.sin(th / 2), Math.cos(th / 2)]); mat(a.q, a.R);
    for (const s of [a, b]) { rot(s.R, [W / 2, s.s * s.t / 2, 0], _r); for (let i = 0; i < 3; i++) s.x[i] = g[i] + _r[i]; }
  }
  function angle(B) { const p = B.b.q, a = B.a.q, q = mul([-p[0], -p[1], -p[2], p[3]], a); let t = 2 * Math.atan2(q[2], q[3]); if (t > Math.PI * 1.5) t -= 2 * Math.PI; if (t < -Math.PI / 2) t += 2 * Math.PI; if (t > Math.PI * 1.5) t -= 2 * Math.PI; return t; }
  function state(B, out, at) { const b = B.b; out = out || new Array(N); at = at || 0; rot(b.R, b.hg[0], _r); rot(b.R, b.hg[1], _s); for (let i = 0; i < 3; i++) out[at + i] = b.x[i] + (_r[i] + _s[i]) / 2; for (let i = 0; i < 4; i++) out[at + 3 + i] = b.q[i]; out[at + 7] = Math.max(0, angle(B)); return out; }
  // ---------- one step ----------
  // which boxes are near enough to matter for the next few steps
  function gather(B, Wd) {
    const x = (B.a.x[0] + B.b.x[0]) / 2, y = (B.a.x[1] + B.b.x[1]) / 2, z = (B.a.x[2] + B.b.x[2]) / 2, r = 0.36 + 0.07 + Math.hypot(...B.b.v) * 0.05, q = Wd.boxes, l = []; if (q) for (let i = 0; i < q.length; i += 6) if (x + r > q[i] && x - r < q[i + 3] && y + r > q[i + 1] && y - r < q[i + 4] && z + r > q[i + 2] && z - r < q[i + 5]) l.push(i);
    const k = []; for (const o of Wd.books || []) if (Math.hypot(o.x - x, o.z - z) < r + 0.24 && Math.abs(o.top - y) < r + 0.1) k.push(o);
    const m = (Wd.men || []).filter(c => Math.hypot(c[0] - x, c[1] - z) < r + c[2] && y - r < c[4] && y + r > c[3]); const g = (Wd.ridges || []).filter(o => x + r > o[0] && x - r < o[1] && Math.abs(z - o[2]) < r + o[3] && y + r > o[4] && y - r < o[5] + 0.2); B.near = { l, k, m, g, n: l.length + k.length + m.length + g.length };
  }
  let slip = false;      // the point is on the ridge of the railing: no friction there, and all of the book goes to the side on which its weight is
  // a point p that was at p0: how deep it is in something; the way out goes to _n
  function deep(p, p0, Wd, near, B) {
    let best = 0; const q = Wd.boxes; slip = false;
    for (const i of near.l) {
      const x = p[0], y = p[1], z = p[2]; if (x <= q[i] || x >= q[i + 3] || y <= q[i + 1] || y >= q[i + 4] || z <= q[i + 2] || z >= q[i + 5]) continue;
      let d = Infinity, k = 0, out = false; const E = 2e-3; // out through the face it came in by; if it was inside before, the nearest one
      for (let f = 0; f < 6; f++) { const a = f % 3, e = f < 3 ? p[a] - q[i + a] : q[i + f] - p[a], was = f < 3 ? p0[a] - q[i + a] : q[i + f] - p0[a], o = was <= E; if (o && !out) { out = true; d = e; k = f; } else if (o === out && e < d) { d = e; k = f; } }
      if (d > best) { best = d; _n[0] = _n[1] = _n[2] = 0; _n[k % 3] = k < 3 ? -1 : 1; }
    }
    for (const o of near.g) { // the railing: nothing stays on it, its top is a ridge [x from, to, z, half its width, floor, top at the sides]
      const dz = p[2] - o[2], e = o[3] - Math.abs(dz); if (e <= 0 || p[0] <= o[0] || p[0] >= o[1] || p[1] <= o[4]) continue; const y = o[5] + 0.9 * e - p[1]; if (y <= 0) continue; const m = (B.a.x[2] * B.a.m + B.b.x[2] * B.b.m) / KG - o[2], sg = p[1] > o[5] - 0.2 ? Math.sign(m) || 1 : Math.sign(Math.abs(p0[2] - o[2]) >= o[3] ? p0[2] - o[2] : dz) || 1;
      if (p[1] < o[5]) { const xl = Math.min(p[0] - o[0], o[1] - p[0]), side = o[1] - o[0] < 1 && xl < e, d = side ? xl : e; if (d > best) { best = d; slip = p[1] > o[5] - 0.2; B.rz = o[2]; _n[0] = side ? (p[0] - o[0] < o[1] - p[0] ? -1 : 1) : 0; _n[1] = 0; _n[2] = side ? 0 : sg; } } else { const d = y * 0.743; if (d > best) { best = d; slip = true; B.rz = o[2]; _n[0] = 0; _n[1] = 0.743; _n[2] = 0.669 * sg; } }
    }
    for (const o of near.k) { const dx = p[0] - o.x, dz = p[2] - o.z, u = o.c * dx - o.s * dz, w = o.s * dx + o.c * dz, y = o.top + (o.tilt || 0) * u; if (Math.abs(u) > o.hw || Math.abs(w) > o.hl || p[1] >= y || p[1] < y - 0.05) continue; const d = y - p[1]; if (d > best) { best = d; _n[0] = _n[2] = 0; _n[1] = 1; if (B && o.id != null && !B.on.includes(o.id)) B.on.push(o.id); } }
    for (const c of near.m) { const dx = p[0] - c[0], dz = p[2] - c[1], l = Math.hypot(dx, dz); if (l >= c[2] || p[1] > c[4] || p[1] < c[3]) continue; let d = c[2] - l; if (Math.hypot(p0[0] - c[0], p0[2] - c[1]) < c[2]) d = Math.min(d, 0.002); if (d > best) { best = d; _n[0] = l > 1e-4 ? dx / l : 1; _n[1] = 0; _n[2] = l > 1e-4 ? dz / l : 0; } }
    return best;
  }
  const BEND = 1.1, bent = (B, th) => B.stiff * Math.max(0, th - BEND) / (Math.PI - BEND);      // a stiff back does not like to lie quite open: it pulls the halves up again a little, slowly and with less than their weight
  function energy(B, only) { const u0 = Math.max(0, angle(B) - BEND); let e = only ? 0 : B.stiff * u0 * u0 / (Math.PI - BEND) / 2; for (const s of [B.a, B.b]) { const w = s.w, R = s.R; e += s.m * (dot(s.v, s.v) / 2 + (only ? 0 : G * s.x[1])); for (let k = 0; k < 3; k++) { const u = R[k] * w[0] + R[3 + k] * w[1] + R[6 + k] * w[2]; e += u * u / s.ii[k] / 2; } } return e; }
  function sub(B, Wd, h) {
    const a = B.a, b = B.b, S = [a, b], E0 = energy(B); let th = angle(B); const open = Math.sin(Math.min(Math.PI, Math.max(0, th)) / 2), calm = B.t < 2.2 ? 0 : Math.min(4, (B.t - 2.2) * 2), touch = B.near.n > 0;
    for (const s of S) {
      const R = s.R, sg = s.s; for (let i = 0; i < 3; i++) { s.x0[i] = s.x[i]; } for (let i = 0; i < 4; i++) s.q0[i] = s.q[i];
      if (touch) for (let j = 0; j < s.pts.length; j++) { rot(R, s.pts[j], _r); const p0 = s.p0[j]; for (let i = 0; i < 3; i++) p0[i] = s.x[i] + _r[i]; s.hit[j] = 0; }
      s.v[1] -= G * h;
      // the air: it presses on the boards from outside, and on the pages only as far as the book is open; most of it near the fore edge
      _f[0] = R[1] * sg; _f[1] = R[4] * sg; _f[2] = R[7] * sg; rot(R, [W * 0.14, 0, 0], _r); cross(s.w, _r, _s); const vn = _f[0] * (s.v[0] + _s[0]) + _f[1] * (s.v[1] + _s[1]) + _f[2] * (s.v[2] + _s[2]), F = 0.075 * vn * Math.abs(vn) * (vn > 0 ? 1 : open), lim = Math.abs(vn) * 0.2 * s.m / h; if (F) push(s, _r, _f, -Math.max(-lim, Math.min(lim, F)) * h, true);
      const c = 1 - (0.04 + calm) * h, d = 1 - (0.15 + calm * 1.5) * h; for (let i = 0; i < 3; i++) { s.v[i] *= c; s.w[i] *= d; s.x[i] += s.v[i] * h; } spin(s, s.w, h);
    }
    for (let it = 0; it < (touch ? 3 : 2); it++) {
      for (let k = 0; k < 2; k++) { rot(a.R, a.hg[k], _r); rot(b.R, b.hg[k], _s); for (let i = 0; i < 3; i++) _e[i] = b.x[i] + _s[i] - a.x[i] - _r[i]; const l = Math.hypot(_e[0], _e[1], _e[2]); if (l < 1e-9) continue; const n = [_e[0] / l, _e[1] / l, _e[2] / l], r = _r.slice(), s = _s.slice(), w = weight(a, r, n) + weight(b, s, n); push(a, r, n, l / w); push(b, s, n, -l / w); }
      th = angle(B); const over = th < 0 ? -th : th > B.wide ? B.wide - th : 0;
      if (over) { const z = [(a.R[2] + b.R[2]) / 2, (a.R[5] + b.R[5]) / 2, (a.R[8] + b.R[8]) / 2]; inv(a, z, _r); const wa = dot(z, _r), ra = _r.slice(); inv(b, z, _s); const wb = dot(z, _s), k = over / (wa + wb); spin(a, ra, k); spin(b, _s, -k); }
      if (touch) for (const s of S) for (let j = 0; j < s.pts.length; j++) {
        rot(s.R, s.pts[j], _r); const p = s.a[j]; for (let i = 0; i < 3; i++) p[i] = s.x[i] + _r[i]; let d = deep(p, s.p0[j], Wd, B.near, B); if (d <= 0) continue; if (slip) B.top = 1; d = Math.min(d, 0.012);
        const mu = slip ? 0 : MU, n = [_n[0], _n[1], _n[2]], r = _r.slice(), k = d / weight(s, r, n); push(s, r, n, k); s.hit[j] += d; const m = s.n[j]; m[0] = n[0]; m[1] = n[1]; m[2] = n[2];
        // friction: what the point has slipped in this step is taken back, as far as the press allows
        rot(s.R, s.pts[j], _r); for (let i = 0; i < 3; i++) _e[i] = s.x[i] + _r[i] - s.p0[j][i]; const q = dot(_e, n); for (let i = 0; i < 3; i++) _e[i] -= q * n[i]; const l = Math.hypot(_e[0], _e[1], _e[2]); if (l > 1e-8) { const u = [_e[0] / l, _e[1] / l, _e[2] / l], r2 = _r.slice(), wt = weight(s, r2, u); push(s, r2, u, -Math.min(l / wt, mu * k)); }
      }
    }
    for (const s of S) { // speeds from what has moved; a knock gives a little back
      const q = s.q, o = s.q0, d = mul(q, [-o[0], -o[1], -o[2], o[3]]), k = (d[3] < 0 ? -2 : 2) / h, was = s.v[1]; const v0 = s.v.slice(), w0 = s.w.slice(); for (let i = 0; i < 3; i++) { s.v[i] = (s.x[i] - s.x0[i]) / h; s.w[i] = d[i] * k; }
      if (touch) for (let j = 0; j < s.pts.length; j++) { if (!s.hit[j]) continue; rot(s.R, s.pts[j], _r); const n = s.n[j]; cross(w0, _r, _s); const b0 = dot(v0, n) + dot(_s, n); if (b0 > -0.4) continue; if (B.hits.length < 6 && (!B.hits.length || B.t - B.hits[B.hits.length - 1][0] > 0.09)) B.hits.push([B.t, -b0]); cross(s.w, _r, _s); const now = dot(s.v, n) + dot(_s, n), want = -BOUNCE * b0; if (now < want) push(s, _r.slice(), n, (want - now) / weight(s, _r, n), true); }
    }
    { // the hinge: stiff leather and the drag of leaf on leaf; a book that is hardly open falls shut
      const z = [b.R[2], b.R[5], b.R[8]], rate = dot(a.w, z) - dot(b.w, z); inv(a, z, _r); inv(b, z, _s); const w = dot(z, _r) + dot(z, _s); let j = -Math.sign(rate) * Math.min(Math.abs(rate) / w * 0.5, (0.016 + 0.007 * Math.abs(rate)) * h); if (th < 0.35 && th > 0.002 && B.shutting !== false) j -= 0.12 * h; if (rate > -0.5) j -= Math.min(bent(B, th) * h, (rate + 0.5) / w * 0.5); for (let i = 0; i < 3; i++) { a.w[i] += _r[i] * j; b.w[i] -= _s[i] * j; }
    }
    // it never gains anything: whatever pushing things out of each other has added is taken off the speed
    const E = energy(B), K = energy(B, true); if (E > E0 && K > 1e-9) { const k = Math.sqrt(Math.max(0, 1 - (E - E0) / K)); for (const s of S) for (let i = 0; i < 3; i++) { s.v[i] *= k; s.w[i] *= k; } }
  }
  function step(B, Wd) { // a sixtieth of a second
    if (B.rest) return B; B.on.length = 0; B.top = 0; gather(B, Wd); const n = B.near.n ? 4 : 2; for (let i = 0; i < n; i++) { sub(B, Wd, H * 4 / n); B.t += H * 4 / n; }
    let m = 0; for (const s of [B.a, B.b]) m = Math.max(m, Math.hypot(...s.v), Math.hypot(...s.w) * 0.12); B.speed = m; if (B.top && m < 0.12) { m = 1; for (const s of [B.a, B.b]) s.v[2] += (B.a.x[2] * B.a.m + B.b.x[2] * B.b.m > KG * B.rz ? 1 : -1) * 0.3; }      // balanced on the railing: it tips over
    if (B.near.n && m < 0.035 + (B.t > 4 ? 0.05 : 0)) { if (++B.still >= 12) B.rest = true; } else B.still = 0; if (B.t >= 5.8 && B.near.n && !(B.fell)) B.rest = true; if (B.rest) for (const s of [B.a, B.b]) { s.v.fill(0); s.w.fill(0); } return B;
  }
  function* tracking(B, Wd, sec) { const l = state(B); let k = 1; while (!B.rest && k < sec * 60) { step(B, Wd); state(B, l, k * N); if (!(++k % 4)) yield; } return { l: new Float32Array(l), n: k, t: (k - 1) / 60, leaf: B.leaf, rest: B.rest, hits: B.hits.slice(), on: B.on.slice() }; }
  function track(B, Wd, sec) { const g = tracking(B, Wd, sec); let r; do r = g.next(); while (!r.done); return r.value; }
  function mix(l, a, m, b, u, o) { // between two states: l from a on, m from b on
    let d = 0; for (let k = 3; k < 7; k++) d += l[a + k] * m[b + k]; const sg = d < 0 ? -1 : 1;
    for (let k = 0; k < N; k++) o[k] = l[a + k] * (1 - u) + m[b + k] * u * (k > 2 && k < 7 ? sg : 1); const n = 1 / Math.hypot(o[3], o[4], o[5], o[6]); for (let k = 3; k < 7; k++) o[k] *= n; return o;
  }
  function at(K, t, o) { const x = Math.max(0, Math.min(K.n - 1, t * 60)), i = Math.min(K.n - 1, Math.floor(x)); return mix(K.l, i * N, K.l, Math.min(K.n - 1, i + 1) * N, x - i, o || new Array(N)); }   // the state t seconds after the start
  // ---------- how a state lies ----------
  const _R = new Float64Array(9);
  function facing(s) { mat(s.slice(3, 7), _R); const t = s[7], c = Math.cos(t), n = Math.sin(t), x = _R[3] * n + _R[4] * (1 - c); return s[7] < 0.15 ? 0 : x / Math.max(1e-6, Math.hypot(n, 1 - c)); }   // how far the open pages look up, 1 .. -1
  function kind(s) { mat(s.slice(3, 7), _R); if (s[7] < 0.12) return Math.abs(_R[4]) > 0.9994 ? 'shut' : Math.abs(_R[4]) > 0.94 ? 'aslant' : 'edge'; const f = facing(s); return f > 0.8 && s[7] > 1.75 ? 'open' : f < -0.35 ? 'down' : 'other'; }
  function corners(s, leaf) { // the eight outer corners and the four of the open pages, for tests, shade and aim: [x, y, z] ... front half first
    const f = leaf / LEAVES, ta = T * (0.1 + 0.8 * f), out = [], q = s.slice(3, 7), Rb = mat(q, new Float64Array(9)), Ra = mat(mul(q, [0, 0, Math.sin(s[7] / 2), Math.cos(s[7] / 2)]), new Float64Array(9));
    for (const [R, y] of [[Ra, ta], [Rb, ta - T]]) for (const x of [0, W]) for (const z of [-L / 2, L / 2]) for (const u of [0, y]) { rot(R, [x, u, z], _r); out.push([s[0] + _r[0], s[1] + _r[1], s[2] + _r[2]]); } return out;
  }
  // the middle of the whole book
  function mid(s, leaf, o) { const t = T * (0.1 + 0.8 * leaf / LEAVES), k = t / T, c = Math.cos(s[7]), n = Math.sin(s[7]); mat(s.slice(3, 7), _R); rot(_R, [W / 2 * (1 - k + k * c) - k * t / 2 * n, k * W / 2 * n + k * t / 2 * c - (1 - k) * (T - t) / 2, 0], _r); o = o || [0, 0, 0]; for (let i = 0; i < 3; i++) o[i] = s[i] + _r[i]; return o; }
  // how a book that lies there is in the way of others: one or two sloping plates { x, z, c, s (how it is turned), hw, hl (half its sizes), top, tilt (how the top rises along x), id }
  function plates(s, leaf, id) {
    const t = T * (0.1 + 0.8 * leaf / LEAVES), Rb = mat(s.slice(3, 7), new Float64Array(9)), Ra = mat(mul(s.slice(3, 7), [0, 0, Math.sin(s[7] / 2), Math.cos(s[7] / 2)]), new Float64Array(9)), out = [], one = s[7] < 0.5;
    for (const [R, lo, hi] of one ? [[Rb, t - T, t]] : [[Ra, 0, t], [Rb, t - T, 0]]) {
      const h = Math.hypot(R[0], R[6]), y = (R[4] > 0 ? hi : lo), m = rot(R, [W / 2, y, 0], [0, 0, 0]), steep = h < 0.5 || Math.abs(R[4]) < 0.3; let top = s[1] + m[1]; if (steep) for (const x of [0, W]) for (const z of [-L / 2, L / 2]) for (const u of [lo, hi]) top = Math.max(top, s[1] + rot(R, [x, u, z], _r)[1]);
      if (h > 0.05 || steep) { const a = h > 0.05 ? [R[0] / h, -R[6] / h] : [1, 0]; out.push({ x: s[0] + m[0], z: s[2] + m[2], c: a[0], s: a[1], hw: Math.max(0.02, W / 2 * h), hl: L / 2 * Math.max(0.1, Math.hypot(R[2], R[8])), top, tilt: steep ? 0 : R[3] / h, id }); }
    } return out;
  }
  // somebody lets go of a book over the shoulder, so that it comes to lie near aim [x, z]: from { p, q }, vy the speed upwards, floor the height it falls to. over: a speed of its own instead (over the railing)
  function toss(from, aim, vy, floor, seed, over) {
    const h = k => rnd(seed, 40 + k), fall = Math.max(0.05, from.p[1] - floor - 0.05), t = (vy + Math.sqrt(vy * vy + 2 * G * fall)) / G; let v, dx = 0, dz = 1;
    if (over) { v = over; const l = Math.hypot(v[0], v[2]); dx = v[0] / l; dz = v[2] / l; } else { dx = aim[0] - from.p[0]; dz = aim[1] - from.p[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; let u = l / t; for (let i = 0; i < 4; i++) u = Math.max(0.4, (l - Math.min(0.7, 0.05 + 0.055 * u * u)) / t); v = [dx * u, vy, dz * u]; }
    const k = (h(0) < 0.5 ? -1 : 1) * (2.5 + 5.5 * h(1)), w = [dz * k + 3 * (h(2) - 0.5), 5 * (h(3) - 0.5), -dx * k + 3 * (h(4) - 0.5)];
    return make({ p: from.p, q: from.q, v, w, seed, open: h(5) < 0.25 && !over ? 0 : 4 + 10 * h(6), leaf: from.leaf });
  }
  return { W, T, L, N, mix, mid, plates, toss, LEAVES, rnd, make, put, step, track, tracking, at, state, angle, energy, facing, kind, corners, mat, mul, rot, thick: leaf => { const a = T * (0.1 + 0.8 * leaf / LEAVES); return [a, T - a]; } };
})();
if (typeof module !== 'undefined') module.exports = RAG;
