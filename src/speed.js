// ---------- how fast is it? A small readout, and a test whose result can be photographed ----------
const SPEED = { on: LS.get('speedOn', false), run: false, js: 0, el: null, job: 0, keep: null, why: '' };
function speedMenu() {
  $('fullBox').classList.toggle('hidden', !(window.innerWidth * window.innerHeight > LK.AREA)); $('sFull').checked = LK.full; $('sSpeed').checked = SPEED.on;
  $('farSel').innerHTML = [['auto', 'Auto'], ['full', 'Full'], ['simple', 'Simple']].map(([k, n]) => `<button type="button" data-far="${k}">${n}<small></small></button>`).join(''); $('farSel').querySelectorAll('button').forEach(b => b.onclick = () => { farChoose(b.dataset.far); pickShow(); }); pickShow();
}
// what is chosen (the marked button), what is drawn now (its small line), and why. While the menu is open this follows what happens
function pickShow() {
  const p = farPick(), lv = SAFE.on ? 0 : FAR.level || 0, ready = START.done && FAR.mesh, put = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  for (const b of $('farSel').children) { const k = b.dataset.far, on = k === p; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); put(b.querySelector('small'), k === 'full' && farBusy() ? 'preparing\u2026' : ready && k !== 'auto' && (k === 'full') === lv > 0 ? 'drawn now' : ''); }
  put($('farNow'), farSays()); put($('qualNow'), qualSays());
}
setInterval(() => { if (!$('mnPicture').classList.contains('hidden')) pickShow(); }, 400);
$('bFirstView').onclick = () => { lookFirst(); renderLook(); speedMenu(); }; $('verNow').textContent = 'Version ' + RELEASE;
$('sFull').onchange = () => { LK.setFull($('sFull').checked); goodTouched('qual'); };
$('sSpeed').onchange = () => { SPEED.on = $('sSpeed').checked; LS.set('speedOn', SPEED.on); speedShow(); };
const speedSize = () => { const e = renderer.domElement, p = !LOB.on && POST.w, w = p || e.width, h = p ? POST.h : e.height; return w + ' x ' + h + (e.width > w + 1 ? ', shown at ' + e.width + ' x ' + e.height : ''); };
const speedQ = () => LK.quality + (LK.quality === 'Auto' ? ' ' + (LK.auto.i + 1) + '/' + LKA.length : '') + (LK.full ? ', full sharpness' : '');
// one line for the settings: what is drawn now, of what the screen has. So one can see whether the setting is the reason for a soft picture
function qualityNow() { const v = LK.sizeOf(T.pr, new THREE.Vector2()), o = LK.sizeOf(LK.outFor(T.pr), new THREE.Vector2()), s = LK.devSize(), q = SAFE.on ? 'Safe' : LK.quality === 'held' ? 'Auto' : LK.quality; return q + ': ' + (q === 'Auto' ? 'step ' + (LK.auto.i + 1) + ' of ' + LKA.length + ', ' : '') + v.x + ' x ' + v.y + ' of ' + s.w + ' x ' + s.h + ' pixels' + (FAR.mesh ? ', far view: ' + (SAFE.on || !FAR.level ? 'simple' : FAR.level > 1 ? 'full' : 'without fine detail') : '') + (LK.q.lines && FAR.level && o.x > v.x + 1 ? ', far lines ' + o.x + ' x ' + o.y : ''); }
LK.now = () => scene3 && renderer ? qualityNow() : '';
function speedShow() {
  if (!SPEED.on) { if (SPEED.el) SPEED.el.style.display = 'none'; return; }
  if (!SPEED.el) { SPEED.el = document.createElement('div'); SPEED.el.id = 'speedBox'; SPEED.el.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:40;background:rgba(10,10,12,.72);color:#f4eedf;font:12px/1.35 Oswald,sans-serif;padding:3px 7px;border-radius:5px;pointer-events:none;white-space:pre'; document.body.appendChild(SPEED.el); }
  SPEED.el.style.display = ''; const S = LK.stats || {}; SPEED.el.textContent = Math.round(fps) + ' pictures a second, ' + (1000 / Math.max(fps, 0.1)).toFixed(1) + ' ms (own work ' + SPEED.js.toFixed(1) + ')\n' + speedQ() + ', ' + (POST.w || LOB.on ? speedSize() : '') + (S.kind === 'full' || !S.kind ? '' : ', still');
}
// ---------- the test ----------
// Every row is one picture quality, by day or by night, with the simple or the full far view: one whole new picture looking across the chasm (that is where the far view costs), and then the pictures a second
// standing still, looking across, turning round and walking, and the longest stop. The full view is prepared before anything is timed with it.
// While it runs the game itself stands still (play.js), nothing of his is written, and everything is put back at once at the end, by Stop, when the page is put away, or after a fault (speedBack).
const SPEEDT = { day: 720, night: 1410, row: 5300 };
const speedNot = () => !START.done || !scene3 || !FAR.mesh ? 'The library is not ready yet. Try again in a moment.' : LOB.on ? 'The test measures the library. Go in first, then try again.' : SAFE.on ? 'Safe is on, and it draws no far view. Choose another picture quality first, then try again.' : pose ? 'Get up first, then try again.' : pl.falling || pl.dead || FF.on || ed.on ? 'Stand on the walkway first, then try again.' : '';
function speedBack() {
  const k = SPEED.keep; if (!k) return; SPEED.keep = null; SPEED.run = false; farDrop(); START.testing = false; Object.assign(st, k.st); LK.view = k.view; LOD.fadeMs = k.fade; START.up = k.up; const lost = SAFE.lost !== k.lost;
  if (FAR.mesh && !lost) farPut(k.lv); LK.farCap = k.cap; Object.assign(LK.auto, { i: k.i, n: 0, sum: 0, good: 0, wait: 1.5, last: 0 }); LK.quality = k.q; if (!SAFE.on) lkApplyQ(k.lk); lensTo(k.lens, true); LK.snapTime(); NPC.dirty = true; FAR.restT = 0; STILL.kept = false; STILL.dyn = '';
  input.keys.clear(); input.mx = input.my = 0; lastT = performance.now(); acc = 0; goodReset(lastT); updateHud(true); viewNote('speed test over' + (SPEED.why ? ': ' + SPEED.why : '')); setTimeout(farFull, 300);
}
function speedStop(why) { if (!SPEED.run) return; SPEED.why = why || 'stopped'; SPEED.job++; speedBack(); }
window.addEventListener('pagehide', () => speedStop('away'), true); window.addEventListener('visibilitychange', () => { if (document.hidden) speedStop('away'); }, true);      // before the place is saved (app.js)
$('gl').addEventListener('webglcontextlost', () => speedStop('lost'));
// o: { all: every quality (else the one in use), say({ i, n, name, left, prep }) }. Gives back { rows, why }
async function speedTest(o) {
  o = Object.assign({ all: false, say: () => { } }, o); const not = SPEED.run ? 'It is running already.' : speedNot(); if (not) return { rows: [], why: not };
  const gl = renderer.getContext(), px = new Uint8Array(4), next = () => new Promise(r => requestAnimationFrame(r)), rows = [], job = ++SPEED.job, gone = () => job !== SPEED.job, end = () => { renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  SPEED.why = ''; SPEED.keep = { st: { x: st.x, y: st.y, z: st.z, yaw: st.yaw, pitch: st.pitch, paused: st.paused, time: st.time }, view: LK.view, q: LK.quality, lk: START.up && LKQ[LK.quality] ? LKQ[LK.quality] : LK.q, i: LK.auto.i, cap: LK.farCap, up: null, lv: FAR.level || 0, fade: LOD.fadeMs, lens: LENS.z, lost: SAFE.lost };
  const K = SPEED.keep, was = LK.quality === 'Auto' ? { q: 'Auto', set: K.lk, step: K.i + 1 } : { q: LK.quality, set: K.lk }; SPEED.run = true; viewNote('speed test'); farDrop(); goodBox(null); lensTo(1, true); LK.view = null; LOD.fadeMs = 0;
  const side = sideOf(st.z), sg = side ? 1 : -1, along = sg * Math.PI / 2, over = side ? 0 : Math.PI, base = { y: 0.03, z: sg * (railZ() + 1.35), pitch: 0.05 }, day = Math.floor(st.time / 1440) * 1440, L = G.segLen, list = [];
  for (const q of o.all ? ['Low', 'Medium', 'High', 'Ultra'].map(n => ({ q: n, set: LKQ[n] })) : [was]) for (const view of ['simple', 'full']) for (const light of ['day', 'night']) list.push(Object.assign({ view, light }, q));
  // moves for ms, drawing as the game does: pictures a second and the longest stop
  const go = async (ms, at, step) => { if (gone()) return { fps: 0, worst: 0 }; Object.assign(st, base, at); render(); await next(); const t0 = await next(); let last = t0, n = 0, worst = 0; while (!gone() && (last - t0 < ms || n < 2)) { step((last - t0) / 1000); render(); const now = await next(); worst = Math.max(worst, now - last); last = now; n++; } return { fps: n * 1000 / Math.max(1, last - t0), worst }; };
  let fail = '', spent = 0, done = 0; const say = (i, prep) => { const r = list[i]; o.say({ i, n: list.length, prep, name: r.q + ', ' + r.light + ', ' + r.view + ' far view', left: Math.max(1, Math.round((list.length - i) * (done ? spent / done : SPEEDT.row) / 1000)) }); };
  try {
    while (FAR.asked && !gone()) { say(0, true); await new Promise(r => setTimeout(r, 100)); }      // a far view that was being prepared lets go first
    for (let i = 0; i < list.length && !gone(); i++) {
      const r = list[i], row = { q: r.q, step: r.step, light: r.light, view: r.view }, full = r.view === 'full';
      if (full && !fail && FAR.made[2] == null) { say(i, true); for (const to of [1, 2]) { FAR.asked = true; let m; try { m = await farMake(to, gone); } finally { FAR.asked = false; } if (gone()) { if (!SPEED.run) farFull(); break; } if (m.why) { fail = { broken: 'the graphics driver could not build it', late: 'it was not ready after five minutes' }[m.why]; break; } } if (gone()) break; START.prep = null; }
      say(i); const t0 = performance.now(); if (full && fail) { row.why = 'Full could not be prepared: ' + fail; rows.push(row); continue; }
      farPut(full ? 2 : 0); LK.quality = r.q; lkApplyQ(r.set); st.time = day + SPEEDT[r.light]; LK.snapTime(); NPC.dirty = true; FAR.restT = 0; Object.assign(st, base, { x: 20, yaw: over });
      for (let n = 0, t = performance.now(); !gone() && (n < 4 || performance.now() - t < 420) && n < 60; n++) { st.yaw += 1e-3; render(); await next(); } if (gone()) break;      // sizes, light, tables, first use: not timed
      row.size = POST.w + ' x ' + POST.h; end(); { const t = performance.now(); let n = 0; while (n < 3 || performance.now() - t < 400 && n < 60) { st.yaw += 1e-3; render(); end(); n++; } row.ms = (performance.now() - t) / n; } await next(); if (gone()) break;
      const still = await go(400, { x: 9, yaw: -along - sg * 0.3 }, () => { }), across = await go(1000, { x: 20 }, t => { st.yaw = over + 0.35 * Math.sin(t * 4); }), turn = await go(1300, { x: 20 }, t => { st.yaw = over + sg * (Math.PI / 2 - t * 2.4); }), walk = await go(1000, { yaw: along - sg * 0.2 }, t => { st.x = (side ? L - 14 : 14) + (side ? -1 : 1) * t * 1.5; });
      if (gone()) break; Object.assign(row, { still: still.fps, across: across.fps, turn: turn.fps, walk: walk.fps, worst: Math.max(across.worst, turn.worst, walk.worst) }); rows.push(row); spent += performance.now() - t0; done++; if (full && FARTRY.to) farUnmark('ok 2');
    }
  } catch (e) { SPEED.why = 'fault: ' + e.message; safeLog('speed test: ' + e.message); } finally { if (!gone()) speedBack(); }
  return { rows, why: SPEED.why, all: o.all };
}
// Which setting to take: the finest that stays smooth by day and by night, the full view before a finer picture. Nothing smooth: the quickest
function speedAdvice(rows) {
  const sets = []; for (const r of rows) { if (r.why) continue; let s = sets.find(x => x.q === r.q && x.view === r.view); if (!s) sets.push(s = { q: r.q, view: r.view, fps: 1e9, ms: 0, n: 0 }); s.n++; s.fps = Math.min(s.fps, r.across, r.turn, r.walk); s.ms = Math.max(s.ms, r.ms); }
  const all = sets.filter(s => s.n > 1), top = Math.max(0, ...rows.filter(r => !r.why).map(r => Math.max(r.across, r.turn, r.walk))), order = ['Ultra full', 'High full', 'Medium full', 'Ultra simple', 'High simple', 'Low full', 'Medium simple', 'Low simple', 'Auto full', 'Auto simple']; if (!all.length) return null;
  const good = all.filter(s => s.fps >= Math.min(40, 0.8 * top) && s.fps >= 25 && s.ms < 28).sort((a, b) => order.indexOf(a.q + ' ' + a.view) - order.indexOf(b.q + ' ' + b.view))[0], s = good || all.slice().sort((a, b) => b.fps - a.fps)[0], name = s.q + ' with the ' + s.view + ' view';
  return Object.assign({ text: good ? 'Best for this device: ' + name + '.' : 'Nothing runs smoothly here. The quickest is ' + name + ' (' + goodSay(s.fps) + ').' }, s);
}
function speedText(r) { // the result as plain text
  const f = (v, n) => String(v).padStart(n), l = ['Speed test, Library of Babel, version ' + r.version, r.chip, r.screen, '', 'pictures a second'.padEnd(22) + ' still across turn walk | ms a picture, worst stop']; let q = '';
  for (const x of r.rows) { if (x.q !== q) { q = x.q; l.push(speedName(x) + (x.size ? ', ' + x.size : '')); } l.push('  ' + (x.light + ', ' + x.view).padEnd(20) + (x.why ? ' ' + x.why : f(Math.round(x.still), 6) + f(Math.round(x.across), 7) + f(Math.round(x.turn), 5) + f(Math.round(x.walk), 5) + ' | ' + x.ms.toFixed(1) + ' ms, ' + Math.round(x.worst) + ' ms')); }
  if (r.advice) l.push('', r.advice.text); l.push('', viewText()); return l.join('\n');
}
const speedName = x => x.q + (x.step ? ' (step ' + x.step + ' of ' + LKA.length + ')' : '');
// ---------- the card: choose, run, result ----------
function speedCard(html) { let b = $('speedOut'); if (html == null) { if (b) b.parentNode.remove(); return null; } if (!b) { const s = document.createElement('div'); s.id = 'speedShade'; s.innerHTML = '<div id="speedOut" role="dialog" aria-label="Speed test"></div>'; document.body.appendChild(s); b = $('speedOut'); } b.innerHTML = html; return b; }
$('bSpeed').onclick = () => {
  closeAll(); if (input.mouseLook) stopMouseLook(); const not = speedNot(), bt = (id, t, c) => `<button type="button" id="${id}"${c ? ' class="' + c + '"' : ''}>${t}</button>`;
  const b = speedCard('<h3>Speed test</h3><p>' + (not ? esc(not) : 'How fast is this device by day and by night, with the simple and with the full far view?') + '</p><div class="acts">' + (not ? '' : bt('speedQuick', 'Quick<small>this quality, 25 seconds</small>', 'pri') + bt('speedAll', 'Complete<small>every quality, 2 minutes</small>', 'pri')) + bt('speedLog', 'Copy the last changes') + bt('speedX', 'Close') + '</div><p class="low" style="margin:9px 0 0">Version ' + RELEASE + '. The last changes of the view can help to find a fault; they stay on this device unless you copy them.</p>'); b.className = ''; $('speedLog').onclick = () => copyText('Library of Babel, version ' + RELEASE + (START.farVer ? ' (' + START.farVer.slice(0, 6) + ')' : '') + ', screen ' + innerWidth + ' x ' + innerHeight + ' at ' + (+devicePixelRatio.toFixed(2)) + '\n' + viewText(), 'The text');
  $('speedX').onclick = () => speedCard(null); if (!not) { $('speedQuick').onclick = () => speedGo(false); $('speedAll').onclick = () => speedGo(true); }
};
async function speedGo(all) {
  const b = speedCard('<h3>Speed test</h3><p id="speedNow"></p><progress max="1" value="0"></progress><p class="low"><span id="speedLeft"></span></p><div class="acts"><button type="button" id="speedHalt" class="pri">Stop</button></div>'); b.className = 'run'; const bar = b.querySelector('progress'); $('speedHalt').onpointerdown = $('speedHalt').onclick = e => { e.preventDefault(); speedStop('stopped'); };
  const r = await speedTest({ all, say: s => { if (!$('speedNow') || !SPEED.run) return; const t = s.prep ? 'Preparing the full view. This can take a while, and is not counted.' : s.name; if ($('speedNow').textContent !== t) $('speedNow').textContent = t; if (s.prep) bar.removeAttribute('value'); else { bar.max = s.n; bar.value = s.i; } $('speedLeft').textContent = s.i + 1 + ' of ' + s.n + (s.prep ? '' : ', about ' + s.left + ' s left') + '. Please do not touch the picture.'; } }); if (!$('speedHalt')) return;
  speedResult(r);
}
function speedResult(r) {
  const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), f = v => Math.round(v), v = k => `<td${k < 25 ? ' class="bad"' : ''}>${f(k)}`, end = { stopped: 'Stopped.', away: 'Stopped, because the page was put away.', lost: 'Stopped: the graphics chip dropped the picture.' }[r.why] || (r.why ? 'Stopped. ' + r.why : ''); SPEED.last = r;
  r.chip = String(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).replace(/ANGLE \(|\)$/g, '').slice(0, 90); r.screen = 'Screen ' + innerWidth + ' x ' + innerHeight + ' at ' + (+devicePixelRatio.toFixed(2)) + (LK.full ? ', full sharpness' : ''); r.version = RELEASE + (START.farVer ? ' (' + START.farVer.slice(0, 6) + ')' : ''); r.advice = speedAdvice(r.rows); const a = r.advice, have = a && a.q === qualChosen() && a.view === (farPick() === 'auto' ? '' : farPick()); let q = '', h = '';
  for (const o of r.rows) { if (o.q !== q) { q = o.q; h += `<tr class="q"><th colspan="7">${esc(speedName(o))} <small>${o.size || ''}</small></tr>`; } h += `<tr><td>${o.light === 'day' ? 'Day' : 'Night'}, ${o.view}` + (o.why ? `<td colspan="6" class="why">${esc(o.why)}` : v(o.still) + v(o.across) + v(o.turn) + v(o.walk) + `<td>${o.ms < 9.95 ? o.ms.toFixed(1) : f(o.ms)}<td${o.worst > 150 ? ' class="bad"' : ''}>${f(o.worst)}`) + '</tr>'; }
  const b = speedCard('<h3>Speed test</h3><p class="low">' + esc(r.chip) + '<br>' + esc(r.screen) + '. Version ' + esc(r.version) + '</p>' + (end ? '<p>' + esc(end) + '</p>' : '') + (h ? '<table><thead><tr><th><th>Still<th>Across<th>Turn<th>Walk<th>ms<th>Worst</tr></thead><tbody>' + h + '</tbody></table><p class="low">Pictures a second, up to the 60 or 120 of the screen. ms: one picture looking across. Worst: the longest stop, in ms.</p>' : '')
    + (a ? '<p id="speedBest">' + esc(a.text) + (have ? ' You have it now.' : '') + '</p>' : '') + '<div class="acts">' + (a && !have ? '<button type="button" id="speedUse" class="pri">Use this</button>' : '') + (h ? '<button type="button" id="speedCopy">Copy as text</button>' : '') + '<button type="button" id="speedX">Close</button></div>'); b.className = 'res';
  $('speedX').onclick = () => speedCard(null); if ($('speedCopy')) $('speedCopy').onclick = () => copyText(speedText(r), 'The result', () => { const t = document.createElement('textarea'); t.readOnly = true; t.value = speedText(r); $('speedCopy').replaceWith(t); t.select(); });
  if ($('speedUse')) $('speedUse').onclick = () => { speedCard(null); if (a.q !== qualChosen() || LK.quality !== a.q) LK.setQuality(a.q); farChoose(a.view); if (a.fps >= 25) goodPut({ q: a.q, i: a.q === 'Auto' ? LK.auto.i : -1, far: a.view, lv: a.view === 'full' ? 2 : 0, full: !!LK.full }, a.fps); toast('Now ' + a.q + ' with the ' + a.view + ' view.', 3500); };
}
// no key reaches the game while the card is up; Esc stops the test, or closes the card
window.addEventListener('keydown', e => { if (!$('speedOut')) return; if (e.key === 'Escape') { e.preventDefault(); if (SPEED.run) speedStop('stopped'); else speedCard(null); } else if (/^(Tab|Enter| )$/.test(e.key) && $('speedOut').contains(document.activeElement)) { e.stopImmediatePropagation(); return; } else if (!(e.ctrlKey || e.metaKey)) e.preventDefault(); e.stopImmediatePropagation(); }, true);
window.BabelSpeed = { test: speedTest, advice: speedAdvice, text: speedText, stop: speedStop, SPEED };
