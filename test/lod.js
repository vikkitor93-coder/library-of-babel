// Levels of detail without pops: far people as small figures, where the real ones end they fade into each other, and nothing switches at once where the
// library moves its anchor (a step into the next segment or floor, a fall catching up) or where the far view is replaced by a finer one.
//   tools/locked.sh node test/lod.js [html]
// 1. the same view before and after the anchor moves: hardly a pixel may change (a pop is a change where nothing moved)
// 2. far figures: only where people live (inside the library, a person of that rest area at that place), none past the ends; some where real ones fade
// 3. the far view coming in: no picture differs much from the one before
// 4. cost: the far figures' own work per picture while turning and falling, on a CPU slowed four times (a phone)
const { chromium } = require('./node_modules/playwright'), fs = require('fs'), path = require('path'); const HTML = process.argv[2] || path.join(__dirname, '../build/index.html'), NM = path.join(__dirname, 'node_modules');
let bad = 0; const ok = (n, c, i) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (i != null ? '  ' + i : '')); if (!c) bad++; };
const route = r => { const u = r.request().url(); if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' }); if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' }); if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
const PI = Math.PI;
const STEPS = [['a step along, looking along', 'seg', { x: 64.3, z: -16.6, y: 0.03, yaw: -PI / 2 - 0.3, pitch: 0.02 }], ['a step along, looking across', 'seg', { x: 64.3, z: -15.8, y: 0.03, yaw: PI - 0.5, pitch: 0.1 }],
  ['a floor up, looking across', 'floor', { x: 20, z: -15.8, y: 3.95, yaw: PI - 0.3, pitch: 0.1 }], ['a floor, looking down across', 'floor', { x: 20, z: -12, y: 3.95, yaw: PI - 0.3, pitch: -0.9 }],
  ['a fall catching up, looking across', 'fall', { x: 20, z: -12.5, y: 1.0, yaw: PI - 0.35, pitch: -0.4 }]];
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errs = [];
  const p = await (await b.newContext({ viewport: { width: 360, height: 644 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })).newPage(); p.on('pageerror', e => errs.push(e.message)); await p.route('**/*', route);
  await p.addInitScript(() => { window.__farMax = 1e9; window.__farView = true; });
  await p.goto('http://app.test/?seed=7&dev=1'); await p.waitForFunction(() => window.BabelTests && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 200000 });
  await p.waitForFunction(() => !window.BabelStart || BabelStart.done && BabelWorld.far.full, null, { timeout: 200000 }).catch(() => {});
  const E = (f, a) => p.evaluate(f, a);
  await E(() => { window.__noRender = true; LOOK.setQuality('Medium', true);
    window.__draw = () => { window.__noRender = false; BabelTests.render(); window.__noRender = true; const s = BabelWorld.renderer.domElement, c = document.createElement('canvas'); c.width = s.width; c.height = s.height; const g = c.getContext('2d'); g.drawImage(s, 0, 0); return g.getImageData(0, 0, c.width, c.height); };
    window.__cmp = (a, b) => { const w = a.width, h = a.height, B = 12, nx = Math.floor(w / B), blk = new Float32Array(nx * Math.floor(h / B)); let n = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, v = Math.abs(0.2126 * (a.data[i] - b.data[i]) + 0.7152 * (a.data[i + 1] - b.data[i + 1]) + 0.0722 * (a.data[i + 2] - b.data[i + 2])); if (v > 12) n++; if (x < nx * B && y < blk.length / nx * B) blk[Math.floor(y / B) * nx + Math.floor(x / B)] += v / (B * B); } return { share: n / (w * h), worst: Math.max(...blk) }; }; });
  // 1. anchor steps
  for (const [name, kind, s] of STEPS) for (const time of [600, 1335]) {
    await E(() => { const B = BabelTests; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); }); await p.waitForTimeout(400);
    const r = await E(([kind, s, time]) => { const B = BabelTests, st = B.st, F = window.BabelFarPeople; F.budget = 1e9; Object.assign(st, { paused: true, time, yaw: s.yaw, pitch: s.pitch, fly: kind !== 'fall', x: s.x, z: s.z, y: s.y }); B.pl.vy = 0; B.pl.falling = false; LOOK.snapTime(); B.edgeTick();
      if (kind === 'fall') { B.pl.vy = -40; B.pl.falling = true; let n = 0; while (!(B.fallQ.shift <= -1) && n++ < 200) { B.pl.vy = -40; B.sim(1); } st.yaw = s.yaw; st.pitch = s.pitch; }
      for (let i = 0; i < 4; i++) __draw(); const a = __draw(); const x = st.x, y = st.y, z = st.z; if (kind === 'fall') { B.fallQ.t = 9; B.pl.vy = -7.5; } B.sim(1); if (kind === 'fall') Object.assign(st, { x, y, z }); st.yaw = s.yaw; st.pitch = s.pitch;
      const b = __draw(), c = __draw(); F.budget = 0.6; return { now: __cmp(a, b), late: __cmp(b, c), far: F.n }; }, [kind, s, time]);
    ok(`${name}, ${time > 1000 ? 'night' : 'day'}: no pop where the anchor moves`, r.now.share < 0.01 && r.now.worst < 35 && r.late.share < 0.003, `${(r.now.share * 100).toFixed(2)}% of pixels changed, worst 12 px block ${r.now.worst.toFixed(1)} grey levels; a picture later ${(r.late.share * 100).toFixed(2)}%; ${r.far} far figures`);
  }
  // 2. far figures where people live
  await E(() => { const B = BabelTests; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); }); await p.waitForTimeout(400);
  const f = await E(() => { const B = BabelTests, st = B.st, F = window.BabelFarPeople; F.budget = 1e9; Object.assign(st, { paused: true, time: 600, x: 10, z: -15.7, y: 2.0, yaw: Math.PI + 0.3, pitch: -0.7, fly: true }); LOOK.snapTime(); B.edgeTick(); for (let i = 0; i < 4; i++) __draw(); F.budget = 0.6;
    const g = F.mesh.geometry.attributes, bad = [], gp = F.mesh.position; let near = 0, checked = 0;
    for (const r of F.list) { if (r.nz > 0) near++; const own = B.peopleAt(r.fi, r.si, r.side); if (!own.includes(r.p) && !own.some(q => q.key === r.p.key && q.i === r.p.i)) bad.push('not a resident: ' + r.p.name);
      if (B.EDGE.info && B.edgeAt && B.edgeStat(r.fi, r.si) !== 1) bad.push('past an end: ' + r.fi + ',' + r.si);
      const s = B.npcState(r.p, st.time); if (s.pose !== 'walk' && checked < 40) { checked++; const o = r.k * 4, L = B.G.segLen, X = g.iA.array[o] - (r.si + B.NPC.dsi) * L, x = r.side ? L - X : X, z = r.side ? -g.iA.array[o + 2] : g.iA.array[o + 2]; if (Math.hypot(x - s.x, z - s.z) > 0.9) bad.push(r.p.name + ' at ' + x.toFixed(2) + ',' + z.toFixed(2) + ' but is at ' + s.x.toFixed(2) + ',' + s.z.toFixed(2) + ' (' + s.pose + ')'); } }
    return { n: F.n, near, bad: bad.slice(0, 4), nb: bad.length, checked }; });
  ok('far figures: people of those rest areas, where their day plans put them', f.n > 20 && f.nb === 0, `${f.n} figures, ${f.checked} checked against their plans, ${f.nb} wrong ${f.bad.join('; ')}`);
  ok('far figures: some fade into real people at the end of their range', f.near > 0, `${f.near} with a real body fading the other way`);
  for (const [row, col, x, z, y, yaw, pitch] of [['bottom', 'mid', 20, 0, 2.0, PI, -1.2], ['top', 'mid', 20, 0, 1.5, PI, 1.2], ['mid', 'high', 58, -8, 1.5, -PI / 2 - 0.3, 0]]) {
    await E(([row, col]) => BabelTests.quickGo(row, col, 0), [row, col]); await p.waitForTimeout(800);
    const e = await E(([x, z, y, yaw, pitch]) => { const B = BabelTests, st = B.st, F = window.BabelFarPeople; F.budget = 1e9; Object.assign(st, { paused: true, time: 600, x, z, y, yaw, pitch, fly: true }); LOOK.snapTime(); B.edgeTick(); for (let i = 0; i < 4; i++) __draw(); F.budget = 0.6;
      let past = 0; for (const r of F.list) if (B.edgeStat(r.fi, r.si) !== 1) past++; return { n: F.n, past }; }, [x, z, y, yaw, pitch]);
    ok(`far figures at the ${row === 'mid' ? 'end wall' : row}: none past the end`, e.past === 0, `${e.n} figures, ${e.past} past the end`);
  }
  // 3. the far view comes in: picture after picture
  await E(() => { const B = BabelTests; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); }); await p.waitForTimeout(400);
  const fd = await E(async () => { const B = BabelTests, st = B.st, F = BabelWorld.far; Object.assign(st, { paused: true, time: 600, x: 10, z: -15.7, y: 0.03, yaw: Math.PI + 0.3, pitch: 0.1, fly: true }); LOOK.snapTime(); const full = F.mesh.material; F.mesh.material = F.easy; for (let i = 0; i < 3; i++) __draw(); const first = __draw(); let last = first; F.mesh.material = full; let worst = 0, n = 0; const t0 = performance.now();
    while (performance.now() - t0 < 900) { await new Promise(r => setTimeout(r, 40)); const c = __draw(), d = __cmp(last, c); worst = Math.max(worst, d.share); last = c; n++; } return { worst, n, total: __cmp(first, last).share }; });
  ok('the full far view comes in without a jump', fd.n >= 3 && fd.worst < 0.6 * fd.total, `at most ${(fd.worst * 100).toFixed(1)}% of pixels changed from one picture to the next, of ${(fd.total * 100).toFixed(1)}% in all, ${fd.n} pictures`);
  // 4. cost on a slowed CPU
  const cdp = await p.context().newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const c = await E(() => { const B = BabelTests, st = B.st, F = window.BabelFarPeople, out = {}; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); F.planned = 0;
    for (const [k, step] of [['turning', i => { st.yaw += 0.03; }], ['falling', i => { if (B.pl.vy > -40) B.pl.vy = -40; }]]) {
      Object.assign(st, { paused: false, time: 600, x: 20, z: k === 'falling' ? -12.5 : -15.7, y: 0.03, yaw: Math.PI - 0.4, pitch: k === 'falling' ? -0.4 : 0.15, fly: k !== 'falling' }); B.pl.vy = k === 'falling' ? -40 : 0; B.pl.falling = k === 'falling'; LOOK.snapTime();
      const ms = [], pl = [], pa = []; for (let i = 0; i < 90; i++) { step(i); B.sim(1); window.__noRender = false; B.render(); window.__noRender = true; if (i >= 10) { ms.push(F.ms); pl.push(F.msPlan); pa.push(F.msPass || 0); F.msPass = 0; } }
      const avg = l => l.reduce((a, b) => a + b, 0) / l.length, trim = l => avg(l.slice().sort((a, b) => a - b).slice(0, Math.ceil(l.length * 0.95))); out[k] = { mean: trim(ms), max: Math.max(...ms), n: F.n, waiting: F.waiting, plan: avg(pl), pass: avg(pa), passMax: Math.max(...pa) };
    } st.paused = true; return out; });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  for (const k of ['turning', 'falling']) ok(`cost of the far figures while ${k}, CPU slowed 4x: about 1 ms a picture`, c[k].mean < 1.3 && c[k].max < 20, `mean ${c[k].mean.toFixed(2)} ms without the worst 5% (another program on this machine can stop any picture) (plans ${c[k].plan.toFixed(2)}, finding who is in view ${c[k].pass.toFixed(2)}, at most ${c[k].passMax.toFixed(1)}), worst ${c[k].max.toFixed(2)} ms, ${c[k].n} figures, ${c[k].waiting} rooms waiting for their plans`);
  ok('no errors', !errs.length, errs[0]); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('FAILED', e); process.exit(2); });
