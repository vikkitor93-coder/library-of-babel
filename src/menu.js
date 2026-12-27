// =====================================================================
// The escape menu: one screen of eight tiles, each opens a sub-menu that fits one screen too. Every one of them is a sheet of its own (class mn, shell.html;
// "Your profile": profile.js), so Back, Esc and the phone's back button work as with every other sheet (play.js).
//   A sub-menu is made of blocks (.mnB, data-t: its short name). If they do not all fit, tabs come by themselves: as few as possible, each holding what fits.
//   data-own: a block that always has a tab of its own (long texts, which scroll inside their frame, .mnR).
// Two looks, one structure (menu.css): the card cabinet (as it comes) and cards (<html data-menu="cards">). Kept with the other settings (T.menuLook), so it is in the profile, too.
//   BabelMenu.see(what)   opens the menu at the thing meant, in its sub-menu and tab      BabelMenu.look('cards' | 'cabinet')      BabelMenu.fit()   what does not fit now (tests, dev tools)
// =====================================================================
var MN = { cur: new Map(), last: new Map(), seen: null, eye: null, bare: 0, busy: false };   // var: a sheet can be opened while the page is still being read, before this line (a link that opens a list)
const mnTop = () => { const id = navStack[navStack.length - 1], s = id && $(id); return s && s.classList.contains('mn') ? s : null; };
const mnBare = () => MN.bare > 0 && !!mnTop() && MN.bare-- > 0;   // the canvas is empty after a turn of the phone: the library behind the menu is drawn a few times more
const mnBlocks = s => [...s.querySelectorAll('.mnIn>.mnB')].filter(b => !b.classList.contains('hidden'));
// ---------- blocks and tabs ----------
function mnFit(s) {
  const IN = s.querySelector('.mnIn'); if (!IN || s.classList.contains('mnCol') || !IN.clientWidth) return; MN.busy = true;
  const all = mnBlocks(s), over = () => IN.scrollHeight > IN.clientHeight + 1, focus = document.activeElement; let bar = s.querySelector('.mnTabs');
  s.classList.remove('tabs', 'tight', 'rolls', 'solo'); all.forEach(b => b.classList.remove('off'));
  let pages = null; const own = all.some(b => 'own' in b.dataset);
  if (!own && over()) { s.classList.add('tight'); if (over()) { s.classList.remove('tight'); pages = 1; } }
  if (own || pages) {
    s.classList.add('tabs'); if (!bar) { bar = document.createElement('div'); bar.className = 'mnTabs'; bar.setAttribute('role', 'tablist'); IN.before(bar); bar.onclick = e => { const b = e.target.closest('[role=tab]'); if (b) { MN.cur.set(s.id, MN.pages[+b.dataset.n][0]); mnPage(s, +b.dataset.n); } }; }
    if (own) pages = all.map(b => [b]);
    else {
      bar.innerHTML = '<button type="button">\u00a0</button>'; const measure = () => { const c = getComputedStyle(IN), g = parseFloat(c.rowGap) || 0, n = c.gridTemplateColumns.split(' ').length; return { H: IN.clientHeight - parseFloat(c.paddingTop) - parseFloat(c.paddingBottom) + 1, h: all.map(b => b.offsetHeight), g, n }; };
      let m = measure(); if (Math.max(...m.h) > m.H) { s.classList.add('tight'); m = measure(); }
      const pack = cap => { const P = []; let p = [], sum = 0, row = 0; all.forEach((b, i) => { const at = p.length % m.n, grown = at ? sum + Math.max(0, m.h[i] - row) : sum + (p.length ? m.g : 0) + m.h[i]; if (p.length && grown > cap) { P.push(p); p = [b]; sum = row = m.h[i]; } else { p.push(b); sum = grown; row = at ? Math.max(row, m.h[i]) : m.h[i]; } }); P.push(p); return P; };
      pages = pack(m.H); for (let cap = Math.max(...m.h); cap < m.H; cap += 24) { const P = pack(cap); if (P.length === pages.length) { pages = P; break; } }   // no more tabs than needed, and those about equally full
    }
    MN.pages = pages; bar.innerHTML = pages.map((p, i) => '<button type="button" role="tab" data-n="' + i + '">' + p.map((b, k) => k ? b.dataset.t.toLowerCase() : b.dataset.t).join(', ') + '</button>').join('');
    const i = pages.findIndex(p => p.includes(MN.cur.get(s.id))); mnPage(s, Math.max(0, i), true);
  }
  if (focus && focus !== document.activeElement && s.contains(focus)) focus.focus({ preventScroll: true });
  if (MN.eye) MN.eye.takeRecords(); MN.busy = false;
}
function mnPage(s, n, still) {
  const p = MN.pages[n], IN = s.querySelector('.mnIn'); s.classList.remove('rolls'); s.classList.toggle('solo', p.length === 1); mnBlocks(s).forEach(b => b.classList.toggle('off', !p.includes(b)));
  s.querySelectorAll('[role=tab]').forEach((b, i) => { b.setAttribute('aria-selected', i === n); b.classList.toggle('on', i === n); b.tabIndex = i === n ? 0 : -1; });
  if (!p[0].hasAttribute('data-own') && IN.scrollHeight > IN.clientHeight + 1) s.classList.add('rolls');   // nothing is ever cut: should one block alone be too high (a very small window, very large letters), it scrolls
  if (!still && MN.eye) MN.eye.takeRecords();
}
// ---------- a sheet has opened, or has come back (play.js) ----------
function mnShown(id, back) {
  if (!MN) return;   // (the end of this file looks after a sheet that is open by then)
  const s = $(id); if (!s.classList.contains('mn')) { MN.seen = null; return; } const from = document.activeElement;
  const h = s.querySelector('.sh-head h2'); if (h.nextSibling !== $('mnTop')) h.after($('mnTop')); mnWhere(); if (id === 'menu') mnSay();
  if (!MN.eye) { let due = 0; MN.eye = new MutationObserver(() => { if (MN.busy || due) return; due = requestAnimationFrame(() => { due = 0; const t = mnTop(); if (t) mnFit(t); }); }); }
  MN.eye.disconnect(); const IN = s.querySelector('.mnIn'); if (IN && !s.classList.contains('mnCol')) MN.eye.observe(IN, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'open'] });
  mnFit(s); if (from && !back) MN.last.set(MN.seen, from); MN.seen = id;
  const last = back && MN.last.get(id), f = last && last.isConnected && last.offsetWidth ? last : id === 'menu' ? $('mnGo') : s.querySelector('.mnTabs [aria-selected=true]') && s.classList.contains('tabs') ? s.querySelector('.mnTabs [aria-selected=true]') : mnStops(s).find(e => !e.closest('.sh-head')) || s.querySelector('[data-close]');
  if (f) f.focus({ preventScroll: true });
}
const mnDay = () => $('wDay').textContent.replace(/^YEAR 0+, DAY/, 'Day').replace(/^YEAR 0*(\d+), DAY/, 'Year $1, day');   // in short: there is little room beside Bookmark
function mnWhere() { const t = '<div class="l' + ($('wLine').classList.contains('long') ? ' long' : '') + '">' + $('wLine').innerHTML + '</div><div class="s"><span>' + $('wSide').innerHTML + '</span><em>' + $('wClock').textContent + '</em><span>' + mnDay() + '</span></div>', e = $('hereFull'); if (e._t !== t) e.innerHTML = e._t = t; }
// the time goes on while the menu is open: only its letters are changed, so that a finger on the numbers beside it loses nothing
setInterval(() => { if (!mnTop()) return; const e = $('hereFull').querySelector('em'), d = e && e.nextSibling, put = (n, t) => { if (n && n.textContent !== t) n.textContent = t; }; put(e, $('wClock').textContent); put(d, mnDay()); }, 1000);
function mnSay() { // the small lines on the tiles
  const n = new Set(bookmarks.map((b, i) => b.set || i)).size, q = qualChosen(), put = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
  put('mnSayMarks', n ? n + ' kept' : 'None yet'); put('mnSayPic', LK.quality && LK.quality !== q ? q + ', now ' + LK.quality : q); put('mnSaySound', T.sound ? 'On, ' + Math.round(soundSet('master') * 100) + ' %' : 'Off');
}
// ---------- opening it at one thing ("Show me" of the guide, tests) ----------
function mnSee(what) {
  const e = typeof what === 'string' ? document.querySelector(what) : what, s = e && e.closest('.mn'); if (!s) return false;
  if (mnTop() !== s) { while (navStack.length && navStack[navStack.length - 1] !== 'menu') goBack(); if (!navStack.length) $('bMenu').click(); if (s.id === 'profileSheet') $('bProfile').click(); else if (s.id !== 'menu') openSheet(s.id); }
  const b = e.closest('.mnB'); if (b && s.classList.contains('tabs')) { MN.cur.set(s.id, b); const n = MN.pages.findIndex(p => p.includes(b)); if (n >= 0) mnPage(s, n); }
  return !!e.offsetWidth;
}
// ---------- the look ----------
function mnLook(k, keep) {
  k = k === 'cards' ? 'cards' : 'cabinet'; if (k === 'cards') document.documentElement.dataset.menu = k; else delete document.documentElement.dataset.menu;
  if (keep) { T.menuLook = k; LS.set('tweaks', T); } document.querySelectorAll('[data-look]').forEach(b => { b.classList.toggle('on', b.dataset.look === k); b.setAttribute('aria-pressed', b.dataset.look === k); }); const s = mnTop(); if (s) mnFit(s);
}
// ---------- keys: arrows go to the next thing in that direction, Enter uses it, Esc goes back, Tab stays inside ----------
const mnStops = s => [...s.querySelectorAll('button,a[href],input,select,summary,[tabindex="0"]')].filter(e => !e.disabled && e.offsetWidth > 1 && e.offsetHeight > 1 && getComputedStyle(e).visibility !== 'hidden');
function mnStep(s, from, key) {
  const back = key === 'ArrowLeft' || key === 'ArrowUp', x = key === 'ArrowLeft' || key === 'ArrowRight', a = from.getBoundingClientRect(); let best = null, least = 1e9;
  for (const e of mnStops(s)) { if (e === from) continue; const b = e.getBoundingClientRect(), way = x ? back ? a.left - b.right : b.left - a.right : back ? a.top - b.bottom : b.top - a.bottom; if (way < -4) continue;
    const off = x ? Math.max(0, b.top - a.bottom + 1, a.top - b.bottom + 1) : Math.max(0, b.left - a.right + 1, a.left - b.right + 1), mid = x ? Math.abs(b.top + b.bottom - a.top - a.bottom) : Math.abs(b.left + b.right - a.left - a.right), d = Math.max(0, way) + (x ? 6 : 2.5) * off + mid * 0.1; if (d < least) { least = d; best = e; } }
  if (!best) return; best.focus(); if (best.getAttribute('role') === 'tab') best.click();
}
window.addEventListener('keydown', e => {
  const s = mnTop(), t = e.target instanceof Element ? e.target : document.body; if (!s || e.ctrlKey || e.altKey || e.metaKey) return; const k = e.key, inside = s.contains(t), field = inside && t.matches('input:not([type=checkbox]):not([type=color]),textarea'); if (!inside && t.matches('input,textarea,select')) return;
  if (k === 'Escape') { if (inside && t.matches('input,select,textarea')) { e.preventDefault(); e.stopPropagation(); goBack(); } return; }   // (elsewhere play.js does it)
  if (k === 'Tab') { const L = mnStops(s), i = L.indexOf(t); if (!L.length || i > 0 && i < L.length - 1 || i === 0 && !e.shiftKey || i === L.length - 1 && i >= 0 && e.shiftKey) return; e.preventDefault(); L[e.shiftKey ? L.length - 1 : 0].focus(); return; }
  if (/^Arrow/.test(k)) {
    if (field && /Left|Right/.test(k)) return; if (inside && t.matches('.mnR') && /Up|Down/.test(k) && (k === 'ArrowUp' ? t.scrollTop > 0 : t.scrollTop + t.clientHeight < t.scrollHeight - 1)) { e.stopPropagation(); return; }
    e.preventDefault(); e.stopPropagation(); const all = mnStops(s); if (!all.length) return; if (!inside || !all.includes(t)) { all[0].focus(); return; } mnStep(s, t, k); return;
  }
  if (k === ' ' && inside) { e.stopPropagation(); return; }   // (the game would keep the space bar for itself)
  if (k === 'Enter') { if (inside && t.matches('[type=checkbox]')) { e.preventDefault(); t.click(); } else if (inside && t.matches('select') && t.showPicker) { e.preventDefault(); try { t.showPicker(); } catch (x) { } } }
}, true);
$('bmHere').addEventListener('click', mnSay);
document.addEventListener('visibilitychange', () => { if (!document.hidden) MN.bare = 3; });   // and after the page was away
addEventListener('resize', () => { const s = mnTop(); if (s) { MN.bare = 3; mnFit(s); } });
// ---------- what the buttons do that are only here ----------
{
  $('mnGo').onclick = () => closeAll(); document.querySelectorAll('[data-mn]').forEach(b => b.onclick = () => openSheet(b.dataset.mn)); document.querySelectorAll('[data-look]').forEach(b => b.onclick = () => mnLook(b.dataset.look, true));
  $('mnMap').onclick = () => $('bMap').click(); $('mnType').onclick = () => { $('bMap').click(); $('mGoTo').click(); };
  $('mnFind').onclick = () => { openSheet('finder'); $('fTabAny').click(); }; $('mnReal').onclick = () => { openSheet('finder'); $('fTabReal').click(); };
  $('mnWorth').onclick = () => frontShow('books'); $('mnOwn').onclick = () => { frontShow('books'); FP.do('paste', 'new'); }; $('mnNames').onclick = () => $('bNames').click(); $('mnShare').onclick = () => $('pfColl').click();
  if (window.BabelFound && BabelFound.list) $('mnFound').onclick = () => BabelFound.list(); else $('mnFound').classList.add('hidden');
  mnLook(T.menuLook);
}
// what does not fit in the sheet that is open: cut, scrolling, lying on something, small letters or buttons
function mnCheck() {
  const s = mnTop(), bad = [], W = innerWidth, H = innerHeight, px = Math.round; if (!s) return ['no menu is open'];
  const tag = e => e.id || e.dataset.t || (e.textContent.trim() || e.className || e.tagName).slice(0, 20), seen = e => e.offsetWidth > 1 && e.offsetHeight > 1 && getComputedStyle(e).visibility !== 'hidden', rolls = e => e.closest('.mnR,#bmList');
  for (const e of [s, ...s.querySelectorAll('*')]) { if (!seen(e) || e.matches('input,select,svg,svg *,.mnR,#bmList,sup') || rolls(e)) continue; const c = getComputedStyle(e); if (c.display === 'inline') continue;
    if (c.overflowY !== 'visible' && e.scrollHeight > e.clientHeight + 2) bad.push(tag(e) + ' holds ' + (e.scrollHeight - e.clientHeight) + ' px too much in height'); if (c.overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 2 && !e.matches('#seedLine')) bad.push(tag(e) + ' holds ' + (e.scrollWidth - e.clientWidth) + ' px too much in width'); }
  const T1 = [...s.querySelectorAll('button,input,select,a[href],h2,h3,p,b,small,label,.now,#hereFull,#hereFull .s>*,#seedLine,.mnLine')].filter(e => seen(e) && !rolls(e));
  for (const e of T1) { const r = e.getBoundingClientRect(); if (r.left < -0.6 || r.right > W + 0.6 || r.top < -0.6 || r.bottom > H + 0.6) bad.push(tag(e) + ' is cut: ' + [r.left, r.top, r.right, r.bottom].map(px));
    const host = e.parentElement.closest('.mnL,#hereFull,button,.mnB,.sh-body'); if (host && host !== s) { const q = host.getBoundingClientRect(); if (r.left < q.left - 1 || r.right > q.right + 1 || r.top < q.top - 1 || r.bottom > q.bottom + 1) bad.push(tag(e) + ' sticks out of ' + tag(host)); }
    if (e.matches('button,select,a[href],input:not([type=checkbox])') && !e.matches('.num-btn') && (r.height < 43.5 || r.width < 43.5)) bad.push(tag(e) + ' is small to tap: ' + px(r.width) + 'x' + px(r.height));
    if (e.matches('input[type=checkbox]') && e.closest('label').getBoundingClientRect().height < 43.5) bad.push(tag(e) + ': its line is low');
    if (e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 12.95) bad.push(tag(e) + ' letters of ' + parseFloat(getComputedStyle(e).fontSize).toFixed(1) + ' px'); }
  T1.forEach((a, i) => { for (const b of T1.slice(i + 1)) { if (a.contains(b) || b.contains(a)) continue; const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(), x = Math.min(p.right, q.right) - Math.max(p.left, q.left), y = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top); if (x > 1 && y > 1) bad.push(tag(a) + ' lies on ' + tag(b) + ' (' + px(x) + 'x' + px(y) + ')'); } });
  const bar = s.querySelector('.mnTabs'), body = s.querySelector('.sh-body').getBoundingClientRect(); if (bar && seen(bar) !== s.classList.contains('tabs')) bad.push('tabs where there are none');
  const F = getComputedStyle(s, '::after'); if (s.id !== 'menu' && F.content !== 'none' && F.display !== 'none' && Math.abs(parseFloat(F.width) - body.width) > 14) bad.push('the front is ' + px(parseFloat(F.width) - body.width) + ' px wider than its drawer');
  if (s.classList.contains('rolls')) bad.push('a block scrolls'); return [...new Set(bad)];
}
window.BabelMenu = { see: mnSee, look: mnLook, fit: mnCheck, tabs: () => { const s = mnTop(); return s && s.classList.contains('tabs') ? s.querySelectorAll('[role=tab]').length : 1; } };
/*@dev*/
{
  const c = document.createElement('div'); c.className = 'card'; c.innerHTML = '<b>Menu</b><div class="row"><button type="button" data-dlook="cabinet">Card cabinet</button><button type="button" data-dlook="cards">Cards</button><button type="button" id="dMnFit">What does not fit?</button><button type="button" id="dMnMarks">30 bookmarks</button></div><p class="small" id="dMnSay"></p>'; document.querySelector('#dev .sh-body').appendChild(c);
  c.querySelectorAll('[data-dlook]').forEach(b => b.onclick = () => { closeAll(); mnLook(b.dataset.dlook, true); $('bMenu').click(); });
  $('dMnFit').onclick = () => { const out = []; closeAll(); for (const id of ['menu', ...[...document.querySelectorAll('.sheet.mn')].map(s => s.id).filter(x => x !== 'menu')]) { mnSee(id === 'menu' ? '#mnGo' : '#' + id + ' .sh-body'); for (let i = 0, n = BabelMenu.tabs(); i < n; i++) { if (n > 1) mnTop().querySelectorAll('[role=tab]')[i].click(); for (const t of mnCheck()) out.push(id + (n > 1 ? ' ' + (i + 1) : '') + ': ' + t); } } closeAll(); openSheet('dev'); $('dMnSay').textContent = out.length ? out.join('; ') : 'Everything fits this screen.'; };
  $('dMnMarks').onclick = () => { for (let i = 0; i < 30; i++) bookmarks.push({ mv: 2, name: 'A made-up bookmark ' + (i + 1), r: { b: { k: 'o' }, df: i, ds: 0 }, side: 0, at: new Date().toISOString(), where: 'Floor ' + i + ', segment 0' }); closeAll(); renderBookmarks(); mnSee('#bmList'); };   // in this page only: not kept unless another one is made
}
/*@/dev*/
{ const id = navStack[navStack.length - 1]; if (id) mnShown(id); }
