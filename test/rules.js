// The rule board on the page, phone and PC: blank by default, the owner's text when the store has one, kept without the net, wrong answers, the menu and
// the ledger, and the owner's desk against the real store code (servers/share/worker.js) with a KV in memory.
//     tools/locked.sh node test/rules.js      ONLY=blank,text,wrong,fit,desk,look   SIZE=phone or pc   PICS=<folder>: pictures board-*.png (look: only with PICS)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), PLAIN = path.join(ROOT, 'build', 'rules-app.html'), WEB = 'https://vikkitor93-coder.github.io', SITE = WEB + '/library-of-babel/', STORE = 'https://store.test', KEY = 'made-up-key-0123456789', PICS = process.env.PICS || '';
cp.execFileSync('python3', [path.join(ROOT, 'build.py'), PLAIN], { stdio: 'ignore' });
const PAGE = fs.readFileSync(PLAIN, 'utf8').replace('"kind": "app"', '"kind": "site"').replace('"store": ""', '"store": "' + STORE + '"');   // the copy with the dev handles, as the public page
const WORKER = process.env.WORKER || require('./places.js').worker, REAL = fs.existsSync(WORKER) && fs.readFileSync(WORKER, 'utf8').includes('"/owner/board"');
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (!p && i !== undefined ? ' (' + (typeof i === 'string' ? i : JSON.stringify(i)) + ')' : '')); };
const part = n => !process.env.ONLY || process.env.ONLY.split(',').includes(n), SIZES = [['phone', 360, 640, true], ['pc', 1280, 800, false]].filter(s => !process.env.SIZE || s[0] === process.env.SIZE);
const RULE = { h: 'The House Rules', l: ['1. Wipe your feet', '2. Shut the door', '3. Mind the step', '<img src=x onerror=window.bad=1>', 'Þögn og ró'] };
(async () => {
  let mode = 'old', rule, worker = null, asked = []; const env = { OWNER_KEY: KEY, SHARES: require('./door-kv.js')() };
  if (REAL) worker = (await import('data:text/javascript;base64,' + Buffer.from(require('./worker-src.js').source(WORKER)).toString('base64'))).default;
  const route = async r => {
    const q = r.request(), u = q.url(), cors = { 'access-control-allow-origin': '*' };
    if (u.startsWith(STORE)) {
      const p = new URL(u).pathname; asked.push(q.method() + ' ' + p); if (mode === 'down') return r.abort();
      if (mode === 'real') { const h = await q.allHeaders(), headers = { 'cf-connecting-ip': '10.1.0.1', origin: WEB }; if (h['content-type']) headers['content-type'] = h['content-type']; const a = await worker.fetch(new Request(u, { method: q.method(), headers, body: q.postDataBuffer() || undefined }), env); return r.fulfill({ status: a.status, headers: Object.assign({}, cors, Object.fromEntries(a.headers)), body: Buffer.from(await a.arrayBuffer()) }); }
      if (p !== '/f' || mode === 'none') return r.fulfill({ status: 404, headers: cors, contentType: 'application/json', body: '{"error":"not_found"}' });
      return r.fulfill({ headers: cors, contentType: 'application/json', body: mode === 'text' ? 'no json' : JSON.stringify(Object.assign({ v: 1, once: {}, list: [] }, mode === 'rule' ? { rule } : {})) });
    }
    if (u.startsWith(SITE)) return new URL(u).pathname.endsWith('hall.html') ? r.fulfill({ contentType: 'text/html', body: PAGE }) : r.fulfill({ status: 404, body: '' });
    if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
    if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
    if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort();
  };
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', proxy: { server: 'http://127.0.0.1:9' }, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errors = [], wait = ms => new Promise(r => setTimeout(r, ms));
  for (const size of SIZES) {
    const n = size[0] + ': ', ctxOf = render => browser.newContext({ viewport: { width: size[1], height: size[2] }, hasTouch: size[3], isMobile: size[3], deviceScaleFactor: render && size[3] ? 2 : 1 }); let ctx = await ctxOf();
    const open = async (render, own) => { const p = await (own || ctx).newPage(); p.setDefaultTimeout(200000); p.on('pageerror', e => errors.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); }); await p.route('**/*', route);
      await p.addInitScript(r => { window.__forcePR = r ? 1 : 0.5; window.__noRender = !r; }, !!render); asked = []; await p.goto(SITE + 'hall.html?dev=1&seed=7'); await p.waitForFunction(() => document.getElementById('loading').classList.contains('hidden') && window.FP && FP.ready); await p.evaluate(() => { BabelTests.NPC.off = true; }); return p; };
    const E = (p, f, a) => p.evaluate(f, a), settled = async p => { for (let i = 0; i < 80 && !asked.some(a => a === 'GET /f'); i++) await wait(100); await wait(1500); };
    const state = p => E(p, () => Object.assign(BabelRuleBoard.peek(), { now: BabelRuleBoard.now(), card: !document.getElementById('ruleCard').classList.contains('hidden'), about: document.getElementById('mnSayAbout').textContent, said: document.getElementById('ruleText').textContent, notes: BabelRuleBoard.ledger(false), page: BabelRuleBoard.ledger(true) }));
    const act = p => E(p, () => { while (BabelTests.goBack()); const o = BabelTests.TPL.objects.find(x => x.tag === 'rules'), a = BabelTests.actionsFor({ o, cell: { si: 0, fi: 0, side: 0 } }).find(x => /^(Read|Look)/.test(x[0])); a[1](); const open = !document.getElementById('readSheet').classList.contains('hidden'), t = open ? document.getElementById('readText').textContent : document.getElementById('toast').textContent; while (BabelTests.goBack()); return [a[0], open, t]; });
    const blank = s => !s.now && s.n > 0 && s.dark === 0 && !s.card && !s.said && !/rules/i.test(s.about) && !s.notes.includes('the rule board') && !s.page.includes('Rule board');

    if (part('blank')) for (const m of ['old', 'none', 'down', 'text']) {
      mode = m; const own = await ctxOf(), p = await open(false, own); await settled(p); const s = await state(p);
      ok(n + { old: 'a store without a board', none: 'a store without the list', down: 'no net', text: 'an answer that is no answer' }[m] + ': bare marble, nothing in the menu or the ledger', blank(s), s);
      if (m === 'old') { const a = await act(p); ok(n + 'looked at, it is said to be empty', a[0] === 'Look at the board' && !a[1] && a[2] === 'The board is empty.', a); ok(n + 'none of the old words in the page', await E(p, () => !/No talking|removed from shelves|assigned area/i.test(document.body.innerText + [...document.querySelectorAll('.sheet')].map(x => x.textContent).join())));
        ok(n + 'one question to the store, as before', asked.filter(a => a.endsWith('/f')).length === 1 && !asked.some(a => /board|rule/.test(a)), asked); }
      await own.close();
    }
    if (part('text')) {
      mode = 'rule'; rule = RULE; let p = await open(); await settled(p); let s = await state(p);
      ok(n + 'the owner\'s text hangs on the board', s.dark > 3000 && s.n === 1024 && JSON.stringify(s.now) === JSON.stringify(RULE), [s.dark, s.n, s.now]);
      ok(n + 'the menu shows the same', s.card && s.said === RULE.h + RULE.l.join('') && /^Rules/.test(s.about), [s.said, s.about]); ok(n + 'the ledger too', s.notes.includes('the rule board') && [RULE.h].concat(RULE.l).every(x => s.page.includes(x)), s.page);
      const a = await act(p); ok(n + 'and it can be read', a[0] === 'Read' && a[1] && a[2] === [RULE.h].concat(RULE.l).join('\n'), a);
      ok(n + 'marks stay text', await E(p, () => !window.bad && !document.querySelector('#ruleText img, #readText img')));
      await p.close(); mode = 'down'; p = await open(); s = await state(p); ok(n + 'the next visit has it at once, without the net', s.dark > 3000 && s.card, [s.dark, s.card]);
      await p.close(); mode = 'rule'; rule = { h: 'Other', l: [] }; p = await open(); await settled(p); s = await state(p); ok(n + 'a changed text takes its place', s.words === 'Other' && s.dark > 200, [s.words, s.dark]);
      await p.close(); mode = 'old'; p = await open(); await settled(p); s = await state(p); ok(n + 'made blank again, all of it goes', blank(s), s); await p.close();
    }
    if (part('wrong')) {
      mode = 'rule'; rule = { h: 'Right', l: ['one'] }; const p = await open(); await settled(p);
      const bad = await E(p, () => [1, 'x', [], {}, { h: 'x' }, { h: 1, l: [] }, { h: '', l: [] }, { h: 'x', l: 'y' }, { h: 'x'.repeat(31), l: [] }, { h: '', l: ['x'.repeat(41)] }, { h: '', l: Array(11).fill('x') }, { h: '', l: [{}] }, { h: 'a\u202eb', l: [] }, { h: 'a\u0000', l: [] }, { h: 'a\nb', l: [] }].map(x => BabelRuleBoard.take(x) === false && BabelRuleBoard.words() === 'Right\none'));
      ok(n + 'wrong answers change nothing', bad.every(Boolean), bad); await p.close();
    }
    if (part('fit')) {
      const p = await open(), W = 'W'.repeat(40), out = await E(p, W => { const g = document.createElement('canvas').getContext('2d'), L = (l, h = 'W'.repeat(30)) => BabelRuleBoard.lay(g, { h, l }); g.canvas.width = 878;
        return [L(Array(10).fill(W)), L(Array(10).fill('\u6f22'.repeat(40))), L(Array(10).fill('WWWWWWWWWWWW WWWWWWWWWWWWW WWWWWWWWWWWWW')), L(Array.from({ length: 10 }, (_, i) => (i + 1) + '. ' + 'W'.repeat(36))), L(Array(10).fill('No books removed from the shelves, ever.'), 'The rules of this library'), L(['One'], '')]; }, W);
      ok(n + 'the longest texts stay on the board', out.every(x => x.end <= x.room), out); ok(n + 'ordinary ones in letters of 3 cm or more', out[4].fs >= 30 && out[5].fs === 60, out); await p.close();
    }
    if (part('desk')) {
      if (!REAL) console.log('SKIP ' + n + 'the store code here does not have the rule board yet, so the desk is left out');
      else {
        env.SHARES = require('./door-kv.js')(); mode = 'real'; const own = await ctxOf(true), p = await open(false, own); await settled(p);
        await E(p, () => { const real = Element.prototype.attachShadow; Element.prototype.attachShadow = function () { return window.__root = real.call(this, { mode: 'open' }); }; });
        await E(p, async ([to, w]) => { const j = await (await fetch(to, { method: 'POST', body: JSON.stringify({ w }) })).json(); while (BabelTests.goBack()); const m = document.getElementById('menu'); m.classList.remove('hidden'); new Function('o', j.c)({ sheet: m, at: to, token: j.t, lasts: j.u }); m.style.zIndex = 90; }, [STORE + '/q', KEY]);
        await p.waitForFunction(() => window.__root && /blank/.test(window.__root.querySelector('[data-sec="board"] .info').textContent));
        const D = (f, a) => E(p, f, a), type = (h, l) => D(([h, l]) => { const b = window.__root.querySelector('[data-sec="board"]'), i = b.querySelector('input'), t = b.querySelector('textarea'); i.value = h; i.oninput(); t.value = l; t.oninput(); }, [h, l]);
        const look = () => D(() => { const b = window.__root.querySelector('[data-sec="board"]'), c = b.querySelector('canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let dark = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 90) dark++; const [put, off] = b.querySelectorAll('.row button'); return { now: b.querySelector('.info').textContent, count: b.querySelectorAll('.info')[1].textContent, dark, shown: c.offsetWidth, put: !put.disabled, off: !off.disabled, wide: b.scrollWidth <= b.clientWidth + 1 }; });
        const press = i => D(i => window.__root.querySelectorAll('[data-sec="board"] .row button')[i].click(), i);
        let s = await look(); ok(n + 'the desk says that it is blank, with a bare picture', s.dark === 0 && s.shown > 100 && !s.off && s.wide, s);
        await type('x'.repeat(31), 'one'); s = await look(); ok(n + 'too long: said, and it cannot be put up', /1 letters too long/.test(s.count) && !s.put, s);
        await type('House rules', '1. Wipe your feet\n\n2. Shut the door\nÞögn og ró'); s = await look(); ok(n + 'the picture follows the typing', s.dark > 500 && s.put && /^Up to 10 lines/.test(s.count), s);
        await press(0); await p.waitForFunction(() => /^Hangs now, since .+House rules/.test(window.__root.querySelector('[data-sec="board"] .info').textContent)); await wait(2500); s = await state(p); /* (the letters come in within a second) */ ok(n + 'put up: it hangs here too', s.words === 'House rules\n1. Wipe your feet\n2. Shut the door\nÞögn og ró' && s.dark > 1000, s.words);
        ok(n + 'and the store tells everybody', await E(p, async to => (await (await fetch(to + '/f', { cache: 'no-store' })).json()).rule.h === 'House rules', STORE));
        await p.waitForFunction(() => ![...window.__root.querySelectorAll('#desk .top button')][0].disabled); await D(() => window.__root.querySelector('[data-sec="board"] textarea').scrollIntoView()); await wait(500); if (PICS) await p.screenshot({ path: path.join(PICS, 'board-desk-' + size[0] + '.png') });
        await press(1); await press(1); await p.waitForFunction(() => /^The board is blank since/.test(window.__root.querySelector('[data-sec="board"] .info').textContent)); await wait(2500); s = await state(p); ok(n + 'made blank (two taps): gone from the wall, the menu and the ledger', blank(s), s);
        ok(n + 'the key is nowhere in the page', await E(p, k => !(JSON.stringify(localStorage) + document.documentElement.outerHTML).includes(k), KEY)); await own.close();
      }
    }
    if (PICS && part('look')) for (const [name, r] of [['blank', null], ['filled', RULE.l && { h: RULE.h, l: ['1. Wipe your feet', '2. Shut the door', '3. Mind the step', '4. Hang up your hat', '5. Be kind to the others'] }]]) {
      mode = r ? 'rule' : 'old'; rule = r; const own = await ctxOf(true), p = await open(true, own); await settled(p);
      for (const [where, zw, d] of [['near', 2.4, 0], ['far', 3.3, 1]]) {
        await E(p, ([zw, far]) => { while (BabelTests.goBack()); const B = BabelTests, s = B.st, W = B.wallZ(); if (window.FP && FP.on) document.getElementById('fpIn').click(); s.x = 0.8; s.z = -W + zw; s.y = 0.02; B.sim(4, 0, 0); s.yaw = far ? Math.PI : 0; s.pitch = far ? 0.08 : 0.5; }, [zw, d]);
        await wait(9000); await p.screenshot({ path: path.join(PICS, 'board-' + name + '-' + where + '-' + size[0] + '.png') });
      }
      await own.close();
    }
    await ctx.close();
  }
  ok('no errors', !errors.length, errors.slice(0, 5)); await browser.close(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
