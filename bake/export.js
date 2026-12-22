// Exports the default template's geometry (segment-local metres, left gallery) for the light baker (bake.c).
//   node bake/export.js            -> bake/out/scene.txt (numbers) + bake/out/scene.bin (float arrays) + bake/out/objects.json
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
global.THREE = require(path.join(ROOT, 'test/node_modules/three/build/three.js'));
const run = f => vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'src', f), 'utf8'), { filename: f });
['geo.js', 'gallery-geo.js', 'props.js', 'tpl-gallery.js', 'tpl-rest.js'].forEach(run);
let galleryIds = new Set(); { const f = TPL_GALLERY; TPL_GALLERY = function (...a) { const r = f(...a); galleryIds = new Set(r.map(o => o.id)); return r; }; }
run('segment.js');
const T = SEGT.DEFAULT, G = T.g, L = G.segLen, H = G.floorH, WALL = G.chasm / 2 + G.walkway, RAIL = G.chasm / 2;
// ---------- the same maths as eff / objMatrix in src/world.js ----------
function eff(o, t) {
  const g = t.g, s = o.size.slice(), p = o.pos.slice();
  if (o.fit === 'seg' || o.fit === 'segwalk') { s[0] = g.segLen; p[0] = g.segLen / 2; }
  let z = o.anchor === 'wall' ? -(g.chasm / 2 + g.walkway) + p[2] : o.anchor === 'rail' ? -g.chasm / 2 + p[2] : p[2];
  if (o.fit === 'walk' || o.fit === 'segwalk') { s[2] = g.walkway + 0.3; z = -(g.chasm / 2 + g.walkway / 2) + 0.15; }
  if (o.type === 'shelves') s[1] = SEGT.shelfHeight(t);
  return { s, p: [p[0], p[1], z] };
}
function objMatrix(o, t) {
  const e = eff(o, t), D = Math.PI / 180, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rot[0] * D, o.rot[1] * D, o.rot[2] * D, 'XYZ'));
  const M = new THREE.Matrix4().compose(new THREE.Vector3(e.p[0], e.p[1], e.p[2]), q, new THREE.Vector3(o.scale[0], o.scale[1], o.scale[2]));
  if (o.inter === 'door' && o.params.open) { const h = e.s[0] / 2; M.multiply(new THREE.Matrix4().makeTranslation(-h, 0, 0)).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)).multiply(new THREE.Matrix4().makeTranslation(h, 0, 0)); }
  return M;
}
// ---------- surface colours for the bounce light (linear) ----------
const lin = hex => [1, 3, 5].map(i => { const v = parseInt(hex.substr(i, 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
const FIN = { marble: [0.73, 0.725, 0.715], marbleDark: [0.10, 0.10, 0.11], plaster: [0.77, 0.75, 0.71], brass: [0.55, 0.42, 0.24], steel: [0.5, 0.5, 0.5], metal: [0.5, 0.5, 0.5], porcelain: [0.80, 0.80, 0.79], linen: [0.82, 0.81, 0.79],
  wool: [0.85, 0.85, 0.85], wood: [0.20, 0.12, 0.07], walnut: [0.20, 0.12, 0.07], hatch: [0.6, 0.45, 0.28], tiles: [0.76, 0.76, 0.74], hex: [0.66, 0.65, 0.63], paint: [1, 1, 1], floortiles: [0.76, 0.76, 0.74], carpet: [0.113, 0.114, 0.113], stone: [0.5, 0.48, 0.45], books: [0.64, 0.635, 0.625], balusters: [0.73, 0.725, 0.715],
  clock: [0.62, 0.6, 0.56], daysign: [0.02, 0.02, 0.02], rules: [0.62, 0.61, 0.58], kiosk: [0.6, 0.58, 0.54], text: [0.4, 0.4, 0.4] };
const FACE = new Set(['clock', 'daysign', 'rules', 'kiosk', 'text', 'hatch']);     // printed faces: their glow is only in the letters
const NOLIGHT = new Set(['daysign']), CLOTH = new Set(['blanket', 'fitsheet', 'towelrail', 'towel']);      // small glows that do not light the room; open sheets of cloth (seen from both sides)
const TINTFREE = new Set(['clock', 'daysign', 'rules', 'kiosk', 'books', 'balusters']);
function albedo(finish, color, id) {
  const c = lin(color || '#ffffff'); if (finish === 'none' || !FIN[finish]) return c.map(v => Math.min(0.82, v));
  let f = FIN[finish]; if (id === 'floor' && finish === 'marble') f = [0.69, 0.685, 0.675];
  return TINTFREE.has(finish) ? f : f.map((v, i) => v * c[i]);
}
// rooms (free space) used to decide which faces of the big flat boxes are worth fine vertices: x0,x1,y0,y1,z0,z1
const ROOMS = [[-1.0, 1.45, 0, 4.3, -23.95, -18.3], [1.45, 5.0, 0, 2.8, -29.0, -18.3], [1.45, 5.0, 0, 2.8, -33.0, -28.9], [-3, 7, 0, 4.0, -18.3, -14]];
const inRoom = (x, y, z) => ROOMS.some(r => x > r[0] && x < r[1] && y > r[2] + 0.01 && y < r[3] && z > r[4] && z < r[5]);
// ---------- collect ----------
const P = [], TM = [], TO = [], mats = [], matKey = new Map(), lights = [], strips = [], V = { p: [], n: [], objs: [] }, objInfo = [];
function matId(m) { const k = JSON.stringify(m); let i = matKey.get(k); if (i == null) { i = mats.length; mats.push(m); matKey.set(k, i); } return i; }
const v3 = new THREE.Vector3(), nm = new THREE.Matrix3();
function world(geo, M) { // non-indexed positions and normals in segment space
  const g = geo.index ? geo.toNonIndexed() : geo, a = g.attributes.position, b = g.attributes.normal, n = a.count, p = new Float64Array(n * 3), q = new Float64Array(n * 3); nm.getNormalMatrix(M);
  for (let i = 0; i < n; i++) { v3.fromBufferAttribute(a, i).applyMatrix4(M); p[i * 3] = v3.x; p[i * 3 + 1] = v3.y; p[i * 3 + 2] = v3.z; if (b) { v3.fromBufferAttribute(b, i).applyMatrix3(nm).normalize(); q[i * 3] = v3.x; q[i * 3 + 1] = v3.y; q[i * 3 + 2] = v3.z; } }
  return { p, n: q };
}
const unknown = new Set();
T.objects.forEach((o, oi) => {
  const e = eff(o, T), src = SEGT.matSrc(o, T), M = objMatrix(o, T), gal = galleryIds.has(o.id); let parts;
  try { parts = GEO.build(o, e.s, T); } catch (err) { console.log('GEOMETRY ERROR', o.id, o.type, err.message); return; }
  const stateful = o.inter === 'door' || !!o.params.mirror, movable = ['pickup', 'wear', 'blanket'].includes(o.inter);
  let hasRepeat = false, allGlow = true, allGlass = true, nV = 0; const VP = [];
  parts.forEach((p, pi) => {
    if (p.repeat && p.repeat.max) { hasRepeat = true; return; }   // the close-up version of something that also comes as a light version
    const finish = p.finish || src.tex || 'none', color = p.color || src.color, opacity = p.opacity != null ? p.opacity : src.mat.opacity, emi = p.emi != null ? p.emi : src.mat.emi, emissive = p.emissive || src.mat.emissive;
    if (finish !== 'none' && finish !== 'glass' && !FIN[finish]) unknown.add(finish);
    const glow = emi > 0 && emissive !== '#000000' && !FACE.has(finish) && !NOLIGHT.has(o.id), glass = opacity < 0.6;
    if (p.repeat) hasRepeat = true; if (!glow) allGlow = false; if (!glass) allGlass = false;
    let group = -1; if (glow) group = gal ? 0 : o.params.group === 1 ? 1 : o.params.group === 2 ? 2 : 3;
    let geos = [p.geo];
    if (finish === 'balusters') { geos = []; const n = Math.round(e.s[0] / 0.25); for (let i = 0; i < n; i++) geos.push(GEO.boxG(0.105, e.s[1], 0.09, -e.s[0] / 2 + 0.125 + i * 0.25, 0, 0)); } // old look: a picture on a plane
    if (p.repeat) { const r = p.repeat; geos = []; for (let i = 0; i < r.n; i++) { if (r.skip && r.skip.includes(i)) continue; const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone(); g.translate(r.x0 + i * r.dx, 0, 0); geos.push(g); } }
    const flags = (p.flat || (CLOTH.has(o.type) && finish !== 'brass') ? 1 : 0) | (gal ? 2 : 0) | (movable ? 4 : 0) | (glow ? 8 : 0);
    const mi = matId({ a: albedo(finish, color, o.id).map(v => +v.toFixed(4)), g: group, e: glow ? emi : 0, f: flags });
    geos.forEach(g => {
      const w = world(g, M), nt = w.p.length / 9; if (glass && !glow) return;
      let x0 = 1e9, x1 = -1e9; for (let i = 0; i < w.p.length; i += 3) { x0 = Math.min(x0, w.p[i]); x1 = Math.max(x1, w.p[i]); }
      for (let i = 0; i < nt; i++) { for (let k = 0; k < 9; k++) P.push(w.p[i * 9 + k]); TM.push(mi); TO.push(oi); }
      if (glow) {
        const tris = []; for (let i = 0; i < nt; i++) tris.push(Array.from(w.p.subarray(i * 9, i * 9 + 9)));
        if (group === 0 || x1 - x0 > 2.5) { // long light: a cross-section of straight faces, repeated along x
          tris.forEach(t => {
            const e1 = [t[3] - t[0], t[4] - t[1], t[5] - t[2]], e2 = [t[6] - t[0], t[7] - t[1], t[8] - t[2]], N = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...N); if (l < 1e-9) return;
            if (Math.abs(N[0] / l) > 0.02) return; const pts = []; [0, 3, 6].forEach(k => { const q = [t[k + 2], t[k + 1]]; if (!pts.some(z => Math.hypot(z[0] - q[0], z[1] - q[1]) < 1e-5)) pts.push(q); }); if (pts.length !== 2) return;
            pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const key = pts.flat().map(v => v.toFixed(4)).join() + (N[2] > 0) + (N[1] > 0) + '|' + group + '|' + emi; let s = strips.find(q => q.key === key);
            if (!s) strips.push(s = { key, group, emi, a: pts[0], b: pts[1], nz: N[2] / l, ny: N[1] / l, iv: [], id: o.id });
            const xa = Math.min(t[0], t[3], t[6]), xb = Math.max(t[0], t[3], t[6]); if (!s.iv.some(v => Math.abs(v[0] - xa) < 1e-3 && Math.abs(v[1] - xb) < 1e-3)) s.iv.push([xa, xb]);
          });
        } else {
          let area = 0; tris.forEach(t => { area += new THREE.Vector3(t[3] - t[0], t[4] - t[1], t[5] - t[2]).cross(new THREE.Vector3(t[6] - t[0], t[7] - t[1], t[8] - t[2])).length() / 2; });
          const bulb = ['globe', 'light', 'spot', 'sphere'].includes(o.type) && area < 0.6;      // a small lamp is far brighter than a panel: give it the power of a 0.35 m2 one
          lights.push({ id: o.id, group, emi: bulb ? emi * 0.35 / area : o.id === 'kiosk' ? (emi < 0.9 ? 0.016 : 0.012 / area) : emi, tris });
        }
      }
    });
    VP.push({ p, finish, glass, glow });
  });
  // per-vertex light: every static rest-area object
  if (!gal && !stateful && !hasRepeat && !allGlow && !allGlass) {
    // which faces are seen (only for big flat boxes: hidden sides stay coarse)
    let r = 0; const big = Math.max(...e.s) > 0.7; const isFloor = /Floor|Landing|showerTray|^(bed|bath)Ceil$/i.test(o.id), isWall = /lining$/.test(o.type) || /^wall/.test(o.id), small = o.tag === 'bed';
    if (big && !small) r = isFloor ? 0.22 : isWall ? 0.28 : o.id === 'kiosk' ? 0.2 : 0.42;
    else if (small && (o.type === 'box')) r = 0.42;
    let mask = 0;
    if (r) VP.forEach(q => { const g = q.p.geo.index ? q.p.geo.toNonIndexed() : q.p.geo, w = world(g, M), a = g.attributes.position.array;
      for (let i = 0; i < w.p.length; i += 9) { // sample points on the face, 3 cm in front of it
        const t = w.p, e1 = [t[i + 3] - t[i], t[i + 4] - t[i + 1], t[i + 5] - t[i + 2]], e2 = [t[i + 6] - t[i], t[i + 7] - t[i + 1], t[i + 8] - t[i + 2]]; let N = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(...N) || 1; N = N.map(v => v / l);
        const A = [a[i + 3] - a[i], a[i + 4] - a[i + 1], a[i + 5] - a[i + 2]], B = [a[i + 6] - a[i], a[i + 7] - a[i + 1], a[i + 8] - a[i + 2]], bit = BAKE.faceBit(A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]);
        if (mask & bit) continue; let seen = false;
        for (let u = 0; u <= 8 && !seen; u++) for (let v = 0; u + v <= 8 && !seen; v++) seen = inRoom(...[0, 1, 2].map(c => t[i + c] + e1[c] * u / 8 + e2[c] * v / 8 + N[c] * 0.03));
        if (seen) mask |= bit;
      } });
    let rr = r ? (mask === 63 ? r : [r, mask]) : 0; const cnt = q => { const g = q.p.geo.index ? q.p.geo.toNonIndexed() : q.p.geo; return (rr ? BAKE.refine(g, rr) : g).attributes.position.count; };
    if (rr) { const n0 = VP.reduce((a, q) => a + (q.p.geo.index ? q.p.geo.index.count : q.p.geo.attributes.position.count), 0), cap = isFloor ? 1e9 : o.id === 'kiosk' ? 8000 : isWall ? Math.max(1.9 * n0, 5200) : Math.max(1.9 * n0, 2400); for (let k = 0; k < 8 && VP.reduce((a, q) => a + cnt(q), 0) > cap; k++) { r = +(r * 1.35).toFixed(3); if (r > 3) { rr = 0; break; } rr = mask === 63 ? r : [r, mask]; } }   // ornate things already have corners enough
    const start = V.p.length / 3; let n = 0; const ranges = [];
    VP.forEach(q => { let g = q.p.geo.index ? q.p.geo.toNonIndexed() : q.p.geo; if (rr) g = BAKE.refine(g, rr); const w = world(g, M); for (let i = 0; i < w.p.length; i++) { V.p.push(w.p[i]); V.n.push(w.n[i]); } ranges.push(w.p.length / 3); n += w.p.length / 3; });
    V.objs.push({ id: o.id, type: o.type, start, n, r: rr, h: BAKE.hash(o, src), movable, tag: o.tag, oi, ranges, mats: VP.map(q => { const p = q.p, f = p.finish || src.tex || 'none'; return { a: q.glow ? [-1, -1, -1] : albedo(f, p.color || src.color, o.id), glass: q.glass }; }) });
  }
  objInfo.push({ id: o.id, gal });
});
// an unseen line of light just in front of the cornice, so the wall of books glows at the top and falls off downwards as in the reference
const WW = { w: 17.36, y: 3.80, half: 0.03, nz: -0.62, ny: -0.785, emi: 0.55 };
strips.push({ group: 0, emi: WW.emi, a: [-WW.w - WW.half * WW.ny, WW.y + WW.half * WW.nz], b: [-WW.w + WW.half * WW.ny, WW.y - WW.half * WW.nz], nz: WW.nz, ny: WW.ny, iv: [[0, L]] });
// ---------- write ----------
const nT = TM.length, buf = [new Float32Array(P), new Int32Array(TM), new Int32Array(TO), new Float32Array(V.p), new Float32Array(V.n)];
const vobj = new Int32Array(V.p.length / 3); V.objs.forEach((o, i) => vobj.fill(i, o.start, o.start + o.n)); buf.push(vobj);
const valb = new Float32Array(V.p.length); V.objs.forEach(o => { let k = o.start; o.ranges.forEach((n, i) => { for (let j = 0; j < n; j++, k++) valb.set(o.mats[i].a, k * 3); }); }); buf.push(valb);
fs.writeFileSync(path.join(OUT, 'scene.bin'), Buffer.concat(buf.map(a => Buffer.from(a.buffer, a.byteOffset, a.byteLength))));
const ln = []; ln.push(`${nT} ${mats.length} ${V.p.length / 3} ${V.objs.length} ${lights.length} ${strips.length}`, `${L} ${H} ${RAIL} ${WALL}`);
mats.forEach(m => ln.push(`${m.a.join(' ')} ${m.g} ${m.e} ${m.f}`));
V.objs.forEach(o => ln.push(`${o.start} ${o.n} ${o.movable ? 1 : /^(mattress|fitsheet)$/.test(o.type) ? 2 : 0} ${o.oi}`));
lights.forEach(l => { ln.push(`${l.group} ${l.emi} ${l.tris.length} ${l.id}`); l.tris.forEach(t => ln.push(t.map(v => v.toFixed(5)).join(' '))); });
strips.forEach(s => ln.push(`${s.group} ${s.emi} ${s.a[0].toFixed(5)} ${s.a[1].toFixed(5)} ${s.b[0].toFixed(5)} ${s.b[1].toFixed(5)} ${s.nz.toFixed(5)} ${s.ny.toFixed(5)} ${s.iv.length} ${s.iv.map(v => v.map(x => x.toFixed(4)).join(' ')).join(' ')}`));
fs.writeFileSync(path.join(OUT, 'scene.txt'), ln.join('\n') + '\n');
const PATCH = ['kiosk', 'hallFountain', 'hallBowl', 'hallLamp', 'wallL', 'wallMid', 'wallR', 'wallTop', 'strip'];   // what shapes the rest-area patch
fs.writeFileSync(path.join(OUT, 'objects.json'), JSON.stringify({ L, H, patch: PATCH, patchH: PATCH.map(id => { const o = T.objects.find(x => x.id === id); return o ? BAKE.hash(o, SEGT.matSrc(o, T)) : ''; }), V: V.objs.map(o => ({ id: o.id, start: o.start, n: o.n, r: o.r, h: o.h, tag: o.tag })) }));
console.log('triangles', nT, 'materials', mats.length, 'V vertices', V.p.length / 3, 'in', V.objs.length, 'objects | lights', lights.map(l => l.id + ':' + l.group + ':' + l.tris.length).join(' '), '| strip faces', strips.length);
if (unknown.size) console.log('WARNING: no bounce colour for finish', [...unknown].join(', '), '(add it to FIN in export.js)');
const big = V.objs.slice().sort((a, b) => b.n - a.n).slice(0, 8).map(o => o.id + ' ' + o.n).join(', '); console.log('largest V:', big);
