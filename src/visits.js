// =====================================================================
// The visit count (server: servers/share/stats.js). A few small messages a visit, each saying what happened since the one before:
// minutes played and where, the kind of device, how the page runs, how often a part was used. No cookie, no number for the visitor
// or the visit, nothing kept on the device (but his own switch, and the owner's "do not count this device").
// "Played" = the page is seen and something was done in the last 2 minutes. One message at the start, one after the first minute and
// every 5 minutes of play, one when the page is put away. A stretch is taken out of the sums as it is sent: never twice.
// Browsers driven by a program are not counted. Only the public page counts, and with the real store only at its real address (so that no test or copy adds to the numbers).
// =====================================================================
(function () {
  const to = BUILD.kind === 'site' && BUILD.store ? BUILD.store.replace(/\/+$/, '') : '';
  const WEB = 'https://vikkitor93-coder.github.io', IDLE = 120000, USES = { book: 0, search: 1, shown: 2, hung: 3, coll: 4 };
  const asked = !!(navigator.globalPrivacyControl || navigator.doNotTrack === '1' || window.doNotTrack === '1');   // Do Not Track, Global Privacy Control
  const own = () => LS.get('noCount', false) === true;
  const robot = !!navigator.webdriver;   // a browser that a program drives is nobody's visit
  const on = () => !!to && !robot && !asked && LS.get('count', true) !== false && !own() && (!/\.workers\.dev$/.test(new URL(to).hostname) || location.origin === WEB);
  const born = Date.now();
  let played = 0, sentLen = 0, mark = 60, last = -1e9, tick = Date.now(), pinged = 0, started = false, lost = 0, frames = 0, fpsAll = 0;
  const places = [0, 0, 0, 0], uses = [0, 0, 0, 0, 0];
  let rest = 0;   // played seconds not yet sent

  const top = () => navStack[navStack.length - 1] || '';
  function place() {   // 0 library, 1 lobby, 2 reading, 3 painting, -1 elsewhere (first screen)
    const t = top();
    if (/^(paint|gif|flipSheet)/.test(t)) return 3;
    if (t === 'reader' || t === 'readSheet') return 2;
    if (LOB.on) return 1;
    return !FP.on && START.done ? 0 : -1;
  }
  function step() {
    const now = Date.now(), from = tick; tick = now;
    if (document.visibilityState !== 'visible') return;
    const d = Math.max(0, Math.min(5000, Math.min(now, last + IDLE) - from)) / 1000; if (!d) return;
    if (!on()) return;
    played += d; rest += d;
    const w = place(); if (w >= 0) places[w] += d;
    if ((w === 0 || w === 1) && fps > 0) { frames += fps * d; fpsAll += d; }
    if (played >= mark) { mark = mark < 300 ? 300 : mark + 300; while (played >= mark) mark += 300; send(); }
  }
  const lenOf = s => s < 60 ? 0 : s < 300 ? 1 : s < 1200 ? 2 : s < 3600 ? 3 : 4;
  const phone = () => { try { if (!matchMedia('(pointer:coarse)').matches) return 2; } catch (e) { return 2; } return Math.min(screen.width, screen.height) < 600 ? 0 : 1; };
  const version = () => { const d = new Date(document.lastModified); return isNaN(d) ? '' : d.toISOString().slice(0, 13).replace('T', ' ') + 'h'; };   // when the page was published
  // the whole seconds of x go out now, the rest stays for the next time
  function take(list, i) { const n = Math.floor(list[i]); list[i] -= n; return n; }
  function send() {
    if (!on()) return;
    const m = { k: 1 }, s = Math.floor(rest), now = Date.now(), len = lenOf(played);
    if (!started) Object.assign(m, { n: 1, a: Math.round((now - born) / 1000), dev: phone(), ver: version(), r: START.tries ? 1 : 0 });
    else m.a = Math.round((now - born) / 1000);
    rest -= s;
    m.s = s; m.p = places.map((x, i) => take(places, i)); m.u = uses.slice(); uses.fill(0);
    if (len > sentLen) { m.len = [sentLen, len]; sentLen = len; }
    if (pinged) m.on = Math.round((now - pinged) / 1000);
    if (m.on > 360) delete m.on;
    if (m.p[0] + m.p[1] > 0) {
      m.q = String(LS.get('quality', 'Auto'));
      m.f = typeof FAR !== 'undefined' && FAR.level > 0 ? 1 : 0;
      if (fpsAll) m.fps = Math.floor(frames / fpsAll / 10);
      frames = fpsAll = 0;
    }
    if (typeof SAFE !== 'undefined' && SAFE.lost > lost) { m.x = SAFE.lost - lost; lost = SAFE.lost; }
    started = true; pinged = now;
    try { fetch(to + '/v', { method: 'POST', body: JSON.stringify(m), keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer' }).catch(() => { }); } catch (e) { }
  }
  // put away or closed: what has not been said yet goes out now (a phone may close the page without another word)
  function away() { step(); if (!started || rest >= 1 || uses.some(x => x)) send(); }

  window.BabelVisits = {
    ev(type, data) {
      const k = type === 'find' ? 'search' : type === 'open' && data === 'reader' ? 'book' : type === 'use' ? data : '';
      if (k && on()) uses[USES[k]]++;
    },
    own, setOwn(v) { LS.set('noCount', !!v); },
    ownDevice() { if (LS.get('noCount', null) === null) LS.set('noCount', true); }   // the desk was opened here; a later "count me" stays
  };
  if (!to) return;
  const box = $('sCount'), row = $('countRow');
  if (box) {
    row.classList.remove('hidden'); box.checked = !asked && LS.get('count', true) !== false; box.disabled = asked;
    if (asked) $('countNote').classList.remove('hidden');
    box.onchange = () => { LS.set('count', box.checked); tick = Date.now(); };
  }
  for (const t of ['pointerdown', 'pointermove', 'keydown', 'keyup', 'wheel', 'touchstart', 'touchmove']) addEventListener(t, () => { if (Date.now() - last >= IDLE) { step(); tick = Date.now(); } last = Date.now(); }, { capture: true, passive: true });
  const words = frontWords; frontWords = function () { window.BabelVisits.ev('find'); return words.apply(this, arguments); };   // "Write anything" on the first screen is a search too
  setInterval(step, 1000);
  const first = () => { if (!started && document.visibilityState === 'visible') send(); };
  setTimeout(first, 1500);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') away(); else { tick = Date.now(); first(); } });
  addEventListener('pagehide', away);
})();
