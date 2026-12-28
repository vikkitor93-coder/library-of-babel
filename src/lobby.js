// =====================================================================
// The lobby: a room of its own, outside the library, where one arrives. Every book of the front page stands here in a bookcase, doors lead to certain places,
// a table holds what was shared with you, and a wing has twelve frames. Its shapes and sizes: lobby-geo.js. Its picture: lobby-draw.js. The frames: lobby-wall.js.
// It is no floor and no segment: the library (st, its scene, its walking) knows nothing of it. While you are here, st stays the place in the library you came from,
// so the way back needs nothing but the door. The hooks elsewhere are few: play.js (frame, look), interact.js (Use), books.js (teleport), start.js (building meanwhile).
// =====================================================================
const LOB = { on: false, opening: null, built: false, going: null, me: { x: 0, y: 0, z: 5.75, yaw: 0, pitch: -0.02 }, vy: 0, air: false, sit: null, ges: null, eye: 1.62, pr: 0, lv: 1, put: new Map(), page: {}, sign: {}, bust: 0, envT: null, env: -9, key: '', glide: null, prep: null, at: {}, times: {}, moved: null };
const lobEyes = () => LOB.on ? LOB.me : st;   // whose head a swipe turns (play.js)
const lobEl = (tag, id, html, cls) => { const e = document.createElement(tag); e.id = id; if (cls) e.className = cls; if (tag === 'button') e.type = 'button'; e.innerHTML = html || ''; return e; };

// ---------- getting it ready. First what needs no graphics chip (this may run while the front page is up), then the rest ----------
// (while one is in the lobby, the light of a changed room is made in the same way: lobby-edit.js)
const lobBreath = async () => { if (LOB.on) await framePause(); else await breath('lobby'); return performance.now(); };
async function lobRun(gen, part) { let t = performance.now(), r; do { const a = performance.now(); r = gen.next(); const d = performance.now() - a; if (d > (LOB.times.worst || 0)) { LOB.times.worst = Math.round(d); LOB.times.worstAt = part; } /*@dev*/ if (d > 15) AHEAD.slow.push([Math.round(a), Math.round(d), 'lobby ' + part, 0]); /*@/dev*/ if (veiled() && d > AHEAD.worst) { AHEAD.worst = Math.round(d); AHEAD.worstAt = 'lobby, ' + part; } if (performance.now() - t > pieceMs('lobby')) t = await lobBreath(); } while (!r.done); return r.value; }
function lobPrep() { // shapes, light, letters
  if (LOB.prep) return LOB.prep; const t0 = performance.now();
  return LOB.prep = (async () => {
    await LK.art();
    const lay = await lobLayout(), things = lay.things, pics = Promise.all([['marble', 1024], ['carpet', 512]].map(async ([n, s]) => { try { return typeof ART_IMG !== 'undefined' && ART_IMG[n] ? await ldImage(ART_IMG[n], s) : lkStandIn(n); } catch (e) { return lkStandIn(n); } })), fonts = Promise.all(['500 20px Oswald', '600 20px Cinzel', '600 20px Slip', '20px "Xanh Mono"'].map(f => document.fonts.load(f))).catch(() => { });
    await lobBreath();   // what the tap itself did is one stop, the building starts after a breath
    const B = await lobRun(LOBBY.steps(things), 'shapes'), light = await ldLight(lay.gi, B); await fonts; await lobBreath();
    const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; keptPen(c); return c; }, paper = cv(LOBBY.PAPER.S, LOBBY.PAPER.S), signs = cv(B.SG.W, B.SG.H), clock = cv(256, 341); ldPaper(paper.getContext('2d')); await lobBreath();
    mirPut(B); Object.assign(LOB, { B, light, paper, signs, clock, pics: await pics, lay }); LOB.sign = {}; LOB.put.clear(); lobShelves(); await lobBreath(); await lobRun(lobSignSteps(true), 'signs'); penBack(paper, () => { ldPaper(keptPen(paper)); LOB.slip = null; lobShelves(); }); penBack(signs, () => lobSigns(true)); LOB.times.prep = Math.round(performance.now() - t0);
  })().catch(e => { LOB.prep = null; throw e; });
}
async function lobLayout() { let d = null; try { d = window.BabelStore ? await Promise.race([BabelStore.get('lobby'), new Promise(r => setTimeout(r, 1800))]) : null; } catch (e) { } return lobMerge(d); }
function lobMerge(d) { // the standard room with what the site's author changed (lobby-edit.js): moved, turned, renamed or hidden things, and the light that belongs to it
  const S = LOBBY.THINGS.map(t => Object.assign({}, t)), set = d && d.v === 1 && d.set || {}; for (const t of S) { const c = set[t.id]; if (!c) continue; for (const k of ['x', 'z', 'r']) if (typeof c[k] === 'number' && isFinite(c[k])) t[k] = c[k]; if (typeof c.name === 'string' && c.name) t.name = c.name.slice(0, 40); if (c.hide) t.hide = true; }
  const sig = LOBBY.sig(S), std = typeof LOBBY_GI !== 'undefined' ? LOBBY_GI : null; const own = d && d.gi && d.gi.sig === sig ? d.gi : null; return { things: S, set, sig, own, gi: std && std.sig === sig ? std : own || std };      // no light of its own yet: the usual one, where it fits
}
let lobP = null;
function lobReady() { return lobP || (lobP = (async () => { // everything, up to the first picture. Once, whoever asks for it first: the first screen (ahead.js) or his tap
  for (let go = 0; ; go++) { const lost = PACE.lost; try { await lobMake(); return; } catch (e) { if (PACE.lost === lost || go > 1) throw e; await picBack(); if (!LOB.opening) throw e; } }      // the chip dropped the picture meanwhile: once more
})().catch(e => { lobP = null; throw e; })); }
async function lobMake() {
  await lobPrep(); if (LOB.built) return; const t0 = performance.now(); if (!START.busy || START.done) START.step = 'the lobby';
  if (!renderer) { LK.load(); if (!await init3DSoon('lobby')) throw new Error('no 3D here'); }
  LOB.times.gl = Math.round(performance.now() - t0); const B = LOB.B, low = !renderer.capabilities.isWebGL2, small = low ? { generateMipmaps: false, minFilter: THREE.LinearFilter, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping } : null;
  LD.tex.marble = ldTexture(LOB.pics[0], { flipY: false }); LD.tex.carpet = ldTexture(LOB.pics[1], { flipY: false }); LD.tex.paper = ldTexture(LOB.paper); LD.tex.signs = ldTexture(LOB.signs); LD.tex.clock = ldTexture(LOB.clock, Object.assign({ generateMipmaps: false, minFilter: THREE.LinearFilter, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping }, small)); await lobRun(wallInit(), 'pictures');
  await lobRun(ldSteps(B, LOB.light), 'buffers'); await lobBreath(); ldBooks([...LOB.put.keys()]); await lobBreath(); LD.cam = new THREE.PerspectiveCamera(T.fov, 1, 0.05, 60); LD.cam.rotation.order = 'YXZ'; await lobRun(mirBuild(), 'the glass'); await lobBreath(); lobClock(true); await lobBreath(); LOB.times.buffers = Math.round(performance.now() - t0);
  const own = [LD.batches[0], LD.halo, lobSkinWarm(), MIR.glass].concat(mirSimple() ? [MIR.still] : []); if (!await shadersFirst(own, null, 60000, 8)) throw new Error('the shader of the lobby was not ready after a minute'); LOB.times.shader = Math.round(performance.now() - t0);
  const gl = renderer.getContext(); for (const o of own) for (const p of askedFor(o.material)) if (gl.getProgramParameter(p.program, gl.LINK_STATUS) === false && !gl.isContextLost()) throw new Error('the shader of the lobby does not work here: ' + gl.getProgramInfoLog(p.program));
  // (the lobby's shadows are made last. Somebody who taps the door meanwhile is let in at once: they are finished behind him)
  await lobBreath(); await lobRun(lobWarm(), 'first use'); await lobBreath(); ldTime(LOB.env = lkDayLevel(st.time)); await lobRun(ldMirror(), 'mirror'); await chipDone(20000); if (!LOB.opening && SHADE.want('soft')) { const made = shadeLobReady(); while (!LOB.opening && await Promise.race([made.then(() => false), new Promise(r => setTimeout(() => r(true), 40))])); } LOB.built = true; LOB.times.ready = Math.round(performance.now() - t0);
}
function* lobWarm() { // each picture goes to the chip by itself, with a breath between
  for (const k of ['light', 'marble', 'carpet', 'paper', 'signs', 'art', 'clock']) { if (LD.tex[k]) renderer.initTexture(LD.tex[k]); yield; }
}

// ---------- going there ----------
async function lobGo(at) {   // at: where to stand (x, z, turned to), else at the door or where he stood
  if (LOB.on || LOB.opening) return; const direct = !!FP.direct, front = FP.on || direct, t0 = performance.now(); closeAll(); lensTo(1, true); if (input.mouseLook) stopMouseLook();
  LOB.opening = true; START.want = false;
  if (front) { FP.skip(); document.body.classList.remove('infront'); const l = $('loading'); l.classList.remove('gone', 'hidden', 'still'); startSay('Opening the lobby\u2026'); if (!LOB.built) startWay(); } else { settleAnchor(); if (!LOB.built) toast('Opening the lobby\u2026', 4000); }
  try { await lobReady(); } catch (e) { safeLog('the lobby: ' + e.message); LOB.opening = null; LOB.failed = true; if (FP.on) return; if (!direct) toast('The lobby cannot be shown on this device. Its books are on the page Books worth reading.', 6000); startWay(null); if (front) { START.want = false; frontShow(); } return; }
  LOB.opening = null; if (FP.on) return;   // he went back to the front page meanwhile
  if (!front) await lobFade(1); pl.falling = false; pl.vx = pl.vy = pl.vz = 0; pl.fallT = 0; pl.fallFrom = null; LOB.on = LOB.seen = true; BabelTime.here(true); LOB.going = null; LOB.glide = null; if (at) lobSpawn(at); else if (!LOB.kept) lobSpawn(); LOB.kept = false; document.body.classList.add('inlobby'); lobSize(); lobContents(); LOB.key = '';
  lobFrame(performance.now(), 0); mpEnter(); startWay(null); $('loading').classList.add('hidden'); setTimeout(() => { if (!FP.on && LOB.on) $('loading').classList.add('gone'); }, 900); updateHud(true); lobFade(0); startLoop(); LOB.times.shown = Math.round(performance.now() - t0); saveSoon(); recEvent('lobby', 'in');
  if (!LS.get('lobbyHint', 0)) { LS.set('lobbyHint', 1); toast(matchMedia('(pointer:coarse)').matches ? 'Tap a book, a door or a picture. Left thumb walks, right thumb looks. A mirror hangs behind you.' : 'Click to look around. Walk up to a book, a door or a picture, then click it or press E. WASD walks. A mirror hangs behind you.', 6500, true); }
  setTimeout(worldQuiet, 350);   // the library is built from here on, in small steps
}
function lobSpawn(near) { const s = near || LOBBY.SPAWN[0]; Object.assign(LOB.me, { x: s[0], y: 0, z: s[1], yaw: near ? near[2] || 0 : 0, pitch: near && near[3] != null ? near[3] : -0.02 }); lobStill(); }
// where he stands, for the saved state: on the floor and by himself. Back in again he stands there (front.js, first-app.js)
const lobHere = () => (LOB.on || LOB.kept) && LOB.me.y < 0.02 && !LOB.sit ? [LOB.me.x, LOB.me.z, LOB.me.yaw, LOB.me.pitch].map(v => +v.toFixed(3)) : undefined;
const lobSavedSpot = s => { const a = s && s.lobAt, B = LOBBY.BOUNDS; return !LOB.seen && Array.isArray(a) && a.length === 4 && a.every(Number.isFinite) && a[0] * 100 > B.x0 && a[0] * 100 < B.x1 && a[1] * 100 > B.z0 && a[1] * 100 < B.z1 ? a : undefined; };
function worldQuiet() { if (START.done || worldP || !LOB.on) return; worldGo(true); }
const lobFade = v => { const f = $('lobFade'); f.style.opacity = v; return new Promise(r => setTimeout(r, v ? 230 : 0)); };
// ---------- leaving: something sets a place in the library (teleport), or a door leads back to where st still is ----------
function lobLeave() {
  if (!LOB.on || LOB.going) return; LOB.going = { t: performance.now() }; START.want = true; if (START.done) { lobOut(); return; }
  $('lobWait').classList.remove('hidden'); if (input.mouseLook) stopMouseLook(); worldQuiet();   // (its button needs the mouse)
}
function lobStay() { // he does not want to wait for the library after all
  if (!LOB.going) return; LOB.going = null; START.want = false; $('lobWait').classList.add('hidden'); const b = LOB.before; LOB.before = null; if (b) { setPlace(b.floor, b.seg, b.recipe); Object.assign(st, b.pose); updateHud(true); }
}
async function lobOut() { // called when the library is ready, too (worldShow, start.js)
  if (!LOB.on || LOB.leaving) return; LOB.leaving = true; $('lobWait').classList.add('hidden'); closeAll(); const p = npcAgain(); inPieces({ next: () => LOB.leaving ? p.next() : { done: true } }, 'world', null, 'npcAgain').catch(() => { }); await lobFade(1); LOB.leaving = false; lobClose(); LOB.before = null; START.want = true; START.been = FP.used = true; FP.goal = 'library';
  $('loading').classList.add('gone', 'hidden'); LK.snapTime(); updateHud(true); startGoing(); if (typeof NEAR !== 'undefined') NEAR.first = false; lastT = performance.now(); acc = 0; startLoop(); render(); saveSoon(); requestAnimationFrame(() => requestAnimationFrame(() => lobFade(0))); recEvent('lobby', 'out');   // the people near the door get their detailed bodies one a frame, not all in the first picture
}
function lobClose() { // the room is put away (its shapes and pictures stay in memory; the large picture it is drawn into does not)
  lobStill(); LOB.on = false; wallDull(); BabelTime.here(false); LOB.going = null; LOB.glide = null; mirReset(); document.body.classList.remove('inlobby'); $('lobWait').classList.add('hidden'); if (LOB.rt) { LOB.rt.dispose(); LOB.rt = null; } if (input.mouseLook) stopMouseLook(); lensTo(1, true); const a = $('aim'); a.classList.add('hidden'); a.classList.remove('tight'); NOTES.was = NOTES.col = null; notesLook(''); a._html = ''; a.style.left = a.style.top = a.style.bottom = ''; $('cross').classList.remove('hot', 'glass'); resize(); if (STILL) { STILL.kept = false; STILL.dyn = ''; }
}

// ---------- the picture ----------
// how many points it is drawn with: begins modest, and climbs while pictures come quickly (its shader is light, so it soon ends at full sharpness)
const LOBPX = [0.25e6, 0.45e6, 0.8e6, 1.3e6, 2.1e6, 3.4e6];
function lobPr() { const q = LK.quality, i = q === 'Low' || q === 'Safe' ? 1 : q === 'Medium' ? 2 : q === 'High' ? 4 : q === 'Ultra' ? 5 : LOB.lv; return Math.min(window.devicePixelRatio || 1, Math.sqrt(LOBPX[i] / (LK.vw() * LK.vh()))); }
function lobSize() {
  LK.sized(); const w = LK.vw(), h = LK.vh(), pr = LOB.sharp || window.__forcePR || lobPr(); LOB.pr = pr; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); LD.cam.aspect = w / h; LD.cam.updateProjectionMatrix(); LOB.key = '';
  const W = renderer.domElement.width, H = renderer.domElement.height; if (LOB.rt && (LOB.rt.width !== W || LOB.rt.height !== H)) { LOB.rt.dispose(); LOB.rt = null; }
  if (!LOB.rt && renderer.capabilities.isWebGL2 && !SAFE.on && !LOB.flat) { LOB.rt = new THREE.WebGLMultisampleRenderTarget(W, H, { format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, stencilBuffer: true }); LOB.rt.samples = Math.min(4, renderer.capabilities.maxSamples || 4); LOB.rt.texture.generateMipmaps = false; }
}
addEventListener('resize', () => { if (LOB.on) lobSize(); });
function lobDraw(now) {
  const m = LOB.me, c = LD.cam; c.position.set(m.x, m.y + LOB.eye + MIR.lift, m.z); c.rotation.set(m.pitch, m.yaw, 0); if (c.zoom !== LENS.k || c.fov !== T.fov) { c.zoom = LENS.k; c.fov = T.fov; c.updateProjectionMatrix(); }
  shadeLob(); const key = [m.x, m.y + LOB.eye + MIR.lift, m.z, m.pitch, m.yaw, c.zoom, LD.day, LOB.bust, LOB.pr].map(v => +v.toFixed(5)).join(); if (key === LOB.key && LD.still !== '') { LOB.kind = 'still'; return; } LOB.key = key; LD.still = 'x'; LOB.kind = 'full';
  if (LK.out0) LK.out0.dispose(), LK.out0 = null; renderer.setClearColor(0x000000, 1); const rt = LOB.rt; renderer.autoClear = !mirDraw(c, rt); renderer.setRenderTarget(rt || null); renderer.render(LD.scene, c); renderer.autoClear = true; LD.stats.tris = renderer.info.render.triangles; LD.stats.calls = renderer.info.render.calls;
  if (rt) { const gl = renderer.getContext(), S = renderer.state, f = renderer.properties.get(rt); S.bindFramebuffer(gl.READ_FRAMEBUFFER, f.__webglFramebuffer); S.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); gl.blitFramebuffer(0, 0, rt.width, rt.height, 0, 0, rt.width, rt.height, gl.COLOR_BUFFER_BIT, gl.NEAREST); S.bindFramebuffer(gl.READ_FRAMEBUFFER, f.__webglMultisampledFramebuffer); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_STENCIL_ATTACHMENT]); S.bindFramebuffer(gl.READ_FRAMEBUFFER, null); renderer.setRenderTarget(null); if (!LOB.asked) { LOB.asked = true; if (gl.getError()) { LOB.flat = true; LOB.rt.dispose(); LOB.rt = null; lobSize(); } } }
}
function lobAuto(dt) { // like Auto in the library: only pictures in motion count
  if (LK.quality !== 'Auto' || window.__forcePR || LOB.kind !== 'full' || dt <= 0 || dt > 0.5) return; const a = LOB.auto || (LOB.auto = { n: 0, sum: 0, cap: LOBPX.length - 1, wait: 12 }); if (a.wait > 0) { a.wait--; return; } a.n++; a.sum += dt; if (a.n < 30) return; const ms = a.sum / a.n * 1000; a.n = a.sum = 0; LOB.ms = ms;
  const full = lobPr() >= (window.devicePixelRatio || 1) - 0.01; if (ms > 30 && LOB.lv > 0) { LOB.lv--; a.cap = Math.min(a.cap, LOB.lv); a.wait = 10; lobSize(); } else if (ms < 19 && LOB.lv < a.cap && !full && START.done) { LOB.lv++; a.wait = 10; lobSize(); }
}

// ---------- walking: lobby-move.js ----------
const lobRoom = m => m.x > LOBBY.MAIN.x1 + 0.2 ? 'gal' : 'main';
function lobGlide(x, z, yaw, pitch) { const m = LOB.me; let t = (yaw - m.yaw) % (2 * Math.PI); if (t > Math.PI) t -= 2 * Math.PI; if (t < -Math.PI) t += 2 * Math.PI; LOB.glide = { a: Object.assign({}, m), b: { x, z, pitch: pitch || 0 }, turn: t, t: 0, d: Math.max(0.35, Math.min(1.3, Math.hypot(x - m.x, z - m.z) / 5)) }; }
// in front of something: p is one of the boxes one can aim at (its z axis looks out to where you stand)
function lobFront(p, d, look) { const x = p.x + p.s * d, z = p.z + p.c * d; lobGlide(x, z, Math.atan2(x - p.x, z - p.z), Math.atan2((look == null ? p.y : look) - LOB.eye, d)); }

// ---------- doors ----------
const lobOpen = k => k === 'next' ? wallMore() : START.done && (k !== 'last' || !!START.been);   // may this door be walked through now?
function lobDoors(dt) {
  const m = LOB.me; for (const d of LOB.B.doors) {
    const dx = m.x - d.x, dz = m.z - d.z, u = dx * d.c - dz * d.s, v = dx * d.s + dz * d.c, want = lobOpen(d.key) && (LOB.going && LOB.going.door === d.key || Math.abs(u) < 1.15 && v < 2.1 && v > -1) && lobRoom(m) === d.room ? 1 : 0, a = LOB.at[d.key] || 0; let n = a + Math.max(-2.2 * dt, Math.min(2.2 * dt, want - a));
    if (n !== a) { LOB.at[d.key] = n; const e = n * n * (3 - 2 * n); for (const l of LD.leaves) if (l.key === d.key) l.m.rotation.y = -l.side * e * 1.45; LOB.bust++; }
    if (v < -0.10 && Math.abs(u) < 0.8 && n > 0.5 && !LOB.going && !LOB.through) { LOB.through = d.key; lobDoor(d.key, true); setTimeout(() => { LOB.through = null; }, 600); }
  }
  const lit = START.done ? 1 : 0.16 + 0.10 * Math.sin(performance.now() * 0.0028); for (const d of LOB.B.doors) { const f = LD.fans[d.key]; if (!f) continue; const on = lobOpen(d.key), k = on ? 1.5 : d.key === 'next' || START.done ? 0.10 : lit, day = LD.day, c = [k, k * (0.80 + 0.15 * day), k * (0.52 + 0.36 * day)]; if (Math.abs(f.x - c[0]) > 0.012) { f.set(...c); LOB.bust++; } }
}
function lobBack(k) { const d = LOB.B.doors.find(q => q.key === k), m = LOB.me; if (!d) return; m.x = d.x + d.s * 1.1; m.z = d.z + d.c * 1.1; }
function lobDoor(k, walked) { // through a door
  if (k === 'next') { wallTurn(1, walked); return; }
  if (k === 'marks') { if (walked) lobBack(k); lobMarks(); return; }
  if (k === 'last') { if (!START.been) { if (walked) lobBack(k); toast('You have not been in the library yet. Start or Random lead there.', 3500); return; } lobKeep(); lobLeave(); return; }
  if (walked && !START.done) { lobBack(k); }
  if (k === 'start') quickBook('first', 0); else if (k === 'random') $('mRand').click();
}
function lobKeep() { if (!LOB.before) LOB.before = { floor: st.floor, seg: st.seg, recipe: st.recipe, pose: { x: st.x, y: st.y, z: st.z, yaw: st.yaw, pitch: st.pitch } }; }   // in case he changes his mind while the library is still being built

// ---------- signs: what they say hangs on what is ready ----------
const LOBEDGE = ['Top left', 'Top middle', 'Top right', 'Left end', 'Origin', 'Right end', 'Bottom left', 'Bottom middle', 'Bottom right'], LOBBOOKS = ['First book', 'Middle book', 'Last book'];
const LOBKEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '#', '0', ':'];
const lobSub = k => { const wait = 'Getting ready'; if (k === 'next') return wallMore() ? '' : 'Nothing there yet'; if (k === 'last') return START.been ? lobPlace() : 'You have not been there yet'; if (k === 'marks') return bookmarks.length ? bookmarks.length + (bookmarks.length === 1 ? ' place' : ' places') : 'None yet'; if (!START.done) return wait; return k === 'start' ? 'Floor 0, the first book' : k === 'random' ? 'Anywhere at all' : k === 'edges' ? 'Corners, ends and the middle' : ''; };
const lobPlace = () => { const f = numParts(st.floor), s = numParts(st.seg), one = p => p.plain ? p.text : p.sign + p.m.slice(0, 4) + '\u00d710^' + p.e; return 'Floor ' + one(f) + (f.plain && s.plain ? ', segment ' + one(s) : ''); };
let lobFace = null;
function lobDrawing() { // the page on the easel: rings, drawn with letters
  if (lobFace) return lobFace; const S = ' .:-=+*#%@'; return lobFace = Array.from({ length: 40 }, (_, y) => Array.from({ length: 80 }, (_, x) => { const u = (x - 39.5) / 40, v = (y - 19.5) / 20, r = Math.hypot(u, v), a = Math.atan2(v, u); if (r > 0.97) return ' '; const k = 0.5 + 0.5 * Math.sin(r * 15 - a * 3); return S[Math.max(0, Math.min(9, Math.round(k * k * (1.1 - 0.5 * r) * 9)))]; }).join(''));
}
// ---------- the dictionaries: which language stands in which place of their case. Every continent begins on a shelf of its own where there is room for that, its name on the shelf's edge ----------
const LOBDICT = { at: null, edges: null };
function lobDicts() { // place -> language
  if (LOBDICT.at) return LOBDICT.at; const { ROWS, PER } = LOBBY.DICTS, N = ROWS * PER, L = DICT.langs(), of = p => L.filter(l => l.part === p).sort((a, b) => a.name.localeCompare(b.name)), G = [['Europe', 'North America'], ['Asia', 'South America'], ['Africa', 'Oceania', 'Old languages']], at = new Array(N).fill(null), begins = [], rows = G.reduce((n, g) => n + Math.ceil(g.reduce((m, p) => m + of(p).length, 0) / PER), 0) <= ROWS; let i = 0;
  for (const g of G) { if (rows) i = Math.ceil(i / PER) * PER; for (const p of g) { const M = of(p); if (!M.length) continue; if (i < N) begins.push([i, p]); for (const l of M) { if (i < N) at[i] = l; i++; } } } if (i > N) at[N - 1] = { more: true, name: 'All languages' };
  LOBDICT.edges = Array.from({ length: ROWS }, (_, k) => { const E = begins.filter(b => b[0] >= k * PER && b[0] < (k + 1) * PER).map(b => [b[0] - k * PER, b[1]]), before = begins.filter(b => b[0] < k * PER).pop(); if (before && at[k * PER] && (!E.length || E[0][0] > 3)) E.unshift([0, before[1]]); return E; }); return LOBDICT.at = at;
}
function lobDictName(n) { const l = lobDicts()[n]; if (!l) return {}; const m = /^(.+?) \((.+)\)$/.exec(l.name) || (l.name.length > 11 && /^(\S+) (\S+)$/.exec(l.name)); return m ? { a: m[1], a2: m[2] } : { a: l.name }; }
function lobDictEdge(k) { lobDicts(); const i = +k[2], half = k[3] === 'b' ? 1 : 0, P = LOBBY.DICTS.PER / 2; return { names: LOBDICT.edges[i].filter(e => (e[0] >= P) === !!half).map(e => [(e[0] - half * P) / P, e[1]]) }; }
function lobText(q) { const k = q.key; if (/^dn\d+$/.test(k)) return lobDictName(+k.slice(2)); if (/^de\d[ab]$/.test(k)) return lobDictEdge(k); const t = LOB.B.things.find(x => x.id === k), n = +k.slice(1); if (k === 'shade') return {}; if (k === 'easel') return { rows: lobDrawing() }; if (/^e\d$/.test(k)) return { a: LOBEDGE[n] }; if (/^b\d$/.test(k)) return { a: LOBBOOKS[n] }; if (/^k\d+$/.test(k)) return { a: LOBKEYS[n] }; if (k === 'arch') return { a: 'Gallery', b: 'Pages that players painted' }; if (k === 'next') return { a: wallNext(), b: lobSub(k) }; return { a: k === 'yours' && lobVisitors().length ? 'Your books \u00b7 Found by visitors' : t ? t.name : '', b: t && (t.kind === 'door' || t.kind === 'panel') ? lobSub(k) : '', on: START.done }; }
const lobSigns = all => { runAll(lobSignSteps(all)); };
function* lobSignSteps(all) { // draws again what has changed
  const g = LOB.signs.getContext('2d'); let n = 0; for (const q of LOB.B.signs) { const x = lobText(q), s = JSON.stringify([x.a, x.b, x.on, !!x.rows, x.a2, x.names]); if (!all && LOB.sign[q.key] === s) continue; LOB.sign[q.key] = s; ldSign(g, q, x); n++; yield; } if (n && LD.tex.signs) { LD.tex.signs.image = pixelsOf(LOB.signs); LD.tex.signs.needsUpdate = true; LOB.bust++; }
}
function lobClock(force) { // the wall clock and the day under it, once a minute of the library's time
  const m = Math.floor(BabelTime.hands()), k = m + '|' + Math.floor(st.time / 1440); if (!force && (k === LOB.min || BabelTime.quick && performance.now() - LOB.minT < 100)) return; LOB.min = k; LOB.minT = performance.now(); const c = LOB.clock, g = c.getContext('2d'), a = document.createElement('canvas'); a.width = a.height = 256; FACES.clock(keptPen(a), 256, 256); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 341); g.drawImage(a, 0, 0); a.height = 51; FACES.daysign(a.getContext('2d'), 256, 51); g.drawImage(a, 0, 341 - 51); if (LD.tex.clock) { LD.tex.clock.image = pixelsOf(c); LD.tex.clock.needsUpdate = true; } LOB.bust++;
}

// ---------- the books on the shelves: the ones of the front page, as they stand there (front-page.js) ----------
function lobLists() {
  const rows = FP.rowList(), all = r => FP.items(r), mine = b => b.kind === 'own' || b.kind === 'find', more = rows.slice(2).flatMap(all);
  return { worth: all('A').filter(b => !mine(b) && !/^(new|series)$/.test(b.kind)), curios: all('B').filter(b => !mine(b) && b.kind !== 'series'), pairs: rows.flatMap(all).filter(b => b.kind === 'series'), yours: all('A').concat(all('B')).filter(mine).concat(more.filter(b => b.kind !== 'series'), [FP.item('new')]) };
}
// "Found by visitors" (found.js) has no case of its own (the room's light is baked): the lower shelf of "Your books" is theirs while there are any
const lobVisitors = () => window.BabelFound ? BabelFound.entries() : [];
function lobShelves() { // which book stands in which place
  const L = lobLists(), put = new Map(), N = LOBBY.CASE.SLOTS, by = {}; for (const s of LOB.B.slots) (by[s.id] = by[s.id] || []).push(s);
  const V = lobVisitors(), half = LOBBY.CASE.COLS;
  for (const id of ['worth', 'curios', 'yours']) { const S = by[id]; if (!S) continue; const N = id === 'yours' && V.length ? half : LOBBY.CASE.SLOTS, l = L[id], pages = l.length > N ? Math.ceil(l.length / (N - 1)) : 1, p = (LOB.page[id] || 0) % pages, show = pages > 1 ? l.slice(p * (N - 1), (p + 1) * (N - 1)) : l; show.forEach((b, i) => put.set(S[i].no, { item: b, slip: b.kind === 'new' ? 'Add your own' : b.slip || FP.ed(b).title })); if (pages > 1) put.set(S[N - 1].no, { more: id, slip: 'More books' }); }
  if (by.yours && V.length) { const S = by.yours, room = S.length - half, l = V.length > room ? V.slice(0, room - 1) : V; l.forEach((e, i) => put.set(S[half + i].no, { found: e, slip: e.title.length > 44 ? e.title.slice(0, 42) + '\u2026' : e.title })); if (V.length > room) put.set(S[S.length - 1].no, { foundAll: true, slip: 'All of them' }); }
  if (by.pairs) L.pairs.slice(0, 4).forEach((s, i) => FP.serOf(s.ser.id).slice(0, 2).forEach((v, k) => put.set(by.pairs[i * 2 + k].no, { item: v, pair: s, slip: v.slip })));
  if (by.table) lobTable().slice(0, 4).forEach((x, i) => put.set(by.table[i].no, { shared: x, slip: x.name }));
  const g = LOB.paper.getContext('2d'), old = LOB.put; let n = 0; for (const [no, x] of put) { const was = LOB.slip && LOB.slip[no]; if (was !== x.slip) { ldSlip(g, no, x.slip); (LOB.slip = LOB.slip || {})[no] = x.slip; n++; } } const same = old.size === put.size && [...put.keys()].every(k => old.has(k)); LOB.put = put;
  if (LOB.built) { if (n) { LD.tex.paper.image = pixelsOf(LOB.paper); LD.tex.paper.needsUpdate = true; LOB.bust++; } if (!same) { ldBooks([...put.keys()]); LOB.bust++; } }
}
function lobContents() { lobShelves(); lobSigns(); }

// ---------- what you carry is in your hands here, too: the book in the right one, the pile on the left arm (as heldPlace does it in the library) ----------
const LOBHAND = { key: '', m: null };
function lobHand() {
  const L = CARRY.list, n = LENS.k < 1.9 && !HV.wall ? L.length : 0, inHand = n && held && held.kind === 'book' ? 1 : 0, c = LD.cam, key = [n, inHand, c.aspect.toFixed(3), T.fov].join(); if (key === LOBHAND.key) return; LOBHAND.key = key; LOB.bust++;
  if (LOBHAND.m) { c.remove(LOBHAND.m); LOBHAND.m.geometry.dispose(); LOBHAND.m = null; } if (!n) return; if (!c.parent) LD.scene.add(c);
  const t = Math.tan(T.fov * Math.PI / 360), H = HOLD.book, th = t * H[2], tw = Math.min(th * c.aspect, th * 0.9), at = []; if (inHand) at.push([H[0] * tw, H[1] * th, -H[2], H[3], H[4], H[5]]);
  const m = Math.min(12, n - inHand), D = 1.05, ph = t * D, land = Math.min(1, Math.max(0, c.aspect - 0.6)), px = -ph * c.aspect * (0.7 - 0.175 * land), py = -ph * (0.80 + 0.036 * m); for (let i = 0; i < m; i++) { const w = hash01(i + 1, 77), v = hash01(i + 1, 78); at.push([px + (w - 0.5) * 0.02, py + (i + 0.5) * (BH * 2 + 0.001), -D + (v - 0.5) * 0.02 - i * 0.008, 0.2, 0.42 + (w - 0.5) * 0.24, 0]); }
  const light = new Uint8Array(4000).fill(118), white = [(LOB.B.LM.W - 1.5) / LOB.B.LM.W, (LOB.B.LM.H - 1.5) / LOB.B.LM.H], P = LOBBY.PAPER, w = [(P.white[0] + 8) / P.S, 1 - (P.white[1] + 8) / P.S], list = [], K = 0.25;
  for (const q of at) { const M = new THREE.Matrix4().compose(_c1.set(q[0], q[1], q[2]), _q1.setFromEuler(_e1.set(q[3], q[4], q[5], 'XYZ')), _one).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)).multiply(new THREE.Matrix4().makeTranslation(0, -LOBBY.BK.H / 2, 0)).premultiply(new THREE.Matrix4().makeScale(K, K, K)), G2 = LOBBY.bookGeo(); for (const [fin, l] of [['leather', G2.cover], ['leather', G2.leather], ['gilt', G2.gilt]]) { const g = GEO.merge(l).applyMatrix4(M), U = g.attributes.uv.array; if (l !== G2.cover) for (let i = 0; i < U.length; i += 2) { U[i] = w[0]; U[i + 1] = w[1]; } list.push(ldPiece({ n: g.attributes.position.count, fin, g, at: 0 }, light, white)); } }
  LOBHAND.m = new THREE.Mesh(ldGeometry(list), LD.matOf('paper', 'main')); LOBHAND.m.frustumCulled = false; c.add(LOBHAND.m);
}
function lobLetGo(b) { // put down here, a book is back in its place in the library; anything else is gone
  b = b || held && held.kind === 'book' && held.book; if (!b) { setHeld(null); toast('It is gone.'); return; } putBookBack(b);
}

// ---------- the table: books that came with a link ----------
const lobTable = () => { const L = LS.get('shared', []).filter(x => x && x.got), P = window.BabelShare && BabelShare.pending; if (P && !L.some(x => JSON.stringify(x.got) === JSON.stringify(P))) L.unshift({ got: P, name: 'A book for you', at: 0, fresh: true }); return L; };
function lobShared(got, name) { // share-app.js: a shared book was opened. It lies on the table from now on
  const L = LS.get('shared', []).filter(x => x && x.got && JSON.stringify(x.got) !== JSON.stringify(got)); L.unshift({ got, name: String(name || 'A shared book').slice(0, 60), at: Date.now() }); LS.set('shared', L.slice(0, 4)); if (LOB.on) lobContents();
}

// ---------- what can be done with a book here ----------
const lobKey = x => x.shared ? 's|' + JSON.stringify(x.shared.got) : x.item ? x.item.id + '|' + (x.item.make ? '' : FP.ed(x.item).lang) : '';
const LOBAT = new Map();   // where a book of the lobby really stands: key -> { p: promise, c, item (what the label needs), ref }
function lobFind(x) {
  const k = lobKey(x); let q = LOBAT.get(k); if (!q) { q = { c: null, item: null, p: null }; LOBAT.set(k, q); if (LOBAT.size > 80) LOBAT.delete(LOBAT.keys().next().value);
    q.p = (async () => { if (x.shared) { const S = BabelShare, ref = q.ref = await shareRead(x.shared.got, x.shared.fresh ? S.loading : null); if (ref.head) { const o = await shareOwn(ref); q.own = o.b; return o.c; } const [c, runs] = await sharePlace(ref); q.runs = runs; return c; } return frontCoords(x.item.id, x.item.make ? undefined : FP.ed(x.item).lang); })().then(c => { q.c = c; q.item = { kind: 'book', book: Object.assign({ df: Infinity, ds: Infinity }, c) }; return q; }); q.p.catch(e => { q.err = e; LOBAT.delete(k); }); }
  return q;
}
async function lobWith(x, fn, quiet) { let q; try { q = await withWork('Finding its place\u2026', () => lobFind(x).p, 60000); } catch (e) { if (!e.cancelled) toast((x.shared ? 'The shared book could not be opened: ' : 'Its place could not be found: ') + e.message, 4500); return; } return fn(q); }
function lobTake(x) { lobWith(x, q => { const b = fullBook(q.c); if (CARRY.list.some(y => sameBook(y, b))) { toast('You already carry this book.', 2500); return; } if (takeBook(b)) toast('You take ' + bookNo(b) + '. It is with you in the library, too.', 3000); }); }
function lobReadBook(x, lang) {
  if (!x.shared) { frontRead(x.item.id, lang != null ? lang : FP.ed(x.item).lang); return; }
  lobWith(x, q => { lobGot(x); if (q.own) { q.own.trail = []; showBook(q.own, { page: q.ref.page, start: true }); } else openBookAt(q.c, { page: q.ref.page || 0, recipe: q.ref.w ? null : q.c.r, runs: q.runs, start: true }); });
}
function lobGot(x) { if (!x.shared.fresh) return; const S = BabelShare; S.note.gone(); if (S.pending === x.shared.got) S.pending = null; const q = LOBAT.get(lobKey(x)); lobShared(x.shared.got, lobName(q)); }
function lobName(q) { if (!q || !q.ref) return ''; const r = q.ref; if (r.w) { const b = FP.item(r.w[0]); return b ? b.slip || FP.ed(b).title : ''; } if (r.head) return r.head.title || ''; const b = r.r && r.r.b; return b && b.t ? b.t.replace(/\s+/g, ' ').trim().slice(0, 34) : 'Book ' + BM.fmtInt((q.c || { vol: 0 }).vol + 1); }
function lobBook(x) { // the list for one place on a shelf or on the table
  if (x.foundAll) return [['See all of them', () => BabelFound.list()]];
  if (x.found) { const e = x.found, walk = e.kind === 'place' || e.kind === 'text'; return [[e.kind === 'link' ? 'Open the page' : 'Read', () => BabelFound.open(e, 'read')]].concat(walk ? [['Walk to it', () => { lobKeep(); BabelFound.open(e, 'walk'); }]] : [], [['About it, and report', () => BabelFound.list(e.id)]]); }
  if (x.more) return [['See more books', () => { LOB.page[x.more] = (LOB.page[x.more] || 0) + 1; lobShelves(); }]];
  if (x.shared) { const A = [['Read', () => lobReadBook(x)], ['Take', () => { lobTake(x); }], ['Go there', () => lobWith(x, q => { lobGot(x); lobKeep(); standBefore(q.c, lobName(q)); })]]; if (!x.shared.fresh) A.push(['Take it off the table', () => { LS.set('shared', LS.get('shared', []).filter(y => JSON.stringify(y.got) !== JSON.stringify(x.shared.got))); lobContents(); }]); return A; }
  const b = x.item; if (b.kind === 'new') return [['Paste a text', () => FP.act('paste', 'new')], ['Choose a file', () => FP.act('file', 'new')]];
  if (b.kind === 'life' && !FP.life) return [['Answer the questions', () => lifeOpen()]];
  const e = FP.ed(b), at = FP.at[b.id + '|' + e.lang] || {}, A = [[at.p > 0 && !at.end ? 'Read on, page ' + (at.p + 1) : 'Read', () => lobReadBook(x)], ['Take', () => lobTake(x)], ['Go there', () => { lobKeep(); frontWalk(b.id, b.make ? undefined : e.lang); }]];
  if (b.ed && b.ed.length > 1) b.ed.forEach(q => { if (q !== e) A.push(['Read in ' + q.name, () => { FP.lang[b.id] = q.lang; LS.set('lang', FP.lang); lobReadBook(x, q.lang); }]); });
  if (b.kind === 'life') A.push(['Change my answers', () => lifeOpen()]); return A;
}

// ---------- aiming, tapping, using ----------
const _lr = typeof THREE !== 'undefined' ? new THREE.Vector3() : null;
function lobHit(nx, ny) { // the box a line of sight meets first. nx, ny: a point of the picture, -1..1 (none: the middle)
  const c = LD.cam; c.updateMatrixWorld(); const o = c.position, d = _lr.set(nx || 0, ny || 0, 0.5).unproject(c).sub(o).normalize(); let best = null, bt = 60;
  const box = (b, hy, y, pad) => { const ox = o.x - b.x, oz = o.z - b.z, u = ox * b.c - oz * b.s, v = ox * b.s + oz * b.c, du = d.x * b.c - d.z * b.s, dv = d.x * b.s + d.z * b.c; let t0 = 0, t1 = 60; for (const [p, q, h] of [[u, du, b.hx + pad], [o.y - y, d.y, hy + pad], [v, dv, b.hz + pad]]) { if (Math.abs(q) < 1e-9) { if (Math.abs(p) > h) return -1; continue; } let a = (-h - p) / q, e = (h - p) / q; if (a > e) { const s = a; a = e; e = s; } if (a > t0) t0 = a; if (e < t1) t1 = e; if (t0 > t1) return -1; } return t0; };
  for (const b of LOB.B.solids) { if (b.door || b.top < 1.5 && b.top > 1) continue; const h = Math.min(b.top, LOBBY.H), t = box(b, h / 2, h / 2, 0); if (t >= 0 && t < bt) bt = t + 0.5; }   // walls and furniture stand in the way (half a metre of grace: the boxes one aims at lie on them)
  for (const p of LOB.B.picks) { if (p.slot && !LOB.put.has(p.slot.no) || p.off) continue; const t = box(p, p.hy, p.y, 0.01); if (t < 0 || t > bt + 0.02) continue; const w = p.what === 'case' || p.what === 'table' ? t + 0.6 : t; if (!best || w < best.w) best = { p, w, t, d: t }; }
  if (typeof MP !== 'undefined') for (const q of MP.players.values()) { if (!q.fig || q.away || q.hidden || !mpSees(q.x, q.z)) continue; const H = q.sit ? 1.3 : q.low ? 1.1 : 1.75, b = { x: q.x, z: q.z, hx: 0.2, hz: 0.2, c: 1, s: 0 }, t = box(b, H / 2, (q.y || 0) + H / 2, 0); if (t >= 0.3 && t < bt && t < 9 && (!best || t < best.w)) best = { p: Object.assign(b, { what: 'person', who: q, y: q.y + 1.2 }), w: t, t, d: t }; }
  return best;
}
function lobWhat(r) { // { title, acts, x }
  if (!r) return null; const p = r.p, t = LOB.B.things.find(q => q.id === p.id);
  if (p.what === 'book') { const x = LOB.put.get(p.slot.no); return x && { title: x.slip, x, acts: lobBook(x), near: 3.0, d: p.slot.lie ? 0.95 : 0.95 }; }
  if (p.what === 'dict') { const l = lobDicts()[p.n], D = BabelDict; if (!l) return { title: t.name, acts: [], near: 0, d: 1.5, walk: true }; if (l.more) return { title: 'All languages', acts: [['See them', () => D.list()]], near: 2.4, d: 1.1 };
    return { title: D.title(l), sub: BM.fmtInt(l.words) + ' words', acts: [['Open', () => DICT.canOpen(l.code) ? D.read(l.code) : D.lang(l.code)], ['Find a word, volumes', () => D.lang(l.code)], ['Go there', () => D.walk(l.code)], ['All languages', () => D.list(l.part)]], near: 2.4, d: 1.1 }; }
  if (p.what === 'door') { const k = p.key, name = k === 'next' ? wallNext() : t ? t.name : k; return { title: name, sub: lobSub(k), acts: k === 'last' && !START.been || k === 'next' && !wallMore() ? [] : [[k === 'marks' ? 'Show them' : 'Go through', () => lobDoor(k)]], door: k }; }
  if (p.what === 'edge') { return { title: p.text, sub: START.done ? '' : 'Getting ready', acts: [['Go there', () => { lobKeep(); if (p.book) quickBook(p.book, 0); else quickGo(p.row, p.col, 0); }]], near: 4.2, d: 2.6 }; }
  if (p.what === 'desk') return { title: t.name, acts: [['Use', () => { if (p.key === 'find') openSheet('finder'); else lobType(); }]] };
  if (p.what === 'mirror') return { title: 'Mirror', acts: [['Change how you look', () => mirOpen()]], d: 1.6 };
  if (p.what === 'easel') return { title: t.name, acts: [['Paint', () => { if (window.BabelPaint) BabelPaint.open(); else toast('The painter is not in this version yet.', 3000); }]] };
  if (p.what === 'bench') return { title: t.name, acts: [[LOB.sit ? 'Stand up' : 'Sit down', () => lobSit(p.id)]], near: 3.4, d: 1.05 };
  if (p.what === 'person') return { title: p.who.name, acts: sayActs(p.who), near: 9 };
  if (p.what === 'picture') return wallWhat(p);
  if (p.what === 'case' || p.what === 'table') return { title: t.name, acts: [], near: 0, d: p.what === 'case' ? 2.05 : 1.5, walk: true };
  return null;
}
// With mouse and keys one uses a thing only from close by, so nothing takes him anywhere from across the room. A finger's tap is as it was.
const LOBFINE = () => !matchMedia('(pointer:coarse)').matches, lobReach = w => w.near || (w.x ? 3.0 : 3.2), lobFar = (w, r) => !w.walk && r.d > lobReach(w);
function lobType() { $('mGoTo').onclick(); $('gFloor').value = $('gSeg').value = ''; $('gCode').focus({ preventScroll: true }); }
function lobUse(r, tapped) { // Use, E, or a tap
  /*@dev*/ if (LOB.edit) { lobEdTap(r); return; } /*@/dev*/
  if (LOB.sit) { lobStand(); return; } const w = lobWhat(r); if (!w) { if (!tapped) toast('Nothing here. Aim the dot at something, or tap it.'); return; }
  if (tapped && w.near != null && r.d > w.near) { lobFront(r.p, w.d, w.walk ? 1.35 : null); return; }      // far away: first go and stand before it
  if (w.walk) { if (!tapped) lobFront(r.p, w.d, 1.35); return; }
  if (!tapped && LOBFINE() && lobFar(w, r)) { toast('Walk up to it first.', 2000); return; }
  if (!w.acts.length) { toast(w.title + (w.sub ? ': ' + w.sub[0].toLowerCase() + w.sub.slice(1) : '') + '.', 3000); return; }
  recEvent('lobby', w.title); if (w.acts.length === 1) w.acts[0][1](); else offerActs(w.acts, w.x && LOBAT.get(lobKey(w.x)) && LOBAT.get(lobKey(w.x)).item ? { item: LOBAT.get(lobKey(w.x)).item } : null, w.title);
}
function lobQuick(i) { if (LOB.sit) { if (!i) lobStand(); return; } const r = lobHit(), w = lobWhat(r); if (!w || !w.acts[i]) return; if (LOBFINE() && lobFar(w, r)) { toast('Walk up to it first.', 2000); return; } w.acts[i][1](); }
function lobLabel(r, free) { // HTML
  if (LOB.sit) return !free && LOB.sit.phase === 'on' && performance.now() - LOB.sit.at < 9000 ? 'Bench\n' + actsHTML([['Stand up', lobStand]], true).replace(/\n$/, '') : '';   // (whatever one looks at from there: Use gets one up)
  const w = lobWhat(r); if (!w || r.d > (w.x ? 4.2 : w.door ? 9 : 6.5) || w.walk || w.plate && !w.acts.length) return ''; const far = !free && LOBFINE() && lobFar(w, r), A = free || far ? [] : w.acts.slice(0, 3), hint = far && w.acts.length ? '\nWalk up to use' : '';
  if (w.x && (w.x.item && w.x.item.kind !== 'new' && !(w.x.item.kind === 'life' && !FP.life) || w.x.shared && !w.x.shared.fresh)) { const q = lobFind(w.x); return (q.item ? bookLabel({ item: q.item }, A) : esc(w.title) + '\n\u2026\n' + actsHTML(A, true)).replace(/\n$/, '') + hint; }      // a book: the same label as everywhere (interact.js), once its place is known
  if (w.plate && !free) return A.length ? actsHTML(A, true).replace(/data-full="/, '$&' + esc(w.title + (w.sub ? ', ' + w.sub : '')) + ': ') : 'Walk up to it';   // title and name stand on the plate under the frame: only what can be done
  return (esc(w.title) + '\n' + (w.sub ? esc(w.sub) + '\n' : '') + actsHTML(A, true)).replace(/\n$/, '') + hint;
}
function lobAim() {
  const el = $('aim'), hov = HOVER.on && !input.mouseLook ? lobHit(HOVER.x / innerWidth * 2 - 1, 1 - HOVER.y / innerHeight * 2) : null, h = hov ? lobLabel(hov, true).replace(/\n$/, '') : ''; const r = h ? null : lobHit(), html = h || (HOVER.on && !input.mouseLook ? '' : lobLabel(r)); LOB.aim = r;
  aimPut(el, html); el.classList.toggle('hidden', !html); el.classList.toggle('hov', !!h); $('cross').classList.toggle('hot', !h && !!html); $('cross').classList.toggle('glass', !h && !!r && r.p.what === 'mirror' && !!html); $('gl').style.cursor = '';
  const q = h ? hov : r, p = q && q.p, pic = p && p.what === 'picture' && !h; NOTES.thing = html && p && !LOB.sit ? lobRect(p) : null; NOTES.x = h ? HOVER.x : null; NOTES.y = HOVER.y; NOTES.picture = !!pic; NOTES.of = p ? p.what + (p.id || '') + (p.n == null ? '' : p.n) + (p.slot ? p.slot.no : '') : '';
  const m = LOB.me; notesLook(pic && !!WALL.list[p.n] ? [p.n, m.x, m.z, m.yaw, m.pitch].map(v => Math.round(v * 200)).join() : ''); notesLay(); const b = $('bHang'); if (b.offsetWidth) { const R = b.getBoundingClientRect(), t = p && p.what === 'picture' && NOTES.thing; b.classList.toggle('away', !!t && noteHit([R.left, R.top, R.right, R.bottom], t, 2)); }
}
function lobRect(p) { // where a thing of the room lies on the screen (notes.js). A person: with his name and what he says over it
  const hy = p.hy || 0.95, y = p.hy ? p.y : (p.who.y || 0) + 0.93, c = p.what === 'picture' ? wallBox(p) : [0, y, p.hx, hy, p.hz], R = noteRect(LD.cam, Array.from({ length: 8 }, (_, i) => { const a = c[0] + (i & 1 ? c[2] : -c[2]), b = i & 4 ? c[4] : -c[4]; return [p.x + a * p.c + b * p.s, c[1] + (i & 2 ? c[3] : -c[3]), p.z - a * p.s + b * p.c]; }));
  if (R && p.who) for (const e of [p.who.tag, p.who.bub]) if (e && e.offsetWidth) { const q = e.getBoundingClientRect(); R[0] = Math.min(R[0], q.left); R[1] = Math.min(R[1], q.top); R[2] = Math.max(R[2], q.right); } if (R && p.who && !(p.who.bub && p.who.bub.offsetWidth)) R[1] -= 38;   /* room for what he may say */ return R;
}
{ // a short tap is aimed where the finger is. With the mouse, as in the library: a click begins looking about (play.js); while looking, a click uses what is under the dot, if it is close. It never moves one
  const gl = $('gl'); let d = null; const at = e => lobHit(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2);
  gl.addEventListener('pointerdown', e => { if (!LOB.on || LOB.leaving) return; LOB.glide = null; if (e.pointerType === 'mouse') { /*@dev*/ if (LOB.edit) { e.stopImmediatePropagation(); e.preventDefault(); lobEdTap(input.mouseLook ? lobHit() : at(e)); return; } /*@/dev*/ if (!input.mouseLook || e.button) return; const r = lobHit(), w = lobWhat(r); if (w && !w.walk && !lobFar(w, r)) { e.stopImmediatePropagation(); e.preventDefault(); lobUse(r, true); } return; } d = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() }; }, true);
  gl.addEventListener('pointerup', e => { if (!LOB.on || !d || e.pointerId !== d.id) return; const k = d; d = null; if (PAIR && PAIR.pinch || input.restId === e.pointerId) return; if (performance.now() - k.t < 350 && Math.hypot(e.clientX - k.x, e.clientY - k.y) < 11) { const r = at(e); if (r && lobWhat(r)) lobUse(r, true); } }, true);
}

// ---------- every picture (play.js calls this instead of its own work) ----------
function lobFrame(now, dt) {
  fpsN++; fpsT += dt; if (fpsT >= 0.5) { fps = fpsN / fpsT; fpsN = 0; fpsT = 0; updateHud(false); speedShow(); }
  BabelTime.tick(dt); checkDawn(); lensTick(dt); const shut = sheetCovers() && !mnBare(), half = sheetOpen();
  if (!half && !LOB.leaving) lobWalk(dt); else if (!LOB.leaving && (LOB.air || LOB.sit && LOB.sit.phase !== 'on')) lobWalk(dt, true); else LOB.q.vx = LOB.q.vz = 0; lobDoors(dt); mirFrame(now, dt); mpFrame(now, dt); lobClock(); wallTick(dt);
  let day = lkDayLevel(st.time); if (dt > 0 && (BabelTime.gliding || BabelTime.quick)) day = LD.day + Math.max(-dt / 1.2, Math.min(dt / 1.2, day - LD.day));   // eased: joining, and days that fly
  if (Math.abs(day - LD.day) > 0.004 || (day === 0 || day === 1) && day !== LD.day) { ldTime(day); LOB.bust++; } if (Math.abs(day - LOB.env) > 0.2 || (day === 0 || day === 1) && day !== LOB.env) { if (!LOB.envT) { LOB.env = day; LOB.envT = ldMirror(); } } if (LOB.envT && LOB.envT.next().done) LOB.envT = null;
  if (START.done !== LOB.told) { LOB.told = START.done; lobSigns(); } if (now - (LOB.aimT || 0) > 120 && !half) { LOB.aimT = now; lobAim(); } if (half && $('aim')._html) { $('aim').classList.add('hidden'); $('aim')._html = ''; }
  lobHand(); if (!shut && !window.__noRender) lobDraw(now); lobAuto(dt); LK.stats = { calls: LD.stats.calls, tris: LD.stats.tris, kind: LOB.kind === 'full' ? 'full' : 'skip' };
}
function lobHud() { $('wLine').classList.remove('long'); $('wLine').innerHTML = '<b class="lobN">The lobby</b>'; $('wSide').textContent = lobRoom(LOB.me) === 'gal' ? 'Gallery' : 'Main room'; $('wClock').textContent = clockStr(st.time); $('wDay').textContent = dayStr(st.time); $('stairs').classList.add('hidden'); }

// ---------- bookmarks, behind their door ----------
function lobMarks() { $('lobMarkList').innerHTML = $('bmList') ? '' : ''; renderBookmarks(); const el = $('lobMarkList'); el.innerHTML = $('bmList').innerHTML.replace(/ data-del(set)?="[^"]*"/g, ' data-x hidden'); el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { lobKeep(); goBookmark(bookmarks[+b.dataset.go]); }); el.querySelectorAll('[data-x]').forEach(b => b.remove()); openSheet('lobMarkSheet'); }

// ---------- buttons and panels ----------
{
  document.body.appendChild(lobEl('div', 'lobFade'));
  const w = lobEl('div', 'lobWait', '<span>The library is getting ready\u2026</span><button type="button" id="lobStayB">Stay here</button>', 'bar enamel hidden'); $('heldBox').after(w); $('lobStayB').onclick = lobStay;
  const list = lobEl('button', 'bList', '<svg class="i"><use href="#i-books"/></svg>List'); $('hudbtns').prepend(list); list.onclick = () => frontShow('books');
  $('bLobby').onclick = () => { closeAll(); if (LOB.on) toast('You are in the lobby.'); else lobGo(); };
  const s = document.createElement('section'); s.id = 'lobMarkSheet'; s.className = 'sheet hidden'; s.setAttribute('aria-label', 'Bookmarks'); s.innerHTML = '<div class="sh-head"><h2>Bookmarks</h2><button type="button" data-close aria-label="Close"><svg class="i"><use href="#i-close"/></svg></button></div><div class="sh-body"><div class="card" id="lobMarkList"></div></div>'; document.body.appendChild(s); s.querySelector('[data-close]').onclick = () => closeAll();
  window.addEventListener('keydown', e => { if (e.target.matches && e.target.matches('input,textarea,select') || e.repeat || e.ctrlKey || e.metaKey || e.key.toLowerCase() !== 'l' || ed.on || sheetOpen() || FP.on || pose) return; if (LOB.on) { if (START.been) { lobLeave(); } } else if (START.done) lobGo(); });
  FP.after = (old => () => { if (old) old(); if (LOB.on || LOB.built) LOBAT.clear(); })(FP.after);
  window.addEventListener('pagehide', () => { if (LOB.on && !START.done && !START.want) LS.set('starting', null); });   // closed while the library was being built behind the lobby: that is no start that broke off
}
// where nothing is made ready ahead (ahead.js), at least the shapes and letters are made while the front page is up and nothing else goes on: then the room is there soon after the tap
setTimeout(function idle() { if (!FP.on || LOB.prep || LOB.failed || AHEAD.state === 'run' || /^(data|battery|memory|link)$/.test(AHEAD.why)) return; if (!FP.ready || document.hidden || sheetOpen()) { setTimeout(idle, 600); return; } if (FP.goal !== 'lobby' && START.been) return; lobPrep().catch(e => safeLog('the lobby: ' + e.message)); }, 1500);
window.BabelLobby = { get on() { return LOB.on; }, get ready() { return LOB.built; }, go: () => lobGo(), hang: (...a) => wallHang(...a), figure: p => lobFigure(p), me: () => lobMe(), look: { pack: lookPack, open: lookOpen, from: lookFrom, person: lookPerson, random: lookRandom, fix: lookFix } };
/*@dev*/
// dev: buttons of the dev tools
document.querySelectorAll('[data-lob]').forEach(b => b.onclick = async () => {
  const w = b.dataset.lob; closeAll(); if (w === 'day' || w === 'night') { BabelTime.set(Math.floor(BabelTime.now() / 1440) * 1440 + (w === 'day' ? 690 : 1410)); if (BabelTime.mode === 'world') toast('On this page only: the shared clock is the server\u2019s'); return; }
  if (w === 'shared') { const S = BabelShare; lobShared({ code: S.clean(S.encode({ w: ['bottle', 'en'], page: 4 }, layoutSig())) }, 'The Bottle Imp'); }
  if (!LOB.on) { if (FP.on) FP.goal = 'lobby'; await lobGo(); } if (!LOB.on) return; if (w === 'shared') { lobGlide(0.25, -0.75, 0, -0.55); toast('It lies on the table.'); }
  if (w === 'gallery') { toast('Drawing twelve pictures\u2026'); await wallSample(); lobSpawn([7.4, 0, -Math.PI / 2]); toast('Twelve sample drawings hang in the gallery.'); } if (w === 'people') { if (!START.done) { toast('The library is still getting ready: they come with it.'); return; } lobPeopleSample(); lobSpawn(); } if (w === 'edit') lobEdit();
});
Object.assign(BabelLobby.look, { WEAR: LOOKWEAR, LOOKS }); Object.assign(window.BabelLobby, { mirror: ldMirror, LOBPEOPLE, lobPeopleSample, LOB, LD, lobGo, lobLeave, lobHit, lobWhat, lobUse, lobSpawn, lobLists, lobLabel, lobShared, lobFind, lobPrep, lobSigns, lobContents, lobSize, frame: lobFrame });
/*@/dev*/
