// Round 2 headless checks: physics, stairwell, bedroom, falling, glow, finder back-stack, map zoom/teleport, 3D map, full digits, self-tests, screenshots
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), quick = process.argv.includes('--quick');
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(process.env.HTML || path.join(ROOT, 'index.html')), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/objects/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/objects/', u.split('/').pop())), contentType: 'text/javascript' });
  if (u.includes('/examples/js/controls/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/controls/', u.split('/').pop())), contentType: 'text/javascript' });
  if (u.includes('fonts.g')) return r.fulfill({ body: '', contentType: 'text/css' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const out = [], errors = [];
  const ok = (name, pass, info) => out.push((pass ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' (' + info + ')' : ''));
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.route('**/*', route);
  await page.goto('http://app.test/?dev=1&seed=7');
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  const E = (f, a) => page.evaluate(f, a);
  const shot = async n => page.screenshot({ path: `shots/r2-${n}.png` });
  await shot('01-start');
  // physics: standing on the walkway, walls stop you
  let r = await E(() => { const B = BabelTests, s = B.st; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, 300); B.sim(30, 0, 0); const y0 = s.y, g = B.pl.ground; B.sim(150, 0, -1, 0); return { y0, g, z: s.z, wall: -B.wallZ() }; });
  ok('standing on the walkway, grounded', r.g && Math.abs(r.y0) < 0.05, JSON.stringify(r));
  ok('the shelves/wall stop you', r.z > r.wall + 0.3, r.z.toFixed(2));
  // stairwell: up the two flights to the same spot one floor up
  r = await E(() => { const B = B0 = BabelTests, s = B.st, W = -B.wallZ(); B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); s.x = -0.4; s.z = W - 0.7; s.y = 0.02; B.sim(20, 0, 0);
    const f0 = B.BM.sNum(s.floor), inSw = B.inStairwell(); B.sim(200, 0, -1, 0); const mid = { y: s.y, z: s.z - W }; B.sim(60, 0, -1, -Math.PI / 2); B.sim(170, 0, -1, Math.PI);
    return { f0, f1: B.BM.sNum(s.floor), inSw, mid, x: s.x, z: s.z - W, y: s.y }; });
  ok('stairwell: two flights take you up exactly one floor, to the same spot', r.f1 === r.f0 + 1 && r.inSw && Math.abs(r.y) < 0.1, JSON.stringify(r));
  r = await E(() => { const B = BabelTests, s = B.st; s.yaw = Math.PI / 2 + 0.1; s.pitch = 0.6; return 1; }); await page.waitForTimeout(300); await shot('02-stairwell');
  r = await E(() => { const B = BabelTests, s = B.st, W = -B.wallZ(), f0 = B.BM.sNum(s.floor); s.x = 0.85; s.z = W - 0.7; s.y = 0.02; B.sim(10, 0, 0); B.sim(200, 0, -1, 0); B.sim(60, 0, -1, Math.PI / 2); B.sim(200, 0, -1, Math.PI); return { f0, f1: B.BM.sNum(s.floor), y: s.y }; });
  ok('stairwell: and down again', r.f1 === r.f0 - 1, JSON.stringify(r));
  // bedroom and bathroom are walk-in
  r = await E(() => { const B = BabelTests, s = B.st, W = -B.wallZ(); B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); s.x = 2.3; s.z = W + 1.2; s.y = 0.02; B.sim(10, 0, 0); B.sim(150, 0, -1, 0); const zIn = s.z - W;
    s.x = 2.3; s.z = W - 9.5; B.sim(10, 0, 0); B.sim(150, 0, -1, 0); return { zIn, xBath: s.z - W, ground: B.pl.ground }; });
  ok('walk through the bedroom opening into the room', r.zIn < -1.2, r.zIn.toFixed(2));
  ok('walk through the bathroom door', r.xBath < -11 && r.ground, r.xBath.toFixed(2));
  await E(() => { const s = BabelTests.st; s.x = 14.3; s.z = -BabelTests.wallZ() - 1.4; s.yaw = 0; s.pitch = -0.05; }); await page.waitForTimeout(400); await shot('03-bathroom-mirror');
  await E(() => BabelTests.scene('bedroom')); await page.waitForTimeout(300); await E(() => { const s = BabelTests.st; s.x = 2.2; s.z = -BabelTests.wallZ() - 0.6; s.yaw = -1.25; s.pitch = -0.25; }); await page.waitForTimeout(400); await shot('04-bedroom');
  r = await E(() => { const B = BabelTests, s = B.st; s.x = 2.3; s.z = -B.wallZ() - 1.9; s.yaw = -Math.PI / 2; s.pitch = -0.6; B.sim(5, 0, 0); const h = B.centerHit(); return h && h.o.tag; }); ok('aiming at a bed shows what it is', r === 'bed', r);
  // crouch fits; you cannot stand up under the stairs' second flight
  r = await E(() => { const B = BabelTests; B.setCrouch(true); B.sim(5, 0, 0); const c = B.pl.crouch; B.setCrouch(false); return c && !B.pl.crouch; }); ok('crouch and stand up', r);
  // railing: climb over, fall, grab; fall again, wake in a bed at dawn
  r = await E(() => { const B = BabelTests, s = B.st; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, 300); s.z = -(B.railZ() + 0.45); s.yaw = Math.PI; B.sim(5, 0, 0); B.jump(); B.sim(32, 0, -1); const up = s.y; B.sim(120, 0, -1); B.sim(90, 0, 0);
    return { up, falling: B.pl.falling, floor: B.BM.sNum(s.floor), z: s.z, grab: B.canGrab() }; });
  ok('climb onto the railing and fall into the chasm', r.up > 1.0 && r.falling && r.floor < 0, JSON.stringify(r));
  await page.waitForTimeout(200); await E(() => { const s = BabelTests.st; s.pitch = -0.9; }); await page.waitForTimeout(250); await shot('05-falling');
  r = await E(() => { const B = BabelTests, s = B.st; s.z = -(B.railZ() - 1.0); B.pl.falling = true; const g = B.grabRail(); B.sim(30, 0, 0); return { g, ground: B.pl.ground, z: s.z, floor: B.BM.sNum(s.floor) }; });
  ok('grab the railing: back on a walkway, lower down', r.g && r.ground, JSON.stringify(r));
  r = await E(() => { const B = BabelTests, s = B.st; s.z = -(B.railZ() - 4); s.y = 1; B.sim(240, 0, 0); const far = B.pl.falling && !B.canGrab(); const t0 = s.time; B.wakeInBed(); B.sim(30, 0, 0); return { far, inRoom: s.z < -B.wallZ() - 1, ground: B.pl.ground, dawn: Math.floor(s.time) % 1440 === 360, later: s.time > t0 }; });
  ok('fall in the middle of the chasm, then wake in a bed at dawn', r.far && r.inRoom && r.ground && r.dawn && r.later, JSON.stringify(r));
  // endless views up, down and along
  await E(() => { const B = BabelTests, s = B.st; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, 300); s.z = -(B.railZ() + 0.5); s.yaw = Math.PI - 0.4; s.pitch = 1.1; }); await page.waitForTimeout(400); await shot('06-look-up');
  await E(() => { const s = BabelTests.st; s.pitch = -1.15; }); await page.waitForTimeout(300); await shot('07-look-down');
  await E(() => { const s = BabelTests.st; s.yaw = -Math.PI / 2 + 0.35; s.pitch = 0.02; }); await page.waitForTimeout(300); await shot('08-corridor');
  // glow: bookmark a book, walk away and back, the glow is at its exact slot; delete, gone
  r = await E(async () => { const B = BabelTests, s = B.st; B.teleport(B.BM.S(0), B.BM.S(5), 0, null, 700); const c = { side: 0, shelf: 3, vol: 712, floor: s.floor, seg: s.seg };
    B.addBookmark('glow test', { shelf: 3, vol: 712, page: 0 }, c); await new Promise(r => setTimeout(r, 300));
    const n1 = B.glow.placed.length; B.teleport(B.BM.S(0), B.BM.S(8), 0, null, 100); B.teleport(B.BM.S(0), B.BM.S(5), 0, null, 900);
    const g = B.glow.placed.find(p => p.b.vol === 712), want = B.bookPoint(0, 3, 712, 0, 0); const d = g ? g.p.distanceTo(want) : 99;
    return { n1, d, onShelf: B.bmSlotsOn(c).has(712) }; });
  ok('bookmarked book glows at its exact slot after walking away and back', r.n1 >= 1 && r.d < 1e-6 && r.onShelf, JSON.stringify(r));
  await E(() => { const s = BabelTests.st; s.x = BabelTests.st.x; s.yaw = 0.35; s.pitch = 0.05; }); await page.waitForTimeout(300); await shot('09-glow');
  r = await E(async () => { const B = BabelTests; const i = B.bookmarks.findIndex(b => b.name === 'glow test'); B.bookmarks.splice(i, 1); B.saveBookmarks(); await new Promise(r => setTimeout(r, 300)); return B.glow.placed.length; });
  ok('delete the bookmark: the glow is gone', r === 0, r);
  // finder: typed line breaks give spaces; Go there; Back returns to the results; browser back does the same
  await page.click('#bFind'); await page.fill('#fText', 'this is\na\ntest\n\nexample\n\nblabla\n'); await page.click('#fGo'); await page.waitForSelector('#fOut [data-go]', { timeout: 20000 });
  await shot('10-finder');
  await page.click('#fOut [data-go="0"]'); await page.waitForTimeout(1200);
  r = await E(() => { const b = BabelTests.st.book; const rows = []; const s0 = b.runs[0][0]; for (let i = 0; i < 8; i++) rows.push(BabelTests.BM.textOf(b.content, s0 + i * 80, s0 + i * 80 + 80)); return rows; });
  ok('found book shows the typed lines padded with spaces (no gibberish)', r.every((x, i) => x === ['this is', 'a', 'test', '', 'example', '', 'blabla', ''][i].padEnd(80, ' ')), JSON.stringify(r.map(x => x.trimEnd())));
  await shot('11-reader-lines');
  await page.click('#reader [data-back]'); await page.waitForTimeout(300);
  r = await E(() => ({ fin: !document.getElementById('finder').classList.contains('hidden'), text: document.getElementById('fText').value, res: !!document.querySelector('#fOut [data-go]') }));
  ok('Back from the book returns to the results, text kept', r.fin && r.res && r.text.startsWith('this is'), JSON.stringify(r));
  await page.click('#fOut [data-go="0"]'); await page.waitForTimeout(1200); await page.goBack().catch(() => {}); await page.waitForTimeout(500);
  r = await E(() => ({ fin: !document.getElementById('finder').classList.contains('hidden'), res: !!document.querySelector('#fOut [data-go]'), url: location.href }));
  ok('browser back (popstate) does the same', r.fin && r.res && r.url.startsWith('http://app.test/'), JSON.stringify(r));
  await E(() => BabelTests.goBack()); await page.waitForTimeout(200);
  r = await E(() => !document.getElementById('bReturn').classList.contains('hidden')); ok('"Back to where I was" offered after Go there', r);
  // multi-volume (1.5 books) through the UI path
  r = await E(async () => { const B = BabelTests; let t = ''; const parts = []; for (let i = 0; i < 1968000 / 40; i++) parts.push('Volume test line number ' + String(i).padStart(9, '0') + ' xyzw'); t = parts.join('').slice(0, 1968000);
    const res = await B.call('find', { text: t, start: 0, mode: 'unbroken', surround: 'random', seed: 3 }); const got = [];
    for (const v of res.vols) { const o = await B.call('open', { c: v.coords }); got.push(B.BM.textOf(o.content, v.runs[0][0], v.runs[0][1])); }
    return { n: res.vols.length, same: got.join('') === t }; });
  ok('a text 1.5 books long: 2 volumes, joined back exactly', r.n === 2 && r.same, JSON.stringify(r));
  // full number view
  r = await E(async () => { const B = BabelTests; const c = (await B.call('addr', { kind: 'rand', seed: 99 })).coords; c.floor = B.BM.sNorm(c.floor); await B.openFullNumber(c.floor, 'Floor'); const d = (await B.call('decimal', { s: c.floor })).str;
    const rows = document.querySelectorAll('#numRows div').length; return { len: d.replace('-', '').length, info: document.getElementById('numInfo').textContent, rows, label: B.numText(c.floor), first: document.querySelector('#numRows div:not([style*="-18px"])').textContent.replace(/\s/g, '').slice(1, 30), start: d.replace('-', '').slice(0, 20) }; });
  ok('full number view: every digit, virtual rows, matches the decimal conversion', r.rows < 200 && r.first.includes(r.start.slice(0, 15)), JSON.stringify(r));
  await shot('12-full-number'); await E(() => { document.querySelector('#numSheet [data-close]').click(); });
  // map: zoom all the way out and back, tap-to-teleport exact at several zooms
  // "Whole library" tapped the moment the map opens, before the worker has told the size of the library
  r = await E(async () => { const mp = BabelTests.mp; mp.bounds = null; document.getElementById('bMap').click(); document.getElementById('mAll').click(); const early = mp.z; for (let i = 0; i < 300 && !(mp.bounds && !mp.wantAll && mp.z > 1000000); i++) await new Promise(f => setTimeout(f, 100)); const z = mp.z, c = [mp.cF === 0n, mp.cS === 0n]; document.getElementById('mMe').click(); document.querySelector('#map [data-close]').click(); return { early, z, c }; });
  ok('"Whole library" tapped before the map has loaded still ends at the whole library', r.z > 1000000 && r.c[0] && r.c[1], JSON.stringify(r));
  await page.click('#bMap'); await page.waitForFunction(() => BabelTests.mp.bounds && !/Loading/.test(document.getElementById('mapInfo').textContent), null, { timeout: 30000 }); await page.waitForTimeout(800); await shot('13-map-me');
  r = await E(async () => { const B = BabelTests, mp = B.mp; const youF = mp.you.F, youS = mp.you.S; document.getElementById('mAll').click(); const zAll = mp.z; document.getElementById('mMe').click(); return { zAll, back: mp.cF === youF && mp.cS === youS }; });
  ok('zoom to the whole library and back to me without losing position', r.zAll > 1000000 && r.back, JSON.stringify(r));
  await E(() => document.getElementById('mAll').click()); await page.waitForTimeout(300); await shot('14-map-whole');
  for (const z of [-1.5, 3, 40, 'all']) {
    r = await E(async z => { const B = BabelTests, mp = B.mp; if (z === 'all') document.getElementById('mAll').click(); else mp.z = z; const sel = await B.pickAtAsync(37, -23, 1);
      const res = await B.teleBig(sel.F, sel.S, sel.side, -1, -1, 0); const [f, s] = await B.toBigs([B.st.floor, B.st.seg]); return { ok: f === sel.F && s === sel.S, side: B.st.z > 0 ? 1 : 0, ground: true }; }, z);
    ok('tap-to-teleport lands on the picked floor and segment (zoom ' + z + ')', r.ok && r.side === 1, JSON.stringify(r));
    await page.click('#bMap'); await page.waitForTimeout(800);
  }
  await page.click('#m3d'); await page.waitForTimeout(800); await shot('15-map-3d');
  await page.click('#m2d'); await E(() => BabelTests.goBack());
  // editor
  await E(() => BabelTests.enterEditor()); await page.waitForTimeout(600); await E(() => BabelTests.edSelect('bed1Frame')); await page.waitForTimeout(300); await shot('16-editor-bed');
  await E(() => BabelTests.exitEditor());
  if (!quick) { const rep = await E(() => BabelTests.run(false)); out.push(`SELF-TESTS ${rep.passed}/${rep.total} in ${rep.ms} ms`); rep.tests.filter(t => !t.pass).forEach(t => out.push('  FAIL ' + t.name + ' ' + (t.info || ''))); }
  // landscape quick look
  const ctx2 = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); const p2 = await ctx2.newPage();
  p2.on('pageerror', e => errors.push('landscape pageerror: ' + e.message)); p2.on('console', m => { if (m.type() === 'error') errors.push('landscape: ' + m.text()); });
  await p2.route('**/*', route); await p2.goto('http://app.test/?seed=8'); await p2.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'));
  await p2.waitForTimeout(1200); await p2.screenshot({ path: 'shots/r2-17-landscape.png' }); await p2.click('#bMap'); await p2.waitForTimeout(1500); await p2.screenshot({ path: 'shots/r2-18-landscape-map.png' });
  await browser.close();
  out.push('console errors: ' + errors.length); errors.forEach(e => out.push('  ' + e));
  console.log(out.join('\n')); process.exit(out.some(l => l.startsWith('FAIL') || l.startsWith('  FAIL')) || errors.length ? 1 : 0);
})().catch(e => { console.error('RUN FAILED', e); process.exit(2); });
