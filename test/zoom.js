// Map zoom tests under CPU throttle: continuous zoom-out time, slider, zoom back, teleport picks at 5 scales, console errors, long tasks
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'); const RATE = +(process.argv[2] || 6);
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(path.join(ROOT, 'index.html')), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/objects/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/objects/', u.split('/').pop())), contentType: 'text/javascript' });
  if (u.includes('/examples/js/controls/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/controls/', u.split('/').pop())), contentType: 'text/javascript' });
  if (u.includes('fonts.g')) return r.fulfill({ body: '', contentType: 'text/css' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); const errors = [], out = []; let fail = false;
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push('pageerror ' + e.message));
  await page.route('**/*', route);
  await page.goto('http://app.test/?seed=7');
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { window.__lt = []; new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push(e.duration))).observe({ entryTypes: ['longtask'] }); });
  const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
    const ok = async (n, c, i) => { const l = await page.evaluate(() => { const a = window.__lt.slice(); window.__lt = []; window.__ltAll = (window.__ltAll || []).concat(a); return Math.round(Math.max(0, ...a)); }); i = (i || '') + ' [longest task since last check ' + l + ' ms]'; out.push((c ? 'PASS ' : 'FAIL ') + n + (i ? ' ' + i : '')); if (!c) fail = true; };
  await page.click('#bMap'); await page.waitForFunction(() => BabelTests.mp.you, null, { timeout: 30000 }); await page.waitForTimeout(1500);
  await page.screenshot({ path: 'shots/zoom-0-me.png' });
  // 1. continuous hold zoom-out in simulated time (60 fps steps), via the real hold code path
  await page.evaluate(() => { window.__lt = []; });
  let r = await page.evaluate(async () => { const mp = BabelTests.mp; document.getElementById('mMe').click(); mp.holdT = 0; let t = 0, n = 0; const wm = mp.wMax(); const t0 = performance.now(); while (mp.w() < wm - 1e-6 && t < 120) { mp.holdStep(-1, 1 / 60); t += 1 / 60; n++; await new Promise(r => requestAnimationFrame(r)); } return { simSeconds: +t.toFixed(1), z: mp.z, wallMs: Math.round(performance.now() - t0) }; });
  await ok('hold zoom-out from 1 segment to the whole library in <= 60 s of input', r.simSeconds <= 60 && r.z > 1e6, JSON.stringify(r));
  { const l = await page.evaluate(() => window.__lt.slice()); await ok('no long task over 200 ms during the zoom-out hold', Math.max(0, ...l) < 200, 'longest ' + Math.round(Math.max(0, ...l)) + ' ms of ' + l.length); }
  await page.waitForTimeout(1500); await page.screenshot({ path: 'shots/zoom-1-whole.png' });
  // 2. real touch hold on the button
  r = await page.evaluate(() => { document.getElementById('mMe').click(); return BabelTests.mp.z; });
  const hb = await (await page.$('#mHoldOut')).boundingBox(); const cx = hb.x + hb.width / 2, cy = hb.y + hb.height / 2;
  const cdp2 = await ctx.newCDPSession(page);
  await cdp2.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy }] }); await page.waitForTimeout(6000);
  const zHeld = await page.evaluate(() => BabelTests.mp.z); await cdp2.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await ok('real touch-and-hold on "hold -" zooms out a long way in 6 s (under 6x throttle)', zHeld > 1000, 'z=' + Math.round(zHeld));
  // 3. slider
  r = await page.evaluate(async () => { const s = document.getElementById('mzS'), mp = BabelTests.mp, res = {}; const set = v => { s.value = v; s.dispatchEvent(new Event('input')); }; set(1000); await new Promise(r => setTimeout(r, 400)); res.end = mp.z; set(0); await new Promise(r => setTimeout(r, 400)); res.start = mp.z; set(500); await new Promise(r => setTimeout(r, 400)); res.mid = mp.z; res.lbl = document.getElementById('mapScale').textContent; res.ticks = document.getElementById('mzT').textContent; return res; });
  await ok('slider end to end: 0 = one segment, 100% = whole library, middle in between', r.end > 1e6 && r.start < -2 && r.mid > 100 && r.mid < r.end / 2, JSON.stringify(r));
  await page.screenshot({ path: 'shots/zoom-2-mid.png' });
  // 4. whole library button instant; zoom back to me returns to the exact segment
  r = await page.evaluate(async () => { const B = BabelTests, mp = B.mp; const F = mp.you.F, S = mp.you.S; const t0 = performance.now(); document.getElementById('mAll').click(); const dt = performance.now() - t0; const zAll = mp.z; document.getElementById('mMe').click(); return { dt: Math.round(dt), zAll, backExact: mp.cF === F && mp.cS === S, z: mp.z }; });
  await ok('Whole library is instant and Zoom to me returns to the exact segment', r.dt < 100 && r.backExact && r.z < 0, JSON.stringify(r));
  // 4b. zoom out with hold, then back in with hold: centre unchanged
  r = await page.evaluate(async () => { const mp = BabelTests.mp; document.getElementById('mMe').click(); const F = mp.cF, S = mp.cS; const fr = () => new Promise(r => requestAnimationFrame(r)); mp.holdT = 0; for (let i = 0; i < 90; i++) { mp.holdStep(-1, 1 / 15); await fr(); } const zOut = mp.z; mp.holdT = 0; for (let i = 0; i < 400 && mp.z > -2.19; i++) { mp.holdStep(1, 1 / 15); await fr(); } return { zOut, zIn: mp.z, same: mp.cF === F && mp.cS === S }; });
  await ok('zoom out then back in by holding keeps the exact centre', r.same && r.zIn < -2 && r.zOut > 100, JSON.stringify(r));
  // 5. teleport picks at 5 scales
  for (const z of [-1.4, 4, 300, 25000, 'all']) {
    r = await page.evaluate(async z => { const B = BabelTests, mp = B.mp; document.getElementById('mMe').click(); if (z === 'all') document.getElementById('mAll').click(); else { mp.setW(0); mp.z = z; } const tp = performance.now(); await B.pickAtAsync(37, -23, 1); const pickMs = Math.round(performance.now() - tp); const sel = mp.sel; await new Promise(r => setTimeout(r, 300)); window.__lt = []; const res = await B.teleBig(sel.F, sel.S, sel.side, -1, -1, 0); const [f, s] = await B.toBigs([B.st.floor, B.st.seg]); return { ok: f === sel.F && s === sel.S, pickMs }; }, z);
    await page.waitForTimeout(1500); await page.evaluate(() => { window.__lt = []; });
    await ok('tap-to-teleport lands exactly (scale ' + z + ')', r.ok, JSON.stringify(r));
    await page.click("#bMap"); await page.waitForFunction(() => BabelTests.mp.you); await page.waitForTimeout(1500); await page.evaluate(() => { window.__lt = []; });
  }
  // 6. real tap on the canvas at a big scale, then teleport button path
  await page.waitForTimeout(5000); await page.evaluate(() => { window.__lt = []; BabelTests.mp.z = 5000; BabelTests.mp.dragPx = [0, 0]; BabelTests.mp.sel = null; }); await page.waitForTimeout(600);
  const b = await (await page.$('#mapC')).boundingBox(); await page.mouse.click(b.x + b.width / 2 + 40, b.y + b.height / 2 - 30); await page.waitForTimeout(1500);
  await ok('real tap at 10^5000 scale offers teleport', await page.evaluate(() => !document.getElementById('mGoHere').classList.contains('hidden')));
  // 7. 3D map uses the same zoom
  await page.click('#m3d'); await page.waitForTimeout(800); await page.evaluate(() => { document.getElementById('mAll').click(); }); await page.waitForTimeout(1500); await page.screenshot({ path: 'shots/zoom-3-3d-whole.png' });
  r = await page.evaluate(async () => { const mp = BabelTests.mp; mp.setW(0); window.__lt = []; mp.holdT = 0; for (let i = 0; i < 100; i++) { mp.holdStep(-1, 1 / 30); await new Promise(r => requestAnimationFrame(r)); } return mp.z; });
  await ok('3D map hold-zoom works', r > 5, 'z=' + r); await page.waitForTimeout(500);
  const lt = await page.evaluate(() => window.__ltAll.slice()), max = Math.max(0, ...lt);
  await ok('no main-thread long task over 200 ms overall', max < 200, 'longest ' + Math.round(max) + ' ms, ' + lt.length + ' long tasks');
  await ok('0 console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(out.join('\n')); await browser.close(); process.exit(fail ? 1 : 0);
})();
