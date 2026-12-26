// Nothing upright comes and goes while walking: the uprights of the shelves, the posts and balusters of the railing and the beams once stood there all at once at a fixed
// distance, a new one every few steps.
//   tools/locked.sh node test/pop.js [html] [phone,phone-easy,tab,pc]      (pictures of a walk: tools/popshoot.js)
// 1. a walk of a whole bay, along the shelves and along the railing, by day and at night, on both sides of the chasm: the eye stands still and only what depends on the walker moves
//    on by a step. Whatever changes then is a pop. Before: 20 to 50 grey levels in a tall narrow block wherever an upright or a post turned up. Now: the grain of a slow change
// 2. one upright and one post, followed from far to near: how strongly it stands out may not jump. Before: from nothing to everything at the reach of the real pieces
// 3. the step into the next segment (the library moves its anchor): hardly a pixel changes
// 4. nothing flashes: lines thinner than a pixel (the edges of the panels in the posts, the frames of the ceiling) came and went from picture to picture
// 5. the dev tools: Pops in colour, the test walk, and with the hard switches of before the first measure must see them (so it does measure pops)
const kit = require('./popkit.js'), path = require('path'), HTML = process.argv[2] && process.argv[2].endsWith('.html') ? process.argv[2] : process.env.HTML || path.join(__dirname, '../build/index.html'), WANT = (process.argv.slice(2).find(a => !a.endsWith('.html')) || 'phone,phone-easy,tab,pc').split(',');
let bad = 0; const ok = (n, c, i) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (i != null ? '  ' + i : '')); if (!c) bad++; };
const S = -16.9, LOOKS = [['along the shelves, day', { x: 20, z: S, yaw: 0.25, pitch: -0.02, time: 600 }], ['along the railing, day', { x: 20, z: S, yaw: -0.25, pitch: -0.12, time: 600 }], ['along the railing, night', { x: 20, z: S, yaw: -0.25, pitch: -0.12, time: 1335 }],
  ['along the shelves, night', { x: 20, z: S, yaw: 0.25, pitch: -0.02, time: 1335 }], ['at the railing', { x: 20, z: -15.75, yaw: 0.12, pitch: -0.05, time: 600 }], ['the other side, shelves', { x: 20, z: -S, yaw: -0.25, pitch: -0.02, time: 600 }]];
(async () => {
  for (const w of WANT) {
    const [size, far] = w.split('-'), { browser, page, errs } = await kit.open(HTML, size, { far: far || 'full' }), E = (f, a) => page.evaluate(f, a);
    for (const [name, o] of size === 'phone' && !far ? LOOKS : LOOKS.slice(0, 2)) {
      const r = await E(o => __pop.walk(Object.assign({}, o, { yaw: -Math.PI / 2 + o.yaw }), 17, 0.2), o);
      ok(`${w}: ${name}: nothing turns up while walking`, r.worst.worst < 9 && r.blocks < 3, `worst block ${r.worst.worst.toFixed(1)} grey levels (mean ${r.mean.toFixed(1)}) in a step of 0.2 m, at ${(r.worst.at || []).join(',')}, ${r.blocks} blocks over 8`); }
    if (size === 'phone') {
      const l = []; for (let d = 34; d >= 6; d -= 0.75) l.push(d); const u = await E(l => __pop.step(__pop.follow('upright', l, { z: -15.6 })), l), q = await E(l => __pop.step(__pop.follow('post', l, {})), l);
      ok(`${w}: an upright of the shelves, from 34 m to 6 m: there all the way`, u.step < 9 && u.first < -10, `largest step ${u.step} grey levels (at ${u.at} m), ${u.first} far off, ${u.last} near by, ${u.n} places`);
      ok(`${w}: a post of the railing, from 34 m to 6 m: there all the way`, q.step < 25 && q.first > 150, `largest step ${q.step} grey levels (at ${q.at} m), ${q.first} far off, ${q.last} near by`);
      for (const [n, yaw, time] of [['shelves', 0.12, 600], ['railing', -0.12, 600], ['railing, night', -0.12, 1335]]) { const c = await E(([yaw, time]) => __pop.seam({ z: -16.9, yaw: -Math.PI / 2 + yaw, pitch: 0, time }), [yaw, time]); ok(`${w}: into the next segment, ${n}: nothing changes`, c.worst < 6 && c.share < 0.002, `worst block ${c.worst.toFixed(1)} grey levels, ${(c.share * 100).toFixed(3)}% of the pixels`); }
    }
    if (!far) { const A = -Math.PI / 2; for (const time of size === 'phone' ? [600, 1335] : [600]) { const f = await E(([A, time]) => Object.assign(__pop.flicker({ x: 20, z: -16.9, yaw: A + 0.02, pitch: 0, time }, 9, [['the far end of the hall', 700, 1.65, -16.9, 0, 0, 12, 20], ['the ceiling before it', 700, 1.65, -16.9, 0, -16, 6, 10]]), __pop.flicker({ x: 20, z: -16.9, yaw: A - 0.25, pitch: -0.1, time }, 9, [['the railing 9 to 13 m ahead', 31.3, 0.55, -15.25, 0, 0, 14, 14]])), [A, time]);
      for (const k in f) ok(`${w}, ${time > 1000 ? 'night' : 'day'}: ${k}: nothing flashes`, f[k][1] < (k.includes('railing') ? 0.004 : 0.05), `${(f[k][1] * 100).toFixed(1)}% of the pixels jump by more than 12 grey levels, mean ${f[k][0]}`); } }
    if (w === 'phone') {
      const h = await E(() => { BabelWorld.REP.soft = false; const r = __pop.walk({ x: 20, z: -16.9, yaw: -Math.PI / 2 + 0.25, pitch: -0.02, time: 600 }, 9, 0.4); BabelWorld.REP.soft = true; return r; });
      ok('the measure sees hard switches when they are turned on', h.worst.worst > 5, `worst block ${h.worst.worst.toFixed(1)}`);
      const d = await E(() => { if (!document.getElementById('dPops')) return { on: 0, off: 1 }; __pop.go({ x: 20, z: -16.9, yaw: -Math.PI / 2 - 0.3, pitch: -0.1 }); const a = __pop.draw(); document.getElementById('dPops').click(); const b = __pop.draw(), c = __pop.cmp(a, b); document.getElementById('dPops').click(); const e = __pop.cmp(a, __pop.draw()); return { on: c.share, off: e.share }; });
      ok('dev: Pops colours the models and goes away again', d.on > 0.05 && d.off < 0.001, `${(d.on * 100).toFixed(0)}% of the pixels coloured`);
      const x = await E(async () => { if (!BabelWorld.lod.walk) return { a: 0, b: 0, c: 0, e: 1 }; const st = BabelTests.st; __pop.go({ x: 30, z: -16.9, yaw: -Math.PI / 2 }); BabelWorld.lod.walk(); const a = st.x; await new Promise(r => setTimeout(r, 2500)); const b = st.x; dispatchEvent(new Event('pointerdown')); await new Promise(r => setTimeout(r, 300)); const c = st.x; await new Promise(r => setTimeout(r, 700)); return { a, b, c, e: st.x }; });
      ok('dev: the test walk walks, and a touch ends it', x.b - x.a > 1 && Math.abs(x.e - x.c) < 0.02, `${(x.b - x.a).toFixed(1)} m in 2.5 s`);
    }
    ok(w + ': no errors', !errs.length, errs[0]); await browser.close();
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('FAILED', e); process.exit(2); });
