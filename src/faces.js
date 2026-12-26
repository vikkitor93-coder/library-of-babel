// The printed and engraved faces: rules plaque, kiosk lettering, clock dial, year/day sign, text signs.
// Each draws on a 2D canvas: FACES.name(g, w, h, templateObject, text). FACES.sizes[name] = [w, h] in pixels.
// Inside, drawing is in millimetres of the real thing (faceMM), so the canvas can have any size and shape.
const FACES = { sizes: { rules: [1024, 1024], kiosk: [1024, 128], clock: [512, 512], daysign: [1024, 128], hatch: [64, 128] } };
const ROMAN = 'Cinzel, "Times New Roman", serif', BLOCKY = 'Oswald, "Arial Narrow", sans-serif';
function faceMM(g, w, h, mw, mh, draw) { g.save(); g.setTransform(w / mw, 0, 0, h / mh, 0, 0); draw(mw, mh); g.restore(); }
// honed marble under engraved letters: a piece of the real marble picture once it is loaded, else a soft plain ground
function faceMarble(g, mw, mh, ox, oy) {
  g.fillStyle = '#ece9e3'; g.fillRect(0, 0, mw, mh); const t = typeof LK !== 'undefined' && LK.TEX && LK.TEX.marble, im = t && t.image; if (!im || !im.width) return;
  const k = im.width / 3200, sw = mw * k, sh = mh * k, sx = ox * im.width % Math.max(1, im.width - sw), sy = oy * im.height % Math.max(1, im.height - sh); g.save();
  try { if (t.flipY) g.drawImage(im, sx, sy, sw, sh, 0, 0, mw, mh); else { g.translate(0, mh); g.scale(1, -1); g.drawImage(im, sx, im.height - sy - sh, sw, sh, 0, 0, mw, mh); } } catch (e) { } g.restore();      // it may be kept upside down (look.js)
}
// letters cut into stone and painted: dark inside, darker under the upper edge, a thin light line on the lower one. align: left, center
let faceTmp = null;
function engrave(g, list, mw, mh) { // list: [text, x, y, size, weight, spacing, align]
  const T = g.getTransform(), c = faceTmp || (faceTmp = document.createElement('canvas')); c.width = g.canvas.width; c.height = g.canvas.height; const q = c.getContext('2d');
  const put = (x, col, dx, dy) => { x.fillStyle = col; list.forEach(([s, px, py, fs, wt, sp, al]) => { x.font = `${wt || 600} ${fs}px ${ROMAN}`; x.textBaseline = 'alphabetic'; if (!sp) { x.textAlign = al || 'left'; x.fillText(s, px + dx, py + dy); return; } x.textAlign = 'left'; const W = [...s].map(ch => x.measureText(ch).width + sp), tot = W.reduce((a, b) => a + b, -sp); let u = px - (al === 'center' ? tot / 2 : 0); [...s].forEach((ch, i) => { x.fillText(ch, u + dx, py + dy); u += W[i]; }); }); };
  const k = Math.max(0.9, list[0][3] * 0.022); q.setTransform(T); put(q, '#0b0b0b', 0, 0); q.globalCompositeOperation = 'source-atop'; put(q, '#262626', k * 0.5, k * 1.15); q.globalCompositeOperation = 'source-over';
  put(g, 'rgba(255,253,246,.95)', k * 0.45, k * 1.1); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); g.restore();
}
function groove(g, pts, wd, closed) { // an engraved line
  const line = (col, d, w2) => { g.strokeStyle = col; g.lineWidth = w2; g.lineJoin = 'miter'; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0] + d, p[1] + d) : g.moveTo(p[0] + d, p[1] + d))); if (closed) g.closePath(); g.stroke(); };
  line('rgba(255,253,246,.9)', wd * 0.55, wd); line('#333333', 0, wd);
}
FACES.rules = function (g, w, h) {
  faceMM(g, w, h, 878, 1090, (W, H) => {
    faceMarble(g, W, H, 0.31, 0.12);
    let fs = 80; g.font = `700 ${fs}px ${ROMAN}`; const tw = g.measureText('THE LIBRARY RULES').width; fs = Math.min(80, fs * 730 / tw);
    const L = [['THE LIBRARY RULES', W / 2, 150, fs, 700, 0, 'center']], X = 92, IN = 74; let s2 = 60; g.font = `600 ${s2}px ${ROMAN}`; s2 = Math.min(60, s2 * (W - X - IN - 62) / g.measureText('No books removed').width);
    [[1, ['No talking']], [2, ['No running']], [3, ['No books removed', 'from shelves']], [4, ['No writing']], [5, ['No leaving your', 'assigned area.']]].reduce((y, [n, t]) => { L.push([n + '.', X, y, s2, 600]); t.forEach((s, i) => L.push([s, X + IN, y + i * 80, s2, 600])); return y + 124 + (t.length - 1) * 80; }, 300);
    groove(g, [[W * 0.14, 204], [W * 0.86, 204]], 3);
    engrave(g, L, W, H);
  });
};
FACES.kiosk = function (g, w, h) {
  faceMM(g, w, h, 800, 100, (W, H) => { faceMarble(g, W, H, 0.62, 0.55); g.fillStyle = '#222426'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = `500 68px ${BLOCKY}`; g.fillText('FOOD KIOSK', W / 2, 74); });
};
// the lit lining of the kiosk's hatch: white under its lamp, greyer lower down and in the corners
FACES.hatch = function (g, w, h) {
  const a = g.createLinearGradient(0, 0, 0, h); a.addColorStop(0, '#ffffff'); a.addColorStop(0.16, '#e9e9e6'); a.addColorStop(0.55, '#c4c5c2'); a.addColorStop(1, '#8c8e8d'); g.fillStyle = a; g.fillRect(0, 0, w, h);
  const b = g.createLinearGradient(0, 0, w, 0); b.addColorStop(0, 'rgba(20,22,24,.45)'); b.addColorStop(0.16, 'rgba(20,22,24,.1)'); b.addColorStop(0.5, 'rgba(20,22,24,0)'); b.addColorStop(0.84, 'rgba(20,22,24,.1)'); b.addColorStop(1, 'rgba(20,22,24,.45)'); g.fillStyle = b; g.fillRect(0, 0, w, h);
};
// a plain office wall clock: white face, black figures and hands
FACES.clock = function (g, w, h) {
  const m = Math.floor(window.BabelTime ? BabelTime.hands() : st.time) % 1440; faceMM(g, w, h, 512, 512, () => {
    const C = 256, ink = '#17181a'; g.fillStyle = '#f7f7f5'; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = ink; g.lineCap = 'butt'; for (let i = 0; i < 60; i++) { const a = i * Math.PI / 30, h5 = i % 5 === 0, r0 = h5 ? 208 : 224; g.lineWidth = h5 ? 10 : 3; g.beginPath(); g.moveTo(C + Math.sin(a) * r0, C - Math.cos(a) * r0); g.lineTo(C + Math.sin(a) * 236, C - Math.cos(a) * 236); g.stroke(); }
    g.fillStyle = ink; g.font = `500 56px ${BLOCKY}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    for (let i = 1; i <= 12; i++) { const a = i / 12 * Math.PI * 2, s = String(i), b = g.measureText(s), up = b.actualBoundingBoxAscent || 40, dn = b.actualBoundingBoxDescent || 0; g.fillText(s, C + Math.sin(a) * 170, C - Math.cos(a) * 170 + (up - dn) / 2); }
    const hand = (a, len, wd, tail) => { g.save(); g.translate(C, C); g.shadowColor = 'rgba(0,0,0,.3)'; const k = w / 512; g.shadowBlur = 6 * k; g.shadowOffsetX = 3 * k; g.shadowOffsetY = 6 * k; g.rotate(a); g.fillStyle = ink; g.beginPath(); g.moveTo(-wd / 2, tail); g.lineTo(-wd * 0.34, -len); g.lineTo(wd * 0.34, -len); g.lineTo(wd / 2, tail); g.closePath(); g.fill(); g.restore(); };
    hand(((m / 60) % 12) / 12 * Math.PI * 2, 128, 18, 30); hand((m % 60) / 60 * Math.PI * 2, 200, 12, 40);
    g.fillStyle = ink; g.beginPath(); g.arc(C, C, 13, 0, 7); g.fill();
  });
};
// black enamel with softly glowing white figures (the picture also drives the glow, so black stays black)
FACES.daysign = function (g, w, h) {
  faceMM(g, w, h, 874, 134, (W, H) => {
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#161718'); gr.addColorStop(0.5, '#0f1011'); gr.addColorStop(1, '#0b0b0c'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const s = dayStr(st.time); let fs = 100; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = `500 ${fs}px ${BLOCKY}`; fs = Math.min(100, fs * (W - 70) / g.measureText(s).width); g.font = `500 ${fs}px ${BLOCKY}`;
    const y = H / 2 + fs * 0.36, k = w / W; g.shadowColor = 'rgba(255,255,255,.3)'; g.shadowBlur = 8 * k; g.fillStyle = '#f2f2f0'; g.fillText(s, W / 2, y); g.shadowBlur = 0; g.fillText(s, W / 2, y);
  });
};
FACES.text = function (g, w, h, o, text) {
  const dk = o && o.params && o.params.dark; g.fillStyle = dk ? '#121110' : '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = dk ? '#f4eedf' : '#1d1b18'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const s = text || ' '; let fs = h * 0.6; g.font = `500 ${fs}px ${BLOCKY}`; while (g.measureText(s).width > w * 0.92 && fs > 8) { fs -= 2; g.font = `500 ${fs}px ${BLOCKY}`; } g.fillText(s, w / 2, h / 2 + fs * 0.35);
};
// the canvases are first drawn before the fonts and the marble picture are there: draw them once more when they are
if (typeof document !== 'undefined') setTimeout(() => {
  const again = () => { if (typeof TX !== 'undefined' && typeof redrawAllTex === 'function') redrawAllTex(); }, F = document.fonts;
  Promise.all((F && F.load ? [F.load('600 40px Cinzel'), F.load('700 40px Cinzel'), F.load('500 40px Oswald')].map(p => p.catch(() => 0)) : []).concat([(window.LOOK && LOOK.ready) || 0])).then(again, again);
}, 0);
