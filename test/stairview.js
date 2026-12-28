// From inside the stairwell, at any height on the stairs, the simple far view shows through a doorway what the full one shows: the floors across, not our own floor's ceiling or floor.
//   tools/locked.sh node test/stairview.js [html] [folder for pictures]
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
    // side, x (along the segment, seen from that side), d: metres behind the wall, eye: height of the eye over that floor, door: the floor of the doorway looked through
    window.__look = (side, x, d, eye, door, view, real) => {
      const G = T.G, wall = G.chasm / 2 + G.walkway, z = (side ? 1 : -1) * (wall + d), H = G.floorH, ty = door * H + 1.2;
      Object.assign(T.st, { x: side ? G.segLen - x : x, z, y: eye - T.pl.eye, yaw: side ? 0 : Math.PI, pitch: Math.atan2(ty - eye, d), fly: false }); T.pl.falling = false;
      const was = F.level; F.level = view === 'mat' ? 2 : 0; const shown = () => { F.mesh.material = F[view]; W.render(); };
      shown(); W.lib.visible = !!real; if (F.rails) F.rails.visible = !!real; shown();
      const cv = document.getElementById('gl'), c = document.createElement('canvas'); c.width = 360; c.height = 644; const g = c.getContext('2d'); g.drawImage(cv, 0, 0, 360, 644);
      const url = real ? c.toDataURL('image/png') : null; W.lib.visible = true; if (F.rails) F.rails.visible = true; F.level = was;
      // the doorway on the screen: 0.6 m wide, from 0.4 to 2 m over its floor, in 6 x 10 parts
      const cam = W.camera, out = []; cam.updateMatrixWorld();
      for (let j = 0; j < 10; j++) for (let i = 0; i < 6; i++) {
        const v = new THREE.Vector3(T.st.x - 0.3 + 0.6 * (i + 0.5) / 6, door * H + 0.4 + 1.6 * (j + 0.5) / 10, (side ? 1 : -1) * wall).project(cam); if (Math.abs(v.x) > 0.98 || Math.abs(v.y) > 0.98) continue;
        const px = g.getImageData(Math.round((v.x + 1) * 180) - 2, Math.round((1 - v.y) * 322) - 2, 5, 5).data; let s = 0; for (let k = 0; k < px.length; k += 4) s += 0.3 * px[k] + 0.6 * px[k + 1] + 0.1 * px[k + 2]; out.push(s / 25);
      }
      return { out, url };
    };
  });
  const diff = async a => { const q = await p.evaluate(a => [__look(...a, 'easy').out, __look(...a, 'mat').out], a); return q[0].length < 20 ? 999 : q[0].reduce((s, v, i) => s + Math.abs(v - q[1][i]), 0) / q[0].length; };
  const worst = {};
  for (const side of [0, 1]) {
    // on the walkway, then in the stairwell from a flight below the doorway to a flight above it
    ok('side ' + side + ': from the walkway both views agree', (worst.walk = await diff([side, 0.9, -1, 1.6, 0])) < 14, +worst.walk.toFixed(1));
    const res = []; for (const [d, eye] of [[2.6, -1.4], [2.6, -0.4], [1.8, 0.4], [1.2, 1.6], [2.6, 3.0], [2.6, 4.2]]) res.push(+(await diff([side, 0.9, d, eye, 0])).toFixed(1));
    ok('side ' + side + ': from the stairs, below, level and above, the doorway shows the same in both views', Math.max(...res) < 14, res);
  }
  // the eye just past the railing: standing there all floors of our gallery are whole (no dither that stays); falling there they still fade floor by floor
  const k = await p.evaluate(() => [false, true].map(fall => { const T = BabelTests; Object.assign(T.st, { x: 20, z: -(T.G.chasm / 2 - 0.3), y: 1.15, yaw: Math.PI / 2, pitch: -0.3, fly: false }); T.pl.falling = fall; BabelWorld.render(); T.pl.falling = false; return +BabelWorld.far.U.uRealK.value.z.toFixed(2); }));
  ok('standing just past the railing: no floor is half drawn', k[0] === 0, k[0]); ok('falling there: the floors over and under still fade', k[1] > 0.1, k[1]);
  if (PICS) for (const [n, a] of [['below', [0, 0.9, 2.6, -0.4, 0]], ['level', [0, 0.9, 2.6, 1.6, 0]], ['above', [0, 0.9, 2.6, 4.2, 0]], ['side1', [1, 0.9, 2.6, -0.4, 0]]]) { const u = await p.evaluate(a => __look(...a, 'easy', true).url, a); fs.writeFileSync(path.join(PICS, n + '.png'), Buffer.from(u.split(',')[1], 'base64')); }
  ok('no errors', !errs.length, errs.slice(0, 3)); await b.close(); process.exit(bad ? 1 : 0);
})();
