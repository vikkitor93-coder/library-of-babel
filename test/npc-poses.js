// Pose viewer screenshots: each activity next to the real objects, close-up at phone size
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(path.join(ROOT, 'index.html')), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
  if (u.includes('fonts.g')) return r.fulfill({ body: '', contentType: 'text/css' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
const only = process.argv[2];
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); await page.route('**/*', route); const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push('pageerror ' + e.message));
  await page.goto('http://app.test/?dev=1&seed=7'); await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { document.querySelectorAll('.toast,#toast').forEach(e => e.remove()); const B = BabelTests; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, 600); B.st.fly = true; B.st.paused = true;
    document.body.style.visibility = 'hidden'; document.querySelector('canvas').style.visibility = 'visible'; window.W = -18.3; window.R = -15.25; window.VIEW = (act, phase, u, cam, tgt, opt) => { const r0 = NPCDev.show(act, phase, u, opt), A0 = r0.A, c0 = cam(A0, r0.pos), fi = c0[1] < 1.2 ? 1 : 0; const r = NPCDev.show(act, phase, u, Object.assign({}, opt, { fi })); const A = r.A, s = B.st, H = B.G.floorH * fi; const c = cam(A, r.pos), t = tgt(A, r.pos); c[1] += H; t[1] += H;
      s.x = c[0]; s.z = c[2]; s.y = c[1] - 1.62;
      const dx = t[0] - c[0], dy = t[1] - c[1], dz = t[2] - c[2]; s.yaw = Math.atan2(-dx, -dz); s.pitch = Math.atan2(dy, Math.hypot(dx, dz)); return { A, m: r.m }; }; });
  const W = -18.3, R = -15.25;
  const views = [
    ['read-in', 'read', 'in', 0.3, A => [A.x + 1.8, 1.6, A.z + 1.6], A => [A.x, 1.2, A.z - 0.1]],
    ['read', 'read', 'hold', 0.1, A => [A.x - 1.7, 1.6, A.z + 1.0], A => [A.x, 1.15, A.z + 0.1]],
    ['read-close', 'read', 'hold', 0.1, A => [A.x - 0.9, 1.75, A.z + 0.5], A => [A.x - 0.2, 1.2, A.z + 0.1]],
    ['read-toss', 'read', 'out', 0.62, A => [A.x + 1.8, 1.6, A.z + 1.9], A => [A.x, 0.8, A.z + 0.2], { toss: true }],
    ['readSit', 'readSit', 'hold', 0.2, A => [A.x + 1.5, 1.4, A.z + 1.6], A => [A.x, 0.4, A.z - 0.2]],
    ['readSit-in', 'readSit', 'in', 0.75, A => [A.x + 1.5, 1.4, A.z + 1.6], A => [A.x, 0.5, A.z - 0.2]],
    ['dangle', 'dangle', 'hold', 0.2, A => [A.x + 1.9, 1.3, A.z + 0.1], A => [A.x, 0.35, R]],
    ['dangle-chasm', 'dangle', 'hold', 0.2, A => [A.x + 1.2, 0.5, R + 2.2], A => [A.x, 0.15, R]],
    ['dangle-under', 'dangle', 'hold', 0.2, A => [A.x + 1.5, -0.8, R + 1.5], A => [A.x, -0.1, R + 0.3]],
    ['dangle-in', 'dangle', 'in', 0.6, A => [A.x + 1.9, 1.3, A.z + 0.1], A => [A.x, 0.35, R]],
    ['lean', 'lean', 'hold', 0.2, A => [A.x + 1.9, 1.5, A.z + 0.1], A => [A.x, 1.0, R - 0.2]],
    ['lean-chasm', 'lean', 'hold', 0.2, A => [A.x + 1.0, 1.4, R + 2.2], A => [A.x, 1.1, R]],
    ['sleep', 'sleep', 'hold', 0.2, A => [1.75, 2.1, A.z + 1.4], A => [3.9, 0.7, A.z]],
    ['sleep-top', 'sleep', 'hold', 0.2, A => [3.2, 2.5, A.z + 0.9], A => [3.9, 0.6, A.z]],
    ['sleep-in1', 'sleep', 'in', 0.3, A => [1.75, 1.8, A.z + 1.4], A => [3.3, 0.7, A.z]],
    ['sleep-in2', 'sleep', 'in', 0.6, A => [1.75, 1.8, A.z + 1.4], A => [3.5, 0.7, A.z]],
    ['kiosk', 'kiosk', 'hold', 0.03, A => [A.x + 1.8, 1.6, A.z - 0.6], A => [A.x, 1.1, A.z + 0.1]],
    ['fountain', 'fountain', 'hold', 0.2, A => [A.x + 1.6, 1.6, A.z + 0.9], A => [A.x, 0.9, A.z - 0.2]],
    ['toilet', 'bath', 'hold', 0.2, A => [A.x + 1.8, 1.7, A.z + 1.4], A => [A.x, 0.6, A.z - 0.5]],
    ['sink', 'sink', 'hold', 0.2, A => [A.x - 0.6, 1.7, A.z + 1.5], A => [A.x + 0.3, 0.9, A.z]],
    ['stairs', 'stairs', 'hold', 0.2, A => [0.05, 3.3, A.z + 2.6], A => [A.x, 2.3, A.z + 0.3]],
    ['stairs-in', 'stairs', 'in', 0.6, A => [0.05, 3.3, A.z + 2.6], A => [A.x, 2.3, A.z + 0.3]],
    ['walk', 'stand', 'walk', 0.5, (A, P) => [P[0] - 2.2, 1.5, W + 2.9], (A, P) => [P[0], 0.9, P[2]]],
    ['walk2', 'stand', 'walk', 0.3, (A, P) => [P[0] - 1.5, 1.2, P[2] + 0.6], (A, P) => [P[0], 0.8, P[2]]],
  ];
  for (const [name, act, ph, u, cam, tgt, opt] of views) {
    if (only && !name.startsWith(only)) continue;
    const r = await page.evaluate(([act, ph, u, cam, tgt, opt]) => VIEW(act, ph, u, eval(cam), eval(tgt), opt), [act, ph, u, cam.toString(), tgt.toString(), opt || null]);
    await page.waitForTimeout(400); await page.screenshot({ path: 'shots/pose-' + name + '.png' }); console.log(name, JSON.stringify(r));
  }
  console.log(errors.slice(0, 5).join('\n')); await browser.close();
})();
