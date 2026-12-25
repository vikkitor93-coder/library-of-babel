// =====================================================================
// How a player looks. All of it goes into the four numbers (0..31 each) that the page keeps (mpMe) and the server passes on ("look" in PROTOCOL.md), so the
// server knows nothing of clothes: lookPack(choice) -> four numbers, lookOpen(four numbers) -> choice, or null for the ones of before (figure, skin, hair colour, height),
// which mean the same person as they did. lookPerson() makes the "person" that lobFigure() (lobby-people.js) builds.
// What is worn over the smock (scarf, cap, satchel, apron, slippers, glasses) is shaped here, once, from the bodies' own pieces (people-mesh.js): a strap or an apron lies
// on the very cloth of the smock and hangs on the same bones, so it moves with it and nothing comes through. No materials and no pictures of its own.
// =====================================================================
const LOOKS = {
  FIG: ['Woman', 'Man', 'Slender', 'Sturdy'], H: [1.50, 1.65, 1.80, 1.95], CUT: ['Short', 'Side', 'Bob', 'Long', 'Bun', 'Curly', 'Ring'], CUTNAME: ['Short', 'Parted', 'Bob', 'Long', 'Bun', 'Curls', 'Half bald', 'Bald'],
  CLOTH: ['#efede7', '#7f888f', '#525a69', '#727a6c', '#a8946f', '#8b685e'], CLOTHNAME: ['Linen white', 'Slate', 'Indigo', 'Moss', 'Ochre', 'Brick'],
  TONE: [0, 1, 2, 7, 3, 4, 5], HAIRNAME: ['Black', 'Dark brown', 'Brown', 'Light brown', 'Blond', 'Grey', 'Auburn'],
  MORE: ['Nothing', 'Scarf', 'Cap', 'Satchel', 'Apron', 'Slippers'],
  // the colour of what is worn over it, for each colour of the smock: always one that goes with it
  SCARF: ['#85584e', '#c4b594', '#b3a487', '#d2cab8', '#5c6456', '#d0c6b2'], CAP: ['#62656a', '#4d5359', '#a39b8b', '#4e534b', '#5e5143', '#544845'], APRON: ['#79826f', '#d3cdc0', '#c3bdb0', '#d2ccbe', '#5f5347', '#cfc6b6'], BAG: '#705745', SLIPPER: ['#7a604e', '#836c55', '#7a604e', '#6c5748', '#5d4c3f', '#554b46']
};
// one choice: { fig 0 woman | 1 man | 2 slender | 3 sturdy, beard 0|1 (only the man), skin 0..6 (LOOKS.TONE, from light to dark), cut 0..7 (7: bald), hair 0..6, h 0..3, sleeve 0|1 (long), cloth 0..5, glasses 0|1, more 0..5 }
const lookFix = c => { const n = (v, m) => Math.max(0, Math.min(m, Math.round(+v || 0))), o = { fig: n(c.fig, 3), beard: n(c.beard, 1), skin: n(c.skin, 6), cut: n(c.cut, 7), hair: n(c.hair, 6), h: n(c.h, 3), sleeve: n(c.sleeve, 1), cloth: n(c.cloth, 5), glasses: n(c.glasses, 1), more: n(c.more, 5) }; if (o.fig !== 1) o.beard = 0; if (o.cut === 7) o.hair = 1; return o; };
// The numbers: [f, s, a, b]. An old page takes f % 2 for the figure, s % 8 for the skin: it is right about both nearly always (there is not room enough for all, the rest goes where one skin is left over).
// Apart from these two there is one number of 16 bits, f >> 1 (4), s >> 3 (2), a (5), b (5). It begins at 224: below lie all the looks of before (f < 2, s < 8, a < 7, b < 5)
const LOOK_N = 50 * 4 * 2 * 6 * 2 * 6, LOOK_ROOM = 65536 - 224, LOOK_GAP = LOOK_ROOM - 2 * LOOK_N, LOOK_OVER = LOOK_N - 2 * LOOK_GAP;   // 28800 looks for each of five (woman, slender; man, man with a beard, sturdy) and each skin
const lookPut = (side, skin, i) => { const q = i + 224; return [side | (q >> 12) << 1, skin | (q >> 10 & 3) << 3, q >> 5 & 31, q & 31]; };
function lookPack(c) {
  c = lookFix(c); const hs = c.cut === 7 ? 49 : c.cut * 7 + c.hair, i = ((((hs * 4 + c.h) * 2 + c.sleeve) * 6 + c.cloth) * 2 + c.glasses) * 6 + c.more, tone = LOOKS.TONE[c.skin];
  if (c.fig === 0 || c.fig === 2) return lookPut(1, tone, i + (c.fig ? LOOK_N : 0)); if (c.fig === 1) return lookPut(0, tone, i + (c.beard ? LOOK_N : 0));
  if (i < LOOK_GAP) return lookPut(0, tone, 2 * LOOK_N + i); if (i < 2 * LOOK_GAP) return lookPut(1, tone, 2 * LOOK_N + i - LOOK_GAP); const t = c.skin * LOOK_OVER + i - 2 * LOOK_GAP; return lookPut(t < LOOK_ROOM ? 0 : 1, 6, t % LOOK_ROOM);
}
function lookOpen(l) { // null: a look of before (or numbers that no page of ours sends)
  if (!Array.isArray(l)) return null; const [f, s, a, b] = [0, 1, 2, 3].map(k => Number.isInteger(l[k]) && l[k] >= 0 && l[k] < 32 ? l[k] : 0), side = f & 1, tone = s & 7; let i = ((f >> 1) << 12 | (s >> 3) << 10 | a << 5 | b) - 224, fig, beard = 0, skin = LOOKS.TONE.indexOf(tone); if (i < 0) return null;
  if (tone === 6) { i += side * LOOK_ROOM; skin = Math.floor(i / LOOK_OVER); if (skin > 6) return null; i = i % LOOK_OVER + 2 * LOOK_GAP; fig = 3; } else if (i < 2 * LOOK_N) { const second = i >= LOOK_N; i %= LOOK_N; if (side) fig = second ? 2 : 0; else { fig = 1; beard = second ? 1 : 0; } } else { fig = 3; i += side * LOOK_GAP - 2 * LOOK_N; }
  const take = n => { const v = i % n; i = (i - v) / n; return v; }, more = take(6), glasses = take(2), cloth = take(6), sleeve = take(2), h = take(4), hs = i; return { fig, beard, skin, cut: hs === 49 ? 7 : hs / 7 | 0, hair: hs === 49 ? 1 : hs % 7, h, sleeve, cloth, glasses, more };
}
// a look of before as a choice, for the mirror: the same figure, skin and hair colour, the nearest height, and the hair they had
function lookFrom(l, id) { const c = lookOpen(l); if (c) return c; const p = lookPerson(l, { id }), k = npcLookOf(p), h = p.h; return lookFix({ fig: k.beard ? 1 : p.look.fem ? 2 : 3, beard: k.beard, skin: Math.max(0, LOOKS.TONE.indexOf(SKIN.indexOf(p.skin))), cut: k.hair === 'Bald' ? 7 : LOOKS.CUT.indexOf(k.hair), hair: HAIR.indexOf(p.hair), h: LOOKS.H.reduce((b, v, i) => Math.abs(v - h) < Math.abs(LOOKS.H[b] - h) ? i : b, 0), cloth: 0 }); }
const npcLookOf = p => { p.d = p.d || npcDims(p); return npcLook(p); };
function lookRandom(quiet) { // quiet: for somebody new, who has not chosen anything yet: nothing extra
  const r = n => Math.floor(Math.random() * n), fig = [0, 0, 0, 1, 1, 1, 2, 2, 3, 3][r(10)], fem = fig === 0 || fig === 2; return lookFix({ fig, beard: fig === 1 && r(10) < 4, skin: r(7), cut: fem ? [0, 1, 2, 2, 3, 3, 3, 4, 4, 5][r(10)] : [0, 0, 0, 1, 1, 1, 5, 4, 6, 7][r(10)], hair: r(7), h: fem ? [0, 1, 1, 1, 2, 2][r(6)] : [1, 1, 2, 2, 2, 3][r(6)], sleeve: r(3) === 0, cloth: r(6), glasses: r(4) === 0, more: quiet ? 0 : r(10) < 3 ? 0 : 1 + r(5) });
}
// the person that is drawn. who: { name, id, slot }. A chosen look has its face from the name (the same in one's own mirror and for the others); one of before has it from the id, and wears its seat's colour, as it did
function lookPerson(l, who) {
  const c = lookOpen(l); who = who || {}; if (!c) {
    const n = i => Math.abs((l && l[i]) | 0), cloth = who.slot != null && who.slot >= 0 && typeof mpColour === 'function' ? mpColour(who.slot) : LOOKS.CLOTH[0];
    return { i: (who.slot | 0) + 1, key: 'mp' + who.id, name: who.name, h: 1.62 + (n(3) % 5) * 0.04, w: 1, skin: SKIN[n(1) % SKIN.length], hair: HAIR[n(2) % HAIR.length], cloth, wear: { cloth }, bed: 0, seed: strSeed(String(who.id)), side: 0, look: { fem: n(0) & 1 } };
  }
  const fem = c.fig === 0 || c.fig === 2 ? 1 : 0, cloth = LOOKS.CLOTH[c.cloth], more = ['', 'scarf', 'cap', 'satchel', 'apron', 'slippers'][c.more];
  return { i: (who.slot | 0) + 1, key: 'mp' + who.id, name: who.name, h: LOOKS.H[c.h], w: 1, skin: SKIN[LOOKS.TONE[c.skin]], hair: HAIR[c.hair], cloth, bed: 0, seed: strSeed('face ' + String(who.name || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') + c.fig), side: 0, look: { fem, hair: c.cut === 7 ? 'Bald' : LOOKS.CUT[c.cut], beard: c.beard },
    wear: { fig: c.fig, wide: [0.95, 1.07, 1, 1][c.fig], cloth, sleeve: c.sleeve, glasses: c.glasses, more, moreCol: more ? { scarf: LOOKS.SCARF, cap: LOOKS.CAP, apron: LOOKS.APRON, slippers: LOOKS.SLIPPER }[more] ? { scarf: LOOKS.SCARF, cap: LOOKS.CAP, apron: LOOKS.APRON, slippers: LOOKS.SLIPPER }[more][c.cloth] : LOOKS.BAG : '' } };
}

const lookSmock = () => { const c = lookOpen(mpMe().look); return ['a white', 'a slate-grey', 'an indigo', 'a moss-green', 'an ochre', 'a brick-red'][c ? c.cloth : 0]; };   // for words about it (interact.js)

// ---------- what is worn over the smock: shapes in the frame of the bodies' pieces (metres for a body of 1.72 m, the hips at the origin, facing -z, +x the right-hand side) ----------
const LOOKWEAR = (function () {
  const made = {}, B = PN.B, NY = PN.R.NY, TAU = Math.PI * 2, S01 = PG.smooth01, mix = (a, b, t) => a + (b - a) * t;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  // four bones for each point. The skirt has seven, and what is left out goes to one of the same side: otherwise a hem would be frayed
  const SIDE = b => b === B.CUR ? 0 : b >= B.SFL && b <= B.HMR ? (b - B.SFL) % 2 ? 1 : -1 : b >= B.AL && b < B.AR || b >= B.LL && b < B.LR ? -1 : b >= B.AR && b < B.LL || b >= B.LR && b < B.EYL ? 1 : 0;
  function four(m) { const l = [...m].filter(x => x[1] > 0.004).sort((x, y) => y[1] - x[1]).map(x => x.slice()), w = l.slice(0, 4); for (const [b, x] of l.slice(4)) { const t = w.filter(y => SIDE(y[0]) === SIDE(b)); if (t.length) t[0][1] += x; else if (SIDE(b) === 0) w.forEach(y => { y[1] += x / w.length; }); else w[w.length - 1][1] += x; } return w; }
  // a shape being made: points with weights (Map bone -> share), triangles. done(): in the form of people-mesh.js, normals worked out where none are given
  function shape(name) {
    const V = [], T = []; return { V, T,
      v(p, w, o) { V.push({ p, w: w instanceof Map ? w : new Map(w), n: o && o.n || null, ao: o && o.ao != null ? o.ao : 1 }); return V.length - 1; },
      t(a, b, c) { if (a !== b && b !== c && a !== c) T.push(a, b, c); }, q(a, b, c, d) { this.t(a, b, c); this.t(a, c, d); },
      done(o) {
        const nv = V.length, p = new Float32Array(nv * 3), n = new Int8Array(nv * 3), ao = new Uint8Array(nv), bi = new Uint8Array(nv * 4), bw = new Uint8Array(nv * 4), N = V.map(() => [0, 0, 0]);
        for (let i = 0; i < T.length; i += 3) { const [a, b, c] = [T[i], T[i + 1], T[i + 2]], k = cross(sub(V[b].p, V[a].p), sub(V[c].p, V[a].p)); for (const j of [a, b, c]) N[j] = add(N[j], k, 1); }
        V.forEach((q, i) => { p.set(q.p, i * 3); n.set(unit(q.n || N[i]).map(x => Math.round(x * 127)), i * 3); ao[i] = Math.max(0, Math.min(1, q.ao)) * 255; const w = four(q.w), s = w.reduce((t, x) => t + x[1], 0) || 1; let left = 255; w.forEach(([b, x], j) => { const z = j === w.length - 1 ? left : Math.round(x / s * 255); bi[i * 4 + j] = b; bw[i * 4 + j] = z; left -= z; }); });
        return Object.assign({ name, nv, nt: T.length / 3, mirror: false, p, n, ao, bi, bw, uv: null, idx: new Uint16Array(T) }, o);
      } };
  }
  // the smock as something to lay things on: hit(from, way) = where a line from inside comes out of it for the last time
  const cloths = {}; function cloth(q) {
    if (cloths[q.name]) return cloths[q.name]; const arm = i => { let s = 0; for (let j = 0; j < 4; j++) if (q.bi[i * 4 + j] >= B.AL && q.bi[i * 4 + j] < B.LL) s += q.bw[i * 4 + j]; return s / 255; }, at = i => [q.p[i * 3], q.p[i * 3 + 1], q.p[i * 3 + 2]], L = [];
    for (let i = 0; i < q.idx.length; i += 3) { const I = [q.idx[i], q.idx[i + 1], q.idx[i + 2]]; if (I.some(k => arm(k) > 0.75)) continue; const a = at(I[0]); L.push({ I, a, e: sub(at(I[1]), a), f: sub(at(I[2]), a) }); }
    const w = (I, u, v) => { const m = new Map(); [[I[0], 1 - u - v], [I[1], u], [I[2], v]].forEach(([k, s]) => { for (let j = 0; j < 4; j++) if (q.bw[k * 4 + j]) m.set(q.bi[k * 4 + j], (m.get(q.bi[k * 4 + j]) || 0) + q.bw[k * 4 + j] / 255 * s); }); return m; };
    const F = new Float64Array(L.length * 9); L.forEach((t, i) => { F.set(t.a, i * 9); F.set(t.e, i * 9 + 3); F.set(t.f, i * 9 + 6); });
    return cloths[q.name] = { q, arm, hit(o, d) { // plain numbers: hundreds of lines against more than a thousand triangles
      const [ox, oy, oz] = o, [dx, dy, dz] = d; let bt = 0, bi = -1, bu = 0, bv = 0; for (let i = 0, k = 0; k < F.length; i++, k += 9) {
        const ex = F[k + 3], ey = F[k + 4], ez = F[k + 5], fx = F[k + 6], fy = F[k + 7], fz = F[k + 8], hx = dy * fz - dz * fy, hy = dz * fx - dx * fz, hz = dx * fy - dy * fx, det = ex * hx + ey * hy + ez * hz; if (det < 1e-9 && det > -1e-9) continue;
        const sx = ox - F[k], sy = oy - F[k + 1], sz = oz - F[k + 2], u = (sx * hx + sy * hy + sz * hz) / det; if (u < -1e-4 || u > 1.0001) continue; const gx = sy * ez - sz * ey, gy = sz * ex - sx * ez, gz = sx * ey - sy * ex, v = (dx * gx + dy * gy + dz * gz) / det; if (v < -1e-4 || u + v > 1.0001) continue; const r = (fx * gx + fy * gy + fz * gz) / det; if (r > bt) { bt = r; bi = i; bu = u; bv = v; } }
      if (bi < 0) return null; const I = L[bi].I; return { t: bt, I, u: bu, v: bv, w: w(I, Math.max(0, bu), Math.max(0, bv)) }; } };
  }
  // a band that lies on the smock. at(i): [origin, way out, sideways] of step i; n steps; lift over the cloth, thick: how far its edges reach down
  function band(S, C, n, closed, at, width, lift, thick, o) {
    o = o || {}; const L = [], R = []; for (let i = 0; i < n; i++) { const [c, d, s] = at(i), w = typeof width === 'function' ? width(i) : width; for (const [k, l] of [[-1, L], [1, R]]) { const f = add(c, s, k * w / 2), h = C.hit(f, d); l.push({ f, d, h: h && h.w.size ? h : null }); } }
    for (const l of [L, R]) { { const near = (i, s) => { for (let k = 1; k < n; k++) { const x = l[closed ? (i + s * k + n * 2) % n : i + s * k]; if (!x) return null; if (x.h) return [x.h, k]; } return null; }; const gap = l.map((x, i) => x.h ? null : [near(i, -1), near(i, 1)]); l.forEach((x, i) => { const g = gap[i]; if (!g) return; const [a, b] = g; x.h = a && b ? Object.assign({}, a[1] < b[1] ? a[0] : b[0], { t: (a[0].t * b[1] + b[0].t * a[1]) / (a[1] + b[1]) }) : a ? a[0] : b[0]; }); } for (let r = 0; r < 3; r++) { const t = l.map(x => x.h ? x.h.t : 0.1); l.forEach((x, i) => { const a = closed ? t[(i + n - 1) % n] : t[Math.max(0, i - 1)], b = closed ? t[(i + 1) % n] : t[Math.min(n - 1, i + 1)]; x.t = Math.max(t[i], (a + b) / 2 * 0.998); if (x.h) x.h = Object.assign({}, x.h, { t: x.t }); }); } }   // pulled tight: hollows are bridged
    for (let i = 0; i < n; i++) { const t = Math.max(L[i].t, R[i].t) * 0.5; L[i].t = L[i].t * 0.5 + t; R[i].t = R[i].t * 0.5 + t; if (o.from && i < o.from.length) L[i].t = R[i].t = o.from[i]; }
    const ring = [], N = closed ? n : n - 1; for (let i = 0; i < n; i++) { const a = L[i], b = R[i], ao = o.ao ? o.ao(i) : 1, pt = (x, up) => add(x.f, x.d, x.t + up), l2 = lift + (o.rise ? o.rise(i) : 0); ring.push([S.v(pt(a, l2 - thick), a.h.w, { ao: ao * 0.55 }), S.v(pt(a, l2), a.h.w, { ao: ao * 0.95 }), S.v(pt(b, l2), b.h.w, { ao: ao * 0.95 }), S.v(pt(b, l2 - thick), b.h.w, { ao: ao * 0.55 })]); }
    const flip = dot(cross(sub(S.V[ring[0][2]].p, S.V[ring[0][1]].p), sub(S.V[ring[1][1]].p, S.V[ring[0][1]].p)), L[0].d) < 0; for (let i = 0; i < N; i++) { const a = ring[i], b = ring[(i + 1) % n]; for (let k = o.flat ? 1 : 0; k < (o.flat ? 2 : 3); k++) if (flip) S.q(a[k], b[k], b[k + 1], a[k + 1]); else S.q(a[k], a[k + 1], b[k + 1], b[k]); }   // flat: without its edges
    return ring;
  }
  // a flat thing with rounded corners and a thickness: outline in its own plane (x right, y up), front looks along d. w: its bones
  function slab(S, c, x, y, d, out, thick, w, ao) { const n = out.length, f = [], r = [], sf = [], sr = []; for (const [u, v] of out) { const p = add(add(c, x, u), y, v), e = unit(add([0, 0, 0], add(add([0, 0, 0], x, u), y, v), 1)); f.push(S.v(add(p, d, thick), w, { n: d, ao })); r.push(S.v(p, w, { n: d.map(k => -k), ao: ao * 0.5 })); sf.push(S.v(add(p, d, thick), w, { n: e, ao: ao * 0.9 })); sr.push(S.v(p, w, { n: e, ao: ao * 0.6 })); }
    const turn = dot(cross(x, y), d) > 0; for (let i = 1; i < n - 1; i++) if (turn) S.t(f[0], f[i], f[i + 1]); else S.t(f[0], f[i + 1], f[i]); for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (turn) S.q(sr[i], sr[j], sf[j], sf[i]); else S.q(sr[i], sf[i], sf[j], sr[j]); } }
  const rounded = (w, h, r, y0) => { const o = [], y = (y0 || 0); for (const [cx, cy, a0] of [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 1], [-w / 2 + r, -h / 2 + r, 2], [w / 2 - r, -h / 2 + r, 3]]) for (let k = 0; k < 3; k++) { const a = (a0 + k / 2) * Math.PI / 2; o.push([cx + Math.cos(a) * r, y + cy + Math.sin(a) * r]); } return o; };

  // ---------- satchel: a strap from the right shoulder across the chest, the bag behind the left hip, clear of the arm that swings and high enough to sit ----------
  function satchel(q) {
    const C = cloth(q), S = shape('satchel'), M = shape('buckle'), up = [0, 1, 0], W = [[B.TOR, 1]], on = (a, y) => { const d = [-Math.sin(a), 0, -Math.cos(a)], o = [0, y, 0.004], r = C.hit(o, d); return add(o, d, r ? r.t : 0.14); };
    const x = unit(sub([...on(2.05, 0)], on(3.35, 0)).map((v, i) => i === 1 ? 0 : -v)), d = cross(x, up), at = on(2.62, -0.02), far = Math.max(...[2.1, 2.35, 2.62, 2.9, 3.2].flatMap(a => [-0.08, -0.03, 0.04].map(y => dot(sub(on(a, y), at), d)))), c = add(at, d, far + 0.001);
    const P1 = [0.106, 0.522, 0.004], P2 = add(c, up, 0.070), P3 = [on(1.62, 0.085)[0], 0.085, 0.0], mid = add(add(add([0, 0, 0], P1, 0.36), P2, 0.32), P3, 0.32), u = unit(sub(P1, mid)), nn = unit(cross(sub(P1, P2), sub(P3, P2))), v = cross(nn, u), n = 26;   // one plane through the shoulder, the hip and the top of the bag
    band(S, C, n, true, i => { const a = i / n * TAU, d = add(add([0, 0, 0], u, Math.cos(a)), v, Math.sin(a)); return [mid, d, nn]; }, 0.032, 0.0060, 0.008);
    slab(S, c, x, up, d, rounded(0.235, 0.180, 0.022), 0.052, W, 0.95); slab(S, add(add(c, d, 0.049), up, 0.018), x, up, d, rounded(0.243, 0.148, 0.030), 0.008, W, 1);
    for (const k of [-1, 1]) { slab(S, add(add(add(c, d, 0.056), x, k * 0.062), up, -0.045), x, up, d, rounded(0.018, 0.075, 0.004), 0.005, W, 1); slab(M, add(add(add(c, d, 0.0605), x, k * 0.062), up, -0.050), x, up, d, rounded(0.024, 0.020, 0.004), 0.004, W, 1); }
    return [{ q: S.done(), k: 'leather' }, { q: M.done(), k: 'brass' }];
  }
  // ---------- apron: the front of the smock itself, a little further out, cut along a line; what it covers of the smock is not drawn ----------
  function apron(q) {
    const S = shape('apron'), y0 = -0.436, y1 = 0.365, LIFT = 0.0065, nv = q.nv, C = cloth(q), K = 0.05, sm = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k / 4; };
    const wide = y => mix(1.18, 0.60, S01((y - 0.07) / 0.13)) * mix(1, 0.86, S01((y - 0.22) / 0.14)) * mix(1, 0.90, S01((-0.1 - y) / 0.3)), f = i => { if (C.arm(i) > 0.4) return -1; const x = q.p[i * 3], y = q.p[i * 3 + 1], z = q.p[i * 3 + 2], a = Math.abs(Math.atan2(x, 0.004 - z)), r = Math.hypot(x, z); return Math.max(-0.5, sm(sm((wide(y) - a) * Math.min(r, 0.17), y - y0, K), y1 - y, 0.03)); };
    const F = Array.from({ length: nv }, (_, i) => f(i)), wt = i => { const m = new Map(); for (let j = 0; j < 4; j++) if (q.bw[i * 4 + j]) m.set(q.bi[i * 4 + j], (m.get(q.bi[i * 4 + j]) || 0) + q.bw[i * 4 + j] / 255); return m; }, P = i => [q.p[i * 3], q.p[i * 3 + 1], q.p[i * 3 + 2]], N = i => unit([q.n[i * 3], q.n[i * 3 + 1], q.n[i * 3 + 2]]), got = new Map();
    const pt = (a, b, t, lift) => { if (a > b) { const c = a; a = b; b = c; t = 1 - t; } if (t < 1e-4) b = a; const key = a + ' ' + b + ' ' + lift; let v = got.get(key); if (v != null) return v; const n = unit(add(N(a).map(x => x * (1 - t)), N(b), t)), p = add(add(P(a).map(x => x * (1 - t)), P(b), t), n, lift), m = new Map(); for (const [i, s] of [[a, 1 - t], [b, t]]) for (const [k, x] of wt(i)) m.set(k, (m.get(k) || 0) + x * s); v = S.v(p, m, { n, ao: lift > 0 ? Math.min(1, mix(q.ao[a], q.ao[b], t) / 255 * 0.9 + 0.12) : 0.45 }); got.set(key, v); return v; };
    const keep = []; for (let i = 0; i < q.idx.length; i += 3) { const I = [q.idx[i], q.idx[i + 1], q.idx[i + 2]], D = I.map(k => F[k]); if (!D.every(d => d > 0.014)) keep.push(...I); if (D.every(d => d <= 0) || D.some(d => d <= -0.9)) continue; const over = [], cut = []; for (let j = 0; j < 3; j++) { const a = I[j], b = I[(j + 1) % 3], da = D[j], db = D[(j + 1) % 3]; if (da > 0) over.push(pt(a, a, 0, LIFT)); if ((da > 0) !== (db > 0)) { const t = da / (da - db); over.push(pt(a, b, t, LIFT)); cut.push([da > 0, pt(a, b, t, LIFT), pt(a, b, t, -0.001)]); } } for (let j = 2; j < over.length; j++) S.t(over[0], over[j - 1], over[j]); if (cut.length === 2) { const [o, w] = cut[0][0] ? [cut[0], cut[1]] : [cut[1], cut[0]]; S.q(o[1], o[2], w[2], w[1]); } }
    // the tie round the waist, with its bow behind, and the band over the shoulders
    const n = 15, yw = 0.112, A0 = wide(yw) - 0.05, C0 = [0, yw, 0.004]; band(S, C, n, false, i => { const a = A0 + (TAU - 2 * A0) * i / (n - 1); return [C0, [Math.sin(a), 0, -Math.cos(a)], [0, 1, 0]]; }, 0.026, 0.0050, 0.006, { flat: true });
    for (const s of [-1, 1]) band(S, C, 18, false, i => { if (i > 13) { const t = (i - 13) / 4; return [[s * mix(0.086, 0.044, t), mix(0.330, 0.116, t), 0.004], [0, 0, 1], [1, 0, 0]]; } const a = mix(0.10, Math.PI, i / 13), x = s * mix(0.074, 0.094, Math.sin(Math.min(a, Math.PI / 2))); return [[a > Math.PI / 2 ? s * mix(0.086, 0.094, Math.sin(a)) : x, 0.330, 0.004], [0, Math.sin(a), -Math.cos(a)], [1, 0, 0]]; }, 0.024, 0.0050, 0.006, { flat: true });
    { const r = C.hit(C0, [0, 0, 1]), z = 0.004 + (r ? r.t : 0.1) + 0.008, W = r ? r.w : new Map([[B.TOR, 1]]); for (const s of [-1, 1]) { slab(S, [s * 0.031, yw + 0.004, z], [s * 0.96, -0.28 * 0, 0], [0, 1, 0], [0, 0, 1], [[-0.028, 0.004], [-0.028, -0.004], [0.012, -0.017], [0.030, -0.010], [0.033, 0.006], [0.016, 0.017]].map(([a, b]) => [a, b - Math.abs(a) * 0.12]), 0.009, W, 0.95); slab(S, [s * 0.016, yw - 0.052, z - 0.004], [1, 0, 0], [0, 1, 0], [0, 0, 1], [[-0.010, 0.052], [-0.011 + s * 0.010, -0.055], [0.013 + s * 0.010, -0.050], [0.010, 0.052]], 0.005, W, 0.9); } slab(S, [0, yw, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], rounded(0.022, 0.022, 0.007), 0.013, W, 1); }
    return [{ q: S.done(), k: 'cloth', o: { skirt: true } }, { sub: q.name, q: Object.assign({}, q, { idx: new Uint16Array(keep), nt: keep.length / 3 }) }];
  }
  // ---------- scarf: once round the neck over the collar, two ends down the chest ----------
  const RND = k => { const v = Math.sin(k * 127.1 + 3.3) * 43758.5453; return v - Math.floor(v); };
  function scarf(q) {
    const S = shape('scarf'), C = cloth(q), n = 18, m = 6, fem = /F$/.test(q.name), W = y => { const t = S01((y - 0.52) / 0.13); return [[B.CHE, 1 - t * 0.55], [B.NKH, t * 0.55]]; }, ring = [], kx = fem ? 0.93 : 1;
    for (let i = 0; i < n; i++) { const a = i / n * TAU, si = Math.sin(a), co = Math.cos(a), front = (co + 1) / 2, cx = si * 0.0735 * kx, cz = 0.016 - co * mix(0.066, 0.078, front), cy = mix(0.612, 0.560, Math.pow(front, 0.8)) + 0.006 * Math.sin(a * 2 + 0.8), row = []; for (let k = 0; k < m; k++) { const b = k / m * TAU, fold = 1 + 0.13 * Math.sin(b * 3 + a * 2.0) + 0.05 * Math.sin(a * 5 + b), hh = mix(0.030, 0.035, front) * fold, ww = mix(0.0165, 0.0230, front) * fold, o = Math.cos(b), y = Math.sin(b), out = o * ww + y * (y > 0 ? 0.002 : -0.010) * 1.0; row.push(S.v([cx + si * out, cy + y * hh, cz - co * out], W(cy + y * hh), { ao: 0.62 + 0.38 * S01((o + 0.75) / 1.1) })); } ring.push(row); }
    for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) { const a = ring[i], b = ring[(i + 1) % n], l = (k + 1) % m; S.q(a[k], a[l], b[l], b[k]); }
    const end = (x0, x1, y1, w0, w1, lift, k) => { const r = band(S, C, 8, false, i => { const t = i / 7; return [[mix(x0, x1, t) + 0.004 * Math.sin(t * 5 + k), mix(0.560, y1, t), 0.01], [0, 0, -1], [1, 0, 0]]; }, i => mix(w0, w1, i / 7) * (1 + 0.05 * Math.sin(i * 1.7 + k)), lift, lift + 0.002, { from: [0.058, 0.079], rise: i => 0.0025 * RND(i + k), ao: i => 0.75 + 0.25 * S01(i / 2) }), l = r[7]; S.q(l[0], l[1], l[2], l[3]); };
    end(0.018, 0.036, 0.292, 0.050, 0.066, 0.0080, 1); end(-0.012, -0.034, 0.215, 0.054, 0.072, 0.0150, 5);
    return [{ q: S.done(), k: 'wool' }];
  }
  // hair that meets the scarf falls over it
  const overScarf = q => { const p = q.p.slice(); for (let i = 0; i < q.nv; i++) { const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2] - 0.016, r = Math.hypot(x, z), a = Math.atan2(x, -z), front = (Math.cos(a) + 1) / 2, k = S01((y - 0.505) / 0.04) * S01((0.668 - y) / 0.05) * S01((0.78 - front) / 0.18), out = (0.094 + 0.006 * front) * k; if (r > 0.045 && r < out) { p[i * 3] = x * mix(1, out / r, 1); p[i * 3 + 2] = 0.016 + z * out / r; } } return Object.assign({}, q, { p }); };
  // ---------- cap: a band, a soft crown that leans over a small peak. The hair under it is pressed in, what is hidden is not drawn, a bun sits lower ----------
  const CAP = { y: z => 0.1590 - 0.225 * (z - 0.004), rx: 0.0850, rz: 0.1010, z: 0.0050 };
  function cap() {
    const S = shape('cap'), n = 18, W = [[B.HEA, 1]], R = [[-0.004, 0.965, 0, 0.55], [0, 1, 0, 0.9], [0.015, 1.015, 0, 0.8], [0.022, 1.12, -0.002, 0.85], [0.046, 1.20, -0.005, 1], [0.072, 1.06, -0.007, 1], [0.092, 0.66, -0.007, 1]], rows = R.map(([h, k, dz, ao], j) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU, co = Math.cos(a), pl = j > 2 ? 1 + 0.016 * Math.cos(a * 9) : 1, x = Math.sin(a) * CAP.rx * k * pl, z = CAP.z + dz - co * CAP.rz * k * pl, sag = j > 2 ? 0.012 * S01((co - 0.2) / 0.8) * (h / 0.07) : 0; return S.v([x, NY + CAP.y(z) + h - sag, z], W, { ao }); }));
    for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n; S.q(rows[j][i], rows[j + 1][i], rows[j + 1][k], rows[j][k]); } { const t = S.v([0, NY + CAP.y(0) + 0.0985, CAP.z - 0.007], W), l = rows[R.length - 1]; for (let i = 0; i < n; i++) S.t(t, l[(i + 1) % n], l[i]); slab(S, [0, NY + CAP.y(0) + 0.0975, CAP.z - 0.007], [1, 0, 0], [0, 0, 1], [0, 1, 0], rounded(0.018, 0.018, 0.0085), 0.004, W, 1); }
    const m = 9, top = [], bot = [], lip = []; for (let i = 0; i < m; i++) { const u = i / (m - 1) * 2 - 1, a = u * 0.98, bulge = 0.052 * Math.pow(Math.max(0, 1 - u * u), 0.62), si = Math.sin(a), co = Math.cos(a); for (const [l, f, dy, ao] of [[top, 0, 0.0045, 0.8], [top, 0.55, 0.0015, 1], [top, 1, -0.0085, 1], [lip, 1, -0.0118, 0.8], [bot, 0, -0.0015, 0.45], [bot, 1, -0.0118, 0.6]]) { const e = bulge * f, thin = Math.min(1, (1 - u * u) * 3), x = si * (CAP.rx * 0.995 + e * 0.55), z = CAP.z - co * CAP.rz * 0.995 - e; l.push(S.v([x, NY + CAP.y(CAP.z - co * CAP.rz) + (dy - 0.0045) * thin + 0.0045 - Math.abs(u) * 0.004 * f, z], W, { ao })); } }
    for (let i = 0; i < m - 1; i++) { const a = i * 3, b = a + 3; S.q(top[a], top[a + 1], top[b + 1], top[b]); S.q(top[a + 1], top[a + 2], top[b + 2], top[b + 1]); S.q(top[a + 2], lip[i], lip[i + 1], top[b + 2]); S.q(bot[i * 2 + 1], bot[i * 2], bot[i * 2 + 2], bot[i * 2 + 3]); }
    return [{ q: S.done(), k: 'wool', o: { hair: 1 } }];
  }
  const underCap = q => { const p = q.p.slice(), hid = new Uint8Array(q.nv); for (let i = 0; i < q.nv; i++) { let x = p[i * 3], y = p[i * 3 + 1] - NY, z = p[i * 3 + 2]; if (q.name === 'hairBun') { const w = S01((z - 0.088) / 0.014) * S01((y - 0.120) / 0.03); if (w > 0) { y -= 0.082 * w; z -= 0.014 * w; } }
    const h = y - CAP.y(z), w = S01((h + 0.016) / 0.016); if (w > 0) { const k = h > 0.03 ? 0.985 : 0.955, e = Math.hypot(x / (CAP.rx * k), (z - CAP.z) / (CAP.rz * k)); if (e > 1) { const s = mix(1, 1 / e, w); x *= s; z = CAP.z + (z - CAP.z) * s; } if (h > 0.045) y = Math.min(y, CAP.y(z) + 0.060); hid[i] = h > 0.013 ? 1 : 0; } p[i * 3] = x; p[i * 3 + 1] = y + NY; p[i * 3 + 2] = z; }
    const idx = []; for (let i = 0; i < q.idx.length; i += 3) if (!(hid[q.idx[i]] && hid[q.idx[i + 1]] && hid[q.idx[i + 2]])) idx.push(q.idx[i], q.idx[i + 1], q.idx[i + 2]); return Object.assign({}, q, { p, idx: new Uint16Array(idx), nt: idx.length / 3 }); };
  // ---------- glasses: thin round wire ----------
  function glasses() {
    const S = shape('glasses'), W = [[B.HEA, 1]], wire = (P, r, closed, out) => { const n = P.length, k = 3, rows = P.map((p, i) => { const a = P[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = P[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], t = unit(sub(b, a)), u = unit(cross(t, out)), v = cross(u, t); return Array.from({ length: k }, (_, j) => { const c = (j + 0.5) / k * TAU, d = add(add([0, 0, 0], u, Math.cos(c)), v, Math.sin(c)); return S.v(add(p, d, r), W, { n: d }); }); }); for (let i = 0; i < (closed ? n : n - 1); i++) { const a = rows[i], b = rows[(i + 1) % n]; for (let j = 0; j < k; j++) S.q(a[j], b[j], b[(j + 1) % k], a[(j + 1) % k]); } };
    const Y = NY + 0.1205; for (const s of [-1, 1]) { wire(Array.from({ length: 14 }, (_, i) => { const a = i / 14 * TAU, x = 0.0325 + Math.cos(a) * 0.0205; return [s * x, Y + Math.sin(a) * 0.0188, -0.0975 + 0.30 * Math.max(0, x - 0.030) * (x - 0.030) * 40 * 0.55]; }), 0.00105, true, [0, 0, -1]);
      wire([[0.0525, 0.0045, -0.0935], [0.0635, 0.0055, -0.0850], [0.0715, 0.0060, -0.0600], [0.0775, 0.0070, -0.0300], [0.0815, 0.0080, 0.0020], [0.0815, 0.0040, 0.0140], [0.0790, -0.0120, 0.0230]].map(p => [s * p[0], Y + p[1], p[2]]), 0.00105, false, [s, 0, 0]); }
    wire([[-0.0125, 0.0040, -0.0975], [-0.0065, 0.0085, -0.1005], [0.0065, 0.0085, -0.1005], [0.0125, 0.0040, -0.0975]].map(p => [p[0], Y + p[1], p[2]]), 0.00105, false, [0, 0, -1]); return [{ q: S.done(), k: 'wire', o: { hair: 2 }, g: 2 }];
  }
  // ---------- slippers: felt, closed at the toes, a low edge round the heel. What they cover of the foot is not drawn ----------
  function slippers(foot) {
    const S = shape('slippers'), ca = Math.cos(PN.R.G), sa = Math.sin(PN.R.G), n = 9, at = (x, y, z) => [x * ca - (y - 0.85) * sa + PN.R.HX, x * sa + (y - 0.85) * ca, z], W = [[B.LR + 5, 1]];   // the foot's own frame: ankle at the origin, the sole at y -.07, toes to -z, the inner side at -x
    // [z, middle x, half width, height of the edge or of the upper]
    const sec = [[0.080, 0.000, 0.019, -0.026], [0.067, 0.000, 0.034, -0.022], [0.020, 0.001, 0.041, -0.024], [-0.040, 0.001, 0.046, -0.027], [-0.066, 0.002, 0.050, -0.0135], [-0.108, 0.003, 0.053, -0.0270], [-0.150, 0.003, 0.050, -0.0375], [-0.180, -0.001, 0.038, -0.0440], [-0.196, -0.004, 0.018, -0.0520]];
    const rows = sec.map(([z, cx, w, top], j) => { const open = j < 4, r = []; for (let k = 0; k < n; k++) { const u = k / (n - 1) * 2 - 1, s = Math.abs(u); let x, y, ao = 1; if (open) { const t = Math.min(1, (1 - s) / 0.35), side = 1 - S01(t); x = Math.sign(u) * w * (s > 0.65 ? 1 : s / 0.65 * 0.94); y = s > 0.65 ? mix(-0.0655, top, 1 - (s - 0.65) / 0.35) : -0.060; ao = s > 0.65 ? 0.9 : 0.3; void side; } else { const a = u * 1.5708; x = Math.sin(a) * w; y = mix(-0.0655, top, Math.pow(Math.max(0, Math.cos(a)), 0.55)); ao = 0.75 + 0.25 * Math.cos(a); } r.push(S.v(at(cx + x, y, z), W, { ao })); } const o = S.v(at(cx, -0.0708, z), W, { ao: 0.3 }), l = S.v(at(cx - w * 1.03, -0.0700, z), W, { ao: 0.5 }), m = S.v(at(cx + w * 1.03, -0.0700, z), W, { ao: 0.5 }); return { r, o, l, m }; });
    for (let j = 0; j < rows.length - 1; j++) { const a = rows[j], b = rows[j + 1], q = (p, r, s, t) => S.q(p, r, s, t); for (let k = 0; k < n - 1; k++) q(a.r[k], a.r[k + 1], b.r[k + 1], b.r[k]); q(a.l, a.r[0], b.r[0], b.l); q(a.r[n - 1], a.m, b.m, b.r[n - 1]); q(a.m, a.l, b.l, b.m); }
    for (const [R, f] of [[rows[0], 1], [rows[rows.length - 1], 0]]) { for (let k = 0; k < n - 1; k++) if (!f) S.t(R.o, R.r[k], R.r[k + 1]); else S.t(R.o, R.r[k + 1], R.r[k]); if (!f) { S.t(R.o, R.l, R.r[0]); S.t(R.o, R.r[n - 1], R.m); } else { S.t(R.o, R.r[0], R.l); S.t(R.o, R.m, R.r[n - 1]); } }
    const q = S.done(); q.mirror = true; const idx = [], hid = i => { const x = foot.p[i * 3] - PN.R.HX, y = foot.p[i * 3 + 1], Y = -x * sa + y * ca + 0.85, Z = foot.p[i * 3 + 2]; return Z < -0.080 || Y < -0.058; }; for (let i = 0; i < foot.idx.length; i += 3) { const I = [foot.idx[i], foot.idx[i + 1], foot.idx[i + 2]]; if (!I.every(hid)) idx.push(...I); }
    const p = foot.p.slice(); for (let i = 0; i < foot.nv; i++) { const x = p[i * 3] - PN.R.HX, y = p[i * 3 + 1]; let X = x * ca + y * sa, Y = -x * sa + y * ca + 0.85, Z = p[i * 3 + 2]; if (Y > 0.02) continue;   // what is left of the skin leads down into the slipper
      const f = S01((-0.060 - Z) / 0.030), h = S01((-0.022 - Y) / 0.012); Y = Math.max(-0.060, Y - 0.022 * f); X *= 1 - 0.16 * Math.max(f, h); if (Z > 0.02) Z -= (Z - 0.02) * 0.20 * h; p[i * 3] = X * ca - (Y - 0.85) * sa + PN.R.HX; p[i * 3 + 1] = X * sa + (Y - 0.85) * ca; p[i * 3 + 2] = Z; }
    return [{ q, k: 'felt' }, { sub: foot.name, q: Object.assign({}, foot, { p, idx: new Uint16Array(idx), nt: idx.length / 3 }) }];
  }
  // ---------- the beard, for players: cut along the jaw, its edge running into the skin ----------
  function beard(q) {
    const S = shape('beard'), wt = i => { const m = new Map(); for (let j = 0; j < 4; j++) if (q.bw[i * 4 + j]) m.set(q.bi[i * 4 + j], (m.get(q.bi[i * 4 + j]) || 0) + q.bw[i * 4 + j] / 255); return m; }, V = Array.from({ length: q.nv }, (_, i) => ({ p: [q.p[i * 3], q.p[i * 3 + 1], q.p[i * 3 + 2]], n: unit([q.n[i * 3], q.n[i * 3 + 1], q.n[i * 3 + 2]]), ao: q.ao[i] / 255, w: wt(i) })), f = v => { const x = Math.abs(v.p[0]), y = v.p[1] - NY, z = v.p[2]; return Math.min(y - mix(0.010, 0.040, S01((z + 0.070) / 0.062)), -0.013 - z, 0.0785 - x + 0.4 * Math.max(0, 0.06 - y)); }, F = V.map(f), got = new Map();
    const pt = (a, b, t) => { if (a > b) { [a, b] = [b, a]; t = 1 - t; } const k = a + ' ' + b; if (got.has(k)) return got.get(k); const A = V[a], C = V[b], n = unit(add(A.n.map(x => x * (1 - t)), C.n, t)), fv = F[a] * (1 - t) + F[b] * t, p = add(add(A.p.map(x => x * (1 - t)), C.p, t), n, -0.0062 * (1 - S01(fv / 0.012))), v = S.v(p, A.w, { n, ao: A.ao * (1 - t) + C.ao * t }); got.set(k, v); return v; };
    for (let i = 0; i < q.idx.length; i += 3) { const I = [q.idx[i], q.idx[i + 1], q.idx[i + 2]], o = []; for (let j = 0; j < 3; j++) { const a = I[j], b = I[(j + 1) % 3]; if (F[a] > 0) o.push(pt(a, a, 0)); if ((F[a] > 0) !== (F[b] > 0)) o.push(pt(a, b, F[a] / (F[a] - F[b]))); } for (let j = 2; j < o.length; j++) S.t(o[0], o[j - 1], o[j]); } return S.done();
  }
  const FIN = { leather: [0.35, 0.46, 0], brass: [0.9, 0.34, 1], cloth: null, wool: null, felt: null, wire: [0.8, 0.30, 1] };   // gloss, roughness, metal (lobby-draw.js)
  const once = (k, f) => made[k] || (made[k] = f());
  // what a person wears, as orders for PN.build: extra pieces, and pieces of the body that stand in for the usual ones
  // the two that read as a woman and a man, and the two between; and a face of one's own, more often friendly than not. r: chance that belongs to the person
  function figure(k, w, r) {
    const f = w.fig, F = [{ ga: 0.91, neck: -0.07, shape: { waist: 0.15, hip: 0.07, bust: 0.017 } }, { ga: 1.10, neck: 0.09, shape: { waist: -0.02, hip: -0.04, bust: 0.004 } }, { ga: 1, neck: 0 }, { ga: 1, neck: 0 }][f], g = (a, b, n) => a + (b - a) * r(20 + n), m = f === 1, l = f === 0; k.ga *= F.ga; k.neck = F.neck; k.shape = F.shape || null;
    Object.assign(k.face, { jaw: g(-0.10, 0.09, 1) + (l ? -0.055 : m ? 0.06 : 0), cheek: g(-0.02, 0.035, 2), nose: g(-1.2, 1.3, 3) + (l ? -0.35 : m ? 0.35 : 0), nosew: g(-0.18, 0.22, 4) + (l ? -0.05 : m ? 0.05 : 0), chin: g(-1, 1, 5) + (l ? -0.3 : m ? 0.5 : 0),
      smile: g(0.15, 1.25, 6), lips: g(-0.4, 0.8, 7) + (l ? 0.7 : m ? -0.3 : 0), tip: g(-0.9, 1.3, 8) + (l ? 0.4 : 0), bump: g(-0.8, 1.3, 9) - (l ? 0.4 : 0), lift: g(0.25, 1.15, 10) + (l ? 0.35 : m ? -0.2 : 0), tilt: g(-1.1, 0.25, 11), thick: g(0.75, 1.15, 12) * (l ? 0.72 : m ? 1.25 : 1) });
  }
  // the inside of a hem is closed by a fan to one point; where that point goes with one leg only, it hangs out as threads. Here it goes with the whole hem, and higher up
  function hem(q) {
    const at = new Map(); for (let i = 0; i < q.idx.length; i += 3) for (let j = 0; j < 3; j++) { const v = q.idx[i + j]; if (!at.has(v)) at.set(v, []); at.get(v).push(q.idx[i + (j + 1) % 3], q.idx[i + (j + 2) % 3]); } const p = q.p.slice(), bi = q.bi.slice(), bw = q.bw.slice(); for (const [v, L] of at) { if (L.length < 60) continue; const m = new Map(), ring = new Set(L); let y = 0; for (const u of ring) { y += p[u * 3 + 1] / ring.size; for (let j = 0; j < 4; j++) if (bw[u * 4 + j]) m.set(bi[u * 4 + j], (m.get(bi[u * 4 + j]) || 0) + bw[u * 4 + j] / 255 / ring.size); }
      if (y > -0.2) continue; p[v * 3 + 1] = Math.max(p[v * 3 + 1], y + 0.10); const w = four(m), s = w.reduce((t, x) => t + x[1], 0); let left = 255; for (let j = 0; j < 4; j++) { const z = !w[j] ? 0 : j === w.length - 1 ? left : Math.round(w[j][1] / s * 255); bi[v * 4 + j] = w[j] ? w[j][0] : 0; bw[v * 4 + j] = z; left -= z; } }
    // the middle of the front hangs down between the knees by itself (bone CUR): on a bed that is right; crouched it is a rag. Here it is held by both knees
    for (let i = 0; i < q.nv; i++) { const m = new Map(); let c = 0; for (let j = 0; j < 4; j++) { const x = bw[i * 4 + j] / 255; if (!x) continue; if (bi[i * 4 + j] === B.CUR) c += x; else m.set(bi[i * 4 + j], (m.get(bi[i * 4 + j]) || 0) + x); } if (!c) continue; const t = S01((p[i * 3] + 0.12) / 0.24); m.set(B.HML, (m.get(B.HML) || 0) + c * (1 - t)); m.set(B.HMR, (m.get(B.HMR) || 0) + c * t); const w = four(m), s = w.reduce((a, x) => a + x[1], 0); let left = 255; for (let j = 0; j < 4; j++) { const z = !w[j] ? 0 : j === w.length - 1 ? left : Math.round(w[j][1] / s * 255); bi[i * 4 + j] = w[j] ? w[j][0] : 0; bw[i * 4 + j] = z; left -= z; } }
    return Object.assign({}, q, { p, bi, bw });
  }
  const longHair = q => { const p = q.p.slice(); for (let i = 0; i < q.nv; i++) p[i * 3 + 2] += 0.020 * S01((0.56 - p[i * 3 + 1]) / 0.12); return Object.assign({}, q, { p }); };   // clear of the back of somebody who bends forward
  function wear(k, w, colour, r) {
    if (w.fig != null && r) figure(k, w, r); const Q = PN.pieces(), name = k.wear[0][0], top = Q[name] && once('hem' + name, () => hem(Q[name])), hn = 'hair' + k.hair, X = [], sub = { [name]: top }, col = colour(w.moreCol || '#888'); if (!top) return;
    const put = l => { for (const e of l) if (e.sub) sub[e.sub] = e.q; else X.push({ q: e.q, g: e.g || 1, col: e.k === 'brass' ? [0.62, 0.45, 0.22] : e.k === 'wire' ? [0.42, 0.33, 0.20] : e.k === 'leather' ? colour(LOOKS.BAG) : col, fin: FIN[e.k], o: Object.assign({ plain: true }, e.o) }); };
    k.tuck = 0.030;   // the knees stay behind the hem, also when they bend
    if (k.hair === 'Long' && Q.hairLong) sub.hairLong = once('longer', () => longHair(Q.hairLong));
    if (w.more === 'scarf') { put(once('scarf' + top.name, () => scarf(top))); if (/^(Long|Bob|Curly|Bun)$/.test(k.hair) && Q[hn]) sub[hn] = once('over' + hn, () => overScarf(sub[hn] || Q[hn])); }
    if (w.more === 'cap') { put(once('cap', cap)); if (k.hair && Q[hn]) sub[hn] = once('under' + hn, () => underCap(sub[hn] || Q[hn])); }
    if (w.more === 'satchel') put(once('satchel' + top.name, () => satchel(top))); if (w.more === 'apron') put(once('apron' + top.name, () => apron(top))); if (w.more === 'slippers' && Q.leg) put(once('slippers', () => slippers(Q.leg)));
    if (k.beard && Q.beard) sub.beard = once('beard', () => beard(Q.beard)); if (w.glasses) put(once('glasses', glasses)); if (X.length) k.extra = X; if (Object.keys(sub).length) k.sub = sub;
  }
  // all of it for one figure, one thing at a time, so that no choice has to wait (lobby-mirror.js, while the panel opens)
  function* ready(fem) { const Q = PN.pieces(), T2 = fem ? 'F' : 'M'; for (const n of ['tunic' + T2, 'smock' + T2]) { if (!Q[n]) continue; for (const [k, f] of [['scarf', scarf], ['satchel', satchel], ['apron', apron]]) { once(k + n, () => f(once('hem' + n, () => hem(Q[n])))); yield; } } once('cap', cap); yield; once('glasses', glasses); yield; if (Q.leg) once('slippers', () => slippers(Q.leg)); yield; }
  return { wear, made, CAP, ready };
})();
