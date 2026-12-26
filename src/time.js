// ---------- the time of the library ----------
// st.time is what everything draws from, in game minutes (minute 0 = 00:00 of day 1). It has one of two sources:
//   own    the player's own time, kept with his place (app.js, 'state'). It goes on only while the game runs; teleporting leaves it alone.
//   world  one clock for everybody in the shared lobby: real time (UTC), one game minute a real minute, day 1 = 24 December 2026 (live.js of
//          babel-live). It is not counted here: the server says on joining when the clock started and how fast it goes (["c",{now,start,speed}],
//          PROTOCOL.md), and every page works the time out from that, so a device with a wrong clock agrees with everybody. It is up only in
//          the lobby: in the library the own time goes on where it stood, though one stays joined.
// For the multiplayer code and for other clocks: window.BabelTime
//   now() minutes   day() counted from 1   onChange(fn(now, mode)) once a game minute and at every switch, gives back a function that stops it
//   mode 'own'|'world'   joinWorld({now,start,speed}, rttMs) on every join and rejoin   leaveWorld()   here(inLobby) on entering and leaving it
//   rate game minutes a real second   quick (days fly: redraw and ease with care)   hands() what the dials show (they glide after joining)
const WORLD_DAWN = 360;   // the server's `start` is 06:00 of day 1 (the pages of before add this too, so the server sends it that way)
const REAL_RATE = 1 / 60, TIME_MAX = 144;   // game minutes a real second: real time; the fastest the setting goes (a day in 10 seconds)
const BabelTime = window.BabelTime = (() => {
  let mode = 'own', W = null, held = null, mult = 1, away = false, since = 0, told = '', glide = null, slid = -1e9, sayT = 0;   // held: the own time, while st.time is not it. away: in the library, the shared clock not up
  const subs = new Set(), worldNow = () => W.t0 + (performance.now() - W.at) / 1000 * W.speed * mult;   // counted by the page's stopwatch, never by the device's clock
  const now = () => (mode === 'world' ? worldNow() : st.time);
  const real = () => !!W && Math.abs(W.speed - REAL_RATE) < 1e-6;
  function hands() {   // for the dials: after joining the hands go the short way round in a second
    if (!glide) return st.time; const u = (performance.now() - glide.at) / 1000; if (u >= 1) { glide = null; return st.time; }
    const d = (((st.time - glide.from + 360) % 720) + 720) % 720 - 360; return ((glide.from + d * u * u * (3 - 2 * u)) % 1440 + 1440) % 1440;
  }
  const own = () => (held == null ? st.time : held);
  const day = () => Math.floor(now() / 1440) + 1;
  const line = t => { const d = Math.floor(t / 1440), y = Math.floor(d / 365); return (y ? 'year ' + y + ', ' : '') + 'day ' + (d % 365 + 1) + ', ' + clockStr(t); };
  function changed() { const k = mode + Math.floor(now()); if (k === told) return; told = k; subs.forEach(f => { try { f(now(), mode); } catch (e) { logError('A clock: ' + e.message); } }); }
  function show() { LK.snapTime(); if (typeof NPC !== 'undefined') NPC.dirty = true; updateHud(true); changed(); }
  function swap(m) {   // the other clock takes over. Changing clocks is not a new dawn (checkDawn): nothing is put back for it
    mode = m; if (m === 'world') { if (held == null) held = st.time; st.time = worldNow(); } else if (held != null) { st.time = held; held = null; }
    lastDay = null; $('wWorld').classList.toggle('hidden', m !== 'world'); $('wWorld').setAttribute('aria-label', real() ? 'Real time (UTC)' : 'Shared time'); $('wWorld').querySelector('title').textContent = real() ? 'Real time (UTC)' : 'Shared time';
    show();
  }
  // one line, the first time the library is entered from the shared lobby (on joining nothing is said: the sign shows the clock). Nothing stops for it
  function sayOnce(tries) {
    clearTimeout(sayT); if (LS.get('timeSaid', 0)) return;
    sayT = setTimeout(() => {
      if (mode !== 'own' || !away) return; if (document.body.classList.contains('said') || document.hidden) { if ((tries || 0) < 40) sayOnce((tries || 0) + 1); return; }
      LS.set('timeSaid', 1); toast('Your own time again in the library: ' + line(st.time) + '. The shared lobby keeps ' + (real() ? 'real time (UTC).' : 'its own clock.'), 5500);
    }, tries ? 700 : 60);
  }
  function slide(from) { if (typeof LOB === 'undefined' || !LOB.on || document.hidden || Math.abs(st.time - from) < 0.5) return; glide = { from, at: performance.now() }; slid = glide.at; }
  function enter(clock) {
    W = clock; if (away) return;
    const from = hands(); if (mode === 'world') { st.time = worldNow(); show(); } else swap('world'); slide(from);
  }
  // a phone that slept may have stopped the stopwatch: on coming back, what the device's clock says has passed beyond it is added
  document.addEventListener('visibilitychange', () => { if (document.hidden || !W) return; const lost = (Date.now() - W.date) - (performance.now() - W.at); if (lost > 30000 && lost < 43200000) { W.at -= lost; if (mode === 'world') { st.time = worldNow(); show(); } } });
  return {
    get mode() { return mode; }, now, own, day, hands,
    get rate() { return mode === 'world' && W ? W.speed * mult : T.timeScale / 60 * mult; },   // game minutes a real second
    get quick() { return this.rate > 4.001; }, get real() { return real(); },
    get gliding() { return performance.now() - slid < 1300; },
    onChange(f) { subs.add(f); return () => subs.delete(f); },
    // c = what the server sent; rttMs = from sending "hi" to getting it (half of that has passed since the server wrote its time)
    joinWorld(c, rttMs) {
      if (!c || ![c.now, c.start, c.speed].every(Number.isFinite) || c.speed < 0 || c.speed > 1000 || c.now < c.start) return false;
      const late = Math.max(0, Math.min(10000, +rttMs || 0)) / 2;
      enter({ t0: WORLD_DAWN + (c.now + late - c.start) / 1000 * c.speed, at: performance.now(), date: Date.now(), speed: c.speed }); return true;
    },
    leaveWorld() { W = null; glide = null; if (mode === 'world') swap('own'); },
    // lobby.js, on entering and on leaving the lobby
    here(inLobby) { away = !inLobby; glide = null; if (inLobby && W && mode !== 'world') swap('world'); else if (!inLobby && mode === 'world') { swap('own'); sayOnce(); } },
    // a saved state is being put back (app.js)
    restore(t) { if (held == null) st.time = t; else held = t; },
    // sleeping or waking: on to the next dawn. false: it is the world's time, and nobody can sleep it forward
    toDawn() { if (held != null) return false; st.time = (Math.floor((st.time - 360) / 1440) + 1) * 1440 + 360; return true; },
    // a step of the game (play.js)
    tick(dt) {
      if (mode === 'world') st.time = worldNow();
      else if (!st.paused) { st.time += dt * T.timeScale / 60 * mult; since += dt; if (since > 20) { since = 0; saveSoon(); } }   // now and then, in case the game is killed without a word
      changed();
    },
    /*@dev*/
    // the tools of the site author: they change what this page shows, never the server's clock
    set(t) { if (!Number.isFinite(t) || t < 0) return; if (mode === 'world') { W = Object.assign({}, W, { t0: t, at: performance.now(), date: Date.now() }); st.time = worldNow(); } else st.time = t; show(); },
    setSpeed(x) { if (W && mode === 'world') W = Object.assign({}, W, { t0: worldNow(), at: performance.now(), date: Date.now() }); mult = x; },
    get speed() { return mult; },
    standIn() { if (mode === 'world') return this.leaveWorld(); const t = Date.now(); this.joinWorld({ now: t, start: t - (11 * 1440 + 21 * 60 + 40 - WORLD_DAWN) * 1000, speed: 1 }, 0); },   // a world clock without a server: day 12, 21:40
    /*@/dev*/
  };
})();
// ---------- the setting: how fast the time goes when one plays alone ----------
const TIME_STEPS = [['Real time', REAL_RATE], ['Slow', 0.2], ['Usual', 1], ['Fast', 4], ['Very fast', 24]];
function timeWords(r) {   // how long a day lasts at r game minutes a second
  if (!(r > 0)) return 'Time stands still.'; const s = 1440 / r, n = (v, one) => { const k = v < 10 ? Math.round(v * 10) / 10 : Math.round(v); return k + ' ' + one + (k === 1 ? '' : 's'); };
  return 'A day lasts ' + (s < 59.5 ? n(s, 'second') : s < 6000 ? n(s / 60, 'minute') : s <= 172800.5 ? n(s / 3600, 'hour') : n(s / 86400, 'day')) + (Math.abs(r - REAL_RATE) < 1e-6 ? ', as long as a real one.' : '.');
}
// the slider: 0 stands still, then evenly by times from a day in ten days to a day in ten seconds
const TIME_LO = Math.log(1 / 600), TIME_SPAN = Math.log(TIME_MAX) - TIME_LO;
const timeAt = p => (p <= 0 ? 0 : Math.exp(TIME_LO + (p - 1) / 999 * TIME_SPAN)), timePos = r => (r <= 0 ? 0 : Math.max(1, Math.min(1000, Math.round(1 + (Math.log(r) - TIME_LO) / TIME_SPAN * 999))));
function timeRate(r) {   // r: game minutes a second, kept on the device; 1 is as it always was
  r = Math.max(0, Math.min(TIME_MAX, +r)); if (!Number.isFinite(r)) return; T.timeScale = r * 60; LS.set('timeRate', Math.abs(r - 1) < 1e-9 ? null : r);
  const w = LS.get('tweaks', {}); if ('timeScale' in w) { delete w.timeScale; LS.set('tweaks', w); }
  const t = $('tw_timeScale'); if (t) { t.value = T.timeScale; $('tv_timeScale').textContent = Math.round(T.timeScale * 10) / 10; }
  timeShow();
}
function timeShow() {
  const r = T.timeScale / 60; $('sTime').value = timePos(r); $('sTime').setAttribute('aria-valuetext', timeWords(r)); $('timeWords').textContent = timeWords(r) + (BabelTime.mode === 'world' ? ' The shared lobby keeps ' + (BabelTime.real ? 'real time (UTC)' : 'its own clock') + ' whatever this says.' : '');
  document.querySelectorAll('[data-trate]').forEach(b => { const on = Math.abs(+b.dataset.trate - r) < 1e-6; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
}
(function timeSetting() {
  const kept = LS.get('timeRate', null); if (Number.isFinite(kept) && kept >= 0 && kept <= TIME_MAX) T.timeScale = kept * 60;
  const d = document.createElement('div'); d.id = 'timeSet';
  d.innerHTML = '<p class="small" style="margin:14px 0 6px">Speed of time, playing alone</p><div class="row" role="group" aria-label="Speed of time" style="margin-top:0">' + TIME_STEPS.map(([n, r]) => '<button type="button" data-trate="' + r + '">' + n + '</button>').join('') + '</div><input type="range" id="sTime" min="0" max="1000" step="1" aria-label="Any speed, from standing still to a day in ten seconds" style="width:100%;margin:0;min-height:44px"><p class="small" id="timeWords" role="status" style="margin:0"></p>';
  $('sOpen').closest('.row').after(d);   // in Settings: right under "Open with"
  d.querySelectorAll('[data-trate]').forEach(b => b.onclick = () => timeRate(+b.dataset.trate));
  $('sTime').oninput = e => { const p = +e.target.value, near = TIME_STEPS.find(x => Math.abs(timePos(x[1]) - p) <= 9); timeRate(near ? near[1] : timeAt(p)); };
  document.addEventListener('input', e => { if (e.target.id === 'tw_timeScale') { LS.set('timeRate', null); setTimeout(timeShow, 0); } });   // the dev tweak of the same thing
  BabelTime.onChange((t, mode) => { if (d.dataset.mode !== mode) { d.dataset.mode = mode; timeShow(); } });
  timeShow();
})();
/*@dev*/
(function timeTools() {
  const card = $('dWorld').closest('.card'), row = document.createElement('div'); row.className = 'row';
  row.innerHTML = '<button type="button" id="dStill">Stand still</button><button type="button" id="dDay10">A day in 10 s</button><input type="datetime-local" id="dSrvDate" value="2026-12-25T21:40" aria-label="Server date and time, UTC"><button type="button" id="dSrv">Server time (UTC)</button><button type="button" id="dWrong">Device clock +1 day</button>';
  card.appendChild(row);
  $('dStill').onclick = () => { timeRate(0); toast(timeWords(0)); }; $('dDay10').onclick = () => { timeRate(TIME_MAX); toast(timeWords(TIME_MAX)); };
  $('dSrv').onclick = () => { const t = Date.parse($('dSrvDate').value + 'Z'), one = Date.UTC(2026, 11, 24); if (!(t >= one + 360 * 60000)) return toast('Choose 24 December 2026, 06:00, or later'); BabelTime.joinWorld({ now: t, start: one + 360 * 60000, speed: REAL_RATE }, 0); toast(dayStr(BabelTime.now()) + ' ' + clockStr(BabelTime.now())); };
  const dateNow = Date.now.bind(Date); let off = 0; $('dWrong').onclick = () => { off = off ? 0 : 86400000; Date.now = off ? () => dateNow() + off : dateNow; $('dWrong').classList.toggle('on', !!off); toast(off ? 'This page now thinks it is a day later' : 'The device clock is right again'); };
  const said = () => { updateHud(true); toast(dayStr(BabelTime.now()) + ' ' + clockStr(BabelTime.now())); };
  $('dSetTime').onclick = () => { const m = /^(\d\d):(\d\d)/.exec($('dTimeVal').value); if (!m) return toast('Choose a time first'); BabelTime.set((BabelTime.day() - 1) * 1440 + +m[1] * 60 + +m[2]); said(); };
  $('dSetDay').onclick = () => { const d = Math.floor(+$('dDayVal').value); if (!(d >= 1)) return toast('Type a day, 1 or later'); BabelTime.set((d - 1) * 1440 + Math.floor(BabelTime.now()) % 1440); said(); };
  document.querySelectorAll('[data-tspeed]').forEach(b => b.onclick = () => { BabelTime.setSpeed(+b.dataset.tspeed); document.querySelectorAll('[data-tspeed]').forEach(x => x.classList.toggle('on', x === b)); });
  $('dWorld').onclick = () => BabelTime.standIn();
  BabelTime.onChange((t, mode) => { $('dWorld').classList.toggle('on', mode === 'world'); $('dWorld').textContent = mode === 'world' ? 'World time (stand-in)' : 'Own time'; });
})();
/*@/dev*/
