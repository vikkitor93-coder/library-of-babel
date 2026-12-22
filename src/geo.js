/* Geometry for every template object, in the object's own frame. No DOM, no renderer: the page and the light baker
   (bake/export.js, node) both use it. GEO.types[type](o, s, t) returns parts: [{ geo, finish?, color?, rough?, metal?, emissive?, emi?, opacity?, books? }].
   Anything a part leaves out comes from the template object. o = template object, s = its effective size, t = the template. */
var GEO = (function () {
  'use strict';
  const types = {};
  // ---------- helpers ----------
  function boxG(w, h, d, x, y, z, ws, hs, ds) { const g = new THREE.BoxGeometry(w, h, d, ws || 1, hs || 1, ds || 1); g.translate(x || 0, y || 0, z || 0); return g; }
  // merge geometries (non-indexed). Attributes: position, normal, uv; optional ao (1 = open, 0 = fully shaded), occ (= 1 - ao),
  // gi (baked light per vertex, 4 bytes). Missing optional ones are filled with "nothing".
  const OPT = { ao: [1, Float32Array, 1, false], occ: [1, Float32Array, 0, false], gi: [4, Uint8Array, 0, true] };
  function merge(list) {
    const geos = list.map(g => g.index ? g.toNonIndexed() : g); let n = 0; const has = {};
    geos.forEach(g => { n += g.attributes.position.count; for (const k in OPT) if (g.attributes[k]) has[k] = 1; });
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), ex = {}; let o = 0;
    for (const k in has) { ex[k] = new OPT[k][1](n * OPT[k][0]); if (OPT[k][2]) ex[k].fill(OPT[k][2]); }
    geos.forEach(g => { const a = g.attributes, c = a.position.count; pos.set(a.position.array.subarray(0, c * 3), o * 3); nor.set(a.normal.array.subarray(0, c * 3), o * 3); if (a.uv) uv.set(a.uv.array.subarray(0, c * 2), o * 2); for (const k in has) if (a[k]) ex[k].set(a[k].array.subarray(0, c * OPT[k][0]), o * OPT[k][0]); o += c; });
    const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); m.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    for (const k in has) m.setAttribute(k, new THREE.BufferAttribute(ex[k], OPT[k][0], OPT[k][3]));
    return m;
  }
  function uvScale(geo, rx, ry) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * rx, uv.getY(i) * ry); return geo; }
  // a 2D outline (points [z, y], counter-clockwise seen from +x) swept straight along x: mouldings, handrails, skirtings
  function extrudeX(pts, L, opt) {
    opt = opt || {}; const n = pts.length, closed = opt.closed !== false, P = [], N = [], U = [], m = closed ? n : n - 1; let acc = 0;
    for (let i = 0; i < m; i++) {
      const a = pts[i], b = pts[(i + 1) % n], dz = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dz, dy) || 1e-9, nz = dy / l, ny = -dz / l;
      const q = [[-L / 2, a], [L / 2, a], [L / 2, b], [-L / 2, a], [L / 2, b], [-L / 2, b]];
      q.forEach(([x, p]) => { P.push(x, p[1], p[0]); N.push(0, ny, nz); U.push(x / L + 0.5, (p === a ? acc : acc + l)); }); acc += l;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return g;
  }
  // a turned shape: profile [[radius, y], ...] from bottom to top
  function lathe(profile, seg) { const g = new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(Math.max(1e-4, p[0]), p[1])), seg || 12); g.computeVertexNormals(); return g; }
  function stepCount(s) { return Math.max(3, Math.round(s[1] / 0.18)); }
  // ---------- the basic types ----------
  types.box = (o, s) => [{ geo: new THREE.BoxGeometry(s[0], s[1], s[2]) }];
  types.cylinder = (o, s) => [{ geo: new THREE.CylinderGeometry(s[0] / 2, s[2] / 2, s[1], 24) }];
  types.sphere = types.light = types.spot = (o, s) => { const g = new THREE.SphereGeometry(s[0] / 2, 10, 6); g.scale(1, s[1] / s[0], s[2] / s[0]); return [{ geo: g }]; };
  types.plane = types.text = (o, s) => [{ geo: new THREE.PlaneGeometry(s[0], s[1]), flat: true }];
  types.stairs = (o, s) => { const n = stepCount(s), h = s[1] / n, d = s[2] / n, parts = []; for (let i = 0; i < n; i++) parts.push(boxG(s[0], (i + 1) * h, d, 0, -s[1] / 2 + (i + 1) * h / 2, s[2] / 2 - (i + 0.5) * d)); return [{ geo: merge(parts) }]; };
  types.rail = (o, s) => { const sp = Math.max(0.3, o.params.spacing || 3), parts = [boxG(s[0], 0.08, s[2], 0, s[1] / 2 - 0.04, 0), boxG(s[0], 0.06, s[2] * 0.8, 0, -s[1] / 2 + 0.03, 0)]; for (let x = -s[0] / 2 + 0.12; x <= s[0] / 2; x += sp) parts.push(boxG(s[2], s[1], s[2], x, 0, 0)); return [{ geo: merge(parts) }]; };
  types.shelves = (o, s, t) => {
    const L = s[0], D = s[2], n = t.g.layout.shelves, per = t.g.layout.perShelf, pitch = o.params.pitch || 0.457, H = n * pitch;
    const books = uvScale(new THREE.PlaneGeometry(L, H), per / 80, n); books.translate(0, 0, D / 2 - 0.07);
    const parts = []; for (let k = 0; k <= n; k++) parts.push(boxG(L, 0.035, D, 0, -H / 2 + k * pitch, 0));
    parts.push(boxG(0.05, H + 0.04, D, -L / 2, 0, 0), boxG(0.05, H + 0.04, D, L / 2, 0, 0));
    return [{ geo: books, finish: 'books', books: true }, { geo: merge(parts), finish: 'none' }];
  };
  types.bedframe = (o, s) => {
    const [w, h, l] = s, t = 0.035, sup = 0.36, y0 = -h / 2, P = [];
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => P.push(boxG(t, b < 0 ? h : 0.62, t, a * (w / 2 - t / 2), y0 + (b < 0 ? h : 0.62) / 2, b * (l / 2 - t / 2))));
    P.push(boxG(t, t, l, -w / 2 + t / 2, y0 + sup, 0), boxG(t, t, l, w / 2 - t / 2, y0 + sup, 0), boxG(w, t, t, 0, y0 + sup, -l / 2 + t / 2), boxG(w, t, t, 0, y0 + sup, l / 2 - t / 2));
    for (let k = 0; k < 4; k++) P.push(boxG(w, t * 0.8, t * 0.8, 0, y0 + 0.5 + k * (h - 0.52) / 3, -l / 2 + t / 2));
    P.push(boxG(w, t * 0.8, t * 0.8, 0, y0 + 0.6, l / 2 - t / 2), boxG(w, t * 0.8, t * 0.8, 0, y0 + 0.48, l / 2 - t / 2));
    for (let k = 1; k < 6; k++) P.push(boxG(w - 0.05, 0.02, 0.05, 0, y0 + sup, -l / 2 + k * l / 6));
    return [{ geo: merge(P) }];
  };
  function build(o, s, t) { return (types[o.type] || types.box)(o, s, t); }
  return { types, build, boxG, merge, uvScale, extrudeX, lathe, stepCount };
})();
// identity of a template object for the baked light: if anything that shapes it changed, its bake no longer applies
var BAKE = {
  hash(o, src) {
    src = src || o; const s = JSON.stringify([o.type, o.pos, o.rot, o.size, o.scale, o.anchor, o.fit, o.params, src.tex, src.color]);
    let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return (h >>> 0).toString(36);
  },
  // Cuts big flat faces into a regular grid of about `max` metres so they can carry per-vertex light. Same result in the page
  // and in the baker (ART_GI.V[id].r = the `max` that was used). No cracks: neighbours are cut by the same planes.
  // `max` may also be [metres, mask]: only faces whose main direction is in the mask are cut (bits 1 2 4 8 16 32 = +x -x +y -y +z -z).
  faceBit(x, y, z) { const a = Math.abs(x) * 1.001, b = Math.abs(y), c = Math.abs(z) * 0.999; return a >= b && a >= c ? (x > 0 ? 1 : 2) : b >= c ? (y > 0 ? 4 : 8) : (z > 0 ? 16 : 32); },
  refine(geo, max) {
    let mask = 63; if (Array.isArray(max)) { mask = max[1]; max = max[0]; }
    const g = geo.index ? geo.toNonIndexed() : geo, names = Object.keys(g.attributes), off = {}; let W = 0;
    names.forEach(k => { off[k] = W; W += g.attributes[k].itemSize; });
    const P = off.position, N = off.normal, cnt = g.attributes.position.count, pa = g.attributes.position.array, out = [], planes = [[], [], []], E = 2e-5;
    for (let c = 0; c < 3; c++) { let a = Infinity, b = -Infinity; for (let i = c; i < pa.length; i += 3) { if (pa[i] < a) a = pa[i]; if (pa[i] > b) b = pa[i]; } const n = Math.ceil((b - a) / max - 0.01); for (let k = 1; k < n; k++) planes[c].push(a + (b - a) * k / n); }
    const vert = i => { const v = new Array(W); names.forEach(k => { const a = g.attributes[k], n = a.itemSize; for (let c = 0; c < n; c++) v[off[k] + c] = a.array[i * n + c]; }); return v; };
    const cut = (a, b, c, h) => { const t = (h - a[P + c]) / (b[P + c] - a[P + c]), v = new Array(W); for (let i = 0; i < W; i++) v[i] = a[i] + (b[i] - a[i]) * t; v[P + c] = h; if (N != null) { const l = Math.sqrt(v[N] * v[N] + v[N + 1] * v[N + 1] + v[N + 2] * v[N + 2]) || 1; v[N] /= l; v[N + 1] /= l; v[N + 2] /= l; } return v; };
    for (let i = 0; i < cnt; i += 3) {
      const A = vert(i), B = vert(i + 1), C = vert(i + 2), e = c => B[P + c] - A[P + c], f = c => C[P + c] - A[P + c];
      if (mask !== 63 && !(mask & BAKE.faceBit(e(1) * f(2) - e(2) * f(1), e(2) * f(0) - e(0) * f(2), e(0) * f(1) - e(1) * f(0)))) { out.push(A, B, C); continue; }
      const cx = e(1) * f(2) - e(2) * f(1), cy = e(2) * f(0) - e(0) * f(2), cz = e(0) * f(1) - e(1) * f(0), g0 = [e(0) - f(0), e(1) - f(1), e(2) - f(2)], l2 = Math.max(e(0) * e(0) + e(1) * e(1) + e(2) * e(2), f(0) * f(0) + f(1) * f(1) + f(2) * f(2), g0[0] * g0[0] + g0[1] * g0[1] + g0[2] * g0[2]);
      const step = cx * cx + cy * cy + cz * cz < 0.0025 * l2 ? 4 : 1;      // narrower than 5 cm (mouldings): every fourth cut is enough
      let polys = [[A, B, C]];
      for (let c = 0; c < 3; c++) for (let pk = step - 1; pk < planes[c].length; pk += step) {
        const h = planes[c][pk];
        const next = [];
        for (const q of polys) {
          let lo = 0, hi = 0; for (const v of q) { const d = v[P + c] - h; if (d < -E) lo++; else if (d > E) hi++; }
          if (!lo || !hi) { next.push(q); continue; }
          const L = [], R = [];
          for (let k = 0; k < q.length; k++) {
            const a = q[k], b = q[(k + 1) % q.length], da = a[P + c] - h, db = b[P + c] - h;
            if (da <= E) L.push(a); if (da >= -E) R.push(a);
            if ((da < -E && db > E) || (da > E && db < -E)) { const m = da < 0 ? cut(a, b, c, h) : cut(b, a, c, h); L.push(m); R.push(m); }
          }
          if (L.length > 2) next.push(L); if (R.length > 2) next.push(R);
        }
        polys = next;
      }
      for (const q of polys) for (let k = 1; k + 1 < q.length; k++) out.push(q[0], q[k], q[k + 1]);
    }
    const r = new THREE.BufferGeometry();
    names.forEach(k => { const n = g.attributes[k].itemSize, d = new Float32Array(out.length * n), o = off[k]; for (let i = 0; i < out.length; i++) for (let c = 0; c < n; c++) d[i * n + c] = out[i][o + c]; r.setAttribute(k, new THREE.BufferAttribute(d, n)); });
    return r;
  }
};
