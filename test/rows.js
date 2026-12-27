// The real series (SERIES.md): two books that the library's own maths puts side by side.
//   HTML=build/index.html tools/locked.sh node test/rows.js      (ONLY=maths,page,site; SERIES_CACHE=<cache> also checks the packed texts against the raw ones)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), HTML = process.env.HTML || path.join(ROOT, 'index.html'), ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null, part = n => !ONLY || ONLY.includes(n);
const BM = require('../src/math.js'), R = require('../src/rows-math.js'), S = require('../tools/series.js'), W2 = require('../tools/series-works.js');
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + (typeof i === 'string' ? i : JSON.stringify(i)) + ')' : '')); };
const PAIRS = W2.SERIES.filter(P => !process.env.PAIRS || process.env.PAIRS.split(',').includes(P.id)).map(P => { const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/series', P.id + '.json'), 'utf8')), rec = JSON.parse(fs.readFileSync(S.recipeFile(P), 'utf8')); return { P, meta, rec, books: meta.map((v, k) => ({ at: v.at, pages: S.pagesOf(S.readZ(P, k)) })) }; });
const data = new Function(fs.readFileSync(path.join(ROOT, 'src/series-data.js'), 'utf8') + 'return FRONT_SERIES;')();

function maths() {
  ok('four pairs, each with a recipe in src/series-data.js', data.length === PAIRS.length && PAIRS.length === 4, data.map(s => s.id));
  for (const { P, meta, rec, books } of PAIRS) {
    const d = data.find(s => s.id === P.id); ok(P.id + ': the page has the recipe the search wrote', d && d.digits === rec.digits && d.seed === rec.seed && d.region === rec.region);
    if (process.env.SERIES_CACHE) ok(P.id + ': the packed texts are the texts of the source, typeset', P.parts.every((_, k) => S.volume(process.env.SERIES_CACHE, P, k).packed === S.readZ(P, k)));
    let t = Date.now(); const A = R.rowAddr(BM, rec, books), ms = Date.now() - t;
    const at = books.map((b, j) => { const x = new Uint8Array(BM.N); x.set(BM.addU(BM.trim(A), j)); const C = BM.scramble(x.slice()), g = b.at * BM.PAGE; let wrong = 0; for (let i = 0; i < b.pages.length; i++) if (C[g + i] !== b.pages.charCodeAt(i) - 32) wrong++; const back = BM.unscramble(C); let same = true; for (let i = 0; i < BM.N; i++) if (back[i] !== x[i]) { same = false; break; } return { wrong, same, c: BM.addrToCoords(x) }; });
    const [a, b] = at.map(q => q.c);
    ok(P.id + ': every letter of both texts, and back to the same address', at.every(q => !q.wrong && q.same), { letters: books.map(x => x.pages.length), wrong: at.map(q => q.wrong), rebuildMs: ms });
    ok(P.id + ': neighbours on one shelf', a.side === b.side && a.shelf === b.shelf && b.vol === a.vol + 1 && BM.sEq(a.floor, b.floor) && BM.sEq(a.seg, b.seg), { side: a.side, shelf: a.shelf + 1, books: [a.vol + 1, b.vol + 1], floor: BM.sShort(a.floor), segment: BM.sShort(a.seg), floorDigits: BM.sDigits(a.floor) });
  }
  const lib = ['math.js', 'books.js', 'app.js', 'mybooks.js', 'carry.js', 'world.js', 'start.js', 'map.js', 'interact.js'].filter(n => /FRONT_SERIES|rowAddr|serOf/.test(fs.readFileSync(path.join(ROOT, 'src', n), 'utf8')));
  ok('nothing in the library, shelf, map, teleport or book code knows of the pairs', !lib.length, lib);
}

const serve = (dir, seen) => r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) { const p = new URL(u).pathname.slice(1) || 'index.html', f = dir ? path.join(dir, p) : p === 'index.html' ? HTML : ''; if (seen && /\.z$/.test(p)) seen.push(p); return f && fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), contentType: p.endsWith('.js') ? 'text/javascript' : p.endsWith('.z') ? 'application/octet-stream' : 'text/html' }) : r.fulfill({ status: 404, body: '' }); }
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };

async function phone(dir, seen, errors) {
  const tmp = fs.mkdtempSync('/tmp/rows-min-'); fs.mkdirSync(tmp + '/Default'); fs.writeFileSync(tmp + '/Default/Preferences', JSON.stringify({ webkit: { webprefs: { minimum_font_size: 8, minimum_logical_font_size: 8 } } }));
  const ctx = await chromium.launchPersistentContext(tmp, { executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], viewport: { width: 360, height: 644 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, timezoneId: 'UTC' });
  const page = await ctx.newPage(); page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); }); page.on('pageerror', e => errors.push('pageerror ' + e.message)); await page.route('**/*', serve(dir, seen));
  await page.addInitScript(() => { window.__noLobby = true; window.__forcePR = 0.5; try { if (!localStorage.getItem('babel.look2.paper')) { localStorage.setItem('babel.look2.paper', '"light"'); localStorage.setItem('babel.look2.quality', '"Low"'); } } catch (e) { } });
  await page.goto('http://app.test/?seed=7&front=books'); await page.waitForFunction(d => (d || window.BabelFront) && window.FP && FP.ready && FP.on, !!dir, { timeout: 120000 }); await page.evaluate(() => FP.draw()); return { ctx, page };
}

(async () => {
  if (part('maths')) maths();
  const errors = [];
  if (part('page')) {
    const { ctx, page } = await phone(null, null, errors), E = (f, a) => page.evaluate(f, a), W = ms => page.waitForTimeout(ms), tap = async s => { await page.locator(s).first().tap({ timeout: 20000 }); await W(80); };
    const open = () => page.waitForFunction(() => !document.getElementById('reader').classList.contains('hidden'), null, { timeout: 60000 }), shut = async () => { await tap('#reader [data-close]'); await W(200); };
    const quiet = v => E(x => { window.__noRender = x; }, v); await quiet(true);
    // what stands open in the reader: whose text, and whether its pages are exactly the packed ones
    const reading = async (id, k, pages, at) => E(({ pages, at }) => { const b = BabelTests.st.book, B = b.fb; let same = !!B && B.str.slice(at * 3200, at * 3200 + pages.length) === pages; let whole = !!B; if (B) for (let i = 0; i < 1312000; i += 1) if (B.str.charCodeAt(i) - 32 !== b.content[i]) { whole = false; break; } return { id: B && B.id, same, whole, head: document.getElementById('rHeadL').textContent, title: document.querySelector('#flowText h2') && document.querySelector('#flowText h2').textContent, prev: !document.getElementById('rPrevVol').classList.contains('hidden'), next: !document.getElementById('rNextVol').classList.contains('hidden') }; }, { pages, at });
    for (const { P, books, meta } of PAIRS) {
      const id = 'ser-' + P.id, v1 = 'sv-' + P.id + '-1', v2 = 'sv-' + P.id + '-2';
      await E(i => { FP.pick('B', i, false); document.querySelector('#fpB .fc').scrollIntoView(); }, id);
      await page.waitForFunction(() => document.querySelectorAll('#fpB .sv .spot button').length === 2, null, { timeout: 90000 });
      let r = await E(() => { const c = document.querySelector('#fpB .fc'), B = c.getBoundingClientRect(), all = [...c.querySelectorAll('*')].filter(x => x.getBoundingClientRect().width > 0); return { out: all.filter(x => { const q = x.getBoundingClientRect(); return q.left < B.left - 1 || q.right > B.right + 1; }).map(x => x.tagName + ' ' + x.textContent.slice(0, 30)), small: [...c.querySelectorAll('button')].filter(x => { const q = x.getBoundingClientRect(); return q.height < 43.5 || q.width < 43.5; }).map(x => x.textContent), font: Math.min(...all.filter(x => x.textContent.trim()).map(x => parseFloat(getComputedStyle(x).fontSize))), wide: document.getElementById('fp').scrollWidth > innerWidth, fact: c.querySelector('.fact').textContent, btn: [...c.querySelectorAll('.go button')].map(x => x.textContent), places: [...c.querySelectorAll('.sv .spot')].map(x => x.textContent) }; });
      ok(P.id + ': the card fits a 360 px phone, buttons 44 px, letters 8 px or more', !r.out.length && !r.small.length && r.font >= 8 && !r.wide, { out: r.out, small: r.small, font: r.font });
      ok(P.id + ': the honest line, Read, Walk to it, and a place and number for each volume', r.fact === 'Nobody placed these. The noise around the text was searched until the library\u2019s own rules put volume 2 right after volume 1.' && r.btn.join() === 'Read,Walk to it' && r.places.every(p => /It stands at floor .*book [\d,]+\.Book number /.test(p)), r.places);
      if (process.env.SHOTS) await page.screenshot({ path: path.join(ROOT, 'build', 'rows-card-' + P.id + '.png') });
      let t = Date.now(); await tap('#fpB .go .rd'); await open(); const ms = Date.now() - t; await W(200);
      r = await reading(v1, 1, books[0].pages, meta[0].at);
      ok(P.id + ': Read opens volume 1, the library\u2019s own book, with the text of the source', r.id === v1 && r.same && r.whole && /Volume 1 of 2/.test(r.head) && r.title === meta[0].title && r.next && !r.prev, Object.assign({ ms }, r));
      r = await E(() => { const t = document.querySelector('#flowText .toc a'); return t ? { p: +t.dataset.p, t: t.firstChild.textContent } : null; });
      ok(P.id + ': volume 1, the contents point at the right page', r && await E(r => { const B = BabelTests.st.book.fb; const flat = x => x.toLowerCase().replace(/[^a-z0-9]+/g, ''); return flat(B.str.slice(r.p * 3200, (r.p + 1) * 3200)).includes(flat(r.t).slice(0, 8)); }, r), r);
      await E(() => { const f = document.getElementById('flow'); f.scrollTop = f.scrollHeight; }); await W(500); await tap('#rNextVol'); await page.waitForFunction(i => BabelTests.st.book && BabelTests.st.book.fb && BabelTests.st.book.fb.id === i, v2, { timeout: 60000 }); await W(400);
      r = await reading(v2, 2, books[1].pages, meta[1].at);
      ok(P.id + ': the arrow goes on to volume 2, with its text', r.same && r.whole && /Volume 2 of 2/.test(r.head) && r.title === meta[1].title && r.prev && !r.next, r);
      r = await E(() => [...document.querySelectorAll('#flowText .toc a')].map(a => ({ p: +a.dataset.p, t: a.firstChild.textContent })));
      ok(P.id + ': volume 2, every contents number points at the page with that heading', r.length > 3 && await E(L => { const s = BabelTests.st.book.fb.str, flat = x => x.toLowerCase().replace(/[^a-z0-9]+/g, ''); return L.every(e => flat(s.slice(e.p * 3200, (e.p + 1) * 3200)).includes(flat(e.t).slice(0, 8))); }, r), r.length);
      await tap('#rPrevVol'); await page.waitForFunction(i => BabelTests.st.book.fb.id === i, v1, { timeout: 60000 }); await W(300); ok(P.id + ': and back to volume 1', await E(() => /Volume 1 of 2/.test(document.getElementById('rHeadL').textContent))); await shut();
      await E(i => { FP.pick('B', i, false); document.querySelector('#fpB .fc').scrollIntoView(); }, id); await quiet(false);
      await tap('#fpB .go .wk'); await page.waitForFunction(() => !FP.on && (!window.BabelStart || BabelStart.done), null, { timeout: 120000 }); await W(2500);
      r = await E(async pages => { const B = BabelTests, g = B.glow.find, h = B.centerHit(); const at = async (vol, t) => { const q = await B.call('open', { c: { side: g.side, shelf: g.shelf, vol, floor: g.floor, seg: g.seg } }); return B.BM.textOf(q.content, t[1] * 3200, t[1] * 3200 + t[0].length) === t[0]; }; return { one: await at(g.vol, pages[0]), two: await at(g.vol + 1, pages[1]), hit: !!(h && h.books && h.shelf === g.shelf && h.slot === g.vol), here: B.BM.sEq(g.floor, B.st.floor) && B.BM.sEq(g.seg, B.st.seg), shelf: g.shelf + 1, book: g.vol + 1 }; }, books.map((b, k) => [b.pages, meta[k].at]));
      ok(P.id + ': Walk to it ends before volume 1, glowing, with volume 2 in the next slot', r.one && r.two && r.hit && r.here, r);
      r = await E(() => { const B = BabelTests, g = B.glow.find, col = v => { const i = B.glow.placed.findIndex(p => p.b.shelf === g.shelf && p.b.vol === v && p.b.side === g.side && B.BM.sEq(p.b.floor, g.floor) && B.BM.sEq(p.b.seg, g.seg)); return i < 0 ? null : Array.from(B.glow.mesh.instanceColor.array.slice(i * 3, i * 3 + 3)).map(x => +x.toFixed(2)); }; return { one: col(g.vol), two: col(g.vol + 1), more: (g.more || []).length }; });
      ok(P.id + ': both volumes glow, the second softer', r.one && r.two && r.two[2] > r.one[2] && r.more === 1, r);
      if (process.env.SHOTS) await page.screenshot({ path: path.join(ROOT, 'build', 'rows-walk-' + P.id + '.png') });
      await quiet(true); await E(() => BabelFront.frontShow('books')); await W(300);
    }
    // the finder
    await E(() => { BabelFront.frontIn(); document.getElementById('bFind').click(); }); await W(300);
    await E(async () => { document.getElementById('fText').value = 'a short line'; await BabelTests.runFind(false); }); ok('finder: nothing about volumes for a short text', await E(() => !document.getElementById('fApart')));
    await E(async () => { document.getElementById('fText').value = 'It was a long story, and it went on. '.repeat(40000); await BabelTests.runFind(false); }); await W(500);
    let r = await E(() => { const p = document.getElementById('fApart'), q = p && p.getBoundingClientRect(); return p && { t: p.textContent, vols: document.querySelectorAll('#fOut [data-go]').length, inside: q.left >= 0 && q.right <= innerWidth, font: parseFloat(getComputedStyle(p).fontSize) }; });
    ok('finder: a text longer than one book keeps its volumes and says they stand far apart', r && r.vols >= 2 && r.inside && r.font >= 8 && /^These volumes stand far apart\./.test(r.t), r);
    await E(() => BabelTests.goFound(0)); await W(800); r = await E(() => ({ more: (BabelTests.glow.find.more || []).length, near: BabelTests.glow.placed.filter(p => p.b.kind !== 'bm').length }));
    ok('finder: going to a volume, the others are on the list, and only what is near glows', r.more >= 1 && r.near === 1, r);
    await ctx.close();
  }
  if (part('site')) {
    const dir = path.join(ROOT, 'build', 'rows-site'); cp.execFileSync('python3', [path.join(ROOT, 'build.py'), '--site', dir, '--store', ''], { stdio: 'inherit' });
    ok('site: one small file for each volume, the page carries none', fs.readdirSync(path.join(dir, 'series')).length === 8 && !/const FRONT_SERIES_Z/.test(fs.readFileSync(path.join(dir, 'index.html'), 'utf8')));
    const seen = [], { ctx, page } = await phone(dir, seen, errors); await page.waitForTimeout(1500); ok('site: no text is fetched until a pair is chosen', !seen.length, seen);
    const id = PAIRS[0].P.id, title = PAIRS[0].meta[0].title; await page.evaluate(i => { window.__noRender = true; FP.pick('B', 'ser-' + i, false); }, id); await page.locator('#fpB .go .rd').tap(); await page.waitForFunction(() => !document.getElementById('reader').classList.contains('hidden') && (document.querySelector('#flowText h2') || {}).textContent.length > 3, null, { timeout: 60000 });
    ok('site: Read fetches the two texts of that pair and opens', seen.sort().join() === 'series/' + id + '-1.z,series/' + id + '-2.z' && (await page.evaluate(() => document.querySelector('#flowText h2').textContent)).length > 3 && !!title, seen); await ctx.close();
  }
  ok('no errors on the page', !errors.filter(e => !/Failed to load resource|net::ERR/.test(e)).length, errors.slice(0, 4));
  console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
