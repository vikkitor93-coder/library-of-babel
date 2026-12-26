// Measures the vanishing point and the columns of light (round 3, LOOK3.md) on any build.
//   tools/locked.sh node tools/vp.js <page.html> [--q low] [--pr 1] [--views vpnight,vpday] [--out dir]
// One picture pixel = one 3D pixel. --out keeps the pictures, each also with what was measured drawn in (*.marks.png).
//
// Straight columns (night views): the warm light (red clearly above blue) of the two nearest columns on each side of the vanishing
//   point, its centre row by row, and a straight line fitted through those rows (upper part: horizon to top; lower part: horizon to
//   bottom, in vpbotnight the reflection in the ground). dev = largest and 95th percentile distance from the line, in 3D pixels.
//   skew = how far the fitted line's ends are from the true direction of a vertical (level camera: from vertical). Good: p95 <= 1.5, skew <= 1; in the reflection 30 % more:
//   it is soft on purpose (three pixels), and the reference itself does not keep to 1.5 there.
// Vanishing point (all views): rings of 10..300 pixels round it (along the floors for x, the vertical when looking up or down).
//   contrast = standard deviation of brightness along the ring after taking out slow changes; flat = longest stretch of the ring
//   where 12 neighbouring pixels differ by less than 1 %. Good: contrast at 10..200 >= 30 % of that at 300, flat <= 20 %; next to the point see REFR.
//   (It was 60 % and 10 %: that forced thick lines round the point, which looked wrong. The lines now get finer on their way there, so their contrast falls.)
//   On the ground (vpbot*) only the part of each ring above the horizon counts: the ground itself is smooth marble.
const fs = require('fs'), path = require('path');
const NM = path.join(__dirname, '../test/node_modules');
const VIEWS = {};   // the vp* views of tools/shoot.js, taken from there so that both see the same
for (const line of fs.readFileSync(path.join(__dirname, 'shoot.js'), 'utf8').split('\n')) { const m = /^\s*(vp\w+): (\{.*\}),\s*$/.exec(line); if (m) VIEWS[m[1]] = (0, eval)('(' + m[2] + ')'); }
// The rings nearest to the point are judged against the reference (64 samples a pixel, every floor by itself; test/moirekit.js), not against the ring at 300: there the reference itself is
// flatter than the rule allows. Looking steeply up or down one sees only the undersides or the tops of the floor edges (flat to 40 pixels, 45 to 95 % of a ring in one piece), and at night the columns of light
// are less than three pixels apart. The old rule could only be kept by drawing lines that are not there. from: first ring under the general rule; before it at least 35 % of the reference's contrast
const REFR = { vpnight: { from: 40, c: { 10: 8.9, 20: 11.8 } }, vpbotnight: { from: 40, c: { 20: 9.7 } }, vpupnight: { from: 150, c: { 10: 17.5, 20: 11.9, 40: 12.5, 80: 14.7 } }, vpupday: { from: 150, c: { 80: 7.9 } }, vpdownday: { from: 150, c: { 80: 3.5 } } };
const RINGS = [10, 20, 40, 80, 150, 200, 300], NEARVP = 100, WARM = 8, FLATN = 12, FLATD = 2.55;

// ---------- in the page: set the view, draw, give back the pixels and the camera ----------
async function shootView(page, name, wait = 600) {
  const v = VIEWS[name];
  if (v.q) { await page.evaluate(async q => { const B = BabelTests, [row, col] = q.split('|'); await B.quickGo(row, col, 0); }, v.q); await page.waitForTimeout(1500); }
  else await page.evaluate(() => { const B = BabelTests; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); });
  await page.evaluate(([src, t, fly]) => { const B = BabelTests, s = B.st; s.paused = true; s.fly = !!fly; if (B.pl) { B.pl.falling = false; B.pl.vy = 0; } s.time = t; if (window.NPCDev) NPCDev.clear(); (0, eval)('(' + src + ')')(s); if (window.LOOK && LOOK.snapTime) LOOK.snapTime(); }, [v.f.toString(), v.t, v.fly || 0]);
  await page.waitForTimeout(150);
  await page.evaluate(() => { window.__noRender = false; }); await page.waitForTimeout(wait);
  await page.evaluate(() => { for (let i = 0; i < 2; i++) BabelTests.render(); window.__noRender = true; });
  const png = await page.screenshot();
  const d = await page.evaluate(async b64 => {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), bm = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; const g = c.getContext('2d'); g.drawImage(bm, 0, 0); const px = g.getImageData(0, 0, c.width, c.height).data;
    let s = ''; for (let i = 0; i < px.length; i += 30000) s += String.fromCharCode.apply(null, px.subarray(i, i + 30000));
    const s0 = BabelTests.st; return { w: c.width, h: c.height, px: btoa(s), yaw: s0.yaw, pitch: s0.pitch, fov: 72 };   // the game's field of view (T.fov)
  }, png.toString('base64'));
  d.px = Buffer.from(d.px, 'base64'); d.png = png; return d;
}

// ---------- the camera: where a direction of the world meets the picture ----------
function project(d, dir) {
  const cy = Math.cos(d.yaw), sy = Math.sin(d.yaw), cp = Math.cos(d.pitch), sp = Math.sin(d.pitch);
  // camera axes in the world (order YXZ): right, up, back
  const R = [cy, 0, -sy], U = [sy * sp, cp, cy * sp], B = [sy * cp, -sp, cy * cp], dot = a => a[0] * dir[0] + a[1] * dir[1] + a[2] * dir[2];
  let x = dot(R), y = dot(U), z = -dot(B); if (z < 0) { x = -x; y = -y; z = -z; }
  const f = d.h / 2 / Math.tan(d.fov * Math.PI / 360);
  return z < 1e-6 ? { inf: true, x, y: -y } : { x: d.w / 2 + f * x / z, y: d.h / 2 - f * y / z };
}
const inside = (d, p) => !p.inf && p.x >= 0 && p.x < d.w && p.y >= 0 && p.y < d.h;

// ---------- rings ----------
function rings(d, vp, maxRow) {
  const lum = new Float32Array(d.w * d.h); for (let i = 0; i < lum.length; i++) lum[i] = 0.2126 * d.px[i * 4] + 0.7152 * d.px[i * 4 + 1] + 0.0722 * d.px[i * 4 + 2];
  const at = (x, y) => { const i = Math.floor(x - 0.5), j = Math.floor(y - 0.5), a = x - 0.5 - i, b = y - 0.5 - j, k = j * d.w + i; return (lum[k] * (1 - a) + lum[k + 1] * a) * (1 - b) + (lum[k + d.w] * (1 - a) + lum[k + d.w + 1] * a) * b; };
  return RINGS.map(r => {
    const n = Math.round(2 * Math.PI * r), v = [];
    for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, x = vp.x + r * Math.cos(a), y = vp.y + r * Math.sin(a); v.push(x >= 1 && x < d.w - 1.5 && y >= 1 && y < Math.min(maxRow, d.h - 1.5) ? at(x, y) : null); }
    // the arcs that are inside the picture, each in order
    const arcs = []; let start = v.indexOf(null);
    if (start < 0) arcs.push({ v, closed: true });
    else { let cur = []; for (let k = 1; k <= n; k++) { const x = v[(start + k) % n]; if (x === null) { if (cur.length >= FLATN) arcs.push({ v: cur }); cur = []; } else cur.push(x); } }
    let sum = 0, cnt = 0, longest = 0, flat = 0;
    for (const { v: a, closed } of arcs) {
      const m = a.length, get = i => closed ? a[(i % m + m) % m] : a[Math.max(0, Math.min(m - 1, i))], half = Math.min(12, m >> 2);
      for (let i = 0; i < m; i++) { let s = 0; for (let k = -half; k <= half; k++) s += get(i + k); const e = a[i] - s / (2 * half + 1); sum += e * e; cnt++; }
      const mark = new Uint8Array(m);
      for (let i = 0; i < (closed ? m : m - FLATN + 1); i++) { let lo = 1e9, hi = -1e9; for (let k = 0; k < FLATN; k++) { const x = get(i + k); if (x < lo) lo = x; if (x > hi) hi = x; } if (hi - lo < FLATD) for (let k = 0; k < FLATN; k++) mark[(i + k) % m] = 1; }
      let run = 0; for (let i = 0; i < (closed ? 2 * m : m); i++) { run = mark[i % m] ? run + 1 : 0; longest = Math.max(longest, Math.min(run, m)); }
      for (let i = 0; i < m; i++) flat += mark[i];
    }
    return { r, part: cnt / n, contrast: cnt ? Math.sqrt(sum / cnt) : 0, longest: cnt ? longest / cnt : 0, flat: cnt ? flat / cnt : 0 };
  });
}

// ---------- columns of light ----------
// group = { ref: the row where the columns are looked for, parts: [[name, first row, last row, ground]] }
function columns(d, V, vpx, group) {
  const W = d.w, H = d.h, rb = (x, y) => { const i = (y * W + x) * 4, p = d.px; return Math.min(p[i], p[i + 1], p[i + 2]) > 225 ? 90 : p[i] - p[i + 2]; };      // the globe of a lamp is white, not warm, and as good as the warmest there is: counted as nothing, it cut the column in two where it hangs, and the centre of that row jumped to one side
  const warm = (x, y) => Math.max(0, rb(x, y) - WARM);                                   // red clearly above blue
  // on the blue ground the reflection is only warmer than the ground beside it
  const cache = new Map(), ground = (x, y) => { let row = cache.get(y); if (!row) { row = new Float32Array(W); for (let i = 0; i < W; i++) { const a = []; for (let k = -24; k <= 24; k += 3) a.push(rb(Math.max(0, Math.min(W - 1, i + k)), y)); a.sort((p, q) => p - q); row[i] = Math.max(0, rb(i, y) - a[4] - 9); } cache.set(y, row); } return row[x]; };
  // the direction of a vertical line through (x, y), as dx per row
  const slope = (x, y) => V.inf ? V.x / V.y : (x - V.x) / (y - V.y);
  // where are columns: warmth summed along true verticals over a band of rows
  const refRow = group.ref, band = 90, score = new Float32Array(W), lit = new Float32Array(W);
  for (let x = 0; x < W; x++) { const k = slope(x, refRow); for (let y = Math.max(0, refRow - band); y < Math.min(H, refRow + band); y++) { const xx = Math.round(x + k * (y - refRow)); if (xx >= 0 && xx < W) { const w = warm(xx, y); score[x] += w; if (w > 0) lit[x]++; } } }
  const sm = score.map((_, i) => ((score[i - 2] || 0) + 2 * (score[i - 1] || 0) + 3 * score[i] + 2 * (score[i + 1] || 0) + (score[i + 2] || 0)) / 9);
  const top = Math.max(...sm), peaks = [];
  for (let x = 4; x < W - 4; x++) { let is = sm[x] > top * 0.06 && lit[x] > 12; for (let k = -16; k <= 16 && is; k++) if (k && (k < 0 ? (sm[x + k] || 0) > sm[x] : (sm[x + k] || 0) >= sm[x] + 1e-6)) is = false; if (is) peaks.push(x); }
  // the two nearest on each side are the ones furthest out
  const left = peaks.filter(x => x < vpx - 6).slice(0, 2), right = peaks.filter(x => x > vpx + 6).reverse().slice(0, 2);
  const out = [];
  for (const [side, list] of [['left', left], ['right', right]]) list.forEach((x0, n) => {
    const col = { name: side + (n + 1), x0, parts: [] };
    for (const [pname, r0, r1, onGround] of group.parts) {
      const w = onGround ? ground : warm, min = onGround ? 3 : 4, pts = [], start = Math.max(r0, Math.min(r1, refRow));
      for (const [from, to] of [[start, r0 - 1], [start + 1, r1 + 1]]) {   // from the reference row (or the nearest row of this part) both ways
        const step = to > from ? 1 : -1; let lx = x0 + slope(x0, refRow) * (from - refRow), ly = from, found = false;
        for (let y = from; (to - y) * step > 0; y += step) {
          const pred = lx + slope(lx, ly) * (y - ly), win = !found ? 14 : group.tilted ? 3 : Math.round(Math.min(11, 5 + Math.abs(y - ly) * 0.15));   // tilted: the columns close up towards the vanishing point, so look only close by
          let best = -1; for (const r of !found || Math.abs(y - ly) > 6 ? [2, win] : [2]) { if (best >= 0) break; let bw = min; for (let x = Math.max(0, Math.round(pred) - r); x <= Math.min(W - 1, Math.round(pred) + r); x++) { const v = w(x, y) - Math.abs(x - pred) * 0.6; if (v > bw) { bw = v; best = x; } } }   // close by first: a brighter column beside it must not take over
          if (best < 0) continue;
          const peak = w(best, y); let a = best, b = best; while (a > 0 && a > best - 9 && w(a - 1, y) > peak * 0.4) a--; while (b < W - 1 && b < best + 9 && w(b + 1, y) > peak * 0.4) b++;
          if (a === 0 || b === W - 1) continue;   // cut by the edge of the picture
          let s = 0, sx = 0; for (let x = a; x <= b; x++) { const v = w(x, y); s += v; sx += v * (x + 0.5); }
          const cx = sx / s; pts.push([cx, y + 0.5]); lx = cx - 0.5; ly = y; found = true;
        }
      }
      if (pts.length < 25) { col.parts.push({ part: pname, rows: pts.length, pts }); continue; }
      const n2 = pts.length, mx = pts.reduce((s, p) => s + p[0], 0) / n2, my = pts.reduce((s, p) => s + p[1], 0) / n2;
      const k = pts.reduce((s, p) => s + (p[1] - my) * (p[0] - mx), 0) / Math.max(1e-9, pts.reduce((s, p) => s + (p[1] - my) ** 2, 0));
      const dev = pts.map(p => Math.abs(p[0] - mx - k * (p[1] - my)) / Math.sqrt(1 + k * k)).sort((a, b) => a - b);
      const span = Math.max(...pts.map(p => p[1])) - Math.min(...pts.map(p => p[1]));
      col.parts.push({ part: pname, rows: n2, span, max: dev[n2 - 1], p95: dev[Math.floor(0.95 * (n2 - 1))], skew: Math.abs(k - slope(mx, my)) * span, pts, line: { k, mx, my } });
    }
    out.push(col);
  });
  return out;
}

// ---------- one view ----------
function analyse(name, d) {
  const night = /night/.test(name), bot = /bot/.test(name);
  // the vanishing point: of x (level views) or of the vertical (looking up or down), whichever is in the picture and nearest its middle
  const cand = [['along', project(d, [1, 0, 0])], ['vertical', project(d, [0, 1, 0])]].filter(c => inside(d, c[1]));
  cand.sort((a, b) => Math.hypot(a[1].x - d.w / 2, a[1].y - d.h / 2) - Math.hypot(b[1].x - d.w / 2, b[1].y - d.h / 2));
  const res = { name, vp: cand[0] && cand[0][1], kind: cand[0] && cand[0][0], rings: null, columns: null, fails: [] };
  const horizon = d.h / 2 + d.h / 2 / Math.tan(d.fov * Math.PI / 360) * Math.tan(d.pitch), level = Math.abs(d.pitch) < 0.2;
  if (res.vp) {
    res.rings = rings(d, res.vp, bot ? Math.floor(horizon) - 2 : d.h);
    const ref = res.rings.find(r => r.r === 300);
    const R = REFR[name]; for (const r of res.rings) if (r.part >= 0.1) {
      if (R && r.r < R.from) { if (R.c[r.r] && r.contrast < 0.35 * R.c[r.r]) res.fails.push('contrast at ' + r.r); continue; }
      if (r.r <= 200 && ref.part >= 0.1 && r.contrast < 0.3 * ref.contrast) res.fails.push('contrast at ' + r.r);
      if (r.longest > 0.20) res.fails.push('flat at ' + r.r);
    }
  }
  if (night) {
    const V = project(d, [0, 1, 0]), vpx = project(d, [1, 0, 0]);
    const h = Math.round(horizon), groups = [];
    if (level) groups.push({ ref: h - (bot ? 90 : 0), parts: [['upper', 0, bot ? h - 3 : h], [bot ? 'reflection' : 'lower', h + 3, d.h - 1, bot]] });
    else {   // tilted: every vertical line runs into the vertical's vanishing point; measure each side of it that is big enough
      const vy = inside(d, V) ? V.y : d.pitch > 0 ? -1 : d.h;
      if (d.h - vy > 160) groups.push({ tilted: true, ref: d.h - 130, parts: [['below vp', Math.max(0, Math.round(vy) + NEARVP), d.h - 1]] });
      if (vy > 160) groups.push({ tilted: true, ref: 130, parts: [['above vp', 0, Math.min(d.h - 1, Math.round(vy) - NEARVP)]] });
    }
    const axis = level && !vpx.inf ? vpx.x : V.inf ? d.w / 2 : V.x;
    res.columns = [].concat(...groups.map(g => columns(d, V, axis, g)));
    for (const c of res.columns) for (const p of c.parts) if (p.p95 !== undefined) { const soft = p.part === 'reflection' ? 1.3 : 1; if (p.p95 > 1.5 * soft) res.fails.push(c.name + ' ' + p.part + ' bent'); if (level && p.skew > soft) res.fails.push(c.name + ' ' + p.part + ' not vertical'); }
    const got = res.columns.filter(c => c.parts.some(p => p.p95 !== undefined)).length; if (got < (level ? 4 : 2)) res.fails.push('only ' + got + ' columns measured');
  }
  return res;
}
// The nearest column in a steep view (tilted up or down) has its own limit of 6 pixels: there you look at single lit ceilings of the closest floors, which are
// slanted and pull the middle of a picture row sideways. Checked on 2026-12-22 against true vertical lines laid over the picture: the light itself lies on them (0.1 m).
const near6 = (r, f) => { const m = /^(left1|right1) (.+) bent$/.exec(f), c = m && r.kind === 'vertical' && (r.columns || []).find(c => c.name === m[1]), p = c && c.parts.find(p => p.part.trim() === m[2].trim()); return !!p && p.p95 <= 6; };
const straightFails = r => r.fails.filter(f => /bent|vertical|column/.test(f) && !near6(r, f)), vpFails = r => r.fails.filter(f => /contrast|flat/.test(f));
function report(r) {
  const L = [];
  L.push(r.name + (r.vp ? `   vanishing point (${r.kind}) at ${r.vp.x.toFixed(0)}, ${r.vp.y.toFixed(0)}` : '   vanishing point not in the picture'));
  if (r.rings) { L.push('  ring      ' + r.rings.map(x => String(x.r).padStart(6)).join('')); L.push('  inside %  ' + r.rings.map(x => (x.part * 100).toFixed(0).padStart(6)).join('')); L.push('  contrast  ' + r.rings.map(x => x.contrast.toFixed(1).padStart(6)).join('')); L.push('  flat %    ' + r.rings.map(x => (x.longest * 100).toFixed(0).padStart(6)).join('')); }
  if (r.columns) for (const c of r.columns) for (const p of c.parts) L.push(`  column ${c.name.padEnd(6)} x=${String(c.x0).padStart(3)} ${p.part.padEnd(10)} rows ${String(p.rows).padStart(3)}` + (p.p95 === undefined ? '  (too little warm light)' : `  dev max ${p.max.toFixed(1).padStart(4)}  p95 ${p.p95.toFixed(1).padStart(4)}  skew ${p.skew.toFixed(1).padStart(4)}`));
  if (r.columns) L.push('  straight columns: ' + (straightFails(r).length ? 'FAIL (' + straightFails(r).join(', ') + ')' : 'ok'));
  L.push('  vanishing point:  ' + (!r.rings ? 'n/a' : vpFails(r).length ? 'FAIL (' + vpFails(r).join(', ') + ')' : 'ok'));
  return L.join('\n');
}
async function marks(page, d, r, file) {
  const b = await page.evaluate(async ([b64, r]) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    if (r.vp) { g.strokeStyle = 'rgba(0,255,0,.6)'; g.lineWidth = 1; for (const R of [10, 20, 40, 80, 150, 200, 300]) { g.beginPath(); g.arc(r.vp.x, r.vp.y, R, 0, 7); g.stroke(); } }
    for (const col of r.columns || []) for (const p of col.parts) { g.fillStyle = '#0f0'; for (const q of p.pts) g.fillRect(q[0] - 0.5, q[1] - 0.5, 1, 1); }
    return c.toDataURL().split(',')[1];
  }, [d.png.toString('base64'), r]);
  fs.writeFileSync(file, Buffer.from(b, 'base64'));
}
module.exports = { VIEWS, shootView, analyse, report, straightFails, vpFails };

if (require.main === module) (async () => {
  const { chromium } = require('../test/node_modules/playwright');
  const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; };
  const HTML = A[0], PR = +opt('pr', 1), Q = opt('q', 'low'), OUT = opt('out', null), names = opt('views', Object.keys(VIEWS).join(',')).split(',');
  if (!HTML) { console.log('usage: tools/locked.sh node tools/vp.js <page.html> [--q low] [--pr 1] [--views a,b] [--out dir]'); process.exit(1); }
  const route = x => { const u = x.request().url();
    if (u.startsWith('http://app.test/')) return x.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' });
    if (u.includes('three.min.js')) return x.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' });
    if (u.includes('/examples/js/')) return x.fulfill({ body: fs.readFileSync(path.join(NM, 'three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
    if (u.includes('fonts.g')) return x.fulfill({ body: '', contentType: 'text/css' });
    if (u.startsWith('blob:') || u.startsWith('data:')) return x.continue(); return x.abort(); };
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 412, height: 905 }, deviceScaleFactor: PR, isMobile: true, hasTouch: true })).newPage(); const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 800)); }); page.on('pageerror', e => errors.push('pageerror ' + e.message));
  await page.route('**/*', route);
  await page.addInitScript(([pr, q]) => { window.__forcePR = pr; window.__quality = q; }, [PR, Q]);
  await page.goto('http://app.test/?seed=7&dev=1'); await page.waitForFunction(() => window.BabelTests && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 });
  await page.evaluate(() => { window.__noRender = true; if (window.LOOK && LOOK.setQuality) LOOK.setQuality(window.__quality, true); });
  await page.addStyleTag({ content: '#hint,#toast,#devbtn,#devhud,#hud,#ctrl,#cross,#aim,#stairs,#fallBox,#backBox,#poseBox,#heldBox,#errbar{display:none!important}' });
  await page.waitForTimeout(1200);
  console.log(`${HTML}  quality ${Q}, pr ${PR}`);
  const all = [];
  for (const n of names) {
    if (!VIEWS[n]) { console.log('no view', n); continue; }
    const d = await shootView(page, n), r = analyse(n, d); all.push(r); console.log(report(r));
    if (OUT) { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, n + '.png'), d.png); await marks(page, d, r, path.join(OUT, n + '.marks.png')); }
  }
  console.log('summary: straight columns ' + all.filter(r => r.columns && !straightFails(r).length).length + '/' + all.filter(r => r.columns).length + ' ok, vanishing point ' + all.filter(r => r.rings && !vpFails(r).length).length + '/' + all.filter(r => r.rings).length + ' ok');
  console.log('errors', errors.length); errors.slice(0, 5).forEach(e => console.log(e));
  await browser.close();
})().catch(e => { console.error('VP FAILED', e); process.exit(2); });
