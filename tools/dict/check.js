// Dictionaries, step 3: looks over what pack.js made, before it goes out. Run by the workflow.   node tools/dict/check.js PACKED OLD [codes]
// PACKED: the new data (parts.json, langs.json ...).  OLD: the data of the version that is out, all its folders in one place, with its langs.json.
//  - the lookup files are byte for byte the old ones: a word card finds what it found
//  - every volume: the letters stand once each, no word is lost or added against the old volumes
//  - "find a word": thousands of words of each language lead to the page where they stand
//  - a volume of the old version is still laid out as its index says
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), ROOT = path.join(__dirname, '..', '..'), [NEW, OLD, only] = process.argv.slice(2), EACH = +process.env.DICT_EACH || 3000;
const load = d => JSON.parse(fs.readFileSync(path.join(d, 'langs.json'))), N = load(NEW), O = load(OLD);
global.window = { DICT_BASE: 'https://dict.test/', DICT_TEST: { name: 'test', also: 0, langs: N.langs, old: { name: O.name, langs: Object.fromEntries(O.langs.map(l => [l.code, [l.vols, l.common || 0, l.bat]])) } } };
const read = p => { const old = p[0] === '@', f = path.join(old ? OLD : NEW, old ? p.slice(1) : p); return fs.existsSync(f) ? fs.readFileSync(f) : null; };
global.fetch = async u => { const b = read(u.slice(18)); return b ? { ok: true, status: 200, arrayBuffer: async () => b } : { ok: false, status: 404 }; };
Object.assign(global, require(path.join(ROOT, 'src', 'front-type.js')), require(path.join(ROOT, 'src', 'dict-book.js'))); const BOOK = require(path.join(ROOT, 'src', 'dict-book.js')), DICT = require(path.join(ROOT, 'src', 'dict.js'));
const kept = new Map(), FP = global.FP = { book: async id => { let b = kept.get(id); if (!b) kept.set(id, b = await DICT.volume(id)); return b; } };
let fails = 0; const said = {}; const bad = m => { fails++; const k = m.split(' ')[0]; if ((said[k] = (said[k] || 0) + 1) <= 5) console.log('FAIL ' + m); }, text = f => zlib.inflateRawSync(fs.readFileSync(f)).toString('utf8');
(async () => {
  for (const f of fs.readdirSync(path.join(NEW, 'a'))) if (!fs.readFileSync(path.join(NEW, 'a', f)).equals(fs.readFileSync(path.join(OLD, 'a', f)))) bad('a/' + f + ' differs');
  for (const l of N.langs) {
    const c = l.code; if (only && !only.split(',').includes(c)) continue; const o = O.langs.find(q => q.code === c); if (!o) { bad(c + ': not in the old data'); continue; }
    const dir = path.join(NEW, c), files = fs.readdirSync(path.join(OLD, c)).filter(f => f !== 'i.z'); for (const f of files) if (!fs.existsSync(path.join(dir, f)) || !fs.readFileSync(path.join(dir, f)).equals(fs.readFileSync(path.join(OLD, c, f)))) bad(c + '/' + f + ' differs from the old one');
    const I = JSON.parse(text(path.join(dir, 'i.z'))), J = JSON.parse(text(path.join(OLD, c, 'i.z'))); if (JSON.stringify(I.keys) !== JSON.stringify(J.keys)) bad(c + ': the lookup files begin elsewhere');
    let letters = ''; const words = (d, ed, n) => { const all = new Set(); for (let k = 1; k <= n; k++) for (const x of text(path.join(d, 'b', c, ed + k + '.z')).split('\n')) if (x && x[0] !== '\t') all.add(x.split('\t', 1)[0]); return all; };
    for (const ed of ['v', 'c']) {
      const n = (I.books[ed] || []).length, m = (J.books[ed] || []).length; if (!n && !m) continue; const a = words(NEW, ed, n), b = words(OLD, ed, m);
      let lost = 0; for (const w of b) if (!a.has(w)) lost++; if (ed === 'v' ? lost || a.size !== b.size : lost > b.size / 50) bad(c + ' ' + ed + ': words ' + b.size + ' -> ' + a.size + ', ' + lost + ' gone');
      const seen = []; let was = null; for (let k = 1; k <= n; k++) for (const x of text(path.join(NEW, 'b', c, ed + k + '.z')).split('\n')) if (x[0] === '\t') { const s = x.slice(1); if (s !== was) { if (seen.includes(s)) bad(c + ' ' + ed + ': the letter ' + s + ' comes twice'); seen.push(s); was = s; } }
      if (ed === 'v') letters = seen.length + ' letters: ' + seen.slice(0, 60).join(' ');
    }
    // every old volume
    let old = 0; for (const ed of ['c', 'v']) for (let k = 1; k <= (J.books[ed] || []).length; k++) { const id = 'dict' + O.name + '-' + c + '-' + ed + k, B = await DICT.volume(id); if (BOOK.dictSum(B.str) !== J.books[ed][k - 1][2]) bad(id + ': laid out otherwise than before'); old++; }
    // find a word
    const all = []; for (let p = 0; p < I.keys.length; p++) for (const x of text(path.join(dir, p + '.z')).split('\n')) { const q = x.split('\t', 2); if (q[1] && q[1][0] !== '>' && all[all.length - 1] !== q[0]) all.push(q[0]); }
    kept.clear(); let tried = 0, none = 0; const step = Math.max(1, Math.floor(all.length / EACH)), nones = [];
    for (let i = 0; i < all.length; i += step) { const w = all[i], got = await DICT.where(c, w); tried++; if (!got) { none++; if (nones.length < 5) nones.push(w); continue; } const B = await FP.book(got.id), s = B.arts[got.i].word; if (s !== (await DICT.look(w, c)).entries.find(e => e.mean.length).word) bad(c + ': ' + w + ' leads to ' + s); }
    if (none > tried * 0.01 + 3) bad(c + ': ' + none + ' of ' + tried + ' words are on no page: ' + nones.join(', '));
    kept.clear(); console.log(c.padEnd(4), 'old volumes', old, 'found', tried - none, 'of', tried, '|', letters);
  }
  console.log(fails ? fails + ' FAILED' : 'all good'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });
