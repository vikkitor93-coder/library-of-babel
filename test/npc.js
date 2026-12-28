// People (NPC) checks: walking speed, no jumps, books in hands, poses clear of railing and bed, update cost
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), HTML = process.env.HTML || path.join(ROOT, 'index.html');
const route = r => { const u = r.request().url();
  if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
  if (u.includes('fonts.g')) return r.fulfill({ body: '', contentType: 'text/css' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
const perfOnly = process.argv.includes('--perf');
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const out = [], errors = []; const ok = (n, p, i) => { const l = (p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + i + ')' : ''); out.push(l); console.log(l); };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); await page.route('**/*', route);
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push('pageerror ' + e.message));
  await page.goto('http://app.test/?dev=1&seed=7'); await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const E = (f, a) => page.evaluate(f, a);
  if (!perfOnly) {
  // 1. plan level: 3 game days, 14 rest areas, sampled every 0.05 game minutes (3 frames at the default clock)
  let r = await E(() => { const B = BabelTests; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, 600); let maxV = 0, maxJ = 0, n = 0, worst = '', acts = new Set(), poses = new Set(); const dt = 0.05;
    for (let si = -3; si <= 3; si++) for (const side of [0, 1]) for (const p of B.peopleAt(0, si, side)) { let prev = null;
      for (let t = 360; t < 360 + 1440 * 3; t += dt) { const s = B.npcState(p, t); n++; acts.add(s.act); poses.add(s.pose);
        if (prev) { const d = Math.hypot(s.x - prev.x, s.y - prev.y, s.z - prev.z), v = d / dt; if (v > maxV) { maxV = v; worst = p.name + ' ' + s.act + '/' + s.pose + ' t=' + t.toFixed(2); } maxJ = Math.max(maxJ, d); }
        prev = s; } }
    return { maxV: +maxV.toFixed(2), maxJ: +maxJ.toFixed(3), n, worst, acts: [...acts].join(','), poses: [...poses].join(',') }; });
  ok('people move at walking speed or slower (max over 3 days, pelvis, m/s at the default clock) <= 1.6', r.maxV <= 1.6, JSON.stringify(r));
  ok('no plan jump > 0.3 m between samples (3 days)', r.maxJ <= 0.3 * 3, r.maxJ);
  // 2. frame level: draw every frame (1/60 s) through dawn, bedtime and mid-day; player walks across a segment edge; track every drawn body
  r = await E(async () => { const B = BabelTests, s = B.st; const ready = async () => { for (let i = 0; i < 400 && (B.EDGE.req || !B.EDGE.info); i++) await new Promise(r => setTimeout(r, 10)); }; window.__noRender = true; B.NPC.off = false; let worstV = '', maxJ = 0, maxVnear = 0, frames = 0, seen = 0, worst = '', bookBad = 0, bookN = 0, cbookBad = 0;
    const L = B.G.segLen, H = B.G.floorH, abs = (x, y) => [x + B.BM.sNum(s.seg) * L, y + (B.BM.sNum(s.floor) + (B.fallQ ? B.fallQ.shift : 0)) * H]; // during a fall the anchor moves in batches (play.js fallQ)
    const runWindow = async (t0, nf, walk) => { B.teleport(B.BM.S(0), B.BM.S(0), 0, null, t0); await ready(); s.x = walk ? L - 1.5 : 20; s.z = -(B.railZ() + 1.2); s.y = 0.02; B.sim(2, 0, 0); s.time = t0; B.NPC.dirty = true; const last = new Map();
      for (let f = 0; f < nf; f++) { if (walk && f > 200 && f < 400) B.sim(1, 0, -1, -Math.PI / 2); s.time = t0 + f / 60; /* after sim(), which moves the clock too */ const cam = NPCDev.cam; cam.position.set(s.x, s.y + 1.62, s.z); cam.rotation.set(s.pitch, s.yaw, 0); B.npcRender(); frames++;
        const P = B.NPC.parts, m = new THREE.Matrix4(), mb = new THREE.Matrix4(), ox = P[0].position.x, oy = P[0].position.y;
        for (const e of B.NPC.list) { P[0].getMatrixAt(e.idx, m); if (Math.abs(m.determinant()) < 1e-9) { last.delete(e.p.key + '|' + e.p.i); continue; } const wx = m.elements[12] + ox, wy = m.elements[13] + oy, wz = m.elements[14], [ax, ay] = abs(wx, wy), k = e.p.key + '|' + e.p.i, q = last.get(k);
          const near = e.near && Math.hypot(wx - s.x, wy - s.y, wz - s.z) < 25;
          if (q) { const d = Math.hypot(ax - q[0], ay - q[1], wz - q[2]); if (d > maxJ) { maxJ = d; worst = e.p.name + ' ' + (e.state ? e.state.act + '/' + e.state.pose : '') + ' f=' + f + ' t=' + s.time.toFixed(2); } const dh = Math.hypot(ax - q[0], wz - q[2]); if (near && q[3] && dh * 60 > maxVnear) { maxVnear = dh * 60; worstV = e.p.name + ' ' + (e.state ? e.state.act + '/' + e.state.pose + ' m=' + e.state.m.toFixed(2) : '') + ' f=' + f + ' d=' + Math.hypot(wx - s.x, wz - s.z).toFixed(1); } }
          last.set(k, [ax, ay, wz, near]); seen++;
          if (near && e.state && e.state.pose !== 'walk') { // books stay in the hands
            const bk = P[15]; bk.getMatrixAt(e.idx, mb); if (Math.abs(mb.determinant()) > 1e-9) { bookN++; const hl = new THREE.Matrix4(), hr = new THREE.Matrix4(); P[7].getMatrixAt(e.idx, hl); P[8].getMatrixAt(e.idx, hr); const mid = new THREE.Vector3().setFromMatrixPosition(hl).add(new THREE.Vector3().setFromMatrixPosition(hr)).multiplyScalar(0.5); if (mid.distanceTo(new THREE.Vector3().setFromMatrixPosition(mb)) > 0.12) bookBad++; }
            const cb = P[17]; cb.getMatrixAt(e.idx, mb); if (Math.abs(mb.determinant()) > 1e-9 && !e.state.thrown && !(e.state.s && e.state.s.toss && e.state.m >= e.state.s.tRel)) { const hr = new THREE.Matrix4(); P[8].getMatrixAt(e.idx, hr); if (new THREE.Vector3().setFromMatrixPosition(hr).distanceTo(new THREE.Vector3().setFromMatrixPosition(mb)) > 0.01) cbookBad++; }
          } } } };
    const fallWin = async (t0, nf) => { B.teleport(B.BM.S(0), B.BM.S(0), 0, null, t0); await ready(); s.x = 30; s.z = -(B.railZ() - 3); s.y = 1; s.time = t0; const last = new Map();
      for (let f = 0; f < nf; f++) { s.time = t0 + f / 60; B.sim(1, 0, 0); const cam = NPCDev.cam; cam.position.set(s.x, s.y + 1.62, s.z); cam.rotation.set(-1.0, s.yaw, 0); B.npcRender(); frames++;
        const P = B.NPC.parts, m = new THREE.Matrix4(), ox = P[0].position.x, oy = P[0].position.y;
        for (const e of B.NPC.list) { P[0].getMatrixAt(e.idx, m); if (Math.abs(m.determinant()) < 1e-9) { last.delete(e.p.key + '|' + e.p.i); continue; } const [ax, ay] = abs(m.elements[12] + ox, m.elements[13] + oy), k = e.p.key + '|' + e.p.i, q = last.get(k);
          if (q) { const d = Math.hypot(ax - q[0], ay - q[1], m.elements[14] - q[2]); if (d > fallJ) { fallJ = d; fallW = e.p.name + ' ' + e.state.act + '/' + e.state.pose + ' f=' + f; } } last.set(k, [ax, ay, m.elements[14]]); } }
      fallFloors = B.BM.sNum(s.floor); };
    let fallJ = 0, fallW = '', fallFloors = 0; await fallWin(360 + 1440 + 500, 400);
    await runWindow(360 + 1440 + 2, 2600, false); await runWindow(360 + 1440 + 950, 2600, false); await runWindow(360 + 1440 + 400, 2600, true);
    window.__noRender = false; return { fallJ: +fallJ.toFixed(3), fallW, fallFloors, frames, seen, maxJ: +maxJ.toFixed(3), maxVnear: +maxVnear.toFixed(2), worstV, worst, bookN, bookBad, cbookBad }; });
  ok('no drawn person jumps > 0.3 m between frames (dawn, bedtime, mid-day, crossing a segment edge)', r.maxJ <= 0.3, JSON.stringify(r));
  ok('no drawn person jumps > 0.3 m while the player falls through floors', r.fallJ <= 0.3 && r.fallFloors < -20, JSON.stringify({ fallJ: r.fallJ, fallW: r.fallW, floors: r.fallFloors }));
  ok('people near the player move <= 1.6 m/s frame to frame (horizontal)', r.maxVnear <= 1.6, r.maxVnear + ' ' + r.worstV);
  ok('open books stay between the reader\'s hands; carried books in the right hand', r.bookN > 50 && r.bookBad === 0 && r.cbookBad === 0, JSON.stringify({ bookN: r.bookN, bookBad: r.bookBad, cbookBad: r.cbookBad }));
  // 3. poses clear of the railing, bed frame, shelves and floor (body part sample points), for short, average and tall people
  r = await E(() => { const B = BabelTests, G = B.G, W = -(G.chasm / 2 + G.walkway), R = -G.chasm / 2; window.__noRender = true; const res = {};
    const railBoxes = x => { const b = [[-1e9, 1.02, R - 0.06, 1e9, 1.1, R + 0.06, 'top rail'], [-1e9, 0, R - 0.048, 1e9, 0.06, R + 0.048, 'bottom rail'], [-1e9, -0.34, R, 1e9, -0.005, R + 0.24, 'floor edge'], [-1e9, -0.3, W, 1e9, -0.02, R, 'floor']]; for (let k = -2; k < 25; k++) { const px = 0.12 + 3.2 * k; b.push([px - 0.06, 0, R - 0.06, px + 0.06, 1.1, R + 0.06, 'post']); } return b; };
    const bedBoxes = (bz) => [[2.94, 0, bz - 0.48, 3.0, 0.62, bz + 0.48, 'footboard'], [4.94, 0, bz - 0.48, 5.0, 0.9, bz + 0.48, 'headboard'], [3.0, 0, bz - 0.45, 4.95, 0.55, bz + 0.45, 'mattress'], [2.5, 0, bz + 0.5, 5.0, 0.9, bz + 0.8, 'next bed'], [2.5, 0, bz - 0.8, 5.0, 0.9, bz - 0.5, 'next bed'], [5.0, 0, -1e9, 6, 3, 1e9, 'wall']];
    const shelfBoxes = [[3.2, 0.05, W - 0.2, 64, 3.7, W + 0.36, 'shelves'], [-1e9, -0.3, W, 1e9, -0.02, R, 'floor']];
    const test = (act, boxes, hs, opt) => { let bad = 0, worst = ''; for (const h of hs) for (const u of [0.05, 0.3, 0.55, 0.8]) { const sh = NPCDev.show(act, 'hold', u, Object.assign({ h }, opt)); B.npcRender(); const bb = typeof boxes === 'function' ? boxes(sh.A) : boxes;
      for (const part of NPCDev.bodyBoxes()) { if (part.part === 'cover' || part.part === 'page' || part.part === 'book' || part.part === 'cbook' || part.part === 'item') continue; for (const p of part.pts) for (const b of bb) if (p[0] > b[0] + 0.01 && p[0] < b[3] - 0.01 && p[1] > b[1] + 0.01 && p[1] < b[4] - 0.01 && p[2] > b[2] + 0.01 && p[2] < b[5] - 0.01) { bad++; if (!worst) worst = h + ' ' + part.part + ' in ' + b[6] + ' ' + p.map(v => v.toFixed(2)).join(','); } } }
      return { bad, worst }; };
    res.dangle = test('dangle', railBoxes, [1.55, 1.75, 1.9]);
    res.lean = test('lean', railBoxes, [1.55, 1.75, 1.9]);
    res.sleep = test('sleep', A => bedBoxes(A.z), [1.55, 1.75, 1.9]);
    res.readSit = test('readSit', shelfBoxes, [1.55, 1.9]);
    res.read = test('read', shelfBoxes, [1.55, 1.9]);
    // lying flat along the bed, head on the pillow, under the blanket
    const sh = NPCDev.show('sleep', 'hold', 0.5, { h: 1.75 }); B.npcRender(); const head = NPCDev.partPos('head'), cov = NPCDev.partPos('cover'), tor = NPCDev.partPos('torso');
    res.bed = { head: head.slice(0, 3).map(v => +v.toFixed(2)), bedZ: sh.A.z, cover: cov[3], torsoY: +tor[1].toFixed(2) };
    NPCDev.clear(); window.__noRender = false; return res; });
  for (const k of ['dangle', 'lean', 'sleep', 'readSit', 'read']) ok('pose "' + k + '" clear of railing / bed frame / shelves / floor (3 heights, 4 moments)', r[k].bad === 0, JSON.stringify(r[k]));
  ok('asleep: head on the pillow end, lying along the bed, blanket on', r.bed.head[0] > 4.45 && r.bed.head[0] < 4.9 && Math.abs(r.bed.head[2] - r.bed.bedZ) < 0.1 && r.bed.head[1] > 0.68 && r.bed.head[1] < 0.9 && r.bed.cover, JSON.stringify(r.bed));
  // 3d. how fast people move. One person of each activity, drawn picture by picture; the library's clock is stepped by hand.
  // Hands and hips are read from the drawn parts, the hands from the trunk
  const mv = await E(() => { const B = BabelTests, s = B.st; window.__noRender = true; NPCDev.clear(); B.teleport(B.BM.S(0), B.BM.S(0), 0, null, 600);
    const set = (act, h, pseed, stay) => { const r = NPCDev.show(act, 'hold', 0, { h, pseed }), e = r.e; e.t1 += stay - 30; s.x = r.pos[0] + 1.5; s.z = r.pos[2]; s.y = r.pos[1]; const c = NPCDev.cam; c.position.set(s.x, s.y + 1.62, s.z); c.rotation.set(0, Math.PI / 2, 0); c.updateMatrixWorld(true); return e; };
    const draw = m => { B.NPC.frozenAt = 360 + m; B.npcRender(); }, at = k => NPCDev.partPos(k), rel = k => { const a = at(k), t = at('torso'); return [a[0] - t[0], a[1] - t[1], a[2] - t[2]]; }, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    // a trace of the stay of one person: n seconds at fps pictures a second, the clock at speed times its usual rate
    const trace = (act, h, pseed, sec, fps, speed, f) => { const pk = Math.min(speed || 1, 4); /* people's own clock goes no faster than 4 (npc.js, NPC_MAX) */ BabelTime.setSpeed(speed || 1); const e = set(act, h, pseed, (sec + 5) * (speed || 1)), m0 = e.tA + e.dIn, out = []; for (let i = 0; i <= sec * fps; i++) { draw(m0 + i / fps * pk); out.push(f()); } BabelTime.setSpeed(1); return out; };
    // how often a value swings up: passes above 70% of its range after having been below 30%
    const swings = (a, least) => { const lo = Math.min(...a), hi = Math.max(...a); let n = 0, up = true; if (hi - lo < (least || 0.005)) return 0; for (const v of a) { if (!up && v > lo + 0.7 * (hi - lo)) { up = true; n++; } else if (up && v < lo + 0.3 * (hi - lo)) up = false; } return n; };
    const res = { bites: [] }, NPC_ = B.NPC;
    for (const [h, seed] of [[1.55, 1], [1.7, 2], [1.75, 3], [1.82, 4], [1.9, 5], [1.65, 6]]) res.bites.push(+(swings(trace('kiosk', h, seed, 180, 20, 1, () => at('handR')[1])) / 3).toFixed(1));
    // the same movement at any frame rate and clock speed: compared every half second
    const hand = (fps, speed) => trace('kiosk', 1.75, 3, 40, fps, speed, () => rel('handR')).filter((v, i) => i % (fps / 2) === 0), ref = hand(60), differ = a => Math.max(...a.map((v, i) => dist(v, ref[i])));
    res.fps = { f20: differ(hand(20)), f30: differ(hand(30)), clock10: differ(hand(30, 10)), clockHalf: differ(hand(30, 0.5)) };
    // the fastest hand (from the trunk) and hips, from getting into the activity to getting out of it again
    res.hand = {}; res.stay = {}; res.hips = {}; for (const act of ['stand', 'read', 'readSit', 'kiosk', 'fountain', 'bath', 'sink', 'dangle', 'lean', 'stairs', 'sleep']) { const e = set(act, 1.75, 1, 30); let prev = null, vh = 0, vs = 0, vp = 0;
      for (let m = e.tA; m < e.t1; m += 1 / 60) { draw(m); const now = [rel('handL'), rel('handR'), at('torso')]; if (prev) { const v = Math.max(dist(now[0], prev[0]), dist(now[1], prev[1])) * 60; vh = Math.max(vh, v); if (m > e.tA + e.dIn + 0.02 && m < e.t1 - e.dOut) vs = Math.max(vs, v); vp = Math.max(vp, dist(now[2], prev[2]) * 60); } prev = now; }
      res.hand[act] = +vh.toFixed(2); res.stay[act] = +vs.toFixed(2); res.hips[act] = +vp.toFixed(2); }
    res.rub = swings(trace('sink', 1.75, 1, 10, 60, 1, () => at('handL')[0] + at('handL')[2])) / 10;
    { const a = trace('read', 1.75, 1, 90, 20, 1, () => at('page')[3]); let last = -99, n = 0; a.forEach((v, i) => { if (v && i - last > 40) n++; if (v) last = i; }); res.turns = +(n / 1.5).toFixed(1); }   /* a turn: the page shows after 2 s without */   // a minute
    res.legs = swings(trace('dangle', 1.75, 1, 60, 20, 1, () => { const a = rel('footL'); return a[0] + a[1] + a[2]; }));   // a minute
    res.looks = swings(trace('stand', 1.75, 1, 120, 10, 1, () => { const m = new THREE.Matrix4(); NPC_.parts[1].getMatrixAt(NPC_.list.find(x => x.p === B.NPC.demo.p).idx, m); return Math.atan2(m.elements[8], m.elements[10]); })) / 2;   // a minute
    // breathing, asleep: the chest of the near body, the real clock stepped by hand
    { const real = performance.now.bind(performance); let t = real(); performance.now = () => t; const y = trace('sleep', 1.75, 1, 0, 1, 1, () => 0) && [], e = set('sleep', 1.75, 1, 90);
      B.NPC.frozen = false; for (let i = 0; i < 600; i++) { t += 100; s.time = 360 + e.tA + e.dIn + 5; B.npcRender();   // not frozen: frozen people do not breathe
        const q = NPCDev.body(); if (q) { const o = q.bones, b = q.B.CHE * 16 + 12, a = q.B.TOR * 16 + 12; y.push(o[b] - o[a] + o[b + 1] - o[a + 1] + o[b + 2] - o[a + 2]); } } performance.now = real; res.breaths = y.length ? swings(y, 0.0005) : 0; }
    // walking: steps a second, and the distance covered a step
    { const r = NPCDev.show('stand', 'walk', 0, { from: [20, NPCDev.spots().laneA, 0], x: 40 }), e = r.e, T = e.tA - e.t0; let n = 0, side = 0, path = 0, prev = null, secs = 0;
      for (let m = e.t0 + 2; m < e.t0 + T - 2; m += 1 / 60) { draw(m); const l = at('footL'), rt = at('footR'), t = at('torso'); s.x = t[0] + 1.5; s.z = t[2]; const c = NPCDev.cam; c.position.set(s.x, s.y + 1.62, s.z); c.updateMatrixWorld(true); const d = (l[0] - rt[0]) * Math.sign(40 - 20), k = d > 0.15 ? 1 : d < -0.15 ? -1 : side; if (side && k !== side) n++; side = k; if (prev) { path += Math.hypot(t[0] - prev[0], t[2] - prev[2]); secs += 1 / 60; } prev = t; }
      res.walk = { stepsPerS: +(n / secs).toFixed(2), m_per_s: +(path / secs).toFixed(2) }; }
    NPCDev.clear(); window.__noRender = false; return res; });
  out.push('INFO rates: ' + JSON.stringify(mv)); console.log(out[out.length - 1]);
  ok('eating: 5 to 12 bites a minute (6 people, 3 minutes each)', mv.bites.every(v => v >= 5 && v <= 12), mv.bites.join(','));
  ok('no hand faster than 1 m/s from the trunk while someone stays at something (11 activities)', Object.values(mv.stay).every(v => v <= 1), JSON.stringify(mv.stay));
  ok('no hand faster than 2.2 m/s from the trunk getting into an activity or out of it', Object.values(mv.hand).every(v => v <= 2.2), JSON.stringify(mv.hand));
  ok('no hips faster than 1.5 m/s sitting down, lying down and getting up', Object.values(mv.hips).every(v => v <= 1.5), JSON.stringify(mv.hips));
  ok('the same movement at 20, 30 and 60 pictures a second and with the clock at 10x and 0.5x (hand within 1 cm)', Object.values(mv.fps).every(v => v <= 0.01), JSON.stringify(mv.fps));
  ok('washing hands: 0.5 to 3 rubs a second', mv.rub >= 0.5 && mv.rub <= 3, mv.rub);
  ok('reading: 2 to 10 page turns a minute', mv.turns >= 2 && mv.turns <= 10, mv.turns);
  ok('sitting at the edge: legs swing 5 to 40 times a minute', mv.legs >= 5 && mv.legs <= 40, mv.legs);
  ok('standing: a look around 1 to 8 times a minute', mv.looks >= 1 && mv.looks <= 8, mv.looks);
  ok('asleep: 12 to 16 breaths a minute', mv.breaths >= 12 && mv.breaths <= 16, mv.breaths);
  ok('walking: 1.4 to 2.5 steps a second, 0.45 to 0.85 m a step', mv.walk.stepsPerS >= 1.4 && mv.walk.stepsPerS <= 2.5 && mv.walk.m_per_s / mv.walk.stepsPerS >= 0.45 && mv.walk.m_per_s / mv.walk.stepsPerS <= 0.85, JSON.stringify(mv.walk));
  }
  // 3b. the smocks of the real people near you stay on them. Measured right after a jump, when their bodies are taken over from other people, and in the next frames
  const cl = await E(async () => { const B = BabelTests, s = B.st, ready = async () => { for (let i = 0; i < 400 && (B.EDGE.req || !B.EDGE.info); i++) await new Promise(r => setTimeout(r, 10)); }; if (!window.NPCDev || !NPCDev.cloth) return null; NPCDev.clear(); window.__noRender = true; let n = 0, bad = 0, worst = { d: 0 };
    for (let k = 0; k < 90; k++) { if (k % 15 === 0) { B.teleport(B.BM.S(k), B.BM.S(k * 7), k % 30 ? 1 : 0, null, null); await ready(); } s.time = 1440 * 2 + 360 + (k * 97) % 1440; s.x = 2 + (k * 13) % 60; s.z = Math.sign(s.z || -1) * (B.railZ() + 1.2); s.yaw = k % 2 ? Math.PI / 2 : -Math.PI / 2; B.NPC.full = true;
      for (let f = 0; f < 4; f++) { s.time += 1 / 60; const cam = NPCDev.cam; cam.position.set(s.x, s.y + 1.62, s.z); cam.rotation.set(0, s.yaw, 0); cam.updateMatrixWorld(true); B.npcRender(); for (const c of NPCDev.cloth()) { n++; if (!(c.d < 0.75)) bad++; if (!(c.d <= worst.d)) worst = Object.assign({ k, f }, c); } } }
    window.__noRender = false; return { n, bad, worst }; });
  if (cl) ok('the smock of people near you never stretches away from them (90 places and times, first 4 frames)', cl.bad === 0 && cl.n > 200, JSON.stringify(cl));
  // 3c. no skin shows through the smock: each body is drawn flat (skin of trunk, upper arms and thighs magenta, cloth white, the rest
  // of the body green) from 8 sides, and magenta spots that have nothing but cloth around them are counted
  const sk = await E(() => { const B = BabelTests, s = B.st; window.__noRender = true; const N = 256, ren = new THREE.WebGLRenderer({ antialias: false }), rt = new THREE.WebGLRenderTarget(N, N), px = new Uint8Array(N * N * 4), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1.05, 1.05, 1.05, -1.05, .1, 10), mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, skinning: true }), painted = new Map();
    const paint = (geo, BN) => { let c = painted.get(geo); if (c) return c; const n = geo.attributes.position.count, col = new Float32Array(n * 3), bi = geo.attributes.skinIndex, bw = geo.attributes.skinWeight, idx = geo.index.array;
      for (const g of geo.groups) for (let k = g.start; k < g.start + g.count; k++) { const v = idx[k]; let best = 0, b = 0; for (let j = 0; j < 4; j++) { const w = bw.array[v * 4 + j]; if (w > best) { best = w; b = bi.array[v * 4 + j]; } }
        const P0 = geo.attributes.position, inNeck = P0.getY(v) > .465 && Math.hypot(P0.getX(v) / .086, (P0.getZ(v) + .006) / .092) < 1.15; /* what shows in the neckline is meant to show */
        const part = (b === BN.TOR || b === BN.CHE) && !inNeck || [BN.AL, BN.AL + 1, BN.AR, BN.AR + 1, BN.LL, BN.LL + 1, BN.LR, BN.LR + 1].includes(b);
        const high = [BN.LL, BN.LL + 1, BN.LR, BN.LR + 1].includes(b) && P0.getY(v) > -.22;
        col.set(g.materialIndex === 1 ? [1, 1, 1] : g.materialIndex !== 2 && part ? (high ? [1, 0, 0] : [1, 0, 1]) : [0, 1, 0], v * 3); }
      // the hem about a bare thigh is cloth, though it is drawn with the skin
      for (const g of geo.groups) if (g.materialIndex === 3) for (let k = g.start; k < g.start + g.count; k++) { const v = idx[k], a = geo.attributes.color; if (a.getZ(v) > .9 * a.getX(v)) col.set([1, 1, 1], v * 3); }
      c = new THREE.BufferAttribute(col, 3); painted.set(geo, c); return c; };
    // magenta spots whose whole border is white
    let high = 0, bareOK = false; const spots = () => { const kind = new Uint8Array(N * N), seen = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) { const r = px[i * 4] > 128, g = px[i * 4 + 1] > 128, b = px[i * 4 + 2] > 128; kind[i] = r && g && b ? 2 : r && !g ? (bareOK && px[i * 4 + 2] < 250 ? 0 : 1) : g ? 3 : 0; if (r && !g && !b) high++; }
      let found = 0; for (let i = 0; i < N * N; i++) { if (kind[i] !== 1 || seen[i]) continue; const st = [i]; seen[i] = 1; let n = 0, only = true; while (st.length) { const a = st.pop(); n++; for (const d of [-1, 1, -N, N, -N - 1, -N + 1, N - 1, N + 1]) { const q = a + d; if (q < 0 || q >= N * N) { only = false; continue; } if (kind[q] === 1) { if (!seen[q]) { seen[q] = 1; st.push(q); } } else if (kind[q] !== 2) only = false; } } if (only && !(bareOK && n < 3)) found += n; } return found; };
    const POSES = [['stand', 'lean', 'in', .02], ['reach', 'read', 'in', .15], ['pull', 'read', 'in', .45], ['carry', 'read', 'in', .75], ['read', 'read', 'hold', .5], ['lean', 'lean', 'hold', .5], ['dangle', 'dangle', 'hold', .5], ['climb', 'dangle', 'in', .6], ['readSit', 'readSit', 'hold', .5], ['squat', 'readSit', 'in', .55], ['eat', 'kiosk', 'hold', .3], ['eat2', 'kiosk', 'hold', .7], ['drink', 'fountain', 'hold', .5], ['stairsit', 'stairs', 'hold', .5], ['bedsit', 'sleep', 'in', .3], ['lying', 'sleep', 'hold', .5], ['toilet', 'bath', 'hold', .5], ['sink', 'sink', 'hold', .5], ['walk1', 'lean', 'walk', .31], ['walk2', 'lean', 'walk', .37], ['walk3', 'lean', 'walk', .43], ['throw', 'read', 'out', .5]];
    const PEOPLE = []; for (const fem of [0, 1]) for (const h of [1.55, 1.92]) for (const w of [.9, 1.2]) PEOPLE.push({ name: (fem ? 'F' : 'M') + ' ' + h + ' ' + w, h, w, look: { fem } });
    const seenHigh = {}; const table = {}, people = {};
    // the smock must not lie over the bare thigh beyond its hem: the thigh there is painted blue and looked at from the front,
    // once with the smock and once without it
    const painted2 = new Map(), none = new THREE.MeshBasicMaterial({ visible: false }), blue = (geo, BN) => { let c = painted2.get(geo); if (c) return c; const n = geo.attributes.position.count, col = new Float32Array(n * 3), P0 = geo.attributes.position, bi = geo.attributes.skinIndex, bw = geo.attributes.skinWeight;
      for (let v = 0; v < n; v++) { let best = 0, b = 0; for (let j = 0; j < 4; j++) { const w = bw.array[v * 4 + j]; if (w > best) { best = w; b = bi.array[v * 4 + j]; } } col.set([0, 1, 0], v * 3); }
      for (const g of geo.groups) if (g.materialIndex === 0 || g.materialIndex === 3) for (let k = g.start; k < g.start + g.count; k++) { const v = geo.index.array[k], y = P0.getY(v); let best = 0, b = 0; for (let j = 0; j < 4; j++) { const w = bw.array[v * 4 + j]; if (w > best) { best = w; b = bi.array[v * 4 + j]; } } const a = geo.attributes.color; if ([BN.LL, BN.LL + 1, BN.LR, BN.LR + 1].includes(b) && y < -.15 && y > -.26 && !(a.getZ(v) > .9 * a.getX(v))) col.set([0, 0, 1], v * 3); }
      for (const g of geo.groups) if (g.materialIndex === 1) for (let k = g.start; k < g.start + g.count; k++) col.set([1, 1, 1], geo.index.array[k] * 3);
      c = new THREE.BufferAttribute(col, 3); painted2.set(geo, c); return c; };
    const blues = () => { let n = 0; for (let i = 0; i < N * N; i++) if (px[i * 4 + 2] > 128 && px[i * 4] < 128 && px[i * 4 + 1] < 128) n++; return n; };
    let thighSeen = 0, thighCovered = 0; let total = 0, drawn = 0, missing = 0; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, 600);
    for (const P of PEOPLE) for (const [name, act, phase, u] of POSES) {
      const sh = NPCDev.show(act, phase, u, { h: P.h, w: P.w, look: P.look, toss: name === 'throw' }); s.x = sh.pos[0] + 1.5; s.z = sh.pos[2] + (sh.pos[2] < 0 ? .8 : -.8); s.y = sh.pos[1]; const c = NPCDev.cam; c.position.set(s.x, s.y + 1.62, s.z); c.rotation.set(0, Math.PI / 2, 0); c.updateMatrixWorld(true); B.npcRender(); B.npcRender();
      const q = NPCDev.body(); if (!q) { missing++; continue; } const m = q.mesh, geo = m.geometry, o = q.bones, keep = [m.parent, m.material, geo.attributes.color];
      geo.setAttribute('color', paint(geo, q.B)); const climbing = name === 'dangle' || name === 'climb'; bareOK = climbing; /* there the thigh is bare from a hand below the hip: the smock may frame it */ m.material = [mat, mat, mat, mat].map((x, i) => keep[1][i] && keep[1][i].visible === false ? keep[1][i] : x); scene.add(m);
      const cx = o[q.B.TOR * 16 + 12], cy = o[q.B.TOR * 16 + 13], cz = o[q.B.TOR * 16 + 14];
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + .1; cam.position.set(cx + Math.sin(a) * 3, cy + .75, cz + Math.cos(a) * 3); cam.lookAt(cx, cy, cz); ren.setRenderTarget(rt); ren.render(scene, cam); ren.readRenderTargetPixels(rt, 0, 0, N, N, px); high = 0; const n = spots(); drawn++; if (high && !climbing) seenHigh[name] = (seenHigh[name] || 0) + high; if (n) { table[name] = (table[name] || 0) + n; people[P.name] = (people[P.name] || 0) + n; total += n; } }
      if (name === 'dangle') { geo.setAttribute('color', keep[2]); geo.setAttribute('color', blue(geo, q.B)); const all = m.material, bare = all.map((x, i) => i === 1 ? none : x), t = o, b = q.B.TOR * 16, face = Math.atan2(-t[b + 8], -t[b + 10]);
        for (const turn of [-.5, 0, .5]) { const a = face + turn; cam.position.set(cx + Math.sin(a) * 3, cy + .9, cz + Math.cos(a) * 3); cam.lookAt(cx, cy - .2, cz); ren.setRenderTarget(rt); m.material = bare; ren.render(scene, cam); ren.readRenderTargetPixels(rt, 0, 0, N, N, px); const n0 = blues(); m.material = all; ren.render(scene, cam); ren.readRenderTargetPixels(rt, 0, 0, N, N, px); thighSeen += n0; thighCovered += Math.max(0, n0 - blues()); } }
      keep[0].add(m); m.material = keep[1]; geo.setAttribute('color', keep[2]); }
    ren.dispose(); NPCDev.clear(); window.__noRender = false; return { total, thighSeen, thighCovered, seenHigh, drawn, missing, table: Object.fromEntries(POSES.map(p => [p[0], table[p[0]] || 0])), people }; });
  ok('no skin shows through the smock (pixels of skin with cloth all round: 22 poses, 8 bodies, 8 sides)', sk.total === 0 && sk.missing === 0 && sk.drawn > 1000, JSON.stringify(sk));
  ok('the hem about a bare thigh is clean: the smock does not lie over the thigh beyond it (at the railing, 8 bodies, from the front; pixels)', sk.thighSeen > 1000 && sk.thighCovered < .02 * sk.thighSeen, sk.thighCovered + ' of ' + sk.thighSeen);
  ok('the thigh high up under the skirt is never seen (all poses but sitting at the railing, 8 bodies, 8 sides)', Object.keys(sk.seenHigh).length === 0, JSON.stringify(sk.seenHigh));
  // 4. cost of the people update, 6x slower CPU (3D drawing off: this sandbox draws in software)
  await E(() => { const B = BabelTests; if (window.NPCDev) NPCDev.clear(); B.teleport(B.BM.S(0), B.BM.S(0), 0, null, null); B.st.time = 360 + 1440 + 600; B.st.x = 20; B.st.z = -(B.railZ() + 1.2); B.NPC.dirty = true; });
  const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  const r2 = await E(async () => { const B = BabelTests, s = B.st; const ready = async () => { for (let i = 0; i < 400 && (B.EDGE.req || !B.EDGE.info); i++) await new Promise(r => setTimeout(r, 10)); }; window.__noRender = true; const t = [], t0 = s.time; for (let f = 0; f < 240; f++) { s.time = t0 + f / 60; if (f === 120) s.yaw += 2; if (window.NPCDev) { const cam = NPCDev.cam; cam.position.set(s.x, s.y + 1.62, s.z); cam.rotation.set(s.pitch, s.yaw, 0); } const a = performance.now(); B.npcRender(); t.push(performance.now() - a); }
    const full = []; for (let i = 0; i < 5; i++) { B.NPC.full = true; const a = performance.now(); B.npcRender(); full.push(performance.now() - a); }
    const tf = []; B.teleport(B.BM.S(0), B.BM.S(0), 0, null, t0); await ready(); s.x = 30; s.z = -(B.railZ() - 3); s.y = 1; for (let f = 0; f < 200; f++) { B.sim(1, 0, 0); if (window.NPCDev) { const cam = NPCDev.cam; cam.position.set(s.x, s.y + 1.62, s.z); cam.rotation.set(-1.0, s.yaw, 0); } const a = performance.now(); B.npcRender(); tf.push(performance.now() - a); }
    const fs_ = tf.slice(60).sort((a, b) => a - b), fall = { avg: +(fs_.reduce((a, b) => a + b, 0) / fs_.length).toFixed(2), p95: +fs_[Math.floor(fs_.length * 0.95)].toFixed(2), max: +fs_[fs_.length - 1].toFixed(2), floors: B.BM.sNum(s.floor) };
    window.__noRender = false; const srt = t.slice().sort((a, b) => a - b); return { avg: +(t.reduce((a, b) => a + b, 0) / t.length).toFixed(2), med: +srt[t.length >> 1].toFixed(2), p95: +srt[Math.floor(t.length * 0.95)].toFixed(2), max: +srt[t.length - 1].toFixed(2), rebuild: +full.sort((a, b) => a - b)[2].toFixed(1), drawn: B.NPC.count, falling: fall }; });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  out.push('INFO people update per frame, 6x slower CPU: ' + JSON.stringify(r2)); console.log(out[out.length - 1]);
  ok('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  fs.writeFileSync(path.join(__dirname, 'npc-results.txt'), out.join('\n') + '\n');
  await browser.close();
})();
