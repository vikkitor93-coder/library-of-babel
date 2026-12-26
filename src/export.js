// =====================================================================
// A book as a file to take away: txt, html, epub, mobi, pdf. No DOM; Node loads it too (test/mybooks-files.js).
//   BookFile.make(format, doc) -> Promise<Uint8Array>          BookFile.name(title, format) -> a file name
// doc = { id, title, by, lang, head: [lines that say where the book stands], chapters: [{ title, blocks }] }
// block = { k: 'h' | 'p' | 'c' | 'v' | 'b' | 'pg', t, page?: number (only 'pg'), anchors?: [page numbers that begin here], links?: [{ s, e, p }] }
//   'h' heading, 'p' paragraph, 'c' centred line, 'v' kept lines (t has \n), 'b' break, 'pg' one page of the real book as it stands: 40 lines of 80
// =====================================================================
const BookFile = (function () {
  'use strict';
  const MIME = { txt: 'text/plain', html: 'text/html', epub: 'application/epub+zip', mobi: 'application/x-mobipocket-ebook', pdf: 'application/pdf', zip: 'application/zip' };
  const utf8 = s => new TextEncoder().encode(s);
  const cat = parts => { let n = 0; for (const p of parts) n += p.length; const o = new Uint8Array(n); let i = 0; for (const p of parts) { o.set(p, i); i += p.length; } return o; };
  const clean = s => String(s == null ? '' : s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '');   // what XML may not hold
  const esc = s => clean(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const name = (title, ext) => (clean(title).replace(/[\\\/:*?"<>|\x00-\x1f\x7f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 60).trim() || 'book') + '.' + ext;
  async function pack(u, format) { // deflate with the browser's own packer; null where there is none
    if (typeof CompressionStream === 'undefined') return null;
    try { return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream(format))).arrayBuffer()); } catch (e) { return null; }
  }

  // ---------- zip ----------
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = u => { let c = 0xffffffff; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  async function zip(files) { // [{ name, data, store }] in this order
    const d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = (Math.max(0, d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(), body = [], list = []; let at = 0;
    for (const f of files) {
      const nm = utf8(f.name), crc = crc32(f.data), z = f.store ? null : await pack(f.data, 'deflate-raw'), used = z && z.length < f.data.length ? z : f.data, method = used === f.data ? 0 : 8;
      const head = new Uint8Array(30), h = new DataView(head.buffer); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, method, true); h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true); h.setUint32(18, used.length, true); h.setUint32(22, f.data.length, true); h.setUint16(26, nm.length, true);
      const cd = new Uint8Array(46), c = new DataView(cd.buffer); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, method, true); c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true); c.setUint32(20, used.length, true); c.setUint32(24, f.data.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, at, true);
      body.push(head, nm, used); list.push(cd, nm); at += 30 + nm.length + used.length;
    }
    const dir = cat(list), end = new Uint8Array(22), e = new DataView(end.buffer); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, dir.length, true); e.setUint32(16, at, true);
    return cat([...body, dir, end]);
  }

  // ---------- marked-up text, for html and epub ----------
  function inline(b, href) { // a block's text with its page numbers as links
    let o = '', at = 0; for (const l of b.links || []) { const h = href(l.p); if (h == null || l.s < at) continue; o += esc(b.t.slice(at, l.s)) + `<a href="${h}">` + esc(b.t.slice(l.s, l.e)) + '</a>'; at = l.e; } return o + esc(b.t.slice(at));
  }
  function xblock(b, href, prev) {
    const marks = (b.anchors || []).map(p => `<a id="p${p}"></a>`).join('');
    if (b.k === 'pg') return `<pre class="pg" id="p${b.page}">${esc(b.t)}</pre>`;
    if (b.k === 'h') return `<h2>${marks}${inline(b, href)}</h2>`;
    if (b.k === 'b') return `<p class="b">${marks}* * *</p>`;
    const cls = b.k === 'c' ? 'c' : b.k === 'v' ? 'v' : prev && prev.k === 'p' ? 'i' : 'f';
    return `<p class="${cls}">${marks}${inline(b, href)}</p>`;
  }
  const xbody = (blocks, href) => blocks.map((b, i) => xblock(b, href, blocks[i - 1])).join('\n');
  const CSS = 'body{font-family:serif;line-height:1.5}h1,h2{text-align:center;line-height:1.3;font-weight:bold}h2{margin:2em 0 1em}\np{margin:0 0 .0em;text-align:left}p.f{margin-top:.8em}p.i{text-indent:1.3em}p.c,p.b{text-align:center;margin:.8em 0}p.v{white-space:pre-wrap;margin:.8em 0}\npre.pg{font-family:monospace;font-size:.62em;line-height:1.35;white-space:pre-wrap;word-break:break-all;margin:0 0 2.5em}\n.by,.head{text-align:center}.head{font-size:.85em;color:#555}\n';
  const titleBlock = d => `<h1>${esc(d.title)}</h1>` + (d.by ? `\n<p class="by">${esc(d.by)}</p>` : '') + (d.head || []).map(l => `\n<p class="head">${esc(l)}</p>`).join('');
  const anchorsOf = d => { const m = new Map(); d.chapters.forEach((ch, i) => ch.blocks.forEach(b => (b.k === 'pg' ? [b.page] : b.anchors || []).forEach(p => { if (!m.has(p)) m.set(p, i); }))); return m; };

  const onceEach = chapters => { const seen = new Set(); return chapters.map(c => Object.assign({}, c, { blocks: c.blocks.map(b => b.anchors ? Object.assign({}, b, { anchors: b.anchors.filter(p => !seen.has(p) && seen.add(p)) }) : b) })); };   // two marks of one page would be a broken file
  function html(d0) {
    const d = Object.assign({}, d0, { chapters: onceEach(d0.chapters) }), where = anchorsOf(d), href = p => where.has(p) ? '#p' + p : null, toc = d.chapters.map((c, i) => c.title ? `<li><a href="#c${i + 1}">${esc(c.title)}</a></li>` : '').join('');
    return utf8(`<!DOCTYPE html>\n<html lang="${esc(d.lang || 'en')}">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${esc(d.title)}</title>\n<style>\nbody{max-width:38em;margin:0 auto;padding:1em}\n${CSS}</style>\n</head>\n<body>\n${titleBlock(d)}\n${d.chapters.length > 1 ? `<h2>Contents</h2>\n<ul>${toc}</ul>\n` : ''}${d.chapters.map((c, i) => `<section id="c${i + 1}">\n${xbody(c.blocks, href)}\n</section>`).join('\n')}\n</body>\n</html>\n`);
  }

  // ---------- epub ----------
  const BIG = 90000;   // letters in one file of an e-book: readers are slow with very large ones
  function parts(chapters) { const out = []; for (const c of chapters) { let cur = [], n = 0, first = true; const shut = () => { out.push({ title: first ? c.title : null, blocks: cur }); first = false; cur = []; n = 0; }; for (const b of c.blocks) { if (n && n + b.t.length > BIG) shut(); cur.push(b); n += b.t.length; } if (cur.length || first) shut(); } return out; }
  async function epub(d) {
    const chapters = parts(onceEach(d.chapters)), dd = Object.assign({}, d, { chapters }), where = anchorsOf(dd), file = i => `c${String(i + 1).padStart(3, '0')}.xhtml`, lang = esc(d.lang || 'en'), uid = 'urn:babel:' + esc(String(d.id || 'book').replace(/[^A-Za-z0-9._:-]+/g, '-'));
    const page = (title, body) => `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}">\n<head>\n<meta charset="utf-8"/>\n<title>${esc(title)}</title>\n<link rel="stylesheet" type="text/css" href="style.css"/>\n</head>\n<body>\n${body}\n</body>\n</html>\n`;
    let toc = chapters.map((c, i) => ({ t: c.title, f: file(i) })).filter(x => x.t); if (!toc.length) toc = [{ t: d.title || 'Book', f: file(0) }];
    const ids = ['title', ...chapters.map((c, i) => 'c' + (i + 1))], hrefs = ['title.xhtml', ...chapters.map((c, i) => file(i))];
    const opf = `<?xml version="1.0" encoding="UTF-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="${lang}">\n<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">\n<dc:identifier id="uid">${uid}</dc:identifier>\n<dc:title>${esc(d.title || 'Book')}</dc:title>\n<dc:language>${lang}</dc:language>\n${d.by ? `<dc:creator>${esc(d.by)}</dc:creator>\n` : ''}<meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</meta>\n</metadata>\n<manifest>\n<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>\n<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>\n<item id="css" href="style.css" media-type="text/css"/>\n${ids.map((id, i) => `<item id="${id}" href="${hrefs[i]}" media-type="application/xhtml+xml"/>`).join('\n')}\n</manifest>\n<spine toc="ncx">\n${ids.map(id => `<itemref idref="${id}"/>`).join('\n')}\n</spine>\n</package>\n`;
    const nav = page('Contents', `<nav epub:type="toc" id="toc">\n<h2>Contents</h2>\n<ol>\n${toc.map(x => `<li><a href="${x.f}">${esc(x.t)}</a></li>`).join('\n')}\n</ol>\n</nav>`);
    const ncx = `<?xml version="1.0" encoding="UTF-8"?>\n<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1" xml:lang="${lang}">\n<head><meta name="dtb:uid" content="${uid}"/><meta name="dtb:depth" content="1"/><meta name="dtb:totalPageCount" content="0"/><meta name="dtb:maxPageNumber" content="0"/></head>\n<docTitle><text>${esc(d.title || 'Book')}</text></docTitle>\n<navMap>\n${toc.map((x, i) => `<navPoint id="n${i + 1}" playOrder="${i + 1}"><navLabel><text>${esc(x.t)}</text></navLabel><content src="${x.f}"/></navPoint>`).join('\n')}\n</navMap>\n</ncx>\n`;
    const files = [{ name: 'mimetype', data: utf8('application/epub+zip'), store: true },
      { name: 'META-INF/container.xml', data: utf8('<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">\n<rootfiles><rootfile full-path="EPUB/content.opf" media-type="application/oebps-package+xml"/></rootfiles>\n</container>\n') },
      { name: 'EPUB/content.opf', data: utf8(opf) }, { name: 'EPUB/nav.xhtml', data: utf8(nav) }, { name: 'EPUB/toc.ncx', data: utf8(ncx) }, { name: 'EPUB/style.css', data: utf8(CSS) }, { name: 'EPUB/title.xhtml', data: utf8(page(d.title || 'Book', titleBlock(d))) },
      ...chapters.map((c, i) => ({ name: 'EPUB/' + file(i), data: utf8(page(c.title || d.title || 'Book', xbody(c.blocks, p => where.has(p) ? (where.get(p) === i ? '' : file(where.get(p))) + '#p' + p : null) || '<p></p>')) }))];
    return zip(files);
  }

  // ---------- plain text ----------
  function txt(d) {
    const out = [d.title, ...(d.by ? [d.by] : []), ...(d.head || []), '']; let pg = false;
    for (const c of d.chapters) for (const b of c.blocks) {
      if (b.k === 'pg') { if (pg) out.push('\f'); else out.push(''); out.push(b.t); pg = true; }
      else if (b.k === 'h') out.push('', '', b.t, '');
      else if (b.k === 'b') out.push('* * *', '');
      else if (b.k === 'c') out.push(' '.repeat(Math.max(0, (72 - b.t.length) >> 1)) + b.t, '');
      else out.push(b.t, '');
    }
    return utf8('\ufeff' + out.map(x => x === '\f' ? x : clean(x)).join('\n').replace(/\f\n/g, '\f').replace(/\n*$/, '\n'));   // the mark in front: old readers then know it is UTF-8. \f: a new page
  }

  // ---------- Windows-1252: the letters of Western Europe, German and Icelandic among them (mobi and pdf) ----------
  const HIGH = '\u20ac\x81\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\x8d\u017d\x8f\x90\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\x9d\u017e\u0178';
  const byteOf = n => { if (n === 10 || n >= 32 && n < 127 || n >= 160 && n < 256) return n; if (n < 256) return -1; const i = HIGH.indexOf(String.fromCharCode(n)); return i >= 0 ? 128 + i : -1; };
  // a letter there is no byte for: spelled out as the library's pages spell it (front-type.js), else a question mark
  const spell = c => { const s = typeof frontFold === 'function' ? frontFold(c) : c.normalize('NFKD').replace(/\p{M}/gu, ''); return /^[ -~]*$/.test(s) ? s : '?'; };
  function cp1252(s) { const o = []; for (const c of clean(s)) { const n = c.codePointAt(0), b = n > 0xffff ? -1 : byteOf(n); if (b >= 0) o.push(b); else for (const x of spell(c)) o.push(x.charCodeAt(0)); } return o; }

  // ---------- mobi (Mobipocket 6, what old Kindles read) ----------
  async function mobi(d) {
    // the text is one piece of HTML in Windows-1252: one byte a letter, so a place in the string is a place in the file
    const out = []; let len = 0; const put = s => { out.push(s); len += s.length; }, links = [], marks = new Map();
    const t = s => clean(s).replace(/[&<>"]|[^\n\x20-\x7e\xa0-\xff]/gu, c => { const n = c.codePointAt(0), b = n > 0xffff ? -1 : byteOf(n); return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : b >= 0 ? String.fromCharCode(b) : '&#' + n + ';'; });
    const link = key => { put('<a filepos='); links.push({ i: out.length, key }); put('0000000000'); put('>'); };
    const rich = b => { let at = 0; for (const l of b.links || []) { if (l.s < at || !anchors.has(l.p)) continue; put(lines(b.t.slice(at, l.s))); link('p' + l.p); put(lines(b.t.slice(l.s, l.e))); put('</a>'); at = l.e; } put(lines(b.t.slice(at))); };
    const spaces = s => s.replace(/^ +| {2,}/gm, m => '&#160;'.repeat(m.length)), lines = s => spaces(t(s)).replace(/\n/g, '<br/>');
    const anchors = anchorsOf(d);
    put('<html><head><guide><reference type="toc" title="Contents" filepos='); links.push({ i: out.length, key: 'toc' }); put('0000000000'); put(' /></guide></head><body>');
    put(`<h1 align="center">${t(d.title)}</h1>`); if (d.by) put(`<p align="center">${t(d.by)}</p>`); for (const l of d.head || []) put(`<p align="center">${t(l)}</p>`); put('<mbp:pagebreak/>');
    marks.set('toc', len); put('<h2 align="center">Contents</h2>');
    d.chapters.forEach((c, i) => { if (!c.title) return; put('<p width="0">'); link('c' + i); put(t(c.title)); put('</a></p>'); });
    d.chapters.forEach((c, i) => {
      put('<mbp:pagebreak/>'); marks.set('c' + i, len);
      c.blocks.forEach((b, j) => {
        for (const p of b.k === 'pg' ? [b.page] : b.anchors || []) if (!marks.has('p' + p)) marks.set('p' + p, len);
        if (b.k === 'pg') { if (j) put('<mbp:pagebreak/>'); put('<p width="0"><font face="monospace" size="1">'); put(lines(b.t)); put('</font></p>'); }
        else if (b.k === 'h') { put('<h2 align="center">'); rich(b); put('</h2>'); }
        else if (b.k === 'b') put('<p align="center" width="0">* * *</p>');
        else if (b.k === 'c') { put('<p align="center" width="0" height="1em">'); rich(b); put('</p>'); }
        else if (b.k === 'v') { put('<p width="0" height="1em">'); rich(b); put('</p>'); }
        else { put(`<p width="${c.blocks[j - 1] && c.blocks[j - 1].k === 'p' ? '1.5em' : '0'}">`); rich(b); put('</p>'); }
      });
    });
    put('</body></html>');
    for (const l of links) out[l.i] = String(marks.get(l.key) || 0).padStart(10, '0');
    const str = out.join(''), text = new Uint8Array(str.length); for (let i = 0; i < str.length; i++) text[i] = str.charCodeAt(i);

    const count = Math.ceil(text.length / 4096), title = new Uint8Array(cp1252(d.title || 'Book'));
    const rec = n => { const u = new Uint8Array(n); return { u, v: new DataView(u.buffer) }; }, tag = (r, at, s) => { for (let i = 0; i < s.length; i++) r.u[at + i] = s.charCodeAt(i); };
    // the facts about the book
    const facts = []; const fact = (type, bytes) => { if (!bytes.length) return; const r = rec(8 + bytes.length); r.v.setUint32(0, type); r.v.setUint32(4, 8 + bytes.length); r.u.set(bytes, 8); facts.push(r.u); };
    if (d.by) fact(100, cp1252(d.by)); fact(503, [...title]); fact(524, cp1252(d.lang || 'en')); fact(106, cp1252(new Date().toISOString().slice(0, 10)));
    const exLen = 12 + facts.reduce((n, f) => n + f.length, 0), ex = rec(exLen + (4 - exLen % 4) % 4); tag(ex, 0, 'EXTH'); ex.v.setUint32(4, exLen); ex.v.setUint32(8, facts.length); let at = 12; for (const f of facts) { ex.u.set(f, at); at += f.length; }
    const nameAt = 248 + ex.u.length, head = rec(nameAt + title.length + 2 + (4 - (title.length + 2) % 4) % 4), h = head.v, none = 0xffffffff;
    h.setUint16(0, 1); h.setUint32(4, text.length); h.setUint16(8, count); h.setUint16(10, 4096);   // not packed
    tag(head, 16, 'MOBI'); h.setUint32(20, 232); h.setUint32(24, 2); h.setUint32(28, 1252); h.setUint32(32, crc32(utf8(String(d.id || d.title || '')))); h.setUint32(36, 6);
    for (let o = 40; o < 80; o += 4) h.setUint32(o, none);
    h.setUint32(80, count + 1); h.setUint32(84, nameAt); h.setUint32(88, title.length);
    h.setUint32(92, { de: 7, is: 15, fr: 12, es: 10, da: 6, sv: 29, nl: 19, it: 16 }[d.lang] || 9); h.setUint32(104, 6); h.setUint32(108, none);
    h.setUint32(128, 0x50); h.setUint32(164, none); h.setUint32(168, none); h.setUint32(172, none);
    h.setUint16(192, 1); h.setUint16(194, count); h.setUint32(196, 1); h.setUint32(200, count + 2); h.setUint32(204, 1); h.setUint32(208, count + 1); h.setUint32(212, 1);
    h.setUint32(224, none); h.setUint32(232, none); h.setUint32(236, none); h.setUint32(244, none);
    head.u.set(ex.u, 248); head.u.set(title, nameAt);
    // the two small records every Mobipocket file ends with
    const flis = rec(36); tag(flis, 0, 'FLIS'); flis.v.setUint32(4, 8); flis.v.setUint16(8, 65); flis.v.setUint32(16, none); flis.v.setUint16(20, 1); flis.v.setUint16(22, 3); flis.v.setUint32(24, 3); flis.v.setUint32(28, 1); flis.v.setUint32(32, none);
    const fcis = rec(44); tag(fcis, 0, 'FCIS'); fcis.v.setUint32(4, 20); fcis.v.setUint32(8, 16); fcis.v.setUint32(12, 1); fcis.v.setUint32(20, text.length); fcis.v.setUint32(28, 32); fcis.v.setUint32(32, 8); fcis.v.setUint16(36, 1); fcis.v.setUint16(38, 1);
    const records = [head.u]; for (let i = 0; i < count; i++) records.push(text.subarray(i * 4096, (i + 1) * 4096)); records.push(flis.u, fcis.u, new Uint8Array([0xe9, 0x8e, 0x0d, 0x0a]));
    const n = records.length, pdb = rec(78 + 8 * n + 2), p = pdb.v, secs = Math.floor(Date.now() / 1000);
    tag(pdb, 0, (String(d.title || 'Book').normalize('NFKD').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'Book').slice(0, 31));
    p.setUint32(36, secs); p.setUint32(40, secs); tag(pdb, 60, 'BOOKMOBI'); p.setUint32(68, 2 * n - 1); p.setUint16(76, n);
    let off = pdb.u.length; records.forEach((r, i) => { p.setUint32(78 + 8 * i, off); p.setUint32(82 + 8 * i, 2 * i); off += r.length; });
    return cat([pdb.u, ...records]);
  }

  // ---------- pdf ----------
  // widths of Times and Times Bold for the letters 32..255 of Windows-1252, in thousandths of the size, two digits of base 36 each (from Adobe's font metrics)
  const WIDTHS = {
    F1: '6y99bcdwdwn5lm509999dwfo6y996y7qdwdwdwdwdwdwdwdwdwdw7q7qfofofoccplk2ijijk2gzfgk2k299atk2gzopk2k2fgk2ijfggzk2k2q8k2k2gz997q99d1dw99ccdwccdwcc99dwdw7q7qdw7qlmdwdwdwdw99at7qdwdwk2dwdwccdc5kdcf100dw0099dwccrsdwdw99rsfg99op00gz00009999cccc9qdwrs99r8at99k200cck26y99dwdwdwdw5kdw99l47odwfo99l499b4fo8c8c99dwcl6y998c8mdwkukukucck2k2k2k2k2k2opijgzgzgzgz99999999k2k2k2k2k2k2k2fok2k2k2k2k2k2fgdwccccccccccccijcccccccccc7q7q7q7qdwdwdwdwdwdwdwfodwdwdwdwdwdwdwdw',
    F2: '6y99ffdwdwrsn57q9999dwfu6y996y7qdwdwdwdwdwdwdwdwdwdw9999fufufudwpuk2ijk2k2ijgzlmlmatdwlmijq8k2lmgzlmk2fgijk2k2rsk2k2ij997q99g5dw99dwfgccfgcc99dwfg7q99fg7qn5fgdwfgfgccat99fgdwk2dwdwccay64ayeg00dw0099dwdwrsdwdw99rsfg99rs00ij00009999dwdw9qdwrs99rsat99k200cck26y99dwdwdwdw64dw99kr8cdwfu99kr99b4fu8c8c99fgf06y998c96dwkukukudwk2k2k2k2k2k2rsk2ijijijijatatatatk2k2lmlmlmlmlmfulmk2k2k2k2k2gzfgdwdwdwdwdwdwk2cccccccccc7q7q7q7qdwfgdwdwdwdwdwfudwfgfgfgfgdwfgdw' };
  const widths = {}; const widthOf = (font, b) => { if (font === 'F3') return 600; let w = widths[font]; if (!w) { w = widths[font] = []; for (let i = 0; i < 224; i++) w.push(parseInt(WIDTHS[font].substr(2 * i, 2), 36)); } return b === 160 ? 250 : w[b - 32] || 500; };
  const measure = (bytes, font, size) => { let n = 0; for (const b of bytes) n += widthOf(font, b); return n * size / 1000; };
  // bytes -> lines no wider than max (the first one: first). A line ends at a blank or after a long dash; a word wider than the line is cut
  function wrap(bytes, font, size, first, max) {
    const words = []; let w = [], sp = 0; for (const b of bytes) { if (b === 32) { if (w.length) { words.push({ w, sp }); w = []; sp = 0; } sp++; } else { w.push(b); if ((b === 151 || b === 150) && w.length > 1) { words.push({ w, sp }); w = []; sp = 0; } } } if (w.length) words.push({ w, sp });
    const lines = []; let cur = [], cw = 0, room = first; const space = widthOf(font, 32) * size / 1000;
    for (const x of words) {
      let word = x.w, ww = measure(word, font, size); const lead = cur.length || !lines.length ? x.sp : 0;
      if (cur.length && cw + lead * space + ww > room) { lines.push(cur); cur = []; cw = 0; room = max; }
      const gap = cur.length || !lines.length ? x.sp : 0; for (let i = 0; i < gap; i++) cur.push(32); cw += gap * space;
      while (cw + ww > room && word.length > 1) { let k = 0, q = cw; while (k < word.length - 1 && q + widthOf(font, word[k]) * size / 1000 <= room) q += widthOf(font, word[k++]) * size / 1000; k = Math.max(1, k); lines.push(cur.concat(word.slice(0, k))); cur = []; cw = 0; room = max; word = word.slice(k); ww = measure(word, font, size); }
      cur.push(...word); cw += ww;
    }
    if (cur.length || !lines.length) lines.push(cur); return lines;
  }
  const pstr = bytes => { let s = '('; for (const b of bytes) s += b === 40 || b === 41 || b === 92 ? '\\' + String.fromCharCode(b) : b < 32 || b > 126 ? '\\' + b.toString(8).padStart(3, '0') : String.fromCharCode(b); return s + ')'; };
  const utf16 = s => { let h = 'FEFF'; const c = clean(s); for (let i = 0; i < c.length; i++) h += c.charCodeAt(i).toString(16).padStart(4, '0'); return '<' + h.toUpperCase() + '>'; };
  function pdfLayout(d) { // -> pages [[drawing commands]], and where each chapter and each page of the real book begins
    const W = 420, H = 595, ML = 42, TOP = H - 56, BOTTOM = 52, TW = W - 2 * ML, pages = [], starts = []; let cur = null, y = 0;
    const newPage = () => { cur = []; pages.push(cur); y = TOP; };
    const text = (bytes, font, size, x, at) => cur.push(`BT /${font} ${size} Tf ${x.toFixed(2)} ${at.toFixed(2)} Td ${pstr(bytes)} Tj ET`);
    const centred = (bytes, font, size, at) => text(bytes, font, size, (W - measure(bytes, font, size)) / 2, at);
    const room = h => { if (y - h < BOTTOM) newPage(); };
    for (const c of d.chapters) {
      newPage(); starts.push(pages.length - 1); let prev = null;
      c.blocks.forEach((b, j) => {
        if (b.k === 'pg') { if (j) newPage(); let at = H - 50; for (const l of b.t.split('\n')) { if (l.trim()) text(cp1252(l.replace(/ +$/, '')), 'F3', 7.5, 30, at); at -= 11.6; } centred(cp1252(String(b.page)), 'F1', 8, 26); return; }
        if (b.k === 'h') { const ls = wrap(cp1252(b.t), 'F2', 15, TW, TW); if (prev) y -= 16; room(ls.length * 19 + 50); for (const l of ls) { centred(l, 'F2', 15, y - 15); y -= 19; } y -= 14; prev = b; return; }
        if (b.k === 'b') { room(30); centred(cp1252('* * *'), 'F1', 11, y - 17); y -= 30; prev = b; return; }
        if (b.k !== 'p' && prev && prev.k !== 'h') y -= 8;
        if (b.k === 'v') { for (const raw of b.t.split('\n')) { if (!raw.trim()) { y -= 9; continue; } const ind = Math.min(raw.length - raw.replace(/^ +/, '').length, 40) * 2.75; wrap(cp1252(raw.replace(/^ +/, '')), 'F1', 11, TW - ind, TW - ind - 18).forEach((l, i) => { room(14.5); text(l, 'F1', 11, ML + ind + (i ? 18 : 0), y - 11); y -= 14.5; }); } y -= 8; }
        else if (b.k === 'c') { for (const l of wrap(cp1252(b.t), 'F1', 11, TW, TW)) { room(14.5); centred(l, 'F1', 11, y - 11); y -= 14.5; } y -= 8; }
        else { const ind = prev && prev.k === 'p' ? 14 : 0; wrap(cp1252(b.t.replace(/\n/g, ' ')), 'F1', 11, TW - ind, TW).forEach((l, i) => { room(14.5); text(l, 'F1', 11, ML + (i ? 0 : ind), y - 11); y -= 14.5; }); }
        prev = b;
      });
    }
    // the title page and the contents go in front
    const front = [], list = d.chapters.map((c, i) => ({ t: c.title, at: starts[i] })).filter(x => x.t), per = 30, tocPages = list.length > 1 ? Math.ceil(list.length / per) : 0, shift = 1 + tocPages;
    cur = []; front.push(cur); let at = 420;
    for (const l of wrap(cp1252(d.title || 'Book'), 'F2', 22, TW, TW).slice(0, 8)) { centred(l, 'F2', 22, at); at -= 28; }
    at -= 10; if (d.by) for (const l of wrap(cp1252(d.by), 'F1', 13, TW, TW).slice(0, 4)) { centred(l, 'F1', 13, at); at -= 17; }
    const foot = []; for (const l of d.head || []) foot.push(...wrap(cp1252(l), 'F1', 9, TW, TW)); at = 60 + foot.length * 12; for (const l of foot) { centred(l, 'F1', 9, at); at -= 12; }
    for (let k = 0; k < tocPages; k++) { cur = []; front.push(cur); let ty = TOP; if (!k) { centred(cp1252('Contents'), 'F2', 15, ty - 15); ty -= 40; } for (const x of list.slice(k * per, (k + 1) * per)) { let t = cp1252(x.t); while (t.length > 4 && measure(t, 'F1', 11) > TW - 40) t = t.slice(0, -4).concat([133]); const n = cp1252(String(x.at + shift + 1)); text(t, 'F1', 11, ML, ty - 11); text(n, 'F1', 11, W - ML - measure(n, 'F1', 11), ty - 11); ty -= 15.5; } }
    const hasPg = d.chapters.some(c => c.blocks.some(b => b.k === 'pg'));
    if (!hasPg) pages.forEach((p, i) => { cur = p; centred(cp1252(String(i + shift + 1)), 'F1', 9, 28); });
    return { pages: front.concat(pages), marks: list.map(x => ({ t: x.t, p: x.at + shift })), W, H };
  }
  async function pdf(d) {
    const L = pdfLayout(d), chunks = [], offs = []; let pos = 0;
    const push = u => { if (typeof u === 'string') u = utf8(u); chunks.push(u); pos += u.length; };
    const obj = (n, body) => { offs[n] = pos; push(`${n} 0 obj\n${body}\nendobj\n`); };
    push('%PDF-1.5\n'); push(new Uint8Array([37, 226, 227, 207, 211, 10]));
    // 1 catalog, 2 pages, 3-5 fonts, 6 info, then for each page the page and what is drawn on it, then the bookmarks
    const nP = L.pages.length, pageNo = i => 7 + 2 * i, outRoot = 7 + 2 * nP, outNo = i => outRoot + 1 + i, marks = L.marks.length ? L.marks : [];
    obj(1, `<< /Type /Catalog /Pages 2 0 R${marks.length ? ` /Outlines ${outRoot} 0 R` : ''} >>`);
    obj(2, `<< /Type /Pages /Count ${nP} /Kids [${L.pages.map((p, i) => pageNo(i) + ' 0 R').join(' ')}] >>`);
    ['Times-Roman', 'Times-Bold', 'Courier'].forEach((f, i) => obj(3 + i, `<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`));
    obj(6, `<< /Title ${utf16(d.title || 'Book')}${d.by ? ` /Author ${utf16(d.by)}` : ''} /Producer (Library of Babel) >>`);
    for (let i = 0; i < nP; i++) {
      obj(pageNo(i), `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${L.W} ${L.H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${pageNo(i) + 1} 0 R >>`);
      const raw = utf8(L.pages[i].join('\n') + '\n'), z = await pack(raw, 'deflate'), data = z || raw;
      offs[pageNo(i) + 1] = pos; push(`${pageNo(i) + 1} 0 obj\n<< /Length ${data.length}${z ? ' /Filter /FlateDecode' : ''} >>\nstream\n`); push(data); push('\nendstream\nendobj\n');
    }
    if (marks.length) { obj(outRoot, `<< /Type /Outlines /First ${outNo(0)} 0 R /Last ${outNo(marks.length - 1)} 0 R /Count ${marks.length} >>`); marks.forEach((m, i) => obj(outNo(i), `<< /Title ${utf16(m.t)} /Parent ${outRoot} 0 R${i ? ` /Prev ${outNo(i - 1)} 0 R` : ''}${i + 1 < marks.length ? ` /Next ${outNo(i + 1)} 0 R` : ''} /Dest [${pageNo(m.p)} 0 R /Fit] >>`)); }
    const size = marks.length ? outRoot + 1 + marks.length : outRoot, xref = pos, id = () => Array.from({ length: 16 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')).join(''), fid = id();
    push(`xref\n0 ${size}\n0000000000 65535 f \n` + Array.from({ length: size - 1 }, (_, i) => String(offs[i + 1]).padStart(10, '0') + ' 00000 n \n').join(''));
    push(`trailer\n<< /Size ${size} /Root 1 0 R /Info 6 0 R /ID [<${fid}> <${fid}>] >>\nstartxref\n${xref}\n%%EOF\n`);
    return cat(chunks);
  }

  const MAKE = { txt: async d => txt(d), html: async d => html(d), epub, mobi, pdf };
  return { make: (format, doc) => MAKE[format](doc), name, zip, crc32, MIME, FORMATS: ['epub', 'mobi', 'pdf', 'txt', 'html'] };
})();
if (typeof module !== 'undefined') module.exports = BookFile;
