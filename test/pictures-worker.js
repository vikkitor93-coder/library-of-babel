// Pictures on the wall and books sent in, whose senders may change them, take them down or take them back: against the real worker.js, with a KV in
// memory that is as slow to tell the news as the real one (each place of the net shows for a minute what it read last), and a clock of the test's own.
//     WORKER=<servers/share/worker.js> node test/pictures-worker.js
const fs = require('fs');
const WORKER = process.env.WORKER || require('./places.js').worker;
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (!p && i !== undefined ? ' (' + JSON.stringify(i).slice(0, 600) + ')' : '')); };
if (!fs.readFileSync(WORKER, 'utf8').includes('"/g/take/"')) { console.log('SKIP this worker.js cannot change pictures yet (' + WORKER + ')'); process.exit(0); }
const KEY = 'made-up-key-0123456789', WEB = 'https://vikkitor93-coder.github.io', AT = 'https://store.test', MIN = 60000, DAY = 86400000;
let now = Date.UTC(2027, 2, 3, 10); Date.now = () => now;

// The store: one truth, and places (a Worker each) that keep what they read for a minute. Own writes are seen at once in the place they were made.
function network() {
  const mem = new Map(), log = [];
  const val = (e, t) => !e ? null : t === 'json' ? JSON.parse(Buffer.from(e.v).toString()) : t === 'stream' ? new Response(e.v).body : e.v;
  const place = () => {
    const seen = new Map(), c = { get: 0, put: 0, delete: 0, list: 0 };
    const read = k => { const s = seen.get(k); if (s && now - s.t < MIN) return s.e; const e = mem.get(k) || null; seen.set(k, { e, t: now }); return e; };
    const kv = { c, get: async (k, o) => { c.get++; return val(read(k), o && o.type); }, getWithMetadata: async (k, o) => { c.get++; const e = read(k); return { value: val(e, o && o.type), metadata: e ? e.m : null }; },
      put: async (k, v, o) => { c.put++; log.push(k); if (kv.broken) throw new Error(kv.broken); if (kv.slow) await new Promise(r => setTimeout(r, kv.slow)); if (o && o.metadata && Buffer.byteLength(JSON.stringify(o.metadata)) > 1024) throw new Error('metadata too large'); const e = { v: typeof v === 'string' ? Buffer.from(v) : new Uint8Array(v), m: o && o.metadata, ttl: o && o.expirationTtl }; mem.set(k, e); seen.set(k, { e, t: now }); },
      delete: async k => { c.delete++; mem.delete(k); seen.set(k, { e: null, t: now }); },
      list: async o => { c.list++; return { keys: [...mem].filter(([k]) => k.startsWith(o.prefix)).map(([k, e]) => ({ name: k, metadata: e.m })), list_complete: true }; } };
    return kv;
  };
  return { mem, place, log, json: k => val(mem.get(k), 'json'), keys: p => [...mem.keys()].filter(k => k.startsWith(p)).sort() };
}
const A31 = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', letters = n => { let s = ''; do { s += A31[n % 31]; n = Math.floor(n / 31); } while (n); return 'PQCT' + s.padStart(5, '2'); };
const secret = n => n.toString(16).padStart(32, '0');
const pic = (n, more) => Object.assign({ code: letters(n), title: 'Picture ' + n, painter: 'Me', across: 2, down: 2, width: 8, height: 8, preview: Buffer.alloc(32, n & 255).toString('base64') }, more);
const film = n => { const shots = 2, fw = 8, fh = 8; return { frames: 6, fw, fh, times: [50, 70], film: Buffer.alloc(shots * 32, n & 255).toString('base64') }; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

(async () => {
  const load = async () => (await import('data:text/javascript;base64,' + Buffer.from(require('./worker-src.js').source(WORKER) + '\n// ' + Math.random()).toString('base64'))).default;
  let net, one, ipN = 0;
  const spot = async () => { const kv = net.place(); return { worker: await load(), kv, env: { OWNER_KEY: KEY, SHARES: kv } }; };
  const fresh = async () => { net = network(); one = await spot(); now += 3 * MIN; };
  const later = (ms = 2 * MIN) => { now += ms; };
  const send = async (path, body, o = {}) => { const h = { 'CF-Connecting-IP': o.ip || '10.' + (ipN >> 16) + '.' + ((ipN >> 8) & 255) + '.' + (ipN++ & 255), 'User-Agent': 'Some Browser 5.0' }; if (o.origin !== null) h.Origin = o.origin || WEB; Object.assign(h, o.headers);
    const s = o.at || one, method = o.method || (body === undefined ? 'GET' : 'POST'), r = await s.worker.fetch(new Request(AT + path, { method, headers: h, body: method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }), s.env);
    const buf = Buffer.from(await r.arrayBuffer()), text = buf.toString(); let j = null; try { j = JSON.parse(text); } catch (e) { } return { status: r.status, j, text, buf }; };
  const owner = (path, body, o) => send('/owner/' + path, body, Object.assign({ ip: '10.250.0.1', headers: { Authorization: 'Bearer ' + KEY } }, o));
  const act = (action, id, o) => owner('act', { action, id }, o), wall = async o => (await send('/g', undefined, o)).j.paintings;
  const hang = (n, k, more, o) => send('/g', pic(n, Object.assign(k === undefined ? {} : { key: secret(k) }, more)), o), take = (id, k, o) => send('/g/take/' + id, { key: secret(k) }, o);
  const cost = (at = one) => { const c = at.kv.c, s = c.get + 'r ' + c.put + 'w ' + c.delete + 'd ' + c.list + 'l'; c.get = c.put = c.delete = c.list = 0; return s; };

  // ---------- older pages: nothing new in the answers ----------
  await fresh(); await owner('setting', { auto: true }); cost();
  let r = await hang(1); ok('without a key everything is as before', r.status === 200 && same(Object.keys(r.j), ['id', 'status']) && r.j.status === 'shown', r.j);
  const c0 = cost(); ok('a new picture: 4 reads, 3 writes', c0 === '4r 3w 0d 0l', c0);
  const id1 = r.j.id; let w = await wall(); ok('its entry on the wall has the old fields only', same(Object.keys(w[0]), ['id', 'code', 'title', 'painter', 'across', 'down', 'pinned', 'preview']), w[0]);
  ok('handed in again: the same answer', same((await hang(1)).j, { id: id1, status: 'shown' }));
  ok('nobody can change it or take it down, whatever the key', (await hang(2, 5, { replace: id1 })).status === 403 && (await take(id1, 5)).status === 403 && (await wall()).length === 1);
  r = await hang(1, 5); ok('nor take it over by handing it in with a key', r.j.mine === false && (await take(id1, 5)).status === 403, r.j);

  // ---------- change how it hangs ----------
  await fresh(); for (let i = 10; i < 13; i++) { await hang(i, i); later(1000); }
  let ids = (await wall()).map(p => p.id); ok('three hang, the newest first', ids.length === 3);
  const mid = ids[1]; const v1 = (await wall())[1].preview; cost(); later();
  r = await hang(11, 11, { replace: mid, hang: 3, title: 'New title', preview: Buffer.alloc(32, 0xEE).toString('base64') });
  const c1 = cost(); ok('only frame, title and small picture new: the same id, the same place', r.status === 200 && same(r.j, { id: mid, status: 'shown', mine: true }) && same((await wall()).map(p => p.id), ids), r.j);
  ok('costs 4 reads, 3 writes', c1 === '4r 3w 0d 0l', c1);
  w = (await wall())[1]; ok('and it shows: title, frame, and a new address for the small picture', w.title === 'New title' && w.hang === 3 && w.preview !== v1 && (await send(w.preview)).buf[4] === 0xEE, w);
  await act('pin', ids[2]); w = (await wall()).map(p => p.id); ok('pinned: in front', w[0] === ids[2]); later(); cost();
  r = await hang(99, 10, { replace: ids[2], across: 1, down: 3 }); const c2 = cost(), now1 = await wall();
  ok('other letters: a new id, still pinned, still first, the old one gone', r.status === 200 && r.j.id !== ids[2] && now1[0].id === r.j.id && now1[0].pinned && now1.length === 3 && !net.mem.has('g:' + ids[2]) && !net.mem.has('gp:' + ids[2]) && (await send('/g/preview/' + ids[2])).status === 404, [r.j, now1.map(p => p.id)]);
  ok('costs 5 reads, 3 writes, 2 deletes', c2 === '5r 3w 2d 0l', c2);
  const d = (await owner('list')).j; ok('the desk marks it NEW and never sees the key\'s hash', d.shown.find(p => p.id === r.j.id).auto === 1 && !d.shown.find(p => p.id === r.j.id).looked && !/"key"|"was"/.test(JSON.stringify(d)) && d.wrong === 0, d.shown[0]);
  const again = await hang(99, 10, { replace: ids[2], across: 1, down: 3 }); ok('sent once more after a lost answer: the same answer, nothing written', same(again.j, { id: r.j.id, status: 'shown', mine: true }) && cost().includes(' 0w'), again.j);
  ok('the secret is nowhere in the store, and nothing of who sent it', !JSON.stringify([...net.mem].map(([k, e]) => [k, Buffer.from(e.v).toString('latin1'), e.m])).match(/0{20}|10\.\d+\.\d+\.\d+|Some Browser/));
  const g1 = await hang(20, 20, film(1)); later(); r = await hang(21, 20, { replace: g1.j.id }); ok('a moving picture gives way to a still one: its frames are deleted', r.status === 200 && !net.keys('gm:').length && !(await wall()).find(p => p.id === r.j.id).shots, net.keys('gm:'));
  later(); const g2 = await hang(22, 20, Object.assign({ replace: r.j.id }, film(2))); ok('and the other way round', g2.status === 200 && net.keys('gm:').length === 1 && (await send('/g/film/' + g2.j.id)).status === 200);
  later(); const g3 = await hang(22, 20, { replace: g2.j.id }); ok('the same letters without frames: the frames are deleted too', g3.j.id === g2.j.id && !net.keys('gm:').length);

  // ---------- the key ----------
  await fresh(); const a = (await hang(1, 1)).j.id, b = (await hang(2, 2)).j.id; later();
  ok('a wrong key changes nothing', (await hang(3, 2, { replace: a })).status === 403 && (await hang(3, 3, { replace: a })).status === 403 && (await take(a, 2)).status === 403 && (await wall()).length === 2);
  ok('no such picture is answered like a wrong key', same((await take('ABCDEFGHJK', 1)).j, (await take(a, 9)).j) && same((await hang(3, 1, { replace: 'ABCDEFGHJK' })).j, { error: 'not_yours' }));
  const key1 = net.json('g:' + a).key; const other = (await hang(5, 1)).j.id; ok('the same key for two pictures: the store cannot see it', /^[0-9a-f]{32}$/.test(key1) && net.json('g:' + other).key !== key1);
  ok('into somebody else\'s picture: refused, both hang on', same((await hang(2, 1, { replace: a })).j, { error: 'taken' }) && (await wall()).length === 3 && net.json('g:' + b).title === 'Picture 2');
  const bad = async (what, body, field) => { const x = await send('/g', body); ok('refused: ' + what, x.status === 400 && (field ? x.j.field === field : x.j.error === 'bad_data'), [x.status, x.j]); };
  for (const k of ['', 'abc', 5, null, secret(1).toUpperCase().replace('0', 'G'), [secret(1)], { a: 1 }, secret(1) + '0']) await bad('the key ' + JSON.stringify(k), pic(7, { key: k }), 'key');
  for (const k of ['', 'g:x', 'ABC', 5, null, [a], a.toLowerCase()]) await bad('to replace ' + JSON.stringify(k), pic(7, { key: secret(1), replace: k }), 'replace');
  for (const k of [-1, 6, 1.5, '1', null, [1], true]) await bad('hanging ' + JSON.stringify(k), pic(7, { hang: k }), 'hang');
  await bad('to replace without a key', pic(7, { replace: a }), 'key'); await bad('an unknown field', pic(7, { pin: 1 })); await bad('a field of the record', pic(7, { state: 'shown' })); await bad('__proto__', '{"__proto__":{"key":1},"code":"ABCDEF"}'); await bad('a list', '[]'); await bad('nothing', ''); await bad('deep nesting', '['.repeat(60000));
  for (const [p, body] of [['/g/take/' + a, '{}'], ['/g/take/' + a, '{"key":5}'], ['/g/take/' + a, JSON.stringify({ key: secret(1), all: 1 })], ['/g/take/' + a, 'x'.repeat(5000)], ['/g/take/' + a, '[]'], ['/g/take/' + a, 'null'], ['/f/take/ABCDEFGHJK', '{}']]) { const x = await send(p, body); if (x.status !== 400) ok('take: ' + body.slice(0, 30), false, x.j); }
  for (const p of ['/g/take/', '/g/take/abc', '/g/take/g:' + a, '/g/take/' + a + '/x', '/f/take/', '/f/take/fb']) { const x = await send(p, { key: secret(1) }); if (x.status !== 404) ok('take ' + p, false, x); }
  for (const origin of ['https://example.com', 'null', null, WEB + '.example.com']) { const x = await take(a, 1, { origin }), y = await send('/f/take/' + a, { key: secret(1) }, { origin }), z = await hang(8, 1, { replace: a }, { origin }); if (x.status !== 403 || y.status !== 403 || z.status !== 403 || x.j.error !== 'origin') ok('origin ' + origin, false, [x.j, y.j, z.j]); }
  ok('only POST', (await send('/g/take/' + a, undefined, { method: 'GET' })).status === 405 && (await send('/f/take/' + a, 'x', { method: 'DELETE' })).status === 405);
  ok('after all that the wall is as it was', (await wall()).length === 3 && (await wall()).some(p => p.id === a));

  // ---------- take down ----------
  later(); cost(); r = await take(a, 1); const c3 = cost();
  ok('taken down: gone from the wall and from the store', r.status === 200 && same(r.j, { ok: true }) && !(await wall()).some(p => p.id === a) && !net.keys('g').some(k => k.includes(a)), net.keys('g'));
  ok('costs 4 reads, 1 write, 2 deletes', c3 === '4r 1w 2d 0l', c3);
  ok('a second time: not yours any more', (await take(a, 1)).status === 403);
  r = await hang(1, 77); ok('anybody may hang it anew', r.j.status === 'shown' && r.j.mine === true && (await take(a, 1)).status === 403, r.j);

  // ---------- wait for me ----------
  await fresh(); const p1 = (await hang(1, 1)).j.id; later(1000); const p2 = (await hang(2, 2)).j.id; later(1000); await hang(3, 3); await act('pin', p1); later(); await owner('setting', { auto: false }); later();
  r = await hang(4, 1, { replace: p1 }); ok('the owner\'s switch is not passed by: a new version waits, the old one is down', r.j.status === 'waiting' && (await wall()).length === 2 && !(await wall()).some(p => p.id === r.j.id), r.j);
  let same2 = await hang(2, 2, { replace: p2, title: 'Other words' }); ok('also if only the title is new', same2.j.status === 'waiting' && (await wall()).length === 1, same2.j);
  ok('what waits is on the desk, and not given out', (await owner('list')).j.waiting.length === 2 && (await send('/g/preview/' + r.j.id)).status === 404); later();
  const r2 = await hang(5, 1, { replace: r.j.id }); ok('what waits can be changed, and waits on', r2.j.status === 'waiting' && (await owner('list')).j.waiting.length === 2, r2.j);
  await act('approve', r2.j.id); await act('approve', p2); w = await wall(); ok('approved, both have their old places and the pin', w[0].id === r2.j.id && w[0].pinned && w[2].id === p2 && w.length === 3, w.map(p => [p.id, p.pinned]));
  await hang(6, 6); later(); await owner('setting', { auto: true }); ok('the switch back: what waited hangs', (await wall()).length === 4);

  // ---------- what the owner took away stays away ----------
  await fresh(); const x1 = (await hang(1, 1)).j.id, x2 = (await hang(2, 2)).j.id, x3 = (await hang(3, 3)).j.id; await act('remove', x1); later();
  ok('removed: its sender cannot change it', same((await hang(4, 1, { replace: x1 })).j, { error: 'gone' }) && same((await hang(1, 1, { replace: x1 })).j, { error: 'gone' }));
  ok('nor make another of his pictures into it', same((await hang(1, 2, { replace: x2 })).j, { error: 'taken' }) && (await wall()).length === 2);
  r = await hang(1, 1); ok('handed in again it waits', r.j.status === 'waiting', r.j); later(); r = await hang(6, 1, { replace: x1 }); ok('and what it is changed into waits too', r.j.status === 'waiting' && (await wall()).length === 2, r.j);
  await act('refuse', r.j.id); later(); ok('refused: not changed, not made', (await hang(7, 1, { replace: r.j.id })).j.error === 'gone' && (await hang(6, 2, { replace: x2 })).j.error === 'taken' && (await hang(6, 9)).j.status === 'refused');
  await act('remove', x3); later(); r = await take(x3, 3); ok('its sender can still have what is left of it deleted', r.status === 200 && same(Object.keys(net.json('g:' + x3)).sort(), ['at', 'id', 'state', 'u']), net.json('g:' + x3)); later();
  r = await hang(3, 3); ok('and after that it waits if it comes again', r.j.status === 'waiting', r.j);
  later(); await take(x3, 3); later(); r = await hang(3, 3); ok('taking it down while it waits does not help either', r.j.status === 'waiting', r.j);
  await act('approve', x3); later(); r = await hang(8, 3, { replace: x3 }); ok('nor the owner\'s yes to the old one', r.j.status === 'waiting', r.j);

  // ---------- reports stay with the picture ----------
  await fresh(); const rep = (id, ip) => send('/g/report/' + id, '', { ip }); const y1 = (await hang(1, 1)).j.id; await rep(y1, '10.7.0.1'); await rep(y1, '10.7.0.2'); later();
  const y2 = (await hang(2, 1, { replace: y1 })).j.id; await rep(y2, '10.7.0.1'); await rep(y2, '10.7.0.2'); ok('the same two report the new version: still two', (await wall()).length === 1);
  later(); const y3 = (await hang(3, 1, { replace: y2 })).j.id; await rep(y3, '10.7.0.3'); ok('the third report hides it, two versions later', (await wall()).length === 0 && (await owner('list')).j.reported.length === 1);
  ok('hidden, it cannot be changed', (await hang(4, 1, { replace: y3 })).j.error === 'gone'); later();
  await take(y3, 1); later(); r = await hang(3, 1); ok('taken down and handed in again, it waits', r.j.status === 'waiting' && (await wall()).length === 0, r.j);
  await act('approve', y3); later(); const z1 = (await hang(10, 5)).j.id; await rep(z1, '10.7.0.1'); later(); await take(z1, 5); later(); r = await hang(10, 5); ok('one with a single report too', r.j.status === 'waiting', r.j);
  await fresh(); const own1 = (await hang(1, 1)).j.id, own2 = (await hang(2, 1)).j.id; await rep(own1, '10.7.0.1'); later(); ok('one of his own that hangs cannot swallow another: its reports would be lost', (await hang(1, 1, { replace: own2 })).j.error === 'taken' && (await wall()).length === 2);
  await fresh(); const k1 = (await hang(1, 1)).j.id; for (const i of [1, 2, 3]) await rep(k1, '10.7.1.' + i); await act('approve', k1); later(); for (const i of [4, 5, 6, 7]) await rep(k1, '10.7.1.' + i); ok('kept by the owner: reports do not hide it', (await wall()).length === 1);
  const k2 = (await hang(2, 1, { replace: k1 })).j.id; for (const i of [1, 2, 3]) await rep(k2, '10.7.1.' + i); ok('but they count again for a new version', (await wall()).length === 0);
  const marks = net.keys('gr:').map(net.json).flat(); ok('who reported: two characters each, too few to say who', marks.length >= 3 && marks.every(m => /^[0-9a-f]{2}$/.test(m)) && net.mem.get(net.keys('gr:')[0]).ttl > 0, marks);
  await net.place().put('gr:' + k1, JSON.stringify(['0123456789abcdef', '0123456789abcdee'])); // marks of an older version of the store

  // ---------- two at the same moment, and old copies ----------
  await fresh(); const t0 = (await hang(1, 1)).j.id; later();
  let two = await Promise.all([hang(2, 1, { replace: t0 }), hang(3, 1, { replace: t0 })]); ok('two new versions at once in one place: one takes the place, the other is told', two.filter(x => x.status === 200).length === 1 && (await wall()).length === 1, two.map(x => x.j));
  two = await Promise.all([hang(7, 7), hang(7, 8)]); ok('the same picture from two at once: it is the first one\'s', two[0].j.mine === true && two[1].j.mine === false && (await take(two[0].j.id, 8)).status === 403 && (await take(two[0].j.id, 7)).status === 200, two.map(x => x.j));
  // the owner removes it here; in another place the old copy still says that it hangs, and there its sender changes it
  await fresh(); const far = await spot(), s1 = (await hang(1, 1)).j.id; await hang(9, 9); later(); await wall({ at: far }); await send('/g/preview/' + s1, undefined, { at: far }); await take(s1, 5, { at: far });
  await act('remove', s1); r = await hang(2, 1, { replace: s1 }, { at: far }); ok('(the other place has not heard of it: ' + r.j.status + ')', r.status === 200);
  later(); w = [await wall(), await wall({ at: far }), await wall({ at: await spot() })]; ok('a minute later the new version is nowhere: what the owner removed does not come back this way', w.every(l => l.length === 1 && l[0].title === 'Picture 9'), w.map(l => l.map(p => p.title)));
  ok('nor is its small picture given out, nor is it on the desk', (await send('/g/preview/' + r.j.id)).status === 404 && !JSON.stringify((await owner('list')).j).includes('Picture 2'));
  r = await hang(1, 1); ok('and the removed one still waits when it comes again', r.j.status === 'waiting', r.j);
  await hang(12, 12); await hang(13, 13, {}, { at: far }); later(); ok('(two new ones in two places)', (await wall()).length >= 2);
  // hung here, changed at once through another place
  await fresh(); const f2 = await spot(); await take('ABCDEFGHJK', 1, { at: f2 }); const n1 = (await hang(1, 1)).j.id; r = await hang(2, 1, { replace: n1 }, { at: f2 }); ok('the other place knows it at once if it had not asked before', r.status === 200, r.j);
  // taken down, while an old wall still has it
  await fresh(); const f3 = await spot(), q1 = (await hang(1, 1)).j.id; later(); await wall({ at: f3 }); await take(q1, 1); await hang(2, 2, {}, { at: f3 }); later(6 * MIN);
  const desk = (await owner('list')).j; ok('an old copy of the wall written back: the desk sees that wall and pictures do not match', (await wall()).length === 2 ? desk.wrong === 1 : desk.wrong === 0, [desk.wrong, (await wall()).length]);
  await owner('rebuild', {}); ok('and can put it right', (await wall()).map(p => p.title).join() === 'Picture 2', (await wall()).map(p => p.title));
  // the switch to "at once" while the list is old
  await fresh(); await owner('setting', { auto: false }); const h1 = (await hang(1, 1)).j.id; await take(h1, 1); net.mem.set('g:' + h1, { v: Buffer.from('null'), m: { id: h1, state: 'waiting', at: now, u: now - 5, title: 'x', code: letters(1) } }); await owner('setting', { auto: true }); ok('what was taken down while it waited is not hung from an old list', (await wall()).length === 0);

  // ---------- limits ----------
  await fresh(); const l1 = (await hang(1, 1)).j.id; let last = l1; const st = []; for (let i = 0; i < 12; i++) { later(1000); const x = await hang(30 + i, 1, { replace: last }, { ip: '10.8.0.1' }); st.push(x.status); if (x.status === 200) last = x.j.id; }
  ok('10 changes a day from one visitor', st.join() === '200,200,200,200,200,200,200,200,200,200,429,429', st);
  ok('taking down goes on', (await take(last, 1, { ip: '10.8.0.1' })).status === 200);
  await fresh(); const ln = []; for (let i = 0; i < 7; i++) ln.push((await hang(60 + i, i, {}, { ip: '10.8.0.2' })).status); ok('5 new ones a day, as ever', ln.join() === '200,200,200,200,200,429,429', ln);
  await fresh(); for (let i = 0; i < 60; i++) await send('/g', 'x', { ip: '10.8.0.3' }); cost(); r = await hang(1, 1, {}, { ip: '10.8.0.3' }); ok('after 60 tries an hour nothing is read', r.status === 429 && cost() === '0r 0w 0d 0l', r.j);
  await fresh(); let full = 0; for (let i = 0; i < 104; i++) if ((await hang(100 + i, i)).status === 429) full++; ok('100 pictures a day from everybody together', full === 4 && net.json('gw').n === 100, [full, net.json('gw').n]);
  const lim = (await owner('limits')).j.rows.find(x => x.id === 'pToday'); ok('the desk shows it', lim && lim.used === 100 && lim.max === 100, lim);
  const other2 = await spot(); r = await hang(300, 1, {}, { at: other2 }); ok('also another running copy of the store knows it', r.status === 429 && r.j.error === 'full', r.j);
  const first1 = (await wall())[0]; ok('taking down still works', (await take(first1.id, first1.title.split(' ')[1] - 100)).status === 200); now += DAY; ok('the next day it goes on', (await hang(301, 1)).status === 200);
  await fresh(); await hang(1, 1); one.kv.broken = 'KV put() limit exceeded for the day.'; r = await hang(2, 1, { replace: (await wall())[0].id }); ok('the free writes are used up: "full", and the old one hangs', r.status === 429 && r.j.error === 'full' && (await wall())[0].title === 'Picture 1', r.j); one.kv.broken = null;
  { await fresh(); await hang(1, 1); const id0 = (await wall())[0].id; const put = one.kv.put; one.kv.put = async (k, v, o) => { if (k === 'gw') throw new Error('KV down'); return put(k, v, o); }; r = await hang(2, 1, { replace: id0 }); one.kv.put = put; ok('it breaks off before the wall is written: "busy", the old one hangs', r.status === 503 && (await wall()).map(p => p.id).join() === id0, r.j);
    later(); r = await hang(2, 1, { replace: id0 }); w = await wall(); ok('sent again it is done, once', r.status === 200 && w.length === 1 && w[0].id === r.j.id, [r.j, w.map(p => p.title)]); }
  // the largest record there can be fits into the store's 1,024 bytes of metadata
  await fresh(); const wide = '\u{1F600}', big = { title: '"'.repeat(20) + wide.repeat(20), painter: wide.repeat(16), across: 20, down: 20, hang: 5 }, long = 'A'.repeat(100);
  const longCode = n => ('~' + 'ABCDEFGHJKMNPQRSTUVWXYZ23456789A'.slice(0, 32) + '~' + long + letters(n)).padEnd(194, 'B');
  r = await send('/g', pic(1, Object.assign({}, big, film(1), { code: longCode(1), key: secret(1) }))); later(); const r3 = await send('/g', pic(1, Object.assign({}, big, film(1), { frames: 4100, code: longCode(2), key: secret(1), replace: r.j.id }))); if (r3.j && r3.j.id) { await act('pin', r3.j.id); await rep(r3.j.id, '10.1.1.1'); }
  const size = r3.j && r3.j.id ? Buffer.byteLength(JSON.stringify(net.mem.get('g:' + r3.j.id).m)) : 0; ok('the longest record stays under 1,024 bytes (' + size + ')', r.status === 200 && r3.status === 200 && size > 500 && size < 1000, [r.j, r3.j, size]);

  // ---------- going back to the version before, and coming from it ----------
  await fresh(); const old = { id: 'ABCDEFGHJK', state: 'shown', code: letters(500), title: 'Of long ago', painter: '', across: 1, down: 1, at: now - DAY, shown: now - DAY, pin: 0, kept: 0, u: now - DAY, auto: 1 };
  await one.kv.put('g:' + old.id, JSON.stringify(old), { metadata: old }); await one.kv.put('gw', JSON.stringify({ v: now - DAY, list: [old], s: 1 })); await one.kv.put('gs', JSON.stringify({ auto: true, seen: 0, u: 5 }));
  ok('what an older version wrote is read', (await wall())[0].title === 'Of long ago' && (await hang(1, 1)).j.status === 'shown' && (await wall()).length === 2 && (await owner('list')).j.shown.length === 2);
  if (process.env.OLD_WORKER) {
    const o = { worker: (await import('data:text/javascript;base64,' + Buffer.from(require('./worker-src.js').source(process.env.OLD_WORKER)).toString('base64'))).default, kv: net.place() }; o.env = { OWNER_KEY: KEY, SHARES: o.kv };
    await hang(2, 2, { hang: 2 }); later(); const seen = await wall({ at: o }); ok('the version before reads what this one wrote', seen.length === 3 && same(Object.keys(seen[0]), ['id', 'code', 'title', 'painter', 'across', 'down', 'pinned', 'preview']), seen);
    await act('remove', seen[0].id, { at: o }); await hang(3, undefined, {}, { at: o }); later(); ok('and what it changes this one understands', (await wall()).length === 3 && !(await wall()).some(p => p.id === seen[0].id));
  }

  // ---------- books sent in ----------
  await fresh(); const book = (n, more, o) => send('/f', Object.assign({ kind: 'source', src: 'gutenberg', id: String(n), title: 'Book ' + n, lang: 'en' }, more), o), back = (id, k, o) => send('/f/take/' + id, { key: secret(k) }, o), shelf = async o => { later(); return (await send('/f', undefined, o)).j.list; };
  r = await book(1); ok('without a key as before', same(Object.keys(r.j), ['id', 'status']) && r.j.status === 'shown', r.j); const b1 = r.j.id;
  ok('an entry without a key cannot be taken back', (await back(b1, 1)).status === 403);
  r = await book(1, { key: secret(1) }); ok('sent in by somebody else before: the key opens nothing', r.j.again === true && r.j.mine === false && (await back(b1, 1)).status === 403, r.j);
  r = await book(2, { key: secret(2) }); const b2 = r.j.id; ok('with a key', r.j.mine === true && r.j.status === 'shown', r.j);
  const pub = (await send('/f')).text; ok('the shelf does not tell of keys', !/key|[0-9a-f]{32}/.test(pub), pub.slice(0, 300)); ok('nor does the desk', !/"key"/.test((await owner('flist')).text));
  ok('a wrong key and no such book: the same answer', same((await back(b2, 3)).j, { error: 'not_yours' }) && same((await back('ABCDEFGHJK', 3)).j, { error: 'not_yours' }) && (await shelf()).length === 2);
  later(); cost(); r = await back(b2, 2); const c4 = cost(); ok('taken back', same(r.j, { ok: true }) && (await shelf()).map(e => e.id).join() === b1 && !JSON.stringify(net.json('fb')).includes('Book 2'), r.j); ok('costs 3 reads, 1 write', c4 === '3r 1w 0d 0l', c4);
  ok('and sent in anew', (await book(2, { key: secret(7) })).j.status === 'shown' && (await back(b2, 2)).status === 403 && (await back(b2, 7)).status === 200);
  for (const k of ['', 'x', 5, null, [secret(1)]]) { const x = await book(9, { key: k }); if (x.status !== 400 || x.j.field !== 'key') ok('the key ' + JSON.stringify(k), false, x.j); }
  await owner('fact', { action: 'remove', id: b1 }); r = await book(1, { key: secret(1) }); ok('removed by the owner, sent in again: it waits', r.j.status === 'waiting' && r.j.mine === true, r.j); await back(b1, 1); r = await book(1, { key: secret(1) }); ok('taking it back and sending it again does not help', r.j.status === 'waiting', r.j);
  const b3 = (await book(3, { key: secret(3) })).j.id; for (const i of [1, 2, 3]) await send('/f/report/' + b3, '', { ip: '10.9.0.' + i }); ok('(hidden by reports)', !(await shelf()).some(e => e.id === b3)); r = await back(b3, 3); r = await book(3, { key: secret(3) }); ok('hidden, taken back, sent again: it waits for the owner', r.j.status === 'waiting', r.j);
  const b4 = (await book(4, { key: secret(4) })).j.id; await send('/f/report/' + b4, '', { ip: '10.9.0.1' }); await back(b4, 4); r = await book(4, { key: secret(4) }); ok('one that was reported once too', r.j.status === 'waiting', r.j);
  await owner('fact', { action: 'yes', id: b4 }); ok('the owner can still say yes', (await shelf()).some(e => e.id === b4));
  await owner('fswitch', { kind: 'source', on: false }); later(); r = await book(5, { key: secret(5) }); ok('switched to wait, it waits, and can be taken back', r.j.status === 'waiting' && (await back(r.j.id, 5)).status === 200 && !(await owner('flist')).text.includes('Book 5'), r.j);
  // the owner removes, the sender takes back from an old copy
  await owner('fswitch', { kind: 'source', on: true }); const f5 = await spot(); const b6 = (await book(6, { key: secret(6) })).j.id; later(); await send('/f', undefined, { at: f5 }); await owner('fact', { action: 'remove', id: b6 }); await back(b6, 6, { at: f5 }); later(); r = await book(6, { key: secret(6) }); ok('taken back from an old copy after the owner removed it: sent again it waits', r.j.status === 'waiting', r.j);

  // ---------- a visitor who goes away, and one who never comes to an end ----------
  await fresh(); const waited = []; const ctx = { waitUntil: p => waited.push(p) }; one.kv.slow = 1;
  await one.worker.fetch(new Request(AT + '/g', { method: 'POST', headers: { Origin: WEB, 'CF-Connecting-IP': '10.4.4.4' }, body: JSON.stringify(pic(1, { key: secret(1) })) }), one.env, ctx); one.kv.slow = 0;
  ok('a change is finished even if the visitor has gone (waitUntil)', waited.length >= 2 && (await Promise.all(waited)).length > 0, waited.length);
  { const put = one.kv.put; let stuck = true; one.kv.put = (k, v, o) => (stuck && k.startsWith('gp:') ? new Promise(() => { }) : put(k, v, o)); hang(2, 2); await new Promise(go => setTimeout(go, 50)); stuck = false; const t = process.hrtime.bigint(); r = await hang(3, 3); const s = Number(process.hrtime.bigint() - t) / 1e9; ok('one that never ends holds the next one up for 10 seconds, not for ever', r.status === 200 && s > 8 && s < 12, [r.j, s]); one.kv.put = put; }

  console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL the test broke off: ' + e.stack); process.exit(1); });
