// Share: the code by itself (node), then in the page: share every kind of book, open the line in a fresh browser, and compare; then the online store.
//   HTML=build/index.html tools/locked.sh node test/share.js       (ONLY=coder,kinds,paste,site,store runs only those parts; SHOTS=1 writes test/shots/share-*.png)
// The store is a stand-in with the same API. With MINIFLARE_DIR=<folder holding miniflare 4> and STORE_WORKER=<worker.js> the real Worker answers instead.
require('./menukit');
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..'), HTML = path.resolve(process.env.HTML || path.join(ROOT, 'build', 'index.html')), ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null, part = n => !ONLY || ONLY.includes(n), SHOTS = !!process.env.SHOTS;
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + (typeof i === 'string' ? i : JSON.stringify(i)) + ')' : '')); };

// ---------- the coder ----------
async function coder() {
  global.SHARE_MODEL = new Function(fs.readFileSync(path.join(ROOT, 'src/share-model.js'), 'utf8') + ';return SHARE_MODEL')();
  const S = require(path.join(ROOT, 'src/share.js'));
  let seed = 7; const rnd = n => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return Math.floor(seed / 4294967296 * n); }, pick = a => a[rnd(a.length)];
  const any = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).concat('\n', '\n', '\n'), words = 'the of and a to in he was that it her she you said with for but at on his not had is be as have him all my me one which they this from by were when would there what so up out if no into them then could we been more very like who some Now I don\'t "Yes," she. Mr. 1984 -- ...'.split(' ');
  const text = () => { const how = rnd(5); if (how === 0) return Array.from({ length: 1 + rnd(120) }, () => pick(any)).join(''); if (how === 1) return pick(['a', ' ', '\n', '~', '"', '\\']).repeat(1 + rnd(300)); const s = Array.from({ length: 1 + rnd(how === 4 ? 200 : 25) }, () => pick(words) + (rnd(12) === 0 ? '.\n' : rnd(9) === 0 ? ', ' : ' ')).join(''); return how === 3 ? s.toUpperCase() : s; };
  const ids = ['universal', 'tortoise', 'bottle', 'page212', 'life', 'flip', 'empty'], page = () => (rnd(3) ? rnd(410) : 0), far = () => (rnd(3) ? 0 : rnd(2e6) - 1e6);
  const ref = () => {
    const kind = pick(['o', 'n', 'n', 'f', 'f', 'f', 'r', 'e', 'm', 'g', 'w', 'c', 'book', 'at']), slot = () => ({ side: rnd(2), shelf: rnd(8), vol: rnd(1600) });
    if (kind === 'book') return { w: [pick(ids), pick(['en', 'de', 'is', ''])], page: page() };
    if (kind === 'at') return Object.assign({ at: true, page: page(), df: far(), ds: far(), v: rnd(4) ? 0 : rnd(99) }, rnd(2) ? { own: true } : slot());
    const b = { k: kind }, r = { r: { b, df: far(), ds: far() }, page: page() };
    if (kind === 'n') { b.f = String(pick([0, 1, -1, rnd(100) - 50, rnd(2e9) - 1e9, 69000000000000, -69000000000001])); b.s = String(rnd(1000) - 500); } else if (kind === 'r') b.sd = pick([0, 1, rnd(4294967295), 4294967295]); else if (kind === 'g') { b.row = pick(['top', 'mid', 'bottom']); b.col = pick(['low', 'mid', 'high']); } else if (kind === 'w') { b.id = pick(ids); b.lang = pick(['en', 'de', '']); } else if (kind === 'c') b.id = pick(ids);
    else if (kind === 'f') { Object.assign(b, { t: text().slice(0, 4000), st: rnd(2) ? 0 : rnd(1311000), md: pick(['lines', 'unbroken', 'wrap']), fl: pick(['random', 'page', 'blank']), v: rnd(4) ? 0 : rnd(40) }); b.sd = b.fl === 'blank' ? 0 : rnd(4294967295); }
    if (kind === 'f' && rnd(2)) r.own = true; else Object.assign(r, slot()); return r;
  };
  const norm = q => JSON.stringify(q, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v);
  const t0 = Date.now(), bad = [], codes = [];
  for (let i = 0; i < 3000; i++) { const a = ref(), ls = rnd(20) ? '8x1600' : (1 + rnd(20)) + 'x' + (1 + rnd(20000)); if (ls !== '8x1600' && !a.w && !a.own) { const [sh, per] = ls.split('x'); a.shelf = rnd(+sh); a.vol = rnd(+per); }
    try { const c = S.encode(a, ls), d = S.decode(rnd(2) ? S.show(c).toLowerCase() : c, ids), want = Object.assign({ ls: a.w ? '8x1600' : ls, mv: 2 }, a); if (norm(d) !== norm(want)) bad.push([a, d]); else codes.push(c); if (/[^23456789A-HJKMNP-Z]/.test(c)) bad.push(['letters', c]); } catch (e) { bad.push([a, e.message]); } }
  ok('coder: 3000 random places and passages come back exactly', !bad.length, bad.length ? bad.slice(0, 2) : codes.length + ' codes, ' + (Date.now() - t0) + ' ms');
  let tried = 0, through = 0; for (let i = 0; i < codes.length; i += 4) { const c = codes[i]; for (let n = 0; n < 12; n++) { const at = rnd(c.length), other = pick([...S.ABC].filter(x => x !== c[at])); tried++; try { S.decode(c.slice(0, at) + other + c.slice(at + 1), ids); through++; } catch (e) { } } }
  ok('coder: one wrong character is always refused', through === 0, tried + ' tried, ' + through + ' got through');
  tried = 0; through = 0; for (let i = 0; i < codes.length; i += 3) { const c = codes[i], at = rnd(c.length - 1); for (const x of [c.slice(0, -1), c.slice(1), c.slice(0, at) + c[at + 1] + c[at] + c.slice(at + 2), c + pick([...S.ABC]), c.slice(0, at) + c.slice(at + 1)]) { if (x === c) continue; tried++; try { S.decode(x, ids); through++; } catch (e) { } } }
  ok('coder: a lost, added or swapped character is refused', through <= tried / 500, tried + ' tried, ' + through + ' got through');
  ok('coder: nonsense is refused', ['', 'AAAA', 'HELLO WORLD', 'K7QM-2XPA-9D4T', '0000-1111', 'Z'.repeat(5000)].every(x => { try { S.decode(x, ids); return false; } catch (e) { return true; } }));
  // where a fast fall was stopped (kind 'd'): made of every kind of place, falls on top of falls
  const fall = depth => { const big = rnd(2), from = depth > 1 ? fall(depth - 1) : (() => { let a; do { a = ref(); } while (!a.r); return a.r; })(); return { b: { k: 'd', from, sd: big ? rnd(4294967295) : 0, e: big ? pick([1, 7, 655996, rnd(656000)]) : 0, m: pick([0, 1, rnd(4294967295), 2 ** 50 - 1]), up: !!rnd(2) }, df: far(), ds: far() }; };
  const fbad = []; let longest = 0; for (let i = 0; i < 600; i++) { const a = { r: fall(1 + rnd(i % 50 ? 4 : 30)), side: rnd(2), shelf: rnd(8), vol: rnd(1600), page: page() };
    try { const c = S.encode(a, '8x1600'); longest = Math.max(longest, c.length); if (norm(S.decode(S.show(c), ids)) !== norm(Object.assign({ ls: '8x1600', mv: 2 }, a))) fbad.push(a); } catch (e) { fbad.push([a, e.message]); } }
  ok('coder: 600 places where a fall was stopped come back exactly', !fbad.length, fbad.length ? fbad.slice(0, 2) : { longest });
  ok('coder: a fall from a place kept only on this phone has no code', (() => { try { S.encode({ r: { b: { k: 'd', from: { b: { k: 'h', id: 1 }, df: 0, ds: 0 }, sd: 0, e: 0, m: 5, up: false }, df: 0, ds: 0 }, side: 0, shelf: 0, vol: 0 }, '8x1600'); return false; } catch (e) { return true; } })());
  const digits = n => { const d = new Uint8Array(n); for (let i = 0; i < n; i++) d[i] = rnd(95); if (n) d[n - 1] = 1 + rnd(94); return d; };
  let good = true, size = 0; for (const [nf, ns] of [[0, 0], [1, 7], [8, 13], [656000, 656000], [656003, 655997]]) { const f = { neg: nf > 0 && !!rnd(2), d: digits(nf) }, s = { neg: ns > 1, d: digits(ns) }, u = S.packPlace(f, s, '8x1600'), q = await S.unpackEntry(u); size = Math.max(size, u.length); good = good && q.type === S.PLACE && q.ls === '8x1600' && q.floor.neg === f.neg && q.seg.neg === s.neg && Buffer.from(q.floor.d).equals(Buffer.from(f.d)) && Buffer.from(q.seg.d).equals(Buffer.from(s.d)); }
  ok('coder: the address of a far segment, there and back', good && size > 1070000 && size < 1300000, size + ' bytes');
  const e = await S.unpackEntry(await S.packEntry(S.FOUND, { st: 5 }, 'x'.repeat(2e5) + '\nÞ')); ok('coder: a long text for the store, there and back', e.head.st === 5 && e.text.length === 2e5 + 2 && e.text.endsWith('\nÞ'));
  ok('coder: an id link is told from a code', S.find('https://a.b/#~K7QM2XA~2345').id === 'K7QM2XA' && S.find('~k7qm2xaabcde').id === 'K7QM2XAABCDE' && S.find('~K7') === null && S.find('K7QM-2XPA').code === 'K7QM2XPA');
  return S;
}

// ---------- the page ----------
const WORKER = process.env.STORE_WORKER, ORIGIN = WORKER ? /https:\/\/[^"']+/.exec(/ALLOWED_ORIGINS = \[[^\]]*\]/.exec(fs.readFileSync(WORKER, 'utf8'))[0])[0] : 'https://tester.github.io';
const SITE = ORIGIN + '/library-of-Babel/', APP = 'http://app.test/', STORE = 'https://store.test', OUT = path.join(ROOT, 'build', 'share-site'), APPSTORE = path.join(ROOT, 'build', 'share-appstore.html'), outside = [];
const store = { kept: new Map(), posts: [], gets: 0, mode: '', real: null };
async function storeRoute(r) {
  const q = r.request(), p = new URL(q.url()).pathname, m = q.method(); if (m === 'POST') store.posts.push(q.postDataBuffer().length); else store.gets++;
  const say = (status, body, type) => r.fulfill({ status, headers: { 'access-control-allow-origin': '*', 'content-type': type || 'application/json' }, body: Buffer.isBuffer(body) ? body : JSON.stringify(body) });
  if (store.mode === 'offline') return r.abort(); if (store.mode === 'full') return say(429, { error: 'full' }); if (store.mode === 'missing') return say(404, { error: 'not_found' });
  if (store.real) { const h = q.headers(), x = await fetch(store.real + p, { method: m, headers: Object.assign({ 'CF-Connecting-IP': '10.0.' + store.posts.length + '.1' }, h.origin ? { Origin: h.origin } : {}), body: m === 'POST' ? q.postDataBuffer() : undefined }); return r.fulfill({ status: x.status, headers: Object.fromEntries(x.headers), body: Buffer.from(await x.arrayBuffer()) }); }
  if (m === 'POST' && p === '/s') { const b = q.postDataBuffer(); if (b[0] !== 0x42 || b[1] !== 0x4C || b[2] !== 1) return say(400, { error: 'bad_data' }); if (b.length > 1300000) return say(413, { error: 'too_big' }); const abc = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', id = [...crypto.createHash('sha256').update(b).digest().subarray(0, 7)].map(v => abc[v % 31]).join(''); store.kept.set(id, b); return say(200, { id }); }
  const b = store.kept.get(p.slice(3)); return b ? say(200, b, 'application/octet-stream') : say(404, { error: 'not_found' });
}
const route = r => { const u = r.request().url();
  if (u.startsWith(APP)) return r.fulfill({ body: fs.readFileSync(u.includes('withstore') ? APPSTORE : HTML), contentType: 'text/html' });
  if (u.startsWith(STORE)) return storeRoute(r);
  if (u.startsWith(SITE)) { let f = new URL(u).pathname.slice('/library-of-Babel/'.length); if (!f || f.endsWith('/')) f += 'index.html'; const p = path.join(OUT, f); return fs.existsSync(p) ? r.fulfill({ body: fs.readFileSync(p), contentType: f.endsWith('.js') ? 'text/javascript' : 'text/html' }) : r.fulfill({ status: 404, body: '' }); }
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); outside.push(u); return r.abort(); };

(async () => {
  const t0 = Date.now(); await coder();
  if (ONLY && ONLY.join() === 'coder') process.exit(fails ? 1 : 0);
  let mf = null; if (WORKER) { const { Miniflare } = require(require.resolve('miniflare', { paths: [process.env.MINIFLARE_DIR] })); mf = new Miniflare({ modules: require('./worker-src.js').modules(WORKER), compatibilityDate: '2024-11-01', kvNamespaces: ['SHARES'], cf: false }); store.real = (await mf.ready).origin; console.log('the store: the real worker.js'); }
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', proxy: { server: 'http://127.0.0.1:9' }, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errors = [];
  const SIZES = [['360', { viewport: { width: 360, height: 644 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }], ['1280', { viewport: { width: 1280, height: 800 } }]];
  const fresh = async (view, url) => {
    const ctx = await browser.newContext(Object.assign({ timezoneId: 'UTC' }, view)), page = await ctx.newPage(); page.setDefaultTimeout(120000);
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); }); page.on('pageerror', e => errors.push('pageerror ' + e.message + ' ' + String(e.stack).split('\n')[1])); await page.route('**/*', route);
    await page.addInitScript(() => { window.__noLobby = true; window.__forcePR = 0.5; window.__noRender = true; Object.defineProperty(navigator, 'clipboard', { value: { writeText: s => { window.__clip = s; return Promise.resolve(); } }, configurable: true }); try { if (!localStorage.getItem('babel.look2.paper')) { localStorage.setItem('babel.look2.paper', '"light"'); localStorage.setItem('babel.look2.quality', '"Low"'); } } catch (e) { } });
    if (url) await page.goto(url); return page;
  };
  const W = (page, ms) => page.waitForTimeout(ms), ready = page => page.waitForFunction(() => window.FP && FP.ready && window.BabelShare && BabelShare.open, null, { timeout: 120000 });
  const reader = page => page.waitForFunction(() => !document.getElementById('reader').classList.contains('hidden') && !/Looking up/.test(document.getElementById('rWhere').textContent), null, { timeout: 120000 });
  const press = async (page, view, s) => { const l = page.locator(s).first(); if (view.hasTouch) await l.tap({ timeout: 30000 }); else await l.click({ timeout: 30000 }); await W(page, 80); };
  // what is open: the place, the page, the first 400 letters of the book and of that page
  const what = page => page.evaluate(() => { const b = BabelTests.st.book, BM = BabelTests.BM, c = b.c, p = BabelFront.RV.on && BabelFront.RV.b === b ? BabelFront.RV.p : b.page, sum = d => { let h = 0; for (let i = 0; i < d.length; i++) h = (Math.imul(h, 31) + d[i]) | 0; return d.length + ':' + h; }; return { place: [c.floor.neg, sum(c.floor.d), c.seg.neg, sum(c.seg.d), c.side, c.shelf, c.vol].join(), page: p, head: BM.textOf(b.content, 0, 400), at: BM.textOf(b.content, p * BM.PAGE, p * BM.PAGE + 400) }; });
  const same = (a, z) => z.place === a.place && z.page === a.page && z.head === a.head && z.at === a.at;
  const shareNow = async (page, view) => { await page.evaluate(() => { window.__clip = null; }); await press(page, view, '#rShare'); await page.waitForFunction(() => window.__clip, null, { timeout: 120000 }); return page.evaluate(() => window.__clip); };
  const askShown = page => page.waitForSelector('#askSheet:not(.hidden)', { timeout: 120000 }), askText = page => page.evaluate(() => document.getElementById('askText').textContent);
  // letters at least 8 px, buttons at least 44 px, nothing past the sides
  const look = (page, sel) => page.evaluate(sel => { const root = document.querySelector(sel), bad = []; if (!root) return ['missing ' + sel];
    for (const e of [root, ...root.querySelectorAll('*')]) { const q = e.getBoundingClientRect(), c = getComputedStyle(e); if (!q.width || !q.height || c.visibility === 'hidden' || e.closest('#flowText,#pageText,#book,#spines,svg')) continue; const txt = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()); if (txt && parseFloat(c.fontSize) < 8) bad.push('small letters ' + e.textContent.slice(0, 20)); if (q.left < -1 || q.right > innerWidth + 1) bad.push('sticks out ' + (e.id || e.tagName)); if (e.tagName === 'BUTTON' && !e.classList.contains('num-btn') && (q.height < 43.5 || q.width < 43.5)) bad.push('small button ' + e.textContent.slice(0, 20)); }
    return bad; }, sel);
  const fits = async (page, name, sel) => { const b = await look(page, sel); ok(name + ' fits', !b.length, b.length ? b.slice(0, 4) : undefined); };
  const shot = async (page, n) => { if (SHOTS) { fs.mkdirSync(path.join(__dirname, 'shots'), { recursive: true }); await page.screenshot({ path: path.join(__dirname, 'shots', 'share-' + n + '.png') }); } };
  const lengths = [], len = (name, line, base) => lengths.push([name, line.slice(base ? line.indexOf('#') + 1 : 0).replace(/[-~]/g, '').length, line.length]);
  const close = async page => { await page.evaluate(() => { while (BabelTests.navStack.length) BabelTests.goBack(); }); await W(page, 60); };
  const goIn = async page => { await page.evaluate(() => { BabelFront.frontIn(); }); await page.waitForFunction(() => BabelStart.done, null, { timeout: 120000 }); };
  // a fresh browser with the line: the front page says so at once; one tap
  const opened = async (view, line, base) => {
    const page = await fresh(view, (base || APP + '?seed=11&front=1') + '#' + line.replace(/^.*#/, '')); await page.waitForSelector('#shNote button');
    const first = await page.evaluate(() => ({ t: document.getElementById('shNote').textContent, three: !!(window.BabelStart && BabelStart.busy), front: !document.getElementById('fh').classList.contains('hidden') }));
    await ready(page); await press(page, view, '#shNote button'); await reader(page); await W(page, 300); return { page, first };
  };
  const find = (page, t, set) => page.evaluate(async ([t, set]) => { document.getElementById('fText').value = t; for (const k in set || {}) document.getElementById(k).value = set[k]; await BabelTests.runFind(false); await BabelTests.goFound(); document.getElementById('fPage').value = 1; document.getElementById('fLine').value = 1; document.getElementById('fSur').value = 'random'; }, [t, set]);
  const SENTENCE = 'Meet me by the old oak tree at noon, and don\'t tell anybody where you are going.', LONG150 = 'My grandmother used to say that every story is true somewhere,\nand I never believed her until the winter we lost the house and found the box of letters.';

  // ---------- every kind: share, open in a fresh browser, compare ----------
  if (part('kinds')) for (const [sn, view] of SIZES) {
    const page = await fresh(view, APP + '?seed=7&front=1'); await ready(page); const E = (f, a) => page.evaluate(f, a); await goIn(page);
    const KINDS = [
      ['o, the book at the origin', () => E(() => BabelTests.openBookAt({ floor: BabelTests.BM.S(0), seg: BabelTests.BM.S(0), side: 0, shelf: 3, vol: 118 }, { page: 0 }))],
      ['n, walked to, page 213', () => E(async () => { const T = BabelTests; T.teleport(T.BM.S(-12), T.BM.S(3456), 1, null, 40); await T.openBookAt({ floor: T.st.floor, seg: T.st.seg, side: 1, shelf: 6, vol: 1599 }, { page: 212 }); })],
      ['r, a random book', () => E(() => { document.getElementById('fRand').click(); })],
      ['r, walked on from a random book', async () => { await E(() => { document.getElementById('fRand').click(); }); await reader(page); await close(page); await E(async () => { const T = BabelTests; T.setPlace(T.BM.sAdd(T.st.floor, 2), T.BM.sAdd(T.st.seg, -5), { b: T.st.recipe.b, df: 2, ds: -5 }); await T.openBookAt({ floor: T.st.floor, seg: T.st.seg, side: 0, shelf: 1, vol: 7 }, { page: 4 }); }); }],
      ['e, the last book', () => E(() => BabelTests.scene('end'))],
      ['m, the middle book', async () => { await E(() => { document.getElementById('bMenu').click(); document.querySelector('#qtMenu [data-qb="mid"]').click(); }); await page.waitForFunction(() => BabelTests.glow.find && BabelTests.glow.find.name === 'mid'); await E(async () => { const c = BabelTests.glow.find; await BabelTests.openBookAt({ floor: c.floor, seg: c.seg, side: c.side, shelf: c.shelf, vol: c.vol }, { page: 0 }); }); }],
      ['g, at a corner of the library', () => E(async () => { const T = BabelTests; await T.quickGo('top', 'low', 0); await T.openBookAt({ floor: T.st.floor, seg: T.st.seg, side: 0, shelf: 2, vol: 800 }, { page: 1 }); })],
      ['w, a book of the front page', async () => { await E(() => BabelFront.frontRead('tortoise', 'en', { start: true })); await reader(page); await E(() => BabelFront.flowPage(3)); }],
      ['w, the same in another language', () => E(() => BabelFront.frontRead('universal', 'de', { start: true }))],
      ['w, volume 2 of a series', async () => { await E(() => BabelFront.frontRead('sv-oz-2', 'en', { start: true })); await reader(page); await E(() => BabelFront.flowPage(3)); await fits(page, sn + ' the reader of a series volume', '#reader'); }],
      ['c, a curiosity', () => E(() => BabelFront.frontRead('empty'))],
      ['f, a short find', () => find(page, 'the clock in the hall had stopped again')],
      ['f, a sentence', () => find(page, SENTENCE)],
      ['f, 150 letters, two lines', () => find(page, LONG150)],
      ['f, odd letters, blank around, page 12', () => find(page, 'Zx9#~ {Q} \\ |^` Þetta \u201cer\u201d 100%', { fPage: 12, fLine: 5, fSur: 'blank' })],
      ['f, walked away from a find', async () => { await find(page, 'and then there were none'); await reader(page); await close(page); await E(async () => { const T = BabelTests; T.setPlace(T.BM.sAdd(T.st.floor, 1), T.st.seg, { b: T.st.recipe.b, df: 1, ds: 0 }); await T.openBookAt({ floor: T.st.floor, seg: T.st.seg, side: 0, shelf: 0, vol: 0 }, { page: 0 }); }); }]];
    for (const [name, make] of KINDS) {
      try {
        await close(page); await make(); await reader(page); await W(page, 600);
        const a = await what(page), line = await shareNow(page, view), toastText = await E(() => document.getElementById('toast').textContent);
        if (sn === '360') len(name, line);
        const b = await opened(view, line), z = await what(b.page);
        ok(`${sn} ${name}: the same place, page and letters in a fresh browser`, same(a, z) && b.first.front && !b.first.three && /A book was shared with you/.test(b.first.t), same(a, z) ? line : { line, page: [a.page, z.page], place: z.place === a.place, head: z.head === a.head, first: b.first });
        ok(`${sn} ${name}: the message says what was copied and how long`, new RegExp('^Code copied: ' + line.length + ' characters').test(toastText), toastText);
        if (name === 'f, a sentence') { ok(`${sn} the passage is marked there too`, await b.page.evaluate(() => document.querySelectorAll('#pageText mark').length > 0)); const tidy = await b.page.evaluate(() => !location.hash); await b.page.goBack().catch(() => {}); await W(b.page, 600); ok(`${sn} the address is tidy again, and Back closes the book`, tidy && await b.page.evaluate(() => document.getElementById('reader').classList.contains('hidden') && !!window.BabelTests)); }
        await b.page.context().close();
      } catch (e) { ok(`${sn} ${name}`, false, e.message.slice(0, 300)); await shot(page, 'fail-' + sn); }
    }
    // old codes, in the address
    await close(page); await find(page, 'an old code still opens'); await reader(page); await W(page, 500);
    let a = await what(page); const old = await E(async () => BabelFront.codeOf(BabelFront.refOf(BabelTests.st.book))); let b = await opened(view, old), z = await what(b.page); ok(`${sn} an old babel: code after #`, same(a, z), old.length + ' characters'); await b.page.context().close();
    // the Use list
    await close(page); await E(() => { const T = BabelTests; T.teleport(T.BM.S(0), T.BM.S(0), 0, null, 300); T.st.pitch = 0.02; }); await W(page, 500); await E(() => BabelTests.interact()); await W(page, 400);
    const acts = await E(() => ({ open: !document.getElementById('actSheet').classList.contains('hidden'), t: document.getElementById('actShare').textContent, said: document.getElementById('actShare').getAttribute('aria-label'), shown: !document.getElementById('actShare').classList.contains('hidden') })); ok(`${sn} Use on a book offers to share it`, acts.open && acts.shown && acts.t === 'Share this book' && /^Share book \d/.test(acts.said), acts);
    await fits(page, `${sn} the Use list`, '#actSheet'); await shot(page, sn + '-use'); await E(() => { window.__clip = null; }); await press(page, view, '#actShare'); await page.waitForFunction(() => window.__clip); const u = await E(() => window.__clip); b = await opened(view, u); z = await what(b.page); ok(`${sn} and the line opens that book`, /,0,\d,300$/.test(z.place) && z.page === 0, [u, z.place]); await b.page.context().close();
    await page.context().close();
  }

  // ---------- Type numbers, a new address in an open page, wrong lines, books without a line (no store) ----------
  if (part('paste')) for (const [sn, view] of SIZES) {
    const page = await fresh(view, APP + '?seed=7&front=1'); await ready(page); const E = (f, a) => page.evaluate(f, a); ok(`${sn} no note without a link`, await E(() => !document.getElementById('shNote'))); await goIn(page);
    await E(() => BabelTests.openBookAt({ floor: BabelTests.BM.S(5), seg: BabelTests.BM.S(-7), side: 1, shelf: 4, vol: 44 }, { page: 30 })); await reader(page); const a = await what(page), line = await shareNow(page, view); await close(page);
    const type = async v => { await E(() => BabelTests.teleport(BabelTests.BM.S(0), BabelTests.BM.S(0), 0, null, 5)); await E(() => { document.getElementById('bMap').click(); document.getElementById('mGoTo').click(); document.getElementById('gCode').value = ''; }); await page.fill('#gCode', v); await press(page, view, '#gGo'); };
    for (const [n, v] of [['the code, in small letters with spaces', ' ' + line.toLowerCase().replace(/-/g, ' ')], ['a link', 'https://example.github.io/x/#' + line]]) { await type(v); await reader(page); await W(page, 300); const z = await what(page); ok(`${sn} Type numbers takes ${n}`, same(a, z), v); await close(page); }
    const wrong = line.slice(0, 2) + (line[2] === '7' ? '8' : '7') + line.slice(3); await type(wrong); await W(page, 800); const msg = await E(() => document.getElementById('gMsg').textContent); ok(`${sn} a wrong character is told plainly`, /^That is not a share code or a place code/.test(msg), msg); await close(page);
    await E(h => { location.hash = h; }, line); await page.waitForSelector('#shNote button'); ok(`${sn} a link opened in the running page brings the first screen and the note`, await E(() => FP.on && !document.getElementById('fh').classList.contains('hidden'))); await fits(page, `${sn} the note`, '#shNote'); await shot(page, sn + '-note');
    await press(page, view, '#shNote button'); await reader(page); await W(page, 300); let z = await what(page); ok(`${sn} and one tap opens it`, same(a, z), [z.page, a.page]); await fits(page, `${sn} the reader's top`, '#reader .sh-head'); await shot(page, sn + '-reader'); await close(page);
    await E(h => { location.hash = h; }, wrong); await page.waitForSelector('#shNote button'); let t = await E(() => document.getElementById('shNote').textContent); ok(`${sn} a wrong link: a plain message`, /This link does not open/.test(t), t); await fits(page, `${sn} that message`, '#shNote'); await shot(page, sn + '-wrong'); await press(page, view, '#shNote button'); ok(`${sn} and it closes`, await E(() => !document.getElementById('shNote')));
    const bad = await fresh(view, APP + '?seed=7&front=1#zzzz'); await ready(bad); ok(`${sn} a page opened with a broken link is whole, and says so`, await bad.evaluate(() => /does not open/.test(document.getElementById('shNote').textContent) && FP.ready && document.getElementById('errbar').classList.contains('hidden') && !!document.querySelector('#fhSlips .slip'))); await bad.context().close();
    await goIn(page); await close(page); await E(() => BabelTests.openBookAt({ floor: BabelTests.BM.S(0), seg: BabelTests.BM.S(0), side: 0, shelf: 0, vol: 1 }, { page: 0 })); await reader(page);
    for (const [n, set, why] of [['a huge place', () => { BabelTests.st.book.recipe = { b: { k: 'h', id: 'x' }, df: 0, ds: 0 }; }, /far too long/], ['a text of your own', () => { BabelTests.st.book.recipe = { b: { k: 'w', id: 'own1', lang: '' }, df: 0, ds: 0 }; }, /only on this device/], ['a passage not kept', () => { BabelTests.st.book.recipe = { b: { k: 'f', t: '', big: true }, df: 0, ds: 0 }; }, /too long/]]) {
      await E(set); await E(() => { window.__clip = null; }); await press(page, view, '#rShare'); await askShown(page); const q = await E(() => [document.getElementById('askText').textContent, document.getElementById('askYes').textContent, window.__clip]); ok(`${sn} ${n}: says why, offers the number`, why.test(q[0]) && q[1] === 'Show its number' && !q[2], q[0]); await fits(page, `${sn} ${n}: the question`, '#askSheet'); await press(page, view, '#askNo');
    }
    await press(page, view, '#rShare'); await askShown(page); await press(page, view, '#askYes'); await page.waitForFunction(() => !document.getElementById('numSave').disabled); ok(`${sn} its number can be saved`, await E(() => /^1 digits/.test(document.getElementById('numInfo').textContent)), await E(() => document.getElementById('numInfo').textContent)); await close(page);
    await find(page, Array.from({ length: 60 }, (_, i) => 'Item ' + i * 7919 % 1009 + ' qz' + i).join(', ')); await reader(page); await W(page, 500); await press(page, view, '#rShare'); await askShown(page); t = await askText(page); ok(`${sn} without a store a very long passage says why`, /characters long, because of the passage/.test(t), t); await press(page, view, '#askNo'); await close(page);
    await E(() => BabelFront.frontRead('bottle', 'en', { start: true })); await reader(page); await E(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('blocked')); document.execCommand = () => false; }); await press(page, view, '#rShare'); await askShown(page); ok(`${sn} copying blocked: the line is there to copy by hand`, await E(() => /^[2-9A-Z-]{9,}$/.test(document.getElementById('askIn').value)), await E(() => document.getElementById('askIn').value)); await press(page, view, '#askYes');
    if (view.hasTouch) { await E(() => { navigator.share = async d => { window.__shared = d; }; }); await press(page, view, '#rShare'); await W(page, 800); ok(`${sn} a phone with its own share sheet gets the line`, await E(() => window.__shared && /^[2-9A-Z-]{9,}$/.test(window.__shared.text) && /shared: \d+ characters/.test(document.getElementById('toast').textContent)), await E(() => window.__shared)); }
    await page.context().close();
  }

  // ---------- the public site: a link ----------
  if (part('site')) {
    cp.execFileSync('python3', [path.join(ROOT, 'build.py'), '--site', OUT, '--store', ''], { stdio: 'inherit' });
    for (const [sn, view] of SIZES) {
      const page = await fresh(view, SITE + '?seed=7&front=books'); await ready(page); await page.evaluate(() => FP.pick('A', 'tortoise', true)); await press(page, view, '#fpA .rd'); await reader(page); await W(page, 500);
      const text = p => p.evaluate(() => ({ t: document.getElementById('rTitle').textContent, where: document.getElementById('rWhere').textContent, x: document.getElementById('flowText').textContent.slice(0, 400) })), a = await text(page), link = await shareNow(page, view), t = await page.evaluate(() => document.getElementById('toast').textContent);
      ok(`${sn} public site: Share copies a link to the page`, link.startsWith(SITE + '#') && t.startsWith('Link copied: ' + link.length + ' characters'), link); if (sn === '360') len('link to a front-page book', link, true);
      const b = await fresh(view, link); await b.waitForSelector('#shNote button'); await shot(b, sn + '-site-note'); await fits(b, `${sn} the note on the public page`, '#shNote'); await press(b, view, '#shNote button'); await reader(b); await W(b, 500); const z = await text(b); ok(`${sn} the link opens the same book in a fresh browser`, z.t === a.t && z.where === a.where && z.x === a.x, z.where); await b.context().close(); await page.context().close();
    }
  }

  // ---------- the store (on the hosted dev page, which has the hooks for tests) ----------
  if (part('store')) {
    cp.execFileSync('python3', [path.join(ROOT, 'build.py'), '--site', OUT, '--store', STORE], { stdio: 'inherit' }); cp.execFileSync('python3', [path.join(ROOT, 'build.py'), APPSTORE, '--store', STORE], { stdio: 'inherit' });
    const DEV = SITE + 'dev/?seed=7&front=1', THERE = SITE + 'dev/?seed=11&front=1';
    for (const [sn, view] of SIZES) {
      store.kept.clear(); store.mode = '';
      const page = await fresh(view, DEV); await ready(page); const E = (f, a) => page.evaluate(f, a); await goIn(page);
      const round = async (name, line) => { const a = await what(page), b = await opened(view, line, THERE), z = await what(b.page); ok(`${sn} ${name}: the same place, page and letters in a fresh browser`, same(a, z), same(a, z) ? line : { line, page: [a.page, z.page], place: z.place === a.place, head: z.head === a.head }); return b.page; };
      let n = store.posts.length; await find(page, SENTENCE); await reader(page); await W(page, 500); let line = await shareNow(page, view); ok(`${sn} a sentence stays inside the link, the store is not used`, store.posts.length === n && line.startsWith(SITE + '#') && !line.includes('~'), line); await close(page);
      const two = SENTENCE + ' ' + LONG150 + ' Bring the blue umbrella, the old map, and whatever is left of the bread.';
      n = store.posts.length; await find(page, two); await reader(page); await W(page, 500); line = await shareNow(page, view); ok(`${sn} a long passage goes to the store: a short link`, store.posts.length === n + 1 && /#~[2-9A-Z]{7,}~[2-9A-Z]+$/.test(line), line); if (sn === '360') len('store: a passage of ' + two.length + ' letters', line, true);
      let b = await round('long passage', line); ok(`${sn} and marked there`, await b.evaluate(() => document.querySelectorAll('#pageText mark').length > 0)); await b.context().close();
      n = store.gets; store.mode = 'full'; let c = await fresh(view, THERE + '#' + line.split('#')[1]); await c.waitForFunction(() => /store is full/.test((document.getElementById('shNote') || {}).textContent || '')); ok(`${sn} opening: a full store is said plainly, with Try again`, await c.evaluate(() => /Try again/.test(document.querySelector('#shNote button').textContent))); await fits(c, `${sn} that message`, '#shNote'); await c.context().close();
      store.mode = 'offline'; c = await fresh(view, THERE + '#' + line.split('#')[1]); await c.waitForFunction(() => /Check the connection/.test((document.getElementById('shNote') || {}).textContent || '')); ok(`${sn} opening: no connection is said plainly`, true); await shot(c, sn + '-offline'); await ready(c); store.mode = ''; await press(c, view, '#shNote button'); await reader(c); ok(`${sn} and Try again opens it once there is one`, true); await c.context().close();
      store.mode = 'missing'; c = await fresh(view, THERE + '#~K7QM2XAB~' + line.split('~')[2]); await c.waitForFunction(() => /may need a minute/.test((document.getElementById('shNote') || {}).textContent || '')); ok(`${sn} opening: an unknown link says a new one may need a minute, with Try again`, await c.evaluate(() => /Try again/.test(document.querySelector('#shNote button').textContent))); await c.context().close();
      store.mode = 'full'; await E(() => { window.__clip = null; }); await press(page, view, '#rShare'); await askShown(page); let t = await askText(page); ok(`${sn} sharing a long one into a full store says so`, /store is full/.test(t), t); await press(page, view, '#askNo'); store.mode = ''; await close(page);
      // longer than what is kept for a search
      const big = Array.from({ length: 9000 }, (_, i) => 'line ' + i + ' of ' + (i * 7919 % 10007)).join('\n'); await find(page, big); await reader(page); await W(page, 800); n = store.posts.length; line = await shareNow(page, view); ok(`${sn} a text of ${big.length} letters (not kept by the search) can be shared`, store.posts.length === n + 1 && line.includes('#~'), [line, store.posts[n]]);
      b = await round('very long passage', line); await b.context().close(); await close(page);
      // a huge place: a book gone to by its number
      await E(() => { document.getElementById('fRand').click(); }); await reader(page); await W(page, 500); await E(() => { window.__clip = null; document.querySelector('#rWhere button[data-bn]').click(); }); await page.waitForFunction(() => !document.getElementById('numCopy').disabled); await E(() => document.getElementById('numCopy').click()); await page.waitForFunction(() => window.__clip && window.__clip.length > 2e6); await close(page);
      await E(() => BabelNumber.go(window.__clip, 6)); await reader(page); await W(page, 800); ok(`${sn} a book gone to by its number is a huge place`, await E(() => (BabelTests.st.book.recipe || BabelTests.st.book.c.r).b.k === 'h'));
      n = store.posts.length; line = await shareNow(page, view); const id = line.split('~')[1]; ok(`${sn} the huge place: its segment is kept (1.1 MB), the link stays short`, store.posts.length === n + 1 && store.posts[n] > 1050000 && store.posts[n] < 1300000 && line.length < SITE.length + 50, [line.length - SITE.length - 1, store.posts[n]]); if (sn === '360') len('store: a huge place', line, true);
      b = await round('huge place', line); await b.evaluate(() => { window.__clip = null; }); n = store.posts.length; const again = await shareNow(b, view); ok(`${sn} shared on from there: the same entry`, again.split('~')[1] === id, again); await b.context().close(); await close(page);
      await E(async () => { const g = BabelTests.glow.find; await BabelTests.openBookAt({ floor: g.floor, seg: g.seg, side: 1 - g.side, shelf: 7, vol: 1234 }, { page: 2 }); }); await reader(page); await W(page, 500); n = store.posts.length; line = await shareNow(page, view); ok(`${sn} another book of that segment: nothing new is saved`, store.posts.length === n && line.split('~')[1] === id, line); b = await round('same segment', line); await b.context().close(); await close(page);
      await E(async () => { const T = BabelTests; const r = T.st.recipe; T.setPlace(T.BM.sAdd(T.st.floor, -3), T.BM.sAdd(T.st.seg, 8), { b: r.b, df: (r.df || 0) - 3, ds: (r.ds || 0) + 8 }); await T.openBookAt({ floor: T.st.floor, seg: T.st.seg, side: 0, shelf: 2, vol: 2 }, { page: 0 }); });
      await reader(page); await W(page, 500); n = store.posts.length; line = await shareNow(page, view); ok(`${sn} a segment nearby: the same entry, with steps`, store.posts.length === n && line.split('~')[1] === id, line); b = await round('segment nearby', line); await b.context().close(); await close(page);
      // a text of one's own
      await E(() => BabelFront.frontShow('books')); await E(() => FP.pick('A', 'new', true)); await press(page, view, '#fpA .rd'); await page.fill('#ownTitle', 'A private text'); await page.fill('#ownText', 'Chapter 1\n\nOnly I have read this, until now. The caf\u00e9 was closed.\n\nChapter 2\n\nThe end.'); await press(page, view, '#ownGo'); await page.waitForSelector('#placeSheet:not(.hidden)'); await press(page, view, '#plNext'); await press(page, view, '#plTrue'); await page.waitForFunction(() => FP.own.length === 1 && FP.own[0].where);
      await E(() => BabelFront.frontRead(FP.own[0].id, '', { start: true })); await reader(page); await W(page, 500); n = store.posts.length; await press(page, view, '#rShare'); await askShown(page); t = await askText(page); ok(`${sn} your own text: asks first, in plain words`, /put online, where anyone with the link can read it/.test(t) && store.posts.length === n, t); await fits(page, `${sn} that question`, '#askSheet'); await shot(page, sn + '-own'); await press(page, view, '#askNo'); await W(page, 500); ok(`${sn} Keep it here: nothing is sent`, store.posts.length === n);
      await E(() => { window.__clip = null; }); await press(page, view, '#rShare'); await askShown(page); await press(page, view, '#askYes'); await page.waitForFunction(() => window.__clip); line = await E(() => window.__clip); ok(`${sn} Put it online: a short link`, store.posts.length === n + 1 && line.includes('#~'), line); if (sn === '360') len('store: a text of your own', line, true);
      b = await round('your own text', line); ok(`${sn} with its title and its real letters`, await b.evaluate(() => document.getElementById('rTitle').textContent === 'A private text' && /caf\u00e9 was closed/.test(document.getElementById('flowText').textContent) && FP.own.length === 0)); n = store.posts.length; const on = await shareNow(b, view); ok(`${sn} and it can be shared on without saving it again`, store.posts.length === n && on.split('~')[1] === line.split('~')[1], on); await b.context().close(); await close(page);
      await page.context().close();
      // inside an app there is no saving
      const app = await fresh(view, APP + '?seed=7&front=1&withstore'); await ready(app); await goIn(app); n = store.posts.length; await find(app, two); await reader(app); await W(app, 500); await press(app, view, '#rShare'); await askShown(app); t = await askText(app); ok(`${sn} not on the public site: the plain message, nothing sent`, /because of the passage/.test(t) && store.posts.length === n, t); await app.context().close();
    }
  }
  console.log('\nlengths: characters of the code (no dashes, no address) / of the whole line as handed on'); for (const [n, c, l] of lengths) console.log('  ' + String(c).padStart(4) + ' ' + String(l).padStart(4) + '  ' + n);
  ok('nothing else asked from the network', !outside.filter(u => !/fonts\.|github/.test(u)).length, outside.slice(0, 3));
  ok('0 console errors', errors.length === 0, errors.slice(0, 4)); await browser.close(); if (mf) await mf.dispose(); console.log(fails ? fails + ' FAILED' : 'ALL PASS', Math.round((Date.now() - t0) / 1000) + ' s'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(2); });
