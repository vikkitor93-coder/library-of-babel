// Takes the same camera views of any build of the library, for before/after pictures.
//   node tools/shoot.js <html> <outdir> [view,view,...|all] [--dpr 2.625] [--w 412] [--h 905] [--ui] [--pr 1.5] [--wait 600]
const { chromium } = require('../test/node_modules/playwright'); const fs = require('fs'), path = require('path');
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; };
const HTML = A[0], OUT = A[1], WANT = (A[2] && !A[2].startsWith('--') ? A[2] : 'all'), W = +opt('w', 412), H = +opt('h', 905), DPR = +opt('dpr', 2.625), UI = A.includes('--ui'), PR = opt('pr', null), WAIT = +opt('wait', 600);
const NM = path.join(__dirname, '../test/node_modules');
if (!process.env.RENDER_LOCKED) console.log('note: use tools/locked.sh or tools/look.sh, other agents render too');
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
  if (u.includes('fonts.g')) return r.fulfill({ body: '', contentType: 'text/css' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
// every view is a function run in the page: x along the corridor, z across (left gallery is negative), y up
const V = {
  start:    { t: 600, f: s => Object.assign(s, { x: 9, z: -16.9, y: 0.03, yaw: -Math.PI / 2 - 0.3, pitch: 0.08 }) },
  vanish:   { t: 600, fly: 1, f: s => Object.assign(s, { x: 20, z: 0, y: 2.0, yaw: -Math.PI / 2, pitch: 0 }) },
  rail:     { t: 600, f: s => Object.assign(s, { x: 20, z: -15.62, y: 0.03, yaw: -Math.PI / 2 - 0.5, pitch: -0.32 }) },
  corridor: { t: 600, f: s => Object.assign(s, { x: 12, z: -16.75, y: 0.03, yaw: -Math.PI / 2, pitch: -0.02 }) },
  across:   { t: 600, f: s => Object.assign(s, { x: 10, z: -15.7, y: 0.03, yaw: Math.PI + 0.35, pitch: 0.12 }) },
  up:       { t: 600, fly: 1, f: s => Object.assign(s, { x: 20, z: -6, y: 1.5, yaw: -Math.PI / 2 - 0.35, pitch: 0.95 }) },
  down:     { t: 600, fly: 1, f: s => Object.assign(s, { x: 20, z: -8, y: 3.0, yaw: -Math.PI / 2 - 0.4, pitch: -0.95 }) },
  shelf:    { t: 600, f: s => Object.assign(s, { x: 14, z: -16.7, y: 0.03, yaw: -0.62, pitch: -0.05 }) },
  spines:   { t: 600, f: s => Object.assign(s, { x: 14, z: -17.15, y: 0.03, yaw: -0.25, pitch: -0.1 }) },
  rest:     { t: 600, f: s => Object.assign(s, { x: 1.7, z: -15.45, y: 0.03, yaw: 0, pitch: 0.12 }) },
  resthall: { t: 600, f: s => Object.assign(s, { x: -1.5, z: -15.1, y: 0.03, yaw: -0.8, pitch: 0.08 }) },
  restwide: { t: 600, fly: 1, f: s => Object.assign(s, { x: 2.0, z: -11.5, y: 0.4, yaw: 0.0, pitch: 0.02 }) },
  bedroom:  { t: 600, f: s => Object.assign(s, { x: 2.2, z: -18.9, y: 0.03, yaw: -0.16, pitch: -0.14 }) },
  bedroom2: { t: 600, f: s => Object.assign(s, { x: 2.0, z: -27.9, y: 0.03, yaw: Math.PI + 0.3, pitch: -0.16 }) },
  bathroom: { t: 600, f: s => Object.assign(s, { x: 2.35, z: -29.3, y: 0.03, yaw: -0.42, pitch: -0.12 }) },
  mirror:   { t: 600, f: s => Object.assign(s, { x: 3.7, z: -31.1, y: 0.03, yaw: Math.PI / 2 + 0.28, pitch: -0.05 }) },
  stairs:   { t: 600, f: s => Object.assign(s, { x: 0.75, z: -18.55, y: 0.03, yaw: 0.06, pitch: 0.22 }) },
  kiosk:    { t: 600, f: s => Object.assign(s, { x: 2.1, z: -16.95, y: 0.03, yaw: Math.PI + 0.12, pitch: -0.3 }) },
  night:    { t: 1410, f: s => Object.assign(s, { x: 9, z: -16.9, y: 0.03, yaw: -Math.PI / 2 - 0.3, pitch: 0.08 }) },
  nightacross: { t: 1410, f: s => Object.assign(s, { x: 10, z: -15.7, y: 0.03, yaw: Math.PI + 0.35, pitch: 0.12 }) },
  nightvanish: { t: 1410, fly: 1, f: s => Object.assign(s, { x: 20, z: 0, y: 2.0, yaw: -Math.PI / 2, pitch: 0 }) },
  nightrest: { t: 1410, f: s => Object.assign(s, { x: 6.2, z: -15.7, y: 0.03, yaw: 0.95, pitch: 0.05 }) },
  nightbed: { t: 1410, f: s => Object.assign(s, { x: 2.2, z: -18.9, y: 0.03, yaw: -0.16, pitch: -0.14 }) },
  dangle: { t: 600, npc: ['dangle', 'hold', 0.5, { x: 8.3, h: 1.72, cloth: '#efe8d8' }], fly: 1, f: s => window.__cam(s, [0.32, 1.03, 2.2], [0.0, 0.38, 0.1]) },
  reader: { t: 600, npc: ['read', 'hold', 0.5, { x: 9, h: 1.75 }], fly: 1, f: s => window.__cam(s, [1.35, 1.5, 1.45], [0, 1.12, 0]) },
  leaning: { t: 600, npc: ['lean', 'hold', 0.5, { x: 9.3, h: 1.75 }], fly: 1, f: s => window.__cam(s, [1.2, 1.35, 1.9], [0, 1.05, 0]) },
  sleeper: { t: 600, npc: ['sleep', 'hold', 0.5, { bed: 1 }], fly: 1, f: s => window.__cam(s, [-1.75, 1.62, 1.35], [0.25, 0.62, 0]) },
  bottom:   { t: 600, q: 'bottom|mid', fly: 1, f: s => Object.assign(s, { x: 20, z: -3, y: 0.2, yaw: -Math.PI / 2 - 0.3, pitch: 0.16 }) },
  // the vanishing point (round 3): along, up and down the chasm, day and night. The user's phone: --q low --pr 1
  vpbotnight: { t: 256, q: 'bottom|mid', fly: 1, f: s => Object.assign(s, { x: 2, z: 2.3, y: 0.2, yaw: -Math.PI / 2, pitch: 0.051 }) },
  vpnight: { t: 256, fly: 1, f: s => Object.assign(s, { x: 20, z: 0, y: 2.0, yaw: -Math.PI / 2, pitch: 0 }) },
  vpupnight: { t: 256, fly: 1, f: s => Object.assign(s, { x: 20, z: -6, y: 1.5, yaw: -Math.PI / 2 - 0.35, pitch: 0.95 }) },
  vpdownnight: { t: 256, fly: 1, f: s => Object.assign(s, { x: 20, z: -8, y: 3.0, yaw: -Math.PI / 2 - 0.4, pitch: -0.95 }) },
  vpzenithnight: { t: 256, fly: 1, f: s => Object.assign(s, { x: 20, z: -2, y: 1.5, yaw: -Math.PI / 2, pitch: 1.45 }) },
  vpbotday: { t: 720, q: 'bottom|mid', fly: 1, f: s => Object.assign(s, { x: 2, z: 2.3, y: 0.2, yaw: -Math.PI / 2, pitch: 0.051 }) },
  vpday: { t: 720, fly: 1, f: s => Object.assign(s, { x: 20, z: 0, y: 2.0, yaw: -Math.PI / 2, pitch: 0 }) },
  vpupday: { t: 720, fly: 1, f: s => Object.assign(s, { x: 20, z: -6, y: 1.5, yaw: -Math.PI / 2 - 0.35, pitch: 0.95 }) },
  vpdownday: { t: 720, fly: 1, f: s => Object.assign(s, { x: 20, z: -8, y: 3.0, yaw: -Math.PI / 2 - 0.4, pitch: -0.95 }) },
  vpzenithday: { t: 720, fly: 1, f: s => Object.assign(s, { x: 20, z: -2, y: 1.5, yaw: -Math.PI / 2, pitch: 1.45 }) },
  endwall:  { t: 600, q: 'mid|high', fly: 1, f: s => Object.assign(s, { x: 34, z: -3, y: 1.2, yaw: -Math.PI / 2 - 0.12, pitch: 0.02 }) },
  // gallery architecture close-ups
  gbal:     { t: 600, f: s => Object.assign(s, { x: 11.6, z: -16.5, y: 0.03, yaw: Math.PI + 0.55, pitch: -0.62 }) },
  gpost:    { t: 600, f: s => Object.assign(s, { x: 12.2, z: -16.15, y: 0.03, yaw: Math.PI - 0.75, pitch: -0.42 }) },
  glip:     { t: 600, fly: 1, f: s => Object.assign(s, { x: 14.6, z: -13.6, y: 1.1, yaw: 0.75, pitch: 0.75 }) },
  glip2:    { t: 600, fly: 1, f: s => Object.assign(s, { x: 14.6, z: -13.9, y: -1.45, yaw: 0.85, pitch: -0.12 }) },
  gceil:    { t: 600, f: s => Object.assign(s, { x: 13.4, z: -16.6, y: 0.03, yaw: -Math.PI / 2, pitch: 0.95 }) },
  gpil:     { t: 600, f: s => Object.assign(s, { x: 4.6, z: -16.2, y: 0.03, yaw: 0.62, pitch: 0.05 }) },
  gsit:     { t: 600, npc: ['dangle', 'hold', 0.5, { x: 7.875, h: 1.72, cloth: '#efe8d8' }], fly: 1, f: s => Object.assign(s, { x: 9.35, z: -13.7, y: -0.38, yaw: 0.78, pitch: -0.3 }) },
  gfloor:   { t: 600, f: s => Object.assign(s, { x: 14, z: -16.9, y: 0.03, yaw: -0.9, pitch: -0.75 }) },
  doorfloor: { t: 600, fly: 1, f: s => Object.assign(s, { x: 1.7, z: -15.5, y: 1.3, yaw: 0, pitch: -0.85 }) },
  nightdoor: { t: 1410, fly: 1, f: s => Object.assign(s, { x: 1.7, z: -15.5, y: 1.3, yaw: 0, pitch: -0.85 }) },
  // books that are out: a fake list (segment, floor, side, shelf, book), from the front, at a slant, along the shelf, and from further off
  gapfront: { t: 600, gaps: 1, f: s => Object.assign(s, { x: 14, z: -17.15, y: 0.03, yaw: 0, pitch: -0.12 }) },
  gapslant: { t: 600, gaps: 1, f: s => Object.assign(s, { x: 13.0, z: -17.25, y: 0.03, yaw: -0.85, pitch: -0.16 }) },
  gapgraze: { t: 600, gaps: 1, f: s => Object.assign(s, { x: 12.4, z: -17.3, y: 0.03, yaw: -1.25, pitch: -0.12 }) },
  gapdown:  { t: 600, gaps: 1, f: s => Object.assign(s, { x: 14.1, z: -17.35, y: 0.03, yaw: 0.05, pitch: -0.62 }) },
  gapwalk:  { t: 600, gaps: 1, f: s => Object.assign(s, { x: 11.2, z: -16.6, y: 0.03, yaw: -0.9, pitch: -0.05 }) },
  // the book itself: one in the hand and three on the arm, books on the floor, and one open in a reader's hands
  handbook: { t: 600, f: s => { const B = BabelTests, K = BabelBooks; [812, 813, 814, 815].forEach(v => K.takeBook({ side: 0, shelf: 4, vol: v, floor: B.BM.S(0), seg: B.BM.S(0) })); Object.assign(s, { x: 14, z: -16.6, y: 0.03, yaw: -0.5, pitch: -0.1 }); } },
  floorbook: { t: 600, f: s => { const B = BabelTests, K = BabelBooks; Object.assign(s, { x: 16, z: -16.9, y: 0.03, yaw: -1.1, pitch: -0.5 }); [812, 813, 814].forEach(v => K.takeBook({ side: 0, shelf: 4, vol: v, floor: B.BM.S(0), seg: B.BM.S(0) })); [0, 1, 2].forEach(i => K.putAtFeet(K.CARRY.list[0], i)); s.yaw = -0.75; s.x = 15.6; s.z = -16.6; s.pitch = -0.75; } },
  openbook: { t: 600, npc: ['read', 'hold', 0.5, { x: 9, h: 1.75 }], fly: 1, f: s => window.__cam(s, [0.18, 1.86, 0.34], [-0.40, 1.16, 0.0]) },
  carrybook: { t: 600, npc: ['read', 'in', 0.62, { x: 9, h: 1.75 }], fly: 1, f: s => window.__cam(s, [1.1, 1.5, 0.7], [0, 1.15, -0.2]) },
  readsit:  { t: 600, npc: ['readSit', 'hold', 0.5, { x: 9, h: 1.75 }], fly: 1, f: s => window.__cam(s, [0.9, 1.0, 1.1], [0, 0.5, 0.2]) },
  // the marker of a found or bookmarked book
  foundbook: { t: 600, f: s => { const B = BabelTests, at = (shelf, vol, kind) => ({ side: 0, shelf, vol, floor: B.BM.S(0), seg: B.BM.S(0), kind, name: 'x' }); B.glow.find = at(4, 290, 'find'); B.glow.list = [at(5, 300, 'bm')]; B.setPlace(B.BM.S(0), B.BM.S(0), s.recipe); B.glow.find = null; Object.assign(s, { x: 14.2, z: -16.6, y: 0.03, yaw: -0.1, pitch: -0.12 }); } },
  // the very last book of the library, and the empty shelf after it
  lastbook: { t: 600, book: 'last', f: s => Object.assign(s, { x: BabelTests.slotXof(1030, 0) + 0.35, z: -16.95, y: 0.03, yaw: 0.35, pitch: 0.72 }) },
  gapacross: { t: 600, gaps: 1, fly: 1, f: s => Object.assign(s, { x: 50, z: -2, y: 0.3, yaw: Math.PI, pitch: 0 }) },
  // the ends of the library: next to the end wall looking up and down along it, at the railing beside it, standing on the bottom, and under the top
  wallup:   { t: 600, q: 'mid|high', fly: 1, f: s => Object.assign(s, { x: 60, z: -8, y: 1.5, yaw: -Math.PI / 2 - 0.35, pitch: 0.95 }) },
  walldown: { t: 600, q: 'mid|high', fly: 1, f: s => Object.assign(s, { x: 60, z: -8, y: 1.5, yaw: -Math.PI / 2 - 0.35, pitch: -0.95 }) },
  wallrail: { t: 600, q: 'mid|high', f: s => Object.assign(s, { x: 58, z: -15.62, y: 0.03, yaw: -Math.PI / 2 - 0.55, pitch: 0.2 }) },
  wallwalk: { t: 600, q: 'mid|high', f: s => Object.assign(s, { x: 52, z: -16.75, y: 0.03, yaw: -Math.PI / 2, pitch: -0.02 }) },
  floor:    { t: 600, q: 'bottom|mid', fly: 1, f: s => Object.assign(s, { x: 20, z: 2, y: 0.03, yaw: -Math.PI / 2 - 0.08, pitch: -0.12 }) },
  top:      { t: 600, q: 'top|mid', fly: 1, f: s => Object.assign(s, { x: 20, z: -6, y: 1.5, yaw: -Math.PI / 2 - 0.35, pitch: 0.35 }) },
  stairbottom: { t: 600, q: 'bottom|mid', f: s => Object.assign(s, { x: 0.75, z: -19.0, y: 0.03, yaw: 0, pitch: -0.45 }) },
  stairtop: { t: 600, q: 'top|mid', f: s => Object.assign(s, { x: 0.6, z: -18.7, y: 0.03, yaw: 0.05, pitch: 0.55 }) },
  nightup:  { t: 1410, fly: 1, f: s => Object.assign(s, { x: 20, z: -6, y: 1.5, yaw: -Math.PI / 2 - 0.35, pitch: 0.95 }) },
  dusk:     { t: 1321, f: s => Object.assign(s, { x: 9, z: -16.9, y: 0.03, yaw: -Math.PI / 2 - 0.3, pitch: 0.08 }) },
  // the zoom button: somebody across the chasm at the four steps, and the rest area across at night
  zoom1: { t: 600, f: s => BabelTests.zoomScene(1) }, zoom2: { t: 600, f: s => BabelTests.zoomScene(2) }, zoom: { t: 600, f: s => BabelTests.zoomScene(4) }, zoom8: { t: 600, f: s => BabelTests.zoomScene(8) },
  zoomnight1: { t: 1410, f: s => BabelTests.zoomScene(1) }, zoomnight: { t: 1410, f: s => BabelTests.zoomScene(4) }, zoomnight8: { t: 1410, f: s => BabelTests.zoomScene(8) },
  dawn:     { t: 361, fly: 1, f: s => Object.assign(s, { x: 20, z: 0, y: 2.0, yaw: -Math.PI / 2, pitch: 0 }) },
};
try { Object.assign(V, require('./views-props.js')); } catch (e) { }   // rest-area close-ups
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const names = WANT === 'all' ? Object.keys(V) : WANT.split(',');
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); const errors = [];
  page.on('console', m => { if (m.type() === 'error' || /THREE|WebGL|shader/i.test(m.text()) && !/GPU stall/.test(m.text())) errors.push(m.text().slice(0, 1500)); }); page.on('pageerror', e => errors.push('pageerror ' + e.message));
  await page.route('**/*', route);
  if (PR) await page.addInitScript(pr => { window.__forcePR = +pr; }, PR); if (opt('q', null)) await page.addInitScript(q => { window.__quality = q; }, opt('q', null));   // --q low|medium|high|ultra|safe
  await page.addInitScript(() => { window.__farMax = 1e9; window.__farView = true; });   // software drawing is slow: the full view all the same
  const t0 = Date.now();
  await page.goto('http://app.test/?seed=7&dev=1'); await page.waitForFunction(() => window.BabelTests && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 });
  await page.waitForFunction(() => !window.BabelStart || !('hold3D' in BabelStart) || BabelWorld.far.full || LOOK.safe.on, null, { timeout: 120000 }).catch(() => console.log('the full endless view did not come'));   // it follows a little later (start.js)
  console.log('loaded in', Date.now() - t0, 'ms');
  await page.evaluate(() => { const B = BabelTests; window.__noRender = true; ['hint', 'toast', 'devbtn', 'devhud'].forEach(i => { const e = document.getElementById(i); if (e) e.style.display = 'none'; }); if (window.LOOK && LOOK.setQuality) LOOK.setQuality(window.__quality || 'high', true); });
  if (!UI) await page.addStyleTag({ content: '#hud,#ctrl,#cross,#aim,#stairs,#fallBox,#backBox,#poseBox,#heldBox,#errbar,#toast,#hint{visibility:hidden!important}' });
  // one book, three in a row, one at each end of a bay, two with a book between them; the same shelves are used by all gap views (bay 3 begins at book 240, x 12.19)
  await page.evaluate(() => { const l = window.__gaps = [], put = (sh, ...v) => v.forEach(x => l.push([0, 0, 0, sh, x])); put(3, 282, 300, 301, 302); put(4, 279, 286, 287, 288, 295, 240, 319, 306); put(5, 281, 290, 292, 270, 271, 272, 273, 274, 275, 240, 319); put(6, 284, 285); for (let i = 0; i < 9; i++) l.push([0, 0, 1, 4, 368 + i]); l.push([0, 0, 1, 3, 372], [0, 0, 1, 5, 380], [0, 0, 1, 5, 381], [0, 0, 1, 5, 382]); });
  await page.waitForTimeout(1200);
  for (const n of names) {
    const v = V[n]; if (!v) { console.log('no view', n); continue; } const t1 = Date.now();
    if (v.book) { await page.evaluate(k => BabelTests.quickBook(k, 0, null), v.book); await page.waitForTimeout(6000); await page.evaluate(() => { while (BabelTests.navStack.length) BabelTests.goBack(); BabelTests.edgeTick(); }); }
    else if (v.q) { await page.evaluate(async q => { const B = BabelTests; if (B.quickGo) { const [row, col] = q.split('|'); await B.quickGo(row, col, 0); } }, v.q); await page.waitForTimeout(1500); }
    else await page.evaluate(() => { const B = BabelTests; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); });
    await page.evaluate(on => { if (window.BabelBooks) BabelBooks.clearBooks(); if (window.LOOK) LOOK.gaps = on ? { ver: 'fake', list: window.__gaps } : null; }, !!v.gaps);
    await page.evaluate(([src, t, fly, npc]) => { const B = BabelTests, s = B.st; s.paused = true; s.fly = !!fly; if (B.pl) { B.pl.falling = false; B.pl.vy = 0; } s.time = t; if (window.NPCDev) { NPCDev.clear(); if (npc) window.__np = NPCDev.show(npc[0], npc[1], npc[2], npc[3]).pos; }
      window.__cam = (s, off, at) => { const p = window.__np, X = p[0], Z = p[2], c = [X + off[0], off[1], Z + off[2]], t = [X + at[0], at[1], Z + at[2]], dx = t[0] - c[0], dy = t[1] - c[1], dz = t[2] - c[2]; s.x = c[0]; s.y = c[1] - 1.62; s.z = c[2]; s.yaw = Math.atan2(-dx, -dz); s.pitch = Math.atan2(dy, Math.hypot(dx, dz)); }; (0, eval)('(' + src + ')')(s); if (window.LOOK && LOOK.snapTime) LOOK.snapTime(); }, [v.f.toString(), v.t, v.fly || 0, v.npc || null]);
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__noRender = false; }); await page.waitForTimeout(WAIT);
    await page.evaluate(() => { const B = BabelTests; for (let i = 0; i < 2; i++) B.render(); window.__noRender = true; });
    await page.screenshot({ path: path.join(OUT, n + '.png') });
    console.log(n.padEnd(12), Date.now() - t1, 'ms');
  }
  console.log('errors', errors.length); errors.slice(0, 6).forEach(e => console.log(e));
  await browser.close();
})().catch(e => { console.error('SHOOT FAILED', e); process.exit(2); });
