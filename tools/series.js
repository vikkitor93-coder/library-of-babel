// The texts of the real series (SERIES.md).
//   python3 tools/series-fetch.py <cache> <repo> ...      (once: the plain texts, from GITenberg)
//   node tools/series.js <cache>                           writes src/series/<id>-<k>.z (and <id>.json) and checks the sizes
//   node tools/series.js --data                            writes src/series-data.js from those and the recipes of the search (tools/mine/mine.js)
const fs = require('fs'), path = require('path'), zlib = require('zlib'), F = require('../src/front-type.js'), W = require('./series-works.js');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'src/series');
const stop = m => { console.error('series: ' + m); process.exit(1); };
// where volume 2 begins in its book: the first page of the right half, which the search treats differently (tools/mine)
const AT = [0, 205], LAST = [204, 406];
function load(cache, ebook) {
  const f = path.join(cache, ebook + '.txt'); if (!fs.existsSync(f)) stop(f + ' is missing (python3 tools/series-fetch.py).');
  const buf = fs.readFileSync(f), head = buf.slice(0, 4000).toString('latin1'), latin = /Character set encoding: *(ISO-8859-1|ASCII)/i.test(head) && !/UTF-8/i.test(head) && !(buf[0] === 0xef && buf[1] === 0xbb);
  let t = buf.toString(latin ? 'latin1' : 'utf8').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'), m = /^\*{3} ?START OF (?:THE|THIS) PROJECT GUTENBERG.*$/im.exec(t); if (!m) stop(ebook + ': no START line');
  t = t.slice(m.index + m[0].length); if ((m = /^\*{3} ?END OF (?:THE|THIS) PROJECT GUTENBERG|^End of (?:the )?Project Gutenberg/im.exec(t))) t = t.slice(0, m.index);
  return t.replace(/\u00a0/g, ' ');
}
const pick = (s, at, what) => { const re = Array.isArray(at) ? at[0] : at, n = Array.isArray(at) ? at[1] : 0, g = new RegExp(re.source, 'm' + (re.flags.includes('i') ? 'i' : '') + 'g'); let m, k = 0; while ((m = g.exec(s))) { if (k++ === n) return m; } stop(what + ': ' + re + ' is not in the text'); };
function prep(body, cfg, tag) {
  let s = body;
  if (cfg.from) s = s.slice(pick(s, cfg.from, tag + ' from').index);
  if (cfg.to) s = s.slice(0, pick(s, cfg.to, tag + ' to').index);
  for (const [re, rep, optional] of cfg.sub || []) { const n = (s.match(re.global ? re : new RegExp(re.source, re.flags + 'g')) || []).length; if (!n && !optional) stop(tag + ': ' + re + ' finds nothing'); s = s.replace(re, rep); }
  s = s.replace(/(^|[^\w])_(?=\S)([^_]{1,400}?)(?<=\S)_(?![\w])/g, '$1$2');   // _italic_ -> plain: a page of the library has no italics
  return s.replace(/[ \t]+$/gm, '').replace(/\n{4,}/g, '\n\n\n').trim() + '\n';
}
// The headings go through frontPlain as short tokens, so that it does not join two of them or judge them by their length; then they come back
function source(text) {
  const heads = []; const p = F.frontPlain(text.replace(/^# (.*)$/gm, (m, t) => '# H~' + (heads.push(t.replace(/\s+/g, ' ').trim()) - 1) + '~')); if (p.more) stop('longer than a book');
  const toc = p.src.startsWith('@toc'); p.src = p.src.replace(/^##? (?!H~)(.*)$/gm, '^ $1')   /* a short line of the text that frontPlain took for a heading (a sum, a poem\'s name) stays a centred line */
    .replace(/^##? H~(\d+)~$/gm, (m, i) => (toc ? '## ' : '# ') + heads[i]);
  if (/H~\d+~/.test(p.src)) stop('a heading was lost'); return p.src;
}
const credit = part => 'Text: Project Gutenberg ebook ' + part.ebook + ', public domain in the USA. Licence: gutenberg.org/license';
const metaOf = (S, k) => ({ title: S.parts[k].title, by: S.by, year: S.parts[k].year, credit: credit(S.parts[k]), fill: 'blank', seed: 1, at: AT[k] });
// a volume as the page carries it: its typeset pages from the title page to the last page of text, lines without their trailing blanks. These bytes are what was searched for
// (tools/mine), so a later change to the typesetting cannot move a book; after a change to a text the pair has to be searched again
function volume(cache, S, k) {
  const part = S.parts[k], tag = S.id + ' ' + part.ebook, text = prep(load(cache, part.ebook), part, tag), bad = F.frontCant(text); if (bad.length) stop(tag + ': letters that cannot be spelled out: ' + bad.join(' '));
  const src = source(text), r = F.frontSet(src, metaOf(S, k)), at = AT[k]; if (r.last > LAST[k]) stop(tag + ': ' + (r.last + 1 - at) + ' pages, but only ' + (LAST[k] - at + 1) + ' fit');
  const lines = r.str.slice(at * 3200, (r.last + 1) * 3200).match(/.{80}/g).map(l => l.trimEnd());
  return { packed: lines.join('\n'), r, at, meta: metaOf(S, k) };
}
const pagesOf = packed => packed.split('\n').map(l => l.padEnd(80)).join('');
const sha = s => require('crypto').createHash('sha256').update(s).digest('hex').slice(0, 16);
const zName = (S, k) => S.id + '-' + (k + 1) + '.z', readZ = (S, k) => zlib.inflateRawSync(fs.readFileSync(path.join(OUT, zName(S, k)))).toString('utf8');
const recipeFile = S => path.join(ROOT, 'tools/mine', S.id + '.recipe.json');
function data() {   // src/series-data.js: what the page knows about the pairs (no texts)
  const all = W.SERIES.filter(S => fs.existsSync(recipeFile(S))).map(S => {
    const rec = JSON.parse(fs.readFileSync(recipeFile(S), 'utf8')), meta = JSON.parse(fs.readFileSync(path.join(OUT, S.id + '.json'), 'utf8'));
    meta.forEach((v, k) => { if (sha(readZ(S, k)) !== rec.sha[k]) stop(S.id + ': the text of volume ' + (k + 1) + ' is not the one the recipe was searched for'); });
    return Object.assign(W.card(S), { seed: rec.seed, region: rec.region, digits: rec.digits, vols: meta });
  });
  const js = v => JSON.stringify(v).replace(/<\//g, '<\\/').replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  fs.writeFileSync(path.join(ROOT, 'src/series-data.js'), '// GENERATED by tools/series.js. The texts: src/series/*.z (SERIES.md). digits: what the search found (tools/mine)\nconst FRONT_SERIES = [\n' + all.map(js).join(',\n') + '\n];\n');
  console.log('src/series-data.js', all.length, 'pairs');
}
function main() {
  const cache = process.argv[2]; if (!cache) stop('usage: node tools/series.js <cache> | --data');
  if (cache === '--data') return data();
  fs.mkdirSync(OUT, { recursive: true });
  for (const S of W.SERIES) {
    const meta = S.parts.map((part, k) => {
      const v = volume(cache, S, k), z = zlib.deflateRawSync(Buffer.from(v.packed, 'utf8'), { level: 9, memLevel: 9 }); fs.writeFileSync(path.join(OUT, zName(S, k)), z);
      console.log((S.id + ' ' + (k + 1)).padEnd(9), 'pages ' + (v.at + 1) + ' to ' + (v.r.last + 1), v.r.words + ' words', Math.round(z.length / 1024) + ' KB packed');
      return { k: k + 1, title: part.title, year: part.year, credit: v.meta.credit, at: v.at, first: v.r.first, last: v.r.last, words: v.r.words, toc: v.r.toc };
    });
    fs.writeFileSync(path.join(OUT, S.id + '.json'), JSON.stringify(meta) + '\n');
  }
}
module.exports = { load, prep, source, metaOf, volume, pagesOf, readZ, sha, recipeFile, data, AT };
if (require.main === module) main();
