// =====================================================================
// Others in the lobby: the page's side of babel-live (PROTOCOL.md of the server). Entering the lobby joins the one for everybody; "Play alone" is a choice that is remembered.
// Without the server one plays on alone, and nothing here is needed for that.
// Joined: one socket, my place at most 5 times a second and only when it changes, the others drawn as lobFigure()s that move on between what arrives,
// and the server's world clock (time.js). A server of version 2 also passes on how high one stands, jumping, crouching, sitting and where one looks; an older one gets and
// sends what it knows. Gestures and phrases: lobby-say.js. The server takes connections from the public page only, and the Claude app's frame blocks any socket:
// there (BUILD.live is '' in the one-file page) the panel says where multiplayer works.
// =====================================================================
const MP_PAGE = 'https://vikkitor93-coder.github.io/library-of-babel/';
const MP = {
  want: false, state: 'off', note: '', ws: null, key: '', code: String(LS.get('mpCode', '') || ''), v3: false, slot: -1, id: '', players: new Map(), bounds: [-500, 500, -500, 500], tries: 0, everOn: false, busyTried: false,
  timer: 0, guard: 0, beat: 0, sendT: 0, last: null, lastAt: 0, idleAt: null, helloAt: 0, notBefore: 0, stopped: false, worst: 0, heard: 0, msgs: [], tags: null, delay: 380, v: 1, tok: 6, tokAt: 0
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
  w.onopen = () => { const me = mpMe(), q = mpPlace(); MP.helloAt = performance.now(); mpSay(['hi', { v: 3, name: me.name, look: me.look, code: MP.code, key: MP.key, x: q.x, z: q.z, h: q.h }]); };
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
  if (frText(m)) return;
  const [type, a, b] = m;
  if (type === 'c') { BabelTime.joinWorld(a, performance.now() - MP.helloAt); return; }
  if (type === 'w') {
    clearTimeout(MP.guard); MP.state = 'on'; MP.everOn = true; MP.tries = 0; MP.id = a.id; MP.slot = a.slot; MP.key = a.key; MP.code = a.code || ''; MP.note = ''; MP.v = a.v >= 2 ? 2 : 1; MP.v3 = a.v >= 3 && (!!a.code || a.priv === true); FR.sent = ''; if (a.code) LS.set('mpCode', a.code); MP.tok = 5; MP.bounds = Array.isArray(a.bounds) && a.bounds.length === 4 ? a.bounds : [-500, 500, -500, 500];
    const seen = new Set(); for (const row of a.players) { mpPlayer(row); seen.add(row[0]); } for (const k of [...MP.players.keys()]) if (!seen.has(k) && !MP.players.get(k).fake) mpGone(k);
    // not yet moved from where one arrives: to a place of one's own, so that nobody stands inside another
    const me = LOB.me, s0 = LOBBY.SPAWN[0]; if (!a.resumed && LOB.on && Math.hypot(me.x - s0[0], me.z - s0[1]) < 0.05) { const s = LOBBY.SPAWN[a.slot % LOBBY.SPAWN.length]; me.x = s[0]; me.z = s[1]; }
    MP.last = null; MP.beat = setInterval(mpBeat, 55000); MP.sendT = setInterval(() => mpSend(), 220); mpSend(); mpShow(); return;
  }
  if (type === 'j') { mpPlayer(a); mpShow(); return; }
  if (type === 'l') { mpGone(a); mpShow(); return; }
  if (type === 'g' || type === 'f') { const p = MP.players.get(a); if (p) sayHear(p, type, b); return; }
  if (type === 'me') { const p = MP.players.get(a); if (p) { const l = Array.isArray(m[3]) ? m[3] : p.look; if (l.join() !== p.look.join() || mpName(b) !== p.name && lookOpen(l)) p.stale = true; p.look = l; p.name = mpName(b); if (p.tag) p.tag.lastChild.textContent = p.name; } return; }
  if (type === 'x') {
    if (a === 'idle') { mpEnd('idle', 'You stood still for 5 minutes and left the others. Move to join them again.'); MP.idleAt = Object.assign({}, LOB.me); MP.sendT = setInterval(mpWake, 500); return; }
    if (a === 'busy' && !MP.busyTried) { MP.busyTried = true; mpDropSocket(); clearInterval(MP.beat); clearInterval(MP.sendT); clearTimeout(MP.guard); MP.state = 'retry'; MP.timer = setTimeout(mpConnect, 30000); mpShow(); return; }
    if (a === 'bad' || a === 'full') { MP.code = ''; LS.set('mpCode', ''); } if (a === 'day_limit') MP.notBefore = Date.now() + (+b || 3600) * 1000; if (a === 'bad' || a === 'rate') MP.stopped = true;
    mpEnd('off', a === 'day_limit' ? 'Multiplayer is used up for today. You are on your own.' : a === 'full' ? 'Multiplayer is full just now. You are on your own.' : a === 'replaced' ? '' : 'Multiplayer stopped. You are on your own.');
  }
}
function mpWake() { const m = LOB.me, o = MP.idleAt; if (MP.want && MP.state === 'idle' && LOB.on && o && Math.abs(m.x - o.x) + Math.abs(m.z - o.z) + Math.abs(m.yaw - o.yaw) > 0.05) { MP.tries = 0; MP.everOn = false; mpConnect(); } }
function mpBeat() { // is the line still there? (answered without waking the server)
  const w = MP.ws, t = performance.now(); if (!w) return; mpSay('p'); setTimeout(() => { if (w === MP.ws && MP.heard < t) mpLost(); }, 10000);
}
const mpMode = q => q.air ? 3 : q.sit ? 2 : q.crouch ? 1 : 0;
// where I am and what I do, as the server counts. b: 0 standing, 1 crouching, 2 sitting, 3 in the air; and 4 when running
function mpPlace() {
  const q = lobMe(), B = MP.bounds, c = (v, a, b) => Math.max(a, Math.min(b, Math.round(v * 100)));
  return { x: c(q.x, B[0], B[1]), z: c(q.z, B[2], B[3]), h: Math.round(q.yaw / (2 * Math.PI) * 256) & 255, y: c(q.y, 0, 250), v: q.air ? Math.max(-60, Math.min(60, Math.round(q.vy * 10))) : 0, b: mpMode(q) | (q.sprint && !q.crouch ? 4 : 0), p: Math.max(-90, Math.min(90, Math.round(q.pitch * 180 / Math.PI))) };
}
function mpToken() { const t = performance.now(); MP.tok = Math.min(6, MP.tok + (t - MP.tokAt) / 1000 * 4.6); MP.tokAt = t; if (MP.tok < 1) return false; MP.tok--; return true; }   // the server drops what comes quicker than 5 a second (10 at once), and in the end the line
function mpSend(now_) { // every 0.22 s, and at once when something begins or ends (a jump, landing, the bench). 'now': before a gesture, so that it points the right way
  if (MP.state !== 'on') return; const q = mpPlace(), L = MP.last, now = performance.now(), away = !LOB.on, two = MP.v > 1, moved = !!L && (Math.hypot(q.x - L.x, q.z - L.z) >= 3 || two && Math.abs(q.y - L.y) >= 3) && !away;
  q.s = (moved && (q.b & 3) < 2 ? 1 : (q.b & 3) === 2 ? 2 : 0) | (CARRY.list.length ? 4 : 0) | (away ? 8 : 0); const turn = L ? Math.abs(((q.h - L.h + 384) & 255) - 128) : 0, since = now - MP.lastAt;
  if (L && !(now_ === 'now' && (turn || q.p !== L.p)) && (away ? L.s & 8 : !moved && q.s === L.s && !(two && q.b !== L.b) && !(turn >= 4 && since > 1000) && !(two && (turn >= 24 && since > 440 || Math.abs(q.p - L.p) >= 12 && since > 1000)))) return;
  if (!mpToken()) return; const v = new DataView(new ArrayBuffer(two ? 11 : 7)); v.setUint8(0, two ? 3 : 1); v.setInt16(1, q.x, true); v.setInt16(3, q.z, true); v.setUint8(5, q.h); v.setUint8(6, q.s); if (two) { v.setUint8(7, q.y); v.setInt8(8, q.v); v.setUint8(9, q.b); v.setInt8(10, q.p); } mpSay(v.buffer); MP.last = q; MP.lastAt = now;
}

// ---------- the others ----------
function mpPlayer(row) { // [slot,id,name,look,x,z,h,s] and from version 2 also y,v,b,p
  const [slot, id, name, look, x, z, h, s, y, v, b, tilt] = row; let p = MP.players.get(slot); if (p && p.id !== id) { mpGone(slot); p = null; }
  if (!p) { p = mpNew({ slot, id, x: x / 100, z: z / 100, yaw: h / 256 * 2 * Math.PI }); p.hidden = MP.hide && MP.hide.has(id); }
  p.name = mpName(name); p.look = Array.isArray(look) ? look : [0, 0, 0, 0]; if (p.tag) p.tag.lastChild.textContent = p.name; mpSample(p, x / 100, z / 100, h, s, y, v, b, tilt);
}
function mpNew(o) { const p = Object.assign({ fig: null, tag: null, track: [], airs: [], gy: 0, x: 0, y: 0, z: 0, yaw: 0, sit: null, sitAt: 0, stride: 0, skinT: 0, was: 0, ges: null, say: null }, o); MP.players.set(p.slot, p); return p; }
function mpMoves(v) { if (v.getUint8(0) === 6) return frGot(v); const k = v.getUint8(0), n = k === 2 ? 7 : k === 4 ? 11 : 0; if (!n) return; for (let i = 0, c = v.getUint8(1); i < c; i++) { const at = 2 + i * n, slot = v.getUint8(at), p = slot !== MP.slot && MP.players.get(slot); if (p) mpSample(p, v.getInt16(at + 1, true) / 100, v.getInt16(at + 3, true) / 100, v.getUint8(at + 5), v.getUint8(at + 6), ...(n > 7 ? [v.getUint8(at + 7), v.getInt8(at + 8), v.getUint8(at + 9), v.getInt8(at + 10)] : [])); } }
// something arrived: where he is, how high (y, cm), how quickly up or down (v, 0.1 m/s), what he does (b), where he looks (tilt, degrees)
function mpSample(p, x, z, h, s, y, v, b, tilt) {
  const t = performance.now(), T2 = p.track, last = T2[T2.length - 1], mode = b & 3; p.away = !!(s & 8); if (!p.away) p.lib = null; y = (+y || 0) / 100; v = (+v || 0) / 10; const top = mode === 3 ? 0 : lobTop(x, z, y + 0.03); if (Math.abs(top - y) < 0.031) y = top;   // (a centimetre is not fine enough for feet)
  const o = { t, x, z, yaw: h / 256 * 2 * Math.PI, y, air: mode === 3, crouch: mode === 1, sprint: !!(b & 4), pitch: (+tilt || 0) * Math.PI / 180, sit: null }; if (mode === 2) { let bd = 0.7; for (const q of LOB.B.seats) { const d = Math.hypot(q.x - x, q.z - z); if (d < bd) { bd = d; o.sit = q; } } } if (o.sit && p.sit !== o.sit) p.sitAt = t; p.sit = o.sit; p.low = o.crouch;
  if (last && Math.hypot(x - last.x, z - last.z) > 3) { T2.length = 0; p.airs.length = 0; p.gy = y; } // a leap (a door): no walking through the room
  else if (last && t - last.t > 320 && !last.air) T2.push(Object.assign({}, last, { t: t - 220 }));   // stood still until just now: do not spread the step over the whole pause
  // a jump or a fall: from one height and one speed all of its curve is known, back to where it began
  const A = p.airs, cur = A[A.length - 1], open = cur && cur.t1 === Infinity, G9 = PH.GRAV; if (o.air) {
    const at = cur ? (t - cur.t0) / 1000 : 0, same = open && Math.abs(cur.y0 + cur.v0 * at - G9 * at * at / 2 - y) < 0.6; if (!same) { if (open) { cur.t1 = Math.min(t, cur.t0 + 1000 * mpDown(cur, p.gy)); cur.y1 = p.gy; }
      const up = (PH.JUMP - v) / G9, yj = y - (PH.JUMP * up - G9 * up * up / 2), yf = y + v * v / (2 * G9); A.push(Math.abs(yj - p.gy) < 0.25 ? { t0: t - up * 1000, y0: p.gy, v0: PH.JUMP, t1: Infinity } : v <= 0.3 && Math.abs(yf - p.gy) < 0.25 ? { t0: t + Math.min(0, v) / G9 * 1000, y0: p.gy, v0: 0, t1: Infinity } : { t0: t, y0: y, v0: v, t1: Infinity }); while (A.length > 4) A.shift(); }
  } else { if (open) { cur.y1 = y; cur.t1 = Math.min(t + 250, cur.t0 + 1000 * mpDown(cur, y)); } p.gy = y; }
  T2.push(o); while (T2.length > 16) T2.shift();
}
const mpDown = (a, y) => { const d = a.v0 * a.v0 + 2 * PH.GRAV * (a.y0 - y); return d > 0 ? (a.v0 + Math.sqrt(d)) / PH.GRAV : a.v0 / PH.GRAV; };   // seconds until such a jump comes down to a height
const _mpA = { x: 0, z: 0, yaw: 0, pitch: 0 }, _mpQ = {};
function mpLine(L, t, o) { // the straight way between two of what arrived
  let i = L.length - 1; while (i > 0 && L[i].t > t) i--; const a = L[i], b = L[i + 1]; if (!b || t <= a.t) { o.x = a.x; o.z = a.z; o.yaw = a.yaw; o.pitch = a.pitch; return o; }
  const u = (t - a.t) / (b.t - a.t), turn = ((b.yaw - a.yaw) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI; o.x = a.x + (b.x - a.x) * u; o.z = a.z + (b.z - a.z) * u; o.yaw = a.yaw + turn * u; o.pitch = a.pitch + (b.pitch - a.pitch) * u; return o;
}
function mpAt(p, t) { // where and how they were at time t, for f.pose. The corners of the way are rounded: the mean of a short time before and after
  const L = p.track; if (!L.length) return null; while (L.length > 2 && L[1].t < t - 400) L.shift(); const W = 90, o = _mpA, q = _mpQ; mpLine(L, t, o); const yaw = o.yaw; let x = 0, z = 0, w = 0, tilt = 0, ax = 0, az = 0, bx = 0, bz = 0;
  for (let i = -2; i <= 2; i++) { const k = 3 - Math.abs(i); mpLine(L, t + i * W / 2, o); x += o.x * k; z += o.z * k; tilt += o.pitch * k; w += k * (((o.yaw - yaw) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI); if (i === -2) { ax = o.x; az = o.z; } if (i === 2) { bx = o.x; bz = o.z; } }
  q.x = x / 9; q.z = z / 9; q.yaw = yaw + w / 9; q.pitch = tilt / 9; q.vx = (bx - ax) / (2 * W) * 1000; q.vz = (bz - az) / (2 * W) * 1000;
  let a = L[0]; for (const s of L) if (s.t <= t) a = s; q.crouch = a.crouch; q.sprint = a.sprint; q.sit = a.sit; q.vy = 0; q.air = false; q.pre = 0; let y = a.air ? null : a.y, yt = a.t;
  for (const e of p.airs) { if (e.t0 > t) { if (e.v0 > 1.5 && !q.pre) q.pre = (e.t0 - t) / 1000; continue; } if (t < e.t1) { const s = (t - e.t0) / 1000, yy = e.y0 + e.v0 * s - PH.GRAV * s * s / 2, vy = e.v0 - PH.GRAV * s, g = vy < 0 && e.t1 === Infinity ? lobTop(q.x, q.z, yy + 0.25) : -1; if (yy <= g) { y = g; yt = t; } else { y = yy; yt = t; q.vy = vy; q.air = true; } } else if (y == null || e.t1 >= yt) { y = e.y1; yt = e.t1; } }
  if (y == null) y = lobTop(q.x, q.z, p.y + 0.05); q.y = Math.max(0, y); if (q.sit) q.y = 0; return q;
}
function mpGone(slot) { const p = MP.players.get(slot); if (!p) return; frDrop(p); if (p.fig) p.fig.remove(); if (p.tag) p.tag.remove(); if (p.bub) p.bub.remove(); MP.players.delete(slot); }
function mpClear() { for (const k of [...MP.players.keys()]) if (!MP.players.get(k).fake) mpGone(k); }
const MP_NEAR = [], mpFigure = p => lobFigure(lookPerson(p.look, p));   // lobby-look.js
const _mpV = typeof THREE !== 'undefined' ? new THREE.Vector3() : null;
function mpSees(x, z) { // is the wall to the gallery in the way?
  const m = LOB.me, w = (LOBBY.MAIN.x1 + LOBBY.GAL.x0) / 2; if ((m.x - w) * (x - w) >= 0) return true; return Math.abs(m.z + (z - m.z) * (w - m.x) / (x - m.x) - LOBBY.ARCH.z) < LOBBY.ARCH.w / 2;
}
function mpFrame(now, dt) { // lobby.js, every picture
  if (MP.state === 'on' && MP.v > 1 && MP.last && LOB.on && mpMode(lobMe()) !== (MP.last.b & 3)) mpSend(); if (LOB.on) sayFrame(now); if (!MP.players.size) return; const start = performance.now(), t = now - MP.delay; let built = false; const due = []; lobLook();
  for (const p of MP.players.values()) {
    if (p.away || p.hidden || hvHides(p)) { if (p.fig) { p.fig.remove(); p.fig = null; } if (p.tag) p.tag.style.display = 'none'; if (p.bub) p.bub.style.display = 'none'; continue; }
    const q = p.fake && p.act ? p.act(now, Math.min(0.5, (now - (p.was || now)) / 1000)) : mpAt(p, t); if (!q) continue; const g = p.ges; q.gesture = g && now >= g.at && now - g.at < 1000 * LBODY.GLEN[g.n] ? { n: g.n, t: (now - g.at) / 1000 } : p.own || null; p.x = q.x; p.y = q.y; p.z = q.z; p.yaw = q.yaw; const slow = MP.slow || 1;
    if (!p.fig || p.stale) { if (!built && START.done) { built = true; const old = p.fig, f = mpFigure(p); if (f) { if (old) old.remove(); p.fig = f; p.stale = false; f.pose(q, 0); p.skinT = now; p.was = now; continue; } } if (!p.fig) continue; }   // stale: he has changed how he looks
    const d = Math.min(0.5, (now - p.was) / 1000) / slow; p.was = now; if (d <= 0) continue; p.d2 = (q.x - LOB.me.x) ** 2 + (q.z - LOB.me.z) ** 2; p.seen = lobSeen(q.x, q.y, q.z) && (LOBPEOPLE.cams.length || mpSees(q.x, q.z)); const f = p.fig, x = f.x, z = f.z;
    f.pose(q, d, false); p.stride = f.b.go; if (!p.seen) continue; if (Math.abs(f.x - x) + Math.abs(f.z - z) > 4e-4) LOB.bust++; const wait = f.idle ? 32 : p.d2 > 144 ? 45 : p.d2 > 64 ? 30 : 0; if (now - p.skinT >= wait) due.push(p);
  }
  // working out a body's bones takes a little: the nearest and those that waited longest first, as many as fit; in between a body only goes along
  { const N = MP_NEAR; N.length = 0; for (const p of MP.players.values()) if (p.fig && p.d2 < 16) N.push(p); N.sort((a, b) => a.d2 - b.d2); N.forEach((p, i) => { const r = p.fig.fine ? NEAR.fineOut : NEAR.fineIn, on = i < NEAR.fine && p.d2 < r * r; if (on !== p.fig.fine) { p.fig.close(on); LOB.bust++; } }); }   // the nearest few with all their triangles
  due.sort((a, b) => (b.late || 0) - (a.late || 0) || a.d2 - b.d2); const t0 = performance.now(); let n = 0; for (const p of due) { if (n && performance.now() - t0 > 4) { p.late = (p.late || 0) + 1; continue; } p.fig.draw(); p.skinT = now; p.late = 0; n++; } LOBPEOPLE.drawn = n;
  mpTags(now); MP.worst = Math.max(MP.worst, performance.now() - start); LOBPEOPLE.ms += (performance.now() - start - LOBPEOPLE.ms) * 0.05;
}
function mpTags(now) { // names over the heads; what somebody says over his name. They give way to every box and button (notes.js), and to each other: the nearer one stays
  const c = LD.cam, L = MP.tagged || (MP.tagged = []); L.length = 0; c.updateMatrixWorld();
  for (const p of MP.players.values()) {
    if (p.away || p.hidden || HV.wall) continue; const v = _mpV.set(p.fig ? p.fig.x : p.x, p.fig ? p.fig.b.p[LBODY.C.py] + 0.90 * p.fig.p.d.h : p.y + 1.8, p.fig ? p.fig.z : p.z), far = Math.hypot(p.x - c.position.x, p.z - c.position.z); v.project(c);
    L.push({ p, far, X: (v.x + 1) / 2 * innerWidth, Y: (1 - v.y) / 2 * innerHeight, show: v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && far < 14 && mpSees(p.x, p.z) });
  }
  L.sort((a, b) => a.far - b.far); const top = (NOTES.top || 64) + 6, taken = [];
  for (const q of L) {
    const p = q.p; if (!p.tag) { p.tag = document.createElement('div'); p.tag.className = 'mpTag'; p.tag.append(document.createElement('i'), document.createElement('span')); p.tag.firstChild.style.background = mpColour(p.slot); p.tag.lastChild.textContent = p.name; MP.tags.appendChild(p.tag); }
    if (p.tagOf !== p.name) { p.tagOf = p.name; p.tag.style.display = ''; p.tagW = p.tag.offsetWidth; p.tagH = p.tag.offsetHeight; if (!p.tagW) p.tagOf = null; } const w = (p.tagW || 90) / 2, h = p.tagH || 22;
    if (q.show) { q.X = Math.max(w + 4, Math.min(innerWidth - w - 4, q.X)); q.Y = Math.max(q.Y, top + h); for (let n = 0; n < 6; n++) { const o = taken.find(o => noteHit([q.X - w, q.Y - h, q.X + w, q.Y], o, 1)); if (!o) break; q.Y = o[1] - 2; } }
    q.rect = [q.X - w, q.Y - h, q.X + w, q.Y]; const show = q.show && q.Y >= top + h - 0.5 && noteFree(q.rect), d = show ? '' : 'none'; if (p.tag.style.display !== d) p.tag.style.display = d; if (show) { p.tag.style.transform = 'translate(' + q.X.toFixed(1) + 'px,' + q.Y.toFixed(1) + 'px) translate(-50%,-100%)'; taken.push(q.rect); } q.on = show;
  }
  for (const q of L) sayBubble(q.p, q.show, q.X, q.on ? q.Y - (q.p.tagH || 22) - 4 : q.Y, now, top, taken);
}

// ---------- the button in the lobby and its panel ----------
function mpShow() {
  const n = [...MP.players.values()].filter(p => !p.fake).length + 1, s = MP.state;
  $('mpB').lastChild.textContent = s === 'on' ? n + ' here' : s === 'connecting' || s === 'retry' ? 'Joining' : 'Alone'; const w = s === 'on' ? n + (n === 1 ? ' here: only you' : ' here') : s === 'connecting' ? 'Joining\u2026' : s === 'retry' ? 'Reconnecting\u2026' : 'You are alone. Join others'; $('mpB').title = w; $('mpB').setAttribute('aria-label', w);
  $('mpState').textContent = !mpUrl() ? 'Multiplayer works on the public page:' : s === 'on' ? (n === 1 ? 'You are joined. Nobody else is here just now.' : n + ' here, you among them.') : s === 'connecting' ? 'Joining\u2026' : s === 'retry' ? 'The connection broke. Trying again\u2026' : MP.note || 'You are on your own.';
  $('mpJoin').classList.toggle('hidden', !mpUrl()); $('mpJoin').classList.toggle('pri', !mpSolo()); $('mpAlone').classList.toggle('pri', mpSolo()); $('mpAlone').classList.toggle('hidden', !mpUrl()); $('mpNameRow').classList.toggle('hidden', !mpUrl()); $('mpLink').classList.toggle('hidden', !!mpUrl()); $('mpFriends').classList.toggle('hidden', !mpUrl()); $('mpCodeSay').textContent = s === 'on' && MP.v3 && MP.code && MP.code !== 'new' ? 'Invite code: ' + MP.code + '. Friends who enter it see you in the lobby and in the library.' : 'With an invite code, friends see each other in the lobby and in the library.'; $('mpOpen').classList.toggle('hidden', !MP.code); if (!$('mpSheet').classList.contains('hidden')) sayList();
}
{
  // the count stands in the sign at the top left, like the buttons beside it
  const b = lobEl('button', 'mpB', '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.3"/><path d="M3 19.500c0-4 2.500-6.500 6-6.500s6 2.500 6 6.500M15.500 5.200a3.100 3.100 0 0 1 0 5.700M17.500 13.600c2.200.8 3.500 3 3.500 5.900"/></svg><span></span>'); $('where').appendChild(b); MP.tags = lobEl('div', 'mpTags'); document.body.appendChild(MP.tags);
  const s = document.createElement('section'); s.id = 'mpSheet'; s.className = 'sheet half hidden'; s.setAttribute('aria-label', 'Others in the lobby');
  s.innerHTML = '<div class="sh-head"><h2>Others</h2><button type="button" data-close aria-label="Close"><svg class="i"><use href="#i-close"/></svg></button></div><div class="sh-body"><p id="mpState" role="status"></p><div id="mpList"></div><div id="frList"></div><p id="mpLink"><a href="' + MP_PAGE + '" target="_blank" rel="noopener">' + MP_PAGE + '</a></p><div class="row"><button type="button" id="mpJoin">Join others</button><button type="button" id="mpAlone">Play alone</button></div><div id="mpFriends"><p id="mpCodeSay" class="small"></p><div class="row"><button type="button" id="mpNewCode">New friends\u2019 lobby</button><button type="button" id="mpOpen">Open lobby</button></div><div class="row"><input id="mpCodeIn" type="text" maxlength="8" autocomplete="off" placeholder="Invite code" aria-label="Invite code"><button type="button" id="mpCodeGo">Join friends</button></div></div><div class="row" id="mpNameRow"><label for="mpNameIn">Your name</label><input id="mpNameIn" type="text" maxlength="16" autocomplete="off"></div><div class="row"><button type="button" id="mpLook">Change how you look</button></div><p class="small">Joined, others see your figure, its name, where it is and what it does, and everybody has the same clock, in real time (UTC). No account; nothing about you is sent. Somebody you hide is hidden from you only.</p></div>';
  document.body.appendChild(s); s.querySelector('[data-close]').onclick = () => closeAll();
  b.onclick = () => { $('mpNameIn').value = mpMe().name; openSheet('mpSheet'); mpShow(); };
  $('mpJoin').onclick = () => { closeAll(); LS.set('mpAlone', false); MP.stopped = false; MP.notBefore = 0; if (MP.state !== 'on') mpJoin(); };
  $('mpLook').onclick = () => { closeAll(); mirOpen(); };
  const go = code => { closeAll(); MP.code = code; LS.set('mpCode', code === 'new' ? '' : code); LS.set('mpAlone', false); MP.stopped = false; MP.notBefore = 0; if (MP.state === 'on') mpSay(['bye']); mpEnd('off', '', true); mpJoin(); };
  $('mpNewCode').onclick = () => go('new'); $('mpOpen').onclick = () => go('');
  $('mpCodeGo').onclick = () => { const c = $('mpCodeIn').value.trim().toUpperCase(); if (/^[2-9A-HJKMNP-Z]{8}$/.test(c)) go(c); else toast('An invite code has 8 letters and numbers.'); };
  $('mpAlone').onclick = () => { closeAll(); LS.set('mpAlone', true); mpAlone(); };
  $('mpNameIn').onchange = () => { const me = mpMe(), name = $('mpNameIn').value.trim().slice(0, 16); if (!name) { $('mpNameIn').value = me.name; return; } me.name = name; LS.set('mpMe', me); if (MP.state === 'on') mpSay(['me', { name, look: me.look }]); };
  addEventListener('pagehide', () => { if (MP.state === 'on') mpSay(['bye']); });
  addEventListener('pageshow', e => { if (e.persisted && MP.want) mpConnect(); });
  mpShow();
}
window.BabelMP = { MP, join: mpJoin, alone: mpAlone, sayGo: (k, n) => sayGo(k, n), /*@dev*/ mpNew, mpFrame, /*@/dev*/ };
/*@dev*/
// dev: five who are not there, walking about; and what the line is doing
{
  let fakes = 0;
  $('dMpFake').onclick = async () => {
    closeAll(); if (fakes) { clearInterval(fakes); fakes = 0; for (const [k, p] of MP.players) if (p.fake) mpGone(k); $('dMpFake').classList.remove('on'); return; }
    if (!LOB.on) { if (FP.on) FP.goal = 'lobby'; await lobGo(); } if (!LOB.on) return; if (!START.done) toast('The library is still getting ready: they come with it.', 3000);
    const W = [0, 1, 2, 3, 4].map(i => { const slot = 100 + i, x = -3.2 + i * 1.6, z = 1.6 - (i % 2) * 0.8; mpNew({ slot, id: 'fake' + i, fake: true, name: 'Fake ' + (i + 1), look: [i & 1, i, i + 2, i], x, z }); return { slot, x, z, a: i * 1.3 }; });
    fakes = setInterval(() => W.forEach(w => { const p = MP.players.get(w.slot); if (!p) return; w.a += (Math.random() - 0.5) * 0.5; let x = w.x + Math.sin(w.a) * 0.2, z = w.z + Math.cos(w.a) * 0.2; if (Math.abs(x) > 4.6 || z > 4.8 || z < -4.8) { w.a += Math.PI; x = w.x; z = w.z; } w.x = x; w.z = z; mpSample(p, x, z, Math.round((w.a + Math.PI) / (2 * Math.PI) * 256) & 255, 1); }), 220);
    $('dMpFake').classList.add('on');
  };
  setInterval(() => { if ($('dev').classList.contains('hidden')) return; const t = performance.now(), L = MP.msgs.filter(m => m[0] > t - 60000), out = L.filter(m => m[1]).length; $('dNet').textContent = (MP.state === 'on' ? 'Connected' : 'Not connected (' + MP.state + ')') + ' \u00b7 ' + (mpUrl() || 'no server in this build') + ' \u00b7 players ' + MP.players.size + ' \u00b7 messages a minute: ' + out + ' out, ' + (L.length - out) + ' in'; }, 1000);
}
/*@/dev*/
