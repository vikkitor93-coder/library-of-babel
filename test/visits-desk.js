// The desk's page "Visitors" (servers/share/stats.js) in the game, with made-up numbers, against the real worker.js. Phone (360 x 740) and PC.
//     WORKER=<servers/share/worker.js> tools/locked.sh node test/visits-desk.js [phone,pc] [shots]     shots: pictures to test/shots/stats-*.png
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), cp = require('child_process');
const WORKER = process.env.WORKER || require('./places.js').worker;
if (!fs.readFileSync(WORKER, 'utf8').includes('./stats.js')) { console.log('SKIP: this worker.js has no visit counter yet (' + WORKER + ')'); process.exit(0); }
const { DatabaseSync } = require('node:sqlite'), memory = require('./door-kv.js');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'build', 'visits-desk-site'), STORE = 'https://store.test', WEB = 'https://vikkitor93-coder.github.io', HOME = WEB + '/library-of-babel/';
const KEY = 'made-up-key-0123456789', PICS = require('./places.js').pics, SHOTS = process.argv.includes('shots');
const WANT = (process.argv[2] && process.argv[2] !== 'shots' ? process.argv[2] : 'phone,pc').split(',');
cp.execFileSync('python3', [path.join(ROOT, 'build.py'), '--site', OUT, '--store', STORE, '--live', ''], { stdio: 'ignore' });
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (!p && i !== undefined ? ' (' + JSON.stringify(i).slice(0, 600) + ')' : '')); };

// made-up sums, straight into the counter's table: days without countries, countries by week, the week that runs in the newest day. many: sixty countries over
// 35 days and more (whole weeks); else a handful
function fill(db, many) {
  db.exec('DELETE FROM sums'); if (many === null) return;
  const codes = many ? 'US DE GB FR IN BR CA JP PL NL SE NO DK FI IS IT ES PT IE CH AT BE CZ GR TR RU UA RO HU BG AU NZ CN KR TW HK SG TH VN PH ID MY PK BD IR IL SA AE EG MA ZA NG KE ET AR CL CO PE MX CU'.split(' ') : ['IS', 'US', 'DE', 'MT'];
  let r = 7; const rnd = n => (r = (r * 48271) % 2147483647) % n;
  const DAY = 86400000, monday = t => new Date(t - ((new Date(t).getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10), weeks = {}, put = (k, j) => db.prepare('INSERT INTO sums (k, j) VALUES (?, ?)').run(k, JSON.stringify(j)); let newest;
  for (let back = 0; monday(Date.now() - back * DAY) >= monday(Date.now() - 28 * DAY); back++) {
    const k = new Date(Date.now() - back * 86400000).toISOString().slice(0, 10), c = {}; let v = 0, s = 0;
    codes.forEach((cc, i) => { const n = many ? Math.floor(400 / (i + 1) ** 1.25 * (0.5 + rnd(100) / 100)) + (rnd(5) ? 0 : 3) : [14, 6, 3, 1][i] + rnd(3) * (i < 3); if (!n) return; const t = n * (60 + rnd(500)); c[cc] = [n, t]; v += n; s += t; });
    c.LI = [1, 90]; v++; s += 90;
    const part = (...w) => { const sum = w.reduce((a, b) => a + b); const out = w.map(x => Math.floor(v * x / sum)); out[0] += v - out.reduce((a, b) => a + b); return out; };
    const sec = (...w) => w.map(x => Math.floor(s * x / 100));
    const j = { v, s, len: part(30, 35, 20, 10, 5), dev: part(55, 8, 37), h: part(2, 1, 1, 1, 1, 2, 3, 4, 5, 6, 6, 7, 8, 7, 6, 6, 7, 9, 10, 11, 9, 7, 5, 3), p: sec(55, 20, 15, 5), u: [v * 2, Math.floor(v / 2), Math.floor(v / 40), Math.floor(v / 25), Math.floor(v / 60)],
      ver: { '2026-03-01 09h': Math.floor(v / 4), '2026-03-08 21h': v - Math.floor(v / 4) }, q: { Auto: Math.floor(s * 0.6), Safe: Math.floor(s * 0.05), High: Math.floor(s * 0.1) }, far: { full: Math.floor(s * 0.5), simple: Math.floor(s * 0.25) }, fps: { 20: Math.floor(s * 0.1), 30: Math.floor(s * 0.2), 50: Math.floor(s * 0.45) }, r: Math.floor(v / 90), x: Math.floor(v / 200) }, wk = weeks[monday(Date.parse(k))] || (weeks[monday(Date.parse(k))] = { v: 0, s: 0, c: {} });
    wk.v += v; wk.s += s; for (const cc in c) { const q = wk.c[cc] || (wk.c[cc] = [0, 0]); q[0] += c[cc][0]; q[1] += c[cc][1]; }
    if (!back) { j.live = { [Math.floor(Date.now() / 60000)]: many ? 17 : 2 }; newest = [k, j]; } else put(k, j);
  }
  for (const m in weeks) { const w = weeks[m]; if (m === monday(Date.now())) { for (const cc in w.c) w.c[cc].push(w.c[cc][1]); newest[1].wk = Object.assign({ m }, w); put(...newest); } else { for (const cc in w.c) if (w.c[cc][0] < 3) delete w.c[cc]; put('w:' + m, w); } }
}

(async () => {
  const mod = await import('data:text/javascript;base64,' + Buffer.from(require('./worker-src.js').source(WORKER)).toString('base64'));
  const db = new DatabaseSync(':memory:'), sql = { exec(q, ...a) { const s = db.prepare(q); if (/^SELECT/.test(q)) { const r = s.all(...a); return { toArray: () => r }; } s.run(...a); return { toArray: () => [] }; } };
  let one; const env = { OWNER_KEY: KEY, SHARES: memory(), VISITS: { idFromName: n => n, get: () => ({ fetch: (u, o) => (one || (one = new mod.VisitCounter({ storage: { sql } }))).fetch(new Request(u, o)) }) } };
  one = new mod.VisitCounter({ storage: { sql } });
  const call = (p, o) => mod.default.fetch(new Request(STORE + p, o), env);
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', proxy: { server: 'http://127.0.0.1:9' }, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const size of WANT) {
    const phone = size === 'phone', T = size + ': ', errors = [], counted = [];
    const ctx = await browser.newContext(phone ? { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
    await ctx.route('**/*', async r => { const q = r.request(), u = q.url();
      if (u === STORE + '/q') { const a = await call('/q', { method: q.method(), headers: { Origin: WEB, 'CF-Connecting-IP': '10.2.0.1' }, body: q.postData() || undefined }); return r.fulfill({ status: a.status, headers: Object.fromEntries(a.headers), body: Buffer.from(await a.arrayBuffer()) }); }
      if (u.startsWith(STORE)) return r.fulfill({ status: 404, headers: { 'access-control-allow-origin': WEB }, body: '' });
      if (u.startsWith(HOME)) { let f = new URL(u).pathname.slice('/library-of-babel/'.length); if (!f || f.endsWith('/')) f += 'index.html'; const p = path.join(OUT, f); return fs.existsSync(p) ? r.fulfill({ body: fs.readFileSync(p), contentType: f.endsWith('.js') ? 'text/javascript' : 'text/html' }) : r.fulfill({ status: 404, body: '' }); }
      if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
      if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
      if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); });
    ctx.on('request', q => { if (q.url() === STORE + '/v') counted.push(q.postData()); });
    const p = await ctx.newPage(); p.setDefaultTimeout(200000); p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { configurable: true, get: () => false }));
    await p.addInitScript(() => { window.__forcePR = 0.5; window.__noRender = true; window.__roots = []; const a = Element.prototype.attachShadow; Element.prototype.attachShadow = function (o) { const r = a.call(this, o); window.__roots.push({ root: r, host: this }); return r; }; });
    fill(db, false);
    await p.goto(HOME); await p.waitForFunction(() => window.FP && FP.ready, null, { timeout: 200000 });
    const W = ms => p.waitForTimeout(ms);
    const openDesk = async () => {
      const j = await (await call('/q', { method: 'POST', headers: { Origin: WEB, 'CF-Connecting-IP': '10.3.0.1' }, body: JSON.stringify({ w: KEY }) })).json();
      await p.evaluate(([j, at]) => { document.getElementById('bMenu').click(); new Function('o', j.c)({ sheet: document.getElementById('menu'), at, token: j.t, lasts: j.u }); }, [j, STORE + '/q']);
      await W(500);
    };
    // in the desk's closed tree
    const E = (fn, arg) => p.evaluate(([f, a]) => { const x = window.__roots.filter(r => r.host.isConnected && r.root.querySelector('#tabs')).pop(); return eval('(' + f + ')')(x.root, a); }, [fn.toString(), arg]);
    const press = text => E((root, text) => { const b = Array.from(root.querySelectorAll('button')).find(b => b.textContent === text && b.offsetParent !== null); if (b) b.click(); return !!b; }, text);
    const wait = async (fn, arg) => { for (let i = 0; i < 100; i++) { if (await E(fn, arg)) return true; await W(100); } return false; };
    const state = () => E(root => { const v = root.getElementById ? root.getElementById('vis') : root.querySelector('#vis'); const q = s => Array.from(v.querySelectorAll(s));
      return { tiles: q('.tiles .card').map(c => c.textContent), rows: q('tr[data-c]').map(r => r.dataset.c), text: v.textContent, filled: q('.map path:not(.sea), .map circle').filter(x => x.style.display !== 'none' && x.getAttribute('fill') !== '#d9d4c8').map(x => x.dataset.c).sort(),
        pick: (v.querySelector('.pick') || {}).textContent, size: q('.map path').filter(x => ['US', 'DE', 'IS'].includes(x.dataset.c)).map(x => { const b = x.getBBox(); return b.width * b.height; }), legend: q('.legend span').map(x => x.textContent), box: (v.querySelector('.map') || { getAttribute() { } }).getAttribute('viewBox'), wide: Math.max(v.scrollWidth - v.clientWidth, ...q('.sec, .tiles').map(x => x.scrollWidth - x.clientWidth)), empty: !q('.sec')[0].hidden }; });
    const shot = async (name, at) => { if (!SHOTS) return; if (at !== undefined) await E((root, at) => { const v = root.querySelector('#vis'); if (at === 0) v.scrollTop = 0; else Array.from(v.querySelectorAll('.sec h3')).find(h => h.textContent.startsWith(at)).scrollIntoView({ block: 'start' }); }, at); await W(300); fs.mkdirSync(PICS, { recursive: true }); await p.screenshot({ path: PICS + 'stats-' + size + '-' + name + '.png' }); };

    await openDesk();
    ok(T + 'the desk has a third tab', await press('Visitors'));
    await wait(root => root.querySelectorAll('#vis tr[data-c]').length); let s = await state();
    ok(T + 'the tiles: visits, hours, usual length, active now', s.tiles.length === 4 && /^Visits\d/.test(s.tiles[0]) && /^Hours played[\d.]+$/.test(s.tiles[1]) && /min/.test(s.tiles[2]) && s.tiles[3] === 'Active now (6 min)2', s.tiles);
    ok(T + 'countries sorted by visits, the one with a single visit a day named over 5 weeks', s.rows.join() === 'IS,US,DE,MT,LI', s.rows);
    ok(T + 'the map colours those, with dots for the small ones', s.filled.join() === 'DE,IS,LI,MT,US', s.filled);
    ok(T + 'and the countries have their shapes', s.size.length === 3 && s.size.every(a => a > 20), s.size);
    ok(T + 'on a ground that shows the world\'s edge', await E(root => { const b = root.querySelector('#vis .map path.sea').getBBox(); return b.width > 990 && b.height > 300; }));
    ok(T + 'a legend with numbers, five steps and none', s.legend.length === 6 && s.legend[0] === 'none' && /^3 to \d+$/.test(s.legend[1]), s.legend);
    ok(T + 'nothing is wider than the page', s.wide <= 0 && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), s.wide);
    await shot('few-top', 0); await shot('few-map', 'Map');
    await press('Today'); await wait(root => root.querySelector('#vis').textContent.includes('Countries')); await W(500); s = await state();
    ok(T + 'today: no countries, and it says why', !s.filled.length && !s.rows.length && /counted by whole weeks/.test(s.text) && /Devices/.test(s.text) && s.wide <= 0, [s.filled, s.rows, s.wide]); await shot('few-today', 0);
    await press('This week'); await W(700); s = await state(); ok(T + 'this week: in threes, the rest under the map', s.rows[0] === 'IS' && await E(root => Array.from(root.querySelectorAll('#vis tr[data-c]')).every(r => +r.children[1].textContent.replace(/,/g, '') % 3 === 0)) && /Other countries: /.test(s.text), s.rows);
    await press('5 weeks'); await W(700);
    await E(root => root.querySelector('#vis tr[data-c="US"] button').click()); await W(200); s = await state();
    ok(T + 'a row lights its country', /United States: \d+ visits, .* played, \d+ % of visits/.test(s.pick) && await E(root => root.querySelector('#vis .map path.sel').dataset.c === 'US' && root.querySelector('#vis tr.sel').dataset.c === 'US'), s.pick);
    await E(root => root.querySelector('#vis .map').scrollIntoView({ block: 'center' })); await W(300);
    // a real tap or click on Iceland, which lights its row
    const where = await E(root => { const r = root.querySelector('#vis .map path[data-c="IS"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    const tap = async () => phone ? p.touchscreen.tap(...where) : p.mouse.click(...where);
    await tap(); await W(500); s = await state();
    ok(T + 'a tap on the map picks the country and its row', /Iceland/.test(s.pick) && await E(root => (root.querySelector('#vis tr.sel') || {}).dataset?.c === 'IS'), s.pick);
    await shot('few-picked');
    const whole = s.box; await press('+'); await press('+'); await W(200); s = await state(); const zoomed = s.box;
    ok(T + 'the + button zooms', +zoomed.split(' ')[2] < +whole.split(' ')[2] / 2, [whole, zoomed]);
    const r = await E(root => { const r = root.querySelector('#vis .map').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    const cdp = await ctx.newCDPSession(p), fingers = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    if (phone) { await fingers('touchStart', [r]); for (let i = 1; i <= 5; i++) await fingers('touchMove', [[r[0] + i * 12, r[1]]]); await fingers('touchEnd', []); }
    else { await p.mouse.move(...r); await p.mouse.down(); await p.mouse.move(r[0] + 60, r[1], { steps: 5 }); await p.mouse.up(); }
    await W(300); s = await state(); ok(T + 'dragging moves the map', +s.box.split(' ')[0] < +zoomed.split(' ')[0] - 5 && s.box.split(' ')[2] === zoomed.split(' ')[2], [zoomed, s.box]);
    await W(400); await tap(); await W(80); await tap(); await W(300); s = await state(); ok(T + 'two taps: the world again', s.box === whole, [s.box, whole]);
    if (phone) { await W(400); await fingers('touchStart', [[r[0] - 30, r[1]], [r[0] + 30, r[1]]]); for (let i = 1; i <= 5; i++) await fingers('touchMove', [[r[0] - 30 - i * 14, r[1]], [r[0] + 30 + i * 14, r[1]]]); await fingers('touchEnd', []); await W(300); s = await state();
      ok(T + 'two fingers apart zoom in', +s.box.split(' ')[2] < 600, s.box); await press('World'); }
    await press('Time'); await W(300); s = await state(); ok(T + 'by time played', s.legend.some(x => /min| h/.test(x)), s.legend); await press('Visits');
    await press('Play weeks'); await W(1200); s = await state(); ok(T + 'the weeks run', /Week of \d+ \w{3}: \d+ visits/.test(s.text) && await press('Stop'), s.pick);
    await W(300); ok(T + 'and stop back at the span', !/Week of/.test((await state()).text) && await press('Play weeks') && await press('Stop'));
    // many countries
    fill(db, true); await press('5 weeks'); await wait(root => root.querySelectorAll('#vis tr[data-c]').length > 50); await W(500); s = await state();
    ok(T + 'sixty countries', s.rows.length >= 55 && s.filled.length >= 55 && s.wide <= 0, [s.rows.length, s.filled.length, s.wide]);
    await E(root => root.querySelector('#vis tr[data-c="IS"] button').click());
    await shot('many-top', 0); await shot('many-map', 'Map'); await shot('many-days', 'Visits by day'); await shot('many-countries', 'Countries'); await shot('many-devices', 'Devices'); await shot('many-run', 'How it runs'); await shot('many-end', 'These numbers');
    await press('Time'); await shot('many-time', 'Map'); await press('Visits');
    // copy
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: WEB });
    ok(T + 'copy as text', await press('Copy as text') && await wait(root => Array.from(root.querySelectorAll('#vis button')).some(b => b.textContent === 'Copied')));
    const text = await p.evaluate(() => navigator.clipboard.readText()); ok(T + 'the text holds the numbers', /Visits: [\d,]+/.test(text) && /United States: [\d,]+ visits/.test(text) && /Phone: /.test(text) && /By day/.test(text) && !text.includes('undefined') && !text.includes('NaN'), text.slice(0, 500));
    // the other tabs, and this device
    await press('Desk'); await W(200); ok(T + 'the Desk tab still works', await E(root => !root.querySelector('#desk').hidden && root.querySelector('#vis').hidden));
    await press('Menu'); await W(200); ok(T + 'and the Menu tab', await E(root => root.querySelector('#desk').hidden && root.querySelector('#vis').hidden) && await p.evaluate(() => document.getElementById('bFront').offsetWidth > 0));
    ok(T + 'opening the desk marks this device as not counted', await p.evaluate(() => localStorage.getItem('babel.look2.noCount') === 'true'));
    const n = counted.length; await p.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' }))); await W(3000); await p.evaluate(() => dispatchEvent(new Event('pagehide'))); await W(500);
    ok(T + 'and it says no more', counted.length === n, counted.slice(n));
    await press('Visitors'); await wait(root => root.querySelectorAll('#vis tr[data-c]').length);
    await E(root => { const c = root.querySelector('#vis .chk input'); c.click(); }); ok(T + 'the box takes that back', await p.evaluate(() => localStorage.getItem('babel.look2.noCount') === 'false'));
    // delete asks first
    await press('Delete all numbers'); await W(500); ok(T + 'one tap deletes nothing', db.prepare('SELECT COUNT(*) AS n FROM sums').get().n > 30);
    await press('Tap again: this cannot be undone'); await wait(root => !root.querySelector('#vis tr[data-c]')); await W(500); s = await state();
    ok(T + 'the second does, and the empty page explains itself', db.prepare('SELECT COUNT(*) AS n FROM sums').get().n === 0 && s.empty && /No visits yet/.test(s.text) && s.tiles[0] === 'Visits0', s.tiles);
    await shot('empty', 0);
    ok(T + 'no errors in the page', !errors.length, errors);
    await ctx.close();
  }
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
