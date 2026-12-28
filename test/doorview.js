// Looked at from across the chasm, a doorway shows what is behind it, in the simple far view and in the full one: the stairs in the left one, the beds in the right one, not a flat fill.
//   tools/locked.sh node test/doorview.js [html]
const { chromium } = require('./node_modules/playwright'), fs = require('fs'), path = require('path');
const HTML = process.argv[2] && /html$/.test(process.argv[2]) ? process.argv[2] : process.env.HTML || path.join(__dirname, '../build/index.html'), NM = path.join(__dirname, 'node_modules'), PICS = process.argv[3];
let bad = 0; const ok = (n, c, i) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (i != null ? '  ' + JSON.stringify(i) : '')); if (!c) bad++; };
const route = r => { const u = r.request().url(); if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' }); if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' }); if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errs = [];
  const p = await (await b.newContext({ viewport: { width: 360, height: 644 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })).newPage(); p.on('pageerror', e => errs.push(e.message)); await p.route('**/*', route);
  await p.addInitScript(() => { const own = window.requestAnimationFrame.bind(window); window.__hold = false; window.requestAnimationFrame = f => window.__hold ? 0 : own(f); });
  await p.goto('http://app.test/?seed=7&dev=1'); await p.waitForFunction(() => window.BabelWorld && window.BabelWorld.far && window.BabelTests && (!window.BabelStart || BabelStart.done) && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 200000 }); await p.waitForTimeout(500);
  await p.evaluate(() => {
    window.__hold = true; const W = BabelWorld, T = BabelTests, F = W.far; W.lod.fadeMs = 0;
    // from our gallery (side 0) at the doorway i of the other side, from dx metres along and some floors up: the spread of the grey in it, seen by the far pass alone
    window.__door = (i, dx, view, time) => {
      const G = T.G, R = G.chasm / 2, wall = R + G.walkway, o = F.U.uOpen.value[i], x = G.segLen - (o.x + o.y) / 2, up = 2 * G.floorH, z = -(R + 1.5), d = wall - z;
      Object.assign(T.st, { x: x + dx, z, y: up, yaw: Math.PI - Math.atan(dx / d), pitch: -Math.atan((up + 0.2) / Math.hypot(d, dx)), fly: false }); T.pl.falling = false; T.st.time = time; W.camera.zoom = 8; W.camera.updateProjectionMatrix();
      const was = F.level; F.level = view === 'mat' ? 2 : 0; const shown = () => { F.mesh.material = F[view]; W.render(); }; shown(); W.lib.visible = false; if (F.rails) F.rails.visible = false; shown();
      const c = document.createElement('canvas'); c.width = 360; c.height = 644; const g = c.getContext('2d'); g.drawImage(document.getElementById('gl'), 0, 0, 360, 644); W.lib.visible = true; if (F.rails) F.rails.visible = true; F.level = was;
      const v = []; for (let a = 0; a < 12; a++) for (let b = 0; b < 12; b++) { const q = new THREE.Vector3(x - 0.45 + 0.9 * (a + 0.5) / 12, 0.9 + 1.1 * (b + 0.5) / 12, wall).project(W.camera), px = g.getImageData(Math.round((q.x + 1) * 180), Math.round((1 - q.y) * 322), 1, 1).data; v.push(0.3 * px[0] + 0.6 * px[1] + 0.1 * px[2]); }
      const m = v.reduce((s, n) => s + n, 0) / v.length; return { mean: m, spread: Math.sqrt(v.reduce((s, n) => s + (n - m) * (n - m), 0) / v.length) };
    };
  });
  const deep = await p.evaluate(() => [0, 1].map(i => +BabelWorld.far.U.uRoom.value[i].z.toFixed(2)));
  ok('the stairwell and the room are as deep as they are', deep[0] > 4 && deep[1] > 8, deep);
  for (const [name, i, dx] of [['stairs', 0, -7], ['beds', 1, 7]]) for (const time of [600, 1350]) {
    const q = {}; for (const view of ['easy', 'mat']) q[view] = await p.evaluate(a => __door(...a), [i, dx, view, time]);
    ok(name + (time > 1000 ? ' at night' : ' by day') + ': not a flat fill, and alike in both views', q.easy.spread > 9 && q.mat.spread > 9 && Math.abs(q.easy.mean - q.mat.mean) < 12, [q.easy, q.mat].map(v => [+v.mean.toFixed(1), +v.spread.toFixed(1)]));
  }
  ok('no errors', !errs.length, errs.slice(0, 3)); await b.close(); process.exit(bad ? 1 : 0);
})();
