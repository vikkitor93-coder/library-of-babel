/* Rest-area architecture and furniture (doorways, clock, plaque, kiosk, fountains, beds, bathroom, stairwell).
   Register types on GEO.types; see geo.js for the part format. Local frame of every type: x right, y up, +z towards the
   person looking at it. No DOM here (the light baker runs this file in node). Big flat faces are not split here:
   BAKE.refine does that for the baked light. */
(function () {
  'use strict';
  const T = GEO.types, merge = GEO.merge, PI = Math.PI, TAU = PI * 2;
  const lerp = (a, b, u) => a + (b - a) * u, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };

  const rng = k => () => { k = (k + 0x6d2b79f5) | 0; let t = Math.imul(k ^ k >>> 15, 1 | k); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };   // small repeatable random numbers

  // ---------- parts ----------
  const OFF = { emissive: '#000000', emi: 0, opacity: 1, collide: false };
  const P = (geo, finish, color, more) => Object.assign({ geo: Array.isArray(geo) ? merge(geo) : geo, finish, color: color || '#ffffff' }, OFF, more);
  const brass = (geo, more) => P(geo, 'brass', '#ffffff', Object.assign({ rough: 0.3, metal: 1 }, more));
  const steel = (geo, more) => P(geo, 'steel', '#ffffff', Object.assign({ rough: 0.36, metal: 1 }, more));   // plain satin fittings
  const paint = (geo, color, more) => P(geo, 'paint', color, Object.assign({ rough: 0.4, metal: 0 }, more));
  const marble = (geo, more) => P(geo, 'marble', '#ffffff', Object.assign({ rough: 0.24, metal: 0 }, more));
  const plaster = (geo, more) => P(geo, 'plaster', '#e8e8e5', Object.assign({ rough: 0.92, metal: 0 }, more));
  const china = (geo, more) => P(geo, 'porcelain', (more && more.color) || '#f6f4ee', Object.assign({ rough: 0.12, metal: 0 }, more));
  const linen = (geo, color, more) => P(geo, 'linen', color || '#f3eee3', Object.assign({ rough: 0.95, metal: 0 }, more));

  // ---------- helpers ----------
  // a sheet of points rows[r][c] = [x, y, z] as triangles with smooth normals. A repeated row or column makes a sharp edge.
  // opt: closed (columns wrap round), dir [x,y,z] = the way it should look, out [x,y,z] = a point it should look away from, flip, ao(r, c)
  function grid(rows, opt) {
    opt = opt || {}; const R = rows.length, C = rows[0].length, n = opt.closed ? C : C - 1, N = new Float64Array(R * C * 3), F = []; let sum = 0;
    const cross = (a, b, c) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
    const add = (i, q) => { N[i * 3] += q[0]; N[i * 3 + 1] += q[1]; N[i * 3 + 2] += q[2]; };
    const look = (q, p) => { if (opt.dir) sum += q[0] * opt.dir[0] + q[1] * opt.dir[1] + q[2] * opt.dir[2]; else if (opt.out) sum += q[0] * (p[0] - opt.out[0]) + q[1] * (p[1] - opt.out[1]) + q[2] * (p[2] - opt.out[2]); };
    for (let r = 0; r < R - 1; r++) for (let c = 0; c < n; c++) {
      const c1 = (c + 1) % C, ia = r * C + c, ib = r * C + c1, id = ia + C, ie = ib + C, a = rows[r][c], b = rows[r][c1], d = rows[r + 1][c], e = rows[r + 1][c1];
      const q1 = cross(a, b, e), q2 = cross(a, e, d), l1 = Math.hypot(q1[0], q1[1], q1[2]), l2 = Math.hypot(q2[0], q2[1], q2[2]);
      if (l1 > 1e-10) { add(ia, q1); add(ib, q1); add(ie, q1); F.push([ia, ib, ie]); look(q1, a); }
      if (l2 > 1e-10) { add(ia, q2); add(ie, q2); add(id, q2); F.push([ia, ie, id]); look(q2, a); }
    }
    for (let r = 0; r < R; r++) { // a row that is one single point (a pole) gets one normal
      const p = rows[r][0]; if (!rows[r].every(q => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + Math.abs(q[2] - p[2]) < 1e-7)) continue;
      let x = 0, y = 0, z = 0; for (let c = 0; c < C; c++) { const i = (r * C + c) * 3; x += N[i]; y += N[i + 1]; z += N[i + 2]; } for (let c = 0; c < C; c++) { const i = (r * C + c) * 3; N[i] = x; N[i + 1] = y; N[i + 2] = z; }
    }
    const flip = opt.dir || opt.out ? sum < 0 : !!opt.flip, sg = flip ? -1 : 1, m = F.length * 3, pos = new Float32Array(m * 3), nor = new Float32Array(m * 3), uv = new Float32Array(m * 2), ao = opt.ao ? new Float32Array(m) : null; let o = 0;
    for (const f of F) for (let k = 0; k < 3; k++) {
      const i = f[flip ? 2 - k : k], r = Math.floor(i / C), c = i % C, p = rows[r][c], l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1;
      pos.set(p, o * 3); nor[o * 3] = sg * N[i * 3] / l; nor[o * 3 + 1] = sg * N[i * 3 + 1] / l; nor[o * 3 + 2] = sg * N[i * 3 + 2] / l; uv[o * 2] = c / (C - 1); uv[o * 2 + 1] = r / (R - 1); if (ao) ao[o] = opt.ao(r, c); o++;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (ao) g.setAttribute('ao', new THREE.BufferAttribute(ao, 1)); return g;
  }
  // which points of a line to repeat so grid() makes a sharp edge there: a list of indices (points where it turns by more than `deg`)
  function creases(p, deg, closed) {
    const o = [], n = p.length, lim = Math.cos((deg == null ? 38 : deg) * PI / 180), dir = (a, b) => { const d = a.map((v, i) => b[i] - v), l = Math.hypot(...d) || 1; return d.map(v => v / l); };
    for (let i = 0; i < n; i++) { o.push(i); const a = i ? p[i - 1] : closed ? p[n - 1] : null, b = i < n - 1 ? p[i + 1] : closed ? p[0] : null; if (a && b) { const u = dir(a, p[i]), v = dir(p[i], b); if (u.reduce((s, q, k) => s + q * v[k], 0) < lim) o.push(i); } }
    return o;
  }
  const sharp = (p, deg, closed) => creases(p, deg, closed).map(i => p[i]);
  // a turned shape round the y axis: profile [[radius, y], ...]; walk it with the outside on your right (up the outside, down the inside)
  function turn(prof, seg, opt) {
    opt = opt || {}; const rows = sharp(prof, opt.deg).map(([r, y]) => { const q = []; for (let i = 0; i < seg; i++) { const a = i / seg * TAU + (opt.a0 || 0); q.push([r * Math.cos(a) * (opt.sx || 1), y, r * Math.sin(a) * (opt.sz || 1)]); } return q; });
    return grid(rows, { closed: true, flip: true, ao: opt.ao });
  }
  // rounds the corners of a line of 3D points
  function bend(p, rad, n) {
    const o = [p[0]]; n = n || 4;
    for (let i = 1; i < p.length - 1; i++) {
      const a = p[i - 1], b = p[i], c = p[i + 1], la = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), lc = Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]), r = Math.min(rad, la * 0.49, lc * 0.49);
      const s = b.map((v, k) => v + (a[k] - v) * r / la), e = b.map((v, k) => v + (c[k] - v) * r / lc);
      for (let j = 0; j <= n; j++) { const u = j / n; o.push(b.map((v, k) => (1 - u) * (1 - u) * s[k] + 2 * u * (1 - u) * v + u * u * e[k])); }
    }
    o.push(p[p.length - 1]); return o;
  }
  // a round bar along a line of points; r = radius or f(0..1); opt.cap: 0 open, 1 flat ends, 2 round ends; opt.closed = a ring; opt.flat = [k across, k up] squashes it
  function tube(path, r, sides, opt) {
    opt = opt || {}; const n = path.length, V = a => new THREE.Vector3(a[0], a[1], a[2]), rad = i => (typeof r === 'function' ? r(i / (n - 1)) : r), rows = [], tan = [];
    for (let i = 0; i < n; i++) { const a = V(path[opt.closed ? (i + n - 1) % n : Math.max(0, i - 1)]), b = V(path[opt.closed ? (i + 1) % n : Math.min(n - 1, i + 1)]); tan.push(b.sub(a).normalize()); }
    let N = opt.up ? V(opt.up) : Math.abs(tan[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0); const fl = opt.flat || [1, 1];
    const ring = (i, k, off) => { const t = tan[i], B = new THREE.Vector3().crossVectors(t, N), q = [], p = path[i], R = rad(i) * k; for (let j = 0; j < sides; j++) { const a = j / sides * TAU, c = Math.cos(a) * R * fl[1], s = Math.sin(a) * R * fl[0]; q.push([p[0] + N.x * c + B.x * s + t.x * off, p[1] + N.y * c + B.y * s + t.y * off, p[2] + N.z * c + B.z * s + t.z * off]); } return q; };
    for (let i = 0; i < n; i++) {
      N = N.clone().addScaledVector(tan[i], -N.dot(tan[i])).normalize();
      if (i === 0 && opt.cap && !opt.closed) { rows.push(ring(0, 0, opt.cap === 2 ? -rad(0) : 0)); rows.push(opt.cap === 2 ? ring(0, 0.7, -rad(0) * 0.7) : ring(0, 1, 0)); }
      rows.push(ring(i, 1, 0));
      if (i === n - 1 && opt.cap && !opt.closed) { rows.push(opt.cap === 2 ? ring(i, 0.7, rad(i) * 0.7) : ring(i, 1, 0)); rows.push(ring(i, 0, opt.cap === 2 ? rad(i) : 0)); }
    }
    if (opt.closed) rows.push(rows[0]);
    return grid(rows, { closed: true });
  }
  const rod = (a, b, r, sides, cap) => tube([a, b], r, sides || 8, { cap: cap == null ? 1 : cap });
  // a moulding: profile [[a, b], ...] (a = distance outwards from the path, b = height off the wall) along a 2D path in the x-y plane.
  // Walk the path with the outside on your right (counter-clockwise round an opening).
  function mould(path, prof, opt) {
    opt = opt || {}; const n = path.length, cl = opt.closed, z = opt.z || 0, pr = sharp(prof, opt.deg), rows = [];
    const d = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    for (let i = 0; i < (cl ? n + 1 : n); i++) {
      const k = i % n, u = cl || k > 0 ? d(path[(k + n - 1) % n], path[k]) : null, v = cl || k < n - 1 ? d(path[k], path[(k + 1) % n]) : null, a = u || v, b = v || u;
      const n1 = [a[1], -a[0]], n2 = [b[1], -b[0]], c = 1 + n1[0] * n2[0] + n1[1] * n2[1], m = [(n1[0] + n2[0]) / c, (n1[1] + n2[1]) / c];
      const row = pr.map(q => [path[k][0] + m[0] * q[0], path[k][1] + m[1] * q[0], z + q[1]]); rows.push(row);
      if (c < 1.9 && u && v && (!cl || (i > 0 && i < n))) rows.push(row);
    }
    return grid(rows, { dir: opt.dir || [0, 0, 1] });
  }
  const rectPath = (w, h, x, y) => { x = x || 0; y = y || 0; return [[x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2], [x - w / 2, y - h / 2]]; };
  // a profile [[z, y], ...] run straight along x from x0 to x1
  const run = (prof, x0, x1, deg, dir) => { const p = sharp(prof, deg); return grid([p.map(q => [x0, q[1], q[0]]), p.map(q => [x1, q[1], q[0]])], { dir: dir || [0, 0, 1] }); };
  // a flat rectangle: corner o, edges u and v (looks along u x v), split in nu x nv
  function flat(o, u, v, nu, nv, ao) { const rows = []; nu = nu || 1; nv = nv || 1; for (let j = 0; j <= nv; j++) { const q = []; for (let i = 0; i <= nu; i++) q.push([0, 1, 2].map(k => o[k] + u[k] * i / nu + v[k] * j / nv)); rows.push(q); } return grid(rows, { ao }); }
  // triangles from flat lists, with normals
  function raw(pos, nor) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); return g; }
  // box with small bevelled edges; the normals run round the bevel, so edges catch the light. skip: letters of hidden faces (b bottom, t top, l, r, f front, k back)
  function cbox(w, h, d, b, x, y, z, skip) {
    x = x || 0; y = y || 0; z = z || 0; skip = skip || ''; const H = [w / 2, h / 2, d / 2], pos = [], nor = [], NAME = [['l', 'r'], ['b', 't'], ['k', 'f']], hid = (ax, s) => skip.includes(NAME[ax][s > 0 ? 1 : 0]);
    const pt = (ax, s) => { const p = s.map((v, i) => v * (i === ax || hid(i, v) ? H[i] : H[i] - b)); return [p[0] + x, p[1] + y, p[2] + z]; }, nm = (ax, s) => { const n = [0, 0, 0]; n[ax] = s; return n; };
    const tri = (a, b2, c, na, nb, nc) => { const ux = b2[0] - a[0], uy = b2[1] - a[1], uz = b2[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], m = [na[0] + nb[0] + nc[0], na[1] + nb[1] + nc[1], na[2] + nb[2] + nc[2]], f = (uy * vz - uz * vy) * m[0] + (uz * vx - ux * vz) * m[1] + (ux * vy - uy * vx) * m[2]; if (f >= 0) { pos.push(...a, ...b2, ...c); nor.push(...na, ...nb, ...nc); } else { pos.push(...a, ...c, ...b2); nor.push(...na, ...nc, ...nb); } };
    const quad = (a, b2, c, e, na, nb, nc, ne) => { tri(a, b2, c, na, nb, nc); tri(a, c, e, na, nc, ne); };
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) { if (hid(ax, s)) continue; const u = (ax + 1) % 3, v = (ax + 2) % 3, q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, c]) => { const t = [0, 0, 0]; t[ax] = s; t[u] = a; t[v] = c; return pt(ax, t); }), n = nm(ax, s); quad(q[0], q[1], q[2], q[3], n, n, n, n); }
    for (let ax = 0; ax < 3; ax++) { const u = (ax + 1) % 3, v = (ax + 2) % 3; for (const su of [-1, 1]) for (const sv of [-1, 1]) { if (hid(u, su) || hid(v, sv)) continue; const S = k => { const t = [0, 0, 0]; t[ax] = k; t[u] = su; t[v] = sv; return t; }; quad(pt(u, S(-1)), pt(u, S(1)), pt(v, S(1)), pt(v, S(-1)), nm(u, su), nm(u, su), nm(v, sv), nm(v, sv)); } }
    for (const a of [-1, 1]) for (const c of [-1, 1]) for (const e of [-1, 1]) { if (hid(0, a) || hid(1, c) || hid(2, e)) continue; const S = [a, c, e]; tri(pt(0, S), pt(1, S), pt(2, S), nm(0, a), nm(1, c), nm(2, e)); }
    return raw(pos, nor);
  }
  // outlines in the x-z plane: rounded rectangle, and a rounder or squarer oval (p = 2 oval ... 5 boxy)
  const rrect = (w, d, r, n) => { const o = [], c = [[w / 2 - r, d / 2 - r, 0], [-w / 2 + r, d / 2 - r, 1], [-w / 2 + r, -d / 2 + r, 2], [w / 2 - r, -d / 2 + r, 3]]; c.forEach(([x, z, k]) => { for (let i = 0; i <= n; i++) { const a = (k + i / n) * PI / 2; o.push([x + Math.cos(a) * r, z + Math.sin(a) * r]); } }); return o; };
  const oval = (a, b, p, n, cx, cz) => { const o = []; for (let i = 0; i < n; i++) { const t = i / n * TAU, c = Math.cos(t), s = Math.sin(t); o.push([(cx || 0) + a * Math.sign(c) * Math.pow(Math.abs(c), 2 / p), (cz || 0) + b * Math.sign(s) * Math.pow(Math.abs(s), 2 / p)]); } return o; };
  // rings of outline points stacked in y: [[y, outline], ...], bottom to top on the outside, then down on the inside
  const loft = (rings, opt) => grid(rings.map(([y, o]) => o.map(q => [q[0], y, q[1]])), Object.assign({ closed: true, flip: true }, opt));
  const shade = (g, k) => { g.setAttribute('ao', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(k), 1)); return g; };   // the same material, darker
  const mv = (g, x, y, z) => { g.translate(x || 0, y || 0, z || 0); return g; };
  const ball = (r, x, y, z, n, k) => { const pr = [], m = k || 5; for (let i = 0; i <= m; i++) { const a = -PI / 2 + i / m * PI; pr.push([Math.max(0, r * Math.cos(a)), r * Math.sin(a)]); } return mv(turn(pr, n || 8, { deg: 80 }), x, y, z); };
  // a turned piece whose axis points out of the wall (+z), base at z
  const rose = (prof, n, x, y, z) => mv(turn(prof, n, { deg: 34 }).rotateX(PI / 2), x, y, z);
  // a flat polygon in 2D, put in space by map([u, v]) -> [x, y, z], looking along n
  function poly(pts, map, n) {
    const F = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), []), pos = [], nor = [];
    F.forEach(f => { const q = f.map(i => map(pts[i])), a = q[0], b = q[1], c = q[2], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], s = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2]; (s >= 0 ? [a, b, c] : [a, c, b]).forEach(p => { pos.push(...p); nor.push(...n); }); });
    return raw(pos, nor);
  }
  // a flat outline (x-y, counter-clockwise) made solid from z0 to z1 with a bevel b round its front
  function prism(pts, z0, z1, b) {
    const n = pts.length, ins = pts.map((p, i) => { const a = pts[(i + n - 1) % n], c = pts[(i + 1) % n], l1 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, l2 = Math.hypot(c[0] - p[0], c[1] - p[1]) || 1, n1 = [-(p[1] - a[1]) / l1, (p[0] - a[0]) / l1], n2 = [-(c[1] - p[1]) / l2, (c[0] - p[0]) / l2], k = b / (1 + n1[0] * n2[0] + n1[1] * n2[1]); return [p[0] + (n1[0] + n2[0]) * k, p[1] + (n1[1] + n2[1]) * k]; });
    const ix = creases(pts, 32, true), row = (o, z) => ix.map(i => [o[i][0], o[i][1], z]), A = row(pts, z1 - b), c = pts.reduce((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n], [0, 0]);
    return merge([grid([row(pts, z0), A, A, row(ins, z1)], { closed: true, out: [c[0], c[1], z0] }), poly(ins, p => [p[0], p[1], z1], [0, 0, 1])]);
  }
  // a printed face: a plane with its own 0..1 picture coordinates
  const face = (w, h, x, y, z) => { const g = new THREE.PlaneGeometry(w, h); g.translate(x || 0, y || 0, z || 0); return g; };
  // shapes are asked for many times (drawing, collision, far view): build each once per size and parameters, then hand out copies
  function def(name, fn) {
    const memo = new Map();
    T[name] = (o, s, t) => {
      const k = JSON.stringify([s, o.params]); let p = memo.get(k);
      if (!p) { if (memo.size > 40) memo.clear(); p = fn(o, s, t).filter(Boolean); memo.set(k, p); }
      return p.map(q => Object.assign({}, q, { geo: q.geo.clone() }));
    };
  }

  // =====================================================================
  // walls
  // =====================================================================
  const SKIRT = [[0.026, 0], [0.026, 0.1], [0.022, 0.113], [0.014, 0.122], [0.011, 0.135], [0, 0.137]];
  const DADOCAP = [[0.01, -0.062], [0.017, -0.06], [0.021, -0.04], [0.036, -0.025], [0.036, -0.005], [0.03, 0], [0, 0.002]];
  const CROWN = [[0, -0.115], [0.013, -0.113], [0.015, -0.092], [0.034, -0.058], [0.072, -0.034], [0.074, -0.018], [0.087, -0.016], [0.09, 0]];
  // the visible side of a room wall: plaster over a marble dado with cap and dark skirting, a small cornice; or glazed tiles (params.tile = 1).
  // params: dado (m, 0 = none), crown (0/1), y0 = how far above the floor the piece starts (over doors), 
  def('lining', (o, s) => {
    const [L, H, D] = s, p = o.params, z = D / 2, Y = -H / 2, y0 = p.y0 || 0, dado = p.dado == null ? 0.95 : p.dado, out = [], top = y0 + H, yl = Y - y0;
    const strip = (a, b, zz) => flat([-L / 2, yl + a, zz], [L, 0, 0], [0, b - a, 0]);
    if (p.tile) { // tiles to 2.1 m: a plain base, white field and a rounded cap row
      if (y0 < 2) out.push(P(strip(Math.max(0.1, y0), 2, z), 'tiles', '#ffffff', { rough: 0.1, metal: 0 }));
      if (y0 < 0.1) out.push(china(run([[z - 0.002, Y], [z + 0.01, Y], [z + 0.01, Y + 0.092], [z + 0.006, Y + 0.098], [z - 0.001, Y + 0.1]], -L / 2, L / 2)));
      if (y0 < 2.02) out.push(china(run([[z - 0.001, yl + 1.999], [z + 0.004, yl + 2.001], [z + 0.004, yl + 2.024], [z - 0.001, yl + 2.026]], -L / 2, L / 2)), china(run([[z - 0.001, yl + 2.026], [z + 0.004, yl + 2.029], [z + 0.005, yl + 2.04], [z + 0.005, yl + 2.09], [z + 0.003, yl + 2.097], [z - 0.002, yl + 2.1]], -L / 2, L / 2)));
      out.push(plaster(strip(Math.max(2.095, y0), top, z - 0.0015)));
    } else {
      const lo = Math.max(y0, dado ? dado - 0.02 : 0);
      if (p.hw) { // a hole in the plaster (params: hx = its middle along the wall, hw = width, hy0 to hy1 = heights above the floor)
        const a = p.hx - p.hw / 2, b = p.hx + p.hw / 2, g = 0.06, xs = [-L / 2, a - g, a, b, b + g, L / 2], ys = [lo, p.hy0, p.hy1, p.hy1 + g, top], q = [];
        for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) if (i !== 2 || j !== 1) q.push(flat([xs[i], yl + ys[j], z], [xs[i + 1] - xs[i], 0, 0], [0, ys[j + 1] - ys[j], 0]));   // squares round the hole, corner to corner; the narrow ring keeps the frame's shade in the baked light close to it
        out.push(plaster(q));
      } else out.push(plaster(strip(lo, top, z)));
      if (dado && y0 < dado) {
        const n = Math.max(1, Math.round(L / 1.25)), w = L / n, G = [], zz = z + 0.012, b = 0.005, h = dado - 0.17; // slabs with a fine joint between them
        for (let i = 0; i < n; i++) { const x0 = -L / 2 + i * w, x1 = x0 + w; G.push(flat([x0 + b, Y + 0.12, zz], [w - 2 * b, 0, 0], [0, h, 0]), flat([x0, Y + 0.12, z + 0.004], [b, 0, 0.008], [0, h, 0]), flat([x1 - b, Y + 0.12, zz], [b, 0, -0.008], [0, h, 0])); }
        G.push(run(DADOCAP.map(q => [z + q[0], Y + dado + q[1]]), -L / 2, L / 2)); out.push(marble(G));
        out.push(marble(run(SKIRT.map(q => [z + q[0], Y + q[1]]), -L / 2, L / 2)));
      }
    }

    if (p.crown !== 0) out.push(plaster(run(CROWN.map(q => [z + q[0], H / 2 + q[1]]), -L / 2, L / 2)));
    return out;
  });
  // stairwell wall: plaster with a marble dado that follows the stairs. params: a0 = flat length first, run, y0, y1 = levels, dado
  def('stairlining', (o, s) => {
    const [L, H, D] = s, p = o.params, z = D / 2, Y = -H / 2, a0 = p.a0 == null ? L : p.a0, rn = p.run || 0, y0 = p.y0 || 0, y1 = p.y1 == null ? y0 : p.y1, dado = p.dado == null ? 0.95 : p.dado, X = -L / 2, out = [plaster(flat([X, Y, z], [L, 0, 0], [0, H, 0]))];
    const path = [[X, y0]]; if (a0 < L - 0.01) { path.push([X + a0, y0], [X + a0 + rn, y1]); if (a0 + rn < L - 0.01) path.push([L / 2, y1]); } else path.push([L / 2, y0]);
    const lo = p.under == null ? -0.3 : p.under, line = k => path.map(([x, y]) => [x, Y + Math.max(0, y + k), z + 0.012]); out.push(marble(grid([line(lo), line(dado - 0.05)], { dir: [0, 0, 1] })));
    out.push(marble(mould(path.slice().reverse().map(q => [q[0], Y + q[1] + dado]), DADOCAP.map(q => [q[1], z + q[0]])))); // the cap runs along the slope (path walked backwards, so "outwards" is up)

    return out;
  });

  // =====================================================================
  // doorways
  // =====================================================================
  // half of a round-headed doorway: fills the square corner of the opening (s = half width, rise, wall thickness) and carries half the
  // moulded arch on its front. params.side: -1 left half, 1 right half; params.trim = 1: only the moulding (for the other face of the wall). Never solid.
  const ARCHIVOLT = [[-0.003, 0], [-0.003, 0.018], [0.03, 0.02], [0.034, 0.028], [0.062, 0.028], [0.072, 0.04], [0.09, 0.046], [0.1, 0.04], [0.1, 0]];
  def('archhalf', (o, s) => {
    const [w, h, d] = s, sd = o.params.side < 0 ? -1 : 1, n = 10, cx = -sd * w / 2, cy = -h / 2, arc = []; for (let i = 0; i <= n; i++) { const a = PI / 2 * (1 - i / n); arc.push([cx + sd * Math.cos(a) * w, cy + Math.sin(a) * h]); } // crown to springing
    const G = [mould(sd < 0 ? arc : arc.slice().reverse(), ARCHIVOLT, { z: d / 2 })];
    if (!o.params.trim) { const out = arc.concat([[cx + sd * w, cy + h]]); for (const z of [1, -1]) G.push(poly(out, q => [q[0], q[1], z * d / 2], [0, 0, z])); G.push(grid([0.5, -0.5].map(k => arc.map(q => [q[0], q[1], k * d])), { out: [cx + sd * w * 2, cy + h * 2, 0] })); }
    return [marble(G)];
  });
  def('keystone', (o, s) => { const [w, h, d] = s; return [marble([prism([[-w * 0.36, -h / 2], [w * 0.36, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], -d / 2, d / 2, 0.011), prism([[-w * 0.2, -h * 0.34], [w * 0.2, -h * 0.34], [w * 0.31, h * 0.34], [-w * 0.31, h * 0.34]], d / 2 - 0.002, d / 2 + 0.012, 0.008), cbox(w + 0.02, 0.024, d + 0.016, 0.005, 0, h / 2 + 0.012, 0.004)])]; });
  // the pier between two doorways or a narrow jamb: plinth, shaft, moulded impost the arches stand on. s = the wall piece it dresses
  def('pier', (o, s) => {
    const [w, h, d] = s, G = [], y = -h / 2, a = 0.012, bx = (k, hh, b, yy, sk) => G.push(cbox(w + 2 * k - 0.012, hh, d + 2 * k, b, 0, yy, 0, sk));
    bx(a + 0.016, 0.15, 0.005, y + 0.075, 'b'); bx(a + 0.01, 0.024, 0.009, y + 0.162, 'b'); bx(a, h - 0.25, 0.004, y + 0.17 + (h - 0.25) / 2, 'bt');
    bx(a + 0.006, 0.014, 0.005, h / 2 - 0.095); bx(a + 0.012, 0.034, 0.012, h / 2 - 0.047, ''); bx(a + 0.024, 0.032, 0.006, h / 2 - 0.016);
    if (o.params.panel) { const y0 = y + 0.27, y1 = h / 2 - 0.17; G.push(mould(rectPath(w - 0.15, y1 - y0, 0, (y0 + y1) / 2), [[0, -0.001], [0, 0.005], [0.005, 0.01], [0.012, 0.012], [0.019, 0.01], [0.026, 0.003], [0.028, -0.001]], { closed: true, z: d / 2 + a })); }
    return [marble(G)];
  });
  // moulded casing round a square doorway in a thin wall, both faces and the inside edge. s = opening width, height, wall thickness
  const CASING = [[-0.004, 0], [-0.004, 0.016], [0.03, 0.018], [0.034, 0.026], [0.062, 0.026], [0.072, 0.036], [0.086, 0.04], [0.092, 0.034], [0.092, 0]];
  def('doorcase', (o, s) => {
    const [w, h, d] = s, G = [], f = mould([[w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2], [-w / 2, -h / 2]], CASING, { z: d / 2 }), b = f.clone(), e = 0.004, k = d + 0.03; b.rotateY(PI); G.push(f, b);
    G.push(flat([-w / 2 + e, -h / 2, k / 2], [0, 0, -k], [0, h, 0]), flat([w / 2 - e, -h / 2, -k / 2], [0, 0, k], [0, h, 0]), flat([-w / 2, h / 2 - e, -k / 2], [w, 0, 0], [0, 0, k])); for (const x of [-1, 1]) for (const z of [-1, 1]) G.push(cbox(0.1, 0.17, 0.05, 0.005, x * (w / 2 + 0.044), -h / 2 + 0.085, z * (d / 2 + 0.022), 'b')); return [marble(G)];
  });
  // door sill: a thin marble slab between two steel strips (s = width, height above the floors, depth)
  def('sill', (o, s) => { const [w, h, d] = s; return [marble(cbox(w, h, d - 0.02, 0.002, 0, 0, 0, 'b')), steel([-1, 1].map(k => cbox(w, h + 0.0005, 0.012, 0.0015, 0, 0.00025, k * (d / 2 - 0.006), 'b')))]; });
  // a plain flat door painted light grey with a steel lever handle (hinges on its left edge)
  def('paneldoor', (o, s) => {
    const [w, h, d] = s, B = [], t = d * 0.9, y = -h / 2;
    for (const sz of [1, -1]) { // plate, lever, key hole
      const m = merge([cbox(0.04, 0.17, 0.005, 0.002, 0, 0, t / 2 + 0.0025), tube(bend([[0, 0.03, t / 2], [0, 0.03, t / 2 + 0.05], [-sz * 0.12, 0.03, t / 2 + 0.05]], 0.022, 3), 0.0095, 8, { cap: 2 }), rose([[0.008, 0], [0.008, 0.003], [0, 0.004]], 8, 0, -0.045, t / 2 + 0.005)]); if (sz < 0) m.rotateY(PI); B.push(mv(m, w / 2 - 0.065, y + 1.03, 0));
    }
    for (const k of [0.25, h - 0.28]) B.push(rod([-w / 2 + 0.002, y + k - 0.05, t / 2 + 0.004], [-w / 2 + 0.002, y + k + 0.05, t / 2 + 0.004], 0.008, 6));
    return [paint(cbox(w - 0.004, h - 0.004, t, 0.005), '#c6c8c5'), steel(B)];
  });

  // =====================================================================
  // things on the wall: rules plaque, clock, year/day sign, lamps, switch, hooks
  // =====================================================================
  def('plaque', (o, s) => {
    const [w, h] = s, m = 0.012, B = [mould(rectPath(w - 2 * m, h - 2 * m), [[0, 0.018], [0.002, 0.0215], [0.008, 0.0215], [m, 0.018], [m, -0.02]], { closed: true, deg: 30 })];
    for (const x of [-1, 1]) for (const y of [-1, 1]) B.push(rose([[0.009, 0], [0.009, 0.002], [0.006, 0.0042], [0, 0.005]], 9, x * (w / 2 - 0.045), y * (h / 2 - 0.045), 0.018));
    return [{ geo: face(w - 2 * m, h - 2 * m, 0, 0, 0.018), flat: true, finish: 'rules', color: '#ffffff', rough: 0.3, metal: 0, emi: 0, collide: false }, steel(B)];
  });
  def('clock', (o, s) => {
    const R = s[0] / 2, r = R * 0.94, spin = g => g.rotateX(PI / 2), dial = new THREE.CircleGeometry(r + 0.002, 40), dome = []; dial.translate(0, 0, 0.011);
    const rim = spin(turn([[R * 0.985, -0.05], [R * 0.985, 0.014], [R, 0.02], [R, 0.028], [R * 0.982, 0.033], [R * 0.955, 0.031], [R * 0.945, 0.026], [r, 0.011]], 44, { deg: 30 }));
    for (let i = 0; i <= 3; i++) { const u = i / 3 * PI / 2; dome.push([Math.max(0, r * Math.cos(u) * 1.004), 0.014 + 0.019 * Math.sin(u)]); } dome[3][0] = 0;
    return [steel(rim), { geo: dial, flat: true, finish: 'clock', color: '#ffffff', rough: 0.25, metal: 0, emi: 0, collide: false }, P(spin(turn(dome, 20, { deg: 80 })), 'glass', '#ffffff', { opacity: 0.1, rough: 0.03, metal: 0 })];
  });
  def('daysign', (o, s) => {
    const [w, h] = s, b = 0.006, iw = w - 2 * b, ih = h - 2 * b;
    return [P(cbox(w - 0.006, h - 0.006, 0.03, 0.002, 0, 0, -0.006), 'none', '#121110', { rough: 0.16, metal: 0 }), steel(mould(rectPath(iw, ih), [[0, 0.009], [0, 0.014], [0.002, 0.016], [0.004, 0.016], [b, 0.012], [b, -0.02]], { closed: true })),
      { geo: face(iw, ih, 0, 0, 0.0115), flat: true, finish: 'daysign', color: '#ffffff', rough: 0.2, metal: 0, emissive: '#ffffff', emi: 0.45, collide: false }];
  });
  // opal glass globe: hangs from the ceiling (params.rod = distance from its centre to the ceiling) or stands on a wall arm (params.wall = distance to the wall behind it)
  def('globe', (o, s) => {
    const r = s[0] / 2, p = o.params, B = [], pr = []; for (let i = 0; i <= 8; i++) { const a = -PI / 2 + i / 8 * PI; pr.push([Math.max(0, r * Math.cos(a)), r * Math.sin(a)]); }
    if (p.wall) {
      const y = -r * 1.75; B.push(turn([[0, -r * 1.42], [r * 0.2, -r * 1.36], [r * 0.24, -r * 1.2], [r * 0.5, -r * 1.05], [r * 0.64, -r * 0.88], [r * 0.6, -r * 0.8]], 12, { deg: 60 }), tube(bend([[0, y, -p.wall], [0, y, 0], [0, -r * 1.3, 0]], 0.05, 4), 0.0085, 8, { cap: 1 }), ball(0.013, 0, y, -p.wall * 0.62, 8, 5), rose([[0.05, 0], [0.05, 0.006], [0.042, 0.011], [0.03, 0.014], [0.018, 0.022], [0, 0.026]], 14, 0, y, -p.wall));
    } else { const c = p.rod || 0.2; B.push(turn([[r * 0.52, r * 0.8], [r * 0.64, r * 0.84], [r * 0.64, r * 0.96], [r * 0.5, r * 1.04], [r * 0.3, r * 1.14], [0.012, r * 1.3], [0.0075, r * 1.42], [0.0075, c - 0.034], [0.02, c - 0.028], [0.034, c - 0.016], [0.052, c - 0.009], [0.055, c]], 14, { deg: 45 })); }
    return [{ geo: turn(pr, 16, { deg: 80 }), finish: 'none', collide: false }, steel(B)];
  });
  // flat ceiling light: softly domed opal glass in a steel frame
  def('ceilpanel', (o, s) => {
    const [w, h, d] = s, rows = [], nx = 5, nz = 10; for (let j = 0; j <= nz; j++) { const q = []; for (let i = 0; i <= nx; i++) { const u = i / nx * 2 - 1, v = j / nz * 2 - 1; q.push([u * w / 2, v * d / 2, 0.006 + 0.022 * Math.pow((1 - u * u) * (1 - v * v * v * v), 0.5)]); } rows.push(q); }
    const g = grid(rows, { dir: [0, 0, 1] }), f = mould(rectPath(w - 0.004, d - 0.004), [[-0.012, 0.004], [-0.01, 0.012], [0, 0.017], [0.006, 0.026], [0.018, 0.028], [0.03, 0.022], [0.034, 0.01], [0.04, 0.006], [0.042, -h / 2]], { closed: true });
    g.rotateX(PI / 2); f.rotateX(PI / 2); return [{ geo: g, finish: 'none', collide: false }, steel(f)];
  });
  def('lightswitch', (o, s) => { // on a side wall it is thin along x (looks to +x), else thin along z (params.back = 1: looks to -z)
    const side = s[0] < s[2], w = side ? s[2] : s[0], h = s[1], d = side ? s[0] : s[2], m = merge([cbox(w, h, 0.007, 0.0028, 0, 0, -d / 2 + 0.0035), rose([[0.011, 0], [0.011, 0.004], [0.008, 0.006], [0.006, 0.006]], 10, 0, 0, -d / 2 + 0.007), tube([[0, 0, -d / 2 + 0.008], [0, 0.014, -d / 2 + 0.028]], u => 0.004 + 0.0018 * u, 7, { cap: 2 })]);
    if (side) m.rotateY(PI / 2); else if (o.params.back) m.rotateY(PI); return [steel(m)];
  });
  def('hooks', (o, s) => { // a painted board with a row of plain steel hooks
    const [w, h, d] = s, n = o.params.n || 7, B = [];
    for (let i = 0; i < n; i++) { const x = (i + 0.5 - n / 2) * w / n, z = -d / 2 + 0.018; B.push(rose([[0.012, 0], [0.011, 0.003], [0, 0.005]], 7, x, 0, z), tube(bend([[x, 0, z], [x, -0.012, z + 0.03], [x, 0.022, z + 0.042]], 0.018, 3), 0.0045, 6, { cap: 2 })); }
    return [paint(cbox(w, h * 0.7, 0.018, 0.005, 0, 0, -d / 2 + 0.009), '#c6c8c5'), steel(B)];
  });

  // =====================================================================
  // kiosk and drinking fountains
  // =====================================================================
  // counter at the railing: front (serving hatch) looks to the walkway (-z), back to the chasm (+z)
  def('kiosk', (o, s) => {
    const [w, h, d] = s, Y = -h / 2, M = [], B = [], K = [], G = [], pw = 0.1, top = h / 2, fy = top - 0.2, iw = w - 0.05 - 2 * pw, id = d - 0.05 - 2 * pw, zf = d / 2 - 0.045, xf = w / 2 - 0.045, y0 = Y + 0.09, hy = fy - 0.36, bz = -zf + 0.36, hw = iw / 2;
    M.push(cbox(w, 0.045, d, 0.014, 0, top - 0.0225, 0), cbox(w - 0.024, 0.02, d - 0.024, 0.007, 0, top - 0.055, 0), cbox(w - 0.05, 0.135, d - 0.05, 0.004, 0, fy + 0.0675, 0));   // counter top, its moulding, frieze with the lettering
    for (const x of [-1, 1]) for (const z of [-1, 1]) { const cx = x * (w / 2 - 0.025 - pw / 2), cz = z * (d / 2 - 0.025 - pw / 2); M.push(cbox(pw, fy - Y, pw, 0.006, cx, (Y + fy) / 2, cz, 'tb')); B.push(cbox(pw + 0.012, 0.026, pw + 0.012, 0.005, cx, Y + 0.1, cz), cbox(pw + 0.01, 0.014, pw + 0.01, 0.004, cx, fy - 0.012, cz)); }
    // grey painted panels: the whole chasm side, both ends, and the lower part of the front; above it the hatch, a lit niche with a marble sill and a tray
    K.push(flat([-hw, y0, zf], [iw, 0, 0], [0, fy - y0, 0]), flat([hw, y0, -zf], [-iw, 0, 0], [0, hy - y0, 0]), flat([xf, y0, id / 2], [0, 0, -id], [0, fy - y0, 0]), flat([-xf, y0, -id / 2], [0, 0, id], [0, fy - y0, 0]));
    const nh = fy - hy, nd = bz + zf; G.push(face(iw, nh).rotateY(PI).translate(0, hy + nh / 2, bz), face(nd, nh).rotateY(PI / 2).translate(-hw, hy + nh / 2, bz - nd / 2), face(nd, nh).rotateY(-PI / 2).translate(hw, hy + nh / 2, bz - nd / 2));
    const lamp = flat([hw, fy - 0.002, -zf], [-iw, 0, 0], [0, 0, bz + zf]); M.push(cbox(iw, 0.03, 0.4, 0.006, 0, hy, -zf + 0.17));
    B.push(mould(rectPath(iw - 0.03, fy - hy - 0.045, 0, (fy + hy) / 2 + 0.008), [[0, 0], [0, 0.012], [0.004, 0.016], [0.012, 0.016], [0.016, 0.01], [0.016, 0]], { closed: true }).rotateY(PI).translate(0, 0, -zf));
    for (const sz of [1, -1]) { const a = y0 + 0.03, b = sz > 0 ? fy - 0.04 : hy - 0.03, m = mould(rectPath(iw - 0.05, b - a, 0, (a + b) / 2), [[0, -0.001], [0.002, 0.006], [0.008, 0.006], [0.01, -0.001]], { closed: true }); if (sz < 0) m.rotateY(PI); B.push(mv(m, 0, 0, sz * zf)); }
    B.push(cbox(w - 0.036, 0.007, d - 0.036, 0.002, 0, fy + 0.139, 0), cbox(0.34, 0.006, 0.22, 0.003, -0.08, hy + 0.02, -zf + 0.17), tube(rrect(0.34, 0.22, 0.03, 2).map(q => [q[0] - 0.08, hy + 0.026, q[1] - zf + 0.17]), 0.004, 5, { closed: true }));
    B.push(mv(turn([[0.036, 0], [0.036, 0.008], [0.03, 0.012], [0.028, 0.024], [0.02, 0.034], [0.003, 0.04], [0.003, 0.047], [0.006, 0.05], [0, 0.055]], 12, { deg: 45 }), w / 2 - 0.13, top, -d / 2 + 0.13));   // service bell
    for (const r of [0, PI]) B.push(mould(rectPath(w - 0.3, 0.1, 0, fy + 0.0685), [[-0.001, 0.001], [0, 0.0055], [0.005, 0.0055], [0.006, -0.001]], { closed: true, z: d / 2 - 0.025 }).rotateY(r));
    const L = face(w - 0.3, 0.1, 0, fy + 0.0685, d / 2 - 0.0225), L2 = L.clone(); L2.rotateY(PI); const body = marble(M); body.collide = true;
    return [body, marble(cbox(w - 0.07, 0.09, d - 0.07, 0.004, 0, Y + 0.045, 0, 'bt')), steel(B), paint(K, '#cfd1ce'), { geo: merge(G), flat: true, finish: 'hatch', color: '#ffffff', rough: 0.6, metal: 0, emissive: '#ffffff', emi: 0.3, collide: false }, P(lamp, 'none', '#ffffff', { rough: 1, metal: 0, emissive: '#fff6e8', emi: 1 }),
      { geo: merge([L, L2]), flat: true, finish: 'kiosk', color: '#ffffff', rough: 0.3, metal: 0, emi: 0, collide: false }];
  });
  // food dispenser set into a wall: z = 0 is the wall's face, the lit niche goes back 9 cm behind it, only the marble frame
  // and the sill (4 cm, as far as the dado cap) stand out. A hole of the same size is left in the wall
  def('dispenser', (o, s) => {
    const [w, h] = s, Y = -h / 2, top = h / 2, j = 0.042, iw = w - 2 * j, y0 = Y + 0.032, y1 = top - 0.13, nh = y1 - y0, mid = (y0 + y1) / 2, back = -0.086;
    const M = [cbox(w, top - y1, 0.02, 0.004, 0, (y1 + top) / 2, 0.006), cbox(w + 0.024, 0.02, 0.036, 0.005, 0, top - 0.008, 0.012)];
    for (const x of [-1, 1]) M.push(cbox(j + 0.002, nh, 0.018, 0.004, x * (iw / 2 + j / 2), mid, 0.005));
    const sill = marble(cbox(w + 0.016, 0.034, 0.126, 0.006, 0, Y + 0.015, -0.023)); sill.collide = true;
    const inner = merge([face(iw, nh, 0, mid, back), face(-back, nh).rotateY(PI / 2).translate(-iw / 2, mid, back / 2), face(-back, nh).rotateY(-PI / 2).translate(iw / 2, mid, back / 2)]);
    const rear = paint(cbox(iw, nh, 0.004, 0, 0, mid, back - 0.003), '#cfd1ce'); rear.collide = true;
    const B = [mould(rectPath(iw, nh, 0, mid), [[-0.001, -0.001], [-0.001, 0.008], [0.003, 0.012], [0.008, 0.012], [0.011, 0.008], [0.011, -0.001]], { closed: true, z: 0.008 }),
      cbox(iw - 0.07, 0.006, 0.08, 0.003, 0, y0 + 0.005, -0.03), tube(rrect(iw - 0.07, 0.08, 0.02, 2).map(q => [q[0], y0 + 0.011, q[1] - 0.03]), 0.004, 5, { closed: true }),   // the tray
      rod([0, y1, -0.048], [0, y1 - 0.04, -0.048], 0.02, 10), rod([0, y1 - 0.04, -0.048], [0, y1 - 0.058, -0.048], 0.011, 8),   // the spout
      rose([[0.017, 0], [0.017, 0.005], [0.011, 0.007], [0.011, 0.011], [0, 0.015]], 10, iw / 2 + j / 2, mid, 0.013)];   // the button
    const lit = (geo, color, emi) => ({ geo, flat: true, finish: 'hatch', color, rough: 0.6, metal: 0, emissive: color, emi, collide: false });
    return [marble(M), sill, steel(B), rear, lit(inner, '#ffffff', 0.3), lit(flat([iw / 2, y1 - 0.001, back], [-iw, 0, 0], [0, 0, -back]), '#fff6e8', 0.8),
      { geo: face(w - 0.08, (w - 0.08) / 8, 0, (y1 + top) / 2 - 0.01, 0.0175), flat: true, finish: 'kiosk', color: '#ffffff', rough: 0.3, metal: 0, emi: 0, collide: false }];
  });
  // marble pedestal of a drinking fountain; the basin stands on it as its own object
  def('fountain', (o, s) => {
    const [w, h, d] = s, Y = -h / 2, R = (y, kw, kd, r) => [y, rrect(w * kw, d * kd, r, 4)], G = [cbox(w, 0.09, d, 0.007, 0, Y + 0.045, 0, 'b'), cbox(w * 0.92, 0.04, d * 0.92, 0.012, 0, Y + 0.105, 0, 'b')];
    G.push(loft([R(Y + 0.12, 0.8, 0.8, 0.03), R(Y + 0.15, 0.72, 0.74, 0.035), R(Y + 0.22, 0.6, 0.64, 0.04), R(Y + 0.4, 0.5, 0.55, 0.042), R(Y + 0.58, 0.48, 0.54, 0.042), R(Y + 0.7, 0.54, 0.6, 0.042), R(Y + 0.76, 0.64, 0.7, 0.042), R(Y + 0.815, 0.82, 0.86, 0.042)]), cbox(w * 0.88, 0.03, d * 0.92, 0.01, 0, h / 2 - 0.073, 0), cbox(w * 0.96, 0.058, d, 0.012, 0, h / 2 - 0.029, 0));
    const m = marble(G); m.collide = true; return [m];
  });
  // the basin: marble bowl with a steel drain, a curved spout at the back with a push button, a low splash slab
  def('bowl', (o, s) => {
    const R = s[0] / 2, h = s[1], y = -h / 2, t = h / 2, sw = R * 1.7, z = -R - 0.004, pts = [[-sw / 2, y], [sw / 2, y], [sw / 2, t + 0.145]]; for (let i = 0; i <= 8; i++) { const a = i / 8 * PI; pts.push([Math.cos(a) * sw * 0.37, t + 0.145 + Math.sin(a) * 0.07]); } pts.push([-sw / 2, t + 0.145]);
    const G = [turn([[0, y], [R * 0.62, y], [R * 0.86, y + h * 0.42], [R * 0.98, y + h * 0.78], [R, t - 0.006], [R * 0.95, t], [R * 0.9, t - 0.003], [R * 0.84, t - 0.014], [R * 0.66, y + h * 0.36], [R * 0.34, y + h * 0.17], [0, y + h * 0.14]], 22, { deg: 50 }), prism(pts, z - 0.013, z + 0.013, 0.005)];
    const B = [tube(bend([[0, t + 0.07, z + 0.012], [0, t + 0.09, z + 0.055], [0, t + 0.105, z + 0.09], [0, t + 0.075, z + 0.118]], 0.028, 2), u => 0.0115 - 0.003 * u, 7, { cap: 1 }), rose([[0.024, 0], [0.024, 0.004], [0.012, 0.01]], 10, 0, t + 0.07, z + 0.012), rose([[0.02, 0], [0.02, 0.006], [0.014, 0.009], [0.014, 0.016], [0, 0.021]], 10, R * 0.52, t + 0.07, z + 0.012), mv(turn([[0.024, 0], [0.02, 0.003], [0.012, 0.003], [0, 0.0015]], 10), 0, y + h * 0.15 + 0.001, 0)];
    return [marble(G), steel(B)];
  });

  // =====================================================================
  // beds
  // =====================================================================
  def('bedframe', (o, s, t) => {
    const [w, h, l] = s, y = -h / 2, r = 0.019, x0 = w / 2 - r, zh = -l / 2 + 0.03, zf = l / 2 + 0.004, B = [];
    const hoop = (z, top) => tube(bend([[-x0, y, z], [-x0, y + top - r, z], [x0, y + top - r, z], [x0, y, z]], 0.13, 7), r, 10, { cap: 1, up: [0, 0, 1] });
    B.push(hoop(zh, h), hoop(zf, 0.62), rod([-x0, y + 0.6, zh], [x0, y + 0.6, zh], 0.014, 8, 0), rod([-x0, y + 0.345, zf], [x0, y + 0.345, zf], 0.014, 8, 0), rod([-x0, y + 0.345, zh], [x0, y + 0.345, zh], 0.014, 8, 0));
    for (const x of [-x0, x0]) B.push(rod([x, y + 0.345, zh], [x, y + 0.345, zf], 0.017, 9, 0));
    for (let k = 1; k < 6; k++) B.push(GEO.boxG(w - 0.05, 0.016, 0.07, 0, y + 0.362, -l / 2 + k * l / 6));
    return [{ geo: merge(B), collide: false }];   // colour, finish and shine are the railing's (matOf)
  });
  def('mattress', (o, s) => { const [w, h, d] = s; return [Object.assign(linen(cbox(w, h, d, 0.03), '#e9e9e5'), { collide: true }), linen(tube(rrect(w + 0.002, d + 0.002, 0.035, 2).map(q => [q[0], -h / 2 + 0.03, q[1]]), 0.0065, 5, { closed: true }), '#d2d2cd')]; });
  // cloth over a box: samples of [sideways position, drop below the top] along each axis, crossed. half = half width, r = edge radius, drop = how far it hangs
  const hang = (half, r, drop, nd, nt) => { const side = [], o = []; for (let i = 0; i < nd; i++) side.push([half, lerp(drop, r, i / nd)]); side.push([half, r], [half - r * 0.293, r * 0.293], [half - r, 0]); side.forEach(q => o.push([-q[0], q[1]])); for (let i = 1; i < nt; i++) o.push([lerp(-(half - r), half - r, i / nt), 0]); return o.concat(side.reverse()); };
  const drape = (A, B, top, fn) => A.map(a => B.map(b => { const p = [a[0], top - Math.max(a[1], b[1]), b[0]]; fn(p, a[1], b[1]); return p; }));
  def('fitsheet', (o, s) => {
    const [w, h, d] = s, A = hang(w / 2, 0.035, h * 0.83, 1, 6), B = hang(d / 2, 0.035, h * 0.83, 1, 4);
    return [linen(grid(drape(A, B, h / 2, (p, a, b) => { const e = Math.max(a, b); if (e > 0.05) { const k = Math.sin(p[0] * 17 + p[2] * 23) * 0.003; if (b >= a) p[2] += Math.sign(p[2]) * k; else p[0] += Math.sign(p[0]) * k; } else if (e === 0) p[1] += 0.0022 * Math.sin(p[0] * 9 + p[2] * 5) * Math.sin(p[2] * 11); }), { out: [0, 0, 0] }))];
  });
  def('pillow', (o, s) => {
    const [w, h, d] = s, nu = 8, nv = 12, at = (i, n) => -Math.cos(i / n * PI) * 0.55 + (i / n * 2 - 1) * 0.45, side = sg => { const R = []; for (let j = 0; j <= nv; j++) { const q = [], v = at(j, nv); for (let i = 0; i <= nu; i++) {
      const u = at(i, nu), px = w / 2 * u * (1 - 0.075 * (1 - v * v)), pz = d / 2 * v * (1 - 0.045 * (1 - u * u)), e = Math.max(0, (1 - Math.pow(Math.abs(u), 3.2)) * (1 - Math.pow(Math.abs(v), 4.2))); let wr = 0;
      for (const cu of [-1, 1]) for (const cv of [-1, 1]) { const dx = (u - cu) * w / 2, dz = (v - cv) * d / 2, r = Math.hypot(dx, dz), a = Math.atan2(dz * cv, dx * cu); wr += Math.sin(a * 11 + cu * 1.7 + cv * 0.9) * Math.exp(-r / 0.075) * Math.min(1, r / 0.03) * 0.0075; } // creases running in from the corners
      wr += 0.0028 * Math.sin(v * 7 + u * 2.2) * (1 - u * u); if (sg > 0) wr -= 0.009 * Math.exp(-((u + 0.05) * (u + 0.05) * 2.6 + (v - 0.08) * (v - 0.08) * 2)); // softly dented
      q.push([px, sg * Math.pow(e, sg > 0 ? 0.46 : 0.34) * h * (sg > 0 ? 0.56 : 0.44) + wr * Math.min(1, e * 3) * (sg > 0 ? 1 : 0.4), pz]); } R.push(q); } return R; };
    return [linen([grid(side(1), { dir: [0, 1, 0] }), grid(side(-1), { dir: [0, -1, 0] })], '#f3f3f0')];
  });
  const WOOL = '#b9bab8', RIM = '#b4b7b8';   // the plain light grey of the blankets, and the grey line on the china
  // light grey wool blanket: hangs over both long sides, tucked in at the foot, with the white top sheet folded back over it at the head.
  // params.folded = 1: pulled back into a soft pile at the foot end.
  def('blanket', (o, s) => {
    const [w, h, d] = s, top = h / 2, W = [], foot = -w / 2 - 0.008, hem = (R, i) => R.map(r => [r[i], [r[i][0], r[i][1] + 0.002, r[i][2] - Math.sign(r[i][2]) * 0.009]]), wool = g => P(g, 'wool', WOOL, { rough: 1, metal: 0 });
    const rip = (x, sg, k) => k * (0.011 + 0.009 * Math.sin(x * 21 + sg * 1.3) + 0.006 * Math.sin(x * 37 + sg * 2.1 + 1)), soft = p => { p[1] += 0.0035 * Math.sin(p[0] * 6.2 + p[2] * 3) * Math.sin(p[2] * 5 + 1) - 0.004 * Math.pow(Math.abs(p[2]) / (d / 2), 4); };
    if (!o.params.folded) {
      const A = [[foot + 0.012, 0.12], [foot, 0.035], [foot + 0.01, 0.012], [foot + 0.043, 0]]; for (let i = 1; i <= 8; i++) A.push([lerp(foot + 0.043, w / 2 - 0.03, i / 8), 0]);
      const R = drape(A, hang(d / 2, 0.04, 0.3, 2, 6), top, (p, a, b) => { if (b >= a && b > 0.02) p[2] += Math.sign(p[2]) * rip(p[0], Math.sign(p[2]), smooth((b - 0.03) / 0.27)); if (b === 0 && a === 0) soft(p); if (b > 0.29) p[1] += 0.006 * Math.sin(p[0] * 9 + p[2]); });
      W.push(grid(R, { out: [0, -0.12, 0] }), grid(hem(R, 0), { dir: [0, -1, 0] }), grid(hem(R, R[0].length - 1), { dir: [0, -1, 0] }));
      // the fold-back: starts under the blanket's end, turns round and lies on top of it
      const F = [[w / 2 - 0.004, 0.016], [w / 2 + 0.004, 0.004], [w / 2 - 0.006, -0.008], [w / 2 - 0.09, -0.0095], [w / 2 - 0.2, -0.009], [w / 2 - 0.235, -0.0075], [w / 2 - 0.238, 0.002]], B2 = hang(d / 2 + 0.006, 0.042, 0.235, 2, 6);
      const S = F.map(a => B2.map(b => { const p = [a[0], top - b[1] - a[1] * (b[1] > 0.02 ? 0.25 : 1), b[0]]; if (b[1] > 0.02) p[2] += Math.sign(p[2]) * (rip(p[0], Math.sign(p[2]), smooth((b[1] - 0.03) / 0.27)) - a[1] * 0.8); else if (b[1] === 0) soft(p); if (b[1] > 0.22) p[1] += 0.004 * Math.sin(p[0] * 12 + p[2]); return p; }));

      return [wool(W), linen(grid(S, { out: [0, -0.12, 0] }))];
    }
    // folded: two thick soft layers, 0.5 m deep, the white sheet showing in the fold between them
    const dp = 0.5, B = hang(d / 2, 0.045, 0.3, 2, 6), lay = (xb, y0, y1, grow) => {
      const r = (y1 - y0) / 2, A = [[foot, y1 - 0.02], [foot + 0.012, y1 - 0.005], [foot + 0.04, y1]]; for (let i = 1; i <= 4; i++) A.push([lerp(foot + 0.04, xb - r, i / 4), y1 + 0.003 * Math.sin(i * 2.1 + xb * 9)]); for (let i = 1; i <= 5; i++) { const a = PI / 2 - i / 5 * PI; A.push([xb - r + Math.cos(a) * r * 1.1, (y0 + y1) / 2 + Math.sin(a) * r]); }
      return grid(A.map(a => B.map(b => { const p = [a[0], a[1] - b[1] * (b[1] > 0.02 ? 1 - (top + 0.075 - y1) * 0.9 : 1), b[0]]; if (b[1] > 0.02) p[2] += Math.sign(p[2]) * (rip(p[0], Math.sign(p[2]), smooth((b[1] - 0.03) / 0.27)) + grow); return p; })), { out: [foot, (y0 + y1) / 2 - 0.1, 0] }); };
    return [wool([lay(foot + dp, -h / 2, top - 0.012, 0), lay(foot + dp - 0.03, top + 0.004, top + 0.068, 0.007)]), linen(lay(foot + dp + 0.012, top - 0.013, top + 0.005, 0.004))];
  });
  // the folded smock: soft folded layers, the top one with a band collar, a short placket and two pressed folds
  def('smock', (o, s) => {
    const [w, h, d] = s, y = -h / 2, L = [], D = [], layer = (a, b, y0, y1, x, z) => { const t = y1 - y0, R = k => rrect(a - 2 * k, b - 2 * k, 0.026, 2).map(q => [q[0] + x, q[1] + z]); const g = loft([[y0, R(t * 0.4)], [y0 + t * 0.16, R(t * 0.1)], [y0 + t * 0.5, R(0)], [y0 + t * 0.84, R(t * 0.1)], [y1, R(t * 0.42)]]); return merge([g, poly(R(t * 0.42), q => [q[0], y1, q[1]], [0, 1, 0])]); };
    L.push(layer(w * 0.97, d * 0.96, y, y + h * 0.36, 0.003, 0), layer(w * 0.94, d, y + h * 0.32, y + h * 0.66, -0.004, 0.002), layer(w * 0.985, d * 0.975, y + h * 0.62, y + h * 0.93, 0.001, -0.002));
    const nx = 8, nz = 10, top = y + h * 0.93, R = []; const hump = (u, v) => { const e = Math.pow(Math.max(0, (1 - Math.pow(Math.abs(u), 5)) * (1 - Math.pow(Math.abs(v), 6))), 0.5); return top + 0.0045 * e + (0.0013 * Math.sin(v * 8 + u * 2.4) - (Math.abs(Math.abs(v) - 0.62) < 0.07 ? 0.0022 : 0)) * e; };
    for (let i = 0; i <= nx; i++) { const q = [], u = i / nx * 2 - 1; for (let j = 0; j <= nz; j++) { const v = j / nz * 2 - 1; q.push([u * (w * 0.5 - 0.016), hump(u, v), v * (d * 0.5 - 0.018)]); } R.push(q); } L.push(grid(R, { dir: [0, 1, 0] }));
    const yt = top + 0.0052, N = [[0.012, -0.012], [0.052, -0.046], [0.088, -0.054], [0.118, -0.034], [0.128, 0], [0.118, 0.034], [0.088, 0.054], [0.052, 0.046], [0.012, 0.012]].map(([a, b]) => [a, yt + 0.002, b]); L.push(tube(bend(N, 0.03, 1), 0.0095, 5, { cap: 1, flat: [1, 0.42] }));
    L.push(cbox(w * 0.5 + 0.004, 0.003, 0.024, 0.0012, -w * 0.25 + 0.012, yt, 0, 'b')); for (let i = 0; i < 4; i++) D.push(mv(turn([[0.0052, 0], [0.0048, 0.0016], [0, 0.002]], 7), -0.012 - i * 0.036, yt + 0.0014, 0));
    return [linen(L.concat(D.map(g => shade(g, 0.3)), shade(poly(N.map(p => [p[0], p[2]]), p => [p[0], yt + 0.0006, p[1]], [0, 1, 0]), 0.62)), '#efede7')];
  });
  def('mat', (o, s) => { const [w, h, d] = s; return [linen([cbox(w, h, d, Math.min(0.008, h * 0.45), 0, 0, 0, 'b'), mould(rectPath(w - 0.09, d - 0.09), [[0, 0], [0.004, 0.003], [0.012, 0.003], [0.016, 0]], { closed: true }).rotateX(-PI / 2).translate(0, h / 2, 0)], '#e6e6e2')]; });

  // =====================================================================
  // bathroom
  // =====================================================================
  // pedestal basin; the wall is at +x (its place in the template), so the bowl looks to -x
  def('sink', (o, s) => {
    const [d, h, w] = s, Y = -h / 2, t = h / 2, n = 26, O = (a, b, p, cx) => oval(a, b, p, n, cx).map(q => [Math.min(q[0], d / 2), q[1]]), V = (a, b, p) => oval(a, b, p, 14, 0.05);
    const G = [loft([[t - 0.26, O(0.075, 0.09, 2.4, 0.05)], [t - 0.22, O(0.115, 0.15, 2.4, 0.045)], [t - 0.15, O(d * 0.4, w * 0.4, 2.7, 0.025)], [t - 0.08, O(d * 0.475, w * 0.475, 3, 0.006)], [t - 0.045, O(d * 0.494, w * 0.494, 3.2, 0.001)], [t - 0.028, O(d / 2, w / 2, 3.4, 0)], [t - 0.01, O(d / 2, w / 2, 3.4, 0)], [t, O(d * 0.48, w * 0.485, 3.4, 0)],
      [t - 0.001, O(d * 0.355, w * 0.405, 2.5, -0.036)], [t - 0.01, O(d * 0.333, w * 0.386, 2.5, -0.036)], [t - 0.05, O(d * 0.31, w * 0.362, 2.4, -0.034)], [t - 0.1, O(d * 0.25, w * 0.3, 2.3, -0.028)], [t - 0.128, O(d * 0.15, w * 0.19, 2.1, -0.02)], [t - 0.135, O(0, 0, 2, -0.015)]])];
    G.push(loft([[Y, V(0.125, 0.115, 3)], [Y + 0.03, V(0.125, 0.115, 3)], [Y + 0.045, V(0.112, 0.102, 2.8)], [Y + 0.1, V(0.092, 0.086, 2.4)], [Y + 0.34, V(0.078, 0.076, 2.3)], [Y + 0.52, V(0.082, 0.09, 2.3)], [Y + 0.64, V(0.105, 0.13, 2.4)]]));
    const m = china(G); m.collide = true; return [m, steel(mv(turn([[0.022, 0], [0.02, 0.003], [0.012, 0.0032], [0, 0.001]], 12), -0.015, t - 0.1335, 0))];
  });
  const cross = (r, k) => { const G = [turn([[k * 1.6, 0], [k * 1.55, 0.005], [k * 0.9, 0.016], [k * 0.9, 0.04], [k * 1.2, 0.046], [k * 1.2, 0.056], [0, 0.063]], 8, { deg: 65 })]; for (const a of [0, 1]) { const c = a ? 0 : r, q = a ? r : 0; G.push(rod([-c, 0.051, -q], [c, 0.051, q], 0.0042, 5, 0)); for (const sg of [-1, 1]) G.push(ball(0.0068, sg * c, 0.051, sg * q, 5, 3)); } return merge(G); }; // a tap handle
  def('tap', (o, s) => {
    const y = -s[1] / 2 + 0.012, G = [turn([[0.025, y], [0.025, y + 0.004], [0.014, y + 0.018], [0.0125, y + 0.04]], 10, { deg: 50 }), tube(bend([[0, y + 0.03, 0], [0, y + 0.13, 0], [-0.06, y + 0.175, 0], [-0.125, y + 0.135, 0], [-0.13, y + 0.105, 0]], 0.06, 3), 0.0105, 8, { cap: 1 }), mv(turn([[0, 0], [0.013, 0], [0.013, 0.012], [0.0105, 0.015]], 8), -0.13, y + 0.1, 0)]; for (const z of [-1, 1]) G.push(mv(cross(0.03, 0.012), 0.004, y, z * 0.115)); return [steel(G)];
  });
  // toilet: the wall is behind it (-z); seat down, lid up
  def('toilet', (o, s) => {
    const [w, h, d] = s, Y = -h / 2, t = h / 2, n = 24, E = (a, b, cz, p) => oval(a, b, p || 2.3, n, 0, cz).map(q => [q[0] * (q[1] < cz ? 1 : 1 - 0.12 * Math.pow((q[1] - cz) / (b || 1), 2)), q[1]]);
    const m = china(loft([[Y, E(0.115, 0.215, -0.06, 2.8)], [Y + 0.02, E(0.115, 0.215, -0.06, 2.8)], [Y + 0.035, E(0.105, 0.2, -0.06, 2.6)], [Y + 0.12, E(0.095, 0.185, -0.055)], [Y + 0.2, E(0.108, 0.2, -0.045)], [Y + 0.27, E(0.145, 0.24, -0.028)], [Y + 0.34, E(0.185, 0.278, -0.01)], [Y + 0.4, E(w / 2, d / 2, 0)], [t - 0.012, E(w / 2, d / 2, 0)], [t, E(w / 2 - 0.01, d / 2 - 0.01, 0)], [t, E(0.135, 0.18, 0.062)], [t - 0.02, E(0.128, 0.172, 0.062)], [t - 0.1, E(0.112, 0.15, 0.055)], [t - 0.19, E(0.075, 0.1, 0.04)], [t - 0.2, E(0, 0, 0.04)]])); m.collide = true;
    const y0 = t + 0.004, st = 0.02, rows = [[0, 0], [0, 0.7], [0.2, 1], [0.8, 1], [1, 0.6], [1, 0]].map(([u, v]) => E(lerp(0.128, 0.196, u), lerp(0.17, 0.236, u), 0.052).map(q => [q[0], y0 + v * st, q[1]]));
    const L = merge([loft([[0, E(0, 0, 0)], [0, E(0.19, 0.23, 0)], [0.004, E(0.196, 0.236, 0)], [0.016, E(0.196, 0.236, 0)], [0.021, E(0.18, 0.22, 0)], [0.022, E(0, 0, 0)]])]); L.rotateX(-PI / 2 - 0.008); L.translate(0, y0 + st + 0.236, -0.113);
    return [m, P(turn([[0.088, t - 0.155], [0, t - 0.155]], 14, { sz: 1.3 }).translate(0, 0, 0.045), 'porcelain', '#cfdcdd', { rough: 0.04, metal: 0 }), china([grid(rows, { closed: true, dir: [0, 1, 0] }), L]), steel([-1, 1].map(x => rod([x * 0.075 - 0.02, y0 + st * 0.9, -0.138], [x * 0.075 + 0.02, y0 + st * 0.9, -0.138], 0.0085, 7)))];
  });
  def('cistern', (o, s) => { const [w, h, d] = s, x = w / 2 - 0.06, z = -d / 2 + 0.03; return [china([cbox(w - 0.012, h - 0.05, d - 0.01, 0.022, 0, -0.025, -0.002), cbox(w + 0.012, 0.038, d + 0.012, 0.012, 0, h / 2 - 0.03, 0), cbox(w - 0.04, 0.014, d - 0.04, 0.006, 0, h / 2 - 0.006, 0, 'b')]), steel([mv(turn([[0.024, 0], [0.024, 0.005], [0.019, 0.008], [0.019, 0.012], [0, 0.0155]], 12), 0, h / 2, 0), rod([x, -h / 2 + 0.01, z], [x, -h / 2 - 0.3, z], 0.007, 7), mv(cross(0.02, 0.008).rotateZ(-PI / 2), x + 0.01, -h / 2 - 0.2, z)])]; });
  // shower: tray with a raised rim and steel drain; glass on two sides in a thin steel frame (you walk in at the front, on the left); rain head on a riser pipe
  def('showertray', (o, s) => {
    const [w, h, d] = s, y = h / 2, G = [loft([[-h / 2, 0], [y - 0.012, 0], [y - 0.004, 0.004], [y, 0.014], [y, 0.045], [y - 0.005, 0.058], [y - 0.024, 0.075]].map(([yy, k]) => [yy, rrect(w - 2 * k, d - 2 * k, Math.max(0.012, 0.05 - k * 0.5), 2)]))], n = 6, R = []; for (let j = 0; j <= n; j++) { const q = []; for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, v = j / n * 2 - 1; q.push([u * (w / 2 - 0.075), y - 0.024 - 0.008 * (1 - Math.max(u * u, v * v)), v * (d / 2 - 0.075)]); } R.push(q); } G.push(grid(R, { dir: [0, 1, 0] }));
    const D = [mv(turn([[0.052, 0], [0.05, 0.003], [0.04, 0.0035], [0.038, 0.0015], [0, 0.0015]], 16), 0, y - 0.0315, 0)]; for (const k of [0.012, 0.025]) for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + k * 20; D.push(ball(0.0028, Math.cos(a) * k, y - 0.0295, Math.sin(a) * k, 4, 2)); } return [china(G), steel(D)];
  });
  def('showerglass', (o, s) => {
    const [w, h, d] = s, y = -h / 2 + 0.06, t = h / 2 - 0.02, xl = -w / 2 + 0.014, zf = d / 2 - 0.014, xo = xl + (o.params.door || 0.46), B = [], q = 0.0075, H = t - y, xr = w / 2 - 0.008, zb = -d / 2 + 0.008;
    const bar = (a, b, k) => B.push(cbox(Math.abs(a[0] - b[0]) + k, Math.abs(a[1] - b[1]) + k, Math.abs(a[2] - b[2]) + k, 0.004, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2));
    [[xl, zf, 2], [xo, zf, 1.6], [xr, zf, 1.6], [xl, zb, 1.6]].forEach(([x, z, k]) => bar([x, y, z], [x, t, z], q * k)); bar([xl, t, zf], [xr, t, zf], q * 1.9); bar([xl, t, zb], [xl, t, zf], q * 1.9); bar([xl, y, zb], [xl, y, zf], q * 1.4); bar([xo, y, zf], [xr, y, zf], q * 1.4);
    B.push(tube(bend([[xo + 0.05, 0.12, zf], [xo + 0.05, 0.12, zf + 0.045], [xo + 0.05, -0.2, zf + 0.045], [xo + 0.05, -0.2, zf]], 0.02, 3), 0.0085, 7, { cap: 1 }));
    return [P([flat([xl, y, -d / 2], [0, 0, d - 0.014], [0, H, 0]), flat([xo, y, zf], [w / 2 - xo, 0, 0], [0, H, 0])], 'glass', '#cfe4e2', { rough: 0.04, metal: 0, opacity: 0.2, flat: true }), steel(B)];
  });
  def('showerhead', () => {
    const z = 0.25, zw = -0.075, G = [mv(turn([[0, -0.012], [0.112, -0.012], [0.118, -0.006], [0.112, 0.004], [0.05, 0.013], [0.02, 0.028], [0.014, 0.045]], 22, { deg: 40 }), 0, 0, z), tube(bend([[0, -1.02, zw], [0, 0.16, zw], [0, 0.16, z], [0, 0.03, z]], 0.09, 5), 0.0105, 8), rod([-0.1, -1.05, zw], [0.1, -1.05, zw], 0.019, 10), rose([[0.03, 0], [0.03, 0.008], [0.02, 0.012]], 12, 0, -1.05, -0.1)];
    for (const y of [-0.62, -0.05]) G.push(rod([0, y, zw], [0, y, -0.1], 0.007, 6), rose([[0.022, 0], [0.022, 0.004], [0.014, 0.008]], 10, 0, y, -0.1)); for (const x of [-1, 1]) G.push(mv(cross(0.028, 0.012).rotateZ(-x * PI / 2), x * 0.1, -1.05, zw), rod([x * 0.075, -1.05, zw], [x * 0.075, -1.05, -0.1], 0.011, 7)); return [steel(G)];
  });
  // full-length mirror frame, thin steel; hangs on a side wall, so it is thin along x and looks to +x (the mirror inside is 5 cm less each way)
  def('mirrorframe', (o, s) => { const h = s[1] - 0.064, w = s[2] - 0.064, m = 0.016; return [steel(mould(rectPath(w - 2 * m, h - 2 * m), [[-0.004, 0.004], [-0.002, 0.012], [0.002, 0.015], [m - 0.003, 0.015], [m, 0.012], [m, -0.004]], { closed: true, deg: 40 }).rotateY(PI / 2))]; });
  // white towel over a steel rail
  def('towelrail', (o, s) => {
    const [w, h, d] = s, zr = d / 2 - 0.02, y = h / 2 - 0.02, B = [rod([-w / 2, y, zr], [w / 2, y, zr], 0.0085, 8, 0)], tw = w * 0.62, pr = [], n = 10; for (const x of [-1, 1]) B.push(rod([x * (w / 2 - 0.02), y, zr], [x * (w / 2 - 0.02), y, -d / 2], 0.007, 7), rose([[0.022, 0], [0.022, 0.004], [0.012, 0.009]], 10, x * (w / 2 - 0.02), y, -d / 2), ball(0.013, x * w / 2, y, zr, 8, 5));
    for (let i = 0; i <= 5; i++) pr.push([zr + 0.016, y - 0.44 + i / 5 * 0.43]); for (let i = 1; i < 5; i++) { const a = i / 5 * PI; pr.push([zr + Math.cos(a) * 0.016, y + Math.sin(a) * 0.014]); } for (let i = 0; i <= 2; i++) pr.push([zr - 0.016, y - 0.01 - i / 2 * 0.36]);
    const R = pr.map(([z, yy], j) => { const q = [], k = clamp((y - yy) / 0.3, 0, 1); for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1; q.push([u * tw / 2 * (1 - 0.03 * k), yy + 0.004 * k * Math.sin(u * 5), z + (z > zr ? 1 : -1) * k * 0.007 * (1 + Math.sin(u * 8 + j * 0.2))]); } return q; });
    return [steel(B), linen([grid(R, { dir: [0, 0, 1] }), grid(R.slice(0, 6), { dir: [0, 0, -1] })], '#f3f3f0')];
  });
  def('paperroll', (o, s) => { const [w, h, d] = s, r = h / 2, g = turn([[0.02, -w / 2], [r, -w / 2], [r, w / 2], [0.02, w / 2]], 16, { deg: 40 }); g.rotateZ(PI / 2); return [steel([rod([-w / 2 - 0.02, 0, 0], [w / 2 + 0.02, 0, 0], 0.006, 7, 2), tube(bend([[-w / 2 - 0.012, 0, 0], [-w / 2 - 0.012, 0.01, -d / 2]], 0.01, 2), 0.0055, 6), rose([[0.02, 0], [0.02, 0.004], [0.012, 0.007]], 9, -w / 2 - 0.012, 0.01, -d / 2)]), linen([g, flat([-w / 2, -r - 0.05, r - 0.001], [w, 0, 0], [0, r + 0.05, 0.001])], '#f6f6f3')]; });
  def('shelfglass', (o, s) => {
    const [w, , d] = s, B = [tube([[-w / 2, 0.028, d / 2 - 0.006], [w / 2, 0.028, d / 2 - 0.006]], 0.0035, 6, { cap: 2 })]; for (const x of [-1, 1]) B.push(rod([x * w * 0.38, -0.01, -d / 2], [x * w * 0.38, -0.01, d / 2 - 0.02], 0.006, 7, 2), rose([[0.018, 0], [0.018, 0.004], [0.01, 0.008]], 9, x * w * 0.38, -0.01, -d / 2)); for (const x of [-1, 0, 1]) B.push(rod([x * w * 0.48, 0.004, d / 2 - 0.006], [x * w * 0.48, 0.028, d / 2 - 0.006], 0.003, 5, 0));
    return [P(cbox(w, 0.008, d, 0.002), 'glass', '#d9ebe9', { rough: 0.04, metal: 0, opacity: 0.3 }), steel(B), china(mv(turn([[0.026, 0.004], [0.032, 0.05], [0.033, 0.088], [0.029, 0.088], [0.024, 0.01], [0, 0.01]], 12, { deg: 50 }), w * 0.26, 0, 0)), china(mv(turn([[0.034, 0.005], [0.048, 0.018], [0.044, 0.02], [0.032, 0.012], [0, 0.012]], 14, { sx: 1.3 }), -w * 0.2, 0, 0)), P(cbox(0.062, 0.02, 0.04, 0.008, -w * 0.2, 0.023, 0), 'none', '#e4e4df', { rough: 0.5, metal: 0 })];
  });

  // =====================================================================
  // stairwell
  // =====================================================================
  // marble steps with a round nosing, 10 cm thick, so the underside is a stair too. Collision uses the plain steps (world.js), not this shape.
  def('stairs', (o, s) => {
    const n = GEO.stepCount(s), h = s[1] / n, d = s[2] / n, w = s[0], Y = -s[1] / 2, zf = s[2] / 2, nose = 0.024, r = 0.017, t = 0.1, b = 0.009, pr = [], un = [[zf, Y - 0.19], [zf - t, Y - 0.19]], S = [];
    for (let i = 0; i < n; i++) {
      const y = Y + (i + 1) * h, z0 = zf - i * d, z1 = z0 - d, last = i === n - 1, y0 = i ? y - h - t : Y - 0.19; pr.push([z0, y - h], [z0, y - 2 * r]); for (let k = 0; k <= 4; k++) { const a = -PI / 2 + k / 4 * PI; pr.push([z0 + nose - r + Math.cos(a) * r, y - r + Math.sin(a) * r]); } if (last) pr.push([z1, y]);
      un.push([z0 - t, y - t]); if (last) un.push([z1, y - t]); else un.push([z1 - t + b, y - t], [z1 - t, y - t + b]);                                          // back of the riser, underside of the tread, a fine bevel on the edge

      for (const x of [-1, 1]) { const q = (za, zb, ya, yb) => S.push(poly([[za, ya], [za, yb], [zb, yb], [zb, ya]], p => [x * w / 2, p[1], p[0]], [x, 0, 0])); q(z0, z0 - t, y0, y); q(z0 - t, last ? z1 : z1 - t, y - t, y); }
    }
    return [marble([run(pr, -w / 2, w / 2, 40, [0, 0.7, 0.7]), run(un, -w / 2, w / 2, 30, [0, -0.7, -0.7])].concat(S))];
  });
  // middle balustrade between the two flights of a switch-back stair (s = thickness, floor height, run): the railing's painted pipe,
  // slender painted bars and plain round newels. Colour and finish are the object's own.
  def('stairrail', (o, s) => {
    const H = s[1], l = s[2], Y = -H / 2, half = H / 2, B = [], n = GEO.stepCount([1, half, l]), h = half / n, R = 1.0, z0 = l / 2, m = Math.round(l / 0.127);
    for (const f of [0, 1]) { // flight 0 rises to the back, flight 1 to the front; rails run straight from newel to newel
      const e = f ? 1 : -1, ya = f ? Y + half : Y, at = (u, k) => [0, ya + half * u + k, lerp(-e * z0, e * z0, u)], low = h + 0.07;
      B.push(tube([at(0, R), at(1, R)], 0.03, 12), tube([at(0, low), at(1, low)], 0.011, 7));
      for (let i = 1; i < m; i++) { const u = i / m, main = i % 6 === 0; B.push(rod(at(u, main ? h * 0.02 : low), at(u, R - 0.008), main ? 0.011 : 0.0065, main ? 7 : 5, 0)); }
    }
    const newel = (y, z) => mv(turn([[0.032, -0.16], [0.032, 1.085], [0.028, 1.1], [0.016, 1.11], [0, 1.113]], 12, { deg: 50 }), 0, y, z);
    B.push(newel(Y, z0), newel(Y + half, -z0)); return [{ geo: merge(B), collide: false }];
  });
  // painted pipe handrail on a side wall along one flight (s = distance from the wall, rise, run); rises towards -z; params.side: which side the wall is on (-1 = left)
  def('handrail', (o, s) => {
    const [dx, h, l] = s, x = (o.params.side || -1) * dx, B = [], a = l / 2, y = z => (a - z) / l * h - h / 2;
    B.push(tube(bend([[x, y(a), a + 0.1], [0, y(a), a + 0.1], [0, y(a), a], [0, y(-a), -a], [0, y(-a), -a - 0.1], [x, y(-a), -a - 0.1]], 0.05, 4), 0.027, 12)); for (const u of [0.08, 0.36, 0.64, 0.92]) { // bracket: a round plate on the wall and a bent arm under the pipe
      const z = lerp(a, -a, u), q = y(z), sg = x < 0 ? -1 : 1;
      B.push(tube(bend([[0, q - 0.02, z], [0, q - 0.082, z], [x, q - 0.082, z]], 0.05, 4), 0.0095, 7), mv(turn([[0.032, 0], [0.032, 0.006], [0.028, 0.009], [0.012, 0.01]], 12, { deg: 34 }).rotateZ(sg < 0 ? -PI / 2 : PI / 2), x, q - 0.082, z)); }
    return [{ geo: merge(B), collide: false }];
  });

  // =====================================================================
  // things you carry or order at the kiosk (not template objects), as lists of parts standing on y = 0:
  // GEO.items.book() (every book is the same), GEO.items.food(name, isDrink)
  // =====================================================================
  const col = (geo, color, rough, more) => P(geo, 'none', color, Object.assign({ rough: rough == null ? 0.7 : rough, metal: 0 }, more)), glass = (geo, color, op) => P(geo, 'glass', color || '#eef6f6', { rough: 0.04, metal: 0, opacity: op || 0.24 });
  const plate = r => [china(turn([[r * 0.56, 0], [r * 0.6, 0.004], [r * 0.97, 0.0155], [r, 0.0178], [r * 0.985, 0.0188], [r * 0.7, 0.0098], [0, 0.0085]], 30, { deg: 60 })), china(turn([[r * 0.95, 0.0182], [r * 0.915, 0.0169]], 30), { color: RIM })];
  const spoon = (x, y, z, a) => { const g = merge([tube([[0.026, 0.004, 0], [0.06, 0.006, 0], [0.12, 0.009, 0]], 0.0022, 6, { cap: 2, flat: [1.7, 0.7] }), turn([[0.012, 0], [0.016, 0.003], [0.0155, 0.0036], [0.01, 0.0014], [0, 0.0012]], 12, { sx: 1.45 })]); g.rotateY(a); return mv(g, x, y, z); };
  const flatten = (g, k) => { g.scale(1, k, 1); g.computeVertexNormals(); return g; };
  const up = g => g.rotateX(-PI / 2);                                              // an x-y outline laid flat
  const wedge = (R, a, y0, y1, b) => { const q = [[0, 0]]; for (let i = 0; i <= 6; i++) { const t = -a / 2 + a * i / 6; q.push([Math.cos(t) * R, Math.sin(t) * R]); } return up(prism(q, y0, y1, b || 0.0012)); };
  const leaf = (x, y, z, L, a, tilt) => { const R = []; for (let i = 0; i <= 4; i++) { const u = i / 4, w = L * 0.36 * Math.sin(Math.min(1, u * 1.08) * PI) * 0.9 + 0.0008; R.push([-1, 0, 1].map(v => [u * L, L * 0.28 * Math.sin(u * PI * 0.8) + Math.abs(v) * L * 0.09, v * w])); } const g = merge([grid(R, { dir: [0, 1, 0] }), grid(R, { dir: [0, -1, 0] })]); g.rotateZ(tilt || 0); g.rotateY(a); return mv(g, x, y, z); };
  const seedOf = t => { let h = 7; for (const c of t) h = (h * 31 + c.charCodeAt(0)) | 0; return h; };
  const pick = (n, list, d) => { for (const [re, v] of list) if (re.test(n)) return v; return d; };
  const DISH = {
    soup(n) {
      const c = pick(n, [[/tomato|goulash|borsch|chili/, '#b8391d'], [/pumpkin|carrot|squash|curry/, '#d58526'], [/pea|broccoli|spinach|nettle/, '#73913a'], [/mushroom|onion|lentil|bean|ox/, '#8f6d47'], [/fish|clam|chowder|potato|leek|cream/, '#eadfbe'], [/porridge|oat|rice|cereal|congee|yog/, '#efe4c9']], '#c98f3d'), r = rng(seedOf(n)), G = [], C = [];
      for (let i = 0; i < 7; i++) { const a = r() * TAU, d = r() * 0.05; G.push(flatten(ball(0.004 + r() * 0.003, 0, 0, 0, 6, 3), 0.4).translate(Math.cos(a) * d, 0.0425, Math.sin(a) * d)); } for (let i = 0; i < 4; i++) { const a = r() * TAU, d = 0.02 + r() * 0.035; C.push(cbox(0.012, 0.009, 0.011, 0.002).rotateY(r() * 3).translate(Math.cos(a) * d, 0.0445, Math.sin(a) * d)); }
      return [...plate(0.12), china(mv(turn([[0.034, 0], [0.037, 0.004], [0.068, 0.022], [0.083, 0.046], [0.085, 0.05], [0.0825, 0.0505], [0.066, 0.026], [0.038, 0.011], [0, 0.009]], 26, { deg: 60 }), 0, 0.008, 0)), col(mv(turn([[0.0785, 0], [0.0765, 0.0006], [0, 0.0009]], 22), 0, 0.0405, 0), c, 0.22), col(G, /porridge|oat|rice|cereal|yog/.test(n) ? '#a3282a' : '#5d8a34', 0.6), col(C, '#c99652', 0.9), steel(spoon(0.092, 0.017, 0.03, -1.9))];
    },
    bread(n) {
      const long = /baguette|stick/.test(n), L = long ? 0.13 : 0.098, W = long ? 0.028 : 0.05, H = long ? 0.042 : 0.062, R = [], A = [], nu = 18, nv = 10;
      for (let i = 0; i <= nu; i++) { const u = i / nu * 2 - 1, q = [], ao = []; for (let j = 0; j <= nv; j++) { const v = j / nv * 2 - 1, e = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 3)), 0.5), t = v * PI / 2 * 1.12, sl = Math.abs(((u * 2.4 + v * 0.5 + 9) % 1) - 0.5), cut = Math.abs(v) < 0.55 && Math.abs(u) < 0.8 ? Math.exp(-sl * sl * 160) : 0; q.push([u * L, Math.max(0.002, H * e * Math.cos(t) * (1 - cut * 0.09) + 0.012 * e), Math.sin(t) * W * e * 1.05]); ao.push(0.6 + 0.4 * cut + 0.1 * Math.sin(u * 13 + v * 7)); } R.push(q); A.push(ao); }
      return [china(cbox(0.27, 0.014, 0.16, 0.004, 0, 0.007, 0)), col(mv(grid(R, { dir: [0, 1, 0], ao: (r, c) => Math.min(1, A[r][c]) }), 0, 0.013, 0), '#d9a25c', 0.85)];
    },
    fruit(n) {
      const F = (x, z, k) => { const pr = { apple: [[0.006, 0.003], [0.02, 0.001], [0.034, 0.014], [0.0395, 0.034], [0.036, 0.055], [0.022, 0.068], [0.01, 0.067], [0, 0.06]], pear: [[0.008, 0.002], [0.024, 0.002], [0.036, 0.018], [0.037, 0.034], [0.028, 0.055], [0.019, 0.072], [0.012, 0.084], [0, 0.087]], round: [[0.006, 0.001], [0.022, 0.004], [0.036, 0.02], [0.038, 0.036], [0.031, 0.056], [0.014, 0.068], [0, 0.067]] }[k[0]], g = [mv(turn(pr, 18, { deg: 80 }), x, 0.009, z)]; return [col(g, k[1], 0.32), col(tube([[x, 0.062 + (k[0] === 'pear' ? 0.028 : 0.006), z], [x + 0.004, 0.09 + (k[0] === 'pear' ? 0.022 : 0), z + 0.003]], 0.0016, 5, { cap: 1 }), '#5b4026', 0.8), col(leaf(x + 0.003, 0.082 + (k[0] === 'pear' ? 0.02 : 0), z, 0.03, 0.6 + x * 20, 0.1), '#4f7d32', 0.6)]; };
      const K = { apple: ['apple', '#ad2a22'], green: ['apple', '#8fae3c'], pear: ['pear', '#bfb045'], orange: ['round', '#dd7a1c'], lemon: ['round', '#e4c832'], lime: ['round', '#7fa833'], peach: ['round', '#e09058'], plum: ['round', '#4a2040'], tomato: ['round', '#bd2a1b'] };
      if (/banana/.test(n)) { const B = [], T0 = []; for (const k of [0, 1, 2]) { const z = (k - 1) * 0.026, q = []; for (let i = 0; i <= 10; i++) { const a = -0.95 + 1.9 * i / 10; q.push([Math.sin(a) * 0.1, 0.028 + (1 - Math.cos(a)) * 0.085 + (k === 1 ? 0.006 : 0), z * (1 - 0.55 * i / 10)]); } B.push(tube(q, u => 0.0155 * Math.pow(Math.sin((0.06 + u * 0.88) * PI), 0.35), 8, { cap: 1 })); T0.push(ball(0.0075, q[10][0], q[10][1], q[10][2], 6, 3)); } return [...plate(0.13), col(B, '#e2bd34', 0.5), col(T0, '#4a3a1c', 0.8)]; }
      if (/grape|cherr|berr|olive/.test(n)) { const r = rng(5), G = []; for (let i = 0; i < 26; i++) { const a = i * 2.4, d = 0.012 * Math.sqrt(i % 13), y = i < 13 ? 0.02 : 0.036; G.push(ball(0.0105, Math.cos(a) * d * (i < 13 ? 1 : 0.62), y + r() * 0.004, Math.sin(a) * d * (i < 13 ? 1 : 0.62), 9, 6)); } return [...plate(0.11), col(G, pick(n, [[/cherr|straw|rasp|cran/, '#a3141f'], [/blue|black/, '#2d3560'], [/olive/, '#6d7a2e'], [/green|white/, '#a9bb58']], '#4b2350'), 0.25), col([leaf(0.02, 0.05, 0.005, 0.035, 0.4, 0.2), leaf(-0.012, 0.05, 0.01, 0.03, 2.6, 0.2)], '#4f7d32', 0.6)]; }
      if (/fruit/.test(n)) return [...plate(0.14), ...F(-0.045, 0.02, K.apple), ...F(0.045, 0.028, K.orange), ...F(0.002, -0.042, K.pear)];
      return [...plate(0.12), ...F(0, 0, K[pick(n, [[/green apple/, 'green'], [/pear|avocado|fig/, 'pear'], [/orange|mandarin|tangerine|clementine/, 'orange'], [/lemon/, 'lemon'], [/lime|kiwi/, 'lime'], [/peach|apricot|mango|nectarine/, 'peach'], [/plum/, 'plum'], [/tomato/, 'tomato']], 'apple')])];
    },
    cake(n) {
      const [sp, cr, ic, top] = pick(n, [[/choc|brownie|black forest|mocha|sacher/, ['#4b2a19', '#e9dcc3', '#2f190f', '#a3141f']], [/cheese/, ['#b98246', '#f1e2b6', '#f3e6be', '#a3141f']], [/carrot|spice|ginger/, ['#ad6c33', '#f6eeda', '#f6eeda', '#d9771f']], [/velvet/, ['#7c1c1c', '#f7efde', '#f7efde', '#a3141f']], [/straw|rasp|berry|pink/, ['#e7c987', '#f0b9bd', '#edb1b7', '#b01824']], [/pie|tart|strudel|crumble/, ['#c58a48', '#a8481f', '#cf9650', '#cf9650']], [/lemon|orange/, ['#ecd27c', '#f8efc6', '#f5e08a', '#e4c832']]], ['#e6c78a', '#fbf4e4', '#f9f0df', '#a3141f']);
      return [...plate(0.13), ...[[0.108, 0.009, 0.03, sp], [0.107, 0.03, 0.036, cr], [0.108, 0.036, 0.057, sp], [0.111, 0.057, 0.066, ic]].map(([R, a, b, c]) => col(mv(wedge(R, 0.72, a, b), -0.06, 0, 0), c, 0.8)), col([mv(turn([[0.014, 0], [0.0145, 0.004], [0.009, 0.009], [0.004, 0.014], [0, 0.017]], 10, { deg: 80 }), 0.022, 0.066, 0)], cr, 0.7), col(ball(0.0095, 0.022, 0.085, 0, 10, 7), top, 0.2), steel(spoon(-0.03, 0.017, 0.085, 0.35))];
    },
    sandwich(n) {
      const tri2 = [[-0.056, -0.028], [0.056, -0.028], [0, 0.052]], lay = (k, y0, y1, b) => up(prism(tri2.map(p => [p[0] * k, p[1] * k]), y0, y1, b || 0.002)), half = (y, ry, x, z) => { const m = g => mv(g.rotateY(ry), x, y, z); const wav = []; for (let i = 0; i < 18; i++) { const a = i / 18, e = Math.floor(a * 3), u = a * 3 - e, p = tri2[e], q = tri2[(e + 1) % 3]; wav.push([lerp(p[0], q[0], u) * 1.1, lerp(p[1], q[1], u) * 1.1]); } const L = up(poly(wav, q => [q[0], q[1], 0], [0, 0, 1])), pa = L.attributes.position; for (let i = 0; i < pa.count; i++) pa.setY(i, 0.0175 + 0.0022 * Math.sin(pa.getX(i) * 260 + pa.getZ(i) * 190)); return [col(m(merge([lay(1, 0, 0.014), lay(1, 0.027, 0.041)])), '#e6cb96', 0.95), col(m(merge([L, L.clone().rotateX(PI).translate(0, 0.034, 0)])), '#6f9a38', 0.6), col(m(lay(0.97, 0.0188, 0.0222, 0.0008)), '#c0392a', 0.4), col(m(lay(1.02, 0.0222, 0.0246, 0.0008)), '#e6ab35', 0.6), col(m(lay(1.0, 0.0246, 0.027, 0.0008)), '#d08a84', 0.6)]; };
      return [...plate(0.14), ...half(0.01, 0.35, -0.045, 0.012), ...half(0.01, 0.35 + PI, 0.05, -0.008)];
    },
    burger() {
      const w = []; for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, r = 0.05 + 0.004 * Math.sin(i * 2.7); w.push([Math.cos(a) * r, Math.sin(a) * r]); } const S = [], r = rng(3); for (let i = 0; i < 16; i++) { const a = i * 2.4, d = 0.008 * Math.sqrt(i) + 0.003, y = 0.057 + 0.024 * Math.sqrt(Math.max(0, 1 - d * d / 0.0022)); S.push(flatten(ball(0.0022, 0, 0, 0, 5, 3), 0.7).translate(Math.cos(a) * d, y, Math.sin(a) * d)); }
      return [...plate(0.13), col([turn([[0.04, 0.009], [0.047, 0.014], [0.0475, 0.022], [0.044, 0.025], [0, 0.025]], 22, { deg: 60 }), turn([[0, 0.054], [0.046, 0.054], [0.049, 0.06], [0.046, 0.071], [0.032, 0.0815], [0, 0.0855]], 22, { deg: 60 })], '#b9702d', 0.5), col(turn([[0.046, 0.025], [0.05, 0.029], [0.05, 0.036], [0.046, 0.04], [0, 0.04]], 20, { deg: 60 }), '#4d2a19', 0.85), col(cbox(0.082, 0.003, 0.082, 0.001, 0, 0.0415, 0).rotateY(0.5), '#e6a52e', 0.45), col(turn([[0.04, 0.043], [0.0425, 0.046], [0.04, 0.049], [0, 0.049]], 18), '#bf3223', 0.35), col([up(poly(w, q => [q[0], q[1], 0], [0, 0, 1])).translate(0, 0.0505, 0), up(poly(w, q => [q[0], q[1], 0], [0, 0, -1])).translate(0, 0.0498, 0)], '#6f9a38', 0.6), col(S, '#f0dcae', 0.7)];
    },
    pizza() { return [...plate(0.15), col(mv(wedge(0.155, 0.72, 0.012, 0.018), -0.085, 0, 0), '#d6a55c', 0.9), col(mv(wedge(0.143, 0.68, 0.018, 0.0215), -0.082, 0, 0), '#e3b04a', 0.5), col(tube([-0.36, -0.18, 0, 0.18, 0.36].map(a => [-0.085 + Math.cos(a) * 0.152, 0.02, Math.sin(a) * 0.152]), 0.0085, 8, { cap: 2 }), '#b8772f', 0.85), col([[0.02, 0.012], [-0.012, -0.01], [0.044, -0.024], [0.046, 0.034]].map(([x, z]) => mv(turn([[0.0125, 0], [0.012, 0.0018], [0, 0.0014]], 12), x, 0.0213, z)), '#a5281c', 0.4), col([leaf(0.004, 0.022, 0.014, 0.022, 0.8), leaf(0.034, 0.022, 0.004, 0.02, 3.4)], '#4f7d32', 0.6)]; },
    pasta(n) {
      const q = []; for (let i = 0; i < 74; i++) { const t = i / 74 * TAU * 5.2, r = 0.052 - 0.032 * i / 74 + 0.009 * Math.sin(t * 1.7); q.push([Math.cos(t) * r, 0.016 + 0.036 * i / 74 + 0.005 * Math.sin(t * 2.3), Math.sin(t) * r]); }
      const c = pick(n, [[/pesto/, '#6d8c34'], [/carbonara|alfredo|cheese|cream/, '#f0dfae']], '#a8321c'); return [...plate(0.14), col([tube(q, 0.0046, 5, { cap: 1 }), tube(q.map(p => [p[2] * 0.93, p[1] - 0.003, -p[0] * 0.93]), 0.0046, 5, { cap: 1 })], '#e6c272', 0.55), col(flatten(ball(0.034, 0, 0, 0, 14, 8), 0.42).translate(0, 0.054, 0), c, 0.4), col([leaf(0.002, 0.067, 0.004, 0.028, 0.5), leaf(-0.002, 0.067, -0.004, 0.026, 3.2)], '#3f7a2c', 0.55)];
    },
    main(n) {
      const c = pick(n, [[/salmon|trout|shrimp|prawn|ham|bacon/, '#dd8660'], [/fish|cod|tofu|halibut/, '#ecdcb8'], [/chicken|turkey|schnitzel|goose|duck|fried/, '#b97a35'], [/sausage|frank|bratwurst/, '#8c4527']], '#5d3320'), V = []; for (let i = 0; i < 7; i++) V.push(rod([0.03 + i * 0.0075, 0.014 + (i % 2) * 0.004, -0.055], [0.022 + i * 0.0085, 0.014 + (i % 3) * 0.003, 0.0], 0.0032, 6, 2));
      const meat = /sausage|frank|brat/.test(n) ? [0.016, -0.018].map((z, i) => tube([[-0.075, 0.026, z], [-0.03, 0.028, z + 0.012], [0.02, 0.026, z + 0.004]], 0.0135, 9, { cap: 2 })) : [loft([[0.009, 0.92], [0.013, 1], [0.024, 1], [0.029, 0.9], [0.03, 0]].map(([y, k]) => [y, oval(0.058 * k, 0.039 * k, 2.3, 20, -0.034, 0.018).map(q => [q[0], q[1] + 0.12 * (q[0] + 0.034) * k])]))];
      return [...plate(0.145), col(meat, c, 0.45), col([-1, 0, 1].map(i => cbox(0.05, 0.0012, 0.004, 0.0004, 0, 0, 0).rotateY(0.7).translate(-0.034 + i * 0.022, 0.0303, 0.018)), '#24120a', 0.8), col([[0.045, 0.045], [0.068, 0.022], [0.028, 0.06]].map(([x, z], i) => flatten(ball(0.0175, 0, 0, 0, 10, 7), 0.8).translate(x, 0.022, z)), '#deb868', 0.6), col(V, '#5c8a34', 0.5)];
    },
    salad(n) { const r = rng(seedOf(n)), L = [[], []]; for (let i = 0; i < 20; i++) { const a = i * 2.4, d = 0.006 + 0.0115 * Math.sqrt(i % 10); L[i % 2].push(leaf(Math.cos(a) * d, 0.038 + r() * 0.016 + (i < 10 ? 0.008 : 0), Math.sin(a) * d, 0.05 + r() * 0.015, a + r(), 0.25 + r() * 0.5)); } return [china(turn([[0.04, 0], [0.043, 0.004], [0.08, 0.028], [0.096, 0.056], [0.0935, 0.0565], [0.076, 0.032], [0.04, 0.012], [0, 0.01]], 26, { deg: 60 })), col(L[0], '#6a9a38', 0.6), col(L[1], '#8fb552', 0.6), col([0, 1, 2, 3].map(i => ball(0.0125, Math.cos(i * 1.7) * 0.034, 0.064, Math.sin(i * 1.7) * 0.034, 10, 7)), '#bd2a1b', 0.25)]; },
    eggs(n) { const E = [-1, 1].map(k => { const w = []; for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, r = 0.042 + 0.005 * Math.sin(i * 1.9 + k); w.push([Math.cos(a) * r, Math.sin(a) * r]); } return mv(up(prism(w, 0, 0.005, 0.004)), k * 0.036, 0.0095, k * 0.012); }); return [...plate(0.135), col(E, '#faf6ea', 0.35), col([-1, 1].map(k => flatten(ball(0.0165, 0, 0, 0, 14, 8), 0.62).translate(k * 0.036, 0.0145, k * 0.012)), '#eba21c', 0.18)]; },
    pancakes(n) { const D = []; for (let i = 0; i < 4; i++) D.push(mv(turn([[0.052, 0], [0.057, 0.003], [0.057, 0.007], [0.052, 0.0098], [0, 0.0102]], 22, { deg: 80 }), (i % 2) * 0.004 - 0.002, 0.009 + i * 0.0102, ((i * 7) % 3 - 1) * 0.003)); return [...plate(0.13), col(D, '#c98a43', 0.8), col(flatten(ball(0.036, 0, 0, 0, 16, 7), 0.07).translate(0.004, 0.0505, 0), '#7a3c12', 0.12), col(cbox(0.02, 0.008, 0.02, 0.0025).rotateY(0.5).translate(0, 0.056, 0), '#f1d98a', 0.4)]; },
    cheese() { return [china(cbox(0.24, 0.014, 0.15, 0.004, 0, 0.007, 0)), col(mv(wedge(0.13, 0.62, 0.014, 0.062, 0.002), -0.065, 0, 0), '#e6b448', 0.5), col([[0.0, 0.0625, 0.004, 0.008], [0.028, 0.0625, -0.012, 0.006], [0.034, 0.0625, 0.016, 0.009], [-0.024, 0.0625, -0.002, 0.005]].map(([x, y, z, r]) => mv(turn([[r, 0], [0, 0.0002]], 12), x, y - 0.0002, z)), '#b98628', 0.7)]; },
    sushi() { const R = [], F2 = []; for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.036; R.push(cbox(0.022, 0.02, 0.056, 0.007, x, 0.02, 0)); F2.push(cbox(0.0245, 0.007, 0.064, 0.0033, x, 0.0335, 0)); } return [china(cbox(0.2, 0.012, 0.11, 0.003, 0, 0.006, 0)), col(R, '#f7f3e8', 0.8), col(F2, '#e47f55', 0.3)]; },
    cookies() { const D = [], C = [], r = rng(11); [[-0.03, 0.015, 0.009], [0.034, 0.022, 0.009], [0.004, -0.018, 0.0165]].forEach(([x, z, y]) => { D.push(mv(turn([[0.034, 0], [0.037, 0.003], [0.034, 0.0075], [0.018, 0.0095], [0, 0.0098]], 18, { deg: 80 }), x, y, z)); for (let i = 0; i < 6; i++) { const a = r() * TAU, d = r() * 0.026; C.push(cbox(0.006, 0.004, 0.005, 0.001).rotateY(r() * 3).translate(x + Math.cos(a) * d, y + 0.0095, z + Math.sin(a) * d)); } }); return [...plate(0.12), col(D, '#c4894a', 0.9), col(C, '#3a1f12', 0.4)]; },
    chocolate() { const B = [cbox(0.13, 0.006, 0.07, 0.0015, 0, 0.012, 0)]; for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) B.push(cbox(0.0225, 0.0055, 0.0195, 0.0024, (i - 2) * 0.025, 0.017, (j - 1) * 0.022, 'b')); return [...plate(0.12), col(B, '#45230f', 0.35)]; },
    icecream(n) { const c = pick(n, [[/choc/, ['#4b2a19', '#4b2a19', '#e9dcc3']], [/straw|rasp|berry/, ['#e59aa4', '#e59aa4', '#f7ecd2']], [/mint|pistach/, ['#b5cf9a', '#b5cf9a', '#4b2a19']]], ['#f6e9c8', '#e59aa4', '#4b2a19']); return [china(turn([[0.034, 0], [0.036, 0.003], [0.012, 0.01], [0.01, 0.028], [0.04, 0.036], [0.056, 0.056], [0.0545, 0.0575], [0.038, 0.041], [0, 0.036]], 24, { deg: 60 })), ...[[-0.019, 0.06, 0.012], [0.02, 0.06, 0.01], [0.0, 0.063, -0.018]].map(([x, y, z], i) => col(ball(0.0235, x, y, z, 14, 9), c[i], 0.6)), steel(spoon(0.035, 0.066, -0.01, 0.9))]; },
    cloche() { return [...plate(0.14), steel(turn([[0.112, 0.0125], [0.1145, 0.016], [0.111, 0.019], [0.108, 0.034], [0.094, 0.066], [0.066, 0.091], [0.03, 0.103], [0.01, 0.106], [0.0055, 0.111], [0.0125, 0.119], [0.0135, 0.126], [0.008, 0.133], [0, 0.135]], 34, { deg: 48 }))]; }
  };
  // which shape a name gets: first match wins; anything unknown comes under a steel cover
  const MENU = [[/ice ?cream|gelato|sorbet|sundae/, 'icecream'], [/burger/, 'burger'], [/sandwich|toastie|panini|blt|wrap|taco|kebab|hot ?dog|sub\b/, 'sandwich'], [/pizza/, 'pizza'], [/pancake|waffle|crepe/, 'pancakes'], [/soup|stew|chowder|goulash|ramen|noodle soup|pho|chili|curry|broth|porridge|oat|cereal|congee|yog|borsch|risotto|\brice\b|dal\b|beans/, 'soup'], [/pasta|spaghetti|noodle|lasagn|macaroni|ravioli|penne|gnocchi|carbonara/, 'pasta'], [/sushi|sashimi|nigiri/, 'sushi'], [/cookie|biscuit|cracker/, 'cookies'], [/cheesecake|cake|pie|tart|brownie|pudding|muffin|cupcake|donut|doughnut|strudel|dessert|crumble|eclair|croissant/, 'cake'], [/chocolate|candy|sweets|fudge/, 'chocolate'], [/salad|vegetable|broccoli|lettuce|spinach|kale/, 'salad'], [/omelet|egg|breakfast/, 'eggs'], [/bread|loaf|baguette|toast|bun|roll|bagel|pretzel|scone/, 'bread'], [/cheese/, 'cheese'], [/apple|pear|orange|peach|plum|lemon|lime|mango|tomato|fruit|berr|cherr|grape|banana|mandarin|apricot|kiwi|fig|olive|avocado|nectarine|clementine|tangerine/, 'fruit'], [/steak|meat|chicken|fish|sausage|roast|pork|lamb|beef|turkey|rib|salmon|schnitzel|trout|cod|dinner|bacon|ham|shrimp|prawn|tofu|duck|goose|potato|lunch|supper/, 'main']];
  function drinkParts(n) {
    if (/wine|champagne|prosecco|martini|sherry|port\b/.test(n)) { const c = /white|champagne|prosecco|martini|sherry/.test(n) ? '#dcc572' : /ros/.test(n) ? '#d98a86' : '#4a0a18'; return [glass(turn([[0.032, 0], [0.032, 0.0016], [0.006, 0.0055], [0.0036, 0.012], [0.0036, 0.072], [0.02, 0.08], [0.036, 0.102], [0.039, 0.122], [0.032, 0.16], [0.031, 0.16], [0.0375, 0.122], [0.0345, 0.1035], [0.018, 0.083], [0, 0.08]], 22, { deg: 60 })), col(turn([[0.017, 0.0835], [0.0335, 0.1035], [0.0362, 0.12], [0, 0.12]], 20, { deg: 60 }), c, 0.08)]; }
    if (/coffee|tea|espresso|latte|cappuccino|mocha|cocoa|chocolate|broth|hot\b/.test(n)) {
      const c = pick(n, [[/latte|cappuccino|mocha|chai|white/, '#c9a06c'], [/cocoa|chocolate/, '#5a3320'], [/green tea|matcha/, '#8f9a3c'], [/tea/, '#a4581a'], [/broth/, '#c08a3a']], '#2b160b'), foam = /latte|cappuccino|mocha/.test(n);
      return [...plate(0.074), china([mv(turn([[0.02, 0], [0.022, 0.003], [0.021, 0.006], [0.033, 0.02], [0.0402, 0.046], [0.0422, 0.062], [0.0402, 0.0624], [0.0372, 0.046], [0.029, 0.02], [0, 0.012]], 24, { deg: 60 }), 0, 0.009, 0), tube(bend([[0.039, 0.062, 0], [0.064, 0.063, 0], [0.063, 0.034, 0], [0.033, 0.03, 0]], 0.017, 4), 0.0036, 7)]), col(turn([[0.0393, 0.0625], [0.0385, 0.0632], [0, 0.0634]], 22), c, foam ? 0.6 : 0.1), foam ? col(turn([[0.026, 0.0639], [0, 0.0644]], 18), '#f3e6cc', 0.8) : null, steel(spoon(-0.052, 0.0165, 0.03, 1.2))].filter(Boolean);
    }
    const beer = /beer|ale\b|lager|stout|cider/.test(n), k = beer ? 1.28 : 1, still = /water/.test(n), c = pick(n, [[/water/, '#d9ecef'], [/milk|shake/, '#f6f0e1'], [/orange|juice/, '#e08a1e'], [/lemon/, '#efe08a'], [/cola|coke|root/, '#2a120a'], [/smoothie|berry|cherry/, '#a83550'], [/stout/, '#1c0f08'], [/beer|ale|lager|cider/, '#cf8a1e'], [/whisk|rum|brandy|cognac/, '#a8581a']], '#e6c06a'), h = 0.112 * k, y1 = h * 0.8;
    return [glass(turn([[0.0295, 0], [0.031, 0.002], [0.0355 * Math.sqrt(k), h], [0.0338 * Math.sqrt(k), h], [0.0285, 0.009], [0, 0.009]], 22, { deg: 60 })), still ? glass(turn([[0.0275, 0.0098], [0.0325, y1], [0, y1]], 20, { deg: 60 }), c, 0.4) : col(turn([[0.0275, 0.0098], [0.0325 * Math.sqrt(k), y1], [0, y1]], 20, { deg: 60 }), c, 0.12), beer ? col(turn([[0.0327 * Math.sqrt(k), y1], [0.0336 * Math.sqrt(k), h * 0.96], [0.026, h * 1.015], [0, h * 1.02]], 18, { deg: 60 }), '#f7f0dd', 0.9) : null, still || /lemon|cola|soda|juice|coke/.test(n) ? glass([cbox(0.017, 0.017, 0.017, 0.003).rotateY(0.6).rotateX(0.3).translate(0.006, y1 - 0.004, 0.005), cbox(0.016, 0.016, 0.016, 0.003).rotateY(1.4).rotateZ(0.4).translate(-0.01, y1 - 0.007, -0.006)], '#ffffff', 0.4) : null].filter(Boolean);
  }
  GEO.BOOK = { W: 0.25, T: 0.036, L: 0.345 }; let BOOK = null;                  // the one book of this library: depth, thickness, height
  GEO.items = {
    food(name, drink) { const n = String(name || '').toLowerCase(); if (drink) return drinkParts(n); const m = MENU.find(q => q[0].test(n)); return DISH[m ? m[1] : 'cloche'](n); },
    // A closed book lying flat on y = 0: spine at -x, front cover up, head at -z. Every book is this one: 25 x 34.5 x 3.6 cm, white calf over a rounded
    // spine with four raised bands (the sizes of the shelf shader, look.js), boards a little larger than the pages, a groove where they hinge,
    // and the page edges gilt on three sides. Two parts, so any number of books is two draws. The mesh uv is in metres, for the grain.
    book() {
      if (BOOK) return BOOK.map(p => Object.assign({}, p, { geo: p.geo.clone() })); const { W, T, L } = GEO.BOOK, h = T / 2, R = 1.445 * h, sg = R - Math.sqrt(R * R - h * h), xc = -W / 2 + R, xs = -W / 2 + sg, xb = xs + 0.0095, tb = 0.0032, A = Math.asin(h / R), E = [], G = [];
      const metres = g => { const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i)); if (y >= x && y >= z) uv.setXY(i, p.getX(i), p.getZ(i)); else if (x >= z) uv.setXY(i, p.getY(i), p.getZ(i)); else uv.setXY(i, p.getX(i), p.getY(i)); } return g; };
      const sheets = g => { const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getY(i) * 1.6, (Math.abs(n.getX(i)) > 0.7 ? p.getZ(i) : p.getX(i) + 0.31) * 0.035); return g; };   // the grain picture stretched along the leaves: fine lines, one for every few sheets
      const bump = (d, s, H) => H * Math.exp(-0.5 * d * d / (s * s)), rel = y => { let r = bump(y - 0.003, 0.0018, 0.0011) + bump(L - 0.003 - y, 0.0018, 0.0011); for (let j = 0; j < 4; j++) r += bump(y - 0.078 - 0.064 * j, 0.0030, 0.0019); return r; };   // y: from the tail
      const ys = [0, 0.0012, 0.003, 0.0055, 0.0085]; for (let j = 0; j < 4; j++) for (const d of [-0.0075, -0.0040, -0.0018, 0.0018, 0.0040, 0.0075]) ys.push(0.078 + 0.064 * j + d); ys.push(L - 0.0085, L - 0.0055, L - 0.003, L - 0.0012, L);
      E.push(grid(ys.map((y, k) => { const q = [], r = R + (k === 0 || k === ys.length - 1 ? -0.0006 : rel(y)); for (let i = 0; i <= 6; i++) { const a = -A + 2 * A * i / 6, e = Math.abs(i - 3) === 3 ? R : r; q.push([xc - Math.cos(a) * e, h + Math.sin(a) * e, L / 2 - y]); } return q; }), { out: [xc, h, 0], ao: (r, c) => c === 0 || c === 6 ? 0.8 : 1 }));
      for (const z of [-1, 1]) { const q = []; for (let i = 0; i <= 6; i++) { const a = -A + 2 * A * i / 6; q.push([xc - Math.cos(a) * (R - 0.0006), h + Math.sin(a) * R]); } q.push([xs + 0.002, T], [xs + 0.002, 0]); E.push(poly(q, p => [p[0], p[1], z * L / 2], [0, 0, z])); }   // the caps
      for (const u of [0, 1]) { const Y = d => u ? T - d : d, q = [[xs, 0.0002], [xs + 0.0030, 0.0016], [xs + 0.0062, 0.0017], [xb + 0.0006, 0.0003]]; E.push(grid([-1, 1].map(z => q.map(p => [p[0], Y(p[1]), z * (L / 2 - 0.0004)])), { dir: [0, u ? 1 : -1, 0], ao: (r, c) => c === 1 || c === 2 ? 0.62 : 0.95 }));   // the groove, and the board
        E.push(cbox(W / 2 - xb, tb, L, 0.0009, (xb + W / 2) / 2, u ? T - tb / 2 : tb / 2, 0)); }
      for (const u of [0, 1]) for (const [m, w, ao] of [[0.0070, 0.0011, 0.50], [0.0098, 0.0005, 0.62]]) { // two plain lines pressed into the leather round each board, no gold
        const y = u ? T + 0.00006 : -0.00006, X0 = xb + m, X1 = W / 2 - m, Z = L / 2 - m, d = [0, u ? 1 : -1, 0]; for (const [a, b, c, e] of [[X0, X1, -Z, -Z + w], [X0, X1, Z - w, Z], [X0, X0 + w, -Z + w, Z - w], [X1 - w, X1, -Z + w, Z - w]]) E.push(grid([[[a, y, c], [b, y, c]], [[a, y, e], [b, y, e]]], { dir: d, ao: () => ao })); }
      const x1 = W / 2 - 0.0036, y0 = tb - 0.0004, y1 = T - y0, zh = L / 2 - 0.0034, st = [0, 0.10, 0.35, 0.65, 0.90, 1], ao = [0.42, 0.85, 1, 1, 0.85, 0.42];   // the pages: a straight head and tail, a hollow fore edge
      for (const z of [-1, 1]) G.push(grid([xs + 0.001, x1].map(x => st.map(t => [x, y0 + (y1 - y0) * t, z * zh])), { dir: [0, 0, z], ao: (r, c) => ao[c] }));
      G.push(grid([-1, 1].map(z => st.map(t => [x1 - 0.0030 * (1 - Math.pow(2 * t - 1, 2)), y0 + (y1 - y0) * t, z * zh])), { dir: [1, 0, 0], ao: (r, c) => ao[c] }));
      BOOK = [P(metres(merge(E)), 'leather', '#ffffff', { rough: 0.42, metal: 0 }), P(sheets(merge(G)), 'gilt', '#ffffff', { rough: 0.34, metal: 1 })]; return GEO.items.book();
    }
  };
  GEO.props = { grid, creases, sharp, turn, bend, tube, rod, mould, run, flat, cbox, rrect, oval, loft, ball, rose, poly, prism, face, mv, merge, part: P, brass, steel, paint, marble, plaster, china, linen, shade, def };
})();
