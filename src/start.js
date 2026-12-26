// ---------- a start that cannot freeze the page ----------
// 1. The world is built in short steps with pauses, so the front page can be used meanwhile (bootWorld).
// 2. Shaders are handed to the driver one after the other, and nobody waits for them on the page's own thread: we look now and then whether they are done (shadersFirst).
// 3. A start that never got as far as a few pictures leaves a mark (LS 'starting'). The next one then begins with the lightest picture, the one after that with Safe.
// 4. A fixed quality that is far too heavy for this device is given up by itself, whether at the start or later (startWatch).
const START = { quick: false, slow: 0, n: 0, note: '', left: 0, log: [] };
const startPause = () => new Promise(r => { const c = new MessageChannel(); if (document.hidden) { setTimeout(r, 0); return; } let done = false; const go = () => { if (!done) { done = true; c.port1.onmessage = () => r(); c.port2.postMessage(0); } }; requestAnimationFrame(go); setTimeout(go, 100); });   // after the page has had a chance to draw
{ // before anything of the 3D view exists
  const mark = LS.get('starting', null), tries = mark && Date.now() - mark.at < 7 * 864e5 ? mark.n : 0; START.tries = tries; START.was = mark && mark.step;
  if (tries >= 1) { START.note = 'The last start did not finish, so this one uses the lightest picture. You can change it under Menu, Picture quality.'; LS.set('autoLevel3', 0); if (LS.get('quality', 'Auto') !== 'Safe') LS.set('quality', tries >= 2 ? 'Safe' : 'Auto'); if (tries >= 2) START.note = 'The last two starts did not finish, so this one uses the simple look (Safe). You can change it under Menu, Picture quality.'; LK.auto.i = 0; }
  LK.setLight = () => { LS.set('quality', 'Safe'); LS.set('starting', null); location.reload(); };
}
START.hold3D = false; START.done = false; START.busy = false;
const startMark = step => { LS.set('starting', { n: START.tries + 1, at: Date.now(), step }); };
// run steps: at most about 12 ms at a time, then a pause. Outside the steps the rest of the game sees no 3D view (scene3), as before it was built
async function bootWorld() {
  startMark('building'); const gen = libSteps(function* () { yield 'shaders'; }); let r, t = performance.now(), worst = 0;
  do {
    scene3 = true; const a = performance.now(); try { r = gen.next(); } finally { scene3 = null; } { const d = performance.now() - a; START.steps = (START.steps || 0) + 1; if (d > worst) { worst = d; START.worstAt = START.steps; } }
    if (r.value === 'shaders') { startMark('shaders'); await shadersFirst(matList(), startSay); startMark('pictures'); t = 0; }
    if (r.value === 'draw') { startMark('first use'); await shadersFirst(warmList(), startSay); await drawEach(); t = 0; }
    if (performance.now() - t > 12) { await startPause(); t = performance.now(); }
  } while (!r.done);
  scene3 = true; START.worst = Math.round(worst); window.addEventListener('resize', resize); resize();
}
const startSay = m => { const t = $('loadMsg'); if (t) t.textContent = m; };
// Going in. The first time the library has to be built: only now, and in small pieces, with a way back to the front page while it goes on
let worldP = null;
// quiet: only make it ready, behind the lobby (lobby.js), and do not go in
function worldGo(quiet) {
  if (!quiet) { START.want = true; document.body.classList.remove('infront'); if (START.done) return worldShow(); startWay(); } if (worldP) return worldP; START.busy = true;
  return worldP = (async () => {
    const tm = LK.times; startSay('Building the galleries…'); await startPause(); LK.load(); await Promise.race([LK.ready, new Promise(r => setTimeout(r, 6000))]); tm.images = Math.round(performance.now());
    startMark('starting 3D'); if (!renderer && !init3D()) { START.done = true; START.busy = false; LS.set('starting', null); worldShow(); return; }
    if (LK.quality === 'Safe' || /[?&]safe=1/.test(location.search)) goSafe('asked for', true); await bootWorld(); tm.world = Math.round(performance.now());
    setPlace(st.floor, st.seg, st.recipe); ensureSafe(); syncHeld(); booksChanged(); await LK.warm(startSay); await bootDone(); tm.in = Math.round(performance.now()); redrawAllTex();
    START.done = true; START.busy = false; if (START.want) worldShow();
  })().catch(e => { logError('The library could not be built: ' + e.message); START.busy = false; START.failed = true; if (LOB.on) toast('The library could not be built: ' + e.message, 6000); startSay('Something went wrong while building. Try the simplest picture.'); startWay(true); });
}
function worldShow() { startWay(null); if (FP.on || !START.want) return; if (LOB.on) { lobOut(); return; } START.been = true; $('loading').classList.add('hidden'); setTimeout(() => { if (!FP.on && START.done) $('loading').classList.add('gone'); }, 900); updateHud(true); if (scene3) startGoing(); startLoop(); }
// the two buttons under the picture while he waits: back to the front page, and the simplest picture
function startWay(now) {
  let b = $('wayBox'); if (now === null) { if (b) b.remove(); clearTimeout(START.wayT); return; } FP.direct = null; $('plFirst').classList.add('hidden');
  if (!b) { b = document.createElement('div'); b.id = 'wayBox'; b.style.cssText = 'position:absolute;z-index:3;left:0;right:0;bottom:calc(var(--sb) + 14px);display:flex;gap:10px;justify-content:center;flex-wrap:wrap;padding:0 12px'; const css = 'font:14px/1.2 Oswald,sans-serif;min-height:44px;padding:8px 16px;border-radius:8px;background:#15120e;color:#f4eedf;border:1px solid #c9a063';
    b.innerHTML = '<button type="button" id="wayBack">First screen</button><button type="button" id="wayEasy">Use the simplest picture</button>'; $('loading').appendChild(b); for (const x of b.children) x.style.cssText = css;
    $('wayBack').onclick = () => { START.want = false; startWay(null); frontShow(); }; $('wayEasy').onclick = LK.setLight; }
  $('wayEasy').style.display = now ? '' : 'none'; clearTimeout(START.wayT); START.wayT = setTimeout(() => { if ($('wayEasy')) $('wayEasy').style.display = ''; }, 12000);
}
// ---------- the far view in three steps ----------
// 0: a simple one (FAR.easy), there at once. 1: the real one without what is only seen zoomed in, at the ends of the library or mirrored in the floor (FAR.lite). 2: all of it (FAR.mat).
// Drivers differ by a factor of hundred in the time they need to prepare a shader, and one that needs very long can hang the whole device. So nothing is guessed: the shaders
// needed anyway (the shelf in front of you, marble, people) are timed at every start, and a step is only taken where that says it will be quick.
// What is kept on the device:
//  farView  'trying <step> <version>' is set before the driver is asked, 'ok 1' or 'ok 2' after twenty pictures with it. A mark 'trying' still there at the next start means it hung.
//  farNo    what speaks against a step: {v: version of the far shaders (build.py), at: date, top: highest step taken by itself, n1, n2: how often that step hung with this version}.
//           Only a hang or measured slowness is written. It is tried again by itself after a new version and after 30 days; a step that hung twice never, until the next version.
//  farPick  his own choice under Picture quality: 'auto', 'full' or 'simple'.
// A start that did not finish for another reason makes only that one start begin with the simple view.
START.farMax = window.__farMax || 12;    // so many ms a picture may the real far view cost when he looks across, or it is not used
START.farQuick = window.__farMax || 700;   // the slowest of the ordinary shaders may take this many ms, or the real far view is not prepared by itself
START.farVer = (window.BABEL_BUILD && window.BABEL_BUILD.farVer) || '';
const farPick = () => { const p = LS.get('farPick', 'auto'); return p === 'full' || p === 'simple' ? p : 'auto'; };
const farNo = () => { const r = LS.get('farNo', null); return r && typeof r === 'object' ? r : null; };
function farNote(to, hung, v) {
  v = v === undefined ? START.farVer : v; const r = farNo(), same = r && r.v === v, n = { v, at: Date.now(), top: to - 1, n1: same && r.n1 || 0, n2: same && r.n2 || 0 };
  if (hung) n['n' + to]++; LS.set('farNo', n);
}
function farAllowed() {      // the highest step Auto takes
  const r = farNo(); if (!r) return 2; const same = r.v === START.farVer; if (same && r.n1 >= 2) return 0;
  if (same && Date.now() - r.at < 30 * 864e5) return r.top; return same && r.n2 >= 2 ? 1 : 2;
}
const farRetrying = top => { const r = farNo(); return farPick() === 'auto' && !!r && r.top < top; };      // something remembered is tried again: only at a quiet moment
{
  const mark = String(LS.get('farView', '')), hung = /^trying(?: ([12]))?(?: (\S+))?$/.exec(mark);
  if (hung) { const to = +hung[1] || 1; farNote(to, true, hung[2] || ''); LS.set('farView', to > 1 ? 'ok 1' : null); if (farPick() === 'full') LS.set('farPick', 'auto'); }
  else if (mark === 'off' || mark === 'only 1') LS.set('farView', mark === 'off' ? null : 'ok 1');      // marks without a version: an old one, tried again
}
const farLimit = window.__farView ? 2 : START.tries > 0 || farPick() === 'simple' ? 0 : farPick() === 'full' ? 2 : farAllowed();
START.farTop = farLimit; START.farOff = farLimit === 0; START.farRetry = farRetrying(farLimit); if (farPick() === 'full') START.farQuick = 1e9;
// the step being tried. A page that is put away or closed takes its mark back, unless its thread had stood still: then the mark stays
const FARTRY = { to: 0, was: null, t: 0, at: 0, stall: false, gen: 0, iv: 0 };
const farBeat = () => { const n = performance.now(); if (n - FARTRY.t > 3000) FARTRY.stall = true; FARTRY.t = n; };
function farMark(to) { FARTRY.to = to; LS.set('farView', 'trying ' + to + ' ' + START.farVer); FARTRY.t = FARTRY.at = performance.now(); clearInterval(FARTRY.iv); FARTRY.iv = document.hidden ? 0 : setInterval(farBeat, 250); }
function farUnmark(v) { clearInterval(FARTRY.iv); FARTRY.iv = 0; FARTRY.to = 0; FARTRY.stall = false; LS.set('farView', v || null); }
const farAway = () => FAR.level > 1 || FARTRY.was === 'ok 1' ? 'ok 1' : null;      // closed or put away before he looked across: no verdict
function farHidden() { if (!FARTRY.to) return; if (FARTRY.iv) farBeat(); clearInterval(FARTRY.iv); FARTRY.iv = 0; if (!FARTRY.stall) LS.set('farView', farAway()); }
window.addEventListener('pagehide', farHidden);
document.addEventListener('visibilitychange', () => { if (document.hidden) farHidden(); else if (FARTRY.to) { const s = FARTRY.stall; farMark(FARTRY.to); FARTRY.stall = s; } });
// the picture was lost while a step was tried: that counts like a hang (safe.js)
function farLost() { const to = FARTRY.to; if (!to || document.hidden) return; FARTRY.gen++; farNote(to, true); farUnmark(to > 1 ? 'ok 1' : null); START.farTop = to - 1; START.farOff = true; if (farPick() === 'full') LS.set('farPick', 'auto'); }
function farSimple() {
  START.farTop = 0; START.farOff = true; if (FARTRY.to) farUnmark(FARTRY.was); if (!FAR.mesh || !FAR.level) return;
  FAR.level = 0; FAR.full = false; LK.fit = true; FAR.mesh.material = FAR.easy; LK.farCap = START.easyCap;
}
// Far view under Picture quality
function farChoose(p) {
  LS.set('farPick', p); if (p === 'simple') { farSimple(); return; }
  const top = p === 'full' ? 2 : Math.max(FAR.level || 0, farAllowed()); START.farTop = top; START.farOff = top === 0; START.farQuick = p === 'full' ? 1e9 : window.__farMax || 700; START.farRetry = farRetrying(top); START.farN = 0;
  if (p === 'full' && FAR.level < 2) toast('Preparing the full view. A slow device may stall for a while. It appears by itself, and if it works here it is remembered.', 9000);
  farFull();
}
const farTooSlow = () => { if (farPick() === 'full') { LS.set('farPick', 'auto'); toast('The full view is too slow on this device.', 6000); } };
// The mark must be on the disk before the driver is asked: what is written to the storage is in the page at once, but a phone that hangs as a whole may lose it.
// So at least a second goes by, and a picture is drawn, between the mark and the work
async function farSettle() {
  do {
    await new Promise(r => setTimeout(r, Math.max(0, 1000 - (performance.now() - FARTRY.at))));
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  } while (FARTRY.to && (document.hidden || performance.now() - FARTRY.at < 1000));
}
// three seconds standing still (a menu counts), not falling
async function farQuiet(to) {
  let last = '', since = 0;
  for (;;) {
    if (START.farTop < to || SAFE.on) return false; const now = performance.now(), k = [st.x, st.y, st.z, st.yaw, st.pitch].map(v => v.toFixed(2)).join();
    if (k !== last || pl.falling || document.hidden) { last = k; since = now; } else if (now - since >= 3000) return true; await new Promise(r => setTimeout(r, 200));
  }
}
async function farFull() {
  if (FAR.asked || SAFE.on || !FAR.mesh || FAR.level >= START.farTop) return; FAR.asked = true;
  try { while (FAR.level < START.farTop && !SAFE.on) if (!await farStep(FAR.level + 1)) break; } catch (e) { safeLog('the far view: ' + e.message); } FAR.asked = false;
}
// What the far view costs where it fills the picture: looking straight across the chasm. It is drawn a few times into a picture that is not shown, of the size of the lightest step and with the
// same edge smoothing as the real one, so whatever a driver still has to do at the first real use is done here as well. Result: ms per million pixels
async function farCost(M) {
  const w = Math.max(64, Math.round(LK.vw() * LK.prFor(LKA[0].pr))), h = Math.max(64, Math.round(LK.vh() * LK.prFor(LKA[0].pr))), rt = renderer.capabilities.isWebGL2 ? new THREE.WebGLMultisampleRenderTarget(w, h, { stencilBuffer: true }) : new THREE.WebGLRenderTarget(w, h); if (rt.samples) rt.samples = 4;
  const cam = new THREE.PerspectiveCamera(T.fov, w / h, 0.05, 900); cam.rotation.order = 'YXZ'; const s = st.z > 0 ? 1 : -1; cam.position.set(12, 1.62, s * (railZ() + 0.4)); cam.rotation.set(0.1, s > 0 ? 0.35 : Math.PI + 0.35, 0);
  START.testing = true; await useOnce(M, rt, cam); let best = 1e9, n = 4; const run = async () => { const t = performance.now(); for (let k = 0; k < n; k++) drawOnce(M, rt, cam); await chipDone(60000); return (performance.now() - t) / n; };
  if (LOB.on) { n = 1; const one = await run(); if (one < 25) n = 4; else best = one; }      // he walks about in the lobby meanwhile: four at once only where that is quick
  for (let i = n > 1 ? 0 : 1; i < 3; i++) { best = Math.min(best, await run()); if (best > 400) break; if (LOB.on) await new Promise(r => setTimeout(r, 60)); } rt.dispose(); START.testing = false; return best / (w * h / 1e6);
}
const farRays = i => { const q = i < 0 ? LK.q : LKA[i], p = LK.prFor(q.pr); return LK.vw() * LK.vh() * p * p / 1e6 * (q.ns || 1); };      // rays of a full picture at a step of Auto, in millions
const farCapOf = c => { let i = 0; while (i + 1 < LKA.length && c * farRays(i + 1) < 14) i++; return window.__farMax ? LKA.length - 1 : i; };      // the finest step at which looking across stays quick: Auto may not climb above it while he looks at the wall beside him
async function farStep(to) {
  const no = why => { safeLog('far view, step ' + to + ': ' + why + '. It stays at step ' + FAR.level); START.farTop = FAR.level; START.farOff = FAR.level < 2; return false; }, slow = Math.round(START.link || 0);
  if (to === 1 && slow > START.farQuick) return no('an ordinary shader took ' + slow + ' ms here'); if (to === 2 && START.lite > 3 * START.farQuick) return no('step 1 took ' + START.lite + ' ms');
  let t0 = 0; const big = to > 1, mat = big ? FAR.mat : FAR.lite, M = new THREE.Mesh(FAR.mesh.geometry, mat), [q, blur] = farTabInit(), Q = new THREE.Mesh(FAR.mesh.geometry, big ? FAR.tabMat : FAR.tabLite), was = LS.get('farView', null), gen = FARTRY.gen;
  const gone = () => gen !== FARTRY.gen, stop = () => { if (!gone() && FARTRY.to) farUnmark(was); return false; }, off = () => gone() || SAFE.on || !FAR.mesh || START.farTop < to;
  FARTRY.was = was; farMark(to); await farSettle(); if (off()) return stop();
  t0 = performance.now();      // what the step itself takes: the waits are not the driver's
  const ready = await shadersFirst([M, Q, blur], null, 3e5); if (off()) return stop(); if (!ready) { farNote(to, true); stop(); return no('not ready after 5 minutes'); }
  if (START.farRetry) { farUnmark(was); const w0 = performance.now(); if (!await farQuiet(to) || off()) return false; farMark(to); await farSettle(); if (off()) return stop(); t0 += performance.now() - w0; }      // warmed without a stop; measured and put in place only when he has time
  FAR.tkey = ''; lkUniforms(TPL); farTable(to); await chipDone(60000); const cost = await farCost(M); if (off()) return stop(); START.farMs = Math.round(cost * farRays(0) * 10) / 10; const need = LK.quality === 'Auto' ? cost * farRays(0) : cost * farRays(-1);
  if (need > START.farMax) { farNote(to, false); farUnmark(FAR.level ? 'ok 1' : null); farTooSlow(); return no('looking across it would cost ' + Math.round(need) + ' ms a picture'); }
  LK.farCap = farCapOf(cost); if (LK.quality === 'Auto') { LK.auto.i = Math.min(LK.auto.i, LK.farCap); Object.assign(LK.auto, { n: 0, sum: 0, good: 0, wait: 0.5 }); lkApplyQ(LKA[LK.auto.i]); }      // the size of the picture first, then the new view
  FAR.level = to; LK.fit = true; FAR.full = to > 1; FAR.mesh.material = mat; START.farN = 0; if (!big) START.lite = Math.round(performance.now() - t0); FAR.fullMs = Math.round(performance.now() - t0);
  while (START.farN <= (window.__farMax ? -1 : 30) && FAR.level === to && !SAFE.on && was !== 'ok 2') await new Promise(r => setTimeout(r, 200));      // twenty pictures with it before the next step
  if (FAR.level !== to || gone()) return stop();
  farUnmark('ok ' + to); const r = farNo(); if (r && r.top < to) LS.set('farNo', Object.assign(r, { top: to }));
  return !SAFE.on;
}
// all shaders have to be made again while he plays (the graphics memory was lost, or he leaves Safe): the last picture stands until they are ready, the page goes on
async function shadersAgain(then) { START.hold3D = true; try { await shadersFirst(warmList(), null, 60000); if (then) then(); } catch (e) { safeLog('shaders again: ' + e.message); } START.hold3D = false; if (STILL) STILL.kept = false; }
// ---------- shaders without waiting ----------
const matList = () => { const g = new THREE.PlaneGeometry(1, 1), l = []; MATC.forEach(m => l.push(new THREE.Mesh(g, m))); return l.concat(lib.children); };      // the pictures of the far view draw single pieces, the library many at once: two programs each
// the edge shader ('unseen') is in it too: first needed at the edge of the library, where a jump must not wait for it
function warmList() { const l = []; if (PN.ready) { const q = nearSlot(), g = new THREE.BufferGeometry(); if (q) { for (const k of ['position', 'normal', 'color']) g.setAttribute(k, new THREE.Float32BufferAttribute(new Float32Array(9), 3)); q.m.geometry = g; } } try { heldPlace(); if (typeof ledWarm === 'function') ledWarm(); streaks(0, 0); ffInit(); const q = LK.q; LK.q = LKQ.High; lkDust(0); LK.q = q; lkDust(0); } catch (e) { safeLog('hand: ' + e.message); } if (!POST.scn) postInit(); for (const k of ['down0', 'down', 'up', 'out', 'copy', 'put', LK.big() ? 'fine' : 'out']) l.push(new THREE.Mesh(POST.quad.geometry, POST[k])); l.push(new THREE.Mesh(POST.quad.geometry, edgeMat('unseen'))); if (FAR.U && !SAFE.on) l.push(new THREE.Mesh(POST.quad.geometry, edgeMat('end'))); scene.traverse(m => { if (m.material && m.material !== FAR.mat && m.material !== FAR.lite) l.push(m); }); return l; }
async function shadersFirst(list, say, limit, side) { // true: every one is ready. side: how many may be asked for at once (two of the big ones; the lobby's few small ones all together)
  limit = limit || 90000;
  const gl = renderer.getContext(), ext = gl.getExtension('KHR_parallel_shader_compile'), real = gl.getProgramParameter, stop = {}, scn = new THREE.Scene(), t0 = performance.now(), seen = new Set(); let waiting = [], n = 0;
  const old = renderer.info.programs.slice(); old.forEach(p => seen.add(p));
  const done = p => { const y = !ext || real.call(gl, p.program, ext.COMPLETION_STATUS_KHR) || gl.isContextLost(); if (y && ext && !LK.warmed) START.link = Math.max(START.link || 0, performance.now() - p.asked); return y; };
  for (const o of list) for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
    const m = Object.create(o); Object.defineProperties(m, { material: { value: mat }, children: { value: [] }, traverse: { value(f) { f(m); } }, traverseVisible: { value() { } } });
    scn.traverse = f => f(m); scn.traverseVisible = () => { };
    // three.js asks for the uniforms right after linking, and that waits for the driver. We stop it there; it asks again at the first picture
    gl.getProgramParameter = function (p, k) { if (k === gl.ACTIVE_UNIFORMS && !(waiting.length === 0 && seen.has(p))) throw stop; return real.call(gl, p, k); };
    try { renderer.compile(scn, camera); } catch (e) { if (e !== stop) { delete gl.getProgramParameter; throw e; } } finally { delete gl.getProgramParameter; }
    for (const p of renderer.info.programs) if (!seen.has(p)) { seen.add(p); waiting.push(p); p.asked = performance.now(); n++; }
    if (!ext && waiting.length) { for (const p of waiting) { await startPause(); const a = performance.now(); real.call(gl, p.program, gl.LINK_STATUS); if (!LK.warmed) START.link = Math.max(START.link || 0, performance.now() - a); } waiting = []; continue; }   // no way to look without waiting: then at least one at a time, with a breath in between
    while (waiting.length >= (side || 2)) { await new Promise(r => setTimeout(r, 8)); waiting = waiting.filter(p => !done(p)); if (performance.now() - t0 > limit) return false; }
  }
  while (waiting.length && performance.now() - t0 < limit) { await new Promise(r => setTimeout(r, 15)); waiting = waiting.filter(p => !done(p)); if (say && performance.now() - t0 > 4000) say('Preparing the light, ' + (n - waiting.length) + ' of ' + n + '…'); }
  START.log.push([n, Math.round(performance.now() - t0), !!ext]); return !waiting.length;
}
// until the graphics chip has finished what it was given, without holding up the page
async function chipDone(max) {
  const gl = renderer.getContext(); if (!gl.fenceSync || gl.isContextLost()) return; const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t = performance.now(); gl.flush(); if (!s) return;
  while (performance.now() - t < (max || 20000) && !gl.isContextLost()) { await new Promise(r => setTimeout(r, 4)); if (gl.getSyncParameter(s, gl.SYNC_STATUS) === gl.SIGNALED) break; } gl.deleteSync(s);
}
// the first use of a shader makes many drivers finish it: so every one is used once by itself, on a tiny picture, with a pause after it
function drawOnce(m, rt, cam) {
  const was = renderer.getRenderTarget(), one = new THREE.Scene(), o = Object.create(m); if (!cam) { cam = drawOnce.cam || (drawOnce.cam = new THREE.PerspectiveCamera(70, 1, 0.05, 900)); cam.position.set(9, 1.6, -16.9); cam.rotation.set(0, -Math.PI / 2, 0); } cam.updateMatrixWorld();
  Object.defineProperties(o, { parent: { value: null, writable: true }, visible: { value: true }, frustumCulled: { value: false }, children: { value: [] }, count: { value: 1, writable: true } }); if (m.geometry === FAR.mesh.geometry) o.onBeforeRender = FAR.mesh.onBeforeRender; one.children.push(o); one.autoUpdate = false; renderer.setRenderTarget(rt); try { renderer.render(one, cam); } catch (e) { safeLog('first use: ' + e.message); } renderer.setRenderTarget(was);
}
async function useOnce(m, rt, cam) { const own = !rt; if (own) rt = new THREE.WebGLRenderTarget(16, 16); drawOnce(m, rt, cam); await chipDone(60000); if (own) rt.dispose(); }
async function drawEach() {
  const rt = new THREE.WebGLRenderTarget(16, 16), all = [], used = new Set(); scene.traverse(m => { if ((m.isMesh || m.isPoints) && m.material && !Array.isArray(m.material)) all.push(m); });
  for (const m of all) { // same shader, same kind of object: once is enough
    const p = renderer.properties.get(m.material).programs, k = p ? [...p.values()].map(q => q.id).join() + (m.isInstancedMesh ? 'i' : '') : m.material.uuid; if (used.has(k) || (m.isInstancedMesh && !m.count)) continue; used.add(k); await useOnce(m, rt);
  }
  rt.dispose(); START.log.push(['first use', used.size]);
}
// ---------- when the library is ready, and when he goes in ----------
async function bootDone() {
  lightFirst(); if (START.note) setTimeout(() => { if (!FP.on) toast(START.note, 7000); }, 1500);
  // how long does one small picture take here?
  let ms = 0; if (!SAFE.on) { const pr = T.pr, q = LK.q; T.pr = Math.min(pr, 0.5); LK.outPlain = true; resize(); const t = performance.now(); st.yaw += 1e-4; render(); await chipDone(); ms = performance.now() - t; T.pr = pr; LK.outPlain = false; resize(); }
  if (!SAFE.on) { START.easyCost = await farCost(new THREE.Mesh(FAR.mesh.geometry, FAR.easy)); LK.farCap = START.easyCap = farCapOf(START.easyCost); setTimeout(farFull, 1500); }
  LS.set('starting', null); START.tries = 0; START.ms = Math.round(ms); START.quick = !SAFE.on && ms < 60;
}
function startGoing() { startMark('first pictures'); START.left = 6; START.slow = 0; START.t = 0; }      // from the front page into the library
// Every start begins with the lightest step. A quality he has chosen himself comes on once pictures in motion have been quick enough for it
LK.stillLight = () => LK.q === LKA[0]; const lightFirst = () => { START.up = { n: 0, sum: 0 }; if (LK.quality === 'Auto') LK.auto.i = 0; if (LK.quality !== 'Safe' && !SAFE.on) lkApplyQ(LKA[0]); };
const farAcross = () => { const z = camera.position.z; return Math.abs(z) < railZ() || -Math.cos(st.yaw) * (z > 0 ? 1 : -1) < -0.25; };      // does he look towards the other side?
function farBack(ms) { farNote(1, false); farSimple(); LS.set('farView', null); farTooSlow(); safeLog('the real far view was too slow here (' + ms + ' ms a picture): the simple one again'); }
function startWatch(dt) {
  // smooth comes first: on Auto, at its lightest step and still under 30 pictures a second with the real far view: back to the simple one
  if (FAR.level && LK.quality === 'Auto' && LK.auto.i === 0 && LK.auto.ms !== START.farSeen) { START.farSeen = LK.auto.ms; START.farHeavy = LK.auto.ms > 33 ? (START.farHeavy || 0) + 1 : 0; if (START.farHeavy > 3 && !window.__farMax) { START.farHeavy = 0; farBack(Math.round(LK.auto.ms)); } }
  // looking across for thirty pictures counts as 'it works'. Three pictures in a row slower than 150 ms: back to the simple view, and remembered. (If the driver itself hangs, nothing here runs any more; then the mark does it at the next start)
  if (LK.stats && LK.stats.kind === 'full') { if (FAR.level && farAcross()) START.farN = (START.farN || 0) + 1; START.bad = dt > 0.15 ? (START.bad || 0) + 1 : 0;
    if (START.bad >= 3 && !window.__farMax) { START.bad = 0; if (FAR.level) farBack(Math.round(dt * 1000)); if (LK.quality === 'Auto' && LK.auto.i > 0) { LK.auto.i = 0; Object.assign(LK.auto, { n: 0, sum: 0, good: 0, wait: 0.5 }); lkApplyQ(LKA[0]); } } }
  if (START.up && LK.quality !== 'Auto') { const u = START.up; if (LK.stats && LK.stats.kind === 'full' && dt < 1) { u.n++; u.sum += dt; if (u.n >= 30) { START.up = null; if (u.sum / u.n < 0.04) lkApplyQ(LKQ[LK.quality] || LK.q); else { const q = LK.quality; LK.setQuality('Auto'); toast(q + ' would be too heavy for this device. Now on Auto.', 5000); } } } } else if (START.up) START.up = null;
  if (START.left > 0 && --START.left === 0) { LS.set('starting', null); START.tries = 0; if (START.note) { toast(START.note, 7000); START.note = ''; } }
  if (LK.quality === 'Auto' || LK.quality === 'Safe' || START.up || SAFE.on || document.hidden || SPEED.run || sheetOpen() || ed.on || window.__noRender || window.__forcePR) { START.slow = 0; return; }
  if (LK.stats && LK.stats.kind && LK.stats.kind !== 'full') return; START.slow = dt >= 0.2 ? START.slow + 1 : 0;
  if (START.slow > 7) { const q = LK.quality; START.slow = 0; LK.auto.i = Math.max(0, Math.min(LK.auto.i, 1)); LK.setQuality('Auto'); toast(q + ' is too heavy for this device: fewer than 5 pictures a second. Now on Auto.', 6000); }
}
window.BabelStart = START;
