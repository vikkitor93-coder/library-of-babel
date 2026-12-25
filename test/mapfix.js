// Map teleport fix: slider sweep with pans and taps (0 errors), real-touch pick > Teleport lands exactly (2D, 3D, both galleries, many zooms), 412x905 phone
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
// ONLY=sweep,left,right,3d,view runs parts (each boots its own page); all when left out
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null, part = n => !ONLY || ONLY.includes(n);
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(process.env.HTML || path.join(ROOT, 'index.html')), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
  if (u.includes('fonts.g')) return r.fulfill({ body: '', contentType: 'text/css' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  const out = []; const ok = (n, p, i) => { const l = (p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + i + ')' : ''); console.log(l); };
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 412, height: 905 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); await page.route('**/*', route); const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push('pageerror ' + e.message));
  await page.goto('http://app.test/?seed=7'); await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  await page.waitForTimeout(1000); await page.evaluate(() => { BabelTests.NPC.off = true; window.__noRender = true; });
  const cdp = await ctx.newCDPSession(page);
  const touch = async (pts) => { for (const [type, x, y] of pts) await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }); };
  const tap = async (x, y) => { await touch([['touchStart', x, y], ['touchEnd']]); await page.waitForTimeout(60); };
  const tapEl = async sel => { const b = await (await page.$(sel)).boundingBox(); await tap(b.x + b.width / 2, b.y + b.height / 2); };
  const errBar = () => page.evaluate(() => { const b = document.getElementById('errbar'); const t = b.classList.contains('hidden') ? '' : document.getElementById('errText').textContent; b.classList.add('hidden'); return t; });
  await tapEl('#bMap'); await page.waitForFunction(() => BabelTests.mp.you && BabelTests.mp.bounds, null, { timeout: 30000 }); await page.waitForTimeout(300);
  let r;
  if (part('sweep')) {
  // 1. slider sweep 0-100% in 1% steps: set, pan, tap; no errors
  const cb = await (await page.$('#mapC')).boundingBox(); let sweepErr = [], picks = 0;
  for (let pct = process.env.QUICK ? 100 : 0; pct <= 100; pct++) {
    await page.evaluate(p => { const s = document.getElementById('mzS'); s.value = p * 10; s.dispatchEvent(new Event('input')); s.dispatchEvent(new Event('change')); }, pct);
    await page.waitForTimeout(30);
    const x0 = cb.x + cb.width * 0.5, y0 = cb.y + cb.height * 0.5;
    await touch([['touchStart', x0, y0], ['touchMove', x0 + 40, y0 + 25], ['touchMove', x0 + 90, y0 + 55], ['touchEnd']]);
    await page.waitForTimeout(30);
    await tap(cb.x + cb.width * (0.2 + (pct % 7) / 10), cb.y + cb.height * (0.25 + (pct % 5) / 10));
    await page.waitForFunction(() => !!BabelTests.mp.sel, null, { timeout: 8000 }).catch(() => {});
    if (await page.evaluate(() => !!BabelTests.mp.sel)) picks++;
    // pinch-style zoom about an off-centre point (this is what crashed before)
    await page.evaluate(() => { BabelTests.mp.zoomAt && BabelTests.mp.zoomAt(37, -55, 0.6, 3); });
    const e = await errBar(); if (e) sweepErr.push(pct + '%: ' + e);
    await page.evaluate(() => { BabelTests.mp.sel = null; }); if (pct % 10 === 0) console.log('slider ' + pct + '% done');
  }
  ok('slider 0-100% in 1% steps, pan and tap at each: no errors', sweepErr.length === 0, sweepErr.slice(0, 3).join(' | ') || picks + '/101 taps picked a place');
  // centre stays inside the library; Whole library / Zoom to me reset it
  r = await page.evaluate(() => { const mp = BabelTests.mp; const inB = (v, b) => v >= b[0] && v <= b[1]; const a = inB(mp.cF, mp.bounds.f) && inB(mp.cS, mp.bounds.s); document.getElementById('mAll').click(); const w = mp.cF === 0n && mp.cS === 0n; document.getElementById('mMe').click(); return { inside: a, whole: w, me: mp.cF === mp.you.F && mp.cS === mp.you.S }; });
  ok('centre stays inside the library; Whole library and Zoom to me reset it', r.inside && r.whole && r.me, JSON.stringify(r));
  }
  // 2. real taps: pick > Teleport here > Teleport, then read back where the player is
  // in the whole run these taps start where the ones before them ended, a floor of 1.3 million digits: a part run on its own goes there first
  if (ONLY && !part('left') && (part('right') || part('3d'))) {
    await page.evaluate(() => { const s = document.getElementById('mzS'); s.value = 1000; s.dispatchEvent(new Event('change')); BabelTests.mp.sel = null; }); await page.waitForTimeout(600);
    const b = await (await page.$('#mapC')).boundingBox(); await tap(b.x + b.width * 0.62, b.y + b.height * 0.38); await page.waitForFunction(() => !!BabelTests.mp.sel); await tapEl('#mGoHere'); await page.waitForFunction(() => !document.querySelector('.sheet:not(.hidden)'), null, { timeout: 30000 });
    const d = await page.evaluate(async () => (await BabelTests.toBigs([BabelTests.st.floor]))[0].toString().length); ok('warm-up: at a floor of more than a million digits', d > 1e6, d);
  }
  const levels = process.env.QUICK ? [100] : [0, 5, 20, 40, 60, 75, 85, 92, 100];
  for (const mode of ['2d', '3d']) for (const side of [0, 1]) for (const pct of (mode === '3d' ? [0, 40, 85, 100] : levels)) {
    if (!part(mode === '3d' ? '3d' : side ? 'right' : 'left')) continue;
    const name = `${mode} ${side ? 'right' : 'left'} gallery, slider ${pct}%`;
    try {
      if (await page.evaluate(() => document.getElementById('map').classList.contains('hidden'))) { await tapEl('#bMap'); await page.waitForFunction(() => BabelTests.mp.you && !document.getElementById('map').classList.contains('hidden'), null, { timeout: 30000 }); }
      await tapEl(side ? '#mSide1' : '#mSide0'); await tapEl(mode === '3d' ? '#m3d' : '#m2d'); await page.waitForTimeout(250);
      await page.evaluate(p => { const s = document.getElementById('mzS'); s.value = p * 10; s.dispatchEvent(new Event('input')); s.dispatchEvent(new Event('change')); BabelTests.mp.sel = null; }, pct);
      await page.waitForTimeout(600);
      const box = await (await page.$(mode === '3d' ? '#map3' : '#mapC')).boundingBox();
      let picked = null;
      for (const [fx, fy] of [[0.62, 0.38], [0.45, 0.6], [0.55, 0.5], [0.35, 0.45]]) { await tap(box.x + box.width * fx, box.y + box.height * fy); await page.waitForFunction(() => !!BabelTests.mp.sel, null, { timeout: 8000 }).catch(() => {}); picked = await page.evaluate(() => BabelTests.mp.sel && { F: BabelTests.mp.sel.F.toString().length > 40 ? 'big' : BabelTests.mp.sel.F.toString(), side: BabelTests.mp.sel.side }); if (picked) break; }
      if (!picked) { ok('pick and teleport: ' + name, false, 'tap picked nothing'); continue; }
      await tapEl('#mGoHere');
      await page.waitForFunction(() => !document.querySelector('.sheet:not(.hidden)'), null, { timeout: 30000 });
      r = await page.evaluate(async () => { const B = BabelTests, sel = B.mp.sel, last = B.mp.lastTele; const [f, s, lf, ls] = await B.toBigs([B.st.floor, B.st.seg, last.f, last.s]); return { exactPick: f === sel.F && s === sel.S, exactLast: f === lf && s === ls, why: last.moved ? 'past the end: ' + last.moved : last.snap && (last.snap.F || last.snap.S) ? 'on the edge line' : '', side: B.st.z > 0 ? 1 : 0, wantSide: sel.side, moved: !(f === sel.F && s === sel.S), digits: f.toString().length, ground: true }; });
      const e = await errBar();
      ok('pick and teleport: ' + name, r.exactLast && (r.exactPick || r.why) && r.side === r.wantSide && !e, JSON.stringify({ exact: r.exactPick, clamped: r.moved, why: r.why, floorDigits: r.digits, err: e }));
      await page.waitForTimeout(200);
    } catch (err) { const dbg = await page.evaluate(() => ({ nav: BabelTests.navStack.slice(), msg: document.getElementById('gMsg').textContent, work: !document.getElementById('work').classList.contains('hidden'), workMsg: document.getElementById('workMsg').textContent, err: document.getElementById('errText').textContent })); ok('pick and teleport: ' + name, false, err.message.slice(0, 100) + ' ' + JSON.stringify(dbg)); await page.evaluate(() => { while (BabelTests.navStack.length) BabelTests.goBack(); }); }
  }
  if (part('view')) {
  if (!await page.evaluate(() => document.getElementById('map').classList.contains('hidden'))) await page.evaluate(() => { while (BabelTests.navStack.length) BabelTests.goBack(); });
  // 3. the far view as it is used: slider ~85%, left gallery, labels readable, scale line visible on a 412x905 screen
  await tapEl('#bMap'); await page.waitForTimeout(800); await tapEl('#mSide0'); await tapEl('#m2d');
  await page.evaluate(() => { const s = document.getElementById('mzS'); s.value = 850; s.dispatchEvent(new Event('change')); }); await page.waitForTimeout(800);
  await page.evaluate(() => { window.__noRender = false; }); await page.screenshot({ path: 'shots/mapfix-85.png' });
  r = await page.evaluate(() => { const el = document.getElementById('mapScale'), b = el.getBoundingClientRect(), bar = document.getElementById('mapBar').getBoundingClientRect(); return { bottom: Math.round(b.bottom), barBottom: Math.round(bar.bottom), h: innerHeight, txt: el.textContent }; });
  ok('scale text fully on screen at 412x905', r.bottom <= r.h && r.barBottom <= r.h, JSON.stringify(r));
  await page.evaluate(() => document.getElementById('mAll').click()); await page.waitForTimeout(600); await page.screenshot({ path: 'shots/mapfix-whole.png' });
  }
  await browser.close();
  out.push('console errors: ' + errors.length); errors.slice(0, 5).forEach(e => out.push('  ' + e));
  console.log(out.slice(-6).filter(l => !/^(PASS|FAIL)/.test(l)).join('\n'));
})().catch(e => { console.error('RUN FAILED', e); process.exit(2); });
