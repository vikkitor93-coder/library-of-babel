// ---------- ready behind the door ----------
// While he looks at the first screen, what he will want next is made behind it: first where the way in leads (the library or the lobby), then the other one. A tap then opens it at once.
// THE RULE. It used to be that nothing in 3D is built while the first screen is up. Now:
//  1. The first screen comes first. Nothing of the 3D view is touched before it stands and answers (FP.ready) and has been left alone for a moment.
//  2. It stays smooth: everything is made in small pieces, with a breath after each, and they get out of the way while he taps, types or scrolls. A page that is put away waits altogether.
//  3. Nothing is made ahead where that is not wanted or not wise (aheadNot): the device saves data or battery, has little memory, he came for a book from a link, the last start broke off, he uses Safe,
//     or making things ahead once hung this device or lost its picture (kept on the device as 'aheadNo'). Then the way in works as it always did: things are made when he goes there.
//  4. When both are there, it is over: nothing is drawn or worked out behind the first screen from then on. The real far view, which can hang a device, is never tried there.
//  5. What he waits for goes first and in long pieces; the other one stands still meanwhile (breath). Nothing that has been made is made twice.
const AHEAD = { state: '', why: null, job: '', t: {}, t0: 0, marked: false, on: !/[?&]ahead=0/.test(location.search), worst: 0, slow: [], link: !!(window.BabelShare && BabelShare.pending || $('shNote')) };
const PACE = { busy: -1e9, tap: -1e9, lost: 0, n: 0, held: 0, gap: 16, gaps: [16, 16, 16, 16] };      // busy: when something last moved under his hand, tap: when he last tapped or typed. lost: how often the chip has dropped the picture. gap: how long one picture takes at the moment, ms (the quickest of the last four: one that stood still does not count)
for (const k of ['pointerdown', 'keydown', 'pointermove', 'touchmove', 'wheel', 'scroll']) window.addEventListener(k, () => { PACE.busy = performance.now(); if (/down/.test(k)) PACE.tap = PACE.busy; }, { capture: true, passive: true });
const LOSTPIC = new Error('the picture was lost while it was being built'), nap = ms => new Promise(r => setTimeout(r, ms));
const veiled = () => FP.on && !LOB.on && !LOB.opening;      // nothing of the 3D view can be seen
const waited = () => LOB.opening ? 'lobby' : START.want && !START.done && !FP.on ? 'world' : '';      // what somebody is waiting for right now
const pieceMs = job => waited() === job ? 40 : veiled() ? (performance.now() - PACE.busy < 700 ? 5 : 12) : LOB.leaving ? 24 : Math.max(10, Math.min(60, PACE.gap * 0.4));      // so many ms of work before the next breath. Inside: a part of what a picture takes, or where pictures take long the rest would never be done
// after the next picture, and how long that took
async function framePause() { const t = performance.now(); await startPause(); PACE.gaps.push(performance.now() - t); PACE.gaps.shift(); PACE.gap = Math.min(...PACE.gaps); }
const nextTask = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
const whenIdle = () => new Promise(r => { if (window.requestIdleCallback) requestIdleCallback(r, { timeout: performance.now() - PACE.busy < 700 ? 40 : 150 }); else setTimeout(r, 16); });
// the breath between two pieces of work on 'world' (the library) or 'lobby'. It ends when that work may go on
async function breath(job) {
  const lost = PACE.lost; PACE.n++;
  for (;;) {
    aheadMarks(); const w = waited(), b = veiled(); if (PACE.lost !== lost) throw LOSTPIC; /*@dev*/ if (window.__hold === job) { await nap(40); continue; } /*@/dev*/      // __hold: a test wants to see what it is like meanwhile
    if (w === job) { if (PACE.n % 3 && !document.hidden) await nextTask(); else await startPause(); break; }
    if (w || job === 'lobby' && !b || b && (document.hidden || performance.now() - PACE.tap < 120 && ++PACE.held < 12)) { await nap(w ? 60 : document.hidden ? 400 : !b ? 100 : 40); continue; }
    PACE.held = 0; if (b) await whenIdle(); else await framePause(); if (waited() && waited() !== job) continue; break;
  }
  if (PACE.lost !== lost) throw LOSTPIC; return performance.now();
}
// steps of a generator, pieces as long as they may be. each: what to do with a step that asks for something (bootWorld). what: a name for the notes on slow steps (dev)
async function inPieces(gen, job, each, what) {
  let t = performance.now(), r, n = 0; for (;;) { n++;
    const a = performance.now(), was = scene3; if (job === 'world') scene3 = true; try { r = gen.next(); } finally { if (job === 'world') scene3 = was; } const b = performance.now();      // outside the steps the rest of the game sees no 3D view (scene3), as before it was built
    /*@dev*/ if (b - a > 15) AHEAD.slow.push([Math.round(a), Math.round(b - a), what || START.step, n]); /*@/dev*/ if (veiled() && b - a > AHEAD.worst) { AHEAD.worst = Math.round(b - a); AHEAD.worstAt = job + ' ' + (START.steps || 0); } if (job === 'world') { START.steps = (START.steps || 0) + 1; if (b - a > (START.worst || 0)) { START.worst = Math.round(b - a); START.worstAt = START.steps; } }
    if (r.done) return r.value; if (r.value === 'wait') t = await breath(job); else if (r.value && each) { await each(r.value); t = performance.now(); } if (performance.now() - t > pieceMs(job)) t = await breath(job);
  }
}
// ---------- the mark ----------
// Whoever opens the page and does not go in must not find his next start called broken off. So what is made behind the first screen has a mark of its own (LS 'ahead'): a page that is put away, closed or
// finished takes it back; one that hung cannot, and the next start knows it. The moment he goes in, the ordinary mark (LS 'starting') takes over: that one makes the next start a careful one
function aheadMarks() {
  const b = AHEAD.state === 'run' && veiled() && !document.hidden; if (b === AHEAD.marked) return; AHEAD.marked = b; clearInterval(AHEAD.iv);
  if (b) { aheadStep(); if (START.busy && !START.done) LS.set('starting', null); AHEAD.beat = performance.now(); AHEAD.iv = setInterval(aheadBeat, 500); } else { LS.set('ahead', null); if (START.busy && !START.done && START.step && !document.hidden) startMark(START.step); }
}
const aheadStep = () => LS.set('ahead', { at: Date.now(), job: AHEAD.job, step: START.step || '' });
function aheadBeat() { const n = performance.now(); if (n - AHEAD.beat > 8000) { safeLog('making things ready behind the first screen held the page up for ' + Math.round((n - AHEAD.beat) / 1000) + ' s'); LS.set('aheadNo', { why: 'stood', at: Date.now(), step: AHEAD.job + ', ' + START.step }); } AHEAD.beat = n; }
const aheadHide = () => { if (AHEAD.marked) { AHEAD.marked = false; clearInterval(AHEAD.iv); LS.set('ahead', null); } };
window.addEventListener('pagehide', aheadHide); document.addEventListener('visibilitychange', () => { if (document.hidden) aheadHide(); });
{ const m = LS.get('ahead', null); if (m) { LS.set('ahead', null); LS.set('aheadNo', { why: 'hung', at: Date.now(), step: m.job + ', ' + m.step }); } }      // for good: only the dev tools forget it
// ---------- may it? ----------
const PLUG = { low: false, p: null };      // the battery, if the browser tells: under a fifth and not being charged
if (navigator.getBattery) PLUG.p = navigator.getBattery().then(b => { const f = () => { PLUG.low = !b.charging && b.level <= 0.2; }; f(); b.addEventListener('levelchange', f); b.addEventListener('chargingchange', f); }).catch(() => { });
function aheadNot(job) { // '' or why nothing is made ahead
  const no = LS.get('aheadNo', null), c = navigator.connection, mem = navigator.deviceMemory;
  if (!AHEAD.on || window.__noAhead) return 'off'; if (no) return no.why; if (START.tries) return 'broken off'; if (LK.quality === 'Safe' || SAFE.on || START.as === 'Safe' || LS.get('quality', 'Auto') === 'Safe' || /[?&]safe=1/.test(location.search)) return 'safe';
  if (c && c.saveData || window.matchMedia && matchMedia('(prefers-reduced-data: reduce)').matches) return 'data'; if (PLUG.low) return 'battery'; if (mem && (mem < 2 || mem < 4 && job && job !== aheadFirst())) return 'memory';
  if (AHEAD.link && !START.went) return 'link'; return '';      // went: he has been inside since the page was opened
}
const aheadFirst = () => FP.goal === 'lobby' ? 'lobby' : 'world';
// ---------- making it ----------
const JOBS = { world: { there: () => START.done && !LATER.list.length, bad: () => START.failed, make: async () => { await worldGo(true); if (START.done) await laterRun(); } }, lobby: { there: () => LOB.built, bad: () => LOB.failed || !!window.__noLobby, make: () => lobReady() } };
async function aheadGo() { // called when the first screen has the game behind it, and whenever he comes back to it
  if (AHEAD.state === 'run') return; if (PLUG.p) await Promise.race([PLUG.p, nap(1000)]); if (AHEAD.state === 'run') return; AHEAD.why = aheadNot(); if (AHEAD.why) { AHEAD.state = 'no'; return; }
  if (Object.values(JOBS).every(j => j.there() || j.bad())) { AHEAD.state = 'done'; return; }
  AHEAD.state = 'run'; AHEAD.t0 = performance.now(); const lost = PACE.lost;
  try {
    LK.load(); await nap(350);
    // The lobby's shapes, light and letters first, where he may well go there (who has never been inside): the page that is out has made them by the time he reads on, and the door may not be slower than there
    if (!START.been && aheadFirst() !== 'lobby' && !LOB.failed && !window.__noLobby && !aheadNot('lobby')) { AHEAD.job = 'lobby'; await lobPrep(); }
    for (const job of aheadFirst() === 'lobby' ? ['lobby', 'world'] : ['world', 'lobby']) {
      const J = JOBS[job]; if (J.there() || J.bad() || aheadNot(job)) continue; AHEAD.job = job;
      while (!veiled() || document.hidden) { if (!FP.on) return; await nap(300); }      // he has gone in meanwhile: this goes on when he comes back
      const at = performance.now(); if (job === 'world') await breath(job); await J.make(); if (J.there()) AHEAD.t[job] = [Math.round(at - AHEAD.t0), Math.round(performance.now() - AHEAD.t0)];
    }
  } catch (e) { if (e !== LOSTPIC) safeLog('ahead: ' + e.message); }
  finally { AHEAD.state = 'done'; aheadMarks(); if (Object.values(JOBS).some(j => !j.there() && !j.bad()) || PACE.lost !== lost) AHEAD.state = 'part'; }
}
// the chip dropped the picture (safe.js). While things are made behind the first screen, or lie there ready before he has been inside, that counts: not again on this device
function aheadLost(seen) { PACE.lost++; ASK.out.clear(); for (const b of ASK.q.splice(0)) b.rej(LOSTPIC); if ((AHEAD.state === 'run' || AHEAD.t.world && !START.went) && veiled() && seen) { AHEAD.why = 'lost'; LS.set('aheadNo', { why: 'lost', at: Date.now(), step: AHEAD.job + ', ' + (START.step || '') }); } }
window.BabelAhead = AHEAD;
/*@dev*/
(function () { // dev: what was made ready behind the first screen, when, and which steps took long; and to let the device try again after a hang or a lost picture
  const ref = typeof document !== 'undefined' && document.getElementById('dNpcFreeze'); if (!ref) return; const row = document.createElement('div'); row.className = 'row'; row.innerHTML = '<button type="button" id="dAhead">Ready ahead: what happened</button><button type="button" id="dAheadNew">Forget why it was left out</button><button type="button" id="dAheadOff">Leave it out now (reloads)</button>'; ref.parentNode.parentNode.appendChild(row);
  const $$ = id => document.getElementById(id), sec = v => (v / 1000).toFixed(v < 995 ? 2 : 1) + ' s';
  $$('dAhead').onclick = () => showOut(JSON.stringify({ state: AHEAD.state, 'left out because': AHEAD.why || undefined, kept: LS.get('aheadNo', null) || undefined, 'library ready from, to': AHEAD.t.world && AHEAD.t.world.map(sec), 'lobby ready from, to': AHEAD.t.lobby && AHEAD.t.lobby.map(sec), 'longest step behind the first screen, ms': [AHEAD.worst, AHEAD.worstAt], 'steps over 15 ms (when, how long, what, which)': AHEAD.slow, marks: START.marks, shaders: START.log, times: LK.times }, null, 1), 'What was made ready, and when');
  $$('dAheadNew').onclick = () => { LS.set('aheadNo', null); toast('The next time the page is opened, the library is made ready ahead again.', 3500); };
  $$('dAheadOff').onclick = () => { const u = new URL(location.href); if (AHEAD.on) u.searchParams.set('ahead', '0'); else u.searchParams.delete('ahead'); location.href = u.href; };
  // The measured waits as a small line at the lower edge (a test version switches it on by itself: window.__waits): the first picture, when the first screen answers a tap, when both places are ready
  // behind it, and how long the last way took from the tap (or the door) until the other place stood there
  const b = document.createElement('button'); b.type = 'button'; b.id = 'dWaits'; b.textContent = 'Show the measured waits'; row.appendChild(b); const W = AHEAD.waits = { on: !!window.__waits || LS.get('waits', 0), tap: 0, place: '', way: '' }, box = document.createElement('div'); box.id = 'waitsLine'; box.setAttribute('aria-hidden', 'true');
  box.style.cssText = 'position:fixed;z-index:60;left:0;right:0;bottom:0;pointer-events:none;text-align:center;font:11px/1.35 Oswald,sans-serif;letter-spacing:.02em;color:#ffe9bd;background:rgba(10,8,6,.72);padding:1px 6px calc(1px + env(safe-area-inset-bottom,0px))'; const paint = () => { const e = performance.getEntriesByType('paint').find(x => x.name === 'first-contentful-paint'); return e ? e.startTime : 0; };
  window.addEventListener('click', () => { W.tap = performance.now(); }, true); const ended = () => !!$('loading') && $('loading').classList.contains('hidden') && !(parseFloat(($('lobFade') || { style: {} }).style.opacity) > 0);
  const where = () => FP.on ? 'the first screen' : LOB.on && ended() && !LOB.leaving ? 'the lobby' : START.done && !LOB.on && !LOB.opening && ended() ? 'the library' : '';
  const look = () => { if (LOB.leaving && !W.door) { W.door = 1; if (performance.now() - W.tap > 400) W.tap = performance.now(); }      // walked through the door: from then on
    const p = where(); if (p && p !== W.place) { if (W.place && p !== 'the first screen' && W.tap) W.way = 'Into ' + p + ': ' + sec(performance.now() - W.tap); W.place = p; W.door = 0; } if (W.on) requestAnimationFrame(look); };
  const draw = () => { if (!W.on) { box.remove(); return; } if (!box.parentNode) document.body.appendChild(box); const t = (k, n) => { const v = AHEAD.t[k]; return v ? n + ' ready ' + sec(AHEAD.t0 + v[1]) : AHEAD.state === 'run' ? n + ' \u2026' : ''; };
    const s = [['First picture ' + sec(paint()), 'answers a tap ' + sec(Math.max(paint(), W.answers || 0)), t('world', 'library'), t('lobby', 'lobby'), AHEAD.state === 'no' ? 'nothing made ready: ' + AHEAD.why : ''].filter(Boolean).join(' \u00b7 '), W.way].filter(Boolean).join('<br>'); if (box._html !== s) box.innerHTML = box._html = s; setTimeout(draw, 300); };
  W.answers = FP.upAt || 0; const go = () => { if (W.on) { look(); draw(); } }; b.onclick = () => { W.on = !W.on; LS.set('waits', W.on ? 1 : 0); b.classList.toggle('on', !!W.on); go(); }; b.classList.toggle('on', !!W.on); setTimeout(go, 0);
})();
/*@/dev*/
