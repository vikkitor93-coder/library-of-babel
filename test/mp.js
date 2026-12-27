// Others in the lobby (src/lobby-mp.js), against the server's own code run here (miniflare 4; nothing goes to Cloudflare).
//   HTML=<abs>/build/index.html tools/locked.sh node test/mp.js        PICS=<dir> also writes the pictures
//   LIVE_JS: the server to test against (live.js with the lobby's bounds). LIVE_OLD: the one with 10 x 10 m, as first deployed. MINIFLARE_DIR: where miniflare 4 is installed
const { chromium } = require('./node_modules/playwright'), fs = require('fs'), path = require('path'), os = require('os'), { createRequire } = require('module');
const HTML = process.env.HTML || path.join(__dirname, '../build/index.html'), NM = path.join(__dirname, 'node_modules'), PICS = process.env.PICS;
const { Miniflare } = createRequire(path.join(process.env.MINIFLARE_DIR || require('./places.js').miniflare, 'x.js'))('miniflare');
const NEW = fs.readFileSync(process.env.LIVE_JS || require('./places.js').live, 'utf8');
const OLD = process.env.LIVE_OLD ? fs.readFileSync(process.env.LIVE_OLD, 'utf8') : require('./places.js').oldLive();
const PORT = 8787 + (process.pid % 500), URL_ = 'ws://127.0.0.1:' + PORT + '/ws', dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mp-'));
// ONLY=first,two,server,old,dev runs parts (each with its own server and pages); all when left out
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null, part = n => !ONLY || ONLY.includes(n);
let fails = 0, mf = null; const ok = (n, c, i) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + n + (i != null ? '  (' + (typeof i === 'string' ? i : JSON.stringify(i)) + ')' : '')); };
const serve = async src => { mf = new Miniflare({ port: PORT, host: '127.0.0.1', modules: [{ type: 'ESModule', path: 'live.js', contents: src }], compatibilityDate: '2026-07-01', durableObjects: { LOBBY: { className: 'Lobby', useSQLite: true } }, durableObjectsPersist: path.join(dir, src === OLD ? 'old' : 'new'), bindings: { EXTRA_ORIGIN: APP } }); await mf.ready; };
const stop = async () => { if (mf) await mf.dispose(); mf = null; };
const APP = 'http://127.0.0.1:' + (PORT + 1);   // the page too: Chrome lets no page from elsewhere open a socket to this machine
const route = live => r => { const u = r.request().url(); if (u === APP + '/') { let h = fs.readFileSync(HTML, 'utf8'); if (!h.includes('"live": ""')) throw new Error('no place for the server address'); return r.fulfill({ body: h.replace('"live": ""', '"live": "' + live + '"'), contentType: 'text/html' }); } if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/build/three.min.js')), contentType: 'text/javascript' }); if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(NM, 'three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' }); if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-features=LocalNetworkAccessChecks'] });
  const errs = [], loops = [];
  const open = async (who, o) => {
    o = o || {}; const size = o.size || [360, 644], ctx = await b.newContext({ viewport: { width: size[0], height: size[1] }, timezoneId: 'UTC' }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|net::|WebSocket connection/.test(m.text())) errs.push(who + ': ' + m.text().slice(0, 200)); });
    await p.route('**/*', route(o.live == null ? URL_ : o.live)); await p.addInitScript(require('./fbloop.js')); if (o.first) await p.addInitScript(() => { sessionStorage.first = '1'; }); await p.addInitScript(() => { window.__forcePR = 0.5; localStorage.setItem('babel.look2.quality', '"Low"'); if (!sessionStorage.first) localStorage.setItem('babel.look2.lobbyHint', '1'); });
    const E = (f, a) => p.evaluate(f, a), until = (f, ms, a) => p.waitForFunction(f, a, { timeout: ms || 60000, polling: 100 }).then(() => true, () => false);
    const enter = async () => { await p.goto(APP + '/'); await until(() => window.FP && FP.ready); await E(() => document.getElementById('fpLobby').click()); await until(() => BabelLobby.on); };
    const at = (x, z, yaw, pitch) => E(a => { const L = BabelLobby.LOB; L.glide = null; Object.assign(L.me, { x: a[0], z: a[1], yaw: a[2], pitch: a[3] || 0 }); }, [x, z, yaw, pitch]);
    const others = () => E(() => [...BabelMP.MP.players.values()].map(q => ({ name: q.name, x: +q.x.toFixed(2), z: +q.z.toFixed(2), fig: !!q.fig, tag: !!q.tag && q.tag.style.display !== 'none' })));
    if (!o.noEnter) await enter(); const close = ctx.close.bind(ctx); ctx.close = async () => { try { loops.push(...await E(() => window.__loops || [])); } catch (e) { } return close(); };
    return { p, E, until, at, others, enter, ctx, wait: ms => p.waitForTimeout(ms), text: id => E(i => document.getElementById(i).textContent, id) };
  };
  const joined = n => q => q.until(n => BabelMP.MP.state === 'on' && BabelMP.MP.players.size === n, 40000, n);
  const figs = q => q.until(() => BabelMP.MP.players.size && [...BabelMP.MP.players.values()].every(x => x.fig), 240000);
  try {
    await serve(NEW);
    let A = null;
    if (part('first')) for (const [w, h, touch] of [[360, 644, true], [1280, 800, false]]) { // the first visit ever: one box of words, not two, and joining adds none
      const q = await open('first' + w, { size: [w, h], first: true }); await q.until(() => BabelMP.MP.state === 'on'); await q.wait(1500);
      const boxes = () => q.E(() => ['hint', 'toast'].filter(id => { const e = document.getElementById(id), s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.05; }));
      const now = await boxes(), said = await q.text('toast'); ok(w + ': first visit, joined: one box, the lobby\u2019s own words', now.join() === 'toast' && /walk/i.test(said), [now, said]);
      if (PICS) await q.p.screenshot({ path: path.join(PICS, 'mp-first-' + w + 'x' + h + '.png') });
      await q.wait(7000); const after = await boxes(); ok(w + ': then nothing; who is here stands in the sign at the top left', !after.length && await q.E(() => { const b = document.getElementById('mpB'), r = b.getBoundingClientRect(), w = document.getElementById('where').getBoundingClientRect(), line = document.getElementById('wSub').lastElementChild, text = document.createRange(); text.selectNodeContents(document.getElementById('wLine')); return /^1 here$/.test(b.textContent) && /only you/.test(b.getAttribute('aria-label')) && r.width >= 44 && r.height >= 44 && r.left >= w.left && r.right <= w.right + 1 && text.getBoundingClientRect().right <= r.left; }), after); await q.ctx.close();
    }
    if (part('two')) {
    A = await open('A'); ok('entering the lobby joins, without a tap', await joined(0)(A), await A.E(() => BabelMP.MP.state));
    const B = await open('B'); ok('two pages in one lobby', await joined(1)(A) && await joined(1)(B));
    ok('the button says how many are here', /2 here/.test(await A.text('mpB')) && /2 here/.test(await B.text('mpB')), await A.text('mpB'));
    ok('the clock is the server\u2019s', await A.until(() => BabelTime.mode === 'world') && await B.until(() => BabelTime.mode === 'world'));
    const t = [await A.E(() => BabelTime.now()), await B.E(() => BabelTime.now())]; ok('and the same for both', Math.abs(t[0] - t[1]) < 5, t.map(Math.round));
    await A.at(0, 5.6, 0, -0.08); await B.at(0.4, 3.4, Math.PI);
    ok('figures with names, once the library is built', await figs(A) && await figs(B), await A.others()); await A.wait(1500);
    let o = (await A.others())[0]; ok('A sees B where B stands, with a name tag', o && Math.hypot(o.x - 0.4, o.z - 3.4) < 0.1 && o.tag && /\S+ \S+/.test(o.name), o);
    const tri = await A.E(() => BabelLobby.LD.stats.tris); ok('the figure is drawn', tri > 0, tri);
    if (PICS) { fs.mkdirSync(PICS, { recursive: true }); await A.wait(2500); await A.p.screenshot({ path: path.join(PICS, 'mp-360x644.png') }); }
    // moving: B walks by the keys, A watches
    await B.at(-2, 3.4, -Math.PI / 2); await A.wait(1200); await A.E(() => { window.__trail = []; window.__tr = setInterval(() => { const q = [...BabelMP.MP.players.values()][0]; if (q) __trail.push([performance.now(), q.x, q.z, q.stride]); }, 100); });
    await B.p.keyboard.down('w'); await B.wait(2000); await B.p.keyboard.up('w'); await A.wait(1800);
    const tr = await A.E(() => (clearInterval(window.__tr), __trail)), bm = await B.E(() => [BabelLobby.LOB.me.x, BabelLobby.LOB.me.z]); o = (await A.others())[0];
    const steps = tr.slice(1).map((v, i) => Math.hypot(v[1] - tr[i][1], v[2] - tr[i][2])), moving = steps.filter(v => v > 0.01).length;
    ok('B walks, A sees it arrive at the same place', Math.hypot(o.x - bm[0], o.z - bm[1]) < 0.15 && o.x > -1.5, [o.x, o.z, bm]);
    ok('it glides, in many small steps', moving >= 6 && Math.max(...steps) < 1, [moving, +Math.max(...steps).toFixed(2)]); ok('with walking legs', tr.some(v => v[3] > 0.5));
    await B.at(9, 0, 0); ok('the gallery is within the server\u2019s room', await A.until(() => Math.abs([...BabelMP.MP.players.values()][0].x - 9) < 0.1, 15000), await A.others());
    const n0 = await A.E(() => BabelMP.MP.msgs.filter(m => m[1]).length); await A.wait(2500); ok('standing still sends nothing', await A.E(() => BabelMP.MP.msgs.filter(m => m[1]).length) - n0 <= 0);
    await B.at(0.4, 3.4, Math.PI);
    // the panel, Play alone
    await B.p.click('#mpB'); ok('the panel: join or play alone, and a name', await B.E(() => !document.getElementById('mpSheet').classList.contains('hidden') && !document.getElementById('mpNameRow').classList.contains('hidden') && document.getElementById('mpLink').classList.contains('hidden')));
    await B.p.fill('#mpNameIn', 'Test Binder'); await B.E(() => document.getElementById('mpNameIn').onchange()); ok('a new name reaches the others', await A.until(() => [...BabelMP.MP.players.values()][0].name === 'Test Binder', 10000), await A.others());
    const LK = { fig: 0, beard: 0, skin: 6, cut: 3, hair: 4, h: 0, sleeve: 1, cloth: 4, glasses: 1, more: 1 }; await B.E(l => BabelLobby.mirSet(BabelLobby.look.pack(l)), LK); const sees = () => A.E(() => { const q = [...BabelMP.MP.players.values()][0], p = q.fig && q.fig.p; return { look: q.look, open: BabelLobby.look.open(q.look), h: p && p.h, wear: p && p.wear, hair: p && p.look.hair, name: q.name, dot: q.tag && q.tag.firstChild.style.background }; });
    ok('chosen in the mirror, seen by the others: figure, hair, clothes', await A.until(() => { const q = [...BabelMP.MP.players.values()][0]; return q.fig && !q.stale && q.fig.p.wear && q.fig.p.wear.more.join() === 'scarf' && q.fig.p.h === 1.5 && q.fig.p.look.hair === 'Long'; }, 15000), await sees()); { const q = await sees(); ok('the name tag keeps the colour of the seat', !!q.dot && q.name === 'Test Binder', q); }
    { const mine = await B.E(() => { const me = JSON.parse(localStorage.getItem('babel.look2.mpMe')), p = BabelLobby.look.person(me.look, { name: me.name, id: 'me' }); return [p.seed, p.skin, p.h, p.cloth]; }), theirs = await A.E(() => { const p = [...BabelMP.MP.players.values()][0].fig.p; return [p.seed, p.skin, p.h, p.cloth]; }); ok('the others see the very face of one\u2019s own mirror', mine.join() === theirs.join(), [mine, theirs]); }
    await B.p.click('#mpAlone'); ok('Play alone: gone from the other', await A.until(() => BabelMP.MP.players.size === 0, 15000) && await A.E(() => !document.querySelector('.mpTag')));
    ok('and back on one\u2019s own clock', await B.until(() => BabelTime.mode === 'own' && BabelMP.MP.state === 'off', 5000));
    await B.enter(); await B.wait(1500); ok('the choice is remembered', await B.E(() => BabelMP.MP.state === 'off' && !BabelMP.MP.ws && localStorage.getItem('babel.look2.mpAlone') === 'true'));
    await B.p.click('#mpB'); await B.p.click('#mpJoin'); ok('Join others again', await joined(1)(B) && await joined(1)(A));
    await B.ctx.close(); ok('a page that closes leaves', await A.until(() => BabelMP.MP.players.size === 0, 40000), await A.others());
    }
    // the server restarts
    if (part('server')) {
    if (!A) { A = await open('A'); await joined(0)(A); await figs(A).catch(() => {}); }
    const C = await open('C'); await joined(1)(A); await joined(1)(C);
    await stop(); ok('the line breaks: it says it is trying again', await A.until(() => BabelMP.MP.state === 'retry', 15000), await A.E(() => BabelMP.MP.state)); await A.wait(500); await serve(NEW);
    ok('after the restart both are joined again and see each other', await joined(1)(A) && await joined(1)(C), [await A.E(() => BabelMP.MP.state), await C.E(() => BabelMP.MP.state)]);
    // gone for good
    await stop(); const lost = await A.until(() => BabelMP.MP.state === 'off', 60000); await A.wait(1000); ok('server gone: one line, and alone', lost && /on your own/.test(await A.text('toast')), await A.text('toast'));
    ok('one\u2019s own clock again, the others cleared, still walking', await A.until(() => BabelTime.mode === 'own', 5000) && await A.E(() => !BabelMP.MP.players.size && BabelLobby.on));
    await C.ctx.close(); const D = await open('D'); ok('entering with no server: says so and carries on', await D.until(() => /cannot be reached/.test(document.getElementById('toast').textContent), 40000) && await D.E(() => BabelLobby.on && BabelTime.mode === 'own'), await D.text('toast'));
    await A.ctx.close(); await D.ctx.close();
    } else if (A) await A.ctx.close();
    await stop();
    // the server as first deployed (10 x 10 m)
    if (part('old')) {
    await serve(OLD); const F = await open('F'), G = await open('G'); ok('old server: joined', await joined(1)(F) && await joined(1)(G));
    await F.at(9, 6.5, 0); await G.wait(2500); const q = (await G.others())[0]; ok('old server: a place outside its room is shown at its edge', q && Math.abs(q.x - 5) < 0.05 && Math.abs(q.z - 5) < 0.05, q); ok('old server: still joined', await F.E(() => BabelMP.MP.state === 'on'));
    await F.ctx.close(); await G.ctx.close(); await stop();
    }
    // the one-file page as it is (inside the Claude app): no server named
    if (part('server')) {
    const H = await open('H', { live: '' }); await H.p.click('#mpB'); ok('one-file page: no socket, the panel links the public page', await H.E(() => !BabelMP.MP.ws && BabelMP.MP.state === 'off' && /public page/.test(document.getElementById('mpState').textContent) && !!document.querySelector('#mpLink a[href*="github.io/library-of-babel"]') && document.getElementById('mpJoin').classList.contains('hidden'))); await H.ctx.close();
    }
    // dev: five fake players, the line's numbers
    if (part('dev')) {
    await serve(NEW); const J = await open('J', { size: [1280, 800] }), K = await open('K', { size: [1280, 800] }); await joined(1)(J); await J.at(0, 5.6, 0, -0.08); await K.at(0.5, 3.2, Math.PI); await figs(J); await J.wait(2500); if (PICS) await J.p.screenshot({ path: path.join(PICS, 'mp-1280x800.png') });
    await K.ctx.close(); await J.until(() => !BabelMP.MP.players.size, 40000); const programs = await J.E(() => (window.__progs = BabelWorld.renderer.info.programs.slice()).length); await J.E(() => { BabelMP.MP.worst = 0; document.getElementById('dMpFake').onclick(); });
    ok('dev: five fake players appear', await J.until(() => BabelMP.MP.players.size === 5 && [...BabelMP.MP.players.values()].every(x => x.fig), 120000)); const w0 = await J.others(); await J.wait(3000); const w1 = await J.others(); ok('and walk about', w0.filter((v, i) => Math.hypot(v.x - w1[i].x, v.z - w1[i].z) > 0.2).length >= 3);
    const worst = await J.E(() => Math.round(BabelMP.MP.worst)); ok('no stall over 150 ms in the others\u2019 work of a picture (five bodies built)', worst < 150, worst + ' ms');
    const more = await J.E(() => BabelWorld.renderer.info.programs.filter(q => !__progs.includes(q)).map(q => (/uGlow/.test(q.cacheKey) ? 'the lobby\u2019s: ' : 'the library\u2019s: ') + q.name + ' ' + q.cacheKey.length + ' ' + q.cacheKey.replace(/\s+/g, ' ').slice(-90))); ok('no new shader of the lobby for five more figures', !more.some(m => /^the lobby/.test(m)), [programs, more.map(m => m.slice(0, 60))]);   // (the library behind it goes on getting ready in its own time)
    if (PICS) await J.p.screenshot({ path: path.join(PICS, 'mp-fake-1280x800.png') });
    await J.E(() => document.getElementById('devbtn').classList.remove('hidden')); await J.p.click('#devbtn'); await J.wait(1500); ok('dev: the network panel', /Connected .* players 5 .* messages a minute: \d+ out, \d+ in/.test(await J.text('dNet')), await J.text('dNet'));
    await J.ctx.close();
    }
    ok('no page errors', !errs.length, errs.slice(0, 4));
    ok('no picture drawn while a shader could read it', !loops.length, loops.slice(0, 2));
  } catch (e) { ok('the run', false, e.stack); }
  await stop(); await b.close(); fs.rmSync(dir, { recursive: true, force: true }); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
