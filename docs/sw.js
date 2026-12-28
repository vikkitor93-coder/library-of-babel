// The game kept on the device: the part that answers for the net (a service worker). Only for the public page; build.py --site writes the version, its number and its files in here.
// - The store of a version is filled whole while this file is being installed, and every file is compared with its fingerprint. If one is missing or wrong, the installing fails and the
//   version before stays as it is: never half old, half new. What has come already waits for the next try.
// - The page opens from the newest whole store. A page that is open goes on with its own files: they have their content in their names, so the two never mix.
// - Only the page itself and the files listed here are answered from the store. Everything else (the owner's page, the texts of the real books, the version file, every server) goes to the net untouched
//   and is never kept.
// - KEEP false is the emergency switch (build.py --keep-off): this file then takes away every store and itself.
'use strict';
const VER = '596865bcb5', NO = +'8', KEEP = 'yes' === 'yes', FILES = JSON.parse('[["./", 1110516, "03bb8f4d32d66b722ce8b46424a7e1ba"], ["vendor/three.018ae7a581.js", 636675, "018ae7a581a72ae293ebab46949ab992"], ["a/game.712d2f8db0.js", 3178512, "712d2f8db0760eed36475cbeaab65c76"], ["a/art.2e59599d0b.js", 2820959, "2e59599d0bf9080ae3223a30c64a8f28"]]'), NAME = 'babel-keep-', MARK = './kept.json', BASE = new URL('./', self.location.href);
const names = async () => (await caches.keys()).filter(k => k.startsWith(NAME));
const mark = async n => { try { const r = await (await caches.open(n)).match(MARK); return r ? await r.json() : null; } catch (e) { return null; } };
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function bring(c, [name, size, sha]) {
  if (await c.match(name)) return; const body = async r => { const b = await r.arrayBuffer(); return b.byteLength === size && hex(await crypto.subtle.digest('SHA-256', b)).startsWith(sha) ? b : null; };
  let b = null; for (const n of name === './' ? [] : await names()) { const r = await (await caches.open(n)).match(name); if (r && (b = await body(r))) break; }      // what the version before has as well is not fetched again
  for (const how of b ? [] : ['no-cache', 'reload']) { const r = await fetch(name, { cache: how, credentials: 'same-origin' }); if (r.ok && (b = await body(r))) break; }
  if (!b) throw new Error('not the right file: ' + name);
  await c.put(name, new Response(b, { headers: { 'Content-Type': name === './' ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8', 'Content-Length': String(size) } }));
}
async function fill() {
  for (const n of await names()) { const m = await mark(n); if (m && m.no > NO) throw new Error('a newer version is here already'); }
  const c = await caches.open(NAME + VER); for (const f of FILES) await bring(c, f);      // one after the other: somebody may be playing meanwhile
  await c.put(MARK, new Response(JSON.stringify({ v: VER, no: NO, bytes: FILES.reduce((a, f) => a + f[1], 0), at: Date.now() }), { headers: { 'Content-Type': 'application/json' } }));
}
// what is out there now, also asked for from here: so the emergency switch and a newer version reach a copy whose page does not run any more. No answer means: go on
// The version file and this file both gone: a page without a store was put online in this one's place. A browser keeps a service worker whose file is gone, so it has to leave by itself.
async function out() { try { const r = await fetch('version.json', { cache: 'no-store' }); if (r.status === 404 && (await fetch('sw.js', { cache: 'no-store' })).status === 404) return { keep: false }; const j = r.ok ? await r.json() : null; return j && typeof j === 'object' ? j : {}; } catch (e) { return {}; } }
async function leave() { await clear(); self.registration.unregister().catch(() => { }); }      // not waited for: the browser takes it up only after the installing, and that would wait for it in turn
const clear = async keep => { for (const n of await names()) if (!keep || !keep.includes(n)) await caches.delete(n); };
self.addEventListener('install', e => e.waitUntil((async () => {
  if (KEEP && (await out()).keep === false) { await clear(); throw new Error('switched off'); }
  if (KEEP) try { await fill(); } catch (err) {
    if (!err || err.name !== 'QuotaExceededError') throw err;
    await clear(); try { await fill(); } catch (x) { await leave(); throw x; }      // no room: the old version makes room for the new one; if that is not enough, nothing is kept and the page loads as it always did
  }
  await self.skipWaiting(); })()));
// stores of other versions go, but the one before stays while a page may still be reading from it
self.addEventListener('activate', e => e.waitUntil((async () => {
  if (!KEEP) return leave();
  await tidy((await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).length); })()));
async function tidy(open) {
  const old = []; for (const n of await names()) if (n !== NAME + VER) old.push([n, await mark(n)]);
  const last = old.filter(x => x[1]).sort((a, b) => b[1].no - a[1].no || b[1].at - a[1].at)[0]; await clear([NAME + VER].concat(open && last ? [last[0]] : []));
}
self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url); if (!KEEP || q.method !== 'GET' || u.origin !== BASE.origin || !u.pathname.startsWith(BASE.pathname)) return;
  const name = u.pathname.slice(BASE.pathname.length);
  if (q.mode === 'navigate') { if ((name === '' || name === 'index.html') && !u.searchParams.has('fresh')) e.respondWith(page(e)); return; }
  if (FILES.some(f => f[0] === name) || /^(a|vendor)\/[a-z]+\.[0-9a-f]{10}\.js$/.test(name)) e.respondWith(file(name, q));
});
async function behind() { // after an opening from the store
  const j = await out(); if (j.keep === false) return leave(); if (j.no > NO) await self.registration.update().catch(() => { }); if ((await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).length < 2) await tidy(0);
}
async function page(e) {
  try { const c = await caches.open(NAME + VER), r = await c.match(MARK) && await c.match('./'); if (r) { e.waitUntil(behind().catch(() => { })); return r; } } catch (x) { }
  return fetch(e.request);      // the store is gone or cannot be read: as without it
}
async function file(name, q) {
  try { for (const n of [NAME + VER].concat(await names())) { if (!await caches.has(n)) continue; const r = await (await caches.open(n)).match(name); if (r) return r; } } catch (x) { }
  return fetch(q);
}
