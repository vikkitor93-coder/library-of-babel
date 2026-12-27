// Looks for holes in the picture: places where nothing is drawn (the clear colour, painted magenta here) and black patches.
// From the first, middle and last book, the corners, ends, top and bottom, and the segments and floors next to them, in all directions.
//   node test/holes.js [page] [configs]      configs: low1,low4,low8,high1,high4,night (default low1,low4,high1,high4)      PLACES=last,first... runs some places
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'); const HTML = process.argv[2] || path.join(__dirname, '../index.html'), CONF = (process.argv[3] || 'low1,low4,high1,high4').split(','), NM = path.join(__dirname, 'node_modules');
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/examples/js/', u.split('/examples/js/')[1].split('?')[0])), contentType: 'text/javascript' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
const PLACES = (process.env.PLACES || 'last,first,mid,top|low,top|mid,top|high,mid|low,mid|high,bottom|low,bottom|mid,bottom|high').split(',');
(async () => {
  let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (i ? ' ' + i : '')); }, shots = path.join(__dirname, 'shots'); fs.mkdirSync(shots, { recursive: true });
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 360, height: 644 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }), page = await ctx.newPage(), errors = []; page.setDefaultTimeout(120000);
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); }); page.on('pageerror', e => errors.push('pageerror ' + e.message)); await page.route('**/*', route);
  await page.addInitScript(() => { window.__forcePR = 1; }); await page.goto('http://app.test/?seed=7&dev=1'); await page.waitForFunction(() => window.BabelTests && document.getElementById('loading').classList.contains('hidden'));
  await page.evaluate(() => {
    const B = BabelTests, R = BabelWorld.renderer, set = R.setClearColor.bind(R); window.__noRender = true; B.NPC.off = true; R.setClearColor = (c, a) => set(c === 0x000000 && a === 1 ? 0xff00ff : c, a);
    window.__scan = (views, zoom, night) => { const s = B.st, gl = R.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, d = new Uint8Array(W * H * 4), bad = []; let n = 0; s.paused = true; s.time = night ? 256 : 720; LOOK.snapTime();
      for (const [x, z, y, yaw, pitch] of views) { Object.assign(s, { x, z, y, yaw, pitch, fly: true }); B.pl.falling = false; B.pl.vy = 0; B.lensTo(zoom, true); B.edgeTick(); window.__noRender = false; B.render(); B.render(); window.__noRender = true; n++;
        R.setRenderTarget(null); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, d); let m = 0, k = 0; for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2]; if (r > g + 60 && b > g + 60) m++; else if (r < 4 && g < 4 && b < 4) k++; }
        if (m || (k > 20 && !night)) { const box = [1e9, 1e9, -1, -1]; for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2]; if ((r > g + 60 && b > g + 60) || (r < 4 && g < 4 && b < 4)) { const p = i / 4, X = p % W, Y = H - 1 - (p / W | 0); box[0] = Math.min(box[0], X); box[1] = Math.min(box[1], Y); box[2] = Math.max(box[2], X); box[3] = Math.max(box[3], Y); } }
          const c = document.createElement('canvas'); c.width = W; c.height = H; const q = c.getContext('2d'), I = q.createImageData(W, H); for (let Y = 0; Y < H; Y++) I.data.set(d.subarray((H - 1 - Y) * W * 4, (H - Y) * W * 4), Y * W * 4); q.putImageData(I, 0, 0);
          bad.push({ v: [x, z, y, +yaw.toFixed(2), +pitch.toFixed(2)], hole: m, black: k, box, pic: c.toDataURL('image/png') }); } }
      return { n, bad }; };
  });
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const p of PLACES) {
    await page.evaluate(() => { window.__tm = [BabelTests.st.floor, BabelTests.st.seg]; BabelTests.st.paused = false; });
    await page.evaluate(p => { if (p.includes('|')) { document.getElementById('bMenu').click(); document.querySelector('#qtMenu [data-qside="0"]').click(); document.querySelector(`#qtMenu [data-q="${p}"]`).click(); } else BabelTests.quickBook(p, 0, null); }, p);
    await page.waitForFunction(() => (BabelTests.st.floor !== __tm[0] || BabelTests.st.seg !== __tm[1]) && BabelTests.EDGE.info && !BabelTests.EDGE.req); await page.waitForTimeout(400);
    await page.evaluate(() => { const s = BabelTests.st; window.__f0 = s.floor; window.__s0 = s.seg; window.__at = [0, 0]; });
    for (const cf of CONF) { const q = cf.startsWith('high') ? 'high' : 'low', zoom = +(cf.match(/\d+/) || [1])[0], night = cf === 'night'; let n = 0; const bad = [];
      await page.evaluate(q => LOOK.setQuality(q, true), q);
      for (const [ds, df] of cf === 'low1' ? [[0, 0], [1, 0], [-1, 1], [0, 2], [2, -1], [-2, 0], [1, 5]] : [[0, 0], [1, 1], [-1, 0]]) {
        const there = await page.evaluate(([ds, df]) => { const B = BabelTests, a = __at, step = [df - a[1], ds - a[0]]; if (B.edgeStat(step[0], step[1]) === 0) return false; if (step[0] || step[1]) { B.setPlace(B.BM.sAdd(__f0, df), B.BM.sAdd(__s0, ds), { b: { k: 'e' }, df, ds }, step); __at = [ds, df]; } B.edgeTick(); return true; }, [ds, df]); if (!there) continue;
        const v = []; for (const [z, y, c] of [[-16.75, 0.03, 9], [-15.6, 0.03, 9], [-7, 1.2, 6]]) for (let i = 0; i < c; i++) v.push([4 + 56 * rnd(), z, y, (i + rnd()) / c * 2 * Math.PI, [0.05, 0.45, -0.35, 0.9, 0.2, -0.8][i % 6] + 0.2 * rnd()]);
        const r = await page.evaluate(([v, z, nt]) => __scan(v, z, nt), [v, zoom, night]); n += r.n; for (const b of r.bad) { fs.writeFileSync(path.join(shots, `hole-${p.replace('|', '-')}-${cf}-${bad.length}.png`), Buffer.from(b.pic.split(',')[1], 'base64')); delete b.pic; bad.push(Object.assign({ at: [ds, df] }, b)); } }   // a picture of every view that fails, in test/shots
      ok(`${p}, ${cf}: no hole and no black patch in ${n} views`, n > 0 && !bad.length, bad.length ? bad.length + ' views: ' + JSON.stringify(bad.sort((a, b) => b.hole - a.hole || b.black - a.black).slice(0, 4)) : '');
      await page.evaluate(() => { const B = BabelTests, a = __at; if (a[0] || a[1]) B.setPlace(__f0, __s0, { b: { k: 'e' }, df: 0, ds: 0 }, [-a[1], -a[0]]); __at = [0, 0]; }); } }
  ok('no errors in the console', !errors.length, errors.slice(0, 3).join(' | ')); await browser.close(); console.log(fails ? fails + ' failed' : 'all pass'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAILED', e); process.exit(2); });
