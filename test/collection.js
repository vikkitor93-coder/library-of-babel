// A collection of books for friends and family (src/coll.js, coll-app.js): choose, a file with and without a password, a private link, receive on another empty
// device, update, just look, every failure, nothing private in what is packed, the key never in a request. The store is the stand-in of test/share.js.
//     tools/locked.sh node test/collection.js      SIZE=phone or pc   ONLY=give,link,file,update,bad,dev   PICS=<folder>: pictures coll-*.png
require('./menukit');
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto'), zlib = require('zlib');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'build', 'coll-site'), APPFILE = path.join(ROOT, 'build', 'coll-app.html'), STORE = 'https://store.test';
const SITE = 'https://tester.github.io/library-of-Babel/', DEV = SITE + 'dev/', APP = 'https://app.test/', PICS = process.env.PICS;
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (!p && i !== undefined ? ' (' + (typeof i === 'string' ? i : JSON.stringify(i)).slice(0, 600) + ')' : '')); };
const part = n => !process.env.ONLY || process.env.ONLY.split(',').includes(n);

const store = { kept: new Map(), mode: '' }, seen = [];
async function storeRoute(r) {
  const q = r.request(), p = new URL(q.url()).pathname, m = q.method();
  const say = (status, body, type) => r.fulfill({ status, headers: { 'access-control-allow-origin': '*', 'content-type': type || 'application/json' }, body: Buffer.isBuffer(body) ? body : JSON.stringify(body) });
  if (p.startsWith('/f')) return say(200, { once: {}, list: [] });
  if (store.mode === 'offline') return r.abort();
  if (m === 'POST' && p === '/s') { const b = q.postDataBuffer(); if (b[0] !== 0x42 || b[1] !== 0x4C || b[2] !== 1) return say(400, { error: 'bad_data' }); if (b.length > 1300000) return say(413, { error: 'too_big' }); const abc = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', id = [...crypto.createHash('sha256').update(b).digest().subarray(0, 7)].map(v => abc[v % 31]).join(''); store.kept.set(id, Buffer.from(b)); return say(200, { id }); }
  const b = store.kept.get(p.slice(3)); return b ? say(200, b, 'application/octet-stream') : say(404, { error: 'not_found' });
}
const route = r => {
  const q = r.request(), u = q.url(); seen.push(u + ' ' + JSON.stringify(q.headers()) + ' ' + (q.postDataBuffer() ? q.postDataBuffer().toString('latin1') : ''));
  if (u.startsWith(STORE)) return storeRoute(r);
  if (u.startsWith(APP)) return r.fulfill({ body: fs.readFileSync(APPFILE), contentType: 'text/html' });
  if (u.startsWith(SITE)) { let f = new URL(u).pathname.slice('/library-of-Babel/'.length); if (!f || f.endsWith('/')) f += 'index.html'; const p = path.join(OUT, f); return fs.existsSync(p) ? r.fulfill({ body: fs.readFileSync(p), contentType: f.endsWith('.js') ? 'text/javascript' : 'text/html' }) : r.fulfill({ status: 404, body: '' }); }
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort();
};

// the giver's device: two books to give, one to keep, and things of every private kind
const SECRET = ['SECRETTITLE', 'SECRETTEXT', 'PRIVATELIFE', 'PRIVATENOTE', 'PRIVATEPLAYER', 'glowColor', 'SECRETFIND', 'SECRETMARK', 'SECRETSHELF', 'own1aaa', 'own3ccc', 'ownsecret'];
const GIVER = {
  own: [{ id: 'own1aaa', title: 'A letter home', words: 12, at: 1000 }, { id: 'own3ccc', title: '<img src=x onerror="window.hit=1">', by: 'Somebody', words: 9, at: 2000 }, { id: 'ownsecret', title: 'SECRETTITLE', words: 3, at: 3000 }],
  finds: [{ id: 'find1', name: 'A slip of mine', ref: { w: ['own1aaa', ''], page: 0 }, note: 'Here.' }, { id: 'find2', name: 'SECRETFIND', ref: { w: ['ownsecret', ''], page: 0 }, note: '' }],
  bm: [{ name: 'The first', mv: 2, r: { b: { k: 'n', f: '3', s: '4' }, df: 0, ds: 0 }, side: 0, shelf: 1, vol: 2, page: 3, at: '2001-01-01T00:00:00Z', where: 'Floor 3' }, { name: 'SECRETMARK', mv: 2, r: { b: { k: 'w', id: 'ownsecret', lang: '' }, df: 0, ds: 0 }, side: 0, shelf: 0, vol: 0, page: 0 }],
  lay: { shelves: [{ id: 'ssec', name: 'SECRETSHELF' }], order: { ssec: ['ownsecret'] }, gone: [], edits: {} }, who: 'Anna', life: { name: 'PRIVATELIFE' }, notes: [{ t: '2001-01-01T00:00:00Z', text: 'PRIVATENOTE', where: 'Floor 1' }], tweaks: { glowColor: '#6fd3ff' }, mpMe: { name: 'PRIVATEPLAYER', look: [0, 0, 0, 0] },
  hung: [{ id: 'me1', title: 'A picture', painter: '', across: 1, down: 1, width: 2, height: 2, preview: 'EjQ=', local: true }]
};
// pictures are for people to look at: everyday names there (the runs that search for the secret ones take no pictures)
const OUTSIDE = PICS ? 'Diary drafts' : 'SECRETTITLE';
if (PICS) { GIVER.own[1].title = 'Recipes from home'; GIVER.own[2].title = OUTSIDE; GIVER.finds[1].name = 'A page I liked'; GIVER.bm[1].name = 'Where I stopped'; GIVER.lay.shelves[0].name = 'Drafts'; }
const TEXTS = { own1aaa: 'Dear you,\n\nthis is the letter.', own3ccc: 'A second text.\n\n<b>not marks</b>', ownsecret: 'SECRETTEXT that nobody gets.' };
const seed = async ([old, texts]) => {
  if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', 1);
  for (const [k, v] of Object.entries(old)) localStorage.setItem('babel.look2.' + k, JSON.stringify(v));
  window.__seeded = new Promise(res => { const r = indexedDB.open('babel-look2', 1); r.onupgradeneeded = () => r.result.createObjectStore('places'); r.onsuccess = () => {
    const t = r.result.transaction('places', 'readwrite'), s = t.objectStore('places'); for (const id in texts) s.put(texts[id], 'own:' + id); s.put({ film: new Uint8Array([0, 2, 0, 2, 0, 1, 0, 9, 1, 2]), text: new Uint8Array([7, 8, 9]) }, 'gal-me1'); t.oncomplete = () => { r.result.close(); res(); }; }; });
};

// the parts of a file that is not locked, unpacked, as one text
function opened(u) {
  const b = Buffer.from(u); let at = 12 + b.readUInt32BE(8); const out = [b.subarray(0, at)];
  for (;;) { const n = b.readUInt32BE(at); if (n === 0xffffffff) break; out.push(zlib.gunzipSync(b.subarray(at + 36, at + 36 + n))); at += 36 + n; }
  return Buffer.concat(out).toString('latin1');
}

(async () => {
  cp.execFileSync('python3', [path.join(ROOT, 'build.py'), '--site', OUT, '--store', STORE], { stdio: 'ignore' });
  cp.execFileSync('python3', [path.join(ROOT, 'build.py'), APPFILE], { stdio: 'ignore' });
  if (PICS) fs.mkdirSync(PICS, { recursive: true });
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', proxy: { server: 'http://127.0.0.1:9' }, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errors = [], SIZES = [['phone', 360, 644, true], ['pc', 1280, 800, false]].filter(s => !process.env.SIZE || s[0] === process.env.SIZE);
  // (when the library does not come up, say what is missing and what the page complained of)
  const ready = p => p.waitForFunction(() => window.FP && FP.ready && window.BabelProfile && window.BabelColl && BabelColl.app, null, { timeout: 150000 }).catch(async e => {
    const at = await p.evaluate(() => ({ url: location.href.slice(0, 90), FP: !!window.FP, ready: !!(window.FP && FP.ready), file: !!window.BabelFile, profile: !!window.BabelProfile, coll: !!window.BabelColl, app: !!(window.BabelColl && BabelColl.app), msg: (window.FP && FP.msg) || '' })).catch(x => x.message);
    throw new Error('not ready ' + JSON.stringify(at) + ' ' + errors.slice(0, 4).join(' | ') + ' ' + e.message);
  });
  const fresh = async (size, url, old) => {
    const ctx = await browser.newContext({ viewport: { width: size[1], height: size[2] }, hasTouch: size[3], isMobile: size[3], acceptDownloads: true }), p = await ctx.newPage(); p.setDefaultTimeout(150000);
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); }); p.on('pageerror', e => { errors.push('pageerror ' + e.message); console.log('pageerror ' + e.message.slice(0, 150)); for (const l of String(e.stack || '').split('\n').slice(1, 4)) console.log('  ' + l.trim().slice(-120)); }); await p.route('**/*', route);
    await p.addInitScript(() => { window.__forcePR = 0.5; window.__noRender = true; window.__noLobby = true; window.__clip = null; Object.defineProperty(navigator, 'clipboard', { value: { writeText: s => { window.__clip = s; return Promise.resolve(); } }, configurable: true }); });
    if (old) await p.addInitScript(seed, [old, TEXTS]);
    if (PICS) await p.addInitScript(() => addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '#pubBar,#devbtn,#devhud{display:none!important}'; document.head.append(s); }));   // the author's own buttons stay out of the pictures
    await p.goto(url); await ready(p); if (old) { await p.evaluate(() => window.__seeded); await p.reload(); await ready(p); } return p;
  };
  const E = (p, f, a) => p.evaluate(f, a), wait = (p, s) => p.waitForSelector(s, { state: 'visible' });
  const shot = async (p, name, size) => { if (PICS) { await p.waitForTimeout(600); await p.screenshot({ path: path.join(PICS, 'coll-' + name + '-' + size[0] + '.png') }); } };
  // letters and buttons large enough, nothing past the sides
  const fits = async (p, n, sel) => { const bad = await E(p, sel => [...document.querySelectorAll(sel + ' *')].filter(e => e.getClientRects().length).flatMap(e => { const q = e.getBoundingClientRect(), out = []; if (q.left < -1 || q.right > innerWidth + 1) out.push('sticks out ' + (e.id || e.tagName)); if (e.tagName === 'BUTTON' && (q.height < 43.5 || q.width < 43.5)) out.push('small button ' + e.textContent); return out; }), sel); ok(n + ' fits', !bad.length, bad.slice(0, 4)); };
  // what the screen of a collection says now
  const screen = p => E(p, () => { const s = document.getElementById('collIn'); return s && !s.classList.contains('hidden') ? s.textContent : ''; });
  const settled = p => p.waitForFunction(() => { const s = window.BabelColl && BabelColl.state; return s && !s.loading; });
  const closeColl = p => E(p, () => BabelColl.close());
  const has = p => E(p, async () => ({ own: await Promise.all(FP.own.map(async o => ({ id: o.id, title: o.title, from: o.from || '', text: await FP.ownText(o.id).catch(() => null) }))), shelves: FP.lay.shelves.map(s => [s.name, !!s.given, (FP.lay.order[s.id] || []).length]), finds: FP.finds.map(f => f.name), bm: JSON.parse(localStorage.getItem(BabelKeys.ls('bm')) || '[]').map(b => b.name), hung: JSON.parse(localStorage.getItem(BabelKeys.ls('hung')) || '[]').map(x => x.painter) }));
  const textsKept = p => E(p, () => new Promise(res => { const r = indexedDB.open('babel-look2', 1); r.onupgradeneeded = () => r.result.createObjectStore('places'); r.onsuccess = () => { const q = r.result.transaction('places').objectStore('places').getAllKeys(); q.onsuccess = () => { r.result.close(); res(q.result.filter(k => /^(own:|gal-)/.test(k)).length); }; }; }));
  const brief = h => h.own.map(o => o.title.slice(0, 6) + ':' + o.id.slice(4, 8)).join() + ' ' + JSON.stringify([h.shelves, h.finds, h.bm, h.hung]);
  const nothing = async p => { const h = await has(p); return !h.own.length && !h.shelves.length && !h.finds.length && !h.bm.length && !h.hung.length && await textsKept(p) === 0; };
  const made = (p, pw, opt) => E(p, async ([pw, opt]) => Array.from(new Uint8Array(await (await BabelCollApp.pack(FP.own.filter(o => o.id !== 'ownsecret' && !o.from), Object.assign({ name: 'Family books', line: 'For the winter.', from: 'Anna' }, opt), pw)).arrayBuffer())), [pw || '', opt || {}]);
  const give = async (p, u, name) => { await E(p, () => BabelColl.close()); await E(p, u => { BabelColl.showBlob(new Blob([new Uint8Array(u)])); }, u); await settled(p); };

  for (const size of SIZES) {
    const n = size[0] + ': ';
    const A = await fresh(size, DEV + '?seed=7&front=books', GIVER);
    // ---------- choosing, a file, what is in it ----------
    await E(A, () => document.getElementById('fpBooks').click()); await wait(A, '#fpColl button').catch(async e => {
      const q = await E(A, () => ({ on: FP.on, view: FP.view, rows: FP.rowList().map(r => r + ':' + FP.items(r).map(x => x.id).join('+')), own: FP.own.map(o => o.id + (o.from ? '<' : '')), pub: [...FP.pub].filter(i => /own/.test(i)), el: (document.getElementById('fpColl') || {}).outerHTML || null, app: !!window.BabelCollApp, after: String(FP.after).slice(0, 60) }));
      const t = JSON.stringify(q); for (let i = 0; i < t.length; i += 160) console.log('FAIL state ' + t.slice(i, i + 160)); console.log('FAIL errors ' + errors.slice(0, 3).join(' | ').slice(0, 300)); throw e;
    }); await A.locator('#fpColl').scrollIntoViewIfNeeded(); if (PICS) await A.waitForTimeout(4000); await shot(A, 'way-in', size);
    await A.locator('#fpColl button').click(); await wait(A, '#collShare #csName');
    await A.waitForFunction(() => /In it: 3 books/.test(document.getElementById('csSum').textContent));
    const def = await E(A, () => ({ name: csName.value, from: csFrom.value, marks: csMarks.checked, pics: csPics.checked, mt: csMarksT.textContent, pt: csPicsT.textContent }));
    ok(n + 'the sheet starts with all books, the name, and nothing extra', def.from === 'Anna' && !def.marks && !def.pics && /\(1\)/.test(def.pt), def);
    await A.click('#csSome');
    await A.click('#csTick'); await A.locator('#csList label.one', { hasText: OUTSIDE }).locator('input').uncheck();
    await A.waitForFunction(() => /In it: 2 books/.test(document.getElementById('csSum').textContent));
    await A.locator('#csSome').scrollIntoViewIfNeeded(); await E(A, () => document.getElementById('csSome').closest('.card').scrollIntoView()); await shot(A, 'choose', size);
    ok(n + 'the title of a book is shown as text, never as markup', await E(A, () => !window.hit && !document.querySelector('#csList img')));
    ok(n + 'leaving a book out takes its find and bookmark out of the count', await E(A, () => /\(2\)/.test(csMarksT.textContent)), await E(A, () => csMarksT.textContent));
    await A.fill('#csName', 'Family books'); await A.fill('#csLine', 'For the winter.'); await fits(A, n + 'the sheet', '#collShare'); await E(A, () => { document.querySelector('#collShare .sh-body').scrollTop = 0; }); await shot(A, 'sheet', size);
    await A.locator('#csFile').scrollIntoViewIfNeeded(); await shot(A, 'sheet-2', size);
    if (part('give')) {
      await A.click('#csFile'); await wait(A, '#csOut a');
      const [d] = await Promise.all([A.waitForEvent('download'), A.click('#csOut a')]), file = fs.readFileSync(await d.path());
      ok(n + 'it saves a .babel file named after the collection', d.suggestedFilename() === 'Library of Babel - Family books.babel', d.suggestedFilename());
      const plain = opened(file), leak = SECRET.filter(s => plain.includes(s));
      ok(n + 'the file holds the chosen books', plain.includes('A letter home') && plain.includes('this is the letter') && plain.includes('A second text'));
      ok(n + 'and nothing private: no settings, no unchosen book, no extras unasked', !leak.length && !plain.includes('A slip of mine') && !plain.includes('The first') && !plain.includes('A picture'), leak);
      const full = opened(await made(A, '', { marks: true, pics: true })), leak2 = SECRET.filter(s => full.includes(s));
      ok(n + 'with extras: finds, bookmarks and pictures of the chosen ones only', full.includes('A slip of mine') && full.includes('The first') && full.includes('A picture') && !full.includes('2001-01-01') && !leak2.length, leak2);
    }
    const plainFile = await made(A, ''), fullFile = await made(A, '', { marks: true, pics: true }), locked = await made(A, 'correct horse');
    // ---------- the link ----------
    await A.locator('#csLink').scrollIntoViewIfNeeded(); await A.check('#csMarks'); await A.check('#csPics'); await A.click('#csLink'); await wait(A, '#csUrl');
    const link = await A.inputValue('#csUrl'); await A.click('#csCopy'); await shot(A, 'link', size); await fits(A, n + 'the sheet with the link', '#collShare');
    const m = /^https:\/\/tester\.github\.io\/library-of-Babel\/#coll~([2-9A-HJKMNP-Z.]+)~([A-Za-z0-9_-]{43})$/.exec(link);
    ok(n + 'the link leads to the public page, with the key behind the #, and can be copied', !!m && await E(A, () => window.__clip) === link, link);
    if (!m) continue;
    const key = m[2], pieces = m[1].split('.').map(i => store.kept.get(i));
    ok(n + 'the store holds it encrypted, under the header it asks for', pieces.every(b => b && b[0] === 0x42 && b[1] === 0x4C && b[2] === 1 && b[3] === 5) && !pieces.some(b => b.includes('A letter home') || b.includes('BABELPF')));
    if (part('link')) {
      // somebody new: the collection is there on the first screen
      const ctx = await browser.newContext({ viewport: { width: size[1], height: size[2] }, hasTouch: size[3], isMobile: size[3] }), C = await ctx.newPage(); C.setDefaultTimeout(150000); C.on('pageerror', e => errors.push('pageerror ' + e.message)); await C.route('**/*', route);
      await C.addInitScript(() => { window.__forcePR = 0.5; window.__noRender = true; window.__noLobby = true; }); await C.goto(link); await wait(C, '#collIn #clName');
      const first = await E(C, () => ({ t: document.getElementById('collIn').textContent, rows: document.querySelectorAll('#clList li').length }));
      ok(n + 'somebody new sees name, from, the line and the titles with their sizes', /Family books/.test(first.t) && /From Anna/.test(first.t) && /For the winter\./.test(first.t) && /A letter home.*\d+ (B|KB)/.test(first.t) && first.rows === 2, first);
      await fits(C, n + 'the receiving screen', '#collIn'); ok(n + 'a received book is not called one\'s own', !/Your own text/.test(await screen(C))); await shot(C, 'receive', size);
      await ready(C); await C.click('#clKeep'); await C.waitForFunction(() => FP.own.length === 2); await C.waitForFunction(() => document.getElementById('collIn').classList.contains('hidden'));
      let h = await has(C);
      ok(n + '"Put on my shelves": a shelf "From Anna" with the books, finds, bookmarks and the picture', h.shelves.length === 1 && h.shelves[0][0] === 'From Anna' && h.shelves[0][1] && h.shelves[0][2] === 3 && h.own.map(o => o.text).join('|') === [TEXTS.own1aaa, TEXTS.own3ccc].join('|') && h.finds.join() === 'A slip of mine' && h.bm.join() === 'The first' && h.hung.join() === 'Anna', h);
      ok(n + 'the key has left the address', await E(C, () => !location.hash));
      await wait(C, '.clGone button'); await E(C, () => { const s = document.querySelector('.clGone').closest('.fs'); s.scrollIntoView(); }); await C.waitForTimeout(700); await shot(C, 'shelf', size);
      const card = await E(C, () => { const s = document.querySelector('.clGone').closest('.fs'); return { t: s.textContent, does: [...s.querySelectorAll('.fc [data-do]')].map(b => b.dataset.do) }; });
      ok(n + 'it is marked as received; readable, to walk to, not to edit or show', /Received\. Only on this device/.test(card.t) && !/Your own text/.test(card.t) && card.does.includes('read') && card.does.includes('walk') && !card.does.some(d => /edit|move|remove|show|place/.test(d)), card);
      ok(n + 'and its markup title is only letters there', await E(C, () => !window.hit && !document.querySelector('#fpRows img')));
      await E(C, () => document.querySelector('.clGone').closest('.fs').querySelector('[data-do=read]').click()); await C.waitForFunction(() => !document.getElementById('reader').classList.contains('hidden') && !/Looking up/.test(document.getElementById('rWhere').textContent));
      await C.click('#rShare'); await C.waitForTimeout(500); ok(n + 'a received book is not sent on', /given to you/.test(await C.textContent('#toast')) && await E(C, () => !window.__clip && document.getElementById('askSheet').classList.contains('hidden')));
      await C.reload(); await ready(C); h = await has(C); ok(n + 'it is still there after another start', h.own.length === 2 && h.shelves.length === 1);
      await C.goto(SITE); await ready(C); await C.goto(link); await settled(C); await C.click('#clKeep'); await C.waitForFunction(() => document.getElementById('collIn').classList.contains('hidden')); const h2 = await has(C);
      ok(n + 'the same collection opened again doubles nothing', JSON.stringify(h2) === JSON.stringify(h) && await textsKept(C) === 3, await textsKept(C) + ' ' + brief(h2) + ' was ' + brief(h));
      // update
      if (part('update')) {
        await E(A, async () => { await BabelFront.t.ownPut('own1aaa', 'Dear you,\n\nthe letter, written anew.'); FP.forget('own1aaa'); FP.own.push({ id: 'own4ddd', title: 'A new one', words: 2, at: 4000 }); await BabelFront.t.ownPut('own4ddd', 'New here.'); });
        await give(C, await made(A, '', { marks: true, pics: true })); await C.click('#clKeep'); await C.waitForFunction(() => FP.own.length === 3); const u = await has(C);
        ok(n + 'a newer one updates that shelf: the new book added, the changed one replaced', u.shelves.length === 1 && u.shelves[0][2] === 4 && u.own.length === 3 && u.own.some(o => /written anew/.test(o.text)) && !u.own.some(o => o.text === TEXTS.own1aaa) && u.finds.length === 1 && u.bm.length === 1 && u.hung.length === 1 && await textsKept(C) === 4, await textsKept(C) + ' ' + brief(u));
      }
      await wait(C, '.clGone button'); await C.locator('.clGone button').click(); await wait(C, '#askSheet:not(.hidden)'); await C.click('#askNo'); ok(n + '"Remove this shelf" asks first', (await has(C)).shelves.length === 1);
      await C.locator('.clGone button').click(); await wait(C, '#askSheet:not(.hidden)'); await C.click('#askYes'); await C.waitForFunction(() => !FP.own.length);
      ok(n + 'and then takes away all that came with it', await nothing(C));
      await ctx.close();
      // just look
      const D = await fresh(size, link); await settled(D);
      await D.click('#collIn [data-shut]'); ok(n + 'the collection\'s own cross puts it away', !await screen(D));
      await D.goto(link); await wait(D, '#clLook'); await D.click('#clLook'); await wait(D, '.clRead'); await shot(D, 'look', size); await D.locator('.clRead').first().click();
      await D.waitForFunction(() => !document.getElementById('reader').classList.contains('hidden') && /this is the letter/.test(document.getElementById('reader').textContent));
      ok(n + '"Just look" reads a book and keeps nothing', await nothing(D));
      // the book alone is on the screen: the collection does not lie over it
      await D.waitForTimeout(500);
      const at = await E(D, () => { const r = document.querySelector('#reader [data-close]').getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { vis: [...document.querySelectorAll('.sheet:not(.hidden)')].map(e => e.id), top: t && (t.closest('section, div[id]') || t).id, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width) }; });
      ok(n + 'the open book is on top', at.vis.join() === 'reader' && at.top === 'reader', at);
      if (at.top !== 'reader') console.log('FAIL at ' + JSON.stringify(at));
      await D.locator('#reader [data-back]').first().click(); await D.waitForTimeout(400); ok(n + 'and closing the book leads back to the collection', /Family books/.test(await screen(D)));
      await D.context().close();
      ok(n + 'the key is in no request', !seen.some(s => s.includes(key)));
    }
    if (part('file')) {
      const C = await fresh(size, SITE);
      await E(C, () => document.getElementById('bMenu').click()); await C.click('#bProfile'); await C.setInputFiles('#pfFile', { name: 'x.babel', mimeType: 'application/octet-stream', buffer: Buffer.from(plainFile) }); await settled(C);
      ok(n + '"Restore from a file" knows a collection from a profile', /Family books/.test(await screen(C)) && /2 books/.test(await screen(C)) && await E(C, () => !document.getElementById('pfAdd')));
      await C.click('#clKeep'); await C.waitForFunction(() => FP.own.length === 2); ok(n + 'from a file: on the shelves', (await has(C)).shelves[0][0] === 'From Anna');
      await C.context().close();
      const D = await fresh(size, SITE); await E(D, () => document.getElementById('fpAdd').click()); await wait(D, '#ownColl');
      await D.setInputFiles('#clFile', { name: 'x.babel', mimeType: 'application/octet-stream', buffer: Buffer.from(locked) }); await wait(D, '#clPw'); await D.fill('#clPw', 'wrong'); await D.click('#clOpen'); await D.waitForFunction(() => /does not open/.test(document.getElementById('collIn').textContent));
      ok(n + 'from "Add a book", a locked one: a wrong password says so', await nothing(D));
      await D.fill('#clPw', 'correct horse'); await D.click('#clOpen'); await wait(D, '#clKeep'); await D.click('#clKeep'); await D.waitForFunction(() => FP.own.length === 2);
      ok(n + 'the right password puts it on the shelves', (await has(D)).shelves.length === 1); await D.context().close();
      ok(n + 'a locked file does not show what is in it', !Buffer.from(locked).includes('A letter home'));
    }
    if (part('bad')) {
      const C = await fresh(size, SITE); const why = async () => { await settled(C); return C.textContent('#collIn'); };
      const tryFile = async (name, u, re) => { await give(C, u); const t = await why(); ok(n + name + ': a plain sentence, nothing changed', re.test(t) && await E(C, () => !document.getElementById('clKeep')) && await nothing(C), t); };
      const turned = fullFile.slice(); turned[turned.length >> 1] ^= 1; await tryFile('a broken file', turned, /damaged or cut off/);
      await tryFile('a cut-off file', fullFile.slice(0, fullFile.length - 100), /damaged or cut off/);
      const newer = plainFile.slice(); newer[12 + Buffer.from(newer).toString('latin1', 12).indexOf('"v":2') + 4] = 57; await tryFile('a newer version', newer, /newer version/);
      await tryFile('something else', Array.from(Buffer.from('PK\u0003\u0004 something else entirely')), /not a (profile file or a )?collection/);
      await tryFile('a profile', await E(A, async () => Array.from(new Uint8Array(await (await BabelProfile.makeFile('')).arrayBuffer()))), /may be a profile/);
      const hostile = await E(C, async () => {
        const F = BabelFile, about = { kind: 'collection', cv: 1, cid: 'abcdefgh1234', name: 'x', with: {} }, why = [], book = (k, v) => ({ t: 'cbook', k, load: () => v }), good = { title: 't', text: 'x' };
        const cases = [['a prototype name', [book('abcdefgh', JSON.parse('{"title":"t","text":"x","__proto__":{"a":1}}'))], null], ['a prototype key', [book('__proto__', good)]], ['a foreign part', [{ t: 'ls', k: 'who', load: () => 'x' }]], ['1,001 books', Array.from({ length: 1001 }, (_, i) => book('book' + String(i).padStart(5, '0'), good))], ['a title that is no text', [book('abcdefgh', { title: 5, text: 'x' })]], ['the same book twice', [book('abcdefgh', good), book('abcdefgh', good)]]];
        for (const [name, parts, taken] of cases) { try { await BabelColl.look(await F.write(parts, about, '', null, 2), ''); if (taken !== null) why.push([name, 'taken']); } catch (e) { if (!e.why) why.push([name, e.message]); } }
        try { await BabelColl.look({ size: 200 * 1048576 }, ''); why.push(['200 MB', 'taken']); } catch (e) { if (!/100 MB/.test(e.why || '')) why.push(['200 MB', e.message]); }
        return why;
      });
      ok(n + 'prototype names, other parts, too many books and too large a file are refused', !hostile.length && await nothing(C), hostile);
      const tryLink = async (name, l, re) => { await E(C, () => BabelColl.close()); await E(C, l => BabelColl.showLink(BabelColl.findLink(l)), l); await C.waitForSelector('#clWhy'); const t = await C.textContent('#clWhy'); ok(n + name + ': says why, nothing changed', re.test(t) && await nothing(C), t); };
      await tryLink('a cut-off link', link.slice(0, -5), /cut off or not whole/);
      await tryLink('a wrong key', link.slice(0, -43) + (key[0] === 'A' ? 'B' : 'A') + key.slice(1), /cut off or not whole/);
      const id = m[1].split('.')[0], was = store.kept.get(id); store.kept.delete(id); await tryLink('a missing piece', link, /piece .* missing/); await shot(C, 'missing', size); store.kept.set(id, was);
      store.mode = 'offline'; await tryLink('a store that is away', link, /could not be reached/); store.mode = '';
      await C.click('#collIn button.pri'); await wait(C, '#clKeep'); ok(n + 'and "Try again" opens it once the store is back', /Family books/.test(await screen(C)));
      await give(C, fullFile); await E(C, () => { window.__set = Storage.prototype.setItem; window.__put = IDBObjectStore.prototype.put; let n = 0; IDBObjectStore.prototype.put = function (v, k) { if (/^own:/.test(k) && ++n > 1) throw new DOMException('full', 'QuotaExceededError'); return window.__put.call(this, v, k); }; Storage.prototype.setItem = function (k, v) { if (/own\./.test(k)) throw new DOMException('full', 'QuotaExceededError'); return window.__set.call(this, k, v); }; });
      await C.click('#clKeep'); await C.waitForSelector('#clWhy'); ok(n + 'a full device (at a text) says so and changes nothing', /no room/.test(await C.textContent('#clWhy')) && await nothing(C), [await C.textContent('#clWhy'), await has(C)]);
      await E(C, () => { IDBObjectStore.prototype.put = window.__put; Storage.prototype.setItem = function (k, v) { if (/\.lay$/.test(k) && v.includes('From Anna')) throw new DOMException('full', 'QuotaExceededError'); return window.__set.call(this, k, v); }; });
      await give(C, fullFile); await C.click('#clKeep'); await C.waitForSelector('#clWhy'); const h = await has(C);
      ok(n + 'a full device (at the shelves) says so and changes nothing', /no room/.test(await C.textContent('#clWhy')) && !h.own.length && !h.finds.length && !h.shelves.length && !h.bm.length, h);
      await C.context().close();
      // too large for a link
      const rnd = await E(A, () => { const r = () => Array.from(crypto.getRandomValues(new Uint8Array(60000)), x => String.fromCharCode(33 + x % 90)).join(''); window.__big = async (count, size) => { for (let i = 0; i < count; i++) { let t = ''; while (t.length < size) t += r(); const id = 'ownbig' + FP.own.length; await BabelFront.t.ownPut(id, t.slice(0, size)); FP.own.push({ id, title: 'Big ' + i, words: 1, at: 1 }); } }; return true; });
      await E(A, () => window.__big(3, 1150000));
      const three = await E(A, async () => { const books = FP.own.filter(o => /^ownbig/.test(o.id)); const l = await BabelCollApp.makeLink(books, { name: 'Big' }, BabelFile.job()); return l; });
      ok(n + 'a large collection goes in three pieces', !!rnd && three.split('~')[1].split('.').length === 3, three);
      const E2 = await fresh(size, SITE); await E(E2, l => BabelColl.showLink(BabelColl.findLink(l)), three); await wait(E2, '#clKeep'); ok(n + 'and they come back together', /3 books/.test(await screen(E2))); await E2.context().close();
      await E(A, () => window.__big(2, 1000000));
      const big = await E(A, async () => { try { await BabelCollApp.makeLink(FP.own.filter(o => /^ownbig/.test(o.id)), { name: 'Big' }, BabelFile.job()); return ''; } catch (e) { return e.why; } });
      ok(n + 'more than 3 MB packed: no link, and why', /too large for a link/.test(big || ''), big);
    }
    await A.context().close();
    if (part('dev')) {
      const C = await fresh(size, APP);
      const dev = async (m, re) => { await E(C, () => BabelColl.close()); await E(C, m => document.querySelector('#dColl [data-m=' + m + ']').click(), m); await C.waitForFunction(() => BabelColl.state && !BabelColl.state.loading); const t = await screen(C); ok(n + 'dev card, ' + m, re.test(t), t); };
      await dev('good', /Twelve sample books.*12 books/s); await dev('broken', /damaged/); await dev('piece', /missing/); await dev('away', /could not be reached/);
      await E(C, () => BabelColl.close()); await E(C, () => document.getElementById('bMenu').click()); await C.click('#bProfile'); await C.click('#pfColl'); await wait(C, '#collShare #csLink');
      ok(n + 'without a store the sheet offers the file and says why there is no link', await E(C, () => csLink.disabled && /public page/.test(csNoLink.textContent) && !csFile.disabled));
      await C.context().close();
    }
  }
  ok('no errors in the page', !errors.length, errors.slice(0, 6));
  await browser.close(); console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); console.log('FAIL stopped at ' + (String(e.stack).match(/collection\.js:\d+/g) || []).join(' ')); console.log(String(e.message).split('\n').filter(l => /Timeout|waiting for|intercepts|resolved|Error/.test(l)).slice(0, 4).map(l => l.trim().slice(0, 190)).join('\n')); process.exit(1); });
