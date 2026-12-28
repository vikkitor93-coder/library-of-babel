// =====================================================================
// Soft shadows. A person is fourteen round pieces (feet, shins, thighs, trunk, shoulders, head, arms), a book a flat one. For every point of the floor or a wall near by the small shader
// here works out how much of the lamp these pieces cover, seen from there: the lamp is a ball of a certain size, so a shadow is sharp where the foot stands and gets softer and
// paler with the distance, all by itself. Nothing is drawn from the lamp's side and nothing is sampled: no steps, no grain, nothing that could crawl.
//   Where: the floors, walls, shelves and furniture near by are drawn a second time over the finished picture, only the pieces a shadow can reach and only in its part of the screen,
//   and darken what is there (the picture times the shadow). So the building's own shader does not know of it, the picture kept while one stands still (STILL, look.js) stays good,
//   and switched off it costs nothing.
//   How dark: the light of a point is worked out as the building's shader does it, and only the part that comes straight from that lamp is taken away. Where the baked light says
//   that a wall keeps the lamp away already, there is nothing left to take: no place is darkened twice.
//   By day the light comes from long strips overhead: one very wide light, so only a broad shade is left around the feet.
// The patch under the feet (npc.js, lobby-people.js) shrinks as much as the shadow comes in, both over a third of a second and by the distance: nothing pops.
// =====================================================================
const SHADE = LK.shade = { soft: false, thin: false, pick: { soft: LS.get('softShadow', null), thin: LS.get('softLight', null) }, held: 0, made: [0, 0], NC: 14, NS: 5, NP: 4, MAX: 6, LMAX: 3, FAR: [10, 14], g: null, casters: [], rc: null, tick: 0, ms: 0, drawn: 0,
  LAMPS: null, DAYR: 1.3, on() { return this.soft; } };

// ---------- the switches ----------
// null: not chosen by him: the shadows on (the light through paper and cloth: THINBY), but not at Low quality and not in Safe. held: Auto has taken them away for a while because the pictures came too slowly (1: the shadows, 2: both)
const THINBY = true;   // is the light through paper and cloth on by itself, like the shadows? (true: for everybody who has not chosen)
const shadeWant = k => { const p = SHADE.pick[k]; return p != null ? !!p : (k === 'soft' || THINBY) && !(SAFE.on || LK.quality === 'Low' || LK.quality === 'Safe'); };
SHADE.want = shadeWant; SHADE.thinBy = THINBY;
const shadeCan = () => !SHADE.cannot && (typeof renderer === 'undefined' || !renderer || renderer.capabilities.isWebGL2);     // (an old driver without WebGL 2 does not take its shaders)
function shadeApply() {
  const auto = LK.quality === 'Auto' || LK.quality === 'held', s = shadeWant('soft') && !(auto && SHADE.held >= 1) && shadeCan(), t = shadeWant('thin') && !(auto && SHADE.held >= 2) && !SAFE.on;
  SHADE.soft = s; SHADE.thin = t; if (s && LK.warmed) shadeReady(); if (typeof LOB !== 'undefined') LOB.bust++; if (LK.still) LK.still.dyn = '';
}
// one of the shaders may still be missing (switched on by hand later): it is made without a stop, and the shadows wait for it
async function shadeReady() {
  const go = async (k, l) => { if (!l || SHADE.made[k]) return; SHADE.made[k] = 1; try { await shadersFirst(l, null, 60000); } catch (e) { safeLog('soft shadows: ' + e.message); } SHADE.made[k] = 2; }; if (scene && lib && !SHADE.stand) shadeWarm(); await go(0, SHADE.stand && [SHADE.stand, SHADE.stand2, SHADE.stand3]); if (LOB.built) await shadeLobReady();
}
// The lobby's, made ready before a shadow is drawn there, like the lying books' patch (start.js, carry.js): the two shaders, then what the shadows fall on (in pieces), one's own body, and
// each shader used once on a tiny picture with those corners, which hands them to the chip. All at once, in the first picture that wanted them, it was a stop.
// Behind the first screen this is part of making the lobby (lobby.js). When somebody stands at its door, the door does not wait: it is done once he is in, and the shadows come in then
let shLobP = null;
const shadeLobKey = () => LD.batches.concat(LD.books).map(m => m.id).join();
function shadeLobReady() {
  return shLobP || (shLobP = (async () => {
    const l = !SHADE.made[1] && shadeLobWarm(); if (!l) return; SHADE.made[1] = 1;
    try {
      await shadersFirst(l, null, 60000);
      const key = shadeLobKey(); let soup = SHADE.lrc && SHADE.lk === key ? SHADE.lrc : null; while (!soup) { soup = shadeGather('lobby', key, shadeLobby); if (!soup) await lobBreath(); } SHADE.lk = key; SHADE.lrc = soup;
      await lobBreath(); shadeMeMake(); await lobBreath();
      const g = new THREE.BufferGeometry(); for (const k in soup.at) g.setAttribute(k, soup.at[k]); g.setIndex([0, 1, 2]); SHADE.lkeep = g;     // (kept: throwing it away would take the corners off the chip again)
      for (const [i, m] of l.entries()) { if (!i) m.geometry = g; await useOnce(m, null, LD.cam); }
      // and the places for oneself and the nearest ones, each drawn once: a new one in the first picture was part of the wait at the door
      if (!SHADE.lg) { SHADE.lg = new THREE.Group(); SHADE.lg.matrixAutoUpdate = false; }
      for (let n = SHADE.casters.filter(c => c.lobby).length; n <= SHADE.LMAX; n++) { await lobBreath(); const c = shadeCaster(true); SHADE.casters.push(c); const q = shadePart(c, 0, soup); q.g.setIndex([0, 1, 2]); SHADE.lg.add(q.m); await useOnce(q.m, null, LD.cam); await useOnce(c.mask, null, LD.cam); shadeHide(c); }
    } catch (e) { safeLog('soft shadows in the lobby: ' + e.message); }
    SHADE.made[1] = 2;
  })().finally(() => { shLobP = null; }));
}
// light through things comes and goes over a third of a second
// the chip dropped the picture, or everything is built anew (safe.js, lookFresh): the library's are in the scene and made with the others; the lobby's wait until somebody is there
const shadeFresh = () => { SHADE.made[1] = 0; SHADE.lstand = null; };
// one of these shaders does not work on this device: only the shadows stay away, the rest of the picture does not have to go to Safe for it
function shadeFault(p, why) { const g = renderer.getContext(), l = g.getAttachedShaders(p.program) || []; if (!l.some(q => /uniform vec4 uCap\[/.test(g.getShaderSource(q) || ''))) return false; if (!SHADE.cannot) { SHADE.cannot = true; safeLog('no soft shadows on this device: ' + why); shadeApply(); } return true; }
function shadeThinTick(dt) { const u = LK.U.uThinOn, w = SHADE.thin ? 1 : 0; if (u.value !== w) { u.value = SHADE.jump ? w : u.value + Math.max(-dt / 0.35, Math.min(dt / 0.35, w - u.value)); if (LOB.on) LOB.bust++; } }
function shadeMenu() { // the two check boxes under Picture quality: what he wants, not what Auto leaves of it just now
  const a = $('sSoft'), b = $('sThin'); if (!a || !b) return; a.checked = shadeWant('soft'); b.checked = shadeWant('thin');
  const n = $('shadeNote'), away = LK.quality === 'Auto' && SHADE.held ? [a.checked && 'the soft shadows', SHADE.held > 1 && b.checked && 'the light through paper and cloth'].filter(Boolean).join(' and ') : ''; n.classList.toggle('hidden', !away); n.textContent = away ? 'Auto has put ' + away + ' away for now, because the pictures came too slowly. It tries again by itself.' : '';
  a.onchange = () => { SHADE.choose('soft', a.checked); shadeMenu(); }; b.onchange = () => { SHADE.choose('thin', b.checked); shadeMenu(); };
}
SHADE.choose = (k, on) => { SHADE.pick[k] = on; LS.set(k === 'soft' ? 'softShadow' : 'softLight', on); SHADE.held = 0; SHADE.fail = 0; shadeApply(); };
// Auto (look.js, lkAutoTick): too slow, they go first; quick again for a while, they come back, before anything else gets finer. true: that was the step
SHADE.slower = () => { if (!(SHADE.soft || SHADE.thin)) return false; SHADE.fail = SHADE.backAt && performance.now() - SHADE.backAt < 15000 ? (SHADE.fail || 0) + 1 : 0; SHADE.held = SHADE.soft && SHADE.thin && !SHADE.fail ? 1 : 2; SHADE.heldAt = performance.now(); shadeApply(); return true; };
SHADE.faster = () => { if (!SHADE.held || performance.now() - SHADE.heldAt < 6000 * Math.pow(4, Math.min(3, SHADE.fail || 0))) return false; SHADE.held = 0; SHADE.backAt = performance.now(); shadeApply(); return true; };

// ---------- the shader ----------
const SH_COVER = `
uniform vec4 uCap[${(SHADE.NC + SHADE.NS) * 2}]; uniform int uNC; uniform vec4 uPl[${SHADE.NP * 3}]; uniform int uNP; uniform vec4 uBo, uBt;     // the pieces: both ends with their thickness (after them a plainer body of five); the flat ones: middle, half across, half up; a slim upright piece around everything
uniform vec4 uK;   // how much of it is there (lamps, day), the contact with the ground, 1: the plainer body will do
varying vec3 vW;
float disc(float x) { x = clamp(x * 0.5 + 0.5, 0.0, 1.0); return x * x * (3.0 - 2.0 * x); }      // the share of a round lamp on one side of a line
// how much of a lamp (a ball of radius R, L away towards l) is hidden from o. e: half a pixel, so that the edge is never harder than the picture can show
float hidden(vec3 o, vec3 l, float L, float R, float e, int from) {
  float t, w, v = 1.0; { vec3 u = uBt.xyz - uBo.xyz, r = o - uBo.xyz; float uu = dot(u, u) + 1e-6, ud = dot(u, l), ur = dot(u, r), lr = dot(l, r), s = clamp((ur - ud * lr) / max(uu - ud * ud, 1e-5), 0.0, 1.0); t = clamp(ud * s - lr, 0.0, L); s = clamp((ur + ud * t) / uu, 0.0, 1.0); r += l * t - u * s; w = uBo.w + R * t / L + e; if (dot(r, r) > w * w) return 0.0; }
  int to = from == 0 ? uNC : uNC == 0 ? 0 : ${SHADE.NC + SHADE.NS};
  for (int i = from; i < to; i++) {
    vec4 a = uCap[2 * i], b = uCap[2 * i + 1]; vec3 u = b.xyz - a.xyz, r = o - a.xyz; float uu = dot(u, u) + 1e-6, ud = dot(u, l), ur = dot(u, r), lr = dot(l, r), s = clamp((ur - ud * lr) / max(uu - ud * ud, 1e-5), 0.0, 1.0);
    t = clamp(ud * s - lr, 0.0, L); s = clamp((ur + ud * t) / uu, 0.0, 1.0); float d = length(r + l * t - u * s), k = mix(a.w, b.w, s); w = R * t / L + e; v *= 1.0 - disc((d + k) / w) + disc((d - k) / w); }
  for (int i = 0; i < ${SHADE.NP}; i++) { if (i >= uNP) break;
    vec4 m = uPl[3 * i], a = uPl[3 * i + 1], b = uPl[3 * i + 2]; vec3 n = cross(a.xyz, b.xyz), q = m.xyz - o; float dn = dot(n, l); dn = dn < 0.0 ? min(dn, -0.05) : max(dn, 0.05); t = dot(n, q) / dn; if (t <= 0.0 || t >= L) continue;
    q = l * t - q; w = R * t / L + e; float x = dot(q, a.xyz), y = dot(q, b.xyz); v *= 1.0 - (disc((x + a.w) / w) - disc((x - a.w) / w)) * (disc((y + b.w) / w) - disc((y - b.w) / w)); }
  return 1.0 - v;
}
// what lies close to the body is shaded from all sides: broad and soft around the feet, on the shelf somebody stands at, under somebody who sits; and the narrow dark line where the feet touch
float apart(vec3 o, int i) { vec4 a = uCap[2 * i], b = uCap[2 * i + 1]; vec3 u = b.xyz - a.xyz, r = o - a.xyz; float s = clamp(dot(r, u) / (dot(u, u) + 1e-6), 0.0, 1.0); return max(length(r - u * s) - mix(a.w, b.w, s), 0.0); }
float touching(vec3 o) {
  float v = 1.0;
  vec3 u = uBt.xyz - uBo.xyz, r = o - uBo.xyz; float d = length(r - u * clamp(dot(r, u) / (dot(u, u) + 1e-6), 0.0, 1.0)); if (d > uBo.w + 0.45) return 0.0;
  for (int i = ${SHADE.NC}; i < ${SHADE.NC + SHADE.NS}; i++) { d = apart(o, i) / 0.24; v *= 1.0 - 0.42 * exp(-d * d); }
  for (int i = 0; i < 2; i++) v *= 1.0 - 0.60 * exp(-22.0 * apart(o, i)); return 1.0 - v;
}
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))) - 0.5; }
`;
// The library: the place in its own segment (left gallery), as in the building's shader
const SH_VS = `attribute vec4 gi; varying vec3 vP, vN, vW; varying vec4 vG; varying float vSg; uniform vec4 uCell;
void main() {
  vec3 p = position; vP = position; vN = normal; vSg = modelMatrix[0][0]; vG = vec4(gi.rgb * gi.rgb * 6.0, gi.a);
  #ifdef USE_INSTANCING   /* the pieces of the railing, one by one (world.js, repTick): uCell says where their segment begins, its floor and its side */
    p = (instanceMatrix * vec4(p, 1.0)).xyz; vN = mat3(instanceMatrix) * normal; vSg = uCell.z; vP = vec3((p.x - uCell.x) * vSg, p.y - uCell.y, p.z * vSg); vN.xz *= vSg; vG = vec4(0.0);
  #endif
  vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`;
const SH_FS = `
varying vec3 vP, vN; varying vec4 vG; varying float vSg; uniform vec4 uLs[8], uLk[8]; uniform int uNL;     // the lamps of a segment: place and size; how strong, which one (hall, stairs, bedroom, bathroom), 1 = a panel, which only shines down
${SH_COVER}${LK.GLSL}
void main() {
  float e = 0.35 * length(fwidth(vW)) + 0.0015; if (uGS.z > 0.5) { gl_FragColor = vec4(1.0); return; }
  vec3 P = vP, N = normalize(vN), o = vW + vec3(N.x * vSg, N.y, N.z * vSg) * 0.002; bool room = P.z < -uG.w - 0.05; vec3 la = vec3(0.0), E;
  float day = 0.0, sh = 0.0; vec3 dl = vec3(0.0); int me = room ? P.x < 1.5 ? 1 : isBath(P) > 0.5 ? 3 : 2 : 0; float X = !room && P.x > 0.5 * uG.x ? P.x - uG.x : P.x; 
  for (int i = 0; i < 8; i++) { if (i >= uNL) break; int k = int(uLk[i].y + 0.5); if (k != me) continue; vec3 l = uLs[i].xyz - vec3(X, P.yz); float r2 = dot(l, l), r = sqrt(r2), c = dot(N, l) / r; if (c <= 0.0) continue; if (uLk[i].z > 0.5) c *= max(l.y / r, 0.0);
    l /= r; l.xz *= vSg; float h = hidden(o, l, r, uLs[i].w, e, 0); if (h > 0.002) dl += (k == 0 ? uLampC[0] : k == 1 ? uLampC[1] : k == 2 ? uLampC[2] : uLampC[3]) * (h * uLk[i].x * c / (r2 + 0.03)); }
  if (!room && uDay.x > 0.01) { vec3 l = vec3(0.0, uStrip.y, -uStrip.x - 0.9) - vec3(0.0, P.yz); float r = length(l), c = dot(N, l) / r; if (c > 0.0) { l /= r; l.xz *= vSg; day = hidden(o, l, r, ${SHADE.DAYR.toFixed(2)}, e, ${SHADE.NC}) * (0.50 + 0.40 * c); } }
  float t = touching(o); if (dl.r + dl.g + day + t < 0.004) { gl_FragColor = vec4(1.0); return; }
  // the light here, as LK_FS has it: all but the lamps (E), and the lamps (la)
  if (vG.r + vG.g + vG.b > 0.0001) {
    if (room) { E = vG.r * uDay + uNight * (0.25 + min(1.0, vG.r)); la = vG.g * uLampC[2] + vG.b * (vG.a > 0.5 ? uLampC[3] : mix(uLampC[1], uLampC[0], vG.a * 2.0)); }
    else { E = lkFill(vec3(vG.r * lkDeep(vG.r))) * uDay + uNight * (0.35 + min(1.0, vG.r)); la = (vG.g * 0.5 + vG.b) * uLampC[0]; }
  } else if (room) { vec3 g = giRoom(N, P); float b = isBath(P); E = g.r * uDay + uNight * (0.25 + min(1.0, g.r)); la = g.g * uLampC[2] + g.b * (b > 0.5 ? uLampC[3] : uLampC[1]); }
  else E = giParts(N, P, la);
  if (uNDyn > 0) E += dynLamps(P, N);
  vec3 a = E + lkSoft(la), b = E * (1.0 - day * uK.y) + lkSoft(la - min(dl, la * 0.94) * uK.x); b *= 1.0 - t * uK.z;
  a = lkSrgb(lkTone(a * 0.62)); b = lkSrgb(lkTone(b * 0.62)); gl_FragColor = vec4(clamp((b + grain(gl_FragCoord.xy) / 255.0) / max(a, vec3(0.02)), 0.0, 1.0), 1.0);
}`;
// The lobby: its light is baked at the corners and in pictures of the walls, daylight and lamps apart (lobby-draw.js)
const SH_LVS = `attribute vec2 luv; attribute vec2 li; varying vec3 vN, vW; varying vec4 vG; void main() { vN = normal; vG = vec4(luv, li); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const SH_LFS = `
varying vec3 vN; varying vec4 vG; uniform sampler2D tL; uniform vec3 uDay, uLamp, uNight; uniform vec4 uX; uniform vec4 uLs[8], uLk[8]; uniform int uNL;
${SH_COVER}
vec2 curve(vec2 e) { return e * (0.62 + 0.50 * smoothstep(vec2(0.08), vec2(1.10), e)); }
vec3 tone(vec3 c) { c *= uX.x; c = clamp(c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0); return mix(1.055 * pow(max(c, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055, c * 12.92, step(c, vec3(0.0031308))); }
void main() {
  float e = 0.35 * length(fwidth(vW)) + 0.0015; if (uX.z > 0.5) { gl_FragColor = vec4(1.0); return; }
  vec3 N = normalize(vN), o = vW + N * 0.002; float dl = 0.0, day = 0.0;
  for (int i = 0; i < 8; i++) { if (i >= uNL) break; vec3 l = uLs[i].xyz - vW; float r2 = dot(l, l), r = sqrt(r2), c = dot(N, l) / r; if (c <= 0.0) continue; l /= r; c = uLk[i].x * c / (r2 + 0.03) * (1.0 - smoothstep(uLk[i].y * 0.7, uLk[i].y, r)) - 0.01; if (c <= 0.0) continue; dl += c * (uK.w > 0.5 ? hidden(o, l, r, uLs[i].w, e, ${SHADE.NC}) : hidden(o, l, r, uLs[i].w, e, 0)); }
  if (uDay.x > 0.01) { float x = vW.x > 6.2 ? 9.1 : 3.2 * clamp(vW.x * 0.5, -1.0, 1.0); vec3 l = vec3(x, 4.0, vW.z) - vW; float r = length(l), c = dot(N, l) / r; if (c > 0.0) day = hidden(o, l / r, r, 1.2, e, ${SHADE.NC}) * (0.55 + 0.45 * c); }
  float t = touching(o); if (dl + day + t < 0.004) { gl_FragColor = vec4(1.0); return; }
  vec2 g = texture2D(tL, vG.xy).ra * vG.zw; g *= g * 4.0; vec2 h = vec2(g.x * (1.0 - day * uK.y), g.y - min(dl, g.y * 0.80) * uK.x), p = curve(g), q = curve(h);
  vec3 a = p.x * uDay + p.y * uLamp + uNight * (0.30 + 0.70 * min(1.3, p.x)), b = (q.x * uDay + q.y * uLamp + uNight * (0.30 + 0.70 * min(1.3, p.x))) * (1.0 - t * uK.z);
  a = tone(a * 0.62); b = tone(b * 0.62); gl_FragColor = vec4(clamp((b + grain(gl_FragCoord.xy) / 255.0) / max(a, vec3(0.02)), 0.0, 1.0), 1.0);
}`;
const shV = n => Array.from({ length: n }, () => new THREE.Vector4());
// The depth of the kept picture (STILL) is one number for a whole point, not one for each of its samples: hence the wide offset. With it the marble under the carpet would count as well,
// so a sample may be darkened only once for each caster. That and where to look at all is in the stencil: first a plain body around the space a shadow can fill (shadeHull) marks what
// lies in it or before it, without drawing anything; then the pieces of the building are drawn only where that mark stands, and count it up by one
function shadeMat(lobby) { // every caster has its own numbers, all share one program
  const u = { uCap: { value: shV((SHADE.NC + SHADE.NS) * 2) }, uNC: { value: 0 }, uBt: { value: new THREE.Vector4() }, uPl: { value: shV(SHADE.NP * 3) }, uNP: { value: 0 }, uBo: { value: new THREE.Vector4() }, uK: { value: new THREE.Vector4() }, uLs: { value: shV(8) }, uLk: { value: shV(8) }, uNL: { value: 0 }, uCell: { value: new THREE.Vector4() } };
  return new THREE.ShaderMaterial({ uniforms: Object.assign(u, lobby ? { tL: { value: LD.tex.light }, uDay: LD.U.uDay, uLamp: LD.U.uLamp, uNight: LD.U.uNight, uX: LD.U.uX } : LK.U), vertexShader: lobby ? SH_LVS : SH_VS, fragmentShader: lobby ? SH_LFS : SH_FS, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3.2, polygonOffsetUnits: -4, stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilZPass: THREE.IncrementStencilOp, stencilRef: 2,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, extensions: { derivatives: true, shaderTextureLOD: true } });
}

const shadeMask = () => new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }', transparent: true, colorWrite: false, depthWrite: false, depthFunc: THREE.GreaterEqualDepth, side: THREE.BackSide, stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp, stencilRef: 2 });

// ---------- what shadows fall on: pieces of the building near by, in one list of corners, each piece with its box ----------
// from: [{ geometry, first corner, corners, extra (kept with the piece) }]. The corners are copied once; which pieces are drawn is a list of numbers for each caster
function* shadeSoup(from, attrs) {
  let w = 0, n = 0; for (const q of from) n += q.n; const out = {}, items = []; for (const [k, z, T] of attrs) out[k] = new T(n * z); let o = 0;
  for (const q of from) { const A = q.geo.attributes, p = A.position.array, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (const [k, z, T] of attrs) { const a = A[k], d = out[k]; if (!a) { if (k === 'luv') d.fill(1, o * z, (o + q.n) * z); continue; } const s = a.itemSize; if (a.array instanceof T && s === z) d.set(a.array.subarray(q.at * z, (q.at + q.n) * z), o * z); else { const m = T === Int8Array && !(a.array instanceof Int8Array) ? 127 : 1; for (let i = 0; i < q.n; i++) for (let j = 0; j < Math.min(z, s); j++) d[(o + i) * z + j] = a.array[(q.at + i) * s + j] * m; } }
    // the side of the carpet is a finger high and looks away from the lamp, but it is baked like the floor: it counts as floor, or a bright line runs through every shadow
    const nm = out.normal; for (let i = 0; i + 2 < q.n; i += 3) { const a = (q.at + i) * 3 + 1, y0 = Math.min(p[a], p[a + 3], p[a + 6]), y1 = Math.max(p[a], p[a + 3], p[a + 6]); if (y1 < 0.06 && y0 > -0.06 && y1 - y0 > 0.001) for (let j = o + i; j < o + i + 3; j++) if (Math.abs(nm[j * 4 + 1]) < 64) { nm[j * 4] = nm[j * 4 + 2] = 0; nm[j * 4 + 1] = 127; } }
    for (let i = q.at * 3; i < (q.at + q.n) * 3; i += 3) for (let k = 0; k < 3; k++) { const v = p[i + k]; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; }
    items.push({ at: o, n: q.n, b, m: q.m, id: q.id }); o += q.n; if ((w += q.n) > 2000) { w = 0; yield; } }
  const at = {}; for (const [k, z, , norm] of attrs) at[k] = new THREE.BufferAttribute(out[k], z, !!norm); return { at, items, n, bytes: attrs.reduce((s, [, z, T]) => s + z * T.BYTES_PER_ELEMENT, 0) * n };
}
const SH_AT = [['position', 3, Float32Array], ['normal', 4, Int8Array, true], ['gi', 4, Uint8Array, true]], SH_LAT = [['position', 3, Float32Array], ['normal', 4, Int8Array, true], ['luv', 2, Float32Array], ['li', 4, Uint8Array, true]];
const SH_NOT = /[lL]amp|[pP]anel\d|wash|strip|Rail|Hand[LR]|Frame$|tap|showerHead|showerGlass|bathShelf|paperRoll|towelRail|Hooks|Switch|Smock|mirror|soffit|crown|beams|Ceil/;   // what gives light itself, what is too thin or too high for a shadow to be seen on it
// It is gathered a little in every picture (all at once it was a stop of a quarter of a second on a slow phone); the shadows come in when it is there. all: a test that wants it now
function shadeGather(k, key, gen, all) {
  const J = SHADE.jobs || (SHADE.jobs = {}), j = J[k] && J[k].key === key ? J[k] : J[k] = { key, it: gen() }, t = performance.now(); for (;;) { const r = j.it.next(); if (r.done) { J[k] = null; return r.value; } if (!all && performance.now() - t > 3) return null; }
}
function* shadeBuild() { // for this library: gallery, rooms, stairs. Called when it is first needed, and again after the building has changed
  const R = { lib, sets: {} }, L = { gal: [], in: [], st: [] };
  for (const m of lib.children) { const u = m.userData; if (!m.isInstancedMesh || u.rep || u.railing || m.material.transparent) continue; const to = L[u.interior ? u.stairs ? 'st' : 'in' : 'gal'], N = m.geometry.attributes.position.count;
    let at = 0; for (const it of u.items || [{ o: u.obj, n: N }]) { if (it.n > 5 && !SH_NOT.test(it.o.id) && it.o.inter !== 'door' && !m.geometry.index) to.push({ geo: m.geometry, at, n: it.n, m, id: it.o.id }); at += it.n; } }
  for (const k in L) R.sets[k] = yield* shadeSoup(L[k].filter(q => q.n > 0), SH_AT);
  for (const k in R.sets) R.sets[k].items = R.sets[k].items.filter(i => Math.max(i.b[3] - i.b[0], i.b[4] - i.b[1], i.b[5] - i.b[2]) > 0.3); return R;
}
function* shadeLobby() { // the lobby's: floors, walls and what stands there, without what is over everybody's head
  const from = []; for (const m of LD.batches.concat(LD.books)) { const mt = m.material; if (mt.transparent || m.userData.leaf || LD.leaves.some(l => l.m === m) || !m.geometry.attributes.li) continue; from.push({ geo: m.geometry, at: 0, n: m.geometry.attributes.position.count, m }); }
  // cut into pieces: runs of triangles that lie close together. Without the small ones (mouldings, feet of furniture): half of the corners, and nobody misses a pale shadow there
  let w = 0; const cut = []; for (const q of from) { const p = q.geo.attributes.position.array; let a = 0, box = null; const put = e => { if (e > a && box && box[1] < 1.4) cut.push({ geo: q.geo, at: a, n: e - a, m: q.m }); a = e; box = null; };
    for (let i = 0; i < q.n; i += 3) { if (++w > 400) { w = 0; yield; } const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let j = i * 3; j < i * 3 + 9; j += 3) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], p[j + k]); b[k + 3] = Math.max(b[k + 3], p[j + k]); } const m = Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]), big = m > 1.6; if (m < 0.2) { put(i); a = i + 3; continue; } if (big) { put(i); box = b; put(i + 3); continue; }
      const u = box && [0, 1, 2].map(k => Math.min(box[k], b[k])).concat([3, 4, 5].map(k => Math.max(box[k], b[k]))); if (u && Math.max(u[3] - u[0], u[4] - u[1], u[5] - u[2]) < 1.6) box = u; else { put(i); box = b; } } put(q.n); }
  return yield* shadeSoup(cut, SH_LAT);
}
// ---------- the lamps ----------
// Of the library's segment, from the layout: a globe with a light, or a panel of a group. K: what a lamp gives straight on at one metre, as the bake has it (measured from its tables)
function shadeLamps() {
  if (SHADE.LAMPS && SHADE.LAMPS.t === TPL) return SHADE.LAMPS.l; const l = [], K = { 0: 4.85, 1: 3.3, 2: 2.45, 3: 4.4 }; for (const q of LK.lamps) if (q.slot >= 0) { const p = eff(q.o, TPL).p; l.push([p[0], p[1], p[2], 0.17, K[q.slot], q.slot, 0]); }
  for (const o of TPL.objects) if (o.type === 'ceilpanel' && o.params.group === 1 && l.length < 8) { const e = eff(o, TPL); l.push([e.p[0], e.p[1], e.p[2], 0.42, 7.2 * e.s[0] * e.s[2] / 0.6, 2, 1]); }
  SHADE.LAMPS = { t: TPL, l }; return l;
}

// ---------- the pieces of a body ----------
// from its joints: hips, neck, then shoulder, elbow, wrist, hip, knee, ankle and toes, left and right. P: numbers three by three
const shJ = new Float32Array(16 * 3), shU = new THREE.Vector3();
function shadeBody(c, P, h, smock) {
  const C = c.cap, at = (i, a, ax, ay, az, ra, b, bx, by, bz, rb) => { C[i * 2].set(P[a] + ax, P[a + 1] + ay, P[a + 2] + az, ra * h); C[i * 2 + 1].set(P[b] + bx, P[b + 1] + by, P[b + 2] + bz, rb * h); }, ux = P[3] - P[0], uy = P[4] - P[1], uz = P[5] - P[2], n = 1 / (Math.hypot(ux, uy, uz) || 1), hx = c.up[0], hy = c.up[1], hz = c.up[2];
  for (let s = 0; s < 2; s++) { const o = 6 + s * 21, S = o, E = o + 3, W = o + 6, H = o + 9, K = o + 12, A = o + 15, T = o + 18;
    at(s, A, 0, -0.032 * h, 0, 0.036, T, 0, 0, 0, 0.026); at(2 + s, K, 0, 0, 0, smock ? 0.105 : 0.060, A, 0, 0, 0, 0.040); at(4 + s, H, 0, 0, 0, smock ? 0.100 : 0.085, K, 0, 0, 0, smock ? 0.105 : 0.060);
    at(10 + s, S, -ux * n * 0.02, -uy * n * 0.02, -uz * n * 0.02, 0.048, E, 0, 0, 0, 0.042); at(12 + s, E, 0, 0, 0, 0.044, W, (P[W] - P[E]) * 0.32, (P[W + 1] - P[E + 1]) * 0.32, (P[W + 2] - P[E + 2]) * 0.32, 0.030); }
  at(6, 0, 0, 0, 0, 0.130, 0, ux * 0.80, uy * 0.80, uz * 0.80, 0.110); for (let k = 0; k < 2; k++) at(7 + k, 3, -ux * n * 0.045, -uy * n * 0.045, -uz * n * 0.045, 0.052, 6 + k * 21, -ux * n * 0.035, -uy * n * 0.035, -uz * n * 0.035, 0.050); at(9, 3, hx * 0.02 * h, hy * 0.02 * h, hz * 0.02 * h, 0.056, 3, hx * 0.15 * h, hy * 0.15 * h, hz * 0.15 * h, 0.098);
  { const N = SHADE.NC, A0 = 21, A1 = 42, k = 0.090; at(N, 15, 0, 0, 0, k, A0, 0, 0, 0, 0.045); at(N + 1, 36, 0, 0, 0, k, A1, 0, 0, 0, 0.045); at(N + 2, 0, 0, 0, 0, 0.140, 0, ux * 0.80, uy * 0.80, uz * 0.80, 0.135); at(N + 3, 6, -ux * n * 0.04, -uy * n * 0.04, -uz * n * 0.04, 0.055, 27, -ux * n * 0.04, -uy * n * 0.04, -uz * n * 0.04, 0.055); at(N + 4, 3, 0, 0, 0, 0.070, 3, hx * 0.14 * h, hy * 0.14 * h, hz * 0.14 * h, 0.098); }     // 15, 36: the hips; 21, 42: the ankles
  c.n = SHADE.NC; let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (let i = 0; i < c.n * 2; i++) { const q = C[i]; x0 = Math.min(x0, q.x - q.w); y0 = Math.min(y0, q.y - q.w); z0 = Math.min(z0, q.z - q.w); x1 = Math.max(x1, q.x + q.w); y1 = Math.max(y1, q.y + q.w); z1 = Math.max(z1, q.z + q.w); }
  c.box = [x0, y0, z0, x1, y1, z1]; c.ball = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0];
  // the slim piece around it: from between the ankles to the head, as thick as it must be
  const a = c.lo, b = c.hi; a.set((P[21] + P[42]) / 2, (P[22] + P[43]) / 2, (P[23] + P[44]) / 2, 0); b.set(P[3] + hx * 0.12 * h, P[4] + hy * 0.12 * h, P[5] + hz * 0.12 * h, 0); for (let i = 0; i < c.n * 2; i++) shadeThick(c, C[i].x, C[i].y, C[i].z, C[i].w);
}
function shadeThick(c, x, y, z, r) { const a = c.lo, b = c.hi, ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, s = Math.max(0, Math.min(1, ((x - a.x) * ux + (y - a.y) * uy + (z - a.z) * uz) / (ux * ux + uy * uy + uz * uz + 1e-9))); a.w = Math.max(a.w, Math.hypot(a.x + ux * s - x, a.y + uy * s - y, a.z + uz * s - z) + r); }
const SH_PART = ['torso', 'head', 'uArm', 'fArm', 'hand', 'thigh', 'shin', 'foot'];
function shadePerson(c, e) { // one of the library's people: the joints are where the parts hang (npc.js, drawPerson)
  const G0 = NPC.group.position, o = e.idx * 16, P = shJ, h = e.p.d.h, part = k => NPC.parts[PI_[k]].instanceMatrix.array, put = (j, a) => { P[j] = a[o + 12] + G0.x; P[j + 1] = a[o + 13] + G0.y; P[j + 2] = a[o + 14]; };
  put(0, part('torso')); const hd = part('head'); put(3, hd); { const l = 1 / (Math.hypot(hd[o + 4], hd[o + 5], hd[o + 6]) || 1); c.up[0] = hd[o + 4] * l; c.up[1] = hd[o + 5] * l; c.up[2] = hd[o + 6] * l; }
  for (let s = 0; s < 2; s++) { const b = 6 + s * 21, S = s ? 'R' : 'L'; put(b, part('uArm' + S)); put(b + 3, part('fArm' + S)); put(b + 6, part('hand' + S)); put(b + 9, part('thigh' + S)); put(b + 12, part('shin' + S)); const f = part('foot' + S); put(b + 15, f); const l = 0.15 * h / (Math.hypot(f[o + 8], f[o + 9], f[o + 10]) || 1), d = 0.042 * h / (Math.hypot(f[o + 4], f[o + 5], f[o + 6]) || 1); for (let k = 0; k < 3; k++) P[b + 18 + k] = P[b + 15 + k] - f[o + 8 + k] * l - f[o + 4 + k] * d; }
  shadeBody(c, P, h, npcLook(e.p).smock || npcLook(e.p).skirt); c.np = 0;
  const bk = part('book'); if (bk[o] || bk[o + 1] || bk[o + 2]) { shadePlate(c, bk[o + 12] + G0.x + bk[o + 4] * 0.02, bk[o + 13] + G0.y + bk[o + 5] * 0.02, bk[o + 14] + bk[o + 6] * 0.02, bk, o, 0.215, 0.155); }
  else { const b = part('cbook'); if (b[o] || b[o + 1] || b[o + 2]) { const [x, y, z] = CBOOK, w = GEO.BOOK; shadePlateM(c, b, o, x, y, z, G0, w); } }
  shadeThrown(c, e);
}
// a book somebody has thrown is a loose book as soon as it leaves the hand (ragdraw.js): while it is in the air its shadow is still made with the thrower's, one flat piece for each of its halves.
// Not once it lies (it has its dark edge then, carry.js), nor far off or below the floor of its thrower (over the railing)
function shadeThrown(c, e) {
  if (typeof NB === 'undefined' || !overlay) return;
  for (const b of NB.out) {
    if (b.p.key !== e.p.key || b.p.i !== e.p.i || !b.c || !b.c.K) continue; const t = thrownSec(b); if (!(t >= 0 && t < b.c.K.t)) continue;
    const s = thrownState(b, t), o = overlay.matrixWorld.elements, gx = s[0] + o[12], gy = s[1] + o[13], gz = s[2] + o[14]; if (gy < c.box[1] - 0.15 || Math.hypot(gx - c.ball[0], gz - c.ball[2]) > 3.5) continue;
    const R = RAG.mat([s[3], s[4], s[5], s[6]], _shR), th = s[7], hw = RAG.W / 2, hl = RAG.L / 2;
    for (const a of th > 0.3 ? [0, th] : [0]) { if (c.np >= SHADE.NP) return; const i = c.np++ * 3, k = Math.cos(a), n = Math.sin(a), ux = R[0] * k + R[1] * n, uy = R[3] * k + R[4] * n, uz = R[6] * k + R[7] * n, x = gx + ux * hw, y = gy + uy * hw, z = gz + uz * hw;
      c.pl[i].set(x, y, z, 0); c.pl[i + 1].set(ux, uy, uz, hw); c.pl[i + 2].set(R[2], R[5], R[8], hl); shadeGrow(c, x, y, z, Math.hypot(hw, hl)); }
  }
}
const _shR = new Float64Array(9);
function shadePlate(c, x, y, z, m, o, hw, hh) { // a flat thing: x across, y up in the frame m
  if (c.np >= SHADE.NP) return; const i = c.np++ * 3, la = 1 / (Math.hypot(m[o], m[o + 1], m[o + 2]) || 1), lb = 1 / (Math.hypot(m[o + 4], m[o + 5], m[o + 6]) || 1); c.pl[i].set(x, y, z, 0); c.pl[i + 1].set(m[o] * la, m[o + 1] * la, m[o + 2] * la, hw); c.pl[i + 2].set(m[o + 4] * lb, m[o + 5] * lb, m[o + 6] * lb, hh); shadeGrow(c, x, y, z, Math.hypot(hw, hh));
}
function shadePlateM(c, m, o, x, y, z, G0, w) { // the closed book in a hand (HANDB): across along -z of the hand, up along its -y
  if (c.np >= SHADE.NP) return; const i = c.np++ * 3, X = m[o] * x + m[o + 4] * y + m[o + 8] * z + m[o + 12] + G0.x, Y = m[o + 1] * x + m[o + 5] * y + m[o + 9] * z + m[o + 13] + G0.y, Z = m[o + 2] * x + m[o + 6] * y + m[o + 10] * z + m[o + 14], la = 1 / (Math.hypot(m[o + 4], m[o + 5], m[o + 6]) || 1), lb = 1 / (Math.hypot(m[o + 8], m[o + 9], m[o + 10]) || 1);
  c.pl[i].set(X, Y, Z, 0); c.pl[i + 1].set(m[o + 4] * la, m[o + 5] * la, m[o + 6] * la, w.W / 2); c.pl[i + 2].set(m[o + 8] * lb, m[o + 9] * lb, m[o + 10] * lb, w.L / 2); shadeGrow(c, X, Y, Z, 0.22);
}
function shadeGrow(c, x, y, z, r) { const b = c.box; shadeThick(c, x, y, z, r); b[0] = Math.min(b[0], x - r); b[1] = Math.min(b[1], y - r); b[2] = Math.min(b[2], z - r); b[3] = Math.max(b[3], x + r); b[4] = Math.max(b[4], y + r); b[5] = Math.max(b[5], z + r); }

// ---------- one's own figure: nobody sees it here, but it throws a shadow. It moves as the figures of the lobby do (lobby-body.js) ----------
const SHME = { b: null, d: null, M: null, ch: null, on: -1, t: 0 };
function shadeMeMake() { if (!SHME.b) { const p = { h: 1.72, w: 1, seed: 77, look: { fem: 0 } }; SHME.d = npcDims(p); Object.defineProperty(SHME.d, 'sk', { value: 1 }); SHME.b = LBODY.make(SHME.d, 77); SHME.M = Array.from({ length: 14 }, () => new THREE.Matrix4()); SHME.ch = new THREE.Matrix4(); } }
function shadeMe(c, lob) { // lob: in the lobby (lobMe, lobby-move.js)
  if (typeof LBODY === 'undefined') return false; shadeMeMake();
  const now = performance.now(), dt = SHME.lob === lob ? Math.min(0.5, (now - SHME.t) / 1000) : 0, m = st, v = pl, air = !pl.ground && Math.abs(pl.vy) > 0.4; SHME.t = now; SHME.lob = lob;
  const key = lob ? '' : [m.x, m.y, m.z, m.yaw, m.pitch, pl.eye, CARRY.list.length].join(); if (key !== SHME.key || SHME.c !== c) { SHME.key = key; SHME.c = c; SHME.since = now; } else if (key && now - SHME.since > 2500) return true;     // standing still for a while: it rests, so that nothing has to be drawn again (STILL)
  const keep = LBODY.env.foot, kg = LBODY.env.ground; if (!lob) { LBODY.env.ground = () => m.y; LBODY.env.foot = (x, z, y, X, Z, o) => { o[0] = x; o[1] = m.y; o[2] = z; return o; }; }
  let q; try { q = LBODY.pose(SHME.b, lob ? lobMe() : { x: m.x, y: m.y, z: m.z, yaw: m.yaw, pitch: m.pitch, vx: v.vx || 0, vz: v.vz || 0, vy: v.vy || 0, air, crouch: !!pl.crouch }, window.__shadeStill ? 0 : dt); } finally { LBODY.env.foot = keep; LBODY.env.ground = kg; }
  LBODY.fk(q, SHME.d, SHME.M, SHME.ch, 0, 0, 0); shadeJoints(c, SHME.M, SHME.d.h, true, 0, 0, 0, SHME.d.shX * 0.17); c.np = 0;
  if (typeof CARRY !== 'undefined' && CARRY.list.length) { // the pile of books on the left arm, or the one in the right hand
    const M = SHME.M, W = M[CARRY.list.length > 1 ? 4 : 7].elements, R = M[0].elements, n = Math.min(12, CARRY.list.length); shadePlate(c, W[12] - R[8] * 0.10, W[13] + 0.03 + n * 0.018, W[14] - R[10] * 0.10, R, 0, 0.125, 0.02 * n); if (c.np < SHADE.NP) shadePlate(c, W[12] - R[8] * 0.10, W[13] + 0.03 + n * 0.036, W[14] - R[10] * 0.10, [R[0], R[1], R[2], 0, R[8], R[9], R[10], 0], 0, 0.125, 0.17); }
  return true;
}
function shadeJoints(c, M, h, smock, ox, oy, oz, inw) { // the joints as LBODY.fk and drawPerson name them
  const P = shJ, put = (j, m) => { const e = m.elements; P[j] = e[12] + ox; P[j + 1] = e[13] + oy; P[j + 2] = e[14] + oz; }; put(0, M[0]); put(3, M[1]); const u = M[1].elements; c.up[0] = u[4]; c.up[1] = u[5]; c.up[2] = u[6];
  for (let s = 0; s < 2; s++) { const b = 6 + s * 21, a = 2 + s * 3, l = 8 + s * 3; for (let k = 0; k < 3; k++) { put(b + k * 3, M[a + k]); put(b + 9 + k * 3, M[l + k]); } const e = M[l + 2].elements; for (let k = 0; k < 3; k++) P[b + 18 + k] = P[b + 15 + k] - e[8 + k] * 0.15 * h - e[4 + k] * 0.042 * h; const r = M[0].elements, g = (s ? -1 : 1) * inw; for (const j of [b, b + 3]) for (let k = 0; k < 3; k++) P[j + k] += r[k] * g; }
  shadeBody(c, P, h, smock);
}

// ---------- every picture ----------
function shadeCaster(lobby) { // one that throws a shadow: its numbers, and what it is drawn with
  const c = { id: null, w: 0, cap: null, pl: null, n: 0, np: 0, up: [0, 1, 0], box: [0, 0, 0, 0, 0, 0], ball: [0, 0, 0, 0], reach: [0, 0, 0, 0, 0, 0], hull: [], out: [], lo: new THREE.Vector4(), hi: new THREE.Vector4(), lobby, parts: [] }, mat = shadeMat(lobby); c.mat = mat; c.i = SHADE.casters.length + 1; mat.stencilRef = 2 * c.i;
  const g = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(new Float32Array(3600), 3), m = c.mask = new THREE.Mesh(g, shadeMask()); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', at); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); m.material.stencilRef = 2 * c.i; m.frustumCulled = false; m.matrixAutoUpdate = false; m.raycast = () => { }; m.renderOrder = 1 + c.i * 0.01; m.userData.c = c; m.onBeforeRender = shadeBefore; m.onAfterRender = shadeAfter; m.visible = false; (lobby ? SHADE.lg : SHADE.g).add(m); c.U = mat.uniforms; c.cap = c.U.uCap.value; c.pl = c.U.uPl.value; return c;
}
const shadeHide = c => { c.mask.visible = false; for (const q of c.parts) q.m.visible = false; if (c.rail) for (const m of c.rail.values()) m.visible = false; };
const _shB = typeof THREE !== 'undefined' ? { v: new THREE.Vector4(), m: new THREE.Matrix4(), f: new THREE.Frustum(), b: new THREE.Box3(), s: new THREE.Vector4(), c: new THREE.Vector4(), vp: new THREE.Vector4(), q: [] } : {};
// only the part of the screen where it can be: worked out for whichever camera draws (a mirror's, too)
function shadeBefore(r, sc, cam) {
  const R = this.userData.c.hull, M = _shB.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), t = r.getRenderTarget(), v = t ? _shB.vp.copy(t.viewport) : r.getCurrentViewport(_shB.vp); let x0 = 1, y0 = 1, x1 = -1, y1 = -1; const Q = _shB.q, W = 0.05, put = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }; let n = 0, back = false; for (let i = 0; i < R.length; i += 3) { const p = _shB.v.set(R[i], R[i + 1], R[i + 2], 1).applyMatrix4(M); Q[n++] = p.x; Q[n++] = p.y; Q[n++] = p.w; if (p.w >= W) put(p.x / p.w, p.y / p.w); else back = true; }
  if (back) for (let i = 0; i < n; i += 3) if (Q[i + 2] >= W) for (let j = 0; j < n; j += 3) if (Q[j + 2] < W) { const t = (Q[i + 2] - W) / (Q[i + 2] - Q[j + 2]); put((Q[i] + (Q[j] - Q[i]) * t) / W, (Q[i + 1] + (Q[j + 1] - Q[i + 1]) * t) / W); }     // (a body that is partly behind the eye: where its lines meet the plane just before it)
  const c = u => Math.max(-1, Math.min(1, u)), a = Math.floor((c(x0) * 0.5 + 0.5) * v.z), b = Math.floor((c(y0) * 0.5 + 0.5) * v.w), A = Math.ceil((c(x1) * 0.5 + 0.5) * v.z), B = Math.ceil((c(y1) * 0.5 + 0.5) * v.w); let X = v.x + a, Y = v.y + b, w = Math.max(0, A - a), h = Math.max(0, B - b); const s = shadeCut(r, t); if (s) { const X1 = Math.min(X + w, s.x + s.z), Y1 = Math.min(Y + h, s.y + s.w); X = Math.max(X, s.x); Y = Math.max(Y, s.y); w = Math.max(0, X1 - X); h = Math.max(0, Y1 - Y); }
  r.state.setScissorTest(true); r.state.scissor(_shB.s.set(X, Y, w, h)); if (this !== this.userData.c.mask) SHADE.px = (SHADE.px || 0) + w * h;
}
// the cut that is in force already (the lobby's mirror draws into its own part of the screen), and back to it
function shadeCut(r, t) { if (t) return t.scissorTest ? _shB.c.copy(t.scissor) : null; return r.getScissorTest() ? r.getScissor(_shB.c).multiplyScalar(r.getPixelRatio()).floor() : null; }
function shadeAfter(r) { const s = shadeCut(r, r.getRenderTarget()); if (s) r.state.scissor(s); r.state.setScissorTest(!!s); }
function shadePart(c, i, soup) { // the drawing of one set of pieces for one caster
  let q = c.parts[i]; if (!q) { const g = new THREE.BufferGeometry(), m = new THREE.Mesh(g, c.mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.raycast = () => { }; m.renderOrder = 1.005 + c.i * 0.01; m.userData.c = c; m.onBeforeRender = shadeBefore; m.onAfterRender = shadeAfter; q = c.parts[i] = { m, g, soup: null, key: '' }; }
  if (q.soup !== soup) { q.soup = soup; q.key = ''; for (const k of Object.keys(q.g.attributes)) q.g.deleteAttribute(k); for (const k in soup.at) q.g.setAttribute(k, soup.at[k]); q.g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); }
  return q;
}
function shadeFill(q, soup, box, shown) { // which pieces can the shadow reach?
  let n = 0, key = ''; const L = SHADE.tmp || (SHADE.tmp = []); L.length = 0; for (let i = 0; i < soup.items.length; i++) { const s = soup.items[i], b = s.b; if (b[0] > box[3] || b[3] < box[0] || b[1] > box[4] || b[4] < box[1] || b[2] > box[5] || b[5] < box[2] || (shown && !shown(s))) continue; L.push(s); n += s.n; key += i + ','; }
  if (key !== q.key) { q.key = key; let ix = q.g.index; if (!ix || ix.array.length < n) { ix = new THREE.BufferAttribute(new Uint32Array(Math.max(1536, Math.ceil(n * 1.5))), 1); ix.setUsage(THREE.DynamicDrawUsage); q.g.setIndex(ix); } const a = ix.array; let o = 0; for (const s of L) for (let j = 0; j < s.n; j++) a[o++] = s.at + j; ix.updateRange.count = n; ix.needsUpdate = true; q.g.setDrawRange(0, n); } q.n = n; q.m.visible = n > 0; return n;
}
// how far a shadow goes. For each lamp the outline on the ground of the body and of its picture there, soft edge and all, and over it an upright body as high as the caster: everything
// that can be in the shade is in it, also a wall in between. c.hull: its corners, c.reach: the box around all of them, and its faces for the mask
const _shP = [];
function shadeReach(c, lamps, y0, day) {
  const b = c.box, r = c.reach, y1 = b[4] + 0.06, yb = y0 - 0.06, H = Math.max(b[4] - y0, 0.05), a = c.mask.geometry.attributes.position, A = a.array, hull = c.hull; let n = 0, moved = false; hull.length = 0; const v = (x, y, z) => { if (Math.abs(A[n] - x) + Math.abs(A[n + 1] - y) + Math.abs(A[n + 2] - z) > 1e-4) { moved = true; A[n] = x; A[n + 1] = y; A[n + 2] = z; } n += 3; };
  r[0] = r[2] = 1e9; r[3] = r[5] = -1e9; r[1] = yb; r[4] = y1;
  const go = (x, y, z, R, most) => {
    const P = _shP, up = y - b[4]; P.length = 0; const k = up > 0.12 ? Math.min(12, H / up) : 12; for (const X of [b[0], b[3]]) for (const Z of [b[2], b[5]]) { for (const e of [-0.5, 0.5]) P.push([X + e, Z + e, X + e, Z + e], [X + e, Z - e, X + e, Z - e]); const dx = X - x, dz = Z - z, l = Math.hypot(dx, dz), m = most ? Math.max(0.2, most - l) : 9, f = l * k > m ? m / (l * k) : 1, w = Math.min(2, R * k * f * Math.hypot(l, up) / Math.max(up, 0.3)); for (const e of [-w, w]) for (const g of [-w, w]) P.push([X + dx * k * f + e, Z + dz * k * f + g, X + Math.sign(e) * 0.1, Z + Math.sign(g) * 0.1]); }
    P.sort((p, q) => p[0] - q[0] || p[1] - q[1]); const L = [], turn = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]); for (const p of P) { while (L.length > 1 && turn(L[L.length - 2], L[L.length - 1], p) <= 0) L.pop(); L.push(p); } const lo = L.length + 1; for (let i = P.length - 2; i >= 0; i--) { const p = P[i]; while (L.length >= lo && turn(L[L.length - 2], L[L.length - 1], p) <= 0) L.pop(); L.push(p); } L.pop();
    const N = L.length; if (n + N * 36 > A.length) return; c.out = L; for (let i = 0; i < N; i++) { const p = L[i], q = L[(i + 1) % N]; hull.push(p[0], yb, p[1]); if (!c.me) hull.push(p[2], y1, p[3]); else { const d = Math.hypot(p[0] - p[2], p[1] - p[3]), q = d > 0.05 ? Math.min(1, 0.35 / d) : 0; hull.push(p[2] + (p[0] - p[2]) * q, y1 + (yb - y1) * Math.max(q, d > 0.05 ? 0 : 0.6), p[3] + (p[1] - p[3]) * q); }     // (one's own: the eye is inside; what is nearer than a hand's breadth is no wall)
      r[0] = Math.min(r[0], p[0]); r[3] = Math.max(r[3], p[0]); r[2] = Math.min(r[2], p[1]); r[5] = Math.max(r[5], p[1]);
      v(p[0], yb, p[1]); v(q[0], y1, q[1]); v(q[0], yb, q[1]); v(p[0], yb, p[1]); v(p[0], y1, p[1]); v(q[0], y1, q[1]); if (i > 1) { const o = L[0], m = L[i - 1]; v(o[0], y1, o[1]); v(p[0], y1, p[1]); v(m[0], y1, m[1]); v(o[0], yb, o[1]); v(m[0], yb, m[1]); v(p[0], yb, p[1]); } }
  };
  for (const l of lamps) go(l[0], l[1], l[2], l[3], l[4]); if (day) for (const d of day) go(d[0], d[1], d[2], d[3]); if (moved || c.mask.geometry.drawRange.count !== n / 3) { a.updateRange.count = n; a.needsUpdate = true; c.mask.geometry.setDrawRange(0, n / 3); } c.mask.visible = true; return r;
}
function shadeBlob(e, w) { // the patch under somebody's feet gives way to the shadow
  const k = Math.max(0.02, 1 - w), was = e.shk || 1; if (Math.abs(k - was) < 0.01 && !(k === 1 && was !== 1)) return; e.shk = k; if (!NPC.parts) return; const a = NPC.parts[PI_.shadow].instanceMatrix.array, o = e.idx * 16; for (const i of [0, 2, 8, 10]) a[o + i] *= k / was; e.fresh = true;
}
const shadeSpot = f => { const k = (f.uk == null ? 1 : f.uk) * (1 - (f.shw || 0)); f.under.scale.set(Math.max(k, 0.001), 1, Math.max(k, 0.001)); };
function shadeSlots(want, lobby, dt) { // who has a place: whoever had one keeps it while it fades
  const L = SHADE.casters; for (const c of L) c.want = 0; for (const [id, w, get] of want) { let c = L.find(q => q.id === id && q.lobby === lobby); if (!c) { c = L.find(q => q.id == null && q.lobby === lobby); if (!c) { if (L.filter(q => q.lobby === lobby).length >= SHADE.MAX + 2) continue;     // (all near by, and oneself)
      L.push(c = shadeCaster(lobby)); } c.id = id; c.w = SHADE.jump ? w : 0; } c.want = w; c.get = get; }
  const s = SHADE.jump ? 1 : Math.min(1, dt / 0.35); for (const c of L) { if (c.id == null) continue; c.w += Math.max(-s, Math.min(s, c.want - c.w)); if (c.w <= 0.002 && !c.want) { c.id = null; c.w = 0; shadeHide(c); } }
}
function shadeUniforms(c) {
  const U = c.U; U.uNC.value = c.n; U.uNP.value = c.np; U.uBo.value.copy(c.lo); U.uBt.value.copy(c.hi); U.uK.value.set(0.96 * c.w, 0.85 * c.w, SHADE.noTouch ? 0 : c.w, 0);
  let s = c.w; for (let i = 0; i < c.n * 2; i++) { const q = c.cap[i]; s = s * 1.37 + q.x + q.y * 3 + q.z * 7; } for (let i = 0; i < c.np * 3; i++) { const q = c.pl[i]; s = s * 1.37 + q.x + q.y * 3 + q.z * 7; } c.mat.opacity = s;     // (nothing reads the opacity but STILL, which sees by it that something has moved)
}
const shadeSee = c => { for (const p of _shB.f.planes) { let out = true; for (let i = 0; i < c.hull.length && out; i += 3) if (p.normal.x * c.hull[i] + p.normal.y * c.hull[i + 1] + p.normal.z * c.hull[i + 2] + p.constant > 0) out = false; if (out) return false; } return true; };
const shadeLook = cam => { cam.updateMatrixWorld(); _shB.f.setFromProjectionMatrix(_shB.m.multiplyMatrices(cam.projectionMatrix, _shB.m.copy(cam.matrixWorld).invert())); };
// the library, after the people have been placed (world.js, render)
function shadeTick() {
  const now = performance.now(), dt = Math.min(0.2, (now - (SHADE.t || now)) / 1000); SHADE.t = now; shadeThinTick(dt); const on = SHADE.soft && SHADE.stand && SHADE.made[0] !== 1; if (!lib || !NPC.parts || ed.on || !on && !SHADE.casters.some(c => !c.lobby && c.id != null)) { SHADE.jump = false; if (SHADE.g) SHADE.g.visible = false; return; }
  if (!SHADE.g) { SHADE.g = new THREE.Group(); SHADE.g.matrixAutoUpdate = false; } if (SHADE.g.parent !== scene) scene.add(SHADE.g); if (SHADE.rc && SHADE.rc.lib !== lib) { SHADE.rc = null; for (const c of SHADE.casters) if (!c.lobby) { for (const q of c.parts) { q.g.dispose(); q.soup = null; q.m.visible = false; } if (c.rail) { for (const m of c.rail.values()) { m.geometry.dispose(); SHADE.g.remove(m); } c.rail = null; } } }
  if (!SHADE.rc && !(SHADE.rc = shadeGather('library', lib, shadeBuild, SHADE.jump || window.__shadeStill))) { SHADE.g.visible = false; return; } SHADE.g.visible = true; SHADE.px = 0;
  const want = [], z = LENS.k, [n0, f0] = SHADE.FAR, far = f0 * z, L = SHADE.near || (SHADE.near = []); L.length = 0; if (on) for (const e of NPC.list || []) if (e.posed && e.d3 < far * far && e.near) L.push(e); L.sort((a, b) => a.d3 - b.d3);
  const me = on && !(st.fly || pl.falling || pose || LK.view || (SAFE.on && SHADE.pick.soft !== true)); if (me) want.push(['me', 1, c => shadeMe(c, false)]);
  const last = L.length > SHADE.MAX ? Math.sqrt(L[SHADE.MAX].d3) : 1e9; for (let i = 0; i < Math.min(SHADE.MAX, L.length); i++) { const e = L[i], d = Math.sqrt(e.d3), w = Math.min(1, Math.max(0, (far - d) / ((f0 - n0) * z)), Math.max(0, (last - d) / 0.8)); if (w > 0) want.push([e, w, c => { shadePerson(c, e); return true; }]); }
  shadeSlots(want, false, dt); SHADE.jump = false; for (const c of SHADE.casters) { c.me = c.id === 'me' || c.id === 'lob me'; c.far = typeof c.id === 'object' && c.id && c.id.d3 > 36 * z * z; } for (const e of NPC.list || []) if (e.shw) e.shs = 0; shadeLook(camera); let n = 0;
  for (const c of SHADE.casters) { if (c.lobby) { shadeHide(c); continue; } if (c.id == null) continue; if (typeof c.id === 'object') { if (!c.id.posed) { c.id = null; shadeHide(c); continue; } } if (!c.get(c)) { shadeHide(c); continue; }
    if (typeof c.id === 'object') { c.id.shs = 1; c.id.shw = c.w; shadeBlob(c.id, c.w); } n += shadeDraw(c) ? 1 : 0; }
  for (const e of NPC.list || []) if (e.shw && !e.shs) { e.shw = 0; shadeBlob(e, 0); } SHADE.drawn = n; SHADE.ms = performance.now() - now;
}
function shadeDraw(c) { // where it stands: segment, floor, side; which lamps; which pieces of the building
  const x = c.ball[0], y = c.box[1], zz = c.ball[2], S = G.segLen, H = G.floorH, side = zz > 0 ? 1 : 0, sg = side ? -1 : 1, fi = Math.floor((y + 0.35) / H), si = Math.floor(x / S), X = side ? S - (x - si * S) : x - si * S, room = -Math.abs(zz) < -wallZ() - 0.05, all = shadeLamps(), W = [], U = c.U; let nl = 0;
  const y0 = y - fi * H < 1.1 ? fi * H : y, bed = X > 1.5 && Math.abs(zz) < 29.05;
  for (const l of all) { if (!(LK.U.uLampC.value[l[5]].x > 0.004)) continue; U.uLs.value[nl].set(l[0], l[1], l[2], l[3]); U.uLk.value[nl].set(l[4], l[5], l[6], 0); nl++; if (l[5] === 0 ? Math.abs(zz) > wallZ() + 0.9 : !room && Math.abs(zz) < wallZ() - 0.9 || (l[5] === 1) !== (X < 1.5)) continue; if (l[5] === 3 && bed || l[5] === 2 && room && !bed && X > 1.5) continue;
    const lx = l[5] === 0 && X > S / 2 ? l[0] + S : l[0], wx = si * S + (side ? S - lx : lx); if (Math.hypot(wx - x, l[2] * sg - zz) < 14) W.push([wx, l[1] + fi * H, l[2] * sg, l[3]]); }
  U.uNL.value = nl; const dy = LK.U.uDay.value.x > 0.01 && !room; if (!W.length && !dy) W.push([x, y0 + 3.9, zz, 0.1]); shadeReach(c, W, y0, dy ? [[(c.box[0] + c.box[3]) / 2, fi * H + LK.U.uStrip.value.y, sg * -(LK.U.uStrip.value.x + 0.9), SHADE.DAYR]] : null); shadeUniforms(c); const r = c.reach; if (!shadeSee(c)) { shadeHide(c); return false; }
  let k = 0; const put = (soup, s, f) => { const q = shadePart(c, k, soup), M = cellMatrix(s, f, side), a = s * S, bx = side ? [a + S - r[3], r[1] - f * H, r[2], a + S - r[0], r[4] - f * H, r[5]] : [r[0] - a, r[1] - f * H, r[2], r[3] - a, r[4] - f * H, r[5]]; if (side) { bx[2] = -r[5]; bx[5] = -r[2]; }
    if (!shadeFill(q, soup, bx, i => { const j = meshCell(i.m, s, f, side); if (j < 0 || j >= i.m.instanceMatrix.count) return false; const t = i.m.instanceMatrix.array, o = j * 16; return Math.abs(t[o] - (side ? -1 : 1)) < 1e-6 && Math.abs(t[o + 5] - 1) < 1e-6 && Math.abs(t[o + 12] - M.elements[12]) < 0.01; })) return; q.m.matrix.copy(M); q.m.matrixWorldNeedsUpdate = true; if (q.m.parent !== SHADE.g) SHADE.g.add(q.m); k++; };
  const R = SHADE.rc.sets; for (let s = Math.floor((r[0]) / S); s <= Math.floor(r[3] / S); s++) { const deep = Math.abs(zz) - wallZ(), door = Math.abs(deep) < 0.9 && X > 0.1 && X < 3; if (deep < 0 || door) put(R.gal, s, fi); if ((deep > 0 || door) && s === si) { if (X > 1.5) put(R.in, s, fi); if (X < 1.5) for (let f = fi - 1; f <= fi + 1; f++) put(R.st, s, f); } }     // a wall in between: what is behind it has another lamp
  for (; k < c.parts.length; k++) c.parts[k].m.visible = false; shadeRail(c, r, fi, side, si); return true;
}
// the railing is not in the list of pieces: it is drawn piece by piece around the player (REP). Those within reach, from the same shapes
function shadeRail(c, r, fi, side, si) {
  const L = c.rail || (c.rail = new Map()), z = side ? railZ() : -railZ(), near = r[2] < z + 0.2 && r[5] > z - 0.2 && !ROOM.out && !SHADE.noRail && !c.far; for (const q of L.values()) q.visible = false; if (!near) return; let x0 = 1e9, x1 = -1e9; const O = c.out; for (let i = 0; i < O.length; i++) { const p = O[i], q = O[(i + 1) % O.length], u = Math.abs(p[1] - z) < 0.2 ? 0 : (z - p[1]) / (q[1] - p[1]); if (u >= 0 && u <= 1) { const x = p[0] + (q[0] - p[0]) * u; x0 = Math.min(x0, x); x1 = Math.max(x1, x); } } if (x1 < x0) return; x0 -= 0.12; x1 += 0.12; c.U.uCell.value.set(si * G.segLen + (side ? G.segLen : 0), fi * G.floorH, side ? -1 : 1, 0);
  for (const q of REP.list) { if (!q.railing || !q.mesh.count || q.geo.attributes.position.count > 800) continue;     /* (the round balusters and the posts have thousands of corners: their thin faces are not worth that) */ const a = q.mesh.instanceMatrix.array, y = fi * G.floorH; let m = L.get(q), n = 0; for (let i = 0; i < q.mesh.count && n < 24; i++) { const o = i * 16, x = a[o + 12]; if (Math.abs(a[o + 13] - y) > 0.01 || a[o + 14] !== 0 || a[o] !== (side ? -1 : 1)) continue; const X = x + a[o + 11]; if (X < x0 - q.repeat.dx * 0.5 || X > x1 + q.repeat.dx * 0.5) continue;
      if (!m) { const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) g.setAttribute(k, q.geo.attributes[k]); if (q.geo.index) g.setIndex(q.geo.index); m = new THREE.InstancedMesh(g, c.mat, 24); m.frustumCulled = false; m.renderOrder = 1.005 + c.i * 0.01; m.raycast = () => { }; m.userData.c = c; m.onBeforeRender = shadeBefore; m.onAfterRender = shadeAfter; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); L.set(q, m); SHADE.g.add(m); }
      m.instanceMatrix.array.set(a.subarray(o, o + 16), n++ * 16); } if (m) { m.count = n; m.visible = n > 0; m.instanceMatrix.updateRange.count = n * 16; m.instanceMatrix.needsUpdate = true; } }
}
// Books that lie about get none from here: each has its own dark edge (shadeMesh, carry.js), and two would be one too many. A book in flight from somebody's hand throws one with the thrower (shadeThrown)
// the lobby, before it is drawn (lobby.js, lobDraw)
function shadeLob() {
  const now = performance.now(), dt = Math.min(0.2, (now - (SHADE.lt || now)) / 1000); SHADE.lt = now; shadeThinTick(dt); if (!LD.scene || !LD.tex.light) return; if (SHADE.soft && !SHADE.made[1] && LOB.built && !START.hold3D) shadeReady(); const on = SHADE.soft && SHADE.made[1] === 2; if (!on && !SHADE.casters.some(c => c.lobby && c.id != null)) { SHADE.jump = false; if (SHADE.lg) SHADE.lg.visible = false; return; }
  if (!SHADE.lg) { SHADE.lg = new THREE.Group(); SHADE.lg.matrixAutoUpdate = false; } if (SHADE.lg.parent !== LD.scene) LD.scene.add(SHADE.lg); SHADE.lg.visible = true; const key = shadeLobKey(); if (key !== SHADE.lk) { SHADE.lk = key; for (const c of SHADE.casters) if (c.lobby) for (const q of c.parts) { q.g.dispose(); q.soup = null; } SHADE.lrc = null; }
  if (!SHADE.lrc && !(SHADE.lrc = shadeGather('lobby', key, shadeLobby, SHADE.jump || window.__shadeStill))) { SHADE.lg.visible = false; LOB.bust++; return; }
  const cam = LD.cam, want = on ? [['lob me', 1, c => shadeMe(c, true)]] : [], L = !on ? [] : LOBPEOPLE.list.filter(f => f.m.visible && f !== MIR.f && f.x != null).map(f => [Math.hypot(f.x - cam.position.x, f.z - cam.position.z), f]).sort((a, b) => a[0] - b[0]), last = L.length > SHADE.LMAX ? L[SHADE.LMAX][0] : 1e9;     // (the nearest three, and as the plainer body without arms: its many lamps blur the shadows anyway, and with all pieces six people cost a quarter of the picture)
  for (const [d, f] of L.slice(0, SHADE.LMAX)) { const w = Math.min(1, Math.max(0, (last - d) / 0.8)); if (w > 0) want.push([f, w, c => { if (!SHME.fm) { SHME.fm = Array.from({ length: 14 }, () => new THREE.Matrix4()); SHME.fc = new THREE.Matrix4(); } LBODY.fk(f.b.p, f.p.d, SHME.fm, SHME.fc, 0, 0, 0); shadeJoints(c, SHME.fm, f.p.d.h, true, 0, 0, 0, f.p.d.shX * 0.17); c.np = 0; return true; }]); }
  shadeSlots(want, true, dt); SHADE.jump = false; for (const c of SHADE.casters) if (c.lobby) { c.me = c.id === 'lob me'; } for (const f of LOBPEOPLE.list) if (f.shw) f.shs = 0; let n = 0, live = false; shadeLook(cam); const lamps = LD.B.lamps.filter(l => !l.strip && !l.spot), day = LD.U.uDay.value.x > 0.01, soup = SHADE.lrc;
  for (const c of SHADE.casters) { if (!c.lobby || c.id == null) { if (c.lobby) shadeHide(c); continue; } if (c.w !== c.want) live = true; c.get(c); if (typeof c.id === 'object') { const f = c.id; f.shs = 1; if (f.shw !== c.w) { f.shw = c.w; shadeSpot(f); } else shadeSpot(f); }
    // the two lamps that give this one the most light; the third has none left, and the second one counts only when it is nearly as strong as the first, so none of them comes or goes at once. Each counts for more than its share: among twelve lamps a true shadow could hardly be seen. far: beyond that its light is lost among the others'
    const [x, , z] = c.ball, W = lamps.map(l => [l.power / ((l.x - x) ** 2 + (l.y - 1) ** 2 + (l.z - z) ** 2), l]).sort((a, b) => b[0] - a[0]), rest = W.length > 2 ? W[2][0] : 0, U = c.U, R = []; let k = 0; for (const [e, l] of W.slice(0, 2)) { const far = 3.6 * Math.sqrt(l.power), much = Math.min(1, (e - rest) / (0.22 * e)) * Math.max(0, Math.min(1, (e / W[0][0] - 0.40) / 0.45)); if (much < 0.02 || (l.x > 6.2) !== (x > 6.2) || Math.hypot(l.x - x, l.z - z) > far) continue; const r = Math.max(l.r, 0.13); U.uLs.value[k].set(l.x, l.y, l.z, r); U.uLk.value[k].set(0.95 * 3.6 * l.power * much, far, 0, 0); k++; R.push([l.x, l.y, l.z, r, far]); } U.uNL.value = k;
    shadeReach(c, R, Math.min(0, c.box[1]), day ? [[x > 6.2 ? 9.1 : 3.2 * Math.max(-1, Math.min(1, x * 0.5)), 4, z, 1.2]] : null); shadeUniforms(c); U.uK.value.w = c.me ? 0 : 1; if (!shadeSee(c) && !MIR.rect) { shadeHide(c); continue; } const q = shadePart(c, 0, soup); if (!q.m.parent) SHADE.lg.add(q.m); if (shadeFill(q, soup, c.reach)) n++; }
  for (const f of LOBPEOPLE.list) if (f.shw && !f.shs) { f.shw = 0; shadeSpot(f); } if (live) LOB.bust++; SHADE.drawn = n; SHADE.ms = performance.now() - now;
}
// how much of a lamp behind an open book in one's own hands comes through its page (0 .. 0.24), for the print of the other side (ledger.js, ledGhost)
const _shT = typeof THREE !== 'undefined' ? [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] : [];
function shadeThrough(o) {
  const [n, p, l] = _shT, e = o.matrixWorld.elements; n.set(e[8], e[9], e[10]).normalize(); p.set(e[12], e[13], e[14]).sub(camera.position).divideScalar(LEDG.K).add(camera.position); const S = G.segLen, H = G.floorH, s = p.z > 0 ? 1 : 0, sg = s ? -1 : 1, si = Math.floor(p.x / S), X = s ? S - (p.x - si * S) : p.x - si * S, z = Math.abs(p.z), at = z < wallZ() + 0.05 ? 0 : X < 1.5 ? 1 : z > wallZ() + 10.65 ? 3 : 2; let k = 0;
  for (const q of shadeLamps()) { if (q[5] !== at || q[6]) continue; const lx = at === 0 && X > S / 2 ? q[0] + S : q[0], c = LK.U.uLampC.value[at]; l.set(si * S + (s ? S - lx : lx), q[1] + Math.floor((p.y + 0.05) / H) * H, q[2] * sg).sub(p); const r2 = l.lengthSq() + 0.05; k += Math.max(0, -l.dot(n) / Math.sqrt(r2)) * c.y * LK.U.uThinK.value.getComponent(at) / r2; }
  return Math.min(0.24, k * 0.70);
}
// its shader is prepared with all the others, before one goes in (start.js: everything in the scene): a stand-in that is never seen
function shadeWarm() {
  if (SHADE.stand || !shadeWant('soft') || !shadeCan() || !scene) return; const g = new THREE.BufferGeometry(), z = n => new THREE.BufferAttribute(new Float32Array(3 * n), n); for (const [k, n] of [['position', 3], ['normal', 3], ['gi', 4]]) g.setAttribute(k, z(n)); const m = SHADE.stand = new THREE.Mesh(g, shadeMat(false)); m.visible = false; m.frustumCulled = false; m.raycast = () => { }; scene.add(m);
  const r = SHADE.stand2 = new THREE.InstancedMesh(g.clone(), m.material, 1); r.visible = false; r.frustumCulled = false; r.raycast = () => { }; scene.add(r); const k = SHADE.stand3 = new THREE.Mesh(g.clone(), shadeMask()); k.visible = false; k.frustumCulled = false; k.raycast = () => { }; scene.add(k); if (!LK.warmed) SHADE.made[0] = 2;
}
function shadeLobWarm() { // the lobby's own, made ready with the lobby's few shaders (lobReady)
  if (SHADE.lstand || !shadeWant('soft') || !shadeCan()) return null; const g = new THREE.BufferGeometry(), z = n => new THREE.BufferAttribute(new Float32Array(3 * n), n); for (const [k, n] of [['position', 3], ['normal', 3], ['luv', 2], ['li', 2]]) g.setAttribute(k, z(n)); return SHADE.lstand = [shadeMat(true), shadeMask()].map(t => { const m = new THREE.Mesh(g, t); m.frustumCulled = false; return m; });
}
window.BabelShade = SHADE;
