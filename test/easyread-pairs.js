// Which book is on the screen: each kind of book, read after two others, Easy read on and off, on the first page of text and on a later one.
// The letters, the title, Share (refOf: what a Share line is made of) and Bookmark must all be about the open book
//   HTML=<abs>/build/index.html tools/locked.sh node test/easyread-pairs.js      (one page, one screen size; under 2 minutes)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const HTML = process.env.HTML || path.join(__dirname, '..', 'index.html'), PICS = process.env.PICS;
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
async function pairs({ E, ok, press, open, shut }) {
  await E(async () => {
    const { call, openBookAt } = BabelFront.t, BM = BabelTests.BM, S = window.__B = {};
    const at = async seed => { const q = (await call('addr', { kind: 'rand', seed })).coords; return { side: q.side, shelf: q.shelf, vol: q.vol, floor: BM.sNorm(q.floor), seg: BM.sNorm(q.seg) }; };
    const kept = (c, content, runs) => page => openBookAt(c, { content, runs: runs || [], page });
    { await BabelPaint.gif.load(BabelPaint.gif.testGif(16).buffer, 'turning-head.gif'); await BabelPaint.gif.go(); const v = BabelPaint.gif.result.vols[0]; S.gif = kept(v.c, v.content); BabelFront.t.closeAll(); }
    { const content = new Uint8Array(BM.N); for (let i = 0; i < BM.PAGE * 6; i++) content[i] = (i * 7 + (i / BM.PAGE | 0)) % 95; S.drawing = kept(await at(4), content); }
    { const c = await at(3), content = (await call('open', { c: Object.assign({}, c, { floor: { neg: c.floor.neg, d: c.floor.d }, seg: { neg: c.seg.neg, d: c.seg.d } }) })).content; S.shelf = kept(c, content); }
    { document.getElementById('fText').value = 'Meet me by the old oak tree at noon.'; document.getElementById('fPage').value = 9; document.getElementById('fSur').value = 'random'; await BabelTests.runFind(false); await BabelTests.goFound();
      while (!BabelTests.st.book) await new Promise(r => setTimeout(r, 100)); const b = BabelTests.st.book; S.found = kept(b.c, b.content, b.runs); BabelFront.t.closeAll(); }
    S.front = page => BabelFront.frontRead('universal', 'en', page ? { page } : { start: true });
    { await openBookAt(await at(5), { page: 4, recipe: { b: { k: 'r', sd: 5 }, df: 0, ds: 0 } }); const code = await BabelFront.codeOf(BabelFront.refOf(BabelTests.st.book)); BabelFront.t.closeAll(); S.code = async page => { await BabelFront.codeGo(code); }; }
    { await BabelFront.t.ownPut('owntest', Array.from({ length: 80 }, (_, i) => 'Paragraph ' + i + '. A line of my own text, long enough to fill some pages of a book in this library, and then some more.').join('\n\n')); FP.own.push({ id: 'owntest', title: 'My own', words: 2000, at: Date.now() }); S.own = page => BabelFront.frontRead('owntest', '', page ? { page } : { start: true }); }
  });
  const names = await E(() => Object.keys(window.__B)), settle = () => E(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60)))));
  const openB = async (n, p) => { await E(async ([n, p]) => { await window.__B[n](p); }, [n, p]); await open(); await settle(); };
  const goTo = async p => { await E(p => { const i = document.getElementById('rPage'); i.value = p + 1; i.dispatchEvent(new Event('change')); }, p); await settle(); };
  const info = {};
  for (const n of names) { await openB(n, 0); info[n] = await E(() => { const b = BabelTests.st.book, P = BabelFront.t.flowMake(BabelFront.easyBook(b)).pages; return { title: document.getElementById('rTitle').textContent, first: P[0].p, later: P[Math.min(2, P.length - 1)].p, vol: b.c && b.c.vol, own: BabelTests.BM.textOf(b.content, P[0].p * BabelTests.BM.PAGE, (P[0].p + 1) * BabelTests.BM.PAGE).match(/.{80}/g).flatMap(l => SCRIPTS.line(l)).slice(0, 3) }; }); await shut(); }
  console.log('books: ' + JSON.stringify(info));
  const screen = p => E(p => {
    const b = BabelTests.st.book, $ = id => document.getElementById(id), BM = BabelTests.BM, flow = !$('flow').classList.contains('hidden'), raw = !b.fb, norm = s => { s = SCRIPTS.text(s); return raw ? s.replace(/\s+/g, '') : s.toLowerCase().replace(/[^a-z0-9]/g, ''); };   // a book of noise can hold a word in other letters by chance: drawn or not, it is the same word
    const out = { flow, title: $('rTitle').textContent, page: null, bad: [] }, want = norm(BabelVoice.bookText(p + 1)).slice(0, 60);
    if (flow) {
      const F = BabelFront.t.flowMake(BabelFront.easyBook(b)), box = $('flowText').cloneNode(true); box.querySelectorAll('.pm').forEach(x => x.remove());
      const els = [...box.querySelectorAll('[data-b]')]; if (!els.length || els.some(el => { const x = F.blocks[+el.dataset.b]; return !x || !x.toc && x.k !== 'b' && norm(el.textContent) !== norm(x.t); })) out.bad.push('letters of another book');
      if (!norm(box.textContent).includes(want)) out.bad.push('page ' + (p + 1) + ' is not there: ' + want.slice(0, 30));
      const m = $('pm' + p), v = $('flow').getBoundingClientRect(), y = m && m.getBoundingClientRect().top - v.top; if (!m || y < -40 || y > v.height) out.bad.push('page ' + (p + 1) + ' is not on the screen');
      out.page = BabelFront.RV.p;
    } else { if (norm($('pageText').textContent) !== BM.textOf(b.content, p * BM.PAGE, (p + 1) * BM.PAGE).match(/.{80}/g).map(norm).join('')) out.bad.push('the page is not this book\u2019s page'); out.page = b.page; }
    const r = BabelFront.refOf(b); out.share = r && r.page; if (!r || (r.w ? r.w[0] !== b.recipe.b.id : r.vol !== b.c.vol || r.shelf !== b.c.shelf)) out.bad.push('Share is about another book');
    $('rBook').click(); const bm = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /\.bm$/.test(k)))).at(-1); out.mark = bm.page; localStorage.setItem(Object.keys(localStorage).find(k => /\.bm$/.test(k)), '[]'); if (bm.vol !== b.c.vol || !(b.fb || b.name ? bm.name.startsWith(b.name || b.fb.title) : bm.name.startsWith('Book ' + (b.c.vol + 1) + ','))) out.bad.push('the bookmark is about another book: ' + bm.name);
    return out;
  }, p);
  let n = 0; const wrong = [];
  for (const [i, A] of names.entries()) for (const B of [1, 3].map(k => names[(i + k) % names.length])) {
    for (const easy of [true, false]) for (const where of ['first', 'later']) {
      const T = A + ' then ' + B + ', Easy read ' + (easy ? 'on' : 'off') + ', ' + where + ' page'; n++;
      try {
        // book A is read in Easy read, and closed
        await E(() => localStorage.setItem('babel.look2.easyread', 'true')); await openB(A, 0); await shut();
        await E(v => localStorage.setItem('babel.look2.easyread', v), String(easy));
        const p = info[B][where]; await openB(B, where === 'later' ? p : 0);
        const see = async say => { const s = await screen(p), bad = s.bad.slice(); if (s.title !== info[B].title) bad.push('title ' + s.title); if (s.page !== p || s.share !== p || s.mark !== p) bad.push('pages ' + [s.page, s.share, s.mark] + ' for ' + p); if (bad.length) wrong.push(T + say + ': ' + bad.join('; ')); };
        if (easy) { await goTo(p); await see(''); await press('#rEasy'); await settle(); await see(', then off'); }
        else { await goTo(p); await see(', before'); await press('#rEasy'); await settle(); await see(', Easy read pressed'); }
        await shut();
      } catch (e) { wrong.push(T + ': ' + e.message.split('\n')[0]); await shut().catch(() => { }); }
    }
  }
  ok('each kind of book, after two others (' + n + ' runs): the open book\u2019s own page, title, Share and Bookmark', !wrong.length, wrong.length ? wrong.length + ' wrong: ' + wrong.slice(0, 6).join(' | ') : undefined);
  const gone = await (async () => { await E(() => localStorage.setItem('babel.look2.easyread', 'true')); await openB('gif', 0); await shut(); return E(() => document.getElementById('flowText').textContent.length); })();
  ok('a closed book leaves no text behind', gone === 0, gone);
}
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errors = []; let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + (typeof i === 'string' ? i : JSON.stringify(i)) + ')' : '')); };
  const ctx = await browser.newContext({ timezoneId: 'UTC', viewport: { width: 360, height: 644 }, isMobile: true, hasTouch: true }), page = await ctx.newPage(); page.setDefaultTimeout(60000);
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); }); page.on('pageerror', e => errors.push('pageerror ' + e.message)); await page.route('**/*', route);
  await page.addInitScript(() => { window.__noLobby = true; window.__forcePR = 0.5; });
  const E = (f, a) => page.evaluate(f, a), press = s => page.locator(s).first().tap(), shut = () => E(() => BabelFront.t.closeAll());
  const open = () => page.waitForFunction(() => !document.getElementById('reader').classList.contains('hidden') && BabelTests.st.book && !/Looking up/.test(document.getElementById('rWhere').textContent));
  await page.goto('http://app.test/?dev=1&seed=7&front=books'); await page.waitForFunction(() => window.BabelFront && FP.ready); await E(() => BabelFront.frontIn()); await page.waitForFunction(() => BabelStart.done); await E(() => { BabelTests.NPC.off = true; window.__noRender = true; });
  await pairs({ E, ok, press, open, shut });
  ok('no errors', !errors.length, errors.slice(0, 3).join(' | ') || undefined); await browser.close(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
