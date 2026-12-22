// Pose sheet for the people: many poses x several persons in one page load.
//   tools/locked.sh node tools/people-sheet.js <out.jpg> <pose[,pose...]|all> <person[,person...]> [--cam a|b|ab] [--w 340] [--h 460] [--dpr 1.5] [--fov 40] [--cols 8] [--t 600] [--zoom 1] [--look key=val]
const { chromium } = require('../test/node_modules/playwright'); const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; };
const ROOT = path.join(__dirname, '..'), OUT = A[0], NM = path.join(ROOT, 'test/node_modules'), W = +opt('w', 340), H = +opt('h', 460), DPR = +opt('dpr', 1.5), FOV = +opt('fov', 40), ZOOM = +opt('zoom', 1), HTML = opt('html', path.join(ROOT, 'build/index.html'));
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
  if (u.includes('fonts.g')) return r.fulfill({ body: '', contentType: 'text/css' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
const { PERSON, P } = require('./people/views.js');
(async () => {
  const names = A[1] === 'all' ? Object.keys(P).filter(k => !/C$/.test(k)) : A[1].split(','), who = (A[2] && !A[2].startsWith('--') ? A[2] : 'avg').split(','), cams = opt('cam', 'ab');
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, isMobile: true, hasTouch: true }); const page = await ctx.newPage(), errors = [];
  page.on('console', m => { if (m.type() === 'error' || /THREE|WebGL|shader/i.test(m.text()) && !/GPU stall/.test(m.text())) errors.push(m.text().slice(0, 900)); }); page.on('pageerror', e => errors.push('pageerror ' + e.message + (e.stack || '').split('\n')[1]));
  await page.route('**/*', route);
  await page.addInitScript(f => { localStorage.setItem('babel.look2.tweaks', JSON.stringify({ fov: f, segR: 1, floorR: 1, segRAuto: false, pr: 3 })); }, FOV);
  await page.goto('http://app.test/?seed=7&dev=1'); await page.waitForFunction(() => window.BabelTests && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  await page.addStyleTag({ content: 'body>*:not(canvas):not(#gl){visibility:hidden!important} #gl{visibility:visible!important}' });
  await page.evaluate(() => { window.__noRender = true; if (window.LOOK && LOOK.setQuality) LOOK.setQuality('high', true); const B = BabelTests; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); B.st.paused = true; B.st.fly = true; });
  await page.waitForTimeout(900);
  const files = [], tmp = path.join(ROOT, 'shots/p/tmp'); fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
  for (const n of names) for (const w of who) for (let c = 0; c < 2; c++) {
    if (!cams.includes('ab'[c])) continue; const [act, ph, u, off, ty, o] = P[n], extra = {}; (opt('look', '') || '').split(',').filter(Boolean).forEach(kv => { const [k, v] = kv.split('='); extra[k] = isNaN(+v) ? v : +v; });
    const info = await page.evaluate(([act, ph, u, off, ty, o, per, c, t, zoom, extra]) => {
      const B = BabelTests, s = B.st, op = Object.assign({}, per, o || {}); op.look = Object.assign({}, per.look, extra); s.time = t; s.fly = true;
      const wo = o && o.world && o.world[c]; let r = NPCDev.show(act, ph, u, op), P0 = r.pos, cam, tgt; const cs = Math.cos(P0[3]), sn = Math.sin(P0[3]), k = 1 / zoom;
      if (wo) { cam = [wo[0], wo[1], r.A.z + wo[2]]; tgt = [wo[3], wo[4], r.A.z + wo[5]]; }
      else { const q = off[c]; cam = [P0[0] + q[0] * cs + q[2] * sn, q[1] + (r.A.y || 0), P0[2] - q[0] * sn + q[2] * cs]; tgt = [P0[0], ty + (r.A.y || 0), P0[2]]; }
      cam = cam.map((v, i) => tgt[i] + (v - tgt[i]) * k); const dx = tgt[0] - cam[0], dy = tgt[1] - cam[1], dz = tgt[2] - cam[2];
      s.x = cam[0]; s.y = cam[1] - 1.62; s.z = cam[2]; s.yaw = Math.atan2(-dx, -dz); s.pitch = Math.atan2(dy, Math.hypot(dx, dz)); if (window.LOOK && LOOK.snapTime) LOOK.snapTime();
      window.__noRender = false; for (let i = 0; i < 3; i++) B.render(); window.__noRender = true; return NPC_INFO(); function NPC_INFO() { const e = B.NPC.list[0]; return { n: B.NPC.count, near: e && e.near2, tris: B.NPC.nearTris || 0 }; }
    }, [act, ph, u, off, ty, o || null, PERSON[w], c, +opt('t', 600), ZOOM, extra]);
    const f = path.join(tmp, files.length + '.jpg'); await page.screenshot({ path: f, type: 'jpeg', quality: 92 }); files.push([f, n + ' ' + w + (info.near ? ' near' : '')]);
  }
  console.log('errors', errors.length); errors.slice(0, 5).forEach(e => console.log(e)); await browser.close();
  fs.writeFileSync(path.join(tmp, 'list.json'), JSON.stringify(files));
  execFileSync('python3', ['-c', `
import json,sys
from PIL import Image, ImageDraw
L=json.load(open(sys.argv[1])); cols=int(sys.argv[3]); ims=[(Image.open(f).convert('RGB'),n) for f,n in L]; w,h=ims[0][0].size; rows=(len(ims)+cols-1)//cols; cols=min(cols,len(ims))
S=Image.new('RGB',(cols*(w+4),rows*(h+4)),(15,15,15))
for i,(im,n) in enumerate(ims):
  d=ImageDraw.Draw(im); d.rectangle((0,0,8+7*len(n),14),fill=(0,0,0)); d.text((3,1),n,fill=(255,255,255)); S.paste(im,((i%cols)*(w+4),(i//cols)*(h+4)))
S.save(sys.argv[2],quality=88); print(S.size)
`, path.join(tmp, 'list.json'), OUT, opt('cols', '6')], { stdio: 'inherit' });
})().catch(e => { console.error('SHEET FAILED', e); process.exit(2); });
