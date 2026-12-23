// Measures where a frame's time goes, in software rendering (no graphics chip here): shares and factors count, not the milliseconds.
//   tools/locked.sh node tools/perf.js <html> [--scenes start,rail] [--q auto2,High] [--n 3] [--cpu 1] [--json out.json]
const { chromium } = require('../test/node_modules/playwright'); const fs = require('fs'), path = require('path');
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; }, HTML = A[0], NM = path.join(__dirname, '../test/node_modules');
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('fonts.g')) return r.fulfill({ body: '', contentType: 'text/css' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
const S = {
  start: { x: 9, z: -16.9, y: 0.03, yaw: -Math.PI / 2 - 0.3, pitch: 0.08, t: 600 }, corridor: { x: 12, z: -16.75, y: 0.03, yaw: -Math.PI / 2, pitch: -0.02, t: 600 },
  rail: { x: 20, z: -15.62, y: 0.03, yaw: -Math.PI / 2 - 0.5, pitch: -0.32, t: 600 }, across: { x: 10, z: -15.7, y: 0.03, yaw: Math.PI + 0.35, pitch: 0.12, t: 600 },
  spines: { x: 14, z: -17.15, y: 0.03, yaw: -0.25, pitch: -0.1, t: 600 }, vanish: { x: 20, z: 0, y: 2, yaw: -Math.PI / 2, pitch: 0, t: 600, fly: 1 }, rest: { x: 1.7, z: -15.45, y: 0.03, yaw: 0, pitch: 0.12, t: 600 },
  bedroom: { x: 2.2, z: -18.9, y: 0.03, yaw: -0.16, pitch: -0.14, t: 600 }, night: { x: 9, z: -16.9, y: 0.03, yaw: -Math.PI / 2 - 0.3, pitch: 0.08, t: 1410 } };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await b.newContext({ viewport: { width: 360, height: 644 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })).newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 600)); });
  await page.route('**/*', route); const t0 = Date.now(); await page.goto('http://app.test/?seed=7&dev=1'); await page.waitForFunction(() => window.BabelTests && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 180000 });
  console.log('loaded', Date.now() - t0, 'ms', JSON.stringify(await page.evaluate(() => [LOOK.times, LOOK.warmMs])));
  await page.evaluate(() => { window.__noRender = true; }); await page.waitForTimeout(1500); const out = [];
  if (+opt('cpu', 1) > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: +opt('cpu', 1) });
  for (const q of opt('q', 'auto2').split(',')) for (const sc of opt('scenes', 'start,corridor,rail,across,spines,vanish,rest,bedroom').split(',')) {
    const r = await page.evaluate(async ([q, p, n, sc]) => {
      const B = BabelTests, W = BabelWorld, st = B.st, R = W.renderer, gl = R.getContext(), px = new Uint8Array(4); window.__noRender = true; await new Promise(r => setTimeout(r, 300));
      const LV = [{ pr: 0.7, uq: 0, post: false, ms: 0, rep: 9 }, { pr: 0.85, uq: 0, post: true, ms: 2, rep: 9 }, { pr: 1, uq: 1, post: true, ms: 2, rep: 11 }, { pr: 1.2, uq: 1, post: true, ms: 4, rep: 13 }, { pr: 1.4, uq: 2, post: true, ms: 4, rep: 15 }, { pr: 1.6, uq: 2, post: true, ms: 4, rep: 17 }];
      if (/^auto\d/.test(q)) LOOK.setLevel ? LOOK.setLevel(+q.slice(4)) : (LOOK.setQuality('High', true), window.__lv = LV[+q.slice(4)], Object.assign(LOOK.q, { ns: 1 }, window.__lv), LOOK.repR = window.__lv.rep, window.__forcePR = undefined, R.setPixelRatio(window.__lv.pr), R.setSize(innerWidth, innerHeight, false)); else LOOK.setQuality(q, true);
      B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); st.paused = true; st.fly = !!p.fly; st.time = p.t; Object.assign(st, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch }); LOOK.snapTime();
      const sync = () => { const c = R.getRenderTarget(); R.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); R.setRenderTarget(c); };
      const draw = async () => { window.__noRender = false; if (LOOK.still) LOOK.still.dirty = true; B.render(); window.__noRender = true; };
      const med = a => a.sort((x, y) => x - y)[a.length >> 1];
      for (let i = 0; i < 3; i++) { await draw(); sync(); }
      const time = async () => { const a = [], j = []; for (let i = 0; i < n; i++) { sync(); const t = performance.now(); await draw(); j.push(performance.now() - t); sync(); a.push(performance.now() - t); await new Promise(r => setTimeout(r, 5)); } return [med(a), med(j)]; };
      const res = { q, sc, size: [R.domElement.width, R.domElement.height] }; [res.all, res.js] = await time(); res.calls = LOOK.stats ? LOOK.stats.calls : R.info.render.calls; res.tris = LOOK.stats ? LOOK.stats.tris : R.info.render.triangles;
      const F = W.far; const hide = async (os) => { const v = os.map(o => o.visible); os.forEach(o => o.visible = false); const t = (await time())[0]; os.forEach((o, i) => o.visible = v[i]); return t; };
      res.noFar = await hide([F.mesh]); res.noRails = await hide([F.rails]); res.noOcc = await hide([F.occ]); if (B.NPC.group) res.noPeople = await hide([B.NPC.group]); res.noLibKeep = await hide([W.lib]);
      const post = LOOK.q.post; if (post) { LOOK.q.post = false; res.noPost = (await time())[0]; LOOK.q.post = post; }
      return res; }, [q, S[sc], +opt('n', 3), sc]);
    out.push(r); const f = v => v == null ? '-' : v.toFixed(0); console.log(`${r.q} ${r.sc.padEnd(9)} ${r.size.join('x')} all ${f(r.all)} js ${r.js.toFixed(1)} calls ${r.calls} tris ${r.tris} | without far ${f(r.noFar)} rails ${f(r.noRails)} occ ${f(r.noOcc)} people ${f(r.noPeople)} building ${f(r.noLibKeep)} post ${f(r.noPost)}`);
  }
  if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify(out)); if (errs.length) console.log('errors', errs.slice(0, 5)); await b.close();
})().catch(e => { console.error('FAILED', e); process.exit(2); });
