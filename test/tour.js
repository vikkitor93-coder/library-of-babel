// The tour from the menu: real taps on Menu and on every stop, a picture of each, and walking away from a stop.
//   tools/locked.sh node test/tour.js <html> <outdir> [dpr]
require('./menukit');
const { chromium } = require('./node_modules/playwright'); const fs = require('fs'), path = require('path');
const [HTML, OUT, DPR] = process.argv.slice(2), NM = path.join(__dirname, 'node_modules'); fs.mkdirSync(OUT, { recursive: true });
let bad = 0; const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x === undefined ? '' : ' : ' + x)); if (!c) bad++; };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 412, height: 905 }, deviceScaleFactor: +(DPR || 1), isMobile: true, hasTouch: true }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  await p.route('**/*', r => { const u = r.request().url();
    if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' });
    if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(NM + '/three/build/three.min.js'), contentType: 'text/javascript' });
    if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
    if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); });
  await p.goto('http://app.test/?seed=7'); await p.waitForFunction(() => window.BabelTests && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 90000 });
  await p.evaluate(() => { if (LOOK.setQuality) LOOK.setQuality('high', true); });
  const n = await p.evaluate(() => LOOK.tour.length); ok('the tour has stops', n >= 10, n);
  for (let i = 0; i < n; i++) {
    await p.evaluate(() => { window.__noRender = true; }); await p.tap('#bMenu', { timeout: 20000 }); await p.waitForSelector(`[data-tour="${i}"]`, { state: 'visible', timeout: 20000 });
    const btn = p.locator(`[data-tour="${i}"]`); await btn.scrollIntoViewIfNeeded(); await btn.tap(); await p.evaluate(() => { window.__noRender = false; }); await p.waitForTimeout(2600);
    const s = await p.evaluate(i => { const B = BabelTests, t = LOOK.tour[i]; return { name: t.name, fixed: !!t.at, view: !!LOOK.view, falling: !!B.pl.falling, y: +B.st.y.toFixed(2), sheets: [...document.querySelectorAll('.sheet:not(.hidden)')].map(e => e.id) }; }, i);
    await p.screenshot({ path: path.join(OUT, 'tour-' + String(i).padStart(2, '0') + '.png') });
    ok(s.name, !s.falling && !s.sheets.length && s.fixed === s.view && s.y > -0.3 && s.y < 0.6, JSON.stringify(s));
  }
  // walk away from a hanging viewpoint: back on the walkway, not falling
  await p.evaluate(() => LOOK.goTour(0)); await p.waitForTimeout(1200); await p.evaluate(() => { BabelTests.sim(40, 0, 1); }); await p.waitForTimeout(900);
  const w = await p.evaluate(() => { const B = BabelTests; return { view: !!LOOK.view, falling: !!B.pl.falling, x: +B.st.x.toFixed(2), z: +B.st.z.toFixed(2), y: +B.st.y.toFixed(2) }; });
  ok('walking leaves the viewpoint, feet on the walkway', !w.view && !w.falling && Math.abs(w.z) > 13.7, JSON.stringify(w));
  ok('no errors', !errs.length, errs.slice(0, 3).join(' | ')); console.log(bad ? 'FAILED ' + bad : 'ALL PASS'); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('TOUR FAILED', e.message); process.exit(2); });
