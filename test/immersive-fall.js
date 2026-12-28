// Immersive mode on the public page (built with --site, no dev code): climb over the railing, fall, the watch floats up, and turning its crown
// (the wheel over the watch) makes the fall faster (window.BabelFall).
//   python3 build.py --site /tmp/ledsite && tools/locked.sh node test/immersive-fall.js /tmp/ledsite/index.html
const { chromium } = require('./node_modules/playwright'), fs = require('fs'), path = require('path');
const HTML = process.argv[2] || '/tmp/ledsite/index.html', NM = path.join(__dirname, 'node_modules'); let bad = 0; const ok = (n, c, i) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (i != null ? '  ' + JSON.stringify(i) : '')); if (!c) bad++; };
const route = r => { const u = r.request().url(), part = /^http:\/\/app\.test\/((?:a|vendor)\/[\w.]+\.js)$/.exec(u); if (part) return r.fulfill({ body: fs.readFileSync(path.join(path.dirname(HTML), part[1])), contentType: 'text/javascript' }); if (u.startsWith('http://app.test/') && !/\.(js|json|txt)$/.test(u.split('?')[0])) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' }); if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' }); if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage(), errs = [], E = (f, a) => p.evaluate(f, a), W = ms => p.waitForTimeout(ms);
  p.on('pageerror', e => errs.push(e.message)); await p.route('**/*', route); await p.addInitScript(() => { window.__forcePR = 1; });
  await p.goto('http://app.test/'); await p.waitForFunction(() => window.FP && FP.ready, null, { timeout: 120000 }); await E(() => document.getElementById('fpIn').click());
  await p.waitForFunction(() => window.BabelStart && BabelStart.done && window.LOOK && LOOK.stats, null, { timeout: 240000 }); await W(1500);
  ok('public page: no dev code, BabelFall has start and stop', await E(() => !window.BabelTests && !!window.BabelFall && typeof BabelFall.start === 'function' && typeof BabelFall.stop === 'function' && !BabelFall.devFall));
  await E(() => document.getElementById('bMenu').click()); await W(300); await E(() => { document.getElementById('sImm').click(); document.querySelector('#qtMenu ~ .places [data-place="4"], [data-place="4"]').click(); }); await W(800);
  ok('immersive mode on, at the railing', await E(() => document.body.classList.contains('imm') && !document.querySelector('.sheet:not(.hidden)')));
  // over the railing: jump onto it, then walk off
  await p.keyboard.press('Space'); await W(900); await p.keyboard.down('w'); await W(400); await p.keyboard.press('Space'); await W(1200); await p.keyboard.up('w');
  await p.waitForFunction(() => BabelLedger.watch.k > 0.97, null, { timeout: 30000 }).catch(() => { }); ok('falling: the watch floats up', await E(() => BabelLedger.watch.k > 0.97 && BabelLedger.watch.dial), await E(() => BabelLedger.watch.k));
  await p.waitForFunction(() => BabelFall.show, null, { timeout: 60000 }).catch(() => { }); ok('the fall may be made faster now (BabelFall.show)', await E(() => !!BabelFall.show));
  ok('the watch says how long the fall still takes', await E(() => { const d = BabelLedger.watch.left; return !!d && /^\d\.\d\d x 10\^[\d,]+$/.test(d[0]) && d[1] === 'years' && BabelLedger.watch.minPx >= 11; }), await E(() => [BabelLedger.watch.left, BabelLedger.watch.minPx]));
  const L0 = await E(() => BabelFall.L); await p.mouse.move(640, 430); await p.mouse.wheel(0, -120); await W(1500);
  ok('and with the crown turned, in seconds', await E(() => { const d = BabelLedger.watch.left; return !!d && /^\d+ s$/.test(d[0]); }), await E(() => BabelLedger.watch.left)); const r = await E(() => ({ on: !!BabelFall.on, L: BabelFall.L, turned: +BabelLedger.watch.turn.toFixed(2) })); ok('turning the crown speeds the fall up', r.on && (r.L > (L0 || 0)), Object.assign(r, { L0 }));
  await p.mouse.wheel(0, 120); await W(800); ok('turning it back slows down again', await E(() => !BabelFall.on || BabelFall.phase === 'stop'), await E(() => ({ on: BabelFall.on, phase: BabelFall.phase })));
  ok('no errors', !errs.length, errs.slice(0, 3)); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('FAILED', e); process.exit(2); });
