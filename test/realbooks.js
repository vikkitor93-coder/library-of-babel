// Real books (src/realbooks.js): the second tab of "Find a passage", against made-up sources in this file; nothing reaches the network.
// Phone (360 x 644) and PC (1280 x 800): search, read, walk, put on the front page, pasted links (txt, md, html, EPUB, the sources' pages),
// every way a source can fail, letters the library does not have, long books in volumes, a book from somebody else's list, the dev card.
//   HTML=build/index.html tools/locked.sh node test/realbooks.js [picture folder]        (SIZE=phone|pc, ONLY=tab,search,... runs only those)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), zlib = require('zlib');
const ROOT = path.join(__dirname, '..'), HTML = process.env.HTML || path.join(ROOT, 'build/index.html'), ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null, part = n => !ONLY || ONLY.includes(n);
const SHOTS = process.argv[2] || null; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0; const t0 = Date.now(), ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + (typeof i === 'string' ? i : JSON.stringify(i)) + ')' : '')); };

// ---------- made-up books and made-up sources ----------
const LAMP = 'THE LAMP KEEPER\n\nCHAPTER 1\n\nThe lamp keeper counted the stairs every evening, and every evening the number was the same. \u201cGood,\u201d said she, and lit the first lamp.\n\nCHAPTER 2\n\nOn the last day of winter a letter came. It said only: the stairs go on. She read it twice, put on her coat and went to see.\n';
const PGTEXT = 'The Project Gutenberg eBook of The Lamp Keeper\n\nTitle: The Lamp Keeper\n\nAuthor: A. Sample\n\n*** START OF THE PROJECT GUTENBERG EBOOK THE LAMP KEEPER ***\n\n' + LAMP + '\n\n*** END OF THE PROJECT GUTENBERG EBOOK THE LAMP KEEPER ***\n\nA long licence that is no part of the book.\n';
const LONG = Array.from({ length: 5200 }, (_, i) => 'Paragraph ' + i + '. The stairs went on and on, and she counted every one of them as she went, without hurrying at all, until the lamps below were small and the lamps above were not yet lit.').join('\n\n');
const zip = entries => { const loc = [], cen = []; let at = 0; for (const [name, data, how] of entries) { const raw = Buffer.from(data), d = how ? zlib.deflateRawSync(raw) : raw, n = Buffer.from(name), h = Buffer.alloc(30), c = Buffer.alloc(46);
  h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(how ? 8 : 0, 8); h.writeUInt32LE(d.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(how ? 8 : 0, 10); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42); loc.push(h, n, d); cen.push(c, n); at += 30 + n.length + d.length; }
  const cd = Buffer.concat(cen), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(entries.length, 8); e.writeUInt16LE(entries.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(at, 16); return Buffer.concat(loc.concat(cd, e)); };
const chap = (h, t) => '<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title><style>p{}</style></head><body><h2>' + h + '</h2><p>' + t + '</p><script>window.__ran = 1</script></body></html>';
const EPUB = zip([['mimetype', 'application/epub+zip'], ['META-INF/container.xml', '<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OPS/book.opf"/></rootfiles></container>'],
  ['OPS/book.opf', '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>The Packed Book</dc:title><dc:creator>E. Pub</dc:creator></metadata><manifest><item id="b" href="ch%202.xhtml" media-type="application/xhtml+xml"/><item id="a" href="text/ch1.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>', true],
  ['OPS/ch 2.xhtml', chap('Second', 'The second chapter comes second, with a <em>word</em> in it.'), true], ['OPS/text/ch1.xhtml', chap('First', 'The first chapter comes first.'), true]]);
const doc = (id, title, extra) => Object.assign({ identifier: id, title, creator: 'Sample, A.', date: '1901-01-01T00:00:00Z', language: 'eng', collection: ['americana'] }, extra);
const state = { mode: '', log: [], delay: 0 };
const send = (r, body, type, status, headers) => r.fulfill({ status: status || 200, body, contentType: type || 'text/plain; charset=utf-8', headers: Object.assign({ 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'Content-Length, X-Book-Type' }, headers) });
const json = (r, o, status) => send(r, JSON.stringify(o), 'application/json', status);
async function source(r) {
  const u = new URL(r.request().url()), h = u.hostname, p = decodeURIComponent(u.pathname); state.log.push(r.request().url());
  if (state.delay) await new Promise(res => setTimeout(res, state.delay));
  if (state.mode === 'down') return h === 'store.test' ? json(r, { error: 'down' }, 502) : r.abort();
  const fileish = p.includes('/download/') || h.endsWith('.test') && !p.startsWith('/b/pg') && !p.startsWith('/b/ia/search');
  if (state.mode === 'big' && fileish) return h === 'store.test' ? json(r, { error: 'too_big' }, 413) : send(r, 'x'.repeat(11 * 1048576));
  if (state.mode === 'nottext' && fileish) return send(r, '%PDF-1.7\nmade up', 'application/pdf');
  if (h === 'archive.org' && p === '/advancedsearch.php') {
    const q = u.searchParams.get('q'), m = /identifier:\*(\d+)gut/.exec(q);
    if (m) return json(r, { response: { docs: m[1] === '00007' ? [doc('lampkeeper00007gut', 'The Lamp Keeper', { collection: ['gutenberg'] })] : [] } });
    if (/nothing/.test(q)) return json(r, { response: { docs: [] } });
    return json(r, { response: { docs: / collection:gutenberg/.test(q) ? [doc('lampkeeper00007gut', 'The Lamp Keeper', { collection: ['gutenberg'] })]
      : [doc('lampscan', 'The Lamp Keeper', { imagecount: 640, 'possible-copyright-status': 'NOT_IN_COPYRIGHT' }), doc('lentbook', 'A Lent One', { collection: ['inlibrary', 'americana'] }), doc('restricted', 'A Restricted One', { 'access-restricted-item': 'true' }), doc('upload', 'Anybody\u2019s Upload', { collection: ['opensource'] }), doc('lampclean', 'The Lamp Keeper, typed', { licenseurl: 'http://creativecommons.org/publicdomain/zero/1.0/' })] } });
  }
  if (h === 'archive.org' && p.startsWith('/metadata/')) { const id = p.slice(10);
    if (id === 'lentbook') return json(r, { metadata: { title: 'A Lent One', collection: ['inlibrary'] }, files: [{ name: 'a.txt' }] });
    if (id === 'nofiles') return json(r, { metadata: { title: 'Pictures only', collection: ['americana'] }, files: [{ name: 'a.pdf' }, { name: 'secret.txt', private: 'true' }] });
    if (id === 'gone') return json(r, {});
    return json(r, { metadata: { title: 'The Lamp Keeper', creator: 'Sample, A.', collection: [id.endsWith('gut') ? 'gutenberg' : 'americana'] }, files: id.endsWith('gut') ? [{ name: 'old/x.txt' }, { name: '7.txt', size: String(PGTEXT.length) }, { name: '7-h.htm' }] : id === 'longbook' ? [{ name: 'long.txt' }] : [{ name: id + '_djvu.txt', size: String(LAMP.length) }, { name: id + '_hocr_searchtext.txt.gz' }] }); }
  if (h === 'archive.org' && p.startsWith('/download/')) return send(r, p.endsWith('long.txt') ? LONG : p.includes('gut/') ? PGTEXT : LAMP);
  if (h.endsWith('.wikisource.org')) {
    if (u.searchParams.get('origin') !== '*') return r.abort();
    if (u.searchParams.get('action') === 'query') return json(r, { query: { search: /nothing/.test(u.searchParams.get('srsearch')) ? [] : [{ title: 'The Lamp Keeper (Sample)/Chapter 1' }, { title: 'The Lamp Keeper (Sample)' }] } });
    const page = u.searchParams.get('page'), body = s => json(r, { parse: { title: page.replace(/_/g, ' '), text: '<div class="mw-parser-output">' + s + '</div>' } });
    if (page === 'The Lamp Keeper (Sample)') return body('<div class="ws-noexport">navigation that is not the book</div><span id="header_author_text">A. Sample</span><ul><li><a href="/wiki/The_Lamp_Keeper_(Sample)/Chapter_1">1</a></li><li><a href="/wiki/The_Lamp_Keeper_(Sample)/Chapter_2">2</a></li><li><a href="/wiki/Author:A._Sample">author</a></li></ul>');
    return body('<p>This is ' + page.split('/')[1] + ' of the made-up work, and the lamp keeper counts her stairs in it, one after another, until the top.</p><p>Then she lights a lamp and goes down again, slowly, because it is dark and she is tired and in no hurry at all tonight.</p>');
  }
  if (h === 'store.test') {
    if (p === '/b/link') { const to = u.searchParams.get('u'); if (/blocked\.example\.test/.test(to)) return send(r, LAMP, 'application/octet-stream', 200, { 'X-Book-Type': 'text/plain; charset=utf-8' }); return json(r, { error: 'down' }, 502); }
    if (p.startsWith('/b/pg/search') || p.startsWith('/b/ia/search')) return json(r, { response: { docs: [doc('lampviastore', 'Via the store', { collection: [p.includes('/pg/') ? 'gutenberg' : 'americana'] })] } });
    if (p.startsWith('/b/ia/file/')) return send(r, LAMP, 'application/octet-stream');
    if (p.startsWith('/b/ia/meta/')) return json(r, { metadata: { title: 'Via the store', collection: ['americana'] }, files: [{ name: 'a.txt' }] });
    return json(r, { error: 'not_found' }, 404);
  }
  if (h === 'blocked.example.test') return r.abort();   // a site that does not let other pages read it
  if (h === 'books.example.test') {
    if (p === '/lamp.txt') return send(r, LAMP);
    if (p === '/lamp.md') return send(r, '# The Marked Book\n\nSome words of a markdown file, long enough to be a paragraph of its own.\n');
    if (p === '/lamp.html') return send(r, '<!DOCTYPE html><html><head><title>A Web Book</title></head><body><nav>menu</nav><h1>A Web Book</h1><p>The words of the web page, which are the book.</p><script>window.__ran = 2</script><img src="https://tracker.example.test/x.png"></body></html>', 'text/html');
    if (p === '/lamp.epub') return send(r, EPUB, 'application/epub+zip');
    if (p === '/chinese.txt') return send(r, '\u5929\u5730\u7384\u9ec4\uff0c\u5b87\u5b99\u6d2a\u8352\u3002'.repeat(60));
    if (p === '/accents.txt') return send(r, 'Gr\u00fc\u00dfe aus \u00de\u00f3rsh\u00f6fn, \u201cquoted\u201d \u2013 \u03b1\u03b2\u03b3.\n\nA second paragraph with plain words to read.');
    if (p === '/empty.txt') return send(r, '   \n\n ');
    return send(r, 'no', 'text/plain', 404);
  }
  return r.abort();
}

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errors = [], outside = [];
  for (const size of ['phone', 'pc'].filter(s => !process.env.SIZE || process.env.SIZE === s)) {
    const phone = size === 'phone'; console.log('--- ' + size);
    let store = 'http://store.test';
    const ctx = await browser.newContext(Object.assign({ viewport: phone ? { width: 360, height: 644 } : { width: 1280, height: 800 }, locale: 'en-GB' }, phone ? { isMobile: true, hasTouch: true } : {}));
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|CORS policy/.test(m.text())) errors.push(m.text().slice(0, 200)); });
    await page.route('**/*', r => { const u = r.request().url();
      if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML, 'utf8').replace('"store": ""', '"store": "' + store + '"'), contentType: 'text/html' });
      if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
      if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
      if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue();
      if (/^https?:\/\/(archive\.org|[a-z]+\.wikisource\.org|store\.test|[a-z]+\.example\.test)\//.test(u)) return source(r);
      outside.push(u); return r.abort(); });
    await page.addInitScript(() => { window.__noLobby = true; window.__forcePR = 0.5; try { if (!localStorage.getItem('babel.look2.paper')) { localStorage.setItem('babel.look2.paper', '"light"'); localStorage.setItem('babel.look2.quality', '"Low"'); } } catch (e) { } });
    const E = (f, a) => page.evaluate(f, a), W = ms => page.waitForTimeout(ms), tap = async s => { await page.locator(s).first()[phone ? 'tap' : 'click']({ timeout: 9000 }); await W(80); };
    const until = (f, a, t = 30000) => page.waitForFunction(f, a, { timeout: t });
    const load = async () => { await page.goto('http://app.test/?seed=7&front=' + (fs.existsSync(require('path').join(__dirname, '../src/first.js')) ? 'books' : '1')); await until(() => window.BabelFront && window.BabelReal && window.BabelMyB && BabelFront.FP.ready, null, 90000); await E(() => { window.__noRender = true; BabelFront.FP.on && BabelFront.FP.draw(); }); await W(300); };
    const shot = async n => { if (SHOTS) { await W(250); await page.screenshot({ path: path.join(SHOTS, 'real-' + size + '-' + n + '.png') }); } };
    const txt = s => E(s => (document.querySelector(s) || {}).textContent || '', s), shown = s => E(s => { const e = document.querySelector(s); return !!e && e.checkVisibility() && e.getBoundingClientRect().width > 0; }, s);
    const reading = () => until(() => !document.getElementById('reader').classList.contains('hidden'));
    const tidy = () => E(() => { const el = document.getElementById('finder'), bad = []; for (const b of el.querySelectorAll('#fReal button,#fReal select,#fReal input,#fReal summary,#fTabs button')) { const q = b.getBoundingClientRect(); if (!q.width) continue; if (q.left < -0.5 || q.right > innerWidth + 0.5) bad.push('out: ' + (b.id || b.textContent)); if (q.height < 39.5) bad.push('low: ' + (b.id || b.textContent)); } const body = el.querySelector('.sh-body'); if (body.scrollWidth > body.clientWidth + 1) bad.push('scrolls sideways'); return bad; });
    const closeAll = () => E(() => BabelFront.t.closeAll());
    const openTab = async () => { await closeAll(); await E(() => BabelReal.show()); await W(150); };
    const link = async u => { await openTab(); await E(() => { document.getElementById('rbPaste').open = true; BabelReal.samples(''); }); await page.fill('#rbLink', u); await tap('#rbLinkGo'); await until(() => document.getElementById('rbLoad').classList.contains('hidden') && (document.getElementById('rbMsg').classList.contains('bad') || document.querySelector('#rbOut .rb')), null, 60000); await W(100); };
    const said = () => txt('#rbMsg'), bad = () => E(() => document.getElementById('rbMsg').classList.contains('bad'));
    const first = () => E(() => { const m = BabelReal.made; return m && { ids: m.ids, title: m.title, by: m.by, src: BabelFront.FP.temp.filter(x => x.id === m.ids[0]).length }; });
    const text = id => E(async id => (await BabelFront.FP.book(id, '')).str.replace(/ +/g, ' '), id);

    state.mode = ''; state.delay = 0; await load();
    if (part('tab')) {
      store = ''; await load();
      await E(() => BabelReal.show()); ok('without a store (the one-file page, the Claude app) the tab is one line with the public page', (await E(() => document.querySelectorAll('#fReal input,#fReal button').length)) === 0 && /public page/.test(await txt('#fReal')) && (await E(() => document.querySelector('#fReal a').href)) === 'https://vikkitor93-coder.github.io/library-of-Babel/', await txt('#fReal'));
      await closeAll(); store = 'http://store.test'; await load();
      await E(() => (document.getElementById('fpFind') || document.getElementById('bFind')).click()); await W(300); ok('Find a passage opens on Any text, with a second tab', (await shown('#fText')) && (await shown('#fTabReal')) && !(await shown('#rbQ')));
      await tap('#fTabReal'); ok('Real books: one field, a language, a button, and a place for a link', (await shown('#rbQ')) && (await shown('#rbLang')) && (await shown('#rbGo')) && !(await shown('#fText')) && !(await shown('#rbLink'))); ok('the tab fits the screen', !(await tidy()).length, await tidy()); await shot('1-tab');
      await tap('#fTabAny'); ok('and back to Any text', (await shown('#fText')) && !(await shown('#rbQ')));
      await closeAll(); await E(() => BabelMyB.act('paste', '')); await W(200); await tap('#ownReal'); ok('Add a book has a way in', (await shown('#rbQ')) && (await E(() => document.getElementById('ownSheet').classList.contains('hidden'))));
    }
    if (part('search')) {
      await openTab(); await tap('#rbGo'); ok('without words it says so', /title or an author/.test(await said()));
      state.log.length = 0; await page.fill('#rbQ', 'lamp "keeper") OR x'); await page.selectOption('#rbLang', 'en'); await tap('#rbGo'); await until(() => document.querySelectorAll('#rbOut .rb').length >= 4 && !/Searching/.test(document.getElementById('rbMsg').textContent));
      const r = await E(() => BabelReal.results.map(x => x.src + ':' + x.id));
      ok('results: Wikisource, then the Gutenberg copy, then the Internet Archive (marked clean before scanned)', r.join() === 'ws:The Lamp Keeper (Sample),pg:lampkeeper00007gut,ia:lampclean,ia:lampscan', r);
      const q = state.log.filter(u => u.includes('advancedsearch')).map(u => new URL(u).searchParams.get('q'));
      ok('lent and restricted books are left out of the question', q.length === 2 && q.every(s => s.includes('-collection:(inlibrary OR printdisabled OR lendinglibrary)') && s.includes('-access-restricted-item:true') && s.includes('language:(en OR eng OR English)')), q[0]);
      ok('the words cannot change the question', q.every(s => s.includes('title:(lamp keeper x)')), q[0]);
      ok('each source was asked by the browser itself, the store not at all', state.log.every(u => !u.includes('store.test')) && state.log.length === 3, state.log.length);
      const cards = await E(() => [...document.querySelectorAll('#rbOut .rb')].map(c => c.textContent));
      ok('a result gives title, author, year, language, where from, volumes and three buttons', /The Lamp Keeper/.test(cards[3]) && /A\. Sample/.test(cards[3]) && /1901/.test(cards[3]) && /English/.test(cards[3]) && /Internet Archive \u00b7 scanned \u00b7 public domain/.test(cards[3]) && /Fills about one volume/.test(cards[3]) && /ReadWalk to itPut on the front page/.test(cards[3]) && /Project Gutenberg \(copy at the Internet Archive\)/.test(cards[1]) && !/scanned/.test(cards[1]), cards[3]);
      const e = await E(() => [...document.querySelectorAll('.rbshow')].map(x => JSON.parse(x.dataset.entry)));
      ok('under every result there is room, and the entry, for showing it to everyone', e.length === 4 && e[0].kind === 'source' && e[0].src === 'wikisource' && e[0].lang === 'en' && e[1].src === 'gutenberg' && e[1].id === '7' && e[3].src === 'ia' && e[3].id === 'lampscan' && e[3].author === 'A. Sample', e[1]);
      ok('the results fit the screen', !(await tidy()).length, await tidy()); await E(() => document.querySelector('#rbOut').scrollIntoView()); await shot('2-results');
      await page.fill('#rbQ', 'nothing'); await tap('#rbGo'); await until(() => /No book was found/.test(document.getElementById('rbMsg').textContent)); ok('nothing found is said plainly', (await E(() => document.querySelectorAll('#rbOut .rb').length)) === 0);
    }
    if (part('book')) {
      await openTab(); await page.fill('#rbQ', 'lamp'); await tap('#rbGo'); await until(() => document.querySelectorAll('#rbOut .rb').length >= 4 && !/Searching/.test(document.getElementById('rbMsg').textContent));
      state.delay = 2500; await tap('#rbOut .rb[data-i="1"] [data-do="read"]'); await W(400); ok('while it loads there is a bar, the name and Cancel', (await shown('#rbProg')) && (await shown('#rbCancel')) && /Fetching The Lamp Keeper/.test(await txt('#rbName'))); await shot('3-loading');
      await tap('#rbCancel'); await until(() => /Cancelled/.test(document.getElementById('rbMsg').textContent)); ok('Cancel stops it', !(await shown('#rbProg')));
      state.delay = 0; await W(2600); await tap('#rbOut .rb[data-i="1"] [data-do="read"]'); await reading(); await W(300);
      const f = await first(); ok('Read opens the book in the reader', /the stairs go on/.test(await txt('#flowText')) || /lamp keeper/i.test(await txt('#flowText')), (await txt('#flowText')).slice(0, 80));
      const s = await text(f.ids[0]); ok('the wrapping and the licence of the Gutenberg copy are not in the book', !/Gutenberg|licence/i.test(s) && /the stairs go on/.test(s));
      await until(() => !/Looking up/.test(document.getElementById('rWhere').textContent), null, 60000);
      const same = await E(async id => { const c = await BabelFront.frontCoords(id), B = await BabelFront.FP.book(id, ''), q = await BabelTests.call('find', { text: B.str, start: 0, mode: 'unbroken', surround: 'blank', seed: 0 }), d = q.coords; return c.side === d.side && c.shelf === d.shelf && c.vol === d.vol && BabelTests.BM.sEq(c.floor, BabelTests.BM.sNorm(d.floor)); }, f.ids[0]);
      ok('its place is the one the library\u2019s own search gives for its text', same); await shot('4-book');
      ok('fetched books are not on the front page until asked', await E(() => BabelFront.FP.own.length === 0 && BabelFront.FP.temp.length >= 1));
      await openTab(); await tap('#rbOut .rb[data-i="1"] [data-do="walk"]'); await until(() => document.getElementById('finder').classList.contains('hidden') && !BabelFront.FP.on, null, 90000); await W(800);
      ok('Walk to it stands him in front of the book', await E(async id => { const c = await BabelFront.frontCoords(id), T = BabelTests, g = T.glow.find; return !!g && g.vol === c.vol && g.shelf === c.shelf && T.BM.sEq(g.floor, T.st.floor) && T.BM.sEq(g.seg, T.st.seg); }, f.ids[0]));
      await load(); await openTab(); await page.fill('#rbQ', 'lamp'); await tap('#rbGo'); await until(() => document.querySelectorAll('#rbOut .rb').length >= 4 && !/Searching/.test(document.getElementById('rbMsg').textContent));
      await tap('#rbOut .rb[data-i="1"] [data-do="keep"]'); await until(() => !document.getElementById('placeSheet').classList.contains('hidden')); ok('Put on the front page asks which shelf', (await txt('#placeSheet h2')) === 'Which shelf?');
      await tap('#plNext'); await until(() => BabelFront.FP.own.length === 1 && BabelFront.FP.own[0].where, null, 60000);
      const own = await E(() => BabelFront.FP.own[0]); ok('it is on the shelf with its true place', own.title === 'The Lamp Keeper' && own.by === 'A. Sample' && /^Its true place: /.test(own.where) && /^From Project Gutenberg/.test(own.note), own.where.slice(0, 60));
      await load(); ok('and stays after a reload', await E(() => BabelFront.FP.own.length === 1 && BabelFront.FP.items('A').some(b => b.title === undefined || b.id === BabelFront.FP.own[0].id)));
    }
    if (part('long')) {
      await link('https://archive.org/details/longbook'); const f = await first(); ok('a long book is several volumes, each a book of its own', f.ids.length === 2 && /Fills 2 volumes/.test(await txt('#rbOut')), await txt('#rbOut .vols'));
      await tap('#rbOut [data-do="read"]'); await reading(); await W(300); ok('the reader has the arrow to the next volume', (await shown('#rNextVol')) && /Volume 1 of 2/.test(await txt('#rHeadL')), await txt('#rHeadL'));
      await tap('#rNextVol'); await until(() => /Volume 2 of 2/.test(document.getElementById('rHeadL').textContent)); ok('and the arrow leads to it', /vol 2 of 2/.test(await txt('#rTitle')), await txt('#rTitle'));
      const a = await text(f.ids[0]), b = await text(f.ids[1]), n = s => [...s.matchAll(/Paragraph (\d+)\./g)].map(m => +m[1]); const all = n(a).concat(n(b)); ok('nothing is lost between the volumes', all.length === 5200 && all.every((v, i) => v === i), all.length);
    }
    if (part('links')) {
      await link('http://books.example.test/lamp.txt'); let f = await first(); ok('a .txt link (http is made https)', f.title === 'lamp' && /the stairs go on/.test(await text(f.ids[0])), f.title); await shot('5-paste');
      await link('books.example.test/lamp.md'); f = await first(); ok('a .md link', /markdown file/.test(await text(f.ids[0])));
      await link('https://books.example.test/lamp.html'); f = await first(); let s = await text(f.ids[0]); ok('a .html link: the words only', f.title === 'A Web Book' && /which are the book/.test(s) && !/menu|__ran/.test(s) && !(await E(() => window.__ran)), f.title);
      await link('https://books.example.test/lamp.epub'); f = await first(); s = await text(f.ids[0]); ok('an .epub link: unpacked here, chapters in reading order', f.title === 'The Packed Book' && f.by === 'E. Pub' && s.indexOf('first chapter comes first') > 0 && s.indexOf('first chapter comes first') < s.indexOf('second chapter comes second') && !(await E(() => window.__ran)), [f.title, f.by]);
      state.log.length = 0; await link('https://blocked.example.test/x.txt'); f = await first(); ok('a site that does not let the page read it is asked through the store', !(await bad()) && state.log.some(u => u.startsWith('http://store.test/b/link?u=')) && /stairs go on/.test(await text(f.ids[0])), await said());
      await link('https://archive.org/details/lampscan'); f = await first(); ok('the page of an item at the Internet Archive', f.title === 'The Lamp Keeper' && /scanned/.test(await said()), await said());
      await link('https://en.wikisource.org/wiki/The_Lamp_Keeper_(Sample)'); f = await first(); s = await text(f.ids[0]); ok('the page of a work at Wikisource, all its chapters in order', f.by === 'A. Sample' && s.indexOf('This is Chapter 1') > 0 && s.indexOf('This is Chapter 1') < s.indexOf('This is Chapter 2') && !/navigation/.test(s), f.by);
      state.log.length = 0; await link('https://www.gutenberg.org/ebooks/7'); f = await first(); ok('the page of a book at Project Gutenberg: its copy at the Internet Archive', !!f && /stairs go on/.test(await text(f.ids[0])) && state.log.every(u => !/gutenberg\.org/.test(u)), await said());
      await link('https://www.gutenberg.org/ebooks/99999'); ok('with no copy it says how to do it by hand', await bad() && /for people only/.test(await said()) && /no copy/.test(await said()), await said());
      await link('https://books.example.test/accents.txt'); ok('letters the library does not have: one line says so', /spelled with the library/.test(await said()), await said());
      await link('https://books.example.test/chinese.txt'); ok('another alphabet that would be lost is refused, in plain words', await bad() && /question marks/.test(await said()), await said());
      await link('https://books.example.test/empty.txt'); ok('an empty file', await bad() && /no text/i.test(await said()), await said());
      for (const u of ['ftp://x.example.test/a', 'https://localhost/a.txt', 'file:///etc/passwd', 'https://me:pw@books.example.test/lamp.txt', 'not a link']) { await link(u); if (!(await bad())) ok('refused: ' + u, false, await said()); }
      ok('odd links are refused', true);
    }
    if (part('wrong')) {
      await load();
      state.mode = 'down'; await openTab(); await page.fill('#rbQ', 'lamp'); await tap('#rbGo'); await until(() => /Nothing could be searched/.test(document.getElementById('rbMsg').textContent)); ok('sources down: each is named', /Wikisource: not answering/.test(await said()) && /Internet Archive: not answering/.test(await said()), await said()); await shot('6-down');
      await link('https://books.example.test/lamp.txt'); ok('a link whose site is down', await bad() && /not answering/.test(await said()), await said());
      state.mode = 'big'; await link('https://books.example.test/lamp.txt'); ok('too big', await bad() && /10 MB/.test(await said()), await said());
      state.mode = 'nottext'; await link('https://books.example.test/lamp.txt'); ok('not a text', await bad() && /no text that can be made/.test(await said()), await said());
      state.mode = ''; await link('https://archive.org/details/lentbook'); ok('a lent book is not fetched', await bad() && /only lent/.test(await said()), await said());
      await link('https://archive.org/details/nofiles'); ok('an item with no readable text', await bad() && /no readable text/.test(await said()), await said());
      await link('https://archive.org/details/gone'); ok('an item that is not there', await bad() && /no item/.test(await said()), await said());
      await E(() => { BabelReal.times.slow = 300; BabelReal.times.stall = 1500; }); state.delay = 900; await openTab(); await page.fill('#rbLink', 'https://books.example.test/lamp.txt'); await tap('#rbLinkGo'); await until(() => /is slow/.test(document.getElementById('rbStep').textContent), null, 5000); ok('a slow source: it says it is still waiting', true); await until(() => document.querySelector('#rbOut .rb'));
      state.delay = 4000; await page.fill('#rbLink', 'https://books.example.test/lamp.md'); await tap('#rbLinkGo'); await until(() => /too slow/.test(document.getElementById('rbMsg').textContent), null, 30000); ok('and gives up in the end, in plain words', true, await said()); state.delay = 0; await W(2500); await E(() => { BabelReal.times.slow = 6000; BabelReal.times.stall = 25000; });
    }
    if (part('listed')) {
      await load(); await closeAll();
      let r = await E(() => BabelReal.open({ kind: 'source', src: 'gutenberg', id: '7', title: 'The Lamp Keeper', author: 'A. Sample', year: '', lang: 'en' })); await reading(); ok('a listed book is opened and read (Gutenberg by its number)', r === true && /stairs go on/.test(await txt('#flowText')));
      await closeAll(); r = await E(() => BabelReal.open({ kind: 'source', src: 'wikisource', id: 'The Lamp Keeper (Sample)', title: 'The Lamp Keeper', lang: 'en' }, 0, 'walk')); await W(500); ok('or walked to (Wikisource)', r === true && await E(() => !!BabelTests.glow.find));
      await closeAll(); r = await E(() => BabelReal.open({ kind: 'source', src: 'ia', id: 'lampscan', title: 'The Lamp Keeper', lang: 'en' }, 3)); ok('(Internet Archive, at a page)', r === true);
      await closeAll(); r = await E(() => BabelReal.open({ kind: 'source', src: 'ia', id: '../secret', title: 'x' })); ok('an entry that names nothing fetchable is refused', r === false && /does not name/.test(await said()), await said());
    }
    if (part('dev')) {
      await load(); await E(() => { BabelReal.times.slow = 500; }); await closeAll(); await E(() => { document.querySelector('[data-real="ia"]').click(); }); await until(() => document.querySelectorAll('#rbOut .rb').length === 1); ok('dev card: a sample from each source', (await E(() => BabelReal.results[0].src)) === 'ia');
      for (const [m, re] of [['pg', null], ['ws', null], ['link', null], ['down', /not answering|could be searched/], ['big', /10 MB/], ['nottext', /no text/]]) { await closeAll(); await E(m => document.querySelector('[data-real="' + m + '"]').click(), m);
        await until(([m, re]) => re ? new RegExp(re).test(document.getElementById('rbMsg').textContent) : BabelReal.results.length === 1 && BabelReal.results[0].src === m, [m, re && re.source], 15000).then(() => ok('dev card: ' + m, true), async () => ok('dev card: ' + m, false, await said())); }
      await E(() => document.querySelector('[data-real=""]').click());
    }
    await ctx.close();
  }
  await browser.close();
  ok('nothing went anywhere else (no request to gutenberg.org, no picture of a fetched page)', !outside.filter(u => !u.startsWith('https://fonts.')).length, outside.slice(0, 4));
  ok('no errors on the page', !errors.length, errors.slice(0, 4));
  console.log(fails ? fails + ' FAILED' : 'all passed', Math.round((Date.now() - t0) / 1000) + ' s'); process.exit(fails ? 1 : 0);
})();
