// ---------- how fast is it? A small readout, and a test whose result can be photographed ----------
const SPEED = { on: LS.get('speedOn', false), run: false, js: 0, el: null };
function speedMenu() { $('fullBox').classList.toggle('hidden', !(window.innerWidth * window.innerHeight > LK.AREA)); $('sFull').checked = LK.full; $('sSpeed').checked = SPEED.on; const p = farPick(); $('farSel').innerHTML = [['auto', 'Auto'], ['full', 'Full'], ['simple', 'Simple']].map(([k, n]) => `<button type="button" data-far="${k}" class="${k === p ? 'on' : ''}" aria-pressed="${k === p}">${n}</button>`).join(''); $('farSel').querySelectorAll('button').forEach(b => b.onclick = () => { farChoose(b.dataset.far); speedMenu(); $('qualNow').textContent = LK.now(); }); }
$('sFull').onchange = () => LK.setFull($('sFull').checked);
$('sSpeed').onchange = () => { SPEED.on = $('sSpeed').checked; LS.set('speedOn', SPEED.on); speedShow(); };
const speedSize = () => { const e = renderer.domElement, w = POST.w || e.width, h = POST.h || e.height; return w + ' x ' + h + (e.width > w + 1 ? ', shown at ' + e.width + ' x ' + e.height : ''); };
const speedQ = () => LK.quality + (LK.quality === 'Auto' ? ' ' + (LK.auto.i + 1) + '/' + LKA.length : '') + (LK.full ? ', full sharpness' : '');
// one line for the settings: what is drawn now, of what the screen has. So one can see whether the setting is the reason for a soft picture
function qualityNow() { const v = LK.sizeOf(T.pr, new THREE.Vector2()), o = LK.sizeOf(LK.outFor(T.pr), new THREE.Vector2()), s = LK.devSize(), q = SAFE.on ? 'Safe' : LK.quality === 'held' ? 'Auto' : LK.quality; return q + ': ' + (q === 'Auto' ? 'step ' + (LK.auto.i + 1) + ' of ' + LKA.length + ', ' : '') + v.x + ' x ' + v.y + ' of ' + s.w + ' x ' + s.h + ' pixels' + (FAR.mesh ? ', far view: ' + (SAFE.on || !FAR.level ? 'simple' : FAR.level > 1 ? 'full' : 'without fine detail') : '') + (LK.q.lines && FAR.level && o.x > v.x + 1 ? ', far lines ' + o.x + ' x ' + o.y : ''); }
LK.now = () => scene3 && renderer ? qualityNow() : '';
function speedShow() {
  if (!SPEED.on) { if (SPEED.el) SPEED.el.style.display = 'none'; return; }
  if (!SPEED.el) { SPEED.el = document.createElement('div'); SPEED.el.id = 'speedBox'; SPEED.el.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:40;background:rgba(10,10,12,.72);color:#f4eedf;font:12px/1.35 Oswald,sans-serif;padding:3px 7px;border-radius:5px;pointer-events:none;white-space:pre'; document.body.appendChild(SPEED.el); }
  SPEED.el.style.display = ''; const S = LK.stats || {}; SPEED.el.textContent = Math.round(fps) + ' pictures a second, ' + (1000 / Math.max(fps, 0.1)).toFixed(1) + ' ms (own work ' + SPEED.js.toFixed(1) + ')\n' + speedQ() + ', ' + (POST.w ? speedSize() : '') + (S.kind === 'full' || !S.kind ? '' : ', still');
}
// Three things at every quality: standing, turning and walking, each for a moment, and how long the chip needs for one whole new picture
async function speedTest(say) {
  const gl = renderer.getContext(), px = new Uint8Array(4), next = () => new Promise(r => requestAnimationFrame(r)), keep = { q: LK.quality, x: st.x, y: st.y, z: st.z, yaw: st.yaw, pitch: st.pitch, p: st.paused, v: LK.view, w: LENS.k }, out = [];
  if (pose || pl.falling || SAFE.on || LOB.on) return null; SPEED.run = true; lensTo(1, true); LK.view = null; const end = () => { renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  try {
    const L = G.segLen, side = sideOf(st.z), z0 = (side ? 1 : -1) * (railZ() + 1.35);
    for (const q of ['Low', 'Medium', 'High', 'Ultra']) {
      if (say) say(q); LK.setQuality(q, true); Object.assign(st, { x: 9, z: z0, y: 0.03, yaw: side ? Math.PI / 2 - 0.3 : -Math.PI / 2 - 0.3, pitch: 0.05 }); for (let i = 0; i < 3; i++) { st.yaw += 1e-4; render(); } end(); await next();
      const r = { q, size: POST.w + ' x ' + POST.h }; let t = performance.now(), n = 0; while (n < 4 || (performance.now() - t < 500 && n < 40)) { st.yaw += 1e-3; render(); end(); n++; } r.ms = (performance.now() - t) / n;
      for (const [k, go] of [['stand', () => { }], ['turn', dt => { st.yaw += dt * 0.9; }], ['walk', dt => { st.x += (side ? -1 : 1) * dt * 1.5; if (st.x > L - 12 || st.x < 12) st.x = 14; }]]) { await next(); const t0 = await next(); let m = 0, last = t0, worst = 0, now = t0; while (now - t0 < 1300) { now = await next(); const d = now - last; last = now; worst = Math.max(worst, d); m++; go(d / 1000); render(); } r[k] = m / ((now - t0) / 1000); r[k + 'W'] = worst; }
      out.push(r);
    }
  } finally { Object.assign(st, { x: keep.x, y: keep.y, z: keep.z, yaw: keep.yaw, pitch: keep.pitch, paused: keep.p }); LK.view = keep.v; LK.setQuality(keep.q, true); SPEED.run = false; lastT = performance.now(); acc = 0; }
  return out;
}
$('bSpeed').onclick = async () => {
  closeAll(); let b = $('speedOut'); if (b) b.remove(); b = document.createElement('div'); b.id = 'speedOut'; b.style.cssText = 'position:fixed;left:8px;right:8px;top:50%;transform:translateY(-50%);max-width:560px;margin:auto;z-index:60;background:#15120e;color:#f4eedf;border:1px solid #c9a063;border-radius:10px;padding:14px;font:14px/1.45 Oswald,sans-serif'; b.textContent = 'Speed test, about 25 seconds. Please do not touch the screen.'; document.body.appendChild(b);
  let r = null, why = ''; try { r = await speedTest(q => { b.textContent = 'Speed test: ' + q + '. Please do not touch the screen.'; }); } catch (e) { why = e.message; }
  if (!r) { b.textContent = why ? 'The test stopped: ' + why : 'Stand on the walkway in the normal look, then try again.'; setTimeout(() => b.remove(), 4000); return; } SPEED.last = r;
  const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), chip = String(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).replace(/ANGLE \(|\)$/g, '').slice(0, 80), f = v => Math.round(v);
  b.innerHTML = '<b>Speed test</b><br>' + esc(chip) + '<br>Screen ' + innerWidth + ' x ' + innerHeight + ' at ' + (+devicePixelRatio.toFixed(2)) + (LK.full ? ', full sharpness' : '') + '<table style="width:100%;border-spacing:0 4px;text-align:right"><tr><th style="text-align:left">Quality<th>One picture<th>Standing<th>Turning<th>Walking</tr>' + r.map(q => '<tr><td style="text-align:left">' + q.q + '<br><small>' + q.size + '</small><td>' + q.ms.toFixed(1) + ' ms<td>' + f(q.stand) + '<td>' + f(q.turn) + '<td>' + f(q.walk) + '</tr>').join('') + '</table><small>Pictures a second. The screen itself is the upper limit (60 or 120).</small><div class="row"><button type="button" id="speedX" style="color:#1c1712">Close</button></div>'; $('speedX').onclick = () => b.remove();
};
window.BabelSpeed = { test: speedTest, SPEED };
