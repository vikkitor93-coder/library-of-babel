// =====================================================================
// Every key the page keeps on a device, and whose it is. test/profile.js reads the sources and fails on a key that is in neither list:
// a new key goes into PROFILE (it travels in the saved file, profile.js) or DEVICE (it stays with this device).
// Several players can share one device: each has a "slot". The first one's slot is '' and uses the old names, so nothing old is moved.
// This runs first of all (before the front page and the store): all storage names come from here.
// =====================================================================
// Canvases. When the graphics chip is taken away (memory, a stop of its driver), every 2D canvas of a browser is empty afterwards, also one with willReadFrequently: a picture made from it is black.
// Arrays and unpacked pictures stay. So a texture is never made from a canvas but from its pixels (pixelsOf), and a canvas that is kept (a strip of letters, a sheet that is drawn on again and again)
// is drawn anew when its pen comes back (penBack). keptPen: the pen of a canvas whose pixels are read, so that reading does not have to wait for the chip
const keptPen = c => c.getContext('2d', { willReadFrequently: true }), pixelsOf = c => { const g = keptPen(c); return g && g.getImageData ? g.getImageData(0, 0, c.width, c.height) : c; };
const penBack = (c, again) => { if (c.addEventListener) c.addEventListener('contextrestored', again); };
window.BabelKeys = (function () {
  'use strict';
  // localStorage, without the 'babel.look2.' in front. A name ending in * stands for every name that begins so
  const PROFILE = ['who', 'state', 'before-square', 'books', 'bm', 'finds', 'own', 'own.*', 'lay', 'life', 'read', 'lang', 'front', 'rbtemp', 'rbref', 'rblang', 'sent', 'recent',
    'notes', 'caps', 'presets', 'tpl', 'tpl.draft', 'tweaks', 'ink', 'paper', 'rsize', 'easyread', 'seek', 'wordlang', 'ownLetters', 'imm', 'roomTools', 'hung', 'sentPics', 'sentBooks', 'shared', 'mpMe', 'mpAlone', 'painter', 'fname',
    'freported', 'reported', 'seed', 'nonudge', 'open', 'timeRate',
    'giver', 'collas',   // for collections of books (coll-app.js): a random number that names this giver's books, and what was last written on one
    'myNames'];   // the names given to books (names-app.js), each with the secret that lets this player change it
  // belongs to the device: the picture that suits this machine, start-up flags, error logs, caches, hints already seen, when it was last saved
  const DEVICE = ['dev', 'quality', 'autoLevel', 'autoLevel3', 'fullSharp', 'farView', 'farNo', 'farPick', 'softShadow', 'softLight', 'held', 'tryNow', 'goodSets', 'kept', 'views', 'speedOn', 'starting', 'ahead', 'aheadNo', 'waits', 'err', 'voice', 'found', 'ruleboard', 'nums', 'lobbyHint', 'immHint', 'steps', 'hints', 'last', 'timeSaid', 'shotSmall',
    'stored', 'unsaved', 'filed', 'nudged',
    'count', 'noCount',   // the visit count (visits.js): his own switch, and the owner's "do not count this device"
    'keepOff', 'keepBad', 'lastFull'];   // the game kept on the device (keep.js): taken away by hand, and a version that could not be kept. lastFull: the last picture of his place (first-app.js)
  const EACH = ['stored', 'unsaved', 'filed', 'nudged', 'nums', 'last', 'lastFull'];   // of the device, but about one player's things: one for each
  // IndexedDB 'babel-look2', store 'places': all of it is the player's. These are the kinds of name there are
  const PLACES = ['own:*', 'p*', 'gal-*', 'paint-meta', 'paint-t*'];
  // other names in full (localStorage, sessionStorage, caches, IndexedDB 'babel-store'): all of the device, except the player's books and room in the store
  const OTHER = ['babel.players', 'babel.told', 'babel.carry', 'babel.again', /*@dev*/ 'babel.dev.repo', 'babel.dev.token', /*@/dev*/ 'babel.store.*', 'pub.*', 'dev.*', 'site.layout', 'site.lobby'];
  const STORE = ['books', 'app.layout', 'app.lobby'];
  // of the settings, what is left to each device
  const GFX = ['pr', 'segR', 'floorR', 'segRAuto'];
  const match = (list, k) => list.some(p => p.endsWith('*') ? k.startsWith(p.slice(0, -1)) : p === k);
  const kindOf = k => match(PROFILE, k) ? 'profile' : match(DEVICE, k) ? 'device' : null;

  const PLAYERS = 'babel.players';
  const raw = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  function players() {
    let p = null; try { p = JSON.parse(raw(PLAYERS)); } catch (e) { }
    const list = p && Array.isArray(p.list) ? p.list.filter(x => x && /^[a-z0-9]{1,12}$/.test(x.id) && /^[a-z0-9]{0,12}$/.test(x.slot)) : [];
    if (!list.length) return { now: '1', list: [{ id: '1', slot: '' }] };
    return { now: list.some(x => x.id === p.now) ? p.now : list[0].id, list };
  }
  const P = players(), slot = P.list.find(x => x.id === P.now).slot;
  const names = s => ({ ls: s ? 'babel.look2~' + s + '.' : 'babel.look2.', db: s ? 'babel-look2~' + s : 'babel-look2', sdb: s ? 'babel-store~' + s : 'babel-store', sls: s ? 'babel.store~' + s + '.' : 'babel.store.' });
  const mine = names(slot);
  const K = {
    PROFILE, DEVICE, EACH, PLACES, OTHER, STORE, GFX, PLAYERS, match, kindOf, names, players, slot,
    keep(p) { localStorage.setItem(PLAYERS, JSON.stringify(p)); },
    // the full localStorage name of one of the page's keys, for the player who is here now
    ls: k => (match(DEVICE, k) && !EACH.includes(k) ? 'babel.look2.' : mine.ls) + k,
    db: mine.db,
    // for the store (store.js): the database and the fallback name of a key of 'babel-store'
    store(k) { const own = /\.books$/.test(k) || k === 'app.layout' || k === 'app.lobby'; return own ? { db: mine.sdb, ls: mine.sls + k } : { db: 'babel-store', ls: 'babel.store.' + k }; },
    frozen: false   // set just before the page is loaded anew with other things in place: from then on nothing is written
  };
  // another tab changed the player or put other things in place: this one must not write the old ones over them
  if (typeof addEventListener === 'function') addEventListener('storage', e => { if (e.key !== PLAYERS) return; const now = players(), at = now.list.find(x => x.id === P.now); if (!at || at.slot !== slot || now.now !== P.now) { K.frozen = true; location.reload(); } });
  return K;
})();
