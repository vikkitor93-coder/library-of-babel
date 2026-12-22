/* Default template, part 1: the gallery itself (repeats along the whole corridor). Owner: gallery. Shapes: gallery-geo.js.
   rail = metres from the railing plane (minus = towards the wall), wall = metres from the wall face, y from the floor. */
var TPL_GALLERY = function (O, M, K) {
  'use strict';
  const { MID, ACC, SHELF_LEN, r2 } = K, W = '#ffffff', stone = M({ rough: 0.45 }), glow = M({ emissive: '#ffe3bd', emi: 1 });
  const x0 = r2(ACC - 0.1), x1 = r2(ACC + SHELF_LEN + 0.14);   // the shelf front with its pilasters, which stand on the piers beside it: nothing may stand in front of a book
  return [
      // floor
      O('floor', 'Walkway floor and ceiling slab', 'slab', { fit: 'segwalk', pos: [0, -0.15, 0], size: [1, 0.3, 1], color: W, tex: 'marble', mat: M({ rough: 0.25 }), solid: true }),
      O('carpet', 'Carpet', 'runner', { anchor: 'rail', fit: 'seg', pos: [0, 0.006, -1.355], size: [1, 0.012, 1.99], color: W, tex: 'carpet', mat: M({ rough: 1 }) }),   // bare marble: 0.3 m along the railing and along the shelves
      O('lip', 'Floor edge (entablature)', 'entablature', { anchor: 'rail', fit: 'seg', pos: [0, -0.21, 0.12], size: [1, 0.42, 0.24], color: W, tex: 'marble', mat: stone }),
      // wall of books
      O('wallShelves', 'Wall behind shelves', 'box', { pos: [MID, 2.0, -0.1], size: [SHELF_LEN, 4.0, 0.2], color: '#efe9de', solid: true }),
      O('shelves', 'Book shelves', 'shelves', { pos: [MID, 1.878, 0.19], size: [SHELF_LEN, 1, 0.38], color: W, tex: 'books', mat: stone, params: { pitch: 0.457 }, solid: true }),
      O('frieze', 'Cornice over shelves', 'cornice', { pos: [r2((x0 + x1) / 2), 3.862, 0.45], size: [r2(x1 - x0), 0.276, 0.34], color: W, tex: 'marble', mat: stone }),
      O('wash', 'Hidden light in the cornice', 'lightline', { fit: 'seg', pos: [0, 3.7625, 0.4415], size: [1, 0.018, 0.046], color: '#fff1da', mat: glow, params: { frame: 0.0365 } }),
      O('pil0', 'Pilaster at segment edge', 'pilaster', { pos: [0.07, 2.0, 0.12], size: [0.14, 4.0, 0.36], color: W, tex: 'marble', mat: stone, solid: true }),
      O('pil1', 'Pilaster by shelves', 'pilaster', { pos: [r2(ACC - 0.05), 2.0, 0.12], size: [0.1, 4.0, 0.36], color: W, tex: 'marble', mat: stone, solid: true }),
      O('crown', 'Cornice over the rest area', 'crown', { pos: [r2((0.14 + x0) / 2), 3.846, 0.306], size: [r2(x0 - 0.14), 0.308, 0.612], color: W, tex: 'marble', mat: stone }),
      // balustrade
      O('rail', 'Handrail, painted pipe', 'rail', { anchor: 'rail', fit: 'seg', pos: [0, 0.55, 0], size: [1, 1.1, 0.12], color: '#69463f', tex: 'paint', mat: M({ rough: 0.46 }), solid: true, inter: 'lean' }),
      O('railstone', 'Balustrade rails (marble)', 'railstone', { anchor: 'rail', fit: 'seg', pos: [0, 0.55, 0], size: [1, 1.1, 0.17], color: W, tex: 'marble', mat: stone, inter: 'lean' }),
      O('balusters', 'Balusters', 'balusters', { anchor: 'rail', fit: 'seg', pos: [0, 0.504, 0], size: [1, 0.898, 0.12], color: W, tex: 'marble', mat: stone }),
      O('posts', 'Railing posts', 'posts', { anchor: 'rail', fit: 'seg', pos: [0, 0.68, 0], size: [1, 1.36, 0.3], color: W, tex: 'marble', mat: stone, params: { spacing: 3.2 } }),
      // ceiling
      O('soffit', 'Ceiling edge beam', 'soffit', { anchor: 'rail', fit: 'seg', pos: [0, 3.94, -0.41], size: [1, 0.12, 0.9], color: W, tex: 'marble', mat: stone }),
      O('strip', 'Ceiling light strip', 'lightline', { anchor: 'rail', fit: 'seg', pos: [0, 3.895, -0.5], size: [1, 0.036, 0.1], color: '#fff1da', mat: glow, params: { frame: 0.035 } }),
      O('beams', 'Ceiling beams', 'beams', { anchor: 'rail', fit: 'seg', pos: [0, 3.9475, -1.925], size: [1, 0.105, 2.27], color: W, tex: 'marble', mat: stone }),
  ];
};
