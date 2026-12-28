// =====================================================================
// Dictionaries in the game: the row on the page of books, the list of languages, one language with its volumes, a volume in the reader. The data and the look-up: dict.js; the pages: dict-book.js.
//   BabelDict.list()               every language, by continent
//   BabelDict.lang(code)           one language: open it, find a word in it, choose a volume, walk to it
//   BabelDict.read(code, ed, k)    volume k of the common words ('c') or of all of them ('v')
//   DICT.canOpen(code), DICT.open(code, word) -> true when the dictionary lies open at that word
// =====================================================================
const BabelDict = (function () {
  'use strict';
  const L = DICT.langs(), of = c => L.find(l => l.code === c), num = n => BM.fmtInt(n), full = () => DICT.kind === 'full' && L.some(l => l.vols), away = () => !!(window.claude && typeof window.claude.use === 'function');
  const FIRST = ['en', 'es', 'fr', 'de', 'zh', 'ar', 'hi', 'ru', 'pt', 'ja', 'it', 'is'], mine = () => (navigator.languages || [navigator.language || '']).map(x => String(x).toLowerCase().split('-')[0]).map(x => x === 'no' ? 'nb' : x === 'fil' ? 'tl' : x).filter(c => of(c));
  const great = () => [...new Set([...mine().slice(0, 3), ...FIRST])].map(of).filter(Boolean).slice(0, 12);
  const title = l => l.name + (l.list ? ' Word List' : ' Dictionary');
  const how = l => l.list ? 'A word list of ' + num(l.words) + ' words, explained in English. Free sources have no more of this language yet.'
    : num(l.words) + ' words, explained in English' + (l.common ? '. The common ones fill ' + (l.common > 1 ? l.common + ' volumes' : 'one volume') + ', all of them ' + num(l.vols) + '.' : l.vols > 1 ? ', in ' + l.vols + ' volumes.' : ', in one volume.');

  // ---------- a volume in the reader ----------
  async function read(code, ed, k, opt) {
    const l = of(code); if (!l) return false; ed = ed || (l.common ? 'c' : 'v'); const V = (DICT.books(code).find(x => x.ed === ed) || { vols: [] }).vols, id = V[(k || 1) - 1]; if (!id) return false;
    await frontRead(id, 'en', opt || {}); const b = st.book; if (!b || !b.fb || b.fb.id !== id) return false; if (V.length > 1) { b.set = { vols: V, k: k ? k - 1 : 0, dict: [code, ed] }; readerHead(); } return true;
  }
  const was = [$('rPrevVol').onclick, $('rNextVol').onclick], turn = (d, i) => e => { const x = st.book && st.book.set; return x && x.dict ? read(x.dict[0], x.dict[1], x.k + 1 + d, { start: true }) : was[i](e); }; $('rNextVol').onclick = turn(1, 1); $('rPrevVol').onclick = turn(-1, 0);
  DICT.canOpen = c => full() && !away() && !!of(c);
  DICT.open = async (code, word, ed) => {
    if (!DICT.canOpen(code)) return false; let w; try { w = await withWork('Looking for the word\u2026', () => DICT.where(code, word, ed), 60000); } catch (e) { if (!e.cancelled) toast('The dictionary could not be opened: ' + e.message, 4000); return false; } if (!w) return false;
    const d = DICT.item(w.id).dict; if (!await read(code, d.ed, d.k, { page: w.page })) return false; const b = st.book; b.runs = [w.run];
    if (RV.on) { const F = flowMake(b.fb), i = F.blocks.findIndex(x => x.a === w.i); if (i >= 0) { flowSure(secOf(F, i), i); flowTo(i, 0); const x = flowBlock(i); if (x) x.classList.add('dc-hit'); } } else showPage(w.page); return true;
  };

  // ---------- the list of languages, and one of them ----------
  function sheet(id, label, html, small) {
    $('finder').insertAdjacentHTML('beforebegin', `<section id="${id}" class="sheet hidden" aria-label="${label}"><div class="sh-head"><button type="button" data-back class="hidden" aria-label="Back"><svg class="i"><use href="#i-back"/></svg>Back</button><h2>${label}</h2><button type="button" data-close aria-label="Close"><svg class="i"><use href="#i-close"/></svg></button></div><div class="sh-body">${html}</div></section>`);
    $(id).querySelector('[data-back]').onclick = () => goBack(); $(id).querySelector('[data-close]').onclick = () => (small ? goBack() : closeAll());
  }
  sheet('dcList', 'Dictionaries', '<label class="f">Find a language<input id="dcQ" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Name or country"></label><div id="dcParts" role="group" aria-label="Part of the world"></div><div id="dcItems"></div><p class="small">Words and meanings: Wiktionary, the free dictionary, by its many contributors, CC BY-SA 4.0. Every volume names its sources on page 2.</p>');
  const parts = DICT.parts.filter(p => L.some(l => l.part === p)); let part = '';
  function draw() {
    const q = DICT.key($('dcQ').value), hit = l => !q || [l.name, l.own, l.where, l.code].some(t => DICT.key(t).includes(q)); let n = 0;
    $('dcParts').innerHTML = [''].concat(parts).map(p => `<button type="button" data-p="${esc(p)}" class="${p === part ? 'on' : ''}" aria-pressed="${p === part}">${esc(p || 'All')}</button>`).join('');
    $('dcItems').innerHTML = parts.filter(p => q || !part || p === part).map(p => { const M = L.filter(l => l.part === p && hit(l)).sort((a, b) => !!a.list - !!b.list || a.name.localeCompare(b.name)); n += M.length; return M.length ? `<h3>${esc(p)}</h3><ul>` + M.map(l => `<li><button type="button" data-l="${l.code}"><b>${esc(l.name)}</b>${l.own !== l.name ? `<i lang="${l.code}" dir="auto">${esc(l.own)}</i>` : ''}<span>${num(l.words)} words${l.list ? ', a short list' : ''}</span></button></li>`).join('') + '</ul>' : ''; }).join('') || '<p class="small">No dictionary of that name. Free sources have too few words of many languages.</p>';
  }
  $('dcQ').oninput = draw; $('dcParts').onclick = e => { const b = e.target.closest('[data-p]'); if (b) { part = b.dataset.p; $('dcQ').value = ''; draw(); $('dcList').querySelector('.sh-body').scrollTop = 0; } }; $('dcItems').onclick = e => { const b = e.target.closest('[data-l]'); if (b) lang(b.dataset.l); };
  function list(p) { part = parts.includes(p) ? p : ''; $('dcQ').value = ''; draw(); openSheet('dcList'); $('dcList').querySelector('.sh-body').scrollTop = 0; }

  sheet('dcLang', 'Dictionary', '<div id="dcOne"></div>', true); let cur = null;
  function lang(code) {
    const l = cur = of(code); if (!l) return; $('dcLang').querySelector('h2').textContent = title(l); const no = away() ? '<p>The dictionaries are on the public page. This app cannot reach them.</p>' : !full() ? '<p>The volumes are not in this version of the page yet.</p>' : '';
    const vol = (ed, n) => n > 1 ? `<div class="row dc-v"><label>Volume <input type="number" min="1" max="${n}" value="1" inputmode="numeric" aria-label="Volume, 1 to ${n}"></label><span>of ${n}</span><button type="button" data-do="vol" data-ed="${ed}">Open</button></div>` : '';
    $('dcOne').innerHTML = `<p class="dc-n">${l.own !== l.name ? `<b lang="${l.code}" dir="auto">${esc(l.own)}</b> ` : ''}<span>${esc(l.where)}</span></p><p>${esc(how(l))}</p>` + (l.latin ? '<p class="small">On its pages the words stand in Latin letters, the only ones the library has. Easy read shows them in their own.</p>' : '') + (no || `<div class="row"><button type="button" class="pri" data-do="read">${l.common ? 'Open the common words' : 'Open'}</button><button type="button" data-do="walk">Walk to it</button></div>`
      + `<form class="dc-w"><label class="f">Find a word in it<input id="dcWord" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" lang="${l.code}" maxlength="60"></label><button type="submit">Find</button></form><p id="dcSay" class="small" role="status"></p>`
      + (l.common ? '<h3>The common words</h3>' + vol('c', l.common) + `<h3>All ${num(l.words)} words</h3>` + vol('v', l.vols) : l.vols > 1 ? '<h3>The volumes</h3>' + vol('v', l.vols) : ''))
      + `<p class="small">Source: Wiktionary, CC BY-SA 4.0${(l.src || []).includes(1) ? '; The Intercontinental Dictionary Series, CC BY 4.0' : ''}${(l.src || []).includes(2) ? '; World Loanword Database, CC BY 4.0' : ''}. English to ${esc(l.name)} is not in it.</p>`;
    if (navStack[navStack.length - 1] !== 'dcLang') openSheet('dcLang'); $('dcLang').querySelector('.sh-body').scrollTop = 0;
  }
  $('dcOne').onclick = e => { const b = e.target.closest('[data-do]'); if (!b || !cur) return; const l = cur, ed = b.dataset.ed; if (b.dataset.do === 'read') read(l.code); else if (b.dataset.do === 'walk') walk(l.code); else if (b.dataset.do === 'vol') { const i = b.parentNode.querySelector('input'), k = Math.max(1, Math.min(+i.max, Math.round(+i.value) || 1)); i.value = k; read(l.code, ed, k); } };
  $('dcOne').addEventListener('submit', async e => { e.preventDefault(); const w = $('dcWord').value.trim(), l = cur, say = t => { const s = $('dcSay'); if (s && cur === l) s.textContent = t; }; if (!w) return; say('Looking for it\u2026'); if (await DICT.open(l.code, w)) { say(''); return; } const a = await DICT.look(w, l.code); say(a.state === 'ok' ? 'It is in the dictionary, but it has no place in a volume.' : a.say + (a.near.length ? ' Alike: ' + a.near.slice(0, 5).join(', ') + '.' : '')); });
  const walk = code => { const l = of(code), id = DICT.books(code)[0].vols[0]; if (typeof lobKeep === 'function' && LOB.on) lobKeep(); return frontWalk(id, 'en', title(l)); };

  // ---------- the row on the page of books (the lobby's List) ----------
  let sel = '';
  function row() {
    const rows = $('fpRows'); if (!rows || !L.length) return; let s = $('dcRow'); if (!s) { s = document.createElement('section'); s.className = 'fs'; s.id = 'dcRow'; } const G = great(), n = L.length; if (!sel) sel = G[0].code; const found = $('fnRow'); if (found) rows.insertBefore(s, found); else rows.appendChild(s);
    s.innerHTML = `<h2 id="dcH">Dictionaries</h2><p>${n} languages of every continent, explained in English.</p><div class="fs-w"><div class="fs-x"><div class="fs-r" role="group" aria-labelledby="dcH">` + G.map(l => `<button type="button" class="fb${l.code === sel ? ' on' : ''}" data-id="${l.code}" aria-pressed="${l.code === sel}"><span class="pull"><span class="slip"><span>${esc(l.name)}</span></span><i class="vol"></i></span></button>`).join('') + '<button type="button" class="fb none" data-id=""><span class="pull"><span class="slip"><span>All languages</span></span><i class="vol"></i></span></button></div></div></div><div class="fc" aria-live="polite"></div>';
    s.querySelectorAll('.slip>span').forEach(FP.fit); card();
  }
  function card() {
    const l = of(sel), box = document.querySelector('#dcRow .fc'); if (!l || !box) return; const btn = (d, c, t) => `<button type="button" class="${c}" data-dc="${d}">${t}</button>`;
    box.innerHTML = `<h3>${esc(title(l))}</h3><p class="by"><span>${esc([l.own !== l.name ? l.own : '', l.where].filter(Boolean).join(', '))}</span></p><p class="note">${esc(how(l))}</p><div class="go">${btn('read', 'rd', 'Read')}${btn('walk', 'wk', 'Walk to it')}</div><div class="more">${btn('one', 'ln', 'Volumes, find a word')}${btn('all', 'ln', 'All languages')}</div>`;
  }
  $('fpRows').addEventListener('click', e => {
    const b = e.target.closest('#dcRow button'); if (!b) return; e.stopPropagation(); if (b.classList.contains('fb')) { if (!b.dataset.id) { list(); return; } sel = b.dataset.id; document.querySelectorAll('#dcRow .fb').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); card(); return; }
    const d = b.dataset.dc; if (d === 'all') list(); else if (d === 'one') lang(sel); else if (!full() || away()) lang(sel); else if (d === 'read') read(sel); else if (d === 'walk') walk(sel);
  });
  FP.after = (old => () => { if (old) old(); if (FP.view === 'books') { if (!$('dcRow')) row(); document.querySelectorAll('#dcRow .slip>span').forEach(FP.fit); } })(FP.after);
  document.head.insertAdjacentHTML('beforeend', '<style>#dcParts{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 4px}#dcParts button{flex:none;padding:0 12px;min-height:40px}#dcItems h3,#dcOne h3{margin:16px 0 4px;font:500 19px/1.25 var(--cond)}#dcItems ul{list-style:none;margin:0;padding:0}#dcItems li+li{border-top:1px solid rgba(90,80,70,.2)}'
    + '#dcItems li button{display:grid;grid-template-columns:1fr auto;gap:0 12px;width:100%;min-height:52px;padding:6px 4px;border:0;background:none;color:inherit;text-align:left;align-items:baseline;box-shadow:none}#dcItems li b{font:500 18px/1.3 var(--cond)}#dcItems li i{grid-row:2;font:400 15px/1.3 var(--serif);opacity:.75}#dcItems li span{grid-column:2;font:400 15px/1.3 var(--cond);opacity:.8}'
    + '#dcOne .dc-n b{font:500 24px/1.3 var(--serif);margin-right:8px}#dcOne .row button{flex:1}#dcOne .dc-w{display:flex;gap:10px;align-items:flex-end;margin:12px 0 0}#dcOne .dc-w label{flex:1;margin:0}#dcOne .dc-w button{min-height:46px;padding:0 18px}#dcOne .dc-v{align-items:center}#dcOne .dc-v input{width:86px}#dcOne .dc-v button{flex:1}#flowText .dc-hit{background:rgba(212,170,60,.28);border-radius:3px}</style>');
  /*@dev*/
  { const c = document.createElement('div'); c.className = 'card'; c.innerHTML = '<b>Dictionaries</b><div class="row"><button type="button" id="dDicCase">To the case</button><button type="button" id="dDicWord">Look up "went"</button><button type="button" id="dDicHindi">Hindi</button><button type="button" id="dDicSum">Check a volume</button><button type="button" id="dDicDrop">Forget what is kept</button></div><p class="small" id="dDicSay"></p>'; $('dMirGo').closest('.card').after(c);
    const say = t => { $('dDicSay').textContent = t; }; $('dDicCase').onclick = async () => { closeAll(); if (!LOB.on) await lobGo([-4.3, 0, Math.PI / 2]); else lobSpawn([-4.3, 0, Math.PI / 2]); };
    $('dDicWord').onclick = async () => { const t = performance.now(), a = await DICT.look('went'); say(a.state + ' in ' + Math.round(performance.now() - t) + ' ms: ' + (a.say || a.entries.slice(0, 3).map(e => e.word + (e.base ? ' -> ' + e.base.word : ': ' + e.mean[0])).join(' | '))); }; $('dDicHindi').onclick = () => { closeAll(); read('hi'); };
    $('dDicSum').onclick = async () => { const l = L[Math.random() * L.length | 0], X = DICT.books(l.code), x = X[Math.random() * X.length | 0], k = Math.random() * x.vols.length | 0, t = performance.now(); try { const B = await DICT.volume(x.vols[k]), v = (await DICT.index(l.code)).books[x.ed][k]; say(x.vols[k] + ': ' + (dictSumOf(B.str) === v[2] ? 'the text is the one it was made as' : 'THE TEXT IS A DIFFERENT ONE') + ', ' + Math.round(performance.now() - t) + ' ms'); } catch (e) { say(e.message); } };
    const dictSumOf = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return (h >>> 0).toString(36); }; $('dDicDrop').onclick = async () => { try { await caches.delete('babel-dict'); } catch (e) { } say('Gone from this device.'); }; }
  /*@/dev*/
  return { list, lang, read, walk, row, great, title, how };
})();
window.BabelDict = BabelDict;
