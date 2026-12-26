/* The light of the lobby, worked out once: rays from every point to the lamps, then from surface to surface. Plain numbers in, plain numbers out,
   nothing from outside this function: node runs it when the page is made (tools/lobby-bake.js), and the dev page runs its source in a worker after something was moved.
   Two lights, kept apart: A the long ceiling lights (day), B the lamps (always). Stored as 255 * sqrt(E / S); E = 1 makes a white wall look white. */
function lobbyBake(In, say) {
  // In: { P, N: numbers of every corner (three a triangle), alb: a value a triangle (-1: letters, they stop no ray; -2: gives light), vis: 0 = drawn but not in the way, surfs: [{ O, U, V, x, y, w, h, mw, mh }], lm: [first corner, corners, surface], LM: { W, H, k }, lamps, rays, passes, S, seed }
  const { P, N, alb, surfs, LM, lamps } = In, nT = P.length / 9, S = In.S || 4, RAYS = In.rays || 64, PASSES = In.passes || 2; let sd = (In.seed || 7) >>> 0;
  const rnd = () => { sd = (sd + 0x6d2b79f5) | 0; let t = Math.imul(sd ^ sd >>> 15, 1 | sd); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  // ---------- a tree of boxes over the triangles ----------
  const ids = []; for (let i = 0; i < nT; i++) if (alb[i] >= 0) ids.push(i); const I = Int32Array.from(ids), C = new Float32Array(nT * 3); for (let i = 0; i < nT; i++) for (let k = 0; k < 3; k++) C[i * 3 + k] = (P[i * 9 + k] + P[i * 9 + 3 + k] + P[i * 9 + 6 + k]) / 3;
  const B = [], K = []; // box of a node (6 numbers); first child or -first triangle - 1, count
  (function node(a, b) {
    const me = K.length / 2; K.push(0, 0); const q = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], c = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = a; i < b; i++) { const t = I[i]; for (let k = 0; k < 3; k++) { for (let j = 0; j < 9; j += 3) { const v = P[t * 9 + j + k]; if (v < q[k]) q[k] = v; if (v > q[k + 3]) q[k + 3] = v; } const v = C[t * 3 + k]; if (v < c[k]) c[k] = v; if (v > c[k + 3]) c[k + 3] = v; } } B.push(...q);
    if (b - a <= 4) { K[me * 2] = -a - 1; K[me * 2 + 1] = b - a; return me; } let ax = 0; for (let k = 1; k < 3; k++) if (c[k + 3] - c[k] > c[ax + 3] - c[ax]) ax = k; const part = I.subarray(a, b); part.sort((x, y) => C[x * 3 + ax] - C[y * 3 + ax]); const m = (a + b) >> 1; node(a, m); K[me * 2 + 1] = 0; K[me * 2] = node(m, b); return me;
  })(0, I.length);
  const BX = Float64Array.from(B), KD = Int32Array.from(K), stack = new Int32Array(64), hit = { t: 0, i: -1, u: 0, v: 0, back: false }; let count = 0;
  // the nearest triangle on a ray (any: the first one found is enough). true: something is there before `far`
  function trace(ox, oy, oz, dx, dy, dz, far, any) {
    count++; const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz; let sp = 0, n = 0, best = far, got = -1;
    for (;;) {
      const b = n * 6; let t0 = (BX[b] - ox) * ix, t1 = (BX[b + 3] - ox) * ix; if (t0 > t1) { const q = t0; t0 = t1; t1 = q; } let y0 = (BX[b + 1] - oy) * iy, y1 = (BX[b + 4] - oy) * iy; if (y0 > y1) { const q = y0; y0 = y1; y1 = q; } if (y0 > t0) t0 = y0; if (y1 < t1) t1 = y1; let z0 = (BX[b + 2] - oz) * iz, z1 = (BX[b + 5] - oz) * iz; if (z0 > z1) { const q = z0; z0 = z1; z1 = q; } if (z0 > t0) t0 = z0; if (z1 < t1) t1 = z1;
      if (t1 >= t0 && t1 > 0 && t0 < best) {
        const f = KD[n * 2]; if (f >= 0) { stack[sp++] = f; n = n + 1; continue; }
        for (let i = -f - 1, e = i + KD[n * 2 + 1]; i < e; i++) {
          const t = I[i] * 9, ax = P[t], ay = P[t + 1], az = P[t + 2], e1x = P[t + 3] - ax, e1y = P[t + 4] - ay, e1z = P[t + 5] - az, e2x = P[t + 6] - ax, e2y = P[t + 7] - ay, e2z = P[t + 8] - az, px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (det > -1e-12 && det < 1e-12) continue;
          const inv = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue; const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue; const d = (e2x * qx + e2y * qy + e2z * qz) * inv;
          if (d > 1e-4 && d < best) { best = d; got = I[i]; if (any) return true; hit.u = u; hit.v = v; hit.back = det < 0; }
        }
      }
      if (!sp) break; n = stack[--sp];
    }
    hit.t = best; hit.i = got; return got >= 0;
  }
  // ---------- the points: corners of the shapes (those at the same place and facing the same way are one), and the dots of the light picture ----------
  const nV = P.length / 3, lmOf = new Int16Array(nT).fill(-1); for (const [a, n, s] of In.lm) for (let i = a / 3; i < (a + n) / 3; i++) lmOf[i] = s;
  const X = [], own = new Int32Array(nV).fill(-1), seen = new Map(), sum = [];
  for (let i = 0; i < nV; i++) { const t = (i / 3) | 0; if (lmOf[t] >= 0 || alb[t] < -1) continue; const k = i * 3, key = Math.round(P[k] * 2000) + '|' + Math.round(P[k + 1] * 2000) + '|' + Math.round(P[k + 2] * 2000) + '|' + Math.round(N[k] * 12) + '|' + Math.round(N[k + 1] * 12) + '|' + Math.round(N[k + 2] * 12); let j = seen.get(key); if (j == null) { j = X.length / 6; seen.set(key, j); X.push(P[k], P[k + 1], P[k + 2], N[k], N[k + 1], N[k + 2]); sum.push(0, 0, 0, 0); } own[i] = j; for (let c = 0; c < 3; c++) sum[j * 4 + c] += C[t * 3 + c] - P[k + c]; sum[j * 4 + 3]++; }
  for (let j = 0; j < sum.length / 4; j++) { const n = sum[j * 4 + 3], d = [sum[j * 4] / n, sum[j * 4 + 1] / n, sum[j * 4 + 2] / n], l = Math.hypot(...d) || 1, m = Math.min(0.012, l * 0.12) / l; for (let c = 0; c < 3; c++) X[j * 6 + c] += d[c] * m + X[j * 6 + 3 + c] * 0.004; }
  // a corner that sticks in something else (a shelf in its upright, a wall behind a pilaster) would be black and pull a shadow across the whole face: such a corner is looked at further in
  const frame = (n0, n1, n2) => { const s = n2 >= 0 ? 1 : -1, a = -1 / (s + n2), b = n0 * n1 * a; return [1 + s * n0 * n0 * a, s * b, -s * n0, b, s + n1 * n1 * a, -n1]; };
  function buried(x, y, z, n0, n1, n2) { const F = frame(n0, n1, n2); let back = 0; for (let k = 0; k < 24; k++) { const u = (k + 0.5) / 24, f = k * 2.39996, r = Math.sqrt(u), cx = r * Math.cos(f), cy = r * Math.sin(f), cz = Math.sqrt(1 - u); if (trace(x, y, z, cx * F[0] + cy * F[3] + cz * n0, cx * F[1] + cy * F[4] + cz * n1, cx * F[2] + cy * F[5] + cz * n2, 60, false) && hit.back) back++; } return back > 2; }
  { const sunk = new Uint8Array(X.length / 6); for (let j = 0; j < sunk.length; j++) { const k = j * 6; if (buried(X[k], X[k + 1], X[k + 2], X[k + 3], X[k + 4], X[k + 5])) sunk[j] = 1; }
    for (let i = 0; i < nV; i++) { const j = own[i]; if (j < 0 || !sunk[j]) continue; const t = (i / 3) | 0, k = i * 3, n = [X[j * 6 + 3], X[j * 6 + 4], X[j * 6 + 5]]; for (const f of [0.15, 0.3, 0.45, 0.6, 0.8, 1]) { const q = [0, 1, 2].map(c => P[k + c] + (C[t * 3 + c] - P[k + c]) * f + n[c] * 0.004); if (buried(...q, ...n)) continue; own[i] = X.length / 6; X.push(...q, ...n); break; } } }
  const nC = X.length / 6, dot = []; surfs.forEach((s, si) => { const n = [s.U[1] * s.V[2] - s.U[2] * s.V[1], s.U[2] * s.V[0] - s.U[0] * s.V[2], s.U[0] * s.V[1] - s.U[1] * s.V[0]]; for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) { const u = Math.max(0.01, Math.min(s.mw - 0.01, (x - 1) / LM.k)), v = Math.max(0.01, Math.min(s.mh - 0.01, (y - 1) / LM.k)); dot.push([s.x + x, s.y + y, si]); X.push(...[0, 1, 2].map(k => s.O[k] + s.U[k] * u + s.V[k] * v + n[k] * 0.004), ...n); } });
  const XP = Float64Array.from(X), nX = XP.length / 6, dir = new Float32Array(nX * 2), all = new Float32Array(nX * 2), bad = new Uint8Array(nX), deep = new Float32Array(nX).fill(1), LMat = new Int32Array(LM.W * LM.H).fill(-1); dot.forEach((d, i) => { LMat[d[1] * LM.W + d[0]] = nC + i; });
  // ---------- straight from the lamps ----------
  function direct(i) {
    const x = XP[i * 6], y = XP[i * 6 + 1], z = XP[i * 6 + 2], nx = XP[i * 6 + 3], ny = XP[i * 6 + 4], nz = XP[i * 6 + 5]; let a = 0, b = 0;
    for (const l of lamps) {
      if (l.strip) { // a long light: places on it chosen by angle, so near and far parts count as they should
        if (y > l.y - 0.002) continue; const ddx = l.x - x, ddy = l.y - y, d = Math.max(0.02, Math.hypot(ddx, ddy)), a0 = Math.atan((l.z0 - z) / d), a1 = Math.atan((l.z1 - z) / d), n = In.fine ? 10 : 5; let e = 0;
        for (let k = 0; k < n; k++) { const th = a0 + (a1 - a0) * (k + rnd()) / n, lz = d * Math.tan(th), lx = ddx + (rnd() - 0.5) * l.w, r = Math.hypot(lx, ddy, lz), cr = (lx * nx + ddy * ny + lz * nz) / r; if (cr <= 0) continue; const cl = ddy / r; if (trace(x, y, z, lx / r, ddy / r, lz / r, r - 0.01, true)) continue; e += cr * cl / (r * r) * (d * d + lz * lz) / d; }
        a += e * (a1 - a0) / n * l.w * In.strip;
      } else {
        const dx = l.x - x, dy = l.y - y, dz = l.z - z, r2 = dx * dx + dy * dy + dz * dz, r = Math.sqrt(r2), pw = l.power * In.lamp; if (dx * nx + dy * ny + dz * nz < -0.3 * (l.r + 0.3) || pw / r2 < 0.0025) continue; const n = r < 3 ? (In.fine ? 6 : 3) : 2; let e = 0;
        for (let k = 0; k < n; k++) {
          let qx, qy, qz, cl = 1; if (l.spot) { const u = (k + rnd()) / n - 0.5; qx = dx + l.along[0] * u * l.w; qy = dy + l.along[1] * u * l.w; qz = dz + l.along[2] * u * l.w; } else { const c = rnd() * 2 - 1, f = rnd() * 6.2832, q = Math.sqrt(1 - c * c) * l.r; qx = dx + Math.cos(f) * q; qy = dy + c * l.r; qz = dz + Math.sin(f) * q; }
          const s2 = qx * qx + qy * qy + qz * qz, s = Math.sqrt(s2), cr = (qx * nx + qy * ny + qz * nz) / s; if (cr <= 0) continue; if (l.spot) { cl = -(qx * l.n[0] + qy * l.n[1] + qz * l.n[2]) / s; if (cl <= 0) continue; cl *= 2; } if (trace(x, y, z, qx / s, qy / s, qz / s, Math.max(0.01, s - (l.spot ? 0.03 : l.r * 0.6)), true)) continue; e += cr * cl / s2; }
        b += e / n * pw;
      }
    }
    dir[i * 2] = a; dir[i * 2 + 1] = b;
  }
  const step = Math.max(1, nX >> 6); for (let i = 0; i < nX; i++) { direct(i); if (say && i % step === 0) say(0.25 * i / nX); }
  // ---------- light that comes back from walls and floors ----------
  function smooth(A) { // the dots of a wall, a little softened, and those hidden behind things filled from their neighbours
    const o = new Float32Array(A); for (const s of surfs) for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) { const me = LMat[(s.y + y) * LM.W + s.x + x]; let a = 0, b = 0, w = 0; const R = bad[me] ? 3 : 1; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const X1 = x + i, Y1 = y + j; if (X1 < 0 || Y1 < 0 || X1 >= s.w || Y1 >= s.h) continue; const q = LMat[(s.y + Y1) * LM.W + s.x + X1]; if (bad[q]) continue; const k = 1 / (1 + 1.6 * (i * i + j * j)); a += o[q * 2] * k; b += o[q * 2 + 1] * k; w += k; } if (w) { A[me * 2] = a / w; A[me * 2 + 1] = b / w; } }
  }
  all.set(dir); let cur = new Float32Array(all);
  const at = (k) => { const t = hit.i, u = hit.u, v = hit.v, w = 1 - u - v, c = t * 3; if (lmOf[t] < 0) { const a = own[c], b = own[c + 1], d = own[c + 2]; return cur[a * 2 + k] * w + cur[b * 2 + k] * u + cur[d * 2 + k] * v; } const L = In.luv, x = (L[c * 2] * w + L[c * 2 + 2] * u + L[c * 2 + 4] * v) * LM.W | 0, y = (L[c * 2 + 1] * w + L[c * 2 + 3] * u + L[c * 2 + 5] * v) * LM.H | 0, q = LMat[y * LM.W + x]; return q < 0 ? 0 : cur[q * 2 + k]; };
  for (let pass = 0; pass < PASSES; pass++) {
    const nx = new Float32Array(nX * 2), G = Math.max(4, Math.round(Math.sqrt(pass ? RAYS : RAYS / 2)));
    for (let i = 0; i < nX; i++) {
      const x = XP[i * 6], y = XP[i * 6 + 1], z = XP[i * 6 + 2], n0 = XP[i * 6 + 3], n1 = XP[i * 6 + 4], n2 = XP[i * 6 + 5], s = n2 >= 0 ? 1 : -1, a = -1 / (s + n2), b = n0 * n1 * a, tx = 1 + s * n0 * n0 * a, ty = s * b, tz = -s * n0, bx = b, by = s + n1 * n1 * a, bz = -n1; let ea = 0, eb = 0, back = 0, near = 0; const j1 = rnd(), j2 = rnd();
      for (let p = 0; p < G; p++) for (let q = 0; q < G; q++) { const u = (p + (j1 + p * 0.618) % 1) / G, f = 6.2832 * (q + (j2 + q * 0.414 + p * 0.271) % 1) / G, r = Math.sqrt(u), cx = r * Math.cos(f), cy = r * Math.sin(f), cz = Math.sqrt(1 - u); if (!trace(x, y, z, cx * tx + cy * bx + cz * n0, cx * ty + cy * by + cz * n1, cx * tz + cy * bz + cz * n2, 60, false)) continue; if (hit.back) { back++; continue; } if (hit.t < 0.6) near += 1 - hit.t / 0.6; const k = alb[hit.i]; ea += at(0) * k; eb += at(1) * k; }
      // deep: what lies close to something is shaded a little more than the rays alone say, so that things stand on the floor
      const g = G * G; if (!pass && back > g * 0.35) bad[i] = 1; if (pass === PASSES - 1) deep[i] = Math.pow(Math.max(0.12, 1 - 2.1 * near / g), 1.2); nx[i * 2] = dir[i * 2] + ea / g; nx[i * 2 + 1] = dir[i * 2 + 1] + eb / g; if (say && i % step === 0) say(0.25 + 0.75 * (pass + i / nX) / PASSES);
    }
    if (pass === PASSES - 1) for (let i = 0; i < nX; i++) { nx[i * 2] *= deep[i]; nx[i * 2 + 1] *= deep[i]; }
    smooth(nx); cur = nx;
  }
  const code = e => Math.min(255, Math.round(255 * Math.sqrt(Math.max(0, e) / S))), V = new Uint8Array(nV * 2), L = new Uint8Array(LM.W * LM.H * 2);
  for (let i = 0; i < nV; i++) { const j = own[i]; if (j >= 0) { V[i * 2] = code(cur[j * 2]); V[i * 2 + 1] = code(cur[j * 2 + 1]); } else V[i * 2] = V[i * 2 + 1] = 255; }
  for (let q = 0; q < LMat.length; q++) if (LMat[q] >= 0) { L[q * 2] = code(cur[LMat[q] * 2]); L[q * 2 + 1] = code(cur[LMat[q] * 2 + 1]); }
  return { V, L, rays: count, points: nX, corners: nC };
}
if (typeof module !== 'undefined') module.exports = lobbyBake;
