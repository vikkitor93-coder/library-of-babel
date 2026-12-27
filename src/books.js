// =====================================================================
// shelf close-up
// =====================================================================
let shelfAt = null, peekTimer = 0, peekObs = null; const peekDone = new Set();
function placeLine(c) { return sideName(c.side) + ' · Shelf ' + (c.shelf + 1) + (c.vol != null ? ' · Book ' + BM.fmtInt(c.vol + 1) : ''); }
function bmSlotsOn(c) { const out = new Set(); glow.list.concat(glow.find ? [glow.find] : [], glow.find && glow.find.more || []).forEach(b => { if (b.side === c.side && b.shelf === c.shelf && BM.sEq(b.floor, c.floor) && BM.sEq(b.seg, c.seg)) out.add(b.vol); }); return out; }
// every spine is the same white calf (shell.html, #spines). Its grain is the leather picture of the galleries, lit from above and drawn once as a small tile
function hideTile() {
  const im = typeof LK !== 'undefined' && LK.TEX.leather && LK.TEX.leather.image; if (!im || !im.getContext) return; const n = im.width, d = im.getContext('2d').getImageData(0, 0, n, n).data, m = n >> 1, c = document.createElement('canvas'); c.width = c.height = m; const g = c.getContext('2d'), o = g.createImageData(m, m);
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { let v = 0; for (let k = 0; k < 4; k++) { const i = ((y * 2 + (k >> 1)) * n + x * 2 + (k & 1)) * 4; v += (d[i + 1] - 128) * 0.24 + (128 - d[i]) * 0.08 + (d[i + 2] - 128) * 0.10; } const q = (y * m + x) * 4, u = Math.max(0, Math.min(255, 243 + v / 4)); o.data[q] = u; o.data[q + 1] = u - 1; o.data[q + 2] = u - 4; o.data[q + 3] = 255; }
  g.putImageData(o, 0, 0); document.documentElement.style.setProperty('--hide', 'url(' + c.toDataURL('image/jpeg', 0.85) + ')');
}
// a while after the start: the leather for the panels, and the marble of the galleries for the plaque you read (rules, clock)
setTimeout(async () => { hideTile(); await LK.art(); if (typeof ART_IMG !== 'undefined' && ART_IMG.marble) { const m = document.createElement('style'); m.textContent = `#readSheet #readText{background:linear-gradient(rgba(250,250,248,.42) 0 0),url(${ART_IMG.marble}) 20% 35%/620px}`; document.head.appendChild(m); } }, 4000);
// places on this shelf that do not hold their own book: book number -> { gap, who } or { stray: the book that stands there } (carry.js)
function shelfOdd(c) {
  const m = new Map(), e = entryAt(c.floor, c.seg, c.side, false), [df, ds] = offsetOf(c), near = Math.abs(df) <= 1 && Math.abs(ds) <= 1; if (e) { for (const g of e.out) if (g.shelf === c.shelf) m.set(g.vol, { gap: true }); for (const q of e.strays) if (q.shelf === c.shelf) m.set(q.vol, { stray: q.book }); }
  if (near) for (const b of NB.out) if (b.si === ds && b.fi === df && b.side === c.side && b.shelf === c.shelf && !m.has(b.vol)) m.set(b.vol, { gap: true, who: b }); return m;
}
const isOut = (c, vol) => !!(shelfOdd(c).get(vol) || {}).gap;
function openShelf(c, slot) {
  shelfAt = c; openSheet('shelf'); peekDone.clear();
  const per = G.layout.perShelf, n = G.layout.shelves, have = edgeShelfCount(c), marked = bmSlotsOn(c); // have: fewer than per only in the very last segment, and none after it
  $('shTitle').textContent = 'Shelf ' + (c.shelf + 1) + ' of ' + n;
  $('shWhere').innerHTML = shortPlace(c.floor, c.seg) + '<br>' + esc(sideName(c.side)) + ', ' + (have ? BM.fmtInt(have) + ' books. Each spine shows how its book begins.' : 'empty.') + (marked.size ? ' <b>' + marked.size + ' bookmarked.</b>' : '') + (have ? '<br>Numbers ' + bookNumHTML(Object.assign({}, c, { vol: 0 })) + ' to ' + bookNumHTML(Object.assign({}, c, { vol: have - 1 })) : '');
  $('shUp').disabled = c.shelf === 0; $('shDown').disabled = c.shelf === n - 1;
  const box = $('spines'), odd = shelfOdd(c), tip = v => 'Book ' + (v + 1) + (marked.has(v) ? ', bookmarked' : ''); hideTile.done = hideTile.done || (hideTile(), 1);
  box.innerHTML = Array.from({ length: have }, (_, v) => { const q = odd.get(v); return q && q.gap ? `<button type="button" data-v="${v}" class="gone" aria-label="${tip(v)}: out"><span class="vn">${v + 1}</span><span class="pk">out</span></button>`   // an empty place
    : q ? `<button type="button" data-v="${v}" class="stray" aria-label="Book ${q.stray.vol + 1} of shelf ${q.stray.shelf + 1}, in the place of book ${v + 1}"><span class="vn" data-sh="of shelf ${q.stray.shelf + 1}">${q.stray.vol + 1}</span><span class="pk" id="pk${v}"></span></button>`
    : `<button type="button" data-v="${v}"${marked.has(v) ? ' class="bm"' : ''} aria-label="${tip(v)}"><span class="vn">${v + 1}</span><span class="pk" id="pk${v}"></span></button>`; }).join('') + (have < per ? `<p class="end">${have ? 'That was the last book of the library. The rest of this shelf is empty.' : 'This shelf is empty: the last book of the library stands before it.'}</p>` : '');
  box.onclick = e => { const b = e.target.closest('button[data-v]'); if (!b) return; const v = +b.dataset.v, q = shelfOdd(c).get(v) || {}; if (q.gap) toast(gapText(q, v), 3000); else openBookAt(q.stray || Object.assign({}, c, { vol: v }), { page: 0 }); };
  if (peekObs) peekObs.disconnect();
  const want = new Set();
  peekObs = new IntersectionObserver(es => { es.forEach(en => { const v = +en.target.dataset.v; if (en.isIntersecting) want.add(v); else want.delete(v); }); clearTimeout(peekTimer); peekTimer = setTimeout(() => {
    const peek = (c, vols, put) => call('peek', { c: { side: c.side, shelf: c.shelf, floor: plain(c.floor), seg: plain(c.seg) }, vols, chars: 22 }, m => put(m.vol, m.text == null ? '' : m.text)).catch(() => { }), fill = (v, t) => { peekDone.add(v); const el = $('pk' + v); if (el) el.textContent = t; };
    const vols = [...want].filter(v => !peekDone.has(v) && !odd.has(v)).sort((a, b) => a - b).slice(0, 60); odd.forEach((q, v) => { if (q.stray && want.has(v) && !peekDone.has(v)) { peekDone.add(v); peek(q.stray, [q.stray.vol], (_, t) => fill(v, t)); } }); if (!vols.length) return;
    peek(c, vols, fill);
  }, 160); }, { root: $('shelf').querySelector('.sh-body') });
  box.querySelectorAll('button').forEach(b => peekObs.observe(b));
  if (slot == null && marked.size) slot = Math.min(...marked);
  const target = box.querySelector(`[data-v="${Math.max(0, Math.min(have - 1, slot || 0))}"]`); if (target) requestAnimationFrame(() => target.scrollIntoView({ block: 'center' }));
}
$('shUp').onclick = () => shelfAt && openShelf(Object.assign({}, shelfAt, { shelf: shelfAt.shelf - 1 }));
$('shDown').onclick = () => shelfAt && openShelf(Object.assign({}, shelfAt, { shelf: shelfAt.shelf + 1 }));

// =====================================================================
// reader
// =====================================================================
let zoomed = false, pageNear = null, faceW = 0;   // pageNear: how near two fingers have brought the page { fs, lh } (pinch.js)
const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches);
async function openBookAt(c, opt) {
  opt = opt || {};
  const t0 = performance.now();
  let r;
  try { r = opt.content ? { content: opt.content, why: opt.why } : await call('open', { c: { side: c.side, shelf: c.shelf, vol: c.vol, floor: plain(c.floor), seg: plain(c.seg) } }); }
  catch (e) { toast(e.beyond ? 'Beyond the end of the library. No books here.' : 'Could not open: ' + e.message, 3000); return; }
  st.lastMs = performance.now() - t0; st.lastWhy = r.why;
  let runs = opt.runs || []; const fb = opt.runs ? null : await frontKnow(r.content);   // a book of the front page, taken from its shelf: it can be read there, too
  if (opt.passage && opt.passage.length >= 3 && opt.passage.length <= BM.PAGE) { const content = r.content; call('occ', { content, p: opt.passage }).then(x => { if (st.book && st.book.content === content && x.runs.length > 1) { st.book.runs = x.runs; if (RV.on && RV.b === st.book) { const top = flowEl.scrollTop; flowDraw(RV.sec); flowEl.scrollTop = top; } else showPage(st.book.page); $('rWhere').insertAdjacentText('beforeend', ', passage found ' + x.runs.length + ' times'); } }).catch(() => {}); }
  showBook({ c, content: r.content, runs, page: opt.page || 0, why: r.why, set: opt.set || null, fb, recipe: opt.recipe }, opt);
  recEvent('book', { vol: c.vol, ms: Math.round(st.lastMs) });
}
// the panel with a book in it: b = { c (its place; null while it is looked up), content, runs, page, why, set, fb (a book of the front page: front.js) }
function showBook(b, opt) {
  if (SK.on) skClose(); if (navStack[navStack.length - 1] === 'reader') goBack(); b.trail = []; st.book = b; wholeShow(false); spreadShow(false);
  openSheet('reader'); $('why').classList.add('hidden'); readerHead();
  if (easyWanted(b) && !(opt && opt.real)) flowOpen(b, opt || {}); else { flowOff(); showPage(b.page); } saveSoon();
  if (typeof paintLook === 'function') paintLook(b);   // a book with a picture's cover offers the whole picture
}
function readerHead() { // title, place, volumes
  const b = st.book, c = b.c, vs = b.set, multi = vs && vs.vols.length > 1, no = c ? 'Book ' + BM.fmtInt(c.vol + 1) : '';
  $('rTitle').textContent = b.name || (b.fb ? b.fb.title : no); $('rBook').classList.toggle('slim', !!(b.fb || b.name));
  $('rHeadL').textContent = multi ? 'Volume ' + (vs.k + 1) + ' of ' + vs.vols.length : no; $('rHeadR').textContent = c ? 'Shelf ' + (c.shelf + 1) + ', ' + sideName(c.side).toLowerCase() : '';
  $('rWhere').innerHTML = !c ? b.lost ? esc(b.lost) : 'Looking up its place\u2026' : shortPlace(c.floor, c.seg) + '<br><i class="cm">, </i>' + esc(sideName(c.side) + ', shelf ' + (c.shelf + 1) + (b.fb || b.name ? ', book ' + BM.fmtInt(c.vol + 1) : '')) + (b.runs.length > 1 ? ', passage found ' + b.runs.length + ' times' : '') + '<br><i class="cm">, </i>Book number ' + bookNumHTML(c);
  $('rPrevVol').classList.toggle('hidden', !multi || vs.k === 0); $('rNextVol').classList.toggle('hidden', !multi || vs.k >= vs.vols.length - 1);
}
// every place the passage occurs in this book (usually once)
function allOccurrences(content, p, runs) {
  let s = ''; const CH = 65536; for (let i = 0; i < BM.N; i += CH) s += String.fromCharCode.apply(null, Array.from(content.subarray(i, Math.min(BM.N, i + CH)), d => d + 32));
  const out = []; let i = s.indexOf(p); while (i >= 0 && out.length < 200) { out.push([i, i + p.length]); i = s.indexOf(p, i + 1); }
  return out.length ? out : runs;
}
const lineOwn = (C, a) => { if (!SCRIPTS.show()) return []; let n = a, e = a + BM.COLS; while (n < e && C[n] !== 91) n++; return n < e ? SCRIPTS.groups(BM.textOf(C, a, e)) : []; };   // 91: the brace a mark begins with
function pageHTML(b, p) {
  const s0 = p * BM.PAGE, out = [], C = b.content, marks = b.runs.filter(r => r[1] > s0 && r[0] < s0 + BM.PAGE), refs = b.fb ? pageRefs(BM.textOf(C, s0, s0 + BM.PAGE), b.fb, true) : [];
  const isMarked = i => { for (const r of marks) if (i >= r[0] && i < r[1]) return true; return false; }, refAt = i => { for (const r of refs) if (i - s0 >= r.s && i - s0 < r.e) return r; return null; };
  for (let l = 0; l < BM.LINES; l++) {
    const a = s0 + l * BM.COLS; let line = '', inM = false, inR = null, end = a + BM.COLS; if (refs.length) while (end > a && !C[end - 1]) end--;
    // words in their own letters (ownletters.js): each stands where its mark stands, what follows moves up to it, and the next column begins where it always did
    const G = lineOwn(C, a), shut = () => { if (inM) line += '</mark>'; if (inR) line += '</a>'; inM = false; inR = null; }; let g = null, k = 0;
    for (let i = a; i < a + BM.COLS; i++) {
      if (g && i === a + g.b) { shut(); line += '</span>'; g = null; k++; } if (!g && G[k] && i === a + G[k].a) { g = G[k]; shut(); line += `<span class="og" style="width:${((g.b - g.a) * (faceW || 0.6)).toFixed(3)}em">`; }
      const p = g && g.L.find(x => x.own && a + x.a === i), m = marks.length ? isMarked(i) : false, q = refs.length && i < end ? refAt(i) : null;
      if (q !== inR) { if (inR) line += '</a>'; if (q) line += `<a data-p="${q.p}" role="link">`; inR = q; }
      if (m !== inM) { line += m ? '<mark>' : '</mark>'; inM = m; }
      if (p) { line += SCRIPTS.word(p, faceW || 0.6); i = a + p.b - 1; if (p.b === g.b && i + 1 === a + BM.COLS) break; continue; }
      const ch = String.fromCharCode(C[i] + 32); line += ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch === '&' ? '&amp;' : ch;
    }
    shut(); if (g) line += '</span>'; out.push(line);
  }
  return out.join('\n');
}
// the leaf: as wide as the screen allows, the lines spread to fill a tall page; on low screens it scrolls instead
// Phones may refuse to set small letters (the web view of the Claude app: nothing under 8 px), and 80 of them in a line then run off the paper. So the page is always set in big letters, and the
// whole sheet is drawn smaller: .pb is the place it takes, the text in it is scaled
const SET = 32;
function faceWidth() { // how wide one character of the printing face is, in em (measured at the size it is set in, so a fallback face or a phone that enlarges letters fits, too)
  const p = document.createElement('span'); p.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;-webkit-text-size-adjust:none;text-size-adjust:none;letter-spacing:0;font:' + SET + 'px ' + getComputedStyle($('pageText')).fontFamily; p.textContent = 'n'.repeat(BM.COLS);
  $('page').appendChild(p); const w = p.getBoundingClientRect().width / BM.COLS / SET; p.remove(); return w > 0.3 ? w : 0.6;
}
function fitPage() {
  const pg = $('page'), lf = $('leaf'), pre = $('pageText'); if (!pg.clientWidth) return;
  if (!faceW) faceW = faceWidth();
  const MX = 28, MY = 76, W = pg.clientWidth - 26, H = pg.clientHeight - 24; let fs, lh;   // margins of the leaf, running head and foot
  pg.classList.toggle('zoom', zoomed);
  if (zoomed && pageNear) { fs = pageNear.fs; lh = pageNear.lh; }
  else if (zoomed) { fs = Math.max(15, Math.min(19, (W - MX) / (BM.COLS * faceW) * 1.5)); lh = 1.42; }
  else {
    const byW = Math.min(19, (W - MX) / (BM.COLS * faceW)), byH = (H - MY) / (BM.LINES * 1.24);
    if (byH >= Math.min(byW * 0.7, 9.6)) { fs = Math.min(byW, byH); lh = Math.max(1.24, Math.min(1.62, (H - MY) / (BM.LINES * fs))); } else { fs = Math.min(byW, 15); lh = 1.42; }
  }
  fs = Math.max(4, fs); const k = fs / SET, row = Math.floor(fs * lh * 20) / 20, bx = $('pageBox'); pre.style.fontSize = SET + 'px'; pre.style.lineHeight = (row / k).toFixed(3) + 'px'; pre.style.transform = `scale(${k.toFixed(5)})`; pre.dataset.px = fs.toFixed(2);
  bx.style.width = (fs * BM.COLS * faceW).toFixed(2) + 'px'; bx.style.height = (row * BM.LINES).toFixed(2) + 'px'; lf.style.width = Math.ceil(fs * BM.COLS * faceW + MX) + 'px';
}
function zoomAtPoint(on, x, y) { // zoom in or out, keeping the tapped place (or the marked passage, or the middle) in view
  const pg = $('page'), pre = $('pageText'), r = pre.getBoundingClientRect(), v = pg.getBoundingClientRect(), m = x == null && on ? pre.querySelector('mark') : null, q = m && m.getBoundingClientRect();
  const px = q ? q.left + Math.min(q.width, 60) / 2 : x == null ? v.left + v.width / 2 : x, py = q ? q.top + q.height / 2 : y == null ? v.top + v.height / 2 : y, u = (px - r.left) / r.width, w = (py - r.top) / r.height;
  zoomed = on; pageNear = null; $('rZoom').classList.toggle('on', on); fitPage(); if (!on) { pg.scrollTo(0, 0); return; }
  const n = pre.getBoundingClientRect(); pg.scrollTo(pg.scrollLeft + n.left + u * n.width - (v.left + v.width / 2), pg.scrollTop + n.top + w * n.height - (v.top + v.height / 2));
}
// turning: from a right-hand page to the next the leaf goes over; to the facing page the book slides across
function turnLeaf(from, to) {
  const lf = $('leaf'), bk = $('book'), fwd = to > from; if (reduced() || zoomed || !lf.animate) return null;
  bk.querySelectorAll('.turn').forEach(x => x.remove()); const old = lf.cloneNode(true); old.classList.add('turn'); old.removeAttribute('id'); old.querySelectorAll('[id]').forEach(x => x.removeAttribute('id')); old.setAttribute('aria-hidden', 'true'); old.style.width = '100%';
  const shade = document.createElement('div'); shade.className = 'shade'; old.appendChild(shade);
  const over = Math.abs(to - from) > 1 || (fwd ? from % 2 === 0 : from % 2 === 1);   // page indices: 0 = page 1, a right-hand page
  return () => { const go = (e, k, o) => { const a = e.animate(k, Object.assign({ duration: over ? 380 : 240, easing: over ? 'cubic-bezier(.45,.05,.4,1)' : 'cubic-bezier(.2,.7,.2,1)' }, o)); return a; };
    if (over) { if (fwd) { old.style.transformOrigin = '0 50%'; bk.appendChild(old); go(shade, [{ opacity: 0 }, { opacity: 0.55 }]); go(old, [{ transform: 'rotateY(0)' }, { transform: 'rotateY(-97deg)' }]).onfinish = () => old.remove(); }
      else { old.style.zIndex = 0; bk.insertBefore(old, lf); lf.style.transformOrigin = '0 50%'; lf.style.zIndex = 2; go(lf, [{ transform: 'rotateY(-97deg)' }, { transform: 'rotateY(0)' }]).onfinish = () => { old.remove(); lf.style.zIndex = lf.style.transformOrigin = ''; }; } }
    else { bk.appendChild(old); const d = fwd ? -1 : 1; go(old, [{ transform: 'translateX(0)' }, { transform: `translateX(${d * 106}%)` }]).onfinish = () => old.remove(); go(lf, [{ transform: `translateX(${-d * 106}%)` }, { transform: 'translateX(0)' }]); } };
}
function bookMarked(b) { return !!b.marked || !!b.c && glow.list.some(m => m.vol === b.c.vol && m.shelf === b.c.shelf && m.side === b.c.side && BM.sEq(m.floor, b.c.floor) && BM.sEq(m.seg, b.c.seg)); }
function showPage(p, turn) {
  const b = st.book; if (!b) return; p = Math.max(0, Math.min(BM.PAGES - 1, p | 0));
  if (WD.on) wdShut(); const go = turn && p !== b.page ? turnLeaf(b.page, p) : null; b.page = p;
  if (!faceW) faceW = faceWidth(); $('pageText').innerHTML = pageHTML(b, b.page); ownSwitch(); skPage($('pageText'), b.page); wdDrawn(); $('rPage').value = b.page + 1; $('rFoot').textContent = b.page + 1; ['leaf', 'book'].forEach(i => $(i).classList.toggle('verso', b.page % 2 === 1));
  $('book').classList.toggle('marked', bookMarked(b)); $('rBook').classList.toggle('on', bookMarked(b));
  const left = b.page / (BM.PAGES - 1); $('book').style.setProperty('--lpx', (1.5 + left * 6.5).toFixed(1) + 'px'); $('book').style.setProperty('--rpx', (8 - left * 6.5).toFixed(1) + 'px');
  $('rPrev').disabled = b.page === 0; $('rNext').disabled = b.page === BM.PAGES - 1;
  fitPage(); if (go) go(); else $('page').scrollTop = 0; /*@dev*/ if (!$('why').classList.contains('hidden')) showWhy(); /*@/dev*/
  if (b.fb) flowKeepPage(); trailShow(); saveSoon(); if (SP.on) spreadGo(b.page);   // turned from outside (the voice reading on)
}
$('rPrev').onclick = () => SP.on ? spreadGo(spLeft(SP.p) - 1) : showPage(st.book.page - 1, true); $('rNext').onclick = () => SP.on ? spreadGo(spLeft(SP.p) + 2) : showPage(st.book.page + 1, true);
$('rPage').onchange = () => { const p = Math.max(0, Math.min(BM.PAGES - 1, (+$('rPage').value || 1) - 1)); $('rPage').blur(); if (SP.on) spreadGo(p); else if (RV.on) followRef(p); else showPage(p, true); };
$('rZoom').onclick = () => zoomAtPoint(!zoomed);
// the switch under the page: own letters, or the page as it stands in the library. It is there when the page has such words
SCRIPTS.show(LS.get('ownLetters', true) !== false);
function ownHas(b, p) { const C = b.content, e = (p + 1) * BM.PAGE; for (let i = p * BM.PAGE; i < e; i++) if (C[i] === 91 && C[i + 2] === 94 && SCRIPTS.line(BM.textOf(C, i, Math.min(e, i + 80))).length) return true; return false; }
function ownSwitch() { const b = st.book, has = !!b && ownHas(b, b.page), t = $('rOwn'); t.classList.toggle('hidden', !has); t.textContent = SCRIPTS.show() ? 'As in the library' : 'Own letters'; t.setAttribute('aria-label', SCRIPTS.show() ? 'Show this page as it stands in the library' : 'Show the words in their own letters'); }
function ownSet(on) { SCRIPTS.show(on); LS.set('ownLetters', on); const b = st.book; if (!b) return; if (SP.on) spreadDraw(); else if (RV.on) { const p = RV.p; flowDraw(RV.sec); easyAt(p); } else showPage(b.page); if (WB.on) wholeSoon(); }
$('rOwn').onclick = () => ownSet(!SCRIPTS.show());
$('rBook').onclick = async () => { const b = st.book; if (!b) return; if (!b.c) { try { await b.where; } catch (e) { } if (!b.c) { toast('Its place is not known, so it cannot be bookmarked.'); return; } }
  const p = readerPage(b); addBookmark((b.fb || b.name ? (b.name || b.fb.title) + ', p. ' : 'Book ' + (b.c.vol + 1) + ', p. ') + (p + 1), Object.assign(bookRef(b.c), { page: p }), b.c, b.recipe); b.marked = true; $('book').classList.add('marked'); $('rBook').classList.add('on'); };
BabelVoice.control = BabelVoice.attach($('rBar'), BabelVoice.bookText, BabelVoice.bookOpts);   // Listen (voice.js)
$('rNextVol').onclick = () => openVolume(st.book.set, st.book.set.k + 1, 0);
$('rPrevVol').onclick = () => openVolume(st.book.set, st.book.set.k - 1, BM.PAGES - 1);
window.addEventListener('resize', () => { if (st.book) { fitPage(); flowResize(); spreadFit(); if (WB.on) wholeSoon(); } });
if (window.FONTS_READY) FONTS_READY.then(() => { faceW = 0; if (st.book) fitPage(); });
(function swipe() {
  let sx = 0, sy = 0, on = false, tapT = 0, tapX = 0, tapY = 0; const pg = $('page');
  pg.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; on = true; });
  pg.addEventListener('pointerup', e => { if (!on || !st.book) return; on = false; if (PINCH.busy) return; const dx = e.clientX - sx, dy = e.clientY - sy, t = e.timeStamp;
    if (Math.hypot(dx, dy) < 9) { if (t - tapT < 340 && Math.hypot(sx - tapX, sy - tapY) < 30) { tapT = 0; if (!wdMouseWord(e)) zoomAtPoint(!zoomed, e.clientX, e.clientY); } else { tapT = t; tapX = sx; tapY = sy; } return; }   // tap twice: zoom there
    if (!zoomed && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) showPage(st.book.page + (dx < 0 ? 1 : -1), true); });
})();
// ---------- both pages: the whole opening on the screen at once, over either view. Even page numbers lie on the left (page 1 stands alone on the right); a tap goes back in at that spot ----------
const SP = { on: false, p: 0, from: 0, swiped: false }, spEl = $('spread');
const spLeft = p => p % 2 ? p : p - 1;
function spreadDraw() {
  if (WD.on) wdShut(); const b = st.book, l = spLeft(SP.p), left = b.c ? $('rHeadL').textContent : '', right = $('rHeadR').textContent; if (!faceW) faceW = faceWidth();
  const FS = 10, ROW = 13.2, k = FS / SET, leaf = p => { const none = p < 0 || p >= BM.PAGES; return `<div class="leaf${p % 2 ? ' verso' : ''}" data-p="${p}" style="width:${Math.ceil(FS * BM.COLS * faceW + 28)}px${none ? ';visibility:hidden' : ''}"><div class="rh"><span>${esc(left)}</span><span>${esc(right)}</span></div><div class="pb" style="width:${(FS * BM.COLS * faceW).toFixed(2)}px;height:${ROW * BM.LINES}px"><pre style="font-size:${SET}px;line-height:${(ROW / k).toFixed(3)}px;transform:scale(${k})">${none ? '' : pageHTML(b, p)}</pre></div><div class="ft"><span>${p + 1}</span></div></div>`; };
  $('spBook').innerHTML = leaf(l) + leaf(l + 1); if (SK.on) skPages(); wdDrawn(); $('rPage').value = SP.p + 1; $('rPrev').disabled = l <= 0; $('rNext').disabled = l + 2 >= BM.PAGES; spreadFit();
}
function spreadFit() { if (!SP.on) return; const s = $('spBook'); s.style.transform = 'none'; const w = s.offsetWidth, h = s.offsetHeight, k = Math.min((spEl.clientWidth - 12) / w, (spEl.clientHeight - 12) / h); s.style.transform = `translate(-50%,-50%) scale(${k.toFixed(5)})`; }
function spreadShow(on) { SP.on = on; $('reader').classList.toggle('spread', on); levelShow(); $('rSpread').setAttribute('aria-pressed', on); if (!on) { $('spBook').innerHTML = ''; if (st.book && !RV.on) { $('rPrev').disabled = st.book.page === 0; $('rNext').disabled = st.book.page === BM.PAGES - 1; } } }
function spreadGo(p) { SP.p = Math.max(0, Math.min(BM.PAGES - 1, p)); spreadDraw(); }
function spreadSet(on) { // off again: the view that lay under it, untouched; after turning leaves here, at the page he turned to
  const b = st.book; if (!b || on === SP.on) return;
  if (on) { typeBox(false); flipStop(); if (RV.on) flowWhere(); SP.p = SP.from = readerPage(b); spreadShow(true); spreadDraw(); return; }
  const p = SP.p; spreadShow(false); if (RV.on) { $('rPage').value = RV.p + 1; if (p !== SP.from) { RV.stay = null; easyAt(p); } } else if (p !== SP.from) showPage(p); else { $('rPage').value = b.page + 1; fitPage(); }
}
// a tapped spot: that page, close up, with the spot in the middle
function spreadInto(p, u, v) {
  spreadShow(false);
  if (RV.on) { RV.stay = null; easyAt(p); requestAnimationFrame(() => requestAnimationFrame(() => { const m = $('pm' + p), n = [...flowEl.querySelectorAll('.pm')].find(x => +x.id.slice(2) > p); if (!m || !RV.on) return; const h = n ? n.getBoundingClientRect().top - m.getBoundingClientRect().top : flowEl.clientHeight; flowEl.scrollTop += Math.max(0, v * h - flowEl.clientHeight / 2); })); return; }
  showPage(p); zoomed = true; pageNear = null; $('rZoom').classList.add('on'); fitPage(); const pg = $('page'), n = $('pageText').getBoundingClientRect(), w = pg.getBoundingClientRect(); pg.scrollTo(pg.scrollLeft + n.left + u * n.width - (w.left + w.width / 2), pg.scrollTop + n.top + v * n.height - (w.top + w.height / 2));
}
// ---------- the zoom levels: Normal, Both pages, Whole book (wholebook.js: every page in a grid, so that a drawing over many pages shows whole) ----------
const WB = { on: false, across: 20, cover: null, view: null, r: null, raf: 0, ptr: new Map(), moved: false, pinch: 0 }, wbCv = $('wbCanvas');
function wholeDraw() {
  WB.raf = 0; if (!WB.on || !st.book || !wbCv.clientWidth) return; const c = WB.cover, lead = c && WB.across === c.nx ? (WB.across - (c.page + 1) % WB.across) % WB.across : 0;   // a picture's first page begins a row
  if (!WB.view && c && WB.across === c.nx) { // the drawing fills the screen at first; the rest of the book is a drag or a pinch away
    const W = wbCv.clientWidth, H = wbCv.clientHeight, w = c.nx * BM.COLS, h = c.ny * BM.LINES * 2, k = Math.min((W - 8) / w, (H - 8) / h); WB.view = { x: (W - w * k) / 2, y: (H - h * k) / 2 - (c.page + 1 + lead) / c.nx * BM.LINES * 2 * k, k };
  }
  WB.r = BabelWhole.render(st.book.content, WB.across, wbCv, Object.assign({}, WB.view, { lead })); $('wbN').textContent = WB.across; $('wbLess').disabled = WB.across <= 1; $('wbMore').disabled = WB.across >= 40; skWhole();
}
const wholeSoon = () => { if (!WB.raf) WB.raf = requestAnimationFrame(wholeDraw); };
function levelShow() { const n = WB.on ? 2 : SP.on ? 1 : 0; $('reader').classList.toggle('out', n > 0); $('rLevels').querySelectorAll('[data-l]').forEach(b => { const on = +b.dataset.l === n; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); }
function wholeShow(on) {
  if (on === WB.on) return; const b = st.book; WB.on = on; $('reader').classList.toggle('whole', on); levelShow(); WB.ptr.clear();
  if (!on) { if (WB.r) WB.r.cancel(); WB.r = null; return; }
  typeBox(false); flipStop(); if (RV.on) flowWhere(); WB.cover = typeof paintCoverIn === 'function' ? paintCoverIn(b.content) : null; const f = !WB.cover && window.BabelFlip && BabelFlip.known(b.content); if (f && f.k === 0) WB.cover = { page: -1, nx: f.meta.w, ny: f.meta.h }; /* a flipbook: its first frame */ WB.across = b.across || (WB.cover ? WB.cover.nx : 20); WB.view = null; wholeDraw();
}
function zoomOff() { wholeShow(false); spreadSet(false); }
function levelSet(n) { if (!st.book) return; if (n === 0) zoomOff(); else if (n === 1) { wholeShow(false); spreadSet(true); } else { spreadSet(false); wholeShow(true); } }
function acrossSet(n) { WB.across = st.book.across = Math.max(1, Math.min(40, n)); WB.view = null; wholeDraw(); }
BabelLetters.watchers.add(() => { if (WB.on) wholeSoon(); }); new ResizeObserver(() => { if (WB.on) wholeSoon(); }).observe($('whole'));   // another ink, or the graphics chip is ready
$('wbLess').onclick = () => acrossSet(WB.across - 1); $('wbMore').onclick = () => acrossSet(WB.across + 1);
$('rLevels').onclick = e => { const b = e.target.closest('[data-l]'); if (b) levelSet(+b.dataset.l); };
$('mWhole').onclick = () => { goBack(); levelSet(2); };
// zoom about a point of the canvas (CSS px), and move
function wholeZoom(f, cx, cy, dx, dy) {
  const v = WB.r.view, S = WB.r.shape, fit = Math.min((wbCv.clientWidth - 8) / S.w, (wbCv.clientHeight - 8) / S.h), k = Math.max(fit, Math.min(24, v.k * f)), q = k / v.k;
  const out = k <= fit * 1.001, mid = [(wbCv.clientWidth - S.w * k) / 2, (wbCv.clientHeight - S.h * k) / 2];   // all the way out: in the middle
  let x = Math.max(40 - S.w * k, Math.min(wbCv.clientWidth - 40, cx - (cx - v.x) * q + (dx || 0))), y = Math.max(40 - S.h * k, Math.min(wbCv.clientHeight - 40, cy - (cy - v.y) * q + (dy || 0))); if (out) [x, y] = mid;
  WB.view = { x, y, k }; WB.r.view.x = x; WB.r.view.y = y; WB.r.view.k = k; wholeSoon();
}
const wbAt = e => { const r = wbCv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
wbCv.addEventListener('wheel', e => { e.preventDefault(); if (WB.r) wholeZoom(Math.exp(-e.deltaY * 0.002), ...wbAt(e)); }, { passive: false });
wbCv.addEventListener('pointerdown', e => { if (!WB.ptr.size) WB.moved = false; WB.ptr.set(e.pointerId, { p: wbAt(e), from: wbAt(e) }); try { wbCv.setPointerCapture(e.pointerId); } catch (x) { } });
wbCv.addEventListener('pointermove', e => {
  const me = WB.ptr.get(e.pointerId); if (!me || !WB.r) return; const p = wbAt(e), o = me.p; me.p = p; if (Math.hypot(p[0] - me.from[0], p[1] - me.from[1]) > 8) WB.moved = true;
  if (WB.ptr.size === 1) { if (WB.moved) wholeZoom(1, 0, 0, p[0] - o[0], p[1] - o[1]); return; }
  WB.moved = true; const q = [...WB.ptr.values()].find(x => x !== me).p, was = Math.hypot(o[0] - q[0], o[1] - q[1]), now = Math.hypot(p[0] - q[0], p[1] - q[1]); if (was > 4) wholeZoom(now / was, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[0] - o[0]) / 2, (p[1] - o[1]) / 2);
});
['pointerup', 'pointercancel'].forEach(n => wbCv.addEventListener(n, e => WB.ptr.delete(e.pointerId)));
wbCv.addEventListener('click', e => { if (WB.moved || !WB.r) return; const q = WB.r.at(...wbAt(e)); if (!q) return; wholeShow(false); if (RV.on) { RV.stay = null; easyAt(q.page); } else showPage(q.page); });
$('rSpread').onclick = () => levelSet(SP.on ? 0 : 1);
if (window.matchMedia && matchMedia('(hover:hover) and (pointer:fine)').matches) $('rSpread').title = 'Both pages (O)';
window.addEventListener('keydown', e => { if (e.key.toLowerCase() !== 'o' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !st.book || navStack[navStack.length - 1] !== 'reader' || e.target.matches && e.target.matches('input,textarea,select')) return; e.preventDefault(); levelSet(SP.on || WB.on ? 0 : 1); });
{
  let sx = 0, sy = 0;
  spEl.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; SP.swiped = false; });
  spEl.addEventListener('pointerup', e => { if (PINCH.busy) { SP.swiped = true; return; } const dx = e.clientX - sx, dy = e.clientY - sy; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) { SP.swiped = true; spreadGo(spLeft(SP.p) + (dx < 0 ? 2 : -1)); } });
  spEl.addEventListener('click', e => { if (SP.swiped) return; const lf = e.target.closest('.leaf'); if (!lf || lf.style.visibility === 'hidden') return; const r = lf.querySelector('pre').getBoundingClientRect(), f = x => Math.max(0, Math.min(1, x)); spreadInto(+lf.dataset.p, f((e.clientX - r.left) / r.width), f((e.clientY - r.top) / r.height)); });
}

/*@dev*/
function showWhy() {
  const b = st.book, w = b && b.why; if (!w) return;
  const c = b.c, L = G.layout;
  $('why').textContent =
`Address A: ${BM.fmtInt(w.alen)} base-95 digits (top ${w.ahi.join(' ')} … low ${w.alo.join(' ')})
A = Q × ${BM.fmtInt(2 * L.shelves * L.perShelf)} + r, r = ${w.r}
  book    = r mod ${L.perShelf}  = ${w.r % L.perShelf}  -> Book ${w.r % L.perShelf + 1}
  shelf   = (r ÷ ${L.perShelf}) mod ${L.shelves} = ${Math.floor(w.r / L.perShelf) % L.shelves}  -> Shelf ${Math.floor(w.r / L.perShelf) % L.shelves + 1}
  gallery = r ÷ ${BM.fmtInt(L.shelves * L.perShelf)}  = ${Math.floor(w.r / (L.perShelf * L.shelves))}  -> ${sideName(Math.floor(w.r / (L.perShelf * L.shelves)))}
Book number = A + 1
Q has ${BM.fmtInt(w.qlen)} digits. Even digits -> floor code (${BM.fmtInt(w.flen)} digits), odd -> segment code (${BM.fmtInt(w.slen)} digits);
the top digits lie in rows, so that the library is as tall as it is wide.
Codes 0,1,2,3,4… mean 0,−1,1,−2,2…  -> floor ${numShort(c.floor)}, segment ${numShort(c.seg)}
Text = 4 Feistel rounds over A. Page ${b.page + 1} starts at character ${BM.fmtInt(b.page * BM.PAGE)}.`;
}
/*@/dev*/
/*@dev*/ $('rWhy').onclick = () => { if (navStack[navStack.length - 1] === 'rMore') goBack(); const w = $('why'); w.classList.toggle('hidden'); if (!w.classList.contains('hidden')) showWhy(); fitPage(); }; /*@/dev*/

// =====================================================================
// finder
// =====================================================================
let lastFind = null, findText = null, prevPlace = null, longText = null;   // longText: the latest search too long to keep, so that it can still be shared (share-app.js)
const expStr = x => BM.fmtInt(Math.round(x));
const MAXSTORE = 50000; // longer texts are not stored in bookmarks (browser storage is small)
function countHTML(cnt) {
  if (!isFinite(cnt.log10)) return '<p>No book can hold it from there.</p>';
  if (cnt.allBut > 2) return `<p>All but about 1 in 10<sup>${expStr(cnt.allBut)}</sup> books contain this passage somewhere.</p>`;
  const one = cnt.oneIn > 0.3 ? ` Pick a book at random: about 1 in 10<sup>${expStr(cnt.oneIn)}</sup> holds it.` : '';
  return `<p>About 10<sup>${expStr(cnt.log10)}</sup> books contain this exact passage.${one}</p>`;
}
function findOpts() {
  return { mode: $('fMode').value, surround: $('fSur').value, page: Math.max(1, Math.min(410, +$('fPage').value || 1)) - 1, line: Math.max(1, Math.min(40, +$('fLine').value || 1)) - 1, col: Math.max(1, Math.min(80, +$('fCol').value || 1)) - 1 };
}
async function runFind(copy) {
  const raw = findText != null ? findText : $('fText').value; const cl = BM.cleanText(raw);
  if (!cl.text.replace(/\n/g, '').length) { $('fOut').innerHTML = '<p class="small">Type some text first.</p>'; return; }
  const o = findOpts(); let mode = o.mode === 'auto' ? (cl.text.includes('\n') ? 'lines' : 'unbroken') : o.mode;
  let start = o.page * BM.PAGE + o.line * BM.COLS + (mode === 'unbroken' ? o.col : (mode === 'lines' || mode === 'wrap') ? o.col : 0), sd = nextSeed();
  if (copy && o.surround !== 'random') { start = Math.floor(uiRand() * 400) * BM.PAGE + Math.floor(uiRand() * 40) * BM.COLS; }
  $('fOut').innerHTML = '<p class="small">Searching…</p><progress id="fProg" max="1" value="0" class="hidden"></progress>';
  const t0 = performance.now();
  let r; try { r = await withWork('Finding the passage…', prog => call('find', { text: cl.text, start, mode, surround: o.surround, seed: sd }, m => { prog(m.progress); const p = $('fProg'); if (p) { p.classList.remove('hidden'); p.value = m.progress; } }), Math.max(10000, cl.text.length / 20)); }
  catch (e) { $('fOut').innerHTML = '<p class="small">' + esc(e.cancelled ? 'Cancelled.' : e.message) + '</p>'; return; }
  st.lastMs = performance.now() - t0;
  r.vols.forEach(v => { v.coords.floor = BM.sNorm(v.coords.floor); v.coords.seg = BM.sNorm(v.coords.seg); });
  const store = cl.text.length <= MAXSTORE;
  const recipeFor = k => ({ b: { k: 'f', t: store ? cl.text : '', st: start, md: mode, fl: o.surround, sd, v: k, big: !store }, df: 0, ds: 0 });
  lastFind = { r, vols: r.vols, recipeFor, start, passage: r.passage, text: cl.text };
  addRecent(raw, o); if (!store) longText = { sd, t: cl.text };
  const many = r.vols.length > 1, p0 = Math.floor(start / BM.PAGE), l0 = Math.floor(start % BM.PAGE / BM.COLS);
  $('fOut').innerHTML = `<div class="card"><div class="big">Found${many ? ': ' + r.vols.length + ' volumes' : ''}</div>
    ${cl.changed ? `<div class="small">${cl.changed} character(s) not in the library's 95 were changed to "?".</div>` : ''}
    ${many ? '<p class="small">The text is longer than one book, so it continues in the next volume, exactly where the last one stops. Each volume is a separate book with its own place.</p><p class="small" id="fApart">These volumes stand far apart. Only two short volumes, about half a book each, can be put side by side, and that takes a search of about half an hour on a computer, too long for a phone.</p>' : ''}
    ${r.vols.map((v, k) => `<div class="card vol"><b>${many ? 'Volume ' + (k + 1) + ' of ' + r.vols.length : 'The book'}</b><div>Floor ${numLink(v.coords.floor, 'Floor')}<br>Segment ${numLink(v.coords.seg, 'Segment')}</div><div>${esc(placeLine(v.coords).replace(/ · /g, ', '))}${k === 0 ? ', page ' + (p0 + 1) + ', line ' + (l0 + 1) : ', from page 1'}<br>Book number ${bookNumHTML(v.coords)}</div>
      ${countHTML(v.count)}<button type="button" class="pri" data-go="${k}" style="width:100%;min-height:48px;font-size:17px;margin-top:4px">Go there</button></div>`).slice(0, 60).join('')}
    ${r.vols.length > 60 ? '<p class="small">Showing the first 60 volumes.</p>' : ''}
    <p class="small">Each book is counted once, even if the passage appears in it more than once. A book is treated as one continuous string of 1,312,000 characters; the passage includes the spaces its layout adds.</p>
    <div class="row"><button type="button" id="fCopy">Another copy</button>${many ? '<button type="button" id="fBmAll">Bookmark all volumes</button>' : '<button type="button" id="fBm1">Bookmark</button>'}</div></div>`;
  $('fOut').querySelectorAll('[data-go]').forEach(b => b.onclick = () => goFound(+b.dataset.go));
  if (window.BabelFound) BabelFound.finder($('fOut'));
  $('fCopy').onclick = () => runFind(true);
  const bmAll = $('fBmAll') || $('fBm1'); bmAll.onclick = () => bookmarkSet(cl.text.slice(0, 30).replace(/\s+/g, ' ').trim() || 'Passage');
  if (!store) $('fOut').insertAdjacentHTML('beforeend', '<p class="small">This text is too long to keep in bookmarks after you close the page. The places are shown above; copy the numbers if you want to keep them.</p>');
  requestAnimationFrame(() => $('fOut').scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' }));
  recEvent('find', { len: cl.text.length, vols: r.vols.length, ms: Math.round(st.lastMs) });
}
function volSet() { return lastFind ? { vols: lastFind.vols, recipeFor: lastFind.recipeFor, passage: lastFind.passage, k: 0 } : null; }
// several volumes found together: the one he goes to is glow.find, the others are its .more
const alsoFound = list => list.map(c => ({ side: c.side, shelf: c.shelf, vol: c.vol, floor: c.floor, seg: c.seg, kind: 'also' }));
async function openVolume(set, k, page) {
  const v = set.vols[k]; if (!v) return; const s2 = Object.assign({}, set, { k });
  teleport(v.coords.floor, v.coords.seg, v.coords.side, set.recipeFor(k), v.coords.vol, true); lookAtBook(v.coords);
  glow.find = { side: v.coords.side, shelf: v.coords.shelf, vol: v.coords.vol, floor: v.coords.floor, seg: v.coords.seg, kind: 'find', more: alsoFound(set.vols.filter((_, i) => i !== k).map(x => x.coords)) }; refreshGlows();
  const first = k === 0 && lastFind && lastFind.r.content && set.vols === lastFind.vols;
  await openBookAt(v.coords, { content: first ? lastFind.r.content : null, why: first ? lastFind.r.why : null, runs: v.runs, page: page != null ? page : Math.floor(v.runs[0][0] / BM.PAGE), set: s2, passage: set.vols.length === 1 ? set.passage : null });
  if (st.book) st.book.recipe = set.recipeFor(k);
}
async function goFound(k) {
  if (!lastFind) return;
  prevPlace = { floor: st.floor, seg: st.seg, recipe: st.recipe, pose: { x: st.x, y: st.y, z: st.z, yaw: st.yaw, pitch: st.pitch } };
  $('bReturn').classList.remove('hidden'); $('bResults').classList.remove('hidden');
  await openVolume(volSet(), k || 0);
}
$('bReturn').onclick = () => { const p = prevPlace; if (!p) return; closeAll(); setPlace(p.floor, p.seg, p.recipe); Object.assign(st, p.pose); pl.vy = 0; glow.find = null; refreshGlows(); prevPlace = null; $('bReturn').classList.add('hidden'); toast('Back where you were.'); };
$('bResults').onclick = () => { closeAll(); openSheet('finder'); };
$('fGo').onclick = () => runFind(false);
$('fRand').onclick = async () => {
  const sd = nextSeed(); let c; try { c = await withWork('Choosing a book…', () => call('addr', { kind: 'rand', seed: sd }).then(r => r.coords)); } catch (e) { return; }
  c.floor = BM.sNorm(c.floor); c.seg = BM.sNorm(c.seg);
  teleport(c.floor, c.seg, c.side, { b: { k: 'r', sd }, df: 0, ds: 0 }, c.vol); openBookAt(c, { page: 0 });
};
$('fFile').onchange = async () => {
  const f = $('fFile').files[0]; if (!f) return;
  if (f.size > 50 * 1024 * 1024) { toast('That file is over 50 MB.'); return; }
  const bar = $('fFileProg'); bar.classList.remove('hidden'); bar.value = 0;
  const rd = new FileReader(); rd.onprogress = e => { if (e.lengthComputable) bar.value = e.loaded / e.total; };
  rd.onload = () => { findText = String(rd.result); bar.classList.add('hidden'); $('fText').value = findText.length > 20000 ? findText.slice(0, 20000) : findText; $('fText').readOnly = findText.length > 20000; $('fFileInfo').textContent = f.name + ': ' + BM.fmtInt(findText.length) + ' characters' + (findText.length > 20000 ? ' (the box shows the start)' : '') + '.'; $('fClearFile').classList.remove('hidden'); };
  rd.onerror = () => { bar.classList.add('hidden'); toast('Could not read that file.'); };
  rd.readAsText(f);
};
$('fClearFile').onclick = () => { findText = null; $('fText').readOnly = false; $('fFile').value = ''; $('fFileInfo').textContent = ''; $('fClearFile').classList.add('hidden'); };
$('fText').addEventListener('input', () => { if (findText != null && !$('fText').readOnly) findText = null; });
// recent searches
function addRecent(raw, o) { let R = LS.get('recent', []); const t = raw.slice(0, 2000); R = R.filter(x => x.t !== t); R.unshift({ t, o }); R = R.slice(0, 8); LS.set('recent', R); renderRecent(); }
function renderRecent() {
  const R = LS.get('recent', []), el = $('fRecent'); if (!el) return;
  el.innerHTML = R.length ? '<div class="card"><div class="big">Recent searches</div>' + R.map((x, i) => `<button type="button" class="li" data-rec="${i}">${esc(x.t.replace(/\s*\n\s*/g, ' / ').slice(0, 60))}</button>`).join('') + '</div>' : '';
  el.querySelectorAll('[data-rec]').forEach(b => b.onclick = () => { const x = R[+b.dataset.rec]; $('fClearFile').click(); $('fText').value = x.t; if (x.o) { $('fMode').value = x.o.mode || 'auto'; $('fSur').value = x.o.surround; $('fPage').value = x.o.page + 1; $('fLine').value = x.o.line + 1; $('fCol').value = x.o.col + 1; } });
}
$('fMode').addEventListener('change', () => {}); renderRecent();

// place the player: in front of a book slot (facing the shelves), or on the walkway by the rest area
function teleport(floor, seg, side, recipe, slot, keepFind) {
  frontGone();   // to another place in the library: not on the front page any more
  setPlace(floor, seg, recipe);
  st.x = slot == null ? tagX('kiosk', side) + (side ? -2.5 : 2.5) : slotX(slot, side);
  st.z = (side ? 1 : -1) * (wallZ() - 1.1); st.y = 0.03; st.pitch = 0; st.yaw = side ? Math.PI : 0;
  pl.vx = pl.vy = pl.vz = 0; pl.falling = false; pl.fallFrom = null; ensureSafe();
  if (!keepFind) { glow.find = null; }
  refreshGlows(); updateHud(true); recEvent('teleport', { side }); lobLeave();   // from the lobby, too
}

// after a teleport to a book: back from the wall far enough to see it, and looking at it (the dot is on it)
function lookAtBook(c) {
  const p = bookPoint(c.side, c.shelf, c.vol, 0, 0), dy = p.y - PH.EYE_S, back = Math.max(0.72, Math.min(1.7, Math.abs(dy))); st.z = (c.side ? 1 : -1) * (Math.abs(p.z) - 0.03 - back); ensureSafe(); st.pitch = Math.atan2(p.y - st.y - PH.EYE_S, Math.abs(st.z - p.z) + 0.04);
}

// =====================================================================
// the sign at the top, and the menu's tour, picture quality and "hide everything"
// =====================================================================
// floor and segment for the sign: short numbers as they are, huge ones as 1.24 x 10^1,297,384 (tap for every digit)
function hudPlace(floor, seg) {
  let long = false;
  const one = (s, label) => { const p = numParts(s), key = /data-full="([^"]+)"/.exec(numLink(s, label))[1]; if (!p.plain || p.text.length > 9) long = true;
    return `<button type="button" class="num-btn" data-full="${key}" data-l="${label}">${p.plain ? esc(p.text) : p.sign + p.m.slice(0, 4) + '<i>\u00d7</i>10<sup>' + p.e + '</sup>'}</button>`; };
  const h = one(floor, 'Floor') + one(seg, 'Segment'); $('wLine').classList.toggle('long', long); return h;
}
function shortPlace(floor, seg) { const w = $('wLine').classList.contains('long'), h = hudPlace(floor, seg).replace(/ data-l="(\w+)">/g, '>').replace(/<button/, 'Floor <button').replace(/<\/button><button/, '</button>, segment <button'); $('wLine').classList.toggle('long', w); return h; }
const cap1 = t => { t = String(t); return t[0].toUpperCase() + t.slice(1); };
function renderLook() {
  const L = window.LOOK || {}, tour = Array.isArray(L.tour) && typeof L.goTour === 'function' ? L.tour : [], q = Array.isArray(L.qualityNames) && typeof L.setQuality === 'function' ? L.qualityNames : [];
  $('tourBox').classList.toggle('hidden', !tour.length); $('qualBox').classList.toggle('hidden', !q.length);
  $('tourList').innerHTML = tour.map((t, i) => `<button type="button" data-tour="${i}">${esc(typeof t === 'string' ? t : t.name || t.title || t.label || 'View ' + (i + 1))}</button>`).join('');
  $('tourList').querySelectorAll('[data-tour]').forEach(b => b.onclick = async () => { closeAll(); try { await L.goTour(+b.dataset.tour); } catch (e) { logError('Tour: ' + e.message); } });
  $('qualSel').innerHTML = q.map(n => `<button type="button" data-qual="${esc(n)}" class="${n === qualChosen() ? 'on' : ''}" aria-pressed="${n === qualChosen()}">${esc(cap1(n))}</button>`).join('');
  $('qualNow').textContent = qualSays();
  $('qualNote').textContent = 'Auto changes the sharpness by itself so that it stays smooth.' + (q.includes('Safe') ? ' Safe is for phones that show a black or broken picture.' : '');
  $('qualSel').querySelectorAll('[data-qual]').forEach(b => b.onclick = () => { try { L.setQuality(b.dataset.qual); } catch (e) { logError('Picture quality: ' + e.message); } renderLook(); });
  shadeMenu();
}
$('bMenu').addEventListener('click', renderLook); $('bMenu').addEventListener('click', speedMenu);
// hide everything: you can still walk and look; a short tap (or any key) brings the buttons back
function photoMode(on) { document.body.classList.toggle('photo', on); recEvent('photo', on); }
$('bPhoto').onclick = () => { closeAll(); photoMode(true); };
(function photoTap() {
  let d = null; const on = () => document.body.classList.contains('photo');
  const far = e => { if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 9) d.moved = true; };   // a finger that moved was walking or looking
  addEventListener('pointerdown', e => { d = on() ? { x: e.clientX, y: e.clientY } : null; }, true); addEventListener('pointermove', far, true);
  addEventListener('pointerup', e => { far(e); if (d && !d.moved && on()) photoMode(false); d = null; }, true);
  addEventListener('keydown', e => { if (on() && !/^([wasd]|arrow.*|shift|control)$/i.test(e.key)) { photoMode(false); e.stopPropagation(); e.preventDefault(); } }, true);
})();
// the loading picture fades out, then goes for good (nothing of it is drawn or animated any more)
(function loadingGone() { const l = $('loading'), go = () => { if (l.classList.contains('hidden') && !FP.on) l.classList.add('gone'); }; l.addEventListener('transitionend', e => { if (e.target === l) go(); }); const t = setInterval(() => { go(); if (l.classList.contains('gone')) clearInterval(t); }, 3000); })();
