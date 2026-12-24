// Pictures of the far people and the LOD seams, with the numbers behind them.
//   tools/locked.sh node tools/lodpics.js <html> <outdir> [view,view..] [--w 360 --h 644 --dpr 2] [--seams] [--far easy|full] [--set js]
// views: across, up, down (from the railing), chasm (from over the chasm, along), each also at night (nightacross ...). Prints FARP stats per view.
const { chromium } = require('../test/node_modules/playwright'); const fs = require('fs'), path = require('path');
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; };
const HTML = A[0], OUT = A[1], WANT = (A[2] && !A[2].startsWith('--') ? A[2] : 'across,up,down,nightacross,nightup,nightdown').split(','), W = +opt('w', 360), H = +opt('h', 644), DPR = +opt('dpr', 2), FAR = opt('far', 'full'), SET = opt('set', '');
const NM = path.join(__dirname, '../test/node_modules'), PI = Math.PI;
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
const V = { across: { x: 10, z: -15.7, y: 0.03, yaw: PI + 0.35, pitch: 0.12 }, up: { x: 10, z: -15.7, y: 0.03, yaw: PI + 0.3, pitch: 0.75 }, down: { x: 10, z: -15.7, y: 0.03, yaw: PI + 0.3, pitch: -0.7 },
  chasm: { x: 20, z: -8, y: 1.0, yaw: -PI / 2 - 0.25, pitch: 0.05, fly: 1 }, fall: { x: 20, z: -12.5, y: 1.0, yaw: PI - 0.35, pitch: -0.45, fly: 1 }, along: { x: 20, z: -15.9, y: 0.03, yaw: -PI / 2 - 0.25, pitch: 0.02 }, acrossup: { x: 10, z: -15.7, y: 0.03, yaw: PI + 0.3, pitch: 0.42 }, ownfall: { x: 20, z: -13.5, y: 2.0, yaw: 0.35, pitch: -0.3, fly: 1 }, ownfallup: { x: 20, z: -13.5, y: 2.0, yaw: 0.35, pitch: 0.4, fly: 1 }, chasmout: { x: 20, z: -9.2, y: 0.5, yaw: 0.4, pitch: -0.2, fly: 1 } };
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, isMobile: true, hasTouch: true })).newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); await page.route('**/*', route);
  if (FAR === 'full') await page.addInitScript(() => { window.__farMax = 1e9; window.__farView = true; });
  await page.goto('http://app.test/?seed=7&dev=1'); await page.waitForFunction(() => window.BabelTests && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 200000 });
  await page.waitForFunction(f => !window.BabelStart || BabelStart.done && (f !== 'full' || BabelWorld.far.full), FAR, { timeout: 200000 }).catch(() => console.log('the full far view did not come'));
  await page.evaluate(() => { window.__noRender = true; ['hint', 'toast', 'devbtn', 'devhud'].forEach(i => { const e = document.getElementById(i); if (e) e.style.display = 'none'; }); LOOK.setQuality('High', true); });
  await page.addStyleTag({ content: '#hud,#ctrl,#cross,#aim,#stairs,#fallBox,#backBox,#poseBox,#heldBox,#errbar,#toast,#hint,#ledgerBtn{visibility:hidden!important}' });
  for (const n of WANT) {
    const night = n.startsWith('night'), v = V[n.replace(/^night/, '')]; if (!v) { console.log('no view', n); continue; }
    await page.evaluate(() => { const B = BabelTests; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); }); await page.waitForTimeout(500);
    const r = await page.evaluate(([v, t, seams, set]) => { const B = BabelTests, s = B.st, F = window.BabelFarPeople; Object.assign(s, { paused: true, time: t, x: v.x, z: v.z, y: v.y, yaw: v.yaw, pitch: v.pitch, fly: !!v.fly }); if (B.pl) { B.pl.falling = false; B.pl.vy = 0; } LOOK.snapTime(); if (set) (0, eval)(set);
      if (F) { F.seams = seams; F.budget = 1e9; } window.__noRender = false; B.edgeTick(); const t0 = performance.now(); for (let i = 0; i < 6; i++) B.render(); const ms = (performance.now() - t0) / 6; window.__noRender = true; if (F) F.budget = 0.6;
      return F ? { n: F.n, rooms: F.rooms, waiting: F.waiting, planned: F.planned, ms: +F.ms.toFixed(2), msPlan: +F.msPlan.toFixed(2), near: B.NPC.count, frame: +ms.toFixed(0) } : {}; }, [v, night ? +opt('night', 1335) : +opt('day', 600), A.includes('--seams'), SET]);
    await page.screenshot({ path: path.join(OUT, n + '.png') }); console.log(n.padEnd(12), JSON.stringify(r));
    if (A.includes('--both')) { await page.evaluate(() => { const F = window.BabelFarPeople; F.on = false; window.__noRender = false; for (let i = 0; i < 3; i++) BabelTests.render(); window.__noRender = true; F.on = true; }); await page.screenshot({ path: path.join(OUT, n + '-off.png') }); }
  }
  console.log('errors', errors.length); errors.slice(0, 5).forEach(e => console.log(e)); await browser.close();
})().catch(e => { console.error('LODPICS FAILED', e); process.exit(2); });
