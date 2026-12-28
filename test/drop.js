// A picture dragged in from the computer (src/dropfile.js).   HTML=<abs>/build/index.html tools/locked.sh node test/drop.js
const fs = require('fs'), path = require('path'), { chromium } = require('./node_modules/playwright'), HTML = process.env.HTML || path.join(__dirname, '../build/index.html');
let fails = 0; const ok = (n, c, i) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c || i === undefined ? '' : ' ' + JSON.stringify(i))); };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const p = await (await b.newContext({ viewport: { width: 1366, height: 768 } })).newPage(), errs = []; p.setDefaultTimeout(120000); p.on('pageerror', e => errs.push(e.message));
    await p.route('**/*', r => { const u = r.request().url(); if (u.startsWith('https://page.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' }); if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' }); return /^(data|blob):/.test(u) ? r.continue() : r.abort(); });
    await p.addInitScript(() => { window.__forcePR = 0.25; window.__noRender = true; });
    await p.goto('https://page.test/'); await p.waitForFunction(() => window.FP && FP.ready && window.BabelPaint && BabelPaint.gif);
    // drags a made file over the middle of the screen, then drops it: were the browser's own ways held back, and did the target show
    const drop = kind => p.evaluate(async kind => {
      let f;
      if (kind === 'photo') { const c = document.createElement('canvas'); c.width = 600; c.height = 400; BabelPaint.testScene(c, 0.3); f = new File([await new Promise(r => c.toBlob(r, 'image/png'))], 'a.png', { type: 'image/png' }); }
      else if (kind === 'gif') f = new File([BabelPaint.gif.testGif(6)], 'a.gif', { type: 'image/gif' });
      else f = new File(['words'], 'a.txt', { type: 'text/plain' });
      const dt = new DataTransfer(); dt.items.add(f); const at = document.elementFromPoint(683, 384) || document.body, ev = t => { const e = new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt }); at.dispatchEvent(e); return e.defaultPrevented; };
      const over = ev('dragover'), v = document.getElementById('dropVeil'), shown = !!v && getComputedStyle(v).display !== 'none'; const dropped = ev('drop');
      return { over, shown, dropped };
    }, kind);
    const open = id => p.evaluate(id => !document.getElementById(id).classList.contains('hidden'), id), until = (f) => p.waitForFunction(f, null, { timeout: 60000 }).then(() => true, () => false);
    let r = await drop('photo'); ok('on the first screen a dropped file does not leave the page, and nothing is offered', r.over && r.dropped && !r.shown, r);
    await p.evaluate(() => BabelPaint.open(true)); r = await drop('photo'); ok('on the Paint screen a target shows while dragging', r.over && r.dropped && r.shown, r);
    ok('a dropped photo goes into letters, as a chosen one', await until(() => !document.getElementById('paintPhoto').classList.contains('hidden') && !document.getElementById('phUse').disabled && !BabelPaint.working));
    await drop('gif'); ok('a GIF dropped there keeps moving: the GIF screen, all frames', await until(() => !document.getElementById('gifSheet').classList.contains('hidden') && /6 frames/.test(document.getElementById('gfMsg').textContent)));
    await drop('text'); ok('a file that is no picture: a short word, and the screen stays', await until(() => /not a picture/.test(document.getElementById('toast').textContent)) && await open('gifSheet'));
    await drop('photo'); ok('a photo dropped on the GIF screen goes to the photo screen', await until(() => !document.getElementById('paintPhoto').classList.contains('hidden')) && !await open('gifSheet'));
    // a list of these screens opens large in the page, fills what is free above the buttons, and choosing acts at once
    for (const [w, h] of [[1366, 768], [360, 740]]) {
      await p.setViewportSize({ width: w, height: h }); if (!await p.isVisible('#phLook')) await p.click('#paintPhoto [data-tab="look"]'); await p.click('#phLook');
      const r = await p.evaluate(() => { const l = document.querySelector('#paintPhoto .lp-list'); if (!l) return null; const a = l.getBoundingClientRect(); return { n: l.children.length, gap: Math.round(document.getElementById('phBar').getBoundingClientRect().top - a.bottom), h: Math.round(a.height), in: a.left >= 0 && a.right <= innerWidth && a.top >= 0, at: [a.left, a.top, a.right, innerWidth], scroll: l.scrollHeight > l.clientHeight + 1, on: (l.querySelector('.on') || {}).textContent }; });
      ok(w + ' wide: the choices stand in the page down to the buttons, the current one marked', !!r && r.n === 5 && r.gap >= 0 && r.gap < 8 && r.h >= 220 && r.in && !r.scroll && r.on === (w > 600 ? 'Photo' : 'Soft'), r);
      if (r) { await p.keyboard.press('End'); await p.keyboard.press('Enter'); ok(w + ' wide: chosen with the keys, the list is gone and the look is set', await p.evaluate(() => !document.querySelector('.lp-list') && document.getElementById('phLook').value === 'Soft')); }
      if (r) { await p.focus('#phLook'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape'); ok(w + ' wide: Esc shuts the list only', await p.evaluate(() => !document.querySelector('.lp-list') && !document.getElementById('paintPhoto').classList.contains('hidden'))); }
    }
    ok('no errors', !errs.length, errs);
  } finally { await b.close(); }
  console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})();
