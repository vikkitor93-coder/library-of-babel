// =====================================================================
// the fast fall ("Speed up"): from terminal speed to the bottom of the library in seconds.
// The distance fallen grows first by ordinary doubling, then the number of digits of the speed doubles every 0.6 s, then the same
// backwards: the remaining height shrinks until the last floors go by and the fall ends standing on the ground of the chasm. The whole way he stays where he is over
// the ground: once he was steered over to a walkway for the last nine floors, and that went through the floors and railings of those nine.
// The floor is always exactly start floor minus distance fallen (or lowest floor plus what is left). For huge distances the digits
// below the leading ones come from a small seeded generator, so a stop is an ordinary place with a short recipe (kind 'd', fallPlace).
// While floors pass faster than the screen can show, the library is not drawn: a few flat walls carry streaks made from the far
// view's pictures of the real gallery, with a faded real floor going by now and then.
// =====================================================================
const FF = {
  on: false, k: 0, show: false, hold: 0, phase: 'acc', speed: 1, stats: null,
  V0: 40 / 4.3, DIGITS: 0.6, BRAKE: 0.36, NOMINAL: 29,      // floors/s at the start; seconds in which the digits of the speed double, and halve again
  seg: null, bottom: null, asking: null, ui: null, gl: null, gen: 0
};
const FF_L95 = Math.log10(95);
const ffCalm = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
// ---------- big whole numbers (digit arrays, base 95) ----------
function ffAddU(a, b) { if (a.length < b.length) { const t = a; a = b; b = t; } const out = new Uint8Array(a.length + 1); let c = 0; for (let i = 0; i < a.length; i++) { let v = a[i] + (i < b.length ? b[i] : 0) + c; c = v >= 95 ? 1 : 0; out[i] = v - c * 95; } out[a.length] = c; return BM.trim(out); }
function ffSubU(a, b) { const out = a.slice(); let br = 0; for (let i = 0; i < out.length; i++) { let v = out[i] - (i < b.length ? b[i] : 0) - br; br = v < 0 ? 1 : 0; out[i] = v + br * 95; } return BM.trim(out); }
function ffAdd(a, b) { if (a.neg === b.neg) return BM.sNorm({ neg: a.neg, d: ffAddU(a.d, b.d) }); const c = BM.cmpU(a.d, b.d); return BM.sNorm(c >= 0 ? { neg: a.neg, d: ffSubU(a.d, b.d) } : { neg: b.neg, d: ffSubU(b.d, a.d) }); }
const ffNeg = a => ({ neg: !a.neg && a.d.length > 0, d: a.d });
function ffLog(d) { const n = BM.tlen(d); if (n <= 6) return n ? Math.log10(BM.numOf(d.subarray(0, n))) : -Infinity; return Math.log10(BM.numOf(d.subarray(n - 6, n))) + (n - 6) * FF_L95; }
// an amount of floors: m x 95^e, the e digits below m from the seeded generator. Only whole numbers, so every device builds the same one
function ffDigits(e, m, sd) { const d = new Uint8Array(e + 8), rnd = BM.mulberry(sd); for (let i = 0; i < e; i++) d[i] = Math.floor(rnd() * 95); for (let i = e, v = m; v > 0; i++) { d[i] = v % 95; v = Math.floor(v / 95); } return { neg: false, d: BM.trim(d) }; }
function ffEncode(x) { if (x < 12) return { e: 0, m: Math.max(0, Math.round(Math.pow(10, x))) }; const y = x / FF_L95, e = Math.floor(y) - 3; return { e, m: Math.floor(Math.pow(95, y - e)) }; }
// ---------- the recipe ----------
// the lowest floor of the column of segment s
async function ffBottom(f, s) { const r = await call('goto', { f: plain(f), s: plain(s), side: 0, snapF: -1, snapS: 0 }); return BM.sNorm(r.f); }
async function fallPlace(b) {
  if (!(b.e >= 0 && b.e < 7e5 && b.m >= 0 && b.m < 2 ** 50)) throw new Error('this fall cannot be read');
  const q = await resolveRecipe(b.from), a = ffDigits(b.e, b.m, b.sd), floor = b.up ? ffAdd(await ffBottom(q.floor, q.seg), a) : ffAdd(q.floor, ffNeg(a));
  return { floor, seg: q.seg };
}
function ffRecipe(from, x, up, exact) { // from: recipe of the place the amount counts from (up: any place of the column); x: log10 of the amount, exact: the amount itself when small
  const q = exact != null ? { e: 0, m: Math.round(exact) } : ffEncode(x), sd = q.e ? (nextSeed() >>> 0) : 0;
  if (up) { let ds = 0, r = from; while (r.b.k === 'd' && r.b.up) { ds += r.ds || 0; r = r.b.from; } from = { b: r.b, df: r.df || 0, ds: (r.ds || 0) + ds }; }   // only the segment matters then: no chain of falls
  return { b: { k: 'd', from, sd, e: q.e, m: q.m, up: !!up }, df: 0, ds: 0 };
}
// ---------- the ground below, asked for in good time ----------
function ffAskBottom() {
  if (FF.seg === st.seg && (FF.bottom || FF.asking)) return; const seg = FF.seg = st.seg; FF.bottom = null;
  FF.asking = ffBottom(st.floor, seg).then(f => { if (FF.seg === seg) { FF.bottom = f; FF.asking = null; } }, e => { if (FF.seg === seg) { FF.asking = null; if (!e.cancelled) logError('Could not find the bottom of the library: ' + e.message); } });
}
// ---------- how long it still takes to the bottom ----------
// An ordinary fall: the height left at terminal speed, and before that the run-up. How many floors are left is worked out once, as soon as the lowest floor is known;
// after that only the floors that have gone by are taken off. With Speed up the whole way down is gone through once in advance (etaAhead), and then the seconds are taken off
// place, seg, n, lg, nF: where the floors were counted, how many there are below (or their log10), and the running number of the floor then; left: the end on the clock of the fast fall
const ETA = { place: -1, seg: null, n: 0, lg: 0, nF: 0, left: null, t: 0, q: -2, key: '\u2013', html: '\u2013', dial: null };
function ffGap(a, b) { // how many floors a lies above b. Only the top digits that make a difference are read, not a million of them. n: exact below 1e13, else Infinity; lg: log10
  const p = a.d, q = b.d, sum = a.neg !== b.neg, at = (d, i) => i < d.length ? d[i] : 0; let v = 0, i = Math.max(p.length, q.length) - 1;
  for (; i >= 0 && v < 1e13; i--) v = v * 95 + (sum ? at(p, i) + at(q, i) : a.neg ? at(q, i) - at(p, i) : at(p, i) - at(q, i));
  return { n: i < 0 ? v : Infinity, lg: Math.log10(Math.max(v, 1e-9)) + (i + 1) * FF_L95 };
}
function etaAhead() { // the seconds from here to the landing, on the clock of the fast fall
  const q = { phase: FF.phase, t: FF.t, v: FF.v, L: FF.L, D: FF.D, lD: FF.lD, r: FF.r, lr: FF.lr, Rn: FF.Rn, lR: FF.lR, anchored: true }, h = FF.speed / 60, end = 0.05 / G.floorH;
  for (let i = 0; i < 20000 && !(q.phase === 'dec' && q.r <= end); i++) ffMove(q, h);
  ETA.left = q.t;
}
function etaNow() { // [seconds, log10 of them] from here to the ground, or null when it is not known (yet)
  if (!pl.falling || pl.dead) return null;
  if (FF.on) { if (FF.phase === 'stop' || ETA.left == null) return null; const s = Math.max(0, ETA.left - FF.t) / FF.speed; return [s, Math.log10(s)]; }
  if (FF.bottom && FF.seg === st.seg && (ETA.place !== EDGE.place || ETA.seg !== st.seg)) { const g = ffGap(st.floor, FF.bottom); ETA.n = g.n; ETA.lg = g.lg; ETA.nF = EDGE.nF; ETA.place = EDGE.place; ETA.seg = st.seg; }
  if (ETA.place !== EDGE.place) return null;
  if (!isFinite(ETA.n)) return [Infinity, ETA.lg + Math.log10(G.floorH / PH.TERM)];
  const h = Math.max(0, (ETA.n + EDGE.nF - ETA.nF + (fallQ.shift || 0)) * G.floorH + st.y), v = Math.max(0, -pl.vy), g = PH.GRAV, t1 = Math.max(0, PH.TERM - v) / g, d1 = v * t1 + g * t1 * t1 / 2;
  const s = h <= d1 ? (Math.sqrt(v * v + 2 * g * h) - v) / g : t1 + (h - d1) / PH.TERM; return [s, Math.log10(s)];
}
function etaWords(e) { // [amount, unit]: 42 s, 2 min 10 s, 3 h 12 min, 5 days 4 h, about 4.2 years, about 4.20 x 10^12 years (as [mantissa, exponent] for the power)
  const s = Math.round(e[0]), two = (a, b, u, w) => a + ' ' + u + (b ? ' ' + b + ' ' + w : '');
  if (e[0] < 59.5) return [s + ' s', '']; if (e[0] < 3599.5) return [two(Math.floor(s / 60), s % 60, 'min', 's'), ''];
  const m = Math.round(e[0] / 60), h = Math.round(e[0] / 3600); if (m < 1440) return [two(Math.floor(m / 60), m % 60, 'h', 'min'), '']; if (h < 8766) return [two(Math.floor(h / 24), h % 24, h < 48 ? 'day' : 'days', 'h'), ''];
  const y = e[1] - Math.log10(31557600), v = Math.pow(10, y); if (y < 2) return [v.toFixed(1), 'years']; if (y < 6) { const r = Math.pow(10, Math.max(0, Math.floor(y) - 2)); return [(Math.round(v / r) * r).toLocaleString('en-US'), 'years']; }
  let x = Math.floor(y), q = Math.pow(10, y - x).toFixed(2); if (q === '10.00') { q = '1.00'; x++; } return [[q, BM.fmtInt(x)], 'years'];
}
function etaTick(dt) { // once every picture: the words are made anew when another whole second is left, for more than an hour four times a second, and put in only when they change
  const e = etaNow(), q = e ? e[0] < 3600 ? Math.round(e[0]) : -1 : -2; ETA.t += dt; if (q === ETA.q && (q >= 0 || ETA.t < 0.25)) return; ETA.t = 0; ETA.q = q;
  const w = e ? etaWords(e) : null, big = w && Array.isArray(w[0]), about = w && w[1] ? 'about ' : '', key = w ? about + (big ? w[0].join('^') : w[0]) + ' ' + w[1] : '\u2013'; if (key === ETA.key) return; ETA.key = key;
  ETA.html = w ? about + (big ? w[0][0] + '\u00d710<sup>' + w[0][1] + '</sup>' : w[0]) + (w[1] ? ' ' + w[1] : '') : key; ETA.dial = w ? [big ? w[0][0] + ' x 10^' + w[0][1] : w[0], w[1]] : null;
  for (const id of ['fallLeft', 'ffLeft']) { const el = $(id); if (el) el.innerHTML = ETA.html; }
}
// ---------- start, step, stop ----------
function ffStart() {
  if (FF.on || !pl.falling || !FF.bottom || FF.seg !== st.seg) return false;
  const shift = fallQ.shift || 0, S = shift ? BM.sAdd(st.floor, shift) : st.floor, B = FF.bottom, R = ffAdd(S, ffNeg(B));
  if (R.neg || R.d.length === 0) return false;
  const Rn = R.d.length <= 6 ? BM.numOf(R.d) : Infinity; if (Rn < 8) return false;
  const frac = Math.max(0, Math.min(0.99, st.y / G.floorH));
  Object.assign(FF, {
    on: true, show: false, phase: 'acc', gen: FF.gen + 1, t: 0, v: FF.V0, L: Math.log10(FF.V0), D: 0, lD: -Infinity, r: 0, lr: 0, S, B, Rn: isFinite(Rn) ? Rn + frac : Infinity, lR: ffLog(R.d), lS: ffLog(S.d), lB: ffLog(B.d),
    anchored: true, anchor: st.floor, pending: null, ready: null, blur: false, from: { b: st.recipe.b, df: (st.recipe.df || 0) + shift, ds: st.recipe.ds || 0 }, npcOff: NPC.off, seg: st.seg
  });
  NPC.off = true; NPC.dirty = true; pl.vx = pl.vz = 0; pl.chose = true; lensTo(1); ffTextures(); recEvent('fall', 'fast'); etaAhead(); ffUi(true); etaTick(0);
  return true;
}
function ffEnd(how) {
  if (!FF.on) return; FF.on = false; FF.gen++; FF.hold = 0; FF.show = false; FF.blur = false; NPC.off = FF.npcOff; NPC.dirty = true; if (STILL) STILL.kept = false; recEvent('fall', 'fast end ' + how); ffUi(false); updateHud(true);
}
// the exact floor now, and its recipe, for a stop while the library is not drawn
function ffPlaceNow() {
  if (FF.phase === 'acc') {
    const small = FF.D < 1e12, x = small ? Math.log10(Math.max(1, FF.D)) : FF.lD, rec = ffRecipe(FF.from, x, false, small ? Math.floor(FF.D) : null), a = ffDigits(rec.b.e, rec.b.m, rec.b.sd);
    return { f: ffAdd(FF.S, ffNeg(a)), rec };
  }
  const small = FF.r < 1e12, rec = ffRecipe(FF.from, small ? 0 : FF.lr, true, small ? Math.ceil(FF.r) : null), a = ffDigits(rec.b.e, rec.b.m, rec.b.sd);
  return { f: ffAdd(FF.B, a), rec };
}
// put the world at floor f (recipe rec) while he goes on falling. The edges are asked for first, so arriving does not wait
async function ffArrive(f, rec) { const s = st.seg, m = await call('edgeInfo', { f: plain(f), s: plain(s) }); return { f, s, rec, info: m.info }; }
function ffSet(p) { fallQ.shift = 0; setFallOffset(0); edgePrime(p.f, p.s, p.info); setPlace(p.f, p.s, p.rec); FF.anchored = true; FF.anchor = st.floor; }
function ffResume() { pl.vy = -PH.TERM; pl.vx = pl.vz = 0; pl.falling = true; pl.chose = true; }
function ffStop(then) { // 'Slow down' and the railing: back to an ordinary fall where he is
  if (!FF.on || FF.phase === 'stop' || FF.phase === 'land') { return false; }
  if (FF.anchored) { ffResume(); ffEnd('stop'); if (then) then(); return true; }
  const gen = FF.gen; FF.phase0 = FF.phase; let p; try { p = ffPlaceNow(); } catch (e) { logError('Slow down: ' + e.message); return false; }
  FF.phase = 'stop'; FF.stopT = 0; FF.stopL = FF.L; FF.arrived = null; FF.then = then;
  ffArrive(p.f, p.rec).then(a => { if (FF.gen === gen) FF.arrived = a; }, e => { if (FF.gen !== gen) return; FF.phase = FF.phase0; if (!e.cancelled) logError('Could not stop here: ' + e.message); });
  return true;
}
// the numbers of one step of h seconds, in q (FF, or a copy that runs ahead: etaAhead): the speed, what has been fallen or is left. Gives back how many floors he has come down
function ffMove(q, h) {
  q.t += h; let dy = 0;
  if (q.phase === 'acc') {
    let rate;                                                   // of L = log10 of the speed, per second
    if (q.L < 4.3) rate = Math.log10(2) / Math.max(0.25, 0.8 - 0.15 * q.t); else rate = q.L * Math.LN2 / FF.DIGITS;
    q.L += rate * h;
    if (q.D < 1e12) { q.v = Math.pow(10, q.L); const step = q.v * h; q.D += step; dy = step; q.lD = Math.log10(Math.max(1, q.D)); }
    else q.lD = Math.max(q.lD, q.L - Math.log10(Math.max(1, rate * Math.LN10)));
    const half = isFinite(q.Rn) ? q.D >= q.Rn / 2 : q.lD >= q.lR - 0.30103;
    if (half) {
      q.phase = 'dec';
      if (isFinite(q.Rn)) { q.D = Math.min(q.D, q.Rn / 2); dy = Math.min(dy, q.D); q.r = q.Rn - q.D; q.lr = Math.log10(q.r); }
      else { q.lr = q.lR - 0.30103; q.r = q.lr < 12 ? Math.pow(10, q.lr) : Infinity; }
      q.v = q.D < 1e12 ? q.v : Infinity;
    }
  } else if (q.phase === 'dec') {
    const k = 1.6, rateAt = lr => k / Math.LN10 + Math.max(0, lr - 4) * Math.LN2 / FF.BRAKE;
    if (q.r === Infinity || q.r > 1e4) {
      const rate = rateAt(q.lr); q.lr -= rate * h; if (q.lr < 4) q.lr = 4;
      q.r = q.lr < 12 ? Math.pow(10, q.lr) : Infinity; q.L = q.lr + Math.log10(rate * Math.LN10); q.v = q.L < 12 ? Math.pow(10, q.L) : Infinity;
    } else {
      const want = k * q.r + 0.8, was = isFinite(q.v) && q.v > 0 ? q.v : want; q.v = Math.min(want, was * Math.pow(2, h / 0.25));
      let step = Math.min(q.r, q.v * h); if (!q.anchored && q.r - step < 13) step = Math.max(0, q.r - 13);   // wait there for the place
      q.r -= step; dy = q.anchored ? step : 0; q.lr = Math.log10(Math.max(1, q.r)); q.L = Math.log10(Math.max(0.3, q.v));
    }
  }
  return dy;
}
function ffStep(dt) {
  if (!pl.falling || st.fly || ed.on || (!FF.anchored && st.floor !== FF.anchor) || st.seg !== FF.seg) { ffEnd('elsewhere'); return; }   // woke in a bed, teleported, ...
  pl.fallT += dt; pl.vx = pl.vz = 0; pl.vy = -PH.TERM;
  if (FF.phase === 'stop') return;                            // see ffStopping
  const was = FF.phase, dy = ffMove(FF, dt * FF.speed), H = G.floorH; if (FF.phase !== was) etaAhead();
  if (FF.phase === 'dec') { // the last floors are real again: the lowest floor and what is left above it
    if (!FF.anchored && !FF.pending && FF.r <= 90) { const gen = FF.gen; FF.pending = ffArrive(BM.sAdd(FF.B, 14), ffRecipe(FF.from, 0, true, 14)).then(a => { if (FF.gen === gen) FF.ready = a; }, e => { if (FF.gen === gen) { FF.pending = null; if (!e.cancelled) logError('Could not reach the bottom: ' + e.message); } }); }
    if (!FF.anchored && FF.ready && FF.r <= 14) { ffSet(FF.ready); st.y = (FF.r - 14) * H; FF.blur = false; }
  }
  // the real floors: move down, and end on the lowest one
  if (FF.anchored && !FF.blur) {
    st.y -= dy * H;
    if (FF.phase === 'dec' && FF.r <= 90) {
      const below = edgeScan(-1, 0); if (isFinite(below)) { const real = below + st.y / H; if (Math.abs(real - FF.r) < 3) FF.r = Math.max(0, real); }   // what the galleries themselves say
      if (FF.r <= 0.02 || (below === 0 && st.y <= 0.05)) ffLand();
    }
  }
}
function ffLand() {
  FF.phase = 'land'; st.y = 0.03; pl.vx = pl.vy = pl.vz = 0; pl.falling = false; pl.ground = true; pl.fallFrom = null; pl.fallT = 0; pl.settle = 20;
  if (fallQ.shift) { const k = fallQ.shift; fallQ.shift = 0; setFallOffset(0); stepPlace(k, 0); }
  ffEnd('bottom'); ensureSafe(); toast('You reached the bottom of the library.', 4000);
}
// stopping: the numbers hold, the speed runs down, then the place appears. Also with a panel open, when the fall itself rests
function ffStopping(dt) {
  FF.stopT += dt; const u = Math.min(1, FF.stopT / 0.7); FF.L = FF.stopL + (Math.log10(FF.V0) - FF.stopL) * u * (2 - u);
  if (FF.arrived && u >= 1) { ffSet(FF.arrived); st.y = G.floorH * 0.5; ffResume(); const then = FF.then; ffEnd('stop'); if (then) then(); }
}
// once every picture, before it is drawn
function ffTick(dt) {
  const term = pl.falling && !st.fly && !ed.on && !pl.dead && -pl.vy >= PH.TERM - 0.5;
  if (!FF.on) {
    FF.hold = term ? FF.hold + dt : 0;
    if (pl.falling && pl.fallT > 0.25 && !st.fly && !ed.on && !pl.dead) ffAskBottom();      // for the time to the bottom, and for the button
    const show = FF.hold >= 3 && !!FF.bottom && FF.seg === st.seg && !sheetOpen() && edgeScan(-1, 0) > (FF.show ? 10 : 30);   // never for only a moment: it comes with a couple of seconds left to press it
    if (show !== FF.show) { FF.show = show; if (show) ffPictures(); ffUi(false); }
    if (FF.hold > 3.3) ffTextures(true);     // one piece of the streaks' preparation at a time, before it is wanted
  } else {
    if (!pl.falling) { ffEnd('elsewhere'); return; }
    if (sheetOpen() && !FF.anchored && FF.phase !== 'stop') ffStop();   // the map, the menu: they speak of the floor where he is
    if (FF.phase === 'stop') { ffStopping(dt); if (!FF.on) return; }
    const fpsNow = fps > 5 ? fps : 30, limit = Math.max(10, Math.min(22, fpsNow / 3));
    if (!FF.blur && FF.phase !== 'stop' && FF.v > limit && (FF.phase === 'acc' || FF.r > 20)) { if (ffTextures()) { FF.blur = true; FF.anchored = false; fallQ.shift = 0; setFallOffset(0); FF.anchor = st.floor; FF.flashT = 0.7; } }
    ffUi(true);
  }
  etaTick(dt);
  FF.k = Math.max(0, Math.min(1, FF.k + (FF.on && FF.blur && !(FF.phase === 'stop' && FF.arrived && FF.stopT > 0.45) ? dt / 0.4 : -dt / 0.3)));
  if (FF.on && audio && audio.g) { const s = ffStrength(); soundRamp(audio.g, T.sound ? SND_WIND * (1 + 0.5 * s) : 0); audio.f.frequency.value = 1200 + 1400 * s; }
}
const ffStrength = () => FF.on ? Math.max(0, Math.min(1, (FF.L - 1) / 3.5)) : 0;
// ---------- the streaks ----------
// Pictures of the real gallery (FAR.pics: rest area, shelf bay, railing, in plain light) are read back once, then turned into small textures.
function ffPictures() { if (!FF.raw) FF.raw = {}; FF.raw.want = ['rest', 'bay', 'rail'].filter(k => !FF.raw[k]); FF.made = false; }
function ffTextures(step) { // step: do one piece only. true: the textures are ready
  if (FF.made) return true; if (!FF.gl) return false; if (!FF.raw) ffPictures();
  while (FF.raw.want.length) {
    const k = FF.raw.want.shift(), rt = !SAFE.on && FAR.pics && FAR.pics[k];
    if (rt) { const w = rt.width, h = rt.height, a = new Uint8Array(w * h * 4); try { renderer.readRenderTargetPixels(rt, 0, 0, w, h, a); FF.raw[k] = { w, h, a }; } catch (e) { safeLog('fall: ' + e.message); } }
    if (step) return false;
  }
  ffPaint(); FF.made = true; return true;
}
function ffColumn(pic, u, light) { // the mean of one column of a picture: [r, g, b, share covered], linear light
  if (!pic) return [0.55 * light[0], 0.5 * light[1], 0.44 * light[2], 0.6];
  const x = Math.max(0, Math.min(pic.w - 1, Math.floor(u * pic.w))); let r = 0, g = 0, b = 0, n = 0, c = 0;
  for (let y = 1; y < pic.h; y += 4) { const i = (y * pic.w + x) * 4, a = pic.a[i + 3] / 255; c++; if (a < 0.02) continue; const k = 2 / (a * a * 65025); r += pic.a[i] * pic.a[i] * k * a; g += pic.a[i + 1] * pic.a[i + 1] * k * a; b += pic.a[i + 2] * pic.a[i + 2] * k * a; n += a; }
  return n ? [r / n * light[0], g / n * light[1], b / n * light[2], n / c] : [0, 0, 0, 0];
}
function ffPaint() {
  const U = LK.U, day = U.uDay.value, night = U.uNight.value, lamp = U.uLampC.value[0], light = [day.x + night.x * 0.75, day.y + night.y * 0.75, day.z + night.z * 0.75];
  const lay = FAR.lay, L = G.segLen, H = G.floorH, shX0 = lay ? lay.shX0 : 3.3, shX1 = lay ? lay.shX1 : L - 0.1, raw = FF.raw || {};
  const dusk = 1 - Math.max(0, Math.min(1, U.uGS.value.w)), tone = c => { const l = 0.3 * c[0] + 0.5 * c[1] + 0.2 * c[2], k = 0.75 * dusk * Math.max(0, 1 - 2.5 * Math.max(0, c[0] - c[2])); return [c[0] * (1 - k) + l * 0.55 * k * 1.5, c[1] * (1 - k) + l * 0.85 * k * 1.5, c[2] * (1 - k) + l * 2.1 * k * 1.5]; };   // at night all is bluish, but not the lamp light
  const W = 512, R = 256, wall = new Uint8Array(W * R * 4), rail = new Uint8Array(W * R * 4), flat = new Uint8Array(W * 64 * 4), rnd = BM.mulberry(4177), calm = ffCalm(), sq = v => Math.max(0, Math.min(255, Math.round(Math.sqrt(Math.max(0, v)) * 255)));
  const books = [[0.16, 0.05, 0.035], [0.05, 0.08, 0.05], [0.04, 0.05, 0.11], [0.2, 0.12, 0.05], [0.09, 0.055, 0.03], [0.3, 0.24, 0.16], [0.025, 0.022, 0.02]];
  const noise = n => { const p = []; for (let i = 0; i < n; i++) p.push(rnd() * 2 - 1); return y => { const t = y / R * n, i = Math.floor(t), f = (1 - Math.cos((t - i) * Math.PI)) / 2; return p[i % n] * (1 - f) + p[(i + 1) % n] * f; }; };
  const mean = [0, 0, 0]; let bk = books[0], bkk = 1, left = 0, soft = 0;
  for (let x = 0; x < W; x++) {
    const m = (x + 0.5) / W * L, shelf = m > shX0 && m < shX1;
    let c;
    if (shelf) { // runs of bindings between the uprights of the bays
      const bay = (m - shX0) % 3.048, q = ffColumn(raw.bay, bay / 3.048, light); if (--left < 0) { bk = books[Math.floor(rnd() * books.length)]; bkk = 0.45 + rnd() * 1.1; left = 1 + Math.floor(rnd() * 4); } soft = 0.6 * soft + 0.4 * (rnd() - 0.5);
      c = [0, 1, 2].map(i => bay < 0.13 ? q[i] * 0.95 + 0.2 * light[i] : (q[i] * 0.2 + bk[i] * bkk * light[i] * 0.95) * (1 + soft) + 0.17 * light[i]); }      // with the white of the floor edges mixed in
    else { const u = ((m > L / 2 ? m - L : m) - (-0.2)) / 3.65, q = ffColumn(raw.rest, Math.max(0, Math.min(0.999, u)), light); const open = 1 - q[3]; c = [0, 1, 2].map(i => q[i] * q[3] + [0.07, 0.055, 0.045][i] * open * light[i]); const d = Math.abs((m > L / 2 ? m - L : m) - 1.6) / 1.9, g = 1 / (1 + d * d * d * d * 0.2), lc = [lamp.x, lamp.y, lamp.z], warm = [1, 0.86, 0.6]; c = c.map((v, i) => v * (1 + 0.35 * g) + lc[i] * g * 0.7 + day.getComponent(i) * warm[i] * g * 0.45); }      // the rest areas stand one above the other: a column of light
    c = tone(c); if (!shelf) { const d = Math.abs((m > L / 2 ? m - L : m) - 1.6) / 2.4, g = dusk / (1 + d * d * d * d); c = [c[0] + 0.22 * g, c[1] + 0.13 * g, c[2] + 0.04 * g]; }
    for (let i = 0; i < 3; i++) mean[i] += c[i] / W;
    const a = noise(8), b = noise(16), amp = (shelf ? 0.5 + 0.35 * dusk : 0.18) * (calm ? 0.45 : 1);
    for (let y = 0; y < R; y++) { const k = 1 + amp * (0.7 * a(y) + 0.45 * b(y)), i = (y * W + x) * 4; wall[i] = sq(c[0] * k); wall[i + 1] = sq(c[1] * k); wall[i + 2] = sq(c[2] * k); wall[i + 3] = 255; }
  }
  for (let x = 0; x < W; x++) { // the railing: uprights give lines, floor edges and rails an even veil
    const q = ffColumn(raw.rail, (x + 0.5) / W, light), tc = tone([q[0] * 1.15 + 0.06 * light[0], q[1] * 1.15 + 0.06 * light[1], q[2] * 1.15 + 0.06 * light[2]]), alpha = Math.max(0.1, Math.min(0.75, q[3] * 2.4 / H * 1.9)), a = noise(8), amp = calm ? 0.12 : 0.28;
    for (let y = 0; y < R; y++) { const k = 1 + amp * a(y), i = (y * W + x) * 4; rail[i] = sq(tc[0] * k); rail[i + 1] = sq(tc[1] * k); rail[i + 2] = sq(tc[2] * k); rail[i + 3] = Math.round(alpha * 255 * Math.min(1, k)); }
  }
  // one real floor, to flash past: the floor edge, shelves with their books, the rest area
  for (let y = 0; y < 64; y++) { const m2 = y / 64 * H; let spine = [0.1, 0.05, 0.03], left = 0;
    for (let x = 0; x < W; x++) { const m = (x + 0.5) / W * L, i = (y * W + x) * 4; let c, alpha = 1;
      const pick = (p, u) => { if (!p) return [0.5, 0.45, 0.4, 1]; const px = Math.max(0, Math.min(p.w - 1, Math.floor(u * p.w))), py = Math.max(0, Math.min(p.h - 1, Math.floor(m2 / (H - 0.3) * p.h))), j = (py * p.w + px) * 4, a = p.a[j + 3] / 255; if (a < 0.02) return [0.03, 0.025, 0.02, 0]; const k = 2 / (a * a * 65025); return [p.a[j] * p.a[j] * k, p.a[j + 1] * p.a[j + 1] * k, p.a[j + 2] * p.a[j + 2] * k, a]; };
      if (m2 > H - 0.3) c = m2 > H - 0.08 || m2 < H - 0.22 ? [0.8, 0.78, 0.72] : [0.3, 0.22, 0.12];
      else if (m > shX0 && m < shX1) { if (--left < 0) { const bk = books[Math.floor(rnd() * books.length)], k = 0.7 + rnd() * 0.7; spine = bk.map(v => v * k); left = 1; } c = ((m2 - 0.1) % 0.457 + 0.457) % 0.457 < 0.33 && m2 > 0.1 && m2 < 3.75 ? spine : pick(raw.bay, ((m - shX0) % 3.048) / 3.048); }
      else { const u = ((m > L / 2 ? m - L : m) + 0.2) / 3.65; c = u >= 0 && u < 1 ? pick(raw.rest, u) : [0.4, 0.37, 0.33]; }
      const t = tone([c[0] * light[0], c[1] * light[1], c[2] * light[2]]); flat[i] = sq(t[0]); flat[i + 1] = sq(t[1]); flat[i + 2] = sq(t[2]); flat[i + 3] = Math.round(alpha * 255);
    }
  }
  const g = FF.gl; FF.haze = new THREE.Color(Math.sqrt(mean[0] * 0.8), Math.sqrt(mean[1] * 0.8), Math.sqrt(mean[2] * 0.8));
  for (const [t, a] of [[g.wall, wall], [g.rail, rail], [g.flat, flat]]) { t.image.data.set(a); t.needsUpdate = true; if (renderer.initTexture) renderer.initTexture(t); }
}
// the few surfaces, made at the start so that their one shader is prepared with all others (start.js: warmList)
function ffInit() {
  if (FF.gl || typeof THREE === 'undefined' || !scene) return;
  const tex = (w, h) => { const t = new THREE.DataTexture(new Uint8Array(w * h * 4), w, h, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; };
  const g = FF.gl = { group: new THREE.Group(), wall: tex(512, 256), rail: tex(512, 256), flat: tex(512, 64) };
  const geo = (width, ylo, yhi, ny, period, fade, vscale) => { // a long upright strip, u in periods, v in metres (or once over its height), fading into the depth
    const nx = 10, pos = [], uv = [], col = [], idx = [];
    for (let j = 0; j <= ny; j++) { const t = j / ny * 2 - 1, y = fade ? Math.sign(t) * t * t * yhi : ylo + (yhi - ylo) * j / ny;
      for (let i = 0; i <= nx; i++) { const x = (i / nx - 0.5) * width; pos.push(x, y, 0); uv.push(x / period, vscale ? (y - ylo) / vscale : y); col.push(1, 1, 1, fade ? Math.exp(-Math.abs(y) / 130) * Math.exp(-Math.max(0, Math.abs(x) - 60) / 90) : Math.exp(-Math.max(0, Math.abs(x) - 30) / 60)); } }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, a + 1, b + 1, a, b + 1, b); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); q.setIndex(idx); return q;
  };
  const mat = t => new THREE.MeshBasicMaterial({ map: t, vertexColors: true, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const mesh = (q, m, order) => { const o = new THREE.Mesh(q, m); o.frustumCulled = false; o.renderOrder = order; o.raycast = () => { }; g.group.add(o); return o; };
  const L = G.segLen, H = G.floorH, gw = geo(640, -320, 320, 24, L, true), gr = geo(640, -320, 320, 24, 16, true), gf = geo(640, 0, H, 1, L, false, H), mw = mat(g.wall), mr = mat(g.rail), mf = mat(g.flat);
  g.walls = [mesh(gw, mw, 1), mesh(gw, mw, 1)]; g.rails = [mesh(gr, mr, 3), mesh(gr, mr, 3)]; g.flats = [mesh(gf, mf, 2), mesh(gf, mf, 2)]; g.group.visible = false; scene.add(g.group);
}
function ffDraw(dt) { // over (or instead of) the library's picture, straight to the screen: four walls, at most two more with a floor on them
  const g = FF.gl; if (!g || !FF.made || !camera) return false; const now = performance.now(), d = Math.min(0.1, (now - (FF.drawn || now)) / 1000); FF.drawn = now;
  const full = FF.k >= 1, calm = ffCalm(), s = ffStrength(), L = G.segLen;
  if (full) camera.position.set(st.x, st.y + pl.eye, st.z), camera.rotation.set(st.pitch, st.yaw, 0);
  const fov = T.fov + (calm ? 0 : 15 * s); if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  const len = 30 + 400 * s * s, v = Math.min(0.03, d * (0.6 + 1.5 * s) * (calm ? 0.4 : 1));                  // never more than a small part of a streak per picture: nothing seems to run backwards
  FF.scroll = ((FF.scroll || 0) + v) % 1; FF.flashT = (FF.flashT || 0) - d;
  g.wall.repeat.set(1, 1 / len); g.wall.offset.set(0, -FF.scroll); g.rail.repeat.set(1, 1.7 / len); g.rail.offset.set(0.31, -((FF.scroll * 2) % 1));
  const cy = camera.position.y, x0 = Math.round(camera.position.x / L) * L, x1 = Math.round(camera.position.x / 16) * 16;
  for (let i = 0; i < 2; i++) { const sg = i ? 1 : -1; g.walls[i].position.set(x0, cy, sg * wallZ()); g.rails[i].position.set(x1, cy, sg * railZ()); }
  const flash = !calm && FF.on && FF.phase !== 'stop' && FF.flashT < 0.4 && FF.flashT > 0; if (FF.flashT <= 0) FF.flashT = 1.3;
  for (let i = 0; i < 2; i++) { const sg = i ? 1 : -1, m = g.flats[i]; m.visible = flash; if (flash) { const u = 1 - FF.flashT / 0.4; m.position.set(x0, cy - 26 + 50 * u, sg * (wallZ() - 0.05)); m.material.opacity = 0.85 * Math.sin(Math.PI * u) * FF.k; } }
  g.walls[0].material.opacity = g.rails[0].material.opacity = FF.k;
  const ac = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(null);
  if (full) { renderer.setClearColor(FF.haze, 1); renderer.clear(true, true, true); }
  camera.updateMatrixWorld(); g.group.visible = true; g.group.updateMatrixWorld(true); renderer.render(g.group, camera); g.group.visible = false; const calls = renderer.info.render.calls, tris = renderer.info.render.triangles;
  if (full && WT.g && WT.g.visible) renderer.render(WT.g, camera);      // the watch in your hand, in immersive mode: over the streaks there was only the print of its dial
  renderer.autoClear = ac;
  FF.stats = { calls, tris };
  if (full) { LK.stats = { calls: FF.stats.calls, tris: FF.stats.tris, kind: 'blur' }; if (STILL) STILL.kept = false; }
  return true;
}
// ---------- on the screen ----------
function ffSci(sign, x, html) { // sign x 10^x
  if (x === -Infinity) return '0'; const neg = sign < 0 ? '\u2212' : '';
  if (x < 9) return neg + Math.round(Math.pow(10, x)).toLocaleString('en-US');
  let e = Math.floor(x), m = Math.pow(10, x - e).toFixed(2); if (m === '10.00') { m = '1.00'; e++; }
  return neg + m + '\u00d710' + (html ? '<sup>' + BM.fmtInt(e) + '</sup>' : '^' + BM.fmtInt(e));
}
function ffSum(sa, a, sb, b) { // sa 10^a + sb 10^b as [sign, log10]
  if (b > a) { const s = sa, x = a; sa = sb; a = b; sb = s; b = x; }
  if (a === -Infinity) return [1, -Infinity]; if (a - b > 16) return [sa, a]; const m = sa + sb * Math.pow(10, b - a); return m === 0 ? [1, -Infinity] : [Math.sign(m), a + Math.log10(Math.abs(m))];
}
function ffSpeedText(L) { // L: log10 of floors per second
  const ms = L + Math.log10(G.floorH), num = v => v < 100 ? v.toFixed(v < 10 ? 1 : 0) : Math.round(v).toLocaleString('en-US');
  if (ms < Math.log10(343)) return [num(Math.pow(10, ms) * 3.6), 'km/h'];
  if (ms < Math.log10(299792458)) return [num(Math.pow(10, ms) / 343), '\u00d7 sound'];
  const c = ms - Math.log10(299792458); if (c < 6) return [num(Math.pow(10, c)), '\u00d7 light'];
  return ['10<sup>' + BM.fmtInt(Math.floor(c)) + '</sup>', '\u00d7 light'];
}
function ffNumbers() { // floor now, floors passed, how far down on a scale of digits
  const out = {}, sgn = s => s.neg ? -1 : 1; let lD, floor;
  if (FF.phase === 'acc' || (FF.phase === 'stop' && FF.phase0 === 'acc')) {
    const small = FF.D < 1e12; lD = small ? (FF.D >= 1 ? Math.log10(Math.floor(FF.D)) : -Infinity) : FF.lD;
    if (small && BM.isSmall(FF.S)) floor = (BM.sNum(FF.S) - Math.floor(FF.D)).toLocaleString('en-US').replace('-', '\u2212'); else { const [s, x] = ffSum(sgn(FF.S), FF.lS, -1, lD); floor = ffSci(s, x, true); }
    out.depth = 0.5 * Math.log1p(Math.max(0, lD)) / Math.log1p(FF.lR);
  } else {
    const small = FF.r < 1e12, lr = small ? (FF.r >= 1 ? Math.log10(Math.ceil(FF.r)) : -Infinity) : FF.lr;
    lD = isFinite(FF.Rn) ? Math.log10(Math.max(1, Math.floor(FF.Rn - FF.r))) : ffSum(1, FF.lR, -1, lr)[1];
    const [s, x] = ffSum(sgn(FF.B), FF.lB, 1, lr); floor = x < 9 ? (BM.sNum(FF.B) + Math.ceil(FF.r)).toLocaleString('en-US').replace('-', '\u2212') : ffSci(s, x, true);
    out.depth = 1 - 0.5 * Math.log1p(Math.max(0, lr)) / Math.log1p(FF.lR);
  }
  out.floor = floor; out.passed = ffSci(1, lD, true); return out;
}
function ffUiMake() {
  if (FF.ui) return FF.ui;
  const css = document.createElement('style');
  css.textContent = '#ffGo,#ffSlow{grid-column:3;transition:opacity .8s}#fallBox #ffGo{color:#1c140a;background:radial-gradient(circle at 40% 0,#fbe9c4,#dcb676 60%,#b98d50);border-color:#fff0cf}' +
    '#ffPanel{font-variant-numeric:tabular-nums}#ffPanel b{font-weight:600;font-size:15px}#ffPanel sup{font-size:max(9px,.75em);line-height:0}#ffPanel .f{display:none}@media (min-width:700px){#ffPanel .f{display:inline}}#ffBar{height:3px;margin-top:2px;background:rgba(201,160,99,.3)}#ffBar i{display:block;height:100%;width:0;background:#dcb676}' +
    'body.fastfall #fallInfo,body.fastfall #ctrl,body.fastfall #aim,body.fastfall #cross,body.fastfall #hint{display:none!important}';
  document.head.appendChild(css);
  const box = $('fallBox'), mk = (tag, id, cls) => { const e = document.createElement(tag); e.id = id; e.className = cls; if (tag === 'button') e.type = 'button'; return e; };
  const panel = mk('div', 'ffPanel', 'enamel hidden'), go = mk('button', 'ffGo', 'enamel hidden'), slow = mk('button', 'ffSlow', 'enamel hidden');
  // one line: the floor itself runs on the sign at the top left, so a narrow screen leaves it out here
  panel.innerHTML = '<div><b id="ffSpeed"></b> <span id="ffUnit"></span><span class="f"> \u00b7 floor <span id="ffFloor"></span></span> \u00b7 passed <span id="ffPassed"></span> \u00b7 <span id="ffTime"></span></div><div class="left">To the bottom: <span id="ffLeft">' + ETA.html + '</span></div><div id="ffBar" role="img" aria-label="Depth, on a scale of digits"><i></i></div>';
  go.innerHTML = 'Speed up<kbd>F</kbd>'; slow.textContent = 'Slow down';
  box.prepend(panel, slow); box.append(go);   // Speed up comes last: when it fades in, no other button moves
  go.onclick = () => ffStart(); slow.onclick = () => ffStop();
  return FF.ui = { panel, go, slow, bar: panel.querySelector('#ffBar i'), at: 0 };
}
function ffUi(updating) {
  const u = ffUiMake(), on = FF.on, sheet = sheetOpen();
  document.body.classList.toggle('fastfall', on);
  const show = FF.show && !on && !sheet;
  if (show && u.go.classList.contains('hidden')) { u.go.style.opacity = 0; u.go.classList.remove('hidden'); void u.go.offsetWidth; u.go.style.opacity = 1; } else if (!show) u.go.classList.add('hidden');
  u.panel.classList.toggle('hidden', !on || sheet); u.slow.classList.toggle('hidden', !on || sheet || FF.phase === 'stop');
  if (!on) return; const now = performance.now(); if (now - u.at < 90 && updating) return; u.at = now;
  const [n, unit] = ffSpeedText(FF.L), q = ffNumbers();
  $('ffSpeed').innerHTML = n; $('ffUnit').textContent = unit; $('ffFloor').innerHTML = q.floor; $('ffPassed').innerHTML = q.passed; $('ffTime').textContent = Math.round(FF.t / FF.speed) + ' s';
  u.bar.style.width = (100 * Math.max(0, Math.min(1, q.depth))).toFixed(1) + '%';
  const el = $('wLine'); if (el && el.firstElementChild) { el.firstElementChild.innerHTML = q.floor; el.classList.toggle('long', el.firstElementChild.textContent.length > 9); }   // a long number gets a line of its own
}
window.addEventListener('keydown', e => { // F, or Space while the button shows: speed up. Before the other keys, so that Space does not also catch the railing
  const k = e.key.toLowerCase(); if (e.repeat || (k !== 'f' && k !== ' ') || !FF.show || FF.on || sheetOpen() || ed.on || (e.target.matches && e.target.matches('input,textarea,select'))) return;
  if (ffStart()) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);
// for the watch of immersive mode (its crown) and other clocks: the state (on, show, L = log10 of floors a second) and start / stop. In every page
window.BabelFall = Object.assign(FF, { start: () => ffStart(), stop: () => ffStop() });
/*@dev*/
// dev: a fall already at terminal speed, and how long the way down takes
function ffDevFall() {
  closeSheet('dev'); teleport(st.floor, st.seg, 0, st.recipe, null); st.x = 20; st.z = -(railZ() - 2); st.y = 2; st.yaw = Math.PI; st.pitch = -0.35;
  pl.vy = -PH.TERM; pl.falling = true; pl.chose = true; pl.onRail = true; pl.settle = 0; pl.ground = false; pl.fallT = 4; pl.fallFrom = { floor: st.floor, seg: st.seg, recipe: st.recipe, side: 0 };
}
// dev: the lowest floor of this column of galleries, or so many floors above it, falling (fast: with Speed up). off: metres from the railing, out over the chasm
async function ffDevBottom(up, fast, off) {
  closeSheet('dev'); settleAnchor(); const s = st.seg, side = sideOf(st.z), rec = st.recipe, B = await ffBottom(st.floor, s); if (st.seg !== s) return false;
  teleport(BM.sAdd(B, up || 0), s, side, ffRecipe(rec, 0, true, up || 0), null); const sg = side ? 1 : -1; st.x = 20; st.yaw = side ? 0 : Math.PI;
  if (!up) { st.z = sg * (railZ() + 1.2); st.y = 0.03; st.pitch = -0.2; ensureSafe(); toast('The lowest floor.'); return true; }
  for (let i = 0; i < 100 && !edgeReady(); i++) await new Promise(r => setTimeout(r, 30));   // where the library ends must be known, or he waits in the air
  st.z = sg * (railZ() - (off || 2)); st.y = 2; st.pitch = -0.6; Object.assign(pl, { vx: 0, vy: -PH.TERM, vz: 0, falling: true, chose: true, onRail: true, settle: 0, ground: false, fallT: 4, fallFrom: { floor: st.floor, seg: st.seg, recipe: st.recipe, side } });
  if (fast) { FF.seg = st.seg; FF.bottom = B; FF.asking = null; ffStart(); } return true;
}
{
  const body = document.querySelector('#dev .sh-body');
  if (body) {
    const card = document.createElement('div'); card.className = 'card';
    card.innerHTML = '<b>Falling</b><div class="row"><button type="button" id="dFall">Fall at terminal speed</button><button type="button" id="dFall40">Fall to the bottom, last 40 floors</button><button type="button" id="dFall40f">The same with Speed up</button><button type="button" id="dLowest">To the lowest floor</button></div><label>Time to the bottom from the middle, seconds<input type="range" id="dFallT" min="8" max="90" step="1" value="' + FF.NOMINAL + '"><span id="dFallTv">' + FF.NOMINAL + '</span></label>';
    body.insertBefore(card, body.firstElementChild);
    card.querySelector('#dFall').onclick = ffDevFall; const go = (id, up, fast) => { card.querySelector(id).onclick = () => ffDevBottom(up, fast).catch(e => { if (!e.cancelled) logError('The lowest floor: ' + e.message); }); }; go('#dFall40', 40); go('#dFall40f', 40, true); go('#dLowest', 0);
    card.querySelector('#dFallT').oninput = e => { FF.speed = FF.NOMINAL / +e.target.value; card.querySelector('#dFallTv').textContent = e.target.value; };
  }
}
Object.assign(window.BabelFall, { eta: Object.assign(ETA, { tick: fresh => { ETA.q = null; if (fresh) ETA.place = -1; etaTick(0); }, now: etaNow }), devFall: ffDevFall, devBottom: ffDevBottom, step: ffStep, place: fallPlace, resolve: resolveRecipe });   // dev helpers only in the dev page
/*@/dev*/
