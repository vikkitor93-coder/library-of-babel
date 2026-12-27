/* The lobby: the room's sizes, what stands where, and every shape in it. No DOM, no renderer: the page (lobby.js) and the light baker
   (tools/lobby-bake.js, node) both use it, so the baked light fits vertex by vertex. Uses the helpers of geo.js and props.js.
   Frame, in metres: x to the right and z towards you when you arrive, y up; the far wall (Start, Edges, Random) is at z = -7.
   Nothing in here is part of the library: it has no floor and no segment. */
var LOBBY = (function () {
  'use strict';
  const { cbox, turn, tube, bend, rod, mould, run, flat, poly, grid, merge, mv, ball } = GEO.props, PI = Math.PI;
  const rect = (w, h, x, y) => { x = x || 0; y = y || 0; return [[x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2], [x - w / 2, y - h / 2]]; };

  // ---------- sizes. SPAWN and BOUNDS are what a server for several players has to know (n-live/PROTOCOL.md, see "To change there" at the end of this file) ----------
  const H = 4.3, WALL = 0.4, MAIN = { x0: -6, x1: 6, z0: -7, z1: 7 }, GAL = { x0: 6.4, x1: 11.8, z0: -7, z1: 7 }, ARCH = { z: 0, w: 2.3, spring: 1.95 };
  const BOUNDS = { x0: -600, x1: 1180, z0: -700, z1: 700 };                 // centimetres, as the protocol counts
  const SPAWN = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) SPAWN.push([[0, -0.85, 0.85, -1.7, 1.7][c], 5.75 - r * 0.8]);   // the first is yours when you are alone
  const CASE = { W: 3.0, D: 0.42, Y: [0.15, 0.585, 1.145, 1.725, 2.13], TOP: 2.54, COLS: 5, STEP: 0.545, SLOTS: 10 }, DICTS = { W: 3.0, D: 0.36, ROWS: 5, PER: 23, Y0: 0.17, STEP: 0.41, TOP: 2.17, H: 2.55 },      // the case of dictionaries: how many thick volumes on a shelf, the first shelf, from shelf to shelf, the underside of its front board, its height
    BK = { W: 0.25, H: 0.345, T: 0.036 }, SLIP = { W: 0.30, H: 0.17 };
  const DOOR = { w: 1.46, spring: 2.06 }, PIC = 1.2, PICY = 1.72;

  // ---------- what stands where. The dev version can move, turn, rename or hide any of these (lobby.js); wall: a door sits in that wall and slides along it ----------
  const THINGS = [
    { id: 'start', kind: 'door', name: 'Start', wall: 'far', x: -4.05, z: -7, r: 0 },
    { id: 'edges', kind: 'panel', name: 'Edges', wall: 'far', x: 0, z: -7, r: 0 },
    { id: 'random', kind: 'door', name: 'Random', wall: 'far', x: 4.05, z: -7, r: 0 },
    { id: 'last', kind: 'door', name: 'Last place', wall: 'near', x: 3.3, z: 7, r: 180 },
    { id: 'marks', kind: 'door', name: 'Bookmarks', wall: 'near', x: -3.3, z: 7, r: 180 },
    { id: 'worth', kind: 'case', name: 'Worth reading', x: -6, z: -4.2, r: 90 },
    { id: 'curios', kind: 'case', name: 'Curiosities', x: 6, z: -4.2, r: -90 },
    { id: 'pairs', kind: 'case', name: 'Side by side', x: -6, z: 3.9, r: 90 },
    { id: 'yours', kind: 'case', name: 'Your books', x: 6, z: 3.9, r: -90 },
    { id: 'find', kind: 'desk', name: 'Find a book', x: -1.78, z: 0.75, r: 12 },
    { id: 'code', kind: 'desk', name: 'Type a code or number', x: 1.78, z: 0.75, r: -12 },
    { id: 'paint', kind: 'easel', name: 'Paint a page', x: 3.5, z: -1.2, r: -26 },
    { id: 'table', kind: 'table', name: 'Shared with you', x: 0, z: -2.4, r: 0 },
    { id: 'dicts', kind: 'dicts', name: 'Dictionaries', x: -6, z: 0, r: 90 },
    { id: 'bench', kind: 'bench', name: 'Bench', x: 8.81, z: 0, r: 90 }
  ].concat(Array.from({ length: 12 }, (_, i) => ({ id: 'pic' + i, kind: 'frame', name: 'Frame ' + (i + 1), x: 0, z: 0, r: 0 })));      // a frame of the gallery: x is how far it hangs from its usual place, along its wall

  // ---------- finishes. t: which picture (marble, carpet, paper = the sheet with slips, covers, spines and a white spot, signs, art, clock); g: gloss, r: roughness, m: metal ----------
  const FIN = {
    marble: { t: 'marble', c: '#f7f8fd', g: 0.6, r: 0.3, m: 0, a: 0.68 }, floor: { t: 'marble', c: '#e6e8ee', g: 1, r: 0.09, m: 0, a: 0.6 }, carpet: { t: 'carpet', c: '#c2c5ca', g: 0, r: 1, m: 0, a: 0.115 },
    steel: { t: 'paper', c: '#a9abac', g: 1, r: 0.36, m: 1, a: 0.4 }, red: { t: 'paper', c: '#8f5145', g: 0.55, r: 0.42, m: 0, a: 0.16 }, black: { t: 'paper', c: '#121110', g: 0.8, r: 0.2, m: 0, a: 0.02 },
    leather: { t: 'paper', c: '#ededec', g: 0.55, r: 0.42, m: 0, a: 0.74 }, gilt: { t: 'paper', c: '#f3d58c', g: 1, r: 0.33, m: 1, a: 0.4 }, paper: { t: 'paper', c: '#fbf8f0', g: 0, r: 1, m: 0, a: 0.78 }, white: { t: 'paper', c: '#f4f4f2', g: 0.4, r: 0.5, m: 0, a: 0.8 },
    slip: { t: 'paper', c: '#ffffff', g: 0, r: 1, m: 0, a: 0.75 }, spine: { t: 'paper', c: '#ededec', g: 0.45, r: 0.45, m: 0, a: 0.7 }, sign: { t: 'signs', c: '#ffffff', g: 0.25, r: 0.3, m: 0, a: 0.4 }, shade: { t: 'signs', c: '#ffffff', g: 0, r: 1, m: 0, a: 0.4 }, art: { t: 'art', c: '#ffffff', g: 0.12, r: 0.5, m: 0, a: 0.7 }, clock: { t: 'clock', c: '#ffffff', g: 0.4, r: 0.25, m: 0, a: 0.6 },
    lamp: { t: 'paper', c: '#ffffff', g: 0, r: 1, m: 0, a: 0.8, e: 1 }, strip: { t: 'paper', c: '#ffffff', g: 0, r: 1, m: 0, a: 0.8, e: 0.5 }, way: { t: 'paper', c: '#ffffff', g: 0, r: 1, m: 0, a: 0.8, e: 0.25 }
  };
  const MARBLE_M = 3.7653, CARPET_M = 0.96;

  // ---------- packing small pictures into one ----------
  function pack(list, W) { // list: [{ w, h }] in pixels -> x, y on each; returns the height used
    let x = 0, y = 0, row = 0; for (const q of list.slice().sort((a, b) => b.h - a.h || b.w - a.w)) { if (x + q.w > W) { x = 0; y += row; row = 0; } q.x = x; q.y = y; x += q.w; row = Math.max(row, q.h); } return y + row;
  }
  // the paper sheet, 1024 x 1024: slips (6 x 8 places), and under them a white spot, the cover of a book, its spine, a printed page. A slip is written so large that it can be read from 3 m on a phone
  const PAPER = { S: 1024, CW: 168, CH: 96, COLS: 6, slip: i => [(i % 6) * 168, Math.floor(i / 6) * 96], N: 48, white: [330, 790, 16, 16], cover: [4, 780, 100, 138], spine: [300, 780, 16, 138], page: [120, 776, 170, 236] };

  const region = (g, r, S) => { const U = g.attributes.uv.array, H2 = S.h || S; S = S.w || S; for (let i = 0; i < U.length; i += 2) { U[i] = (r[0] + 0.5 + U[i] * (r[2] - 1)) / S; U[i + 1] = 1 - (r[1] + 0.5 + (1 - U[i + 1]) * (r[3] - 1)) / H2; } return g; };   // the whole picture 0..1 -> a place in the sheet
  const quad = (w, h, x, y, z) => { const g = new THREE.PlaneGeometry(w, h).toNonIndexed(); g.translate(x || 0, y || 0, z || 0); return g; };
  // a book: 25 x 34.5 x 3.6 cm, white calf, gilt edges, few faces
  function bookGeo() {
    const { W, H: h, T: t } = BK, b = 0.0032, cv = g => region(g, PAPER.cover, PAPER.S), front = cv(quad(W - 0.008, h, 0.004, h / 2, t / 2)), L = [front], arc = []; for (let i = 0; i <= 5; i++) { const a = -PI / 2 + PI * i / 5; arc.push([-W / 2 + 0.008 - Math.cos(a) * 0.011, Math.sin(a) * t / 2]); }
    const lea = [cbox(W - 0.008, h, b, 0, 0.004, h / 2, -t / 2 + b / 2, 'f'), flat([-W / 2 + 0.008, 0, t / 2 - b], [W - 0.008, 0, 0], [0, 0, b]), flat([W / 2, 0, t / 2], [0, 0, -b], [0, h, 0]), flat([-W / 2 + 0.008, h, t / 2], [W - 0.008, 0, 0], [0, 0, -b]), grid([0, h].map(y => arc.map(q => [q[0], y, q[1]])), { out: [0, h / 2, 0] }), poly(arc.concat([[-W / 2 + 0.012, t / 2], [-W / 2 + 0.012, -t / 2]]), q => [q[0], h, q[1]], [0, 1, 0])];
    const gi = [flat([-W / 2 + 0.01, h - 0.0035, t / 2 - b], [W - 0.0135, 0, 0], [0, 0, -(t - 2 * b)]), flat([W / 2 - 0.0035, 0.003, t / 2 - b], [0, 0, -(t - 2 * b)], [0, h - 0.006, 0])]; return { cover: L, leather: lea, gilt: gi };
  }
  // the gallery's sheet: twelve places, each with a picture and under it the letters of its plate
  const ART = { W: 1312, H: 1552, P: 320, pic: i => [(i % 4) * 328 + 4, (i / 4 | 0) * 328 + 4, 320, 320], label: i => [(i % 2) * 500 + 4, 984 + (i / 2 | 0) * 94, 480, 90] };
  // =====================================================================
  // in steps, so that nothing stands still while it is made; build() runs them all
  function build(things) { const g = steps(things); let r; do r = g.next(); while (!r.done); return r.value; }
  function* steps(things) {
    const T = (things || THINGS).filter(t => !t.hide), parts = [], signs = [], solids = [], picks = [], lamps = [], slots = [], leaves = [], surfs = [], doors = [], shades = [], seats = [];
    const M4 = (x, y, z, r) => new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(r * PI / 180));
    const seedOf = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h % 997) / 997; };
    let room = 'main', M = null, id = '', free = false;   // free: it stands free in the room (lobby-mirror.js draws that apart)
    const soup = g => { g = g.index ? g.toNonIndexed() : g; if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; };
    // one piece of one finish. o.keep: it has its own picture coordinates; o.slot, o.leaf: drawn apart (books, door leaves); o.cut: long faces are cut into pieces of so many metres, so that they can carry light
    function add(geo, fin, o) {
      let g = soup(Array.isArray(geo) ? merge(geo) : geo); if (o && o.cut) g = BAKE.refine(g, o.cut); if (M) g.applyMatrix4(M); const p = Object.assign({ g, fin, room, id, free }, o); if (g.attributes.ao) g.deleteAttribute('ao'); parts.push(p);
      const F = FIN[fin], P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv.array, n = P.length / 3;
      if (F.t === 'marble' || F.t === 'carpet') { // laid on in metres, on the side the face looks to; every thing is cut from another piece of the stone
        const k = 1 / (F.t === 'marble' ? MARBLE_M : CARPET_M), ox = o && o.lm ? 0 : seedOf(id + parts.length), oy = o && o.lm ? 0 : seedOf(parts.length + id);
        for (let i = 0; i < n; i += 3) { let ax = 0, ay = 0, az = 0; for (let j = 0; j < 3; j++) { ax += Math.abs(N[(i + j) * 3]); ay += Math.abs(N[(i + j) * 3 + 1]); az += Math.abs(N[(i + j) * 3 + 2]); } for (let j = i; j < i + 3; j++) { const x = P[j * 3], y = P[j * 3 + 1], z = P[j * 3 + 2]; U[j * 2] = (ay >= ax && ay >= az ? x : az >= ax ? x : z) * k + ox; U[j * 2 + 1] = (ay >= ax && ay >= az ? z : y) * k + oy; } }
      } else if (!(o && o.keep)) { const w = PAPER.white, u = (w[0] + 8) / PAPER.S, v = 1 - (w[1] + 8) / PAPER.S; for (let i = 0; i < n; i++) { U[i * 2] = u; U[i * 2 + 1] = v; } }
      return p;
    }
    // letters: a place in the sheet of signs, px pixels a metre. The page draws them (kind: enamel, stone, ...)
    function sign(key, style, w, h, x, y, z, px, o) { const g = quad(w, h, x, y, z), q = { key, style, id, w: Math.round(w * px) + 4, h: Math.round(h * px) + 4, mw: w, mh: h, g }; signs.push(q); if (o && o.tilt) { g.translate(-x, -y, -z).rotateX(o.tilt).translate(x, y, z); } add(g, 'sign', { keep: true, sign: q }); return q; }
    // enamel plate with a steel rim, letters on it
    function plate(key, w, h, x, y, z, px) { add(cbox(w + 0.02, h + 0.02, 0.024, 0.003, x, y, z), 'steel'); sign(key, 'enamel', w, h, x, y, z + 0.0135, px); }
    const solid = (x0, z0, x1, z1, top, more) => { // a box you cannot walk through, in the frame of the thing. top: how high; a low one can be stood on (lobby-move.js), unless more.no. more.on: raised places on it
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, v = new THREE.Vector3(cx, 0, cz); if (M) v.applyMatrix4(M); const q = M ? new THREE.Vector3(1, 0, 0).transformDirection(M) : { x: 1, z: 0 }; solids.push(Object.assign({ id, x: v.x, z: v.z, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, c: q.x, s: -q.z, top: top || 9 }, more)); };
    // a place to sit: the middle of it, looking along +z of the thing
    const seat = (x, y, z, n) => { const v = new THREE.Vector3(x, y, z).applyMatrix4(M), q = new THREE.Vector3(0, 0, 1).transformDirection(M); seats.push({ id, n, x: v.x, y: v.y, z: v.z, yaw: Math.atan2(-q.x, -q.z) }); };
    const pick = (what, x0, y0, z0, x1, y1, z1, more) => { const v = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); if (M) v.applyMatrix4(M); const q = M ? new THREE.Vector3(1, 0, 0).transformDirection(M) : { x: 1, z: 0 }; picks.push(Object.assign({ id, what, room, x: v.x, y: v.y, z: v.z, hx: (x1 - x0) / 2, hy: (y1 - y0) / 2, hz: (z1 - z0) / 2, c: q.x, s: -q.z }, more)); };
    const lamp = (x, y, z, r, power, o) => { const v = new THREE.Vector3(x, y, z); if (M) v.applyMatrix4(M); lamps.push(Object.assign({ x: v.x, y: v.y, z: v.z, r, power, room }, o)); };

    // ---------- walls, floors, ceilings: flat, their light is a picture (lm). u, v: metres along the wall as you look at it, and up ----------
    function surf(name, O, U, V, w, h) { const s = { name, O, U, V, mw: w, mh: h, room }; surfs.push(s); return s; }
    function lay(s, pts, fin, holes) { // an outline [[u, v], ...] on a surface
      const F = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), (holes || []).map(h => h.map(p => new THREE.Vector2(p[0], p[1])))), all = pts.concat(...(holes || [])), n = [s.U[1] * s.V[2] - s.U[2] * s.V[1], s.U[2] * s.V[0] - s.U[0] * s.V[2], s.U[0] * s.V[1] - s.U[1] * s.V[0]], P = [], N = [], L = [];
      for (const f of F) { const [a, b, c] = f.map(i => all[i]), up = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0; for (const p of up ? [a, b, c] : [a, c, b]) { P.push(...[0, 1, 2].map(k => s.O[k] + s.U[k] * p[0] + s.V[k] * p[1])); N.push(...n); L.push(p[0], p[1]); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(L.length), 2)); g.setAttribute('luv', new THREE.Float32BufferAttribute(L, 2)); const m = M; M = null; add(g, fin, { lm: s }); M = m;
    }
    const arcOf = (u, w, spring, n) => { const o = []; for (let i = 0; i <= n; i++) { const a = PI * i / n; o.push([u + Math.cos(a) * w / 2, spring + Math.sin(a) * w / 2]); } return o; };   // from the right foot of the arch to the left
    function wall(s, L, open) { // open: [{ u, w, spring }]: round-headed openings from the floor
      let at = 0; for (const o of open.sort((a, b) => a.u - b.u)) { const a = o.u - o.w / 2, b = o.u + o.w / 2; if (a > at) lay(s, [[at, 0], [a, 0], [a, H], [at, H]], 'marble'); lay(s, [[b, H], [a, H]].concat(arcOf(o.u, o.w, o.spring, 18).reverse()), 'marble'); at = b; }
      if (at < L) lay(s, [[at, 0], [L, 0], [L, H], [at, H]], 'marble');
    }
    const byWall = w => T.filter(t => t.kind === 'door' && t.wall === w), W0 = MAIN.x1 - MAIN.x0, D0 = MAIN.z1 - MAIN.z0;
    const SKIRT = [[0.034, 0], [0.034, 0.15], [0.029, 0.166], [0.018, 0.178], [0.014, 0.2], [0, 0.203]], CORN = [[0, -0.46], [0.014, -0.455], [0.018, -0.36], [0.03, -0.35], [0.034, -0.30], [0.075, -0.235], [0.13, -0.195], [0.135, -0.165], [0.16, -0.16], [0.16, -0.10], [0.185, -0.085], [0.19, -0.055], [0.215, -0.04], [0.22, 0]];
    // a wall with its skirting and cornice. The frame M looks into the room: x along the wall, z out of it
    function dress(L, open, corn) {
      let at = -L / 2; const G = []; for (const o of open.slice().sort((a, b) => a.u - b.u)) { const a = o.u - L / 2 - o.w / 2 - 0.2; if (a > at + 0.05) G.push(run(SKIRT, at, a)); at = o.u - L / 2 + o.w / 2 + 0.2; } if (at < L / 2 - 0.05) G.push(run(SKIRT, at, L / 2)); add(G, 'marble', { cut: 1 });
      if (corn !== false) add(run(CORN.map(q => [q[0], H + q[1]]), -L / 2, L / 2, 30, [0, -0.4, 1]), 'marble', { cut: 1 });
    }
    const pilaster = (x, w, lampOn) => { add([cbox(w + 0.07, 0.26, 0.15, 0.008, x, 0.13, 0.075, 'bk'), cbox(w, 3.34, 0.1, 0.006, x, 1.9, 0.05, 'bk'), mould(rect(w - 0.16, 2.9, x, 1.88), [[0, -0.001], [0, 0.007], [0.008, 0.012], [0.018, 0.012], [0.028, 0.003], [0.03, -0.001]], { closed: true, z: 0.1 }), cbox(w + 0.05, 0.05, 0.13, 0.012, x, 3.52, 0.065, 'k'), cbox(w + 0.1, 0.09, 0.16, 0.012, x, 3.6, 0.08, 'k'), cbox(w + 0.14, 0.06, 0.18, 0.006, x, 3.69, 0.09, 'k'), cbox(w + 0.02, 0.2, 0.12, 0.004, x, 3.8, 0.06, 'kt')], 'marble', { cut: 0.85 }); if (lampOn) sconce(x, 2.32, 0.1); };
    function sconce(x, y, z) { const r = 0.105, q = GEO.types.globe({ params: { wall: 0.2 } }, [r * 2, r * 2, r * 2]); for (const p of q) add(p.geo.translate(x, y, z + 0.2), p.finish === 'steel' ? 'steel' : 'lamp'); lamp(x, y, z + 0.2, r, 1); }
    function pendant(x, y, z) { const r = 0.17, q = GEO.types.globe({ params: { rod: H - y } }, [r * 2, r * 2, r * 2]); for (const p of q) add(p.geo.translate(x, y, z), p.finish === 'steel' ? 'steel' : 'lamp'); lamp(x, y, z, r, 2.6); }
    // beams of a coffered ceiling, along x (or z: turned), and the long lights under them
    const BEAM = [[-0.21, 0], [-0.21, -0.05], [-0.185, -0.06], [-0.165, -0.105], [-0.15, -0.115], [-0.15, -0.23], [0.15, -0.23], [0.15, -0.115], [0.165, -0.105], [0.185, -0.06], [0.21, -0.05], [0.21, 0]];
    const beamX = (z, x0, x1) => add(run(BEAM.map(q => [z + q[0], H + q[1]]).reverse(), x0, x1, 30, [0, -1, 0]), 'marble', { cut: 1 }), beamZ = (x, z0, z1) => add(run(BEAM.map(q => [q[0], H + q[1]]).reverse(), -z1, -z0, 30, [0, -1, 0]).rotateY(PI / 2).translate(x, 0, 0), 'marble', { cut: 1 });
    function strip(x, z0, z1) { const L = z1 - z0, zc = (z0 + z1) / 2, y = 4.0; add([cbox(0.022, 0.075, L, 0.004, x - 0.075, y + 0.03, zc), cbox(0.022, 0.075, L, 0.004, x + 0.075, y + 0.03, zc), cbox(0.172, 0.02, L, 0.004, x, y + 0.07, zc), cbox(0.172, 0.075, 0.02, 0.004, x, y + 0.03, z0), cbox(0.172, 0.075, 0.02, 0.004, x, y + 0.03, z1)], 'steel'); add(flat([x - 0.064, y + 0.004, z0 + 0.01], [0.128, 0, 0], [0, 0, L - 0.02], 1, 6), 'strip'); lamps.push({ strip: true, x, y: y - 0.012, z0, z1, w: 0.128, room }); }

    // the main room
    { const open = w => byWall(w).map(t => ({ u: w === 'far' ? t.x - MAIN.x0 : MAIN.x1 - t.x, w: DOOR.w, spring: DOOR.spring })), aR = [{ u: ARCH.z - MAIN.z0, w: ARCH.w, spring: ARCH.spring }];
      id = 'room'; lay(surf('floor', [MAIN.x0, 0, MAIN.z1], [1, 0, 0], [0, 0, -1], W0, D0), [[0, 0], [W0, 0], [W0, D0], [0, D0]], 'floor', [[[W0 / 2 - 1.3, 0.55], [W0 / 2 + 1.3, 0.55], [W0 / 2 + 1.3, D0 - 0.7], [W0 / 2 - 1.3, D0 - 0.7]]]);
      const fl = surfs[0]; lay(fl, [[W0 / 2 - 1.3, 0.55], [W0 / 2 + 1.3, 0.55], [W0 / 2 + 1.3, D0 - 0.7], [W0 / 2 - 1.3, D0 - 0.7]], 'carpet');
      lay(surf('ceil', [MAIN.x0, H, MAIN.z0], [1, 0, 0], [0, 0, 1], W0, D0), [[0, 0], [W0, 0], [W0, D0], [0, D0]], 'marble');
      const oF = open('far'), oN = open('near');
      wall(surf('far', [MAIN.x0, 0, MAIN.z0], [1, 0, 0], [0, 1, 0], W0, H), W0, oF); wall(surf('near', [MAIN.x1, 0, MAIN.z1], [-1, 0, 0], [0, 1, 0], W0, H), W0, oN);
      wall(surf('left', [MAIN.x0, 0, MAIN.z1], [0, 0, -1], [0, 1, 0], D0, H), D0, []); wall(surf('right', [MAIN.x1, 0, MAIN.z0], [0, 0, 1], [0, 1, 0], D0, H), D0, aR);
      yield; M = M4(0, 0, MAIN.z0, 0); dress(W0, oF); yield; for (const x of [-2.15, 2.15]) { pilaster(x, 0.5, true); yield; } for (const x of [-5.72, 5.72]) { pilaster(x, 0.5); yield; }
      yield; M = M4(0, 0, MAIN.z1, 180); dress(W0, oN); yield; for (const x of [-1.6, 1.6]) { pilaster(x, 0.5, true); yield; } for (const x of [-5.72, 5.72]) { pilaster(x, 0.5); yield; }
      yield; M = M4(MAIN.x0, 0, 0, 90); dress(D0, []); yield; for (const x of [-2.0, 2.0]) { pilaster(x, 0.5, true); yield; } for (const x of [-6.72, 6.72]) { pilaster(x, 0.5); yield; }
      yield; M = M4(MAIN.x1, 0, 0, -90); dress(D0, aR); yield; for (const x of [-2.0, 2.0]) { pilaster(x, 0.5, true); yield; } for (const x of [-6.72, 6.72]) { pilaster(x, 0.5); yield; }
      M = null; for (const z of [-3.5, 0, 3.5]) { beamX(z, MAIN.x0, MAIN.x1); yield; } for (const x of [-2, 2]) beamZ(x, MAIN.z0, MAIN.z1); yield; for (const x of [-4, 4]) strip(x, -6.5, 6.5); for (const z of [-5.25, -1.75, 1.75, 5.25]) pendant(0, 3.8, z);
      yield;   // the clock and the day, high enough for the case of dictionaries under it
      M = M4(MAIN.x0, 0, 0, 90); id = 'clock'; { const q = GEO.types.clock({ params: {} }, [0.72, 0.72, 0.05]); for (const p of q) { p.geo.translate(0, 3.23, 0.055); if (p.finish === 'clock') { const g = soup(p.geo), U = g.attributes.uv.array; for (let i = 0; i < U.length; i += 2) U[i + 1] = 0.25 + U[i + 1] * 0.75; add(g, 'clock', { keep: true }); } else if (p.finish === 'steel') add(p.geo, 'steel'); } }
      add(cbox(1.02, 0.17, 0.03, 0.004, 0, 3.72, 0.02), 'steel'); { const g = quad(1.0, 0.15, 0, 3.72, 0.0365), U = g.attributes.uv.array; for (let i = 0; i < U.length; i += 2) U[i + 1] *= 0.15; add(g, 'clock', { keep: true }); }
      M = null; }
    // the arch to the gallery
    { id = 'arch'; const path = [[ARCH.w / 2, 0]].concat(arcOf(0, ARCH.w, ARCH.spring, 18), [[-ARCH.w / 2, 0]]); for (const [x, r, rm] of [[MAIN.x1, -90, 'main'], [GAL.x0, 90, 'gal']]) { room = rm; M = M4(x, 0, ARCH.z, r); casing(path, ARCH.w, ARCH.spring); if (rm === 'main') plate('arch', 1.7, 0.42, 0, 3.61, 0.02, 250); }
      room = 'main'; M = M4(MAIN.x1, 0, ARCH.z, -90); add(grid([0, -WALL].map(z => [path[0]].concat(path, [path[path.length - 1]]).map(p => [p[0], p[1], z])), { out: [0, 9, 0], flip: false }), 'marble'); const g = parts[parts.length - 1].g; faceIn(g, new THREE.Vector3(MAIN.x1 + WALL / 2, 1.5, ARCH.z));
      M = null; add(flat([MAIN.x1, 0, ARCH.z + ARCH.w / 2], [WALL, 0, 0], [0, 0, -ARCH.w], 2, 6), 'floor'); }
    function faceIn(g, c) { const P = g.attributes.position.array, N = g.attributes.normal.array; let s = 0; for (let i = 0; i < P.length; i += 3) s += (c.x - P[i]) * N[i] + (c.y - P[i + 1]) * N[i + 1] + (c.z - P[i + 2]) * N[i + 2]; if (s > 0) return; for (let i = 0; i < N.length; i++) N[i] = -N[i]; for (let i = 0; i < P.length; i += 9) for (let k = 0; k < 3; k++) { const t = P[i + 3 + k]; P[i + 3 + k] = P[i + 6 + k]; P[i + 6 + k] = t; } }
    // moulded frame round an arched opening, with plinths and a keystone
    function casing(path, w, spring) { const PRO = [[-0.004, -0.001], [-0.004, 0.022], [0.045, 0.026], [0.05, 0.036], [0.105, 0.038], [0.12, 0.056], [0.145, 0.064], [0.16, 0.056], [0.16, -0.001]]; add([mould(path, PRO), cbox(0.19, 0.26, 0.08, 0.006, w / 2 + 0.08, 0.13, 0.04, 'bk'), cbox(0.19, 0.26, 0.08, 0.006, -w / 2 - 0.08, 0.13, 0.04, 'bk'), GEO.types.keystone({ params: {} }, [0.2, 0.3, 0.1])[0].geo.translate(0, spring + w / 2 + 0.1, 0.05)], 'marble'); }

    yield;   // the gallery
    { room = 'gal'; id = 'gallery'; const W1 = GAL.x1 - GAL.x0, D1 = GAL.z1 - GAL.z0, xc = (GAL.x0 + GAL.x1) / 2, aW = [{ u: GAL.z1 - ARCH.z, w: ARCH.w, spring: ARCH.spring }], rug = [[W1 / 2 - 0.95, 0.7], [W1 / 2 + 0.95, 0.7], [W1 / 2 + 0.95, D1 - 0.7], [W1 / 2 - 0.95, D1 - 0.7]];
      const gf = surf('gfloor', [GAL.x0, 0, GAL.z1], [1, 0, 0], [0, 0, -1], W1, D1); lay(gf, [[0, 0], [W1, 0], [W1, D1], [0, D1]], 'floor', [rug]); lay(gf, rug, 'carpet');
      lay(surf('gceil', [GAL.x0, H, GAL.z0], [1, 0, 0], [0, 0, 1], W1, D1), [[0, 0], [W1, 0], [W1, D1], [0, D1]], 'marble');
      const dN = [{ u: W1 / 2, w: DOOR.w, spring: DOOR.spring }];
      wall(surf('gfar', [GAL.x0, 0, GAL.z0], [1, 0, 0], [0, 1, 0], W1, H), W1, []); wall(surf('gnear', [GAL.x1, 0, GAL.z1], [-1, 0, 0], [0, 1, 0], W1, H), W1, dN);
      wall(surf('gwest', [GAL.x0, 0, GAL.z1], [0, 0, -1], [0, 1, 0], D1, H), D1, aW); wall(surf('geast', [GAL.x1, 0, GAL.z0], [0, 0, 1], [0, 1, 0], D1, H), D1, []);
      M = M4(xc, 0, GAL.z0, 0); dress(W1, []); yield* frames([[-1.25, 0], [1.25, 1]]);
      yield; id = 'gallery'; M = M4(GAL.x1, 0, 0, -90); dress(D1, []); yield* frames([[-5.6, 2], [-3.36, 3], [-1.12, 4], [1.12, 5], [3.36, 6], [5.6, 7]]);
      yield; id = 'gallery'; M = M4(xc, 0, GAL.z1, 180); dress(W1, dN); yield; M = M4(GAL.x0, 0, 0, 90); dress(D1, aW); yield* frames([[-5.55, 8], [-3.05, 9], [3.05, 10], [5.55, 11]]);
      yield; id = 'gallery'; M = null; for (const z of [-4.2, -1.4, 1.4, 4.2]) beamX(z, GAL.x0, GAL.x1); strip(xc, -6.4, 6.4);
      id = 'next'; M = M4(xc, 0, GAL.z1, 180); doorway('next'); M = null; }
    function* frames(list) { for (const [x0, i] of list) { yield; id = 'pic' + i; const x = x0 + (T.find(t => t.id === id) || { x: 0 }).x; const y = PICY, w = PIC;
      add(mould(rect(w, w, x, y), [[-0.004, 0.012], [-0.004, 0.03], [0.004, 0.036], [0.03, 0.036], [0.036, 0.03], [0.036, 0.0]], { closed: true }), 'steel'); const g = new THREE.PlaneGeometry(w, w, 6, 6).toNonIndexed().translate(x, y, 0.014); add(g, 'art', { keep: true, art: i });
      add(cbox(1.08, 0.21, 0.012, 0.002, x, y - w / 2 - 0.2, 0.006, 'k'), 'white'); add(quad(1.06, 0.199, x, y - w / 2 - 0.2, 0.0128), 'art', { keep: true, art: i, label: true });
      const ly = y + w / 2 + 0.2; add([tube(bend([[x, ly - 0.02, 0], [x, ly + 0.08, 0.1], [x, ly + 0.05, 0.27]], 0.06, 3), 0.007, 6), tube([[x - 0.27, ly + 0.045, 0.28], [x + 0.27, ly + 0.045, 0.28]], 0.021, 8, { cap: 1 }), cbox(0.07, 0.05, 0.012, 0.003, x, ly - 0.02, 0.006, 'k')], 'steel'); add(flat([x - 0.25, ly + 0.021, 0.292], [0.5, 0, 0], [0, 0, -0.026]).applyMatrix4(new THREE.Matrix4()), 'lamp'); faceDown(parts[parts.length - 1].g); lamp(x, ly + 0.012, 0.285, 0.05, 0.62, { spot: true, w: 0.5, n: M ? new THREE.Vector3(0, -0.80, -0.60).transformDirection(M).toArray() : null, along: new THREE.Vector3(1, 0, 0).transformDirection(M).toArray() });
      pick('picture', x - w / 2 - 0.04, y - w / 2 - 0.3, -0.05, x + w / 2 + 0.04, y + w / 2 + 0.04, 0.08, { n: i }); } }
    function faceDown(g) { const N = g.attributes.normal.array, P = g.attributes.position.array; if (N[1] < 0) return; for (let i = 0; i < N.length; i++) N[i] = -N[i]; for (let i = 0; i < P.length; i += 9) for (let k = 0; k < 3; k++) { const t = P[i + 3 + k]; P[i + 3 + k] = P[i + 6 + k]; P[i + 6 + k] = t; } }

    // ---------- doors: two painted leaves in an arch, a fan light over them, and light behind ----------
    function doorway(key) {
      const w = DOOR.w, sp = DOOR.spring, R = w / 2, path = [[R, 0]].concat(arcOf(0, w, sp, 18), [[-R, 0]]), d = 0.9, d0 = 0.17, zl = -0.13; casing(path, w, sp); { const v = new THREE.Vector3(0, 0, 0).applyMatrix4(M), q = new THREE.Vector3(1, 0, 0).transformDirection(M); doors.push({ key, x: v.x, z: v.z, c: q.x, s: -q.z, room }); }
      for (const [a, b, fin] of [[0.001, -d0, 'marble'], [-d0, -d, 'way']]) { add(grid([a, b].map(z => [path[0]].concat(path, [path[path.length - 1]]).map(p => [p[0], p[1], z])), {}), fin); faceIn(parts[parts.length - 1].g, new THREE.Vector3(0, 1.2, (a + b) / 2).applyMatrix4(M)); }
      add(flat([-R, 0.002, -d0], [w, 0, 0], [0, 0, -(d - d0)]), 'way'); { const g = parts[parts.length - 1].g; if (g.attributes.normal.array[1] < 0) faceDown2(g); }
      add(flat([-R, 0.002, 0], [w, 0, 0], [0, 0, -d0]), 'floor'); { const g = parts[parts.length - 1].g; if (g.attributes.normal.array[1] < 0) { faceDown2(g); } }
      add(poly(path, p => [p[0], p[1], -d], [0, 0, 1]), 'way');                                                                   // what lies behind: only light
      add([cbox(w, 0.06, 0.07, 0.006, 0, sp, zl), cbox(0.028, R - 0.02, 0.04, 0.004, 0, sp + R / 2, zl), ...[-1, 1].map(k => cbox(0.024, R - 0.02, 0.036, 0.004, 0, R / 2, 0).rotateZ(k * PI / 4).translate(0, sp, zl)), tube(arcOf(0, w * 0.5, sp, 10).map(p => [p[0], p[1], zl]), 0.014, 5)], 'red');
      add(poly(arcOf(0, w - 0.01, sp, 18), p => [p[0], p[1], zl - 0.016], [0, 0, 1]), 'way', { fan: key });
      for (const k of [-1, 1]) { // the leaf, its hinge at x = k * R. Drawn apart, so that it can swing
        const lw = R - 0.006, x = k * (R - lw / 2 - 0.003), f = (a, b) => rect(lw - 0.2, a, x, b), PM = [[0, 0.022], [0.006, 0.0225], [0.014, 0.012], [0.03, 0.010], [0.045, 0.018], [0.05, 0.018]].map(q => [-q[0], q[1]]);
        const body = [cbox(lw, sp - 0.05, 0.046, 0.004, x, sp / 2 + 0.002, zl)]; for (const [a, b] of [[0.62, 0.48], [0.98, 1.42]]) body.push(mould(f(a, b), PM.map(q => [q[0], q[1] - 0.004]), { closed: true, z: zl + 0.012 }));
        const lf = { key, side: k, hinge: new THREE.Vector3(k * R, 0, zl).applyMatrix4(M), r: Math.atan2(-new THREE.Vector3(1, 0, 0).transformDirection(M).z, new THREE.Vector3(1, 0, 0).transformDirection(M).x) }; leaves.push(lf);
        add(body, 'red', { leaf: lf }); add([rod([k * 0.085, 0.98, zl + 0.062], [k * 0.085, 1.30, zl + 0.062], 0.0105, 7, 2), rod([k * 0.085, 1.02, zl + 0.02], [k * 0.085, 1.02, zl + 0.062], 0.007, 6, 1), rod([k * 0.085, 1.26, zl + 0.02], [k * 0.085, 1.26, zl + 0.062], 0.007, 6, 1)], 'steel', { leaf: lf }); }
      plate(key, 1.9, 0.46, 0, sp + R + 0.51, 0.02, 250); pick('door', -R, 0, -0.2, R, sp + R + 0.74, 0.06, { key });
    }
    function faceDown2(g) { const N = g.attributes.normal.array, P = g.attributes.position.array; for (let i = 0; i < N.length; i++) N[i] = -N[i]; for (let i = 0; i < P.length; i += 9) for (let k = 0; k < 3; k++) { const t = P[i + 3 + k]; P[i + 3 + k] = P[i + 6 + k]; P[i + 6 + k] = t; } }

    // ---------- books: white leather, gilt edges, all the same (bookGeo, above). In the frame of a place: standing on y = 0, the cover looks to +z ----------
    function slipGeo(n, bendK, dx) { const rows = [], N = 5, a = PAPER.slip(n), y0 = -0.05, yT = SLIP.H; for (let j = 0; j <= N; j++) { const y = j === 0 ? y0 : j === 1 ? 0.004 : 0.018 + (yT - 0.018) * (j - 2) / (N - 2), v = (y - y0) / (yT - y0), low = j < 2, k = low ? 0.36 : 1, o = low ? 0 : dx || 0; rows.push([[o - SLIP.W / 2 * k, y, -bendK * v * v], [o + SLIP.W / 2 * k, y, -bendK * 0.7 * v * v]]); }
      const g = grid(rows, { dir: [0, 0, 1] }), P = g.attributes.position.array, U = g.attributes.uv.array; for (let i = 0; i < U.length / 2; i++) { U[i * 2] = (a[0] + 1 + ((P[i * 3] - (P[i * 3 + 1] < 0.012 ? 0 : dx || 0)) / SLIP.W + 0.5) * (PAPER.CW - 2)) / PAPER.S; U[i * 2 + 1] = 1 - (a[1] + 1 + (1 - Math.max(0, P[i * 3 + 1]) / SLIP.H) * (PAPER.CH - 2)) / PAPER.S; } return g; }
    // one place for a book: s = { id (case or table), n }. The page fills the places it has books for
    function slot(n, Mb, tilt, pair) { const keep = M, sl = { id, n, no: slots.length }; slots.push(sl); M = (keep || new THREE.Matrix4()).clone().multiply(Mb); const q = bookGeo(); add(q.cover, 'leather', { keep: true, slot: sl }); add(q.leather, 'leather', { slot: sl }); add(q.gilt, 'gilt', { slot: sl }); const g = slipGeo(sl.no, 0.02, pair || 0); g.rotateZ(tilt); g.translate(tilt * 0.4, BK.H, -0.002); add(g, 'slip', { keep: true, slot: sl, slip: true });
      const lie = Math.abs(new THREE.Vector3(0, 1, 0).transformDirection(M).y) < 0.5, m = M; { M = lie ? m : new THREE.Matrix4().makeTranslation(0, 0, 0).multiply(keep || new THREE.Matrix4()).multiply(new THREE.Matrix4().setPosition(new THREE.Vector3().setFromMatrixPosition(Mb))); const s = lie ? quad(0.37, 0.465, 0, BK.H / 2, -BK.T / 2 + 0.0012) : quad(0.37, 0.17).rotateX(-PI / 2).translate(0, 0.0015, 0); shades.push(s); add(s, 'shade', { keep: true, slot: sl }); }
      M = keep; const v = new THREE.Vector3(0, 0.25, 0).applyMatrix4(m), X = new THREE.Vector3(1, 0, 0).transformDirection(m), Y = new THREE.Vector3(0, 1, 0).transformDirection(m); sl.at = v; sl.lie = Math.abs(Y.y) < 0.5; const r = Math.hypot(X.x, X.z) || 1; picks.push(sl.lie ? { id, what: 'book', slot: sl, room, x: v.x, y: v.y + 0.02, z: v.z, hx: 0.15, hy: 0.06, hz: 0.27, c: X.x / r, s: -X.z / r } : { id, what: 'book', slot: sl, room, x: v.x, y: v.y, z: v.z, hx: pair ? 0.128 : 0.2, hy: 0.27, hz: 0.06, c: X.x / r, s: -X.z / r }); }
    // rows of plain books, only their backs: a rounded spine and the gilt heads
    function spines(x0, x1, y, zf, seed) { const q = 0.0372, n = Math.floor((x1 - x0) / q), P = [], N = [], U = [], G = [], rnd = GEO_RND(seed), [rx, ry, rw, rh] = PAPER.spine, S = PAPER.S, V = [1 - (ry + rh - 0.5) / S, 1 - (ry + 0.5) / S]; const off = (x1 - x0 - n * q) / 2;
      for (let i = 0; i < n; i++) { const xc = x0 + off + (i + 0.5) * q, z = zf - rnd() * 0.006, hw = 0.0178, a = [[-hw, -0.0085], [-0.010, -0.0012], [0.010, -0.0012], [hw, -0.0085]], nn = [[-0.85, 0.53], [-0.32, 0.95], [0.32, 0.95], [0.85, 0.53]];
        for (let k = 0; k < 3; k++) { const A = [xc + a[k][0], z + a[k][1]], B = [xc + a[k + 1][0], z + a[k + 1][1]], ua = (rx + 0.5 + (a[k][0] / hw * 0.5 + 0.5) * (rw - 1)) / S, ub = (rx + 0.5 + (a[k + 1][0] / hw * 0.5 + 0.5) * (rw - 1)) / S; for (const [p, m, u, h] of [[A, nn[k], ua, 0], [B, nn[k + 1], ub, 0], [B, nn[k + 1], ub, 1], [A, nn[k], ua, 0], [B, nn[k + 1], ub, 1], [A, nn[k], ua, 1]]) { P.push(p[0], y + h * BK.H, p[1]); N.push(m[0], 0, m[1]); U.push(u, V[h]); } }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); add(g, 'spine', { keep: true }); add(flat([x0 + off, y + BK.H - 0.003, zf - 0.012], [n * q, 0, 0], [0, 0, -0.2], Math.ceil((x1 - x0) / 0.4), 1), 'gilt'); }
    function GEO_RND(k) { return () => { k = (k * 16807) % 2147483647; return k / 2147483647; }; }

    // ---------- the things ----------
    const make = {
      door(t) { doorway(t.id); },
      // the whole library as a square, with little doors to its corners, its ends and its middle; three books under it
      panel(t) {
        const w = 2.62, h = 2.68, y = 0.33 + h / 2; add([cbox(w, h, 0.05, 0.006, 0, y, 0.025, 'k'), mould(rect(w, h, 0, y), [[0.0, 0], [0.0, 0.055], [0.05, 0.075], [0.075, 0.07], [0.09, 0.05], [0.09, 0]], { closed: true })], 'marble', { cut: 0.45 }); add(flat([-w / 2 + 0.01, 0.34, 0.0506], [w - 0.02, 0, 0], [0, h - 0.02, 0], 24, 24), 'marble'); plate(t.id, 1.9, 0.46, 0, 3.37, 0.02, 250);
        const X = [-0.82, 0, 0.82], Y = [2.63, 1.94, 1.25], cells = [['top', 'low', 'Top left'], ['top', 'mid', 'Top middle'], ['top', 'high', 'Top right'], ['mid', 'low', 'Left end'], ['mid', 'mid', 'Origin'], ['mid', 'high', 'Right end'], ['bottom', 'low', 'Bottom left'], ['bottom', 'mid', 'Bottom middle'], ['bottom', 'high', 'Bottom right']];
        cells.forEach(([r, c, text], i) => { const x = X[i % 3], yy = Y[i / 3 | 0]; add([mould(rect(0.36, 0.46, x, yy), [[-0.002, 0], [-0.002, 0.012], [0.03, 0.018], [0.036, 0.012], [0.036, 0]], { closed: true, z: 0.05 })], 'marble'); add([cbox(0.352, 0.452, 0.012, 0.003, x, yy, 0.052), mould(rect(0.26, 0.15, x, yy + 0.115), [[0, 0.004], [-0.012, 0.0], [-0.02, 0.0]].map(q => [q[0], q[1] + 0.0005]), { closed: true, z: 0.058 }), mould(rect(0.26, 0.17, x, yy - 0.105), [[0, 0.004], [-0.012, 0.0], [-0.02, 0.0]].map(q => [q[0], q[1] + 0.0005]), { closed: true, z: 0.058 })], 'red'); add(ball(0.013, x + 0.145, yy, 0.071, 8, 5), 'steel'); sign('e' + i, 'label', 0.74, 0.105, x, yy - 0.315, 0.0515, 250); pick('edge', x - 0.39, yy - 0.38, 0, x + 0.39, yy + 0.27, 0.09, { row: r, col: c, text }); });
        [['first', 'First book'], ['mid', 'Middle book'], ['last', 'Last book']].forEach(([k, text], i) => { const x = X[i]; const keep = M; M = keep.clone().multiply(new THREE.Matrix4().makeTranslation(x, 0.501, 0.085)); const q = bookGeo(); add(q.cover, 'leather', { keep: true }); add(q.leather, 'leather'); add(q.gilt, 'gilt'); M = keep; add(cbox(0.76, 0.12, 0.086, 0.003, x, 0.415, 0.093, 'k'), 'steel'); sign('b' + i, 'label', 0.74, 0.105, x, 0.415, 0.1375, 250); pick('edge', x - 0.39, 0.35, 0, x + 0.39, 0.86, 0.11, { book: k, text }); });
        add(cbox(w - 0.1, 0.03, 0.1, 0.004, 0, 0.485, 0.09), 'marble'); solid(-w / 2, 0, w / 2, 0.1);
      },
      case(t) {
        const { W, D, Y, TOP } = CASE, s = 0.11, iw = W - 2 * s, zb = 0.03, G = [];
        for (const k of [-1, 1]) G.push(cbox(s, TOP - 0.02, D, 0.005, k * (W / 2 - s / 2), TOP / 2, D / 2, 'bk')); G.push(cbox(W + 0.06, 0.13, D + 0.03, 0.006, 0, 0.065, D / 2 + 0.015, 'bk'));
        for (const y of Y) G.push(cbox(iw, 0.034, D - 0.025, 0.004, 0, y - 0.017, D / 2 - 0.008, 'klr')); G.push(cbox(W, 0.36, D, 0.005, 0, TOP + 0.18, D / 2, 'k'), cbox(W + 0.05, 0.035, D + 0.025, 0.008, 0, TOP + 0.015, D / 2 + 0.012, 'k'), cbox(W + 0.06, 0.04, D + 0.03, 0.01, 0, TOP + 0.37, D / 2 + 0.015, 'k'), cbox(W + 0.13, 0.05, D + 0.065, 0.014, 0, TOP + 0.41, D / 2 + 0.032, 'k'), cbox(W + 0.18, 0.045, D + 0.09, 0.006, 0, TOP + 0.455, D / 2 + 0.045, 'k')); add(G, 'marble', { cut: 0.55 });
        for (const [a, b, nu, nv] of [[0.13, Y[1] - 0.03, 4, 1], [Y[1] - 0.001, Y[2] - 0.03, 24, 5], [Y[2] - 0.001, Y[3] - 0.03, 24, 5], [Y[3] - 0.001, TOP, 4, 3]]) add(flat([-iw / 2, a, zb], [iw, 0, 0], [0, b - a, 0], nu, nv), 'marble');
        for (const [r, y] of [[0, Y[0]], [1, Y[3]], [2, Y[4]]]) spines(-iw / 2 + 0.01, iw / 2 - 0.01, y, D - 0.075, 11 + r * 7 + Math.round(seedOf(t.id) * 900));
        sign(t.id, 'stone', 2.7, 0.27, 0, TOP + 0.185, D + 0.002, 190); solid(-W / 2 - 0.03, 0, W / 2 + 0.03, D + 0.04);
        const pair = t.id === 'pairs'; for (const [r, y] of [[0, Y[2]], [1, Y[1]]]) for (let c = 0; c < (pair ? 4 : 5); c++) { const x = pair ? (c < 2 ? -0.53 : 0.53) + (c % 2 ? 0.129 : -0.129) : (c - 2) * CASE.STEP, n = r * (pair ? 4 : 5) + c, k = seedOf(t.id + n) - 0.5; slot(n, new THREE.Matrix4().makeTranslation(x, y + 0.001, D - 0.115).multiply(new THREE.Matrix4().makeRotationX(-0.13)), k * (pair ? 0.02 : 0.05), pair ? (c % 2 ? 0.024 : -0.024) : 0); }
        pick('case', -W / 2, 0, 0, W / 2, TOP + 0.45, 0.2);
      },
      // the dictionaries: five shelves of thick volumes, one for each language, its name on the back, the continents on the edges of the shelves. The page writes them (lobby.js); how many
      // places there are is fixed, so that the baked light fits whatever languages there are
      dicts(t) {
        const { W, D, ROWS, PER, Y0, STEP, TOP, H: HH } = DICTS, sd = 0.11, iw = W - 2 * sd, zb = 0.03, G = [], y = i => Y0 + (ROWS - 1 - i) * STEP;
        for (const k of [-1, 1]) G.push(cbox(sd, TOP - 0.02, D, 0.005, k * (W / 2 - sd / 2), TOP / 2, D / 2, 'bk')); G.push(cbox(W + 0.06, 0.13, D + 0.03, 0.006, 0, 0.065, D / 2 + 0.015, 'bk'));
        for (let i = 0; i < ROWS; i++) G.push(cbox(iw, 0.045, D - 0.025, 0.004, 0, y(i) - 0.0225, D / 2 - 0.008, 'klr')); G.push(cbox(W, 0.29, D, 0.005, 0, TOP + 0.145, D / 2, 'k'), cbox(W + 0.05, 0.03, D + 0.025, 0.008, 0, TOP + 0.013, D / 2 + 0.012, 'k'), cbox(W + 0.06, 0.03, D + 0.03, 0.008, 0, TOP + 0.3, D / 2 + 0.015, 'k'), cbox(W + 0.13, 0.04, D + 0.065, 0.012, 0, TOP + 0.332, D / 2 + 0.032, 'k'), cbox(W + 0.18, 0.03, D + 0.09, 0.006, 0, HH - 0.015, D / 2 + 0.045, 'k')); add(G, 'marble', { cut: 0.55 });
        add(flat([-iw / 2, 0.13, zb], [iw, 0, 0], [0, TOP - 0.13, 0], 8, 10), 'marble'); add(flat([-W / 2 + 0.01, TOP + 0.03, D + 0.0012], [W - 0.02, 0, 0], [0, 0.255, 0], 20, 2), 'marble'); sign(t.id, 'stone', 2.5, 0.2, 0, TOP + 0.158, D + 0.003, 190);
        const q = iw / PER, hw = 0.052, h = BK.H, zf = D - 0.055, arc = [[-hw, -0.02], [-hw * 0.72, -0.0065], [0, 0], [hw * 0.72, -0.0065], [hw, -0.02]], nn = [[-0.9, 0.43], [-0.36, 0.93], [0, 1], [0.36, 0.93], [0.9, 0.43]], [rx, ry, rw, rh] = PAPER.spine, S = PAPER.S;
        for (let i = 0; i < ROWS; i++) {
          for (const k of [-1, 1]) sign('de' + i + (k < 0 ? 'a' : 'b'), 'edge', iw / 2, 0.036, k * iw / 4, y(i) - 0.0225, D - 0.0195, 490);
          add(flat([-iw / 2 + 0.01, y(i) + h - 0.003, zf - 0.022], [iw - 0.02, 0, 0], [0, 0, -0.2], 7, 1), 'gilt'); const P = [], N = [], U = [];
          for (let j = 0; j < PER; j++) { const xc = -iw / 2 + (j + 0.5) * q, no = i * PER + j;
            for (let a = 0; a < 4; a++) { const A = arc[a], B = arc[a + 1], u = v => (rx + 0.5 + (v / hw * 0.5 + 0.5) * (rw - 1)) / S, V = [1 - (ry + rh - 0.5) / S, 1 - (ry + 0.5) / S]; for (const [p, m, e] of [[A, nn[a], 0], [B, nn[a + 1], 0], [B, nn[a + 1], 1], [A, nn[a], 0], [B, nn[a + 1], 1], [A, nn[a], 1]]) { P.push(xc + p[0], y(i) + e * h, zf + p[1]); N.push(m[0], 0, m[1]); U.push(u(p[0]), V[e]); } }
            const g = grid([0.045, 0.3].map(v => [-0.72, 0, 0.72].map(k => [xc + k * hw, y(i) + v, zf + (k ? -0.005 : 0.0015)])), { dir: [0, 0, 1] }), gu = g.attributes.uv.array, gp = g.attributes.position.array; for (let k = 0; k < gu.length / 2; k++) { gu[k * 2] = (gp[k * 3] - xc) / (hw * 1.44) + 0.5; gu[k * 2 + 1] = (gp[k * 3 + 1] - y(i) - 0.045) / 0.255; }
            const w = { key: 'dn' + no, style: 'tome', id, w: 38, h: 126, mw: hw * 1.44, mh: 0.255, g }; signs.push(w); add(g, 'sign', { keep: true, sign: w }); pick('dict', xc - q / 2, y(i) - 0.02, zf - 0.05, xc + q / 2, y(i) + h, zf + 0.02, { n: no }); }
          const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); add(g, 'spine', { keep: true });
        }
        solid(-W / 2 - 0.03, 0, W / 2 + 0.03, D + 0.04); pick('case', -W / 2, 0, 0, W / 2, HH, 0.2);
      },
      desk(t) {
        const w = 1.24, d = 0.56; add([cbox(w, 0.1, d, 0.006, 0, 0.05, 0, 'b'), cbox(w - 0.12, 0.74, d - 0.1, 0.005, 0, 0.47, 0), mould(rect(w - 0.36, 0.42, 0, 0.42), [[0, -0.001], [0, 0.006], [0.01, 0.012], [0.022, 0.012], [0.032, 0.003], [0.034, -0.001]], { closed: true, z: d / 2 - 0.05 }), cbox(w - 0.06, 0.04, d - 0.04, 0.012, 0, 0.855, 0), cbox(w + 0.04, 0.05, d + 0.06, 0.008, 0, 0.9, 0)], 'marble', { cut: 0.4 });
        plate(t.id, 1.0, 0.19, 0, 0.735, d / 2 - 0.044, 330); solid(-w / 2 - 0.02, -d / 2 - 0.03, w / 2 + 0.02, d / 2 + 0.03, 0.925, { on: [{ u0: -0.35, u1: 0.35, v0: -0.19, v1: 0.23, y: 1.045, k: -0.546, v: 0.02 }] });   /* (the sloping rest, with the book or the keys on it) */ pick('desk', -w / 2 - 0.02, 0.3, -d / 2, w / 2 + 0.02, 1.25, d / 2 + 0.03, { key: t.id });
        const keep = M; M = keep.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.99, 0.02)).multiply(new THREE.Matrix4().makeRotationX(0.5));   // a sloping rest towards you
        add([cbox(0.7, 0.03, 0.46, 0.004, 0, 0, 0), cbox(0.7, 0.05, 0.02, 0.004, 0, 0.015, 0.235)], 'marble', { cut: 0.1 });
        if (t.id === 'find') { // an open book
          for (const k of [-1, 1]) { const rows = [], w2 = 0.24, h2 = 0.335; for (let i = 0; i <= 6; i++) { const u = i / 6, y = 0.022 + 0.022 * Math.pow(Math.sin(Math.min(1, u * 1.15 + 0.08) * PI), 0.7) * (1 - 0.35 * u); rows.push([[k * u * w2, y, h2 / 2], [k * u * w2, y, -h2 / 2]]); } const g = grid(rows, { dir: [0, 1, 0] }), P = g.attributes.position.array, U = g.attributes.uv.array; for (let i = 0; i < U.length / 2; i++) { U[i * 2] = k < 0 ? 1 + P[i * 3] / w2 : P[i * 3] / w2; U[i * 2 + 1] = 0.5 - P[i * 3 + 2] / h2; } add(region(g, PAPER.page, PAPER.S), 'paper', { keep: true }); add(cbox(0.245, 0.006, h2 + 0.012, 0.002, k * 0.1235, 0.019, 0), 'leather'); add([cbox(0.232, 0.013, 0.002, 0, k * 0.118, 0.029, h2 / 2 - 0.0005), cbox(0.002, 0.010, h2, 0, k * 0.2385, 0.0275, 0)], 'gilt'); }
        } else { // keys: the ten figures
          add(cbox(0.36, 0.022, 0.38, 0.005, 0, 0.026, -0.005), 'steel'); for (let i = 0; i < 12; i++) { const x = (i % 3 - 1) * 0.105, z = ((i / 3 | 0) - 1.5) * 0.086 - 0.005; add(cbox(0.09, 0.014, 0.07, 0.006, x, 0.043, z), 'white'); const g = quad(0.07, 0.056).rotateX(-PI / 2).translate(x, 0.0506, z), q = { key: 'k' + i, style: 'key', id, w: 40, h: 32, mw: 0.07, mh: 0.056, g }; signs.push(q); add(g, 'sign', { keep: true, sign: q }); }
        } M = keep;
      },
      easel(t) {
        const top = [0, 1.98, -0.1], L = [[-0.42, 0, 0.12], [0.42, 0, 0.12], [0, 0, -0.62]], G = L.map(p => rod(p, [p[0] * 0.1, top[1], top[2]], 0.017, 8, 2)); G.push(rod([-0.36, 0.72, 0.08], [0.36, 0.72, 0.08], 0.014, 8, 2), rod([-0.5, 0.78, 0.11], [0.5, 0.78, 0.11], 0.016, 8, 2), rod([-0.3, 0.76, 0.02], [-0.3, 0.78, 0.11], 0.012, 6, 1), rod([0.3, 0.76, 0.02], [0.3, 0.78, 0.11], 0.012, 6, 1)); add(G, 'red');
        const keep = M; M = keep.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.8, 0.085)).multiply(new THREE.Matrix4().makeRotationX(-0.095)); add(cbox(0.94, 0.94, 0.026, 0.003, 0, 0.47, 0), 'paper'); sign('easel', 'drawing', 0.9, 0.9, 0, 0.47, 0.0138, 330); M = keep;
        plate(t.id, 0.9, 0.17, 0, 0.6, 0.1, 330); solid(-0.45, -0.55, 0.45, 0.14, 1.9, { no: true }); pick('easel', -0.5, 0.45, -0.1, 0.5, 1.95, 0.16);
      },
      table(t) {
        const w = 2.3, d = 1.0, y = 0.84, leg = () => turn([[0.30, 0], [0.30, 0.05], [0.26, 0.07], [0.27, 0.10], [0.20, 0.13], [0.13, 0.2], [0.105, 0.34], [0.13, 0.5], [0.19, 0.6], [0.2, 0.63], [0.25, 0.66], [0.27, 0.7], [0.27, 0.74]], 20, { deg: 40 });
        add([mv(leg(), -0.68, 0, 0), mv(leg(), 0.68, 0, 0), cbox(w - 0.2, 0.075, d - 0.18, 0.006, 0, y - 0.095, 0), cbox(w, 0.05, d, 0.014, 0, y - 0.025, 0)], 'marble', { cut: 0.17 }); plate(t.id, 1.05, 0.12, 0, y - 0.118, d / 2 - 0.082, 330);
        solid(-w / 2, -d / 2, w / 2, d / 2, y, { on: [0, 1, 2, 3].map(i => ({ u0: (i - 1.5) * 0.53 - 0.13, u1: (i - 1.5) * 0.53 + 0.13, v0: 0.01, v1: 0.365, y: y + BK.T, k: 0, v: 0, book: i })) }); pick('table', -w / 2, 0.55, -d / 2, w / 2, y + 0.01, d / 2 + 0.02);
        for (let i = 0; i < 4; i++) slot(i, new THREE.Matrix4().makeTranslation((i - 1.5) * 0.53, y + BK.T / 2, 0.36).multiply(new THREE.Matrix4().makeRotationY([0.06, -0.05, 0.04, -0.07][i])).multiply(new THREE.Matrix4().makeRotationX(-PI / 2)), 0.03 * (i % 2 ? 1 : -1));
      },
      bench() { add([cbox(1.9, 0.07, 0.46, 0.012, 0, 0.42, 0.29), cbox(1.78, 0.04, 0.4, 0.008, 0, 0.37, 0.28), cbox(0.22, 0.36, 0.36, 0.008, -0.66, 0.18, 0.27, 'b'), cbox(0.22, 0.36, 0.36, 0.008, 0.66, 0.18, 0.27, 'b')], 'marble', { cut: 0.4 }); solid(-0.95, 0, 0.95, 0.53, 0.455); for (let i = 0; i < 3; i++) seat((i - 1) * 0.6, 0.455, 0.27, i); pick('bench', -0.95, 0, 0.05, 0.95, 0.5, 0.53); }
    };
    for (const t of T) { room = t.x > MAIN.x1 + 0.2 ? 'gal' : 'main'; id = t.id; free = /^(desk|table|easel)$/.test(t.kind); M = M4(t.x, 0, t.z, t.r); (make[t.kind] || (() => { }))(t); yield; } M = null; free = false;

    // walls you cannot walk through, with their openings (doors are closed off by the page until they are open)
    const S = (x0, z0, x1, z1, more) => solids.push(Object.assign({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, c: 1, s: 0, top: 9 }, more)), far = -9;
    const holed = (list, x0, x1, z0, z1) => { let at = x0; for (const t of list.slice().sort((a, b) => a.x - b.x)) { S(at, z0, t.x - DOOR.w / 2, z1); S(t.x - DOOR.w / 2, z0, t.x + DOOR.w / 2, z1, { door: t.id }); at = t.x + DOOR.w / 2; } S(at, z0, x1, z1); };
    holed(byWall('far'), -7, 7, -8, MAIN.z0); holed(byWall('near'), -7, MAIN.x1, MAIN.z1, 8); S(-7, -8, MAIN.x0, 8); S(MAIN.x1, -8, GAL.x0, ARCH.z - ARCH.w / 2); S(MAIN.x1, ARCH.z + ARCH.w / 2, GAL.x0, 8); S(GAL.x1, -8, 13, 8); S(GAL.x0, -8, 13, GAL.z0);
    holed([{ id: 'next', x: (GAL.x0 + GAL.x1) / 2 }], GAL.x0, 13, GAL.z1, 8); void far;

    // ---------- the places in the pictures: light (lm), signs ----------
    let k = 14, LH = 0; for (; k > 4; k -= 0.25) { for (const s of surfs) { s.w = Math.ceil(s.mw * k) + 3; s.h = Math.ceil(s.mh * k) + 3; } LH = pack(surfs, 512); if (LH <= 256) break; } const LM = { W: 512, H: 256, k };
    for (const p of parts) if (p.lm) { const a = p.g.attributes.luv.array, s = p.lm; for (let i = 0; i < a.length; i += 2) { a[i] = (s.x + 1.5 + a[i] * k) / LM.W; a[i + 1] = (s.y + 1.5 + a[i + 1] * k) / LM.H; } }
    const SG = { W: 1024, H: 1024 }, dark = { key: 'shade', style: 'shade', id: '', w: 68, h: 68, mw: 1, mh: 1, g: null }; signs.push(dark); { const h = pack(signs, SG.W); if (h > SG.H) SG.H = 2048; for (const q of signs) if (q.g) region(q.g, [q.x + 2, q.y + 2, q.w - 4, q.h - 4], { w: SG.W, h: SG.H }); }
    for (const g of shades) region(g, [dark.x + 2, dark.y + 2, 64, 64], { w: SG.W, h: SG.H }); for (const p of parts) if (p.art != null) region(p.g, p.label ? ART.label(p.art) : ART.pic(p.art), { w: ART.W, h: ART.H }); let nv = 0; for (const p of parts) { p.at = nv; p.n = p.g.attributes.position.count; nv += p.n; }
    return { parts, signs, solids, picks, lamps, slots, leaves, doors, surfs, seats, LM, SG, nv, things: T };
  }
  // a short name of a layout: the baked light belongs to one
  function sig(things) { const s = JSON.stringify((things || THINGS).filter(t => !t.hide).map(t => [t.id, t.kind, +t.x.toFixed(3), +t.z.toFixed(3), +(t.r || 0).toFixed(1), t.wall || ''])); let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return (h >>> 0).toString(36); }
  // what the light baker needs (lobby-bake.js)
  function bakeInput(B) {
    const P = new Float32Array(B.nv * 3), N = new Float32Array(B.nv * 3), luv = new Float32Array(B.nv * 2), alb = new Float32Array(B.nv / 3), lm = [];
    for (const p of B.parts) { const a = p.g.attributes, F = FIN[p.fin]; P.set(a.position.array, p.at * 3); N.set(a.normal.array, p.at * 3); alb.fill(F.e ? -2 : p.fin === 'sign' || p.slot ? -1 : F.a, p.at / 3, (p.at + p.n) / 3); if (p.lm) { luv.set(a.luv.array, p.at * 2); lm.push([p.at, p.n, B.surfs.indexOf(p.lm)]); } }
    return { P, N, luv, alb, lm, LM: B.LM, surfs: B.surfs.map(s => ({ O: s.O, U: s.U, V: s.V, x: s.x, y: s.y, w: s.w, h: s.h, mw: s.mw, mh: s.mh })), lamps: B.lamps, S: 4, strip: 13, lamp: 0.95 };
  }
  return { bakeInput, H, WALL, MAIN, GAL, ARCH, BOUNDS, SPAWN, CASE, DICTS, BK, SLIP, DOOR, PIC, PICY, THINGS, FIN, PAPER, ART, build, steps, sig, pack, bookGeo };
})();
/* To change in n-live/PROTOCOL.md (and its worker) for this room: x is -600..1180, z is -700..700 centimetres (it says -500..500 for both);
   the arrival places are LOBBY.SPAWN (20, metres). Heading and poses fit as they are. */
if (typeof module !== 'undefined') module.exports = LOBBY;
