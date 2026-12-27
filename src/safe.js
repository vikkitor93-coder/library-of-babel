// =====================================================================
// the safety net: whatever a phone's graphics driver thinks of the full look, the library stays visible.
// After the first picture every shader is checked. If one did not compile, if a render target cannot be made or the driver reports an
// error, everything switches to a second, very simple set of shaders: no loops, no screen derivatives, one image per surface, no finishing
// pass. By hand: Picture quality "Safe", or ?safe=1. ?break=1 breaks the full shaders on purpose, to test exactly this.
// =====================================================================
const SAFE = { on: false, why: '', seen: 0, t: 0, n: 0, told: false, hard: 0, at: [], fresh: 0, seenAt: 0, brk: /[?&]break=1/.test(location.search), lost: 0 };
LK.safe = SAFE;
const SAFE_HEAD = LK.EMPT + `
uniform vec4 uG, uShelf, uGS; uniform vec3 uDay, uNight; uniform vec3 uLampC[4];
// light for a surface facing n at height y: bright floors, softer walls, darker ceilings; blue at night, warm near the lamps (x = 2.3 m)
vec3 safeLight(vec3 n, vec3 P) {
  float h = clamp(P.y / uG.y, 0.0, 1.0), l = 0.74 + 0.24 * n.y - 0.12 * h * (1.0 - abs(n.y)); bool room = P.z < -uG.w - 0.05;
  vec3 day = clamp(uDay, 0.0, 1.2), lamp = room ? (P.x > 1.5 ? uLampC[2] : uLampC[1]) * 0.8 : uLampC[0] * 0.7 * clamp(1.0 - abs(P.x - 2.3) * 0.12, 0.0, 1.0) * clamp((-P.z - uG.z + 4.0) * 0.25, 0.0, 1.0);
  return sqrt(clamp(day * l * (room ? 0.35 : 1.0) + uNight * 2.0 * l + lamp * 0.8, 0.0, 1.0)); }
`;
const SAFE_FS = LK_CENT + `
uniform vec3 diffuse, emissive; uniform float opacity;
varying vec3 vWp, vWn; varying vec2 vTuv, vCell; CENT varying vec4 vGi; CENT varying float vOcc;
#if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)
varying vec3 vCol;
#endif
#ifdef USE_MAP
uniform sampler2D map;
#endif
#ifdef USE_ENVMAP
uniform samplerCube envMap; uniform float flipEnvMap;
#endif
uniform sampler2D tFin; uniform vec4 uFin, uFin2;
${SAFE_HEAD}
void main() {
  vec4 c = vec4(diffuse, opacity); float ln = max(length(vWn), 1e-4); vec3 n = vWn / ln;
  #if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)
    c.rgb *= vCol;
  #endif
  #ifdef USE_MAP
    c *= texture2D(map, vTuv);
  #endif
  #ifdef ALPHATEST
    if (c.a < ALPHATEST) discard;
  #endif
  #ifdef USE_ENVMAP
    vec3 v = vWp - cameraPosition; v = v - 2.0 * dot(v, n) * n; gl_FragColor = vec4(textureCube(envMap, vec3(flipEnvMap * v.x, v.yz)).rgb, 1.0); return;
  #endif
  float sg = vWp.z > 0.0 ? -1.0 : 1.0; vec3 P = vec3(vWp.x - vCell.x * uG.x, vWp.y - vCell.y * uG.y, vWp.z * sg); if (sg < 0.0) P.x = uG.x - P.x; n.xz *= sg;
  vec3 a = abs(n); vec2 uv = a.y > 0.7 ? P.xz : a.z > a.x ? P.xy : P.zy, tu = uFin.x < 0.0 ? vec2(vTuv.y, P.x * -uFin.x) : uv * uFin.x; vec3 tx = texture2D(tFin, tu).rgb;
  if (abs(uFin.x) > 0.0001) c.rgb *= tx;
  vec3 em = emissive * min(1.0, uFin2.z * 0.4) * (uFin2.y > 0.5 ? clamp(uGS.w, 0.0, 1.0) : 1.0);
  gl_FragColor = vec4(clamp(c.rgb * safeLight(n, P) * (1.0 - 0.5 * clamp(vOcc, 0.0, 1.0)) + em, 0.0, 1.0), c.a);
}`;
const SAFE_SHELF_FS = LK_CENT + `
varying vec3 vWp, vWn; varying vec2 vTuv, vCell; CENT varying vec4 vGi; CENT varying float vOcc;
uniform vec4 uShelf2;
${SAFE_HEAD}
void main() {
  float sg = vWp.z > 0.0 ? -1.0 : 1.0; vec3 P = vec3(vWp.x - vCell.x * uG.x, vWp.y - vCell.y * uG.y, vWp.z * sg); if (sg < 0.0) P.x = uG.x - P.x;
  float f = fract((P.y - uShelf.y) / uShelf2.y), u = abs(fract((P.x - uShelf.z) / uShelf2.z) - 0.5) * 2.0;      // white books, a grey line between them, the dark over them, the boards
  vec3 c = vec3(0.93) * (1.0 - 0.45 * smoothstep(0.80, 1.0, u)); if (f > 0.705) c = vec3(0.30);
  if (uEmD.z > 0.5) { float per = floor((uShelf.w - uShelf.z) / uShelf2.z + 0.5); if ((P.x - uShelf.z) / uShelf2.z >= emBooks(vec3(vCell.x, vCell.y + uEmD.w, sg < 0.0 ? 1.0 : 0.0), floor((P.y - uShelf.y) / uShelf2.y), uShelf2.x, per)) c = vec3(0.66 - 0.16 * smoothstep(0.6, 0.96, f)); }     // after the last book: an empty shelf
  if (f < 0.04 || f > 0.96) c = vec3(0.88);
  gl_FragColor = vec4(clamp(c * safeLight(vec3(0.0, 0.0, 1.0), P), 0.0, 1.0), 1.0);
}`;
// everything further off: floors, shelves and lit ceilings as plain bands, each with its true share of a pixel
const SAFE_FAR_FS = `
varying vec2 vNdc; uniform mat3 uRot; uniform vec2 uTan, uRes; uniform float uOn; uniform vec4 uRun, uBnd, uEdge;
${SAFE_HEAD}
${FAR_LOW}${LINES}float share(float x, float f, float a, float b) { return clamp((min(x + f, b) - max(x - f, a)) / (2.0 * f), 0.0, 1.0); }
void main() {
  if (uOn < 0.5) discard;
  vec3 o = cameraPosition, d = uRot * vec3(vNdc * uTan, -1.0); float px = 2.0 * uTan.y / max(uRes.y, 1.0), H = uG.y, R = uG.z, W = uG.w, dz = abs(d.z) < 1e-5 ? 1e-5 : d.z, s = dz > 0.0 ? 1.0 : -1.0, az = abs(o.z), so = o.z < 0.0 ? -1.0 : 1.0;
  // the ends of the library: a plain bottom, top and end walls; nothing of the galleries past them
  float tB = 1e30, bk = 0.0; vec3 dd = vec3(abs(d.x) < 1e-6 ? 1e-6 : d.x, abs(d.y) < 1e-6 ? 1e-6 : d.y, dz);
  if (dd.x < 0.0 && uBnd.x > -1e29) { float u = (uBnd.x - o.x) / dd.x; if (u > 0.0 && u < tB) { tB = u; bk = 3.0; } } if (dd.x > 0.0 && uBnd.y < 1e29) { float u = (uBnd.y - o.x) / dd.x; if (u > 0.0 && u < tB) { tB = u; bk = 3.0; } }
  if (dd.y < 0.0 && uBnd.z > -1e29) { float u = (uBnd.z - o.y) / dd.y; if (u > 0.0 && u < tB) { tB = u; bk = 1.0; } } if (dd.y > 0.0 && uBnd.w < 1e29) { float u = (uBnd.w - o.y) / dd.y; if (u > 0.0 && u < tB) { tB = u; bk = 2.0; } }
  vec3 eB = (bk < 1.5 ? vec3(0.86) : vec3(0.80)) * safeLight(bk < 1.5 ? vec3(0.0, 1.0, 0.0) : bk < 2.5 ? vec3(0.0, -1.0, 0.0) : vec3(1.0, 0.0, 0.0), vec3(20.0, 1.5, -R));
  vec3 c = vec3(0.0), marble = vec3(0.90), carpet = vec3(0.40), book = vec3(0.86), gap = vec3(0.32); bool inside = az > R && az < W; float t = 0.0; vec3 up = vec3(0.0, 1.0, 0.0), P0 = vec3(20.0, 0.0, -R - 1.0);
  if (inside) { // along our own gallery first
    float tz = s == so ? (so * W - o.z) / dz : (so * R - o.z) / dz, k = floor(o.y / H), dy = abs(d.y) < 1e-5 ? 1e-5 : d.y, ty = dy > 0.0 ? (k * H + 3.94 - o.y) / dy : (k * H - o.y) / dy;
    if (tB * 1.0001 < min(ty, tz)) { gl_FragColor = vec4(clamp(eB, 0.0, 1.0), 1.0); return; }
    if (ty < tz) { float w = abs(o.z + dz * ty) - R; vec3 q = dy > 0.0 ? (abs(w - 0.5) < 0.05 ? vec3(1.2) : marble * 0.8) : (w > uRun.x && w < uRun.y ? carpet : marble); gl_FragColor = vec4(clamp(q * safeLight(dy > 0.0 ? -up : up, vec3(20.0, dy > 0.0 ? 3.9 : 0.0, -R - w)), 0.0, 1.0), 1.0); return; }
    if (s == so) { float y = o.y + d.y * tz - k * H, f = fract((y - 0.05) / 0.457); vec3 q = f > 0.74 ? gap : book; if (uEmD.z > 0.5 && emAt(vec2(floor((o.x + d.x * tz) / uG.x), k + uEmD.w)) > 0.5) q = vec3(0.62); gl_FragColor = vec4(clamp(q * safeLight(vec3(0.0, 0.0, 1.0), vec3(20.0, y, -W)), 0.0, 1.0), 1.0); return; }
    t = tz;
  }
  float tr = (s * R - o.z) / dz; if (tB < tr) { gl_FragColor = vec4(clamp(eB, 0.0, 1.0), 1.0); return; }
  float y = o.y + d.y * tr, yy = y - floor((y + 0.47) / H) * H, r2 = 2.0 * uTan.x / max(uRes.x, 1.0), f = max(0.5 * tr * length(vec2(r2 * (uRot[0].y - d.y / dz * uRot[0].z), px * (uRot[1].y - d.y / dz * uRot[1].z))), 0.004), yr = yy / H, fn = 2.0 * f / H;      // yr: where in its floor, fn: floors in a pixel
  float m = d.y / abs(dz), back = clamp(yy + m * 2.4, 0.0, 3.9);   // height at which this ray meets the shelves behind the railing
  if (uEmD.z > 0.5) { float e = emShare(vec2((o.x + d.x * (s * W - o.z) / dz) / uG.x, (y + 0.47) / H + uEmD.w), vec2(max(0.5 * px * tr / uG.x, 1e-4), max(f / H, 1e-3))); book = mix(book, vec3(0.62), e); gap = mix(gap, vec3(0.50), e); }
  vec3 books = mix(book, gap, 0.24 + (share(fract((back - 0.05) / 0.457), max(f / 0.457, 0.02), 0.74, 0.96) - 0.24) * (1.0 - smoothstep(0.3, 0.7, 2.0 * f / 0.457))), ceil = marble * 0.88, floo = mix(marble, carpet, clamp((uRun.y - uRun.x) / (W - R), 0.0, 1.0));
  float M = abs(m) * 2.4 / H, top = 3.9 / H, ent = band(yr, fn, -0.47 / H, 0.0), rail = floor((y + 0.47) / H) * H < lowest(o.x + d.x * tr) ? 0.0 : band(yr, fn, 0.0, 1.1 / H) * 0.62;      // the lowest floor has none
  vec3 q = mix(books, m > 0.0 ? ceil : floo, m > 0.0 ? band(yr, fn, max(0.0, top - M), top) : band(yr, fn, 0.0, min(M, top))); q = mix(q, marble * 0.92, clamp(ent + rail, 0.0, 1.0));
  gl_FragColor = vec4(clamp(q * safeLight(vec3(0.0, 0.0, 1.0), vec3(20.0, 1.5, -R)) * 1.06, 0.0, 1.0), 1.0);
}`;
// which shaders are in use; LK.matVer makes every material of ours look for its shader again
function safeApply() {
  LK.matVer++; if (lkShelfMat) { lkShelfMat.fragmentShader = SAFE.on ? SAFE_SHELF_FS : LK_SHELF_FS + safeBreak(); lkShelfMat.needsUpdate = true; }
  if (FAR.mesh) { if (FAR.easy) { FAR.easy.fragmentShader = SAFE.on ? SAFE_FAR_FS : farSource(FAR_EASY_FS, {}); FAR.easy.needsUpdate = true; } FAR.mesh.material = SAFE.on || !FAR.level ? FAR.easy : FAR.level > 1 ? FAR.mat : FAR.lite; if (!SAFE.on) farFull(); }
  shadeApply(); if (FAR.rails) FAR.rails.visible = !SAFE.on; if (typeof EDGE !== 'undefined') EDGE.key = ''; if (typeof REP !== 'undefined') REP.key = '';
}
const safeBreak = () => SAFE.brk && !SAFE.on ? '\n this line is broken on purpose (?break=1);' : '';
// into the error log (Dev tools), without the red bar
function safeLog(m) { viewNote(m); try { errLog.push({ t: new Date().toISOString(), msg: 'Picture: ' + String(m).slice(0, 1500) }); while (errLog.length > 50) errLog.shift(); LS.set('err', errLog); } catch (e) { } }
function goSafe(why, quiet) {
  if (SAFE.on) return; (renderer && renderer.info.programs || []).forEach(p => { p.safeOld = true; }); SAFE.on = true; SAFE.why = why; farDrop(); if (START.hold3D) { START.holdN++; START.hold3D = false; } LK.q = Object.assign({}, LK.q, { post: false, uq: 0, ns: 1 }); safeApply();
  if (!quiet) { safeLog(why); if (!SAFE.told) { SAFE.told = true; setTimeout(() => toast('This device could not run the full look, using the simple one', 6000), 400); } }
}
function leaveSafe() {
  if (!SAFE.on) return; const fault = SAFE.why !== 'asked for'; SAFE.on = false; SAFE.seen = 0; SAFE.n = fault ? 99 : 0; SAFE.why = ''; safeApply(); viewNote('out of Safe'); lkApplyQ(LK.quality === 'Auto' ? LKA[LK.auto.i] : LKQ[LK.quality] || LKQ.Medium);      // Safe had taken details away from the quality in use
  if (FAR.mesh) { FAR.key = ''; if (!LK.warmed) farRefresh(); else if (fault) lookFresh(); else shadersAgain(farRefresh); }
}
// Everything that the chip holds is built anew: after a lost picture, when a shader turns out to be faulty (once; only if it is faulty again, Safe), and on the way out of a Safe that came from a fault.
// Without that a shader once built wrong stays, and every way out of Safe leads back into it. The far view begins with the simple one and is made ready again (farFull). lost: the pictures taken at the start are gone, too
function lookFresh(lost, say) {
  farDrop(); shadeFresh(); FAR.made = {}; if (FAR.mesh) { farPut(0); if (FAR.old) FAR.old.visible = false; FAR.shown = FAR.easy; } LK.farCap = START.easyCap;
  lookForget(lost); shadersAgain(() => { farRefresh(); if (lost) picturesAgain(); if (say) toast(say, 8000); farFull(); });
}
// everything that three.js and we know about the old picture is forgotten
function lookForget(lost) {
  const S = new Set(), add = m => { if (Array.isArray(m)) m.forEach(add); else if (m && m.isMaterial) S.add(m); }; scene.traverse(o => { add(o.material); if (o.geometry) delete o.geometry.userData.last; }); MATC.forEach(add); add(lkShelfMat); for (const o of [FAR, POST]) for (const k in o) add(o[k]); if (FAR.U) for (const k of ['unseen', 'end']) add(edgeMat(k)); S.forEach(m => m.dispose());
  if (lost) { POST.w = 0; POST.okPx = 0; POST.other = null; STILL.whole = false; if (LKGAP.t) LKGAP.t.needsUpdate = true; behind.sync = null; GOOD.r.sync = null; } STILL.kept = false; STILL.dyn = ''; SAFE.seen = 0; FAR.key = FAR.tkey = ''; ASK.had = new WeakMap(); ASK.seen = new WeakSet(); useSteps.had = new WeakSet();
}
// the pictures that are taken once and kept: what the mirror of the bathroom shows from afar, and what the lobby's stone and its mirror show
const lobAgain = () => { LOB.env = LD.day; LOB.envT = ldMirror(); MIR.day = -9; LOB.bust++; };
async function picturesAgain() {
  if (LOB.built) lobAgain(); const k = START.holdN; for (const s of mirrorSteps()) { await startPause(); if (k !== START.holdN || s) return; }
}
// looks at every shader that has been built since the last look, and asks the driver for errors. Returns the first problem or ''
const shaderDone = p => { const gl = renderer.getContext(), x = gl.getExtension('KHR_parallel_shader_compile'); return !x || gl.getProgramParameter(p.program, x.COMPLETION_STATUS_KHR); };   // asking whether it works would wait for the driver: only once it has finished
function safeLook(all) {
  if (!renderer) return ''; const gl = renderer.getContext(), ps = renderer.info.programs || []; if (gl.isContextLost && gl.isContextLost()) return ''; let bad = '';
  if (all || ps.length !== SAFE.seen) { SAFE.seen = ps.length; for (const p of ps) { if (p.safeOk || (SAFE.on && p.safeOld) || p.name === 'BabelLetters') continue;   /* that one looks after itself: lobby-sharp.js */ if (p.trial && START.prep) { SAFE.seen = -1; continue; } if (!shaderDone(p)) { SAFE.seen = -1; continue; } const d = p.diagnostics, fail = (d && d.runnable === false) || gl.getProgramParameter(p.program, gl.LINK_STATUS) === false; if (fail) { const l = d ? [d.programLog, d.fragmentShader && d.fragmentShader.log, d.vertexShader && d.vertexShader.log].filter(Boolean).join(' | ') : gl.getProgramInfoLog(p.program); if (shadeFault(p, l)) { p.safeOk = true; continue; } if (!bad) bad = 'shader ' + p.name + ': ' + (l || 'no message from the driver'); } else p.safeOk = true; } }
  if (all) { let e, n = 0; while ((e = gl.getError()) && n++ < 6) if (!bad && e !== gl.CONTEXT_LOST_WEBGL) bad = 'driver error 0x' + e.toString(16); }
  return bad;
}
// before the first step: build all shaders behind the loading picture, draw once, check, and fall back if need be
LK.warm = async say => {
  if (!scene3) return; const gl = renderer.getContext(), wait = () => breath('world'), t0 = performance.now(); while (gl.isContextLost() && performance.now() - t0 < 20000) await wait();   // the chip has just dropped everything: it knows no limits now
  SAFE.lim = { tex: gl.getParameter(gl.MAX_TEXTURE_SIZE), units: gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS), vary: gl.getParameter(gl.MAX_VARYING_VECTORS), samples: renderer.capabilities.isWebGL2 ? gl.getParameter(gl.MAX_SAMPLES) : 0 };
  if (/[?&]safe=1/.test(location.search) || LK.quality === 'Safe') goSafe('asked for', true); else if (!renderer.capabilities.isWebGL2) goSafe('no WebGL 2'); else if (SAFE.lim.units < 16 || SAFE.lim.tex < 4096) goSafe('small limits: ' + JSON.stringify(SAFE.lim));
  const pr = T.pr; T.pr = 0.3; resize(); try {                                   // small pictures: this is about the shaders, not the pixels
  // no call that waits for the driver may follow a heavy picture, or the page stands still until that is done: so first all shaders, then the table of the far view alone
  if (!SAFE.on && !LATER.names.includes('mirror')) { await shaderAsk(await inPieces(warmSteps(true, !LATER.list.length), 'world', null, 'warmSteps')); START.log.push(['programs', renderer.info.programs.length]); }
  if (waited() !== 'world') { await inPieces(npcSteps(), 'world', null, 'npcSteps'); await inPieces(useSteps(), 'world', null, 'useSteps'); }      // who is near, and every shape to the chip: a few at a time, so that the first picture finds all of it there
  for (let go = 0; go < 2; go++) {
    if (say) say('Lighting the lamps…'); await wait(); while (gl.getError()) if (gl.isContextLost()) break;
    try { render(); if (say) say('Filling the shelves…'); await wait(); START.log.push(['programs', renderer.info.programs.length]); await chipDone(60000); if (waited() !== 'world') { render(); await chipDone(60000); } if (!SAFE.on && POST.rt && !STILL.whole && !stillStore()) STILL.on = false; renderer.setRenderTarget(null); } catch (e) { if (e === LOSTPIC) throw e; goSafe('drawing failed: ' + e.message); continue; }
    const bad = safeLook(true); if (!bad) break; if (SAFE.on) { safeLog('the simple look has a problem too: ' + bad); break; } goSafe(bad);
  }
  LK.warmed = true; } finally { T.pr = pr; } resize(); LK.warmMs = Math.round(performance.now() - t0); LK.auto.last = 0;
};
// while playing: a new shader (a person, the editor, a book in hand) is checked when it turns up
function safeTick(dt) { if (!scene3 || (SAFE.t += dt) < 1) return; SAFE.t = 0; SAFE.n++; const bad = safeLook(SAFE.n < 4); if (!bad || SAFE.on) return; if (SAFE.fresh || START.hold3D) { if (!START.hold3D) goSafe(bad); return; } SAFE.fresh = 1; safeLog('built afresh: ' + bad); lookFresh(); }
// the phone took the picture away (memory, other apps): three.js builds everything again, we refill the pictures taken at start-up
// Only losses in front of him count against a setting: a phone also takes the memory of a page that lies behind another one
function safeContext(cv) {
  document.addEventListener('visibilitychange', () => { if (!document.hidden) SAFE.seenAt = performance.now(); });
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); const seen = !document.hidden && performance.now() - SAFE.seenAt > 3000; SAFE.lost++; aheadLost(!document.hidden && (seen || !SAFE.seenAt)); if (seen && !veiled()) { SAFE.hard++; SAFE.at = SAFE.at.filter(t => performance.now() - t < 180000).concat(performance.now()); } SAFE.n = 99; SAFE.fresh = 0; START.holdN = (START.holdN || 0) + 1; START.hold3D = true; farLost(seen && !veiled());      // from now on only the shaders are checked: clearing away the lost objects leaves harmless driver errors
    safeLog('the phone took the graphics memory away (' + SAFE.lost + ')'); clearTimeout(SAFE.lt); SAFE.lt = setTimeout(() => { if (!FP.on) toast('The picture is gone for the moment. If it does not come back, open the page again.', 6000); }, 5000); }, false);
  cv.addEventListener('webglcontextrestored', () => { clearTimeout(SAFE.lt); setTimeout(() => { try {
    if (!START.done) { lookForget(true); if (LOB.built) lobAgain(); START.hold3D = false; return; }      // the library is still being built: whoever builds it begins again (worldGo; the lobby: lobReady)
    const often = SAFE.at.length, q = LK.quality; if (!SAFE.on && !farBefore() && q === 'Auto' && often > 3) { LK.auto.i = 0; lkApplyQ(LKA[0]); }      // up to three times: everything as it was. A fourth time within three minutes, with nothing else to blame: the lightest picture, and then Safe
    if (often > 4) goSafe('graphics memory lost ' + often + ' times'); else if (often > 3 && !SAFE.on && q !== 'Auto' && q !== 'Safe' && !HELD.far) { hold('qual', { why: 'lost', as: 'Auto', name: q }); START.as = 'Auto'; LK.setQuality('Auto', true); START.lostSay = 'The graphics chip dropped the picture again and again with ' + q + ', so Auto is used. Menu, Picture quality, ' + q + ' tries it again.'; }
    lookFresh(true, START.lostSay); START.lostSay = ''; safeLog('the picture is back'); const gl = renderer.getContext(); let n = 0; while (gl.getError() && n++ < 20); } catch (err) { goSafe('after the picture was lost: ' + err.message); } }, 60); }, false);
}
