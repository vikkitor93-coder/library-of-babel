// ---------- a start that cannot freeze the page ----------
// 1. The world is built in short steps with pauses, so the front page can be used meanwhile (bootWorld).
// 2. Shaders are handed to the driver one after the other, and nobody waits for them on the page's own thread: we look now and then whether they are done (shadersFirst).
// 3. A start that never got as far as a few pictures leaves a mark (LS 'starting'). The next one then begins with the lightest picture, the one after that with Safe.
// 4. A fixed quality that is far too heavy for this device is given up by itself, whether at the start or later (startWatch).
const START = { quick: false, chasmPr: 0, slow: 0, n: 0, note: '', left: 0, log: [] };
const startPause = () => new Promise(r => { const c = new MessageChannel(); if (document.hidden) { setTimeout(r, 0); return; } let done = false; const go = () => { if (!done) { done = true; c.port1.onmessage = () => r(); c.port2.postMessage(0); } }; requestAnimationFrame(go); setTimeout(go, 100); });   // after the page has had a chance to draw
{ // before anything of the 3D view exists
  const mark = LS.get('starting', null), tries = mark && Date.now() - mark.at < 7 * 864e5 ? mark.n : 0; START.tries = tries; START.was = mark && mark.step;
  if (tries >= 1) { START.note = 'The last start did not finish, so this one uses the lightest picture. You can change it under Menu, Picture quality.'; LS.set('autoLevel3', 0); if (LS.get('quality', 'Auto') !== 'Safe') LS.set('quality', tries >= 2 ? 'Safe' : 'Auto'); if (tries >= 2) START.note = 'The last two starts did not finish, so this one uses the simple look (Safe). You can change it under Menu, Picture quality.'; LK.auto.i = 0; }
  LK.setLight = () => { LS.set('quality', 'Safe'); LS.set('starting', null); location.reload(); };
}
const startMark = step => { LS.set('starting', { n: START.tries + 1, at: Date.now(), step }); };
// run steps: at most about 12 ms at a time, then a pause. Outside the steps the rest of the game sees no 3D view (scene3), as before it was built
async function bootWorld() {
  startMark('building'); if (!init3D()) return; const gen = libSteps(function* () { yield 'shaders'; }); let r, t = performance.now(), worst = 0;
  do {
    scene3 = true; const a = performance.now(); try { r = gen.next(); } finally { scene3 = null; } { const d = performance.now() - a; START.steps = (START.steps || 0) + 1; if (d > worst) { worst = d; START.worstAt = START.steps; } }
    if (r.value === 'draw') { startMark('first use'); await drawEach(); t = 0; }
    if (r.value === 'shaders') { startMark('shaders'); await shadersFirst(matList(), null); startMark('pictures'); t = 0; } if (performance.now() - t > 12) { await startPause(); t = performance.now(); }
  } while (!r.done);
  scene3 = true; START.worst = Math.round(worst); window.addEventListener('resize', resize); resize();
}
// ---------- shaders without waiting ----------
const matList = () => { const g = new THREE.PlaneGeometry(1, 1), l = []; MATC.forEach(m => l.push(new THREE.Mesh(g, m))); return l.concat(lib.children); };      // the pictures of the far view draw single pieces, the library many at once: two programs each
function warmList() { const l = []; scene.traverse(m => { if (m.material) l.push(m); }); return l; }
async function shadersFirst(list, say) {
  const gl = renderer.getContext(), ext = gl.getExtension('KHR_parallel_shader_compile'), real = gl.getProgramParameter, stop = {}, scn = new THREE.Scene(), t0 = performance.now(), seen = new Set(); let waiting = [], n = 0;
  const old = renderer.info.programs.slice(); old.forEach(p => seen.add(p));
  const done = p => !ext || real.call(gl, p.program, ext.COMPLETION_STATUS_KHR) || gl.isContextLost();
  for (const o of list) for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
    const m = Object.create(o); Object.defineProperties(m, { material: { value: mat }, children: { value: [] }, traverse: { value(f) { f(m); } }, traverseVisible: { value() { } } });
    scn.traverse = f => f(m); scn.traverseVisible = () => { };
    // three.js asks for the uniforms right after linking, and that waits for the driver. We stop it there; it asks again at the first picture
    gl.getProgramParameter = function (p, k) { if (k === gl.ACTIVE_UNIFORMS && !(waiting.length === 0 && seen.has(p))) throw stop; return real.call(gl, p, k); };
    try { renderer.compile(scn, camera); } catch (e) { if (e !== stop) { delete gl.getProgramParameter; throw e; } } finally { delete gl.getProgramParameter; }
    for (const p of renderer.info.programs) if (!seen.has(p)) { seen.add(p); waiting.push(p); n++; }
    if (!ext && waiting.length) { for (const p of waiting) { await startPause(); real.call(gl, p.program, gl.LINK_STATUS); } waiting = []; continue; }   // no way to look without waiting: then at least one at a time, with a breath in between
    while (waiting.length >= 2) { await new Promise(r => setTimeout(r, 8)); waiting = waiting.filter(p => !done(p)); if (performance.now() - t0 > 90000) break; }
  }
  while (waiting.length && performance.now() - t0 < 90000) { await new Promise(r => setTimeout(r, 15)); waiting = waiting.filter(p => !done(p)); if (say && performance.now() - t0 > 4000) say('Preparing the light, ' + (n - waiting.length) + ' of ' + n + '…'); }
  START.log.push([n, Math.round(performance.now() - t0), !!ext]);
}
// until the graphics chip has finished what it was given, without holding up the page
async function chipDone(max) {
  const gl = renderer.getContext(); if (!gl.fenceSync || gl.isContextLost()) return; const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t = performance.now(); gl.flush(); if (!s) return;
  while (performance.now() - t < (max || 20000) && !gl.isContextLost()) { await new Promise(r => setTimeout(r, 4)); if (gl.getSyncParameter(s, gl.SYNC_STATUS) === gl.SIGNALED) break; } gl.deleteSync(s);
}
// the first use of a shader makes many drivers finish it: so every one is used once by itself, on a tiny picture, with a pause after it
async function drawEach() {
  const rt = new THREE.WebGLRenderTarget(16, 16), all = [], used = new Set(); scene.traverse(m => { if ((m.isMesh || m.isPoints) && m.material && !Array.isArray(m.material)) all.push(m); }); const kids = scene.children.slice(), cam = new THREE.PerspectiveCamera(70, 1, 0.05, 900); cam.position.set(9, 1.6, -16.9); cam.rotation.set(0, -Math.PI / 2, 0); cam.updateMatrixWorld();
  for (const m of all) { // same shader, same kind of object: once is enough
    const p = renderer.properties.get(m.material).programs, k = p ? [...p.values()].map(q => q.id).join() + (m.isInstancedMesh ? 'i' : '') : m.material.uuid; if (used.has(k) || m === FAR.occ && used.has('occ') || (m.isInstancedMesh && !m.count)) continue; used.add(k);
    const one = new THREE.Scene(), o = Object.create(m); Object.defineProperties(o, { parent: { value: null, writable: true }, visible: { value: true }, children: { value: [] }, count: { value: 1, writable: true } }); one.children.push(o); one.autoUpdate = false; const was = renderer.getRenderTarget(); renderer.setRenderTarget(rt); try { renderer.render(one, cam); } catch (e) { safeLog('first use: ' + e.message); } renderer.setRenderTarget(was); await chipDone(8000);
  }
  rt.dispose(); START.log.push(['first use', used.size]);
}
// ---------- when the library is ready, and when he goes in ----------
async function bootDone() { if (START.note) setTimeout(() => { if (!FP.on) toast(START.note, 7000); }, 1500);
  // how long does one small picture take here? Only a quick device gets the big picture on the front page
  let ms = 0; if (!SAFE.on) { const pr = T.pr, q = LK.q; T.pr = Math.min(pr, 0.5); resize(); const t = performance.now(); st.yaw += 1e-4; render(); await chipDone(); ms = performance.now() - t; T.pr = pr; resize(); }
  LS.set('starting', null); START.tries = 0; START.ms = Math.round(ms); START.quick = !SAFE.on && ms < 60; START.chasmPr = Math.sqrt(0.75e6 / (innerWidth * innerHeight));
}
function startGoing() { startMark('first pictures'); START.left = 6; START.slow = 0; START.t = 0; }      // from the front page into the library
function startWatch(dt) {
  if (START.left > 0 && --START.left === 0) { LS.set('starting', null); START.tries = 0; if (START.note) { toast(START.note, 7000); START.note = ''; } }
  if (LK.quality === 'Auto' || LK.quality === 'Safe' || SAFE.on || document.hidden || SPEED.run || sheetOpen() || ed.on || window.__noRender || window.__forcePR) { START.slow = 0; return; }
  if (LK.stats && LK.stats.kind && LK.stats.kind !== 'full') return; START.slow = dt >= 0.2 ? START.slow + 1 : 0;
  if (START.slow > 7) { const q = LK.quality; START.slow = 0; LK.auto.i = Math.max(0, Math.min(LK.auto.i, 1)); LK.setQuality('Auto'); toast(q + ' is too heavy for this device: fewer than 5 pictures a second. Now on Auto.', 6000); }
}
// a way out on the front page itself, if getting ready takes long
setTimeout(() => { if (FP.ready || $('fpEasy')) return; const b = document.createElement('button'); b.id = 'fpEasy'; b.type = 'button'; b.textContent = 'Taking long? Start with the simplest picture'; b.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:8px;z-index:70;font:13px/1.2 Oswald,sans-serif;padding:9px 14px;border-radius:8px;background:#15120e;color:#f4eedf;border:1px solid #c9a063'; b.onclick = LK.setLight; document.body.appendChild(b); const i = setInterval(() => { if (FP.ready) { b.remove(); clearInterval(i); } }, 500); }, 12000);
window.BabelStart = START;
