// The store in Cloudflare's own runtime (miniflare 4, here; nothing goes to Cloudflare), fetching from a source that means harm: what the tests in
// Node cannot show, because the streams that count and cut off an answer are the platform's own.
//     WORKER=<servers/share/worker.js> [MINIFLARE_DIR=<folder holding miniflare 4>] node test/store-runtime.js
const { createRequire } = require('module'), fs = require('fs'), path = require('path'), http = require('http'), zlib = require('zlib'), crypto = require('crypto');
const WORKER = process.env.WORKER || require('./places.js').worker, WEB = 'https://vikkitor93-coder.github.io', KEY = 'made-up-key-0123456789';
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (!p && i !== undefined ? ' (' + JSON.stringify(i).slice(0, 400) + ')' : '')); };
const code = fs.readFileSync(WORKER, 'utf8'); if (!code.includes('function guarded(')) { console.log('SKIP: this worker.js has no real books yet (' + WORKER + ')'); process.exit(0); }
const { Miniflare } = createRequire(path.join(process.env.MINIFLARE_DIR || require('./places.js').miniflare, 'x.js'))('miniflare');
const words = Buffer.from(Array.from({ length: 200000 }, () => crypto.randomBytes(3).toString('hex')).join(' ')), sum = b => crypto.createHash('sha256').update(b).digest('hex'), MB = 1048576;
let asked = [], open = 0;
const source = http.createServer((q, s) => {
  const host = q.headers.host, u = new URL(q.url, 'http://' + host), send = b => { s.setHeader('Content-Length', b.length); s.end(b); };
  if (u.pathname === '/dns-query') { const ip = u.searchParams.get('name').startsWith('ten.') ? '10.0.0.8' : '93.184.216.34'; s.setHeader('Content-Type', 'application/dns-json'); return s.end(JSON.stringify({ Status: 0, Answer: u.searchParams.get('type') === 'A' ? [{ type: 1, data: ip }] : [] })); }
  asked.push({ to: host + u.pathname, headers: q.headers }); open++; s.on('close', () => open--); s.setHeader('Content-Type', 'text/plain');
  const by = {
    '/lie.txt': () => { s.removeHeader('Content-Type'); const c = q.socket; c.write('HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: 5\r\nTransfer-Encoding: chunked\r\n\r\n'); let n = 0; const t = setInterval(() => { if (n++ > 50 || c.destroyed) { clearInterval(t); c.end(); return; } c.write('3e8\r\n' + 'x'.repeat(1000) + '\r\n'); }, 5); },
    '/bomb.txt': () => { s.setHeader('Content-Encoding', 'gzip'); s.end(zlib.gzipSync(Buffer.alloc(60 * MB, 97))); },
    '/packed.txt': () => { s.setHeader('Content-Encoding', 'gzip'); s.end(zlib.gzipSync(words)); },
    '/untold.txt': () => { s.write(words.subarray(0, 700001)); s.end(words.subarray(700001)); },
    '/endless.txt': () => { const t = setInterval(() => s.write(Buffer.alloc(MB, 98)), 2); s.on('close', () => clearInterval(t)); },
    '/drip.txt': () => { const t = setInterval(() => s.write('.'), 50); s.on('close', () => clearInterval(t)); },
    '/dripsaid.txt': () => { s.setHeader('Content-Length', '100000'); const t = setInterval(() => s.write('.'), 50); s.on('close', () => clearInterval(t)); },
    '/inside': () => { s.statusCode = 302; s.setHeader('Location', 'https://ten.example.org/a.txt'); s.end(); },
    '/download/item/book.txt': () => send(words), '/download/item/big.txt': () => send(Buffer.alloc(9 * MB, 99)),
  }[u.pathname]; if (by) by(); else send(Buffer.from('words')); });
source.listen(0, '127.0.0.1', async () => {
  const start = script => new Miniflare({ modules: [{ type: 'ESModule', path: 'worker.js', contents: script }, ...require('./worker-src.js').modules(WORKER).slice(1)], compatibilityDate: '2026-01-01', kvNamespaces: ['SHARES'], bindings: { OWNER_KEY: KEY }, handleRuntimeStdio: (o, e) => { o.resume(); e.resume(); }, outboundService: { external: { address: '127.0.0.1:' + source.address().port, http: { style: 'host' } } } });
  let mf = start(code), base = String(await mf.ready).replace(/\/$/, ''), n = 1;
  const go = async (p, o = {}) => { asked = []; const t0 = Date.now(); let status = 0, head = {}, broke = false; const parts = [];
    try { const r = await fetch(base + p, { method: o.method || 'GET', body: o.body, headers: Object.assign({ Origin: WEB, 'CF-Connecting-IP': '10.0.0.' + n++, Cookie: 'visitor=secret' }, o.headers) }); status = r.status; head = Object.fromEntries(r.headers); for await (const c of r.body) parts.push(c); } catch (e) { broke = true; }
    const body = Buffer.concat(parts); return { status, head, broke, body, ms: Date.now() - t0, text: body.length < 2000 ? String(body) : '' }; };
  const link = u => go('/b/link?u=' + encodeURIComponent('https://' + u));
  let r = await link('books.example.org/a.txt');
  ok('a text comes through as a file', r.status === 200 && r.text === 'words' && r.head['content-type'] === 'application/octet-stream' && r.head['content-length'] === '5' && /sandbox/.test(r.head['content-security-policy']), r);
  ok('the source learns nothing of the visitor', asked.length === 1 && !JSON.stringify(asked).includes('secret') && !JSON.stringify(asked).includes('10.0.0.') && !JSON.stringify(asked).includes('origin'), asked);
  r = await link('books.example.org/untold.txt'); ok('without a told length nothing is lost or changed', r.status === 200 && sum(r.body) === sum(words), [r.body.length, words.length]);
  r = await link('books.example.org/packed.txt'); ok('nor of a packed one', r.status === 200 && sum(r.body) === sum(words) && !r.head['content-encoding'], [r.body.length, r.head]);
  r = await link('books.example.org/lie.txt'); ok('one that says 5 bytes and sends without end is cut off', r.body.length <= 5, [r.status, r.body.length]);
  r = await link('books.example.org/bomb.txt'); ok('60 MB packed small: no more than 10 MB come out', r.body.length <= 10 * MB, r.body.length);
  r = await link('books.example.org/endless.txt'); ok('one without end: no more than 10 MB', r.body.length <= 10 * MB, r.body.length);
  await new Promise(done => setTimeout(done, 300)); ok('and the source is let go', open === 0, open);
  r = await link('books.example.org/inside'); ok('a redirect to a name that leads inside is refused', r.status === 400 && asked.length === 1, [r.status, asked]);
  r = await go('/b/ia/file/item/book.txt'); const again = await go('/b/ia/file/item/book.txt');
  ok('a text of the Archive is whole, and the second time not fetched', sum(r.body) === sum(words) && sum(again.body) === sum(words) && asked.length === 0 && again.head['content-type'] === 'application/octet-stream' && again.head['x-book-type'] === 'text/plain', [again.status, again.head]);
  await go('/b/ia/file/item/big.txt'); r = await go('/b/ia/file/item/big.txt'); ok('a large one is whole and not kept', r.body.length === 9 * MB && asked.length === 1, [r.body.length, asked.length]);
  const auth = { Authorization: 'Bearer ' + KEY };
  r = await go('/f', { method: 'POST', body: JSON.stringify({ kind: 'source', src: 'gutenberg', id: '1342', title: 'Pride', lang: 'en' }) }); ok('a book is taken', /"shown"/.test(r.text), r.text);
  r = await go('/f'); ok('and shows', r.status === 200 && JSON.parse(r.text).list.length === 1, r.text);
  const id = JSON.parse(r.text).list[0].id; await go('/owner/fact', { method: 'POST', body: JSON.stringify({ action: 'remove', id }), headers: auth }); r = await go('/f'); ok('until the owner takes it away', JSON.parse(r.text).list.length === 0, r.text);
  r = await go('/owner/limits', { headers: auth }); ok('the limits are read', r.status === 200 && ['books', 'fToday', 'fKept'].every(k => r.text.includes('"' + k + '"')), r.text);
  await mf.dispose();
  // the same server with two seconds in place of two minutes
  if (!code.includes('const BOOK_BODY_MS = 120000;')) ok('the time for an answer is two minutes', false);
  mf = start(code.replace('const BOOK_BODY_MS = 120000;', 'const BOOK_BODY_MS = 2000;')); base = String(await mf.ready).replace(/\/$/, '');
  for (const p of ['drip', 'dripsaid']) { r = await link('books.example.org/' + p + '.txt'); ok('a source that drips for ever is cut off (' + p + ')', r.ms > 1500 && r.ms < 6000 && r.body.length < 100, [r.ms, r.body.length]); }
  await mf.dispose(); source.closeAllConnections(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
});
