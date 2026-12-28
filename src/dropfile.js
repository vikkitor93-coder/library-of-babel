// A picture dragged in from the computer: taken where a photo or GIF can be chosen for drawing, as if chosen with the button there.
// Nowhere does a dropped file or link make the browser leave the page.
(function () {
  const P = window.BabelPaint, HERE = ['paint', 'paintPaste', 'paintPhoto', 'gifSheet', 'hangSheet'];
  const veil = document.createElement('div'); veil.id = 'dropVeil'; veil.className = 'hidden'; veil.textContent = 'Drop the picture here'; document.body.appendChild(veil);
  document.head.insertAdjacentHTML('beforeend', '<style>#dropVeil{position:fixed;inset:10px;z-index:99;pointer-events:none;display:flex;align-items:center;justify-content:center;border:3px dashed var(--brass);border-radius:10px;background:rgba(255,250,238,.9);color:#2a2118;font:500 22px/1.3 var(--cond);text-align:center}#dropVeil.hidden{display:none}</style>');
  const inGallery = () => !navStack.length && !!$('bHang') && getComputedStyle($('bHang')).display !== 'none';   // standing there, where "Hang your own" is offered
  const takes = () => HERE.includes(navStack[navStack.length - 1]) || inGallery();
  let inside = false, off = 0;   // inside: what is dragged comes from this page itself
  const hide = () => { clearTimeout(off); veil.classList.add('hidden'); };
  const outside = e => !inside && !!e.dataTransfer && [...e.dataTransfer.types].some(t => t === 'Files' || t === 'text/uri-list');
  window.addEventListener('dragstart', () => { inside = true; }); window.addEventListener('dragend', () => { inside = false; });
  function over(e) {
    if (!outside(e)) return; const files = [...e.dataTransfer.types].includes('Files');
    if (!files && e.target.closest && e.target.closest('input, textarea')) return;   // a link dragged into a field is text
    e.preventDefault(); const yes = files && takes(); e.dataTransfer.dropEffect = yes ? 'copy' : 'none';
    if (!yes) { hide(); return; }
    veil.classList.remove('hidden'); clearTimeout(off); off = setTimeout(hide, 300);   // dragover keeps coming while the file is over the page
  }
  window.addEventListener('dragenter', over); window.addEventListener('dragover', over);
  window.addEventListener('drop', e => {
    hide(); if (!outside(e)) return; const list = [...e.dataTransfer.files];
    if (!list.length && e.target.closest && e.target.closest('input, textarea')) return;
    e.preventDefault(); if (list.length && takes()) give(list.find(f => f.type.startsWith('image/')) || list[0]);
  });
  async function give(f) {
    const gif = /^GIF8/.test(await f.slice(0, 4).text());
    if (!gif && !f.type.startsWith('image/')) { toast('That is not a picture.'); return; }
    const top = navStack[navStack.length - 1];
    if (top === 'hangSheet' || !top) { closeAll(); await P.open(true); }
    else if (top === 'paintPaste' || top === (gif ? 'paintPhoto' : 'gifSheet')) goBack();
    if (!gif) return P.photo(f);
    await P.gif.open(); await P.gif.take(f);
  }
})();
