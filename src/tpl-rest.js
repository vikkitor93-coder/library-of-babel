/* Default template, part 2: the rest area (first 3 m of every segment: stairwell, bedroom, bathroom, clock, plaque, kiosk). */
var TPL_REST = function (O, M, K) {
  'use strict';
  const { MID, ACC, SHELF_LEN, H, HALF, r2 } = K;
  // seven beds along the bedroom's right-hand wall (seen walking in), heads to the wall; frames use the railing's metal
  const beds = [], BX = 3.98, LAMP = '#ffe6c6', opal = { color: '#fff4e0', mat: M({ emissive: LAMP, emi: 1 }) }, china = { color: '#f4f4f2', tex: 'porcelain', mat: M({ rough: 0.12 }) }, st = { color: '#ffffff', tex: 'steel', mat: M({ rough: 0.36, metal: 1 }) }, rp = { color: '#69463f', tex: 'paint', mat: M({ rough: 0.46 }) }, mb = { color: '#ffffff', tex: 'marble', mat: M({ rough: 0.24 }) }, pl = { color: '#e8e8e5', tex: 'plaster', mat: M({ rough: 0.92 }) }, dp = { color: '#c6c8c5', tex: 'paint', mat: M({ rough: 0.4 }) }, cp = { color: '#ffffff', tex: 'carpet', mat: M({ rough: 1 }) };
  for (let i = 0; i < 7; i++) {
    const z = r2(-1.9 - i * 1.25), n = i + 1;
    beds.push(
      O('bed' + n + 'Frame', 'Bed ' + n + ' frame', 'bedframe', { pos: [BX, 0.45, z], rot: [0, -90, 0], size: [0.95, 0.9, 2.0], matOf: 'rail', tag: 'bed', inter: 'lie' }),
      O('bed' + n + 'Mattress', 'Bed ' + n + ' mattress', 'mattress', { pos: [BX, 0.48, z], size: [1.95, 0.2, 0.9], color: '#e9e9e5', tex: 'linen', mat: M({ rough: 0.95 }), tag: 'bed', solid: true, inter: 'lie' }),
      O('bed' + n + 'Sheet', 'Bed ' + n + ' fitted sheet', 'fitsheet', { pos: [BX, 0.483, z], size: [1.97, 0.206, 0.92], color: '#efefec', tex: 'linen', mat: M({ rough: 0.95 }), tag: 'bed', inter: 'lie' }),
      O('bed' + n + 'Pillow', 'Bed ' + n + ' pillow', 'pillow', { pos: [r2(BX + 0.72), 0.65, z], size: [0.36, 0.12, 0.62], color: '#f3f3f0', tex: 'linen', mat: M({ rough: 0.95 }), tag: 'bed', inter: 'pickup' }),
      O('bed' + n + 'Blanket', 'Bed ' + n + ' blanket', 'blanket', { pos: [r2(BX - 0.33), 0.61, z], size: [1.3, 0.05, 0.97], color: '#b9bab8', tex: 'wool', mat: M({ rough: 1 }), tag: 'bed', inter: 'blanket' }),
      O('bed' + n + 'Smock', 'Bed ' + n + ' smock (folded)', 'smock', { pos: [r2(BX - 0.68), 0.67, z], size: [0.32, 0.07, 0.42], color: '#efede7', tex: 'linen', mat: M({ rough: 0.95 }), tag: 'bed', inter: 'wear' }));
  }
  // a lining is the finish of one side of a wall: a thin face 4 mm proud of it. ry: 0 looks to +z, 90 to +x, -90 to -x, 180 to -z
  const lin = (id, name, x, y, z, ry, L, h, params, tag, extra) => O(id, name, 'lining', Object.assign({ pos: [r2(x), r2(y), r2(z)], rot: [0, ry, 0], size: [r2(L), r2(h), 0.008], tag: tag || '', params }, pl, extra));
  const BH = 2.8, T4 = 0.004;
  return [
      O('wallL', 'Wall left of stairwell', 'box', { pos: [0.125, 2.0, -0.1], size: [0.25, 4.0, 0.2], ...mb, solid: true }),
      O('wallMid', 'Wall between openings', 'box', { pos: [1.55, 2.0, -0.1], size: [0.4, 4.0, 0.2], ...mb, solid: true }),
      O('wallR', 'Wall right of bedroom', 'box', { pos: [2.95, 2.0, -0.1], size: [0.2, 4.0, 0.2], ...mb, solid: true }),
      O('wallTop', 'Wall over the openings', 'box', { pos: [1.55, 3.1, -0.1], size: [2.6, 1.8, 0.2], ...mb, solid: true }),
      O('clock', 'Clock', 'clock', { pos: [2.3, 3.3, 0.05], size: [0.6, 0.6, 0.07], color: '#ffffff', tex: 'clock', mat: M({ rough: 0.25 }), tag: 'clock', inter: 'read' }),
      O('daysign', 'Year and day readout', 'daysign', { pos: [2.3, 2.62, 0.02], size: [0.9, 0.16, 1], color: '#ffffff', tex: 'daysign', mat: M({ rough: 0.2 }), tag: 'sign', inter: 'read' }),
      O('rules', 'Rules plaque', 'plaque', { pos: [0.8, 3.04, 0.02], size: [0.95, 1.16, 1], color: '#ffffff', tex: 'rules', mat: M({ rough: 0.3 }), tag: 'rules', inter: 'read' }),
      O('hallLamp', 'Lamp over the clock', 'globe', { pos: [2.3, 3.8, 1.2], size: [0.2, 0.2, 0.2], ...opal, params: { rod: 0.2 }, light: { kind: 'point', color: LAMP, intensity: 0.8, range: 10, shadow: false } }),
      // stairwell: enclosed switch-back stairs behind the left opening; repeats every floor, so it leads to the same spot above and below
      O('swFloor', 'Stairwell front landing', 'box', { pos: [0.225, -0.1, -0.65], size: [2.45, 0.2, 1.3], ...mb, tag: 'stairs', solid: true }),
      O('swFlightUp', 'Stairs, first flight', 'stairs', { pos: [-0.4, HALF / 2, -2.92], size: [1.2, HALF, 3.24], ...mb, tag: 'stairs', solid: true, inter: 'read' }),
      O('swLanding', 'Stairwell half landing', 'box', { pos: [0.225, HALF - 0.1, -5.07], size: [2.45, 0.2, 1.06], ...mb, tag: 'stairs', solid: true }),
      O('swFlight2', 'Stairs, second flight', 'stairs', { pos: [0.85, HALF + HALF / 2, -2.92], rot: [0, 180, 0], size: [1.2, HALF, 3.24], ...mb, tag: 'stairs', solid: true }),
      O('swRailMid', 'Stairwell middle rail', 'stairrail', { pos: [0.225, 2.15, -2.92], size: [0.06, 4.3, 3.24], ...rp, tag: 'stairs' }),
      O('swWallL', 'Stairwell left wall', 'box', { pos: [-1.05, H / 2, -2.9], size: [0.1, H, 5.6], ...pl, tag: 'stairs', solid: true }),
      // in four pieces: the food dispenser is set into it from the bedroom side (hole z -0.48 to -0.92, y 0.995 to 1.545)
      O('swWallR', 'Stairwell right wall', 'box', { pos: [1.5, H / 2, -3.31], size: [0.1, H, 4.78], ...pl, tag: 'stairs', solid: true }),
      O('swWallRf', 'Stairwell right wall, front', 'box', { pos: [1.5, H / 2, -0.29], size: [0.1, H, 0.38], ...pl, tag: 'stairs', solid: true }),
      O('swWallRu', 'Stairwell right wall, under the dispenser', 'box', { pos: [1.5, 0.4975, -0.7], size: [0.1, 0.995, 0.44], ...pl, tag: 'stairs', solid: true }),
      O('swWallRo', 'Stairwell right wall, over the dispenser', 'box', { pos: [1.5, r2((H + 1.545) / 2), -0.7], size: [0.1, r2(H - 1.545), 0.44], ...pl, tag: 'stairs', solid: true }),
      O('swWallB', 'Stairwell back wall', 'box', { pos: [0.225, H / 2, -5.65], size: [2.65, H, 0.1], ...pl, tag: 'stairs', solid: true }),
      O('swLamp', 'Stairwell lamp', 'globe', { pos: [-0.39, 3.95, -5.44], size: [0.18, 0.18, 0.18], ...opal, params: { wall: 0.152 }, light: { kind: 'point', color: LAMP, intensity: 0.9, range: 7, shadow: false }, tag: 'stairs' }),
      // bedroom: goes straight back from the opening, seven beds on the right-hand wall, the food dispenser and the light switch by the entrance
      O('bedFloor', 'Bedroom floor', 'box', { pos: [3.275, -0.1, -5.325], size: [3.6, 0.2, 10.65], ...cp, tag: 'door', solid: true }),
      O('bedWallL', 'Bedroom left wall (back part)', 'box', { pos: [1.5, 1.4, -10.15], size: [0.1, 2.8, 8.9], ...pl, tag: 'door', solid: true }),
      O('bedWallR', 'Bedroom right wall', 'box', { pos: [5.05, 1.4, -7.4], size: [0.1, 2.8, 14.4], ...pl, tag: 'door', solid: true }),
      O('partL', 'Wall to the bathroom (left)', 'box', { pos: [1.65, 1.4, -10.65], size: [0.3, 2.8, 0.1], ...pl, tag: 'door', solid: true }),
      O('partR', 'Wall to the bathroom (right)', 'box', { pos: [3.925, 1.4, -10.65], size: [2.25, 2.8, 0.1], ...pl, tag: 'door', solid: true }),
      O('partTop', 'Over the bathroom door', 'box', { pos: [2.3, 2.45, -10.65], size: [1.0, 0.7, 0.1], ...pl, tag: 'door', solid: true }),
      O('bathDoor', 'Bathroom door', 'paneldoor', { pos: [2.3, 1.05, -10.65], size: [1.0, 2.1, 0.05], ...dp, tag: 'bath', solid: true, inter: 'door', params: { open: 1 } }),
      O('bedCeil', 'Bedroom ceiling', 'box', { pos: [3.275, 2.85, -5.4], size: [3.6, 0.1, 10.6], ...pl, color: '#eeeeeb', tag: 'door', solid: true }),
      O('bedPanel1', 'Bedroom ceiling light', 'ceilpanel', { pos: [3.275, 2.79, -3.0], size: [0.5, 0.02, 1.2], ...opal, params: { group: 1 } }),
      O('bedPanel2', 'Bedroom ceiling light', 'ceilpanel', { pos: [3.275, 2.79, -8.0], size: [0.5, 0.02, 1.2], ...opal, params: { group: 1 } }),
      O('bedSkirt', 'Bedroom skirting', 'box', { pos: [5.0, 0.06, -5.4], size: [0.04, 0.12, 10.5], color: '#ffffff', tex: 'marble', mat: M({ rough: 0.24 }), tag: 'door' }),
      O('hallFountain', 'Drinking fountain (hall)', 'fountain', { pos: [1.55, 0.45, 0.19], size: [0.4, 0.9, 0.3], ...mb, tag: 'fountain', solid: true, inter: 'drink' }),
      O('hallBowl', 'Hall fountain bowl', 'bowl', { pos: [1.55, 0.94, 0.24], size: [0.32, 0.08, 0.32], ...mb, tag: 'fountain', inter: 'drink' }),
      O('bedSwitch', 'Bedroom light switch', 'lightswitch', { pos: [1.57, 1.25, -1.3], size: [0.03, 0.12, 0.08], ...st, inter: 'light', params: { group: 1 } }),
      O('kiosk', 'Food dispenser', 'dispenser', { pos: [1.554, 1.27, -0.7], rot: [0, 90, 0], size: [0.44, 0.56, 0.09], ...mb, tag: 'kiosk', solid: true, inter: 'kiosk' }),
      O('bedLamp', 'Bedroom lamp', 'globe', { pos: [3.275, 2.55, -5.4], size: [0.2, 0.2, 0.2], ...opal, light: { kind: 'point', color: LAMP, intensity: 1.5, range: 10, shadow: false }, tag: 'door', params: { group: 1, rod: 0.25 } }),
      ...beds,
      // bathroom at the far end of the bedroom: shower, sink, toilet, and a full-length mirror on the wall opposite the sink
      O('bathFloor', 'Bathroom floor', 'box', { pos: [3.275, -0.1, -12.625], size: [3.6, 0.2, 3.95], color: '#cbcdcb', tex: 'floortiles', mat: M({ rough: 0.4 }), tag: 'bath', solid: true }),
      O('bathBack', 'Bathroom back wall', 'box', { pos: [3.275, 1.4, -14.65], size: [3.6, 2.8, 0.1], ...pl, tag: 'bath', solid: true }),
      O('bathCeil', 'Bathroom ceiling', 'box', { pos: [3.275, 2.85, -12.65], size: [3.6, 0.1, 4.0], ...pl, color: '#eeeeeb', tag: 'bath', solid: true }),
      O('sink', 'Sink', 'sink', { pos: [4.78, 0.43, -12.2], size: [0.5, 0.86, 0.65], ...china, tag: 'bath', solid: true, inter: 'sink' }),
      O('tap', 'Tap', 'tap', { pos: [4.95, 0.95, -12.2], size: [0.04, 0.2, 0.04], ...st, tag: 'bath', inter: 'sink' }),
      O('mirror', 'Full-length mirror (opposite the sink)', 'plane', { pos: [1.56, 1.15, -12.2], rot: [0, 90, 0], size: [0.85, 1.9, 1], color: '#ffffff', mat: M({ rough: 0.02, metal: 1 }), params: { mirror: 1 }, tag: 'bath', inter: 'mirror' }),
      O('mirrorFrame', 'Mirror frame', 'mirrorframe', { pos: [1.552, 1.15, -12.2], size: [0.01, 2.0, 0.95], ...st, tag: 'bath' }),
      O('showerTray', 'Shower tray', 'showertray', { pos: [4.45, 0.03, -14.0], size: [1.1, 0.06, 1.1], ...china, tag: 'bath', inter: 'shower' }),
      O('showerGlass', 'Shower glass', 'showerglass', { pos: [4.45, 1.1, -14.0], size: [1.1, 2.2, 1.1], color: '#d9ebe9', tex: 'glass', mat: M({ rough: 0.04, opacity: 0.16 }), tag: 'bath', inter: 'shower' }),
      O('showerHead', 'Shower head', 'showerhead', { pos: [4.45, 2.2, -14.5], size: [0.18, 0.04, 0.18], ...st, tag: 'bath', inter: 'shower' }),
      O('toilet', 'Toilet', 'toilet', { pos: [2.05, 0.22, -14.25], size: [0.42, 0.44, 0.6], ...china, tag: 'bath', solid: true, inter: 'toilet' }),
      O('toiletTank', 'Toilet tank', 'cistern', { pos: [2.05, 0.68, -14.5], size: [0.46, 0.5, 0.18], ...china, tag: 'bath', inter: 'toilet' }),
      O('bathSwitch', 'Bathroom light switch', 'lightswitch', { pos: [3.0, 1.25, -10.72], size: [0.08, 0.12, 0.03], ...st, inter: 'light', params: { group: 2, back: 1 } }),
      O('bathLamp', 'Bathroom lamp', 'globe', { pos: [3.275, 2.55, -12.6], size: [0.2, 0.2, 0.2], ...opal, light: { kind: 'point', color: '#fff1da', intensity: 1.2, range: 7, shadow: false }, tag: 'bath', params: { group: 2, rod: 0.25 } }),

      // ---------- trims and finishes: never solid, the walls and floors above carry the collision ----------
      // the two round-headed doorways in the marble wall (each half is its own piece, so the openings stay open for the far view)
      ...[['A', 'Stair doorway', 0.8], ['B', 'Bedroom doorway', 2.3]].flatMap(([k, name, x]) => [
        O('arch' + k + 'L', name + ', arch left', 'archhalf', { pos: [r2(x - 0.275), 1.925, -0.1], size: [0.5498, 0.55, 0.2], ...mb, params: { side: -1 } }),
        O('arch' + k + 'R', name + ', arch right', 'archhalf', { pos: [r2(x + 0.275), 1.925, -0.1], size: [0.5498, 0.55, 0.2], ...mb, params: { side: 1 } }),
        O('arch' + k + 'Lb', name + ', arch inside right', 'archhalf', { pos: [r2(x + 0.275), 1.925, -0.198], rot: [0, 180, 0], size: [0.5498, 0.55, 0.004], ...mb, params: { side: -1, trim: 1 } }),
        O('arch' + k + 'Rb', name + ', arch inside left', 'archhalf', { pos: [r2(x - 0.275), 1.925, -0.198], rot: [0, 180, 0], size: [0.5498, 0.55, 0.004], ...mb, params: { side: 1, trim: 1 } }),
        O('key' + k, name + ', keystone', 'keystone', { pos: [x, 2.29, 0.032], size: [0.14, 0.18, 0.066], ...mb })]),
      O('sillB', 'Bedroom door sill', 'sill', { pos: [2.3, 0.003, -0.105], size: [1.1, 0.006, 0.23], ...mb }),
      O('pierMid', 'Pier between the doorways', 'pier', { pos: [1.55, 0.825, -0.1], size: [0.4, 1.65, 0.2], ...mb, params: { panel: 1 } }),
      O('pierL', 'Jamb of the stair doorway', 'pier', { pos: [0.2, 0.825, -0.1], size: [0.1, 1.65, 0.2], ...mb }),
      O('pierR', 'Jamb of the bedroom doorway', 'pier', { pos: [2.9, 0.825, -0.1], size: [0.1, 1.65, 0.2], ...mb }),
      // stairwell: plaster over a dado that climbs with the stairs, painted pipe handrails on both side walls
      O('swLinL', 'Stairwell left wall finish', 'stairlining', { pos: [-0.996, H / 2, -2.9], rot: [0, 90, 0], size: [5.4, H, 0.008], ...pl, tag: 'stairs', params: { a0: 0.83, run: 3.24, y0: 0, y1: HALF } }),
      O('swLinR', 'Stairwell right wall finish', 'stairlining', { pos: [1.446, H / 2, -3.585], rot: [0, -90, 0], size: [4.03, H, 0.008], ...pl, tag: 'stairs', params: { a0: 0.79, run: 3.24, y0: HALF, y1: H } }),
      O('swLinB', 'Stairwell back wall finish', 'stairlining', { pos: [0.225, H / 2, -5.596], size: [2.45, H, 0.008], ...pl, tag: 'stairs', params: { y0: HALF } }),
      lin('swLinR2', 'Stairwell front landing, right', 1.446, H / 2, -0.885, -90, 1.37, H, { crown: 0, ftop: 3.4 }, 'stairs'),
      lin('swLinF1', 'Stairwell front wall, left', -0.425, 2.05, -0.204, 180, 1.15, 4.1, { crown: 0, ftop: 3.4 }, 'stairs'),
      lin('swLinF2', 'Stairwell over the doorway', 0.8, 3.15, -0.204, 180, 1.3, 1.9, { crown: 0, y0: 2.2 }, 'stairs'),
      O('swHandL', 'Handrail, first flight', 'handrail', { pos: [-0.922, 1.965, -2.65], size: [0.07, HALF, 3.24], ...rp, tag: 'stairs', params: { side: -1 } }),
      O('swHandR', 'Handrail, second flight', 'handrail', { pos: [1.372, 4.115, -3.19], rot: [0, 180, 0], size: [0.07, HALF, 3.24], ...rp, tag: 'stairs', params: { side: -1 } }),
      // bedroom: plaster over a marble dado, carpet wall to wall, hooks for the smocks
      lin('bedLinL', 'Bedroom left wall finish', 1.554, 1.4, -5.4, 90, 10.4, BH, { hx: -4.7, hw: 0.44, hy0: 0.995, hy1: 1.545 }, 'door'),   // one piece with a hole for the dispenser (in several, the baked light shows their edges)
      lin('bedLinR', 'Bedroom right wall finish', 4.996, 1.4, -5.4, -90, 10.4, BH, {}, 'door'),
      lin('bedLinF', 'Bedroom front wall finish', 3.975, 1.4, -0.204, 180, 2.05, BH, {}, 'door'),
      lin('bedLinF2', 'Bedroom front wall, over the doorway', 2.25, 2.5, -0.204, 180, 1.4, 0.6, { y0: 2.2 }, 'door'),
      lin('bedLinB1', 'Bedroom back wall finish, left', 1.675, 1.4, -10.596, 0, 0.25, BH, {}, 'door'),
      lin('bedLinB2', 'Bedroom back wall finish, right', 3.9, 1.4, -10.596, 0, 2.2, BH, {}, 'door'),
      lin('bedLinB3', 'Bedroom back wall, over the door', 2.3, 2.45, -10.596, 0, 1.0, 0.7, { y0: 2.1 }, 'door'),
      O('bathCase', 'Casing of the bathroom door', 'doorcase', { pos: [2.3, 1.05, -10.65], size: [1.0, 2.1, 0.116], ...mb, tag: 'bath' }),
      O('bathSill', 'Bathroom door sill', 'sill', { pos: [2.3, 0.003, -10.65], size: [0.99, 0.006, 0.15], ...mb, tag: 'bath' }),
      O('bedHooks', 'Coat hooks', 'hooks', { pos: [1.588, 1.66, -6.9], rot: [0, 90, 0], size: [0.88, 0.09, 0.06], ...dp, tag: 'door', params: { n: 6 } }),
      // bathroom: white tiles to 2.1 m with a dark line, plaster above
      lin('bathLinL', 'Bathroom left wall tiles', 1.552, 1.4, -12.65, 90, 3.9, BH, { tile: 1 }, 'bath', { size: [3.9, BH, T4], tex: 'tiles', color: '#ffffff' }),
      lin('bathLinR', 'Bathroom right wall tiles', 4.998, 1.4, -12.65, -90, 3.9, BH, { tile: 1 }, 'bath', { size: [3.9, BH, T4], tex: 'tiles', color: '#ffffff' }),
      lin('bathLinB', 'Bathroom back wall tiles', 3.275, 1.4, -14.598, 0, 3.45, BH, { tile: 1 }, 'bath', { size: [3.45, BH, T4], tex: 'tiles', color: '#ffffff' }),
      lin('bathLinF1', 'Bathroom front wall tiles, right', 1.675, 1.4, -10.702, 180, 0.25, BH, { tile: 1 }, 'bath', { size: [0.25, BH, T4], tex: 'tiles', color: '#ffffff' }),
      lin('bathLinF2', 'Bathroom front wall tiles, left', 3.9, 1.4, -10.702, 180, 2.2, BH, { tile: 1 }, 'bath', { size: [2.2, BH, T4], tex: 'tiles', color: '#ffffff' }),
      lin('bathLinF3', 'Bathroom wall over the door', 2.3, 2.45, -10.702, 180, 1.0, 0.7, { tile: 1, y0: 2.1 }, 'bath', { size: [1.0, 0.7, T4] }),
      O('towelRail', 'Towel on its rail', 'towelrail', { pos: [4.951, 1.0, -12.98], rot: [0, -90, 0], size: [0.56, 0.6, 0.09], ...st, tag: 'bath' }),
      O('bathShelf', 'Glass shelf over the sink', 'shelfglass', { pos: [4.931, 1.34, -12.2], rot: [0, -90, 0], size: [0.52, 0.03, 0.13], color: '#d9ebe9', tex: 'glass', mat: M({ rough: 0.04 }), tag: 'bath' }),
      O('paperRoll', 'Paper roll', 'paperroll', { pos: [1.612, 0.74, -13.86], rot: [0, 90, 0], size: [0.1, 0.11, 0.116], ...st, tag: 'bath' }),
      O('bathMat', 'Bath mat', 'mat', { pos: [4.05, 0.01, -13.08], size: [0.62, 0.016, 0.44], color: '#e6e6e2', tex: 'linen', mat: M({ rough: 1 }), tag: 'bath' })
  ];
};
