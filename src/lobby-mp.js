// =====================================================================
// Others in the lobby: the page's side of babel-live (PROTOCOL.md of the server). Entering the lobby joins the one for everybody; "Play alone" is a choice that is remembered.
// Without the server one plays on alone, and nothing here is needed for that.
// Joined: one socket, my place at most 5 times a second and only when it changes, the others drawn as lobFigure()s that glide between what arrives,
// and the server's world clock (time.js). The server takes connections from the public page only, and the Claude app's frame blocks any socket:
// there (BUILD.live is '' in the one-file page) the panel says where multiplayer works.
// =====================================================================
const MP_PAGE = 'https://vikkitor93-coder.github.io/library-of-babel/';
const MP = {
  want: false, state: 'off', note: '', ws: null, key: '', code: '', slot: -1, id: '', players: new Map(), bounds: [-500, 500, -500, 500], tries: 0, everOn: false, busyTried: false,
  timer: 0, guard: 0, beat: 0, sendT: 0, last: null, lastAt: 0, idleAt: null, helloAt: 0, notBefore: 0, stopped: false, worst: 0, heard: 0, msgs: [], tags: null, delay: 300
};
const mpUrl = () => String(BUILD.live || '');
const MP_WORDS = ['Quiet', 'Patient', 'Curious', 'Gentle', 'Wandering', 'Hopeful', 'Drowsy', 'Careful', 'Bright', 'Humble'], MP_WHO = ['Reader', 'Scholar', 'Clerk', 'Pilgrim', 'Seeker', 'Scribe', 'Visitor', 'Keeper'];
function mpMe() { // a name and a looks of my own, made up here; nothing about the person
  let m = LS.get('mpMe', null); const r = n => Math.floor(Math.random() * n);
  if (!m || !m.name) { let name; do name = MP_WORDS[r(MP_WORDS.length)] + ' ' + MP_WHO[r(MP_WHO.length)]; while (name.length > 16); m = { name: String(LS.get('who', '') || name).slice(0, 16), look: lookPack(lookRandom(true)) }; LS.set('mpMe', m); } if (!Array.isArray(m.look)) m.look = lookPack(lookRandom(true));
  return m;
}
// twenty colours, one for each seat
const mpColour = slot => { const h = (slot * 0.381966 + 0.02) % 1, l = slot % 2 ? 0.40 : 0.56, s = 0.62, f = n => { const k = (n + h * 12) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); };
const mpName = s => String(s || 'Reader').slice(0, 16);

// ---------- the connection ----------
const mpSolo = () => LS.get('mpAlone', false) === true;
function mpEnter() { // lobby.js, on arriving. Not after a fault of the page's own, nor before a used-up day is over
  if (!mpSolo() && !MP.want && !MP.stopped && Date.now() >= MP.notBefore) mpJoin(); mpShow();
}
function mpJoin() {
  if (!mpUrl()) return; MP.want = true; MP.tries = 0; MP.busyTried = false; MP.everOn = false; MP.key = ''; MP.note = ''; mpConnect();
}
function mpAlone() { // by choice
  MP.want = false; if (MP.ws && MP.state === 'on') mpSay(['bye']); mpEnd('off', '');
}
function mpEnd(state, note, quiet) { // no longer with the others
  clearTimeout(MP.timer); clearTimeout(MP.guard); clearInterval(MP.beat); clearInterval(MP.sendT); mpDropSocket(); MP.state = state; MP.note = note || ''; MP.key = ''; mpClear();
  if (state !== 'idle') { MP.want = false; BabelTime.leaveWorld(); } if (note && !quiet) toast(note, 4500); mpShow();
}
function mpDropSocket() { const w = MP.ws; MP.ws = null; if (w) { w.onopen = w.onmessage = w.onclose = w.onerror = null; try { w.close(1000); } catch (e) { } } }
function mpConnect() {
  clearTimeout(MP.timer); clearTimeout(MP.guard); clearInterval(MP.beat); clearInterval(MP.sendT); mpDropSocket(); if (!MP.want) return;
  MP.state = MP.everOn ? 'retry' : 'connecting'; mpShow(); let w; try { w = MP.ws = new WebSocket(mpUrl()); } catch (e) { mpLost(); return; }
  w.binaryType = 'arraybuffer';
  w.onopen = () => { const me = mpMe(), q = mpPlace(); MP.helloAt = performance.now(); mpSay(['hi', { name: me.name, look: me.look, code: MP.code, key: MP.key, x: q.x, z: q.z, h: q.h }]); };
  w.onmessage = e => { if (w !== MP.ws) return; mpCount(false); MP.heard = performance.now(); try { if (typeof e.data === 'string') { if (e.data !== 'q') mpText(JSON.parse(e.data)); } else mpMoves(new DataView(e.data)); } catch (err) { safeLog('multiplayer: ' + err.message); } };
  w.onclose = w.onerror = () => { if (w === MP.ws) mpLost(); };
  MP.guard = setTimeout(() => { if (w === MP.ws && MP.state !== 'on') mpLost(); }, 8000);
}
function mpLost() { // gone without a word: try again, a little later each time
  clearTimeout(MP.guard); clearInterval(MP.beat); clearInterval(MP.sendT); mpDropSocket(); if (!MP.want) return;
  const wait = (MP.everOn ? [300, 2000, 5000, 10000] : [1000, 3000])[MP.tries++];
  if (wait == null) { mpEnd('off', MP.everOn ? 'The connection to the others is lost. You are on your own.' : 'Multiplayer cannot be reached. You are on your own.'); return; }
  MP.state = MP.everOn ? 'retry' : 'connecting'; MP.timer = setTimeout(mpConnect, wait); mpShow();
}
function mpCount(out) { const t = performance.now(), L = MP.msgs; L.push([t, out]); while (L.length && L[0][0] < t - 60000) L.shift(); }
function mpSay(m) { const w = MP.ws; if (!w || w.readyState !== 1) return; w.send(Array.isArray(m) ? JSON.stringify(m) : m); mpCount(true); }

function mpText(m) {
  const [type, a, b] = m;
  if (type === 'c') { BabelTime.joinWorld(a, performance.now() - MP.helloAt); return; }
  if (type === 'w') {
    clearTimeout(MP.guard); MP.state = 'on'; MP.everOn = true; MP.tries = 0; MP.id = a.id; MP.slot = a.slot; MP.key = a.key; MP.code = a.code || ''; MP.note = ''; MP.bounds = Array.isArray(a.bounds) && a.bounds.length === 4 ? a.bounds : [-500, 500, -500, 500];
    const seen = new Set(); for (const row of a.players) { mpPlayer(row); seen.add(row[0]); } for (const k of [...MP.players.keys()]) if (!seen.has(k) && !MP.players.get(k).fake) mpGone(k);
    // not yet moved from where one arrives: to a place of one's own, so that nobody stands inside another
    const me = LOB.me, s0 = LOBBY.SPAWN[0]; if (!a.resumed && LOB.on && Math.hypot(me.x - s0[0], me.z - s0[1]) < 0.05) { const s = LOBBY.SPAWN[a.slot % LOBBY.SPAWN.length]; me.x = s[0]; me.z = s[1]; }
    MP.last = null; MP.beat = setInterval(mpBeat, 55000); MP.sendT = setInterval(mpSend, 220); mpSend(); mpShow(); return;
  }
  if (type === 'j') { mpPlayer(a); mpShow(); return; }
  if (type === 'l') { mpGone(a); mpShow(); return; }
  if (type === 'me') { const p = MP.players.get(a); if (p) { const l = Array.isArray(m[3]) ? m[3] : p.look; if (l.join() !== p.look.join() || mpName(b) !== p.name && lookOpen(l)) p.stale = true; p.look = l; p.name = mpName(b); if (p.tag) p.tag.lastChild.textContent = p.name; } return; }
  if (type === 'x') {
    if (a === 'idle') { mpEnd('idle', 'You stood still for 5 minutes and left the others. Move to join them again.'); MP.idleAt = Object.assign({}, LOB.me); MP.sendT = setInterval(mpWake, 500); return; }
    if (a === 'busy' && !MP.busyTried) { MP.busyTried = true; mpDropSocket(); clearInterval(MP.beat); clearInterval(MP.sendT); clearTimeout(MP.guard); MP.state = 'retry'; MP.timer = setTimeout(mpConnect, 30000); mpShow(); return; }
    if (a === 'day_limit') MP.notBefore = Date.now() + (+b || 3600) * 1000; if (a === 'bad' || a === 'rate') MP.stopped = true;
    mpEnd('off', a === 'day_limit' ? 'Multiplayer is used up for today. You are on your own.' : a === 'full' ? 'Multiplayer is full just now. You are on your own.' : a === 'replaced' ? '' : 'Multiplayer stopped. You are on your own.');
  }
}
function mpWake() { const m = LOB.me, o = MP.idleAt; if (MP.want && MP.state === 'idle' && LOB.on && o && Math.abs(m.x - o.x) + Math.abs(m.z - o.z) + Math.abs(m.yaw - o.yaw) > 0.05) { MP.tries = 0; MP.everOn = false; mpConnect(); } }
function mpBeat() { // is the line still there? (answered without waking the server)
  const w = MP.ws, t = performance.now(); if (!w) return; mpSay('p'); setTimeout(() => { if (w === MP.ws && MP.heard < t) mpLost(); }, 10000);
}
// where I am, as the server counts
function mpPlace() {
  const m = LOB.me, B = MP.bounds, c = (v, a, b) => Math.max(a, Math.min(b, Math.round(v * 100)));
  return { x: c(m.x, B[0], B[1]), z: c(m.z, B[2], B[3]), h: Math.round(m.yaw / (2 * Math.PI) * 256) & 255 };
}
function mpSend() {
  if (MP.state !== 'on') return; const q = mpPlace(), L = MP.last, now = performance.now(), away = !LOB.on, moved = !!L && Math.hypot(q.x - L.x, q.z - L.z) >= 3 && !away;
  q.s = (moved ? 1 : 0) | (CARRY.list.length ? 4 : 0) | (away ? 8 : 0);
  if (L && (away ? L.s & 8 : !moved && q.s === L.s && !(Math.abs(((q.h - L.h + 384) & 255) - 128) >= 4 && now - MP.lastAt > 1000))) return;
  const v = new DataView(new ArrayBuffer(7)); v.setUint8(0, 1); v.setInt16(1, q.x, true); v.setInt16(3, q.z, true); v.setUint8(5, q.h); v.setUint8(6, q.s); mpSay(v.buffer); MP.last = q; MP.lastAt = now;
}

// ---------- the others ----------
function mpPlayer(row) { // [slot,id,name,look,x,z,h,s]
  const [slot, id, name, look, x, z, h, s] = row; let p = MP.players.get(slot); if (p && p.id !== id) { mpGone(slot); p = null; }
  if (!p) { p = { slot, id, fig: null, tag: null, track: [], x: x / 100, z: z / 100, yaw: h / 256 * 2 * Math.PI, phase: 0, stride: 0, skinT: 0, dirty: true }; MP.players.set(slot, p); }
  p.name = mpName(name); p.look = Array.isArray(look) ? look : [0, 0, 0, 0]; if (p.tag) p.tag.lastChild.textContent = p.name; mpSample(p, x / 100, z / 100, h, s);
}
function mpMoves(v) { if (v.getUint8(0) !== 2) return; for (let i = 0, n = v.getUint8(1); i < n; i++) { const at = 2 + i * 7, slot = v.getUint8(at), p = slot !== MP.slot && MP.players.get(slot); if (p) mpSample(p, v.getInt16(at + 1, true) / 100, v.getInt16(at + 3, true) / 100, v.getUint8(at + 5), v.getUint8(at + 6)); } }
function mpSample(p, x, z, h, s) {
  const t = performance.now(), T2 = p.track, last = T2[T2.length - 1]; p.away = !!(s & 8);
  if (last && t - last.t > 320) T2.push(Object.assign({}, last, { t: t - 220 }));   // stood still until just now: do not spread the step over the whole pause
  if (last && Math.hypot(x - last.x, z - last.z) > 3) T2.length = 0;   // a leap (a door): no walking through the room
  T2.push({ t, x, z, yaw: h / 256 * 2 * Math.PI }); while (T2.length > 12) T2.shift(); p.dirty = true;
}
function mpAt(p, t) { // where they were at time t, between two of what arrived
  const L = p.track; while (L.length > 1 && L[1].t <= t) L.shift(); const a = L[0], b = L[1]; if (!a) return null; if (!b || t <= a.t) return a;
  const u = (t - a.t) / (b.t - a.t), turn = ((b.yaw - a.yaw) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
  return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, yaw: a.yaw + turn * u };
}
function mpGone(slot) { const p = MP.players.get(slot); if (!p) return; if (p.fig) p.fig.remove(); if (p.tag) p.tag.remove(); MP.players.delete(slot); }
function mpClear() { for (const k of [...MP.players.keys()]) if (!MP.players.get(k).fake) mpGone(k); }
function mpFigure(p) { const f = lobFigure(lookPerson(p.look, p)); if (f) f.set(p.x, p.z, p.yaw, 0, 0); return f; }   // lobby-look.js
const _mpV = typeof THREE !== 'undefined' ? new THREE.Vector3() : null;
function mpSees(x, z) { // is the wall to the gallery in the way?
  const m = LOB.me, w = (LOBBY.MAIN.x1 + LOBBY.GAL.x0) / 2; if ((m.x - w) * (x - w) >= 0) return true; return Math.abs(m.z + (z - m.z) * (w - m.x) / (x - m.x) - LOBBY.ARCH.z) < LOBBY.ARCH.w / 2;
}
function mpFrame(now, dt) { // lobby.js, every picture
  if (!MP.players.size) return; const start = performance.now(), t = now - MP.delay; let built = false; const due = [];
  for (const p of MP.players.values()) {
    const q = mpAt(p, t); if (!q) continue; const d = Math.hypot(q.x - p.x, q.z - p.z), walking = d > 0.002 && d < 1;
    if (d > 0.001 || Math.abs(q.yaw - p.yaw) > 0.01) p.dirty = true; p.x = q.x; p.z = q.z; p.yaw = q.yaw; if (walking) p.phase += d * Math.PI / 0.65;
    const to = walking ? 1 : 0, was = p.stride; p.stride += Math.max(-5 * dt, Math.min(5 * dt, to - p.stride)); if (was !== p.stride) p.dirty = true;
    if (p.away) { if (p.fig) { p.fig.remove(); p.fig = null; } if (p.tag) p.tag.style.display = 'none'; continue; }
    if (!p.fig || p.stale) { if (!built && START.done) { const old = p.fig, f = mpFigure(p); built = true; if (f) { if (old) old.remove(); p.fig = f; p.stale = false; p.skinT = now; } } } else if (p.dirty) due.push(p);
  }
  // bending a body takes a few milliseconds: the ones that waited longest first, as many as fit; in between a body only glides
  due.sort((a, b) => a.skinT - b.skinT); const t0 = performance.now(); for (const p of due) { if (performance.now() - t0 > 5) break; if (now - p.skinT < 60) continue; p.fig.set(p.x, p.z, p.yaw, p.phase, p.stride); p.fig.m.position.set(0, 0, 0); p.skinT = now; p.dirty = false; }
  for (const p of MP.players.values()) if (p.fig && !p.away) { const m = p.fig.m, dx = p.x - p.fig.x, dz = p.z - p.fig.z; if (Math.abs(m.position.x - dx) + Math.abs(m.position.z - dz) > 0.001) { m.position.set(dx, 0, dz); p.fig.under.position.set(p.x, 0.0135, p.z); LOB.bust++; } }
  mpTags(); MP.worst = Math.max(MP.worst, performance.now() - start);
}
function mpTags() {
  const c = LD.cam; c.updateMatrixWorld();
  for (const p of MP.players.values()) {
    if (p.away) continue;
    if (!p.tag) { p.tag = document.createElement('div'); p.tag.className = 'mpTag'; p.tag.append(document.createElement('i'), document.createElement('span')); p.tag.firstChild.style.background = mpColour(p.slot); p.tag.lastChild.textContent = p.name; MP.tags.appendChild(p.tag); }
    const v = _mpV.set(p.x, p.fig ? p.fig.p.h + 0.08 : 1.8, p.z), far = Math.hypot(p.x - c.position.x, p.z - c.position.z); v.project(c);
    const show = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && far < 14 && mpSees(p.x, p.z); p.tag.style.display = show ? '' : 'none'; if (show) p.tag.style.transform = 'translate(' + ((v.x + 1) / 2 * innerWidth).toFixed(1) + 'px,' + ((1 - v.y) / 2 * innerHeight).toFixed(1) + 'px) translate(-50%,-100%)';
  }
}

// ---------- the button in the lobby and its panel ----------
function mpShow() {
  const n = [...MP.players.values()].filter(p => !p.fake).length + 1, s = MP.state;
  $('mpB').textContent = s === 'on' ? n + (n === 1 ? ' here: only you' : ' here') : s === 'connecting' ? 'Joining\u2026' : s === 'retry' ? 'Reconnecting\u2026' : 'Join others';
  $('mpState').textContent = !mpUrl() ? 'Multiplayer works on the public page:' : s === 'on' ? (n === 1 ? 'You are joined. Nobody else is here just now.' : n + ' here, you among them.') : s === 'connecting' ? 'Joining\u2026' : s === 'retry' ? 'The connection broke. Trying again\u2026' : MP.note || 'You are on your own.';
  $('mpJoin').classList.toggle('hidden', !mpUrl()); $('mpJoin').classList.toggle('pri', !mpSolo()); $('mpAlone').classList.toggle('pri', mpSolo()); $('mpAlone').classList.toggle('hidden', !mpUrl()); $('mpNameRow').classList.toggle('hidden', !mpUrl()); $('mpLink').classList.toggle('hidden', !!mpUrl());
}
{
  const b = lobEl('button', 'mpB', 'Join others', 'enamel'); document.body.appendChild(b); MP.tags = lobEl('div', 'mpTags'); document.body.appendChild(MP.tags);
  const s = document.createElement('section'); s.id = 'mpSheet'; s.className = 'sheet half hidden'; s.setAttribute('aria-label', 'Others in the lobby');
  s.innerHTML = '<div class="sh-head"><h2>Others in the lobby</h2><button type="button" data-close aria-label="Close"><svg class="i"><use href="#i-close"/></svg></button></div><div class="sh-body"><p id="mpState" role="status"></p><p id="mpLink"><a href="' + MP_PAGE + '" target="_blank" rel="noopener">' + MP_PAGE + '</a></p><div class="row"><button type="button" id="mpJoin">Join others</button><button type="button" id="mpAlone">Play alone</button></div><div class="row" id="mpNameRow"><label for="mpNameIn">Your name</label><input id="mpNameIn" type="text" maxlength="16" autocomplete="off"></div><div class="row"><button type="button" id="mpLook">Change how you look</button></div><p class="small">Joined, others see your figure, its name and where it stands, and everybody has the same clock, in real time (UTC). No account; nothing about you is sent.</p></div>';
  document.body.appendChild(s); s.querySelector('[data-close]').onclick = () => closeAll();
  b.onclick = () => { $('mpNameIn').value = mpMe().name; mpShow(); openSheet('mpSheet'); };
  $('mpJoin').onclick = () => { closeAll(); LS.set('mpAlone', false); MP.stopped = false; MP.notBefore = 0; if (MP.state !== 'on') mpJoin(); };
  $('mpLook').onclick = () => { closeAll(); mirOpen(); };
  $('mpAlone').onclick = () => { closeAll(); LS.set('mpAlone', true); mpAlone(); };
  $('mpNameIn').onchange = () => { const me = mpMe(), name = $('mpNameIn').value.trim().slice(0, 16); if (!name) { $('mpNameIn').value = me.name; return; } me.name = name; LS.set('mpMe', me); if (MP.state === 'on') mpSay(['me', { name, look: me.look }]); };
  addEventListener('pagehide', () => { if (MP.state === 'on') mpSay(['bye']); });
  addEventListener('pageshow', e => { if (e.persisted && MP.want) mpConnect(); });
  mpShow();
}
window.BabelMP = { MP, join: mpJoin, alone: mpAlone };
/*@dev*/
// dev: five who are not there, walking about; and what the line is doing
{
  let fakes = 0;
  $('dMpFake').onclick = async () => {
    closeAll(); if (fakes) { clearInterval(fakes); fakes = 0; for (const [k, p] of MP.players) if (p.fake) mpGone(k); $('dMpFake').classList.remove('on'); return; }
    if (!LOB.on) { if (FP.on) FP.goal = 'lobby'; await lobGo(); } if (!LOB.on) return; if (!START.done) toast('The library is still getting ready: they come with it.', 3000);
    const W = [0, 1, 2, 3, 4].map(i => { const slot = 100 + i, x = -3.2 + i * 1.6, z = 1.6 - (i % 2) * 0.8; MP.players.set(slot, { slot, id: 'fake' + i, fake: true, name: 'Fake ' + (i + 1), look: [i & 1, i, i + 2, i], fig: null, tag: null, track: [], x, z, yaw: 0, phase: 0, stride: 0, skinT: 0, dirty: true }); return { slot, x, z, a: i * 1.3 }; });
    fakes = setInterval(() => W.forEach(w => { const p = MP.players.get(w.slot); if (!p) return; w.a += (Math.random() - 0.5) * 0.5; let x = w.x + Math.sin(w.a) * 0.2, z = w.z + Math.cos(w.a) * 0.2; if (Math.abs(x) > 4.6 || z > 4.8 || z < -4.8) { w.a += Math.PI; x = w.x; z = w.z; } w.x = x; w.z = z; mpSample(p, x, z, Math.round((w.a + Math.PI) / (2 * Math.PI) * 256) & 255, 1); }), 220);
    $('dMpFake').classList.add('on');
  };
  setInterval(() => { if ($('dev').classList.contains('hidden')) return; const t = performance.now(), L = MP.msgs.filter(m => m[0] > t - 60000), out = L.filter(m => m[1]).length; $('dNet').textContent = (MP.state === 'on' ? 'Connected' : 'Not connected (' + MP.state + ')') + ' \u00b7 ' + (mpUrl() || 'no server in this build') + ' \u00b7 players ' + MP.players.size + ' \u00b7 messages a minute: ' + out + ' out, ' + (L.length - out) + ' in'; }, 1000);
}
/*@/dev*/
