// "Real books" on the store (/b/...): the real worker.js, with a made-up network and a KV in memory. Every refusal has a check.
//     WORKER=<servers/share/worker.js> node test/books-worker.js
const fs = require('fs');
const WORKER = process.env.WORKER || require('./places.js').worker;
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + JSON.stringify(i) + ')' : '')); };
const WEB = 'https://vikkitor93-coder.github.io', AT = 'https://store.example.org';
const memory = require('./door-kv.js');
if (!fs.readFileSync(WORKER, 'utf8').includes('async function books(')) { console.log('SKIP: this worker.js has no real books yet (' + WORKER + ')'); process.exit(0); }

// ---------- the made-up network ----------
let asked = [], web = () => new Response('no', { status: 404 });
const dns = { 'books.example.org': ['93.184.216.34'], 'other.example.org': ['2606:2800:220:1::1'], 'ten.example.org': ['10.0.0.8'], 'loop.example.org': ['127.0.0.1'], 'meta.example.org': ['169.254.169.254'], 'six.example.org': ['fd00::1'], 'mapped.example.org': ['::ffff:10.0.0.1'], 'mixed.example.org': ['93.184.216.34', '192.168.1.1'], 'word.example.org': ['192.0.78.24'], 'shared.example.org': ['100.64.0.1'], 'odd.example.org': ['no address'], 'tunnel.example.org': ['2002:0a00:0001::1'], 'teredo.example.org': ['2001:0:4136:e378::1'], 'nat.example.org': ['64:ff9b::a00:1'], 'empty.example.org': [] };
global.fetch = async (input, init) => {
  const u = new URL(String(input));
  if (u.hostname === 'cloudflare-dns.com') { const list = (dns[u.searchParams.get('name')] || []).filter(ip => ip.includes(':') === (u.searchParams.get('type') === 'AAAA')); return new Response(JSON.stringify({ Status: 0, Answer: list.map(ip => ({ type: ip.includes(':') ? 28 : 1, data: ip })) })); }
  asked.push({ url: u.href, init: init || {} });
  if (init && init.signal && init.signal.aborted) throw new Error('aborted');
  return web(u, init);
};
const text = (body, type, headers) => new Response(body, { status: 200, headers: Object.assign({ 'Content-Type': type === undefined ? 'text/plain; charset=utf-8' : type, 'Content-Length': String(Buffer.byteLength(body)) }, headers) });
const to = url => new Response(null, { status: 302, headers: { Location: url } });

(async () => {
  const load = async () => (await import('data:text/javascript;base64,' + Buffer.from(require('./worker-src.js').source(WORKER) + '\n// ' + Math.random()).toString('base64'))).default;
  let worker = await load(), kv = memory(), env = { SHARES: kv }, waits = [], n = 0;
  const send = async (path, o = {}) => { const h = { 'CF-Connecting-IP': o.ip || '10.1.' + (n >> 8) + '.' + (n++ & 255), Cookie: 'visitor=secret', Referer: WEB + '/page', 'User-Agent': 'TheirBrowser' }; if (o.origin !== null) h.Origin = o.origin || WEB; Object.assign(h, o.headers); asked = [];
    const r = await worker.fetch(new Request(AT + path, { method: o.method || 'GET', headers: h }), o.env || env, { waitUntil: p => waits.push(p) });
    let body = '', broke = false; try { body = await r.text(); } catch (e) { broke = true; } return { status: r.status, body, broke, head: Object.fromEntries(r.headers), json: () => JSON.parse(body) }; };
  const link = (u, o) => send('/b/link?u=' + encodeURIComponent(u), o);
  const is = async (name, p, status, error) => { const r = await p; let e = ''; try { e = r.json().error; } catch (x) { } ok(name, r.status === status && e === error, [r.status, e || r.body.slice(0, 60)]); return r; };

  // who may ask
  web = () => text('words');
  for (const origin of ['https://example.com', 'null', null, 'http://localhost:8000']) await is('another origin (' + origin + ') is refused', link('https://books.example.org/a.txt', { origin }), 403, 'origin');
  ok('and nothing is fetched for it', asked.length === 0);
  for (const method of ['POST', 'HEAD', 'PUT', 'DELETE']) { const r = await send('/b/link?u=https%3A%2F%2Fbooks.example.org%2Fa.txt', { method }); ok('only GET: ' + method, r.status === 405 && asked.length === 0, r.status); }

  // a good one, and what goes out and comes back
  const good = await link('https://books.example.org/a.txt#part');
  ok('a public https text comes through', good.status === 200 && good.body === 'words', [good.status, good.body]);
  ok('sent as a download that nothing runs', good.head['content-type'] === 'application/octet-stream' && good.head['x-content-type-options'] === 'nosniff' && /^attachment/.test(good.head['content-disposition']) && good.head['cache-control'] === 'no-store', good.head);
  ok('only the game may read it, with length and kind', good.head['access-control-allow-origin'] === WEB && good.head['x-book-type'] === 'text/plain; charset=utf-8' && good.head['content-length'] === '5' && /X-Book-Type/.test(good.head['access-control-expose-headers']), good.head);
  const sent = asked[asked.length - 1].init;
  ok('nothing of the visitor is passed on; the game is named', Object.keys(sent.headers).sort().join() === 'Accept,Accept-Encoding,User-Agent' && /^LibraryOfBabelGame\/1\.0 \(\+https:\/\/vikkitor93-coder\.github\.io\//.test(sent.headers['User-Agent']) && sent.method === 'GET' && sent.redirect === 'manual' && !!sent.signal, sent.headers);
  web = () => text('x', 'text/plain', { 'Set-Cookie': 'a=b' }); ok('a cookie of the source is not passed back', !(await link('https://other.example.org/a.txt')).head['set-cookie']);

  // addresses that are refused before anything is asked of them
  web = () => text('words');
  for (const u of ['http://books.example.org/a.txt', 'ftp://books.example.org/a', 'file:///etc/passwd', 'data:text/plain,hi', 'https://me:pw' + '@' + 'books.example.org/a.txt', 'https://me' + '@' + 'books.example.org/a.txt', 'https://books.example.org:8443/a.txt',
    'https://127.0.0.1/a', 'https://2130706433/a', 'https://0x7f000001/a', 'https://017700000001/a', 'https://127.1/a', 'https://93.184.216.34/a', 'https://[::1]/a', 'https://[2606:2800:220:1::1]/a', 'https://169.254.169.254/latest/meta-data/', 'https://localhost/a', 'https://printer/a', 'https://a.localhost/a', 'https://nas.local/a', 'https://metadata.google.internal/a', 'https://router.lan/a', 'https://x.home.arpa/a', 'https://books.example.org./a',
    'https://babel-share.somebody.workers.dev/s/AAAAAAA', 'https://babel-live.somebody.workers.dev/', 'https://1234abcd-babel-share.somebody.workers.dev/owner', 'https://BOOKS.example.org:80/a', 'https://\u2460\u2461\u2466.0.0.1/a', 'https://127\u30020\u30020\u30021/a', 'https://0/a', 'https://0x7f.1/a', 'https://[::ffff:127.0.0.1]/a', 'https://www.gutenberg.org/files/1/1-0.txt', 'https://gutenberg.org/ebooks/1', 'https://aleph.pglaf.org/a.txt', 'https://gutendex.com/books', AT + '/b/link?u=https%3A%2F%2Fbooks.example.org', 'nonsense', '']) {
    const r = await link(u); if (!(r.status === 400 && asked.length === 0)) ok('refused: ' + u, false, [r.status, asked.map(a => a.url)]); }
  ok('every address that is not a public https name is refused unasked', true);
  for (const h of ['ten', 'loop', 'meta', 'six', 'mapped', 'mixed', 'shared', 'odd', 'tunnel', 'teredo', 'nat']) { const r = await link('https://' + h + '.example.org/a.txt'); ok('a name that leads inside (' + h + ') is refused', r.status === 400 && asked.length === 0, [r.status, asked.length]); }
  ok('an ordinary address beside a reserved range is let through', (await link('https://word.example.org/a.txt')).status === 200);
  await is('a name that leads nowhere', link('https://empty.example.org/a.txt'), 404, 'gone');

  // redirects
  const chain = steps => u => { const i = steps.indexOf(u.href); return i >= 0 && steps[i + 1] ? to(steps[i + 1]) : i === steps.length - 1 ? text('arrived') : new Response('no', { status: 404 }); };
  const steps = k => Array.from({ length: k + 1 }, (_, i) => 'https://books.example.org/' + i + '.txt');
  web = chain(steps(3)); ok('three redirects are followed', (await link(steps(3)[0])).body === 'arrived');
  web = chain(steps(4)); await is('a fourth is not', link(steps(4)[0]), 502, 'down');
  web = () => to('/a.txt'); await is('(a relative one counts too)', link('https://books.example.org/a.txt'), 502, 'down');
  for (const bad of ['http://books.example.org/b.txt', 'https://127.0.0.1/b', 'https://ten.example.org/b.txt', 'https://localhost/b', 'https://www.gutenberg.org/b', 'https://me:pw' + '@' + 'books.example.org/b']) {
    web = () => to(bad); const r = await link('https://books.example.org/a.txt'); ok('a redirect to ' + bad + ' is checked and refused', r.status === 400 && asked.length === 1, [r.status, asked.map(a => a.url)]); }

  // what may come back
  const kind = async (name, type, path, status, error) => { web = () => text('words', type); await is(name, link('https://books.example.org/' + path), status, error); };
  for (const [type, path] of [['text/html; charset=utf-8', 'p'], ['application/epub+zip', 'p'], ['text/markdown', 'p'], ['application/octet-stream', 'a.epub'], ['application/zip', 'a.epub'], ['', 'a.txt']]) await kind('let through: ' + (type || 'no type') + ' ' + path, type, path, 200, '');
  for (const [type, path] of [['application/pdf', 'a.txt'], ['image/png', 'a.png'], ['text/javascript', 'a.js'], ['application/json', 'a.json'], ['text/css', 'a.css'], ['application/octet-stream', 'setup.exe'], ['application/zip', 'a.zip'], ['video/mp4', 'a.mp4']]) await kind('not a text: ' + type, type, path, 415, 'not_text');
  web = () => new Response('', { status: 404 }); await is('not there', link('https://books.example.org/a.txt'), 404, 'gone');
  web = () => new Response('', { status: 403 }); await is('not given out', link('https://books.example.org/a.txt'), 404, 'gone');
  web = () => new Response('', { status: 500 }); await is('source broken', link('https://books.example.org/a.txt'), 502, 'down');
  web = () => { throw new Error('refused'); }; await is('source down', link('https://books.example.org/a.txt'), 502, 'down');
  web = () => text('x', 'text/plain', { 'Content-Length': String(10485761) }); await is('over 10 MB by its own word', link('https://books.example.org/a.txt'), 413, 'too_big');
  const flood = () => { let k = 0; return new Response(new ReadableStream({ pull(c) { if (k++ < 12) c.enqueue(new Uint8Array(1048576)); else c.close(); } }), { headers: { 'Content-Type': 'text/plain' } }); };
  web = flood; const f = await link('https://books.example.org/a.txt'); ok('over 10 MB without saying so: cut off, not finished', f.broke, [f.status, f.body.length]);
  web = () => { const r = flood(); r.headers.set('Content-Length', '5'); return r; }; const lie = await link('https://books.example.org/a.txt'); ok('one that says 5 bytes and sends 12 MB is cut off too', lie.broke && lie.body.length === 0, [lie.status, lie.body.length]);
  for (const odd of ['-5', '1e3', '0x10', 'abc']) { web = () => { const r = flood(); r.headers.set('Content-Length', odd); return r; }; const x = await link('https://books.example.org/a.txt'); ok('a length of ' + odd + ' is no length', x.broke && !x.head['content-length'], x.head['content-length']); }
  web = () => text('<script>alert(1)</script>', 'text/html'); const page = await link('https://books.example.org/p'); ok('a page stays a file here: no script, no frame', page.head['content-security-policy'] === "default-src 'none'; sandbox" && page.head['content-type'] === 'application/octet-stream' && !page.head['content-encoding'], page.head);
  web = () => text('short', 'text/plain', { 'Content-Encoding': 'gzip' }); const z = await link('https://books.example.org/a.txt'); ok('a compressed answer does not promise a length', z.status === 200 && !z.head['content-length'], z.head);
  const real = AbortSignal.timeout.bind(AbortSignal); let gave = 0; AbortSignal.timeout = ms => { gave = ms; return real(100); };
  web = (u, init) => new Promise((res, rej) => init.signal.addEventListener('abort', () => rej(new Error('aborted'))));
  const hold = setTimeout(() => { }, 3000); await is('a source too slow', link('https://books.example.org/a.txt'), 504, 'slow'); clearTimeout(hold); AbortSignal.timeout = real; ok('the limit is 20 seconds', gave === 20000, gave);
  const given = []; AbortSignal.timeout = ms => { given.push(ms); return real(ms === 20000 ? ms : 100); };
  web = () => new Response(new ReadableStream({ pull(c) { return new Promise(r => setTimeout(() => { try { c.enqueue(new Uint8Array(1)); } catch (e) { } r(); }, 20)); } }), { headers: { 'Content-Type': 'text/plain' } });
  const drip = await link('https://books.example.org/a.txt'); AbortSignal.timeout = real; ok('a source that drips for ever is cut off after two minutes', drip.broke && given.join() === '20000,120000', given);

  // the named sources: only their own hosts and paths
  web = () => text('{"response":{"docs":[]}}', 'application/json');
  let r = await send('/b/ia/search?q=' + encodeURIComponent('moby "dick") OR collection:(inlibrary') + '&l=en'), q = asked.length ? new URL(asked[0].url) : null;
  ok('a search goes to the Internet Archive\u2019s search, the words only words', r.status === 200 && asked.length === 1 && q.hostname === 'archive.org' && q.pathname === '/advancedsearch.php' && q.searchParams.get('q').startsWith('(title:(moby dick collection inlibrary) OR creator:(moby dick collection inlibrary))') && q.searchParams.get('rows') === '15', asked[0] && asked[0].url);
  ok('lent books are left out, and the language asked for', /-collection:\(inlibrary OR printdisabled OR lendinglibrary\)/.test(q.searchParams.get('q')) && /-access-restricted-item:true/.test(q.searchParams.get('q')) && /-collection:gutenberg/.test(q.searchParams.get('q')) && /language:\(en OR eng OR English\)/.test(q.searchParams.get('q')));
  await send('/b/pg/search?q=moby&l=xx'); ok('the Gutenberg search is among its copies, an unknown language left out', / AND collection:gutenberg/.test(new URL(asked[0].url).searchParams.get('q')) && !/language/.test(new URL(asked[0].url).searchParams.get('q')));
  await send('/b/pg/number/120'); ok('a Gutenberg number finds the copy', new URL(asked[0].url).searchParams.get('q') === 'collection:gutenberg AND identifier:*00120gut', asked[0].url);
  await send('/b/ia/meta/treasureisland00stev'); ok('an item', asked[0].url === 'https://archive.org/metadata/treasureisland00stev');
  await is('a search without words', send('/b/ia/search?q=%22%22'), 400, 'refused');
  for (const p of ['/b/ia/meta/..', '/b/ia/meta/a%2F..%2Fb', '/b/ia/meta/a/b', '/b/ia/meta/-x', '/b/ia/file/item/a.pdf', '/b/ia/file/item/%2E%2E/a.txt', '/b/ia/file/item/a%2F..%2Fb.txt', '/b/ia/file/item/a%5Cb.txt', '/b/ia/file/item/%zz.txt', '/b/ia/file/item/', '/b/pg/number/0', '/b/pg/number/123456', '/b/pg/number/1x', '/b/ws/search', '/b/', '/b/other']) {
    const x = await send(p); if (!(x.status === 404 && asked.length === 0)) ok('not a route: ' + p, false, [x.status, asked.map(a => a.url)]); }
  ok('no other path reaches anything', true);
  web = u => u.hostname === 'archive.org' ? to('https://dn790008.ca.archive.org/0/items/item/a%20b.txt') : text('from the storage');
  r = await send('/b/ia/file/item/a%20b.txt'); ok('a text follows the Archive to its storage host', r.body === 'from the storage' && asked[0].url === 'https://archive.org/download/item/a%20b.txt', [r.status, asked.map(a => a.url)]);
  for (const bad of ['https://books.example.org/0/items/item/a.txt', 'https://dn1.ca.archive.org.evil.example.org/0/items/item/a.txt', 'https://dn1.ca.archive.org/0/items/another/a.txt', 'https://archive.org/details/item', 'http://dn1.ca.archive.org/0/items/item/a.txt']) {
    web = () => to(bad); const x = await send('/b/ia/file/item/a.txt'); ok('the Archive may not send us to ' + bad, x.status === 502 && asked.length === 1, [x.status, asked.length]); }
  web = () => to('https://books.example.org/x'); await is('nor may a search be sent elsewhere', send('/b/ia/search?q=moby'), 502, 'down');
  web = () => text('<html>', 'text/html'); await is('a search answer that is not data', send('/b/ia/search?q=moby'), 502, 'down');

  // limits
  worker = await load(); kv = memory(); env = { SHARES: kv };
  web = u => u.pathname === '/advancedsearch.php' ? text('{}', 'application/json') : text('words');
  let last; for (let i = 0; i < 61; i++) last = await send('/b/ia/search?q=moby', { ip: '10.8.0.1' });
  ok('60 searches an hour for one visitor, then "slow down"', last.status === 429 && last.json().error === 'slow_down' && last.head['access-control-allow-origin'] === WEB && asked.length === 0, [last.status, last.body]);
  const codes = []; for (let i = 0; i < 21; i++) codes.push((await link('https://books.example.org/a.txt', { ip: '10.8.0.1' })).status);
  ok('20 texts an hour, counted apart', codes.filter(c => c === 200).length === 20 && codes[20] === 429, codes.join());
  ok('another visitor is not held back', (await send('/b/ia/search?q=moby', { ip: '10.8.0.2' })).status === 200);
  const six = []; for (let i = 0; i < 21; i++) six.push((await link('https://books.example.org/a.txt', { ip: '2001:db8:5:6::' + (i + 1).toString(16) })).status); ok('IPv6 addresses of one connection are one visitor', six[19] === 200 && six[20] === 429, six.join());
  const day = new Date().toISOString().slice(0, 10), stored = async () => await kv.get('bday', { type: 'json' });
  ok('the day\u2019s count goes to the store in lumps', (await stored()).day === day && (await stored()).n >= 50 && (await stored()).n <= 100 && kv.writes <= 2, [await stored(), kv.writes]);
  worker = await load(); await kv.put('bday', JSON.stringify({ day, n: 4999 })); env = { SHARES: kv, OWNER_KEY: 'made-up-key-0123456789' };
  ok('the last one of the day', (await send('/b/ia/search?q=moby')).status === 200);
  await is('then the day is used up', send('/b/ia/search?q=moby'), 429, 'day');
  await is('for links too', link('https://books.example.org/a.txt'), 429, 'day');
  const lim = await worker.fetch(new Request(AT + '/owner/limits', { headers: { Authorization: 'Bearer made-up-key-0123456789', 'CF-Connecting-IP': '10.9.9.9' } }), env);
  const body = await lim.json(), row = (body.rows || []).find(x => x.id === 'books');
  ok('the desk shows it', !!row && row.max === 5000 && row.used >= 5000, [lim.status, row]);
  ok('nothing about who searched for what is in the store', (await kv.list({ prefix: '' })).keys.every(k => k.name === 'bday'), (await kv.list({ prefix: '' })).keys.map(k => k.name));

  // the Cache API, where there is one
  worker = await load(); env = { SHARES: memory() };
  const box = new Map(); global.caches = { default: { match: async k => { const v = box.get(k.url); return v && new Response(v.b, { headers: v.h }); }, put: async (k, v) => { box.set(k.url, { h: Object.fromEntries(v.headers), b: Buffer.from(await v.arrayBuffer()) }); } } };
  web = () => text('the whole book'); waits = [];
  r = await send('/b/ia/file/item/a.txt'); await Promise.all(waits); const again = await send('/b/ia/file/item/a.txt');
  ok('a text of the Internet Archive is kept and not fetched twice', r.body === 'the whole book' && again.body === 'the whole book' && asked.length === 0 && again.head['access-control-allow-origin'] === WEB && box.size === 1, [asked.length, box.size]);
  await link('https://books.example.org/a.txt'); await link('https://books.example.org/a.txt'); ok('pasted links are not kept', asked.length === 1 && box.size === 1);
  ok('what is kept is a file too, never a page', [...box.values()].every(v => v.h['content-type'] === 'application/octet-stream' && v.h['x-content-type-options'] === 'nosniff' && /^attachment/.test(v.h['content-disposition']) && !v.h['access-control-allow-origin']) && again.head['x-book-type'] === 'text/plain; charset=utf-8', [...box.values()].map(v => v.h));
  web = () => text('a'.repeat(2097153)); waits = []; r = await send('/b/ia/file/item/big.txt'); await Promise.all(waits); ok('a text over 2 MB comes through and is not kept', r.body.length === 2097153 && box.size === 1, [r.body.length, box.size]);
  ok('and another origin gets nothing from what is kept', (await send('/b/ia/file/item/a.txt', { origin: 'https://example.com' })).status === 403);
  delete global.caches;

  console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
