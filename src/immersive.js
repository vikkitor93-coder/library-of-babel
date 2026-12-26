// =====================================================================
// Immersive mode (Menu, Settings; saved on this device, off at first). Nothing on the screen while you walk. What the buttons did is in
// the ledger you carry (ledger.js): map, doors, bookmarks, the finder, what you carry, letters, drawings. The time is on a watch.
// Phone: left thumb walks, right thumb looks, a tap uses what is under it; a swipe up from the bottom edge (or a tap on the ledger when
// you look down) takes the ledger out, a swipe down puts it away. PC: mouse look as before, Tab for the ledger. Esc, or the phone's
// back button, opens the ordinary menu, as always.
// =====================================================================
const IMM = { on: false, force: null, touchDev: true, ptrs: new Map(), tap: null, unlock: false, guarded: false, hintAt: 0, hintN: 0, longT: 0 };
const immTouch = () => IMM.touchDev;
function immWanted() { return IMM.force != null ? IMM.force : !!LS.get('imm', false); }
function immApply() {
  IMM.touchDev = !(window.matchMedia && matchMedia('(hover:hover) and (pointer:fine)').matches);
  const on = immWanted(); if (on === IMM.on) return; IMM.on = on; document.body.classList.toggle('imm', on);
  const s = $('sImm'); if (s) s.checked = immWanted();
  if (!on) { if (typeof ledClose === 'function') ledClose(true); bookDown(true); watchHide(true); peekOff(); $('immHint').classList.remove('on'); }
  else { IMM.guarded = false; IMM.hintAt = 0; }
}
function immSet(on) { LS.set('imm', !!on); immApply(); if (on) toast(IMM.touchDev ? 'Immersive mode. Swipe up from the bottom edge for your ledger; Back opens the menu.' : 'Immersive mode. Tab opens your ledger, Esc the menu.', 5000); }
// ---------- the screen ----------
(function immSetup() {
  const css = document.createElement('style');
  css.textContent = 'body.imm #hud,body.imm #ctrl,body.imm #cross,body.imm #aim,body.imm #hint,body.imm #heldBox,body.imm #stairs,body.imm #backBox,body.imm #fallBox,body.imm #joy,body.imm #sleeves{display:none!important}' +
    '#immHint{position:fixed;left:50%;bottom:calc(var(--sb,0px) + 26px);transform:translateX(-50%);width:max-content;max-width:min(88vw,520px);text-align:center;font:400 15px/1.5 var(--cond,sans-serif);letter-spacing:.03em;color:#fff;opacity:0;transition:opacity 1.6s;text-shadow:0 0 7px rgba(0,0,0,.6),0 1px 2px rgba(0,0,0,.7);pointer-events:none;z-index:6}' +
    '#immHint.on{opacity:.6}.ldInk{position:fixed;left:0;top:0;transform-origin:0 0;mix-blend-mode:multiply;pointer-events:none;z-index:3;display:none;backface-visibility:hidden}' +
    '#ledTouch{position:fixed;inset:0;z-index:4;display:none;touch-action:none;-webkit-user-select:none;user-select:none}#ledTouch.on{display:block}' +
    '#ldInput{position:fixed;z-index:5;display:none;background:transparent;border:0;outline:0;color:transparent;caret-color:transparent;font-size:16px;padding:0;margin:0;min-height:0}';
  document.head.appendChild(css);
  const h = document.createElement('div'); h.id = 'immHint'; h.setAttribute('role', 'note'); document.body.appendChild(h);
  // the switch, in the menu's Settings
  const row = $('sGlow') && $('sGlow').closest('.row');
  if (row) { const l = document.createElement('label'); l.className = 'chk'; l.innerHTML = '<input type="checkbox" id="sImm"> Immersive mode: nothing on the screen, a ledger in your hands'; row.prepend(l); $('sImm').onchange = () => immSet($('sImm').checked); }
  $('bMenu').addEventListener('click', () => { const s = $('sImm'); if (s) s.checked = immWanted(); });
  /*@dev*/
  const body = document.querySelector('#dev .sh-body');
  if (body) { const c = document.createElement('div'); c.className = 'card'; c.innerHTML = '<b>Immersive mode</b><div class="row"><button type="button" data-imm="1">Force on</button><button type="button" data-imm="0">Force off</button><button type="button" data-imm="">As set</button><button type="button" id="dLedger">Open the ledger</button><button type="button" id="dWatch">Show the watch</button></div><p class="small" id="dImmInfo"></p>'; body.appendChild(c);
    c.querySelectorAll('[data-imm]').forEach(b => b.onclick = () => { IMM.force = b.dataset.imm === '' ? null : b.dataset.imm === '1'; immApply(); $('dImmInfo').textContent = 'Now ' + (IMM.on ? 'on' : 'off') + (IMM.force != null ? ' (forced)' : ' (as set)'); });
    $('dLedger').onclick = () => { closeAll(); IMM.force = true; immApply(); setTimeout(() => ledOpen(), 60); }; $('dWatch').onclick = () => { closeAll(); IMM.force = true; immApply(); watchShow(6); }; }
  if (/[?&]imm=1/.test(location.search)) IMM.force = true;
  /*@/dev*/
  immApply();
})();
function immHint() { // the first few times: a faint line about the gestures
  const h = $('immHint'); if (IMM.hintAt || FP.on || !scene3) return; IMM.hintAt = performance.now(); const n = LS.get('immHint', 0); if (n >= 3) return; LS.set('immHint', n + 1);
  h.textContent = IMM.touchDev ? 'Left thumb walks, right thumb looks, a tap uses. Swipe up from the bottom for your ledger.' : 'Click to look. WASD walks, E uses. Tab opens your ledger, Esc the menu.';
  h.classList.add('on'); setTimeout(immHintGone, 9000);
}
function immHintGone() { const h = $('immHint'); if (h) h.classList.remove('on'); }
// no walking and no looking while the ledger is open (and the joystick lets go)
function immInputOff() { input.joyId = null; input.lookId = null; input.pinchId = null; input.mx = input.my = 0; input.keys.clear(); pl.sprint = false; const j = $('joy'); if (j) j.classList.add('hidden'); }
function immLookAgain() { // PC: back to looking with the mouse after the ledger, without a word
  if (IMM.touchDev || input.mouseLook || sheetOpen()) return; input.mouseLook = true; try { const p = gl.requestPointerLock && gl.requestPointerLock(); if (p && p.catch) p.catch(() => { input.mouseLook = false; }); } catch (e) { input.mouseLook = false; }
}
// ---------- touches: tap uses, a swipe up from the bottom edge takes the ledger out, holding still raises the watch ----------
gl.addEventListener('pointerdown', e => {
  if (!IMM.on || ed.on || e.pointerType === 'mouse') return; IMM.ptrs.set(e.pointerId, 1);
  if (IMM.ptrs.size > 1) { IMM.tap = null; clearTimeout(IMM.longT); return; }
  const t = IMM.tap = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: performance.now(), moved: 0, edge: e.clientY > LK.vh() - Math.max(44, LK.vh() * 0.1) };
  clearTimeout(IMM.longT); IMM.longT = setTimeout(() => { if (IMM.tap === t && t.moved < 10 && !t.edge) { t.long = true; watchShow(5); } }, 650);
}, true);
gl.addEventListener('pointermove', e => {
  const t = IMM.tap; if (!t || e.pointerId !== t.id) return; const dy = t.y0 - e.clientY; t.moved = Math.max(t.moved, Math.hypot(e.clientX - t.x0, e.clientY - t.y0));
  if (t.edge && dy > 56 && Math.abs(e.clientX - t.x0) < dy * 0.8 && performance.now() - t.t0 < 1200) { IMM.tap = null; clearTimeout(IMM.longT); ledOpen(); }   // also while falling: its doors page then has Wake in a bed
}, true);
const immUp = e => {
  IMM.ptrs.delete(e.pointerId); const t = IMM.tap; if (!t || e.pointerId !== t.id) return; IMM.tap = null; clearTimeout(IMM.longT);
  if (e.type === 'pointerup' && !t.long && t.moved < 12 && performance.now() - t.t0 < 420) immTap(e.clientX, e.clientY);
};
gl.addEventListener('pointerup', immUp, true); gl.addEventListener('pointercancel', immUp, true);
function immTap(x, y) {
  if (ledHitClosed(x, y)) { ledOpen(); return; }
  if (watchTap(x, y)) return;
  if (pl.falling) { if (canGrab()) grabRail(); return; }
  if (pose) { endPose(); return; }
  settleAnchor(); const r = centerHit({ x: x / LK.vw() * 2 - 1, y: 1 - y / LK.vh() * 2 }); immUse(r);
}
function immUse(r) { // what Use does, for the thing under the finger: a book on a shelf comes into your hands; anything else as the Use button does
  if (r && bookTake(r)) return;
  const A = actionsFor(r); recEvent('use', r ? (r.o ? r.o.id : r.person ? 'person' : 'item') : null); if (!A.length) return;
  if (A.length === 1) { A[0][1](); return; }
  const mine = A.findIndex(a => a[2]), row = (a, i) => `<button type="button" data-act="${i}" aria-label="${esc(a[0])}">${esc(shortAct(a[0], true))}<kbd>${i + 1}</kbd></button>`;
  $('actList').innerHTML = A.map((a, i) => (i === mine ? `<p class="act-h">In your hand: ${esc(heldName(held))}</p>` : '') + row(a, i)).join('');
  $('actList').querySelectorAll('[data-act]').forEach(b => b.onclick = () => { closeAll(); runAct(A[+b.dataset.act]); });
  pendingActs = A; shareOffer(r); openSheet('actSheet'); $('actList').scrollTop = 0;
}
// ---------- keys: Tab for the ledger, Esc for the menu ----------
window.addEventListener('keydown', e => {
  if (!IMM.on || ed.on) return; const k = e.key, typing = e.target && e.target.matches && e.target.matches('input,textarea,select');
  if (typing) return;
  if (k === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); immEsc(); return; }
  if (FP.on) return;
  if (k === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); if (BK.want) bookDown(); else if (!sheetOpen()) ledToggle(); return; }
  if (BK.want) { if (bookKey(e)) { e.preventDefault(); } e.stopImmediatePropagation(); return; }
  if (LEDG.want) { if (ledKey(e)) e.preventDefault(); e.stopImmediatePropagation(); return; }   // nothing else while it is open: no walking
  if ((k === 'h' || k === 'H') && !e.repeat && !sheetOpen()) { watchShow(5); e.stopImmediatePropagation(); return; }
  if ((k === 'e' || k === 'E') && !e.repeat && !sheetOpen() && !pose && !canGrab()) { settleAnchor(); const r = centerHit(); if (r && bookTake(r)) { e.stopImmediatePropagation(); } }
}, true);
function immEsc() {
  if (input.mouseLook) stopMouseLook(); if (LEDG.want) ledClose(); if (BK.want) bookDown(true); watchHide();
  if (navStack.length) { goBack(); return; } if (!FP.on) $('bMenu').click();
}
// Esc while the mouse looks about: the browser takes the key and lets the mouse go. Then the menu, as for Esc
document.addEventListener('pointerlockchange', () => { if (!IMM.on || document.pointerLockElement) return; if (IMM.unlock) { IMM.unlock = false; return; } if (!sheetOpen() && !FP.on && !LEDG.want && !BK.want) $('bMenu').click(); });
// the phone's back button: with nothing open it opens the menu; one step back is kept in the history so that it never leaves the page
function immGuard() { if (!IMM.on || navStack.length || FP.on) return; try { history.pushState({ babel: 1, imm: 1 }, ''); IMM.guarded = true; } catch (e) { } }
window.addEventListener('popstate', e => {
  if (!IMM.on || FP.on) return;
  if (navStack.length) { setTimeout(() => { if (!navStack.length) immGuard(); }, 0); return; }   // play.js goes back one panel
  e.stopImmediatePropagation(); if (LEDG.want) ledClose(); if (BK.want) bookDown(true); $('bMenu').click();
}, true);
// ---------- every frame (play.js) ----------
function immFrame(dt, now) {
  if (!IMM.on) { if (LEDG.rig && (LEDG.rig.root.visible || LEDG.open)) ledFrame(dt); return; }
  if (!FP.on && scene3) { if (!IMM.guarded) immGuard(); immHint(); }
  ledFrame(dt); bookFrame(dt); watchFrame(dt); peekFrame(dt, now);
  // the glow of found and bookmarked books shines through everything: not through the pages in your hands
  const cover = LEDG.open > 0 || BK.open > 0; if (glow.mesh && (cover || IMM.hidGlow)) { glow.mesh.visible = glow.pts.visible = !cover; IMM.hidGlow = cover; }
}

window.BabelImm = IMM;
