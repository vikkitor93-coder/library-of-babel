// Falling fixes: old saved state, old layout, every teleport lands grounded, long walks never fall, grab at terminal speed, wake, auto-rescue
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(process.env.HTML || path.join(ROOT, 'index.html')), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/objects/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/objects/', u.split('/').pop())), contentType: 'text/javascript' });
  if (u.includes('/examples/js/controls/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/controls/', u.split('/').pop())), contentType: 'text/javascript' });
  if (u.includes('fonts.g')) return r.fulfill({ body: '', contentType: 'text/css' }); if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const out = []; const ok = (n, p, i) => out.push((p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + i + ')' : ''));
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  // 1. a phone that still has round-1 saves: old pose (z -8.6, now in the chasm) and an old layout without solid parts
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('babel.look2.state', JSON.stringify({ v: '1.0.0', seed: 7, recipe: { b: { k: 'n', f: '0', s: '0' }, df: 0, ds: 0 }, pose: { x: 1.6, y: 1.62, z: -8.6, yaw: 0, pitch: 0 }, time: 400 })); localStorage.setItem('babel.look2.tpl', JSON.stringify({ v: 1, name: 'old', g: { floorH: 4.3, segLen: 64.01, walkway: 3.05, chasm: 30.5 }, objects: [{ id: 'floor', type: 'box', fit: 'segwalk', size: [1, 0.3, 1] }] })); } });
  const page = await ctx.newPage(); await page.route('**/*', route);
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push('pageerror ' + e.message));
  await page.goto('http://app.test/?seed=7'); await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await page.waitForTimeout(2500);
  let r = await page.evaluate(() => ({ ground: BabelTests.pl.ground, falling: BabelTests.pl.falling, z: BabelTests.st.z, tplV: BabelTests.TPL.v, objs: BabelTests.TPL.objects.length }));
  ok('old saved place (now over the chasm) and old layout: player stands on the walkway', r.ground && !r.falling && Math.abs(r.z) > 15.25 && r.tplV >= 2, JSON.stringify(r));
  await page.screenshot({ path: 'shots/fall-1-oldsave.png' });
  await page.evaluate(() => { window.__noRender = true; });
  // 2. every teleport path ends grounded, no vertical speed after 2 s of game time
  const paths = { origin: () => BabelTests.scene('origin'), far: () => BabelTests.scene('far'), end: () => BabelTests.scene('end'), zero: () => BabelTests.scene('zero'), bedroom: () => BabelTests.scene('bedroom'), stairwell: () => BabelTests.scene('stairwell'),
    mapTele: async () => { const B = BabelTests; await B.teleBig(12345678901234567890123n, -98765432109876543210n, 1, -1, -1, 0); },
    mapWhole: async () => { const B = BabelTests; await B.openMap(); document.getElementById('mAll').click(); const s = await B.pickAtAsync(-50, 80, 0); await B.teleBig(s.F, s.S, s.side, -1, -1, 0); },
    finder: async () => { const B = BabelTests; document.getElementById('fText').value = 'hello'; await B.runFind(false); await B.goFound(0); B.goBack(); B.goBack(); },
    back: async () => { document.getElementById('bReturn').click(); },
    random: async () => { document.getElementById('mRand').click(); await new Promise(r => setTimeout(r, 3000)); } };
  for (const [n, f] of Object.entries(paths)) {
    await page.evaluate(async f => { await eval('(' + f + ')')(); while (BabelTests.navStack.length) BabelTests.goBack(); }, f.toString()).catch(e => out.push('  (' + n + ': ' + e.message + ')'));
    // game time, not clock time: the loop runs at most 0.25 s of steps a frame, so a slow machine has had fewer
    // steps after 2 s on the clock. Count frames the way the loop does until it has run 2 s of them.
    const ran = await page.evaluate(() => new Promise(done => { let last = null, sum = 0; const t0 = performance.now();
      const tick = now => { if (last !== null) sum += Math.min(0.25, (now - last) / 1000); last = now; if (sum >= 2 || now - t0 > 60000) done(+sum.toFixed(2)); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); }));
    r = await page.evaluate(() => ({ g: BabelTests.pl.ground, vy: +BabelTests.pl.vy.toFixed(3), f: BabelTests.pl.falling, y: +BabelTests.st.y.toFixed(3) }));
    ok('teleport "' + n + '" lands standing (2 s of game time later, 6x slower CPU)', ran >= 2 && r.g && Math.abs(r.vy) < 0.01 && !r.f, JSON.stringify({ ...r, ran }));
  }
  // 3. long walks never start a fall: 30 segments each way, 5 floors up and down the stairwell
  r = await page.evaluate(() => { const B = BabelTests, s = B.st; B.scene('origin'); B.sim(30, 0, 0); const T0 = JSON.parse(localStorage.getItem('babel.look2.tweaks') || '{}'); let fell = 0;
    const spd = 40; const t = window.__T || null; B.st.yaw = -Math.PI / 2; s.z = -16.8;
    const oldSpeed = B.speed; B.setSpeed && B.setSpeed(spd);
    for (const dir of [1, -1]) { B.st.yaw = dir > 0 ? -Math.PI / 2 : Math.PI / 2; const s0 = B.BM.sNum(s.seg); let n = 0; while (Math.abs(B.BM.sNum(s.seg) - s0) < 30 && n < 60000) { B.sim(10, 0, -1); n += 10; if (B.pl.falling) fell++; } }
    B.setSpeed && B.setSpeed(1.5); return { fell, seg: B.BM.sNum(s.seg), floor: B.BM.sNum(s.floor) }; });
  ok('walk 30 segments each way: never falls, same floor', r.fell === 0 && r.floor === 0, JSON.stringify(r));
  r = await page.evaluate(() => { const B = BabelTests, s = B.st, W = -B.wallZ(); B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); let fell = 0; const f0 = B.BM.sNum(s.floor);
    const up = () => { s.x = -0.4; s.z = W - 0.7; s.y = 0.02; B.sim(10, 0, 0); B.sim(200, 0, -1, 0); B.sim(60, 0, -1, -Math.PI / 2); B.sim(170, 0, -1, Math.PI); if (B.pl.falling) fell++; };
    const down = () => { s.x = 0.85; s.z = W - 0.7; s.y = 0.02; B.sim(10, 0, 0); B.sim(200, 0, -1, 0); B.sim(60, 0, -1, Math.PI / 2); B.sim(200, 0, -1, Math.PI); if (B.pl.falling) fell++; };
    for (let i = 0; i < 5; i++) up(); const top = B.BM.sNum(s.floor); for (let i = 0; i < 5; i++) down(); return { fell, top: top - f0, back: B.BM.sNum(s.floor) - f0 }; });
  ok('stairwell 5 floors up and 5 down: never falls', r.fell === 0 && r.top === 5 && r.back === 0, JSON.stringify(r));
  // 4. deliberate jump over the railing, reach terminal speed, Grab works
  r = await page.evaluate(() => { const B = BabelTests, s = B.st; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, 300); s.z = -(B.railZ() + 0.45); s.yaw = Math.PI; B.sim(5, 0, 0); B.jump(); B.sim(2, 0, 0); B.sim(120, 0, -1); B.sim(400, 0, 0);
    const v = -B.pl.vy, chose = B.pl.chose, can = B.canGrab(), g = B.grabRail(); B.sim(60, 0, 0); return { v: +v.toFixed(1), chose, can, g, ground: B.pl.ground, falling: B.pl.falling }; });
  ok('jump over the railing, fall at terminal speed, Grab catches a railing', r.v > 35 && r.chose && r.can && r.g && r.ground && !r.falling, JSON.stringify(r));
  r = await page.evaluate(() => { const B = BabelTests, s = B.st; s.z = -(B.railZ() - 6); s.y = 1; B.pl.chose = true; B.pl.onRail = true; B.sim(120, 0, 0); const far = !B.canGrab() && B.pl.falling; B.wakeInBed(); B.sim(60, 0, 0); return { far, ground: B.pl.ground, inRoom: s.z < -B.wallZ() }; });
  ok('too far to grab: Wake puts you in a bed, standing', r.far && r.ground && r.inRoom, JSON.stringify(r));
  // 5. an accidental fall (player dropped into the chasm without jumping) is rescued and reported
  r = await page.evaluate(() => { const B = BabelTests, s = B.st; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, 300); B.sim(10, 0, 0); const keep = B.COL.boxes; B.COL.boxes = [[0, -50, 0, 1, -49, 1]]; B.sim(160, 0, 0); const err = document.getElementById('errText').textContent, rescued = /Fell without jumping/.test(err); B.COL.boxes = keep; B.sim(60, 0, 0); return { rescued, ground: B.pl.ground, z: s.z, err }; });
  ok('accidental fall (floor missing under the walkway): caught within ~1.5 s, reported, back on the walkway', r.rescued && r.ground && Math.abs(r.z) > 15.25, JSON.stringify(r));
  // 6. speed lines are subtle and can be switched off
  r = await page.evaluate(() => { const B = BabelTests, s = B.st; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, 300); s.z = -(B.railZ() + 0.45); s.yaw = Math.PI; B.sim(5, 0, 0); B.jump(); B.sim(2, 0, 0); B.sim(120, 0, -1); B.sim(240, 0, 0); return new Promise(res => setTimeout(() => { const m = BabelWorld.streak.mesh, o = m ? +m.material.opacity.toFixed(3) : -1; const cssHidden = getComputedStyle(document.getElementById('wind')).display === 'none'; document.getElementById('errClose').click(); res({ o, shown: !!(m && m.visible), cssHidden }); }, 300)); });
  ok('speed lines are faint streaks in the world (opacity at most 0.3), no full-screen CSS stripes', r.o > 0 && r.o <= 0.3 && r.shown && r.cssHidden, JSON.stringify(r));
  await page.evaluate(() => { window.__noRender = false; BabelTests.st.pitch = -0.8; }); await page.waitForTimeout(800); await page.screenshot({ path: 'shots/fall-2-falling.png' });
  await browser.close();
  const errs = errors.filter(e => !/Fell without jumping/.test(e)); out.push('console errors: ' + errs.length); errs.forEach(e => out.push('  ' + e));
  console.log(out.join('\n'));
})().catch(e => { console.error('RUN FAILED', e); process.exit(2); });
