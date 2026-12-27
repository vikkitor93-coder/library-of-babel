// The people at every hour of the library's day: what they do is worked out ahead of the first picture, and that once broke the building at some hours only (the hour is the clock's, so a test run met it by
// luck). Every hour, on a day of its own (nothing kept from before): as it is done behind the first screen, and as it is done for somebody who did not wait.
//   tools/locked.sh node test/hours.js [html]
const { chromium } = require('./node_modules/playwright'), fs = require('fs'), path = require('path'); const HTML = process.argv[2] || process.env.HTML || path.join(__dirname, '../build/index.html'), NM = path.join(__dirname, 'node_modules');
let bad = 0; const ok = (n, c, i) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (i != null ? '  ' + i : '')); if (!c) bad++; };
const route = r => { const u = r.request().url(); if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' }); if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' }); if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await (await b.newContext({ viewport: { width: 360, height: 640 } })).newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); await p.route('**/*', route);
  await p.addInitScript(() => { const P = WebGL2RenderingContext.prototype; for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) { const d = P[k]; P[k] = function (...a) { if (this.canvas.id !== 'gl') return d.apply(this, a); }; } });      // nothing is really drawn: only the working out is meant
  await p.goto('http://app.test/?seed=7'); await p.waitForFunction(() => window.BabelPeopleSteps && window.BabelStart && BabelStart.done, null, { timeout: 120000 });
  const failed = { ahead: [], 'at once': [] };
  for (let h = 0; h < 24; h++) for (const [how, day] of [['ahead', 10 + h], ['at once', 100 + h]]) {
    const e = await p.evaluate(async ([how, m]) => { const S = BabelPeopleSteps; try { S.at(m); if (how === 'ahead') { S.today(false); S.all(); } else { S.today(true); await S.later(); } await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return ''; } catch (x) { return String(x && x.message || x); } }, [how, day * 1440 + h * 60 + 45]);
    if (e) failed[how].push(h + ':45 ' + e.slice(0, 80));
  }
  for (const how in failed) ok('the people are worked out at every hour of the day, ' + how, !failed[how].length, failed[how].slice(0, 3).join(' / '));
  ok('no errors', !errs.length, errs.slice(0, 2).join(' / ')); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('FAILED', e); process.exit(2); });
