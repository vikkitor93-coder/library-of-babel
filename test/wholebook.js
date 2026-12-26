// Whole book (wholebook.js): a drawing made over 4 x 3 pages shows as one picture; pan, zoom, tap a page; no stall.
//   HTML=<abs>/build/index.html tools/locked.sh node test/wholebook.js       (PICS=dir saves pictures)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const HTML = process.env.HTML || path.join(__dirname, '..', 'index.html'), PICS = process.env.PICS;
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errors = []; let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + (typeof i === 'string' ? i : JSON.stringify(i)) + ')' : '')); };
  for (const [sn, view] of [['360', { viewport: { width: 360, height: 644 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }], ['1280', { viewport: { width: 1280, height: 800 } }]]) {
    const ctx = await browser.newContext(view), page = await ctx.newPage(); page.setDefaultTimeout(120000);
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); }); page.on('pageerror', e => errors.push('pageerror ' + e.message)); await page.route('**/*', route);
    await page.addInitScript(() => { window.__noLobby = true; window.__forcePR = 0.5; });
    const E = (f, a) => page.evaluate(f, a), W = ms => page.waitForTimeout(ms), press = async s => { if (view.hasTouch) await page.locator(s).first().tap(); else await page.locator(s).first().click(); await W(250); };
    const shot = async name => { if (!PICS) return; await E(() => { document.getElementById('toast').style.visibility = 'hidden'; }); await page.screenshot({ path: `${PICS}/wholebook-${sn}-${name}.png` }); await E(() => { document.getElementById('toast').style.visibility = ''; }); };
    await page.goto('http://app.test/?dev=1&seed=7&front=books'); await page.waitForFunction(() => window.BabelFront && FP.ready); await E(() => BabelFront.frontIn()); await page.waitForFunction(() => BabelStart.done); await E(() => { BabelTests.NPC.off = true; }); await W(500); await E(() => { window.__noRender = true; });
    // the drawing: a ring and a slash on 4 x 3 pages (320 x 240 half-height letters), after its cover, as Paint a page lays them
    await E(async () => {
      window.ink = (gx, gy) => { const x = gx - 160, y = gy * 2 - 120, r = Math.hypot(x, y); return (r > 70 && r < 110) || Math.abs(x - y * 1.2) < 14 || (x < -100 && y < -60); };
      const BM = BabelTests.BM, content = new Uint8Array(BM.N), put = (at, s) => { for (let i = 0; i < s.length; i++) content[at + i] = s.charCodeAt(i) - 32; };
      put(0, 'Ring'); put(160, 'A picture in letters: 4 across, 3 down, starting on the next page.');
      for (let p = 0; p < 12; p++) for (let l = 0; l < 40; l++) for (let c = 0; c < 80; c++) if (ink((p % 4) * 80 + c, (p / 4 | 0) * 40 + l)) content[(1 + p) * 3200 + l * 80 + c] = '@'.charCodeAt(0) - 32;
      const { call, openBookAt } = BabelFront.t, q = (await call('addr', { kind: 'rand', seed: 4 })).coords; await openBookAt({ side: q.side, shelf: q.shelf, vol: q.vol, floor: BM.sNorm(q.floor), seg: BM.sNorm(q.seg) }, { content, page: 0 });
    });
    await page.waitForFunction(() => !/Looking up/.test(document.getElementById('rWhere').textContent));
    await press('#rSpread'); await press('#rLevels [data-l="2"]');
    const ready = () => page.waitForFunction(() => BabelFront.WB.r && BabelFront.WB.r.ready()), info = () => E(() => ({ on: document.getElementById('reader').classList.contains('whole'), n: document.getElementById('wbN').textContent, v: BabelFront.WB.r && Object.assign({}, BabelFront.WB.r.view), small: [...document.querySelectorAll('#rLevels button, #reader .sh-head button')].filter(b => b.getClientRects().length).filter(b => { const r = b.getBoundingClientRect(); return r.width < 43.5 || r.height < 43.5 || r.left < -0.5 || r.right > innerWidth + 0.5; }).map(b => b.id || b.textContent), h: document.getElementById('wbCanvas').clientHeight }));
    await ready(); let s = await info(); ok(sn + ' Whole book opens, Pages across = 4 from the drawing', s.on && s.n === '4' && s.h > 150 && !s.small.length, s);
    // the letters' places on the canvas, against the source
    const likeness = () => E(() => { const R = BabelFront.WB.r, v = R.view, cv = R.copy(), g = cv.getContext('2d', { willReadFrequently: true }), d = cv.width / document.getElementById('wbCanvas').clientWidth; let n = 0, same = 0, inked = 0;
      // page 2 (the drawing's first) stands at the start of a row
      const first = v.lead + 1; for (let gy = 4; gy < 120; gy += 8) for (let gx = 4; gx < 320; gx += 8) { let want = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) want += ink(gx + i, gy + j) ? 1 : 0; if (want > 0 && want < 25) continue; const x = (v.x + gx * v.k) * d, y = (v.y + ((first / 4 | 0) * 40 + gy) * 2 * v.k) * d; if (x < 0 || y < 0 || x >= cv.width || y >= cv.height) continue;
        const w = Math.max(2, Math.round(2 * v.k * d)), q = g.getImageData(Math.round(x), Math.round(y), w, 2 * w).data; let px = 0; for (let i = 0; i < q.length; i += 4) px += q[i] / (q.length / 4);   // two letters each way: letters are drawn, not shades
        n++; if (want) inked++; if ((px < 190) === (want > 0)) same++; } return { n, inked, same, col: first % 4 }; });
    let q = await likeness(); ok(sn + ' the picture shows: the render matches the drawing', q.col === 0 && q.n > 400 && q.inked > 80 && q.same / q.n > 0.97, q); await shot('whole');
    // zoom and pan
    const box = await E(() => { const r = document.getElementById('wbCanvas').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }), mx = box.x + box.w / 2, my = box.y + box.h / 4, v0 = (await info()).v;
    if (view.hasTouch) { const cdp = await ctx.newCDPSession(page), t = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
      await t('touchStart', [[mx - 30, my], [mx + 30, my]]); for (let i = 1; i <= 5; i++) await t('touchMove', [[mx - 30 - i * 24, my], [mx + 30 + i * 24, my]]); await t('touchEnd', []);
      await W(400); var v1 = (await info()).v; await t('touchStart', [[mx, my]]); for (let i = 1; i <= 5; i++) await t('touchMove', [[mx + i * 12, my + i * 8]]); await t('touchEnd', []); }
    else { await page.mouse.move(mx, my); await page.mouse.wheel(0, -800); await W(400); var v1 = (await info()).v; await page.mouse.down(); await page.mouse.move(mx + 60, my + 40, { steps: 5 }); await page.mouse.up(); }
    await W(500); const v2 = (await info()).v; ok(sn + ' pinch or wheel zooms', v1.k > v0.k * 2.5, [v0.k, v1.k]); ok(sn + ' a drag pans', v2.x - v1.x > 30 && v2.y - v1.y > 20 && v2.k === v1.k && (await info()).on, [v1, v2]); await ready(); await shot('zoomed');
    await E(() => { const w = BabelFront.WB; w.view = { x: -60 * 7, y: -100 * 7, k: 7 }; dispatchEvent(new Event('resize')); }); await W(300); await ready(); await shot('letters'); ok(sn + ' close up the letters are drawn', (await info()).v.k === 7);
    await E(() => { const w = BabelFront.WB; w.view = { x: 0, y: 0, k: 1e-3 }; dispatchEvent(new Event('resize')); }); await W(200); await E(() => { const c = document.getElementById('wbCanvas'); c.dispatchEvent(new WheelEvent('wheel', { deltaY: 9999, clientX: 100, clientY: 200, cancelable: true })); }); await W(300); await ready(); const all = await E(() => { const R = BabelFront.WB.r; return [R.shape.h * R.view.k, document.getElementById('wbCanvas').clientHeight]; }); ok(sn + ' zoomed all the way out: every page of the book at once', all[0] <= all[1] + 1 && all[0] > all[1] - 40, all); await shot('all');
    await press('#wbMore'); ok(sn + ' Pages across can be set', (await info()).n === '5'); await press('#wbLess'); await ready();
    // tap a page: it opens at Normal
    const spot = await E(() => { const R = BabelFront.WB.r, v = R.view, r = document.getElementById('wbCanvas').getBoundingClientRect(), p = 6 + v.lead; return [r.left + v.x + (p % 4 + 0.5) * 80 * v.k, r.top + v.y + ((p / 4 | 0) + 0.5) * 80 * v.k]; });
    if (view.hasTouch) await page.touchscreen.tap(...spot); else await page.mouse.click(...spot); await W(500);
    const at = await E(() => ({ on: document.getElementById('reader').classList.contains('whole'), out: document.getElementById('reader').classList.contains('out'), p: BabelTests.st.book.page })); ok(sn + ' a tap on a page opens it at Normal', !at.on && !at.out && at.p === 6, at);
    // a book of noise, twenty across: no stall
    await E(() => BabelFront.t.closeAll()); await E(async () => { const BM = BabelTests.BM, { call, openBookAt } = BabelFront.t, q = (await call('addr', { kind: 'rand', seed: 9 })).coords; await openBookAt({ side: q.side, shelf: q.shelf, vol: q.vol, floor: BM.sNorm(q.floor), seg: BM.sNorm(q.seg) }, { page: 0 }); }); await W(1500);
    await E(() => { window.__gap = 0; let t = performance.now(); window.__tick = setInterval(() => { const n = performance.now(); window.__gap = Math.max(window.__gap, n - t); t = n; }, 10); });
    await E(() => BabelFront.levelSet(2)); await ready(); await W(400); const gap = await E(() => window.__gap); ok(sn + ' a whole book of noise: no stall over 150 ms', gap < 150, Math.round(gap)); ok(sn + ' twenty across without a drawing', (await info()).n === '20'); await shot('noise');
    await E(() => { window.__gap = 0; const w = BabelFront.WB; w.view = { x: -100, y: -100, k: 6 }; dispatchEvent(new Event('resize')); }); await W(300); await ready(); const gap2 = await E(() => window.__gap); ok(sn + ' nor close up', gap2 < 150, Math.round(gap2));
    await press('#rLevels [data-l="0"]'); ok(sn + ' Normal goes back', await E(() => !document.getElementById('reader').classList.contains('out') && !document.getElementById('page').classList.contains('hidden')));
    await E(() => clearInterval(window.__tick)); await ctx.close();
  }
  ok('no errors', !errors.length, errors.slice(0, 3).join(' | ') || undefined); await browser.close(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
