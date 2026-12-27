// =====================================================================
// First steps: eight things to try, one after the other, in the library itself. One small line under the sign at the top (over an open page: at its foot), a soft mark at the thing
// meant; it goes on by itself when the thing is done. "Skip" and "Later" are always there. A new player is asked once, when the first hint (#hint) has gone; after a "No" never again.
// The same line says what "Show me" of the guide shows. Small hints, once for each kind of thing: they are said with toast(), as a hint, like those of the lobby and of time.
// Nothing runs while no line is up; a small watch once a second looks for something new nearby as long as there are hints not said yet. Words: guide-data.js.
// =====================================================================
const LINE = { on: null, t: 0, timer: 0, key: '' }, GSTEP = { i: -1, was: null, done: 0 };
const nearOn = () => { const h = LS.get('hints', null); return !!h && h.on !== false; };
function nearSet(on) { const h = LS.get('hints', null) || { said: [] }; h.on = !!on; LS.set('hints', h); NEARBY.said = h; nearWatch(); }
function lineMake() {
  if ($('gdLine')) return; const d = document.createElement('div'); d.id = 'gdLine'; d.className = 'enamel hidden'; d.setAttribute('role', 'status'); d.innerHTML = '<svg class="ok i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><p></p>'; document.body.appendChild(d);
  for (const id of ['gdRing', 'gdGhost']) { const e = document.createElement('div'); e.id = id; e.className = 'hidden'; e.setAttribute('aria-hidden', 'true'); if (id === 'gdGhost') e.innerHTML = '<i></i><i></i>'; document.body.appendChild(e); }
}
// o: { text, acts: [[word, fn, main]], ring: 'thing' (what one looks at) | a selector | [selectors] | null, ghost, ms }
function lineShow(o) {
  lineMake(); const L = $('gdLine'), p = L.querySelector('p'); LINE.on = o; L.querySelectorAll('button').forEach(b => b.remove()); p.innerHTML = (o.nr ? '<i>' + o.nr + '</i>' : '') + esc(o.text); L.classList.toggle('done', !!o.done);
  for (const [w, fn, main] of o.acts || []) { const b = document.createElement('button'); b.type = 'button'; b.textContent = w; if (w === '\u2715') b.setAttribute('aria-label', 'Close'); if (main) b.className = 'main'; b.onclick = fn; L.appendChild(b); }
  L.classList.remove('hidden'); document.body.classList.add('gdline'); clearTimeout(LINE.t); if (o.ms) LINE.t = setTimeout(() => { if (LINE.on === o) { lineOff(); if (o.gone) o.gone(); } }, o.ms); if (!LINE.timer) LINE.timer = setInterval(lineTick, 120); lineTick(); NOTES.fixedT = -1e9;
}
function lineOff() { LINE.on = null; clearTimeout(LINE.t); clearInterval(LINE.timer); LINE.timer = 0; for (const id of ['gdLine', 'gdRing', 'gdGhost']) if ($(id)) $(id).classList.add('hidden'); document.body.classList.remove('gdline'); NOTES.fixedT = -1e9; }
// where the line stands, and the mark: eight times a second, only while there is a line
function lineTick() {
  const o = LINE.on; if (!o) return; if (o.tick) { o.tick(); if (LINE.on !== o) return; } const L = $('gdLine'), R = $('gdRing'), Q = $('gdGhost'), top = navStack.length ? $(navStack[navStack.length - 1]) : null, W = innerWidth, H = innerHeight, box = r => [r.left, r.top, r.right, r.bottom];
  const sel = o.ring == null ? [] : [].concat(o.ring); let to = null, round = false; if (sel[0] === 'thing') to = !top && NOTES.thing && noteOver(NOTES.thing, [0, 0, W, H]) > 0 ? NOTES.thing : null; else { let e = null; for (const s of sel) if ((e = gdSeen(s)) && (!top || top.contains(e) || e.closest('.sheet:not(.hidden)'))) break; else e = null; if (e) { to = box(e.getBoundingClientRect()); round = !!e.closest('#ctrl') || e.id === 'sayB'; if (to[3] < 0 || to[1] > H) to = null; } }
  R.classList.toggle('hidden', !to); if (to) { const g = round ? 6 : 4, x = Math.max(1, to[0] - g), y = Math.max(1, to[1] - g), w = Math.min(W - 1, to[2] + g) - x, h = Math.min(H - 1, to[3] + g) - y; R.classList.toggle('round', round); Object.assign(R.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' }); }
  const ghost = !top && o.ghost && !hasKeys() ? o.ghost : ''; Q.className = ghost || 'hidden';
  const r = L.getBoundingClientRect(), st0 = parseFloat(getComputedStyle($('hud')).paddingTop) || 8, half = top && top.classList.contains('half'), over = (y, b) => b && y < b[3] + 4 && y + r.height > b[1] - 4; let y;
  if (!top || half) { const hud = gdSeen('#where'), back = [...document.querySelectorAll('#backBox button:not(.hidden),#mpTags .x')].map(b => box(b.getBoundingClientRect())).filter(b => b[2] > b[0]); y = (hud ? Math.max(hud.getBoundingClientRect().bottom, $('hudbtns').getBoundingClientRect().bottom) + 6 : FP.on ? 8 : st0); for (const b of back) if (over(y, b) && b[2] > r.left && b[0] < r.right) y = b[3] + 6; }
  else { const bar = top.id === 'reader' ? $('rBar').getBoundingClientRect() : null, head = top.querySelector('.sh-head').getBoundingClientRect(); y = (bar && bar.height ? bar.top : Math.min(H, top.getBoundingClientRect().bottom)) - r.height - 8; if (over(y, to)) y = head.bottom + 7; if (over(y, to)) y = to[1] > H / 2 ? to[1] - r.height - 10 : to[3] + 10; }
  L.style.top = Math.round(y) + 'px';
}
// ---------- First steps ----------
const stepSave = v => LS.set('steps', v), stepNew = () => { const s = LS.get('steps', null); return s && (s.st === 'new' || s.st === 'later'); };
function stepsStart(i) { lineOff(); const S = GUIDE.steps; if (FP.on || LOB.on && i < 7) { gdLibrary().then(ok => { if (ok) stepGo(i); }); return; } closeAll(); stepGo(i); }
function stepGo(i) {
  const S = GUIDE.steps, L = S.list; GSTEP.i = i; GSTEP.was = null; GSTEP.done = 0; if (i >= L.length) { stepSave({ st: 'done' }); GSTEP.i = -1; lineShow({ text: S.end, acts: [[GUIDE.words.title, () => gdOpen(), 1], ['\u2715', lineOff]], ms: 9000 }); return; }
  stepSave({ st: 'later', i }); const s = L[i], say = IMM.on && s.im || (hasKeys() ? s.k : s.p); let shut = false;
  const o = { nr: i + 1 + '/' + L.length, text: say, ring: IMM.on ? null : s.see, ghost: s.mark, acts: [[S.skip, () => stepGo(i + 1)], [S.later, () => { GSTEP.i = -1; lineOff(); }]], tick() {
    if (GSTEP.done) { if (performance.now() - GSTEP.done > 900) stepGo(i + 1); return; } const cover = !!(s.closed && navStack.length); if (cover !== shut) { shut = cover; $('gdLine').querySelector('p').innerHTML = '<i>' + o.nr + '</i>' + esc(cover ? S.close : say); o.ring = cover ? '.sheet:not(.hidden) [data-close]' : IMM.on ? null : s.see; }
    if (stepDone(s.id)) { GSTEP.done = performance.now(); $('gdLine').classList.add('done'); o.ring = null; o.ghost = ''; } } }; lineShow(o);
}
function stepDone(id) { // has he done it? Compared with how things were when the line came up
  const e = lobEyes(), b = st.book, page = b ? (RV.on ? 'f' + Math.round($('flow').scrollTop / 160) : 'p' + (SP.on ? SP.p : b.page)) : null, now = { yaw: e.yaw, pitch: e.pitch, x: e.x, z: e.z, y: LOB.on ? e.y : st.y, found: lastFind, led: LEDG.found, page, book: b }, w = GSTEP.was || (GSTEP.was = Object.assign({ turn: 0, far: 0 }, now, { n: CARRY.list.length })), d = Math.hypot(now.x - w.x, now.z - w.z);
  w.turn += Math.abs(Math.atan2(Math.sin(now.yaw - w.yaw), Math.cos(now.yaw - w.yaw))) + Math.abs(now.pitch - w.pitch); if (d < 1.5) w.far += d; const air = !LOB.on ? !pl.ground && pl.vy > 0.3 : now.y - w.y > 0.02; Object.assign(w, { yaw: now.yaw, pitch: now.pitch, x: now.x, z: now.z, y: now.y });
  if (id === 'page') { if (page == null) { w.page = null; w.book = null; return false; } if (w.book !== b) { w.book = b; w.page = page; return false; } return page !== w.page; }
  return id === 'look' ? w.turn > 0.9 : id === 'walk' ? w.far > 2 : id === 'zoom' ? LENS.z >= 1.7 : id === 'take' ? CARRY.list.length > w.n || !!b || BK.want > 0 : id === 'find' ? now.found !== w.found || now.led !== w.led : id === 'jump' ? air : id === 'lobby' ? LOB.on : false;
}
function stepOffer() { // asked once, quietly; if nobody answers it goes away and does not come again
  const S = GUIDE.steps, s = LS.get('steps', null), later = s && s.st === 'later' && s.i > 0, no = () => { stepSave({ st: 'no' }); lineOff(); }; stepSave({ st: 'asked' });
  lineShow({ text: later ? S.again : S.offer, acts: [[S.yes, () => stepsStart(later ? s.i : 0), 1], [S.later, () => { stepSave({ st: 'later', i: later ? s.i : 0 }); lineOff(); }], [S.no, no]], ms: 25000 });
}
// ---------- small hints: the first time one points at such a thing. At most one a minute, never over anything, off with the switch in the guide ----------
const NEARBY = { said: null, timer: 0, at: 0, calm: 0 }, nearKind = () => { if (LOB.on) { const r = lobHit(); return r && r.d < 4.5 ? 'lobby:' + r.p.what : ''; } return aim ? aim.books && !aim.empty ? 'shelf' : aim.o ? aim.o.inter : '' : ''; };
function nearWatch() { const left = NEARBY.said && NEARBY.said.on !== false && Object.keys(GUIDE.near).some(k => !NEARBY.said.said.includes(k)); if (!left && !stepNew()) { clearInterval(NEARBY.timer); NEARBY.timer = 0; } else if (!NEARBY.timer) NEARBY.timer = setInterval(nearTick, 1000); }
function nearTick() {
  const now = performance.now(); if (document.hidden || FP.on || !scene3 || sheetOpen() || LINE.on || pl.falling || ed.on || HV.on || document.body.matches('.photo,.said') || $('slowBox') || $('speedShade')) { NEARBY.calm = now; return; }
  if (stepNew()) { if (LOB.on || !START.done || !hintGone && !IMM.on || now - NEARBY.calm < 5000) return; stepOffer(); NEARBY.at = now; return; }
  if (now - NEARBY.at < 60000 || now - NEARBY.calm < 1500) return; const k = nearKind(), h = NEARBY.said; if (!k || !GUIDE.near[k] || !h || h.on === false || h.said.includes(k)) return;
  h.said.push(k); LS.set('hints', h); NEARBY.at = now; toast(GUIDE.near[k][hasKeys() ? 'k' : 'p'], 5000, true); nearWatch();
}
{ // whom to ask: somebody who has never been here. A browser that a program drives is nobody new (as in visits.js); a test asks with window.__steps
  const robot = navigator.webdriver && !window.__steps; if (!LS.get('steps', null) && !robot) { const fresh = !LS.get('state', null); stepSave({ st: fresh ? 'new' : 'old' }); LS.set('hints', { on: fresh, said: [] }); } NEARBY.said = LS.get('hints', null); if (!robot) setTimeout(nearWatch, 3000);
}
Object.assign(BabelGuide, { LINE, GSTEP, NEARBY, line: lineShow, off: lineOff, stepGo, stepDone, offer: stepOffer, near: nearTick, near1: nearKind });
/*@dev*/
{
  const body = document.querySelector('#dev .sh-body'), c = document.createElement('div'); c.className = 'card'; c.innerHTML = '<b>Guide</b><div class="row"><button type="button" data-g="open">Open it</button><button type="button" data-g="steps">First steps</button><button type="button" data-g="offer">Ask a new player</button><button type="button" data-g="fresh">Forget the hints</button><button type="button" data-g="fit">Do all texts fit?</button></div><p class="small" id="dGuide"></p>'; if (body) body.appendChild(c);
  c.onclick = e => { const g = e.target.dataset.g; if (!g) return; if (g === 'open') gdOpen(); if (g === 'steps') stepsStart(0); if (g === 'offer') { closeAll(); stepSave({ st: 'new' }); stepOffer(); } if (g === 'fresh') { stepSave({ st: 'new' }); LS.set('hints', { on: true, said: [] }); NEARBY.said = LS.get('hints', null); NEARBY.at = -1e9; nearWatch(); $('dGuide').textContent = 'As for a new player.'; } if (g === 'fit') { const bad = BabelGuide.fit(); $('dGuide').textContent = bad.length ? 'Too long: ' + bad.join(', ') : 'All fit at this size.'; } };
  // every page of the guide, drawn once at this size: what does not fit
  BabelGuide.fit = () => { const bad = [], out = (e, what) => { if (e && (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1)) bad.push(what); }, B = () => $('guide').getBoundingClientRect(), inside = (sel, what) => { const b = B(); for (const e of $('guide').querySelectorAll(sel)) { const r = e.getBoundingClientRect(); if (r.width && (r.bottom > Math.min(b.bottom, innerHeight) + 1 || r.right > innerWidth + 1 || r.width < 40 || r.height < (gdWide() ? 30 : 40))) bad.push(what + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); } }; gdOpen(); if (!gdWide()) { gdTo('home'); out($('gdHome'), 'home'); $('gdHome').querySelectorAll('.gdT').forEach(b => out(b, 'tile ' + b.dataset.ch)); inside('.gdT,#gdSteps,#gdFind', 'home'); }
    for (const C of GUIDE.chapters) { gdTo('list', C.id); out($('gdList'), 'list ' + C.id); $('gdList').querySelectorAll('.gdR').forEach(b => out(b, 'row ' + b.dataset.it)); inside('.gdR', 'list ' + C.id); for (const e of gdList(C)) for (const k of [false, true]) { GD.keys = k; gdTo('card', C.id, e.id); out($('gdCard').querySelector('.x'), 'text ' + C.id + '/' + e.id); out($('gdCard').querySelector('.gdC'), 'card ' + C.id + '/' + e.id); inside('.gdA button', 'card ' + C.id + '/' + e.id); } } GD.keys = null; gdTo('home'); return [...new Set(bad)]; };
}
/*@/dev*/
