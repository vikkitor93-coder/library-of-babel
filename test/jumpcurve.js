// A jump is only a jump. Many jumps at the railing, from many places, angles and speeds, with the clock in the test's hands: height and place are curves without a step, nobody is pulled,
// lifted or held, the feet stand on the rail exactly when they come down over it, and all of it is the same at 20 and at 144 pictures a second. Then things to get onto by jumping.
//   tools/locked.sh node test/jumpcurve.js            (HTML=<page>; CURVE=<file.json>: also write down the curves of one jump)
const { chromium } = require('./node_modules/playwright'), fs = require('fs'), path = require('path'), NM = path.join(__dirname, 'node_modules');
const HTML = process.env.HTML || path.join(__dirname, '../build/index.html'), CURVE = process.env.CURVE;
let bad = 0; const ok = (n, c, i) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? '  ' + (typeof i === 'string' ? i : JSON.stringify(i)).slice(0, 900) : '')); if (!c) bad++; };
const route = r => { const u = r.request().url(); if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' }); if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' }); if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 360, height: 644 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })).newPage(), errs = [], E = (f, a) => p.evaluate(f, a);
  p.on('pageerror', e => errs.push(e.message)); await p.route('**/*', route);
  await p.addInitScript(() => { window.__noLobby = true; const raf = window.requestAnimationFrame.bind(window); let q = []; window.requestAnimationFrame = f => window.__hold ? (q.push(f), 1) : raf(f); window.__pump = t => { const l = q; q = []; for (const f of l) f(t); }; });
  await p.goto('http://app.test/?dev=1&seed=7'); await p.waitForFunction(() => window.FP && FP.ready, null, { timeout: 90000 }); await E(() => document.getElementById('fpIn').click());
  await p.waitForFunction(() => window.BabelStart && BabelStart.done, null, { timeout: 240000 }); await p.waitForTimeout(800);
  await E(() => {
    window.__noRender = true; window.__hold = true; const B = BabelTests, s = B.st, pl = B.pl, go = window.__drive; let clock = performance.now() + 1000, steps = 0, log = null;
    window.__step = () => { steps++; if (log) log.push([s.y, Math.abs(s.z) - B.railZ(), s.x, pl.ground ? 1 : 0, pl.ground && Math.abs(s.y - 1.1) < 0.02 ? 1 : 0, pl.vy, pl.vx, pl.vz]); };
    // o: side, d (metres from the rail's middle, + walkway), turn (which way he looks: 0 at the rail, 1 along it, 2 away from it), to (radians off the straight way to the rail), mag (how far the stick is
    // pushed), sprint, jump and off (seconds: the button, the stick let go), end; dts: the pictures' lengths in ms, in turn. The button and the stick are touched between two pictures.
    window.fly = (o, dts) => {
      B.teleport(B.BM.S(0), B.BM.S(0), 0, null, 300); const m = o.side ? 1 : -1; Object.assign(s, { x: 30, z: m * (B.railZ() + o.d), y: o.y || 0.02, pitch: -0.3 }); pl.sprint = !!o.sprint; pl.vx = pl.vy = pl.vz = 0; pl.jumpQ = false;
      const inw = o.d < 0 ? -1 : 1, wx = Math.sin(o.to || 0), wz = -m * inw * Math.cos(o.to || 0); s.yaw = Math.atan2(0, -(-m * inw)) + [0, Math.PI / 2, Math.PI][o.turn || 0]; const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw), rx = Math.cos(s.yaw), rz = -Math.sin(s.yaw), stick = k => go([(wx * rx + wz * rz) * k, -(wx * fx + wz * fz) * k]);
      go([0, 0]); __pump(clock += 1); for (let i = 0; i < 30; i++) __pump(clock += 16); let n = steps; while (steps === n) __pump(clock += 1); __pump(clock += 5); steps = 0; log = []; const eye = [], ev = [[0, () => stick(o.mag)], [o.jump, () => B.jump()], [o.off, () => stick(0)], [o.end, null]].filter(e => e[0] <= o.end).sort((a, b) => a[0] - b[0]);
      let t = 0, k = 0; for (const [at, f] of ev) { while (t < at - 1e-9) { const dt = Math.min(at - t, dts[k++ % dts.length] / 1000); t += dt; __pump(clock += dt * 1000); const e = B.eyeAt ? B.eyeAt() : { x: s.x, y: s.y + pl.eye, z: s.z }; eye.push([dt, e.x, e.y, Math.abs(e.z) - B.railZ(), t]); } if (f) f(); }
      go([0, 0]); pl.sprint = false; const r = { log, eye }; log = null; return r;
    };
    window.speedOf = o => (o.sprint ? 4.6 : 1.6) * o.mag;
    // what is wrong with one flight, or ''
    window.judge = (o, r) => {
      const L = r.log, v = speedOf(o), top = 1.1, bad = []; let up = -1, y0 = 0;
      for (let i = 1; i < L.length; i++) {
        const [y, d, x, g, on, vy, vx, vz] = L[i], a = L[i - 1], dy = y - a[0], side = Math.hypot(d - a[1], x - a[2]), wrap = Math.abs(dy) > 3;
        if (side > v / 60 + 1e-3) bad.push('place ' + (side * 100).toFixed(1) + ' cm at ' + i); if (!wrap && Math.abs(dy) > Math.max(Math.abs(a[5]), 4.9 * (a[3] && !g)) / 60 + 0.004) bad.push('height ' + (dy * 100).toFixed(1) + ' cm at ' + i);
        if (!g && !a[3] && !wrap && dy > 0 && a[5] < 0) bad.push('lifted at ' + i); if (!g && !a[3]) { const dv = Math.hypot(vx - a[6], vz - a[7]); if (dv > 12 / 60 + 1e-6 && Math.hypot(vx, vz) > Math.hypot(a[6], a[7]) + 1e-6) bad.push('pushed at ' + i); }
        if (a[3] && !g && vy > 4 && up < 0) { up = i - 1; y0 = a[0]; }
      }
      if (up < 0) return bad.concat('no jump').join('; '); let land = -1; for (let i = up + 1; i < L.length; i++) { const t = (i - up) / 60, y = y0 + 4.9 * t - 4.905 * t * t; if (t > 0.5 && y < top) { land = i; break; } if (Math.abs(L[i][0] - y) > 1e-3) { bad.push('not a free flight at ' + i + ' ' + L[i][0].toFixed(3) + ' ' + y.toFixed(3)); break; } }
      if (land > 0) { const over = Math.abs(L[land][1]) <= 0.15; r.over = over; r.d = L[land][1]; if (over !== !!L[land][4]) bad.push((over ? 'over it but not standing ' : 'standing though beside it ') + L[land][1].toFixed(3)); }
      let ew = 0, ev = 0; for (let i = 1; i < r.eye.length; i++) { const [dt, x, y, z] = r.eye[i], a = r.eye[i - 1]; ew = Math.max(ew, Math.hypot(x - a[1], z - a[3]) - v * dt); if (Math.abs(y - a[2]) < 3) ev = Math.max(ev, Math.abs(y - a[2]) - 12 * dt * (Math.max(...L.map(q => Math.abs(q[5]))) + 0.2) / 12); } if (ew > 0.002) bad.push('eye sideways ' + ew.toFixed(3)); if (ev > 0.002) bad.push('eye up or down ' + ev.toFixed(3)); return bad.join('; ');
    };
  });
  // ---------- many jumps ----------
  let r = await E(() => { let k = 11; const rnd = () => (k = k * 16807 % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)], out = { n: 0, on: 0, off: 0, wrong: [], list: [] };
    for (let i = 0; i < 400; i++) { const sprint = rnd() < 0.25, side = pick([0, 1]), out_ = rnd() < 0.12, o = { side, sprint, turn: pick([0, 1, 2]), to: pick([0, 0, 0.35, -0.6, 0.9, -1.2]), mag: pick([0.35, 0.6, 0.8, 1]), jump: 0.3, off: 0.3 + 0.1 * Math.floor(rnd() * 11), end: 1.5 }, w = speedOf(o); o.d = out_ ? -0.2 : 0.3 + w * 0.3 * Math.cos(o.to) * rnd() * 1.2 + rnd() * w * 0.75; o.d = Math.min(2.3, o.d); const q = fly(o, [1000 / 60]), j = judge(o, q); out.n++; if (q.over) out.on++; else out.off++; if (j) out.wrong.push([JSON.stringify(o), j]); out.list.push(o); }
    window.__list = out.list; delete out.list; return out; });
  ok('400 jumps from many places, angles and speeds: free flight, curves without a step, no pull, no lift; standing on the rail exactly when the feet come down over it', r.n === 400 && r.on > 60 && r.off > 60 && !r.wrong.length, { jumps: r.n, on: r.on, beside: r.off, wrong: r.wrong.length, first: r.wrong.slice(0, 3) });
  // ---------- whatever the screen does ----------
  r = await E(() => { const rates = { 20: [50], 30: [1000 / 30], 90: [1000 / 90], 120: [1000 / 120], 144: [1000 / 144], uneven: [8, 17, 25, 16, 42, 9, 120, 16, 7, 33] }, out = {}; const L = __list.filter((o, i) => i % 9 === 0); for (const n in rates) { let far = 0, jd = 0; for (const o of L) { const a = fly(o, [1000 / 60]).log, q = fly(o, rates[n]), b = q.log; if (Math.abs(a.length - b.length) > 0) far = 9; for (let i = 0; i < Math.min(a.length, b.length); i++) for (const c of [0, 1, 2]) far = Math.max(far, Math.abs(a[i][c] - b[i][c])); if (judge(o, q)) { jd++; out.why = judge(o, q); } } out[n] = [L.length, far, jd]; } return out; });
  ok('the same flight at 20, 30, 60, 90, 120, 144 and at uneven pictures a second, to a millionth of a metre, and the eye moves evenly between them', ['20', '30', '90', '120', '144', 'uneven'].every(n => r[n][0] > 40 && r[n][1] < 1e-6 && !r[n][2]), r);
  r = await E(() => { const o = { side: 0, d: 2, turn: 0, mag: 1, jump: 9, off: 9, end: 1 }, w = {}; for (const [n, dts] of [['60', [16.7]], ['120', [8.333]], ['uneven', [8, 17, 25, 16]]]) { const e = fly(o, dts).eye.slice(4); let lo = 9, hi = 0; for (let i = 1; i < e.length; i++) { const v = Math.abs(e[i][3] - e[i - 1][3]) / e[i][0]; lo = Math.min(lo, v); hi = Math.max(hi, v); } w[n] = [+lo.toFixed(3), +hi.toFixed(3)]; } return w; });
  ok('walking: the eye goes 1.6 m a second in every single picture', Object.values(r).every(v => v[0] > 1.59 && v[1] < 1.61), r);
  // ---------- the button ----------
  r = await E(() => { const L = fly({ side: 0, d: 1, turn: 0, mag: 0, jump: 0.1, off: 9, end: 1.7 }, [1000 / 60]).log; return { top: +Math.max(...L.map(q => q[0])).toFixed(3), up: +((L.findIndex((q, i) => i > 12 && q[3]) - L.findIndex(q => !q[3])) / 60).toFixed(2) }; });
  ok('1.22 m high, one second in the air', Math.abs(r.top - 1.224) < 0.003 && r.up > 0.97 && r.up < 1.01, r);
  r = await E(() => { const B = BabelTests, pl = B.pl, s = B.st, out = []; fly({ side: 0, d: 1, turn: 0, mag: 0, jump: 9, off: 9, end: 0.2 }, [1000 / 60]); const wait = n => { for (let i = 0; i < n; i++) B.sim(1, 0, 0); }; for (const early of [2, 4, 6]) { B.jump(); wait(60 - early); B.jump(); wait(early + 4); out.push([early, pl.ground && s.y < 0.01]); wait(80); } B.jump(); wait(1); out.push(['next step', pl.vy > 4 && s.y > 0.07]); wait(90); return out; });
  ok('a press counts in the very next step; one a moment before landing is not remembered', r.every(q => q[1]), r);
  // ---------- up onto things ----------
  r = await E(() => { const B = BabelTests, s = B.st, pl = B.pl, T = B.TPL, out = []; for (const o of T.objects) { if (!o.solid) continue; const e = B.eff(o, T), top = e.p[1] + e.s[1] / 2; if (!/Mattress$|^sink$|^toilet$|^hallFountain$/.test(o.id)) continue; let best = null;
      for (const [ux, uz] of [[-1, 0], [0, 1], [0, -1], [1, 0]]) { B.teleport(B.BM.S(0), B.BM.S(0), 0, null, 300); s.x = e.p[0] + ux * (e.s[0] / 2 + 0.3); s.z = e.p[2] + uz * (e.s[2] / 2 + 0.3); s.y = 0.05; B.cellBoxes(); if (B.hitAt(s.x, 0.05, s.z, 1.75) >= 0) continue; pl.ground = false; pl.vy = 0; B.sim(20, 0, 0); if (Math.abs(s.y) > 0.05) continue; s.yaw = Math.atan2(ux, uz); let y = s.y, step = 0; B.jump(); for (let i = 0; i < 80; i++) { B.sim(1, 0, i < 34 ? -1 : 0); step = Math.max(step, Math.abs(s.y - y)); y = s.y; if (pl.ground && i > 4) break; } B.sim(20, 0, 0); if (!best || s.y > best.y) best = { y: +s.y.toFixed(2), step: +step.toFixed(3) }; } out.push([o.id, +top.toFixed(2), best]); } return out; });
  ok('the beds, the basin, the toilet and the fountain are reached by jumping, in one curve', r.length >= 10 && r.every(q => q[2] && q[2].y >= q[1] - 0.15 && q[2].y > 0.3 && q[2].step < 0.09), r);
  if (CURVE) fs.writeFileSync(CURVE, JSON.stringify(await E(() => fly({ side: 0, d: 0.5, turn: 1, mag: 0.8, jump: 0.3, off: 0.8, end: 1.6 }, [1000 / 60]))));
  ok('no errors', !errs.length, errs.slice(0, 3)); await b.close(); console.log(bad ? bad + ' FAILED' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('FAILED', e); process.exit(2); });
