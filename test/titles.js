// The label of a book, looked at or pointed at: how its own text begins, and its number. One rule for every book.
//   HTML=build/index.html tools/locked.sh node test/titles.js [picture folder]
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), os = require('os');
const HTML = process.env.HTML || path.join(__dirname, '..', 'build/index.html'), SHOTS = process.argv[2] || null, TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'titles-')); if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + JSON.stringify(i) + ')' : '')); };
  const errors = [];
  for (const phone of [true, false]) {
    console.log(phone ? '--- phone 360x644 DPR 3' : '--- mouse 1280x800');
    const dir = fs.mkdtempSync(TMP + '/p-'); fs.mkdirSync(dir + '/Default'); fs.writeFileSync(dir + '/Default/Preferences', JSON.stringify({ webkit: { webprefs: { minimum_font_size: 8, minimum_logical_font_size: 8 } } }));
    const ctx = await chromium.launchPersistentContext(dir, Object.assign({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], timezoneId: 'UTC' }, phone ? { viewport: { width: 360, height: 644 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } }));
    const page = ctx.pages()[0] || await ctx.newPage(); page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); }); page.on('pageerror', e => errors.push('pageerror ' + e.message)); await page.route('**/*', route);
    await page.addInitScript(() => { window.__forcePR = 0.5; try { localStorage.setItem('babel.look2.quality', '"Low"'); } catch (e) { } });
    const E = (f, a) => page.evaluate(f, a), W = ms => page.waitForTimeout(ms), until = (f, a, t = 60000) => page.waitForFunction(f, a, { timeout: t });
    const tap = async s => { const l = page.locator(s).first(); await (phone ? l.tap({ timeout: 9000 }) : l.click({ timeout: 9000 })); await W(100); };
    const shot = async n => { if (!SHOTS) return; await E(() => { window.__noRender = false; }); await W(2000); await page.screenshot({ path: path.join(SHOTS, (phone ? 'phone-' : 'desk-') + n + '.png') }); await E(() => { window.__noRender = true; }); };
    const aim = () => E(() => { const a = document.getElementById('aim'); return a.classList.contains('hidden') ? '' : a.textContent; });
    const shown = () => until(() => { const x = document.querySelector('#aim .tx'); return x && x.textContent !== '\u2026'; });
    const tidy = () => E(() => { const a = document.getElementById('aim'), q = a.getBoundingClientRect(), bad = []; if (q.left < -0.5 || q.right > innerWidth + 0.5 || q.top < 0 || q.bottom > innerHeight) bad.push('out ' + JSON.stringify(q)); for (const e of [a, ...a.querySelectorAll('*')]) { if (parseFloat(getComputedStyle(e).fontSize) < 8) bad.push('small'); const r = e.getBoundingClientRect(); if (r.right > q.right + 0.5 || r.left < q.left - 0.5) bad.push('sticks out: ' + e.className); } return bad; });
    // what a book's text begins with, asked of the library itself
    const starts = (c) => E(async c => { const B = BabelTests; const b = c.slot == null ? B.glow.find : Object.assign({}, B.glow.find, { vol: c.slot }); await B.openBookAt(b, { page: 0 }); await new Promise(r => setTimeout(r, 300)); const s = B.BM.textOf(B.st.book.content, 0, 3200).replace(/\s+/g, ' ').trim().slice(0, 60); document.querySelector('#reader [data-close]').click(); return s; }, c);
    await page.goto('http://app.test/?seed=7&front=books'); await until(() => window.BabelFront && window.BabelMyB && FP.ready, null, 90000); await E(() => { window.__noRender = true; FP.on && FP.draw(); }); await W(500);
    // Walk to a front page book, from its card
    await E(() => { FP.pick('A', 'tortoise', true); document.getElementById('fpA').scrollIntoView(); }); await tap('#fpA [data-do="walk"]'); await until(() => !FP.on); await until(() => !!BabelTests.glow.find); await shown(); await W(300);
    const lines = async () => (await aim()).replace(/\u00a0/g, ' ').split('\n'), said = () => E(() => document.getElementById('aim').getAttribute('aria-label')), ROW = phone ? 'Read \u00b7 Take \u00b7 Browse' : '1 Read \u00b7 2 Take \u00b7 3 Browse';
    const at = await E(() => { const g = BabelTests.glow.find; return { side: g.side, shelf: g.shelf, vol: g.vol }; }), num = await E(async () => (await BabelNumber.get(BabelTests.glow.find)).text);
    let L = await lines(); const front = await starts({});
    ok('front page book: how its text begins, shelf and book, number, what can be done; nothing twice, no floor', L.length === 4 && L[0] === front && /TORTOISE/i.test(L[0]) && L[1] === 'Shelf ' + (at.shelf + 1) + ' \u00b7 Book ' + (at.vol + 1).toLocaleString('en-US') && L[2] === 'No. ' + num && L[3] === ROW && !/floor/i.test(L.join()), L);
    ok('a screen reader gets the whole words', (await said()).includes('Read book ') && (await said()).includes(' with you') && /Browse shelf \d/.test(await said()), await said());
    ok('the number stands on one line', await E(() => { const n = document.querySelector('#aim .no'); return n.getClientRects().length === 1; })); ok('the label is tidy', !(await tidy()).length, await tidy()); await shot('1-front');
    await E(a => { BabelTests.st.x = BabelTests.slotXof(a.vol + 1, a.side); }, at); await until(n => new RegExp('Book ' + n + '\\b').test(document.getElementById('aim').textContent.replace(/,(?=\d)/g, '')), at.vol + 2); await shown(); await W(300);
    L = await lines(); const next = await starts({ slot: at.vol + 1 });
    ok('its neighbour: how its own text begins, and its number', L[0] === next && next !== front && /^No\. /.test(L[2]) && L[2] !== 'No. ' + num, L); ok('tidy', !(await tidy()).length, await tidy()); await shot('2-random');
    if (!phone) {
      await E(() => BabelFront.frontWalk('tortoise')); await shown(); await W(400);
      await page.mouse.move(640, 400); await until(() => document.getElementById('aim').classList.contains('hov')); await W(300);
      let q = await E(() => { const a = document.getElementById('aim').getBoundingClientRect(); return { x: a.left + a.width / 2, y: a.top, b: a.bottom, T: BabelNotes.NOTES.thing, t: document.getElementById('aim').textContent }; });
      ok('pointing with the mouse: text and number, by that book and not over it, without the actions', q.t.startsWith(front + '\n') && /\nNo\. /.test(q.t) && q.t.split('\n').length === 3 && Math.abs(q.x - 640) < 200 && (q.y >= q.T[3] && q.y < q.T[3] + 70 || q.b <= q.T[1] && q.b > q.T[1] - 70 || q.y < 420 && q.b > 380) && !/Take/.test(q.t), q); await shot('3-hover');
      let other = ''; for (let x = 700; x < 1000 && !other; x += 40) { await page.mouse.move(x, 400); await W(600); const s = await E(() => document.getElementById('aim').classList.contains('hov') ? document.getElementById('aim').textContent : ''); if (s && !s.startsWith(front) && !s.startsWith('\u2026')) other = s; }
      ok('pointing beside it: that book, not the one at the dot', /\nShelf \d+ \u00b7 Book [\d,]+\nNo\. /.test(other), other);
      await page.locator('#bMenu').hover(); await W(500); ok('pointer off the view (on a button): the label of the dot again', !(await E(() => document.getElementById('aim').classList.contains('hov'))) && /Take/.test(await aim()), await aim());
      await ctx.close(); continue;
    }
    // a book of your own, put where you say: the text that stands there is yours
    await E(() => BabelFront.frontShow('books')); await tap('#fpAdd'); await page.fill('#ownText', '\n\n\n    The   first line of my own story, which goes on for a while.\n\nAnd a second paragraph.'); await page.fill('#ownTitle', 'My Story'); await tap('#ownGo'); await until(() => !document.getElementById('placeSheet').classList.contains('hidden'));
    await tap('#plNext'); await tap('#plSay'); await page.fill('#plFloor', '5'); await page.fill('#plSeg', '-3'); await page.selectOption('#plSide', '1'); await page.fill('#plShelfNo', '2'); await page.fill('#plVol', '7'); await tap('#plPut'); await until(() => FP.own.length === 1); await W(500);
    await E(() => { FP.pick('A', FP.own[0].id, true); document.getElementById('fpA').scrollIntoView(); }); await tap('#fpA [data-do="walk"]'); await until(() => !FP.on); await E(() => { window.__noRender = false; }); await W(3000); await E(() => { window.__noRender = true; }); await until(() => /Shelf 2 \u00b7 Book 7/.test(document.getElementById('aim').textContent), null, 20000); await shown();
    L = await lines(); ok('your own book, at the place you gave: how it begins, and its number', /My Story|first line of my own/i.test(L[0]) && L[1] === 'Shelf 2 \u00b7 Book 7' && /^No\. /.test(L[2]), L); ok('tidy', !(await tidy()).length, await tidy()); await shot('4-own');
    // the spines of that shelf: the same rule, for your book (text from a later line on) and for the one beside it
    const head = await starts({}), beside = await E(async () => { const B = BabelTests, g = B.glow.find, o = await B.call('open', { c: { side: g.side, shelf: g.shelf, vol: 7, floor: g.floor, seg: g.seg } }); return B.BM.textOf(o.content, 0, 3200).replace(/\s+/g, ' ').trim().slice(0, 22); });
    await E(() => { const g = BabelTests.glow.find; BabelMyB.openShelf({ side: g.side, shelf: g.shelf, floor: g.floor, seg: g.seg }, 6); }); await W(3000);
    const pk = await E(() => [document.getElementById('pk6').textContent, document.getElementById('pk7').textContent]); ok('the spines show how their text begins', pk[0] === head.slice(0, 22) && pk[1] === beside, { pk, head, beside });
    await ctx.close();
  }
  ok('no errors in the page', !errors.length, errors); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
