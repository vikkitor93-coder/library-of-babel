// World perf + screenshots: draw calls, triangles, JS frame time (6x CPU) for walking, up, down, corridor, falling
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'); const TAG = process.argv[2] || 'now';
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(process.env.HTML || path.join(ROOT, 'index.html')), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
  if (u.includes('fonts.g')) return r.fulfill({ body: '', contentType: 'text/css' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const land = process.argv.includes('land');
  const ctx = await browser.newContext({ viewport: land ? { width: 844, height: 390 } : { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push('pageerror ' + e.message));
  await page.route('**/*', route);
  await page.goto('http://app.test/?seed=7'); await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { document.getElementById('hint').style.display = 'none'; window.__noRender = true; });
  const cdp = await ctx.newCDPSession(page);
  const only = (process.env.VIEWS || '').split(',').filter(Boolean);
  const views = {
    walk: () => { const B = BabelTests, s = B.st; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); s.x = 20; s.z = -16.8; s.y = 0.02; s.yaw = -Math.PI / 2; s.pitch = 0; window.__mv = [0, -1]; },
    corridor: () => { const B = BabelTests, s = B.st; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); s.x = 20; s.z = -15.9; s.y = 0.02; s.yaw = -Math.PI / 2 - 0.25; s.pitch = 0.0; window.__mv = [0, 0]; },
    up: () => { const B = BabelTests, s = B.st; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); s.x = 20; s.z = -15.7; s.y = 0.02; s.yaw = -Math.PI / 2; s.pitch = 1.45; window.__mv = [0, 0]; },
    down: () => { const B = BabelTests, s = B.st; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); s.x = 20; s.z = -15.7; s.y = 0.02; s.yaw = -Math.PI / 2; s.pitch = -1.45; window.__mv = [0, 0]; },
    across: () => { const B = BabelTests, s = B.st; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); s.x = 20; s.z = -15.7; s.y = 0.02; s.yaw = Math.PI; s.pitch = 0.05; window.__mv = [0, 0]; },
    vanish: () => { const B = BabelTests, s = B.st; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); s.fly = true; s.x = 20; s.z = 0; s.y = 2; s.yaw = -Math.PI / 2; s.pitch = 0; window.__mv = [0, 0]; },
    vup: () => { const B = BabelTests, s = B.st; s.fly = true; s.x = 20; s.z = 0; s.y = 2; s.yaw = -Math.PI / 2; s.pitch = 1.5; window.__mv = [0, 0]; },
    vdown: () => { const B = BabelTests, s = B.st; s.fly = true; s.x = 20; s.z = 0; s.y = 2; s.yaw = -Math.PI / 2; s.pitch = -1.5; window.__mv = [0, 0]; },
    railup: () => { const B = BabelTests, s = B.st; s.fly = false; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); s.x = 20; s.z = -15.6; s.y = 0.02; s.yaw = -Math.PI / 2 - 0.35; s.pitch = 0.45; window.__mv = [0, 0]; },
    raildown: () => { const B = BabelTests, s = B.st; s.x = 20; s.z = -15.6; s.y = 0.02; s.yaw = -Math.PI / 2 - 0.35; s.pitch = -0.45; window.__mv = [0, 0]; },
    seamup: () => { const B = BabelTests, s = B.st; s.fly = true; s.x = 20; s.z = -2; s.y = 2; s.yaw = Math.PI; s.pitch = 0.55; window.__mv = [0, 0]; },
    seam2: () => { const B = BabelTests, s = B.st; s.fly = true; s.x = 20; s.z = 6; s.y = 10; s.yaw = Math.PI - 0.5; s.pitch = 0.35; window.__mv = [0, 0]; },
    rooms: () => { const B = BabelTests, s = B.st; s.fly = true; s.x = 61.5; s.z = 4; s.y = 1.0; s.yaw = Math.PI; s.pitch = 0.32; window.__mv = [0, 0]; },
    seamx: () => { const B = BabelTests, s = B.st; s.fly = true; s.x = 20; s.z = -2; s.y = 2; s.yaw = -Math.PI / 2 + 0.12; s.pitch = 0.0; window.__mv = [0, 0]; },
    fall: () => { const B = BabelTests, s = B.st; s.fly = false; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); s.x = 20; s.z = -(B.railZ() + 0.45); s.yaw = Math.PI; B.sim(5, 0, 0); B.jump(); B.sim(2, 0, 0); B.sim(120, 0, -1); B.sim(300, 0, 0); s.pitch = -0.5; window.__mv = [0, 0]; },
  };
  const res = {};
  for (const [n, f] of Object.entries(views)) { if (only.length && !only.includes(n)) continue;
    await page.evaluate(`(${f})()`); await page.evaluate(() => { window.__noRender = false; }); await page.waitForTimeout(700);
    if (n === 'fall') await page.evaluate(() => { const B = BabelTests; if (!B.pl.falling) { B.st.y = 1; B.pl.vy = -40; } });
    await page.screenshot({ path: path.join(__dirname, 'shots', `w-${TAG}-${n}${land ? '-land' : ''}.png`) });
    await page.evaluate(() => { window.__noRender = true; });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    const r = await page.evaluate((fall) => { const B = BabelTests, W = BabelWorld, R = W.renderer; const t = [], tu = [];
      for (let i = 0; i < 40; i++) { if (fall && !B.pl.falling) { B.st.y = 1; B.pl.vy = -40; B.pl.falling = true; B.pl.chose = true; } const t0 = performance.now(); B.sim(1, window.__mv[0], window.__mv[1]); const t1 = performance.now(); window.__noRender = false; W.render(); window.__noRender = true; R.getContext().finish ? 0 : 0; const t2 = performance.now(); tu.push(t1 - t0); t.push(t2 - t0); }
      const md = a => a.slice().sort((x, y) => x - y)[a.length >> 1], mx = a => Math.max(...a);
      return { calls: R.info.render.calls, tris: R.info.render.triangles, med: +md(t).toFixed(1), max: +mx(t).toFixed(1), upd: +md(tu).toFixed(1), fallV: +B.pl.vy.toFixed(1), floor: B.BM.sNum(B.st.floor) }; }, n === 'fall');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    res[n] = r; console.log(n.padEnd(9), JSON.stringify(r));
  }
  fs.writeFileSync(path.join(__dirname, 'shots', `w-${TAG}.json`), JSON.stringify(res, null, 1));
  console.log('errors', errors.length, errors.slice(0, 5).join('\n'));
  await browser.close();
})().catch(e => { console.error('RUN FAILED', e); process.exit(2); });
