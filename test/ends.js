// The ends of the library in every far view: past the bottom, the top and the end walls nothing of the galleries is drawn, only the plain bottom, top or wall.
// And on the map, Teleport here goes at once, also to a place past the end (it lands at the edge). Both once failed.
//   tools/locked.sh node test/ends.js [html]
const { chromium } = require('./node_modules/playwright'), fs = require('fs'), path = require('path'); const HTML = process.argv[2] || path.join(__dirname, '../build/index.html'), NM = path.join(__dirname, 'node_modules');
let bad = 0; const ok = (n, c, i) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (i != null ? '  ' + i : '')); if (!c) bad++; };
const route = r => { const u = r.request().url(); if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' }); if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' }); if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
const PI = Math.PI;
// [name, row, col, x, z, y, yaw, pitch, crop (x0, y0, x1, y1 as parts of the picture)]: from the middle of the chasm, so only the far view is drawn
const VIEWS = [['the bottom', 'bottom', 'mid', 20, 0, 2.0, PI, -1.25, [0.1, 0.1, 0.9, 0.9]], ['the top', 'top', 'mid', 20, 0, 1.5, PI, 1.25, [0.1, 0.1, 0.9, 0.9]],
  ['an end wall', 'mid', 'high', 58, 0, 1.5, -PI / 2, 0, [0.38, 0.3, 0.62, 0.7]], ['a corner, bottom and end', 'bottom', 'high', 56, 0, 2.0, -PI / 2, -0.75, [0.3, 0.45, 0.7, 0.9]]];
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errs = [];
  for (const [mode, init] of [['simple far view', null], ['full far view', () => { window.__farView = true; window.__farMax = 1e9; }], ['Safe', () => { localStorage.setItem('babel.look2.quality', '"Safe"'); }]]) {
    const p = await (await b.newContext({ viewport: { width: 360, height: 644 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })).newPage(); p.on('pageerror', e => errs.push(e.message)); await p.route('**/*', route); if (init) await p.addInitScript(init);
    await p.goto('http://app.test/?seed=7&dev=1'); await p.waitForFunction(() => window.BabelTests && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 200000 });
    await p.waitForFunction(f => !window.BabelStart || BabelStart.done && (!f || BabelWorld.far.full), mode === 'full far view', { timeout: 200000 }).catch(() => {}); await p.evaluate(() => { window.__noRender = true; });
    for (const [name, row, col, x, z, y, yaw, pitch, cr] of VIEWS) for (const time of [600, 1410]) {
      await p.evaluate(([row, col]) => BabelTests.quickGo(row, col, 0), [row, col]); await p.waitForTimeout(800);
      const r = await p.evaluate(([x, z, y, yaw, pitch, time, cr, q]) => {
        const B = BabelTests, s = B.st; if (!LOOK.safe.on) LOOK.setQuality('Low', true); Object.assign(s, { paused: true, fly: true, time, x, z, y, yaw, pitch }); if (B.pl) { B.pl.falling = false; B.pl.vy = 0; } LOOK.snapTime(); B.NPC.off = true;
        window.__noRender = false; B.edgeTick(); for (let i = 0; i < 3; i++) B.render(); window.__noRender = true;
        const src = BabelWorld.renderer.domElement, c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const g = c.getContext('2d'); g.drawImage(src, 0, 0);
        const x0 = Math.round(cr[0] * c.width), y0 = Math.round(cr[1] * c.height), d = g.getImageData(x0, y0, Math.round((cr[2] - cr[0]) * c.width), Math.round((cr[3] - cr[1]) * c.height)).data, L = [];
        for (let i = 0; i < d.length; i += 4) L.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]); const so = L.slice().sort((a, b) => a - b), med = so[so.length >> 1]; let dark = 0; for (const v of L) if (v < 0.55 * med) dark++;
        if (window.__keep) window.__pics = (window.__pics || []).concat([c.toDataURL('image/png')]);
        return { dark: dark / L.length, med: Math.round(med), far: BabelWorld.far.level, safe: LOOK.safe.on, easy: BabelWorld.far.mesh.material === BabelWorld.far.easy };
      }, [x, z, y, yaw, pitch, time, cr]);
      ok(`${mode}, ${name}, ${time > 1000 ? 'night' : 'day'}: plain, no galleries past it`, r.dark < 0.02 && r.med > 6, `${(r.dark * 100).toFixed(1)}% dark pixels, middle brightness ${r.med}, far step ${r.far}${r.safe ? ', Safe' : ''}`);
    }
    if (mode === 'simple far view') { // the map: a pick past the bottom right corner of the whole library, then Teleport here
      await p.evaluate(() => { window.__noRender = false; BabelTests.teleport(BabelTests.BM.S(0), BabelTests.BM.S(0), 0, null, null); document.getElementById('bMap').click(); }); await p.waitForFunction(() => BabelTests.mp.bounds, null, { timeout: 30000 }).catch(() => {}); await p.evaluate(() => { document.getElementById('m2d').click(); document.getElementById('mAll').click(); }); await p.waitForFunction(() => BabelTests.mp.olDrawn && BabelTests.mp.olDrawn.length, null, { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(500);
      const box = await (await p.$('#mapC')).boundingBox(), R = await p.evaluate(() => BabelTests.mp.olDrawn), bb = R.reduce((a, r) => ({ x1: Math.max(a.x1, r[1]), y1: Math.max(a.y1, r[3]) }), { x1: -9e9, y1: -9e9 });
      // just below the bottom edge, near the right (the very corner lies under the zoom buttons on a phone)
      const cdp = await p.context().newCDPSession(p), tx = box.x + box.width / 2 + bb.x1 - 30, ty = box.y + box.height / 2 + bb.y1 + 18; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: tx, y: ty }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForFunction(() => !!BabelTests.mp.sel, null, { timeout: 10000 }).catch(() => {}); const info = await p.evaluate(() => document.getElementById('mapInfo').textContent);
      const t0 = await p.evaluate(() => [String(BabelTests.st.floor.d && BabelTests.st.floor.d.length), BabelTests.st.seg]); await p.evaluate(() => { document.getElementById('toast').textContent = ''; document.getElementById('mGoHere').click(); });
      const went = await p.waitForFunction(() => !document.querySelector('.sheet:not(.hidden)') && BabelTests.EDGE.info && !BabelTests.EDGE.req && !BabelTests.BM.isSmall(BabelTests.st.floor), null, { timeout: 30000 }).then(() => true, () => false);
      const w = await p.evaluate(() => ({ sheets: [...document.querySelectorAll('.sheet:not(.hidden)')].map(s => s.id), toast: document.getElementById('toast').textContent, neg: BabelTests.st.floor.neg, segNeg: BabelTests.st.seg.neg }));
      ok('map: Teleport here on a place past the end goes at once, to the edge, with a short note' + ' [' + info + ']', went && /past the end/.test(info) && !w.sheets.length && w.neg && !w.segNeg && /Past the end: you are at the edge/.test(w.toast) && w.toast.length < 60, JSON.stringify(w));
    }
    await p.close();
  }
  ok('no errors', !errs.length, errs.slice(0, 3).join(' / ')); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('FAILED', e); process.exit(2); });
