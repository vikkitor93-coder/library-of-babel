// ---------- how fast does it go, and the button "Change back" ----------
// The picture is watched while he plays (goodTick, after every picture of the game loop). A stop right after a change is the change itself: only what comes after a settling time counts, and only
// pictures that were really drawn anew, in the library, with nothing lying over it.
// The settings that ran well are kept on the device as whole sets (goodSets): picture quality, Auto's step, far view, full sharpness, and how fast they were. When the picture then gets very slow, a box
// says so, with one tap back to the last lighter set that ran well (goodBack), or to Auto if there is none. Nothing that he chose himself is changed without that tap; what Auto chose, Auto takes back by itself.
// While the box is up the game rests as long as each picture took (goodRests), so that a tap gets through at one picture a second as well.
// tryNow: set while a quality of his is new, or when hardly anything moved with it. If it is still there at the next start, the page never came back or he had to close it: then he is asked (goodAsk).
const GOOD = { sets: [], best: 0, kept: [], told: new Set(), drawn: 0, t: 0, from: 0, n: 0, key: '', prev: false, ring: [], sum: 0, look: 0, mark: 0, heavy: 0, slow: false, box: 0, r: { at: 0, end: 0, cost: 0, sync: null }, SETTLE: 1500, FPS: 25 };
{
  const g = LS.get('goodSets', null), k = LS.get('kept', null); if (g && Array.isArray(g.list)) { GOOD.sets = g.list.filter(s => s && (s.q === 'Auto' ? LKA[s.i] : LKQ[s.q]) && s.fps > 0).slice(-4); GOOD.best = +g.best || 0; } if (Array.isArray(k)) GOOD.kept = k.slice(-12);
}
const goodSay = f => f < 0.75 ? 'less than 1 picture a second' : Math.round(f) <= 1 ? '1 picture a second' : Math.round(f) + ' pictures a second';
const goodNow = () => ({ q: LK.quality, i: LK.quality === 'Auto' ? LK.auto.i : -1, far: farPick(), lv: FAR.level || 0, full: !!LK.full });
const goodName = s => s.q + (s.full && LK.vw() * LK.vh() > LK.AREA ? ', full sharpness' : '') + ', ' + (s.lv ? 'full' : 'simple') + ' far view';
const goodKind = s => [s.q, s.lv ? 1 : 0, s.full ? 1 : 0].join('|');      // one choice, whatever step Auto is at
function goodWeight(s) { // roughly how much the chip has to do for one picture
  const q = s.q === 'Auto' ? LKA[s.i] : LKQ[s.q], was = LK.full; if (!q) return 1e9; LK.full = s.full; const p = LK.prFor(q.pr); LK.full = was; return p * p * (1 + 0.3 * q.uq + (s.lv ? 3 : 0.3) * (q.ns || 1));
}
function goodKeep() { LS.set('goodSets', { best: Math.round(GOOD.best), list: GOOD.sets }); }
function goodPut(s, fps) { // these settings run well
  const k = goodKind(s), o = GOOD.sets.find(g => goodKind(g) === k), last = GOOD.sets[GOOD.sets.length - 1], best = Math.min(120, Math.max(GOOD.best, fps)); fps = Math.round(fps); if (o === last && o && o.i === s.i && Math.abs(o.fps - fps) < 0.2 * o.fps && best < GOOD.best * 1.2) return;
  GOOD.best = best; GOOD.sets = GOOD.sets.filter(g => g !== o).concat([Object.assign({}, s, { fps, at: Date.now() })]).slice(-4); goodKeep();
}
// something of his choice is new (marked until eight pictures have gone by), or hardly moves (fps)
function goodTrying(k, name, fps) { if (name === 'Auto' || name === 'Safe' || document.hidden) return; LS.set('tryNow', { k, name, fps, at: Date.now(), v: START.farVer }); GOOD.mark = fps == null ? 8 : 0; }
function goodTried() { GOOD.mark = 0; if (LS.get('tryNow', null)) LS.set('tryNow', null); }
window.addEventListener('pagehide', () => { if (GOOD.mark) goodTried(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && GOOD.mark) goodTried(); });
// he has tapped a setting himself: a new choice, so advice may come again, and what stood against it is forgotten
function goodTouched(what) { const k = goodKind(goodNow()); GOOD.told.clear(); if (GOOD.kept.length) { GOOD.kept = []; LS.set('kept', null); } goodTried(); SAFE.told = false; SAFE.hard = 0; SAFE.at = []; SAFE.fresh = 0; START.farLosses = 0; if (START.ask && START.ask.k === what) START.ask = null; if (GOOD.box) goodBox(null); return k; }
function qualityPicked(k) { // from LK.setQuality, when it was he who chose
  viewNote('tapped: quality ' + k); START.before = null;   hold('qual', null); START.as = START.up = null; goodTouched('qual'); if (scene3 && START.done && !LOB.on) goodTrying('qual', k);
}
function goodReset(now) { GOOD.from = now; GOOD.n = 0; GOOD.ring.length = 0; GOOD.sum = 0; GOOD.prev = false; GOOD.heavy = 0; }
// after every picture of the game loop in the library
function goodTick() {
  const G = GOOD, now = performance.now(), dt = now - G.t, S = LK.stats, over = sheetOpen(); G.t = now; if (G.mark && !over && !document.hidden && --G.mark === 0) goodTried(); if (START.ask && !G.box && START.done && START.left <= 0 && !over && !document.hidden) goodAsk();
  if (G.slow || over || document.hidden || !START.done || LATER.list.length || START.left > 0 || START.up || START.prep || START.hold3D || ed.on || FF.on || FF.k > 0 || pl.dead || SPEED.run || SAFE.on || window.__noRender || window.__forcePR || window.__farMax) { goodReset(now); return; }
  const key = [LK.quality, LK.auto.i, FAR.level, LK.full, POST.w, POST.h].join(); if (key !== G.key) { G.key = key; viewNote('Auto', true); goodReset(now); return; }
  // dt is the time of the picture before: this function runs first in a frame. 'keep' is a whole picture as well, the first one after a stop
  if (!S || S.kind !== 'full' && S.kind !== 'keep') { G.prev = false; return; } G.drawn++; if (FAR.level && farAcross()) START.farN = (START.farN || 0) + 1;
  const run = G.prev ? 1 : 0; G.prev = true;      // the first after a rest may look quick, because the chip has it still before it: enough to see that something is slow, not that it is good
  if (dt > 8000) { goodReset(now); return; } if (now - G.from < G.SETTLE || ++G.n < 3) return;
  G.ring.push([dt, FAR.level && farAcross() ? 1 : 0, run]); G.sum += dt; while (G.ring.length > 2 && G.sum - G.ring[0][0] >= 2500) G.sum -= G.ring.shift()[0]; if (G.sum < 2000 || now - G.look < 250) return; G.look = now;
  // the middle one of the last two seconds and more: a single stop (another place, the map) is no slow picture. The mean without the longest is what he sees
  const l = G.ring.map(r => r[0]).sort((a, b) => a - b), n = l.length, mid = l[(n - 1) >> 1], mean = n > 3 ? (G.sum - l[n - 1]) / (n - 1) : G.sum / n, fps = 1000 / mid, across = G.ring.reduce((a, r) => a + r[1], 0) / n, runs = G.ring.reduce((a, r) => a + r[2], 0) / n, now1 = goodNow(); if (across > 0.6) START.farSeen = mean;
  // Auto: smooth comes first. Under thirty pictures a second at its lightest step, looking across the real far view for four seconds: back to the simple one
  if (mean > 33 && across > 0.6 && now1.far === 'auto' && !(now1.q === 'Auto' && now1.i > 0)) { if (!G.heavy) G.heavy = now; } else G.heavy = 0;
  const back = goodOther(now1, fps), own = now1.q !== 'Auto' || now1.far === 'full' && now1.lv > 0, lim = Math.min(G.FPS, back ? back.fps / 2 : own ? G.FPS : 10);
  if (fps < 10 || fps < lim) { goodSlow(now1, fps, back, own); if (!G.slow && G.heavy && now - G.heavy > 4000) { G.heavy = 0; farBack(mean); } return; } if (G.heavy && now - G.heavy > 4000) { G.heavy = 0; farBack(mean); return; }
  if (LS.get('tryNow', null) && !G.mark) goodTried();
  if (G.sum >= 2400 && runs > 0.8 && (1000 / mean >= G.FPS || fps >= 10 && G.best && 1000 / mean >= 0.8 * G.best) && (!FAR.level || across > 0.6)) goodPut(now1, 1000 / mean);
}
// the last set that ran well, is lighter than this one and was a good deal faster
const goodOther = (s, fps) => { const w = goodWeight(s); for (let i = GOOD.sets.length - 1; i >= 0; i--) { const g = GOOD.sets[i]; if (goodWeight(g) < 0.95 * w && g.fps > 1.5 * fps) return g; } return null; };
function goodSlow(s, fps, back, own) {
  const w = goodWeight(s), k = goodKind(s), n = GOOD.sets.length; GOOD.sets = GOOD.sets.filter(g => goodKind(g) !== k || goodWeight(g) < 0.99 * w); if (GOOD.sets.length !== n) goodKeep();
  const A = LK.auto; if (s.q === 'Auto' && s.i > 0 && fps < 7) { const g = GOOD.sets.filter(x => x.q === 'Auto' && x.i < s.i && !x.lv === !s.lv).pop(); A.i = g ? g.i : 0; A.cap = A.i; A.capT = 120; Object.assign(A, { n: 0, sum: 0, good: 0, up: false, wait: 1.5 }); lkApplyQ(LKA[A.i]); return; }      // far too slow for Auto's own steps to see it (they leave out pictures of more than a second)
  if (GOOD.kept.includes(k) || GOOD.told.has(k) || document.body.classList.contains('photo')) return; if (!back && !own) { if (s.lv && s.far === 'auto') farBack(1000 / fps); return; }
  if (fps < 3) { if (s.lv) goodTrying('far', 'Full', fps); else if (s.q !== 'Auto') goodTrying('qual', s.q, fps); }
  GOOD.told.add(k); GOOD.slow = true; GOOD.r.cost = 1000 / fps; GOOD.r.end = performance.now(); clearTimeout(GOOD.idle);
  GOOD.idle = setTimeout(() => { if (!GOOD.slow) return; goodBox(null); if (s.lv && s.far === 'auto' && farPick() === 'auto' && FAR.level) farBack(1000 / fps); }, own ? 20000 : 8000);      // no answer: what Auto chose, Auto takes back
  viewNote('slow: ' + goodSay(fps)); goodBox('Slow: ' + goodSay(fps) + '.', [[back ? 'Change back' : 'Change to Auto', () => goodBack(back, s, fps), true], ['Keep', () => { GOOD.kept.push(k); LS.set('kept', GOOD.kept.slice(-12)); goodTried(); if (s.lv && farPick() === 'auto') LS.set('farPick', 'full'); goodBox('Kept: ' + goodName(s) + '.', null, 1800); }]]);
}
// one tap: the whole good set at once. Without one: Auto, from its lightest step
function goodBack(g, from, fps) {
  viewNote('tapped: change back'); goodTried(); const to = g || { q: 'Auto', i: from.q === 'Auto' && START.before || 0, far: 'auto', lv: 0, full: from.full, fps: 0 }; if (LK.full !== to.full) LK.setFull(to.full);
  if (!to.lv) { const p = to.far === 'simple' ? 'simple' : 'auto'; if (FAR.level && p === 'auto') farNote(1, false, 1000 / fps); LS.set('farPick', p); hold('far', null); farSimple(); START.farWhy = p === 'auto' ? 'slow' : ''; if (p === 'auto') LS.set('farView', null); }
  else if (farPick() !== to.far) { LS.set('farPick', to.far); START.farTop = Math.max(FAR.level, to.far === 'full' ? 2 : to.lv); farFull(); }
  if (to.q === 'Auto') Object.assign(LK.auto, g ? { i: to.i, cap: to.i, capT: 120, fail: true } : { i: to.i, cap: LKA.length - 1, capT: 0, fail: false }); if (to.q === 'Auto' || LK.quality !== to.q) LK.setQuality(to.q); goodTried();
  goodBox(g ? 'Back to ' + goodName(to) + ', ' + goodSay(g.fps) + '.' : 'Now on Auto, simple far view.', null, 4500);
}
// ---------- the box ----------
// Plain HTML over the picture. It answers when the finger comes down, not when it is lifted: at one picture a second that is the difference. Afterwards it stays a moment with the result, so that the rest of the tap ends in it
function goodBox(text, acts, ms) {
  let b = $('slowBox'); clearTimeout(GOOD.box); clearInterval(GOOD.count); GOOD.box = 0; GOOD.slow = GOOD.slow && !!acts; if (GOOD.r.sync && !GOOD.slow) { try { renderer.getContext().deleteSync(GOOD.r.sync); } catch (e) { } GOOD.r.sync = null; } if (text == null) { if (b) { b.remove(); if (window.notesLay) window.notesLay(); } return; }
  if (!b) { b = document.createElement('div'); b.id = 'slowBox'; b.className = 'enamel'; b.setAttribute('role', 'alert'); document.body.appendChild(b); }
  const key = input.mouseLook; b.innerHTML = '<p>' + esc(text) + '</p>' + (acts ? '<div>' + acts.map((a, i) => '<button type="button" data-i="' + i + '"' + (a[2] ? ' class="main"' : '') + '>' + esc(a[0]) + (key ? ' <kbd>' + (i ? 'Esc' : 'Enter') + '</kbd>' : '') + '</button>').join('') + '</div>' : ''); GOOD.box = 1;
  let done = false; const act = i => { if (done || !acts || !acts[i]) return; done = true; GOOD.keys = null; const at = GOOD.box; acts[i][1](); if (GOOD.box === at) goodBox(null); }, on = e => { const q = e.target.closest('button'); e.stopPropagation(); if (q && !(e.button > 0)) { e.preventDefault(); act(+q.dataset.i); } };
  b.onpointerdown = on; b.onclick = on; GOOD.keys = acts && key ? act : null; if (ms) GOOD.box = setTimeout(() => goodBox(null), ms); if (window.notesLay) window.notesLay(); return b;
}
window.addEventListener('keydown', e => { if (!GOOD.keys || sheetOpen() || e.repeat) return; if (e.key === 'Enter') { e.preventDefault(); GOOD.keys(0); } else if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); GOOD.keys(1); } }, true);      // with the mouse caught by the view there is no pointer to press a button with
// the last time it hung, or hardly moved: he decides. Without an answer the safe one is taken after ten seconds
function goodAsk() {
  const a = START.ask; START.ask = null; const far = a.k === 'far', own = farPick() === 'full', name = far ? own ? 'Full' : 'the full far view' : a.name; if (far ? farPick() === 'simple' : !HELD.qual) return;
  const safe = far ? own ? 'Start with the simple view' : 'Go on without it' : 'Start with Auto', later = far ? 'Simple far view for now. ' : 'On Auto for now. '; let left = 10;
  const b = goodBox(a.fps == null ? 'Last time ' + name + ' stopped the game.' : 'Last time the game ran at ' + goodSay(a.fps) + ' with ' + name + '.', [[safe, () => { if (!far) LK.setQuality('Auto'); else if (own) farChoose('simple'); goodBox(far ? 'Simple far view.' : 'Now on Auto.', null, 1800); }, true], ['Try ' + (far && !own ? 'it' : name) + ' again', () => { goodBox(null); if (far) farChoose('full'); else LK.setQuality(name); }]]);
  const q = b.querySelector('button'), s = document.createElement('small'); q.append(' ', s); s.textContent = left; GOOD.count = setInterval(() => { if (sheetOpen() || document.hidden) return; s.textContent = --left; if (left <= 0) goodBox(later + (far ? 'Full' : name) + ' is under Menu, Picture quality.', null, 4500); }, 1000);
}
// ---------- drawing less while the box is up ----------
function goodRests(now) { // true: no picture this time
  const R = GOOD.r; if (!GOOD.slow) return false; const g = renderer && renderer.getContext();
  if (R.sync) { if (!g.isContextLost() && g.getSyncParameter(R.sync, g.SYNC_STATUS) !== g.SIGNALED && now - R.at < 8000) return true; g.deleteSync(R.sync); R.sync = null; R.cost = now - R.at; R.end = now; }
  return now - R.end < Math.min(4000, R.cost);
}
function goodDrawn(now) { /*@dev*/ if (GOOD.fake && goodWeight(goodNow()) > GOOD.fake) { const t = performance.now(); while (performance.now() - t < 900); } /*@/dev*/ if (!GOOD.slow) return; const g = renderer && renderer.getContext(); GOOD.r.at = now; if (g && g.fenceSync && !g.isContextLost()) { GOOD.r.sync = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0); g.flush(); } else GOOD.r.end = now; }
// ---------- back to the view of the first start ----------
// One tap: Auto for everything, and what the device remembers against a setting is forgotten, but not that the full view hung or was dropped by the chip: that would only happen again (Full tries it at once)
function lookFirst() {
  const r = farNo(), bad = r && r.v === START.farVer && (r.why === 'lost' || r.n1 || r.n2); LS.set('quality', 'Auto'); LS.set('farPick', 'auto'); LS.set('fullSharp', false); LS.set('held', null); LS.set('kept', null); LS.set('goodSets', null); LS.set('autoLevel3', 0); if (!bad) LS.set('farNo', null);
  delete HELD.far; delete HELD.qual; Object.assign(GOOD, { sets: [], best: 0, kept: [] }); Object.assign(START, { as: null, ask: null, up: null, before: null, farMs: 0, farSeen: 0, farQuick: window.__farMax || 700, farRetry: false }); goodTouched('far'); viewNote('tapped: first view');
  LK.full = false; farSimple(); const safe = SAFE.on; LK.quality = 'Auto'; Object.assign(LK.auto, { i: safe ? 0 : LK.auto.i, cap: LKA.length - 1, capT: 0, fail: false, n: 0, sum: 0, good: 0, kept: 0, wait: 0.5 }); if (!scene3) return; if (safe) leaveSafe(); else lkApplyQ(LKA[LK.auto.i]);
  START.farTop = farAllowed(); START.farOff = !START.farTop; START.farWhy = START.farTop < 2 ? farReason() : ''; farFull(); toast('As at the first start: Auto for everything. It gets finer by itself within some seconds.', 5000);
}
// ---------- the last changes of the view, with their reason ----------
// Kept on the device, twenty of them; they leave it only in the text that he copies himself (speed test). Steps of Auto are drawn together in one line
const VIEWS = (l => Array.isArray(l) ? l.slice(-20) : [])(LS.get('views', null));
function viewNote(why, steps) {
  try {
    const u = typeof LK === 'object' && LK.quality, now = u && scene3 && renderer ? qualityNow().replace(' pixels', '').replace('far view: ', '').replace(/, far lines.*/, '') : '', t = new Date().toTimeString().slice(0, 8), l = VIEWS[VIEWS.length - 1];
    if (steps && (!l || l[2] === now)) return; if (steps && l[1] === 'Auto') { l[0] = t; l[2] = now; } else VIEWS.push([t, String(why).slice(0, 140), now]); while (VIEWS.length > 20) VIEWS.shift(); LS.set('views', VIEWS);
  } catch (e) { }
}
const viewText = () => 'Last changes of the view, newest first:\n' + VIEWS.slice().reverse().map(v => v[0] + '  ' + v[1] + (v[2] ? '  [' + v[2] + ']' : '')).join('\n');
// ---------- what the menu says about the picture quality ----------
function qualSays() {
  const c = qualChosen(), u = LK.quality, H = HELD.qual, now = LK.now().replace(/, far view: [a-z ]+/, ''), again = ' Tap ' + (c === 'Auto' ? 'a quality' : c) + (H ? ' to try it again.' : ' to use it now.'); if (!now) return START.as && c !== START.as ? 'Chosen: ' + c + '. ' + START.as + ' is used for now.' : '';
  if (START.hold3D) return 'Preparing the picture\u2026 ' + now + '.'; if (START.up) return c + ' follows after the first pictures. Now: ' + now + '.';
  if (SAFE.on && u !== 'Safe') return 'Chosen: ' + c + '. This device could not run the full look, so the simple one is drawn. Tap a quality to try it again.';
  if (u !== c) return 'Chosen: ' + c + '. ' + (H && H.why === 'starts' ? 'The last two starts did not finish, so Safe is used.' : H && H.why === 'lost' ? 'The graphics chip dropped the picture with it, so Auto is used.' : H && H.why === 'slow' ? 'It ran at ' + goodSay(H.fps) + ' the last time, so Auto is used.' : H ? 'The last time, the game stopped with it, so Auto is used.' : 'The last start did not finish, so this one uses Auto.') + again + ' Now: ' + now + '.';
  return now;
}
window.BabelGood = GOOD;
/*@dev*/
(function goodTools() { // dev: the slow device played on a quick one, to try the box and the question by hand
  if (typeof document === 'undefined') return; const ref = document.getElementById('dNpcFreeze'); if (!ref) return; const row = document.createElement('div'); row.className = 'row';
  row.innerHTML = '<button type="button" id="dSlow">Heavier settings: 1 picture a second</button><button type="button" id="dHung">Full hung last time (starts again)</button><button type="button" id="dGood">Forget the good settings</button>'; ref.parentNode.parentNode.appendChild(row);
  $('dSlow').onclick = () => { GOOD.fake = GOOD.fake ? 0 : goodWeight(goodNow()) * 1.05; if (GOOD.fake) goodPut(goodNow(), 60); $('dSlow').classList.toggle('on', !!GOOD.fake); toast(GOOD.fake ? 'The settings of now count as good. Anything heavier (Full, a finer picture) takes a second a picture.' : 'Off', 5000); };
  $('dHung').onclick = () => { LS.set('farPick', 'full'); LS.set('farView', 'trying 1 ' + START.farVer); location.reload(); };
  $('dGood').onclick = () => { GOOD.sets = []; GOOD.best = 0; GOOD.told.clear(); GOOD.kept = []; LS.set('kept', null); goodKeep(); toast('No good settings are remembered now.'); };
})();
/*@/dev*/
