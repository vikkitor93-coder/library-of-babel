// =====================================================================
// Dev: moving the lobby's things about. A tap or the list picks a thing; the arrows move it (as you see it), it can be turned, renamed, hidden. What changed is kept as
// { v: 1, set: { id: { x, z, r, name, hide } }, gi: the light that belongs to it } under the name 'lobby' (store.js) and goes to the site with everything else ("Save to the site").
// lobMerge (lobby.js) lays it over the standard room. The light is worked out by lobby-bake.js in a thread of its own after "Save"; until then things carry their old light along.
// =====================================================================
const LED = { on: false, id: '', set: {}, was: '', undo: [], box: null, timer: 0, w: null, gi: null, sure: false };
const ledThing = id => LOB.lay.things.find(t => t.id === id), ledStd = id => LOBBY.THINGS.find(t => t.id === id), ledSigned = t => t && t.kind !== 'bench' && t.kind !== 'frame', ledOnWall = t => t.kind === 'door' || t.kind === 'panel' || t.kind === 'frame';
{
  const s = lobEl('section', 'lobEd', '<div class="led-top"><select id="ledWhat" aria-label="The thing you move"></select><button type="button" id="ledDone">Done</button></div><div class="led-pad"><button type="button" data-led="l" aria-label="Left">\u2190</button><button type="button" data-led="f" aria-label="Away from you">\u2191</button><button type="button" data-led="b" aria-label="Towards you">\u2193</button><button type="button" data-led="r" aria-label="Right">\u2192</button><button type="button" data-led="tl" aria-label="Turn left">\u21ba</button><button type="button" data-led="tr" aria-label="Turn right">\u21bb</button></div><div class="led-row"><button type="button" id="ledName">Rename</button><button type="button" id="ledHide">Hide</button><button type="button" id="ledUndo">Undo</button><button type="button" id="ledStd">As it was</button><button type="button" id="ledSave" class="pri">Save</button></div><p id="ledMsg" role="status"></p>', 'hidden'); document.body.appendChild(s);
  const go = b => { if (!b.dataset.led) return; lobEdStep(b.dataset.led); let n = 0; clearInterval(LED.hold); LED.hold = setInterval(() => { if (++n > 2) lobEdStep(b.dataset.led, true); }, 110); }, end = () => clearInterval(LED.hold);
  s.querySelectorAll('[data-led]').forEach(b => { b.addEventListener('pointerdown', e => { e.preventDefault(); go(b); }); for (const k of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(k, end); b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); lobEdStep(b.dataset.led); } }); });
  $('ledWhat').onchange = () => ledPick($('ledWhat').value, true); $('ledDone').onclick = () => lobEdClose(); $('ledSave').onclick = () => ledSave();
  $('ledHide').onclick = () => { const t = ledThing(LED.id), h = LED.set[LED.id] && LED.set[LED.id].hide; if (!t || t.kind === 'frame') return; ledSet(LED.id, { hide: !h }); };
  $('ledName').onclick = () => { const t = ledThing(LED.id); if (!ledSigned(t)) return; const v = window.prompt('What its sign says', t.name); if (v == null) return; const n = v.replace(/\s+/g, ' ').trim().slice(0, 40); ledSet(LED.id, { name: n && n !== ledStd(LED.id).name ? n : undefined }); };
  $('ledUndo').onclick = () => { const u = LED.undo.pop(); if (u == null) { toast('Nothing to undo.'); return; } LED.set = JSON.parse(u); lobEdBuild(); }; $('ledStd').onclick = () => { if (!LED.set[LED.id]) return; ledKeep(); delete LED.set[LED.id]; lobEdBuild(); };
}
async function lobEdit() {
  if (LED.on) { lobEdClose(); return; } closeAll(); if (!LOB.on) { if (FP.on) FP.goal = 'lobby'; await lobGo(); } if (!LOB.on) return;
  LED.on = LOB.edit = true; LED.set = JSON.parse(JSON.stringify(LOB.lay.set || {})); LED.gi = LOB.lay.own || null; LED.was = JSON.stringify(LED.set); LED.undo = []; $('lobEd').classList.remove('hidden'); document.body.classList.add('lobediting'); ledList(); let best = null, bd = 1e9; for (const t of LOB.lay.things) if (!t.hide && t.kind !== 'frame') { const d = Math.hypot(t.x - LOB.me.x + Math.sin(LOB.me.yaw) * 2, t.z - LOB.me.z + Math.cos(LOB.me.yaw) * 2); if (d < bd) { bd = d; best = t; } } ledPick(best.id);
}
function ledList() { $('ledWhat').innerHTML = LOB.lay.things.map(t => `<option value="${t.id}">${esc(t.name)}${t.hide ? ' (hidden)' : LED.set[t.id] ? ' (changed)' : ''}</option>`).join(''); $('ledWhat').value = LED.id; }
// the frame round the picked thing: all its parts together
function ledPick(id, look) {
  const t = ledThing(id); if (!t) return; LED.id = id; $('ledWhat').value = id; const sg = ledSigned(t), wall = ledOnWall(t); $('ledName').disabled = !sg; $('ledHide').disabled = t.kind === 'frame'; $('ledHide').textContent = t.hide ? 'Show' : 'Hide'; for (const b of document.querySelectorAll('[data-led]')) b.disabled = !!t.hide || wall && /^(f|b|tl|tr)$/.test(b.dataset.led); ledBox();
  if (look && !t.hide) { const b = LED.b3; if (b) { const c = b.getCenter(new THREE.Vector3()), gal = c.x > 6.2, x = gal ? 9.1 : Math.max(-4, Math.min(4, c.x * 0.35)), z = Math.max(-5, Math.min(5.6, gal ? c.z : c.z + (c.z < 0 ? 4 : -4))); LOB.glide = null; Object.assign(LOB.me, { x, z, yaw: Math.atan2(x - c.x, z - c.z), pitch: -0.08 }); } }
}
function ledBox() {
  if (LED.box) { if (LED.box.parent) LED.box.parent.remove(LED.box); LED.box.geometry.dispose(); LED.box = null; } LED.b3 = null; const b = new THREE.Box3(), v = new THREE.Vector3(); for (const p of LOB.B.parts) if (p.id === LED.id) { const a = p.g.attributes.position; for (let i = 0; i < a.count; i++) b.expandByPoint(v.fromBufferAttribute(a, i)); } LOB.bust++; if (b.isEmpty()) return;
  LED.b3 = b.clone(); b.expandByScalar(0.03); LED.box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z)), LED.line || (LED.line = new THREE.LineBasicMaterial({ color: 0xc87a12, depthTest: false, transparent: true }))); LED.box.renderOrder = 9; b.getCenter(LED.box.position); LD.scene.add(LED.box);
}
function lobEdTap(r) { if (!r) return; const p = r.p, id = p.what === 'picture' ? 'pic' + p.n : p.id; if (ledStd(id)) ledPick(id); else toast('This one stays where it is.'); }
const ledKeep = () => { LED.undo.push(JSON.stringify(LED.set)); if (LED.undo.length > 60) LED.undo.shift(); };
function ledSet(id, o, same) { // same: one more step of the same push, one Undo takes all of it back
  if (!same) ledKeep(); const s = Object.assign({}, LED.set[id], o), d = ledStd(id); for (const k in s) if (s[k] === undefined || s[k] === false || (k === 'x' || k === 'z' || k === 'r') && Math.abs(s[k] - d[k]) < 1e-6) delete s[k]; if (Object.keys(s).length) LED.set[id] = s; else delete LED.set[id];
  clearTimeout(LED.timer); LED.timer = setTimeout(lobEdBuild, same ? 160 : 40); const t = ledThing(id); for (const k of ['x', 'z', 'r']) if (o[k] != null && t[k] !== o[k]) { if (LED.box && k !== 'r' && t.kind !== 'frame') LED.box.position[k] += o[k] - t[k]; t[k] = o[k]; } LOB.bust++;
}
function lobEdStep(how, same) {
  const t = ledThing(LED.id); if (!t || t.hide) return; const M = LOBBY.MAIN, r2 = v => Math.round(v * 100) / 100; if (how === 'tl' || how === 'tr') { if (ledOnWall(t)) return; ledSet(t.id, { r: ((t.r + (how === 'tl' ? 15 : -15)) % 360 + 540) % 360 - 180 }, same); return; }
  // as you see it: to the side, or away from you, along the nearer of the two directions of the room
  const y = LOB.me.yaw + { f: 0, l: Math.PI / 2, b: Math.PI, r: -Math.PI / 2 }[how]; let dx = -Math.sin(y), dz = -Math.cos(y); if (Math.abs(dx) > Math.abs(dz)) { dx = Math.sign(dx); dz = 0; } else { dz = Math.sign(dz); dx = 0; }
  if (t.kind === 'frame') { const p = LOB.B.picks.find(p => p.what === 'picture' && 'pic' + p.n === t.id), k = dx * p.c - dz * p.s, all = LOB.B.picks.filter(q => q.what === 'picture' && q !== p && Math.abs(q.c - p.c) < 0.1 && Math.abs(q.s - p.s) < 0.1), x = r2(Math.max(-3, Math.min(3, t.x + k * 0.1))); if (!k) return; const nx = p.x + k * 0.1 * p.c, nz = p.z - k * 0.1 * p.s; if (all.some(q => Math.hypot(q.x - nx, q.z - nz) < 1.7)) { toast('Too close to the next frame.'); return; } ledSet(t.id, { x }, same); p.x = nx; p.z = nz; if (LED.box) { LED.box.position.x += k * 0.1 * p.c; LED.box.position.z -= k * 0.1 * p.s; } return; }
  if (ledOnWall(t)) { if (!dx) { toast('It moves along its wall: look at the wall first.'); return; } const x = r2(t.x + dx * 0.1), w = t.kind === 'panel' ? 1.5 : 1; if (Math.abs(x) > M.x1 - w - 0.45) return; if (LOB.lay.things.some(q => q !== t && !q.hide && q.wall === t.wall && q.kind !== 'frame' && Math.abs(q.x - x) < (q.kind === 'panel' || t.kind === 'panel' ? 2.65 : 2.1))) { toast('Too close to the next one.'); return; } ledSet(t.id, { x }, same); return; }
  ledSet(t.id, { x: r2(Math.max(M.x0, Math.min(M.x1, t.x + dx * 0.1))), z: r2(Math.max(M.z0, Math.min(M.z1, t.z + dz * 0.1))) }, same);
}
// the room once more, with its things where they stand now
function ledCarry(A, light, B) { // old light for the parts that are still there (same thing, same finish, same number of corners, in the same order)
  const V = new Uint8Array(B.nv * 2).fill(135), at = new Map(), key = (p, n) => [p.room, p.id, p.fin, p.n, n].join(), list = (P, f) => { const c = new Map(); for (const p of P) { const k = [p.room, p.id, p.fin, p.n].join(), n = c.get(k) || 0; c.set(k, n + 1); f(p, key(p, n)); } }; list(A.parts, (p, k) => at.set(k, p)); list(B.parts, (p, k) => { const o = at.get(k); if (o) V.set(light.V.subarray(o.at * 2, (o.at + o.n) * 2), p.at * 2); }); return { V, L: light.L.length === B.LM.W * B.LM.H * 2 ? light.L : new Uint8Array(B.LM.W * B.LM.H * 2).fill(135) };
}
async function lobEdBuild(light) {
  clearTimeout(LED.timer); if (LED.busy) { LED.again = true; return; } LED.busy = true;
  try {
    const lay = lobMerge({ v: 1, set: LED.set, gi: LED.gi }), B = await lobRun(LOBBY.steps(lay.things), 'shapes'), old = LD.scene, L = light || (lay.gi && lay.gi.sig === lay.sig && lay.gi.nv === B.nv ? await ldLight(lay.gi, B) : ledCarry(LOB.B, LOB.light, B)); wallDull(); if (LOBHAND.m) { LOBHAND.m.parent.remove(LOBHAND.m); LOBHAND.m.geometry.dispose(); LOBHAND.m = null; } LOBHAND.key = ''; if (LD.cam.parent) LD.cam.parent.remove(LD.cam); if (LED.box && LED.box.parent) LED.box.parent.remove(LED.box);
    old.traverse(o => { if (o.geometry) o.geometry.dispose(); }); const at = Object.assign({}, LOB.at); Object.assign(LOB, { B, light: L, lay }); for (const s of ldSteps(B, L)) void s; mirPut(B); for (const s of mirBuild()) void s; ldBooks([]); LOB.sign = {}; LOB.put = new Map(); lobShelves(); lobSigns(true); LD.tex.signs.needsUpdate = LD.tex.paper.needsUpdate = true; for (const s of ldMirror()) void s; LOB.at = {}; void at; LOB.key = ''; LOB.bust++; lobSize(); ledList(); ledPick(LED.id);
  } finally { LED.busy = false; } if (LED.again) { LED.again = false; lobEdBuild(); }
}
// ---------- saving ----------
const ledSay = s => { $('ledMsg').textContent = s; };
async function ledPack(r, W) { // as tools/lobby-bake.js writes it
  const f = async (a, w) => { const n = a.length / 2, o = new Uint8Array(a.length); for (let c = 0; c < 2; c++) for (let i = 0; i < n; i++) o[c * n + i] = a[i * 2 + c] - (i % w ? a[(i - 1) * 2 + c] : 0); const z = new Uint8Array(await new Response(new Blob([o]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); let s = ''; for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192)); return btoa(s); }; return { V: await f(r.V, 3), L: await f(r.L, W) };
}
function ledBake(B, rays, say) { // the light, in a thread of its own
  return new Promise((res, rej) => { const src = 'const lobbyBake = ' + lobbyBake.toString() + ';\nonmessage = e => { const r = lobbyBake(e.data, f => postMessage({ f })); postMessage({ V: r.V, L: r.L }); };', url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' })), w = LED.w = new Worker(url); URL.revokeObjectURL(url); const end = () => { w.terminate(); if (LED.w === w) LED.w = null; }; w.onmessage = e => { if (e.data.V) { end(); res(e.data); } else say(e.data.f); }; w.onerror = e => { end(); rej(new Error(e.message || 'the light could not be worked out')); }; w.postMessage(Object.assign(LOBBY.bakeInput(B), { rays, passes: 3, fine: true })); });
}
async function ledSave() {
  if (LED.timer) { clearTimeout(LED.timer); await lobEdBuild(); } while (LED.busy) await new Promise(r => setTimeout(r, 50)); if (LED.w) { LED.w.terminate(); LED.w = null; }
  const set = JSON.parse(JSON.stringify(LED.set)), sig = LOB.lay.sig, B = LOB.B, keep = LED.gi && LED.gi.sig === sig ? LED.gi : null, std = LOBBY_GI.sig === sig; LED.was = JSON.stringify(set); if (await BabelStore.set('lobby', { v: 1, set, gi: std ? null : keep }) === false) { ledSay('This device could not keep it.'); return; }
  if (std || keep) { ledSay('Saved here. "Save to the site" in the dev tools shows it to everybody.'); return; } ledSay('Saved. Now the light: you can walk on meanwhile.'); const t0 = performance.now(), run = LED.run = {};
  try {
    const r = await ledBake(B, window.__ledRays || 36, f => { if (LED.run === run) ledSay('Working out the light: ' + Math.round(f * 100) + ' %. You can walk on meanwhile.'); }); if (LED.run !== run) return; const p = await ledPack(r, B.LM.W), gi = LED.gi = { sig, nv: B.nv, V: p.V, L: p.L }; await BabelStore.set('lobby', { v: 1, set, gi }); LED.ms = Math.round(performance.now() - t0);
    if (LOB.lay.sig === sig) { LOB.lay.own = gi; if (LOB.built) await lobEdBuild(); } ledSay('Saved, with its light. "Save to the site" in the dev tools shows it to everybody.'); if (!LED.on) toast('The light of the lobby is ready and saved.', 3500);
  } catch (e) { ledSay('The light could not be worked out: ' + e.message); }
}
function lobEdClose() {
  if (!LED.on) return; if (JSON.stringify(LED.set) !== LED.was && !LED.sure) { LED.sure = true; ledSay('Not saved yet. "Save" keeps it; "Done" once more throws it away.'); return; } LED.sure = false; if (JSON.stringify(LED.set) !== LED.was) { LED.set = JSON.parse(LED.was); lobEdBuild(); }
  LED.on = LOB.edit = false; ledSay(''); $('lobEd').classList.add('hidden'); document.body.classList.remove('lobediting'); if (LED.box) { if (LED.box.parent) LED.box.parent.remove(LED.box); LED.box.geometry.dispose(); LED.box = null; } LOB.bust++;
}
Object.assign(window.BabelLobby, { LED, ledStep: lobEdStep, ledPick, ledSet, ledSave, ledClose: lobEdClose, lobEdit });
