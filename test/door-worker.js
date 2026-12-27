// The store's side of the desk in the game, against the real worker.js with a KV in memory.
//     WORKER=<servers/share/worker.js> node test/door-worker.js
const fs = require('fs');
const WORKER = process.env.WORKER || require('./places.js').worker;
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + JSON.stringify(i) + ')' : '')); };
const KEY = 'made-up-key-0123456789', WEB = 'https://vikkitor93-coder.github.io', AT = 'https://store.test';
const memory = require('./door-kv.js');
(async () => {
  const load = async () => (await import('data:text/javascript;base64,' + Buffer.from(require('./worker-src.js').source(WORKER) + '\n// ' + Math.random()).toString('base64'))).default;
  let worker = await load(); const kv = memory(), env = { OWNER_KEY: KEY, SHARES: kv };
  const send = async (path, body, o = {}) => { const h = { 'CF-Connecting-IP': o.ip || '10.0.0.1' }; if (o.origin !== null) h.Origin = o.origin || WEB; Object.assign(h, o.headers);
    const t = Date.now(), r = await worker.fetch(new Request(AT + path, { method: o.method || 'POST', headers: h, body: o.method === 'GET' || o.method === 'OPTIONS' ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }), o.env || env);
    const text = await r.text(), head = Object.fromEntries(r.headers); return { status: r.status, text, head, ms: Date.now() - t, plain: JSON.stringify([r.status, head, text]), json: () => JSON.parse(text) }; };

  const none = await send('/nothing-here', { w: KEY });
  ok('an unknown path answers a plain 404 to a POST', none.status === 404 && none.text === '{"error":"not_found"}', none.plain);
  const wrong = await send('/q', { w: 'not-the-key-000000000' });
  ok('a wrong key gets exactly the answer of an unknown path', wrong.plain === none.plain, [wrong.plain, none.plain]);
  ok('and after the same wait', wrong.ms >= 550 && none.ms >= 550, [wrong.ms, none.ms]);
  ok('so does any path, for any method that is not a read', (await send('/zzz', 'x', { method: 'PUT' })).plain === none.plain && (await send('/q', 'x', { method: 'DELETE' })).plain === none.plain);
  ok('GET on the same path is the ordinary 404', (await send('/q', null, { method: 'GET' })).plain === (await send('/zzz', null, { method: 'GET' })).plain);
  ok('the preflight is that of any path', (await send('/q', null, { method: 'OPTIONS', headers: { 'Access-Control-Request-Method': 'POST' } })).plain === (await send('/zzz', null, { method: 'OPTIONS', headers: { 'Access-Control-Request-Method': 'POST' } })).plain);
  ok('known paths still say which methods they take', (await send('/g/preview/x', 'x', { method: 'PUT' })).status === 405);
  for (const body of ['', 'nonsense', 'null', '{}', '{"w":5}', '{"t":"x"}', '{"t":"x","p":"list"}']) { const r = await send('/q', body, { ip: '10.0.1.' + body.length }); if (r.plain !== none.plain) ok('rubbish answers like nothing: ' + body, false, r.plain); }

  for (const origin of ['https://example.com', 'null', null, 'http://localhost:8000']) { const r = await send('/q', { w: KEY }, { origin, ip: '10.0.2.1' }); ok('the right key from another origin (' + origin + ') gets nothing', r.plain === none.plain, r.plain); }
  ok('no key is set: nothing', (await send('/q', { w: 'x'.repeat(20) }, { env: { SHARES: kv } })).plain === none.plain);

  const good = await send('/q', { w: KEY }, { ip: '10.0.3.1' }), g = good.status === 200 ? good.json() : {};
  ok('the right key gets a token, its life and the desk', good.status === 200 && /^\d+\.[0-9a-f]{64}$/.test(g.t) && g.u === 3600000 && g.c.length > 3000, [good.status, g.u]);
  ok('only the site may read it', good.head['access-control-allow-origin'] === WEB && good.head['cache-control'] === 'no-store', good.head);
  ok('the desk is code the page can run', (() => { try { new Function('o', g.c); return true; } catch (e) { return String(e); } })() === true);
  ok('the key is not in the answer', !good.text.includes(KEY));
  ok('the answer wrote nothing', kv.writes === 0, kv.writes);

  const ask = (p, b, t, o) => send('/q', { t: t === undefined ? g.t : t, p, b }, o);
  const list = await ask('list'); ok('the token lists', list.status === 200 && Array.isArray(list.json().waiting) && list.head['access-control-allow-origin'] === WEB, list.text.slice(0, 80));
  ok('the token reads the limits', (await ask('limits')).json().rows.length > 0);
  ok('the token switches', (await ask('setting', { auto: false })).json().auto === false && (await ask('list')).json().auto === false);
  const hand = await send('/g', { code: 'ABCD-EFGH', title: 'A', painter: 'B', across: 1, down: 1, width: 8, height: 8, preview: Buffer.alloc(32, 0x88).toString('base64') }), id = hand.json().id;
  ok('a picture handed in waits', hand.json().status === 'waiting', hand.text);
  ok('its picture can be read through the desk', (await ask('preview/' + id)).status === 200);
  ok('approve through the desk', (await ask('act', { action: 'approve', id })).status === 200 && (await (await worker.fetch(new Request(AT + '/g?page=1'), env)).json()).total === 1);
  ok('hide (remove) through the desk', (await ask('act', { action: 'remove', id })).status === 200 && (await (await worker.fetch(new Request(AT + '/g?page=1'), env)).json()).total === 0);
  const gone = await ask('act', { action: 'approve', id }); ok('an error of the desk can be read by the site', gone.status === 409 && gone.head['access-control-allow-origin'] === WEB, gone.text);
  for (const p of ['../s/x', 'list?x=1', 'nothing', 'preview/..', '', 'limits/']) { const r = await ask(p); if (r.status !== 404 && r.status !== 400) ok('odd call ' + p, false, r.plain); }
  ok('a token from another origin gets nothing', (await ask('list', undefined, g.t, { origin: 'https://example.com' })).plain === none.plain);

  const [until, sig] = g.t.split('.');
  for (const [name, t] of [['a changed time', (+until + 1) + '.' + sig], ['a changed signature', until + '.' + sig.slice(0, -1) + (sig.endsWith('0') ? '1' : '0')], ['no signature', until], ['the key itself', KEY], ['a far time', (+until + 1e9) + '.' + sig]]) {
    const r = await ask('list', undefined, t); ok('forged token (' + name + ') gets nothing', r.plain === none.plain, r.status); }
  ok('a token signed with another key gets nothing', (await ask('list', undefined, g.t, { env: { SHARES: kv, OWNER_KEY: 'made-up-other-key-012345' } })).plain === none.plain);
  const now = Date.now; Date.now = () => now() + 3600001; const old = await ask('list'); Date.now = () => now() + 3500000; const still = await ask('list'); Date.now = now;
  ok('the token ends after an hour', old.plain === none.plain && still.status === 200, [old.status, still.status]);

  worker = await load();   // (a fresh instance: its counts are empty)
  const tries = []; for (let i = 0; i < 5; i++) tries.push((await send('/q', { w: 'wrong-' + i }, { ip: '10.9.0.1' })).status);
  const sixth = await send('/q', { w: KEY }, { ip: '10.9.0.1' });
  ok('after five wrong ones the same visitor gets nothing, with the right key too', tries.join() === '404,404,404,404,404' && sixth.plain === none.plain, [tries, sixth.status]);
  ok('another visitor is not held back', (await send('/q', { w: KEY }, { ip: '10.9.0.2' })).status === 200);
  Date.now = () => now() + 900001; const later = await send('/q', { w: KEY }, { ip: '10.9.0.1' }); Date.now = now; ok('15 minutes later it may try again', later.status === 200, later.status);
  for (let i = 0; i < 6; i++) await send('/q', { w: KEY }, { ip: '10.9.0.3' }); ok('right keys are not counted', (await send('/q', { w: KEY }, { ip: '10.9.0.3' })).status === 200);
  worker = await load();
  const burst = await Promise.all(Array.from({ length: 40 }, () => send('/q', { w: 'guess' }, { ip: '10.9.1.1' }))); const after = await send('/q', { w: KEY }, { ip: '10.9.1.1' });
  ok('guesses sent all at once are all counted', burst.every(r => r.status === 404) && after.status === 404);
  worker = await load();
  await Promise.all(Array.from({ length: 100 }, (_, i) => send('/q', { w: 'guess' }, { ip: '10.8.' + (i >> 2) + '.1' })));
  ok('after 100 wrong ones from everybody, nobody gets in for a while', (await send('/q', { w: KEY }, { ip: '10.7.0.1' })).status === 404);
  // the old /owner page: the same counts
  worker = await load();
  const own = (key, ip, path) => send(path || '/owner/list', null, { method: 'GET', ip, headers: key ? { Authorization: 'Bearer ' + key } : {} });
  ok('the old page is still served, and the right key works', (await send('/owner', null, { method: 'GET' })).status === 200 && (await own(KEY, '10.6.0.1')).status === 200);
  const many = await Promise.all(Array.from({ length: 30 }, () => own(KEY, '10.6.0.1'))); ok('thirty calls at once with the right key all work', many.every(r => r.status === 200));
  const got = []; for (let i = 0; i < 6; i++) got.push((await own('wrong-' + i, '10.6.0.2')).status);
  ok('there: five wrong keys, then not even the right one from that address', got.join() === '401,401,401,401,401,429' && (await own(KEY, '10.6.0.2')).status === 429, got);
  ok('nor at the desk from that address', (await send('/q', { w: KEY }, { ip: '10.6.0.2' })).status === 404);
  ok('the right key from another address works at once, on both', (await own(KEY, '10.6.0.3')).status === 200 && (await send('/q', { w: KEY }, { ip: '10.6.0.3' })).status === 200);
  for (let i = 0; i < 5; i++) await send('/q', { w: 'no' }, { ip: '10.6.0.4' }); ok('wrong ones at the desk count at the old page too', (await own(KEY, '10.6.0.4')).status === 429);
  worker = await load();
  const rush = await Promise.all(Array.from({ length: 40 }, () => own('guess', '10.6.1.1'))); ok('guesses sent at once there: only five are answered as wrong', rush.filter(r => r.status === 401).length === 5 && (await own(KEY, '10.6.1.1')).status === 429, rush.filter(r => r.status === 401).length);
  await Promise.all(Array.from({ length: 100 }, (_, i) => own('guess', '10.5.' + (i >> 2) + '.1'))); ok('after 100 wrong ones from everybody the old page waits too', (await own(KEY, '10.4.0.1')).status === 429);
  worker = await load(); for (let i = 0; i < 5; i++) await send('/q', { w: 'no' }, { ip: '2001:db8:0:7::' + (i + 1) }); ok('IPv6 addresses of one connection are one visitor', (await send('/q', { w: KEY }, { ip: '2001:db8:0:7:1:2:3:4' })).status === 404 && (await send('/q', { w: KEY }, { ip: '2001:db8:0:8::1' })).status === 200);
  const front = await send('/', null, { method: 'GET' }); ok('the status page only says that the store runs', front.text === 'Library of Babel share store: ok\n', front.text);
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
