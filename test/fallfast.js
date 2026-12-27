// "Speed up" while falling: the button after the pause, the way down to the lowest floor, stops that are ordinary places, cheap pictures, no stops.
//   HTML=<abs>/build/index.html tools/locked.sh node test/fallfast.js [parts]     parts: phone,stop,near,top,pc,chip (all when left out); PICS=dir keeps pictures
const { chromium } = require('./node_modules/playwright'), fs = require('fs'), path = require('path');
const HTML = process.env.HTML || path.join(__dirname, '../build/index.html'), NM = path.join(__dirname, 'node_modules'), PICS = process.env.PICS || path.join(__dirname, 'shots'), WANT = (process.argv[2] || 'phone,stop,near,top,pc,chip').split(',');
fs.mkdirSync(PICS, { recursive: true });
let bad = 0; const ok = (n, c, i) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (i != null ? '  ' + (typeof i === 'string' ? i : JSON.stringify(i)) : '')); if (!c) bad++; };
const route = r => { const u = r.request().url(); if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' }); if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' }); if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' }); if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
// a slow graphics chip, as in turn.js: every large picture of the real far view takes long (the simple one a tenth)
function chip(rate) {
  const P = WebGL2RenderingContext.prototype, src = new WeakMap(), len = new WeakMap(), o = {}, G = { vp: [0, 0], prog: null }; for (const k of ['shaderSource', 'attachShader', 'useProgram', 'viewport', 'getExtension', 'getProgramParameter']) o[k] = P[k];
  P.shaderSource = function (s, t) { src.set(s, /uBnd/.test(t) && /uBed/.test(t) && !(/#define FARTAB\b/.test(t) || /inTab true/.test(t) && !/#ifdef FARTAB/.test(t)) ? 2 : /float ed = m/.test(t) ? 1 : 0); return o.shaderSource.call(this, s, t); }; P.attachShader = function (p, s) { len.set(p, Math.max(len.get(p) || 0, src.get(s) || 0)); return o.attachShader.call(this, p, s); };
  P.useProgram = function (p) { G.prog = p; return o.useProgram.call(this, p); }; P.viewport = function (x, y, w, h) { G.vp = [w, h]; return o.viewport.call(this, x, y, w, h); }; P.getExtension = function (n) { return n === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: 0x91B1 } : o.getExtension.call(this, n); }; P.getProgramParameter = function (p, k) { return k === 0x91B1 ? true : o.getProgramParameter.call(this, p, k); };
  for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) { const d = P[k]; P[k] = function (...a) { if (this.canvas.id !== 'gl') return d.apply(this, a); const l = G.prog && len.get(G.prog) || 0, px = G.vp[0] * G.vp[1]; if (l && px > 3000) { const ms = px / 1e6 * rate * (l > 1 ? 1 : 0.1), t = performance.now(); while (performance.now() - t < ms); } return d.apply(this, a); }; }
}
// every picture's time, with what was going on
const watch = () => { window.__f = []; let l = performance.now(); const f = () => { const n = performance.now(), F = window.BabelFall; if (!window.__skip) __f.push([n - l, F && F.on ? (F.blur ? 'blur' : 'real') : 'plain', F && F.on ? +(F.t || 0).toFixed(2) : 0]); l = n; requestAnimationFrame(f); }; f(); };
const shown = id => { const e = document.getElementById(id); return !!e && !e.classList.contains('hidden'); };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errs = [];
  async function open(o) {
    o = o || {}; const c = await b.newContext(o.pc ? { viewport: { width: 1280, height: 800 }, reducedMotion: o.calm ? 'reduce' : 'no-preference' } : { viewport: { width: 360, height: 644 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }), p = await c.newPage();
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (/GL_INVALID|WebGL: |shader error/i.test(m.text())) errs.push(m.text().slice(0, 200)); }); await p.route('**/*', route); if (o.chip) await p.addInitScript(chip, o.chip);
    await p.goto('http://app.test/?seed=7&dev=1'); await ready(p); return p;
  }
  // a picture for the eyes: taking it holds the page up, so it is left out of the times
  const snap = async (p, name) => { await p.evaluate(() => { window.__skip = true; }); await p.screenshot({ path: path.join(PICS, name) }); await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => { window.__skip = false; r(); })))); };
  const ready = async p => { await p.waitForFunction(() => window.BabelFall && window.BabelStart && BabelStart.done && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 300000 }); await p.waitForTimeout(2500); };
  // go to a floor: 'middle', or so many floors above the lowest ('bottom') or the highest floor itself ('top')
  const go = (p, where, up) => p.evaluate(async ([where, up]) => { const T = BabelTests; if (where === 'middle') T.teleport(T.BM.S(0), T.BM.S(0), 0, null, 300); else { const q = await T.call('edgePlace', { row: where, col: 'mid' }), f = T.BM.sAdd(T.BM.sNorm(q.f), up || 0), s = T.BM.sNorm(q.s); T.teleport(f, s, 0, { b: { k: 'g', row: where, col: 'mid' }, df: up || 0, ds: 0 }, 300); } }, [where, up]);
  const fall = async p => { await p.evaluate(() => BabelFall.devFall()); const t0 = Date.now(); await p.waitForFunction(shown, 'ffGo', { timeout: 120000 }); return Date.now() - t0; };
  const state = p => p.evaluate(() => { const T = BabelTests, s = T.st, F = BabelFall; return { on: F.on, blur: F.blur, phase: F.phase, L: F.L, g: T.pl.ground, f: T.pl.falling, y: s.y, x: s.x, z: s.z, rail: T.railZ(), below: T.edgeAt(-1, 0), here: T.edgeAt(0, 0), t: F.t }; });
  const down = async (p, max) => { const t0 = Date.now(); await p.waitForFunction(() => !BabelFall.on, null, { timeout: max || 200000, polling: 200 }); const s = (Date.now() - t0) / 1000; await p.waitForTimeout(2500); return s; };
  const standing = v => v.g && !v.f && v.below === 0 && v.here > 0 && Math.abs(v.y) < 0.1 && Math.abs(Math.abs(v.z) - v.rail + 2) < 0.01;      // on the ground of the chasm, still the 2 m from the railing where the fall began (devFall)
  const times = f => { const by = {}; for (const [d, k] of f) (by[k] || (by[k] = [])).push(d); return Object.fromEntries(Object.entries(by).map(([k, a]) => [k, { n: a.length, median: Math.round(a.slice().sort((x, y) => x - y)[a.length >> 1]), max: Math.round(Math.max(...a)), over150: a.filter(x => x > 150).length }])); };
  // exact whole numbers of the floor, of the amount in the recipe (worked out here, apart from the page's own code) and of the start
  const big = p => p.evaluate(async () => { const T = BabelTests, B = T.BM, r = T.st.recipe, F = (await T.toBigs([T.st.floor]))[0]; return { F: String(F), k: r.b.k, up: r.b.up, e: r.b.e, m: r.b.m, sd: r.b.sd, df: r.df, size: JSON.stringify(r).length, recipe: r }; });
  const amount = (p, q) => p.evaluate(async q => { const B = BabelTests.BM, d = new Uint8Array(q.e + 8), rnd = B.mulberry(q.sd); for (let i = 0; i < q.e; i++) d[i] = Math.floor(rnd() * 95); let v = q.m, i = q.e; while (v > 0) { d[i++] = v % 95; v = Math.floor(v / 95); } return String((await BabelTests.toBigs([{ neg: false, d: B.trim(d) }]))[0]); }, q);
  const floorBig = p => p.evaluate(async () => String((await BabelTests.toBigs([BabelTests.st.floor]))[0]));
  const bookSum = p => p.evaluate(async () => { const T = BabelTests, st = T.st, r = await T.call('open', { c: { side: 0, shelf: 2, vol: 7, floor: { neg: st.floor.neg, d: st.floor.d }, seg: { neg: st.seg.neg, d: st.seg.d } } }); let h = 0; for (let i = 0; i < r.content.length; i++) h = (Math.imul(h, 31) + r.content[i]) | 0; return h; });
  const recipeFloor = (p, r) => p.evaluate(async r => String((await BabelTests.toBigs([(await BabelFall.place(r.b)).floor]))[0]), r);

  if (WANT.includes('phone')) {
    const p = await open(); await go(p, 'middle'); await p.waitForTimeout(1500);
    const normal = await p.evaluate(() => { BabelTests.st.yaw += 0.01; BabelTests.render(); return LOOK.stats; });
    await p.evaluate(() => BabelFall.devFall()); const t0 = Date.now(); await p.waitForTimeout(2000); ok('no button before the pause is over', !(await p.evaluate(shown, 'ffGo'))); await p.waitForFunction(shown, 'ffGo', { timeout: 60000 }); const pause = (Date.now() - t0) / 1000; ok('the button comes after about 3 s at terminal speed', pause > 2.7 && pause < 7, pause.toFixed(1) + ' s');
    const long = /^about \d\.\d\d\u00d710[\d,]+ years$/, says = await p.evaluate(() => document.getElementById('fallLeft').textContent); ok('until then the time of an ordinary fall: a number of years with a power of ten', long.test(says), says);
    await p.waitForTimeout(900); const box = await p.locator('#ffGo').boundingBox(); ok('the button, inside the screen and low on it', box.height >= 44 && box.width >= 90 && box.x >= 0 && box.x + box.width <= 360 && box.y > 500, box); await p.screenshot({ path: path.join(PICS, 'fall-1-button.png') });
    const middle = () => p.evaluate(() => [...document.querySelectorAll('#toast, #hint, #aim, #cross, #fallInfo, #ffPanel, #fallBox button')].filter(e => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return r.height && s.visibility !== 'hidden' && +s.opacity > 0.05 && r.bottom > innerHeight * 0.25 && r.top < innerHeight * 0.75; }).map(e => e.id));
    ok('falling: nothing in the middle of the view', !(await middle()).length, await middle());
    await p.evaluate(() => { const t = document.getElementById('toast'); t.textContent = 'Too far from the railing to grab it. Use Wake in a bed.'; t.style.opacity = 1; document.body.classList.add('said'); }); await p.waitForTimeout(500);
    const said = await p.evaluate(() => { const r = document.getElementById('toast').getBoundingClientRect(); return { top: r.top, h: r.height, readout: getComputedStyle(document.getElementById('fallInfo')).visibility }; });
    ok('a message takes the readout\'s place: one line, at the top', said.h < 30 && said.top < 120 && said.readout === 'hidden' && !(await middle()).length, said);
    await p.evaluate(() => { document.getElementById('toast').style.opacity = 0; document.body.classList.remove('said'); });
    await p.evaluate(watch); await p.waitForTimeout(1500); await p.locator('#ffGo').tap(); const t1 = Date.now(); let i = 0, work = null, fov = 0, small = null; const left = [];
    for (const at of [0.8, 3, 5, 8, 12, 16, 20, 24, 26.5, 28.5, 30.5]) {
      await p.waitForTimeout(Math.max(0, at * 1000 - (Date.now() - t1))); if (!(await p.evaluate(() => BabelFall.on))) break;
      const q = await p.evaluate(() => ({ left: document.getElementById('ffLeft').textContent, t: BabelFall.t, stats: LOOK.stats, blur: BabelFall.blur, fov: BabelWorld.camera.fov, small: [...document.querySelectorAll('#ffPanel, #ffPanel *')].filter(e => e.childNodes.length && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())).map(e => parseFloat(getComputedStyle(e).fontSize)).sort((a, b) => a - b)[0], wide: document.getElementById('ffPanel').scrollWidth <= document.getElementById('ffPanel').clientWidth + 1 }));
      left.push([q.t, q.left]); if (q.blur && (!work || q.stats.calls > work.calls)) work = q.stats; fov = Math.max(fov, q.fov); if (small == null || q.small < small) small = q.small; if (!q.wide) small = 0; await snap(p, 'fall-2-' + String(i++).padStart(2, '0') + '.png');
    }
    await down(p); const sec = (Date.now() - t1) / 1000 - 2.5, v = await state(p), f = times(await p.evaluate(() => window.__f));
    ok('from the middle: on the lowest floor, standing on the ground, 2 m from where the railing would be', standing(v), v); { const off = left.map(([t, s]) => /^\d+ s$/.test(s) ? Math.abs(v.t - t - parseInt(s)) : 99); ok('the time to the bottom on the screen was the true one, every time it was looked at', left.length > 6 && Math.max(...off) < 0.56, { offBy: +Math.max(...off).toFixed(2), first: left[0], last: left[left.length - 1] }); } ok('in seconds', v.t > 20 && v.t < 40, 'fall clock ' + v.t.toFixed(1) + ' s, watch ' + sec.toFixed(1) + ' s');
    ok('the streaks cost far less to draw than the normal view', work && work.calls <= 8 && work.calls < normal.calls && work.tris < normal.tris, { streaks: work, normal });
    ok('the view widens', fov > 80, fov); ok('the readout fits 360 px, no letter under 8 px', small >= 8, small + ' px');
    console.log('  pictures', JSON.stringify(f)); const over = (f.blur ? f.blur.over150 : 0) + (f.real ? f.real.over150 : 0); ok('no picture over 150 ms on the way down (software drawing on a shared machine: rerun alone if it is a few)', over === 0, over);
    await p.screenshot({ path: path.join(PICS, 'fall-3-landed.png') });
    await p.evaluate(() => { BabelTests.sim(60, 0, 0); }); ok('he can go on: walks, not dead, not stuck', await p.evaluate(() => { const T = BabelTests, x = T.st.x; T.st.yaw = -Math.PI / 2; T.sim(60, 0, -1); return !T.pl.dead && T.st.x - x > 0.8 && !T.pl.falling; }));
    await p.context().close();
  }
  if (WANT.includes('stop')) {
    const p = await open(); await go(p, 'middle'); await fall(p); const S = BigInt(await floorBig(p));
    // 'Slow down' while the digits are still growing
    await p.locator('#ffGo').tap(); await p.waitForFunction(() => BabelFall.blur && BabelFall.L > 2000, null, { timeout: 100000, polling: 50 }); await p.locator('#ffSlow').tap(); await p.waitForFunction(() => !BabelFall.on, null, { timeout: 30000, polling: 20 });
    const a = await big(p), A = BigInt(await amount(p, a)), F = BigInt(a.F) - BigInt(a.df); ok('Slow down on the way: an ordinary fall again, at a short recipe', a.k === 'd' && !a.up && a.size < 300, { e: a.e, m: a.m, size: a.size }); const start = BigInt(await p.evaluate(async r => String((await BabelTests.toBigs([(await BabelFall.resolve(r)).floor]))[0]), a.recipe.b.from)); ok('floor is exactly start minus distance fallen', F + A === start && S >= start && S - start < 60n, { offBy: String(start - F - A), pressedAfter: String(S - start) }); ok('the recipe alone gives the same floor', BigInt(await recipeFloor(p, a.recipe)) === F);
    await p.waitForTimeout(400); { const says = await p.evaluate(() => [document.getElementById('fallLeft').textContent, document.getElementById('ffPanel').classList.contains('hidden'), document.getElementById('fallInfo').classList.contains('hidden')]); ok('slowed down: the time of an ordinary fall again', /^about \d\.\d\d\u00d710[\d,]+ years$/.test(says[0]) && says[1] && !says[2], says); }
    ok('still falling, and the button comes again', await p.evaluate(() => BabelTests.pl.falling) && await p.waitForFunction(shown, 'ffGo', { timeout: 60000 }).then(() => true));
    await p.evaluate(() => BabelTests.grabRail()); await p.waitForTimeout(1000);
    const keep = async label => { const before = { F: await floorBig(p), h: await bookSum(p) }; await p.evaluate(() => BabelTests.addBookmark('fall', { shelf: 2, vol: 7 }, { side: 0, shelf: 2, vol: 7, floor: BabelTests.st.floor, seg: BabelTests.st.seg })); await p.waitForTimeout(900); await p.reload(); await ready(p); const after = { F: await floorBig(p), h: await bookSum(p) };
      const mark = await p.evaluate(async () => { const T = BabelTests, m = T.bookmarks[T.bookmarks.length - 1]; const q = await BabelFall.place(m.r.b); return String((await T.toBigs([T.BM.sAdd(q.floor, m.r.df || 0)]))[0]); });
      ok(label + ': after a reload the same floor and the same books', before.F === after.F && before.h === after.h, { h: [before.h, after.h] }); ok(label + ': a bookmark leads there', mark === before.F); };
    await keep('stopped on the way up in speed');
    // and while braking, then once more from there
    await fall(p); const S2 = BigInt(await floorBig(p)); await p.locator('#ffGo').tap(); await p.waitForFunction(() => BabelFall.phase === 'dec' && BabelFall.L < 2000, null, { timeout: 100000, polling: 50 }); await p.locator('#ffSlow').tap(); await p.waitForFunction(() => !BabelFall.on, null, { timeout: 30000, polling: 20 });
    const c = await big(p), C = BigInt(await amount(p, c)), bottom = BigInt(await p.evaluate(async () => { const T = BabelTests, q = await T.call('edgePlace', { row: 'bottom', col: 'mid' }); return String((await T.toBigs([T.BM.sNorm(q.f)]))[0]); })), F2 = BigInt(c.F) - BigInt(c.df);
    ok('Slow down while braking: floor is the lowest floor plus what is left', c.k === 'd' && c.up && F2 === bottom + C && F2 < S2 && c.size < 300, { e: c.e, size: c.size }); await p.evaluate(() => BabelTests.grabRail()); await p.waitForTimeout(1000); await keep('stopped while braking');
    // the railing ends it too
    await fall(p); await p.locator('#ffGo').tap(); await p.waitForFunction(() => BabelFall.blur && BabelFall.L > 100, null, { timeout: 100000, polling: 50 }); await p.locator('#bGrab').tap(); await p.waitForFunction(() => !BabelFall.on && BabelTests.pl.ground, null, { timeout: 30000, polling: 100 }).then(() => ok('grabbing the railing ends the fast fall: standing on a walkway', true), async () => ok('grabbing the railing ends the fast fall', false, await state(p)));
    ok('there: a short recipe again, no chain that grows', (await big(p)).size < 500, (await big(p)).size);
    await p.context().close();
  }
  if (WANT.includes('near')) {
    const p = await open(); await go(p, 'bottom', 90); await p.waitForTimeout(1500); const w = await fall(p); await p.locator('#ffGo').tap(); const s = await down(p, 60000); const v = await state(p); ok('from 90 floors above the bottom: a few seconds, standing', standing(v) && v.t < 8, { t: v.t, watch: s });
    await go(p, 'bottom', 3000); await p.waitForTimeout(1500); await fall(p); await p.locator('#ffGo').tap(); await down(p, 90000); const u = await state(p); ok('from 3000 floors above: standing on the lowest floor', standing(u) && u.t < 15, { t: u.t });
    await go(p, 'bottom', 20); await p.evaluate(() => BabelFall.devFall()); await p.waitForTimeout(6000); ok('too near the bottom for the button: an ordinary fall ends there', !(await p.evaluate(shown, 'ffGo')) && !(await p.evaluate(() => BabelFall.on)));
    await p.context().close();
  }
  if (WANT.includes('top')) {
    const p = await open(); await go(p, 'top'); await p.waitForTimeout(1500); await fall(p); await p.evaluate(watch); await p.locator('#ffGo').tap(); await down(p); const v = await state(p); ok('from the highest floor: standing on the lowest one', standing(v) && v.t < 45, { t: v.t }); console.log('  pictures', JSON.stringify(times(await p.evaluate(() => window.__f)))); await p.screenshot({ path: path.join(PICS, 'fall-top-landed.png') });
    await p.context().close();
  }
  if (WANT.includes('pc')) {
    let p = await open({ pc: true }); await go(p, 'middle'); await fall(p); await p.keyboard.press('f'); ok('the F key starts it', await p.evaluate(() => BabelFall.on)); await p.waitForTimeout(3500); await p.screenshot({ path: path.join(PICS, 'fall-pc-streaks.png') }); await p.evaluate(() => BabelFall.stop()); await p.waitForFunction(() => !BabelFall.on, null, { timeout: 30000 });
    await p.waitForFunction(shown, 'ffGo', { timeout: 60000 }); await p.screenshot({ path: path.join(PICS, 'fall-pc-button.png') }); await p.keyboard.press('Space'); ok('Space starts it, and does not grab the railing', await p.evaluate(() => BabelFall.on && BabelTests.pl.falling)); await p.context().close();
    p = await open({ pc: true, calm: true }); await go(p, 'middle'); await fall(p); await p.keyboard.press('f'); await p.waitForFunction(() => BabelFall.blur && BabelFall.L > 3, null, { timeout: 60000 }); await p.waitForTimeout(1000); const fov = await p.evaluate(() => [BabelWorld.camera.fov, BabelTests.st && 72]); ok('reduced motion: the view does not widen', fov[0] <= fov[1] + 0.1, fov[0]); await p.screenshot({ path: path.join(PICS, 'fall-pc-calm.png') });
    await p.evaluate(() => { document.getElementById('devbtn').click(); }); await p.waitForTimeout(1500); ok('a panel opened on the way: it stops there, at an exact floor', await p.evaluate(() => !BabelFall.on)); const has = await p.evaluate(() => !!document.getElementById('dFall') && !!document.getElementById('dFallT')); ok('dev tools: a button for the fall and a slider for the time', has);
    await p.evaluate(() => { const r = document.getElementById('dFallT'); r.value = 14; r.dispatchEvent(new Event('input')); document.getElementById('dFall').click(); }); await p.waitForFunction(shown, 'ffGo', { timeout: 60000 }); await p.keyboard.press('f'); await down(p, 90000); const v = await state(p); ok('with the slider at 14 s it takes about half as long', standing(v) && v.t / 2 > 10 && v.t / 2 < 20, { seconds: v.t / 2 }); await p.context().close();
  }
  if (WANT.includes('chip')) {
    const p = await open({ chip: 600 }); await go(p, 'middle'); await p.waitForTimeout(3000); await p.evaluate(watch); await p.waitForTimeout(3000); await fall(p); await p.locator('#ffGo').tap(); await down(p); const v = await state(p), f = times(await p.evaluate(() => window.__f)); console.log('  pictures with the slow chip', JSON.stringify(f));
    ok('slow chip: reaches the bottom', standing(v), { t: v.t }); const over = (f.blur ? f.blur.over150 : 0) + (f.real ? f.real.over150 : 0); ok('slow chip: no picture over 150 ms on the way down', over === 0, over); await p.context().close();
  }
  ok('no errors', !errs.length, errs.slice(0, 3).join(' / ')); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('FAILED', e); process.exit(2); });
