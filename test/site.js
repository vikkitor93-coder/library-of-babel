// The two hosted pages (build.py --site): the public one has no dev code and teleports for anyone; the owner's one edits, deletes and
// saves to GitHub; what was saved shows on the public one. GitHub is a stand-in here (same addresses, its own small git).
// Page requests are answered in the test; everything else the browser tries meets a dead proxy.
//   tools/locked.sh node test/site.js        (SHOTS=1 also writes test/shots/site-*.png)
require('./menukit');
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), crypto = require('crypto'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'build', 'site-test'), SHOTS = !!process.env.SHOTS;
cp.execFileSync('python3', [path.join(ROOT, 'build.py'), '--site', OUT, '--store', ''], { stdio: 'inherit' });
const SITE = 'https://tester.github.io/library-of-Babel/', GOOD = 'github_pat_GOODtoken0123456789', READ = 'github_pat_READonly0123456789';

// ---------- GitHub, as far as the two pages use it ----------
const gh = { priv: false, empty: false, blobs: new Map(), trees: new Map(), commits: new Map(), head: null, calls: [], bad: [], race: null, rawDown: false, apiDown: false, n: 0 };
const sha = s => crypto.createHash('sha1').update(s + '|' + (gh.n++)).digest('hex');
const put = (map, v) => { const h = sha(JSON.stringify(v)); map.set(h, v); return h; };
const filesAt = c => c ? gh.trees.get(gh.commits.get(c).tree) : {};
const readFile = (c, name) => { const f = filesAt(c)[name]; return f == null ? null : gh.blobs.get(f); };
function serverSave(changes) { // somebody else (another device) saves: a commit on the data branch
  const t = Object.assign({}, filesAt(gh.head)); for (const k in changes) t[k] = put(gh.blobs, JSON.stringify(changes[k]));
  gh.head = put(gh.commits, { tree: put(gh.trees, t), parents: gh.head ? [gh.head] : [], message: 'another device' });
}
const CORS = { 'access-control-allow-origin': '*' };
const reply = (r, status, body, type) => r.fulfill({ status, headers: Object.assign({ 'content-type': type || 'application/json' }, CORS), body: typeof body === 'string' ? body : JSON.stringify(body) });
const allowed = ['accept', 'authorization', 'content-type'], browserOwn = /^(sec-|user-agent$|referer$|origin$|cache-control$|pragma$|accept-encoding$|accept-language$|content-length$|connection$|host$|if-none-match$|if-modified-since$|priority$|dnt$)/;
function api(r) {
  const q = r.request(), u = new URL(q.url()), m = q.method(), H = q.headers(), body = q.postData() ? JSON.parse(q.postData()) : null;
  if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: Object.assign({ 'access-control-allow-headers': 'Authorization, Content-Type', 'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE' }, CORS) });
  for (const h in H) if (!allowed.includes(h) && !browserOwn.test(h)) gh.bad.push('api header ' + h);
  if (gh.apiDown) return r.abort();
  const tok = (H.authorization || '').replace(/^Bearer /, ''); gh.calls.push(m + ' ' + u.pathname.replace('/repos/tester/library-of-Babel', '') + (tok ? ' [token]' : ''));
  if (tok && tok !== GOOD && tok !== READ) return reply(r, 401, { message: 'Bad credentials' });
  if (!u.pathname.startsWith('/repos/tester/library-of-Babel')) return reply(r, 404, { message: 'Not Found' });
  const p = u.pathname.slice('/repos/tester/library-of-Babel'.length);
  if (gh.priv && !tok) return reply(r, 404, { message: 'Not Found' });   // a private repository does not admit to being there
  if (m !== 'GET' && tok !== GOOD) return reply(r, tok ? 403 : 401, { message: 'Resource not accessible by personal access token' });
  if (m === 'GET') {
    if (p === '') return reply(r, 200, { private: gh.priv, default_branch: 'main' });
    if (gh.empty && p.startsWith('/git/')) return reply(r, 409, { message: 'Git Repository is empty.' });
    if (p === '/git/ref/heads/data') return gh.head ? reply(r, 200, { ref: 'refs/heads/data', object: { sha: gh.head, type: 'commit' } }) : reply(r, 404, { message: 'Not Found' });
    let x = /^\/git\/commits\/(\w+)$/.exec(p); if (x) { const c = gh.commits.get(x[1]); return c ? reply(r, 200, { sha: x[1], tree: { sha: c.tree }, parents: c.parents }) : reply(r, 404, { message: 'Not Found' }); }
    x = /^\/contents\/([\w.]+)$/.exec(p); if (x) { const ref = u.searchParams.get('ref'), c = ref === 'data' ? gh.head : ref, v = c && gh.commits.has(c) ? readFile(c, x[1]) : null; if (v == null) return reply(r, 404, { message: 'Not Found' }); if (!/raw/.test(H.accept || '')) gh.bad.push('contents without raw'); return reply(r, 200, v, 'application/vnd.github.raw+json'); }
  }
  if (m === 'POST' && p === '/git/blobs') return reply(r, 201, { sha: put(gh.blobs, body.content) });
  if (m === 'POST' && p === '/git/trees') { const t = Object.assign({}, body.base_tree ? gh.trees.get(body.base_tree) : {}); for (const e of body.tree) { if (!gh.blobs.has(e.sha) || e.mode !== '100644' || e.type !== 'blob') return reply(r, 422, { message: 'bad tree' }); t[e.path] = e.sha; } return reply(r, 201, { sha: put(gh.trees, t) }); }
  if (m === 'POST' && p === '/git/commits') return reply(r, 201, { sha: put(gh.commits, { tree: body.tree, parents: body.parents || [], message: body.message }) });
  if (m === 'POST' && p === '/git/refs') { if (gh.head) return reply(r, 422, { message: 'Reference already exists' }); if (body.ref !== 'refs/heads/data') return reply(r, 422, { message: 'bad ref' }); gh.head = body.sha; return reply(r, 201, {}); }
  if (m === 'PATCH' && p === '/git/refs/heads/data') {
    if (gh.race) { const f = gh.race; gh.race = null; f(); }
    if (!body.force && !gh.commits.get(body.sha).parents.includes(gh.head)) return reply(r, 422, { message: 'Update is not a fast forward' });
    gh.head = body.sha; return reply(r, 200, {});
  }
  return reply(r, 404, { message: 'Not Found' });
}
function raw(r) {
  const q = r.request(), H = q.headers(); if (gh.rawDown) return r.abort();
  if (q.method() !== 'GET') return r.fulfill({ status: 403 });   // the real one refuses the CORS question, so no headers of our own
  for (const h in H) if (!browserOwn.test(h) && h !== 'accept') gh.bad.push('raw header ' + h);
  const x = /^\/tester\/library-of-Babel\/data\/([\w.]+)$/.exec(new URL(q.url()).pathname), v = x && gh.head && !gh.priv ? readFile(gh.head, x[1]) : null;
  return v == null ? reply(r, 404, '404: Not Found', 'text/plain') : reply(r, 200, v, 'text/plain');
}
const outside = [];
function route(r) {
  const u = r.request().url();
  if (u.startsWith(SITE)) { let f = new URL(u).pathname.slice('/library-of-Babel/'.length); if (!f || f.endsWith('/')) f += 'index.html'; const p = path.join(OUT, f); return fs.existsSync(p) ? r.fulfill({ body: fs.readFileSync(p), contentType: f.endsWith('.js') ? 'text/javascript' : 'text/html' }) : r.fulfill({ status: 404, body: '' }); }
  if (u.startsWith('https://api.github.com/')) return api(r);
  if (u.startsWith('https://raw.githubusercontent.com/')) return raw(r);
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue();
  outside.push(u); return r.abort();
}

(async () => {
  let fails = 0; const t0 = Date.now(), ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + (typeof i === 'string' ? i : JSON.stringify(i)) + ')' : '')); };
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', proxy: { server: 'http://127.0.0.1:9' }, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const logs = [], errors = [];
  const context = async () => { const c = await browser.newContext({ viewport: { width: 360, height: 644 }, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: true, hasTouch: true, timezoneId: 'UTC' });
    await c.route('**/*', route); await c.addInitScript(pr => { window.__noLobby = true; window.__forcePR = pr; window.__noRender = true; }, SHOTS ? 1 : 0.5); return c; };
  const owner = await context();   // one phone: both pages share what the browser keeps for tester.github.io
  const open = async (ctx, where) => { const p = await ctx.newPage();
    p.on('console', m => { logs.push(m.text()); if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(where + ': ' + m.text().slice(0, 300)); }); p.on('pageerror', e => errors.push(where + ': pageerror ' + e.message + ' ' + String(e.stack).split('\n')[1]));
    await p.goto(SITE + where); await p.waitForFunction(() => window.FP && FP.ready, null, { timeout: 120000 }); return p; };
  const W = (p, ms) => p.waitForTimeout(ms), tap = async (p, s) => { await p.locator(s).first().tap({ timeout: 15000 }); await W(p, 120); };
  const text = (p, s) => p.evaluate(s => { const e = document.querySelector(s); return e && !e.closest('.hidden') ? e.textContent : ''; }, s);
  const walkIn = async p => { if (await p.evaluate(() => FP.on)) await tap(p, '#fpIn'); await p.waitForFunction(() => !FP.on); await W(p, 300); };
  const shot = async (p, n) => { if (!SHOTS) return; await p.evaluate(() => { window.__noRender = false; }); await W(p, 2500); await p.screenshot({ path: path.join(__dirname, 'shots', 'site-' + n + '.png') }); await p.evaluate(() => { window.__noRender = true; }); };
  const place = async (p, name) => { await tap(p, '#bMenu'); await tap(p, `#mnRooms .places button:text-is("${name}")`); await W(p, 700);
    await p.bringToFront(); await p.evaluate(() => { window.__noRender = false; }); await W(p, 1500); await p.evaluate(() => { window.__noRender = true; }); };   // one picture: the dot finds nothing in a room that was never drawn
  const aim = p => text(p, '#aim');
  const waitText = (p, s, re, ms) => p.waitForFunction(([s, re]) => new RegExp(re).test((document.querySelector(s) || {}).textContent || ''), [s, re.source], { timeout: ms || 15000 }).then(() => true, () => false);
  fs.mkdirSync(path.join(__dirname, 'shots'), { recursive: true });

  // ---------- the public page ----------
  let pub = await open(owner, '');
  ok('public page: the licences are linked in the menu and travel inside the page', await pub.evaluate(async () => { const a = document.querySelector('#mnAbout a[href="licences.txt"]'), t = a ? await (await fetch(a.href)).text() : '', c = [...document.childNodes].filter(n => n.nodeType === 8).map(n => n.data).join();
    return [t, c].every(x => /three\.js authors/.test(x) && /Oswald Project Authors/.test(x) && /Cinzel Project Authors/.test(x) && /XanhMono Project Authors/.test(x) && /Caveat Project Authors/.test(x) && /SIL OPEN FONT LICENSE/.test(x)); }));
  let r = await pub.evaluate(() => ({ kind: BabelStore.kind, dev: ['#dev', '#devbtn', '#devhud', '#bEdit', '#bDevT', '#rWhy', '#edTop', '#edPanel', '#pubBar', '#pubSheet', '#roomTools', '#noteSheet', '#markLayer'].filter(s => document.querySelector(s)), hooks: ['BabelTests', 'BabelFront', 'BabelBooks', 'BabelWorld', 'NPCDev'].filter(k => k in window), three: [...document.scripts].map(s => s.getAttribute('src')).filter(Boolean) }));
  ok('public page: it is the public kind, with no dev parts in it at all', r.kind === 'site' && !r.dev.length && !r.hooks.length, r);
  ok('public page: three.js and the parts of the game come from the site itself', r.three.length === 3 && r.three.every(s => /^(vendor\/three|a\/(game|art))\.[0-9a-f]{10}\.js$/.test(s)), r.three);
  await walkIn(pub); await tap(pub, '#bMenu'); for (let i = 0; i < 7; i++) await pub.evaluate(() => document.getElementById('menuTitle').click()); await tap(pub, '#menu [data-close]');
  await pub.goto(SITE + '?dev=1'); await pub.waitForFunction(() => window.FP && FP.ready, null, { timeout: 120000 }); await walkIn(pub);
  ok('public page: neither ?dev=1 nor tapping the title gives dev tools', await pub.evaluate(() => !document.querySelector('#devbtn, #dev, #roomTools')));
  await place(pub, 'Food kiosk'); const kiosk = await aim(pub); ok('teleport to a place in the rest area: the food kiosk is under the dot', /kiosk|food/i.test(kiosk), kiosk); await shot(pub, 'public-kiosk');
  for (const name of ['Bedroom', 'Bathroom', 'Stairs', 'Railing']) { await place(pub, name); ok('teleport: ' + name, await text(pub, '#toast') === name + '.'); }
  await tap(pub, '#bMenu'); await tap(pub, '#qtMenu [data-q="top|low"]'); ok('quick teleport to a corner of the library', await waitText(pub, '#toast', /top floor, its lowest segment/, 30000));
  await tap(pub, '#bMap'); await tap(pub, '#mGoTo'); await pub.fill('#gFloor', '5'); await pub.fill('#gSeg', '-7'); await tap(pub, '#gGo'); await W(pub, 1500);
  ok('teleport by typed numbers', await pub.evaluate(() => /Floor\D*5\b/.test(document.getElementById('wLine').textContent.replace('Floor', 'Floor ')) || document.querySelector('#wLine .num-btn').textContent === '5'), await text(pub, '#wLine'));
  await tap(pub, '#bMap'); await W(pub, 600); const box = await pub.locator('#mapC').boundingBox(); await pub.touchscreen.tap(box.x + box.width * 0.6, box.y + box.height * 0.4); await W(pub, 600); await tap(pub, '#mGoHere');
  ok('teleport from a tap on the map', await pub.waitForFunction(() => !document.querySelector('.sheet:not(.hidden)'), null, { timeout: 30000 }).then(() => true, () => false));
  r = await pub.evaluate(async () => ({ l: await BabelStore.get('layout'), b: await BabelStore.get('books') })); ok('nothing saved yet: the standard room and no books', r.l === null && r.b === null, r);

  // ---------- the owner's page ----------
  let dev = await open(owner, 'dev/');
  r = await dev.evaluate(() => ({ kind: BabelStore.kind, btn: !document.getElementById('devbtn').classList.contains('hidden'), repo: BabelStore.draft.repo(), bar: !document.getElementById('pubBar').classList.contains('hidden') }));
  ok('dev page: dev tools are on, the repository is read off the address, nothing to save yet', r.kind === 'dev' && r.btn && r.repo === 'tester/library-of-Babel' && !r.bar, r);
  await walkIn(dev); await place(dev, 'Food kiosk');
  r = await dev.waitForSelector('#rtObj:not(.hidden)', { timeout: 15000 }).then(async () => ({ name: await text(dev, '#rtName') }), () => null);
  ok('dev page: what the dot is on has Edit and Delete buttons', r && /dispenser/i.test(r.name), r); await shot(dev, 'dev-room-tools');
  await tap(dev, '#rtDel'); await W(dev, 800);
  ok('Delete takes it out of the room', await dev.evaluate(() => !BabelTests.TPL.objects.some(o => o.id === 'kiosk')));
  await tap(dev, '#rtUndo'); await W(dev, 800); ok('Undo delete puts it back', await dev.evaluate(() => BabelTests.TPL.objects.some(o => o.id === 'kiosk')));
  await dev.waitForFunction(() => document.getElementById('rtObj') && !document.getElementById('rtObj').classList.contains('hidden'), null, { timeout: 15000 }); await tap(dev, '#rtDel'); await W(dev, 800);
  ok('after a change the Save to site button shows', await dev.waitForSelector('#pubBar:not(.hidden)', { timeout: 8000 }).then(() => true, () => false));
  await pub.reload(); await pub.waitForFunction(() => window.FP && FP.ready, null, { timeout: 120000 }); await walkIn(pub); await place(pub, 'Food kiosk');
  ok('before saving, the public page on the same phone still has the old room', /kiosk|food/i.test(await aim(pub)), await aim(pub));

  // ---------- saving ----------
  const barShown = () => dev.evaluate(() => getComputedStyle(document.getElementById('pubBar')).display !== 'none');
  await tap(dev, '#bMenu'); const overMenu = await barShown(); await tap(dev, '#menu [data-close]'); ok('the floating Save button stands aside while a panel is open', !overMenu && await barShown());
  await tap(dev, '#pubBar'); const msg = async (tok, re) => { await dev.fill('#pubTok', tok); await tap(dev, '#pubGo'); const hit = await waitText(dev, '#pubMsg', re, 20000); return hit ? true : await text(dev, '#pubMsg'); };
  await shot(dev, 'dev-save-sheet');
  r = await msg('ghp_classicTokenABC', /another kind of token/); ok('a classic token is refused without being sent anywhere', r === true && !gh.calls.some(c => c.includes('[token]')), r);
  r = await msg('github_pat_wrong', /does not accept this token/); ok('a wrong token: said in plain words', r === true, r);
  r = await msg(READ, /Contents: Read and write/); ok('a token that may only read: told which permission it needs', r === true, r);
  gh.empty = true; r = await msg(GOOD, /still empty/); ok('an empty repository: told to put the site files in first', r === true, r); gh.empty = false;
  ok('a failed save keeps the change', await dev.evaluate(async () => (await BabelStore.changed()).join()) === 'layout' && !gh.head);
  r = await msg(GOOD, /Saved the room layout/); ok('save: the data branch is made, with the layout on it', r === true && gh.head && gh.commits.get(gh.head).parents.length === 0, r);
  let lay = JSON.parse(readFile(gh.head, 'layout.json') || 'null'); ok('what is saved is only the difference: the kiosk is listed as deleted', lay && lay.del.includes('kiosk') && !lay.add.length && JSON.stringify(lay).length < 600, lay);
  r = await dev.evaluate(t => ({ local: JSON.stringify(Object.entries(localStorage)).includes(t), session: sessionStorage.getItem('babel.dev.token') === t, field: document.getElementById('pubTok').value, bar: document.getElementById('pubBar').classList.contains('hidden'), err: localStorage.getItem('babel.look2.err') || '' }), GOOD);
  ok('the token stays only for this tab unless he ticks the box, and leaves the field', !r.local && r.session && r.field === '' && r.bar && !r.err.includes(GOOD), r);
  await dev.evaluate(() => document.getElementById('pubKeep').click()); ok('"Keep the token on this phone" keeps it', await dev.evaluate(t => localStorage.getItem('babel.dev.token') === t && !sessionStorage.getItem('babel.dev.token'), GOOD));
  await tap(dev, '#pubForget'); ok('"Forget the token" removes it', await dev.evaluate(() => !localStorage.getItem('babel.dev.token') && !sessionStorage.getItem('babel.dev.token')));
  await tap(dev, '#pubSheet [data-close]');

  pub = await (async () => { await pub.close(); return open(owner, ''); })(); await walkIn(pub); await place(pub, 'Food kiosk');
  ok('after saving, the public page has the new room (no kiosk)', !/kiosk|food/i.test(await aim(pub)), await aim(pub)); await shot(pub, 'public-after-save');
  const visitor = await context(); let v = await open(visitor, ''); await walkIn(v); await place(v, 'Food kiosk');
  ok('somebody else\'s phone sees it too', !/kiosk|food/i.test(await aim(v)), await aim(v));

  // ---------- the editor: from the world, the nudge buttons, save from its top bar ----------
  await place(dev, 'Stairs'); await place(dev, 'Bathroom'); await dev.waitForSelector('#rtObj:not(.hidden)', { timeout: 15000 });
  const picked = await text(dev, '#rtName'); await tap(dev, '#rtEdit'); await W(dev, 1000);
  r = await dev.evaluate(() => ({ on: BabelTests.ed.on, sel: BabelTests.ed.sel, pos: BabelTests.ed.sel && BabelTests.ed.draft.objects.find(o => o.id === BabelTests.ed.sel).pos.slice(), name: (document.querySelector('#edBody b.t') || {}).textContent }));
  ok('Edit opens the editor on that very thing', r.on && r.sel && r.name === picked, { picked, r }); await shot(dev, 'dev-editor');
  await tap(dev, '#edBody [data-n="up"]'); await tap(dev, '#edBody [data-n="up"]');
  r = await dev.evaluate(p => { const q = BabelTests.ed.draft.objects.find(o => o.id === BabelTests.ed.sel).pos; return { p, q }; }, r.pos);
  ok('Up, Up moves it 20 cm up', Math.abs(r.q[1] - r.p[1] - 0.2) < 1e-6 && r.q[0] === r.p[0] && r.q[2] === r.p[2], r);
  r = await dev.evaluate(() => { const b = id => { const e = document.querySelector(id), q = e.getBoundingClientRect(); return { r: q.right, t: q.top, v: q.width > 0 }; }; return { save: b('#ePub'), apply: b('#eApply'), exit: b('#eExit'), del: b('#eDel'), w: innerWidth }; });
  ok('the editor fits the phone: Save and Apply share the top row, Delete is on the screen', r.save.v && r.apply.v && r.del.v && r.save.r <= r.w + 0.5 && r.save.t === r.exit.t && r.apply.t === r.exit.t, r);
  await tap(dev, '#ePub'); await W(dev, 800);
  r = await msg(GOOD, /Saved the room layout/); lay = JSON.parse(readFile(gh.head, 'layout.json'));
  ok('Save to site from the editor: the moved thing and the deleted kiosk are both on the site', r === true && lay.del.includes('kiosk') && Object.keys(lay.set).length === 1, { r, lay });
  await tap(dev, '#pubSheet [data-close]');

  // ---------- a book added through the game itself, on the dev page, then on everybody's ----------
  const reload = async p => { await p.reload(); await p.waitForFunction(() => window.FP && FP.ready, null, { timeout: 120000 }); await W(p, 800); };
  const titles = p => p.evaluate(() => FP.own.map(b => b.title));
  await tap(dev, '#bMenu'); await tap(dev, '#bFront'); await dev.waitForFunction(() => FP.on);
  await tap(dev, '#fhAdd'); await dev.fill('#ownText', 'A tale of the site.\n\n' + 'One sentence after another. '.repeat(60)); await dev.fill('#ownTitle', 'Site Tale'); await tap(dev, '#ownGo');
  await dev.waitForFunction(() => !document.getElementById('placeSheet').classList.contains('hidden')); await tap(dev, '#plList [data-before]'); await tap(dev, '#plNext'); await tap(dev, '#plSay');
  await dev.fill('#plFloor', '2'); await dev.fill('#plSeg', '1'); await dev.fill('#plShelfNo', '1'); await dev.fill('#plVol', '3'); await tap(dev, '#plPut');
  await dev.waitForFunction(() => FP.own.length === 1, null, { timeout: 60000 }); await W(dev, 1500);
  ok('dev page: a book added in the game waits to be saved', (await dev.evaluate(() => BabelStore.changed())).includes('books'));
  await reload(pub); r = await titles(pub); ok('before saving, the public page on the same phone does not show it', !r.includes('Site Tale'), r);
  await reload(dev); r = await titles(dev); ok('and the dev page still has it after that', r.includes('Site Tale'), r);
  await dev.waitForSelector('#pubBar', { state: 'visible', timeout: 8000 }); await tap(dev, '#pubBar'); r = await msg(GOOD, /Saved your books\./); await tap(dev, '#pubForget'); await tap(dev, '#pubSheet [data-close]');
  ok('Save to site puts the book and its text on the site', r === true && /One sentence after another/.test(readFile(gh.head, 'books.json') || ''), r);
  await reload(dev); r = await dev.evaluate(() => BabelStore.changed()); ok('after saving and opening again there is nothing left to save', !r.length, r);
  const guest = await context(), g = await open(guest, ''); await W(g, 800);
  r = await g.evaluate(() => { FP.page('books'); const b = FP.own.find(x => x.title === 'Site Tale'); return b ? { can: !!FP.can(FP.item(b.id)), shown: document.getElementById('fpRows').textContent.includes('Site Tale'), buttons: [...document.querySelectorAll('[data-do="remove"], [data-do="edit"]')].length, where: b.where } : null; });
  ok('a visitor sees it among the books worth reading, with its place, and cannot change or delete it', r && !r.can && /floor 2, segment 1/.test(r.where), r);
  await dev.evaluate(() => { FP.page('books'); const b = FP.own.find(x => x.title === 'Site Tale'); FP.pick('A', b.id, true); }); await tap(dev, '#fpA [data-do="remove"]'); await tap(dev, '#askYes'); await W(dev, 1500);
  await dev.waitForSelector('#pubBar', { state: 'visible', timeout: 8000 }); await tap(dev, '#pubBar'); r = await msg(GOOD, /Saved your books\./); await tap(dev, '#pubForget'); await tap(dev, '#pubSheet [data-close]');
  await reload(g); const left = await titles(g); ok('Delete and save: it is gone for the visitor too', r === true && !left.includes('Site Tale'), { r, left }); await g.close();
  await tap(dev, '#fpHome'); await dev.waitForFunction(() => FP.view === 'home'); await tap(dev, '#fpIn'); await dev.waitForFunction(() => !FP.on); await W(dev, 300);

  // ---------- books, and two places saving at once ----------
  const lib = (...ids) => ({ v: 1, own: ids.map(([id, title]) => ({ id, title, src: title + '\n\nA few words.' })), finds: [], shelves: [], order: { A: ids.map(x => x[0]) }, gone: [], edits: {} });
  const own = d => d.own.map(x => x.id).sort().join();
  await dev.evaluate(d => BabelStore.set('books', d), lib(['a', 'First'], ['b', 'Second']));
  await tap(dev, '#pubBar'); r = await msg(GOOD, /Saved your books\./); ok('books are saved to the site', r === true && own(JSON.parse(readFile(gh.head, 'books.json'))) === 'a,b', r);
  await v.reload(); await v.waitForFunction(() => window.FP && FP.ready, null, { timeout: 120000 });
  r = await v.evaluate(() => BabelStore.get('books')); ok('a visitor gets them', r && own(r) === 'a,b', r && r.order);
  await v.evaluate(async () => { const d = await BabelStore.get('books'); d.own.push({ id: 'v', title: 'Visitor', src: 'Mine.' }); d.order.A.splice(1, 0, 'v'); await BabelStore.set('books', d); });
  // the owner, on the dev page, puts a book between the two and deletes the second; meanwhile another device adds one of its own
  await dev.evaluate(async () => { const d = await BabelStore.get('books'); d.own = d.own.filter(x => x.id !== 'b'); d.own.push({ id: 'c', title: 'Third', src: 'Three.' }); d.order.A = ['a', 'c']; d.own.find(x => x.id === 'a').title = 'First, edited'; await BabelStore.set('books', d); });
  const other = () => serverSave({ 'books.json': lib(['a', 'First'], ['b', 'Second'], ['z', 'From the computer']) });
  const patches = gh.calls.filter(c => c.startsWith('PATCH')).length; gh.race = other;
  r = await msg(GOOD, /Saved your books\./); let bk = JSON.parse(readFile(gh.head, 'books.json'));
  ok('the site changed while saving: it is taken in and saved again, nothing lost', r === true && gh.calls.filter(c => c.startsWith('PATCH')).length === patches + 2 && own(bk) === 'a,c,z' && bk.order.A.slice().sort().join() === 'a,c,z' && bk.own.find(x => x.id === 'a').title === 'First, edited', { r, order: bk.order, own: bk.own.map(x => x.title) });
  ok('the room layout was left as it was', JSON.parse(readFile(gh.head, 'layout.json')).del.includes('kiosk'));
  await tap(dev, '#pubForget'); await tap(dev, '#pubSheet [data-close]');
  await v.reload(); await v.waitForFunction(() => window.FP && FP.ready, null, { timeout: 120000 });
  r = await v.evaluate(() => BabelStore.get('books')); ok('the visitor keeps their own book and gets the owner\'s changes', r && own(r) === 'a,c,v,z' && r.order.A.includes('v') && !r.order.A.includes('b'), r && r.order);

  // ---------- the repository still private: the public page stays quiet, saving works, the dev page keeps what it saved ----------
  gh.priv = true; const before = errors.length, stranger = await context(), s = await open(stranger, ''); await walkIn(s); await place(s, 'Food kiosk');
  r = await s.evaluate(async () => ({ l: await BabelStore.get('layout'), b: await BabelStore.get('books'), toast: document.getElementById('toast').textContent }));
  ok('private repository: the public page opens with the standard room and no books, and says nothing about it', r.l === null && r.b === null && /kiosk|food/i.test(await aim(s)) && errors.length === before, r);
  await dev.evaluate(async () => { const d = await BabelStore.get('books'); d.own.push({ id: 'p', title: 'Saved while private', src: 'Quiet.' }); d.order.A.push('p'); await BabelStore.set('books', d); });
  await dev.waitForSelector('#pubBar:not(.hidden)', { timeout: 8000 }); await tap(dev, '#pubBar'); r = await msg(GOOD, /private for now/);
  ok('private repository: saving works, and says when visitors will see it', r === true && JSON.parse(readFile(gh.head, 'books.json')).order.A.includes('p'), r);
  await tap(dev, '#pubForget'); await tap(dev, '#pubSheet [data-close]'); await dev.reload(); await dev.waitForFunction(() => window.FP && FP.ready, null, { timeout: 120000 });
  r = await dev.evaluate(async () => ({ l: (await BabelStore.get('layout') || {}).del, b: (((await BabelStore.get('books')) || {}).order || {}).A }));
  ok('private repository, no token any more: the dev page still has what it saved', r.l && r.l.includes('kiosk') && r.b && r.b.includes('p'), r); gh.priv = false; await s.close();

  // ---------- no network, and throwing drafts away ----------
  gh.rawDown = true; await v.reload(); await v.waitForFunction(() => window.FP && FP.ready, null, { timeout: 120000 }); await walkIn(v); await place(v, 'Food kiosk');
  r = await v.evaluate(() => BabelStore.get('books')); ok('GitHub out of reach: the page still opens, with the last room and books it saw', r && r.order.A.includes('z') && !/kiosk|food/i.test(await aim(v)), await aim(v)); gh.rawDown = false;
  await walkIn(dev); await dev.evaluate(d => BabelStore.set('books', d), lib());
  await dev.waitForSelector('#pubBar:not(.hidden)', { timeout: 8000 }); await tap(dev, '#pubBar'); await tap(dev, '#pubDrop'); await tap(dev, '#askYes'); await dev.waitForTimeout(1500); await dev.waitForFunction(() => window.FP && FP.ready, null, { timeout: 120000 });
  r = await dev.evaluate(async () => ({ n: (await BabelStore.get('books')).own.length, ch: await BabelStore.changed() })); ok('"Throw away unsaved changes" goes back to what is on the site', r.n === 4 && !r.ch.length, r);

  ok('only GitHub and the site itself were asked for anything', outside.length === 0, outside.slice(0, 4));
  ok('requests stay within what the two GitHub addresses allow from a web page', gh.bad.length === 0, [...new Set(gh.bad)]);
  ok('the token is in no log line', !logs.some(l => l.includes(GOOD) || l.includes(READ)));
  ok('no page errors', errors.length === 0, errors.slice(0, 6));
  console.log((fails ? fails + ' FAILED' : 'all passed') + ' in ' + Math.round((Date.now() - t0) / 1000) + ' s'); await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
