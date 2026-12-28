// =====================================================================
// the look: light, materials, picture finishing and quality.
// Everything drawn with a MeshStandardMaterial goes through one small shader of our own: colours are given in sRGB and made
// linear once, light comes from the baked volumes (ART_GI: gallery cross-section A, rooms B, per-vertex light V), polished
// things reflect the light strip and the shelves, and the result gets exposure, a filmic curve and sRGB in the shader.
// Alpha of the picture = 1 - bloom, so blending stays safe and only lamps and strips glow.
// =====================================================================
const LK = window.LOOK = { FINISH: {}, U: {}, day: 1, exposure: 1 };
// the window's size, kept: asking the browser for it in every picture made it lay out the whole page again each time (4 ms on a slow phone)
{ let w = window.innerWidth, h = window.innerHeight; LK.sized = () => { w = window.innerWidth; h = window.innerHeight; }; window.addEventListener('resize', LK.sized); LK.vw = () => w; LK.vh = () => h; }

// ---------- images: embedded ones (ART_IMG), or small stand-ins drawn here ----------
LK.TEX = {};
const lkPx = (r, g, b, a) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, a == null ? 255 : a]), 1, 1, THREE.RGBAFormat); t.needsUpdate = true; return t; };
const LKX = typeof THREE !== 'undefined' ? { white: lkPx(255, 255, 255), flat: lkPx(128, 128, 255), black: lkPx(0, 0, 0) } : {};
function lkNoiseCanvas(n, seed, oct) { // tileable value noise 0..1
  const r = BM.mulberry(seed), out = new Float32Array(n * n); let amp = 1, sum = 0;
  for (let o = 0, f = 4; o < oct; o++, f *= 2, amp *= 0.5) {
    const g = new Float32Array(f * f); for (let i = 0; i < g.length; i++) g[i] = r(); sum += amp;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = x / n * f, v = y / n * f, i = Math.floor(u), j = Math.floor(v); let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
      const i1 = (i + 1) % f, j1 = (j + 1) % f; out[y * n + x] += amp * ((g[j * f + i] * (1 - a) + g[j * f + i1] * a) * (1 - b) + (g[j1 * f + i] * (1 - a) + g[j1 * f + i1] * a) * b);
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum; return out;
}
function lkStandIn(name) {
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = keptPen(c), id = g.createImageData(n, n), d = id.data;
  const put = f => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = f(x, y), i = (y * n + x) * 4; d[i] = v[0]; d[i + 1] = v[1]; d[i + 2] = v[2]; d[i + 3] = 255; } g.putImageData(id, 0, 0); };
  if (name === 'marble' || name === 'marbleDark') {
    const a = lkNoiseCanvas(n, 5, 6), b = lkNoiseCanvas(n, 9, 4), dark = name === 'marbleDark';
    put((x, y) => { const t = a[y * n + x], v = Math.abs(b[y * n + x] - 0.5 + (t - 0.5) * 0.7), k = Math.max(0, 1 - v * 22) * 0.35 + (t - 0.5) * 0.12; return dark ? [44 + k * 120, 42 + k * 118, 40 + k * 112] : [238 - k * 95, 235 - k * 90, 229 - k * 80]; });
  }
  else if (name === 'tiles') put((x, y) => { const e = x % 25.6 < 1.2 || y % 25.6 < 1.2; return e ? [206, 202, 194] : [240, 239, 234]; });
  else if (name === 'leather') { const a = lkNoiseCanvas(n, 41, 6); put((x, y) => { const v = a[y * n + x] * 255; return [v, v, v]; }); }
  else if (name === 'weave') { const a = lkNoiseCanvas(n, 21, 3); put((x, y) => { const u = Math.sin(x / n * 6.283 * 32), v = Math.sin(y / n * 6.283 * 32); return [128 + u * 60, 128 + v * 60, 205 + (u * v) * 24 + a[y * n + x] * 20]; }); }
  else if (name === 'noise') { const a = lkNoiseCanvas(n, 31, 2), b = lkNoiseCanvas(n, 32, 5), e = lkNoiseCanvas(n, 33, 7); put((x, y) => { const i = y * n + x; return [a[i] * 255, b[i] * 255, e[i] * 255]; }); }
  else put(() => /N$/.test(name) ? [128, 128, 255] : [255, 255, 255]);
  return id;
}
// which images there are, how they repeat
const LKIMG = { marble: 1, marbleDark: 1, carpet: 1, leather: 1, weave: 1, noise: 1, tiles: 1, tilesN: 1, plasterN: 1, brassN: 1 };
function lkTexture(name) {
  if (LK.TEX[name]) return LK.TEX[name];
  const t = new THREE.Texture(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.name = name; t.anisotropy = 8;
  LK.TEX[name] = t; return t;
}
const picBlob = async url => { const m = /^data:([^;,]*);base64,/.exec(url); return m ? new Blob([b64u8(url.slice(m[0].length))], { type: m[1] }) : (await fetch(url)).blob(); };
function lkLoadImages() {
  const has = typeof ART_IMG !== 'undefined' ? ART_IMG : {}, one = (n, i) => new Promise(r => setTimeout(r, i * 3)).then(() => new Promise(res => {      // one after the other: unpacking the text they are written in is work, too
    const t = lkTexture(n), done = im => { t.image = im; t.needsUpdate = true; res(); };
    if (!has[n]) { done(lkStandIn(n)); return; }
    const plain = () => { const im = new Image(); im.onload = () => { (im.decode ? im.decode().catch(() => { }) : Promise.resolve()).then(() => n === 'leather' ? lkSlopes(im) : im).then(done); }; im.onerror = () => done(lkStandIn(n)); im.src = has[n]; };
    if (n === 'leather' || typeof createImageBitmap === 'undefined' || window.__plainPics) { plain(); return; }
    // unpacked away from the page's own thread, and upside down already, as the chip wants it: handing it over is then a mere copy (an <img> is unpacked once more while it is handed over)
    picBlob(has[n]).then(b => createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none' })).then(im => { if (!im.width) throw 0; t.flipY = false; done(im); }).catch(plain);
  }));
  return Promise.all(Object.keys(LKIMG).map(one));
}
// the leather comes as a height picture (grey, small). Worked out once here, some rows at a time: R, G = how the surface tilts across and up, B = how high it lies
async function lkSlopes(im) {
  const w = im.naturalWidth || im.width, h = im.naturalHeight || im.height, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const id = g.getImageData(0, 0, w, h), d = id.data, z = new Uint8Array(w * h);
  for (let i = 0; i < z.length; i++) z[i] = d[i * 4]; const cl = v => v < 0 ? 0 : v > 255 ? 255 : v;
  for (let y = 0; y < h; y++) { if (y % 48 === 47) await startPause(); const u = (y ? y - 1 : h - 1) * w, l = (y < h - 1 ? y + 1 : 0) * w, r = y * w; for (let x = 0; x < w; x++) { const i = (r + x) * 4; d[i] = cl(128 - (z[r + (x < w - 1 ? x + 1 : 0)] - z[r + (x ? x - 1 : w - 1)]) * 0.55); d[i + 1] = cl(128 - (z[u + x] - z[l + x]) * 0.55); d[i + 2] = z[r + x]; } }
  return id;
}

// ---------- finishes ----------
// img: albedo image, m: metres it covers; det: detail normal image, dm: metres, dk: strength; rough, metal; refl: polished (reflects the gallery); base: colour when there is no image
Object.assign(LK.FINISH, {
  none: {},
  marble: { img: 'marble', tint: '#F5F7FF', gain: 1.028, m: 3.7653, rough: 0.24, refl: 1 },   // the tint takes the cream out of the picture: neutral white (far pass: MARBN)
  marbleDark: { img: 'marbleDark', gain: 1.32, m: 2, rough: 0.2, refl: 1 },
  plaster: { det: 'plasterN', dm: 1.5, dk: 0.35, rough: 0.92 },
  brass: { base: '#CDAA70', det: 'brassN', dm: 0.4, dk: 0.12, rough: 0.3, metal: 1 },
  steel: { base: '#A9ABAC', det: 'brassN', dm: 0.4, dk: 0.08, rough: 0.36, metal: 1 },   // satin
  paint: { rough: 0.46, refl: 0.12 },                                                    // dull satin paint on pipe and doors
  metal: { base: '#C4C7CA', det: 'brassN', dm: 0.4, dk: 0.1, rough: 0.28, metal: 1 },
  glass: { rough: 0.05, refl: 2.2 },
  porcelain: { rough: 0.12, refl: 0.7 },
  linen: { det: 'weave', dm: 0.12, dk: 0.35, shade: 1, rough: 0.95 },
  wool: { det: 'weave', dm: 0.2, dk: 0.6, shade: 1, rough: 1 },
  tiles: { img: 'tiles', m: 1, det: 'tilesN', dm: 1, dk: 0.5, rough: 0.1, refl: 0.6 },
  floortiles: { img: 'tiles', m: 0.5, det: 'tilesN', dm: 0.5, dk: 0.3, rough: 0.4, refl: 0.25 },   // small plain floor tiles, 5 cm
  carpet: { img: 'carpet', tint: '#c2c5ca', far: '#666768', m: 0.96, det: 'weave', dm: 0.12, dk: 0.3, rough: 1 },   // drab grey loop pile, no pattern, laid in metres (tiles both ways)
  stone: { det: 'plasterN', dm: 1.5, dk: 0.2, rough: 0.8 },                              // plain honed stone (only for layouts made in the editor)
  leather: { base: '#EDEDEC', det: 'leather', dm: 0.12, dk: 0.62, duv: 1, rough: 0.42 }, gilt: { base: '#F3D58C', det: 'leather', dm: 0.12, dk: 0.55, duv: 1, rough: 0.33, metal: 1 },    // the books: white calf (duv: the grain lies on the mesh uv, in metres, so it stays put on a book that moves), and the gilt edges of the pages
  books: { det: 'leather', dm: 0.12, dk: 0.32, rough: 0.42 }, balusters: { img: 'marble', tint: '#F5F7FF', gain: 1.028, m: 3.7653, rough: 0.3 }
});

// ---------- baked light ----------
const b64u8 = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
const LKG = { S: 6, cols: 96, rows: 64, gallery: null, rooms: null, baked: false };
function rgb2rgba(a) { const n = a.length / 3, o = new Uint8Array(n * 4); for (let i = 0, j = 0, k = 0; i < n; i++) { o[j++] = a[k++]; o[j++] = a[k++]; o[j++] = a[k++]; o[j++] = 255; } return o; }
function lkData(d, w, h) { const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; }
// stand-in light for the gallery cross-section (also used when floor height, walkway or chasm differ from the baked ones):
// the strips as long lines, the slabs as shades, and a soft bounce
function lkStandInA(g) {
  const C = 96, R = 64, D = new Uint8Array(C * R * 5 * 4), S = LKG.S, H = g.floorH, Rz = g.chasm / 2, W = Rz + g.walkway, sy = H - 0.33, sw = Rz + 0.5, dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], null];
  const lit = (w, y, ny, nw) => { // direct light from the strips of our own floor and, over the chasm, of the floors around and across
    let e = 0; const add = (lw, ly, k) => { const dw = lw - w, dy = ly - y, r2 = dw * dw + dy * dy + 0.02, r = Math.sqrt(r2), c = (dy * ny + dw * nw) / r, cl = Math.max(0, dy / r); if (c > 0) e += k * c * cl / r; };
    if (w >= Rz - 0.4) { if (y < sy) add(sw, sy, 1); }
    else for (let k = -3; k <= 8; k++) { const ly = sy + k * H; if (ly > y) { add(sw, ly, 0.25); add(-sw, ly, 0.25); } }
    return e * 1.55;
  };
  for (let d = 0; d < 5; d++) for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const w = c < 32 ? (c + 0.5) / 32 * Rz : Rz + (c - 32 + 0.5) / 64 * (W - Rz), y = -0.3 + (r + 0.5) / 64 * H, gal = w > Rz;
    let e; if (dirs[d]) e = lit(w, y, dirs[d][0], dirs[d][1]); else e = (lit(w, y, 1, 0) + lit(w, y, 0, 1) + lit(w, y, 0, -1)) * 0.2;
    const corner = gal ? Math.min(1, 0.55 + Math.min(y + 0.05, sy + 0.4 - y, W - w + 0.1) * 0.9) : 1;
    let bounce = gal ? (d === 1 ? 0.62 : d === 0 ? 0.3 : 0.44) * Math.max(0.25, corner) : 0.4 + 0.06 * Math.cos(y / H * 6.283);
    const v = e + bounce, tint = gal && d === 1 ? [1, 0.95, 0.92] : [1, 0.99, 0.97];
    const i = ((d * R + r) * C + c) * 4; for (let k = 0; k < 3; k++) D[i + k] = Math.min(255, Math.sqrt(Math.max(0, v * (0.6 + 0.4 * tint[k]) * (k ? 1 : 1)) / S) * 255); D[i + 3] = 255;
  }
  return lkData(D, C, R * 5);
}
function lkStandInB() {
  const nx = 16, ny = 12, nw = 40, D = new Uint8Array(nx * ny * nw * 6 * 4), S = LKG.S;
  for (let dir = 0; dir < 6; dir++) for (let w = 0; w < nw; w++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const wx = -1.1 + (x + 0.5) / nx * 6.2, ww = (w + 0.5) / nw * 14.8, up = dir === 2 ? 1.25 : dir === 3 ? 0.7 : 0.95;
    const day = 0.5 * Math.exp(-ww / 1.6) * (dir === 5 ? 1.6 : 0.7), bed = wx > 1.5 && ww < 10.6 ? 0.75 * up : 0, oth = wx < 1.5 ? 0.6 * up : ww > 10.6 ? 0.95 * up : 0;
    const i = ((dir * nw + w) * nx * ny + y * nx + x) * 4; D[i] = Math.sqrt(day / S) * 255; D[i + 1] = Math.sqrt(bed / S) * 255; D[i + 2] = Math.sqrt(oth / S) * 255; D[i + 3] = 255;
  }
  return lkData(D, nx * ny, nw * 6);
}
const lkStdSizes = g => Math.abs(g.floorH - 4.3) < 0.01 && Math.abs(g.chasm - 30.5) < 0.01 && Math.abs(g.walkway - 3.05) < 0.01;
function lkLight(g) { // light volumes for a template's sizes
  const has = typeof ART_GI !== 'undefined' && ART_GI.A && lkStdSizes(g), key = has ? 'baked' : [g.floorH, g.chasm, g.walkway].join();
  if (LKG.key === key) return; LKG.key = key; LKG.baked = has;
  if (typeof ART_GI !== 'undefined') LKG.S = ART_GI.S || 6;
  const old = LKG.gallery; LKG.gallery = has ? lkData(rgb2rgba(b64u8(ART_GI.A.data)), 96, 320) : lkStandInA(g); if (old) old.dispose();
  if (!LKG.rooms) LKG.rooms = typeof ART_GI !== 'undefined' && ART_GI.B ? lkData(rgb2rgba(b64u8(ART_GI.B.data)), 16 * 12, 240) : lkStandInB();
  LK.U.tGA.value = LKG.gallery; LK.U.tGB.value = LKG.rooms; LK.U.uGS.value.x = LKG.S;
}

// ---------- light across the chasm ----------
// at night the light across the chasm is weaker than next to you (lkDim in the shaders); nothing else changes with distance: there is no haze or fog
LK.dimNight = [0.70, 0.72, 0.76];

// ---------- shared uniforms (one object, used by every material and by the far pass) ----------
if (typeof THREE !== 'undefined') Object.assign(LK.U, {
  tGA: { value: LKX.white }, tGB: { value: LKX.white },
  tGR: { value: LKX.white }, uGR: { value: new THREE.Vector4(-6, 1 / 16.64, 0, 0) },   // floor and ceiling round the rest area (ART_GI.R): first x, 1 / length, on or off
  uG: { value: new THREE.Vector4(64.01, 4.3, 15.25, 18.3) },          // segment length, floor height, railing w, wall w
  uStrip: { value: new THREE.Vector4(15.75, 3.96, 0.07, 14) },        // light strip: w, y, half width, brightness
  uGS: { value: new THREE.Vector4(6, 1, 0, 1) },                      // light scale, exposure, capture mode, day level
  uDay: { value: new THREE.Vector3(1, 0.86, 0.7) }, uNight: { value: new THREE.Vector3(0, 0, 0) },
  uLampC: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },     // hall, stairs, bedroom, bathroom: colour x level
  uLampP: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(2.3, 3.8, -17, 10)) },   // their place in the segment (local) and range
  uDynC: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, uDynP: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 1)) }, uNDyn: { value: 0 },   // lamps moved or added in the editor
  uThinOn: { value: 0 }, uThinK: { value: new THREE.Vector4(1.9, 3.3, 5, 4.6) },     // light through thin things (LK.THIN), on or off, and how strong each lamp is straight on, as people are lit by it: hall, stairs, bedroom, bathroom
  tNoise: { value: LKX.white }, uShelf: { value: new THREE.Vector4(17.92, 0.05, 3.05, 64.01) },   // shelf front w, bottom y, x from, x to
  tBack: { value: LKX.black }, uPRail: { value: new THREE.Vector4(4.92, 1 / 16, -0.47, 1 / 1.93) },
  uDim: { value: new THREE.Vector4(1, 1, 1, 30) },                    // light across the chasm next to where you stand (night only), reached at this distance
  uSee: { value: 0 }, uQ: { value: 2 }, uRep: { value: new THREE.Vector4(0, 0, 0, 0) }, uRepF: { value: new THREE.Vector4(1, 0.33, 1e9, 1) }, uRailB: { value: new THREE.Vector2(1e9, 1) }, uSeed: { value: new THREE.Vector4() }, uShelf2: { value: new THREE.Vector4(8, 0.457, 0.0381, 80) },
  uEmA: { value: new THREE.Vector4(0, 0, 1, 1) }, uEmD: { value: new THREE.Vector4() }, uLast: { value: new THREE.Vector4() },   // where the books end (edges.js, edgeUniforms)
  tLeather: { value: LKX.flat }, tGap: { value: LKX.black },          // leather grain; which places on the shelves near by are empty
  // people come and go softly (npc.js): where you stand (x, feet), [x: gone, 1 / fade length, y: gone, 1 / fade length], the clock for those who appear
  uPRef: { value: new THREE.Vector2() }, uPFade: { value: new THREE.Vector4(1e9, 1, 1e9, 1) }, uPT: { value: 0 }, uPAll: { value: 1 },
  uLowY: { value: -1e9 },   // the ground of the library, when it is near: nothing of the building goes below it (world.js, render)
  uRealK: { value: new THREE.Vector4(1, 0, 0, 0) }   // how much of the real gallery around you is drawn (world.js, render): x out over the chasm it gives way to the far view, as a fine dither; y your height in floors, z beside your own gallery the floors over and under you fade by their distance
});

// ---------- after the last book: galleries with empty shelves (edges.js, edgeEmpties) ----------
// Everything here costs one comparison elsewhere: uEmD.z is 0 unless the last book is somewhere near.
LK.EMPT = `
uniform vec4 uEmA, uEmD, uLast;   // A: the first segment without books on the last floor, that floor, and which way segments and floors count, all from the anchor. D.z: 1 = near the last book, w: floors fallen since the anchor moved. last: floor, segment, number of the last book, 1 = known
float emAt(vec2 c) { c = floor(c * uEmA.zw + 0.5); return step(uEmA.x, c.x) * step(uEmA.y, c.y); }                    // segment, floor from the anchor: 1 = a gallery without books
float emShare(vec2 p, vec2 h) { // how much of a pixel looks at galleries without books. p: its middle in segments and floors, h: half its size
  p = mix(1.0 - p, p, step(0.0, uEmA.zw)); vec2 e = clamp((p + h - uEmA.xy) / (2.0 * h), 0.0, 1.0); return e.x * e.y;
}
// how many books stand on shelf k (0 = the lowest) of a gallery. rel: segment and floor from the anchor, side; n: shelves, per: places on one
float emBooks(vec3 rel, float k, float n, float per) {
  if (uLast.w > 0.5 && abs(rel.y - uLast.x) < 0.5 && abs(rel.x - uLast.y) < 0.5) return clamp(uLast.z + 1.0 - (rel.z * n + n - 1.0 - k) * per, 0.0, per);
  return emAt(rel.xy) > 0.5 ? 0.0 : per;
}
`;
// ---------- GLSL shared by all materials and the far pass ----------
LK.GLSL = LK.EMPT + `
uniform sampler2D tGA, tGB, tNoise, tGR; uniform vec4 uGR;
uniform vec4 uG, uStrip, uGS, uShelf;
uniform vec3 uDay, uNight;
uniform vec3 uLampC[4]; uniform vec4 uLampP[4];
uniform vec3 uDynC[4]; uniform vec4 uDynP[4]; uniform int uNDyn;
uniform float uQ; uniform vec4 uDim; uniform sampler2D tBack; uniform vec4 uPRail;   // the railing as seen from the gallery; x from, 1/width, y from, 1/height
vec3 lkDim(float d) { return mix(vec3(1.0), uDim.rgb, smoothstep(uDim.w * 0.2, uDim.w, d)); }
vec3 toLin(vec3 c) { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 lkTone(vec3 x) { x *= uGS.y; vec3 a = x * (2.51 * x + 0.03), b = x * (2.43 * x + 0.59) + 0.14; return clamp(a / b, 0.0, 1.0); }
vec3 lkSrgb(vec3 c) { return mix(1.055 * pow(max(c, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055, c * 12.92, step(c, vec3(0.0031308))); }
vec4 lkOut(vec3 c, float glow) { // glow 0..1: how much of this pixel feeds the bloom
  if (uGS.z > 0.5) return vec4(sqrt(clamp(c * 0.5, 0.0, 1.0)), 1.0);     // capture for the far pictures: linear light / 2, square-root coded
  return vec4(lkSrgb(lkTone(c)), 1.0 - glow * step(0.07, glow));      // a trace of glow is none: that little is a mark of the far view's (POST.mark)
}
// light in the gallery (in front of the wall): irradiance for normal n at distance w from the chasm centre, height y above the floor.
// Local frame of the left gallery: z = -w, so a normal with z < 0 looks at the wall.
vec3 lkDusk(vec3 a, vec3 E) { float k = (1.0 - clamp(uGS.w, 0.0, 1.0)) * clamp(lum(uNight) * 0.9 / max(lum(E), 1e-3), 0.0, 1.0); return mix(a, vec3(lum(a) * 0.9 + 0.02), 0.45 * k) + k * vec3(3.2, 0.25, 0.35) * max(0.0, a.r - max(a.g, a.b) * 1.6); }     // at night the eye sees less colour
float lkDeep(float l) { return 0.70 + 0.36 * smoothstep(0.1, 1.1, l); }     // shade a little deeper, open light as it is
vec3 lkFill(vec3 e) { return e + 0.17 / (1.0 + 2.5 * lum(e)); }              // by day the shade is lifted a little, so marble stays white there
vec3 giRaw(vec3 n, float w, float y, float lod) {
  float cu = w < uG.z ? w / uG.z * 32.0 : 32.0 + (w - uG.z) / (uG.w - uG.z) * 64.0; cu = clamp(cu, 0.5, 95.5) / 96.0;
  float rv = clamp((y + 0.3) / uG.y * 64.0, 0.5, 63.5) / 320.0; vec3 n2 = n * n;
  vec3 ey = vec3(0.0), ew = ey, ex = ey;    // only the sides this surface faces: a wall, a floor or a shelf reads one, not three
  if (n2.y > 2e-4) ey = texture2DLodEXT(tGA, vec2(cu, rv + (n.y > 0.0 ? 0.0 : 0.2)), 0.0).rgb; if (n2.z > 2e-4) ew = texture2DLodEXT(tGA, vec2(cu, rv + (n.z < 0.0 ? 0.4 : 0.6)), 0.0).rgb; if (n2.x > 2e-4) ex = texture2DLodEXT(tGA, vec2(cu, rv + 0.8), 0.0).rgb;
  vec3 e = (ey * ey * n2.y + ew * ew * n2.z + ex * ex * n2.x) * uGS.x; float l = lum(e); return mix(vec3(l), e, 0.15) * mix(vec3(0.985, 1.0, 1.02), vec3(1.0), smoothstep(0.15, 1.1, l)) * lkDeep(l);
}
vec3 lkSoft(vec3 e) { float l = max(lum(e) * uGS.y, 1e-4), q = max(l - 0.42, 0.0); return e * ((l - q + q / (1.0 + 2.0 * q)) / l); }
vec3 lampAt(vec3 P, vec3 n, vec4 lp, vec3 lc, float wrap) { // a small lamp without shadows
  vec3 d = lp.xyz - P; float r2 = dot(d, d) + 0.05, r = sqrt(r2), q = r / max(lp.w, 0.01), k = clamp(1.0 - q * q * q * q, 0.0, 1.0);
  return lc * max(0.0, (dot(n, d) / r + wrap) / (1.0 + wrap)) * k * k / r2;
}
vec3 giParts(vec3 n, vec3 P, out vec3 la) { // la: what the lamps give, by itself (shade.js takes shadows out of it)
  float X = P.x > 0.5 * uG.x ? P.x - uG.x : P.x, W = -P.z;
  // the rest area and its two pilasters: the baked cross-section knows only shelves there, so upright faces read the light just in front of them (else the dark compartments show through as smudges)
  if (X > -0.001 && X < uShelf.z + 0.001 && abs(n.y) < 0.6) W = min(W, uShelf.x - 0.08);
  vec3 e = giRaw(n, W, P.y, 0.0); vec4 pr = vec4(0.0); float pu = (X - uGR.x) * uGR.y, pb = 0.0;
  // walkway floor and ceiling round the rest area: baked shadows of the kiosk, the pool of the hall lamp, light falling out of the doorways
  if (uGR.z > 0.5 && abs(n.y) > 0.6 && pu > 0.0 && pu < 1.0 && -P.z > uG.z && (n.y > 0.0 ? abs(P.y) < 0.1 : P.y > 3.6 || P.y < -0.25)) {
    pr = texture2DLodEXT(tGR, vec2(pu, clamp((-P.z - uG.z) / (uG.w - uG.z), 0.0157, 0.9843) * 0.5 + (n.y > 0.0 ? 0.0 : 0.5)), 0.0);
    pb = smoothstep(0.0, 0.07, min(pu, 1.0 - pu)); e *= pr.r * 1.992; pr *= pr * uGS.x;
  }
  vec3 o = lkFill(e) * uDay; float a = lum(e);
  o += uNight * (0.45 + 0.55 * min(1.5, a));
  la = pb * (pr.g * uLampC[0] + pr.b * uLampC[1] + pr.a * uLampC[2]); if (abs(X - uLampP[0].x) < uLampP[0].w) la += (lampAt(vec3(X, P.yz), n, uLampP[0], uLampC[0], 0.25) * 1.6 + uLampC[0] * 0.05 * exp(-abs(X - uLampP[0].x) * 0.35) * smoothstep(uG.z - 8.0, uG.z - 0.3, -P.z)) * (1.0 - pb);
  return o;
}
vec3 giGallery(vec3 n, vec3 P) { vec3 la, o = giParts(n, P, la); return o + lkSoft(la); }
vec3 giRoom(vec3 n, vec3 P) { // rooms behind the wall: a coarse 3D grid
  vec3 g = clamp((vec3(P.x, P.y, -P.z) - vec3(-1.1, 0.0, 18.3)) / vec3(6.2, 4.3, 14.8), 0.0, 1.0);
  float yf = clamp(g.y * 12.0 - 0.5, 0.0, 11.0), y0 = floor(yf), f = yf - y0, y1 = min(11.0, y0 + 1.0);
  vec2 q = vec2(clamp(g.x * 16.0, 0.5, 15.5) / 192.0, clamp(g.z * 40.0, 0.5, 39.5) / 240.0), sy = vec2(1.0 / 12.0, 0.0); vec3 n2 = n * n;
  vec2 dx = vec2(0.0, n.x > 0.0 ? 0.0 : 1.0 / 6.0), dy = vec2(0.0, n.y > 0.0 ? 2.0 / 6.0 : 3.0 / 6.0), dw = vec2(0.0, n.z < 0.0 ? 4.0 / 6.0 : 5.0 / 6.0);
  vec3 a = vec3(0.0), b = a, c = a; if (n2.x > 2e-4) a = mix(texture2DLodEXT(tGB, q + dx + sy * y0, 0.0).rgb, texture2DLodEXT(tGB, q + dx + sy * y1, 0.0).rgb, f); if (n2.y > 2e-4) b = mix(texture2DLodEXT(tGB, q + dy + sy * y0, 0.0).rgb, texture2DLodEXT(tGB, q + dy + sy * y1, 0.0).rgb, f); if (n2.z > 2e-4) c = mix(texture2DLodEXT(tGB, q + dw + sy * y0, 0.0).rgb, texture2DLodEXT(tGB, q + dw + sy * y1, 0.0).rgb, f);
  return (a * a * n2.x + b * b * n2.y + c * c * n2.z) * uGS.x;
}
vec3 roomLight(vec3 g3, float bath) { return g3.r * uDay + uNight * (0.25 + min(1.0, g3.r)) + lkSoft(g3.g * uLampC[2] + g3.b * (bath > 0.5 ? uLampC[3] : mix(uLampC[1], uLampC[0], bath * 2.0))); }
float isBath(vec3 P) { return P.x > 1.5 && P.z < -uG.w - 10.65 ? 1.0 : 0.0; }
vec3 dynLamps(vec3 P, vec3 n) { vec3 o = vec3(0.0); for (int i = 0; i < 4; i++) { if (i >= uNDyn) break; o += lampAt(P, n, uDynP[i], uDynC[i], 0.2) * 1.6; } return o; }
// the light strip in a glossy surface: an endless line, so only the angle across the gallery matters
float stripGloss(vec3 P, vec3 R, float rough) {
  vec2 d = vec2(uStrip.y - P.y, -uStrip.x - P.z); float r = length(d); vec2 l = d / max(r, 1e-3), q = R.yz; float ql = length(q) + 1e-4; q /= ql;
  float c = dot(q, l); if (c <= 0.0 || P.y > uStrip.y || uStrip.w * uDay.x <= 0.0) return 0.0;
  float s = abs(q.x * l.y - q.y * l.x), hw = uStrip.z * abs(l.x) / max(r, 0.05), a = rough * rough * 1.3 + 0.012 + hw;
  return hw / a * exp(-s * s / (a * a)) * uStrip.w;
}
`;

// ---------- the material: one shader for everything solid ----------
// At the edge of a triangle narrower than a pixel the numbers handed from corner to corner are worked out in the middle of the pixel, which may lie far outside of it: a soft shade in
// a moulding came out as black there, and thin dark lines and dots flashed along the posts and the ceiling while walking. centroid: at a place inside of it
const LK_CENT = '\n#if __VERSION__ >= 300\n#define CENT centroid\n#else\n#define CENT\n#endif\n';
const LK_VS = LK_CENT + `
varying vec3 vWp, vWn; varying vec2 vTuv, vCell; varying vec3 vRepK; CENT varying vec4 vGi; CENT varying float vOcc; uniform vec4 uRep, uRepF;
#if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)
varying vec3 vCol;
#endif
#include <skinning_pars_vertex>
#ifdef USE_SKINNING
varying vec3 vRp, vRn;
#endif
attribute vec4 gi; attribute float occ;
uniform vec4 uG; uniform vec4 uFin2; uniform float uLowY;
#if defined(PEOPLE) && defined(USE_SKINNING)
varying float vThin;   // 1 at fingers and ears (bones of the hand, PN.B; ears by their place on the resting body)
float finger(float b) { return step(9.5, b) * step(b, 12.5) + step(18.5, b) * step(b, 21.5) + step(44.5, b) + 0.35 * (step(abs(b - 9.0), 0.4) + step(abs(b - 18.0), 0.4)); }
#endif
#ifdef FADES
uniform vec2 uPRef; uniform vec4 uPFade; uniform float uPT, uPAll; varying float vFade;
#endif
void main() {
  vec3 p = position, n = normal; vec3 mx = modelMatrix[3].xyz; float turned = modelMatrix[0][0];
  #ifdef USE_INSTANCING
    mat3 m3 = mat3(instanceMatrix); n /= vec3(dot(m3[0], m3[0]), dot(m3[1], m3[1]), dot(m3[2], m3[2])) + 1e-12; n = m3 * n;
    p = (instanceMatrix * vec4(p, 1.0)).xyz; mx = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz; turned = instanceMatrix[0][0];
  #endif
  vRepK = vec3(0.0, 1.0, 0.0);
  #if defined(USE_INSTANCING) && !defined(FADES)
    // a piece that repeats along the corridor (world.js, repTick) is there from lo to hi metres from you (hi < 0: as the crow flies, else along the gallery): shown where the dither is between these two numbers
    vec3 rk = vec3(instanceMatrix[0][3], instanceMatrix[1][3], mx.x + instanceMatrix[2][3] - uRep.x);
    if (rk.y != 0.0) { float d2 = length(vec2(rk.z, instanceMatrix[3].y - 1.05 - uRep.w)); vRepK = vec3(clamp((rk.x - d2) * uRepF.x, 0.0, 1.0), rk.y < 0.0 ? clamp((-rk.y - d2) * uRepF.x, 0.0, 1.0) : clamp((rk.y - abs(rk.z)) * uRepF.y, 0.0, 1.0), rk.y < 0.0 ? 1.0 : rk.x > 0.0 ? 2.0 : 3.0); }
  #endif
  #ifdef USE_SKINNING
    vRp = position; vRn = normal;   // cloth pattern moves with the person
    mat4 b0 = getBoneMatrix(0.0), bs = getBoneMatrix(skinIndex.x) * skinWeight.x + getBoneMatrix(skinIndex.y) * skinWeight.y + getBoneMatrix(skinIndex.z) * skinWeight.z + getBoneMatrix(skinIndex.w) * skinWeight.w;
    p = (bs * vec4(p, 1.0)).xyz; n = mat3(bs) * n; mx = (modelMatrix * vec4(b0[3].xyz, 1.0)).xyz;
    #ifdef PEOPLE
      vThin = dot(skinWeight, vec4(finger(skinIndex.x), finger(skinIndex.y), finger(skinIndex.z), finger(skinIndex.w))) + smoothstep(0.0725, 0.0810, abs(position.x)) * step(0.63, position.y) * step(position.y, 0.72) * step(abs(position.z - 0.018), 0.032);
    #endif
  #endif
  #ifdef PEOPLE
    turned = mx.z > 0.0 ? -1.0 : 1.0;   // limbs point every way: the side they are on says which gallery they belong to
  #endif
  #ifdef FADES
    // how much of a person is there: less towards the end of the range in which people are kept, and over half a second when one turns up late
    float born = 0.0;
    #ifdef USE_INSTANCING
      born = instanceMatrix[0][3];   // npcFill: when this one appeared (0 = long ago); no other use is made of this place
    #endif
    vFade = clamp((uPFade.x - abs(mx.x - uPRef.x)) * uPFade.y, 0.0, 1.0) * clamp((uPFade.z - abs(floor((mx.y + 0.31) / uG.y) * uG.y - uPRef.y)) * uPFade.w, 0.0, 1.0);
    if (born > 0.0) vFade *= clamp((uPT - born) * 2.0, 0.0, 1.0); vFade *= uPAll;      // uPAll: when he did not wait for them, all of them come in together (npc.js, npcLater)
  #endif
  vec4 w = modelMatrix * vec4(p, 1.0);
  #if defined(USE_INSTANCING) && !defined(PEOPLE)
    w.y = max(w.y, uLowY);   // the lowest floor lies level with the ground: the front of its edge, 42 cm high, would show through that (the far pass draws the ground behind everything real)
  #endif
  vWp = w.xyz;
  vec3 wn = (vec4(normalMatrix * n, 0.0) * viewMatrix).xyz; vWn = wn / max(length(wn), 1e-6);
  // which segment and floor this object belongs to (from its own place, so patterns never slide or tear)
  vCell = vec2(floor((mx.x + (turned < -0.5 ? -0.5 : 0.5)) / uG.x), floor((mx.y + 0.31) / uG.y));
  float oc = occ; if (oc > 1.0) oc = (oc - 1.0) * (1.0 - smoothstep(4.5, 7.5, length(w.xyz - cameraPosition)));      // the shade of a line thinner than a pixel further off (gallery-geo.js, panel)
  vTuv = uv; vOcc = oc; vGi = vec4(gi.rgb * gi.rgb * uFin2.w, gi.a);
  #if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)
    vCol = vec3(1.0);
    #ifdef USE_COLOR
      vCol *= color;
    #endif
    #ifdef USE_INSTANCING_COLOR
      vCol *= instanceColor;
    #endif
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
LK.ENV = `
float emR = 0.0;       // 1: the shelves of this gallery are empty (it shows in the polished floor)
// what a polished surface in the gallery mirrors: the ceiling with its strip, the shelves, or the open chasm; softer when rough
vec3 lkEnv(vec3 P, vec3 R, float rough) {
  float w = -P.z, yc = uG.y - 0.3;
  float ty = R.y > 1e-3 ? (yc - P.y) / R.y : R.y < -1e-3 ? -P.y / R.y : 1e4, tw = R.z < 0.0 ? (uShelf.x - w) / max(-R.z, 1e-3) : (w - uG.z) / max(R.z, 1e-3);
  ty = max(ty, 0.0); tw = max(tw, 0.0); vec3 c, q, n, at; vec4 r = vec4(0.0);      // c: the colour of what is mirrored, n and at: which way it faces and where. The light on it is worked out once, at the end
  if (ty < tw) { at = P + R * ty; c = vec3(R.y > 0.0 ? 0.76 : 0.30); n = vec3(0.0, R.y > 0.0 ? -1.0 : 1.0, 0.0); }
  else {
    q = P + R * tw;
    if (R.z < 0.0) {
      vec3 b = vec3(0.68); float v = (q.y - uShelf.y) / 0.457, blur = rough * rough * tw * 1.5 + 0.01;      // the rows of white books, a dark line over each
      float f = fract(v), s = clamp(blur * 2.0, 0.03, 0.5); b *= mix(0.80, 0.35 + 0.65 * smoothstep(0.78, 0.78 - s, f), 1.0 - smoothstep(0.2, 0.6, blur));
      b = mix(b, vec3(0.25), emR);
      n = vec3(0.0, 0.0, 1.0); at = vec3(q.x, min(q.y, yc - 0.45), q.z);      // above the shelves stands the marble cornice (the light cells inside it are dark)
      c = q.x > uShelf.z ? mix(b, vec3(0.74), smoothstep(yc - 0.3 - blur * 0.5, yc - 0.26 + blur * 0.5, q.y)) : vec3(0.7);
    } else { // out over the chasm, and in front of it the balustrade
      c = vec3(0.36); n = vec3(0.0, 0.0, -1.0); at = vec3(q.x, clamp(q.y, 0.3, yc), -uG.z * 0.6);
      if (uQ > 0.5 && uGS.z < 0.5 && q.y < uPRail.z + 1.0 / max(uPRail.w, 1e-3)) { float bl = max(0.012, rough * rough * tw * 1.6 + 0.004 * tw); r = texture2DGradEXT(tBack, vec2(1.0 - (q.x - uPRail.x) * uPRail.y, clamp((q.y - uPRail.z) * uPRail.w, 0.004, 0.996)), vec2(bl * uPRail.y, 0.0), vec2(0.0, bl * uPRail.w)); }
    }
  }
  c *= giGallery(n, at); if (r.a > 0.0) { vec3 rc = r.rgb / max(r.a, 0.01); c = mix(c, rc * rc * 2.0 * (uDay + uNight * 0.75), clamp(r.a, 0.0, 1.0)); }
  return c + uDay * stripGloss(P, R, rough);
}
float ggx(float nh, float a) { float a2 = a * a, d = max(nh * nh * (a2 - 1.0) + 1.0, 1e-3); return a2 / (3.1416 * d * d); }
vec3 lampGloss(vec3 P, vec3 n, vec3 V, float rough, vec4 lp, vec3 lc) { vec3 d = lp.xyz - P; float r2 = dot(d, d); if (r2 > lp.w * lp.w) return vec3(0.0); float r = sqrt(r2); vec3 l = d / max(r, 1e-3), hv = l + V; hv /= max(length(hv), 1e-3); float nl = max(dot(n, l), 0.0); return lc * min(24.0, ggx(clamp(dot(n, hv), 0.0, 1.0), max(0.06, rough * rough)) * 0.8) * nl / (r2 + 0.3) * step(r, lp.w); }
`;
// Light through thin things (the switch "Light through paper and cloth"; off: one comparison). Only for people, and for what moves about with them: cloth lets a little of a lamp
// behind it through, most where it is one layer against the light: at its edges. Skin goes from light to dark softly, a little red on the way, and fingers and ears are red against a lamp.
// Paper glows faintly, with the print of its other side in it, the wrong way round. uThin: 1 cloth, 2 skin, 3 paper; how much of it
LK.THIN = `
uniform float uThinOn; uniform vec4 uThinK; uniform vec2 uThin;
vec3 thinLight(vec3 P, vec3 N, vec3 V, bool room, vec3 alb, float thin, vec3 other) {
  int i = room ? P.x < 1.5 ? 1 : isBath(P) > 0.5 ? 3 : 2 : 0; vec4 lp = i == 0 ? uLampP[0] : i == 1 ? uLampP[1] : i == 2 ? uLampP[2] : uLampP[3]; vec3 lc = i == 0 ? uLampC[0] * uThinK.x : i == 1 ? uLampC[1] * uThinK.y : i == 2 ? uLampC[2] * uThinK.z : uLampC[3] * uThinK.w;
  vec3 d = lp.xyz - P; if (i == 0 && P.x > 0.5 * uG.x) d.x += uG.x; float r2 = dot(d, d) + 0.05; d /= sqrt(r2); vec3 e = lc / r2; float nl = dot(N, d), back = max(-nl, 0.0), to = max(-dot(V, d), 0.0), nv = max(dot(N, V), 0.0);
  if (uThin.x < 1.5) { float g = 1.0 - nv; return alb * e * uThin.y * (0.025 + 0.90 * g * g * g) * (0.35 + 0.65 * to * to) * smoothstep(-0.25, 0.75, -nl + 0.35 * g) * vec3(1.0, 0.86, 0.70); }
  if (uThin.x < 2.5) { float w = max(0.0, (nl + 0.42) / 1.42); w = w * w - max(nl, 0.0) * 0.70; return alb * e * uThin.y * (max(w, 0.0) * vec3(0.80, 0.24, 0.12) + thin * back * vec3(1.25, 0.24, 0.09)); }
  return alb * e * uThin.y * back * other * vec3(1.0, 0.84, 0.62);
}
`;
const LK_FS = LK_CENT + `
uniform vec3 diffuse, emissive; uniform float roughness, metalness, opacity;
#ifdef USE_SKINNING
varying vec3 vRp, vRn;
#endif
varying vec3 vWp, vWn; varying vec2 vTuv, vCell; varying vec3 vRepK; CENT varying vec4 vGi; CENT varying float vOcc;
#if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)
varying vec3 vCol;
#endif
#ifdef USE_MAP
uniform sampler2D map;
#endif
#ifdef USE_ENVMAP
uniform samplerCube envMap; uniform float flipEnvMap;
#endif
uniform sampler2D tFin, tDet;
uniform vec4 uFin;    // 1/metres of the image (0 = none, negative = uses the mesh uv), 1/metres of the detail (negative = by the mesh uv, which is in metres), detail strength, polish (mirror) 0..1
uniform vec4 uFin2;   // detail also shades (0/1), emissive follows the strips (0/1), emissive brightness, scale of baked vertex light
uniform vec4 uRealK, uRep, uRepF;
${LK.GLSL}${LK.ENV}
#ifdef PEOPLE
${LK.THIN}
#ifdef USE_SKINNING
varying float vThin;
#endif
#endif
#ifdef FADES
varying float vFade;
#endif
void main() {
  #ifdef FADES
    if (vFade < 0.999 && fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) >= vFade) discard;   // a fine dither, no blending needed
  #endif
  #ifndef FADES
    if (vRepK.y - vRepK.x < 0.999) { float dt = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))); if (dt < vRepK.x || dt >= vRepK.y) discard; }   // one model of a repeated piece giving way to the next: what this one leaves out the other one shows
  #endif
  #ifndef PEOPLE
    if (uRealK.x * (1.0 - uRealK.z) < 0.999 && abs(vWp.z) > uG.z - 0.6 && uGS.z < 0.5) {   /* never in the pictures the far view takes of the real pieces (uGS.z: capture) */ float rk = uRealK.x * mix(1.0, clamp((1.09 - abs(vCell.y - uRealK.y)) / 0.4, 0.0, 1.0), uRealK.z); if (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) >= rk) discard; }   // the real gallery fading into the far view (not what you carry, not people)
    float fe = (uRepF.z - abs(vWp.x - uRep.x)) * uRepF.w; if (fe < 1.0 && uGS.z < 0.5 && abs(vWp.z) > uG.z - 0.6 && fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) >= fe) discard;   // far along your own gallery too the real one gives way to the far view, always at the same distance: so nothing changes when the library moves its anchor by a segment
  #endif
  vec4 base = vec4(diffuse, opacity); vec3 alb;
  #if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)
    base.rgb *= vCol;
  #endif
  #ifdef USE_MAP
    vec4 mt = texture2D(map, vTuv); base.a *= mt.a; alb = toLin(base.rgb) * toLin(mt.rgb);
  #else
    alb = toLin(base.rgb);
  #endif
  #ifdef ALPHATEST
    if (base.a < ALPHATEST) discard;
  #endif
  // the segment-local frame of the left gallery (the right one is the same thing turned round)
  float sg = vWp.z > 0.0 ? -1.0 : 1.0; vec3 P = vec3(vWp.x - vCell.x * uG.x, vWp.y - vCell.y * uG.y, vWp.z * sg); if (sg < 0.0) P.x = uG.x - P.x;
  vec3 N = vWn / max(length(vWn), 1e-5), V = cameraPosition - vWp; V /= max(length(V), 1e-4);
  #ifdef DOUBLE_SIDED
    if (dot(N, V) < 0.0) N = -N;
  #endif
  N.xz *= sg; V.xz *= sg; vec3 Ng = N;
  // finish: image and fine relief, projected in metres on the side this surface faces
  #ifdef USE_SKINNING
    vec3 Q = vRp, ab = abs(vRn);
  #else
    vec3 Q = P, ab = abs(N);
  #endif
  vec3 Px = dFdx(Q), Py = dFdy(Q); vec2 uv, gx, gy; vec3 Tn, Bn;
  if (ab.y > 0.71 || (ab.y >= ab.x && ab.y >= ab.z)) { uv = Q.xz; gx = Px.xz; gy = Py.xz; Tn = vec3(1.0, 0.0, 0.0); Bn = vec3(0.0, 0.0, 1.0); }
  else if (ab.z >= ab.x) { uv = Q.xy; gx = Px.xy; gy = Py.xy; Tn = vec3(1.0, 0.0, 0.0); Bn = vec3(0.0, 1.0, 0.0); }
  else { uv = Q.zy; gx = Px.zy; gy = Py.zy; Tn = vec3(0.0, 0.0, 1.0); Bn = vec3(0.0, 1.0, 0.0); }
  float rough = roughness, brk = 0.0, pol = 0.0; rough = min(1.0, sqrt(max(rough * rough, 1.4 * length(fwidth(Ng)))));   // a curve only a few pixels wide mirrors a wide piece of the room: blur it as much, no beads or sparkling dots
  if (uFin.x > 0.0) alb *= toLin(texture2DGradEXT(tFin, uv * uFin.x, gx * uFin.x, gy * uFin.x).rgb);
  else if (uFin.x < -50.0) alb *= toLin(texture2D(tFin, vTuv).rgb);
  else if (uFin.x < 0.0) alb *= toLin(texture2D(tFin, vec2(vTuv.y, P.x * -uFin.x)).rgb);
  if (uFin.y != 0.0) {
    if (uFin.y < 0.0) { uv = vTuv; gx = dFdx(vTuv); gy = dFdy(vTuv); } float dk = abs(uFin.y); vec3 d = texture2DGradEXT(tDet, uv * dk, gx * dk, gy * dk).rgb; vec2 dn = (d.xy * 2.0 - 1.0) * uFin.z;
    N = normalize(N + Tn * dn.x + Bn * dn.y); alb *= mix(1.0, 0.55 + 0.6 * d.z, uFin2.x);
  }
  if (uFin.w > 0.9 && N.y > 0.9 && P.y < 0.1 && metalness < 0.5) { rough *= 0.42; pol = 1.0; alb *= 0.80 * mix(vec3(1.0), alb * 1.18, 0.65); }    // walked-on marble is polished
  if (uQ > 1.5) { brk = texture2D(tNoise, uv * 0.61).g - 0.5; rough = clamp(rough * (1.0 + brk * 0.7), 0.03, 1.0); }
  // light: baked per vertex, or the volumes
  bool room = P.z < -uG.w - 0.05; vec3 E;
  float hasGi = step(0.0001, vGi.r + vGi.g + vGi.b);
  if (hasGi > 0.5) {
    E = room ? roomLight(vGi.rgb, vGi.a) : lkFill(vec3(vGi.r * lkDeep(vGi.r))) * uDay + uNight * (0.35 + min(1.0, vGi.r)) + lkSoft((vGi.g * 0.5 + vGi.b) * uLampC[0]);
    E *= clamp(1.0 + (N.y - Ng.y) * 0.6 + (N.x - Ng.x + N.z - Ng.z) * 0.35, 0.5, 1.5);
  } else E = room ? roomLight(giRoom(N, P), isBath(P)) : giGallery(N, P);
  #ifdef PEOPLE
    float dr = smoothstep(-0.45, 0.15, P.z + uG.w); if (dr > 0.0 && dr < 1.0) E = mix(roomLight(giRoom(N, P), isBath(P)), giGallery(N, vec3(P.xy, max(P.z, 0.25 - uG.w))), dr);   // somebody in a doorway stands in both lights, no line across the body
  #endif
  if (uNDyn > 0) E += dynLamps(P, N);
  if (uFin.y < 0.0) { vec3 ls = vec3(0.0, uStrip.y - P.y, -uStrip.x - P.z); E *= clamp(1.0 + 1.3 * dot(N - Ng, ls) / max(length(ls), 0.1), 0.5, 1.5); E = mix(E, vec3(lum(E)) * vec3(0.96, 0.99, 1.09), 0.4 * (1.0 - clamp(uGS.w, 0.0, 1.0))); }   // leather: the grain shows in the slanting light of the strip; at night a book in your hand stays as white as those on the shelves
  float open = 1.0 - vOcc;
  #ifdef DARKIN
    if (!gl_FrontFacing) open = min(open, 0.30);   // the inside of a sleeve or a skirt
  #endif
  E *= open;
  alb = lkDusk(alb, E);
  // gloss
  float nv = clamp(dot(N, V), 0.0, 1.0); vec3 f0 = mix(vec3(uFin.w > 0.9 ? (N.y > 0.9 && P.y < 0.1 ? 0.11 : 0.055) : 0.04), alb, metalness), F = f0 + (max(vec3(1.0 - rough), f0) - f0) * pow(1.0 - nv, 5.0), env = vec3(0.0), R = reflect(-V, N); if (pol > 0.5) { float g = 1.0 - nv; F = vec3(0.10 + 0.72 * g * g * g * g); }
  #ifdef USE_ENVMAP
    vec3 Rw = R; Rw.xz *= sg; gl_FragColor = vec4(textureCube(envMap, vec3(flipEnvMap * Rw.x, Rw.yz)).rgb * 0.93, 1.0); return;
  #endif
  if (metalness > 0.01 || roughness < 0.7) {
    if (uEmD.z > 0.5) emR = emAt(vec2(vCell.x, vCell.y + uEmD.w));
    if (room) { int i = P.x < 1.5 ? 1 : isBath(P) > 0.5 ? 3 : 2; vec4 lp = i == 1 ? uLampP[1] : i == 3 ? uLampP[3] : uLampP[2]; vec3 lc = i == 1 ? uLampC[1] : i == 3 ? uLampC[3] : uLampC[2];
      env = roomLight(giRoom(R, P), isBath(P)) * 0.75; env += lampGloss(P, N, V, rough, lp, lc) / max(vec3(0.04), F) * F; }
    else if (uFin.w > 0.0 && uQ > 0.5 && P.z < -uG.z + 0.3) env = lkEnv(P, R, rough) * mix(1.0, uFin.w, 1.0 - metalness) + lampGloss(P, N, V, rough, uLampP[0], uLampC[0]);
    else { env = giGallery(R, P) * 0.7 + uDay * stripGloss(P, R, rough) * step(uG.z - 0.6, -P.z) + lampGloss(P, N, V, rough, uLampP[0], uLampC[0]); }
    env *= 0.35 + 0.65 * open; if (metalness > 0.5) env = mix(vec3(lum(env)), env, 0.55);
  }
  #ifdef PEOPLE
    vec3 thr = vec3(0.0); if (uThinOn > 0.001 && uThin.x > 0.5) {
      float th = 0.0; vec3 ot = vec3(1.0);
      #ifdef USE_SKINNING
        th = vThin;
      #endif
      #ifdef USE_MAP
        if (uThin.x > 2.5) ot = mix(vec3(0.42), vec3(1.0), texture2DGradEXT(map, vec2(1.0 - vTuv.x, vTuv.y), dFdx(vTuv), dFdy(vTuv)).rgb);
      #endif
      thr = thinLight(P, N, V, room, alb, th, ot);
    }
  #endif
  vec3 em = toLin(emissive); float emk = uFin2.z * mix(1.0, uGS.w, uFin2.y); if (uFin2.y > 0.5) em = uDay * (lum(em) / max(lum(uDay), 1e-3));   // the strips have the colour of the day light, as in the far pass
  #ifdef USE_MAP
    em *= toLin(mt.rgb);
  #endif
  float dist = length(cameraPosition - vWp); vec3 col = (alb * (1.0 - metalness) * (1.0 - 0.8 * pol * F.x) * E + F * env) * (uGS.z > 0.5 ? vec3(1.0) : lkDim(dist));
  #ifdef PEOPLE
    if (uThinOn > 0.001 && uThin.x > 0.5) col += thr * uThinOn * lkDim(dist);
  #endif
  float el = lum(em) * emk, glow = clamp(el * 0.3, 0.0, 1.0); vec3 emc = em * emk;
  if (el > 0.02) { float d = abs(-P.z - uStrip.x) / max(uStrip.z, 0.01), fall = uFin2.y > 0.5 ? (d < 1.6 ? 1.0 - 0.55 * min(d * d, 1.0) : 0.8) : 0.42 + 0.58 * nv * nv; emc *= min(1.0, 2.3 / el) * fall; }
  vec4 o = lkOut(col + emc, glow);
  if (uGS.z < 0.5 && base.a < 0.999) o.a = base.a;
  if (uRealK.w > 0.5) { // dev, Pops: which model this is. Green: the one close to you, yellow: the lighter one, blue-green: a piece with only one model; red: where one gives way to another
    bool f = vRepK.y - vRepK.x < 0.999;
    #ifndef PEOPLE
      f = f || (abs(vWp.z) > uG.z - 0.6 && (uRepF.z - abs(vWp.x - uRep.x)) * uRepF.w < 1.0);
    #endif
    if (f || vRepK.z > 0.5) o.rgb = mix(o.rgb, (f ? vec3(1.0, 0.1, 0.05) : vRepK.z < 1.5 ? vec3(0.1, 0.85, 0.1) : vRepK.z < 2.5 ? vec3(1.0, 0.85, 0.0) : vec3(0.0, 0.8, 0.8)) * (0.3 + 0.9 * lum(o.rgb)), 0.6); }
  gl_FragColor = o;
}`;
LK.matVer = 0;
function lkCompile(sh) { sh.vertexShader = LK_VS; sh.fragmentShader = SAFE.on ? SAFE_FS : LK_FS + safeBreak(); Object.assign(sh.uniforms, LK.U, this.lk); }
if (typeof THREE !== 'undefined') {
  const Std = THREE.MeshStandardMaterial;
  class LitMaterial extends Std {
    constructor(p) {
      super(); this.lk = { tFin: { value: LKX.white }, tDet: { value: LKX.flat }, uFin: { value: new THREE.Vector4(0, 0, 0, 0) }, uFin2: { value: new THREE.Vector4(0, 0, 6, 6) }, uThin: { value: new THREE.Vector2(0, 0) } };
      this.map = LKX.white; this.onBeforeCompile = lkCompile;     // always a picture (1 white pixel): fewer different shaders to build
      this.customProgramCacheKey = () => (SAFE.on ? 'lk-safe' : 'lk'); let ver = this.version || 0; Object.defineProperty(this, 'version', { get: () => ver + LK.matVer, set: v => { ver = v - LK.matVer; } }); if (p) this.setValues(p);
    }
  }
  try { THREE.MeshStandardMaterial = LitMaterial; } catch (e) { }
}
// give a material a finish by name; colour, roughness and metal of the object still count
function lkFinish(m, name, opt) {
  const F = LK.FINISH[name] || LK.FINISH.none, u = m.lk; opt = opt || {};
  if (F.img) u.tFin.value = lkTexture(F.img); if (F.det) u.tDet.value = lkTexture(F.det);
  u.uFin.value.set(F.img ? (F.uv === 2 ? -99 : (F.uv ? -1 : 1) / F.m) : 0, F.det ? (F.duv ? -1 : 1) / F.dm : 0, F.det ? F.dk : 0, F.refl || (F.metal ? 1 : 0));
  u.uFin2.value.x = F.shade || 0; if (opt.strip) u.uFin2.value.y = 1; if (opt.emi != null) u.uFin2.value.z = opt.emi;
  if (F.tint) m.color.multiply(lkV.c.set(F.tint)); if (F.gain) m.color.multiplyScalar(F.gain);
  if (F.rough != null && Math.abs(m.roughness - 0.85) < 1e-6) m.roughness = F.rough;    // 0.85 = untouched default
  if (F.metal != null && !(m.metalness > 0)) m.metalness = F.metal;
  return m;
}

// ---------- day and night, lamps ----------
const lkV = typeof THREE !== 'undefined' ? { c: new THREE.Color(), v: new THREE.Vector3(), w: new THREE.Vector3() } : {};
const lkLinCol = (hex, k, out) => { const c = lkV.c.set(hex), f = x => x * (x * (x * 0.305306011 + 0.682171111) + 0.012522878); return out.set(f(c.r) * k, f(c.g) * k, f(c.b) * k); };
LK.lamps = [];          // template lamps: { o, slot (0 hall, 1 stairs, 2 bedroom, 3 bath) or -1 (moved or added) }
function lkLampSlots(t) { // the four standard lamps are in the baked light; any other lamp becomes a simple live one
  LK.lamps = []; const std = { hallLamp: 0, swLamp: 1, bedLamp: 2, bathLamp: 3 }, D = SEGT.DEFAULT.objects; let nd = 0;
  t.objects.filter(o => o.light.kind !== 'none').forEach(o => {
    const s = std[o.id], d = D.find(x => x.id === o.id), same = s != null && d && d.pos.join() === o.pos.join() && d.light.range === o.light.range;
    LK.lamps.push({ o, slot: same ? s : -1, dyn: same ? -1 : nd < 4 ? nd++ : -1, k: same && d ? o.light.intensity / Math.max(0.01, d.light.intensity) : 1 });
  });
  const R = typeof ART_GI !== 'undefined' && ART_GI.R; if (R && !LKG.patch) LKG.patch = lkData(b64u8(R.data), R.n[0], R.n[1] * 2); if (R) LK.U.tGR.value = LKG.patch;
  LK.U.uGR.value.z = R && lkStdSizes(t.g) && R.of.every((id, i) => { const o = t.objects.find(x => x.id === id); return o && BAKE.hash(o, SEGT.matSrc(o, t)) === R.h[i]; }) ? 1 : 0;
  LK.U.uNDyn.value = nd; for (const l of LK.lamps) { const e = eff(l.o, t).p, v = l.slot >= 0 ? LK.U.uLampP.value[l.slot] : l.dyn >= 0 ? LK.U.uDynP.value[l.dyn] : null; if (v) v.set(e[0], e[1], e[2], l.o.light.range || 8); }
}
// by day neutral white with only a breath of warmth (marble and white books must read as white); at night warm lamps: hall, stairs, bedroom, bathroom
LK.DAY = { strip: '#FFFDFA', stripK: 1.0, lamp: '#FFFCF7', hall: '#FFFBF4', hallD: 0.42, roomK: { 1: 0.72, 2: 0.9, 3: 0.66 }, lampN: ['#FFDCA9', '#FFDCAA', '#FFE7C7', '#FFE7C7'], nightA: '#7C93C8', nightK: 0.13, expDay: 1.0, expNight: 1.55, hallN: 1.9 };
let lkSnap = true, lkLastT = null;
LK.snapTime = () => { lkSnap = true; };
function lkDayLevel(min) { return FP.dayLevel(min); }   // first.js needs it before the game is here
function lkUniforms(t, editor) {
  const U = LK.U, g = t.g, D = LK.DAY; lkLight(g); if (LK.lampTpl !== t) { LK.lampTpl = t; lkLampSlots(t); }
  const want = editor ? 1 : lkDayLevel(st.time); if (lkSnap || lkLastT == null || Math.abs(st.time - lkLastT) > Math.max(60, window.BabelTime ? BabelTime.rate * 3 : 0)) LK.day = want; else if (!LK.holdLight) LK.day += Math.max(-0.02, Math.min(0.02, want - LK.day)); lkSnap = false; lkLastT = st.time;   // held: a frame drawn once more for the picture of a place is no step of the light
  const day = LK.day * LK.day * (3 - 2 * LK.day);
  U.uG.value.set(g.segLen, g.floorH, g.chasm / 2, g.chasm / 2 + g.walkway);
  const strip = t.objects.find(o => o.id === 'strip'), sd = SEGT.DEFAULT.objects.find(o => o.id === 'strip'), sc = strip ? strip.mat.emissive : '#000000', se = strip ? Math.min(3, strip.mat.emi) : 0;
  if (strip) { const e = eff(strip, t); U.uStrip.value.set(-e.p[2], e.p[1] - 0.005, strip.type === 'lightline' ? 0.05 : e.s[2] / 2, 13 * se); }
  // the strips' colour: the template's own colour on top of the warm white of the design
  const k = Math.max(0, g.sun / 0.3) * se * D.stripK * day; lkLinCol(D.strip, k, U.uDay.value); lkLinCol(sc, 1, lkV.v); if (sd) lkV.v.divide(lkLinCol(sd.mat.emissive, 1, lkV.w)); U.uDay.value.multiply(lkV.v); U.uGS.value.w = day * se;   // the design's white, shifted by how the template's strip differs from the default one
  lkLinCol(D.nightA, D.nightK * (1 - day) + 0.0, U.uNight.value); U.uNight.value.addScaledVector(lkLinCol(g.ambColor, 1, lkV.v), Math.max(0, g.amb - 0.12) * 0.8);
  U.uGS.value.y = LK.exposure * (D.expNight + (D.expDay - D.expNight) * day);
  // the corners of the picture are darkened at night only
  LK.vig = 0.62 + (0.05 - 0.62) * day; U.uDim.value.set(...LK.dimNight.map(v => v + (1 - v) * day), 30);
  for (let i = 0; i < 4; i++) { U.uLampC.value[i].set(0, 0, 0); U.uDynC.value[i].set(0, 0, 0); }
  for (const l of LK.lamps) { const v = l.slot >= 0 ? U.uLampC.value[l.slot] : l.dyn >= 0 ? U.uDynC.value[l.dyn] : null; if (!v) continue; const f = editor ? 1 : lightFactor(l.o); lkLinCol(l.slot === 0 ? D.hall : D.lamp, 1, v); v.lerp(lkLinCol(D.lampN[l.slot] || D.lampN[2], 1, lkV.v), 1 - day).multiplyScalar(l.k * f * (l.slot < 0 ? l.o.light.intensity * 1.4 : 1) * (l.slot === 0 ? D.hallD + (D.hallN - D.hallD) * (1 - day) : D.roomK[l.slot] || 1)); const dl = SEGT.DEFAULT.objects.find(x => x.id === l.o.id); lkLinCol(l.o.light.color, 1, lkV.v); if (dl) lkV.v.divide(lkLinCol(dl.light.color, 1, lkV.w)); v.multiply(lkV.v); }
  const sh = SEGT.shelvesOf(t), e = eff(sh, t); U.uShelf.value.set(-(e.p[2] + e.s[2] / 2), e.p[1] - e.s[1] / 2, e.p[0] - e.s[0] / 2, e.p[0] + e.s[0] / 2);
}
function lkInit(r) { // called once with the renderer
  LK.U.tNoise.value = lkTexture('noise'); LK.U.tLeather.value = lkTexture('leather');
  const an = Math.min(8, r.capabilities.getMaxAnisotropy()); Object.values(LK.TEX).forEach(t => { t.anisotropy = an; });
  r.outputEncoding = THREE.LinearEncoding; r.toneMapping = THREE.NoToneMapping;
}
// the pictures are unpacked only when he wants to go in: the front page has nothing to do with them
// the pictures and the baked light (ART_IMG, ART_GI, LOBBY_GI): inside the page, or in the public page a file of its own that comes last (keep.js)
LK.art = () => window.BabelKeep && BabelKeep.art || Promise.resolve(true);
LK.ready = new Promise(r => { LK.load = () => { LK.load = () => { }; LK.images = LK.art().then(() => typeof THREE !== 'undefined' ? lkLoadImages() : null); Promise.all([LK.images, (document.fonts && document.fonts.ready) || 0]).then(r); }; });

// ---------- the bookshelves: every pixel looks into the shelf ----------
// All books are the same: 34.5 cm tall, 25 cm deep, 3.6 cm thick, white calf over a rounded spine with four raised bands, gilt page edges.
// A shelf cell is 0.457 m high with boards at top and bottom. The ray from the eye enters at depth d0 behind the shelf front and meets the
// rounded spine of a book (or, past its crest, the next one), the joint between two books, the top of a book, a board, the dark back, or, where
// a book is out (tGap), the side of the next book. Every edge is worked out as its share of the pixel, so nothing crawls or flickers.
// Further off (shelfFar) the same shelf is drawn from its averages: rows of white with a grey line for every joint while there is room for one.
LK.SHELF = `
uniform sampler2D tGap; uniform vec4 uSeed, uShelf2;   // seed: floor, segment (low digits), floors fallen since the anchor moved, books out near here; shelf2: shelves, pitch, metres per book, books per bay
#define BH 0.345
#define BD 0.25
#define BAND0 0.078
#define BANDP 0.064
#define BT 0.0175
#define UPR 0.013
#define CREST 0.072
#define BACK 0.38
#define LEATHER vec3(0.902, 0.866, 0.800)
#define BOARD vec3(0.80, 0.785, 0.755)
#define GILT vec3(0.60, 0.425, 0.205)
#define REAR vec3(0.50, 0.49, 0.47)
float h21(vec2 p) { vec3 a = fract(vec3(p.xyx) * 0.1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
vec2 h22(vec2 p) { vec3 a = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); a += dot(a, a.yzx + 33.33); return fract((a.xx + a.yz) * a.zy); }
float shCov(float x, float f, float a, float b) { return clamp((min(x + f, b) - max(x - f, a)) / (2.0 * f), 0.0, 1.0); }
// light in a white hollow that sees only the share F of the open side
float cav(float F) { return F / (1.0 - 0.66 * (1.0 - F)); }
// books that are out: x = 0 if a book stands in place i, else 1 + empty places next to it on the left, y = the same on the right
bool gapNear(vec3 rel) { return uSeed.w > 0.5 && abs(rel.x) < 1.5 && abs(rel.y) < 1.5; }
float gapRow(vec3 rel, float k) { return (((rel.x + 1.0) * 3.0 + rel.y + 1.0) * 2.0 + rel.z) * uShelf2.x + uShelf2.x - 1.0 - k; }
vec2 gapAt(float i, float row) { return floor(texture2DLodEXT(tGap, (vec2(i, row) + 0.5) / vec2(floor((uShelf.w - uShelf.z) / uShelf2.z + 0.5), uShelf2.x * 18.0), 0.0).xw * 255.0 + 0.5); }
// An empty compartment: a white box, 3 m wide, 42 cm high, 31 cm deep behind the place of the spines, wide open in front. So it is light everywhere; the board
// above lays a soft shade on the top of the back. Near and far use the same function, so nothing changes on the way there.
#define STONE vec3(0.785, 0.782, 0.772)
#define EMK 0.70        // how much darker it is in there than on the open walls: grey enough to tell empty shelves from white books at a glance
float emT = 0.0;       // the table of the far view: 1 = draw empty shelves, -1 = draw full ones, whatever the place
// how light it is where a ray ends that passes the plane at depth d0 at height y over the board and x along the compartment. hx: half a pixel sideways
float emptyIn(float y, float x, float su, float sv, float d0, float wb, float room, float slope, float kd, float hx) {
  float zf = sv < -1e-5 ? d0 - y / sv : 1e3, zc = sv > 1e-5 ? d0 + (room - y) / sv : 1e3, z = min(min(zf, zc), BACK), yz = y + sv * (z - d0), am = mix(0.92, 0.70, kd), l;
  if (z > BACK - 1e-4) { float o = max(room - yz, 0.0); l = cav(0.5 * (o / length(vec2(o, BACK)) + yz / length(vec2(yz, BACK)))) * am * (1.0 - 0.36 * exp(-o / 0.09)) + 0.34 * kd * smoothstep(-0.08, 0.08, o - BACK * slope); }      // the back
  else { l = cav(0.5 - 0.5 * z / length(vec2(z, room))) * am; l = zf < zc ? l * 1.12 + 0.46 * kd * min(slope, 1.5) * smoothstep(-0.05, 0.05, room - z * slope) : l * 0.66; }                                                // the board below, the underside of the one above
  float a = abs(su), xs = su > 0.0 ? wb - UPR - x : x - UPR, w = a * (z - d0), s = w < 1e-5 ? 0.0 : 2.0 * hx < wb ? clamp((min(xs + hx, w) - max(xs - hx, 0.0)) / (2.0 * hx), 0.0, 1.0) : min(w / (wb - 2.0 * UPR), 1.0);
  if (s > 0.001) { float zs = clamp(d0 + xs / a, d0, z), ys = y + sv * (zs - d0); l = mix(l, cav(0.5 - 0.5 * zs / length(vec2(zs, 0.7 * room))) * am * (1.0 - 0.25 * exp(-max(room - ys, 0.0) / 0.09)) + 0.16 * kd, s); }                     // the side of the upright
  return l * EMK;
}
#ifndef MARB
uniform sampler2D tMarble;
#define MARB ${LK.FINISH.marble.m.toFixed(4)}
#define MARBN vec3(${new THREE.Color(LK.FINISH.marble.tint).multiplyScalar(LK.FINISH.marble.gain).toArray().map(v => (v * (v * (v * 0.305306011 + 0.682171111) + 0.012522878)).toFixed(4)).join(', ')})
#endif
// the veins of the marble in there and the thin dark line where two slabs meet, for eyes close enough to see them. xb: along the compartment, off: which piece of marble
vec3 emptyVeins(float y, float xb, float su, float sv, float d0, float wb, float room, float fx, float fy, vec2 off) {
  float g = 1.0 - smoothstep(0.012, 0.035, max(fx, fy)); if (g <= 0.0) return vec3(1.0);
  float ym = clamp(y, 0.002, room - 0.002), zf = sv < -1e-5 ? d0 - ym / sv : 1e3, zc = sv > 1e-5 ? d0 + (room - ym) / sv : 1e3, zs = su > 1e-4 ? d0 + max(wb - UPR - xb, 0.0) / su : su < -1e-4 ? d0 + (UPR - xb) / su : 1e3, z = min(min(zf, zc), BACK); bool side = zs > d0 && zs < z; z = side ? zs : z;
  float yz = ym + sv * (z - d0), xz = xb + su * (z - d0), fz = fy / max(abs(sv), 0.05); bool bk = z > BACK - 1e-3; vec2 p = side ? vec2(z, yz) : bk ? vec2(xz, yz) : vec2(xz, z), a = side ? vec2(fx / max(abs(su), 0.05), 0.0) : vec2(fx, 0.0), b = side || bk ? vec2(0.0, fy) : vec2(0.0, fz);
  vec3 m = toLin(texture2DGradEXT(tMarble, (p + vec2(off.x * 0.71 + off.y * 1.13, off.x * 1.37)) / MARB, a / MARB, b / MARB).rgb) * MARBN;
  float e = min(yz, room - yz); if (!bk) e = min(e, BACK - z);
  return mix(vec3(1.0), m / 0.775, g) * (1.0 - 0.30 * g * exp(-max(e, 0.0) / (0.006 + fy)));
}
vec3 shelfEmpty(float y, float x, float su, float sv, float k, float d0, float fx, float fy, float slope, float kd) {
  float pitch = uShelf2.y, room = pitch - 2.0 * BT, wb = uShelf2.z * uShelf2.w, f = max(0.5 * min(fy, pitch), 1e-4), wide = smoothstep(0.45, 1.0, fy / pitch), xb = x - floor(x / wb) * wb, l = 0.0;
  float ya = mix(clamp(y - f, 0.0, room), 0.0, wide), yb = mix(clamp(y + f, 0.0, room), room, wide), cb = mix(1.0 - shCov(y, f, 0.0, room), 2.0 * BT / pitch, wide); vec3 c = STONE;      // cb: how much of the pixel is the edge of a board
  if (cb < 0.999) {
    for (int j = 0; j < 4; j++) l += 0.25 * emptyIn(mix(ya, yb, (float(j) + 0.5) * 0.25), xb, su, sv, d0, wb, room, slope, kd, 0.5 * fx);
    c *= l * emptyVeins(y, xb, su, sv, d0, wb, room, fx, fy, vec2(k, floor(x / wb)));
  }
  return mix(c, STONE * 0.92, cb);
}
// a row of spines from further off, for a view S sideways: its mean brightness, how much darker the joints are, and where the darkest line falls (in books, from the middle of one). Fitted to the averages of the close-up
vec3 rowTone(float S) { float a = (S - 5.2) / (S < 5.2 ? 2.3 : 3.2); return vec3(mix(0.830, 0.985, smoothstep(5.0, 26.0, S)) - 0.128 * exp(-a * a), 0.288 / (1.0 + 0.12 * S + 0.012 * S * S), max(0.5 - 0.104 * S * (1.0 + 0.1 * S), -0.265)); }
// Across the chasm one book is about a pixel wide and the rows would turn into smooth slats. So they keep a faint upright rhythm: joints between groups of 2, 4 or 8
// books, whichever is 3 to 7 pixels wide (a plain wave, nothing in it is finer than the pixels, so it stays calm), and groups that differ a little in tone. Where 8 books get too narrow it is gone.
// s: place along the segment in books, fu: books per pixel. Gives the joints (-1..1) and the tone (-0.5..0.5)
vec2 groups(float s, float fu, float seed) {
  float lv = log2(max(fu, 1e-4) * 4.0), l0 = floor(lv), up = smoothstep(0.0, 0.7, lv - l0); vec2 o = vec2(0.0);
  for (int j = 0; j < 2; j++) {
    float l = l0 + float(j), w = j == 0 ? 1.0 - up : up; if (l < 0.5 || l > 3.5 || w < 0.004) continue;
    float g = exp2(l), t = s / g, i = floor(t), f = t - i, c = clamp(0.5 - 0.8 * min(f, 1.0 - f) * g / fu, 0.0, 0.5), sd = seed + l * 17.3;
    o += w * vec2(cos(6.2831853 * f), mix(h21(vec2(i, sd)), h21(vec2(i + (f < 0.5 ? -1.0 : 1.0), sd)), c) - 0.5);
  }
  return o;
}
vec3 shelfFar(vec3 Ef, float slope, float kd, float y, float xc, float su, float sv, float k, float q, float fu, float fv, float d0, vec2 cell, vec3 rel) {
  float pitch = uShelf2.y, room = pitch - 2.0 * BT, yc = y + sv * (CREST + 0.002 - d0), f = max(0.5 * fv * pitch, 1e-4), S = abs(su);
  float cs = shCov(yc, f, 0.0, BH), cg = shCov(yc, f, BH, room), cb = max(0.0, 1.0 - cs - cg), wide = smoothstep(0.45, 1.0, fv);
  cs = mix(cs, BH / pitch, wide); cg = mix(cg, (room - BH) / pitch, wide); cb = mix(cb, 2.0 * BT / pitch, wide);
  float bay = floor(xc / (uShelf2.z * uShelf2.w)), s = clamp((xc - bay * uShelf2.z * uShelf2.w - UPR) / q, 0.0, uShelf2.w - 0.001);
  vec3 rt = rowTone(S); float w = 0.38 * fu, line = exp(-19.74 * w * w) * cos(6.2831853 * ((s - floor(s) - 0.5) * (su < 0.0 ? -1.0 : 1.0) - rt.z));
  vec3 spine = LEATHER * rt.x * (1.0 - rt.y * line) * (1.0 - 0.08 * smoothstep(1.2, 1.7, slope));       // the lowest shelves lie in the shade of the board above
  vec2 gr = groups(bay * uShelf2.w + s, fu, k * 13.0 + cell.x * 1.37 + cell.y * 2.11); float dy = clamp(uGS.w, 0.0, 1.0); spine *= (1.0 - mix(0.08, 0.27, dy) * gr.x / (1.0 + 0.12 * S)) * (1.0 + mix(0.10, 0.34, dy) * gr.y);   // by day the picture is so bright that a quarter less light shows as 6 percent
  float dn = max(-sv, 0.0), upw = max(sv, 0.0), gt = mix(0.08 + 0.38 * dn / (dn + 1.4), 0.18 + 0.30 * upw / (upw + 1.2), smoothstep(-0.25, -0.02, sv));      // over the books: from below the board above, straight on the back, from above the heads of the books
  vec3 gap = gt * mix(vec3(1.0, 0.985, 0.955), vec3(1.10, 1.0, 0.80), smoothstep(0.05, 0.5, dn));
  if (gapNear(rel)) {
    float r = gapRow(rel, k), h = max(0.5, 0.5 * fu), a = 0.0, wr = 0.0; for (int j = -2; j <= 2; j++) { float i = floor(s) + float(j); if (i < 0.0 || i > uShelf2.w - 0.5) continue; vec2 g = gapAt(bay * uShelf2.w + i, r); if (g.x > 0.5) { a += clamp(min(s + h, i + 1.0) - max(s - h, i), 0.0, 1.0); wr = max(wr, g.x + g.y - 1.0); } }
    spine = mix(spine, vec3(mix(0.05, 0.26, smoothstep(3.0, 14.0, wr))), min(1.0, a / (2.0 * h))); }     // a single place is a dark slit, a wide hole is light inside
  return (cs * spine + cg * gap + cb * BOARD * 0.9) * Ef;
}
// The slim uprights between the bays, for eyes far enough away. Near you they are real pieces (gallery-geo.js) which stand 8 cm in front of the spines, so walking along the
// gallery you see their sides more than their fronts: each hides a strip of books that is longer the more slanting the view. This is that strip on the plane of the
// spines, exactly where the real one hides it, as its share of the pixel, down to where one stands behind the other and no books are left between them.
// u: along the shelves, su: how far the ray moves along per metre into the shelf, h: how far the fronts stand before the plane looked at, fx: the pixel there
// Gives x: share of the pixel, y: share of the front in it, z: where on the side it lies (0 at the books, 1 at the front)
float upI(float x, float w) { float i = floor(x); return i * w + min(x - i, w); }
vec3 shelfUp(float u, float su, float h, float fx) {      // its front edges are broken by 6 mm
  float b = uShelf2.z * uShelf2.w, a = abs(su), e = a * h, W = UPR + max(UPR + a * (h - 0.006), 0.72 * UPR + e), v = u + (su < 0.0 ? W - UPR : UPR), x = v / b, w = min(W / b, 1.0), p = 0.5 * fx / b, n = floor((uShelf.w - uShelf.z) / b + 0.5);
  if (x < 1.0 || x > n && W < b || u > n * b) return vec3(0.0);        // at both ends of the case stand the pilasters
  float t = v - floor(x) * b; t = su > 0.0 ? t : W - t; t += b * floor(max(W - t, 0.0) / b);
  return vec3(clamp((upI(x + p, w) - upI(x - p, w)) / (2.0 * p), 0.0, 1.0), mix(clamp((t - e) / max(fx, 1e-5) + 0.5, 0.0, 1.0), 2.0 * UPR / W, smoothstep(0.4, 1.2, fx / W)), mix(clamp(t / max(e, 1e-4), 0.0, 1.0), 0.5, smoothstep(0.4, 1.2, fx / W)));
}
#ifndef FARSHELF
uniform sampler2D tLeather;
// the spine as a slice of a cylinder. e: where the ray passes the plane of the crests, from the middle of the book towards where it is going;
// S: how far it moves sideways per metre inwards; o: how much deeper this book stands. Gives the place across the spine and the depth
vec2 cyl(float e, float S, float o, float R) { e += S * o; float b = R - S * e, t = e * e / max(b + sqrt(max(b * b - (1.0 + S * S) * e * e, 0.0)), 1e-6); return vec2(e + S * t, o + t); }
// a soft ridge along the spine: height and slope, widened to the size of a pixel (f)
vec2 ridge(float d, float s, float H, float f) { float w = s * s + 0.3 * f * f, h = H * s / sqrt(w) * exp(-0.5 * d * d / w); return vec2(h, -d / w * h); }
float bandAt(float y) { return y - BAND0 - BANDP * clamp(floor((y - BAND0) / BANDP + 0.5), 0.0, 3.0); }
vec2 relief(float y, float wv, float f) { return ridge(bandAt(y) + wv, 0.0030, 0.0019, f) + ridge(y - 0.0030, 0.0018, 0.0011, f) + ridge(y - BH + 0.0030, 0.0018, 0.0011, f); }   // four bands and a cap at both ends
// light on a spine whose normal is n: soft light from the gallery, and the strip under the ceiling (it stands 'slope' high)
float spineLight(vec3 n, float slope, float kd, float amb, float sun) { return mix((0.5 + 0.5 * n.z + 0.16 * n.y) * amb, max(0.0, n.z + n.y * slope) * sun, kd); }
// how far a book stands out of its place at height y: half a millimetre to a side, and a lean of a fraction of a degree (r: its random numbers)
float jit(vec2 r, float y) { return (r.y - 0.5) * 0.0009 + (fract(r.y * 7.31) - 0.5) * 0.0046 * (y - 0.1); }
// what the ray meets behind the plane of the spines. x, y: where it is at depth d0; run: the empty places round the one it falls into (0 = none)
vec3 inside(float x, float y, float su, float sv, float d0, float bay, float q, float hw, float room, float gi, vec2 run, bool gaps, float row, float sr, float slope, float kd, float fx, float fy) {
  float nb = uShelf2.w, a = room - BH, zf = sv < 0.0 ? d0 - y / sv : 1e3, zc = sv > 0.0 ? d0 + (room - y) / sv : 1e3, zu = su > 1e-4 ? d0 + (UPR + nb * q - x) / su : su < -1e-4 ? d0 + (UPR - x) / su : 1e3, z = min(min(zf, zc), min(zu, BACK)), t; bool hole = run.x > 0.5;
  if (!hole && sv < 0.0) { // looking down on the tops of the books
    float zh = d0 + (BH - y) / sv;
    if (zh < CREST + BD && zh > d0 && zh < zu) {
      float s = (x + su * (zh - d0) - UPR) / q, i = clamp(floor(s), 0.0, nb - 1.0); if (gaps) { run = gapAt(bay * nb + i, row); gi = i; hole = run.x > 0.5; }
      if (!hole) { // gilt pages between white boards, in the shade of the shelf above: the gold mirrors its dark underside
        float ex = abs((s - i - 0.5) * q - jit(h22(vec2(bay * nb + i, sr)), BH)), fp = fx + abs(su / sv) * fy, fz = max(-fy / sv, 1e-4), bd = clamp((ex - hw + 0.0034) / fp + 0.5, 0.0, 1.0), jt = clamp((ex - hw) / fp + 0.5, 0.0, 1.0) * (gaps && gapAt(bay * nb + (s - i > 0.5 ? min(i + 1.0, nb - 1.0) : max(i - 1.0, 0.0)), row).x > 0.5 ? 0.35 : 1.0), r = zh - CREST, up = mix(1.3 * (1.0 - zh / sqrt(zh * zh + a * a)), slope * smoothstep(-0.012, 0.014, a - zh * slope), kd), z2 = zh - a / sv - 0.07, le = 0.5;
        if (uQ > 0.5) le = texture2DGradEXT(tLeather, vec2((s - i) * q * 2.4 + i * 0.37, zh * 0.05) / 0.12, vec2(fp * 20.0, 0.0), vec2(0.0, fz * 0.42)).b;   // the leaves: the grain picture drawn out into lines
        vec3 gd = GILT * ((0.20 * up + 0.80 * (z2 < BACK - 0.07 ? 0.18 + 0.50 * cav(0.5 - 0.5 * z2 / sqrt(z2 * z2 + a * a)) : 0.19)) * (1.0 - 0.40 * smoothstep(0.02, 0.20, r)) * (0.70 + 0.60 * le)) + vec3(1.0, 0.79, 0.44) * 0.32 * exp(-(r - 0.019) * (r - 0.019) / 1.1e-4) * (0.35 + 1.3 * le);
        gd *= 1.0 - 0.5 * exp(-max(hw - 0.0034 - ex, 0.0) / 0.0024);
        return mix(mix(gd, LEATHER * mix(up, 0.35, 0.25), max(bd, clamp((0.0050 - r) / fz + 0.5, 0.0, 1.0))), vec3(0.03), jt);
      }
      y = BH; x += su * (zh - d0); d0 = zh;
    }
  }
  float w = 0.0, xl = 0.0, xr = 0.0; vec3 c;
  if (hole) { w = (run.x + run.y - 1.0) * q + (q - 2.0 * hw); xl = UPR + (gi - run.x + 0.5) * q + hw; xr = UPR + (gi + run.y + 0.5) * q - hw; }      // an empty place: its width, and the sides of the books on the left and right of it
  if (zu <= z) { t = max(zu - 0.07, 0.0); float o = hole ? 0.05 : a; c = BOARD * (0.9 * cav(0.5 - 0.5 * t / sqrt(t * t + o * o)) + 0.02); }        // the side of the upright
  else if (zf < BACK && hole) { // the board where the book stood
    t = max(zf - CREST, 0.0); float xf = x + su * (zf - d0), dw = min(abs(xf - xl), abs(xr - xf));
    c = BOARD * (mix(0.85, slope * smoothstep(-0.03, 0.03, room - zf * slope), kd) * 1.2 * cav(0.5 * (1.0 - t / sqrt(t * t + BH * BH)) * w / sqrt(w * w + 1.6 * t * t)) + 0.02) * (1.0 - 0.4 * exp(-dw / 0.004)); }
  else if (zf < BACK) c = BOARD * mix(0.85, slope, kd) * (0.35 + 0.55 * smoothstep(0.0, 0.006, CREST + 0.001 - zf));                             // the board before the books
  else if (zc < BACK) { t = zc - 0.07; c = BOARD * (0.62 * cav(0.5 - 0.5 * t / sqrt(t * t + a * a)) + 0.09); }                                    // the underside of the board above
  else { t = y + sv * (BACK - d0); c = REAR * (0.36 + 0.10 * smoothstep(BH, room, t)); if (hole) c = REAR * mix(0.36, 0.05 + 0.8 * cav(0.5 * w / sqrt(w * w + 1.5 * (BACK - CREST) * (BACK - CREST))), smoothstep(BH, BH - 0.14, t)); }   // the back of the shelf
  if (hole && w > 0.12) { float wb = uShelf2.z * uShelf2.w, ye = clamp(y, 0.0, room); c = mix(c, STONE * emptyVeins(ye, x, su, sv, d0, wb, room, fx, fy, vec2(uShelf2.x - 1.0 - mod(row, uShelf2.x), bay)) * emptyIn(ye, x, su, sv, d0, wb, room, slope, kd, 0.5 * fx), smoothstep(0.12, 0.5, w)); }       // many places in a row: light inside, like an empty compartment
  float i2 = su > 0.0 ? gi + run.y : gi - run.x;
  if (hole && abs(su) > 1e-5 && i2 > -0.5 && i2 < nb - 0.5) { // the cover of the next book, white leather with a groove along the spine; from in front it is a line finer than a pixel, so it counts with its share
    float s = su > 0.0 ? 1.0 : -1.0, xw = (su > 0.0 ? xr : xl) + jit(h22(vec2(bay * nb + i2, sr)), y + sv * (max(d0, CREST) - d0)), xb = xw - su * (CREST + BD - d0), f = 0.5 * fx, e0 = min(s * x + f, s * xw), ws = clamp((e0 - max(s * x - f, s * xb)) / max(e0 - s * x + f, 1e-6), 0.0, 1.0), zs = clamp(d0 + (xw - x) / su, max(d0, CREST), CREST + BD), yw = y + sv * (zs - d0);
    if (ws > 0.0 && zs <= z + 1e-4 && yw < BH) {
      t = max(zs - CREST - 0.004, 0.0); float o = BH - yw, F = 0.5 * (1.0 - t / sqrt(t * t + w * w)) + 0.10 * (1.0 - o / sqrt(o * o + w * w)), g = zs - CREST - 0.0145, dz = fx / max(abs(su), 0.02), w4 = 6.0e-6 + 0.3 * dz * dz, w5 = 4.5e-6 + 0.3 * dz * dz;
      float e = cav(min(F, 0.5)) * mix(1.0, 0.40 + 0.85 * smoothstep(-0.02, 0.02, room - yw - zs * slope), kd) * 1.05 + 0.02;
      e *= (1.0 - 0.30 * sqrt(6.0e-6 / w4) * exp(-g * g / (2.0 * w4)) + 0.06 * sqrt(4.5e-6 / w5) * exp(-(g - 0.0045) * (g - 0.0045) / (2.0 * w5))) * (1.0 - 0.45 * exp(-max(yw, 0.0) / 0.006));
      if (uQ > 0.5) { vec3 l = texture2DGradEXT(tLeather, vec2(zs, yw) / 0.12 + gi * 0.37, vec2(dz / 0.12, 0.0), vec2(0.0, (fy + abs(sv) * dz) / 0.12)).rgb; e *= 1.0 + 0.42 * (l.z - 0.5) + 0.8 * (l.x - 0.5) + 0.5 * (l.y - 0.5); }
      c = mix(c, LEATHER * e, ws);
    }
  }
  return c;
}
#endif
// P: where the ray meets the plane at depth d0 (local frame), D: ray direction (local), gx/gy: change of P per pixel, cell: (floor, segment) seeds with the side mixed in,
// rel: segment and floor from the player's, side (for the empty places)
vec3 shelfShade(vec3 P, vec3 D, vec3 gx, vec3 gy, vec2 cell, vec3 rel, float d0) {
  float n = uShelf2.x, pitch = uShelf2.y, nb = uShelf2.w, bayL = uShelf2.z * nb, eb = 0.0, q = (bayL - 2.0 * UPR) / nb, hw = 0.4765 * q, room = pitch - 2.0 * BT;
  float u = P.x - uShelf.z, v = P.y - uShelf.y, k = clamp(floor(v / pitch), 0.0, n - 1.0), y = clamp(v - k * pitch, 0.0, pitch) - BT;   // k: which shelf, from below; y: height over its board
  float dd = max(-D.z, 1e-3), su = D.x / dd, sv = D.y / dd;                // how far the ray moves along and up per metre into the shelf
  float fx = abs(gx.x) + abs(gy.x) + 1e-6, fy = abs(gx.y) + abs(gy.y) + 1e-6, fu = fx / q, fv = fy / pitch, xc = u + su * (CREST - d0);
#ifdef FARSHELF
  vec3 Ef = vec3(1.0);      // the far view puts the light on at one single place (lightOnce): every place where it is worked out costs the driver as much as the whole rest of the shelf
#else
  vec3 Ef = giGallery(vec3(0.0, 0.0, 1.0), P); Ef = mix(Ef, vec3(lum(Ef)), 0.9 * clamp(uGS.w, 0.0, 1.0)) * (1.0 + 0.32 * clamp(uGS.w, 0.0, 1.0));
#endif
  float slope = clamp((uStrip.y - P.y) / max(uShelf.x - uStrip.x, 0.1), 0.0, 3.0), kd = 0.52 * clamp(uGS.w, 0.0, 1.0);
#ifndef FARLITE
  if (uEmD.z > 0.5 || emT > 0.5) { // near the last book: does this pixel look at books, or into an empty compartment?
    float per = floor((uShelf.w - uShelf.z) / uShelf2.z + 0.5), n1 = emT > 0.5 ? 0.0 : emT < -0.5 ? per : emBooks(rel, k, n, per), b1 = floor((n1 - 0.5) / nb);
    eb = n1 < 0.5 ? 1.0 : n1 > per - 0.5 ? 0.0 : clamp((u - b1 * bayL - UPR - (n1 - b1 * nb) * q) / fx + 0.5, 0.0, 1.0);
#ifndef FARSHELF
    if (n1 > 0.5 && u < (b1 + 1.0) * bayL) eb = 0.0;       // the compartment with the last book in it: its empty places are in tGap
#endif
    if (eb > 0.999) return shelfEmpty(y, u, su, sv, k, d0, fx, fy, slope, kd) * Ef;
  }
#endif
#ifdef FARSHELF
#ifdef FARLITE
  return shelfFar(Ef, slope, kd, y, xc, su, sv, k, q, fu, fv, d0, cell, rel);
#else
  vec3 fc = shelfFar(Ef, slope, kd, y, xc, su, sv, k, q, fu, fv, d0, cell, rel); return eb > 0.001 ? mix(fc, shelfEmpty(y, u, su, sv, k, d0, fx, fy, slope, kd) * Ef, eb) : fc;
#endif
#else
  float near = (1.0 - smoothstep(0.10, 0.20, fv)) * (1.0 - smoothstep(0.4, 1.2, fx / bayL)); vec3 far = vec3(0.0); if (near < 0.999) { far = shelfFar(Ef, slope, kd, y, xc, su, sv, k, q, fu, fv, d0, cell, rel); if (near < 0.001) return far; }
  float S = abs(su), sg = su < 0.0 ? -1.0 : 1.0, bay = floor(xc / bayL), s = clamp((xc - bay * bayL - UPR) / q, 0.0, nb - 0.001), i0 = floor(s), i1 = i0 + sg, e = (s - i0 - 0.5) * q * sg, R = 1.445 * hw, BC = R - sqrt(R * R - hw * hw), sr = k * 13.0 + cell.x * 1.37 + cell.y * 2.11; vec2 r0 = h22(vec2(bay * nb + i0, sr)), r1 = h22(vec2(bay * nb + i1, sr));   // small differences: how deep it stands, how it leans, its tone
  float yc = y + sv * (CREST - d0), j0 = jit(r0, yc) * sg, j1 = jit(r1, yc) * sg;
  float lift = relief(yc, 0.0, fy).x, o0 = (r0.x - 0.5) * 0.002 - lift, o1 = (r1.x - 0.5) * 0.002 - lift, e0 = e - j0, e1 = e - q - j1, iS = 1.0 / (sqrt(1.0 + S * S) + S);
  float b0 = min(hw - S * (BC + o0), R * iS - S * o0), b1 = -hw - S * (BC + o1);                                      // where this spine ends for the ray, and where the next begins
  float a0 = -hw - S * (BC + o0), gv = max(0.0, q - hw - S * BC - min(hw - S * BC, R * iS));                        // where this spine begins, and how wide a joint looks from here
  float wL = clamp((min(e0 + 0.5 * fx, a0) - max(e0 - 0.5 * fx, a0 - gv)) / fx, 0.0, 1.0), w1 = clamp((e1 - max(b1, b0 - q)) / fx + 0.5, 0.0, 1.0), wR = clamp((e0 - b0) / fx + 0.5, 0.0, 1.0) - w1, w0, ws, wh = 0.0, gi = 0.0, row = 0.0;
  vec2 run = vec2(0.0); bool gaps = gapNear(rel), ends = i1 < -0.5 || i1 > nb - 0.5; wR = max(wR, 0.0); if (ends) { wR += w1; w1 = 0.0; }
  if (gaps) { // places without a book
    row = gapRow(rel, k); vec2 g0 = gapAt(bay * nb + i0, row), g1 = ends ? vec2(0.0) : gapAt(bay * nb + i1, row), g2 = wL > 0.0 && i0 - sg > -0.5 && i0 - sg < nb - 0.5 ? gapAt(bay * nb + i0 - sg, row) : vec2(0.0);
    if (g0.x > 0.5) { w1 = g1.x > 0.5 || ends ? 0.0 : clamp((e1 - b1) / fx + 0.5, 0.0, 1.0); wh = 1.0 - w1; run = g0; gi = i0; wL = wR = 0.0; }
    else { // a gap on the far side of this book, on the near side, or on both
      if (g1.x > 0.5) { wh = w1 + wR; w1 = wR = 0.0; run = g1; gi = i1; }
      if (g2.x > 0.5) { if (wL > wh) { run = g2; gi = i0 - sg; } wh += wL; wL = 0.0; } }
  }
  ws = wL + wR; w0 = max(0.0, 1.0 - w1 - ws - wh); float wf = 1.0 - wh, cS = 0.0; vec3 col = vec3(0.0);
  if (wf > 0.001) {
    vec2 c0 = cyl(min(e0, b0), S, o0, R), c1 = cyl(max(e1, b1), S, o1, R); bool own = w0 >= w1; vec2 cd = own ? c0 : c1, rd = own ? r0 : r1; float zS = (w0 * c0.y + w1 * c1.y + ws * BC) / wf, yS = yc + sv * zS, yd = yc + sv * cd.y;
    cS = shCov(yS, 0.5 * fy, 0.0, BH) * wf;
    if (cS > 0.001) {
      yd = clamp(yd, 0.0, BH); float ax = cd.x / hw, ex = abs(ax), ed = smoothstep(0.70, 1.0, ex), wv = 0.00045 * sin(cd.x * 430.0 + rd.x * 41.0 + yd * 60.0) + 0.00016 * sin(cd.x * 1130.0 + rd.y * 70.0);   // hand work: no band is quite straight
      vec2 rl = relief(yd, wv, fy); float db = bandAt(yd) + wv, nz0 = sqrt(max(1.0 - c0.x * c0.x / (R * R), 0.05)), nz1 = sqrt(max(1.0 - c1.x * c1.x / (R * R), 0.05));
      float gl = -rl.y; gl += 0.55 * smoothstep(0.0020, 0.0, BH - yd) - 0.55 * smoothstep(0.0020, 0.0, yd);              // the ends are rounded over
      vec3 lea = vec3(0.0, 0.0, 0.5); float gk = uQ > 0.5 ? 1.0 - smoothstep(0.0020, 0.0055, fy) : 0.0;
      if (gk > 0.0) { float nz = own ? nz0 : nz1, st = 1.0 / max(1.0 - S * cd.x / (R * nz), 0.25); vec2 a = vec2(gx.x * st, gx.y) / 0.12, b = vec2(gy.x * st, gy.y) / 0.12; lea = texture2DGradEXT(tLeather, vec2(cd.x * sg, yd) / 0.12 + rd * vec2(7.0, 11.0), a, b).rgb; lea.xy = (lea.xy * 2.0 - 1.0) * (0.85 + 0.35 * ed) * gk; lea.z = mix(0.5, lea.z, gk); }
      vec3 n0 = normalize(vec3(c0.x / R * sg + lea.x * nz0, (gl + lea.y) * nz0, nz0)), n1 = normalize(vec3(c1.x / R * sg + lea.x * nz1, (gl + lea.y) * nz1, nz1));
      float up = room - yd, au = up / sqrt(up * up + 0.0049), ad = yd / sqrt(yd * yd + 0.0049), amb = 0.5 * (au + ad) + 0.40 * (1.0 - ad), sun = smoothstep(-0.014, 0.012, up - CREST * slope);
      // the leather is pressed in beside the cords (a thin fold, deeper towards the joints), in the groove between spine and board, and in every crease of the grain
      float f2 = fy * fy, fb = 0.0030 / sqrt(9.0e-6 + 0.3 * f2), w2 = 5.5e-7 + 0.12 * f2, w3 = 7.0e-7 + 0.12 * fx * fx, q1 = abs(db) - 0.0072 - 0.6 * wv, q2 = db + 0.0056 + 0.0010 * slope, q3 = hw * (ex - 1.0) + 0.0040;
      float cr = (1.0 - fb * (0.09 * exp(-q1 * q1 / 7.0e-6) + 0.38 * kd * min(slope, 1.4) * exp(-q2 * q2 / 9.0e-6))) * (1.0 - sqrt(5.5e-7 / w2) * (0.10 + 0.20 * ed) * exp(-q1 * q1 / (2.0 * w2))) * (1.0 - sqrt(7.0e-7 / w3) * 0.17 * exp(-q3 * q3 / (2.0 * w3))) * (1.0 + (0.42 + 0.40 * ed) * (lea.z - 0.5) - 0.05 * ed);
      float x0 = abs(c0.x) / hw, x1 = abs(c1.x) / hw, L0 = spineLight(n0, slope, kd, amb, sun) * (1.0 - 0.16 * smoothstep(0.4, 1.0, x0)) * (1.0 - 0.38 * exp(-max(1.0 - x0, 0.0) * hw / 0.0010)), L1 = spineLight(n1, slope, kd, amb, sun) * (1.0 - 0.16 * smoothstep(0.4, 1.0, x1)) * (1.0 - 0.38 * exp(-max(1.0 - x1, 0.0) * hw / 0.0010));
      float sl = 0.05 + 0.55 * cav(0.5 - 0.5 / sqrt(1.0 + S * S)); L0 *= 1.0 + (r0.x - 0.5) * 0.03; L1 *= 1.0 + (r1.x - 0.5) * 0.03;
      float lt = (w0 * L0 + w1 * L1) * cr, foot = 1.0 - 0.5 * exp(-yd / 0.0022);
      vec3 sp = LEATHER * ((lt + ws * sl) / wf) * foot;
      if (uQ > 0.5) { // a satin sheen: the long strip mirrored in the leather, wide and soft, broken up by the grain
        vec3 N = own ? n0 : n1, V = -normalize(D), Rf = reflect(-V, N); vec2 l = normalize(vec2(slope, 1.0)); float dv = Rf.y * l.y - Rf.z * l.x, f5 = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
        float g = exp(-dv * dv / 0.17) * step(0.0, Rf.y * l.x + Rf.z * l.y) * sun * kd * 0.32; vec3 lg = abs(P.x - uLampP[0].x) < uLampP[0].w ? lampGloss(P, N, V, 0.5, uLampP[0], uLampC[0]) * 0.05 / max(Ef, vec3(0.02)) : vec3(0.0);
        sp += (vec3(g + 0.12 * f5) + lg) * (0.4 + 1.2 * lea.z) * (w0 + w1);
      }
      vec3 rt = rowTone(S); float fa = smoothstep(0.26, 0.5, fu); if (fa > 0.0) { float w = 0.38 * fu; sp = mix(sp, LEATHER * rt.x * (1.0 - rt.y * exp(-19.74 * w * w) * cos(6.2831853 * (e / q - rt.z))) * mix(1.0, cr * foot, 0.6), fa); }
      col = sp * cS;
    }
  }
  if (cS < 0.999) { float y2 = y; if (wh < 0.5 * (1.0 - cS) || yc > BH) { run = vec2(0.0); if (yc > 0.5 * BH) y2 = max(y, BH + 1e-4 - sv * (CREST - d0)); } col += inside(xc - bay * bayL - su * (CREST - d0), y2, su, sv, d0, bay, q, hw, room, gi, run, gaps, row, sr, slope, kd, fx, fy) * (1.0 - cS); }
  col *= Ef; return near > 0.999 ? col : mix(far, col, near);
#endif
}
`;
const LK_SHELF_FS = LK_CENT + `
#define UPSTONE vec3(0.808, 0.805, 0.795)
#define UPAO 0.55
varying vec3 vWp, vWn; varying vec2 vTuv, vCell; CENT varying vec4 vGi; CENT varying float vOcc; uniform vec4 uRealK, uRep, uRepF;
${LK.GLSL}${LK.ENV}${LK.SHELF}
void main() {
  if (uRealK.x * (1.0 - uRealK.z) < 0.999 && uGS.z < 0.5) { float rk = uRealK.x * mix(1.0, clamp((1.09 - abs(vCell.y - uRealK.y)) / 0.4, 0.0, 1.0), uRealK.z); if (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) >= rk) discard; }
  float fe = (uRepF.z - abs(vWp.x - uRep.x)) * uRepF.w; if (fe < 1.0 && uGS.z < 0.5 && fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) >= fe) discard;
  float sg = vWp.z > 0.0 ? -1.0 : 1.0; vec3 P = vec3(vWp.x - vCell.x * uG.x, vWp.y - vCell.y * uG.y, vWp.z * sg); if (sg < 0.0) P.x = uG.x - P.x;
  vec3 D = normalize(vWp - cameraPosition); D.xz *= sg;
  vec3 col = shelfShade(P, D, dFdx(P), dFdy(P), vec2(uSeed.x + vCell.y + (sg < 0.0 ? 4000.0 : 0.0), uSeed.y + vCell.x), vec3(vCell.x, vCell.y + uSeed.z, sg < 0.0 ? 1.0 : 0.0), -P.z - uShelf.x) * lkDim(length(cameraPosition - vWp));
  vec3 up = shelfUp(P.x - uShelf.z, D.x / max(-D.z, 1e-3), -P.z - uShelf.x + 0.010, length(vec2(dFdx(P.x), dFdy(P.x)))); up.x *= clamp((abs(vWp.x - uRep.x) - 0.8 * uRep.y) * 0.7 + 3.1, 0.0, 1.0);      // next to you the real ones do; on the floors over and under you they begin to fade 3 m before 0.8 of the reach
  if (up.x > 0.002) { float z = up.y > 0.5 ? 1.0 : up.z; vec3 n = vec3(-sign(D.x) * sqrt(1.0 - up.y), 0.0, sqrt(up.y)), E = giGallery(n, vec3(P.xy, -uShelf.x - 0.07 + 0.08 * z)); vec3 a = UPSTONE;
    a = lkDusk(a, E); col = mix(col, a * E * mix(UPAO, 1.0, max(up.y, z)) * lkDim(length(cameraPosition - vWp)), up.x); if (uRealK.w > 0.5) col = mix(col, vec3(0.9, 0.1, 0.9) * lum(col), 0.7 * up.x); }
  gl_FragColor = lkOut(col, 0.0);
}`;
let lkShelfMat = null;
function lkShelfMaterial() {
  if (!lkShelfMat) lkShelfMat = new THREE.ShaderMaterial({ uniforms: Object.assign({ uFin2: { value: new THREE.Vector4(0, 0, 0, 6) }, tMarble: { value: lkTexture('marble') } }, LK.U), vertexShader: LK_VS, fragmentShader: LK_SHELF_FS, extensions: { derivatives: true } });
  return lkShelfMat;
}
// low digits of the absolute floor and segment: the same shelf always holds the same-looking books
const lkSeedMod = 9025, lkSeedOf = s => { const v = (s.d[0] || 0) + (s.d.length > 1 ? s.d[1] * 95 : 0); return s.neg ? (lkSeedMod - v % lkSeedMod) % lkSeedMod : v % lkSeedMod; };
function lkSeeds() { const sh0 = typeof fallQ !== 'undefined' ? fallQ.shift || 0 : 0; LK.U.uSeed.value.set(lkSeedOf(st.floor) + sh0, lkSeedOf(st.seg), sh0, lkGaps()); const L = G.layout, sh = SEGT.shelvesOf(TPL), e = eff(sh, TPL); LK.U.uShelf2.value.set(L.shelves, sh.params.pitch || 0.457, e.s[0] / L.perShelf, 80); }

// ---------- books that are out of their places ----------
// interact.js lists them (GAPS: segment and floor from the player's, side, shelf, book). The shelf shader reads them from a small picture: one
// texel for every place on the shelves of the 3 x 3 segments and floors round the player, both sides. 0 = a book stands there, else 1 + how
// many empty places there are next to it on the left (first number) and on the right (second); a hole ends at an upright.
const LKGAP = { key: '', n: 0, t: null, rows: new Set() };
function lkGaps() { // how many books are out near here
  const g = LK.gaps || GAPS, per = G.layout.perShelf, sh = G.layout.shelves, h = sh * 18, last = []; if (EDGE.any) for (let fi = -1; fi <= 1; fi++) for (let si = -1; si <= 1; si++) if (edgeAt(fi, si) === 2) last.push([si, fi]);   // the segment with the very last book: the rest of its compartment (the ones after it are the business of shelfEmpty)
  const key = g.ver + '/' + per + '/' + sh + '/' + last.join('|'); if (key === LKGAP.key) return LKGAP.n; LKGAP.key = key; LKGAP.n = 0;
  if (per > 4096 || per * h > 2e6) return 0; let t = LKGAP.t;
  if (!t || t.image.width !== per || t.image.height !== h) { if (t) t.dispose(); t = LKGAP.t = new THREE.DataTexture(new Uint8Array(per * h * 2), per, h, THREE.LuminanceAlphaFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.unpackAlignment = 1; LK.U.tGap.value = t; LKGAP.rows.clear(); t.needsUpdate = true; }
  const d = t.image.data, R = LKGAP.rows; if (R.size) t.needsUpdate = true; for (const r of R) d.fill(0, r * per * 2, (r + 1) * per * 2); R.clear();
  const at = (si, fi, side, shelf) => { const r = (((si + 1) * 3 + fi + 1) * 2 + side) * sh + shelf; R.add(r); return r * per; };
  for (const [si, fi, side, shelf, vol] of g.list) { if (Math.abs(si) > 1 || Math.abs(fi) > 1 || shelf < 0 || shelf >= sh || vol < 0 || vol >= per) continue; const o = at(si, fi, side, shelf); d[(o + vol) * 2] = 1; LKGAP.n++; }
  for (const [si, fi] of last) for (let side = 0; side < 2; side++) for (let shelf = 0; shelf < sh; shelf++) { const n = edgeBooksOn(2, side, shelf); if (n >= per || n % 80 === 0) continue; const o = at(si, fi, side, shelf); for (let i = n; i < Math.ceil(n / 80) * 80; i++) d[(o + i) * 2] = 1; LKGAP.n++; }
  if (R.size) t.needsUpdate = true;
  for (const r of R) for (let b = 0; b < per; b += 80) { // runs of empty places inside each bay
    const e = Math.min(per, b + 80), o = r * per; for (let i = b, run = 0; i < e; i++) { const k = (o + i) * 2; if (d[k]) d[k] = ++run; else run = 0; } for (let i = e - 1, run = 0; i >= b; i--) { const k = (o + i) * 2; if (d[k]) d[k + 1] = ++run; else run = 0; } }
  return LKGAP.n;
}

// ---------- baked light per vertex ----------
// ART_GI.V[id] = { h: identity, r: refine length, n: vertices, d: rgba }: used only while the object is exactly the one that was baked
const lkVcache = new Map();
function lkBaked(o, src, parts) {
  const V = typeof ART_GI !== 'undefined' && ART_GI.V && ART_GI.V[o.id]; if (!V || V.h !== BAKE.hash(o, src)) return parts;
  const out = []; let n = 0;
  for (const p of parts) { if (p.repeat) { out.push(p.geo); continue; } let g = p.geo.index ? p.geo.toNonIndexed() : p.geo; if (V.r) g = BAKE.refine(g, V.r); n += g.attributes.position.count; out.push(g); }
  if (n !== V.n) return parts;
  let d = lkVcache.get(o.id); if (!d || d.length !== n * 4) { d = b64u8(V.d); lkVcache.set(o.id, d); } let at = 0;
  parts.forEach((p, i) => { if (p.repeat) return; const g = out[i], c = g.attributes.position.count; g.setAttribute('gi', new THREE.BufferAttribute(d.slice(at * 4, (at + c) * 4), 4, true)); if (g.attributes.occ) { const a = g.attributes.occ.array; for (let k = 0; k < a.length; k++) a[k] *= 0.35; } at += c; p.geo = g; });
  return parts;
}

// ---------- finishing: bloom, vignette, fine dither ----------
const POST = { mark: (8 / 255).toFixed(7), glow: (10 / 255).toFixed(7), rt: null, b: [], t: null, w: 0, h: 0, ms: 0, scn: null, cam: null, quad: null };
const POST_VS = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const POST_RAY = 'uniform mat3 uARot; uniform vec2 uATan; varying vec2 vUv; varying vec3 vRay; void main() { vUv = position.xy * 0.5 + 0.5; vRay = uARot * vec3(position.xy * uATan, -1.0); gl_Position = vec4(position.xy, 0.0, 1.0); }';
function postMat(fs, u, ext) { return new THREE.ShaderMaterial({ uniforms: u, vertexShader: ext ? POST_RAY : POST_VS, fragmentShader: 'varying vec2 vUv;\n' + (ext ? farSource(fs, {}) : fs), depthTest: false, depthWrite: false, extensions: ext || {} }); }
function postInit() {
  POST.scn = new THREE.Scene(); POST.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  POST.quad = new THREE.Mesh(g, null); POST.quad.frustumCulled = false; POST.scn.add(POST.quad); const V2 = () => new THREE.Vector2(), V3 = () => new THREE.Vector3();
  // first step down (4x): keep what the materials marked as light (alpha), plus a little of anything nearly white. At night (dy below 1), when only lamps glow, every pixel is read by itself, one
  // read for each, and gives as much light as is lamp in it. A far lamp is a dot of a few pixels: from colours and marks averaged beforehand, as by day (four reads for sixteen pixels), it got up
  // to sixteen times the glow when it stood just between them as when it stood across them, and its halo blinked with every hair the view moved
  POST.down0 = postMat(`uniform sampler2D t; uniform vec2 px; uniform float dy;
    vec3 f(vec2 o) { vec4 c = texture2D(t, vUv + o * px); vec3 l = c.rgb * c.rgb; float w = max(0.0, dot(l, vec3(0.3, 0.5, 0.2)) - 0.93), a = 1.0 - c.a; if (dy < 0.999) a = max(0.0, a - ${POST.glow}) / (1.0 - ${POST.glow}); return l * max(0.0, a - ${POST.mark}) * 1.55 + l * w * 0.5; }
    vec3 one(vec2 o) { vec4 c = texture2D(t, vUv + o * px); vec3 l = c.rgb * c.rgb; float g = max(0.0, 1.0 - c.a - ${POST.glow}) / (1.0 - ${POST.glow}); return l * (g * 1.26 / max(max(l.r, max(l.g, l.b)), max(g, 0.02)) + max(0.0, dot(l, vec3(0.3, 0.5, 0.2)) - 0.93) * 0.5); }
    void main() {
      vec3 s = vec3(0.0), n = s; if (dy > 0.0) s = 0.25 * (f(vec2(-1.0, -1.0)) + f(vec2(1.0, -1.0)) + f(vec2(-1.0, 1.0)) + f(vec2(1.0, 1.0)));
      if (dy < 0.999) { for (int i = 0; i < 16; i++) { float k = float(i), y = floor(k * 0.25); n += one(vec2(k - 4.0 * y, y) - 1.5); } s = mix(n * 0.0625, s, dy); }
      gl_FragColor = vec4(sqrt(s * 0.5), 1.0);
    }`, { t: { value: null }, px: { value: V2() }, dy: { value: 1 } });
  POST.down = postMat('uniform sampler2D t; uniform vec2 px; vec3 f(vec2 o) { vec3 c = texture2D(t, vUv + o * px).rgb; return c * c; } void main() { gl_FragColor = vec4(sqrt(0.5 * f(vec2(0.0)) + 0.125 * (f(vec2(-1.0, -1.0)) + f(vec2(1.0, -1.0)) + f(vec2(-1.0, 1.0)) + f(vec2(1.0, 1.0)))), 1.0); }', { t: { value: null }, px: { value: V2() } });
  // step up: soften and add the wider glow
  POST.up = postMat('uniform sampler2D t, t2; uniform vec2 px; uniform float k; vec3 f(vec2 o) { vec3 c = texture2D(t, vUv + o * px).rgb; return c * c; } void main() { vec3 a = 0.25 * f(vec2(0.0)) + 0.125 * (f(vec2(1.0, 0.0)) + f(vec2(-1.0, 0.0)) + f(vec2(0.0, 1.0)) + f(vec2(0.0, -1.0))) + 0.0625 * (f(vec2(1.0, 1.0)) + f(vec2(-1.0, 1.0)) + f(vec2(1.0, -1.0)) + f(vec2(-1.0, -1.0))); vec3 b = texture2D(t2, vUv).rgb; gl_FragColor = vec4(sqrt(mix(b * b, a, k)), 1.0); }', { t: { value: null }, t2: { value: null }, px: { value: V2() }, k: { value: 0.55 } });
  // The last pass: glow, vignette, a fine dither, and the picture brought to the size of the screen. What the far view took from its table (a mark in the alpha channel, POST.mark:
  // lines too fine for this picture's pixels) is drawn here again with the pixels of the screen: a few reads of the table, and only there. So the lines run on
  // as far towards the vanishing point as the screen can show them, also where the picture itself is small
  const last = grow => postMat(LK.GLSL + LINES + FAR_LINES + `uniform sampler2D t, tb; uniform vec2 px; uniform float kb, asp, vg; uniform vec3 uAX, uAY, uLX, uLY; uniform float uLn; varying vec3 vRay;
    float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    void main() {
      vec4 q0 = texture2D(t, vUv); ` + grow + `
      float x = (1.0 - q0.a) / ${POST.mark}, m = x > 1.0 ? max(0.0, 5.0 - 4.0 * x) : x;
      if (uLn > 0.5 && m > 0.06 && uGS.w < 0.999) { float y = (1.0 - texture2D(t, (floor(vUv / px) + 0.5) * px).a) / ${POST.mark}; if (y < 0.05 || y > 1.2) m = 0.0; }      // at the rim of a lamp the glow falls to nothing within a pixel, and somewhere on the way it is as large as the mark: single grey dots stood there, now here, now there. So the pixel itself is asked
      if (uLn > 0.5 && m > 0.06 && (abs(uAEye.z) < uG.z || sign(uAEye.z) * vRay.z < 1.5 * (abs(uLX.z) + abs(uLY.z)))) { // across the chasm, not into our own gallery, where a trace of glow could look like the mark
        vec3 hi = lkSrgb(farAgain(vRay, uAX, uAY)), e = abs(hi - c); if (m > 0.94 && max(e.r, max(e.g, e.b)) < 0.3) c = hi; else c += m * (hi - lkSrgb(farAgain(vRay, uLX, uLY))); }
      vec3 l = c * c, b = texture2D(tb, vUv).rgb; b = b * b * 2.0 * kb; l = 1.0 - (1.0 - l) * (1.0 - min(b, 0.98));
      vec2 q = (vUv - 0.5) * vec2(min(1.0, asp * 1.35), 1.0); float v = 1.0 - vg * smoothstep(0.12, 0.92, dot(q, q) * 2.6); c = sqrt(l * v);
      gl_FragColor = vec4(c + (ign(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
    }`, Object.assign({}, LK.U, { t: { value: null }, tb: { value: null }, px: { value: V2() }, uLn: { value: 0 }, uAX: { value: V3() }, uAY: { value: V3() }, uLX: { value: V3() }, uLY: { value: V3() }, kb: { value: 1 }, asp: { value: 1 }, vg: { value: 0.62 }, tFac: { value: LKX.white }, uARot: { value: new THREE.Matrix3() }, uATan: { value: V2() }, uAEye: { value: new THREE.Vector3() } }), { shaderTextureLOD: true });
  // enlarged: Catmull-Rom in 5 reads, a little extra bite where there is detail, and never beyond the darkest and lightest of the four pixels around, so no halos
  POST.fine = last(`vec2 p = vUv / px - 0.5, i = floor(p), f = p - i, c0 = (i + 0.5) * px; const float A = 0.75;
      vec2 f2 = f * f, f3 = f2 * f, w0 = -A * f3 + 2.0 * A * f2 - A * f, w1 = (2.0 - A) * f3 + (A - 3.0) * f2 + 1.0, w2 = (A - 2.0) * f3 + (3.0 - 2.0 * A) * f2 + A * f, w3 = A * f3 - A * f2, w12 = w1 + w2;
      vec2 u0 = c0 - px, u12 = c0 + px * w2 / w12, u3 = c0 + 2.0 * px; vec4 k = vec4(w12.x * w0.y, w0.x * w12.y, w3.x * w12.y, w12.x * w3.y); float km = w12.x * w12.y;
      vec3 m0 = texture2D(t, u12).rgb, c = (texture2D(t, vec2(u12.x, u0.y)).rgb * k.x + texture2D(t, vec2(u0.x, u12.y)).rgb * k.y + texture2D(t, vec2(u3.x, u12.y)).rgb * k.z + texture2D(t, vec2(u12.x, u3.y)).rgb * k.w + m0 * km) / (k.x + k.y + k.z + k.w + km);
      vec3 a0 = texture2D(t, c0).rgb, a1 = texture2D(t, c0 + vec2(px.x, 0.0)).rgb, a2 = texture2D(t, c0 + vec2(0.0, px.y)).rgb, a3 = texture2D(t, c0 + px).rgb, lo = min(min(a0, a1), min(a2, a3)), hi0 = max(max(a0, a1), max(a2, a3));
      c = clamp(c, lo, hi0);`);
  POST.out = last('vec3 c = q0.rgb;');
  POST.copy = postMat('uniform sampler2D t; void main() { gl_FragColor = vec4(texture2D(t, vUv).rgb, 1.0); }', { t: { value: null } });
  POST.put = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { t: { value: null }, d: { value: null } }, depthTest: true, depthFunc: THREE.AlwaysDepth, depthWrite: true, vertexShader: 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'precision highp float; precision highp sampler2D; uniform sampler2D t, d; out vec4 o; void main() { ivec2 p = ivec2(gl_FragCoord.xy); o = texelFetch(t, p, 0); gl_FragDepth = texelFetch(d, p, 0).r; }' });
}
POST.made = POST.count = 0; const postFree = o => { if (o) { o.rt.dispose(); o.b.forEach(r => r.dispose()); o.t.forEach(r => r.dispose()); } };
POST.other = null;   // the set of the other size: a large screen goes back and forth between two (stillFine)
function postSize(w, h, ms) {
  if (POST.w === w && POST.h === h && POST.ms === ms && POST.rt) return true;
  if (LK.big()) { const o = POST.other, now = POST.rt && { w: POST.w, h: POST.h, ms: POST.ms, rt: POST.rt, b: POST.b, t: POST.t, id: POST.made }; if (o && o.w === w && o.h === h && o.ms === ms) { Object.assign(POST, { w, h, ms, rt: o.rt, b: o.b, t: o.t, made: o.id, other: now }); return true; } postFree(o); POST.other = now; POST.rt = null; POST.b = []; POST.t = null; } else { postFree(POST.other); POST.other = null; } POST.w = w; POST.h = h; POST.ms = ms; POST.made = ++POST.count;
  if (POST.rt) POST.rt.dispose(); POST.b.forEach(r => r.dispose()); if (POST.t) POST.t.forEach(r => r.dispose());
  const o = { format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, stencilBuffer: false };
  const od = Object.assign({}, o, { stencilBuffer: true });   // with a stencil the depth buffer has 24 bits; without, three r128 makes it 16 bits and trims a few mm proud flicker beyond 3 m
  // asking the driver whether a target is whole waits for everything it still has to draw: only for the first one, for one much larger than any that worked, and for very large ones
  const px = w * h * (1 + (ms || 0)), ask = !POST.okPx || px > 6 * POST.okPx || px > 1.2e7 && px > POST.okPx, gl = renderer.getContext(), whole = rt => { if (!ask) { renderer.setRenderTarget(rt); return true; } while (gl.getError()) if (gl.isContextLost()) return true; renderer.setRenderTarget(rt); const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER), e = gl.getError(); return gl.isContextLost() || (s === gl.FRAMEBUFFER_COMPLETE && !e); };
  if (ms > 0 && renderer.capabilities.isWebGL2) { ms = Math.min(ms, gl.getParameter(gl.MAX_SAMPLES) || 0); POST.rt = new THREE.WebGLMultisampleRenderTarget(w, h, od); POST.rt.samples = ms; if (!whole(POST.rt)) { safeLog('no edge smoothing (' + w + ' x ' + h + ', ' + ms + ' samples)'); POST.rt.dispose(); POST.rt = new THREE.WebGLRenderTarget(w, h, od); } } else POST.rt = new THREE.WebGLRenderTarget(w, h, od);
  if (!whole(POST.rt)) { goSafe('no picture memory for ' + w + ' x ' + h); return false; }
  if (POST.rt.isWebGLMultisampleRenderTarget) POST.rt.depthBuffer = POST.rt.stencilBuffer = false;   // made with a depth buffer, but only the colours have to be taken out of it after each picture
  POST.okPx = Math.max(POST.okPx || 0, px); POST.rt.texture.generateMipmaps = false; const f = Object.assign({ depthBuffer: false }, o), mk = d => { const r = new THREE.WebGLRenderTarget(Math.max(2, Math.round(w / d)), Math.max(2, Math.round(h / d)), f); r.texture.generateMipmaps = false; return r; };
  POST.b = [4, 8, 16, 32].map(mk); POST.t = [4, 8, 16].map(mk); return true;
}
function postPass(mat, src, dst, src2) { const u = mat.uniforms; u.t.value = src.texture; if (u.px) u.px.value.set(1 / src.width, 1 / src.height); if (src2) u.t2.value = src2.texture; POST.quad.material = mat; renderer.setRenderTarget(dst); renderer.render(POST.scn, POST.cam); }
// where a finished picture goes: to the screen, or, while something else is on it (the lobby) and the library is made ready behind it, into a small picture nobody sees
const lkOut = () => typeof LOB !== 'undefined' && (LOB.on || LOB.opening || veiled() && !LK.toCanvas) ? LK.out0 || (LK.out0 = new THREE.WebGLRenderTarget(64, 64)) : null;
const lkSizeV = typeof THREE !== 'undefined' ? new THREE.Vector2() : null;
function lkRender(scn, cam) {
  const Q = LK.q; LK.U.uQ.value = Q.uq; if (SAFE.on) { renderer.setClearColor(0x15171d, 1); renderer.setRenderTarget(lkOut()); renderer.render(scn, cam); LK.stats = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, kind: 'full' }; return; } LK.sizeOf(T.pr, lkSizeV); renderer.setClearColor(0x000000, 1); const grown = renderer.domElement.width > lkSizeV.x + 1, fine = grown && LK.big();      // enlarged with crisp edges on a large screen; for a phone nine reads for every pixel of the screen are too much
  if (!POST.scn) postInit(); if (postSize(lkSizeV.x, lkSizeV.y, Q.ms) === false) { lkRender(scn, cam); return; }
  stillFine(scn, cam); if (POST.w !== lkSizeV.x || POST.h !== lkSizeV.y) if (postSize(lkSizeV.x, lkSizeV.y, Q.ms) === false) { lkRender(scn, cam); return; }
  const kind = stillDraw(scn, cam); if (kind === 'skip') { LK.stats = Object.assign({}, LK.stats, { kind, calls: 0, tris: 0 }); return; }
  const calls = STILL.calls, tris = STILL.tris, B = POST.b, S = POST.t, ac = renderer.autoClear; renderer.autoClear = false;
  const om = fine ? POST.fine : POST.out, u = om.uniforms, P = cam.projectionMatrix.elements, dst = lkOut(), cv = dst || renderer.domElement; u.asp.value = lkSizeV.x / lkSizeV.y; u.tFac.value = FAR.t1 ? FAR.t1.texture : LKX.white; const m = u.uARot.value.setFromMatrix4(cam.matrixWorld); u.uAEye.value.setFromMatrixPosition(cam.matrixWorld); u.uATan.value.set(1 / P[0], 1 / P[5]); u.uLn.value = grown && Q.lines && FAR.t1 ? 1 : 0;
  for (const [x, y, w, h] of [[u.uAX, u.uAY, cv.width, cv.height], [u.uLX, u.uLY, lkSizeV.x, lkSizeV.y]]) { x.value.set(2 / (P[0] * w), 0, 0).applyMatrix3(m); y.value.set(0, 2 / (P[5] * h), 0).applyMatrix3(m); }      // how the ray changes from one pixel to the next, on the screen and in the picture
  if (!Q.post && !grown) { postPass(POST.copy, POST.rt, dst); renderer.autoClear = ac; LK.stats = { calls, tris, kind }; return; }
  if (!Q.post) { u.tb.value = LKX.black; u.kb.value = 0; u.vg.value = 0; postPass(om, POST.rt, dst); renderer.autoClear = ac; LK.stats = { calls, tris, kind }; return; }
  POST.down0.uniforms.dy.value = LK.U.uGS.value.w; postPass(POST.down0, POST.rt, B[0]); postPass(POST.down, B[0], B[1]); postPass(POST.down, B[1], B[2]); postPass(POST.down, B[2], B[3]);
  postPass(POST.up, B[3], S[2], B[2]); postPass(POST.up, S[2], S[1], B[1]); postPass(POST.up, S[1], S[0], B[0]);
  u.tb.value = S[0].texture; u.kb.value = LK.bloom; u.vg.value = LK.vig; postPass(om, POST.rt, dst);
  renderer.autoClear = ac; LK.stats = { calls, tris, kind };
}
// ---------- do not draw again what has not changed ----------
// While the camera, the light and the building stay as they are, the building (its triangles and the endless view: nearly all of the work) is drawn
// once and kept with its depth. Every later picture is that one, plus what can move: people, railings in front of them, clocks, dust, things in the hand.
// Nothing at all moving in sight: no drawing. The first picture after a stop is made exactly like one in motion, so stopping never shows.
const STILL = LK.still = { on: true, key: new Float64Array(0), n: 0, kept: false, rt: null, calls: 0, tris: 0, dyn: '' };
const stillOwn = new Set(['uPT', 'uPAll', 'uPRef', 'uPFade', 'uTab', 'uRes', 'uRot', 'uTan', 'uOn']);   // these belong to the people, or follow from the camera
function stillKey(scn, cam) { // true: all numbers behind the building's picture are those of the picture before
  let k = STILL.key, n = 0, same = true; const put = v => { if (n >= k.length) { const q = new Float64Array(n * 2 + 64); q.set(k); k = STILL.key = q; same = false; } if (k[n] !== v) { k[n] = v; same = false; } n++; };
  const val = v => { if (v == null) put(-1); else if (typeof v === 'number') put(v); else if (typeof v === 'boolean') put(v ? 1 : 0); else if (v.isTexture) { put(v.id); put(v.version); } else if (v.elements) v.elements.forEach(put); else if (Array.isArray(v)) v.forEach(val); else if (v.x != null) { put(v.x); put(v.y); if (v.z != null) put(v.z); if (v.w != null) put(v.w); } };
  cam.updateMatrixWorld(); cam.matrixWorld.elements.forEach(put); cam.projectionMatrix.elements.forEach(put); if (!same) return false;   // in motion the rest need not be looked at
  put(lkSizeV.x); put(lkSizeV.y); put(POST.made); put(Math.min(LK.q.ns || 1, FAR.rays || 99)); put(LK.q.uq); put(LK.matVer); put(FAR.shots); put(FAR.mesh ? FAR.mesh.material.id : 0); put(MATC.size); put(lib.id);
  const U = FAR.U || LK.U; for (const q in U) if (!stillOwn.has(q)) val(U[q].value);
  for (const m of lib.children) { put(m.visible ? m.count : 0); if (m.isInstancedMesh) put(m.instanceMatrix.version); }
  if (FAR.occ) put(FAR.occ.instanceMatrix.version); put(FAR.mesh && FAR.mesh.visible ? 1 : 0); if (n !== STILL.n) { STILL.n = n; same = false; } return same;
}
const stillPart = m => !(m.isMesh && (m.material.transparent || (m.material.map && (m.material.map === (TX.clock && TX.clock.t) || m.material.map === (TX.daysign && TX.daysign.t)))));   // part of the kept picture? Not glass, not the clocks
function stillMoves(scn) { // everything else in the scene as a short text: which things are shown, where, how many, how bright. People and dust move by themselves: with them it never repeats
  let k = '', go = false; const look = m => { if (!m.visible || go) return; if (m.isMesh || m.isPoints || m.isLine || m.isSprite) {
      if (m.isInstancedMesh && !m.count) return; if (m === DUST.m || m.isSkinnedMesh) { go = true; return; } const e = m.matrixWorld.elements, p = m.geometry && m.geometry.attributes.position; k += m.id + ',' + (m.count || 0) + ',' + (m.instanceMatrix ? m.instanceMatrix.version : 0) + ',' + (p ? p.version || 0 : 0) + ',' + (m.material.opacity || 0) + ',' + (e[0] + e[5] * 3 + e[6] * 5 + e[12] * 7 + e[13] * 11 + e[14] * 13) + ';'; }
    for (const c of m.children) look(c); };
  for (const m of scn.children) { if (m === lib || m === FAR.mesh || m === FAR.occ || (NPC.parts && m.material === NPC.parts[0].material)) continue; if (m === NPC.group) { if (m.visible) for (const q of m.children) if (q.visible && q.count !== 0) go = true; } else look(m); if (go) break; }
  for (const q of ['clock', 'daysign']) if (TX[q]) k += TX[q].t.version + '|'; return go ? 'go' + (STILL.tick = (STILL.tick || 0) + 1) : k;
}
STILL.size = () => POST.w;
const stillSee = (l, on) => { for (const m of l) m.visible = on; };
function stillInfo() { STILL.calls += renderer.info.render.calls; STILL.tris += renderer.info.render.triangles; }
// A large screen in motion draws within its budget. Once it has stood still for a few pictures, the kept picture is made again at full sharpness (one slower picture, while nothing moves)
function stillFine(scn, cam) {
  STILL.same = scn === scene && lib ? stillKey(scn, cam) : false; const size = pr => { T.pr = pr; LK.sizeOf(pr, lkSizeV); };
  if (STILL.hi && (!STILL.same || !STILL.on || !LK.big())) { STILL.hi = false; STILL.kept = false; size(LK.prFor(LK.q.pr)); stillKey(scn, cam); STILL.same = false; STILL.since = 0; return; }
  if (!STILL.same) { STILL.since = 0; return; } if (STILL.hi || !STILL.kept || !LK.big() || !STILL.on || SAFE.on || window.__forcePR || SPEED.run || ++STILL.since < 10) return;
  const full = LK.capped(Math.min(LK.dpr(), LK.q.pr)); if (full < T.pr * 1.05) return; STILL.hi = true; size(full); STILL.kept = false; STILL.dyn = ''; if (postSize(lkSizeV.x, lkSizeV.y, LK.q.ms) !== false) stillKey(scn, cam); STILL.same = true;
}
function stillDraw(scn, cam) {
  STILL.calls = STILL.tris = 0; const mirror = typeof mirrorR !== 'undefined' && mirrorR && mirrorR.visible, same = STILL.same, ok = STILL.on && same && !mirror && renderer.capabilities.isWebGL2;
  if (!ok) { STILL.kept = false; STILL.dyn = ''; cullIn(mirror || scn !== scene ? null : cam); renderer.setRenderTarget(POST.rt); renderer.render(scn, cam); cullOut(); stillInfo(); postDone(); return 'full'; }
  const dyn = stillMoves(scn); if (STILL.kept && dyn === STILL.dyn) return 'skip'; STILL.dyn = dyn;
  const others = scn.children.filter(m => m.visible && m !== lib && m !== FAR.mesh && m !== FAR.occ), soft = lib.children.filter(m => m.visible && !stillPart(m)), hard = lib.children.filter(m => m.visible && stillPart(m)), back = [FAR.mesh, FAR.occ].filter(m => m && m.visible); let kind = 'kept';
  cullIn(cam); const ac = renderer.autoClear;
  if (!STILL.kept) {
    kind = 'keep'; stillSee(others, false); stillSee(soft, false); renderer.setRenderTarget(POST.rt); renderer.render(scn, cam); stillInfo(); stillSee(others, true); stillSee(soft, true); STILL.kept = stillStore(); if (!STILL.kept) { STILL.on = false; renderer.render(scn, cam); cullOut(); postDone(); return 'full'; }
  }
  renderer.autoClear = false; renderer.setRenderTarget(POST.rt); renderer.clear(true, true, true); const u = POST.put.uniforms; u.t.value = STILL.rt.texture; u.d.value = STILL.rt.depthTexture; POST.quad.material = POST.put; renderer.render(POST.scn, POST.cam);
  stillSee(hard, false); stillSee(back, false); renderer.render(scn, cam); stillInfo(); stillSee(hard, true); stillSee(back, true); renderer.autoClear = ac; cullOut(); postDone(); return kind;
}
function stillStore() { // keep the picture that has just been drawn: colour and depth
  const w = POST.rt.width, h = POST.rt.height, gl = renderer.getContext(); if (!STILL.rt || STILL.rt.width !== w || STILL.rt.height !== h) {
    if (STILL.rt) { STILL.rt.depthTexture.dispose(); STILL.rt.dispose(); } const d = new THREE.DepthTexture(w, h, THREE.UnsignedInt248Type); d.format = THREE.DepthStencilFormat; STILL.rt = new THREE.WebGLRenderTarget(w, h, { format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, stencilBuffer: true, depthTexture: d }); STILL.rt.texture.generateMipmaps = false; }
  renderer.setRenderTarget(STILL.rt); if (!STILL.whole) { if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return false; STILL.whole = true; } const p = renderer.properties, a = p.get(POST.rt), b = p.get(STILL.rt);
  const S = renderer.state; S.bindFramebuffer(gl.READ_FRAMEBUFFER, a.__webglMultisampledFramebuffer || a.__webglFramebuffer); S.bindFramebuffer(gl.DRAW_FRAMEBUFFER, b.__webglFramebuffer); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
  S.bindFramebuffer(gl.READ_FRAMEBUFFER, null); renderer.setRenderTarget(POST.rt); return true;
}
// the smoothed picture has been taken out: tell the chip not to write the raw samples and the depth to memory (on a phone's or tablet's tile renderer that is a large part of the traffic)
function postDone() { const f = renderer.properties.get(POST.rt).__webglMultisampledFramebuffer; if (!f) return; const gl = renderer.getContext(), S = renderer.state; S.bindFramebuffer(gl.READ_FRAMEBUFFER, f); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_STENCIL_ATTACHMENT]); S.bindFramebuffer(gl.READ_FRAMEBUFFER, null); }
LK.bloom = 1.0; LK.vig = 0.62;

// ---------- quality ----------
// pr: pixels per CSS pixel (capped by the phone's own), uq: shader detail 0..2, post: finishing pass, ms: edge smoothing samples, rep: reach of real balusters in metres
const LKQ = { Low: { pr: 1, uq: 0, post: false, ms: 4, rep: 9 }, Medium: { pr: 1.25, uq: 1, post: true, ms: 4, rep: 13 }, High: { pr: 1.75, uq: 2, post: true, ms: 4, rep: 17, ns: 2 }, Ultra: { pr: 2.6, uq: 2, post: true, ms: 4, rep: 24, ns: 4 } };
// lines: on a phone the canvas has the pixels of the screen, and the finest far lines are drawn with those (POST). For the vanishing point that does more than a finer picture, so Auto takes
// it first; but it costs about as much as the next finer picture, so the three lightest steps go without, and so do the ones chosen by hand (they would cost up to a quarter more)
const LKA = [{ pr: 0.7, uq: 0, post: false, ms: 4, rep: 9 }, { pr: 0.85, uq: 0, post: true, ms: 2, rep: 9 }, { pr: 1, uq: 1, post: true, ms: 2, rep: 11 }, { pr: 1, uq: 1, post: true, ms: 2, rep: 11 }, { pr: 1.2, uq: 1, post: true, ms: 4, rep: 13 }, { pr: 1.4, uq: 2, post: true, ms: 4, rep: 15 }, { pr: 1.6, uq: 2, post: true, ms: 4, rep: 17 }, { pr: 1.85, uq: 2, post: true, ms: 4, rep: 17, ns: 2 }, { pr: 2.2, uq: 2, post: true, ms: 4, rep: 20, ns: 2 }];
LKA.forEach((q, i) => { q.lines = i > 2; });
LK.qualityNames = ['Auto', 'Low', 'Medium', 'High', 'Ultra', 'Safe']; LK.quality = 'Auto'; LK.auto = { i: Math.max(0, Math.min(LKA.length - 1, LS.get('autoLevel3', 0))), cap: LKA.length - 1, n: 0, sum: 0, good: 0, capT: 0, kept: 0, wait: 1.5, last: 0 }; LK.q = LKA[LK.auto.i];
// The levels were made for a phone (360 x 644 = 0.23 million CSS pixels). A tablet has five times as many and got five times the work at every level.
// So a screen larger than LK.AREA gets fewer pixels per CSS pixel: on a tablet each level draws 2.2 times the phone's pixels, not 5.3 times
LK.AREA = 0.51e6; LK.full = LS.get('fullSharp', false);   // full: the switch Full sharpness, no budget
LK.big = () => !LK.full && LK.vw() * LK.vh() > LK.AREA;
LK.MAXPX = 5e6;   // no picture larger than this on any screen, whatever is chosen
// the screen's own pixels under the canvas: as the browser counts them (it rounds the edges of a box to whole pixels, so 412 x 2.625 can be 1081 or 1082), else worked out
LK.dev = null; LK.dpr = () => window.devicePixelRatio || 1; LK.devSize = () => LK.dev || { w: Math.round(LK.vw() * LK.dpr()), h: Math.round(LK.vh() * LK.dpr()) };
if (typeof ResizeObserver === 'function') try { new ResizeObserver(l => { const b = l[l.length - 1].devicePixelContentBoxSize, r = b && b[0], k = LK.dpr(), d = r && Math.abs(r.inlineSize - window.innerWidth * k) < 2 && Math.abs(r.blockSize - window.innerHeight * k) < 2 ? { w: r.inlineSize, h: r.blockSize } : null, o = LK.dev; if (d && o && o.w === d.w && o.h === d.h) return; LK.dev = d; LK.fit = true; }).observe(document.getElementById('gl'), { box: 'device-pixel-content-box' }); } catch (e) { }      // a browser that cannot say (or says something else than the page's own numbers): worked out
// how many pixels a picture with pr pixels per CSS pixel has. One as fine as the screen has exactly its pixels
LK.sizeOf = (pr, v) => { const d = pr >= LK.dpr() - 1e-4 ? LK.devSize() : null; return d ? v.set(d.w, d.h) : v.set(Math.max(2, Math.floor(LK.vw() * pr)), Math.max(2, Math.floor(LK.vh() * pr))); };
LK.capped = pr => Math.min(pr, Math.sqrt(LK.MAXPX / Math.max(1, LK.vw() * LK.vh())));
LK.prFor = pr => { const d = LK.dpr(), p = Math.min(d, pr * (LK.big() ? Math.sqrt(LK.AREA / (LK.vw() * LK.vh())) : 1)); return LK.capped(p > 0.94 * d ? d : p); };      // nearly as fine as the screen (2.6 of 2.625): exactly as fine, or sharp and soft stripes run through every pattern
// The canvas. On a phone from the fourth step of Auto on: the pixels of the screen, whatever the picture has. The last pass brings the picture to them (POST), instead of the browser, which
// stretches it by any fraction, and draws the finest lines there itself. On a large screen at most 2.4 times as fine as the picture
LK.outFor = pr => SAFE.on || !LK.warmed || LK.outPlain ? pr : LK.big() ? LK.capped(Math.min(LK.dpr(), pr * 2.4)) : LK.q.lines && FAR.level ? LK.capped(LK.dpr()) : pr;      // the simple far view has no table to draw them from
LK.setFull = on => { LK.full = !!on; LS.set('fullSharp', LK.full); lkApplyQ(LK.q); };
function lkApplyQ(q) { LK.q = q; if (LK.still) LK.still.hi = false; LK.repR = q.rep; T.pr = window.__forcePR || LK.prFor(q.pr); if (typeof REP !== 'undefined') REP.key = ''; if (scene3 && scene) resize(); }
LK.setQuality = (name, quiet) => { lkQuality(name, quiet); if (typeof shadeApply === 'function') shadeApply(); };
const lkQuality = (name, quiet) => {
  const k = LK.qualityNames.find(n => n.toLowerCase() === String(name).toLowerCase()) || 'Auto'; LK.quality = k; if (!quiet) { LS.set('quality', k); qualityPicked(k); } if (k === 'Safe') { lkApplyQ(LKQ.Medium); goSafe('asked for', true); return; } if (!quiet) leaveSafe();
  if (k === 'Auto') { Object.assign(LK.auto, { n: 0, sum: 0, good: 0, kept: 0, wait: 0.5 }); lkApplyQ(LKA[LK.auto.i]); } else lkApplyQ(LKQ[k]);
};
// Auto: watches how long frames really take. Too slow: down at once (first the resolution, on the lowest steps also features), far too slow:
// several steps, without waiting for the full second. Smooth for two seconds: one step up, unless that step has failed before. The level it
// settles on is remembered for the next visit.
function lkAutoTick() {
  const A = LK.auto, now = performance.now(), dt = (now - (A.last || now)) / 1000; A.last = now;
  if (LK.quality !== 'Auto' || SAFE.on || document.hidden || dt > 1.2 || dt <= 0 || ed.on || sheetOpen() || START.hold3D || LATER.list.length) { A.n = A.sum = 0; return; }   // (hold3D: the last picture stands while shaders are made, nothing is drawn) with a panel open the view draws less often, so frame times say nothing about the phone
  if (LK.stats && LK.stats.kind && LK.stats.kind !== 'full') return;       // a kept picture costs next to nothing: only pictures in motion say how fast the phone is
  if (A.wait > 0) { A.wait -= dt; return; }                                // the first frames after a change do not count
  if (A.n === 0) A.m1 = A.m2 = 0; A.n++; A.sum += dt; A.capT -= dt; if (dt > A.m1) { A.m2 = A.m1; A.m1 = dt; } else if (dt > A.m2) A.m2 = dt;
  const ms = A.n > 5 ? (A.sum - A.m1 - A.m2) / (A.n - 2) * 1000 : A.sum / A.n * 1000; if (A.sum < (ms > 45 ? 0.7 : 1.0) || A.n < 6) return; A.n = A.sum = 0; A.ms = ms;   // without the two slowest frames: a hitch (a teleport, the map) is not a slow phone
  const go = i => { A.i = i; A.good = 0; A.kept = 0; A.wait = 0.35; lkApplyQ(LKA[i]); };
  if (ms > 28 && SHADE.slower()) { A.good = 0; A.wait = 0.35; return; }      // the soft shadows and the light through paper go first
  if (ms > 28 && A.i > 0) { if (A.up) { A.cap = A.i - 1; A.capT = 120; A.fail = true; } A.up = false; go(Math.max(0, A.i - (ms > 90 ? 3 : ms > 48 ? 2 : 1))); }
  else if (ms < 19.5 && ++A.good >= (A.fail ? 4 : 2)) { if (SHADE.faster()) { A.good = 0; A.wait = 0.35; return; } if (A.capT <= 0) A.cap = LKA.length - 1; if (A.i < Math.min(A.cap, LK.farCap == null ? 99 : LK.farCap) && LK.prFor(LKA[A.i].pr) < (window.devicePixelRatio || 1)) { A.up = true; go(A.i + 1); } else { A.good = 0; A.up = false; } }
  else if (ms >= 19.5) A.good = 0;
  if (++A.kept === 8) LS.set('autoLevel3', A.i);
}

// ---------- dust in the light of the lamps ----------
// 260 specks in a box around the player that drift slowly; one draw call, only from the fourth Auto step on. They add light, never bloom.
const DUST = { m: null, n: 260 };
function lkDust(now) {
  const on = !SAFE.on && LK.q.uq > 1 && !ed.on; if (!on) { if (DUST.m) DUST.m.visible = false; return; }
  if (!DUST.m) {
    const r = BM.mulberry(77), p = new Float32Array(DUST.n * 3), g = new THREE.BufferGeometry(); for (let i = 0; i < p.length; i++) p[i] = r(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: Object.assign({ uT: { value: 0 }, uPx: { value: 1 }, uFl: { value: 0 }, uSd: { value: 1 } }, { uG: LK.U.uG, uDay: LK.U.uDay, uLampC: LK.U.uLampC, uLampP: LK.U.uLampP }),
      vertexShader: `uniform float uT, uPx, uFl, uSd; uniform vec4 uG; uniform vec3 uDay; uniform vec3 uLampC[4]; uniform vec4 uLampP[4]; varying vec3 vC;
        void main() {
          vec3 b = vec3(9.0, uG.y - 0.5, uG.w - uG.z - 0.2), q = position + vec3(uT * 0.004 * (position.y - 0.4), uT * 0.003 * (position.z - 0.62), 0.0) + 0.04 * sin(vec3(uT * 0.13, uT * 0.11, uT * 0.09) + position.zxy * 40.0);
          float x = cameraPosition.x + (fract(q.x - cameraPosition.x / b.x) - 0.5) * b.x; vec3 w = vec3(x, uFl + 0.08 + fract(q.y) * b.y, uSd * (uG.z + 0.1 + fract(q.z) * b.z));
          float xl = mod(uSd > 0.0 ? -w.x : w.x, uG.x); if (xl > uG.x * 0.5) xl -= uG.x; vec3 d = vec3(xl, w.y - uFl, -abs(w.z)) - uLampP[0].xyz; float r2 = dot(d, d) + 0.3;
          vC = uLampC[0] * 1.1 / r2 + uDay * 0.05; vec4 v = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * v; float s = uPx * 0.0045 / max(-v.z, 0.25); gl_PointSize = clamp(s, 1.0, 5.0); vC *= clamp(s, 0.0, 1.0) * smoothstep(0.25, 0.7, -v.z) * (0.4 + 0.6 * fract(position.x * 91.0)) * 0.5;
        }`,
      fragmentShader: 'varying vec3 vC; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float k = max(0.0, 1.0 - dot(q, q)); gl_FragColor = vec4(min(vC, vec3(0.5)) * k, 0.0); }' });
    DUST.m = new THREE.Points(g, mat); DUST.m.frustumCulled = false; DUST.m.renderOrder = 60; DUST.m.raycast = () => { }; scene.add(DUST.m);
  }
  const u = DUST.m.material.uniforms, side = camera.position.z > 0 ? 1 : -1, az = Math.abs(camera.position.z); DUST.m.visible = az < wallZ() + 0.4; if (DUST.m.parent !== scene) scene.add(DUST.m);
  u.uT.value = (now / 1000) % 3600; u.uSd.value = side; u.uFl.value = Math.floor((camera.position.y + 0.05) / G.floorH) * G.floorH; u.uPx.value = lkSizeV.y / (2 * Math.tan(camera.fov * Math.PI / 360));
}

// ---------- the tour: the spots worth seeing (the same ones as in the before/after pictures) ----------
LK.view = null;         // a fixed camera for a tour stop, until the player moves
LK.tour = [
  { name: 'The abyss', view: 'vanish', at: [20, 0, 2.0, -Math.PI / 2, 0], stand: [20, -16.6] }, { name: 'The gallery', view: 'start', pos: [9, -16.9, -Math.PI / 2 - 0.3, 0.08] }, { name: 'At the railing', view: 'rail', pos: [20, -15.62, -Math.PI / 2 - 0.5, -0.32] },
  { name: 'Across the chasm', view: 'across', pos: [10, -15.7, Math.PI + 0.35, 0.12] }, { name: 'Looking up', view: 'up', at: [20, -6, 1.5, -Math.PI / 2 - 0.35, 0.95], stand: [20, -16.6] }, { name: 'Looking down', view: 'down', at: [20, -8, 3.0, -Math.PI / 2 - 0.4, -0.95], stand: [20, -16.6] },
  { name: 'The books', view: 'spines', pos: [14, -17.15, -0.25, -0.1] }, { name: 'The rest area', view: 'resthall', pos: [-1.5, -15.1, -0.8, 0.08] }, { name: 'The bedroom', view: 'bedroom', pos: [2.2, -18.9, -0.16, -0.14] }, { name: 'The bathroom', view: 'bathroom', pos: [2.35, -29.3, -0.42, -0.12] }, { name: 'The stairwell', view: 'stairs', pos: [0.75, -18.55, 0.06, 0.22] },
  { name: 'Night in the gallery', view: 'night', pos: [9, -16.9, -Math.PI / 2 - 0.3, 0.08], time: 1410 }, { name: 'Night over the chasm', view: 'nightvanish', at: [20, 0, 2.0, -Math.PI / 2, 0], stand: [20, -16.6], time: 1410 }, { name: 'The bottom', view: 'bottom', quick: 'bottom|mid', at: [20, -3, 0.2, -Math.PI / 2 - 0.3, 0.16], stand: [20, -16.6] }
];
LK.goTour = async i => {
  const s = LK.tour[i]; if (!s) return; LK.view = null; closeAll(); if (s.quick) { const [r, c] = s.quick.split('|'); await quickGo(r, c, 0); } else teleport(BM.S(0), BM.S(0), 0, { b: { k: 'o' }, df: 0, ds: 0 }, null);
  const day = Math.floor(st.time / 1440) * 1440; st.time = day + (s.time || Math.max(420, Math.min(1260, st.time - day))); LK.snapTime(); const p = s.pos || [s.stand[0], s.stand[1], s.at[3], s.at[4]]; st.x = p[0]; st.z = p[1]; st.y = 0.03; st.yaw = p[2]; st.pitch = p[3]; ensureSafe();
  if (s.at) LK.view = { x: s.at[0], z: s.at[1], y: s.at[2] + 1.62, x0: st.x, z0: st.z }; updateHud(true); toast(s.name + (s.at ? '. Walk to step back onto the walkway.' : ''), 3000);
};
