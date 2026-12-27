// probe (not for main): the lobby with and without soft shadows: how long the door takes, what stands still on the way in and just after, and how long the shadow code takes in one picture
const { slowDriver } = require('./slow.js'), { chromium } = require('./node_modules/playwright'), fs = require('fs'), path = require('path'), NM = path.join(__dirname, 'node_modules'), HTML = process.argv[2];
const SIZE = { pc: [1920, 1080, 1, 0], tab: [1400, 876, 2, 1], phone: [360, 644, 3, 1] }, [name, cpu] = (process.argv[3] || 'pc:1').split(':');
const route = r => { const u = r.request().url(); if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' }); if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' }); if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  const all = {};
  for (let round = 0; round < 5; round++) for (const after of (process.env.AFTER || "7000").split(",").map(Number)) for (const soft of round % 2 ? [false, true] : [true, false]) {
    const [w, h, d, touch] = SIZE[name], b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: d, isMobile: !!touch, hasTouch: !!touch })).newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); await p.route('**/*', route);
    await p.addInitScript(soft => localStorage.setItem('babel.look2.softShadow', JSON.stringify(soft)), soft); await p.addInitScript(slowDriver, [1000, 120]);
    if (+cpu > 1) { const c = await p.context().newCDPSession(p); await c.send('Emulation.setCPUThrottlingRate', { rate: +cpu }); }
    await p.goto('http://app.test/'); await p.waitForFunction(() => window.FP && FP.ready, null, { timeout: 180000 }); await p.waitForTimeout(after);
    await p.evaluate(() => {
      window.__sl = []; const f = window.shadeLob; window.shadeLob = function () { const t = performance.now(); f.apply(this, arguments); const u = performance.now() - t; if (u > 20 || __sl.length < 3) __sl.push(Math.round(u)); };
      BabelStart.farMax = 1e9; __b.length = 0; __g.soft.length = 0; window.__t = performance.now(); document.getElementById('fpLobby').click(); });
    await p.waitForFunction(() => window.BabelLobby && BabelLobby.on && BabelLobby.LOB.times.shown, null, { timeout: 180000 });
    await p.evaluate(() => { window.__w = setInterval(() => { const m = BabelLobby.LOB.me; m.yaw += 0.012; m.z = 3 + Math.sin(performance.now() / 1500) * 1.5; }, 15); });
    await p.waitForTimeout(6000);
    const r = await p.evaluate(() => { const gaps = __b.map(x => [Math.round(x[0] - __t), Math.round(x[1] - __g.soft.reduce((q, y) => q + (y[0] >= x[0] - 20 && y[0] < x[0] + x[1] ? y[1] : 0), 0))]).filter(x => x[1] > 100); return { door: Math.round(BabelLobby.LOB.times.shown), gaps, sl: __sl.slice(0, 8), made: (window.BabelShade || {}).made, casters: BabelShade.casters.filter(c => c.lobby && c.w > 0.9).length, far: (window.BabelStart || {}).done }; });
    r.errs = errs.slice(0, 2); const k = (after ? 'later ' : 'at once ') + (soft ? 'shadows' : 'without'); (all[k] = all[k] || []).push(r); console.log(name + ':' + cpu, round, k, JSON.stringify(r)); await b.close();
  }
  for (const k in all) { const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1], A = all[k]; console.log('SUM ' + k + ' door ' + med(A.map(r => r.door)) + ' (' + A.map(r => r.door).join('/') + ') stops ' + A.map(r => r.gaps.map(g => g[1] + '@' + g[0]).join(',') || '0').join(' | ') + ' code ' + A.map(r => r.sl.join(',') || '0').join(' | ') + ' cast ' + A.map(r => r.casters).join('') + (A.some(r => r.errs.length) ? ' ERR ' + A.map(r => r.errs.join()).join('') : '')); }
  process.exit(1);   // (so that the lines come out as a note on GitHub)
})().catch(e => { console.error('FAILED', e.message); process.exit(2); });
