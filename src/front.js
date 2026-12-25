// =====================================================================
// The front page, second part (the shelf and the card: front-page.js). Here: where its books stand in the library, the reading view, own texts, Your Life, place codes, finds
// =====================================================================
let workerGo = null; const workerUp = new Promise(r => { workerGo = r; });
const WH = new Map();   // place of every front-page book looked up so far: key -> promise of { side, shelf, vol, floor, seg, r }. Found by the same maths as every search: worker, 'find'
const frontRecipe = (id, lang) => ({ b: { k: 'w', id, lang: lang || '' }, df: 0, ds: 0 });
function frontCoords(id, lang) {
  const it = FP.item(id); if (!it) return Promise.reject(new Error(/^own/.test(id) ? 'this text is no longer on this phone' : 'this book is no longer on the front page')); if (it.code || it.find) return refFor(it).then(refCoords);
  const lg = it.make ? '' : FP.ed(it, lang).lang, key = id + '|' + lg + '|' + layoutSig(); let p = WH.get(key);
  if (!p) {
    const at = it.place;   // a book he put somewhere by hand (mybooks.js): it stands there, not where its text belongs
    p = it.kind === 'row' ? (async () => { const job = await FP.rowJob(it); await workerUp; const q = await call('row', job), c = q.coords; st.lastMs = q.ms; return { side: c.side, shelf: c.shelf, vol: c.vol, floor: BM.sNorm(c.floor), seg: BM.sNorm(c.seg), r: frontRecipe(id, lg), why: q.why }; })() : at ? (async () => { await workerUp; const q = await resolveRecipe(at.r); return { side: at.side, shelf: at.shelf, vol: at.vol, floor: q.floor, seg: q.seg, r: at.r, why: null }; })() : (async () => { const str = it.make ? it.make() : (await FP.book(id, lg)).str; await workerUp; const t0 = performance.now(), q = await call('find', { text: str, start: 0, mode: 'unbroken', surround: 'blank', seed: 0 }), c = q.coords; st.lastMs = performance.now() - t0; return { side: c.side, shelf: c.shelf, vol: c.vol, floor: BM.sNorm(c.floor), seg: BM.sNorm(c.seg), r: it.make ? { b: { k: 'c', id }, df: 0, ds: 0 } : frontRecipe(id, lg), why: q.why }; })();
    p.catch(() => WH.delete(key)); WH.set(key, p); if (WH.size > 16) WH.delete(WH.keys().next().value);
  }
  return p;
}
// where a book stands, in words, and for a card of the front page that line with the book's number (numbers.js)
const placeWords = c => 'floor ' + numShort(c.floor) + ', segment ' + numShort(c.seg) + ', ' + sideName(c.side).toLowerCase() + ', shelf ' + (c.shelf + 1) + ', book ' + BM.fmtInt(c.vol + 1);
async function frontSpot(id, lang) { const c = await frontCoords(id, lang || undefined), n = await bookNum(c); return { line: 'It stands at ' + placeWords(c) + '.', num: n.text }; }
async function frontNumber(id) { try { openBookNumber(await withWork('Finding its place\u2026', () => frontCoords(id), 20000)); } catch (e) { if (!e.cancelled) toast('Its number could not be worked out: ' + e.message, 4000); } }   // a tap on the number: all its digits
function frontForget(id) { FP.forget(id); for (const k of [...WH.keys()]) if (k.split('|')[0] === id) WH.delete(k); }
// the whole book of a volume of a pair (front-page.js): taken from the library at its address, like any book
FP.rowText = async it => { const job = await FP.rowJob(it); await workerUp; const q = await call('row', Object.assign(job, { content: true })); return BM.textOf(q.content, 0, BM.N); };
const strBytes = s => { const x = new Uint8Array(BM.N); for (let i = 0; i < BM.N; i++) x[i] = s.charCodeAt(i) - 32; return x; };
// is this one of the books of the shelf? Their title page is nearly empty; then the whole text is compared
async function frontKnow(content) {
  let n = 0; for (let i = 0; i < BM.PAGE; i++) if (!content[i]) n++; if (n < 2300) return null; const head = BM.textOf(content, 0, BM.PAGE);
  for (const it of FP.all()) { if (!/^(book|life|own)$/.test(it.kind) || it.kind === 'life' && !FP.life) continue; for (const e of it.ed) try { if (FP.titlePage(it, e) !== head) continue; const B = await FP.book(it.id, e.lang); let i = BM.PAGE; while (i < BM.N && B.str.charCodeAt(i) - 32 === content[i]) i++; if (i === BM.N) return B; } catch (err) { } } return null;
}

// ---------- the reading view: one column of real letters, drawn from the 410 pages; the page view stays one tap away ----------
const RV = { on: false, b: null, sec: 0, tick: 0, keep: 0, size: LS.get('rsize', 18.5), paper: LS.get('paper', ''), sizes: [15.5, 17, 18.5, 20.5, 23, 26] }, flowEl = $('flow');
// typed quotes and double dashes become the signs of a printed book. prev: the letter before this piece
function typo(s, prev, lang) {
  s = s.replace(/ (?=[\u2013\u2014])/g, '\u00a0'); if (!/["']|--|\.\.\./.test(s)) return s; const low = /^(de|is|cs|sk|bg|sl|hr)/.test(lang || '');
  const opens = (a, i) => { const c = i ? a[i - 1] : prev, d = a[i + 1]; return (!c || /[\s(\[{\u2014\u2013\u201c\u201e\u2018\u201a"'\/-]/.test(c)) && !!d && !/[\s.,;:!?)\]]/.test(d); };
  return s.replace(/(^|[^-])---?(?!-)/g, '$1\u2014').replace(/\.\.\./g, '\u2026').replace(/"/g, (m, i, a) => opens(a, i) ? low ? '\u201e' : '\u201c' : low ? '\u201c' : '\u201d').replace(/'/g, (m, i, a) => opens(a, i) && !/^'(?:tis|twas|twere|twill|twould|em|cause|til|bout|n'|\d\d)(?![a-z])/i.test(a.slice(i)) ? low ? '\u201a' : '\u2018' : low && i && /\s|$/.test(a[i + 1] || ' ') && !/[a-z]/i.test(a[i - 1]) ? '\u2018' : '\u2019');
}
// page numbers in the text that can be tapped: [{ s, e, p }] with p from 0. page: this is a page of the book (80 letters a line, contents with dots), not a block of the reading view
function pageRefs(t, B, page) {
  const out = []; if (B.kind !== 'book') { if (!page || !B.toc.length) return out; } else { const re = /(?:\b(?:turn|go|back|return|on)\s+(?:back\s+|on\s+|over\s+)?to\s+)?\bpage\s+(\d{1,3})\b/gi; let m; while ((m = re.exec(t))) { const p = +m[1]; if (p > 0 && p <= BM.PAGES && (B.fill === 'noise' || p > B.first && p <= B.last + 1)) out.push({ s: m.index, e: m.index + m[0].length, p: p - 1 }); } }
  if (page && B.toc.length) for (let l = 0; l < BM.LINES; l++) { const a = l * BM.COLS, s = t.slice(a, a + BM.COLS), m = /^ {6}\S.*(?: \.|\S) +(\d{1,3}) *$/.exec(s); if (m && B.toc.some(x => x.p === m[1] - 1)) out.push({ s: a + 6, e: a + s.trimEnd().length, p: m[1] - 1 }); }
  return out;
}
// Easy read works for every book the reader opens, by one rule: it shows the letters of the book's pages in the reading view. A book set from a text (b.fb) has its real letters
// and shape; any other book is read from what stands on its pages
const easyBook = b => b.fb || b.plain || (b.plain = plainBook(b));
function plainBook(b) {
  const C = b.content; let h = 2166136261, first = -1, last = 0; for (let i = 0; i < BM.N; i++) { h = Math.imul(h ^ C[i], 16777619); if (C[i]) { const p = i / BM.PAGE | 0; if (first < 0) first = p; last = p; } }
  const key = 'raw|' + (h >>> 0).toString(36), old = Object.keys(FP.at).filter(k => k.startsWith('raw|') && k !== key); old.slice(0, Math.max(0, old.length - 39)).forEach(k => delete FP.at[k]);   // forty places of such books are kept
  return { raw: true, key, id: '', kind: 'raw', fill: '', title: '', lang: '', ed: {}, toc: [], src: null, first: Math.max(0, first), last, of: b };
}
// a paragraph ends at an empty line, at the end of a page, and after a line that stops well short. at: where each letter stands in the book (for the marked passage)
function plainFlow(B) {
  const C = B.of.content, blocks = [], pages = [];
  for (let p = B.first; p <= B.last; p++) {
    let t = '', at = [], begun = false;
    const shut = () => { if (!t) return; if (t.endsWith(' ')) { t = t.slice(0, -1); at.pop(); } if (!begun) { pages.push({ p, b: blocks.length, c: 0 }); begun = true; } blocks.push({ k: 'p', t, p, at }); t = ''; at = []; };
    for (let l = 0; l < BM.LINES; l++) {
      const a = p * BM.PAGE + l * BM.COLS; let end = BM.COLS; while (end && !C[a + end - 1]) end--; if (!end) { shut(); continue; }
      for (let i = 0; i < BM.COLS; i++) { const c = C[a + i]; if (!c && (!t || t.endsWith(' '))) continue; t += String.fromCharCode(c + 32); at.push(a + i); }
      if (end < 60) shut();
    }
    shut();
  }
  if (!blocks.length) { pages.push({ p: 0, b: 0, c: 0 }); blocks.push({ k: 'c', t: 'Every page of this book is empty.', p: 0, at: [] }); }
  return { blocks, pages };
}
function plainHTML(b, m, runs) { // the letters exactly as they are, with the page mark and the marked passage
  let o = m.map(q => `<i class="pm" id="pm${q.p}" aria-hidden="true">${q.p + 1}</i>`).join(''), from = 0, was = false;
  const put = to => { const s = esc(b.t.slice(from, to)); o += was ? '<mark>' + s + '</mark>' : s; from = to; };
  if (runs.length) for (let i = 0; i < b.at.length; i++) { const on = runs.some(r => b.at[i] >= r[0] && b.at[i] < r[1]); if (on !== was) { put(i); was = on; } }
  put(b.t.length); return o;
}
function flowMake(B) { // blocks, the pages that begin in each, running lengths; a book whose parts stand on scattered pages (@page) is read part by part
  if (B.flow) return B.flow; const F = B.flow = B.raw ? plainFlow(B) : frontFlow(B.str, B.first, B.last, B.src), n = F.blocks.length; F.cum = new Float64Array(n + 1); F.marks = new Map(); F.blocks.forEach((b, i) => { F.cum[i + 1] = F.cum[i] + b.t.length + 20; });
  for (const q of F.pages) { if (!F.marks.has(q.b)) F.marks.set(q.b, []); F.marks.get(q.b).push(q); }
  const at = B.fill === 'noise' ? [...String(B.src).matchAll(/^@page +(\d+)/gm)].map(m => m[1] - 1) : [], cut = [0]; for (const p of at) { const q = F.pages.find(x => x.p === p); if (q && q.b && !q.c) cut.push(q.b); } cut.sort((a, b) => a - b); F.sec = [...new Set(cut)].map((b0, i, a) => ({ b0, b1: i + 1 < a.length ? a[i + 1] : n })).filter(s => s.b1 > s.b0); return F;
}
const secOf = (F, b) => Math.max(0, F.sec.findIndex(s => b >= s.b0 && b < s.b1));
function rich(t, marks, B) { // letters -> html, with page marks and tappable page numbers
  const refs = pageRefs(t, B), cuts = [0, t.length]; marks.forEach(q => cuts.push(q.c)); refs.forEach(r => cuts.push(r.s, r.e)); const C = [...new Set(cuts)].filter(c => c >= 0 && c <= t.length).sort((a, b) => a - b); let o = '', open = false;
  C.forEach((c, i) => { if (open && refs.some(r => r.e === c)) { o += '</a>'; open = false; } for (const q of marks) if (q.c === c) o += `<i class="pm" id="pm${q.p}" aria-hidden="true">${q.p + 1}</i>`; const r = refs.find(x => x.s === c); if (r) { o += `<a data-p="${r.p}" role="link" tabindex="0">`; open = true; } if (i + 1 < C.length) o += esc(typo(t.slice(c, C[i + 1]), t[c - 1], B.lang)); });
  return o + (open ? '</a>' : '');
}
function blockHTML(F, i, B) {
  const b = F.blocks[i], m = F.marks.get(i) || [], a = `data-b="${i}"`;
  if (b.toc) return `<div class="toc" ${a}>${m.map(q => `<i class="pm" id="pm${q.p}" aria-hidden="true">${q.p + 1}</i>`).join('')}${b.toc.map(e => `<a data-p="${e.p}" role="link" tabindex="0"><span>${esc(typo(e.t, '', B.lang))}</span><b>${e.p + 1}</b></a>`).join('')}</div>`;
  if (B.raw) return `<p${b.k === 'p' ? '' : ` class="${b.k}"`} ${a}>${plainHTML(b, m, B.of.runs)}</p>`;
  let x = rich(b.t, m, B); if (B.id === 'life') x = x.replace('findahelpline.com', '<a href="https://findahelpline.com" target="_blank" rel="noopener noreferrer">findahelpline.com</a>');   // the quiet page (LIFE.care): the one address in a book that leads out of the library
  return b.k === 'h' ? `<h3 ${a}>${x}</h3>` : b.k === 'b' ? `<p class="b" ${a}>${m.map(q => `<i class="pm" id="pm${q.p}" aria-hidden="true">${q.p + 1}</i>`).join('')}*&ensp;*&ensp;*</p>` : `<p${b.k === 'p' ? '' : ` class="${b.k}"`} ${a}>${x}</p>`;
}
function flowDraw(sec) {
  const b = RV.b, B = easyBook(b), F = flowMake(B), S = F.sec[RV.sec = sec]; let h = '', part = '', len = 0, n = 0; const per = Math.max(20, (flowEl.clientWidth - 64) / (RV.size * 0.5)), lh = RV.size * 1.6;
  const shut = () => { if (part) h += `<section style="contain-intrinsic-size:auto ${Math.round(len)}px">${part}</section>`; part = ''; len = 0; n = 0; };
  for (let i = S.b0; i < S.b1; i++) { part += blockHTML(F, i, B); len += (Math.ceil(F.blocks[i].t.length / per) + 0.3 + (F.blocks[i].k === 'p' ? 0 : 1)) * lh; if (++n >= 16 || len > 1500) shut(); } shut();   // the browser lays out only the parts near the screen (content-visibility)
  const from = FP.item(B.id), by = [B.ed.by, B.ed.year].filter(Boolean).join(', '), left = BM.PAGES - 1 - B.last, one = F.sec.length < 2, care = B.id === 'life' && LIFE.care(FP.life || {});   // care: nothing about empty pages under the quiet page
  $('flowText').innerHTML = (sec === 0 && B.title ? `<header><h2>${esc(typo(B.title, '', B.lang))}</h2>${by ? `<p>${esc(by)}</p>` : ''}</header>` : '') + h + `<footer>${one && !care ? `<p>${B.kind === 'row' ? 'That was the end of this volume. The rest of the book is noise.' : left > 1 ? `The other ${left} pages of this book are empty.` : 'That was the last page.'}</p>` : ''}${B.ed.credit && one ? `<p>${esc(B.ed.credit)}</p>` : ''}</footer>`;
  RV.drawn = b; $('flowText').lang = B.lang || ''; flowEl.classList.toggle('game', !one); $('flowText').classList.toggle('raw', !!B.raw); RV.end = one;
}
function flowLook() { flowEl.style.setProperty('--fs', RV.size + 'px'); const h = new Date().getHours(), night = RV.paper ? RV.paper === 'dark' : h >= 21 || h < 6; $('reader').classList.toggle('dim', night); $('rPaper').setAttribute('aria-label', night ? 'Light paper' : 'Dark paper'); $('rPaper').setAttribute('aria-pressed', night); const i = RV.sizes.indexOf(RV.size); $('rLess').disabled = i === 0; $('rMoreL').disabled = i === RV.sizes.length - 1; }
function readerMode(flow) {
  RV.on = flow; $('reader').classList.toggle('flow', flow); flowEl.classList.toggle('hidden', !flow); $('page').classList.toggle('hidden', flow); const has = !!(st.book && st.book.fb), any = !!(st.book && st.book.any); $('rView').classList.toggle('hidden', !any); $('rView').textContent = any && st.book.any === 'flip' ? 'Flip through' : 'Any page'; $('rZoom').classList.toggle('hidden', flow || has || any); $('rEasy').setAttribute('aria-pressed', flow); typeBox(false);
  (flow ? $('fHead') : $('reader')).insertBefore($('rWhere'), flow ? null : $('page')); trailShow();
}
function flowOff() { RV.b = null; readerMode(false); }
// #flowText holds one section of one book (RV.drawn, RV.sec). Every move to a place in it comes through here first: the same section and block numbers are in other books, too
function flowSure(sec, i) { if (RV.drawn !== RV.b || sec !== RV.sec || !flowBlock(i)) flowDraw(sec); }
function flowForget() { RV.drawn = null; $('flowText').textContent = ''; }   // the book is closed
// opens the reading view: at a page he asked for, else where he stopped, else at the beginning
function flowOpen(b, opt) {
  const B = easyBook(b), at = FP.at[B.key]; RV.b = b; RV.stay = null; RV.p = at && !at.end && !opt.start ? at.p : B.first; if (b.fb && !b.recipe) b.recipe = frontRecipe(B.id, B.lang); const F = flowMake(B); readerMode(true); flowLook();
  if (B.raw ? opt.page > 0 : opt.page >= B.first || opt.page && F.sec.length > 1) easyAt(opt.page);
  else if (at && !at.end && !opt.start && at.b < F.blocks.length) { flowDraw(secOf(F, at.b)); flowTo(at.b, at.f); } else { flowDraw(0); flowEl.scrollTop = 0; if (at) { at.end = 0; } flowWhere(); }
}
// page p in the reading view; where it has no text, the nearest page before it that has (and he is told)
function easyAt(p) {
  if (flowPage(p)) return; const B = easyBook(RV.b), F = flowMake(B), near = F.pages.filter(q => q.p < p).pop() || F.pages[0]; RV.b.page = p; RV.stay = { p }; flowPage(near.p);
  toast('Page ' + (p + 1) + (B.fill === 'noise' ? ' is noise. This is page ' : ' is empty. This is page ') + (near.p + 1) + '.', 3000);
}
// the button Easy read (and the key V): the same page in the other view. The choice is kept for the next book
const easyWanted = b => { const v = LS.get('easyread', null); return v == null ? !!b.fb : !!v; };   // never chosen: as before, a book with a text of its own opens easy
function easySet(on) {
  const b = st.book; if (!b) return; zoomOff(); LS.set('easyread', on); typeBox(false); if (on === RV.on) return; flipStop();
  if (!on) { flowWhere(); const p = RV.p; b.back = { p, top: flowEl.scrollTop }; readerMode(false); showPage(p); return; }
  const k = b.back; flowMake(easyBook(b)); RV.b = b; RV.stay = { p: b.page }; readerMode(true); flowLook();
  if (k && k.p === b.page && $('flowText').childElementCount && RV.drawn === b) { flowEl.scrollTop = k.top; flowWhere(); return; }
  easyAt(b.page);
}
const flowParts = () => [...$('flowText').querySelectorAll(':scope>section')], flowBlock = i => $('flowText').querySelector(`[data-b="${i}"]`), paperTop = () => flowEl.getBoundingClientRect().top;
// puts a place in the text at the top of the paper. Parts far away have only guessed heights until they are near, so look again a few times
function flowPut(el, f, gap) { if (!el) return; const go = () => { if (!el.isConnected) return; const r = el.getBoundingClientRect(); flowEl.scrollTop += r.top - paperTop() + (f || 0) * r.height - gap; }; go(); go(); let n = 0; const again = () => { go(); if (++n < 4) requestAnimationFrame(again); else flowWhere(); }; requestAnimationFrame(again); }
function flowTo(b, f) { flowPut(flowBlock(b), f, f ? 2 : 14); }
function flowPage(p) { // the top of page p; false when there is no text on it
  const F = flowMake(easyBook(RV.b)), q = F.pages.find(x => x.p === p); if (!q) return false; const s = secOf(F, q.b); flowSure(s, q.b); RV.p = p; if (q.b === F.sec[s].b0 && !q.c) { flowEl.scrollTop = s ? 0 : Math.max(0, flowEl.scrollTop + flowBlock(q.b).getBoundingClientRect().top - paperTop() - 14); requestAnimationFrame(flowWhere); } else flowPut($('pm' + p), 0, 16); return true;
}
function flowAt(y) { // the block at height y of the panel, and how far into it
  const P = flowParts(); if (!P.length) return null; let a = 0, z = P.length - 1; while (a < z) { const m = (a + z) >> 1; if (P[m].getBoundingClientRect().bottom <= y) a = m + 1; else z = m; }
  let el = P[a].lastElementChild; for (const x of P[a].children) if (x.getBoundingClientRect().bottom > y) { el = x; break; } const r = el.getBoundingClientRect(); return { b: +el.dataset.b, f: Math.max(0, Math.min(1, (y - r.top) / (r.height || 1))) };
}
function flowWhere(quiet) { // where he is: the thin line, and the place to come back to
  RV.tick = 0; const b = RV.b; if (!RV.on || !b || RV.drawn !== b || !flowEl.clientHeight) return; const B = easyBook(b), F = B.flow, S = F.sec[RV.sec], t = paperTop(), at = flowAt(t + 4), z = flowAt(t + flowEl.clientHeight), done = flowEl.scrollTop + flowEl.clientHeight > flowEl.scrollHeight - 24; if (!at) return;
  let p = F.blocks[S.b0].p; for (const q of F.pages) if (q.b >= S.b0 && q.b < S.b1 && (q.b < at.b || q.b <= z.b && $('pm' + q.p) && $('pm' + q.p).getBoundingClientRect().top < t + 16 + RV.size * 1.4)) p = q.p; const stay = RV.stay; if (stay) { if (stay.top === undefined) stay.top = flowEl.scrollTop; if (Math.abs(flowEl.scrollTop - stay.top) < 4) p = stay.p; else RV.stay = null; } RV.p = p; const L = i => F.cum[i.b] + i.f * (F.cum[i.b + 1] - F.cum[i.b]), k = done ? 1 : Math.max(0, Math.min(1, (L(z) - F.cum[S.b0]) / (F.cum[S.b1] - F.cum[S.b0])));
  if (document.activeElement !== $('rPage')) $('rPage').value = p + 1; $('rThin').firstElementChild.style.transform = `scaleX(${k.toFixed(4)})`; $('rThin').setAttribute('aria-valuenow', Math.round(k * 100));
  if (quiet) return; FP.at[B.key] = Object.assign({ p, b: at.b, f: +at.f.toFixed(3) }, done && RV.end && flowEl.scrollTop > 40 ? { end: 1 } : {}); flowSave();
}
function flowSave() { clearTimeout(RV.keep); RV.keep = setTimeout(() => { RV.keep = 0; LS.set('read', FP.at); }, 400); } addEventListener('pagehide', () => { if (RV.on) flowWhere(); LS.set('read', FP.at); });
function flowKeepPage() { const b = st.book, B = b.fb; if (b.page < B.first || b.page > B.last) return; const F = flowMake(B), q = F.pages.find(x => x.p === b.page); if (q) { FP.at[B.key] = { p: b.page, b: q.b, f: F.blocks[q.b].t.length ? +(q.c / F.blocks[q.b].t.length).toFixed(3) : 0 }; flowSave(); } }
function flowResize() { if (RV.on && RV.b) { const a = FP.at[easyBook(RV.b).key]; flowLook(); if (a) flowTo(a.b, a.f); } }
flowEl.addEventListener('scroll', () => { if (!RV.tick) RV.tick = setTimeout(flowWhere, 140); }, { passive: true });
const readerPage = b => SP.on && SP.p !== SP.from ? SP.p : RV.on && RV.b === b ? RV.p != null ? RV.p : easyBook(b).first : b.page;
function flowSize(d) { const i = RV.sizes.indexOf(RV.size), at = flowAt(paperTop() + 4); RV.size = RV.sizes[Math.max(0, Math.min(RV.sizes.length - 1, (i < 0 ? 2 : i) + d))]; LS.set('rsize', RV.size); flowLook(); if (at) flowTo(at.b, at.f); }
const typeBox = on => { $('rType').classList.toggle('hidden', !on); $('rAa').setAttribute('aria-expanded', !!on); }; $('rAa').onclick = () => typeBox($('rType').classList.contains('hidden')); flowEl.addEventListener('pointerdown', () => typeBox(false));
$('rLess').onclick = () => flowSize(-1); $('rMoreL').onclick = () => flowSize(1);
$('rPaper').onclick = () => { RV.paper = $('reader').classList.contains('dim') ? 'light' : 'dark'; LS.set('paper', RV.paper); flowLook(); };
$('rView').onclick = () => { // the books that are different at each look
  const b = st.book; if (!b || !b.any) return; zoomOff(); if (b.any === 'flip') { if (RV.on) { b.page = RV.p; readerMode(false); showPage(b.page); } flipBook(b); return; }
  let p; do p = 1 + Math.floor(Math.random() * (BM.PAGES - 1)); while (p === readerPage(b)); if (RV.on) { RV.stay = null; easyAt(p); } else showPage(p, true);
};
$('rEasy').onclick = () => easySet(!RV.on);
if (window.matchMedia && matchMedia('(hover:hover) and (pointer:fine)').matches) $('rEasy').title = 'Easy read (V)';
window.addEventListener('keydown', e => { if (e.key.toLowerCase() !== 'v' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !st.book || navStack[navStack.length - 1] !== 'reader' || e.target.matches && e.target.matches('input,textarea,select')) return; e.preventDefault(); easySet(!RV.on); });
// the flip book: twelve pages a second, until he taps again or the book ends
let flipT = 0; const flipStop = () => { clearInterval(flipT); flipT = 0; if (st.book && st.book.any === 'flip') $('rView').textContent = 'Flip through'; };
function flipBook(b) { if (flipT) { flipStop(); return; } $('rView').textContent = 'Stop'; if (b.page === BM.PAGES - 1) showPage(0); flipT = setInterval(() => { if (st.book !== b || b.page === BM.PAGES - 1 || $('reader').classList.contains('hidden')) flipStop(); else showPage(b.page + 1); }, 83); }
// a tapped page number: go there, and remember where he came from
function followRef(p) { const b = st.book; if (!b) return; zoomOff(); b.trail.push(RV.on ? Object.assign({ flow: 1, sec: RV.sec, p: RV.p }, flowAt(paperTop() + 4)) : { p: b.page }); if (b.trail.length > 200) b.trail.shift(); if (!RV.on) showPage(p, true); else if (!flowPage(p)) { readerMode(false); showPage(p); } trailShow(); }
function trailShow() { const b = st.book, t = b && b.trail && b.trail[b.trail.length - 1]; $('rTrail').classList.toggle('hidden', !t); if (t) $('rTrailT').textContent = 'Back to page ' + (t.p + 1); }
$('rTrail').onclick = () => { const b = st.book, t = b && b.trail.pop(); if (!t) return; zoomOff(); if (t.flow) { if (!RV.on) { RV.b = b; readerMode(true); } flowSure(t.sec, t.b); flowTo(t.b, t.f); } else { if (RV.on) readerMode(false); showPage(t.p, true); } trailShow(); };
// a finger is wider than a word: the nearest page number within reach counts
function tapRef(box, e) { let best = null, d = 24; for (const a of box.querySelectorAll('a[data-p]')) for (const r of a.getClientRects()) { const dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right), dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom), k = Math.hypot(dx, dy); if (k < d) { d = k; best = a; } } if (best) followRef(+best.dataset.p); return !!best; }
flowEl.addEventListener('click', e => { if (e.target.closest('button, a[href]') || String(getSelection()).length) return; tapRef(flowEl, e); }); $('page').addEventListener('click', e => { if (st.book && st.book.fb) tapRef($('page'), e); });
flowEl.addEventListener('keydown', e => { const a = e.target.closest && e.target.closest('a[data-p]'); if (a && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); followRef(+a.dataset.p); } });

// ---------- opening from the front page ----------
function placeLater(b, p) { b.where = p; p.then(c => { b.c = c; b.why = c.why; if (st.book === b) { readerHead(); $('book').classList.toggle('marked', bookMarked(b)); $('rBook').classList.toggle('on', bookMarked(b)); } }, e => { b.lost = e.cancelled ? 'Its place was not looked up.' : 'Its place could not be found: ' + e.message; if (st.book === b) readerHead(); }); }
async function frontRead(id, lang, opt) {
  const t0 = performance.now(), it = FP.item(id); if (!it) return; let b;
  try {
    if (it.code || it.find) { const ref = await refFor(it); if (ref.w && FP.item(ref.w[0])) return frontRead(ref.w[0], ref.w[1], { page: ref.page }); const c = await withWork('Finding the book\u2026', () => frontCoords(id), 20000); await openBookAt(c, { page: ref.page || 0, recipe: c.r }); if (st.book) { st.book.name = it.slip; readerHead(); } return; }
    if (it.make) { const s = it.make(); b = { c: null, content: strBytes(s), runs: [], page: 0, why: null, set: null, fb: null, any: it.id === 'flip' ? 'flip' : 'any', name: it.ed[0].title, recipe: { b: { k: 'c', id }, df: 0, ds: 0 } }; }
    else { const B = it.kind === 'row' ? await withWork('Finding the book\u2026', () => FP.book(id, lang), 20000) : await FP.book(id, lang); b = { c: null, runs: [], page: 0, why: null, set: it.kind === 'row' ? { vols: FP.serOf(it.ser), k: it.k - 1, ser: it.ser } : null, fb: B, recipe: frontRecipe(B.id, B.lang) }; let x = null; Object.defineProperty(b, 'content', { get: () => x || (x = strBytes(B.str)) }); }
  } catch (e) { if (!e.cancelled) toast('This book could not be opened: ' + e.message, 4000); return; }
  showBook(b, opt); RV.ms = Math.round(performance.now() - t0); placeLater(b, frontCoords(id, lang)); recEvent('front', id);
}
// in front of the shelf, looking at the book: it glows
function standBefore(c, name, others) {   // others: the places of the other volumes of the same set
  if (FP.used) { prevPlace = { floor: st.floor, seg: st.seg, recipe: st.recipe, pose: { x: st.x, y: st.y, z: st.z, yaw: st.yaw, pitch: st.pitch } }; $('bReturn').classList.remove('hidden'); }
  if (pose) setPose(null); closeAll(); glow.find = { side: c.side, shelf: c.shelf, vol: c.vol, floor: c.floor, seg: c.seg, kind: 'find', more: alsoFound(others || []) }; teleport(c.floor, c.seg, c.side, c.r, c.vol, true);
  lookAtBook(c);
  toast((name || 'The book') + ' glows in front of you.', 4500); saveSoon();
}
// the places of the other volumes of a front-page book that has volumes
const otherVolumes = id => { const it = FP.item(id); return Promise.all(it && it.ser && it.k ? FP.serOf(it.ser).filter(v => v.id !== id).map(v => frontCoords(v.id)) : []); };
async function frontWalk(id, lang) { let c, more; try { [c, more] = await withWork('Finding its place\u2026', () => Promise.all([frontCoords(id, lang), otherVolumes(id)]), 20000); } catch (e) { if (!e.cancelled) toast('Its place could not be found: ' + e.message, 4000); return; } const it = FP.item(id), e = it && FP.ed(it, lang); standBefore(c, it && (it.kind === 'life' && FP.life ? FP.lifeTitle() : e.title), more); }

// the arrows of the reader, for the two volumes of a pair
const volWas = [$('rPrevVol').onclick, $('rNextVol').onclick];
async function frontVolume(set, k, start) {
  const v = FP.serOf(set.ser)[k]; if (!v) return; let page = 0;
  try { if (!start) page = (await FP.book(v.id, 'en')).last; } catch (e) { toast('This book could not be opened: ' + e.message, 4000); return; }
  frontRead(v.id, 'en', start ? { start: true } : { page });
}
$('rNextVol').onclick = e => { const x = st.book && st.book.set; return x && x.ser ? frontVolume(x, x.k + 1, true) : volWas[1](e); };
$('rPrevVol').onclick = e => { const x = st.book && st.book.set; return x && x.ser ? frontVolume(x, x.k - 1, false) : volWas[0](e); };

// ---------- place codes: babel: + a short packed list of page, side, shelf, book and the recipe of the place ----------
const b64u = { put: u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), get: s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)) };
const MDS = ['lines', 'unbroken', 'wrap'], FLS = ['random', 'page', 'blank'];
// where a book is, as a recipe that can be kept: { r, side, shelf, vol, page } or, for a book of the front page, { w: [id, lang], page }
function refOf(b) {
  const page = readerPage(b); if (b.fb && b.recipe && b.recipe.b.k === 'w') return { w: [b.recipe.b.id, b.recipe.b.lang], page }; const c = b.c; if (!c) return null; let r = b.recipe || c.r; if (!r) { const [df, ds] = offsetOf(c); r = isFinite(df) && isFinite(ds) ? recipeAt(df, ds) : placeRecipe(c.floor, c.seg); }
  return { r, mv: 2, side: c.side, shelf: c.shelf, vol: c.vol, page };
}
async function codeOf(ref) {
  // where a fast fall was stopped, the older kind of code has no way to write the place: the Share code (share.js) is given instead, the same box takes it
  if (ref && !ref.w && ref.r.b.k === 'd') return BabelShare.show(BabelShare.encode(ref, layoutSig()));
  let a; if (ref.w) { if (/^(own|life)/.test(ref.w[0])) throw new Error('This text is only on this phone, so a code would lead nowhere on another one.'); a = ['w', ref.w[0], ref.w[1], ref.page]; }
  else { const b = ref.r.b, x = { o: () => [], n: () => [b.f, b.s], f: () => [b.t, b.st, MDS.indexOf(b.md), FLS.indexOf(b.fl), b.sd, b.v || 0], r: () => [b.sd], e: () => [], m: () => [], g: () => [b.row, b.col], w: () => [b.id, b.lang], c: () => [b.id] }[b.k]; if (!x || b.big) throw new Error('This place was picked by its numbers, which are far too long for a code. Copy the floor and the segment in the menu instead.'); a = [ref.page, ref.side, ref.shelf, ref.vol, ref.r.df || 0, ref.r.ds || 0, b.k, ...x()]; if (b.k === 'w' && /^(own|life)/.test(b.id)) throw new Error('This place hangs on a text that is only on this phone.'); const tail = {}; if (layoutSig() !== '8x1600') tail.ls = layoutSig(); if (ref.mv === 2 && needsMove(ref.r)) tail.mv = 2; if (Object.keys(tail).length) a.push(tail); }
  const raw = new TextEncoder().encode(JSON.stringify(a)); let u = raw; try { const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); if (z.length < raw.length) u = z; } catch (e) { } return 'babel:' + (u.length > 60000 ? [...Array(Math.ceil(u.length / 30000)).keys()].map(i => b64u.put(u.subarray(i * 30000, i * 30000 + 30000))).join('') : b64u.put(u));
}
const codeIn = s => { const m = /babel:([A-Za-z0-9_-]{4,})/.exec(String(s).replace(/\s+/g, '')); return m ? m[1] : null; }, codes = new Map();
function codeParse(txt) { const a = JSON.parse(txt); if (!Array.isArray(a)) throw 0; if (a[0] === 'w') return { w: [String(a[1]), String(a[2] || '')], page: a[3] | 0 };
  const [page, side, shelf, vol, df, ds, k, ...x] = a, b = { k }, tail = x[x.length - 1], end = tail && typeof tail === 'object' ? x.pop() : {}, ls = end.ls || '8x1600'; if (k === 'n') { b.f = x[0]; b.s = x[1]; } else if (k === 'f') Object.assign(b, { t: x[0], st: x[1], md: MDS[x[2]], fl: FLS[x[3]], sd: x[4], v: x[5] }); else if (k === 'r') b.sd = x[0]; else if (k === 'g') { b.row = x[0]; b.col = x[1]; } else if (k === 'w') { b.id = x[0]; b.lang = x[1]; } else if (k === 'c') b.id = x[0]; else if (!/^[oem]$/.test(k)) throw 0; return { r: { b, df, ds }, side, shelf, vol, page, ls, mv: end.mv }; }
async function codeOpen(s) { // the packed list, or the plain one if it was too short to pack
  const c = codeIn(s), bad = new Error('That is not a place code. A code begins with babel: and has to be copied whole.'); if (!c) throw bad; let u; try { u = b64u.get(c); } catch (e) { throw bad; }
  for (const f of [async () => new TextDecoder().decode(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()), async () => new TextDecoder().decode(u)]) try { return codeParse(await f()); } catch (e) { } throw bad;
}
const refFor = async it => { if (it.find) return it.find.ref; let p = codes.get(it.code); if (!p) codes.set(it.code, p = codeOpen(it.code)); return p; };
async function refCoords(ref) { // the book a code or a find stands for
  if (ref.w) return frontCoords(ref.w[0], ref.w[1]); await workerUp; if (ref.mv !== 2) { const r = await recipeMoved(ref.r); if (ref.mv !== 2) { ref.r = r; ref.mv = 2; } } const q = await resolveRecipe(ref.r); return { side: ref.side, shelf: ref.shelf, vol: ref.vol, floor: q.floor, seg: q.seg, r: ref.r };
}
async function codeGo(s) { // "Type numbers" takes a code, too
  const ref = await codeOpen(s); if (ref.ls && ref.ls !== layoutSig()) toast('This code was made with other shelves. The book here is a different one.', 4000); const c = await withWork('Finding the book\u2026', () => refCoords(ref), 20000); closeAll(); glow.find = { side: c.side, shelf: c.shelf, vol: c.vol, floor: c.floor, seg: c.seg, kind: 'find' }; teleport(c.floor, c.seg, c.side, c.r, c.vol, true); await openBookAt(c, { page: ref.page || 0, recipe: ref.w ? null : ref.r });
}

// ---------- the reader's small sheet "More" ----------
$('rMoreB').onclick = () => { const b = st.book; if (!b) return; $('mWalk').classList.toggle('hidden', !FP.on); $('mPut').classList.toggle('hidden', !!b.fb); $('mToc').classList.toggle('hidden', !(b.fb && b.fb.toc.length > 2 && (b.fb.fill !== 'noise' || b.fb.kind === 'row'))); $('mTextT').textContent = 'Copy page ' + (readerPage(b) + 1); openSheet('rMore'); };
$('mCopy').onclick = async () => { const b = st.book; try { if (!b.c && !b.fb) await b.where; const s = await codeOf(refOf(b)); goBack(); if (await copyText(s, 'Place', () => ask({ head: 'Copy this code', text: 'Copying is blocked here. Hold a finger on the code, choose all of it and copy it.', value: s, yes: 'Done' }))) toast('Place copied: ' + s.length + ' letters. Whoever gets them can paste them under Map, Type numbers.', 4500); } catch (e) { toast(e.message || 'Its place is not known yet.', 5000); } };
$('mPut').onclick = async () => { const b = st.book; let ref; try { if (!b.c) await b.where; ref = refOf(b); } catch (e) { } if (!ref) { toast('Its place is not known yet.'); return; } const first = b.name || b.fb && b.fb.title || (b.runs.length ? BM.textOf(b.content, b.runs[0][0], Math.min(b.runs[0][1], b.runs[0][0] + 40)).replace(/\s+/g, ' ').trim() : '') || 'Book ' + BM.fmtInt(b.c.vol + 1);
  goBack(); const name = await ask({ head: 'Put on the front page', text: 'It gets a slip among the curiosities, on this phone. What should the slip say?', value: first.slice(0, 40), yes: 'Put it there' }); if (!name) return; const f = { id: 'find' + Date.now().toString(36), name, ref, note: (b.runs.length || b.fb || b.name ? '' : 'You put it here. ') + 'It opens at page ' + (ref.page + 1) + '.', at: Date.now() }; MyB.addFind(f); };
$('mWalk').onclick = () => { const b = st.book; if (!b) return; const n = b.name || (b.fb ? b.fb.title : ''); Promise.all([b.c ? b.c : withWork('Finding its place\u2026', () => b.where, 20000), b.fb ? otherVolumes(b.fb.id) : b.set ? b.set.vols.filter((_, i) => i !== b.set.k).map(v => v.coords) : []]).then(([c, more]) => standBefore(Object.assign({}, c, { r: b.recipe || c.r }), n, more)).catch(e => { if (!e.cancelled) toast('Its place could not be found.'); }); };
$('mText').onclick = () => { const b = st.book, p = readerPage(b); goBack(); copyText(BM.textOf(b.content, p * BM.PAGE, (p + 1) * BM.PAGE).match(/.{80}/g).join('\n'), 'Page ' + (p + 1)); };
$('mToc').onclick = () => { const b = st.book; $('tocList').innerHTML = b.fb.toc.map(e => `<button type="button" data-p="${e.p}"><span>${esc(typo(e.t, '', b.fb.lang))}</span><b>${e.p + 1}</b></button>`).join(''); goBack(); openSheet('rToc'); };
$('tocList').onclick = e => { const t = e.target.closest('[data-p]'); if (!t) return; goBack(); followRef(+t.dataset.p); };

// ---------- one small question: a name, or yes and no ----------
let askDone = null;
function ask(o) { return new Promise(res => { askDone = v => { askDone = null; res(v); }; $('askHead').textContent = o.head; $('askText').textContent = o.text || ''; $('askLab').classList.toggle('hidden', o.value == null); $('askIn').value = o.value || ''; $('askYes').textContent = o.yes; $('askNo').textContent = o.no || 'Cancel'; openSheet('askSheet'); if (o.value != null) setTimeout(() => { $('askIn').focus(); $('askIn').select(); }, 60); }); }
$('askYes').onclick = () => { const v = $('askLab').classList.contains('hidden') ? true : $('askIn').value.replace(/\s+/g, ' ').trim(); if (!v) { $('askIn').focus(); return; } const d = askDone; askDone = null; goBack(); if (d) d(v); };
$('askNo').onclick = () => goBack(); $('askIn').onkeydown = e => { if (e.key === 'Enter') $('askYes').click(); };
['rMore', 'askSheet', 'rToc', 'lifeSheet'].forEach(id => { $(id).querySelector('[data-close]').onclick = () => goBack(); });   // these lie over something: closing them goes back to it
new MutationObserver(() => { if ($('askSheet').classList.contains('hidden') && askDone) { const d = askDone; askDone = null; d(null); } }).observe($('askSheet'), { attributes: true, attributeFilter: ['class'] });

// ---------- texts of his own: kept on this phone (IndexedDB, else the small storage, else just until the page is closed). Adding, editing, taking away: mybooks.js ----------
const OWN = new Map();
async function ownPut(id, src) { OWN.set(id, src); if (await IDB.put('own:' + id, src) && await IDB.get('own:' + id) === src) return true; return LS.set('own.' + id, src); }
FP.ownText = async id => { let s = OWN.get(id); if (s == null) s = await IDB.get('own:' + id); if (s == null) s = LS.get('own.' + id, null); if (s == null) throw new Error('the text is no longer on this phone'); OWN.set(id, s); return s; };
function ownDrop(id) { OWN.delete(id); IDB.del('own:' + id); try { if (!BabelKeys.frozen) localStorage.removeItem(BabelKeys.ls('own.' + id)); } catch (e) { } }
FP.editText = (id, lang) => FP.ownText(id + ':' + lang);   // a book of the page whose text he changed

// ---------- Your Life ----------
function lifeOpen() {
  const a = FP.life || {}; $('lifeList').innerHTML = LIFE.questions.map((q, i) => `<label class="lq"><span>${esc(q.q)}</span>${(q.max || 0) > 60 ? `<textarea rows="2" data-q="${esc(q.id)}" maxlength="${q.max || 200}" placeholder="${esc(q.hint || '')}">${esc(a[q.id] || '')}</textarea>` : `<input data-q="${esc(q.id)}" maxlength="${q.max || 60}" autocomplete="off" enterkeyhint="${i + 1 < LIFE.questions.length ? 'next' : 'done'}" placeholder="${esc(q.hint || '')}" value="${esc(a[q.id] || '')}">`}</label>`).join(''); $('lifeMsg').textContent = ''; openSheet('lifeSheet'); $('lifeSheet').querySelector('.sh-body').scrollTop = 0;
}
$('lifeList').onkeydown = e => { if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return; e.preventDefault(); const F = [...$('lifeList').querySelectorAll('[data-q]')], n = F[F.indexOf(e.target) + 1]; if (n) n.focus(); else $('lifeGo').click(); };
$('lifeGo').onclick = async () => {
  const a = {}; let miss = null; $('lifeList').querySelectorAll('[data-q]').forEach(x => { const v = x.value.replace(/\s+/g, ' ').trim(); if (v) a[x.dataset.q] = v; else if (!miss && LIFE.questions.find(q => q.id === x.dataset.q).need) miss = x; });
  if (miss) { $('lifeMsg').textContent = 'Only this one is needed.'; miss.scrollIntoView({ block: 'center' }); miss.focus(); return; }
  if (JSON.stringify(a) !== JSON.stringify(FP.life)) { FP.life = a; LS.set('life', a); frontForget('life'); for (const k of Object.keys(FP.at)) if (k.startsWith('life|')) delete FP.at[k]; LS.set('read', FP.at); } goBack(); FP.pick('A', 'life'); await frontRead('life', null, { start: true });
};

// ---------- coming and going ----------
// what the front page asks for. Reading works as soon as this script runs; walking, the map and the finder need the library
function frontAct(what, id) {
  if (!FP.ready && /^(walk|map|find|in)$/.test(what)) { FP.wait = [what, id]; toast('One moment, the library is still being built.', 2500); if (what === 'in') FP.wantIn = true; return; }
  let it = FP.item(id); if (it && it.kind === 'series' && /^(read|start|walk|number)$/.test(what)) { it = FP.serTarget(it, what); id = it.id; }   // the card of a pair: its first volume, or the one he is in
  const lang = it && FP.ed(it).lang;
  if (what === 'in') frontIn(); else if (what === 'map') openMap(); else if (what === 'find') openSheet('finder'); else if (what === 'read') frontRead(id, lang); else if (what === 'start') frontRead(id, lang, { start: true }); else if (what === 'walk') frontWalk(id, lang);
  else if (what === 'life') lifeOpen(); else if (what === 'number') frontNumber(id); else if (what === 'gal') BabelGal.kept(id); else if (what === 'show') BabelFound.front(id); else MyB.act(what, id);
}
function frontPlace() { const f = numParts(st.floor), s = numParts(st.seg), side = sideName(sideOf(st.z)); return f.plain && s.plain && (f.text + s.text).length < 16 ? 'Floor ' + esc(f.text) + ', segment ' + esc(s.text) + ', ' + side.toLowerCase() : side + ', floor ' + (f.plain ? esc(f.text) : f.sign + f.m.slice(0, 4) + '\u00d710<sup>' + f.e + '</sup>'); }
function frontDone(saved) { // the library is ready: the bar at the bottom becomes the way in
  FP.ready = true; FP.work = frontSpot; FP.spots(); START.been = !!saved && saved.been !== false; FP.used = START.been; $('loading').classList.add('still'); if (FP.goal !== 'lobby') frontGoal(!START.been || saved.lob); else frontGoal(true); const w = FP.wait; FP.wait = null; if (FP.wantIn) { FP.wantIn = false; frontIn(); } else { if (w) frontAct(w[0], w[1]); if (scene3) setTimeout(chasmPicture, 700); }
}
// the drawing behind the title turns into the real thing: one picture of the chasm at night, where he is, drawn once. His own time and view are put back at once
function chasmPicture() {
  if (!START.quick || !FP.on || !scene3 || SAFE.on || pl.falling || window.__noRender || sheetOpen() || $('chasm') || document.hidden) return; const K = { t: st.time, y: st.yaw, p: st.pitch, v: LK.view, pr: T.pr }, c = document.createElement('canvas'), t0 = performance.now();
  try {
    LK.view = { x: 20, z: 0, y: 3.62, x0: st.x, z0: st.z }; st.yaw = -Math.PI / 2; st.pitch = 0; st.time = Math.floor(st.time / 1440) * 1440 + 1410; LK.snapTime(); T.pr = Math.max(K.pr, Math.min(window.devicePixelRatio || 1, 1.75, window.__forcePR || 9)); if (START.chasmPr) T.pr = Math.min(T.pr, START.chasmPr); K.q = LK.q; LK.q = Object.assign({}, K.q, { ns: 1 }); LK.still.on = false; resize(); render();
    const q = renderer.domElement; c.width = q.width; c.height = q.height; c.getContext('2d').drawImage(q, 0, 0); c.id = 'chasm'; c.setAttribute('aria-hidden', 'true'); if (!safeLook(false)) { $('pic').appendChild(c); requestAnimationFrame(() => requestAnimationFrame(() => $('loading').classList.add('real'))); }
  } catch (e) { safeLog('the picture for the front page: ' + e.message); }
  st.time = K.t; st.yaw = K.y; st.pitch = K.p; LK.view = K.v; T.pr = K.pr; if (K.q) LK.q = K.q; LK.still.on = true; LK.snapTime(); resize(); NPC.dirty = true; FP.picMs = Math.round(performance.now() - t0);
}
// where the way in leads: to the lobby the first time and when he was there last, else to the place in the library where he was
function frontGoal(lobby) { if (window.__noLobby || LOB.failed) lobby = false; FP.goal = lobby ? 'lobby' : 'library'; const back = START.been || LOB.built; FP.setIn(back ? 'Go back in' : 'Walk in', !back ? '' : lobby ? 'The lobby' : frontPlace()); if (FP.after) FP.after(); }
function frontIn() { if (FP.goal === 'lobby') { lobGo(); return; } closeAll(); frontGone(); const p = FP.pend; FP.pend = null; if (p) bookBack(p); }   // back to where he was; the book he had open there opens again
function frontGone() {
  if (!FP.on || !FP.ready) return; FP.used = true; if (!START.done) { FP.skip(); $('loading').classList.remove('gone', 'hidden', 'still', 'real'); updateHud(true); worldGo(); return; }     // the first time: the library is built now, behind the picture of the chasm
  FP.on = false; document.body.classList.remove('infront'); $('loading').classList.add('hidden'); setTimeout(() => { if (!FP.on && START.done) $('loading').classList.add('gone'); }, 900); updateHud(true); startGoing(); startLoop();
}
function frontShow() { // from the menu, or on coming back
  const was = LOB.on || LOB.opening || !START.been; closeAll(); lensTo(1, true); if (input.mouseLook) stopMouseLook(); if (LOB.on) { LOB.kept = true; lobClose(); START.want = false; } document.body.classList.add('infront'); FP.show(); $('fp').scrollTop = 0; $('loading').classList.add('still'); frontGoal(was); saveSoon(); setTimeout(chasmPicture, 1200);
}
$('bFront').onclick = () => frontShow();
FP.act = frontAct; if (FP.on) document.body.classList.add('infront');
// closing the reader on the front page: the card says where he stopped
function frontAfterRead() { if (FP.on) requestAnimationFrame(() => { if (FP.on) FP.draw(); }); }
if (FP.wait && /^(read|paste|file|life|start|save|edit|move|place|remove|number)$/.test(FP.wait[0])) { const w = FP.wait; FP.wait = null; setTimeout(() => { FP.draw(); frontAct(w[0], w[1]); }, 0); }
// dev: opens every book of the front page once, at its place in the library, and compares: the book there = the text here; the letters of the pages = the source spelled out
async function frontCheck(say) {
  const out = []; for (const it of FP.all()) { if (it.kind === 'life' && !FP.life || it.place || it.kind === 'series' || FP.hidden(it.id)) continue; for (const e of it.ed) { const name = e.title + (it.ed.length > 1 ? ' (' + e.name + ')' : ''); if (say) say(name); try {
    const c = await frontCoords(it.id, e.lang), q = await call('open', { c: { side: c.side, shelf: c.shelf, vol: c.vol, floor: plain(c.floor), seg: plain(c.seg) } }); let ok = true, info = ''; if (it.make || /^(book|life|own|row)$/.test(it.kind)) { const B = it.make ? { str: it.make() } : await FP.book(it.id, e.lang); let i = 0; while (i < BM.N && B.str.charCodeAt(i) - 32 === q.content[i]) i++; ok = i === BM.N; info = ok ? '' : 'differs from letter ' + (i + 1);
      if (ok && !it.make) { const F = frontFlow(B.str, B.first, B.last), G2 = frontFlow(B.str, B.first, B.last, B.src), w = x => x.blocks.map(b => frontFold(b.t)).join(' ').replace(/\s+/g, ' '); ok = w(F) === w(G2); info = ok ? 'pages ' + (B.first + 1) + ' to ' + (B.last + 1) : 'the reading view has other letters than the pages'; } }
    out.push({ name, pass: ok, info }); } catch (err) { out.push({ name, pass: false, info: err.message }); } } } return out;
}
/*@dev*/
// dev: a book opened straight into easy read. 'shelf' is a book of noise from a shelf, else one of the front page
async function devEasy(what) { LS.set('easyread', true); closeAll(); if (what !== 'shelf') { await frontRead('bottle', 'en', { start: true }); return; } await workerUp; const q = (await call('addr', { kind: 'rand', seed: 7 })).coords; await openBookAt({ side: q.side, shelf: q.shelf, vol: q.vol, floor: BM.sNorm(q.floor), seg: BM.sNorm(q.seg) }, { page: 0 }); }
$('dEasy').onclick = () => devEasy(); $('dSpread').onclick = () => devEasy('shelf').then(() => levelSet(1)); $('dWhole').onclick = () => devEasy('shelf').then(() => levelSet(2)); $('dEasyShelf').onclick = () => devEasy('shelf');
$('dFront').onclick = async () => { const o = $('testOut'); const r = await frontCheck(n => { o.textContent = 'Opening ' + n + '\u2026'; }); o.innerHTML = `<b>${r.filter(x => x.pass).length}/${r.length} books are right</b><br>` + r.map(x => (x.pass ? 'PASS ' : 'FAIL ') + esc(x.name) + (x.info ? ' (' + esc(x.info) + ')' : '')).join('<br>'); };
window.BabelFront = { FP, RV, WH, get SP() { return SP; }, get WB() { return WB; }, spreadSet, levelSet, easySet, easyBook, t: { openBookAt: (c, o) => openBookAt(c, o), call: (...a) => call(...a), flowMake, showPage, ownPut, closeAll: () => closeAll(), immApply: () => immApply(), sNorm: v => BM.sNorm(v) }, frontCoords, frontRead, frontWalk, frontKnow, frontCheck, frontShow, frontIn, frontAct, codeOf, codeOpen, codeGo, refOf, followRef, flowPage, flowAt, flowWhere, typo, pageRefs, ask, standBefore, get prevPlace() { return prevPlace; } };   // dev and tests
/*@/dev*/
