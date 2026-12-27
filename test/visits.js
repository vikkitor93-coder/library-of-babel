// The visit count in the public page (src/visits.js), against a stand-in store that only notes what arrives. A played clock: playwright's.
//     tools/locked.sh node test/visits.js [phone,pc]
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'build', 'visits-site'), STORE = 'https://store.test', WEB = 'https://vikkitor93-coder.github.io', HOME = WEB + '/library-of-babel/';
cp.execFileSync('python3', [path.join(ROOT, 'build.py'), '--site', OUT, '--store', STORE, '--live', ''], { stdio: 'ignore' });
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (!p && i !== undefined ? ' (' + JSON.stringify(i).slice(0, 600) + ')' : '')); };
const WANT = (process.argv[2] || 'phone,pc').split(',');
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', proxy: { server: 'http://127.0.0.1:9' }, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const size of WANT) {
    const phone = size === 'phone', T = size + ': ', errors = [];
    // opt.before: run in the page before its own code (the page is opened in a browser context of its own)
    const run = async (p, ms) => { await p.clock.runFor(ms); await new Promise(r => setTimeout(r, 300)); };
    const open = async (opt = {}) => {
      const ctx = await browser.newContext(phone ? { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
      const sent = [];
      await ctx.route('**/*', async r => { const q = r.request(), u = q.url();
        if (u.startsWith(STORE)) { return r.fulfill({ status: new URL(u).pathname === '/v' ? (opt.away ? 500 : 204) : 404, headers: { 'access-control-allow-origin': WEB }, body: '' }); }
        if (u.startsWith(HOME)) { let f = new URL(u).pathname.slice('/library-of-babel/'.length); if (!f || f.endsWith('/')) f += 'index.html'; const p = path.join(OUT, f); return fs.existsSync(p) ? r.fulfill({ body: fs.readFileSync(p), contentType: f.endsWith('.js') ? 'text/javascript' : 'text/html', headers: { 'last-modified': 'Mon, 09 Mar 2026 11:20:00 GMT' } }) : r.fulfill({ status: 404, body: '' }); }
        if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
        if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
        if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); });
      // (noted as the page asks, which is there for every kind of request, also one that outlives the page)
      ctx.on('request', q => { if (q.url() === STORE + '/v') sent.push({ m: JSON.parse(q.postData()), headers: q.headers(), method: q.method() }); });
      const p = await ctx.newPage(); p.setDefaultTimeout(200000); p.on('pageerror', e => errors.push(e.message));
      await p.clock.install({ time: Date.UTC(2026, 2, 10, 14, 0) });
      if (!opt.robot) await p.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { configurable: true, get: () => false }));
      await p.addInitScript(() => { window.__forcePR = 0.5; window.__noRender = true; let vis = 'visible'; Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => vis }); Object.defineProperty(document, 'hidden', { configurable: true, get: () => vis !== 'visible' });
        window.__vis = v => { vis = v; document.dispatchEvent(new Event('visibilitychange')); }; });
      if (opt.before) await p.addInitScript(opt.before);
      await p.goto(HOME); await p.waitForFunction(() => window.FP && FP.ready, null, { timeout: 200000 }); await run(p, 2000);
      return { ctx, p, sent,
        touch: () => p.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' }))),
        play: async (secs) => { for (let i = 0; i < secs; i += 30) { await p.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' }))); await p.clock.runFor(Math.min(30, secs - i) * 1000); } await new Promise(r => setTimeout(r, 300)); },
        vis: async v => { await p.evaluate(v => window.__vis(v), v); await new Promise(r => setTimeout(r, 300)); },
        secs: () => sent.reduce((a, x) => a + x.m.s, 0),
        stored: () => p.evaluate(async () => ({ cookie: document.cookie, local: Object.keys(localStorage).sort(), session: Object.keys(sessionStorage).sort(), dbs: (await indexedDB.databases()).map(d => d.name).sort() })) };
    };
    // the played clock moved on, and a moment of real time for what was asked to arrive here
    const near = (a, b) => Math.abs(a - b) <= 3;

    let v = await open();
    ok(T + 'one message at the start', v.sent.length === 1 && v.sent[0].m.n === 1 && v.sent[0].m.s === 0, v.sent.map(x => x.m));
    const first = v.sent[0] && v.sent[0].m || {};
    ok(T + 'it says the kind of device and the version, nothing else of the visitor', first.dev === (phone ? 0 : 2) && first.ver === '2026-03-09 11h' && Object.keys(first).every(k => ['k', 'n', 'a', 's', 'p', 'u', 'dev', 'ver', 'r'].includes(k)), first);
    ok(T + 'it goes without cookie and without the page\'s address', !v.sent[0].headers.cookie && !v.sent[0].headers.referer && v.sent[0].method === 'POST' && v.sent[0].headers.origin === WEB, v.sent[0].headers);
    await run(v.p, 600000); ok(T + 'ten minutes untouched: not a word', v.sent.length === 1, v.sent.length);
    await v.touch(); await run(v.p, 600000);
    await v.vis('hidden'); await run(v.p, 100);
    ok(T + 'one touch and ten minutes: two minutes are counted', near(v.secs(), 120), [v.secs(), v.sent.map(x => x.m.s)]);
    ok(T + 'a message after the first minute, one when put away', v.sent.length === 3 && near(v.sent[1].m.s, 60) && v.sent[1].m.len.join() === '0,1', v.sent.map(x => x.m));
    const n = v.sent.length; await v.p.evaluate(() => dispatchEvent(new Event('pagehide'))); await v.vis('hidden'); await run(v.p, 60000);
    ok(T + 'put away twice and closed: nothing is said again', v.sent.length === n, v.sent.slice(n).map(x => x.m));
    await v.vis('visible'); await v.play(600); await v.vis('hidden'); await run(v.p, 100);
    ok(T + 'ten more minutes of play: every second once', near(v.secs(), 720), [v.secs(), v.sent.map(x => x.m.s)]);
    ok(T + 'messages: start, 1, 5, 10 minutes of play and the two times put away', v.sent.length === 6, v.sent.map(x => x.m.s));
    ok(T + 'a single visit: one start, its length moved on step by step', v.sent.filter(x => x.m.n).length === 1 && v.sent.filter(x => x.m.len).map(x => x.m.len.join('>')).join(' ') === '0>1 1>2', v.sent.map(x => x.m.len));
    await v.vis('visible'); await run(v.p, 100);
    // where, and what is used
    await v.p.evaluate(() => { if (FP.on) document.getElementById('fpIn').click(); }); await run(v.p, 1000); await v.p.waitForFunction(() => !FP.on && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 200000, polling: 500 }).catch(() => { });
    let k = v.sent.length; await v.play(90); await v.vis('hidden'); await v.vis('visible');
    let got = v.sent.slice(k).map(x => x.m); const lib = got.reduce((a, m) => a + m.p[0], 0);
    ok(T + 'walking about counts as the library, with how it runs', lib >= 80 && got.some(m => m.q === 'Auto' && (m.f === 0 || m.f === 1)), got);
    k = v.sent.length; await v.p.evaluate(() => document.getElementById('bFind').click()); await v.p.evaluate(() => { document.getElementById('fText').value = 'a made-up line'; document.getElementById('fGo').click(); });
    await v.p.waitForFunction(() => document.getElementById('fOut').textContent.length > 20, null, { polling: 500 });
    await v.p.evaluate(() => BabelVisits && document.querySelector('#finder [data-close]').click()); await v.play(30); await v.vis('hidden'); await v.vis('visible');
    got = v.sent.slice(k).map(x => x.m);
    ok(T + 'a search is counted as a number only', got.reduce((a, m) => a + m.u[1], 0) === 1 && !JSON.stringify(got).includes('made-up'), got);
    // the switch and what is kept
    const kept = await v.stored();
    ok(T + 'nothing on the device for the count: no cookie, no key of its own', !kept.cookie && !kept.local.concat(kept.session, kept.dbs).some(x => /count|visit/i.test(x)), kept);
    await v.p.evaluate(() => { document.getElementById('bMenu').click(); BabelMenu.see('#sCount'); });
    ok(T + 'the settings say it, switched on', await v.p.evaluate(() => { const b = document.getElementById('sCount'); return !!b.offsetParent && b.checked && !b.disabled && b.parentElement.textContent.includes('no cookies, nothing about you'); }));
    await v.p.evaluate(() => { const b = document.getElementById('sCount'); b.click(); }); k = v.sent.length; await v.play(400); await v.vis('hidden'); await v.p.evaluate(() => dispatchEvent(new Event('pagehide')));
    ok(T + 'switched off: not a message more', v.sent.length === k, v.sent.slice(k).map(x => x.m));
    ok(T + 'his choice is kept', await v.p.evaluate(() => localStorage.getItem('babel.look2.count')) === 'false');
    await v.ctx.close();

    for (const [name, before] of [['switched off before', () => localStorage.setItem('babel.look2.count', 'false')], ['the owner\'s device', () => localStorage.setItem('babel.look2.noCount', 'true')],
      ['Do Not Track', () => Object.defineProperty(navigator, 'doNotTrack', { configurable: true, get: () => '1' })], ['Global Privacy Control', () => Object.defineProperty(navigator, 'globalPrivacyControl', { configurable: true, get: () => true })]]) {
      v = await open({ before }); await v.play(120); await v.vis('hidden'); await v.p.evaluate(() => dispatchEvent(new Event('pagehide'))); await run(v.p, 100);
      ok(T + name + ': no message at all leaves the page', v.sent.length === 0, v.sent.map(x => x.m));
      if (name[0] === 'D' || name[0] === 'G') ok(T + name + ': the switch is off and says why', await v.p.evaluate(() => { document.getElementById('bMenu').click(); const b = document.getElementById('sCount'); return !b.checked && b.disabled && !document.getElementById('countNote').classList.contains('hidden'); }));
      await v.ctx.close();
    }
    v = await open({ robot: true }); await v.play(90); await v.vis('hidden'); ok(T + 'a browser driven by a program is not counted', v.sent.length === 0, v.sent.map(x => x.m)); await v.ctx.close();
    v = await open({ away: true }); await v.play(90); ok(T + 'a server that is away is no error of the page', v.sent.length >= 2 && !errors.length, errors); await v.ctx.close();
    ok(T + 'no errors in the page', !errors.length, errors);
  }
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
