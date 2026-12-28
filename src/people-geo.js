// Body shapes for people. Included in the app just before npc.js.
// Every shape is in the frame of the bone it hangs on, in metres for a body of 1.72 m: limbs hang down (-y) from their
// joint, the body faces -z, +x is its right-hand side. Attributes: position, normal, color (tint, multiplies the
// person's own colour) and ao (1 open .. 0 shaded).
const PG = (function () {
  const TAU = Math.PI * 2;
  // ---------- a lofted shape: rings [y, rx, rz, cx, cz, ao] from top to bottom with n corners (corner 0 = front), optional pointed ends ----------
  function loft(rings, n, o) {
    o = o || {}; const P = [], A = [], C = [], I = [], off = o.off || 0;
    const v = (x, y, z, a, c) => { P.push(x, y, z); A.push(a == null ? 1 : a); c = c || [1, 1, 1]; C.push(c[0], c[1], c[2]); return P.length / 3 - 1; };
    const f = rings[0], l = rings[rings.length - 1];
    const top = o.top != null ? v(f[3] || 0, o.top, f[4] || 0, f[5], o.tint && o.tint(-1, 0)) : -1, base = P.length / 3;
    rings.forEach((r, i) => { for (let k = 0; k < n; k++) { const a = (k + off) / n * TAU; let x = (r[3] || 0) + Math.sin(a) * r[1], y = r[0], z = (r[4] || 0) - Math.cos(a) * r[2]; const m = o.mod && o.mod(i, k, x, y, z); if (m) { x = m[0]; y = m[1]; z = m[2]; } v(x, y, z, r[5], o.tint && o.tint(i, k)); } });
    const bot = o.bot != null ? v(l[3] || 0, o.bot, l[4] || 0, o.botAo != null ? o.botAo : l[5], o.tint && o.tint(rings.length, 0)) : -1, last = base + (rings.length - 1) * n;
    for (let k = 0; k < n; k++) {
      const k1 = (k + 1) % n; if (top >= 0) I.push(top, base + k1, base + k); if (bot >= 0) I.push(bot, last + k, last + k1);
      for (let i = 0; i < rings.length - 1; i++) { const a = base + i * n + k, b = base + i * n + k1, c = a + n, d = b + n; I.push(a, b, d, a, d, c); }
    }
    return geo(P, I, A, C);
  }
  function geo(P, I, A, C) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    const n = P.length / 3; g.setAttribute('color', new THREE.Float32BufferAttribute(C || new Float32Array(n * 3).fill(1), 3)); g.setAttribute('ao', new THREE.Float32BufferAttribute(A || new Float32Array(n).fill(1), 1)); return occ(g);
  }
  function occ(g) { const a = g.attributes.ao, o = new Float32Array(a.count); for (let i = 0; i < o.length; i++) o[i] = 1 - a.array[i]; g.setAttribute('occ', new THREE.BufferAttribute(o, 1)); return g; }   // what the look module reads
  // join shapes into one (indexed); col = flat tint for a whole shape
  function join(list) {
    const P = [], N = [], A = [], C = [], I = []; let o = 0;
    list.forEach(it => { const g = it.geo || it, c = it.col, a = g.attributes, n = a.position.count; for (let i = 0; i < n * 3; i++) { P.push(a.position.array[i]); N.push(a.normal.array[i]); } for (let i = 0; i < n; i++) { A.push(a.ao ? a.ao.array[i] : 1); for (let k = 0; k < 3; k++) C.push((a.color ? a.color.array[i * 3 + k] : 1) * (c ? c[k] : 1)); }
      if (g.index) for (let i = 0; i < g.index.count; i++) I.push(g.index.array[i] + o); else for (let i = 0; i < n; i++) I.push(i + o); o += n; });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('ao', new THREE.Float32BufferAttribute(A, 1)); g.setIndex(I); return occ(g);
  }
  function box(w, h, d, x, y, z) { return new THREE.BoxGeometry(w, h, d).translate(x || 0, y || 0, z || 0); }
  // ---------- the light set (everyone further than about 12 m) ----------
  function light() {
    const L = {};
    // trunk: [y above the hips, half width, half depth, -, z]
    L.torsoM = loft([[0.555, .054, .058, 0, .018, .75], [0.512, .150, .074, 0, .012], [0.42, .182, .104, 0, .004], [0.26, .164, .114, 0, -.002], [0.10, .152, .112, 0, .002], [-0.12, .178, .130, 0, .006, .9]], 8, { bot: -0.10, botAo: .4 });
    L.torsoF = loft([[0.555, .048, .052, 0, .018, .75], [0.512, .134, .068, 0, .012], [0.42, .164, .098, 0, .004], [0.31, .152, .124, 0, -.012], [0.11, .136, .100, 0, .002], [-0.12, .184, .136, 0, .006, .9]], 8, { bot: -0.10, botAo: .4 });
    L.robeM = loft([[0.555, .056, .058, 0, .018, .75], [0.512, .152, .078, 0, .012], [0.41, .186, .114, 0, .002], [0.18, .176, .126, 0, .0], [-0.10, .192, .146, 0, .004, .9]], 8, { bot: -0.10, botAo: .4 });
    L.robeF = loft([[0.555, .050, .052, 0, .018, .75], [0.512, .136, .072, 0, .012], [0.40, .168, .112, 0, -.002], [0.12, .152, .114, 0, .002], [-0.10, .186, .144, 0, .006, .9]], 8, { bot: -0.10, botAo: .4 });
    // head with neck, from the neck joint; the nose is one corner pulled forward
    const head = f => loft([[0.222, .042, .052, 0, .010], [0.168, .0755 * f, .094, 0, .002], [0.098, .069 * f, .086, 0, -.006], [0.058, .054 * f, .066, 0, -.018, .92], [0.022, .030 * f, .036, 0, -.036, .85], [0.004, .050 * f, .052, 0, .012, .6], [-0.05, .056 * f, .056, 0, .018, .7]], 7,
      { top: 0.240, mod: (i, k, x, y, z) => i === 2 && k === 0 ? [0, y - .008, z - .020] : null, tint: (i, k) => i === 3 && k === 0 ? [.90, .72, .70] : null });
    L.headM = head(1); L.headF = head(.94);
    // hair: one cap per style; the lowest ring is the hairline (corner 0 = front)
    const cap = (r, crown, front, side, back) => loft([[0.205, .066 * r, .080 * r, 0, .010], [0.150, .084 * r, .104 * r, 0, .006]], 8, { top: crown, mod: (i, k, x, y, z) => { if (i !== 1) return null; const t = Math.min(k, 8 - k); return [x, [front, front - .004, side, back + .012, back][t], t === 0 ? z + .004 : z]; } });
    L.hairShort = cap(1.09, .250, .182, .118, .064); L.hairSide = cap(1.12, .255, .172, .108, .056);
    L.hairBun = join([L.hairShort, loft([[0.190, .028, .028, 0, .106]], 6, { top: 0.220, bot: 0.158 })]);
    L.hairLong = loft([[0.205, .074, .090, 0, .010], [0.150, .093, .113, 0, .008], [0.03, .086, .060, 0, .052, .8], [-0.10, .070, .034, 0, .080, .7]], 8, { top: 0.250, bot: -0.13, mod: (i, k, x, y, z) => { const t = Math.min(k, 8 - k); return i === 1 ? [x, [.178, .172, .12, .12, .12][t], z] : i > 1 && t < 2 ? [x * .9, y + .03, Math.max(z, .034)] : null; } });
    L.hairBob = loft([[0.205, .076, .092, 0, .008], [0.150, .096, .114, 0, .006], [0.02, .094, .086, 0, .020, .8]], 8, { top: 0.250, bot: -0.005, mod: (i, k, x, y, z) => { const t = Math.min(k, 8 - k); return i === 1 && t < 2 ? [x, .160, z] : i === 2 && t < 2 ? [x * .9, y, Math.max(z, -.010)] : null; } });
    L.hairRing = loft([[0.150, .080, .098, 0, .010], [0.100, .080, .098, 0, .012]], 8, { mod: (i, k, x, y, z) => { const t = Math.min(k, 8 - k); return t < 2 ? [x * .9, .135, Math.max(z, -.012)] : i ? [x, [0, 0, .110, .070, .056][t], z] : null; } });
    L.hairCurly = cap(1.24, .272, .182, .092, .050);
    // arms (5 sides), hands, legs, feet
    L.uarm = loft([[0.022, .038, .044, 0, 0], [-0.07, .049, .053, 0, 0], [-0.285, .040, .042, 0, 0]], 5, { top: 0.040, bot: -0.318 });
    L.fsleeve = loft([[0.0, .041, .043, 0, 0], [-0.13, .042, .043, 0, 0], [-0.238, .038, .040, 0, 0, .8]], 5, { bot: -0.225, botAo: .3 });
    L.farm = loft([[0.0, .037, .040, 0, 0], [-0.07, .038, .041, 0, 0], [-0.25, .022, .027, 0, 0]], 5);
    L.hand = loft([[0.0, .019, .025, 0, 0], [-0.075, .016, .043, 0, -.004], [-0.135, .012, .030, 0, .002]], 4, { off: .5, bot: -0.178 });
    L.thigh = loft([[0.04, .066, .088, 0, .004, .8], [-0.12, .080, .092, 0, .002], [-0.42, .060, .066, 0, -.004]], 6, { bot: -0.475 });
    L.shin = loft([[0.012, .061, .080, 0, .008], [-0.425, .061, .086, -.002, .012, .88]], 6, { off: .5, top: .052 });   // a trouser leg, measured from the detailed ones
    L.shinB = loft([[0.035, .034, .036, 0, -.006], [-0.03, .052, .058, 0, 0], [-0.13, .051, .060, 0, .016], [-0.36, .031, .038, 0, .010], [-0.43, .034, .042, 0, .010]], 6);
    // half a smock: hangs on the thigh, from the hip to below the knee
    L.robe = loft([[0.07, .088, .120, 0, .004], [-0.16, .108, .152, 0, .006], [-0.40, .118, .162, 0, .008], [-0.60, .130, .172, 0, .010]], 7, { bot: -0.545, botAo: .25 });
    // the skirt of a smock on one leg (s: 1 right, -1 left): to the knee on the thigh, below it on the shin with a rounded top, so it stays closed when they sit
    L.skirt = (s, hem) => [loft([[0.03, .094, .118, 0, .004], [-0.16, .108, .126, -.006 * s, .004], [-0.42, .116, .122, -.030 * s, .002]], 6, { off: .5 }), loft([[0.068, .080, .076, -.028 * s, .012], [0, .114, .110, -.030 * s, .014], [-hem, .122, .126, -.036 * s, .010, .92]], 6, { off: .5, top: .090, bot: .03 - hem, botAo: .35 })];
    L.foot = loft([[0.030, .028, .034, 0, .040], [-0.055, .036, .031, 0, .041], [-0.145, .042, .015, 0, .056]], 5, { top: .058, bot: -.188 }).rotateX(Math.PI / 2);
    return L;
  }
  // ---------- books, bowl, blanket ----------
  const BK = { w: .22, h: .305, t: GEO.BOOK.T, ang: .34, y0: -.131 };   // the open book, a little smaller than the closed one so that arms can hold it: one page's width and height; t: thickness of the closed book; how far each cover rises from flat; where its lower edge lies from the point between the hands
  // a printed page: 40 lines of 80 marks that look like print from arm's length and are not letters. Bright white paper
  let prt = null; function printTex() {
    if (prt) return prt; const c = document.createElement('canvas'), W = c.width = 256, H = c.height = 352, g = keptPen(c), r = k => { const v = Math.sin(k * 127.1) * 43758.5453; return v - Math.floor(v); }; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    for (let l = 0, k = 1; l < 40; l++) for (let i = 0; i < 80; i++) { k++; if (r(k) < .012) continue; const x = 27 + i * 2.55, y = 33 + l * 7.3, h = 2.2 + 1.9 * r(k + .3), u = r(k + .7); g.fillStyle = 'rgba(26,26,30,' + (.30 + .5 * r(k + .5)).toFixed(2) + ')'; g.fillRect(x, y + 4.2 - h, .9 + u * .8, h); if (u > .45) g.fillRect(x, y + (u > .7 ? 1.2 : 3.4), 1.9, .8); }
    prt = new THREE.CanvasTexture(pixelsOf(c)); prt.anisotropy = 4; return prt;
  }
  // two materials in one shape: the triangles of `a` first, then those of `b` (groups 0 and 1)
  function pair(a, b) { const n = (a.geo || a).index.count, g = join([a, b]); g.addGroup(0, n, 0); g.addGroup(n, g.index.count - n, 1); return g; }
  // open book, facing +z (the reader): two curved blocks of white pages with gilt edges, on white boards that open in a shallow V
  function openBook(seg, what) { // what: 'pages' (paper, gilt) | 'cover' (leather)
    const S = seg || 8, y0 = BK.y0, y1 = y0 + BK.h, m = .0034, L = () => ({ P: [], C: [], A: [], I: [], U: [] }), pg = L(), ed = L(), cv = L();
    const quad = (l, a, b, c, d, out, col, ao, uv) => { // four corners in a ring; out = which way it faces
      const o = l.P.length / 3, nx = (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]), ny = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]), nz = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
      [a, b, c, d].forEach((p, i) => { l.P.push(p[0], p[1], p[2]); l.C.push(col[0], col[1], col[2]); l.A.push(ao ? ao[i] : 1); l.U.push(...(uv ? uv[i] : [p[0], p[1]])); });
      if (nx * out[0] + ny * out[1] + nz * out[2] > 0) l.I.push(o, o + 1, o + 2, o, o + 2, o + 3); else l.I.push(o, o + 2, o + 1, o, o + 3, o + 2);
    };
    const page = [.985, .985, .98], W1 = [1, 1, 1], F = [0, 0, 1], B = [0, 0, -1], U = [0, 1, 0], D = [0, -1, 0], a0 = y0 + m, a1 = y1 - m;
    // the pages rise from the gutter and fall towards the fore edge
    const ang = BK.ang, zt = u => .010 + .021 * Math.sin(Math.min(1, u * 1.6) * Math.PI / 2) * (1 - .55 * u * u), w = BK.w - .009, xc = u => u * w * Math.cos(ang), zc = u => u * w * Math.sin(ang);
    if (what === 'pages') { for (const s of [-1, 1]) {
      for (let i = 0; i < S; i++) {
        const u0 = i / S, u1 = (i + 1) / S, x0 = s * xc(u0), x1 = s * xc(u1), z0 = zc(u0) + zt(u0), z1 = zc(u1) + zt(u1), b0 = zc(u0) + .001, b1 = zc(u1) + .001, o0 = .55 + .45 * Math.min(1, u0 * 5), o1 = .55 + .45 * Math.min(1, u1 * 5);
        const p0 = .5 + s * (u0 - .5), p1 = .5 + s * (u1 - .5); quad(pg, [x0, a0, z0], [x1, a0, z1], [x1, a1, z1], [x0, a1, z0], F, page, [o0, o1, o1, o0], [[p0, 0], [p1, 0], [p1, 1], [p0, 1]]);
        const eu = [[0, u0 * .008], [0, u1 * .008], [.05, u1 * .008], [.05, u0 * .008]]; quad(ed, [x0, a0, b0], [x1, a0, b1], [x1, a0, z1], [x0, a0, z0], D, W1, [.5, .5, 1, 1], eu); quad(ed, [x0, a1, b0], [x1, a1, b1], [x1, a1, z1], [x0, a1, z0], U, W1, [.5, .5, 1, 1], eu);
      }
      const xe = s * xc(1), ze = zc(1), O = [s, 0, 0]; quad(ed, [xe, a0, ze], [xe, a1, ze], [xe, a1, ze + zt(1)], [xe, a0, ze + zt(1)], O, W1, [.5, .5, 1, 1], [[0, 0], [0, .011], [.03, .011], [.03, 0]]);
    } const g = pair(geo(pg.P, pg.I, pg.A, pg.C), geo(ed.P, ed.I, ed.A, ed.C)); g.setAttribute('uv', new THREE.Float32BufferAttribute(pg.U.concat(ed.U), 2)); return g; }
    for (const s of [-1, 1]) { const O = [s, 0, 0], X = s * BK.w * Math.cos(ang), Z = BK.w * Math.sin(ang), th = .0040, x0 = 0;   // cover board, a little larger than the pages
      quad(cv, [x0, y0, 0], [X, y0, Z], [X, y1, Z], [x0, y1, 0], F, W1, [.5, .85, .85, .5]); quad(cv, [x0, y0, -th], [X, y0, Z - th], [X, y1, Z - th], [x0, y1, -th], B, W1);
      quad(cv, [X, y0, Z], [X, y0, Z - th], [X, y1, Z - th], [X, y1, Z], O, W1); quad(cv, [x0, y0, -th], [X, y0, Z - th], [X, y0, Z], [x0, y0, 0], D, W1); quad(cv, [x0, y1, 0], [X, y1, Z], [X, y1, Z - th], [x0, y1, -th], U, W1);
    }
    const g = geo(cv.P, cv.I, cv.A, cv.C); g.setAttribute('uv', new THREE.Float32BufferAttribute(cv.U, 2)); return g;
  }
  // one leaf while it turns: hinge at x = 0, a gentle curve (the drawing code flips the curve half way)
  function turningPage() { const S = 5, P = [], I = [], W = (BK.w - .009) * .985, C = [], V = []; for (let i = 0; i <= S; i++) { const u = i / S, z = .017 * Math.sin(Math.PI * Math.pow(u, .8)); P.push(u * W, BK.y0 + .006, z, u * W, BK.y0 + BK.h - .006, z); C.push(.985, .985, .98, .985, .985, .98); V.push(u, 0, u, 1); } for (let i = 0; i < S; i++) { const a = i * 2; I.push(a, a + 2, a + 3, a, a + 3, a + 1); } const g = geo(P, I, null, C); g.setAttribute('uv', new THREE.Float32BufferAttribute(V, 2)); return g; }
  // a spoon in the right hand (frame: the hand), from the fingers up towards the mouth
  function spoon() { const h = loft([[.075, .0032, .0022, 0, 0], [.02, .0028, .0020, 0, 0], [-.055, .0045, .0024, 0, 0]], 5, { top: .078, bot: -.058 }), b = loft([[.0, .008, .003, 0, 0], [-.012, .0165, .0065, 0, .001], [-.030, .0190, .0085, 0, .002], [-.046, .0120, .0060, 0, .001]], 7, { top: .004, bot: -.053 }); b.translate(0, -.055, 0); return join([h, b]); }
  // soft shadow on the floor under people (alpha picture, drawn on a flat quad)
  function shadowTex() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = keptPen(c); if (g.createRadialGradient) { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); [[0, .80], [.25, .62], [.5, .32], [.75, .10], [1, 0]].forEach(([p, a]) => r.addColorStop(p, 'rgba(0,0,0,' + a + ')')); g.fillStyle = r; g.fillRect(0, 0, 64, 64); } const x = new THREE.Texture(pixelsOf(c)); x.minFilter = x.magFilter = THREE.LinearFilter; x.generateMipmaps = false; x.needsUpdate = true; return x; }
  // the closed book of the library (GEO.items.book, props.js), standing: spine along y at the -x side, centred. Groups: 0 leather, 1 gilt
  function closedBook() {
    const q = GEO.items.book().map(p => { const g = p.geo.rotateX(Math.PI / 2).translate(0, 0, -BK.t / 2), n = g.attributes.position.count; g.setIndex(Array.from({ length: n }, (_, i) => i)); return g; }), g = pair(q[0], q[1]), U = []; q.forEach(p => U.push(...p.attributes.uv.array)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return g;
  }
  function lathe(pr, n, col) { const g = new THREE.LatheGeometry(pr.map(p => new THREE.Vector2(p[0], p[1])), n); g.computeVertexNormals(); return col ? { geo: g, col } : g; }
  function bowl(n) {
    const g = lathe([[.026, 0], [.030, .004], [.052, .018], [.070, .044], [.074, .058], [.071, .058], [.066, .044], [.046, .022], [0.0005, .018]], n), food = lathe([[.063, .042], [.030, .045], [.0005, .046]], n, [.72, .52, .30]);
    return join([g, food]);
  }
  function lightBlanket() { // over a lying body: x across the bed, y from the feet (0) to the chest (1), +z towards the mattress
    const ys = [0, .06, .30, .62, .88, 1], xs = [-.50, -.485, -.27, -.13, 0, .13, .27, .485, .50], P = [], I = [], A = [];
    const top = (x, y) => { const b = Math.max(0, 1 - Math.pow(Math.abs(x) / .30, 2.2)), feet = Math.exp(-Math.pow((y - .05) / .07, 2)) * .10 * Math.max(0, 1 - Math.pow(Math.abs(x) / .2, 2)); return -(.04 + b * (.065 + .085 * smooth01((y - .25) / .45)) + feet); };
    ys.forEach(y => xs.forEach((x, i) => { const e = i === 0 || i === xs.length - 1; P.push(x, y, e ? .10 : top(x, y)); A.push(e ? .7 : 1); }));
    const n = xs.length; for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; I.push(a, c, d, a, d, b); }
    return geo(P, I, A);
  }
  const smooth01 = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
  return { loft, geo, join, box, lathe, light, openBook, turningPage, printTex, spoon, shadowTex, closedBook, bowl, lightBlanket, BK, smooth01 };
})();
// ---------- the detailed set (people within about 12 m): skinned bodies from src/people-mesh.js (made by tools/people) ----------
const PN = (function () {
  const B = { TOR: 0, CHE: 1, NKH: 2, HEA: 3, AL: 4, AR: 13, LL: 22, LR: 28, EYL: 34, EYR: 35, LDL: 36, LDR: 37, SFL: 38, SFR: 39, SBL: 40, SBR: 41, HML: 42, HMR: 43, CUR: 44, N: 45 };   // arm: shoulder half, upper, elbow half, fore, twist, hand, fingers, finger ends, thumb. leg: hip half, thigh, knee half, shin, ankle half, foot. SF, SB: the front and back of a skirt below the knee
  const R = { A: 0.6108652, G: 0.1047198, UA: .29, FA: .25, TH: .43, SH: .42, NY: .56, SY: .468, HX: .085, SX: [.178, .160], F1: [-.0005, -.0878, 0], F2: [-.0105, -.1310, .001], T1: [-.010, -.045, -.036], EYE: [.0312, .6832, -.0690] };
  let P = null;
  function pieces() {
    if (P) return P; P = {}; if (typeof PEOPLE_BIN === 'undefined') return P; const s = atob(PEOPLE_BIN), u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i);
    const dv = new DataView(u.buffer); let o = 4; const cut = n => { const a = u.buffer.slice(o, o + n); o += n; return a; };
    for (let k = dv.getInt32(0, true); k > 0; k--) {
      let name = ''; for (let i = 0; i < 16; i++) if (u[o + i]) name += String.fromCharCode(u[o + i]); o += 16; const h = new Int32Array(cut(16)), bb = new Float32Array(cut(24)), nv = h[0], nt = h[1], q = new Uint16Array(cut(nv * 6)), nn = new Int8Array(cut(nv * 3)), ao = new Uint8Array(cut(nv)), bi = new Uint8Array(cut(nv * 4)), bw = new Uint8Array(cut(nv * 4)), uv = h[2] ? new Uint16Array(cut(nv * 4)) : null, idx = new Uint16Array(cut(nt * 6)), p = new Float32Array(nv * 3);
      for (let i = 0; i < nv * 3; i++) p[i] = bb[i % 3] + q[i] / 65535 * (bb[3 + i % 3] - bb[i % 3]); P[name] = { name, nv, nt, mirror: !!h[3], p, n: nn, ao, bi, bw, uv, idx };
    }
    return P;
  }
  const S01 = PG.smooth01, G2 = x => Math.exp(-x * x);
  // eyeballs, lids (they close by turning about the eye) and a small light point, as loose triangles in the trunk frame
  function eyes(iris, skin) {
    const P = [], N = [], C = [], BI = [], I = [], [ex, ey, ez] = R.EYE, r = .0121;
    for (const s of [-1, 1]) {
      const ring = (deg, col, n, rr) => { const o = P.length / 3, a = deg * Math.PI / 180; for (let k = 0; k < n; k++) { const t = k / n * 6.28319, x = Math.sin(a) * Math.cos(t), y = Math.sin(a) * Math.sin(t), z = -Math.cos(a); P.push(s * ex + x * (rr || r), ey + y * (rr || r), ez + z * (rr || r)); N.push(x, y, z); C.push(...col); BI.push(s < 0 ? B.EYL : B.EYR); } return o; };
      const n = 8, dark = iris.map(v => v * .45), c0 = ring(0, [.03, .025, .025], 1), a = ring(12, [.03, .025, .025], n), b = ring(12, iris, n), c = ring(26.5, dark, n), d = ring(27.5, [.84, .80, .76], n), e = ring(66, [.70, .60, .56], n);
      for (let k = 0; k < n; k++) { const k1 = (k + 1) % n; I.push(c0, a + k1, a + k); for (const [u, v] of [[b, c], [d, e]]) I.push(u + k, u + k1, v + k1, u + k, v + k1, v + k); }
      { const o = P.length / 3, q = 5, ax = -.17, ay = .20; for (let k = 0; k < q; k++) { const t = k / q * 6.28319, x = ax + .055 * Math.cos(t), y = ay + .055 * Math.sin(t), z = -Math.sqrt(1 - x * x - y * y), m = r * 1.012; P.push(s * ex + x * m, ey + y * m, ez + z * m); N.push(0, .5, -.866); C.push(1.25, 1.25, 1.25); BI.push(s < 0 ? B.EYL : B.EYR); } for (let k = 1; k < q - 1; k++) I.push(o, o + k + 1, o + k); }
      { const o = P.length / 3, m = 6, E = [26, 31, 58, 104], rl = .01262; E.forEach((el, j) => { for (let k = 0; k <= m; k++) { const f = (k / m * 2 - 1) * 1.12, t = el * Math.PI / 180, x = Math.sin(f), y = Math.cos(f) * Math.sin(t), z = -Math.cos(f) * Math.cos(t); P.push(s * ex + x * rl, ey + y * rl, ez + z * rl); N.push(x, y, z); C.push(...(j < 2 ? [skin[0] * .26, skin[1] * .22, skin[2] * .20] : [skin[0] * .95, skin[1] * .88, skin[2] * .86])); BI.push(s < 0 ? B.LDL : B.LDR); } });
        for (let j = 0; j < 3; j++) for (let k = 0; k < m; k++) { const u = o + j * (m + 1) + k, v = u + 1, w = u + m + 1, x = w + 1; I.push(u, x, v, u, w, x); } }
    }
    for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]].map(v => v * 3), ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; if ((uy * vz - uz * vy) * N[a] + (uz * vx - ux * vz) * N[a + 1] + (ux * vy - uy * vx) * N[a + 2] < 0) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } }
    return { P, N, C, BI, I };
  }
  // The baked shade of the neck, nape and upper chest was worked out under a smock whose collar lay just there; the gowns that are worn lie a little elsewhere, and what was under
  // the cloth then shows now as a brown spot. So no point of that skin is darker than what an open collar gives (y: above the neck joint at .56; over the chin the face keeps its own)
  const NECK_DARK = .38, neckShade = (o, y) => Math.min(o, NECK_DARK + (1 - NECK_DARK) * S01((y - R.NY - .005) / .025));
  const hemOf = q => { if (!q) return 0; if (q.hem == null) { q.hem = 0; for (let i = 1; i < q.nv * 3; i += 3) q.hem = Math.min(q.hem, q.p[i]); } return q.hem; };   // what a skirt hides of the legs is kept thin, so it cannot show through the cloth
  // one person's body: pieces joined, fitted to their proportions, coloured. look: see npcLook()
  function build(k) {
    const Q = k.sub ? Object.assign({}, pieces(), k.sub) : pieces(), parts = [], F = k.fem ? 'F' : 'M', add = (n, g, col, o) => { if (Q[n]) { parts.push(Object.assign({ q: Q[n], g, col, side: 1 }, o || {})); if (Q[n].mirror) parts.push(Object.assign({ q: Q[n], g, col, side: -1 }, o || {})); } };
    add('head' + F, 0, k.skin, { head: 1 }); add((k.sleeve ? 'hand' : 'arm') + F, 0, k.skin, { start: k.sleeve ? .472 : .145 }); /* start, hem: where the skin begins inside the cloth; it fades to black there */ add(k.bare ? 'leg' : 'foot', 0, k.skin, k.bare ? { hem: hemOf(Q[k.wear[k.wear.length - 1][0]]) } : { start: .69 });
    k.wear.forEach(w => add(w[0], 1, w[1], { skirt: /smock|tunic|skirt|shirt/.test(w[0]), under: /trousers|skirt/.test(w[0]) })); for (const e of k.extra || []) for (const side of e.q.mirror ? [1, -1] : [1]) parts.push(Object.assign({ q: e.q, g: e.g, col: e.col, side, fin: e.fin }, e.o));   /* over the smock (lobby-look.js) */ if (k.hair && Q['hair' + k.hair]) add('hair' + k.hair, 2, k.hairCol, { hair: 1 }); add('brow' + F, 2, k.brow, { hair: 2 }); if (k.beard) add('beard', 2, k.hairCol, { hair: 2 });
    const ey = eyes(k.iris, k.skin); let nv = ey.P.length / 3, ni = ey.I.length; parts.forEach(p => { nv += p.q.nv; ni += p.q.nt * 3; });
    if (k.bare && !k.tuck) { nv += 500; ni += 1500; }   // the points of the hem about the bare thighs
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), occ = new Float32Array(nv), uv = new Float32Array(nv * 2), bi = new Uint8Array(nv * 4), bw = new Uint8Array(nv * 4), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), grp = [[], [], []], fin = k.extra ? new Uint8Array(nv * 3) : null;   // fin: gloss, roughness, metal, where a thing is not cloth
    const sx0 = R.SX[k.fem], hv = k.heavy, dS = k.shX - sx0, dH = k.hipX - R.HX, ca = Math.cos(R.A), sa = Math.sin(R.A), cg = Math.cos(R.G), sg = Math.sin(R.G), fc = k.face; let o = 0, io = 0;
    const white = (.985 + k.fem) / 2;
    const up = [], made = new Map(), cloth = parts.find(p => p.g === 1).col;
    // a new point between the points a and b (t: how far towards b), pushed out along its normal; cl: it is cloth
    const point = (a, b, t, out, cl) => { const key = a + ' ' + b + ' ' + t + ' ' + out + ' ' + cl; let v = made.get(key); if (v != null) return v; v = o++; made.set(key, v); const mix = (A_, n) => { for (let j = 0; j < n; j++) A_[v * n + j] = A_[a * n + j] * (1 - t) + A_[b * n + j] * t; };
      mix(pos, 3); mix(nor, 3); mix(col, 3); mix(occ, 1); mix(uv, 2); const w = new Map(); for (const [x, f] of [[a, 1 - t], [b, t]]) for (let j = 0; j < 4; j++) if (bw[x * 4 + j] && f) w.set(bi[x * 4 + j], (w.get(bi[x * 4 + j]) || 0) + bw[x * 4 + j] * f);
      [...w].sort((x, y) => y[1] - x[1]).slice(0, 4).forEach(([bone, f], j) => { bi[v * 4 + j] = bone; bw[v * 4 + j] = Math.round(f); });
      const l = Math.hypot(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]) || 1; for (let j = 0; j < 3; j++) { nor[v * 3 + j] /= l; pos[v * 3 + j] += nor[v * 3 + j] * out; } if (cl) { col.set(cloth, v * 3); occ[v] = .04; uv[v * 2] = white; uv[v * 2 + 1] = .98; } return v; };
    // One triangle of a bare leg. Above the line HEM the smock lies round the thigh: the same surface a little further out, in
    // the colour of the cloth, so that the thigh can never come through it, with an edge turned in to the skin: one clean ring.
    const HEM = -.14, thigh = (q, i0, i1, i2, base, s) => { const I_ = [i0, i1, i2], d = I_.map(v => q.p[v * 3 + 1] - HEM); if (Math.min(q.p[i0 * 3 + 1], q.p[i1 * 3 + 1], q.p[i2 * 3 + 1]) <= -.30 && d.every(x => x <= 0)) return false;
      const over = [], under = [], cut = []; for (let j = 0; j < 3; j++) { const a = I_[j] + base, b = I_[(j + 1) % 3] + base, da = d[j], db = d[(j + 1) % 3];
        if (da > 0) over.push(point(a, a, 0, .007, 1)); else under.push(a);
        if ((da > 0) !== (db > 0)) { const lo = a < b ? a : b, hi = a < b ? b : a, t = Math.round((a < b ? da / (da - db) : db / (db - da)) * 1000) / 1000, c = point(lo, hi, t, .010, 1), k_ = point(lo, hi, t, 0, 0); over.push(c); under.push(k_); cut.push([c, k_]); } }
      const fan = (L, to) => { for (let j = 2; j < L.length; j++) to.push(L[0], s < 0 ? L[j] : L[j - 1], s < 0 ? L[j - 1] : L[j]); };
      fan(over, up);
      if (cut.length === 2) { const [[c0, k0], [c1, k1]] = cut; up.push(c0, c1, k1, c0, k1, k0, c0, k1, c1, c0, k0, k1); }
      if (under.length) fan(under, up); return true; };
    // a smock over legs that stand further apart or are stronger than the ones it was cut for: from the hips down it is made wider, at each height just so much that it hangs 12 mm clear of this person's own legs, 32 at the hem, which swings by a bone of its own
    const legs = [], STEP = .02, NB = 48; let room = null; const roomFor = (q, base) => {
      const A = new Float32Array(NB), F = new Float32Array(NB).fill(9), K = new Float32Array(NB).fill(-9), T = [0, 1, 2].map(() => new Float32Array(NB)), bin = y => Math.max(0, Math.min(NB - 1, Math.round(-y / STEP))), M = .012;
      for (let i = 0; i < q.nv; i++) { const y = q.p[i * 3 + 1]; if (y > -.04) continue; const b = bin(y), v = (base + i) * 3; A[b] = Math.max(A[b], Math.abs(pos[v])); F[b] = Math.min(F[b], pos[v + 2]); K[b] = Math.max(K[b], pos[v + 2]); }
      const full = []; for (let b = 0; b < NB; b++) if (A[b] > .05 && K[b] - F[b] > .08) full.push(b); if (full.length < 2) return null;
      for (let b = 0; b < NB; b++) { if (full.includes(b)) continue; const lo = full.filter(x => x < b).pop(), hi = full.find(x => x > b), l = lo == null ? hi : lo, h = hi == null ? lo : hi, t = h === l ? 0 : (b - l) / (h - l); for (const W of [A, F, K]) W[b] = W[l] * (1 - t) + W[h] * t; }
      const last = full[full.length - 1], low = q.hem || 0; for (const [Q_, at] of legs) for (let i = 0; i < Q_.nv; i++) { const y = Q_.p[i * 3 + 1]; if (y > -.15 || y < low - .012) continue; const b = Math.min(last, bin(y)), v = (at + i) * 3, x = Math.abs(pos[v]), z0 = (F[b] + K[b]) / 2, c = (K[b] - F[b]) / 2, z = pos[v + 2] - z0, m = M + .020 * S01((low + .12 - y) / .10), round = e => Math.sqrt(Math.max(.3, 1 - e * e));
        T[0][b] = Math.max(T[0][b], (x + m) / round(z / c) / A[b] - 1); const j = z < 0 ? 1 : 2; T[j][b] = Math.max(T[j][b], (Math.abs(z) + m) / round(x / (A[b] * (1 + T[0][b]))) / c - 1); }
      for (const t of T) { for (let b = last + 1; b < NB; b++) t[b] = t[last]; for (let n = 0; n < 5; n++) { const w = t.slice(); for (let b = 1; b < NB - 1; b++) t[b] = Math.max(w[b], (w[b - 1] + w[b + 1]) / 2); } }   // no steps: hollows between two heights are filled
      return { T, F, K }; };
    const widen = (q, base) => { for (let i = 0; i < q.nv; i++) { const y = q.p[i * 3 + 1]; if (y > -.04) continue; const f = Math.min(NB - 1.001, -y / STEP), b = f | 0, t = f - b, at = W => W[b] * (1 - t) + W[b + 1] * t, on = S01((-y - .04) / .10), v = (base + i) * 3, z0 = (at(room.F) + at(room.K)) / 2, kx = 1 + at(room.T[0]) * on, z = pos[v + 2] - z0, kz = 1 + at(room.T[z < 0 ? 1 : 2]) * on; pos[v] *= kx; pos[v + 2] = z0 + z * kz; const nx = nor[v] / kx, nz = nor[v + 2] / kz, l = Math.hypot(nx, nor[v + 1], nz) || 1; nor[v] = nx / l; nor[v + 1] /= l; nor[v + 2] = nz / l; } };
    for (let g = 0; g < 3; g++) { const start = io; for (const p of parts) { if (p.g !== g) continue; const q = p.q, s = p.side, base = o;
        for (let i = 0; i < q.nv; i++, o++) {
          let x = q.p[i * 3] * s, y = q.p[i * 3 + 1], z = q.p[i * 3 + 2], nx = q.n[i * 3] * s, ny = q.n[i * 3 + 1], nz = q.n[i * 3 + 2], wA = 0, wL = 0, wH = 0;
          for (let j = 0; j < 4; j++) { let b = q.bi[i * 4 + j]; const w = q.bw[i * 4 + j]; if (s < 0 && b >= B.AR && b < B.EYL) b -= b < B.LL ? 9 : 6; bi[o * 4 + j] = b; bw[o * 4 + j] = w; if (b >= B.AL && b < B.LL) wA += w / 255; else if (b >= B.LL && b < B.EYL || b >= B.SFL) wL += w / 255; else if (b === B.HEA) wH += w / 255; else if (b === B.NKH) wH += w / 255 * .5; }
          // fit: trunk by width and depth, limbs moved with their joint and made thicker or thinner around their own axis
          const sd = x < 0 ? -1 : 1, y0 = y, belly = hv * G2((y - .07) / .14), X0 = x, Z0 = z; let X = 0, Y = 0, Z = 0; if (p.skirt) wL = 0; const wT = Math.max(0, 1 - wA - wL - wH);
          if (p.under) { const u = .20 * S01((y + .135) / .075); x *= 1 - u; z = .006 + (z - .006) * (1 - u); }   // what the shirt covers sits closer to the body
          if (wT > 0) { let kx = k.sx * (1 + .10 * belly), kz = k.sz * (1 + (z < 0 ? .26 : .06) * belly); if (k.shape) { const S = k.shape, w = S.waist * G2((y0 - .125) / .085), h = S.hip * G2((y0 + .07) / .11); kx *= 1 - w + h; kz *= 1 - .7 * w + .8 * h; if (z < 0) z -= S.bust * G2((y0 - .322) / .055) * G2((Math.abs(X0) - .062) / .046) * S01(-z / .05); } X += wT * x * kx; Y += wT * y; Z += wT * (.004 + (z - .004) * kz); }
          if (wA > 0) { const ax = x * sd - sx0, ay = y - R.SY; let u = ax * ca + ay * sa; const v = -ax * sa + ay * ca, gr = v > -.52 ? k.ga : 1 + (k.ga - 1) * .4; u *= gr; X += wA * sd * (u * ca - v * sa + sx0 + dS); Y += wA * (u * sa + v * ca + R.SY); Z += wA * z * gr; }
          if (wL > 0) { const ax = x * sd - R.HX; let u = ax * cg + y * sg; const thin = p.hem ? S01((y0 - p.hem - .015 + (k.tuck || 0)) / .05) : 0, v = -ax * sg + y * cg, gr = (v > -.80 ? k.gl : 1 + (k.gl - 1) * .4) * (k.tuck ? 1 : 1 - .24 * thin); if (k.tuck && z < 0) z *= 1 - .30 * thin;   /* a player is also seen crouched, from behind: only the knees draw back */ u *= gr; X += wL * sd * (u * cg - v * sg + R.HX + dH); Y += wL * (u * sg + v * cg); Z += wL * z * gr; }
          if (wH > 0) { // the face: jaw, cheeks, nose and chin differ a little from person to person
            let a = x, b = y - R.NY, c = z; if (!p.hair || p.hair === 2) { const front = S01((-c - .02) / .05), low = S01((.082 - b) / .05); a *= 1 + fc.jaw * low * S01((b + .02) / .02) + (.035 * hv + fc.cheek) * G2((b - .062) / .034) * front; const nz_ = G2(a / .020) * G2((b - .090) / .026) * S01((-c - .080) / .02); c -= fc.nose * .006 * nz_; a *= 1 + fc.nosew * nz_; b -= fc.chin * .005 * S01((.040 - b) / .03) * front; if (fc.smile != null) { const m = Math.abs(a), mouth = G2((m - .0225) / .0085) * G2((b - .0560) / .0090) * front; if (p.hair === 2 && b > .125) { const u_ = Math.max(0, Math.min(1, (m - .0125) / .0365)), mid = .1452 + .0052 * Math.sin(u_ * 2.2) - .0052 * u_ * u_; b = mid + (b - mid) * fc.thick + .0032 * fc.lift + .0036 * fc.tilt * (u_ - .45); c -= .0006 * fc.lift; }   /* the brows: thick or fine, high or low, their outer ends up or down */ else { const tip = G2(a / .013) * G2((b - .087) / .013) * front, lips = G2(a / .017) * G2((b - .0540) / .0085) * front; b += .0036 * fc.smile * mouth + .0030 * fc.tip * tip; if (fc.age) { b -= .0030 * fc.age * G2((m - .040) / .013) * G2((b - .048) / .014) * front; c += .0022 * fc.age * G2((m - .044) / .012) * G2((b - .074) / .012) * front; } a *= 1 + .07 * fc.smile * G2((b - .0560) / .010) * front; c -= .0017 * Math.max(0, fc.smile) * G2((m - .041) / .014) * G2((b - .080) / .013) * front + .0016 * fc.lips * lips + .0024 * fc.bump * G2(a / .009) * G2((b - .113) / .012) * front; } } } else { const t = 1 + k.vol; a *= t; c = .006 + (c - .006) * t; b = .150 + (b - .150) * (b > .150 ? t : 1); }
            if (!p.hair) c *= 1 - .20 * S01((-.040 - b) / .05) * S01(c / .03);   /* the nape goes in under the collar */ const neck = 1 + (.10 * hv + (k.neck || 0)) * S01((.02 - b) / .05); X += wH * a * neck; Y += wH * (b + R.NY); Z += wH * c * neck; }
          pos[o * 3] = X; pos[o * 3 + 1] = Y; pos[o * 3 + 2] = Z; if (wT > .3) { nx /= k.sx; nz /= k.sz; } const nl = 1 / (Math.hypot(nx, ny, nz) || 1); nor[o * 3] = nx * nl; nor[o * 3 + 1] = ny * nl; nor[o * 3 + 2] = nz * nl;
          const ao = q.ao[i] / 255; occ[o] = 1 - (g === 2 ? .25 + .75 * ao : g === 0 && !p.head ? .30 + .70 * ao : g === 1 ? Math.pow(ao, 1.25) : ao); let cr = p.col[0], cgn = p.col[1], cb = p.col[2];
          if (g === 0 && !p.head) { if (p.hem) occ[o] = k.tuck ? occ[o] * .5 : Math.max(occ[o], .45 * S01((y0 - p.hem - .05) / .12)); else if (p.start) { const t = p.start < .6 ? Math.hypot(Math.abs(X0) - sx0, y0 - R.SY) : -y0; occ[o] = Math.max(occ[o], 1 - S01((t - p.start) / .05)); } const tip = y0 < -.80 ? S01((-y0 - .84) / .06) : Math.abs(X0) > .4 ? S01((-y0 - .02) / .12) : 0; cr *= 1 - .01 * tip; cgn *= 1 - .055 * tip; cb *= 1 - .065 * tip; }   // hands and feet a little redder
          if (p.plain) { const m = 1 + .03 * Math.sin(X0 * 41 + y0 * 17) * Math.sin(Z0 * 37 + y0 * 9); cr *= m; cgn *= m; cb *= m; } else if (g === 1) { const wear = p.skirt ? .10 * S01((-y0 - .38) / .22) : 0, m = 1 + .035 * Math.sin(X0 * 41 + y0 * 17 + k.ph) * Math.sin(Z0 * 37 + y0 * 9); cr *= m * (1 - wear * .7); cgn *= m * (1 - wear); cb *= m * (1 - wear * 1.25); }
          else if (g === 2) { const m = 1 + .09 * Math.sin(Math.atan2(X0, Z0 - .02) * 23 + y0 * 14) + .05 * Math.sin(X0 * 310 + Z0 * 170); cr *= m; cgn *= m; cb *= m; }
          if (p.head) occ[o] = neckShade(occ[o], y0);
          if (p.head && fc.age && z < -.04) { const m = Math.abs(X0), e = y0 - R.NY, on = S01((e - .046) / .010) * S01((.092 - e) / .010); occ[o] = Math.min(1, occ[o] + fc.age * (.40 * G2((m - .018 - (.088 - e) * .42) / .0055) * on + .32 * G2((m - .031) / .012) * G2((e - .1075) / .0050))); }   // older: a line from the nose to the mouth, shade under the eyes
          if (p.fin) for (let j = 0; j < 3; j++) fin[o * 3 + j] = p.fin[j] * 255; col[o * 3] = cr; col[o * 3 + 1] = cgn; col[o * 3 + 2] = cb; if (q.uv) { uv[o * 2] = (Math.min(.992, .003 + q.uv[i * 2] / 65535 * .994) + k.fem) / 2; uv[o * 2 + 1] = q.uv[i * 2 + 1] / 65535 * .994 + .003; } else { uv[o * 2] = white; uv[o * 2 + 1] = .98; }
        }
        if (k.tuck && k.bare) { if (p.hem) legs.push([q, base]); else if (p.skirt && legs.length) { if (!room) room = roomFor(q, base); if (room) widen(q, base); } }
        for (let i = 0; i < q.nt; i++) { const i0 = q.idx[i * 3], i1 = q.idx[i * 3 + 1], i2 = q.idx[i * 3 + 2], a = i0 + base, b = i1 + base, c = i2 + base;
          // skin that is always under the smock is not drawn at all: the upper arm down to just inside the sleeve. The thighs are only bare at the railing: a group of their own
          if (k.bare && p.head && [i0, i1, i2].every(v => { const y = q.p[v * 3 + 1]; return y < (k.tuck ? .425 : .470) || y < (k.tuck ? .490 : .535) && Math.hypot(q.p[v * 3] / .086, (q.p[v * 3 + 2] + .006) / .092) > 1.12; })) continue;   // the chest and shoulders under the collar
          if (k.bare && g === 0 && !p.head) { if (!p.hem && p.start < .3 && [i0, i1, i2].every(v => Math.hypot(Math.abs(q.p[v * 3]) - sx0, q.p[v * 3 + 1] - R.SY) < .175)) continue; if (p.hem && (k.tuck ? [i0, i1, i2].every(v => q.p[v * 3 + 1] > -.20) : thigh(q, i0, i1, i2, base, s))) continue; }   // (k.tuck: a player, who never sits at the railing: the thighs are always covered)
          idx[io++] = a; idx[io++] = s < 0 ? c : b; idx[io++] = s < 0 ? b : c; } }
      if (g === 0) { const base = o; for (let i = 0; i < ey.P.length / 3; i++, o++) { for (let j = 0; j < 3; j++) { pos[o * 3 + j] = ey.P[i * 3 + j]; nor[o * 3 + j] = ey.N[i * 3 + j]; col[o * 3 + j] = ey.C[i * 3 + j]; } occ[o] = ey.BI[i] < B.LDL ? .22 : .05; uv[o * 2] = white; uv[o * 2 + 1] = .98; bi[o * 4] = ey.BI[i]; bw[o * 4] = 255; } for (const i of ey.I) idx[io++] = i + base; }
      grp[g] = [start, io - start]; }
    if (up.length) { idx.set(up, io); grp[3] = [io, up.length]; }
    { // and no point of that skin stands out darker than the skin around it: none is more than a step above the middle one of its neighbours (three times over, for the neighbour of a neighbour)
      const near = new Map(), join = (a, b) => { let l = near.get(a); if (!l) near.set(a, l = new Set()); l.add(b); };
      for (let t = grp[0][0], end = t + grp[0][1]; t < end; t += 3) for (let j = 0; j < 3; j++) { const a = idx[t + j], b = idx[t + (j + 1) % 3]; join(a, b); join(b, a); }
      for (let pass = 0; pass < 3; pass++) for (const [v, l] of near) { const y = pos[v * 3 + 1]; if (y < .43 || y > .575 || Math.abs(pos[v * 3]) > .22) continue; const o = [...l].map(u => occ[u]).sort((a, b) => a - b); occ[v] = Math.min(occ[v], o[o.length >> 1] + .18); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('occ', new THREE.BufferAttribute(occ, 1)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('skinIndex', new THREE.BufferAttribute(bi, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(bw, 4, true)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); if (fin) geo.setAttribute('fin', new THREE.BufferAttribute(fin, 3, true)); grp.forEach((g, i) => { if (g[1]) geo.addGroup(g[0], g[1], i); });
    return { geo, tris: ni / 3, inv: restInverse(k), k };
  }
  // the resting skeleton of this person, inverted (column-major 4x4 per bone)
  function restInverse(k) {
    const out = new Float32Array(B.N * 16), m = new THREE.Matrix4(), rz = new THREE.Matrix4(), v = new THREE.Vector3(), set = (b, rot, x, y, z) => { m.makeRotationZ(rot).setPosition(x, y, z).invert().toArray(out, b * 16); };
    set(B.TOR, 0, 0, 0, 0); set(B.CHE, 0, 0, 0, 0); set(B.NKH, 0, 0, R.NY, 0); set(B.HEA, 0, 0, R.NY, 0);
    for (const s of [-1, 1]) {
      const a = s < 0 ? B.AL : B.AR, l = s < 0 ? B.LL : B.LR, at = (rot, x0, y0, p) => { rz.makeRotationZ(rot); v.set(p[0] * s, p[1], p[2]).applyMatrix4(rz); return [x0 + v.x, y0 + v.y, v.z]; }, A = s * R.A, L = s * R.G, S = p => at(A, s * k.shX, R.SY, p), H = p => at(L, s * k.hipX, 0, p);
      set(a, A, ...S([0, 0, 0])); set(a + 1, A, ...S([0, 0, 0])); for (const j of [2, 3, 4]) set(a + j, A, ...S([0, -R.UA, 0])); const w = -R.UA - R.FA; set(a + 5, A, ...S([0, w, 0])); set(a + 6, A, ...S([R.F1[0], w + R.F1[1], R.F1[2]])); set(a + 7, A, ...S([R.F2[0], w + R.F2[1], R.F2[2]])); set(a + 8, A, ...S([R.T1[0], w + R.T1[1], R.T1[2]]));
      set(l, L, ...H([0, 0, 0])); set(l + 1, L, ...H([0, 0, 0])); set(l + 2, L, ...H([0, -R.TH, 0])); set(l + 3, L, ...H([0, -R.TH, 0])); set(l + 4, L, ...H([0, -R.TH - R.SH, 0])); set(l + 5, L, ...H([0, -R.TH - R.SH, 0])); set(s < 0 ? B.SFL : B.SFR, L, ...H([0, 0, 0])); set(s < 0 ? B.SBL : B.SBR, L, ...H([0, 0, 0]));
      for (const b of [s < 0 ? B.EYL : B.EYR, s < 0 ? B.LDL : B.LDR]) set(b, 0, s * R.EYE[0], R.EYE[1], R.EYE[2]);
    }
    return out;
  }
  // the painted part of the faces (lips, lashes, fine shading): one picture for people awake, one for sleepers with their eyes closed
  const faces = [null, null];
  function faceTex(asleep) {
    if (faces[asleep]) return faces[asleep]; const mk = () => { const c = document.createElement('canvas'); c.width = 512; c.height = 384; const g = keptPen(c); g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 384); const x = new THREE.Texture(pixelsOf(c)); x.minFilter = THREE.LinearMipmapLinearFilter; x.magFilter = THREE.LinearFilter; x.anisotropy = 4; x.needsUpdate = true; return x; };
    faces[0] = mk(); faces[1] = mk(); if (typeof PEOPLE_FACE !== 'undefined') { const im = new Image(); im.onload = () => faces.forEach((x, i) => { const c = document.createElement('canvas'); c.width = 512; c.height = 384; keptPen(c).drawImage(im, i * 512, 0, 512, 384, 0, 0, 512, 384); x.image = pixelsOf(c); x.needsUpdate = true; }); im.src = PEOPLE_FACE; } return faces[asleep];
  }
  // a part of the light set (pieces named L...), in the frame of its bone; flip = the left-hand one
  const LC = {};
  function light(name, flip) {
    const key = name + (flip ? '-' : ''); if (LC[key]) return LC[key]; const q = pieces()['L' + name]; if (!q) return null; const P = Array.from(q.p), I = Array.from(q.idx), A = Array.from(q.ao, v => v / 255), s = flip ? -1 : 1; if (flip) { for (let i = 0; i < P.length; i += 3) P[i] *= -1; for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } }
    const C = []; if (/^head/.test(name)) for (let i = 0; i < q.nv; i++) { const x = Math.abs(P[i * 3]), y = P[i * 3 + 1], z = P[i * 3 + 2], ey = G2((x - .031) / .013) * G2((y - .123) / .010) * (z < -.05), li = G2(x / .020) * G2((y - .055) / .008) * (z < -.06); C.push(1 - .55 * ey - .08 * li, 1 - .62 * ey - .30 * li, 1 - .62 * ey - .32 * li); } else for (let i = 0; i < q.nv * 3; i++) C.push(1);
    if (/^head/.test(name)) for (let i = 0; i < q.nv; i++) A[i] = 1 - neckShade(1 - A[i], P[i * 3 + 1] + R.NY);   // (the far heads are in the frame of the neck joint)
    const ge = PG.geo(P, I, A, C), n = ge.attributes.normal; for (let i = 0; i < q.nv; i++) n.setXYZ(i, s * q.n[i * 3] / 127, q.n[i * 3 + 1] / 127, q.n[i * 3 + 2] / 127); return LC[key] = ge;
  }
  // the blanket over a sleeper, with a turned-down linen edge; y runs from the foot end (0) to the chest (1)
  function blanket(name, color) {
    const q = pieces()[name]; if (!q) return null; const C = [], P = Array.from(q.p), A = Array.from(q.ao, v => .25 + .75 * v / 255); const cw = new THREE.Color(color || '#3e4c5e'), wool = [cw.r, cw.g, cw.b], linen = [.95, .93, .89];
    const N = Array.from(q.n, v => v / 127), I = [], Y = .8835, y0 = i => P[i * 3 + 1]; for (let i = 0; i < q.nv; i++) P[i * 3 + 1] = (P[i * 3 + 1] + .985) / 1.365;
    const cut = new Map(), mid = (a, b) => { const k = a < b ? a + '|' + b : b + '|' + a; let v = cut.get(k); if (v == null) { v = P.length / 3; cut.set(k, v); const t = (Y - y0(a)) / (y0(b) - y0(a)); for (let j = 0; j < 3; j++) { P.push(P[a * 3 + j] + (P[b * 3 + j] - P[a * 3 + j]) * t); N.push(N[a * 3 + j] + (N[b * 3 + j] - N[a * 3 + j]) * t); } A.push(A[a] + (A[b] - A[a]) * t); } return v; };
    const side = [[], []]; for (let i = 0; i < q.idx.length; i += 3) { const t = [q.idx[i], q.idx[i + 1], q.idx[i + 2]], up = t.map(v => y0(v) > Y), n = up.filter(Boolean).length; if (n === 0 || n === 3) { side[n ? 1 : 0].push(...t); continue; } const o = up.indexOf(n === 1), a = t[o], b = t[(o + 1) % 3], c = t[(o + 2) % 3], ab = mid(a, b), ac = mid(a, c); side[n === 1 ? 1 : 0].push(a, ab, ac); side[n === 1 ? 0 : 1].push(ab, b, c, ab, c, ac); }
    const P2 = [], N2 = [], A2 = []; side.forEach((L, s) => { const m = new Map(); L.forEach(v => { let k = m.get(v); if (k == null) { k = P2.length / 3; m.set(v, k); const lift = s ? .004 : 0; for (let j = 0; j < 3; j++) { P2.push(P[v * 3 + j] + N[v * 3 + j] * lift); N2.push(N[v * 3 + j]); C.push((s ? linen : wool)[j] * (Math.abs(y0(v) - Y) < .012 ? (s ? .90 : .74) : 1)); } A2.push(A[v]); } I.push(k); }); });
    const ge = PG.geo(P2, I, A2, C); ge.attributes.normal.array.set(N2); return ge;
  }
  return { B, R, pieces, build, faceTex, blanket, light, get ready() { return !!pieces().headM; } };
})();
