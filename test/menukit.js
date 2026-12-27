// The menu's things stand in sub-menus and tabs (src/menu.js). A test that taps, fills or looks for one of them in the page gets there first, as a player would:
//   require('./menukit');     before the browser is started: every page of the test then opens the right sub-menu and tab before p.click, p.tap, p.fill, p.check, p.$ ... of something in the menu
const { chromium } = require('./node_modules/playwright'), launch = chromium.launch.bind(chromium);
const go = e => { if (!e || !window.BabelMenu || !e.closest || !e.closest('.mn') || e.offsetWidth || !document.querySelector('.sheet.mn:not(.hidden)') || document.querySelector('.sheet:not(.mn):not(.hidden)')) return; BabelMenu.see(e); };
function page(p) {
  const find = p.$.bind(p), first = async s => { try { const h = await find(s); if (h) await h.evaluate(go); } catch (e) { } };
  for (const k of ['click', 'tap', 'fill', 'check', 'uncheck', 'selectOption', 'focus', 'setInputFiles', '$', 'textContent', 'isVisible']) { const f = p[k].bind(p); p[k] = async (s, ...a) => { await first(s); return f(s, ...a); }; }
  const wait = p.waitForSelector.bind(p); p.waitForSelector = async (s, o) => { await first(s); return wait(s, o); };
  const loc = p.locator.bind(p); p.locator = (s, ...a) => { const l = loc(s, ...a); const wrap = l => { for (const k of ['tap', 'click', 'scrollIntoViewIfNeeded', 'boundingBox']) { const f = l[k].bind(l); l[k] = async (...a) => { await first(s); return f(...a); }; } for (const k of ['first', 'last']) { const q = l[k].bind(l); l[k] = () => wrap(q()); } return l; }; return wrap(l); }; return p;
}
chromium.launch = async (...a) => {
  const b = await launch(...a), ctx = b.newContext.bind(b); b.newContext = async (...a) => { const c = await ctx(...a), np = c.newPage.bind(c); c.newPage = async () => page(await np()); return c; };
  const np = b.newPage.bind(b); b.newPage = async (...a) => page(await np(...a)); return b;
};
