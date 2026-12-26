// The store in Cloudflare's own runtime (miniflare 4, here; nothing goes to Cloudflare): what a visitor who goes away in the middle does to those behind him,
// two at once, and that the whole of it starts with and without the counter.
//     WORKER=<servers/share/worker.js> [MINIFLARE_DIR=<folder holding miniflare 4>] node test/line-runtime.js
const { createRequire } = require('module'), fs = require('fs'), path = require('path'), http = require('http');
const WORKER = process.env.WORKER || require('./places.js').worker, WEB = 'https://vikkitor93-coder.github.io', KEY = 'made-up-key-0123456789';
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (!p && i !== undefined ? ' (' + JSON.stringify(i).slice(0, 400) + ')' : '')); };
if (!fs.readFileSync(WORKER, 'utf8').includes('"/g/take/"')) { console.log('SKIP: this worker.js has no lines yet (' + WORKER + ')'); process.exit(0); }
const { Miniflare } = createRequire(path.join(process.env.MINIFLARE_DIR || require('./places.js').miniflare, 'x.js'))('miniflare');
// Round the real worker: a store that is slow to write when it is told to (GET /__slow?ms=).
const ROUND = `import worker from "./worker.js"; export * from "./worker.js"; let slow = 0;
export default { async fetch(request, env, ctx) { const u = new URL(request.url); if (u.pathname === "/__slow") { slow = +u.searchParams.get("ms"); return new Response("ok"); }
  const kv = env.SHARES, put = async (...a) => { if (slow) { const ms = slow; await fetch("https://wait.example/" + ms); } return kv.put(...a); };
  const run = (async () => worker.fetch(request, { ...env, SHARES: { get: (...a) => kv.get(...a), getWithMetadata: (...a) => kv.getWithMetadata(...a), put, delete: (...a) => kv.delete(...a), list: (...a) => kv.list(...a) } }, ctx))();
  // One who leaves: his call is over while the store's side still writes, so the platform drops what he had running, as it does when a line breaks off.
  if (request.headers.get("X-Leaves")) { run.catch(() => {}); await fetch("https://wait.example/300"); return new Response("left"); }
  return run; } };`;
const waiter = http.createServer((q, s) => setTimeout(() => s.end('ok'), +q.url.slice(1) || 0));
waiter.listen(0, '127.0.0.1', async () => {
  const config = require(path.join(__dirname, 'wrangler-config.js'))(path.join(path.dirname(WORKER), 'wrangler.jsonc'));
  const start = counter => new Miniflare({ modules: [{ type: 'ESModule', path: 'round.js', contents: ROUND }, ...require('./worker-src.js').modules(WORKER)], compatibilityDate: '2026-01-01', kvNamespaces: ['SHARES'], bindings: { OWNER_KEY: KEY },
    ...(counter ? { durableObjects: { VISITS: { className: 'VisitCounter', useSQLite: true } } } : {}), outboundService: { external: { address: '127.0.0.1:' + waiter.address().port, http: { style: 'host' } } } });
  let mf = start(true), base = String(await mf.ready).replace(/\/$/, ''), n = 1;
  const go = async (p, body, o = {}) => { let r; try { r = await fetch(base + p, { method: body === undefined ? 'GET' : 'POST', body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(25000), headers: Object.assign({ Origin: WEB, 'CF-Connecting-IP': '10.0.0.' + n++ }, o.leaves ? { 'X-Leaves': '1' } : {}) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) { } return { status: r.status, j, t }; } catch (e) { return { status: 0, j: null, t: 'no answer: ' + e.name }; } };
  const secret = i => i.toString(16).padStart(32, '0'), pic = (code, more) => Object.assign({ code, title: 'A picture', across: 1, down: 1, width: 8, height: 8, preview: Buffer.alloc(32, 7).toString('base64') }, more), wall = async () => (await go('/g')).j;
  let r = await go('/g', pic('PQCTAAAA', { key: secret(1) })); ok('a picture hangs', r.j && r.j.status === 'shown' && r.j.mine === true, r); const id = r.j.id;
  // one goes away while his change is being written; the next must not wait for ever
  await go('/__slow?ms=700');
  for (let i = 0; i < 3; i++) await go('/g', pic('PQCTBBB' + 'ABC'[i], { key: secret(2) }), { leaves: true });
  await go('/f', { kind: 'link', title: 'L', url: 'https://example.com/a' }, { leaves: true });
  const t0 = Date.now(); const [a, b] = await Promise.all([go('/g', pic('PQCTCCCC', { key: secret(3) })), go('/f', { kind: 'link', title: 'M', url: 'https://example.com/b' })]);
  ok('after four who went away in the middle, the next are served (' + (Date.now() - t0) + ' ms)', a.j && a.j.status === 'shown' && b.j && b.j.status === 'shown' && Date.now() - t0 < 15000, [a, b]);
  await go('/__slow?ms=0'); await new Promise(done => setTimeout(done, 200)); r = await wall(); ok('and what they had begun was finished', r.total === 5, r.total);
  r = await Promise.all([go('/g', pic('PQCTDDDD', { key: secret(1), replace: id })), go('/g', pic('PQCTEEEE', { key: secret(1), replace: id }))]); ok('two new versions at once: one', r.filter(x => x.status === 200).length === 1 && (await wall()).total === 5, r.map(x => x.j));
  const won = r.find(x => x.status === 200).j.id; r = await go('/g/take/' + won, { key: secret(1) }); ok('and it can be taken down', r.status === 200 && (await wall()).total === 4, r);
  r = await go('/n', { name: 'my-novel', code: 'x', secret: secret(1) }); ok('names are there', r.status === 400 && r.j.field === 'code', r); r = await go('/n/my-novel'); ok('and can be asked for', r.j && r.j.free === true, r);
  r = await go('/v', { k: 1, n: 1, a: 0, dev: 0, ver: '' }); ok('a visit is counted', r.status === 204, r);
  await mf.dispose();
  // the settings it is deployed with
  // (a server whose counter is not switched on yet names none in its settings: then neither half may be there)
  if (config.durable_objects || config.migrations)
  ok('the settings: a class of its own with SQLite, and it is in the code', config.durable_objects.bindings[0].class_name === 'VisitCounter' && config.migrations[0].new_sqlite_classes[0] === 'VisitCounter' && /export \{ VisitCounter \}/.test(fs.readFileSync(WORKER, 'utf8')), config);
  else console.log('SKIP the settings of the counter: these settings switch none on');
  ok('the settings: no logs and no traces are kept', config.observability.enabled === false && config.observability.logs.enabled === false && config.observability.logs.invocation_logs === false && config.observability.traces.enabled === false, config.observability);
  // the counter cannot be set up: everything else goes on
  mf = start(false); base = String(await mf.ready).replace(/\/$/, ''); await go('/__slow?ms=0');
  r = [await go('/v', { k: 1, n: 1, a: 0, dev: 0 }), await go('/g', pic('PQCTAAAA', { key: secret(1) })), await go('/f'), await go('/n/my-novel')]; ok('without the counter the rest goes on', r[0].status === 204 && r[1].j.status === 'shown' && r[2].status === 200 && r[3].j.free === true, r);
  await mf.dispose(); waiter.close(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
});
