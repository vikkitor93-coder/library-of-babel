// =====================================================================
// The gallery wing of the lobby: twelve frames, all of one size. Whatever hangs in them, one page of letters or four hundred, fills the same canvas; what is wide or tall
// keeps its shape on a white mat. The list and the small grey pictures come from the store (n-store/SETUP.md: GET /g?page=n, GET /g/preview/<id>, POST /g/report/<id>);
// build.py --store <address> names it. All twelve lie in one picture (LOBBY.ART). Nearby the picture is drawn anew from the real pages of the book, and one that shows
// something else than its book is taken down.
// How a picture hangs (its frame square or in its own shape, the narrow edge round it white, black or none) goes with the small picture: wallStyle. What was cut off
// was cut before the letters were made, so the book holds what hangs (hang.js).
// =====================================================================
const WALL = { page: 1, pages: 1, total: 0, list: new Array(12).fill(null), state: 'new', tex: null, d: null, turning: false, open: null, gone: new Set() };   // gone: one's own that were taken down or replaced in this visit; the store's list may show them for a minute more
const WALLORD = [4, 5, 3, 6, 2, 7, 1, 0, 10, 9, 11, 8];      // the frame opposite the arch gets the first picture
const wallStore = () => String(BUILD.store || '').replace(/\/+$/, '');
const wallHung = () => LS.get('hung', []).filter(x => x && x.title != null && x.preview), wallNope = () => LS.get('reported', []);
function* wallInit() { const A = LOBBY.ART; WALL.d = new Uint8Array(A.W * A.H).fill(236); const t = LD.tex.art = new THREE.DataTexture(WALL.d, A.W, A.H, THREE.LuminanceFormat), full = renderer.capabilities.isWebGL2; Object.assign(t, { magFilter: THREE.LinearFilter, minFilter: full ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, generateMipmaps: full, unpackAlignment: 1, anisotropy: 4 }); for (let i = 0; i < 12; i++) { yield; wallPut(i, null); } t.needsUpdate = true; }
const wallMore = () => WALL.pages > 1, wallNext = () => WALL.pages > 1 ? 'The next 12' : 'More pictures';
const wallMemory = new Map();   // a GIF of your own where the device keeps nothing: until the page is closed
const wallKeptGif = async id => wallMemory.get(id) || await IDB.get('gal-' + id);

// ---------- small grey pictures ----------
const wallBytes = s => { if (typeof s !== 'string') return new Uint8Array(s); const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < u.length; i++) u[i] = b.charCodeAt(i); return u; };
// Its dots say how dark the letters are (wallInk), from none (white) to the darkest letters (black). But those are no more than seven tenths ink: in the player they are a dark grey, and so they are on
// the wall. wallInked: the share of ink of letters that are so dark (measured in the player's own prints, letterpic.js); wallPrint: the grey (0..255) of such a share there; wallTone: of a dot (0..1)
const WALLBLACK = 0.718, wallInked = o => o * (1.016 - 0.359 * o) + 0.05 * Math.pow(o, 8), wallPrint = c => 252 - 224 * c, wallTone = g => wallPrint(wallInked(1 - g));
const wallDye = v => { const k = (v - 28) / 224; return [35 + 220 * k, 27 + 225 * k, 19 + 225 * k, 255]; };   // such a grey as ink on paper (the player's own colours): red, green, blue, all of it to be seen
const wallGrey = (p, i) => (i & 1 ? p[i >> 1] & 15 : p[i >> 1] >> 4) / 15;      // two dots in a byte, the first in the high half; 0 black, 1 white
// The style of a picture stands in the half byte that is left over at the end of its small picture when that has an odd number of dots: 1 + frame + 2 * edge. Older small
// pictures have a 0 there, or no such half byte, and hang as they always did: { shape: false, edge: 'white' }. The store has the same less one as a field of its own (hang), and that goes first
const WALLEDGE = ['white', 'black', 'none'], WALLPLAIN = { shape: false, edge: 'white' };
const wallStyleNo = s => !s || !s.shape && s.edge === 'white' ? 0 : 1 + (s.shape ? 1 : 0) + 2 * Math.max(0, WALLEDGE.indexOf(s.edge));
function wallStyle(w) { const n = w && w.hang ? w.hang : w && w.p && w.w * w.h % 2 && w.p.length === (w.w * w.h + 1) / 2 ? (w.p[w.p.length - 1] & 15) - 1 : -1; return n < 1 || n > 5 ? WALLPLAIN : { shape: !!(n & 1), edge: WALLEDGE[n >> 1] }; }
// the frame of a picture: its inside in metres (fw, fh), where in it the picture lies (box: shares of it, from the top left), the light of the mat (0..255), and whether a thin line runs round it
function wallFit(across, down, s) {
  const r = across / down, P = LOBBY.PIC, long = Math.max(across, down), e = s.edge === 'none' ? 0 : 0.0225; let fw = P, fh = P, bx, by;
  if (s.shape) { if (r >= 1) { fw = Math.min(1.5, P * Math.sqrt(r)); fh = fw / r; } else { fh = Math.min(1.42, P / Math.sqrt(r)); fw = fh * r; } bx = 1 - 2 * e / fw; by = 1 - 2 * e / fh; } else { const k = 1 - 2 * e / P; bx = k * across / long; by = k * down / long; }
  return { fw, fh, box: [(1 - bx) / 2, (1 - by) / 2, (1 + bx) / 2, (1 + by) / 2], mat: s.edge === 'black' ? Math.round(wallPrint(WALLBLACK)) : 250, line: s.edge === 'white' };
}
function wallPut(i, w) { // one frame: the picture, and its plate. w: an entry of the list, or null
  if (HV.wall && i === HV.i) w = HV.draft;   // the final view stands before this frame (hang.js)
  const A = LOBBY.ART, D = WALL.d, [x0, y0, S] = A.pic(i), row = y => (A.H - 1 - y) * A.W, fit = w && !w.bad ? wallFit(w.across, w.down, wallStyle(w)) : wallFit(1, 1, WALLPLAIN); if (w && w.fit) Object.assign(fit, w.fit); wallFrame(i, fit.fw, fit.fh); for (let y = 0; y < S; y++) D.fill(fit.mat, row(y0 + y) + x0, row(y0 + y) + x0 + S);
  if (w && w.p && !w.bad) {
    const bw = Math.max(6, Math.round(S * (fit.box[2] - fit.box[0]))), bh = Math.max(6, Math.round(S * (fit.box[3] - fit.box[1]))), o = fit.line ? 1 : 0, x1 = x0 + (S - bw >> 1), y1 = y0 + (S - bh >> 1), W = w.w, H = w.h, g = (x, y) => wallGrey(w.p, y * W + x);
    for (let y = -o; y < bh + o; y++) for (let x = -o; x < bw + o; x++) { let v; if (x < 0 || y < 0 || x === bw || y === bh) v = 196; else { const u = Math.max(0, Math.min(W - 1, (x + 0.5) * W / bw - 0.5)), t = Math.max(0, Math.min(H - 1, (y + 0.5) * H / bh - 0.5)), a = Math.floor(u), b = Math.floor(t), a1 = Math.min(W - 1, a + 1), b1 = Math.min(H - 1, b + 1), f = u - a, e = t - b; v = wallTone((g(a, b) * (1 - f) + g(a1, b) * f) * (1 - e) + (g(a, b1) * (1 - f) + g(a1, b1) * f) * e); } D[row(y1 + y) + x1 + x] = v; }
  }
  const [lx, ly, lw, lh] = A.label(i), c = WALL.lc || (WALL.lc = document.createElement('canvas')); c.width = lw; c.height = lh; const q = c.getContext('2d', { willReadFrequently: true }); q.fillStyle = '#fbfbf9'; q.fillRect(0, 0, lw, lh); q.fillStyle = '#1b1a19'; q.textAlign = 'center'; const [a, b] = wallPlate(w), F = '500 $px Oswald, "Arial Narrow", sans-serif';
  const px = ldFit(q, a, lw - 14, b ? 44 : 50, F); q.fillText(a, lw / 2, b ? 28 + px * 0.36 : lh / 2 + px * 0.36); if (b) { q.fillStyle = '#4b463d'; ldFit(q, b, lw - 14, 29, F.replace('500', '400')); q.fillText(b, lw / 2, 79); } const id = q.getImageData(0, 0, lw, lh).data; for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) D[row(ly + y) + lx + x] = id[(y * lw + x) * 4];
}
function wallPlate(w) { if (!w) return WALL.state === 'loading' ? ['', ''] : WALL.state === 'error' ? ['The gallery does not answer', 'Come back later'] : ['Hang your own', WALL.total || wallHung().length ? '' : 'Be the first']; if (w.bad) return ['Taken down', 'It is not what stands in its book']; return [w.title || 'Without a title', w.painter ? 'by ' + w.painter : w.mine ? 'by you' : '']; }
function wallShow() { for (let i = 0; i < 12; i++) wallPut(i, WALL.list[i]); LD.tex.art.needsUpdate = true; LOB.bust++; wallDull(); }
function wallHangAll(list) { WALL.list.fill(null); list.slice(0, 12).forEach((w, k) => { WALL.list[WALLORD[k]] = w; }); wallShow(); }

// ---------- the list ----------
function wallEntry(o) { // from the store or from this device -> what a frame needs, or null if it makes no sense
  const n = (v, m) => Number.isInteger(v) && v >= 1 && v <= m, w = { id: String(o.id || ''), code: String(o.code || ''), title: String(o.title || '').slice(0, 40), painter: String(o.painter || '').slice(0, 16), across: o.across, down: o.down, w: o.width, h: o.height, p: null, mine: !!o.mine, rows: o.rows || null, hang: n(o.hang, 5) ? o.hang : 0 }; if (!n(w.across, 400) || !n(w.down, 400) || w.across * w.down > 400) return null;
  // a GIF moves: its small frames come from the store (film) or from this device (local)
  if (n(o.frames, 100000) && n(o.shots, 64) && n(o.fw, 128) && n(o.fh, 128)) w.anim = { frames: o.frames, shots: o.shots, url: typeof o.film === 'string' && /^\/g\/film\/[\w?=&.-]+$/.test(o.film) ? o.film : '' }; if (o.local) w.local = w.id; return w;
}
const wallMine = () => wallHung().map(o => { const w = wallEntry(Object.assign({ mine: true }, o)); if (w) try { w.p = wallBytes(o.preview); if (w.p.length < Math.ceil(w.w * w.h / 2)) return null; } catch (e) { return null; } return w; }).filter(Boolean);
// A picture of the visitor's was just hung in the shared gallery: the list is read again, past the browser's kept copy of it (the store lets it be kept a minute).
function wallFresh(page) { WALL.fresh = true; if (LOB.built) wallLoad(page || 1); else WALL.state = 'new'; }
async function wallLoad(page) {
  const at = wallStore(), mine = page === 1 ? wallMine() : [], turn = WALL.turn = {}; WALL.page = page; if (!at) { WALL.state = 'none'; WALL.pages = 1; WALL.total = 0; wallHangAll(mine); return; }
  WALL.state = 'loading'; wallHangAll(mine); let j = null; const get = async (u, f) => { const c = new AbortController(), t = setTimeout(() => c.abort(), 15000); try { const r = await fetch(u, { signal: c.signal, credentials: 'omit', cache: WALL.fresh ? 'reload' : 'default' }); if (!r.ok) throw new Error('HTTP ' + r.status); return await f(r); } finally { clearTimeout(t); } };
  try { j = await get(at + '/g?page=' + page, r => r.json()); } catch (e) { if (WALL.turn !== turn) return; WALL.state = 'error'; WALL.retry = performance.now() + 60000; wallHangAll(mine); lobSigns(); return; } if (WALL.turn !== turn) return;
  WALL.pages = Math.max(1, j.pages | 0); WALL.total = j.total | 0; const no = wallNope().concat([...WALL.gone]), L = mine.concat((Array.isArray(j.paintings) ? j.paintings : []).filter(o => o && !no.includes(o.id)).map(wallEntry).filter(Boolean)).slice(0, 12); WALL.state = 'ok'; WALL.fresh = false; wallHangAll(L); lobSigns();
  await Promise.all(L.map(async w => { if (w.p || !/^[2-9A-HJKMNP-Z]{4,32}$/.test(w.id)) return; try { const o = (j.paintings.find(q => q.id === w.id) || {}).preview, u = typeof o === 'string' && /^\/g\/preview\/[\w?=&.-]+$/.test(o) ? o : '/g/preview/' + w.id, b = new Uint8Array(await get(at + u, r => r.arrayBuffer())); w.w = b[0] << 8 | b[1]; w.h = b[2] << 8 | b[3]; if (w.w < 1 || w.h < 1 || w.w > 320 || w.h > 320 || b.length < 4 + Math.ceil(w.w * w.h / 2)) return; w.p = b.subarray(4); } catch (e) { return; } if (WALL.turn !== turn) return; const i = WALL.list.indexOf(w); if (i >= 0) { wallPut(i, w); LD.tex.art.needsUpdate = true; LOB.bust++; } }));
}
async function wallTurn(d, walked) { // through the door at the end: the same wing with the next twelve
  if (WALL.turning || !wallMore()) return; WALL.turning = true; await lobFade(1); const p = (WALL.page - 1 + d + WALL.pages) % WALL.pages + 1, g = LOBBY.GAL; Object.assign(LOB.me, { x: (g.x0 + g.x1) / 2, z: g.z0 + 1.6, yaw: Math.PI, pitch: 0 }); LOB.at.next = 0; const w = wallLoad(p); await Promise.race([w, new Promise(r => setTimeout(r, 2500))]); lobFade(0); WALL.turning = false; void walked;
}
// what the painter (or anybody) hangs here: { title, painter, across, down, width, height, preview (4 bits a dot, base64 or bytes), code } and, if there is no code yet, rows: the lines of letters. It stays on this device
function wallHang(o) {
  if (!o) return false; const b = wallBytes(o.preview || []), had = wallHung(), e = { id: o.id || 'me' + Date.now().toString(36), title: String(o.title || '').slice(0, 40), painter: String(o.painter || '').slice(0, 16), across: o.across | 0, down: o.down | 0, width: o.width | 0, height: o.height | 0, code: o.code || '' }; if (!wallEntry(Object.assign({}, e)) || b.length < Math.ceil(e.width * e.height / 2) || !b.length) return false;
  let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); e.preview = btoa(s); if (o.rows) e.rows = o.rows; if (o.local) { e.local = true; for (const k of ['frames', 'shots', 'fw', 'fh']) if (o[k]) e[k] = o[k]; } const L = had.filter(x => x.id !== e.id), place = had.findIndex(x => x.id === e.id); L.splice(Math.max(0, place), 0, e);   /* changed: it stays where it hangs */ while (L.length && !LS.set('hung', L.slice(0, 12))) L.pop(); const kept = L.slice(0, 12).map(x => x.id); for (const x of had) if (!kept.includes(x.id)) { IDB.del('gal-src-' + x.id); if (x.local) IDB.del('gal-' + x.id); } if (!kept.includes(e.id)) return false; if (LOB.built) { if (WALL.page === 1) wallLoad(1); } else WALL.state = 'new'; return true;
}

// ---------- the real pages ----------
const WALLINK = { d: null, a: null, b: null };
function wallInk() { // how dark each letter is, and the letters themselves as a strip (24 x 48 dots each)
  if (WALLINK.d) return WALLINK; const c = document.createElement('canvas'), W = 24, H = 48; c.width = W * 95; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#1d1712'; g.font = '40px "Xanh Mono", ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; for (let i = 0; i < 95; i++) { g.save(); g.beginPath(); g.rect(i * W, 0, W, H); g.clip(); g.fillText(String.fromCharCode(32 + i), (i + 0.5) * W, 36); g.restore(); }
  const p = g.getImageData(0, 0, c.width, H).data, d = new Float32Array(95); for (let y = 0; y < H; y++) for (let x = 0; x < c.width; x++) d[x / W | 0] += p[(y * c.width + x) * 4 + 3] / 255; const top = Math.max(...d); for (let i = 0; i < 95; i++) d[i] = Math.min(1, d[i] / top * 1.12); return Object.assign(WALLINK, { d, a: c });
}
const wallSlim = () => WALLINK.b || (WALLINK.b = BabelLetters.strip(24, '#231b13', 'Thin')), wallRest = c => c * 0.5 / (1 - 0.5 * c);   // the same strip in the size the player prints them; and the grey that has to lie round such slim letters so that they are as dark as in the player (as in lobby-sharp.js)
// letters -> grey dots, 0 white .. 1 black. at(x, y): the letter (0..94) at a column and line of the whole picture
function wallShade(at, cols, lines, W, H, ink) { const d = ink || wallInk().d, o = new Float32Array(W * H), n = new Float32Array(W * H); if (W >= cols && H >= lines) { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) o[y * W + x] = d[at(Math.min(cols - 1, x * cols / W | 0), Math.min(lines - 1, y * lines / H | 0))]; return o; } for (let l = 0; l < lines; l++) { const y0 = l * H / lines, ya = Math.floor(y0), yb = Math.max(ya, Math.ceil((l + 1) * H / lines) - 1); for (let c = 0; c < cols; c++) { const v = d[at(c, l)], xa = Math.floor(c * W / cols), xb = Math.max(xa, Math.ceil((c + 1) * W / cols) - 1); for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) { o[y * W + x] += v; n[y * W + x]++; } } } for (let i = 0; i < o.length; i++) if (n[i]) o[i] /= n[i]; return o; }
function wallPreview(at, nx, ny, style) { // the small picture that is kept, 4 bits a dot: at most 320 dots a side and 40,960 bytes in all (the store's limits). style: how it hangs, in the last half byte (wallStyle)
  const no = wallStyleNo(style), k = Math.min(320 / Math.max(nx, ny), Math.sqrt(81920 / (nx * ny))), odd = v => no && v % 2 === 0 ? v - 1 : v, W = odd(Math.max(8, Math.floor(nx * k + 1e-9))), H = odd(Math.max(8, Math.floor(ny * k + 1e-9))), o = wallShade(at, nx * 80, ny * 40, W, H), b = new Uint8Array(Math.ceil(W * H / 2)); for (let i = 0; i < W * H; i++) { const v = Math.round(15 * (1 - o[i])); b[i >> 1] |= i & 1 ? v : v << 4; } if (no) b[b.length - 1] |= no; return { width: W, height: H, preview: b };
}
const wallCover = (t, p) => { const m = /^A picture in letters: (\d{1,3}) across, (\d{1,3}) down/.exec(BM.textOf(t, p * BM.PAGE + 160, p * BM.PAGE + 240)); return m && [+m[1], +m[2]]; };   // the painter's cover of a drawing of several pages (paint.js)
const wallKept = new Map();
function wallPages(w) { // the letters of a painting out of its book: { at(x, y), c, page, open() }
  let p = wallKept.get(w); if (p) return p;
  p = (async () => {
    if (w.local) { const k = await wallKeptGif(w.local); if (!k) throw new Error('it is no longer on this device'); const data = await BabelShare.unpackEntry(k.text), meta = BabelFlip.clean(data.head.flip), text = data.text; if (!meta) throw new Error('it cannot be read');
      const vols = []; for (let v = 0; v * BM.N < text.length; v++) { const c = new Uint8Array(BM.N), at = v * BM.N, len = Math.min(BM.N, text.length - at); for (let i = 0; i < len; i++) c[i] = text.charCodeAt(at + i) - 32; vols.push({ content: c }); }
      return { at: (x, y) => vols[0].content[((y / 40 | 0) * w.across + (x / 80 | 0)) * BM.PAGE + (y % 40) * 80 + x % 80], page: 0, meta, vols, find: async () => { await workerUp; const q = await call('find', { text, start: 0, mode: 'unbroken', surround: 'blank', seed: 0 }), c = q.vols[0].coords; c.floor = BM.sNorm(c.floor); c.seg = BM.sNorm(c.seg); c.r = placeRecipe(c.floor, c.seg); vols[0].c = c; return c; } }; }
    if (w.rows) { const R = w.rows; return { at: (x, y) => { const v = R[y] ? R[y].charCodeAt(x) - 32 : 0; return v >= 0 && v < 95 ? v : 0; }, page: 0, find: async () => { const t = []; for (let j = 0; j < w.down; j++) for (let i = 0; i < w.across; i++) for (let l = 0; l < 40; l++) t.push((R[j * 40 + l] || '').slice(i * 80, i * 80 + 80).padEnd(80)); await workerUp; const text = t.join(''), q = await call('find', { text, start: 0, mode: 'unbroken', surround: 'blank', seed: 0 }), c = q.vols ? q.vols[0].coords : q.coords, floor = BM.sNorm(c.floor), seg = BM.sNorm(c.seg); return { side: c.side, shelf: c.shelf, vol: c.vol, floor, seg, r: { b: { k: 'f', t: text.length <= MAXSTORE ? text : '', st: 0, md: 'unbroken', fl: 'blank', sd: 0, v: 0, big: text.length > MAXSTORE || undefined }, df: 0, ds: 0 } }; } }; }
    const got = BabelShare.find('#' + w.code); if (!got) throw new Error('its line cannot be read'); const ref = await shareRead(got); let c, content, runs;
    if (ref.head) { const o = await shareOwn(ref); c = o.c; content = o.b.content; } else { [c, runs] = await sharePlace(ref); content = (await call('open', { c: { side: c.side, shelf: c.shelf, vol: c.vol, floor: plain(c.floor), seg: plain(c.seg) } })).content; }
    let page = ref.page || 0, n = w.across * w.down; if (n > 1) { const q = wallCover(content, page); if (q && q[0] === w.across && q[1] === w.down) page++; } if (page + n > BM.PAGES) page = Math.max(0, BM.PAGES - n);
    const flip = w.anim && !ref.head && BabelFlip.found({ c, content });
    return { at: (x, y) => content[(page + (y / 40 | 0) * w.across + (x / 80 | 0)) * BM.PAGE + (y % 40) * 80 + x % 80], page: ref.page || 0, first: page, c, runs, ref, content, meta: flip ? flip.meta : null, vols: flip ? flip.vols.map((v, i) => Object.assign(v, i === flip.k ? { content } : null)) : null, find: async () => c };
  })(); wallKept.set(w, p); p.catch(() => wallKept.delete(w)); while (wallKept.size > 3) wallKept.delete(wallKept.keys().next().value); return p;
}
// does the small picture show what stands in the book? Both as 40 x 40 dots: they have to rise and fall together
function wallSame(w, at) {
  const N = 40, b = wallShade(at, w.across * 80, w.down * 40, N, N), a = new Float32Array(N * N), n = new Float32Array(N * N); const sw = Math.max(N, w.w), sh = Math.max(N, w.h); for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { const i = (y * N / sh | 0) * N + (x * N / sw | 0); a[i] += 1 - wallGrey(w.p, (y * w.h / sh | 0) * w.w + (x * w.w / sw | 0)); n[i]++; } for (let i = 0; i < a.length; i++) a[i] = n[i] ? a[i] / n[i] : 0;
  const st2 = v => { const m = v.reduce((s, q) => s + q, 0) / v.length; return [m, Math.sqrt(v.reduce((s, q) => s + (q - m) * (q - m), 0) / v.length)]; }, [ma, sa] = st2(a), [mb, sb] = st2(b); if (sa < 0.012 && sb < 0.012) return Math.abs(ma - mb) < 0.35; if (sa < 0.006 || sb < 0.006) return false; let r = 0; for (let i = 0; i < a.length; i++) r += (a[i] - ma) * (b[i] - mb); return r / (a.length * sa * sb) > 0.4;
}
function* wallDraw(cv, at, nx, ny, real, ink) { // the whole picture in letters, as fine as the canvas allows. real: as dark as the player prints them
  const cols = nx * 80, lines = ny * 40, W = cv.width, H = cv.height, g = cv.getContext('2d'), cw = W / cols, ch = H / lines, k = wallInk(), own = cw < 4 && ink, S = wallShade(at, cols, lines, Math.min(W, cols), Math.min(H, lines), own),   /* ink: the share of each letter as the player prints it, where letters are too small to be drawn one by one */
    w = Math.min(W, cols), h = Math.min(H, lines), t = document.createElement('canvas'); t.width = w; t.height = h; yield; const q = keptPen(t), id = q.createImageData(w, h), full = cw < 4 || real ? 1 : 0.55;
  for (let i = 0; i < S.length; i++) { const c = real && !own ? wallInked(S[i]) : S[i], v = 1 - (real && cw >= 4 ? wallRest(c) : c) * full; id.data[i * 4] = 29 + 226 * v; id.data[i * 4 + 1] = 23 + 229 * v; id.data[i * 4 + 2] = 18 + 226 * v; id.data[i * 4 + 3] = 255; } q.putImageData(id, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(t, 0, 0, W, H); if (cw < 4) return; yield; const strip = real ? wallSlim() : k.a;
  for (let l = 0; l < lines; l++) { for (let c = 0; c < cols; c++) { const v = at(c, l); if (v) g.drawImage(strip, v * 24, 0, 24, 48, c * cw, l * ch, cw, ch); } if (l % 8 === 7) yield; }
}
async function wallSlow(gen) { let t = performance.now(), r; do { r = gen.next(); if (performance.now() - t > 8) { await startPause(); t = performance.now(); } } while (!r.done); }

// the picture part of frame i alone, as a sheet just before the wall's. uvOf(u, v): where in its texture a point of the picture (0..1, v from below) lies
function wallFace(i, w, t, uvOf, out) { const f = wallFit(w.across, w.down, wallStyle(w)); return wallPlane(i, (f.box[2] - f.box[0]) * f.fw, (f.box[3] - f.box[1]) * f.fh, t, uvOf, out || 0.0015); }
function wallPlane(i, w, h, t, uvOf, out) { // a sheet of w x h metres in the middle of frame i, a little before it, lit as the frame's picture is
  const p = LOB.B.parts.find(q => q.art === i && !q.label), B = LOB.B, white = [(B.LM.W - 1.5) / B.LM.W, (B.LM.H - 1.5) / B.LM.H], q = ldPiece(p, LOB.light.V, white), A = LOBBY.ART.pic(i), uv = new Float32Array(q.uv), fx = w / LOBBY.PIC, fy = h / LOBBY.PIC;
  for (let j = 0; j < uv.length; j += 2) { const u = (uv[j] * LOBBY.ART.W - A[0] - 0.5) / (A[2] - 1), v = 1 - ((1 - uv[j + 1]) * LOBBY.ART.H - A[1] - 0.5) / (A[3] - 1), o = uvOf(u, v); uv[j] = o[0]; uv[j + 1] = o[1]; } q.uv = uv; const pos = new Float32Array(q.position), n = p.g.attributes.normal.array, U = LOB.B.picks.find(x => x.what === 'picture' && x.n === i), cx = U.x, cz = U.z, cy = LOBBY.PICY; for (let j = 0; j < pos.length; j += 3) { const dx = pos[j] - cx, dz = pos[j + 2] - cz, a = dx * U.c - dz * U.s, b = dx * U.s + dz * U.c; pos[j] = cx + a * fx * U.c + b * U.s + n[j] * out; pos[j + 2] = cz - a * fx * U.s + b * U.c + n[j + 2] * out; pos[j + 1] = cy + (pos[j + 1] - cy) * fy; } q.position = pos;
  const mesh = new THREE.Mesh(ldGeometry([q]), ldMaterial(t, 'gal', { u: { uArt: ldPicture() } })); mesh.renderOrder = 1; return mesh;
}
// A frame in the shape of its picture: the twelve are part of the room's large shapes, so the corners of this one are moved there. The rail keeps its width, the plate stays as far
// under it and the lamp as far over it as they were
function wallPieces() { // where the pieces of each frame lie in those shapes
  if (WALL.pieces && WALL.piecesOf === LD.batches[0]) return WALL.pieces; const at = new Map(), out = Array.from({ length: 12 }, () => []); WALL.piecesOf = LD.batches[0]; WALL.size = [];
  for (const late of [false, true]) for (const p of LOB.B.parts) { if (p.slot || p.leaf || p.fan || !!p.free !== late) continue; const k = p.room + '|' + LOBBY.FIN[p.fin].t, a = at.get(k) || 0, m = /^pic(\d+)$/.exec(p.id); at.set(k, a + p.n); if (m && out[+m[1]]) out[+m[1]].push({ p, at: a, mesh: LD.batches.find(b => b.userData.k === k) }); }
  let n = 0; for (const l of LOB.B.lamps) { if (l.strip) continue; const own = l.spot && LOB.B.picks.find(x => x.what === 'picture' && Math.hypot(x.x - l.x, x.z - l.z) < 0.5); if (own) out[own.n].push({ halo: n * 6, y: l.y }); n++; } return WALL.pieces = out;
}
const wallTouch = (a, from, count) => { const r = a.updateRange, z = r.count < 0 ? [from, from + count] : [Math.min(r.offset, from), Math.max(r.offset + r.count, from + count)]; r.offset = z[0]; r.count = z[1] - z[0]; a.needsUpdate = true; };   // (three.js sets the count to -1 once it is on the chip)
function wallLight(i, U, open) { // the wall's light was worked out with a square frame before it, so it is dark behind that. Under a frame of another shape the light round about goes on over the place
  const B = LOB.B, s = B.surfs.find(s => { const d = [U.x - s.O[0], LOBBY.PICY - s.O[1], U.z - s.O[2]], at = k => d[0] * s[k][0] + d[1] * s[k][1] + d[2] * s[k][2]; if (Math.abs(s.V[1] - 1) > 1e-6 || at('U') < 0.7 || at('U') > s.mw - 0.7) return false; const n = Math.hypot(d[0] - at('U') * s.U[0], d[2] - at('U') * s.U[2]); return n < 0.12; }), t = LD.tex.light; if (!s || !t) return;
  const d = [U.x - s.O[0], 0, U.z - s.O[2]], u = d[0] * s.U[0] + d[2] * s.U[2], k = B.LM.k, W = B.LM.W, D = t.image.data, base = LOB.light.L, px = (a, b) => [Math.round(s.x + 1 + (u + a) * k), Math.round(s.y + 1 + (LOBBY.PICY + b) * k)], [x0, y0] = px(-0.76, -1.02), [x1, y1] = px(0.76, 0.74);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) for (let c = 0; c < 2; c++) { const o = (y * W + x) * 2 + c; if (!open) { D[o] = base[o]; continue; } const at = (X, Y) => base[(Y * W + X) * 2 + c], f = (x - x0) / (x1 - x0), g = (y - y0) / (y1 - y0); D[o] = Math.max(0, Math.min(255, at(x0, y) * (1 - f) + at(x1, y) * f + at(x, y0) * (1 - g) + at(x, y1) * g - (at(x0, y0) * (1 - f) * (1 - g) + at(x1, y0) * f * (1 - g) + at(x0, y1) * (1 - f) * g + at(x1, y1) * f * g))); }
  t.needsUpdate = true;
}
function wallFrame(i, fw, fh) {
  if (!LD.batches.length || !LD.halo || !LOB.B) return; const L = wallPieces()[i], P = LOBBY.PIC, was = WALL.size[i] || [P, P]; if (Math.abs(was[0] - fw) + Math.abs(was[1] - fh) < 1e-4) return; WALL.size[i] = [fw, fh]; const U = LOB.B.picks.find(x => x.what === 'picture' && x.n === i), dw = (fw - P) / 2, dh = (fh - P) / 2; if (!U) return;
  for (const q of L) {
    if (q.halo != null) { const a = LD.halo.geometry.attributes.position; for (let j = 0; j < 6; j++) a.array[(q.halo + j) * 3 + 1] = q.y + dh; wallTouch(a, q.halo * 3, 18); continue; }
    const a = q.mesh && q.mesh.geometry.attributes.position, src = q.p.g.attributes.position.array, low = q.p.label || q.p.fin === 'white'; if (!a) continue;
    for (let j = 0; j < src.length; j += 3) { const lx = (src[j] - U.x) * U.c - (src[j + 2] - U.z) * U.s, ly = src[j + 1] - LOBBY.PICY; let mx = 0, my = 0; if (low) my = -dh; else if (q.p.art != null) { mx = lx * (fw / P - 1); my = ly * (fh / P - 1); } else if (ly > P / 2 + 0.06) my = dh; else { mx = Math.sign(lx) * dw; my = Math.sign(ly) * dh; } const o = q.at * 3 + j; a.array[o] = src[j] + mx * U.c; a.array[o + 1] = src[j + 1] + my; a.array[o + 2] = src[j + 2] - mx * U.s; }
    wallTouch(a, q.at * 3, src.length);
  }
  wallLight(i, U, Math.abs(dw) + Math.abs(dh) > 1e-4); const top = LOBBY.PICY + fh / 2 + 0.04, low = LOBBY.PICY - fh / 2 - 0.3; Object.assign(U, { hx: Math.max(0.55, fw / 2 + 0.04), hy: (top - low) / 2, y: (top + low) / 2 }); LOB.bust++;
}

// ---------- GIFs move ----------
// The small frames of each lie side by side in one picture (the atlas), made once, in small slices, when you come near; playing only moves the place read
// in it. Only those near and in view play. What is far away is given back.
const FILM = new Map(), FILMBYTES = new Map();   // entry of the wall -> { state, film, mesh, tex, shot }; address -> bytes, once fetched
const filmStats = { built: 0, slices: 0, worst: 0, steps: 0 };
function wallFilmDrop(w) { const f = FILM.get(w); if (!f) return; FILM.delete(w); f.dead = true; if (f.mesh) { LD.scene.remove(f.mesh); f.mesh.geometry.dispose(); f.mesh.material.dispose(); f.tex.dispose(); if (f.mesh.visible) LOB.bust++; } }
async function filmBytes(w) {
  if (w.local) { const k = await wallKeptGif(w.local); return k && k.film; }
  const u = w.anim.url; if (!u) return null; let b = FILMBYTES.get(u); if (b) return b; const c = new AbortController(), t = setTimeout(() => c.abort(), 30000);
  try { const r = await fetch(wallStore() + u, { signal: c.signal, credentials: 'omit' }); if (!r.ok) throw new Error('HTTP ' + r.status); b = new Uint8Array(await r.arrayBuffer()); } finally { clearTimeout(t); }
  if (b.length > 210000) return null; FILMBYTES.set(u, b); while (FILMBYTES.size > 24) FILMBYTES.delete(FILMBYTES.keys().next().value); return b;
}
async function filmMake(i, w, f) {
  const film = BabelGal.filmRead(await filmBytes(w)); if (!film || film.shots !== w.anim.shots || f.dead) return;
  const { fw, fh, shots, bytes, dots } = film, rim = 4, cw = fw + 2 * rim, ch = fh + 2 * rim, cols = Math.ceil(Math.sqrt(shots)), rows = Math.ceil(shots / cols), W = cols * cw, H = rows * ch, D = new Uint8Array(W * H).fill(250), tone = Uint8Array.from({ length: 16 }, (_, i) => Math.round(wallTone(i / 15))); w.anim.dots = Math.max(fw, fh); let t = performance.now(), a = t;
  for (let k = 0; k < shots; k++) {
    const x0 = (k % cols) * cw, y0 = (k / cols | 0) * ch; for (let y = 0; y < ch; y++) { const row = (H - 1 - y0 - y) * W + x0, at = Math.max(0, Math.min(fh - 1, y - rim)) * fw; for (let x = 0; x < cw; x++) { const o = at + Math.max(0, Math.min(fw - 1, x - rim)), v = dots[k * bytes + (o >> 1)]; D[row + x] = tone[o & 1 ? v & 15 : v >> 4]; } }
    const now = performance.now(); if (now - t > 4) { filmStats.worst = Math.max(filmStats.worst, now - a); filmStats.slices++; await startPause(); if (f.dead) return; t = a = performance.now(); }
  }
  const tex = new THREE.DataTexture(D, W, H, THREE.LuminanceFormat); { const mip = renderer.capabilities.isWebGL2; Object.assign(tex, { magFilter: THREE.LinearFilter, minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, generateMipmaps: mip, anisotropy: 4, unpackAlignment: 1 }); } tex.needsUpdate = true; for (let n = 0; n < 80 && !w.p && !f.dead; n++) await new Promise(r => setTimeout(r, 60));   /* how it hangs comes with the small picture */ await startPause(); if (f.dead || !LOB.on) { tex.dispose(); return; }
  a = performance.now(); renderer.initTexture(tex); const mesh = wallFace(i, w, tex, (u, v) => [(rim + Math.max(0, Math.min(1, u)) * fw) / W, (H - ch + rim + Math.max(0, Math.min(1, v)) * fh) / H]); mesh.material.uniforms.uArt = ldPicture(0, 1, true); mesh.visible = false; LD.scene.add(mesh); Object.assign(f, { film, tex, mesh, cols, W, H, cw, ch, shot: -1, state: 'ok' }); filmStats.built++; filmStats.worst = Math.max(filmStats.worst, performance.now() - a);
}
function wallFilms() {
  const m = LOB.me, here = lobRoom(m) === 'gal', now = performance.now(); let making = 0; for (const [w, f] of FILM) { if (!here || w.bad || !WALL.list.includes(w)) wallFilmDrop(w); else if (f.state === 'making') making++; } if (!here) return;
  const fx = -Math.sin(m.yaw), fz = -Math.cos(m.yaw);
  for (const p of LOB.B.picks) {
    if (p.what !== 'picture') continue; const w = WALL.list[p.n]; if (!w || !w.anim || w.bad || HV.wall && p.n === HV.i) continue; const dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz), front = -dx * p.s - dz * p.c > 0.15; let f = FILM.get(w);
    if (f && d > 11) { wallFilmDrop(w); continue; }
    if (!f) { if (d < 8 && front && making < 2 && !(w.retry > now)) { FILM.set(w, f = { state: 'making' }); making++; filmMake(p.n, w, f).then(() => { if (!f.mesh) f.state = 'none'; }, () => { if (FILM.get(w) === f) FILM.delete(w); w.retry = performance.now() + 20000; }); } continue; }
    if (f.state !== 'ok') continue; const see = front && d < 7 && (d < 1.6 || (dx * fx + dz * fz) / d > 0.3);
    if (see !== f.mesh.visible) { f.mesh.visible = see; LOB.bust++; }
    if (!see) continue; const k = BabelGal.shotAt(f.film, now); if (k !== f.shot) { f.shot = k; f.mesh.material.uniforms.uOff.value.set((k % f.cols) * f.cw / f.W, -(k / f.cols | 0) * f.ch / f.H); filmStats.steps++; LOB.bust++; }
  }
}
// do the small frames show what stands in the books? A few of them are looked at
async function wallFilmSame(w, P) {
  const meta = P.meta, f = BabelGal.filmRead(await filmBytes(w)); if (!meta || !f) return false; if (meta.w !== w.across || meta.h !== w.down || meta.n !== w.anim.frames || f.shots !== w.anim.shots) return false; const per = meta.w * meta.h;
  for (const s of [0, f.shots >> 1, f.shots - 1]) { const first = Math.floor(s * meta.n / f.shots) * per; for (let p = first; p < first + per; p++) if (P.vols[p / BM.PAGES | 0]) await BabelFlip.contentOf(P.vols[p / BM.PAGES | 0]);
    const at = (x, y) => { const p = first + (y / 40 | 0) * w.across + (x / 80 | 0); const v = P.vols[p / BM.PAGES | 0]; return v && v.content ? v.content[(p % BM.PAGES) * BM.PAGE + (y % 40) * 80 + x % 80] : 0; };
    if (!wallSame({ across: w.across, down: w.down, w: f.fw, h: f.fh, p: f.dots.subarray(s * f.bytes, (s + 1) * f.bytes) }, at)) return false; }
  return true;
}
// tap or E on a GIF: the flipbook player, on its books
async function wallPlay(w) {
  w.tapped = true;   /* its book is wanted now: with data saving on it may be drawn finely, too (lobby-sharp.js) */
  try {
    const got = await withWork('Opening its book\u2026', async () => { const P = await wallPages(w); if (!P.meta || !P.vols) throw new Error('its frames are not written down'); return { P, same: wallSame(w, P.at) && await wallFilmSame(w, P) }; }, 60000);
    if (!got.same) { wallBad(w); toast('The picture on the wall is not what stands in its book, so it is not shown.', 4500); return; }
    await BabelFlip.open({ vols: got.P.vols, meta: got.P.meta, name: w.title || 'GIF', about: () => wallOpen(w) });
  } catch (e) { if (!e.cancelled) toast('Its book cannot be opened: ' + e.message, 4500); }
}

function wallBad(w) { w.bad = true; wallFilmDrop(w); const i = WALL.list.indexOf(w); if (i >= 0) { wallPut(i, w); LD.tex.art.needsUpdate = true; LOB.bust++; } }
function wallTick() {
  const now = performance.now(), m = LOB.me, close = m.x > 2.4 && Math.abs(m.z) < 4.5 || lobRoom(m) === 'gal'; wallFilms(); document.body.classList.toggle('ingal', lobRoom(m) === 'gal' && !LOB.leaving);
  if (!HV.wall && close && (WALL.state === 'new' || WALL.state === 'error' && now > WALL.retry)) wallLoad(1).then(() => lobSigns()); sharpTick(now);   // (HV.wall: the final view, hang.js)
}
// ---------- one picture for itself ----------
function wallWhat(p) {
  const w = WALL.list[p.n]; if (!w) return { title: 'An empty frame', acts: [['Hang your own', () => BabelGal.choose()]], near: 4, d: 2.0, plate: true };
  if (w.anim && !w.bad) return { title: w.title || 'Without a title', sub: (w.painter ? 'by ' + w.painter + ', ' : w.mine ? 'by you, ' : '') + 'a GIF of ' + w.anim.frames + ' frames', acts: [['Play', () => wallPlay(w)]], near: 3.6, d: wallStep(p.n), plate: true };
  return { title: w.title || 'Without a title', sub: w.bad ? 'It is not what stands in its book' : (w.painter ? 'by ' + w.painter + ', ' : w.mine ? 'by you, ' : '') + (w.across * w.down === 1 ? 'one page' : w.across + ' x ' + w.down + ' pages'), acts: w.bad ? [] : [['See it whole', () => wallOpen(w)]], near: 3.6, d: wallStep(p.n), plate: true };
}
const wallStep = i => Math.max(2.0, Math.min(3.4, ((WALL.size && WALL.size[i] || [LOBBY.PIC])[0] + 0.16) * innerHeight / (2 * Math.tan(T.fov * Math.PI / 360) * innerWidth)));   // how far from it one stands to see all of its frame
const wallBox = p => [0, p.y, p.hx, p.hy, 0.05];   // the frame and its plate, in the frame's own directions: middle, half sizes
async function wallOpen(w) {
  WALL.open = w; w.tapped = true; const s = $('lobPic'); s.querySelector('h2').textContent = w.title || 'Without a title'; $('lpSub').textContent = wallPlateLine(w); $('lpMsg').textContent = 'Opening its pages\u2026'; $('lpBox').innerHTML = ''; $('lpBox').classList.remove('big'); $('lpBox').classList.remove('hidden'); for (const i of ['lpRead', 'lpWalk']) $(i).disabled = true; $('lpPlay').classList.toggle('hidden', !w.anim); { const own = hangMine(w); $('lpReport').classList.toggle('hidden', !w.id || own || w.mine); $('lpDown').classList.toggle('hidden', !own && !w.mine); $('lpChange').classList.toggle('hidden', !own); } openSheet('lobPic');
  const small = document.createElement('canvas'); if (w.p) { small.width = w.w; small.height = w.h; const g = small.getContext('2d'), id = g.createImageData(w.w, w.h); for (let i = 0; i < w.w * w.h; i++) { const v = 20 + 235 * wallGrey(w.p, i); id.data.set([v, v, v, 255], i * 4); } g.putImageData(id, 0, 0); $('lpBox').appendChild(small); small.style.aspectRatio = w.across + '/' + w.down; }
  try {
    const P = await wallPages(w); if (WALL.open !== w) return; if (w.p && !wallSame(w, P.at)) { wallBad(w); $('lpBox').innerHTML = ''; $('lpBox').classList.add('hidden'); $('lpMsg').textContent = 'The small picture on the wall is not what stands in this book, so it is not shown.'; return; }
    const m = Math.max(w.across, w.down), S = Math.min(2400, Math.max(960, m * 80 * (m > 9 ? 1 : 4))), cv = document.createElement('canvas'); cv.width = Math.round(S * w.across / m); cv.height = Math.round(S * w.down / m); await wallSlow(wallDraw(cv, P.at, w.across, w.down)); if (WALL.open !== w) return; cv.style.aspectRatio = w.across + '/' + w.down; $('lpBox').innerHTML = ''; $('lpBox').appendChild(cv); $('lpMsg').textContent = 'Drawn from the pages of its book. Tap the picture to come closer.'; for (const i of ['lpRead', 'lpWalk']) $(i).disabled = false;
  } catch (e) { if (WALL.open === w) $('lpMsg').textContent = 'Its book cannot be opened: ' + e.message; }
}
const wallPlateLine = w => [w.painter ? 'by ' + w.painter : w.mine ? 'by you' : '', w.across * w.down === 1 ? 'one page' : w.across + ' pages across, ' + w.down + ' down'].filter(Boolean).join(', ');
async function wallBook(fn) { const w = WALL.open; if (!w) return; try { const [P, c] = await withWork('Finding the book\u2026', async () => { const q = await wallPages(w); return [q, await q.find()]; }, 60000); await fn(P, c, w); } catch (e) { if (!e.cancelled) toast('Its book could not be found: ' + e.message, 4500); } }
{
  const s = document.createElement('section'); s.id = 'lobPic'; s.className = 'sheet hidden'; s.setAttribute('aria-label', 'A picture of the gallery');
  s.innerHTML = '<div class="sh-head"><h2></h2><button type="button" data-close aria-label="Close"><svg class="i"><use href="#i-close"/></svg></button></div><div class="sh-body"><p id="lpSub"></p><div id="lpBox"></div><p class="small" id="lpMsg" role="status"></p><button type="button" class="pri wide hidden" id="lpPlay">Play</button><div class="row two"><button type="button" class="pri" id="lpRead">Read</button><button type="button" id="lpWalk">Walk to the real book</button></div><div class="row"><button type="button" id="lpHang">Hang your own</button><button type="button" id="lpReport">Report this picture</button><button type="button" id="lpDown">Take it down</button></div><button type="button" class="wide" id="lpChange">Change how it hangs</button></div>';
  document.body.appendChild(s); s.querySelector('[data-close]').onclick = () => goBack();
  $('lpBox').onclick = e => { const b = $('lpBox'), c = b.querySelector('canvas'); if (!c || PINCH.busy) return; c.style.width = ''; const r = c.getBoundingClientRect(), u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height; b.classList.toggle('big'); const q = c.getBoundingClientRect(), a = b.getBoundingClientRect(); b.scrollLeft = u * q.width - a.width / 2; b.scrollTop = v * q.height - a.height / 2; };
  $('lpRead').onclick = () => wallBook(async (P, c, w) => { await openBookAt(c, { page: P.page, recipe: P.ref && P.ref.w ? null : c.r, runs: P.runs, start: true }); if (st.book && w.title) { st.book.name = w.title; readerHead(); } });
  $('lpWalk').onclick = () => wallBook(async (P, c, w) => { lobKeep(); standBefore(c, w.title); });
  $('lpPlay').onclick = () => WALL.open && wallPlay(WALL.open);
  $('lpHang').onclick = () => { closeAll(); BabelGal.choose(); };
  $('lpChange').onclick = () => hangChange(WALL.open);
  $('lpDown').onclick = () => { const w = WALL.open; if (!w.mine) { hangDown(w); return; } IDB.del('gal-src-' + w.id); if (w.local) { IDB.del('gal-' + w.local); wallMemory.delete(w.local); } LS.set('hung', LS.get('hung', []).filter(x => x.id !== w.id)); goBack(); wallLoad(1); };
  $('lpReport').onclick = async () => {
    const w = WALL.open; if (!w || !await ask({ head: 'Report this picture?', text: 'Its painter is not told. It disappears from this wall for you, and it gets looked at.', yes: 'Report it', no: 'Keep it' })) return;
    let why = ''; try { const r = await fetch(wallStore() + '/g/report/' + encodeURIComponent(w.id), { method: 'POST', credentials: 'omit' }); if (!r.ok) { try { why = (await r.json()).error; } catch (e) { why = 'other'; } } } catch (e) { why = 'offline'; }
    if (why === 'offline' || why === 'busy' || why === 'full') { toast('The report could not be sent just now. Try again later.', 4000); return; } LS.set('reported', wallNope().concat(w.id).slice(-200)); const i = WALL.list.indexOf(w); if (i >= 0) { WALL.list[i] = null; wallPut(i, null); LD.tex.art.needsUpdate = true; LOB.bust++; wallFilms(); } wallDull(); goBack(); toast(why ? 'It is hidden for you. This page may not send reports.' : 'Thank you. It is hidden for you, and it gets looked at.', 4500);
  };
}
/*@dev*/
// dev: twelve drawings of very different size, made of pages of letters
async function wallSample() {
  const S = ' .,:;-~=+*xoXO#%@', R = [], c = (u, v, a, b) => Math.hypot(u - a, v - b), ring = (d, r, w) => Math.max(0, 1 - Math.abs(d - r) / w), cl = v => Math.max(0, Math.min(1, v)), N = BM.mulberry(5), stars = Array.from({ length: 60 }, () => [N(), N() * 0.7, 0.003 + N() * 0.008]);
  const F = [ // u, v: 0..1 across and down (the long side); k = width / height
    ['Moonrise', 'Ida', 1, 1, (u, v) => { const d = c(u, v, 0.62, 0.34); return d < 0.19 ? 0.05 + 0.3 * cl(Math.sin(u * 40) * Math.sin(v * 33) - 0.4) : v > 0.72 ? 0.65 + 0.35 * Math.sin(v * 60 + Math.sin(u * 14) * 2) : cl(0.75 - d * 0.5); }], ['Two eyes', 'Nobody', 1, 1, (u, v) => { const e = a => { const d = c(u, v, a, 0.45); return d < 0.05 ? 1 : ring(d, 0.13, 0.03); }; return Math.max(e(0.3), e(0.7), v > 0.68 ? ring(c(u, v, 0.5, 0.52), 0.3, 0.02) : 0); }],
    ['The long corridor', 'Ben', 3, 2, (u, v) => { const x = Math.abs(u - 0.5), y = Math.abs(v - 0.333), d = Math.max(x, y * 1.5); return cl(ring((Math.log(d + 0.004) * 3.2) % 1 + 1, 0.5, 0.16) + (Math.abs(x - y * 1.5) < 0.004 ? 1 : 0)); }], ['Tower', 'Una', 2, 5, (u, v) => { const x = Math.abs(u - 0.2), w = 0.06 + 0.09 * v; return x < w && v > 0.08 ? ((v * 24 | 0) % 2 ? 0.35 : 0.6) + (x > w - 0.012 ? 0.4 : 0) : cl(0.12 - v * 0.1); }],
    ['Waves', '', 2, 1, (u, v) => cl(0.5 + 0.5 * Math.sin(v * 70 + Math.sin(u * 9) * 5) * (0.3 + v * 1.4))], ['Spiral', 'Ada', 1, 1, (u, v) => { const a = Math.atan2(v - 0.5, u - 0.5), r = c(u, v, 0.5, 0.5); return r < 0.48 ? cl(0.5 + 0.7 * Math.sin(r * 70 - a * 2)) : 0; }], ['Checkers', 'Max', 4, 4, (u, v) => { const x = u * 8 | 0, y = v * 8 | 0, d = Math.hypot(u * 8 - x - 0.5, v * 8 - y - 0.5); return (x + y) % 2 ? y < 3 || y > 4 ? d < 0.36 ? (y < 3 ? 0.95 : 0.2) : 0.55 : 0.55 : 0.04; }],
    ['Night over nine by nine', 'Vera', 9, 9, (u, v) => { for (const s of stars) if (c(u, v, s[0], s[1]) < s[2]) return 0; const h = 0.72 + 0.08 * Math.sin(u * 7) + 0.03 * Math.sin(u * 31); return v > h ? 1 : cl(0.92 - v * 0.55); }], ['All pages at once', 'Emil', 20, 20, (u, v) => { const x = (u - 0.72) * 2.7, y = (v - 0.5) * 2.7; let a = 0, b = 0, n = 0; while (n < 40 && a * a + b * b < 4) { const t = a * a - b * b + x; b = 2 * a * b + y; a = t; n++; } return n === 40 ? 1 : cl(n / 26); }],
    ['A line', 'M', 6, 1, (u, v) => ring(v, 0.083 + 0.05 * Math.sin(u * 22), 0.012)], ['Ball', 'Ossi', 1, 1, (u, v) => { const d = c(u, v, 0.5, 0.48); if (d > 0.36) return v > 0.8 ? cl(0.5 - Math.abs(u - 0.56) * 1.3) : 0; const z = Math.sqrt(0.1296 - d * d) / 0.36; return cl(1.05 - ((0.5 - u) * 1.1 + (0.48 - v) * 1.3 + z * 0.62)); }], ['Window', 'Lea', 1, 2, (u, v) => { const x = u * 2, a = x < 0.08 || x > 0.92 || Math.abs(x - 0.5) < 0.02 || v < 0.04 || v > 0.96 || Math.abs(v - 0.5) < 0.012; return a ? 0.9 : cl(0.35 * Math.sin((u + v) * 18) + 0.1); }]];
  for (const [title, painter, nx, ny, f] of F) { const cols = nx * 80, lines = ny * 40, m = Math.max(nx, ny), rows = []; for (let l = 0; l < lines; l++) { let s = ''; for (let k = 0; k < cols; k++) s += S[Math.max(0, Math.min(16, Math.round(f((k + 0.5) / 80 / m, (l + 0.5) / 40 / m) * 16)))]; rows.push(s); if (l % 40 === 39) await startPause(); } const at = (x, y) => rows[y].charCodeAt(x) - 32, q = wallPreview(at, nx, ny); R.push(Object.assign(wallEntry({ id: 'sample' + R.length, title, painter, across: nx, down: ny, width: q.width, height: q.height, rows }), { p: q.preview })); }
  WALL.turn = {}; WALL.state = 'ok'; WALL.total = 12; WALL.pages = 1; wallHangAll(R); lobSigns(); return R.length;
}
window.BabelWall = { WALL, wallLoad, wallHang, wallPreview, wallPages, wallSame, wallOpen, wallSample, wallTone, wallDraw, wallInk, wallTurn, wallPlay, FILM, filmStats, wallFilms };
/*@/dev*/
