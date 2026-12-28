// =====================================================================
// Closer is sharper: whoever stands before a picture of the gallery (or looks at it through the binoculars) sees it drawn from the letters of its book, as fine as the frame's
// place on the screen allows, a GIF as well as a drawing. The small picture (lobby-wall.js) stays behind it: it is there at once, it is enough from afar, and it stands in whenever
// this one cannot be had.
//   Who:     the picture that fills most of the screen, and one more. Half a second of looking, then its book is read (as before: the small picture is checked against it).
//            With data saving on, or on a slow line, a shared picture's book is read only once he has tapped the picture.
//   Letters: unpacked, checked and counted in a worker of their own. Kept as numbers, for two pictures at most; the store's answer is kept by the browser.
//   Drawing: by the graphics chip, one frame at a time, with the same rule and the same prints as the player (letterpic.js), into a picture of the size it has on the screen, with
//            all smaller sizes of it; the room then lights it like any other. A GIF of 17 frames and one of 1,700 take the same graphics memory.
//   Given back: when he walks on. If the chip drops the picture, or the shader cannot be had, the small one is seen; the page's look never changes because of this.
// =====================================================================
const SHARP = { list: new Map(), none: false, chip: 'none', lost: 0, busy: false, hand: null, asked: new Map(), n: 0, t: 0, cap: 2048, over: 0, text: null, prints: null, mat: null, scn: null, cam: null, free: false /* tests: always, and as large as asked for */, stats: { drawn: 0, worst: 0, tick: 0, made: 0, bytes: 0, ms: 0 } };
const SHARPMAX = { mem: 32e6, letters: matchMedia('(pointer:coarse)').matches ? 16e6 : 32e6 };   // graphics memory for all of it; letters kept of one picture (a GIF with more of them shows fewer frames, as long as the ones it leaves out lasted)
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

// ---------- the chip: letters into a picture ----------
const SHARPSLIM = 0.09;   // how far the strokes of the heavy print stand out over the book's own, in widths of a letter
const SHARP_FS = `
#define SLIM ${SHARPSLIM}
precision highp int; precision highp sampler2D; precision highp sampler2DArray;
uniform sampler2D uT; uniform sampler2DArray uA; uniform vec4 uO; uniform ivec4 uG; uniform vec3 uPaper, uInk; uniform float uSoft;   // uO: letters and lines in a dot, height, which size of the prints; uG: pages across, down, looks each way in a dot
int letter(ivec2 c) { return c.x < 0 || c.y < 0 || c.x >= uG.x * 80 || c.y >= uG.y * 40 ? 0 : int(texelFetch(uT, ivec2((c.y % 40) * 80 + c.x % 80, (c.y / 40) * uG.x + c.x / 80), 0).r * 255.0 + 0.5); }
float slim(vec2 q, float n) { return min(min(textureLod(uA, vec3(q + vec2(SLIM, 0.0), n), uO.w).r, textureLod(uA, vec3(q - vec2(SLIM, 0.0), n), uO.w).r), min(textureLod(uA, vec3(q + vec2(0.0, SLIM * 0.5), n), uO.w).r, textureLod(uA, vec3(q - vec2(0.0, SLIM * 0.5), n), uO.w).r)); }   // the letter without what the heavy print adds to its strokes
float rest(ivec2 c) { int n = letter(c); return n > 0 ? texelFetch(uA, ivec3(n % 64, n / 64, 0), 0).r : 0.0; }   // the grey that has to lie round a slim letter so that it is as dark as the heavy one (sharpRest, in the place of the space, which has no ink)
void main() { // the player's own rule (letterpic.js): a dot gets the share of ink that the letters under it have
  vec2 at = vec2(gl_FragCoord.x, uO.z - gl_FragCoord.y); float sum = 0.0, thin = 0.0; int N = uG.z;
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) {
    vec2 q = (at - 0.5 + (vec2(float(i), float(j)) + 0.5) / float(N)) * uO.xy, f = floor(q); int n = letter(ivec2(f)); if (n > 0) { sum += textureLod(uA, vec3(q - f, float(n)), uO.w).r; if (uSoft > 0.0) thin += slim(q - f, float(n)); }
  }
  sum /= float(N * N); if (uSoft > 0.0) { // large letters: slim, as the book prints them, and what the heavy print has more of ink lies between them as an even grey. So it is as dark as in the player, and a face stays a face from close by
    vec2 q = at * uO.xy - 0.5, f = fract(q); ivec2 c = ivec2(floor(q)); float d = mix(mix(rest(c), rest(c + ivec2(1, 0)), f.x), mix(rest(c + ivec2(0, 1)), rest(c + ivec2(1, 1)), f.x), f.y); thin /= float(N * N); sum = mix(sum, thin + (1.0 - thin) * d, uSoft); }
  gl_FragColor = vec4(mix(uPaper, uInk, sum), 1.0);
}`;
async function sharpRest(p) { // -> the prints, and in the place of the space for each letter the grey round its slim form
  const all = p.big.slice(), W = 16, H = 32, g = new Float32Array(W * H), at = (x, y) => { x = Math.max(0, Math.min(W - 1, x)); y = Math.max(0, Math.min(H - 1, y)); const a = x | 0, b = y | 0, c = Math.min(W - 1, a + 1), d = Math.min(H - 1, b + 1), u = x - a, v = y - b; return (g[b * W + a] * (1 - u) + g[b * W + c] * u) * (1 - v) + (g[d * W + a] * (1 - u) + g[d * W + c] * u) * v; }, e = SHARPSLIM * W;
  for (let i = 1; i < 95; i++) {
    g.fill(0); for (let y = 0; y < 64; y++) for (let x = 0; x < 32; x++) g[(y >> 1) * W + (x >> 1)] += p.small[(i * 64 + y) * 32 + x] / 1020; let t = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) t += Math.min(at(x + e, y), at(x - e, y), at(x, y + e), at(x, y - e)) / (W * H);
    all[i] = Math.round(255 * Math.max(0, (p.dens[i] - t) / (1 - t))); if (i % 16 === 0) await startPause();
  }
  return all;
}
const sharpProgram = () => (renderer.info.programs || []).find(p => p.name === 'BabelLetters');   // (safe.js leaves this one out when it looks for faulty shaders: a fault here is dealt with here)
function sharpMake(big) { // what the chip needs, still without asking the driver for anything
  const paper = BabelLetters.PAPER.map(v => v / 255), ink = BabelLetters.INKC.map(v => v / 255), t = SHARP.text = new THREE.DataTexture(new Uint8Array(BM.PAGE), BM.PAGE, 1, THREE.LuminanceFormat), a = SHARP.prints = new THREE.DataTexture2DArray(big, 64, 128, 95);
  Object.assign(t, { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, generateMipmaps: false, unpackAlignment: 1 }); Object.assign(a, { format: THREE.RedFormat, type: THREE.UnsignedByteType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, unpackAlignment: 1 }); a.needsUpdate = true;
  const m = SHARP.mat = new THREE.ShaderMaterial({ uniforms: { uT: { value: t }, uA: { value: a }, uO: { value: new THREE.Vector4() }, uG: { value: [1, 1, 1, 0] }, uPaper: { value: new THREE.Vector3(...paper) }, uInk: { value: new THREE.Vector3(...ink) }, uSoft: { value: 0 } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: SHARP_FS, depthTest: false, depthWrite: false }); m.type = 'BabelLetters';
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; SHARP.scn = new THREE.Scene(); SHARP.scn.add(mesh); SHARP.cam = new THREE.Camera(); return mesh;
}
function sharpRT(W, H) { const t = new THREE.WebGLRenderTarget(W, H, { format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 }); return t; }
function sharpPut(rt, data, nx, ny) { // these letters into that picture
  const m = SHARP.mat, U = m.uniforms, cw = rt.width / (nx * 80), n = cw > 12 ? 1 : cw > 2 ? 2 : cw > 1 ? 3 : 4, t = SHARP.text; t.image = { data, width: BM.PAGE, height: nx * ny }; t.needsUpdate = true;
  U.uO.value.set(nx * 80 / rt.width, ny * 40 / rt.height, rt.height, Math.max(0, Math.log2(64 / cw / n) - (n > 1 ? 0.35 : 0.5))); U.uG.value = [nx, ny, n, 0]; U.uSoft.value = Math.max(0, Math.min(1, (cw - 3) / 5)); const was = renderer.getRenderTarget(), auto = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(rt); try { renderer.render(SHARP.scn, SHARP.cam); } finally { renderer.setRenderTarget(was); renderer.autoClear = auto; }
}
async function sharpChip() { // 'ready' or 'off'. The prints in small pieces, the shader without waiting for the driver, and one small picture to see whether it draws truly
  if (SHARP.chip !== 'none') return SHARP.chip; const gl = renderer.getContext(), lost = SAFE.lost, gone = () => lost !== SAFE.lost || gl.isContextLost(); if (SAFE.on) return 'off'; if (!renderer.capabilities.isWebGL2 || gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS) < 95) return SHARP.chip = 'off'; SHARP.chip = 'making';
  try {
    const p = await BabelLetters.printSoon(BabelLetters.STD, startPause), mesh = sharpMake(await sharpRest(p)); await startPause(); const ok = await shadersFirst([mesh], null, 30000); if (gone()) { SHARP.chip = 'none'; return 'none'; }
    const q = sharpProgram(); if (!ok || !q || gl.getProgramParameter(q.program, gl.LINK_STATUS) === false) throw new Error('the shader cannot be had here: ' + (q ? gl.getProgramInfoLog(q.program) : 'none')); renderer.initTexture(SHARP.prints); await startPause(); if (gone()) { SHARP.chip = 'none'; return 'none'; }
    // left half empty, right half the letter with the most ink
    let top = 1; for (let i = 1; i < 95; i++) if (p.dens[i] > p.dens[top]) top = i; const data = new Uint8Array(BM.PAGE); for (let i = 0; i < BM.PAGE; i++) if (i % 80 >= 40) data[i] = top; const rt = sharpRT(32, 32); sharpPut(rt, data, 1, 1); await chipDone(5000); if (gone()) { SHARP.chip = 'none'; return 'none'; }
    const px = new Uint8Array(32 * 32 * 4); renderer.readRenderTargetPixels(rt, 0, 0, 32, 32, px); rt.dispose(); let l = 0, r = 0; for (let i = 0; i < 1024; i++) if (i % 32 < 15) l += px[i * 4 + 1] / 480; else if (i % 32 > 16) r += px[i * 4 + 1] / 480; const P = BabelLetters.PAPER[1], want = P + (BabelLetters.INKC[1] - P) * p.dens[top];
    if (Math.abs(l - P) > 6 || Math.abs(r - want) > 14) throw new Error('it draws wrongly here: ' + [l, P, r, want].map(Math.round)); return SHARP.chip = 'ready';
  } catch (e) { if (gone()) { SHARP.chip = 'none'; return 'none'; } SHARPLOG(e.message); sharpBare(); return SHARP.chip = 'off'; }
}
function sharpBare() { for (const k of ['text', 'prints', 'mat']) if (SHARP[k]) { SHARP[k].dispose(); SHARP[k] = null; } SHARP.scn = null; }

// ---------- one picture ----------
// how large: a line of letters gets a whole number of dots or a half or a quarter of one, so that all are printed alike; the first such size that has as many dots as the screen shows
function sharpSize(w, px) { const long = Math.max(w.across, w.down), top = Math.min(SHARP.cap, renderer.capabilities.maxTextureSize); let best = 0; for (let h = 0.25; h <= 52; h += h < 2 ? 0.25 : h < 4 ? 0.5 : h < 16 ? 1 : 2) { const S = Math.round(long * 40 * h); if (S > top && best) break; best = Math.min(S, top); if (S >= px * 1.4) break; }   /* somewhat finer than the screen, or its dots and the screen's take the edge off each other */ return [Math.max(8, Math.round(best * w.across / long)), Math.max(8, Math.round(best * w.down / long))]; }
const sharpBytes = (W, H) => W * H * 4 * 4 / 3, sharpUsed = but => { let n = 0; for (const s of SHARP.list.values()) if (s !== but && s.rt) n += sharpBytes(s.rt.width, s.rt.height); return n; };
function sharpFree(s, all) { // all: its letters, too
  if (s.mesh) { LD.scene.remove(s.mesh); s.mesh.geometry.dispose(); s.mesh.material.dispose(); s.mesh = null; LOB.bust++; } if (s.rt) { s.rt.dispose(); s.rt = null; } if (s.hand) { s.hand.dispose(); s.hand = null; } s.k = -1; s.alpha = 0; if (all) { s.dead = true; s.data = null; SHARP.list.delete(s.w); }
}
function wallDull() { for (const s of [...SHARP.list.values()]) sharpFree(s, true); }
function sharpFrame(s, now) { let t = now % s.total, k = 0; while (k < s.n - 1 && t >= s.d[k]) t -= s.d[k++]; return k; }
function sharpDraw(s, k) { const t0 = performance.now(), per = s.w.across * s.w.down * BM.PAGE; sharpPut(s.rt, s.data.subarray(k * per, (k + 1) * per), s.w.across, s.w.down); s.k = k; s.seen++; if (s.n > 1 && s.slow && s.slow.length < 4) sharpTime(s); SHARP.stats.drawn++; SHARP.stats.worst = Math.max(SHARP.stats.worst, performance.now() - t0); LOB.bust++; }
function sharpHang(s, tex) { const old = s.mesh; s.mesh = wallFace(s.i, s.w, tex, (u, v) => [u, v], 0.003); s.mesh.material.uniforms.uArt = ldPicture(-1, s.alpha); s.mesh.material.transparent = s.alpha < 1; s.mesh.renderOrder = 2; LD.scene.add(s.mesh); if (old) { LD.scene.remove(old); old.geometry.dispose(); old.material.dispose(); } LOB.bust++; }
function sharpFit(s, now) { // a picture of the right size for it: made when it is first seen, and anew when he has come much closer or gone much farther
  let [W, H] = sharpSize(s.w, s.px); const room = SHARPMAX.mem - 3e6 - sharpUsed(s); while (sharpBytes(W, H) > room && W > 64 && H > 64) { W = Math.round(W * 0.8); H = Math.round(H * 0.8); } if (s.rt && (W === s.rt.width && H === s.rt.height || W < s.rt.width && W > s.rt.width * 0.6 && Math.max(s.rt.width, s.rt.height) <= SHARP.cap)) return; if (s.rt && now - s.sizeT < 350) return; s.sizeT = now;
  const old = s.rt, rt = sharpRT(W, H); s.rt = rt; sharpDraw(s, s.n > 1 ? sharpFrame(s, now) : 0); if (s.mesh) s.mesh.material.uniforms.tA.value = rt.texture; else sharpHang(s, rt.texture); if (old) old.dispose(); SHARP.stats.made++; SHARP.stats.bytes = sharpUsed();
  s.slow = [];
}
// a chip that needs long for a frame of a GIF gets smaller ones from now on. The quickest of four counts: the others may have waited for the room itself
function sharpTime(s) { const rt = s.rt, L = s.slow, t = performance.now(); if (!SHARP.free) chipDone(4000).then(() => { L.push(performance.now() - t); if (L.length !== 4) return; const ms = SHARP.stats.ms = Math.min(...L), long = Math.max(rt.width, rt.height); if (ms > 45 && !s.dead && s.rt === rt && long > 400) SHARP.cap = Math.max(384, Math.round(long * 0.7)); }); }
async function sharpByHand(s) { // no shader: a drawing is drawn letter by letter as before, a GIF stays as it is
  if (s.hand) return; const w = s.w, m = Math.max(w.across, w.down), S = renderer.capabilities.maxTextureSize >= 4096 ? 1024 : 512, cv = document.createElement('canvas'), per = w.across; cv.width = Math.round(S * w.across / m); cv.height = Math.round(S * w.down / m); keptPen(cv); s.hand = { dispose() { } }; const D = s.data;
  await wallSlow(wallDraw(cv, (x, y) => D[((y / 40 | 0) * per + (x / 80 | 0)) * BM.PAGE + (y % 40) * 80 + x % 80], w.across, w.down, true)); if (s.dead || !LOB.on) return; const mip = renderer.capabilities.isWebGL2; s.hand = ldTexture(cv, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, generateMipmaps: mip, minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter }); s.seen = 1; sharpHang(s, s.hand);
}

// ---------- who ----------
function sharpWish() { // the pictures that fill enough of the screen, the largest first: [{ i, w, px (the long side in dots of the screen) }]
  const m = LOB.me, W = renderer.domElement.width, H = renderer.domElement.height, f = H / 2 / Math.tan(T.fov * Math.PI / 360) * LENS.k, fx = -Math.sin(m.yaw), fz = -Math.cos(m.yaw), L = []; if (SHARP.none || lobRoom(m) !== 'gal' && LENS.k < 1.5) return L;
  for (const p of LOB.B.picks) {
    if (p.what !== 'picture') continue; const w = WALL.list[p.n]; if (!w || !w.p || w.bad || HV.wall && p.n === HV.i) continue; const dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz), slant = -(dx * p.s + dz * p.c) / Math.max(0.01, d), ahead = dx * fx + dz * fz; if (slant < 0.15 || ahead < 0.3) continue;
    const F = wallFit(w.across, w.down, wallStyle(w)), pw = F.fw * (F.box[2] - F.box[0]) * f / ahead, ph = F.fh * (F.box[3] - F.box[1]) * f / ahead, x = (dx * -fz + dz * fx) * f / ahead, y = (LOBBY.PICY - LOB.eye - m.y) * f / ahead - Math.tan(m.pitch) * f; const vx = Math.max(0, Math.min(W / 2, x + pw * slant / 2) - Math.max(-W / 2, x - pw * slant / 2)), vy = Math.max(0, Math.min(H / 2, y + ph / 2) - Math.max(-H / 2, y - ph / 2)), seen = vx * vy / (pw * slant * ph); if (seen < 0.12) continue;
    const s = SHARP.list.get(w), px = Math.max(pw, ph), dots = w.anim ? w.anim.dots || 128 : Math.min(320, Math.max(w.w, w.h)); if (px < Math.min(W, H) * (s ? 0.2 : 0.28)) continue; const fine = SHARP.free || px > dots * (s && s.fine ? 0.9 : 1.2); if (!fine && w.checked) continue;   // not fine: the small one has all the dots this screen can show, but it is still checked once against its book
    L.push({ i: p.n, w, px, fine, area: vx * vy * (s && s.data ? 1.4 : 1) });
  }
  return L.sort((a, b) => b.area - a.area).slice(0, 2);
}
async function sharpRead(s) { // his book, once he has looked for half a second
  SHARP.busy = true; s.state = 'reading'; for (const q of [...SHARP.list.values()]) if (q !== s && q.away) { if (q.mesh) q.leave = true; else sharpFree(q, true); }   /* room for its letters */ const t0 = performance.now(); try { const r = await sharpLetters(s.w); if (r.err) throw new Error(r.err); if (r.same === false || r.no) { if (!s.dead || WALL.list.includes(s.w)) wallBad(s.w); sharpFree(s, true); return; } s.w.checked = true; if (s.dead) return; Object.assign(s, { data: r.data, n: r.n, d: r.d, of: r.of, total: r.d.reduce((a, b) => a + b, 0), state: 'read', took: performance.now() - t0 }); }
  catch (e) { s.w.dull = performance.now() + 20000; sharpFree(s, true); } finally { SHARP.busy = false; }
}
function sharpTick(now) { const t = performance.now(); try { sharpLook(now); } finally { SHARP.stats.tick = Math.max(SHARP.stats.tick, performance.now() - t); } }   // every picture of the lobby
function sharpLook(now) {
  const gl = renderer.getContext(); if (SHARP.lost !== SAFE.lost) { SHARP.lost = SAFE.lost; for (const s of [...SHARP.list.values()]) { sharpFree(s, s.state === 'ok' && !s.data); if (s.state === 'ok') s.state = 'read'; } sharpBare(); if (SHARP.chip !== 'making') SHARP.chip = 'none'; } if (gl.isContextLost() || !LD.scene) return;   // the chip dropped everything: the small pictures stand in, and this is made again
  if (now - SHARP.t > 90) { SHARP.t = now; const L = sharpWish(), set = new Set(L.map(q => q.w)); for (const s of [...SHARP.list.values()]) if (!set.has(s.w)) { if (!s.away) s.away = now; if (s.bad || s.w.bad || !WALL.list.includes(s.w) || now - s.away > (s.rt ? 2500 : 8000)) { if (s.rt || s.hand && !s.w.bad) s.leave = true; else if (now - s.away > 8000 || s.w.bad || !s.data) sharpFree(s, true); } }
    for (const q of L) { let s = SHARP.list.get(q.w); if (s) { s.px = q.px; s.fine = q.fine; s.away = 0; s.leave = false; continue; } if (!q.w.dull || now > q.w.dull) SHARP.list.set(q.w, { w: q.w, i: q.i, px: q.px, fine: q.fine, state: 'seen', t: now, k: -1, n: 1, seen: 0, alpha: 0, away: 0, sizeT: 0 }); } }
  if (sheetCovers()) return;   // nobody sees the wall
  for (const s of SHARP.list.values()) {
    if (s.away && s.state === 'seen') { sharpFree(s, true); continue; }
    if (s.state === 'seen') { if (now - s.t > 450 && !SHARP.busy && (s.w.local || s.w.rows || s.w.tapped || wallKept.has(s.w) || !sharpThrift())) sharpRead(s); continue; }
    if (s.state === 'read') { if (s.away || !s.fine) continue; if (SHARP.chip === 'none' && !SAFE.on) sharpChip(); if (SHARP.chip === 'off' || SAFE.on) { s.state = 'ok'; if (s.n > 1) s.data = null; else sharpByHand(s); } else if (SHARP.chip === 'ready') s.state = 'ok'; continue; }
    if (s.state !== 'ok') continue;
    if (SHARP.chip === 'ready') try { if (!s.leave && !s.away) sharpFit(s, now); if (s.rt && s.n > 1) { const k = sharpFrame(s, now); if (k !== s.k) sharpDraw(s, k); } } catch (e) { SHARPLOG(e.message); SHARP.chip = 'off'; for (const q of SHARP.list.values()) sharpFree(q); sharpBare(); return; }
    if (s.mesh) { const to = s.leave ? 0 : 1, dt = Math.min(0.1, (now - (s.fadeT || now)) / 1000); s.fadeT = now; if (s.alpha !== to) { s.alpha = to ? Math.min(1, s.alpha + dt * 3.6) : Math.max(0, s.alpha - dt * 3.6); s.mesh.material.uniforms.uArt.value.y = s.alpha * s.alpha * (3 - 2 * s.alpha); s.mesh.material.transparent = s.alpha < 1; LOB.bust++; } else if (s.leave) { sharpFree(s); s.state = 'read'; s.leave = false; } }
  }
}
/*@dev*/
window.BabelSharp = { SHARP, max: SHARPMAX, of: w => SHARP.list.get(w), wish: sharpWish, size: sharpSize, tick: sharpTick, put: sharpPut, RT: sharpRT, info: () => ({ chip: SHARP.chip, cap: SHARP.cap, used: Math.round(sharpUsed() / 1e5) / 10, stats: SHARP.stats, list: [...SHARP.list.values()].map(s => ({ i: s.i, state: s.state, px: Math.round(s.px), size: s.rt && [s.rt.width, s.rt.height], n: s.n, k: s.k, seen: s.seen, took: Math.round(s.took), alpha: s.alpha })) }) };
{ // a button: the pictures before one as they were without this, and back; and what it takes just now
  const b = document.createElement('button'), say = () => { const L = [...SHARP.list.values()].filter(q => q.rt); b.textContent = 'Near pictures sharp: ' + (SHARP.none ? 'off' : 'on') + (L.length ? ' (' + L.map(q => q.rt.width + ' x ' + q.rt.height).join(', ') + ' dots, ' + Math.round(sharpUsed() / 1e5) / 10 + ' MB)' : ''); };
  b.type = 'button'; b.id = 'dSharp'; b.className = 'wide'; b.onclick = () => { SHARP.none = !SHARP.none; say(); }; say(); $('dev').querySelector('.sh-body').prepend(b); new MutationObserver(say).observe($('dev'), { attributes: true, attributeFilter: ['class'] });
}
/*@/dev*/
