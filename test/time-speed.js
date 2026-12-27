// time: the lobby's clock on real time against a pretend server, the library's own time beside it, and the setting "Speed of time"
//   tools/locked.sh node test/time-speed.js [html]        ONLY=lobby,old,speed   PICS=<dir> also writes the pictures
const { chromium } = require('./node_modules/playwright'), fs = require('fs'), path = require('path'); const HTML = process.argv[2] || path.join(__dirname, '../build/index.html'), NM = path.join(__dirname, 'node_modules'), PICS = process.env.PICS;
let bad = 0; const ok = (n, c, i) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? '  ' + JSON.stringify(i) : '')); if (!c) bad++; };
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null, part = n => !ONLY || ONLY.includes(n);
const route = r => { const u = r.request().url(); if (u.startsWith('http://app.test/')) { const h = fs.readFileSync(HTML, 'utf8'); if (!h.includes('"live": ""')) throw new Error('no place for the server address'); return r.fulfill({ body: h.replace('"live": ""', '"live": "ws://pretend.test/ws"'), contentType: 'text/html' }); } if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' }); if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' }); if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
const DAY1 = Date.UTC(2026, 11, 24);
// the pretend server, in the page: it answers "hi" with its clock and a welcome. `at`: the server's time at the moment the page asks for it
const server = a => {
  const off = a.wrong; if (off) { const now = Date.now.bind(Date); Date.now = () => now() + off; }
  window.WebSocket = class { constructor() { this.readyState = 1; setTimeout(() => this.onopen && this.onopen(), 30); }
    send(m) { if (typeof m !== 'string' || !m.startsWith('["hi"')) return; const real = Date.now() - off, now = a.at + (real - a.t0);
      const c = a.old ? { now, start: now - 100000, speed: 1 } : { now, start: a.day1 + 360 * 60000, speed: 1 / 60 };
      setTimeout(() => { for (const x of [['c', c], ['w', { id: 'x', slot: 0, key: 'k', players: [], table: [], party: [], bounds: [-600, 1180, -700, 700] }]]) this.onmessage && this.onmessage({ data: JSON.stringify(x) }); }, 30); }
    close() { this.readyState = 3; } };
};
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errs = [];
  const open = async o => {
    const ctx = await b.newContext({ viewport: { width: 360, height: 644 }, isMobile: true, hasTouch: true, timezoneId: 'UTC' }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|net::/.test(m.text())) errs.push(m.text().slice(0, 300)); });
    await p.route('**/*', route); await p.addInitScript(() => { window.__forcePR = 0.5; localStorage.setItem('babel.look2.quality', '"Low"'); localStorage.setItem('babel.look2.lobbyHint', '1'); });
    if (o.server) await p.addInitScript(server, Object.assign({ t0: Date.now(), day1: DAY1, wrong: 0 }, o.server));
    const E = (f, a) => p.evaluate(f, a), W = ms => p.waitForTimeout(ms), until = (f, ms, a) => p.waitForFunction(f, a, { timeout: ms || 60000, polling: 100 }).then(() => true, () => false);
    const read = () => E(() => ({ t: BabelTests.st.time, own: BabelTime.own(), mode: BabelTime.mode, rate: BabelTime.rate, real: BabelTime.real, day: BabelTime.day(), clock: document.getElementById('wClock').textContent, sign: document.getElementById('wDay').textContent, mark: document.getElementById('wWorld').getAttribute('aria-label'), toast: document.getElementById('toast').textContent, shown: !document.getElementById('wWorld').classList.contains('hidden'), lobby: BabelLobby.on, mp: BabelMP.MP.state, note: BabelMP.MP.note, msgs: BabelMP.MP.msgs.length }));
    const lobby = async () => { await p.goto('http://app.test/');   /* (with ?seed= the way in leads to the library) */ await until(() => window.FP && FP.ready, 180000); await E(() => document.getElementById('fpLobby').click()); await until(() => BabelLobby.on, 240000); };
    const library = async () => { await p.goto('http://app.test/?seed=7'); await p.waitForFunction(() => window.BabelTests && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 180000 }); await E(() => { window.__noRender = true; }); await W(600); };
    return { p, E, W, until, read, lobby, library, ctx };
  };
  if (part('lobby')) {
    const at = DAY1 + 86400000 + (13 * 60 + 47) * 60000 + 20000, q = await open({ server: { at, wrong: 86400000 } }); await q.lobby();
    const up = await q.until(() => BabelTime.mode === 'world', 120000); ok('joined: the shared clock is up', up, up ? undefined : await q.read());
    let c = await q.read(); ok('real time: the true time of day in UTC, day 2 is 25 December, with a device clock a day wrong', c.real && c.day === 2 && c.clock === '13:47' && c.sign === 'YEAR 000000, DAY 2' && Math.abs(c.rate - 1 / 60) < 1e-9, c);
    ok('the mark on the sign says so', c.shown && c.mark === 'Real time (UTC)', c.mark);
    await q.W(2000); c = await q.read(); ok('joining adds no line', !/shared lobby|own time/i.test(c.toast), c.toast);
    const a = await q.E(() => [performance.now(), BabelTime.now()]); await q.W(6000); const z = await q.E(() => [performance.now(), BabelTime.now()]); const per = (z[1] - a[1]) * 60 / ((z[0] - a[0]) / 1000); ok('one real second is one second on it', Math.abs(per - 1) < 0.01, per);
    const g = await q.E(() => new Promise(done => { const out = []; BabelTime.joinWorld({ now: Date.UTC(2026, 11, 26, 9, 30), start: Date.UTC(2026, 11, 24, 6), speed: 1 / 60 }, 0); out.push([0, BabelTime.hands(), BabelTests.st.time]); const t0 = performance.now(), f = () => { out.push([performance.now() - t0, BabelTime.hands(), BabelTests.st.time]); if (performance.now() - t0 < 1500) requestAnimationFrame(f); else done(out); }; setTimeout(f, 100); }));
    const first = g[0], last = g[g.length - 1]; ok('a resync glides the hands, about a second, then they show the time', Math.abs(first[1] - first[2]) > 5 && Math.abs(last[1] - last[2]) < 0.01, [first, last, g.length]);
    if (PICS) { fs.mkdirSync(PICS, { recursive: true }); await q.E(() => Object.assign(BabelLobby.LOB.me, { x: -3.2, z: 0.25, yaw: Math.PI / 2, pitch: 0.2 }));   /* before the clock on the wall */ await q.W(2500); await q.p.screenshot({ path: path.join(PICS, 'time-lobby.png') }); }
    // the library keeps one's own time; the lobby the real one
    await q.E(() => BabelTime.restore(2 * 1440 + 600)); await q.E(() => BabelLobby.lobLeave()); ok('into the library', await q.until(() => !BabelLobby.on, 300000));
    c = await q.read(); ok('the own time comes back where it stood', c.mode === 'own' && c.t >= 3480 && c.t < 3500 && !c.shown && Math.abs(c.rate - 1) < 1e-9, c);
    await q.until(() => /own time again/.test(document.getElementById('toast').textContent), 40000); c = await q.read(); ok('said in one line', /^Your own time again in the library: day 3, 10:0\d\. The shared lobby keeps real time \(UTC\)\.$/.test(c.toast), c.toast);
    const before = c.t; await q.E(() => BabelLobby.go()); ok('back in the lobby: the real clock', await q.until(() => BabelLobby.on && BabelTime.mode === 'world', 60000));
    c = await q.read(); ok('and it is the server\u2019s', c.day === 3 && c.clock.startsWith('09:3') && c.own >= before && c.own < before + 8, c);
    // a speed of one's own, chosen in the lobby: the lobby keeps real time, the library takes the choice, and back again
    await q.E(() => [...document.querySelectorAll('[data-trate]')].find(x => x.textContent === 'Fast').click()); c = await q.read(); ok('a speed chosen in the lobby leaves the lobby on real time', c.mode === 'world' && Math.abs(c.rate - 1 / 60) < 1e-9, c.rate);
    await q.E(() => BabelLobby.lobLeave()); await q.until(() => !BabelLobby.on, 60000); c = await q.read(); ok('the library takes the chosen speed', c.mode === 'own' && c.rate === 4, c.rate);
    await q.E(() => BabelLobby.go()); await q.until(() => BabelLobby.on && BabelTime.mode === 'world', 60000); c = await q.read(); ok('and the lobby is on real time again', Math.abs(c.rate - 1 / 60) < 1e-9, c.rate);
    await q.E(() => { document.getElementById('toast').textContent = ''; BabelLobby.lobLeave(); }); await q.until(() => !BabelLobby.on, 60000); await q.W(3000); c = await q.read(); ok('each line only once', !/own time again/.test(c.toast) && c.mode === 'own', c.toast);
    await q.ctx.close();
  }
  if (part('old')) {
    const q = await open({ server: { at: Date.now(), old: true } }); await q.lobby(); await q.until(() => BabelTime.mode === 'world', 40000); const c = await q.read();
    ok('the server of before: its quick clock, shown as before', !c.real && Math.abs(c.rate - 1) < 1e-9 && c.t >= 460 && c.t < 480 && c.day === 1 && c.mark === 'Shared time', c);
    await q.ctx.close();
  }
  if (part('speed')) {
    const q = await open({}); await q.library();
    const state = () => q.E(() => ({ rate: BabelTime.rate, t: BabelTests.st.time, words: document.getElementById('timeWords').textContent, on: [...document.querySelectorAll('[data-trate].on')].map(x => x.textContent), kept: localStorage.getItem('babel.look2.timeRate') }));
    let s = await state(); ok('as before by default: a game minute a second', s.rate === 1 && s.on.join() === 'Usual' && s.words === 'A day lasts 24 minutes.', s);
    const press = n => q.E(n => [...document.querySelectorAll('[data-trate]')].find(x => x.textContent === n).click(), n);
    for (const [name, rate, words] of [['Real time', 1 / 60, 'A day lasts 24 hours, as long as a real one.'], ['Slow', 0.2, 'A day lasts 2 hours.'], ['Fast', 4, 'A day lasts 6 minutes.'], ['Very fast', 24, 'A day lasts 1 minute.']]) {
      const a = await state(); await press(name); const z = await state(); ok(name + ': in words, at once, no jump of the clock', Math.abs(z.rate - rate) < 1e-9 && z.words === words && z.on.join() === name && Math.abs(z.t - a.t) <= Math.max(a.rate, z.rate) * 1.5 + 0.1, z); }
    const slide = v => q.E(v => { const e = document.getElementById('sTime'); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, v);
    await slide(1000); s = await state(); ok('the slider\u2019s end: a day in 10 seconds', Math.abs(s.rate - 144) < 1e-6 && s.words === 'A day lasts 10 seconds.', s);
    await slide(0); const a = await state(); await q.W(1500); s = await state(); ok('its start: time stands still', s.rate === 0 && s.t === a.t && s.words === 'Time stands still.', s);
    await press('Real time'); await q.library(); s = await state(); ok('kept on the device', Math.abs(s.rate - 1 / 60) < 1e-9 && s.on.join() === 'Real time', s);
    await q.E(() => { document.getElementById('bMenu').click(); document.getElementById('timeSet').scrollIntoView({ block: 'center' }); }); await q.W(900);
    if (PICS) { fs.mkdirSync(PICS, { recursive: true }); await q.p.screenshot({ path: path.join(PICS, 'time-setting.png') }); }
    const fit = await q.E(() => { const c = document.getElementById('timeSet'), r = c.getBoundingClientRect(); return { wide: c.scrollWidth <= c.clientWidth + 1, h: Math.round(r.height), px: Math.min(...[...c.querySelectorAll('button, p')].map(e => parseFloat(getComputedStyle(e).fontSize))) }; }); ok('the block fits a small screen, letters of 11 px or more', fit.wide && fit.px >= 11, fit);
    await q.E(() => { document.querySelector('#menu [data-close]').click(); BabelTests.st.paused = false; }); await press('Usual');
    // people: what a body does takes the same real seconds at every speed, and nobody runs
    const people = () => q.E(() => { const T = BabelTests, out = { v: 0, sit: [], rate: BabelTime.rate }; const k = Math.min(4, BabelTime.rate); T.teleport(T.BM.S(0), T.BM.S(0), 0, null, 600);
      for (const si of [0, 1, 2]) for (const p of T.peopleAt(0, si, 0)) { let prev = null; for (let t = 360 + 100; t < 360 + 100 + 240; t += 0.05 * k) { const x = T.npcState(p, t); if (x.s.dIn && out.sit.length < 40) out.sit.push(x.s.dIn / k); if (prev && prev.s === x.s && x.pose === 'walk') out.v = Math.max(out.v, Math.hypot(x.x - prev.x, x.z - prev.z, x.y - prev.y) / 0.05); prev = x; } }
      return { v: out.v, sit: Math.max(...out.sit), rate: out.rate }; });
    const got = [];
    for (const n of ['Usual', 'Real time', 'Slow', 'Fast']) { await press(n); const r = await people(); got.push([n, +r.v.toFixed(2), +r.sit.toFixed(1)]); }
    ok('people walk at walking pace at every speed (m a real second)', got.every(x => x[1] > 0.5 && x[1] <= 1.6), got); ok('and sit down in the same seconds', Math.max(...got.map(x => x[2])) <= 12 && Math.min(...got.map(x => x[2])) > 0.5, got);
    // days that fly: people keep a clock of their own, the light is eased
    await q.E(() => { window.__noRender = false; }); await press('Usual'); await slide(1000); await q.W(1500);
    const run = await q.E(() => new Promise(done => { const T = BabelTests, out = { days: [], step: 0, npc: [] }; let last = null, t0 = performance.now(), m0 = null; const f = () => { const d = T.lightDay; if (last != null) out.step = Math.max(out.step, Math.abs(d - last)); last = d; out.days.push(d); if (performance.now() - t0 < 12000) requestAnimationFrame(f); else done({ step: out.step, lo: Math.min(...out.days), hi: Math.max(...out.days), n: out.days.length, own: T.NPC.own != null, lag: T.NPC.own }); }; f(); }));
    ok('a day in ten seconds: the light moves in small steps, never at a stroke', run.step <= 0.045 && run.n > 3, run); ok('people keep their own slower clock then', run.own, run);
    await press('Usual'); await q.W(800); ok('and the library\u2019s again after', await q.E(() => BabelTests.NPC.own == null));
    await q.E(() => { window.__noRender = true; });
    // the shared clock in the dev tools: a chosen server date, a device clock a day wrong
    await q.E(() => { BabelTests.st.paused = true; document.getElementById('dSrvDate').value = '2027-01-02T08:15'; document.getElementById('dSrv').click(); }); let r = await q.read(); ok('dev: server time of a chosen date', r.mode === 'world' && r.real && r.day === 10 && r.clock === '08:15', r);
    await q.E(() => document.getElementById('dWrong').click()); await q.W(1200); r = await q.read(); ok('dev: the device clock a day wrong changes nothing', r.day === 10 && r.clock === '08:15', r); await q.E(() => document.getElementById('dWrong').click());
    await q.E(() => document.getElementById('poseSleep').onclick()); r = await q.read(); ok('sleeping cannot move the shared clock, and says so', r.day === 10 && /cannot be moved/.test(r.toast) && /real time \(UTC\)/.test(r.toast), r.toast);
    await q.E(() => document.getElementById('dStill').click()); await q.E(() => document.getElementById('dDay10').click()); s = await state(); ok('dev: the setting\u2019s two ends', Math.abs(s.words.length) > 0 && s.kept === '144', s.kept);
    await q.ctx.close();
  }
  ok('0 errors', !errs.length, errs.slice(0, 3)); await b.close(); console.log(bad ? bad + ' FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(2); });
