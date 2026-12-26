// Makes servers/share/worldmap.js, the flat map of the desk's "Visitors" page, from Natural Earth 1:110m (public domain) as packed by world-atlas (ISC).
//     node tools/worldmap.js <world-atlas>/countries-110m.json <i18n-iso-countries>/codes.json <out: worldmap.js>
// Equal Earth projection, Antarctica left out, arcs simplified once (so neighbours keep one border), whole numbers on a grid 1000 wide.
// A country or place too small to be seen at that size gets a dot. Keys are the two-letter codes Cloudflare gives.
const fs = require('fs'), zlib = require('zlib');
const [, , ATLAS, CODES, OUT] = process.argv;
const topo = JSON.parse(fs.readFileSync(ATLAS)), codes = JSON.parse(fs.readFileSync(CODES));
const byNumber = new Map(codes.map(c => [c[2], c[0]]));
const BY_NAME = { Kosovo: 'XK', 'N. Cyprus': 'CY', Somaliland: 'SO' };
const TOL = 0.5, SMALL = 14, WIDTH = 1000, NORTH = 84, SOUTH = -58;
const A1 = 1.340264, A2 = -0.081106, A3 = 0.000893, A4 = 0.003796, M = Math.sqrt(3) / 2, R = Math.PI / 180;
function earth(lon, lat) {
  const t = Math.asin(M * Math.sin(lat * R)), t2 = t * t, t6 = t2 * t2 * t2;
  return [lon * R * Math.cos(t) / (M * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2))), t * (A1 + A2 * t2 + t6 * (A3 + A4 * t2))];
}
const K = WIDTH / (2 * earth(180, 0)[0]), top = earth(0, NORTH)[1];
const at = (lon, lat) => { const [x, y] = earth(lon, lat); return [x * K + WIDTH / 2, (top - y) * K]; };
const HEIGHT = Math.ceil(at(0, SOUTH)[1]);

const { scale, translate } = topo.transform;
function far(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }
// arcs stay in degrees; how far a point may be left out is judged on the map
function simple(pts) {
  if (pts.length < 3) return pts;
  let worst = 0, i = 0; const a = at(...pts[0]), b = at(...pts[pts.length - 1]);
  for (let k = 1; k < pts.length - 1; k++) { const d = far(at(...pts[k]), a, b); if (d > worst) { worst = d; i = k; } }
  if (worst <= TOL && Math.abs(pts[0][0] - pts[pts.length - 1][0]) < 180) return [pts[0], pts[pts.length - 1]];
  if (!i) i = pts.length >> 1;
  return simple(pts.slice(0, i + 1)).concat(simple(pts.slice(i)).slice(1));
}
const arcs = topo.arcs.map(arc => {
  let x = 0, y = 0; const pts = arc.map(([dx, dy]) => { x += dx; y += dy; return [x * scale[0] + translate[0], y * scale[1] + translate[1]]; });
  const a = at(...pts[0]), from = p => Math.hypot(at(...p)[0] - a[0], at(...p)[1] - a[1]);
  if (pts.length > 3 && from(pts[pts.length - 1]) < 1e-6) {   // an island in one arc: cut where it is farthest from its start
    let m = 1; for (let k = 2; k < pts.length - 1; k++) if (from(pts[k]) > from(pts[m])) m = k;
    return simple(pts.slice(0, m + 1)).concat(simple(pts.slice(m)).slice(1));
  }
  return simple(pts);
});
// the part of a ring on one side of a meridian; the cut follows the meridian, which is a curve on the map
function half(r, edge, keep) {
  const out = [];
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], ina = keep(a[0]), inb = keep(b[0]);
    if (ina) out.push(a);
    if (ina !== inb) out.push([edge, a[1] + (b[1] - a[1]) * (edge - a[0]) / (b[0] - a[0]), 1]);
  }
  return out.flatMap((a, i) => { const b = out[(i + 1) % out.length]; if (!a[2] || !b[2]) return [a]; const n = Math.ceil(Math.abs(b[1] - a[1]) / 5) || 1; return Array.from({ length: n }, (_, k) => [a[0], a[1] + (b[1] - a[1]) * k / n]); });
}
// a ring in degrees, on the map: one that goes over the date line becomes two
function rings(list) {
  let r = list.reduce((out, i) => { const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]; return out.concat(out.length ? a.slice(1) : a); }, []);
  let turn = 0; r = r.map(([x, y], i) => { if (i) { const d = x + turn - prev; if (d > 180) turn -= 360; else if (d < -180) turn += 360; } prev = x + turn; return [x + turn, y]; });
  const lo = Math.min(...r.map(p => p[0])), hi = Math.max(...r.map(p => p[0]));
  const parts = lo >= -180.01 && hi <= 180.01 ? [r] : [0, -360, 360].map(shift => r.map(([x, y]) => [x + shift, y])).map(q => half(half(q, -180, x => x >= -180), 180, x => x <= 180));
  return parts.filter(q => q.length > 2).map(q => q.map(p => at(p[0], p[1])));
}
let prev = 0;
const area = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s / 2); };
function path(r) {
  const p = r.map(([x, y]) => [Math.round(x), Math.round(y)]).filter((q, i, a) => !i || q[0] !== a[i - 1][0] || q[1] !== a[i - 1][1]);
  if (p.length > 1 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1]) p.pop();
  if (p.length < 3) return '';
  const n = v => (v < 0 ? '' : ' ') + v;
  let s = 'M' + p[0][0] + n(p[0][1]) + 'l';
  for (let i = 1; i < p.length; i++) { const dx = p[i][0] - p[i - 1][0], dy = p[i][1] - p[i - 1][1]; s += (i > 1 ? n(dx) : String(dx)) + n(dy); }
  return s + 'z';
}

const shapes = new Map(), dots = {};
for (const g of topo.objects.countries.geometries) {
  const code = byNumber.get(g.id) || BY_NAME[g.properties.name];
  if (!code) { console.log('no code, left out:', g.properties.name); continue; }
  if (code === 'AQ') continue;
  const polys = g.type === 'Polygon' ? [g.arcs] : g.arcs;
  const all = polys.flatMap(p => p.flatMap(rings)).map(r => ({ r, a: area(r) })).sort((a, b) => b.a - a.a);
  const kept = all.filter((q, i) => !i || q.a >= 2.5).map(q => path(q.r)).join('');
  shapes.set(code, (shapes.get(code) || '') + kept);
  if (all[0].a < SMALL || !kept) { const r = all[0].r; dots[code] = [Math.round(r.reduce((s, p) => s + p[0], 0) / r.length), Math.round(r.reduce((s, p) => s + p[1], 0) / r.length)]; }
}
// places the 1:110m shapes do not have, or have only as part of another country: [latitude, longitude]
const SMALL_PLACES = { AD: [42.5, 1.6], AG: [17.1, -61.8], AI: [18.2, -63.1], AS: [-14.3, -170.7], AW: [12.5, -70], AX: [60.2, 20], BB: [13.2, -59.5], BH: [26, 50.5], BL: [17.9, -62.8], BM: [32.3, -64.8],
  BQ: [12.2, -68.3], CK: [-21.2, -159.8], CV: [16, -24], CW: [12.2, -69], DM: [15.4, -61.4], FM: [6.9, 158.2], FO: [62, -6.9], GD: [12.1, -61.7], GF: [4, -53], GG: [49.5, -2.6], GI: [36.1, -5.35], GP: [16.2, -61.6],
  GU: [13.4, 144.8], HK: [22.3, 114.2], IM: [54.2, -4.5], JE: [49.2, -2.1], KI: [1.4, 173], KM: [-11.7, 43.3], KN: [17.3, -62.7], KY: [19.3, -81.3], LC: [13.9, -61], LI: [47.15, 9.55], MC: [43.73, 7.4], MF: [18.1, -63.05],
  MH: [7.1, 171.4], MO: [22.2, 113.55], MP: [15.2, 145.7], MQ: [14.6, -61], MS: [16.7, -62.2], MT: [35.9, 14.4], MU: [-20.3, 57.6], MV: [3.2, 73.2], NF: [-29, 167.9], NR: [-0.5, 166.9], NU: [-19, -169.9],
  PF: [-17.6, -149.5], PM: [46.9, -56.3], PW: [7.5, 134.6], RE: [-21.1, 55.5], SC: [-4.6, 55.5], SG: [1.35, 103.8], SH: [-15.95, -5.7], SM: [43.94, 12.45], ST: [0.3, 6.7], SX: [18.04, -63.05], TC: [21.8, -71.8],
  TK: [-9.2, -171.8], TO: [-21.2, -175.2], TV: [-8.5, 179.2], VA: [41.9, 12.45], VC: [13.2, -61.2], VG: [18.4, -64.6], VI: [18.3, -64.9], WF: [-13.3, -176.2], WS: [-13.8, -172], YT: [-12.8, 45.2] };
for (const [code, [lat, lon]] of Object.entries(SMALL_PLACES)) if (!shapes.has(code)) dots[code] = at(lon, lat).map(Math.round);

// the edge of the world as this projection draws it, between the same latitudes: the ground the map stands on
const side = lon => Array.from({ length: 37 }, (_, i) => at(lon, NORTH - (NORTH - SOUTH) * i / 36).map(Math.round));
const edge = 'M' + side(180).concat(side(-180).reverse()).map(p => p.join(' ')).join('L') + 'z';
const world = JSON.stringify({ w: WIDTH, h: HEIGHT, edge, c: Object.fromEntries([...shapes].sort().filter(([, d]) => d)), dot: Object.fromEntries(Object.entries(dots).sort()) });
fs.writeFileSync(OUT, '// Made by tools/worldmap.js of the game; do not edit by hand. The flat map of the desk\'s "Visitors" page.\n'
  + '// Country shapes: Natural Earth 1:110m (public domain, naturalearthdata.com), by way of the npm package world-atlas 2.0.2\n'
  + '// (ISC licence, Copyright 2013-2019 Michael Bostock), projected (Equal Earth), simplified and rounded here.\n'
  + 'export const WORLD = ' + world + ';\n');
console.log(Object.keys(JSON.parse(world).c).length + ' shapes, ' + Object.keys(dots).length + ' dots, ' + world.length + ' bytes, packed ' + zlib.gzipSync(world, { level: 9 }).length);
