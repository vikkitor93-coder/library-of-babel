// =====================================================================
// The guide: the page that explains everything (its words and entries: guide-data.js, one list). Nothing here is drawn or worked out before it is opened.
//   BabelGuide.open(chapter, entry)   opens it, at a chapter (walk rail rooms books find places lobby gallery make share imm set) and an entry, or at its first page
//   BabelGuide.show(chapter, entry)   "Show me": goes to the place and marks the thing (gdGo)      BabelGuide.steps()   First steps (guide-steps.js)
// The same entries stand in the ledger of immersive mode, as two pages of their own (LDP.guide, LDP.guide2).
// =====================================================================
const GD = { view: 'home', ch: null, it: null, q: '', keys: null, built: false, led: { ch: null, it: null }, go: 0 };
const gdKeys = () => GD.keys != null ? GD.keys : hasKeys(), gdItem = (c, i) => { const C = GUIDE.chapters.find(x => x.id === c), I = C && C.list.find(x => x.id === i); return I ? [C, I] : null; };
const gdThere = e => !e.has || !!window[e.has], gdList = C => C.list.filter(gdThere);   // an entry whose part of the page is not there (yet) is left out
const gdText = (e, keys, imm) => imm && e.im ? e.im : e.x || (keys && e.k ? e.k : e.p);
const gdSign = s => '<svg class="i" ' + (s.startsWith('i-') ? 'aria-hidden="true"><use href="#' + s + '"/>' : 'viewBox="0 0 24 24" aria-hidden="true">' + GSIGN[s]) + '</svg>';
const gdDrawing = (e, keys) => e.keys && keys ? e.keys.map(k => '<kbd>' + esc(k) + '</kbd>').join('') : gdSign(e.s).replace('class="i" aria', 'class="i" viewBox="0 0 24 24" aria');
const gdWide = () => innerWidth >= 900 && innerHeight >= 641;   // chapters, entries and the card side by side (guide.css)
const gdSeen = e => { const n = typeof e === 'string' ? document.querySelector(e) : e; if (!n) return null; const r = n.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(n).visibility !== 'hidden' ? n : null; };

function gdBuild() {
  if (GD.built) return; GD.built = true; const W = GUIDE.words, s = document.createElement('section'); s.id = 'guide'; s.className = 'sheet hidden'; s.setAttribute('aria-label', W.title); s.dataset.view = 'home';
  s.innerHTML = '<div class="sh-head"><button type="button" id="gdUp" aria-label="' + W.back + '"><svg class="i"><use href="#i-back"/></svg></button><h2 id="gdHead"></h2><button type="button" data-close aria-label="Close"><svg class="i"><use href="#i-close"/></svg></button></div>'
    + '<div id="gdBar"><input type="search" id="gdFind" placeholder="' + W.find + '" aria-label="' + W.find + '" autocomplete="off" enterkeyhint="search"></div><div id="gdBox"><nav id="gdHome" aria-label="' + W.all + '"></nav><div id="gdList"></div><div id="gdCard" aria-live="polite"></div></div>'
    + '<div id="gdFoot"><button type="button" class="pri" id="gdSteps"><b>' + W.steps + '</b><span>' + W.stepsSay + '</span></button><label><input type="checkbox" id="gdHints"> ' + W.hints + '</label></div>';
  $('menu').after(s); $('gdHome').innerHTML = GUIDE.chapters.map(c => '<button type="button" class="gdT" data-ch="' + c.id + '">' + gdSign(c.s) + '<b>' + c.t + '</b><span>' + c.d + '</span></button>').join('');
  s.querySelector('[data-close]').onclick = () => closeAll(); $('gdUp').onclick = () => goBack(); $('gdSteps').onclick = () => BabelGuide.steps(); $('gdHints').onchange = () => nearSet($('gdHints').checked);
  s.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const D = b.dataset;
    if (D.ch) gdTo('list', D.ch); else if (D.it) { const [c, i] = D.it.split('/'); gdTo('card', c, i); } else if (D.keys) { GD.keys = D.keys === '1'; gdDraw(); } else if (D.step) { const L = gdList(gdItem(GD.ch, GD.it)[0]), i = L.findIndex(x => x.id === GD.it) + +D.step; if (L[i]) gdTo('card', GD.ch, L[i].id); } else if (D.show) gdGo(GD.ch, GD.it); });
  $('gdFind').oninput = () => { GD.q = $('gdFind').value.trim(); GD.view = GD.q ? 'found' : 'home'; GD.it = null; if (!GD.q) GD.ch = null; gdDraw(); };
  $('gdFind').onkeydown = e => { if (e.key !== 'Enter') return; const b = GD.view === 'found' && $('gdList').querySelector('[data-it]'); if (b) { b.click(); if (!gdWide()) $('gdFind').blur(); } };
  addEventListener('resize', () => { if (!s.classList.contains('hidden')) gdDraw(); });
}
function gdTo(view, ch, it) { GD.view = view; GD.ch = ch || null; GD.it = it || null; if (view === 'list' && gdWide()) { const C = GUIDE.chapters.find(c => c.id === ch); GD.it = C ? gdList(C)[0].id : null; } if (view !== 'found') { if (view === 'home' || gdWide() && !GD.q) { GD.q = ''; $('gdFind').value = ''; } } gdDraw(); }
function gdOpen(ch, it) {
  if (ledIsOpen()) { ledClose(true); } gdBuild(); GD.q = ''; $('gdFind').value = ''; const C = GUIDE.chapters.find(c => c.id === ch); if (C && it && gdItem(ch, it)) gdTo('card', ch, it); else if (C) gdTo('list', ch); else if (gdWide()) gdTo('list', GUIDE.chapters[0].id); else gdTo('home'); openSheet('guide'); gdDraw();
}
// one level up, for the arrow, Esc and the phone's back button (goBack, play.js): true when there was one
function gdUpOne() {
  if (!GD.built) return false; if (GD.q && GD.view === 'card' && !gdWide()) { GD.view = 'found'; GD.it = null; gdDraw(); return true; } if (gdWide()) { if (!GD.q) return false; gdTo('list', GUIDE.chapters[0].id); return true; }
  if (GD.view === 'card') { gdTo('list', GD.ch); return true; } if (GD.view !== 'home') { gdTo('home'); return true; } return false;
}
// ---------- "How do I ...": every word asked for is looked for in the title, the other words an entry is known by, and its text ----------
const GDSMALL = new Set('how do i a an the to can what is my me it of in on for with and you where when does'.split(' '));
function gdSearch(q) {
  const words = q.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').split(/\s+/).filter(w => w && !GDSMALL.has(w)), out = []; if (!words.length) return out; const hit = (s, w) => { const L = String(s || '').toLowerCase().split(/[^\p{L}\p{N}]+/u), stem = w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : w; return L.includes(w) ? 1 : L.some(x => x.startsWith(stem)) ? 0.7 : 0; };
  for (const C of GUIDE.chapters) for (const e of gdList(C)) { let n = 0, all = true; for (const w of words) { const v = Math.max(6 * hit(e.t, w), 4 * hit(e.q, w), 2 * hit(C.t, w), 1.5 * hit([e.x, e.p, e.k].join(' '), w)); if (!v) all = false; n += v; } if (n) out.push([all ? n + 20 : n, C, e]); }
  const best = out.some(x => x[0] >= 20); return out.filter(x => !best || x[0] >= 20).sort((a, b) => b[0] - a[0]).slice(0, 8);
}
// ---------- drawing it ----------
function gdDraw() {
  const s = $('guide'), W = GUIDE.words, wide = gdWide(), C = GUIDE.chapters.find(c => c.id === GD.ch); if (!s) return;
  if (wide && GD.view === 'home') { GD.view = 'list'; GD.ch = GUIDE.chapters[0].id; GD.it = GUIDE.chapters[0].list[0].id; gdDraw(); return; }
  s.dataset.view = GD.view; $('gdHead').textContent = wide || GD.view === 'home' ? W.title : GD.view === 'found' ? W.found : C.t; $('gdUp').classList.toggle('hidden', GD.view === 'home' && navStack.length < 2); $('gdHints').checked = nearOn();
  $('gdHome').querySelectorAll('.gdT').forEach(b => b.classList.toggle('on', wide && !GD.q && b.dataset.ch === GD.ch));
  const F = GD.q ? gdSearch(GD.q) : null, rows = F ? F.map(([, c, e]) => [c, e]) : C ? gdList(C).map(e => [C, e]) : []; if (F && wide && !(GD.it && gdItem(GD.ch, GD.it)) && rows.length) { GD.ch = rows[0][0].id; GD.it = rows[0][1].id; }
  if (GD.view !== 'home') {
    $('gdList').innerHTML = rows.map(([c, e]) => '<button type="button" class="gdR' + (e.id === GD.it && c.id === GD.ch ? ' on' : '') + '" data-it="' + c.id + '/' + e.id + '">' + gdSign(e.s) + '<span>' + e.t + (F ? '<small>' + c.t + '</small>' : '') + '</span></button>').join('') || '<p>' + W.none + '</p>';
    const H = $('gdBox').clientHeight - (parseFloat(getComputedStyle($('gdBox')).paddingTop) || 0), n = Math.max(1, rows.length), least = wide ? 32 : 44, gap = innerHeight <= 520 ? 4 : 6, fit = Math.max(1, Math.floor((H + gap) / (least + gap))), cols = wide ? 1 : Math.min(3, Math.ceil(n / fit)); s.style.setProperty('--rows', Math.ceil(n / cols));
  }
  const I = GD.it && gdItem(GD.ch, GD.it); if (I) gdCard(I[0], I[1]); else $('gdCard').textContent = '';
}
function gdCard(C, e) {
  const W = GUIDE.words, keys = gdKeys(), L = gdList(C), i = L.indexOf(e), two = !e.x && !e.only && !(IMM.on && e.im), wh = e.w && GUIDE.where[e.w];
  $('gdCard').innerHTML = '<article class="gdC"><div class="gdD">' + gdDrawing(e, keys) + '</div><h3>' + e.t + '</h3><p class="x">' + gdText(e, keys, IMM.on) + '</p>' + (wh && !(IMM.on && e.im) ? '<p class="w">' + W.where + ' <b>' + wh[0] + '</b></p>' : '<span></span>') + '</article><div class="gdA"><button type="button" class="nx" data-step="-1" aria-label="' + W.prev + '"' + (i > 0 ? '' : ' disabled') + '><svg class="i"><use href="#i-back"/></svg></button>'
    + (gdCan(e) ? '<button type="button" class="pri" data-show="1">' + W.show + '</button>' : '<span class="sp"></span>') + (two ? '<div class="seg" role="group"><button type="button" data-keys="0"' + (keys ? '' : ' class="on"') + '>' + W.touch + '</button><button type="button" data-keys="1"' + (keys ? ' class="on"' : '') + '>' + W.keys + '</button></div>' : '')
    + '<button type="button" class="nx" data-step="1" aria-label="' + W.next + '"' + (i < L.length - 1 ? '' : ' disabled') + '><svg class="i"><use href="#i-next"/></svg></button></div>';
}
// ---------- "Show me" ----------
// can it be shown here and now? A round button that a PC has not, or that immersive mode took away, cannot
function gdCan(e) { const g = e.go; if (!g) return false; if (g.on && !g.lob && !g.gal && g.lob !== '') return !IMM.on && !(hasKeys() && $(g.on.slice(1)) && $(g.on.slice(1)).closest('#ctrl')); if (IMM.on && g.press === '#bMap' && e.im) return true; return !((g.lob != null || g.gal) && (window.__noLobby || LOB.failed)); }
const gdWait = (f, ms) => new Promise(r => { const t0 = performance.now(), go = () => { let v = null; try { v = f(); } catch (e) { } if (v || performance.now() - t0 > ms) r(v); else setTimeout(go, 80); }; go(); });
async function gdLibrary() { // stand in the library, whatever was open
  if (FP.on) { if (!FP.ready) { toast(GUIDE.words.wait, 2500); if (!await gdWait(() => FP.ready, 40000)) return false; } FP.goal = 'library'; closeAll(); frontGone(); } else closeAll();
  if (LOB.on) lobLeave(); return !!await gdWait(() => START.done && !LOB.on && !FP.on && scene3, 60000);
}
// the place in this segment from which a thing of this kind can be used: tried out with the same line of sight that Use takes
async function gdBefore(kind) {
  const side = sideOf(st.z), keep = [st.x, st.y, st.z, st.yaw, st.pitch], put = (x, z, tx, ty, tz) => { st.x = x; st.z = z; st.y = 0.03; st.yaw = Math.atan2(x - tx, z - tz); st.pitch = Math.atan2(ty - st.y - pl.eye, Math.hypot(tx - x, tz - z)); ensureSafe(); return Math.hypot(st.x - x, st.z - z) < 0.12; };
  if (pose) endPose(); if (pl.crouch) setCrouch(false); const good = () => { const r = centerHit(); return r && (kind === 'shelf' ? r.books && !r.empty : r.o && r.o.inter === kind); };
  GD.tried = [];
  if (kind === 'shelf' || kind === 'lean') { const s = side ? 1 : -1; for (const x of [st.x, G.segLen / 2, G.segLen * 0.3, G.segLen * 0.7]) { if (x < 1 || x > G.segLen - 1) continue; if (kind === 'shelf' ? put(x, s * 16.7, x, 1.4, s * 18) && good() : put(x, s * (railZ() + 0.75), x, 1.05, s * railZ()) && good()) return true; } }
  else for (const room of ['bedroom', 'bathroom']) { // the rooms are only there once one stands in them and a picture was drawn
    const v = LK.tour.find(t => t.view === room).pos; st.x = side ? G.segLen - v[0] : v[0]; st.z = side ? -v[1] : v[1]; st.y = 0.03; st.yaw = v[2] + (side ? Math.PI : 0); st.pitch = v[3]; ensureSafe(); const n0 = GOOD.t; await gdWait(() => GOOD.t > n0, 1500); await new Promise(r => setTimeout(r, 350)); const rx = st.x, rz = st.z;
    for (const o of TPL.objects.filter(o => o.inter === kind)) { // its middle, then towards its ends: a blanket or a person may lie in the way
    const M = cellMatrix(0, 0, side).multiply(objMatrix(o, TPL)), h = eff(o, TPL).s, at = (u, v, w) => new THREE.Vector3(u * h[0], v * h[1], w * h[2]).applyMatrix4(M), mid = at(0, 0, 0), T = [mid, at(0.3, 0.3, 0), at(-0.3, 0.3, 0), at(0, 0.3, 0.3), at(0, 0.3, -0.3)];
    for (const d of [1.25, 0.95, 1.6, 0.7]) for (let a = 0; a < 8; a++) { if (Math.hypot(mid.x - rx, mid.z - rz) > 11) continue; const x = mid.x + Math.sin(a * Math.PI / 4) * d, z = mid.z + Math.cos(a * Math.PI / 4) * d; if (!put(x, z, mid.x, mid.y, mid.z)) continue; for (const q of T) { put(x, z, q.x, q.y, q.z); if (good()) return true; /*@dev*/ const r = centerHit(); GD.tried.push([o.id, d, a, r ? r.person ? 'person' : r.o ? r.o.id : r.item ? 'item' : 'wall' : 'nothing'].join(' ')); /*@/dev*/ } }
    } }
  [st.x, st.y, st.z, st.yaw, st.pitch] = keep; return false;
}
async function gdLobby(id, gal) { // in the lobby, before one of its things
  const t = id && LOBBY.THINGS.find(q => q.id === id), a = t ? t.r * Math.PI / 180 : 0, d = !t ? 0 : t.kind === 'door' ? 2.6 : t.kind === 'case' ? 2.4 : 1.7, at = gal ? LOBGAL : t && t.kind !== 'bench' ? [t.x + Math.sin(a) * d, t.z + Math.cos(a) * d, a] : null;
  if (!LOB.on) { if (FP.on && !FP.ready) { toast(GUIDE.words.wait, 2500); if (!await gdWait(() => FP.ready, 40000)) return false; } if (FP.on) FP.goal = 'lobby'; closeAll(); await lobGo(at || undefined); } else { closeAll(); if (at) lobGlide(at[0], at[1], at[2], t && t.kind === 'table' ? -0.4 : -0.1); }
  if (!await gdWait(() => LOB.on && !LOB.glide, 60000)) return false; const p = gal ? LOB.B.picks.filter(q => q.what === 'picture' && !q.off).sort((a, b) => Math.hypot(a.x - LOB.me.x, a.z - LOB.me.z) - Math.hypot(b.x - LOB.me.x, b.z - LOB.me.z))[0] : id && (!t || t.kind === 'bench') && LOB.B.picks.find(q => q.id === id); if (p) { lobFront(p, p.what === 'picture' ? wallStep(p.n) : p.what === 'bench' ? 1.5 : 1.9, p.what === 'mirror' ? 1.5 : null); return !!await gdWait(() => !LOB.glide, 5000); } if (t && LOB.me) LOB.me.pitch = t.kind === 'bench' || t.kind === 'table' ? -0.45 : t.kind === 'desk' ? -0.3 : -0.05; return true;
}
async function gdGo(ch, it) {
  const q = gdItem(ch, it), g = q && q[1].go; if (!g || !gdCan(q[1])) return false; const me = ++GD.go, e = q[1], front = FP.on; lineOff(); let ok = true, ring = null;
  const click = async s => { const b = await gdWait(() => gdSeen(s), 6000); if (b) b.click(); return !!b; };
  if (g.menu || g.press || g.book || g.paint) closeAll();
  if (g.front) { if (!FP.on) frontShow(g.front === 'books' ? 'books' : null); else { closeAll(); FP.show(g.front === 'books' ? 'books' : 'home'); } ring = g.front === 'books' ? null : '#fhAdd'; }
  else if (g.lib) { ok = await gdLibrary(); if (ok) { settleAnchor(); ok = await gdBefore(g.lib); updateHud(true); } ring = 'thing'; }
  else if (g.view) { ok = await gdLibrary(); const v = LK.tour.find(x => x.view === g.view); if (ok && v) { const s = sideOf(st.z), p = v.pos; st.x = s ? G.segLen - p[0] : p[0]; st.z = s ? -p[1] : p[1]; st.y = 0.03; st.yaw = p[2] + (s ? Math.PI : 0); st.pitch = p[3]; ensureSafe(); updateHud(true); } ring = '#stairs'; }
  else if (g.lob != null || g.gal) { ok = await gdLobby(g.lob, g.gal); ring = g.on || 'thing'; }
  else if (g.menu) { if (front) { if (!await gdLibrary()) ok = false; } if (ok) { $('bMenu').click(); ring = g.menu; } }
  else if (g.paint) { BabelPaint.open(); ring = g.paint; }
  else if (g.book) { ok = !!(st.book || await gdBook()); if (ok && g.book === '#rNext' && RV.on) easySet(false); if (ok && g.then) { await click(g.book); ring = g.then; } else ring = g.book; if (ok) await gdWait(() => gdSeen(ring), 4000); }
  else if (g.press) { if (front && g.press === '#bMap') openMap(); else if (g.press === '#bFind') openSheet('finder'); else $(g.press.slice(1)).click(); if (g.then) await click(g.then); ring = g.see; }
  else if (g.on) { if (FP.on) ok = await gdLibrary(); else closeAll(); ring = g.on; }
  if (me !== GD.go) return false; if (!ok) { toast(GUIDE.words.fail, 3000); return false; }
  const el = ring && ring !== 'thing' ? await gdWait(() => gdSeen(ring), 3000) : null; if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center' });
  lineShow({ text: gdText(e, hasKeys(), IMM.on), acts: [[GUIDE.words.title, () => gdOpen(ch, it), 1], ['\u2715', lineOff]], ring, ms: 14000 }); return true;
}
async function gdBook() { // some book to look at: one that is worth it
  const b = FRONT_BOOKS[0]; await frontRead(b.id); return gdWait(() => st.book && gdSeen('#reader'), 20000);
}
// ---------- the pages of the ledger (ledger.js, ledger-pages.js) ----------
const _gdP = new Map();
function gdInk(g, s, x, y, size, c) { // a sign drawn on a page: its lines, read once from the same drawing as on the screen
  let P = _gdP.get(s); if (!P) { P = []; const box = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); box.innerHTML = s.startsWith('i-') ? $(s).innerHTML : GSIGN[s]; const n = (e, k) => +e.getAttribute(k) || 0; box.querySelectorAll('path,circle,rect').forEach(e => { const q = new Path2D(e.tagName === 'path' ? e.getAttribute('d') : ''); if (e.tagName === 'circle') q.arc(n(e, 'cx'), n(e, 'cy'), n(e, 'r'), 0, 7); if (e.tagName === 'rect') q.rect(n(e, 'x'), n(e, 'y'), n(e, 'width'), n(e, 'height')); P.push(q); }); _gdP.set(s, P); }
  g.save(); g.translate(x, y); g.scale(size / 24, size / 24); g.lineWidth = 24 / size * 1.3; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = c; for (const q of P) g.stroke(q); g.restore();
}
LDP.guide = (g, P) => {
  const L = GD.led, C = GUIDE.chapters.find(c => c.id === L.ch), one = ledRefresh; pgTitle(g, P, C ? C.t : GUIDE.words.title, C ? null : 'tap a line');
  const rows = C ? gdList(C) : GUIDE.chapters, h = Math.min(29, 336 / (rows.length + (C ? 1 : 0)));
  rows.forEach((r, i) => { const y = 84 + i * h, on = C && L.it === r.id; gdInk(g, r.s, 24, y - 15, 17, on ? LDI.red : LDI.pencil); pgT(g, P, r.t, 50, y, 21, { max: 232, c: on ? LDI.red : LDI.ink }); pgHot(P, 18, y - h + 7, 264, h, () => { if (C) { L.it = r.id; one(P.page); one(P.page + 1); if (!LEDG.two) ledGo(P.page + 1); } else { L.ch = r.id; L.it = gdList(r)[0].id; one(P.page); one(P.page + 1); } }); });
  if (C) pgBox(g, P, 24, 404, 112, 24, GUIDE.words.all, () => { L.ch = L.it = null; one(P.page); one(P.page + 1); }, -1, 13);
};
LDP.guide2 = (g, P) => {
  const L = GD.led, q = L.it && gdItem(L.ch, L.it); if (!q) { pgT(g, P, GUIDE.words.steps, 28, 104, 26); pgWrap(g, P, GUIDE.words.stepsSay + '.', 28, 134, 19, 240, 24, { c: LDI.soft }); pgBox(g, P, 28, 176, 110, 28, GUIDE.words.show, () => { ledClose(true); BabelGuide.steps(); }, -1, 14); return; }
  const [C, e] = q, keys = !IMM.touchDev; pgTitle(g, P, e.t); if (e.keys && keys) { let x = 28; for (const k of e.keys) { g.font = "500 18px " + LDF.sign; const w = Math.max(30, g.measureText(k).width + 16); g.strokeStyle = LDI.ink; g.lineWidth = 1.4; g.strokeRect(x, 74, w, 30); pgT(g, P, k, x + w / 2, 95, 18, { f: 'sign', a: 'center' }); x += w + 8; } } else gdInk(g, e.s, 116, 66, 66, LDI.pencil);
  const y = pgWrap(g, P, gdText(e, keys, true), 26, e.keys && keys ? 138 : 164, 20, 250, 25), wh = e.w && !e.im && GUIDE.where[e.w]; if (wh) pgWrap(g, P, GUIDE.words.where + ' ' + wh[0] + '.', 26, y + 8, 16, 250, 20, { c: LDI.soft });
  if (gdCan(e)) pgBox(g, P, 26, 402, 100, 26, GUIDE.words.show, () => { ledClose(true); gdGo(C.id, e.id); }, -1, 14); const I = gdList(C), i = I.indexOf(e); if (I[i + 1]) pgBox(g, P, 176, 402, 100, 26, GUIDE.words.next, () => { L.it = I[i + 1].id; ledRefresh(P.page); ledRefresh(P.page - 1); }, 1, 14);
};
{
  const m = document.createElement('button'); m.type = 'button'; m.id = 'bGuide'; m.className = 'big2'; m.innerHTML = '<b>' + GUIDE.words.menu + '</b><span>' + GUIDE.words.menuSay + '</span>'; m.onclick = () => gdOpen(); $('bFront').after(m);   // the one entry in the menu
}
window.BabelGuide = { open: gdOpen, up: gdUpOne, show: gdGo, steps: () => stepsStart(0), GUIDE, GSIGN, GD, search: gdSearch, can: gdCan };
