// PC: a click in the lobby never moves or takes one anywhere. From far nothing happens; from close the item is used.
//   HTML=<abs>/build/index.html tools/locked.sh node test/lobbyclick.js
const { chromium } = require('./node_modules/playwright'), fs = require('fs'), path = require('path'); const HTML = process.env.HTML || path.join(__dirname, '../build/index.html'), NM = path.join(__dirname, 'node_modules');
let fails = 0; const ok = (n, c, i) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + n + (i != null ? '  (' + (typeof i === 'string' ? i : JSON.stringify(i)) + ')' : '')); };
const route = r => { const u = r.request().url(); if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML, 'utf8'), contentType: 'text/html' }); if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' }); if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' }); if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const W = 1280, H = 800, p = await (await b.newContext({ viewport: { width: W, height: H }, timezoneId: 'UTC' })).newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route('**/*', route); await p.addInitScript(() => { window.__forcePR = 0.5; localStorage.setItem('babel.look2.quality', '"Low"'); localStorage.setItem('babel.look2.lobbyHint', '1'); });
  const E = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms), until = (f, ms) => p.waitForFunction(f, null, { timeout: ms || 60000 }).then(() => true, () => false);
  await p.goto('http://app.test/'); await until(() => window.FP && FP.ready); await E(() => document.getElementById('fpLobby').click()); await until(() => BabelLobby.on); await until(() => BabelStart.done, 200000); await wait(800);
  // stand d metres before the first thing of a kind, looking at it
  const before = (what, f, d) => E(([what, f, d]) => { const L = BabelLobby.LOB, r = L.B.picks.find(q => q.what === what && !q.off && new Function('p', 'L', 'return ' + f)(q, L)); if (!r) return false; const x = r.x + r.s * d, z = r.z + r.c * d; L.glide = null; Object.assign(L.me, { x, z, y: 0, yaw: Math.atan2(x - r.x, z - r.z), pitch: Math.atan2(r.y - L.eye, d) }); return true; }, [what, f || 'true', d]).then(async v => { await wait(300); return v; });
  const state = () => E(() => { const m = BabelLobby.LOB.me, s = BabelTests.st; return { on: BabelLobby.on && !BabelLobby.LOB.leaving, at: [m.x, m.z].map(v => +v.toFixed(2)).join(), lib: [s.x, s.z].join(), open: [...document.querySelectorAll('.sheet:not(.hidden), #reader:not(.hidden)')].map(e => e.id).join(), aim: (BabelLobby.LOB.aim || {}).p ? BabelLobby.LOB.aim.p.what : '', d: (BabelLobby.LOB.aim || {}).d, label: document.getElementById('aim').innerText }; });
  const click = async () => { await p.mouse.down(); await p.mouse.up(); await wait(700); };
  const look = async () => { await p.mouse.move(W / 2, H / 2); if (!await E(() => document.getElementById('cross').classList.contains('on'))) await click(); };
  const shut = async () => { await E(() => { while (document.querySelector('.sheet:not(.hidden)')) { const x = [...document.querySelectorAll('.sheet:not(.hidden)')].pop(); (x.querySelector('[data-close]') || {}).click(); } }); await wait(200); };
  const KINDS = [['book', 'p.slot && L.put.get(p.slot.no) && L.put.get(p.slot.no).item', 4, 1.2], ['door', "p.key === 'start'", 6, 1.5], ['door', "p.key === 'random'", 6, 1.5], ['door', "p.key === 'marks'", 6, 1.5], ['edge', 'true', 5.5, 2.6], ['desk', "p.key === 'find'", 4.5, 1.2], ['easel', 'true', 4.5, 1.5], ['picture', 'true', 5.5, 2], ['case', 'true', 5, null], ['table', 'true', 4.5, null]];
  for (const [what, f, far, near] of KINDS) {
    const n = what + (/key/.test(f) ? ' ' + f.split("'")[1] : '');
    // a free mouse: the click only begins looking
    if (await E(() => document.getElementById('cross').classList.contains('on'))) await p.keyboard.press('Escape'); if (!await before(what, f, far)) { ok(n + ': there is one', false); continue; } await p.mouse.move(W / 2, H / 2); let a = await state(); await click(); let z = await state(); ok(n + ': first click from far only takes the mouse', z.on && z.at === a.at && !z.open && await E(() => document.getElementById('cross').classList.contains('on')), [a.at, z.at, z.aim, z.open]);
    await before(what, f, far); a = await state(); await click(); z = await state(); ok(n + ': a click from far leaves one there', z.on && z.at === a.at && !z.open, [a.at, z.at, z.aim, z.d && +z.d.toFixed(1), z.open]);
    if (z.aim === what && near != null) { await p.keyboard.press('e'); await p.keyboard.press('1'); await wait(600); z = await state(); ok(n + ': nor do E and 1', z.on && z.at === a.at && !z.open, [z.at, z.open]); ok(n + ': and it says to walk up', /walk up/i.test(z.label), z.label.replace(/\n/g, ' | ')); }
  }
  // close by, a click uses it
  for (const [what, f, , near] of KINDS.filter(k => k[3] != null && !/door/.test(k[0]))) {
    await shut(); await look(); await before(what, f, near); const a = await state(); if (what === 'edge') { await click(); ok('edge: a click from close leads into the library', await until(() => !BabelLobby.on, 60000), a.aim); await E(() => BabelLobby.go()); await until(() => BabelLobby.on); await wait(600); continue; }
    await click(); const z = await state(); ok(what + ': a click from close uses it, standing still', z.at === a.at && !!(z.open || await E(() => !!document.querySelector('#paint:not(.hidden)'))), [a.aim, a.d && +a.d.toFixed(1), z.open]);
    if (await E(() => !!document.querySelector('#paint:not(.hidden)'))) { await p.goto('http://app.test/'); await until(() => window.FP && FP.ready); await E(() => document.getElementById('fpLobby').click()); await until(() => BabelLobby.on); await until(() => BabelStart.done, 200000); await wait(600); }
  }
  await shut(); await look(); await before('door', "p.key === 'random'", 1.5); await click(); ok('door: a click from close goes through', await until(() => !BabelLobby.on, 60000));
  ok('no errors', !errs.length, errs.join(' | ')); await b.close(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
