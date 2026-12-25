// The sound levels: sliders that are saved and come back, the master silences all, the wind's level at terminal speed, no jumps.
//   HTML=<abs>/build/index.html tools/locked.sh node test/sound.js     PICS=dir keeps a picture of the settings
const { chromium } = require('./node_modules/playwright'), fs = require('fs'), path = require('path');
const HTML = process.env.HTML || path.join(__dirname, '../build/index.html'), NM = path.join(__dirname, 'node_modules'), PICS = process.env.PICS || path.join(__dirname, 'shots');
fs.mkdirSync(PICS, { recursive: true });
let bad = 0; const ok = (n, c, i) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (i != null ? '  ' + JSON.stringify(i) : '')); if (!c) bad++; };
const route = r => { const u = r.request().url(); if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' }); if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' }); if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' }); if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const c = await b.newContext({ viewport: { width: 360, height: 644 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }), p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); await p.route('**/*', route);
  const ready = async () => { await p.waitForFunction(() => window.BabelSound && window.BabelFall && window.BabelStart && BabelStart.done && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 300000 }); await p.waitForTimeout(2500); };
  const state = () => p.evaluate(() => BabelSound.state());
  const menu = () => p.evaluate(() => { document.getElementById('bMenu').click(); document.getElementById('sndBox').scrollIntoView({ block: 'center' }); });
  const set = (k, v) => p.evaluate(([k, v]) => { const r = document.getElementById('sv_in_' + k); r.value = v; r.dispatchEvent(new Event('input')); }, [k, v]);
  await p.goto('http://app.test/?seed=7'); await ready();
  const d = (await state()).set; ok('defaults: everything full, the wind at half its slider', d.master === 1 && d.wind === 0.5 && d.water === 1 && d.voice === 1, d);
  await menu(); await p.waitForTimeout(600);
  const look = await p.evaluate(() => [...document.querySelectorAll('#sndBox label')].map(l => { const r = l.querySelector('input').getBoundingClientRect(); return { h: r.height, x: r.x, w: r.width, n: l.querySelector('span').textContent, font: parseFloat(getComputedStyle(l).fontSize) }; }));
  ok('four sliders with their numbers, 44 px high, inside 360 px', look.length === 4 && look.every(s => s.h >= 44 && s.x >= 0 && s.x + s.w <= 360 && s.font >= 8 && /^\d+ %$/.test(s.n)), look);
  await p.screenshot({ path: path.join(PICS, 'sound-settings.png') });
  await p.focus('#sv_in_water'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft'); ok('arrow keys move a slider', (await state()).set.water === 0.9, (await state()).set);
  await set('wind', 70); await set('voice', 30); await set('master', 80); await p.reload(); await ready();
  const r = (await state()).set; ok('saved, and back after a reload', r.master === 0.8 && r.wind === 0.7 && r.water === 0.9 && r.voice === 0.3, r);
  ok('the voice gets master times its own', Math.abs(await p.evaluate(() => BabelSound.level('voice')) - 0.24) < 1e-9);
  // the default levels, at terminal speed
  await menu(); await set('master', 100); await set('wind', 50); await set('water', 100); await set('voice', 100); await p.evaluate(() => document.querySelector('#menu [data-close]').click()); await p.waitForTimeout(800);
  await p.touchscreen.tap(180, 300); await p.waitForFunction(() => BabelSound.state().made, null, { timeout: 30000 });
  await p.evaluate(() => { window.__w = []; const f = () => { const n = BabelSound.state().nodes; if (n) __w.push([performance.now(), n.windLive * n.wind * n.master]); /* as it reaches the speaker */ requestAnimationFrame(f); }; f(); BabelTests.teleport(BabelTests.BM.S(0), BabelTests.BM.S(0), 0, null, 300); });
  await p.waitForTimeout(1000); await p.evaluate(() => { __w.length = 0; BabelFall.devFall(); }); await p.waitForFunction(() => -BabelTests.pl.vy >= 39.5, null, { timeout: 60000 }); await p.waitForTimeout(1500);
  const t = (await state()).nodes; ok('wind at terminal speed: a third of the old 0.35', Math.abs(t.windNow * t.wind * t.master - 0.35 / 3) < 0.004 && Math.abs(t.windLive * t.wind * t.master - 0.35 / 3) < 0.01, { asked: t.windNow * t.wind * t.master, live: t.windLive * t.wind * t.master });
  const jump = await p.evaluate(() => { let m = 0; for (let i = 1; i < __w.length; i++) { const dt = Math.max(16, __w[i][0] - __w[i - 1][0]); m = Math.max(m, Math.abs(__w[i][1] - __w[i - 1][1]) * 16 / dt); } return m; });
  ok('no jump: the wind changes little from picture to picture', jump < 0.03, jump);
  await p.waitForFunction(() => { const g = document.getElementById('ffGo'); return !!g && !g.classList.contains('hidden'); }, null, { timeout: 60000 }); await p.locator('#ffGo').tap(); await p.waitForFunction(() => BabelFall.blur && BabelFall.L > 2000, null, { timeout: 100000, polling: 50 }); await p.waitForTimeout(500);
  const fast = (await state()).nodes; ok('at speed the wind is louder, and still under the old level', fast.windNow * fast.wind > 0.12 && fast.windNow * fast.wind <= 0.18, fast.windNow * fast.wind);
  await menu(); await set('master', 0); await p.waitForTimeout(1500);
  const q = await p.evaluate(() => [BabelSound.state().nodes.master, BabelSound.level('voice')]); ok('master at 0: nothing comes through', q[0] < 0.001 && q[1] === 0, q);
  await set('master', 100); await p.evaluate(() => document.getElementById('sSound').click()); await p.waitForTimeout(800); ok('the Sound switch off: the sounds are silent', (await state()).nodes.master < 0.001, (await state()).nodes); await p.evaluate(() => document.getElementById('sSound').click()); await p.waitForTimeout(500); ok('and on again', Math.abs((await state()).nodes.master - 1) < 0.001);
  ok('no errors', !errs.length, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAILED ' + e.message); process.exit(2); });
