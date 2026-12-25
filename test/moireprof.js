// temporary: the table's mean at several sizes of pixel
const kit = require('./moirekit.js');
(async () => { const { browser, page } = await kit.open(process.argv[2], 'phone'), out = [];
  for (const [name, V, C] of [['r13 up', kit.VIEWS.hall, { cx: 220, cy: 420, w: 6, h: 8 }], ['r30 up', kit.VIEWS.hall, { cx: 236, cy: 410, w: 6, h: 8 }], ['r30 level', kit.VIEWS.hall, { cx: 236, cy: 445, w: 6, h: 8 }]]) {
    const r = await page.evaluate(({ V, C }) => { const K = __moi, F = BabelWorld.far; K.step('1'); K.go(V); const o = {};
      const mean = R => { const W1 = R.w + 1, p = R.per, x0 = Math.round((C.cx - C.w / 2) * p - R.x0), x1 = Math.round((C.cx + C.w / 2) * p - R.x0), y0 = Math.round((C.cy - C.h / 2) * p - R.y0), y1 = Math.round((C.cy + C.h / 2) * p - R.y0); return [0, 1, 2].map(k => { const a = (x, y) => R.S[(y * W1 + x) * 3 + k]; return Math.round(2550 * K.enc((a(x1, y1) - a(x0, y1) - a(x1, y0) + a(x0, y0)) / ((x1 - x0) * (y1 - y0)))) / 10; })[1]; };
      const m = F.mat, f = m.fragmentShader, all = n => [42, 21, 10, 5, 3, 2, 1].map(p => p + ':' + mean(K.ref(C, p))).join(' '); o.exact = all();
      const v = (n, a) => { let g = f.replace('if (uTab.x < -0.5) lod = 0.0;', 'lod = 1.0;'); for (const [x, y] of a) { if (!g.includes(x)) throw new Error('text ' + x); g = g.split(x).join(y); } m.fragmentShader = g; m.needsUpdate = true; o[n] = all(); };
      v('table', []); v('no rest', [['z = zoneS((xl', 'z = 0.0 * zoneS((xl']]); v('lv 0', [['if (g < 0.01) return', 'if (g > -1.0) return facMix(ph, r, 0.0, z, e); if (g < 0.01) return']]); v('lv 5', [['if (g < 0.01) return', 'if (g > -1.0) return facMix(ph, r, 5.0, z, e); if (g < 0.01) return']]); m.fragmentShader = f; m.needsUpdate = true; return o; }, { V, C });
    for (const k in r) out.push(`${name} ${k}  ${r[k]}`); }
  await browser.close(); console.log('FAIL on purpose'); for (let i = 0; i < out.length; i += 2) console.log(out[i] + ' | ' + (out[i + 1] || '')); process.exit(1); })().catch(e => { console.log('FAIL ' + e.message); process.exit(2); });
