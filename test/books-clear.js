// Nothing may stand in front of a book: rays to the spines at both ends and the middle of every shelf, the prompt at the first and
// last book of each shelf, and First / Middle / Last book leave you looking at the glowing one.
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const HTML = process.env.HTML || path.join(__dirname, '..', 'index.html');
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
  if (u.includes('fonts.g')) return r.fulfill({ body: '', contentType: 'text/css' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = []; let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + i + ')' : '')); };
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage(); await page.route('**/*', route);
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push('pageerror ' + e.message));
  await page.goto('http://app.test/?dev=1&seed=7'); await page.waitForFunction(() => window.BabelTests && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 90000 }); await page.waitForTimeout(1500);
  const slots = [...Array(10).keys()].concat([...Array(11).keys()].map(i => 795 + i), [...Array(10).keys()].map(i => 1590 + i));
  for (const side of [0, 1]) {
    const r = await page.evaluate(async ([side, slots]) => { const B = BabelTests, s = B.st; B.NPC.off = true; B.teleport(B.BM.S(0), B.BM.S(0), side, { b: { k: 'o' }, df: 0, ds: 0 }, 800);
      const sg = side ? 1 : -1, ray = new THREE.Raycaster(), hidden = [], wrong = [], wait = () => new Promise(r => setTimeout(r, 300)); await wait(); let n = 0;
      // where you stand for a book: the same rule as after a teleport to it
      const stand = (shelf, v) => { s.x = B.slotXof(v, side); s.y = 0.03; s.yaw = side ? Math.PI : 0; const p = B.bookPoint(side, shelf, v, 0, 0), back = Math.max(0.72, Math.min(1.7, Math.abs(p.y - 1.62))); s.z = sg * (Math.abs(p.z) - 0.03 - back); s.pitch = Math.atan2(p.y - s.y - 1.62, Math.abs(s.z - p.z) + 0.04); return p; };
      for (let shelf = 0; shelf < 8; shelf++) for (const v of slots) {
        const p = stand(shelf, v), eye = new THREE.Vector3(p.x, s.y + 1.62, s.z), to = new THREE.Vector3(p.x, p.y, p.z + sg * 0.04), d = to.clone().sub(eye), len = d.length(); ray.set(eye, d.normalize()); ray.far = len - 0.004; n++;
        const h = ray.intersectObjects(BabelWorld.lib.children, false)[0]; if (h) hidden.push({ shelf, v, obj: (h.object.userData.obj || {}).id || '?', by: +(len - h.distance).toFixed(3) });
      }
      for (let shelf = 0; shelf < 8; shelf++) for (const v of [0, 1599]) { stand(shelf, v); const h = B.centerHit(); if (!(h && h.books && h.shelf === shelf && h.slot === v)) wrong.push({ shelf, v, got: h && (h.books ? [h.shelf, h.slot] : h.o && h.o.id) }); }
      return { n, hidden, wrong }; }, [side, slots]);
    const per = {}; r.hidden.forEach(h => (per[h.shelf] = per[h.shelf] || []).push(h.v));
    ok((side ? 'right' : 'left') + ' gallery: no object before any of ' + r.n + ' spines', !r.hidden.length, r.hidden.length ? r.hidden.length + ' hidden; ' + JSON.stringify(r.hidden.slice(0, 14)) : undefined);
    ok((side ? 'right' : 'left') + ' gallery: the prompt names the first and last book of every shelf', !r.wrong.length, r.wrong.length ? r.wrong.length + ' wrong ' + JSON.stringify(r.wrong.slice(0, 3)) : undefined);
    for (const kind of ['first', 'mid', 'last']) {
      await page.evaluate(([k, sd]) => BabelTests.quickBook(k, sd, null), [kind, side]); await page.waitForTimeout(2500);
      const q = await page.evaluate(() => { const B = BabelTests, g = B.glow.find, h = B.centerHit(); return { g: [g.side, g.shelf, g.vol], h: h && (h.books ? [h.cell.side, h.shelf, h.slot] : (h.o || {}).id) }; });
      ok('after ' + kind + ' book (menu side ' + side + ') the dot is on the glowing book', JSON.stringify(q.g) === JSON.stringify(q.h), JSON.stringify(q));
      if (kind === 'first' && side) break;
    }
  }
  ok('no errors', !errors.length, errors[0]); await browser.close(); process.exit(fails ? 1 : 0);
})();
