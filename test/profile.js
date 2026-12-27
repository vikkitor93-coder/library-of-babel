// "Your profile" (src/profile.js, src/keys.js), on a phone and on a PC: old data read as before, save and restore on another empty device, adding,
// replacing, passwords, a file damaged in every part, a full device, players, starting afresh. ONLY=keys needs no browser.
//     tools/locked.sh node test/profile.js        ONLY=keys,old,round,add,bad,players,together,ui,big   SIZE=phone or pc   PICS=<folder>: pictures profile-*.png
require('./menukit');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), SRC = path.join(ROOT, 'src'), PLAIN = path.join(ROOT, 'build', 'profile-app.html'), URL0 = 'https://profile.test/app.html';
let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (!p && i !== undefined ? ' (' + (typeof i === 'string' ? i : JSON.stringify(i)).slice(0, 600) + ')' : '')); };
const part = n => !process.env.ONLY || process.env.ONLY.split(',').includes(n), PICS = process.env.PICS;

// ---------- every key the sources use is in one of the two lists of keys.js ----------
function keys() {
  const w = {}; new Function('window', 'localStorage', fs.readFileSync(path.join(SRC, 'keys.js'), 'utf8'))(w, { getItem: () => null });
  const K = w.BabelKeys, lost = [], seen = new Set();
  ok('keys: no name is in both lists', !K.DEVICE.some(k => K.PROFILE.includes(k)));
  const files = fs.readdirSync(SRC).filter(f => /\.(js|html)$/.test(f) && !/^art-|^keys\.js$|^profile\.js$/.test(f));
  for (const f of files.concat('profile.js')) {
    const s = fs.readFileSync(path.join(SRC, f), 'utf8'), consts = {}; for (const m of s.matchAll(/(?:const|,)\s+([A-Z_]+)\s*=\s*'([^']*)'/g)) consts[m[1]] = m[2];
    const name = (arg, after) => { const lit = /^'([^']*)'$/.exec(arg) || (consts[arg] != null && [0, consts[arg]]); if (lit) return lit[1] + (after === '+' ? '*' : ''); return null; };
    const have = (what, n, list) => { seen.add(n); if (!list(n.replace(/\*$/, 'x'))) lost.push(f + ': ' + what + ' ' + n); };
    const each = (re, fn) => { for (const m of s.matchAll(re)) fn(m); };
    each(/\bLS\.(?:get|set)\(\s*('[^']*'|[\w.]+)\s*([+,)])/g, m => { const n = name(m[1], m[2]); if (n == null) lost.push(f + ': a key that cannot be read here: ' + m[0]); else have('LS', n, x => K.kindOf(x)); });
    if (f === 'front-page.js') each(/(?<![\w.])(?:get|put)\(\s*('[^']*')\s*([+,)])/g, m => have('front', name(m[1], m[2]), x => K.kindOf(x)));
    each(/\bIDB\.(?:get|put|del)\(\s*('[^']*'|[\w.]+)\s*([+,)])/g, m => { const n = name(m[1], m[2]); if (n != null) have('IDB', n, x => K.match(K.PLACES, x)); else if (!['id', 'b.id'].includes(m[1])) lost.push(f + ': a database key that cannot be read here: ' + m[0]); });
    if (!['profile.js', 'store.js'].includes(f)) each(/\b(?:localStorage|sessionStorage)\.(?:getItem|setItem|removeItem)\(\s*('[^']*'|[\w.]+(?:\([^()]*\))?)\s*([+,)])/g, m => {
      if (/^BabelKeys\.ls\(|^PUB\./.test(m[1])) return; const n = name(m[1], m[2]); if (n == null) { lost.push(f + ': a key that cannot be read here: ' + m[0]); return; }
      if (n.startsWith('babel.look2.')) have('localStorage', n.slice(12), x => K.kindOf(x)); else have('localStorage', n, x => K.match(K.OTHER, x));
    });
    each(/['"](babel\.[\w.~-]*)['"]/g, m => { if (!['babel.look2.', 'babel.look2.voice', 'babel.look2', 'babel.store.', 'babel.told', 'babel.dev.repo', 'babel.dev.token'].includes(m[1]) && !K.match(K.OTHER, m[1])) lost.push(f + ': a storage name not known: ' + m[1]); });
  }
  ok('keys: every storage key in the sources is in the profile or belongs to the device', !lost.length, lost);
  ok('keys: the scan found them', ['state', 'bm', 'own', 'own.*', 'tpl.draft', 'gal-*', 'paint-t*', 'err'].every(k => seen.has(k)), [...seen]);
}

// ---------- in the page ----------
const route = async r => {
  const u = r.request().url();
  if (u.startsWith(URL0)) return r.fulfill({ body: fs.readFileSync(PLAIN), contentType: 'text/html' });
  if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' });
  if (u.includes('/examples/js/')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/examples/js/', u.split('/examples/js/')[1])), contentType: 'text/javascript' });
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort();
};
// what a device keeps of the player, as text: every key of the lists, the bytes written out
const dump = () => (async () => {
  const P = BabelKeys.players(), N = BabelKeys.names(P.list.find(x => x.id === P.now).slot), out = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (!k.startsWith(N.ls)) continue; const n = k.slice(N.ls.length); if (BabelKeys.kindOf(n) !== 'profile') continue; const v = JSON.parse(localStorage.getItem(k)); if (n === 'tweaks') for (const g of BabelKeys.GFX) delete v[g]; if (v !== null && !(Array.isArray(v) && !v.length) && JSON.stringify(v) !== '{}') out[n] = v; }
  const db = await new Promise(res => { const r = indexedDB.open(N.db, 1); r.onupgradeneeded = () => r.result.createObjectStore('places'); r.onsuccess = () => res(r.result); });
  const all = await new Promise(res => { const t = db.transaction('places'), s = t.objectStore('places'), k = s.getAllKeys(), v = s.getAll(); t.oncomplete = () => res(k.result.map((key, i) => [key, v.result[i]])); });
  db.close(); for (const [k, v] of all) out['db ' + k] = v;
  const sorted = v => ArrayBuffer.isView(v) ? [v.constructor.name].concat(Array.from(v)) : Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v;
  return JSON.stringify(sorted(out));
})();
// a profile with something of every kind, written the way an older page wrote it
const OLD = {
  who: null, own: [{ id: 'own1aaa', title: 'My letter', words: 12, at: 1000 }, { id: 'ownrb2bbb', title: 'A fetched book', by: 'Somebody', words: 9, at: 2000, note: 'From Project Gutenberg.' }],
  finds: [{ id: 'find1', name: 'A slip of mine', ref: { w: ['own1aaa', ''], page: 0 }, note: 'Here.' }], lay: { shelves: [{ id: 'sabc', name: 'Night' }], order: { sabc: ['own1aaa'] }, gone: [], edits: {} }, stored: 1,
  life: { name: 'Sam' }, bm: [{ name: 'The first', mv: 2, r: { b: { k: 'n', f: '3', s: '4' }, df: 0, ds: 0 }, side: 0, shelf: 1, vol: 2, page: 3, at: '2026-01-01T00:00:00Z', where: 'Floor 3' }],
  read: { 'own1aaa|': { p: 0 } }, tweaks: { speed: 2, pr: 0.75, segR: 2, sound: false, glowColor: '#6fd3ff' }, rsize: 20.5, recent: [{ t: 'hello', o: {} }], rbref: { ownrb2bbb: { kind: 'source', src: 'gutenberg', id: '7', title: 'A fetched book' } },
  hung: [{ id: 'me1', title: 'A picture', painter: 'Sam', across: 1, down: 1, width: 2, height: 2, preview: 'EjQ=', local: true }], quality: 'Low', err: [{ t: 'x', msg: 'y' }]
};
const seed = async old => {
  if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', 1);
  for (const [k, v] of Object.entries(old)) if (v !== null) localStorage.setItem('babel.look2.' + k, JSON.stringify(v));
  window.__seeded = new Promise(res => { const r = indexedDB.open('babel-look2', 1); r.onupgradeneeded = () => r.result.createObjectStore('places'); r.onsuccess = () => {
    const t = r.result.transaction('places', 'readwrite'), s = t.objectStore('places');
    s.put('Dear you,\n\nthis is the letter. <b>not marks</b>', 'own:own1aaa'); s.put('A book that was fetched.\n\nIt has two paragraphs.', 'own:ownrb2bbb');
    s.put({ v: 2, f: { neg: false, d: new Uint8Array([1, 2, 3, 94]) }, s: { neg: true, d: new Uint8Array([5]) } }, 'pabc123');
    s.put({ film: new Uint8Array([0, 2, 0, 2, 0, 1, 0, 9, 1, 2]), text: 'packed letters' }, 'gal-me1');
    s.put({ nx: 1, ny: 1, keys: ['0,0'], title: 'Draft', page: '1', rest: 'page' }, 'paint-meta'); s.put({ chars: new Uint8Array(3200).fill(65), lock: new Uint8Array(3200), tone: new Float32Array([0.5, 1]), line: null }, 'paint-t0,0');
    t.oncomplete = () => { r.result.close(); res(); }; }; });
};

(async () => {
  if (part('keys')) keys();
  if (process.env.ONLY === 'keys') { console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0); }
  const { chromium } = require('playwright');
  cp.execFileSync('python3', [path.join(ROOT, 'build.py'), PLAIN], { stdio: 'ignore' });
  if (PICS) fs.mkdirSync(PICS, { recursive: true });
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', proxy: { server: 'http://127.0.0.1:9' }, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errors = [], SIZES = [['phone', 360, 644, true], ['pc', 1280, 800, false]].filter(s => !process.env.SIZE || s[0] === process.env.SIZE);
  const ready = p => p.waitForFunction(() => window.FP && FP.ready && window.BabelProfile && window.BabelMyB);
  const fresh = async (size, old) => {
    const ctx = await browser.newContext({ viewport: { width: size[1], height: size[2] }, hasTouch: size[3], isMobile: size[3], acceptDownloads: true }), p = await ctx.newPage(); p.setDefaultTimeout(150000);
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); }); p.on('pageerror', e => errors.push('pageerror ' + e.message)); await p.route('**/*', route);
    await p.addInitScript(() => { window.__forcePR = 0.5; window.__noRender = true; });
    if (old) await p.addInitScript(seed, old);
    await p.goto(URL0); await ready(p); await p.evaluate(() => window.__seeded); if (old) { await p.reload(); await ready(p); } return p;
  };
  const E = (p, f, a) => p.evaluate(f, a);
  const still = async p => { const o = JSON.parse(await E(p, dump)); for (const k of ['state', 'books', 'seed']) delete o[k]; return JSON.stringify(o); };
  const file = (p, pw) => E(p, async pw => Array.from(new Uint8Array(await (await BabelProfile.makeFile(pw)).arrayBuffer())), pw || '');
  // restores without loading the page anew by itself; -> '' or why not
  const restore = (p, u, pw, mode) => E(p, async ([u, pw, mode]) => { BabelProfile.stay = true; try { await BabelProfile.restore(new Blob([new Uint8Array(u)]), pw, mode); return ''; } catch (e) { return e.why ? e.why + (e.part ? ' [' + e.part + ']' : '') : 'thrown: ' + e.message; } }, [u, pw, mode]);
  const again = async p => { await p.reload(); await ready(p); await E(p, () => BabelMyB.loaded); };
  const shot = async (p, name, size) => { if (PICS) { await new Promise(r => setTimeout(r, 600)); await p.screenshot({ path: path.join(PICS, 'profile-' + name + '-' + size[0] + '.png') }); } };
  const counts = p => E(p, () => ({ own: FP.own.map(o => o.title).sort(), finds: FP.finds.length, bm: JSON.parse(localStorage.getItem(BabelKeys.ls('bm')) || '[]').length }));
  // where each part of a file begins and how long it is
  const records = u => { const L = [], v = new DataView(new Uint8Array(u).buffer); let at = 12 + v.getUint32(8); for (;;) { const n = v.getUint32(at); if (n === 0xffffffff) { L.end = at; return L; } L.push([at + 36, n]); at += 36 + n; } };

  for (const size of SIZES) {
    const n = size[0] + ': ';
    const A = await fresh(size, OLD); await E(A, () => BabelMyB.loaded);
    if (part('old')) {
      await E(A, () => document.getElementById('fpBooks').click()); await A.waitForTimeout(400);   // (the cards are drawn on the page of books)
      const o = await E(A, () => ({ own: FP.own.map(o => o.title), shelf: FP.rowList(), players: BabelKeys.players(), marks: [...document.querySelectorAll('.pf-mark')].map(e => e.textContent), pr: JSON.parse(localStorage.getItem('babel.look2.tweaks')).pr }));
      ok(n + 'what was kept before is all there, as the first player', o.own.length === 2 && o.shelf.includes('sabc') && o.players.list.length === 1 && o.players.list[0].slot === '' && o.pr === 0.75, o);
      ok(n + 'a book of your own says it is only on this device', o.marks.includes('Only on this device'), o.marks);
    }
    const saved = await file(A), locked = await file(A, 'correct horse'), was = await E(A, dump);   // (making a file first writes down where he is)
    if (part('round')) {
      const B = await fresh(size);
      const r = await restore(B, saved, '', 'replace'); await again(B); const now = await E(B, dump);
      ok(n + 'save, then restore on an empty device: every key and text the same', r === '' && now === was, r || diff(was, now));
      ok(n + 'the shelves stand as they did after the restore', JSON.stringify(await counts(B)) === JSON.stringify(await counts(A)), await counts(B));
      ok(n + 'the settings of the device stay out of the file', !Buffer.from(saved).includes('babel.look2') && await E(B, () => localStorage.getItem(BabelKeys.ls('quality')) !== '"Low"' && !(JSON.parse(localStorage.getItem(BabelKeys.ls('err')) || '[]').some(e => e.msg === 'y'))));
      await again(B); ok(n + 'and it is still so after another start', await E(B, dump) === was);
      // the password
      const C = await fresh(size), empty = await still(C);
      ok(n + 'a locked file does not show what is in it', !Buffer.from(locked).includes('My letter') && !Buffer.from(locked).includes('gutenberg'));
      ok(n + 'a wrong password changes nothing and says so', /password/.test(await restore(C, locked, 'wrong', 'replace')) && await still(C) === empty);
      ok(n + 'a locked file without a password asks for it', /locked/.test(await restore(C, locked, '', 'replace')));
      const pr = await restore(C, locked, 'correct horse', 'replace'); await again(C);
      ok(n + 'the right password restores it all', pr === '' && await E(C, dump) === was, pr);
      ok(n + 'the password is kept nowhere', await E(C, () => !JSON.stringify(Object.entries(localStorage)).includes('correct horse')));
      await B.context().close(); await C.context().close();
    }
    if (part('add')) {
      const B = await fresh(size, { own: [{ id: 'own1aaa', title: 'My letter', words: 5, at: 5 }, { id: 'own9zzz', title: 'Only here', words: 3, at: 9 }], stored: 1, bm: [{ name: 'Here', mv: 2, r: { b: { k: 'o' }, df: 0, ds: 0 }, side: 0 }], life: { name: 'Robin' } });
      await E(B, () => new Promise(res => { const r = indexedDB.open('babel-look2', 1); r.onupgradeneeded = () => r.result.createObjectStore('places'); r.onsuccess = () => { const t = r.result.transaction('places', 'readwrite'), s = t.objectStore('places'); s.put('Another text under the same number.', 'own:own1aaa'); s.put('Only on the second device.', 'own:own9zzz'); t.oncomplete = () => { r.result.close(); res(); }; }; }));
      await E(B, () => localStorage.setItem(BabelKeys.ls('tweaks'), JSON.stringify({ pr: 0.6, speed: 3 })));
      const r = await restore(B, saved, '', 'add'); await again(B); const c = await counts(B);
      ok(n + 'after adding, the picture settings of this device and your own settings stay', await E(B, () => { const t = JSON.parse(localStorage.getItem(BabelKeys.ls('tweaks'))); return t.pr === 0.6 && t.speed === 3 && t.sound === false; }));
      ok(n + 'adding keeps what is here and takes what is new', r === '' && c.own.join('|') === 'A fetched book|My letter|My letter|Only here' && c.bm === 2, r || c);
      const t = await E(B, async () => ({ a: await FP.ownText('own1aaa'), b: await FP.ownText('own1aaac1'), life: FP.life.name, find: FP.finds[0].ref.w[0] }));
      ok(n + 'a book with the same number and another text is kept as a second one, and its slip goes with it', t.a.startsWith('Another') && t.b.startsWith('Dear you') && t.life === 'Robin' && t.find === 'own1aaac1', t);
      const r2 = await restore(B, saved, '', 'add'); await again(B); const c2 = await counts(B);
      ok(n + 'adding the same file again doubles nothing', r2 === '' && JSON.stringify(c2) === JSON.stringify(c), r2 || c2);
      const r3 = await restore(B, saved, '', 'replace'); await again(B);
      ok(n + 'replacing leaves only what was in the file', r3 === '' && await E(B, dump) === was, r3);
      await B.context().close();
    }
    if (part('bad')) {
      const B = await fresh(size, { own: [{ id: 'own9zzz', title: 'Only here', words: 3, at: 9 }], stored: 1 }); const here = await still(B);
      for (const [name, u, pw] of [['plain', saved, ''], ['locked', locked, 'correct horse']]) {
        const R = records(u), why = [];
        for (let i = 0; i < R.length; i++) for (const at of [R[i][0] + (R[i][1] >> 1), R[i][0] - 20, R[i][0] - 36]) { const v = u.slice(); v[at] ^= 1; const w = await restore(B, v, pw, 'replace'); if (!/damaged|password/.test(w)) why.push([i, at - R[i][0], w]); }
        ok(n + name + ': a byte turned in any of the ' + R.length + ' parts is noticed', !why.length && R.length > 10, why);
        const cuts = []; for (const at of [0, 5, 11, 40, R[0][0] + 3, R[3][0] - 36, R[3][0] + 1, R.end, R.end + 10, u.length - 1]) { const w = await restore(B, u.slice(0, at), pw, 'replace'); if (!/damaged|not a profile/.test(w)) cuts.push([at, w]); }
        ok(n + name + ': a file cut off anywhere is refused', !cuts.length, cuts);
        ok(n + name + ': so is one with something after its end', /damaged/.test(await restore(B, u.concat([0]), pw, 'replace')));
      }
      // parts changed about, with their own sums right: the sum over all, and the lock, hold them in order
      const R = records(saved), piece = i => saved.slice(R[i][0] - 36, R[i][0] + R[i][1]), swapped = saved.slice(0, R[2][0] - 36).concat(piece(3), piece(2), saved.slice(R[3][0] + R[3][1]));
      ok(n + 'two parts changed about are refused', /damaged/.test(await restore(B, swapped, '', 'replace')));
      ok(n + 'a foreign file is refused', /not a profile/.test(await restore(B, Array.from(Buffer.from('PK\u0003\u0004 something else entirely')), '', 'replace')));
      const newer = saved.slice(), at = 12 + Buffer.from(newer).toString('latin1', 12).indexOf('"v":1') + 4; newer[at] = 57;
      ok(n + 'a file of a newer version is refused kindly', /newer version/.test(await restore(B, newer, '', 'add')));
      ok(n + 'after all of those nothing has changed', await still(B) === here);
      // names and values that must not get in
      const hostile = await E(B, async () => {
        const why = [];
        for (const [t, k, v] of [['ls', 'own', [{ id: '"><img src=x>', title: 'x' }]], ['ls', 'own', [{ id: '__proto__', title: 'x' }]], ['ls', 'bm', [{ name: 'x', r: {}, vol: '<img src=x onerror=alert(1)>' }]], ['ls', 'notes', [{ img: 'x" onerror="alert(1)' }]], ['ls', 'tweaks', { speed: '"><script>' }], ['ls', 'lay', { gone: ['constructor'] }], ['db', 'own:a', 5]]) {
          const f = await BabelProfile.write([{ t, k, load: () => v }], { name: 'x', counts: {} }, ''); try { await BabelProfile.read(f, '', null, null); why.push([k, 'taken']); } catch (e) { if (!e.why) why.push([k, e.message]); }
        }
        const f = await BabelProfile.write([{ t: 'ls', k: 'dev', load: () => true }, { t: 'ls', k: 'somethingNew', load: () => 1 }, { t: 'db', k: 'zzz', load: () => 1 }], { name: 'x', counts: {} }, ''); BabelProfile.stay = true; const r = await BabelProfile.restore(f, '', 'add'); return { why, left: r.left };
      });
      ok(n + 'markup, prototype names and wrong types are refused', !hostile.why.length, hostile.why);
      await again(B); ok(n + 'unknown keys are not written', hostile.left.length === 3 && await E(B, () => !Object.keys(localStorage).some(k => /somethingNew|\.dev$/.test(k))), hostile);
      // a full device
      const C = await fresh(size, { own: [{ id: 'own9zzz', title: 'Only here', words: 3, at: 9 }], stored: 1 }); const before = await still(C);
      for (const mode of ['replace', 'add']) { await E(C, () => { BabelProfile.testFull = true; }); ok(n + 'a full device (' + mode + ') says so and changes nothing', /no room/.test(await restore(C, saved, '', mode)) && await still(C) === before); }
      await E(C, () => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (/^babel\.look2~/.test(k)) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); }; });
      ok(n + 'the small storage being full does the same', /no room/.test(await restore(C, saved, '', 'replace')) && await still(C) === before);
      await B.context().close(); await C.context().close();
    }
    if (part('players')) {
      const B = await fresh(size, OLD); await E(B, () => BabelMyB.loaded); const first = await still(B);
      await Promise.all([B.waitForEvent('load'), E(B, () => { BabelProfile.addPlayer('Robin'); })]); await ready(B); await E(B, () => BabelMyB.loaded);
      const r = await E(B, () => ({ own: FP.own.length, life: FP.life, who: JSON.parse(localStorage.getItem(BabelKeys.ls('who'))), db: BabelKeys.db, list: BabelKeys.players().list.length }));
      ok(n + 'a new player starts with nothing of the other one', r.own === 0 && !r.life && r.who === 'Robin' && r.db !== 'babel-look2' && r.list === 2, r);
      await E(B, () => BabelProfile.sample(1, 500)); await again(B); ok(n + 'and keeps their own things', await E(B, () => FP.own.length === 1));
      await Promise.all([B.waitForEvent('load'), E(B, () => { BabelProfile.toPlayer('1'); })]); await ready(B); await E(B, () => BabelMyB.loaded);
      const back = await still(B); ok(n + 'back to the first player: everything as it was', back === first, back === first ? '' : diff(first, back));
      await Promise.all([B.waitForEvent('load'), E(B, () => { BabelProfile.afresh(); })]); await ready(B); await E(B, () => BabelMyB.loaded);
      const f = await E(B, () => ({ own: FP.own.length, finds: FP.finds.length, life: FP.life, bm: localStorage.getItem(BabelKeys.ls('bm')), quality: localStorage.getItem('babel.look2.quality'), list: BabelKeys.players().list.length }));
      ok(n + 'starting afresh empties the player and leaves the device alone', !f.own && !f.finds && !f.life && (!f.bm || f.bm === '[]') && f.quality === '"Low"' && f.list === 2, f);
      await B.context().close();
    }
    if (part('together')) {
      // a device with what yesterday's page kept: no "Open with", no speed of time
      const B = await fresh(size, Object.assign({}, OLD, { tweaks: Object.assign({ timeScale: 60 }, OLD.tweaks) })); await E(B, () => BabelMyB.loaded);
      const speed = p => E(p, () => ({ rate: BabelTime.rate, on: [...document.querySelectorAll('[data-trate].on')].map(x => x.textContent).join(), open: FP.openWith(), sel: document.getElementById('sOpen').value, view: FP.view }));
      const y = await speed(B);
      ok(n + 'yesterday\u2019s device opens on the first screen at the usual speed', y.rate === 1 && y.on === 'Usual' && y.open === 'first' && y.sel === 'first' && y.view === 'home', y);
      // "Open with" and the speed go into the file and come back out of it
      await E(B, () => { FP.openWith('books'); [...document.querySelectorAll('[data-trate]')].find(x => x.textContent === 'Fast').click(); });
      const u = await file(B), C = await fresh(size);
      const r = await restore(C, u, '', 'replace'); await again(C); const c = await speed(C);
      ok(n + 'a restored file brings "Open with" and the speed of time', r === '' && c.rate === 4 && c.on === 'Fast' && c.open === 'books' && c.sel === 'books' && c.view === 'books', r || c);
      await E(C, () => { FP.openWith('first'); [...document.querySelectorAll('[data-trate]')].find(x => x.textContent === 'Slow').click(); });
      const r2 = await restore(C, u, '', 'add'); await again(C); const d = await speed(C);
      ok(n + 'adding a file leaves this device\u2019s own choices', r2 === '' && d.rate === 0.2 && d.open === 'first', r2 || d);
      await C.context().close();
      // the card of the first screen is the active player's
      const pic = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
      await E(B, () => { FP.openWith('first'); }); await again(B);
      await E(B, () => document.getElementById('fpIn').click()); await B.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 150000 });
      await E(B, pic => { localStorage.setItem(BabelKeys.ls('last'), JSON.stringify({ pic, lob: false, line: 'The first one\u2019s place' })); }, pic); await again(B);
      const card = () => E(B, () => ({ back: document.getElementById('loading').classList.contains('back'), words: document.getElementById('fpInT').textContent, pic: document.getElementById('fhLast').getAttribute('src'), rate: BabelTime.rate }));
      const one = await card(); ok(n + 'the first player\u2019s card leads back to where they were', one.back && /Go on/.test(one.words) && one.pic === pic && one.rate === 4, one);
      await Promise.all([B.waitForEvent('load'), E(B, () => { BabelProfile.addPlayer('Robin'); })]); await ready(B);
      const two = await card(); ok(n + 'a new player gets a first visit, at the usual speed', !two.back && !/Go on/.test(two.words) && two.pic !== pic && two.rate === 1, two);
      await Promise.all([B.waitForEvent('load'), E(B, () => { BabelProfile.toPlayer('1'); })]); await ready(B);
      const back = await card(); ok(n + 'and the card follows back to the first', back.back && back.pic === pic && back.rate === 4, back);
      await B.context().close();
    }
    if (part('ui')) {
      const B = await fresh(size, OLD); await E(B, () => BabelMyB.loaded);
      await E(B, () => localStorage.removeItem(BabelKeys.ls('nudged'))); await again(B); await B.waitForTimeout(500);   // (it showed already while the old things were put there)
      ok(n + 'the reminder to save is not on the first screen', await E(B, () => FP.view === 'home' && !document.getElementById('fpNudge')));
      await E(B, () => document.getElementById('fpBooks').click()); await B.waitForTimeout(500); await shot(B, 'front', size);
      ok(n + 'the reminder to save shows once, on the page of books', await E(B, () => !!document.getElementById('fpNudge')));
      ok(n + 'its buttons can be read', await E(B, () => [...document.querySelectorAll('#fpNudge button')].every(b => { const s = getComputedStyle(b), lum = c => { const [r, g, v] = c.match(/[\d.]+/g).map(Number); return 0.299 * r + 0.587 * g + 0.114 * v; }; return Math.abs(lum(s.color) - lum(s.backgroundColor)) > 130; })));
      await again(B); await E(B, () => document.getElementById('fpBooks').click()); await B.waitForTimeout(500); ok(n + 'and not again the same month', await E(B, () => !document.getElementById('fpNudge')));
      await E(B, () => document.getElementById('bMenu').click()); await shot(B, 'menu', size);
      await B.click('#bProfile'); await B.fill('#pfName', 'Sam'); await E(B, () => document.getElementById('pfName').onchange());
      await B.waitForFunction(() => document.querySelector('#pfHas table')); await shot(B, 'page', size);
      const has = await E(B, () => document.getElementById('pfHas').textContent);
      ok(n + 'the page says what is in it, and who can see each book', /Your books2/.test(has) && /Only on this device/.test(has) && /Last place/.test(has), has);
      await B.check('#pfLock'); await B.fill('#pfPw', 'pw one'); await B.fill('#pfPw2', 'pw two'); await B.click('#pfSave');
      ok(n + 'two different passwords are caught', /not the same/.test(await B.textContent('#pfMsg')));
      await B.fill('#pfPw2', 'pw one'); await B.click('#pfSave'); await B.waitForSelector('#pfOut a'); await E(B, () => document.querySelector('#pfOut a').scrollIntoView({ block: 'center' })); await shot(B, 'save', size);
      const [d] = await Promise.all([B.waitForEvent('download'), B.click('#pfOut a')]), kept = fs.readFileSync(await d.path());
      ok(n + 'it saves a file with the player\u2019s name', d.suggestedFilename() === 'Library of Babel - Sam.babel' && kept.toString('latin1', 0, 7) === 'BABELPF', d.suggestedFilename());
      const C = await fresh(size); await E(C, () => document.getElementById('bMenu').click()); await C.click('#bProfile');
      await C.setInputFiles('#pfFile', { name: 'x.babel', mimeType: 'application/octet-stream', buffer: kept }); await C.waitForSelector('#pfOpenPw'); await C.fill('#pfOpenPw', 'pw one'); await C.click('#pfOpen');
      await C.waitForSelector('#pfRep'); await shot(C, 'restore', size);
      ok(n + 'before anything is written it shows what the file holds', /Sam/.test(await C.textContent('#pfIn')) && /Your books: 2, bookmarks: 1,/.test(await C.textContent('#pfCounts')) && await E(C, () => !FP.own.length));
      await C.click('#pfRep'); ok(n + 'replacing offers to save what is here first', await C.isVisible('#pfFirst'));
      await Promise.all([C.waitForEvent('load'), C.click('#pfNow')]); await ready(C); await E(C, () => BabelMyB.loaded);
      ok(n + 'restored from the page: the books are there, under the name', await E(C, () => FP.own.length === 2 && JSON.parse(localStorage.getItem(BabelKeys.ls('who'))) === 'Sam'));
      // sending in: the whole text can be looked at first, and the card says what became of it
      await E(C, () => { BabelProfile.sent('own1aaa', { id: 'X1', status: 'waiting' }); BabelProfile.sent('gutenberg|7', { id: 'X2', status: 'shown' }); });
      ok(n + 'a sent book says it waits, or is shown to everyone', await E(C, () => BabelProfile.stateOf('own1aaa') === 'waiting' && BabelProfile.stateOf('ownrb2bbb') === 'shown'));
      await E(C, () => document.getElementById('fpBooks').click()); await C.waitForTimeout(400);
      await E(C, () => { FP.sel.sabc = 'own1aaa'; FP.draw(); document.querySelector('#fpsabc .pf-mark').scrollIntoView({ block: 'center' }); }); await shot(C, 'sent', size);
      await B.context().close(); await C.context().close();
    }
    if (part('big') && size[0] === 'phone') {
      const B = await fresh(size); await E(B, () => BabelMyB.loaded); await E(B, () => BabelProfile.sample(84, 1250000));
      const t = await E(B, async () => { const t0 = performance.now(); const f = await BabelProfile.makeFile(''); window.__f = f; const t1 = performance.now(); BabelProfile.stay = true; await BabelProfile.restore(f, '', 'replace'); return { size: f.size, make: Math.round((t1 - t0) / 1000), restore: Math.round((performance.now() - t1) / 1000) }; });
      await again(B); ok(n + '100 MB of books: saved and restored', await E(B, () => FP.own.length === 84), t); console.log(n + '100 MB: ' + JSON.stringify(t));
      await B.context().close();
    }
    await A.context().close();
  }
  ok('no errors in the page', !errors.length, errors);
  await browser.close();
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
function diff(a, b) { const x = JSON.parse(a), y = JSON.parse(b), out = []; for (const k of new Set(Object.keys(x).concat(Object.keys(y)))) if (JSON.stringify(x[k]) !== JSON.stringify(y[k])) out.push([k, JSON.stringify(x[k] || null).slice(0, 80), JSON.stringify(y[k] || null).slice(0, 80)]); return out; }
