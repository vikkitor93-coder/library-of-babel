// Paint a page: a circle drawn by touch turns into fitting symbols, the finder has a book with exactly that page, the draft stays; with a mouse, too.
//   HTML=<abs>/build/index.html tools/locked.sh node test/paint.js
require('./menukit');
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), HTML = process.env.HTML || path.join(ROOT, 'index.html'), PICS = process.env.PICS || '';
const outside = [], route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); outside.push(u); return r.abort(); };
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + (typeof i === 'string' ? i : JSON.stringify(i)) + ')' : '')); };
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const phone of [true, false]) {
    const tag = phone ? 'phone ' : 'mouse ', errors = [];
    const ctx = await browser.newContext(phone ? { viewport: { width: 360, height: 644 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, acceptDownloads: true } : { viewport: { width: 1280, height: 800 }, acceptDownloads: true }), page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); }); page.on('pageerror', e => errors.push('pageerror ' + e.message)); await page.route('**/*', route); await page.addInitScript(() => { window.__forcePR = 0.5; window.__noRender = true; });
    const E = (f, a) => page.evaluate(f, a), W = ms => page.waitForTimeout(ms), cdp = await ctx.newCDPSession(page);
    const load = async () => { await page.goto('http://app.test/?seed=7&dev=1'); await page.waitForFunction(() => window.BabelPaint && window.BabelTests && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 90000 }); await W(500); };
    const paint = async () => { await E(() => BabelPaint.open()); await page.waitForFunction(() => BabelPaint.ready, null, { timeout: 30000 }); await W(200); };
    const shot = async n => { if (PICS) await page.screenshot({ path: PICS + '/paint-' + n + '.png' }); };
    // a place of the drawing (in its dots) -> on the screen
    const at = pts => E(p => { const r = document.querySelector('#ptBox .ptv').getBoundingClientRect(), v = BabelPaint.view; return p.map(([x, y]) => [r.left + v.x + x * v.k, r.top + v.y + y * v.k]); }, pts);
    const draw = async pts => { const q = await at(pts);
      if (!phone) { await page.mouse.move(q[0][0], q[0][1]); await page.mouse.down(); for (const p of q.slice(1)) await page.mouse.move(p[0], p[1]); await page.mouse.up(); }
      else { const t = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] }); await t('touchStart', q[0]); for (const p of q.slice(1)) await t('touchMove', p); await t('touchEnd'); }
      await W(250); };
    const circle = (cx, cy, r, n = 60) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * 2 * Math.PI - Math.PI / 2; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
    const rows = () => E(() => BabelPaint.rows().split('\n'));
    await load();
    let r = await E(() => { document.getElementById('bFind').click(); const b = document.getElementById('fPaint').getBoundingClientRect(); BabelTests.goBack(); document.getElementById('bMenu').click(); BabelMenu.see('#mPaint'); const m = document.getElementById('mPaint').getBoundingClientRect(); document.getElementById('mPaint').click(); return { find: Math.round(b.height), menu: Math.round(m.height) }; });
    await page.waitForFunction(() => BabelPaint.ready); ok(tag + 'buttons in Find and in the menu, 44 px or more', r.find >= 44 && r.menu >= 44, r); ok(tag + 'the menu button opens it', await E(() => !document.getElementById('paint').classList.contains('hidden')));
    r = await E(() => { const bad = []; for (const id of ['paint']) for (const b of document.getElementById(id).querySelectorAll('button,input,select')) { const q = b.getBoundingClientRect(); if (!q.width || b.type === 'file') continue; if (q.width < 44 || q.height < 44 || q.right > innerWidth + 0.5 || q.bottom > innerHeight + 0.5 || parseFloat(getComputedStyle(b).fontSize) < 8) bad.push([b.id || b.textContent, Math.round(q.width), Math.round(q.height), Math.round(q.right), Math.round(q.bottom)]); } const c = document.querySelector('#ptBox .ptv').getBoundingClientRect(); return { bad, page: [Math.round(c.width), Math.round(c.height)] }; });
    ok(tag + 'every control is on the screen and big enough', !r.bad.length, r);
    await draw(circle(320, 320, 220, 90));
    let g = await rows(); const cells = []; g.forEach((l, y) => [...l].forEach((ch, x) => { if (ch !== ' ') cells.push({ x, y, ch }); }));
    const pick = f => cells.filter(f).map(c => c.ch).join(''), share = (s, set) => s.length ? [...s].filter(c => set.includes(c)).length / s.length : 0;
    const left = pick(c => c.x < 18 && c.y > 13 && c.y < 26), right = pick(c => c.x > 62 && c.y > 13 && c.y < 26), top = pick(c => c.y < 8 && c.x > 30 && c.x < 50), bottom = pick(c => c.y > 31 && c.x > 30 && c.x < 50);
    ok(tag + 'circle: the left side is ( | /', left.length >= 8 && share(left, '(|/\\{[') >= 0.75, left); ok(tag + 'circle: the right side is ) | \\', right.length >= 8 && share(right, ')|\\/}]') >= 0.75, right);
    ok(tag + 'circle: flat at the top', top.length >= 8 && share(top, '_-=~"\'^`.,') >= 0.85, top); ok(tag + 'circle: flat at the bottom', bottom.length >= 8 && share(bottom, '_-=~"\'^`.,') >= 0.85, bottom);
    await shot((phone ? 'phone' : 'mouse') + '-circle');
    // undo, redo
    const before = (await rows()).join(''); await draw([[100, 100], [540, 540]]); const two = (await rows()).join(''); await page.click('#ptUndo'); await W(100); const un = (await rows()).join(''); await page.click('#ptRedo'); await W(100);
    ok(tag + 'undo takes the last stroke away, redo brings it back', two !== before && un === before && (await rows()).join('') === two);
    await page.click('#ptUndo'); await W(400);
    // the draft stays
    await E(() => BabelPaint.saved()); await W(300); await load(); await paint(); ok(tag + 'the drawing is still there after a reload', (await rows()).join('') === before);
    if (phone) { // two fingers zoom and move, and leave no mark
      const t = (type, ps) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: ps.map((p, id) => ({ x: p[0], y: p[1], id })) }), k0 = await E(() => BabelPaint.view.k);
      await t('touchStart', [[150, 350]]); await t('touchStart', [[150, 350], [210, 350]]); for (let i = 1; i <= 8; i++) await t('touchMove', [[150 - i * 10, 350], [210 + i * 10, 350]]); await t('touchEnd', []); await W(300);
      const k1 = await E(() => BabelPaint.view.k); ok(tag + 'two fingers zoom and leave no mark', k1 > k0 * 2 && (await rows()).join('') === before, [k0, k1]); await shot('phone-zoom'); await page.click('#ptFit'); await W(200);
    } else { const k0 = await E(() => BabelPaint.view.k); await page.mouse.move(640, 420); await page.mouse.wheel(0, -600); await W(200); ok(tag + 'the wheel zooms', await E(() => BabelPaint.view.k) > k0 * 1.5); await page.click('#ptFit'); await W(100); }
    // the other tools
    await page.click('#ptClear'); await page.click('[data-t="shade"]'); await draw([[100, 200], [500, 200]]); const once = (await rows())[12][40]; await draw([[100, 200], [500, 200]]); await draw([[100, 200], [500, 200]]); const thrice = (await rows())[12][40], ramp = await E(() => BabelPaint.ramp); ok(tag + 'shading gets darker with each pass', ramp.indexOf(once) > 0 && ramp.indexOf(thrice) > ramp.indexOf(once) + 1, [once, thrice]);
    await page.click('#ptClear'); await page.click('[data-t="sym"]'); await page.click('#ptSyms [data-c="79"]'); await draw([[100, 328], [200, 328]]); ok(tag + 'a chosen symbol as a brush', /^ *O{10,} *$/.test((await rows())[20]), (await rows())[20].trim());
    await page.click('[data-t="erase"]'); await page.click('#ptSize'); await draw([[90, 328], [215, 328]]); ok(tag + 'the eraser', !(await rows()).join('').trim()); await page.click('#ptSize'); await page.click('#ptSize');
    await page.click('[data-t="type"]'); await W(100); { const q = await at([[84, 88]]); if (phone) await page.touchscreen.tap(q[0][0], q[0][1]); else await page.mouse.click(q[0][0], q[0][1]); } await W(150); await page.keyboard.type('Hi <there>'); await W(150);
    ok(tag + 'typing at a place', (await rows())[5].indexOf('Hi <there>') === 10, (await rows())[5]);
    await page.click('[data-t="line"]');
    // the sample, then find
    await page.click('#ptSample'); await W(400); await shot((phone ? 'phone' : 'desktop') + '-sample'); const want = (await rows()).join('');
    ok(tag + 'the sample has 3200 characters from the 95', want.length === 3200 && /^[ -~]*$/.test(want));
    await page.fill('#ptPage', '7'); await page.dispatchEvent('#ptPage', 'change'); let t0 = Date.now(); await page.click('#ptGo'); await page.waitForSelector('#ptOpen', { state: 'visible', timeout: 60000 }); const findMs = Date.now() - t0;
    r = await E(async () => { const f = BabelPaint.found, B = BabelTests, plain = s => ({ neg: s.neg, d: s.d }), q = await B.call('open', { c: { side: f.c.side, shelf: f.c.shelf, vol: f.c.vol, floor: plain(f.c.floor), seg: plain(f.c.seg) } }); return { there: B.BM.textOf(q.content, 6 * 3200, 7 * 3200), noise: B.BM.textOf(q.content, 0, 80), says: document.getElementById('ptOut').textContent }; });
    ok(tag + 'found: the book at that place has exactly this page as page 7', r.there === want, { findMs }); ok(tag + 'the other pages are noise, and it says this is one of countless books', r.noise.trim().length > 40 && /Countless books/.test(r.says) && /one of them/.test(r.says));
    await shot((phone ? 'phone' : 'desktop') + '-found');
    await page.click('#ptOpen'); await page.waitForFunction(() => !document.getElementById('reader').classList.contains('hidden')); await W(400);
    r = await E(() => ({ dom: document.getElementById('pageText').textContent.replace(/\n/g, ''), page: document.getElementById('rPage').value, mark: !!document.querySelector('#pageText mark') }));
    ok(tag + 'the reader opens at page 7 and shows all 3200 characters', r.page === '7' && r.dom === want && !r.mark, { page: r.page, n: r.dom.length }); await shot((phone ? 'phone' : 'desktop') + '-reader');
    await E(() => history.back()); await W(300); ok(tag + 'Back returns to the book found', await E(() => !document.getElementById('paintOut').classList.contains('hidden'))); await E(() => history.back()); await W(300); ok(tag + 'and then to the drawing', await E(() => !document.getElementById('paint').classList.contains('hidden')) && (await rows()).join('') === want);
    await page.click('#ptGo'); await page.waitForSelector('#ptWalk', { state: 'visible', timeout: 60000 });
    await page.click('#ptCopy'); await W(300); await E(() => { const c = document.getElementById('copySheet'); if (!c.classList.contains('hidden')) BabelTests.goBack(); });
    const dl = page.waitForEvent('download', { timeout: 20000 }).catch(() => null); await page.click('#ptPng'); const d = await dl; ok(tag + 'Save as picture gives a PNG', !!d && /\.png$/.test(d.suggestedFilename())); if (d && PICS && phone) await d.saveAs(PICS + '/paint-saved.png');
    await page.click('#ptWalk'); await W(500); r = await E(() => { const g = BabelTests.glow.find, f = BabelPaint.found.c, st = BabelTests.st; return { sheet: !!document.querySelector('.sheet:not(.hidden)'), glow: !!g && g.vol === f.vol && g.shelf === f.shelf, here: BabelTests.BM.sEq(st.floor, f.floor) && BabelTests.BM.sEq(st.seg, f.seg) }; }); ok(tag + 'Walk to it: in front of the book, which glows', !r.sheet && r.glow && r.here, r);
    // blank around it
    await paint(); await page.selectOption('#ptRest', 'blank'); await page.click('#ptGo'); await page.waitForSelector('#ptOpen', { state: 'visible', timeout: 60000 }); r = await E(() => { const c = BabelPaint.found.content; let n = 0; for (let i = 0; i < c.length; i++) if (c[i] && (i < 6 * 3200 || i >= 7 * 3200)) n++; return n; }); ok(tag + 'or all other pages blank', r === 0, r);
    r = await E(() => { const s = BabelPaint.stats, f = a => { const q = [...a].sort((x, y) => x - y); return q.length ? { n: q.length, median: +q[q.length >> 1].toFixed(2), p95: +q[q.length * 0.95 | 0].toFixed(2), max: +q[q.length - 1].toFixed(2) } : null; }; return { move: f(s.move) }; });
    // time per move event, the processor four times slower
    await E(() => { BabelTests.goBack(); BabelPaint.stats.move.length = 0; }); await page.click('#ptClear'); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await draw(circle(320, 320, 250, 90)); await page.click('#ptSize'); await draw(circle(320, 320, 150, 60)); await page.click('[data-t="shade"]'); await draw(circle(320, 320, 80, 40));
    r = await E(() => { const q = [...BabelPaint.stats.move].sort((x, y) => x - y); return { n: q.length, median: +q[q.length >> 1].toFixed(1), p95: +q[q.length * 0.95 | 0].toFixed(1), max: +q[q.length - 1].toFixed(1) }; }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    ok(tag + 'time per move event, processor 4x slower: median under 16 ms', r.n > 20 && r.median < 16, r);
    ok(tag + 'no errors', !errors.length, errors.slice(0, 4)); await ctx.close();
  }
  ok('nothing but three.js is asked from the network', outside.length === 0, outside.slice(0, 3));
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(2); });
