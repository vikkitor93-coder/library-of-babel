// =====================================================================
// segment editor: edit one segment (the template) in its own view, then Apply to repeat it through the library
// =====================================================================
const ed = { on: false, draft: null, sel: null, undo: [], redo: [], scene: null, cam: null, orbit: null, gizmo: null, grp: null, rep: null, lights: [], repeat: false, panel: 'inspect', mode: 'translate', lastKey: '', lastT: 0, advanced: false };
const EDKEY = 'tpl.draft';
const edSig = t => { const s = JSON.stringify(t); let h = 0; for (let i = 0; i < s.length; i++) h = Math.imul(h, 31) + s.charCodeAt(i) | 0; return s.length + '.' + h; };
function edSaveDraft() { clearTimeout(ed.saveT); ed.saveT = setTimeout(() => LS.set(EDKEY, BabelStore.kind === 'app' ? ed.draft : { on: edSig(TPL), d: ed.draft }), 300); }
// the applied layout is kept: on this phone, or (in the hosted pages) as BabelStore's 'layout', which "Save to site" puts online
function edKeep() {
  if (BabelStore.kind === 'app') return LS.set('tpl', TPL);
  const p = BabelStore.layout.pack(TPL), standard = !Object.keys(p.g).length && !Object.keys(p.set).length && !p.add.length && !p.del.length && p.name === SEGT.DEFAULT.name;
  BabelStore.published('layout').then(pub => standard && pub == null ? BabelStore.discard('layout') : BabelStore.set('layout', p)).catch(e => logError('Layout not kept: ' + e.message));
  return true;
}
function edPush(key) { // undo point; edits of the same field within 0.8 s count as one
  const now = performance.now(); if (key && key === ed.lastKey && now - ed.lastT < 800) { ed.lastT = now; return; }
  ed.lastKey = key || ''; ed.lastT = now; ed.undo.push(JSON.stringify(ed.draft)); if (ed.undo.length > 120) ed.undo.shift(); ed.redo.length = 0; edButtons();
}
function edUndo() { if (!ed.undo.length) return; ed.redo.push(JSON.stringify(ed.draft)); ed.draft = JSON.parse(ed.undo.pop()); ed.lastKey = ''; edRebuild(); edSaveDraft(); }
function edRedo() { if (!ed.redo.length) return; ed.undo.push(JSON.stringify(ed.draft)); ed.draft = JSON.parse(ed.redo.pop()); ed.lastKey = ''; edRebuild(); edSaveDraft(); }
function edButtons() { $('eUndo').disabled = !ed.undo.length; $('eRedo').disabled = !ed.redo.length; }
const edObj = id => ed.draft.objects.find(o => o.id === id);

function enterEditor(at) {   // at (not needed): { id, hit } = open on this object, seen from where the player stands
  if (!scene3) { toast('The editor needs 3D, which did not load.'); return; }
  closeAll(); lensTo(1, true);
  ed.on = true; document.body.classList.add('editing');
  try { let d = LS.get(EDKEY, null); if (BabelStore.kind !== 'app') d = d && d.on === edSig(TPL) ? d.d : null; ed.draft = d ? SEGT.clean(d) : SEGT.clone(TPL); } catch (e) { ed.draft = SEGT.clone(TPL); }
  if (!ed.scene) {
    ed.scene = new THREE.Scene(); ed.cam = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.03, 800);
    ed.cam.position.set(-4, 4, -10);
    if (THREE.OrbitControls) { ed.orbit = new THREE.OrbitControls(ed.cam, $('gl')); ed.orbit.enableDamping = false; ed.orbit.screenSpacePanning = true; }
    if (THREE.TransformControls) {
      ed.gizmo = new THREE.TransformControls(ed.cam, $('gl')); ed.gizmo.setSize(1.3); ed.scene.add(ed.gizmo);
      ed.gizmo.addEventListener('dragging-changed', e => { if (ed.orbit) ed.orbit.enabled = !e.value; });
      ed.gizmo.addEventListener('mouseDown', () => edPush());
      ed.gizmo.addEventListener('objectChange', edFromGizmo);
      ed.gizmo.addEventListener('mouseUp', () => { edRebuild(true); edSaveDraft(); });
    }
  }
  ed.orbit && (ed.orbit.enabled = true);
  ed.sel = null; const pick = at && at.id && edObj(at.id) ? at : null;
  if (pick) ed.sel = pick.id; else edFocus(null);
  edRebuild(); if (pick) edFromPlayer(pick.hit); edShow('inspect'); edButtons(); edLens();
  $('edTop').classList.remove('hidden'); $('edPanel').classList.remove('hidden');
  if (!THREE.TransformControls) toast('The move/rotate/scale gizmo did not load. Use the number fields.', 4000);
  recEvent('editor', 'enter');
}
function exitEditor() {
  ed.on = false; document.body.classList.remove('editing'); if (ed.gizmo) ed.gizmo.detach(); if (ed.cam) ed.cam.clearViewOffset();
  $('edTop').classList.add('hidden'); $('edPanel').classList.add('hidden'); updateHud(true); recEvent('editor', 'exit');
}
function edFocus(o) {
  const t = new THREE.Vector3();
  if (o) { const e = eff(o, ed.draft); t.set(e.p[0], e.p[1], e.p[2]); if (o.fit) t.x = Math.min(t.x, 6); }
  else t.set(2.4, 1.6, -(ed.draft.g.chasm / 2 + ed.draft.g.walkway) + 1.2);
  ed.cam.position.set(t.x - 3.2, t.y + 2.2, t.z + 6.5);
  if (ed.orbit) { ed.orbit.target.copy(t); ed.orbit.update(); } else ed.cam.lookAt(t);
}
// the same eye and the same spot as in the library, so that what was under the dot is in front of him
function edFromPlayer(hit) {
  const M = new THREE.Matrix4().copy(hit.cell.M).invert(), eye = new THREE.Vector3(st.x, st.y + pl.eye, st.z).applyMatrix4(M), to = hit.point.clone().applyMatrix4(M);
  ed.cam.position.copy(eye); if (ed.orbit) { ed.orbit.target.copy(to); ed.orbit.update(); } else ed.cam.lookAt(to);
}
// upright phone: the panel covers the lower part, so the middle of the view is moved up into what is left of the screen
function edLens() { if (!ed.cam) return; if (innerHeight > innerWidth) ed.cam.setViewOffset(innerWidth, innerHeight, 0, Math.round(innerHeight * 0.1), innerWidth, innerHeight); else ed.cam.clearViewOffset(); }
window.addEventListener('resize', () => { if (ed.on) edLens(); });
// one step, as seen on the screen: left / right / away / nearer are the library's axis that is closest to that
let edStep = 0.1;
function edNudge(o, way) {
  if (way === 'turn') { edPush(); o.rot[1] = r3((o.rot[1] + 15) % 360); edRebuild(true); edShow('inspect'); edSaveDraft(); return; }
  const f = new THREE.Vector3(); ed.cam.getWorldDirection(f); const alongX = Math.abs(f.x) > Math.abs(f.z), ahead = alongX ? [Math.sign(f.x) || 1, 0, 0] : [0, 0, Math.sign(f.z) || -1], right = [-ahead[2], 0, ahead[0]];
  const d = { left: right.map(v => -v), right, away: ahead, near: ahead.map(v => -v), up: [0, 1, 0], down: [0, -1, 0] }[way];
  if (d[0] && (o.fit === 'seg' || o.fit === 'segwalk')) { toast('This piece runs the whole length: it cannot move along the corridor.'); return; }
  if (d[2] && (o.fit === 'walk' || o.fit === 'segwalk')) { toast('This piece fills the walkway: it cannot move across it.'); return; }
  edPush('nudge' + way); d.forEach((v, i) => { if (v) o.pos[i] = r3(o.pos[i] + v * edStep); }); edRebuild(true); edShow('inspect'); edSaveDraft();
}
function edRebuild(keepGizmo) {
  const d = ed.draft = SEGT.clean(ed.draft), scn = ed.scene;
  if (ed.grp) disposeGroup2(ed.grp, scn); if (ed.rep) disposeGroup2(ed.rep, scn);
  ed.lights.forEach(l => { scn.remove(l); if (l.target) scn.remove(l.target); }); ed.lights = [];
  ed.grp = new THREE.Group(); ed.rep = new THREE.Group();
  d.objects.forEach(o => {
    const m0 = objMatrix(o, d);
    const parts = partsFor(o, d); const holder = new THREE.Group(); holder.userData.id = o.id; holder.matrixAutoUpdate = true;
    m0.decompose(holder.position, holder.quaternion, holder.scale);
    // parts are positioned by the holder; the gizmo moves the holder
    parts.forEach(p => { const m = new THREE.Mesh(p.geo, p.mat); m.userData.id = o.id; holder.add(m); });
    ed.grp.add(holder);
    if (ed.repeat) { // live preview of the repeat: neighbouring segments and floors, and the facing gallery
      const cells = []; for (let si = -1; si <= 1; si++) for (let fi = -1; fi <= 1; fi++) for (let side = 0; side < 2; side++) if (si || fi || side) cells.push(cellMatrix2(d, si, fi, side));
      partsFor(o, d).forEach(p => { const im = new THREE.InstancedMesh(p.geo, p.mat, cells.length); const tmp = new THREE.Matrix4(); cells.forEach((c, i) => { tmp.multiplyMatrices(c, m0); im.setMatrixAt(i, tmp); }); ed.rep.add(im); });
    }
  });
  scn.add(ed.grp, ed.rep); applySky(d, scn);
  ed.lights = makeLights(d, scn, new THREE.Matrix4());
  if (ed.sel && !edObj(ed.sel)) ed.sel = null;
  edAttach(); edCost();
  if (ed.panel === 'inspect' || !keepGizmo) edShow(ed.panel);
  edButtons();
}
function cellMatrix2(d, si, fi, side) { const g = d.g, M = new THREE.Matrix4().makeTranslation(si * g.segLen, fi * g.floorH, 0); if (side) M.multiply(new THREE.Matrix4().makeTranslation(g.segLen / 2, 0, 0)).multiply(new THREE.Matrix4().makeRotationY(Math.PI)).multiply(new THREE.Matrix4().makeTranslation(-g.segLen / 2, 0, 0)); return M; }
function disposeGroup2(grp, scn) { scn.remove(grp); grp.traverse(m => { if (m.isMesh) { m.geometry.dispose(); } }); }
function edHolder(id) { return ed.grp && ed.grp.children.find(h => h.userData.id === id); }
function edAttach() {
  if (ed.box) { ed.scene.remove(ed.box); ed.box = null; }
  if (!ed.gizmo) return; const h = ed.sel && edHolder(ed.sel);
  if (h) { ed.gizmo.attach(h); ed.gizmo.setMode(ed.mode); ed.box = new THREE.BoxHelper(h, 0xc9a063); ed.scene.add(ed.box); } else ed.gizmo.detach();
}
// gizmo moved the holder: write position / rotation / scale back into the template object
function edFromGizmo() {
  const o = edObj(ed.sel), h = edHolder(ed.sel); if (!o || !h) return;
  const g = ed.draft.g, D = 180 / Math.PI;
  if (!(o.fit === 'seg' || o.fit === 'segwalk')) o.pos[0] = r3(h.position.x);
  o.pos[1] = r3(h.position.y);
  if (!(o.fit === 'walk' || o.fit === 'segwalk')) o.pos[2] = r3(h.position.z - (o.anchor === 'wall' ? -(g.chasm / 2 + g.walkway) : o.anchor === 'rail' ? -g.chasm / 2 : 0));
  const e = new THREE.Euler().setFromQuaternion(h.quaternion, 'XYZ'); o.rot = [r3(e.x * D), r3(e.y * D), r3(e.z * D)];
  o.scale = [r3(h.scale.x), r3(h.scale.y), r3(h.scale.z)];
  if (ed.box) ed.box.update();
  edFillNumbers(o); edSaveDraft();
}
const r3 = v => Math.round(v * 1000) / 1000;
function edRender() {
  if (ed.orbit && ed.orbit.update) ed.orbit.update();
  lkUniforms(ed.draft, true); LK.U.uRepF.value.z = 1e9; lkRender(ed.scene, ed.cam);
}
// tap to select
(function edTap() {
  let d = null;
  $('gl').addEventListener('pointerdown', e => { if (ed.on) d = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  $('gl').addEventListener('pointerup', e => {
    if (!ed.on || !d) return; const moved = Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8, slow = performance.now() - d.t > 450; d = null;
    if (moved || slow || (ed.gizmo && ed.gizmo.dragging)) return;
    const v = new THREE.Vector2(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); raycaster.setFromCamera(v, ed.cam);
    const hits = raycaster.intersectObjects(ed.grp.children, true);
    if (ed.gizmo && ed.gizmo.axis) return;
    edSelect(hits.length ? hits[0].object.userData.id : null);
  });
})();
function edSelect(id) { ed.sel = id; edAttach(); edShow('inspect'); }

// ---------- panels ----------
function edShow(name) {
  ed.panel = name; ['eAdd', 'eList', 'eSet', 'ePre'].forEach(b => $(b).classList.toggle('on', { eAdd: 'add', eList: 'list', eSet: 'settings', ePre: 'presets' }[b] === name));
  const B = $('edBody');
  if (name === 'inspect') B.innerHTML = edInspectorHTML();
  else if (name === 'add') B.innerHTML = edAddHTML();
  else if (name === 'list') B.innerHTML = edListHTML();
  else if (name === 'settings') B.innerHTML = edSettingsHTML();
  else if (name === 'presets') B.innerHTML = edPresetsHTML();
  edWire(name);
}
const fnum = (id, label, v, step) => `<label>${label}<input type="number" id="${id}" step="${step || 0.01}" value="${v}" inputmode="decimal"></label>`;
const fsel = (id, label, v, opts) => `<label>${label}<select id="${id}">${opts.map(o => `<option value="${esc(o[0])}"${String(o[0]) === String(v) ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>`;
const fcol = (id, label, v) => `<label>${label}<input type="color" id="${id}" value="${v}"></label>`;
const ftxt = (id, label, v) => `<label>${label}<input type="text" id="${id}" value="${esc(v)}" autocomplete="off"></label>`;
function edInspectorHTML() {
  const o = edObj(ed.sel);
  if (!o) return `<p class="small">Tap any object to select it, or open <b>Objects</b> to pick small or hidden ones. <b>Add</b> makes new ones. <b>Apply</b> repeats this segment through the whole library.</p><div id="edCost2" class="small"></div>`;
  const lockS = o.type === 'shelves';
  const v3 = (k, lab, step) => `<div class="row tri"><span class="lab">${lab}</span>${[0, 1, 2].map(i => fnum(`f_${k}_${i}`, 'xyz'[i], o[k][i], step)).join('')}</div>`;
  const isLight = o.type === 'light' || o.type === 'spot' || o.light.kind !== 'none';
  return `<div class="row" style="align-items:baseline"><b class="t">${esc(o.name)}</b><span class="small">${esc(o.type)}${lockS ? ', count locked' : ''}</span></div>
  <div class="row"><button type="button" id="eDup" ${lockS ? 'disabled' : ''}>Duplicate</button><button type="button" id="eDel" ${lockS ? 'disabled' : ''}>Delete</button><button type="button" id="eLook">Look at it</button></div>
  <div class="cols nudge" role="group" aria-label="Move it" style="grid-template-columns:repeat(4,1fr)">${[['left', 'Left'], ['right', 'Right'], ['up', 'Up'], ['turn', 'Turn'], ['away', 'Farther'], ['near', 'Nearer'], ['down', 'Down']].map(b => `<button type="button" data-n="${b[0]}" style="padding:2px">${b[1]}</button>`).join('')}<select id="eStep" aria-label="How far one press moves it" style="padding-left:8px">${[0.01, 0.1, 0.5].map(v => `<option value="${v}"${v === edStep ? ' selected' : ''}>${v < 1 ? Math.round(v * 100) + ' cm' : v + ' m'}</option>`).join('')}</select></div>
  ${lockS ? `<p class="small">The book shelves are part of the address maths: ${G.layout.shelves} shelves × ${BM.fmtInt(G.layout.perShelf)} books per side. You can move, resize, recolour and restyle them. To change their count, see Settings, Advanced.</p>` : ''}
  <div class="row">${ftxt('f_name', 'Name', o.name)}${fsel('f_tag', 'Kind', o.tag, SEGT.TAGS.map(t => [t, t || 'nothing'])) }</div>
  <div class="row">${fsel('f_inter', 'What Use does', o.inter, SEGT.INTERS.map(t => [t, t ? INTER_LABEL[t] : 'nothing']))}<label>Solid (blocks walking)<select id="f_solid"><option value="0">no</option><option value="1"${o.solid ? ' selected' : ''}>yes</option></select></label></div>
  ${o.inter === 'light' || o.params.group != null || o.type === 'light' ? `<div class="row">${fnum('p_group', 'Light group (switch number)', o.params.group != null ? o.params.group : 0, 1)}</div>` : ''}${o.inter === 'door' ? `<div class="row"><label>Starts<select id="p_open"><option value="1"${o.params.open ? ' selected' : ''}>open</option><option value="0"${o.params.open ? '' : ' selected'}>closed</option></select></label></div>` : ''}
  <div class="row">${fsel('f_anchor', 'Measured from', o.anchor, [['wall', 'back wall'], ['rail', 'railing'], ['free', 'segment centre line']])}${fsel('f_fit', 'Stretch', o.fit, [['', 'no'], ['seg', 'segment length'], ['walk', 'walkway width'], ['segwalk', 'both']])}</div>
  ${v3('pos', 'Position m')}${v3('rot', 'Rotation °', 1)}${v3('size', 'Size m')}${v3('scale', 'Scale ×')}
  ${o.fit ? '<p class="small">Stretched objects follow the segment or walkway; their stretched position is set for you.</p>' : ''}
  <div class="row">${fcol('f_color', 'Colour', o.color)}${fsel('f_tex', 'Texture', o.tex, SEGT.TEXES.map(t => [t, t]))}</div>
  ${o.tex === 'text' || o.type === 'text' ? `<div class="row">${ftxt('f_text', 'Sign text', o.text)}</div>` : ''}
  <div class="row">${fnum('f_rough', 'Roughness', o.mat.rough, 0.05)}${fnum('f_metal', 'Metalness', o.mat.metal, 0.05)}${fnum('f_opacity', 'Opacity', o.mat.opacity, 0.05)}</div>
  <div class="row">${fcol('f_emissive', 'Glow colour', o.mat.emissive)}${fnum('f_emi', 'Glow strength', o.mat.emi, 0.1)}</div>
  ${o.type === 'posts' ? `<div class="row">${fnum('p_spacing', 'Post spacing m', o.params.spacing || 3.2, 0.1)}</div>` : ''}
  ${o.type === 'shelves' ? `<div class="row">${fnum('p_pitch', 'Shelf spacing m', o.params.pitch || 0.457, 0.01)}</div>` : ''}
  ${o.tex === 'balusters' ? `<div class="row">${fnum('p_repeatEvery', 'Pattern width m', o.params.repeatEvery || 3, 0.1)}</div>` : ''}
  <div class="row">${fsel('f_lkind', 'Light', o.light.kind, [['none', 'none'], ['point', 'point light'], ['spot', 'spot light']])}${isLight ? fcol('f_lcolor', 'Light colour', o.light.color) : ''}</div>
  ${isLight ? `<div class="row">${fnum('f_lint', 'Intensity', o.light.intensity, 0.1)}${fnum('f_lrange', 'Range m', o.light.range, 0.5)}<label>Shadows<select id="f_lshadow"><option value="0">off</option><option value="1"${o.light.shadow ? ' selected' : ''}>on (costly)</option></select></label></div>` : ''}
  <div id="edCost2" class="small"></div>`;
}
function edFillNumbers(o) { ['pos', 'rot', 'scale'].forEach(k => [0, 1, 2].forEach(i => { const el = $(`f_${k}_${i}`); if (el && document.activeElement !== el) el.value = o[k][i]; })); }
const PALETTE = [['box', 'Box'], ['cylinder', 'Cylinder'], ['sphere', 'Sphere'], ['plane', 'Plane'], ['stairs', 'Stairs'], ['rail', 'Rail'], ['light', 'Lamp (point light)'], ['spot', 'Spot light'], ['text', 'Text sign']];
const STOCK = ['clock', 'daysign', 'rules', 'kiosk', 'hallFountain', 'bed1Frame', 'bed1Pillow', 'sink', 'mirror', 'showerTray', 'swFlightUp', 'hallLamp', 'pil1', 'balusters', 'posts', 'rail', 'strip', 'beams', 'carpet'].filter(id => SEGT.DEFAULT.objects.some(x => x.id === id));
function edAddHTML() {
  return `<p class="small">New objects appear where the view is centred.</p><div class="row">${PALETTE.map(p => `<button type="button" data-add="${p[0]}">${p[1]}</button>`).join('')}</div>
  <p class="small">Library pieces</p><div class="row">${STOCK.map(id => { const o = SEGT.DEFAULT.objects.find(x => x.id === id); return `<button type="button" data-stock="${id}">${esc(o.name)}</button>`; }).join('')}</div>`;
}
function edListHTML() {
  return `<div class="small">${ed.draft.objects.length} objects. Tap one to select it.</div>` + ed.draft.objects.map(o => `<button type="button" class="li${o.id === ed.sel ? ' on' : ''}" data-pick="${esc(o.id)}">${esc(o.name)} <span class="small">· ${esc(o.type)}${o.light.kind !== 'none' ? ' · light' : ''}${o.type === 'shelves' ? ' · locked' : ''}</span></button>`).join('');
}
function edSettingsHTML() {
  const g = ed.draft.g, L = g.layout;
  const n = (k, l, st) => fnum('g_' + k, l, g[k], st), c = (k, l) => fcol('g_' + k, l, g[k]);
  return `<div class="row">${n('floorH', 'Floor to floor m', 0.05)}${n('segLen', 'Segment length m', 0.1)}</div>
  <p class="small">The library is exactly as tall as it is wide with 4.3 m and 64.01 m. Other sizes stretch or squash it.</p>
  <div class="row">${n('walkway', 'Walkway width m', 0.05)}${n('chasm', 'Chasm width m', 0.5)}</div>
  <div class="row"><label>Bookmarked books glow<select id="gl_on"><option value="1"${T.glowOn ? ' selected' : ''}>on</option><option value="0"${T.glowOn ? '' : ' selected'}>off</option></select></label>${fcol('gl_col', 'Glow colour', T.glowColor)}</div>
  <div class="row">${n('fogFar', 'Real pieces out to m', 5)}</div>
  <div class="row">${n('peopleMin', 'People per rest area, at least', 1)}${n('peopleMax', 'at most', 1)}</div>
  <div class="row">${c('ambColor', 'Ambient colour')}${n('amb', 'Ambient', 0.05)}${n('sun', 'Overhead light', 0.05)}</div>
  <div class="row">${c('hemiSky', 'Light from above')}${c('hemiGround', 'Light from below')}${n('hemi', 'Strength', 0.05)}</div>
  <div class="card"><b>Library layout</b><p class="small">${L.shelves} shelves × ${BM.fmtInt(L.perShelf)} books per shelf, per side of each segment. ${L.shelves === 8 && L.perShelf === 1600 ? 'This is the novella.' : 'Changed from the novella (8 × 1,600).'} Locked.</p>
   ${ed.advanced ? `<p class="small" style="color:var(--acc)"><b>Warning.</b> Changing these numbers moves every book in the library to a new place. Bookmarks and found passages will point to different books. It takes effect when you press Apply.</p><div class="row">${fnum('l_shelves', 'Shelves (1-20)', L.shelves, 1)}${fnum('l_perShelf', 'Books per shelf (1-20,000)', L.perShelf, 1)}</div><div class="row"><button type="button" id="lNovella">Back to 8 × 1,600</button></div>` : `<button type="button" id="lAdv">Advanced: change library layout…</button>`}</div>`;
}
function edPresetsHTML() {
  const P = LS.get('presets', {});
  return `<div class="row">${ftxt('pName', 'Name', ed.draft.name)}<button type="button" id="pSave">Save preset</button></div>
  <div>${Object.keys(P).length ? Object.keys(P).map(k => `<div class="row"><span style="flex:1">${esc(k)}</span><button type="button" data-pload="${esc(k)}">Load</button><button type="button" data-pdel="${esc(k)}" aria-label="Delete preset"><svg class="i"><use href="#i-close"/></svg></button></div>`).join('') : '<p class="small">No presets saved yet.</p>'}</div>
  <div class="row"><button type="button" id="pReset">Reset to default (novella)</button><button type="button" id="pExport">Export JSON</button><button type="button" id="pImport">Import JSON</button></div>
  <textarea id="pText" class="out hidden" aria-label="Layout JSON"></textarea><div class="row"><button type="button" id="pCopy" class="hidden">Copy</button><button type="button" id="pLoadText" class="hidden">Load this layout</button></div>`;
}
function newId(base) { let i = 1, id; do { id = base + i++; } while (edObj(id)); return id; }
function edWire(name) {
  const B = $('edBody'); edCost();
  if (name === 'inspect') {
    const o = edObj(ed.sel); if (!o) return;
    $('eDup').onclick = () => { edPush(); const c = SEGT.clone(o); c.id = newId(o.id.replace(/\d+$/, '')); c.name = o.name + ' copy'; c.pos[0] += 0.5; ed.draft.objects.push(c); ed.sel = c.id; edRebuild(); edSaveDraft(); };
    $('eDel').onclick = () => { edPush(); ed.draft.objects = ed.draft.objects.filter(x => x.id !== o.id); ed.sel = null; edRebuild(); edSaveDraft(); };
    $('eLook').onclick = () => edFocus(o);
    B.querySelectorAll('[data-n]').forEach(b => b.onclick = () => edNudge(o, b.dataset.n)); $('eStep').onchange = () => { edStep = +$('eStep').value; };
    B.querySelectorAll('input,select:not(#eStep)').forEach(el => el.addEventListener(el.type === 'color' || el.tagName === 'SELECT' ? 'change' : 'input', () => edField(o, el)));
  } else if (name === 'add') {
    B.querySelectorAll('[data-add]').forEach(b => b.onclick = () => edAdd(b.dataset.add));
    B.querySelectorAll('[data-stock]').forEach(b => b.onclick = () => edAdd(null, b.dataset.stock));
  } else if (name === 'list') {
    B.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { edSelect(b.dataset.pick); const o = edObj(b.dataset.pick); if (o) edFocus(o); });
  } else if (name === 'settings') {
    B.querySelectorAll('[id^="g_"]').forEach(el => el.addEventListener(el.type === 'color' ? 'change' : 'input', () => { const k = el.id.slice(2); edPush('g_' + k); ed.draft.g[k] = el.type === 'color' ? el.value : +el.value; edRebuild(true); edSaveDraft(); }));
    $('gl_on').onchange = () => setGlow($('gl_on').value === '1'); $('gl_col').onchange = () => setGlow(null, $('gl_col').value);
    const adv = $('lAdv'); if (adv) adv.onclick = () => { ed.advanced = true; edShow('settings'); };
    ['l_shelves', 'l_perShelf'].forEach(id => { const el = $(id); if (el) el.onchange = () => { edPush(); ed.draft.g.layout[id.slice(2)] = +el.value; edRebuild(true); edShow('settings'); edSaveDraft(); }; });
    const nv = $('lNovella'); if (nv) nv.onclick = () => { edPush(); ed.draft.g.layout = { shelves: 8, perShelf: 1600 }; edRebuild(true); edShow('settings'); edSaveDraft(); };
  } else if (name === 'presets') {
    $('pSave').onclick = () => { const nm = ($('pName').value || 'Layout').trim().slice(0, 40); const P = LS.get('presets', {}); ed.draft.name = nm; P[nm] = ed.draft; if (!LS.set('presets', P)) toast('Could not save (storage is off or full)'); else toast('Preset saved'); edShow('presets'); };
    B.querySelectorAll('[data-pload]').forEach(b => b.onclick = () => { const P = LS.get('presets', {}); const t = P[b.dataset.pload]; if (!t) return; edPush(); ed.draft = SEGT.clean(t); ed.sel = null; edRebuild(); edSaveDraft(); toast('Loaded. Press Apply to use it in the library.'); });
    B.querySelectorAll('[data-pdel]').forEach(b => b.onclick = () => { const P = LS.get('presets', {}); delete P[b.dataset.pdel]; LS.set('presets', P); edShow('presets'); });
    $('pReset').onclick = () => { edPush(); ed.draft = SEGT.clone(SEGT.DEFAULT); ed.sel = null; ed.advanced = false; edRebuild(); edSaveDraft(); toast('Back to the novella layout. Press Apply to use it.'); };
    $('pExport').onclick = () => { const t = $('pText'); t.classList.remove('hidden'); t.value = JSON.stringify(ed.draft, null, 1); $('pCopy').classList.remove('hidden'); $('pLoadText').classList.add('hidden'); };
    $('pImport').onclick = () => { const t = $('pText'); t.classList.remove('hidden'); t.value = ''; t.placeholder = 'Paste a layout here'; $('pLoadText').classList.remove('hidden'); $('pCopy').classList.add('hidden'); };
    $('pCopy').onclick = () => copyText($('pText').value, 'Layout');
    $('pLoadText').onclick = () => { try { const t = BabelStore.layout.unpack(JSON.parse($('pText').value)); edPush(); ed.draft = t; ed.sel = null; edRebuild(); edSaveDraft(); toast('Imported. Press Apply to use it.'); } catch (e) { toast('Not a layout: ' + e.message, 3500); } };
  }
}
function edField(o, el) {
  const id = el.id, val = el.type === 'number' ? +el.value : el.value;
  if (el.type === 'number' && !isFinite(val)) return;
  edPush(id);
  let m;
  if ((m = id.match(/^f_(pos|rot|size|scale)_(\d)$/))) o[m[1]][+m[2]] = val;
  else if (id.startsWith('p_') && id !== 'p_open') o.params[id.slice(2)] = +val;
  else ({ f_name: () => o.name = val, f_tag: () => o.tag = val, f_inter: () => o.inter = val, f_solid: () => o.solid = val === '1', p_open: () => o.params.open = +val, f_anchor: () => { // keep the object where it is when the reference changes
      const g = ed.draft.g, z = eff(o, ed.draft).p[2]; o.anchor = val; o.pos[2] = r3(z - (val === 'wall' ? -(g.chasm / 2 + g.walkway) : val === 'rail' ? -g.chasm / 2 : 0)); },
    f_fit: () => o.fit = val, f_color: () => o.color = val, f_tex: () => o.tex = val, f_text: () => o.text = val,
    f_rough: () => o.mat.rough = val, f_metal: () => o.mat.metal = val, f_opacity: () => o.mat.opacity = val, f_emissive: () => o.mat.emissive = val, f_emi: () => o.mat.emi = val,
    f_lkind: () => o.light.kind = val, f_lcolor: () => o.light.color = val, f_lint: () => o.light.intensity = val, f_lrange: () => o.light.range = val, f_lshadow: () => o.light.shadow = val === '1' })[id]?.();
  const rebuildPanel = ['f_tex', 'f_lkind', 'f_fit', 'f_anchor', 'f_inter'].includes(id);
  edRebuild(!rebuildPanel); if (!rebuildPanel && ed.panel === 'inspect') { const a = document.activeElement; edShow('inspect'); const b = a && a.id && $(a.id); if (b && b !== a) { b.focus(); try { if (b.type === 'text') b.setSelectionRange(b.value.length, b.value.length); } catch (e) { } } }
  edSaveDraft();
}
function edAdd(type, stockId) {
  edPush();
  const g = ed.draft.g, tgt = ed.orbit ? ed.orbit.target : new THREE.Vector3(2, 1.5, -(g.chasm / 2 + g.walkway) + 1);
  let o;
  if (stockId) { o = SEGT.clone(SEGT.DEFAULT.objects.find(x => x.id === stockId)); o.id = newId(stockId); }
  else {
    const base = { box: [0.5, 0.5, 0.5], cylinder: [0.4, 1, 0.4], sphere: [0.4, 0.4, 0.4], plane: [1, 1, 1], stairs: [0.9, 2, 2.4], rail: [3, 1.1, 0.2], light: [0.18, 0.18, 0.18], spot: [0.2, 0.2, 0.2], text: [1, 0.25, 1] }[type];
    o = { id: newId(type), name: { light: 'Lamp', spot: 'Spot light', text: 'Sign' }[type] || type[0].toUpperCase() + type.slice(1), type, anchor: 'wall', size: base, color: '#f4efe6' };
    if (type === 'light') Object.assign(o, { color: '#fff6e0', mat: { emissive: '#fff3d6', emi: 1 }, light: { kind: 'point', color: '#fff3d6', intensity: 1, range: 8 } });
    if (type === 'spot') Object.assign(o, { color: '#fff6e0', mat: { emissive: '#fff3d6', emi: 1 }, light: { kind: 'spot', color: '#ffffff', intensity: 1.5, range: 12 } });
    if (type === 'text') Object.assign(o, { tex: 'text', text: 'SIGN', color: '#ffffff' });
  }
  if (!o.fit) { o.anchor = 'wall'; o.pos = [r3(tgt.x), r3(Math.max(0.2, tgt.y)), r3(tgt.z + (g.chasm / 2 + g.walkway))]; }
  ed.draft.objects.push(o); ed.draft = SEGT.clean(ed.draft); ed.sel = ed.draft.objects[ed.draft.objects.length - 1].id;
  edRebuild(); edShow('inspect'); edSaveDraft();
}
let edBase = 0;
function edBaseCost(cells) { if (!edBase) SEGT.DEFAULT.objects.forEach(o => partsFor(o, SEGT.DEFAULT).forEach(p => { edBase += triCount(p.geo); p.geo.dispose(); })); return edBase * cells; }
// cost meter: objects, triangles, draw calls, lights
function edCostOf(d) {
  let tris = 0; const keys = new Set(); d.objects.forEach(o => partsFor(o, d).forEach(p => { tris += triCount(p.geo); keys.add(p.books ? 'books' + o.id : p.key); p.geo.dispose(); })); const calls = keys.size + 3; // equal-looking objects are drawn together
  const { SR, FR } = (() => { const SR = T.segRAuto ? Math.max(1, Math.min(12, Math.ceil(d.g.fogFar / d.g.segLen))) : T.segR; return { SR, FR: T.floorR }; })();
  const cells = (2 * SR + 1) * (2 * FR + 1) * 2, lights = d.objects.filter(o => o.light.kind !== 'none'), shadows = lights.filter(o => o.light.shadow).length;
  const total = tris * cells, warn = [];
  if (total > 900000 && total > 1.4 * edBaseCost(cells)) warn.push('too many triangles for a phone');   // the standard layout is drawn with simpler shapes far away and runs well: measure against it
  if (calls > 70) warn.push('too many different looks (draw calls)');
  if (lights.length > MAXL) warn.push(`only ${MAXL} lights are real; the rest only glow`);
  if (shadows) warn.push('shadows are slow on phones');
  return { objects: d.objects.length, tris, total, calls, cells, lights: lights.length, shadows, warn };
}
function edCost() {
  if (!ed.draft) return; const c = edCostOf(ed.draft);
  const txt = `${c.objects} objects · ${BM.fmtInt(Math.round(c.tris))} triangles per segment × ${c.cells} visible = ${BM.fmtInt(Math.round(c.total / 1000))}k · ${c.calls} draw calls · ${Math.min(c.lights, MAXL)}/${MAXL} real lights${c.shadows ? ' · shadows on' : ''} · people ${ed.draft.g.peopleMin}-${ed.draft.g.peopleMax} per rest area (about ${Math.round(c.cells * (ed.draft.g.peopleMin + ed.draft.g.peopleMax) / 2)} visible, max ${CAP} drawn, 20 parts each)`;
  $('edCost').textContent = c.warn.length ? 'Heavy: ' + c.warn.join('; ') : 'OK for a phone'; $('edCost').classList.toggle('warn', !!c.warn.length);
  const c2 = $('edCost2'); if (c2) c2.textContent = txt; $('edCost').title = txt;
  return c;
}
function edApply(tpl, quiet) {
  const d = SEGT.clean(tpl || ed.draft), layoutChanged = d.g.layout.shelves !== G.layout.shelves || d.g.layout.perShelf !== G.layout.perShelf;
  TPL = d; G = TPL.g; if (!edKeep()) toast('Could not save the layout (storage is off or full)');
  setPlace(st.floor, st.seg, st.recipe); buildLibrary();
  st.z = Math.sign(st.z || -1) * Math.min(Math.max(Math.abs(st.z), railZ() + 0.4), wallZ() - 0.5);
  if (!quiet) toast(layoutChanged ? 'Applied. The layout changed: every book is now in a new place.' : 'Applied to every segment of the library.', 3500); recEvent('editor', 'apply');
  return d;
}
$('eExit').onclick = exitEditor;
$('eApply').onclick = () => { edApply(); LS.set(EDKEY, null); clearTimeout(ed.saveT); exitEditor(); };
$('eUndo').onclick = edUndo; $('eRedo').onclick = edRedo;
$('eAdd').onclick = () => edShow(ed.panel === 'add' ? 'inspect' : 'add');
$('eList').onclick = () => edShow(ed.panel === 'list' ? 'inspect' : 'list');
$('eSet').onclick = () => edShow(ed.panel === 'settings' ? 'inspect' : 'settings');
$('ePre').onclick = () => edShow(ed.panel === 'presets' ? 'inspect' : 'presets');
$('eRep').onclick = () => { ed.repeat = !ed.repeat; $('eRep').classList.toggle('on', ed.repeat); edRebuild(true); };
$('eHide').onclick = () => { $('edPanel').classList.toggle('folded'); $('eHide').textContent = $('edPanel').classList.contains('folded') ? 'Show panel' : 'Hide panel'; };
['translate', 'rotate', 'scale'].forEach(m => $('eM_' + m).onclick = () => { ed.mode = m; ['translate', 'rotate', 'scale'].forEach(k => $('eM_' + k).classList.toggle('on', k === m)); if (ed.gizmo) ed.gizmo.setMode(m); });
$('bEdit').onclick = () => enterEditor();

// ---------- in the library itself: what the dot is on can be edited or deleted on the spot ----------
const RT = { on: LS.get('roomTools', BabelStore.kind === 'dev'), id: null, hit: null, undo: null, box: null };
// put a changed room in place without moving him
function edPut(tpl) { const at = { x: st.x, y: st.y, z: st.z }; edApply(tpl, true); Object.assign(st, at); ensureSafe(); }
function rtDelete(id) {
  const o = TPL.objects.find(x => x.id === id); if (!o || o.type === 'shelves') return;
  RT.undo = SEGT.clone(TPL); const d = SEGT.clone(TPL); d.objects = d.objects.filter(x => x.id !== id); edPut(d); toast('Deleted \u201c' + o.name + '\u201d, everywhere in the library.', 3500); rtTick();
}
function rtOutline(o, cell) {
  if (RT.box && (!o || !scene)) { RT.box.visible = false; return; } if (!o) return;
  if (!RT.box) { RT.box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0xffb000, depthTest: false })); RT.box.matrixAutoUpdate = false; RT.box.frustumCulled = false; RT.box.renderOrder = 999; scene.add(RT.box); }
  const s = eff(o, TPL).s; RT.box.matrix.multiplyMatrices(cell.M, objMatrix(o, TPL)).scale(new THREE.Vector3(s[0], s[1], s[2])); RT.box.matrixWorldNeedsUpdate = true; RT.box.visible = true;
}
function rtTick() {
  const show = devOn && scene3 && !ed.on && !FP.on && !sheetOpen() && !document.body.classList.contains('photo');
  $('roomTools').classList.toggle('hidden', !show);
  const r = show && RT.on && !pose ? aim : null, o = r && r.o && r.cell ? TPL.objects.find(x => x.id === r.o.id) : null;
  RT.id = o ? o.id : null; RT.hit = o ? r : null; rtOutline(o, o && r.cell);
  $('rtToggle').textContent = RT.on ? 'Room tools: on' : 'Room tools: off'; $('rtToggle').setAttribute('aria-pressed', RT.on);
  $('rtObj').classList.toggle('hidden', !o); $('rtUndo').classList.toggle('hidden', !RT.undo || !show);
  if (o) { $('rtName').textContent = o.name; $('rtDel').disabled = o.type === 'shelves'; }
}
(function rtUI() {
  const box = document.createElement('div'); box.id = 'roomTools'; box.className = 'hidden'; box.style.cssText = 'display:flex;flex-direction:column;gap:6px;align-items:flex-start';
  box.innerHTML = '<button type="button" id="rtToggle" class="enamel" style="color:var(--ivory)"></button><div id="rtObj" class="enamel hidden" style="display:flex;align-items:center;gap:2px;padding-left:10px;max-width:calc(100vw - 16px)"><span id="rtName" style="max-width:38vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px"></span><button type="button" id="rtEdit" style="background:none;border:0;color:var(--brass2);box-shadow:none">Edit</button><button type="button" id="rtDel" style="background:none;border:0;color:#ffc9a8;box-shadow:none">Delete</button></div><button type="button" id="rtUndo" class="enamel hidden" style="color:var(--ivory)">Undo delete</button>';
  $('backBox').appendChild(box);
  $('rtToggle').onclick = () => { RT.on = !RT.on; LS.set('roomTools', RT.on); rtTick(); };
  $('rtEdit').onclick = () => { if (RT.id) enterEditor({ id: RT.id, hit: RT.hit }); };
  $('rtDel').onclick = () => { if (RT.id) rtDelete(RT.id); };
  $('rtUndo').onclick = () => { const u = RT.undo; if (!u) return; RT.undo = null; edPut(u); toast('Put back.'); rtTick(); };
  setInterval(rtTick, 200);
})();

// editor self-tests: edit, apply, export/import round trip, delete all and reset, undo, other layouts
async function edSelfTests() {
  const out = [], ok = (name, pass, info) => out.push({ name, pass: !!pass, info: info || '' });
  const keepTPL = SEGT.clone(TPL), keepDraft = LS.get(EDKEY, null);
  try {
    enterEditor();
    ed.draft = SEGT.clone(SEGT.DEFAULT); edRebuild();
    const k = edObj('kiosk'); edPush(); k.color = '#ff0000'; edObj('clock').pos[0] = 1.5; edRebuild();
    edApply();
    const km = lib.children.find(m => m.userData.items && m.userData.items.some(i => i.o.id === 'kiosk') && /^f.0000$/.test(m.material.color.getHexString()));   // red, times the slight tint of the marble
      // some parts of it (brass, dark slot) keep their own colour
    ok('edit + apply: the kiosk turns red in every segment', km && km.count === km.userData.cells.filter(c => cellShown(km, c)).length, km ? km.count + ' copies' : 'missing');
    const json = JSON.stringify(TPL), back = SEGT.clean(JSON.parse(json));
    ok('export > import gives an identical template', JSON.stringify(back) === json && SEGT.same(back, TPL));
    edUndo(); ok('undo puts the kiosk colour back', edObj('kiosk').color === SEGT.DEFAULT.objects.find(o => o.id === 'kiosk').color);
    edRedo(); ok('redo makes it red again', edObj('kiosk').color === '#ff0000');
    edPush(); ed.draft.objects = ed.draft.objects.filter(o => o.type === 'shelves'); edRebuild(); edApply();
    ok('delete everything: only the locked shelves stay, library still builds', TPL.objects.length === 1 && lib.children.length >= 2);
    ed.draft = SEGT.clone(SEGT.DEFAULT); edRebuild(); edApply();
    ok('reset to default (novella) restores the template', SEGT.same(TPL, SEGT.DEFAULT));
    // add objects of every type, then a light-heavy template: the cost meter warns
    PALETTE.forEach(p => edAdd(p[0])); const types = new Set(ed.draft.objects.map(o => o.type));
    ok('palette adds every object type', PALETTE.every(p => types.has(p[0])));
    for (let i = 0; i < 6; i++) edAdd('light'); const c = edCost();
    ok('cost meter warns when there are more lights than the cap', c.warn.some(w => /lights/.test(w)), c.lights + ' lights');
    // linked material: bed frames use the railing's metal
    ed.draft = SEGT.clone(SEGT.DEFAULT); edObj('rail').color = '#335577'; edRebuild(); edApply();
    const fr = lib.children.find(m => m.userData.items && m.userData.items.some(i => i.o.type === 'bedframe')), rl = lib.children.find(m => m.userData.items && m.userData.items.some(i => i.o.id === 'rail'));
    ok('bed frames share the railing material (change one, both change)', fr && rl && fr.material === rl.material && fr.material.color.getHexString() === '335577');
    ok('novella layout: 7 beds with mattress, sheet, pillow, blanket, smock; fountain, shower, sink, mirror, stairwell; no bridges', ['Frame', 'Mattress', 'Sheet', 'Pillow', 'Blanket', 'Smock'].every(k => SEGT.DEFAULT.objects.filter(o => /^bed\d/.test(o.id) && o.id.endsWith(k)).length === 7) && ['hallFountain', 'kiosk', 'sink', 'mirror', 'showerGlass', 'swFlightUp', 'swFlight2'].every(id => SEGT.DEFAULT.objects.some(o => o.id === id)) && !('bridgeEvery' in SEGT.DEFAULT.g));
    // another layout: the address maths follows it
    ed.draft = SEGT.clone(SEGT.DEFAULT); ed.draft.g.layout = { shelves: 5, perShelf: 37 }; edRebuild(); edApply();
    const f = await call('find', { text: 'layout test', start: 3200 * 7 + 5, filler: 'random', seed: 5 });
    const b = await call('open', { c: { side: f.coords.side, shelf: f.coords.shelf, vol: f.coords.vol, floor: f.coords.floor, seg: f.coords.seg } });
    ok('layout 5 × 37: find a passage, open its book, the passage is there', BM.textOf(b.content, 3200 * 7 + 5, 3200 * 7 + 16) === 'layout test' && f.coords.shelf < 5 && f.coords.vol < 37);
  } catch (e) { ok('editor tests ran without an exception', false, e.message); }
  finally { ed.draft = SEGT.clone(keepTPL); edRebuild(); edApply(); exitEditor(); LS.set(EDKEY, keepDraft); }
  return out;
}
