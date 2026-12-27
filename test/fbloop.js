// A picture must never be drawn while a shader may read it (GL_INVALID_OPERATION "Feedback loop"). The driver says so only now and then and names nothing,
// so this looks at every draw into a texture: is that texture bound to a unit one of the program's samplers points at? p.addInitScript(fbloop), then window.__loops.
module.exports = function () {
  const C = window.WebGL2RenderingContext; if (!C) return; const P = C.prototype, S = new WeakMap(), loops = window.__loops = [];
  const of = gl => { let s = S.get(gl); if (!s) S.set(gl, s = { fb: null, unit: 0, bound: [], prog: null }); return s; }, wrap = (name, before) => { const f = P[name]; P[name] = function (...a) { before(this, of(this), a); return f.apply(this, a); }; };
  const SAMPLERS = { 0x8B5E: 0x0DE1, 0x8B62: 0x0DE1, 0x8B60: 0x8513, 0x8DC1: 0x8C1A, 0x8B5F: 0x806F, 0x8DCA: 0x0DE1, 0x8DD2: 0x0DE1 };   // sampler type -> what must be bound
  wrap('bindFramebuffer', (gl, s, [t, f]) => { if (t !== 0x8CA8) s.fb = f; });
  wrap('framebufferTexture2D', (gl, s, [t, at, tt, tex]) => { const f = t === 0x8CA8 ? null : s.fb; if (f) (f.__tex || (f.__tex = new Map())).set(at + ':' + tt, tex); });
  wrap('activeTexture', (gl, s, [u]) => { s.unit = u - 0x84C0; });
  wrap('bindTexture', (gl, s, [t, x]) => { (s.bound[s.unit] || (s.bound[s.unit] = {}))[t] = x; });
  wrap('useProgram', (gl, s, [p]) => { s.prog = p; });
  const draw = (gl, s) => {
    const f = s.fb, p = s.prog; if (!f || !f.__tex || !p || loops.length > 5) return;
    if (!p.__s) { p.__s = []; for (let i = 0, n = gl.getProgramParameter(p, 0x8B86); i < n; i++) { const u = gl.getActiveUniform(p, i), kind = SAMPLERS[u.type]; if (kind) for (let k = 0; k < u.size; k++) { const name = u.name.replace('[0]', '[' + k + ']'); p.__s.push([name, gl.getUniformLocation(p, name), kind]); } } }
    for (const [name, loc, kind] of p.__s) { const unit = gl.getUniform(p, loc), tex = s.bound[unit] && s.bound[unit][kind]; if (tex) for (const [k, t] of f.__tex) if (t === tex) loops.push('sampler ' + name + ' (unit ' + unit + ') reads attachment ' + k + ' of the picture being drawn\n' + String(new Error().stack).split('\n').slice(2, 14).join('\n')); }
  };
  for (const n of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) wrap(n, draw);
};
