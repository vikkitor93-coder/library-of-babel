// The visit counter (servers/share/stats.js) and the desk's way to it, against the real worker.js, with SQLite and a clock of the test's own.
//     WORKER=<servers/share/worker.js> node test/visits-worker.js
const fs = require('fs');
const WORKER = process.env.WORKER || require('./places.js').worker;
if (!fs.readFileSync(WORKER, 'utf8').includes('./stats.js')) { console.log('SKIP: this worker.js has no visit counter yet (' + WORKER + ')'); process.exit(0); }
const { DatabaseSync } = require('node:sqlite'), memory = require('./door-kv.js');
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (!p && i !== undefined ? ' (' + JSON.stringify(i).slice(0, 500) + ')' : '')); };
const KEY = 'made-up-key-0123456789', WEB = 'https://vikkitor93-coder.github.io', AT = 'https://store.test', DAY = 86400000;
const realNow = Date.now; let now = Date.UTC(2026, 2, 10, 14, 30); Date.now = () => now;

// a Durable Object with SQLite, as far as the counter uses one; counts the rows written
function objects(Class) {
  const db = new DatabaseSync(':memory:'), c = { written: 0, db };
  const sql = { exec(q, ...a) { const s = db.prepare(q); if (/^SELECT/.test(q)) { const r = s.all(...a); return { toArray: () => r }; } const r = s.run(...a); if (!/^CREATE/.test(q)) c.written += Number(r.changes); return { toArray: () => [] }; } };
  let one = null; c.ns = { idFromName: n => n, get: () => ({ fetch: (u, o) => (one || (one = new Class({ storage: { sql } }))).fetch(new Request(u, o)) }) };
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
  const read = async span => (await desk({ span: span || 'today' })).d;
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
  await wipe(); now += DAY; const day1 = new Date(now).toISOString().slice(0, 10);
  for (let i = 0; i < 4; i++) await start('IS'); for (let i = 0; i < 2; i++) await start('LI'); await start('MT'); await start('XX'); await start(''); await start('T1');
  d = await read(); ok('under 3 visits a country is not named', d.countries.map(c => c[0]).join() === 'IS' && d.other[0] === 6 && !JSON.stringify(d).includes('"LI"') && !JSON.stringify(d).includes('"MT"'), [d.countries, d.other]);
  now += DAY; await start('LI'); d = await read('7');
  ok('over a longer span it is, once it has 3 there', d.countries.map(c => c[0] + c[1]).join() === 'IS4,LI3' && d.other[0] === 4, [d.countries, d.other]);
  ok('but not on the day with too few', !d.days.find(x => x.d === day1).c.LI && d.days.every(x => Object.values(x.c).every(c => c[0] >= 3)), d.days);
  ok('today is today only', (await read('today')).total.v === 1);
  now += 40 * DAY; await start('IS'); const rows = o.rows();
  const old1 = rows.find(x => x[0] === day1)[1];
  ok('after a month the small ones leave the day and are summed by month', Object.keys(old1.c).join() === 'IS' && rows.some(x => x[0].startsWith('r:')) && !old1.live && old1.msg === undefined, [old1.c, rows.map(x => x[0])]);
  d = await read('all'); ok('All still knows them', d.countries.map(c => c[0] + c[1]).join() === 'IS5,LI3' && d.total.v === 12, [d.countries, d.total.v]);
  now += 420 * DAY; await start('IS'); d = await read('all'); const keys = o.rows().map(x => x[0]);
  ok('after 400 days only months are left', keys.filter(k => k.length === 7).length >= 1 && keys.filter(k => k.length === 10).length === 1 && !keys.some(k => k.startsWith('r:')) && d.total.v === 13 && d.countries[0][1] === 6, [keys, d.total.v, d.countries]);
  ok('nothing of a visitor is in the store: no address, city, or number of his', (() => { const all = JSON.stringify(o.rows()); return !/10\.\d+\.\d+\.\d+|Sometown|\d{2}:\d{2}:\d{2}/.test(all); })(), o.rows());
  ok('nor anywhere else: the KV was not written', env.SHARES.writes === 0, env.SHARES.writes);

  // ---------- a visit over midnight ----------
  await wipe(); now = Date.UTC(2027, 5, 1, 23, 59); await start('IS', {}, { ip }); now += 120000; await send({ k: 1, a: 120, s: 100, p: [100, 0, 0, 0], len: [0, 1], on: 120 }, { ip });
  d = await read('7'); const a = d.days.find(x => x.d === '2027-06-01');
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
  await wipe(); await start('IS'); const day = new Date(now).toISOString().slice(0, 10), row = o.rows()[0][1]; row.msg = 30000; o.db.prepare('UPDATE sums SET j = ? WHERE k = ?').run(JSON.stringify(row), day);
  const w = o.written; r = await start('IS'); d = await read();
  ok('at the limit nothing is written, the page hears nothing of it', r.status === 204 && o.written === w && d.total.v === 1 && d.capped === true, [r.status, o.written - w, d.capped]);
  ok('the rest of the store goes on', (await send(null, { method: 'GET', path: '/g?page=1' })).status === 200);
  now += DAY; await start('IS'); ok('the next day it counts again', (await read()).total.v === 1);
  const broke = { VISITS: { idFromName: n => n, get: () => ({ fetch: () => Promise.reject(new Error('Exceeded allowed rows written')) }) }, OWNER_KEY: KEY, SHARES: env.SHARES };
  const log = console.error; console.error = () => { }; ok('a counter that fails is not the visitor\'s business', (await start('IS', {}, { env: broke })).status === 204); console.error = log;
  ok('the desk says it could not be read', (await desk({ span: 'today' }, { env: broke })).status === 503);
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
  o.restart(); ok('an empty counter reads as empty', (await desk({ span: 'all' }, { fresh: true })).d.total.v === 0);

  Date.now = realNow; console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
