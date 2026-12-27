// "Found by visitors", the store's side, against the real worker.js with a KV in memory.
//     WORKER=<servers/share/worker.js> node test/found-worker.js
const fs = require('fs'), path = require('path');
const WORKER = process.env.WORKER || require('./places.js').worker;
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (!p && i !== undefined ? ' (' + JSON.stringify(i) + ')' : '')); };
const KEY = 'made-up-key-0123456789', WEB = 'https://vikkitor93-coder.github.io', AT = 'https://store.test';
const memory = require('./door-kv.js');
if (!fs.existsSync(WORKER) || !fs.readFileSync(WORKER, 'utf8').includes('"/f"')) { console.log('SKIP the store code here does not have the collection yet (set WORKER=<path to worker.js>)'); process.exit(0); }
const S = require(path.join(__dirname, '..', 'src', 'share.js'));
globalThis.SHARE_MODEL = eval(fs.readFileSync(path.join(__dirname, '..', 'src', 'share-model.js'), 'utf8') + ';SHARE_MODEL');
const place = (vol, page = 0, k = 'r') => S.encode({ r: { b: k === 'f' ? { k, t: 'made up words ' + vol, st: 0, md: 'unbroken', fl: 'blank', sd: 0, v: 0 } : { k, sd: 7 }, df: 0, ds: 0 }, side: 0, shelf: 1, vol, page }, '8x1600');
(async () => {
  const load = async () => (await import('data:text/javascript;base64,' + Buffer.from(require('./worker-src.js').source(WORKER) + '\n// ' + Math.random()).toString('base64'))).default;
  let worker = await load(); const kv = memory(), env = { OWNER_KEY: KEY, SHARES: kv };
  let n = 0; const ip = () => '10.1.' + (n >> 8) + '.' + (n++ & 255);
  const send = async (p, body, o = {}) => { const h = { 'CF-Connecting-IP': o.ip || ip() }; if (o.origin !== null) h.Origin = o.origin || WEB; const method = o.method || 'POST';
    const r = await worker.fetch(new Request(AT + p, { method, headers: Object.assign(h, o.headers), body: method === 'GET' || method === 'PUT' && !body ? undefined : typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body) }), env);
    const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch (e) { } return { status: r.status, j, text, head: Object.fromEntries(r.headers) }; };
  const list = async () => (await send('/f', null, { method: 'GET' })).j;
  const owner = (p, body) => send('/owner/' + p, body, { method: body === undefined ? 'GET' : 'POST', ip: '10.200.0.1', headers: { Authorization: 'Bearer ' + KEY } });
  const act = (action, id) => owner('fact', { action, id });
  const P = (vol, more) => Object.assign({ kind: 'place', title: 'A book ' + vol, line: 'Worth a look', name: 'Ann', page: 1, code: place(vol) }, more);

  const empty = await list();
  ok('an empty collection', empty.list.length === 0 && empty.once.place === true && empty.once.source === true && empty.once.text === true && empty.once.link === true, empty);
  // with nothing switched, every kind shows at once (on a store of its own)
  env.SHARES = memory();
  const found0 = await send('/f', { kind: 'text', title: 'Passage', code: S.encode({ r: { b: { k: 'f', t: 'some words', st: 0, md: 'unbroken', fl: 'blank', sd: 0, v: 0 }, df: 0, ds: 0 }, side: 0, shelf: 1, vol: 1, page: 0 }, '8x1600') });
  const link0 = await send('/f', { kind: 'link', title: 'Early', url: 'https://example.com/early' });
  ok('with nothing switched, a found passage and a link show at once', found0.j.status === 'shown' && link0.j.status === 'shown' && (await list()).list.length === 2, [found0.j, link0.j]);
  // the rest runs with texts and links switched to wait on the desk, which wins
  env.SHARES = kv; worker = await load();
  await owner('fswitch', { kind: 'text', on: false }); await owner('fswitch', { kind: 'link', on: false });
  ok('switched to wait on the desk, that wins', (await list()).once.text === false && (await list()).once.link === false);
  ok('anyone may read it', (await send('/f', null, { method: 'GET', origin: 'https://example.com' })).head['access-control-allow-origin'] === '*');
  const writes = kv.writes;
  for (const origin of ['https://example.com', null, 'null']) ok('nothing is taken from ' + origin, (await send('/f', P(1), { origin })).status === 403);
  ok('nor a report', (await send('/f/report/AAAAAAAAAA', '', { origin: 'https://example.com' })).status === 403);
  ok('PUT is refused', (await send('/f', 'x', { method: 'PUT' })).status === 405);
  const bad = async (name, body, field) => { const r = await send('/f', body); ok('refused: ' + name, r.status === 400 && (field === undefined ? r.j.error === 'bad_data' : r.j.field === field), r.j); };
  await bad('not JSON', 'nonsense'); await bad('a list', '[1]'); await bad('an unknown field', P(1, { day: '2020-01-01' })); await bad('a state', P(1, { state: 'shown' }));
  await bad('a kind', P(1, { kind: 'film' }), 'kind'); await bad('no title', P(1, { title: '  ' }), 'title'); await bad('a long title', P(1, { title: 'a'.repeat(81) }), 'title');
  await bad('a long line', P(1, { line: 'a '.repeat(101) }), 'line'); await bad('a long name', P(1, { name: 'n'.repeat(25) }), 'name');
  for (const f of ['title', 'line', 'name']) await bad('an address in the ' + f, P(1, { [f]: 'see www.example.com' }), f);
  await bad('a page', P(1, { page: -1 }), 'page'); await bad('no code', P(1, { code: undefined }), 'code'); await bad('a damaged code', P(1, { code: place(1).slice(0, -1) + 'Q' }), 'code');
  await bad('a source', { kind: 'source', src: 'constructor', id: '1', title: 'T' }, 'src'); await bad('a number at the source', { kind: 'source', src: 'gutenberg', id: '12a', title: 'T' }, 'id');
  await bad('a year', { kind: 'source', src: 'ia', id: 'abc', title: 'T', year: 'long ago' }, 'year'); await bad('a language', { kind: 'source', src: 'ia', id: 'abc', title: 'T', lang: 'English' }, 'lang');
  for (const url of ['javascript:alert(1)', 'ftp://example.com/x', 'https://user:pw' + String.fromCharCode(64) + 'example.com/', 'http://localhost/', 'https://example.com/a b', 'data:text/html,x', 'https://example.com/' + 'a'.repeat(300)]) await bad('the address ' + url.slice(0, 40), { kind: 'link', title: 'T', url }, 'url');
  ok('too big', (await send('/f', P(1, { line: 'x'.repeat(5000) }))).status === 413);
  ok('refusals write nothing', kv.writes === writes, kv.writes - writes);

  const a = await send('/f', P(1));
  ok('a place shows at once', a.j.status === 'shown' && (await list()).list.length === 1, a.j);
  const e = (await list()).list[0];
  ok('what is kept and given out', Object.keys(e).sort().join() === 'chosen,code,day,id,kind,line,name,page,pinned,title' && e.kind === 'place' && e.page === 1 && /^\d{4}-\d\d-\d\d$/.test(e.day), e);
  const stored = JSON.stringify(await kv.get('fb', { type: 'json' }));
  ok('no address of a visitor is stored', !stored.includes('10.1.'), stored);
  const dup = await send('/f', P(1, { title: 'Again', code: place(1, 8) }));
  ok('the same book at another page is not added twice', dup.j.again === true && dup.j.id === a.j.id && (await list()).list.length === 1, dup.j);
  const src = { kind: 'source', src: 'gutenberg', id: '1342', title: 'Pride and Prejudice', author: 'Jane Austen', year: 1813, lang: 'en' };
  const s = await send('/f', src); ok('a real book shows at once', s.j.status === 'shown', s.j);
  ok('the same source is not added twice', (await send('/f', src)).j.again === true);
  const se = (await list()).list.find((x) => x.id === s.j.id); ok('the number at the source is sid', se.sid === '1342' && se.src === 'gutenberg' && se.author === 'Jane Austen' && se.year === '1813', se);
  ok('initials that look like an address leave the author out', (await send('/f', { kind: 'source', src: 'ia', id: 'lotr', title: 'T', author: 'J.R.R.Tolkien' })).j.status === 'shown');

  // words somebody typed
  const found = await send('/f', P(2, { code: place(2, 0, 'f') }));
  ok('a found passage waits, whatever it was called', found.j.status === 'waiting', found.j);
  const stores = async (type, extra) => { const bytes = new Uint8Array([0x42, 0x4c, 1, type, 0, 0, 0, 0, 2, 123, 125, type, extra || 0]); return (await send('/s', bytes)).j.id; };
  const at = '~' + S.encode({ at: true, own: true, page: 3 }, '8x1600');
  const ownId = await stores(4), foundId = await stores(2), segId = await stores(3);
  const t = await send('/f', { kind: 'text', title: 'My poem', code: '~' + ownId + at });
  ok('a text of one\'s own waits', t.j.status === 'waiting', t.j);
  ok('a passage kept in the store waits', (await send('/f', P(3, { code: '~' + foundId + at }))).j.status === 'waiting');
  ok('an entry that cannot be read waits', (await send('/f', P(3, { code: '~ZZZZZZZZ' + at }))).j.status === 'waiting');
  const seg = await send('/f', P(4, { code: '~' + segId + '~' + S.encode({ at: true, side: 0, shelf: 0, vol: 1, page: 0 }, '8x1600') }));
  ok('a segment kept in the store can be picked for its words: it waits, and stays a place', seg.j.status === 'waiting', seg.j);
  const far = (steps) => S.encode({ r: { b: { k: 'n', f: '3', s: '-' + '7'.repeat(steps) }, df: 0, ds: 0 }, side: 1, shelf: 2, vol: 9, page: 0 }, '8x1600');
  ok('a place some millions of segments away shows', (await send('/f', P(5, { code: far(9) }))).j.status === 'shown');
  const huge = await send('/f', P(5, { code: far(70) })); ok('one with a number of 70 digits waits', huge.j.status === 'waiting', huge.j);
  const wiki = (id, title) => send('/f', { kind: 'source', src: 'wikisource', id, title, lang: 'en' });
  ok('a Wikisource title shows', (await wiki('Treasure Island (1883)', 'T')).j.status === 'shown');
  const led = await wiki('User:Somebody/Page', 'T'); ok('one with a colon can lead elsewhere: it waits', led.j.status === 'waiting', led.j);
  const link = await send('/f', { kind: 'link', title: 'A page', url: 'https://example.com/x?y=1' });
  ok('a link waits', link.j.status === 'waiting', link.j);
  ok('the same link is not added twice', (await send('/f', { kind: 'link', title: 'B', url: 'https://EXAMPLE.com/x?y=1' })).j.id === link.j.id);
  ok('what waits is not in the public list', (await list()).list.every((x) => x.kind !== 'text' && x.kind !== 'link'));

  // the desk
  ok('the desk needs the key', (await send('/owner/flist', null, { method: 'GET' })).status === 401 && (await send('/owner/fact', { action: 'yes', id: t.j.id })).status === 401
    && (await send('/owner/fswitch', { kind: 'link', on: true })).status === 401 && (await send('/owner/fadd', P(9))).status === 401);
  ok('a wrong key too', (await send('/owner/flist', null, { method: 'GET', headers: { Authorization: 'Bearer wrong' } })).status === 401);
  let d = (await owner('flist')).j;
  ok('the desk lists waiting, shown, hidden', d.waiting.length === 8 && d.shown.length === 5 && d.hidden.length === 0 && d.today === 13, [d.waiting.length, d.shown.length, d.today]);
  await act('yes', t.j.id); ok('Yes shows it', (await list()).list[0].id === t.j.id);
  await act('no', link.j.id); d = (await owner('flist')).j;
  ok('No takes it away', !d.waiting.some((x) => x.id === link.j.id) && d.waiting.length === 6);
  const left = await kv.get('fo', { type: 'json' });
  ok('nothing but its number and the time is kept', !JSON.stringify(await kv.get('fb', { type: 'json' })).includes(link.j.id) && Object.keys(left.gone).join() === link.j.id && Number.isInteger(left.gone[link.j.id]), left);
  ok('what is gone cannot be approved', (await act('yes', link.j.id)).status === 409);
  ok('an unknown entry', (await act('yes', 'AAAAAAAAAA')).status === 404 && (await act('fly', t.j.id)).status === 400);

  const ids = async () => (await list()).list.map((x) => x.id);
  let before = await ids();
  await act('up', before[2]); let after = await ids(); ok('Move up', after[1] === before[2] && after[2] === before[1], [before, after]);
  await act('up', after[0]); ok('the first one stays', (await ids()).join() === after.join());
  await act('pin', after[3]); ok('Pin puts it first', (await ids())[0] === after[3] && (await list()).list[0].pinned);
  await act('unpin', after[3]); ok('Unpin', (await ids()).join() === after.join());

  const c = await owner('fadd', { kind: 'link', title: 'Chosen link', url: 'https://example.org/' });
  ok('the owner adds a chosen link, shown at once', c.status === 200 && (await list()).list[0].id === c.j.id && (await list()).list[0].chosen, c.j);
  await act('pin', after[1]); ok('chosen stay before pinned', (await ids())[0] === c.j.id && (await ids())[1] === after[1]);
  await act('unpin', after[1]);
  await act('choose', after[2]); ok('any entry can be chosen', (await list()).list.slice(0, 2).every((x) => x.chosen));
  await act('unchoose', after[2]);
  ok('the owner is held to the same text rules', (await owner('fadd', P(9, { title: 'www.x.com' }))).status === 400);

  // the switches
  await owner('fswitch', { kind: 'place', on: false });
  const w = await send('/f', P(20)); ok('switched off, a place waits', w.j.status === 'waiting' && (await list()).once.place === false, w.j);
  await owner('fswitch', { kind: 'link', on: true });
  ok('switched on, a link shows at once', (await send('/f', { kind: 'link', title: 'L2', url: 'https://example.net/' })).j.status === 'shown');
  ok('what waited keeps waiting', (await owner('flist')).j.waiting.some((x) => x.id === w.j.id));
  ok('what the owner removed waits for the owner', (await send('/f', { kind: 'link', title: 'back', url: 'https://example.com/x?y=1' })).j.status === 'waiting');
  ok('a bad switch', (await owner('fswitch', { kind: 'film', on: true })).status === 400);
  await owner('fswitch', { kind: 'place', on: true }); await owner('fswitch', { kind: 'link', on: false });

  // reports
  const report = (id, who) => send('/f/report/' + id, '', { ip: who });
  await report(a.j.id, '10.3.0.1'); await report(a.j.id, '10.3.0.1'); await report(a.j.id, '10.3.0.2');
  ok('two visitors, one of them twice: it stays', (await ids()).includes(a.j.id));
  await report(a.j.id, '10.3.0.3'); ok('a third hides it', !(await ids()).includes(a.j.id) && (await owner('flist')).j.hidden.some((x) => x.id === a.j.id));
  ok('a hidden one cannot be reported', (await report(a.j.id, '10.3.0.4')).status === 404);
  await act('yes', a.j.id); for (const who of ['10.3.0.5', '10.3.0.6', '10.3.0.7']) await report(a.j.id, who);
  ok('after the owner\'s Yes reports do not hide it', (await ids()).includes(a.j.id));
  for (const who of ['10.3.0.5', '10.3.0.6', '10.3.0.7']) await report(c.j.id, who); ok('nor a chosen one', (await ids()).includes(c.j.id));
  let last; for (let i = 0; i < 21; i++) last = await report(s.j.id, '10.3.1.1'); ok('20 reports a day from one visitor', last.status === 429);

  // limits
  worker = await load();
  const five = []; for (let i = 0; i < 6; i++) five.push((await send('/f', P(30 + i), { ip: '10.4.0.1' })).status);
  ok('five a day from one visitor', five.join() === '200,200,200,200,200,429', five);
  ok('one that is there already costs nothing', (await send('/f', P(30), { ip: '10.4.0.1' })).status === 200);
  let full; for (let i = 0; i < 100; i++) { full = await send('/f', P(100 + i)); if (full.status !== 200) break; }
  ok('100 a day from everybody', full.status === 429 && full.j.error === 'full' && (await owner('flist')).j.today === 100, [full.j, (await owner('flist')).j.today]);
  ok('the owner can still add', (await owner('fadd', P(999))).status === 200);
  const lim = (await owner('limits')).j.rows;
  ok('today\'s use stands with the limits', lim.find((r) => r.id === 'fToday').used === 100 && lim.find((r) => r.id === 'fToday').max === 100 && lim.find((r) => r.id === 'fKept').used > 100, lim.map((r) => r.id));
  const reads = []; const get = kv.get; kv.get = (k, o) => { reads.push(k); return get(k, o); }; worker = await load(); await list(); kv.get = get;
  ok('the whole list is two reads', reads.join() === 'fb,fo', reads);

  // the game's desk
  const door = await send('/q', { w: KEY }, { ip: '10.5.0.1' }), g = door.j;
  const q = (p, b) => send('/q', { t: g.t, p, b }, { ip: '10.5.0.1' });
  ok('through the desk in the game', (await q('flist')).j.shown.length > 0 && (await q('fswitch', { kind: 'text', on: true })).j.once.text === true && (await q('fact', { action: 'pin', id: s.j.id })).status === 200
    && (await q('fadd', { kind: 'source', src: 'ia', id: 'abc', title: 'T', line: 'é'.repeat(200) })).status === 200);
  ok('its code runs and names the section', g.c.includes('Found by visitors') && !!new Function('o', g.c));

  // ---------- as somebody who means harm would do it ----------
  worker = await load(); const kv2 = memory(), was = env.SHARES; env.SHARES = kv2;
  const bytes = (o) => new TextEncoder().encode(JSON.stringify(o));
  await bad('a prototype key', '{"__proto__":{"state":"shown"},"kind":"link","title":"T","url":"https://example.com/"}'); await bad('constructor as a field', '{"constructor":1,"kind":"link","title":"T","url":"https://example.com/"}');
  await bad('a source given as a list', { kind: 'source', src: ['ia'], id: 'abc', title: 'T' }, 'src'); await bad('a kind given as a list', { kind: ['place'], title: 'T', code: place(1) }, 'kind');
  await bad('a title that is a number', P(1, { title: 5 }), 'title'); await bad('a title that is an object', P(1, { title: { a: 1 } }), 'title'); await bad('a page in words', P(1, { page: '1' }), 'page'); await bad('half a page', P(1, { page: 1.5 }), 'page');
  await bad('deep nesting', '{"kind":"source","src":"ia","id":"abc","title":' + '['.repeat(1900) + ']'.repeat(1900) + '}', 'title'); await bad('letters that are no UTF-8', new Uint8Array([0x7b, 0x22, 0xff, 0x22, 0x3a, 0x31, 0x7d]));
  for (const t of ['example\u3002com', 'example\uff0ecom', 'exam\u200bple.com', 'e\u202excample.com', 'http\uff1a//x', 'bit.ly/abc', '1.2.3.4', 'a\uff20b', 'WWW.x']) await bad('an address in disguise: ' + JSON.stringify(t), P(1, { title: 'see ' + t }), 'title');
  await bad('a title of blanks only', P(1, { title: '\u2800\u3164\u200b \u00a0' }), 'title');
  for (const id of ['../x', 'a/b', 'a?b', 'a#b', 'https://example.com', '-x', '%2e%2e', 'a b', '']) await bad('an item called ' + id, { kind: 'source', src: 'ia', id, title: 'T' }, 'id');
  for (const id of ['a#b', 'a<b>', 'a|b', 'a[b]', 'a\u202eb', '']) await bad('a Wikisource title ' + JSON.stringify(id), { kind: 'source', src: 'wikisource', id, title: 'T', lang: 'en' }, 'id');
  await bad('a language that is a host', { kind: 'source', src: 'wikisource', id: 'A', title: 'T', lang: 'a.b' }, 'lang');
  for (const url of ['http://192.168.1.1/reboot', 'http://127.0.0.1:8080/', 'http://2130706433/', 'http://0x7f.1/', 'http://[::1]/', 'http://router.lan/', 'http://nas.local/', 'https://metadata.google.internal/', 'https://example.com/\u202eabc', 'https://example.com/"onload="x', 'vbscript:x', '//example.com/', 'blob:https://example.com/x']) await bad('the address ' + JSON.stringify(url), { kind: 'link', title: 'T', url }, 'url');
  for (const code of ['~fb', '~gw', '~g:AAAAAAA', '~' + 'A'.repeat(33), '~AAAAAAA~~', '~AAAAAAA~x', 'fb', '__proto__']) await bad('the code ' + code, P(1, { code }), 'code');
  { let n = 1n + 8n * (13n + 16n * 0n); const A = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', d = []; do { d.push(Number(n % 31n)); n /= 31n; } while (n > 0n);   // a code of a kind that does not exist, with right check characters
    const good = []; for (let a = 0; a < 31; a++) for (let b = 0; b < 31; b++) { const x = d.concat(a, b); let s0 = 0, s1 = 0, p = 1; for (const v of x) { s0 = (s0 + v) % 31; s1 = (s1 + v * p) % 31; p = p * 3 % 31; } if (!s0 && !s1) good.push(x.map((v) => A[v]).join('')); }
    for (const c of good) await bad('a code of no kind (' + c + ')', P(1, { code: c }), 'code'); }
  ok('none of it was written', kv2.writes === 0, kv2.writes);
  for (const p of ['fb', 'fo', 'bday', 'gw', 'fr:AAAAAAAAAA', 'FB']) { const r = await send('/s/' + p, null, { method: 'GET' }); if (r.status !== 404) ok('/s/' + p + ' reads another value', false, r); }
  const mark = await send('/f', P(1, { title: '<img src=x onerror=alert(1)>', line: 'a\u202eb\u0007c', name: '\u2066N' })), m = (await list()).list[0];
  ok('markup stays plain letters; control and direction signs are taken out', mark.j.status === 'shown' && m.title === '<img src=x onerror=alert(1)>' && m.line === 'abc' && m.name === 'N', m);
  const raw = await send('/f', null, { method: 'GET' }); ok('and it goes out as data, never as a page', raw.head['content-type'] === 'application/json' && raw.head['x-content-type-options'] === 'nosniff', raw.head);

  // nothing about what waits or is hidden
  await owner('fswitch', { kind: 'link', on: false });
  const secret = { kind: 'link', title: 'Waits', url: 'https://example.com/waits' }, w1 = await send('/f', secret), w2 = await send('/f', secret);
  ok('who sends in what waits already is told no more than the first', w1.text === w2.text && w1.status === w2.status, [w1.j, w2.j]);
  const seen = (await send('/f', null, { method: 'GET' })).text; ok('what waits is nowhere in the public answer', !seen.includes('Waits') && !seen.includes(w1.j.id) && !/"(at|rank|kept|over|state|gone|hid|sent)"/.test(seen), seen.slice(0, 200));
  ok('a waiting entry cannot be told from none by reporting it', (await send('/f/report/' + w1.j.id, '')).text === (await send('/f/report/AAAAAAAAAA', '')).text);

  // the owner's removals and switches against a visitor's change made from an old copy (two places, a minute apart)
  const x1 = (await send('/f', P(40))).j.id, stale = (await kv2.get('fb', { type: 'json' }));
  await act('remove', x1); await owner('fswitch', { kind: 'place', on: false });
  await kv2.put('fb', JSON.stringify(Object.assign(stale, { v: Date.now() + 5000, once: { place: true } }))); worker = await load();
  let now2 = await list(); ok('an old copy written back does not bring a removed book back, nor turn a switch', !now2.list.some((x) => x.id === x1) && now2.once.place === false, now2);
  ok('sent in again it waits', (await send('/f', P(40))).j.status === 'waiting' && (await owner('flist')).j.waiting.some((x) => x.id === x1));
  await act('yes', x1); ok('and the owner can take it back', (await list()).list.some((x) => x.id === x1));
  await owner('fswitch', { kind: 'place', on: true });

  // two at once
  const both = await Promise.all([send('/f', P(41)), send('/f', P(42)), send('/f', P(41))]); now2 = await list();
  ok('sent in at the same moment, both are there, once', both.every((r) => r.j.status === 'shown') && new Set(now2.list.map((x) => x.id)).size === now2.list.length && [0, 1].every((i) => now2.list.some((x) => x.id === both[i].j.id)));

  // hiding everything by reports
  worker = await load(); for (let i = 0; i < 16; i++) await send('/f', P(50 + i)); const all = await ids(); let k = 0;
  for (const id of all) for (const who of ['10.6.0.', '10.6.1.', '10.6.2.']) await report(id, who + (k++ >> 4));
  const rest = await ids(), hid = all.length - rest.length, dk = (await owner('flist')).j;
  ok('reports hide a quarter of the shelf in a day, no more', hid === Math.ceil(all.length / 4) && dk.hidden.length === hid, [all.length, hid]);
  ok('the others are marked for the owner only', dk.shown.filter((x) => x.over).length === rest.length - dk.shown.filter((x) => x.kept).length && !(await send('/f', null, { method: 'GET' })).text.includes('over'), dk.shown.filter((x) => x.over).length);
  const over = dk.shown.find((x) => x.over).id; await act('yes', over); ok('Keep ends that', !(await owner('flist')).j.shown.find((x) => x.id === over).over);
  const w0 = kv2.writes; for (let i = 0; i < 30; i++) await report(rest[1], '10.7.' + i + '.1'); ok('more reports of the same one cost no more writes', kv2.writes === w0, kv2.writes - w0);
  ok('of who reported two characters are kept, too few to say who', (await kv2.list({ prefix: 'fr:' })).keys.length > 0 && (await kv2.get('fr:' + rest[1], { type: 'json' })).every((h) => /^[0-9a-f]{2}$/.test(h)));

  // one connection has very many IPv6 addresses
  worker = await load(); const v6 = []; for (let i = 0; i < 7; i++) v6.push((await send('/f', P(80 + i), { ip: '2001:db8:1:2:' + (i + 1).toString(16) + '::' + (i + 9) })).status);
  ok('IPv6 addresses of one connection are one visitor', v6.join() === '200,200,200,200,200,429,429', v6);
  ok('written in another way too', (await send('/f', P(90), { ip: '2001:0DB8:0001:0002::1' })).status === 429 && (await send('/f', P(91), { ip: '2001:db8:1:3::1' })).status === 200);

  // tries that are not taken cost no reads
  worker = await load(); const took = []; const get2 = kv2.get; kv2.get = (key, o) => { took.push(key); return get2(key, o); };
  let end; for (let i = 0; i < 60; i++) end = await send('/f', P(1, { code: '~' + 'ABCDEFGH' + '~' + 'AAAA' }), { ip: '10.8.0.1' });
  const some = took.length; for (let i = 0; i < 60; i++) await send('/f', secret, { ip: '10.8.0.1' }); kv2.get = get2;
  ok('after 40 tries an hour nothing is read any more', end.status === 429 && took.length === some, [end.status, some, took.length]);
  ok('a body of 5000 bytes is not read to its end', (await send('/f', bytes({ kind: 'link', title: 'x'.repeat(5000) }))).status === 413);
  env.SHARES = was;

  // old records: a board without switches, and the rest of the store untouched
  await kv.put('fb', JSON.stringify({ v: Date.now() + 1e6, day: '2000-01-01', sent: 100, list: [] })); worker = await load();
  const old = await send('/f', P(500)); ok('a board without switches, of another day', old.j.status === 'shown', old.j);
  ok('the gallery answers as before', (await send('/g', null, { method: 'GET' })).j.paintings.length === 0);
  console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
