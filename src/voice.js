// =====================================================================
// Listen: any book read aloud (job: voice).   BabelVoice.attach(barElement, getPageText, opts)
// getPageText(n), n = 1..410, gives the text of that page. opts, all optional: page() the page on screen · turn(n) show page n · key() what is open (null = closed)
// · lang() 'en' | 'de' | 'is' | '' · title() · marks(n) [[from, to]] places of that page that are known to be real words (a found passage) · stopAfter(n) true = a choice waits on this page
// The phone's own voice (speechSynthesis) reads unless he asks for more: nothing is downloaded. Extra voices are downloaded only after a plain warning, and kept:
// Kitten (English, light: KittenTTS nano 0.8 int8 + phonemizer.js) and Piper (rhasspy/piper-voices + the piper phonemizer). Both run in a worker on ONNX Runtime.
// =====================================================================
const BabelVoice = (function () {
const CDN = {
  ort: 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/',
  espeak: 'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/',
  voices: 'https://huggingface.co/rhasspy/piper-voices/resolve/main/',   // main: the copies retrained in 2026, not the older ones under the tag v1.0.0
  ort2: 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/',     // for Kitten: 1.22 runs its 8-bit model about twice as slowly
  say: 'https://cdn.jsdelivr.net/npm/phonemizer@1.2.1/dist/',
  kitten: 'https://huggingface.co/KittenML/kitten-tts-nano-0.8-int8/resolve/84781d74e29ee25217551556398b42f80593a813/' };
const CACHE = 'babel-voice-1';
const ENGINES = {   // [name, address, bytes]
  piper: [['ortJs', CDN.ort + 'ort.wasm.min.js', 48327], ['ortMjs', CDN.ort + 'ort-wasm-simd-threaded.mjs', 20856], ['ortWasm', CDN.ort + 'ort-wasm-simd-threaded.wasm', 11210254],
    ['phJs', CDN.espeak + 'piper_phonemize.js', 120714], ['phWasm', CDN.espeak + 'piper_phonemize.wasm', 635212], ['phData', CDN.espeak + 'piper_phonemize.data', 18077249]],
  kitten: [['ortJs', CDN.ort2 + 'ort.wasm.min.js', 53796], ['ortMjs', CDN.ort2 + 'ort-wasm-simd-threaded.mjs', 24738], ['ortWasm', CDN.ort2 + 'ort-wasm-simd-threaded.wasm', 14848852], ['phJs', CDN.say + 'phonemizer.js', 1322380]] };
const piper = (id, lang, name, about, path, size) => ({ id, lang, name, about, kind: 'piper', memory: 500, files: [['model', CDN.voices + path + '.onnx', size], ['config', CDN.voices + path + '.onnx.json', 5000]] });
const kitten = (id, name, about, key) => ({ id, lang: 'en', name, about, kind: 'kitten', memory: 400, key, files: [['model', CDN.kitten + 'kitten_tts_nano_v0_8.onnx', 24400000], ['voices', CDN.kitten + 'voices.npz', 3280000]] });
const VOICES = [   // Piper: the licence is that of the recordings; each was trained from scratch or from a CC0 base (piper1-gpl docs/COMMERCIAL_USE.md, Icelandic: model cards). Kitten: Apache 2.0
  kitten('kitten-f', 'Kitten, a woman', 'Light English voice', 'expr-voice-2-f'), kitten('kitten-m', 'Kitten, a man', 'Light English voice', 'expr-voice-2-m'),
  piper('joe', 'en', 'Joe', 'English, a man', 'en/en_US/joe/medium/en_US-joe-medium', 63201294),
  piper('lj', 'en', 'LJ', 'English, a woman', 'en/en_US/ljspeech/medium/en_US-ljspeech-medium', 63200000),
  piper('thorsten', 'de', 'Thorsten', 'German, a man', 'de/de_DE/thorsten/medium/de_DE-thorsten-medium', 63200000),
  piper('salka', 'is', 'Salka', 'Icelandic, a woman', 'is/is_IS/salka/medium/is_IS-salka-medium', 76500000)];
const CREDITS = 'Kitten TTS nano by KittenML, Apache 2.0. Piper voices: Joe and Thorsten CC0, LJ public domain, Salka from Talr\u00f3mur (Reykjav\u00edk University), CC BY 4.0. Sounds of words: eSpeak NG, GPL 3.0, source at github.com/espeak-ng/espeak-ng (in Kitten\u2019s case through phonemizer.js). Both run on ONNX Runtime, MIT.';
const LANGS = { en: 'English', de: 'German', is: 'Icelandic' }, BCP = { en: 'en-US', de: 'de-DE', is: 'is-IS' };
const RATES = [1, 1.2, 1.5, 0.8];

// ---------- what on a page can be read ----------
// one token of a line: true = a word or a number, false = not, null = punctuation alone (counts neither way)
function wordish(t) {
  const c = t.replace(/^[("'\[\u00ab\u00bb\u2039\u203a\u201c\u201d\u2018\u2019\u201e\u201a_*$\u00a3\u20ac#-]+/, '').replace(/[)"'\]\u00ab\u00bb\u2039\u203a\u201c\u201d\u2018\u2019.,;:!?\u2026_*%\u2014\u2013-]+$/, '');
  if (!c) return null;
  if (/^\d{1,7}([.,:\/-]\d+)*(st|nd|rd|th|s)?$/i.test(c)) return true;
  if (c.length > 30 || !/^\p{L}+([-'\u2019.]\p{L}+)*$/u.test(c)) return false;
  if (c.length > 3 && !/[aeiouy\u00e0-\u00e6\u00e8-\u00ef\u00f2-\u00f6\u00f8-\u00fd\u0153]/i.test(c)) return false;
  return (c.match(/\p{Ll}\p{Lu}/gu) || []).length < 2;
}
// a paragraph: kept whole when nearly all of it is words; else only runs of four words or more (real words lying among random letters)
function sift(p) {
  const T = p.split(' ').filter(Boolean); let good = 0, all = 0;
  const F = T.map(t => { const w = t.split(/--+|[\u2014\u2013\u2026]|\.{3,}/).filter(Boolean).map(wordish).filter(x => x !== null); if (!w.length) return null; const ok = w.every(Boolean); all += t.length; if (ok) good += t.length; return ok; });
  if (!all) return { out: [], noise: false };
  if (good >= all * 0.7) return { out: [p], noise: false };
  const out = []; let run = [], n = 0, letters = 0;
  const shut = () => { if (n >= 4 && letters >= 12) out.push(run.join(' ')); run = []; n = 0; letters = 0; };
  T.forEach((t, i) => { if (F[i] === false) shut(); else { run.push(t); if (F[i]) { n++; letters += t.length; } } }); shut();
  return { out, noise: true };
}
// the paragraphs of a page. A page as it stands in the book is 3200 characters in rows of 80 that run on into each other; else empty lines part the paragraphs
function paragraphs(s) {
  if (s.length !== 3200 || s.indexOf('\n') >= 0) return s.split(/\n[ \t]*\n/).map(p => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const out = []; let cur = '';
  const shut = () => { const t = cur.replace(/\s+/g, ' ').trim(); if (t) out.push(t); cur = ''; };
  for (let i = 0; i < 3200; i += 80) { const row = s.slice(i, i + 80); if (!row.trim()) shut(); else { if (/^  /.test(row) && /  $/.test(cur)) shut(); cur += row; } } shut();
  return out;
}
// -> { paras: [string], noise: true when there are letters on the page but no words }
function readPage(raw, marks) {
  const s = String(raw == null ? '' : raw), out = []; let noise = false;
  const loose = part => { for (const p of paragraphs(part)) { const r = sift(p); out.push(...r.out); noise = noise || r.noise; } };
  const M = (marks || []).filter(m => m[1] > m[0] && m[1] > 0 && m[0] < s.length).sort((a, b) => a[0] - b[0]);
  if (!M.length) loose(s);
  else { const paged = s.length === 3200, part = (a, z) => paged ? ' '.repeat(a) + s.slice(a, z) + ' '.repeat(3200 - z) : s.slice(a, z); let at = 0;
    for (const [a0, z0] of M) { const a = Math.max(at, a0), z = Math.min(s.length, z0); if (z <= a) continue; if (a > at) loose(part(at, a)); const t = s.slice(a, z).replace(/\s+/g, ' ').trim(); if (t) out.push(t); at = z; }
    if (at < s.length) loose(part(at, s.length)); }
  const paras = out.map(p => p.replace(/(?:\.[ \u00a0]?){4,}/g, ', ').replace(/--+/g, ' \u2014 ').replace(/[*_#|^~\\<>{}\[\]=+`@]+/g, ' ').replace(/\s+/g, ' ').trim()).filter(p => /[\p{L}\p{N}]/u.test(p));
  return { paras, noise: noise && !paras.length };
}
const ABBR = /(?:^|[\s("'\u201c])(?:Mr|Mrs|Ms|Dr|St|Prof|Rev|Capt|Col|Gen|Lt|Sgt|No|Vol|vs|e\.g|i\.e|[A-Z])\.$/;
function sentences(p) { const out = []; for (const s of p.split(/(?<=[.!?\u2026]["'\u201d\u2019\u201c)\]]{0,3})\s+/)) { if (out.length && ABBR.test(out[out.length - 1])) out[out.length - 1] += ' ' + s; else out.push(s); } return out; }
function cut(s, max) { // a long sentence: at a comma or the like, else between two words
  if (s.length <= max) return [s];
  let at = -1; const re = /[;:,\u2014)]\s/g; let m; while ((m = re.exec(s)) && m.index < max) if (m.index > max * 0.35) at = m.index + 1;
  if (at < 0) at = s.lastIndexOf(' ', max); if (at < 1) at = max;
  return [s.slice(0, at).trim(), ...cut(s.slice(at).trim(), max)];
}
// pieces that are spoken one at a time. quick: short ones first (the voice starts sooner, and the next piece is ready before this one ends)
function chunks(paras, quick) {
  const out = [], max = () => quick && [90, 90, 140][out.length] || 200;
  for (const p of paras) { let cur = '';
    for (const s of sentences(p)) for (let more = s; more;) {
      const m = max(); if (cur && cur.length + 1 + more.length > m) { out.push(cur); cur = ''; continue; }
      const piece = cut(more, m)[0]; more = more.slice(piece.length).trim(); cur = cur ? cur + ' ' + piece : piece; }
    if (cur) out.push(cur); }
  return out.map(t => /[.!?\u2026:;,]["'\u201d\u2019\u201c)]*$/.test(t) ? t : t + '.');
}
function guessLang(t) {
  const w = ' ' + String(t).toLowerCase().replace(/[^\p{L}]+/gu, '  ') + ' ', n = L => L.split(' ').reduce((a, x) => a + w.split(' ' + x + ' ').length - 1, 0);
  const en = n('the and of to was is that it you he'), de = n('der das und ist nicht ich ein eine zu mit den sich auch'), ic = n('og a\u00f0 ad sem ekki \u00fea\u00f0 thad vi\u00f0 vid er um \u00e9g');
  return de > en && de > ic ? 'de' : ic > en && ic > de ? 'is' : 'en';
}
// eSpeak says "roman four" for IV and "eye" for the I of a chapter heading: those go to the voice as figures
const ROMAN = /^(?=[IVXL])(XL|L?X{0,3})(IX|IV|V?I{0,3})$/;
function spoken(p) {
  const n = r => [...r].reduce((a, c, i) => { const v = { I: 1, V: 5, X: 10, L: 50 }; return a + (v[c] < v[r[i + 1]] ? -v[c] : v[c]); }, 0);
  return p.replace(/\b(Chapter|CHAPTER|Book|BOOK|Part|PART|Canto|CANTO|Section|SECTION|Volume|Act|ACT|Scene|SCENE|Kapitel|Teil|Buch|Kafli) ([IVXL]+)\b/g, (m, w, r, at, all) => ROMAN.test(r) && (r !== 'I' || /^\s*([.:,;)\u2014]|$)/.test(all.slice(at + m.length))) ? w + ' ' + n(r) : m)
    .replace(/^([IVXL]+)\.?$/, (m, r) => ROMAN.test(r) ? n(r) + '.' : m)
    .replace(/(\p{Lu}\p{Ll}+) ([IVX]{2,})\b/gu, (m, w, r) => ROMAN.test(r) ? w + ' ' + n(r) : m);
}
// walks through the book from page `start`: next() gives { t, page, note? } or { end: 'text' | 'noise' | 'choice' }
function walker(get, opts, start) {
  let page = start, list = [], quick = true, noisy = 0, ended = null, last = start;
  const look = n => readPage(get(n), opts.marks ? opts.marks(n) : null);
  return function next() {
    while (!list.length) {
      if (ended) return ended;
      if (page > 410) return ended = { end: noisy ? 'noise' : 'text', page: last };
      const r = look(page);
      if (r.paras.length) {
        list = chunks(r.paras.map(spoken), quick).map(t => ({ t, page })); quick = false; last = page;
        if (noisy && list.length) list[0].note = (noisy === 1 ? 'Page ' + start + ' is' : noisy + ' pages are') + ' random letters. Reading page ' + page + '.';
        noisy = 0; if (opts.stopAfter && opts.stopAfter(page)) ended = { end: 'choice', page };
      } else if (r.noise) noisy++;
      page++;
    }
    return list.shift();
  };
}

// ---------- the downloaded voice: a worker (this function's own source) ----------
function voiceWorker() {
  let ph = null, said = '', session = null, model = '', cfg = null, style = null, kind = '';
  async function bytes(c, url, tick) {
    if (c) { const hit = await c.match(url); if (hit) { const b = new Uint8Array(await hit.arrayBuffer()); tick(b.length); return b; } }
    let r; try { r = await fetch(url); } catch (e) { throw new Error('the download was blocked or the connection dropped'); } if (!r.ok) throw new Error('the download failed (' + r.status + ')');
    const rd = r.body.getReader(), parts = []; let n = 0; for (;;) { const q = await rd.read(); if (q.done) break; parts.push(q.value); n += q.value.length; tick(n); }
    const b = new Uint8Array(n); let o = 0; for (const p of parts) { b.set(p, o); o += p.length; }
    if (c) try { await c.put(url, new Response(b)); } catch (e) { }   // a full phone: it still speaks, but downloads again next time
    return b;
  }
  const link = (b, type) => URL.createObjectURL(new Blob([b], { type }));
  // voices.npz is a zip of numpy arrays: one table of 256 numbers per voice, a row for each length of text
  async function npz(b, key) {
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength); let e = b.length - 22; while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('the voice file is broken');
    let at = d.getUint32(e + 16, true); const want = key + '.npy';
    for (let i = d.getUint16(e + 10, true); i > 0; i--) {
      const how = d.getUint16(at + 10, true), size = d.getUint32(at + 20, true), n = d.getUint16(at + 28, true), skip = d.getUint16(at + 30, true) + d.getUint16(at + 32, true), local = d.getUint32(at + 42, true);
      if (new TextDecoder().decode(b.subarray(at + 46, at + 46 + n)) === want) {
        const from = local + 30 + d.getUint16(local + 26, true) + d.getUint16(local + 28, true); let a = b.slice(from, from + size);
        if (how === 8) a = new Uint8Array(await new Response(new Response(a).body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
        const v = new DataView(a.buffer), head = a[6] > 1 ? 12 + v.getUint32(8, true) : 10 + v.getUint16(8, true);
        if (!/'<f4'/.test(new TextDecoder().decode(a.subarray(8, head)))) throw new Error('the voice file is not the expected kind');
        return new Float32Array(a.slice(head).buffer);
      }
      at += 46 + n + skip;
    }
    throw new Error('the voice is not in the voice file');
  }
  async function load(m) {
    let c = null; try { c = await caches.open(m.cache); } catch (e) { }
    const wanted = m.voice.files.find(f => f[0] === 'model')[1];
    const files = (kind ? [] : m.engine).concat(m.voice.files.filter(f => !(f[0] === 'model' && session && model === wanted)));
    const total = files.reduce((a, f) => a + f[2], 0), F = {}; let done = 0, told = 0;
    for (const [k, url, size] of files) { F[k] = await bytes(c, url, n => { const now = Date.now(); if (now - told > 150) { told = now; postMessage({ progress: true, got: done + Math.min(n, size), total }); } }); done += size; }
    postMessage({ progress: true, got: total, total, starting: true });
    if (!kind) {
      importScripts(link(F.ortJs, 'text/javascript')); ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
      ort.env.wasm.wasmPaths = { mjs: link(F.ortMjs, 'text/javascript'), wasm: link(F.ortWasm, 'application/wasm') };
      if (m.kind === 'piper') {
        importScripts(link(F.phJs, 'text/javascript'));
        ph = await createPiperPhonemize({ wasmBinary: F.phWasm.buffer, getPreloadedPackage: () => F.phData.buffer, locateFile: u => u, print: s => { said = s; }, printErr: () => { } });
      } else ph = (await import(link(F.phJs, 'text/javascript'))).phonemize;
      kind = m.kind;
    }
    const broken = async (name, e) => { const f = m.voice.files.find(f => f[0] === name); if (c && f) await c.delete(f[1]); throw e; };   // a broken file is not kept
    try { if (kind === 'piper') cfg = JSON.parse(new TextDecoder().decode(F.config)); else style = await npz(F.voices, m.voice.key); } catch (e) { await broken(kind === 'piper' ? 'config' : 'voices', e); }
    if (F.model) {
      if (session) { try { await session.release(); } catch (e) { } session = null; }
      try { session = await ort.InferenceSession.create(F.model, { executionProviders: ['wasm'] }); } catch (e) { await broken('model', e); }
      model = wanted;
    }
    return { threads: ort.env.wasm.numThreads };
  }
  function wav(a, rate) { // 16-bit mono, as loud as it goes, with a short breath after it
    let max = 0.01; for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v > max) max = v; }
    const n = a.length + Math.round(rate * 0.12), b = new ArrayBuffer(44 + n * 2), d = new DataView(b), s = (o, t) => { for (let i = 0; i < t.length; i++) d.setUint8(o + i, t.charCodeAt(i)); };
    s(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); s(36, 'data'); d.setUint32(40, n * 2, true);
    const out = new Int16Array(b, 44, n), k = 32767 * 0.95 / max; for (let i = 0; i < a.length; i++) out[i] = a[i] * k; return b;
  }
  // Piper: phoneme numbers from its own phonemizer
  async function sayPiper(text) {
    said = ''; ph.callMain(['-l', cfg.espeak.voice, '--input', JSON.stringify([{ text }]), '--espeak_data', '/espeak-ng-data']);
    const ids = JSON.parse(said).phoneme_ids, i = cfg.inference;
    const feeds = { input: new ort.Tensor('int64', BigInt64Array.from(ids, x => BigInt(x)), [1, ids.length]), input_lengths: new ort.Tensor('int64', BigInt64Array.of(BigInt(ids.length)), [1]), scales: new ort.Tensor('float32', Float32Array.of(i.noise_scale, i.length_scale, i.noise_w), [3]) };
    if (session.inputNames.indexOf('sid') >= 0) feeds.sid = new ort.Tensor('int64', BigInt64Array.of(0n), [1]);
    return { audio: (await session.run(feeds))[session.outputNames[0]].data, rate: cfg.audio.sample_rate };
  }
  // Kitten: the sounds of the words (eSpeak's IPA) with the punctuation left where it was, one number per sign, 0 at both ends and 10 before the last
  const SYM = '$;:,.!?\u00a1\u00bf\u2014\u2026"\u00ab\u00bb"" ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz' + "\u0251\u0250\u0252\u00e6\u0253\u0299\u03b2\u0254\u0255\u00e7\u0257\u0256\u00f0\u02a4\u0259\u0258\u025a\u025b\u025c\u025d\u025e\u025f\u0284\u0261\u0260\u0262\u029b\u0266\u0267\u0127\u0265\u029c\u0268\u026a\u029d\u026d\u026c\u026b\u026e\u029f\u0271\u026f\u0270\u014b\u0273\u0272\u0274\u00f8\u0275\u0278\u03b8\u0153\u0276\u0298\u0279\u027a\u027e\u027b\u0280\u0281\u027d\u0282\u0283\u0288\u02a7\u0289\u028a\u028b\u2c71\u028c\u0263\u0264\u028d\u03c7\u028e\u028f\u0291\u0290\u0292\u0294\u02a1\u0295\u02a2\u01c0\u01c1\u01c2\u01c3\u02c8\u02cc\u02d0\u02d1\u02bc\u02b4\u02b0\u02b1\u02b2\u02b7\u02e0\u02e4\u02de\u2193\u2191\u2192\u2197\u2198'\u0329'\u1d7b";
  const ID = new Map([...SYM].map((c, i) => [c, i]));
  async function sayKitten(text) {
    const parts = text.replace(/\b(Mr|Mrs|Ms|Dr|St|Prof|Rev|Capt|Col|Gen|Lt|Sgt)\./g, '$1').split(/((?:[.,;:!?\u2026]+(?!\d)|[\u2014\u00a1\u00bf"\u00ab\u00bb\u201c\u201d()])+)/);
    let out = ''; for (let i = 0; i < parts.length; i += 2) { const w = parts[i].trim(); if (w) out += (out ? ' ' : '') + (await ph(w, 'en-us')).join(' '); if (parts[i + 1]) out += parts[i + 1]; }
    const ids = [0, ...[...(out.match(/[\p{L}\p{N}_]+|[^\p{L}\p{N}_\s]/gu) || []).join(' ')].map(c => ID.get(c)).filter(x => x !== undefined), 10, 0];
    const half = text.lastIndexOf(' ', text.length >> 1);
    if (ids.length > 400 && half > 0) { const a = await sayKitten(text.slice(0, half)), z = await sayKitten(text.slice(half + 1)), q = new Float32Array(a.audio.length + z.audio.length); q.set(a.audio); q.set(z.audio, a.audio.length); return { audio: q, rate: a.rate }; }
    const row = Math.min(text.length, style.length / 256 - 1);
    const r = await session.run({ input_ids: new ort.Tensor('int64', BigInt64Array.from(ids, x => BigInt(x)), [1, ids.length]), style: new ort.Tensor('float32', style.slice(row * 256, row * 256 + 256), [1, 256]), speed: new ort.Tensor('float32', Float32Array.of(1), [1]) });
    const a = r[session.outputNames[0]].data; return { audio: a.subarray(0, Math.max(0, a.length - 5000)), rate: 24000 };   // the model ends every piece with a noise; its maker cuts it off the same way
  }
  async function say(m) {
    const t0 = Date.now(), q = kind === 'piper' ? await sayPiper(m.text) : await sayKitten(m.text);
    return { buf: wav(q.audio, q.rate), secs: q.audio.length / q.rate, ms: Date.now() - t0 };
  }
  onmessage = async e => { const m = e.data; try { const r = await (m.t === 'load' ? load(m) : say(m)); postMessage(Object.assign({ id: m.id }, r), r.buf ? [r.buf] : []); } catch (err) { postMessage({ id: m.id, error: String(err && err.message || err).slice(0, 200) }); } };
}

let W = null, rest = 0;   // W: { worker, asks: Map, voice: id that is ready, onProgress, chain }. rest: lets the worker go, and its memory, a while after the last word
const stats = { loadMs: 0, secs: 0, ms: 0, made: 0, threads: 1 };
function theWorker(kind) {   // one kind of voice at a time: each brings its own runtime
  if (W && W.kind !== kind) workerDown();
  if (W) return W;
  const url = URL.createObjectURL(new Blob(['(' + voiceWorker.toString() + ')()'], { type: 'text/javascript' })), w = { kind, worker: new Worker(url), asks: new Map(), voice: '', n: 0, chain: Promise.resolve() };
  w.worker.onmessage = e => { const m = e.data; if (m.progress) { if (w.onProgress) w.onProgress(m); return; } const a = w.asks.get(m.id); if (!a) return; w.asks.delete(m.id); if (m.error) a[1](new Error(m.error)); else a[0](m); };
  w.worker.onerror = e => { const err = new Error(e.message || 'the voice stopped (the phone may be short of memory)'); for (const a of w.asks.values()) a[1](err); w.asks.clear(); workerDown(); };
  return W = w;
}
function workerDown() { if (!W) return; W.worker.terminate(); for (const a of W.asks.values()) a[1](new Error('stopped')); W = null; }
const ask = (w, msg) => new Promise((ok, no) => { const id = ++w.n; w.asks.set(id, [ok, no]); w.worker.postMessage(Object.assign({ id }, msg)); });
async function loadVoice(v, onProgress) {
  const w = theWorker(v.kind); if (w.voice === v.id) return; const t0 = Date.now(); w.onProgress = onProgress;
  const r = await ask(w, { t: 'load', kind: v.kind, cache: CACHE, engine: ENGINES[v.kind], voice: { files: v.files, key: v.key } }); w.voice = v.id; w.onProgress = null; stats.loadMs = Date.now() - t0; stats.threads = r.threads; stats.secs = stats.ms = stats.made = 0;
}
// what is already on the phone
async function onPhone() {
  const have = { engine: {}, voices: {}, urls: new Set() };
  try { if (window.caches && await caches.has(CACHE)) have.urls = new Set((await (await caches.open(CACHE)).keys()).map(q => q.url)); } catch (e) { }
  for (const k in ENGINES) have.engine[k] = ENGINES[k].every(f => have.urls.has(f[1])); for (const v of VOICES) have.voices[v.id] = v.files.every(f => have.urls.has(f[1]));
  return have;
}
const ready = (v, have) => have.engine[v.kind] && have.voices[v.id];
const toFetch = (v, have) => ENGINES[v.kind].concat(v.files).reduce((a, f) => a + (have.urls.has(f[1]) ? 0 : f[2]), 0);
const mb = n => Math.round(n / 1e6);
const syn = () => window.speechSynthesis && window.SpeechSynthesisUtterance ? window.speechSynthesis : null;
// can the phone itself read this language? A list that is still empty is given the benefit of the doubt: if nothing starts, he is told
function phoneCan(lang) { const y = syn(); if (!y) return 'none'; const all = y.getVoices(); return all.length && !all.some(v => v.lang.toLowerCase().replace('_', '-').indexOf(lang) === 0) ? 'lang' : 'ok'; }

// ---------- the row in the reader ----------
const CSS = `.bv{flex:1 1 100%;position:relative;display:flex;align-items:center;justify-content:center;min-width:0;height:47px;border-bottom:1px solid rgba(201,160,99,.28);font-family:var(--cond,sans-serif);color:var(--ivory,#f4eedf);white-space:nowrap}
.bv.idle{height:0;border:0}
.bv .hidden{display:none!important}
.bv-air>:not(.bv):not(#rVols){display:none!important}
.bv .bv-note{position:absolute;z-index:7;left:8px;right:8px;bottom:calc(100% + 6px);white-space:normal;text-align:center;font-size:14px;line-height:1.35;background:#181615;border:1px solid rgba(201,160,99,.55);border-radius:6px;padding:8px 12px}
.bv .bv-row{display:flex;align-items:center;width:100%;min-width:0;justify-content:center}
.bv :is(#bvx,.bv-row) button{min-width:44px;min-height:44px;padding:0 9px;font-size:15px;flex:none}
.bv svg{width:20px;height:20px;fill:currentColor;flex:none}
.bv .bv-st{flex:1 1 0;min-width:0;white-space:normal;overflow:hidden;font-size:13px;line-height:1.25;max-height:34px;color:var(--ivory2,#cbc1ab);padding:0 4px;text-align:left}
.bv progress{position:absolute;left:8px;right:8px;bottom:1px;width:auto;height:4px}
.bv-pick{position:absolute;z-index:8;left:0;right:0;bottom:100%;max-height:min(62vh,430px);overflow:auto;white-space:normal;background:#181615;border:1px solid rgba(201,160,99,.55);border-radius:8px 8px 0 0;box-shadow:0 -6px 24px rgba(0,0,0,.55);padding:8px 8px 10px;text-align:left;overscroll-behavior:contain}
.bv :is(#bvx,.bv-pick) button{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:2px;width:100%;min-height:50px;margin:0 0 6px;padding:6px 12px;border:1px solid rgba(201,160,99,.45);border-radius:4px;text-align:left;white-space:normal;color:var(--ivory,#f4eedf);background:none}
.bv :is(#bvx,.bv-pick) button:disabled{opacity:.45}
.bv .bv-pick button b{font-size:16px;font-weight:500}.bv .bv-pick button span{font-size:13px;color:var(--ivory2,#cbc1ab)}
.bv .bv-pick p{margin:4px 2px 8px;font-size:13px;line-height:1.4;color:var(--ivory2,#cbc1ab)}.bv .bv-pick .bv-cr{font-size:12px}
`;
const ICON = { play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>', pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 5h4v14h-4zM13.5 5h4v14h-4z"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5v14l10-7zM16 5h3v14h-3z"/></svg>', stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 5 12 10.5 17.5 5 19 6.5 13.5 12l5.5 5.5-1.5 1.5-5.500-5.500L6.500 19 5 17.500 10.500 12 5 6.500z"/></svg>' };
const store = { get() { try { return JSON.parse(localStorage.getItem('babel.look2.voice')) || {}; } catch (e) { return {}; } }, set(o) { try { localStorage.setItem('babel.look2.voice', JSON.stringify(o)); } catch (e) { } } };
const volume = () => (window.BabelSound ? window.BabelSound.level('voice') : 1);
function silence() { // a tenth of a second of nothing: played at the tap, so that the phone lets this player speak later
  const n = 800, b = new ArrayBuffer(44 + n), d = new DataView(b), s = (o, t) => { for (let i = 0; i < t.length; i++) d.setUint8(o + i, t.charCodeAt(i)); };
  s(0, 'RIFF'); d.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 8000, true); d.setUint32(28, 8000, true); d.setUint16(32, 1, true); d.setUint16(34, 8, true); s(36, 'data'); d.setUint32(40, n, true); new Uint8Array(b, 44).fill(128);
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
}

function attach(bar, getPageText, opts) {
  opts = opts || {};
  if (!document.getElementById('bvCss')) { const s = document.createElement('style'); s.id = 'bvCss'; s.textContent = CSS; document.head.appendChild(s); }
  const box = document.createElement('div'); box.className = 'bv'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Listen');
  box.classList.add('idle');
  box.innerHTML = `<div class="bv-row bv-on hidden"><button type="button" class="bv-pp" aria-label="Pause">${ICON.pause}</button><button type="button" class="bv-next" aria-label="Next page">${ICON.next}</button><span class="bv-st" role="status"></span><button type="button" class="bv-rate" aria-label="Speed"></button><button type="button" class="bv-voice">Voice</button><button type="button" class="bv-x" aria-label="Stop listening">${ICON.stop}</button></div>
<progress class="hidden" max="1" value="0" aria-label="Downloading the voice"></progress><div class="bv-note hidden" role="status"></div><div class="bv-pick hidden" role="dialog" aria-label="Choose a voice"></div>`;
  bar.prepend(box);
  // the button that starts it lives in the reader's More sheet, so that the bar stays one line
  const go = document.createElement('button'); go.type = 'button'; go.className = 'bv-go'; go.id = 'mListen'; go.innerHTML = '<b>Listen</b><span>Have it read aloud from this page on.</span>';
  const menu = opts.menu && opts.menu(); if (menu) menu.prepend(go); else box.prepend(go);
  const q = s => box.querySelector(s), on = q('.bv-on'), pick = q('.bv-pick'), noteBox = q('.bv-note'), bar1 = q('progress'), player = new Audio(); let S = null, blobUrl = '', watch = 0, idleNote = 0, quiet = '';
  const say = (el, t) => { const s = el.querySelector('.bv-st'); if (s.textContent !== t) s.textContent = t; };
  const rate = () => { const r = store.get().rate; return RATES.indexOf(r) >= 0 ? r : 1; };
  function paint() {
    bar.classList.toggle('bv-air', !!S); box.classList.toggle('idle', !S); on.classList.toggle('hidden', !S); if (!S) return; noteBox.classList.add('hidden');
    const pp = q('.bv-pp'), stopped = S.paused || S.state === 'load'; pp.innerHTML = S.paused ? ICON.play : ICON.pause; pp.setAttribute('aria-label', S.paused ? 'Play' : 'Pause'); pp.disabled = S.state === 'load'; q('.bv-next').disabled = S.state === 'load'; q('.bv-rate').textContent = rate() + '\u00d7';
    say(on, S.state === 'load' ? S.loading || 'Starting the voice\u2026' : S.note && Date.now() - S.noteAt < 6000 ? S.note : S.paused ? 'Paused, page ' + S.page : S.waiting && !stopped ? 'Making the voice\u2026' : S.slow ? 'Page ' + S.page + '. This phone is slow: expect pauses.' : 'Page ' + S.page);
    if (navigator.mediaSession) try { navigator.mediaSession.playbackState = S.paused ? 'paused' : 'playing'; } catch (e) { }
  }
  const note = t => { if (S) { S.note = t; S.noteAt = Date.now(); paint(); } };
  function tell(t, ms) { noteBox.textContent = t; noteBox.classList.toggle('hidden', !t); clearTimeout(idleNote); if (t) idleNote = setTimeout(() => tell(''), ms || 6000); }
  function hush() { player.onended = player.onerror = null; player.pause(); if (blobUrl) URL.revokeObjectURL(blobUrl); blobUrl = ''; const y = syn(); if (y) y.cancel(); }
  function stop(why) {
    if (S && S.state === 'load') workerDown();
    S = null; hush(); clearInterval(watch); watch = 0; bar1.classList.add('hidden'); paint(); tell(why || '', 8000);
    clearTimeout(rest); rest = setTimeout(() => { if (!S) workerDown(); }, 180000);
  }
  const closed = () => S && opts.key && opts.key() !== S.key;
  const END = { text: 'The end of the text.', noise: 'No words from here on: these pages are random letters.', choice: 'Choose a page, then press Listen.' };
  const hereIs = () => { try { return Math.max(1, Math.min(410, (opts.page ? opts.page() : 1) | 0 || 1)); } catch (e) { return 1; } };

  // ----- playing -----
  function begin(engine, voice, lang, from) {
    clearTimeout(rest); hush(); if (S && S.state === 'load') workerDown();
    const s = S = { engine, voice, lang, key: opts.key ? opts.key() : null, page: from, from, shown: 0, queue: [], paused: false, waiting: true, state: 'play', note: '', noteAt: 0, cur: null, tick: 0, behind: 0 };
    s.next = walker(getPageText, opts, from);
    clearInterval(watch); watch = setInterval(() => { if (closed()) stop(); else paint(); }, 500);
    if (navigator.mediaSession) try { navigator.mediaSession.metadata = new MediaMetadata({ title: opts.title ? opts.title() : 'A book', artist: 'Library of Babel' }); for (const [a, f] of [['play', () => pause(false)], ['pause', () => pause(true)], ['nexttrack', nextPage], ['stop', () => stop()]]) navigator.mediaSession.setActionHandler(a, f); } catch (e) { }
    paint();
    if (engine === 'phone') step(s); else start(s, voice);   // engine: 'phone', or the kind of a downloaded voice
  }
  async function start(s, v) {
    s.state = 'load'; paint();
    try {
      await loadVoice(v, p => { if (S !== s) return; bar1.classList.remove('hidden'); bar1.value = p.got / p.total; s.loading = p.starting ? 'Starting the voice\u2026' : 'Getting the voice: ' + mb(p.got) + ' of ' + mb(p.total) + ' MB'; paint(); });
    } catch (e) { if (S !== s) return; bar1.classList.add('hidden'); workerDown(); return fail(s, e); }
    if (S !== s) return; bar1.classList.add('hidden'); s.state = 'play'; paint(); step(s);
  }
  // the downloaded voice did not work: the phone's own, if there is one
  function fail(s, e) {
    const why = String(e && e.message || e);
    if (s.engine !== 'phone' && phoneCan(s.lang) === 'ok') { const at = s.page; begin('phone', null, s.lang, at); note('The downloaded voice did not start (' + why + '). This is the phone\u2019s voice.'); }
    else stop('No voice: ' + why + '.' + (/blocked/.test(why) ? ' This app may not allow the download. Open the library from your own link in Chrome.' : ''));
  }
  // one piece is made ahead of the one that is heard, one after another
  function fill(s) {
    while (s.queue.length < 3) {
      const c = s.next(); s.queue.push(c); if (c.end) return;
      if (s.engine !== 'phone') { const w = theWorker(s.engine); c.audio = w.chain = w.chain.catch(() => { }).then(() => S === s ? ask(w, { t: 'say', text: c.t }) : null); c.audio.then(a => { if (!a) return; stats.secs += a.secs; stats.ms += a.ms; stats.made++; if (S === s && stats.made > 2) s.slow = stats.ms / 1000 > stats.secs / rate() * 0.95; }, () => { }); }
    }
  }
  async function step(s) {
    if (S !== s) return; if (closed()) return stop();
    let c; try { fill(s); c = s.queue.shift(); } catch (e) { return stop('This page cannot be read: ' + (e.message || e) + '.'); }
    if (c.end) return stop(c.end === 'noise' && c.page === s.from && !s.cur ? 'These pages are random letters. There are no words to read.' : END[c.end]);
    s.cur = c; s.waiting = true; if (c.note) note(c.note); paint();
    let a = null;
    if (s.engine !== 'phone') { try { a = await c.audio; } catch (e) { if (S === s) fail(s, e); return; } if (S !== s || !a) return; fill(s); }
    if (c.page !== s.page || !s.tick) { s.tick = 1; s.page = c.page; if (opts.turn && c.page !== hereIs()) try { opts.turn(c.page); } catch (e) { } }
    s.ready = a; if (s.engine === 'phone') speak(s, c); else play(s, a); paint();
  }
  function play(s, a) {
    if (blobUrl) URL.revokeObjectURL(blobUrl); blobUrl = URL.createObjectURL(new Blob([a.buf], { type: 'audio/wav' })); player.src = blobUrl; player.volume = volume(); player.defaultPlaybackRate = player.playbackRate = rate();
    player.onended = () => step(s); player.onerror = () => { if (S === s) stop('The phone could not play the sound.'); };
    s.waiting = false; if (!s.paused) player.play().catch(e => { if (S === s && !s.paused && e.name === 'NotAllowedError') { s.paused = true; s.shown = hereIs(); note('Press play to start.'); } });
  }
  function speak(s, c) {
    const y = syn(); if (s.paused) return; const u = new SpeechSynthesisUtterance(c.t); let began = false;
    u.lang = BCP[s.lang] || 'en-US'; u.rate = rate(); u.volume = volume(); s.vol = u.volume; const all = y.getVoices(), mine = all.filter(v => v.lang.toLowerCase().replace('_', '-').indexOf(s.lang) === 0); if (mine.length) u.voice = mine.find(v => v.localService && v.default) || mine.find(v => v.localService) || mine[0];
    else if (all.length && s.lang !== 'en') note('This phone has no ' + LANGS[s.lang] + ' voice.');
    s.utter = u; u.onstart = () => { began = true; s.waiting = false; paint(); }; u.onend = () => { if (S === s && s.utter === u) { began = true; step(s); } };
    const mute = why => { const lg = s.lang, at = s.page; stop(); choose(lg, at, why); };   // the phone cannot after all: say so and offer the extra voices
    u.onerror = e => { if (S === s && s.utter === u && !/cancel|interrupt/.test(e.error || '')) mute('The phone\u2019s voice failed (' + (e.error || 'unknown') + ').'); };
    y.cancel(); y.speak(u);
    setTimeout(() => { if (S === s && s.utter === u && !began && !s.paused && !y.speaking) mute('The phone\u2019s voice did not start.'); }, 6000);
  }
  function pause(v) {
    const s = S; if (!s || s.state === 'load') return; if (v == null) v = !s.paused; if (v === s.paused) return;
    if (!v && opts.page && hereIs() !== s.shown) return begin(s.engine, s.voice, s.lang, hereIs());   // he turned the pages meanwhile: read what is shown
    if (v) s.shown = hereIs();
    s.paused = v;
    if (s.engine === 'phone') { const y = syn(); s.utter = null; y.cancel(); if (!v && s.cur) speak(s, s.cur); }   // Android has no real pause: the sentence starts again
    else if (v) player.pause(); else if (!s.waiting) player.play().catch(() => { });
    paint();
  }
  function nextPage() {
    const s = S; if (!s || s.state === 'load') return; if (s.page >= 410) return stop(END.text);
    begin(s.engine, s.voice, s.lang, s.page + 1);
  }

  // ----- choosing a voice -----
  function shut() { pick.classList.add('hidden'); }
  // why: the reason the phone's own voice will not do, when it will not
  async function choose(lang, from, why) {
    tell(''); pick.classList.remove('hidden'); pick.innerHTML = '<p>One moment\u2026</p>';
    const have = await onPhone(); if (pick.classList.contains('hidden')) return;
    const can = !!window.Worker && !!window.WebAssembly;
    const row = v => `<button type="button" data-v="${v.id}"${can ? '' : ' disabled'}><b>${v.name}</b><span>${v.about}. ${ready(v, have) ? 'On this phone' : mb(toFetch(v, have)) + ' MB to download'}</span></button>`;
    const mine = VOICES.filter(v => v.lang === lang), other = VOICES.filter(v => v.lang !== lang);
    const list = () => {
      pick.innerHTML = (why ? `<p><b>${why}</b> A voice can be downloaded instead. Nothing is fetched until you say yes.</p>` : '<p>Who shall read it?</p>')
        + (!why && syn() ? '<button type="button" data-v="phone"><b>The phone\u2019s own voice</b><span>Nothing to download.</span></button>' : '')
        + (why ? '' : '<p>Extra voices, downloaded once:</p>') + mine.map(row).join('')
        + '<button type="button" data-v="other"><span>Voices for other languages</span></button><div class="hidden">' + other.map(row).join('') + '</div>'
        + (stats.made ? `<p>On this phone: ${(stats.ms / 1000 / stats.secs).toFixed(2)} seconds of work for 1 second of speech (under 1 keeps up).</p>` : '')
        + (have.urls.size ? '<button type="button" data-v="delete"><span>Delete the downloaded voices from this phone</span></button>' : '')
        + `<p class="bv-cr">${CREDITS}</p><button type="button" data-v="cancel"><b>Cancel</b></button>`;
      pick.scrollTop = 0;
    };
    const warn = v => {
      const size = mb(toFetch(v, have));
      pick.innerHTML = `<p><b>Download ${v.name}?</b></p><p>This fetches <b>${size} MB</b>, once, and keeps it on this phone. On mobile data it uses your data.</p>`
        + `<p>While it reads it needs about <b>${v.memory} MB of memory</b>. An older phone may close the page.</p><p>It may be slow, with pauses. It can make the phone warm and uses battery.</p>`
        + `<button type="button" data-v="yes" data-id="${v.id}"><b>Download ${size} MB</b></button><button type="button" data-v="back"><b>Cancel</b></button>`;
      pick.scrollTop = 0;
    };
    const use = v => { const c = store.get(), lg = v ? v.lang : lang; c[lg] = v ? v.id : 'phone'; store.set(c); shut(); unlock(); begin(v ? v.kind : 'phone', v, lg, from); };
    pick.onclick = async e => {
      const b = e.target.closest('button[data-v]'); if (!b) return; const id = b.dataset.v, v = VOICES.find(x => x.id === (b.dataset.id || id));
      if (id === 'cancel') shut();
      else if (id === 'back') list();
      else if (id === 'other') b.nextElementSibling.classList.toggle('hidden');
      else if (id === 'delete') { stop(); workerDown(); try { await caches.delete(CACHE); } catch (err) { } shut(); tell('The voices are deleted from this phone.'); }
      else if (id === 'phone') use(null);
      else if (v) { if (id === 'yes' || ready(v, have)) use(v); else warn(v); }
    };
    list();
  }
  function unlock() { player.onended = player.onerror = null; if (!quiet) quiet = silence(); player.src = quiet; player.play().catch(() => { }); const y = syn(); if (y) y.getVoices(); }
  function langOf(n) {
    const l = opts.lang ? String(opts.lang() || '').slice(0, 2) : ''; if (LANGS[l]) return l;
    for (let p = n; p <= Math.min(410, n + 5); p++) { const r = readPage(getPageText(p), opts.marks ? opts.marks(p) : null); if (r.paras.length) return guessLang(r.paras.join(' ')); } return 'en';
  }
  // Listen: the phone's own voice, unless he has picked a downloaded one and it is still on the phone. Nothing is ever fetched from here
  async function listen(from) {
    if (!pick.classList.contains('hidden')) { shut(); return; }
    if (S) return;
    unlock(); tell(''); from = from || hereIs();
    let lang; try { lang = langOf(from); } catch (e) { return tell('This page cannot be read.'); }
    // nothing to read from here on: say so before anything else
    const first = walker(getPageText, { marks: opts.marks }, from)(); if (first.end) return tell(first.end === 'noise' ? 'These pages are random letters. There are no words to read.' : 'There are no words from this page on.', 8000);
    const v = VOICES.find(x => x.id === store.get()[lang] && x.lang === lang);
    if (v && (W && W.voice === v.id || ready(v, await onPhone()))) return begin(v.kind, v, lang, from);
    const phone = phoneCan(lang); if (phone === 'ok') return begin('phone', null, lang, from);
    choose(lang, from, phone === 'none' ? 'This browser has no voice of its own.' : 'This phone has no ' + LANGS[lang] + ' voice.');
  }
  const sheet = bar.closest('.sheet'); if (sheet) new MutationObserver(() => { if (sheet.classList.contains('hidden')) { shut(); tell(''); } }).observe(sheet, { attributes: true, attributeFilter: ['class'] });
  go.onclick = () => { if (opts.shutMenu) opts.shutMenu(); listen(); };
  if (syn()) syn().getVoices();   // some phones only start loading the list when first asked
  q('.bv-pp').onclick = () => { if (S && S.paused && S.engine !== 'phone' && S.waiting) unlock(); pause(); };
  q('.bv-next').onclick = nextPage;
  q('.bv-x').onclick = () => stop();
  q('.bv-rate').onclick = () => { const c = store.get(); c.rate = RATES[(RATES.indexOf(rate()) + 1) % RATES.length]; store.set(c); player.defaultPlaybackRate = player.playbackRate = c.rate; if (S && S.engine === 'phone' && !S.paused && S.cur) speak(S, S.cur); paint(); };
  q('.bv-voice').onclick = () => { if (!S) return; const at = S.page, lang = S.lang; stop(); choose(lang, at); };
  addEventListener('pagehide', () => stop());
  // a new level: the downloaded voice takes it as it plays; the phone's own only with its next words, so the sentence starts again
  let again = 0; addEventListener('babel-volume', () => { player.volume = volume(); clearTimeout(again); again = setTimeout(() => { const s = S; if (s && s.engine === 'phone' && !s.paused && s.cur && s.vol !== volume()) { s.utter = null; syn().cancel(); speak(s, s.cur); } }, 300); });
  return { stop, listen, pause, next: nextPage, player, el: box, get state() { return S ? { page: S.page, paused: S.paused, engine: S.engine, voice: S.voice && S.voice.id, waiting: S.waiting, loading: S.state === 'load' } : null; } };
}

// ---------- the reader of the library (books.js calls attach with these) ----------
// page n of the open book. A book of the front page: its real letters, as the reading view shows them; any other: the page as it stands
function bookText(n) {
  const b = st.book; if (!b) return ''; const p = n - 1;
  if (!b.fb) return BM.textOf(b.content, p * BM.PAGE, n * BM.PAGE);
  const B = b.fb; if (p === 0 && B.first > 0) return B.title + '.\n\n' + (B.by ? 'By ' + B.by + '.' : '');
  const F = flowMake(B), i = F.pages.findIndex(x => x.p === p); if (i < 0) return '';
  const a = F.pages[i], z = F.pages[i + 1], out = [];
  for (let k = a.b; k <= (z ? z.b : F.blocks.length - 1); k++) { const x = F.blocks[k]; if (x.toc || x.k === 'b') continue; const t = x.t.slice(k === a.b ? a.c : 0, z && k === z.b ? z.c : x.t.length); if (t.trim()) out.push(SCRIPTS.text(t)); }
  return out.join('\n\n');
}
const bookOpts = {
  menu: () => { const m = $('rMore'); return m && m.querySelector('.sh-body'); },
  shutMenu: () => { if (navStack[navStack.length - 1] === 'rMore') goBack(); },
  page: () => st.book ? readerPage(st.book) + 1 : 1,
  turn: n => { const b = st.book; if (!b) return; if (RV.on && RV.b === b) flowPage(n - 1); else showPage(n - 1, true); },
  key: () => st.book,
  lang: () => st.book && st.book.fb ? st.book.fb.lang : '',
  title: () => { const b = st.book; return b ? b.name || b.fb && b.fb.title || 'A book of the library' : ''; },
  marks: n => { const b = st.book; if (!b || b.fb) return null; const a = (n - 1) * BM.PAGE; return (b.runs || []).filter(r => r[1] > a && r[0] < a + BM.PAGE).map(r => [Math.max(0, r[0] - a), Math.min(BM.PAGE, r[1] - a)]); },
  stopAfter: n => { const b = st.book; return !!(b && b.fb && b.fb.fill === 'noise' && pageRefs(b.fb.str.slice((n - 1) * BM.PAGE, n * BM.PAGE), b.fb, true).length); }
};

const api = { attach, bookText, bookOpts, VOICES, CDN, ENGINES, stats, text: { wordish, readPage, spoken, chunks, guessLang, walker }, control: null };
window.BabelVoice = api;
return api;
})();
