// The mark of a far-view step that is being tried (start.js), without a browser: it is on the device a second and a drawn picture before the driver is asked;
// a page put away or closed takes it back, unless its thread had stood still; a lost picture counts like a hang.
//     node test/far-marks.js
const fs = require('fs'), path = require('path'), src = fs.readFileSync(path.join(__dirname, '../src/start.js'), 'utf8');
const cut = (from, to) => { const a = src.indexOf(from), b = src.indexOf(to, a); if (a < 0 || b < 0) throw new Error('start.js has changed: ' + from); return src.slice(a, b); };
const code = cut('START.farMax = window', '// all shaders have to be made again') + '\n;return { farMark, farHidden, farLost, farStep, FARTRY };';
let fails = 0; const ok = (n, c, i) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && i !== undefined ? ' ' + JSON.stringify(i) : '')); if (!c) fails++; };
function page() {
  const S = {}, on = {}, seen = { frames: 0, asked: null }, START = { tries: 0 }, HELD = {}, hold = (k, v) => { if (v) HELD[k] = v; else delete HELD[k]; };
  let now = 100000; const clock = { now: () => now };
  const LS = { get: (k, d) => S[k] == null ? d : S[k], set: (k, v) => { if (v === null) delete S[k]; else S[k] = v; if (k === 'farView' && /^trying/.test(v)) { seen.at = now; seen.f = seen.frames; } } };
  const later = (fn, ms) => setImmediate(() => { now += ms || 0; fn(); }), frame = fn => setImmediate(() => { now += 16; seen.frames++; fn(); });
  const doc = { hidden: false, addEventListener: (e, f) => { on[e] = f; } };
  const FAR = { level: 0, mesh: { geometry: {} } };
  const shadersFirst = async () => { seen.asked = { ms: now - seen.at, frames: seen.frames - seen.f, mark: S.farView }; return false; };
  const api = new Function('window', 'document', 'LS', 'START', 'FAR', 'LK', 'toast', 'safeLog', 'performance', 'setTimeout', 'requestAnimationFrame', 'setInterval', 'clearInterval', 'shadersFirst', 'farTabInit', 'THREE', 'SAFE', 'HELD', 'hold', 'GOOD', 'SPEED', 'LOB', 'FP', 'goodTouched', 'goodSay', 'viewNote', code)(
    { BABEL_BUILD: { farVer: 'v1' }, addEventListener: (e, f) => { on[e] = f; } }, doc, LS, START, FAR, {}, () => { }, () => { }, clock, later, frame, () => 1, () => { }, shadersFirst, () => [{}, {}], { Mesh: function () { } }, { on: false }, HELD, hold, { drawn: 0 }, { run: false }, { on: false }, { on: false }, () => { }, String, () => { });
  return Object.assign(api, { HELD, S, on, seen, doc, pass: ms => { now += ms; } });
}
(async () => {
  let p = page(); await p.farStep(1);
  ok('the driver is asked a second or more after the mark, with a picture drawn in between', p.seen.asked && p.seen.asked.ms >= 1000 && p.seen.asked.frames >= 1 && p.seen.asked.mark === 'trying 1 v1', p.seen.asked);
  p = page(); p.farMark(1); p.on.pagehide(); ok('closed while nothing hung: the mark is taken back', !p.S.farView && !p.S.farNo, p.S);
  p = page(); p.farMark(1); p.pass(5000); p.on.pagehide(); ok('closed after the thread had stood still: the mark stays', p.S.farView === 'trying 1 v1', p.S);
  p = page(); p.farMark(2); p.doc.hidden = true; p.on.visibilitychange(); ok('put away: taken back', !p.S.farView, p.S); p.pass(60000); p.doc.hidden = false; p.on.visibilitychange(); ok('and set again when it is seen again, without counting the time away as a stall', p.S.farView === 'trying 2 v1' && !p.FARTRY.stall, p.S);
  p = page(); p.farMark(1); p.farLost(); ok('the picture lost while a step was tried: remembered, Auto leaves the real view out', !p.S.farView && p.S.farNo && p.S.farNo.why === 'lost' && p.S.farNo.top === 0, p.S);
  p = page(); p.S.farPick = 'full'; p.farMark(1); p.farLost(true); ok('his own choice stays; it is held back, with the reason', p.S.farPick === 'full' && p.HELD.far && p.HELD.far.why === 'lost', [p.S, p.HELD]);
  p = page(); p.farLost(); ok('lost with nothing being tried: nothing is written', !p.S.farNo, p.S);
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
