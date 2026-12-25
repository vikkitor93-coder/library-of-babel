// Pictures of a walk, to look at what comes and goes: neighbouring pictures side by side, a piece of each enlarged.
//   tools/locked.sh node tools/popshoot.js <html> <out.png> [--size phone|tab|pc] [--far easy|full] [--look shelves|rail|along] [--x 20] [--step 0.2] [--n 8] [--time 600] [--crop x,y,w,h (0..1)] [--scale 4] [--pops]
const kit = require('../test/popkit.js'), fs = require('fs'), A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; };
const LOOK = { shelves: { z: -16.9, yaw: 0.2, pitch: -0.02, crop: '0.5,0.3,0.27,0.35' }, rail: { z: -16.9, yaw: -0.25, pitch: -0.1, crop: '0.2,0.34,0.4,0.25' }, along: { z: -16.9, yaw: 0, pitch: -0.05, crop: '0.25,0.3,0.5,0.35' } }, L = LOOK[opt('look', 'shelves')];
(async () => {
  const { browser, page, errs } = await kit.open(A[0], opt('size', 'phone'), { far: opt('far', 'full') });
  const url = await page.evaluate(([L, x0, step, n, time, crop, k, pops]) => {
    BabelWorld.lod && (BabelWorld.lod.pops = pops); const [cx, cy, cw, ch] = crop.split(',').map(Number); let out, g; for (let i = 0; i < n; i++) { __pop.go({ x: x0 + i * step, z: L.z, yaw: -Math.PI / 2 + L.yaw, pitch: L.pitch, time }); __pop.shot(); const s = BabelWorld.renderer.domElement, c = __pop.cv, w = Math.round(c.width * cw), h = Math.round(c.height * ch); if (!out) { out = document.createElement('canvas'); out.width = n * (w * k + 4); out.height = h * k; g = out.getContext('2d'); g.fillStyle = '#d00'; g.fillRect(0, 0, out.width, out.height); g.imageSmoothingEnabled = false; }
      g.drawImage(c, Math.round(c.width * cx), Math.round(c.height * cy), w, h, i * (w * k + 4), 0, w * k, h * k); g.fillStyle = '#d00'; g.font = '16px sans-serif'; g.fillText((x0 + i * step).toFixed(2) + ' m', i * (w * k + 4) + 6, 18); } return out.toDataURL('image/png');
  }, [L, +opt('x', 20), +opt('step', 0.2), +opt('n', 8), +opt('time', 600), opt('crop', L.crop), +opt('scale', 4), A.includes('--pops')]);
  fs.writeFileSync(A[1], Buffer.from(url.split(',')[1], 'base64')); console.log(A[1], errs.length ? errs : ''); await browser.close();
})().catch(e => { console.error('FAILED', e); process.exit(2); });
