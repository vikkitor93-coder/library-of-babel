// Listen (src/voice.js): what on a page is read, the phone's own voice (stood in for), the downloaded voices for real (Piper and Kitten), an app that can do neither.
//   HTML=build/index.html tools/locked.sh node test/voice.js
// The real voices need their files. Either VOICE_FILES=<dir> with  ort/ (npm onnxruntime-web@1.22.0 unpacked)  pw/ (npm @diffusionstudio/piper-wasm@1.0.0)
// joe/ (en_US-joe-medium.onnx and .onnx.json)  ort2/ (ort.wasm.min.js, ort-wasm-simd-threaded.mjs and .wasm of onnxruntime-web@1.31.1)  say/ (phonemizer.js of npm phonemizer@1.2.1)
// kitten/ (kitten_tts_nano_v0_8.onnx and voices.npz of KittenML/kitten-tts-nano-0.8-int8), or VOICE_NET=1 to fetch them from the public servers the page uses. Without either that part is skipped.
// SAVE=<dir> keeps the sound that was made (wav) and the text it was made from.
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), HTML = process.env.HTML || path.join(ROOT, 'index.html'), FILES = process.env.VOICE_FILES, NET = !!process.env.VOICE_NET, SAVE = process.env.SAVE, ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null, part = n => !ONLY || ONLY.includes(n);
const find = (dir, name) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) { const q = find(p, name); if (q) return q; } else if (e.name === name) return p; } return null; };
const asked = [], CORS = { 'access-control-allow-origin': '*' };
const route = block => r => { const u = r.request().url();
  if (u.startsWith('https://babel.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue();
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
  asked.push(u); if (block) return r.abort();
  if (NET) return r.continue();
  let dir = null; if (u.includes('/onnxruntime-web@1.22.0/dist/')) dir = 'ort'; else if (u.includes('/piper-wasm@1.0.0/build/')) dir = 'pw'; else if (u.includes('huggingface.co/rhasspy/piper-voices/')) dir = 'joe';
  else if (u.includes('/onnxruntime-web@1.31.1/dist/')) dir = 'ort2'; else if (u.includes('/phonemizer@1.2.1/dist/')) dir = 'say'; else if (u.includes('huggingface.co/KittenML/')) dir = 'kitten';
  const f = FILES && dir ? find(path.join(FILES, dir), u.split('/').pop()) : null;
  if (!f) return r.fulfill({ status: 404, headers: CORS, body: '' });
  return r.fulfill({ body: fs.readFileSync(f), headers: CORS, contentType: f.endsWith('js') ? 'text/javascript' : f.endsWith('.wasm') ? 'application/wasm' : f.endsWith('.json') ? 'application/json' : 'application/octet-stream' });
};
// the phone's voice, stood in for: it "speaks" each piece in a moment and writes down what it was given
const FAKE = only => { const said = window.__said = []; let t = 0; const y = { speaking: false, getVoices: () => [{ lang: 'en-US', localService: true, default: true, name: 'fake' }, { lang: 'de-DE', localService: true, name: 'falsch' }].filter(v => !only || v.lang.indexOf(only) === 0),
  speak(u) { y.speaking = true; said.push({ text: u.text, lang: u.lang, voice: u.voice && u.voice.name, rate: u.rate, page: window.BabelVoice.control.state && window.BabelVoice.control.state.page }); t = setTimeout(() => { u.onstart && u.onstart(); t = setTimeout(() => { y.speaking = false; u.onend && u.onend(); }, window.__speakMs || 60); }, 10); }, cancel() { clearTimeout(t); y.speaking = false; } };
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => y }); window.SpeechSynthesisUtterance = class { constructor(x) { this.text = x; } }; };
const ONLYEN = `(${FAKE})('en')`, MUTE = () => { const y = { speaking: false, getVoices: () => [], speak() { }, cancel() { } }; Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => y }); window.SpeechSynthesisUtterance = class { constructor(x) { this.text = x; } }; };
const NOVOICE = () => { Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => undefined }); };

(async () => {
  let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + (typeof i === 'string' ? i : JSON.stringify(i)) + ')' : '')); };
  const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ARGS }), errors = [];
  const phone = async (init, block) => { const ctx = await browser.newContext({ viewport: { width: 360, height: 644 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, timezoneId: 'UTC' }); await ctx.route('**/*', route(block)); const page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); }); page.on('pageerror', e => errors.push('pageerror ' + e.message + ' ' + String(e.stack).split('\n')[1]));
    await page.addInitScript(() => { window.__forcePR = 0.5; window.__noRender = true; try { if (!localStorage.getItem('babel.look2.quality')) { localStorage.setItem('babel.look2.quality', '"Low"'); localStorage.setItem('babel.look2.paper', '"light"'); } } catch (e) { } });
    if (typeof init === 'string') await page.addInitScript({ content: init }); else if (init) await page.addInitScript(init); await page.goto('https://babel.test/?seed=7&front=books'); await page.waitForFunction(() => window.BabelFront && FP.ready && window.BabelVoice && BabelVoice.control, null, { timeout: 90000 }); return { ctx, page }; };
  const helpers = page => ({ E: (f, a) => page.evaluate(f, a), W: ms => page.waitForTimeout(ms), tap: async s => { await page.locator(s).first().tap({ timeout: 9000 }); await page.waitForTimeout(80); }, text: s => page.locator(s).first().innerText(),
    open: (id, lang) => page.evaluate(async a => { await BabelFront.frontRead(a[0], a[1], { start: true }); }, [id, lang]), state: () => page.evaluate(() => BabelVoice.control.state),
    listen: async () => { await page.locator('#rMoreB').tap({ timeout: 9000 }); await page.locator('#mListen').tap({ timeout: 9000 }); await page.waitForTimeout(80); },
    bar: () => page.evaluate(() => { const b = document.getElementById('rBar'); return { h: b.offsetHeight, ctl: document.getElementById('rCtl').offsetHeight }; }),
    pickShown: () => page.evaluate(() => !document.querySelector('.bv-pick').classList.contains('hidden')), note: () => page.evaluate(() => { const n = document.querySelector('.bv-note'); return n.classList.contains('hidden') ? '' : n.textContent; }) });

  // ---------- what is read ----------
  if (part('text')) {
    const { ctx, page } = await phone(FAKE), { E } = helpers(page);
    let r = await E(async () => { const out = [], fold = s => frontFold(s).toLowerCase().replace(/[^a-z0-9]/g, '');
      const symbols = t => (t.match(/[~^|{}<>\\`=@#$%&*]/g) || []).length / Math.max(1, t.length) > 0.05;   // the gamebook has pages of random characters on purpose: not words, and not to be read
      for (const it of FP.items('A')) { if (it.kind !== 'book') continue; for (const e of it.ed) { const B = await FP.book(it.id, e.lang); BabelTests.st.book = { fb: B, page: 0, runs: [] }; let got = '', pages = 0, noisy = 0; const skipped = [];
          for (let n = 1; n <= 410; n++) { const raw = BabelVoice.bookText(n); if (!raw.trim()) continue; const q = BabelVoice.text.readPage(raw); pages++; if (q.noise && !symbols(raw)) noisy++; if (q.noise) skipped.push(n); if (n > 1) got += q.paras.join(' '); }
          const F = B.flow, want = fold(F.blocks.filter(x => !x.toc && x.k !== 'b' && !(x.k === 'v' && symbols(x.t))).map(x => x.t).join(' ')), have = fold(got);
          out.push({ id: it.id, lang: e.lang, pages, noisy, skipped, have: have.length, want: want.length, share: +(have.length / want.length).toFixed(4) }); } }
      BabelTests.st.book = null; return out; });
    console.log('     ' + r.map(x => x.id + ' ' + x.lang + ': ' + x.pages + ' pages, ' + (x.share * 100).toFixed(1) + '% of the letters' + (x.skipped.length ? ', pages of random characters left out: ' + x.skipped.join(' ') : '')).join('; '));
    ok('every book of the front page: all of its words reach the voice, no page of words taken for noise', r.length >= 7 && r.every(x => !x.noisy && x.share > 0.985 && x.share < 1.03), r.filter(x => x.noisy || x.share <= 0.985 || x.share >= 1.03));
    r = await E(() => { let seed = 5; const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296, noise = n => Array.from({ length: n }, () => String.fromCharCode(32 + Math.floor(rnd() * 95))).join(''), T = BabelVoice.text;
      let read = 0, flagged = 0; const leaks = []; for (let k = 0; k < 2000; k++) { const q = T.readPage(noise(3200)); if (q.paras.length) { read++; if (leaks.length < 3) leaks.push(q.paras.join(' | ')); } if (q.noise) flagged++; }
      const passage = 'The librarian walked along the shelves and counted the books again, one by one.', page = noise(1000) + passage + noise(3200 - 1000 - passage.length);
      const marked = T.readPage(page, [[1000, 1000 + passage.length]]).paras, bare = T.readPage(page).paras;
      const spaced = T.readPage(('  ' + passage).padEnd(80 * 2) + noise(3200 - 160)).paras;
      return { read, flagged, leaks, marked, bare, spaced, passage, langs: [T.guessLang('The cat sat on the mat and it was happy that you came'), T.guessLang('Die Bibliothek ist nicht das Ende und ich bin es auch nicht'), T.guessLang('B\u00f3kasafni\u00f0 er endalaust og \u00fea\u00f0 er ekki til einskis')] }; });
    ok('2000 pages of random letters: nothing is read, all are called noise', r.read === 0 && r.flagged === 2000, { read: r.read, flagged: r.flagged, leaks: r.leaks });
    ok('a found passage among random letters is read whole, and only it', r.marked.length === 1 && r.marked[0] === r.passage, r.marked);
    ok('the same without knowing where it is: its inner words are still picked out', r.bare.join(' ').includes('walked along the shelves and counted the books again'), r.bare);
    ok('words, an empty line, then noise: only the words', r.spaced.length === 1 && r.spaced[0] === r.passage, r.spaced);
    ok('language guessed from the words', r.langs.join() === 'en,de,is', r.langs);
    const h = await E(() => ['Chapter I.', 'CHAPTER XIV', 'IV.', 'Henry VIII was there.', 'The best part I know.', 'I went. Mix it.'].map(BabelVoice.text.spoken));
    ok('Roman numbers in headings go to the voice as figures, the word I stays', h.join('|') === 'Chapter 1.|CHAPTER 14|4.|Henry 8 was there.|The best part I know.|I went. Mix it.', h);
    r = await E(() => { const c = BabelVoice.text.chunks(['Mr. Smith went to St. Ives. ' + 'He walked and walked, and went on walking, '.repeat(12) + 'until night.', 'No stop at the end'], true); return { n: c.length, max: Math.max(...c.map(x => x.length)), first: c[0], last: c[c.length - 1] }; });
    ok('cut into pieces: short first one, none over 201 letters, "Mr." does not end a sentence', r.first.length <= 90 && r.first.startsWith('Mr. Smith went') && r.max <= 201 && r.last === 'No stop at the end.', r);
    r = await E(() => { const t = 'This sentence has exactly the sort of length that a plain page of a book has, more or less, and goes on a while. '.repeat(9).trim(), c = BabelVoice.text.chunks([t], true); return { lens: c.map(x => x.length), same: c.join(' ').replace(/[,.]/g, '') === t.replace(/[,.]/g, '') }; });
    ok('the first three pieces are short, then full ones; nothing lost, nothing twice', r.lens[0] <= 91 && r.lens[1] <= 91 && r.lens[2] <= 141 && r.lens.every(n => n <= 201) && r.same, r);
    await ctx.close();
  }

  // ---------- the control, with the phone's voice stood in for ----------
  if (part('phone')) {
    asked.length = 0; const { ctx, page } = await phone(FAKE), { E, W, tap, text, open, state, listen, bar, pickShown, note } = helpers(page);
    await open('stormfield', 'en'); await W(500); const b0 = await bar(); ok('the reader\'s bar is one line, and opening a book fetches nothing', b0.h < 62 && b0.ctl > 40 && asked.length === 0, { b0, asked });
    await tap('#rMoreB'); await W(300); ok('Listen is in More', await page.locator('#rMore #mListen').isVisible()); if (SAVE) { fs.mkdirSync(SAVE, { recursive: true }); await page.screenshot({ path: path.join(SAVE, 'ui-more.png') }); }
    await E(() => { window.__speakMs = 250; }); const p0 = await E(() => BabelVoice.bookOpts.page()); await tap('#mListen');
    await W(300); ok('Listen: the phone\'s own voice starts at once, nothing to choose, nothing fetched', (await state()).engine === 'phone' && !await pickShown() && asked.length === 0 && await E(() => window.__said.length > 0 && document.getElementById('rMore').classList.contains('hidden')), { s: await state(), asked });
    const b1 = await bar(); ok('while it reads the bar is still one line', b1.h < 62 && b1.ctl === 0, b1); if (SAVE) await page.screenshot({ path: path.join(SAVE, 'ui-playing.png') });
    await page.waitForFunction(p => window.__said.length > 2 && BabelVoice.control.state && BabelVoice.control.state.page > p + 1, p0, { timeout: 60000 });
    let r = await E(() => ({ said: window.__said.slice(0, 3), view: BabelVoice.bookOpts.page(), s: BabelVoice.control.state }));
    ok('it reads on, page after page, and the view follows', r.said[0].lang === 'en-US' && r.said[0].voice === 'fake' && r.s.page > p0 + 1 && Math.abs(r.view - r.s.page) <= 1, { from: p0, voice: r.s.page, view: r.view });
    await tap('.bv-pp'); const n1 = await E(() => window.__said.length); await W(700); ok('pause stops it', (await state()).paused && await E(() => window.__said.length) === n1);
    await tap('.bv-pp'); await W(150); ok('play says the sentence again from its start', await E(n => window.__said.length > n && window.__said[n].text === window.__said[n - 1].text, n1));
    const a = (await state()).page; await tap('.bv-next'); await W(200); ok('next goes to the next page', (await state()).page === a + 1, { a, b: (await state()).page });
    await tap('.bv-rate'); await W(150); ok('speed button', await E(() => window.__said[window.__said.length - 1].rate === 1.2 && document.querySelector('.bv-rate').textContent === '1.2\u00d7'));
    // Voice: the extras, each with its size; choosing one only shows a warning
    await tap('.bv-voice'); await page.waitForSelector('.bv-pick button[data-v="joe"]'); r = await text('.bv-pick'); if (SAVE) await page.screenshot({ path: path.join(SAVE, 'ui-choose.png') });
    ok('Voice: the phone\'s own first, then the extra voices with their sizes, the light one smallest', r.indexOf('phone') < r.indexOf('Kitten') && /Kitten, a woman[\s\S]{0,60}44 MB/.test(r) && /Joe[\s\S]{0,60}93 MB/.test(r) && /eSpeak NG, GPL/.test(r), r.slice(0, 300));
    await tap('.bv-pick button[data-v="kitten-f"]'); r = await text('.bv-pick'); if (SAVE) await page.screenshot({ path: path.join(SAVE, 'ui-warning.png') });
    ok('picking one shows a warning: size, memory, slow and warm, Cancel; still nothing fetched', /44 MB/.test(r) && /MB of memory/.test(r) && /slow/.test(r) && /warm/.test(r) && /Cancel/.test(r) && asked.length === 0, { r, asked });
    await tap('.bv-pick button[data-v="back"]'); ok('Cancel goes back to the list, nothing fetched', await page.locator('.bv-pick button[data-v="joe"]').isVisible() && asked.length === 0); await tap('.bv-pick button[data-v="cancel"]'); ok('and closes', !await pickShown() && asked.length === 0);
    await listen(); await W(200); await tap('#reader [data-close]'); await W(900); const n2 = await E(() => window.__said.length); await W(600); ok('closing the book stops the voice', await state() === null && await E(() => window.__said.length) === n2);
    await open('universal', 'de'); await E(() => { window.__said.length = 0; }); await listen(); await page.waitForFunction(() => window.__said.some(x => x.lang === 'de-DE'), null, { timeout: 20000 }); ok('a German book: the phone is asked to speak German', await E(() => window.__said.find(x => x.lang === 'de-DE').voice === 'falsch') && asked.length === 0);
    await tap('.bv-voice'); await page.waitForSelector('.bv-pick button[data-v="thorsten"]'); r = await text('.bv-pick'); ok('and Voice offers the German download, the English ones only under other languages', /Thorsten[\s\S]{0,60}93 MB/.test(r) && await page.locator('.bv-pick button[data-v="thorsten"]').isVisible() && !await page.locator('.bv-pick button[data-v="kitten-f"]').isVisible(), r.slice(0, 200)); await tap('.bv-pick button[data-v="cancel"]');
    await tap('#reader [data-close]'); await W(200);
    // a book of random letters: nothing to choose, nothing to download
    asked.length = 0; await E(async () => { document.getElementById('fRand').click(); }); await page.waitForFunction(() => BabelTests.st.book && !document.getElementById('reader').classList.contains('hidden'), null, { timeout: 30000 }); await W(300);
    await listen(); await W(1500); r = await note(); ok('a random book says there are no words, and fetches nothing', /random letters/i.test(r) && asked.length === 0 && !await pickShown() && await state() === null, r); const b2 = await bar(); ok('its bar is one line too', b2.h < 62, b2);
    await tap('#reader [data-close]'); await W(200);
    // a passage found by the finder, random letters around it
    await E(async () => { const t = document.getElementById('fText'); t.value = 'somebody has left the lamp on in the reading room'; document.getElementById('fSur').value = 'random'; document.getElementById('fPage').value = 12; document.getElementById('fLine').value = 7; document.getElementById('fCol').value = 30; await BabelTests.runFind(false); await BabelTests.goFound(); });
    await page.waitForFunction(() => BabelTests.st.book && !document.getElementById('reader').classList.contains('hidden'), null, { timeout: 30000 }); await W(300); await E(() => { window.__said.length = 0; });
    await listen(); await W(1500);
    r = { said: await E(() => window.__said.map(x => x.text)), note: await note() }; ok('a found book: just the found words are read, then it says why it stops', r.said.length === 1 && r.said[0] === 'somebody has left the lamp on in the reading room.' && /random letters/i.test(r.note), r);
    await tap('#reader [data-close]'); await W(200);
    // the gamebook: it waits where he has to choose
    await open('page212', 'en'); await E(() => { window.__said.length = 0; window.__speakMs = 30; }); await listen(); await W(400);
    await page.waitForFunction(() => !BabelVoice.control.state, null, { timeout: 30000 }); r = { note: await note(), said: await E(() => window.__said.map(x => x.text).join(' ')) }; ok('the gamebook stops at its first choice', /Choose a page/.test(r.note) && /page \d+/i.test(r.said), r.note);
    await ctx.close();
    // a phone with no voice for the language, and a voice that never starts
    for (const [what, init, lang, want] of [['a phone with no German voice', ONLYEN, 'de', /no German voice/], ['a phone voice that does not start', MUTE, 'en', /did not start/]]) {
      asked.length = 0; const q = await phone(init), h = helpers(q.page); await h.open('universal', lang); await h.listen(); await q.page.waitForSelector('.bv-pick button[data-v="cancel"]', { timeout: 20000 }); const t = await h.text('.bv-pick');
      ok(what + ': it says so and offers the download, fetching nothing', want.test(t) && /Nothing is fetched until you say yes/.test(t) && !/own voice/.test(t) && asked.length === 0, t.slice(0, 160)); await q.ctx.close();
    }
  }

  // ---------- the downloaded voices, for real, one after the other on the same page of the same book ----------
  if (part('real')) {
    if (!FILES && !NET) console.log('SKIP the downloaded voices: give VOICE_FILES or VOICE_NET=1 (see the head of this file)');
    else {
      const rss = () => { try { return Math.max(...execSync("ps -eo rss,args | grep -- '--type=renderer' | grep -v grep | awk '{print $1}'").toString().split('\n').filter(Boolean).map(Number)) / 1024; } catch (e) { return 0; } };
      const measured = {};
      for (const [id, label, sendMB, rate, nfiles] of [['joe', 'Piper', 93, 22050, 8], ['kitten-f', 'Kitten', 44, 24000, 6]]) {
        asked.length = 0; const { ctx, page } = await phone(FAKE), { E, W, tap, text, open, state, listen, bar } = helpers(page);
        await E(() => { window.__texts = []; const send = Worker.prototype.postMessage; Worker.prototype.postMessage = function (m, ...a) { if (m && m.t === 'say') window.__texts.push(m.text); return send.call(this, m, ...a); }; window.__speakMs = 4000; });
        await open('stormfield', 'en'); await W(1000); const m0 = rss();
        await E(() => { window.__chunks = []; window.__gaps = []; let seen = '', over = 0; const p = BabelVoice.control.player; p.addEventListener('ended', () => { if (p.src.startsWith('blob:')) over = performance.now(); }); p.addEventListener('playing', () => { if (p.src.startsWith('blob:') && p.duration > 0.2 && p.src !== seen) { seen = p.src; if (over) window.__gaps.push(+((performance.now() - over) / 1000).toFixed(2)); over = 0; fetch(p.src).then(r => r.arrayBuffer()).then(b => { const s = new Int16Array(b, 44); let q = 0, max = 0; for (let i = 0; i < s.length; i++) { const v = s[i] / 32768; q += v * v; if (Math.abs(v) > max) max = Math.abs(v); } window.__chunks.push({ dur: p.duration, rate: new DataView(b).getUint32(24, true), rms: Math.sqrt(q / s.length), max, wav: Array.from(new Uint8Array(b)) }); }).catch(() => { }); } }); });   // a clip that was dropped meanwhile cannot be read back
        await listen(); await tap('.bv-voice'); await page.waitForSelector(`.bv-pick button[data-v="${id}"]`); await tap(`.bv-pick button[data-v="${id}"]`); await W(500);
        ok(label + ': nothing is fetched at the warning', asked.length === 0 && /Download/.test(await text('.bv-pick')), asked);
        const t0 = Date.now(); await tap('.bv-pick button[data-v="yes"]');
        let shot = false, peak = 0; const seen = [];
        for (;;) { const s = await E(() => ({ n: window.__chunks.length, st: BabelVoice.control.state, line: document.querySelector('.bv .bv-on .bv-st').textContent })); if (s.line && seen[seen.length - 1] !== s.line) seen.push(s.line); if (SAVE && !shot && s.st && s.st.loading && /MB/.test(s.line)) { shot = true; await page.screenshot({ path: path.join(SAVE, 'ui-loading.png') }); } peak = Math.max(peak, rss()); if (s.n >= 1 || !s.st || s.st.engine === 'phone' || Date.now() - t0 > 240000) break; await W(150); }
        const first = Date.now() - t0, s = await state(), real = id === 'joe' ? 'piper' : 'kitten';
        ok(label + ': the real model loads and its sound plays', s && s.engine === real && await E(() => window.__chunks.length > 0), { state: s, ms: first, lines: seen.slice(-4) });
        if (s && s.engine === real) {
          await E(() => BabelVoice.control.pause(true)); const c0 = await E(() => BabelVoice.control.player.currentTime); await W(600); ok(label + ': pause holds the sound still', await E(() => BabelVoice.control.player.currentTime) === c0 && await E(() => BabelVoice.control.player.paused)); await E(() => BabelVoice.control.pause(false)); await W(700); ok(label + ': and play goes on', await E(() => !BabelVoice.control.player.paused));
          const t9 = Date.now(); while (await E(() => window.__chunks.length) < 4 && Date.now() - t9 < 240000) { peak = Math.max(peak, rss()); await W(500); }
          const r = await E(() => ({ chunks: window.__chunks.map(c => ({ dur: +c.dur.toFixed(2), rate: c.rate, rms: +c.rms.toFixed(3), max: +c.max.toFixed(2) })), stats: Object.assign({}, BabelVoice.stats), gaps: window.__gaps }));
          ok(label + `: four pieces of real sound: ${rate} Hz, not silent`, r.chunks.length >= 4 && r.chunks.every(c => c.rate === rate && c.dur > 0.8 && c.rms > 0.02 && c.max > 0.3), r.chunks);
          const work = r.stats.ms / 1000 / r.stats.secs; measured[label] = work;
          console.log('     ' + label + ': first sound ' + (first / 1000).toFixed(1) + ' s after the tap (files from disk, no network time); load ' + r.stats.loadMs + ' ms; ' + r.stats.made + ' pieces, ' + r.stats.secs.toFixed(1) + ' s of speech in ' + (r.stats.ms / 1000).toFixed(1) + ' s: ' + work.toFixed(2) + ' s of work per s; threads ' + r.stats.threads + '; silence between pieces ' + r.gaps.join(', ') + ' s; renderer memory ' + Math.round(m0) + ' -> ' + Math.round(peak) + ' MB');
          const kept = await E(async () => { const c = await caches.open('babel-voice-1'), out = []; for (const q of await c.keys()) out.push([q.url.split('/').pop(), (await (await c.match(q)).arrayBuffer()).byteLength]); return out; }); const total = kept.reduce((a, k) => a + k[1], 0) / 1e6; console.log('     ' + label + ' kept on the phone: ' + kept.map(k => k[0] + ' ' + k[1]).join(', ') + ' = ' + total.toFixed(1) + ' MB');
          ok(label + ': what is kept is the size the warning said', kept.length === nfiles && Math.abs(total - sendMB) < 1.5, { n: kept.length, total });
          if (SAVE) { const all = await E(() => window.__chunks.map(c => c.wav)), dir = path.join(SAVE, label); fs.mkdirSync(dir, { recursive: true }); all.forEach((w, i) => fs.writeFileSync(path.join(dir, 'piper-' + i + '.wav'), Buffer.from(w))); fs.writeFileSync(path.join(dir, 'piper-texts.json'), JSON.stringify(await E(() => window.__texts), null, 1)); }
          const p0 = (await state()).page; await E(() => BabelVoice.control.next()); await page.waitForFunction(p => BabelVoice.control.state && BabelVoice.control.state.page === p + 1 && !BabelVoice.control.state.waiting, p0, { timeout: 120000 }); ok(label + ': next page: the voice goes on there', true);
          await E(() => BabelVoice.control.stop());
          // the second visit: his pick is on the phone, so Listen uses it, and fetches nothing
          await page.reload(); await page.waitForFunction(() => window.BabelFront && FP.ready && BabelVoice.control, null, { timeout: 90000 }); asked.length = 0; await open('stormfield', 'en'); await W(500);
          const t1 = Date.now(); await listen(); await page.waitForFunction(() => BabelVoice.control.state && !BabelVoice.control.state.waiting && BabelVoice.control.player.currentTime > 0, null, { timeout: 120000 });
          ok(label + ': second visit: Listen speaks with it, nothing is downloaded again', asked.length === 0 && (await state()).engine === real, { asked: asked.length, ms: Date.now() - t1 });
          // deleted: the next Listen is the phone's voice again, not a new download
          await E(() => BabelVoice.control.stop()); await E(async () => { await caches.delete('babel-voice-1'); }); await page.reload(); await page.waitForFunction(() => window.BabelFront && FP.ready && BabelVoice.control, null, { timeout: 90000 }); asked.length = 0; await open('stormfield', 'en'); await W(500); await listen(); await W(500);
          ok(label + ': files gone: Listen is the phone\'s voice again and fetches nothing', asked.length === 0 && (await state()).engine === 'phone', { asked, s: await state() }); await E(() => BabelVoice.control.stop());
        }
        await ctx.close();
      }
      if (measured.Piper && measured.Kitten) { console.log('     work per second of speech: Piper ' + measured.Piper.toFixed(2) + ', Kitten ' + measured.Kitten.toFixed(2)); ok('the light voice keeps up: under 0.8 s of work per second of speech here', measured.Kitten < 0.8, measured); }
    }
  }

  // ---------- no way to the files, and an app that has no voice at all (the Claude app's web view) ----------
  if (part('none')) {
    { asked.length = 0; const { ctx, page } = await phone(FAKE, true), h = helpers(page); await h.open('stormfield', 'en'); await h.listen(); await h.tap('.bv-voice'); await page.waitForSelector('.bv-pick button[data-v="kitten-f"]'); await h.tap('.bv-pick button[data-v="kitten-f"]'); await h.tap('.bv-pick button[data-v="yes"]');
      await page.waitForFunction(() => BabelVoice.control.state && BabelVoice.control.state.engine === 'phone', null, { timeout: 30000 }); const t = await page.locator('.bv-on .bv-st').innerText(); ok('a download that fails hands over to the phone\'s voice and says why', /did not start/.test(t) && /blocked/.test(t), t); await ctx.close(); }
    const { ctx, page } = await phone(NOVOICE, true), { W, tap, text, open, listen, pickShown, note } = helpers(page); await open('stormfield', 'en'); asked.length = 0; await listen(); await page.waitForSelector('.bv-pick button[data-v="cancel"]'); let r = await text('.bv-pick');
    ok('no built-in voice: it says so and offers the download, fetching nothing', /no voice of its own/.test(r) && /Kitten/.test(r) && !/own voice\b.*Nothing to download/s.test(r) && asked.length === 0, r.slice(0, 200)); if (SAVE) await page.screenshot({ path: path.join(SAVE, 'ui-none.png') });
    await tap('.bv-pick button[data-v="kitten-f"]'); await tap('.bv-pick button[data-v="yes"]'); await page.waitForFunction(() => !document.querySelector('.bv-note').classList.contains('hidden'), null, { timeout: 30000 }); r = await note();
    ok('and where the download is blocked too, it says where it does work', /No voice/.test(r) && /Chrome/.test(r), r); await ctx.close();
  }
  ok('no errors in the console', errors.length === 0, errors.slice(0, 5));
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAILED', e.stack || e.message); process.exit(1); });
