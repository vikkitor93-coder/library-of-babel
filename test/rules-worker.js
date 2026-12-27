// The rule board, the store's side, against the real worker.js with a KV in memory: who may write it, what is taken, what it costs, what the page is told.
//     WORKER=<servers/share/worker.js> node test/rules-worker.js
const fs = require('fs'), WORKER = process.env.WORKER || require('./places.js').worker, memory = require('./door-kv.js');
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (!p && i !== undefined ? ' (' + JSON.stringify(i) + ')' : '')); };
if (!fs.existsSync(WORKER) || !fs.readFileSync(WORKER, 'utf8').includes('"/owner/board"')) { console.log('SKIP the store code here does not have the rule board yet (set WORKER=<path to worker.js>)'); process.exit(0); }
const KEY = 'made-up-key-0123456789', WEB = 'https://vikkitor93-coder.github.io', AT = 'https://store.test';
(async () => {
  const load = async () => (await import('data:text/javascript;base64,' + Buffer.from(require('./worker-src.js').source(WORKER) + '\n// ' + Math.random()).toString('base64'))).default;
  let worker = await load(), n = 0; const kv = memory(), env = { OWNER_KEY: KEY, SHARES: kv };
  const ask = async (p, body, h = {}) => { const r = await worker.fetch(new Request(AT + p, { method: body === undefined ? 'GET' : 'POST', headers: Object.assign({ Origin: WEB, 'CF-Connecting-IP': '10.3.0.' + (n++ % 250) }, h), body: body === undefined ? undefined : JSON.stringify(body) }), env); const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch (e) { } return { status: r.status, j, text, head: r.headers }; };
  const owner = (p, body) => ask('/owner/' + p, body, { Authorization: 'Bearer ' + KEY }), list = async () => (await ask('/f')).j, fresh = async () => { worker = await load(); };

  let r = await owner('board'); ok('nothing written: blank, with the limits', r.status === 200 && r.j.h === '' && r.j.l.length === 0 && r.j.at === 0 && r.j.limits.lines === 10, r.j);
  ok('and the public answer says nothing of a board', !('rule' in await list()));
  for (const [name, h] of [['no key', {}], ['a wrong key', { Authorization: 'Bearer not-the-right-key-000' }]]) { r = await ask('/owner/board', { h: 'Mine', l: [] }, h); ok('with ' + name + ' nothing is written', r.status === 401 && kv.writes === 0, r.status); }
  r = await ask('/q', { t: '1'.repeat(13) + '.' + 'a'.repeat(64), p: 'board', b: { h: 'Mine', l: [] } }); ok('nor with a made-up token at the desk\'s door', r.status === 404 && kv.writes === 0, r.status);
  await ask('/f', { rule: { h: 'Mine', l: [] }, h: 'Mine', kind: 'link', title: 'x', url: 'https://example.com/' }); ok('nor by sending in a book', !('rule' in await list()));

  let was = kv.writes; r = await owner('board', { h: 'House rules', l: ['1. Wipe your feet', '', '2. Shut the door'] });
  ok('the owner puts it up, one write', r.status === 200 && kv.writes === was + 1 && r.j.h === 'House rules' && r.j.l.length === 2 && Math.abs(r.j.at - Date.now()) < 5000, r.j);
  ok('everybody is told heading and lines, and nothing else', JSON.stringify((await list()).rule) === '{"h":"House rules","l":["1. Wipe your feet","2. Shut the door"]}', (await list()).rule);
  was = kv.writes; r = await owner('board', { h: 'House rules', l: ['1. Wipe your feet', '2. Shut the door'] }); ok('the same again costs no write', r.status === 200 && kv.writes === was);
  await fresh(); ok('another running copy tells the same', (await list()).rule.l[1] === '2. Shut the door');
  r = await ask('/f'); ok('kept a minute on the way', /max-age=60/.test(r.head.get('cache-control')), r.head.get('cache-control'));

  const l = ['Þögn og ró, æ ö ð', 'Тишина', '静かに', '<b>plain</b> & "marks" ${x}']; r = await owner('board', { h: 'Það er bók', l }); ok('letters outside ASCII and marks stay as they are', JSON.stringify((await list()).rule) === JSON.stringify({ h: 'Það er bók', l }), r.j);
  r = await owner('board', { h: 'A\u202eB\u0000C', l: ['x\ny', 'e\u0301'] }); ok('signs that cannot be seen are taken out', JSON.stringify([r.j.h, r.j.l]) === '["ABC",["x y","\u00e9"]]', r.j);
  const last = JSON.stringify((await list()).rule); was = kv.writes;
  for (const [name, b] of [['a heading too long', { h: 'x'.repeat(31), l: [] }], ['a line too long', { h: '', l: ['x'.repeat(41)] }], ['too many lines', { h: '', l: Array(11).fill('x') }], ['no text', { h: 1, l: [] }], ['no list', { h: '', l: 'x' }], ['a line that is no text', { h: '', l: [{}] }], ['nothing', null], ['far too much', { h: '', l: ['x'.repeat(9000)] }]]) { r = await owner('board', b); ok('refused: ' + name, r.status === 400, r.status); }
  ok('and nothing changed', kv.writes === was && JSON.stringify((await list()).rule) === last);
  ok('the longest that is allowed', (await owner('board', { h: '\u{1F4DA}'.repeat(30), l: Array(10).fill('\u6f22'.repeat(40)) })).status === 200);

  await owner('board', { h: 'Stays', l: [] }); await owner('fswitch', { kind: 'link', on: false }); await owner('nact', { action: 'block', name: 'made-up-name' }); await ask('/f', { kind: 'source', src: 'gutenberg', id: '1342', title: 'A book' });
  await fresh(); ok('the desk\'s other switches and a visitor\'s book leave it alone', (await list()).rule.h === 'Stays' && (await list()).once.link === false);
  r = await owner('board', { h: '', l: [] }); await fresh(); ok('made blank: nothing is told any more, the desk knows since when', !('rule' in await list()) && (await owner('board')).j.at === r.j.at && r.j.at > 0);
  r = await ask('/q', { w: KEY }); const door = await ask('/q', { t: r.j.t, p: 'board', b: { h: 'By the desk', l: ['a line'] } }); ok('by the desk\'s door', door.status === 200 && (await list()).rule.h === 'By the desk', door.j);
  console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
