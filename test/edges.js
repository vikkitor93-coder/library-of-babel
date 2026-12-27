// The library's edges, on a 412x905 phone with real touches. ONLY=quick,books,walls,stairs,fall,jag,map,misc,shots runs parts.
require('./menukit');
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(process.env.HTML || path.join(ROOT, 'index.html')), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
  if (u.includes('fonts.g')) return r.fulfill({ body: '', contentType: 'text/css' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null, part = n => !ONLY || ONLY.includes(n);
(async () => {
  const t0 = Date.now(), out = []; let fails = 0;
  const ok = (n, p, i) => { if (!p) fails++; const l = (p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + (typeof i === 'string' ? i : JSON.stringify(i)) + ')' : ''); out.push(l); console.log(l); };
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 412, height: 905 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); page.setDefaultTimeout(60000); await page.route('**/*', route); const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push('pageerror ' + e.message));
  // the real-time loop can be held, so nothing moves between two test steps
  await page.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.__hold = false; window.__held = []; window.requestAnimationFrame = f => window.__hold ? (window.__held.push(f), 0) : raf(f); window.__freeze = on => { window.__hold = on; if (!on) { const q = window.__held; window.__held = []; q.forEach(f => raf(f)); } }; });
  const boot = async () => { await page.goto('http://app.test/?seed=7&dev=1'); await page.waitForFunction(() => window.BabelTests && document.getElementById('loading').classList.contains('hidden')); await page.evaluate(() => { BabelTests.NPC.off = true; window.__noRender = true; }); };
  await boot();
  const cdp = await ctx.newCDPSession(page);
  const tap = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(80); };
  const tapEl = async sel => { const el = await page.$(sel); await el.scrollIntoViewIfNeeded(); const b = await el.boundingBox(); await tap(b.x + b.width / 2, b.y + b.height / 2); };
  const freeze = on => page.evaluate(v => window.__freeze(v), on);
  const errBar = () => page.evaluate(() => { const b = document.getElementById('errbar'); const t = b.classList.contains('hidden') ? '' : document.getElementById('errText').textContent; b.classList.add('hidden'); return t; });
  const mark = () => page.evaluate(() => { window.__tm = [BabelTests.st.floor, BabelTests.st.seg]; });
  const arrived = async () => { await page.waitForFunction(() => (BabelTests.st.floor !== window.__tm[0] || BabelTests.st.seg !== window.__tm[1]) && BabelTests.EDGE.info && !BabelTests.EDGE.req && !document.querySelector('.sheet:not(.hidden)')); };
  // where the player really is, and whether the places around exist: asked of the real address function, not of the edge code
  const where = () => page.evaluate(async () => { const T = BabelTests, st = T.st, B = T.BM, df = T.fallQ.shift || 0, f = B.sAdd(st.floor, df), s = st.seg; const has = (a, b) => T.call('check', { c: { side: 0, shelf: 0, vol: 0, floor: { neg: a.neg, d: a.d }, seg: { neg: b.neg, d: b.d } } }).then(() => true, e => { if (e.beyond) return false; throw e; });
    const [F, S] = await T.toBigs([f, s]); return { F, S, side: st.z < 0 ? 0 : 1, x: st.x, y: st.y, z: st.z, here: await has(f, s), up: await has(B.sAdd(f, 1), s), down: await has(B.sAdd(f, -1), s), high: await has(f, B.sAdd(s, 1)), low: await has(f, B.sAdd(s, -1)) }; });
  const brief = v => { const t = v.toString(); return t.length < 20 ? t : t.slice(0, t[0] === '-' ? 7 : 6) + '…(' + t.replace('-', '').length + ' digits)'; };
  const at = async (f, s, side, x, z, yaw) => page.evaluate(async ([f, s, side, x, z, yaw]) => { const T = BabelTests; T.teleport(typeof f === 'number' ? T.BM.S(f) : T.st.floor, typeof s === 'number' ? T.BM.S(s) : T.st.seg, side, null, null); }, [f, s, side, x, z, yaw]);
  const put = p => page.evaluate(p => { const T = BabelTests, st = T.st; for (const k of ['x', 'y', 'z', 'yaw', 'pitch']) if (p[k] != null) st[k] = p[k]; if (p.rail != null) st.z = (st.z < 0 ? -1 : 1) * (T.railZ() + p.rail); T.pl.vx = T.pl.vy = T.pl.vz = 0; }, p);
  const sim = (n, mx, my, yaw) => page.evaluate(([n, mx, my, yaw]) => BabelTests.sim(n, mx, my, yaw), [n, mx, my, yaw]);
  const quick = async (key, side) => { await mark(); await page.evaluate(([k, sd]) => { document.getElementById('bMenu').click(); document.querySelector(`#qtMenu [data-qside="${sd}"]`).click(); document.querySelector(`#qtMenu [data-q="${k}"]`).click(); }, [key, side || 0]); await arrived(); };
  const shot = async (name, cam) => { if (cam) await put(cam); await page.evaluate(() => { window.__noRender = false; document.getElementById('toast').style.opacity = 0; BabelTests.edgeTick(); BabelTests.render(); BabelTests.render(); window.__noRender = true; }); await page.waitForTimeout(700); await page.screenshot({ path: path.join(__dirname, 'shots', 'edges-' + name + '.png') }); };
  const KEYS = []; for (const row of ['top', 'mid', 'bottom']) for (const col of ['low', 'mid', 'high']) KEYS.push(row + '|' + col);
  const mapOpen = async () => { await page.waitForFunction(() => BabelTests.mp.you && BabelTests.mp.bounds && BabelTests.mp.outlineReady() && !document.getElementById('map').classList.contains('hidden') && document.getElementById('mapInfo').textContent !== 'Loading…'); await page.waitForTimeout(250); };

  // ---- 1. the 3 x 3 quick-teleport wall, tapped, both galleries: the exact last place in each direction, and nothing beyond it
  if (part('quick')) {
    const e = {}; for (const k of KEYS) e[k] = await page.evaluate(async ([r, c]) => { const x = await BabelTests.call('edgePlace', { row: r, col: c }); const [F, S] = await BabelTests.toBigs([BabelTests.BM.sNorm(x.f), BabelTests.BM.sNorm(x.s)]); return { F, S }; }, k.split('|'));
    for (const side of [0, 1]) for (const k of KEYS) {
      await tapEl('#bMenu'); await page.waitForTimeout(120); await tapEl(`#qtMenu [data-qside="${side}"]`); await mark(); await tapEl(`#qtMenu [data-q="${k}"]`); await arrived();
      const w = await where(), [row, col] = k.split('|');
      const edge = (row !== 'top' || !w.up) && (row !== 'bottom' || !w.down) && (col !== 'high' || !w.high) && (col !== 'low' || !w.low) && (row === 'mid' ? w.F === 0n : true) && (col === 'mid' ? w.S === 0n : true);
      const face = await page.evaluate(() => { const st = BabelTests.st; return { x: +st.x.toFixed(1), fx: +(-Math.sin(st.yaw)).toFixed(1), fz: +(-Math.cos(st.yaw)).toFixed(1), stand: BabelTests.pl.ground || st.y < 0.1 }; });
      const faceOK = col === 'high' ? face.fx === 1 && face.x > 60 : col === 'low' ? face.fx === -1 && face.x < 4 : true;
      ok(`quick teleport ${k}, ${side ? 'right' : 'left'} gallery: exact, and nothing beyond it`, w.here && edge && w.side === side && w.F === e[k].F && w.S === e[k].S && faceOK, { floor: brief(w.F), segment: brief(w.S), beyond: { up: w.up, down: w.down, high: w.high, low: w.low } });
    }
    const sync = await page.evaluate(async () => { const T = BabelTests; const c = (await T.call('addr', { kind: 'rand', seed: 77 })).coords; T.teleport(T.BM.sNorm(c.floor), T.BM.sNorm(c.seg), 0, { b: { k: 'r', sd: 77 }, df: 0, ds: 0 }, 5); return !!T.EDGE.info && !T.EDGE.req; });
    ok('an ordinary teleport never waits for the edges', sync);
  }
  // ---- 2. first, middle and last book from the map's quick panel
  if (part('books')) {
    await tapEl('#bMap'); await mapOpen(); await tapEl('#mQuick'); await page.waitForTimeout(150);
    ok('the map has the quick-teleport panel', await page.evaluate(() => !document.getElementById('quick').classList.contains('hidden') && document.querySelectorAll('#qtMap .qcell').length === 9)); await page.screenshot({ path: path.join(__dirname, 'shots/edges-quick-panel.png') });
    for (const k of ['first', 'mid', 'last']) {
      if (await page.evaluate(() => document.getElementById('quick').classList.contains('hidden'))) { await tapEl('#bMap'); await mapOpen(); await tapEl('#mQuick'); await page.waitForTimeout(100); }
      await mark(); await tapEl(`#qtMap [data-qb="${k}"]`); await arrived();
      const exp = await page.evaluate(async k => { const B = BabelTests.BM, N = B.N, A = new Uint8Array(N).fill(k === 'last' ? 94 : k === 'mid' ? 47 : 0), c = B.addrToCoords(A, BabelTests.G.layout), [F, S] = await BabelTests.toBigs([c.floor, c.seg]); return { F, S, side: c.side, shelf: c.shelf, vol: c.vol }; }, k), w = await where(), g = await page.evaluate(() => { const g = BabelTests.glow; return { find: g.find && [g.find.side, g.find.shelf, g.find.vol], placed: g.placed.length }; });
      ok(k + ' book: exact place, and the book glows', w.F === exp.F && w.S === exp.S && w.side === exp.side && g.find.join() === [exp.side, exp.shelf, exp.vol].join() && g.placed > 0, { floor: brief(w.F), segment: brief(w.S), book: g.find });
    }
  }
  // ---- 3. the very end: the part-filled last segment, and the galleries after it, whose shelves are empty
  if (part('jag')) {
    await mark(); await page.evaluate(() => BabelTests.quickBook('last', 0, null)); await arrived(); await freeze(true); await page.evaluate(() => BabelTests.edgeTick());
    const w = await where(); ok('past the last segment no book exists; it is on the lowest floor, and the floor above is full', w.here && !w.high && !w.down && w.low && w.up && await page.evaluate(() => BabelTests.edgeStat(1, 1) === 1), { up: w.up, down: w.down, high: w.high, low: w.low });
    const lb = await page.evaluate(() => { const T = BabelTests, E = T.EDGE; return { here: T.edgeAt(0, 0), after3: [T.edgeAt(0, 1), T.edgeAt(0, 2), T.edgeStat(0, 49999)], before: [T.edgeAt(0, -1), T.edgeAt(1, 0), T.edgeAt(1, 1)], under: [T.edgeAt(-1, 0), T.edgeAt(-1, 1)], plain: E.plain, nextB: T.edgeBookExists(0, 1, 0, 0, 0), upB: T.edgeBookExists(1, 1, 0, 0, 0), last: T.edgeBookExists(0, 0, 0, 0, 1024), after: T.edgeBookExists(0, 0, 0, 0, 1025), shelf2: T.edgeBookExists(0, 0, 0, 1, 0), right: T.edgeBookExists(0, 0, 1, 0, 0), next: T.edgeBookExists(0, -1, 1, 7, 1599) }; });
    ok('its books stop at the last one; the segment before it is full', lb.here === 2 && lb.last && !lb.after && !lb.shelf2 && !lb.right && lb.next, lb);
    ok('after it the last floor goes on with empty shelves: no wall, no block, no book; under it is the ground', lb.after3.every(v => v === 3) && lb.before.every(v => v === 1) && lb.under.every(v => v === 0) && lb.plain && !lb.nextB && lb.upB, lb);
    const real = await page.evaluate(async () => { const T = BabelTests, c = v => ({ side: 0, shelf: 0, vol: v, floor: T.st.floor, seg: T.st.seg }), has = v => T.call('check', { c: c(v) }).then(() => true, () => false); return [await has(1024), await has(1025)]; }); ok('the address function agrees: book 1,025 exists, book 1,026 does not', real[0] && !real[1]);
    const aim = v => page.evaluate(v => { const T = BabelTests, st = T.st; st.x = T.slotXof(v, 0); st.z = -(T.wallZ() - 1.8); st.y = 0.03; st.yaw = 0; let r = null; for (let p = 0.7; p < 1.35; p += 0.02) { st.pitch = p; r = T.centerHit(); if (r && r.books && r.shelf === 0) break; } return r && { shelf: r.shelf, slot: r.slot, empty: !!r.empty, acts: T.actionsFor(r).map(a => a[0]) }; }, v);
    let a = await aim(1200); ok('looking past the last book: an empty shelf', a && a.shelf === 0 && a.empty, a); a = await aim(1000); ok('looking at a book before it: a real book', a && a.shelf === 0 && !a.empty && /^Read/.test(a.acts[0]) && a.acts.some(x => /Browse shelf/.test(x)), a);
    const cnt = await page.evaluate(() => { const T = BabelTests, st = T.st, q = (side, shelf) => { T.openShelf({ side, shelf, floor: st.floor, seg: st.seg }, 0); const n = document.querySelectorAll('#spines button').length, t = document.querySelector('#spines p'); return [n, t ? t.textContent : '']; }; const r = { s1: q(0, 0), s2: q(0, 1), right: q(1, 0) }; while (T.navStack.length) T.goBack(); return r; });
    ok('the shelf view shows 1,025 books on the last shelf and none on the others', cnt.s1[0] === 1025 && cnt.s2[0] === 0 && cnt.right[0] === 0 && /last book of the library/.test(cnt.s1[1]), cnt);
    await put({ x: 20, rail: 1.4, y: 0.03 }); const p0 = await where(); await sim(2200, 0, -1, -Math.PI / 2); await page.evaluate(() => BabelTests.edgeTick()); const p1 = await where(); ok('you can walk on past the last segment, into a gallery without books', p1.S > p0.S && p1.F === p0.F && !p1.here && Math.abs(p1.y) < 0.1, { segments: Number(p1.S - p0.S), x: p1.x.toFixed(2) });
    const emp = await page.evaluate(() => { const T = BabelTests, st = T.st; st.x = 20; st.z = -(T.wallZ() - 1.8); st.y = 0.03; st.yaw = 0; st.pitch = 0; const r = T.centerHit(); T.openShelf({ side: 0, shelf: 3, floor: st.floor, seg: st.seg }, 0); const n = document.querySelectorAll('#spines button').length; while (T.navStack.length) T.goBack(); return { state: T.edgeAt(0, 0), empty: !!(r && r.empty), acts: r && T.actionsFor(r).map(a => a[0]), buttons: n }; });
    ok('there: state 3, the prompt offers no book, the shelf view shows none', emp.state === 3 && emp.empty && emp.buttons === 0 && !emp.acts.some(a => /Browse|Read|Take/.test(a)), emp);
    await put({ x: 30, rail: 1.4, y: 0.03 }); let top = 0; for (let i = 0; i < 4; i++) { await page.evaluate(() => BabelTests.jump()); for (let j = 0; j < 12; j++) { await sim(3, 0, 0); top = Math.max(top, await page.evaluate(() => BabelTests.st.y)); } } const p2 = await where(); ok('and cannot jump through its ceiling', p2.F === p0.F && top < 2.3, { highest: top.toFixed(2) });
    await put({ x: -0.4, z: -19.3, y: 0.03, pitch: 0 }); await sim(190, 0, -1, 0); await sim(55, 1, 0, 0); await sim(200, 0, -1, Math.PI); await page.evaluate(() => BabelTests.edgeTick()); const p3 = await where(); ok('its stairs go up to a floor that has books', p3.F - p0.F === 1n && p3.here, { up: Number(p3.F - p0.F) });
    await put({ x: 30, rail: -3, y: 0.5 }); await page.evaluate(() => { BabelTests.pl.chose = true; }); await sim(400, 0, 0, 0); await page.evaluate(() => BabelTests.edgeTick()); const p4 = await where(); ok('falling back down from there you land on the ground next to the empty galleries, alive', p4.F === p0.F && !p4.here && Math.abs(p4.y) < 0.02 && await page.evaluate(() => !BabelTests.pl.dead && BabelTests.edgeAt(0, 0) === 3), { y: p4.y.toFixed(2) });
    await freeze(false); await mark(); await page.evaluate(() => BabelTests.quickBook('last', 0, null)); await arrived(); await mark(); await page.evaluate(() => { const T = BabelTests, B = T.BM; const r = T.st.recipe; T.setPlace(T.st.floor, B.sAdd(T.st.seg, 2), { b: r.b, df: r.df || 0, ds: (r.ds || 0) + 2 }, [0, 2]); }); await page.waitForTimeout(1500);
    const p5 = await where(); await boot(); await page.waitForFunction(() => BabelTests.EDGE.info && !BabelTests.EDGE.req); await page.waitForTimeout(500); const p6 = await where(); ok('after closing and reopening in an empty gallery you are still there', p5.S === p0.S + 2n && p6.F === p5.F && p6.S === p5.S && !p6.here, { segments: Number(p6.S - p5.S) });
    await freeze(false);
  }
  // ---- 4. end walls and ceiling, both galleries, walking and sprinting
  if (part('walls')) {
    for (const [k, side, yaw, dir] of [['mid|high', 0, -Math.PI / 2, 1], ['mid|low', 0, Math.PI / 2, -1], ['mid|high', 1, -Math.PI / 2, 1], ['mid|low', 1, Math.PI / 2, -1], ['top|high', 0, -Math.PI / 2, 1], ['bottom|low', 1, Math.PI / 2, -1]]) {
      await quick(k, side); await freeze(true); const p0 = await where(); let worst = 0;
      for (const sprint of [false, true]) for (const lane of [0.45, 1.4, 2.2]) { await put({ x: dir > 0 ? 58 : 6, rail: lane, y: 0.03 }); await page.evaluate(v => { BabelTests.pl.sprint = v; }, sprint); await sim(sprint ? 260 : 420, 0, -1, yaw); const p = await page.evaluate(() => BabelTests.st.x); worst = dir > 0 ? Math.max(worst, p) : Math.min(worst || p, p); }
      await page.evaluate(() => { BabelTests.pl.sprint = false; }); const p1 = await where();
      ok(`end wall holds: ${k}, ${side ? 'right' : 'left'} gallery, walking and sprinting in 3 lanes`, p1.S === p0.S && p1.F === p0.F && (dir > 0 ? worst < 63.78 && worst > 63.7 : worst > 0.22 && worst < 0.3), { closest: worst.toFixed(2) }); await freeze(false);
    }
    { let left = 0; const from = []; for (const [k, side] of [['mid|high', 0], ['bottom|low', 1], ['top|high', 1]]) { await quick(k, side); await freeze(true); await page.evaluate(() => BabelTests.edgeTick()); const p0 = await where(); // pushed around from inside the stone: never comes out on the far side
        for (const dx of [0.1, 3, 30]) for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { await put({ x: k.includes('high') ? 64.01 + dx - 64.01 * 0 : -dx, rail: 1.4, y: 0.03 }); await page.evaluate(() => { const st = BabelTests.st; st.x = Math.min(64.0, Math.max(0.001, st.x)); }); await sim(30, 0, -1, yaw); const p = await where(); if (!p.here || p.S !== p0.S) { left++; from.push([k, dx, yaw.toFixed(1)]); } } await freeze(false); }
      ok('started inside the end wall and walking any way: never outside the library', left === 0, from.slice(0, 4)); }
    await quick('top|mid', 0); await freeze(true); let p0 = await where(), top = 0; for (const z of [1.4, 0.45, -1.5]) { await put({ x: 30, rail: z, y: z < 0 ? 0.03 : 0.03 }); if (z < 0) continue; for (let i = 0; i < 3; i++) { await page.evaluate(() => BabelTests.jump()); for (let j = 0; j < 12; j++) { await sim(3, 0, 0); top = Math.max(top, await page.evaluate(() => BabelTests.st.y)); } } }
    let p1 = await where(); ok('the ceiling above the top floor holds', p1.F === p0.F && top < 2.3, { highest: top.toFixed(2), ceiling: 4.0 }); await freeze(false);
    // in the chasm, falling along the end wall and pushing at it all the way
    await quick('mid|high', 0); await freeze(true); p0 = await where(); await put({ x: 63.5, rail: -3, y: 1.5 }); await page.evaluate(() => { BabelTests.pl.chose = true; }); await sim(300, 0, -1, -Math.PI / 2); p1 = await where(); ok('falling along the end wall and pushing at it: still inside', p1.S === p0.S && p1.F < p0.F - 5n && p1.here, { x: p1.x.toFixed(2), floorsFallen: Number(p0.F - p1.F) }); await freeze(false);
  }
  // ---- 5. the stairwell works everywhere, also where it sticks out past the end of the corridor; at the top floor it is closed
  if (part('stairs')) {
    const climb = async side => { // up the first flight, across the landing, up the second (the right gallery is the same, turned round)
      const L = await page.evaluate(() => BabelTests.G.segLen), t = side ? Math.PI : 0; await put({ x: side ? L + 0.4 : -0.4, z: side ? 19.3 : -19.3, y: 0.03, pitch: 0 }); // starts in the part of the stairwell that lies past the segment's own end
      await sim(190, 0, -1, t); await sim(55, 1, 0, t); await sim(200, 0, -1, t + Math.PI); };
    for (const [k, side, up] of [['mid|mid', 0, 1n], ['mid|low', 0, 1n], ['mid|high', 1, 1n], ['bottom|low', 0, 1n], ['bottom|high', 1, 1n], ['top|mid', 0, 0n], ['top|low', 0, 0n], ['top|high', 1, 0n]]) {
      await quick(k, side); await freeze(true); await page.evaluate(() => BabelTests.edgeTick()); const p0 = await where(); await climb(side); const p1 = await where();
      ok(`stairs at ${k}, ${side ? 'right' : 'left'} gallery: ${up ? 'one floor up' : 'closed, nothing above'}`, p1.F - p0.F === up && p1.here && (k.includes('mid|mid') || k === 'top|mid' || p1.S === p0.S) && (up ? true : p1.y < 2.4 && p1.y > 2), { floorsUp: Number(p1.F - p0.F), y: p1.y.toFixed(2), x: p1.x.toFixed(2) }); await freeze(false); }
  }
  // ---- 6. the bottom catches a fall
  if (part('fall')) {
    const drop = async (floors, x, z, side) => { await quick('bottom|' + (x > 60 ? 'high' : x < 4 ? 'low' : 'mid'), side); const bot = await where(); await mark(); await page.evaluate(n => { const T = BabelTests; T.teleport(T.BM.sAdd(T.st.floor, n), T.st.seg, T.st.z < 0 ? 0 : 1, null, null); }, floors); await arrived(); await freeze(true);
      await put({ x, rail: z, y: 0.5 }); await page.evaluate(() => { BabelTests.pl.chose = true; document.getElementById('toast').textContent = ''; }); let y = 0, sp = 0; for (let i = 0; i < 400; i++) { const r = await page.evaluate(() => { const T = BabelTests, v = -T.pl.vy; T.sim(6, 0, 0); return { v, g: T.pl.ground, dead: !!T.pl.dead, y: T.st.y, t: document.getElementById('toast').textContent }; }); sp = Math.max(sp, r.v); if (r.dead || (r.g && !r.dead)) { y = r.y; break; } }
      return { bot, y, sp }; };
    for (const [n, side] of [[1, 0], [3, 1]]) { const r = await drop(n, 30, -4, side), w = await where(), t = await page.evaluate(() => ({ t: document.getElementById('toast').textContent, dead: !!BabelTests.pl.dead })); ok(`a drop of ${n} floor${n > 1 ? 's' : ''} lands on the ground in the chasm, alive`, w.F === r.bot.F && w.S === r.bot.S && Math.abs(r.y) < 0.01 && !t.dead && Math.abs(w.z) < 15.2, { y: r.y.toFixed(3), speed: r.sp.toFixed(1) }); 
      await sim(500, 0, -1, side ? 0 : Math.PI); const w2 = await where(); ok('and the ground carries you across the chasm to the other railing', Math.sign(w2.z) !== Math.sign(w.z) && Math.abs(w2.y) < 0.01 && w2.F === w.F, { z: w2.z.toFixed(1) }); await freeze(false); }
    for (const [n, x] of [[40, 30], [60, 63.7], [60, 0.3]]) { const r = await drop(n, x, -3, 0), t = await page.evaluate(() => ({ t: document.getElementById('toast').textContent, dead: !!BabelTests.pl.dead })); await freeze(false); await page.waitForTimeout(1300); const w = await where(), t2 = await page.evaluate(() => document.getElementById('toast').textContent), day = await page.evaluate(() => document.getElementById('wDay').textContent);
      ok(`a fall of ${n} floors${x > 60 || x < 4 ? ' down the end wall' : ''} ends on the ground: dead, then awake in a bed on the bottom floor`, t.dead && /hit the ground/.test(t.t) && /wake in a bed on the bottom floor/.test(t2) && w.F === r.bot.F && w.S === r.bot.S && Math.abs(w.z) > 18.3 && w.here && !w.down, { speed: r.sp.toFixed(0), day, z: w.z.toFixed(1) }); }
    const r = await drop(40, 30, -3, 0); await mark(); await page.evaluate(() => { const T = BabelTests; T.teleport(T.BM.S(5), T.BM.S(5), 0, null, null); }); await freeze(false); await page.waitForTimeout(1300); const w = await where(); ok('teleporting away in the moment of death: no waking up somewhere else', w.F === 5n && w.S === 5n);
  }
  // ---- 7. the map: taps on the edge line and past it land on the exact edge
  if (part('map')) {
    const pickGo = async (fx, fy, mode) => { const b = await (await page.$(mode === '3d' ? '#map3' : '#mapC')).boundingBox(); await page.evaluate(() => { BabelTests.mp.sel = null; }); await tap(b.x + fx, b.y + fy); await page.waitForFunction(() => !!BabelTests.mp.sel); const info = await page.evaluate(() => document.getElementById('mapInfo').textContent); await mark(); await tapEl('#mGoHere'); await arrived(); return info; };
    const openAt = async (side, whole, pct) => { if (await page.evaluate(() => document.getElementById('map').classList.contains('hidden'))) await tapEl('#bMap'); await mapOpen(); await tapEl(side ? '#mSide1' : '#mSide0'); await tapEl('#m2d'); await tapEl(whole ? '#mAll' : '#mMe'); await page.waitForTimeout(200); await mapOpen(); return page.evaluate(() => { const c = document.getElementById('mapC'); return { w: c.clientWidth, h: c.clientHeight, R: BabelTests.mp.olDrawn }; }); };
    let m = await openAt(0, true); await page.screenshot({ path: path.join(__dirname, 'shots/edges-map-whole.png') });
    ok('the whole-library map draws the real shape: as tall as it is wide', m.R && Math.abs((m.R[0][1] - m.R[0][0]) / (m.R[0][3] - m.R[0][2]) - 1) < 0.01, m.R && m.R.slice(0, 4).map(r => r.map(v => +v.toFixed(1))));
    const box = R => R.reduce((a, r) => ({ y0: Math.min(a.y0, r[2]), y1: Math.max(a.y1, r[3]), x0: Math.min(a.x0, r[0]), x1: Math.max(a.x1, r[1]) }), { y0: 9e9, y1: -9e9, x0: 9e9, x1: -9e9 });
    // [where, x and y from the middle of the map, the edges it must land on, does the map say so before you go]
    const cases = [['the right edge', b => [b.x1 - 3, 20], 'high', 1], ['the left edge, just outside', b => [b.x0 - 6, -40], 'low', 1], ['the top edge, just inside', b => [25, b.y0 + 5], 'top', 1], ['the bottom edge, just outside', b => [-30, b.y1 + 5], 'bottom', 1], ['the top right corner, inside', b => [b.x1 - 7, b.y0 + 5], 'top high', 1], ['the bottom left corner, outside', b => [b.x0 - 2, b.y1 + 6], 'bottom low', 1], ['the shaded part, far right', b => [b.x1 + 40, 60], 'high', 0], ['the shaded part, far above', b => [-10, b.y0 - 40], 'top', 0], ['the middle of the wall', b => [30, 55], '', 0]];
    for (const [n, xy, want, says] of cases) { const side = want.includes('top') ? 1 : 0, m = await openAt(side, true), [x, y] = xy(box(m.R)), info = await pickGo(m.w / 2 + x, m.h / 2 + y), w = await where(), hit = want.split(' ').every(q => q === 'high' ? !w.high && w.S > 0n : q === 'low' ? !w.low && w.S < 0n : q === 'top' ? !w.up && w.F > 0n : q === 'bottom' ? !w.down && w.F < 0n : w.up && w.down && w.high && w.low);
      ok('map tap on ' + n + (want ? ': lands on the exact edge' : ': an ordinary place'), w.here && hit && w.side === side && /on the edge/.test(info) === !!says, { floor: brief(w.F), segment: brief(w.S), said: (info.match(/on the edge.*/) || [''])[0] }); }
    // close up at a corner: a tap hits one segment exactly; the places past the end are not drawn
    await quick('top|high', 0); m = await openAt(0, false); await page.screenshot({ path: path.join(__dirname, 'shots/edges-map-corner.png') });
    const px = await page.evaluate(() => { const c = document.getElementById('mapC'), k = c.width / c.clientWidth, g = c.getContext('2d'), cs = Math.pow(10, -BabelTests.mp.z), ox = c.clientWidth / 2 - BabelTests.mp.oS * cs, oy = c.clientHeight / 2 + BabelTests.mp.oF * cs, at = (s, f) => { const d = g.getImageData((ox + s * cs + cs * 0.28) * k, (oy - f * cs + cs * 0.28) * k, 1, 1).data; return d[0]; }; return { in: [at(-2, 0), at(-3, -2), at(-1, -4)], out: [at(1, 0), at(2, -3), at(0, 1), at(-3, 2), at(3, 3)], cs }; });
    ok('close up, the map draws only the segments that exist', px.in.every(v => v > 222) && px.out.every(v => v < 221), px);
    const bb = await (await page.$('#mapC')).boundingBox(); { const cs = px.cs, os = await page.evaluate(() => BabelTests.mp.oS); const tx = m.w / 2 + (-3 - os) * cs, ty = m.h / 2 + 2 * cs; const p0 = await where(); await pickGo(tx, ty); const w = await where(); ok('close up, a tap 3 segments in and 2 floors down lands exactly there', w.S === p0.S - 3n && w.F === p0.F - 2n, { dS: Number(w.S - p0.S), dF: Number(w.F - p0.F) }); }
    await quick('top|high', 0); m = await openAt(0, false); { const p0 = await where(), os = await page.evaluate(() => BabelTests.mp.oS); await pickGo(m.w / 2 + (4 - os) * px.cs, m.h / 2 + 3 * px.cs); const w = await where(); ok('close up, a tap 4 segments past the end lands on the last segment of that floor', w.S === p0.S && w.F === p0.F - 3n && !w.high, { dS: Number(w.S - p0.S), dF: Number(w.F - p0.F) }); }
    // 3D map: the same edges on both walls
    await openAt(0, true); await tapEl('#m3d'); await tapEl('#mAll'); await page.waitForTimeout(2500); await page.screenshot({ path: path.join(__dirname, 'shots/edges-map-3d.png') }); await page.evaluate(() => { while (BabelTests.navStack.length) BabelTests.goBack(); document.getElementById('m2d').click(); });
    // typed numbers past the end
    const typed = async (f, s) => { await tapEl('#bMap'); await mapOpen(); await tapEl('#mGoTo'); await page.evaluate(([f, s]) => { const big = n => (n < 0 ? '-' : '') + '9'.repeat(Math.abs(n)); document.getElementById('gFloor').value = typeof f === 'string' ? f : big(f); document.getElementById('gSeg').value = typeof s === 'string' ? s : big(s); }, [f, s]); await mark(); await tapEl('#gGo'); await arrived(); return where(); };
    let w = await typed(1300000, '12'); ok('typing a floor far past the top lands on the top floor, same segment', w.here && !w.up && w.S === 12n && w.F > 0n, { floor: brief(w.F) }); w = await typed('-7', -1400000); ok('typing a segment far past the low end lands on the last one of that floor', w.here && !w.low && w.F === -7n && w.S < 0n, { segment: brief(w.S) }); w = await typed('1,234', '-5678'); ok('typing an ordinary place lands exactly there', w.F === 1234n && w.S === -5678n);
  }
  // ---- 8. odds and ends: a place saved outside the library, the dev camera, no edges far away
  if (part('misc')) {
    await quick('mid|high', 0); await mark(); await page.evaluate(() => { const T = BabelTests, B = T.BM; T.setPlace(T.st.floor, B.sAdd(T.st.seg, 5000), T.st.recipe); }); await page.waitForFunction(() => /outside the library/.test(document.getElementById('toast').textContent)); await page.waitForFunction(() => BabelTests.EDGE.info && !BabelTests.EDGE.req);
    let w = await where(); ok('a place saved past the end: you are brought to the nearest place inside', w.here && !w.high && w.F === 0n, { segment: brief(w.S) });
    await quick('mid|high', 0); await freeze(true); await page.evaluate(() => { document.getElementById('dFly').click(); }); await sim(300, 0, -1, -Math.PI / 2); await freeze(false); await page.waitForTimeout(400);
    let b = await page.evaluate(() => { const b = document.getElementById('outsideLib'); return !!b && !b.classList.contains('hidden'); }); w = await where(); ok('the dev camera can leave through the wall, and the screen says "Outside the library"', b && !w.here, { segmentsPast: await page.evaluate(() => BabelTests.EDGE.oS) }); await shot('outside');
    await page.evaluate(() => { document.getElementById('dFly').click(); }); await page.waitForFunction(() => BabelTests.EDGE.info && !BabelTests.EDGE.req && BabelTests.edgeStat(0, 0) > 0); w = await where(); b = await page.evaluate(() => { const b = document.getElementById('outsideLib'); return !!b && !b.classList.contains('hidden'); }); ok('landing the dev camera outside brings you back in', w.here && !w.high && !b);
    const far = await page.evaluate(() => { const T = BabelTests; T.teleport(T.BM.S(3), T.BM.S(4), 0, null, null); T.edgeTick(); return { any: T.EDGE.any, grp: !!T.EDGE.grp, info: T.EDGE.info }; }); ok('in the middle of the library there is no stone at all', !far.any && !far.grp && far.info.all, far);
    ok('the menu explains the end of the library', /1,025 on shelf 1 of the left gallery/.test(await page.evaluate(() => BabelTests.edgeFacts())), await page.evaluate(() => BabelTests.edgeFacts()));
    // reload next to an edge: same place, edges there at once
    await quick('bottom|low', 1); await page.waitForTimeout(900); const p0 = await where(); await boot(); await page.waitForFunction(() => BabelTests.EDGE.info && !BabelTests.EDGE.req); w = await where(); ok('after closing and reopening you are in the same edge place', w.F === p0.F && w.S === p0.S && w.side === 1 && !w.down && !w.low);
  }
  // ---- 9. pictures of every edge, near and far
  if (part('shots')) {
    const P2 = Math.PI / 2; await freeze(false);
    await quick('bottom|mid', 0); await freeze(true); await shot('bottom-standing', { x: 30, z: -12, y: 0.01, yaw: P2, pitch: -0.1 }); await shot('bottom-stairwell', { x: 0.75, z: -19.0, y: 0.03, yaw: 0, pitch: -0.45 }); await freeze(false);
    await mark(); await page.evaluate(() => { const T = BabelTests; T.teleport(T.BM.sAdd(T.st.floor, 12), T.st.seg, 0, null, null); }); await arrived(); await freeze(true); await shot('bottom-from-12-floors-up', { x: 30, z: -14.2, y: 1.2, yaw: Math.PI, pitch: -1.1 }); await freeze(false);
    await quick('top|mid', 0); await freeze(true); await shot('top-ceiling', { x: 30, z: -16.2, y: 0.03, yaw: Math.PI, pitch: 0.42 }); await freeze(false);
    await mark(); await page.evaluate(() => { const T = BabelTests; T.teleport(T.BM.sAdd(T.st.floor, -12), T.st.seg, 0, null, null); }); await arrived(); await freeze(true); await shot('top-from-12-floors-down', { x: 30, z: -14.2, y: 1.2, yaw: Math.PI, pitch: 1.0 }); await freeze(false);
    await quick('mid|high', 0); await freeze(true); await shot('end-wall', { x: 48, z: -16.9, y: 0.03, yaw: -P2 - 0.28, pitch: 0.02 }); await freeze(false);
    await mark(); await page.evaluate(() => { const T = BabelTests; T.teleport(T.st.floor, T.BM.sAdd(T.st.seg, -6), 0, null, null); }); await arrived(); await freeze(true); await shot('end-wall-from-6-segments', { x: 48, z: -15.7, y: 0.03, yaw: -P2 - 0.1, pitch: 0 }); await freeze(false);
    await quick('bottom|high', 0); await freeze(true); await shot('corner', { x: 50, z: -10, y: 0.01, yaw: -P2 - 0.5, pitch: 0.12 }); await freeze(false);
    await quick('mid|low', 0); await freeze(true); await shot('stairwell-at-the-end', { x: 0.9, z: -18.9, y: 0.03, yaw: 0.35, pitch: 0.1 }); await freeze(false);
    await mark(); await page.evaluate(() => BabelTests.quickBook('last', 0, null)); await arrived(); await freeze(true); const sx = await page.evaluate(() => BabelTests.slotXof(1024, 0));
    await shot('last-book', { x: sx - 1.5, z: -15.75, y: 0.03, yaw: -0.25, pitch: 0.5 }); await shot('last-segment-end', { x: 14, z: -16.4, y: 0.03, yaw: P2 + 0.35, pitch: 0.08 }); await shot('last-segment-chasm', { x: 40, z: -15.7, y: 0.03, yaw: Math.PI + 0.9, pitch: 0.15 }); await freeze(false);
  }
  const e = await errBar(); ok('no error on screen', !e, e); ok('0 console errors', errors.length === 0, errors.slice(0, 5).join(' | '));
  const line = `${out.length - fails}/${out.length} passed in ${((Date.now() - t0) / 1000).toFixed(0)} s` + (ONLY ? ' (parts: ' + ONLY.join(', ') + ')' : ''); console.log(line); fs.writeFileSync(path.join(__dirname, 'edges-results' + (ONLY ? '-' + ONLY.join('-') : '') + '.txt'), out.join('\n') + '\n' + line + '\n');
  await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(2); });
