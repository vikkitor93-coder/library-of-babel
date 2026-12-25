// The short check that runs with every quick run: the page loads at phone and PC size, into the lobby and into the library, one can walk,
// open a book, open the menu (the one Esc closes), and nothing is written to the console as an error.
//   HTML=<abs>/build/index.html tools/locked.sh node test/smoke.js
const { chromium } = require('./node_modules/playwright'), fs = require('fs'), path = require('path');
const HTML = process.env.HTML || path.join(__dirname, '../build/index.html'), NM = path.join(__dirname, 'node_modules');
let fails = 0; const ok = (n, c, i) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? '  (' + (typeof i === 'string' ? i : JSON.stringify(i)) + ')' : '')); };
const route = r => { const u = r.request().url(); if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' }); if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' }); if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' }); if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const [tag, view] of [['phone: ', { viewport: { width: 360, height: 644 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }], ['pc: ', { viewport: { width: 1280, height: 800 } }]]) {
    const ctx = await b.newContext(view), errs = [];
    const open = async (url, straight) => { const p = await ctx.newPage(); p.setDefaultTimeout(120000); p.on('pageerror', e => errs.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|net::/.test(m.text())) errs.push(m.text().slice(0, 250)); }); await p.route('**/*', route); await p.addInitScript(s => { window.__forcePR = 0.5; if (s) window.__noLobby = true; }, straight); await p.goto(url); return p; };
    const press = async (p, s) => { if (view.hasTouch) await p.locator(s).first().tap(); else await p.locator(s).first().click(); await p.waitForTimeout(200); };
    try {
      // the front page and the lobby
      let p = await open('http://app.test/'); await p.waitForFunction(() => window.FP && FP.ready); await p.evaluate(() => document.getElementById('fpLobby').click()); await p.waitForFunction(() => window.BabelLobby && BabelLobby.on); ok(tag + 'the first screen leads into the lobby', true);
      await p.evaluate(() => { const L = BabelLobby.LOB; L.glide = null; Object.assign(L.me, { x: 0, z: 5.75, yaw: 0, pitch: 0 }); }); await p.keyboard.down('w'); ok(tag + 'walking in the lobby', await p.waitForFunction(() => BabelLobby.LOB.me.z < 5.2, null, { timeout: 20000 }).then(() => true, () => false)); await p.keyboard.up('w'); await p.close();
      // the library
      p = await open('http://app.test/?seed=7', true); await p.waitForFunction(() => window.BabelTests && window.BabelStart && BabelStart.done && document.getElementById('loading').classList.contains('hidden')); await p.waitForTimeout(500);
      await p.evaluate(() => Object.assign(BabelTests.st, { x: 14, z: -16.7, yaw: 0, pitch: 0.02 })); const x0 = await p.evaluate(() => BabelTests.st.x); await p.evaluate(() => { BabelTests.st.yaw = -Math.PI / 2; }); await p.keyboard.down('w'); ok(tag + 'walking in the library', await p.waitForFunction(x => BabelTests.st.x > x + 0.4, x0, { timeout: 20000 }).then(() => true, () => false)); await p.keyboard.up('w');
      await p.evaluate(() => Object.assign(BabelTests.st, { x: 14, z: -16.7, yaw: 0, pitch: 0.02 })); ok(tag + 'a shelf in front: something to use', await p.waitForFunction(() => document.getElementById('cross').classList.contains('hot'), null, { timeout: 30000 }).then(() => true, () => false));
      await p.evaluate(() => { window.__noRender = true; }); await p.evaluate(() => BabelTests.openShelf({ side: 0, shelf: 3, vol: 0, floor: BabelTests.st.floor, seg: BabelTests.st.seg }, 290)); await p.waitForFunction(() => document.querySelector('#spines [data-v="290"]')); await p.evaluate(() => document.querySelector('#spines [data-v="290"]').click()); ok(tag + 'a book opens, 40 lines on its page', await p.waitForFunction(() => !document.getElementById('reader').classList.contains('hidden') && document.getElementById('pageText').textContent.split('\n').length === 40, null, { timeout: 30000 }).then(() => true, () => false));
      await press(p, '#rNext'); ok(tag + 'the next page', await p.waitForFunction(() => document.getElementById('rPage').value === '2', null, { timeout: 10000 }).then(() => true, () => false));
      await p.evaluate(() => { while (BabelTests.navStack.length) BabelTests.goBack(); }); await p.waitForTimeout(200); await p.evaluate(() => { window.__noRender = false; });
      await press(p, '#bMenu');
      ok(tag + 'the menu opens', await p.waitForFunction(() => { const m = document.getElementById('menu'); return !!m && !m.classList.contains('hidden'); }, null, { timeout: 10000 }).then(() => true, () => false));
      if (!view.hasTouch) { await p.keyboard.press('Escape'); ok(tag + 'Esc closes it', await p.waitForFunction(() => document.getElementById('menu').classList.contains('hidden'), null, { timeout: 10000 }).then(() => true, () => false)); }
      ok(tag + 'no error bar', await p.evaluate(() => document.getElementById('errbar').classList.contains('hidden'))); await p.close();
    } catch (e) { ok(tag + 'the run', false, String(e.message).split('\n')[0]); }
    ok(tag + 'no console errors', !errs.length, errs.slice(0, 3)); await ctx.close();
  }
  await b.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAILED', e); process.exit(2); });
