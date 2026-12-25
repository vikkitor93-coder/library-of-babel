// temporary: one floor, exact against the table, looking up steeply
const kit = require('./moirekit.js');
(async () => { const { browser, page } = await kit.open(process.argv[2], 'phone'), out = [];
  for (const [name, V, C] of [['r13 up', kit.VIEWS.hall, { cx: 219, cy: 422, w: 0.6, h: 7.4 }], ['r30 up', kit.VIEWS.hall, { cx: 236, cy: 400, w: 0.6, h: 9 }]]) {
    const r = await page.evaluate(({ V, C }) => { const K = __moi, F = BabelWorld.far; K.step('1'); K.go(V); const per = 84, N = 45;
      const col = R => { const W1 = R.w + 1, n = Math.floor(C.h * per), out = [], s = Math.floor(n / N); const x0 = Math.round((C.cx - C.w / 2) * per - R.x0), x1 = Math.round((C.cx + C.w / 2) * per - R.x0), y0 = Math.round((C.cy - C.h / 2) * per - R.y0); for (let q = 0; q < N; q++) { const y = q * s, v = [0, 1, 2].map(k => { const a = (x, yy) => R.S[(yy * W1 + x) * 3 + k]; return (a(x1, y0 + y + s) - a(x0, y0 + y + s) - a(x1, y0 + y) + a(x0, y0 + y)) / ((x1 - x0) * s); }); out.push(Math.round(255 * K.enc(0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]))); } return out; };
      const a = col(K.ref(C, per)); const m = F.mat, f = m.fragmentShader; m.fragmentShader = f.replace('if (uTab.x < -0.5) lod = 0.0;', 'lod = 1.0;'); if (m.fragmentShader === f) throw new Error('text'); m.needsUpdate = true; const b = col(K.ref(C, per)); m.fragmentShader = f; m.needsUpdate = true; return { a, b }; }, { V, C });
    const mean = l => (l.reduce((s, v) => s + v, 0) / l.length).toFixed(1); out.push(`${name} exact ${mean(r.a)}: ${r.a.join(' ')}`, `${name} table ${mean(r.b)}: ${r.b.join(' ')}`); }
  await browser.close(); console.log('FAIL on purpose'); console.log(out.join('\n')); process.exit(1); })().catch(e => { console.log('FAIL ' + e.message); process.exit(2); });
