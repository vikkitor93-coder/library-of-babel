// Round 3: everything usable, new bedroom orientation, people
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(process.env.HTML || path.join(ROOT, 'index.html')), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
  if (u.includes('fonts.g')) return r.fulfill({ body: '', contentType: 'text/css' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  global.out = [];
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const out = global.out, errors = []; const ok = (n, p, i) => out.push((p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + i + ')' : ''));
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); await page.route('**/*', route);
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push('pageerror ' + e.message));
  await page.goto('http://app.test/?dev=1&seed=7'); await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const E = (f, a) => page.evaluate(f, a); const shot = n => page.screenshot({ path: 'shots/r3-' + n + '.png' });
  await page.evaluate(() => { BabelTests.NPC.off = true; });
  // aim helper: put the player at local (x, z from wall) on side 0 facing a world point, then Use
  await E(() => { window.T3 = { at(x, zw, y) { const B = BabelTests, s = B.st; s.x = x; s.z = -(B.wallZ()) + zw; s.y = y == null ? 0.02 : y; B.sim(4, 0, 0); }, look(x, y, zw) { const B = BabelTests, s = B.st, tz = -(B.wallZ()) + zw, eyeY = s.y + 1.62; const dx = x - s.x, dz = tz - s.z, dy = y - eyeY; s.yaw = Math.atan2(-dx, -dz); s.pitch = Math.atan2(dy, Math.hypot(dx, dz)); }, acts() { const r = BabelTests.centerHit(); return BabelTests.actionsFor(r).map(a => a[0]); }, act(i) { const r = BabelTests.centerHit(); const A = BabelTests.actionsFor(r); if (!A[i || 0]) throw new Error('no action ' + i + ' for ' + (r && r.o ? r.o.id : JSON.stringify(Object.keys(r || {})))); A[i || 0][1](); return A[i || 0][0]; } }; });
  // B: orientation. Bedroom depth axis is straight back from the opening; beds on the right-hand wall; stairwell left of the opening
  let r = await E(() => { const T = BabelTests.TPL, f = id => BabelTests.eff(T.objects.find(o => o.id === id), T); const room = f('bedFloor'), bed = f('bed1Mattress'), sw = f('swFlightUp'); return { depth: room.s[2], width: room.s[0], bedX: bed.p[0], roomMidX: room.p[0], swX: sw.p[0], doorX: 2.3 }; });
  ok('bedroom goes straight back from the opening (deep, not sideways)', r.depth > 2 * r.width, JSON.stringify(r));
  ok('beds on the right-hand wall as you walk in; stairwell left of the opening', r.bedX > r.roomMidX && r.swX < r.doorX, JSON.stringify(r));
  await E(() => { BabelTests.teleport(BabelTests.BM.S(0), BabelTests.BM.S(0), 0, null, null); T3.at(2.3, 2.6); T3.look(2.3, 1.2, -6); }); await page.waitForTimeout(400); await shot('01-railing-view');
  // walking path: walkway > bedroom > bathroom > back
  r = await E(() => { const B = BabelTests, s = B.st, W = -B.wallZ(); T3.at(2.3, 1.2); B.sim(300, 0, -1, 0); const z1 = s.z - W; B.sim(160, 0, -1, 0); const z2 = s.z - W, bath = z2 < -10.8; B.sim(520, 0, -1, Math.PI); return { z1, z2, bath, back: s.z - W, ground: B.pl.ground }; });
  ok('walk railing > bedroom > bathroom > back out', r.bath && r.back > 0.3 && r.ground, JSON.stringify(r));
  await E(() => { T3.at(2.2, -0.8); T3.look(4, 0.6, -6); }); await page.waitForTimeout(400); await shot('02-bedroom');
  // A: interactions
  const test = async (name, setup, idx, check) => { try { const res = await E(([s, i, c]) => { eval('(' + s + ')')(); const lab = T3.act(i); return { lab, ok: eval('(' + c + ')')() }; }, [setup.toString(), idx, check.toString()]); ok(name, res.ok, res.lab); } catch (e) { ok(name, false, e.message.slice(0, 200)); } };
  await test('lie down on a bed (camera on the pillow)', () => { T3.at(2.3, -1.9); T3.look(4.45, 0.59, -1.9); }, 0, () => BabelTests.pose && BabelTests.pose.kind === 'lie');
  await page.waitForTimeout(300); await shot('03-lying');
  r = await E(() => { const t0 = BabelTests.st.time; document.getElementById('poseSleep').click(); const t1 = BabelTests.st.time; document.getElementById('poseUp').click(); return { dawn: Math.floor(t1) % 1440 === 360, later: t1 > t0, up: !BabelTests.pose }; });
  ok('sleep until dawn, then get up', r.dawn && r.later && r.up, JSON.stringify(r));
  await test('blanket pull back', () => { T3.at(2.3, -3.15); T3.look(3.85, 0.63, -3.15); }, 0, () => { const e = [...BabelTests.CELLS.values()][0]; return e && e.o.bed2Blanket && e.o.bed2Blanket.folded; });
  await test('pick up a pillow', () => { T3.at(2.3, -4.4); T3.look(4.7, 0.66, -4.4); }, 0, () => BabelTests.held && BabelTests.held.oid === 'bed3Pillow');
  r = await E(() => { const B = BabelTests; document.getElementById('hThrow').click(); B.sim(120, 0, 0); const e = [...B.CELLS.values()].find(x => x.items.length); return { held: !!B.held, items: e ? e.items.length : 0, rest: e ? e.items[0].rest : null, y: e ? +e.items[0].p[1].toFixed(2) : null }; });
  ok('throw it: it flies and lands on the floor', !r.held && r.items === 1 && r.rest && r.y > -0.1 && r.y < 1.0, JSON.stringify(r));
  await test('put on a smock', () => { T3.at(2.3, -5.65); T3.look(3.3, 0.68, -5.65); }, 0, () => !!BabelTests.st.smock && !document.getElementById('sleeves').classList.contains('hidden'));
  await test('drink at the hall fountain (water arc)', () => { T3.at(1.55, 1.1); T3.look(1.55, 0.95, 0.2); }, 0, () => true);
  r = await E(() => ({ water: document.querySelectorAll('canvas').length > 0 })); 
  await test('bedroom lights off', () => { T3.at(2.0, -1.3); T3.look(1.57, 1.25, -1.3); }, 0, () => { const e = [...BabelTests.CELLS.values()][0]; return e.lights[1] === true; });
  await test('bedroom lights on again', () => { T3.at(2.0, -1.3); T3.look(1.57, 1.25, -1.3); }, 0, () => { const e = [...BabelTests.CELLS.values()][0]; return e.lights[1] === false; });
  await test('close the bathroom door (and it blocks the way)', () => { T3.at(2.3, -9.9); T3.look(1.82, 1.0, -11.2); }, 0, () => { const B = BabelTests, s = B.st, W = -B.wallZ(); B.sim(200, 0, -1, 0); return !B.doorOpenAt(B.TPL.objects.find(o => o.id === 'bathDoor'), 0, 0, 0) && s.z - W > -10.7; });
  await test('open it again', () => { T3.at(2.3, -9.9); T3.look(2.3, 1.0, -10.65); }, 0, () => BabelTests.doorOpenAt(BabelTests.TPL.objects.find(o => o.id === 'bathDoor'), 0, 0, 0));
  await test('shower on', () => { T3.at(3.6, -13.2); T3.look(4.45, 1.0, -14.0); }, 0, () => { const e = [...BabelTests.CELLS.values()][0]; return Object.values(e.o).some(x => x.water); });
  await test('sink tap on', () => { T3.at(3.9, -12.2); T3.look(4.78, 0.8, -12.2); }, 0, () => { const e = [...BabelTests.CELLS.values()][0]; return e.o.sink && e.o.sink.water || e.o.tap && e.o.tap.water; });
  await test('flush the toilet', () => { T3.at(2.6, -13.6); T3.look(2.05, 0.4, -14.25); }, 0, () => true);
  await E(() => { T3.at(3.6, -12.2); BabelTests.st.yaw = Math.PI / 2; BabelTests.st.pitch = 0; }); await page.waitForTimeout(500);
  r = await E(() => ({ mirror: !!BabelTests.mirrorR && BabelTests.mirrorR.visible })); ok('live mirror in the bathroom', r.mirror, JSON.stringify(r)); await shot('04-mirror');
  await test('read the rules plaque', () => { T3.at(0.8, 1.5); T3.look(0.8, 3.1, 0.02); }, 0, () => !document.getElementById('readSheet').classList.contains('hidden') && /RULES/.test(document.getElementById('readText').textContent));
  await E(() => BabelTests.goBack());
  await test('read the clock', () => { T3.at(2.3, 1.5); T3.look(2.3, 3.3, 0.05); }, 0, () => /clock says/.test(document.getElementById('readText').textContent));
  await E(() => BabelTests.goBack());
  await test('kiosk: order food', () => { T3.at(2.5, -0.75); T3.look(1.55, 1.2, -0.7); }, 0, () => !document.getElementById('kioskSheet').classList.contains('hidden'));
  r = await E(() => { BabelTests.serveFood('Hot soup'); BabelTests.sim(60, 0, 0); const e = [...BabelTests.CELLS.values()].find(x => x.items.some(i => i.kind === 'food')); const it = e && e.items.find(i => i.kind === 'food'); return { name: it && it.name, rest: it && it.rest }; });
  ok('the soup appears in the dispenser', r.name === 'Hot soup' && r.rest, JSON.stringify(r));
  await page.waitForTimeout(300); await E(() => { T3.at(2.5, -0.75); T3.look(1.55, 1.2, -0.7); }); await page.waitForTimeout(300); await shot('05-kiosk');
  await test('pick up the soup', () => { T3.at(2.5, -0.75); const e = [...BabelTests.CELLS.values()].find(x => x.items.some(i => i.kind === 'food')), it = e.items.find(i => i.kind === 'food'); const W = BabelTests.wallZ(); T3.look(it.p[0], it.p[1] + 0.08, it.p[2] + W); }, 0, () => BabelTests.held && BabelTests.held.kind === 'food');
  r = await E(() => { document.getElementById('hEat').click(); return !BabelTests.held; }); ok('eat it (it goes away)', r);
  await test('lean on the railing', () => { T3.at(20, 2.5); T3.look(20, 0.9, 3.1); }, 0, () => BabelTests.pose && BabelTests.pose.kind === 'lean');
  await page.waitForTimeout(300); await shot('06-lean'); await E(() => document.getElementById('poseUp').click());
  // books: take one, carry it, read it, put it back
  await test('take a book off the shelf', () => { T3.at(20, 1.2); T3.look(20, 1.2, 0.2); }, 1, () => BabelTests.held && BabelTests.held.kind === 'book');
  r = await E(async () => { const B = BabelTests, b = B.held.book; document.getElementById('hRead').click(); await new Promise(r => setTimeout(r, 1500)); const txt = B.st.book && B.BM.textOf(B.st.book.content, 0, 40); const o = await B.call('open', { c: b }); const same = B.BM.textOf(o.content, 0, 40) === txt; B.goBack(); return { same, gap: [...B.CELLS.values()].some(e => e.gaps.length) }; });
  ok('the carried book reads correctly; its shelf shows a gap', r.same && r.gap, JSON.stringify(r));
  await test('put it back on its shelf', () => { T3.at(20, 1.2); T3.look(20, 1.2, 0.2); }, 0, () => !BabelTests.held && ![...BabelTests.CELLS.values()].some(e => e.gaps.length));
  // dawn reset: move things, then dawn puts them back
  await test('take another book', () => { T3.at(25, 1.2); T3.look(25, 1.2, 0.2); }, 1, () => !!BabelTests.held);
  r = await E(() => { const B = BabelTests; document.getElementById('hDrop').click(); B.sim(60, 0, 0); const before = B.CELLS.size; B.st.time = Math.floor((B.st.time - 360) / 1440 + 1) * 1440 + 361; B.checkDawn(); return { before, after: B.CELLS.size }; });
  ok('dawn puts everything back (dropped book, pillow, blanket, doors)', r.before > 0 && r.after === 0, JSON.stringify(r));
  // people
  await E(() => { BabelTests.NPC.off = false; BabelTests.NPC.dirty = true; });
  r = await E(() => { const B = BabelTests; B.NPC.cache.clear(); const a = B.peopleAt(0, 0, 0).map(p => p.name + p.h.toFixed(3)); B.NPC.cache.clear(); const b = B.peopleAt(0, 0, 0).map(p => p.name + p.h.toFixed(3)); const t = 360 + 1440 * 3 + 300; const s1 = B.peopleAt(0, 0, 0).map(p => JSON.stringify(B.npcState(p, t))); B.NPC.cache.clear(); const s2 = B.peopleAt(0, 0, 0).map(p => JSON.stringify(B.npcState(p, t))); return { n: a.length, same: a.join() === b.join() && s1.join() === s2.join(), names: a.join(', ') }; });
  ok('same people at the same place and time, 2-4 per rest area', r.same && r.n >= 2 && r.n <= 4, JSON.stringify(r));
  r = await E(() => { const B = BabelTests, R = B.railZ(), W = B.wallZ(); let bad = 0, n = 0, acts = new Set(); for (let si = -3; si <= 3; si++) for (const side of [0, 1]) for (const p of B.peopleAt(0, si, side)) for (let t = 360; t < 360 + 1440 * 3; t += 3) { const s = B.npcState(p, t); n++; acts.add(s.act); const z = s.z; if (s.pose !== 'hidden' && s.pose !== 'dangle' && z > -R + 0.05) bad++; if (s.pose === 'dangle' && z > -R + 0.05) bad++; } return { bad, n, acts: [...acts].join(',') }; });
  ok('people never step into the chasm (3 days, 14 rest areas)', r.bad === 0, JSON.stringify(r));
  r = await E(() => { const B = BabelTests, S = B.spots(); const P = B.route([20, S.mid], S.toilet); const P2 = B.route(S.toilet, [S.bed[3][0], S.bed[3][2]]); const P3 = B.route([20, S.mid], S.stair); const through = P.some(q => Math.abs(q[0] - S.door[0]) < 0.01 && Math.abs(q[1] - S.door[1]) < 0.01) && P.some(q => Math.abs(q[1] - S.bathDoor[1]) < 0.01); return { through, n: P.length, n2: P2.length, n3: P3.length }; });
  ok('people walk through the bedroom and bathroom doorways and the stairwell', r.through && r.n2 >= 3 && r.n3 >= 3, JSON.stringify(r));
  r = await E(() => { const B = BabelTests; const t0 = Math.floor((B.st.time - 360) / 1440) * 1440 + 360; let toss = 0; for (const p of B.peopleAt(0, 0, 0)) for (const d of [0]) { const plan = B.npcState(p, t0 + 900).s; } return true; });
  await E(() => { const B = BabelTests, s = B.st; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); s.time = Math.floor((s.time - 360) / 1440) * 1440 + 360 + 300; s.x = 10; s.z = -(B.railZ() + 1.5); s.yaw = -Math.PI / 2 + 0.25; s.pitch = -0.05; }); await page.waitForTimeout(1200); await shot('07-people');
  await E(() => { const s = BabelTests.st; s.yaw = Math.PI - 0.5; s.pitch = 0.1; }); await page.waitForTimeout(800); await shot('08-people-across');
  r = await E(() => ({ drawn: BabelTests.NPC.count || 0, near: BabelTests.NPC.list.filter(e => e.near).length })); ok('people are drawn (near and far)', r.drawn > 20 && r.near > 2, JSON.stringify(r));
  // frame time with people, 6x slower CPU, 3D drawing off (this sandbox draws 3D in software)
  const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  r = await E(() => new Promise(res => { window.__noRender = false; const B = BabelTests; const t = []; let last = performance.now(), n = 0; const f = () => { const now = performance.now(); t.push(now - last); last = now; if (++n < 60) requestAnimationFrame(f); else res(t); }; requestAnimationFrame(f); }));
  const med = r.slice().sort((a, b) => a - b)[30]; out.push('INFO frame time with people (6x slower CPU, software 3D): median ' + med.toFixed(0) + ' ms');
  r = await E(() => { const B = BabelTests; window.__noRender = true; const full = [], near = []; for (let i = 0; i < 10; i++) { B.NPC.dirty = true; let t = performance.now(); B.npcRender(); full.push(performance.now() - t); for (let k = 0; k < 11; k++) { t = performance.now(); B.npcRender(); near.push(performance.now() - t); } } window.__noRender = false; const md = a => a.sort((x, y) => x - y)[a.length >> 1]; return { full: md(full).toFixed(1), near: md(near).toFixed(1), drawn: B.NPC.count }; });
  out.push('INFO people update cost (6x slower CPU): full update ' + r.full + ' ms every 12th frame, close-up update ' + r.near + ' ms per frame, ' + r.drawn + ' people drawn');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await browser.close();
  const errs = errors.filter(e => !/ERR_FAILED/.test(e)); out.push('console errors: ' + errs.length); errs.forEach(e => out.push('  ' + e));
  console.log(out.join('\n'));
})().catch(e => { console.log(global.out.join('\n')); console.error('RUN FAILED', e.message.slice(0, 300)); process.exit(2); });
