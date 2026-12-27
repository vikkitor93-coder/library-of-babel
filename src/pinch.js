// =====================================================================
// Two fingers on the panels: letters larger or smaller, the page nearer, both pages, the whole book, a picture from the gallery nearer. (On the view itself: play.js, pairTick; the map, the
// drawings and the paint page have their own; the ledger and the book in your hands: ledger.js, ledNear.) The browser's own zoom of the page stays off (touch-action of html, shell.html).
// =====================================================================
const PINCH = { busy: false };      // while two fingers are at work, and until the last one is up: no page is turned and nothing is tapped
function pinchPanel(el, o) { // o: start(x, y), move(f, x, y): f times as far apart as at the start, end(f)
  let g = null; const two = e => { const t = [...e.touches].filter(t => el.contains(t.target)); if (t.length < 2) return null; const [a, b] = t; return { d: Math.max(20, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; };
  el.addEventListener('touchstart', e => { const q = two(e); if (!q || g) return; if (e.cancelable) e.preventDefault(); g = { d: q.d, f: 1, on: false }; }, { passive: false });
  el.addEventListener('touchmove', e => { const q = g && two(e); if (!q) return; if (e.cancelable) e.preventDefault(); if (!g.on) { if (Math.abs(q.d - g.d) < 10) return; g.on = PINCH.busy = true; g.d = q.d; o.start(q.x, q.y); return; } g.f = q.d / g.d; o.move(g.f, q.x, q.y); }, { passive: false });
  const up = e => { if (g && !two(e)) { const k = g; g = null; if (k.on) o.end(k.f); } if (!e.touches.length && PINCH.busy) setTimeout(() => { PINCH.busy = false; }, 60); }; el.addEventListener('touchend', up); el.addEventListener('touchcancel', up);
}
{ // ---------- the reader ----------
  const pg = $('page'), sb = $('spBook'); let P = null;
  pinchPanel(pg, { // a printed page: nearer, as far as the fingers go; closer together than the whole page: both pages
    start(x, y) { const pre = $('pageText'), was = +pre.dataset.px, z = zoomed, k = pageNear; zoomed = false; pageNear = null; fitPage(); const fit = +pre.dataset.px, lh = parseFloat(pre.style.lineHeight) / SET; zoomed = z; pageNear = k; fitPage(); const r = pre.getBoundingClientRect(); P = { was, fit, lh, whole: !z, u: (x - r.left) / r.width, v: (y - r.top) / r.height }; },
    move(f, x, y) { const fs = Math.max(P.fit, Math.min(Math.max(34, P.fit * 2.5), P.was * f)); zoomed = fs > P.fit * 1.02; pageNear = zoomed ? { fs, lh: P.lh } : null; $('rZoom').classList.toggle('on', zoomed); fitPage(); const r = $('pageText').getBoundingClientRect(); pg.scrollLeft += r.left + P.u * r.width - x; pg.scrollTop += r.top + P.v * r.height - y; },
    end(f) { if (P.whole && f < 0.75) levelSet(1); }
  });
  pinchPanel($('spread'), { // both pages: apart goes in at that place, together shows the whole book
    start(x, y) { P = { x, y, t: sb.style.transform }; }, move(f) { sb.style.transform = P.t + ' scale(' + Math.max(0.7, Math.min(3, f)).toFixed(4) + ')'; },
    end(f) { sb.style.transform = P.t; if (f < 0.8) { levelSet(2); return; } if (f < 1.15) return; const at = [...sb.querySelectorAll('.leaf')].filter(l => l.style.visibility !== 'hidden').map(l => ({ l, r: l.querySelector('pre').getBoundingClientRect() })).sort((a, b) => Math.abs(a.r.left + a.r.width / 2 - P.x) - Math.abs(b.r.left + b.r.width / 2 - P.x))[0], in01 = v => Math.max(0, Math.min(1, v)); if (at) spreadInto(+at.l.dataset.p, in01((P.x - at.r.left) / at.r.width), in01((P.y - at.r.top) / at.r.height)); }
  });
  pinchPanel(flowEl, { // easy reading: larger and smaller letters, the line between the fingers stays there
    start() { P = { was: RV.size }; }, move(f, x, y) { const S = RV.sizes, want = P.was * f, n = S.reduce((a, s) => Math.abs(Math.log(s / want)) < Math.abs(Math.log(a / want)) ? s : a, S[0]); if (n === RV.size) return; const at = flowAt(y); RV.size = n; LS.set('rsize', n); flowLook(); if (at) flowPut(flowBlock(at.b), at.f, y - paperTop()); },
    end(f) { if (P.was === RV.sizes[0] && f < 0.75) levelSet(1); }
  });
}
{ // ---------- a picture of the gallery, in its panel ----------
  const b = $('lpBox'); let P = null;
  if (b) pinchPanel(b, {
    start(x, y) { const c = b.querySelector('canvas'); if (!c) { P = null; return; } const big = b.classList.contains('big'), r = c.getBoundingClientRect(), w = c.style.width; b.classList.remove('big'); c.style.width = ''; const fit = c.getBoundingClientRect().width; b.classList.toggle('big', big); c.style.width = w; P = { c, fit, was: r.width, u: (x - r.left) / r.width, v: (y - r.top) / r.height }; },
    move(f, x, y) { if (!P || !P.c.isConnected) return; const w = Math.max(P.fit, Math.min(P.fit * 8, P.was * f)), big = w > P.fit * 1.02; b.classList.toggle('big', big); P.c.style.width = big ? w.toFixed(1) + 'px' : ''; const r = P.c.getBoundingClientRect(); b.scrollLeft += r.left + P.u * r.width - x; b.scrollTop += r.top + P.v * r.height - y; }, end() { }
  });
}
document.addEventListener('gesturestart', e => e.preventDefault());      // Safari zooms the page although it is told not to
/*@dev*/ Object.assign(window.BabelLobby, { WALL, wallOpen }); /*@/dev*/
