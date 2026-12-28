// screenshots of people going about their day (normal play, no pose viewer)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(path.join(ROOT, 'index.html')), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
  if (u.includes('fonts.g')) return r.fulfill({ body: '', contentType: 'text/css' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage(); await page.route('**/*', route);
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://app.test/?dev=1&seed=7'); await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { document.body.style.visibility = 'hidden'; document.querySelector('canvas').style.visibility = 'visible'; });
  const shots = [[360 + 1440 + 200, 12, 1.2, -Math.PI / 2 + 0.3, -0.05], [360 + 1440 + 420, 30, 1.0, Math.PI - 0.5, 0.05], [360 + 1440 + 600, 40, 1.4, -Math.PI / 2 + 0.15, -0.1], [360 + 1440 + 300, 20, 2.6, Math.PI - 0.2, -0.35]];
  let i = 0;
  for (const [t, x, zr, yaw, pitch] of shots) {
    await page.evaluate(([t, x, zr, yaw, pitch]) => { const B = BabelTests, s = B.st; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); s.time = t; s.paused = true; s.x = x; s.z = -(B.railZ() + zr); s.yaw = yaw; s.pitch = pitch; }, [t, x, zr, yaw, pitch]);
    await page.waitForTimeout(900); await page.screenshot({ path: 'shots/crowd-' + (++i) + '.png' });
  }
  console.log(errors.join('\n')); await browser.close();
})();
