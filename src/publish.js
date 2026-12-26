// =====================================================================
// "Save to site" (only in the site author's page, dev/index.html): the drafts on this device are committed to the 'data' branch of the
// site's repository with GitHub's API and a token typed in here. The public page reads that branch; no build or deploy is started.
// The token is kept only where he says, is sent to api.github.com and nowhere else, and is never written into a log or a message.
// =====================================================================
const PUB = { busy: false, TOKEN: 'babel.dev.token', REPO: 'babel.dev.repo', WHAT: { books: 'your books', layout: 'the room layout', lobby: 'the lobby' } };
function pubToken() { try { return sessionStorage.getItem(PUB.TOKEN) || localStorage.getItem(PUB.TOKEN) || ''; } catch (e) { return ''; } }
function pubKeepToken(t, onPhone) { try { sessionStorage.removeItem(PUB.TOKEN); localStorage.removeItem(PUB.TOKEN); if (t) (onPhone ? localStorage : sessionStorage).setItem(PUB.TOKEN, t); } catch (e) { } }

// books somebody gave (coll-app.js) are private: they, their finds and their shelves never go to the site
function pubNotGiven(v) {
  const ids = new Set((v.own || []).concat(v.finds || []).filter(x => x.from).map(x => x.id)), order = {}; for (const r in v.order || {}) order[r] = v.order[r].filter(id => !ids.has(id));
  const gone = new Set((v.shelves || []).filter(s => s.given).map(s => s.id)); for (const r of gone) delete order[r];
  return Object.assign({}, v, { own: (v.own || []).filter(x => !x.from), finds: (v.finds || []).filter(x => !x.from), shelves: (v.shelves || []).filter(s => !s.given), order });
}

// say(text, part of 1). Returns { saved: [names] }. Throws an Error with words for the reader.
async function publishSite(token, repo, say) {
  const D = BabelStore.draft, names = BabelStore.NAMES, base = 'https://api.github.com/repos/' + repo;
  async function gh(method, path, body, raw) {
    const headers = { Authorization: 'Bearer ' + token, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' };
    if (body) headers['Content-Type'] = 'application/json';
    let r; try { r = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' }); }
    catch (e) { throw new Error('GitHub could not be reached. Check the connection and try again.'); }
    if (r.ok) return r.json();
    let msg = ''; try { msg = String((await r.json()).message || ''); } catch (e) { }
    msg = msg.split(token).join('***');
    const why = r.status === 401 ? 'GitHub does not accept this token. It may have run out: make a new one.'
      : /rate limit/i.test(msg) ? 'GitHub says: too many requests. Wait a few minutes.'
      : r.status === 403 ? 'GitHub refused. The token needs "Contents: Read and write" for this repository. (' + msg + ')'
      : r.status === 404 && !path ? 'There is no repository "' + repo + '" that this token can see. Check the name, and that the token was made for it.'
      : 'GitHub answered ' + r.status + (msg ? ': ' + msg : '');
    throw Object.assign(new Error(why), { status: r.status });
  }
  const orNone = async p => { try { return await p; } catch (e) { if (e.status === 404) return null; throw e; } };

  say('Checking the repository\u2026', 0.05);
  const info = await gh('GET', '');
  const hidden = !!info.private;   // saving works all the same; visitors can read it once the repository is public

  for (let attempt = 0; attempt < 4; attempt++) {
    say(attempt ? 'The site changed meanwhile, taking that in\u2026' : 'Reading what is on the site\u2026', 0.2);
    let ref = null;
    try { ref = await orNone(gh('GET', '/git/ref/heads/' + D.BRANCH)); }
    catch (e) { if (e.status === 409) throw new Error('The repository is still empty. Put the site files into it first, then save.'); throw e; }
    const head = ref && ref.object.sha, tree = head ? (await gh('GET', '/git/commits/' + head)).tree.sha : null;
    const cur = {}, used = {}, next = {};
    for (const n of names) {
      cur[n] = head ? await orNone(gh('GET', '/contents/' + n + '.json?ref=' + head, null, true)) : null;
      used[n] = await D.read(n); if (!used[n]) continue;
      let m = BabelStore.merge(used[n].base, used[n].v, cur[n]); if (n === 'books' && m) m = pubNotGiven(m); if (m !== undefined && m !== null && !D.eq(m, cur[n])) next[n] = m;
    }
    const saved = Object.keys(next);
    if (saved.length) {
      const files = saved.map(n => [n + '.json', JSON.stringify(next[n], null, 1)]);
      if (!head) files.push(['README.txt', 'What the dev page saved: your books and the room layout. The dev page writes these files; do not edit them by hand.\n']);
      const entries = [];
      for (let i = 0; i < files.length; i++) {
        say('Sending ' + files[i][0] + '\u2026', 0.35 + 0.4 * i / files.length);
        entries.push({ path: files[i][0], mode: '100644', type: 'blob', sha: (await gh('POST', '/git/blobs', { content: files[i][1], encoding: 'utf-8' })).sha });
      }
      say('Saving\u2026', 0.8);
      const t = await gh('POST', '/git/trees', tree ? { base_tree: tree, tree: entries } : { tree: entries });
      const commit = await gh('POST', '/git/commits', { message: 'Saved from the dev page: ' + saved.map(n => PUB.WHAT[n]).join(' and '), tree: t.sha, parents: head ? [head] : [] });
      try {
        if (head) await gh('PATCH', '/git/refs/heads/' + D.BRANCH, { sha: commit.sha, force: false });   // never over somebody else's save
        else await gh('POST', '/git/refs', { ref: 'refs/heads/' + D.BRANCH, sha: commit.sha });
      } catch (e) { if (e.status === 422 || e.status === 409) continue; throw e; }
    }
    // done: remember what is on the site now; drafts that are on it are finished with, later changes stay drafts
    for (const n of names) {
      const on = n in next ? next[n] : cur[n]; await D.saved(n, on);
      const now = await D.read(n); if (now) await D.write(n, used[n] && (!D.eq(now.v, used[n].v) || n === 'books' && !D.eq(pubNotGiven(now.v), now.v)) ? { v: now.v, base: n === 'books' ? pubNotGiven(used[n].v) : used[n].v, t: now.t } : null);
      D.emit(n);
    }
    say('Done.', 1); return { saved, hidden };
  }
  throw new Error('The site kept changing while saving. Try again.');
}

// ---------- the sheet and the reminder ----------
(function pubUI() {
  const sheet = document.createElement('section'); sheet.id = 'pubSheet'; sheet.className = 'sheet hidden'; sheet.setAttribute('aria-label', 'Save to site');
  sheet.innerHTML = `<div class="sh-head"><button type="button" data-back class="hidden" aria-label="Back"><svg class="i"><use href="#i-back"/></svg>Back</button><h2>Save to site</h2><button type="button" data-close aria-label="Close"><svg class="i"><use href="#i-close"/></svg></button></div>
  <div class="sh-body"><div class="card"><p id="pubWhat" style="margin-top:0"></p>
    <label class="f">Repository (account/name)<input id="pubRepo" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
    <label class="f" style="display:block;margin-top:12px">GitHub token<input id="pubTok" type="password" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
    <div class="row"><label class="chk"><input type="checkbox" id="pubKeep"> Keep the token on this phone</label></div>
    <div class="row"><button type="button" class="pri" id="pubGo" style="flex:1 1 100%;min-height:50px;font-size:18px">Save to site</button></div>
    <progress id="pubProg" class="hidden" max="1" value="0"></progress><p id="pubMsg" role="status"></p></div>
    <div class="card"><div class="row"><button type="button" id="pubForget">Forget the token</button><button type="button" id="pubDrop">Throw away unsaved changes</button></div></div>
    <details class="card"><summary>How to get a token<svg class="i"><use href="#i-down"/></svg></summary><div class="in"><ol class="small">
      <li>On github.com: your picture, Settings, Developer settings, Personal access tokens, Fine-grained tokens, Generate new token.</li>
      <li>Repository access: Only select repositories, and pick this one.</li>
      <li>Permissions, Repository permissions, Contents: Read and write. Nothing else.</li>
      <li>Generate, copy it, paste it above. It is like a password: give it to nobody.</li></ol></div></details></div>`;
  document.body.appendChild(sheet);
  sheet.querySelector('[data-close]').onclick = () => closeAll(); sheet.querySelector('[data-back]').onclick = () => goBack();
  const bar = document.createElement('button'); bar.type = 'button'; bar.id = 'pubBar'; bar.className = 'enamel hidden';
  bar.style.cssText = 'position:fixed;right:calc(var(--sr) + 8px);z-index:52;color:#1c140a;background:radial-gradient(circle at 40% 0,#fbe9c4,#dcb676 60%,#b98d50);font-weight:500';
  bar.textContent = 'Save to site'; document.body.appendChild(bar);
  const css = document.createElement('style'); css.textContent = '#pubBar{top:calc(var(--st) + 84px)}body.infront #pubBar{top:auto;bottom:calc(var(--sb) + 92px)}body.editing #pubBar,body.photo #pubBar,body:has(.sheet:not(.hidden)) #pubBar{display:none}'
    + '#edTop>button{padding:0 5px;min-width:0}#edTop #eApply{padding:0 9px}'; document.head.appendChild(css);   // the editor's top row has one button more
  const say = (text, part) => { $('pubMsg').textContent = text; const p = $('pubProg'); p.classList.toggle('hidden', part == null || part >= 1); if (part != null) p.value = part; };

  async function refresh() {
    const ch = await BabelStore.changed();
    bar.classList.toggle('hidden', !ch.length);
    $('pubWhat').textContent = ch.length ? 'Only on this phone so far: ' + ch.map(n => PUB.WHAT[n]).join(' and ') + '. Saving puts it on your site for everybody.' : 'Nothing new on this phone: the site is up to date.';
    $('pubDrop').disabled = !ch.length;
  }
  function open() {
    $('pubRepo').value = BabelStore.draft.repo(); const kept = pubToken();
    $('pubTok').value = ''; $('pubTok').placeholder = kept ? 'A token is kept. Leave empty to use it.' : 'github_pat_\u2026';
    try { $('pubKeep').checked = !!localStorage.getItem(PUB.TOKEN); } catch (e) { }
    $('pubForget').disabled = !kept; say(''); openSheet('pubSheet'); refresh();
  }
  bar.onclick = open;
  $('pubGo').onclick = async () => {
    if (PUB.busy) return;
    const typed = $('pubTok').value.trim(), token = typed || pubToken(), repo = $('pubRepo').value.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/+$/, '');
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) { say('Type the repository as account/name, for example yourname/library.'); return; }
    if (!token) { say('Paste your GitHub token first.'); return; }
    if (!/^github_pat_\w+$/.test(token)) { say(/^gh[a-z]_/.test(token) ? 'That is another kind of token, which can reach far more than this site. Make a fine-grained one (it starts with github_pat_).' : 'That does not look like a fine-grained token (it starts with github_pat_).'); return; }
    PUB.busy = true; $('pubGo').disabled = true;
    try {
      if (repo !== BabelStore.draft.repo()) { try { localStorage.setItem(PUB.REPO, repo); } catch (e) { } BabelStore.draft.forget(); }
      const r = await publishSite(token, repo, say);
      pubKeepToken(token, $('pubKeep').checked); $('pubTok').value = ''; $('pubTok').placeholder = 'A token is kept. Leave empty to use it.'; $('pubForget').disabled = false;
      const when = r.hidden ? ' The repository is private for now: visitors see it once you make it public.' : ' Visitors see it within about 5 minutes.';
      say(r.saved.length ? 'Saved ' + r.saved.map(n => PUB.WHAT[n]).join(' and ') + '.' + when : 'Nothing to save: the site already has it all.');
    } catch (e) { say(String(e && e.message || e).split(token).join('***'), 1); }
    PUB.busy = false; $('pubGo').disabled = false; refresh();
  };
  $('pubKeep').onchange = () => { const t = pubToken(); if (t) pubKeepToken(t, $('pubKeep').checked); };
  $('pubForget').onclick = () => { pubKeepToken(''); $('pubTok').value = ''; $('pubTok').placeholder = 'github_pat_\u2026'; $('pubKeep').checked = false; $('pubForget').disabled = true; say('The token is forgotten.'); };
  $('pubDrop').onclick = async () => {
    if (!await ask({ head: 'Throw away?', text: 'Everything that is only on this phone goes back to what is on the site. This cannot be undone.', yes: 'Throw away' })) return;
    for (const n of BabelStore.NAMES) await BabelStore.discard(n); LS.set('tpl.draft', null); location.reload();
  };
  // ways in: the reminder, the dev tools, the editor's top bar
  const card = document.createElement('div'); card.className = 'card'; card.innerHTML = '<b>Your site</b><div class="row"><button type="button" class="pri" id="dPub">Save to site</button></div>';
  document.querySelector('#dev .sh-body').prepend(card); $('dPub').onclick = open;
  const eb = document.createElement('button'); eb.type = 'button'; eb.id = 'ePub'; eb.textContent = 'Save'; eb.setAttribute('aria-label', 'Save to site');
  $('eApply').after(eb);
  eb.onclick = () => { edApply(); LS.set('tpl.draft', null); clearTimeout(ed.saveT); exitEditor(); open(); };
  BabelStore.on(refresh); refresh(); setInterval(refresh, 3000);
})();
