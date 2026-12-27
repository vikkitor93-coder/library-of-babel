// The front page, first part: the shelf, the slips and the card. It runs before three.js has been asked for (FRONT.md), so it stands in the first moments and can be looked at while the
// library is built. What needs the library (reading, walking there, own texts, place codes) is in front.js, inside the app: it takes over with FP.act; a tap that comes earlier waits in FP.wait.
const FP = (function () {
  const $ = id => document.getElementById(id), root = $('loading'), qs = new URLSearchParams(location.search);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const get = (k, d) => { try { const v = localStorage.getItem(BabelKeys.ls(k)); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, put = (k, v) => { if (BabelKeys.frozen) return true; try { localStorage.setItem(BabelKeys.ls(k), JSON.stringify(v)); return true; } catch (e) { return false; } };
  // sel: the chosen book of each shelf. at: where he stopped, by 'id|lang'. lang: the language he chose. own: his texts (the texts themselves: front.js). finds: books he put here himself. life: his answers
  // lay: how the shelves were changed (mybooks.js). pub: what came with the public page. dev: may change everything (the site author's builds, mybooks.js)
  const fp = { on: false, up: false, ready: false, act: null, wait: null, wantIn: false, sel: Object.assign({ A: '', B: '' }, get('front', {})), at: get('read', {}), lang: get('lang', {}), own: get('own', []), temp: get('rbtemp', []), finds: get('finds', []), life: get('life', null), get, put, esc, pages: new Map(), mem: [], ownText: null, editText: null, pub: new Set(), dev: false, after: null, work: null, nums: get('nums', {}), fresh: new Set() };
  fp.lay = Object.assign({ shelves: [], order: {}, gone: [], edits: {} }, get('lay', {}));
  // ---------- what stands on the shelves ----------
  const LIFEBOOK = { id: 'life', slip: 'Your Life', kind: 'life', fill: 'blank', seed: 7, ed: [{ lang: 'en', name: 'English', title: 'Your Life', by: '', year: '', note: 'Answer a few questions and read the book about you. It stood on its shelf before you were born.' }] };
  const NEWBOOK = { id: 'new', slip: 'Your own', kind: 'new', ed: [{ lang: '', title: 'Your own', note: 'Bring any text you like: a story, a letter, a whole novel. The library has it as a book, and it gets a place on this shelf. It stays on this phone.' }] };
  fp.rows = { A: { head: 'Worth reading', sub: 'Somebody found these, and left a slip in each.' }, B: { head: 'Curiosities', sub: 'Odd ones. They had to be here somewhere.' } };
  // ---------- real series: two books that the library's own maths puts side by side (SERIES.md) ----------
  // a card among the curiosities for every pair. A volume is not on the shelf: it is opened like any book of the library, at the address that its recipe stands for (rows-math.js).
  // Its text, the typeset pages, is fetched when it is needed: the recipe cannot be worked out without it
  const APART = 'Nobody placed these. The noise around the text was searched until the library\u2019s own rules put volume 2 right after volume 1.';
  const volItems = FRONT_SERIES.flatMap(s => s.vols.map(v => ({ id: 'sv-' + s.id + '-' + v.k, slip: v.title, kind: 'row', vol: true, ser: s.id, k: v.k, home: 'B', seed: s.seed, fill: 'noise', row: { s, v },
    ed: [{ lang: 'en', name: 'English', title: v.title, by: s.by, year: v.year, note: '', credit: v.credit, words: v.words, key: s.id + '-' + v.k }] })));
  fp.serOf = id => volItems.filter(v => v.ser === id);
  // which volume a tap on the card means. Reading: the one he is in, or the one after those he finished; walking: the first
  fp.serTarget = (b, what) => {
    const L = fp.serOf(b.ser.id), at = v => fp.at[v.id + '|en'] || {}; if (what !== 'read' && what !== 'start') return L[0];
    let k = -1; L.forEach((v, i) => { if (at(v).p > 0 && !at(v).end) k = i; }); if (k >= 0) return L[k];
    L.forEach((v, i) => { if (at(v).end) k = i; }); return L[k + 1] || L[0];
  };
  // the typeset pages of a volume: inside the page (the one-file page), or as a small file next to it
  let serz = null; const texts = new Map();
  const packed = async () => { if (!serz) { if (!$('serz') && document.readyState === 'loading') await new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true })); const e = $('serz'); serz = e ? JSON.parse(e.textContent) : {}; } return serz; };
  const serLoad = async key => {
    const Z = await packed(); if (Z[key]) return frontUnpack(Z[key]);
    const S = (window.BABEL_BUILD || {}).series, url = typeof S === 'string' && S ? S + key + '.z' : S && S.map && S.map[key];
    if (!url) throw new Error('This copy of the page does not carry the text of these books. The page on the web does.');
    let r; try { r = await fetch(url); } catch (x) { throw new Error('The text could not be loaded. Is this phone online?'); }
    if (!r.ok) throw new Error('The text could not be loaded (' + r.status + ').'); return frontUnzip(new Uint8Array(await r.arrayBuffer()));
  };
  fp.serPages = key => { let p = texts.get(key); if (!p) { texts.set(key, p = serLoad(key).then(t => t.split('\n').map(l => l.padEnd(80)).join(''))); p.catch(() => texts.delete(key)); } return p; };
  // what the worker needs to work out the address of a pair: the recipe, and both texts
  fp.rowJob = async b => { const s = b.row.s; return { rec: { seed: s.seed, region: s.region, digits: s.digits }, books: await Promise.all(s.vols.map(async v => ({ at: v.at, pages: await fp.serPages(s.id + '-' + v.k) }))), j: b.k - 1 }; };
  // what he changed about a book that came with the page: its slip, and for one language its title, author, line on the card or text
  const changed = b => { const x = fp.lay.edits[b.id]; if (!x) return b; return Object.assign({}, b, x.slip ? { slip: x.slip } : {}, { edited: true, at: x.at, ed: b.ed.map(e => { const c = x.ed && x.ed[e.lang]; return c ? Object.assign({}, e, c.title ? { title: c.title } : {}, c.by != null ? { by: c.by, year: c.by === e.by ? e.year : '' } : {}, c.note != null ? { note: c.note, fact: '' } : {}, c.hasSrc ? { hasSrc: true, words: c.words } : {}) : e; }) }); };
  fp.hidden = id => fp.lay.gone.includes(id);   // taken off the shelves
  // the books that come with the page, as they were written
  const given = () => FRONT_BOOKS.map(b => Object.assign({ kind: 'book', home: 'A' }, b)).concat(FRONT_BOOKS.some(b => b.id === 'life') ? [] : [Object.assign({ home: 'A' }, LIFEBOOK)], FRONT_CURIOS.map(c => ({ id: c.id, slip: c.slip, kind: 'curio', home: 'B', make: c.make, code: c.code, ed: [{ lang: 'en', title: c.title, note: c.note }] })), FRONT_SERIES.map(s => ({ id: 'ser-' + s.id, slip: s.slip, kind: 'series', home: 'B', ser: s, ed: [{ lang: 'en', title: s.title, by: s.by, year: s.year, note: s.note }] })));
  fp.original = id => given().find(b => b.id === id) || null;
  const ownItem = o => ({ id: o.id, slip: o.title, kind: 'own', home: 'A', fill: 'blank', seed: 1, at: o.at, place: o.place || null, where: o.where || '', ed: [{ lang: '', title: o.title, by: o.by || '', year: '', note: o.note || (fp.pub.has(o.id) || o.from ? '' : 'Your own text.'), words: o.words }] });
  // every book there is, whatever shelf it is on; home: the shelf it stands on until somebody moves it
  fp.all = () => { const g = given().map(changed); return g.filter(b => b.home === 'A').concat(
    fp.own.map(ownItem),
    g.filter(b => b.home === 'B'),
    fp.finds.map(f => ({ id: f.id, slip: f.name, kind: 'find', home: 'B', find: f, ed: [{ lang: '', title: f.name, note: f.note || '' }] })), volItems); };
  fp.rowList = () => ['A', 'B'].concat(fp.lay.shelves.map(s => s.id));
  fp.row = r => { if (fp.rows[r]) return fp.rows[r]; const s = fp.lay.shelves.find(x => x.id === r) || {}; return { head: s.name || 'Shelf', sub: s.given ? 'Received. Only on this device.' : '' }; };
  // a book or a find that came in a collection somebody gave (coll-app.js): read and walked to like one's own, but not changed, sent on or shown
  fp.given = id => { const x = fp.own.find(o => o.id === id) || fp.finds.find(o => o.id === id); return !!x && !!x.from; };
  // the books of one shelf, in order. The empty place for a new one always ends the first shelf
  fp.items = row => {
    const all = fp.all(), byId = new Map(all.map(b => [b.id, b])), rows = fp.rowList(), used = new Set(), out = {};
    for (const r of rows) out[r] = (fp.lay.order[r] || []).filter(id => byId.has(id) && !used.has(id) && used.add(id)).map(id => byId.get(id));
    for (const b of all) if (!used.has(b.id) && !b.vol) out[rows.includes(b.home) ? b.home : 'A'].push(b);
    const L = (out[row] || []).filter(b => !fp.hidden(b.id)); return row === 'A' ? L.concat([NEWBOOK]) : L;
  };
  fp.item = id => id === 'new' ? NEWBOOK : fp.all().find(b => b.id === id) || fp.temp.filter(o => o.id === id).map(ownItem)[0] || typeof DICT !== 'undefined' && DICT.item(id) || null;   // temp: real books fetched and not (yet) on a shelf (realbooks.js)
  // may this one be edited, moved and taken away here? What was added on this phone: always. What came with the page: only in the site author's builds
  fp.can = b => b.kind !== 'new' && !fp.given(b.id) && (fp.dev || (b.kind === 'own' || b.kind === 'find') && !fp.pub.has(b.id));
  fp.ed = (b, lang) => b.ed.find(e => e.lang === (lang != null ? lang : fp.lang[b.id])) || b.ed[0];
  const kept = (b, e) => fp.at[b.id + '|' + e.lang];
  // ---------- the text of a book of the shelf: its source set as the 410 pages. The last few are kept ----------
  fp.source = async (b, e) => b.kind === 'life' && !e.hasSrc ? LIFE.compose(fp.life || {}) : b.kind === 'own' ? fp.ownText(b.id) : e.hasSrc ? fp.editText(b.id, e.lang) : frontUnpack(e.z);
  // what stands on the title page, and that page as it is printed (ftTitle: front-type.js)
  fp.meta = (b, e) => Object.assign({ id: b.id, fill: b.fill, seed: b.seed }, e, b.kind === 'life' && fp.life ? { title: lifeTitle(), by: '' } : {});
  fp.titlePage = (b, e) => { const a = ftTitle(fp.meta(b, e)); let s = ''; for (let l = 0; l < FT.LINES; l++) s += (a[l] || '').padEnd(FT.COLS); return s; };
  fp.book = (id, lang) => {
    const b = fp.item(id); if (!b || !/^(book|life|own|row|dict)$/.test(b.kind)) return Promise.reject(new Error('This book is no longer on its shelf.'));
    const e = fp.ed(b, lang), key = id + '|' + e.lang; let m = fp.mem.find(x => x.key === key);
    if (!m) { m = { key, p: (async () => { if (b.kind === 'dict') { const B = await DICT.volume(id); fp.pages.set(key, [B.first, B.last, B.words]); return B; } if (b.kind === 'row') { const v = b.row.v, str = await fp.rowText(b); fp.pages.set(key, [v.first, v.last, v.words]); return { key, id, lang: e.lang, kind: b.kind, fill: b.fill, ed: e, title: e.title, by: e.by, src: null, str, toc: v.toc, first: v.first, last: v.last, words: v.words }; } const src = await fp.source(b, e), meta = fp.meta(b, e), s = frontSet(src, meta); fp.pages.set(key, [s.first, s.last, s.words]); return Object.assign({ key, id, lang: e.lang, kind: b.kind, fill: b.fill, ed: e, title: meta.title, by: e.by, src }, s); })() }; m.p.catch(() => { fp.mem = fp.mem.filter(x => x !== m); }); }
    fp.mem = [m].concat(fp.mem.filter(x => x !== m)).slice(0, 3); return m.p;
  };
  fp.forget = id => { fp.mem = fp.mem.filter(x => x.key.split('|')[0] !== id); for (const k of [...fp.pages.keys()]) if (k.split('|')[0] === id) fp.pages.delete(k); };
  const lifeTitle = () => typeof LIFE.title === 'function' ? LIFE.title(fp.life) : 'The Life of ' + (String(fp.life.name || '').trim() || 'Somebody'); fp.lifeTitle = lifeTitle;
  // ---------- drawing ----------
  const mins = w => { const m = Math.max(1, Math.round(w / 230)); return m === 1 ? '1 minute' : m < 90 ? m + ' minutes' : 'About ' + Math.round(m / 60) + ' hours'; }, num = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  function shelf(row) {
    const L = fp.items(row), box = $('fp' + row); if (!L.some(b => b.id === fp.sel[row])) fp.sel[row] = L.length ? L[0].id : '';
    box.innerHTML = `<h2 id="fph${row}">${esc(fp.row(row).head)}</h2><p>${esc(fp.row(row).sub)}</p><div class="fs-w"><div class="fs-x"><div class="fs-r" role="group" aria-labelledby="fph${row}">` + L.map(b => { const e = fp.ed(b), a = kept(b, e); return `<button type="button" class="fb${b.id === fp.sel[row] ? ' on' : ''}${a && a.p > 0 ? ' begun' : ''}${b.kind === 'new' ? ' none' : ''}" data-id="${esc(b.id)}" aria-pressed="${b.id === fp.sel[row]}"><span class="pull"><span class="slip"${e.lang ? ` lang="${esc(e.lang)}"` : ''}><span>${esc(slipText(b.slip || e.title))}</span></span><i class="vol"></i></span></button>`; }).join('') + `</div></div></div><div class="fc" aria-live="polite"></div>`;
    box.querySelectorAll('.slip>span').forEach(fit); card(row);
  }
  // the longest word has to fit on the slip: a little smaller, down to three quarters; a word that is longer still is divided
  const fit = s => { const box = s.parentNode; box.style.fontSize = ''; const w = box.clientWidth - 5; if (w < 20) return; const L = s.textContent.split(/[\s\u00ad]+/).filter(x => x.length > 9); if (!L.length) return; const c = fit.c || (fit.c = document.createElement('canvas').getContext('2d')), px = parseFloat(getComputedStyle(s).fontSize); c.font = '600 ' + px + 'px Slip,cursive'; const m = Math.max(0, ...L.map(x => c.measureText(x).width).filter(x => x < w / 0.75)); if (m > w) box.style.fontSize = (px * w / m).toFixed(1) + 'px'; };
  // a slip is narrow: long words may break, a long name is cut
  const slipText = t => { t = String(t).trim(); return t.length > 44 ? t.slice(0, 42).replace(/\s+\S*$/, '') + '\u2026' : t; };
  function metaOf(b, e, pg) { // how long, which pages
    if (b.fill === 'noise') return pg ? `Pages ${pg[0] + 1} to ${pg[1] + 1} of 410, in an order you choose` : 'You choose the order of the pages'; const w = pg ? pg[2] : e.words;
    return [w ? mins(w) : '', pg ? (pg[0] === pg[1] ? 'page ' + (pg[0] + 1) : `pages ${pg[0] + 1} to ${pg[1] + 1}`) + ' of 410' : ''].filter(Boolean).join(', ');
  }
  // ---------- where a book stands, and its number. Only the library can work them out (front.js gives fp.work), so what was worked out before is shown at once ----------
  // and looked at again once a visit: one book at a time, only for a shelf that is on the screen, so that the front page stays quick
  const spotSig = (b, e) => { const s = JSON.stringify([b.kind, e.title, e.by, e.words, e.z || '', b.at, b.place, b.fill, b.seed, b.kind === 'life' ? fp.life : 0, b.find ? b.find.ref : 0, b.code || 0, b.make ? String(b.make) : 0]); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; };
  const spotHTML = (where, k, id) => { const line = where || (k && k.line) || ''; return (line ? `<p class="meta">${esc(line).replace(/\u00d710\^([\d,]*\d)/g, '\u00d710<sup>$1</sup>')}</p>` : '') + (k ? `<p class="meta"><button type="button" class="ln" data-do="number"${id ? ` data-id="${esc(id)}"` : ''}>Book number ${esc(k.num)}</button></p>` : ''); };
  let spotT = 0, spotBusy = false;
  fp.spots = () => { clearTimeout(spotT); spotT = setTimeout(spotNext, 300); };
  async function spotNext() {
    if (spotBusy || !fp.work || !fp.on) return;
    const el = [...document.querySelectorAll('#fpRows .spot')].find(x => { if (fp.fresh.has(x.dataset.spot + '|' + x.dataset.sig)) return false; const r = x.closest('.fs').getBoundingClientRect(); return r.width > 0 && r.top < innerHeight && r.bottom > 0; }); if (!el) return;
    const key = el.dataset.spot, sig = el.dataset.sig, [id, lang] = key.split('|'); spotBusy = true;
    try {
      const k = await fp.work(id, lang); delete fp.nums[key]; fp.nums[key] = { sig, line: k.line, num: k.num }; for (const old of Object.keys(fp.nums).slice(0, -60)) delete fp.nums[old]; put('nums', fp.nums);
      for (const x of document.querySelectorAll('#fpRows .spot')) if (x.dataset.spot === key && x.dataset.sig === sig) x.innerHTML = spotHTML((fp.item(id) || {}).where, fp.nums[key], x.closest('.sv') ? id : '');
    } catch (e) { fp.spotError = id + ': ' + e.message; }   // the card stays without it; a tap on Read says what is wrong
    fp.fresh.add(key + '|' + sig); spotBusy = false; fp.spots();
  }
  // the card of a pair: one Read for both, a Walk to the first, and for each volume its own place and book number
  function serCard(b, box) {
    const s = b.ser, L = fp.serOf(s.id), e = b.ed[0], next = fp.serTarget(b, 'read'), a = fp.at[next.id + '|en'] || {}, again = L.every(v => (fp.at[v.id + '|en'] || {}).end), by = [e.by, e.year].filter(Boolean).join(', ');
    const act = (what, cls, text, id) => `<button type="button" class="${cls}" data-do="${what}"${id ? ` data-id="${esc(id)}"` : ''}>${text}</button>`, can = fp.can(b);
    const vols = L.map(v => { const x = v.ed[0], key = v.id + '|en', sig = String(spotSig(v, x)), kn = fp.nums[key], r = fp.at[key] || {};
      return `<li><p class="svh"><b>${esc('Volume ' + v.k + ': ' + x.title)}</b> <span>${esc(mins(x.words))}</span></p><div class="svb">${act('read', 'ln', r.end ? 'Read again' : r.p > 0 ? 'Go on, page ' + (r.p + 1) : 'Read volume ' + v.k, v.id)}</div><div class="spot" data-spot="${esc(key)}" data-sig="${sig}">${spotHTML('', kn && kn.sig === sig ? kn : null, v.id)}</div></li>`; }).join('');
    box.innerHTML = `<h3>${esc(e.title)}</h3><p class="by"><span>${esc(by)}</span></p><p class="note">${esc(e.note)}</p><div class="go">${act('read', 'rd', a.p > 0 && !a.end ? 'Go on, volume ' + next.k : again ? 'Read again' : 'Read')}${act('walk', 'wk', 'Walk to it')}</div>`
      + `<p class="fact">${esc(APART)}</p><ol class="sv">${vols}</ol>` + (can ? `<div class="more">${act('move', 'ln', 'Move')}${act('remove', 'ln', 'Delete')}</div>` : '');
    fp.spots();
  }
  function card(row) {
    const b = fp.item(fp.sel[row]), box = $('fp' + row).querySelector('.fc'); if (!b) { box.innerHTML = ''; return; } if (b.kind === 'series') return serCard(b, box); const e = fp.ed(b), key = b.id + '|' + e.lang, a = kept(b, e), life = b.kind === 'life' && !fp.life, pg = fp.pages.get(key), real = /^(book|life|own)$/.test(b.kind) && !life;
    const by = [e.by, e.year].filter(Boolean).join(', '), spot = b.kind !== 'new' && !life, sig = spot ? String(spotSig(b, e)) : '', kn = fp.nums[key];
    const act = (what, cls, text) => `<button type="button" class="${cls}" data-do="${what}">${text}</button>`;
    const go = b.kind === 'new' ? act('paste', 'rd', 'Paste a text') + act('file', 'wk2', 'Choose a file') : life ? act('life', 'rd', 'Answer the questions') : act('read', 'rd', a && a.end ? 'Read again' : a && a.p > 0 ? 'Go on, page ' + (a.p + 1) : 'Read') + act('walk', 'wk', 'Walk to it') + (b.kind === 'find' ? act('gal', 'wk', 'To the gallery') : '');
    const can = fp.can(b), more = (a && a.p > 0 && !a.end ? act('start', 'ln', 'From the start') : '') + (b.kind === 'life' && fp.life ? act('life', 'ln', 'Change my answers') : '') + (b.kind !== 'new' && !life ? act('save', 'ln', 'Save as a file') : '')
      + (/^(own|find)$/.test(b.kind) && !fp.given(b.id) && window.BabelFound && BabelFound.can() ? act('show', 'ln', 'Show it to everyone') : '')
      + (can ? (b.kind !== 'life' ? act('edit', 'ln', 'Edit') : '') + act('move', 'ln', 'Move') + (b.kind === 'own' ? act('place', 'ln', 'Change its place') : '') + act('remove', 'ln', b.kind === 'find' ? 'Take it off' : 'Delete') : '');
    const note = b.kind === 'life' && fp.life ? LIFE.care(fp.life) ? 'A page for you.' : 'The book about you, as far as it goes. It stood on its shelf before you were born.' : e.note;
    box.innerHTML = `<h3${e.lang && e.lang !== 'en' ? ` lang="${esc(e.lang)}"` : ''}>${esc(b.kind === 'life' && fp.life ? lifeTitle() : e.title)}</h3>` + (by || b.ed.length > 1 ? `<p class="by"><span>${esc(by)}</span>${b.ed.length > 1 ? `<span class="lang" role="group" aria-label="Language">${b.ed.map(x => `<button type="button" data-lang="${esc(x.lang)}" class="${x === e ? 'on' : ''}" aria-pressed="${x === e}">${esc(x.name || x.lang)}</button>`).join('')}</span>` : ''}</p>` : '')
      + (note ? `<p class="note"${e.lang && e.lang !== 'en' ? ` lang="${esc(e.lang)}"` : ''}>${esc(note)}</p>` : '') + (window.BabelProfile ? BabelProfile.mark(b) : '') + `<div class="go">${go}</div>` + (real ? `<p class="meta">${esc(metaOf(b, e, pg))}</p>` : '') + (spot ? `<div class="spot" data-spot="${esc(key)}" data-sig="${sig}">${spotHTML(b.where, kn && kn.sig === sig ? kn : null)}</div>` : '') + (e.fact ? `<p class="fact">${esc(e.fact)}</p>` : '') + (more ? `<div class="more">${more}</div>` : '');
    if (real && !pg) { const m = box.querySelector('.meta:not(.pf-mark)'); fp.book(b.id, e.lang).then(() => { if (m.isConnected) m.textContent = metaOf(b, e, fp.pages.get(key)); }).catch(() => {}); }   // the pages are known a moment later: only that line changes
    if (spot) fp.spots();
  }
  fp.pick = (row, id, still) => {
    fp.sel[row] = id; put('front', fp.sel); const box = $('fp' + row); let on = null; if (!box || !box.querySelector('.fc')) return;   // not drawn yet: the page of the books (first.js) draws it when it comes up
    box.querySelectorAll('.fb').forEach(x => { const y = x.dataset.id === id; x.classList.toggle('on', y); x.setAttribute('aria-pressed', y); if (y) on = x; }); card(row);
    if (on && !still) { const s = box.querySelector('.fs-x'), l = on.offsetLeft, r = l + on.offsetWidth, m = 30; if (l - m < s.scrollLeft) s.scrollTo({ left: l - m, behavior: 'smooth' }); else if (r + m > s.scrollLeft + s.clientWidth) s.scrollTo({ left: r + m - s.clientWidth, behavior: 'smooth' }); }
  };
  // one section for every shelf there is now
  const sections = () => { const want = fp.rowList(), box = $('fpRows'); box.querySelectorAll(':scope>.fs').forEach(s => { if (!/^(fn|dc)Row$/.test(s.id) && !want.includes(s.id.slice(2))) s.remove(); }); for (const r of want) if (!$('fp' + r)) { const s = document.createElement('section'); s.className = 'fs'; s.id = 'fp' + r; box.appendChild(s); } for (const id of ['dcRow', 'fnRow', 'fnEnd']) if ($(id)) box.appendChild($(id)); };   // found.js's own row stays last
  fp.draw = row => { if (fp.view !== 'books') { if (fp.home) fp.home(); if (fp.after) fp.after(); return; } sections(); for (const r of row && fp.rowList().includes(row) ? [row] : fp.rowList()) { const old = $('fp' + r).querySelector('.fs-x'), x = old ? old.scrollLeft : null; shelf(r); const s = $('fp' + r).querySelector('.fs-x'), on = s.querySelector('.on'); if (x != null) s.scrollLeft = x; if (on && (on.offsetLeft < s.scrollLeft || on.offsetLeft + on.offsetWidth > s.scrollLeft + s.clientWidth)) s.scrollLeft = on.offsetLeft - (s.clientWidth - on.offsetWidth) / 2; $('fp' + r).classList.toggle('hidden', !fp.items(r).length); } if (fp.after) fp.after(); };
  fp.card = card; fp.fit = fit;
  fp.do = (what, id, from) => { if (fp.act) return fp.act(what, id); fp.wait = [what, id]; if (from) { from.classList.add('busy'); from.textContent = 'One moment\u2026'; } };
  // ---------- the way in, on the first screen (first.js) ----------
  fp.setIn = (text, small) => { $('fpInT').textContent = text; $('fpInS').innerHTML = small || ''; };
  // whole pixels, so that the books of the row and the marked ones meet without a seam; at least four slips fit side by side
  const size = () => { const w = Math.min($('fpRows') && $('fpRows').clientWidth || root.clientWidth || innerWidth, 470); root.style.setProperty('--w', Math.max(26, Math.min(35, Math.floor(w * 0.0765))) + 'px'); }; addEventListener('resize', size); fp.size = size;
  // ---------- show, hide ----------
  // view: 'home' (the first screen) or 'books' (first.js)
  fp.show = view => { fp.on = true; document.body.classList.add('infront'); root.classList.remove('hidden', 'gone'); root.classList.add('front'); fp.view = ''; fp.page(view || fp.startView || 'home', { still: true, top: true }); fp.startView = null; const up = () => root.classList.add('up'); if (fp.up) up(); else requestAnimationFrame(() => requestAnimationFrame(() => { fp.up = true; if (fp.on) up(); })); };
  fp.skip = () => { fp.on = false; root.classList.remove('front', 'up', 'books'); for (const id of ['fh', 'fp', 'fw']) $(id).classList.add('hidden'); };
  if (document.fonts && document.fonts.load) document.fonts.load('600 17px Slip').then(() => { if (fp.on) document.querySelectorAll('#fpRows .slip>span').forEach(fit); }).catch(() => {});
  $('fpRows').innerHTML = '<section class="fs" id="fpA"></section><section class="fs" id="fpB"></section>';
  $('fpRows').addEventListener('click', e => {
    const b = e.target.closest('button'), sec = b && b.closest('.fs'); if (!sec || /Row$/.test(sec.id)) return; const row = sec.id.slice(2);
    if (b.classList.contains('fb')) fp.pick(row, b.dataset.id); else if (b.dataset.lang != null) { fp.lang[fp.sel[row]] = b.dataset.lang; put('lang', fp.lang); fp.draw(row); } else if (b.dataset.do) fp.do(b.dataset.do, fp.sel[row], b);
  });
  $('fp').addEventListener('scroll', () => fp.spots(), { passive: true });
  $('fpIn').onclick = () => { if (fp.ready && fp.act) fp.act('in'); else { fp.wantIn = true; fp.say(fp.msg); } };
  $('fpMap').onclick = () => fp.do('map'); $('fhGuide').onclick = () => fp.do('guide');
  const add = document.createElement('button'); add.type = 'button'; add.id = 'fpAdd'; add.textContent = '+ Add a book'; add.onclick = () => fp.do('paste', 'new'); $('fpTop').appendChild(add);
  return fp;
})();
Object.assign(window, { FP, FT, FRONT_BOOKS, FRONT_CURIOS, FRONT_SERIES, LIFE, frontUnzip, frontUnpack, frontSet, frontFlow, frontFold, frontCant, frontPlain });
