// Films short camera paths frame by frame (the draw loop stopped, one picture per step of the game), to find what pops in or out.
//   tools/locked.sh node tools/lodrec.js <html> <outdir> <path[,path..]> [--far easy|full] [--time 600] [--w 360] [--h 644] [--every 1] [--set js]
// paths: walk (along the gallery, past a segment's end), across (walking, looking across), turn (from along to across and on), tilt (up and down, looking across),
//        fall (falling at full speed, looking across and down), fallup (falling, looking across and up)
// Writes <outdir>/<path>/0000.png ... and prints the frame count. tools/lodpop.py measures them.
const { chromium } = require('../test/node_modules/playwright'); const fs = require('fs'), path = require('path');
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; };
const HTML = A[0], OUT = A[1], PATHS = (A[2] || 'walk').split(','), FAR = opt('far', 'full'), TIME = +opt('time', 600), W = +opt('w', 360), H = +opt('h', 644), EVERY = +opt('every', 1), SET = opt('set', '');
const NM = path.join(__dirname, '../test/node_modules');
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
const PI = Math.PI;
// each path: start state, then a step function (frame i) run in the page before each picture; n frames
const P = {
  walk: { n: 130, s: { x: 30, z: -16.6, y: 0.03, yaw: -PI / 2 - 0.35, pitch: 0.02, fly: true }, step: 'st.x += 1.0' },
  across: { n: 130, s: { x: 30, z: -15.8, y: 0.03, yaw: PI - 0.55, pitch: 0.10, fly: true }, step: 'st.x += 1.0' },
  turn: { n: 120, s: { x: 20, z: -15.8, y: 0.03, yaw: -PI / 2, pitch: 0.12, fly: true }, step: 'st.yaw -= PI / 120' },
  tilt: { n: 100, s: { x: 20, z: -15.8, y: 0.03, yaw: PI - 0.3, pitch: -1.2, fly: true }, step: 'st.pitch += 2.4 / 100' },
  fall: { n: 150, s: { x: 20, z: -12.5, y: 0.03, yaw: PI - 0.35, pitch: -0.45, fly: false, vy: -40 }, step: '' },
  fallup: { n: 150, s: { x: 20, z: -12.5, y: 0.03, yaw: PI - 0.35, pitch: 0.55, fly: false, vy: -40 }, step: '' },
  climb: { n: 120, s: { x: 20, z: -10, y: 0.03, yaw: PI - 0.35, pitch: -0.35, fly: true }, step: 'st.y += 0.5' },
};
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); await page.route('**/*', route);
  if (FAR === 'full') await page.addInitScript(() => { window.__farMax = 1e9; window.__farView = true; });
  await page.goto('http://app.test/?seed=7&dev=1'); await page.waitForFunction(() => window.BabelTests && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 200000 });
  await page.waitForFunction(f => !window.BabelStart || BabelStart.done && (f !== 'full' || BabelWorld.far.full), FAR, { timeout: 200000 }).catch(() => console.log('the full far view did not come'));
  await page.evaluate(() => { window.__noRender = true; ['hint', 'toast', 'devbtn', 'devhud'].forEach(i => { const e = document.getElementById(i); if (e) e.style.display = 'none'; }); LOOK.setQuality('Medium', true); });
  for (const name of PATHS) {
    const p = P[name]; if (!p) { console.log('no path', name); continue; } const dir = path.join(OUT, name); fs.mkdirSync(dir, { recursive: true }); for (const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, f));
    await page.evaluate(() => { const B = BabelTests; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); }); await page.waitForTimeout(800);
    await page.evaluate(([s, t, set]) => { const B = BabelTests, st = B.st; Object.assign(st, { paused: true, time: t, x: s.x, z: s.z, y: s.y, yaw: s.yaw, pitch: s.pitch, fly: s.fly }); if (B.pl) { B.pl.falling = false; B.pl.vy = s.vy || 0; } LOOK.snapTime(); if (set) (0, eval)(set);
      window.__noRender = false; B.sim(1); B.edgeTick(); for (let i = 0; i < 3; i++) B.render(); window.__noRender = true; }, [p.s, TIME, SET]);
    await page.waitForTimeout(300);
    for (let i = 0; i < p.n; i++) {
      const url = await page.evaluate(([step, every, fall]) => { const B = BabelTests, st = B.st, PI = Math.PI; for (let k = 0; k < every; k++) { if (step) (0, eval)('(st, PI) => { ' + step + ' }')(st, PI); if (fall) { st.fly = false; if (B.pl.vy > -40) B.pl.vy = -40; } B.sim(1); }
        window.__noRender = false; B.render(); window.__noRender = true; const src = BabelWorld.renderer.domElement, c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); return c.toDataURL('image/png'); }, [p.step, EVERY, !p.s.fly]);
      fs.writeFileSync(path.join(dir, String(i).padStart(4, '0') + '.png'), Buffer.from(url.split(',')[1], 'base64'));
    }
    const info = await page.evaluate(() => { const B = BabelTests; return { x: B.st.x, y: B.st.y, z: B.st.z, far: BabelWorld.far.level, easy: BabelWorld.far.mesh.material === BabelWorld.far.easy, npc: B.NPC.count }; });
    console.log(name, p.n, 'frames', JSON.stringify(info));
  }
  console.log('errors', errors.length); errors.slice(0, 5).forEach(e => console.log(e)); await browser.close();
})().catch(e => { console.error('LODREC FAILED', e); process.exit(2); });
