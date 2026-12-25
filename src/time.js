// ---------- the time of the library ----------
// st.time is what everything draws from, in game minutes (minute 0 = 00:00 of day 1). It has one of two sources:
//   own    the player's own time, kept with his place (app.js, 'state'). It goes on only while the game runs; teleporting leaves it alone.
//   world  one clock for everybody in multiplayer. It is not counted here: the server says once when the clock started and how fast it goes
//          (["c",{now,start,speed}], PROTOCOL.md of babel-live), and every page works the time out from that.
// For the multiplayer code and for other clocks: window.BabelTime
//   now() minutes   day() counted from 1   onChange(fn(now, mode)) once a game minute and at every switch, gives back a function that stops it
//   mode 'own'|'world'   joinWorld({now,start,speed}, rttMs) on every join and rejoin   leaveWorld()
const WORLD_DAWN = 360;   // the world clock starts at 06:00 of day 1, as a new player's does
const BabelTime = window.BabelTime = (() => {
  let mode = 'own', W = null, held = null, mult = 1, fading = 0, seq = 0, since = 0, told = '';   // held: the own time, while st.time is not it
  const subs = new Set(), worldNow = () => W.t0 + (Date.now() - W.at) / 1000 * W.speed * mult;
  const now = () => (mode === 'world' && !fading ? worldNow() : st.time);
  const own = () => (held == null ? st.time : held);
  const day = () => Math.floor(now() / 1440) + 1;
  const line = t => { const d = Math.floor(t / 1440), y = Math.floor(d / 365); return (y ? 'year ' + y + ', ' : '') + 'day ' + (d % 365 + 1) + ', ' + clockStr(t); };
  function changed() { const k = mode + Math.floor(now()); if (k === told) return; told = k; subs.forEach(f => { try { f(now(), mode); } catch (e) { logError('A clock: ' + e.message); } }); }
  function show() { LK.snapTime(); if (typeof NPC !== 'undefined') NPC.dirty = true; updateHud(true); changed(); }
  function swap() {   // the other clock takes over. Changing clocks is not a new dawn (checkDawn): nothing is put back for it
    fading = 0;
    if (mode === 'world') st.time = worldNow(); else if (held != null) { st.time = held; held = null; }
    lastDay = null; $('wWorld').classList.toggle('hidden', mode !== 'world'); show();
  }
  function switchTo(m, words) {
    mode = m; const n = ++seq, say = () => toast(words + line(m === 'world' ? worldNow() : own()) + '.', 3500);
    const lobby = typeof LOB !== 'undefined' && LOB.on;   // there the sign shows the clock itself: a line about it would push away what is being said
    if (lobby || FP.on || !scene3 || document.hidden) { swap(); if (!lobby) say(); return; }
    fading = 1; const f = $('fade'); f.style.opacity = 1;
    setTimeout(() => { if (n !== seq) return; swap(); say(); f.style.opacity = 0; }, 240);
  }
  function enter(clock) {
    if (held == null) held = st.time; W = clock;
    if (mode === 'world') { if (!fading) { st.time = worldNow(); show(); } } else switchTo('world', 'World time: ');
  }
  return {
    get mode() { return mode; }, now, own, day,
    get rate() { return mode === 'world' && W ? W.speed * mult : T.timeScale / 60 * mult; },   // game minutes a real second
    onChange(f) { subs.add(f); return () => subs.delete(f); },
    // c = what the server sent; rttMs = from sending "hi" to getting it (half of that has passed since the server wrote its time)
    joinWorld(c, rttMs) {
      if (!c || ![c.now, c.start, c.speed].every(Number.isFinite) || c.speed < 0 || c.speed > 1000 || c.now < c.start) return false;
      const late = Math.max(0, Math.min(10000, +rttMs || 0)) / 2;
      enter({ t0: WORLD_DAWN + (c.now + late - c.start) / 1000 * c.speed, at: Date.now(), speed: c.speed }); return true;
    },
    leaveWorld() { if (mode !== 'world') return; switchTo('own', 'Your own time: '); },
    // a saved state is being put back (app.js)
    restore(t) { if (held == null) st.time = t; else held = t; },
    // sleeping or waking: on to the next dawn. false: it is the world's time, and nobody can sleep it forward
    toDawn() { if (held != null) return false; st.time = (Math.floor((st.time - 360) / 1440) + 1) * 1440 + 360; return true; },
    // a step of the game (play.js)
    tick(dt) {
      if (fading) return;
      if (mode === 'world') st.time = worldNow();
      else if (!st.paused) { st.time += dt * T.timeScale / 60 * mult; since += dt; if (since > 20) { since = 0; saveSoon(); } }   // now and then, in case the game is killed without a word
      changed();
    },
    /*@dev*/
    // the tools of the site author: they change what this page shows, never the server's clock
    set(t) { if (!Number.isFinite(t) || t < 0 || fading) return; if (mode === 'world') { W = { t0: t, at: Date.now(), speed: W.speed }; st.time = worldNow(); } else st.time = t; show(); },
    setSpeed(x) { if (W && mode === 'world') W = { t0: worldNow(), at: Date.now(), speed: W.speed }; mult = x; },
    get speed() { return mult; },
    standIn() { if (mode === 'world') return this.leaveWorld(); const t = Date.now(); this.joinWorld({ now: t, start: t - (11 * 1440 + 21 * 60 + 40 - WORLD_DAWN) * 1000, speed: 1 }, 0); },   // a world clock without a server: day 12, 21:40
    /*@/dev*/
  };
})();
/*@dev*/
(function timeTools() {
  const said = () => { updateHud(true); toast(dayStr(BabelTime.now()) + ' ' + clockStr(BabelTime.now())); };
  $('dSetTime').onclick = () => { const m = /^(\d\d):(\d\d)/.exec($('dTimeVal').value); if (!m) return toast('Choose a time first'); BabelTime.set((BabelTime.day() - 1) * 1440 + +m[1] * 60 + +m[2]); said(); };
  $('dSetDay').onclick = () => { const d = Math.floor(+$('dDayVal').value); if (!(d >= 1)) return toast('Type a day, 1 or later'); BabelTime.set((d - 1) * 1440 + Math.floor(BabelTime.now()) % 1440); said(); };
  document.querySelectorAll('[data-tspeed]').forEach(b => b.onclick = () => { BabelTime.setSpeed(+b.dataset.tspeed); document.querySelectorAll('[data-tspeed]').forEach(x => x.classList.toggle('on', x === b)); });
  $('dWorld').onclick = () => BabelTime.standIn();
  BabelTime.onChange((t, mode) => { $('dWorld').classList.toggle('on', mode === 'world'); $('dWorld').textContent = mode === 'world' ? 'World time (stand-in)' : 'Own time'; });
})();
/*@/dev*/
