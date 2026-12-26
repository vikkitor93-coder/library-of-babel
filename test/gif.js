// A GIF into books, the preview of the pages before they are looked for (letterpic.js has its own test), and the flipbook: decoding (the browser's reader and our own), frames on consecutive pages, the books found, the player against
// the source, speed and loop, more than 410 pages, My books, a Share link, and no stall. The GIFs are made here.
//   HTML=<abs>/build/index.html tools/locked.sh node test/gif.js      PICS=<dir> also saves pictures
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), crypto = require('crypto'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), HTML = process.env.HTML || path.join(ROOT, 'build', 'index.html'), PICS = process.env.PICS || '', OUT = path.join(ROOT, 'build', 'gif-site'), SITE = 'https://tester.github.io/library-of-Babel/', STORE = 'https://store.test';
cp.execFileSync('python3', [path.join(ROOT, 'build.py'), '--site', OUT, '--store', STORE], { stdio: 'ignore' });
const kept = new Map();
const route = r => { const q = r.request(), u = q.url();
  if (u.startsWith(STORE)) { const p = new URL(u).pathname, say = (s, body, t) => r.fulfill({ status: s, headers: { 'access-control-allow-origin': '*', 'content-type': t || 'application/json' }, body });
    if (q.method() === 'POST') { const b = q.postDataBuffer(), abc = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', id = [...crypto.createHash('sha256').update(b).digest().subarray(0, 7)].map(v => abc[v % 31]).join(''); kept.set(id, b); return say(200, JSON.stringify({ id })); }
    const b = kept.get(p.slice(3)); return b ? say(200, b, 'application/octet-stream') : say(404, '{}'); }
  if (u.startsWith('https://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' });
  if (u.startsWith(SITE)) { let f = new URL(u).pathname.slice('/library-of-Babel/'.length); if (!f || f.endsWith('/')) f += 'index.html'; const p = path.join(OUT, f); return fs.existsSync(p) ? r.fulfill({ body: fs.readFileSync(p), contentType: f.endsWith('.js') ? 'text/javascript' : 'text/html' }) : r.fulfill({ status: 404, body: '' }); }
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + (typeof i === 'string' ? i : JSON.stringify(i)) + ')' : '')); };

// ---------- a GIF writer. frames: [{ x, y, w, h, px: indices, delay (1/100 s), disposal, clear, interlace, local: palette }] ----------
function gif(W, H, palette, frames) {
  const out = [...Buffer.from('GIF89a')], two = v => out.push(v & 255, v >> 8), pal = p => { for (let i = 0; i < 4; i++) out.push(...(p[i] || [0, 0, 0])); };
  two(W); two(H); out.push(0xf1, 0, 0); pal(palette);
  for (const f of frames) {
    out.push(0x21, 0xf9, 4, (f.disposal || 1) << 2 | (f.clear != null ? 1 : 0)); two(f.delay); out.push(f.clear || 0, 0, 0x2c); two(f.x || 0); two(f.y || 0); const w = f.w || W, h = f.h || H; two(w); two(h);
    out.push((f.interlace ? 64 : 0) | (f.local ? 0x81 : 0)); if (f.local) pal(f.local); out.push(2);
    let px = f.px; if (f.interlace) { px = []; for (const [a, s] of [[0, 8], [4, 8], [2, 4], [1, 2]]) for (let r = a; r < h; r += s) px.push(...f.px.slice(r * w, (r + 1) * w)); }
    const data = []; let acc = 0, have = 0, run = 0; const code = c => { acc |= c << have; have += 3; while (have >= 8) { data.push(acc & 255); acc >>= 8; have -= 8; } };
    code(4); for (const c of px) { code(c); if (++run === 2) { code(4); run = 0; } } code(5); if (have) data.push(acc & 255);
    for (let i = 0; i < data.length; i += 255) { const part = data.slice(i, i + 255); out.push(part.length, ...part); } out.push(0);
  }
  out.push(0x3b); return Buffer.from(out);
}
const PAL = [[255, 255, 255], [0, 0, 0], [110, 110, 110], [200, 60, 60]];
const paint = (w, h, f) => Array.from({ length: w * h }, (_, i) => f(i % w, i / w | 0));
// a black ball going round: every frame different from the others
const ball = (n, W, H, delay) => gif(W, H, PAL, Array.from({ length: n }, (_, k) => ({ delay: typeof delay === 'function' ? delay(k) : delay, px: paint(W, H, (x, y) => Math.hypot(x - W * (0.5 + 0.3 * Math.cos(k / n * 2 * Math.PI)), y - H * (0.5 + 0.3 * Math.sin(k / n * 2 * Math.PI))) < W * 0.18 ? 1 : (x < 4 + k % 7 * 3 && y < 6) ? 2 : 0) })));
// everything a reader has to get right: parts of the screen, transparency, the three ways of leaving a frame, interlace, a palette of its own
const tricky = gif(40, 32, PAL, [
  { delay: 0, px: paint(40, 32, (x, y) => x < 20 ? 1 : 0) },
  { delay: 5, x: 5, y: 4, w: 20, h: 20, clear: 0, disposal: 2, px: paint(20, 20, (x, y) => (x + y) % 5 < 2 ? 3 : 0) },
  { delay: 7, x: 10, y: 10, w: 16, h: 16, disposal: 3, interlace: true, px: paint(16, 16, (x, y) => y % 3 ? 2 : 1) },
  { delay: 9, x: 22, y: 2, w: 16, h: 17, clear: 2, local: [[0, 200, 0], [0, 0, 200], [1, 2, 3], [9, 9, 9]], px: paint(16, 17, (x, y) => (x * y) % 4 === 3 ? 2 : (x + y) & 1) },
  { delay: 1, x: 0, y: 26, w: 40, h: 6, px: paint(40, 6, () => 3) }]);

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', proxy: { server: 'http://127.0.0.1:9' }, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errors = [];
  if (PICS) fs.mkdirSync(PICS, { recursive: true });
  const fresh = async (phone, url) => {
    const ctx = await browser.newContext(typeof phone === 'object' ? phone : phone ? { viewport: { width: 360, height: 644 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } }), page = await ctx.newPage(); page.setDefaultTimeout(600000);
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); }); page.on('pageerror', e => errors.push('pageerror ' + e.message)); await page.route('**/*', route);
    await page.addInitScript(() => { window.__forcePR = 0.5; window.__noRender = true; window.share = null; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: s => { window.__clip = s; return Promise.resolve(); } } });
      // every stretch the page does not answer for
      window.__long = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] }); } catch (e) { }
      // the far view's one step (its mark reads 'trying' while it runs) ends a few seconds after the page opens, with one long frame
      const far = setInterval(() => { try { const m = String(localStorage.getItem('babel.look2.farView')); if (m.startsWith('trying')) window.__farTried = true; else if (window.__farTried) { window.__farDone = true; clearInterval(far); } } catch (e) { } }, 100); });
    await page.goto(url); await page.waitForFunction(() => window.BabelPaint && window.BabelFlip && window.FP && FP.ready);
    // the library itself goes on building for a while after the page has opened (its own long stretches): stalls are counted once that is over
    await page.waitForFunction(() => { const l = window.__long, e = l[l.length - 1]; return (window.__farDone || performance.now() > 20000) && performance.now() - (e ? e[0] + e[1] : 0) > 2500; }, null, { polling: 250, timeout: 120000 }).catch(() => { }); return page;
  };
  const load = async (page, buf, name) => page.evaluate(async ([b, n]) => { const u = Uint8Array.from(atob(b), c => c.charCodeAt(0)); return BabelPaint.gif.load(u.buffer, n); }, [buf.toString('base64'), name]);
  const set = (page, o) => page.evaluate(o => { for (const [id, v] of Object.entries(o)) { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); } }, o);
  const tab = (page, id) => page.evaluate(id => { if (BabelPaint.gif.tabs.on !== id) document.querySelector('#gfMain [data-tab=' + id + ']').click(); }, id);
  const longest = page => page.evaluate(() => Math.max(0, ...window.__long.map(x => x[1])));
  const forget = page => page.evaluate(() => { window.__long = []; });
  const found = async page => { await page.evaluate(() => { document.getElementById('gfOut').innerHTML = ''; }); await page.click('#gfGo'); await page.waitForFunction(() => document.getElementById('gfPlay') && !BabelPaint.gif.info.busy); };
  const playing = page => page.waitForFunction(() => BabelFlip.state && BabelFlip.state.shown >= 0 && !document.getElementById('flipSheet').classList.contains('hidden'));
  // frame k as the player shows it, against the source frame, both as 24 x 24 shades
  const alike = (page, k, src) => page.evaluate(async ([k, src]) => {
    BabelFlip.pause(); const s = document.getElementById('flSeek'); s.value = k; s.dispatchEvent(new Event('input')); for (let i = 0; i < 200 && BabelFlip.state.shown !== k; i++) await new Promise(r => setTimeout(r, 30)); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const V = BabelFlip.view, pic = V.copy(), d = devicePixelRatio || 1, st = BabelFlip.state, W = st.across * 640, H = Math.ceil(st.per / st.across) * 640, ink = c => { const x = c.getContext('2d').getImageData(0, 0, 24, 24).data; return Array.from({ length: 576 }, (_, i) => (1 - (0.299 * x[i * 4] + 0.587 * x[i * 4 + 1] + 0.114 * x[i * 4 + 2]) / 255) * x[i * 4 + 3] / 255); };
    const small = () => { const c = document.createElement('canvas'); c.width = c.height = 24; return c; };
    const a = small(), ag = a.getContext('2d'); ag.fillStyle = '#fff'; ag.fillRect(0, 0, 24, 24); ag.imageSmoothingQuality = 'high'; ag.drawImage(pic, V.x * d, V.y * d, W * V.k * d, H * V.k * d, 0, 0, 24, 24);
    const b = small(), bg = b.getContext('2d'), f = BabelPaint.gif.frame(src), mid = document.createElement('canvas'); mid.width = W / 4; mid.height = H / 4; const mg = mid.getContext('2d'), sc = Math.min(mid.width / f.width, mid.height / f.height); mg.fillStyle = '#fff'; mg.fillRect(0, 0, mid.width, mid.height); mg.drawImage(f, (mid.width - f.width * sc) / 2, (mid.height - f.height * sc) / 2, f.width * sc, f.height * sc); bg.imageSmoothingQuality = 'high'; bg.drawImage(mid, 0, 0, 24, 24);
    const x = ink(a), y = ink(b), mean = v => v.reduce((p, q) => p + q) / v.length, mx = mean(x), my = mean(y); let xy = 0, xx = 0, yy = 0; for (let i = 0; i < 576; i++) { xy += (x[i] - mx) * (y[i] - my); xx += (x[i] - mx) ** 2; yy += (y[i] - my) ** 2; }
    return +(xy / Math.sqrt(xx * yy || 1)).toFixed(3);
  }, [k, src]);
  const shut = page => page.evaluate(async () => { for (let i = 0; i < 6 && BabelTests.navStack.length; i++) { BabelTests.goBack(); await new Promise(r => setTimeout(r, 120)); } });
  const controls = (page, id) => page.evaluate(id => { const bad = []; for (const e of document.getElementById(id).querySelectorAll('button,input,select')) { const q = e.getBoundingClientRect(); if (!q.width || e.type === 'file') continue; if (q.width < 44 || q.height < 44 || q.left < -0.5 || q.right > innerWidth + 0.5 || parseFloat(getComputedStyle(e).fontSize) < 8) bad.push([e.id || e.textContent, Math.round(q.width), Math.round(q.height), Math.round(q.right)]); } const small = [...document.getElementById(id).querySelectorAll('*')].filter(e => e.getClientRects().length && e.childNodes.length && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 8).length; return { bad, small }; }, id);
  const drawn = page => page.waitForFunction(() => BabelPaint.gif.preview.ready === BabelPaint.gif.info.count, null, { polling: 100 });
  const texts = page => page.evaluate(() => Array.from({ length: BabelPaint.gif.info.count }, (_, k) => BabelPaint.gif.textOf(BabelPaint.gif.settings.from + k)));
  // the preview, the keys, the tab's panel and the main button on the screen without scrolling
  const layout = page => page.evaluate(() => { const r = id => document.getElementById(id).getBoundingClientRect(), a = r('gfBox'), pane = document.querySelector('#gfMain [data-pane]:not(.off)'), p = pane.getBoundingClientRect(), inside = q => q.width > 0 && q.top >= -0.5 && q.left >= -0.5 && q.bottom <= innerHeight + 0.5 && q.right <= innerWidth + 0.5, hit = q => { const e = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2); return !!e && !!e.closest('#gifSheet'); };
    return { box: [Math.round(a.width), Math.round(a.height)], pane: Math.round(p.height), ok: [a, r('gfGo'), r('gfPlayB'), r('gfAt'), p].every(q => inside(q) && hit(q)) && a.height >= 200 && a.width >= 200 && pane.scrollHeight <= pane.parentNode.clientHeight + 1, see: document.getElementById('gfStage').dataset.see }; });
  const shot = async (page, n) => { if (PICS) await page.screenshot({ path: path.join(PICS, 'gifview-' + n + '.png') }); };

  for (const phone of [true, false]) {
    const tag = phone ? 'phone ' : 'pc ', page = await fresh(phone, 'https://app.test/?seed=7&dev=1'), W = ms => page.waitForTimeout(ms);
    await page.evaluate(() => BabelPaint.open()); await page.waitForFunction(() => BabelPaint.ready); await page.click('#ptGif'); ok(tag + 'the GIF button on Paint a page opens its panel', await page.evaluate(() => !document.getElementById('gifSheet').classList.contains('hidden')));
    if (phone) {   // decoding: our own reader against the browser's
      const r = await page.evaluate(async b => {
        const u = Uint8Array.from(atob(b), c => c.charCodeAt(0)), read = async () => { const g = await BabelPaint.gif.decode(u.buffer); return { via: g.via, delays: g.delays, px: g.frames.map(c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data) }; };
        const a = await read(); window.__noImageDecoder = true; const b2 = await read(); window.__noImageDecoder = false;
        // the same pixels: the same alpha, and where there is something, the same colour
        const off = a.px.map((p, k) => { let n = 0; const q = b2.px[k]; for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i + 3] - q[i + 3]) > 8 || p[i + 3] && (Math.abs(p[i] - q[i]) > 8 || Math.abs(p[i + 1] - q[i + 1]) > 8 || Math.abs(p[i + 2] - q[i + 2]) > 8)) n++; return n; });
        return { a: a.via, b: b2.via, da: a.delays, db: b2.delays, n: [a.px.length, b2.px.length], off };
      }, tricky.toString('base64'));
      ok('decoders: ImageDecoder and our own are both used', r.a === 'ImageDecoder' && r.b === 'own decoder', [r.a, r.b]);
      ok('decoders: same frames and pixels (parts, transparency, disposal 1/2/3, interlace, own palette)', r.n[0] === 5 && r.n[1] === 5 && r.off.every(n => n === 0), r);
      ok('decoders: same delays, a delay of nothing is 100 ms', JSON.stringify(r.da) === JSON.stringify(r.db) && r.da.join() === '100,50,70,90,100', r.da);
    }
    // 12 frames, one page each
    await forget(page); await load(page, ball(12, 96, 96, 10), 'ball.gif'); ok(tag + 'a square GIF starts at three pages each way, in one book', await page.evaluate(() => { const i = BabelPaint.gif.info; return i.per === 9 && i.books === 1; })); await set(page, { gfW: 1, gfH: 1 }); await W(700);
    let i = await page.evaluate(() => BabelPaint.gif.info); ok(tag + '12 frames, 1 page a frame, 12 pages, 1 book', i.frames === 12 && i.per === 1 && i.pages === 12 && i.books === 1, i);
    const sum = await page.textContent('#gfMsg'); ok(tag + 'the line over the button says so before converting, and how long it plays', /12 frames, 1 x 1, 12 pages in 1 book, 1\.2 s/.test(sum), sum);
    // the preview: there before anything is looked for, moving, the letters of the frames on their pages
    let l = await layout(page); ok(tag + 'the preview is on the screen without scrolling, the main button in reach', l.ok && l.see === (phone ? 'book' : 'both'), l);
    await drawn(page); const seen = await page.evaluate(async () => { const G = BabelPaint.gif, at = new Set(); let same = true; for (let i = 0; i < 40; i++) { const k = G.preview.shown; at.add(k); if (G.shownText() !== G.textOf(k)) same = false; await new Promise(r => setTimeout(r, 40)); } return { frames: at.size, same, result: !!G.result, playing: G.preview.playing, ink: G.textOf(0).replace(/ /g, '').length }; });
    ok(tag + 'before finding: it plays, and shows each frame\u2019s own letters', seen.frames >= 8 && seen.same && !seen.result && seen.playing && seen.ink > 50, seen);
    await page.click('#gfPlayB'); let f0 = await page.evaluate(() => BabelPaint.gif.preview.frame); await page.click('#gfNext'); const f1 = await page.evaluate(() => BabelPaint.gif.preview.frame); await page.click('#gfPrevB'); await W(300);
    ok(tag + 'pause and one frame on and back', f1 === (f0 + 1) % 12 && await page.evaluate(f => BabelPaint.gif.preview.frame === f && !BabelPaint.gif.preview.playing, f0));
    await page.evaluate(() => { const s = document.getElementById('gfAt'); s.value = 4; s.dispatchEvent(new Event('input')); }); ok(tag + 'the frame slider', await page.evaluate(() => BabelPaint.gif.preview.shown === 4 && BabelPaint.gif.shownText() === BabelPaint.gif.textOf(4)));
    await W(200); await shot(page, (phone ? 'phone' : 'pc') + '-preview');
    // tap: closer; again: back
    const box = await page.locator('#gfBox').boundingBox(), tap = () => phone ? page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2) : page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await tap(); await W(300); let z = await page.evaluate(() => { const v = BabelPaint.gif.preview.view; return { fit: v.fit, px: v.letters / devicePixelRatio }; }); await shot(page, (phone ? 'phone' : 'pc') + '-zoom'); await tap(); await W(300);
    ok(tag + 'a tap looks closer, another goes back', !z.fit && z.px >= 6 && await page.evaluate(() => BabelPaint.gif.preview.view.fit), z);
    await page.click('button[data-see=gif]'); await W(200); ok(tag + 'the GIF itself can be looked at', await page.evaluate(() => document.getElementById('gfSrc').clientWidth > 100 && !document.getElementById('gfBox').clientWidth)); await shot(page, (phone ? 'phone' : 'pc') + '-see-gif'); await page.click(phone ? 'button[data-see=gif]' : 'button[data-see=both]');
    // zoom and place alter every frame; Fit brings the same letters back
    const before = await texts(page); await page.evaluate(() => { const s = document.getElementById('gfZoom'); s.value = 2; s.dispatchEvent(new Event('input')); }); await drawn(page); ok(tag + 'zoom', (await texts(page)).every((x, k) => x !== before[k]));
    await tab(page, 'place'); await page.click('#gfFit'); await drawn(page); ok(tag + 'Fit brings the same letters back', (await texts(page)).every((x, k) => x === before[k])); await page.click('#gfUndo'); ok(tag + 'Undo goes a step back', await page.evaluate(() => BabelPaint.gif.settings.pos.zoom === 2)); await page.click('#gfFit');
    await set(page, { gfW: 2 }); await tab(page, 'size'); ok(tag + 'a shape unlike the GIF\u2019s can be matched again', await page.evaluate(() => /shape, (1 x 1|2 x 2|3 x 3)/.test(document.querySelector('#gfSize [value=match]').textContent))); await page.selectOption('#gfSize', 'match'); ok(tag + 'and is', await page.evaluate(() => BabelPaint.gif.settings.w === BabelPaint.gif.settings.h)); await set(page, { gfW: 1, gfH: 1 });
    for (const t of ['size', 'look', 'place', 'frames']) { await tab(page, t); await W(120); const c = await controls(page, 'gifSheet'); l = await layout(page); ok(tag + t + ': controls 44 px or more, on the screen without scrolling, text 8 px or more', !c.bad.length && !c.small && l.ok, [c, l]); await shot(page, (phone ? 'phone' : 'pc') + '-tab-' + t); }
    await set(page, { gfFrom: 3 }); await set(page, { gfTo: 8 }); await set(page, { gfW: 2 }); i = await page.evaluate(() => BabelPaint.gif.info); ok(tag + 'frames can be trimmed and the size changed', i.count === 6 && i.per === 2 && i.pages === 12, i);
    let c; await set(page, { gfFrom: 1 }); await set(page, { gfTo: 12 }); await set(page, { gfW: 1 }); await drawn(page); const shownBefore = await texts(page); await found(page); await shot(page, (phone ? 'phone' : 'pc') + '-found');
    let r = await page.evaluate(async () => { const R = BabelPaint.gif.result, v = R.vols[0], q = await BabelTests.call('open', { c: { side: v.c.side, shelf: v.c.shelf, vol: v.c.vol, floor: { neg: v.c.floor.neg, d: v.c.floor.d }, seg: { neg: v.c.seg.neg, d: v.c.seg.d } } }); let same = true, ink = 0; for (let k = 0; k < q.content.length; k++) { if (q.content[k] !== v.content[k]) same = false; if (q.content[k] && k >= 12 * 3200) ink++; } const pages = Array.from({ length: 12 }, (_, p) => BabelTests.BM.textOf(q.content, p * 3200, (p + 1) * 3200)); return { n: R.vols.length, same, ink, distinct: new Set(pages).size, blank: pages.filter(t => !t.trim()).length }; });
    ok(tag + 'the text in the book is the text the preview showed, frame for frame', await page.evaluate(want => { const c = BabelPaint.gif.result.vols[0].content; return want.length === 12 && want.every((x, p) => x === BabelTests.BM.textOf(c, p * 3200, (p + 1) * 3200)); }, shownBefore));
    ok(tag + 'the book at the place found holds the 12 frames on pages 1 to 12, the rest blank', r.n === 1 && r.same && !r.ink && r.distinct === 12 && !r.blank, r);
    ok(tag + 'no stall over 150 ms while reading, converting and finding', (await longest(page)) <= 150, await longest(page));
    // the player against the source
    await forget(page); await page.click('#gfPlay'); await playing(page);
    const match = []; for (let k = 0; k < 12; k++) match.push(await alike(page, k, k));
    const other = await alike(page, 0, 6); ok(tag + 'every frame shown matches its source frame', match.every(v => v > 0.75) && other < 0.4, { match, other });
    c = await controls(page, 'flipSheet'); ok(tag + 'player: controls 44 px or more, on the screen, text 8 px or more', !c.bad.length && !c.small, c);
    await page.evaluate(() => { const s = document.getElementById('flSeek'); s.value = 2; s.dispatchEvent(new Event('input')); }); await W(200); await shot(page, (phone ? 'phone' : 'pc') + '-player');
    // speed and loop
    const rate = async v => page.evaluate(async v => { const s = document.getElementById('flSpeed'); s.value = v; s.dispatchEvent(new Event('input')); BabelFlip.play(); await new Promise(r => setTimeout(r, 300)); BabelFlip.stats.log.length = 0; await new Promise(r => setTimeout(r, 3000)); const L = BabelFlip.stats.log; BabelFlip.pause(); return { n: L.length, ms: Math.round((L[L.length - 1][1] - L[0][1]) / (L.length - 1)), order: L.every((x, i) => !i || x[0] === (L[i - 1][0] + 1) % 12) }; }, v);
    const one = await rate(0), two = await rate(1), half = await rate(-1);
    ok(tag + 'plays at the GIF\u2019s timing, frame after frame, round and round', Math.abs(one.ms - 100) <= 15 && one.order && one.n > 20, one);
    ok(tag + 'the speed slider: twice and half as fast', Math.abs(two.ms - 50) <= 10 && Math.abs(half.ms - 200) <= 25 && two.order && half.order, [two, half]);
    await page.evaluate(() => { const s = document.getElementById('flSpeed'); s.value = 1; s.dispatchEvent(new Event('input')); }); await page.click('#flLoop'); await page.evaluate(() => { BabelFlip.play(); }); await W(1800); r = await page.evaluate(() => BabelFlip.state); ok(tag + 'with Loop off it stops at the last frame', !r.playing && r.k === 11 && !r.loop, r);
    await page.click('#flPrev'); r = await page.evaluate(() => BabelFlip.state.k); await page.click('#flNext'); await page.click('#flNext'); ok(tag + 'step back and on', r === 10 && (await page.evaluate(() => BabelFlip.state.k)) === 0);
    ok(tag + 'no stall over 150 ms while playing', (await longest(page)) <= 150, await longest(page));
    // the reader: a button under the book, and More for any book
    await page.evaluate(() => { BabelTests.goBack(); }); await W(200); await page.click('[data-open="0"]'); await page.waitForFunction(() => !document.getElementById('reader').classList.contains('hidden')); await W(300);
    ok(tag + 'the reader offers the flipbook', await page.evaluate(() => !document.getElementById('rFlip').classList.contains('hidden') && /12 frames/.test(document.getElementById('rFlip').textContent)));
    await page.click('#rFlip'); await playing(page); ok(tag + 'and plays it at its own size', await page.evaluate(() => BabelFlip.state.n === 12 && BabelFlip.state.gif));
    if (phone) {
      // kept in My books, and there after a reload
      await page.evaluate(() => { BabelTests.goBack(); BabelTests.goBack(); }); await W(300); await page.click('#gfKeep'); await page.waitForSelector('#plNext', { state: 'visible' }); await page.click('#plNext'); await W(1500);
      await page.reload(); await page.waitForFunction(() => window.BabelFlip && window.FP && FP.ready); await W(1000);
      r = await page.evaluate(async () => { const f = FP.finds.find(x => x.flip); if (!f) return null; FP.do('read', f.id); for (let i = 0; i < 200 && document.getElementById('reader').classList.contains('hidden'); i++) await new Promise(r => setTimeout(r, 100)); await new Promise(r => setTimeout(r, 500)); return { d: f.flip.d, n: f.flip.n, door: !document.getElementById('rFlip').classList.contains('hidden') }; });
      ok('My books keeps the frame size and timing; after a reload the book offers the flipbook', !!r && r.n === 12 && r.d === 100 && r.door, r);
      if (r && r.door) { await page.click('#rFlip'); await playing(page); ok('and it plays', await page.evaluate(() => BabelFlip.state.n === 12 && BabelFlip.state.playing)); }
      // any book at all
      await shut(page); await page.evaluate(async () => { const T = BabelTests, c = await T.call('addr', { kind: 'rand', seed: 5 }).then(r => r.coords); c.floor = T.BM.sNorm(c.floor); c.seg = T.BM.sNorm(c.seg); await T.openBookAt(c, { page: 0 }); });
      await W(300); ok('a book nothing is known about has no flipbook button', await page.evaluate(() => document.getElementById('rFlip').classList.contains('hidden')));
      await page.click('#rMoreB'); await page.click('#mFlip'); await playing(page); ok('More: Play as flipbook plays any book, a page a frame', await page.evaluate(() => BabelFlip.state.n === 410 && BabelFlip.state.per === 1 && !BabelFlip.state.gif));
      await set(page, { flPer: 4 }); await set(page, { flAcross: 2 }); await W(300); ok('with pages a frame and pages across of one\u2019s choice', await page.evaluate(() => BabelFlip.state.per === 4 && BabelFlip.state.across === 2 && BabelFlip.state.n === 103 && BabelFlip.surface.nx === 2 && BabelFlip.surface.ny === 2));
      // the dev button: straight into the preview
      await shut(page); await page.click('#devbtn'); await page.click('#dGif'); await page.waitForFunction(() => !document.getElementById('gifSheet').classList.contains('hidden') && BabelPaint.gif.info && BabelPaint.gif.info.frames === 16 && BabelPaint.gif.preview.playing && !document.getElementById('gfView').classList.contains('hidden')); ok('the dev button makes a test GIF and opens its preview', true);
    }
    await page.context().close();
  }

  // more than 410 pages: 50 frames of 3 x 3 pages = 450 pages = 2 books; frame 46 lies across the border
  {
    const page = await fresh(false, 'https://app.test/?seed=7&dev=1'); await page.evaluate(() => BabelPaint.gif.open()); await load(page, ball(50, 96, 96, k => k % 2 ? 4 : 8), 'long.gif'); ok('long: starts small enough for one book', await page.evaluate(() => BabelPaint.gif.info.books === 1)); await set(page, { gfW: 3 }); await set(page, { gfH: 3 });
    let i = await page.evaluate(() => BabelPaint.gif.info); ok('long: 50 frames x 9 pages = 450 pages = 2 books', i.pages === 450 && i.books === 2, i); const sum = await page.textContent('#gfMsg'); ok('long: said before converting', /450 pages in 2 books/.test(sum) && /3\.0 s/.test(sum), sum);
    await forget(page); const t0 = Date.now(); await found(page); const took = Date.now() - t0;
    ok('long: no stall over 150 ms while converting and finding', (await longest(page)) <= 150, { longest: await longest(page), seconds: took / 1000 });
    let r = await page.evaluate(async () => { const R = BabelPaint.gif.result, open = async v => (await BabelTests.call('open', { c: { side: v.c.side, shelf: v.c.shelf, vol: v.c.vol, floor: { neg: v.c.floor.neg, d: v.c.floor.d }, seg: { neg: v.c.seg.neg, d: v.c.seg.d } } })).content; const a = await open(R.vols[0]), b = await open(R.vols[1]); const same = a.every((x, k) => x === R.vols[0].content[k]) && b.every((x, k) => x === R.vols[1].content[k]); let last = 0; for (let k = 0; k < b.length; k++) if (b[k]) last = k; return { n: R.vols.length, same, lastPage: last / 3200 | 0 }; });
    ok('long: both volumes found; the second holds pages 411 to 450', r.n === 2 && r.same && r.lastPage >= 31 && r.lastPage <= 39, r);
    // play from the places alone, so that the letters come from the books
    await page.evaluate(() => { const R = BabelPaint.gif.result; BabelFlip.open({ vols: R.vols.map(v => ({ c: v.c })), meta: R.meta, name: 'long' }); }); await playing(page);
    const match = []; for (const k of [0, 30, 45, 46, 49]) match.push(await alike(page, k, k)); ok('long: frames from both books, and the one across the border, match the source', match.every(v => v > 0.75), match);
    await page.context().close();
  }

  // settings changed while the other frames are still being made: 3 x 3 pages, the frame shown first, older work dropped; three screens
  for (const [tag, o] of [['phone', { viewport: { width: 360, height: 644 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }], ['pc', { viewport: { width: 1280, height: 800 } }], ['wide', { viewport: { width: 1568, height: 705 } }]]) {
    const page = await fresh(o, 'https://app.test/?seed=7&dev=1'); await page.evaluate(() => BabelPaint.gif.open()); await page.waitForTimeout(600); await forget(page); await load(page, ball(12, 96, 96, 10), 'ball.gif'); await page.waitForTimeout(150);
    let l = await layout(page); ok(tag + ' 3x3: the preview and the main button on the screen', l.ok, l);
    const r = await page.evaluate(async () => {
      const G = BabelPaint.gif, slide = v => { const s = document.getElementById('gfTRange'); s.value = v; s.dispatchEvent(new Event('input')); }, wait = ms => new Promise(r => setTimeout(r, ms)), until = async f => { while (!f()) await wait(4); };
      document.getElementById('gfPlayB').click(); await until(() => G.preview.ready === 12); await wait(200); const idle = []; for (const v of [1.4, 1.5, 1.6]) { slide(v); await until(() => G.times.frame); idle.push(Math.round(G.times.frame)); await until(() => G.preview.ready === 12); }
      // and again while the other frames are still being made
      const k = G.preview.frame, old = G.textOf(k); slide(2.4); await wait(3); slide(1.8); const cleared = G.preview.ready === 0; await until(() => G.textOf(k)); await wait(0); const now = G.textOf(k), shown = G.shownText() === now && G.preview.shown === k, busy = Math.round(G.times.frame), at = G.times.others;
      await until(() => G.preview.ready === 12); const all = Math.round(G.times.all), mine = G.textOf(k); slide(2.4); await until(() => G.textOf(k)); const other = G.textOf(k); return { cleared, changed: now !== old && other !== now, shown, kept: mine === now, idle, busy, readyThen: at, all };
    });
    ok(tag + ' 3x3: a change shows on the frame in view first, older work is dropped', r.cleared && r.changed && r.shown && r.kept && r.readyThen <= 4, r);
    ok(tag + ' 3x3: the whole new picture within 100 ms (200 while other frames are being made)', Math.min(...r.idle) <= 100 && r.busy <= 200, { idle: r.idle, busy: r.busy, allFrames: r.all });
    // full speed from the first round: a change, then play at once
    const p = await page.evaluate(async () => { const G = BabelPaint.gif; document.getElementById('gfInvert').click(); const log = []; let was = -1; document.getElementById('gfPlayB').click(); const t0 = performance.now(); while (performance.now() - t0 < 1500) { const k = G.preview.shown; if (k !== was && G.preview.fresh) { log.push([k, Math.round(performance.now() - t0)]); was = k; } await new Promise(r => requestAnimationFrame(r)); } document.getElementById('gfInvert').click(); const gaps = log.slice(1).map((x, i) => x[1] - log[i][1]); return { n: log.length, order: log.slice(1).every((x, i) => x[0] === (log[i][0] + 1) % 12), worst: Math.max(...gaps) }; });
    ok(tag + ' 3x3: plays at full speed from the first round (100 ms a frame)', p.n >= 13 && p.order && p.worst < 190, p);
    ok(tag + ' 3x3: no stall over 150 ms while drawing the preview', (await longest(page)) <= 150, await longest(page)); await shot(page, tag + '-3x3'); await page.context().close();
  }

  // where no worker can be had, the page does the work itself
  {
    const page = await fresh(true, 'https://app.test/?seed=7&dev=1'); await page.evaluate(() => BabelPaint.gif.open()); await load(page, ball(3, 96, 96, 10), 'x.gif'); await set(page, { gfW: 1, gfH: 1 }); await page.waitForTimeout(500); await found(page); const a = await page.evaluate(() => BabelPaint.gif.result.keys.join());
    await page.evaluate(() => { window.__noGifWorker = true; }); await forget(page); await page.evaluate(() => { BabelTests.goBack(); document.getElementById('gfInvert').click(); document.getElementById('gfInvert').click(); }); await found(page); const b = await page.evaluate(() => BabelPaint.gif.result.keys.join()); ok('without a worker: the same letters, no stall over 150 ms', a === b && (await longest(page)) <= 150, { longest: await longest(page) }); await page.context().close();
  }

  // a Share link carries the frame size and timing
  {
    const a = await fresh(false, SITE); await a.evaluate(() => BabelPaint.gif.open()); await load(a, ball(6, 64, 64, k => 10 + k), 'shared.gif'); await set(a, { gfW: 1, gfH: 1 }); await found(a); await a.click('#gfShare'); await a.waitForFunction(() => window.__clip);
    const line = await a.evaluate(() => window.__clip); ok('share: a short link', line.startsWith(SITE + '#~') && line.length < 130, line);
    const z = await fresh(false, line); await z.waitForFunction(() => window.BabelShare && BabelShare.open && document.querySelector('#shNote button')); await z.click('#shNote button'); await z.waitForFunction(() => !document.getElementById('reader').classList.contains('hidden') && !document.getElementById('rFlip').classList.contains('hidden'));
    await z.click('#rFlip'); await playing(z); const r = await z.evaluate(() => BabelFlip.state); ok('share: the link opens the book, which plays with the same frames and timing', r.n === 6 && r.delays.join() === '100,110,120,130,140,150', r);
    await a.context().close(); await z.context().close();
  }
  ok('no errors', !errors.length, errors.slice(0, 4));
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(2); });
