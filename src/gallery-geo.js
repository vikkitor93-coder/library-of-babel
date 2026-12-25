/* Gallery architecture (railing, posts, balusters, mouldings, ceiling, shelves).
   Every shape is drawn as an outline (a real moulding profile) and swept, turned or stacked. See geo.js for the part format.
   Outlines are lists of [a, b] in metres: for sweeps a = z (towards the chasm), b = y; the outside is on the right hand
   of the direction of travel (up the front face, back over the top). Creases get a soft contact shade (attribute `ao`). */
(function () {
  'use strict';
  const T = GEO.types, PI = Math.PI, CREASE = Math.cos(52 * PI / 180);
  // ---------- triangle soup ----------
  const soup = () => ({ P: [], N: [], U: [], A: [] });
  function vtx(S, p, n, a, u, v) { S.P.push(p[0], p[1], p[2]); S.N.push(n[0], n[1], n[2]); S.A.push(a == null ? 1 : a); S.U.push(u || 0, v || 0); }
  function quad(S, p, n, a, uv) { for (const i of [0, 1, 2, 0, 2, 3]) vtx(S, p[i], n[i], a ? a[i] : 1, uv ? uv[i][0] : 0, uv ? uv[i][1] : 0); }
  function geoOf(S) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(S.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(S.N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(S.U, 2)); g.setAttribute('ao', new THREE.Float32BufferAttribute(S.A, 1)); return g;
  }
  // a point that is not drawn but counts for the bounding box (the box is the collision)
  function guard(S, x, y, z) { for (let k = 0; k < 3; k++) vtx(S, [x, y, z], [0, 1, 0], 1); }
  // ---------- outlines ----------
  const turnOf = (a, b, c) => { const x1 = b[0] - a[0], y1 = b[1] - a[1], x2 = c[0] - b[0], y2 = c[1] - b[1]; return Math.atan2(x1 * y2 - y1 * x2, x1 * x2 + y1 * y2); }; // > 0: a convex corner
  const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], len2 = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  // break sharp outer edges by r (they catch a thin highlight, as cut stone does)
  function soft(pts, r, closed) {
    const n = pts.length, out = [];
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
      if ((!closed && (i === 0 || i === n - 1)) || turnOf(a, p, b) < 0.62) { out.push(p); continue; }
      const la = len2(a, p), lb = len2(p, b); out.push(lerp2(p, a, Math.min(r, la * 0.42) / la), lerp2(p, b, Math.min(r, lb * 0.42) / lb));
    }
    return out;
  }
  // extra points beside creases, so the contact shade stays local
  function refine(pts, reach, closed) {
    const n = pts.length, m = closed ? n : n - 1, out = [], crease = i => (closed || (i > 0 && i < n - 1)) && turnOf(pts[(i - 1 + n) % n], pts[i], pts[(i + 1) % n]) < -0.5;
    for (let i = 0; i < m; i++) {
      const a = pts[i], b = pts[(i + 1) % n], l = len2(a, b); out.push(a);
      const ca = crease(i), cb = crease((i + 1) % n), d1 = reach * 0.3, d2 = reach * 0.85;
      if (ca && l > d1 * 2.2) out.push(lerp2(a, b, d1 / l)); if (ca && l > d2 * 2.2) out.push(lerp2(a, b, d2 / l));
      if (cb && l > d2 * 2.2) out.push(lerp2(a, b, 1 - d2 / l)); if (cb && l > d1 * 2.2) out.push(lerp2(a, b, 1 - d1 / l));
    }
    if (!closed) out.push(pts[n - 1]); return out;
  }
  // how open a point of an outline is (1 = free, 0 = buried): rays in the plane against the outline itself
  function open2(p, nx, ny, lines, reach) {
    let sum = 0, tot = 0; const R = 13;
    for (let k = 0; k < R; k++) {
      const a = ((k + 0.5) / R - 0.5) * PI, c = Math.cos(a), s = Math.sin(a), dx = nx * c - ny * s, dy = ny * c + nx * s; let best = reach;
      for (const L of lines) {
        const ex = L[2] - L[0], ey = L[3] - L[1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue;
        const wx = L[0] - p[0], wy = L[1] - p[1], t = (wx * ey - wy * ex) / den, u = (wx * dy - wy * dx) / den;
        if (t > 1e-4 && t < best && u >= -1e-6 && u <= 1.000001) best = t;
      }
      const f = best / reach; tot += c; sum += c * f * f * (3 - 2 * f);
    }
    return sum / tot;
  }
  // outline -> segments with smoothed normals and shade at both ends
  function outline(pts, opt) {
    opt = opt || {}; const closed = !!opt.closed, reach = opt.reach || 0.07, k = opt.shade == null ? 0.8 : opt.shade;
    if (opt.soft) pts = soft(pts, opt.soft, closed); if (k && !opt.lean) pts = refine(pts, reach, closed);
    const n = pts.length, m = closed ? n : n - 1, sg = [];
    for (let i = 0; i < m; i++) { const a = pts[i], b = pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1e-9; sg.push({ a, b, l, nx: dy / l, ny: -dx / l }); }
    const lines = sg.map(s => [s.a[0], s.a[1], s.b[0], s.b[1]]).concat(opt.walls || []);
    const nrm = (s, q) => { if (!q || s.nx * q.nx + s.ny * q.ny < CREASE) return [s.nx, s.ny]; const x = s.nx * s.l + q.nx * q.l, y = s.ny * s.l + q.ny * q.l, l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    const at = (s, t, nn) => { if (!k) return 1; const e = Math.min(0.004, s.l * 0.3) / s.l, p = lerp2(s.a, s.b, t ? 1 - e : e); return 1 - k * (1 - open2([p[0] + s.nx * 1e-4, p[1] + s.ny * 1e-4], nn[0], nn[1], lines, reach)); };
    sg.forEach((s, i) => { s.na = nrm(s, sg[closed ? (i - 1 + m) % m : i - 1]); s.nb = nrm(s, sg[closed ? (i + 1) % m : i + 1]); s.aa = at(s, 0, s.na); s.ab = at(s, 1, s.nb); });
    sg.pts = pts; return sg;
  }
  // ---------- outline -> solid ----------
  // straight along x from x0 to x1
  function sweepX(S, pts, x0, x1, opt) {
    const sg = outline(pts, opt); let acc = 0;
    for (const s of sg) {
      const na = [0, s.na[1], s.na[0]], nb = [0, s.nb[1], s.nb[0]];
      quad(S, [[x0, s.a[1], s.a[0]], [x1, s.a[1], s.a[0]], [x1, s.b[1], s.b[0]], [x0, s.b[1], s.b[0]]], [na, na, nb, nb], [s.aa, s.aa, s.ab, s.ab], [[0, acc], [1, acc], [1, acc + s.l], [0, acc + s.l]]); acc += s.l;
    }
    if (opt && opt.caps) { if (opt.caps & 1) capX(S, sg.pts, x0, -1); if (opt.caps & 2) capX(S, sg.pts, x1, 1); }
    return S;
  }
  // flat end of a swept outline
  function capX(S, pts, x, dir) {
    THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), []).forEach(f => {
      const [a, b, c] = f.map(i => pts[i]), cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); // seen from +x: z to the left, so clockwise here is outward for +x
      (cr * dir < 0 ? [a, b, c] : [a, c, b]).forEach(p => vtx(S, [x, p[1], p[0]], [dir, 0, 0], 1));
    });
  }
  // a turned shape: outline [radius, y] from bottom to top
  function turn(S, pts, N, opt) {
    const ph = (opt && opt.phase) || 0;
    for (const s of outline(pts, opt)) for (let k = 0; k < N; k++) {
      const a0 = (k + ph) / N * 2 * PI, a1 = (k + 1 + ph) / N * 2 * PI, P = (a, p) => [Math.sin(a) * p[0], p[1], Math.cos(a) * p[0]], M = (a, n) => [Math.sin(a) * n[0], n[1], Math.cos(a) * n[0]];
      const A = P(a0, s.a), B = P(a1, s.a), C = P(a1, s.b), D = P(a0, s.b), nA = M(a0, s.na), nB = M(a1, s.na), nC = M(a1, s.nb), nD = M(a0, s.nb);
      if (s.a[0] > 1e-5) { vtx(S, A, nA, s.aa); vtx(S, B, nB, s.aa); vtx(S, C, nC, s.ab); }
      if (s.b[0] > 1e-5) { vtx(S, A, nA, s.aa); vtx(S, C, nC, s.ab); vtx(S, D, nD, s.ab); }
    }
    return S;
  }
  // a square or rectangular pier: outline [e, y] from bottom to top, e is added to the half sizes; ch = broken upright edges
  function stack(S, hw, hd, pts, opt) {
    opt = opt || {}; const ch = opt.ch || 0, side = opt.sides || 'frbl', sg = outline(pts, opt);
    const ring = e => { const X = hw + e, Z = hd + e; return ch ? [[-X + ch, Z], [X - ch, Z], [X, Z - ch], [X, -Z + ch], [X - ch, -Z], [-X + ch, -Z], [-X, -Z + ch], [-X, Z - ch]] : [[-X, Z], [X, Z], [X, Z], [X, -Z], [X, -Z], [-X, -Z], [-X, -Z], [-X, Z]]; };
    const H = [[0, 1], [0, 1], [1, 0], [1, 0], [0, -1], [0, -1], [-1, 0], [-1, 0]], want = { 0: 'f', 2: 'r', 4: 'b', 6: 'l' };
    for (const s of sg) {
      const A = ring(s.a[0]), B = ring(s.b[0]);
      for (let k = 0; k < 8; k++) {
        const j = (k + 1) % 8; if (k % 2) { if (!ch || (k === 1 && !(side.includes('f') && side.includes('r'))) || (k === 3 && !(side.includes('r') && side.includes('b'))) || (k === 5 && !(side.includes('b') && side.includes('l'))) || (k === 7 && !(side.includes('l') && side.includes('f')))) continue; } else if (!side.includes(want[k])) continue;
        if (opt.skip && opt.skip(want[k], s)) continue;
        const nn = (h, n) => [H[h][0] * n[0], n[1], H[h][1] * n[0]];
        quad(S, [[A[k][0], s.a[1], A[k][1]], [A[j][0], s.a[1], A[j][1]], [B[j][0], s.b[1], B[j][1]], [B[k][0], s.b[1], B[k][1]]], [nn(k, s.na), nn(j, s.na), nn(j, s.nb), nn(k, s.nb)], [s.aa, s.aa, s.ab, s.ab]);
      }
    }
    return S;
  }
  // a recessed panel in a flat face at z = zf: opening w x h centred on (cx, cy), sloped reveal, depth d; draws the face around it too (W x Hh)
  function panel(S, cx, cy, W, Hh, w, h, zf, d, sl, m) {
    const sh = v => v - 1, P = m || (p => p), nz = P.n || (n => n), R = (hw, hh, z) => [[-hw, -hh, z], [hw, -hh, z], [hw, hh, z], [-hw, hh, z]].map(p => P([p[0] + cx, p[1] + cy, p[2]]));
    const o = R(W / 2, Hh / 2, zf), i = R(w / 2, h / 2, zf), b = R(w / 2 - sl, h / 2 - sl, zf - d), F = nz([0, 0, 1]), l = Math.hypot(d, sl);
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4; quad(S, [o[k], o[j], i[j], i[k]], [F, F, F, F]);
      const n = nz([[0, d / l, sl / l], [-d / l, 0, sl / l], [0, -d / l, sl / l], [d / l, 0, sl / l]][k].map(v => v)); quad(S, [i[k], i[j], b[j], b[k]], [n, n, n, n], [sh(0.85), sh(0.85), sh(0.55), sh(0.55)]);
    }
    const e = Math.min(w, h) * 0.12, c = R(w / 2 - sl - e, h / 2 - sl - e, zf - d);
    for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; quad(S, [b[k], b[j], c[j], c[k]], [F, F, F, F], [sh(0.62), sh(0.62), sh(0.96), sh(0.96)]); }
    quad(S, c, [F, F, F, F], [0.96, 0.96, 0.96, 0.96]);
  }
  // ---------- outline pieces ----------
  // arc from angle a0 to a1 (degrees) about (cx, cy), n steps
  function arc(cx, cy, rx, ry, a0, a1, n) { const o = []; for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * PI / 180; o.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); } return o; }
  // S-curve between two points: k = 1 hollow first then round, k = -1 round first then hollow (horizontal tangents at both ends if v = 0, upright if v = 1)
  function ogee(a, b, n, v) { const o = []; for (let i = 0; i <= n; i++) { const t = i / n, s = t * t * (3 - 2 * t); o.push(v ? [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * t] : [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * s]); } return o; }
  const mir = p => p.slice().reverse().map(q => [-q[0], q[1]]);                          // the same outline on the other side, travelling back
  const shift = (p, a, b) => p.map(q => [q[0] - a, q[1] - b]);
  const fitTo = (p, s, D, H) => (Math.abs(s[2] / D - 1) < 1e-4 && Math.abs(s[1] / H - 1) < 1e-4 ? p : p.map(q => [q[0] * s[2] / D, q[1] * s[1] / H])); // follows the size set in the editor
  const STEEL = { finish: 'steel', color: '#ffffff', rough: 0.36, metal: 1, emissive: '#000000', emi: 0, collide: false };
  function rotY(g) { return g.rotateY(PI / 2); }                                         // sweep along x -> sweep along z
  // what the far view and the light baker may want to know: sizes used below
  GEO.GAL = { postX0: 0.12, postDX: 3.2, balX0: 0.125, balDX: 0.25, soffitY: 3.88, beamY: 3.895, stripZ: -0.5, stripW: 0.05 };

  // =====================================================================  balustrade
  // handrail: a thick round pipe, painted (the object's own colour). It rests on short saddles on the marble cap and runs into the posts,
  // with a collar at each face. The hidden strip at the foot makes its box (the collision) 1.1 m high.
  const PIPE = 0.035;
  T.rail = (o, s, t) => {
    const S = soup(), top = s[1] / 2, k = s[2] / 0.12, r = PIPE * k, yc = top - r, X = s[0] / 2;
    sweepX(S, arc(0, yc, r, r, -90, 270, 18).slice(0, -1), -X, X, { closed: true, shade: 0.45, reach: 0.04, lean: 1, walls: [[-0.07, yc - r - 0.022, 0.07, yc - r - 0.022]] });
    const y = -top, z = s[2] / 2, D = [0, -1, 0]; quad(S, [[-X, y, -z], [X, y, -z], [X, y, z], [-X, y, z]], [D, D, D, D]);
    const out = [{ geo: geoOf(S) }], po = t && t.objects.find(q => q.type === 'posts'); if (!po) return out;
    const sp = spacing(po), face = 0.15 * po.size[2] / 0.30, ya = yc - r - 0.022, Q = soup(), C = soup(), side = x => (x < 0 ? -1 : 1);
    turn(Q, [[0, ya], [0.024, ya], [0.024, ya + 0.004], [0.020, ya + 0.007], [0.013, ya + 0.009], [0.012, yc - r + 0.004], [0.019, yc - r + 0.008]], 10, { shade: 0.3, reach: 0.02 });
    const ring = soup(); turn(ring, [[r - 0.002, -0.009], [r + 0.008, -0.009], [r + 0.011, -0.006], [r + 0.011, 0.006], [r + 0.008, 0.009], [r - 0.002, 0.009]], 18, { shade: 0 });
    for (const d of [-1, 1]) for (let i = 0; i < ring.P.length; i += 3) { C.P.push(ring.P[i + 1] + d * (face + 0.008), yc - ring.P[i] , ring.P[i + 2]); C.N.push(ring.N[i + 1], -ring.N[i], ring.N[i + 2]); C.A.push(ring.A[i / 3]); C.U.push(0, 0); }
    const dx = sp / 4, n = Math.floor((s[0] - 0.12) / dx) + 1, skip = []; for (let i = 0; i < n; i += 4) skip.push(i);
    out.push({ geo: geoOf(Q), collide: false, repeat: { x0: 0.12 - X, dx, n, skip } });
    out.push({ geo: geoOf(C), collide: false, repeat: { x0: 0.12 - X, dx: sp, n: Math.floor((s[0] - 0.12) / sp) + 1 } });
    return out;
  };
  // marble rails: moulded cap under the pipe, low base course under the balusters
  T.railstone = (o, s) => {
    const S = soup(), y0 = -s[1] / 2, k = s[2] / 0.17, X = s[0] / 2, z = p => p.map(q => [q[0] * k, q[1] + y0]);
    const top = [[0.046, 0.952], [0.056, 0.952]].concat(ogee([0.056, 0.956], [0.068, 0.972], 4, 1), [[0.070, 0.974], [0.070, 0.996]], arc(0.061, 0.997, 0.009, 0.009, 0, 90, 3), [[0.03, 1.008]]);
    sweepX(S, z(top.concat(mir(top))), -X, X, { closed: true, reach: 0.05 });
    const base = [[0.085, 0]].concat([[0.085, 0.022]], arc(0.075, 0.024, 0.0095, 0.0095, 10, 90, 3), [[0.068, 0.0345], [0.068, 0.049], [0.063, 0.055], [0.03, 0.055]]);
    sweepX(S, z(base.concat(mir(base))), -X, X, { reach: 0.05, walls: [[-1, y0, -0.085 * k, y0], [0.085 * k, y0, 1, y0]] });
    return [{ geo: geoOf(S) }];
  };
  // one turned Carrara baluster: square plinth, foot ring, slender stem, vase, long neck, collar, square cap. Heights in metres of a 0.898 m piece.
  // Two versions: a round one close to the player, a light one further away (repeat.max / repeat.min = metres from the player; repeat.reach, repeat.thin: how far a piece goes on, else as far as the quality says: world.js, repReach; repeat.behind: its stand-in comes in over it, so it stays whole until it is hidden).
  const ALL = 1e4, NEAR = 5.8, NEARP = 9, VASE = [[0.0292, 0.130], [0.0370, 0.175], [0.0502, 0.232], [0.0579, 0.283], [0.0580, 0.334], [0.0512, 0.408], [0.0408, 0.505], [0.0312, 0.615], [0.0252, 0.733]];
  T.balusters = (o, s, t) => {
    const h = s[1], w = s[2] / 0.12, k = h / 0.898, y = v => v * k - h / 2, b = 0.0575 * w, Q = p => p.map(q => [q[0] * w, y(q[1])]), wl = [[-0.1, y(0.054), 0.2, y(0.054)], [-0.1, y(0.832), 0.2, y(0.832)]];
    const piece = near => {
      const S = soup();
      if (near) {
        turn(S, Q([[0.0455, 0.0545]].concat(arc(0.0425, 0.0665, 0.0112, 0.0112, -52, 62, 3), [[0.0405, 0.0800], [0.0405, 0.0865], [0.0312, 0.0985]], VASE, [[0.0302, 0.7370], [0.0302, 0.7415], [0.0372, 0.7450], [0.0390, 0.7505], [0.0372, 0.7560], [0.0302, 0.7595], [0.0264, 0.7680], [0.0270, 0.7890], [0.0325, 0.7965], [0.0425, 0.8035], [0.0478, 0.8160], [0.0478, 0.832]])), 14, { reach: 0.05, shade: 0.8, lean: 1, walls: wl });
        stack(S, b, b, Q([[0, 0], [0, 0.049], [-0.004, 0.054], [-0.030, 0.054]]).map(p => [p[0], p[1]]), { shade: 0, ch: 0.003 }); stack(S, b, b, Q([[-0.030, 0.832], [-0.0065, 0.832], [-0.0065, 0.842], [0, 0.850], [0, 0.898]]), { shade: 0.4, reach: 0.03, ch: 0.003 });
      } else {
        turn(S, Q([[0.0535, 0.062], [0.0298, 0.108], [0.0586, 0.304], [0.0385, 0.525], [0.0252, 0.734], [0.0388, 0.751], [0.0262, 0.774], [0.0475, 0.830]]), 8, { reach: 0.06, shade: 0.75, lean: 1, walls: wl });
        stack(S, b, b, Q([[0, 0], [0, 0.054], [-0.040, 0.054]]), { shade: 0 }); stack(S, b, b, Q([[0, 0.834], [0, 0.898]]), { shade: 0 });
      }
      for (let i = 0; i < S.A.length; i++) { const v = S.P[i * 3 + 1] / h + 0.5; S.A[i] *= Math.min(1, 0.74 + v * 2.2, 0.72 + (1 - v) * 2.8); }   // darker at the foot and under the rail
      return geoOf(S);
    };
    const dx = 0.25, n = Math.max(1, Math.floor(s[0] / dx + 1e-6)), rep = { x0: 0.125 - s[0] / 2, dx, n, skip: hidden(n, dx, 0.125, t) };
    return [{ geo: piece(false), repeat: Object.assign({ min: NEAR, behind: 1 }, rep) }, { geo: piece(true), repeat: Object.assign({ max: NEAR }, rep) }];
  };
  // balusters that would stick half out of a post are left out
  function hidden(n, dx, x0, t) { const po = t && t.objects.find(q => q.type === 'posts'), out = []; if (!po) return out; const sp = spacing(po); for (let i = 0; i < n; i++) { const x = x0 + i * dx - 0.12, d = Math.abs(x - Math.round(x / sp) * sp); if (d < 0.12 + 0.04) out.push(i); } return out; }
  const spacing = o => Math.max(0.5, o.params.spacing || 3.2);
  // square pedestal with moulded base and cap, a recessed panel front and back, and a ball finial
  T.posts = (o, s) => {
    const y0 = -s[1] / 2, k = s[1] / 1.36, w = s[2] / 0.30, hw = 0.118 * w, Y = p => p.map(q => [q[0] * w, y0 + q[1] * k]), r = 0.073, yc = 1.238;
    const piece = near => {
      const S = soup(), ch = near ? 0.006 : 0, wl = { walls: [[0.03 * w, y0, 1, y0]] };
      const base = near ? [[0.030, 0], [0.030, 0.078], [0.026, 0.084]].concat(arc(0.014, 0.098, 0.013, 0.013, -70, 80, 4), [[0.006, 0.114]], ogee([0.006, 0.116], [0, 0.146], 3, 1).slice(1)) : [[0.030, 0], [0.030, 0.080], [0.024, 0.104], [0.006, 0.112], [0, 0.146]];
      const cap = near ? [[0, 0.925], [0.006, 0.929], [0.008, 0.936], [0.005, 0.944], [0.001, 0.948], [0.001, 0.972]].concat(ogee([0.003, 0.974], [0.026, 1.012], 5, 1), [[0.032, 1.014], [0.032, 1.104], [0.027, 1.111], [-0.04, 1.126], [-0.062, 1.129]]) : [[0, 0.925], [0.007, 0.936], [0.001, 0.948], [0.002, 0.974], [0.026, 1.010], [0.032, 1.014], [0.032, 1.108], [-0.05, 1.129]];
      stack(S, hw, hw, Y(base), Object.assign({ ch, reach: 0.06, lean: !near }, wl)); stack(S, hw, hw, Y(cap), { ch, reach: 0.06, lean: !near });
      const ya = y0 + 0.146 * k, yb = y0 + 0.925 * k, H = yb - ya, cy = (ya + yb) / 2;
      if (near) { // the recessed panel in front and back; its shade is marked as a thin line, which gets weaker before it is thinner than a pixel (LK_VS)
        [1, -1].forEach(d => { const m = p => [p[0] * d, p[1], p[2] * d]; m.n = m; panel(S, 0, cy, 2 * hw - 2 * ch, H, 0.145 * w, H - 0.095, hw, 0.012, 0.010, m); });
        stack(S, hw, hw, [[0, ya], [0, yb]], { ch, shade: 0, sides: 'frbl', skip: f => f === 'f' || f === 'b' });
      } else stack(S, hw, hw, [[0, ya], [0, yb]], { shade: 0 });      // the light one stands where the edge of the panel is thinner than a pixel
      // finial: ring, neck, ball, small button
      const fin = near ? [[0.054, 1.128], [0.054, 1.138], [0.046, 1.146], [0.029, 1.154], [0.028, 1.163]].concat(arc(0, yc, r, r, -64, 90, 12)) : [[0.054, 1.128], [0.048, 1.142], [0.028, 1.160]].concat(arc(0, yc, r, r, -62, 90, 5));
      turn(S, Y(fin), near ? 20 : 10, { reach: 0.05, lean: 1, walls: [[0, y0 + 1.128 * k, 0.12, y0 + 1.128 * k]] }); return geoOf(S);
    };
    const dx = spacing(o), n = Math.max(1, Math.floor((s[0] - 0.12) / dx) + 1), rep = { x0: 0.12 - s[0] / 2, dx, n };
    return [{ geo: piece(false), repeat: Object.assign({ min: NEARP, reach: 'rail' }, rep) }, { geo: piece(true), repeat: Object.assign({ max: NEARP }, rep) }];
  };

  // =====================================================================  floor edge: a small entablature over the chasm
  // outline: 0 = railing plane, y = 0 floor level
  // a plain slab edge: fascia and one projecting nosing
  const LIP = () => [[0.02, -0.42], [0.072, -0.42], [0.078, -0.414], [0.078, -0.12], [0.084, -0.114], [0.196, -0.114], [0.204, -0.106], [0.204, -0.052], [0.212, -0.046], [0.227, -0.031]].concat(arc(0.2195, -0.0155, 0.0155, 0.0155, -50, 90, 6), [[0.05, 0], [0.0, 0]]);
  T.entablature = (o, s) => {
    const S = soup(), X = s[0] / 2, cz = 0.12, cy = -0.21, D = 0.24, H = 0.42, f = p => fitTo(shift(p, cz, cy), s, D, H);
    sweepX(S, f(LIP()), -X, X, { reach: 0.12, shade: 0.95, soft: 0.004 });
    return [{ geo: geoOf(S), collide: false }];
  };

  // =====================================================================  floor
  // ceiling fields: rail z -0.86 (edge beam) to wall z 0.612 (shelf cornice), between the beams; the light fades into the corners
  const COF = { za: -0.86, zb: -2.438, bw: 0.18, fr: 0.20, fw: 0.055 };
  function ceiling(S, X, y, z0, z1, zc, t) {
    const Dn = [0, -1, 0], q = (xa, xb, a, b, o) => quad(S, [[xa, y, a], [xb, y, a], [xb, y, b], [xa, y, b]], [Dn, Dn, Dn, Dn], o || [1, 1, 1, 1]);   // o: shade at (xa,a) (xb,a) (xb,b) (xa,b)
    const std = Math.abs(t.g.walkway - 3.05) < 1e-3 && t.objects.some(o => o.type === 'beams' && Math.abs(o.pos[1] - 3.9475) < 1e-3) && Math.abs(t.g.segLen - 64.01) < 1e-3; if (!std) { q(-X, X, z0, z1); return; }
    const za = COF.zb - zc, zb = COF.za - zc, n = 20, E = 0.5, rings = [[0, E], [0.09, 0.80], [COF.fr + 0.01, 0.93], [COF.fr + COF.fw - 0.01, 0.80], [COF.fr + 0.20, 0.97], [0.56, 1]];
    q(-X, X, z0, za, [0.85, 0.85, 0.7, 0.7]); q(-X, X, zb, z1);
    for (let k = 0; k < n; k++) {
      const a = -X + 0.12 + k * 3.2, x0 = a + COF.bw, x1 = a + 3.2 - COF.bw; q(k ? a - COF.bw : -X, x0, za, zb, [E, E, E, E]);
      for (let r = 0; r < rings.length - 1; r++) { const [d, u] = rings[r], [e, v] = rings[r + 1], P = [[x0 + d, za + d], [x1 - d, za + d], [x1 - d, zb - d], [x0 + d, zb - d]], Q = [[x0 + e, za + e], [x1 - e, za + e], [x1 - e, zb - e], [x0 + e, zb - e]]; for (let j = 0; j < 4; j++) { const m = (j + 1) % 4; quad(S, [P[j], P[m], Q[m], Q[j]].map(v2 => [v2[0], y, v2[1]]), [Dn, Dn, Dn, Dn], [u, u, v, v]); } }
      const d = rings[rings.length - 1][0]; q(x0 + d, x1 - d, za + d, zb - d);
    }
    q(X + 0.11 - COF.bw, X, za, zb, [E, E, E, E]);
  }
  // the slab between two floors. Top: marble, cut out exactly where the carpet lies (so it sits flush and never flickers).
  T.slab = (o, s, t) => {
    const S = soup(), X = s[0] / 2, y = s[1] / 2, z0 = -s[2] / 2, z1 = s[2] / 2 - 0.3, U = [0, 1, 0], Dn = [0, -1, 0], holes = [];
    const zc = -(t.g.walkway / 2) + 0.15;   // the slab's centre, measured from the railing plane
    if (!o.rot.some(v => v) && Math.abs(o.pos[1] + y) < 1e-3) t.objects.forEach(q => { // carpet lying on this slab
      if (q.anchor !== 'rail' || q.fit !== 'seg' || q.rot.some(v => v) || q.scale.some(v => v !== 1)) return; const c = q.pos[2] - zc;
      if (q.type === 'runner' && Math.abs(q.pos[1] - q.size[1] / 2) < 0.004) holes.push([c - q.size[2] / 2, c + q.size[2] / 2]);
    });
    holes.sort((a, b) => a[0] - b[0]); let z = z0; const strip = (a, b) => { if (b - a > 1e-4) quad(S, [[-X, y, b], [X, y, b], [X, y, a], [-X, y, a]], [U, U, U, U]); };
    holes.forEach(([a, b]) => { a = Math.max(a, z0); b = Math.min(b, z1); if (b > z) { strip(z, a); z = Math.max(z, b); } }); strip(z, z1);
    ceiling(S, X, -y, z0, z1, zc, t);                                                                                        // the ceiling below
    [[z0, -1], [z1, 1]].forEach(([q, d]) => { const n = [0, 0, d]; quad(S, d > 0 ? [[-X, -y, q], [X, -y, q], [X, y, q], [-X, y, q]] : [[X, -y, q], [-X, -y, q], [-X, y, q], [X, y, q]], [n, n, n, n]); });
    guard(S, 0, 0, s[2] / 2);                                                                                                // the walkable box reaches 0.3 m past the railing, as before
    return [{ geo: geoOf(S) }];
  };
  // the carpet (type name kept for saved layouts): 12 mm thick with soft edges; its finish is laid in metres
  T.runner = (o, s) => {
    const S = soup(), X = s[0] / 2, h = s[1] / 2, w = s[2] / 2, sg = outline([[w, -h], [w, h - 0.004], [w - 0.007, h], [-w + 0.007, h], [-w, h - 0.004], [-w, -h]], { shade: 0 });
    for (const q of sg) { const na = [0, q.na[1], q.na[0]], nb = [0, q.nb[1], q.nb[0]], ua = q.a[0] / s[2] + 0.5, ub = q.b[0] / s[2] + 0.5, v = X / 3.1; quad(S, [[-X, q.a[1], q.a[0]], [X, q.a[1], q.a[0]], [X, q.b[1], q.b[0]], [-X, q.b[1], q.b[0]]], [na, na, nb, nb], null, [[-v, ua], [v, ua], [v, ub], [-v, ub]]); }
    return [{ geo: geoOf(S) }];
  };
  // =====================================================================  ceiling
  // the edge beam over the railing: flat soffit with a trough for the light strip, and a small cornice into the ceiling
  T.soffit = (o, s) => {
    const S = soup(), X = s[0] / 2, f = p => fitTo(shift(p, -0.41, 3.94), s, 0.90, 0.12);
    const p = [[-0.86, 4.0], [-0.857, 3.990]].concat(arc(-0.862, 3.945, 0.036, 0.040, 78, 14, 4), [[-0.822, 3.950], [-0.816, 3.948], [-0.816, 3.936], [-0.80, 3.934], [-0.80, 3.88], [-0.70, 3.88], [-0.694, 3.886], [-0.670, 3.886], [-0.664, 3.88], [-0.585, 3.88], [-0.585, 3.918], [-0.415, 3.918], [-0.415, 3.88], [-0.336, 3.88], [-0.330, 3.886], [-0.306, 3.886], [-0.30, 3.88], [0.04, 3.88], [0.04, 4.0]]);
    sweepX(S, f(p), -X, X, { reach: 0.06, soft: 0.005, walls: [f([[-1.2, 4.0], [-0.86, 4.0]]).flat()] });
    return [{ geo: geoOf(S) }];
  };
  // a line of light in a slim steel channel. Size: length, height, width of the glowing face. params: frame = steel on each side, from / to = part of the segment it covers
  T.lightline = (o, s) => {
    const L = soup(), B = soup(), q = o.params, g = s[2] / 2, W = g + (q.frame || 0.035), h = s[1] / 2, e = W - 0.022, x0 = -s[0] / 2 + (q.from || 0), x1 = q.to ? -s[0] / 2 + q.to : s[0] / 2, m = Math.min(0.0055, h * 0.6);
    sweepX(L, [[-g, 0.004], [-g * 0.7, 0.004 - m], [-g * 0.25, 0.004 - m * 1.7], [g * 0.25, 0.004 - m * 1.7], [g * 0.7, 0.004 - m], [g, 0.004]], x0, x1, { shade: 0 });
    const c = [[-W, -h + 0.004], [-W + 0.002, -h], [-e - 0.002, -h], [-e, -h + 0.002], [-e, 0.006], [-g + 0.004, 0.006]];
    sweepX(B, c, x0, x1, { shade: 0 }); sweepX(B, mir(c), x0, x1, { shade: 0 });
    return [{ geo: geoOf(L) }, Object.assign({ geo: geoOf(B) }, STEEL)];
  };
  // beams across the walkway, in line with the posts, from the edge beam to the shelf cornice
  T.beams = (o, s) => {
    const S = soup(), w = s[1] / 0.105, y0 = -s[1] / 2;
    const half = [[-0.075, 0.009], [-0.082, 0.009], [-0.088, 0], [-0.112, 0], [-0.12, 0.008], [-0.12, 0.050], [-0.136, 0.052], [-0.136, 0.064]].concat(arc(-0.182, 0.063, 0.040, 0.034, 6, 78, 4).map(p => [p[0], p[1]]), [[-0.180, 0.105]]).map(p => [p[0], y0 + p[1] * w]);
    const left = half.slice().reverse(), right = half.map(p => [-p[0], p[1]]);
    sweepX(S, left.concat(right), -s[2] / 2, s[2] / 2, { reach: 0.05, walls: [[-0.5, s[1] / 2, -0.18, s[1] / 2], [0.18, s[1] / 2, 0.5, s[1] / 2]] });
    const dx = 3.2, n = Math.max(1, Math.floor((s[0] - 0.12) / dx) + 1), out = [{ geo: rotY(geoOf(S)), repeat: { x0: 0.12 - s[0] / 2, dx, n, reach: ALL } }];
    if (Math.abs(o.pos[2] + 1.925) < 1e-3 && Math.abs(s[2] - 2.27) < 1e-3) { // the framed field between two beams
      const R = soup(), yc = s[1] / 2, w2 = COF.fw, hw = 1.6 - COF.bw - COF.fr, hd = (COF.za - COF.zb) / 2 - COF.fr, pr = [[-w2, 0], [-w2, -0.006], [-w2 + 0.012, -0.010], [-w2 + 0.016, -0.018], [-w2 + 0.024, -0.024], [-0.022, -0.024], [-0.016, -0.017], [-0.010, -0.015], [-0.003, -0.008], [0, 0]].map(p => [p[0], yc + p[1]]);
      stack(R, hw, hd, pr, { reach: 0.05, shade: 0.9, lean: 1, walls: [[-w2 - 0.3, yc, -w2, yc], [0, yc, 0.3, yc]] });
      out.push({ geo: geoOf(R).translate(0, 0, (COF.za + COF.zb) / 2 - o.pos[2]), repeat: { x0: 0.12 + dx / 2 - s[0] / 2, dx, n, reach: ALL } });
    }
    return out;
  };

  // =====================================================================  wall side
  // cornice along the whole wall with a hidden light trough. Outline: 0 = wall face, y from the floor
  const CORN = () => [[0.500, 3.772], [0.500, 3.734], [0.506, 3.728], [0.522, 3.728], [0.528, 3.734], [0.528, 3.800], [0.566, 3.806], [0.572, 3.812], [0.572, 3.930], [0.606, 3.936], [0.612, 3.942], [0.612, 4.0]];
  // over the shelves: a low architrave stands on the top shelf
  T.cornice = (o, s) => {
    const S = soup(), X = s[0] / 2, f = p => fitTo(shift(p, 0.45, 3.862), s, 0.34, 0.276), p = [[0.383, 3.724], [0.383, 3.772]].concat(CORN());
    sweepX(S, f(p), -X, X, { reach: 0.06, soft: 0.003, walls: [f([[0.3, 3.724], [0.383, 3.724]]).flat(), f([[0.612, 4.0], [0.9, 4.0]]).flat()] });
    const c = f([[0.10, 3.724]].concat(p, [[0.10, 4.0]])); capX(S, c, -X, -1); capX(S, c, X, 1);
    return [{ geo: geoOf(S) }];
  };
  // over the rest area the same cornice reaches back to the wall, with a small moulding in the corner
  T.crown = (o, s) => {
    const S = soup(), X = s[0] / 2, f = p => fitTo(shift(p, 0.306, 3.846), s, 0.612, 0.308);
    const p = [[0, 3.692], [0.010, 3.692], [0.010, 3.704], [0.016, 3.706]].concat(arc(0.052, 3.708, 0.034, 0.052, 176, 98, 5), [[0.049, 3.764], [0.056, 3.764], [0.056, 3.772], [0.300, 3.772], [0.306, 3.778], [0.330, 3.778], [0.336, 3.772]], CORN());
    sweepX(S, f(p), -X, X, { reach: 0.09, shade: 0.85, soft: 0.003, walls: [f([[0, 3.3], [0, 3.692]]).flat(), f([[0.612, 4], [0.9, 4]]).flat()] });
    return [{ geo: geoOf(S) }];
  };
  // fluted pilaster: Attic base, shaft, moulded capital. Part 1 is the plain core (the collision box), part 2 the dressed stone
  T.pilaster = (o, s) => {
    const C = soup(), S = soup(), w = s[0] / 2, y0 = -s[1] / 2, zb = s[2] / 2, k = s[1] / 4.0, fr = zb + 0.05, hw = w - 0.026, Y = p => p.map(q => [q[0], y0 + q[1] * k]);
    stack(C, w - 0.03, s[2] / 2, [[0, y0], [0, s[1] / 2]], { shade: 0, sides: 'rl' }); guard(C, -w, y0, -zb); guard(C, w, s[1] / 2, zb);
    // the dressing is a pier whose front stands at `fr`; its middle lies in the wall
    const dep = fr, at = (pts, opt) => stack(S, hw, dep, Y(pts), Object.assign({ ch: 0.005, sides: 'rfl', reach: 0.07 }, opt || {}));
    at([[0.026, 0], [0.026, 0.092], [0.021, 0.098]].concat(arc(0.010, 0.118, 0.016, 0.019, -80, 80, 5), [[0.009, 0.140], [0.009, 0.146]], ogee([0.008, 0.147], [0.002, 0.166], 2, 1), [[0.006, 0.170], [0.006, 0.174]], arc(0.004, 0.186, 0.010, 0.011, -75, 85, 4), [[0.003, 0.200], [0.003, 0.208], [0, 0.230]]), { walls: [[0.026, y0, 1, y0]] });
    at([[0, 3.440], [0.003, 3.452], [0.003, 3.460]].concat(arc(0.004, 3.470, 0.008, 0.008, -80, 80, 4), [[0.002, 3.480], [0.001, 3.484], [0.001, 3.556], [0.005, 3.560], [0.005, 3.568]], ogee([0.006, 3.570], [0.020, 3.616], 5, 1), [[0.026, 3.620], [0.026, 3.664], [0.022, 3.670], [0.022, 3.724]]));
    // shaft with flutes
    const ya = y0 + 0.230 * k, yb = y0 + 3.440 * k, n = Math.max(1, Math.min(5, Math.round(hw / 0.03))), mar = hw * 0.16, pit = (2 * hw - 2 * mar) / n, fw = pit * 0.76, f0 = ya + 0.075, f1 = yb - 0.075, z = dep, F = [0, 0, 1], X0 = -hw + 0.005, X1 = hw - 0.005;
    const face = (a, b, c, d, aa) => quad(S, [[a, c, z], [b, c, z], [b, d, z], [a, d, z]], [F, F, F, F], aa); face(X0, X1, ya, f0); face(X0, X1, f1, yb);
    let x = X0; for (let i = 0; i < n; i++) {
      const c = -hw + mar + (i + 0.5) * pit, a = c - fw / 2, b = c + fw / 2; face(x, a, f0, f1); x = b; const m = 5, dp = fw * 0.46, q = [];
      for (let j = 0; j <= m; j++) { const t = PI * j / m; q.push([c - Math.cos(t) * fw / 2, z - Math.sin(t) * dp, Math.cos(t) * dp, Math.sin(t) * fw / 2]); }
      for (let j = 0; j < m; j++) { const p = q[j], r = q[j + 1], nn = v => { const l = Math.hypot(v[2], v[3]); return [v[2] / l, 0, v[3] / l]; }, ao = v => 1 - 0.62 * (z - v[1]) / dp; quad(S, [[p[0], f0, p[1]], [r[0], f0, r[1]], [r[0], f1, r[1]], [p[0], f1, p[1]]], [nn(p), nn(r), nn(r), nn(p)], [ao(p), ao(r), ao(r), ao(p)]); }
      for (let j = 1; j < m; j++) { const p = q[0], r = q[j], u = q[j + 1]; [[f0, 1], [f1, -1]].forEach(([y, d]) => { (d > 0 ? [p, u, r] : [p, r, u]).forEach(v => vtx(S, [v[0], y, v[1]], [0, d, 0], 0.7)); }); }
    }
    face(x, X1, f0, f1); stack(S, hw, dep, [[0, ya], [0, yb]], { ch: 0.005, shade: 0, sides: 'rfl', skip: q => q === 'f' });
    return [{ geo: geoOf(C) }, { geo: geoOf(S), collide: false }];
  };
  // shelf numbers, as the game counts them (1 = top shelf): small plain white enamel plates with a thin dark number
  const LAB = 12; GEO.faces = { sizes: { labels: [128, 1024] }, labels(g, w, h) {
    const rh = h / LAB; g.fillStyle = '#f3f3f1'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#26282a'; g.font = '400 ' + Math.round(rh * 0.74) + 'px Arial, sans-serif';
    for (let i = 0; i < LAB - 1; i++) g.fillText(String(i + 1), w / 2, (i + 0.54) * rh); g.textBaseline = 'alphabetic';
  } };
  // the plates on the shelf edges, four to a bay
  function labels(L, H, n, pitch, f, bay) {
    const B = soup(), C = soup(), hw = 0.023, hh = 0.0142, F = [0, 0, 1], z = f + 0.0035;
    for (let k = 0; k < n; k++) {
      const y = -H / 2 + k * pitch, R = (a, b, q) => [[-a, y - b, q], [a, y - b, q], [a, y + b, q], [-a, y + b, q]], i = R(hw, hh, z), e = R(hw + 0.0015, hh + 0.0015, f - 0.002);
      for (let j = 0; j < 4; j++) { const m = (j + 1) % 4, nn = [[0, -0.9, 0.43], [0.9, 0, 0.43], [0, 0.9, 0.43], [-0.9, 0, 0.43]][j]; quad(B, [e[j], e[m], i[m], i[j]], [nn, nn, F, F]); }
      const r = Math.min(LAB - 1, n - k - 1), v0 = 1 - (r + 1) / LAB, v1 = 1 - r / LAB; quad(C, i, [F, F, F, F], null, [[0, v0], [1, v0], [1, v1], [0, v1]]);
    }
    const dx = bay / 4, r = { x0: -L / 2 + dx / 2, dx, n: Math.round(L / dx), skip: [0, Math.round(L / dx) - 1], max: 12 };
    return [{ geo: geoOf(B), finish: 'porcelain', color: '#f3f3f1', rough: 0.2, metal: 0, collide: false, repeat: r }, { geo: geoOf(C), finish: 'labels', color: '#ffffff', rough: 0.25, collide: false, repeat: r }];
  }
  // book shelves. The books plane is fixed (position, uv and count are part of the address maths); the case around it is not.
  T.shelves = (o, s, t) => {
    const L = s[0], D = s[2], n = t.g.layout.shelves, per = t.g.layout.perShelf, pitch = o.params.pitch || 0.457, H = n * pitch, f = D / 2, X0 = -L / 2, X1 = L / 2;   // boards from the first book to the last; the pilasters end the case
    const books = GEO.uvScale(new THREE.PlaneGeometry(L, H), per / 80, n); books.translate(0, 0, f - 0.07);
    const S = soup(), h = 0.0175;
    // boards: rounded nosing with a shallow seat for the label strip; only what shows in front of the books
    const nose = [[-f, -h], [f - 0.074, -h], [f - 0.068, -h], [f - 0.042, -h], [f - 0.007, -h]].concat(arc(f - 0.007, -h + 0.006, 0.007, 0.006, -90, 0, 3).slice(1), [[f - 0.0015, -0.0075], [f - 0.0015, 0.0075]], arc(f - 0.007, h - 0.006, 0.007, 0.006, 0, 90, 3), [[f - 0.042, h], [f - 0.068, h], [f - 0.074, h], [-f, h]]);
    for (let k = 0; k <= n; k++) { const y = -H / 2 + k * pitch; sweepX(S, nose.map(p => [p[0], p[1] + y]), X0, X1, { shade: 0.7, reach: 0.07, walls: [[f - 0.07, y - pitch, f - 0.07, y + pitch]] }); }
    [[-1, -1], [1, 1]].forEach(([a, b]) => guard(S, a * (L / 2 + 0.025), b * (H / 2 + 0.02), b * D / 2));   // same collision box as the plain case
    // plinth under the lowest board
    const P = soup(), yb = -H / 2 - (s[1] === H ? 0.05 : 0.05); sweepX(P, [[f + 0.018, yb], [f + 0.018, yb + 0.012], [f + 0.012, yb + 0.018], [f + 0.004, yb + 0.022], [f + 0.002, yb + 0.0325], [f - 0.04, yb + 0.0325]], X0, X1, { shade: 0.6, reach: 0.05, walls: [[f + 0.018, yb, 1, yb]] });
    // the slim uprights every 80 books (the ends of the case are the pilasters on the piers: nothing stands in front of a book)
    const up = (w, y0, y1) => { // seen from above: [z, x], from the left side round the front to the right side
      const q = soup(), sg = outline([[-f, -w], [f - 0.07, -w], [f - 0.068, -w], [f + 0.004, -w], [f + 0.010, -w * 0.72], [f + 0.010, w * 0.72], [f + 0.004, w], [f - 0.068, w], [f - 0.07, w], [-f, w]], { shade: 0 }), ao = v => (v[0] < f - 0.05 ? 0.55 : 1);
      for (const g of sg) { const na = [g.na[1], 0, g.na[0]], nb = [g.nb[1], 0, g.nb[0]]; quad(q, [[g.a[1], y0, g.a[0]], [g.b[1], y0, g.b[0]], [g.b[1], y1, g.b[0]], [g.a[1], y1, g.a[0]]], [na, nb, nb, na], [ao(g.a), ao(g.b), ao(g.b), ao(g.a)]); }
      return geoOf(q);
    };
    const ya = -H / 2 - 0.0175, yc = H / 2 + 0.0175, bay = 80 * L / per, nb = Math.max(1, Math.round(L / bay) - 1);
    return [{ geo: books, finish: 'books', books: true }, { geo: geoOf(S), finish: 'marble' }, { geo: geoOf(P), finish: 'marble', collide: false },
      { geo: up(0.013, ya, yc), finish: 'marble', collide: false, repeat: { x0: -L / 2 + bay, dx: bay, n: nb, thin: 0.08 } }].concat(labels(L, H, n, pitch, f, bay));
  };
})();
