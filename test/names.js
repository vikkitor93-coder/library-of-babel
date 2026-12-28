// Names for books on the page, on a phone and on a PC, against the real store code (servers/share/worker.js) with a KV in memory: giving a name,
// opening by link, the box for codes and the ledger, "My names", the profile file, and a store that is away or does not know names.
//     WORKER=<servers/share/worker.js> tools/locked.sh node test/names.js      SIZE=phone or pc   PICS=<folder>: pictures names-*.png
require('./menukit');
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'build', 'names-site'), PLAIN = path.join(ROOT, 'build', 'names-app.html'), WEB = 'https://vikkitor93-coder.github.io', SITE = WEB + '/library-of-babel/', STORE = 'https://store.test', KEY = 'made-up-key-0123456789', PICS = process.env.PICS || '';
const WORKER = process.env.WORKER || require('./places.js').worker;
if (!fs.existsSync(WORKER) || !fs.readFileSync(WORKER, 'utf8').includes('"/owner/nact"')) { console.log('SKIP the store code here does not have names yet (set WORKER=<path to worker.js>)'); process.exit(0); }
cp.execFileSync('python3', [path.join(ROOT, 'build.py'), '--site', OUT, '--store', STORE, '--live', ''], { stdio: 'ignore' }); cp.execFileSync('python3', [path.join(ROOT, 'build.py'), PLAIN], { stdio: 'ignore' });
const memory = require('./door-kv.js');
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (!p && i !== undefined ? ' (' + (typeof i === 'string' ? i : JSON.stringify(i)) + ')' : '')); };
const SIZES = [['phone', 360, 740, true], ['pc', 1280, 800, false]].filter(s => !process.env.SIZE || s[0] === process.env.SIZE);
(async () => {
  const load = async () => (await import('data:text/javascript;base64,' + Buffer.from(require('./worker-src.js').source(WORKER) + '\n// ' + Math.random()).toString('base64'))).default;
  let worker = await load(), env = { SHARES: memory() }, visitor = 0, mode = 'up', asked = [];
  const route = async r => {
    const q = r.request(), u = q.url();
    if (u.startsWith(STORE)) {
      const p = new URL(u).pathname; asked.push(q.method() + ' ' + p);
      if (mode === 'down') return r.abort();
      if (mode === 'old' && p.startsWith('/n')) return r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{"error":"not_found"}' });
      const h = await q.allHeaders(), headers = { 'cf-connecting-ip': '10.1.' + (visitor >> 8) + '.' + (visitor++ & 255) }; for (const k of ['origin', 'content-type', 'authorization']) if (h[k]) headers[k] = h[k];
      const a = await worker.fetch(new Request(u, { method: q.method(), headers, body: q.postDataBuffer() || undefined }), env), body = Buffer.from(await a.arrayBuffer());
      return r.fulfill({ status: a.status, headers: Object.assign({ 'access-control-allow-origin': '*' }, Object.fromEntries(a.headers)), body });
    }
    if (u.startsWith(SITE)) { let f = new URL(u).pathname.slice('/library-of-babel/'.length); if (f === 'hall.html') return r.fulfill({ contentType: 'text/html', body: fs.readFileSync(PLAIN, 'utf8').replace('"kind": "app"', '"kind": "site"').replace('"store": ""', '"store": "' + STORE + '"') });   // (the copy with the dev handles, as the public page)
      if (!f || f.endsWith('/')) f += 'index.html'; const p = path.join(OUT, f); return fs.existsSync(p) ? r.fulfill({ body: fs.readFileSync(p), contentType: f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream' }) : r.fulfill({ status: 404, body: '' }); }
    if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
    if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
    if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort();
  };
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', proxy: { server: 'http://127.0.0.1:9' }, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errors = [];
  const fresh = async (size, url = SITE + 'hall.html?front=books', render = false) => {
    const ctx = await browser.newContext({ viewport: { width: size[1], height: size[2] }, hasTouch: size[3], isMobile: size[3], permissions: ['clipboard-read', 'clipboard-write'] }), page = await ctx.newPage(); page.setDefaultTimeout(+process.env.STEP_MS || 150000);
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); }); page.on('pageerror', e => errors.push('pageerror ' + e.message)); await page.route('**/*', route);
    await page.addInitScript(render => { window.__forcePR = 0.5; window.__noRender = !render; }, render);
    await page.goto(url); await page.waitForFunction(() => window.FP && FP.ready); return page;
  };
  const E = (p, f, a) => p.evaluate(f, a), until = (p, f, a) => p.waitForFunction(f, a), wait = ms => new Promise(r => setTimeout(r, ms));
  const shot = async (p, name, size) => { if (!PICS) return; await wait(500); await p.screenshot({ path: path.join(PICS, 'names-' + name + '-' + size[0] + '.png') }); };
  const text = (p, sel) => E(p, s => { const e = document.querySelector(s); return e && e.offsetParent !== null ? e.textContent : ''; }, sel);
  const state = (p, want) => until(p, w => document.getElementById('nmState').textContent === w, want).then(() => true, () => text(p, '#nmState'));
  const reading = p => until(p, () => !document.getElementById('reader').classList.contains('hidden') && /\S/.test(document.getElementById('pageText').textContent));
  const where = p => E(p, () => { const b = BabelTests.st.book, c = b.c, s = x => (x.neg ? '-' : '') + Array.from(x.d || x).join('.'); return { side: c.side, shelf: c.shelf, vol: c.vol, floor: s(c.floor), seg: s(c.seg), page: document.getElementById('rPage').value, text: document.getElementById('pageText').textContent.slice(0, 200) }; });
  const home = p => E(p, () => { while (BabelTests.goBack()); });
  const openBook = async (p, shelf, vol, page) => { await home(p); await E(p, ([shelf, vol, page]) => BabelTests.openBookAt({ side: 0, shelf, vol, floor: BabelTests.BM.S(7), seg: BabelTests.BM.S(9) }, { page }), [shelf, vol, page]); await reading(p); };
  const nameIt = async p => { await p.click('#rMoreB'); await p.click('#mName'); await until(p, () => !document.getElementById('nameSheet').classList.contains('hidden')); };
  const stored = p => E(p, () => Object.keys(localStorage).filter(k => /^babel\.look2(~\w+)?\.myNames$/.test(k)).flatMap(k => JSON.parse(localStorage.getItem(k) || '[]')));   // (a restored profile lives under another slot)
  const get = async name => (await (await worker.fetch(new Request(STORE + '/n/' + name), env)).json());
  const goBox = async (p, v) => { await home(p); await E(p, () => document.getElementById('mGoTo').onclick()); await p.fill('#gCode', v); await p.click('#gGo'); };
  const clip = p => E(p, () => navigator.clipboard.readText());

  for (const size of SIZES) {
    const n = size[0] + ': ', step = t => console.log('  .. ' + size[0] + ' ' + t); mode = 'up'; env = { SHARES: memory() }; worker = await load();
    const p = await fresh(size); await openBook(p, 2, 40, 4); const there = await where(p);
    step('a name');
    // ---------- giving a name ----------
    await p.click('#rMoreB'); await shot(p, 'more', size); await p.click('#mName'); await until(p, () => !document.getElementById('nameSheet').classList.contains('hidden'));
    ok(n + 'it says who can open the book', /Anyone who types the name can open this book\./.test(await text(p, '#nmBook')));
    ok(n + 'the code stands beside the name', /^[2-9A-HJKMNP-Z-]{6,}$/.test(await text(p, '#nmCode')), await text(p, '#nmCode'));
    for (const [typed, want] of [['ab', 'ab: too short: 3 letters or more'], ['2024', '2024: needs a letter, so that it is not read as a number'], ['Admin', 'admin: taken']]) { await p.fill('#nmIn', typed); const s = await state(p, want); ok(n + 'typed ' + typed, s === true && await E(p, () => document.getElementById('nmTake').disabled), s); }
    await p.fill('#nmIn', 'My Novel'); let s = await state(p, 'my-novel: free'); ok(n + 'a free name, brought into its form', s === true, s); await shot(p, 'free', size);
    await p.click('#nmTake'); await until(p, () => !document.getElementById('nmDone').classList.contains('hidden'));
    let mine = await stored(p); ok(n + 'taken, and kept with its secret', (await text(p, '#nmNow')) === 'my-novel leads to this book.' && mine.length === 1 && mine[0].name === 'my-novel' && mine[0].st === 'ok' && /^[0-9a-f]{32}$/.test(mine[0].secret) && (await get('my-novel')).code === mine[0].code, [await text(p, '#nmNow'), mine]);
    await shot(p, 'taken', size);
    await p.click('#nmCopyName'); ok(n + 'Copy name', await clip(p) === 'my-novel', await clip(p));
    await p.click('#nmCopyLink'); ok(n + 'Copy link', await clip(p) === SITE + 'hall.html#name=my-novel', await clip(p));
    ok(n + 'nothing is wider than the screen', await E(p, () => { const b = document.querySelector('#nameSheet .sh-body'); return b.scrollWidth <= b.clientWidth; }));

    step('the link');
    // ---------- a friend: the link ----------
    const q = await fresh(size, SITE + 'hall.html#name=my-novel'); await until(q, () => !!document.querySelector('#shNote button')); await shot(q, 'link', size);
    await q.click('#shNote button'); await reading(q); const got = await where(q); ok(n + 'the link opens the same book at the same page', JSON.stringify(got) === JSON.stringify(there), [there, got]);
    // ---------- the box for codes ----------
    await goBox(q, 'My Novel'); await reading(q); ok(n + 'the name typed in the box for codes', JSON.stringify(await where(q)) === JSON.stringify(there), await where(q));
    await goBox(q, mine[0].code); await reading(q); ok(n + 'the code still works there', (await where(q)).vol === 40);
    await goBox(q, 'no-such-book'); await until(q, () => !/^(|Working\u2026)$/.test(document.getElementById('gMsg').textContent));
    ok(n + 'a name that is not there: a plain sentence', await text(q, '#gMsg') === 'No book has the name no-such-book yet.', await text(q, '#gMsg')); await shot(q, 'unknown', size);
    await goBox(q, 'ABCD-EFGH'); await until(q, () => !/^(|Working\u2026)$/.test(document.getElementById('gMsg').textContent));
    ok(n + 'a damaged code is still called that', /not a share code/.test(await text(q, '#gMsg')), await text(q, '#gMsg'));
    await q.context().close();
    if (!process.env.NOLEDGER) {
    step('the ledger');
    // ---------- the ledger's page of doors ----------
    const d = await fresh(size, SITE + 'hall.html?seed=7', true); await E(d, () => document.getElementById('fpIn').click());   // in by the first screen's own button, drawn: the ledger's pages are laid out only then
    await d.waitForFunction(() => window.BabelStart && BabelStart.done && window.LOOK && LOOK.stats && !!window.BabelLedger && !document.querySelector('.sheet:not(.hidden)'), null, { timeout: 240000 }).catch(async e => {
      console.log('  stuck', JSON.stringify(await E(d, () => ({ done: BabelStart.done, busy: BabelStart.busy, failed: !!BabelStart.failed, want: BabelStart.want, stats: !!(window.LOOK && LOOK.stats), ledger: !!window.BabelLedger, sheets: [...document.querySelectorAll('.sheet:not(.hidden)')].map(x => x.id), fp: FP.on, view: FP.view, say: (document.getElementById('loading').textContent || '').slice(0, 200) })))); throw e; }); await wait(1500);
    // the ledger is part of immersive mode: switched on in the menu, as a visitor does
    await E(d, () => { BabelTests.st.paused = true; document.getElementById('bMenu').click(); document.getElementById('sImm').click(); document.querySelector('#menu [data-close]').click(); }); await until(d, () => document.body.classList.contains('imm')); await wait(1000);
    await until(d, () => !!BabelLedger.openIt(3)); await until(d, () => BabelLedger.open > 0.98 && !!BabelLedger.screenOf(3, 129, 423)).catch(async e => { console.log('  stuck', JSON.stringify(await E(d, () => ({ open: BabelLedger.open, at: BabelLedger.screenOf(3, 129, 423), t: performance.now(), paused: BabelTests.st && BabelTests.st.paused })))); throw e; }); await wait(600);
    const at = await E(d, () => BabelLedger.screenOf(3, 129, 423)); if (size[3]) await d.touchscreen.tap(at[0], at[1]); else await d.mouse.click(at[0], at[1]);
    await until(d, () => { const i = document.getElementById('ldInput'); return i && i.style.display === 'block'; }); await d.fill('#ldInput', 'my-novel'); await d.press('#ldInput', 'Enter'); await reading(d);
    ok(n + 'the name written on the page of doors', JSON.stringify(await where(d)) === JSON.stringify(there), await where(d));
    await d.context().close();
    }
    // the public page itself (no dev handles)
    const pub = await fresh(size, SITE + '#name=my-novel'); await until(pub, () => !!document.querySelector('#shNote button')); await pub.click('#shNote button'); await reading(pub);
    ok(n + 'the public page opens the link too', (await text(pub, '#pageText')).slice(0, 200) === there.text); await pub.context().close();
    const none = await fresh(size, SITE + 'hall.html#name=no-such-book'); await until(none, () => !!document.querySelector('#shNote button')); await none.click('#shNote button'); await until(none, () => /does not open/.test(document.getElementById('shNote').textContent));
    ok(n + 'a link with a name nobody has says so', /No book has the name no-such-book yet\./.test(await text(none, '#shNote'))); await none.context().close();

    step('a long book');
    // ---------- a long book: kept in the store, the name leads to its id ----------
    const words = 'the lamp keeper wrote down every word that he had heard from the far side of the shaft, night after night, until the oil ran out and he went on in the dark';
    await home(p); await E(p, () => (document.getElementById('fpFind') || document.getElementById('bFind')).click()); await p.fill('#fText', words); await p.click('#fGo'); await p.waitForSelector('#fOut .fn-show');
    await p.click('#fOut [data-go]'); await reading(p); const long = await where(p);
    await nameIt(p); await p.fill('#nmIn', 'the lamp keeper'); await state(p, 'the-lamp-keeper: free'); await p.click('#nmTake'); await until(p, () => !document.getElementById('nmDone').classList.contains('hidden'));
    ok(n + 'a long book: the name leads to its entry in the store', /^~[2-9A-Z]{7,}~/.test((await get('the-lamp-keeper')).code), await get('the-lamp-keeper'));
    const l = await fresh(size, SITE + 'hall.html#name=the-lamp-keeper'); await until(l, () => !!document.querySelector('#shNote button')); await l.click('#shNote button'); await reading(l); ok(n + 'and a friend reads it', (await where(l)).text === long.text, [long, await where(l)]); await l.context().close();

    step('taken');
    // ---------- taken by somebody else ----------
    await worker.fetch(new Request(STORE + '/n', { method: 'POST', headers: { Origin: WEB, 'CF-Connecting-IP': '10.9.9.9' }, body: JSON.stringify({ name: 'somebody-elses', code: mine[0].code, secret: 'f'.repeat(32) }) }), env);
    await openBook(p, 3, 7, 0); await nameIt(p); await p.fill('#nmIn', 'somebody elses'); s = await state(p, 'somebody-elses: taken'); ok(n + 'a taken name', s === true, s); await shot(p, 'other', size);
    // ---------- point a name to the open book ----------
    await p.fill('#nmIn', 'my-novel'); s = await state(p, 'my-novel: yours already, on another book'); ok(n + 'one of his own names, on another book', s === true && await text(p, '#nmTake') === 'Point it to this book', s);
    const before = (await get('my-novel')).code; await p.click('#nmTake'); await until(p, () => !document.getElementById('nmDone').classList.contains('hidden')); ok(n + 'pointed to this book', (await get('my-novel')).code !== before);
    step('My names');
    // ---------- My names, in Your profile ----------
    await home(p); await E(p, () => document.getElementById('bProfile').onclick()); await p.click('#bNames'); await until(p, () => document.querySelectorAll('#nmRows .nm-one').length === 2); await shot(p, 'list', size);
    ok(n + 'My names lists both, with their buttons', await E(p, () => !document.getElementById('nmBook').offsetParent && [...document.querySelectorAll('#nmRows .nm-one')].every(r => r.querySelectorAll('button').length === 5)));
    await p.click('.nm-one[data-name="my-novel"] [data-act="rename"]'); await p.fill('#askIn', 'My Second Novel'); await p.click('#askYes'); await until(p, () => !!document.querySelector('.nm-one[data-name="my-second-novel"]'));
    ok(n + 'Rename', (await get('my-novel')).free && !!(await get('my-second-novel')).code);
    await p.click('.nm-one[data-name="my-second-novel"] [data-act="point"]'); await openBook(p, 4, 11, 2); await nameIt(p); ok(n + 'Point to another book: the name is filled in', await E(p, () => document.getElementById('nmIn').value) === 'my-second-novel');
    await state(p, 'my-second-novel: yours already, on another book'); await p.click('#nmTake'); await until(p, () => !document.getElementById('nmDone').classList.contains('hidden'));
    const f = await fresh(size, SITE + 'hall.html#name=my-second-novel'); await until(f, () => !!document.querySelector('#shNote button')); await f.click('#shNote button'); await reading(f); ok(n + 'it leads to the new book', (await where(f)).vol === 11); await f.context().close();
    await home(p); await E(p, () => document.getElementById('bProfile').onclick()); await p.click('#bNames'); await p.click('.nm-one[data-name="the-lamp-keeper"] [data-act="delete"]'); await p.click('#askYes'); await until(p, () => !document.querySelector('.nm-one[data-name="the-lamp-keeper"]'));
    ok(n + 'Delete', (await get('the-lamp-keeper')).free && (await stored(p)).length === 1);

    step('the profile file');
    // ---------- the profile file, there and back ----------
    const bytes = await E(p, async () => Array.from(new Uint8Array(await (await BabelProfile.makeFile('')).arrayBuffer())));
    const r = await fresh(size); const back = await E(r, async u => { BabelProfile.stay = true; try { await BabelProfile.restore(new Blob([new Uint8Array(u)]), '', 'replace'); return ''; } catch (e) { return e.why || e.message; } }, bytes); await r.reload(); await until(r, () => window.FP && FP.ready);
    const moved = await stored(r); ok(n + 'the names travel in the profile file', !back && moved.length === 1 && moved[0].name === 'my-second-novel' && moved[0].secret === (await stored(p))[0].secret, [back, moved]);
    await E(r, () => document.getElementById('bProfile').onclick()); await r.click('#bNames'); await r.click('.nm-one [data-act="delete"]'); await r.click('#askYes'); await until(r, () => !document.querySelector('.nm-one')); ok(n + 'and can be changed from there', (await get('my-second-novel')).free);
    await r.context().close();

    step('lost');
    // ---------- a name that is lost ----------
    await openBook(p, 0, 5, 0); await nameIt(p); await p.fill('#nmIn', 'short-lived'); await state(p, 'short-lived: free'); await p.click('#nmTake'); await until(p, () => !document.getElementById('nmDone').classList.contains('hidden'));
    await env.SHARES.put('n:short-lived', JSON.stringify({ c: mine[0].code, k: 'e'.repeat(64), at: 1, u: Date.now() + 1000 })); worker = await load();
    await E(p, () => { const l = JSON.parse(localStorage.getItem('babel.look2.myNames')); l.forEach(e => { e.at = 1; }); localStorage.setItem('babel.look2.myNames', JSON.stringify(l)); });
    await p.reload(); await until(p, () => window.FP && FP.ready); await E(p, () => document.getElementById('bProfile').onclick()); await p.click('#bNames'); await until(p, () => /not yours/.test(document.querySelector('.nm-one[data-name="short-lived"] span').textContent));
    ok(n + 'a name somebody else has now is said to be lost', await E(p, () => document.querySelectorAll('.nm-one[data-name="short-lived"] button').length === 1)); await shot(p, 'lost', size);

    step('the desk');
    // ---------- the owner's desk, as the menu opens it (its root is closed to the page: it is opened here instead) ----------
    env.OWNER_KEY = KEY; const o = await fresh(size);
    await E(o, async ([to, w]) => { const real = Element.prototype.attachShadow; Element.prototype.attachShadow = function () { return window.__root = real.call(this, { mode: 'open' }); }; const j = await (await fetch(to, { method: 'POST', body: JSON.stringify({ w }) })).json(); const m = document.getElementById('menu'); m.classList.remove('hidden'); m.style.zIndex = 90; new Function('o', j.c)({ sheet: m, at: to, token: j.t, lasts: j.u }); }, [STORE + '/q', KEY]);
    await until(o, () => window.__root && window.__root.querySelector('[data-names="shown"] .card'));
    await E(o, () => window.__root.querySelector('[data-names="waiting"]').previousElementSibling.parentNode.previousElementSibling.scrollIntoView()); await shot(o, 'desk', size);
    await E(o, () => { const c = window.__root.querySelector('[data-names="shown"] [data-name="somebody-elses"]'); const b = [...c.querySelectorAll('button')].find(b => b.textContent === 'Block'); b.click(); b.click(); });
    await until(o, () => !!window.__root.querySelector('[data-names="blocked"] [data-name="somebody-elses"]')); ok(n + 'the owner blocks a name at the desk', (await get('somebody-elses')).held);
    await o.context().close();
    step('away');
    // ---------- the store away, or one that does not know names ----------
    for (const how of ['down', 'old']) {
      mode = how; await openBook(p, 2, 40, 4); await nameIt(p); await p.fill('#nmIn', 'while-away'); s = await state(p, 'Names cannot be reached now. The code still works.'); ok(n + how + ': the box says so, Take is off', s === true && await E(p, () => document.getElementById('nmTake').disabled), s);
      await p.click('#nmCopyCode'); const copied = await clip(p); ok(n + how + ': the code can still be copied', copied === await text(p, '#nmCode') && await E(p, c => !!BabelShare.find('#' + c), copied), [copied, await text(p, '#nmCode')]); if (how === 'down') await shot(p, 'away', size);
      await goBox(p, 'while-away'); await until(p, () => !/^(|Working\u2026)$/.test(document.getElementById('gMsg').textContent)); ok(n + how + ': the box for codes says so', /Names cannot be reached now\./.test(await text(p, '#gMsg')), await text(p, '#gMsg'));
      await goBox(p, copied); await reading(p); ok(n + how + ': and that code still opens the book', (await where(p)).vol === 40 && (await where(p)).shelf === 2);
      const a = await fresh(size, SITE + 'hall.html#name=my-novel'); await until(a, () => !!document.querySelector('#shNote button')); await a.click('#shNote button'); await until(a, () => /Try again/.test(document.getElementById('shNote').textContent)); ok(n + how + ': a link offers to try again', /Names cannot be reached now\./.test(await text(a, '#shNote'))); await a.context().close();
    }
    mode = 'up'; await p.context().close();
  }
  ok('no errors in the pages', !errors.length, errors.slice(0, 5));
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
