// Teleport paths under CPU throttling: long tasks on the main thread, time to finish, errors
require('./menukit');
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'); const RATE = +(process.argv[2] || 6), NOREN = process.argv.includes('norender');
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(process.env.HTML || path.join(ROOT, 'index.html')), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/objects/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/objects/', u.split('/').pop())), contentType: 'text/javascript' });
  if (u.includes('/examples/js/controls/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/controls/', u.split('/').pop())), contentType: 'text/javascript' });
  if (u.includes('fonts.g')) return r.fulfill({ body: '', contentType: 'text/css' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push('pageerror ' + e.message));
  await page.route('**/*', route);
  await page.goto('http://app.test/?seed=7');
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  if (NOREN) await page.evaluate(() => { window.__noRender = true; });
  await page.evaluate(() => { window.__lt = []; new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push(e.duration))).observe({ entryTypes: ['longtask'] }); });
  const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  const res = []; let fail = false;
  const measure = async (name, fn, done) => {
    if (NOREN) await page.evaluate(() => { window.__noRender = true; });
  await page.evaluate(() => { window.__lt = []; });
    const t0 = Date.now(); let ok = true;
    try { await fn(); await page.waitForFunction(done || (() => true), null, { timeout: 30000 }); } catch (e) { ok = false; }
    await page.waitForTimeout(300);
    const lt = await page.evaluate(() => window.__lt.slice()); const max = Math.max(0, ...lt);
    res.push(`${ok && max < 200 ? 'PASS' : 'FAIL'} ${name}: ${Date.now() - t0} ms, longest main-thread task ${Math.round(max)} ms (${lt.length} long tasks)${ok ? '' : ' TIMEOUT'}`);
    if (!ok || max >= 200) fail = true;
  };
  const sheetsClosed = () => !document.querySelector('.sheet:not(.hidden)');
  const readerOpen = () => !document.getElementById('reader').classList.contains('hidden') && !!BabelTests.st.book;
  // map paths
  const mapTele = async (zoomSet) => { await page.click('#bMap'); await page.waitForFunction(() => BabelTests.mp.you, null, { timeout: 30000 }); await page.evaluate(zoomSet); const box = await page.$('#mapC'); const b = await box.boundingBox(); await page.mouse.click(b.x + b.width / 2 + 40, b.y + b.height / 2 - 30); await page.click('#mGoHere'); await page.click('#gGo'); };
  await measure('map 2D tap > Teleport (zoomed in near origin)', () => mapTele(() => { BabelTests.mp.z = -1.4; }), sheetsClosed);
  await measure('map 2D tap > Teleport (zoom 6)', () => mapTele(() => { BabelTests.mp.z = 6; }), sheetsClosed);
  await measure('map 2D tap > Teleport (whole library)', () => mapTele(() => { document.getElementById('mAll').click(); }), sheetsClosed);
  await measure('map 2D tap > Teleport again from that far place (zoomed in)', () => mapTele(() => { BabelTests.mp.z = -1.4; }), sheetsClosed);
  await measure('map 3D tap > Teleport', async () => { await page.click('#bMap'); await page.waitForFunction(() => BabelTests.mp.you, null, { timeout: 30000 }); await page.click('#m3d'); await page.waitForTimeout(500); const b = await (await page.$('#map3')).boundingBox(); await page.mouse.click(b.x + b.width * 0.5, b.y + b.height * 0.5); await page.waitForTimeout(200); if (await page.evaluate(() => document.getElementById('mGoHere').classList.contains('hidden'))) await page.evaluate(() => { const r = document.getElementById('map3').getBoundingClientRect(); BabelTests.pickAt(10, 10, 0); }); await page.waitForTimeout(300); const vis = await page.evaluate(() => !document.getElementById('mGoHere').classList.contains('hidden')); if (!vis) throw new Error('no pick'); await page.click('#mGoHere'); await page.click('#gGo'); await page.evaluate(() => document.getElementById('m2d').click()); }, sheetsClosed);
  await measure('map Random place', async () => { await page.click('#bMap'); await page.click('#mRand'); }, sheetsClosed);
  await measure('Go to (small numbers)', async () => { await page.click('#bMap'); await page.click('#mGoTo'); await page.fill('#gFloor', '12'); await page.fill('#gSeg', '-345'); await page.click('#gGo'); }, sheetsClosed);
  await measure('Go to (huge numbers, 2,000 digits)', async () => { await page.click('#bMap'); await page.click('#mGoTo'); await page.fill('#gFloor', '7'.repeat(2000)); await page.fill('#gSeg', '-' + '3'.repeat(2000)); await page.click('#gGo'); }, sheetsClosed);
  await page.click('#bFind'); await page.fill('#fText', 'hello world');
  await measure('finder Go there (short)', async () => { await page.click('#fGo'); await page.waitForSelector('#fOut [data-go]', { timeout: 30000 }); await page.click('#fOut [data-go="0"]'); }, readerOpen);
  await measure('Back to where I was', async () => { await page.evaluate(() => BabelTests.goBack()); await page.evaluate(() => BabelTests.goBack()); await page.click('#bReturn'); }, sheetsClosed);
  await page.click('#bFind'); await page.fill('#fText', ('line of text number one\n').repeat(220));
  await measure('finder Go there (long, 5,000 chars with line breaks)', async () => { await page.click('#fGo'); await page.waitForSelector('#fOut [data-go]', { timeout: 30000 }); await page.click('#fOut [data-go="0"]'); }, readerOpen);
  await measure('bookmark this book, then go to it from the menu', async () => { await page.click('#rBook'); await page.evaluate(() => BabelTests.goBack()); await page.evaluate(() => BabelTests.goBack()); await page.click('#bReturn').catch(() => {}); await page.click('#bMenu'); await page.click('#bmList [data-go]'); }, readerOpen);
  await page.evaluate(() => { while (BabelTests.navStack.length) BabelTests.goBack(); });
  for (const sc of ['origin', 'far', 'end', 'bedroom', 'stairwell', 'railing', 'zero']) await measure('test scene ' + sc, () => page.evaluate(s => BabelTests.scene(s), sc), sc === 'end' ? readerOpen : null);
  await page.evaluate(() => { while (BabelTests.navStack.length) BabelTests.goBack(); });
  await measure('walk 3 seconds after a far teleport', () => page.evaluate(() => new Promise(r => { BabelTests.st.yaw = -Math.PI / 2; const t = setInterval(() => {}, 100); setTimeout(() => { clearInterval(t); r(); }, 3000); })));
  // watchdog: a stuck job is stopped, reported, and you stay where you were; the worker still works afterwards
  if (await page.evaluate(() => !!BabelTests.withWork)) {
  const wd = await page.evaluate(async () => { const B = BabelTests, x0 = B.st.x; let msg = ''; try { await B.withWork('Test job', () => new Promise(() => {}), 800); } catch (e) { msg = e.message; } const r = await B.call('addr', { kind: 'rand', seed: 1 }); document.getElementById('errClose').click(); return { msg, same: B.st.x === x0, workerOk: !!r.coords, hidden: document.getElementById('work').classList.contains('hidden') }; });
  res.push((wd.msg.includes('was stopped') && wd.same && wd.workerOk && wd.hidden ? 'PASS' : 'FAIL') + ' watchdog stops a stuck job and reports it: ' + JSON.stringify(wd)); if (!(wd.msg.includes('was stopped') && wd.same && wd.workerOk)) fail = true;
  const cn = await page.evaluate(async () => { const B = BabelTests; const p = B.withWork('Cancel test', () => new Promise(() => {}), 5000); setTimeout(() => document.getElementById('workCancel').click(), 400); try { await p; return 'no'; } catch (e) { return e.cancelled ? 'cancelled' : e.message; } });
  res.push((cn === 'cancelled' ? 'PASS' : 'FAIL') + ' Cancel button stops a job: ' + cn); if (cn !== 'cancelled') fail = true;
  } else res.push('(no watchdog in this build)');
  const errs = errors.filter(e => !/Test job/.test(e)); errors.length = 0; errors.push(...errs);
  await browser.close();
  res.push('console errors: ' + errors.length); errors.forEach(e => res.push('  ' + e));
  console.log(`CPU throttle ${RATE}x${NOREN ? ', 3D drawing off (JavaScript only)' : ', with software 3D drawing'}\n` + res.join('\n')); process.exit(fail || errors.length ? 1 : 0);
})().catch(e => { console.error('RUN FAILED', e); process.exit(2); });
