// The line at the foot of the menu, in the public page, against the real worker.js with a KV in memory: a long hold, the code typed with nothing to
// see, the desk as a tab, and what it does. Phone (360 x 644, touch) and PC (1280 x 800, mouse and keys).
//     WORKER=<servers/share/worker.js> tools/locked.sh node test/door.js [phone,pc] [shots]     shots: pictures to test/shots/desk-*.png
require('./menukit');
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'build', 'door-site'), PLAIN = path.join(ROOT, 'build', 'door-plain.html'), STORE = 'https://store.test', WEB = 'https://vikkitor93-coder.github.io', HOME = WEB + '/library-of-babel/', APP = 'http://app.test/';
const WORKER = process.env.WORKER || require('./places.js').worker, KEY = 'made-up-key-0123456789', PICS = require('./places.js').pics;
const WANT = (process.argv[2] && process.argv[2] !== 'shots' ? process.argv[2] : 'phone,pc').split(','), SHOTS = process.argv.includes('shots');
cp.execFileSync('python3', [path.join(ROOT, 'build.py'), '--site', OUT, '--store', STORE, '--live', ''], { stdio: 'ignore' }); cp.execFileSync('python3', [path.join(ROOT, 'build.py'), PLAIN], { stdio: 'ignore' });
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + (typeof i === 'string' ? i : JSON.stringify(i)) + ')' : '')); };
const memory = require('./door-kv.js');
// words only the desk has
const DESK_WORDS = ['Waiting on the desk', 'Reported and hidden', 'New pictures:', 'Free limits', 'NEW as seen', 'Make them wait', 'Show them at once', 'Rebuild the wall'];
(async () => {
  const source = require('./worker-src.js').source(WORKER), load = async n => (await import('data:text/javascript;base64,' + Buffer.from(source + '\n// ' + n).toString('base64'))).default;
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', proxy: { server: 'http://127.0.0.1:9' }, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pub = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8');
  ok('the public page has none of the desk\'s words', !DESK_WORDS.some(w => pub.toLowerCase().includes(w.toLowerCase())), DESK_WORDS.filter(w => pub.toLowerCase().includes(w.toLowerCase())));
  ok('nor its address, the old page, or the made-up key of the dev tools', !pub.includes('/owner') && !pub.includes('made-up') && !pub.includes('DESK_CODE'));

  for (const s of WANT) {
    const phone = s === 'phone', T = s + ': ', env = { OWNER_KEY: KEY, SHARES: memory() };
    const worker = await load(s);   // (its memory of the settings is its own)
    let who = 0; const asked = [];
    const call = (p, o) => worker.fetch(new Request(STORE + p, o), env);
    const hand = async (i, title, extra) => { const dots = Buffer.alloc(32 * 32); for (let y = 0; y < 64; y++) for (let x = 0; x < 32; x++) dots[y * 32 + x] = (((x + y / 2 >> 2) + i * 5) % 16) * 17;
      const r = await call('/g', { method: 'POST', headers: { Origin: WEB, 'CF-Connecting-IP': '10.1.0.' + (++who) }, body: JSON.stringify(Object.assign({ code: 'ABCD-EFG' + 'HJKMNPQR'[i], title, painter: 'Painter ' + (i + 1), across: 2, down: 2, width: 64, height: 64, preview: Buffer.alloc(2048).map((_, n) => (((n >> 3) + (n >> 7) + i * 3) % 16) * 17).toString('base64') }, extra)) }); return r.json(); };
    await hand(0, 'A red house'); await hand(1, 'A tower of shelves', { frames: 8, fw: 16, fh: 16, times: [300, 300], film: Buffer.concat([Buffer.alloc(128, 0x22), Buffer.alloc(128, 0xdd)]).toString('base64') });
    await call('/q', { method: 'POST', headers: { Origin: WEB }, body: JSON.stringify({ w: KEY }) }).then(r => r.json()).then(j => call('/q', { method: 'POST', headers: { Origin: WEB }, body: JSON.stringify({ t: j.t, p: 'setting', b: { auto: false } }) }));
    const third = await hand(2, '<img src=x onerror=alert(1)>'); ok(T + 'the test store holds two pictures shown and one waiting', third.status === 'waiting', third);
    const route = async r => { const q = r.request(), u = q.url();
      if (u.startsWith(STORE)) { const h = await q.allHeaders(), headers = { 'cf-connecting-ip': '10.2.0.1' }; for (const k of ['origin', 'content-type', 'authorization', 'access-control-request-method']) if (h[k]) headers[k] = h[k]; if (!headers.origin) headers.origin = WEB;
        const p = new URL(u).pathname; if (p === '/q') asked.push({ method: q.method(), url: u, headers: h, body: q.postData() });
        const a = await worker.fetch(new Request(u, { method: q.method(), headers, body: q.postDataBuffer() || undefined }), env); return r.fulfill({ status: a.status, headers: Object.fromEntries(a.headers), body: Buffer.from(await a.arrayBuffer()) }); }
      if (u.startsWith('https://raw.githubusercontent.com/')) return r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'text/plain', body: fs.readFileSync(/\/servers\/share\/(?!worker\.js)[\w-]+\.js$/.test(u) ? path.join(path.dirname(WORKER), u.split('/').pop()) : WORKER) });
      if (u.startsWith(APP)) return r.fulfill({ body: fs.readFileSync(PLAIN), contentType: 'text/html' });
      if (u.startsWith(HOME)) { let f = new URL(u).pathname.slice('/library-of-babel/'.length); if (!f || f.endsWith('/')) f += 'index.html'; const p = path.join(OUT, f); return fs.existsSync(p) ? r.fulfill({ body: fs.readFileSync(p), contentType: f.endsWith('.js') ? 'text/javascript' : 'text/html' }) : r.fulfill({ status: 404, body: '' }); }
      if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
      if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
      if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
    const ctx = await browser.newContext(phone ? { viewport: { width: 360, height: 644 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
    const errors = [], logged = [];
    const open = async url => { const p = await ctx.newPage(); p.setDefaultTimeout(200000); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (!/Failed to load resource|GPU stall|GL Driver|swiftshader|WebGL|Password field is not contained in a form|Service Worker registration blocked by Playwright/i.test(m.text())) logged.push(m.type() + ' ' + m.text().slice(0, 200)); }); await p.route('**/*', route);
      await p.addInitScript(() => { window.__forcePR = 0.5; window.__noRender = true; window.__roots = []; const a = Element.prototype.attachShadow; Element.prototype.attachShadow = function (o) { const r = a.call(this, o); window.__roots.push({ root: r, host: this, mode: o.mode }); return r; }; });
      await p.goto(url); await p.waitForFunction(() => window.FP && FP.ready, null, { timeout: 200000 }); if (await p.evaluate(() => FP.on)) await p.evaluate(() => document.getElementById('fpIn').click()); await p.waitForFunction(() => !FP.on && document.getElementById('loading').matches('.hidden,.gone'), null, { timeout: 200000 }); await p.waitForTimeout(1500); return p; };
    const W = ms => p.waitForTimeout(ms);
    // the longer hold of a finger: what the page asks of the browser is stood in for, except once
    const longer = async () => {
      await E(() => { window.__buzz = []; Object.defineProperty(navigator, 'vibrate', { configurable: true, value: n => { window.__buzz.push([performance.now(), n]); return true; } }); window.__real = navigator.clipboard; window.__reads = []; });
      const clip = (mode, text) => E(([mode, text]) => { window.__reads = []; window.__buzz = []; const read = () => { window.__reads.push(navigator.userActivation.isActive); return mode === 'refused' ? Promise.reject(new DOMException('no', 'NotAllowedError')) : Promise.resolve(text); };
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: mode === 'real' ? window.__real : mode === 'none' ? undefined : { readText: read } }); }, [mode, text]);
      const reads = () => E(() => window.__reads), buzzed = () => E(() => window.__buzz.map(b => JSON.stringify(b[1])).join(' '));
      const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
      await E(() => document.getElementById('seedLine').scrollIntoView({ block: 'center' })); await W(7000);
      const b = await look(), d = await dom(), n = posted().length;
      const same = async () => (await look()) === b && (await dom()) === d && !(await desks()) && !(await field()) && await E(() => !document.getElementById('menu').classList.contains('hidden') && !String(getSelection()));

      await clip('text', KEY); await hold(); let f = await field();
      ok(T + 'two seconds: one tick, the keyboard way, the clipboard is not read', !!f && f.type === 'password' && !(await reads()).length && (await buzzed()) === '30' && (await dom()) !== d, [f, await buzzed()]);
      await p.keyboard.press('Escape'); await W(300); ok(T + 'and Esc leaves all as before', await same());

      for (const [name, text] of [['words', 'two words and some more of them'], ['too short', 'abc-def-ghi'], ['two lines', KEY + '\n' + KEY], ['too long', 'x'.repeat(201)], ['empty', '']]) {
        await clip('text', text); await hold(4400);
        ok(T + 'four seconds, clipboard ' + name + ': read once inside the touch, nothing sent, nothing changes', JSON.stringify(await reads()) === '[true]' && posted().length === n && await same(), [await reads(), posted().length - n]);
      }
      ok(T + 'two ticks by four seconds: one, then two', (await buzzed()) === '30 [30,90,30]' && await E(() => { const t = window.__buzz[1][0] - window.__buzz[0][0]; return t > 1500 && t < 3000; }), await buzzed());

      // lifted just off the line, without having moved far: nothing
      await clip('text', KEY); const top = await E(() => document.getElementById('seedLine').getBoundingClientRect().top), [x] = await spot();
      for (const ms of [2400, 4400]) { await touch('touchStart', x, top + 3); await W(ms); await touch('touchMove', x, top - 4); await touch('touchEnd'); await W(400);
        ok(T + 'lifted outside the line after ' + ms + ' ms: nothing', !(await reads()).length && posted().length === n && await same(), [await reads(), await field()]); }

      // text that could be the key and is not: sent once, and nothing to see
      await clip('text', KEY.slice(0, -1) + 'y'); await hold(4400); await W(1500);
      ok(T + 'a wrong one that could be it: sent once, nothing changes', posted().length === n + 1 && await same(), posted().length - n);

      // the real clipboard of the browser, with the permission given
      await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: WEB });
      await clip('real'); await E(k => navigator.clipboard.writeText('  ' + k + '\n'), KEY); await hold(4400);
      await p.waitForFunction(() => window.__roots.some(r => r.host.isConnected && r.root.querySelector('.card')), null, { timeout: 20000 }).catch(() => { });
      ok(T + 'four seconds with the key on the clipboard: the desk opens, no field', (await desks()) === 1 && posted().length === n + 2 && JSON.parse(posted()[n + 1].body).w === KEY && !(await field()), posted().length - n);
      ok(T + 'the text is kept nowhere in the page', await E(k => !(JSON.stringify(localStorage) + JSON.stringify(sessionStorage) + location.href + document.documentElement.outerHTML).includes(k), KEY));
      await ctx.clearPermissions();
      const locked = async () => { await E(() => document.getElementById('seedLine').scrollIntoView({ block: 'center' })); await W(200); };
      const lock = async () => { await tapIn('#desk .top button:last-child'); await W(400); await locked(); };
      await E(() => navigator.clipboard.writeText('')).catch(() => { }); await lock();

      // no such function, then a refusal: a field that is not a password's, and cannot be seen
      for (const mode of ['none', 'refused']) {
        await W(7000); const b2 = await look(), k = posted().length;
        await clip(mode); await hold(4400); f = await field();
        const more = await E(() => { const a = document.activeElement, r = a.getBoundingClientRect(); return { off: r.right <= 0, spell: a.spellcheck, correct: a.getAttribute('autocorrect'), mode: a.getAttribute('inputmode') }; });
        ok(T + 'four seconds, clipboard ' + mode + ': the keyboard opens on an unseen field that is not a password\'s', !!f && f.type === 'text' && f.seen === '0' && f.names === '' && f.auto === 'off' && f.size === '16px' && more.off && !more.spell && more.correct === 'off' && more.mode === 'url', [f, more]);
        ok(T + 'and nothing to see, nothing sent', (await look()) === b2 && posted().length === k);
        await p.keyboard.insertText(KEY); await W(300); ok(T + 'what is put in it is not seen either', (await look()) === b2);
        await p.keyboard.press('Enter'); await p.waitForFunction(() => window.__roots.some(r => r.host.isConnected && r.root.querySelector('.card')), null, { timeout: 20000 }).catch(() => { });
        ok(T + 'and Go sends it: the desk opens, the field is gone', (await desks()) === 1 && posted().length === k + 1 && !(await field()) && await E(() => !document.querySelector('input[inputmode=url][aria-autocomplete]')), posted().length - k);
        await lock();
      }
      // after a refusal the field comes inside the touch, without asking again; twenty seconds alone and it goes
      await W(7000); const b3 = await look(), d3 = await dom(); await clip('text', KEY); await hold(4400); f = await field();
      ok(T + 'after a refusal it is not asked again', !!f && f.type === 'text' && !(await reads()).length, f);
      await W(21000); ok(T + 'twenty seconds and that field is gone too', !(await field()) && (await look()) === b3 && (await dom()) === d3);
      await clip('real');
    };
    let p = await open(HOME + '?seed=7'), cdp = phone ? await ctx.newCDPSession(p) : null;
    const E = (f, a) => p.evaluate(f, a);
    const menu = async () => { await E(() => document.getElementById('bMenu').click()); await E(() => document.getElementById('seedLine').scrollIntoView({ block: 'center' })); await W(400); };
    const spot = () => E(() => { const r = document.getElementById('seedLine').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    const hold = async (ms = 2400) => { const [x, y] = await spot(); if (phone) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await W(ms); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else { await p.mouse.move(x, y); await p.mouse.down(); await W(ms); await p.mouse.up(); } await W(200); };
    const look = async () => (await p.screenshot({ animations: 'disabled' })).toString('base64');
    const dom = () => E(() => { const c = document.documentElement.cloneNode(true), x = c.querySelector('#wClock'); if (x) x.textContent = ''; for (const e of c.querySelectorAll('#qualNow,#farNow,#farSel small,#wDay,#hereFull .s *')) e.textContent = ''; return c.outerHTML; });   // (the library's clock runs on, and so do the lines that say what is drawn now)
    const where = (a, b) => E(async L => { const D = []; for (const x of L) { const i = await createImageBitmap(await (await fetch('data:image/png;base64,' + x)).blob()), c = new OffscreenCanvas(i.width, i.height), g = c.getContext('2d'); g.drawImage(i, 0, 0); D.push(g.getImageData(0, 0, i.width, i.height)); } const [p, q] = D, B = [1e9, 1e9, -1, -1]; for (let k = 0; k < p.data.length; k += 4) if (p.data[k] !== q.data[k] || p.data[k + 1] !== q.data[k + 1] || p.data[k + 2] !== q.data[k + 2]) { const x = k / 4 % p.width, y = k / 4 / p.width | 0; B[0] = Math.min(B[0], x); B[1] = Math.min(B[1], y); B[2] = Math.max(B[2], x); B[3] = Math.max(B[3], y); } return 'differs at ' + B + ' of ' + p.width + 'x' + p.height; }, [a, b]).catch(e => e.message);
    const probe = async (a, b, n) => { if (a !== b) { let i = 0; while (a[i] === b[i]) i++; console.log('  diff ' + n + ': ' + JSON.stringify([a.slice(i - 60, i + 60), b.slice(i - 60, i + 60)])); } };
    const field = () => E(() => { const a = document.activeElement; return a && a.tagName === 'INPUT' ? { type: a.type, value: a.value.length, box: a.getBoundingClientRect().width, seen: getComputedStyle(a).opacity, names: [a.id, a.name, a.className, a.title, a.placeholder, a.getAttribute('aria-label')].join(''), auto: a.getAttribute('autocomplete'), size: getComputedStyle(a).fontSize } : null; });
    const posted = () => asked.filter(a => a.method === 'POST' && a.body && a.body.includes('"w"'));
    const desks = () => E(() => window.__roots.filter(r => r.host.isConnected && r.root.querySelector('#desk')).length);
    const enter = async code => { await p.keyboard.type(code); await p.keyboard.press('Enter'); };

    await menu(); await p.addStyleTag({ content: '#wClock,#hereFull .s,#gl{visibility:hidden}' /* the time, and the library behind the menu: it may be drawn anew at any moment */ });
    const marks = await E(() => { const e = document.getElementById('seedLine'), c = getComputedStyle(e); return { cursor: c.cursor, title: e.title, label: e.getAttribute('aria-label'), text: e.textContent }; });
    ok(T + 'the spot is the version line, with no cursor, title or label of its own', ['auto', 'default', 'text'].includes(marks.cursor) && !marks.title && !marks.label && /version/.test(marks.text), marks);
    await W(8000); const before = await look();
    ok(T + 'the screen holds still by itself', before === await look());
    await hold(120); await enter(KEY); await W(900); ok(T + 'a short tap does nothing', !posted().length && !(await field()) && !(await desks()), posted().length);
    await hold(1200); await enter(KEY); await W(900); ok(T + 'nor does a hold of one second', !posted().length && !(await field()));
    if (!(await E(() => !document.getElementById('menu').classList.contains('hidden')))) { ok(T + 'the menu is still open', false); await menu(); }
    await E(() => document.getElementById('seedLine').scrollIntoView({ block: 'center' })); await W(7000);   // (a message from the typing above has gone)
    const b0 = await look(), d0 = await dom(); await W(2500); await probe(d0, await dom(), 'at rest');
    await hold(); const f = await field(); if (!phone) await probe(d0, await dom(), 'after hold'); if ((await look()) !== b0) { fs.writeFileSync(require('os').tmpdir() + '/door-b0.png', Buffer.from(b0, 'base64')); await p.screenshot({ path: '/tmp/rc26/b1.png', animations: 'disabled' }); }
    if (phone) ok(T + 'after a long hold a field has the keyboard: a password one, not to be seen, without any name', !!f && f.type === 'password' && f.seen === '0' && f.names === '' && f.auto === 'off' && f.size === '16px', f);
    else ok(T + 'after a long hold there is no field at all', !f && (await dom()) === d0);
    const now0 = await look(); ok(T + 'the screen after the hold is the screen before it', now0 === b0, now0 === b0 ? undefined : await where(b0, now0));
    ok(T + 'nothing has been sent yet', !posted().length);
    await p.keyboard.type('wm qe-lTAB'); if (!phone) { await p.keyboard.press('Tab'); await p.keyboard.press('Space'); await p.keyboard.press('ArrowUp'); }
    await W(500); ok(T + 'while a wrong code is typed the screen is the same', (await look()) === b0);
    if (!phone) ok(T + 'and so is the DOM', (await dom()) === d0);
    ok(T + 'and the keys did nothing else', await E(() => !document.getElementById('menu').classList.contains('hidden') && document.querySelectorAll('.sheet:not(.hidden)').length === 1));
    await p.keyboard.press('Enter'); await W(1500);
    ok(T + 'the wrong code is sent once, and nothing at all shows', posted().length === 1 && (await look()) === b0 && !(await desks()) && !(await field()), posted().length);
    if (!phone) ok(T + 'the DOM is as it was before the hold', (await dom()) === d0);
    const q = posted()[0]; ok(T + 'an ordinary request: POST, the code only in the body, no key header, no preflight', q && new URL(q.url).search === '' && !q.url.includes('wm') && !q.headers.authorization && !asked.some(a => a.method === 'OPTIONS'), q && [q.url, q.headers['content-type']]);
    await enter('more'); await W(900); ok(T + 'after that it no longer listens', posted().length === 1);
    await hold(); await p.keyboard.type('abc'); await p.keyboard.press('Escape'); await W(200); await enter('def'); await W(900);
    ok(T + 'Esc stops it, and the menu stays', posted().length === 1 && await E(() => !document.getElementById('menu').classList.contains('hidden')) && !(await field()));
    await hold(); await p.keyboard.type('abc'); await W(21000); await enter('123'); await W(900); const l20 = await look(); if (l20 !== b0) fs.writeFileSync(require('os').tmpdir() + '/door-b1.png', Buffer.from(l20, 'base64')), fs.writeFileSync('/tmp/rc26/b0.png', Buffer.from(b0, 'base64')); ok(T + 'twenty seconds without a key and it stops', posted().length === 1 && !(await field()) && l20 === b0, [posted().length, !!(await field()), l20 === b0]);
    const all = await E(() => document.documentElement.outerHTML + [...document.scripts].map(x => x.textContent).join(''));
    ok(T + 'before the right code nothing in the DOM or its scripts gives the desk away', !DESK_WORDS.some(w => all.toLowerCase().includes(w.toLowerCase())) && !all.includes('/owner'));

    await hold(); await p.keyboard.type(KEY.slice(0, -1) + 'x'); await p.keyboard.press('Backspace'); await enter(KEY.slice(-1));
    await p.waitForFunction(() => window.__roots.some(r => r.host.isConnected && r.root.querySelector('.card'))); await W(1500);
    const D = (f, a) => p.evaluate(([src, a]) => { const r = window.__roots.filter(x => x.host.isConnected).pop(); return new Function('root', 'a', 'return (' + src + ')(root, a)')(r && r.root, a); }, [f.toString(), a]);
    const state = () => D(root => ({ grids: [...root.querySelectorAll('.grid')].map(g => [...g.querySelectorAll('.title')].map(t => t.textContent)), say: root.querySelector('#say').textContent, mode: root.querySelector('h3').textContent }));
    const settle = async () => { await W(300); await p.waitForFunction(() => { const r = window.__roots.filter(x => x.host.isConnected).pop(); return r && !/Working/.test(r.root.querySelector('#say').textContent) && !r.root.querySelector('#tabs ~ #desk .top button').disabled; }); await W(500); };
    const press = async (title, label) => { const done = await D((root, a) => { const c = [...root.querySelectorAll('.card')].find(c => c.querySelector('.title').textContent.includes(a[0])); const b = c && [...c.querySelectorAll('button')].find(b => b.textContent === a[1]); if (!b) return false; b.scrollIntoView({ block: 'center' }); const q = b.getBoundingClientRect(); window.__at = [q.left + q.width / 2, q.top + q.height / 2]; return true; }, [title, label]); if (!done) return false; const [x, y] = await E(() => window.__at); if (phone) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); await W(200); return true; };
    const tapIn = async sel => { await D((root, a) => { const b = root.querySelector(a) ; b.scrollIntoView({ block: 'center' }); const q = b.getBoundingClientRect(); window.__at = [q.left + q.width / 2, q.top + q.height / 2]; }, sel); const [x, y] = await E(() => window.__at); if (phone) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); await W(200); };
    const wall = async () => (await (await call('/g?page=1')).json()).paintings.map(x => x.title);
    let v = await state();
    ok(T + 'the right code opens the desk, with the pictures in their places', (await desks()) === 1 && v.grids[0].length === 1 && v.grids[2].length === 2 && /wait for me/.test(v.mode), v);
    ok(T + 'in a closed shadow root, under a tab of the menu', await E(() => window.__roots.every(r => r.mode === 'closed') && !document.getElementById('menu').textContent.includes('Waiting')));
    const sizes = await D(root => [...root.querySelectorAll('button')].filter(b => b.offsetParent).map(b => b.getBoundingClientRect()).filter(r => r.height < 43.9 || r.width < 43.9).length);
    const wide = await D(root => root.querySelector('#desk').scrollWidth - root.querySelector('#desk').clientWidth);
    ok(T + 'every button is at least 44 px and nothing runs off the side', sizes === 0 && wide <= 0, [sizes, wide]);
    ok(T + 'the pictures are drawn, the GIF too, and a title is only text', await D(root => root.querySelectorAll('canvas[data-drawn]').length === 3 && !root.querySelector('img')));
    ok(T + 'the free limits are there', await D(root => root.querySelectorAll('.lim').length > 0));
    ok(T + 'a newer picture not looked at is marked', await D(root => !!root.querySelector('.new')));
    if (SHOTS) { await D(root => { root.querySelector('#desk').scrollTop = 0; }); await W(300); await p.screenshot({ path: PICS + 'desk-' + s + '-top.png' }); }
    await press('<img', 'Approve'); await settle(); v = await state(); ok(T + 'approve: it is on the wall', v.grids[0].length === 0 && v.grids[2].length === 3 && (await wall()).length === 3, v);
    await press('A red house', 'Pin'); await settle(); ok(T + 'pin: it is first on the wall', (await wall())[0] === 'A red house', await wall());
    if (SHOTS) { await D(root => { root.querySelector('.grid:last-of-type'); const h = root.querySelectorAll('h4')[2]; h.scrollIntoView(); }); await W(400); await p.screenshot({ path: PICS + 'desk-' + s + '-wall.png' }); }
    await press('A red house', 'Remove'); ok(T + 'remove asks for a second tap', (await wall()).length === 3); await press('A red house', 'Tap again'); await settle(); ok(T + 'and then hides it', (await wall()).length === 2 && !(await wall()).includes('A red house'), await wall());
    await tapIn('.sec button'); await settle(); v = await state(); ok(T + 'the switch: show at once', /show at once/.test(v.mode) && (await hand(3, 'Fourth')).status === 'shown', v.mode);
    await tapIn('.sec button'); await settle(); ok(T + 'and back to wait for me', (await hand(4, 'Fifth')).status === 'waiting');
    if (SHOTS) { await D(root => { const l = root.querySelectorAll('.sec'); l[l.length - 1].scrollIntoView(); }); await W(400); await p.screenshot({ path: PICS + 'desk-' + s + '-limits.png' }); }
    await tapIn('#tabs button'); ok(T + 'the other tab is the menu as it was', await E(() => getComputedStyle(document.querySelector('#menu .sh-body')).display !== 'none' && document.getElementById('bFront').offsetWidth > 0));
    if (SHOTS) await p.screenshot({ path: PICS + 'desk-' + s + '-menu-tab.png' });
    await tapIn('#tabs button:nth-child(2)'); await E(() => document.querySelector('#menu [data-close]').click()); await W(300); await E(() => document.getElementById('bMenu').click()); await W(300); ok(T + 'closing and opening the menu keeps it open until locked', (await desks()) === 1);
    ok(T + 'nothing is kept in the browser or the address', await E(k => { const all = JSON.stringify(localStorage) + JSON.stringify(sessionStorage) + location.href + document.cookie; return !all.includes(k) && !/\d{13}\.[0-9a-f]{64}/.test(all); }, KEY));
    await tapIn('#desk .top button:last-child'); await W(400);
    ok(T + 'Lock takes it all away', (await desks()) === 0 && await E(() => !window.__roots.some(r => r.host.isConnected) && getComputedStyle(document.querySelector('#menu .sh-body')).display !== 'none'));
    if (phone) await longer();
    await hold(); await enter(KEY); await p.waitForFunction(() => window.__roots.some(r => r.host.isConnected)); ok(T + 'it can be opened again', (await desks()) === 1);
    await hold(); await enter(KEY); await W(1500); ok(T + 'a second time it replaces the first', (await desks()) === 1);
    await p.reload(); await p.waitForFunction(() => window.FP && FP.ready); if (await E(() => FP.on)) await E(() => document.getElementById('fpIn').click()); await p.waitForFunction(() => !FP.on && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 180000 }); await W(1500); await menu(); ok(T + 'after a reload it is locked', (await desks()) === 0 && await E(() => window.__roots.length === 0));
    // immersive mode: the same menu
    await E(() => { document.getElementById('sImm').click(); }); ok(T + 'immersive mode is on', await E(() => document.body.classList.contains('imm'))); await E(() => document.querySelector('#menu [data-close]').click()); await W(500);
    if (phone) await E(() => history.back()); else await p.keyboard.press('Escape'); await W(600); await E(() => document.getElementById('seedLine').scrollIntoView({ block: 'center' })); await W(300);
    await hold(); await p.keyboard.type(KEY); await p.keyboard.press('Enter'); await p.waitForFunction(() => window.__roots.some(r => r.host.isConnected && r.root.querySelector('.card')), null, { timeout: 20000 }).catch(() => { });
    ok(T + 'immersive mode: it opens from its Esc menu', (await desks()) === 1);
    await E(() => { localStorage.removeItem('babel.look2.imm'); });
    ok(T + 'nothing is written to the console', !logged.length, logged.slice(0, 4)); ok(T + 'no page errors', !errors.length, errors.slice(0, 4));
    await p.close(); asked.length = 0;
    // the copy in the Claude app has no store
    p = await open(APP + '?seed=7'); cdp = phone ? await ctx.newCDPSession(p) : null; await menu(); const d1 = await dom(); await hold(); const none = !(await field()) && (await dom()) === d1; await enter(KEY); await W(900); ok(T + 'the one-file page (no store): the held spot does nothing', none && !asked.length); await p.close();
    // the dev page: a made-up key, a store in the page
    // Release 34c and before: the dev tool reads worker.js alone, so it cannot load a store that stands in several files (src/foot.js is mended in release 35).
    // The released page fails here in the same way. Left out, and said, only while both are so.
    if (/from "\.\//.test(fs.readFileSync(WORKER, 'utf8')) && !fs.readFileSync(path.join(ROOT, 'src', 'foot.js'), 'utf8').includes('may stand in several files'))
      console.log('SKIP ' + T + 'dev tools: the desk with a made-up key (this page cannot load a store of several files)');
    else {
    p = await open(HOME + 'dev/?seed=7'); await E(() => { document.getElementById('bMenu').click(); document.getElementById('bDevT').click(); document.getElementById('dDesk').click(); });
    await p.waitForFunction(() => window.__roots.some(r => r.host.isConnected && r.root.querySelector('.card')), null, { timeout: 30000 }).catch(() => { });
    ok(T + 'dev tools: the desk opens with a made-up key against a store in the page', (await desks()) === 1 && await E(() => window.__roots.filter(r => r.host.isConnected).pop().root.querySelectorAll('.card').length === 3) && !asked.length, asked.length);
    }
    await ctx.close();
  }
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
