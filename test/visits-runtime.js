// The visit counter in Cloudflare's own runtime (miniflare 4, here; nothing goes to Cloudflare): the Durable Object with SQLite, as it is deployed.
//     WORKER=<servers/share/worker.js> [MINIFLARE_DIR=<folder holding miniflare 4>] node test/visits-runtime.js
const { createRequire } = require('module'), fs = require('fs'), path = require('path');
const WORKER = process.env.WORKER || require('./places.js').worker, WEB = 'https://vikkitor93-coder.github.io', KEY = 'made-up-key-0123456789';
if (!fs.readFileSync(WORKER, 'utf8').includes('./stats.js')) { console.log('SKIP: this worker.js has no visit counter yet (' + WORKER + ')'); process.exit(0); }
const { Miniflare } = createRequire(path.join(process.env.MINIFLARE_DIR || require('./places.js').miniflare, 'x.js'))('miniflare');
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (!p && i !== undefined ? ' (' + JSON.stringify(i).slice(0, 500) + ')' : '')); };
(async () => {
  const mf = new Miniflare({ modules: require('./worker-src.js').modules(WORKER), compatibilityDate: '2026-01-01', kvNamespaces: ['SHARES'], bindings: { OWNER_KEY: KEY }, durableObjects: { VISITS: { className: 'VisitCounter', useSQLite: true } } });
  const base = String(await mf.ready).replace(/\/$/, '');
  const post = async (p, body) => { const r = await fetch(base + p, { method: 'POST', headers: { Origin: WEB, 'Content-Type': 'text/plain' }, body: JSON.stringify(body) }); const t = await r.text(); return { status: r.status, t }; };
  let r = await post('/v', { k: 1, n: 1, a: 0, dev: 1, ver: '2026-03-09 11h' }); ok('a message is taken', r.status === 204, r);
  for (let i = 0; i < 3; i++) await post('/v', { k: 1, n: 1, a: 0, dev: 0 });
  await post('/v', { k: 1, a: 60, s: 60, p: [60, 0, 0, 0], len: [0, 1], on: 1 });
  const q = JSON.parse((await post('/q', { w: KEY })).t), ask = async b => { const x = await post('/q', { t: q.t, p: 'visits', b }); return { status: x.status, d: JSON.parse(x.t) }; };
  r = await ask({ span: 'week' }); ok('the sums are read through the desk', r.status === 200 && r.d.total.v === 4 && r.d.total.s === 60 && r.d.total.len.join() === '3,1,0,0,0' && r.d.live >= 1, r.d);
  r = await ask({ wipe: true }); const after = await ask({ span: 'all' }); ok('and deleted', r.status === 200 && after.d.total.v === 0 && !after.d.days.length, after.d);
  await mf.dispose(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
