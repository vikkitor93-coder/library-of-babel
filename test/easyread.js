// Easy read: the button in the reader's top bar, for every way a book is opened. It toggles, keeps the page, remembers the choice, and the bar fits a narrow phone.
//   HTML=<abs>/build/index.html tools/locked.sh node test/easyread.js          (PICS=dir saves pictures)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const HTML = process.env.HTML || path.join(__dirname, '..', 'index.html'), PICS = process.env.PICS;
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errors = []; let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + (typeof i === 'string' ? i : JSON.stringify(i)) + ')' : '')); };
  const SIZES = [['360', { viewport: { width: 360, height: 644 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }], ['1280', { viewport: { width: 1280, height: 800 } }]];
  for (const [sn, view] of SIZES) {
    const ctx = await browser.newContext(Object.assign({ timezoneId: 'UTC' }, view)), page = await ctx.newPage(); page.setDefaultTimeout(120000);
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); }); page.on('pageerror', e => errors.push('pageerror ' + e.message)); await page.route('**/*', route);
    await page.addInitScript(() => { window.__noLobby = true; window.__forcePR = 0.5; });
    const E = (f, a) => page.evaluate(f, a), W = ms => page.waitForTimeout(ms), press = async s => { if (view.hasTouch) await page.locator(s).first().tap(); else await page.locator(s).first().click(); await W(250); };
    const ready = async () => { await page.goto('http://app.test/?dev=1&seed=7&front=books'); await page.waitForFunction(() => window.BabelFront && FP.ready); await E(() => BabelFront.frontIn()); await page.waitForFunction(() => BabelStart.done); await E(() => { BabelTests.NPC.off = true; }); await W(500); await E(() => { window.__noRender = true; }); };
    const open = () => page.waitForFunction(() => !document.getElementById('reader').classList.contains('hidden') && BabelTests.st.book && !/Looking up/.test(document.getElementById('rWhere').textContent)), shut = async () => { await E(() => BabelFront.t.closeAll()); await W(150); };
    const state = () => E(() => { const b = BabelTests.st.book, r = document.getElementById('rEasy').getBoundingClientRect(), flow = !document.getElementById('flow').classList.contains('hidden'); return { flow, on: document.getElementById('rEasy').getAttribute('aria-pressed') === 'true', p: flow ? BabelFront.RV.p : b.page, w: r.width, h: r.height }; });
    const fits = () => E(() => { const h = document.querySelector('#reader .sh-head'), B = [...h.children].filter(x => x.getClientRects().length), R = B.map(x => x.getBoundingClientRect()), bad = [];
      if (h.scrollWidth > h.clientWidth + 1) bad.push('the bar overflows'); B.forEach((x, i) => { const r = R[i]; if (r.left < -0.5 || r.right > innerWidth + 0.5) bad.push((x.id || x.tagName) + ' is off the screen'); if (R.some((o, j) => j < i && r.left < o.right - 0.5 && o.left < r.right - 0.5 && r.top < o.bottom - 0.5 && o.top < r.bottom - 0.5)) bad.push((x.id || x.tagName) + ' overlaps'); if (x.tagName === 'BUTTON' && (r.width < 43.5 || r.height < 43.5)) bad.push((x.id || x.getAttribute('aria-label')) + ' is ' + Math.round(r.width) + 'x' + Math.round(r.height)); });
      if (['rEasy', 'rSpread'].some(id => parseFloat(getComputedStyle(document.getElementById(id)).fontSize) < 8)) bad.push('letters under 8 px'); if (document.getElementById('rTitle').getBoundingClientRect().width < 40) bad.push('no room for the title'); return bad; });
    const shot = async name => { if (!PICS) return; await E(() => { document.getElementById('toast').style.visibility = 'hidden'; }); await page.screenshot({ path: `${PICS}/easyread-${sn}-${name}.png` }); await E(() => { document.getElementById('toast').style.visibility = ''; }); };
    const shot_ = async name => { if (!PICS) return; await E(() => { document.getElementById('toast').style.visibility = 'hidden'; }); await page.screenshot({ path: `${PICS}/${name.replace('spread-', 'spread-' + sn + '-')}.png` }); await E(() => { document.getElementById('toast').style.visibility = ''; }); };
    await ready();
    const spread = () => E(() => { const lv = [...document.querySelectorAll('#spBook .leaf')], box = document.getElementById('spread').getBoundingClientRect(), r = lv.map(x => x.getBoundingClientRect()), n = document.getElementById('rSpread');
      return { on: n.getAttribute('aria-pressed') === 'true', w: n.getBoundingClientRect().width, h: n.getBoundingClientRect().height, pages: lv.map(x => +x.dataset.p), seen: lv.length === 2 && box.width > 0 && r.every(q => q.width > 40 && q.left >= box.left - 0.5 && q.right <= box.right + 0.5 && q.top >= box.top - 0.5 && q.bottom <= box.bottom + 0.5 && q.left >= 0 && q.right <= innerWidth && q.bottom <= innerHeight), fill: r.length === 2 ? +Math.max((r[1].right - r[0].left) / box.width, r[0].height / box.height).toFixed(2) : 0 }; });
    // Both pages, from whichever view is up: the whole opening is seen, and off returns to the same place
    const both = async T => { const was = await state(), top = await E(() => document.getElementById(document.getElementById('flow').classList.contains('hidden') ? 'page' : 'flow').scrollTop);
      await press('#rSpread'); const s = await spread(), l = was.p % 2 ? was.p : was.p - 1; ok(T + 'Both pages: two whole pages on the screen', s.on && s.w >= 43.5 && s.h >= 43.5 && s.seen && s.fill > 0.9 && s.pages[0] === l && s.pages[1] === l + 1, { s, p: was.p });
      const bad = await fits(); ok(T + 'the bar fits with both pages up', !bad.length, bad.join('; ') || undefined);
      await press('#rSpread'); const now = await state(), t2 = await E(() => document.getElementById(document.getElementById('flow').classList.contains('hidden') ? 'page' : 'flow').scrollTop); ok(T + 'again: back where he was', !(await spread()).on && now.flow === was.flow && now.p === was.p && Math.abs(t2 - top) < 3, { was, now, top, t2 }); };

    const sources = {
      'shelf book': () => E(async () => { const { call, openBookAt } = BabelFront.t, BM = BabelTests.BM, q = (await call('addr', { kind: 'rand', seed: 3 })).coords; await openBookAt({ side: q.side, shelf: q.shelf, vol: q.vol, floor: BM.sNorm(q.floor), seg: BM.sNorm(q.seg) }, { page: 0 }); }),
      'found by Find a book': () => E(async () => { document.getElementById('fText').value = 'Meet me by the old oak tree at noon.'; document.getElementById('fPage').value = 9; document.getElementById('fSur').value = 'blank'; await BabelTests.runFind(false); await BabelTests.goFound(); }),
      'mined pair': () => E(async () => { const s = FP.items('B').find(b => b.kind === 'series'); await BabelFront.frontRead(FP.serOf(s.ser.id)[0].id, 'en', { start: true }); }),
      'front page book': () => E(() => BabelFront.frontRead('universal', 'en', { start: true })),
      'his own text': () => E(async () => { if (!FP.own.some(x => x.id === 'owntest')) { await BabelFront.t.ownPut('owntest', Array.from({ length: 80 }, (_, i) => 'Paragraph ' + i + '. A line of my own text, long enough to fill some pages of a book in this library, and then some more.').join('\n\n')); FP.own.push({ id: 'owntest', title: 'My own', words: 2000, at: Date.now() }); } await BabelFront.frontRead('owntest', '', { start: true }); }),
      'painted page': () => E(async () => { const { call, openBookAt } = BabelFront.t, BM = BabelTests.BM, content = new Uint8Array(BM.N); for (let i = 0; i < BM.PAGE; i++) content[i] = (i * 7) % 95; const q = (await call('addr', { kind: 'rand', seed: 4 })).coords; await openBookAt({ side: q.side, shelf: q.shelf, vol: q.vol, floor: BM.sNorm(q.floor), seg: BM.sNorm(q.seg) }, { content, page: 0 }); }),
      'from a Share code': async () => { await E(async () => { const { call, openBookAt } = BabelFront.t, BM = BabelTests.BM, q = (await call('addr', { kind: 'rand', seed: 5 })).coords; const c = { side: q.side, shelf: q.shelf, vol: q.vol, floor: BM.sNorm(q.floor), seg: BM.sNorm(q.seg) }; await openBookAt(c, { page: 4, recipe: { b: { k: 'r', sd: 5 }, df: 0, ds: 0 } }); window.__code = await BabelFront.codeOf(BabelFront.refOf(BabelTests.st.book)); BabelFront.t.closeAll(); }); await E(() => BabelFront.codeGo(window.__code)); },
      'immersive (ledger)': () => E(async () => { const { call, openBookAt, immApply } = BabelFront.t, BM = BabelTests.BM; BabelImm.force = true; immApply(); const q = (await call('addr', { kind: 'rand', seed: 6 })).coords; await openBookAt({ side: q.side, shelf: q.shelf, vol: q.vol, floor: BM.sNorm(q.floor), seg: BM.sNorm(q.seg) }, { page: 0 }); }),
      'left by others': () => E(async () => { const { call, openBookAt, immApply } = BabelFront.t, BM = BabelTests.BM; BabelImm.force = false; immApply(); const q = (await call('addr', { kind: 'rand', seed: 8 })).coords; await openBookAt(Object.assign({}, { side: q.side, shelf: q.shelf, vol: q.vol, floor: BM.sNorm(q.floor), seg: BM.sNorm(q.seg) }, { left: true }), { page: 0 }); }),
      'a curio that changes': () => E(() => BabelFront.frontRead('flip', 'en', { start: true })),
    };
    for (const [name, go] of Object.entries(sources)) {
      const T = sn + ' ' + name + ': ';
      try {
        await E(() => localStorage.removeItem('babel.look2.easyread')); await go(); await open(); await W(500);
        let a = await state(); ok(T + 'the button is there and shows the state', a.w >= 43.5 && a.h >= 43.5 && a.on === a.flow, a);
        const bad = await fits(); ok(T + 'the top bar fits', !bad.length, bad.join('; ') || undefined);
        if (a.flow) { await press('#rEasy'); a = await state(); }
        ok(T + 'off shows the real page', !a.flow && !a.on, a); await both(T + 'real page: ');
        // a page with text, not the first
        const want = await E(() => { const b = BabelTests.st.book, F = BabelFront.t.flowMake(BabelFront.easyBook(b)), q = F.pages[Math.min(F.pages.length - 1, F.pages.findIndex(x => x.p >= b.page) + 2)]; BabelFront.t.showPage(q.p); return q.p; });
        if (name === 'shelf book' || name === 'front page book') await shot(name.split(' ')[0] + '-off');
        await press('#rEasy'); await W(600); a = await state(); ok(T + 'on: the reading view, at the same page', a.flow && a.on && a.p === want, { want, a });
        ok(T + 'it has letters', await E(() => document.getElementById('flowText').textContent.length > 20));
        ok(T + 'the bar fits when on', !(await fits()).length); await both(T + 'easy read: ');
        if (name === 'shelf book' || name === 'front page book') await shot(name.split(' ')[0] + '-on');
        await press('#rEasy'); a = await state(); ok(T + 'off again: the same page', !a.flow && a.p === want, { want, a });
        await press('#rEasy'); await W(400); await E(() => { document.getElementById('flow').scrollTop += 900; }); await W(600); const at = await state(); await press('#rEasy'); a = await state(); ok(T + 'after scrolling, off goes to the page he was at', !a.flow && a.p === at.p, { at: at.p, a: a.p });
        await shut();
      } catch (e) { ok(T + 'runs', false, e.message.split('\n')[0]); await shut().catch(() => { }); }
    }

    // a tap on a spot of the overview goes in there
    await E(() => localStorage.removeItem('babel.look2.easyread')); await sources['shelf book'](); await open(); await W(400); await E(() => BabelFront.t.showPage(7)); await shot_('spread-off');
    await press('#rSpread'); await shot_('spread-on');
    const spot = () => E(() => { const r = document.querySelector('#spBook .leaf:last-child pre').getBoundingClientRect(); return [r.left + r.width * 0.75, r.top + r.height * 0.8]; }), tapAt = async ([x, y]) => { if (view.hasTouch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); await W(500); };
    const right = (await spread()).pages[1]; await tapAt(await spot()); let z = await E(() => { const r = document.getElementById('pageText').getBoundingClientRect(), v = document.getElementById('page').getBoundingClientRect(); return { u: (v.left + v.width / 2 - r.left) / r.width, v: (v.top + v.height / 2 - r.top) / r.height, x: [(r.left + r.width * 0.75 - v.left) / v.width, (r.top + r.height * 0.8 - v.top) / v.height], px: +document.getElementById('pageText').dataset.px, p: BabelTests.st.book.page }; });
    ok(sn + ' a tap on the overview: that page, close up, with that spot in view', !(await spread()).on && z.p === right && z.px >= 15 && z.x.every(q => q >= 0 && q <= 1), z); await shot_('spread-tapped');
    await press('#rSpread'); await press('#rNext'); let s2 = await spread(); ok(sn + ' the arrows turn two pages', s2.pages[0] === 9 && s2.pages[1] === 10, s2.pages); await press('#rSpread'); ok(sn + ' off after turning: at the page he turned to', (await state()).p === 9, (await state()).p);
    await press('#rEasy'); await press('#rSpread'); await shot_('spread-from-easy'); await tapAt(await spot()); ok(sn + ' from easy read a tap goes back into easy read', (await state()).flow && !(await spread()).on, await state()); await press('#rEasy'); await shut();
    if (sn === '360') { await page.setViewportSize({ width: 644, height: 360 }); await W(400); await sources['front page book'](); await open(); await W(400); if ((await state()).flow) await press('#rEasy'); await press('#rSpread'); const s = await spread(); ok('landscape: the whole opening, using the screen', s.seen && s.fill > 0.9, s); ok('landscape: the bar is one line', await E(() => document.querySelector('#reader .sh-head').offsetHeight < 70)); const bad = await fits(); ok('landscape: the bar fits', !bad.length, bad.join('; ') || undefined); await shot_('spread-landscape'); await shut(); await page.setViewportSize(view.viewport); await W(300); }

    // the choice is kept for the next book, of any kind, and over a reload
    await E(() => localStorage.removeItem('babel.look2.easyread'));
    await sources['shelf book'](); await open(); await W(300); ok(sn + ' never chosen: a shelf book opens on its page', !(await state()).flow); await press('#rEasy'); await shut();
    await sources['painted page'](); await open(); await W(300); ok(sn + ' chosen on: the next book opens easy', (await state()).flow); await shut();
    await ready(); await sources['shelf book'](); await open(); await W(300); ok(sn + ' still on after a reload', (await state()).flow); await press('#rEasy'); await shut();
    await sources['front page book'](); await open(); await W(300); ok(sn + ' chosen off: a front page book opens on its page too', !(await state()).flow);
    if (sn === '1280') {
      await page.keyboard.press('v'); await W(500); ok(sn + ' the key V turns it on', (await state()).flow); await page.keyboard.press('v'); await W(300); ok(sn + ' and off', !(await state()).flow);
      await page.keyboard.press('o'); await W(400); ok(sn + ' the key O shows both pages', (await spread()).on); await page.keyboard.press('o'); await W(300); ok(sn + ' and off again', !(await spread()).on); ok(sn + ' its tooltip names the key', await E(() => document.getElementById('rSpread').title === 'Both pages (O)'));
      await page.locator('#rPage').click(); await page.keyboard.press('v'); await W(200); ok(sn + ' not while typing a page number', !(await state()).flow);
      ok(sn + ' the tooltip names the key', await E(() => document.getElementById('rEasy').title === 'Easy read (V)'));
    } else ok(sn + ' no key in the tooltip on a phone', await E(() => !document.getElementById('rEasy').title));
    await shut();
    // dev scenes
    for (const id of ['dEasy', 'dEasyShelf']) { await E(() => localStorage.removeItem('babel.look2.easyread')); await E(i => document.getElementById(i).click(), id); await open(); await W(400); ok(sn + ' dev scene ' + id + ' opens straight into easy read', (await state()).flow); await shut(); }
    await E(() => localStorage.removeItem('babel.look2.easyread')); await E(() => document.getElementById('dSpread').click()); await open(); await W(600); ok(sn + ' dev scene: both pages', (await spread()).on); await shut();
    await ctx.close();
  }
  ok('no errors', !errors.length, errors.slice(0, 3).join(' | ') || undefined); await browser.close(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
