// Standing and walking on the balustrade's rail: jump up (from a standstill and from a run), walk along it, step off both sides,
// jump from it, and it is still a wall from below. Pictures (phone) into test/shots, or $PICS.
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
  ok('from a standstill, facing it: up on the rail, both galleries', r.every(q => q.on && q.ground && Math.abs(q.y - 1.1) < 0.02 && Math.abs(q.d) <= 0.17), r);
  await shot('after-2-on-rail', () => { at(0.7); BabelTests.jump(); BabelTests.sim(90, 0, 0); });
  // from a run: run at it, jump a little before it, keep the stick held until just after landing, then let go
  r = await E(() => { const B = BabelTests, out = {}; for (const [n, sprint] of [['walk', false], ['sprint', true]]) { out[n] = []; for (let j = 0.3; j <= (sprint ? 2.41 : 1.01); j += 0.1) { at(j + 1); B.pl.sprint = sprint; for (let i = 0; i < 300 && Math.abs(B.st.z) - B.railZ() > j; i++) B.sim(1, 0, -1); B.jump(); let t = 0; for (let i = 0; i < 90 && !B.pl.rail && !B.pl.falling; i++, t++) B.sim(1, 0, -1); B.sim(20, 0, -1); B.sim(40, 0, 0); const q = get(); out[n].push([+j.toFixed(1), q.on ? 'rail' : q.falling || q.d < -0.3 ? 'over' : 'short']); B.pl.sprint = false; } } return out; });
  const got = n => r[n].filter(x => x[1] === 'rail').map(x => x[0]);
  ok('from a walk: a jump begun within reach lands on the rail, stick held', got('walk').length >= 5 && !r.walk.some(x => x[1] === 'over'), r.walk.map(x => x.join(':')).join(' '));
  ok('from a sprint: the same, over a long stretch of take-off points', got('sprint').length >= 8 && !r.sprint.some(x => x[1] === 'over'), r.sprint.map(x => x.join(':')).join(' '));
  // walking along it
  r = await E(() => { const B = BabelTests; at(0.45); B.jump(); B.sim(90, 0, 0); const a = get(); let ys = [], n = 0; B.st.yaw = -Math.PI / 2; const x0 = B.st.x; while (B.st.x - x0 < 3 && n++ < 600) { B.sim(1, 0, -1); ys.push(B.st.y); } return { a, b: get(), m: +(B.st.x - x0).toFixed(2), lo: +Math.min(...ys).toFixed(3), hi: +Math.max(...ys).toFixed(3) }; });
  ok('walks 3 m along the rail', r.m >= 3 && r.b.on && r.lo > 1.09 && r.hi < 1.11, r);
  await shot('after-3-along', () => { BabelTests.st.yaw = -Math.PI / 2 + 0.25; BabelTests.st.pitch = -0.55; });
  r = await E(() => { const B = BabelTests, out = []; for (const off of [-0.9, -0.5, 0.5, 0.9]) { at(0.45); B.jump(); B.sim(90, 0, 0); B.st.yaw = -Math.PI / 2 + off; B.sim(150, 0, -1); out.push(Object.assign({ off }, get())); } return out; });
  ok('looking up to 50 degrees off the rail keeps you on it', r.every(q => q.on && Math.abs(q.d) < 0.17 && q.x > 21), r);
  r = await E(() => { const B = BabelTests; at(0.45); B.jump(); B.sim(90, 0, 0); for (let i = 0; i < 40; i++) { B.st.yaw += 0.16; B.sim(3, 0, 0); } return get(); });
  ok('turning on the spot keeps you on it', r.on && r.ground, r);
  r = await E(() => { const B = BabelTests; at(0.45); B.jump(); B.sim(90, 0, 0); B.st.yaw = -Math.PI / 2; B.sim(30, 0, -1); B.st.yaw = 0; let lo = 9; B.sim(60, 0, -1); return Object.assign(get(), { floor: B.BM.sNum(B.st.floor) }); });
  ok('stepping off the gallery side: down on the walkway floor', !r.on && r.ground && !r.falling && Math.abs(r.y) < 0.02 && r.d > 0.3, r);
  r = await E(() => { const B = BabelTests; at(0.45); B.jump(); B.sim(90, 0, 0); B.st.yaw = Math.PI; B.sim(45, 0, -1); B.sim(60, 0, 0); return Object.assign(get(), { chose: B.pl.chose, vy: +B.pl.vy.toFixed(1), floor: B.BM.sNum(B.st.floor) }); });
  ok('stepping off the chasm side: the ordinary fall, chosen (no rescue)', !r.on && r.falling && r.chose && r.vy < -7 && r.d < -0.3, r);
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
  ok('no standing on air beside the rail', r.every(q => !q.on && q.y < 0.05), r);
  // the real buttons: the dev scene, its readout, the phone's jump button
  await E(() => { document.getElementById('devbtn').click(); document.querySelector('[data-scene="railwalk"]').click(); }); await W(1500);
  await p.tap('#bJump'); await E(() => BabelTests.sim(90, 0, 0)); await W(1200);
  r = await E(() => ({ at: get(), hud: (document.getElementById('devhud').textContent.match(/feet .*/) || [''])[0] }));
  ok('dev scene "Rail walk", then the Jump button: on the rail, and the readout says so', r.at.on && /feet 110 cm\s+rail top 110 cm\s+ON RAIL/.test(r.hud), r);
  await shot('after-4-devhud', () => { });
  await E(() => { document.getElementById('dHud') && document.getElementById('dHud').click(); });
  // the keyboard: Space
  await E(() => at(0.45)); await p.keyboard.press('Space'); await E(() => BabelTests.sim(90, 0, 0)); r = await E(() => get());
  ok('Space on a keyboard does the same', r.on, r);
  ok('no errors', !errs.length, errs.slice(0, 3)); await b.close(); console.log(bad ? bad + ' FAILED' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('FAILED', e); process.exit(2); });
