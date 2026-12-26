// =====================================================================
// Real books: the second tab of "Find a passage". Books are searched for at free collections, or come from a pasted link; their text is set as an
// own book (front-type.js, mybooks.js) and stands where its text belongs, found the same way as for any own text. Nothing is placed by hand.
// Sources (each: search(words, lang, job) -> results, load(result, job) -> { text, title, by }):
//   ws  Wikisource, asked by the browser itself (origin=*)
//   pg  copies of Project Gutenberg's books at the Internet Archive. Nothing is ever fetched from gutenberg.org: that site is for people only
//   ia  the Internet Archive's own texts, never those that are only lent or restricted
// The browser asks a source directly. Where the browser may not read the answer, the same is asked through the store (servers/share, /b/...).
// window.BabelReal.open(entry, page, what): opens a book that somebody else listed, entry = { kind: 'source', src: 'ia'|'gutenberg'|'wikisource', id, title, author, year, lang }.
// =====================================================================
const RealBooks = (function () {
  const PUBLIC = 'https://vikkitor93-coder.github.io/library-of-Babel/';
  const MAX = 10 * 1024 * 1024, MAXVOLS = 8, LANGS = [['en', 'English', 'eng English'], ['is', '\u00cdslenska', 'ice isl Icelandic'], ['de', 'Deutsch', 'ger deu German'], ['fr', 'Fran\u00e7ais', 'fre fra French'], ['es', 'Espa\u00f1ol', 'spa Spanish'], ['it', 'Italiano', 'ita Italian'], ['pt', 'Portugu\u00eas', 'por Portuguese'], ['nl', 'Nederlands', 'dut nld Dutch'], ['da', 'Dansk', 'dan Danish'], ['sv', 'Svenska', 'swe Swedish'], ['no', 'Norsk', 'nor Norwegian'], ['la', 'Latina', 'lat Latin']];
  const langOfName = code => LANGS.find(x => x[0] === code || x[2].toLowerCase().split(' ').includes(String(code).toLowerCase()));
  const langName = code => { const l = langOfName(code); return l ? l[1] : String(code || ''); }, langCode = name => { const l = langOfName(name) || LANGS.find(x => x[1] === name); return l ? l[0] : ''; };
  const times = { slow: 6000, stall: 25000 };   // (tests shorten them)
  const store = () => BUILD.store || '', off = () => !store() || !!(window.claude && typeof window.claude.use === 'function');   // inside the Claude app the page may not reach other sites
  const fail = (code, msg) => Object.assign(new Error(msg), { code });
  const tick = () => new Promise(r => setTimeout(r, 30));
  const size = n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';

  // ---------- asking ----------
  // direct: the source's own address, or null; via: the same through the store, or null. job: { signal, progress(got, total), note(text) }
  async function get(direct, via, job, who) {
    let last;
    for (const url of [direct, via && store() + via]) {
      if (!url) continue;
      const c = new AbortController(), stop = () => c.abort(); let timer = 0, slow = 0, late = false;
      if (job.signal) { if (job.signal.aborted) throw fail('cancel', 'Cancelled.'); job.signal.addEventListener('abort', stop); }
      const beat = () => { clearTimeout(timer); timer = setTimeout(() => { late = true; c.abort(); }, times.stall); };
      try {
        beat(); slow = setTimeout(() => job.note && job.note(who + ' is slow. Still waiting.'), times.slow);
        const r = await fetch(url, { signal: c.signal, credentials: 'omit', referrerPolicy: url === direct ? 'no-referrer' : 'strict-origin-when-cross-origin' });
        if (!r.ok) {
          let e = ''; try { e = (await r.json()).error; } catch (x) { }
          if (url !== direct && e === 'not_found') throw fail('down', who + ' could not be reached. Try again later.');   // a store without these addresses
          if (r.status === 404 || r.status === 410) throw fail('gone', who + ' has nothing at that address.');
          if (r.status === 413 || e === 'too_big') throw fail('big', 'That file is over 10 MB, more than can be fetched.');
          if (r.status === 415 || e === 'not_text') throw fail('type', 'That address has no text that can be made into a book.');
          if (r.status === 429) throw fail('often', e === 'day' ? 'No more real books can be fetched today. Try tomorrow.' : 'Too many for now. Try again in an hour.');
          if (r.status === 400 || r.status === 403) throw fail('refused', 'The game may not fetch that address.');
          if (r.status === 504) throw fail('slow', who + ' is too slow just now. Try again later.');
          throw fail('down', who + ' is not answering just now. Try again later.');
        }
        const total = Number(r.headers.get('Content-Length')) || 0, type = r.headers.get('X-Book-Type') || r.headers.get('Content-Type') || '';
        if (total > MAX) { c.abort(); throw fail('big', 'That file is ' + size(total) + '. At most 10 MB can be fetched.'); }
        const parts = []; let got = 0; const reader = r.body.getReader();
        for (;;) { const x = await reader.read(); if (x.done) break; beat(); clearTimeout(slow); got += x.value.length; if (got > MAX) { c.abort(); throw fail('big', 'That file is over 10 MB, more than can be fetched.'); } parts.push(x.value); if (job.progress) job.progress(got, total >= got ? total : 0); }
        const bytes = new Uint8Array(got); let at = 0; for (const p of parts) { bytes.set(p, at); at += p.length; }
        return { bytes, type };
      } catch (e) {
        if (job.signal && job.signal.aborted) throw fail('cancel', 'Cancelled.');
        if (late) last = fail('slow', who + ' is too slow just now. Try again later.');
        else if (e.code === 'big' || e.code === 'gone' || e.code === 'often' || e.code === 'type') throw e;
        else last = e.code ? e : fail('down', navigator.onLine === false ? 'No connection.' : who + ' could not be reached. Try again later.');
      } finally { clearTimeout(timer); clearTimeout(slow); if (job.signal) job.signal.removeEventListener('abort', stop); }
    }
    throw last || fail('down', who + ' could not be reached.');
  }
  const json = async (direct, via, job, who) => { const r = await get(direct, via, job, who); try { return JSON.parse(new TextDecoder().decode(r.bytes)); } catch (e) { throw fail('down', who + ' sent an answer that could not be read.'); } };

  // ---------- bytes -> text ----------
  function decode(u, type) {
    if (u[0] === 0xff && u[1] === 0xfe || u[0] === 0xfe && u[1] === 0xff) return new TextDecoder(u[0] === 0xff ? 'utf-16le' : 'utf-16be').decode(u);
    const said = /charset=([\w-]+)/i.exec(type || ''); if (said && !/^utf-?8$/i.test(said[1])) try { return new TextDecoder(said[1]).decode(u); } catch (e) { }
    try { return new TextDecoder('utf-8', { fatal: true }).decode(u).replace(/^\ufeff/, ''); } catch (e) { return new TextDecoder('windows-1252').decode(u); }
  }
  // a web page -> plain text: headings marked, paragraphs apart. The page is only read: nothing in it runs or loads
  function htmlText(html, drop) {
    const doc = new DOMParser().parseFromString(html, 'text/html'); doc.querySelectorAll('script,style,noscript,template,nav,iframe,svg,img,form,sup.reference,.ws-noexport,.noprint,.mw-editsection,#headerContainer,.ws-header,#toc,[hidden]' + (drop ? ',' + drop : '')).forEach(x => x.remove());
    let out = '';
    const gap = () => { if (out && !out.endsWith('\n\n')) out = out.replace(/[ \n]*$/, '') + '\n\n'; };
    const walk = (n, pre) => {
      if (n.nodeType === 3) { const t = pre ? n.data : n.data.replace(/\s+/g, ' '); out += !out || out.endsWith('\n') ? t.replace(/^ /, '') : t; return; }
      if (n.nodeType !== 1) return; const tag = n.localName;
      if (tag === 'br') { out = out.replace(/ +$/, '') + '\n'; return; }
      if (tag === 'hr') { gap(); out += '* * *'; gap(); return; }
      const h = /^h[1-4]$/.test(tag), block = h || /^(p|div|section|article|blockquote|ul|ol|li|table|tr|dl|dt|dd|pre|figure|figcaption|header|footer|center|body)$/.test(tag);
      if (block) gap(); if (h) out += '# ';
      for (const k of n.childNodes) walk(k, pre || tag === 'pre');
      if (tag === 'td' || tag === 'th') out += ' ';
      if (block) gap();
    };
    walk(doc.body || doc.documentElement, false);
    return out.replace(/^# *\n\n/gm, '').replace(/[ \t]+\n/g, '\n').trim();
  }
  // ---------- EPUB: a zip of web pages, unpacked here ----------
  async function inflate(d) { try { return new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); } catch (e) { return ftInflate(d); } }
  function zipList(u) {
    const v = new DataView(u.buffer, u.byteOffset, u.byteLength), bad = () => fail('type', 'This file is damaged: it cannot be unpacked.');
    let e = u.length - 22; while (e >= 0 && e > u.length - 65600 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0 || v.getUint32(e, true) !== 0x06054b50) throw bad();
    const n = v.getUint16(e + 10, true), files = new Map(); let p = v.getUint32(e + 16, true);
    for (let i = 0; i < n; i++) {
      if (p + 46 > u.length || v.getUint32(p, true) !== 0x02014b50) throw bad();
      const how = v.getUint16(p + 10, true), packed = v.getUint32(p + 20, true), full = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), skip = nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true), at = v.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl)); p += 46 + skip; if (at + 30 > u.length) throw bad();
      const from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
      files.set(name, { how, full, data: u.subarray(from, from + packed) });
    }
    return files;
  }
  async function epubText(u, job) {
    const files = zipList(u); let unpacked = 0;
    const read = async name => { const f = files.get(name); if (!f) return ''; unpacked += f.full; if (unpacked > 40 * 1024 * 1024) throw fail('big', 'This EPUB is too large when unpacked.'); if (f.how !== 0 && f.how !== 8) throw fail('type', 'This EPUB is packed in a way that cannot be read here.'); return decode(f.how ? await inflate(f.data) : f.data); };
    const xml = s => new DOMParser().parseFromString(s, 'application/xml'), all = (d, tag) => [...d.getElementsByTagNameNS('*', tag)];
    const root = all(xml(await read('META-INF/container.xml')), 'rootfile')[0], path = root && root.getAttribute('full-path'); if (!path) throw fail('type', 'This is not an EPUB book.');
    const locked = await read('META-INF/encryption.xml'); if (/\.x?html?["']/i.test(locked)) throw fail('type', 'This EPUB is locked (DRM), so its text cannot be read.');
    const opf = xml(await read(path)), dir = path.replace(/[^/]*$/, ''), first = tag => { const x = all(opf, tag)[0]; return x ? x.textContent.replace(/\s+/g, ' ').trim() : ''; };
    const items = new Map(all(opf, 'item').map(x => [x.getAttribute('id'), x]));
    const at = href => { const out = []; for (const p of (dir + decodeURIComponent(href.split('#')[0])).split('/')) if (p === '..') out.pop(); else if (p && p !== '.') out.push(p); return out.join('/'); };
    const chapters = all(opf, 'itemref').filter(r => r.getAttribute('linear') !== 'no').map(r => items.get(r.getAttribute('idref'))).filter(x => x && /html/i.test(x.getAttribute('media-type') || '') && !/\bnav\b/.test(x.getAttribute('properties') || ''));
    const out = [];
    for (let i = 0; i < chapters.length; i++) { out.push(htmlText(await read(at(chapters[i].getAttribute('href'))), '.pg-boilerplate,#pg-header,#pg-footer')); if (job.note && i % 8 === 0) { job.note('Unpacking, part ' + (i + 1) + ' of ' + chapters.length); await tick(); } }
    return { text: out.filter(Boolean).join('\n\n\n'), title: first('title'), by: first('creator') };
  }
  // what came in, whatever it is called: EPUB, a web page or plain text
  async function fromBytes(r, name, job) {
    const u = r.bytes, head = String.fromCharCode(...u.subarray(0, 8)), wide = u[0] === 0xff && u[1] === 0xfe || u[0] === 0xfe && u[1] === 0xff;
    if (head.startsWith('PK')) return epubText(u, job);
    if (head.startsWith('%PDF') || /^(\x89PNG|GIF8|\xff\xd8\xff|Rar!|\x1f\x8b|BZh|7z\xbc)/.test(head) || !wide && u.subarray(0, 4000).filter(c => c === 0).length > 3) throw fail('type', 'That address has no text that can be made into a book (it is a picture, a PDF or something else).');
    const t = decode(u, r.type);
    if (/^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]{0,2000}?-->\s*)?<(!doctype html|html|head|body)\b/i.test(t) || /\.(x?html?)$/i.test(name)) {
      const m = /<title[^>]*>([^<]{1,200})/i.exec(t); return { text: htmlText(t), title: m ? m[1].replace(/\s+/g, ' ').trim() : '' };
    }
    return { text: t };
  }

  // ---------- the sources ----------
  const words = q => String(q).normalize('NFC').split(/[^\p{L}\p{N}]+/u).filter(w => w && !/^(AND|OR|NOT|TO)$/.test(w)).slice(0, 8);
  const one = x => Array.isArray(x) ? x[0] : x, str = x => String(one(x) == null ? '' : one(x)).replace(/\s+/g, ' ').trim();
  const person = x => str(x).replace(/,? *\(?\b\d{3,4}\??-(\d{3,4})?\??\)?.*$/, '').replace(/\s*\[.*?\]/g, '').replace(/^([^,]+), ([^,]+)$/, (m, a, b) => b.replace(/\s*\(.*?\)/, '') + ' ' + a);
  const LENT = /^(inlibrary|printdisabled|lendinglibrary|delaware-lendinglibrary|browserlending)$/;
  const free = d => /creativecommons\.org|publicdomain/i.test(str(d.licenseurl)) ? (/publicdomain|\/zero\//i.test(str(d.licenseurl)) ? 'public domain' : 'free licence') : /not_in_copyright/i.test(str(d['possible-copyright-status'])) ? 'public domain' : '';
  const IA = 'https://archive.org';
  const pgNumber = id => { const m = /(\d{5})gut$/.exec(id); return m ? String(Number(m[1])) : id; };
  // the same query is written in the store (servers/share: iaQuery)
  function iaQuery(w, lang, pg) {
    const l = LANGS.find(x => x[0] === lang), q = ['(title:(' + w.join(' ') + ') OR creator:(' + w.join(' ') + '))', 'mediatype:texts', 'format:(DjVuTXT OR Text)', '-collection:(inlibrary OR printdisabled OR lendinglibrary)', '-access-restricted-item:true', pg ? 'collection:gutenberg' : '-collection:gutenberg'];
    if (l) q.push('language:(' + lang + ' OR ' + l[2].split(' ').join(' OR ') + ')');
    return '/advancedsearch.php?q=' + encodeURIComponent(q.join(' AND ')) + ['identifier', 'title', 'creator', 'date', 'language', 'licenseurl', 'possible-copyright-status', 'collection', 'imagecount'].map(f => '&fl[]=' + f).join('') + '&sort[]=downloads+desc&rows=15&output=json';
  }
  async function iaSearch(q, lang, pg, job) {
    const who = 'The Internet Archive', w = words(q); if (!w.length) return [];
    const d = await json(IA + iaQuery(w, lang, pg), '/b/' + (pg ? 'pg' : 'ia') + '/search?q=' + encodeURIComponent(w.join(' ')) + '&l=' + lang, job, who), docs = d && d.response && d.response.docs; if (!Array.isArray(docs)) throw fail('down', who + ' sent an answer that could not be read.');
    return docs.map(x => {
      const coll = [].concat(x.collection || []), mark = pg ? 'public domain' : free(x), id = str(x.identifier);
      if (!/^[\w.@-]{1,120}$/.test(id) || coll.some(c => LENT.test(c)) || /true/i.test(str(x['access-restricted-item']))) return null;
      if (!pg && (coll.includes('gutenberg') || !mark && coll.includes('opensource'))) return null;   // the first are in the other list; uploads by anybody, with no mark, are left out
      const pages = Number(x.imagecount) || 0;
      return { src: pg ? 'pg' : 'ia', id, title: str(x.title) || id, by: person(x.creator), year: pg ? '' : (/\d{4}/.exec(str(x.date)) || [''])[0], lang: langName(str(x.language)), scanned: !pg && pages > 0, mark, vols: pages ? Math.max(1, Math.round(pages * 1900 / 1100000)) : 0 };
    }).filter(Boolean).sort((a, b) => (!!b.mark - !!a.mark) || (a.scanned - b.scanned));
  }
  // the text file of an item: the plain one before the scanned one, never one that is private
  function iaFile(files, pg) {
    const ok = files.filter(f => f && typeof f.name === 'string' && f.private !== 'true' && f.private !== true && /\.txt$/i.test(f.name) && !/(^|\/)old\/|_(meta|files|reviews)\.|hocr|searchtext|README/i.test(f.name));
    const rank = f => /_djvu\.txt$/i.test(f.name) ? 3 : pg && /(^|\/)(pg)?\d+-0\.txt$/.test(f.name) ? 0 : pg && /(^|\/)(pg)?\d+\.txt$/.test(f.name) ? 1 : 2;
    return ok.sort((a, b) => rank(a) - rank(b) || (Number(b.size) || 0) - (Number(a.size) || 0))[0] || null;
  }
  async function iaLoad(res, job, pg) {
    const who = 'The Internet Archive', m = await json(IA + '/metadata/' + res.id, '/b/ia/meta/' + res.id, job, who), md = m && m.metadata;
    if (!md) throw fail('gone', who + ' has no item of that name.');
    const coll = [].concat(md.collection || []); if (coll.some(c => LENT.test(c)) || /true/i.test(str(md['access-restricted-item']))) throw fail('lent', 'This one is only lent there, so it cannot be read here.');
    const files = m.files || [], open = x => x && typeof x.name === 'string' && x.private !== 'true' && x.private !== true;
    const f = res.file ? files.find(x => open(x) && x.name === res.file) : iaFile(files, pg || coll.includes('gutenberg')) || files.find(x => open(x) && /\.epub$/i.test(x.name) && !/_(lcp|encrypted)/i.test(x.name));
    if (!f) throw fail('type', 'This one has no readable text.');
    if (Number(f.size) > MAX) throw fail('big', 'Its text is ' + size(Number(f.size)) + '. At most 10 MB can be fetched.');
    const path = res.id + '/' + f.name.split('/').map(encodeURIComponent).join('/'), r = await get(IA + '/download/' + path, '/b/ia/file/' + path, job, who), t = await fromBytes(r, f.name, job);
    return Object.assign(t, { title: res.title || str(md.title) || t.title, by: res.by || person(md.creator) || t.by, scanned: /_djvu\.txt$/i.test(f.name) });
  }
  const wsApi = (lang, p) => 'https://' + (/^[a-z]{2,3}$/.test(lang) ? lang : 'en') + '.wikisource.org/w/api.php?' + p + '&format=json&formatversion=2&origin=*';
  async function wsSearch(q, lang, job) {
    const l = lang || 'en', d = await json(wsApi(l, 'action=query&list=search&srnamespace=0&srlimit=20&srsearch=' + encodeURIComponent(words(q).join(' '))), null, job, 'Wikisource'), hits = d && d.query && d.query.search;
    if (!Array.isArray(hits)) throw fail('down', 'Wikisource sent an answer that could not be read.');
    const seen = new Set();
    return hits.map(h => String(h.title).split('/')[0]).filter(t => t && !seen.has(t) && seen.add(t)).slice(0, 8).map(t => ({ src: 'ws', id: t, code: l, lang: langName(l), title: t.replace(/ \([^)]*\)$/, ''), by: (/\(([^)]*)\)$/.exec(t) || [0, ''])[1], year: '', mark: '', scanned: false, vols: 0 }));
  }
  async function wsLoad(res, job) {
    const l = res.code || 'en', page = async t => { const d = await json(wsApi(l, 'action=parse&prop=text&redirects=1&disableeditsection=1&page=' + encodeURIComponent(t)), null, job, 'Wikisource'); if (!d || !d.parse) throw fail('gone', 'Wikisource has no page of that name.'); return { title: d.parse.title, html: String(d.parse.text) }; };
    const main = await page(res.id), doc = new DOMParser().parseFromString(main.html, 'text/html'), subs = [], seen = new Set();
    for (const a of doc.querySelectorAll('a[href^="/wiki/"]')) { let t; try { t = decodeURIComponent(a.getAttribute('href').slice(6).split('#')[0]).replace(/_/g, ' '); } catch (e) { continue; } if (t.startsWith(main.title + '/') && !seen.has(t)) { seen.add(t); subs.push(t); } }
    const by = doc.querySelector('#header_author_text, #ws-author, .header-author'), author = by ? by.textContent.replace(/^\s*by\s+/i, '').trim() : '';
    if (subs.length > 200) throw fail('big', 'This work is in ' + subs.length + ' parts, more than can be fetched. Look for one part of it.');
    const out = [];
    for (let i = 0; i < subs.length; i++) { if (job.parts) job.parts(i + 1, subs.length); const x = await page(subs[i]), t = htmlText(x.html); if (t) out.push('# ' + subs[i].slice(main.title.length + 1).replace(/\//g, ', ') + '\n\n' + t.replace(/^# .*\n\n/, '')); }
    const text = subs.length ? out.join('\n\n\n') : htmlText(main.html);
    if (text.length < 200) throw fail('type', 'This page has no readable text of its own. Look for a chapter or another edition.');
    return { text, title: res.title, by: author || res.by };
  }
  const SOURCES = [
    { id: 'ws', name: 'Wikisource', search: wsSearch, load: wsLoad },
    { id: 'pg', name: 'Project Gutenberg (copy at the Internet Archive)', short: 'The Gutenberg copies', search: (q, l, job) => iaSearch(q, l, true, job), load: (r, job) => iaLoad(r, job, true) },
    { id: 'ia', name: 'Internet Archive', search: (q, l, job) => iaSearch(q, l, false, job), load: (r, job) => iaLoad(r, job, false) }];
  const source = id => SOURCES.find(s => s.id === id);

  // ---------- a pasted link, a listed book ----------
  const PGSAY = 'Project Gutenberg\u2019s own site is for people only, so the game does not fetch from it. Download the book there yourself and put the file in with Add a book, or search its title here.';
  async function pgResult(number, job) {
    const n = String(Number(number)).padStart(5, '0'), d = await json(IA + '/advancedsearch.php?q=' + encodeURIComponent('collection:gutenberg AND identifier:*' + n + 'gut') + '&fl[]=identifier&fl[]=title&fl[]=creator&rows=1&output=json', '/b/pg/number/' + Number(number), job, 'The Internet Archive');
    const x = d && d.response && d.response.docs && d.response.docs[0]; if (!x || !/^[\w.@-]{1,120}$/.test(str(x.identifier))) throw fail('gone', 'There is no copy of that book at the Internet Archive. ' + PGSAY);
    return { src: 'pg', id: str(x.identifier), title: str(x.title), by: person(x.creator) };
  }
  async function linkResult(link, job) {
    let u; try { u = new URL(/^[a-z]+:/i.test(link.trim()) ? link.trim() : 'https://' + link.trim()); } catch (e) { throw fail('refused', 'That is not a link.'); }
    if (u.protocol === 'http:') u.protocol = 'https:';
    if (u.protocol !== 'https:' || !u.hostname.includes('.') || u.username || u.password) throw fail('refused', 'That is not a link the game can follow.');
    const h = u.hostname.toLowerCase().replace(/\.$/, ''); let m, path = u.pathname;
    try { path = decodeURIComponent(u.pathname); } catch (e) { }
    if ((h === 'archive.org' || h === 'www.archive.org') && (m = /^\/(?:details|download)\/([\w.@-]+)(?:\/(.+?))?\/?$/.exec(path))) return { src: 'ia', id: m[1], file: m[2] && /\.(txt|md|html?|epub)$/i.test(m[2]) ? m[2] : '', title: '', by: '' };
    if ((m = /^([a-z]{2,3})\.(?:m\.)?wikisource\.org$/.exec(h)) && /^\/wiki\/./.test(path)) { const id = path.slice(6).replace(/_/g, ' ').replace(/\/$/, ''); return { src: 'ws', id, code: m[1], lang: langName(m[1]), title: id.split('/')[0].replace(/ \([^)]*\)$/, ''), by: '' }; }
    if (h === 'gutenberg.org' || h.endsWith('.gutenberg.org')) {
      m = /^\/(?:ebooks|files|cache\/epub)\/(\d{1,5})(?:\D|$)/.exec(path); if (!m) throw fail('refused', PGSAY);
      return pgResult(m[1], job);
    }
    u.hash = '';
    return { src: 'link', url: u.href, id: u.href, title: '', by: '' };
  }
  async function linkLoad(res, job) {
    const u = new URL(res.url), who = u.hostname, r = await get(res.url, '/b/link?u=' + encodeURIComponent(res.url), job, who), name = u.pathname.split('/').pop(), t = await fromBytes(r, name, job);
    let base = name; try { base = decodeURIComponent(name); } catch (e) { }
    return Object.assign(t, { title: res.title || t.title || base.replace(/\.[^.]*$/, '').replace(/[_-]+/g, ' '), by: res.by || t.by || '' });
  }
  const sourceName = res => res.src === 'link' ? new URL(res.url).hostname : source(res.src).name;
  // a result -> the entry somebody can list; an entry -> a result
  const entryOf = r => r.src === 'link' ? null : { kind: 'source', src: { pg: 'gutenberg', ws: 'wikisource', ia: 'ia' }[r.src], id: r.src === 'pg' ? pgNumber(r.id) : r.id, title: r.title.slice(0, 120), author: (r.by || '').slice(0, 80), year: r.year || '', lang: r.code || langCode(r.lang) };
  async function fromEntry(e, job) {
    const id = String(e && e.id || ''), base = { title: String(e.title || '').slice(0, 120), by: String(e.author || '').slice(0, 80), year: String(e.year || ''), lang: langName(e.lang), mark: '', scanned: false, vols: 0 };
    if (e.src === 'wikisource' && id && id.length < 250) return Object.assign(base, { src: 'ws', id, code: /^[a-z]{2,3}$/.test(e.lang) ? e.lang : 'en' });
    if (e.src === 'gutenberg' && /^\d{1,5}$/.test(id)) return Object.assign(base, { src: 'pg', id: (await pgResult(id, job)).id });
    if ((e.src === 'ia' || e.src === 'gutenberg') && /^[\w.@-]{1,120}$/.test(id)) return Object.assign(base, { src: e.src === 'ia' ? 'ia' : 'pg', id });
    throw fail('refused', 'This entry does not name a book that can be fetched.');
  }

  // ---------- a text -> the volumes of a book ----------
  function unwrap(t) {   // Project Gutenberg's wrapping comes off before the text is cut into volumes (and with it every mention of the name, as its licence asks of a changed copy)
    let title = '', by = '', m = /^\*{3} ?START OF (?:THE|THIS) PROJECT GUTENBERG[^\n]*?(?:\n[^\n]*?)??\*{3}[^\n]*$/im.exec(t);
    if (!m || /copyrighted project gutenberg/i.test(t.slice(0, m.index))) return { t, title, by };
    const head = t.slice(0, m.index), say = k => { const r = new RegExp('^' + k + ': *(.+)', 'im').exec(head); return r ? r[1].trim() : ''; }; title = say('Title'); by = say('Author'); t = t.slice(m.index + m[0].length);
    m = /^\*{3} ?END OF (?:THE|THIS) PROJECT GUTENBERG|^End of (?:the )?Project Gutenberg/im.exec(t); if (m) t = t.slice(0, m.index);
    return { t: t.replace(/^\s*Produced by [^\n]*(\n[^\n]*\S[^\n]*){0,4}\n/, '\n'), title, by };
  }
  // does it keep its words in the library's letters? refuse: it would be mostly marks. changed: something had to be spelled
  function letters(t) {
    const s = t.length > 120000 ? t.slice(0, 40000) + t.slice(t.length >> 1, (t.length >> 1) + 40000) + t.slice(-40000) : t, plain = s.replace(/\r/g, '').replace(/[\t\f\u00ad\ufeff]/g, ' ').normalize('NFC');
    const folded = frontFold(plain), all = (plain.match(/[\p{L}\p{N}]/gu) || []).length, marks = x => (x.match(/\?/g) || []).length, lost = marks(folded) - marks(plain);
    return { refuse: !all || lost > all * 0.05, changed: folded !== plain };
  }
  async function volumes(raw, job) {
    const u = unwrap(raw.replace(/\r\n?/g, '\n')), l = letters(u.t);
    if (!u.t.trim()) throw fail('type', 'There is no text in it.');
    if (l.refuse) throw fail('letters', 'This book is written in letters the library does not have (another alphabet), so most of it would be question marks. It was not made into a book.');
    for (let most = 880000; most > 100000; most = Math.floor(most * 0.7)) {
      const cuts = []; let at = 0;
      while (u.t.length - at > most) { let to = u.t.lastIndexOf('\n\n', at + most); if (to < at + most / 2) to = u.t.lastIndexOf('\n', at + most); if (to < at + most / 2) to = u.t.lastIndexOf(' ', at + most); if (to <= at) to = at + most; cuts.push(u.t.slice(at, to)); at = to; if (cuts.length >= MAXVOLS) throw fail('big', 'This is longer than ' + MAXVOLS + ' volumes. Choose a part of it.'); }
      cuts.push(u.t.slice(at));
      const out = []; let again = false;
      for (let i = 0; i < cuts.length && !again; i++) {
        if (job.signal && job.signal.aborted) throw fail('cancel', 'Cancelled.');
        if (job.note) job.note('Setting it as a book' + (cuts.length > 1 ? ', volume ' + (i + 1) + ' of ' + cuts.length : '') + '\u2026'); await tick();
        if (!cuts[i].trim()) continue; const q = frontPlain(cuts[i]); if (q.more) again = true; else out.push(q);
      }
      if (!again) return { vols: out, title: u.title, by: u.by, changed: l.changed };
    }
    throw fail('type', 'This text could not be made into a book.');
  }

  // ---------- books fetched: kept like own books, the last dozen until one is put on the front page ----------
  const hash = s => { let a = 2166136261, b = 52711; for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 16777619); b = Math.imul(b ^ s.charCodeAt(i), 2246822519); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
  const KEEP = 12, keyOf = r => r.src + '|' + r.id;
  async function load(res, job) {
    const got = res.src === 'link' ? await linkLoad(res, job) : await source(res.src).load(res, job);
    const v = await volumes(got.text, job), title = String(got.title || v.title || 'Untitled').replace(/\s+/g, ' ').trim().slice(0, 110), by = String(got.by || v.by || '').trim().slice(0, 80);
    const id = 'ownrb' + hash(res.src + '|' + (res.code || '') + '|' + res.id), n = v.vols.length, ids = [];
    for (let i = 0; i < n; i++) {
      const vid = n > 1 ? id + 'v' + (i + 1) : id, name = n > 1 ? title + ' (vol ' + (i + 1) + ' of ' + n + ')' : title, q = v.vols[i];
      let set; try { set = frontSet(q.src, { title: name, by, fill: 'blank', seed: 1 }); } catch (e) { throw fail('type', 'This text cannot be made into a book: ' + e.message); }
      ids.push(vid);
      if (FP.own.some(o => o.id === vid)) continue;   // already on the front page: that one stays as it is there
      frontForget(vid);
      if (!await ownPut(vid, q.src) && job.note) job.note('This device cannot keep it after you close the page.');
      FP.temp = FP.temp.filter(x => x.id !== vid).concat({ id: vid, title: name, by, words: set.words, at: Date.now(), note: 'From ' + sourceName(res) + (got.scanned ? ', scanned' : '') + '.' });
    }
    const e = entryOf(res); if (e) { const m = LS.get('rbref', {}); ids.forEach(i => m[i] = e); LS.set('rbref', m); }   // which source each came from (found.js: "Show it to everyone")
    const held = x => ids.includes(x.id) || FP.finds.some(f => f.ref && f.ref.w && f.ref.w[0] === x.id);
    while (FP.temp.length > KEEP) { const x = FP.temp.find(t => !held(t)); if (!x) break; FP.temp = FP.temp.filter(t => t !== x); ownDrop(x.id); frontForget(x.id); }
    LS.set('rbtemp', FP.temp);
    return { key: keyOf(res), ids, title, by, changed: v.changed, scanned: !!got.scanned };
  }

  // ---------- the tab ----------
  const panel = $('fReal'), tabs = [$('fTabAny'), $('fTabReal')];
  function tab(real) { tabs.forEach((b, i) => { const on = i === (real ? 1 : 0); b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }); $('fAny').classList.toggle('hidden', real); panel.classList.toggle('hidden', !real); }
  tabs[0].onclick = () => tab(false); tabs[1].onclick = () => tab(true);
  let results = [], made = null, job = null, searching = null;
  if (off()) panel.innerHTML = '<div class="card"><p style="margin:0">Real books can be searched for on the public page: <a href="' + PUBLIC + '" target="_blank" rel="noopener">' + PUBLIC.replace('https://', '') + '</a></p></div>';
  else {
    panel.innerHTML = '<div class="card"><form id="rbForm"><label class="f">Title or author<input id="rbQ" type="search" autocomplete="off" enterkeyhint="search" maxlength="100"></label>'
      + '<div class="row"><label style="flex:1 1 130px">Language<select id="rbLang">' + LANGS.map(l => '<option value="' + l[0] + '">' + l[1] + '</option>').join('') + '<option value="">Any</option></select></label><button type="submit" class="ox" id="rbGo">Search</button></div></form>'
      + '<details id="rbPaste"><summary>Or paste a link</summary><form id="rbLinkForm" novalidate><p class="small">A .txt, .md, .html or .epub address, or a book\u2019s page at Wikisource or the Internet Archive.</p><input id="rbLink" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://" aria-label="Link"><button type="submit" class="ox wide" id="rbLinkGo">Fetch the book</button></form></details></div>'
      + '<div id="rbLoad" class="card hidden" role="status"><div class="big" id="rbName"></div><progress id="rbProg"></progress><p class="small" id="rbStep"></p><button type="button" id="rbCancel">Cancel</button></div>'
      + '<p id="rbMsg" role="status"></p><div id="rbOut"></div>';
    const mine = (navigator.language || 'en').slice(0, 2).toLowerCase(), saved = LS.get('rblang', null);
    $('rbLang').value = saved != null ? saved : LANGS.some(l => l[0] === mine) ? mine : 'en';
    $('rbLang').onchange = () => LS.set('rblang', $('rbLang').value);
    $('rbForm').onsubmit = e => { e.preventDefault(); search(); };
    $('rbLinkForm').onsubmit = e => { e.preventDefault(); paste($('rbLink').value); };
    $('rbCancel').onclick = () => { if (job) job.abort.abort(); };
    $('rbOut').onclick = e => { const b = e.target.closest('[data-do]'); if (!b) return; const card = b.closest('[data-i]'), res = results[+card.dataset.i]; if (res) act(b.dataset.do, res); };
  }
  const msg = (t, bad) => { const p = $('rbMsg'); if (!p) return; p.textContent = t || ''; p.classList.toggle('bad', !!bad); };
  const volsLine = (n, sure) => sure ? (n > 1 ? 'Fills ' + n + ' volumes' : 'Fills one volume') : n ? (n > 1 ? 'Fills about ' + n + ' volumes' : 'Fills about one volume') : 'Volumes: counted when it is fetched';
  function card(r, i) {
    const bits = [r.year, r.lang, sourceName(r), r.scanned ? 'scanned' : '', r.mark].filter(Boolean), done = made && made.key === keyOf(r), e = entryOf(r);
    return '<div class="card rb" data-i="' + i + '"><div class="big">' + esc(r.title) + '</div>' + (r.by ? '<div>' + esc(r.by) + '</div>' : '') + '<p class="small">' + esc(bits.join(' \u00b7 ')) + '</p><p class="small vols">' + volsLine(done ? made.ids.length : r.vols, done) + '</p>'
      + '<div class="rbdo"><button type="button" class="ox" data-do="read">Read</button><button type="button" data-do="walk">Walk to it</button><button type="button" data-do="keep">Put on the front page</button></div>'
      + (e ? '<div class="rbshow" data-entry="' + esc(JSON.stringify(e)).replace(/"/g, '&quot;') + '"></div>' : '') + '</div>';   // rbshow: room for "Show it to everyone" (found.js)
  }
  function draw(list) { results = list; if (!$('rbOut')) return; $('rbOut').innerHTML = list.map(card).join(''); document.dispatchEvent(new CustomEvent('rbdraw')); }
  async function search() {
    const q = $('rbQ').value.trim(), lang = $('rbLang').value; if (!words(q).length) { msg('Type a title or an author.'); return; }
    if (searching) searching.abort(); const c = searching = new AbortController(), found = {}, bad = [];
    msg('Searching\u2026'); draw([]); $('rbQ').blur();
    await Promise.all(SOURCES.map(async s => {
      try { found[s.id] = await s.search(q, lang, { signal: c.signal, note: t => { if (searching === c && !results.length) msg(t); } }); }
      catch (e) { if (e.code !== 'cancel') bad.push(e.code === 'often' ? e.message : (s.short || s.name) + (e.code === 'slow' ? ': too slow just now.' : ': not answering just now.')); }
      if (searching === c) draw(SOURCES.reduce((all, x) => all.concat(found[x.id] || []), []));
    }));
    if (searching !== c) return; searching = null;
    const none = [...new Set(bad)];
    msg((results.length ? '' : none.length === SOURCES.length ? 'Nothing could be searched. ' : 'No book was found. Try fewer words, or another language. ') + none.join(' '), !!none.length && !results.length);
  }
  async function paste(link) {
    if (!link.trim()) { msg('Paste a link first.'); return; }
    let r; try { r = await work('the link', j => linkResult(link, j)); } catch (e) { msg(e.code === 'cancel' ? 'Cancelled.' : e.message, e.code !== 'cancel'); return; }
    if (!r) return;
    const got = await fetchBook(r); if (!got) return;
    draw([Object.assign({ lang: '', year: '', mark: '' }, r, { title: got.title, by: got.by, scanned: got.scanned, vols: got.ids.length })]); $('rbLink').value = '';
    $('rbOut').firstElementChild.scrollIntoView({ block: 'nearest' });
  }
  // the box with the bar, for anything that takes a while; only one at a time
  async function work(name, fn) {
    if (job) return null; const abort = new AbortController(), me = job = { abort };
    const box = $('rbLoad'), bar = $('rbProg'), step = $('rbStep'); $('rbName').textContent = 'Fetching ' + name; bar.removeAttribute('value'); step.textContent = 'Asking\u2026'; msg(''); box.classList.remove('hidden'); box.scrollIntoView({ block: 'nearest' });
    try {
      return await fn({ signal: abort.signal, note: t => { step.textContent = t; if (/book|Unpacking/.test(t)) bar.removeAttribute('value'); },
        progress: (got, total) => { if (total) { bar.max = total; bar.value = got; step.textContent = size(got) + ' of ' + size(total); } else { bar.removeAttribute('value'); step.textContent = size(got) + ' so far'; } },
        parts: (i, n) => { bar.max = n; bar.value = i - 1; step.textContent = 'Part ' + i + ' of ' + n; } });
    } finally { if (job === me) job = null; box.classList.add('hidden'); }
  }
  async function fetchBook(res) {
    if (made && made.key === keyOf(res) && made.ids.every(id => FP.item(id))) return made;
    try {
      const got = await work(res.title || 'the book', j => load(res, j));
      if (!got) return null; made = got;
      msg((got.changed ? 'On its pages some letters are spelled with the library\u2019s own (accents, curly quotes, other alphabets). ' : '') + (got.scanned ? 'This text was scanned, so expect some errors.' : ''));
      const i = results.findIndex(x => keyOf(x) === got.key), v = i >= 0 && $('rbOut').querySelector('[data-i="' + i + '"] .vols'); if (v) v.textContent = volsLine(got.ids.length, true);
      return got;
    } catch (e) { msg(e.code === 'cancel' ? 'Cancelled.' : e.message || 'That did not work.', e.code !== 'cancel'); if (!e.code) logError('Real book: ' + (e.message || e)); return null; }
  }
  // volume k of a fetched book, in the reader, with arrows to the others
  async function read(got, k, opt) {
    await frontRead(got.ids[k], '', opt); const b = st.book;
    if (b && b.fb && b.fb.id === got.ids[k] && got.ids.length > 1) { b.set = { vols: got.ids, k, real: got }; readerHead(); }
  }
  const was = [$('rPrevVol').onclick, $('rNextVol').onclick];
  $('rNextVol').onclick = e => { const x = st.book && st.book.set; return x && x.real ? read(x.real, x.k + 1, { start: true }) : was[1](e); };
  $('rPrevVol').onclick = e => { const x = st.book && st.book.set; return x && x.real ? read(x.real, x.k - 1, { start: true }) : was[0](e); };
  async function act(what, res, page) {
    const got = await fetchBook(res); if (!got) return false;
    if (what === 'read') await read(got, 0, page > 0 ? { page } : {});
    else if (what === 'walk') {
      let places; try { places = await withWork('Finding its place\u2026', () => Promise.all(got.ids.map(id => frontCoords(id))), 90000); } catch (e) { if (!e.cancelled) msg('Its place could not be found: ' + e.message, true); return false; }
      standBefore(places[0], got.title, places.slice(1));
    } else await MyB.addReal(got.ids);
    return true;
  }
  const show = () => { openSheet('finder'); tab(true); $('finder').querySelector('.sh-body').scrollTop = 0; };
  // a book from somebody else's list: its card, then read at a page, or walk to it
  async function open(entry, page, what) {
    show(); if (off()) return false;
    let r; try { r = await work(String(entry && entry.title || 'the book'), j => fromEntry(entry, j)); } catch (e) { msg(e.message || 'That did not work.', true); return false; }
    if (!r) return false; if (searching) { searching.abort(); searching = null; } draw([r]);
    return act(what === 'walk' ? 'walk' : 'read', r, page | 0);
  }
  $('bResults').addEventListener('click', () => tab(false));
  $('ownReal').onclick = () => { goBack(); show(); };
  window.BabelReal = { open };

  /*@dev*/
  // Dev tools: every source with a made-up answer kept here, and the ways it can go wrong. Nothing leaves the page
  const SAMPLE = 'THE LAMP KEEPER\n\nCHAPTER 1\n\nThe lamp keeper counted the stairs every evening, and every evening the number was the same. \u201cGood,\u201d said she, and lit the first lamp.\n\nCHAPTER 2\n\nOn the last day of winter a letter came. It said only: the stairs go on. She read it twice, put on her coat and went to see.\n';
  let fake = '';
  const real = window.fetch.bind(window);
  function sample(u) {
    const url = String(u), body = (t, type) => new Response(t, { status: 200, headers: { 'Content-Type': type || 'text/plain; charset=utf-8', 'Content-Length': String(new TextEncoder().encode(t).length) } }), j = o => body(JSON.stringify(o), 'application/json');
    if (fake === 'down') return Promise.resolve(new Response('{}', { status: 502 }));
    const file = url.includes('/download/') || url.includes('/b/link') || url.includes('samples.test') || url.includes('action=parse');
    if (fake === 'big' && file) return Promise.resolve(new Response('{"error":"too_big"}', { status: 413 }));
    if (fake === 'nottext' && file) return Promise.resolve(body('%PDF-1.7 made up', 'application/pdf'));
    let out;
    const pg = /pg\/search|collection%3Agutenberg/.test(url) && !/-collection%3Agutenberg/.test(url);
    if (url.includes('wikisource.org') && url.includes('list=search')) out = j({ query: { search: fake === 'ws' || fake === 'slow' ? [{ title: 'The Lamp Keeper (A sample)' }] : [] } });
    else if (url.includes('wikisource.org')) out = j({ parse: { title: 'The Lamp Keeper (A sample)', text: '<div class="mw-parser-output"><p>' + SAMPLE.split('\n\n').join('</p><p>') + '</p><p>' + 'The stairs went on, and she counted them as she went. '.repeat(3) + '</p></div>' } });
    else if (url.includes('advancedsearch') || url.includes('/search?')) out = j({ response: { docs: (pg ? fake === 'pg' || fake === 'slow' : fake === 'ia' || fake === 'slow') ? [{ identifier: pg ? 'lampkeeper00007gut' : 'lampkeepersample', title: 'The Lamp Keeper', creator: 'Sample, A.', date: '1901', language: 'eng', imagecount: pg ? 0 : 40, 'possible-copyright-status': 'NOT_IN_COPYRIGHT', collection: [pg ? 'gutenberg' : 'americana'] }] : [] } });
    else if (url.includes('/metadata/') || url.includes('/ia/meta/')) out = j({ metadata: { title: 'The Lamp Keeper', collection: ['americana'] }, files: [{ name: url.includes('gut') ? '7.txt' : 'lampkeepersample_djvu.txt', size: String(SAMPLE.length) }] });
    else out = body(SAMPLE);
    return fake === 'slow' ? new Promise(res => setTimeout(() => res(out), 9000)) : Promise.resolve(out);
  }
  function samples(mode) {   // mode: what goes wrong, or the source to show; '' = the real sources again
    fake = mode; window.fetch = mode ? (u, o) => /wikisource|archive\.org|\/b\/|samples\.test/.test(String(u)) ? new Promise((res, rej) => { if (o && o.signal) o.signal.addEventListener('abort', () => rej(new Error('aborted'))); sample(u).then(res, rej); }) : real(u, o) : real;
    made = null; if (!off()) { draw([]); msg(''); }
  }
  async function tryOut(mode) {
    if (off()) { toast('This build has no store address, so the tab only shows its line.', 3500); closeAll(); show(); return; }
    samples(mode); closeAll(); show();
    if (mode === 'link' || mode === 'big' || mode === 'nottext') { $('rbPaste').open = true; $('rbLink').value = 'https://samples.test.example/lamp.txt'; paste($('rbLink').value); }
    else if (mode) { $('rbQ').value = 'lamp keeper'; await search(); }
  }
  const devBox = document.querySelector('#dev .sh-body');
  if (devBox) {
    const d = document.createElement('div'); d.className = 'card'; d.id = 'dReal';
    d.innerHTML = '<b>Real books</b><div class="row">' + [['ws', 'Wikisource sample'], ['pg', 'Gutenberg copy sample'], ['ia', 'Internet Archive sample'], ['link', 'Pasted link sample'], ['down', 'Source is down'], ['slow', 'Slow source'], ['big', 'Too big'], ['nottext', 'Not text'], ['', 'Real sources again']].map(x => '<button type="button" data-real="' + x[0] + '">' + x[1] + '</button>').join('') + '</div><p class="small">The samples are made up and stay in this page.</p>';
    devBox.appendChild(d); d.onclick = e => { const b = e.target.closest('[data-real]'); if (b) tryOut(b.dataset.real); };
  }
  Object.assign(window.BabelReal, { times, samples, show, tab, linkResult, load, volumes, htmlText, epubText, iaQuery, unwrap, letters, entryOf });
  Object.defineProperties(window.BabelReal, { made: { get: () => made }, results: { get: () => results } });
  /*@/dev*/
  return { open };
})();
