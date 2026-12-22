// close-up cameras for the rest area (added to tools/shoot.js)
const W = -18.3, at = (x, zw, y, tx, ty, tz, eye) => { const ey = y + (eye == null ? 1.62 : eye), dx = tx - x, dz = tz - zw, dy = ty - ey; return `s => Object.assign(s, { x: ${x}, z: ${W + zw}, y: ${y}, yaw: ${Math.atan2(-dx, -dz)}, pitch: ${Math.atan2(dy, Math.hypot(dx, dz))} })`; };
const v = (a, more) => Object.assign({ t: 600, fly: 1, f: { toString: () => at(...a) } }, more);   // [x, distance from the wall, feet y, look-at x, y, distance from the wall]
module.exports = {
  p_front: v([1.5, 3.9, 0.35, 1.5, 1.95, 0]), p_clock: v([2.0, 1.3, 1.0, 2.25, 2.95, 0]), p_rules: v([1.05, 1.25, 1.2, 0.8, 3.05, 0]), p_kiosk: v([2.75, 0.75, 0.03, 2.3, 0.7, 2.3]), p_kioskc: v([1.6, 4.9, -0.3, 2.3, 0.85, 2.5]), p_hall: v([2.35, 1.75, 0, 3.05, 0.8, 0.5]),
  p_beds: v([2.2, -0.75, 0.03, 3.3, 0.75, -5]), p_bed: v([2.35, -1.6, 0, 3.7, 0.55, -2.05]), p_head: v([3.55, -2.75, -0.3, 4.7, 0.62, -1.9]), p_smock: v([2.7, -1.95, -0.4, 3.35, 0.65, -1.9]), p_fount: v([2.55, -0.6, 0, 1.75, 0.9, -1.35]), p_hooks: v([2.6, -6.5, 0, 1.6, 1.5, -7.4]), p_ceil: v([2.4, -1.2, -0.3, 3.2, 2.75, -3.6]),
  p_bathdoor: v([2.35, -8.4, 0, 2.3, 1.1, -10.7]), p_bath: v([2.35, -11.05, 0, 3.9, 0.9, -14.2]), p_sink: v([3.9, -11.65, -0.1, 4.8, 0.85, -12.25]), p_toilet: v([2.75, -13.2, -0.2, 2.05, 0.5, -14.3]), p_shower: v([3.3, -12.7, 0, 4.4, 1.15, -14.1]), p_mirror: v([3.5, -12.75, 0, 1.56, 1.1, -12.2]), p_shelf: v([4.3, -12.6, 0, 4.95, 1.2, -12.2]),
  p_stairs: v([0.75, -0.25, 0.03, 0.45, 2.1, -4]), p_steps: v([0.95, -0.75, -0.4, -0.4, 0.9, -3]), p_landing: v([-0.5, -5.2, 2.15, 0.75, 3.4, -2.2]), p_down: v([0.85, -1.0, 0.03, 0.7, -1.6, -4]),
  p_bedsn: v([2.2, -0.75, 0.03, 3.3, 0.75, -5], { t: 1410 }), p_frontn: v([1.5, 3.9, 0.35, 1.5, 1.95, 0], { t: 1410 }), p_stairsn: v([0.75, -0.25, 0.03, 0.45, 2.1, -4], { t: 1410 }), p_kioskn: v([2.75, 0.75, 0.03, 2.3, 0.7, 2.3], { t: 1410 })
};
