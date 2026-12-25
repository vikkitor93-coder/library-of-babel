// The picture the polished stone mirrors is taken in steps; another run may finish in between (the dev tools build the room anew). Neither may draw into a
// picture that its own shaders read.    HTML=<abs>/build/index.html tools/locked.sh node test/lobby-mirror.js
const { chromium } = require('./node_modules/playwright'), fs = require('fs'), path = require('path'); const HTML = process.env.HTML || path.join(__dirname, '../build/index.html'), NM = path.join(__dirname, 'node_modules');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await (await b.newContext({ viewport: { width: 800, height: 600 } })).newPage(), errs = [];
  p.on('console', m => { if (/GL_INVALID|Feedback loop/.test(m.text())) errs.push(m.text().slice(0, 160)); }); p.on('pageerror', e => errs.push(e.message));
  await p.route('**/*', r => { const u = r.request().url(); if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' }); if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' }); if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); });
  await p.addInitScript(require('./fbloop.js')); await p.addInitScript(() => { window.__forcePR = 0.5; localStorage.setItem('babel.look2.quality', '"Low"'); localStorage.setItem('babel.look2.lobbyHint', '1'); });
  await p.goto('http://app.test/'); await p.waitForFunction(() => window.FP && FP.ready, null, { timeout: 120000 }); await p.evaluate(() => document.getElementById('fpLobby').click()); await p.waitForFunction(() => BabelLobby.on, null, { timeout: 120000 }); await p.waitForTimeout(500);
  // one run is begun by the day turning to night, held after its first step, another runs through, then the first goes on
  const r = await p.evaluate(() => { const L = BabelLobby.LOB, g = BabelLobby.mirror(); g.next(); for (const s of BabelLobby.mirror()) void s; let n = 0; while (!g.next().done) n++; return { steps: n, loops: window.__loops.slice(0, 1) }; });
  await p.waitForTimeout(300); const loops = await p.evaluate(() => window.__loops.length), ok = !loops && !errs.length;
  console.log((ok ? 'PASS ' : 'FAIL ') + 'two runs of the mirror one inside the other: no picture drawn while it is read  ' + (ok ? '' : JSON.stringify([r.loops, errs.slice(0, 2)]).slice(0, 700))); await b.close(); console.log(ok ? 'all passed' : '1 FAILED'); process.exit(ok ? 0 : 1);
})().catch(e => { console.error('FAILED', e); process.exit(2); });
