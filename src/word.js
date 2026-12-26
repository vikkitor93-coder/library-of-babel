// =====================================================================
// Look a word up while reading. Hold a finger on it (0.4 s), or click it twice with a mouse: it is marked, and a small card says what it means (dict.js, DICT.look). The same in every view
// whose letters are large enough. Dragging on from the held word marks a passage, to copy or to look for. The word itself is never sent anywhere: DICT fetches a piece of the alphabet.
// What the other gestures do stays: a swipe turns the page, two taps zoom, a tap goes into a page of an opening, one finger scrolls or moves the whole book.
// =====================================================================
const WD = { on: false, w: null, lang: 'en', a: null, seq: 0, all: false, hold: 0, id: null, held: false, from: null, spots: null, page: false, HOLD: 400 };
{
  const ic = n => `<svg class="i"><use href="#i-${n}"/></svg>`;
  $('reader').insertAdjacentHTML('beforeend', `<div id="rWord" class="hidden" role="dialog" aria-label="What this word means"><div class="h"><span id="wdHead"></span><button type="button" id="wdSay" class="hidden" aria-label="Say it"><svg class="i" viewBox="0 0 24 24"><path d="M4 9.6v4.8h3.4l4.6 4V5.600l-4.600 4zM15.200 9a4.300 4.300 0 0 1 0 6M17.800 6.400a8 8 0 0 1 0 11.200"/></svg></button><button type="button" id="wdPrev" aria-label="The word before">${ic('back')}</button><button type="button" id="wdNext" aria-label="The next word">${ic('next')}</button><button type="button" id="wdX" aria-label="Close">${ic('close')}</button></div>
<div id="wdText" tabindex="-1" aria-live="polite"></div><div id="wdBy"></div><div class="f"><button type="button" id="wdAll">More</button><button type="button" id="wdCopy">Copy</button><button type="button" id="wdSeek">Find in book</button><button type="button" id="wdBook" class="hidden">Dictionary</button><select id="wdLang" aria-label="Language"></select></div></div>`);
  $('mText').insertAdjacentHTML('beforebegin', '<button type="button" id="mWords" class="hidden"><b id="mWordsT">Words on this page</b><span id="mWordsS"></span></button>');
}
const wdEl = $('rWord'), wdDict = () => WD.dict || (typeof DICT !== 'undefined' ? DICT : window.DICT || null), wdCoarse = () => matchMedia('(hover:none),(pointer:coarse)').matches;

// ---------- in which language ----------
// what he chose for this book, else the language the book has, else what its first words look like, else the one he used last
const WD_SCRIPT = [['ja', /[\u3040-\u30ff]/g], ['ko', /[\uac00-\ud7af]/g], ['zh', /[\u4e00-\u9fff]/g], ['uk', /[\u0456\u0457\u0454\u0491]/gi], ['ru', /[\u0400-\u04ff]/g], ['el', /[\u0370-\u03ff\u1f00-\u1fff]/g], ['he', /[\u0590-\u05ff]/g], ['ar', /[\u0600-\u06ff]/g], ['hi', /[\u0900-\u097f]/g], ['th', /[\u0e00-\u0e7f]/g], ['ka', /[\u10a0-\u10ff]/g], ['hy', /[\u0530-\u058f]/g]];
const WD_SMALL = { en: 'the and of to was is that it you he with for', de: 'der das und ist nicht ich ein eine zu mit den sich auch', is: 'og a\u00f0 ad sem ekki \u00fea\u00f0 thad vi\u00f0 vid er um \u00e9g eg var', fr: 'le la les et est dans une pas que pour qui des il', es: 'el los las es una que por con para del se y su', it: 'il che di un per non con della sono si la gli', pt: 'o que uma com para os as em n\u00e3o nao do da se',
  nl: 'het een en van ik niet dat zijn met de op te', da: 'og det er ikke en til jeg han af p\u00e5 som at', sv: 'och det \u00e4r inte en att jag han av p\u00e5 som den', no: 'og det er ikke en til jeg han av p\u00e5 som \u00e5', la: 'et in non est cum ad ut sed quod qui ex', pl: 'i w nie na si\u0119 to \u017ce z do jest', fi: 'ja on ei se ett\u00e4 oli h\u00e4n mutta kun niin' };
function wdGuess(t) {
  t = String(t).slice(0, 30000); const n = (t.match(/\p{L}/gu) || []).length; if (n < 12) return ''; for (const [c, r] of WD_SCRIPT) if ((t.match(r) || []).length > n * (c === 'uk' || c === 'ja' ? 0.02 : 0.4)) return c;
  const W = t.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean), has = new Map(); for (const w of W) has.set(w, (has.get(w) || 0) + 1); let best = '', most = Math.max(1.5, W.length * 0.08); for (const c in WD_SMALL) { let k = 0; for (const w of new Set(WD_SMALL[c].split(' '))) k += has.get(w) || 0; if (k > most) { most = k; best = c; } } return best;
}
function wdKnown(b) { // the language of the text itself; '' for noise
  if (b.lang_ !== undefined) return b.lang_; const D = wdDict(); let l = b.fb ? b.fb.lang || '' : ''; if (!l || D && !D.has(l)) l = wdGuess(b.fb ? b.fb.src || b.fb.str.slice(b.fb.first * BM.PAGE, (b.fb.first + 8) * BM.PAGE) : (b.runs || []).slice(0, 3).map(r => BM.textOf(b.content, r[0], Math.min(r[1], r[0] + 20000))).join(' ')) || l; return b.lang_ = l;
}
const wdKept = () => Object.assign({ last: '', by: {} }, LS.get('wordlang', {}));
function wdLang(b) { const D = wdDict(), k = wdKept(), known = wdKnown(b), ok = l => l && (!D || D.has(l)) && l; return (known || b.fb ? ok(k.by[easyBook(b).key]) || ok(known) : '') || ok(k.last) || 'en'; }
function wdKeep(b, l) { const k = wdKept(); if (b.fb || wdKnown(b)) { const key = easyBook(b).key; delete k.by[key]; k.by[key] = l; const old = Object.keys(k.by); old.slice(0, Math.max(0, old.length - 40)).forEach(x => delete k.by[x]); } else k.last = l; LS.set('wordlang', k); }

// ---------- which word ----------
const WD_NOGAP = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u, WD_IN = /[\p{L}\p{M}\p{N}]/u;
// the word round letter j of a text: [from, to]. An apostrophe or one hyphen belongs to it only between letters. Scripts without blanks: the browser knows where a word ends
function wdSpan(t, j) {
  if (!t[j] || !WD_IN.test(t[j])) return null;
  if (WD_NOGAP.test(t[j]) && window.Intl && Intl.Segmenter) { let from = j, to = j + 1; while (from > 0 && j - from < 40 && WD_NOGAP.test(t[from - 1])) from--; while (to < t.length && to - j < 40 && WD_NOGAP.test(t[to])) to++; for (const s of new Intl.Segmenter(undefined, { granularity: 'word' }).segment(t.slice(from, to))) if (from + s.index + s.segment.length > j) return [from + s.index, from + s.index + s.segment.length]; }
  const link = i => /['\u2019\u2010-]/.test(t[i] || '') && WD_IN.test(t[i - 1] || '') && WD_IN.test(t[i + 1] || ''); let a = j, z = j + 1; while (a > 0 && (WD_IN.test(t[a - 1]) || link(a - 1))) a--; while (z < t.length && (WD_IN.test(t[z]) || link(z))) z++; return [a, z];
}
const wdAlnum = c => c >= 16 && c <= 25 || c >= 33 && c <= 58 || c >= 65 && c <= 90;   // codes of the library's letters: figures, capitals, small letters
// the word at letter s of the book: { s, e, text, tries }. tries: what is looked up, in order, each with its place: a line may end inside a word or between two, and a page may not say which
function wdWord(b, s) {
  const own = skMarkAt(b.content, s); if (own) return Object.assign({ at: s, tries: [own.t, ...own.t.split(' ')].filter((x, i, L) => L.indexOf(x) === i).map(text => ({ text, s: own.s, e: own.e })) }, { text: own.t, s: own.s, e: own.e });   // a word in its own letters
  const i = skTrue(b) ? skBlock(b, s) : -1, S = i >= 0 ? skSpots(b, i) : null, out = [], put = (text, s, e) => { if (text && !out.some(x => x.text === text)) out.push({ text, s, e }); };
  if (S) { // the real letters
    const t = skFlowOf(b).blocks[i].t, k = skDict(b) ? S.P.indexOf(s) : skFind(S.P.length, m => S.P[m] < s), r = S.P[k] === s && wdSpan(t, S.T[k]); if (!r) return null; const place = (a, z) => [S.P[skFind(S.T.length, m => S.T[m] < a)], S.P[skFind(S.T.length, m => S.T[m] < z) - 1] + 1];
    put(t.slice(r[0], r[1]), ...place(r[0], r[1])); wdParts(t, r, S.T[k], (a, z) => put(t.slice(a, z), ...place(a, z)));
  } else {
    const C = b.content, w0 = Math.max(0, s - 100), t = BM.textOf(C, w0, Math.min(BM.N, s + 100)), r = wdSpan(t, s - w0); if (!r) return null; let [a, z] = r; if (skDict(b)) { put(t.slice(a, z), w0 + a, w0 + z); return Object.assign({ at: s, tries: out }, out[0]); } const row = x => Math.floor((w0 + x) / BM.COLS), edge = x => row(x) * BM.COLS + BM.COLS - w0;   // edge: where the line of letter x ends
    // a word divided with a hyphen at the end of a line: both halves
    const rest = (x, y) => t.slice(x, y).trim() === ''; if (t[z] === '-' && edge(z) < t.length && rest(z + 1, edge(z)) && WD_IN.test(t[edge(z)])) { const q = wdSpan(t, edge(z)); put(t.slice(a, z) + t.slice(q[0], q[1]), w0 + a, w0 + q[1]); put(t.slice(a, z) + '-' + t.slice(q[0], q[1]), w0 + a, w0 + q[1]); }
    else if (row(a) > 0 && (w0 + a) % BM.COLS === 0) { let h = a - 1; while (h > 0 && t[h] === ' ' && row(h) === row(a) - 1) h--; if (t[h] === '-' && row(h) === row(a) - 1 && WD_IN.test(t[h - 1] || '')) { const q = wdSpan(t, h - 1); put(t.slice(q[0], q[1]) + t.slice(a, z), w0 + q[0], w0 + z); put(t.slice(q[0], q[1]) + '-' + t.slice(a, z), w0 + q[0], w0 + z); } }
    put(t.slice(a, z), w0 + a, w0 + z); wdParts(t, r, s - w0, (x, y) => put(t.slice(x, y), w0 + x, w0 + y));
    if (row(a) !== row(z - 1)) { const l = Math.max(a, edge(s - w0) - BM.COLS), h = Math.min(z, edge(s - w0)); put(t.slice(l, h).replace(/^[-']|[-']$/g, ''), w0 + l, w0 + h); }   // the half he touched
  }
  return out.length ? Object.assign({ at: s, tries: out }, out[0]) : null;
}
function wdParts(t, r, j, put) { const q = t.slice(r[0], r[1]); if (!/[\u2010-]/.test(q)) return; let a = j, z = j; while (a > r[0] && !/[\u2010-]/.test(t[a - 1])) a--; while (z < r[1] && !/[\u2010-]/.test(t[z])) z++; put(a, z); }   // of "well-known" the part he touched
// a line of a page with words in their own letters: what follows such a word has moved up to it, so the letters are looked at where they are drawn. pre: the page, l: the line
function wdRow(pre, p, l, x, reach) {
  const C = st.book.content, X = skLook(C, p), L = [], W = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT), from = X.at[l], to = l + 1 < BM.LINES ? X.at[l + 1] - 1 : Infinity; let n = 0; for (let q = W.nextNode(); q; q = W.nextNode()) { if (n + q.length > from && n < to) L.push([q, n]); n += q.length; }
  const R = document.createRange(); let best = -1, d = reach; for (const [q, at] of L) for (let i = Math.max(0, from - at); i < q.length && at + i < to; i++) { if (!WD_IN.test(q.data[i])) continue; R.setStart(q, i); R.setEnd(q, i + 1); const r = R.getBoundingClientRect(), k = Math.max(0, r.left - x, x - r.right); if (r.width && k < d) { d = k; best = at + i - from; } }
  if (best < 0) return -1; let c = skFind(BM.COLS, m => skCol(X.D[l], m) <= best) - 1; const m = X.D[l].find(q => c >= q.a && c < q.b); if (m) c = m.a; return (p * BM.LINES + l) * BM.COLS + c;
}
function wdPre(pre, p, x, y, reach) { const r = pre.getBoundingClientRect(), l = Math.floor((y - r.top) / r.height * BM.LINES), C = st.book.content; return l >= 0 && l < BM.LINES && r.width >= 3 * BM.COLS && skDrawn(skLine(C, p * BM.LINES + l)).length ? wdRow(pre, p, l, x, reach) : wdGrid(r, p, x, y, reach); }
// the letter of the book under a point of the screen, or the nearest one within reach (a finger is wider than a letter); -1: none, or the letters are too small to choose one
function wdGrid(r, p, x, y, reach) {
  const cw = r.width / BM.COLS, ch = r.height / BM.LINES, C = st.book.content, s0 = p * BM.PAGE, u = (x - r.left) / cw, v = (y - r.top) / ch, real = skTrue(st.book); if (!(cw >= 3)) return -1; let best = -1, d = reach;
  for (let l = Math.max(0, Math.floor(v - reach / ch)); l <= Math.min(BM.LINES - 1, v + reach / ch); l++) for (let c = Math.max(0, Math.floor(u - reach / cw)); c <= Math.min(BM.COLS - 1, u + reach / cw); c++) { const i = s0 + l * BM.COLS + c; if (!wdAlnum(C[i]) && !(real && C[i] === 31)) continue; const k = Math.hypot(Math.max(0, Math.abs(c + 0.5 - u) - 0.5) * cw, Math.max(0, Math.abs(l + 0.5 - v) - 0.5) * ch); if (k < d) { d = k; best = i; } } return best;
}
function wdFlow(x, y, reach) { // the reading view: the block at that height, the line in it, the letter in that
  const P = flowParts(), sec = P[skFind(P.length, m => P[m].getBoundingClientRect().bottom <= y)]; if (!sec) return -1; const el = [...sec.children].find(q => { const r = q.getBoundingClientRect(); return y >= r.top - 4 && y <= r.bottom + 4; }); if (!el || el.dataset.b == null) return -1;
  const b = st.book, x0 = skFlowOf(b).blocks[+el.dataset.b], S = skSpots(b, +el.dataset.b); if (!S) return -1; const L = [], W = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n = 0; for (let q = W.nextNode(); q; q = W.nextNode()) if (!q.parentNode.classList.contains('pm')) { L.push([q, n]); n += q.length; }
  const R = document.createRange(), box = i => { let k = L.length - 1; while (k > 0 && L[k][1] > i) k--; R.setStart(L[k][0], i - L[k][1]); R.setEnd(L[k][0], i - L[k][1] + 1); return R.getBoundingClientRect(); };
  let a = skFind(n, i => { const r = box(i); return r.height === 0 || r.bottom < y; }), best = -1, d = reach; if (a >= n) return -1; const all = L.map(q => q[0].data).join(''), M = skShown(x0.t, all); for (; a < n; a++) { const r = box(a); if (r.height && r.top > y + 2) break; if (!r.width) continue; const k = Math.max(0, r.left - x, x - r.right), t = skFind(x0.t.length, m => M[m] <= a) - 1; if (k < d && WD_IN.test(all[a])) { d = k; best = t; } }
  return best < 0 ? -1 : S.P[Math.min(S.P.length - 1, skFind(S.T.length, m => S.T[m] < best))];
}
function wdAt(x, y, touch) {
  const b = st.book, reach = touch ? 16 : 2.5; if (!b) return -1;
  if (WB.on) { if (!WB.r) return -1; const c = wbCv.getBoundingClientRect(), q = WB.r.at(x - c.left, y - c.top), v = WB.r.view; if (!q) return -1; const k = v.k, i = q.page + (v.lead || 0); return wdGrid({ left: c.left + v.x + i % WB.across * BM.COLS * k, top: c.top + v.y + Math.floor(i / WB.across) * BM.LINES * 2 * k, width: BM.COLS * k, height: BM.LINES * 2 * k }, q.page, x, y, reach); }
  if (SP.on) { for (const l of $('spBook').querySelectorAll('.leaf')) { const pre = l.querySelector('pre'), r = pre.getBoundingClientRect(); if (l.style.visibility !== 'hidden' && x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 6 && y <= r.bottom + 6) return wdPre(pre, +l.dataset.p, x, y, reach); } return -1; }
  return RV.on ? wdFlow(x, y, reach) : wdPre($('pageText'), b.page, x, y, reach);
}

// ---------- marks: letters s .. e of the book, in the view that is up ----------
function wdMark(s, e, cls) {
  const b = st.book, C = b.content; if (WB.on) { skWhole(); return; } if (SP.on) { $('spBook').querySelectorAll('.leaf').forEach(l => { const p = +l.dataset.p; if (p >= 0 && p < BM.PAGES) skWrap(l.querySelector('pre'), skOnPage(C, p, s, e).map(r => [...r, cls])); }); return; } if (!RV.on) { skWrap($('pageText'), skOnPage(C, b.page, s, e).map(r => [...r, cls])); return; }
  const L = skFlowOf(b).blocks; if (skDict(b)) { const i = skBlock(b, s), el = i >= 0 && flowBlock(i), r = el && skInBlock(b, i, s, e, skShown(L[i].t, skText(el))); if (r) skWrap(el, [[r[0], r[1], cls]]); return; }
  let i = skFind(L.length, m => skStart(L[m]) <= s) - 1; for (i = Math.max(0, i); i < L.length && skStart(L[i]) < e; i++) { const el = flowBlock(i); if (!el || L[i].toc || !skSpots(b, i)) continue; const r = skInBlock(b, i, s, e, skShown(L[i].t, skText(el))); if (r) skWrap(el, [[r[0], r[1], cls]]); }
}
function wdUnmark() { for (const r of [$('pageText'), $('flowText'), $('spBook')]) skStrip(r, 'wd'); if (WB.on) skWhole(); }
function wdRects() { // where the marked word is on the screen: one box, or null
  if (WB.on && WD.w) { const v = WB.r.view, c = wbCv.getBoundingClientRect(), p = Math.floor(WD.w.s / BM.PAGE) + (v.lead || 0), q = WD.w.s % BM.PAGE, x = c.left + v.x + (p % WB.across * BM.COLS + q % BM.COLS) * v.k, y = c.top + v.y + (Math.floor(p / WB.across) * BM.LINES + Math.floor(q / BM.COLS)) * 2 * v.k; return { left: x, top: y, right: x + Math.min(BM.COLS, WD.w.e - WD.w.s) * v.k, bottom: y + 2 * v.k }; }
  const R = [...$('reader').querySelectorAll('mark.wd')].flatMap(m => [...m.getClientRects()]).filter(r => r.width); return R.length ? { left: Math.min(...R.map(r => r.left)), top: Math.min(...R.map(r => r.top)), right: Math.max(...R.map(r => r.right)), bottom: Math.max(...R.map(r => r.bottom)) } : null;
}

// ---------- the card ----------
function wdOpen(s) { // the word at letter s
  const b = st.book, w = b && s >= 0 && wdWord(b, s); if (!w) return false; WD.lang = wdLang(b); if (skDict(b)) { const i = skBlock(b, s), S = i >= 0 && skSpots(b, i), D = wdDict(); if (D.has(b.fb.code) && (i < 0 || skMarkAt(b.content, w.s) || S && S.T[S.P.indexOf(w.s)] < skFlowOf(b).blocks[i].h)) WD.lang = b.fb.code; }   // the head of an article and the words over the page are of that language, the rest is English
  WD.pass = false; WD.on = true; wdTake(w); WD.all = false; wdEl.classList.remove('hidden', 'top'); wdLook(); return true;
}
function wdTake(w) { wdUnmark(); WD.w = w; wdMark(w.s, w.e, 'wd'); }
async function wdLook(word) { // word: one that does not stand here (a tap on a word in the card)
  const me = ++WD.seq, b = st.book, on = () => WD.on && me === WD.seq && st.book === b, tries = word ? [{ text: word }] : WD.w.tries, D = wdDict(); WD.word = tries[0].text; WD.a = null; WD.also = null; wdStill(); wdHead(); wdLangs(); wdSayShow(); wdBody('');
  if (!D) { WD.a = { state: 'off', say: 'There is no dictionary in this copy of the library.', entries: [], near: [] }; wdDraw(); return; }
  const wait = setTimeout(() => { if (on() && !WD.a) wdBody('<p class="s">Looking it up\u2026</p>'); }, 300); let first = null, got = null;
  try { for (const t of tries) { const a = await D.look(t.text, WD.lang); if (!on()) return; first = first || a; if (a.state !== 'none') { got = a; if (t !== tries[0]) { WD.word = t.text; wdTake(Object.assign({}, WD.w, t)); } break; } } } catch (e) { got = { state: 'away', say: 'The dictionary could not be read.', entries: [], near: [] }; } finally { clearTimeout(wait); }
  if (!on()) return; WD.a = got || first; wdDraw(); if (D.also && !/off|away/.test(WD.a.state)) D.also(WD.word).then(L => { if (on() && L && L.length) { WD.also = L.filter(x => x.code !== WD.lang); wdDraw(); } }).catch(() => { });
}
const wdBody = h => { $('wdText').innerHTML = h; wdPlace(); };
function wdStill() { for (const id of ['wdCopy', 'wdAll', 'wdBook']) $(id).classList.add('hidden'); $('wdBy').innerHTML = ''; for (const id of ['wdPrev', 'wdNext']) $(id).classList.toggle('hidden', !!WD.pass); }
function wdHead() { const e = WD.a && WD.a.entries.find(x => x.word), a = e && !e.base ? e : e && WD.a.entries.find(x => x.mean.length), up = WD.a && e ? e.word : WD.word; $('wdHead').innerHTML = `<b lang="${esc(WD.lang)}">${esc(up)}</b>` + (a && a.latin ? `<i>${esc(a.latin)}</i>` : '') + (e && e.sound ? `<span>${esc(e.sound)}</span>` : ''); }
function wdDraw() {
  const a = WD.a; if (!a) return; wdHead(); const E = a.entries.filter(e => e.mean.length), link = w => `<button type="button" class="w" data-w="${esc(w)}">${esc(w)}</button>`; let h = '';
  if (a.state !== 'ok' || !a.entries.length) { h = `<p class="s">${esc(a.say || 'Not in the dictionary.')}</p>`; if (a.near && a.near.length) h += `<p class="n"><span>Spelled alike:</span> ${a.near.slice(0, WD.all ? 8 : 5).map(link).join(' ')}</p>`; }
  else { // short: three meanings, the first of each kind before the second of one. All: every entry
    const said = new Set(), how = e => { if (!e.via) return ''; const k = e.via.word + e.via.how + e.word; if (said.has(k)) return ''; said.add(k); return `<p class="v"><b>${esc(e.via.word)}</b>, ${esc(e.via.how)} ${link(e.word)} ${esc(e.sound)}</p>`; }, group = (e, M, many) => how(e) + `<ol${many ? '' : ' class="o"'}>${M.map((m, i) => `<li>${i ? '' : `<i>${esc(e.kind)}</i> `}${esc(m)}</li>`).join('')}</ol>`;
    if (!E.length) h = a.entries.slice(0, 4).filter(e => e.base).map(e => `<p class="v"><b>${esc(e.word)}</b>, ${esc(e.base.how)} ${link(e.base.word)}</p>`).join('');
    else if (WD.all) { let was = ''; h = E.map(e => { const t = e.word + e.sound; const hd = t !== was && !(e === E[0]) ? `<p class="e"><b>${esc(e.word)}</b> ${esc(e.sound)}</p>` : ''; was = t; return hd + group(e, e.mean, e.mean.length > 1); }).join(''); }
    else { const G = E.slice(0, 3).map(e => [e, 1]); let n = G.length; for (const g of G) while (n < 3 && g[0].mean.length > g[1]) { g[1]++; n++; } h = G.map(([e, k]) => group(e, e.mean.slice(0, k), k > 1)).join(''); }
  }
  if (WD.also && WD.also.length) h += `<p class="n"><span>Also a word in</span> ${WD.also.slice(0, WD.all ? 12 : 4).map(l => `<button type="button" class="w" data-l="${esc(l.code)}">${esc(l.name)}</button>`).join(' ')}</p>`;
  $('wdBy').innerHTML = a.state !== 'ok' ? '' : esc(a.credit || '') + (WD.all && a.link ? `. <a href="${esc(a.link)}" target="_blank" rel="noopener noreferrer">The word there</a> (leaves the library)` : '');
  const more = E.reduce((n, e) => n + e.mean.length, 0) > 3 || E.length > 3; $('wdAll').classList.toggle('hidden', !more); $('wdAll').textContent = WD.all ? 'Less' : 'More'; const D = wdDict(); $('wdBook').classList.toggle('hidden', !(D && D.open && a.state === 'ok' && (!D.canOpen || D.canOpen(WD.lang)))); wdBody(h);
}
function wdLangs() { // the languages there are: the one of the book first
  const D = wdDict(), sel = $('wdLang'), L = D ? D.langs() : []; sel.classList.toggle('hidden', L.length < 2 || !!WD.pass); if (sel.dataset.n !== String(L.length)) { sel.dataset.n = L.length; sel.innerHTML = L.slice().sort((a, b) => a.name.localeCompare(b.name)).map(l => `<option value="${esc(l.code)}">${esc(l.name)}</option>`).join(''); } sel.value = WD.lang;
}
$('wdLang').onchange = () => { WD.lang = $('wdLang').value; wdKeep(st.book, WD.lang); wdLook(WD.w && WD.w.tries.some(t => t.text === WD.word) ? null : WD.word); };
// where it goes: on a phone a sheet from below, a third of the height at most, or from above when the word lies down there; else beside the word. Never over the word
function wdPlace() {
  if (!WD.on) return; const W = innerWidth, H = innerHeight, box = $('reader').getBoundingClientRect(), s = wdEl.style; let r = wdRects(); wdEl.classList.toggle('all', WD.all); s.cssText = '';
  if (W < 560) {
    s.maxHeight = Math.round(H * (WD.all ? 0.78 : 1 / 3)) + 'px'; const h = wdEl.offsetHeight, top = H - h; wdEl.classList.remove('top'); if (!r || WD.all) return; if (r.bottom <= top - 6) return;
    if (RV.on && !SP.on && !WB.on) { flowEl.scrollTop += r.bottom - top + 40; r = wdRects(); if (r && r.bottom <= top - 4) return; } wdEl.classList.add('top'); return;
  }
  wdEl.classList.remove('top'); const w = Math.min(380, box.width - 16), most = Math.min(H * 0.62, 460); s.width = w + 'px'; s.maxHeight = most + 'px'; if (!r) { s.left = '8px'; s.bottom = '60px'; return; }
  const L = Math.max(4, box.left + 6), Rr = Math.min(W - 4, box.right - 6), up = r.top - 10 - 4, down = H - r.bottom - 10 - 4; let h = wdEl.offsetHeight, x = Math.max(L, Math.min(Rr - w, (r.left + r.right) / 2 - w / 2)), y;
  if (down >= Math.min(h, 190) || down >= up) { h = Math.min(h, down); y = r.bottom + 10; } else { h = Math.min(h, up); y = r.top - 10 - h; }
  if (Math.max(up, down) < 130) { const right = Rr - r.right - 10, left = r.left - 10 - L; h = Math.min(wdEl.scrollHeight, H - 16, most); s.width = Math.min(w, Math.max(right, left)) + 'px'; x = right >= left ? r.right + 10 : r.left - 10 - Math.min(w, left); y = Math.max(8, Math.min(H - h - 8, r.top - h / 2)); }   // a low screen: beside it
  s.maxHeight = Math.floor(h) + 'px'; s.left = Math.round(x - box.left) + 'px'; s.top = Math.round(y - box.top) + 'px';
}
function wdShut() { if (!WD.on) return false; WD.on = false; WD.seq++; WD.w = null; WD.a = null; if (document.activeElement && wdEl.contains(document.activeElement)) document.activeElement.blur(); wdEl.classList.add('hidden'); wdUnmark(); return true; }
function wdStep(d) { // the word before, the next one: a finger does not always hit
  const b = st.book, w = WD.w; if (!w) return; const C = b.content, p = Math.floor(w.s / BM.PAGE), lo = RV.on && !SP.on && !WB.on ? 0 : p * BM.PAGE, hi = lo ? lo + BM.PAGE : RV.on && !SP.on && !WB.on ? BM.N : BM.PAGE; let i = d > 0 ? w.e : w.s - 1; for (let n = 0; n < 900 && i >= lo && i < hi; n++, i += d) if (wdAlnum(C[i]) || skTrue(b) && C[i] === 31) { const q = wdWord(b, i); if (!q || RV.on && !SP.on && !WB.on && skBlock(b, i) < 0) continue; WD.pass = false; wdTake(q); WD.all = false; const r = wdRects(); if (r && RV.on && !SP.on && !WB.on) { const t = paperTop(); if (r.top < t + 20 || r.bottom > t + flowEl.clientHeight - 20) flowEl.scrollTop += r.top - t - flowEl.clientHeight * 0.35; } wdLook(); return; }
}
// a passage: from the held word on to the one under the finger
function wdPass(s) { const b = st.book, q = s >= 0 && wdWord(b, s), f = WD.from; if (!q || !f || skDict(b) && Math.floor(q.s / BM.COLS) !== Math.floor(f.s / BM.COLS)) return; const a = Math.min(f.s, q.s), z = Math.max(f.e, q.e); if (WD.w && WD.w.s === a && WD.w.e === z) return; if (a === f.s && z === f.e) { WD.pass = false; wdTake(f); wdLook(); return; } WD.seq++; WD.pass = true; wdTake({ s: a, e: z, at: a, text: wdPlain(b, a, z), tries: [] }); const n = WD.w.text.split(/\s+/).filter(x => WD_IN.test(x)).length; WD.a = null; $('wdHead').innerHTML = `<b>${BM.fmtInt(n)} words</b>`; $('wdSay').classList.add('hidden'); wdStill(); $('wdCopy').classList.remove('hidden'); wdLangs(); wdBody(`<p class="q">${esc(WD.w.text.length > 170 ? WD.w.text.slice(0, 110) + ' \u2026 ' + WD.w.text.slice(-50) : WD.w.text)}</p>`); }
function wdPlain(b, s, e) { // letters s .. e as text: with the real letters where they are known
  if (b.fb && b.fb.src) { const L = skFlowOf(b).blocks, out = []; for (let i = Math.max(0, skBlock(b, s)); i < L.length && skStart(L[i]) < e; i++) { const S = skSpots(b, i); if (!S) continue; const a = skFind(S.P.length, m => S.P[m] < s), z = skFind(S.P.length, m => S.P[m] < e) - 1; if (z >= a) out.push(L[i].t.slice(S.T[a], skTail(L[i].t, S.T[z]))); } if (out.length) return out.join('\n\n'); }
  return skNice(BM.textOf(b.content, s, e)).replace(/ +/g, ' ').trim();
}

// ---------- say it: with the device's own voice, if it has one for the language ----------
const WD_VOICE = { sh: ['hr', 'sr'], tl: ['fil', 'tl'], nb: ['nb', 'no'], nn: ['nn', 'no'], no: ['no', 'nb'], zh: ['zh', 'cmn'], he: ['he', 'iw'], id: ['id', 'in'] };
function wdVoice() { const y = window.speechSynthesis; if (!y || !window.SpeechSynthesisUtterance) return null; const V = y.getVoices(), want = WD_VOICE[WD.lang] || [WD.lang]; for (const c of want) { const v = V.find(v => { const l = v.lang.toLowerCase().replace('_', '-'); return l === c || l.startsWith(c + '-'); }); if (v) return v; } return null; }
function wdSayShow() { $('wdSay').classList.toggle('hidden', !!WD.pass || !wdVoice()); }
if (window.speechSynthesis && speechSynthesis.addEventListener) speechSynthesis.addEventListener('voiceschanged', () => { if (WD.on) wdSayShow(); });
$('wdSay').onclick = () => { const v = wdVoice(), c = BabelVoice.control, e = WD.a && WD.a.entries[0]; if (!v) return; if (c && c.state && !c.state.paused) c.pause(); const u = new SpeechSynthesisUtterance(e && e.word || WD.word); u.voice = v; u.lang = v.lang; u.rate = 0.9; u.volume = window.BabelSound ? BabelSound.level('voice') : 1; speechSynthesis.cancel(); speechSynthesis.speak(u); };

// ---------- the buttons ----------
$('wdX').onclick = () => wdShut(); $('wdPrev').onclick = () => wdStep(-1); $('wdNext').onclick = () => wdStep(1); $('wdAll').onclick = () => { WD.all = !WD.all; wdDraw(); $('wdText').scrollTop = 0; };
$('wdSeek').onclick = () => { const t = WD.w && WD.pass ? WD.w.text.replace(/\s+/g, ' ') : WD.word; wdShut(); skOpen(t); }; $('wdCopy').onclick = () => { const t = WD.pass ? WD.w.text : WD.word; copyText(t, WD.pass ? 'Passage' : 'Word'); };
$('wdText').onclick = e => { const b = e.target.closest('button.w'); if (!b) return; if (b.dataset.l) { WD.lang = b.dataset.l; wdLook(WD.word); } else wdLook(b.dataset.w); };
$('wdBook').onclick = async () => { // the dictionary is a book of the library: it opens in place of this one, and one tap leads back
  const b = st.book, p = readerPage(b), at = RV.on ? Object.assign({ flow: 1, sec: RV.sec }, flowAt(paperTop() + 4)) : {}, D = wdDict(), w = WD.a && WD.a.entries[0] ? WD.a.entries[0].word : WD.word, trail = (b.trail || []).slice(), lang = WD.lang; wdShut();
  try { if (await D.open(lang, w) && st.book && st.book !== b) { st.book.trail.push(Object.assign({ book: b, trail, p }, at)); trailShow(); } } catch (e) { toast('The dictionary could not be opened: ' + e.message, 4000); }
};
document.addEventListener('pointerdown', e => { if (WD.on && !wdEl.contains(e.target)) { WD.shutAt = e.timeStamp; wdShut(); } }, true);   // a touch anywhere else puts it away
window.addEventListener('resize', () => wdPlace()); flowEl.addEventListener('scroll', () => { if (WD.on && innerWidth >= 560) wdPlace(); if (WD.page) { clearTimeout(WD.soon); WD.soon = setTimeout(() => wdWords(), 350); } }, { passive: true });

// ---------- hold, or click twice ----------
const wdOff = () => { clearTimeout(WD.hold); WD.hold = 0; };
function wdDown(e) {
  if (WD.held || WD.id != null && WD.hold) { wdOff(); WD.id = null; WD.held = false; return; }   // a second finger: that is a pinch
  if (e.button || !e.isPrimary || e.target.closest('button,a[href]')) return; const mouse = e.pointerType === 'mouse'; if (mouse && !SP.on && !WB.on) return;   // with a mouse a drag selects text here
  WD.id = e.pointerId; WD.x = e.clientX; WD.y = e.clientY; WD.held = false; wdOff(); WD.hold = setTimeout(() => { WD.hold = 0; if (!st.book || navStack[navStack.length - 1] !== 'reader') return; const s = wdAt(WD.x, WD.y, !mouse); if (s < 0 || !wdOpen(s)) return; WD.held = true; WD.from = WD.w; if (!mouse && navigator.vibrate) try { navigator.vibrate(8); } catch (x) { } }, WD.HOLD);
}
function wdMove(e) { if (e.pointerId !== WD.id) return; if (WD.held) { if (!WB.on) wdPass(wdAt(e.clientX, e.clientY, true)); } else if (Math.hypot(e.clientX - WD.x, e.clientY - WD.y) > 10) wdOff(); }
function wdUp(e) { if (e.pointerId !== WD.id) return; wdOff(); WD.id = null; if (!WD.held) return; WD.held = false; WD.ate = performance.now(); if (e.type === 'pointerup' && $('page').contains(e.target)) e.stopPropagation(); }
for (const el of [$('page'), flowEl, spEl, wbCv]) { el.addEventListener('pointerdown', wdDown, true); el.addEventListener('contextmenu', e => { if (e.pointerType !== 'mouse' && wdCoarse()) e.preventDefault(); }); }
window.addEventListener('pointermove', wdMove, true); window.addEventListener('pointerup', wdUp, true); window.addEventListener('pointercancel', wdUp, true);
window.addEventListener('click', e => { if ((WD.ate && performance.now() - WD.ate < 400 || (SP.on || WB.on) && WD.shutAt && e.timeStamp - WD.shutAt < 500) && $('reader').contains(e.target) && !wdEl.contains(e.target)) { e.stopPropagation(); e.preventDefault(); } WD.ate = 0; }, true);   // letting go of a held word is no tap
wbCv.addEventListener('pointermove', e => { if (WD.held) e.stopImmediatePropagation(); }, true); flowEl.addEventListener('scroll', wdOff, { passive: true });
for (const el of [$('page'), flowEl]) el.addEventListener('dblclick', e => { if (e.target.closest('button,a')) return; const s = wdAt(e.clientX, e.clientY, false); if (s < 0 || wdCoarse()) return; if (wdOpen(s)) { const g = window.getSelection(); if (g) g.removeAllRanges(); } });
const wdMouseWord = e => e.pointerType === 'mouse' && !wdCoarse() && wdAt(e.clientX, e.clientY, false) >= 0;   // books.js: two clicks on a word look it up, beside the words they zoom

// ---------- a book of noise: which of its letters are words ----------
const wdPageNow = () => SP.on ? SP.p : readerPage(st.book), wdViewKey = () => (WB.on ? 'w' : SP.on ? 's' + spLeft(SP.p) : RV.on ? 'f' + RV.p : 'p' + st.book.page) + WD.lang;
function wdRuns(b, p) { const C = b.content, out = [], s0 = p * BM.PAGE; for (let i = s0; i < s0 + BM.PAGE;) { const c = C[i]; if (!(c >= 33 && c <= 58 || c >= 65 && c <= 90)) { i++; continue; } let e = i; while (e < BM.N && (C[e] >= 33 && C[e] <= 58 || C[e] >= 65 && C[e] <= 90)) e++; const before = i > 0 ? C[i - 1] : 0; if (e - i > 2 && e - i < 25 && !(i === s0 && (before >= 33 && before <= 58 || before >= 65 && before <= 90))) out.push([i, e, BM.textOf(C, i, e).toLowerCase()]); i = e; } return out; }
async function wdWords(say) { // three letters and more, with no other letter beside them
  const b = st.book, D = wdDict(); if (!WD.page || !b || b.fb || !D || !D.many || WB.on) return; const key = wdViewKey(); if (WD.shown === key && !say) return; WD.shown = key; const me = WD.turn = (WD.turn || 0) + 1, P = SP.on ? [spLeft(SP.p), spLeft(SP.p) + 1].filter(p => p >= 0 && p < BM.PAGES) : [wdPageNow()], R = P.flatMap(p => wdRuns(b, p));
  const has = await D.many([...new Set(R.map(r => r[2]))], WD.lang).catch(() => ({})); if (me !== WD.turn || st.book !== b || !WD.page) return; for (const r of [$('pageText'), $('flowText'), $('spBook')]) skStrip(r, 'wr'); const hit = R.filter(r => has[r[2]]); for (const r of hit) wdMark(r[0], r[1], 'wr'); WD.found = hit.map(r => r[2]);
  if (say) { const n = WD.lang && D.langs().find(l => l.code === WD.lang), name = n ? n.name : ''; toast(!Object.keys(has).length && !hit.length ? 'No ' + name + ' word on ' + (P.length > 1 ? 'these pages.' : 'this page.') : hit.length + (hit.length === 1 ? ' word' : ' words') + ' of ' + name + '. Hold one to look it up.', 4000); }
}
function wdDrawn() { if (WD.page) { WD.shown = ''; setTimeout(() => wdWords(), 30); } }   // a page was drawn (books.js, front.js)
$('mWords').onclick = () => { goBack(); WD.page = !WD.page; WD.shown = ''; if (WD.page) { WD.lang = wdLang(st.book); wdWords(true); } else for (const r of [$('pageText'), $('flowText'), $('spBook')]) skStrip(r, 'wr'); };
$('rMoreB').addEventListener('click', () => { const b = st.book, D = wdDict(); if (!b) return; const show = !!(D && D.many && !b.fb && !WB.on), l = show && D.langs().find(x => x.code === wdLang(b)); $('mWords').classList.toggle('hidden', !l); if (l) { $('mWordsT').textContent = WD.page ? 'Hide the words' : 'Words on this page'; $('mWordsS').textContent = WD.page ? 'Take the marks away again.' : 'Marks what is a word in ' + l.name + '. The first time it fetches a list of words.'; } });
window.BabelWord = { WD, row: wdRow, open: wdOpen, at: wdAt, word: wdWord, shut: wdShut, lang: wdLang, guess: wdGuess, look: wdLook, step: wdStep, words: wdWords, runs: wdRuns, rects: wdRects, span: wdSpan };
