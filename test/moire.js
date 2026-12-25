// The far floors show no patterns that are not there, and their lines run on into the vanishing point as far as the screen can show them.
//   tools/locked.sh node test/moire.js [html] [lines,night,simple,flicker,canvas,dev]
// Small crops of a phone's picture (412 x 915 at 2.625) at steps of Auto, each against a reference of the same view: 8 x 8 samples for every pixel of the screen, every floor
// by itself, put together in linear light (test/moirekit.js).
// pattern: what is left of picture minus reference after a blur that the lines themselves do not survive, in grey levels of 255
// haze:    how far from the vanishing point (or from the line of them, looking down) less than half of the reference's lines is in the picture, in CSS pixels, after it has been stretched to the screen
// flicker: how much more the picture changes than the reference while the eye turns by a third of a pixel, in grey levels
const kit = require('./moirekit.js'), path = require('path'), HTML = process.argv[2] && process.argv[2].endsWith('.html') ? process.argv[2] : process.env.HTML || path.join(__dirname, '../build/index.html'), WANT = (process.argv.slice(2).find(a => !a.endsWith('.html')) || 'lines,night,simple,flicker,canvas,dev').split(',');
let bad = 0; const ok = (n, c, i) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (i != null ? '  ' + i : '')); if (!c) bad++; };
const V = kit.VIEWS, VP = { dir: [1, 0, 0], w: 56, h: 72 }, DOWN = { dir: [1, -1.1, 0.02], w: 56, h: 64 }, NADIR = { dir: [0.35, -1, 0.02], w: 56, h: 64 };
//            name                          view    crop   time  step: [pattern, haze] at most
const LINES = [['along the hall', V.hall, VP, 600, { a0: [9, 9], a2: [9, 9], a5: [9, 9] }], ['falling, looking down', V.fall, DOWN, 600, { a0: [9, 9], a2: [9, 9] }], ['straight down from the railing', V.down85, NADIR, 600, { a2: [9, 9] }]];
const NIGHT = [['along the hall at night', V.hall, VP, 1335, { a2: [9, 9] }], ['falling at night', V.fall, DOWN, 1335, { a2: [9, 9] }]];
const SIMPLE = [['simple far view, falling', 'easy', V.fall, DOWN, 9], ['simple far view, along the hall', 'easy', V.hall, VP, 9], ['Safe, falling', 'safe', V.fall, DOWN, 9]];
(async () => {
  const { browser, page, errs, dpr } = await kit.open(HTML, 'phone'), E = (f, a) => page.evaluate(f, a);
  const lines = async list => { for (const [name, view, C, time, L] of list) { const r = await E(({ V, C, time, dpr, steps }) => { const K = __moi; K.step('a2'); K.go(Object.assign({}, V, { time })); const R = K.ref(C, dpr * 8), g = K.screen(C, dpr), Rg = K.grey(K.area(R, g)), at = K.where({ dir: V.pitch < -0.3 ? [1e-6, -1, 0] : [1, 0, 0] }), a2 = K.where({ dir: [1, 0, 0] }), l = Math.hypot(a2[0] - at[0], a2[1] - at[1]), across = V.pitch < -0.3 ? [(a2[1] - at[1]) / l, (at[0] - a2[0]) / l] : null, out = {};
      for (const s of steps) { K.step(s); const sh = K.shot(C), p = sh.pic, q = K.stretch(sh.out, g), G = K.grey(q); out[s] = { pattern: K.pattern(K.grey(p), K.grey(K.area(R, p)), p.w, p.h, 2), haze: K.half(K.gain(G, Rg, g, at, across, 2, 30)), size: p.fw + ' x ' + p.fh, all: K.gain(G, Rg, g, at, across, 4, 28).map(v => v[1]).join(' ') }; } return out; }, { V: view, C, time, dpr, steps: Object.keys(L) });
    for (const s in L) { const m = r[s], [p, h] = L[s]; ok(`${name}, step ${+s[1] + 1} (${m.size}): no pattern that is not there`, m.pattern[0] < p, `${m.pattern[0]} grey levels (at most ${p}), worst hundredth ${m.pattern[1]}, mean ${m.pattern[2]}`); ok(`${name}, step ${+s[1] + 1}: the lines run on into the vanishing point`, m.haze <= h, `half of them is lost within ${m.haze} px (at most ${h}); left, every 4 px from the point: ${m.all}`); } } };
  if (WANT.includes('lines')) await lines(LINES);
  if (WANT.includes('night')) await lines(NIGHT);
  if (WANT.includes('flicker')) for (const [name, view, C, lim] of [['along the hall', V.hall, VP, 9], ['falling, looking down', V.fall, DOWN, 9]]) {
    const r = await E(({ V, C, dpr }) => { const K = __moi, F = [], T = [], g0 = []; for (let i = 0; i < 4; i++) { K.step('a2'); K.go(Object.assign({}, V, { yaw: V.yaw + i * 0.33 * 1.453 / innerHeight })); const at = K.where(C), c = { cx: i ? g0[0] : at[0], cy: i ? g0[1] : at[1], w: 40, h: 48 }; if (!i) g0.push(...at); const g = K.screen(c, dpr); T.push(K.grey(K.area(K.ref(c, dpr * 4), g))); F.push(K.grey(K.stretch(K.shot(c).out, g))); g0.g = g; } let a = 0, b = 0, n = 0; for (let i = 1; i < 4; i++) for (let k = 0; k < F[0].length; k++) { const u = F[i][k] - F[i - 1][k], v = T[i][k] - T[i - 1][k]; a += (u - v) * (u - v); b += v * v; n++; } return [Math.sqrt(a / n), Math.sqrt(b / n)]; }, { V: view, C, dpr });
    ok(`${name}: nothing flickers while the eye turns`, r[0] < lim, `${r[0].toFixed(2)} grey levels beside the reference's own change of ${r[1].toFixed(2)} (at most ${lim})`); }
  if (WANT.includes('simple')) for (const [name, s, view, C, lim] of SIMPLE) {
    const r = await E(({ V, C, dpr, s }) => { const K = __moi; K.step('a2'); K.go(V); K.step(s); const R = K.ref(C, dpr * 8, true), p = K.shot(C).pic; const l = K.pattern(K.grey(p), K.grey(K.area(R, p)), p.w, p.h, 2); K.step('a2'); return l; }, { V: view, C, dpr, s });
    ok(`${name}: no pattern that is not there`, r[0] < lim, `${r[0]} grey levels (at most ${lim}), worst hundredth ${r[1]}, mean ${r[2]}`); }
  if (WANT.includes('canvas')) {
    const r = await E(dpr => { const K = __moi, l = []; for (let i = 0; i < 8; i++) { K.level(i); const e = BabelWorld.renderer.domElement; l.push(e.width + ' x ' + e.height); } K.level(2); LOOK.quality = 'Auto'; const t = LOOK.now ? LOOK.now() : ''; LOOK.quality = 'held'; return { l, t }; }, dpr), w = 412 * dpr, h = 915 * dpr;
    ok('the canvas has exactly the pixels of the screen at every step: the browser stretches nothing', r.l.every(t => { const [a, b] = t.split(' x ').map(Number); return Math.abs(a - w) < 1 && Math.abs(b - h) < 1; }), [...new Set(r.l)].join(', '));
    ok('the settings say what Auto has chosen', /^Auto: step 3 of 8, 412 x 915 of 108\d x 240\d pixels$/.test(r.t), r.t); }
  if (WANT.includes('dev')) {
    const r = await E(async () => { const F = BabelWorld.farCheck; if (!F) return null; __moi.uncut = true; F.n = 2; LOOK.outPlain = true; Object.assign(BabelTests.st, { x: 20, y: 0.03, z: -16.9, fly: true }); LOOK.auto.i = 0; LOOK.setQuality('Auto', true); LOOK.quality = 'held'; const a = await F.go(0), cv = document.getElementById('dFcv'), on = cv.style.display, say = document.getElementById('dFsay').textContent; document.getElementById('dFdiff').click(); const px = cv.getContext('2d').getImageData(cv.width - 40, 40, 1, 1).data[0]; document.getElementById('dFend').click(); __moi.uncut = false; LOOK.outPlain = false; window.__noRender = true; return { a, on, off: cv.style.display, say, px }; });
    ok('dev: normal, reference and difference of a view', r && r.a && r.a.rms > 0 && r.a.rms < 30 && r.on === 'block' && r.off === 'none', r ? r.say : 'no such buttons'); }
  ok('no errors', !errs.length, errs[0]); await browser.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('FAILED', e); process.exit(2); });
