// The front page answers the mouse: a book slides up under it, the keyboard gets the same lift, touch is as before. Also a strip of pictures (PICS=file.png).
console.log('FAIL trial line on purpose');
//   HTML=build/index.html tools/locked.sh node test/hover.js
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const HTML = process.env.HTML || path.join(__dirname, '../index.html');
const route = r => { const u = r.request().url(); if (u.startsWith('http://app.test/')) return r.fulfill({ body: fs.readFileSync(HTML), contentType: 'text/html' }); if (u.includes('three.min.js')) return r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')), contentType: 'text/javascript' }); if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); return r.abort(); };
(async () => {
  let fails = 0; const ok = (n, p, i) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? ' (' + (typeof i === 'string' ? i : JSON.stringify(i)) + ')' : '')); };
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errors = [];
  const open = async opts => { const c = await browser.newContext(opts), p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); await p.route('**/*', route); await p.goto('http://app.test/'); await p.waitForFunction(() => window.FP && FP.ready, null, { timeout: 120000 }); await p.waitForTimeout(1500); return p; };
  // what one book of the first shelf looks like now
  const look = (p, i) => p.evaluate(i => { const b = document.querySelectorAll('#fpA .fb')[i], s = x => getComputedStyle(x), q = x => b.querySelector(x); return { translate: s(q('.pull')).translate, rotate: s(q('.pull')).rotate, slip: s(q('.slip')).translate, lit: +getComputedStyle(q('.vol'), '::before').opacity, top: Math.round(q('.slip').getBoundingClientRect().top), cursor: s(b).cursor, outline: s(b).outlineStyle + ' ' + s(b).outlineWidth, on: b.classList.contains('on') }; }, i);
  const at = async (p, i) => { const r = await p.locator('#fpA .fb').nth(i).boundingBox(); return [r.x + r.width / 2, r.y + r.height * 0.7]; };
  const rowY = p => p.evaluate(() => [...document.querySelectorAll('#fpA .fb')].map(x => { const r = x.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); }).join() + ' ' + Math.round(document.querySelector('#fpA .fc').getBoundingClientRect().top));
  const still = p => p.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && a.effect.getTiming().iterations === Infinity).length);

  // ---------- a mouse ----------
  let p = await open({ viewport: { width: 1280, height: 800 } }); await p.mouse.move(2, 2); await p.waitForTimeout(400);
  const rest = await look(p, 2), where = await rowY(p); ok('at rest: nothing lifted, no light', rest.translate === 'none' && rest.lit === 0 && !rest.on, rest); ok('loaded: nothing moves all the time', await still(p) === 0, await still(p));
  const clip = await p.evaluate(() => { const r = document.querySelector('#fpA .fs-w').getBoundingClientRect(); return { x: 0, y: Math.round(r.top), width: 560, height: Math.round(r.height) }; }), shots = []; const shot = async () => { if (process.env.PICS) shots.push((await p.screenshot({ clip })).toString('base64')); };
  await shot(); await p.mouse.move(...await at(p, 2)); await p.waitForTimeout(400); await shot();
  let h = await look(p, 2), l = await look(p, 1), r = await look(p, 3); ok('hover: the book slides up, tilts, is lit; a hand', h.translate === '0px -15px' && h.rotate === '-1.2deg' && h.lit === 1 && h.cursor === 'pointer' && rest.top - h.top >= 17 && h.slip === '0px -5px', h); ok('the neighbours lean away', l.rotate === '-0.8deg' && r.rotate === '0.8deg', [l.rotate, r.rotate]); ok('no layout change', await rowY(p) === where);
  ok('the slip is not cut off', await p.evaluate(() => document.querySelectorAll('#fpA .slip')[2].getBoundingClientRect().top >= document.querySelector('#fpA .fs-r').getBoundingClientRect().top));
  await p.mouse.move(...await at(p, 3)); await p.waitForTimeout(400); await shot(); ok('the next book: the first goes back', (await look(p, 3)).translate === '0px -15px' && (await look(p, 2)).translate === 'none');
  await p.mouse.move(2, 2); await p.waitForTimeout(400); h = await look(p, 3); ok('leaving puts it back', h.translate === 'none' && h.lit === 0, h);
  await p.mouse.click(...await at(p, 2)); await p.waitForTimeout(400); h = await look(p, 2); ok('click opens its card', h.on && await p.evaluate(() => FP.sel.A === document.querySelectorAll('#fpA .fb')[2].dataset.id && !!document.querySelector('#fpA .fc h3'))); const room = await p.evaluate(() => Math.round(document.querySelector('#fpA .fb.on .slip').getBoundingClientRect().top - document.querySelector('#fpA .fs-r').getBoundingClientRect().top)); ok('the chosen book lifts under the mouse, too, and is not cut off', h.translate === '0px -15px' && room >= 0, [h.translate, room]);
  await p.mouse.move(2, 2); await p.locator('#fpA .fb').nth(3).focus(); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Tab'); await p.waitForTimeout(400); h = await look(p, 3); ok('keyboard focus: the same lift and a ring', h.translate === '0px -15px' && h.lit === 1 && h.outline === 'solid 3px', h);
  await p.emulateMedia({ reducedMotion: 'reduce' }); await p.evaluate(() => document.activeElement.blur()); await p.mouse.move(...await at(p, 1)); await p.waitForTimeout(300); h = await look(p, 1); ok('reduced motion: light only, nothing moves', h.translate === 'none' && h.rotate === 'none' && h.slip === 'none' && h.lit === 1, h);
  if (process.env.PICS) { const s = await browser.newPage({ viewport: { width: 560, height: 3 * (clip.height + 30) } }); await s.setContent('<body style="margin:0;background:#000;color:#fff;font:16px/30px sans-serif">' + ['rest', 'hover', 'hover on the next book'].map((t, i) => `<div style="height:30px;padding-left:10px">${t}</div><img style="display:block" src="data:image/png;base64,${shots[i]}">`).join('')); await s.screenshot({ path: process.env.PICS }); await s.close(); }
  await p.context().close();
  // ---------- the way in, while the library is being built ----------
  p = await open({ viewport: { width: 1280, height: 800 } }); const sheen = () => p.evaluate(() => getComputedStyle(document.getElementById('fpIn'), '::after').animationName); const off = await sheen(); await p.evaluate(() => document.getElementById('loading').classList.remove('still')); ok('a sheen on Walk in while loading, none after', off === 'none' && await sheen() === 'fpsheen', [off, await sheen()]); await p.context().close();
  // ---------- touch ----------
  p = await open({ viewport: { width: 360, height: 644 }, isMobile: true, hasTouch: true });
  const before = await look(p, 2), pad = await p.evaluate(() => [getComputedStyle(document.querySelector('#fpA .fs-r')).paddingTop, getComputedStyle(document.querySelector('#fpA .fs-w')).marginTop]); ok('touch: the shelf is as it was', pad.join() === '5px,0px', pad);
  await p.locator('#fpA .fb').nth(2).tap(); await p.waitForTimeout(500); h = await look(p, 2); ok('touch: a tap chooses the book, no hover lift stays', h.on && h.translate === 'none' && h.lit === 0 && before.translate === 'none', h);
  await p.context().close();
  ok('no errors', !errors.length, errors.slice(0, 3)); await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAILED', e); process.exit(2); });
