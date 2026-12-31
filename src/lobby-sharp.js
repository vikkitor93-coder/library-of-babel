// =====================================================================
// Closer is sharper: whoever stands before a picture of the gallery (or looks at it through the binoculars) sees it drawn from the letters of its book, as fine as the frame's
// place on the screen allows, a GIF as well as a drawing. The small picture (lobby-wall.js) stays behind it: it is there at once, it is enough from afar, and it stands in whenever
// this one cannot be had.
//   Who:     the picture that fills most of the screen, and one more. Half a second of looking, then its book is read (as before: the small picture is checked against it).
//            With data saving on, or on a slow line, a shared picture's book is read only once he has tapped the picture.
//   Letters: unpacked, checked and counted in a worker of their own. Kept as numbers, for two pictures at most; the store's answer is kept by the browser.
//   Drawing: by the graphics chip, in the room's own picture, dot of the screen by dot of the screen: which letter stands there (a small picture of numbers, one a letter, filled anew for every frame of a
//            GIF) and that letter out of the player's own prints (letterpic.js), one set for all. So it can be read however close one comes, and the more so through the binoculars, on a slow chip too.
//            Where a letter gets smaller than the screen can show, it goes over, by and by, into the even tone of its ink. A GIF of 17 frames and one of 1,700 take the same memory.
//   Given back: when he walks on. If the chip drops the picture, or the shader cannot be had, the small one is seen; the page's look never changes because of this.
// =====================================================================
const SHARP = { list: new Map(), none: false, chip: 'none', lost: 0, busy: false, hand: null, asked: new Map(), n: 0, t: 0, prints: null, dens: null, keep: null, mat: null, scn: null, cam: null, stats: { drawn: 0, worst: 0, tick: 0, made: 0, bytes: 0, ms: 0 } };
const SHARPMAX = { all: matchMedia('(pointer:coarse)').matches ? 40e6 : 80e6, many: 6, letters: matchMedia('(pointer:coarse)').matches ? 16e6 : 32e6 };   // letters kept of all pictures together (two are always had) and how many pictures at most; letters kept of one picture (a GIF with more of them shows fewer frames, as long as the ones it leaves out lasted)
const SHARPLOG = m => { try { safeLog('sharp pictures: ' + m); } catch (e) { } };

// ---------- the worker: a book out of the store or from this device -> its letters as numbers, and whether the small picture shows them ----------
function sharpCore(o) { // o: { data: letters 0..94 | packed: an entry of the store, across, down, small: [{ of (share of the way through), w, h, p }], max } -> { data, n, d, same }, or { no: true }
  const go = async () => {
    let data = o.data, n = o.n || 1, d = o.d || 100; const per = o.across * o.down * 3200;
    if (o.packed) {
      const u = o.packed, len = new DataView(u.buffer, u.byteOffset, u.byteLength).getUint32(5), head = JSON.parse(new TextDecoder().decode(u.subarray(9, 9 + len))), f = head.flip; if (u[0] !== 0x42 || u[1] !== 0x4C || u[3] !== 2 || head.st || head.md !== 'unbroken') return { no: true };
      let t = u.subarray(9 + len); if (u[4]) t = new Uint8Array(await new Response(new Blob([t]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); if (t.length > 4e7) return { no: true };
      if (f) { if (f.w !== o.across || f.h !== o.down) return { same: false }; n = f.n; d = f.d; } if (t.length < per * n) { const q = new Uint8Array(per * n).fill(32); q.set(t); t = q; } data = t; for (let i = 0; i < data.length; i++) { const v = data[i] - 32; data[i] = v > 0 && v < 95 ? v : 0; }
    }
    const at = k => { const from = k * per; return (x, y) => data[from + ((y / 40 | 0) * o.across + (x / 80 | 0)) * 3200 + (y % 40) * 80 + x % 80]; };
    const same = o.frames == null || o.frames === n ? o.small.every(s => wallSame({ across: o.across, down: o.down, w: s.w, h: s.h, p: s.p }, at(Math.floor(s.of * n)))) : false; if (!same) return { same };
    const times = Array.from({ length: n }, (_, k) => Math.max(20, Array.isArray(d) ? d[k % d.length] || 100 : d || 100)), room = Math.max(1, Math.floor(o.max / per));
    if (n > room) { const q = new Uint8Array(room * per), e = new Array(room).fill(0); for (let k = 0; k < room; k++) { const a = Math.floor(k * n / room), z = Math.floor((k + 1) * n / room); q.set(data.subarray(a * per, (a + 1) * per), k * per); for (let i = a; i < z; i++) e[k] += times[i]; } return { same, data: q, n: room, d: e, of: n }; }
    return { same, data: data.length > per * n ? data.slice(0, per * n) : data, n, d: times, of: n };
  };
  return go();
}
const sharpCode = () => `let INK=null;const wallInk=()=>({d:INK}),wallGrey=${wallGrey.toString()};\n${wallShade.toString()}\n${wallSame.toString()}\n${sharpCore.toString()}\nonmessage=async e=>{const m=e.data;if(m.ink){INK=m.ink;return;}let r;try{r=await sharpCore(m.o);}catch(x){r={err:String(x&&x.message||x)};}postMessage({id:m.id,r},r.data?[r.data.buffer]:[]);};`;
function sharpAsk(o) { // in the worker; without one, here (a stop, but only where there is no worker at all)
  if (window.__noSharpWorker) return sharpCore(o); let w = SHARP.hand; if (!w) { w = SHARP.hand = new Worker(URL.createObjectURL(new Blob([sharpCode()], { type: 'text/javascript' }))); w.postMessage({ ink: wallInk().d }); w.onmessage = e => { const f = SHARP.asked.get(e.data.id); if (f) f(e.data.r); }; w.onerror = e => { if (e.preventDefault) e.preventDefault(); SHARP.hand = null; for (const f of [...SHARP.asked.values()]) f({ err: 'no worker' }); }; }
  return new Promise(res => { const id = ++SHARP.n, t = setTimeout(() => done({ err: 'the worker does not answer' }), 60000), done = r => { clearTimeout(t); SHARP.asked.delete(id); res(r); }; SHARP.asked.set(id, done); w.postMessage({ id, o }, [(o.data || o.packed).buffer]); });
}
const sharpThrift = () => { const c = navigator.connection; return !!c && (!!c.saveData || /2g|3g/.test(c.effectiveType || '')); };
async function sharpLetters(w) { // -> { data, n, d, same }. The book is read as the player reads it
  if (!WALLINK.d) { await startPause(); wallInk(); await startPause(); }   // a piece of work of its own
  const o = { across: w.across, down: w.down, small: [{ of: 0, w: w.w, h: w.h, p: w.p.slice() }], max: SHARPMAX.letters }; let film = null;
  if (w.anim) { film = BabelGal.filmRead(await filmBytes(w)); if (!film || film.shots !== w.anim.shots) return { same: false }; o.frames = w.anim.frames; for (const s of [0, film.shots >> 1, film.shots - 1]) o.small.push({ of: s / film.shots + 1e-9, w: film.fw, h: film.fh, p: film.dots.slice(s * film.bytes, (s + 1) * film.bytes) }); }
  if (w.local) { const k = await wallKeptGif(w.local); if (!k) throw new Error('it is no longer on this device'); return sharpAsk(Object.assign(o, { packed: k.text.slice() })); }
  const got = w.anim && BabelShare.find('#' + w.code); if (got && got.id != null && BabelShare.store) { const r = await sharpAsk(Object.assign({}, o, { packed: await BabelShare.store.get(got.id), small: o.small.map(s => Object.assign({}, s)) })); if (r.err) throw new Error(r.err); if (!r.no) return r; }
  const P = await wallPages(w), per = w.across * w.down; if (w.anim) { if (!P.meta || !P.vols) return { same: false }; const n = P.meta.n, all = new Uint8Array(Math.min(4e7, n * per * BM.PAGE)); if (P.meta.w !== w.across || P.meta.h !== w.down || n !== w.anim.frames) return { same: false }; for (let v = 0; v < P.vols.length && v * BM.N < all.length; v++) { all.set((await BabelFlip.contentOf(P.vols[v])).subarray(0, Math.min(BM.N, all.length - v * BM.N)), v * BM.N); await startPause(); } return sharpAsk(Object.assign(o, { data: all, d: P.meta.d, n })); }
  const data = new Uint8Array(per * BM.PAGE); if (P.content) data.set(P.content.subarray(P.first * BM.PAGE, (P.first + per) * BM.PAGE)); else { let t = performance.now(), i = 0; for (let p = 0; p < per; p++) { const x0 = p % w.across * 80, y0 = (p / w.across | 0) * 40; for (let y = 0; y < 40; y++) for (let x = 0; x < 80; x++) data[i++] = P.at(x0 + x, y0 + y); if (performance.now() - t > 6) { await startPause(); t = performance.now(); } } }
  return sharpAsk(Object.assign(o, { data }));
}

// ---------- the chip: a picture made of letters ----------
// uT: one dot a letter of the frame that is shown (red: which letter, green: its share of ink, with all smaller sizes of that); uA: the prints; uN: letters across and lines. uv from below
const SHARPGLSL = `
precision highp int; precision highp sampler2D; precision highp sampler2DArray;
uniform sampler2D uT; uniform sampler2DArray uA; uniform vec2 uN; uniform vec3 uPaper, uInk;
vec3 lettersSeen(vec2 uv) {
  vec2 p = vec2(uv.x, 1.0 - uv.y), q = p * uN, a = dFdx(q), b = dFdy(q);
  float per = length(vec2(a.x, b.x)), tone = smoothstep(0.36, 0.85, per), ink = 0.0;   // per: letters in a dot of the screen. From three dots a letter on it is the letter, at little more than one its tone
  if (tone > 0.0) { vec2 at = max(length(a), length(b)) < 1.01 ? (floor(q) + 0.5) / uN : p; ink = textureGrad(uT, at, a / uN, b / uN).g * tone; }
  if (tone < 1.0) { int n = int(texelFetch(uT, ivec2(clamp(q, vec2(0.0), uN - 1.0)), 0).r * 255.0 + 0.5); ink += textureGrad(uA, vec3(fract(q), float(n)), a * 0.7, b * 0.7).r * (1.0 - tone); }
  return mix(uPaper, uInk, ink);
}
`;
const SHARP_FS = SHARPGLSL + `uniform vec2 uO; void main() { gl_FragColor = vec4(lettersSeen(gl_FragCoord.xy / uO), 1.0); }`;   // the same into a picture by itself: to see that the chip draws it truly, and for the tests
function sharpSheet(nx, ny) { // the small picture of numbers of one frame of nx x ny pages
  const data = new Uint8Array(nx * 80 * ny * 40 * 2), tex = new THREE.DataTexture(data, nx * 80, ny * 40, THREE.RGFormat);
  Object.assign(tex, { internalFormat: 'RG8', magFilter: THREE.NearestFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, unpackAlignment: 1, anisotropy: 4 }); return { nx, ny, data, tex };
}
function sharpFill(S, pages) { // pages: the letters (0..94), page after page, as they stand in the book
  const { nx, ny, data } = S, D = SHARP.dens, wide = nx * 160;
  for (let p = 0, i = 0; p < nx * ny; p++) { const x0 = (p % nx) * 160, y0 = (p / nx | 0) * 40; for (let l = 0; l < 40; l++) for (let c = 0, o = (y0 + l) * wide + x0; c < 80; c++, o += 2) { const v = pages[i++]; data[o] = v; data[o + 1] = D[v]; } }
  S.tex.needsUpdate = true;
}
const sharpUniforms = S => ({ uT: { value: S.tex }, uA: { value: SHARP.prints }, uN: { value: new THREE.Vector2(S.nx * 80, S.ny * 40) }, uPaper: { value: new THREE.Vector3(...BabelLetters.PAPER.map(v => v / 255)) }, uInk: { value: new THREE.Vector3(...BabelLetters.INKC.map(v => v / 255)) } });
function sharpMesh(i, w, S) { // the sheet in frame i, lit by the room like everything in it
  const mesh = wallFace(i, w, S.tex, (u, v) => [u, v], 0.003), m = ldMaterial(S.tex, 'gal', { u: Object.assign(sharpUniforms(S), { uArt: ldPicture(0, 0) }), m: { defines: { LETTERS: 1 } } });
  m.fragmentShader = SHARPGLSL + m.fragmentShader; mesh.material.dispose(); mesh.material = m; return mesh;
}
function sharpMake(p) { // what the chip needs, still without asking the driver for anything
  const a = SHARP.prints = new THREE.DataTexture2DArray(p.big, 64, 128, 95); SHARP.dens = Uint8Array.from({ length: 256 }, (_, i) => Math.round(255 * Math.min(1, p.dens[i] || 0)));
  Object.assign(a, { format: THREE.RedFormat, type: THREE.UnsignedByteType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, unpackAlignment: 1, anisotropy: 4 }); a.needsUpdate = true;
  const S = sharpSheet(1, 1), m = SHARP.mat = new THREE.ShaderMaterial({ uniforms: Object.assign(sharpUniforms(S), { uO: { value: new THREE.Vector2(1, 1) } }), vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: SHARP_FS, depthTest: false, depthWrite: false }); m.type = 'BabelLetters';
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; SHARP.scn = new THREE.Scene(); SHARP.scn.add(mesh); SHARP.cam = new THREE.Camera(); S.tex.dispose();
  SHARP.keep = sharpMesh(4, { across: 1, down: 1 }, sharpSheet(1, 1)); SHARP.keep.material.uniforms.uArt.value.y = 1;   // kept, so that the room's shader for letters stays built
  return [mesh, SHARP.keep];
}
const sharpProgram = () => (renderer.info.programs || []).find(p => p.name === 'BabelLetters');   // (safe.js leaves this one out when it looks for faulty shaders: a fault here is dealt with here)
const sharpRT = (W, H) => new THREE.WebGLRenderTarget(W, H, { format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false });
function sharpPut(rt, data, nx, ny) { // these letters into that picture (the chip check and the tests)
  const S = sharpSheet(nx, ny), U = SHARP.mat.uniforms; sharpFill(S, data); U.uT.value = S.tex; U.uN.value.set(nx * 80, ny * 40); U.uO.value.set(rt.width, rt.height);
  const was = renderer.getRenderTarget(), auto = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(rt); try { renderer.render(SHARP.scn, SHARP.cam); } finally { renderer.setRenderTarget(was); renderer.autoClear = auto; S.tex.dispose(); }
}
async function sharpChip() { // 'ready' or 'off'. The prints in small pieces, the shader without waiting for the driver, and one small picture to see whether it draws truly
  if (SHARP.chip !== 'none') return SHARP.chip; const gl = renderer.getContext(), lost = SAFE.lost, gone = () => lost !== SAFE.lost || gl.isContextLost(); if (SAFE.on) return 'off'; if (!renderer.capabilities.isWebGL2 || gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS) < 95) return SHARP.chip = 'off'; SHARP.chip = 'making';
  try {
    const p = await BabelLetters.printSoon(BabelLetters.STD, startPause); await startPause(); const meshes = sharpMake(p); await startPause(); const ok = await shadersFirst(meshes, null, 30000); if (gone()) { SHARP.chip = 'none'; return 'none'; }
    const q = sharpProgram(); if (!ok || !q || gl.getProgramParameter(q.program, gl.LINK_STATUS) === false) throw new Error('the shader cannot be had here: ' + (q ? gl.getProgramInfoLog(q.program) : 'none')); renderer.initTexture(SHARP.prints); await startPause(); if (gone()) { SHARP.chip = 'none'; return 'none'; }
    // left half empty, right half the letter with the most ink
    let top = 1; for (let i = 1; i < 95; i++) if (p.dens[i] > p.dens[top]) top = i; const data = new Uint8Array(BM.PAGE); for (let i = 0; i < BM.PAGE; i++) if (i % 80 >= 40) data[i] = top; const rt = sharpRT(32, 32); sharpPut(rt, data, 1, 1); await chipDone(5000); if (gone()) { SHARP.chip = 'none'; return 'none'; }
    const px = new Uint8Array(32 * 32 * 4); renderer.readRenderTargetPixels(rt, 0, 0, 32, 32, px); rt.dispose(); let l = 0, r = 0; for (let i = 0; i < 1024; i++) if (i % 32 < 15) l += px[i * 4 + 1] / 480; else if (i % 32 > 16) r += px[i * 4 + 1] / 480; const P = BabelLetters.PAPER[1], want = P + (BabelLetters.INKC[1] - P) * p.dens[top];
    if (Math.abs(l - P) > 6 || Math.abs(r - want) > 14) throw new Error('it draws wrongly here: ' + [l, P, r, want].map(Math.round)); return SHARP.chip = 'ready';
  } catch (e) { if (gone()) { SHARP.chip = 'none'; return 'none'; } SHARPLOG(e.message); sharpBare(); return SHARP.chip = 'off'; }
}
function sharpBare() { for (const k of ['prints', 'mat']) if (SHARP[k]) { SHARP[k].dispose(); SHARP[k] = null; } const m = SHARP.keep; if (m) { m.geometry.dispose(); m.material.uniforms.uT.value.dispose(); m.material.dispose(); SHARP.keep = null; } SHARP.scn = null; }

// ---------- one picture ----------
const sharpBytes = S => S.data.length * 4 / 3, sharpUsed = () => { let n = 0; for (const s of SHARP.list.values()) if (s.sheet) n += sharpBytes(s.sheet); return n; };
function sharpFree(s, all) { // all: its letters, too
  if (s.mesh) { LD.scene.remove(s.mesh); s.mesh.geometry.dispose(); s.mesh.material.dispose(); s.mesh = null; LOB.bust++; } if (s.sheet) { s.sheet.tex.dispose(); s.sheet = null; } if (s.hand) { s.hand.dispose(); s.hand = null; } s.k = -1; s.alpha = 0; if (all) { s.dead = true; s.data = null; SHARP.list.delete(s.w); }
}
function wallDull() { for (const s of [...SHARP.list.values()]) sharpFree(s, true); }
function sharpFrame(s, now) { let t = now % s.total, k = 0; while (k < s.n - 1 && t >= s.d[k]) t -= s.d[k++]; return k; }
function sharpDraw(s, k) { const t0 = performance.now(), per = s.w.across * s.w.down * BM.PAGE; sharpFill(s.sheet, s.data.subarray(k * per, (k + 1) * per)); s.k = k; s.seen++; SHARP.stats.drawn++; SHARP.stats.worst = Math.max(SHARP.stats.worst, performance.now() - t0); LOB.bust++; }
function sharpHang(s, tex) { s.mesh = wallFace(s.i, s.w, tex, (u, v) => [u, v], 0.003); s.mesh.material.uniforms.uArt = ldPicture(-1, s.alpha); s.mesh.material.transparent = s.alpha < 1; s.mesh.renderOrder = 2; LD.scene.add(s.mesh); LOB.bust++; }
function sharpFit(s, now) { // its sheet of letters, made when it is first seen
  if (s.sheet) return; s.sheet = sharpSheet(s.w.across, s.w.down); sharpDraw(s, s.n > 1 ? sharpFrame(s, now) : 0);
  s.mesh = sharpMesh(s.i, s.w, s.sheet); s.mesh.material.uniforms.uArt.value.y = s.alpha; s.mesh.material.transparent = true; s.mesh.renderOrder = 2; LD.scene.add(s.mesh); SHARP.stats.made++; SHARP.stats.bytes = sharpUsed(); LOB.bust++;
}
async function sharpByHand(s) { // no shader: a drawing is drawn letter by letter as before, a GIF stays as it is
  if (s.hand) return; const w = s.w, m = Math.max(w.across, w.down), S = renderer.capabilities.maxTextureSize >= 4096 ? 1024 : 512, cv = document.createElement('canvas'), per = w.across; cv.width = Math.round(S * w.across / m); cv.height = Math.round(S * w.down / m); keptPen(cv); s.hand = { dispose() { } }; const D = s.data;
  const P = await BabelLetters.printSoon(BabelLetters.STD, startPause); await wallSlow(wallDraw(cv, (x, y) => D[((y / 40 | 0) * per + (x / 80 | 0)) * BM.PAGE + (y % 40) * 80 + x % 80], w.across, w.down, true, P.dens)); if (s.dead || !LOB.on) return; const mip = renderer.capabilities.isWebGL2; s.hand = ldTexture(cv, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, generateMipmaps: mip, minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter }); s.seen = 1; sharpHang(s, s.hand);
}

// ---------- who ----------
function sharpWish() { // the pictures that fill enough of the screen, the largest first: [{ i, w, px (the long side in dots of the screen) }]
  const m = LOB.me, W = renderer.domElement.width, H = renderer.domElement.height, f = H / 2 / Math.tan(T.fov * Math.PI / 360) * LENS.k, fx = -Math.sin(m.yaw), fz = -Math.cos(m.yaw), L = []; if (SHARP.none || lobRoom(m) !== 'gal' && LENS.k < 1.5) return L;
  for (const p of LOB.B.picks) {
    if (p.what !== 'picture') continue; const w = WALL.list[p.n]; if (!w || !w.p || w.bad || HV.wall && p.n === HV.i) continue; const dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz), slant = -(dx * p.s + dz * p.c) / Math.max(0.01, d), ahead = dx * fx + dz * fz; if (slant < 0.15 || ahead < 0.3) continue;
    const F = wallFit(w.across, w.down, wallStyle(w)), pw = F.fw * (F.box[2] - F.box[0]) * f / ahead, ph = F.fh * (F.box[3] - F.box[1]) * f / ahead, x = (dx * -fz + dz * fx) * f / ahead, y = (LOBBY.PICY - LOB.eye - m.y) * f / ahead - Math.tan(m.pitch) * f; const vx = Math.max(0, Math.min(W / 2, x + pw * slant / 2) - Math.max(-W / 2, x - pw * slant / 2)), vy = Math.max(0, Math.min(H / 2, y + ph / 2) - Math.max(-H / 2, y - ph / 2)), seen = vx * vy / (pw * slant * ph); if (seen < 0.12) continue;
    const s = SHARP.list.get(w), px = Math.max(pw, ph); if (px < Math.min(W, H) * (s ? 0.2 : 0.28)) continue;
    L.push({ i: p.n, w, px, area: vx * vy * (s && s.data ? 1.4 : 1) });
  }
  let sum = 0; return L.sort((a, b) => b.area - a.area).filter((q, k) => { sum += Math.min(SHARPMAX.letters, q.w.across * q.w.down * BM.PAGE * (q.w.anim ? q.w.anim.frames : 1)); return k < 2 || sum <= SHARPMAX.all; }).slice(0, SHARPMAX.many);
}
async function sharpRead(s) { // his book, once he has looked for half a second
  SHARP.busy = true; s.state = 'reading'; for (const q of [...SHARP.list.values()]) if (q !== s && q.away) { if (q.mesh) q.leave = true; else sharpFree(q, true); }   /* room for its letters */ const t0 = performance.now(); try { const r = await sharpLetters(s.w); if (r.err) throw new Error(r.err); if (r.same === false || r.no) { if (!s.dead || WALL.list.includes(s.w)) wallBad(s.w); sharpFree(s, true); return; } s.w.checked = true; if (s.dead) return; Object.assign(s, { data: r.data, n: r.n, d: r.d, of: r.of, total: r.d.reduce((a, b) => a + b, 0), state: 'read', took: performance.now() - t0 }); }
  catch (e) { s.w.dull = performance.now() + 20000; sharpFree(s, true); } finally { SHARP.busy = false; }
}
function sharpTick(now) { const t = performance.now(); try { sharpLook(now); } finally { SHARP.stats.tick = Math.max(SHARP.stats.tick, performance.now() - t); } }   // every picture of the lobby
function sharpLook(now) {
  const gl = renderer.getContext(); if (SHARP.lost !== SAFE.lost) { SHARP.lost = SAFE.lost; for (const s of [...SHARP.list.values()]) { sharpFree(s, s.state === 'ok' && !s.data); if (s.state === 'ok') s.state = 'read'; } sharpBare(); if (SHARP.chip !== 'making') SHARP.chip = 'none'; } if (gl.isContextLost() || !LD.scene) return;   // the chip dropped everything: the small pictures stand in, and this is made again
  if (now - SHARP.t > 90) { SHARP.t = now; const L = sharpWish(), set = new Set(L.map(q => q.w)); for (const s of [...SHARP.list.values()]) if (!set.has(s.w)) { if (!s.away) s.away = now; if (s.bad || s.w.bad || !WALL.list.includes(s.w) || now - s.away > (s.sheet ? 2500 : 8000)) { if (s.sheet || s.hand && !s.w.bad) s.leave = true; else if (now - s.away > 8000 || s.w.bad || !s.data) sharpFree(s, true); } }
    for (const q of L) { let s = SHARP.list.get(q.w); if (s) { s.px = q.px; s.away = 0; s.leave = false; continue; } if (!q.w.dull || now > q.w.dull) SHARP.list.set(q.w, { w: q.w, i: q.i, px: q.px, state: 'seen', t: now, k: -1, n: 1, seen: 0, alpha: 0, away: 0 }); } }
  if (sheetCovers()) return;   // nobody sees the wall
  for (const s of SHARP.list.values()) {
    if (s.away && s.state === 'seen') { sharpFree(s, true); continue; }
    if (s.state === 'seen') { if (now - s.t > 450 && !SHARP.busy && (s.w.local || s.w.rows || s.w.tapped || wallKept.has(s.w) || !sharpThrift())) sharpRead(s); continue; }
    if (s.state === 'read') { if (s.away) continue; if (SHARP.chip === 'none' && !SAFE.on) sharpChip(); const max = renderer.capabilities.maxTextureSize; if (SHARP.chip === 'off' || SAFE.on || s.w.across * 80 > max || s.w.down * 40 > max) { s.state = 'ok'; if (s.n > 1) s.data = null; else sharpByHand(s); } else if (SHARP.chip === 'ready') s.state = 'ok'; continue; }
    if (s.state !== 'ok') continue;
    if (SHARP.chip === 'ready') try { if (!s.leave && !s.away && !s.hand) sharpFit(s, now); if (s.sheet && s.n > 1) { const k = sharpFrame(s, now); if (k !== s.k) sharpDraw(s, k); } } catch (e) { SHARPLOG(e.message); SHARP.chip = 'off'; for (const q of SHARP.list.values()) sharpFree(q); sharpBare(); return; }
    if (s.mesh) { const to = s.leave ? 0 : 1, dt = Math.min(0.1, (now - (s.fadeT || now)) / 1000); s.fadeT = now; if (s.alpha !== to) { s.alpha = to ? Math.min(1, s.alpha + dt * 3.6) : Math.max(0, s.alpha - dt * 3.6); s.mesh.material.uniforms.uArt.value.y = s.alpha * s.alpha * (3 - 2 * s.alpha); s.mesh.material.transparent = s.alpha < 1; LOB.bust++; } else if (s.leave) { sharpFree(s); s.state = 'read'; s.leave = false; } }
  }
}
/*@dev*/
window.BabelSharp = { SHARP, max: SHARPMAX, of: w => SHARP.list.get(w), wish: sharpWish, tick: sharpTick, put: sharpPut, RT: sharpRT, info: () => ({ chip: SHARP.chip, used: Math.round(sharpUsed() / 1e5) / 10, stats: SHARP.stats, list: [...SHARP.list.values()].map(s => ({ i: s.i, state: s.state, px: Math.round(s.px), size: s.sheet && [s.sheet.nx * 80, s.sheet.ny * 40], n: s.n, k: s.k, seen: s.seen, took: Math.round(s.took), alpha: s.alpha })) }) };
{ // a button: the pictures before one as they were without this, and back; and what it takes just now
  const b = document.createElement('button'), say = () => { const L = [...SHARP.list.values()].filter(q => q.sheet); b.textContent = 'Near pictures in letters: ' + (SHARP.none ? 'off' : 'on') + (L.length ? ' (' + L.map(q => q.sheet.nx * 80 + ' x ' + q.sheet.ny * 40).join(', ') + ' letters, ' + Math.round(sharpUsed() / 1e5) / 10 + ' MB)' : ''); };
  b.type = 'button'; b.id = 'dSharp'; b.className = 'wide'; b.onclick = () => { SHARP.none = !SHARP.none; say(); }; say(); $('dev').querySelector('.sh-body').prepend(b); new MutationObserver(say).observe($('dev'), { attributes: true, attributeFilter: ['class'] });
}
/*@/dev*/
