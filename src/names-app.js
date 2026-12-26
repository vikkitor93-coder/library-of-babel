// =====================================================================
// A name of his own for a book: "Give it a name" under More in the open book, and the list "My names" in Your profile.
// The store keeps only the code a name stands for (servers/share). The secret that lets a name be changed is made here,
// kept with the player's things ('myNames', so it is in the profile file) and sent only with a change of that name.
// The rules for names, and opening one: share.js, share-app.js.
// =====================================================================
const NM = { book: null, pick: '', free: '', turn: 0, timer: 0, busy: false, asked: new Map() };
const NM_SURE = 70000;   // the store may show old things for a minute: only after that is "not yours" believed
const nmList = () => { const l = LS.get('myNames', []); return Array.isArray(l) ? l.filter(e => e && typeof e.name === 'string' && typeof e.secret === 'string') : []; };
const nmFind = name => nmList().find(e => e.name === name);
const nmKeep = e => { const l = nmList(), i = l.findIndex(x => x.name === e.name); if (i < 0) l.push(e); else l[i] = e; if (!LS.set('myNames', l)) toast('This device has no room to keep the name. Save your profile to a file.', 5000); };
const nmDrop = name => LS.set('myNames', nmList().filter(e => e.name !== name));
const nmUp = () => !!BabelShare.store && shareStoreUp();
const nmSecret = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
const nmLink = name => { const at = shareBase(); return at ? at + '#name=' + name : ''; };
const nmSend = (name, body) => BabelShare.store.nameSend(name, body);
const NM_AWAY = 'Names cannot be reached now.';
function nmWhy(e) {
  return { taken: 'That name is taken. Try another.', not_yours: 'This device cannot change that name. If you have just taken it, wait a minute and try again.',
    slow_down: 'Too many tries from here. Try again later.', full: 'No more names can be taken or changed today. Try tomorrow.' }[e && e.store] || NM_AWAY + ' Try again in a moment.';
}
const NM_NOT = { short: 'too short: 3 letters or more', long: 'too long: ' + BabelShare.NAME_MAX + ' letters at most', shape: 'use letters, digits and hyphens', digits: 'needs a letter, so that it is not read as a number', code: 'reads as a share code: change or add a letter', reserved: 'taken' };

// ---------- the sheet ----------
$('finder').insertAdjacentHTML('beforebegin', '<section id="nameSheet" class="sheet hidden" aria-label="Names for books"><div class="sh-head"><button type="button" data-back class="hidden" aria-label="Back"><svg class="i"><use href="#i-back"/></svg>Back</button><h2 id="nmHead">Give it a name</h2><button type="button" data-close aria-label="Close"><svg class="i"><use href="#i-close"/></svg></button></div><div class="sh-body">'
  + '<div class="card" id="nmBook"><p style="margin-top:0">Anyone who types the name can open this book.</p>'
  + '<label class="f">Name<input id="nmIn" maxlength="60" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="my-novel"></label><p id="nmState" role="status"></p>'
  + '<button type="button" class="pri nm-wide" id="nmTake">Take this name</button>'
  + '<div id="nmDone" class="hidden"><p id="nmNow"></p><div class="row"><button type="button" class="pri" id="nmCopyName">Copy name</button><button type="button" class="pri" id="nmCopyLink">Copy link</button></div></div>'
  + '<div id="nmCodeRow" class="hidden"><p class="small">Its code, which works without a name:<br><b id="nmCode"></b></p><button type="button" class="nm-wide" id="nmCopyCode">Copy code</button></div></div>'
  + '<div class="card"><div class="big">My names</div><p id="nmMsg" role="status"></p><div id="nmRows"></div><p class="small">Only this device can change them. Your profile file takes that right along, so keep it to yourself.</p></div></div></section>');
document.head.insertAdjacentHTML('beforeend', '<style>#nameSheet .nm-wide{display:block;width:100%;min-height:48px;margin-top:9px}#nameSheet input{width:100%;font-size:18px}#nameSheet .row{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}#nameSheet .row button{flex:1 1 120px;min-height:48px}'
  + '#nmState,#nmNow,#nmMsg{font:500 17px/1.35 var(--cond);overflow-wrap:anywhere;margin:8px 0 0}#nmState:empty,#nmMsg:empty{display:none}#nmState[data-s=free]{color:#3c6a2a}#nmState[data-s=no]{color:var(--ox)}#nmCode{overflow-wrap:anywhere;font:400 15px/1.5 var(--mono)}'
  + '.nm-one{border-top:1px solid rgba(150,120,70,.35);padding:10px 0 4px}.nm-one:first-child{border-top:0;padding-top:0}.nm-one b{font:500 19px/1.3 var(--cond);overflow-wrap:anywhere}.nm-one span{display:block;font-size:14px;color:var(--mute)}'
  + '#nameSheet button.pri,#bNames{background:linear-gradient(180deg,rgba(255,255,255,.22),rgba(255,255,255,.04) 30%,rgba(0,0,0,.16)),#8f5145;border-color:#6b3930;color:#fdf6e6}#nameSheet button.pri:disabled{opacity:.45}#bNames{display:block;width:100%;min-height:48px;margin-top:9px}</style>');
$('nameSheet').querySelector('[data-back]').onclick = () => goBack(); $('nameSheet').querySelector('[data-close]').onclick = () => closeAll();

const nmState = (text, s) => { $('nmState').textContent = text; $('nmState').dataset.s = s || ''; };
function nmTakeBtn(on, label) { $('nmTake').disabled = !on; $('nmTake').textContent = label || 'Take this name'; }
// while he types: can the name be had?
function nmTyped() {
  clearTimeout(NM.timer); const turn = ++NM.turn, raw = $('nmIn').value, name = BabelShare.nameFold(raw); NM.free = '';
  nmTakeBtn(false); $('nmDone').classList.add('hidden'); $('nmTake').classList.remove('hidden');
  if (!nmUp()) { nmState(NM_AWAY + ' The code still works.', 'no'); return; }
  if (!raw.trim()) { nmState(''); return; }
  const why = BabelShare.nameProblem(name), say = (t, s) => nmState((name || raw) + ': ' + t, s);
  if (why) { say(NM_NOT[why], 'no'); return; }
  const mine = nmFind(name);
  if (mine && mine.st !== 'lost') { if (mine.code === NM.book.code) nmDone(mine); else { NM.free = name; say('yours already, on another book', 'free'); nmTakeBtn(true, 'Point it to this book'); } return; }
  say('looking\u2026');
  NM.timer = setTimeout(async () => {
    let r; try { r = await BabelShare.store.name(name); } catch (e) { if (turn === NM.turn) nmState((e.store === 'slow_down' ? 'Too many tries from here.' : NM_AWAY) + ' The code still works.', 'no'); return; }
    if (turn !== NM.turn) return;
    if (r.free) { NM.free = name; say('free', 'free'); nmTakeBtn(true); } else say('taken', 'no');
  }, 450);
}
$('nmIn').oninput = nmTyped; $('nmIn').onkeydown = e => { if (e.key === 'Enter' && !$('nmTake').disabled) $('nmTake').click(); };
function nmDone(e) {
  nmState(''); $('nmTake').classList.add('hidden'); $('nmDone').classList.remove('hidden');
  $('nmNow').textContent = e.st === 'waiting' ? e.name + ' is yours. It will open this book once the owner of the library has approved it.' : e.name + ' leads to this book.';
  $('nmCopyName').onclick = () => copyText(e.name, 'Name'); $('nmCopyLink').onclick = () => copyText(nmLink(e.name), 'Link');
  $('nmCopyLink').classList.toggle('hidden', !nmLink(e.name));
}
// the code of the open book; a long text goes into the store only now, when a name is really taken
async function nmCode() {
  const k = NM.book; if (k.code) return k.code; const p = k.plan;
  if (p.own && !await ask({ head: 'Put this text online?', text: 'This text is only on this device. To give it a name, all of it is put online, where anyone with the name or the link can read it.', yes: 'Put it online', no: 'Keep it here' })) return '';
  let line; try { line = await withWork('Putting it in the online store\u2026', () => shareStore(p), 90000); } catch (e) { if (e.cancelled || !p.spare) throw e; line = p.spare; }
  return k.code = BabelShare.clean(line);
}
$('nmTake').onclick = async () => {
  const name = NM.free; if (!name || NM.busy) return; NM.busy = true; nmTakeBtn(false, $('nmTake').textContent);
  let code = '';
  try { code = await nmCode(); } catch (e) { if (!e.cancelled) nmState(e.message, 'no'); }
  try {
    if (!code) { nmTakeBtn(true); return; }
    const old = nmFind(name), mine = old && old.st !== 'lost';
    // the secret is kept before it is sent: an answer that gets lost must not lose the name
    const e = mine ? old : { name, secret: nmSecret(), code, at: Date.now(), st: 'unsure' }; if (!mine) nmKeep(e);
    let r;
    try { r = await nmSend(mine ? name : '', mine ? { do: 'point', secret: e.secret, code } : { name, code, secret: e.secret }); }
    catch (x) {
      if (!mine && x.store !== 'offline' && x.store !== 'busy') nmDrop(name);
      if (mine && x.store === 'not_yours' && Date.now() - old.at > NM_SURE) nmKeep(Object.assign(old, { st: 'lost' }));
      nmState(name + ': ' + nmWhy(x), 'no'); nmRows(); return;
    }
    Object.assign(e, { code, st: r.status === 'waiting' ? 'waiting' : 'ok' }); if (!mine) e.at = Date.now(); nmKeep(e);
    NM.pick = ''; $('nmIn').value = name; nmDone(e); nmRows();
    if (!mine) setTimeout(() => nmCheck(name, true), NM_SURE + 5000);   // two may have taken it in the same minute
  } finally { NM.busy = false; }
};
// whose is it now? say: tell him if it is lost
async function nmCheck(name, say) {
  const e = nmFind(name); if (!e || e.st === 'lost' || !nmUp()) return;
  let r; try { r = await nmSend(name, { do: 'mine', secret: e.secret }); } catch (x) { return; }
  const now = nmFind(name); if (!now || now.secret !== e.secret) return;
  if (r.mine) nmKeep(Object.assign(now, { code: BabelShare.clean(r.code || now.code), st: r.status === 'waiting' ? 'waiting' : 'ok' }));
  else if (Date.now() - now.at > NM_SURE) {
    if (now.st === 'unsure') nmDrop(name); else { nmKeep(Object.assign(now, { st: 'lost' })); if (say) toast('The name ' + name + ' is not yours: somebody took it at the same moment, or it was removed. Choose another.', 7000); }
  } else return;
  if (!$('nameSheet').classList.contains('hidden')) nmRows();
}
const NM_ST = { waiting: 'waits for the owner of the library', unsure: 'not confirmed yet', lost: 'not yours any more: taken by somebody else at the same moment, or removed' };
function nmRows() {
  const box = $('nmRows'); box.innerHTML = ''; const list = nmList();
  if (!list.length) { box.innerHTML = '<p class="small">None yet. Open a book, then More, then Give it a name.</p>'; return; }
  for (const e of list.slice().sort((a, b) => b.at - a.at)) {
    const one = document.createElement('div'); one.className = 'nm-one'; one.dataset.name = e.name;
    const here = NM.book && NM.book.code === e.code;
    one.innerHTML = '<b></b><span></span><div class="row"></div>'; one.children[0].textContent = e.name; one.children[1].textContent = NM_ST[e.st] || (here ? 'leads to the book you have open' : '');
    const add = (act, label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.act = act; b.textContent = label; b.onclick = fn; one.children[2].appendChild(b); };
    if (e.st === 'lost') add('drop', 'Take it off the list', () => { nmDrop(e.name); nmRows(); });
    else {
      add('copy', 'Copy name', () => copyText(e.name, 'Name'));
      if (nmLink(e.name)) add('link', 'Copy link', () => copyText(nmLink(e.name), 'Link'));
      if (nmUp()) {
        add('rename', 'Rename', () => nmRename(e.name));
        if (!NM.book) add('point', 'Point to another book', () => { NM.pick = e.name; closeAll(); toast('Now open the book for ' + e.name + ', then More, then Give it a name.', 6000); });
        else if (!here) add('point', 'Use for this book', () => { $('nmIn').value = e.name; nmTyped(); $('nmTake').click(); });
        add('delete', 'Delete', () => nmDelete(e.name));
      }
    }
    box.appendChild(one);
  }
}
const nmMsg = t => { $('nmMsg').textContent = t; if (t) $('nmMsg').scrollIntoView({ block: 'nearest' }); };
async function nmRename(name) {
  const typed = await ask({ head: 'Rename ' + name, text: 'The old name stops working.', value: name, yes: 'Rename' }); if (!typed) return;
  const to = BabelShare.nameFold(typed), why = BabelShare.nameProblem(to); if (to === name) return;
  if (why) { nmMsg((to || typed) + ': ' + NM_NOT[why]); return; }
  if (nmFind(to) && nmFind(to).st !== 'lost') { nmMsg(to + ' is one of your names already.'); return; }
  const e = nmFind(name); if (!e || NM.busy) return; NM.busy = true; nmMsg('');
  try {
    const r = await nmSend(name, { do: 'rename', secret: e.secret, to });
    nmDrop(name); nmKeep({ name: to, secret: e.secret, code: e.code, at: Date.now(), st: r.status === 'waiting' ? 'waiting' : 'ok' });
    nmMsg(name + ' is now ' + to + '.'); setTimeout(() => nmCheck(to, true), NM_SURE + 5000);
    if (NM.book && $('nmIn').value) { $('nmIn').value = ''; nmTyped(); }
  } catch (x) { nmMsg(to + ': ' + nmWhy(x)); } finally { NM.busy = false; }
  nmRows();
}
async function nmDelete(name) {
  if (!await ask({ head: 'Delete ' + name + '?', text: 'Nobody can open the book by this name after that, and somebody else may take the name.', yes: 'Delete it', no: 'Keep it' })) return;
  const e = nmFind(name); if (!e || NM.busy) return; NM.busy = true; nmMsg('');
  try { await nmSend(name, { do: 'delete', secret: e.secret }); nmDrop(name); nmMsg(name + ' is deleted.'); if (NM.book) { $('nmIn').value = ''; nmTyped(); } }
  catch (x) { nmMsg(name + ': ' + nmWhy(x)); if (x.store === 'not_yours') nmCheck(name); } finally { NM.busy = false; }
  nmRows();
}
function nmShow() {
  openSheet('nameSheet'); $('nameSheet').querySelector('.sh-body').scrollTop = 0; nmMsg(''); nmRows();
  // ask after each, not more often than every few minutes
  for (const e of nmList().slice(-20)) if (e.st !== 'lost' && !(Date.now() - NM.asked.get(e.name) < 180000)) { NM.asked.set(e.name, Date.now()); nmCheck(e.name); }
}
// the open book: what it takes to hand it on is worked out first, so that a book that cannot be shared says so at once
async function nmOpen(b) {
  if (b.given) { toast(GIVEN, 4000); return; }
  let plan;
  try { plan = await withWork('Making the line\u2026', () => sharePlan(b), 60000); }
  catch (e) { if (e.cancelled) return; if (e.why || e.store) await shareCannot(b, e.why || e.message); else toast('It could not be shared: ' + e.message, 4000); return; }
  NM.book = { plan, code: plan.code ? BabelShare.clean(plan.code) : '' };
  $('nmHead').textContent = 'Give it a name'; $('nmBook').classList.remove('hidden'); $('nmIn').value = NM.pick; $('nmIn').disabled = !nmUp();
  $('nmCodeRow').classList.toggle('hidden', !plan.code); $('nmCode').textContent = plan.code || ''; $('nmCopyCode').onclick = () => copyText(plan.code, 'Code');
  nmShow(); nmTyped();
}
{
  let busy = false; $('mName').onclick = async () => { const b = st.book; if (!b || busy) return; busy = true; goBack(); try { await nmOpen(b); } finally { busy = false; } };
  $('pfLook').closest('.card').insertAdjacentHTML('afterend', '<div class="card"><div class="big">Names for books</div><p class="small" style="margin-top:0">The names you have given books.</p><button type="button" id="bNames">My names</button></div>');
  $('bNames').onclick = () => { NM.book = null; $('nmHead').textContent = 'My names'; $('nmBook').classList.add('hidden'); nmShow(); };
}
