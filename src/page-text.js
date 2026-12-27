// =====================================================================
// The real text on the pages of an open book in the room. Whoever holds the book, or lets it lie open somewhere, only says each picture that it is there (pageText.offer); all else is decided here.
//   Which:    the one book whose pages he looks at: in the middle of the view, turned to him, large enough to be read (near, or through the binoculars). Once the look has rested there for a
//             moment, the book is read in the worker, as the reader does it (a book planted at that place by hand, too). For a book nobody looks at nothing is worked out at all.
//   Letters:  40 lines of 80 on a canvas with the reader's face, own letters as well (ownletters.js), laid out like the drawn pattern (PG.printTex) and as grey as it is.
//   Drawing:  a few lines at a time between two pictures, into a picture of one byte a dot with all its smaller sizes. At most four pages: the two that lie open and the next two, so that a leaf can turn.
//   Showing:  the page lies on the pattern and comes in softly. Same material as all paper of the people, so no new shader.
//   Given back: a little after he has looked away.
// pageText.offer({ id, book, left, M, turn, geo }) every picture, before pageText.tick():
//   id    the same as long as it is the same open book           book  () => its place { side, shelf, vol, floor, seg }, asked for once
//   left  the left page, counted from 0, odd (-1: page 1 alone)   M     the open book as it is drawn: +z out of the pages, +y to their head, x = 0 in the fold
//   turn  { u: 0..1, M }: a leaf on its way over; left is then the page from before it
//   geo   { L, R }: page surfaces of one's own (uv: 0, 0 = foot, left edge of that page as it is read). Left out: those of PG.openBook
// =====================================================================
const pageText = (function () {
  const PX = 27 / 256, PW = 204 / 256, PY = 33 / 352, ROW = 7.3 / 352, FOOT = 4.2 / 352, SHAPE = 352 / 256;   // where the print stands on a page: as in PG.printTex
  const LETTER = 0.00211;                              // how wide a letter is on the paper, in metres
  const SEE = { from: 2, keep: 1.5, mid: 0.34, rest: 0.25, leave: 1.6, slant: 0.22 };   // dots a letter, how much of the view is its middle, seconds, how flat the page may lie to the eye
  const FINE = [6, 8, 10], WINDOW = 40, PIECE = 2;    // dots a letter; pages of the book that are kept; lines drawn at once
  const S = { cur: null, L: [], none: false, wait: null, on: false, t: 0, lost: 0, cv: null, g: null, cand: { id: null, x: 0, y: 0, t: 0 }, stats: { books: 0, pages: 0, steps: 0, worst: 0, freed: 0, tick: 0 }, stop: false /* tests: no steps by themselves */ };
  let grp = null, geoms = null, own = null, V = null;

  // ---------- shapes: the two pages, and both sides of the leaf that turns ----------
  function part(g, from, n, tri) { const o = new THREE.BufferGeometry(); for (const k in g.attributes) { const a = g.attributes[k]; o.setAttribute(k, new THREE.BufferAttribute(a.array.slice(from * a.itemSize, (from + n) * a.itemSize), a.itemSize)); } o.setIndex(tri.map(i => i - from)); return o; }
  function shapes() {
    if (geoms) return geoms; const b = PG.openBook(9, 'pages'), I = [...b.index.array].slice(0, b.groups[0].count), n = I.length / 6 * 4, half = n / 2, leaf = PG.turningPage(), m = leaf.attributes.position.count, J = [...leaf.index.array];
    // the leaf's curve is turned inside out half way (npc.js scales it by 1 - 2u), and that turns its normals round, not its triangles: so each side comes in two kinds
    const side = (back, flip) => { const g = part(leaf, 0, m, J); if (back) for (let i = 0; i < J.length; i += 3) g.index.array.set([J[i], J[i + 2], J[i + 1]], i); if (back !== flip) for (let i = 0; i < m * 3; i++) g.attributes.normal.array[i] *= -1; if (back) for (let i = 0; i < m; i++) g.attributes.uv.array[i * 2] = 1 - g.attributes.uv.array[i * 2]; return g; };
    return geoms = { L: part(b, 0, half, I.filter(i => i < half)), R: part(b, half, half, I.filter(i => i >= half)), F: [side(false, false), side(false, true)], B: [side(true, false), side(true, true)] };
  }
  const material = () => { const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0, vertexColors: true, transparent: true, opacity: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); m.defines = Object.assign({}, m.defines, { PEOPLE: '', FADES: '' }); return m; };   // as the paper in npc.js
  function build() { // behind the loading screen (start.js, warmSteps): four pages, not shown
    if (!scene3) return false; if (!grp) { const g = shapes(); grp = new THREE.Group(); own = {}; V = { m: new THREE.Matrix4(), p: new THREE.Matrix4(), a: new THREE.Vector3(), b: new THREE.Vector3() }; for (const k of ['L', 'R', 'F', 'B']) { const q = Array.isArray(g[k]) ? g[k][0] : g[k], m = own[k] = new THREE.InstancedMesh(q, material(), 1); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.frustumCulled = false; m.visible = false; m.matrixAutoUpdate = false; m.userData.pageText = k; grp.add(m); } }
    if (grp.parent !== scene) scene.add(grp); return true;
  }

  // ---------- which one is looked at ----------
  function sight(o) { // -> { x, y (its middle in the view, -1..1), off (from the middle of the view), px (dots a letter) }, or null
    const c = V.m.copy(o.M), e = c.elements, eye = V.b.setFromMatrixPosition(camera.matrixWorld), at = (x, y, z) => V.a.set(x, y, z).applyMatrix4(c), H = renderer && SAFE.on ? renderer.domElement.height : STILL.size() ? STILL.size() / camera.aspect : renderer.domElement.height;
    const m = at(0, PG.BK.y0 + PG.BK.h / 2, 0.05), dx = eye.x - m.x, dy = eye.y - m.y, dz = eye.z - m.z, d = Math.hypot(dx, dy, dz) || 1e-3, px = LETTER * camera.projectionMatrix.elements[5] * H / 2 / d; if (px < SEE.keep) return null;
    let slant = 0; for (const s of [-0.33, 0.33]) slant = Math.max(slant, ((e[8] + e[0] * s) * dx + (e[9] + e[1] * s) * dy + (e[10] + e[2] * s) * dz) / d); if (slant < SEE.slant) return null;   // the pages lean towards each other
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9, n = 0; for (const x of [-0.2, 0, 0.2]) for (const y of [PG.BK.y0, PG.BK.y0 + PG.BK.h]) { const p = at(x, y, Math.abs(x) * 0.42 + 0.01).applyMatrix4(camera.matrixWorldInverse); if (p.z > -0.03) continue; p.applyMatrix4(camera.projectionMatrix); n++; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); } if (n < 2) return null;
    const ox = Math.max(x0, Math.min(0, x1)), oy = Math.max(y0, Math.min(0, y1)); if (Math.abs(ox) > SEE.mid || Math.abs(oy) > SEE.mid) return null;
    const x = (x0 + x1) / 2, y = (y0 + y1) / 2; return { x, y, off: Math.hypot(ox, oy) * 4 + Math.hypot(x, y), px };
  }
  function hidden(o) { // a floor, a wall or a shelf between his eye and the pages: asked once, before anything is worked out
    const eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld), rc = new THREE.Raycaster(); rc.camera = camera; for (const x of [0, -0.1, 0.1]) { const v = new THREE.Vector3(x, PG.BK.y0 + PG.BK.h / 2, 0.07).applyMatrix4(o.M).sub(eye), d = v.length(); if (d < 0.7) return false; rc.set(eye, v.multiplyScalar(1 / d)); rc.far = d - 0.12; if (!rayLib(rc).length) return false; } return true;
  }
  const finest = () => LK.q.uq ? FINE.length - 1 : 0;   // Low: the coarsest
  function stepFor(px, was) { /*@dev*/ if (S.fine != null) return S.fine; /*@/dev*/ let i = 0; while (i < finest() && FINE[i] < px * 1.15) i++; return was != null && i > was && px < FINE[was] * 1.25 ? was : i; }

  // ---------- its letters ----------
  async function bytes(b, from, to) { // pages from .. to of the book as the reader gets it, as numbers
    if (window.FONTS_READY) await window.FONTS_READY; const a = from * BM.PAGE, n = (to - from) * BM.PAGE;
    try { const o = await MyB.plantedAt(b); if (o) { const B = await FP.book(o.id, ''), d = new Uint8Array(n); for (let i = 0; i < n; i++) d[i] = B.str.charCodeAt(a + i) - 32; return d; } } catch (e) { safeLog('page text: ' + e.message); }
    return (await call('open', { c: { side: b.side, shelf: b.shelf, vol: b.vol, floor: plain(b.floor), seg: plain(b.seg) } })).content.slice(a, a + n);
  }
  function read(q) { // the pages from the one before the open ones; the rest of the book is not kept
    if (q.busy) return; q.busy = true; const from = Math.max(0, q.left - 1), to = Math.min(BM.PAGES, from + WINDOW);
    bytes(q.b, from, to).then(d => { if (S.cur !== q) return; q.text = { from, to, d }; q.busy = false; q.fails = 0; S.stats.books++; }).catch(e => { q.busy = false; q.until = performance.now() + 3000 * ++q.fails; if (!e.beyond) safeLog('page text: ' + e.message); });
  }

  // ---------- one page, in pieces ----------
  function* drawing(j) {
    const W = j.W, H = j.H, t = j.tex; renderer.initTexture(t); yield 'room';
    if (!S.cv) { S.cv = document.createElement('canvas'); S.g = S.cv.getContext('2d', { willReadFrequently: true }); } const cw = W * PW / BM.COLS, row = H * ROW, cut = l => l <= 0 ? 0 : l >= BM.LINES ? H : Math.round(H * PY + l * row - row * 0.14);   // between the tails of one line and the heads of the next
    const face = getComputedStyle($('pageText')).fontFamily, tall = Math.ceil(row * (PIECE + 1) + H * PY); if (S.cv.width !== W || S.cv.height < tall) { S.cv.width = W; S.cv.height = tall; } S.g.textRendering = 'geometricPrecision'; /* letters stand where they belong, not on whole dots */ S.g.font = '100px ' + face; const em = cw / (S.g.measureText('n'.repeat(BM.COLS)).width / 100 / BM.COLS); yield 'pen';
    for (let l = 0; l < BM.LINES; l += PIECE) {
      const y0 = cut(l), y1 = cut(l + PIECE), g = S.g; g.setTransform(1, 0, 0, 1, 0, -y0); g.globalAlpha = 1; g.fillStyle = '#fff'; g.fillRect(0, y0, W, y1 - y0); g.fillStyle = INK; g.font = em.toFixed(3) + 'px ' + face; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      for (let i = Math.max(0, l - 1); i <= Math.min(BM.LINES - 1, l + PIECE); i++) { const s = j.s.slice(i * BM.COLS, (i + 1) * BM.COLS); if ((i < l || i === l + PIECE) && !s.includes('{')) continue; if (s.trim()) SCRIPTS.canvas(g, s, W * PX, H * (PY + FOOT) + i * row, cw, null, THICK); }
      if (!l || l + PIECE >= BM.LINES) { // the running head and the number of the page, as in the reader
        g.globalAlpha = 0.8; g.font = (em * 0.92).toFixed(3) + 'px ' + face; if (!l) { g.fillText(j.head[0], W * PX, H * 0.055); g.textAlign = 'right'; g.fillText(j.head[1], W * (PX + PW), H * 0.055); } else { g.textAlign = 'center'; g.fillText(String(j.page + 1), W * (PX + PW / 2), H * 0.962); } }
      const gl = renderer.getContext(); bind(t, gl); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, H - y1, W, y1 - y0, gl.LUMINANCE, gl.UNSIGNED_BYTE, crop(y1 - y0)); yield 'lines';
    }
    const gl = renderer.getContext(); bind(t, gl); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }
  const INK = '#1a1a1e', THICK = 0.03;   // printed a little stronger, as in the pictures of letters: so a page is as grey as the pattern
  function bind(t, gl) { renderer.state.bindTexture(gl.TEXTURE_2D, renderer.properties.get(t).__webglTexture); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); }
  const crop = h => S.g.getImageData(0, 0, S.cv.width, h);   // only the lines of this piece: the canvas is a little taller
  function texture(W, H) { const t = new THREE.DataTexture(null, W, H, THREE.LuminanceFormat); Object.assign(t, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, unpackAlignment: 1, flipY: true, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) }); t.needsUpdate = true; return t; }
  const free1 = p => { if (p && p.tex) { p.tex.dispose(); p.tex = null; } };
  function job(q) { // what is to be drawn next: the open pages first, then those a turn will show; then the open ones finer, if he has come closer
    if (!q.text || q.job) return q.job; const T = q.turn ? [q.left, q.left + 3, q.left + 1, q.left + 2] : [q.left, q.left + 1, q.left + 2, q.left + 3], want = T.filter(p => p >= 0 && p < BM.PAGES);
    for (const p of [...q.pages.keys()]) if (!want.includes(p)) { free1(q.pages.get(p)); q.pages.delete(p); }
    if (want.some(p => p < q.text.from || p >= q.text.to)) { if (performance.now() > (q.until || 0)) read(q); }
    const inks = SCRIPTS.show(), ready = p => p >= q.text.from && p < q.text.to, p = want.find(p => ready(p) && !(q.pages.get(p) && q.pages.get(p).inks === inks)), r = p != null ? p : want.find(p => ready(p) && q.pages.has(p) && q.pages.get(p).k < q.fine); if (r == null) return null;
    const W = Math.round(BM.COLS * FINE[q.fine] / PW), H = Math.round(W * SHAPE), a = (r - q.text.from) * BM.PAGE, j = { page: r, k: q.fine, W, H, inks, tex: texture(W, H), s: BM.textOf(q.text.d, a, a + BM.PAGE), head: ['Book ' + BM.fmtInt(q.b.vol + 1), 'Shelf ' + (q.b.shelf + 1)] }; j.it = drawing(j); return q.job = j;
  }
  function step() { // one piece, between two pictures
    const q = S.cur; if (!q || SAFE.on || q.lost !== SAFE.lost || renderer.getContext().isContextLost()) return false; const t0 = performance.now(); let j, r = null, end = false;
    if (q.job) { j = q.job; if ((r = j.it.next()).done) { end = true; q.job = null; const was = q.pages.get(j.page); q.pages.set(j.page, { tex: j.tex, k: j.k, s: j.s, inks: j.inks, W: j.W, H: j.H, alpha: was ? was.alpha : 0 }); free1(was); S.stats.pages++; } } else j = job(q);
    const ms = performance.now() - t0; S.stats.steps++; S.stats.worst = Math.max(S.stats.worst, ms); /*@dev*/ const k = end ? 'end' : r ? r.value : 'none', K = S.stats.kinds || (S.stats.kinds = {}); (K[k] || (K[k] = [])).push(ms); /*@/dev*/ return !!j;
  }

  // a piece, then a rest three times as long: beside a game that is short of time it takes no more than its share
  function pump() { if (S.pumping || S.stop) return; S.pumping = true; const go = () => { S.pumping = false; if (!S.cur || S.stop) return; const t = performance.now(); let more = false; try { more = step(); } catch (e) { safeLog('page text: ' + e.message); S.none = true; end(); } if (more) { S.pumping = true; setTimeout(go, Math.max(4, 3 * (performance.now() - t))); } }; setTimeout(go, 0); }

  // ---------- begin and end ----------
  function begin(o, w) { const b = o.book(); if (!b) return; S.cur = { id: o.id, b, left: o.left, turn: null, o, w, text: null, pages: new Map(), job: null, fine: stepFor(w.px), alpha: 0, away: 0, gone: 0, fails: 0, lost: SAFE.lost }; read(S.cur); }
  function end() { const q = S.cur; if (!q) return; S.cur = null; if (q.job) free1(q.job); q.pages.forEach(free1); q.pages.clear(); q.text = null; hide(); for (const k in own) own[k].material.map = LKX.white; S.stats.freed++; if (S.cv) { S.cv.width = S.cv.height = 1; } }
  function hide() { if (own) for (const k in own) own[k].visible = false; }
  function show(k, page, M, geo) { const m = own[k], p = page >= 0 && S.cur.pages.get(page); if (!p) { m.visible = false; return; } p.seen = S.frame; if (!p.alpha) { m.visible = false; return; } m.geometry = geo; if (m.material.map !== p.tex) m.material.map = p.tex; const e = m.instanceMatrix.array; for (let i = 0; i < 16; i++) e[i] = M.elements[i]; e[3] = 0; m.instanceMatrix.needsUpdate = true; const a = S.cur.alpha * p.alpha, s = a * a * (3 - 2 * a); m.material.opacity = s; m.material.transparent = s < 1; m.renderOrder = 1; m.visible = s > 0; }
  function place(q) { // the pages where their book is now
    const o = q.o, t = o.turn, g = o.geo || shapes(), l = o.left; show('L', l, o.M, g.L); show('R', t ? l + 3 : l + 1, o.M, g.R); if (t) { const f = t.u > 0.5 ? 1 : 0; show('F', l + 1, t.M, shapes().F[f]); show('B', l + 2, t.M, shapes().B[f]); } else own.F.visible = own.B.visible = false;
  }
  const able = () => !S.none && !SAFE.on && scene3 && renderer.capabilities.isWebGL2;
  function tick(now) { // once a picture, after all have said what lies open
    const L = S.L, t0 = performance.now(), dt = Math.max(0, Math.min(0.1, (now - (S.t || now)) / 1000)); S.t = now; if (!L.length && !S.cur) return; S.L = []; S.frame = (S.frame || 0) + 1;
    if (!able() || !build()) { end(); return; } if (S.cur && S.cur.lost !== SAFE.lost) end();
    camera.updateMatrixWorld(); let best = null, bw = null, mine = null; for (const o of L) { const w = sight(o), is = S.cur && o.id === S.cur.id; if (is) mine = { o, w }; if (!w || !is && w.px < SEE.from) continue; if (is) w.off -= 0.25; if (!bw || w.off < bw.off) { best = o; bw = w; } }
    // has the look come to rest on it?
    const C = S.cand; if (!best) C.id = null; else { const v = dt > 0 ? Math.hypot(bw.x - C.x, bw.y - C.y) / dt : 0; if (C.id !== best.id || v > 0.7) C.t = 0; else C.t += dt; C.id = best.id; C.x = bw.x; C.y = bw.y; }
    const rests = best && C.t >= SEE.rest, q = S.cur;
    if (q) {
      if (mine) { q.o = mine.o; q.left = mine.o.left; q.turn = mine.o.turn || null; q.gone = 0; if (mine.w) { q.w = mine.w; if (rests && best === mine.o) q.fine = Math.max(q.fine, stepFor(mine.w.px, q.fine)); } } else q.gone += dt;
      const looked = mine && mine.w && best === mine.o; q.away = looked ? 0 : q.away + dt; const leave = q.away > SEE.leave || rests && !looked || q.gone > 0.3;
      q.alpha = Math.max(0, Math.min(1, q.alpha + (leave ? -dt / 0.35 : dt / 0.45))); if (leave && (!q.alpha || !mine)) end(); else { if (mine) place(q); else hide(); for (const p of q.pages.values()) p.alpha = p.seen === S.frame ? Math.min(1, p.alpha + dt / 0.45) || 0.001 : 1; pump(); }
    }
    if (!S.cur && rests) { if (hidden(best)) C.t = -0.5; else begin(best, bw); } S.stats.tick = Math.max(S.stats.tick, performance.now() - t0);
  }
  const memory = () => { let n = 0; const q = S.cur; if (q) for (const p of [...q.pages.values(), q.job]) if (p) n += p.W * p.H * 4 / 3; return Math.round(n); };
  return { offer: o => { S.L.push(o); }, tick, build, free: id => { if (S.cur && S.cur.id === id) end(); }, at: () => S.cur ? { id: S.cur.id, left: S.cur.left, state: !S.cur.text ? 'reading' : S.cur.job ? 'drawing' : 'ready', alpha: S.cur.alpha } : null, memory, get on() { return !S.none; }, set on(v) { S.none = !v; if (!v) end(); }, /*@dev*/ S, SEE, FINE, step, end, sight, shapes, own: () => own, bytes, THICK, pattern: () => PG.printTex() /*@/dev*/ };
})();
