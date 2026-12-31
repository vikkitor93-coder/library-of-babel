// =====================================================================
// Friends in the library. Only in a private lobby (an invite code): everybody there also sees each other among the shelves, on the
// stairs, in the rooms and while falling. Floor and segment numbers are never sent: each page sends a hash of its own two, and
// the others compare it with the hashes of the places around them. Going to somebody far away asks their page for a place recipe.
// =====================================================================
const FR = { got: null, sent: '', sentAt: 0, movedAt: 0, moved: '', meshes: null, near: 0 };
const frHash = (s, salt) => { let a = 0x811c9dc5 ^ salt, b = 0x01000193 + salt; const d = s.d; a = Math.imul(a ^ (s.neg ? 1 : 2), 16777619); b = Math.imul(b ^ (s.neg ? 3 : 4), 0x5bd1e995); for (let i = 0; i < d.length; i++) { a = Math.imul(a ^ d[i], 16777619); b = Math.imul(b ^ (d[i] + i), 0x5bd1e995); b ^= b >>> 13; } return [a >>> 0, b >>> 0]; };
const frKey = h => h[0] + ',' + h[1], frSalt = () => strSeed(layoutSig());
// the hashes of the places around one of my two numbers, kept until that number changes
const frRound = { f: { of: null, map: null }, s: { of: null, map: null } };
function frMap(which, num, shift, reach) {
  const c = frRound[which]; if (c.of === num && c.shift === shift) return c.map; const m = new Map();
  for (let k = -reach; k <= reach; k++) m.set(frKey(frHash(BM.sAdd(num, shift + k), frSalt())), shift + k);
  c.of = num; c.shift = shift; c.map = m; return m;
}
const frOn = () => MP.state === 'on' && MP.v3 && [...MP.players.values()].some(p => !p.fake);
const frInLibrary = () => !LOB.on && !FP.on && !!scene3;
function frFrame() { // 26 bytes: where I am in the library
  const v = new DataView(new ArrayBuffer(26)), c = (x, a, b) => Math.max(a, Math.min(b, Math.round(x) || 0)), falling = pl.falling && !st.fly;
  v.setUint8(0, 5); v.setInt16(1, c(st.x * 100, -32000, 32000), true); v.setInt16(3, c(st.z * 100, -32000, 32000), true); v.setUint8(5, Math.round(st.yaw / (2 * Math.PI) * 256) & 255); v.setInt16(6, c(st.y * 100, -32000, 32000), true); v.setInt8(8, falling ? c(pl.vy, -127, 127) : 0);
  v.setUint8(9, (pl.crouch ? 1 : 0) | (pose ? 2 : 0) | (!pl.ground && !falling ? 3 : 0) | (pl.sprint ? 4 : 0) | (falling ? 8 : 0));
  const f = frHash(BM.sAdd(st.floor, fallQ.shift), frSalt()), s = frHash(st.seg, frSalt()); v.setUint32(10, f[0], true); v.setUint32(14, f[1], true); v.setUint32(18, s[0], true); v.setUint32(22, s[1], true); return v.buffer;
}
function frSend() { // from the 0.22 s beat: only when something changed, and now and then so that standing friends are not taken for gone
  if (!frInLibrary() || !frOn()) return; const t = performance.now(), here = [st.x.toFixed(1), st.z.toFixed(1), st.y.toFixed(1), Math.round(st.yaw * 20), fallQ.shift, pl.falling].join(' ') + BM.sNum(st.seg) + BM.sNum(st.floor);
  if (here !== FR.moved) { FR.moved = here; FR.movedAt = t; }
  const buf = frFrame(), key = String(new Uint8Array(buf));
  if (key === FR.sent && (t - FR.sentAt < 60000 || t - FR.movedAt > 1800000 || document.hidden)) return;
  if (!mpToken()) return; mpSay(buf); FR.sent = key; FR.sentAt = t;
}
function frGot(v) { // 27 bytes: where somebody is
  if (v.byteLength !== 27) return; const p = MP.players.get(v.getUint8(1)); if (!p || v.getUint8(1) === MP.slot) return; const u = at => [v.getUint32(at, true), v.getUint32(at + 4, true)];
  p.lib = { x: v.getInt16(2, true) / 100, z: v.getInt16(4, true) / 100, h: v.getUint8(6) / 256 * 2 * Math.PI, y: v.getInt16(7, true) / 100, vy: v.getInt8(9), b: v.getUint8(10), f: frKey(u(11)), s: frKey(u(19)), t: performance.now() }; p.away = true;
}
// where a friend is from where I am: floors and segments between us, or null when far
function frWhere(p) {
  const L = p.lib; if (!L || !frInLibrary()) return null; const big = st.floor.d.length + st.seg.d.length > 200;   // huge numbers: a smaller round, adding them takes a moment
  const df = frMap('f', st.floor, fallQ.shift, big ? 4 : 24).get(L.f), ds = frMap('s', st.seg, 0, 4).get(L.s);
  return df == null || ds == null ? null : { df, ds };
}

// ---------- the figures ----------
function frMesh(p) {
  if (!FR.meshes) FR.meshes = { body: new THREE.CylinderGeometry(0.13, 0.3, 1.35, 12).translate(0, 0.675, 0), head: new THREE.SphereGeometry(0.14, 14, 10).translate(0, 1.55, 0), nose: new THREE.BoxGeometry(0.05, 0.05, 0.07).translate(0, 1.55, -0.15), skin: new THREE.MeshBasicMaterial({ color: '#d9a98a' }) };
  const M = FR.meshes, g = new THREE.Group(), cloth = new THREE.MeshBasicMaterial({ color: mpColour(p.slot) }); g.add(new THREE.Mesh(M.body, cloth), new THREE.Mesh(M.head, M.skin), new THREE.Mesh(M.nose, M.skin)); g.rotation.order = 'YXZ'; g.userData.cloth = cloth; scene.add(g);
  const tag = document.createElement('div'); tag.className = 'mpTag'; tag.append(document.createElement('i'), document.createElement('span')); tag.firstChild.style.background = mpColour(p.slot); FR.tags.appendChild(tag); g.userData.tag = tag; return g;
}
function frDrop(p) { const g = p.libFig; if (!g) return; scene.remove(g); g.userData.cloth.dispose(); g.userData.tag.remove(); p.libFig = null; stateVer++; }
const _frV = typeof THREE !== 'undefined' ? new THREE.Vector3() : null;
function frTick(now) { // every picture in the library
  let near = 0;
  for (const p of MP.players.values()) {
    const w = !p.hidden && frOn() ? frWhere(p) : null; if (!w) { frDrop(p); continue; }
    const L = p.lib, age = Math.min(1, (now - L.t) / 1000), x = L.x + w.ds * G.segLen, y = L.y + (w.df - fallQ.shift) * G.floorH + (L.b & 8 ? L.vy * age : 0), z = L.z; let g = p.libFig; const fresh = !g; if (fresh) g = p.libFig = frMesh(p); near++;
    const far = fresh || Math.abs(x - g.position.x) + Math.abs(y - g.position.y) + Math.abs(z - g.position.z) > (L.b & 8 ? 12 : 3), k = far ? 1 : 0.2, dx = (x - g.position.x) * k, dy = (y - g.position.y) * (L.b & 8 ? 1 : k), dz = (z - g.position.z) * k;
    g.position.x += dx; g.position.y += dy; g.position.z += dz; g.rotation.y = L.h; g.rotation.x = L.b & 8 ? -1.35 : 0; g.scale.y = (L.b & 3) === 1 || (L.b & 3) === 2 ? 0.65 : 1;
    if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 0.002) stateVer++;
    const tag = g.userData.tag; _frV.set(g.position.x, g.position.y + 1.95 * g.scale.y, g.position.z); const d = _frV.distanceTo(camera.position); _frV.project(camera);
    const show = _frV.z < 1 && Math.abs(_frV.x) < 1 && Math.abs(_frV.y) < 1 && d < 40; tag.style.display = show ? '' : 'none'; if (show) { if (tag.lastChild.textContent !== p.name) tag.lastChild.textContent = p.name; tag.style.transform = 'translate(' + ((_frV.x + 1) / 2 * innerWidth).toFixed(1) + 'px,' + ((1 - _frV.y) / 2 * innerHeight).toFixed(1) + 'px) translate(-50%,-100%)'; }
  }
  FR.near = near;
}

// ---------- going to somebody ----------
const FR_KINDS = ['o', 'n', 'f', 'r', 'e', 'm', 'w', 'c', 'g', 'd'];
function frPortable(r, depth) { // a place recipe that another device can follow: nothing that is only saved here
  if (!r || typeof r !== 'object' || !r.b || !FR_KINDS.includes(r.b.k) || r.b.big || depth > 2) return false;
  if (![r.df || 0, r.ds || 0].every(n => Number.isSafeInteger(n))) return false; return r.b.k !== 'd' || frPortable(r.b.from, (depth || 0) + 1);
}
function frMine() { // my place, to be told to a friend who asked
  if (!frInLibrary()) return ''; const r = FF.on && !FF.anchored ? ffPlaceNow().rec : st.recipe, out = Object.assign({}, r, { df: (r.df || 0) + fallQ.shift });
  if (!frPortable(out)) return ''; const t = encodeURIComponent(JSON.stringify([out, +st.x.toFixed(2), +st.z.toFixed(2)])); return t.length <= 400 ? t : '';
}
async function frArrive(from, text) {
  if (FR.got !== from) return; FR.got = null; const p = [...MP.players.values()].find(q => q.id === from); let a = null;
  try { a = JSON.parse(decodeURIComponent(text)); } catch (e) { }
  if (!a || !frPortable(a[0])) { toast('Their place cannot be sent from where they are. Ask them to come to you.', 4500); return; }
  try {
    const r = a[0], q = await resolveRecipe(r), x = Math.max(0, Math.min(G.segLen - 0.01, +a[1] || 0)), z = +a[2] || 0; settleAnchor(); if (pose) setPose(null);
    teleport(q.floor, q.seg, sideOf(z), r, null); st.x = x < 1.8 ? x + 1.8 : x - 1.8; st.z = Math.sign(z || 1) * Math.min(Math.abs(z), wallZ() + 12); st.yaw = st.x < x ? -Math.PI / 2 : Math.PI / 2; st.y = 0.03; ensureSafe(); toast('You are with ' + (p ? p.name : 'your friend') + '.');
  } catch (e) { toast('That place could not be reached: ' + e.message, 4500); }
}
function frText(m) { // lobby-mp.js
  if (m[0] === 'ask') { if (MP.v3) mpSay(['here', m[1], frMine()]); return true; }
  if (m[0] === 'here') { if (typeof m[2] === 'string') frArrive(m[1], m[2]); return true; }
  return false;
}
function frGo(p) { closeAll(); FR.got = p.id; mpSay(['ask', p.id]); toast('Asking where ' + p.name + ' is\u2026'); }

// ---------- the list, and the button in the library ----------
function frList() {
  const box = $('frList'); if (!box) return; const others = MP.state === 'on' && MP.v3 ? [...MP.players.values()].filter(p => !p.fake) : [];
  const rows = others.map(p => { const w = frWhere(p); return { p, text: p.name + ' \u00b7 ' + (p.lib ? w ? (w.df || w.ds ? 'close by' : 'here') : 'far away in the library' : 'in the lobby') }; }), key = rows.map(r => r.p.id + r.text).join('|'); if (box.dataset.key === key) return; box.dataset.key = key; box.textContent = '';
  for (const r of rows) { const row = document.createElement('div'); row.className = 'row'; const s = document.createElement('span'); s.textContent = r.text; row.appendChild(s); if (r.p.lib) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Go to them'; b.onclick = () => frGo(r.p); row.appendChild(b); } box.appendChild(row); }
}
{
  FR.tags = lobEl('div', 'frTags'); FR.tags.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;z-index:5'; document.body.appendChild(FR.tags);
  const b = lobEl('button', 'frB', 'Friends'); b.type = 'button'; b.className = 'hidden'; b.style.cssText = 'position:fixed;left:8px;top:74px;z-index:6;min-height:44px'; document.body.appendChild(b); b.onclick = () => { openSheet('mpSheet'); mpShow(); frList(); };
  setInterval(() => { frSend(); const show = frInLibrary() && frOn() && !document.body.classList.contains('immersive'); b.classList.toggle('hidden', !show); if (!$('mpSheet').classList.contains('hidden')) frList(); if (!frInLibrary()) for (const p of MP.players.values()) frDrop(p); }, 220);
}
