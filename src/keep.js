// =====================================================================
// The game kept on the device, the page's side (only in the public page: build.py --site). It stands before everything else, so that it also works when the game itself does not.
//   load(first, art)   fetches the parts of the game, once the first screen is up: the engine and the game, then its pictures. BabelKeep.art: a promise for these
//   check()            asks for version.json ({ v: version, no: its number, keep: false = the emergency switch }). A newer version is fetched behind the page (sw.js) and offered (keep-app.js)
//   drop()             takes the store and the service worker away: the page loads from the net again, as it always did
// Where a browser has none of this (old ones, some private windows, an address without https) the page loads as it always did, and nothing here says a word.
// =====================================================================
window.BabelKeep = (function () {
  'use strict';
  const B = window.BABEL_BUILD || {}, NAME = 'babel-keep-', CARRY = 'babel.carry', AGAIN = 'babel.again', OFF = BabelKeys.ls('keepOff'), BAD = BabelKeys.ls('keepBad'), MARK = './kept.json', HOUR = 36e5;
  const box = (s, k, v) => { try { const b = window[s]; if (v === undefined) return b.getItem(k); if (v === null) b.removeItem(k); else b.setItem(k, v); return true; } catch (e) { return null; } };
  let sw = null; try { sw = B.kind === 'site' && window.isSecureContext && window.top === window && window.caches && navigator.serviceWorker || null; } catch (e) { }
  const subs = [], K = { ver: B.ver || '', no: null, able: !!sw, here: false, art: null, next: null, why: '', state: '', bytes: 0, on: f => { subs.push(f); }, get off() { return !!box('localStorage', OFF); } };
  const tell = () => subs.forEach(f => { try { f(K); } catch (e) { } }), say = m => { if (window.FP && FP.say) FP.say(m); };
  // changing over to a new version: what the page before it left here (keep-app.js), for this one opening only
  { const c = box('sessionStorage', CARRY); if (c) { box('sessionStorage', CARRY, null); try { const o = JSON.parse(c); if (o && o.v === 1 && Date.now() - o.at < 6e5) K.carried = o; } catch (e) { } } }

  // ---------- the parts of the game ----------
  const part = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.async = false; s.onload = ok; s.onerror = () => no(new Error(src)); document.body.appendChild(s); });
  const wait = ms => new Promise(r => setTimeout(r, ms)), painted = () => Promise.race([new Promise(r => { try { new PerformanceObserver(r).observe({ type: 'paint', buffered: true }); } catch (e) { setTimeout(r, 50); } }), wait(document.hidden ? 0 : 700)]);      // the first screen is on the screen before the game is read in, or has had its time
  async function again(src) { for (const ms of [0, 1500, 5000, 15000]) { if (ms) await wait(ms); try { await part(src); return true; } catch (e) { } } return false; }
  let parts = [];
  K.load = (first, art) => {
    parts = first; let there; K.art = new Promise(r => { there = r; });
    for (const src of first) { const l = document.createElement('link'); l.rel = 'preload'; l.as = 'script'; l.href = src; document.head.appendChild(l); }
    painted().then(() => Promise.allSettled(first.map(part))).then(async l => {
      const lost = l.find(x => x.reason); if (!K.game) { mend(lost ? lost.reason : 'the game did not start'); return; }      // K.game: set by the last line of the game's own script (app.js), so a part that came broken shows as well
      box('sessionStorage', AGAIN, null); K.up = true; again(art).then(ok => { K.here = true; there(ok); if (!controlled()) setTimeout(check, 4000); }); if (controlled()) setTimeout(check, 400); });      // the first time only when everything is here: he does not wait for the store
  };
  const controlled = () => !!(sw && sw.controller);
  // a part did not come, or came broken: once more from the net, without the store. If that does not help or there is no net, the first screen stays, and says so
  async function mend(err) {
    K.why = String(err && err.message || err); const n = +box('sessionStorage', AGAIN) || 0, j = await ask();
    if (j !== false && n < 2 && box('sessionStorage', AGAIN, String(n + 1))) {
      await drop(); await Promise.all(parts.map(f => fetch(f, { cache: 'reload' }).catch(() => { })));      // past the browser's own cache, which may hold the broken one
      location.reload(); return;
    }
    if (window.FP && FP.placeDown) FP.placeDown(); say('Part of the game did not come. Check the connection.'); const b = document.createElement('button'); b.type = 'button'; b.id = 'keepAgain'; b.textContent = 'Try again'; b.onclick = () => { box('sessionStorage', AGAIN, null); location.reload(); };
    b.style.cssText = 'position:fixed;z-index:70;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 16px);transform:translateX(-50%);min-height:52px;padding:0 26px;font-size:18px'; document.body.appendChild(b);
  }

  // ---------- the store ----------
  const reg = async () => { const r = sw && await sw.getRegistration('./'); return r && r.scope === new URL('./', location.href).href ? r : null; };
  // what is known of a whole store on this device: { v, no, bytes }
  async function kept(v) { try { if (!sw || !await caches.has(NAME + v)) return null; const r = await (await caches.open(NAME + v)).match(MARK); return r ? await r.json() : null; } catch (e) { return null; } }
  async function drop() {
    try { const r = await reg(); if (r) await r.unregister(); } catch (e) { }
    try { for (const k of await caches.keys()) if (k.startsWith(NAME)) await caches.delete(k); } catch (e) { }
    K.bytes = 0; K.state = ''; tell();
  }
  // null: nothing sensible there; false: no net
  async function ask() { const c = new AbortController(), t = setTimeout(() => c.abort(), 5000); try { const r = await fetch('version.json', { cache: 'no-store', signal: c.signal }); if (!r.ok) return null; const j = await r.json(); return j && typeof j.v === 'string' ? j : null; } catch (e) { return e instanceof SyntaxError ? null : false; } finally { clearTimeout(t); } }
  const settled = w => Promise.race([wait(18e4), new Promise(r => { const f = () => { if (/^(activated|redundant)$/.test(w.state)) { w.removeEventListener('statechange', f); r(w.state); } }; w.addEventListener('statechange', f); f(); })]);      // it may take long on a slow line, but not for ever
  let busy = null;
  function check() { return busy || (busy = look().catch(e => { K.why = String(e && e.message || e); }).then(() => { busy = null; K.state = ''; K.at = Date.now(); tell(); })); }
  async function look() {
    if (!sw) return; const j = await ask(); if (!j) { const m = await kept(K.ver); K.bytes = m ? m.bytes : 0; return; }
    if (j.keep === false) { const was = controlled() || !!await reg(); await drop(); if (was && j.v !== K.ver) newer(j.v); return; }      // the emergency switch
    if (K.off) { await drop(); return; }
    // a device that had no room twice is left alone for three days, or every visit would fetch all of it for nothing
    let b = null; try { b = JSON.parse(box('localStorage', BAD)); } catch (e) { } const before = await kept(K.ver); if (before) K.no = before.no; if (!before && b && b.n > 1 && Date.now() - b.at < 72 * HOUR) { K.why = 'no room'; if (K.no != null && j.no > K.no) newer(j.v); return; }
    let r = await reg(), m = await kept(j.v); if (!r) { K.state = 'coming'; tell(); r = await sw.register('sw.js', { updateViaCache: 'none' }); if (!r) return; } else if (!m) await r.update();
    const w = r.installing || r.waiting; if (w && !m) { K.state = 'coming'; tell(); await settled(w); } K.state = ''; if (K.off) { await drop(); return; } m = await kept(j.v); const mine = await kept(K.ver);
    if (m) { box('localStorage', BAD, null); K.bytes = m.bytes; if (j.v !== K.ver && !(K.no > m.no)) newer(j.v); return; } K.bytes = mine ? mine.bytes : 0;
    // it could not be kept. A device that cannot take the new version in for a day must not stay on the old one: then the store goes, and the page comes from the net again
    b = b && (b.v === j.v || !mine && Date.now() - b.at < 72 * HOUR) ? b : { v: j.v, at: Date.now(), n: 0 }; b.n++; box('localStorage', BAD, JSON.stringify(b)); K.why = 'could not be kept'; if (!mine && K.no != null && j.no > K.no) { newer(j.v); return; }      // there was too little room and the old one had to go: the next opening comes from the net
    if (mine && b.n > 2 && Date.now() - b.at > 24 * HOUR) { box('localStorage', BAD, null); await drop(); newer(j.v); }      // whatever its number says: what has been out there for a day is what counts
  }
  function newer(v) { if (K.next === v) return; K.next = v; tell(); }
  K.set = async on => { box('localStorage', OFF, on ? null : 'true'); box('localStorage', BAD, null); if (busy) await busy; if (on) await check(); else await drop(); tell(); };      // a check that is just going on ends first, or it would bring back what he takes away
  Object.assign(K, { check, drop, kept, controlled, carry: o => !!box('sessionStorage', CARRY, JSON.stringify(o)) });
  if (sw) { document.addEventListener('visibilitychange', () => { if (!document.hidden && K.up && Date.now() - (K.at || 0) > HOUR / 2) check(); }); setInterval(() => { if (!document.hidden && K.up) check(); }, 2 * HOUR); if (/[?&]fresh\b/.test(location.search)) drop(); }
  return K;
})();
