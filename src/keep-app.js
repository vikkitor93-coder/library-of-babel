// =====================================================================
// The game kept on the device, the part he sees (keep.js does the work, sw.js answers for the net): the line in the menu, the note about a new version, and changing over to it
// without losing anything. Only the public page has BabelKeep; elsewhere nothing of this is there.
// =====================================================================
(function keepUI() {
  const K = window.BabelKeep; if (!K) return; let shown = '', box = null, until = 0, going = false, fits = true, full = '';
  // ---------- changing over: the same place, the same books, and what stands in the fields, for the next opening of this tab only ----------
  // Not taken along: passwords, files, and fields that are only shown
  const fields = root => [...root.querySelectorAll('input[id],textarea[id]')].filter(e => (e.tagName === 'TEXTAREA' || /^(text|search|url|number|tel|)$/.test(e.getAttribute('type') || '')) && !e.readOnly && !/password|one-time/.test(e.autocomplete || ''));
  function swap() {
    if (ed.on) return; if (!FP.on && !LOB.on && (pl.falling || FF.on)) { toast('You are falling. The new version can be loaded once you stand, or it comes by itself the next time.', 5500); return; }
    const texts = {}; for (const e of fields(document)) if (e.value && e.value !== e.defaultValue) texts[e.id] = e.value;
    if (!FP.on) placeShot(true); saveNow(); saveBooks(); const o = { v: 1, at: Date.now(), state: snapshotState(), texts }; 
    if (!K.carry(o) && Object.keys(texts).length) { toast('The text you wrote is too long to take along. Copy it first, then load the new version.', 6000); return; }
    going = true; say('Loading the new version\u2026'); location.reload();
  }
  if (K.carried) { // back again
    const texts = K.carried.texts || {}, put = root => { for (const e of fields(root)) if (e.id in texts) { const v = texts[e.id]; delete texts[e.id]; e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); } };
    setTimeout(() => { put(document); if (Object.keys(texts).length) new MutationObserver((l, o) => { for (const m of l) for (const n of m.addedNodes) if (n.nodeType === 1) put(n); if (!Object.keys(texts).length) o.disconnect(); }).observe(document.body, { childList: true, subtree: true }); }, 0);      // a sheet that is only made when it is opened
  }
  // ---------- the note ----------
  function say(text, acts) {
    if (!box) { box = document.createElement('div'); box.id = 'keepBox'; box.className = 'enamel'; box.setAttribute('role', 'status'); document.body.appendChild(box); }
    box.innerHTML = '<p>' + esc(text) + '</p>'; for (const [t, f, main] of acts || []) { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; if (main) b.className = 'main'; b.onclick = f; box.appendChild(b); }
    fits = lay();
  }
  // its place: in the game among all the short words on the screen (notes.js). On the first screen over the picture: under the title, in the middle or at its left, else at the very top, and never on a
  // button. false: there is no such place (a phone held wide), so the note comes in the game
  function lay() {
    if (window.notesLay) notesLay(); if (!box || !FP.on) return true; const s = box.style; s.left = s.top = s.transform = ''; const w = box.offsetWidth, h = box.offsetHeight, top = box.offsetTop, under = Math.max(...['h1', 'p'].map(q => $('fhTop').querySelector(q).getBoundingClientRect().bottom)) + 12, mid = (innerWidth - w) / 2, left = $('fhTop').querySelector('h1').getBoundingClientRect().left;
    const taken = [...document.querySelectorAll('#fh button,#fh input,#fh select')].map(e => e.getBoundingClientRect()).filter(q => q.width), free = (x, y) => x >= 4 && x + w <= innerWidth - 4 && y + h < innerHeight - 8 && !taken.some(q => q.left < x + w + 4 && q.right > x - 4 && q.top < y + h + 6 && q.bottom > y - 4);
    const p = [[mid, under], [left, under], [mid, top]].find(q => free(...q)); if (!p) return false; s.transform = 'none'; s.left = Math.round(p[0]) + 'px'; s.top = Math.round(p[1]) + 'px'; return true;
  }
  window.addEventListener('resize', () => { if (box && !lay()) away(); });
  const away = () => { if (box) box.remove(); box = null; if (window.notesLay) notesLay(); };
  // a quiet moment: nothing open over the view, not falling, no other box or message
  const calm = () => !document.hidden && !sheetOpen() && !document.body.classList.contains('photo') && !document.body.classList.contains('atpic') && !document.body.classList.contains('said') && !SPEED.run && !ed.on && (FP.on ? FP.ready && FP.view === 'home' : (LOB.on ? !LOB.going : START.done && START.left <= 0 && !pl.falling && !pl.dead && !FF.on) && !GOOD.box);
  setInterval(() => {
    if (going) return; if (box && (sheetOpen() || GOOD.box || performance.now() > until && !FP.on || FP.on && FP.view !== 'home')) { away(); return; }
    if (!K.next || shown === K.next || !calm() || FP.on && full === innerWidth + 'x' + innerHeight) return; shown = K.next; until = performance.now() + 20000;
    if (input.mouseLook) say('A new version is ready. You find it in the Menu, About.'); else { say('A new version is ready.', [['Load it', swap, true], ['Later', away]]); if (!fits) { away(); shown = ''; full = innerWidth + 'x' + innerHeight; } }
  }, 700);
  // ---------- the line in the menu ----------
  const line = document.createElement('div'); line.id = 'keepLine'; line.className = 'row'; $('keepBoxLine').appendChild(line); let act = null, was = '';
  function draw() {
    const mb = Math.max(1, Math.round(K.bytes / 1e6)), s = K.next ? ['A new version is ready.', 'Load it', () => { closeAll(); swap(); }] : !K.able ? null : K.off ? ['Not kept on this device. The game comes from the net each time.', 'Keep it here', () => K.set(true)]
      : K.state === 'coming' ? ['The game is being kept on this device\u2026'] : K.bytes ? ['Kept on this device: ' + mb + ' MB. It opens at once, and without the net.', 'Remove', () => K.set(false)] : null;
    const key = JSON.stringify(s); if (key === was) return; was = key; line.innerHTML = ''; line.classList.toggle('hidden', !s); if (!s) return; act = s[2]; const p = document.createElement('p'); p.className = 'now'; p.textContent = s[0]; line.appendChild(p);
    if (s[1]) { const b = document.createElement('button'); b.type = 'button'; b.id = 'keepAct'; b.textContent = s[1]; b.onclick = () => { b.disabled = true; act(); }; line.appendChild(b); }
  }
  K.on(draw); draw(); K.swap = swap; K.calm = calm;
})();
