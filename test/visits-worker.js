// The visit counter (servers/share/stats.js) and the desk's way to it, against the real worker.js, with SQLite and a clock of the test's own.
//     WORKER=<servers/share/worker.js> node test/visits-worker.js
const fs = require('fs');
const WORKER = process.env.WORKER || require('./places.js').worker;
if (!fs.readFileSync(WORKER, 'utf8').includes('./stats.js')) { console.log('SKIP: this worker.js has no visit counter yet (' + WORKER + ')'); process.exit(0); }
const { DatabaseSync } = require('node:sqlite'), memory = require('./door-kv.js');
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (!p && i !== undefined ? ' (' + JSON.stringify(i).slice(0, 500) + ')' : '')); };
const KEY = 'made-up-key-0123456789', WEB = 'https://vikkitor93-coder.github.io', AT = 'https://store.test', DAY = 86400000;
const realNow = Date.now; let now = Date.UTC(2026, 2, 10, 14, 30); Date.now = () => now;   // a Tuesday

// a Durable Object with SQLite, as far as the counter uses one; counts the rows written
function objects(Class) {
  const db = new DatabaseSync(':memory:'), c = { written: 0, db };
  const sql = { exec(q, ...a) { const s = db.prepare(q); if (/^SELECT/.test(q)) { const r = s.all(...a); return { toArray: () => r }; } const r = s.run(...a); if (!/^CREATE/.test(q)) c.written += Number(r.changes); return { toArray: () => [] }; } };
  let one = null; c.asked = 0; c.ns = { idFromName: n => n, get: () => ({ fetch: (u, o) => { c.asked++; return c.it().fetch(new Request(u, o)); } }) };
  c.it = () => one || (one = new Class({ storage: { sql, setAlarm: t => { c.alarm = t; } } }));
  c.restart = () => { one = null; };
  c.rows = () => db.prepare('SELECT k, j FROM sums ORDER BY k').all().map(r => [r.k, JSON.parse(r.j)]);
  return c;
}

(async () => {
  const mod = await import('data:text/javascript;base64,' + Buffer.from(require('./worker-src.js').source(WORKER) + '\n// ' + Math.random()).toString('base64'));
  const worker = mod.default, o = objects(mod.VisitCounter), env = { OWNER_KEY: KEY, SHARES: memory(), VISITS: o.ns };
  let who = 0;
  const send = async (body, x = {}) => { const h = { 'CF-Connecting-IP': x.ip || '10.0.' + (who >> 8) + '.' + (who++ & 255) }; if (x.origin !== null) h.Origin = x.origin || WEB;
    const req = new Request(AT + (x.path || '/v'), { method: x.method || 'POST', headers: h, body: x.method === 'GET' || x.method === 'OPTIONS' ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
    Object.defineProperty(req, 'cf', { value: { country: x.cc === undefined ? 'IS' : x.cc, city: 'Sometown' } });
    const r = await worker.fetch(req, x.env || env); return { status: r.status, head: Object.fromEntries(r.headers), text: await r.text() }; };
  const start = (cc, more, x) => send(Object.assign({ k: 1, n: 1, a: 0, dev: 0, ver: '2026-03-09 11h' }, more), Object.assign({ cc }, x));
  let token = '', tokenAt = 0;
  const desk = async (b, x = {}) => { if (!token || x.fresh || now - tokenAt > 1800000 || now < tokenAt) tokenAt = now, token = JSON.parse((await send({ w: KEY }, { path: '/q', ip: '10.9.9.' + (who++ & 255) })).text).t; const r = await send({ t: x.token || token, p: 'visits', b }, { path: '/q', ip: '10.9.8.1', env: x.env }); return { status: r.status, head: r.head, d: (() => { try { return JSON.parse(r.text); } catch (e) { return null; } })(), text: r.text }; };
  const read = async span => (await desk({ span: span || 'week' })).d;
  const monday = t => t - ((new Date(t).getUTCDay() + 6) % 7) * DAY - t % DAY, nextWeek = () => { now = monday(now) + 7 * DAY + 10 * 3600000; }, iso = t => new Date(t).toISOString().slice(0, 10);
  const wipe = async () => desk({ wipe: true });

  // ---------- sums ----------
  let r = await start('IS'); ok('a message is taken and answered with nothing', r.status === 204 && r.text === '' && r.head['access-control-allow-origin'] === WEB, r);
  await start('IS', { dev: 2 }); await start('IS', { dev: 1, r: 1 });
  let d = await read();
  ok('three visits, by device, hour, version and country', d.total.v === 3 && d.total.dev.join() === '1,1,1' && d.total.h[14] === 3 && d.total.ver['2026-03-09 11h'] === 3 && JSON.stringify(d.countries) === '[["IS",3,0]]' && d.total.r === 1, d);
  ok('one row written per message', o.written === 3, o.written);
  await wipe();
  // one visit: start, the first minute, five minutes, put away
  const ip = '10.1.1.1';
  await start('NO', {}, { ip }); now += 60000;
  await send({ k: 1, a: 60, s: 60, p: [50, 0, 10, 0], len: [0, 1], on: 60, q: 'Auto', f: 1, fps: 5, u: [2, 1, 0, 0, 0] }, { ip, cc: 'NO' }); now += 240000;
  await send({ k: 1, a: 300, s: 240, p: [0, 200, 0, 40], len: [1, 2], on: 240, q: 'Auto', f: 0, fps: 3, u: [0, 0, 1, 1, 1], x: 1 }, { ip, cc: 'NO' }); now += 30000;
  await send({ k: 1, a: 330, s: 30, p: [30, 0, 0, 0], on: 30, q: 'Safe', f: 0, fps: 2 }, { ip, cc: 'NO' });
  await start('NO'); await start('NO'); d = await read();
  const t = d.total;
  ok('seconds add up once: 330', t.s === 330 && JSON.stringify(d.countries) === '[["NO",3,330]]', [t.s, d.countries]);
  ok('the visit stands in one length only, the last it reached', t.len.join() === '2,0,1,0,0', t.len);
  ok('where the time went and what was used', t.p.join() === '80,200,10,40' && t.u.join() === '2,1,1,1,1', [t.p, t.u]);
  ok('how it runs is weighed by the seconds with the picture', t.q.Auto === 250 && t.q.Safe === 30 && t.far.full === 50 && t.far.simple === 230 && t.fps['50'] === 50 && t.fps['30'] === 200 && t.x === 1, [t.q, t.far, t.fps]);

  // ---------- active now: closed without a word ----------
  await wipe(); now += DAY;
  await start('SE', {}, { ip }); ok('a page that just came is here now', (await read()).live === 1);
  now += 60000; await send({ k: 1, a: 60, s: 60, p: [60, 0, 0, 0], on: 60 }, { ip }); ok('and once only after its next message', (await read()).live === 1);
  now += 300000; await send({ k: 1, a: 360, s: 300, p: [300, 0, 0, 0], on: 300 }, { ip }); ok('also five minutes later', (await read()).live === 1);
  now += 8 * 60000; d = await read(); ok('gone without a word: not here after a few minutes, its time stays', d.live === 0 && d.total.s === 360 && d.total.v === 1, [d.live, d.total.s]);

  // ---------- small countries ----------
  await wipe(); nextWeek(); const w1 = iso(monday(now));
  for (let i = 0; i < 4; i++) await start('IS'); for (let i = 0; i < 2; i++) await start('LI'); await start('MT'); await start('XX'); await start(''); await start('T1');
  const has = (x, ...cc) => cc.some(c => JSON.stringify(x).includes('"' + c + '"'));
  d = await read(); ok('under 3 visits a country is not named', d.countries.map(c => c[0]).join() === 'IS' && d.other[0] === 7 && d.base[0] === 10 && !has(d, 'LI', 'MT', '??'), [d.countries, d.other]);
  ok('the week that runs is given out in threes: 4 visits show as 3', d.countries[0][1] === 3 && d.weeks.length === 1 && d.weeks[0].d === w1 && d.weeks[0].o[0] === 7, d.weeks);
  { const looks = []; for (let i = 0; i < 4; i++) { await start('IS', { s: 1 }); looks.push((await read()).countries[0].slice(1).join('/')); } ok('so looking twice shows no single visit, and no single visit\'s time', new Set(looks.map(x => +x.split('/')[0])).size === 2 && looks.every(x => +x.split('/')[0] % 3 === 0) && looks[0] === '3/0', looks); }
  d = await read('today'); ok('today: no country at all, by day none is kept', d.countries.length === 0 && d.total.v === 14 && !has(d, 'IS') && d.days.every(x => Object.keys(x).join() === 'd,v,s'), d);
  const day0 = o.rows().filter(x => /^\d{4}-\d\d-\d\d$/.test(x[0])); ok('nor in the store: the days have no countries, only the week that runs has', day0.every(x => !('c' in x[1])) && day0.filter(x => x[1].wk).length === 1 && Object.keys(day0.find(x => x[1].wk)[1].wk.c).length === 4, day0.map(x => [x[0], Object.keys(x[1])]));
  now += DAY; await start('LI'); d = await read(); ok('the week goes on over the days, in one row', d.countries.some(c => c[0] === 'LI' && c[1] === 3) && o.rows().filter(x => x[1].wk).length === 1, d.countries);
  ok('an alarm is set for Monday', o.alarm === monday(now) + 7 * DAY + 60000, o.alarm);
  // the week is over: nobody comes, the alarm closes it
  now = monday(now) + 7 * DAY + 60000; await o.it().alarm(); let raw = o.rows(); const closed = raw.find(x => x[0] === 'w:' + w1);
  ok('the week over: the countries with 3 visits or more stay, exact', closed && JSON.stringify(Object.keys(closed[1].c).sort()) === '["IS","LI"]' && closed[1].c.IS[0] === 8 && closed[1].v === 15, closed);
  ok('the names of the small ones are nowhere any more', !has(raw, 'MT', '??') && !raw.some(x => x[1].wk), raw.map(x => x[0]));
  d = await read('week'); ok('the new week is empty', d.total.v === 0 && !d.countries.length && !d.weeks.length, d);
  d = await read('weeks'); ok('and the old one is among the 5 weeks', d.countries.map(c => c[0] + c[1]).join() === 'IS8,LI3' && d.other[0] === 4 && d.total.v === 15, [d.countries, d.other]);
  // without an alarm the first message or the first look closes it
  await start('NO'); await start('NO'); nextWeek(); await start('SE'); raw = o.rows(); ok('a week with 2 visits from a country: its name goes with the first message of the next', !has(raw, 'NO') && raw.filter(x => x[0].startsWith('w:')).length === 2, raw.map(x => x[0]));
  nextWeek(); await read('all'); ok('or with the first look at the desk', !has(o.rows(), 'SE'), o.rows().map(x => x[0]));
  for (let i = 0; i < 5; i++) await start('IS'); await start('LI');
  { // every span taken from every other, and every week by itself: 0, or 3 and more
    const all = { week: await read('week'), weeks: await read('weeks'), all: await read('all') }, of = (x, c) => (x.countries.find(y => y[0] === c) || [0, 0])[1], small = [];
    for (const a of Object.keys(all)) for (const b of Object.keys(all)) for (const c of ['IS', 'LI', 'NO', 'SE', 'MT', 'DE']) { const n = of(all[a], c) - of(all[b], c); if (n > 0 && n < 3) small.push([a, b, c, n]); }
    for (const w of all.all.weeks) for (const c in w.c) if (w.c[c][0] < 3) small.push([w.d, c]); ok('no span taken from another leaves a country with 1 or 2 visits', !small.length && all.all.countries.length === 2, [small, all.all.countries]);
    ok('sums and weeks agree', all.all.weeks.reduce((n, w) => n + w.v, 0) === all.all.total.v && all.all.base[0] === all.all.total.v && all.all.countries.reduce((n, c) => n + c[1], 0) + all.all.other[0] === all.all.base[0], [all.all.base, all.all.total.v]); }
  { // made-up weeks at random: the same, for anybody who looks after every single visit
    let seed = 5; const rnd = n => (seed = (seed * 48271) % 2147483647) % n, last = {}; let odd = 0; await wipe(); nextWeek();
    for (let i = 0; i < 160; i++) { if (!rnd(9)) now += DAY; else now += 60000; await start(['IS', 'IS', 'DE', 'FR', 'MT', 'LI', 'NO'][rnd(7)]); const x = await read('week'); if (last.m === x.from) for (const c of x.countries) { const was = (last.c[c[0]] || 0), n = c[1] - was; if (n && n < 3) odd++; } last.m = x.from; last.c = Object.fromEntries(x.countries.map(c => [c[0], c[1]])); }
    ok('looking after every visit of 160, no number of a country ever goes up by 1 or 2', odd === 0, odd); }
  await wipe(); await start('IS'); await start('IS'); await start('IS'); now += 420 * DAY; await start('IS'); d = await read('all'); const keys = o.rows().map(x => x[0]);
  ok('after 400 days only months and weeks are left', keys.filter(k => k.length === 7).length === 1 && keys.filter(k => k.length === 10).length === 1 && keys.filter(k => k.startsWith('w:')).length === 1 && d.total.v === 4 && d.countries.join() === 'IS,3,0' && d.other[0] === 1, [keys, d.total.v, d.countries]);
  ok('nothing of a visitor is in the store: no address, city, or number of a visitor', (() => { const all = JSON.stringify(o.rows()); return !/10\.\d+\.\d+\.\d+|Sometown|\d{2}:\d{2}:\d{2}/.test(all); })(), o.rows());
  ok('nor anywhere else: the KV was not written', env.SHARES.writes === 0, env.SHARES.writes);

  // ---------- a visit over midnight ----------
  await wipe(); now = Date.UTC(2027, 5, 1, 23, 59); await start('IS', {}, { ip });   // a Tuesday
  now += 120000; await send({ k: 1, a: 120, s: 100, p: [100, 0, 0, 0], len: [0, 1], on: 120 }, { ip });
  d = await read('week'); const a = d.days.find(x => x.d === '2027-06-01');
  ok('over midnight a visit stays with the day it began', a && a.v === 1 && a.s === 100 && d.total.len.join() === '0,1,0,0,0' && d.live === 1, d);

  // ---------- what is refused ----------
  await wipe(); const before = o.written, m = { k: 1, n: 1, a: 0, s: 1 };
  for (const origin of ['https://example.com', 'null', null]) ok('wrong origin (' + origin + ')', (await send(m, { origin })).status === 403);
  ok('not a POST', (await send('', { method: 'GET' })).status === 405);
  ok('too large', (await send(JSON.stringify({ k: 1, z: 'x'.repeat(800) }))).status === 413);
  for (const bad of ['', 'x', 'null', '5', '{}', '{"k":2}', '[1]']) if ((await send(bad)).status !== 400) ok('rubbish: ' + bad, false);
  ok('none of them wrote', o.written === before, o.written - before);
  await send({ k: 1, n: 1, a: -5, s: 1e12, p: [1e9, 1e9, 1e9, 1e9], u: [1e9, -1, 1.5, '3', 99], dev: 7, ver: '<b>', q: '<img>', f: 9, fps: 1e9, r: 2, x: 1e9, len: [4, 9], on: 1e9 });
  d = await read(); ok('wild numbers are cut to sane ones', d.total.s === 420 && d.total.p.join() === '420,0,0,0' && d.total.u.join() === '40,0,0,0,10' && d.total.v === 1 && d.total.dev.join() === '0,0,1' && !Object.keys(d.total.ver).length && !Object.keys(d.total.q).length && d.total.x === 5 && d.total.fps['120'] === 420, d.total);
  for (let i = 0; i < 20; i++) await start('IS', { ver: '2027-01-' + (10 + i) }); d = await read(); ok('no more than 13 kinds of version a day', Object.keys(d.total.ver).length === 13 && d.total.ver.other === 8, d.total.ver);
  let taken = 0; for (let i = 0; i < 130; i++) if ((await send(m, { ip: '10.5.5.5' })).status === 204) taken++; ok('one address: 120 messages an hour', taken === 120, taken);
  now += 3600001; ok('and again the next hour', (await send(m, { ip: '10.5.5.5' })).status === 204);

  // ---------- the day's limit ----------
  await wipe(); await start('IS'); const day = new Date(now).toISOString().slice(0, 10), row = o.rows()[0][1]; row.msg = 20000; o.db.prepare('UPDATE sums SET j = ? WHERE k = ?').run(JSON.stringify(row), day);
  const w = o.written; r = await start('IS'); d = await read();
  ok('at the limit nothing is written, the page hears nothing of it', r.status === 204 && o.written === w && d.total.v === 1 && d.capped === true, [r.status, o.written - w, d.capped]);
  { const n = o.asked; for (let i = 0; i < 20; i++) await start('IS'); ok('and the counter is left alone for the rest of the day', o.asked === n, o.asked - n); }
  ok('the rest of the store goes on', (await send(null, { method: 'GET', path: '/g?page=1' })).status === 200);
  now += DAY; await start('IS'); ok('the next day it counts again', (await read('today')).total.v === 1);
  const broke = { VISITS: { idFromName: n => n, get: () => ({ fetch: () => Promise.reject(new Error('Exceeded allowed rows written')) }) }, OWNER_KEY: KEY, SHARES: env.SHARES };
  const said = []; for (const k of ['log', 'error', 'warn', 'info', 'debug']) { const was = console[k]; console[k] = (...a) => { if (/^(PASS|FAIL)/.test(a[0])) was(...a); else said.push(a); }; } ok('a counter that fails is not the visitor\'s business', (await start('IS', {}, { env: broke })).status === 204); ok('nothing is written to a log', !said.length, said);
  ok('the desk says it could not be read, and why', (await desk({ span: 'today' }, { env: broke })).d.error === 'full');
  { const n = o.asked; await start('IS'); ok('after a failure the counter is left alone for 10 minutes', o.asked === n); now += 600001; await start('IS'); ok('then asked again', o.asked === n + 1); }
  ok('without a counter (not set up) the page is answered all the same', (await start('IS', {}, { env: { SHARES: env.SHARES } })).status === 204);

  // ---------- only the owner reads or deletes ----------
  const before2 = o.rows().length;
  const none = await send({ x: 1 }, { path: '/nothing' }), forged = await desk({ wipe: true }, { token: '9999999999999.' + '0'.repeat(64) });
  ok('a forged token: nothing, and nothing deleted', forged.status === 404 && forged.text === none.text && o.rows().length === before2, forged.text);
  ok('a wrong key gets no desk', (await send({ w: 'not-the-key-000000000' }, { path: '/q' })).status === 404);
  ok('no other address gives the sums', (await send(null, { method: 'GET', path: '/v' })).status === 405 && (await send(null, { method: 'GET', path: '/owner/visits' })).status !== 200);
  const q = JSON.parse((await send({ w: KEY }, { path: '/q', ip: '10.9.7.1' })).text);
  ok('the desk comes with its Visitors page and the map, as code that parses', q.c.includes('var WORLD = {') && q.c.includes('"Visitors"') && (() => { try { new Function('o', q.c); return true; } catch (e) { return String(e); } })() === true);
  ok('delete all', (await desk({ wipe: true }, { fresh: true })).d.ok === true && o.rows().length === 0);
  { const v6 = []; for (let i = 0; i < 125; i++) v6.push((await start('IS', {}, { ip: '2001:db8:1:2::' + (i + 1).toString(16) })).status); ok('all the addresses of one IPv6 connection are one visitor', v6.filter(x => x === 429).length === 5, v6.filter(x => x === 429).length); await desk({ wipe: true }, { fresh: true }); }
  o.restart(); ok('an empty counter reads as empty', (await desk({ span: 'all' }, { fresh: true })).d.total.v === 0);

  Date.now = realNow; console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
