/* Library of Babel: the segment template. One JSON template describes every object in one segment of one gallery.
   The library repeats it on every floor, every segment and (turned round) on the facing gallery.
   Sizes come from A Short Stay in Hell where the book gives them; see NOTE fields. */
var SEGT = (function () {
  'use strict';
  const r2 = v => Math.round(v * 1000) / 1000;
  // ---------- default template (the novella) ----------
  const SHELF_LEN = r2(1600 * 0.0381);          // 1,600 books x 1.5 in = 60.96 m (200 ft)
  const ACC = 3.05;                              // accommodation break: 10 ft
  const MID = r2(ACC + SHELF_LEN / 2);
  function O(id, name, type, p) { return Object.assign({ id, name, type, anchor: 'wall', fit: '', pos: [0, 0, 0], rot: [0, 0, 0], size: [1, 1, 1], scale: [1, 1, 1], color: '#f4efe6', tex: 'none', mat: { rough: 0.85, metal: 0, emissive: '#000000', emi: 0, opacity: 1 }, light: { kind: 'none', color: '#ffffff', intensity: 1, range: 8, shadow: false }, tag: '', text: '', params: {}, solid: false, matOf: '', inter: '' }, p); }
  const M = (o) => Object.assign({ rough: 0.85, metal: 0, emissive: '#000000', emi: 0, opacity: 1 }, o);
  // Rest area (10 ft): stairwell opening on the left, bedroom opening on the right (seen from the walkway).
  // Behind the wall: an enclosed switch-back stairwell, a bedroom with seven metal-framed beds, and a bathroom.
  const H = 4.3, HALF = 2.15;
  const DEFAULT = {
    v: 3, name: 'Default (novella)',
    g: {
      floorH: H, segLen: r2(ACC + SHELF_LEN), walkway: 3.05, chasm: 30.5,
      fogColor: '#e9e4da', fogNear: 8, fogFar: 170, bg: '#e9e4da',
      ambColor: '#ffffff', amb: 0.12, hemiSky: '#fffdf6', hemiGround: '#d2c8b6', hemi: 0.62, sun: 0.3,
      layout: { shelves: 8, perShelf: 1600 },
      peopleMin: 2, peopleMax: 4
    },
    objects: [
      ...TPL_GALLERY(O, M, { MID, ACC, SHELF_LEN, H, HALF, r2 }),
      ...TPL_REST(O, M, { MID, ACC, SHELF_LEN, H, HALF, r2 })
    ]
  };
  const TYPES = Object.keys(GEO.types);      // every type registered in geo.js, gallery-geo.js and props.js
  const TEXES = ['none', 'marble', 'books', 'balusters', 'rules', 'clock', 'daysign', 'kiosk', 'carpet', 'paint', 'metal', 'tiles', 'floortiles', 'text', 'marbleDark', 'plaster', 'brass', 'steel', 'glass', 'porcelain', 'linen', 'wool', 'stone'];   // surface finishes (LOOK.FINISH)
  const INTERS = ['', 'read', 'lie', 'sit', 'lean', 'blanket', 'pickup', 'wear', 'drink', 'kiosk', 'shower', 'sink', 'toilet', 'mirror', 'light', 'door'];
  const TAGS = ['', 'clock', 'sign', 'rules', 'kiosk', 'door', 'fountain', 'bed', 'stairs', 'bath', 'item'];
  const clone = t => JSON.parse(JSON.stringify(t));
  // where things stood before 2026-12-23: the food counter at the railing, the light switch, the bedroom's own fountain (gone)
  const WAS = { kiosk: [2.3, 0.625, -0.55], bedSwitch: [1.57, 1.25, -0.7], fountain: [1.78, 0.45, -1.3], bowl: [1.82, 0.94, -1.3] };
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const col = (v, d) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : d);
  const v3 = (a, d) => [0, 1, 2].map(i => num(a && a[i], d[i]));
  // make any JSON into a safe template (missing fields filled from defaults)
  function clean(t) {
    if (!t || typeof t !== 'object' || !Array.isArray(t.objects)) throw new Error('Not a segment template');
    if (!(t.v >= 2)) return clone(DEFAULT); // layouts saved before walking physics existed have no solid parts: use the novella layout
    const D = DEFAULT.g, g = Object.assign({}, D, t.g || {});
    Object.keys(g).forEach(k => { if (!(k in D)) delete g[k]; });
    Object.keys(D).forEach(k => { if (k === 'layout') return; if (typeof D[k] === 'number') g[k] = num(g[k], D[k]); else g[k] = col(g[k], D[k]); });
    g.peopleMin = Math.max(0, Math.min(12, Math.round(g.peopleMin))); g.peopleMax = Math.max(g.peopleMin, Math.min(12, Math.round(g.peopleMax)));
    g.floorH = Math.max(2.2, g.floorH); g.segLen = Math.max(4, g.segLen); g.walkway = Math.max(0.8, g.walkway); g.chasm = Math.max(0, g.chasm);
    const L = (t.g && t.g.layout) || D.layout;
    g.layout = { shelves: Math.max(1, Math.min(20, Math.round(num(L.shelves, 8)))), perShelf: Math.max(1, Math.min(20000, Math.round(num(L.perShelf, 1600)))) };
    const ids = new Set(); let shelvesSeen = false;
    const objects = [];
    t.objects.forEach((o, i) => {
      // saved layouts: the old wide pilasters and the hall fountain stood in front of books
      if (o && o.pos && o.size) { const d = DEFAULT.objects.find(x => x.id === o.id), old = { pil0: [0, 0.36], pil1: [ACC, 0.3], hallFountain: [3.05, 0.4], hallBowl: [3.05, 0.32] }[o.id]; if (d && old && Math.abs(o.pos[0] - old[0]) < 0.001 && Math.abs(o.size[0] - old[1]) < 0.001) o = Object.assign({}, o, { pos: d.pos.slice(), size: d.size.slice() }); }
      // saved whole layouts from before the dispenser went into the bedroom wall: what still stands where it did moves with it
      if (o && o.pos && WAS[o.id]) { const w = WAS[o.id]; if (w.every((v, k) => Math.abs(o.pos[k] - v) < 0.001)) { const d = DEFAULT.objects.find(x => x.id === o.id); if (!d) return; o = Object.assign({}, o, clone(d)); } }
      if (!o || typeof o !== 'object' || o.type === 'inlay' || o.type === 'rug') return;   // brass floor lines and the bedroom runner are gone
      const type = TYPES.includes(o.type) ? o.type : 'box';
      if (type === 'shelves') { if (shelvesSeen) return; shelvesSeen = true; }
      let id = String(o.id || type + i).replace(/[^\w-]/g, '').slice(0, 40) || 'o' + i; while (ids.has(id)) id += '_'; ids.add(id);
      const m = o.mat || {}, l = o.light || {};
      objects.push({
        id, name: String(o.name || type).slice(0, 60), type,
        anchor: ['wall', 'rail', 'free'].includes(o.anchor) ? o.anchor : 'wall', fit: ['', 'seg', 'walk', 'segwalk'].includes(o.fit) ? o.fit : '',
        pos: v3(o.pos, [0, 0, 0]), rot: v3(o.rot, [0, 0, 0]), size: v3(o.size, [1, 1, 1]).map(x => Math.max(0.001, x)), scale: v3(o.scale, [1, 1, 1]),
        color: col(o.color, '#f4efe6'), tex: TEXES.includes(o.tex) ? o.tex : 'none',
        mat: { rough: Math.min(1, Math.max(0, num(m.rough, 0.85))), metal: Math.min(1, Math.max(0, num(m.metal, 0))), emissive: col(m.emissive, '#000000'), emi: Math.max(0, num(m.emi, 0)), opacity: Math.min(1, Math.max(0.02, num(m.opacity, 1))) },
        light: { kind: ['none', 'point', 'spot'].includes(l.kind) ? l.kind : 'none', color: col(l.color, '#ffffff'), intensity: Math.max(0, num(l.intensity, 1)), range: Math.max(0, num(l.range, 8)), shadow: !!l.shadow },
        tag: TAGS.includes(o.tag) ? o.tag : '', text: String(o.text || '').slice(0, 120), solid: !!o.solid, inter: INTERS.includes(o.inter) ? o.inter : '', matOf: typeof o.matOf === 'string' ? o.matOf.slice(0, 40) : '',
        params: Object.fromEntries(Object.entries(o.params || {}).filter(([k, v]) => typeof v === 'number' && isFinite(v)).map(([k, v]) => [k, v]))
      });
    });
    if (!shelvesSeen) objects.push(clone(DEFAULT.objects.find(o => o.type === 'shelves')));
    return { v: Math.max(2, t.v | 0), name: String(t.name || 'Layout').slice(0, 60), g, objects };
  }
  // material source: an object can borrow colour, texture and material from another (beds use the railing's metal)
  function matSrc(o, t) { if (!o.matOf) return o; const m = t.objects.find(x => x.id === o.matOf && x !== o); return m && !m.matOf ? m : o; }
  function same(a, b) { return JSON.stringify(clean(a)) === JSON.stringify(clean(b)); }
  // where the shelves are and how books map to them
  function shelvesOf(t) { return t.objects.find(o => o.type === 'shelves'); }
  function shelfHeight(t) { const s = shelvesOf(t); return t.g.layout.shelves * (s.params.pitch || 0.457); }
  return { INTERS, matSrc, DEFAULT: clean(DEFAULT), TYPES, TEXES, TAGS, clean, clone, same, shelvesOf, shelfHeight, SHELF_LEN, ACC };
})();
