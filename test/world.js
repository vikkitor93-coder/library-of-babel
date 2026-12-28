// World: no haze or fog (the far colour does not depend on distance), straight columns of light, a crisp vanishing point (tools/vp.js), draw-call budget, falling costs no more than walking
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), VP = require('../tools/vp.js');
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(process.env.HTML || path.join(ROOT, 'index.html')), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
  if (u.includes('fonts.g')) return r.fulfill({ body: '', contentType: 'text/css' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const out = [], errors = []; const ok = (n, p, i) => out.push((p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + i + ')' : ''));
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); await page.route('**/*', route);
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push('pageerror ' + e.message));
  await page.goto('http://app.test/?seed=7'); await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  let r = await page.evaluate(() => { const W = BabelWorld; return { fog: W.scene.fog, far: !!(W.far.mesh && W.far.mesh.visible && W.far.mesh.parent) }; });
  ok('three.js fog is off', r.fog === null, JSON.stringify(r.fog)); ok('far pass is on', r.far);
  // The library is the same all the way along x, so round the vanishing point one angle shows the same place of the cross-section at every
  // radius, only further off: at 20 to 40 pixels ten times as far as at 140 to 200. With no haze or fog the average colour is the same.
  const vctx = await browser.newContext({ viewport: { width: 412, height: 905 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }), vp = await vctx.newPage(); await vp.route('**/*', route);
  vp.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); vp.on('pageerror', e => errors.push('pageerror ' + e.message));
  await vp.addInitScript(() => { window.__forcePR = 1; window.__quality = 'low'; window.__farMax = 1e9; window.__farView = true; });
  await vp.goto('http://app.test/?seed=7&dev=1'); await vp.waitForFunction(() => window.BabelTests && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 }); await vp.waitForFunction(() => !window.BabelStart || !('hold3D' in BabelStart) || BabelWorld.far.full, null, { timeout: 180000 }).catch(async () => console.log('no full view', await vp.evaluate(() => JSON.stringify([BabelWorld.far.asked, BabelStart.farOff, BabelStart.farMs, BabelStart.log, LOOK.safe.on, (JSON.parse(localStorage.getItem('babel.look2.err')) || []).slice(-3)]))));
  await vp.evaluate(() => { window.__noRender = true; LOOK.setQuality('low', true); }); await vp.addStyleTag({ content: '#hint,#toast,#devbtn,#devhud,#hud,#ctrl,#cross,#aim,#stairs,#fallBox,#backBox,#poseBox,#heldBox,#errbar{display:none!important}' }); await vp.waitForTimeout(1200);
  const pics = {}, res = {}; for (const n of ['vpnight', 'vpbotnight', 'vpupnight', 'vpday', 'vpupday', 'vpdownday']) { pics[n] = await VP.shootView(vp, n); res[n] = VP.analyse(n, pics[n]); }
  for (const n of ['vpday', 'vpnight']) {
    const d = pics[n], at = res[n].vp, mean = (r0, r1) => { const c = [0, 0, 0]; let k = 0; for (let y = Math.floor(at.y - r1); y <= at.y + r1; y++) for (let x = Math.floor(at.x - r1); x <= at.x + r1; x++) { const r = Math.hypot(x + 0.5 - at.x, y + 0.5 - at.y); if (r < r0 || r >= r1 || x < 0 || y < 0 || x >= d.w || y >= d.h) continue; const i = (y * d.w + x) * 4; if (n === 'vpnight' && d.px[i] >= d.px[i + 2] - 8) continue; /* at night only the blue surfaces: how much of a ring the warm columns fill is another matter */ c[0] += d.px[i]; c[1] += d.px[i + 1]; c[2] += d.px[i + 2]; k++; } return c.map(v => Math.round(v / k)); };
    const mid = (r0, r1) => [0, 1, 2].map(c => { const l = []; for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) { const r = Math.hypot(x + 0.5 - at.x, y + 0.5 - at.y), i = (y * d.w + x) * 4; if (r >= r0 && r < r1 && d.px[i] < d.px[i + 2] - 8) l.push(d.px[i + c]); } l.sort((a, b) => a - b); return l[l.length >> 1]; });
    const far = n === 'vpnight' ? mid(40, 70) : mean(20, 40), near = n === 'vpnight' ? mid(140, 200) : mean(140, 200);      // at night the middle one of the blue pixels, and not nearer than 40: there the columns stand so close that most pixels have some of their light (so has the reference: 26,31,50 against 16,23,44, ten apart; a limit of 8 refused that, too)
    ok('no haze or fog, ' + n.slice(2) + ': the far colour does not depend on distance', far.every((v, i) => Math.abs(v - near[i]) <= Math.max(n === 'vpnight' ? 10 : 8, 0.1 * near[i])), 'far ' + far.join(',') + ' near ' + near.join(','));
  }
  const why = (list, f) => list.map(n => n + ': ' + (f(res[n]).join(', ') || 'ok')).join('; ');
  ok('columns of light are straight (within 1.5 pixels)', ['vpnight', 'vpbotnight', 'vpupnight'].every(n => !VP.straightFails(res[n]).length), why(['vpnight', 'vpbotnight', 'vpupnight'], r => VP.straightFails(r).concat((r.columns || []).flatMap(c => c.parts.filter(p => p.p95 > 1.5 || p.skew > 1).map(p => `${c.name} ${p.part.slice(0, 5)} ${p.p95.toFixed(1)}/${p.skew.toFixed(1)}`)))));
  ok('crisp vanishing point: no flat area, the lines keep their contrast', Object.values(res).every(r => r.rings && !VP.vpFails(r).length), why(Object.keys(res), VP.vpFails));
  await vctx.close();
  // draw calls and triangles: walking, along the corridor, up, down, falling
  const views = { walk: [20, -16.8, 0.02, -Math.PI / 2, 0], corridor: [20, -15.9, 0.02, -Math.PI / 2 - 0.25, 0], up: [20, -15.6, 0.02, Math.PI, 0.9], down: [20, -15.6, 0.02, Math.PI, -0.9] };
  await page.evaluate(() => LOOK.setQuality('high', true)); await page.waitForTimeout(800);   // the counts (LOOK.stats) are only written by the finishing pass, which Low has none of
  r = await page.evaluate(views => { const B = BabelTests, W = BabelWorld, s = B.st, o = {}; for (const [k, v] of Object.entries(views)) { [s.x, s.z, s.y, s.yaw, s.pitch] = v; window.__noRender = false; W.render(); window.__noRender = true; const S = window.LOOK && LOOK.stats; o[k] = S ? { calls: S.calls + 8, tris: S.tris } : { calls: W.renderer.info.render.calls, tris: W.renderer.info.render.triangles }; } return o; }, views);
  ok('draw calls under 120 in every view', Object.values(r).every(x => x.calls < 120), JSON.stringify(r));
  // falling frame work vs walking, JS only (GPU drawing stubbed), 6x slower CPU, at a small and at a huge floor number
  const cdp = await ctx.newCDPSession(page);
  for (const where of ['small', 'huge']) {
  if (where === 'huge') { await page.evaluate(() => BabelTests.scene('far')); await page.waitForTimeout(2500); }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  r = await page.evaluate(() => { const B = BabelTests, W = BabelWorld, s = B.st, R = W.renderer, real = R.render; R.render = function () {};
    const run = (n, fall) => { const t = []; for (let i = 0; i < n; i++) { if (fall && !B.pl.falling) { s.y = 1; B.pl.vy = -40; B.pl.chose = true; } const t0 = performance.now(); B.sim(1, 0, fall ? 0 : -1); window.__noRender = false; W.render(); window.__noRender = true; t.push(performance.now() - t0); } t.sort((a, b) => a - b); return { med: +t[n >> 1].toFixed(2), p95: +t[Math.floor(n * 0.95)].toFixed(2), max: +t[n - 1].toFixed(2) }; };
    B.teleport(s.floor, s.seg, 0, null, null); s.x = 20; s.z = -16.8; s.y = 0.02; s.yaw = -Math.PI / 2; B.sim(5, 0, 0); run(20, false); const walk = run(150, false);
    s.x = 20; s.z = -(B.railZ() - 3); s.y = 1; B.pl.vy = -40; B.pl.chose = true; B.pl.onRail = true; B.sim(2, 0, 0); run(20, true); const fall = run(240, true); const fq = W.fallQ ? W.fallQ() : {};
    const pending = fq.shift; B.pl.chose = true; const t0 = performance.now(); s.z = -(B.railZ() + 1); s.y = 0.5; B.pl.vy = 0; B.grabRail && B.grabRail(); B.sim(1, 0, 0); window.__noRender = false; W.render(); window.__noRender = true; const land = +(performance.now() - t0).toFixed(1);
    R.render = real; return { walk, fall, pending, land }; });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  ok('falling at a ' + where + ' floor: frame JS no worse than walking (median within 1.5x + 1 ms, p95 within 2x + 2 ms)', r.fall.med <= r.walk.med * 1.5 + 1 && r.fall.p95 <= r.walk.p95 * 2 + 2, JSON.stringify(r));
  out.push('INFO catching up ' + Math.abs(r.pending) + ' floors when the fall ends (' + where + ' floor, 6x slower CPU): ' + r.land + ' ms');
  }
  await browser.close();
  out.push('console errors: ' + errors.length); errors.forEach(e => out.push('  ' + e));
  console.log(out.join('\n'));
})().catch(e => { console.error('RUN FAILED', e); process.exit(2); });
