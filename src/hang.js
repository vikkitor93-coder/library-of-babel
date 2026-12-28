// =====================================================================
// How it hangs: the last step before a picture goes on the wall (the sheet paintGal of paint.js). The real frame on the lobby's own wall, with its light, its mat and its plate, and
// in it the picture as it will hang, moving if it is a GIF. There one sets its place, its size, the frame and the mat. Away from the lobby the same frame is drawn flat in the sheet.
//   What is cut is cut before the letters are made: a photo or a GIF is turned into letters anew for the final cut, so its book holds what hangs, letter for letter. A drawing, a pasted
//   picture or the picture of a book is letters already: of it whole pages are taken, moved by whole letters, and the book of those is found. Left whole, it hangs with its own book.
//   A black mat round a picture is made of letters, too, and stands in the book. Only the frame's own look (its shape, the narrow edge) goes beside the letters (wallStyle, lobby-wall.js).
// While a finger drags, the source itself is shown in the greys its letters would have, on a small picture; the letters follow when the hand rests.
//   src.pic: { kind: 'picture', n (frames), nx, ny (pages it has now), canvas(k), light(k), Q, kit(), base: { w, h, M }, times, keep() }   base: what of the picture is wanted, M: its spots -> the picture's
//            { kind: 'letters', n, nx, ny, at(k, x, y) -> 0..94, times }
//   src.build({ gx, gy, frames }) -> the same kind of src for the final letters
// =====================================================================
const HV = { on: false, src: null, pic: null, S: null, wall: false, i: 4, draft: null, ver: 0, made: null, still: null, shots: [], toned: new Map(), live: null, sharp: null, tex: {}, mesh: null, size: '', shot: 0, dirty: false, raf: 0, back: null, px: 300, hold: null, t: { drag: 0, sharp: 0 } };
const HVPAGES = 410, hvLP = () => BabelLetters, hvRest = () => new Promise(r => setTimeout(r, 0));
const hvJoin = (M, A) => M ? [M[0] * A[0] + M[1] * A[2], M[0] * A[1] + M[1] * A[3], M[2] * A[0] + M[3] * A[2], M[2] * A[1] + M[3] * A[3], M[0] * A[4] + M[1] * A[5] + M[4], M[2] * A[4] + M[3] * A[5] + M[5]] : A;
// what of a picture is wanted: all of it, or, once it was placed by hand on its pages (Position), those pages
function hvBase(w, h, pos, nx, ny) { const plain = !pos.x && !pos.y && pos.zoom === 1 && !pos.fill && !pos.turn && !pos.quarter && !pos.mirror && (pos.shape || 2) === 2; return plain ? { w, h, M: null } : { w: nx * 640, h: ny * 640, M: hvLP().lay(w, h, Object.assign({ nx, ny }, pos)).at }; }

// ---------- the plan: from what was set to pages, places and the frame ----------
const hvSize = () => { const p = HV.pic, q = p.kind === 'picture' && HV.S.quarter & 1; return p.kind === 'letters' ? [p.nx, p.ny] : q ? [p.base.h, p.base.w] : [p.base.w, p.base.h]; };
const hvFull = () => { const [w, h] = hvSize(); return Math.max(w / h, h / w); };   // how much larger than "whole" it is when it fills a square
function hvGrids() { // its own shape in pages, and how many pages each way a square frame gets
  const p = HV.pic, [w, h] = hvSize(), max = HV.src.max || 400; if (p.kind === 'letters') return { own: [p.nx, p.ny], n: Math.max(p.nx, p.ny) };
  // the pages it was given if they have its shape, else the fewest from there on that come close to it, as far as the wall and one book allow
  const q = HV.S.quarter & 1, A = w / h, now = q ? [p.ny, p.nx] : [p.nx, p.ny], long = Math.max(...now), off = v => Math.abs(Math.log(v[0] / v[1] / A)), room = Math.max(HVPAGES, p.n * p.nx * p.ny), may = (a, b) => a * b <= max && (p.n < 2 || p.n * a * b <= room); let own = now, n = Math.min(20, long);
  if (off(now) > 0.035 || !may(...now)) { own = [1, 1]; for (let l = 1; l <= 20; l++) { const v = A >= 1 ? [l, Math.max(1, Math.round(l / A))] : [Math.max(1, Math.round(l * A)), l]; if (may(...v) && (off(v) < off(own) - 0.008 || l <= long && off(v) < off(own) + 0.008)) own = v; if (l >= long && off(own) < 0.035) break; } }
  while (n > 1 && !may(n, n)) n--; return { own, n };
}
function hvPlan() { // -> { gx, gy: pages; style; bare: the letter where there is no picture (a space, or the darkest: a black mat); R: where the whole picture lies on them, in letters across and lines (not cut); at: spots of the picture from dots of the pages; own: nothing is cut or added }
  const S = HV.S, p = HV.pic, G2 = hvGrids(), bare = S.mat === 'black' ? hvDark() : 32, style = { shape: S.frame === 'shape', edge: S.mat }, whole = S.zoom === 1 && !S.x && !S.y;
  if (p.kind === 'letters') {
    if (style.shape || whole && (S.mat !== 'black' || p.nx === p.ny)) return { gx: p.nx, gy: p.ny, style, bare, R: [0, 0, p.nx * 80, p.ny * 40], own: true };
    const g = hvAcross(), c0 = Math.round(g * 80 * (0.5 + S.x) - p.nx * 40), r0 = Math.round(g * 40 * (0.5 + S.y) - p.ny * 20); return { gx: g, gy: g, style, bare, R: [c0, r0, c0 + p.nx * 80, r0 + p.ny * 40], own: g === p.nx && g === p.ny && !c0 && !r0 };
  }
  const plain = style.shape || whole && S.mat !== 'black', [gx, gy] = plain ? G2.own : [G2.n, G2.n], L = hvLP().lay(p.base.w, p.base.h, { nx: gx, ny: gy, fill: style.shape, zoom: S.zoom, x: S.x, y: S.y, quarter: S.quarter }), cx = gx * 640 * (0.5 + S.x), cy = gy * 640 * (0.5 + S.y);
  return { gx, gy, style, bare, R: [(cx - L.bw / 2) / 8, (cy - L.bh / 2) / 16, (cx + L.bw / 2) / 8, (cy + L.bh / 2) / 16], at: hvJoin(p.base.M, L.at), to: L.to, own: false };
}
const hvAcross = () => Math.max(1, Math.min(20, Math.round(Math.max(HV.pic.nx, HV.pic.ny) / HV.S.zoom)));   // letters keep their size: a frame shows so many whole pages each way
function hvCut(P) { // what is cut off: shares of the picture on the left, top, right and bottom, and of all of it
  const [a, b, c, d] = P.R, w = c - a, h = d - b, W = P.gx * 80, H = P.gy * 40, s = [Math.max(0, -a) / w, Math.max(0, -b) / h, Math.max(0, c - W) / w, Math.max(0, d - H) / h]; return { s, all: 1 - Math.max(0, 1 - s[0] - s[2]) * Math.max(0, 1 - s[1] - s[3]) };
}
function hvSays(P) {
  const c = hvCut(P), pc = v => Math.round(v * 100), n = ['left', 'top', 'right', 'bottom'], L = c.s.map((v, i) => [n[i], v]).filter(q => pc(q[1]) > 0); if (c.all < 0.04 || !L.length) return 'The whole picture hangs.';
  const both = c.s[1] < 0.01 && c.s[3] < 0.01 && Math.abs(c.s[0] - c.s[2]) < 0.01 ? 'left and right' : c.s[0] < 0.01 && c.s[2] < 0.01 && Math.abs(c.s[1] - c.s[3]) < 0.01 ? 'at the top and the bottom' : ''; return 'Cut off: ' + (both ? pc(c.all) + ' % of the picture, ' + both + '.' : L.map(q => pc(q[1]) + ' % ' + (/top|bottom/.test(q[0]) ? 'at the ' : 'on the ') + q[0]).join(', ') + '.');
}
const hvDark = () => { if (HV.black) return HV.black; const d = wallInk().d; let b = 0; for (let i = 0; i < 95; i++) if (d[i] > d[b]) b = i; return HV.black = 32 + b; };   // the letter with the most ink: a black mat is made of it

// ---------- the final letters of a frame, page after page, as they go into the book ----------
async function hvLetters(k, P, hand, stop) {
  const p = HV.pic, { gx, gy, R, bare } = P, n = gx * gy * BM.PAGE;
  if (p.kind === 'letters') { const out = new Uint8Array(n); for (let l = 0; l < gy * 40; l++) for (let c = 0; c < gx * 80; c++) { const x = c - R[0], y = l - R[1]; out[((l / 40 | 0) * gx + (c / 80 | 0)) * BM.PAGE + (l % 40) * 80 + c % 80] = x < 0 || y < 0 || x >= p.nx * 80 || y >= p.ny * 40 ? bare : p.at(k, x, y) + 32; } return out; }
  const r = await hvLP().make(hand, p.light(k), { nx: gx, ny: gy, at: P.at }, p.Q, p.kit(), stop); if (!r) return null; const out = r.chars;
  for (let l = 0; l < gy * 40; l++) for (let c = 0; c < gx * 80; c++) if (c + 0.5 < R[0] || c + 0.5 > R[2] || l + 0.5 < R[1] || l + 0.5 > R[3]) out[((l / 40 | 0) * gx + (c / 80 | 0)) * BM.PAGE + (l % 40) * 80 + c % 80] = bare; return out;
}
const hvAt = (chars, gx) => (x, y) => chars[((y / 40 | 0) * gx + (x / 80 | 0)) * BM.PAGE + (y % 40) * 80 + x % 80] - 32;
const hvMeta = P => ({ w: P.gx, h: P.gy, n: HV.pic.n, d: HV.pic.times || 100 });

// ---------- the picture in the frame, drawn on a canvas ----------
function hvToned(k) { // the source of a frame in the greys its letters will have
  let c = HV.toned.get(k); if (c) return c; const p = HV.pic, W0 = p.kind === 'letters' ? p.nx : p.base.w, H0 = p.kind === 'letters' ? p.ny : p.base.h, m = (p.n > 1 ? 320 : 720) / Math.max(W0, H0), W = Math.max(8, Math.round(W0 * m)), H = Math.max(8, Math.round(H0 * m)); c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true });
  if (p.kind === 'letters') { const o = wallShade((x, y) => p.at(k, x, y), p.nx * 80, p.ny * 40, W, H), id = g.createImageData(W, H); for (let i = 0; i < o.length; i++) id.data.set(wallDye(wallTone(1 - o[i])), i * 4); g.putImageData(id, 0, 0); }
  else {
    const s = p.canvas(k), M = p.base.M; g.imageSmoothingQuality = 'high'; if (!M) g.drawImage(s, 0, 0, W, H); else { const d = M[0] * M[3] - M[1] * M[2], a = M[3] / d, b = -M[1] / d, c2 = -M[2] / d, e = M[0] / d; g.setTransform(a * m, c2 * m, b * m, e * m, -(a * M[4] + b * M[5]) * m, -(c2 * M[4] + e * M[5]) * m); g.drawImage(s, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); }
    const Q = p.Q, span = Math.max(0.02, Q.white - Q.black), T2 = new Uint8Array(256); for (let i = 0; i < 256; i++) { let x = Math.max(0, Math.min(1, (i / 254 - Q.black) / span)); if (Q.gamma !== 1) x = Math.pow(x, 1 / Q.gamma); x = Math.max(0, Math.min(1, (x - 0.5) * Q.contrast + 0.5 + Q.bright)); T2[i] = Math.round(wallPrint(WALLBLACK * (Q.invert ? x : 1 - x))); }   // as in letterpic.js
    const id = g.getImageData(0, 0, W, H), D = id.data; for (let i = 0; i < D.length; i += 4) { const v = D[i + 3] < 128 ? 1 : (T2[(D[i] * 77 + D[i + 1] * 150 + D[i + 2] * 29) >> 8] - 28) / 224; D[i] = 35 + 220 * v; D[i + 1] = 27 + 225 * v; D[i + 2] = 19 + 225 * v; D[i + 3] = 255; } g.putImageData(id, 0, 0);
  }
  HV.toned.set(k, c); return c;
}
function hvPaint(c, P, C, letters) { // the whole inside of the frame: mat, edge, picture. letters: a canvas with the final letters, or null (the source)
  const f = wallFit(P.gx, P.gy, P.style), m = Math.max(f.fw, f.fh), W = Math.round(C * f.fw / m), H = Math.round(C * f.fh / m), g = keptPen(c); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const x = Math.round(f.box[0] * W), y = Math.round(f.box[1] * H), w = W - 2 * x, h = H - 2 * y, grey = v => `rgb(${v},${v},${v})`;
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = grey(f.mat); g.fillRect(0, 0, W, H); g.imageSmoothingEnabled = true; if (f.line) { const q = C / 320; g.fillStyle = grey(196); g.fillRect(x - q, y - q, w + 2 * q, h + 2 * q); }
  if (letters) { g.imageSmoothingQuality = letters.width > w ? 'high' : 'low'; g.drawImage(letters, x, y, w, h); return f; }
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = `rgb(${wallDye(HV.S.mat === 'black' ? wallPrint(WALLBLACK) : 252).slice(0, 3).map(Math.round)})`; g.fillRect(x, y, w, h); const t = hvToned(hvFrameOf(HV.shot)), R = P.R, kx = w / (P.gx * 80), ky = h / (P.gy * 40); g.imageSmoothingQuality = 'low';
  if (P.to) { const T2 = P.to, B = HV.pic.base, sx = w / (P.gx * 640), sy = h / (P.gy * 640); g.transform(T2[0] * sx, T2[1] * sy, T2[2] * sx, T2[3] * sy, x + T2[4] * sx, y + T2[5] * sy); g.drawImage(t, 0, 0, B.w, B.h); } else g.drawImage(t, x + R[0] * kx, y + R[1] * ky, (R[2] - R[0]) * kx, (R[3] - R[1]) * ky); g.restore(); return f;
}
const hvShots = P => HV.pic.n > 1 ? BabelGal.filmPlan(hvMeta(P || HV.P)).shots : 1, hvFrameOf = s => HV.pic.n > 1 ? Math.floor(s * HV.pic.n / hvShots()) : 0;

// ---------- the letters, once the hand rests ----------
const hvMake = { job: 0 }; async function hvMakeAll() {
  const job = ++hvMake.job, ver = HV.ver, P = HV.P, stop = () => job !== hvMake.job || !HV.on, t0 = performance.now(); HV.made = new Map(); HV.made.ver = ver;
  try {
    if (HV.pic.n === 1) {
      const chars = await hvLetters(0, P, 0, stop); if (!chars || stop()) return; HV.made.set(0, chars); const f = wallFit(P.gx, P.gy, P.style), m = Math.max(f.fw, f.fh), S = 1024, cv = document.createElement('canvas'); cv.width = Math.round(S * f.fw / m * (f.box[2] - f.box[0])); cv.height = Math.round(S * f.fh / m * (f.box[3] - f.box[1])); keptPen(cv);
      const gen = wallDraw(cv, hvAt(chars, P.gx), P.gx, P.gy, true); let t = performance.now(), r; do { r = gen.next(); if (performance.now() - t > 8) { await startPause(); if (stop()) return; t = performance.now(); } } while (!r.done); HV.still = { ver, cv }; HV.t.sharp = performance.now() - t0; HV.dirty = true; return;
    }
    const F = BabelGal.filmPlan(hvMeta(P)), z = Math.max(1, Math.min(4, P.gx * 80 / F.fw, Math.sqrt(5e6 / (F.fw * F.fh * F.shots)))), fw = Math.round(F.fw * z), fh = Math.round(F.fh * z)   /* finer than what is sent, as it will be seen from close by (lobby-sharp.js) */, L = Array.from({ length: F.shots }, (_, s) => (s + HV.shot) % F.shots);
    for (let at = 0; at < L.length; at += 2) for (const [s, k, chars] of await Promise.all(L.slice(at, at + 2).map(async (s, h) => { const k = Math.floor(s * HV.pic.n / F.shots); return [s, k, await hvLetters(k, P, h, stop)]; }))) { if (!chars || stop()) return; HV.made.set(k, chars); const o = wallShade(hvAt(chars, P.gx), P.gx * 80, P.gy * 40, fw, fh), c = document.createElement('canvas'); c.width = fw; c.height = fh; const g = keptPen(c), id = g.createImageData(fw, fh); for (let i = 0; i < o.length; i++) id.data.set(wallDye(wallTone(1 - o[i])), i * 4); g.putImageData(id, 0, 0); HV.shots[s] = { ver, cv: c }; HV.dirty = true; await hvRest(); } HV.t.sharp = performance.now() - t0;
  } catch (e) { if (!stop()) { logError('How it hangs: ' + e.message); hvTell('The picture could not be turned into letters.'); } }
}
const hvReady = () => HV.pic && HV.made && HV.made.ver === HV.ver && (HV.pic.n === 1 ? !!HV.still && HV.still.ver === HV.ver : HV.made.size >= Math.min(HV.pic.n, hvShots()));

// ---------- a change of anything ----------
function hvChanged(still) { // still: only the frame or the edge, the letters stay
  hvClamp(); const was = HV.P; HV.P = hvPlan(); HV.dirty = true; hvShow(); const same = was && HV.made && HV.made.ver === HV.ver && still && was.bare === HV.P.bare && was.gx === HV.P.gx && was.gy === HV.P.gy && was.R.every((v, i) => Math.abs(v - HV.P.R[i]) < 1e-6); if (same && HV.pic.n > 1) return;
  if (!same) { HV.ver++; HV.still = null; if (HV.pic.n > 1) HV.shots = []; } hvMake.job++; clearTimeout(HV.later); HV.later = setTimeout(() => hvMakeAll().then(() => PT.galKnow()), HV.held ? 260 : 120);   // when the frames are letters: does it fit the gallery?
}
function hvClamp() {
  const S = HV.S, p = HV.pic, L = p.kind === 'letters'; S.zoom = Math.max(L ? Math.max(p.nx, p.ny) / 20 : 0.3, Math.min(L ? Math.max(p.nx, p.ny) : 8, S.zoom)); if (L && Math.abs(Math.max(p.nx, p.ny) / hvAcross() - 1) < 1e-9) S.zoom = 1;
  if (S.frame === 'shape') { if (L) { S.zoom = 1; S.x = S.y = 0; return; } S.zoom = Math.max(1, S.zoom); const P = hvPlan(), w = (P.R[2] - P.R[0]) / (P.gx * 80), h = (P.R[3] - P.R[1]) / (P.gy * 40); S.x = Math.max(-(w - 1) / 2, Math.min((w - 1) / 2, S.x)); S.y = Math.max(-(h - 1) / 2, Math.min((h - 1) / 2, S.y)); if (S.zoom === 1) S.x = S.y = 0; return; }
  const [w, h] = hvSize(), m = Math.max(w, h), a = w / m * S.zoom / 2, b = h / m * S.zoom / 2; S.x = Math.max(-0.4 - a, Math.min(0.4 + a, S.x)); S.y = Math.max(-0.4 - b, Math.min(0.4 + b, S.y));
}
function hvSnap() { // near the middle it goes to the middle, an edge near the frame's edge onto it
  const S = HV.S; if (S.frame === 'shape') return; const [w, h] = hvSize(), m = Math.max(w, h); for (const [k, v] of [['x', w], ['y', h]]) { const a = v / m * S.zoom / 2; for (const to of [0, a - 0.5, 0.5 - a]) if (Math.abs(S[k] - to) < 0.018) { S[k] = Math.abs(to) < 1e-9 ? 0 : to; break; } }
}
function hvPreset(k) { const S = HV.S; S.x = S.y = 0; S.zoom = k === 'fill' && S.frame === 'square' ? hvFull() : 1; hvChanged(); }
function hvDefault() { // a photo or a GIF fills the frame if about a fifth at most is lost by it. Letters hang whole: cutting a drawing is for the one who drew it
  const S = HV.S; S.x = S.y = 0; S.zoom = S.frame === 'square' && HV.pic.kind === 'picture' && 1 - 1 / hvFull() <= 0.21 ? hvFull() : 1; }
function hvZoom(f, px, py) { // about a point of the frame, given from its middle in shares of it
  const S = HV.S, z = S.zoom; S.zoom = z * f; hvClamp(); const q = S.zoom / z; S.x = px - (px - S.x) * q; S.y = py - (py - S.y) * q; hvChanged();
}

// ---------- the sheet's words and buttons ----------
const hvTell = t => { $('pgMsg').textContent = t || ''; };
function hvShow() {
  const S = HV.S, P = HV.P, L = HV.pic.kind === 'letters', square = S.frame === 'square', on = (id, v) => { $(id).classList.toggle('on', !!v); $(id).setAttribute('aria-pressed', !!v); }, still = !S.x && !S.y, full = hvFull();
  on('hvFill', square && still && Math.abs(S.zoom - full) < 0.005 && full > 1.005); on('hvFit', still && S.zoom === 1); $('hvFill').disabled = !square || full < 1.005; $('hvTurn').classList.toggle('hidden', L); $('hvMid').disabled = still; on('hvSquare', square); on('hvShape', !square); for (const m of WALLEDGE) on('hv' + m, S.mat === m);
  const z = $('hvZoom'), lock = L && !square; z.disabled = lock; if (L) { z.min = 1; z.max = Math.min(20, Math.max(2, 2 * Math.max(HV.pic.nx, HV.pic.ny))); z.step = 1; z.value = +z.max + 1 - hvAcross(); $('hvZoomSays').textContent = square ? P.gx + (P.gx === P.gy ? '' : ' x ' + P.gy) + (P.gx * P.gy === 1 ? ' page' : ' pages') : 'Whole'; } else { z.min = -1.7; z.max = 3; z.step = 0.01; z.value = Math.log2(S.zoom); $('hvZoomSays').textContent = Math.round(S.zoom * 100) + ' %'; }
  $('hvSays').textContent = hvSays(P); hvLimit();
}
function hvLimit() { // too many pages for the wall?
  const P = HV.P, max = HV.src.max || 400, over = P.gx * P.gy > max, L = HV.src.limit; if (!HV.sending && !HV.over !== !over) { HV.over = over; hvTell(over ? L ? L.msg : 'That is ' + P.gx * P.gy + ' pages. At most ' + max + ' can hang here.' : ''); const K = HV.known && HV.known.src === HV.src && HV.known.ver === HV.ver ? HV.known.L : null; if (!HV.sending) $('pgSend').textContent = over && L ? L.label : K ? K.label : HV.src.send; } $('pgSend').disabled = over && !L || HV.sending;
}
function hvPlate() { // title and name on the plate, live
  const t = $('pgTitle').value.replace(/\s+/g, ' ').trim(), n = $('pgName').value.replace(/\s+/g, ' ').trim(); HV.draft = Object.assign(HV.draft || {}, { title: t, painter: n, mine: !PT.galUp() || !!HV.src.here }); const [a, b] = wallPlate(HV.draft), e = $('hvPlateT'); if (e) { e.textContent = a; $('hvPlateN').textContent = b; }
  clearTimeout(HV.plateT); if (HV.wall) HV.plateT = setTimeout(() => { if (HV.wall) { wallPut(HV.i, HV.draft); LD.tex.art.needsUpdate = true; LOB.bust++; } }, HV.plated ? 160 : 0); HV.plated = true;
}

// ---------- on the wall itself ----------
function hvFree() { const r = $('paintGal').getBoundingClientRect(), W = innerWidth, H = innerHeight; return r.width < W * 0.72 ? { x: r.left / 2, y: H / 2, w: r.left, h: H } : { x: W / 2, y: r.top / 2, w: W, h: Math.max(90, r.top) }; }
function hvStand(dt) { // before the frame, so that it fills what the panel leaves free
  const F = LOB.B.picks.find(p => p.what === 'picture' && p.n === HV.i), f = wallFit(HV.P.gx, HV.P.gy, HV.P.style), H = innerHeight, t = Math.tan(T.fov * Math.PI / 360), free = hvFree(), down = f.fh / 2 + 0.36, eye = LOB.eye + MIR.lift; let up = f.fh / 2 + 0.4, d = 2, real = 1; for (let n = 0; n < 4; n++) { const ppm = Math.min(free.w / (Math.max(1.12, f.fw) + 0.2), free.h / (up + down)); d = Math.max(0.5, Math.min(5, H / (2 * t * ppm))); real = H / (2 * t * d); up = Math.max(f.fh / 2 + 0.36, (LOBBY.PICY + f.fh / 2 + 0.29 - eye) * d / Math.max(0.2, d - 0.31) + eye - LOBBY.PICY + 0.04); }   // the lamp reaches out from the wall, so it looks higher from close by
  const to = { x: F.x + F.s * d, z: F.z + F.c * d, ox: innerWidth / 2 - free.x, oy: H / 2 - free.y - (LOBBY.PICY + (up - down) / 2 - eye) * real }, m = LOB.me, v = HV.view || (HV.view = { x: to.x, z: to.z, ox: to.ox, oy: to.oy }), k = dt ? 1 - Math.exp(-dt * 9) : 1; for (const q in to) { v[q] += (to[q] - v[q]) * k; if (Math.abs(to[q] - v[q]) < 1e-3) v[q] = to[q]; }
  LOB.glide = null; m.x = v.x; m.z = v.z; m.y = 0; m.yaw = Math.atan2(F.s, F.c); m.pitch = 0; mirShift(v.ox, v.oy); HV.px = real * f.fw * (f.box[2] - f.box[0]); HV.py = real * f.fh * (f.box[3] - f.box[1]); const c = LD.cam.view; HV.mid = [innerWidth / 2 - v.ox, H / 2 - v.oy - (LOBBY.PICY - eye) * real]; void c;
}
function hvMesh(c, sharp) { // the sheet with the picture, just before the frame's own
  const f = wallFit(HV.P.gx, HV.P.gy, HV.P.style), size = [f.fw, f.fh].map(v => v.toFixed(4)).join(), k = sharp ? 'sharp' : 'live'; let t = HV.tex[k]; if (t && t.hvOf !== c || t && t.hvSize !== c.width + 'x' + c.height) { t.dispose(); t = null; }
  if (!t) { const mip = sharp && renderer.capabilities.isWebGL2; t = HV.tex[k] = ldTexture(c, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, generateMipmaps: mip, minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter }); t.hvSize = c.width + 'x' + c.height; t.hvOf = c; } else t.image = pixelsOf(c); t.needsUpdate = true;
  if (!HV.mesh || HV.size !== size) { hvBare(); HV.size = size; HV.mesh = wallPlane(HV.i, f.fw, f.fh, t, (u, v) => [u, v], 0.003); HV.mesh.renderOrder = 2; LD.scene.add(HV.mesh); HV.draft = Object.assign(HV.draft || {}, { across: HV.P.gx, down: HV.P.gy, fit: f }); wallPut(HV.i, HV.draft); LD.tex.art.needsUpdate = true; } HV.mesh.material.uniforms.tA.value = t; LOB.bust++;
}
function hvBare() { if (HV.mesh) { LD.scene.remove(HV.mesh); HV.mesh.geometry.dispose(); HV.mesh.material.dispose(); HV.mesh = null; } }
function hvWall() { // stand before the frame, with the panel under or beside it
  const w = HV.src.at != null ? HV.src.at : -1; HV.i = w >= 0 ? w : WALLORD[0]; const m = LOB.me; HV.back = { x: m.x, z: m.z, y: m.y, yaw: m.yaw, pitch: m.pitch }; lobStill(); LOB.glide = null; wallDull(); const old = WALL.list[HV.i]; if (old) wallFilmDrop(old); HV.wall = true; HV.size = ''; HV.view = null; HV.draft = null; document.body.classList.add('hanging'); $('paintGal').classList.add('wall', 'half'); $('hvTouch').classList.remove('hidden');
}

// ---------- open, every picture, close ----------
function hangOpen(src) { // paint.js: the sheet is open
  hvEnd(); if (HV.hold) HV.off(); HV.src = src; HV.pic = src.pic; const s = $('paintGal'), pic = !!src.pic; $('hvBox').classList.toggle('hidden', !pic); s.classList.toggle('hv', pic); (pic ? $('hvBox').querySelector('[data-page="plate"]') : $('hvBox').parentNode).insertBefore($('pgFields'), pic ? null : $('pgMsg')); if (!pic) { $('pgPic').replaceChildren(src.el()); return; }
  Object.assign(HV, { on: true, S: Object.assign({ frame: 'square', mat: 'white', zoom: 1, x: 0, y: 0, quarter: 0 }, src.set), P: null, made: null, still: null, shots: [], shot: 0, over: false, sending: false, plated: false, toned: new Map(), live: document.createElement('canvas'), sharp: document.createElement('canvas'), t0: performance.now(), last: 0 }); for (const c of [HV.live, HV.sharp]) penBack(c, () => { HV.toned.clear(); HV.dirty = true; }); HV.P = hvPlan(); if (!src.set) hvDefault(); hvTab('pic');
  if (LOB.on && !LOB.leaving && LOB.built) hvWall(); else hvFlat(); hvPlate(); hvChanged(); $('hvGo').classList.toggle('hidden', HV.wall || LOB.failed || src.at != null); cancelAnimationFrame(HV.raf); HV.raf = requestAnimationFrame(hvLoop); hvDraw();
}
function hvFlat() { const b = $('pgPic'); b.innerHTML = '<div class="hvFlat"><div class="hvLamp"></div><div class="hvRail"></div><div class="hvPlate"><b id="hvPlateT"></b><span id="hvPlateN"></span></div></div>'; b.querySelector('.hvRail').appendChild(HV.live); if (typeof ART_IMG !== 'undefined' && ART_IMG.marble) b.firstChild.style.backgroundImage = 'radial-gradient(70% 62% at 50% 34%,rgba(255,253,246,.62),rgba(255,253,246,0) 72%),linear-gradient(rgba(60,58,54,.30),rgba(60,58,54,.30)),url(' + ART_IMG.marble + ')'; }
// somebody stands between: not drawn while one sets how it hangs
function hvHides(p) { if (!HV.wall) return false; const F = LOB.B.picks.find(q => q.what === 'picture' && q.n === HV.i), dx = p.x - F.x, dz = p.z - F.z, out = dx * F.s + dz * F.c; return out > -0.5 && out < 3.2 && Math.abs(dx * F.c - dz * F.s) < 1.6; }
function hvDraw() { // one picture of it, if something is new
  if (!HV.dirty) return; HV.dirty = false; const t0 = performance.now(), s = HV.pic.n > 1 ? HV.shots[HV.shot] : HV.still, ready = s && s.ver === HV.ver, big = ready && HV.pic.n === 1, c = big ? HV.sharp : HV.live, f = hvPaint(c, HV.P, big ? 1024 : ready && s.cv.width + s.cv.height > 400 ? 768 : 512, ready ? s.cv : null);
  if (HV.wall) hvMesh(c, big); else { const r = $('pgPic').querySelector('.hvRail'); if (r && r.firstChild !== c) r.replaceChildren(c); if (r) { const e = Math.min(r.parentNode.clientWidth * 0.8, 340), k = e / 1.5; r.style.width = f.fw * k + 'px'; r.style.height = f.fh * k + 'px'; HV.px = f.fw * k * (f.box[2] - f.box[0]); HV.py = f.fh * k * (f.box[3] - f.box[1]); } } HV.t.drag = performance.now() - t0;
}
function hvLoop(now) {
  if (!HV.on) return; if ($('paintGal').classList.contains('hidden') || HV.wall && !LOB.on) { hvEnd(); return; } const dt = Math.min(0.1, (now - (HV.last || now)) / 1000); HV.last = now;
  if (HV.pic.n > 1) { const n = hvShots(), T2 = hvTimes(n); let t = (now - HV.t0) % T2.all, k = 0; while (k < n - 1 && t >= T2[k]) t -= T2[k++]; if (k !== HV.shot || k >= n) { HV.shot = Math.min(k, n - 1); HV.dirty = true; } }
  if (HV.wall) hvStand(dt); else { const c = $('pgPic').querySelector('canvas'); if (c) { const r = c.getBoundingClientRect(); HV.mid = [r.left + r.width / 2, r.top + r.height / 2]; } } hvDraw(); HV.raf = requestAnimationFrame(hvLoop);
}
function hvTimes(n) { if (HV.times && HV.times.n === n && HV.times.of === HV.pic) return HV.times; const d = HV.pic.times || 100, N = HV.pic.n, at = k => Array.isArray(d) ? d[k % d.length] : d, L = Array.from({ length: n }, (_, s) => { let t = 0; for (let k = Math.floor(s * N / n); k < Math.floor((s + 1) * N / n); k++) t += at(k); return Math.max(20, t); }); L.all = L.reduce((a, b) => a + b, 0); L.n = n; L.of = HV.pic; return HV.times = L; }
function hvEnd(done) { // done: it was hung; what is shown stays until the wall has it
  if (!HV.on) return; HV.on = false; hvMake.job++; clearTimeout(HV.later); clearTimeout(HV.plateT); cancelAnimationFrame(HV.raf); $('hvTouch').classList.add('hidden'); $('paintGal').classList.remove('wall', 'half'); document.body.classList.remove('hanging'); HV.toned.clear();
  if (HV.wall) { const i = HV.i, m = LOB.me, F = LOB.B.picks.find(p => p.what === 'picture' && p.n === i); mirShift(0, 0); if (LOB.on) { if (done) Object.assign(m, { x: F.x + F.s * wallStep(i), z: F.z + F.c * wallStep(i), y: 0, pitch: 0 }); else Object.assign(m, HV.back); } const off = HV.off = () => { clearInterval(HV.hold); HV.hold = null; hvBare(); HV.wall = false; for (const k in HV.tex) HV.tex[k].dispose(); HV.tex = {}; if (LD.tex.art) { wallPut(i, WALL.list[i]); LD.tex.art.needsUpdate = true; } LOB.bust++; };
    if (!done) off(); else { if (WALL.page !== 1 && !done.stay) wallLoad(1); const was = done.was, t = performance.now(); HV.hold = setInterval(() => { const w = WALL.list[i]; if (w !== was && w && w.p || performance.now() - t > 6000 || !LOB.on) off(); }, 100); } }
}
// the letters of every frame, and what is sent or kept made of them. say: how far it is
const hangBusy = on => { HV.sending = on; $('paintGal').classList.toggle('sending', on); $('hvTouch').style.pointerEvents = on ? 'none' : ''; };   // while it is being sent nothing can be moved
async function hangFinal(src, say) {
  if (!HV.on || src !== HV.src) return src; const P = HV.P, style = P.style; if (P.own && src.hang) { src.style = style; return src; } const n = HV.pic.n, frames = [], one = async (k, h) => HV.made && HV.made.ver === HV.ver && HV.made.get(k) || hvLetters(k, P, h, () => !HV.on);
  for (let k = 0; k < n; k += 2) { if (n > 1) say('Frame ' + (k + 1) + ' of ' + n + ' into letters\u2026'); const two = await Promise.all(k + 1 < n ? [one(k, 0), one(k + 1, 1)] : [one(k, 0)]); if (two.some(c => !c)) throw new Error('the letters could not be made'); frames.push(...two); }
  const out = await src.build({ gx: P.gx, gy: P.gy, frames }); out.style = style; return out;
}
// what the device keeps, so that it can hang another way later: the source (never sent) and what was set
async function hangKeep(id) { if (!HV.on || !id) return; const p = HV.pic, set = Object.assign({}, HV.S); try { const k = p.keep ? await p.keep() : null; await IDB.put('gal-src-' + id, Object.assign({ set }, k)); } catch (e) { } }

// ---------- what one has sent in, and the keys to it ----------
// Each picture and each book that is sent in gets a random key of its own. It is made here and kept (on the device and in the profile file) BEFORE it is sent; the store keeps a hash of it. Who has
// the key may change that one thing or take it down. Entries: { id, key, of }. of: what was sent last and is without an answer yet. Sent once more it goes with the same key, and on the wall it is
// known by it. The key goes into the body of what is sent and nowhere else: no link, no message, no log
function ownKeys(kept, older) { // kept(list): keeps it; kept(): reads it. older(entry): not one of the last twelve
  const all = () => kept().filter(x => x && x.id && x.key), put = L => { kept(L.slice(0, 100)); if (older) L.slice(12).forEach(older); }, but = (e, id) => all().filter(x => x.key !== e.key && x.id !== id);
  return {
    all, find: (id, of) => all().find(x => x.id === id || !!of && x.of === of),
    begin(of, old) { // old: { id, key } of the one that is changed
      const e = old ? { id: old.id, key: old.key, of } : all().find(x => x.of === of && /^new/.test(x.id)) || { id: 'new' + Date.now().toString(36), key: Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''), of }; put([e].concat(but(e))); return e;
    },
    end(e, id, mine) { put(mine === true && id ? [{ id, key: e.key }].concat(but(e, id)) : but(e)); },   // mine: only then the key opens it
    undo(e, old) { put((old ? [{ id: old.id, key: old.key }] : []).concat(but(e))); },
    drop: id => put(all().filter(x => x.id !== id))
  };
}
const hangKeys = ownKeys(L => L ? LS.set('sentPics', L) : LS.get('sentPics', []), x => IDB.del('gal-src-' + x.id)), hangOf = (code, across, down) => String(code).replace(/[\s\-_.\u2010-\u2015\u2212]+/g, '').toUpperCase() + ' ' + across + 'x' + down;
const hangOwn = w => w && !w.mine && w.id ? hangKeys.find(w.id, w.code && hangOf(w.code, w.across, w.down)) : null, hangMine = w => !!w && !w.bad && (w.mine || !!hangOwn(w));
async function hangPost(path, body, ms) { const stop = new AbortController(), t = setTimeout(() => stop.abort(), ms); try { const r = await fetch(wallStore() + path, { method: 'POST', credentials: 'omit', signal: stop.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, j: await r.json().catch(() => null) || {} }; } finally { clearTimeout(t); } }
// hands a picture in. old: the own one that it takes the place of. no: how it hangs (wallStyleNo). -> { status, j }; j.error 'old_store': this store cannot change pictures yet. No answer: throws, the key stays
async function hangSend(body, no, old) {
  const e = hangKeys.begin(hangOf(body.code, body.across, body.down), old), b64 = b => { let s = ''; for (const v of b) s += String.fromCharCode(v); return btoa(s); }, p = Uint8Array.from(body.preview), bare = p.slice(); if (no) bare[bare.length - 1] &= 240;
  let r = await hangPost('/g', Object.assign({}, body, { preview: b64(bare), key: e.key }, no ? { hang: no - 1 } : {}, old ? { replace: old.id } : {}), 60000), keyed = true;
  if (r.status === 400 && r.j.error === 'bad_data') { if (old) r.j.error = 'old_store'; else { keyed = false; r = await hangPost('/g', Object.assign({}, body, { preview: b64(p) }), 60000); } }   // an older store: no keys there, and how it hangs goes with the small picture
  const j = r.j; if (r.status === 200) { const id = j.status === 'refused' ? '' : j.id; hangKeys.end(e, id, keyed && j.mine); if (old && id && id !== old.id) WALL.gone.add(old.id); WALL.gone.delete(id); } else if (!keyed || r.status < 500 && r.status !== 403 && r.status !== 429) hangKeys.undo(e, old);
  return r;
}
// takes one's own picture off everybody's wall
async function hangDown(w) {
  const e = hangOwn(w), B = [$('lpDown'), $('lpChange')]; if (!e || B[0].disabled || !await ask({ head: 'Take this picture down?', text: 'It goes off the wall for everyone. This cannot be undone.', yes: 'Take it down', no: 'Keep it' })) return;
  for (const b of B) b.disabled = true; let r = { status: 0 }; try { r = await hangPost('/g/take/' + encodeURIComponent(w.id), { key: e.key }, 20000); } catch (x) { } for (const b of B) b.disabled = false;
  if (r.status !== 200) { toast(r.status === 403 ? HANGSAYS.not_yours : r.status === 429 ? 'That is enough for now. Try again in an hour.' : r.status ? 'It could not be taken down just now. Try again later.' : 'The gallery does not answer. Try again.', 5000); return; }
  hangKeys.drop(e.id); IDB.del('gal-src-' + e.id); IDB.del('gal-src-' + w.id); WALL.gone.add(w.id); if (WALL.open === w) goBack(); wallFresh(WALL.page); toast('It is off the wall. Others may see it for a minute more.', 4500);
}
const HANGSAYS = { not_yours: 'The gallery does not find this picture as yours. If you hung it just now, wait a minute and try again.', gone: 'This picture was taken off the wall, so it can no longer be changed.', taken: 'That picture hangs here already, or was taken off the wall before. Nothing has changed.', old_store: 'The gallery cannot change pictures yet. Nothing has changed.' };

// ---------- change how a picture of one's own hangs ----------
async function hangChange(w) {
  if (!hangMine(w)) return; const here = !!w.mine;
  try {
    const src = await withWork('Getting it ready\u2026', async () => {
      await PT.ready(); const kept = await IDB.get('gal-src-' + w.id).catch(() => null), o = { here, id: here ? w.id : undefined, title: w.title }; let pic = kept && kept.photo ? await PT.photoFrom(kept) : kept && kept.gif ? await BabelPaint.gif.from(kept) : null; const st = wallStyle(w), set = pic ? kept.set : { frame: st.shape ? 'shape' : 'square', mat: st.edge }; let s;
      if (pic) s = pic.n > 1 ? BabelGal.source(pic, w.title, o) : PT.galSource(pic, w.title, o);
      else { const Q = await wallPages(w); if (w.anim) { if (!Q.meta || !Q.vols) throw new Error('its frames are not written down'); s = await BabelGal.make(await BabelGal.lettersOf(Q.vols, Q.meta), Q.meta, w.title, o); } else s = PT.galLetters(Q.at, w.across, w.down, w.title, o); }
      return Object.assign(s, { set, painter: w.painter, at: WALL.list.indexOf(w), change: here ? 'here' : 'shared', old: here ? null : { id: w.id, key: hangOwn(w).key } });
    }, 90000); closeAll(); PT.galShow(src);
  } catch (e) { if (!e.cancelled) toast('It cannot be changed: ' + e.message + '.', 4500); }
}

// ---------- the panel ----------
const hvTab = t => { document.querySelectorAll('#hvTabs button').forEach(b => { const on = b.dataset.tab === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }); document.querySelectorAll('#hvBox .hvPage').forEach(p => p.classList.toggle('on', p.dataset.page === t)); };
{
  const B = (id, t, more) => `<button type="button" id="${id}"${more || ''}>${t}</button>`, row = (h, b) => `<div class="hvRow"${h ? ` role="group" aria-label="${h}"><span>${h}</span>` : '>'}${b}</div>`;
  $('hvBox').innerHTML = '<div id="hvTabs" role="tablist"><button type="button" role="tab" data-tab="pic">Picture</button><button type="button" role="tab" data-tab="frame">Frame</button><button type="button" role="tab" data-tab="plate">Plate</button></div><div id="hvPages">' +
    '<div class="hvPage" data-page="pic">' + row('', B('hvFill', 'Fill', ' title="The whole frame, edges cut off"') + B('hvFit', 'Fit', ' title="The whole picture, with a mat round it"') + B('hvTurn', 'Turn') + B('hvMid', 'Centre')) + '<label class="hvRow"><span>Size</span><input id="hvZoom" type="range" aria-label="Size"><output id="hvZoomSays"></output></label></div>' +
    '<div class="hvPage" data-page="frame">' + row('Frame', B('hvSquare', 'Square') + B('hvShape', 'The picture\u2019s shape')) + row('Mat', B('hvwhite', 'White') + B('hvblack', 'Black') + B('hvnone', 'None')) + '</div><div class="hvPage" data-page="plate"></div></div><p id="hvSays" role="status"></p>';
  $('hvBox').querySelector('[data-page="plate"]').append($('pgFields')); const T2 = lobEl('div', 'hvTouch', '', 'hidden'); document.body.appendChild(T2);
  $('hvTabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) hvTab(b.dataset.tab); }; $('hvFill').onclick = () => hvPreset('fill'); $('hvFit').onclick = () => hvPreset('fit'); $('hvMid').onclick = () => { HV.S.x = HV.S.y = 0; hvChanged(); };
  $('hvTurn').onclick = () => { const S = HV.S, full = S.frame === 'square' && Math.abs(S.zoom - hvFull()) < 0.005; S.quarter = (S.quarter + 1) % 4; [S.x, S.y] = [-S.y || 0, S.x]; if (full) S.zoom = hvFull(); hvChanged(); };
  $('hvSquare').onclick = () => { if (HV.S.frame === 'square') return; HV.S.frame = 'square'; hvDefault(); hvChanged(); }; $('hvShape').onclick = () => { if (HV.S.frame === 'shape') return; Object.assign(HV.S, { frame: 'shape', zoom: 1, x: 0, y: 0 }); if (HV.S.mat === 'white') HV.S.mat = 'none'; hvChanged(); };
  for (const m of WALLEDGE) $('hv' + m).onclick = () => { HV.S.mat = m; hvChanged(true); };
  $('hvZoom').addEventListener('input', () => { const z = $('hvZoom'), S = HV.S; if (HV.pic.kind === 'letters') { S.zoom = Math.max(HV.pic.nx, HV.pic.ny) / (+z.max + 1 - z.value); } else S.zoom = Math.abs(z.value) < 0.03 ? 1 : Math.pow(2, +z.value); HV.held = true; hvChanged(); HV.held = false; });
  for (const id of ['pgTitle', 'pgName']) $(id).addEventListener('input', () => { if (HV.on) hvPlate(); });
  $('pgBack').onclick = () => { if (navStack.length > 1) goBack(); else closeAll(); };
  $('hvGo').onclick = async () => { // from anywhere else to the lobby's wall, and back into this sheet
    const src = HV.src, set = Object.assign({}, HV.S), stack = navStack.slice(), t = $('pgTitle').value, n = $('pgName').value; if (START.done === false && !LOB.built) toast('Opening the lobby\u2026', 4000); hvEnd(); await lobGo(); if (!LOB.on) return; for (const id of stack) if (id !== 'paintGal') openSheet(id); src.set = set; PT.galShow(src); $('pgTitle').value = t; $('pgName').value = n; hvPlate();
  };
  // a finger or the mouse on the wall (or on the drawn frame) moves the picture, two fingers or the wheel change its size
  const P = new Map(); let two = null; const share = (x, y) => [(x - HV.mid[0]) / HV.px, (y - HV.mid[1]) / HV.py], pair = () => { const [a, b] = [...P.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])) }; };
  for (const e0 of [T2, $('pgPic')]) {
    e0.addEventListener('pointerdown', e => { if (!HV.on || e.button || !HV.mid) return; e.preventDefault(); try { e0.setPointerCapture(e.pointerId); } catch (err) { } P.set(e.pointerId, [e.clientX, e.clientY]); two = P.size === 2 ? pair() : null; HV.free = [HV.S.x, HV.S.y]; });
    e0.addEventListener('pointermove', e => { const q = P.get(e.pointerId); if (!q || !HV.on) return; const dx = e.clientX - q[0], dy = e.clientY - q[1]; q[0] = e.clientX; q[1] = e.clientY; HV.held = true; const S = HV.S; if (HV.pic.kind === 'letters' && S.frame === 'shape') return;
      if (P.size === 2 && two) { const n = pair(), [px, py] = share(n.x, n.y); S.x += (n.x - two.x) / HV.px; S.y += (n.y - two.y) / HV.py; hvZoom(n.d / two.d, px, py); two = n; } else if (P.size === 1) { HV.free[0] += dx / HV.px; HV.free[1] += dy / HV.py; [S.x, S.y] = HV.free; hvSnap(); hvChanged(); } HV.held = false; });
    const up = e => { if (!P.delete(e.pointerId)) return; two = null; HV.free = HV.S && [HV.S.x, HV.S.y]; }; e0.addEventListener('pointerup', up); e0.addEventListener('pointercancel', up);
    e0.addEventListener('wheel', e => { if (!HV.on || !HV.mid) return; e.preventDefault(); const [x, y] = share(e.clientX, e.clientY); if (HV.pic.kind === 'letters') { if (HV.S.frame === 'shape') return; const g = hvAcross() + Math.sign(e.deltaY); if (g < 1) return; hvZoom(Math.max(HV.pic.nx, HV.pic.ny) / g / HV.S.zoom, x, y); } else hvZoom(Math.exp(-e.deltaY * 0.0016), x, y); }, { passive: false });
  }
  addEventListener('resize', () => { HV.dirty = HV.on; });
  document.head.insertAdjacentHTML('beforeend', `<style>#hvTouch{position:fixed;inset:0;z-index:7;touch-action:none;cursor:grab}#hvTouch:active{cursor:grabbing}#hvTouch.hidden{display:none}body.hanging :is(#hud,#ctrl,#cross,#aim,#sayB,#bHang,#mpTags,#sayLines,#sayOwn,#speedBox,#slowBox,#lobWait,.bar){visibility:hidden!important}
#hvBox.hidden{display:none}#paintGal.sending :is(#hvPages,.hvFlat){pointer-events:none;opacity:.6}#hvTabs{display:flex;gap:4px;margin-bottom:7px}#hvTabs button{flex:1 1 0;min-height:40px;margin:0;padding:0 6px;font:500 16px/1 var(--cond);background:none;border:0;border-bottom:3px solid transparent;border-radius:0;box-shadow:none;opacity:.72}#hvTabs button,#hvTabs button.on{color:#231b13}#hvTabs button.on{opacity:1;border-bottom-color:var(--brassd)}
#hvPages{display:grid}#hvPages>.hvPage{grid-area:1/1;visibility:hidden;display:flex;flex-direction:column;gap:6px;min-width:0}#hvPages>.hvPage.on{visibility:visible}.hvRow{display:flex;align-items:center;gap:6px;min-width:0}.hvRow>span{flex:0 0 42px;font:400 14px/1.1 var(--cond);color:var(--mute)}.hvRow button{flex:1 1 0;min-width:0;min-height:44px;margin:0;padding:0 5px;font:500 15px/1.05 var(--cond);white-space:nowrap}.hvRow #hvShape{flex:1.7 1 0}.hvRow button.on{background:#2b2722;color:var(--ivory);border-color:var(--brass);box-shadow:inset 0 0 0 1px var(--brass)}.hvRow button:disabled{opacity:.38}.hvRow input[type=range]{flex:1 1 0;min-width:0;min-height:44px}.hvRow output{flex:0 0 58px;text-align:right;font:500 15px/1 var(--cond)}
#hvSays{margin:6px 0 0;min-height:18px;font:400 15px/1.2 var(--cond)}#pgFields{display:flex;gap:8px}#pgFields label.f{flex:1 1 0;min-width:0;margin:0}#pgFields input{width:100%;box-sizing:border-box}#pgMsg:empty{display:none}#pgMsg{margin:6px 0 0}.pgGo{display:flex;gap:8px;margin-top:8px}.pgGo button{flex:1 1 0;min-height:48px;margin:0;font:500 17px/1 var(--cond)}.pgGo #pgSend{flex:1.7 1 0}#pgWhat{margin:7px 0 0;font:400 13px/1.3 var(--cond);color:var(--mute)}
.hvFlat{position:relative;box-sizing:border-box;width:100%;min-height:400px;padding:44px 0 14px;display:flex;flex-direction:column;align-items:center;background:#cfccc6;background-size:cover;touch-action:none;user-select:none;-webkit-user-select:none;cursor:grab;overflow:hidden}.hvLamp{position:absolute;top:22px;width:110px;height:8px;border-radius:4px;background:linear-gradient(#b9bbbc,#75787a);box-shadow:0 4px 14px 5px rgba(255,250,235,.85)}.hvRail{box-sizing:content-box;border:7px solid #9b9d9e;border-color:#b7b9ba #88898b #7c7e80 #a3a5a6;box-shadow:0 5px 14px rgba(20,18,14,.4),inset 0 0 0 1px rgba(0,0,0,.4);background:#fafafa;line-height:0}.hvRail canvas{display:block;width:100%;height:100%}.hvPlate{margin-top:16px;min-width:190px;max-width:82%;padding:4px 14px;background:#fbfbf9;box-shadow:0 1px 3px rgba(20,18,14,.4);text-align:center;color:#1b1a19;font:500 17px/1.2 var(--cond);overflow:hidden}.hvPlate b{display:block;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.hvPlate span{font-size:12px;font-weight:400;color:#4b463d}
#paintGal:not(.wall) #hvTabs{display:none}#paintGal:not(.wall) #hvPages{display:block}#paintGal:not(.wall) .hvPage{visibility:visible;margin-bottom:8px}#paintGal:not(.wall) #hvBox{margin-top:10px}#paintGal:not(.wall) .pgGo{position:sticky;bottom:-24px;z-index:1;padding:6px 0;background:#eadfc9}
#paintGal.wall{max-height:62%;z-index:21}#paintGal.wall>.sh-head,#paintGal.wall #pgPic,#paintGal.wall #hvGo{display:none}#paintGal.wall>.sh-body{padding-top:4px;padding-bottom:4px}
@media (min-width:900px) and (min-height:521px){#paintGal.wall{left:auto;right:18px;top:50%;bottom:auto;transform:translateY(-50%);width:372px;margin:0;max-height:calc(100% - 40px);border-radius:6px;box-shadow:0 0 0 1px #0b0a09,0 10px 34px rgba(8,6,3,.5);animation:none}#paintGal.wall>.sh-body{padding:14px 16px 14px}#paintGal.wall #hvTabs{display:none}#paintGal.wall #hvPages{display:block}#paintGal.wall .hvPage{visibility:visible;margin-bottom:8px}}
@media (max-height:520px) and (min-width:600px){#paintGal.wall{left:auto;right:0;top:0;bottom:0;width:min(336px,47%);max-height:none;border-radius:0}}</style>`);
}
/*@dev*/ window.BabelHang = { HV, PT, keys: hangKeys, open: hangOpen, plan: hvPlan, ready: hvReady, change: hangChange, preset: hvPreset, changed: hvChanged, says: () => $('hvSays').textContent, letters: k => HV.made && HV.made.get(k || 0), fit: wallFit, style: wallStyle, styleNo: wallStyleNo, frame: wallFrame }; /*@/dev*/
