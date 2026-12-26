// Names for books, the store's side, against the real worker.js with a KV in memory.
//     WORKER=<servers/share/worker.js> node test/names-worker.js
const fs = require('fs'), path = require('path');
const WORKER = process.env.WORKER || require('./places.js').worker;
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (!p && i !== undefined ? ' (' + JSON.stringify(i) + ')' : '')); };
if (!fs.existsSync(WORKER) || !fs.readFileSync(WORKER, 'utf8').includes('"/owner/nact"')) { console.log('SKIP the store code here does not have names yet (set WORKER=<path to worker.js>)'); process.exit(0); }
const memory = require('./door-kv.js'), S = require(path.join(__dirname, '..', 'src', 'share.js'));
globalThis.SHARE_MODEL = eval(fs.readFileSync(path.join(__dirname, '..', 'src', 'share-model.js'), 'utf8') + ';SHARE_MODEL');
const KEY = 'made-up-key-0123456789', WEB = 'https://vikkitor93-coder.github.io', AT = 'https://store.test';
const place = (vol, page = 0, k = 'r') => S.encode({ r: { b: k === 'f' ? { k, t: 'made up words ' + vol, st: 0, md: 'unbroken', fl: 'blank', sd: 0, v: 0 } : { k, sd: 7 }, df: 0, ds: 0 }, side: 0, shelf: 1, vol, page }, '8x1600');
const secret = n => n.toString(16).padStart(32, '0');
const LONG = '~ABCDEFGH~' + S.encode({ at: true, own: true, page: 3 }, '8x1600');   // a text kept in the store under an id
(async () => {
  const load = async () => (await import('data:text/javascript;base64,' + Buffer.from(require('./worker-src.js').source(WORKER) + '\n// ' + Math.random()).toString('base64'))).default;
  let worker = await load(); let kv = memory(); const env = { OWNER_KEY: KEY, SHARES: kv };
  let n = 0; const ip = () => '10.2.' + (n >> 8) + '.' + (n++ & 255);
  const counts = { get: 0, put: 0, delete: 0, list: 0 };
  const counting = k => ({ get: (...a) => (counts.get++, k.get(...a)), getWithMetadata: (...a) => (counts.get++, k.getWithMetadata(...a)), put: (...a) => (counts.put++, k.put(...a)), delete: (...a) => (counts.delete++, k.delete(...a)), list: (...a) => (counts.list++, k.list(...a)) });
  const cost = () => { const s = counts.get + 'r ' + counts.put + 'w ' + counts.delete + 'd ' + counts.list + 'l'; counts.get = counts.put = counts.delete = counts.list = 0; return s; };
  env.SHARES = counting(kv);
  const send = async (p, body, o = {}) => { const h = { 'CF-Connecting-IP': o.ip || ip() }; if (o.origin !== null) h.Origin = o.origin || WEB; const method = o.method || (body === undefined ? 'GET' : 'POST');
    const r = await (o.worker || worker).fetch(new Request(AT + p, { method, headers: Object.assign(h, o.headers), body: method === 'GET' || body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }), o.env || env);
    const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch (e) { } return { status: r.status, j, text, head: Object.fromEntries(r.headers) }; };
  const get = async (name, o) => (await send('/n/' + name, undefined, o)).j;
  const take = (name, code, s, o) => send('/n', { name, code, secret: s }, o);
  const act = (name, what, s, more, o) => send('/n/' + name, Object.assign({ do: what, secret: s }, more), o);
  const owner = (p, body) => send('/owner/' + p, body, { ip: '10.200.0.1', headers: { Authorization: 'Bearer ' + KEY } });
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const fresh = async () => { kv = memory(); env.SHARES = counting(kv); worker = await load(); cost(); };

  // ---------- the rules are the same on both sides ----------
  const rand = () => { const A = 'abcdefghjkmnpqrstuvwxyz23456789-'; let s = ''; for (let i = 0, len = 3 + Math.floor(Math.random() * 9); i < len; i++) s += A[Math.floor(Math.random() * A.length)]; return s.replace(/-+/g, '-').replace(/^-|-$/g, '') || 'abc'; };
  { let differ = [], codes = 0; for (let i = 0; i < 4000; i++) { const name = rand(); if (S.nameProblem(name)) { if (S.nameProblem(name) === 'code') codes++; else continue; } const held = !!(await get(name)).held; if (held !== !!S.nameProblem(name)) differ.push(name); if (differ.length > 3) break; }
    ok('page and store agree on which names can be had (also names that read as a code: ' + codes + ')', !differ.length && codes > 0, differ); cost(); }
  ok('what is typed is brought into the form of a name', same(['My Novel', '  Þór í Ævintýri! ', 'Öndin — og ð', "Ann's book__2", 'ß œ ø', '--a--b--'].map(S.nameFold), ['my-novel', 'thor-i-aevintyri', 'ondin-og-d', 'anns-book-2', 'ss-oe-o', 'a-b']), ['My Novel', '  Þór í Ævintýri! '].map(S.nameFold));
  ok('a name has a letter, 3 to 40 of them in all, and is not reserved', same(['ab', 'x'.repeat(41), '2024', '12-34', 'admin', 'lobby', 'abc'].map(S.nameProblem), ['short', 'long', 'digits', 'digits', 'reserved', 'reserved', '']));
  ok('no share code can be a name', [...Array(200).keys()].every(i => { const c = place(i); return S.nameProblem(S.nameFold(c)) && S.nameProblem(S.nameFold(S.show(c))); }));
  ok('a link with a name', same([S.find('https://x.test/#name=my-novel'), S.find('#name=My%20Novel'), S.find('#name=12'), S.find('my-novel')], [{ name: 'my-novel' }, { name: 'my-novel' }, null, { code: 'MYNOVEL' }]), S.find('my-novel'));

  // ---------- take, read ----------
  await fresh();
  { const free = await get('my-novel'), c = cost(), x = await get('my-novel'), c0 = cost(); ok('a free name: 1 read, and 1 a minute for what the owner has blocked', same(free, { free: true }) && same(x, free) && c === '2r 0w 0d 0l' && c0 === '1r 0w 0d 0l', [c, c0]); }
  let r = await take('my-novel', S.show(place(1)), secret(1));
  ok('taken: it shows at once', r.status === 200 && r.j.status === 'shown' && r.j.name === 'my-novel', r.j);
  const c1 = cost(); ok('taking costs 4 reads and 1 write', c1 === '4r 1w 0d 0l', c1);
  r = await send('/n/my-novel', undefined, { origin: 'https://example.com' });
  ok('anyone may read it, and gets the code and nothing else', same(r.j, { code: place(1) }) && r.head['access-control-allow-origin'] === '*', r.j);
  const stored = await kv.get('n:my-novel', { type: 'json' }); await take('my-second', place(1), secret(1)); ok('one secret for two names: the store cannot see it', (await kv.get('n:my-second', { type: 'json' })).k !== stored.k);
  ok('the secret is kept hashed only, and no address', /^[0-9a-f]{64}$/.test(stored.k) && !JSON.stringify(stored).includes(secret(1)) && !JSON.stringify(stored).includes('10.2.') && !JSON.stringify((await kv.list({ prefix: 'n:' })).keys).includes(stored.k), stored);
  cost(); r = await take('my-novel', place(1), secret(1)); ok('sent again with the same secret: fine, nothing written', r.status === 200 && counts.put === 0, r.j);
  r = await take('my-novel', place(2), secret(2)); ok('somebody else is told it is taken', r.status === 409 && same(r.j, { error: 'taken' }) && (await get('my-novel')).code === place(1), r.j);
  ok('a stored long book (~id)', (await take('long-one', LONG, secret(3))).status === 200 && (await get('long-one')).code === LONG);
  ok('the id /s/ does not give names away', (await send('/s/n:my-novel')).status === 404 && (await send('/s/nd')).status === 404);

  // ---------- refusals ----------
  await fresh(); const bad = async (what, body, status, err) => { const x = await send('/n', body); ok('refused: ' + what, x.status === status && (!err || same(x.j, err)), [x.status, x.j]); };
  for (const [name] of [['ab'], ['x'.repeat(41)], ['My-Novel'], ['a--b'], ['-ab'], ['ab-'], ['1234'], ['a_b'], ['þór'], [place(3).toLowerCase()]]) await bad('the name ' + name, { name, code: place(1), secret: secret(1) }, 400, { error: 'bad_field', field: 'name' });
  await bad('a reserved name', { name: 'admin', code: place(1), secret: secret(1) }, 409, { error: 'taken' });
  const at = '~' + S.encode({ at: true, own: true, page: 1 }, '8x1600');
  for (const code of ['', 'hello', 'see www.example.com', place(1).slice(0, -1) + (place(1).slice(-1) === 'A' ? 'B' : 'A'), S.encode({ at: true, own: true, page: 1 }, '8x1600'), '~fb', '~ABCDEFGH~' + place(1), 'A'.repeat(200), 'babel:abcd', 'coll~x']) await bad('the code ' + code.slice(0, 20), { name: 'good-name', code, secret: secret(1) }, 400, { error: 'bad_field', field: 'code' });
  await bad('a short secret', { name: 'good-name', code: place(1), secret: 'abc' }, 400, { error: 'bad_data' }); await bad('an unknown field', { name: 'good-name', code: place(1), secret: secret(1), w: 0 }, 400, { error: 'bad_data' });
  await bad('not JSON', 'nonsense', 400, { error: 'bad_data' }); await bad('a large body', { name: 'good-name', code: 'A'.repeat(2000), secret: secret(1) }, 413);
  ok('refusals write nothing', kv.writes === 0, kv.writes);
  for (const origin of ['https://example.com', null, 'null']) ok('nothing is taken from ' + origin, (await take('good-name', place(1), secret(1), { origin })).status === 403);
  ok('PUT and DELETE are refused', (await send('/n/good-name', {}, { method: 'PUT' })).status === 405 && (await send('/n/good-name', undefined, { method: 'DELETE' })).status === 405);
  for (const p of ['/n', '/n/', '/n/My-Novel', '/n/a/b', '/n/a--b', '/names', '/nx']) { const x = await send(p); if (x.status !== 404 || !same(x.j, { error: 'not_found' })) ok(p + ' answers as any unknown path', false, x); }
  { const x = await send('/n/', {}), y = await send('/nothing', {}); ok('unknown paths answer as before', x.status === y.status && x.text === y.text && y.status === 404); }

  // ---------- the secret ----------
  await fresh(); await take('mine-book', place(1), secret(1));
  const wrong = await act('mine-book', 'delete', secret(9)), none = await act('no-such', 'delete', secret(9));
  ok('a wrong secret and a name that is not there are answered alike', wrong.status === 403 && same(wrong.j, { error: 'not_yours' }) && none.text === wrong.text && none.status === 403, [wrong.j, none.j]);
  ok('the wrong secret changes nothing', (await act('mine-book', 'point', secret(9), { code: place(2) })).status === 403 && (await act('mine-book', 'rename', secret(9), { to: 'other-name' })).status === 403 && (await get('mine-book')).code === place(1) && (await get('other-name')).free);
  ok('whose is it', same((await act('mine-book', 'mine', secret(1))).j, { mine: true, code: place(1), status: 'shown' }) && same((await act('mine-book', 'mine', secret(9))).j, { mine: false }) && same((await act('no-such', 'mine', secret(1))).j, { mine: false }));
  cost(); r = await act('mine-book', 'point', secret(1), { code: S.show(place(2)) });
  const c2 = cost(); ok('point to another book (3 reads, 1 write)', r.status === 200 && (await get('mine-book')).code === place(2) && c2 === '3r 1w 0d 0l', [r.j, c2]);
  cost(); r = await act('mine-book', 'rename', secret(1), { to: 'new-name' }); const c3 = cost();
  ok('rename: the new name leads there, the old is free (5 reads, 1 write, 1 delete)', r.status === 200 && r.j.name === 'new-name' && (await get('new-name')).code === place(2) && (await get('mine-book')).free && c3 === '5r 1w 1d 0l', [r.j, c3]);
  await take('other-one', place(5), secret(5));
  ok('rename onto a taken or reserved name is refused', (await act('new-name', 'rename', secret(1), { to: 'other-one' })).status === 409 && (await act('new-name', 'rename', secret(1), { to: 'owner' })).status === 409 && (await act('new-name', 'rename', secret(1), { to: 'ab' })).status === 400 && (await get('new-name')).code === place(2) && (await get('other-one')).code === place(5));
  cost(); r = await act('new-name', 'delete', secret(1)); const c4 = cost();
  ok('delete (2 reads, 1 delete): free again, for anyone', r.status === 200 && (await get('new-name')).free && c4 === '2r 0w 1d 0l' && (await take('new-name', place(6), secret(6))).status === 200, [r.j, c4]);

  // ---------- two at the same moment ----------
  await fresh();
  let two = await Promise.all([take('same-name', place(1), secret(1)), take('same-name', place(2), secret(2))]);
  const won = two.findIndex(x => x.status === 200);
  ok('two at once in one place: one has it, the other is told', won >= 0 && two[1 - won].status === 409 && (await get('same-name')).code === place(1 + won), two.map(x => x.j));
  // two places of the store, neither seeing the other's writing for a while: KV shows what was there before
  await fresh(); const seen = new Map(); let lag = true;
  const view = own => ({ get: async (k, o) => (lag && seen.get(k) && !seen.get(k).has(own) ? null : kv.get(k, o)), put: async (k, v, o) => { (seen.get(k) || seen.set(k, new Set()).get(k)).add(own); return kv.put(k, v, o); }, getWithMetadata: (...a) => kv.getWithMetadata(...a), delete: k => kv.delete(k), list: o => kv.list(o) });
  const A = { worker: await load(), env: { OWNER_KEY: KEY, SHARES: view('a') } }, B = { worker: await load(), env: { OWNER_KEY: KEY, SHARES: view('b') } };
  two = [await take('far-apart', place(1), secret(1), A), await take('far-apart', place(2), secret(2), B)];
  lag = false; const later = async o => (await load(), await act('far-apart', 'mine', o, undefined, { worker: await load() })).j;
  const who = [(await act('far-apart', 'mine', secret(1), undefined, { worker: await load() })).j, (await act('far-apart', 'mine', secret(2), undefined, { worker: await load() })).j];
  ok('two far apart in the same minute: both are told yes, and asked later the name has one owner', two.every(x => x.status === 200) && who[0].mine === false && who[1].mine === true, [two.map(x => x.j), who]);
  // the store shows the other's writing when it is read back: the later one is told at once
  await fresh(); let slip = null;
  env.SHARES = Object.assign(counting(kv), { put: async (k, v, o) => { await kv.put(k, v, o); if (k === 'n:close-call' && !slip) { slip = JSON.stringify(Object.assign(JSON.parse(v), { k: 'f'.repeat(64), u: Date.now() + 5 })); await kv.put(k, slip, o); } } });
  r = await take('close-call', place(1), secret(1)); ok('somebody else there when it is read back: told it is taken', r.status === 409 && r.j.error === 'taken', r.j);

  // ---------- limits ----------
  await fresh(); let st = []; for (let i = 0; i < 7; i++) st.push((await take('one-man-' + 'abcdefg'[i], place(i), secret(10 + i), { ip: '10.3.0.1' })).status);
  ok('5 new names a day from one visitor', st.join() === '200,200,200,200,200,429,429', st);
  await fresh(); for (let i = 0; i < 60; i++) await take('admin', place(1), secret(1), { ip: '10.4.0.1' }); cost(); r = await take('fine-name', place(1), secret(1), { ip: '10.4.0.1' });
  ok('after 60 tries an hour nothing is read', r.status === 429 && r.j.error === 'slow_down' && cost() === '0r 0w 0d 0l', r.j);
  await fresh(); await take('to-change', place(1), secret(1), { ip: '10.5.0.1' }); st = []; for (let i = 0; i < 24; i++) st.push((await act('to-change', 'point', secret(1), { code: place(2 + i) }, { ip: '10.5.0.1' })).status);
  ok('20 changes a day from one visitor: nobody uses up the day for all', st.filter(x => x === 200).length === 20 && st[23] === 429, st.join());
  ok('deleting is not held back by that', (await act('to-change', 'delete', secret(1), undefined, { ip: '10.5.0.1' })).status === 200);
  await fresh(); st = 0; for (let i = 0; i < 605; i++) if ((await send('/n/some-word', undefined, { ip: '10.6.0.1' })).status === 429) st++; ok('600 lookups an hour from one visitor', st === 5, st);
  await fresh(); await kv.put('nd', JSON.stringify({ day: new Date().toISOString().slice(0, 10), n: 199 })); kv.writes = 0;
  st = []; for (let i = 0; i < 7; i++) st.push(await take('day-' + 'abcdefg'[i] + 'x', place(i), secret(20 + i)));
  ok('the day has its number of changes: then "full"', st[0].status === 200 && st[6].status === 429 && st[6].j.error === 'full', st.map(x => x.status));
  ok('but a name can still be read and deleted', (await get('day-ax')).code === place(0) && (await act('day-ax', 'delete', secret(20))).status === 200);
  await fresh(); for (let i = 0; i < 11; i++) await take('count-' + 'abcdefghijk'[i], place(i), secret(40 + i));
  const nd = await kv.get('nd', { type: 'json' }); ok('the day\'s count is added up in lumps of 5', nd.n === 10 && kv.writes === 13, [nd, kv.writes]);
  env.SHARES = Object.assign(counting(kv), { put: async () => { throw new Error('KV put() limit exceeded for the day.'); } });
  r = await take('no-room', place(1), secret(1)); ok('the store\'s own free writes used up: "full"', r.status === 429 && r.j.error === 'full', r.j);

  // ---------- the desk ----------
  await fresh(); await take('first-book', place(1), secret(1)); await take('second-book', LONG, secret(2));
  let d = (await owner('names')).j;
  ok('the owner sees the names and their codes, never the secrets', d.once === true && d.shown.length === 2 && d.total === 2 && d.shown.some(x => x.name === 'second-book' && x.code === LONG) && !/[0-9a-f]{64}/.test(JSON.stringify(d)), d);
  ok('nobody else can list them', (await send('/owner/names')).status === 401 && (await send('/n/')).status === 404);
  await owner('nact', { action: 'block', name: 'first-book' });
  ok('blocked: it leads nowhere, its maker cannot change it, nobody can take it', (await get('first-book')).held && (await act('first-book', 'point', secret(1), { code: place(3) })).status === 403 && same((await act('first-book', 'mine', secret(1))).j, { mine: false }) && (await take('first-book', place(3), secret(3))).status === 409);
  await owner('nact', { action: 'block', name: 'never-was' }); ok('a name can be blocked before anybody has it', (await take('never-was', place(1), secret(1))).status === 409);
  await owner('nact', { action: 'unblock', name: 'first-book' }); ok('unblocked: free', (await get('first-book')).free);
  ok('odd words are names like any other', (await get('constructor')).free === true && (await take('constructor', place(2), secret(8))).status === 200 && (await get('constructor')).code === place(2) && (await owner('nact', { action: 'unblock', name: 'constructor' })).status === 404); await owner('nact', { action: 'remove', name: 'constructor' });
  // the owner blocks it here while its maker changes it far away, where the news has not come
  { await take('far-block', place(1), secret(1)); const old = Object.fromEntries(await Promise.all(['n:far-block', 'fo'].map(async k => [k, await kv.get(k, { type: 'json' })]))); let lag = true; const E = { worker: await load(), env: { OWNER_KEY: KEY, SHARES: Object.assign({}, kv, { get: async (k, o) => (lag && k in old ? old[k] : kv.get(k, o)) }) } };
    await owner('nact', { action: 'block', name: 'far-block' }); const x = await act('far-block', 'point', secret(1), { code: place(9) }, E); lag = false; const y = (await send('/n/far-block', undefined, { worker: await load() })).j;
    ok('a change from an old copy does not undo a block', x.status === 200 && same(y, { held: true }) && (await owner('names')).j.blocked.some(n => n.name === 'far-block') && !(await owner('names')).j.shown.some(n => n.name === 'far-block'), [x.j, y]); await owner('nact', { action: 'unblock', name: 'far-block' }); await owner('nact', { action: 'remove', name: 'far-block' }); }
  await owner('nact', { action: 'remove', name: 'second-book' }); ok('removed: free', (await get('second-book')).free && (await owner('nact', { action: 'remove', name: 'second-book' })).status === 404);
  // wait for me
  ok('the switch', (await owner('fswitch', { kind: 'name', on: false })).j.once.name === false && (await owner('names')).j.once === false);
  r = await take('to-wait', place(4), secret(4));
  ok('switched to wait: taken, but leads nowhere yet', r.j.status === 'waiting' && same(await get('to-wait'), { held: true }) && (await take('to-wait', place(5), secret(5))).status === 409 && (await act('to-wait', 'mine', secret(4))).j.status === 'waiting', r.j);
  d = (await owner('names')).j; ok('it is on the desk', d.waiting.length === 1 && d.waiting[0].name === 'to-wait', d.waiting);
  await owner('nact', { action: 'yes', name: 'to-wait' }); ok('approved: it works', (await get('to-wait')).code === place(4));
  ok('pointed elsewhere it waits again', (await act('to-wait', 'point', secret(4), { code: place(6) })).j.status === 'waiting' && (await get('to-wait')).held);
  ok('the books\' switches are as they were', same((await send('/f')).j.once, { place: true, source: true, text: true, link: true }));
  await owner('fswitch', { kind: 'name', on: true });
  // the desk in the game, and the owner's page
  const t = (await send('/q', { w: KEY }, { ip: '10.201.0.1' })).j, q = (p, b) => send('/q', { t: t.t, p, b }, { ip: '10.201.0.1' });
  ok('the desk in the game has the names', (await q('names')).j.shown.length === 0 && (await q('nact', { action: 'block', name: 'by-desk' })).j.ok === true && (await q('names')).j.blocked.length === 2);
  new Function(t.c);   // the desk's code is whole
  ok('the owner\'s page has its part', (await send('/owner', undefined, {})).text.includes('Names for books'));
  console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
