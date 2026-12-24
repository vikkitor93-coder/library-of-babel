// The same view before and after the library moves its anchor (a step into the next segment or floor, a fall that catches up): the camera stands
// exactly where it stood, so every pixel that changes is a pop. Also: the view drawn twice in a row (something that comes a picture late).
//   tools/locked.sh node tools/lodseam.js <html> <outdir> [--far easy|full] [--only name,name] [--set js] [--toggle 'js before|||js after']  (toggle: the same view with something switched, e.g. the flat railings off)
// Prints, per case and per time of day: changed pixels (over 12 grey levels) and the worst 12 px block (mean grey levels). Writes <outdir>/<case>-<day|night>.png: before | after | difference x4
const { chromium } = require('../test/node_modules/playwright'); const fs = require('fs'), path = require('path');
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; };
const HTML = A[0], OUT = A[1], FAR = opt('far', 'full'), ONLY = opt('only', ''), SET = opt('set', ''), W = +opt('w', 360), H = +opt('h', 644), JSONOUT = A.includes('--json');
const NM = path.join(__dirname, '../test/node_modules');
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
const PI = Math.PI;
// pose in the anchor frame before the step (x past the segment's end, or y past the floor's top: the next game step moves the anchor), kind: seg | floor | fall
const CASES = [
  ['seg-along', 'seg', { x: 64.3, z: -16.6, y: 0.03, yaw: -PI / 2 - 0.3, pitch: 0.02 }],
  ['seg-back', 'seg', { x: 64.3, z: -16.6, y: 0.03, yaw: PI / 2 + 0.3, pitch: 0.02 }],
  ['seg-across', 'seg', { x: 64.3, z: -15.8, y: 0.03, yaw: PI - 0.5, pitch: 0.1 }],
  ['floor-across', 'floor', { x: 20, z: -15.8, y: 3.95, yaw: PI - 0.3, pitch: 0.1 }],
  ['floor-up', 'floor', { x: 20, z: -12, y: 3.95, yaw: PI - 0.3, pitch: 0.9 }],
  ['floor-down', 'floor', { x: 20, z: -12, y: 3.95, yaw: PI - 0.3, pitch: -0.9 }],
  ['fall-across', 'fall', { x: 20, z: -12.5, y: 1.0, yaw: PI - 0.35, pitch: -0.4 }],
  ['fall-up', 'fall', { x: 20, z: -12.5, y: 1.0, yaw: PI - 0.35, pitch: 0.7 }],
  ['fall-own', 'fall', { x: 20, z: -12.5, y: 1.0, yaw: 0.35, pitch: -0.3 }],
  ['floor-own', 'floor', { x: 20, z: -12.5, y: 3.95, yaw: 0.35, pitch: -0.3 }],   // falling or flying beside your own gallery: the real floors around you move on by one
  ['floor-ownup', 'floor', { x: 20, z: -13.5, y: 3.95, yaw: 0.35, pitch: 0.45 }],
  ['out-own', 'zstep', { x: 20, z: -8.7505, z1: -8.7495, y: 0.5, yaw: 0.4, pitch: -0.2 }],   // over the chasm: the real cells give way to the far pass
  ['out-along', 'zstep', { x: 20, z: -8.7505, z1: -8.7495, y: 0.5, yaw: -PI / 2 - 0.4, pitch: 0.0 }],
];
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); await page.route('**/*', route);
  if (FAR === 'full') await page.addInitScript(() => { window.__farMax = 1e9; window.__farView = true; });
  await page.goto('http://app.test/?seed=7&dev=1'); await page.waitForFunction(() => window.BabelTests && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 200000 });
  await page.waitForFunction(f => !window.BabelStart || BabelStart.done && (f !== 'full' || BabelWorld.far.full), FAR, { timeout: 200000 }).catch(() => console.log('the full far view did not come'));
  await page.evaluate(() => { window.__noRender = true; LOOK.setQuality('Medium', true);
    window.__grab = () => { const src = BabelWorld.renderer.domElement, c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const g = c.getContext('2d'); g.drawImage(src, 0, 0); return { c, d: g.getImageData(0, 0, c.width, c.height).data }; };
    window.__draw = () => { window.__noRender = false; BabelTests.render(); window.__noRender = true; return __grab(); };
    window.__cmp = (a, b) => { const w = a.c.width, h = a.c.height, B = 12, nb = Math.floor(w / B) * Math.floor(h / B), blk = new Float32Array(nb); let n = 0; const L = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, v = Math.abs(L(a.d, i) - L(b.d, i)); if (v > 12) n++; const bx = Math.floor(x / B), by = Math.floor(y / B); if (bx < Math.floor(w / B) && by < Math.floor(h / B)) blk[by * Math.floor(w / B) + bx] += v / (B * B); }
      let worst = 0, at = 0; for (let i = 0; i < nb; i++) if (blk[i] > worst) { worst = blk[i]; at = i; } return { share: n / (w * h), worst, x: (at % Math.floor(w / B)) * B, y: Math.floor(at / Math.floor(w / B)) * B }; };
    window.__sheet = (a, b) => { const w = a.c.width, h = a.c.height, c = document.createElement('canvas'); c.width = w * 3 + 8; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, c.width, h); g.drawImage(a.c, 0, 0); g.drawImage(b.c, w + 4, 0); const im = g.createImageData(w, h);
      for (let i = 0; i < a.d.length; i += 4) { const v = Math.min(255, 4 * (Math.abs(a.d[i] - b.d[i]) + Math.abs(a.d[i + 1] - b.d[i + 1]) + Math.abs(a.d[i + 2] - b.d[i + 2])) / 3); im.data[i] = v; im.data[i + 1] = v * 0.3; im.data[i + 2] = 0; im.data[i + 3] = 255; } g.putImageData(im, 2 * w + 8, 0); return c.toDataURL('image/png'); }; });
  const TOG = opt('toggle', ''); if (TOG) { await page.evaluate(t => { window.__toggle = t.split('|||'); }, TOG); CASES.forEach(c => { c[1] = 'toggle'; c[2] = Object.assign({}, c[2], { x: c[2].x > 60 ? c[2].x - 40 : c[2].x, y: c[2].y > 3 ? 0.03 : c[2].y }); }); }
  const res = [];
  for (const [name, kind, pose] of CASES) for (const time of [600, 1410]) {
    if (ONLY && !ONLY.split(',').includes(name)) continue;
    await page.evaluate(() => { const B = BabelTests; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); }); await page.waitForTimeout(600);
    const r = await page.evaluate(([kind, s, time, set]) => {
      const B = BabelTests, st = B.st, L = B.G.segLen, H = B.G.floorH; Object.assign(st, { paused: true, time, yaw: s.yaw, pitch: s.pitch, fly: kind !== 'fall' }); if (set) (0, eval)(set);
      if (kind === 'fall') { // falling at full speed until the anchor has fallen behind by a floor, then the same picture before and after it catches up
        Object.assign(st, { x: s.x, z: s.z, y: s.y }); B.pl.vy = -40; B.pl.falling = true; let n = 0; while (!(B.fallQ.shift <= -1) && n++ < 200) { B.pl.vy = -40; B.sim(1); }
        st.yaw = s.yaw; st.pitch = s.pitch; LOOK.snapTime(); __draw(); __draw(); const a = __draw(); const y = st.y, x = st.x, z = st.z, sh = B.fallQ.shift; B.fallQ.t = 9; B.pl.vy = -7.5; B.sim(1); const moved = B.fallQ.shift; Object.assign(st, { x, y, z });
        const b = __draw(), c = __draw(); return { step: __cmp(a, b), late: __cmp(b, c), sheet: __sheet(a, b), info: 'shift ' + sh + ' -> ' + moved };
      }
      if (kind === 'zstep') { Object.assign(st, { x: s.x, z: s.z, y: s.y, fly: true }); B.pl.vy = 0; B.pl.falling = false; LOOK.snapTime(); B.edgeTick(); __draw(); __draw(); const a = __draw(); st.z = s.z1; const b = __draw(), c = __draw(); return { step: __cmp(a, b), late: __cmp(b, c), sheet: __sheet(a, b), info: 'moved 1 mm' }; }
      if (kind === 'toggle') { Object.assign(st, { x: s.x, z: s.z, y: s.y }); B.pl.vy = 0; B.pl.falling = false; LOOK.snapTime(); B.edgeTick(); __draw(); __draw(); const a = __draw(); (0, eval)(window.__toggle[0]); __draw(); const b = __draw(); (0, eval)(window.__toggle[1]); __draw(); return { step: __cmp(a, b), late: __cmp(a, a), sheet: __sheet(a, b), info: 'toggled' }; }
      Object.assign(st, { x: s.x, z: s.z, y: s.y }); B.pl.vy = 0; B.pl.falling = false; LOOK.snapTime(); B.edgeTick(); __draw(); __draw(); const a = __draw();
      B.sim(1); const moved = kind === 'seg' ? Math.abs(st.x - (s.x - L)) < 1e-6 : Math.abs(st.y - (s.y - H)) < 1e-6; st.yaw = s.yaw; st.pitch = s.pitch;
      const b = __draw(), c = __draw(); return { step: __cmp(a, b), late: __cmp(b, c), sheet: __sheet(a, b), info: moved ? 'anchor moved' : 'ANCHOR DID NOT MOVE ' + st.x + ',' + st.y };
    }, [kind, pose, time, SET]);
    const day = time > 1000 ? 'night' : 'day', f = path.join(OUT, name + '-' + day + '.png'); fs.writeFileSync(f, Buffer.from(r.sheet.split(',')[1], 'base64'));
    const row = { name, day, share: +(r.step.share * 100).toFixed(2), worst: +r.step.worst.toFixed(1), at: [r.step.x, r.step.y], late: +(r.late.share * 100).toFixed(2), lateWorst: +r.late.worst.toFixed(1), info: r.info }; res.push(row);
    if (!JSONOUT) console.log(`${(name + ' ' + day).padEnd(20)} step: ${String(row.share).padStart(6)}% px changed, worst block ${String(row.worst).padStart(5)} at ${row.at}   a picture later: ${row.late}% / ${row.lateWorst}   ${r.info}`);
  }
  if (JSONOUT) console.log(JSON.stringify(res));
  console.log('errors', errors.length); errors.slice(0, 5).forEach(e => console.log(e)); await browser.close();
})().catch(e => { console.error('LODSEAM FAILED', e); process.exit(2); });
