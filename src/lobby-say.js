// =====================================================================
// Saying something in the shared lobby: three gestures and twelve ready-made phrases, no text of one's own. One round button, key T, or a tap on somebody.
// Only a number travels (PROTOCOL.md of the server: "g" and "f"); the words are here. What the others say stands in a small bubble over them for five seconds, and in a short
// line when they are out of sight. Every phrase comes with a movement, so in immersive mode, where no words stand on the screen, one still sees what is meant.
// =====================================================================
const SAYS = [['Hello!', LBODY.WAVE], ['Follow me', LBODY.BECKON], ['Look at this', LBODY.POINT], ['Over here', LBODY.BECKON], ['Wait for me', LBODY.HOLD], ['Thank you', LBODY.NOD], ['Found anything?', LBODY.SHRUG], ['I am lost', LBODY.SHRUG], ['Which floor are you from?', null], ['Good night', LBODY.WAVE], ['Yes', LBODY.NOD], ['No', LBODY.SHAKE]];
const SAY = { COOL: 1250, SHOW: 5000, at: -1e9, lines: [], look: false, on: false }, sayDone = { Wave: 'You wave.', Point: 'You point where you look.', Nod: 'You nod.' };
const sayLeft = () => Math.max(0, SAY.COOL - (performance.now() - SAY.at));
function sayGo(kind, n) { // 'g': a gesture, 'f': a phrase
  if (!LOB.on || sayLeft() > 0) return false; const now = performance.now(), ges = kind === 'g' ? n : SAYS[n][1]; SAY.at = now; if (ges != null) LOB.ges = { n: ges, at: now }; for (const b of [$('sayB'), $('saySheet')]) { b.classList.add('cool'); } setTimeout(() => { for (const b of [$('sayB'), $('saySheet')]) b.classList.remove('cool'); }, SAY.COOL);
  if (MP.state === 'on') { mpSend('now'); mpSay([kind, n]); } sayLine(kind === 'g' ? Object.values(sayDone)[n] : 'You: ' + SAYS[n][0], true); recEvent('say', kind + n); return true;
}
function sayHear(p, kind, n) { // from the server
  if (p.hidden || !Number.isInteger(n) || n < 0 || n >= (kind === 'g' ? 3 : SAYS.length)) return; const now = performance.now(), ges = kind === 'g' ? n : SAYS[n][1]; if (ges != null) p.ges = { n: ges, at: now + 250 };   // (a figure is drawn a little behind: it has come to its place then)
  if (kind === 'f') { p.say = { text: SAYS[n][0], at: now + 200, end: now + 200 + SAY.SHOW, line: false }; }
}
function sayBubble(p, show, X, Y, now, top, taken) { // mpTags: over the name. No room for it (out of sight, or a box lies there): a line in the column of notices instead
  const s = p.say; if (!s) { return; } if (now > s.end) { p.say = null; if (p.bub) p.bub.style.display = 'none'; return; } if (IMM.on || now < s.at) return;
  if (show && !s.line) {
    if (!p.bub) { p.bub = document.createElement('div'); p.bub.className = 'saybub'; MP.tags.appendChild(p.bub); } if (p.bub.style.display !== '') p.bub.style.display = ''; if (p.bub.textContent !== s.text) { p.bub.textContent = s.text; s.w = 0; } if (!s.w) { s.w = p.bub.offsetWidth; s.h = p.bub.offsetHeight; }
    const x = Math.max(s.w / 2 + 6, Math.min(innerWidth - s.w / 2 - 6, X)), y = Math.max(top + s.h, Y - 6), r = [x - s.w / 2, y - s.h, x + s.w / 2, y + 5];
    if (noteFree(r) && !taken.some(t => noteHit(r, t, 1))) { taken.push(r); s.from = s.from || now; p.bub.style.opacity = Math.min(1, (now - s.at) / 160, (s.end - now) / 400).toFixed(2); p.bub.style.setProperty('--tip', (X - x).toFixed(0) + 'px'); p.bub.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,-100%)'; return; }
  }
  if (p.bub) p.bub.style.display = 'none'; if (!s.line) { s.line = true; if (!s.from || now - s.from < 1500) sayLine(p.name + ': ' + s.text); }   // (seen for long enough to be read: not said again)
}
// a short line for a few seconds: one's own low at the left, what others say in the column of notices. A few at a time, each goes when its time is over
function sayLine(text, own) {
  if (IMM.on) return; const L = $(own ? 'sayOwn' : 'sayLines'), d = document.createElement('div'); d.textContent = text; L.appendChild(d); while (L.children.length > 3) L.firstChild.remove(); notesLay(); setTimeout(() => { d.classList.add('out'); setTimeout(() => { d.remove(); notesLay(); }, 450); }, own ? 3800 : 4600);
}
function sayFrame() { // is there anybody to say it to?
  const on = MP.state === 'on' || [...MP.players.values()].some(p => p.fake); if (on !== SAY.on) { SAY.on = on; $('sayB').classList.toggle('hidden', !on); }
}
function sayOpen() { // the button, T, or T again
  if (!LOB.on || LOB.leaving) return; if (navStack[navStack.length - 1] === 'saySheet') { closeAll(); return; } if (sheetOpen()) return; if (!SAY.on) { toast(mpUrl() ? 'Nobody can hear you: you are on your own here.' : 'Here you are on your own. Others are in the lobby of the public page.', 3000); return; }
  SAY.look = input.mouseLook; openSheet('saySheet');
}
function sayPick(kind, n) { if (sayLeft() > 0) return; closeAll(); if (SAY.look) { SAY.look = false; startMouseLook(); } sayGo(kind, n); }
const sayActs = () => [['Wave', () => { sayGo('g', 0); }], ['Say something', () => sayOpen()]].slice(0, SAY.on ? 2 : 0);
// ---------- hiding somebody: on this page only, as long as it is open. Nobody is told ----------
function sayHide(id, on) { const H = MP.hide || (MP.hide = new Set()); if (on) H.add(id); else H.delete(id); for (const p of MP.players.values()) if (p.id === id) { p.hidden = on; if (on) { p.say = p.ges = null; toast(p.name + ' is hidden from you. The sign at the top lists who is here.', 3500); } } sayList(); }
function sayList() { // who is here, in the panel of lobby-mp.js
  const L = $('mpList'), P = [...MP.players.values()].filter(p => !p.away || p.hidden); L.textContent = ''; for (const p of P) { const r = document.createElement('div'), i = document.createElement('i'), n = document.createElement('span'), b = document.createElement('button'); r.className = 'mpRow'; i.style.background = mpColour(p.slot); n.textContent = p.name; b.type = 'button'; b.textContent = p.hidden ? 'Show' : 'Hide this player'; b.setAttribute('aria-label', (p.hidden ? 'Show ' : 'Hide ') + p.name); b.onclick = () => sayHide(p.id, !p.hidden); r.append(i, n, b); L.appendChild(r); }
}
{
  const ico = d => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>', B = lobEl('button', 'sayB', '<svg class="ring" viewBox="0 0 54 54" aria-hidden="true"><circle cx="27" cy="27" r="25"/></svg>' + ico('<path d="M4 5.5h16v10.5h-8.5L7 20v-4H4z"/><path d="M8 9.5h8M8 12.5h5"/>'), 'hidden'); B.setAttribute('aria-label', 'Say something'); document.body.appendChild(B); B.onclick = sayOpen;
  for (const id of ['sayLines', 'sayOwn']) document.body.appendChild(Object.assign(lobEl('div', id), { ariaLive: 'polite' })); const s = document.createElement('section'); s.id = 'saySheet'; s.className = 'sheet half hidden'; s.setAttribute('aria-label', 'Say something'); let k = 0; const key = () => ++k < 10 ? '<kbd>' + k + '</kbd>' : '';
  const G = [['Wave', '<path d="M7.5 12.5 6 9.4a1.3 1.3 0 0 1 2.3-1.1l1.6 3M9.900 11.3 8.300 6.500a1.300 1.300 0 0 1 2.500-.8l1.500 4.600M12.300 10.300l-.5-5a1.300 1.300 0 0 1 2.600-.2l.6 5.200 1.600-2.300a1.300 1.300 0 0 1 2.200 1.400c-1.500 2.700-1.700 4-2.300 6.300-.7 2.800-2.600 4.100-4.800 4.100-2.600 0-4-1.200-4.900-3.200L7.500 12.500"/><path d="M4 6.500C4.500 5 5.300 4 6.300 3.200M20 16.500c-.4 1.400-1.100 2.500-2 3.300"/>'], ['Point', '<path d="M3 13.500h11.500M10 9.300l4.500 4.200-4.500 4.200"/><circle cx="19" cy="13.500" r="2"/>'], ['Nod', '<circle cx="12" cy="8.500" r="4.700"/><path d="M12 15.500v5M9.500 18.300l2.500 2.500 2.500-2.500"/>']];
  s.innerHTML = '<div class="sh-head"><h2>Say something</h2><button type="button" data-close aria-label="Close"><svg class="i"><use href="#i-close"/></svg></button></div><div class="sh-body"><div class="sayG">' + G.map((g, i) => '<button type="button" data-say="g' + i + '">' + ico(g[1]) + g[0] + key() + '</button>').join('') + '</div><div class="sayF">' + SAYS.map((f, i) => '<button type="button" data-say="f' + i + '">' + esc(f[0]) + key() + '</button>').join('') + '</div></div>'; document.body.appendChild(s);
  s.querySelector('[data-close]').onclick = () => closeAll(); s.querySelectorAll('[data-say]').forEach(b => b.onclick = () => sayPick(b.dataset.say[0], +b.dataset.say.slice(1)));
  window.addEventListener('keydown', e => { if (navStack[navStack.length - 1] !== 'saySheet' || e.repeat || !/^[1-9]$/.test(e.key)) return; const b = s.querySelectorAll('[data-say]')[+e.key - 1]; if (b) b.click(); });
}
