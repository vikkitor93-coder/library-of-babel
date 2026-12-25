// The top of the balustrade's rail is a narrow floor: jump up (from a standstill and from a run), walk anywhere on it up to its edges
// with nothing pulling or pushing, step off both sides, jump from it, and it is still a wall from below. Pictures (phone) into test/shots, or $PICS.
//   tools/locked.sh node test/railjump.js            (HTML=<page> for another build, PICS=<dir>, BEFORE=1: pictures only, of an old page)
const { chromium } = require('./node_modules/playwright'), fs = require('fs'), path = require('path'), NM = path.join(__dirname, 'node_modules');
const HTML = process.env.HTML || path.join(__dirname, '../build/index.html'), PICS = process.env.PICS || require('./places.js').pics, BEFORE = !!process.env.BEFORE;
let bad = 0; const ok = (n, c, i) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? '  ' + (typeof i === 'string' ? i : JSON.stringify(i)) : '')); if (!c) bad++; };
const route = r => { const u = r.request().url(); if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' }); if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' }); if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 360, height: 644 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })).newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); await p.route('**/*', route); await p.addInitScript(() => { window.__noLobby = true; });
  const E = (f, a) => p.evaluate(f, a), W = t => p.waitForTimeout(t);
  await p.goto('http://app.test/?dev=1&seed=7'); await p.waitForFunction(() => window.FP && FP.ready, null, { timeout: 90000 }); await E(() => document.getElementById('fpIn').click());
  await p.waitForFunction(() => window.BabelStart && BabelStart.done, null, { timeout: 240000 }); await W(1500);
  // at(d): on the walkway d metres back from the rail's middle, facing it; side 1 = the other gallery
  await E(() => {
    window.__noRender = true;
    const B = BabelTests, s = B.st;
    window.at = (d, side) => { B.teleport(B.BM.S(0), B.BM.S(0), 0, null, 300); B.pl.sprint = false; const m = side ? 1 : -1; s.x = 20; s.z = m * (B.railZ() + d); s.y = 0.02; s.yaw = side ? 0 : Math.PI; s.pitch = -0.35; B.sim(8, 0, 0); };
    // on(off, side): standing on the rail, off metres from its middle (+ = towards the walkway); face(a, to, side): a radians from along it (+x), towards the walkway (to=1) or the chasm (-1)
    window.off = () => Math.abs(s.z) - B.railZ();
    window.on = (d, side) => { at(0.45, side); const m = side ? 1 : -1; s.z = m * (B.railZ() + d); s.y = 1.12; B.pl.ground = false; B.pl.vy = 0; B.sim(10, 0, 0); };
    window.face = (a, to, side) => { const m = side ? 1 : -1; s.yaw = Math.atan2(-Math.cos(a), -m * to * Math.sin(a)); };
    window.get = () => ({ y: +s.y.toFixed(3), d: +(Math.abs(s.z) - B.railZ()).toFixed(3), x: +s.x.toFixed(2), on: !!B.pl.rail, ground: B.pl.ground, falling: B.pl.falling });
  });
  const shot = async (name, f) => { await E(() => { window.__noRender = false; }); await E(f); await W(2500); await p.screenshot({ path: path.join(PICS, 'railjump-' + name + '.png') }); await E(() => { window.__noRender = true; }); };
  if (BEFORE) { // an old page: where a jump at the rail ends
    await shot('before-1-facing', () => at(0.7)); await shot('before-2-after-jump', () => { BabelTests.jump(); BabelTests.sim(75, 0, 0); });
    console.log('old page, after a jump at the rail', JSON.stringify(await E(() => get()))); await b.close(); return;
  }
  await shot('after-1-facing', () => at(0.7));
  let r = await E(() => { const B = BabelTests; at(1.5); B.st.yaw = 0; let top = 0; B.jump(); for (let i = 0; i < 80; i++) { B.sim(1, 0, 0); top = Math.max(top, B.st.y); } const rail = B.COL.boxes.find(x => x.rail); return { apex: Math.round(top * 100), rail: Math.round(rail[4] * 100) }; });
  ok('the jump clears the rail: apex (feet) and rail top, cm', r.apex > r.rail + 3, r);
  r = await E(() => { const out = []; for (const side of [0, 1]) for (const d of [0.32, 0.45, 0.7]) { at(d, side); BabelTests.jump(); BabelTests.sim(90, 0, 0); out.push(Object.assign({ from: d, side }, get())); } return out; });
  ok('from a standstill, facing it: up on the rail, both galleries', r.every(q => q.on && q.ground && Math.abs(q.y - 1.1) < 0.02 && Math.abs(q.d) <= 0.151), r);
  await shot('after-2-on-rail', () => { at(0.7); BabelTests.jump(); BabelTests.sim(90, 0, 0); });
  // from a run: run at it, jump a little before it. Let go 0.2 s after landing: you stay up. Keep pushing: you walk over the far edge
  r = await E(() => { const B = BabelTests, out = {}; for (const [n, sprint] of [['walk', false], ['sprint', true]]) { out[n] = []; for (let j = 0.3; j <= (sprint ? 2.41 : 1.01); j += 0.1) { const res = [+j.toFixed(1)]; for (const hold of [12, 60]) { at(j + 1); B.pl.sprint = sprint; for (let i = 0; i < 300 && off() > j; i++) B.sim(1, 0, -1); B.jump(); for (let i = 0; i < 90 && !B.pl.rail && !B.pl.falling; i++) B.sim(1, 0, -1); const up = !!B.pl.rail; B.sim(hold, 0, -1); B.sim(40, 0, 0); const q = get(); res.push(q.on ? 'rail' : q.falling || q.d < -0.3 ? (up ? 'walked-over' : 'flew-over') : 'short'); B.pl.sprint = false; } out[n].push(res); } } return out; });
  const got = n => r[n].filter(x => x[1] === 'rail'), str = n => r[n].map(x => x.join(':')).join(' ');
  ok('from a walk: a jump begun within reach lands on the rail; letting go just after, you stay', got('walk').length >= 5 && !r.walk.some(x => /over/.test(x[1])), str('walk'));
  ok('from a sprint: the same, over a long stretch of take-off points', got('sprint').length >= 8 && !r.sprint.some(x => x[1] === 'walked-over'), str('sprint'));
  ok('the stick is never ignored: held on across, you walk off the far edge', [...got('walk'), ...got('sprint')].every(x => x[2] === 'walked-over'), str('walk') + ' | ' + str('sprint'));
  // to within a centimetre of each edge, and stay
  r = await E(() => { const B = BabelTests, out = []; for (const side of [0, 1]) for (const to of [1, -1]) { on(0, side); face(Math.PI / 2, to, side); for (let i = 0; i < 400 && off() * to < 0.141; i++) B.sim(1, 0, -0.1); const d = off(), x = B.st.x; B.sim(300, 0, 0); out.push({ side, to, cm: +(d * 100).toFixed(2), moved: +(Math.hypot(off() - d, B.st.x - x) * 100).toFixed(3), on: !!B.pl.rail, y: +B.st.y.toFixed(3) }); } return out; });
  ok('walks to within 1 cm of each edge and stands there 5 s without moving', r.every(q => q.on && Math.abs(q.cm) >= 14 && Math.abs(q.cm) <= 15 && q.moved < 0.01 && Math.abs(q.y - 1.1) < 0.01), r);
  // no pull anywhere: walking along off the middle keeps the distance
  r = await E(() => { const B = BabelTests, out = []; for (const d of [-0.14, -0.08, 0.05, 0.14]) { on(d, 0); face(0, 1, 0); const x = B.st.x; let worst = 0; for (let i = 0; i < 110; i++) { B.sim(1, 0, -1); worst = Math.max(worst, Math.abs(off() - d)); } out.push({ d, cm: +(worst * 100).toFixed(3), m: +(B.st.x - x).toFixed(2), on: !!B.pl.rail }); } return out; });
  ok('walking along off the middle: no pull (under 1 cm)', r.every(q => q.on && q.cm < 1 && q.m > 2.5), r);
  // slantwise, off both sides: the path is the stick's direction until the edge, and no jerk after it
  r = await E(() => { const B = BabelTests, out = []; for (const side of [0, 1]) for (const to of [1, -1]) for (const deg of [10, 30, 60, 90]) { const a = deg * Math.PI / 180; on(-to * 0.1, side); face(a, to, side); const x0 = B.st.x, d0 = off(); let worst = 0, step = 0, px = B.st.x, pd = off(), n = 0; while (B.pl.rail && n++ < 400) { B.sim(1, 0, -1); const u = B.st.x - x0, v = (off() - d0) * to; worst = Math.max(worst, Math.abs(u * Math.sin(a) - v * Math.cos(a))); step = Math.max(step, Math.hypot(B.st.x - px, off() - pd)); px = B.st.x; pd = off(); } const left = off() * to; for (let i = 0; i < (to > 0 ? 90 : 60); i++) { B.sim(1, 0, i < 3 ? -1 : 0); step = Math.max(step, to > 0 ? Math.hypot(B.st.x - px, off() - pd) : 0); px = B.st.x; pd = off(); } out.push(Object.assign({ side, to, deg, left: +(left * 100).toFixed(1), path: +(worst * 100).toFixed(2), step: +(step * 100).toFixed(1), chose: B.pl.chose, vy: +B.pl.vy.toFixed(1) }, get())); } return out; });
  ok('slantwise (10, 30, 60, 90 degrees) off both sides: straight along the stick (1 cm), leaving at the edge', r.every(q => q.path < 1 && q.left >= 15 && q.left < 18.5), r.map(q => [q.side, q.to, q.deg, q.path, q.left].join(' ')).join('; '));
  ok('...towards the walkway: down onto its floor, no jump of the body', r.filter(q => q.to > 0).every(q => !q.on && q.ground && !q.falling && Math.abs(q.y) < 0.02 && q.d >= 0.3 && q.step < 4), r.filter(q => q.to > 0));
  ok('...towards the chasm, the stick let go at once: the ordinary fall, past the floor\'s lip', r.filter(q => q.to < 0).every(q => !q.on && q.falling && q.chose && q.vy < -7 && q.d < -0.5), r.filter(q => q.to < 0));
  // 20 m with small steering, and over the segment's border
  r = await E(() => { const B = BabelTests, out = []; for (const [sprint, x] of [[false, 20], [true, 55]]) for (const side of [0, 1]) { on(0, side); B.st.x = x; B.pl.sprint = sprint; let m = 0, px = B.st.x, lo = 9, hi = -9, wide = 0, i = 0; const dir = side ? Math.PI : 0; while (m < 20 && i++ < 1500) { const a = (sprint ? 0.015 : 0.04) * Math.sin(i / 25); face(dir + a, 1, side); B.sim(1, 0, -1); let dx = B.st.x - px; if (dx > 32) dx -= 64.01; if (dx < -32) dx += 64.01; m += Math.abs(dx); px = B.st.x; lo = Math.min(lo, B.st.y); hi = Math.max(hi, B.st.y); wide = Math.max(wide, Math.abs(off())); if (!B.pl.rail) break; } out.push({ sprint, side, m: +m.toFixed(1), seg: B.BM.sNum(B.st.seg), x: +B.st.x.toFixed(1), lo: +lo.toFixed(3), hi: +hi.toFixed(3), wide: +(wide * 100).toFixed(1), on: !!B.pl.rail }); B.pl.sprint = false; } return out; });
  ok('20 m along it with small steering, walking and running, across a segment border', r.every(q => q.on && q.m >= 20 && q.lo > 1.09 && q.hi < 1.11) && r.filter(q => q.sprint).some(q => q.x < 40), r);
  r = await E(() => { const B = BabelTests; on(0.05); face(0, 1, 0); const x = B.st.x, out = []; B.sim(40, 0, 1); out.push({ back: +(x - B.st.x).toFixed(2), on: !!B.pl.rail, cm: +(off() * 100).toFixed(2) }); return out[0]; });
  ok('walking backwards', r.on && r.back > 0.8 && Math.abs(r.cm - 5) < 0.5, r);
  await shot('after-3-along', () => { at(0.45); BabelTests.jump(); BabelTests.sim(90, 0, 0); BabelTests.st.yaw = -Math.PI / 2 + 0.25; BabelTests.st.pitch = -0.55; });
  r = await E(() => { const B = BabelTests; at(0.45); B.jump(); B.sim(90, 0, 0); for (let i = 0; i < 40; i++) { B.st.yaw += 0.16; B.sim(3, 0, 0); } return get(); });
  ok('turning on the spot keeps you on it', r.on && r.ground, r);
  r = await E(() => { const B = BabelTests; on(0); face(Math.PI / 2, -1, 0); B.sim(45, 0, -1); B.sim(20, 0, 0); return get(); });
  r = await E(() => { const B = BabelTests; const g = B.canGrab(), c = B.grabRail(); B.sim(30, 0, 0); return Object.assign(get(), { g, c }); });
  ok('Grab still catches the railing', r.g && r.c && r.ground && !r.falling && r.d > 0.3, r);
  r = await E(() => { const B = BabelTests; at(0.45); B.jump(); B.sim(90, 0, 0); B.jump(); let top = 0; for (let i = 0; i < 90; i++) { B.sim(1, 0, 0); top = Math.max(top, B.st.y); } return Object.assign(get(), { top: +top.toFixed(2) }); });
  ok('a jump on the rail goes up and lands on it again', r.on && r.top > 2.1, r);
  r = await E(() => { const B = BabelTests; at(0.45); B.jump(); B.sim(90, 0, 0); B.st.yaw = 0; B.jump(); B.sim(100, 0, -1); return get(); });
  ok('jumping off the rail to the gallery lands on the floor', !r.on && r.ground && Math.abs(r.y) < 0.02 && r.d > 0.8, r);
  // still a wall from below
  r = await E(() => { const B = BabelTests; at(0.6); B.sim(120, 0, -1); const walk = get(); let worst = 9; for (let y = 0.1; y < 0.9; y += 0.1) { at(0.6); B.st.y = y; B.pl.ground = false; B.pl.vy = 0; B.pl.vz = 1.6; for (let i = 0; i < 40 && B.st.y > 0.02 && B.st.y < 0.95; i++) { B.sim(1, 0, -1); worst = Math.min(worst, Math.abs(B.st.z) - B.railZ()); } } return { walk, worst: +worst.toFixed(3) }; });
  ok('below the top it is still a wall, walking or in the air', r.walk.d > 0.29 && !r.walk.on && r.walk.y < 0.02 && r.worst > 0.29, r);
  r = await E(() => { const B = BabelTests; const out = []; for (const d of [0.18, 0.24, -0.24]) { at(1); B.st.z = -(B.railZ() + d); B.st.y = 1.3; B.pl.ground = false; B.pl.chose = true; B.pl.vy = 0; B.sim(70, 0, 0); out.push(Object.assign({ from: d }, get())); } return out; });
  ok('no standing on air beside the rail', r.every((q, i) => !q.on && (i < 2 ? q.y < 0.05 : q.falling)), r);
  // the real buttons: the dev scene, its readout, the phone's jump button
  await E(() => { document.getElementById('devbtn').click(); document.querySelector('[data-scene="railwalk"]').click(); }); await W(1500);
  await p.tap('#bJump'); await E(() => BabelTests.sim(90, 0, 0)); await W(1200);
  r = await E(() => ({ at: get(), hud: (document.getElementById('devhud').textContent.match(/feet .*/) || [''])[0], note: (document.getElementById('devhud').textContent.match(/edges -15.*\n.*/) || [''])[0] }));
  ok('dev scene "Rail walk", then the Jump button: on the rail, and the readout says so', r.at.on && /feet 110 cm\s+rail top 110 cm\s+ON RAIL/.test(r.hud) && /edges -15\.\.\+15 cm .*to the nearer edge/.test(r.note.replace('\n', ' ')), r);
  await shot('after-4-devhud', () => { });
  await E(() => { document.getElementById('dHud') && document.getElementById('dHud').click(); });
  // the keyboard: Space
  await E(() => at(0.45)); await p.keyboard.press('Space'); await E(() => BabelTests.sim(90, 0, 0)); r = await E(() => get());
  ok('Space on a keyboard does the same', r.on, r);
  ok('no errors', !errs.length, errs.slice(0, 3)); await b.close(); console.log(bad ? bad + ' FAILED' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('FAILED', e); process.exit(2); });
