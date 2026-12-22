// Pictures and checks of the interface (every panel, several screen sizes).
//   tools/locked.sh node tools/ui-shots.js <html> <outdir> [state,state,...|all] [--sizes 412x905,360x740,905x412,1280x800] [--dpr 2] [--check]      MINFONT=8 in front: like the owner's phone (360x644, dpr 3)
// --check also measures: cut-off or overlapping controls, small touch targets, text contrast, names for screen readers.
const { chromium } = require('../test/node_modules/playwright'); const fs = require('fs'), path = require('path');
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; };
const HTML = A[0], OUT = A[1], WANT = (A[2] && !A[2].startsWith('--') ? A[2] : 'all'), SIZES = opt('sizes', '412x905').split(','), DPR = +opt('dpr', 2), CHECK = A.includes('--check');
const NM = path.join(__dirname, '../test/node_modules');
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
  if (u.includes('fonts.g')) return r.fulfill({ body: '', contentType: 'text/css' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
const id = i => `document.getElementById('${i}')`;
let page;
const E = (f, a) => page.evaluate(f, a), W = ms => page.waitForTimeout(ms);
const spot = (o, t) => E(([o, t]) => { const B = BabelTests, s = B.st; if (t != null) s.time = t; s.fly = false; Object.assign(s, o); if (window.LOOK && LOOK.snapTime) LOOK.snapTime(); }, [o, t == null ? null : t]);
const home = async () => { await E(() => { const B = BabelTests; while (B.navStack.length) B.goBack(); if (B.ed.on) B.exitEditor(); if (B.pose) document.getElementById('poseUp').click(); if (B.held) document.getElementById('hDrop').click(); B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); if (B.pl) { B.pl.falling = false; B.pl.vy = 0; } B.st.paused = true; ['errbar', 'work', 'markLayer', 'bReturn', 'bResults', 'joy', 'loading'].forEach(i => document.getElementById(i).classList.add('hidden')); document.getElementById('toast').style.opacity = 0; }); };
const live = async ms => { await E(() => { window.__noRender = false; }); await W(ms || 450); await E(() => { window.__noRender = true; }); };
const DAY = { x: 9, z: -16.9, y: 0.03, yaw: -Math.PI / 2 - 0.3, pitch: 0.08 };
const S = {
  hud: async () => { await home(); await spot(DAY, 600); await live(700); },
  hudnight: async () => { await home(); await spot(DAY, 1410); await live(700); },
  hudaim: async () => { await home(); await spot({ x: 14, z: -16.7, y: 0.03, yaw: 0, pitch: 0.02 }, 600); await live(700); },
  hudperson: async () => { await home(); await spot({ x: 1.7, z: -16.9, y: 0.03, yaw: 0, pitch: 0.12 }, 600); await live(700); },
  hudfar: async () => { await home(); await E(async () => { const B = BabelTests, c = (await B.call('addr', { kind: 'rand', seed: 77 })).coords; B.teleport(B.BM.sNorm(c.floor), B.BM.sNorm(c.seg), c.side, { b: { k: 'r', sd: 77 }, df: 0, ds: 0 }, 300); }); await W(800); await spot({ yaw: -1.2, pitch: 0 }, 525600 * 341 + 700); await live(700); },
  hudheld: async () => { await home(); await spot({ x: 14, z: -16.7, y: 0.03, yaw: 0, pitch: -0.05 }, 600); await E(() => { const B = BabelTests; B.takeBook({ side: 0, shelf: 3, vol: 412, floor: B.st.floor, seg: B.st.seg }); }); await live(600); },
  hudfall: async () => { await home(); await spot({ x: 20, z: -13.6, y: 1.2, yaw: Math.PI, pitch: -0.5 }, 600); await E(() => { const B = BabelTests; B.st.paused = true; B.sim(70, 0, 0); }); await live(120); },
  hudstairs: async () => { await home(); await spot({ x: -0.4, z: -19.2, y: 0.03, yaw: 0, pitch: 0.1 }, 600); await live(900); },
  hudstairsheld: async () => { await home(); await spot({ x: 14, z: -16.7, y: 0.03, yaw: 0, pitch: -0.05 }, 600); await E(() => { const B = BabelTests; B.takeBook({ side: 0, shelf: 3, vol: 412, floor: B.st.floor, seg: B.st.seg }); document.getElementById('toast').style.opacity = 0; }); await spot({ x: -0.4, z: -19.2, y: 0.03, yaw: 0, pitch: 0.1 }, 600); await live(1100); },
  hudpose: async () => { await home(); await spot({ x: 20, z: -15.8, y: 0.03, yaw: Math.PI, pitch: -0.5 }, 600); await E(() => { const B = BabelTests, o = B.TPL.objects.find(x => x.inter === 'lean'), a = B.actionsFor({ o, cell: { si: 0, fi: 0, side: 0 } }).find(x => /Lean/.test(x[0])); if (a) a[1](); }); await live(600); },
  hudback: async () => { await home(); await spot(DAY, 600); await E(() => { ['bReturn', 'bResults'].forEach(i => document.getElementById(i).classList.remove('hidden')); }); await live(500); },
  hudjoy: async () => { await home(); await spot(DAY, 600); await E(() => { const j = document.getElementById('joy'); j.style.left = '96px'; j.style.top = (innerHeight - 170) + 'px'; j.classList.remove('hidden'); document.getElementById('knob').style.transform = 'translate(18px,-30px)'; document.getElementById('bSprint').classList.add('on'); }); await live(500); },
  toast: async () => { await home(); await spot(DAY, 600); await E(() => { const t = document.getElementById('toast'); t.textContent = 'You are on the top floor, the highest segment.'; t.style.opacity = 1; const h = document.getElementById('hint'); h.style.display = ''; h.style.opacity = 1; }); await live(500); },
  menu: async () => { await home(); await E(() => { const B = BabelTests; if (!B.bookmarks.length) { B.addBookmark('Book 413, p. 1', { shelf: 3, vol: 412, page: 0 }, { side: 0, shelf: 3, vol: 412, floor: B.st.floor, seg: B.st.seg }); B.addBookmark('It was a dark and stormy night', {}, null, null); } document.getElementById('toast').style.opacity = 0; }); await page.click('#bMenu'); await W(300); },
  menu2: async () => { await S.menu(); await scroll('#menu .sh-body', 1); }, menu3: async () => { await S.menu(); await scroll('#menu .sh-body', 2); }, menu4: async () => { await S.menu(); await scroll('#menu .sh-body', 3); }, menu5: async () => { await S.menu(); await scroll('#menu .sh-body', 4); }, menu6: async () => { await S.menu(); await scroll('#menu .sh-body', 5); },
  menuend: async () => { await S.menu(); await scroll('#menu .sh-body', 99); },
  map: async () => { await home(); await E(async () => { const B = BabelTests, mp = B.mp; if (!mp.outlineReady && !mp.bounds) { const b = await B.call('bounds', {}); mp.bounds = { f: b.f, s: b.s, sig: B.G.layout.shelves + 'x' + B.G.layout.perShelf }; mp.rects = null; } }); await page.click('#bMap'); await page.waitForFunction(() => BabelTests.mp.you && BabelTests.mp.bounds, null, { timeout: 30000 }); await E(() => { document.getElementById('m2d').click(); document.getElementById('mMe').click(); }); await W(500); },
  mappick: async () => { await S.map(); await E(() => { BabelTests.mp.z = 1.2; }); await E(() => BabelTests.pickAtAsync(60, -70, 0)); await W(400); },
  mapwhole: async () => { await S.map(); await E(() => document.getElementById('mAll').click()); await W(900); },
  map3: async () => { await S.map(); await E(() => { BabelTests.mp.z = 0.5; document.getElementById('m3d').click(); }); await W(900); },
  map3whole: async () => { await S.map(); await E(() => { document.getElementById('m3d').click(); document.getElementById('mAll').click(); }); await W(1200); },
  goto: async () => { await S.mappick(); await E(() => document.getElementById('mGoHere').click()); await W(300); },
  quick: async () => { await S.map(); await E(() => document.getElementById('mQuick').click()); await W(300); },
  finder: async () => { await home(); await page.click('#bFind'); await W(300); },
  found: async () => { await S.finder(); await page.fill('#fText', 'It was a dark and stormy night'); await E(() => { document.getElementById('fPage').value = 12; document.getElementById('fLine').value = 9; document.getElementById('fCol').value = 14; }); await E(() => document.getElementById('fGo').click()); await page.waitForSelector('#fOut [data-go]', { timeout: 30000 }); await W(200); await E(() => document.querySelector('#fOut [data-go]').scrollIntoView({ block: 'center' })); await W(200); },
  reader: async () => { await S.found(); await E(() => document.querySelector('#fOut [data-go]').click()); await page.waitForFunction(() => !document.getElementById('reader').classList.contains('hidden'), null, { timeout: 30000 }); await W(700); await E(() => { document.getElementById('toast').style.opacity = 0; }); },
  readerzoom: async () => { await S.reader(); await E(() => document.getElementById('rZoom').click()); await W(500); },
  readerwhy: async () => { await S.reader(); await E(() => { if (document.getElementById('rZoom').classList.contains('on')) document.getElementById('rZoom').click(); document.getElementById('rWhy').click(); }); await W(400); },
  readerfirst: async () => { await home(); await E(async () => { const B = BabelTests; await B.openBookAt({ side: 0, shelf: 0, vol: 0, floor: B.BM.S(0), seg: B.BM.S(0) }, { page: 0 }); }); await W(700); },
  shelf: async () => { await home(); await spot({ x: 14, z: -16.7, y: 0.03, yaw: 0, pitch: 0.02 }, 600); await live(300); await E(() => { const B = BabelTests; B.openShelf({ side: 0, shelf: 3, floor: B.st.floor, seg: B.st.seg }, 412); }); await W(2200); },
  shelf0: async () => { await home(); await spot({ x: 14, z: -16.95, y: 0.03, yaw: 0, pitch: 0.02 }, 600); await live(700); await E(() => { const B = BabelTests, r = B.centerHit(); window.__sl = r.slot; }); await page.screenshot({ path: path.join(OUT, 'shelf0-3d.png') }); await E(() => { const B = BabelTests, r = B.centerHit(); B.openShelf({ side: 0, shelf: r.shelf, floor: B.st.floor, seg: B.st.seg }, r.slot); }); await W(3500); },
  number: async () => { await home(); await E(async () => { const B = BabelTests, c = (await B.call('addr', { kind: 'rand', seed: 99 })).coords; await B.openFullNumber(B.BM.sNorm(c.floor), 'Floor'); }); await W(400); },
  dev: async () => { await home(); await E(() => document.getElementById('devbtn').click()); await W(300); }, dev2: async () => { await S.dev(); await scroll('#dev .sh-body', 99); },
  note: async () => { await home(); await E(() => { document.getElementById('markLayer').classList.remove('hidden'); const b = document.getElementById('markBox'); b.classList.remove('hidden'); Object.assign(b.style, { left: '90px', top: '220px', width: '180px', height: '140px' }); }); await W(200); },
  notesheet: async () => { await home(); await E(() => { document.getElementById('dMark').click(); }); await page.mouse.move(100, 200); await page.mouse.down(); await page.mouse.move(260, 330); await page.mouse.up(); await W(400); },
  act: async () => { await home(); await spot({ x: 14, z: -16.7, y: 0.03, yaw: 0, pitch: 0.02 }, 600); await live(300); await E(() => BabelTests.interact()); await W(300); },
  read: async () => { await home(); await E(() => { const B = BabelTests, o = B.TPL.objects.find(x => x.tag === 'rules'); B.actionsFor({ o, cell: { si: 0, fi: 0, side: 0 } }).find(a => /Read/.test(a[0]))[1](); }); await W(300); },
  kiosk: async () => { await home(); await spot({ x: 2.1, z: -16.95, y: 0.03, yaw: Math.PI + 0.12, pitch: -0.3 }, 600); await live(300); await E(() => { const B = BabelTests, o = B.TPL.objects.find(x => x.inter === 'kiosk'); B.openKiosk({ o, cell: { si: 0, fi: 0, side: 0, M: null } }); }); await W(300); },
  work: async () => { await home(); await live(200); await E(() => { document.getElementById('workMsg').textContent = 'Finding the exact edge…'; const b = document.getElementById('workProg'); b.value = 0.4; document.getElementById('work').classList.remove('hidden'); }); await W(250); },
  error: async () => { await home(); await live(200); await E(() => { document.getElementById('errText').textContent = 'Test error from the dev menu @index.html:1204. The page keeps running; the error is kept in the log.'; document.getElementById('errbar').classList.remove('hidden'); }); await W(250); },
  loading: async () => { await home(); await E(() => document.getElementById('loading').classList.remove('hidden', 'gone')); await W(1700); },
  editor: async () => { await home(); await E(() => { window.__noRender = false; BabelTests.enterEditor(); }); await W(900); await E(() => { window.__noRender = true; }); },
  edobj: async () => { await S.editor(); await E(() => { window.__noRender = false; BabelTests.edSelect('kiosk'); }); await W(700); await E(() => { window.__noRender = true; }); },
  edlist: async () => { await S.editor(); await E(() => document.getElementById('eList').click()); await W(300); },
  edset: async () => { await S.editor(); await E(() => document.getElementById('eSet').click()); await W(300); },
  edadd: async () => { await S.editor(); await E(() => document.getElementById('eAdd').click()); await W(300); },
  edpre: async () => { await S.editor(); await E(() => document.getElementById('ePre').click()); await W(300); },
};
async function scroll(sel, n) { await E(([s, n]) => { const e = document.querySelector(s); e.scrollTop = n * (e.clientHeight - 60); }, [sel, n]); await W(150); }
// measured checks, run in the page
function audit() {
  const out = [], W = innerWidth, H = innerHeight, vis = e => { if (!e || !e.getClientRects().length) return false; const s = getComputedStyle(e); return s.visibility !== 'hidden' && +s.opacity > 0.05 && s.display !== 'none'; };
  const chain = e => { let x = e, o = 1; while (x && x !== document.documentElement) { o *= +getComputedStyle(x).opacity; x = x.parentElement; } return o; };
  const name = e => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.className && e.className.baseVal === undefined ? '.' + String(e.className).trim().replace(/\s+/g, '.') : '')) + (e.textContent ? ' "' + e.textContent.trim().slice(0, 24).replace(/\s+/g, ' ') + '"' : '');
  const over_ = ['work', 'markLayer', 'errbar'].map(i => document.getElementById(i)).filter(e => e && !e.classList.contains('hidden')), sh = document.querySelector('.sheet:not(.hidden)'), ld = document.getElementById('loading'), top = !ld.classList.contains('hidden') ? ld : over_[0] || sh;
  const live = e => !top || top.contains(e) || over_.some(o => o.contains(e)) || document.getElementById('toast').contains(e) || (top.id === 'errbar' && !(sh && !sh.contains(e)));
  const onTop = e => { const r = e.getBoundingClientRect(), x = Math.min(W - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(H - 1, Math.max(0, r.top + r.height / 2)); const h = document.elementFromPoint(x, y); return h && (h === e || e.contains(h) || h.contains(e)) ? null : h; };
  const inScroll = e => { let x = e.parentElement; while (x) { const s = getComputedStyle(x); if (/(auto|scroll)/.test(s.overflowY + s.overflowX) && (x.scrollHeight > x.clientHeight + 1 || x.scrollWidth > x.clientWidth + 1)) return x; x = x.parentElement; } return null; };
  // controls: on screen, not covered, big enough, named
  const ctl = [...document.querySelectorAll('button,input,select,textarea,summary,a[href]')].filter(e => live(e) && vis(e) && chain(e) > 0.05);
  const rects = [];
  for (const e of ctl) {
    const r = e.getBoundingClientRect(), sc = inScroll(e), clipped = sc && (() => { const s = sc.getBoundingClientRect(); return r.bottom < s.top || r.top > s.bottom || r.right < s.left || r.left > s.right; })();
    if (clipped) continue;
    if (!sc && (r.left < -0.5 || r.top < -0.5 || r.right > W + 0.5 || r.bottom > H + 0.5)) out.push('OFF SCREEN ' + name(e) + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round));
    const lab = e.closest('label'), box = lab && /checkbox|radio/.test(e.type) ? lab.getBoundingClientRect() : r;
    if ((box.width < 43.5 || box.height < 43.5) && !e.classList.contains('num-btn')) out.push('SMALL ' + name(e) + ' ' + Math.round(box.width) + 'x' + Math.round(box.height));
    if (!e.disabled) { const h = onTop(e); if (h && !(sc)) out.push('COVERED ' + name(e) + ' by ' + name(h)); }
    const nm = e.getAttribute('aria-label') || e.textContent.trim() || e.title || (e.labels && e.labels.length && e.labels[0].textContent.trim()) || e.placeholder; if (!nm) out.push('NO NAME ' + name(e));
    if (e.tagName === 'BUTTON' && !e.classList.contains('num-btn') && (e.scrollWidth > e.clientWidth + 1.5 || e.scrollHeight > e.clientHeight + 2.5)) out.push('TEXT CUT ' + name(e) + ' ' + e.scrollWidth + '>' + e.clientWidth + ' ' + e.scrollHeight + '>' + e.clientHeight);
    rects.push([e, r]);
  }
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) { const [a, p] = rects[i], [b, q] = rects[j]; if (a.contains(b) || b.contains(a)) continue; const ox = Math.min(p.right, q.right) - Math.max(p.left, q.left), oy = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top); if (ox > 1.5 && oy > 1.5 && !onTop(a) && !onTop(b)) out.push('OVERLAP ' + name(a) + ' / ' + name(b) + ' ' + Math.round(ox) + 'x' + Math.round(oy)); }
  // text: floating boxes overlapping, page wider than the screen, contrast against the nearest solid background
  if (document.documentElement.scrollWidth > W + 1) out.push('PAGE WIDER THAN SCREEN ' + document.documentElement.scrollWidth);
  if (top) for (const e of top.querySelectorAll('*')) { if (!vis(e)) continue; const s = getComputedStyle(e); if (e.scrollWidth > e.clientWidth + 2 && s.overflowX !== 'visible' && s.overflowX !== 'auto' && s.overflowX !== 'scroll' && e.clientWidth && !/INPUT|TEXTAREA|SELECT/.test(e.tagName) && !e.closest('#spines') && !e.closest('svg')) out.push('CLIPPED ' + name(e) + ' ' + e.scrollWidth + '>' + e.clientWidth); const r = e.getBoundingClientRect(); if (r.width && r.right > W + 1 && !inScroll(e) && !e.closest('svg')) out.push('PAST THE RIGHT EDGE ' + name(e)); }
  const px = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(',').map(Number); return [v[0], v[1], v[2], v[3] == null ? 1 : v[3]]; };
  const lum = c => { const f = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const over = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3]));
  const seen = new Set(), tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (tw.nextNode()) { const t = tw.currentNode; if (!t.nodeValue.trim()) continue; const e = t.parentElement; if (!e || /SCRIPT|STYLE|OPTION/.test(e.tagName) || !live(e) || !vis(e) || chain(e) < 0.6 || seen.has(e)) continue; seen.add(e); const r = e.getBoundingClientRect(); if (r.bottom < 0 || r.top > H) continue;
    if (e.disabled || (e.closest('button') && e.closest('button').disabled)) continue;
    const cs = getComputedStyle(e); let fg = px(cs.color), x = e, layers = [], solid = false; while (x) { const s = getComputedStyle(x), bg = px(s.backgroundColor); const img = s.backgroundImage !== 'none' && !x.dataset.grain; if (img && /rgb\((14|28|12|20|18|43|38),/.test(s.backgroundImage)) layers.push([18, 16, 14, 0.93]); else if (img && /(251, 233, 196)/.test(s.backgroundImage)) layers.push([214, 176, 112, 1]); if (bg && bg[3] > 0) { layers.push(bg); if (bg[3] > 0.99) { solid = true; break; } } x = x.parentElement; }
    if (!fg) continue; const worst = [];
    for (const back of solid ? [[255, 255, 255]] : [[255, 255, 255], [20, 24, 40]]) { let b = back; for (let i = layers.length - 1; i >= 0; i--) if (layers[i]) b = over(layers[i], b); const f = over(fg, b), l1 = lum(f), l2 = lum(b); worst.push((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)); }
    const c = Math.min(...worst), big = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.6 && +cs.fontWeight >= 700); if (c < (big ? 3 : 4.5)) out.push('CONTRAST ' + c.toFixed(2) + ' ' + name(e) + ' ' + cs.color + ' ' + cs.fontSize); }
  return [...new Set(out)];
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const names = WANT === 'all' ? Object.keys(S) : WANT.split(',');
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let bad = 0;
  for (const size of SIZES) {
    const [w, h] = size.split('x').map(Number), touch = w < 1000;
    const view = { viewport: { width: w, height: h }, deviceScaleFactor: touch ? DPR : 1, isMobile: touch, hasTouch: touch, reducedMotion: A.includes('--reduced') ? 'reduce' : 'no-preference' }, min = +process.env.MINFONT || 0; let ctx;   // MINFONT=8: like the web view of the Claude app on Android, which sets no smaller letters
    if (min) { const dir = fs.mkdtempSync('/tmp/ui-min-'); fs.mkdirSync(dir + '/Default'); fs.writeFileSync(dir + '/Default/Preferences', JSON.stringify({ webkit: { webprefs: { minimum_font_size: min, minimum_logical_font_size: min } } })); ctx = await chromium.launchPersistentContext(dir, Object.assign({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }, view)); } else ctx = await browser.newContext(view);
    page = await ctx.newPage(); const errors = []; page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); }); page.on('pageerror', e => errors.push('pageerror ' + e.message));
    await page.route('**/*', route); await page.addInitScript(() => { window.__forcePR = 1; });
    const t0 = Date.now(); await page.goto('http://app.test/?seed=7&dev=1'); await page.waitForFunction(() => window.BabelTests && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 }); await page.waitForTimeout(900);
    await E(() => { window.__noRender = true; ['toast'].forEach(i => { document.getElementById(i).style.opacity = 0; }); });
    console.log(size, 'loaded in', Date.now() - t0, 'ms');
    for (const n of names) {
      if (!S[n]) { console.log('no state', n); continue; } const t1 = Date.now();
      try { await S[n](); if (!/^dev|^hud|^note$/.test(n)) await E(() => { document.getElementById('devbtn').style.visibility = 'hidden'; }); else await E(() => { document.getElementById('devbtn').style.visibility = ''; });
        await page.screenshot({ path: path.join(OUT, `${n}-${size}.png`) }); } catch (e) { bad++; console.log(`${size} ${n}: FAILED ${e.message.split('\n')[0]}`); continue; }
      const a = CHECK ? await E(audit) : []; console.log(`${size} ${n} ${Date.now() - t1} ms` + (a.length ? '\n   ' + a.join('\n   ') : '')); bad += a.length;
    }
    console.log(size, 'console errors', errors.length); errors.slice(0, 6).forEach(e => console.log('   ' + e)); bad += errors.length; await ctx.close();
  }
  await browser.close(); console.log('findings', bad);
})().catch(e => { console.error('UI SHOTS FAILED', e); process.exit(2); });
