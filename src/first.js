// The first screen, early part: it stands and answers before the game's own script has run. The view, the way in ("Walk in", or for somebody who comes back "Go on where you were"),
// the lobby, the books, a line to write in. Three pages lie in #loading, one at a time (FP.view): 'home' (#fh), 'books' (#fp, front-page.js) and 'words' (#fw, what "Write anything" found).
// What needs the game (going in, the search, the picture of the last place) is in first-app.js. "Open with" (LS 'open') says what the page shows when it is opened.
{
  // a file dropped before the game has come must not be opened by the browser in place of the page (afterwards: dropfile.js)
  for (const t of ['dragover', 'drop']) window.addEventListener(t, e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); if (t === 'dragover') e.dataTransfer.dropEffect = 'none'; } });
  const $ = id => document.getElementById(id), root = $('loading'), fp = FP, PAGES = { home: 'fh', books: 'fp', words: 'fw' }, mouse = !!window.matchMedia && matchMedia('(hover:hover) and (pointer:fine)').matches;
  const saved = fp.get('state', null);
  // back: he has been here before. last: the picture of the place where he stopped, and that place in words (first-app.js). view: the page that is up. direct: where he goes instead of the first screen
  Object.assign(fp, { view: 'home', direct: null, isBack: !!saved && (saved.been !== false || !!saved.lob), last: fp.get('last', null), pic: {}, msg: 'Opening the library\u2026' });
  // ---------- "Open with" ----------
  const WITH = [['first', 'First screen'], ['last', 'Where I was'], ['library', 'The library, from the start'], ['lobby', 'The lobby'], ['books', 'Books worth reading'], ['found', 'Found by visitors']];
  fp.openWith = v => { if (v && WITH.some(w => w[0] === v)) fp.put('open', v); const now = fp.get('open', 'first'); return WITH.some(w => w[0] === now) ? now : 'first'; };
  const visitors = () => { try { return window.BabelFound ? BabelFound.entries() : []; } catch (e) { return []; } };
  fp.withDraw = () => { const now = fp.openWith(), L = WITH.filter(w => w[0] !== 'found' || now === 'found' || visitors().length); for (const id of ['fhWith', 'sOpen']) { const s = $(id); if (!s) continue; const html = L.map(w => `<option value="${w[0]}">${w[1]}</option>`).join(''); if (s._html !== html) s.innerHTML = s._html = html; s.value = now; s.onchange = () => { fp.openWith(s.value); fp.withDraw(); }; } };
  // ---------- drawing the first screen ----------
  const slips = () => { const L = fp.items('A').filter(b => b.kind !== 'new'), t = b => String(b.slip || fp.ed(b).title).trim(), fits = L.filter(b => t(b).length <= 22), show = fits.concat(L.filter(b => !fits.includes(b))).slice(0, 7); $('fhSlips').innerHTML = '<span class="fmini">' + show.map(b => { const e = fp.ed(b), s = t(b); return `<span><span class="slip"${e.lang ? ` lang="${fp.esc(e.lang)}"` : ''}><span>${fp.esc(s.length > 34 ? s.slice(0, 32).replace(/\s+\S*$/, '') + '\u2026' : s)}</span></span></span>`; }).join('') + '</span>'; };
  fp.home = () => {
    root.classList.toggle('back', fp.isBack); $('fhStart').classList.toggle('hidden', !fp.isBack); const lob = fp.ready ? fp.goal === 'lobby' : saved && saved.lob, L = fp.last, pic = L && L.pic && !!L.lob === !!lob ? L.pic : lob ? fp.pic.lobby : fp.pic.hall, img = $('fhLast');
    if (fp.isBack && pic && img.src !== pic) img.src = pic; if (!fp.on || fp.view !== 'home') return;
    slips(); fp.withDraw(); const V = visitors(); $('fhFound').classList.toggle('hidden', !V.length); if (V.length) $('fhFoundT').textContent = String(V[0].title).slice(0, 30); sign();
  };
  // the words on the way in, until the game itself knows them (frontGoal, front.js)
  function sign() { if (fp.ready) return; if (fp.isBack) fp.setIn('Go on where you were', fp.wantIn ? 'One moment\u2026' : fp.last && fp.last.line || ''); else fp.setIn(fp.wantIn ? 'Going in, one moment\u2026' : fp.msg, fp.wantIn ? '' : (mouse ? 'Click' : 'Tap') + ' now, you walk in when it is ready'); }
  fp.say = m => { fp.msg = m; const t = $('loadMsg'); if (t) t.textContent = m; sign(); };
  // the two pictures come right after this script (build.py), so that the page stands before they are read
  fp.pics = o => { fp.shots = o; $('fhLob').src = o.lobby; fp.hall(); };
  // the hall, with somebody at the railing, or without anybody when "People in the library" is off: then the piece behind her (hall-empty.webp, at NOBODY) is laid over the picture
  const NOBODY = [736, 420], show = src => { fp.pic = { hall: src, lobby: fp.shots.lobby }; const h = $('fhPic'), on = () => root.classList.add('pics'); h.classList.remove('hidden'); if (h.src !== src) h.src = src; if (h.decode) h.decode().then(on, on); else h.onload = on; fp.home(); };
  let bare = '';
  fp.hall = () => {
    const o = fp.shots, off = () => (fp.get('tweaks', null) || {}).people === false; if (!o) return; if (!off() || !o['hall-empty']) return show(o.hall); if (bare) return show(bare);
    const load = s => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = s; });
    Promise.all([load(o.hall), load(o['hall-empty'])]).then(([a, b]) => { const c = document.createElement('canvas'); c.width = a.width; c.height = a.height; const g = c.getContext('2d'); g.drawImage(a, 0, 0); g.drawImage(b, NOBODY[0], NOBODY[1]); bare = c.toDataURL('image/jpeg', 0.88); if (off()) show(bare); }).catch(() => show(o.hall));
  };
  // ---------- the last picture of his place ----------
  // Where the page leads back to where he was, the last picture of that place (LS 'lastFull', taken in first-app.js) stands there full size while the place is made ready, and the living view comes
  // up through it. Only where it is true: the same spot and the same way of looking as in the saved state, the light much as it was, and a screen of about that shape. Else the drawing of the galleries
  fp.dayLevel = min => { const m = ((min % 1440) + 1440) % 1440; return Math.max(0, Math.min(1, (m - 350) / 20, (1330 - m) / 20)); };   // 0 night, 1 day. 05:50-06:10 the lamps come on, 21:50-22:10 they go out
  fp.placeKey = r => { const s = JSON.stringify(r || null); if (s.length < 300) return s; let h = 7; for (let i = 0; i < s.length; i++) h = Math.imul(h, 31) + s.charCodeAt(i) | 0; return s.length + ':' + h; };
  fp.placeFits = (P, S, lob, W, H, now) => {   // null, or how it is laid: { cover } over the whole screen, else as high as the screen, the sides cut off or (soft) fading into the dark
    if (!P || !S || !P.pic || !!P.lob !== !!lob || !P.at) return null; const a = P.at, b = lob ? S.lobAt : S.pose && [S.pose.x, S.pose.z, S.pose.yaw, S.pose.pitch, S.pose.y]; if (!b || !lob && P.key !== fp.placeKey(S.recipe)) return null;
    let t = (a[2] - b[2]) % (2 * Math.PI); if (t > Math.PI) t -= 2 * Math.PI; if (t < -Math.PI) t += 2 * Math.PI; if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.35 || Math.abs(t) > 0.12 || Math.abs(a[3] - b[3]) > 0.12 || !lob && Math.abs(a[4] - b[4]) > 0.35) return null;
    const far = m => Math.abs(fp.dayLevel(m) - P.day) > 0.35; if (typeof S.time === 'number' && far(S.time) || P.world && far(now / 60000)) return null;   // the shared lobby keeps real time (UTC)
    const k = P.w / P.h / (W / H); if (!(k >= 0.5 && k <= 3) || k > 1 && P.h < H * 0.45) return null; return { cover: k > 0.87 && k < 1, soft: k <= 0.87 };   // the height of the view is the same on every screen, so a picture as high as the screen lies exactly over the living view
  };
  fp.placeDown = () => { const i = $('placePic'); if (i) i.remove(); if (root.classList.contains('place')) root.classList.remove('place'); };
  fp.placeUp = (lob, state) => {
    fp.placeDown(); const P = fp.get('lastFull', null), S = state || fp.get('state', null), how = fp.placeFits(P, S, lob, innerWidth, innerHeight, Date.now()); if (!how) return false;
    const i = document.createElement('img'); i.id = 'placePic'; i.alt = ''; i.className = how.cover ? 'cover' : how.soft ? 'soft' : ''; i.onerror = fp.placeDown; i.onpointerdown = () => { const s = $('placeSay'); s.classList.remove('nudge'); void s.offsetWidth; s.classList.add('nudge'); };
    i.src = P.pic; root.insertBefore(i, root.firstChild); root.classList.add('place'); return true;
  };
  new MutationObserver(() => { if (root.classList.contains('gone') && root.classList.contains('place')) fp.placeDown(); }).observe(root, { attributes: true, attributeFilter: ['class'] });
  // ---------- one page at a time, and the phone's back button ----------
  fp.page = (v, o) => {
    o = o || {}; const was = fp.view; fp.view = v; root.classList.toggle('books', v === 'books'); for (const k in PAGES) $(PAGES[k]).classList.toggle('hidden', !fp.on || k !== v); if (!fp.on) return;
    if (v === 'books') { fp.size(); fp.draw(); } if (v === 'home') fp.home(); if (was !== v || o.top) $(PAGES[v]).scrollTop = 0;
    if (v !== 'home' && !o.still && !(history.state && history.state.fp)) try { history.pushState({ babel: 1, fp: v }, ''); } catch (e) { }
    if (o.focus) { const el = v === 'home' ? $(was === 'books' ? 'fpBooks' : 'fhText') : v === 'books' ? $('fpHome') : $('fw').querySelector('button'); if (el) el.focus({ preventScroll: true }); }
  };
  fp.goHome = () => { if (history.state && history.state.fp) history.back(); else fp.page('home', { focus: true }); };
  window.addEventListener('popstate', () => { if (fp.on && fp.view !== 'home' && !document.querySelector('.sheet:not(.hidden)')) fp.page('home', { still: true, focus: true }); }, true);
  // the keyboard: it lies over the page, so the page is made as high as what is left above it (nothing has to be scrolled to the writing line)
  const vv = window.visualViewport, keys = () => { const up = !!vv && document.activeElement === $('fhText') && window.innerHeight - vv.height > 90; root.style.top = up ? vv.offsetTop + 'px' : ''; root.style.bottom = up ? 'auto' : ''; root.style.height = up ? vv.height + 'px' : ''; };
  if (vv) { vv.addEventListener('resize', keys); vv.addEventListener('scroll', keys); $('fhText').addEventListener('blur', keys); }
  // ---------- what the buttons do ----------
  const later = (id, what) => { $(id).addEventListener('click', () => { if (!fp.ready) { const s = $(id).querySelector('small'); if (s) s.textContent = 'One moment\u2026'; } fp.do(what); }); };
  later('fpLobby', 'lobby'); later('fhGal', 'gallery'); later('fhStart', 'first'); $('fpBooks').onclick = () => fp.page('books', { focus: true }); $('fpHome').onclick = () => fp.goHome();
  $('fhAdd').onclick = () => fp.do('paste', 'new'); $('fhFound').onclick = () => { if (window.BabelFound) BabelFound.list(); };
  $('fhWrite').onsubmit = e => { e.preventDefault(); const t = $('fhText'), s = t.value.trim() || t.placeholder; t.blur(); $('fw').innerHTML = '<p class="busy" role="status">Looking for it\u2026</p>'; fp.page('words'); fp.do('words', s); };
  // ---------- what is up when the page is opened ----------
  // straight to the chosen place: the picture of the start stays, with one button that leads here after all
  fp.toFirst = () => { fp.direct = null; $('plFirst').classList.add('hidden'); fp.startView = 'home'; if (fp.leave) fp.leave(); else fp.show(); };
  $('plFirst').onclick = () => fp.toFirst();
  { const show = fp.show; fp.show = v => { fp.placeDown(); show(v); }; }
  const q = new URLSearchParams(location.search), hot = window.claude && window.claude.hot, d = hot && hot.data || window.BabelKeep && BabelKeep.carried && BabelKeep.carried.state, ask = q.get('front'), sent = window.BabelShare && BabelShare.pending || $('shNote'), own = ask === 'books' ? 'books' : sent ? 'first' : fp.openWith();
  // a page that was updated while he plays goes straight back to where he was; the news may come a moment later (app.js, boot)
  if ((ask || !q.get('seed')) && !(d && d.recipe && !(d.front && d.front.up))) {
    fp.startView = own === 'books' ? 'books' : 'home'; fp.wish = own; const wait = hot && hot.ready && !d;
    if (/^(last|library|lobby)$/.test(own) && !(own === 'last' && !fp.isBack)) { fp.direct = own; $('plFirst').classList.remove('hidden'); if (own === 'last') fp.placeUp(!!saved.lob); }
    else if (wait) { fp.late = setTimeout(() => { fp.late = 0; fp.show(); }, 700); fp.on = true; } else fp.show();
  } else if (d && d.recipe) fp.placeUp(!!d.lob, d);
  fp.upAt = performance.now();      // from here on it answers
}
