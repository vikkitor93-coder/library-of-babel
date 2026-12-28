// "Found by visitors" on the page, on a phone and on a PC, against the real store code (servers/share/worker.js) with a KV in memory: the row, the list,
// sending a book in, reading and walking to one, reporting, the desk, the lobby's shelf, and a store that is away or does not know the collection.
//     tools/locked.sh node test/found.js            ONLY=first,page,send,desk,real,lobby,away   SIZE=phone or pc   PICS=<folder>: pictures found-*.png
require('./menukit');
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'build', 'found-site'), PLAIN = path.join(ROOT, 'build', 'found-app.html'), WEB = 'https://vikkitor93-coder.github.io', SITE = WEB + '/library-of-babel/', STORE = 'https://store.test', KEY = 'made-up-key-0123456789', PICS = process.env.PICS || '';
cp.execFileSync('python3', [path.join(ROOT, 'build.py'), '--site', OUT, '--store', STORE, '--live', ''], { stdio: 'ignore' }); cp.execFileSync('python3', [path.join(ROOT, 'build.py'), PLAIN], { stdio: 'ignore' });
const S = require('../src/share.js'), memory = require('./door-kv.js'), WORKER = process.env.WORKER || require('./places.js').worker;
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (!p && i !== undefined ? ' (' + (typeof i === 'string' ? i : JSON.stringify(i)) + ')' : '')); };
const part = n => !process.env.ONLY || process.env.ONLY.split(',').includes(n), SIZES = [['phone', 360, 644, true], ['pc', 1280, 800, false]].filter(s => !process.env.SIZE || s[0] === process.env.SIZE);
function standIn() {
  const boards = new WeakMap(), say = (status, j) => new Response(JSON.stringify(j), { status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });
  return { async fetch(req, env) {
    let b = boards.get(env.SHARES); if (!b) boards.set(env.SHARES, b = { list: [], once: { place: true, source: true, text: false, link: false }, n: 0 });
    const p = new URL(req.url).pathname, post = req.method === 'POST', raw = post ? Buffer.from(await req.arrayBuffer()) : null, of = s => b.list.filter(e => e.state === s).sort((x, y) => y.chosen - x.chosen || y.rank - x.rank);
    const out = e => { const o = Object.assign({}, e); delete o.state; delete o.rank; return o; };
    if (p === '/s' && post) { const id = 'STAND' + (2 + (b.n++ % 7)) + '22'; await env.SHARES.put(id, raw); return say(200, { id }); }
    if (p.startsWith('/s/')) return new Response(await env.SHARES.get(p.slice(3)));
    if (p === '/f' && !post) return say(200, { v: 1, once: b.once, list: of('shown').map(out) });
    if (p.startsWith('/f/report/')) return say(200, { ok: true });
    if (p === '/owner/flist') return say(200, { once: b.once, waiting: of('waiting'), shown: of('shown'), hidden: [], today: 0 });
    if ((p === '/f' || p === '/owner/fadd') && post) {
      const x = JSON.parse(raw.toString()), mine = p !== '/f'; for (const f of ['title', 'line', 'name']) if (/www\.|:\/\//.test(x[f] || '')) return say(400, { error: 'bad_field', field: f });
      const same = b.list.find(e => x.kind === 'source' && e.src === x.src && e.sid === String(x.id)); if (same) return say(200, { id: same.id, status: same.state, again: true });
      const id = 'E' + String(b.n++).padStart(9, '2'), e = { id, kind: x.kind, title: x.title, line: x.line || '', name: x.name || '', page: x.page || 1, day: '2026-01-01', chosen: mine, rank: b.n, state: mine || b.once[x.kind] ? 'shown' : 'waiting' };
      if (x.kind === 'source') Object.assign(e, { src: x.src, sid: String(x.id), author: x.author || '', year: String(x.year || ''), lang: x.lang || '' }); else if (x.kind === 'link') e.url = x.url; else e.code = x.code;
      b.list.push(e); return say(200, { id, status: e.state });
    }
    return say(404, { error: 'not_found' });
  } };
}
const place = vol => S.encode({ r: { b: { k: 'r', sd: 100 + vol }, df: 0, ds: 0 }, side: vol % 2, shelf: vol % 8, vol, page: 2 }, '8x1600');
(async () => {
  // the real store code where it has the collection; where it does not, a stand-in that answers as PROTOCOL says (the desk needs the real one)
  const REAL = fs.existsSync(WORKER) && fs.readFileSync(WORKER, 'utf8').includes('"/f"');
  const load = async () => REAL ? (await import('data:text/javascript;base64,' + Buffer.from(require('./worker-src.js').source(WORKER) + '\n// ' + Math.random()).toString('base64'))).default : standIn();
  let worker = await load();
  console.log(REAL ? 'with the real store code' : 'with a stand-in store: the store code here does not have the collection yet, so the desk is left out');
  const env = { OWNER_KEY: KEY, SHARES: memory() }; let visitor = 0, mode = 'up', asked = [];
  const call = async (p, body, h) => { const a = await worker.fetch(new Request(STORE + p, { method: body === undefined ? 'GET' : 'POST', headers: Object.assign({ Origin: WEB, 'CF-Connecting-IP': '10.0.' + (visitor >> 8) + '.' + (visitor++ & 255), Authorization: 'Bearer ' + KEY }, h), body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }), env); return a.json(); };
  const route = async r => {
    const q = r.request(), u = q.url();
    if (u.startsWith(STORE)) {
      const p = new URL(u).pathname; asked.push(q.method() + ' ' + p);
      if (mode === 'down') return r.abort();
      if (mode === 'old' && p.startsWith('/f')) return r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{"error":"not_found"}' });
      const h = await q.allHeaders(), headers = { 'cf-connecting-ip': '10.1.0.1' }; for (const k of ['origin', 'content-type', 'authorization']) if (h[k]) headers[k] = h[k];
      const a = await worker.fetch(new Request(u, { method: q.method(), headers, body: q.postDataBuffer() || undefined }), env), body = Buffer.from(await a.arrayBuffer());
      return r.fulfill({ status: a.status, headers: Object.assign({ 'access-control-allow-origin': '*' }, Object.fromEntries(a.headers)), body });
    }
    if (u.startsWith(SITE)) { let f = new URL(u).pathname.slice('/library-of-babel/'.length); if (f === 'app.html') return r.fulfill({ body: fs.readFileSync(PLAIN), contentType: 'text/html' }); if (f === 'hall.html') return r.fulfill({ contentType: 'text/html', body: fs.readFileSync(PLAIN, 'utf8').replace('"kind": "app"', '"kind": "site"').replace('"store": ""', '"store": "' + STORE + '"') });   // (the copy with the dev handles, as the public page)
      if (!f || f.endsWith('/')) f += 'index.html'; const p = path.join(OUT, f); return fs.existsSync(p) ? r.fulfill({ body: fs.readFileSync(p), contentType: f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream' }) : r.fulfill({ status: 404, body: '' }); }
    if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
    if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
    if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort();
  };
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', proxy: { server: 'http://127.0.0.1:9' }, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errors = [];
  const fresh = async (size, url = SITE + 'hall.html?front=books', o = {}) => {
    const ctx = await browser.newContext({ viewport: { width: size[1], height: size[2] }, hasTouch: size[3], isMobile: size[3] }), page = await ctx.newPage(); page.setDefaultTimeout(150000);
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); }); page.on('pageerror', e => errors.push('pageerror ' + e.message)); await page.route('**/*', route);
    await page.addInitScript(o => { window.__forcePR = o.pr || 0.5; window.__noRender = !o.render; if (o.claude) window.claude = {}; }, o);
    await page.goto(url); await page.waitForFunction(() => window.FP && FP.ready && window.BabelFound); return page;
  };
  const E = (p, f, a) => p.evaluate(f, a), until = (p, f, a) => p.waitForFunction(f, a), wait = ms => new Promise(r => setTimeout(r, ms));
  const shot = async (p, name, size) => { if (PICS) await wait(700); if (PICS) await p.screenshot({ path: path.join(PICS, 'found-' + name + '-' + size[0] + '.png') }); };
  const text = (p, sel) => E(p, s => { const e = document.querySelector(s); return e && e.offsetParent !== null ? e.textContent : null; }, sel);
  const emptied = async () => { env.SHARES = memory(); worker = await load(); if (REAL) for (const kind of ['text', 'link']) await call('/owner/fswitch', { kind, on: false }); };   // texts and links switched to wait; a new load: a running store remembers what it wrote
  const seed = async () => {
    await emptied();
    await call('/owner/fadd', { kind: 'place', title: 'The map of a town that is not there', line: 'Page three has street names. All of them are words.', name: 'Ann', code: place(1) });
    await call('/f', { kind: 'source', src: 'gutenberg', id: '1342', title: 'Pride and Prejudice', author: 'Jane Austen', year: 1813, lang: 'en', line: 'A real one, to set beside the noise.' });
    for (let i = 2; i < 16; i++) await call('/f', { kind: 'place', title: 'A book with <b>marks</b> ' + i, line: 'Sent in by the test, number ' + i + '.', name: 'Ben', code: place(i) });
  };
  const sent = async (p, want) => { await until(p, () => !document.getElementById('fnGo').disabled || document.getElementById('fnForm').classList.contains('hidden')); await until(p, () => !/^(|Sending\u2026)$/.test(document.getElementById('fnMsg').textContent)); const m = await text(p, '#fnMsg'); ok(want[0], m === want[1], m); };

  for (const size of SIZES) {
    const n = size[0] + ': '; mode = 'up';
    if (part('first')) {
      // the first screen and the collection together (first.js, found.js)
      await seed(); const p = await fresh(size, SITE + 'hall.html');
      const home = () => E(p, () => FP.on && FP.view === 'home' && !document.getElementById('fh').classList.contains('hidden') && !document.querySelector('.sheet:not(.hidden)'));
      const back = () => E(p, () => { while (BabelTests.goBack()); });
      const card = () => E(p, () => !document.getElementById('fhFound').classList.contains('hidden') && document.getElementById('fhFound').offsetHeight > 0);
      await until(p, () => !document.getElementById('fhFound').classList.contains('hidden'));
      ok(n + 'the first screen shows the card of the collection', await card());
      const t = await E(p, () => document.getElementById('fhFoundT').textContent); ok(n + 'with the first book on it', /town that is not/.test(t), t);
      await shot(p, 'home', size);
      await p.click('#fhFound'); await p.click('#fnItems .fn-e:nth-child(1) [data-fn="read"]'); await until(p, () => !document.getElementById('reader').classList.contains('hidden'));
      await back(); ok(n + 'first screen, a visitors\' book, and back', await home());
      await p.click('#fhFound'); await p.click('#fnItems .fn-e:nth-child(1) [data-fn="walk"]'); await until(p, () => !FP.on && !!BabelTests.glow.find);
      await E(p, () => document.getElementById('bFront').click()); await wait(500); ok(n + 'walked to it from the first screen, and back to the first screen', await home());
      // Books worth reading holds the row and the way to the real books
      await p.click('#fpBooks'); await until(p, () => FP.view === 'books');
      ok(n + 'Books worth reading holds the row, its slips fitted to their width', await E(p, () => { const r = document.getElementById('fnRow'); if (!r || r.offsetHeight <= 100) return false; const sizes = () => [...r.querySelectorAll('.slip')].map(s => s.style.fontSize).join(), was = sizes(); r.querySelectorAll('.slip>span').forEach(FP.fit); return sizes() === was; }));
      await p.click('#fpReal'); await until(p, () => { const q = document.getElementById('rbQ'); return !!q && q.offsetParent !== null; }); ok(n + 'and the way to the real books', true);
      await back(); await E(p, () => FP.goHome()); await until(p, () => FP.view === 'home');
      // sent in from what the first screen's search found
      await p.fill('#fhText', 'words written on the first screen'); await p.click('#fhGo'); await until(p, () => !!document.querySelector('#fw [data-w="more"]'));
      await p.click('#fw [data-w="more"]'); await p.click('#fGo'); await p.waitForSelector('#fOut .fn-show'); await p.click('#fOut .fn-show');
      await p.fill('#fnTitle', 'Written on the first screen'); await p.click('#fnGo'); await sent(p, [n + 'a result of the first screen\'s search can be sent in', 'It waits for a look first.']);
      await back(); await p.click('#fw [data-w="read"]'); await until(p, () => !document.getElementById('reader').classList.contains('hidden'));
      await p.click('#rMoreB'); await p.click('#mShow'); await p.fill('#fnTitle', 'Read and sent'); await p.click('#fnGo'); await sent(p, [n + 'and from its reader', 'It waits for a look first.']);
      ok(n + 'the store holds it, waiting', (await call('/owner/flist')).waiting.length >= 1);
      // "Open with"
      await back(); await p.reload(); await until(p, () => window.FP && FP.ready && !document.getElementById('fhFound').classList.contains('hidden'));
      await p.selectOption('#fhWith', 'found'); await p.reload(); await until(p, () => window.FP && FP.ready && !document.getElementById('fnList').classList.contains('hidden'));
      ok(n + 'Open with: Found by visitors opens the list', await E(p, () => document.querySelectorAll('#fnItems .fn-e').length === 12));
      await back(); ok(n + 'and closing it leaves the first screen', await home());
      // server away: chosen to open with the collection, nothing kept
      mode = 'down'; await E(p, () => localStorage.removeItem('babel.look2.found')); await p.reload(); await until(p, () => window.FP && FP.ready); await wait(2500);
      ok(n + 'server away: the first screen without the card, nothing hangs', await home() && !(await card()));
      await p.click('#fpBooks'); ok(n + 'server away: the books page without a row', await E(p, () => FP.view === 'books' && !document.getElementById('fnRow')));
      await p.context().close(); mode = 'up';
      // inside the Claude app there is no server: one line, nothing asked
      asked = []; const a = await fresh(size, SITE + 'app.html', { claude: true }); await E(a, () => FP.openWith('found')); await a.reload(); await until(a, () => window.FP && FP.ready && window.BabelFound); await wait(2500);
      ok(n + 'in the Claude app: the first screen without the card', await E(a, () => FP.on && FP.view === 'home' && document.getElementById('fhFound').classList.contains('hidden') && !document.querySelector('.sheet:not(.hidden)')));
      await a.click('#fpBooks'); await until(a, () => !!document.getElementById('fnRow'));
      ok(n + 'in the Claude app: the books page says it in one line', await E(a, () => { const r = document.getElementById('fnRow'); return r.querySelectorAll('p').length === 1 && /public page/.test(r.textContent); }) && !asked.length, asked);
      await a.context().close();
    }
    if (part('page')) {
      await emptied(); let p = await fresh(size);
      await wait(1500); ok(n + 'an empty collection shows no row, and the game is ready', await E(p, () => !document.getElementById('fnRow') && FP.ready));
      await seed(); await p.reload(); await until(p, () => window.FP && FP.ready && document.querySelector('#fnRow .fb'));
      const row = await E(p, () => { const r = document.getElementById('fnRow'); return { last: [...document.querySelectorAll('#fpRows>.fs')].pop() === r, books: r.querySelectorAll('.fb[data-id]:not(.none)').length, head: r.querySelector('h2').textContent, chosen: r.querySelector('.fb').classList.contains('chosen'), title: r.querySelector('.fc h3').textContent, tags: r.querySelectorAll('.fc b.x, .slip b').length }; });
      ok(n + 'the row stands under the others, the chosen book first', row.last && row.head === 'Found by visitors' && row.books === 12 && row.chosen && /town that is not there/.test(row.title), row);
      await E(p, () => document.querySelectorAll('#fnRow .fb')[1].click()); const t2 = await text(p, '#fnRow .fc h3'); ok(n + 'what was typed is shown as text, never as HTML', /<b>marks<\/b> 15/.test(t2) && row.tags === 0, t2);
      await E(p, () => FP.draw()); ok(n + 'the row stays when the shelves are drawn again', await E(p, () => [...document.querySelectorAll('#fpRows>.fs')].pop().id === 'fnRow'));
      await E(p, () => { document.querySelectorAll('#fnRow .fb')[0].click(); document.getElementById('fnRow').scrollIntoView({ block: 'start' }); }); await wait(600); await shot(p, 'row', size);
      ok(n + 'no page is wider than the screen', await E(p, () => document.getElementById('fp').scrollWidth <= innerWidth));
      await p.click('#fnRow [data-fn="all"]');
      const L = () => E(p, () => ({ n: document.querySelectorAll('#fnItems .fn-e').length, more: !document.getElementById('fnMore').classList.contains('hidden'), first: document.querySelector('#fnItems h3').textContent }));
      let l = await L(); ok(n + 'the full list: twelve at a time, chosen first', l.n === 12 && l.more && /town/.test(l.first), l); await shot(p, 'list', size);
      await p.click('#fnMore'); l = await L(); ok(n + 'then the rest', l.n === 16 && !l.more, l);
      await p.click('#fnTabs [data-tab="chosen"]'); l = await L(); ok(n + 'Chosen shows the owner\'s only', l.n === 1 && !l.more, l); await p.click('#fnTabs [data-tab="new"]');
      ok(n + 'a real book offers Read and Walk to it', await E(p, () => { const c = [...document.querySelectorAll('#fnItems .fn-e')].find(c => /Pride/.test(c.textContent)); return !c || !!c.querySelector('[data-fn="walk"]') && !!c.querySelector('[data-fn="read"]'); }));
      // report
      await p.click('#fnItems .fn-e:nth-child(2) [data-fn="report"]'); await p.click('#askYes'); await until(p, () => /Reported/.test(document.querySelector('#fnItems .fn-e:nth-child(2) .fn-foot').textContent)); ok(n + 'Report asks once, then says it is reported', asked.some(x => /^POST \/f\/report\//.test(x)));
      // read and walk
      await p.click('#fnItems .fn-e:nth-child(1) [data-fn="read"]'); await until(p, () => !document.getElementById('reader').classList.contains('hidden'));
      ok(n + 'Read opens the book at its page', await E(p, () => +document.getElementById('rPage').value === 3 && !document.getElementById('fnList').classList.contains('open')), await E(p, () => document.getElementById('rPage').value));
      await E(p, () => { while (BabelTests.goBack()); }); await p.click('#fnRow [data-fn="walk"]'); await until(p, () => !FP.on && BabelTests.glow.find && !document.querySelector('.sheet:not(.hidden)'));
      ok(n + 'Walk to it stands before its shelf', await E(p, () => BabelTests.glow.find.vol === 1 && BabelTests.glow.find.shelf === 1));
      await p.context().close();
    }
    if (part('send')) {
      await seed(); const p = await fresh(size); await until(p, () => BabelFound.can());
      // from an open book's More
      await E(p, () => BabelTests.openBookAt({ side: 0, shelf: 2, vol: 40, floor: BabelTests.BM.S(7), seg: BabelTests.BM.S(9) }, {}));
      await until(p, () => !document.getElementById('reader').classList.contains('hidden')); await p.click('#rMoreB'); await p.click('#mShow');
      await p.fill('#fnTitle', 'Found on floor seven'); await p.fill('#fnLine', 'It was on the third shelf.'); await p.fill('#fnName', 'Cleo');
      ok(n + 'the form says that everyone will see it', /Everyone will see it\./.test(await text(p, '#fnAll'))); await shot(p, 'form', size);
      await p.click('#fnGo'); await sent(p, [n + 'a place is on the shelf at once', 'It is on the shelf.']);
      await p.click('#fnSee'); await until(p, () => document.querySelector('#fnItems h3')); ok(n + 'See it there', await E(p, () => [...document.querySelectorAll('#fnItems h3')].some(h => h.textContent === 'Found on floor seven')));
      await E(p, () => { while (BabelTests.goBack()); });
      // a found passage
      await E(p, () => (document.getElementById('fpFind') || document.getElementById('bFind')).click()); await p.fill('#fText', 'words that somebody typed in here'); await p.click('#fGo'); await p.waitForSelector('#fOut .fn-show'); await p.click('#fOut .fn-show');
      ok(n + 'the name is kept for next time', await E(p, () => document.getElementById('fnName').value === 'Cleo')); ok(n + 'it says beforehand that words wait', /waits for a look first/.test(await text(p, '#fnAll')));
      await p.fill('#fnTitle', 'My sentence'); await p.click('#fnGo'); await sent(p, [n + 'a found passage waits for a look', 'It waits for a look first.']);
      await E(p, () => { while (BabelTests.goBack()); });
      // a book of his own front page
      await E(p, () => FP.finds.push({ id: 'findtest', name: 'Kept here', ref: { r: { b: { k: 'r', sd: 5 }, df: 0, ds: 0 }, mv: 2, side: 1, shelf: 3, vol: 9, page: 4 }, note: '', at: 1 }));
      await E(p, () => { FP.draw(); FP.pick('B', 'findtest'); }); await p.click('#fpB [data-do="show"]'); await until(p, () => !document.getElementById('fnSend').classList.contains('hidden'));
      ok(n + 'from the reader\'s own front page, with its name and page', await E(p, () => document.getElementById('fnTitle').value === 'Kept here' && document.getElementById('fnPage').value === '5'));
      await p.click('#fnGo'); await sent(p, [n + 'and it is on the shelf', 'It is on the shelf.']); await E(p, () => { while (BabelTests.goBack()); });
      // a web address
      await p.click('#fnEnd button'); await p.fill('#fnUrl', 'https://example.com/a-page'); await p.fill('#fnTitle', 'A page about libraries'); await p.click('#fnGo'); await sent(p, [n + 'a web address waits', 'It waits for a look first.']);
      await E(p, () => { while (BabelTests.goBack()); }); await p.click('#fnEnd button'); await p.fill('#fnUrl', 'https://example.com/other'); await p.fill('#fnTitle', 'see www.example.com'); await p.click('#fnGo'); await sent(p, [n + 'an address in the title is refused in plain words', 'The title was not taken. Web addresses are not taken in titles, lines or names.']);
      const d = await call('/owner/flist'); ok(n + 'the store holds them as it should', d.waiting.map(e => e.kind).sort().join() === 'link,text' && d.shown.length === 18, [d.waiting.map(e => e.kind), d.shown.length]);
      await p.context().close();
    }
    if (part('desk') && REAL) {
      await seed(); await call('/f', { kind: 'link', title: 'A page that waits', line: 'Please look.', name: 'Dee', url: 'https://example.com/waits' }); const p = await fresh(size);
      // the desk as the last line of the menu opens it (foot.js). Its root is closed to the page: it is opened here instead
      await E(p, () => { const real = Element.prototype.attachShadow; Element.prototype.attachShadow = function () { return window.__root = real.call(this, { mode: 'open' }); }; document.getElementById('bFront').click(); });
      await E(p, async ([to, w]) => { const j = await (await fetch(to, { method: 'POST', body: JSON.stringify({ w }) })).json(); while (BabelTests.goBack()); (document.getElementById('fpFind') || document.getElementById('bFind')).click(); while (BabelTests.goBack()); const m = document.getElementById('menu'); m.classList.remove('hidden'); new Function('o', j.c)({ sheet: m, at: to, token: j.t, lasts: j.u }); m.style.zIndex = 90; }, [STORE + '/q', KEY]);
      const D = (f, a) => E(p, f, a), cards = list => D(k => [...window.__root.querySelectorAll('[data-list="' + k + '"] .card .title')].map(t => t.textContent), list), tapIn = (list, i, label) => D(([k, i, label]) => [...window.__root.querySelectorAll('[data-list="' + k + '"] .card')][i].querySelectorAll('button').forEach(b => { if (b.textContent === label) b.click(); }), [list, i, label]);
      await until(p, () => window.__root && window.__root.querySelector('[data-list="waiting"] .card'));
      ok(n + 'the desk lists what waits, is hidden and is shown', (await cards('waiting')).length === 1 && (await cards('hidden')).length === 0 && (await cards('shown')).length === 16);
      await D(() => window.__root.querySelector('[data-list="waiting"]').previousElementSibling.parentNode.previousElementSibling.scrollIntoView()); await wait(400); await shot(p, 'desk', size);
      await tapIn('waiting', 0, 'Yes'); await until(p, () => !window.__root.querySelector('[data-list="waiting"] .card')); ok(n + 'Yes puts it on the shelf', (await call('/f')).list.some(e => e.title === 'A page that waits'));
      await D(() => window.__root.querySelector('[data-list="shown"]').scrollIntoView()); await wait(300); await shot(p, 'desk-shown', size);
      const was = await cards('shown'); await tapIn('shown', 3, 'Move up'); await until(p, t => window.__root.querySelectorAll('[data-list="shown"] .card .title')[2].textContent === t, was[3]); ok(n + 'Move up', true);
      await tapIn('shown', 2, 'Remove'); await tapIn('shown', 2, 'Tap again'); await until(p, () => window.__root.querySelectorAll('[data-list="shown"] .card').length === 16); ok(n + 'Remove asks twice', !(await cards('shown')).includes(was[3]));
      await D(() => window.__root.querySelector('[data-kind="text"]').click()); await until(p, () => /show at once/.test(window.__root.querySelector('[data-kind="text"]').textContent)); ok(n + 'a switch', (await call('/f')).once.text === true);
      await D(() => { const r = window.__root; r.querySelector('input[aria-label="Web address"]').value = 'https://example.org/chosen'; r.querySelector('input[aria-label="Title"]').value = 'Chosen at the desk'; [...r.querySelectorAll('button')].find(b => b.textContent === 'Add it to the shelf').click(); });
      await until(p, () => /Chosen at the desk/.test(window.__root.querySelector('[data-list="shown"]').textContent)); ok(n + 'a chosen link added at the desk', (await call('/f')).list.some(e => e.title === 'Chosen at the desk' && e.chosen));
      await D(() => window.__root.querySelector('select').scrollIntoView()); await wait(300); await shot(p, 'desk-add', size);
      await p.context().close();
    }
    if (part('real')) {
      // a real book, both ways: from the search under its result (and from the reader), and back out of the list into the library (realbooks.js; its made-up source lives in the page)
      await emptied(); const p = await fresh(size); await until(p, () => BabelFound.can() && window.BabelReal);
      await E(p, () => { BabelReal.samples('ia'); BabelReal.show(); }); await p.fill('#rbQ', 'lamp keeper'); await p.click('#rbGo'); await p.waitForSelector('#rbOut .rbshow .fn-show');
      await p.click('#rbOut .rbshow .fn-show'); ok(n + 'under a real book: Show it to everyone', await E(p, () => /Lamp Keeper/.test(document.getElementById('fnTitle').value) && document.getElementById('fnPageL').classList.contains('hidden')));
      await p.click('#fnGo'); await sent(p, [n + 'a real book is on the shelf at once', 'It is on the shelf.']); await E(p, () => { while (BabelTests.goBack()); });
      await E(p, () => BabelReal.show()); await p.click('#rbOut [data-do="read"]'); await until(p, () => !document.getElementById('reader').classList.contains('hidden'));
      await p.click('#rMoreB'); await p.click('#mShow'); ok(n + 'from the reader it goes in as its source, not as its text', await E(p, () => document.getElementById('fnPageL').classList.contains('hidden') && !/All of this text/.test(document.getElementById('fnForm').textContent)));
      await p.click('#fnGo'); await sent(p, [n + 'and it is the same entry', 'It is on the shelf already.']);
      const l = (await call('/f')).list; ok(n + 'the store holds one source entry', l.length === 1 && l[0].kind === 'source' && l[0].src === 'ia', l);
      await E(p, () => { while (BabelTests.goBack()); }); await E(p, () => BabelFound.list()); await p.click('#fnItems [data-fn="read"]');
      await until(p, () => !document.getElementById('reader').classList.contains('hidden')); ok(n + 'a listed real book opens in the reader', await E(p, () => !!BabelTests.st.book.fb && /^ownrb/.test(BabelTests.st.book.fb.id)));
      await E(p, () => { while (BabelTests.goBack()); }); await E(p, () => BabelFound.list()); await p.click('#fnItems [data-fn="walk"]'); await until(p, () => !FP.on && !!BabelTests.glow.find); ok(n + 'and Walk to it stands before its shelf', true);
      await p.context().close();
    }
    if (part('lobby')) {
      await seed(); const p = await fresh(size, SITE + 'hall.html?front=books', { render: true, pr: 1 }); await until(p, () => BabelFound.entries().length);
      await E(p, () => (document.getElementById('fpLobby') || document.getElementById('fpIn')).click()); await until(p, () => window.BabelLobby && BabelLobby.LOB.on && BabelLobby.LOB.built && !BabelLobby.LOB.opening);
      const put = await E(p, () => { const L = BabelLobby.LOB, V = [...L.put.values()]; return { found: V.filter(x => x.found).length, all: V.filter(x => x.foundAll).length, yours: V.filter(x => x.item && x.item.kind === 'new').length }; });
      ok(n + 'in the lobby the lower shelf of Your books is theirs', put.found === 4 && put.all === 1 && put.yours === 1, put);
      await E(p, () => { const L = BabelLobby.LOB; L.glide = null; Object.assign(L.me, { x: 2.6, z: 3.9, yaw: -Math.PI / 2, pitch: 0.04, y: 0 }); }); await wait(3000); await shot(p, 'lobby', size);
      const acts = await E(p, () => { const L = BabelLobby.LOB; return [...L.put.values()].filter(x => x.found).map(x => x.found.title); });
      ok(n + 'with the first of them, the chosen one first', /town/.test(acts[0]), acts);
      await p.context().close();
    }
    if (part('away')) {
      await seed(); mode = 'up'; const p = await fresh(size); await until(p, () => document.querySelector('#fnRow .fb'));
      mode = 'down'; await p.reload(); await until(p, () => window.FP && FP.ready && document.querySelector('#fnRow .fb')); ok(n + 'server down: the last list is kept on the device', true);
      await E(p, () => localStorage.clear()); await p.reload(); await until(p, () => window.FP && FP.ready); await wait(2000); ok(n + 'server down and nothing kept: no row, the game is ready', await E(p, () => !document.getElementById('fnRow') && !document.getElementById('fnEnd')));
      mode = 'old'; await p.reload(); await until(p, () => window.FP && FP.ready); await wait(2000); ok(n + 'a store without the collection: no row, nothing offered', await E(p, () => !document.getElementById('fnRow') && !BabelFound.can()));
      mode = 'up'; asked = []; const a = await fresh(size, SITE + 'app.html?front=books', { claude: true }); await until(a, () => document.getElementById('fnRow'));
      ok(n + 'inside the Claude app: one line with the link to the public page', await E(a, () => { const r = document.getElementById('fnRow'); return /public page/.test(r.textContent) && /^https:/.test(r.querySelector('a').href) && !r.querySelector('.fb'); }) && !asked.length, asked);
      await p.context().close(); await a.context().close();
      const dev = await fresh(size, SITE + 'dev/'); await E(dev, () => document.querySelector('#dFound [data-m="samples"]').click()); await until(dev, () => BabelFound.entries().length === 48);
      ok(n + 'dev card: twelve of every kind', await E(dev, () => ['place', 'source', 'text', 'link'].every(k => BabelFound.entries().filter(e => e.kind === k).length === 12)));
      for (const [m, c] of [['empty', () => !BabelFound.entries().length && BabelFound.can()], ['down', () => !BabelFound.can()], ['reported', () => BabelFound.entries().length === 48], ['waiting', () => BabelFound.can()]]) { await E(dev, m => document.querySelector('#dFound [data-m="' + m + '"]').click(), m); await wait(500); ok(n + 'dev card: ' + m, await E(dev, c)); }
      await dev.context().close();
    }
  }
  ok('no errors on the page', !errors.length, errors.slice(0, 5));
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
