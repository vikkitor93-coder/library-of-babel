// Immersive mode: the switch, an empty screen, Esc and Back open the menu, the ledger opens and shuts, a door stamp takes you there at once
// and LAST brings you back, a bookmark's ribbon takes you there, the finder's slip goes there, a letter copies the share code, the book you
// look at slides out and comes into your hands with its plate, the watch floats up when you fall, reduced motion, no letters under 11 px.
// Phone (360 x 644, DPR 3, touch) and PC (1280 x 800, mouse and keys).
//   tools/locked.sh node test/immersive.js [html] [phone,pc] [shots]     shots: pictures to test/shots/ledger-*.png as well
const { chromium } = require('./node_modules/playwright'), fs = require('fs'), path = require('path');
const HTML = process.argv[2] || path.join(__dirname, '../build/index.html'), WANT = (process.argv[3] || 'phone,pc').split(','), SHOTS = process.argv.includes('shots'), NM = path.join(__dirname, 'node_modules'), PICS = require('./places.js').pics;
const SIZES = { phone: [360, 644, 3, 1], pc: [1280, 800, 1, 0] }; let bad = 0; const ok = (n, c, i) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (i != null ? '  ' + (typeof i === 'string' ? i : JSON.stringify(i)) : '')); if (!c) bad++; };
const route = r => { const u = r.request().url(); if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' }); if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' }); if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' }); if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const s of WANT) {
    const [w, h, d, touch] = SIZES[s], ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: d, isMobile: !!touch, hasTouch: !!touch, permissions: ['clipboard-read', 'clipboard-write'] }), p = await ctx.newPage(), errs = [], T = s + ': ';
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|net::ERR|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 200)); }); await p.route('**/*', route);
    await p.addInitScript(() => { window.__forcePR = Math.min(2, window.devicePixelRatio || 1); });
    const E = (f, a) => p.evaluate(f, a), W = ms => p.waitForTimeout(ms), cdp = touch ? await ctx.newCDPSession(p) : null;
    const tch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    const swipe = async (x0, y0, x1, y1, n) => { n = n || 6; if (!touch) { await p.mouse.move(x0, y0); await p.mouse.down(); for (let i = 1; i <= n; i++) await p.mouse.move(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n); await p.mouse.up(); await W(80); return; } await E(() => { window.__noRender = true; }); await tch('touchStart', [{ x: x0, y: y0 }]); for (let i = 1; i <= n; i++) { await tch('touchMove', [{ x: x0 + (x1 - x0) * i / n, y: y0 + (y1 - y0) * i / n }]); await W(16); } await tch('touchEnd', []); await E(() => { window.__noRender = false; }); await W(80); };   // this machine draws a picture in half a second: a swipe would last seconds
    const tap = async (x, y) => { if (touch) { await E(() => { window.__noRender = true; }); await tch('touchStart', [{ x, y }]); await W(30); await tch('touchEnd', []); await E(() => { window.__noRender = false; }); } else await p.mouse.click(x, y); await W(150); };
    const at = (page, u, v, book) => E(([pg, u, v, bk]) => BabelLedger.screenOf(pg, u, v, bk ? BabelLedger.book.rig : null), [page, u, v, book]);
    const tapPage = async (page, u, v, book) => { const q = await at(page, u, v, book); if (!q) return false; await tap(q[0], q[1]); return true; };
    const dragPage = async (page, u0, v0, u1, v1) => { const a = await at(page, u0, v0), c = await at(page, u1, v1); if (!a || !c) return false; await swipe(a[0], a[1], c[0], c[1], 8); return true; };
    const shot = async name => { if (SHOTS) { await W(300); await p.screenshot({ path: PICS + 'ledger-' + name + '.png' }); console.log('  picture ' + PICS + 'ledger-' + name + '.png'); } };
    const settle = () => p.waitForFunction(() => { const L = BabelLedger; return (L.want ? L.open > 0.985 : L.open === 0) && !L.turn && L.slideT == null; }, null, { timeout: 20000 }).catch(() => { });
    const open = async () => { if (touch) await swipe(w * 0.7, h - 10, w * 0.7, h - 170); else await p.keyboard.press('Tab'); await settle(); await W(400); };
    const ensure = async () => { if (!(await E(() => BabelLedger.want))) await open(); };   // open it unless it is open already (a step that failed leaves it open)
    const shut = async () => { if (touch) await swipe(w * 0.5, h * 0.3, w * 0.5, h * 0.78); else await p.keyboard.press('Tab'); await settle(); };
    const place = () => E(() => { const B = BabelTests; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, 300); Object.assign(B.st, { x: 20, z: -16.4, y: 0.03, yaw: 0.35, pitch: -0.05 }); });
    const floor = () => E(() => BabelTests.BM.sNum(BabelTests.st.floor));
    await p.goto('http://app.test/?seed=7'); await p.waitForFunction(() => window.FP && FP.ready, null, { timeout: 120000 }); await E(() => document.getElementById('fpIn').click());
    await p.waitForFunction(() => window.BabelStart && BabelStart.done && window.LOOK && LOOK.stats, null, { timeout: 240000 }); await W(1500);
    await E(() => { BabelTests.st.paused = true; BabelTests.st.time = 600; LOOK.snapTime && LOOK.snapTime(); }); await place();
    // (a) the switch, an empty screen, Esc / Back opens the menu
    await E(() => document.getElementById('bMenu').click()); await W(200);
    ok(T + 'the switch is in the menu and turns it on', await E(() => { const s = document.getElementById('sImm'); if (!s) return null; s.click(); return s.checked && document.body.classList.contains('imm'); }));
    ok(T + 'it is saved on the device', await E(() => JSON.parse(localStorage.getItem('babel.look2.imm')) === true));
    await E(() => document.querySelector('#menu [data-close]').click()); await W(500);
    const shown = () => E(() => [...document.querySelectorAll('body *')].filter(e => { if (e.closest('canvas#gl,#immHint,#toast,#loading,script,style,svg,.ldInk')) return false; const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 2 && r.height > 2 && c.visibility !== 'hidden' && c.display !== 'none' && +c.opacity > 0.05 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth && (e.children.length === 0 && e.textContent.trim() || e.tagName === 'BUTTON'); }).map(e => e.id || e.className || e.tagName).slice(0, 8));
    let r = await shown(); ok(T + 'nothing on the screen while walking', r.length === 0, r); await shot(s + '-walking');
    if (touch) await E(() => history.back()); else await p.keyboard.press('Escape'); await W(500);
    ok(T + (touch ? 'the back button' : 'Esc') + ' opens the menu', await E(() => !document.getElementById('menu').classList.contains('hidden')));
    await E(() => document.querySelector('#menu [data-close]').click()); await W(300);
    // (b) the ledger: open, day and night, turn, shut
    await open(); r = await E(() => ({ open: BabelLedger.open, ink: [...document.querySelectorAll('.ldInk')].filter(c => c.style.display === 'block').length }));
    ok(T + 'the ledger opens (' + (touch ? 'a swipe up from the bottom edge' : 'Tab') + '), its pages inked', r.open > 0.98 && r.ink >= (touch ? 1 : 2), r); await shot(s + '-open-day');
    await E(() => { BabelTests.st.time = 23 * 60; LOOK.snapTime && LOOK.snapTime(); }); await W(1200); await shot(s + '-open-night'); await E(() => { BabelTests.st.time = 600; LOOK.snapTime && LOOK.snapTime(); }); await W(600);
    if (touch) { await swipe(w * 0.85, h * 0.45, w * 0.15, h * 0.46); await settle(); ok(T + 'a swipe turns to the next page', await E(() => BabelLedger.page === 1)); await shot(s + '-here'); }
    else { await p.keyboard.press('ArrowRight'); await settle(); ok(T + 'the arrow key turns the leaf', await E(() => BabelLedger.spread === 1)); await shot(s + '-map-doors'); await p.keyboard.press('ArrowLeft'); await settle(); }
    await shut(); ok(T + 'the ledger shuts (' + (touch ? 'a swipe down' : 'Tab') + ')', await E(() => BabelLedger.open === 0 && ![...document.querySelectorAll('.ldInk')].some(c => c.style.display === 'block')));
    await E(() => { BabelTests.st.pitch = -1.0; }); await W(900); await shot(s + '-look-down');
    ok(T + 'looking down, the shut ledger is in your hand', await E(() => BabelLedger.rig.root.visible));
    if (touch) { const q = await E(() => BabelLedger.closedAt()); if (q) await tap(q[0], q[1]); await settle(); ok(T + 'a tap on it opens it', await E(() => BabelLedger.open > 0.98)); await shut(); }
    await place(); await W(400);
    // (c) doors act at once; LAST brings you back
    await open(); if (touch) { await E(() => BabelLedger.go(0)); await settle(); await W(300); await tapPage(0, 100, 172); } else await tapPage(1, 310, 0.01 * 1239.7 + 51.9 * 2.5); await settle();
    ok(T + (touch ? 'a line of the contents' : 'a tab') + ' turns to the doors', await E(() => BabelLedger.page === 3), await E(() => BabelLedger.page)); await shot(s + '-doors');
    const x0 = await E(() => BabelTests.st.x); await tapPage(3, 84, 109); await W(2000);
    r = await E(() => ({ x: +BabelTests.st.x.toFixed(2), open: BabelLedger.open, back: BabelLedger.back })); ok(T + 'the stamp START takes you there at once, the ledger put away', Math.abs(r.x - x0) > 5 && r.open < 0.5 && r.back, r);
    await ensure(); await tapPage(3, 84, 203); await W(2000); r = await E(() => BabelTests.st.x); ok(T + 'the stamp LAST brings you back', Math.abs(r - x0) < 0.3, r);
    // the map: move the pin a floor up
    await ensure(); await E(() => BabelLedger.go(2)); await settle(); await W(300); await shot(s + '-map');
    const pin = await E(() => { const L = BabelLedger, c = ['L', 'R'].map(k => L.rig.ink[k]).find(c => c && c.page === 2), q = c && c.hot.find(q => q.drag); return q ? [q.x + q.w / 2, q.y + q.h / 2] : null; });
    if (pin) { await dragPage(2, pin[0], pin[1], pin[0], pin[1] - 38); await W(3000); } r = await floor(); ok(T + 'the map: move the pin a floor up and you are there', r === 1, r);
    await place();
    // bookmarks: pull the ribbon
    await E(() => { const B = BabelTests; B.teleport(B.BM.S(2), B.BM.S(0), 0, null, 300); B.addBookmark('Floor two'); }); await place(); await W(300);
    await ensure(); await E(() => BabelLedger.go(4)); await settle(); await W(300); await shot(s + '-bookmarks');
    await dragPage(4, 35, 80, 35, 140); await W(3000); r = await floor(); ok(T + 'pull the ribbon of a bookmark: you go there', r === 2, r);
    await place();
    // (d) find: write on the lines, a printed slip, Go there
    await ensure(); await E(() => BabelLedger.go(5)); await settle(); await W(300); await tapPage(5, 150, 110); await W(400);
    ok(T + 'a tap on the lines: a box to write in (the phone keyboard)', await E(() => document.activeElement && document.activeElement.id === 'ldInput'));
    await p.keyboard.type('it is raining and you are warm inside'); await W(300); await p.keyboard.press('Enter');
    await p.waitForFunction(() => BabelLedger.found && !BabelLedger.finding, null, { timeout: 120000 }).catch(() => { }); await W(1200); await shot(s + '-find');
    const want = await E(() => BabelLedger.found && BabelLedger.found.vols[0].coords); ok(T + 'the answer comes as a printed slip', !!want);
    await tapPage(5, 225, 330); await W(3000);
    r = await E(c => !!c && BabelTests.BM.sEq(BabelTests.st.floor, BabelTests.BM.sNorm(c.floor)) && !!BabelTests.glow.find && BabelTests.glow.find.vol === c.vol, want); ok(T + 'Go there on the slip takes you to the book, which glows', r);
    // (e) the book you look at slides out; a tap takes it in your hands, with its plate
    await W(2000); r = await E(() => BabelLedger.peek.k); ok(T + 'the book you look at slides a finger\'s width out', r > 0.9, r); await shot(s + '-peek');
    if (touch) await tap(w / 2, h / 2); else await p.keyboard.press('e'); await p.waitForFunction(() => BabelLedger.book.open > 0.98, null, { timeout: 15000 }).catch(() => { }); await W(1500);
    r = await E(() => ({ open: BabelLedger.book.open, plate: !!(BabelLedger.book.rig.ink.L && BabelLedger.book.rig.ink.L.on), held: BabelTests.held && BabelTests.held.kind })); ok(T + 'a tap takes it in your hands, open at the plate', r.open > 0.98 && r.plate, r); await shot(s + '-plate');
    if (!touch) { await p.keyboard.press('Control+f'); await p.waitForFunction(() => BabelSeek.SK.on, null, { timeout: 15000 }).catch(() => { }); await W(300); ok(T + 'Ctrl+F searches the book in your hands', await E(() => BabelSeek.SK.on && document.activeElement.id === 'skIn' && !document.getElementById('reader').classList.contains('hidden'))); await p.keyboard.press('Escape'); await W(200); ok(T + 'Esc shuts the search only', await E(() => !BabelSeek.SK.on && !document.getElementById('reader').classList.contains('hidden'))); await E(() => BabelTests.goBack()); await W(900); ok(T + 'then the book lies in your hands again', await E(() => BabelLedger.book.open > 0.98)); }
    if (touch) await swipe(w * 0.5, h * 0.62, w * 0.5, h * 0.2); else await p.keyboard.press('w'); await W(1500); ok(T + (touch ? 'swipe up' : 'W') + ': you keep it', await E(() => BabelLedger.book.open === 0 && BabelTests.held && BabelTests.held.kind === 'book'));
    // letters: tear off the slip, the code is copied
    await ensure(); await E(() => BabelLedger.go(7)); await settle(); await p.waitForFunction(() => BabelLedger.letter(), null, { timeout: 30000 }).catch(() => { }); await W(800); await shot(s + '-letters');
    const line = await E(() => BabelLedger.letter()), slip = await E(() => { const c = ['L', 'R'].map(k => BabelLedger.rig.ink[k]).find(c => c && c.page === 7), q = c && c.hot.find(q => q.drag); return q ? [q.x + q.w / 2, q.y + q.h / 2] : [150, 200]; }); await E(() => { window.__copied = null; document.addEventListener('copy', e => { window.__copied = e.target && e.target.value != null ? e.target.value : String(getSelection()); }, true); });   /* not https here: the copy goes the old way, through a selected text box */ const pre = await E(s => { const q = BabelLedger.screenOf(7, s[0], s[1]); const e = q && document.elementFromPoint(q[0], q[1]); return { q: q && q.map(Math.round), at: q && BabelLedger.at(q[0], q[1]), el: e && (e.id || e.className), ptrs: BabelLedger.ptr.size, drag: !!BabelLedger.drag, book: BabelLedger.book.want, want: BabelLedger.want }; }, slip); await tapPage(7, slip[0], slip[1]); await W(1500);
    r = await E(() => { const t = BabelLedger.torn, s = document.getElementById('copySheet'); return { copied: window.__copied, ok: t && t.ok, line: t && t.line, offered: s && !s.classList.contains('hidden') ? document.getElementById('copyText').value : null }; });
    ok(T + 'a letter: tear off the slip and the share code is copied (or offered to copy where the browser blocks it)', !!line && r.line === line && (r.ok || r.offered === line), Object.assign(r, { want: line, slip, pre, tap: await E(() => BabelLedger.lastTap) }));   // not https here: the browser may refuse the clipboard
    await shut();
    // (f) falling: the watch floats up with time and speed
    await E(() => { const B = BabelTests; B.teleport(B.BM.S(30), B.BM.S(0), 0, null, 300); Object.assign(B.st, { x: 20, z: -8, y: 1, pitch: -0.2, paused: false }); }); await p.waitForFunction(() => BabelLedger.watch.k > 0.97, null, { timeout: 20000 }).catch(() => { }); await W(800);
    r = await E(() => ({ k: BabelLedger.watch.k, dial: BabelLedger.watch.dial })); ok(T + 'falling: the watch floats up, its dial inked', r.k > 0.97 && r.dial, r); await shot(s + '-falling');
    await E(() => { BabelTests.st.paused = true; }); await place(); await W(800);
    // reduced motion: no gliding
    await p.emulateMedia({ reducedMotion: 'reduce' }); await E(() => BabelLedger.openIt()); await W(250); ok(T + 'reduced motion: the ledger is there at once', await E(() => BabelLedger.open === 1)); await E(() => BabelLedger.close()); await p.emulateMedia({ reducedMotion: 'no-preference' }); await W(300);
    // every page: no letters under 11 px
    await ensure(); for (let i = 0; i < 10; i++) { await E(i => BabelLedger.go(i), i); await settle(); await W(300); }
    r = await E(() => ({ ledger: +BabelLedger.minPx.toFixed(1), plate: +(BabelLedger.book.minPx || 99).toFixed(1), watch: +(BabelLedger.watch.minPx || 99).toFixed(1) })); ok(T + 'no letters under 11 px on any page, the plate or the watch', r.ledger >= 11 && r.plate >= 11 && r.watch >= 11, r);
    r = await E(() => { const n = o => { let t = 0, d = 0; o.traverse(m => { if (m.isMesh) { d++; t += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; } }); return [Math.round(t), d]; }, L = BabelLedger, cs = [...document.querySelectorAll('canvas.ldInk')].map(c => c.width * c.height);
      return { ledger: n(L.rig.root), book: n(L.book.rig.root), watch: L.watch.g ? n(L.watch.g) : null, pageMs: +(L.drawMs || 0).toFixed(1), pages: L.draws, canvasMpx: +(cs.reduce((a, b) => a + b, 0) / 1e6).toFixed(2), biggest: +(Math.max(...cs) / 1e6).toFixed(2) }; });
    console.log('  cost (triangles, draws):', JSON.stringify(r));
    // the LOBBY stamp takes you to the lobby
    await shut(); await place(); await ensure(); await E(() => BabelLedger.go(3)); await settle(); await W(300); await tapPage(3, 222, 109);
    await p.waitForFunction(() => window.BabelLobby && BabelLobby.on, null, { timeout: 120000 }).catch(() => { }); ok(T + 'the stamp LOBBY takes you to the lobby, the ledger put away', await E(() => BabelLobby.on && BabelLedger.open < 0.5)); await W(1500); await shot(s + '-lobby');
    ok(T + 'no errors', !errs.length, errs.slice(0, 3).join(' / ')); await ctx.close();
  }
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('FAILED', e); process.exit(2); });
