// =====================================================================
// The lobby's picture: one small shader for everything in it (a hundredth of the library's), its pictures (marble, carpet, a sheet with the slips, a sheet with the
// signs, the gallery's drawings), the light worked out beforehand (lobby-bake.js) and a small picture of the room itself for what the polished stone mirrors.
// Nothing here knows the library; LOB (lobby.js) decides what stands on the shelves and hangs on the walls.
// =====================================================================
const LD = { ready: false, S: 4, day: 1, U: null, batches: [], mats: {}, fans: {}, leaves: [], tex: {}, scene: null, cam: null, B: null, gi: null, stats: { tris: 0, calls: 0, programs: 0, bytes: 0 } };
const LD_VS = `
attribute vec2 luv; attribute vec3 col; attribute vec4 mat; attribute vec2 li; uniform float uMode; uniform vec2 uOff;   // uOff: which small frame of a GIF's picture is shown (lobby-wall.js)
#ifdef USE_SKINNING
#include <skinning_pars_vertex>
uniform vec2 uLi;   // people (lobby-people.js): their bones are in a small picture, the light is that of the floor they stand on
#endif

varying vec3 vP, vN, vC; varying vec4 vU, vM; varying vec2 vE;
vec3 lin(vec3 c) { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
void main() {
#ifdef USE_SKINNING
  vec4 sw = skinWeight / max(dot(skinWeight, vec4(1.0)), 1e-3); mat4 sm = getBoneMatrix(skinIndex.x) * sw.x + getBoneMatrix(skinIndex.y) * sw.y + getBoneMatrix(skinIndex.z) * sw.z + getBoneMatrix(skinIndex.w) * sw.w;
  vec4 w = modelMatrix * (sm * vec4(position, 1.0)); vN = normalize(mat3(sm) * normal); vE = uLi * ((0.80 + 0.20 * vN.y) * (0.86 + 0.14 * clamp(w.y - modelMatrix[3].y, 0.0, 1.0)));
#else
  vec4 w = modelMatrix * vec4(position, 1.0); vN = mat3(modelMatrix) * normal; vE = li;
#endif
  if (uMode > 1.5) { vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), f = normalize(cameraPosition - w.xyz); w.xyz += (r * normal.x + u * normal.y) * uv.x + f * uv.y; vN = normal; }     // a halo: a sheet that always faces you
  vP = w.xyz; vC = lin(col); vU = vec4(uv + uOff, luv); vM = mat; gl_Position = projectionMatrix * viewMatrix * w;
}`;
const LD_FS = `
varying vec3 vP, vN, vC; varying vec4 vU, vM; varying vec2 vE;
uniform sampler2D tA, tL; uniform samplerCube tE; uniform vec3 uDay, uLamp, uNight, uGlow, uWay, uB0, uB1, uBC; uniform vec4 uX, uLm[4], uArt; uniform float uMode, uThinOn;   // uArt: a picture on the wall (1), its opacity, which size of it is read, greys to be shown as ink on paper (1). uLm: the hanging lamps; uX: exposure, how much is mirrored, taking the room's own picture (2: the one for the mirror, with bright lamps and soft shades), opacity
vec3 lin(vec3 c) { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
void main() {
  if (uMode > 1.5) { float r = length(vN.xy); r = max(0.0, 1.0 - r); gl_FragColor = vec4(vC * uGlow.z * r * r * r, 1.0); return; }
  #ifdef LETTERS   /* a picture of the gallery, made of its letters (lobby-sharp.js) */
  vec4 t = vec4(lettersSeen(vU.xy), 1.0);
  #else
  vec4 t = texture2D(tA, vU.xy, uArt.z);
  #if __VERSION__ >= 300
  if (uArt.z < 0.0) { vec2 a = dFdx(vU.xy), b = dFdy(vU.xy), p = 0.1 * a + 0.3 * b, q = 0.3 * a - 0.1 * b; t = 0.25 * (texture2D(tA, vU.xy + p, uArt.z) + texture2D(tA, vU.xy - p, uArt.z) + texture2D(tA, vU.xy + q, uArt.z) + texture2D(tA, vU.xy - q, uArt.z)); }   // a picture drawn by hand (no shader for letters): four looks in a dot, so that it stays fine
  #endif
  #endif
  if (uArt.w > 0.5) t.rgb = mix(vec3(0.137, 0.106, 0.075), vec3(1.0, 0.988, 0.957), (t.r - 0.11) / 0.878); vec3 alb = mix(lin(t.rgb), vec3(1.0), uArt.x) * vC;   // a picture: the room lights white paper, and the ink takes its share of that at the end. So the greys stand to the paper as they do in the player, by day and at night
  vec2 e = texture2D(tL, vU.zw).ra * vE; e *= e * ${LD.S.toFixed(1)}; e *= 0.62 + 0.50 * smoothstep(vec2(0.08), vec2(1.10), e);     // shade a little deeper, open light as it is
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP); float nv = clamp(dot(N, V), 0.0, 1.0), rough = vM.y, metal = vM.z;
  vec3 E = e.x * uDay + e.y * uLamp + uNight * (0.30 + 0.70 * min(1.3, e.x)), col = alb * (1.0 - metal) * E;
  if (vM.x > 0.02 && uX.y > 0.0) {   // polished: the picture of the room, seen where the mirrored ray meets the walls
    vec3 R = reflect(-V, N), q = (mix(uB0, uB1, step(0.0, R)) - vP) / (R + vec3(1e-5)); float d = max(0.0, min(q.x, min(q.y, q.z)));
    vec3 m = textureCubeLodEXT(tE, vP + R * d - uBC, rough < 0.12 ? 2.3 : rough * 7.0).rgb; m *= m * 4.0;
    vec3 f0 = mix(vec3(0.045), alb, metal), F = f0 + (max(vec3(1.0 - rough), f0) - f0) * pow(1.0 - nv, 5.0); if (rough < 0.12 && N.y > 0.9) {   // the polished floor. Lamps hang in the middle of the room, where the picture of the walls cannot place them: each is worked out by itself, a soft patch right under its mirror image
      float g = 1.0 - nv; F = vec3(0.10 + 0.62 * g * g * g); vec3 l = vec3(0.0); for (int i = 0; i < 4; i++) { if (uLm[i].w <= 0.0) break; vec3 h = uLm[i].xyz - vP; float a = 1.0 - dot(h / length(h), R); l += exp(-a / 0.0045) + 0.22 * exp(-a / 0.022); } m += l * uLamp * uGlow.y * 0.20; } float open = clamp(lum(E) / max(lum(uDay * 0.9 + uLamp * 0.35), 0.05), 0.0, 1.0);
    col = col * (1.0 - 0.75 * F * (1.0 - metal)) + m * F * vM.x * uX.y * (0.35 + 0.65 * open);
  }
  #ifdef INSIDE   /* people: a lamp behind them shows at the edges of their clothes, and red in the skin (look.js, LK.THIN) */
  if (uThinOn > 0.001) for (int i = 0; i < 4; i++) { if (uLm[i].w <= 0.0) break; vec3 h = uLm[i].xyz - vP; float r2 = dot(h, h) + 0.05; h /= sqrt(r2); float nl = dot(N, h), to = max(-dot(V, h), 0.0), g = 1.0 - nv; vec3 k = alb * uLamp * (2.47 * uThinOn / r2);
    if (rough > 0.75) col += k * (0.015 + 0.55 * g * g * g) * (0.35 + 0.65 * to * to) * smoothstep(-0.25, 0.75, 0.35 * g - nl) * vec3(1.0, 0.86, 0.70); else { float w = max(0.0, (nl + 0.42) / 1.42); col += k * max(w * w - max(nl, 0.0) * 0.70, 0.0) * vec3(0.55, 0.16, 0.08); } }
  #endif
  if (vM.w > 0.1) col = vM.w > 0.75 ? uLamp * (uX.z > 0.5 && uX.z < 1.5 ? 0.8 : uGlow.y * (0.62 + 0.38 * nv)) : vM.w > 0.4 ? vec3(uGlow.x) : uWay;
  if (uX.z > 0.5) { col *= mix(vec3(1.0), lin(t.rgb), uArt.x); gl_FragColor = vec4(sqrt(clamp(col * 0.25, 0.0, 1.0)), uMode > 0.5 && uX.z > 1.5 ? t.a : 1.0); return; }
  #ifdef INSIDE
  if (!gl_FrontFacing) col *= 0.32;
  #endif
  col *= uX.x; col = clamp(col * (2.51 * col + 0.03) / (col * (2.43 * col + 0.59) + 0.14), 0.0, 1.0);     // the library's own curve (lkTone)
  col = mix(1.055 * pow(max(col, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055, col * 12.92, step(col, vec3(0.0031308))) * mix(vec3(1.0), t.rgb, uArt.x);
  gl_FragColor = vec4(col + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0, uMode > 0.5 ? t.a * uX.w : uArt.y);
}`;

// ---------- the light: taken out of its packed form ----------
async function ldLight(gi, B) { // -> { V: 2 a corner, L: 2 a dot }
  const open = async (s, n, w) => { const u = b64u8(s); await lobBreath(); const d = new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()), o = new Uint8Array(n * 2); for (let c = 0; c < 2; c++) { let v = 0; for (let i = 0; i < n; i++) { if ((i & 32767) === 32767) await lobBreath(); v = i % w ? (v + d[c * n + i]) & 255 : d[c * n + i]; o[i * 2 + c] = v; } } return o; };
  if (!gi || gi.nv !== B.nv || typeof DecompressionStream === 'undefined') return { V: new Uint8Array(B.nv * 2).fill(120), L: new Uint8Array(B.LM.W * B.LM.H * 2).fill(120) };
  return { V: await open(gi.V, B.nv, 3), L: await open(gi.L, B.LM.W * B.LM.H, B.LM.W) };
}
// ---------- pictures ----------
function ldTexture(img, o) { const t = new THREE.Texture(img.getContext ? pixelsOf(img) : img); Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 }, o); t.needsUpdate = true; return t; }
async function ldImage(url, size) { // decoded and made smaller away from the page's own thread
  const b = await (await fetch(url)).blob(); try { return await createImageBitmap(b, { resizeWidth: size, resizeHeight: size, resizeQuality: 'high', imageOrientation: 'flipY', premultiplyAlpha: 'none' }); } catch (e) { const im = new Image(); im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = size; const g = keptPen(c); g.translate(0, size); g.scale(1, -1); g.drawImage(im, 0, 0, size, size); return pixelsOf(c); }
}
const ldFit = (g, text, w, px, font) => { g.font = font.replace('$', px); const m = g.measureText(text).width; if (m > w) { px = Math.max(6, px * w / m); g.font = font.replace('$', px); } return px; };
// one sign in its place on the sheet. text: { a: large line, b: small line under it, on: lit }
function ldSign(g, q, text) {
  const { x, y, w, h } = q, cx = x + w / 2; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.clearRect(x, y, w, h); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const a = text.a || '', b = text.b || '';
  if (q.style === 'enamel' || q.style === 'label') {
    g.fillStyle = '#141312'; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(x, y, w, h * 0.1); g.fillStyle = '#f7f2e6'; const big = q.style === 'label' ? h * 0.80 : h * (b ? 0.64 : 0.74), px = ldFit(g, a, w * 0.92, big, '500 $px Oswald, "Arial Narrow", sans-serif');
    g.fillText(a, cx, y + (b ? h * 0.36 + px * 0.36 : h * 0.5 + px * 0.36)); if (b) { g.fillStyle = text.on ? '#ffe2a8' : '#c9bfa9'; const p2 = ldFit(g, b, w * 0.94, h * 0.23, '400 $px Oswald, "Arial Narrow", sans-serif'); g.fillText(b, cx, y + h * 0.83 + p2 * 0.3); }
  } else if (q.style === 'stone') { // cut into the marble and painted dark
    const t = a.toUpperCase(); let px = h * 0.66; const f = '600 $px Cinzel, "Times New Roman", serif'; px = ldFit(g, t, w * 0.86, px, f); const sp = px * 0.07, W = [...t].map(c => g.measureText(c).width), tot = W.reduce((s, v) => s + v + sp, -sp); let at = cx - tot / 2; g.textAlign = 'left'; const yy = y + h / 2 + px * 0.35;
    [...t].forEach((c, i) => { g.fillStyle = 'rgba(255,255,255,.9)'; g.fillText(c, at + px * 0.014, yy + px * 0.03); g.fillStyle = '#2b2a29'; g.fillText(c, at, yy); at += W[i] + sp; });
  } else if (q.style === 'shade') { // the soft dark edge under a book
    const id = g.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const u = Math.max(0, Math.abs((i + 0.5) / w - 0.5) - 0.30) / 0.17, v = Math.max(0, Math.abs((j + 0.5) / h - 0.5) - 0.30) / 0.17, d = Math.max(0, 1 - Math.hypot(u, v)); id.data[(j * w + i) * 4 + 3] = 150 * d * d; } g.putImageData(id, x, y);
  } else if (q.style === 'tome') { // the name on the back of a dictionary: a dark red label, ivory letters, read from below upwards
    if (a) { const L = text.a2 ? [a, text.a2] : [a]; g.fillStyle = '#5e1f1b'; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(233,203,140,.75)'; g.lineWidth = 1; g.strokeRect(x + 2.5, y + 2.5, w - 5, h - 5); g.translate(cx, y + h / 2); g.rotate(-Math.PI / 2); g.fillStyle = '#fbf3df'; L.forEach((t, i) => { const px = ldFit(g, t, h - 12, L.length > 1 ? w * 0.42 : w * 0.62, '500 $px Oswald, "Arial Narrow", sans-serif'); g.fillText(t, 0, (L.length > 1 ? (i - 0.5) * w * 0.42 : 0) + px * 0.36); }); }
  } else if (q.style === 'edge') { // the edge of a shelf: names of continents, each where its languages begin
    for (const [u, t] of text.names || []) { const px = ldFit(g, t.toUpperCase(), w, h * 0.92, '600 $px Oswald, "Arial Narrow", sans-serif'); g.textAlign = 'left'; g.fillStyle = '#2b2a29'; g.fillText(t.toUpperCase(), x + u * w + 3, y + h * 0.5 + px * 0.36); }
  } else if (q.style === 'key') { g.fillStyle = '#1b1a19'; ldFit(g, a, w * 0.8, h * 0.78, '500 $px Oswald, sans-serif'); g.fillText(a, cx, y + h * 0.78); }
  else if (q.style === 'drawing') { // a page of letters that make a picture
    g.fillStyle = '#fffcf4'; g.fillRect(x, y, w, h); const R = text.rows || [], n = R.length || 1, cw = (w - 16) / 80, ch = (h - 16) / n; g.fillStyle = '#231b13'; g.font = Math.round(ch * 1.02) + 'px "Xanh Mono", monospace'; g.textAlign = 'center';
    R.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] !== ' ') { g.fillText(r[i], x + 8 + (i + 0.5) * cw, y + 8 + (j + 0.82) * ch); g.fillText(r[i], x + 8.4 + (i + 0.5) * cw, y + 8 + (j + 0.82) * ch); } });
  }
  g.restore();
}
const LD_PEN = '#18234a';
function ldSlip(g, i, text) { // a scrap of paper with a title in somebody's hand
  const P = LOBBY.PAPER, [x, y] = P.slip(i), w = P.CW, h = P.CH; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#f4ecd8'; g.fillRect(x, y, w, h); const q = g.createLinearGradient(x, y, x, y + h); q.addColorStop(0, 'rgba(255,255,255,.55)'); q.addColorStop(0.5, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(120,95,50,.24)'); g.fillStyle = q; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(120,100,60,.35)'; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  const words = String(text).trim().split(/\s+/); let px = 34, L; for (; px > 12; px -= 1) { g.font = '600 ' + px + 'px Slip, "Segoe Print", cursive'; L = ['']; let ok = true; for (const s of words) { const t = L[L.length - 1] ? L[L.length - 1] + ' ' + s : s; if (g.measureText(t).width <= w - 10) L[L.length - 1] = t; else { if (g.measureText(s).width > w - 10) ok = false; if (L[0]) L.push(s); else L[0] = s; } } if (ok && L.length * px * 0.92 <= h - 14) break; }
  g.fillStyle = LD_PEN; g.textAlign = 'center'; g.textBaseline = 'middle'; L.forEach((t, k) => g.fillText(t, x + w / 2, y + h * 0.46 + (k - (L.length - 1) / 2) * px * 0.92)); g.restore();
}
function ldPaper(g) { // the parts of the paper sheet that never change
  const P = LOBBY.PAPER, r = BM.mulberry(9); g.fillStyle = '#ffffff'; g.fillRect(0, 0, P.S, P.S); g.fillStyle = '#fff'; g.fillRect(...P.white);
  { const [x, y, w, h] = P.cover; g.fillStyle = '#fff'; g.fillRect(x, y, w, h); for (let i = 0; i < 900; i++) { g.fillStyle = r() < 0.5 ? 'rgba(90,86,80,.05)' : 'rgba(255,255,255,.4)'; g.fillRect(x + r() * w, y + r() * h, 1 + r() * 2, 1); } g.strokeStyle = 'rgba(70,64,56,.42)'; g.lineWidth = 1; g.strokeRect(x + 5.5, y + 4.5, w - 10, h - 9); g.strokeStyle = 'rgba(70,64,56,.22)'; g.strokeRect(x + 7.5, y + 6.5, w - 14, h - 13); const q = g.createLinearGradient(x, 0, x + 6, 0); q.addColorStop(0, 'rgba(60,54,46,.35)'); q.addColorStop(1, 'rgba(60,54,46,0)'); g.fillStyle = q; g.fillRect(x, y, 6, h); }
  { const [x, y, w, h] = P.spine; const q = g.createLinearGradient(x, 0, x + w, 0); q.addColorStop(0, '#8d8a86'); q.addColorStop(0.18, '#dedcd8'); q.addColorStop(0.5, '#ffffff'); q.addColorStop(0.82, '#dedcd8'); q.addColorStop(1, '#8d8a86'); g.fillStyle = q; g.fillRect(x, y, w, h); for (let j = 0; j < 4; j++) { const yy = y + h * (1 - (0.078 + 0.064 * j) / 0.345); g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(x, yy - 1.5, w, 1.6); g.fillStyle = 'rgba(60,56,50,.34)'; g.fillRect(x, yy + 0.4, w, 1.6); } g.fillStyle = 'rgba(60,56,50,.35)'; g.fillRect(x, y, w, 1.5); g.fillRect(x, y + h - 2, w, 2); }
  { const [x, y, w, h] = P.page; g.fillStyle = '#fffdf6'; g.fillRect(x, y, w, h); const q = g.createLinearGradient(x, 0, x + w, 0); q.addColorStop(0, 'rgba(90,76,50,.26)'); q.addColorStop(0.12, 'rgba(90,76,50,0)'); q.addColorStop(0.9, 'rgba(90,76,50,0)'); q.addColorStop(1, 'rgba(90,76,50,.2)'); g.fillStyle = q; g.fillRect(x, y, w, h); g.fillStyle = '#4a4238'; g.font = '5px "Xanh Mono", monospace'; for (let l = 0; l < 40; l++) { let s = ''; for (let k = 0; k < 58; k++) s += String.fromCharCode(32 + Math.floor(r() * 95)); g.fillText(s, x + 16, y + 18 + l * 5.8, w - 32); } }
}
// ---------- buffers ----------
function ldPiece(p, V, white) { // one part as plain numbers for the shader
  const n = p.n, F = LOBBY.FIN[p.fin], a = p.g.attributes, col = new Uint8Array(n * 4), mat = new Uint8Array(n * 4), c = parseInt(F.c.slice(1), 16), nor = new Int8Array(n * 4), N = a.normal.array, li = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { col[i * 4] = c >> 16; col[i * 4 + 1] = c >> 8 & 255; col[i * 4 + 2] = c & 255; mat[i * 4] = F.g * 255; mat[i * 4 + 1] = F.r * 255; mat[i * 4 + 2] = F.m * 255; mat[i * 4 + 3] = (F.e || 0) * 255; for (let k = 0; k < 3; k++) nor[i * 4 + k] = Math.round(N[i * 3 + k] * 127); li[i * 4] = V[(p.at + i) * 2]; li[i * 4 + 1] = V[(p.at + i) * 2 + 1]; }
  let luv = a.luv && a.luv.array; if (!luv) { luv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { luv[i * 2] = white[0]; luv[i * 2 + 1] = white[1]; } }
  if (p.art != null && !p.label) ldPicLight(p, li); return { n, position: a.position.array, uv: a.uv.array, normal: nor, luv, col, mat, li };
}
// The light of a picture is known at 7 x 7 points only, and the outer ones lie in the shade of the moulding: between them and the next that shade would reach 20 cm into the picture.
// So the rim takes the light of the points beside it, a breath darker. The lamp above and the night stay in it
function ldPicLight(p, li) {
  const U = p.g.attributes.uv.array, A = LOBBY.ART.pic(p.art), M = 6, at = j => [(U[j * 2] * LOBBY.ART.W - A[0] - 0.5) / (A[2] - 1) * M, ((1 - U[j * 2 + 1]) * LOBBY.ART.H - A[1] - 0.5) / (A[3] - 1) * M].map(v => Math.max(0, Math.min(M, Math.round(v)))), G = new Uint8Array((M + 1) * (M + 1) * 2);
  for (let j = 0; j < p.n; j++) { const [x, y] = at(j), o = (y * (M + 1) + x) * 2; G[o] = li[j * 4]; G[o + 1] = li[j * 4 + 1]; }
  for (let j = 0; j < p.n; j++) { const [x, y] = at(j), a = Math.max(1, Math.min(M - 1, x)), b = Math.max(1, Math.min(M - 1, y)); if (a === x && b === y) continue; for (let c = 0; c < 2; c++) li[j * 4 + c] = G[(b * (M + 1) + a) * 2 + c] * 0.95; }
}
function ldGeometry(list) { // pieces -> one shape
  let n = 0; for (const q of list) n += q.n; const g = new THREE.BufferGeometry(); for (const [k, sz, T, norm] of [['position', 3, Float32Array], ['uv', 2, Float32Array], ['luv', 2, Float32Array], ['normal', 4, Int8Array, true], ['col', 4, Uint8Array, true], ['mat', 4, Uint8Array, true], ['li', 4, Uint8Array, true]]) { const d = new T(n * sz); let at = 0; for (const q of list) { d.set(q[k], at); at += q.n * sz; } g.setAttribute(k, new THREE.BufferAttribute(d, sz, !!norm)); }
  g.computeBoundingBox(); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); return g;
}
const LDPLAIN = { value: new THREE.Vector4(0, 1, 0, 0) }, ldPicture = (bias, alpha, dye) => ({ value: new THREE.Vector4(1, alpha == null ? 1 : alpha, bias || 0, dye ? 1 : 0) });
function ldMaterial(tex, room, o) {
  const U = LD.U, R = LD.env[room], u = Object.assign({ tA: { value: tex }, tL: { value: LD.tex.light }, tE: R.tE, uB0: R.uB0, uB1: R.uB1, uBC: R.uBC, uLm: R.uLm, uMode: { value: 0 }, uOff: { value: new THREE.Vector2() }, uWay: U.uWay, uArt: LDPLAIN }, { uDay: U.uDay, uLamp: U.uLamp, uNight: U.uNight, uGlow: U.uGlow, uX: U.uX, uThinOn: LK.U.uThinOn }, o && o.u), low = !renderer.capabilities.isWebGL2 && !renderer.getContext().getExtension('EXT_shader_texture_lod');
  const m = new THREE.ShaderMaterial(Object.assign({ uniforms: u, vertexShader: LD_VS, fragmentShader: low ? LD_FS.replace('textureCubeLodEXT(tE, vP + R * d - uBC, rough < 0.12 ? 2.3 : rough * 7.0)', 'textureCube(tE, vP + R * d - uBC)') : LD_FS, extensions: { shaderTextureLOD: true } }, o && o.m)); return m;
}
// ---------- building, in steps ----------
function* ldSteps(B, light) {
  LD.B = B; const S = LD.scene = new THREE.Scene(); S.autoUpdate = true; LD.batches = []; LD.leaves = []; LD.fans = {}; const v3 = (...a) => ({ value: new THREE.Vector3(...a) }), V4 = (...a) => ({ value: new THREE.Vector4(...a) });
  if (!LD.U) LD.U = { uDay: v3(1, 1, 1), uLamp: v3(1, 0.86, 0.66), uNight: v3(0, 0, 0), uGlow: v3(8, 8, 1), uWay: v3(0.2, 0.2, 0.2), uX: V4(1, 1, 0, 1) };
  const M = LOBBY.MAIN, G2 = LOBBY.GAL, H = LOBBY.H; if (!LD.env) { LD.env = {}; const px = new Uint8Array([90, 90, 90, 255]), t = new THREE.CubeTexture(); void t; for (const [k, r] of [['main', M], ['gal', G2]]) LD.env[k] = { tE: { value: null }, uB0: v3(r.x0, 0, r.z0), uB1: v3(r.x1, H, r.z1), uBC: v3((r.x0 + r.x1) / 2, 1.9, k === 'main' ? 0.6 : 0), rt: null, uLm: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) } }; void px; }
  B.lamps.filter(l => l.r > 0.15).slice(0, 4).forEach((l, i) => LD.env.main.uLm.value[i].set(l.x, l.y, l.z, 1));
  const LM = B.LM, L = light.L.slice(); for (let y = LM.H - 3; y < LM.H; y++) for (let x = LM.W - 3; x < LM.W; x++) { L[(y * LM.W + x) * 2] = L[(y * LM.W + x) * 2 + 1] = 255; } const white = [(LM.W - 1.5) / LM.W, (LM.H - 1.5) / LM.H];
  if (LD.tex.light) LD.tex.light.dispose(); LD.tex.light = new THREE.DataTexture(L, LM.W, LM.H, THREE.LuminanceAlphaFormat); Object.assign(LD.tex.light, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, unpackAlignment: 1 }); LD.tex.light.needsUpdate = true; yield;
  const groups = new Map(), put = (k, p, info) => { let g = groups.get(k); if (!g) groups.set(k, g = Object.assign({ list: [], late: [] }, info)); (p.free ? g.late : g.list).push(ldPiece(p, light.V, white)); }; let i = 0; LD.slotParts = B.slots.map(() => []);
  for (const p of B.parts) {
    const t = LOBBY.FIN[p.fin].t; if (p.slot) LD.slotParts[p.slot.no].push(Object.assign(ldPiece(p, light.V, white), { tex: t, free: p.free })); else if (p.leaf) put('leaf|' + p.leaf.key + p.leaf.side, p, { tex: t, room: p.room, leaf: p.leaf }); else if (p.fan) put('fan|' + p.fan, p, { tex: t, room: p.room, fan: p.fan }); else put(p.room + '|' + t, p, { tex: t, room: p.room }); if (++i % 40 === 0) yield;
  }
  LD.mats = {}; const matOf = (t, room) => LD.mats[t + room] || (LD.mats[t + room] = ldMaterial(LD.tex[t], room, t === 'signs' ? { u: { uMode: { value: 1 } }, m: { transparent: true, depthWrite: false } } : t === 'art' ? { u: { uArt: ldPicture() } } : null)); LD.matOf = matOf;
  for (const [k, g] of groups) {
    const geo = ldGeometry(g.list.concat(g.late)), mt = g.fan ? ldMaterial(LD.tex.paper, g.room, { u: { uWay: { value: new THREE.Vector3(0.1, 0.1, 0.1) } } }) : matOf(g.tex, g.room), m = new THREE.Mesh(geo, mt); m.userData = { k, room: g.room }; ldFree(m, g.list, g.late); m.renderOrder = g.tex === 'signs' ? 3 : g.tex === 'marble' ? 1 : 0;
    if (g.leaf) { const l = g.leaf; geo.translate(-l.hinge.x, 0, -l.hinge.z); m.position.set(l.hinge.x, 0, l.hinge.z); LD.leaves.push({ key: l.key, side: l.side, m, a: 0 }); } if (g.fan) LD.fans[g.fan] = mt.uniforms.uWay.value;
    S.add(m); LD.batches.push(m); yield;
  }
  { const P = [], N = [], U = [], C = []; for (const l of B.lamps) { if (l.strip) continue; const s = l.spot ? 0.30 : l.r * 5.2, k = l.spot ? 0.3 : 0.62; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { P.push(l.x, l.y, l.z); N.push(a, b, 0); U.push(s, l.r * 1.2); C.push(1 * k, 0.80 * k, 0.52 * k); } }
    const n = P.length / 3, g = new THREE.BufferGeometry(), f = (k, a, z) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, z)); f('position', P, 3); f('normal', N, 3); f('uv', U, 2); f('col', C, 3); f('luv', new Float32Array(n * 2), 2); f('mat', new Float32Array(n * 4), 4); f('li', new Float32Array(n * 2), 2);
    const m = LD.halo = new THREE.Mesh(g, ldMaterial(LD.tex.paper, 'main', { u: { uMode: { value: 2 } }, m: { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } })); m.frustumCulled = false; m.renderOrder = 5; S.add(m); }
  LD.books = []; yield;
}
// what stands free in the room comes last in its shape: from this point on (lobby-mirror.js)
function ldFree(m, list, late) { if (late.length) m.userData.free = list.reduce((n, q) => n + q.n, 0); }
// the books that stand and lie here: on: numbers of the places that are taken
function ldBooks(on) {
  for (const m of LD.books) { LD.scene.remove(m); m.geometry.dispose(); } LD.books = [];
  for (const t of ['paper', 'signs']) { const l = [], late = []; for (const i of on) for (const q of LD.slotParts[i]) if (q.tex === t) (q.free ? late : l).push(q); if (!l.length && !late.length) continue; const m = new THREE.Mesh(ldGeometry(l.concat(late)), LD.matOf(t, 'main')); ldFree(m, l, late); m.renderOrder = t === 'signs' ? 2 : 0; LD.scene.add(m); LD.books.push(m); } LD.still = '';
}
// ---------- what the polished stone mirrors: six small pictures of each room, taken by the room's own shader ----------
function* ldMirror() {
  const X = LD.U.uX.value, keep = X.clone(), size = 128;
  for (const k of ['main', 'gal']) {
    // two for each room: the one the stone shows stays until the other is done, so nothing turns black in between
    const R = LD.env[k]; if (!R.rt) R.rt = []; const n = R.rt[0] && R.tE.value === R.rt[0].texture ? 1 : 0, T = R.rt[n] || (R.rt[n] = new THREE.WebGLCubeRenderTarget(size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat })); if (!R.cam) { R.cam = new THREE.CubeCamera(0.05, 40, T); R.cam.position.copy(R.uBC.value); }
    R.cam.updateMatrixWorld(true); T.texture.generateMipmaps = false;
    for (let i = 0; i < 6; i++) { const before = R.tE.value; R.tE.value = null; const hid = LD.halo.visible; LD.halo.visible = false; X.y = 0; X.z = 1; if (i === 5) T.texture.generateMipmaps = true; const was = renderer.getRenderTarget(); renderer.setRenderTarget(T, i); renderer.clear(); renderer.render(LD.scene, R.cam.children[i]); renderer.setRenderTarget(was); X.copy(keep); LD.halo.visible = hid; R.tE.value = before; if (i % 3 === 2) yield; }   // each face takes the room's own picture away for itself: between two, another run may have finished and shown the one that is being drawn (GL: feedback loop)
    R.tE.value = T.texture;
  }
  X.copy(keep); LD.still = '';
}
// ---------- day and night: by day the long lights are on, white, and the lamps burn low; at night only the lamps, and a little blue from nowhere ----------
function ldTime(day, now) {
  const U = LD.U, d = day * day * (3 - 2 * day); LD.day = day; U.uDay.value.set(1, 0.992, 0.98).multiplyScalar(d); const w = [1, 0.985, 0.955], n = [1, 0.77, 0.50]; U.uLamp.value.set(...w.map((v, i) => (n[i] + (v - n[i]) * d) * (0.62 + (0.40 - 0.62) * d))); U.uNight.value.set(0.20, 0.30, 0.55).multiplyScalar(0.10 * (1 - d));
  U.uGlow.value.set(9 * d + 0.012, 7 + 6 * d, 0.55 * (1 - d) + 0.05); U.uX.value.x = 1.25 + (1.0 - 1.25) * d; U.uWay.value.set(1, 0.95, 0.86).multiplyScalar(2.2); LD.still = '';
}
