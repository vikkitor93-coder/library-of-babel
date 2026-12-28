// ---------- a start that cannot freeze the page ----------
// 1. The world is built in short steps with pauses, so the front page can be used meanwhile (bootWorld).
// 2. Shaders are handed to the driver one after the other, and nobody waits for them on the page's own thread: we look now and then whether they are done (shadersFirst).
// 3. A start that never got as far as a few pictures leaves a mark (LS 'starting'). The next one then begins with the lightest picture, the one after that with Safe.
// 4. What he chose himself (picture quality, far view) is kept until he changes it, however slow it is: the game may only advise (good.js). A real failure (the device hung with it,
//    or the graphics chip dropped the picture) holds it back from then on ('held'), and he is told; his next tap on it tries it again at once, every time.
const START = { quick: false, n: 0, note: '', left: 0, log: [] };
// held: { far: {why, v, fps, at}, qual: {why, as, name, fps, at} }. why: 'hung', 'lost' (the chip dropped the picture), 'broken' (its shader cannot be built), 'slow' (left while hardly anything moved), 'starts' (two starts broke off)
const HELD = (h => h && typeof h === 'object' ? h : {})(LS.get('held', null));
function hold(k, v) { if (v) HELD[k] = Object.assign({ at: Date.now() }, v); else { if (!HELD[k]) return; delete HELD[k]; } LS.set('held', Object.keys(HELD).length ? HELD : null); }
const qualChosen = () => { const q = LS.get('quality', 'Auto'); return LK.qualityNames.includes(q) ? q : 'Auto'; };
const startPause = () => new Promise(r => { const c = new MessageChannel(); if (document.hidden) { setTimeout(r, 0); return; } let done = false; const go = () => { if (!done) { done = true; c.port1.onmessage = () => r(); c.port2.postMessage(0); } }; requestAnimationFrame(go); setTimeout(go, 100); });   // after the page has had a chance to draw
{ // before anything of the 3D view exists
  const mark = LS.get('starting', null), tries = mark && Date.now() - mark.at < 7 * 864e5 ? mark.n : 0; START.tries = tries; START.was = mark && mark.step;
  const q = qualChosen(), own = q !== 'Auto' && q !== 'Safe', where = own ? ' Your choice, ' + q + ', is kept: tap it under Menu, Picture, to use it now.' : ' You can change it under Menu, Picture quality.';
  if (tries >= 1) { START.note = 'The last start did not finish, so this one uses the lightest picture.' + where; LS.set('autoLevel3', 0); LK.auto.i = 0; if (tries === 1 && own) START.as = 'Auto'; if (tries >= 2 && q !== 'Safe') { hold('qual', { why: 'starts', as: 'Safe' }); START.note = 'The last two starts did not finish, so the simple look (Safe) is used now.' + where; } }
  // a setting was being tried, or the game hardly moved with it, when the page was closed: he is asked (good.js), and until then it is left out
  const left = LS.get('tryNow', null); if (left) LS.set('tryNow', null); if (left && left.k && Date.now() - left.at < 7 * 864e5) { START.ask = left; hold(left.k, { why: left.fps == null ? 'hung' : 'slow', as: 'Auto', name: left.name, fps: left.fps, v: left.v }); }
  if (HELD.qual && q !== 'Safe') START.as = HELD.qual.as;
  LK.setLight = () => { LS.set('quality', 'Safe'); hold('qual', null); LS.set('starting', null); location.reload(); };
}
START.hold3D = false; START.done = false; START.busy = false; START.step = ''; START.marks = [];
const startMark = step => { if (step !== START.step) START.marks.push([step, Math.round(performance.now())]); START.step = step; if (AHEAD.state === 'run' && veiled()) { if (AHEAD.marked) aheadStep(); } else LS.set('starting', { n: START.tries + 1, at: Date.now(), step }); };      // behind the first screen: ahead.js
async function bootWorld() {
  startMark('building');
  await inPieces(libSteps(function* () { yield 'shaders'; }), 'world', async ask => {
    if (ask === 'shaders') { startMark('shaders'); const there = shaderAsk(matList(), true); there.catch(() => { }); if (waited() === 'world') await inPieces(npcPlans(true), 'world', null, 'npcPlans'); await there; await chipDone(20000); await breath('world'); startMark('pictures'); }
    if (ask === 'draw') { startMark('first use'); const rest = !later('things', async () => { await shaderAsk(await inPieces(warmSteps(false, true), 'world', null, 'warmSteps')); await drawEach(); }), there = shaderAsk(await inPieces(warmSteps(true, rest), 'world', null, 'warmSteps')); there.catch(() => { }); if (!NPC.hold) await inPieces(npcPlans(), 'world', null, 'npcPlans'); await there; await drawEach(); await breath('world'); if (rest) await inPieces(useSteps(), 'world', null, 'useSteps'); }      // while the driver works: what the people do today
  });
  scene3 = true; if (!START.sized) { START.sized = true; window.addEventListener('resize', resize); } resize();
}
const startSay = m => { const t = $('loadMsg'); if (t) t.textContent = m; };
// Going in. The first time the library has to be built: only now, and in small pieces, with a way back to the front page while it goes on
let worldP = null;
// quiet: only make it ready, behind the lobby (lobby.js), and do not go in
function worldGo(quiet) {
  if (!quiet) { START.want = START.went = true; document.body.classList.remove('infront'); if (START.done) return worldShow(); startWay(); } if (worldP) return worldP; START.busy = true; START.failed = false;
  return worldP = (async () => {
    for (let go = 0; ; go++) { // from the start again if the chip has dropped the picture meanwhile: what lay on it is gone
      const lost = PACE.lost; try { await worldMake(); if (PACE.lost === lost) break; throw LOSTPIC; } catch (e) { scene3 = null; LATER.list = []; LATER.names = []; if (PACE.lost === lost || go > 1) throw e; await picBack(); if (!START.want && !LOB.on) { worldNone(); return; } }
    }
    START.done = true; START.busy = false; if (START.want) worldShow(); laterRun();
  })().catch(e => { if (veiled() && !START.want) { safeLog('the library could not be made ready ahead: ' + e.message); LS.set('aheadNo', { why: 'failed', at: Date.now(), step: START.step }); worldNone(); return; } logError('The library could not be built: ' + e.message); START.busy = false; START.failed = true; FP.placeDown(); if (LOB.on) toast('The library could not be built: ' + e.message, 6000); startSay('Something went wrong while building. Try the simplest picture.'); startWay(true); });
}
const worldNone = () => { worldP = null; START.busy = false; LS.set('starting', null); aheadMarks(); };      // as if nothing had been begun: his tap builds it, as it always did
async function worldMake() {
  const tm = LK.times; startSay('Building the galleries…'); await breath('world'); LK.load();
  if (window.BabelKeep && !BabelKeep.here) startSay('Fetching the pictures…'); await LK.art(); startSay('Building the galleries…');
  startMark('starting 3D'); if (!await init3DSoon('world')) { LS.set('starting', null); return; } await Promise.race([LK.ready, nap(6000)]); tm.images = Math.round(performance.now());
  for (const k in LK.TEX) { const x = LK.TEX[k]; if (x.image && x.image.width) { renderer.initTexture(x); await breath('world'); } }      // the pictures go to the chip one at a time
  if (LK.quality === 'Safe' || /[?&]safe=1/.test(location.search)) goSafe('asked for', true); await bootWorld(); tm.world = Math.round(performance.now());
  setPlace(st.floor, st.seg, st.recipe); await breath('world'); ensureSafe(); syncHeld(); booksChanged(); await breath('world'); await LK.warm(startSay); await bootDone(); tm.in = Math.round(performance.now()); redrawAllTex();
}
// the graphics chip gets its page of the canvas and the engine is started: two pieces, once, whoever needs it first
let glP = null;
function init3DSoon(job) {
  if (renderer) return Promise.resolve(true);
  return glP || (glP = (async () => { try { if (typeof THREE !== 'undefined') $('gl').getContext('webgl2', GLWANTS); } catch (e) { } await breath(job); const ok = init3D(); await breath(job); return ok; })().finally(() => { glP = null; }));
}
async function picBack() { const t = performance.now(); while (renderer && renderer.getContext().isContextLost() && performance.now() - t < 20000) await nap(100); await nap(150); }      // until the browser has given the lost picture back (safe.js)
function worldShow() { startWay(null); if (FP.on || !START.want) return; if (LOB.on) { lobOut(); return; } START.been = true; $('loading').classList.add('hidden'); setTimeout(() => { if (!FP.on && START.done) $('loading').classList.add('gone'); }, 900); updateHud(true); if (scene3) startGoing(); startLoop(); }
// the two buttons under the picture while he waits: back to the front page, and the simplest picture
function startWay(now) {
  let b = $('wayBox'); if (now === null) { if (b) b.remove(); clearTimeout(START.wayT); return; } FP.direct = null; $('plFirst').classList.add('hidden');
  if (!b) { b = document.createElement('div'); b.id = 'wayBox'; b.style.cssText = 'position:absolute;z-index:3;left:0;right:0;bottom:calc(var(--sb) + 14px);display:flex;gap:10px;justify-content:center;flex-wrap:wrap;padding:0 12px'; const css = 'font:14px/1.2 Oswald,sans-serif;min-height:44px;padding:8px 16px;border-radius:8px;background:#15120e;color:#f4eedf;border:1px solid #c9a063';
    b.innerHTML = '<button type="button" id="wayBack">First screen</button><button type="button" id="wayEasy">Use the simplest picture</button>'; $('loading').appendChild(b); for (const x of b.children) x.style.cssText = css;
    $('wayBack').onclick = () => { START.want = false; startWay(null); frontShow(); }; $('wayEasy').onclick = LK.setLight; }
  $('wayEasy').style.display = now ? '' : 'none'; clearTimeout(START.wayT); START.wayT = setTimeout(() => { if ($('wayEasy')) $('wayEasy').style.display = ''; }, 12000);
}
// ---------- the far view in three steps ----------
// 0: a simple one (FAR.easy), there at once. 1: the real one without what is only seen zoomed in, at the ends of the library or mirrored in the floor (FAR.lite). 2: all of it (FAR.mat).
// Drivers differ by a factor of hundred in the time they need to prepare a shader, and one that needs very long can hang the whole device. So nothing is guessed: the shaders
// needed anyway (the shelf in front of you, marble, people) are timed at every start, and a step is only taken where that says it will be quick.
// What is kept on the device:
//  farView  'trying <step> <version>' is set before the driver is asked, 'ok 1' or 'ok 2' after twenty pictures with it. A mark 'trying' still there at the next start means it hung.
//  farNo    what Auto remembers against a step: {v: version of the far shaders (build.py), at: date, top: highest step taken by itself, n1, n2: how often that step hung with this version,
//           slow: how often it was measured too slow, ms: how long a picture took then}. Tried again by itself after a new version; when it was slow, after 15 minutes, then a day, three, a week;
//           when it hung, after 30 days, and one that hung twice never, until the next version. The menu says so (farSays).
//  farPick  his own choice under Picture quality: 'auto', 'full' or 'simple'. Only a tap of his changes it. The rules of farNo and farMax are for Auto alone
// A start that did not finish for another reason makes only that one start begin with the simple view (on Auto).
START.farMax = window.__farMax || 12;    // so many ms a picture may the real far view cost when he looks across, or Auto does not use it
START.farQuick = window.__farMax || 700;   // the slowest of the ordinary shaders may take this many ms, or the real far view is not prepared by itself
START.farVer = (window.BABEL_BUILD && window.BABEL_BUILD.farVer) || '';
const farPick = () => { const p = LS.get('farPick', 'auto'); return p === 'full' || p === 'simple' ? p : 'auto'; };
const farNo = () => { const r = LS.get('farNo', null); return r && typeof r === 'object' ? r : null; };
function farNote(to, hung, ms, v, part) {      // hung: true, or 'lost' (the chip dropped the picture). part: ms is what the far view alone takes (farCost), not a whole picture
  v = v === undefined ? START.farVer : v; const r = farNo(), same = r && r.v === v, n = { v, at: Date.now(), top: to - 1, n1: same && r.n1 || 0, n2: same && r.n2 || 0 };
  if (hung === 'lost') { n.slow = (same && r.slow || 0) + 1; n.why = 'lost'; n.top = 0; } else if (hung) n['n' + to]++; else { n.slow = (same && r.slow || 0) + 1; n.ms = Math.round(ms || 0); if (part) n.part = 1; } LS.set('farNo', n);
}
const FARWAIT = [15 * 6e4, 864e5, 3 * 864e5, 7 * 864e5];      // after the first, second, third time it was too slow, and after every later one
const farWait = r => r.why === 'lost' ? FARWAIT[Math.min(r.slow + 1, 4) - 1] : r['n' + (r.top + 1)] > 0 ? 30 * 864e5 : FARWAIT[Math.min(r.slow || 1, 4) - 1];      // a lost picture: a day at least
function farAllowed() {      // the highest step Auto takes
  const r = farNo(); if (!r) return 2; const same = r.v === START.farVer; if (same && r.n1 >= 2) return 0;
  if (same && Date.now() - r.at < farWait(r)) return r.top; return same && r.n2 >= 2 ? 1 : 2;
}
const farRetrying = top => { const r = farNo(); return farPick() === 'auto' && !!r && r.top < top; };      // something remembered is tried again: only at a quiet moment
{
  const mark = String(LS.get('farView', '')), hung = /^trying(?: ([12]))?(?: (\S+))?$/.exec(mark);
  const slow = START.ask && START.ask.k === 'far';      // it was drawn, only hardly moved: that is known better already
  if (hung) { const to = +hung[1] || 1; if (!slow) farNote(to, true, 0, hung[2] || ''); LS.set('farView', to > 1 ? 'ok 1' : null); if (hung[2] === START.farVer && !slow) { START.ask = { k: 'far', name: 'Full' }; if (farPick() === 'full') hold('far', { why: 'hung', v: START.farVer }); } }
  else if (mark === 'off' || mark === 'only 1') LS.set('farView', mark === 'off' ? null : 'ok 1');      // marks without a version: an old one, tried again
}
if (HELD.far && farPick() !== 'full') { if (HELD.far.why === 'slow') farNote(1, false, 1000 / Math.max(0.2, HELD.far.fps || 1)); hold('far', null); }      // Auto has rules of its own
if (HELD.far && HELD.far.v !== START.farVer) hold('far', null);      // other shaders: his choice is tried again
const farReason = () => { const r = farNo(); return r && r.why === 'lost' ? 'lost' : r && r['n' + (r.top + 1)] > 0 ? 'hung' : 'slow'; };
const farLimit = window.__farView ? 2 : farPick() === 'simple' ? 0 : HELD.far ? 0 : farPick() === 'full' ? (START.tries > 1 ? 0 : 2) : START.tries > 0 ? 0 : farAllowed();
START.farTop = farLimit; START.farOff = farLimit === 0; START.farRetry = farRetrying(farLimit); if (farPick() === 'full') START.farQuick = 1e9;
START.farWhy = HELD.far ? HELD.far.why : farLimit < 2 && farPick() === 'auto' ? (START.tries > 0 ? 'start' : farReason()) : '';      // why less is drawn than chosen (farSays)
// the step being tried. A page that is put away or closed takes its mark back, unless its thread had stood still: then the mark stays
const FARTRY = { to: 0, was: null, t: 0, at: 0, stall: false, gen: 0, iv: 0 };      // gen: goes up when what is being done must end (another choice, the picture lost, Safe)
const farBeat = () => { const n = performance.now(); if (n - FARTRY.t > 3000) FARTRY.stall = true; FARTRY.t = n; };
function farMark(to) { FARTRY.to = to; LS.set('farView', 'trying ' + to + ' ' + START.farVer); FARTRY.t = FARTRY.at = performance.now(); clearInterval(FARTRY.iv); FARTRY.iv = document.hidden ? 0 : setInterval(farBeat, 250); }
function farUnmark(v) { clearInterval(FARTRY.iv); FARTRY.iv = 0; FARTRY.to = 0; FARTRY.stall = false; LS.set('farView', v || null); }
const farAway = () => FAR.level > 1 || FARTRY.was === 'ok 1' ? 'ok 1' : null;      // closed or put away before he looked across: no verdict
function farHidden() { if (!FARTRY.to) return; if (FARTRY.iv) farBeat(); clearInterval(FARTRY.iv); FARTRY.iv = 0; if (!FARTRY.stall) LS.set('farView', farAway()); }
window.addEventListener('pagehide', farHidden);
document.addEventListener('visibilitychange', () => { if (document.hidden) farHidden(); else if (FARTRY.to) { const s = FARTRY.stall; farMark(FARTRY.to); FARTRY.stall = s; } });
// The picture was lost (safe.js). While a step was tried, or within a minute of the real view being put in place, that view is to blame (later: only the second time): it is left out from then on, he gets
// exactly what he had before it (farBefore), and he is told
function farLost(seen) {
  const to = FARTRY.to || (seen && FAR.level && (performance.now() - START.putAt < 60000 || ++START.farLosses > 1) ? FAR.level : 0); FARTRY.gen++; FAR.made = {}; START.prep = null; if (!to || document.hidden) return; farNote(to, 'lost'); if (FARTRY.to) farUnmark(to > 1 ? 'ok 1' : null); START.farTop = 0; START.farOff = true; START.farWhy = 'lost';
  if (farPick() === 'full') hold('far', { why: 'lost', v: START.farVer }); START.lostSay = 'The graphics chip dropped the picture with the full view, so you have the view from before it again.';
}
START.farLosses = 0; FAR.made = {};      // made: what each step that is ready costs, in ms for a million rays. One that is ready is put in place at once
function farPut(to) { if (to !== FAR.level) { START.putAt = performance.now(); viewNote('far view: ' + ['simple', 'full without fine detail', 'full'][to]); } FAR.level = to; FAR.full = to > 1; LK.fit = true; FAR.mesh.material = to > 1 ? FAR.mat : to ? FAR.lite : FAR.easy; START.farN = 0; farMore(to); }
// Its first pictures are the hardest: a chip has a time limit for one job, and takes the whole picture away when that is over. So a view just put in place begins with one ray a pixel; with two, then four (as
// the quality has it) it goes on only if the picture before says that this stays well within the limit
const RAYMAX = 350;      // ms for one picture
async function farMore(to) {
  const job = FAR.rayJob = (FAR.rayJob || 0) + 1; if (!to || window.__farMax && !window.__farRamp) { FAR.rays = 0; return; } const gone = () => job !== FAR.rayJob || SAFE.on; FAR.rays = 1; viewNote('far view: 1 ray');
  for (const n of [2, 4]) {
    let ms = 1e9; for (let i = 0; i < 3; i++) { const n0 = FAR.drawn || 0; STILL.kept = false; /* also for one who stands still */ STILL.dyn = ''; while ((FAR.drawn || 0) === n0 || document.hidden) { await new Promise(r => setTimeout(r, 30)); if (gone()) return; } const t = performance.now(); await chipDone(5000); if (gone()) return; ms = Math.min(ms, performance.now() - t); }
    const by = n / FAR.rays; if (ms * by > (window.__farRamp || RAYMAX)) { safeLog('far view: stays at ' + FAR.rays + ' rays a pixel (' + Math.round(ms) + ' ms a picture)'); return; } FAR.rays = n;
  }
  FAR.rays = 0;
}
function farDrop() { FARTRY.gen++; START.prep = null; if (FARTRY.to) farUnmark(FARTRY.was); }      // whatever is being prepared or tried lets go at its next breath
const farBusy = () => !SAFE.on && (FAR.level || 0) < START.farTop && (!!START.prep || FAR.asked && farPick() === 'full');
function farSimple() {
  START.farTop = 0; START.farOff = true; farDrop(); if (!FAR.mesh || !FAR.level) return; farPut(0); LK.farCap = START.easyCap; farBefore();
}
// Auto had to draw coarser for the real far view: without it, at once as fine as before
function farBefore() { const b = START.before, A = LK.auto; START.before = null; if (b == null || LK.quality !== 'Auto') return false; Object.assign(A, { i: Math.max(A.i, b), cap: LKA.length - 1, capT: 0, fail: false, n: 0, sum: 0, good: 0, wait: 1.5 }); lkApplyQ(LKA[A.i]); return true; }
// Far view under Picture quality. What is tapped last counts: anything else that is under way ends by itself
function farChoose(p) {
  viewNote('tapped: far view ' + p); LS.set('farPick', p); hold('far', null); START.farWhy = ''; goodTouched('far'); if (p === 'simple') { farSimple(); return; }
  if (SAFE.on && LK.quality !== 'Safe') leaveSafe();      // Safe because of a fault: he wants to try again
  if (p === 'auto') { const seen = START.farSeen > 33 ? START.farSeen : 0, ms = seen || (START.farMs > START.farMax ? START.farMs : 0); if (FAR.level && ms) { farBack(ms, true, !seen); return; } }
  const top = p === 'full' ? 2 : Math.max(FAR.level || 0, farAllowed()); START.farTop = top; START.farOff = top === 0; START.farQuick = p === 'full' ? 1e9 : window.__farMax || 700; START.farRetry = farRetrying(top); START.farN = 0; if (p === 'auto' && top < 2) START.farWhy = farReason();
  if (p === 'full' && START.done && FAR.level < 2 && !SAFE.on && FAR.made[2] == null) { START.farTold = true; if (!sheetOpen()) toast('Preparing the full view. It appears by itself; a slow device may stall for a while.', 6000); }
  farFull();
}
// Auto goes back to the simple view, and remembers for how long (farNo). It is tried again by itself: while he plays (farAgain), or at a later start
function farBack(ms, quiet, part) { farNote(1, false, ms, undefined, part); farSimple(); START.farWhy = 'slow'; LS.set('farView', null); safeLog('the real far view was too slow here (' + Math.round(ms) + ' ms a picture): the simple one again'); if (!quiet) toast('Auto went back to the simple far view: the full one was too slow here.', 5000); }
function farAgain() { if (!START.done || FAR.asked || SAFE.on || SPEED.run || LOB.on || farPick() !== 'auto' || START.farWhy !== 'slow' || farAllowed() <= Math.max(FAR.level, START.farTop)) return; START.farTop = farAllowed(); START.farRetry = true; START.farWhy = ''; farFull(); }
setInterval(farAgain, 30000);
// what the menu says under the buttons: what is chosen, what is drawn now, and why
function farSays() {
  const p = farPick(), lv = SAFE.on ? 0 : FAR.level || 0, r = farNo(), now = 'Drawn now: ' + (lv > 1 ? 'full' : lv ? START.farTop > 1 ? 'full, the fine detail still to come' : 'full, without the finest detail' : 'simple') + '. ', fps = START.farSeen && lv ? 'About ' + goodSay(1000 / START.farSeen) + ' here. ' : '';
  if (!START.done || !FAR.mesh) return 'Used as soon as the library is open.';
  if (SAFE.on) return now + (LK.quality === 'Safe' ? 'Safe draws no other: choose another picture quality above for that.' : 'This device could not run the full look. Tap a picture quality, or Full, to try it again.');
  if (farBusy()) { const s = START.prep ? Math.round((performance.now() - START.prep.at) / 1000) : 0; return now + 'Preparing the full view\u2026' + (s > 3 ? ' ' + s + ' s so far.' : ''); }
  if (lv > 1 || p === 'simple') return now + fps + (p === 'auto' ? 'Auto chose it.' : ''); const H = HELD.far, w = START.farWhy, n = H && H.fps != null ? H.fps : r && r.ms ? 1000 / r.ms : 0;
  const why = { hung: 'The last time, the game stopped with the full view. ', lost: 'The graphics chip dropped the picture with the full view. ', broken: 'The graphics driver of this device could not build the full view. ', late: 'The full view was not ready after five minutes. ', slow: r && r.part && !(H && H.fps != null) ? 'Looking across, the full view alone takes ' + r.ms + ' ms of every picture here. ' : 'The full view ran at ' + (n ? 'about ' + goodSay(n) : 'too few pictures a second') + ' here. ', driver: 'This device needs long to prepare pictures, so Auto leaves the full view out. ', start: 'The last start did not finish, so this one leaves the full view out. ' }[w] || '';
  if (p === 'full') return now + (why ? why + 'Tap Full to try again.' : fps);
  return now + (why ? why + (w === 'slow' ? 'Auto tries it again later. ' : '') + 'Tap Full to use it now.' : lv ? fps + 'Auto chose it.' : START.farRetry ? 'The full view is tried again when you stand still for a moment.' : 'The full view follows soon.');
}
// The mark must be on the disk before the driver is asked: what is written to the storage is in the page at once, but a phone that hangs as a whole may lose it.
// So at least a second goes by, and a picture is drawn, between the mark and the work
async function farSettle() {
  do {
    await new Promise(r => setTimeout(r, Math.max(0, 1000 - (performance.now() - FARTRY.at))));
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  } while (FARTRY.to && (document.hidden || performance.now() - FARTRY.at < 1000));
}
// three seconds standing still (a menu counts), not falling
async function farQuiet(off) {
  let last = '', since = 0;
  for (;;) {
    if (off()) return false; const now = performance.now(), k = [st.x, st.y, st.z, st.yaw, st.pitch].map(v => v.toFixed(2)).join();
    if (k !== last || pl.falling || document.hidden) { last = k; since = now; } else if (now - since >= 3000) return true; await new Promise(r => setTimeout(r, 200));
  }
}
async function farFull() {
  if (FAR.asked || !FAR.mesh || SPEED.run || FP.on) return; FAR.asked = true;      // never behind the first screen: it can hang a device (farSoon: when he is inside)
  try { while (!SAFE.on && !SPEED.run && FAR.level < START.farTop) { const gen = FARTRY.gen; if (!await farStep(START.farTop > 1 && FAR.made[2] != null ? 2 : FAR.level + 1) && gen === FARTRY.gen) break; } } catch (e) { safeLog('the far view: ' + e.message); START.farTop = FAR.level; }
  FAR.asked = false; START.prep = null; if (START.farTold && FAR.level > 1) { START.farTold = false; if (!FP.on) toast('The full view is on.', 3000); }
}
// What the far view costs where it fills the picture: looking straight across the chasm. It is drawn a few times into a picture that is not shown, of the size of the lightest step and with the
// same edge smoothing as the real one, so whatever a driver still has to do at the first real use is done here as well. Result: ms per million pixels
async function farCost(M) {
  const w = Math.max(64, Math.round(LK.vw() * LK.prFor(LKA[0].pr))), h = Math.max(64, Math.round(LK.vh() * LK.prFor(LKA[0].pr))), rt = renderer.capabilities.isWebGL2 ? new THREE.WebGLMultisampleRenderTarget(w, h, { stencilBuffer: true }) : new THREE.WebGLRenderTarget(w, h); if (rt.samples) rt.samples = 4;
  const cam = new THREE.PerspectiveCamera(T.fov, w / h, 0.05, 900); cam.rotation.order = 'YXZ'; const s = st.z > 0 ? 1 : -1; cam.position.set(12, 1.62, s * (railZ() + 0.4)); cam.rotation.set(0.1, s > 0 ? 0.35 : Math.PI + 0.35, 0);
  START.testing = true; await useOnce(M, rt, cam); let best = 1e9, n = 4; const run = async () => { const t = performance.now(); for (let k = 0; k < n; k++) drawOnce(M, rt, cam); await chipDone(60000); return (performance.now() - t) / n; };
  n = 1; const one = await run(); if (one < 25) n = 4; else best = one;      // four at once only where one is quick: a chip has a time limit for one job, and drops the picture when it is over
  for (let i = n > 1 ? 0 : 1; i < 3; i++) { best = Math.min(best, await run()); if (best > 400) break; if (LOB.on || FP.on || START.done) await new Promise(r => setTimeout(r, 60)); } rt.dispose(); START.testing = false; return best / (w * h / 1e6);
}
const farRays = i => { const q = i < 0 ? LK.q : LKA[i], p = LK.prFor(q.pr); return LK.vw() * LK.vh() * p * p / 1e6 * (q.ns || 1); };      // rays of a full picture at a step of Auto, in millions
const farCapOf = c => { let i = 0; while (i + 1 < LKA.length && c * farRays(i + 1) < 14) i++; return window.__farMax ? LKA.length - 1 : i; };      // the finest step at which looking across stays quick: Auto may not climb above it while he looks at the wall beside him
// Makes a step ready, without showing it: its shaders, a look whether they can be used, their table, and what they cost. off(): it is no longer wanted.
// Gives back { cost } (ms for a million rays), { stop: true } or { why }. The mark stays: whoever shows it takes the mark back (farUnmark)
async function farMake(to, off, quiet) {
  if (FAR.made[to] != null) return { cost: FAR.made[to] };
  let t0 = 0; const big = to > 1, mat = big ? FAR.mat : FAR.lite, M = new THREE.Mesh(FAR.mesh.geometry, mat), [, blur] = farTabInit(), Q = new THREE.Mesh(FAR.mesh.geometry, big ? FAR.tabMat : FAR.tabLite), was = LS.get('farView', null), gen = FARTRY.gen;
  const gone = () => gen !== FARTRY.gen || off(), stop = () => { if (gen === FARTRY.gen && FARTRY.to) farUnmark(was); return { stop: true }; };
  START.prep = { to, at: START.prep ? START.prep.at : performance.now() }; FARTRY.was = was; farMark(to); await farSettle(); if (gone()) return stop();
  t0 = performance.now();      // what the step itself takes: the waits are not the driver's
  const ready = await shadersFirst([M, Q, blur], null, 3e5); if (gone()) return stop(); if (!ready) { farNote(to, true); stop(); return { why: 'late' }; }
  const bad = farBroken([mat, Q.material, blur.material]); if (bad) { farNote(to, true); stop(); safeLog('the far view, step ' + to + ': ' + bad); return { why: 'broken' }; }
  if (quiet) { farUnmark(was); START.prep = null; const w0 = performance.now(); if (!await farQuiet(gone) || gone()) return { stop: true }; START.prep = { to, at: performance.now() }; farMark(to); await farSettle(); if (gone()) return stop(); t0 += performance.now() - w0; }      // warmed without a stop; measured and put in place only when he has time
  FAR.tkey = ''; lkUniforms(TPL); farTable(to); await chipDone(60000); const cost = await farCost(M); if (gone()) return stop(); if (big) FAR.fullMs = Math.round(performance.now() - t0); else START.lite = Math.round(performance.now() - t0); FAR.made[to] = cost; return { cost };
}
// a driver can say that it is done with a shader and still have refused it. Such a one is thrown away, so that the next tap asks for it anew, and the rest of the look has nothing to do with it (safeLook)
function farBroken(mats) {
  const gl = renderer.getContext(); let bad = ''; if (gl.isContextLost()) return ''; for (const m of mats) { const l = renderer.properties.get(m).programs; for (const p of l ? [...l.values()] : []) if (gl.getProgramParameter(p.program, gl.LINK_STATUS) === false) { p.safeOk = true; bad = bad || 'the driver refused its shader. ' + String(gl.getProgramInfoLog(p.program) || '').slice(0, 300); } else p.safeOk = true; }
  if (bad) mats.forEach(m => m.dispose()); return bad;
}
async function farStep(to) {
  const mine = farPick() === 'full', no = (why, key) => { safeLog('far view, step ' + to + ': ' + why + '. It stays at step ' + FAR.level); START.farTop = FAR.level; START.farOff = FAR.level < 2; START.farWhy = key; START.prep = null; return false; }, slow = Math.round(START.link || 0), was = LS.get('farView', null), gen = FARTRY.gen, gone = () => gen !== FARTRY.gen;
  if (to === 1 && slow > START.farQuick) return no('an ordinary shader took ' + slow + ' ms here', 'driver'); if (to === 2 && START.lite > 3 * START.farQuick) return no('step 1 took ' + START.lite + ' ms', 'driver');
  const off = () => gone() || SAFE.on || SPEED.run || !FAR.mesh || START.farTop < to, stop = () => { if (!gone() && FARTRY.to) farUnmark(was); return false; }, r = await farMake(to, off, START.farRetry); if (r.stop || off()) return stop();
  if (r.why) { if (mine) { hold('far', { why: r.why, v: START.farVer }); toast(r.why === 'broken' ? 'The graphics driver of this device could not build the full view. The simple one stays.' : 'The full view was not ready after five minutes. The simple one stays.', 7000); } return no(r.why, r.why); }
  const need = START.farMs = Math.round(r.cost * farRays(LK.quality === 'Auto' ? 0 : -1) * 10) / 10;
  if (!mine && need > START.farMax) { farNote(to, false, need, undefined, true); farUnmark(FAR.level ? 'ok 1' : null); return no('looking across it would cost ' + Math.round(need) + ' ms a picture', 'slow'); }      // his own choice is never refused for being slow
  if (!FAR.level && LK.quality === 'Auto') START.before = LK.auto.i; LK.farCap = farCapOf(r.cost); if (LK.quality === 'Auto') { LK.auto.i = Math.min(LK.auto.i, LK.farCap); Object.assign(LK.auto, { n: 0, sum: 0, good: 0, wait: 1.5 }); lkApplyQ(LKA[LK.auto.i]); }      // the size of the picture first, then the new view
  if (was !== 'ok 2' && !FARTRY.to) farMark(to); farPut(to); START.farOff = to < 2; START.farSeen = 0; START.prep = null; const t = performance.now(), n0 = GOOD.drawn;
  while (START.farN <= (window.__farMax ? -1 : 30) && FAR.level === to && !SAFE.on && !gone() && was !== 'ok 2') {      // thirty pictures with it before the next step. His own choice waits for a few only
    const s = performance.now() - t; if (mine && to === 1 && (s > 3000 || GOOD.drawn - n0 > 6) || START.farN > 8 && s > 10000) break; await new Promise(q => setTimeout(q, 200)); }
  if (FAR.level !== to || gone() || SAFE.on) return stop();
  farUnmark('ok ' + to); const o = farNo(); if (o && o.top < to && need <= START.farMax) LS.set('farNo', Object.assign(o, { top: to }));      // quick enough for Auto as well
  return true;
}
// all shaders have to be made again while he plays (the graphics memory was lost, or he leaves Safe): the last picture stands until they are ready, the page goes on
async function shadersAgain(then) { const k = START.holdN = (START.holdN || 0) + 1; START.hold3D = true; try { await shadersFirst(warmList(), null, 60000); if (then && k === START.holdN) then(); } catch (e) { safeLog('shaders again: ' + e.message); } if (k !== START.holdN) return; START.hold3D = false; LK.auto.wait = Math.max(LK.auto.wait, 1.5);      // as after the start: the first pictures with new shaders say nothing about the device
  if (STILL) STILL.kept = false; }      // another change meanwhile: the last one lets go
// ---------- shaders without waiting ----------
// Shaders are asked for while the shapes are still being made, in the order in which they come up: the driver works on them beside us. One queue for all of it: so many are with the driver at once
// (two of them; eight when somebody is waiting), the next one is asked for as soon as there is room. The promise of a list ends when all of that list is there (or after a minute and a half)
const ASK = { q: [], on: false, out: new Set(), had: new WeakMap(), seen: new WeakSet(), last: 0 };      // had: what has been asked for already: a material (as it was then) for these kinds of objects
const askKind = o => (o.isInstancedMesh ? 1 : 0) + (o.instanceColor ? 2 : 0) + (o.isSkinnedMesh ? 4 : 0) + (o.isPoints ? 8 : 0), askedFor = mat => { const l = renderer.properties.get(mat).programs; return l ? [...l.values()] : []; };
function shaderAsk(list, soon) { return new Promise((res, rej) => { const l = []; for (const o of list) for (const mat of Array.isArray(o.material) ? o.material : [o.material]) l.push([o, mat]); ASK.q[soon ? 'unshift' : 'push']({ l, n: l.length, mine: new Set(), res, rej, at: performance.now() }); if (!ASK.on) askPump().catch(e => { ASK.on = false; for (const b of ASK.q.splice(0)) b.rej(e); }); }); }
// one material for one kind of object: its shader is handed to the driver, and nobody waits for it. three.js asks for the uniforms right after linking, and that would wait: we stop it there; it asks again at the first use
function shaderStart(o, mat) {
  const gl = renderer.getContext(), real = gl.getProgramParameter, stop = {}, scn = shaderStart.scn || (shaderStart.scn = new THREE.Scene()), m = Object.create(o), n0 = renderer.info.programs.length;
  Object.defineProperties(m, { material: { value: mat }, children: { value: [] }, traverse: { value(f) { f(m); } }, traverseVisible: { value() { } } }); scn.traverse = f => f(m); scn.traverseVisible = () => { };
  gl.getProgramParameter = function (p, k) { if (k === gl.ACTIVE_UNIFORMS) throw stop; return real.call(gl, p, k); }; try { renderer.compile(scn, camera); } catch (e) { if (e !== stop) throw e; } finally { delete gl.getProgramParameter; }
  const fresh = renderer.info.programs.slice(n0); for (const p of fresh) { p.asked = performance.now(); p.trial = false; ASK.out.add(p); }
}
async function askPump() {
  ASK.on = true; const gl = renderer.getContext(), ext = gl.getExtension('KHR_parallel_shader_compile'), t0 = performance.now(); let n = 0, k = 0, t = t0;
  const seen = p => { const now = performance.now(); if (!LK.warmed) START.link = Math.max(START.link || 0, now - Math.max(p.asked, ASK.last)); ASK.last = now; ASK.out.delete(p); k++; };      // how long the slowest one takes the driver (farQuick): counted from when the one before it was done, for they may stand in line there
  while (ASK.q.length) {
    for (const p of [...ASK.out]) if (gl.isContextLost() || ext && gl.getProgramParameter(p.program, ext.COMPLETION_STATUS_KHR)) seen(p); else if (!ext) { await startPause(); p.asked = performance.now(); gl.getProgramParameter(p.program, gl.LINK_STATUS); seen(p); }      // no way to look without waiting: then one at a time, with a breath in between
    for (const b of ASK.q.slice()) { for (const p of b.mine) if (!ASK.out.has(p)) b.mine.delete(p); if (!b.l.length && !b.mine.size || performance.now() - b.at > 90000) { ASK.q.splice(ASK.q.indexOf(b), 1); START.log.push([b.n, Math.round(performance.now() - b.at), !!ext]); b.res(); } }
    const b = ASK.q.find(x => x.l.length); if (b && ASK.out.size < (waited() === 'world' ? 8 : waited() ? 0 : 2)) { const [o, mat] = b.l.shift(), was = ASK.out.size, kind = askKind(o); let h = ASK.had.get(mat); if (!h || h.v !== mat.version) ASK.had.set(mat, h = { v: mat.version, k: new Set() }); if (!h.k.has(kind)) { shaderStart(o, mat); h.k.add(kind); } for (const p of askedFor(mat)) if (ASK.out.has(p)) b.mine.add(p); n += ASK.out.size - was; if (performance.now() - t > 8) { await (waited() ? nextTask() : nap(1)); t = performance.now(); } continue; }
    if (!ASK.q.length) break; if (n > k && waited() === 'world' && performance.now() - t0 > 4000) startSay('Preparing the light, ' + k + ' of ' + n + '\u2026'); await nap(8); t = performance.now();
  }
  ASK.on = false;
}
function matAsk(ps) { const l = []; for (const p of ps) { if (p.books || ASK.seen.has(p.mat)) continue; ASK.seen.add(p.mat); const g = matAsk.g || (matAsk.g = new THREE.PlaneGeometry(1, 1)); l.push(new THREE.Mesh(g, p.mat), new THREE.InstancedMesh(g, p.mat, 1)); } if (l.length) shaderAsk(l).catch(() => { }); }
const matList = () => { const g = new THREE.PlaneGeometry(1, 1), l = []; MATC.forEach(m => l.push(new THREE.Mesh(g, m))); return l.concat(lib.children); };      // the pictures of the far view draw single pieces, the library many at once: two programs each
const postList = () => { if (!POST.scn) postInit(); return ['down0', 'down', 'up', 'out', 'copy', 'put', LK.big() ? 'fine' : 'out'].map(k => new THREE.Mesh(POST.quad.geometry, POST[k])); };      // the finishing of the picture
// the edge shader ('unseen') is in it too: first needed at the edge of the library, where a jump must not wait for it
// soon: what the first picture needs. rest: what is only seen when he does something
function warmList() { return runAll(warmSteps(true, true)); }
function* warmSteps(soon, rest) { const l = []; if (PN.ready && NPC.group) { const q = nearSlot(), g = new THREE.BufferGeometry(); if (q) { for (const k of ['position', 'normal', 'color']) g.setAttribute(k, new THREE.Float32BufferAttribute(new Float32Array(9), 3)); q.m.geometry = g; } } try { yield; heldPlace(); looseDraw(); pageText.build(); if (rest) { if (typeof ledWarm === 'function') yield* ledWarm(); streaks(0, 0); yield; ffInit(); yield; const q = LK.q; LK.q = LKQ.High; lkDust(0); LK.q = q; } lkDust(0); } catch (e) { safeLog('hand: ' + e.message); } yield; l.push(...postList()); if (rest) l.push(new THREE.Mesh(POST.quad.geometry, edgeMat('unseen'))); if (rest && FAR.U && !SAFE.on) l.push(new THREE.Mesh(POST.quad.geometry, edgeMat('end'))); scene.traverse(m => { if (m.material && m.material !== FAR.mat && m.material !== FAR.lite) l.push(m); }); return l; }
async function shadersFirst(list, say, limit, side) { // true: every one is ready. side: how many may be asked for at once (two of the big ones, eight when somebody is waiting; the lobby's few small ones all together)
  limit = limit || 90000;
  const gl = renderer.getContext(), ext = gl.getExtension('KHR_parallel_shader_compile'), real = gl.getProgramParameter, stop = {}, scn = new THREE.Scene(), t0 = performance.now(), seen = new Set(); let waiting = [], n = 0;
  const old = renderer.info.programs.slice(); old.forEach(p => seen.add(p));
  const done = p => { const y = !ext || real.call(gl, p.program, ext.COMPLETION_STATUS_KHR) || gl.isContextLost(); if (y && ext && !LK.warmed) START.link = Math.max(START.link || 0, performance.now() - p.asked); return y; };
  for (const o of list) for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
    const m = Object.create(o); Object.defineProperties(m, { material: { value: mat }, children: { value: [] }, traverse: { value(f) { f(m); } }, traverseVisible: { value() { } } });
    scn.traverse = f => f(m); scn.traverseVisible = () => { };
    // three.js asks for the uniforms right after linking, and that waits for the driver. We stop it there; it asks again at the first picture
    gl.getProgramParameter = function (p, k) { if (k === gl.ACTIVE_UNIFORMS && !(waiting.length === 0 && seen.has(p))) throw stop; return real.call(gl, p, k); };
    try { renderer.compile(scn, camera); } catch (e) { if (e !== stop) { delete gl.getProgramParameter; throw e; } } finally { delete gl.getProgramParameter; }
    for (const p of renderer.info.programs) if (!seen.has(p)) { seen.add(p); waiting.push(p); p.asked = performance.now(); p.trial = !!START.prep; n++; }
    if (!ext && waiting.length) { for (const p of waiting) { await startPause(); const a = performance.now(); real.call(gl, p.program, gl.LINK_STATUS); if (!LK.warmed) START.link = Math.max(START.link || 0, performance.now() - a); } waiting = []; continue; }   // no way to look without waiting: then at least one at a time, with a breath in between
    while (waiting.length >= (side || (waited() ? 8 : 2))) { await new Promise(r => setTimeout(r, 8)); waiting = waiting.filter(p => !done(p)); if (performance.now() - t0 > limit) return false; }
  }
  while (waiting.length && performance.now() - t0 < limit) { await new Promise(r => setTimeout(r, 15)); waiting = waiting.filter(p => !done(p)); if (say && performance.now() - t0 > 4000) say('Preparing the light, ' + (n - waiting.length) + ' of ' + n + '…'); }
  START.log.push([n, Math.round(performance.now() - t0), !!ext]); return !waiting.length;
}
// until the graphics chip has finished what it was given, without holding up the page
async function chipDone(max) {
  const gl = renderer.getContext(); if (!gl.fenceSync || gl.isContextLost()) return; const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t = performance.now(); gl.flush(); if (!s) return;
  while (performance.now() - t < (max || 20000) && !gl.isContextLost()) { await new Promise(r => setTimeout(r, 4)); if (gl.getSyncParameter(s, gl.SYNC_STATUS) === gl.SIGNALED) break; } gl.deleteSync(s);
}
// the first use of a shader makes many drivers finish it: so every one is used once by itself, on a tiny picture, with a pause after it
function drawOnce(m, rt, cam) {
  const was = renderer.getRenderTarget(), one = new THREE.Scene(), o = Object.create(m); if (!cam) { cam = drawOnce.cam || (drawOnce.cam = new THREE.PerspectiveCamera(70, 1, 0.05, 900)); cam.position.set(9, 1.6, -16.9); cam.rotation.set(0, -Math.PI / 2, 0); } cam.updateMatrixWorld();
  Object.defineProperties(o, { parent: { value: null, writable: true }, visible: { value: true }, frustumCulled: { value: false }, children: { value: [] }, count: { value: 1, writable: true } }); if (FAR.mesh && m.geometry === FAR.mesh.geometry) o.onBeforeRender = FAR.mesh.onBeforeRender; one.children.push(o); one.autoUpdate = false; renderer.setRenderTarget(rt); try { renderer.render(one, cam); } catch (e) { safeLog('first use: ' + e.message); } renderer.setRenderTarget(was);
}
async function useOnce(m, rt, cam) { const own = !rt; if (own) rt = new THREE.WebGLRenderTarget(16, 16); drawOnce(m, rt, cam); await chipDone(60000); if (own) rt.dispose(); }
function* useSteps(of) { // every shape is drawn once by itself into a tiny picture: that hands it to the chip
  const rt = new THREE.WebGLRenderTarget(16, 16), all = []; (of || scene).traverse(m => { if ((m.isMesh || m.isPoints) && m.geometry && m.material && !Array.isArray(m.material) && !(m.isInstancedMesh && !m.count) && m.material !== FAR.mat && m.material !== FAR.lite && m.visible) all.push(m); });
  try { for (const m of all) { if (useSteps.had.has(m.geometry)) continue; useSteps.had.add(m.geometry); drawOnce(m, rt); yield; } } finally { rt.dispose(); }
}
useSteps.had = new WeakSet();
// ---------- what comes after the first picture ----------
// Somebody stands waiting for the library: what is not in the first picture, or comes in softly, is made after it, in small steps between the pictures: the people, the snapshot in the bathroom mirror,
// the shaders of things that are only seen when he does something, and how much the simple far view costs. When nobody waits (behind the first screen) all of it is made before the library counts as ready
const LATER = { list: [], p: null, names: [] };
const ALLATONCE = /[?&]seed=/.test(location.search);      // the address of the tests, straight into the library: they look at everything right away
function later(name, f) { if (waited() !== 'world' || SAFE.on || ALLATONCE) return false; LATER.list.push(f); LATER.names.push(name); return true; }
function laterRun() {
  return LATER.p || (LATER.p = (async () => { await nap(60); for (let bad = 0; LATER.list.length;) { const lost = PACE.lost; try { await LATER.list[0](); } catch (e) { if (PACE.lost !== lost && bad++ < 3) { await picBack(); continue; } safeLog('after the first picture: ' + e.message); } LATER.list.shift(); START.marks.push([LATER.names.shift() + ' made', Math.round(performance.now())]); } })().finally(() => { LATER.p = null; NPC.hold = false; if (!NPC.fadeT) LK.U.uPAll.value = 1; }));
}
async function drawEach() {
  const rt = new THREE.WebGLRenderTarget(16, 16), all = [], used = new Set(); let t = performance.now(); scene.traverse(m => { if ((m.isMesh || m.isPoints) && m.material && !Array.isArray(m.material)) all.push(m); });
  for (const m of all) { // same shader, same kind of object: once is enough
    const p = renderer.properties.get(m.material).programs, k = p ? [...p.values()].map(q => q.id).join() + (m.isInstancedMesh ? 'i' : '') : m.material.uuid; if (used.has(k) || (m.isInstancedMesh && !m.count)) continue; used.add(k); if (waited() === 'world') { drawOnce(m, rt); if (performance.now() - t > 40) t = await breath('world'); } else { await breath('world'); await useOnce(m, rt); }
  }
  await chipDone(60000); rt.dispose(); START.log.push(['first use', used.size]);
}
// ---------- when the library is ready, and when he goes in ----------
async function bootDone() {
  viewNote('start, version ' + RELEASE + (START.tries ? ', the last start did not finish' : ''));   lightFirst(); if (START.note) setTimeout(() => { if (!FP.on) toast(START.note, 7000); }, 1500);
  // how long does one small picture take here?
  let ms = 0; const cost = async () => { if (SAFE.on) return; START.easyCost = await farCost(new THREE.Mesh(FAR.mesh.geometry, FAR.easy)); START.easyCap = farCapOf(START.easyCost); if (!FAR.level) LK.farCap = START.easyCap; farSoon(); };
  if (later('cost', cost)) { LK.farCap = 0; LS.set('starting', null); START.tries = 0; return; }
  if (!SAFE.on) { const pr = T.pr; T.pr = Math.min(pr, 0.5); LK.outPlain = true; resize(); try { const t = performance.now(); st.yaw += 1e-4; render(); await chipDone(); ms = performance.now() - t; } finally { T.pr = pr; LK.outPlain = false; resize(); } }
  await cost();
  if (veiled()) { LK.toCanvas = true; try { STILL.dyn = ''; render(); await chipDone(); } finally { LK.toCanvas = false; } }      // the picture he will see first, once in its real size: everything it needs is on the chip then
  LS.set('starting', null); START.tries = 0; START.ms = Math.round(ms); START.quick = !SAFE.on && ms < 60;
}
// the real far view is prepared once he is inside, never behind the first screen
function farSoon() { clearTimeout(START.farT); START.farT = setTimeout(() => { if (LATER.list.length) farSoon(); else if (!FP.on && START.done) farFull(); }, 1500); }
function startGoing() { farSoon(); startMark('first pictures'); START.left = 6; START.slow = 0; START.t = 0; }      // from the front page into the library
// Every start begins with the lightest step. A quality he has chosen himself comes on once pictures in motion have been quick enough for it
LK.stillLight = () => LK.q === LKA[0]; const lightFirst = () => { START.up = LK.quality === 'Auto' || LK.quality === 'Safe' || SAFE.on ? null : { n: 0, t: 0 }; if (LK.quality === 'Auto') LK.auto.i = 0; if (LK.quality !== 'Safe' && !SAFE.on) lkApplyQ(LKA[0]); };
const farAcross = () => { const z = camera.position.z; return Math.abs(z) < railZ() || -Math.cos(st.yaw) * (z > 0 ? 1 : -1) < -0.25; };      // does he look towards the other side?
// after every picture of the game loop (play.js). How fast it goes, and what follows from that: good.js
function startWatch() {
  if (START.left > 0 && --START.left === 0) { LS.set('starting', null); START.tries = 0; if (START.note) { toast(START.note, 7000); START.note = ''; } }
  if (START.up && LK.quality !== 'Auto') { if (START.left > 0) return; const u = START.up, now = performance.now(); if (!u.t) u.t = now; if (LK.stats && LK.stats.kind === 'full') u.n++; if (!sheetOpen() && (u.n >= 30 || now - u.t > 3000)) { START.up = null; goodTrying('qual', LK.quality); lkApplyQ(LKQ[LK.quality] || LK.q); } } else START.up = null;
  goodTick();
}
window.BabelStart = START;
