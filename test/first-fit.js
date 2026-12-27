// The first screen fits every screen: nothing to scroll, nothing cut, nothing on top of something else, text and buttons big enough.
//   tools/locked.sh node test/first-fit.js [html]      (SHOTS=dir keeps pictures of PICS; ONLY=360x640,... runs some sizes; V=1 says every size)
const { chromium } = require('./node_modules/playwright'), fs = require('fs'), path = require('path'), HTML = process.argv[2] || process.env.HTML || path.join(__dirname, '../build/index.html'), SHOTS = process.env.SHOTS, ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
let fails = 0; const ok = (n, c, i) => { if (!c) fails++; if (!c || process.env.V) console.log((c ? 'PASS ' : 'FAIL ') + n + (i != null ? '  (' + (typeof i === 'string' ? i : JSON.stringify(i)) + ')' : '')); };
// [width, height, ratio, touch, { text: Android's larger text, safe: [top, right, bottom, left] of a notch }]
const S = [[320, 480], [320, 568], [360, 560], [360, 640], [360, 740], [390, 844], [412, 915], [480, 320, 2], [568, 320], [640, 360], [740, 360], [844, 390], [915, 412], [600, 960], [768, 1024], [800, 1280],
  [1024, 600, 1, false], [1280, 800, 1, false], [1366, 768, 1, false], [876, 1400], [1400, 876], [1920, 1080, 1, false], [2560, 1080, 1, false], [3840, 2160, 1, false], [300, 300, 1, false], [360, 370],
  // the browser's bars shown (the page is lower than the screen), the keyboard open, page zoom 150 %
  [412, 786], [360, 584], [915, 354], [412, 480], [240, 427], [275, 610], [911, 512, 1, false], [568, 213, 2, true, { low: true }],
  [412, 915, 2, true, { safe: [44, 0, 24, 0] }], [915, 412, 2, true, { safe: [0, 44, 16, 44] }], [320, 568, 2, true, { safe: [30, 0, 20, 0] }],
  [360, 640, 2, true, { text: 1.3 }], [412, 915, 2, true, { text: 1.3 }], [320, 480, 2, true, { text: 1.3 }], [915, 412, 2, true, { text: 1.3 }], [412, 915, 2, true, { text: 2 }], [360, 640, 2, true, { text: 2 }], [800, 1280, 2, true, { text: 2 }], [915, 412, 2, true, { text: 2 }], [1366, 768, 1, false, { text: 2 }]];
const name = s => s[0] + 'x' + s[1] + (s[4] && s[4].text ? ' text ' + s[4].text * 100 + '%' : '') + (s[4] && s[4].safe ? ' notch' : '');
const PICS = ['300x300', '320x480', '360x640', '412x915', '480x320', '915x412', '800x1280', '1024x600', '1366x768', '2560x1080', '3840x2160', '412x915 text 200%', '360x640 text 130%', '240x427'];
const route = async r => { const u = r.request().url(); if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' }); if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' }); if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
// Android's larger text: every letter size times k, the boxes stay. #loading first: its em decides which layout is up, and only then are the other sizes read
const bigger = k => { if (k === 1) return; const root = document.getElementById('loading'), base = parseFloat(getComputedStyle(root).fontSize) * k; root._fs = root.style.fontSize; root.style.setProperty('font-size', base + 'px', 'important');
  const els = [...root.querySelectorAll('*')], to = els.map(e => parseFloat(getComputedStyle(e).fontSize)); els.forEach((e, i) => { e._fs = e.style.fontSize; if (Math.abs(to[i] - base) > 0.01) e.style.setProperty('font-size', to[i] * k + 'px', 'important'); }); };
const look = ([min, tap]) => {
  const fh = document.getElementById('fh'), W = innerWidth, H = document.getElementById('loading').getBoundingClientRect().height, bad = [], seen = e => { const s = getComputedStyle(e); if (s.visibility === 'hidden' || s.display === 'none') return false; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
  const tag = e => e.id || e.tagName.toLowerCase() + ' "' + e.textContent.trim().slice(0, 18) + '"', pic = e => !!e.closest('.fpic,#fhShot') && !e.matches('.fpic,#fhShot'), px = n => Math.round(n);
  for (const e of [document.documentElement, document.body, document.getElementById('loading'), fh, ...fh.querySelectorAll('*')]) {   // nothing to scroll
    if (e.matches('.fpic,#fhShot,img,svg,svg *,option,select,input,.sr,#fpFill,#fpInT,#fpInS,.ftxt b,.ftxt small') || pic(e) || e.id === 'loading' || e.getBoundingClientRect().width < 3) continue;   // the view lies in #loading, larger than it; a label that is only read out is one pixel
    if (e !== document.documentElement && getComputedStyle(e).overflow === 'visible') continue;   // a box that lets things stick out cannot scroll: what sticks out is looked for below
    const over = e.scrollHeight - e.clientHeight, room = Math.max(1, 0.15 * Math.max(...[e, ...e.querySelectorAll('b,button,input,#fpInT')].map(c => parseFloat(getComputedStyle(c).fontSize))));   // a line box of large letters reaches a little past its box, with nothing of the letters in it
    if (over > room && e.clientHeight) bad.push(tag(e) + ' holds ' + over + ' px too much in height');
    if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth) bad.push(tag(e) + ' holds ' + (e.scrollWidth - e.clientWidth) + ' px too much in width');
  }
  // the title, each card, button and line of text: wholly inside the screen and inside its own button, apart from each other, big enough
  const things = [...fh.querySelectorAll('h1,#fhTop p,#fpIn,.fcard,#fhText,#fhGo,#fhFound,#fhNav button,#fhOpen,#fhWith,#fhWrite label,#fpInT,#fpInS,.fsign b,.fsign small,.ftxt b,.ftxt small')].filter(e => seen(e) && !e.closest('.sr') && !(e.matches('#fhWrite label') && e.getBoundingClientRect().width < 3));
  for (const e of things) {
    const r = e.getBoundingClientRect(); if (r.left < -0.6 || r.right > W + 0.6 || r.top < -0.6 || r.bottom > H + 0.6) bad.push(tag(e) + ' is cut: ' + [r.left, r.top, r.right, r.bottom].map(px));
    const host = e.parentElement.closest('button,#fhOpen'); if (host) { const q = host.getBoundingClientRect(); if (r.left < q.left - 0.6 || r.right > q.right + 0.6 || r.top < q.top - 0.6 || r.bottom > q.bottom + 0.6) bad.push(tag(e) + ' sticks out of ' + tag(host)); }
    if (e.matches('button,#fhText,#fhWith,#fhOpen')) { if (r.height < tap - 0.6 || r.width < tap - 0.6) bad.push(tag(e) + ' is small to tap: ' + px(r.width) + 'x' + px(r.height)); }
    if (e.matches('h1,p,label,b,small,#fpInT,#fhOpen,#fhNav button,#fhGo,#fhText,#fhWith')) { const f = parseFloat(getComputedStyle(e).fontSize) * (e.currentCSSZoom || 1);   /* as seen: a large screen is zoomed */ if (f < min - 0.05) bad.push(tag(e) + ' letters of ' + f.toFixed(1) + ' px'); }
  }
  for (const [i, a] of things.entries()) for (const b of things.slice(i + 1)) { if (a.contains(b) || b.contains(a)) continue; const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(), x = Math.min(p.right, q.right) - Math.max(p.left, q.left), y = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top); if (x > 1 && y > 1) bad.push(tag(a) + ' lies on ' + tag(b) + ' (' + px(x) + 'x' + px(y) + ')'); }
  for (const id of ['fpIn', 'fpLobby', 'fpBooks', 'fhText', 'fhGo', 'fpMap', 'fhGal', 'fhAdd', 'fhWith']) if (!seen(document.getElementById(id))) bad.push(id + ' is gone');
  for (const s of ['#fpInT', '#fpLobby b', '#fpBooks b', '#fhTop h1']) { const e = fh.querySelector(s); if (!seen(e)) bad.push(s + ' is gone'); }
  // a large screen: the group grows with it, it does not stand small in the middle
  if (W >= 1800 && H >= 1000) { const a = { left: Math.min(...(document.getElementById('loading').classList.contains('back') ? ['fpLobby', 'fpIn'] : ['fpLobby']).map(i => document.getElementById(i)).filter(e => e.offsetWidth).map(e => e.getBoundingClientRect().left)) },   // coming back the picture of the last place stands first
      z = document.getElementById('fhWrite').getBoundingClientRect(), share = (z.right - a.left) / W; if (share < 0.62) bad.push('the group is only ' + px(share * 100) + ' % of the width'); }
  return bad;
};
// how much of a card its label leaves to the picture, in per cent: the two cards, and the way back with the picture of the last place
const LEAST = 58, shares = () => { const out = {}; for (const [id, l] of [['fpLobby', '.fsign'], ['fpBooks', '.fsign'], ['fpIn', '#fhSign']]) { const c = document.getElementById(id), s = c.querySelector(l); if (id === 'fpIn' && !document.getElementById('loading').classList.contains('back')) continue;
  const a = c.getBoundingClientRect(), r = s.getBoundingClientRect(); out[id] = Math.round((1 - Math.min(r.height, a.height) / a.height) * 100); const lines = [...s.querySelectorAll('b,small')].filter(e => e.offsetWidth).map(e => { const g = document.createRange(); g.selectNodeContents(e); return new Set([...g.getClientRects()].filter(x => x.width > 0).map(x => Math.round(x.bottom))).size; }); if (id !== 'fpIn' && Math.max(...lines) > 1) out[id + ' lines'] = lines; } return out; };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errs = [], table = [], why = [], scrolls = [], scrolled = [];
  for (const touch of [true, false]) {
    const c = await b.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, isMobile: touch, hasTouch: touch, timezoneId: 'UTC' }), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.route('**/*', route);
    await p.addInitScript(() => { window.__forcePR = 0.5; localStorage.setItem('babel.look2.quality', '"Low"'); }); await p.goto('http://app.test/'); await p.waitForFunction(() => window.FP && FP.ready, null, { timeout: 150000 });
    await p.addStyleTag({ content: '*{animation:none!important;transition:none!important}' });
    for (const back of [false, true]) {
      // coming back: a picture and a long place; then also a book that visitors sent, with a long title
      await p.evaluate(back => { if (!back) return; const c = document.createElement('canvas'); c.width = 300; c.height = 220; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 300, 220); gr.addColorStop(0, '#d9b07c'); gr.addColorStop(1, '#2f3444'); g.fillStyle = gr; g.fillRect(0, 0, 300, 220); FP.isBack = true; FP.last = { pic: c.toDataURL(), lob: false, line: 'Floor +8.1234\u00d710<sup>1834097</sup>. Year 12, day 364, 23:59' }; FP.setIn('Go on where you were', FP.last.line);
        window.BabelFound = window.BabelFound || {}; BabelFound.entries = () => [{ title: 'A very long title of a book that somebody sent in' }]; BabelFound.list = () => [{}]; FP.home(); }, back);
      for (const s of S) {
        const [w, h, dpr = 2, t = true, o = {}] = s, n = name(s) + (back ? ' back' : ''); if (t !== touch || ONLY && !ONLY.includes(name(s))) continue;
        await p.evaluate(() => document.querySelectorAll('#loading *, #loading').forEach(e => { if (e._fs != null) { e.style.fontSize = e._fs; e._fs = null; } }));
        await p.setViewportSize({ width: w, height: h }); await p.evaluate(([st, sr, sb, sl]) => { const r = document.documentElement.style; [['--st', st], ['--sr', sr], ['--sb', sb], ['--sl', sl]].forEach(([k, v]) => v ? r.setProperty(k, v + 'px') : r.removeProperty(k)); }, o.safe || [0, 0, 0, 0]);
        if (o.text) await p.evaluate(bigger, o.text); await p.waitForTimeout(60);
        // a very small screen (or very large letters on a small one): the smaller limits
        const k = o.text || 1, tiny = w <= 300 || h <= 420 || h / k < 420, bad = await p.evaluate(look, [tiny ? 12 : h >= 1000 && w >= 1600 ? 16 : 13, tiny ? 36 : 44]), far = await p.evaluate(() => { const e = document.getElementById('fh'); return [e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth]; }); if (far[0] > 1 || far[1] > 1) scrolled.push(n + ' (' + Math.max(...far) + ')');
        const sh = await p.evaluate(shares); table.push([Math.min(sh.fpLobby, sh.fpBooks, sh.fpIn || 100), n + ' ' + ['fpLobby', 'fpBooks', 'fpIn'].filter(i => i in sh).map(i => sh[i]).join('/')]); for (const id of ['fpLobby', 'fpBooks', 'fpIn']) { if (sh[id] < LEAST) bad.push(id + ': its picture keeps only ' + sh[id] + ' %'); if (sh[id + ' lines']) bad.push(id + ' has a name of two lines'); }
        ok(n, !bad.length, bad.slice(0, +process.env.N || 6).join('; ') + (bad.length > (+process.env.N || 6) ? ' +' + (bad.length - (+process.env.N || 6)) : '')); if (bad.length) { scrolls.push(n); why.push(n + ': ' + bad[0]); }
        if (SHOTS && PICS.includes(name(s))) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, (back ? 'back ' : 'first ') + name(s) + '.png'), scale: 'css' }); }
      }
    }
    await c.close();
  }
  if (process.env.V) console.log('the picture\u2019s share of a card in %, lobby/books/way back: ' + table.map(x => x[1]).join(', ')); else console.log('least share of the picture, lobby/books/way back in %: ' + table.sort((a, b) => a[0] - b[0]).slice(0, 7).map(x => x[1]).join(', '));
  ok('no errors', !errs.length, errs.slice(0, 3).join(' / '));
  for (let i = 0, w = why.join(' | '); i < Math.min(w.length, 760); i += 190) console.log(w.slice(i, i + 190));   // the end of a log is all that a run on GitHub shows
  await b.close(); console.log('the page scrolls at ' + scrolled.length + (scrolled.length ? ', by px: ' + scrolled.join(', ') : '')); console.log(scrolls.length ? 'sizes that do not fit (' + scrolls.length + '): ' + scrolls.join(', ') : 'every size fits'); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAILED', e); process.exit(2); });
