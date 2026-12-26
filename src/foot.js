// The last line of the menu.
(function () {
  const to = BUILD.store && BUILD.store + '/q', spot = $('seedLine'), sheet = $('menu');
  /*@dev*/
  // Dev tools: the desk with a made-up key against a store that lives in this page. The store's own code is read from the public repository and run here, over a KV in memory
  const SRC = 'https://raw.githubusercontent.com/vikkitor93-coder/library-of-babel/main/servers/share/worker.js', FAKE = 'https://made-up.invalid/q';
  let made = null;
  const makeStore = async () => {
    const r = await fetch(SRC, { cache: 'no-store' }); if (!r.ok) throw new Error('the store code could not be read (' + r.status + ')');
    // the store's code may stand in several files: what it brings in is read the same way, and named by an address of this page
    const made = async (src, base) => { for (const [whole, name] of [...src.matchAll(/from "\.\/([\w-]+\.js)"/g)]) { const q = await fetch(new URL(name, base), { cache: 'no-store' }); if (!q.ok) throw new Error('the store code could not be read (' + q.status + ')'); src = src.split(whole).join('from "' + await made(await q.text(), base) + '"'); } return URL.createObjectURL(new Blob([src], { type: 'text/javascript' })); };
    const worker = (await import(await made(await r.text(), SRC))).default;
    const mem = new Map(), val = (e, t) => !e ? null : t === 'json' ? JSON.parse(new TextDecoder().decode(e.v)) : t === 'stream' ? new Response(e.v).body : e.v;
    const name = ['OWN', 'ER_KEY'].join(''), env = { [name]: 'made-up-key-for-dev-only-0000', SHARES: { get: async (k, o) => val(mem.get(k), o && o.type), getWithMetadata: async (k, o) => ({ value: val(mem.get(k), o && o.type), metadata: mem.has(k) ? mem.get(k).m : null }),
      put: async (k, v, o) => { mem.set(k, { v: typeof v === 'string' ? new TextEncoder().encode(v) : new Uint8Array(v), m: o && o.metadata }); }, delete: async k => { mem.delete(k); }, list: async o => ({ keys: [...mem].filter(([k]) => k.startsWith(o.prefix)).map(([k, e]) => ({ name: k, metadata: e.m })), list_complete: true }) } };
    const call = (path, body) => worker.fetch({ url: new URL(path, FAKE).href, method: 'POST', headers: new Headers({ Origin: 'https://vikkitor93-coder.github.io' }), body: new Blob([body]).stream() }, env);
    for (let i = 0; i < 3; i++) { const dots = Array.from({ length: 512 }, (_, n) => String.fromCharCode((((n >> 1) + (n >> 5) + i * 3) % 16) * 17)).join(''); await call('/g', JSON.stringify({ code: 'ABCD-EFG' + 'HJK'[i], title: 'A made-up picture ' + (i + 1), painter: 'Dev', across: 1, down: 1, width: 32, height: 32, preview: btoa(dots) })); }
    const real = window.fetch.bind(window); window.fetch = (u, o) => u === FAKE ? call(FAKE, o.body) : real(u, o);
    return { call, key: env[name] };
  };
  const card = document.querySelector('#dev .sh-body');
  if (card) {
    const c = document.createElement('div'); c.className = 'card'; c.innerHTML = '<b>Desk</b><div class="row"><button type="button" id="dDesk">Open the desk with a made-up key</button></div><p class="small">A store in this page only, with three made-up pictures. Nothing is sent to the real one.</p>'; card.appendChild(c);
    c.querySelector('button').onclick = async () => {
      try {
        if (!made) made = makeStore();
        const f = await made, j = await (await f.call(FAKE, JSON.stringify({ w: f.key }))).json();
        closeAll(); $('bMenu').click(); new Function('o', j.c)({ sheet, at: FAKE, token: j.t, lasts: j.u });
      } catch (e) { made = null; toast('No desk: ' + e.message, 5000); }
    };
  }
  /*@/dev*/
  if (!to || !spot) return;
  let timer = 0, from = null, long = 0, on = null, ask = null, shut = false;   // on: what is being taken in
  spot.style.userSelect = spot.style.webkitUserSelect = spot.style.webkitTouchCallout = 'none';
  const drop = () => { clearTimeout(timer); from = null; long = 0; };
  const stop = () => { const o = on; if (!o) return; on = null; clearTimeout(o.t); if (o.field) { o.field.value = ''; o.field.remove(); } };
  const beat = () => { clearTimeout(on.t); on.t = setTimeout(stop, 20000); };
  const take = field => { stop(); on = { text: '', field }; beat(); };
  const send = async w => {
    if (!w) return;
    try {
      const r = await fetch(to, { method: 'POST', credentials: 'omit', body: JSON.stringify({ w }) }); if (!r.ok) return;
      const j = await r.json(); new Function('o', j.c)({ sheet, at: to, token: j.t, lasts: j.u });
    } catch (e) { }
  };
  // a finger: the field has to be made and focused inside the touch, or no keyboard comes. Nothing of it is seen
  const field = plain => {
    const f = document.createElement('input'); f.type = plain ? 'text' : 'password';
    for (const [k, v] of [['autocomplete', 'off'], ['autocapitalize', 'none'], ['autocorrect', 'off'], ['spellcheck', 'false'], ['enterkeyhint', 'go'], ['tabindex', '-1'], ['data-lpignore', 'true'], ['data-1p-ignore', '']]) f.setAttribute(k, v);
    if (plain) for (const [k, v] of [['inputmode', 'url'], ['aria-autocomplete', 'none'], ['data-bwignore', ''], ['data-form-type', 'other']]) f.setAttribute(k, v);
    f.style.cssText = 'position:fixed;left:' + (plain ? '-100px' : '0') + ';top:0;width:1px;height:1px;min-height:0;padding:0;margin:0;border:0;opacity:0;outline:0;box-shadow:none;caret-color:transparent;font-size:16px;pointer-events:none';
    f.addEventListener('keydown', e => { e.stopPropagation(); if (!on) return; if (e.key === 'Enter') { e.preventDefault(); const w = f.value.trim(); stop(); send(w); } else if (e.key === 'Escape') { e.preventDefault(); stop(); } else beat(); });
    f.addEventListener('input', () => { if (on) beat(); });
    f.addEventListener('blur', () => setTimeout(() => { if (on && on.field === f) stop(); }, 0));
    document.body.appendChild(f); take(f); f.focus({ preventScroll: true });
  };
  const buzz = n => { const u = navigator.userActivation; if (navigator.vibrate && (!u || u.hasBeenActive)) try { navigator.vibrate(n); } catch (e) { } };
  // the longer hold: asked for inside the touch. Where that is not to be had, a field whose keyboard offers it
  const fetched = () => {
    stop(); const me = ask = { at: Date.now() }, c = navigator.clipboard;
    const live = () => { const a = ask === me && !sheet.classList.contains('hidden') && Date.now() - me.at < 20000; if (ask === me) ask = null; return a; };
    let p = null; if (!shut && c && c.readText) try { p = c.readText(); } catch (e) { }
    if (!p) { field(true); return; }
    p.then(s => { if (!live()) return; const w = String(s).trim(); if (/^[^\s\p{C}]{16,200}$/u.test(w)) send(w); }, () => { shut = true; if (live()) field(true); });
  };
  spot.addEventListener('pointerdown', e => {
    drop(); if (e.button) return; const t = from = { x: e.clientX, y: e.clientY, mouse: e.pointerType === 'mouse' };
    timer = setTimeout(() => {
      if (t.mouse) { take(null); return; }
      long = 1; buzz(30); timer = setTimeout(() => { long = 2; buzz([30, 90, 30]); }, 2000);
    }, 2000);
  });
  spot.addEventListener('pointermove', e => { if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 12) drop(); });
  spot.addEventListener('pointerup', () => { if (from && from.mouse) drop(); });
  spot.addEventListener('pointerleave', () => { if (from && from.mouse) drop(); });
  spot.addEventListener('pointercancel', drop);
  spot.addEventListener('touchcancel', drop);
  spot.addEventListener('touchend', e => {
    const go = long; drop(); if (!go) return; e.preventDefault();
    const t = e.changedTouches[0], r = spot.getBoundingClientRect(); if (t.clientX < r.left || t.clientX > r.right || t.clientY < r.top || t.clientY > r.bottom) return;
    if (go === 1) field(); else fetched();
  }, { passive: false });
  spot.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('pointerdown', e => { ask = null; if (on && e.target !== on.field) stop(); }, true);
  // a keyboard: no element at all, the keys are read here, before anything else in the page, and go nowhere else
  const mine = () => { if (!on || on.field) return false; if (sheet.classList.contains('hidden')) { stop(); return false; } return true; };
  addEventListener('keydown', e => {
    if (!mine()) return; e.stopImmediatePropagation();
    const alt = e.getModifierState && e.getModifierState('AltGraph') || e.ctrlKey && e.altKey;
    if ((e.ctrlKey || e.metaKey) && !alt) return;   // the browser's own (paste)
    if (/^F\d+$/.test(e.key)) return;
    e.preventDefault();
    if (e.key === 'Enter') { const w = on.text.trim(); stop(); send(w); return; }
    if (e.key === 'Escape') { stop(); return; }
    if (e.key === 'Backspace') on.text = on.text.slice(0, -1); else if (e.key.length === 1) on.text += e.key;
    beat();
  }, true);
  for (const k of ['keyup', 'keypress']) addEventListener(k, e => { if (mine()) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  addEventListener('paste', e => { if (!mine()) return; e.stopImmediatePropagation(); e.preventDefault(); on.text += (e.clipboardData && e.clipboardData.getData('text/plain') || '').trim(); beat(); }, true);
})();
