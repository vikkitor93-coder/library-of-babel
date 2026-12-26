// The files a book can be saved as (src/export.js), checked with real tools where they are installed:
//   epubcheck, mobitool (libmobi), ebook-convert (calibre), qpdf, pdftotext, pdffonts.   node test/mybooks-files.js [output folder]
//   EPUBCHECK=/path/epubcheck.jar     a tool that is not there is reported as SKIP, not as a pass
const fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib'), { execFileSync, spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'mybooks-')); fs.mkdirSync(OUT, { recursive: true });
global.frontFold = require(path.join(ROOT, 'src/front-type.js')).frontFold;
const BookFile = require(path.join(ROOT, 'src/export.js'));
let fails = 0, skips = 0;
const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + (typeof i === 'string' ? i : JSON.stringify(i)) + ')' : '')); };
const skip = n => { skips++; console.log('SKIP ' + n); };
const has = tool => spawnSync('which', [tool]).status === 0;
const run = (tool, args) => { const r = spawnSync(tool, args, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 300000 }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
const jar = [process.env.EPUBCHECK, '/tmp/mybooks-val/venv/lib/python3.13/site-packages/epubcheck/epubcheck.jar', '/usr/share/java/epubcheck.jar'].find(p => p && fs.existsSync(p));

// German and Icelandic, typographic marks, and a few letters Windows-1252 does not have
const DE = 'Gr\u00fc\u00dfe aus K\u00f6ln: \u00c4pfel, \u00d6l, \u00dcbermut, Stra\u00dfe. \u201eEin Wort\u201c, \u201ahalb\u2018 \u2013 und\u2026', IS = '\u00de\u00f3r\u00f0ur og \u00c6sa: \u00d0, \u00f0, \u00de, \u00fe, \u00c6, \u00e6, \u00d6, \u00f6, \u00c1\u00c9\u00cd\u00d3\u00da\u00dd \u00e1\u00e9\u00ed\u00f3\u00fa\u00fd.', ODD = 'Greek \u03b1\u03b2, Polish \u0142\u00f3d\u017a, a star \u2605.';
const MARKS = ['Gr\u00fc\u00dfe aus K\u00f6ln', '\u00c4pfel, \u00d6l, \u00dcbermut, Stra\u00dfe', '\u00de\u00f3r\u00f0ur og \u00c6sa', '\u00d0, \u00f0, \u00de, \u00fe, \u00c6, \u00e6', '\u00c1\u00c9\u00cd\u00d3\u00da\u00dd \u00e1\u00e9\u00ed\u00f3\u00fa\u00fd'];
const para = i => ({ k: 'p', t: `Paragraph ${i}. ${DE} ${IS}` + (i % 7 === 0 ? ' ' + ODD : '') });
const textDoc = { id: 'own-test', title: 'B\u00f3kin um \u00de\u00f3r\u00f0 & die Gr\u00fc\u00dfe <1>', by: 'J\u00f6rg \u00de\u00f3rsson', lang: 'is', head: ['Library of Babel', 'Floor \u22123, segment \u22481.2\u00d710^650000, left gallery', 'Shelf 2, book 17'], chapters: [
  { title: 'Fyrsti kafli \u2013 \u00de\u00f3r\u00f0ur', blocks: [{ k: 'h', t: 'Fyrsti kafli \u2013 \u00de\u00f3r\u00f0ur', anchors: [1] }, para(1), para(2), { k: 'v', t: '  ein l\u00edna\nog \u00f6nnur \u00ed r\u00f6\u00f0\n\nund eine dritte: s\u00fc\u00df' }, { k: 'b', t: '* * *' }, { k: 'c', t: 'Mi\u00f0ja' }, { k: 'p', t: 'Turn to page 40 and see.', links: [{ s: 0, e: 15, p: 40 }] }].concat(Array.from({ length: 60 }, (_, i) => para(i + 3))) },
  { title: 'Zweites Kapitel: Stra\u00dfe', blocks: [{ k: 'h', t: 'Zweites Kapitel: Stra\u00dfe', anchors: [40] }].concat(Array.from({ length: 80 }, (_, i) => para(i + 100))) },
  { title: null, blocks: [Object.assign(para(499), { anchors: [1, 40] }), para(500), { k: 'p', t: 'THE END of \u00dea\u00f0 og \u00e9g.' }] }] };
// all 410 pages of 40 lines of 80, as the pages of the library are
const line = (p, l) => { let s = (p === 0 && l === 0 ? 'first line of page one' : p === 409 && l === 39 ? '' : 'page ' + (p + 1) + ' line ' + (l + 1) + ' (a) \\ b, c. '); let x = p * 131 + l * 17; while (s.length < 80) { s += ' abcdefghijklmnopqrstuvwxyz,.'[x % 29]; x = (x * 37 + 11) % 100003; } if (p === 409 && l === 39) s = s.slice(0, 66) + 'the last words'; return s.slice(0, 80); };
const pageDoc = { id: 'book-test', title: 'A book of the library', by: '', lang: 'en', head: ['Library of Babel', 'Shelf 1, book 1'], chapters: Array.from({ length: 41 }, (_, i) => ({ title: 'Pages ' + (i * 10 + 1) + ' to ' + (i * 10 + 10), blocks: Array.from({ length: 10 }, (_, j) => ({ k: 'pg', page: i * 10 + j + 1, t: Array.from({ length: 40 }, (_, l) => line(i * 10 + j, l)).join('\n') })) })) };
const LAST = line(409, 39), FIRST = line(0, 0);

const squash = s => s.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
const unzip = buf => { const out = new Map(); let i = 0; while (buf.readUInt32LE(i) === 0x04034b50) { const m = buf.readUInt16LE(i + 8), n = buf.readUInt32LE(i + 18), nl = buf.readUInt16LE(i + 26), el = buf.readUInt16LE(i + 28), name = buf.slice(i + 30, i + 30 + nl).toString(), data = buf.slice(i + 30 + nl + el, i + 30 + nl + el + n); out.set(name, m === 8 ? zlib.inflateRawSync(data) : data); i += 30 + nl + el + n; } return out; };

(async () => {
  for (const [kind, doc] of [['text', textDoc], ['pages', pageDoc]]) {
    const F = {}; for (const fmt of BookFile.FORMATS) { const t0 = Date.now(), u = await BookFile.make(fmt, doc); F[fmt] = path.join(OUT, kind + '.' + fmt); fs.writeFileSync(F[fmt], u); console.log(`     ${kind}.${fmt}: ${(u.length / 1024).toFixed(0)} KB, made in ${Date.now() - t0} ms`); }
    const want = kind === 'text' ? MARKS : ['first line of page one', 'page 205 line 7 (a) \\ b, c.', 'the last words'];
    const holds = (label, s) => { const t = squash(s), miss = want.filter(w => !t.includes(squash(w))); ok(`${kind}: ${label}`, miss.length === 0, miss.length ? 'missing: ' + miss.join(' | ') : undefined); };

    // ----- txt, html: read back as they are -----
    const txt = fs.readFileSync(F.txt, 'utf8'); ok(`${kind}: TXT is UTF-8 with its mark`, txt.charCodeAt(0) === 0xfeff && !txt.includes('\ufffd')); holds('TXT holds the letters', txt);
    if (kind === 'pages') { const p = txt.split('\f'); ok('pages: TXT has 410 pages of 40 lines of 80', p.length === 410 && p.every((x, i) => x.replace(/\n$/, '').split('\n').slice(i ? 0 : -40).every(l => l.length === 80)), p.length); }
    holds('HTML holds the letters', fs.readFileSync(F.html, 'utf8').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));

    // ----- epub -----
    const z = unzip(fs.readFileSync(F.epub)), first = fs.readFileSync(F.epub).slice(0, 58).toString('latin1');
    ok(`${kind}: EPUB starts with the stored mimetype`, first.slice(30, 58) === 'mimetypeapplication/epub+zip');
    holds('EPUB holds the letters', [...z].filter(([n]) => n.endsWith('.xhtml')).map(([, d]) => d.toString('utf8')).join(' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&'));
    if (jar && has('java')) { const r = run('java', ['-jar', jar, F.epub]); ok(`${kind}: epubcheck finds no error and no warning`, r.code === 0 && /No errors or warnings detected/.test(r.out), r.code ? r.out.split('\n').filter(l => /ERROR|WARN|FATAL/.test(l)).slice(0, 6).join(' // ') : undefined); } else skip(`${kind}: epubcheck (not installed; set EPUBCHECK)`);
    if (has('ebook-convert')) { const t = F.epub + '.txt', r = run('ebook-convert', [F.epub, t]); ok(`${kind}: calibre reads the EPUB`, r.code === 0, r.code ? r.out.slice(-300) : undefined); if (r.code === 0) holds('calibre gets the letters out of the EPUB', fs.readFileSync(t, 'utf8')); } else skip(`${kind}: calibre`);

    // ----- mobi -----
    if (has('mobitool')) {
      let r = run('mobitool', [F.mobi]); ok(`${kind}: libmobi reads the MOBI`, r.code === 0 && /Mobi version: 6/.test(r.out), r.out.split('\n').filter(l => /Title|Author|Mobi version|Language|encoding|error/i.test(l)).join(' // '));
      const dir = path.join(OUT, kind + '-mobi'); fs.mkdirSync(dir, { recursive: true }); r = run('mobitool', ['-d', '-o', dir, F.mobi]); const raw = fs.readdirSync(dir).find(f => /rawml/.test(f));
      ok(`${kind}: libmobi gets the text records back`, r.code === 0 && !!raw, r.code ? r.out.slice(-300) : raw);
      if (raw) { const s = new TextDecoder('windows-1252').decode(fs.readFileSync(path.join(dir, raw))); holds('the letters are right in the MOBI text', s.replace(/<br\/>/g, '\n').replace(/<[^>]+>/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&'));
        const b = fs.readFileSync(path.join(dir, raw)), pos = [...s.matchAll(/filepos=(\d{10})/g)].map(m => +m[1]); ok(`${kind}: every jump in the MOBI lands on the start of a tag`, pos.length > 1 && pos.every(p => p > 0 && p < b.length && b[p] === 60), { jumps: pos.length, bad: pos.filter(p => b[p] !== 60).slice(0, 5) }); }
      r = run('mobitool', ['-e', '-o', dir, F.mobi]); ok(`${kind}: libmobi turns the MOBI into an e-book without complaint`, r.code === 0 && !/error|corrupt|invalid/i.test(r.out), r.code ? r.out.slice(-300) : undefined);
    } else skip(`${kind}: mobitool (libmobi)`);
    if (has('ebook-convert')) { const t = F.mobi + '.txt', r = run('ebook-convert', [F.mobi, t]); ok(`${kind}: calibre reads the MOBI`, r.code === 0, r.code ? r.out.slice(-300) : undefined); if (r.code === 0) holds('calibre gets the letters out of the MOBI', fs.readFileSync(t, 'utf8')); } else skip(`${kind}: calibre`);
    if (has('ebook-meta')) { const r = run('ebook-meta', [F.mobi]); ok(`${kind}: the MOBI has its title and author`, r.code === 0 && r.out.includes(doc.title) && (!doc.by || r.out.includes(doc.by)), r.out.split('\n').slice(0, 4).join(' // ')); } else skip(`${kind}: ebook-meta`);

    // ----- pdf -----
    if (has('qpdf')) { const r = run('qpdf', ['--check', F.pdf]); ok(`${kind}: qpdf finds the PDF sound`, r.code === 0 && /No syntax or stream encoding errors found/.test(r.out), r.code ? r.out.slice(0, 400) : undefined); } else skip(`${kind}: qpdf`);
    if (has('mutool')) { const r = run('mutool', ['draw', '-q', '-r', '20', '-o', path.join(OUT, kind + '-check.png'), F.pdf, '1-3']); ok(`${kind}: mutool draws it without warnings`, r.code === 0 && !/warning|error/i.test(r.out.replace(/warning: ICC support is not available/g, '')), r.out.slice(0, 300) || undefined); }   // (that line: how this mutool was built, not the file) else skip(`${kind}: mutool`);
    if (has('pdftotext')) { const t = F.pdf + '.txt', r = run('pdftotext', ['-enc', 'UTF-8', '-layout', F.pdf, t]); ok(`${kind}: poppler reads the PDF without a complaint`, r.code === 0 && !/Error|Warning/.test(r.out), r.out.slice(0, 300) || undefined); if (r.code === 0) holds('poppler gets the letters out of the PDF', fs.readFileSync(t, 'utf8')); } else skip(`${kind}: pdftotext`);
    if (has('pdfinfo')) { const r = run('pdfinfo', [F.pdf]), n = +(/Pages:\s+(\d+)/.exec(r.out) || [])[1], title = (/Title:\s+(.*)/.exec(r.out) || [])[1]; ok(`${kind}: the PDF has its title and ${kind === 'pages' ? '413 pages (title, two of contents, 410)' : 'a few pages'}`, title === doc.title && (kind === 'pages' ? n === 413 : n > 3 && n < 80), { n, title }); }
  }
  ok('a file name is safe to save', BookFile.name('a/b\\c:d*e?"f<g>h|i\u0000 ...', 'pdf') === 'a b c d e f g h i ....pdf' || !/[\\/:*?"<>|\x00]/.test(BookFile.name('a/b\\c:d*e?"f<g>h|i\u0000', 'pdf')), BookFile.name('a/b\\c:d*e?"f<g>h|i\u0000', 'pdf'));
  ok('an empty title still gives a name', BookFile.name('', 'txt') === 'book.txt');
  console.log(`${fails ? fails + ' FAILED' : 'all passed'}${skips ? ', ' + skips + ' skipped' : ''}. Files: ${OUT}`); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
