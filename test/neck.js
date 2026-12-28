// The skin about the neck carries no dark spot: the shade that is baked there (tools/people/forge.c) is held to what an open collar gives (src/people-geo.js).   node test/neck.js
// Every person of the pose viewer, with and without sleeves, near (the built body) and far (the light heads): no point there is much darker than its neighbours, or dark at all
const { W, show, PERSON } = require('../tools/people/pose.js');
let bad = 0; const ok = (c, t) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if (!c) bad++; };
const LOW = .44, HIGH = .565, MORE = .25, MOST = .40;   // heights of the neck and upper chest at rest; how much darker than the neighbours' middle value; how dark at all (occ: 0 open, 1 black)
function look(g, list, y, X) { // worst point among the triangles of list; y(i): height at rest, X(i): off the middle
  const occ = g.attributes.occ.array, near = new Map(), add = (a, b) => { let s = near.get(a); if (!s) near.set(a, s = new Set()); s.add(b); };
  for (let t = 0; t + 2 < list.length; t += 3) for (let k = 0; k < 3; k++) { const a = list[t + k], b = list[t + (k + 1) % 3]; add(a, b); add(b, a); }
  let more = 0, most = 0, n = 0; for (const [i, s] of near) { if (y(i) < LOW || y(i) > HIGH || X(i) > .2) continue; n++; const v = [...s].map(j => occ[j]).sort((a, b) => a - b); more = Math.max(more, occ[i] - v[v.length >> 1]); most = Math.max(most, occ[i]); }
  return { n, more, most };
}
const seen = new Set(), say = r => `${r.n} points, at most ${r.more.toFixed(2)} darker than the neighbours, darkest ${r.most.toFixed(2)}`;
for (const who of Object.keys(PERSON)) for (const act of ['stand', 'readSit', 'sleep']) {
  let S; try { S = show(act, who); } catch (e) { continue; }
  for (const q of W.NEAR.slots) { if (!q.e || !q.body || seen.has(q.body)) continue; seen.add(q.body); const g = q.body.geo, p = g.attributes.position.array, I = g.index.array, skin = g.groups.find(x => x.materialIndex === 0);
    const r = look(g, I.subarray(skin.start, skin.start + skin.count), i => p[i * 3 + 1], i => Math.abs(p[i * 3])); ok(r.n > 40 && r.more <= MORE && r.most <= MOST, `${who} ${act}: ${say(r)}`); }
}
for (const name of ['headM', 'headF']) { const g = W.PN.light(name), p = g.attributes.position.array, ao = g.attributes.ao.array; g.setAttribute('occ', new THREE.BufferAttribute(Float32Array.from(ao, v => 1 - v), 1));
  const r = look(g, Array.from(g.index.array), i => p[i * 3 + 1] + W.PN.R.NY, i => Math.abs(p[i * 3])); ok(r.n > 3 && r.most <= MOST, `far ${name}: ${say(r)}`); }
ok(seen.size >= 6, seen.size + ' bodies looked at');
console.log(bad ? bad + ' failed' : 'all ok'); process.exit(bad ? 1 : 0);
