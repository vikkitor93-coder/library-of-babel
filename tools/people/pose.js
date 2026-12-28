// Pose viewer without a browser: runs the page's own people code (npc.js, people-geo.js) in node, writes the posed people
// and the things around them as triangles, and draws them with ./render (own small renderer).
//   node tools/people/pose.js out.png <pose,...> <person,...> [--cam ab] [--cols 6] [--w 340] [--h 460] [--zoom 1] [--plain] [--check]
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), ROOT = path.join(__dirname, '../..'), rd = f => { const p = path.join(ROOT, 'src', f); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : ''; };
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; }, has = k => A.includes('--' + k);
global.THREE = require(path.join(ROOT, 'test/node_modules/three')); global.window = { matchMedia: () => ({ matches: false }) }; global.atob = s => Buffer.from(s, 'base64').toString('binary');
const cv = { width: 0, height: 0, getContext: () => ({ fillRect() { }, drawImage() { } }) }; global.document = { createElement: () => Object.assign({}, cv), getElementById: () => null, querySelector: () => null }; global.Image = class { set src(v) { } };
const src = [rd('math.js').replace(/^\s*\(function[^]*?$/m, m => m), rd('geo.js'), rd('gallery-geo.js'), rd('props.js'), rd('tpl-gallery.js'), rd('tpl-rest.js'), rd('segment.js')].join('\n');
const body = `${src}
const VERSION='x', T={segR:1,floorR:1,segRAuto:false}, devOn=true; let TPL=SEGT.clone(SEGT.DEFAULT), G=TPL.g; const st={floor:BM.S(0),seg:BM.S(0),x:0,y:0,z:-16.8,yaw:0,pitch:0,time:600,paused:true};
${rd('keys.js').match(/^const (keptPen|penBack) = .*$/gm).join('\n')}
const runAll=it=>{let r;while(!(r=it.next()).done);return r.value;};
const BabelTime={rate:1,quick:false};
const LENS={k:1};
const farpTick=()=>{};
const farpBuild=()=>{};
const LK={FINISH:{leather:{base:0x333333},gilt:{base:0xccaa55}},U:{uPRef:{value:{set(){}}},uPFade:{value:{z:1e9,set(){}}},uPT:{value:0},uPAll:{value:0}}};
const lkFinish=m=>m, sideOf=z=>z<0?0:1, toast=()=>{}, recEvent=()=>{}, changed=()=>{}, edgeStatA=()=>1, pl={falling:false}; let scene3=true, scene=new THREE.Scene(), camera=globalThis.__cam||null, lib={}; const railZ=()=>G.chasm/2, wallZ=()=>G.chasm/2+G.walkway;
${(() => { const w = rd('world.js'), cut = (n, e) => { const i = w.indexOf(n); if (i < 0) throw new Error('world.js: ' + n); let d = 0, j = w.indexOf('{', i); for (; j < w.length; j++) { if (w[j] === '{') d++; if (w[j] === '}' && --d === 0) break; } return w.slice(i, j + 1); }; return ['function eff(', 'function objMatrix(', 'function cellMatrix('].map(n => cut(n)).join('\n'); })()}
function radii(){return globalThis.__radii||{SR:0,FR:0};}
${rd('people-mesh.js')}\n${rd('people-geo.js')}\n${rd('npc.js')}\n${rd('npc-acts.js').replace(/\/\*@dev\*\/[^]*?\/\*@\/dev\*\//g, '')}
return { NPC, NPCDev, npcRebuild, npcRender, NEAR, PN, PHAND, PG, TPL, eff, objMatrix, G, st, GEO, SEGT, bookFar, stemAt, GRIPS, CBOOK, npcScale, npcBody, steps: npcBodySteps, HAIRS, PI_ };`;
const W = new Function('THREE', 'window', 'document', 'performance', body)(THREE, window, document, performance);
const { PERSON, P } = require('./views.js'); W.npcRebuild(); W.NEAR.fineIn = W.NEAR.fineOut = has('few') ? 0 : 99;
const V3 = THREE.Vector3, v = new V3(), n = new V3(), m4 = new THREE.Matrix4();
function lin(c) { return c; }
function skinned(q) { // the detailed body as drawn: 4 bones a point
  const g = q.body.geo, p = g.attributes.position.array, nn = g.attributes.normal.array, bi = g.attributes.skinIndex.array, bw = g.attributes.skinWeight.array, B = q.sk.boneMatrices, N = p.length / 3, P2 = new Float32Array(N * 3), N2 = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) { const w = bw[i * 4 + j] / 255; if (!w) continue; const o = bi[i * 4 + j] * 16, x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], a = nn[i * 3], b = nn[i * 3 + 1], c = nn[i * 3 + 2]; for (let k = 0; k < 3; k++) { P2[i * 3 + k] += w * (B[o + k] * x + B[o + 4 + k] * y + B[o + 8 + k] * z + B[o + 12 + k]); N2[i * 3 + k] += w * (B[o + k] * a + B[o + 4 + k] * b + B[o + 8 + k] * c); } }
  for (let i = 0; i < N; i++) { const l = Math.hypot(N2[i * 3], N2[i * 3 + 1], N2[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) N2[i * 3 + k] /= l; } let I = g.index.array; { const L = g.groups, n = L.reduce((s, x) => s + x.count, 0), J = new Uint32Array(n); let o = 0; for (const x of L) { J.set(I.subarray(x.start, x.start + x.count), o); o += x.count; } I = J; }   // the triangles that are drawn
  return { p: P2, n: N2, c: g.attributes.color.array, o: g.attributes.occ.array, i: I };
}
function placed(g, M, col) { const a = g.attributes, N = a.position.count, p = new Float32Array(N * 3), nn = new Float32Array(N * 3), c = new Float32Array(N * 3), o = new Float32Array(N), nm = new THREE.Matrix3().getNormalMatrix(M); for (let i = 0; i < N; i++) { v.fromBufferAttribute(a.position, i).applyMatrix4(M).toArray(p, i * 3); n.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize().toArray(nn, i * 3); for (let k = 0; k < 3; k++) c[i * 3 + k] = col[k] * (a.color ? a.color.array[i * 3 + k] : 1); if (a.occ) o[i] = a.occ.array[i]; else if (a.ao) o[i] = 1 - a.ao.array[i]; } const idx = g.index ? g.index.array : Uint32Array.from({ length: N }, (_, i) => i); return { p, n: nn, c, o, i: idx }; }
const cache = new Map();
function around(act, Ax) { // the real things next to the person: railing, floor, shelves' boards, bed, seats
  const key = act + '|' + Math.round(Ax / 3); if (cache.has(key)) return cache.get(key); const out = [], t = W.TPL, near = (x0, x1) => x1 > Ax - 1.6 && x0 < Ax + 1.6, want = { sleep: /^bed[234]/, bath: /^toilet|bathFloor/, sink: /^sink|^tap|bathFloor/, kiosk: /^kiosk|^floor|^carpet/, fountain: /hallFountain|hallBowl|^floor/, stairs: /^swFlight|^swLanding/ }[act] || /^(rail|railstone|balusters|posts|floor|carpet|lip|soffit)$/;
  for (const o of t.objects) { if (!want.test(o.id)) continue; const e = W.eff(o, t), M = W.objMatrix(o, t); let parts; try { parts = W.GEO.build(o, e.s, t); } catch (er) { continue; } for (const q of parts) { const long = e.s[0] > 20, col = new THREE.Color(q.color || o.color), c = /carpet/.test(o.id) ? [.43, .11, .12] : /rail$/.test(o.id) ? [.79, .63, .39] : [col.r * .92, col.g * .92, col.b * .92];
      if (q.repeat) { for (let i = 0; i < q.repeat.n; i++) { if (q.repeat.skip && q.repeat.skip.includes(i)) continue; const x = e.p[0] + q.repeat.x0 + i * q.repeat.dx; if (Math.abs(x - Ax) > 1.3) continue; out.push(placed(q.geo, new THREE.Matrix4().makeTranslation(x, e.p[1], e.p[2]), c)); } continue; }
      if (long) { q.geo.applyMatrix4(new THREE.Matrix4().makeScale(3 / e.s[0], 1, 1)); M.setPosition(Ax, M.elements[13], M.elements[14]); } out.push(placed(q.geo, M, c)); } }
  cache.set(key, out); return out;
}
function show(name, who, extra) { const [act, ph, u, off, ty, o] = P[name], per = PERSON[who], op = Object.assign({}, per, o || {}); op.look = Object.assign({}, per.look, extra || {}); const r = W.NPCDev.show(act, ph, u, op); W.st.x = r.pos[0]; W.st.y = 0; W.st.z = r.pos[2]; W.NPC.full = true; W.npcRender(); W.npcRender(); return { r, act, off, ty, o }; }
function meshes(act, Ax) { const out = []; for (const q of W.NEAR.slots) if (q.e) out.push(skinned(q)); for (const q of W.NPC.draw) if (q.name !== 'shadow') for (let i = 0; i < q.n; i++) { q.mesh.getMatrixAt(i, m4); const c = q.mesh.instanceColor.array; out.push(placed(q.geo, m4.clone(), [c[i * 3], c[i * 3 + 1], c[i * 3 + 2]])); } return has('plain') ? out : out.concat(around(act, Ax)); }
module.exports = { W, show, meshes, skinned, P, PERSON };
if (require.main === module) {
  const names = A[1] === 'all' ? Object.keys(P).filter(k => !/C$/.test(k)) : A[1].split(','), who = (A[2] && !A[2].startsWith('--') ? A[2] : 'avg').split(','), cams = opt('cam', 'ab'), w = +opt('w', 340), h = +opt('h', 460), zoom = +opt('zoom', 1), cols = +opt('cols', 6), shots = [], ex = {}; (opt('look', '') || '').split(',').filter(Boolean).forEach(kv => { const [k, vv] = kv.split('='); ex[k] = isNaN(+vv) ? vv : +vv; });
  const fd = fs.openSync('/tmp/pose.bin', 'w'); const wr = a => fs.writeSync(fd, Buffer.from(a.buffer, a.byteOffset, a.byteLength)); const list = [];
  const sets = has('both') ? [0, 1] : [has('far') ? 1 : 0]; for (const nme of names) for (const p of who) for (const far of sets) { W.NEAR.off = !!far; const S = show(nme, p, ex), P0 = S.r.pos, cs = Math.cos(P0[3]), sn = Math.sin(P0[3]), M = meshes(S.act, P0[0]); if (!far && !W.NEAR.slots.some(q => q.e)) console.log('no detailed body', nme, p); if (far) { let t = 0; for (const q of W.NPC.draw) if (!/book|page|item|cover|shadow|spoon/.test(q.name)) t += q.n * (q.geo.index ? q.geo.index.count : q.geo.attributes.position.count) / 3; console.log('far set', nme, p, Math.round(t), 'triangles'); }
    for (const c of cams) { const k = c === 'a' ? 0 : 1, wo = S.o && S.o.world && S.o.world[k]; let cam, tgt; if (wo) { cam = [wo[0], wo[1], S.r.A.z + wo[2]]; tgt = [wo[3], wo[4], S.r.A.z + wo[5]]; } else { const q = S.off[k]; cam = [P0[0] + q[0] * cs + q[2] * sn, q[1] + (S.r.A.y || 0), P0[2] - q[0] * sn + q[2] * cs]; tgt = [P0[0], S.ty + (S.r.A.y || 0), P0[2]]; if (S.o && S.o.at) { const e = W.NPC.list[0], v0 = new V3(); W.NPC.parts[W.PI_[S.o.at]].getMatrixAt(e.idx, m4); v0.setFromMatrixPosition(m4); const q = S.off[k], d = S.o.d || [0, 0, 0], r = q => [v0.x + q[0] * cs + q[2] * sn, v0.y + q[1], v0.z - q[0] * sn + q[2] * cs]; cam = r(q); tgt = r(d); } } list.push({ M, cam: cam.map((x, i) => tgt[i] + (x - tgt[i]) / zoom), tgt, name: nme + ' ' + p + (far ? ' FAR' : '') }); } }
  wr(new Int32Array([list.length, w, h, cols])); let last = null; for (const s of list) { wr(new Float32Array([...s.cam, ...s.tgt, +opt('fov', 40)])); if (s.M === last) { wr(new Int32Array([-1])); continue; } last = s.M; wr(new Int32Array([s.M.length])); for (const m of s.M) { wr(new Int32Array([m.p.length / 3, m.i.length / 3])); wr(Float32Array.from(m.p)); wr(Float32Array.from(m.n)); wr(Float32Array.from(m.c)); wr(Float32Array.from(m.o)); wr(Int32Array.from(m.i)); } }
  fs.closeSync(fd); execFileSync('nice', ['-n', '10', '/tmp/prender', '/tmp/pose.bin', '/tmp/pose.ppm']); execFileSync('python3', ['-c', `
import sys,json
from PIL import Image, ImageDraw
im=Image.open('/tmp/pose.ppm'); L=json.loads(sys.argv[2]); d=ImageDraw.Draw(im)
for i,n in enumerate(L):
  x=(i%${cols})*${w}; y=(i//${cols})*${h}; d.rectangle((x,y,x+8+6*len(n),y+13),fill=(0,0,0)); d.text((x+3,y+1),n,fill=(255,255,255))
im.save(sys.argv[1],quality=90)`, A[0], JSON.stringify(list.map(s => s.name))]);
}
