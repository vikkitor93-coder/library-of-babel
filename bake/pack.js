// Turns the baker's float results into src/art-gi.js: sets the brightness of every lamp group, codes to 8 bit, prints the measured light.
//   node bake/pack.js [--no-write]
const fs = require('fs'), path = require('path'), OUT = path.join(__dirname, 'out'), SRC = path.join(__dirname, '../src');
const f32 = n => { const b = fs.readFileSync(path.join(OUT, n)); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const S = 6, NG = 5, A = f32('A.f32'), B = f32('B.f32'), V = f32('V.f32'), Vk = f32('Vk.f32'), info = JSON.parse(fs.readFileSync(path.join(OUT, 'objects.json')));
const RX = 160, RW = 32, GR = f32('R.f32'), GRb = f32('Rb.f32');
const [nT, , nV] = fs.readFileSync(path.join(OUT, 'scene.txt'), 'utf8').split('\n')[0].split(' ').map(Number), bin = fs.readFileSync(path.join(OUT, 'scene.bin')), ab = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length);
const VP = new Float32Array(ab, nT * 44, nV * 3), VN = new Float32Array(ab, nT * 44 + nV * 12, nV * 3);
// ---------- measuring ----------
const C = 96, R = 64, DIR = { '+y': 0, '-y': 1, '+w': 2, '-w': 3, x: 4 }, lum = (r, g, b) => r * 0.2126 + g * 0.7152 + b * 0.0722;
const colOf = w => w < 15.25 ? w / 15.25 * 32 - 0.5 : 32 + (w - 15.25) / 3.05 * 64 - 0.5, rowOf = y => (y + 0.3) / 4.3 * 64 - 0.5;
const atA = (dir, w, y) => { const c = Math.max(0, Math.min(C - 1, Math.round(colOf(w)))), r = Math.max(0, Math.min(R - 1, Math.round(rowOf(y)))), i = ((DIR[dir] * R + r) * C + c) * 3; return lum(A[i], A[i + 1], A[i + 2]); };
const avg = (n, f) => { let s = 0; for (let i = 0; i < n; i++) s += f((i + 0.5) / n); return s / n; };
const verts = (ids, test, g) => { const v = []; info.V.forEach(o => { if (!ids.test(o.id)) return; for (let i = o.start; i < o.start + o.n; i++) if (Vk[i] === 1 && test(VP[i * 3], VP[i * 3 + 1], VP[i * 3 + 2], VN[i * 3], VN[i * 3 + 1], VN[i * 3 + 2])) v.push(V[i * NG + g]); }); v.sort((a, b) => a - b); return v; };
const mean = v => v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0, q = (v, p) => v.length ? v[Math.min(v.length - 1, Math.floor(v.length * p))] : 0;
const floorW = u => atA('+y', 15.6 + 2.1 * u, 0.02);
const T = { day: 1.2, bed: 1.0, bath: 1.05, stairs: 0.85, hall: 0.55 };      // target light where people look first
const k = [T.day / avg(40, floorW), T.bed / mean(verts(/^bedFloor$/, (x, y, z, a, b) => b > 0.9 && x > 1.7 && x < 2.8 && z > -28.7 && z < -18.8, 1)), T.bath / mean(verts(/^bathFloor$/, (x, y, z, a, b) => b > 0.9 && x > 1.7 && x < 4.9 && z > -32.8 && z < -29.1, 2)),
  T.stairs / mean(verts(/^(swFloor|swLanding)$/, (x, y, z, a, b) => b > 0.9 && x > -0.9 && x < 1.3 && z < -18.6, 3)), T.hall / mean(verts(/^wall(Top|Mid|R|L)$/, (x, y, z, a, b, c) => c > 0.9 && y > 0.3, 4))].map(v => isFinite(v) && v > 0 ? v : 1);
const SAT = 1; for (let i = 0; i < A.length; i += 3) { const l = lum(A[i], A[i + 1], A[i + 2]); for (let m = 0; m < 3; m++) A[i + m] = (l + (A[i + m] - l) * SAT) * k[0]; }   // 1 = as computed (the shader decides how much colour of the bounce it shows)
 for (let i = 0; i < B.length; i++) B[i] *= k[i % NG]; for (let i = 0; i < V.length; i++) V[i] *= k[i % NG];
for (let i = 0; i < GR.length; i++) GR[i] *= k[i % NG]; for (let i = 0; i < GRb.length; i++) GRb[i] *= k[0];
const f2 = v => v.toFixed(2);
console.log('lamp strength (radiance per unit emi): day', k.map(v => v.toFixed(2)).join(' bed/bath/stairs/hall '));
console.log('walkway floor', f2(avg(40, floorW)), 'near rail', f2(atA('+y', 15.5, 0.02)), 'middle', f2(atA('+y', 16.8, 0.02)), 'at the shelves', f2(atA('+y', 17.7, 0.02)));
console.log('books, top to bottom', [3.5, 3, 2.5, 2, 1.5, 1, 0.5, 0.2].map(y => f2(atA('-w', 17.95, y))).join(' '), '| board fronts', [3.6, 2.7, 1.8, 0.9, 0.1].map(y => f2(atA('-w', 17.88, y))).join(' '));
const shelf = k => avg(8, u => atA('-w', 17.985, 0.05 + 0.457 * k + 0.05 + u * 0.33)); console.log('book rows, top to bottom', [7, 6, 5, 4, 3, 2, 1, 0].map(k => f2(shelf(k))).join(' '));
const rgbA = (dir, w, y) => { const c = Math.round(colOf(w)), r = Math.round(rowOf(y)), i = ((DIR[dir] * R + r) * C + c) * 3; return [0, 1, 2].map(m => f2(A[i + m])).join('/'); }; console.log('colour: ceiling', rgbA('-y', 16.8, 3.96), 'floor', rgbA('+y', 15.6, 0.02), 'books', rgbA('-w', 17.985, 1.7), 'chasm', rgbA('-w', 5, 2));
console.log('ceiling', [16.4, 16.8, 17.2, 17.5].map(w => f2(atA('-y', w, 3.96))).join(' '), '| chasm facing walls', f2(avg(20, u => atA('+w', 7, u * 3.9))), f2(avg(20, u => atA('-w', 7, u * 3.9))), 'up', f2(atA('+y', 5, 2)), 'down', f2(atA('-y', 5, 2)), '| outside of the balustrade', f2(atA('-w', 15.0, 0.5)), '| rail top', f2(atA('+y', 15.27, 1.15)));
const rep = (name, v) => console.log(name.padEnd(28), 'mean', f2(mean(v)), ' 5%', f2(q(v, 0.05)), ' median', f2(q(v, 0.5)), ' 95%', f2(q(v, 0.95)), ' n', v.length);
rep('bedroom aisle floor (bed)', verts(/^bedFloor$/, (x, y, z, a, b) => b > 0.9 && x > 1.7 && x < 2.8 && z > -28.7 && z < -18.8, 1)); rep('under the beds (bed)', verts(/^bedFloor$/, (x, y, z, a, b) => b > 0.9 && x > 3.3 && x < 4.8 && z > -28.3 && z < -19.8, 1));
rep('bedroom floor (day)', verts(/^bedFloor$/, (x, y, z, a, b) => b > 0.9 && x > 1.7 && x < 2.8 && z > -21 && z < -18.8, 0)); rep('bedroom right wall (bed)', verts(/^bed(WallR|LinR)$/, (x, y, z, a) => a < -0.9 && y > 1 && z > -28.7, 1)); rep('bedroom ceiling (bed)', verts(/^bedCeil$/, (x, y, z, a, b) => b < -0.9 && z > -28.7 && z < -18.6 && x < 4.9 && x > 1.6, 1));
rep('bathroom floor (bath)', verts(/^bathFloor$/, (x, y, z, a, b) => b > 0.9 && x > 1.7 && x < 4.9 && z > -32.8 && z < -29.1, 2)); rep('bathroom back wall (bath)', verts(/^bath(Back|LinB)$/, (x, y, z, a, b, c) => c > 0.9 && x > 1.7 && x < 4.9, 2));
rep('stairs landings (stairs)', verts(/^(swFloor|swLanding)$/, (x, y, z, a, b) => b > 0.9 && x > -0.9 && x < 1.3 && z < -18.6, 3)); rep('rest wall (day)', verts(/^wall(Top|Mid|R|L)$/, (x, y, z, a, b, c) => c > 0.9 && y > 0.1, 0)); rep('rest wall (hall lamp)', verts(/^wall(Top|Mid|R|L)$/, (x, y, z, a, b, c) => c > 0.9 && y > 0.1, 4));
// ---------- coding ----------
const enc = e => Math.max(0, Math.min(255, Math.round(255 * Math.sqrt(Math.max(0, e) / S))));
const a8 = Buffer.alloc(A.length); for (let i = 0; i < A.length; i++) a8[i] = enc(A[i]);
const BX = 16, BY = 12, BZ = 40, b8 = Buffer.alloc(BX * BY * BZ * 6 * 3);
for (let d = 0; d < 6; d++) for (let y = 0; y < BY; y++) for (let z = 0; z < BZ; z++) for (let x = 0; x < BX; x++) { const s = (((d * BY + y) * BZ + z) * BX + x) * NG, o = ((d * BZ + z) * BX * BY + y * BX + x) * 3; b8[o] = enc(B[s]); b8[o + 1] = enc(B[s + 1]); b8[o + 2] = enc(B[s + 2] + B[s + 3] + B[s + 4]); }
// rest-area patch: R day light relative to volume A (128 = same), G hall lamp, B stairwell lamp, A bedroom lamps (falling out of the doorways)
const r8 = Buffer.alloc(RX * RW * 2 * 4); let rmin = 9;
const bilA = (dir, w, y) => { const u = Math.min(C - 1, Math.max(0, colOf(w))), v = Math.min(R - 1, Math.max(0, rowOf(y))), c = Math.floor(u), r = Math.floor(v), c1 = Math.min(C - 1, c + 1), r1 = Math.min(R - 1, r + 1), g = (a, b) => { const i = ((DIR[dir] * R + a) * C + b) * 3; return Math.sqrt(lum(A[i], A[i + 1], A[i + 2])); }, q = (g(r, c) * (1 - u + c) + g(r, c1) * (u - c)) * (1 - v + r) + (g(r1, c) * (1 - u + c) + g(r1, c1) * (u - c)) * (v - r); return q * q; };
for (let x = 0; x < RX; x++) { const xx = -6 + (x + 0.5) / RX * 16.64, rest = xx > 0.05 && xx < 3.02; for (let t = 0; t < 2; t++) for (let w = t ? 26 : rest ? 32 : 28; w < RW; w++) for (let g = 0; g < NG; g++) GR[((t * RW + w) * RX + x) * NG + g] = GR[((t * RW + (t ? 25 : 27)) * RX + x) * NG + g]; }
for (let x = 0; x < RX; x++) for (let g = 0; g < NG; g++) GR[x * NG + g] = GR[(RX + x) * NG + g];      // under the foot of the balustrade: its top takes the light of the floor beside it
for (let t = 0; t < 2; t++) for (let w = 0; w < RW; w++) { const ww = 15.25 + (w + 0.5) / RW * 3.05, base = Math.max(1e-3, bilA(t ? '-y' : '+y', ww, t ? 3.95 : 0.006)); for (let x = 0; x < RX; x++) { const i = (t * RW + w) * RX + x, e = GR.subarray(i * NG, i * NG + NG), edge = Math.min(1, x / 14, (RX - 1 - x) / 14), ratio = 1 + (Math.min(1.25, e[0] / base) - 1) * edge; rmin = Math.min(rmin, ratio); r8[i * 4] = Math.max(0, Math.min(255, Math.round(ratio * 128))); r8[i * 4 + 1] = enc(e[4]); r8[i * 4 + 2] = enc(e[3]); r8[i * 4 + 3] = enc(e[1] + e[2]); } }
const at = (t, x, w, g) => GR[((t * RW + Math.floor((w - 15.25) / 3.05 * RW)) * RX + Math.floor((x + 6) / 16.64 * RX)) * NG + g];
console.log('rest-area floor under the hall lamp', f2(at(0, 2.3, 17.1, 4)), ' 3 m along', f2(at(0, 5.3, 17.1, 4)), ' ceiling 1 m from it', f2(at(1, 3.3, 17.1, 4)), '| spill in front of the stairs door', f2(at(0, 0.8, 18.1, 3)), 'bedroom door', f2(at(0, 2.3, 18.1, 1)), '| darkest day ratio', f2(rmin));
const v8 = Buffer.alloc(nV * 4), OV = {}; let clip = 0;
for (let t = 0; t < nV; t += 3) { let bath = 0, oth = 0; for (let j = t; j < t + 3; j++) { bath += V[j * NG + 2]; oth += V[j * NG + 3] + V[j * NG + 4]; } const useBath = bath > oth; for (let j = t; j < t + 3; j++) { const e = V.subarray(j * NG, j * NG + NG); v8[j * 4] = enc(e[0]); v8[j * 4 + 1] = enc(e[1]); v8[j * 4 + 2] = enc(useBath ? e[2] : e[3] + e[4]); v8[j * 4 + 3] = useBath ? 255 : Math.round(127 * e[4] / (e[3] + e[4] + 1e-6)); if (Math.max(...e) > S) clip++; } }
// what the page would show without a table: volume B (rooms) or A (gallery), read like its shader does
const dec = v => { v /= 255; return v * v * S; };
function volB(p, n) {
  const g = [(p[0] + 1.1) / 6.2 * BX, p[1] / 4.3 * BY, (-p[2] - 18.3) / 14.8 * BZ].map((v, i) => Math.min([BX, BY, BZ][i] - 0.5, Math.max(0.5, v)) - 0.5), i = g.map(Math.floor), f = g.map((v, c) => v - i[c]), out = [0, 0, 0];
  [n[0] > 0 ? 0 : 1, n[1] > 0 ? 2 : 3, n[2] < 0 ? 4 : 5].forEach((d, ax) => { const w2 = n[ax] * n[ax]; if (w2 < 1e-3) return; const q = [0, 0, 0]; for (let k = 0; k < 8; k++) { const w = (k & 1 ? f[0] : 1 - f[0]) * (k & 2 ? f[1] : 1 - f[1]) * (k & 4 ? f[2] : 1 - f[2]); if (!w) continue; const o = ((d * BZ + i[2] + (k >> 2 & 1)) * BX * BY + (i[1] + (k >> 1 & 1)) * BX + i[0] + (k & 1)) * 3; for (let m = 0; m < 3; m++) q[m] += b8[o + m] * w; } for (let m = 0; m < 3; m++) out[m] += dec(q[m]) * w2; }); return out;
}
const volA = (p, n) => { const g = d => { const c = Math.max(0, Math.min(C - 1, Math.round(colOf(-p[2])))), r = Math.max(0, Math.min(R - 1, Math.round(rowOf(p[1])))), i = ((d * R + r) * C + c) * 3; return lum(A[i], A[i + 1], A[i + 2]); }; return [g(4) * n[0] * n[0] + g(n[1] > 0 ? 0 : 1) * n[1] * n[1] + g(n[2] < 0 ? 2 : 3) * n[2] * n[2], 0, 0]; };
// tables only where they pay: hidden things go, then the ones that gain least per byte until the file fits
const dropped = [], LIMIT = 1190 * 1024 - (a8.length + b8.length + r8.length) * 4 / 3 - 9000, list = [];
info.V.forEach(o => {
  let seen = 0, gain = 0; for (let i = o.start; i < o.start + o.n; i += 3) {
    const a = i * 3, e = [VP[a + 3] - VP[a], VP[a + 4] - VP[a + 1], VP[a + 5] - VP[a + 2]], f = [VP[a + 6] - VP[a], VP[a + 7] - VP[a + 1], VP[a + 8] - VP[a + 2]], area = Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2; if (area < 1e-9) continue;
    for (let j = i; j < i + 3; j++) { if (Vk[j] !== 1) continue; const p = [VP[j * 3], VP[j * 3 + 1], VP[j * 3 + 2]], n = [VN[j * 3], VN[j * 3 + 1], VN[j * 3 + 2]], room = p[2] < -18.35, v = room ? volB(p, n) : volA(p, n), t = [0, 1, 2].map(m => dec(v8[j * 4 + m])), l = t[0] + t[1] + t[2]; if (l < 0.012) continue; seen++; gain += area / 3 * Math.min(1, Math.abs(Math.sqrt(t[0] + t[1] + t[2]) - Math.sqrt(v[0] + v[1] + v[2] + (room ? 0 : t[2] * 0.7)))); }
  }
  if (seen < o.n * 0.02) dropped.push(o.id); else list.push({ o, seen, gain, bytes: o.n * 16 / 3 + 40 });
});
// twins (seven beds, both halves of an arch, both handrails) are kept or dropped together, or they would be lit differently side by side
const family = id => id.replace(/^bed\d+/, 'bed#').replace(/^arch[AB][LR]/, 'arch').replace(/^key[AB]$/, 'key').replace(/^swHand[LR]$/, 'swHand').replace(/^(hallB|b)owl$/, 'bowl');
const fam = {}; list.forEach(q => { const f = fam[family(q.o.id)] = fam[family(q.o.id)] || { m: [], gain: 0, bytes: 0 }; f.m.push(q); f.gain += q.gain; f.bytes += q.bytes; });
let total = list.reduce((a, q) => a + q.bytes, 0); const thin = [], ranked = Object.values(fam).sort((a, b) => a.gain / a.bytes - b.gain / b.bytes);
ranked.forEach(f => { if (total > LIMIT) { f.out = true; total -= f.bytes; } });
ranked.slice().reverse().forEach(f => { if (f.out && total + f.bytes <= LIMIT) { f.out = false; total += f.bytes; } });      // use up what a big family left free
ranked.forEach(f => { if (f.out) f.m.forEach(q => { q.out = true; thin.push(q.o.id); }); });
let used = 0; list.forEach(({ o, out }) => { if (out) return; used += o.n; const e = { h: o.h, n: o.n }; if (o.r) e.r = o.r; e.d = v8.subarray(o.start * 4, (o.start + o.n) * 4).toString('base64'); OV[o.id] = e; });
fs.writeFileSync(path.join(OUT, 'A.u8'), a8); fs.writeFileSync(path.join(OUT, 'B.u8'), b8); fs.writeFileSync(path.join(OUT, 'V.u8'), v8); fs.writeFileSync(path.join(OUT, 'R.u8'), r8);
const js = '// generated by bake/run.sh: baked light, see LOOK.md\nconst ART_GI = ' + JSON.stringify({ S, A: { cols: C, rows: R, dirs: ['+y', '-y', '+w', '-w', 'x'], data: a8.toString('base64') }, B: { n: [BX, BY, BZ], min: [-1.1, 0, 18.3], max: [5.1, 4.3, 33.1], dirs: ['+x', '-x', '+y', '-y', '+w', '-w'], data: b8.toString('base64') }, R: { n: [RX, RW], x: [-6, 10.64], w: [15.25, 18.3], tiles: ['floor', 'ceiling'], of: info.patch, h: info.patchH, data: r8.toString('base64') }, V: OV }) + ';\n';
if (!process.argv.includes('--no-write')) fs.writeFileSync(path.join(SRC, 'art-gi.js'), js);
console.log('art-gi.js', (js.length / 1024).toFixed(0), 'KB  (A', (a8.length * 4 / 3 / 1024).toFixed(0), 'B', (b8.length * 4 / 3 / 1024).toFixed(0), 'R', (r8.length * 4 / 3 / 1024).toFixed(0), 'V', (used * 16 / 3 / 1024).toFixed(0), 'KB,', used, 'vertices)', '| objects with a table', Object.keys(OV).length + '.', dropped.length ? 'Hidden, no table: ' + dropped.join(' ') : '', thin.length ? '| volume light is close enough: ' + thin.join(' ') : '', clip ? 'clipped ' + clip : '');
