// The dictionaries for the tests: test/dict-words.json (real words, a few of each language) through the real tools/dict/pack.js. -> { dir, langs, read(path) }
const fs = require('fs'), path = require('path'), zlib = require('zlib'), cp = require('child_process'), os = require('os'), ROOT = path.join(__dirname, '..');
module.exports = () => {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'dict-')), W = JSON.parse(fs.readFileSync(path.join(__dirname, 'dict-words.json'), 'utf8')); for (const d of ['raw/w', 'raw/freq', 'simple/w', 'out']) fs.mkdirSync(path.join(T, d), { recursive: true });
  const gz = (k, c, L) => { fs.mkdirSync(path.join(T, 'raw', k), { recursive: true }); fs.writeFileSync(path.join(T, 'raw', k, c + '.jsonl.gz'), zlib.gzipSync(L.map(r => JSON.stringify(r)).join('\n') + '\n')); };
  for (const c in W) { gz('w', c, W[c].w.filter(r => r[2][0] !== '=')); gz('x', c, W[c].w.filter(r => r[2][0] === '=').flatMap(r => r[5].map(m => [r[1], m, +r[2][1]]))); if (W[c].common.length) fs.writeFileSync(path.join(T, 'raw/freq', c + '.txt'), W[c].common.join('\n')); }
  cp.execFileSync('node', [path.join(ROOT, 'tools/dict/pack.js'), path.join(T, 'raw'), path.join(T, 'simple'), path.join(T, 'out'), Object.keys(W).join(',')], { env: Object.assign({}, process.env, { FEWEST: '1', DICT_MANY: '1', DICT_PIECE: '20000' }), stdio: ['ignore', 'ignore', 'inherit'] });
  const j = JSON.parse(fs.readFileSync(path.join(T, 'out/langs.json'))); process.on('exit', () => fs.rmSync(T, { recursive: true, force: true }));
  return { dir: path.join(T, 'out'), data: { name: 'test', also: 0, langs: j.langs.map(l => Object.assign(l, { at: 0, bat: 0 })) }, read: p => { const f = path.join(T, 'out', p); return fs.existsSync(f) ? fs.readFileSync(f) : null; } };
};
