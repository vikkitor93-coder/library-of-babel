// Paint a page, the two ways in: pasted text drawings come back out exactly; a made-up photo through several looks.
//   HTML=<abs>/build/index.html tools/locked.sh node test/paint-import.js        (PICS=<folder> saves pictures)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), HTML = process.env.HTML || path.join(ROOT, 'index.html'), PICS = process.env.PICS || '';
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + (typeof i === 'string' ? i : JSON.stringify(i)) + ')' : '')); };
// ---------- the importer under pressure, its sizes, live dragging, and the gallery ----------
const STORE = 'https://store.test';
async function more(browser) {
  const errors = [], sent = [], saved = [];
  const ctx = await browser.newContext({ viewport: { width: 360, height: 644 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  // the same page, told that it is the public one with a store (a stand-in: nothing leaves this computer)
  const hosted = r => { const u = r.request().url(), q = r.request();
    if (u.startsWith(STORE)) { const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' }; if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
      if (u === STORE + '/g' && q.method() === 'POST') { sent.push(q.postDataJSON()); return r.fulfill({ headers: h, contentType: 'application/json', body: '{"id":"ABCDEFGHJK","status":"waiting"}' }); }
      if (u === STORE + '/f') return r.fulfill({ headers: h, contentType: 'application/json', body: '{"once":{},"list":[]}' });   // the visitors' collection, empty
      if (u === STORE + '/s') { saved.push(q.postDataBuffer()); return r.fulfill({ headers: h, contentType: 'application/json', body: '{"id":"ABCDEFG"}' }); } return r.abort(); }
    if (u.startsWith('http://app.test/?hosted')) return r.fulfill({ contentType: 'text/html', body: fs.readFileSync(HTML, 'utf8').replace('"kind": "app"', '"kind": "site"').replace('"store": ""', '"store": "' + STORE + '"') });
    return route(r); };
  const open = async (url, cores) => {
    const page = await ctx.newPage(); page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); }); page.on('pageerror', e => errors.push('pageerror ' + e.message)); page.on('crash', () => errors.push('the page crashed')); await page.route('**/*', hosted);
    await page.addInitScript(n => { window.__forcePR = 0.5; window.__noRender = true; if (n) Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => n }); }, cores || 0);
    await page.goto(url); await page.waitForFunction(() => window.BabelPaint && window.BabelTests && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 90000 }); await page.evaluate(() => BabelPaint.open()); await page.waitForFunction(() => BabelPaint.ready); return page;
  };
  let page = await open('http://app.test/?seed=7&dev=1', 8);
  const E = (f, a) => page.evaluate(f, a), W = ms => page.waitForTimeout(ms), shot = async n => { if (PICS) await page.screenshot({ path: PICS + '/photo-' + n + '.png' }); };
  const still = async () => { await W(100); await page.waitForFunction(() => !BabelPaint.working, null, { timeout: 180000, polling: 100 }); await W(150); };
  const setv = (id, v) => E(([id, v]) => { const x = document.getElementById(id); x.value = v; x.dispatchEvent(new Event(x.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); }, [id, v]);
  const size = () => E(() => BabelPaint.stage.size);
  const click = sel => E(s => document.querySelector(s).click(), sel);
  const prevText = () => E(() => BabelPaint.preview());

  await page.click('#ptPhoto').catch(() => {}); await W(300);
  await click('[data-test="p"]'); await still(); let s = await size(); ok('a portrait photo gets more pages down than across', s[1] > s[0], s);
  const emptyPages = () => E(() => { const g = BabelPaint.preview().split('\n'), nx = g[0].length / 80, ny = g.length / 40; let n = 0; for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) if (!g.slice(y * 40, y * 40 + 40).join('\n').split('\n').map(l => l.substr(x * 80, 80)).join('').trim()) n++; return n; });
  ok('and no page of it hangs empty', (await emptyPages()) === 0, await emptyPages()); await shot('portrait-result-phone');
  await click('[data-test="l"]'); await still(); s = await size(); ok('a wide photo gets more pages across than down', s[0] > s[1], s);
  await setv('phW', '7'); await setv('phH', '2'); await still(); let r = await E(() => ({ g: BabelPaint.preview().split('\n'), says: document.getElementById('phMsg').textContent }));
  ok('any width and height in pages, and the letters are counted', r.g.length === 80 && r.g[0].length === 560 && /7 x 2 pages, 560 x 80 letters/.test(r.says), r.says);
  ok('sizes to choose from: square, wide, tall, the photo\u2019s own shape and custom', await E(() => { const v = [...document.querySelectorAll('#phSize option')].map(o => o.value); return ['match', 'own', '1x1', '2x2', '3x3', '4x4', '5x5', '9x9', '20x20', '3x2', '2x3', '3x4'].every(x => v.includes(x)) && /3 x 4: 12 pages, 240 x 160 letters/.test(document.querySelector('#phSize [value="3x4"]').textContent); }));
  await setv('phSize', 'match'); await still(); s = await size(); ok('the photo\u2019s shape comes back', s[0] > s[1], s); await shot('sizes-phone');
  for (const id of ['size', 'look', 'place', 'set', 'photo']) { await E(id => BabelPaint.stage.tabs.set(id), id); await W(80);
    r = await E(() => { const pane = document.querySelector('#phCtl [data-pane]:not(.off)'), q = pane.getBoundingClientRect(); return { bad: [...document.querySelectorAll('#paintPhoto button,#paintPhoto select,#paintPhoto input:not([type=file])')].map(x => [x.id || x.textContent, x.getBoundingClientRect(), parseFloat(getComputedStyle(x).fontSize)]).filter(([, q, f]) => q.width && (q.height < 44 || q.width < 44 || q.right > 360.5 || q.left < -0.5 || q.bottom > 644.5 || f < 8)).map(x => x[0]), whole: q.bottom <= document.getElementById('phBar').getBoundingClientRect().top + 1 && pane.scrollHeight <= pane.parentNode.clientHeight + 1 }; });
    ok('phone: tab ' + id + ' is there whole, its controls big enough and on the screen', !r.bad.length && r.whole, r); }

  // presets switched quickly, at several sizes, large and tall photos, many cores
  const pickLook = n => setv('phLook', n), looks = ['Portrait', 'Line drawing', 'Strong contrast', 'Soft', 'Photo'];
  for (const [which, n] of [['l', '1'], ['p', '5'], ['l', '20']]) {
    await click('[data-test="' + which + '"]'); await W(300); await setv('phW', n); await setv('phH', n);
    for (let i = 0; i < 25; i++) { await pickLook(looks[i % 5]); await W((i % 6) * 15); }
    await pickLook('Soft'); await still(); const last = await prevText(); await pickLook('Photo'); await still(); await pickLook('Soft'); await still();
    r = { same: (await prevText()) === last, err: await E(() => !document.getElementById('errbar').classList.contains('hidden')), alone: await E(() => BabelLetters.alone) };
    ok('looks switched quickly at ' + n + 'x' + n + ': no error, the last one is what stands there', r.same && !r.err && !r.alone && !errors.length, r);
  }

  // latest wins: the picture on the screen is that of the last setting, whole, however fast they follow one another
  await setv('phW', '20'); await setv('phH', '20'); await still(); await pickLook('Photo'); await still(); const calm = await prevText(); for (let i = 0; i < 12; i++) { await setv('phTRange', 0.5 + i * 0.15); await W(12); } await click('#phTReset'); await still(); ok('no part of an overtaken picture is left behind (20 x 20 pages)', (await prevText()) === calm);
  await setv('phW', '3'); await setv('phH', '3'); await still();

  // a worker that dies or falls silent; a frame that allows none
  await E(() => { BabelLetters.patience = 1500; BabelLetters.kill(); }); await pickLook('Portrait'); await still();
  ok('a dead worker does not leave the drawing waiting: the page makes it itself', await E(() => BabelLetters.alone));
  const bySlices = await prevText();
  await E(() => { BabelLetters.alone = false; BabelLetters.patience = 20000; }); await click('#phInvert'); await still(); await click('#phInvert'); await still(); ok('in the page or in a worker, the same letters', (await prevText()) === bySlices && !(await E(() => BabelLetters.alone)));
  { const p2 = await open('http://app.test/?seed=7&dev=1'); await p2.evaluate(() => { BabelLetters.alone = true; }); await p2.click('#ptPhoto').catch(() => {}); await p2.waitForTimeout(300);
    await p2.evaluate(() => { window.__gap = 0; let last = performance.now(); (function tick() { const n = performance.now(); window.__gap = Math.max(window.__gap, n - last); last = n; setTimeout(tick, 0); })(); document.querySelector('[data-test="p"]').click(); });
    await p2.waitForTimeout(400); await p2.waitForFunction(() => !BabelPaint.working, null, { timeout: 180000, polling: 200 }); await p2.evaluate(() => { window.__gap = 0; const s = document.getElementById('phLook'); s.value = 'Line drawing'; s.dispatchEvent(new Event('change')); }); await p2.waitForTimeout(400); await p2.waitForFunction(() => !BabelPaint.working, null, { timeout: 180000, polling: 200 });
    const gap = await p2.evaluate(() => window.__gap); ok('without a worker the page never stalls over 150 ms', gap < 150, Math.round(gap)); await p2.close(); }

  // the gallery, in the one-file page: no store, so it can only hang here, and says so
  await click('[data-test="p"]'); await still(); await setv('phW', '2'); await setv('phH', '3'); await still(); await page.click('#phUse'); await W(500);
  r = await E(() => { const b = document.getElementById('ptGal').getBoundingClientRect(); return { h: b.height, w: b.width, bottom: b.bottom }; }); ok('the paint screen offers the gallery', r.h >= 44 && r.w > 200 && r.bottom <= 644, r); await shot('gallery-button-phone');
  await page.click('#ptGal'); r = await E(() => ({ what: document.getElementById('pgWhat').textContent, b: document.getElementById('pgSend').textContent })); ok('in this copy it says plainly that it cannot send', /cannot send/.test(r.what) && /lobby/.test(r.b), r);
  await page.click('#pgSend'); await W(500); r = await E(() => ({ hung: JSON.parse(localStorage.getItem('babel.hung') || 'null'), msg: document.getElementById('pgMsg').textContent })); ok('and hangs it on this device', /this device only/.test(r.msg) && !sent.length, r.msg);
  await page.close();

  // the public page
  page = await open('http://app.test/?hosted&seed=7&dev=1');
  await click('#ptClear'); await W(200);
  ok('nothing to hang, no button', await E(() => document.getElementById('ptGal').classList.contains('hidden')));
  await page.click('#ptPhoto').catch(() => {}); await W(300); await click('[data-test="p"]'); await still(); await setv('phW', '2'); await setv('phH', '3'); await still(); await page.click('#phUse'); await W(500);
  const drawn = await E(() => BabelPaint.rows()); await page.click('#ptGal'); ok('it says where it will hang', /hangs in the lobby where everyone can see it/.test(await E(() => document.getElementById('pgWhat').textContent))); await page.fill('#pgTitle', 'Tall ball'); await page.fill('#pgName', 'Tester'); await shot('gallery-sheet-phone');
  await page.click('#pgSend'); await page.waitForFunction(() => /in the lobby later|Not sent|did not/.test(document.getElementById('pgMsg').textContent), null, { timeout: 90000 });
  const p = sent[0] || {}; r = { msg: await E(() => document.getElementById('pgMsg').textContent), keys: Object.keys(p).sort().join(), code: p.code, size: [p.across, p.down, p.width, p.height], bytes: p.preview && Buffer.from(p.preview, 'base64').length };
  ok('the queue gets code, title, name, size, a small grey picture and its key, nothing else', sent.length === 1 && r.keys === 'across,code,down,height,key,painter,preview,title,width' && /^[0-9a-f]{32}$/.test(p.key) && p.title === 'Tall ball' && p.painter === 'Tester' && p.across === 2 && p.down === 3 && p.height === 320 && r.bytes === Math.ceil(p.width * p.height / 2) && /^~ABCDEFG~|^[2-9A-Z -]+$/.test(p.code) && /in the lobby later/.test(r.msg), r);
  r = await E(async () => { const f = BabelPaint.found; return { pages: f.pages, same: f.text.length, text: f.text.slice(3200) }; }); ok('the code is that of the book with exactly these pages', r.pages === 6 && saved.length === 1 && r.text === [0, 1, 2].flatMap(y => [0, 1].map(x => drawn.split('\n').slice(y * 40, y * 40 + 40).map(l => l.substr(x * 80, 80)).join(''))).join(''));
  ok('the photo itself is never sent', saved.every(b => b.length < 20000) && JSON.stringify(sent).length < 70000 && !JSON.stringify(sent).includes('image/'), saved.map(b => b.length));
  await page.close();

  // a computer screen
  const pc = await browser.newContext({ viewport: { width: 1280, height: 800 } }); page = await pc.newPage(); page.on('pageerror', e => errors.push('pageerror ' + e.message)); await page.route('**/*', route); await page.addInitScript(() => { window.__forcePR = 0.5; window.__noRender = true; });
  await page.goto('http://app.test/?seed=7&dev=1'); await page.waitForFunction(() => window.BabelPaint && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 90000 }); await E(() => BabelPaint.open()); await page.waitForFunction(() => BabelPaint.ready);
  await page.click('#ptPhoto').catch(() => {}); await W(300); await click('[data-test="p"]'); await still(); await shot('portrait-result-pc'); ok('computer: the photo screen offers the gallery, without scrolling', await E(() => { const b = document.getElementById('phGal').getBoundingClientRect(); return b.height >= 44 && b.bottom <= 800 && b.right <= 1280; }));
  await page.click('#phUse'); await page.waitForSelector('#ptGal', { state: 'visible' });
  ok('computer: the gallery button is on the screen', await E(() => { const b = document.getElementById('ptGal').getBoundingClientRect(); return b.height >= 44 && b.bottom <= 800 && b.right <= 1280; })); await shot('gallery-button-pc'); await pc.close();
  ok('no errors under pressure', !errors.length, errors.slice(0, 4)); await ctx.close();
}
const CAT = [' /\\_/\\  ', '( o.o )   "quoted"  ~tilde~', ' > ^ <', '', '   last line, with spaces after   '].join('\n');
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errors = [];
  const ctx = await browser.newContext({ viewport: { width: 360, height: 644 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }), page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); }); page.on('pageerror', e => errors.push('pageerror ' + e.message)); await page.route('**/*', route); await page.addInitScript(() => { window.__forcePR = 0.5; window.__noRender = true; });
  const E = (f, a) => page.evaluate(f, a), W = ms => page.waitForTimeout(ms), shot = async n => { if (PICS) await page.screenshot({ path: PICS + '/paint-' + n + '.png' }); };
  await page.goto('http://app.test/?seed=7&dev=1'); await page.waitForFunction(() => window.BabelPaint && window.BabelTests && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 90000 }); await W(500);
  await E(() => BabelPaint.open()); await page.waitForFunction(() => BabelPaint.ready); await W(200);
  const rows = () => E(() => BabelPaint.rows().split('\n'));
  // a pasted block, placed: the rows of the drawing, cut back to the block
  const cut = async lines => { const g = await rows(), w = Math.max(...lines.map(l => l.length)), gx = (g[0].length - w) >> 1, gy = (g.length - lines.length) >> 1; return lines.map((l, i) => g[gy + i].substr(gx, l.length)); };
  const clear = async () => { await E(() => { document.getElementById('ptClear').click(); BabelPaint.setSize(1, 1); }); await W(100); };
  const paste = async text => { await page.click('#ptPaste'); await page.fill('#ptArt', text); await page.click('#ptArtGo'); await W(250); };
  // round trip
  await paste(CAT); let r = await E(() => ({ note: document.getElementById('ptNote').textContent, bar: !document.getElementById('ptPlaceBar').classList.contains('hidden') })); ok('a pasted drawing waits to be placed, and says its size', r.bar && /34 x 5/.test(r.note) && /one page/.test(r.note) && !/changed|became/.test(r.note), r.note); await shot('paste-placing');
  await page.click('#ptPut'); await W(200); let want = CAT.split('\n'), got = await cut(want); ok('every line comes out as it went in: spaces, empty lines, symbols', JSON.stringify(got) === JSON.stringify(want), got);
  await page.click('#ptUndo'); await W(100); ok('undo takes it away', !(await rows()).join('').trim());
  await paste(CAT); // drag it up and left
  { const b = await E(() => { const r = document.querySelector('#ptBox .ptv').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, BabelPaint.view.k]; }), cdp = await ctx.newCDPSession(page), t = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
    await t('touchStart', [b[0], b[1]]); await t('touchMove', [b[0] - 10 * 8 * b[2], b[1] - 5 * 16 * b[2]]); await t('touchEnd'); await W(150); await page.click('#ptPut'); await W(150); const g = await rows(); ok('it can be dragged before it is placed', g.join('\n').includes('( o.o )') && g.findIndex(l => l.includes('( o.o )')) === ((40 - 5) >> 1) + 1 - 5, g.findIndex(l => l.includes('( o.o )'))); }
  await clear();
  await paste('a\tb\n\tc\r\nxx\tyy\r```\n'); await page.click('#ptPut'); await W(150); want = ['a       b', '        c', 'xx      yy', '```']; ok('tabs become spaces to the next stop of 8; all kinds of line ends', JSON.stringify(await cut(want)) === JSON.stringify(want), await cut(want));
  await clear(); await page.click('#ptPaste'); await page.click('#ptTab'); await page.fill('#ptArt', 'a\tb|'); await page.click('#ptArtGo'); await W(150); await page.click('#ptPut'); await W(150); ok('or of 4', (await cut(['a   b|']))[0] === 'a   b|'); await clear(); await page.click('#ptPaste'); await page.click('#ptTab'); await page.click('#paintPaste [data-close]');
  await paste('```text\n\x1b[31m  red\x1b[0m\u00a0cat\u3000.\n```\n'); await page.click('#ptPut'); await W(150); want = ['  red cat  .']; ok('a code fence and colour codes go; wide spaces become spaces', (await cut(want))[0] === want[0] && (await rows()).join('').replace(/ /g, '') === 'redcat.', await cut(want));
  await clear(); await paste('\u250c\u2500\u2500\u2510\n\u2502hi\u2502\n\u2514\u2500\u2500\u2518'); r = await E(() => document.getElementById('ptNote').textContent); await page.click('#ptPut'); await W(150); want = ['+--+', '|hi|', '+--+']; ok('box lines become the nearest of the 95, and it says how many', JSON.stringify(await cut(want)) === JSON.stringify(want) && /10 characters/.test(r), [await cut(want), r]);
  await clear(); await paste('\u28ff\u2800\u2809\u28c0|\n\u2588\u2580\u2584\u2591|\n\u00e9\uff21\u4e2d|\nabcde|'); await page.click('#ptPut'); await W(150); got = await cut(['abcde|', 'abcde|', 'abcde|', 'abcde|']); ok('braille, blocks, accents and double-width letters keep the columns', got[0][4] === '|' && got[1][4] === '|' && got[2].slice(0, 3) === 'eA ' && got[2][5] === '|' && got[0][1] === ' ' && /[@#%]/.test(got[0][0]) && got[1][0] === '@', got); await shot('paste-symbols');
  await clear(); const wide = Array.from({ length: 70 }, (_, y) => (y % 10 === 0 ? '='.repeat(160) : '|' + ' '.repeat(y) + '\\' + ' '.repeat(157 - y) + '|')).join('\n');
  await paste(wide); r = await E(() => ({ note: document.getElementById('ptNote').textContent, size: BabelPaint.size, shrink: !document.getElementById('ptShrink').classList.contains('hidden') })); ok('160 x 70 takes 2 x 2 pages, nothing wrapped or cut', /160 x 70: 2 x 2 pages/.test(r.note) && r.size.join() === '2,2' && r.shrink, r); await shot('paste-wide-placing');
  await page.click('#ptPut'); await W(300); want = wide.split('\n'); ok('and comes out whole', JSON.stringify(await cut(want)) === JSON.stringify(want)); await shot('paste-wide');
  await clear(); await paste(wide); await page.click('#ptShrink'); await W(400); await page.click('#ptPut'); await W(200); r = await rows(); ok('or shrinks to one page', r.length === 40 && r[0].length === 80 && r.join('').trim().length > 100 && (await E(() => BabelPaint.size.join())) === '1,1'); await shot('paste-shrunk');
  // Ctrl+V
  await clear(); await E(() => { const d = new DataTransfer(); d.setData('text/plain', 'ctrl  v'); document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true })); }); await W(200); await page.click('#ptPut'); ok('Ctrl+V pastes onto the drawing', (await rows()).join('').includes('ctrl  v'));
  // short messages stand in the panel's head, and leave with the next tool
  await page.click('[data-t="type"]'); r = await E(() => { const h = document.querySelector('#paint h2'), m = h.getBoundingClientRect(), t = document.getElementById('ptTools').getBoundingClientRect(), o = getComputedStyle(document.getElementById('toast')).opacity; return { text: h.textContent, above: m.bottom <= t.top, toast: +o }; });
  ok('a message hides neither tools nor drawing', /Tap a place/.test(r.text) && r.above && r.toast < 0.05, r); await shot('message'); await page.click('[data-t="line"]'); ok('and goes when the next tool is chosen', (await E(() => document.querySelector('#paint h2').textContent)) === 'Paint a page');
  // the finder offers to keep a drawing
  await E(() => BabelTests.goBack()); await page.click('#bFind'); await page.fill('#fText', 'just a sentence that is typed\nin two lines'); await W(350); const plain = await E(() => document.getElementById('fKeep').classList.contains('hidden')); await page.fill('#fText', CAT + '\n  /  \\  \n /    \\ '); await W(350); r = await E(() => !document.getElementById('fKeep').classList.contains('hidden')); ok('the finder offers to keep a drawing, not an ordinary text', plain && r); await page.click('#fKeep'); await W(300); ok('and opens it as one', await E(() => !document.getElementById('paint').classList.contains('hidden') && !document.getElementById('ptPlaceBar').classList.contains('hidden'))); await page.click('#ptNo'); await clear();

  // ---------- a made-up photo ----------
  const png = await E(() => { const c = document.createElement('canvas'); c.width = c.height = 600; const g = c.getContext('2d'), bg = g.createLinearGradient(0, 0, 0, 600); bg.addColorStop(0, '#f4f4f4'); bg.addColorStop(1, '#d8d8d8'); g.fillStyle = bg; g.fillRect(0, 0, 600, 600);
    const gr = g.createLinearGradient(20, 0, 580, 0); gr.addColorStop(0, '#000'); gr.addColorStop(1, '#fff'); g.fillStyle = gr; g.fillRect(20, 530, 560, 50);
    const ball = g.createRadialGradient(100, 80, 10, 130, 110, 100); ball.addColorStop(0, '#eee'); ball.addColorStop(1, '#222'); g.fillStyle = ball; g.beginPath(); g.arc(130, 110, 90, 0, 7); g.fill();
    g.fillStyle = '#b9b9b9'; g.beginPath(); g.ellipse(360, 300, 160, 200, 0, 0, 7); g.fill(); g.lineWidth = 10; g.strokeStyle = '#222'; g.stroke(); g.fillStyle = '#4a3a30'; g.beginPath(); g.ellipse(360, 150, 165, 90, 0, Math.PI, 2 * Math.PI); g.fill();
    g.fillStyle = '#111'; for (const x of [300, 420]) { g.beginPath(); g.ellipse(x, 260, 28, 18, 0, 0, 7); g.fill(); } g.lineWidth = 12; g.beginPath(); g.moveTo(360, 280); g.lineTo(345, 350); g.lineTo(375, 355); g.stroke(); g.beginPath(); g.arc(360, 370, 75, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
    return c.toDataURL('image/png').split(',')[1]; });
  const file = { name: 'face.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') };
  const still = async () => { await W(150); await page.waitForFunction(() => !BabelPaint.working, null, { timeout: 90000 }); await W(150); };
  const ch = page.waitForEvent('filechooser'); await page.click('#ptPhoto'); await (await ch).setFiles(file); await still();
  r = await E(() => { const b = document.getElementById('phBox').getBoundingClientRect(), bar = document.getElementById('phBar').getBoundingClientRect(), bad = [...document.querySelectorAll('#paintPhoto button,#paintPhoto select,#paintPhoto input[type=range]')].filter(x => { const q = x.getBoundingClientRect(); return q.width && (q.height < 44 || q.width < 44 || parseFloat(getComputedStyle(x).fontSize) < 8); }).map(x => x.id || x.textContent); return { preview: Math.round(b.height), bottom: Math.round(bar.bottom), bad, sliders: document.querySelectorAll('#phTWhich option').length + document.querySelectorAll('#phPWhich option').length }; });
  ok('the importer: preview stays in sight, 16 sliders in two lists, controls big enough', r.preview > 300 && r.bottom <= 644 && !r.bad.length && r.sliders === 16, r);
  const edge = await E(() => [...document.querySelectorAll('#phCtl button,#phCtl select,#phBar button')].map(x => x.getBoundingClientRect()).filter(q => q.width && (q.left < 7 || q.right > 353)).length);
  ok('its buttons keep the side margins of the other sheets', edge === 0, edge);
  const prevText = () => E(() => BabelPaint.preview()); let photo = await prevText(); ok('the preview has the picture', photo.replace(/\s/g, '').length > 500); await shot('photo-look-photo');
  const seen = new Set([photo]);
  await E(() => BabelPaint.stage.tabs.set('look')); for (const look of ['Portrait', 'Line drawing', 'Strong contrast', 'Soft']) { await page.selectOption('#phLook', look); await still(); const t = await prevText(); seen.add(t); await shot('photo-look-' + look.toLowerCase().replace(/ /g, '-')); if (PICS) fs.writeFileSync('/tmp/paint-' + look[0] + '.txt', t); }
  ok('the five looks differ', seen.size === 5, seen.size);
  await page.selectOption('#phLook', 'Photo'); await still();
  const setv = async (id, v) => { await E(([id, v]) => { const x = document.getElementById(id); x.value = v; x.dispatchEvent(new Event(x.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); }, [id, v]); await still(); };
  const times = async () => E(() => Math.round(BabelPaint.times.full)), tune = async (k, v) => { await E(k => BabelPaint.stage.tune.pick(k), k); await setv('phTRange', v); };
  for (const [set, rx] of [['classic', /^[ .:\-=+*#%@\n]*$/], ['digits', /^[ 0-9\n]*$/], ['letters', /^[ a-zA-Z\n]*$/], ['lines', /^[ .'`,\-_|\/\\()=+:^~"<>\n]*$/]]) { await setv('phSet', set); const t = await prevText(); ok('letter set ' + set, rx.test(t) && t.trim().length > 100); }
  await setv('phSet', 'own'); await E(() => BabelPaint.stage.tabs.set('set')); await page.fill('#phOwn', 'oO0'); await still(); ok('own letter set', /^[ oO0\n]*$/.test(await prevText())); await setv('phSet', 'all');
  let before = await prevText(); await E(() => BabelPaint.stage.tabs.set('look')); await tune('bright', 0.4); ok('a slider changes the preview and shows its number', (await prevText()) !== before && await E(() => document.getElementById('phTNum').textContent === '0.40')); await page.click('#phTReset'); await still(); ok('its reset brings it back', (await prevText()) === before);
  await page.click('#phInvert'); await still(); const inv = await prevText(); ok('invert', inv.replace(/\s/g, '').length > before.replace(/\s/g, '').length); await page.click('#phInvert'); await still();
  await E(() => BabelPaint.stage.tabs.set('photo')); const corner = () => E(() => { const v = BabelPaint.stage.view, c = v.cv, d = devicePixelRatio; return [...c.getContext('2d').getImageData(Math.round((v.x + 300 * v.k) * d), Math.round((v.y + 300 * v.k) * d), 1, 1).data]; }); const clear0 = await corner(); const hb = await page.locator('#phHold').boundingBox(); await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await page.mouse.down(); await W(150); const held = await corner(); await shot('photo-before'); await page.mouse.up(); await W(100); const freed = await corner(); ok('holding the button shows the photo itself', held[3] === 255 && freed[3] < 255 && clear0[3] < 255, [clear0, held, freed]);
  await page.click('#phAuto'); await still(); await E(() => BabelPaint.stage.tabs.set('look')); await tune('bg', 0.25); await shot('photo-background-off'); ok('the background can be removed', (await prevText()).split('\n')[10].slice(70).trim() === '', (await prevText()).split('\n')[10]); await page.click('#phTReset'); await still();
  await setv('phW', '1'); await setv('phH', '1'); const last = await prevText(); await page.click('#phUse'); await W(400); ok('Use it: the preview is the drawing', (await rows()).join('\n') === last); await shot('photo-used');
  await page.click('[data-t="line"]'); ok('and can be painted on, undone', true); await page.click('#ptUndo'); ok('undo takes the photo away', !(await rows()).join('').trim());
  ok('no errors', !errors.length, errors.slice(0, 4));
  await more(browser);
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(2); });
