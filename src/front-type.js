// The books of the front page: from source text to the 410 pages of a real book and back (FRONT.md). No DOM; also loaded by Node (tests, tools).
//   frontSet    source text + head -> the whole book, 1,312,000 characters        frontFlow    the pages -> the text again, as blocks for the reading view
//   frontPlain  any pasted text -> source text                                     frontFold    spells out what this library has no letter for
//   frontPack / frontUnpack  the packed form in front-books.js
// Where a line begins says what it is, so a book can be read back from its pages alone: column 0 = the paragraph goes on (after an empty line: a new one without indent), 4 = a new
// paragraph, 6 = contents, 8 or more = kept line; exactly in the middle = heading (two or more empty lines above it) or centred line (fewer).
const FT = { PAGES: 410, LINES: 40, COLS: 80, PAGE: 3200, N: 1312000, MID: 60, KEPT: 72, TOC: 68, SINK: 5 };

// ---------------------------------------------------------------- letters
const FT_SPELL = (() => {
  const m = new Map(), put = (list, caps) => { for (const w of list.split(' ')) { const c = w[0], r = w.slice(1), C = c.toUpperCase(); m.set(c, r); if (caps && C !== c && C.length === 1 && !m.has(C)) m.set(C, r.charAt(0).toUpperCase() + r.slice(1)); } };
  put('äae öoe üue åaa æae œoe øo þth ðd đd ħh łl ŋng ŧt əe ɛe ɔo ƒf ĳij', 1); put('ßss ẞSS ıi ſs ĸk ŉ\'n');
  put('αa βv γg δd εe ζz ηi θth ιi κk λl μm νn ξx οo πp ρr σs τt υy φf χch ψps ωo', 1); put('ςs');
  put('аa бb вv гg дd еe ёyo жzh зz иi йy кk лl мm нn оo пp рr сs тt уu фf хkh цts чch шsh щshch ъ ыy ь эe юyu яya іi їyi єye ґg ўu ђdj ћc љlj њnj џdz јj ѕdz', 1);
  put('‘\' ’\' ‚\' ‛\' ′\' ʼ\' ʻ\' ‹\' ›\' “" ”" „" ‟" ″" «" »" —-- ―-- –-- ⸺---- ‐- ‑- ‒- −- …... •* ·. ×x ÷/ ⁄/ ∕/ ¡ ¿ †+ ‡++ ¶ §Sec. °deg £L €EUR ¥Y ¢c ©(c) ®(R) ™(TM) №No. ªa ºo ±+- ≈~ ≠!= ≤<= ≥>= ←<- →-> ↑^ √sqrt ´\' ¨" ¸, ¯- ¦| ♪*');
  return m;
})();
const ftUp = c => !!c && c !== c.toLowerCase(), ftLetter = c => !!c && c.toLowerCase() !== c.toUpperCase();
// one letter -> how the page spells it; null = there is no way. a, b: the letters before and after it. A blank that must not break comes out as \x01
function ftSpell(c, a, b) {
  if ((c >= ' ' && c <= '~') || c === '\n') return c; if (c === '\t') return ' ';
  const r = FT_SPELL.get(c);
  if (r !== undefined) {
    if (c === '\u2013' && /\d/.test(a) && /\d/.test(b)) return '-';                                          // 1914-18
    if ((c === '\u03c5' || c === '\u03a5') && a && 'αεο'.includes(a.normalize('NFD')[0].toLowerCase())) return 'u';   // Zeus, not Zeys
    return r.length > 1 && ftUp(c) && (ftUp(b) || (!ftLetter(b) && ftUp(a))) ? r.toUpperCase() : r;
  }
  if (/[\u00a0\u2000-\u200a\u202f\u205f\u3000]/.test(c)) return a === '\u00ab' || b === '\u00bb' ? '' : /[\u00a0\u2007\u202f]/.test(c) ? '\x01' : ' ';
  const k = '\u2070\u00b9\u00b2\u00b3\u2074\u2075\u2076\u2077\u2078\u2079'.indexOf(c); if (k >= 0) return (/[\u2070\u00b9\u00b2\u00b3\u2074-\u2079]/.test(a) ? '' : '^') + k;
  const d = c.normalize('NFKD').replace(/\p{M}/gu, ''); if (d === c) return /\p{Cf}|\p{Cc}/u.test(c) ? '' : null;
  let o = d.includes('\u2044') && /\d/.test(a) ? ' ' : ''; for (const x of d) { const y = ftSpell(x, a, b); if (y === null) return null; o += y; } return o;
}
// at: if given, it gets for every letter of the result its place in s
function ftFold(s, at) {
  if (/^[\n -~]*$/.test(s)) { if (at) for (let i = 0; i < s.length; i++) at.push(i); return s; }
  const a = [...s]; let o = '', i = 0;
  for (let k = 0; k < a.length; k++) { let r = ftSpell(a[k], a[k - 1], a[k + 1]); if (r === null) r = /[\p{L}\p{N}]/u.test(a[k]) ? '?' : '*'; if (at) for (let j = 0; j < r.length; j++) at.push(i); o += r; i += a[k].length; }
  return o;
}
const ftHard = s => s.replace(/\x01/g, ' '), frontFold = (s, at) => ftHard(ftFold(String(s).normalize('NFC'), at));
const frontCant = s => { const bad = new Set(), a = [...String(s).normalize('NFC')]; a.forEach((c, k) => { if (ftSpell(c, a[k - 1], a[k + 1]) === null) bad.add(c); }); return [...bad]; };   // the letters that cannot be spelled out

// ---------------------------------------------------------------- lines
// A line ends at a blank or after a dash inside a word (so--that), never before a dash; nothing is ever hyphenated. After "word-- " no line ends, so a line that ends in "word--" always goes on without a blank
function ftChunks(s) {
  const out = [];
  s.replace(/ (--+)(?=[ "'),;.]|$)/g, '\x01$1').split(' ').forEach((w, i) => { const cut = [0], re = /[^-]--+(?=["'(\[]*[A-Za-z0-9])/g; let m; while ((m = re.exec(w))) if (m.index || !/["'(\[]/.test(m[0][0])) cut.push(m.index + m[0].length);
    cut.forEach((c, j) => { const t = w.slice(c, cut[j + 1]), last = out[out.length - 1]; if (!j && i && /[^- \x01]--+$/.test(last.t)) last.t += ' ' + t; else out.push({ t, sp: !j && i > 0 }); }); });
  return out;
}
function ftWrap(s, w1, w) {
  const out = []; let cur = '', max = w1; const cutLine = () => { out.push(cur); cur = ''; max = w; };
  for (const c of ftChunks(s)) {
    if (cur && cur.length + (c.sp ? 1 : 0) + c.t.length <= max) { cur += (c.sp ? ' ' : '') + c.t; continue; }
    if (cur) cutLine(); let t = c.t; while (t.length > max) { cur = t.slice(0, max); t = t.slice(max); cutLine(); } cur = t;
  }
  if (cur || !out.length) out.push(cur); return out;
}
// the lines of a heading or title: as few as possible, all about as long
function ftEven(s, w) { const n = ftWrap(s, w, w).length; let k = w; while (k > 12 && ftWrap(s, k - 1, k - 1).length === n) k--; return ftWrap(s, k, k); }
const ftJoin = (a, b, full) => (/[^- ]--+$/.test(a) && !/ $/.test(a)) || (full && !a.includes(' ')) ? '' : ' ';   // between two lines of one paragraph
const ftMid = s => (80 - s.length) >> 1;

// ---------------------------------------------------------------- source text -> blocks
// [{ at, b: [block] }]: at = page number of an @page part, 0 = the text from page 3 on. block { k, t, np (starts a new page), big, adj }. What would look the same on a page is made the
// same here (verses that follow each other are one block, kept lines are at most 72 wide), so that frontFlow gives back exactly these blocks. A line that begins with a blank is always text
function ftParse(src) {
  const all = [{ at: 0, b: [] }], tidy = s => s.replace(/[ \t\n]+/g, ' ').trim(); let sec = all[0], par = null, kept = null, np = false, gap = true;
  const add = b => { if (np) b.np = true; np = false; sec.b.push(b); return b; };
  for (const raw of String(src).normalize('NFC').replace(/\r\n?/g, '\n').split('\n')) {
    const s = raw.replace(/\s+$/, ''), last = sec.b[sec.b.length - 1]; let m;
    if (!s) { par = null; gap = true; continue; }
    if (s[0] === '|' && (s.length === 1 || s[1] === ' ')) { par = null; if (!kept || np) kept = add({ k: 'v', l: [] }); else if (gap) kept.l.push(''); kept.l.push(s.slice(2).replace(/\t/g, '    ')); gap = false; continue; }
    kept = null;
    if ((m = /^(##?) +(.*\S)/.exec(s))) { par = null; if (m[1] === '##') np = true; add({ k: 'h', t: tidy(m[2]), big: m[1] === '##' }); }
    else if (/^\* ?\* ?\*$/.test(s)) { par = null; add({ k: 'b', t: '* * *' }); }
    else if ((m = /^\^ +(.*\S)/.exec(s))) { par = null; const adj = !gap && !!last && last.k === 'c'; ftCut(tidy(m[1]), FT.MID).forEach((t, i) => add(/^\* ?\* ?\*$/.test(t) ? { k: 'b', t: '* * *' } : { k: 'c', t, adj: adj || i > 0 })); }
    else if (s[0] === '@') {
      par = null; if ((m = /^@page +(\d+)$/.exec(s))) { const at = +m[1]; np = false; if (at < 3 || at > FT.PAGES) throw new Error('"' + s + '": text can stand on pages 3 to ' + FT.PAGES + '.'); if (all.some(x => x.at === at)) throw new Error('"' + s + '" is there twice.'); all.push(sec = { at, b: [] }); }
      else if (s === '@toc') add({ k: 'toc' }); else if (s === '@blank') np = true; else throw new Error('Not understood: "' + s.slice(0, 40) + '"');
    }
    else if (par) par.t += ' ' + tidy(s); else par = add({ k: 'p', t: tidy(s) });
    gap = false;
  }
  for (const x of all) for (const b of x.b) if (b.k === 'v') {   // kept lines: no empty lines at the ends or two in a row, none too wide, none that stands exactly in the middle
    const l = [], o = [], at = []; let n = 0;                  // o: the lines as they were written, for the reading view; at: where in o each line of the page begins
    for (const s of b.l) {
      const t = s.trimStart(), lead = Math.min(s.length - t.length, 40); if (!t) { if (l.length && l[l.length - 1]) { l.push(''); at.push(n); o.push(''); n++; } continue; }
      let from = 0; const one = ftFold(t).length <= FT.KEPT - lead; (one ? [t] : ftCut(t, FT.KEPT - lead - 2)).forEach((q, i) => { let k = lead + (i ? 2 : 0); if (k > 1 && 8 + k === ftMid(ftFold(q))) k++; from = t.indexOf(q, from); l.push(' '.repeat(k) + q); at.push(n + lead + from); from += q.length; });
      o.push(' '.repeat(lead) + t); n += lead + t.length + 1;
    }
    while (l.length && !l[l.length - 1]) { l.pop(); o.pop(); } b.t = l.join('\n'); delete b.l; if (o.join('\n') !== b.t) { b.o = o.join('\n'); b.at = at; }
  }
  for (const x of all) x.b = x.b.filter(b => b.t || b.k === 'toc'); const got = all.filter(x => x.b.length).sort((a, b) => a.at - b.at);
  if (!ftListed(got.flatMap(x => x.b)).length) for (const x of got) x.b = x.b.filter(b => b.k !== 'toc');   // no headings, no contents
  return got.filter(x => x.b.length);
}
// cuts a text into pieces whose spelled-out form is at most w wide, all about as long; the pieces keep their real letters
function ftCut(t, w) {
  const at = [], f = ftFold(t, at); if (f.length <= w) return [t];
  let o = 0; const from = ftEven(f, w).map(l => { if (f[o] === ' ') o++; const a = o; o += l.length; return at[a]; }); return from.map((a, i) => t.slice(a, from[i + 1]).trim());
}
// the headings that go into the contents (not the one that says "Contents", right before them)
const ftListed = flat => flat.filter((b, i) => b.k === 'h' && !(flat[i + 1] && flat[i + 1].k === 'toc'));

// ---------------------------------------------------------------- blocks -> pages
// pages[p] = the lines of page index p (holes = empty lines). ends = pages where a part ends: the rest of them is free. Every block gets p and end, its first and last page
function ftLay(all, at) {   // at: the pages before the title page (a volume that begins later in its book): the contents count them
  const H = FT.LINES, pages = [], ends = new Set(), flat = all.flatMap(x => x.b), listed = ftListed(flat), rows = []; let p = 2, y = 0, foot = 99, prev = null, cur = null;
  for (const b of flat) if (b.t) b.f = ftFold(b.t);
  const put = s => { (pages[p] || (pages[p] = []))[y++] = ftHard(s); if (cur.p === undefined) cur.p = p; cur.end = p; };
  const next = end => { if (end) ends.add(p); foot = pages[p] ? H - pages[p].length : 99; p++; y = 0; };                       // foot: free lines at the end of the page before this one
  const bare = (L, i) => { const a = L[i - 1]; return !a || L[i].np || a.k === 'h' || a.k === 'b' || (a.k === 'c' && !!L[i - 2] && L[i - 2].k === 'h'); };   // paragraphs that begin without indent
  const par = (b, no) => ftWrap(b.f, no ? 80 : 76, 80).map((s, i) => i || no ? s : '    ' + s), head = b => ftEven(b.f, FT.MID), stanzas = b => b.f.split('\n\n').map(s => s.split('\n').map(q => '        ' + q));
  const between = (a, b) => b.k === 'h' ? 2 : a.k === 'h' ? (a.big && b.k !== 'c' ? 2 : 1) : (a.k === 'p' && b.k === 'p') || (a.k === 'c' && b.adj) ? 0 : 1;      // empty lines between two blocks
  // the fewest lines that have to stand together from block i on: a heading keeps the beginning of its text, a break what follows, three lines are never torn apart
  const least = (L, i) => {
    const b = L[i], on = () => { const c = L[i + 1]; return c && !c.np ? between(b, c) + least(L, i + 1) : 0; }, few = (n, m) => n <= m ? n : 2;
    return b.k === 'p' ? few(par(b, bare(L, i)).length, 3) : b.k === 'v' ? few(stanzas(b)[0].length, 12) : b.k === 'toc' ? 2 : b.k === 'h' ? head(b).length + on() : b.k === 'b' ? 1 + on() : 1 + (L[i + 1] && L[i + 1].k === 'c' ? on() : 0);
  };
  // lines over the pages, never a single one at the foot or at the top; top = first line used when it starts on a new page
  const flow = (ls, top) => { for (let i = 0; i < ls.length;) { const left = ls.length - i; let k = Math.min(left, H - y); if (left - k === 1) k--; if (k < left && k < 2) k = 0; for (; k > 0; k--) put(ls[i++]); if (i < ls.length) { next(); if (!i) y = top || 0; } } };
  for (const x of all) {
    if (x.at) { if (y) next(true); if (x.at - 1 < p) throw new Error('"@page ' + x.at + '" is taken: the text before it goes on to page ' + p + '.'); if (x.at - 1 > p) foot = 99; p = x.at - 1; }
    x.b.forEach((b, i) => {
      const fresh = b.np || !i, first = !prev; cur = b; if (fresh && y) next(true);
      if (!fresh && y) { const g = between(prev, b); if (y + g + Math.min(least(x.b, i), 30) > H) next(); else y += g; }
      if (first && b.k !== 'c') { y = FT.SINK; b.big = true; }          // the first words of the book stand lower
      if (b.k === 'h') { if (!y) y = b.big ? FT.SINK : 2; head(b).forEach(s => put(' '.repeat(ftMid(s)) + s)); }
      else if (b.k === 'c' || b.k === 'b') put(' '.repeat(ftMid(b.f)) + b.f);
      else if (b.k === 'toc') listed.forEach(h => { if (y >= H) next(); put('?'); rows.push([p, y - 1, h]); });
      else if (b.k === 'p') flow(par(b, bare(x.b, i) && !(fresh && foot < 3)));             // right after a full page the indent has to say that this is not the rest of the paragraph there
      else { if (fresh && foot < 3 && prev.k === 'v') y = 2; stanzas(b).forEach((s, j) => { if (j) { if (y >= H) next(); y++; } if (s.length > H - y && s.length < 13 && y > 1) { next(); y = j ? 1 : 0; } flow(s, j ? 1 : 0); }); }
      prev = b;
    });
  }
  ends.add(p);
  for (const [q, l, h] of rows) { let t = ftHard(h.f); const n = String(h.p + 1 + (at || 0)); if (t.length > 52) t = t.slice(0, 50).replace(/\s+\S*$/, '') + '...'; let s = '      ' + t + ' '; while (s.length < 73 - n.length) s += s.length % 2 ? ' ' : '.'; pages[q][l] = s + ' ' + n; }
  return { pages, ends, listed, flat, last: y ? p : p - 1 };
}
// one line of the random letters every other book here is full of: always the same for the same seed and place, never two blanks in a row. Its last four letters
// are a sum of the other 76, so that frontFlow can tell it from text
function ftNoise(seed, line) {
  let a = Math.imul(seed ^ 0x5bd1e995, 0x9e3779b1) ^ Math.imul(line + 1, 0x85ebca6b), was = 32, s = '';
  for (let i = 0; i < 76; i++) { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; t = (t ^ (t >>> 14)) >>> 0; let c = 32 + t % 95; if (c === 32 && was === 32) c = 33 + (t >>> 8) % 94; s += String.fromCharCode(c); was = c; }
  return s + ftSum(s);
}
function ftSum(s) { let h = 0x811c9dc5; for (let i = 0; i < 76; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); h ^= h >>> 15; h >>>= 0; let o = ''; for (let i = 0; i < 4; i++) { o += String.fromCharCode(33 + h % 94); h = Math.floor(h / 94); } return o; }
const ftIsNoise = s => s.length === 80 && s[79] !== ' ' && ftSum(s) === s.slice(76);
// page 1: title in capitals, author, year, at the foot where the text comes from
function ftTitle(meta) {
  const a = [], mid = s => ' '.repeat(ftMid(s)) + ftHard(s), fold = s => ftFold(String(s === undefined || s === null ? '' : s).normalize('NFC').replace(/\s+/g, ' ').trim()); let y = 11;
  const t = fold(String(meta.title || '').toUpperCase()), by = fold(meta.by), year = fold(meta.year), credit = fold(meta.credit);
  if (t) for (const s of ftEven(t, 52).slice(0, 12)) a[y++] = mid(s); y += 2; if (by) { for (const s of ftEven(by, 60).slice(0, 4)) a[y++] = mid(s); y++; } if (year) a[y] = mid(year);
  if (credit) { const c = ftEven(credit, 62).slice(0, 5); c.forEach((s, i) => { a[37 - c.length + i] = mid(s); }); } return a;
}
// the whole book. meta: title, by, year, credit, fill, seed. toc: every heading with its page index; first, last: page indexes of the text; words: how many
function frontSet(src, meta) {
  meta = meta || {}; const at = meta.at | 0, lay = ftLay(ftParse(src), at), out = [], blank = ' '.repeat(FT.COLS), noise = meta.fill === 'noise', seed = (+meta.seed || 1) | 0;
  if (!lay.flat.length) throw new Error('There is no text in it.'); if (lay.last + at >= FT.PAGES) throw new Error('This text needs ' + (lay.last + 1 + at) + ' pages, but a book here has ' + FT.PAGES + '.');
  lay.pages[0] = ftTitle(meta);
  for (let p = 0; p < FT.PAGES; p++) { const q = p - at, a = lay.pages[q], n = a ? a.length : -1; for (let l = 0; l < FT.LINES; l++) out.push(a && a[l] ? a[l].padEnd(80) : noise && p && l > n && (!a || lay.ends.has(q)) ? ftNoise(seed, p * 40 + l) : blank); }
  const str = out.join(''); if (str.length !== FT.N) throw new Error('A line is too long: ' + out.find(s => s.length !== 80));
  return { str, toc: lay.listed.map(b => ({ t: b.t, p: b.p + at })), first: lay.flat[0].p + at, last: lay.last + at, words: lay.flat.reduce((n, b) => n + (b.t ? ftWords(b.t) : 0), 0) };
}
const ftWords = t => t.split(/[\s\u2014]+|--+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;

// ---------------------------------------------------------------- pages -> blocks
// blocks [{ k, t, p, s }]: s = where in the book its first letter stands, k 'h' heading, 'p' paragraph, 'c' centred line, 'v' kept lines (t has \n; the contents also have toc: [{ t, p }]), 'b' break. pages [{ p, b, c }]: page p begins in block b at
// letter c of its t. Pages without text are left out. With the source text the blocks have the real letters, without it those of the page
function frontFlow(str, first, last, src) {
  const blocks = [], pages = []; let cur = null, foot = 99, full = false;
  for (let p = first; p <= last; p++) {
    let gap = 0, seen = -1, was = -1;                   // gap: empty lines above this one; was: the text line before it on this page
    for (let l = 0; l < FT.LINES; l++) {
      const at = p * FT.PAGE + l * 80, raw = str.slice(at, at + 80), line = raw.trimEnd(); if (!line) { gap++; continue; } if (ftIsNoise(raw)) break;
      const t = line.trimStart(), ind = line.length - t.length, top = l === 0, fresh = top && foot > 2, mid = ind > 9 && ind === ftMid(t); let c = 0;
      const add = (k, x) => { blocks.push(cur = { k, t: k === 'toc' ? '' : t, p, s: at + ind }); if (x) Object.assign(cur, x); };
      const more = sep => { c = cur.t.length + sep.length; cur.t += sep + t; };
      if (ind === 6) { const m = /^(.+?)(?: +\.)* +(\d+)$/.exec(t) || [0, t, 0], e = { t: m[1], p: m[2] - 1 }; if (!cur || !cur.toc) { blocks.push(cur = { k: 'v', t: '', p, s: at + ind, toc: [] }); } else { c = cur.t.length + 1; cur.t += '\n'; } cur.t += e.t + ' ... ' + (e.p + 1); cur.toc.push(e); }
      else if (ind === 0 && cur && cur.k === 'p' && !gap && !fresh) more(ftJoin(cur.t, full));
      else if (ind < 8) add('p');
      else if (mid) { if (t === '* * *') add('b'); else if (gap > 1) add('h'); else if (!gap && !top && cur.k === 'h' && was >= 0) more(ftJoin(cur.t, false)); else add('c'); }
      else { const s = ' '.repeat(ind - 8) + t; if (cur && cur.k === 'v' && !cur.toc && gap < 2 && !fresh) { const sep = gap ? '\n\n' : '\n'; c = cur.t.length + sep.length; cur.t += sep + s; } else { blocks.push(cur = { k: 'v', t: s, p, s: at + ind }); } }
      if (seen < 0) { pages.push({ p, b: blocks.length - 1, c }); seen = l; } was = l; gap = 0; full = line.length === 80 && !t.includes(' ');
    }
    foot = was < 0 ? 99 : FT.LINES - 1 - was;
  }
  if (src === undefined || src === null) return { blocks, pages };
  // the real letters: block by block, and the place where each page begins moves along with them
  const real = ftParse(src).flatMap(x => x.b), heads = ftListed(real), maps = [];
  if (real.length === blocks.length) blocks.forEach((b, i) => {
    const r = real[i]; if (b.toc) { const old = b.t.split('\n'); b.toc.forEach((e, j) => { if (r.k === 'toc' && heads[j]) e.t = heads[j].t; }); const now = b.toc.map(e => e.t + ' ... ' + (e.p + 1)), at = maps[i] = []; let a = 0, z = 0; now.forEach((x, j) => { at[a] = z; a += old[j].length + 1; z += x.length + 1; }); b.t = now.join('\n'); return; }
    if (r.k !== b.k) return; const at = [], f = ftHard(ftFold(r.t, at)); if (f !== b.t) return; b.t = r.o || r.t;
    maps[i] = r.o ? at.map(a => r.at[r.t.slice(0, a).split('\n').length - 1]) : at;
  });
  for (const q of pages) if (maps[q.b]) q.c = maps[q.b][q.c]; return { blocks, pages };
}

// ---------------------------------------------------------------- any pasted text -> source text
// Finds out how the text was laid out (lines cut at a fixed width or one line per paragraph, empty lines or indents between paragraphs, headings, verse, page numbers) and keeps its real
// letters. title: a guess for the title page. more: true = it was longer than one book and ends after the last paragraph that fits
function frontPlain(raw) {
  let s = String(raw === undefined || raw === null ? '' : raw).replace(/\r\n?|[\u2028\u2029\u0085\v]/g, '\n').replace(/\f/g, '\n\n').replace(/\u00ad[ \t]*\n[ \t]*/g, '').replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff\ufe0e\ufe0f]|[\x00-\x08\x0e-\x1f\x7f]/g, '')
    .replace(/[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g, ' ').replace(/[\ufb00-\ufb06]/g, c => c.normalize('NFKC')).normalize('NFC'), title = '', by = '', m;
  // a file from Project Gutenberg: the book without its wrapping, title and author from the head
  if ((m = /^\*{3} ?START OF (?:THE|THIS) PROJECT GUTENBERG.*(?:\n.*\S.*)*?\*{3}.*$/im.exec(s))) {
    const head = s.slice(0, m.index), get = k => { const r = new RegExp('^' + k + ': *(.+(?:\\n +\\S.*)*)', 'im').exec(head); return r ? r[1].replace(/\s+/g, ' ').trim() : ''; }; title = get('Title'); by = get('Author');
    s = s.slice(m.index + m[0].length); if ((m = /^\*{3} ?END OF (?:THE|THIS) PROJECT GUTENBERG|^End of (?:the )?Project Gutenberg/im.exec(s))) s = s.slice(0, m.index);
  }
  // lines: t text, i indent, r text with its inner gaps
  let L = s.split('\n').map(x => { const r = x.trimEnd(), h = /^[ \t]*/.exec(r)[0]; let i = 0; for (const c of h) i = c === '\t' ? i + 4 - i % 4 : i + 1; const q = r.slice(h.length); return { t: q.replace(/\s+/g, ' '), i, r: q.replace(/\t/g, '    ') }; });
  const ended = t => /[.!?:;\u2026\u2014\u2013*_)\]]["'\u201d\u2019\u201c\u00bb\u00ab)\]_*]*$/.test(t) || /["\u201d\u00bb]$/.test(t), lower = t => /^["'\u201c\u2018\u201e\u00bb\u00ab(]*\p{Ll}/u.test(t);
  L = ftNumbers(L, ended, lower);
  // was it cut at a fixed width? Then many lines begin in the middle of a sentence, and most of them are about as long as W. (From a PDF the lengths vary a little, and lines whose
  // cut words were joined are longer than W)
  const first = t => (/^\S*/.exec(t)[0]).length, len = x => x.i + x.t.length, filled = L.filter(x => x.t);
  const width = l => { const n = new Map(); for (const v of l) if (v < 125) n.set(v, (n.get(v) || 0) + 1); let w = 0, best = 0; for (let v = 20; v < 125; v++) { if (!n.has(v)) continue; let c = 0; for (let q = Math.floor(v * 0.88) + 1; q <= v; q++) c += n.get(q) || 0; if (c > best) { best = c; w = v; } } return { w, share: l.length ? best / l.length : 0 }; };
  const single = L.filter((x, k) => x.t && !(L[k - 1] && L[k - 1].t) && !(L[k + 1] && L[k + 1].t)).length;
  if (filled.length > 7 && single > filled.length * 0.9) {        // an empty line after every line: take those out, keep the double ones
    const w = width(filled.map(len)), inside = filled.filter((x, k) => k && lower(x.t) && !ended(filled[k - 1].t)).length;
    if (w.share > 0.35 && inside > filled.length * 0.2) L = L.filter((x, k) => x.t || (L[k - 1] && !L[k - 1].t) || (L[k - 1] && L[k + 1] && ended(L[k - 1].t) && !lower(L[k + 1].t) && len(L[k - 1]) + 1 + first(L[k + 1].t) < w.w * 0.93));
  }
  const pairs = []; let runs = 0; for (let k = 0; k + 1 < L.length; k++) if (L[k].t && L[k + 1].t) { pairs.push([L[k], L[k + 1]]); if (!k || !L[k - 1].t) runs++; }
  const fit = width(pairs.map(q => len(q[0]))), W = fit.w, wrapped = pairs.length > 0 && W > 30 && fit.share > 0.3 && (/\p{Ll}/u.test(s) ? pairs.filter(q => lower(q[1].t)).length > pairs.length * 0.22 : fit.share > 0.6);
  const exact = wrapped && pairs.filter(q => len(q[0]) + 1 + first(q[1].t) > W - 1).length > pairs.length * 0.55, soft = (a, b) => len(a) > W + 2 ? !ended(a.t) || lower(b.t) : len(a) + 1 + first(b.t) > (exact ? W - 1 : W * 0.9);
  const flat = wrapped && pairs.length > runs * 12 && pairs.filter(q => q[1].i > q[0].i + 1).length < pairs.length * 0.04, talk = (a, b) => /["\u201d\u201c\u00bb\u00ab]$/.test(a) && /^["\u201c\u201e\u00bb\u00ab]/.test(b) && ended(a);
  const words = new Set(), hy = pairs.filter(q => /\p{L}-$/u.test(q[0].t)).length > pairs.length * 0.03; if (wrapped) for (const x of L) for (const w of x.t.toLowerCase().split(/[^\p{L}\p{N}-]+/u)) words.add(w);
  // joins two lines of a paragraph; a word that was cut in two becomes whole again (if it is found whole elsewhere, or if the text cuts words all the time)
  const glue = (a, b) => { const e = a.endsWith('-') && /(\p{L}+)-$/u.exec(a.slice(-60)), f = /^(\p{Ll}[\p{L}]*)/u.exec(b); if (e && f) { const x = (e[1] + f[1]).toLowerCase(), y = (e[1] + '-' + f[1]).toLowerCase(); return words.has(x) || (hy && !words.has(y)) ? a.slice(0, -1) + b : a + b; } return a.endsWith('\u2014') || (a.endsWith('--') && !/\s--$/.test(a.slice(-4))) ? a + b : a + ' ' + b; };
  const out = [], push = (k, t) => { if (t) out.push({ k, t }); };      // k: 'h' 'p' 'c' 'v' 'b'
  const group = g => {
    if (!g.length) return; const n = g.length, wide = Math.max(...g.map(x => x.r.length)), hard = g.filter((x, k) => k + 1 < n && !soft(x, g[k + 1])).length, low = Math.min(...g.map(x => x.i));
    if (n === 1) return one(g[0]);
    // a heading with something right under it
    if (ftHeadLike(g[0].t) && !(n > 3 && g.slice(1, 4).every(x => ftHeadLike(x.t)))) { one(g[0]); return group(g.slice(1)); }
    if (!wrapped) { if (wide <= 72 && (blanks || g.map(x => x.t.length).sort((a, b) => a - b)[n >> 1] < 50)) return kept(g, low); return g.forEach(one); }
    if (hard >= (n - 1) * 0.6 && wide <= 72 && !g.some((x, k) => k + 1 < n && x.t.length > W * 0.93)) return kept(g, low);      // verse, letters, lists
    // paragraphs: a line with an indent, a line after one that stopped early on purpose, headings; without empty lines also a new speaker
    let c = []; const flush = () => { if (c.length === 1) one(c[0]); else if (c.length) push('p', c.reduce((p, x) => p ? glue(p, x.t) : x.t, '')); c = []; }, early = (a, b) => len(a) + 1 + first(b.t) < W * 0.75 && !lower(b.t);
    g.forEach((x, k) => {
      const b = g[k - 1]; if (k && ((x.i > low + 1 && (b.i <= low + 1 || ended(b.t))) || (!soft(b, x) && ended(b.t) && !lower(x.t)) || early(b, x) || (flat && talk(b.t, x.t)) || (ftHeadLike(x.t) && g[k + 1] && early(x, g[k + 1])))) flush(); c.push(x);
    }); flush();
  };
  const kept = (g, low) => push('v', g.map(x => ' '.repeat(Math.min(x.i - low, 24)) + x.r).join('\n'));
  const one = x => { const t = x.t; if (/^(\*\s*){3,}$|^[-_=~\u2014]{3,}$|^\u2042$|^(#\s*){1,3}$|^[-\u2013\u2014*~\u2022\u00b7]$|^([\u2022\u00b7~.]\s+){2,}[\u2022\u00b7~.]$/.test(t)) return push('b', '* * *'); const h = ftHeadLike(t); if (h) return push('h', h); push(wrapped && x.i > 9 && t.length < 61 && !ended(t) ? 'c' : 'p', t); };
  const blanks = L.some((x, k) => k && !x.t && L[k - 1].t && L.slice(k).some(q => q.t)); let g = []; for (const x of L) if (x.t) g.push(x); else { group(g); g = []; } group(g);
  // a number and the name of the chapter right after it belong together; a pile of headings without text is a list
  const B = []; for (let k = 0; k < out.length; k++) {
    const b = out[k], c = out[k + 1], d = out[k + 2]; let n = 0; while (out[k + n] && out[k + n].k === 'h') n++;
    if (n > 3) { B.push({ k: 'v', t: out.slice(k, k + n - 1).map(q => q.t).join('\n') }); k += n - 2; continue; }
    if (b.k === 'h' && ftNumbered(b.t) && c && !ftNumbered(c.t) && (c.k === 'h' || ((c.k === 'p' || c.k === 'c') && c.t.length < 61 && !/[.,;:]$/.test(c.t) && d && (d.k === 'p' || d.k === 'v' || d.k === 'c')))) { B.push({ k: 'h', t: b.t.replace(/[.:]$/, '') + '. ' + c.t }); k++; continue; }
    B.push(b);
  }
  const f = B.find(b => b.k !== 'b'), heads = B.filter(b => b.k === 'h');
  if (!title && f) title = f.k === 'h' ? f.t : f.t.split('\n')[0]; title = title.replace(/^#+\s*/, '').trim(); if (title.length > 70) title = title.slice(0, 66).replace(/\s+\S*$/, '').replace(/[,;:.\s]+$/, '') + '...';
  // source text; more than one book is cut after the last paragraph that fits
  const safe = t => /^(#|\||\^|@|\*)/.test(t) ? ' ' + t : t, write = (a, toc) => (toc ? '@toc\n\n@blank\n' : '') + a.map(b => b.k === 'h' ? (toc && ftNumbered(b.t) ? '## ' : '# ') + b.t : b.k === 'v' ? b.t.split('\n').map(q => '| ' + q).join('\n') : b.k === 'c' ? '^ ' + b.t : safe(b.t)).join('\n\n') + '\n';
  const long = B.reduce((n, b) => n + b.t.length, 0) > 60000, toc = long && heads.length > 2 && heads.length < 200; let src = write(B, toc), more = false;
  if (B.length && src.length > 900000 && src.length * 3 > FT.N) for (let k = 0, lay; k < 4; k++) {
    lay = ftLay(ftParse(src)); if (lay.last < FT.PAGES) break; more = true;
    let e = lay.flat.findIndex(b => b.end >= FT.PAGES) - (toc ? 1 : 0); while (e > 1 && B[e - 1].k !== 'p' && B[e - 1].k !== 'v') e--;
    if (e > 0) B.length = Math.min(e, B.length - 1); else { B.length = 1; const t = B[0].t.slice(0, 1100000); B[0] = { k: 'p', t: t.slice(0, Math.max(t.lastIndexOf('. ') + 1, t.lastIndexOf(' '))) }; }
    src = write(B, toc);
  }
  const r = { src, title: title || 'Untitled' }; if (by) r.by = by; if (more) r.more = true; return r;
}
// a line that is the heading of a chapter: gives it back as a heading, or ''
const FT_NUM = '(?:\\d{1,3}|[ivxlcdm]{1,8}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|the (?:first|second|third|fourth|fifth|last)|eins|zwei|drei|vier|erstes|zweites|drittes|viertes|premier|1er|primero)';
const FT_CHAP = new RegExp('^(?:chapter|part|book|volume|section|canto|act|scene|letter|stave|kapitel|teil|buch|akt|brief|chapitre|partie|livre|cap[i\u00ed]tulo|parte|libro|capitolo|hoofdstuk|deel|kafli|kap\\.|ch\\.)\\s+' + FT_NUM + '(?![\\p{L}\\p{N}])[.:)]?(?:$|\\s*[-\u2013\u2014:.]?\\s+.{1,60}$)', 'iu');
const FT_WORD = /^(?:prologue|epilogue|preface|foreword|introduction|afterword|contents|the end|prolog|epilog|vorwort|einleitung|nachwort|inhalt|formáli|eftirmáli|prologo|epilogo|avant-propos)[.:]?$/iu, FT_ROMAN = /^(?=[IVXLC])(?:X?L|L?X{0,3}|XC)(?:IX|IV|V?I{0,3})[.:)]?$/;
const ftNumbered = t => FT_CHAP.test(t) || FT_ROMAN.test(t) || /^\d{1,3}[.:)]?$/.test(t);
function ftHeadLike(t) {
  const m = /^#{1,4}\s+(.*?)\s*#*$/.exec(t); if (m && m[1]) return m[1]; if (t.length > 80) return ''; if (FT_ROMAN.test(t) || FT_WORD.test(t)) return t; if (FT_CHAP.test(t) && !/[,;]$/.test(t)) return t; if (/^\d{1,3}[.)]?$/.test(t)) return t;
  const a = t.replace(/[^\p{L}]/gu, ''); return a.length > 3 && t.length < 61 && a === a.toUpperCase() && a !== a.toLowerCase() && !/[,;:!?\u2026"\u201d]$/.test(t) && !/\.\.\.$/.test(t) ? t : '';
}
// numbers alone on a line: page numbers go (with the running title next to them) and the sentence they cut is joined again; numbers of chapters stay
function ftNumbers(L, ended, lower) {
  const num = t => { const m = /^(?:page|seite|p\.|s\.)?\s*[-\u2013\u2014[(|]?\s*(\d{1,4})\s*(?:[-\u2013\u2014\])|]|(?:of|von|\/)\s*\d{1,4})?$/i.exec(t); return m ? +m[1] : 0; }, N = [];
  L.forEach((x, k) => { const v = x.t.length < 20 && num(x.t); if (v) { let a = k - 1, b = k + 1; while (a >= 0 && !L[a].t) a--; while (b < L.length && !L[b].t) b++; N.push({ k, v, a, b, cut: (a >= 0 && !ended(L[a].t)) || (b < L.length && lower(L[b].t)) }); } });
  if (N.length === 1 && N[0].v === 1 && N[0].a < 0) return L.slice(N[0].b);   // the number of the first page
  let up = 0; for (let i = 1; i < N.length; i++) if (N[i].v > N[i - 1].v && N[i].v - N[i - 1].v < 4) up++;
  if (N.length < 2 || up < (N.length - 1) * 0.7 || N.filter(x => x.cut).length < Math.max(1, N.length * 0.25)) return L;
  const drop = new Set(), join = new Set(), near = new Map(), key = t => t.replace(/[\d\W_]+/g, ' ').trim().toLowerCase();
  for (const x of N) for (const q of [x.a, x.b]) if (q >= 0 && q < L.length && L[q].t.length < 70) near.set(key(L[q].t), (near.get(key(L[q].t)) || 0) + 1);
  for (const x of N) {
    drop.add(x.k); let a = x.a, b = x.b; const head = q => q >= 0 && q < L.length && L[q].t.length < 70 && key(L[q].t) && near.get(key(L[q].t)) > 2;
    if (head(b)) { drop.add(b); b++; while (b < L.length && !L[b].t) b++; } if (head(a)) { drop.add(a); a--; while (a >= 0 && !L[a].t) a--; }
    if (a >= 0 && b < L.length && (!ended(L[a].t) || lower(L[b].t))) for (let q = a + 1; q < b; q++) drop.add(q);
  }
  return L.filter((_, k) => !drop.has(k));
}

// ---------------------------------------------------------------- packing
async function frontUnzip(b) {   // deflate-raw bytes -> text (a volume of a series is kept as a file of them, SERIES.md)
  let u; try { u = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(); } catch (e) { u = ftInflate(b); }
  return new TextDecoder().decode(u);
}
const frontUnpack = z => frontUnzip(Uint8Array.from(atob(z), c => c.charCodeAt(0)));
// RFC 1951, for browsers that cannot do it themselves
function ftInflate(d) {
  let pos = 0, bit = 0, last = 0; const out = [], bits = n => { let v = 0; for (let i = 0; i < n; i++) { v |= ((d[pos] >> bit) & 1) << i; if (++bit > 7) { bit = 0; pos++; } } return v; };
  const tree = l => { const n = new Array(16).fill(0), o = [0, 0], sym = []; l.forEach(x => n[x]++); n[0] = 0; for (let i = 1; i < 15; i++) o[i + 1] = o[i] + n[i]; l.forEach((x, i) => { if (x) sym[o[x]++] = i; }); return { n, sym }; };
  const read = t => { let code = 0, first = 0, at = 0; for (let i = 1; i < 16; i++) { code |= bits(1); const n = t.n[i]; if (code - n < first) return t.sym[at + code - first]; at += n; first = (first + n) << 1; code <<= 1; } throw new Error('damaged'); };
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DX = i => i < 4 ? 0 : (i >> 1) - 1;
  while (!last) {
    last = bits(1); const type = bits(2); if (type === 0) { if (bit) { bit = 0; pos++; } let n = d[pos] | (d[pos + 1] << 8); pos += 4; while (n--) out.push(d[pos++]); continue; } if (type === 3) throw new Error('damaged');
    let lt, dt; if (type === 1) { lt = tree(Array.from({ length: 288 }, (_, i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)); dt = tree(new Array(30).fill(5)); }
    else { const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, cl = new Array(19).fill(0); for (let i = 0; i < nc; i++) cl[[16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15][i]] = bits(3); const ct = tree(cl), l = [];
      while (l.length < nl + nd) { const s = read(ct); if (s < 16) l.push(s); else { const v = s === 16 ? l[l.length - 1] : 0; let n = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); while (n--) l.push(v); } } lt = tree(l.slice(0, nl)); dt = tree(l.slice(nl)); }
    for (;;) { const s = read(lt); if (s === 256) break; if (s < 256) { out.push(s); continue; } let n = LB[s - 257] + bits(LX[s - 257]); const q = read(dt), from = DB[q] + bits(DX(q)); while (n--) out.push(out[out.length - from]); }
  }
  return Uint8Array.from(out);
}
const frontPack = src => require('zlib').deflateRawSync(Buffer.from(src, 'utf8'), { level: 9, memLevel: 9 }).toString('base64');   // Node only
if (typeof module !== 'undefined') module.exports = { FT, ftTitle, frontUnzip, frontUnpack, frontPack, frontSet, frontFlow, frontFold, frontPlain, frontCant, ftParse, ftInflate, ftIsNoise, ftNoise, ftWrap, ftListed };
