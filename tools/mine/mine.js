// The search (SERIES.md): choose the noise around the two texts of a pair so that the library's own maths (src/math.js, unchanged) puts volume 2 right after volume 1.
//   gcc -O3 -march=native -o /tmp/steer tools/mine/steer.c
//   node tools/mine/mine.js <pair id> [steer program] [seed]      writes tools/mine/<id>.recipe.json (about 25 minutes on one core), then: node tools/series.js --data
const fs = require('fs'), path = require('path'), cp = require('child_process');
const BM = require('../../src/math.js'), R = require('../../src/rows-math.js'), S = require('../series.js'), W = require('../series-works.js');
const N = BM.N, H = N / 2;
const regionOf = K => { const n = 2 * K, L = [0, 7]; for (let i = 2; i < n; i++) L[i] = 4 * L[i - 1]; let len = 7; for (let i = 1; i < n; i++) len += 4 * L[i]; return len; };

const id = process.argv[2], steer = process.argv[3] || '/tmp/steer', P = W.SERIES.find(s => s.id === id); if (!P) throw new Error('no such pair: ' + id);
const seed = +process.argv[4] || P.seed, texts = P.parts.map((_, k) => S.readZ(P, k)), meta = JSON.parse(fs.readFileSync(path.join(__dirname, '../../src/series', id + '.json'), 'utf8'));
const books = texts.map((t, k) => ({ at: meta[k].at, pages: S.pagesOf(t) }));
const t0 = Date.now(), m = R.rowSetup(BM, seed, books), K = m.machines.length, len = regionOf(K), p0 = H - len;
for (let i = p0; i < H; i++) if (m.used[i]) throw new Error('the free region overlaps a text');
const hdr = Buffer.alloc(20); hdr.writeInt32LE(H, 0); hdr.writeInt32LE(K, 4); hdr.writeInt32LE(p0, 8); hdr.writeBigUInt64LE(BigInt(seed) * 7919n + 1n, 12);
const keys = Buffer.alloc(4 * K), tg = Buffer.alloc(8 * K); m.machines.forEach((x, i) => { keys.writeInt32LE(x.key, 4 * i); tg.writeInt32LE(x.t[0], 8 * i); tg.writeInt32LE(x.t[1], 8 * i + 4); });
const inF = '/tmp/mine-in-' + process.pid + '.bin', outF = '/tmp/mine-out-' + process.pid + '.bin';
fs.writeFileSync(inF, Buffer.concat([hdr, keys, tg, Buffer.from(m.R0), ...m.machines.map(x => Buffer.from(x.off))]));
const r = cp.spawnSync('nice', [steer, inF, outF], { stdio: ['ignore', 'inherit', 'inherit'] }); if (r.status !== 0) throw new Error('steer failed ' + r.status);
const ob = fs.readFileSync(outF); if (ob.readInt32LE(0) !== len) throw new Error('region length'); fs.unlinkSync(inF); fs.unlinkSync(outF);
const digits = Array.from(ob.subarray(4, 4 + len), d => String.fromCharCode(32 + d)).join('');
const rec = { seed, region: p0, digits, sha: texts.map(S.sha) };
// check with the page's own maths, at full size
const t1 = Date.now(), A = R.rowAddr(BM, rec, books), tA = Date.now() - t1;
const places = books.map((b, j) => {
  const Aj = BM.addU(BM.trim(A), j), x = new Uint8Array(N); x.set(Aj); const C = BM.scramble(x.slice()), g = b.at * BM.PAGE;
  let wrong = 0; for (let i = 0; i < b.pages.length; i++) if (C[g + i] !== b.pages.charCodeAt(i) - 32) wrong++;
  const back = BM.unscramble(C.slice()); let same = true; for (let i = 0; i < N; i++) if (back[i] !== x[i]) { same = false; break; }
  const c = BM.addrToCoords(x); return { wrong, same, chars: b.pages.length, c };
});
const [a, b] = places.map(p => p.c), near = a.side === b.side && a.shelf === b.shelf && b.vol === a.vol + 1 && BM.sEq(a.floor, b.floor) && BM.sEq(a.seg, b.seg);
console.log(id, JSON.stringify({ seed, seconds: Math.round((Date.now() - t0) / 1000), rebuildMs: tA, near, books: places.map(p => ({ wrong: p.wrong, chars: p.chars, unscramble: p.same, side: p.c.side, shelf: p.c.shelf, vol: p.c.vol, floorDigits: BM.sDigits(p.c.floor), floor: BM.sShort(p.c.floor), seg: BM.sShort(p.c.seg) })) }));
if (!near || places.some(p => p.wrong || !p.same)) { console.log(id + ': NOT good (two shelves apart, or a wrong letter): take another seed'); process.exit(2); }
fs.writeFileSync(path.join(__dirname, id + '.recipe.json'), JSON.stringify(rec) + '\n');
