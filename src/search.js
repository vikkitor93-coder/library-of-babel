// =====================================================================
// Search inside the open book: the magnifier in the reader's bar, or Ctrl+F. One rule for every book and every view: the letters of its 410 pages are searched (worker.js, 'seek'), small and
// capital letters, accents, line and page ends make no difference. A line to type in lies over the head of the reader, so nothing under it moves; the list hangs from it and ends where the
// phone's keyboard begins. After a jump the list folds away, and one tap leads back to where he was reading.
// =====================================================================
const SK = { on: false, list: false, q: '', n: 0, parts: [], cur: -1, from: null, seq: 0, ver: 0, keys: 0, all: false, busy: false, ms: 0, out: false, exact: false, words: false, ROW: 58 };
{
  const ic = n => `<svg class="i"><use href="#i-${n}"/></svg>`;
  $('reader').insertAdjacentHTML('beforeend', `<div id="rSeek" class="hidden" role="search" aria-label="Search in this book"><div id="skBar"><div class="a">${ic('find')}<input id="skIn" type="text" enterkeyhint="search" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Search in this book" aria-label="Search in this book"><button type="button" id="skX" aria-label="Close the search">${ic('close')}</button></div>
<div class="b"><button type="button" id="skBack" class="hidden"></button><span id="skN" role="status"></span><button type="button" id="skL" aria-expanded="false" aria-controls="skBox">List</button><button type="button" id="skUp" aria-label="Previous place">${ic('up')}</button><button type="button" id="skDn" aria-label="Next place">${ic('down')}</button></div></div>
<div id="skBox" class="hidden"><div id="skWord" class="hidden" aria-live="polite"></div><div id="skOpt"><button type="button" id="skExact" aria-pressed="false">Exact letters</button><button type="button" id="skWords" aria-pressed="false">Whole words</button><button type="button" id="skAll" aria-pressed="false">All volumes</button></div><div id="skOut" tabindex="-1"><div id="skRows"></div></div></div></div>`);
  $('whole').insertAdjacentHTML('beforeend', '<canvas id="wbHits" aria-hidden="true"></canvas>');
}
const skEl = $('rSeek'), skCount = n => BM.fmtInt(n) + (n === 1 ? ' place' : ' places');

// ---------- words in their own letters (ownletters.js): {c~kniga} on the page is drawn as the word itself. Without that module every page is what it is ----------
const skMarks = l => typeof SCRIPTS !== 'undefined' && l.includes('~') ? SCRIPTS.line(l) : [], skDrawn = l => typeof SCRIPTS !== 'undefined' && SCRIPTS.show() ? skMarks(l).filter(p => SCRIPTS.can(p.s, p.t)) : [];   // [{ a, b, t }]: letters a to b stand for t
const skLine = (C, row) => { const a = row * BM.COLS, e = a + BM.COLS; for (let i = a; i < e; i++) if (C[i] === 91) return BM.textOf(C, a, e); return ''; };   // a line of the book, if it has a brace in it
function skMarkAt(C, s) { const row = Math.floor(s / BM.COLS), a = row * BM.COLS, m = skMarks(skLine(C, row)).find(p => s >= a + p.a && s < a + p.b); return m ? { t: m.t, s: a + m.a, e: a + m.b } : null; }
const skSpell = t => { const f = frontFold(t); return frontCant(t).length ? f.replace(/[?*]/g, '\x01') : f; };   // \x01: a letter that no spelling gives back; nothing typed can meet it
async function skOwn(b) { // every such word of the book: its place, the word, its spelling and the one with bare letters. In short pieces of time
  if (typeof SCRIPTS === 'undefined') return null; const C = b.content, A = [], B = [], T = [], W = [], V = []; let t0 = performance.now();
  for (let i = 0; i < BM.N - 4; i++) { if (C[i] !== 91 || C[i + 2] !== 94) continue; const row = Math.floor(i / BM.COLS), a = row * BM.COLS; for (const p of skMarks(BM.textOf(C, a, a + BM.COLS))) { A.push(a + p.a); B.push(a + p.b); T.push(p.t); W.push(skSpell(p.t)); V.push(skSpell(skBare(p.t))); } i = a + BM.COLS - 1; if (performance.now() - t0 > 7) { await new Promise(r => setTimeout(r, 0)); if (st.book !== b) return null; t0 = performance.now(); } }
  return A.length ? { A, B, T, W, V } : null;
}
// a cut-out of the book as text: the marks turned back, and nothing left of one that was cut through
const skNice = s => { s = s.replace(/^[^{}\s]*\}/, '').replace(/\{[a-zA-Z]~[^}\s]*$/, ''); return typeof SCRIPTS !== 'undefined' && SCRIPTS.show() ? SCRIPTS.text(s) : s; };

// ---------- what is looked for ----------
// the same text in the ways a page may spell it: spelled out as the books here do it (K\u00f6ln = Koeln), and with the bare letters (Koln)
const skBare = s => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[\u00f8\u00d8]/g, c => c === '\u00f8' ? 'o' : 'O');
function skForm(s, soft) { let q = '', gap = []; for (const c of s.replace(/\s+/g, ' ').trim()) if (c === ' ') gap.push(q.length - 1); else q += c; return { q, gap, soft: !!soft }; }
function skForms(text, soft) {
  const low = s => SK.exact ? s : s.toLowerCase(), a = low(frontFold(text)), b = low(frontFold(skBare(text))), out = [skForm(a)]; if (SK.exact) return out;
  if (b !== a) out.push(skForm(b)); if (soft) out.push(skForm(b, true)); return out;
}
// Where a text of the shelf writes a single letter with two on the page (\u00f6 = oe): the places of the second ones. So \u201cschon\u201d finds \u201csch\u00f6n\u201d there, but not \u201cschoen\u201d in a book that has it so.
// Worked out in short pieces of time, when the search is opened
const SK_TWO = /[\u00e4\u00f6\u00fc\u00e5\u00f8\u00c4\u00d6\u00dc\u00c5\u00d8]/;
async function skSoft(b) {
  const B = b.fb; if (!B || !B.src || !SK_TWO.test(B.src)) return null; const F = flowMake(B), out = []; let t0 = performance.now();
  for (let i = 0; i < F.blocks.length; i++) {
    const x = F.blocks[i]; if (x.toc || !SK_TWO.test(x.t)) continue; const S = skSpots(b, i, true); if (S) for (let k = 1; k < S.P.length; k++) if (S.T[k] === S.T[k - 1] && SK_TWO.test(x.t[S.T[k]])) out.push(S.P[k]);
    if (performance.now() - t0 > 7) { await new Promise(r => setTimeout(r, 0)); if (st.book !== b) return null; t0 = performance.now(); }
  }
  return out.length ? Uint32Array.from(out) : null;
}
// the letters of the book go to the worker once. b.sk: { key, soft }
function skReady(b) { return b.sk || (b.sk = (async () => { const soft = await skSoft(b), own = await skOwn(b), key = 'b' + (++SK.keys); b.skOwn = own; await call('seek', { key, content: b.content, soft, cut: skDict(b), own: own && { A: own.A, B: own.B, W: own.W, V: own.V } }); return { key, soft: !!soft || !!own && own.V.some((v, i) => v !== own.W[i]) }; })()); }
async function skAsk(b, text) {
  for (let n = 0; ; n++) { const k = await skReady(b), r = await call('seek', { key: k.key, forms: skForms(text, k.soft), exact: SK.exact, words: SK.words }); if (!r.need || n) return r; b.sk = null; }   // need: the worker was started anew
}
// letters this library has none for (Chinese, say) stand as ? on every page. In a text of the shelf the real letters are known: there they are looked for
function skReal(b, text) {
  const q = text.replace(/\s+/g, ' ').trim().toLowerCase(), out = [], own = b.skOwn; if (own) own.T.forEach((t, i) => { if (t.toLowerCase().includes(q)) out.push(own.A[i], own.B[i]); }); if (out.length || !b.fb || !b.fb.src) return Uint32Array.from(out); const F = flowMake(b.fb);
  F.blocks.forEach((x, i) => { if (x.toc) return; const t = x.t.toLowerCase(); if (t.length !== x.t.length) return; for (let at = t.indexOf(q); at >= 0; at = t.indexOf(q, at + q.length)) { const S = skSpots(b, i); if (!S) return; const a = S.T.findIndex(v => v >= at); let z = a; while (z + 1 < S.T.length && S.T[z + 1] < at + q.length) z++; if (a >= 0 && S.P[z] >= S.P[a]) out.push(S.P[a], S.P[z] + 1); } });
  return Uint32Array.from(out);
}

// ---------- from the pages to the reading view ----------
const skFlowOf = b => flowMake(easyBook(b));
const skStart = x => x.at ? x.at.length ? x.at[0] : BM.N : x.s;
// A volume of a dictionary has two columns of 38 letters on a page (dict-book.js), and its articles are the blocks of the reading view (x.a: which one; spots: where each begins). Its lines end
// where words end, and a line of one column does not go on in the other
const skDict = b => !!(b.fb && b.fb.spots && b.fb.arts), skTrue = b => !!b.fb && (!!b.fb.src || skDict(b));   // skTrue: the real letters of the text are known
function skColumn(C, p, off, n) { // the next n letters down the column, and on into the next one, as the library spells them: [codes, places]. A word in its own letters has its place at the beginning of its mark
  const L = [], at = []; let y = off / BM.COLS | 0, c = off % BM.COLS >= 40 ? 1 : 0;
  while (L.length < n && p < BM.PAGES) { const row = p * BM.LINES + y, a = row * BM.COLS + c * 42, D = skMarks(skLine(C, row)); for (let x = 0; x < 38; x++) { const m = D.find(q => q.a === c * 42 + x); if (m) { for (const f of frontFold(m.t)) if (f !== ' ') { L.push(f.charCodeAt(0)); at.push(a + x); } x = m.b - c * 42 - 1; } else if (C[a + x]) { L.push(C[a + x] + 32); at.push(a + x); } } if (++y >= BM.LINES) { y = 2; if (++c > 1) { c = 0; p++; } } }
  return [L, at];
}
function skArticle(b, x) { // the letters of an article: what the page has no letter for is left out there, so the two are laid side by side and joined again after a gap
  if (x.a == null) return null; const from = [], f = frontFold(x.t, from), F = []; for (let j = 0; j < f.length; j++) if (f[j] !== ' ') F.push(j); const [L, at] = skColumn(b.content, b.fb.spots[x.a][0], b.fb.spots[x.a][1], F.length + 40), P = [], T = [], same = (i, j) => i < L.length && j < F.length && L[i] === f.charCodeAt(F[j]);
  for (let i = 0, j = 0; i < L.length && j < F.length;) { if (same(i, j)) { P.push(at[i++]); T.push(from[F[j++]]); continue; } let d = 1; for (; d < 60; d++) { let q = 0; while (q < 4 && same(i, j + d + q)) q++; if (q === 4) { j += d; break; } q = 0; while (q < 4 && same(i + d + q, j)) q++; if (q === 4) { i += d; break; } } if (d === 60) break; }
  return P.length ? { P, T } : null;
}
// every letter of a block that is not a blank: P = its place in the book, T = its place in the block's text. null: the block cannot be matched (the contents)
function skSpots(b, i, once) {
  const x = skFlowOf(b).blocks[i]; if (x.spots !== undefined) return x.spots; if (skDict(b)) return x.spots = skArticle(b, x); const P = [], T = []; let ok = !x.toc;
  if (x.at) { for (let j = 0; j < x.t.length; j++) if (x.t[j] !== ' ') { P.push(x.at[j]); T.push(j); } ok = x.at.length > 0; }
  else if (ok) { const at = [], f = frontFold(x.t, at), C = b.fb.str; let c = x.s; for (let j = 0; ok && j < f.length; j++) { if (f[j] === ' ' || f[j] === '\n') continue; while (C[c] === ' ') c++; if (C[c] !== f[j]) ok = false; else { P.push(c++); T.push(at[j]); } } }
  const S = ok ? { P, T } : null; if (!once) x.spots = S; return S;
}
const skFind = (n, less) => { let a = 0, z = n; while (a < z) { const m = (a + z) >> 1; if (less(m)) a = m + 1; else z = m; } return a; };   // the first of n for which less() is false
// the block with letter s of the book, or -1 (a page the reading view leaves out: the title, noise, an empty one)
function skBlock(b, s) {
  if (skDict(b)) { const key = (p, off) => p * 80 + (off % BM.COLS >= 40 ? 40 : 0) + (off / BM.COLS | 0), k = key(s / BM.PAGE | 0, s % BM.PAGE), D = b.fb.spots, a = skFind(D.length, m => key(D[m][0], D[m][1]) <= k) - 1; if (a < 0 || s % BM.PAGE < 2 * BM.COLS) return -1; const F = skFlowOf(b); if (!F.ofArt) { F.ofArt = []; F.blocks.forEach((x, i) => { if (x.a != null) F.ofArt[x.a] = i; }); } return F.ofArt[a]; }
  const L = skFlowOf(b).blocks, i = skFind(L.length, m => skStart(L[m]) <= s) - 1; if (i < 0) return -1; if (L[i].toc) return L[i + 1] && L[i + 1].p === (s / BM.PAGE | 0) || s < L[i].s + BM.PAGE ? i : -1; const S = skSpots(b, i); return S && S.P.length && s <= S.P[S.P.length - 1] ? i : -1; }

// ---------- the marks ----------
// R: [[from, to, class, number]] in the letters of el, in order. The small page numbers of the reading view do not count
function skWrap(el, R) {
  if (!R.length) return; const W = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentNode.classList.contains('pm') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT }), L = []; let at = 0; for (let n = W.nextNode(); n; n = W.nextNode()) { L.push([n, at]); at += n.length; }
  let k = L.length - 1; for (let r = R.length - 1; r >= 0; r--) { const [a, z, cls, i] = R[r]; while (k > 0 && L[k][1] >= z) k--;
    for (let j = k; j >= 0 && L[j][1] + L[j][0].length > a; j--) { const n = L[j][0], s0 = L[j][1], x = Math.max(0, a - s0), y = Math.min(n.length, z - s0); if (y <= x) continue; if (y < n.length) n.splitText(y); const t = x ? n.splitText(x) : n, m = document.createElement('mark'); m.className = cls; if (i != null) m.dataset.h = i; t.replaceWith(m); m.appendChild(t); if (!x) L[j][0] = { length: 0 }; } }
}
function skStrip(root, cls) { const P = new Set(); root.querySelectorAll('mark.' + cls).forEach(m => { P.add(m.parentNode); m.replaceWith(...m.childNodes); }); P.forEach(p => p.normalize()); }
const skHits = () => { const p = SK.parts.find(x => x.k === SK.k); return p ? p.hits : null; };
// letters from .. to of the book, cut to page p, as places in the text of a page as it is drawn (40 lines with a line break after each), without the blanks at the ends of the lines. A word in its own
// letters has another length than its mark: X.D = those of a line, X.at = where the line begins in what is drawn
function skLook(C, p) { const at = [], D = []; let n = 0; for (let l = 0; l < BM.LINES; l++) { const m = skDrawn(skLine(C, p * BM.LINES + l)); at.push(n); D.push(m); n += BM.COLS + 1; for (const q of m) n += q.t.length - (q.b - q.a); } return { at, D }; }
function skCol(D, c, end) { let j = c; for (const q of D) { if (c >= q.b) j += q.t.length - (q.b - q.a); else if (c > q.a) return j + (end ? q.a + q.t.length - c : q.a - c); } return j; }   // letter c of a line -> its place in the drawn line; inside a mark: the beginning or the end of the word
function skOnPage(C, p, s, e, X) {
  const s0 = p * BM.PAGE, out = []; X = X || skLook(C, p); s = Math.max(s, s0); e = Math.min(e, s0 + BM.PAGE);
  for (let l = Math.floor((s - s0) / BM.COLS); s < e; l++) { const r = s0 + l * BM.COLS, end = Math.min(e, r + BM.COLS); let a = s, z = end; while (a < z && !C[a]) a++; while (z > a && !C[z - 1]) z--; if (z > a) out.push([X.at[l] + skCol(X.D[l], a - r), X.at[l] + skCol(X.D[l], z - r, true)]); s = end; } return out;
}
function skPage(pre, p) { // a page of the book: #pageText, or one of the two of an opening
  if (!SK.on || !SK.n) return; const H = skHits(); if (!H) return; const n = H.length / 2, s0 = p * BM.PAGE, C = st.book.content, R = [], X = skLook(C, p); let i = skFind(n, m => H[2 * m + 1] <= s0);
  for (; i < n && H[2 * i] < s0 + BM.PAGE; i++) for (const [a, z] of skOnPage(C, p, H[2 * i], H[2 * i + 1], X)) R.push([a, z, 'sk' + (i === SK.here ? ' on' : ''), i]); skWrap(pre, R);
}
// the text of a block as the reading view shows it is a little shorter: two dashes are one there, three dots one sign, a mark is the word it stands for. Places in t -> places in what is shown
function skShown(t, shown) { const M = new Uint32Array(t.length + 1), D = skDrawn(t); let j = 0, i = 0, d = 0; while (i < t.length) { if (D[d] && D[d].a === i) { for (; i < D[d].b; i++) M[i] = j; j += D[d++].t.length; continue; } let n = 1; if (t[i] === '-' && shown[j] === '\u2014') { n = 0; while (n < 3 && t[i + n] === '-') n++; } else if (t[i] === '.' && shown[j] === '\u2026') n = 3; for (let q = 0; q < n; q++) M[i + q] = j; i += n; j++; } M[t.length] = j; return M; }
const skText = el => { let t = ''; const W = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); for (let n = W.nextNode(); n; n = W.nextNode()) if (!n.parentNode.classList.contains('pm')) t += n.data; return t; };
// from which to which of its letters letters s .. e of the book are (in a dictionary their places do not always rise)
function skSpan(S, s, e) { const n = S.P.length; if (S.up === undefined) S.up = S.P.every((p, i) => !i || p > S.P[i - 1]); if (S.up) return [skFind(n, m => S.P[m] < s), skFind(n, m => S.P[m] < e) - 1]; let a = S.P.findIndex(p => p >= s && p < e), z = a; if (a < 0) return [0, -1]; while (z + 1 < n && S.P[z + 1] >= s && S.P[z + 1] < e) z++; return [a, z]; }
// the end of letter k of a text, with the signs that stand on it (vowels of the Indian scripts, accents)
const skTail = (t, k) => { let q = k + 1; while (q < t.length && /\p{M}/u.test(t[q])) q++; return q; };
// a stretch of the book inside block i: where it stands in the text on the screen, or null
function skInBlock(b, i, s, e, M) { const S = skSpots(b, i); if (!S) return null; const [a, z] = skSpan(S, s, e); if (z < a) return null; const q = skTail(skFlowOf(b).blocks[i].t, S.T[z]); return [M[S.T[a]], M[q] > M[S.T[z]] ? M[q] : M[S.T[z]] + 1]; }
function skPart(sec) { // one part of the reading view (the browser lays out only those near the screen, and only those get marks)
  if (sec._sk === SK.ver) return; sec._sk = SK.ver; const H = skHits(), b = st.book, n = H.length / 2;
  if (skDict(b)) { // which places lie in which article is worked out once for what was found
    if (SK.byArt !== H) { SK.byArt = H; SK.arts = new Map(); for (let h = 0; h < n; h++) { const i = skBlock(b, H[2 * h]); if (!SK.arts.has(i)) SK.arts.set(i, []); SK.arts.get(i).push(h); } }
    for (const el of sec.children) { const i = +el.dataset.b, A = SK.arts.get(i); if (!A) continue; const M = skShown(skFlowOf(b).blocks[i].t, skText(el)), R = A.map(h => { const r = skInBlock(b, i, H[2 * h], H[2 * h + 1], M); return r && [r[0], r[1], 'sk' + (h === SK.here ? ' on' : ''), h]; }).filter(Boolean).sort((x, y) => x[0] - y[0]); skWrap(el, R); } return;
  }
  for (const el of sec.children) { const i = +el.dataset.b, L = skFlowOf(b).blocks, x = L[i]; if (!x) continue; const s0 = skStart(x), s1 = i + 1 < L.length ? skStart(L[i + 1]) : BM.N; let h = skFind(n, m => H[2 * m + 1] <= s0); if (h >= n || H[2 * h] >= s1) continue;
    if (x.toc) { const A = el.querySelectorAll('a'); for (; h < n && H[2 * h] < s1; h++) { const r = skTocRow(b, x, H[2 * h]); if (A[r]) A[r].classList.add('sk'); } continue; }
    const M = skShown(x.t, skText(el)), R = []; for (; h < n && H[2 * h] < s1; h++) { const r = skInBlock(b, i, H[2 * h], H[2 * h + 1], M); if (r) R.push([r[0], r[1], 'sk' + (h === SK.here ? ' on' : ''), h]); } skWrap(el, R); }
}
function skTocRow(b, x, s) { let r = -1; const C = b.content; for (let l = Math.floor(x.s / BM.COLS); l * BM.COLS <= s; l++) for (let c = 0; c < BM.COLS; c++) if (C[l * BM.COLS + c]) { r++; break; } return r; }
function skFlow() {   // only what is near the screen
  if (!SK.on || !SK.n || !RV.on || RV.drawn !== st.book || !skHits()) return; const P = flowParts(), top = paperTop(), h = flowEl.clientHeight; if (!P.length || !h) return;
  for (let i = skFind(P.length, m => P[m].getBoundingClientRect().bottom < top - h); i < P.length && P[i].getBoundingClientRect().top < top + 2 * h; i++) skPart(P[i]);
}
flowEl.addEventListener('scroll', () => { if (SK.on && SK.n && !SK.tick) SK.tick = setTimeout(() => { SK.tick = 0; skFlow(); }, 90); }, { passive: true });
function skWhole() { // the whole book as one picture: every place is a spot of brass, at least three points wide, the one he is at has a ring
  const c = $('wbHits'), g = c.getContext('2d'), W = wbCv.clientWidth, H = wbCv.clientHeight, dpr = window.devicePixelRatio || 1, L = SK.on && WB.on && WB.r && skHits(); if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); } g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); if (!WB.on || !WB.r) return;
  if (WD.on && WD.w) { const r = wdRects(), q = wbCv.getBoundingClientRect(); g.strokeStyle = '#6e1a1c'; g.lineWidth = 2.5; g.strokeRect(r.left - q.left - 2, r.top - q.top - 1, r.right - r.left + 4, r.bottom - r.top + 2); }
  if (!L) return; const v = WB.r.view, lead = v.lead || 0, n = L.length / 2, k = v.k, step = Math.max(1, Math.floor(n / 30000)); let here = null; g.fillStyle = k > 3 ? 'rgba(222,160,46,.45)' : 'rgba(214,138,20,.85)';
  const box = (s, e) => { const p = Math.floor(s / BM.PAGE), q = s % BM.PAGE, r = Math.floor((p + lead) / WB.across), c = (p + lead) % WB.across, x = v.x + (c * BM.COLS + q % BM.COLS) * k, y = v.y + (r * BM.LINES + Math.floor(q / BM.COLS)) * 2 * k, w = Math.max(3, Math.min(e - s, BM.COLS - q % BM.COLS) * k), h = Math.max(3, 2 * k); return [x, y, w, h]; };
  for (let i = 0; i < n; i += step) { const q = box(L[2 * i], L[2 * i + 1]); if (q[0] < W && q[1] < H && q[0] + q[2] > 0 && q[1] + q[3] > 0) g.fillRect(q[0], q[1], q[2], q[3]); }
  if (SK.here >= 0) { here = box(L[2 * SK.here], L[2 * SK.here + 1]); g.strokeStyle = '#fff'; g.lineWidth = 4; const m = 7, r = () => g.strokeRect(here[0] - m, here[1] - m, here[2] + 2 * m, here[3] + 2 * m); r(); g.strokeStyle = '#8b1f22'; g.lineWidth = 2; r(); }
}
// after a view was drawn (books.js, front.js): marks on what is on the screen now
function skDraw() { if (!SK.on) return; skPages(); skFlow(); if (WB.on) skWhole(); }
function skPages() { if (SP.on) $('spBook').querySelectorAll('.leaf').forEach(l => { const p = $('spBook') && l.querySelector('pre'); skStrip(p, 'sk'); if (+l.dataset.p >= 0 && +l.dataset.p < BM.PAGES) skPage(p, +l.dataset.p); }); if (!RV.on) { skStrip($('pageText'), 'sk'); skPage($('pageText'), st.book.page); } }
function skClean() { SK.ver++; skStrip($('flowText'), 'sk'); $('flowText').querySelectorAll('a.sk').forEach(a => a.classList.remove('sk')); skStrip($('pageText'), 'sk'); skStrip($('spBook'), 'sk'); skWhole(); }
function skAgain() { if (st.book) { skClean(); skDraw(); } }

// ---------- the line, the list ----------
// ---------- in a dictionary: the word's own entry, looked for in all of its volumes ----------
// The places that are counted are those of the open volume (to search the text of them all, every volume would have to be fetched). Where the word itself stands is looked up, which takes a
// few small files, and said in a line over the list; a tap on it, or Enter, opens that volume at the word
const skWordOf = b => skDict(b) && typeof DICT !== 'undefined' && DICT.canOpen && DICT.canOpen(b.fb.code) ? b.fb.code : null;
function skWordShow() {
  const w = SK.dw, el = $('skWord'); el.classList.toggle('hidden', !w); if (!w) { el.innerHTML = ''; return; }
  const where = w.v && (w.state === 'here' ? 'This volume' : (w.v.ed === 'c' ? 'Common words, volume ' : 'Volume ') + w.v.k + ' of ' + w.v.of);
  el.innerHTML = w.v ? `<button type="button" id="skWordGo"><b>${esc(w.v.word)}</b><span>${where}</span><i>Open</i></button>` : `<p>${esc(w.say)}</p>`;
}
async function skWordFind(b, text) { // once for a text, a little after the typing stops
  const code = skWordOf(b), t = text.trim(), sig = code ? code + '|' + b.fb.id + '|' + t : ''; if (!code || !t) { SK.dsig = ''; SK.dw = SK.dp = null; skWordShow(); return; } if (sig === SK.dsig) return SK.dp;
  SK.dsig = sig; SK.dw = null; skWordShow(); const on = () => SK.on && SK.dsig === sig && st.book === b;
  return SK.dp = (async () => {
    await new Promise(r => setTimeout(r, 350)); if (!on()) return; let w;
    try {
      const a = await DICT.look(t, code), v = a.state === 'ok' ? await DICT.volOf(code, t, a, /-v\d+$/.test(b.fb.id) ? 'v' : '') : null;
      w = v ? { state: v.id === b.fb.id ? 'here' : 'there', v } : a.state === 'none' ? { state: 'none', say: '\u201c' + t + '\u201d is in no volume of the ' + a.name + ' dictionary.' + (a.near.length ? ' Alike: ' + a.near.slice(0, 5).join(', ') + '.' : '') }
        : { state: 'away', say: a.say || '\u201c' + t + '\u201d is in the dictionary, but it has no place in a volume.' };
    } catch (e) { w = { state: 'away', say: 'The other volumes could not be looked at: the net cannot be reached.' }; }
    if (!on()) return; if (w.state === 'away') SK.dsig = ''; SK.dw = w; skWordShow(); skPaint(); skFit(); skRows();
  })();
}
async function skWordGo() { // the volume with the word, opened at it; one tap leads back
  const w = SK.dw, b = st.book; if (!w || !w.v || !b) return; const p = readerPage(b), at = RV.on ? Object.assign({ flow: 1, sec: RV.sec }, flowAt(paperTop() + 4)) : {}, trail = (b.trail || []).slice(), code = b.fb.code;
  skClose(); if (await DICT.open(code, w.v.word, w.v.ed) && st.book && st.book !== b) { st.book.trail.push(Object.assign({ book: b, trail, p }, at)); trailShow(); }
}
const skVols = b => b.set && !b.set.dict && b.set.vols.length > 1 ? b.set.vols : null;
function skOpen(text) {
  const b = st.book; if (!b || SK.moving) return; if (navStack[navStack.length - 1] !== 'reader') { if (!navStack.includes('reader')) return; while (navStack[navStack.length - 1] !== 'reader') goBack(); }
  wdShut(); typeBox(false); flipStop(); const fresh = !SK.on; SK.on = true; SK.k = b.set ? b.set.k : 0; if (fresh) { SK.cur = SK.here = -1; SK.from = null; SK.out = false; }
  $('reader').classList.add('seek'); skEl.classList.remove('hidden'); if (fresh) skHead(true); $('skAll').classList.toggle('hidden', !skVols(b)); if (!skVols(b)) SK.all = false; if (text != null) $('skIn').value = text; else if (fresh && b.skQ) $('skIn').value = b.skQ;
  skPaint(); skList(true); $('skIn').focus({ preventScroll: true }); $('skIn').select(); skReady(b).catch(() => { }); if ($('skIn').value.trim()) skRun(0); else skNone();
}
function skHead(on) { // the head under the line is made as high as the line, so that it covers nothing of the book
  const h = $('reader').querySelector('.sh-head'), was = h.offsetHeight; h.style.minHeight = on ? $('skBar').offsetHeight - 3 + 'px' : ''; const d = h.offsetHeight - was; if (!d) return; if (RV.on) flowEl.scrollTop += d; else fitPage(); if (SP.on) spreadFit();
}
function skClose() { // the marks go; where he is now stays, with "Back to page ..." if he has moved
  if (!SK.on) return; SK.on = false; SK.sig = SK.dsig = ''; SK.dw = SK.dp = null; skWordShow(); SK.seq++; clearTimeout(SK.wait); SK.n = 0; SK.parts = []; SK.busy = false; if (document.activeElement && skEl.contains(document.activeElement)) document.activeElement.blur(); skHead(false); skEl.classList.add('hidden'); $('reader').classList.remove('seek'); skList(false); skClean(); SK.q = ''; SK.here = SK.cur = -1; const b = st.book, o = SK.from; SK.from = null; if (o && b && readerPage(b) === o.p && b.trail[b.trail.length - 1] === o.t) b.trail.pop();   // he is on that page: nothing to go back to
  if (b) { b.skQ = $('skIn').value; b.sk = null; } $('skIn').value = ''; if (!SK.moving) call('seekEnd', {}).catch(() => { }); if (st.book) trailShow();
}
function skBackKey() { if (!SK.on) return false; if (SK.list && SK.cur >= 0) skList(false); else skClose(); return true; }   // Esc, and the phone's back button (play.js, goBack): first the list, then the search
function skNone() { SK.seq++; SK.sig = ''; SK.n = 0; SK.parts = []; SK.q = ''; SK.cur = SK.here = -1; SK.busy = false; SK.dsig = ''; SK.dw = SK.dp = null; skWordShow(); skClean(); skPaint(); skRows(); }
function skPaint() {
  const n = SK.n, more = SK.busy ? '\u2026' : ''; $('skN').textContent = !SK.q ? '' : SK.cur >= 0 ? BM.fmtInt(SK.cur + 1) + ' of ' + BM.fmtInt(n) + more : n ? skCount(n) + more : SK.busy ? 'Looking\u2026' : !SK.dw ? 'Not here' : SK.dw.state === 'there' ? 'In volume ' + SK.dw.v.k : SK.dw.state === 'none' ? 'In no volume' : 'Not here'; $('skUp').disabled = $('skDn').disabled = !n; $('skL').disabled = false;
  const o = SK.from; $('skBack').classList.toggle('hidden', !o); if (o) { $('skBack').innerHTML = '<svg class="i"><use href="#i-back"/></svg>Page ' + (o.p + 1); $('skBack').setAttribute('aria-label', 'Back to page ' + (o.p + 1)); }
  for (const [id, k] of [['skExact', 'exact'], ['skWords', 'words'], ['skAll', 'all']]) { $(id).classList.toggle('on', SK[k]); $(id).setAttribute('aria-pressed', SK[k]); }
}
function skList(on) { SK.list = on; $('skBox').classList.toggle('hidden', !on); $('skL').setAttribute('aria-expanded', on); $('skL').classList.toggle('on', on); if (on) { skFit(); skRows(); if (SK.cur >= 0) { const o = $('skOut'), y = SK.cur * SK.ROW; if (y < o.scrollTop || y + SK.ROW > o.scrollTop + o.clientHeight) { o.scrollTop = y - o.clientHeight / 2 + SK.ROW / 2; skRows(); } } } }
function skFit() { // the list ends above the keyboard. Chrome leaves the page as high as it was and says in visualViewport what is left of it
  if (!SK.on || !SK.list) return; const vv = window.visualViewport, foot = vv && vv.scale < 1.05 ? Math.min(innerHeight, vv.offsetTop + vv.height) : innerHeight, box = $('skBox'), r = $('reader').getBoundingClientRect(), room = Math.min(foot, r.bottom) - box.getBoundingClientRect().top;
  skEl.classList.toggle('low', room < 190); box.style.maxHeight = Math.max(60, Math.min(room, r.width > 700 && room > 420 ? Math.max(300, room * 0.62) : room)) + 'px'; box.style.height = box.style.maxHeight; skRows();
}
if (window.visualViewport) { visualViewport.addEventListener('resize', skFit); visualViewport.addEventListener('scroll', skFit); } addEventListener('resize', () => { if (SK.on) { $('reader').querySelector('.sh-head').style.minHeight = $('skBar').offsetHeight - 3 + 'px'; skFit(); } });
const skAt = i => { for (const p of SK.parts) { const n = p.hits.length / 2; if (i < n) return { part: p, i, s: p.hits[2 * i], e: p.hits[2 * i + 1] }; i -= n; } return null; };
// the words around a place: with the real letters where the text is known, else as they stand on the page
function skSnip(h) {
  if (h.part.k !== SK.k) return h.part.snip && h.part.snip[h.i] && h.part.snip[h.i].map(skNice) || (skFar(h), ['', '', '\u2026']); const b = st.book, C = b.content, i = skTrue(b) ? skBlock(b, h.s) : -1, x = i >= 0 && skFlowOf(b).blocks[i], S = x && !x.toc && skSpots(b, i), tidy = s => s.replace(/\s+/g, ' ');
  const span = S && skSpan(S, h.s, h.e); if (S && span[1] >= span[0]) { const a = S.T[span[0]], z = skTail(x.t, S.T[span[1]]); return [tidy(x.t.slice(Math.max(0, a - 60), a)), tidy(x.t.slice(a, Math.min(z, a + 160))), tidy(x.t.slice(z, z + 120))]; }
  return [tidy(skNice(BM.textOf(C, Math.max(0, h.s - 60), h.s))), tidy(skNice(BM.textOf(C, h.s, Math.min(h.e, h.s + 160)))), tidy(skNice(BM.textOf(C, h.e, Math.min(BM.N, h.e + 120))))];
}
// the words around a place in another volume come from the worker, for the rows that are on the screen
function skFar(h) { const p = h.part, A = p.want || (p.want = []); if (p.snip === null || A.includes(h.i)) return; A.push(h.i); if (A.length > 1) return; setTimeout(async () => { const I = p.want.slice(), r = await call('seek', { key: p.key, around: I.map(i => [p.hits[2 * i], p.hits[2 * i + 1]]) }).catch(() => ({})); if (r.snip) I.forEach((i, n) => { p.snip[i] = r.snip[n]; }); p.want = []; if (r.snip && SK.parts.includes(p)) skRows(); }, 40); }
function skRows() { // only the rows on the screen are there
  const box = $('skRows'), out = $('skOut'); if (!SK.list) return;
  if (!SK.n) { box.style.height = ''; box.innerHTML = !SK.q ? '<p>Capitals, accents and line ends make no difference.</p>' : SK.busy ? '<p>Looking\u2026</p>' : SK.none ? `<p>${esc(SK.none)}</p>` : `<p>Not in ${st.book && skDict(st.book) ? 'the text of this volume' : SK.all ? 'these volumes' : 'this book'}. Another one has it.</p><button type="button" id="skFinder">Find that book</button>`; return; }
  const R = SK.ROW, a = Math.max(0, Math.floor(out.scrollTop / R) - 4), z = Math.min(SK.n, Math.ceil((out.scrollTop + out.clientHeight) / R) + 4), raw = !(st.book && st.book.fb); box.style.height = SK.n * R + 'px'; let h = '';
  for (let i = a; i < z; i++) { const q = skAt(i), [x, y, w] = skSnip(q), v = SK.all ? 'Vol. ' + (q.part.k + 1) + ', ' : ''; let before = x.length > 26 ? x.slice(-26) : x; if (before !== x) before = '\u2026' + (raw ? before : before.replace(/^\S{0,9}\s/, '')); const after = w.length < 110 ? w : (raw ? w : w.replace(/\s\S*$/, '')) + '\u2026'; h += `<button type="button" data-i="${i}" class="${i === SK.cur ? 'on' : ''}" style="top:${i * R}px"><span class="t${raw ? ' raw' : ''}">${esc(before)}<b>${esc(y)}</b>${esc(after)}</span><span class="p">${v}p. ${Math.floor(q.s / BM.PAGE) + 1}</span></button>`; }
  box.innerHTML = h;
}
$('skOut').addEventListener('scroll', skRows, { passive: true });
$('skWord').onclick = e => { if (e.target.closest('#skWordGo')) { $('skIn').blur(); skWordGo(); } };
$('skRows').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'skFinder') { const q = $('skIn').value; skClose(); $('fText').value = q; openSheet('finder'); return; } $('skIn').blur(); skGo(+b.dataset.i); };

// ---------- the search itself ----------
function skRun(ms) { clearTimeout(SK.wait); SK.wait = setTimeout(skNow, ms); }
async function skNow() {
  const b = st.book, text = $('skIn').value, sig = [text, SK.exact, SK.words, SK.all, SK.k].join('|'); if (sig === SK.sig && SK.q) return;   // the same again: what is found stays, and the place he is at
  const me = ++SK.seq, on = () => SK.on && me === SK.seq && st.book === b; if (!SK.on || !b) return; if (!text.trim()) { skNone(); return; }
  skWordFind(b, text); SK.q = text; SK.sig = sig; SK.busy = true; const t0 = performance.now(), vols = SK.all && skVols(b), k0 = SK.k; let parts = [];
  const put = () => { if (!on()) return false; SK.parts = parts; SK.n = parts.reduce((n, p) => n + p.hits.length / 2, 0); SK.cur = SK.here = -1; if (SK.n) { skAgain(); } else skClean(); skPaint(); $('skOut').scrollTop = 0; skRows(); return true; };
  try {
    const cant = frontCant(text).filter(c => /[\p{L}\p{N}]/u.test(c)), H = cant.length ? (await skReady(b), skReal(b, text)) : (await skAsk(b, text)).hits; if (!on()) return; SK.none = cant.length && !H.length ? 'This library has no letter for ' + cant.slice(0, 4).join(' ') + '. On its pages it stands as a question mark.' : '';
    parts = [{ k: k0, hits: H, snip: null }]; SK.busy = !!vols; SK.ms = Math.round(performance.now() - t0); put(); if (vols) skRest(b, vols, k0, text, parts, on);
  } catch (e) { skFail(e, on); }
}
function skFail(e, on) { if (on()) { SK.busy = false; SK.sig = ''; skPaint(); if (!e.cancelled) toast('The search stopped: ' + e.message, 3500); } }
async function skRest(b, vols, k0, text, parts, on) { // the other volumes, one after the other, while the first places can be read already
  try {
    for (let k = 0; k < vols.length; k++) { if (k === k0) continue; if (!on()) return; $('skN').textContent = (SK.n ? skCount(SK.n) + ', ' : '') + 'volume ' + (k + 1) + ' of ' + vols.length + '\u2026';
      const r = await skVolume(b, k, text); if (!on()) return; if (!r.hits.length) continue; const cur = SK.cur >= 0 ? skAt(SK.cur) : null; parts.push({ k, hits: r.hits, snip: r.snip, key: r.key }); parts.sort((x, y) => x.k - y.k); SK.n = parts.reduce((n, p) => n + p.hits.length / 2, 0); if (cur) SK.cur = skIndex(cur.part, cur.i); skPaint(); skRows(); }
    SK.busy = false; skPaint(); skRows();
  } catch (e) { skFail(e, on); }
}
const skIndex = (part, i) => { for (const p of SK.parts) { if (p === part) return i; i += p.hits.length / 2; } return -1; };
async function skVolume(b, k, text) { // another volume of the same set: a found text has its place, one of the shelf is made from its text
  const v = b.set.vols[k], key = 'v' + (b.set.ser || 's') + k, m = { key, forms: skForms(text, false), exact: SK.exact, words: SK.words, snips: 60 }; b.set.keys = b.set.keys || 'k' + (++SK.keys); m.key += b.set.keys;
  let r = await call('seek', m); if (!r.need) return Object.assign(r, { key: m.key }); const more = b.set.ser ? { content: strBytes((await FP.book(v.id, 'en')).str) } : { c: { side: v.coords.side, shelf: v.coords.shelf, vol: v.coords.vol, floor: plain(v.coords.floor), seg: plain(v.coords.seg) } };
  return Object.assign(await call('seek', Object.assign(m, more)), { key: m.key });
}
// the next place after the page he reads: where the arrows begin
function skNear() { const H = skHits(), me = SK.parts.find(x => x.k === SK.k); if (!H || !H.length) return 0; const p = readerPage(st.book) * BM.PAGE, i = skFind(H.length / 2, m => H[2 * m] < p); return skIndex(me, i < H.length / 2 ? i : 0); }
function skStep(d) { if (!SK.n) { if (SK.dw && SK.dw.state === 'there') skWordGo(); return; } skGo(SK.cur >= 0 ? (SK.cur + d + SK.n) % SK.n : d > 0 ? skNear() : (skNear() - 1 + SK.n) % SK.n); }
async function skGo(i) {
  const h = skAt(i), b = st.book; if (!h || !b) return; if (h.part.k !== SK.k) { skMove(h, i); return; }
  if (!SK.from) skLeave(b); SK.cur = i; SK.here = h.i; skList(false); skPaint(); skShow(h.s);
}
// where he was reading: kept once, before the first jump
function skLeave(b) {
  const p = readerPage(b), t = RV.on ? Object.assign({ flow: 1, sec: RV.sec, p }, flowAt(paperTop() + 4)) : { p: SP.on ? p : b.page }; b.trail.push(t); SK.from = { p, t, lv: WB.on ? 2 : SP.on ? 1 : 0, sp: SP.p, view: WB.on && WB.r ? Object.assign({}, WB.r.view) : null, zoom: zoomed && !RV.on ? [$('page').scrollLeft, $('page').scrollTop] : null }; trailShow();
}
function skReturn() { // one tap: back to the page, the view and the line
  const o = SK.from, b = st.book; if (!o || !b) return; SK.from = null; SK.cur = SK.here = -1; const k = b.trail.indexOf(o.t); if (k >= 0) b.trail.length = k; SK.out = false;
  if (o.lv === 0) { zoomOff(); trailGo(o.t); if (o.zoom && zoomed) $('page').scrollTo(...o.zoom); } else if (o.lv === 1) { if (!SP.on) levelSet(1); spreadGo(o.sp); } else { if (!WB.on) levelSet(2); if (o.view) WB.view = { x: o.view.x, y: o.view.y, k: o.view.k }; wholeDraw(); }
  trailShow(); skAgain(); skPaint(); if (SK.list) skRows();
}
function skShow(s) {
  const b = st.book, p = Math.floor(s / BM.PAGE);
  if (WB.on) { const v = WB.r.view, q = s % BM.PAGE, x = v.x + ((p + (v.lead || 0)) % WB.across * BM.COLS + q % BM.COLS) * v.k, y = v.y + (Math.floor((p + (v.lead || 0)) / WB.across) * BM.LINES + Math.floor(q / BM.COLS)) * 2 * v.k, W = wbCv.clientWidth, H = wbCv.clientHeight; if (x < 20 || y < 20 || x > W - 40 || y > H - 40) wholeZoom(1, 0, 0, W / 2 - x, H / 2 - y); skWhole(); return; }
  if (SP.on) { if (spLeft(SP.p) !== spLeft(p)) spreadGo(p); else { SP.p = p; $('rPage').value = p + 1; skDraw(); } return; }
  if (RV.on || SK.out) { const i = skBlock(b, s); if (i >= 0) { SK.out = false; if (!RV.on) { RV.b = b; readerMode(true); flowLook(); } RV.stay = null; skClean(); flowSure(secOf(skFlowOf(b), i), i); const el = flowBlock(i), sec = el.closest('section'); skPart(sec); const m = el.querySelector('mark.sk.on') || el; flowPut(m, 0, Math.round(flowEl.clientHeight * 0.36)); setTimeout(skFlow, 120); return; } }
  const left = RV.on; if (left) { SK.out = true; readerMode(false); }   // a page the reading view leaves out: the page itself, until the next place is one of its own again
  if (left || p !== b.page) showPage(p); else skDraw(); skSee();
}
function skSee() { const m = $('pageText').querySelector('mark.sk.on'), g = $('page'); if (!m) return; const r = m.getBoundingClientRect(), v = g.getBoundingClientRect(); if (r.top < v.top + 12 || r.bottom > v.bottom - 12) g.scrollTop += r.top - v.top - v.height * 0.4; if (r.left < v.left + 6 || r.right > v.right - 6) g.scrollLeft += r.left - v.left - Math.max(0, (v.width - r.width) / 2); }
async function skMove(h, i) { // a place in another volume: that volume opens, and the search goes with it
  const b = st.book, set = b.set, k = h.part.k, page = Math.floor(h.s / BM.PAGE), keep = { parts: SK.parts, n: SK.n, q: SK.q, all: SK.all, text: $('skIn').value }; SK.moving = true;
  try { if (set.ser) await frontRead(set.vols[k].id, 'en', { page }); else await openVolume(set, k, page); } finally { SK.moving = false; }
  const now = st.book; if (!now || now === b) return; if (now.set) now.set.keys = set.keys; SK.on = true; SK.k = k; SK.from = null; SK.out = false; Object.assign(SK, { parts: keep.parts, n: keep.n, q: keep.q, all: keep.all, cur: i, here: h.i, busy: false }); $('skIn').value = keep.text; SK.sig = [keep.text, SK.exact, SK.words, SK.all, k].join('|'); $('reader').classList.add('seek'); skEl.classList.remove('hidden'); skHead(true); $('skAll').classList.remove('hidden');
  for (const p of keep.parts) if (!p.snip) { const r = await skVolume(now, p.k, keep.text).catch(() => null); if (r) { p.snip = r.snip; p.key = r.key; } } if (st.book !== now) return; skList(false); skAgain(); skPaint(); skShow(h.s);
}

// ---------- hands and keys ----------
$('rSeekB').onclick = () => skOpen(); $('skX').onclick = skClose; $('skUp').onclick = () => skStep(-1); $('skDn').onclick = () => skStep(1); $('skBack').onclick = skReturn; $('skL').onclick = () => skList(!SK.list);
$('skIn').oninput = () => { if (!SK.list) skList(true); skRun(SK.all ? 450 : 110); }; $('skIn').onfocus = () => { if (SK.on && !SK.list) skList(true); };
for (const [id, k] of [['skExact', 'exact'], ['skWords', 'words'], ['skAll', 'all']]) $(id).onclick = () => { SK[k] = !SK[k]; if (k !== 'all') LS.set('seek', { exact: SK.exact, words: SK.words }); skPaint(); skRun(0); };
Object.assign(SK, LS.get('seek', {}));
$('skIn').onkeydown = e => {
  if (e.key === 'Enter') { e.preventDefault(); const text = $('skIn').value, b = st.book; if (b && skWordOf(b)) { clearTimeout(SK.wait); skNow().then(() => SK.dp).then(() => { if (!SK.on || st.book !== b || $('skIn').value !== text) return; if (SK.dw && SK.dw.state === 'there') { $('skIn').blur(); skWordGo(); } else if (matchMedia('(hover:none),(pointer:coarse)').matches) $('skIn').blur(); else skStep(e.shiftKey ? -1 : 1); }); } else if (matchMedia('(hover:none),(pointer:coarse)').matches) $('skIn').blur(); else if (SK.q !== $('skIn').value) { clearTimeout(SK.wait); skNow().then(() => skStep(1)); } else skStep(e.shiftKey ? -1 : 1); }   // a phone: the keyboard goes, the list has the whole screen
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); skBackKey(); }
};
// Ctrl+F belongs to the search only while a book is open (or in your hands, in immersive mode); everywhere else it is the browser's own
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase(), hand = typeof BK !== 'undefined' && BK.want && !navStack.length; if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && k === 'f') { if (hand) { e.preventDefault(); e.stopImmediatePropagation(); const b = BK.c; openBookAt(b, { page: 0 }).then(() => skOpen()); return; } if (!st.book || !navStack.includes('reader')) return; e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) skOpen(); return; }
  if (!SK.on || navStack[navStack.length - 1] !== 'reader' || e.target.matches && e.target.matches('input,textarea,select')) return;
  if (k === 'enter' && !(e.target.matches && e.target.matches('button,a')) || k === 'f3') { e.preventDefault(); e.stopImmediatePropagation(); skStep(e.shiftKey ? -1 : 1); }
}, true);
window.BabelSeek = { SK, look: skLook, onPage: skOnPage, markAt: skMarkAt, open: skOpen, close: skClose, go: skGo, step: skStep, back: skReturn, now: skNow, at: skAt, snip: skSnip, spots: skSpots, block: skBlock, forms: skForms };
