// Library of Babel share store and painting wall (Cloudflare Worker "babel-share").
// KV namespace "babel_shares", bound to this Worker under the variable name SHARES.
// Built by Cloudflare Workers Builds from servers/share in this repository.
// Secret OWNER_KEY (16 characters or more) opens the owner's page at /owner.
// Optional, for the real numbers on that page: secret CF_ANALYTICS_TOKEN (a
// read-only "Account Analytics" token) and text variable CF_ACCOUNT_ID.
//
//   POST /s      body = raw bytes, answer {"id":"XXXXXXX"}
//   GET  /s/<id> the same bytes back
//   GET  /       status text, says whether the store runs
//
//   POST /g                hand in a painting (hangs on the wall at once, or waits, see below), or
//                          with "replace" put a new version of one's own in its place
//   GET  /g?page=n         the paintings on the wall, pinned first, then newest, 12 a page
//   GET  /g/preview/<id>   small grey picture of a painting on the wall
//   GET  /g/film/<id>      the small moving picture of a GIF on the wall
//   POST /g/report/<id>    report a painting; 3 visitors hide it
//   POST /g/take/<id>      take one's own painting down (needs its key)
//   GET  /owner            the owner's page (and /owner/... calls, which need the key)
//   GET  /owner/limits     today's use of the free limits (needs the key)
//   POST /q                the same desk from inside the game (see "the desk in the game")
//   GET  /b/...            real books: asks a free source for the game's page (see "real books")
//   GET  /f                "Found by visitors": everything that shows, in one answer
//   POST /f                send a book in (see "found by visitors")
//   POST /f/report/<id>    report an entry; 3 visitors hide it
//   POST /f/take/<id>      take back an entry one has sent in (needs its key)
//   POST /v                visit counting, as daily sums only (see stats.js)
//   GET  /n/<name>         the code a name leads to (see "names for books")
//   POST /n                take a name for a code
//   POST /n/<name>         whose it is, point it elsewhere, rename, delete (needs the name's secret)
// A path that is not listed here answers the same whatever is sent to it.
//
// New pictures: "show at once" (the default) or "wait for me", switched on the
// owner's page. While they are shown at once, a picture handed in hangs on the
// wall immediately, and pictures already waiting are hung too. Pictures the
// owner refused or removed, and pictures hidden by reports, stay off the wall. A
// removed picture that is handed in again always waits for the owner. Switching
// to "wait for me" only affects new pictures.
//
// One's own pictures and books. The page makes a random key for each thing it
// sends in, keeps it on the device and sends it along. Only a hash of it is kept,
// made together with the thing's id, so that equal keys cannot be seen. Whoever
// has the key may change or take away that one thing, and nothing else. A thing
// sent without a key (older pages) can only be taken away by the owner.
//
//   POST /g  { code, title, painter?, across, down, width, height, preview,
//              frames?, fw?, fh?, times?, film?,          (as before)
//              hang?: 0 to 5, how it hangs: bit 0 = the frame has the picture's
//                     shape, bits 1 and 2 = the mat (0 white, 1 black, 2 none)
//              key?:  32 characters 0-9 a-f
//              replace?: the id of the picture that this one takes the place of;
//                     needs that picture's key }
//     200 { id, status, mine? }   status shown, waiting, hidden, refused; mine (only
//            if a key was sent): false = somebody else hung the same picture first,
//            this key opens nothing. After "replace" id is the new id: it changes
//            with the letters or the grid, and stays when only the rest changes.
//     403 { error: "not_yours" }  no such picture, or not its key (all alike). Also in
//            the first minute after hanging it, if another place of the net answers
//     409 { error: "gone" }       the owner or reports took it off the wall
//     409 { error: "taken" }      the new version is a picture that hangs already, or
//            one that was taken off the wall. Nothing has changed
//     400, 413, 429, 500, 503     as ever ("slow_down": this visitor, "full": the day)
//   POST /g/take/<id>  { key }    200 { ok: true }, 403 not_yours, 429, ...
//   GET  /g                       a painting has "hang" too, if it is not 0
//   POST /f  { ..., key? }        200 { id, status, again?, mine? }
//   POST /f/take/<id>  { key }    200 { ok: true }, 403 not_yours, 429, ...
//
// A new version keeps the place on the wall and the pin. The desk marks it NEW,
// reports made before go on counting, and reports count again if the owner had
// kept the old one. While new pictures wait for the owner, so does a new version;
// the old one comes down, its place is kept. What the owner removed or refused,
// and what reports have hidden, cannot be changed, nor come back this way. Taken
// down, a picture is deleted; one that was removed, hidden or reported before
// leaves its id behind and waits for the owner if it is handed in again.
//
// What the protections below can NOT stop:
// - The origin check only binds web browsers. A script can send any Origin
//   header it likes, so anyone who knows the address can save data.
// - The per-visitor limit lives in the memory of one running instance. It is
//   reset when the instance restarts, is not shared between instances or
//   locations, and does not stop someone who uses many addresses.
// - So a determined sender can use up the day's free writes, or slowly fill the
//   1 GB of storage. Nothing here expires or deletes saved shares.
// - The 3 byte header check only rejects accidents. It does not prove that the
//   rest of the data is a real share.
// - "3 different visitors" means 3 different addresses (of IPv6 only the first
//   half counts, which is one connection). One person with several connections
//   can hide a painting, until the owner approves it again.
// - KV has no locking and may show old values for about a minute. Changes made
//   at the same moment from two places (two senders, or the owner) can lose one
//   of them on the wall; the owner page says so and can rebuild the wall from
//   the saved paintings. A switch of the setting can also take a minute to be
//   seen everywhere. What the owner took off the wall is kept apart as well
//   ("gs", written by the owner only), so no visitor's change can undo that.
// - Two new versions of one picture sent at the same moment in two places can
//   both hang. The count of the day (PICTURES_A_DAY) is approximate in that way.
// - Painting titles and names are only filtered for links. While new pictures
//   are shown at once, only reports and the owner take other unwanted content
//   off the wall, after it has been up. "Wait for me" keeps it off.
// - "Real books": the day's total is counted by each running instance and added
//   to the store in lumps, so it is approximate. A pasted link's host is looked
//   up before it is fetched, but its owner could change the answer in between
//   (Cloudflare itself does not let a Worker reach private networks). A script
//   that sends the game's Origin can fetch public texts through it, within the
//   limits.
// - "Found by visitors" is one value: changes made in two places within about a
//   minute can lose one of them. What the owner removed and the owner's switches
//   are kept apart, so no visitor's change can undo those.
// - Names: KV has no locking, so two people in two places can take the same name
//   within about a minute, and the later write wins. The page asks again a
//   little later whose the name is and tells the one who lost it. Anyone can ask
//   whether a given name is in use; nobody but the owner can list the names.
//   Somebody with many addresses can use up the day's names, or take good names
//   for nothing: the owner can remove and block them.
// - When the Workers daily request limit is used up, Cloudflare answers with its
//   own error page before this code runs.

import { VISIT_PATH, VISITOR_HOUR, VISITS_DESK, visit, visitsOwner } from "./stats.js";
export { VisitCounter } from "./stats.js";

const ALLOWED_ORIGINS = ["https://vikkitor93-coder.github.io"];
const ALLOW_LOCALHOST = false; // true also accepts http://localhost:<port>, for tests only

const MAX_BYTES = 1300000;
const SAVES_PER_HOUR = 30;
const HOUR_MS = 3600000;
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const ID_MIN = 7;
const ID_MAX = 32;

// Best effort, per running instance only.
const visitors = new Map(); // salted hash of the address -> { until, count }
const passers = new Map(); // the same for what everybody does all the time, so that it cannot push the others out
const recent = new Map(); // id -> { hash, bytes }, the last few saves
const RECENT_MAX = 4;
let salt = null;

// Paintings. KV keys (a ":" or lower case never occurs in a share id):
//   g:<id>   one record per painting, the source of truth (value and metadata)
//   gp:<id>  its preview: width, height (2 bytes each), then 4 bits a pixel
//   gm:<id>  a GIF's moving picture: width, height, number of small frames, then
//            the time of each in ms (2 bytes each), then the frames, 4 bits a
//            pixel, each from a whole byte on
//   gr:<id>  marks of who reported it, two characters of a keyed hash each:
//            enough to tell three visitors apart, far too little to say who
//   gw       the wall: the records of the paintings on it, in display order
//            (s: 1 once the paintings that were waiting have been dealt with;
//            day, n: how many were handed in or changed on that day)
//   gs       written by the owner only: the setting (auto), when the owner last
//            marked all seen, gone { id: when it was refused or removed }
// The waiting queue is not stored: the owner page lists the g: keys.
// A record: id, state (shown, waiting, hidden, refused, removed), what was sent,
// at (sent), shown (its place), pin, u (changed); auto: hung without the owner,
// looked: the owner has seen it, kept: kept although reported, held: waits
// whatever the setting, hang, key (hashed). After a change by its sender: root
// (the first id, under which its reports are) and was [id, at] of the one before.
const PER_PAGE = 12;
const WALL_MAX = 1000;
const SWEEP_MAX = 100; // waiting paintings hung in one go
const SWEEP_AGAIN_MS = 60000; // after a failed try
const PAINTINGS_PER_DAY = 5;
const CHANGES_PER_DAY = 10; // new versions, from one visitor
const PICTURES_A_DAY = 100; // new ones and new versions, everybody together: up to 4 writes each
const HAND_IN_TRIES = 60; // an hour, from one visitor, taken or not
const TAKES = 30; // taking down or back, an hour
const HANG_MAX = 5;
const OWNER_GONE_MAX = 1000;
const OWNER_AGE_MS = 60000; // KV itself may be this old
const REPORTS_PER_DAY = 20;
const REPORTS_TO_HIDE = 3;
const PREVIEW_SIDE = 320;
const PREVIEW_MAX = 40960;
const SUBMIT_MAX = 70000;
// A GIF also sends a moving picture: a strip of small frames.
const FILM_MAX = 204800; // bytes of all its frames together
const SHOTS_MAX = 48; // small frames
const SHOT_SIDE = 128;
const FRAMES_MAX = 4100; // frames of the GIF itself (10 books of 410 pages)
const FILM_SUBMIT_MAX = SUBMIT_MAX + 4 * Math.ceil(FILM_MAX / 3) + 500;
const FILM_FIELDS = ["frames", "fw", "fh", "times", "film"];
const DAY_MS = 24 * HOUR_MS;
const SETTLE_MS = 120000; // older than this, KV shows the same everywhere
let wallCopy = null; // { wall, read }: the newest wall this instance has seen
const wallLine = line();
const pictureLine = line();
const written = new Map(); // id -> record this instance wrote last (dropped: 1 if it deleted it)
let settingsCopy = null; // { set, read }: the newest settings this instance has seen
let uncounted = { day: "", n: 0 }; // pictures not yet added to the wall's count of the day
let sweeping = null; // the sweep that is running now
let sweepTried = 0;

// A line in which changes stand one behind the other within this instance:
// first come, first served. A visitor who goes away in the middle must not stop
// those behind him, so a change is finished all the same, and nobody waits for
// the one in front of him longer than LINE_MS.
const LINE_MS = 10000;
function line() {
  let last = Promise.resolve();
  return (env, change) => {
    const before = last;
    const run = (async () => {
      let timer;
      await Promise.race([before, new Promise((go) => { timer = setTimeout(go, LINE_MS); })]);
      clearTimeout(timer);
      return change();
    })();
    last = run.then(() => {}, () => {});
    if (env.finish) env.finish(last);
    return run;
  };
}

export default {
  async fetch(request, env, ctx) {
    ownCounts().requests++;
    env = counted(env, ctx);
    const path = new URL(request.url).pathname;
    const method = request.method;
    const origin = request.headers.get("Origin");

    if (method === "OPTIONS") return preflight(request, origin);

    if (path === VISIT_PATH) return visit(request, env, origin, originAllowed(origin), () => underLimit(request, "visit", VISITOR_HOUR));

    if (path.startsWith("/b/")) {
      try {
        return await books(request, env, ctx, origin);
      } catch (err) {
        return storeError(err, originAllowed(origin) ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : {});
      }
    }

    if (path === DOOR && method === "POST") {
      try {
        return await door(request, env, origin);
      } catch (err) {
        return storeError(err, originAllowed(origin) ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : {});
      }
    }

    const named = NAME_PATH.exec(path);
    if (named || (path === "/n" && method === "POST")) {
      const allowed = originAllowed(origin);
      const reading = method === "GET" || method === "HEAD";
      const cors = reading ? { "Access-Control-Allow-Origin": "*" } : allowed ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : { Vary: "Origin" };
      try {
        if (reading) return await nameRead(named[1], request, env, cors);
        if (method !== "POST") return json(405, { error: "method" }, { Allow: "GET, HEAD, POST, OPTIONS" });
        if (!allowed) return json(403, { error: "origin" }, cors);
        return named ? await nameChange(named[1], request, env, cors) : await nameTake(request, env, cors);
      } catch (err) {
        return storeError(err, cors);
      }
    }

    const saving = path === "/s" || path === "/s/";
    const report = path.startsWith("/g/report/");
    const submit = method === "POST" && (path === "/g" || path === "/g/");
    const take = path.startsWith("/g/take/") || path.startsWith("/f/take/");
    const found = method === "POST" && (path === "/f" || path === "/f/" || path.startsWith("/f/report/"));
    if (saving || report || submit || found || take) {
      if (method !== "POST") return json(405, { error: "method" }, { Allow: "POST, OPTIONS" });
      if (!originAllowed(origin)) return json(403, { error: "origin" }, { Vary: "Origin" });
      const cors = { "Access-Control-Allow-Origin": origin, Vary: "Origin" };
      try {
        if (saving) return await save(request, env, cors);
        if (submit) return await handIn(request, env, cors);
        if (take) return path[1] === "g" ? await takeDown(path.slice(8), request, env, cors) : await takeBack(path.slice(8), request, env, cors);
        if (found) return path.startsWith("/f/report/") ? await reportFound(path.slice(10), request, env, cors) : await sendIn(request, env, cors);
        return await reportPainting(path.slice(10), request, env, cors);
      } catch (err) {
        return storeError(err, cors);
      }
    }

    if (path === "/owner" || path.startsWith("/owner/")) {
      try {
        return await owner(path, request, env);
      } catch (err) {
        return storeError(err, {});
      }
    }

    const cors = { "Access-Control-Allow-Origin": "*" };
    if (method !== "GET" && method !== "HEAD") {
      const known = path === "/" || path === "/g" || path === "/g/" || path === "/f" || path === "/f/" || path.startsWith("/s/") || path.startsWith("/g/preview/") || path.startsWith("/g/film/");
      if (!known) return nothing();
      return json(405, { error: "method" }, { ...cors, Allow: "GET, HEAD, OPTIONS" });
    }

    if (path === "/") {
      const state = hasStore(env) ? "ok" : "not set up";
      return new Response("Library of Babel share store: " + state + "\n", {
        headers: {
          ...cors,
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    if (path.startsWith("/s/")) {
      try {
        return await load(path.slice(3), env, cors);
      } catch (err) {
        return storeError(err, cors);
      }
    }

    if (path === "/g" || path === "/g/" || path.startsWith("/g/preview/") || path.startsWith("/g/film/")) {
      try {
        if (!hasStore(env)) return json(500, { error: "setup" }, cors);
        if (path.startsWith("/g/preview/")) return await publicPreview(path.slice(11), env, cors);
        if (path.startsWith("/g/film/")) return await publicPreview(path.slice(8), env, cors, "gm:");
        return await wallPage(new URL(request.url).searchParams.get("page"), env, cors);
      } catch (err) {
        return storeError(err, cors);
      }
    }

    if (path === "/f" || path === "/f/") {
      try {
        if (!hasStore(env)) return json(500, { error: "setup" }, cors);
        return await foundList(env, cors);
      } catch (err) {
        return storeError(err, cors);
      }
    }

    return json(404, { error: "not_found" }, cors);
  },
};

async function save(request, env, cors) {
  if (!hasStore(env)) return json(500, { error: "setup" }, cors);

  if (!(await underLimit(request))) {
    return json(429, { error: "slow_down" }, { ...cors, "Retry-After": "3600" });
  }

  const declared = Number(request.headers.get("Content-Length") || 0);
  if (declared > MAX_BYTES) return json(413, { error: "too_big" }, cors);

  const bytes = await readLimited(request.body, MAX_BYTES);
  if (bytes === null) return json(413, { error: "too_big" }, cors);
  // "B", "L", version 1
  if (bytes.length < 3 || bytes[0] !== 0x42 || bytes[1] !== 0x4c || bytes[2] !== 1) {
    return json(400, { error: "bad_data" }, cors);
  }

  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const hash = hex(digest);
  const chars = idChars(digest);

  for (let length = ID_MIN; length <= ID_MAX; length++) {
    const id = chars.slice(0, length);
    const found = await lookup(env, id);
    if (found === hash) return json(200, { id }, cors); // already saved, no write
    if (found !== null) continue; // other content has this id, try a longer one

    await env.SHARES.put(id, bytes, { metadata: { h: hash } });
    remember(id, hash, bytes);
    return json(200, { id }, cors);
  }
  return json(500, { error: "no_id" }, cors);
}

// Hash of the content saved under id, "" if unknown content, null if free.
async function lookup(env, id) {
  const cached = recent.get(id);
  if (cached) return cached.hash;
  const { value, metadata } = await env.SHARES.getWithMetadata(id, { type: "stream" });
  if (value === null) return null;
  await value.cancel();
  return (metadata && metadata.h) || "";
}

async function load(rawId, env, cors) {
  const id = rawId.toUpperCase();
  const valid = id.length >= ID_MIN && id.length <= ID_MAX && [...id].every((c) => ALPHABET.includes(c));
  if (!valid) return json(404, { error: "not_found" }, cors);
  if (!hasStore(env)) return json(500, { error: "setup" }, cors);

  const cached = recent.get(id);
  const body = cached ? cached.bytes : await env.SHARES.get(id, { type: "stream" });
  if (body === null) return json(404, { error: "not_found" }, cors);

  return new Response(body, {
    headers: {
      ...cors,
      "Content-Type": "application/octet-stream",
      "Content-Disposition": 'attachment; filename="share-' + id + '.bin"',
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function hasStore(env) {
  return !!env.SHARES && typeof env.SHARES.getWithMetadata === "function";
}

function originAllowed(origin) {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  return ALLOW_LOCALHOST && /^http:\/\/localhost(:\d{1,5})?$/.test(origin);
}

function preflight(request, origin) {
  const wanted = request.headers.get("Access-Control-Request-Method");
  const headers = {
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin, Access-Control-Request-Method",
  };
  if (originAllowed(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET, HEAD, POST, OPTIONS";
  } else if (wanted === "GET" || wanted === "HEAD") {
    headers["Access-Control-Allow-Origin"] = "*";
    headers["Access-Control-Allow-Methods"] = "GET, HEAD, OPTIONS";
  } else {
    return new Response(null, { status: 403, headers: { Vary: headers.Vary } });
  }
  return new Response(null, { status: 204, headers });
}

// Who asks. One connection has all the IPv6 addresses that share their first four
// groups to choose from, so those count as one visitor.
function address(request) {
  const ip = (request.headers.get("CF-Connecting-IP") || "unknown").toLowerCase();
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const [left, right] = ip.split("::").map((part) => (part ? part.split(":") : []));
  const groups = right ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right] : left;
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}

async function sha(text) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))));
}

// Counts one use and says whether the visitor is still within max per window.
async function underLimit(request, kind = "save", max = SAVES_PER_HOUR, windowMs = HOUR_MS) {
  if (!salt) salt = crypto.randomUUID(); // random values are not allowed at top level
  const key = kind + (await sha(salt + address(request)));

  const now = Date.now();
  const book = kind === "visit" || kind === "nread" ? passers : visitors;
  if (book.size > 5000) {
    for (const [k, v] of book) if (now >= v.until) book.delete(k);
    if (book.size > 5000) book.clear();
  }
  let entry = book.get(key);
  if (!entry || now >= entry.until) {
    entry = { until: now + windowMs, count: 0 };
    book.set(key, entry);
  }
  entry.count++;
  return entry.count <= max;
}

// Reads the whole body, or returns null as soon as it passes the limit.
async function readLimited(stream, limit) {
  if (!stream) return new Uint8Array(0);
  const reader = stream.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.byteLength;
  }
  return out;
}

// The hash written in the id alphabet, most significant character first, so that
// every longer id starts with the shorter one.
function idChars(digest) {
  const base = BigInt(ALPHABET.length);
  const mask = (1n << 256n) - 1n;
  let x = BigInt("0x" + hex(digest));
  let out = "";
  for (let i = 0; i < ID_MAX; i++) {
    x *= base;
    out += ALPHABET[Number(x >> 256n)];
    x &= mask;
  }
  return out;
}

function remember(id, hash, bytes) {
  recent.set(id, { hash, bytes });
  if (recent.size > RECENT_MAX) recent.delete(recent.keys().next().value);
}

function hex(bytes) {
  let s = "";
  for (const b of bytes) s += b.toString(16).padStart(2, "0");
  return s;
}

// The free plan refuses KV operations once a daily limit (or the storage limit)
// is used up. That is reported as "full"; anything else as "busy", retry later.
function storeError(err, cors) {
  const message = String((err && err.message) || err);
  if (/limit exceeded|exceeded.*limit|quota/i.test(message)) return json(429, { error: "full" }, cors);
  return json(503, { error: "busy" }, { ...cors, "Retry-After": "5" });
}

// ---------- paintings ----------

const PAINTING_ID = /^[2-9A-HJKMNP-Z]{10}$/;
const CODE_CHARS = /^[2-9A-HJKMNP-Z]+$/;

// The key of one's own thing, as it is kept: hashed together with what it is for.
const KEY_SHAPE = /^[0-9a-f]{32}$/;
const isKey = (key) => typeof key === "string" && KEY_SHAPE.test(key);
const keyHash = async (what, id, key) => (await sha("babel " + what + " " + id + " " + key)).slice(0, 32);
const slowDown = (cors, wait) => json(429, { error: "slow_down" }, { ...cors, "Retry-After": String(wait) });
const notYours = (cors) => json(403, { error: "not_yours" }, cors);

async function handIn(request, env, cors) {
  if (!hasStore(env)) return json(500, { error: "setup" }, cors);
  // Before anything is read from the store.
  if (!(await underLimit(request, "gtry", HAND_IN_TRIES))) return slowDown(cors, 3600);
  if (Number(request.headers.get("Content-Length") || 0) > FILM_SUBMIT_MAX) return json(413, { error: "too_big" }, cors);
  const raw = await readLimited(request.body, FILM_SUBMIT_MAX);
  if (raw === null) return json(413, { error: "too_big" }, cors);
  let body;
  try {
    body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
  } catch (e) {
    return json(400, { error: "bad_data" }, cors);
  }
  const fields = ["code", "title", "painter", "across", "down", "width", "height", "preview", "hang", "key", "replace", ...FILM_FIELDS];
  if (!body || typeof body !== "object" || Array.isArray(body) || !Object.keys(body).every((k) => fields.includes(k))) {
    return json(400, { error: "bad_data" }, cors);
  }
  const moving = FILM_FIELDS.some((k) => body[k] !== undefined);
  if (!moving && raw.length > SUBMIT_MAX) return json(413, { error: "too_big" }, cors);
  const bad = (field) => json(400, { error: "bad_field", field }, cors);

  const code = cleanCode(body.code);
  if (code === null) return bad("code");
  const title = cleanText(body.title, 40);
  if (!title) return bad("title");
  const painter = body.painter === undefined ? "" : cleanText(body.painter, 16);
  if (painter === null) return bad("painter");
  const { across, down, width, height, key, replace } = body;
  const whole = (n, max) => Number.isInteger(n) && n >= 1 && n <= max;
  if (!whole(across, 400)) return bad("across");
  if (!whole(down, 400) || across * down > 400) return bad("down");
  if (!whole(width, PREVIEW_SIDE)) return bad("width");
  if (!whole(height, PREVIEW_SIDE)) return bad("height");
  const hang = body.hang === undefined ? 0 : body.hang;
  if (hang !== 0 && !whole(hang, HANG_MAX)) return bad("hang");
  if (replace !== undefined && (typeof replace !== "string" || !PAINTING_ID.test(replace))) return bad("replace");
  if ((key !== undefined || replace !== undefined) && !isKey(key)) return bad("key");
  const size = Math.ceil((width * height) / 2);
  const b64 = body.preview;
  if (size > PREVIEW_MAX || typeof b64 !== "string" || b64.length !== 4 * Math.ceil(size / 3) || !/^[A-Za-z0-9+/]*={0,2}$/.test(b64)) {
    return bad("preview");
  }
  const pixels = atob(b64);
  if (pixels.length !== size) return bad("preview");
  let film = null;
  if (moving) {
    const made = readFilm(body);
    if (typeof made === "string") return bad(made);
    film = made;
  }
  const picture = new Uint8Array(4 + size);
  new DataView(picture.buffer).setUint16(0, width);
  new DataView(picture.buffer).setUint16(2, height);
  for (let i = 0; i < size; i++) picture[4 + i] = pixels.charCodeAt(i);

  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code + " " + across + "x" + down)));
  const id = idChars(digest).slice(0, 10);
  const lock = key === undefined ? "" : await keyHash("hang", id, key);
  // What a record has from the sender, and its files.
  const sent = { id, code, title, painter, across, down };
  if (hang) sent.hang = hang;
  if (film) Object.assign(sent, { frames: film.frames, shots: film.shots, fw: film.fw, fh: film.fh });
  if (lock) sent.key = lock;
  const store = async () => {
    await env.SHARES.put("gp:" + id, picture);
    if (film) await env.SHARES.put("gm:" + id, film.bytes);
  };

  return pictureLine(env, async () => {
    let wall = await readWall(env);
    if (!wall.s) {
      await sweep(env);
      wall = await readWall(env);
    }
    const settings = await readSettings(env);
    if (replace !== undefined) return newVersion(request, env, cors, { sent, store, wall, settings, replace, lock: await keyHash("hang", replace, key) });

    const old = await pictureNow(env, id, settings);
    // The same painting is one entry. A removed one may be handed in again.
    if (old && old.state !== "removed") {
      return json(200, { id, status: await handedBefore(env, old, settings, wall), ...(lock ? { mine: old.key === lock } : {}) }, cors);
    }
    if (picturesToday(wall) >= PICTURES_A_DAY) return json(429, { error: "full" }, cors);
    if (!(await underLimit(request, "paint", PAINTINGS_PER_DAY, DAY_MS))) return slowDown(cors, 86400);

    await store();
    const now = Date.now();
    let record = { ...sent, state: "waiting", at: newer1(now, settings.gone[id]), shown: 0, pin: 0, kept: 0, u: now };
    // What the owner once removed waits for the owner, whatever the setting.
    if (old) record.held = 1;
    else if (settings.auto && wall.list.length < WALL_MAX) record = hung(record, now);
    await putRecord(env, record);
    countPicture();
    if (record.state === "shown") await changeWall(env, (list) => [...without(list, id), record]);
    return json(200, { id, status: record.state, ...(lock ? { mine: true } : {}) }, cors);
  });
}

// The record of a painting put on the wall without the owner having seen it. One
// that hung before gets its old place back.
const hung = (record, when) => ({ ...record, state: "shown", shown: record.shown || when, auto: 1, u: Date.now() });

// now, or just after then if that is later
const newer1 = (now, then) => Math.max(now, (then || 0) + 1);

// The owner has taken it off the wall, or the one it was made from, although
// somebody's older copy of the store may still say that it hangs.
const gone1 = (gone, id, at) => Object.hasOwn(gone, id) && gone[id] >= at;
const takenAway = (p, gone) => gone1(gone, p.id, p.at) || (!!p.was && gone1(gone, p.was[0], p.was[1]));

// The record of a painting as it stands after what the owner has done.
async function pictureNow(env, id, settings) {
  const record = await getRecord(env, id);
  if (!record) return Object.hasOwn(settings.gone, id) ? { id, state: "removed", at: settings.gone[id] } : null;
  if (record.state !== "refused" && takenAway(record, settings.gone)) return { ...record, state: "removed" };
  return record;
}

// How many were handed in or changed today. The wall takes the count along when
// it is written anyway, so it costs no writes of its own.
const picturesToday = (wall) => (wall.day === today() ? wall.n : 0) + (uncounted.day === today() ? uncounted.n : 0);
function countPicture() {
  uncounted = { day: today(), n: (uncounted.day === today() ? uncounted.n : 0) + 1 };
}

// A sender puts a new version of his own picture in the place of the old one: the
// same place on the wall, the same pin, the old record gone.
async function newVersion(request, env, cors, { sent, store, wall, settings, replace, lock }) {
  const { id } = sent;
  const same = id === replace;
  const old = await pictureNow(env, replace, settings);
  const there = same ? null : await pictureNow(env, id, settings);
  // This very change was begun before, and perhaps broke off in the middle.
  const begun = !!there && there.key === sent.key && !!there.was && there.was[0] === replace;
  if (!old || !old.key || old.key !== lock) {
    // Sent again after an answer that was lost: it is done already.
    if (begun) return json(200, { id, status: there.state, mine: true }, cors);
    return notYours(cors);
  }
  if (old.state !== "shown" && old.state !== "waiting") return json(409, { error: "gone" }, cors);
  // That picture is here already, or was taken off the wall. (Also one's own: it would leave its reports behind.)
  if (there && !(begun && (there.state === "shown" || there.state === "waiting"))) return json(409, { error: "taken" }, cors);
  if (picturesToday(wall) >= PICTURES_A_DAY) return json(429, { error: "full" }, cors);
  if (!(await underLimit(request, "gchange", CHANGES_PER_DAY, DAY_MS))) return slowDown(cors, 86400);

  await store();
  const now = Date.now();
  const root = old.root || old.id;
  let record = {
    ...sent, state: "waiting", at: newer1(now, Math.max(old.at, settings.gone[id] || 0)), shown: old.shown, pin: old.pin, kept: 0, u: newer1(now, old.u),
    was: [old.id, old.at],
  };
  if (root !== id) record.root = root;
  if (old.held || (there && there.held)) record.held = 1;
  else if (settings.auto && (old.state === "shown" || wall.list.length < WALL_MAX)) record = { ...hung(record, now), u: record.u };
  await putRecord(env, record);
  countPicture();
  await changeWall(env, (list) => {
    const rest = without(without(list, replace), id);
    return record.state === "shown" ? [...rest, record] : rest.length < list.length ? rest : null;
  });
  if (!same) await dropPicture(env, old);
  if (!sent.shots && (same ? old : there || {}).shots) await env.SHARES.delete("gm:" + id);
  return json(200, { id, status: record.state, mine: true }, cors);
}

// Deletes the record and the files of a painting.
async function dropPicture(env, record) {
  await env.SHARES.delete("g:" + record.id);
  noteWritten({ id: record.id, dropped: 1, u: newer1(Date.now(), record.u) });
  await dropFiles(env, record);
}

async function dropFiles(env, record) {
  await env.SHARES.delete("gp:" + record.id);
  if (record.shots) await env.SHARES.delete("gm:" + record.id);
}

const reportsOf = (p) => "gr:" + (p.root || p.id);

// A sender takes his own picture down.
async function takeDown(id, request, env, cors) {
  if (!hasStore(env)) return json(500, { error: "setup" }, cors);
  if (!PAINTING_ID.test(id)) return json(404, { error: "not_found" }, cors);
  if (!(await underLimit(request, "gtake", TAKES))) return slowDown(cors, 3600);
  const key = await sentKey(request);
  if (!key) return json(400, { error: "bad_data" }, cors);
  const lock = await keyHash("hang", id, key);
  return pictureLine(env, async () => {
    const settings = await readSettings(env);
    const old = await pictureNow(env, id, settings);
    if (!old || !old.key || old.key !== lock) return notYours(cors);
    const hangs = old.state === "shown" || old.state === "waiting";
    // What the owner took away, or was reported, leaves its id behind: handed in again it waits.
    const mark = !hangs || old.held || ((await env.SHARES.get(reportsOf(old), { type: "json" })) || []).length;
    if (mark) await putRecord(env, { id, state: old.state === "refused" ? "refused" : "removed", at: old.at, u: newer1(Date.now(), old.u) });
    await changeWall(env, (list) => (list.some((p) => p.id === id) ? without(list, id) : null));
    if (mark) await dropFiles(env, old);
    else await dropPicture(env, old);
    return json(200, { ok: true }, cors);
  });
}

// The body of taking something down or back: { key } and nothing else.
async function sentKey(request) {
  const body = await readJson(request, 200);
  return body && typeof body === "object" && Object.keys(body).join() === "key" && isKey(body.key) ? body.key : "";
}

// A painting that is here already is handed in again: the status to answer.
async function handedBefore(env, old, settings, wall) {
  if (old.state === "waiting" && !old.held && settings.auto && wall.list.length < WALL_MAX) {
    const next = hung(old, Date.now());
    await putRecord(env, next);
    await changeWall(env, (list) => [...without(list, old.id), next]);
    return next.state;
  }
  // Hung, but the wall was never written (the store failed just then).
  if (old.state === "shown" && old.auto && !old.looked && old.u < Date.now() - SETTLE_MS) {
    await changeWall(env, (list) => (list.some((p) => p.id === old.id) || list.length >= WALL_MAX ? null : [...list, old]));
  }
  return old.state;
}

async function readSettings(env, maxAge = 0) {
  if (settingsCopy && Date.now() - settingsCopy.read < maxAge) return settingsCopy.set;
  const stored = await env.SHARES.get("gs", { type: "json" });
  const newest = settingsCopy && (!stored || settingsCopy.set.u > stored.u) ? settingsCopy.set : stored;
  const set = { auto: true, seen: 0, u: 0, gone: {}, ...newest }; // nothing stored: show at once
  settingsCopy = { set, read: Date.now() };
  return set;
}

// change: the new parts, or what makes them of the old settings.
async function writeSettings(env, change) {
  const old = await readSettings(env);
  const set = { ...old, ...(typeof change === "function" ? change(old) : change), u: Math.max(Date.now(), old.u + 1) };
  await patient(() => env.SHARES.put("gs", JSON.stringify(set)));
  settingsCopy = { set, read: Date.now() };
}

// { id: when } with one more, the newest of them kept.
function marked(map, id, when, max) {
  const all = Object.entries({ ...map, [id]: when });
  return Object.fromEntries(all.length > max ? all.sort((a, b) => b[1] - a[1]).slice(0, max) : all);
}

// Hangs the paintings that were waiting before "show at once" came into force.
// Only called while the wall is not marked, so it lists no more after that.
async function sweep(env) {
  try {
    if (!sweeping) {
      if (Date.now() - sweepTried < SWEEP_AGAIN_MS) return;
      sweepTried = Date.now();
      sweeping = showWaiting(env).then(() => { sweepTried = 0; }).finally(() => { sweeping = null; });
      if (env.finish) env.finish(sweeping.catch(() => {}));
    }
    await sweeping;
  } catch (e) {
    // The wall and new paintings must work anyway; tried again later.
  }
}

async function showWaiting(env) {
  const { auto, gone } = await readSettings(env);
  if (!auto) return;
  const waiting = (await allRecords(env)).filter((r) => r.state === "waiting" && !r.held).sort((a, b) => a.at - b.at);
  const room = Math.max(0, WALL_MAX - (await readWall(env)).list.length);
  const added = [];
  let done = false;
  try {
    for (const listed of waiting.slice(0, Math.min(room, SWEEP_MAX))) {
      // The list can be older than the record, and than its sender's taking it down.
      const record = await getRecord(env, listed.id);
      if (!record || record.state !== "waiting" || record.held || takenAway(record, gone)) continue;
      const next = hung(record, record.at);
      await putRecord(env, next);
      added.push(next);
    }
    done = waiting.length <= SWEEP_MAX;
  } finally {
    const ids = new Set(added.map((p) => p.id));
    await changeWall(env, (list) => (added.length || done ? [...list.filter((p) => !ids.has(p.id)), ...added] : null), { swept: done });
  }
}

// The moving picture of a GIF as it was sent, checked and packed: all its fields
// or none. Returns the name of the first field that is wrong.
function readFilm(body) {
  const whole = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
  const { frames, fw, fh, times, film } = body;
  if (!whole(frames, 2, FRAMES_MAX)) return "frames";
  if (!whole(fw, 1, SHOT_SIDE)) return "fw";
  if (!whole(fh, 1, SHOT_SIDE)) return "fh";
  if (!Array.isArray(times) || times.length < 2 || times.length > Math.min(SHOTS_MAX, frames) || !times.every((t) => whole(t, 20, 60000))) return "times";
  const shots = times.length;
  const size = shots * Math.ceil((fw * fh) / 2);
  if (size > FILM_MAX || typeof film !== "string" || film.length !== 4 * Math.ceil(size / 3) || !/^[A-Za-z0-9+/]*={0,2}$/.test(film)) return "film";
  const dots = atob(film);
  if (dots.length !== size) return "film";
  const at = 6 + 2 * shots;
  const bytes = new Uint8Array(at + size);
  const view = new DataView(bytes.buffer);
  view.setUint16(0, fw);
  view.setUint16(2, fh);
  view.setUint16(4, shots);
  times.forEach((t, i) => view.setUint16(6 + 2 * i, t));
  for (let i = 0; i < size; i++) bytes[at + i] = dots.charCodeAt(i);
  return { frames, shots, fw, fh, bytes };
}

// A place code, or "~storeid" with an optional "~code", as after the # of a link.
function cleanCode(value) {
  if (typeof value !== "string" || value.length > 300) return null;
  const clean = value.replace(/[\s\-_.\u2010-\u2015\u2212]+/g, "").toUpperCase();
  if (clean[0] !== "~") return clean.length >= 3 && clean.length <= 200 && CODE_CHARS.test(clean) ? clean : null;
  const [, id, extra, more] = clean.split("~");
  if (more !== undefined || !/^[2-9A-HJKMNP-Z]{7,32}$/.test(id)) return null;
  if (extra === undefined || extra === "") return "~" + id;
  return extra.length <= 160 && CODE_CHARS.test(extra) ? "~" + id + "~" + extra : null;
}

// Plain one-line text, at most max characters. null: not text, too long, or a link.
function plainText(value, max, form = "NFKC") {
  if (typeof value !== "string" || value.length > max * 4) return null;
  const text = value
    .normalize(form)
    .replace(/\s+/g, " ")
    .replace(/[\p{C}\u115f\u1160\u2800\u3164\uffa0]/gu, "")
    .replace(/(\p{M}{2})\p{M}+/gu, "$1")
    .trim();
  return [...text].length > max ? null : text;
}

function cleanText(value, max) {
  const text = plainText(value, max);
  if (text === null) return null;
  if (/:\/\/|www\.|https?:|mailto:|@|[\p{L}\p{N}-]\.\p{L}{2,}|[\p{L}\p{N}-]\u3002[a-z]{2,}|\d{1,3}(\.\d{1,3}){3}/iu.test(text)) return null;
  return text;
}

async function getRecord(env, id) {
  const stored = await env.SHARES.get("g:" + id, { type: "json" });
  const mine = written.get(id);
  const record = mine && (!stored || mine.u > stored.u) ? mine : stored;
  return record && record.dropped ? null : record;
}

async function putRecord(env, record) {
  await patient(() => env.SHARES.put("g:" + record.id, JSON.stringify(record), { metadata: record }));
  noteWritten(record);
}

function noteWritten(record) {
  written.set(record.id, record);
  if (written.size > 200) written.delete(written.keys().next().value);
}

// KV takes one write a second per key: wait and try again.
async function patient(write) {
  for (let tries = 0; ; tries++) {
    try {
      return await write();
    } catch (err) {
      if (tries >= 2 || !/429|too many/i.test(String(err && err.message))) throw err;
      await new Promise((done) => setTimeout(done, 1100));
    }
  }
}

// maxAge: how old this instance's own copy may be without reading KV again.
async function readWall(env, maxAge = 0) {
  const now = Date.now();
  if (wallCopy && now - wallCopy.read < maxAge) return wallCopy.wall;
  const stored = (await env.SHARES.get("gw", { type: "json" })) || { v: 0, list: [] };
  const wall = wallCopy && wallCopy.wall.v > stored.v ? wallCopy.wall : stored;
  wallCopy = { wall, read: now };
  return wall;
}

// One change to the wall at a time within this instance. change(list) returns the
// new list, or null to write nothing. swept: what waited has been dealt with.
function changeWall(env, change, { swept } = {}) {
  return wallLine(env, async () => {
    const wall = await readWall(env);
    let list = change(wall.list);
    if (!list) return;
    const { gone } = await readSettings(env, OWNER_AGE_MS);
    list = list.filter((p) => !takenAway(p, gone));
    list.sort((a, b) => b.pin - a.pin || b.shown - a.shown);
    const next = { v: Math.max(Date.now(), wall.v + 1), list };
    if (swept || wall.s) next.s = 1;
    const fresh = uncounted;
    const n = picturesToday(wall);
    if (n) Object.assign(next, { day: today(), n });
    uncounted = { day: "", n: 0 };
    try {
      await patient(() => env.SHARES.put("gw", JSON.stringify(next)));
    } catch (err) {
      if (fresh.day === today()) uncounted = { day: fresh.day, n: fresh.n + (uncounted.day === fresh.day ? uncounted.n : 0) };
      throw err;
    }
    wallCopy = { wall: next, read: Date.now() };
  });
}

const without = (list, id) => list.filter((p) => p.id !== id);

function publicFields(p) {
  return {
    id: p.id, code: p.code, title: p.title, painter: p.painter, across: p.across, down: p.down,
    pinned: p.pin > 0, preview: "/g/preview/" + p.id + "?v=" + p.at,
    // Only a GIF has these.
    ...(p.shots ? { frames: p.frames, shots: p.shots, fw: p.fw, fh: p.fh, film: "/g/film/" + p.id + "?v=" + p.at } : {}),
    ...(p.hang ? { hang: p.hang } : {}),
  };
}

// The list as visitors may see it: without what the owner has taken away, which
// an older copy of the wall can still hold.
async function openList(env, wall) {
  const { gone } = await readSettings(env, OWNER_AGE_MS);
  return wall.list.filter((p) => !takenAway(p, gone));
}

async function wallPage(wanted, env, cors) {
  const page = /^[1-9]\d{0,5}$/.test(wanted || "") ? Number(wanted) : 1;
  let wall = await readWall(env);
  if (!wall.s) {
    await sweep(env);
    wall = await readWall(env);
  }
  const list = await openList(env, wall);
  const paintings = list.slice((page - 1) * PER_PAGE, page * PER_PAGE).map(publicFields);
  const body = { page, pages: Math.max(1, Math.ceil(list.length / PER_PAGE)), total: list.length, paintings };
  const response = json(200, body, cors);
  response.headers.set("Cache-Control", "public, max-age=60");
  return response;
}

async function sendPreview(id, env, headers, cache, key = "gp:") {
  const body = await env.SHARES.get(key + id, { type: "stream" });
  if (body === null) return json(404, { error: "not_found" }, headers);
  return new Response(body, {
    headers: { ...headers, "Content-Type": "application/octet-stream", "Cache-Control": cache, "X-Content-Type-Options": "nosniff" },
  });
}

async function publicPreview(id, env, cors, key) {
  if (PAINTING_ID.test(id)) {
    let found = (await openList(env, await readWall(env, 30000))).some((p) => p.id === id);
    if (!found) found = (await openList(env, await readWall(env))).some((p) => p.id === id);
    if (found) return sendPreview(id, env, cors, "public, max-age=86400", key);
  }
  return json(404, { error: "not_found" }, cors);
}

async function reportPainting(id, request, env, cors) {
  if (!hasStore(env)) return json(500, { error: "setup" }, cors);
  if (!PAINTING_ID.test(id)) return json(404, { error: "not_found" }, cors);
  if (!(await underLimit(request, "report", REPORTS_PER_DAY, DAY_MS))) {
    return json(429, { error: "slow_down" }, { ...cors, "Retry-After": "86400" });
  }
  const painting = (await readWall(env)).list.find((p) => p.id === id);
  if (!painting) return json(404, { error: "not_found" }, cors);
  if (painting.kept) return json(200, { ok: true }, cors); // the owner already looked

  const who = await reporter(env, painting.root || id, request);
  const reports = marks(await env.SHARES.get(reportsOf(painting), { type: "json" }));
  if (!reports.includes(who)) {
    reports.push(who);
    await patient(() => env.SHARES.put(reportsOf(painting), JSON.stringify(reports), { expirationTtl: REPORT_KEEP_S }));
  }
  if (reports.length >= REPORTS_TO_HIDE) {
    const record = (await getRecord(env, id)) || painting;
    await putRecord(env, { ...record, state: "hidden", pin: 0, u: Date.now() });
    await changeWall(env, (list) => without(list, id));
  }
  return json(200, { ok: true }, cors);
}

// The mark of one who reports: two characters of a keyed hash made for this one
// thing. Another visitor has the same one in 1 of 256 cases (then one more report
// is needed), and it fits 1 of 256 of all addresses there are, so it says nothing
// about anybody. Older ones were longer and are cut when they are read.
const MARK = 2;
const reporter = async (env, what, request) => (await sha((ownerKey(env) || "") + " " + what + " " + address(request))).slice(0, MARK);
const marks = (stored) => [...new Set((stored || []).map((m) => String(m).slice(0, MARK)))];

// ---------- the owner ----------

function ownerKey(env) {
  return typeof env.OWNER_KEY === "string" && env.OWNER_KEY.length >= 16 ? env.OWNER_KEY : null;
}

// Both sides are hashed, then every character is compared, so the time taken does
// not depend on how much of the key was right.
async function sameKey(given, key) {
  const [a, b] = await Promise.all([sha(given), sha(key)]);
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

async function owner(path, request, env) {
  const method = request.method;
  if (path === "/owner" || path === "/owner/") {
    if (method !== "GET") return json(405, { error: "method" }, { Allow: "GET" });
    return ownerPage();
  }
  const key = ownerKey(env);
  if (!key || !hasStore(env)) return json(500, { error: "setup" }, {});
  const given = request.headers.get("Authorization") || "";
  // The same counts of wrong keys as the desk. Without a key there is no try to count.
  if (!given) return json(401, { error: "key" }, {});
  const right = await sameKey(given, "Bearer " + key);
  const open = await mayEnter(request, right);
  if (open === null) return json(429, { error: "slow_down" }, { "Retry-After": "900" });
  if (!open) return json(401, { error: "key" }, {});
  return ownerCall(path, request, env);
}

// What the owner can do. The caller has already made sure that it is the owner.
async function ownerCall(path, request, env) {
  const method = request.method;

  if (path === "/owner/list" && method === "GET") return ownerList(env);
  if (path === "/owner/flist" && method === "GET") return foundDesk(env);
  if (path === "/owner/fact" && method === "POST") return foundAct(request, env);
  if (path === "/owner/fswitch" && method === "POST") return foundSwitch(request, env);
  if (path === "/owner/fadd" && method === "POST") return foundAdd(request, env);
  if (path === "/owner/board") return ruleBoard(request, env);
  if (path === "/owner/visits") return visitsOwner(request, env);
  if (path === "/owner/names" && method === "GET") return namesDesk(env);
  if (path === "/owner/nact" && method === "POST") return nameAct(request, env);
  if (path === "/owner/limits" && method === "GET") {
    const answer = await limits(env);
    const board = await readBoard(env);
    const names = await env.SHARES.get("nd", { type: "json" });
    const own = {
      pToday: picturesToday(await readWall(env)), nToday: (names && names.day === today() ? names.n : 0) + (nameCounting.day === today() ? nameCounting.here : 0),
      fToday: sentToday(board), fKept: board.list.length,
    };
    const extra = LIMITS.filter(([id]) => id in own).map(([id, label, max, kind]) => ({ id, label, max, kind, used: own[id] }));
    return json(200, { ...answer, rows: [...answer.rows, ...extra] }, {});
  }
  if (path.startsWith("/owner/preview/") && method === "GET") {
    const id = path.slice(15);
    return PAINTING_ID.test(id) ? sendPreview(id, env, {}, "no-store") : json(404, { error: "not_found" }, {});
  }
  if (path.startsWith("/owner/film/") && method === "GET") {
    const id = path.slice(12);
    return PAINTING_ID.test(id) ? sendPreview(id, env, {}, "no-store", "gm:") : json(404, { error: "not_found" }, {});
  }
  if (path === "/owner/rebuild" && method === "POST") return rebuild(env);
  if (path === "/owner/act" && method === "POST") return act(request, env);
  if (path === "/owner/setting" && method === "POST") return setting(request, env);
  if (path === "/owner/seen" && method === "POST") {
    await writeSettings(env, { seen: Date.now() });
    return json(200, { ok: true }, {});
  }
  return json(404, { error: "not_found" }, {});
}

async function allRecords(env) {
  const records = new Map();
  let cursor;
  do {
    const page = await env.SHARES.list({ prefix: "g:", cursor });
    for (const k of page.keys) if (k.metadata) records.set(k.metadata.id, k.metadata);
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  for (const [id, mine] of written) {
    const listed = records.get(id);
    if (listed && mine.u <= listed.u) continue;
    if (mine.dropped) records.delete(id);
    else records.set(id, mine);
  }
  return [...records.values()];
}

// The switch: show new pictures at once, or keep them until the owner approves.
async function setting(request, env) {
  const raw = await readLimited(request.body, 100);
  let body = null;
  try {
    body = JSON.parse(new TextDecoder().decode(raw));
  } catch (e) {}
  const auto = body && body.auto;
  if (typeof auto !== "boolean") return json(400, { error: "bad_data" }, {});
  await writeSettings(env, { auto });
  if (auto) await showWaiting(env);
  // What waits now keeps waiting: no sweep is due any more.
  else if (!(await readWall(env)).s) await changeWall(env, (list) => list, { swept: true });
  return json(200, { ok: true, auto }, {});
}

// What the desk is given of a record. The hash of the sender's key stays here.
const forDesk = ({ key, was, ...rest }) => rest;

async function ownerList(env) {
  if (!(await readWall(env)).s) await sweep(env);
  const settings = await readSettings(env);
  const records = (await allRecords(env)).filter((r) => !takenAway(r, settings.gone));
  const wall = await readWall(env);
  const list = await openList(env, wall);
  const onWall = new Set(list.map((p) => p.id));
  const settled = Date.now() - SETTLE_MS;
  const byId = new Map(records.map((r) => [r.id, r]));
  const wrong = wall.v >= settled ? 0 : records.filter((r) => r.u < settled && (r.state === "shown") !== onWall.has(r.id)).length
    + list.filter((p) => !byId.has(p.id)).length;
  return json(200, {
    auto: settings.auto,
    seen: settings.seen,
    // Newest first everywhere; on the wall the pinned ones stay in front.
    waiting: records.filter((r) => r.state === "waiting").sort((a, b) => b.at - a.at).map(forDesk),
    reported: records.filter((r) => r.state === "hidden").sort((a, b) => b.at - a.at).map(forDesk),
    // The wall as visitors see it, leaving out what this instance knows has changed.
    shown: list.filter((p) => !byId.has(p.id) || byId.get(p.id).state === "shown").sort((a, b) => b.pin - a.pin || b.at - a.at).map(forDesk),
    wrong,
  }, {});
}

async function rebuild(env) {
  const wall = await readWall(env);
  if (Date.now() - wall.v < SETTLE_MS) return json(409, { error: "wait" }, {});
  const { gone } = await readSettings(env);
  const shown = (await allRecords(env)).filter((r) => r.state === "shown" && !takenAway(r, gone));
  await changeWall(env, () => shown);
  return json(200, { ok: true, total: shown.length }, {});
}

async function act(request, env) {
  const raw = await readLimited(request.body, 1000);
  let body = null;
  try {
    body = JSON.parse(new TextDecoder().decode(raw));
  } catch (e) {}
  const { action, id } = body || {};
  if (!["approve", "refuse", "remove", "pin", "unpin"].includes(action) || !PAINTING_ID.test(id)) {
    return json(400, { error: "bad_data" }, {});
  }
  const wall = await readWall(env);
  const stored = await getRecord(env, id);
  const onWall = wall.list.find((p) => p.id === id);
  // The wall can be newer than a record read from another location.
  const record = onWall && (!stored || onWall.u > stored.u) ? onWall : stored;
  if (!record) return json(404, { error: "not_found" }, {});
  if (record.state === "refused" || record.state === "removed") return json(409, { error: "gone" }, {});

  const now = Date.now();
  let next;
  if (action === "approve") {
    if (!onWall && wall.list.length >= WALL_MAX) return json(409, { error: "wall_full" }, {});
    const kept = record.state === "hidden" ? 1 : record.kept;
    next = { ...record, state: "shown", shown: record.shown || now, kept, u: now };
  } else if (action === "pin" || action === "unpin") {
    if (record.state !== "shown") return json(409, { error: "not_shown" }, {});
    next = { ...record, pin: action === "pin" ? now : 0, u: now };
  } else {
    next = { ...record, state: action === "refuse" ? "refused" : "removed", pin: 0, shown: 0, kept: 0, u: now };
    // First of all, in the owner's own value: nothing a visitor writes can undo it.
    await writeSettings(env, ({ gone }) => ({ gone: marked(gone, id, Math.max(now, record.at), OWNER_GONE_MAX) }));
  }

  next.looked = 1;
  await putRecord(env, next);
  if (next.state === "shown") {
    await changeWall(env, (list) => [...without(list, id), next]);
    if (record.state === "hidden") await env.SHARES.delete(reportsOf(record));
  } else {
    await changeWall(env, (list) => (list.some((p) => p.id === id) ? without(list, id) : null));
    await dropFiles(env, record);
    await env.SHARES.delete(reportsOf(record));
  }
  return json(200, { ok: true, painting: forDesk(next) }, {});
}

// ---------- found by visitors ----------
//
// Books that visitors send in. One KV value "fb" holds all of it, so the public
// list costs little: { v, day, sent, hidDay, hid, list } (sent in and hidden by
// reports on that day). An entry: { id, kind, title, line, name, page, day, at,
// state, rank, pin, chosen, kept, over } and, by kind: "place" and "text" a share
// code; "source" src, sid, author, year, lang; "link" url. Nothing about the sender
// is kept but the name typed, and the hash of the key with which he may take it
// back (key). state: shown, waiting, hidden (by reports). over: 1 when 3 visitors
// reported it but enough had been hidden that day. back { id: when }, beside the
// list: taken back by the sender after somebody had reported it. Sent in again, it
// waits for the owner.
// fr:<id>: marks of who reported it (see reporter), forgotten after 90 days.
//
// A second value "fo" is written by the owner only: { v, once: { kind: shown at
// once }, gone: { id: when it was refused or removed }, block: { a name for books
// that nobody may use: when }, rule: { h, l, at } }. A visitor's change made
// from an old copy of "fb" can therefore not bring back what the owner took away,
// nor turn a switch. What is gone keeps only its id, so that it comes back through
// the owner. Other changes made at the same moment in two places can lose one (no
// locking in KV).
//
// The server decides what a book is, and by which switch it goes: a code that
// carries words somebody typed (a found passage, a text of their own) is "text",
// whatever was said. A place whose number is so large that it can stand for a
// book of chosen words goes by the switch of texts too, and a Wikisource title
// with a colon, which can lead to a user's page or another site, by that of links.

const FOUND_KINDS = ["place", "source", "text", "link"];
// Nothing stored: every kind shows at once. A switch on the desk wins over this.
const FOUND_ONCE = { place: true, source: true, text: true, link: true, name: true }; // name: names for books
const FOUND_SOURCES = {
  ia: /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/,
  gutenberg: /^[1-9]\d{0,6}$/,
  wikisource: /^[^\p{C}<>[\]{}|#]{1,200}$/u,
};
const FOUND_MAX = 500; // entries kept
const FOUND_WAITING_MAX = 150;
const FOUND_GONE_MAX = 1000;
const FOUND_A_DAY = 100; // from everybody: each one costs a write
const FOUND_EACH = 5;
const FOUND_TRIES = 40; // an hour, from one visitor, taken or not
const FOUND_BODY = 4000;
const FOUND_BIG = 160n; // bits of a place's number: more goes by the switch of texts
const REPORT_KEEP_S = 90 * 86400;
const FOUND_ID = /^[2-9A-HJKMNP-Z]{10}$/;
const FOUND_FIELDS = ["kind", "title", "line", "name", "page", "code", "src", "id", "author", "year", "lang", "url", "key"];
const FOUND_BACK_MAX = 300;
let boardCopy = null; // { board, read }
let ownerCopy = null; // { own, read }: the newest "fo" this instance has seen
const boardLine = line();

const newer = (mine, stored) => (mine && mine.v > stored.v ? mine : stored);

// What the owner has decided about books sent in and about names.
async function readOwn(env, maxAge = 0) {
  if (ownerCopy && Date.now() - ownerCopy.read < maxAge) return ownerCopy.own;
  const stored = { v: 0, once: {}, gone: {}, block: {}, rule: null, ...(await env.SHARES.get("fo", { type: "json" })) };
  const own = newer(ownerCopy && ownerCopy.own, stored);
  ownerCopy = { own, read: Date.now() };
  return own;
}

async function readBoard(env, maxAge = 0) {
  const now = Date.now();
  if (boardCopy && now - boardCopy.read < maxAge) return boardCopy.board;
  const [list, { v, once, gone, block, rule }] = await Promise.all([env.SHARES.get("fb", { type: "json" }), readOwn(env)]);
  const board = { ...newer(boardCopy && boardCopy.board, list || { v: 0, day: "", sent: 0, list: [] }), ownerV: v, once, gone, block, rule };
  board.list = board.list.filter((e) => !(gone[e.id] >= (e.at || 0)));
  boardCopy = { board, read: now };
  return board;
}

// One change at a time within this instance. change(board) works on its own copy
// and returns { answer, save, own }: save writes the list, own the owner's part.
function changeBoard(env, change) {
  return boardLine(env, async () => {
    const board = structuredClone(await readBoard(env));
    const { answer, save, own } = await change(board);
    if (own) {
      board.ownerV = Math.max(Date.now(), board.ownerV + 1);
      const mine = { v: board.ownerV, once: board.once, gone: board.gone, block: board.block, rule: board.rule };
      await patient(() => env.SHARES.put("fo", JSON.stringify(mine)));
      ownerCopy = { own: mine, read: Date.now() };
    }
    if (save) {
      board.v = Math.max(Date.now(), board.v + 1);
      const { ownerV, once, gone, block, rule, ...kept } = board;
      await patient(() => env.SHARES.put("fb", JSON.stringify(kept)));
    }
    if (own || save) boardCopy = { board, read: Date.now() };
    return answer;
  });
}

const today = () => new Date(Date.now()).toISOString().slice(0, 10);
const sentToday = (board) => (board.day === today() ? board.sent : 0);
const onceFor = (board) => ({ ...FOUND_ONCE, ...board.once });
// Chosen first, then pinned, then the order of arrival (or the owner's).
const inOrder = (list) => [...list].sort((a, b) => b.chosen - a.chosen || b.pin - a.pin || b.rank - a.rank);

function publicEntry(e) {
  const out = { id: e.id, kind: e.kind, title: e.title, line: e.line, name: e.name, page: e.page, day: e.day, chosen: !!e.chosen, pinned: !!e.pin };
  if (e.code) out.code = e.code;
  if (e.url) out.url = e.url;
  if (e.src) Object.assign(out, { src: e.src, sid: e.sid, author: e.author, year: e.year, lang: e.lang });
  return out;
}

async function foundList(env, cors) {
  const board = await readBoard(env, 30000);
  const list = inOrder(board.list.filter((e) => e.state === "shown")).map(publicEntry);
  const { name, ...once } = onceFor(board); // (the names' switch is not about books)
  // What the owner wrote on the rule board comes along with the list, which every
  // page asks for once a visit: no call and no reading of the store of its own.
  const rule = board.rule && (board.rule.h || board.rule.l.length) ? { rule: { h: board.rule.h, l: board.rule.l } } : {};
  const response = json(200, { v: board.v, once, list, ...rule }, cors);
  response.headers.set("Cache-Control", "public, max-age=60");
  return response;
}

// A place code taken apart as far as the server needs (share.js writes them):
// the two check characters, then version 1, the kind, the page, the rest.
function openCode(code) {
  if (code.length < 3) return null;
  const d = Array.from(code, (c) => ALPHABET.indexOf(c));
  let a = 0, b = 0, power = 1;
  for (const v of d) {
    if (v < 0) return null;
    a = (a + v) % 31;
    b = (b + v * power) % 31;
    power = (power * 3) % 31;
  }
  if (a || b) return null;
  let n = 0n;
  for (let i = d.length - 3; i >= 0; i--) n = n * 31n + BigInt(d[i]);
  if (n % 8n !== 1n) return null;
  n /= 8n;
  const kind = Number(n % 16n);
  n /= 16n;
  const paged = n % 2n;
  n /= 2n;
  let page = 1;
  if (paged) {
    page = Number(n % 409n) + 2;
    n /= 409n;
  }
  return { kind, page, rest: n };
}
const CODE_PASSAGE = 2, CODE_AT = 10, CODE_FALL = 11; // kinds in share.js

// The type byte of an entry of the store (3: only a segment), or 0 if unreadable.
async function storedType(env, id) {
  const cached = recent.get(id);
  if (cached) return cached.bytes[3] || 0;
  const body = await env.SHARES.get(id, { type: "stream" });
  if (body === null) return 0;
  const reader = body.getReader();
  const head = [];
  while (head.length < 4) {
    const { done, value } = await reader.read();
    if (done) break;
    head.push(...value.subarray(0, 4 - head.length));
  }
  await reader.cancel();
  return head[3] || 0;
}

// What a share code stands for: { kind, key (the same book, whatever the page),
// page, big }. big: its number is not one that a walk leads to. What the store
// keeps for a place is any segment there is, so it can be picked for its words.
async function placeOf(env, code) {
  if (code[0] === "~") {
    const [, id, extra] = code.split("~");
    const at = extra ? openCode(extra) : null;
    if (extra && (!at || at.kind !== CODE_AT)) return null;
    const words = (await storedType(env, id)) !== 3;
    return { kind: words ? "text" : "place", key: "~" + id + " " + (at ? at.rest : ""), page: at ? at.page : 1, big: true };
  }
  const got = openCode(code);
  if (!got || got.kind === CODE_AT || got.kind > CODE_FALL) return null;
  const words = got.kind === CODE_PASSAGE || got.kind === CODE_FALL;
  return { kind: words ? "text" : "place", key: got.kind + " " + got.rest, page: got.page, big: got.rest >> FOUND_BIG > 0n };
}

// A web address as it may be kept, or null.
function cleanUrl(value) {
  if (typeof value !== "string" || value.length > 300 || /[\s\p{C}<>"']/u.test(value)) return null;
  let url;
  try {
    url = new URL(value);
  } catch (e) {
    return null;
  }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || !openName(url.hostname)) return null;
  return url.href.length <= 300 ? url.href : null;
}

// What was sent, checked: { entry, by: the switch it goes by } or { field } that is wrong.
async function readFound(env, body) {
  if (!body || typeof body !== "object" || Array.isArray(body) || !Object.keys(body).every((k) => FOUND_FIELDS.includes(k))) return { field: "" };
  if (!FOUND_KINDS.includes(body.kind)) return { field: "kind" };
  const title = cleanText(body.title, 80);
  if (!title) return { field: "title" };
  const line = body.line === undefined ? "" : cleanText(body.line, 200);
  if (line === null) return { field: "line" };
  const name = body.name === undefined ? "" : cleanText(body.name, 24);
  if (name === null) return { field: "name" };
  const page = body.page === undefined ? 0 : body.page;
  if (!Number.isInteger(page) || page < 0 || page > 100000) return { field: "page" };
  const entry = { kind: body.kind, title, line, name, page };
  let key, by = body.kind;
  if (body.kind === "place" || body.kind === "text") {
    const code = cleanCode(body.code);
    const got = code === null ? null : await placeOf(env, code);
    if (!got) return { field: "code" };
    if (got.kind === "text") entry.kind = "text";
    if (got.kind === "text" || got.big) by = "text";
    entry.code = code;
    entry.page = got.page;
    key = "code " + got.key;
  } else if (body.kind === "source") {
    const pattern = typeof body.src === "string" && Object.hasOwn(FOUND_SOURCES, body.src) ? FOUND_SOURCES[body.src] : null;
    if (!pattern) return { field: "src" };
    const sid = typeof body.id === "number" ? String(body.id) : body.id;
    if (typeof sid !== "string" || !pattern.test(sid)) return { field: "id" };
    const year = String(body.year ?? "");
    const lang = body.lang ?? "";
    if (!/^(-?\d{1,4})?$/.test(year)) return { field: "year" };
    if (typeof lang !== "string" || !/^([a-z]{2,3})?$/.test(lang)) return { field: "lang" };
    // An author the filter reads as an address is left out rather than refused.
    const author = cleanText(body.author ?? "", 80) || "";
    Object.assign(entry, { src: body.src, sid, author, year, lang });
    if (sid.includes(":")) by = "link";
    key = "source " + body.src + " " + sid + (body.src === "wikisource" ? " " + lang : "");
  } else {
    const url = cleanUrl(body.url);
    if (!url) return { field: "url" };
    entry.url = url;
    key = "link " + url;
  }
  const id = idChars(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)))).slice(0, 10);
  return { entry: { id, ...entry }, by };
}

async function readJson(request, limit) {
  const raw = await readLimited(request.body, limit);
  if (raw === null) return undefined;
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
  } catch (e) {
    return null;
  }
}

// Later than every entry there is, also for two that arrive in one millisecond.
const newRank = (board) => board.list.reduce((top, e) => Math.max(top, (e.rank || 0) + 1), Date.now());

// Later than the owner's removal of the same book, also within one millisecond.
const newAt = (board, id) => Math.max(Date.now(), (board.gone[id] || 0) + 1);

async function sendIn(request, env, cors) {
  if (!hasStore(env)) return json(500, { error: "setup" }, cors);
  // Before anything is read from the store.
  if (!(await underLimit(request, "ftry", FOUND_TRIES))) return json(429, { error: "slow_down" }, { ...cors, "Retry-After": "3600" });
  if (Number(request.headers.get("Content-Length") || 0) > FOUND_BODY) return json(413, { error: "too_big" }, cors);
  const body = await readJson(request, FOUND_BODY);
  if (body === undefined) return json(413, { error: "too_big" }, cors);
  if (body === null) return json(400, { error: "bad_data" }, cors);
  const { entry, by, field } = await readFound(env, body);
  if (!entry) return json(400, field ? { error: "bad_field", field } : { error: "bad_data" }, cors);
  if (body.key !== undefined && !isKey(body.key)) return json(400, { error: "bad_field", field: "key" }, cors);
  const lock = body.key === undefined ? "" : await keyHash("found", entry.id, body.key);
  return changeBoard(env, async (board) => {
    const old = board.list.find((e) => e.id === entry.id);
    // The same book or address is one entry. Nobody is told why one that is there does not show.
    if (old) {
      const mine = lock ? { mine: old.key === lock } : {};
      return { answer: json(200, old.state === "shown" ? { id: old.id, status: "shown", again: true, ...mine } : { id: old.id, status: "waiting", ...mine }, cors) };
    }
    if (sentToday(board) >= FOUND_A_DAY || board.list.length >= FOUND_MAX) return { answer: json(429, { error: "full" }, cors) };
    // What the owner once removed, or its sender took back after a report, waits for the owner, whatever the switch.
    const once = onceFor(board);
    const state = once[entry.kind] && once[by] && !board.gone[entry.id] && !(board.back || {})[entry.id] ? "shown" : "waiting";
    if (state === "waiting" && board.list.filter((e) => e.state === "waiting").length >= FOUND_WAITING_MAX) return { answer: json(429, { error: "full" }, cors) };
    if (!(await underLimit(request, "found", FOUND_EACH, DAY_MS))) {
      return { answer: json(429, { error: "slow_down" }, { ...cors, "Retry-After": "86400" }) };
    }
    board.list.push({ ...entry, day: today(), at: newAt(board, entry.id), state, rank: newRank(board), pin: 0, chosen: 0, kept: 0, ...(lock ? { key: lock } : {}) });
    board.sent = sentToday(board) + 1;
    board.day = today();
    return { save: true, answer: json(200, { id: entry.id, status: state, ...(lock ? { mine: true } : {}) }, cors) };
  });
}

// A sender takes his own entry back.
async function takeBack(id, request, env, cors) {
  if (!hasStore(env)) return json(500, { error: "setup" }, cors);
  if (!FOUND_ID.test(id)) return json(404, { error: "not_found" }, cors);
  if (!(await underLimit(request, "ftake", TAKES))) return slowDown(cors, 3600);
  const key = await sentKey(request);
  if (!key) return json(400, { error: "bad_data" }, cors);
  const lock = await keyHash("found", id, key);
  return changeBoard(env, async (board) => {
    const entry = board.list.find((e) => e.id === id);
    if (!entry || !entry.key || entry.key !== lock) return { answer: notYours(cors) };
    const reported = entry.state === "hidden" || entry.over || marks(await env.SHARES.get("fr:" + id, { type: "json" })).length;
    if (reported) board.back = marked(board.back, id, Date.now(), FOUND_BACK_MAX);
    board.list = board.list.filter((e) => e.id !== id);
    return { save: true, answer: json(200, { ok: true }, cors) };
  });
}

// Reports hide at most a quarter of what shows in one day (3 to 10 entries), so
// that a few connections cannot empty the shelf. The owner sees the others marked.
const hidToday = (board) => (board.hidDay === today() ? board.hid : 0);
const mayHide = (board) => hidToday(board) < Math.min(10, Math.max(3, Math.ceil((hidToday(board) + board.list.filter((e) => e.state === "shown").length) / 4)));

async function reportFound(id, request, env, cors) {
  if (!hasStore(env)) return json(500, { error: "setup" }, cors);
  if (!FOUND_ID.test(id)) return json(404, { error: "not_found" }, cors);
  if (!(await underLimit(request, "freport", REPORTS_PER_DAY, DAY_MS))) {
    return json(429, { error: "slow_down" }, { ...cors, "Retry-After": "86400" });
  }
  return changeBoard(env, async (board) => {
    const entry = board.list.find((e) => e.id === id && e.state === "shown");
    if (!entry) return { answer: json(404, { error: "not_found" }, cors) };
    const ok = json(200, { ok: true }, cors);
    if (entry.kept || entry.chosen) return { answer: ok }; // the owner has looked
    const who = await reporter(env, "f " + id, request);
    const reports = marks(await env.SHARES.get("fr:" + id, { type: "json" }));
    if (!reports.includes(who) && reports.length < REPORTS_TO_HIDE) {
      reports.push(who);
      await patient(() => env.SHARES.put("fr:" + id, JSON.stringify(reports), { expirationTtl: REPORT_KEEP_S }));
    }
    if (reports.length < REPORTS_TO_HIDE) return { answer: ok };
    if (!mayHide(board)) {
      if (entry.over) return { answer: ok };
      entry.over = 1;
      return { save: true, answer: ok };
    }
    Object.assign(entry, { state: "hidden", pin: 0, over: 0 });
    board.hid = hidToday(board) + 1;
    board.hidDay = today();
    return { save: true, answer: ok };
  });
}

// ---------- found by visitors: the desk ----------

async function foundDesk(env) {
  const board = await readBoard(env);
  const of = (state) => board.list.filter((e) => e.state === state).map(forDesk);
  return json(200, {
    once: onceFor(board),
    today: sentToday(board),
    waiting: of("waiting").sort((a, b) => b.rank - a.rank),
    hidden: of("hidden").sort((a, b) => b.rank - a.rank),
    shown: inOrder(of("shown")),
  }, {});
}

// The switches. They act on what is sent from now on; what waits keeps waiting.
async function foundSwitch(request, env) {
  const body = await readJson(request, 200);
  if (!body || !Object.hasOwn(FOUND_ONCE, body.kind) || typeof body.on !== "boolean") return json(400, { error: "bad_data" }, {});
  return changeBoard(env, async (board) => {
    board.once = { ...onceFor(board), [body.kind]: body.on };
    return { own: true, answer: json(200, { ok: true, once: board.once }, {}) };
  });
}

async function foundAct(request, env) {
  const body = await readJson(request, 200);
  const { action, id } = body || {};
  if (!["yes", "no", "remove", "pin", "unpin", "up", "choose", "unchoose"].includes(action) || !FOUND_ID.test(id)) {
    return json(400, { error: "bad_data" }, {});
  }
  return changeBoard(env, async (board) => {
    const entry = board.list.find((e) => e.id === id);
    if (!entry) return { answer: board.gone[id] ? json(409, { error: "gone" }, {}) : json(404, { error: "not_found" }, {}) };
    const ok = { save: true, answer: json(200, { ok: true }, {}) };
    if (action === "no" || action === "remove") {
      board.list = board.list.filter((e) => e.id !== id);
      board.gone = marked(board.gone, id, Math.max(Date.now(), entry.at || 0), FOUND_GONE_MAX);
      ok.own = true;
      await env.SHARES.delete("fr:" + id);
    } else if (action === "yes") {
      if (entry.state === "hidden" || entry.over) {
        entry.kept = 1;
        entry.over = 0;
        await env.SHARES.delete("fr:" + id);
      } else if (entry.state === "waiting") entry.rank = newRank(board);
      entry.state = "shown";
    } else {
      if (entry.state !== "shown") return { answer: json(409, { error: "not_shown" }, {}) };
      if (action === "pin" || action === "unpin") entry.pin = action === "pin" ? 1 : 0;
      else if (action === "choose" || action === "unchoose") entry.chosen = action === "choose" ? 1 : 0;
      else {
        // Changes places with the one above it, among those of its own sort.
        const row = inOrder(board.list.filter((e) => e.state === "shown" && e.chosen === entry.chosen && e.pin === entry.pin));
        const at = row.findIndex((e) => e.id === id);
        if (at < 1) return { answer: ok.answer };
        const above = row[at - 1];
        [entry.rank, above.rank] = [above.rank, entry.rank];
      }
    }
    return ok;
  });
}

// The rule board in the library: a heading and a few short lines, plain text, from
// the owner only. It stands in "fo" ("rule": h heading, l lines, at when it was put
// up or made blank), so it costs one write for each change and nothing to read.
// The same limits stand in the page (src/ruleboard.js), which draws it.
const RULE_HEAD = 30;
const RULE_LINE = 40;
const RULE_LINES = 10;

async function ruleBoard(request, env) {
  const limits = { head: RULE_HEAD, line: RULE_LINE, lines: RULE_LINES };
  if (request.method === "GET") return json(200, { h: "", l: [], at: 0, ...(await readOwn(env)).rule, limits }, {});
  if (request.method !== "POST") return json(405, { error: "method" }, { Allow: "GET, POST" });
  const body = await readJson(request, 4000);
  if (!body || typeof body.h !== "string" || !Array.isArray(body.l) || body.l.length > RULE_LINES) return json(400, { error: "bad_data" }, {});
  const h = plainText(body.h, RULE_HEAD, "NFC");
  const lines = body.l.map((x) => plainText(x, RULE_LINE, "NFC"));
  if (h === null || lines.includes(null)) return json(400, { error: "bad_rule" }, {});
  const l = lines.filter(Boolean);
  return changeBoard(env, async (board) => {
    const was = { h: "", l: [], at: 0, ...board.rule };
    if (was.h === h && JSON.stringify(was.l) === JSON.stringify(l)) return { answer: json(200, { ...was, limits }, {}) };
    board.rule = { h, l, at: Date.now() };
    return { own: true, answer: json(200, { ...board.rule, limits }, {}) };
  });
}

// "Chosen books": the owner's own entries, of any kind, shown at once.
async function foundAdd(request, env) {
  const body = await readJson(request, FOUND_BODY);
  if (!body) return json(400, { error: "bad_data" }, {});
  const { entry, field } = await readFound(env, body);
  if (!entry) return json(400, field ? { error: "bad_field", field } : { error: "bad_data" }, {});
  return changeBoard(env, async (board) => {
    const rest = board.list.filter((e) => e.id !== entry.id);
    if (rest.length >= FOUND_MAX) return { answer: json(429, { error: "full" }, {}) };
    board.list = [...rest, { ...entry, day: today(), at: newAt(board, entry.id), state: "shown", rank: newRank(board), pin: 0, chosen: 1, kept: 1 }];
    return { save: true, answer: json(200, { ok: true, id: entry.id }, {}) };
  });
}

// ---------- names for books ----------
//
// A visitor gives a book a name of their own; anyone who types it gets the code
// it stands for. One KV value for each name, "n:<name>" (a ":" never occurs in
// a share id): { c: the code, k: the secret kept hashed together with the name,
// at, u, w: 1 while it waits for the owner }. Only the code is kept, never a text.
// The secret is made on the visitor's device; whoever has it may point the name
// elsewhere, rename it or delete it. The owner can remove a name (anybody can take
// it again then) or block it. "nd" counts the changes of the day, added up
// in lumps by each instance. Whether a new name leads anywhere at once or waits
// for the owner is the "name" switch beside those of "Found by visitors", and the
// names the owner has blocked stand there too (in "fo", written by the owner
// only: a change sent at the same moment cannot undo a block).
//
// Costs: a lookup 1 read, and 1 of "fo" once a minute in each instance. Taking: 4
// reads, 1 write (and a write of "nd" for every 5th change). Pointing: 3 reads,
// 1 write. Renaming: 5 reads, 1 write, 1 delete. Deleting: 2 reads, 1 delete.
// Nothing lists but the owner's desk.

const NAME_PATH = /^\/n\/([a-z0-9]+(?:-[a-z0-9]+)*)$/;
const NAME_SHAPE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const NAME_MIN = 3;
const NAME_MAX = 40;
const NAME_CODE_MAX = 130;
const NAMES_RESERVED = ["admin", "owner", "help", "lobby", "library", "babel", "library-of-babel", "librarian", "official", "moderator",
  "support", "name", "names", "share", "home", "menu", "map", "settings", "desk", "found", "test", "null", "undefined"];
const NAMES_A_DAY = 200; // changes of names, everybody together: each one costs a write
const NAMES_LUMP = 5;
const NAMES_EACH = 5; // new names a day, from one visitor
const NAME_CHANGES = 20; // a day: one visitor must not use up the day for all
const NAMES_BLOCKED = 1000;
const NAME_READS = 600; // an hour: enough for anyone who types, slow for trying out all words
const NAME_TRIES = 60; // an hour, taken or not
const NAME_ASKS = 200; // "is it mine", an hour
const NAMES_SHOWN = 300; // on the desk
const namesWritten = new Map(); // name -> { rec, or null when deleted; t }
let nameCounting = { day: "", here: 0 }; // changes not yet added to "nd"
const nameLine = line();
const nameHash = (name, secret) => sha("babel name " + name + " " + secret);

// Does this read as a share code? Its two check characters fit (see share.js).
function readsAsCode(name) {
  const d = Array.from(name.replaceAll("-", "").toUpperCase(), (c) => ALPHABET.indexOf(c));
  if (d.length < 3 || d.includes(-1)) return false;
  let a = 0, b = 0, power = 1;
  for (const v of d) {
    a = (a + v) % 31;
    b = (b + v * power) % 31;
    power = (power * 3) % 31;
  }
  return !a && !b;
}

// "" or why nobody can have this name. A name has a letter, so it is never a
// floor or a book number, and does not read as a share code. share.js has the same rules.
function nameProblem(name) {
  if (typeof name !== "string" || name.length < NAME_MIN || name.length > NAME_MAX || !NAME_SHAPE.test(name)) return "shape";
  if (!/[a-z]/.test(name)) return "digits";
  if (readsAsCode(name)) return "code";
  return NAMES_RESERVED.includes(name) ? "reserved" : "";
}

// A share code as a name may keep it, or null.
function nameCode(value) {
  const code = cleanCode(value);
  if (code === null || code.length > NAME_CODE_MAX) return null;
  if (code[0] === "~") {
    const extra = code.split("~")[2];
    const at = extra ? openCode(extra) : null;
    return extra && (!at || at.kind !== CODE_AT) ? null : code;
  }
  const got = openCode(code);
  return got && got.kind !== CODE_AT && got.kind <= CODE_FALL ? code : null;
}

async function getName(env, name) {
  const stored = await env.SHARES.get("n:" + name, { type: "json" });
  const mine = namesWritten.get(name);
  if (!mine || Date.now() - mine.t > SETTLE_MS || (stored && stored.u > mine.t)) return stored;
  return mine.rec;
}

function noteName(name, rec) {
  namesWritten.delete(name);
  namesWritten.set(name, { rec, t: rec ? rec.u : Date.now() });
  if (namesWritten.size > 500) namesWritten.delete(namesWritten.keys().next().value);
}

async function putName(env, name, rec) {
  const { k, ...seen } = rec;
  await patient(() => env.SHARES.put("n:" + name, JSON.stringify(rec), { metadata: seen }));
  noteName(name, rec);
}

async function dropName(env, name) {
  await env.SHARES.delete("n:" + name);
  noteName(name, null);
}

// May one more change be made today? Returns the function that counts it, or null.
async function nameRoom(env) {
  const day = today();
  if (nameCounting.day !== day) nameCounting = { day, here: 0 };
  const stored = await env.SHARES.get("nd", { type: "json" });
  const before = stored && stored.day === day ? stored.n : 0;
  if (before + nameCounting.here >= NAMES_A_DAY) return null;
  return async () => {
    nameCounting.here++;
    if (nameCounting.here < NAMES_LUMP) return;
    const n = before + nameCounting.here;
    nameCounting.here = 0;
    try {
      await env.SHARES.put("nd", JSON.stringify({ day, n }));
    } catch (e) {
      // The change itself is made; the count is only approximate anyway.
    }
  };
}

const namesAtOnce = (own) => own.once.name !== false;
const nameBlocked = (own, name) => Object.hasOwn(own.block, name);

const nameStatus = (rec) => (rec.w ? "waiting" : "shown");

async function nameRead(name, request, env, cors) {
  // Nothing is read for what can never be a name.
  if (nameProblem(name)) return json(200, { held: true }, cors);
  if (!hasStore(env)) return json(500, { error: "setup" }, cors);
  if (!(await underLimit(request, "nread", NAME_READS))) return slowDown(cors, 3600);
  const [rec, own] = await Promise.all([getName(env, name), readOwn(env, OWNER_AGE_MS)]);
  // held: waiting or blocked. It cannot be taken, and nothing more is said.
  const held = nameBlocked(own, name) || (rec && rec.w);
  const response = json(200, held ? { held: true } : rec ? { code: rec.c } : { free: true }, cors);
  if (rec && !held) response.headers.set("Cache-Control", "public, max-age=30");
  return response;
}

// The body of a change, within its size and with only the fields named; or the refusal.
async function nameBody(request, fields, cors) {
  if (Number(request.headers.get("Content-Length") || 0) > 1000) return { no: json(413, { error: "too_big" }, cors) };
  const body = await readJson(request, 1000);
  if (body === undefined) return { no: json(413, { error: "too_big" }, cors) };
  if (!body || typeof body !== "object" || Array.isArray(body) || !Object.keys(body).every((k) => fields.includes(k))) {
    return { no: json(400, { error: "bad_data" }, cors) };
  }
  if (!isKey(body.secret)) return { no: json(400, { error: "bad_data" }, cors) };
  return { body };
}

const nameBad = (cors, field) => json(400, { error: "bad_field", field }, cors);
const nameTaken = (cors) => json(409, { error: "taken" }, cors);

// Writes a new name, then reads it again from the store: if somebody else's
// writing is there, they have it. false: taken.
async function claim(env, name, rec) {
  await putName(env, name, rec);
  const there = await env.SHARES.get("n:" + name, { type: "json" });
  if (there && there.k !== rec.k && there.u >= rec.u) {
    noteName(name, there);
    return false;
  }
  return true;
}

async function nameTake(request, env, cors) {
  if (!hasStore(env)) return json(500, { error: "setup" }, cors);
  // Before anything is read from the store.
  if (!(await underLimit(request, "ntry", NAME_TRIES))) return slowDown(cors, 3600);
  const { body, no } = await nameBody(request, ["name", "code", "secret"], cors);
  if (no) return no;
  const { name } = body;
  const why = nameProblem(name);
  if (why) return why === "reserved" ? nameTaken(cors) : nameBad(cors, "name");
  const code = nameCode(body.code);
  if (code === null) return nameBad(cors, "code");
  const k = await nameHash(name, body.secret);
  return nameLine(env, async () => {
    const [old, own] = await Promise.all([getName(env, name), readOwn(env)]);
    if (nameBlocked(own, name) || (old && old.k !== k)) return nameTaken(cors);
    // Sent again, after an answer that was lost.
    if (old && old.c === code) return json(200, { name, status: nameStatus(old) }, cors);
    const count = await nameRoom(env);
    if (!count) return json(429, { error: "full" }, cors);
    if (!(await underLimit(request, old ? "nchange" : "nname", old ? NAME_CHANGES : NAMES_EACH, DAY_MS))) return slowDown(cors, 86400);
    const now = Date.now();
    const rec = { c: code, k, at: old ? old.at : now, u: now };
    if (!namesAtOnce(own)) rec.w = 1;
    if (old) await putName(env, name, rec);
    else if (!(await claim(env, name, rec))) return nameTaken(cors);
    await count();
    return json(200, { name, status: nameStatus(rec) }, cors);
  });
}

async function nameChange(name, request, env, cors) {
  if (!hasStore(env)) return json(500, { error: "setup" }, cors);
  if (!(await underLimit(request, "nask", NAME_ASKS))) return slowDown(cors, 3600);
  const { body, no } = await nameBody(request, ["do", "secret", "code", "to"], cors);
  if (no) return no;
  const act = body.do;
  if (!["mine", "point", "rename", "delete"].includes(act)) return json(400, { error: "bad_data" }, cors);
  if (act !== "mine" && !(await underLimit(request, "ntry", NAME_TRIES))) return slowDown(cors, 3600);
  if (nameProblem(name)) return act === "mine" ? json(200, { mine: false }, cors) : notYours(cors);
  let code = null, to = "";
  if (act === "point" && (code = nameCode(body.code)) === null) return nameBad(cors, "code");
  if (act === "rename") {
    to = body.to;
    const why = nameProblem(to);
    if (why) return why === "reserved" ? nameTaken(cors) : nameBad(cors, "to");
  }
  const k = await nameHash(name, body.secret);
  return nameLine(env, async () => {
    const [rec, own] = await Promise.all([getName(env, name), readOwn(env, act === "mine" ? OWNER_AGE_MS : 0)]);
    // A wrong secret, a blocked name and no name at all are answered alike.
    if (!rec || nameBlocked(own, name) || rec.k !== k) return act === "mine" ? json(200, { mine: false }, cors) : notYours(cors);
    if (act === "mine") return json(200, { mine: true, code: rec.c, status: nameStatus(rec) }, cors);
    if (act === "point" && code === rec.c) return json(200, { name, status: nameStatus(rec) }, cors);
    if (act === "rename" && to === name) return json(200, { name, status: nameStatus(rec) }, cors);
    if (act === "delete") {
      // Not held back by the counts of the day: taking a name away must work.
      await dropName(env, name);
      return json(200, { ok: true }, cors);
    }
    if (!(await underLimit(request, "nchange", NAME_CHANGES, DAY_MS))) return slowDown(cors, 86400);
    const count = await nameRoom(env);
    if (!count) return json(429, { error: "full" }, cors);
    const next = { ...rec, u: Date.now() };
    if (code !== null) next.c = code;
    // Something new to show: it waits again while names wait for the owner.
    if (namesAtOnce(own)) delete next.w;
    else next.w = 1;
    if (act === "point") await putName(env, name, next);
    else {
      const other = await getName(env, to);
      next.k = await nameHash(to, body.secret);
      if (nameBlocked(own, to) || (other && other.k !== next.k)) return nameTaken(cors);
      if (!(await claim(env, to, next))) return nameTaken(cors);
      await dropName(env, name);
    }
    await count();
    return json(200, { name: to || name, status: nameStatus(next) }, cors);
  });
}

// ---------- names for books: the desk ----------

async function namesDesk(env) {
  const all = new Map();
  let cursor;
  do {
    const page = await env.SHARES.list({ prefix: "n:", cursor });
    for (const key of page.keys) if (key.metadata) all.set(key.name.slice(2), key.metadata);
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  for (const [name, mine] of namesWritten) {
    if (Date.now() - mine.t > SETTLE_MS) continue;
    if (!mine.rec) all.delete(name);
    else if (!all.has(name) || mine.rec.u > all.get(name).u) all.set(name, mine.rec);
  }
  const own = await readOwn(env);
  const rows = [...all].filter(([name]) => !nameBlocked(own, name)).map(([name, r]) => ({ name, code: r.c || "", at: r.at, u: r.u, waiting: !!r.w })).sort((a, b) => b.u - a.u);
  const shown = rows.filter((r) => !r.waiting);
  return json(200, {
    once: namesAtOnce(own),
    waiting: rows.filter((r) => r.waiting),
    shown: shown.slice(0, NAMES_SHOWN),
    total: shown.length,
    blocked: Object.entries(own.block).map(([name, at]) => ({ name, code: "", at, u: at })).sort((a, b) => b.u - a.u),
  }, {});
}

async function nameAct(request, env) {
  const body = await readJson(request, 300);
  const { action, name } = body || {};
  if (!["yes", "remove", "block", "unblock"].includes(action) || typeof name !== "string" || name.length > NAME_MAX || !NAME_SHAPE.test(name)) {
    return json(400, { error: "bad_data" }, {});
  }
  return nameLine(env, async () => {
    if (action === "block" || action === "unblock") {
      const answer = await changeBoard(env, async (board) => {
        if (action === "unblock" && !nameBlocked(board, name)) return { answer: json(404, { error: "not_found" }, {}) };
        if (action === "block") board.block = marked(board.block, name, Date.now(), NAMES_BLOCKED);
        else delete board.block[name];
        return { own: true, answer: json(200, { ok: true }, {}) };
      });
      if (action === "block") await dropName(env, name);
      return answer;
    }
    const rec = await getName(env, name);
    if (!rec) return json(404, { error: "not_found" }, {});
    if (action === "yes") {
      const next = { ...rec, u: Date.now() };
      delete next.w;
      await putName(env, name, next);
    } else await dropName(env, name);
    return json(200, { ok: true }, {});
  });
}

// ---------- free limits ----------

// Cloudflare's free limits, checked in its documentation on 2026-12-23. The
// daily ones start again at 00:00 UTC. They are for the whole account.
// [id, words, limit, kind: "" a count, "s" GB-s, "b" bytes of storage]
const BOOKS_A_DAY = 5000; // real books: searches and texts, everybody together
const LIMITS = [
  ["requests", "Calls to the servers (both together)", 100000, ""],
  ["kvRead", "Reads of long links and paintings", 100000, ""],
  ["kvWrite", "Saves of long links and paintings", 1000, ""],
  ["kvDelete", "Deletes (refused or removed paintings)", 1000, ""],
  ["kvList", "Lists (only this owner page)", 1000, ""],
  ["kvBytes", "Room used by long links and paintings", 1e9, "b"],
  ["doRequests", "Live lobby and visitors: requests", 100000, ""],
  ["doDuration", "Live lobby and visitors: running time", 13000, "s"],
  ["doRowsRead", "Live lobby and visitors: database reads", 5000000, ""],
  ["doRowsWritten", "Live lobby and visitors: database writes", 100000, ""],
  ["doBytes", "Room used by the live lobby and the visitors", 5e9, "b"],
  ["books", "Real books: searches and texts fetched today (the game's own limit)", BOOKS_A_DAY, ""],
  ["pToday", "Pictures handed in or changed today", PICTURES_A_DAY, ""],
  ["nToday", "Names taken or changed today (about)", NAMES_A_DAY, ""],
  ["fToday", "Books sent in today (Found by visitors)", FOUND_A_DAY, ""],
  ["fKept", "Books kept in Found by visitors", FOUND_MAX, ""],
];
const GRAPHQL = "https://api.cloudflare.com/client/v4/graphql";
const CACHE_MS = 300000;
const CACHE_FAILED_MS = 30000;
let usage = null; // { day, key, at, until, read }: the last answer from Cloudflare

// What this running instance has seen itself today. Best effort only.
let own = null;
function ownCounts() {
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  if (!own || own.day !== day) own = { day, since: now.getTime(), requests: 0, kvRead: 0, kvWrite: 0, kvDelete: 0, kvList: 0 };
  return own;
}

// The same env, with the store's operations counted, and finish(promise): what has
// begun goes on, also when the visitor has gone.
function counted(plain, ctx) {
  const env = ctx && ctx.waitUntil ? { ...plain, finish: (work) => ctx.waitUntil(work) } : plain;
  const kv = env.SHARES;
  if (!kv || typeof kv.getWithMetadata !== "function") return env;
  const count = (method, kind) => (...args) => {
    ownCounts()[kind]++;
    return kv[method](...args);
  };
  return {
    ...env,
    SHARES: {
      get: count("get", "kvRead"),
      getWithMetadata: count("getWithMetadata", "kvRead"),
      put: count("put", "kvWrite"),
      delete: count("delete", "kvDelete"),
      list: count("list", "kvList"),
    },
  };
}

// One part of the account's analytics. $from and $to are today's UTC date, or
// the first and last moment of it.
async function ask(token, account, type, variables, selection) {
  const query = "query($account: string!, $from: " + type + "!, $to: " + type + "!) { viewer { accounts(filter: {accountTag: $account}) { rows: " + selection + " } } }";
  let response;
  try {
    response = await fetch(GRAPHQL, {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ query, variables: { account, ...variables } }),
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
    });
  } catch (e) {
    throw new Error("Cloudflare did not answer.");
  }
  if (response.status === 401 || response.status === 403) throw new Error("Cloudflare refused the token. Check CF_ANALYTICS_TOKEN.");
  let body = null;
  try {
    body = await response.json();
  } catch (e) {}
  const wrong = body && body.errors && body.errors[0];
  if (wrong) throw new Error("Cloudflare says: " + String(wrong.message).replaceAll(token, "(token)").slice(0, 160));
  if (!response.ok) throw new Error("Cloudflare answered " + response.status + ".");
  const found = body && body.data && body.data.viewer.accounts[0];
  if (!found) throw new Error("No such account for this token. Check CF_ACCOUNT_ID.");
  return found.rows;
}

const total = (rows, field) => rows.reduce((sum, r) => sum + (Number(r.sum[field]) || 0), 0);

// Storage is a level, not a count: the newest day of each namespace, added up.
function newest(rows, field) {
  const latest = new Map();
  for (const r of rows) {
    const { namespaceId: space, date } = r.dimensions;
    const seen = latest.get(space);
    const value = Number(r.max[field]) || 0;
    if (!seen || date > seen.date) latest.set(space, { date, value });
    else if (date === seen.date) seen.value = Math.max(seen.value, value);
  }
  return [...latest.values()].reduce((sum, v) => sum + v.value, 0);
}

async function readAnalytics(token, account, day) {
  const dates = { from: day, to: day };
  const times = { from: day + "T00:00:00Z", to: day + "T23:59:59Z" };
  const since = new Date(Date.parse(day) - 3 * DAY_MS).toISOString().slice(0, 10);
  const span = { from: since, to: day };
  const today = "filter: {date_geq: $from, date_leq: $to}, limit: 1000";
  const parts = [
    ["Calls to the servers", "Time", times,
      "workersInvocationsAdaptive(filter: {datetime_geq: $from, datetime_leq: $to}, limit: 1000) { sum { requests } dimensions { scriptName } }",
      (rows) => ({ requests: total(rows, "requests") })],
    ["Store reads and saves", "Date", dates,
      "kvOperationsAdaptiveGroups(" + today + ") { sum { requests } dimensions { actionType } }",
      (rows) => {
        const of = (action) => total(rows.filter((r) => r.dimensions.actionType === action), "requests");
        return { kvRead: of("read"), kvWrite: of("write"), kvDelete: of("delete"), kvList: of("list") };
      }],
    ["Store room", "Date", span,
      "kvStorageAdaptiveGroups(" + today + ") { max { byteCount } dimensions { namespaceId date } }",
      (rows) => ({ kvBytes: newest(rows, "byteCount") })],
    // Cloudflare charges 20 incoming WebSocket messages (type "hibernation") as
    // one request, but its analytics count every message.
    ["Live lobby requests", "Date", dates,
      "durableObjectsInvocationsAdaptiveGroups(" + today + ") { sum { requests } dimensions { type } }",
      (rows) => {
        const messages = total(rows.filter((r) => /hibernat|websocket/i.test(r.dimensions.type)), "requests");
        return { doRequests: total(rows, "requests") - messages + Math.ceil(messages / 20) };
      }],
    ["Live lobby running time", "Date", dates,
      "durableObjectsPeriodicGroups(" + today + ") { sum { duration rowsRead rowsWritten } }",
      (rows) => ({ doDuration: total(rows, "duration"), doRowsRead: total(rows, "rowsRead"), doRowsWritten: total(rows, "rowsWritten") })],
    ["Live lobby room", "Date", span,
      "durableObjectsSqlStorageGroups(" + today + ") { max { storedBytes } dimensions { namespaceId date } }",
      (rows) => ({ doBytes: newest(rows, "storedBytes") })],
  ];
  const used = {};
  const problems = [];
  await Promise.all(parts.map(async ([name, type, variables, selection, sums]) => {
    try {
      Object.assign(used, sums(await ask(token, account, type, variables, selection)));
    } catch (err) {
      problems.push([name, err instanceof TypeError ? "Cloudflare's answer was not understood." : err.message]);
    }
  }));
  return { used, problems };
}

async function limits(env) {
  const now = Date.now();
  const day = new Date(now).toISOString().slice(0, 10);
  const resetAt = Date.parse(day) + DAY_MS;
  const token = typeof env.CF_ANALYTICS_TOKEN === "string" ? env.CF_ANALYTICS_TOKEN.trim() : "";
  const account = typeof env.CF_ACCOUNT_ID === "string" ? env.CF_ACCOUNT_ID.trim() : "";
  const rows = (used) => LIMITS.filter(([id]) => id in used).map(([id, label, max, kind]) => ({ id, label, max, kind, used: used[id] }));
  const fetched = await booksToday(env);
  const partial = (note) => ({ source: "own", now, resetAt, since: ownCounts().since, note, rows: rows({ ...ownCounts(), books: fetched }), problems: [] });

  if (!token && !account) {
    return partial("For the real totals of the whole account, add the Secret CF_ANALYTICS_TOKEN and the Text variable CF_ACCOUNT_ID to babel-share (steps in SETUP.md).");
  }
  if (!/^[\x21-\x7e]+$/.test(token)) return partial("CF_ANALYTICS_TOKEN is missing or has a space or odd character in it. Add it to babel-share as a Secret.");
  if (!/^[0-9a-f]{32}$/i.test(account)) return partial("CF_ACCOUNT_ID is missing or wrong: it is 32 letters and digits. Add it to babel-share as Text.");

  const key = account + " " + token;
  if (!usage || usage.day !== day || usage.key !== key || now >= usage.until) {
    const entry = { day, key, at: now, until: now + CACHE_MS, read: readAnalytics(token, account, day) };
    usage = entry;
    const done = entry.read.then((r) => { if (r.problems.length) entry.until = now + CACHE_FAILED_MS; });
    if (env.finish) env.finish(done);
  }
  const { at, read } = usage;
  const { used, problems } = await read;
  if (!Object.keys(used).length) {
    return { ...partial("Cloudflare's numbers could not be read, so only this store's own counts are shown."), problems };
  }
  return { source: "cloudflare", now, at, resetAt, rows: rows({ ...used, books: fetched }), problems };
}

// ---------- real books ----------
//
// The game searches free collections for real books and opens links that people
// paste. The visitor's browser asks a source itself where the source lets it;
// otherwise it asks here. This is not an open relay: GET only, only from the
// game's page, only the addresses below (or a public https address that was
// pasted), only text and EPUB answers, at most 10 MB and two minutes. Nothing of
// the visitor is passed on, and nothing is kept or logged about who asked for
// what. Project Gutenberg's own site is for people only and is never fetched;
// its books come from the copies at the Internet Archive.
//
//   /b/ia/search?q=<words>&l=<language>   search the Internet Archive
//   /b/pg/search?q=<words>&l=<language>   the same among the Project Gutenberg copies
//   /b/pg/number/<n>                      the copy of Project Gutenberg book n
//   /b/ia/meta/<item>                     what an item holds
//   /b/ia/file/<item>/<file>              one text of an item
//   /b/link?u=<https address>             a pasted link
const BOOKS_LUMP = 50; // how many an instance counts before it adds them to the store
const BOOK_SEARCHES_PER_HOUR = 60;
const BOOK_TEXTS_PER_HOUR = 20;
const BOOK_MAX = 10485760;
const BOOK_MS = 20000; // until a source answers
const BOOK_BODY_MS = 120000; // until the whole of it has come
const BOOK_PIECE = 65536;
const BOOK_KEEP = 2097152; // no larger text goes to the cache: until it is there it takes memory
const BOOK_HOPS = 3; // redirects
const BOOK_AGENT = "LibraryOfBabelGame/1.0 (+https://vikkitor93-coder.github.io/library-of-Babel/)";
const BOOK_ITEM = /^[A-Za-z0-9][A-Za-z0-9._@-]{0,119}$/;
const BOOK_FILE = /\.(txt|md|html?|epub)$/i;
const BOOK_LANGS = {
  en: "eng English", is: "ice isl Icelandic", de: "ger deu German", fr: "fre fra French", es: "spa Spanish",
  it: "ita Italian", pt: "por Portuguese", nl: "dut nld Dutch", da: "dan Danish", sv: "swe Swedish",
  no: "nor Norwegian", la: "lat Latin",
};
const IA_STORAGE = /^(ia|dn)\d+\.(us|ca)\.archive\.org$/;
// Names that only mean something inside a network, and hosts this server must not ask.
const INSIDE_NAMES = /(^|\.)(localhost|local|localdomain|internal|intranet|private|corp|home|lan|arpa|onion|invalid|test)$/;
// (workers.dev: this Worker itself under its other names, and its neighbours.)
const NEVER_ASK = /(^|\.)(gutenberg\.org|gutenberg\.net|pglaf\.org|gutendex\.com|workers\.dev)$/;

let bookCount = null; // { day, stored, fresh, asked }

function bookDay() {
  const day = new Date().toISOString().slice(0, 10);
  if (!bookCount || bookCount.day !== day) bookCount = { day, stored: 0, fresh: 0, asked: false };
  return bookCount;
}

async function storedBooks(env, day) {
  const kept = await env.SHARES.get("bday", { type: "json" });
  return kept && kept.day === day ? Number(kept.n) || 0 : 0;
}

async function booksToday(env) {
  const count = bookDay();
  if (hasStore(env)) count.stored = Math.max(count.stored, await storedBooks(env, count.day));
  return count.stored + count.fresh;
}

// Counts one; false when the day's total is used up.
async function bookFits(env) {
  const count = bookDay();
  if (!count.asked && hasStore(env)) {
    count.asked = true;
    try { count.stored = await storedBooks(env, count.day); } catch (e) {}
  }
  if (count.stored + count.fresh >= BOOKS_A_DAY) return false;
  count.fresh++;
  if (count.fresh >= BOOKS_LUMP && hasStore(env)) {
    const lump = count.fresh;
    count.fresh = 0;
    count.stored += lump;
    try {
      count.stored = Math.max(count.stored, (await storedBooks(env, count.day)) + lump);
      await env.SHARES.put("bday", JSON.stringify({ day: count.day, n: count.stored }));
    } catch (e) {} // the store's free writes may be used up; the count in memory stays
  }
  return true;
}

class BookProblem extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

// A host written as a name that means the same everywhere: not an address, not a
// name from inside a network. The URL parser has already turned every way of
// writing a number (2130706433, 0x7f.1) into four parts.
function openName(host) {
  return !host.startsWith("[") && !/^[\d.]+$/.test(host) && host.includes(".") && !host.endsWith(".") && !INSIDE_NAMES.test(host);
}

function privateAddress(ip) {
  if (ip.includes(":")) {
    // Only ordinary global addresses (2000::/3), without the ranges that carry an IPv4 address inside.
    const a = ip.toLowerCase();
    return !/^[23][0-9a-f]{3}:/.test(a) || /^2002:/.test(a) || /^2001:(0{1,4})?:/.test(a) || /^2001:0?db8:/.test(a);
  }
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return true;
  const [a, b, c] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b < 32) || (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) || (a === 203 && b === 0 && c === 113);
}

// A pasted address, or one a redirect leads to: public, https, written as a name.
async function publicAddress(url, own, signal) {
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || url.username || url.password || url.port) throw new BookProblem(400, "refused");
  if (!openName(host) || NEVER_ASK.test(host) || host === own) throw new BookProblem(400, "refused");
  let found = 0;
  for (const type of ["A", "AAAA"]) {
    let answer = null;
    try {
      const r = await fetch("https://cloudflare-dns.com/dns-query?name=" + encodeURIComponent(host) + "&type=" + type, {
        headers: { Accept: "application/dns-json" }, signal,
      });
      answer = r.ok ? await r.json() : null;
    } catch (e) {
      if (signal.aborted) throw new BookProblem(504, "slow");
    }
    if (!answer) throw new BookProblem(502, "down");
    for (const record of answer.Answer || []) {
      if (record.type !== 1 && record.type !== 28) continue; // (CNAME lines lead to these)
      if (privateAddress(String(record.data))) throw new BookProblem(400, "refused");
      found++;
    }
  }
  if (!found) throw new BookProblem(404, "gone");
}

// Asks, following at most BOOK_HOPS redirects; check(url) has to pass every step.
async function bookAsk(first, check, signal) {
  let url = new URL(first);
  for (let hop = 0; ; hop++) {
    await check(url);
    let r;
    try {
      r = await fetch(url.href, { method: "GET", redirect: "manual", signal, headers: { "User-Agent": BOOK_AGENT, "Accept-Encoding": "identity", Accept: "text/*, application/epub+zip, application/json;q=0.9, */*;q=0.1" } });
    } catch (e) {
      throw new BookProblem(signal.aborted ? 504 : 502, signal.aborted ? "slow" : "down");
    }
    if (r.status < 300 || r.status >= 400) return { r, url };
    const to = r.headers.get("Location");
    if (r.body) await r.body.cancel();
    if (!to || hop >= BOOK_HOPS) throw new BookProblem(502, "down");
    try { url = new URL(to, url); } catch (e) { throw new BookProblem(502, "down"); }
  }
}

function bookType(type, url, json) {
  const kind = type.split(";")[0].trim().toLowerCase();
  if (json) return kind === "application/json" || kind === "text/json" || kind === "text/javascript" || kind === "application/javascript";
  if (/^(text\/(plain|html|markdown|x-markdown)|application\/(xhtml\+xml|epub\+zip))$/.test(kind)) return true;
  // Some servers call every file "a file"; then its name has to say what it is.
  return (kind === "" || kind === "application/octet-stream" || kind === "application/zip") && BOOK_FILE.test(url.pathname);
}

// Every answer goes through here. What a source tells about its length is not
// proof (it can name one length and send another), and the time limit of the
// request ends when the answer begins, so length and time are held here. A told
// length is checked by the platform itself. Without one the bytes are counted in
// large pieces: small ones would use up the free plan's processor time.
function guarded(body, length) {
  const signal = AbortSignal.timeout(BOOK_BODY_MS);
  if (length && typeof FixedLengthStream === "function") {
    const gate = new FixedLengthStream(length);
    body.pipeTo(gate.writable, { signal }).catch(() => {});
    return gate.readable;
  }
  const platform = typeof IdentityTransformStream === "function"; // (not in Node, where the tests run)
  const gate = platform ? new IdentityTransformStream() : new TransformStream();
  const reader = platform ? body.getReader({ mode: "byob" }) : body.getReader();
  const writer = gate.writable.getWriter();
  const pass = async () => {
    let room = new ArrayBuffer(BOOK_PIECE);
    let total = 0;
    for (;;) {
      const { value, done } = platform ? await reader.readAtLeast(BOOK_PIECE, new Uint8Array(room)) : await reader.read();
      if (value && value.byteLength) {
        total += value.byteLength;
        if (total > (length || BOOK_MAX)) throw new Error("too big");
        await writer.write(value);
        room = value.buffer;
      }
      if (done) return writer.close();
    }
  };
  const late = new Promise((_, stop) => signal.addEventListener("abort", () => stop(new Error("slow"))));
  Promise.race([pass(), late]).catch((err) => {
    writer.abort(err).catch(() => {});
    reader.cancel(err).catch(() => {});
  });
  return gate.readable;
}

const toldLength = (headers) => (/^\d{1,15}$/.test(headers.get("Content-Length") || "") ? Number(headers.get("Content-Length")) : 0);

function bookAnswer(body, type, length, cors) {
  const headers = {
    ...cors,
    "Content-Type": "application/octet-stream",
    "Content-Disposition": 'attachment; filename="book"',
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "Cache-Control": "no-store",
    "X-Book-Type": type.replace(/[^\x20-\x7e]/g, "").slice(0, 100),
    "Access-Control-Expose-Headers": "Content-Length, X-Book-Type",
  };
  if (length) headers["Content-Length"] = String(length);
  return new Response(body, { status: 200, headers });
}

function iaSearch(query, lang, gutenberg) {
  const words = query.normalize("NFC").split(/[^\p{L}\p{N}]+/u).filter((w) => w && !/^(AND|OR|NOT|TO)$/.test(w)).slice(0, 8);
  if (!words.length) throw new BookProblem(400, "refused");
  const w = words.join(" ");
  const q = [
    "(title:(" + w + ") OR creator:(" + w + "))",
    "mediatype:texts",
    "format:(DjVuTXT OR Text)",
    "-collection:(inlibrary OR printdisabled OR lendinglibrary)",
    "-access-restricted-item:true",
    gutenberg ? "collection:gutenberg" : "-collection:gutenberg",
  ];
  if (Object.hasOwn(BOOK_LANGS, lang)) q.push("language:(" + [lang, ...BOOK_LANGS[lang].split(" ")].join(" OR ") + ")");
  return "https://archive.org/advancedsearch.php?q=" + encodeURIComponent(q.join(" AND ")) +
    ["identifier", "title", "creator", "date", "language", "licenseurl", "possible-copyright-status", "collection", "imagecount"].map((f) => "&fl[]=" + f).join("") +
    "&sort[]=downloads+desc&rows=15&output=json";
}

// Which address a /b/ path stands for, and what its redirects may lead to.
function bookRoute(url, signal) {
  const path = url.pathname.slice(3);
  const only = (ok) => async (to) => { if (to.protocol !== "https:" || to.username || to.password || to.port || !ok(to)) throw new BookProblem(502, "down"); };
  const archive = (start) => only((to) => to.hostname === "archive.org" && to.pathname.startsWith(start));
  let m;
  if ((m = /^(ia|pg)\/search$/.exec(path))) {
    const to = iaSearch((url.searchParams.get("q") || "").slice(0, 200), url.searchParams.get("l") || "", m[1] === "pg");
    return { to, json: true, check: archive("/advancedsearch.php") };
  }
  if ((m = /^pg\/number\/([1-9]\d{0,4})$/.exec(path))) {
    const q = "collection:gutenberg AND identifier:*" + m[1].padStart(5, "0") + "gut";
    return { to: "https://archive.org/advancedsearch.php?q=" + encodeURIComponent(q) + "&fl[]=identifier&fl[]=title&fl[]=creator&rows=1&output=json", json: true, check: archive("/advancedsearch.php") };
  }
  if ((m = /^ia\/meta\/([^/]+)$/.exec(path)) && BOOK_ITEM.test(m[1])) {
    return { to: "https://archive.org/metadata/" + m[1], json: true, check: archive("/metadata/") };
  }
  if ((m = /^ia\/file\/([^/]+)\/(.+)$/.exec(path)) && BOOK_ITEM.test(m[1])) {
    const item = m[1];
    let parts;
    try { parts = m[2].split("/").map(decodeURIComponent); } catch (e) { return null; }
    if (parts.some((p) => !p || p === "." || p === ".." || /[\\\/\x00-\x1f]/.test(p)) || !BOOK_FILE.test(parts[parts.length - 1])) return null;
    const check = only((to) =>
      (to.hostname === "archive.org" && to.pathname.startsWith("/download/" + item + "/")) ||
      (IA_STORAGE.test(to.hostname) && new RegExp("^/\\d+/items/" + item.replace(/\./g, "\\.") + "/").test(to.pathname)));
    return { to: "https://archive.org/download/" + item + "/" + parts.map(encodeURIComponent).join("/"), check, text: true, keep: true };
  }
  if (path === "link") {
    let to;
    try { to = new URL((url.searchParams.get("u") || "").slice(0, 2000)); } catch (e) { throw new BookProblem(400, "refused"); }
    to.hash = "";
    return { to: to.href, check: (next) => publicAddress(next, url.hostname, signal), text: true };
  }
  return null;
}

async function books(request, env, ctx, origin) {
  if (request.method !== "GET") return json(405, { error: "method" }, { Allow: "GET, OPTIONS" });
  if (!originAllowed(origin)) return json(403, { error: "origin" }, { Vary: "Origin" });
  const cors = { "Access-Control-Allow-Origin": origin, Vary: "Origin" };
  const url = new URL(request.url);
  const signal = AbortSignal.timeout(BOOK_MS);
  try {
    const route = bookRoute(url, signal);
    if (!route) return json(404, { error: "not_found" }, cors);
    const fits = route.text
      ? await underLimit(request, "btext", BOOK_TEXTS_PER_HOUR)
      : await underLimit(request, "bsearch", BOOK_SEARCHES_PER_HOUR);
    if (!fits) return json(429, { error: "slow_down" }, { ...cors, "Retry-After": "3600" });
    if (!(await bookFits(env))) return json(429, { error: "day" }, cors);

    // A text of the Internet Archive that was just fetched is kept at Cloudflare for a day.
    // (The key holds the item and file only, nothing of who asked.)
    const cache = route.keep && typeof caches !== "undefined" ? caches.default : null;
    const key = cache && new Request(url.origin + url.pathname);
    if (cache) {
      const hit = await cache.match(key);
      if (hit) return bookAnswer(hit.body, hit.headers.get("X-Book-Type") || "", toldLength(hit.headers), cors);
    }

    const { r, url: last } = await bookAsk(route.to, route.check, signal);
    const drop = async (status, code) => { if (r.body) await r.body.cancel(); throw new BookProblem(status, code); };
    if (r.status === 404 || r.status === 410 || r.status === 401 || r.status === 403) await drop(404, "gone");
    if (r.status !== 200 || !r.body) await drop(502, "down");
    const type = r.headers.get("Content-Type") || "";
    if (!bookType(type, last, route.json)) await drop(route.json ? 502 : 415, route.json ? "down" : "not_text");
    // A compressed answer is opened on the way, so its told length is not the length that goes out.
    const packed = !["", "identity"].includes(r.headers.get("Content-Encoding") || "");
    const length = packed ? 0 : toldLength(r.headers);
    if (length > BOOK_MAX) await drop(413, "too_big");

    let body = guarded(r.body, length);
    if (cache && ctx && length && length <= BOOK_KEEP) {
      const [out, copy] = body.tee();
      body = out;
      // Kept in the form in which it goes out: a file, never a page.
      const kept = bookAnswer(copy, type, length, {});
      kept.headers.set("Cache-Control", "public, max-age=86400");
      ctx.waitUntil(cache.put(key, kept).catch(() => {}));
    }
    return bookAnswer(body, type, length, cors);
  } catch (err) {
    if (err instanceof BookProblem) return json(err.status, { error: err.code }, cors);
    throw err;
  }
}

function ownerPage() {
  const nonce = crypto.randomUUID().replaceAll("-", "");
  return new Response(OWNER_HTML.replaceAll("NONCE", nonce), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy":
        "default-src 'none'; script-src 'nonce-" + nonce + "'; style-src 'nonce-" + nonce + "'; connect-src 'self'; " +
        "base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

// Everything typed by visitors is put on this page with textContent only.
const OWNER_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Painting wall: owner</title>
<style nonce="NONCE">
body{margin:0;padding:12px;background:#15120e;color:#eee6d6;font:16px/1.4 system-ui,sans-serif}
main{max-width:520px;margin:0 auto}
h1{font-size:20px;margin:0 0 12px}h2{font-size:17px;margin:22px 0 8px}
input,button{font:inherit;box-sizing:border-box;min-height:48px;border-radius:8px;border:1px solid #8a7a5c}
input{width:100%;padding:8px 12px;background:#221d16;color:inherit;margin-bottom:8px}
button{padding:8px 12px;background:#33291c;color:inherit}button:disabled{opacity:.5}
#open,#refresh,#rebuild{width:100%;margin-bottom:8px}
.card{border:1px solid #4a3f2e;border-radius:10px;padding:10px;margin-bottom:12px}
canvas{display:block;width:100%;aspect-ratio:1;object-fit:contain;background:#000}
.title{font-weight:600;margin-top:8px;overflow-wrap:anywhere}
.info{color:#b7ab93;font-size:14px;overflow-wrap:anywhere}
.row{display:flex;gap:8px;margin-top:8px}.row button{flex:1;min-width:0}
#limits{border:1px solid #4a3f2e;border-radius:10px;padding:10px;margin-bottom:12px}
#limits h3{font-size:17px;margin:0 0 4px}
.lim{margin-top:10px}.lim div:first-child{display:flex;gap:8px;justify-content:space-between;font-size:14px}
.lim div:first-child span:first-child{min-width:0;overflow-wrap:anywhere}.lim div:first-child span:last-child{white-space:nowrap}
.bar{height:10px;border-radius:5px;background:#2b251c;overflow:hidden;margin-top:3px}
.bar i{display:block;height:100%;background:#7fa66a}
.warn{color:#f0b040}.warn .bar i{background:#e0982a}
.bad{color:#ff7b6b}.bad .bar i{background:#e0503f}
#relimit,#switch,#seen,#nswitch,#nblockgo{width:100%;margin-top:10px}#nblock{margin-top:10px}#names h3{font-size:17px;margin:0 0 4px}
#mode{border:1px solid #4a3f2e;border-radius:10px;padding:10px;margin-bottom:12px}
.new{display:inline-block;margin-right:6px;padding:0 6px;border-radius:5px;background:#f0b040;color:#15120e;font-size:13px}
[hidden]{display:none!important}
</style></head><body><main>
<h1>Painting wall</h1>
<div id="login">
<input id="key" type="password" autocomplete="off" placeholder="Owner key" aria-label="Owner key">
<button id="open" type="button">Open</button>
</div>
<p id="say" role="status"></p>
<div id="panel" hidden>
<section id="mode">
<div id="now"></div>
<div class="info" id="nowmore"></div>
<button id="switch" type="button"></button>
<button id="seen" type="button" hidden></button>
</section>
<section id="limits">
<h3>Free limits today</h3>
<div class="info" id="reset"></div>
<div class="info" id="source" role="status">Reading...</div>
<div id="bars"></div>
<div class="info" id="problems"></div>
<p class="info">A daily limit that runs out stops only that part until midnight UTC (the calls limit stops both servers). Room used does not reset.</p>
<button id="relimit" type="button">Refresh limits</button>
</section>
<button id="refresh" type="button">Refresh</button>
<button id="rebuild" type="button" hidden>Rebuild the wall</button>
<section id="names" class="card">
<h3>Names for books</h3>
<div class="info" id="nnow"></div>
<button id="nswitch" type="button"></button>
<input id="nblock" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="A name to block" aria-label="A name to block">
<button id="nblockgo" type="button">Block this name</button>
<div id="nlist"></div>
</section>
<h2 id="hw"></h2><div id="waiting"></div>
<h2 id="hr"></h2><div id="reported"></div>
<h2 id="hs"></h2><div id="shown"></div>
</div>
</main>
<script nonce="NONCE">
(function () {
  "use strict";
  var key = "", busy = false, auto = true, seen = 0, pictures = new Map();
  var $ = function (id) { return document.getElementById(id); };
  var WHY = { key: "Wrong key.", setup: "The Worker is not set up: check SHARES and OWNER_KEY.", slow_down: "Too many wrong keys. Wait 15 minutes.",
    full: "The free daily limit is used up.", busy: "The store is busy. Try again.", wait: "Wait two minutes after the last change, then rebuild.",
    gone: "That painting was already refused or removed.", wall_full: "The wall is full. Remove something first." };

  function call(path, body) {
    var options = { headers: { Authorization: "Bearer " + key }, cache: "no-store" };
    if (body !== undefined) { options.method = "POST"; options.body = JSON.stringify(body); }
    return fetch(path, options).then(function (r) {
      if (r.ok) return r;
      return r.json().catch(function () { return {}; }).then(function (e) { throw new Error(WHY[e.error] || "Failed (" + r.status + ")."); });
    }, function () { throw new Error("No connection."); });
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function say(text) { $("say").textContent = text; }

  function paint(canvas, id) {
    if (!pictures.has(id)) pictures.set(id, call("/owner/preview/" + id).then(function (r) { return r.arrayBuffer(); }));
    pictures.get(id).then(function (buffer) {
      var u = new Uint8Array(buffer), w = u[0] * 256 + u[1], h = u[2] * 256 + u[3];
      canvas.width = w; canvas.height = h;
      var c = canvas.getContext("2d"), image = c.createImageData(w, h);
      for (var i = 0; i < w * h; i++) {
        var v = (i % 2 ? u[4 + (i >> 1)] & 15 : u[4 + (i >> 1)] >> 4) * 17;
        image.data.set([v, v, v, 255], i * 4);
      }
      c.putImageData(image, 0, 0);
      canvas.dataset.drawn = "1";
    }).catch(function () { pictures.delete(id); });
  }

  // A GIF moves here too. Its file: width, height, frames, a time for each, dots.
  function move(canvas, id) {
    var name = "film:" + id;
    if (!pictures.has(name)) pictures.set(name, call("/owner/film/" + id).then(function (r) { return r.arrayBuffer(); }));
    pictures.get(name).then(function (buffer) {
      var u = new Uint8Array(buffer), w = u[0] * 256 + u[1], h = u[2] * 256 + u[3], n = u[4] * 256 + u[5];
      var step = Math.ceil(w * h / 2), start = 6 + 2 * n, at = 0;
      function show() {
        if (!canvas.isConnected) return;
        canvas.width = w; canvas.height = h;
        var c = canvas.getContext("2d"), image = c.createImageData(w, h), from = start + at * step;
        for (var i = 0; i < w * h; i++) {
          var v = (i % 2 ? u[from + (i >> 1)] & 15 : u[from + (i >> 1)] >> 4) * 17;
          image.data.set([v, v, v, 255], i * 4);
        }
        c.putImageData(image, 0, 0);
        canvas.dataset.drawn = "1";
        canvas.dataset.shot = at;
        var wait = u[6 + 2 * at] * 256 + u[7 + 2 * at];
        at = (at + 1) % n;
        setTimeout(show, wait);
      }
      show();
    }).catch(function () { pictures.delete(name); paint(canvas, id); });
  }

  function button(label, action, p, sure) {
    var b = el("button", "", label), armed = false;
    b.type = "button";
    b.onclick = function () {
      if (sure && !armed) {
        armed = true; b.textContent = "Tap again";
        setTimeout(function () { armed = false; b.textContent = label; }, 3000);
        return;
      }
      run(function () { return call("/owner/act", { action: action, id: p.id }); });
    };
    return b;
  }

  function card(p, kind) {
    var box = el("div", "card"), canvas = el("canvas"), row = el("div", "row");
    box.dataset.id = p.id;
    if (p.shots) move(canvas, p.id);
    else paint(canvas, p.id);
    var title = el("div", "title", p.title);
    if (p.auto && !p.looked && p.at > seen) { title.prepend(el("span", "new", "NEW")); box.dataset.fresh = "1"; }
    box.append(canvas, title,
      el("div", "info", (p.painter || "no name") + ", " + p.across + " x " + p.down + " pages" + (p.shots ? ", GIF of " + p.frames + " frames" : "") + (p.pin ? ", pinned" : "")),
      el("div", "info", p.code));
    if (kind !== "shown") row.append(button("Approve", "approve", p), button("Refuse", "refuse", p, true));
    if (kind === "shown") row.append(p.pin ? button("Unpin", "unpin", p) : button("Pin", "pin", p));
    if (kind !== "waiting") row.append(button("Remove", "remove", p, true));
    box.append(row);
    return box;
  }

  var namesOnce = true;
  function nact(label, action, name, sure) {
    var b = el("button", "", label), armed = false;
    b.type = "button";
    b.onclick = function () {
      if (sure && !armed) {
        armed = true; b.textContent = "Tap again";
        setTimeout(function () { armed = false; b.textContent = label; }, 3000);
        return;
      }
      run(function () { return call("/owner/nact", { action: action, name: name }); });
    };
    return b;
  }
  function nameCards(data) {
    var out = [];
    [["waiting", "Waiting"], ["shown", "In use"], ["blocked", "Blocked"]].forEach(function (s) {
      var list = data[s[0]];
      if (!list.length) return;
      out.push(el("div", "title", s[1] + " (" + (s[0] === "shown" ? data.total : list.length) + ")"));
      list.forEach(function (n) {
        var box = el("div", "card"), row = el("div", "row");
        box.dataset.name = n.name;
        box.append(el("div", "title", n.name));
        if (n.code) box.append(el("div", "info", n.code));
        if (s[0] === "blocked") row.append(nact("Unblock", "unblock", n.name));
        else {
          if (s[0] === "waiting") row.append(nact("Approve", "yes", n.name));
          row.append(nact("Remove", "remove", n.name, true), nact("Block", "block", n.name, true));
        }
        box.append(row);
        out.push(box);
      });
    });
    return out;
  }
  function names() {
    return call("/owner/names").then(function (r) { return r.json(); }).then(function (data) {
      namesOnce = data.once;
      $("nnow").textContent = "New names: " + (namesOnce ? "work at once" : "wait for me");
      $("nswitch").textContent = namesOnce ? "Make names wait for me" : "Let names work at once";
      $("nlist").replaceChildren.apply($("nlist"), nameCards(data));
    }).catch(function () { $("nnow").textContent = "Names not read."; });
  }

  function load() {
    return call("/owner/list").then(function (r) { return r.json(); }).then(function (data) {
      auto = data.auto; seen = data.seen;
      $("now").textContent = "New pictures: " + (auto ? "show at once" : "wait for me");
      $("nowmore").textContent = auto
        ? "They hang on the wall as soon as they are sent. NEW marks those you have not looked at."
        : "They stay off the wall until you approve them.";
      $("switch").textContent = auto ? "Make them wait for me" : "Show them at once";
      [["waiting", "hw", "Waiting"], ["reported", "hr", "Reported and hidden"], ["shown", "hs", "On the wall"]].forEach(function (s) {
        var list = data[s[0]];
        $(s[1]).textContent = s[2] + " (" + list.length + ")";
        $(s[0]).replaceChildren.apply($(s[0]), list.map(function (p) { return card(p, s[0]); }));
      });
      var fresh = document.querySelectorAll(".card[data-fresh]").length;
      $("seen").hidden = !fresh;
      $("seen").textContent = "Mark all " + fresh + " NEW as seen";
      $("rebuild").hidden = !data.wrong;
      say(data.wrong ? "The wall does not match the saved paintings (" + data.wrong + "). Rebuild it." : "");
      var first = $("panel").hidden;
      $("login").hidden = true;
      $("panel").hidden = false;
      if (first) limits();
      names();
    });
  }

  var resetAt = 0, skew = 0, reading = false;
  function number(n) { return Math.round(n).toLocaleString("en-US"); }
  function size(n) { if (n < 1e5) return +(n / 1e3).toFixed(0) + " KB"; return n >= 1e9 ? +(n / 1e9).toFixed(2) + " GB" : +(n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + " MB"; }
  function countdown() {
    if (!resetAt) return;
    var left = resetAt - (Date.now() + skew);
    if (left <= 0) { $("reset").textContent = "A new day has started. Refresh the limits."; return; }
    var min = Math.ceil(left / 60000);
    $("reset").textContent = "Resets at 00:00 UTC, in " + Math.floor(min / 60) + " h " + (min % 60) + " min.";
  }
  function bar(l, atLeast) {
    var percent = l.used / l.max * 100, box = el("div", "lim" + (percent >= 90 ? " bad" : percent >= 70 ? " warn" : ""));
    var used = l.kind === "b" ? size(l.used) : number(l.used);
    var max = l.kind === "b" ? size(l.max) : number(l.max) + (l.kind === "s" ? " GB\\u2011s" : "");
    var shown = percent > 0 && percent < 1 ? "<1%" : Math.floor(percent) + "%";
    var head = el("div"), track = el("div", "bar"), fill = el("i");
    head.append(el("span", "", l.label + ": " + (atLeast ? "at least " : "") + used + " of " + max), el("span", "", shown));
    fill.style.width = Math.min(100, percent) + "%";
    track.append(fill);
    box.dataset.id = l.id;
    box.append(head, track);
    return box;
  }
  function limits() {
    if (reading) return;
    reading = true;
    $("relimit").disabled = true;
    $("source").textContent = "Reading...";
    call("/owner/limits").then(function (r) { return r.json(); }).then(function (d) {
      var mine = d.source === "own";
      resetAt = d.resetAt;
      skew = d.now - Date.now();
      countdown();
      $("source").textContent = mine
        ? "PARTIAL: only what this running copy of the store has seen since " + new Date(d.since).toISOString().slice(11, 16) + " UTC. The true numbers are higher, and the live lobby is not counted. " + d.note
        : "Cloudflare's own numbers for the whole account, read " + Math.max(0, Math.round((d.now - d.at) / 60000)) + " min ago (kept 5 minutes; they can lag a few minutes).";
      $("bars").replaceChildren.apply($("bars"), d.rows.map(function (l) { return bar(l, mine); }));
      $("problems").replaceChildren.apply($("problems"), d.problems.map(function (p) { return el("div", "warn", p[0] + ": not read. " + p[1]); }));
    }).catch(function (e) { $("source").textContent = "Limits not read. " + e.message; }).then(function () {
      reading = false;
      $("relimit").disabled = false;
    });
  }
  setInterval(countdown, 30000);
  $("relimit").onclick = limits;

  // One request at a time, so two changes never write the wall together.
  function run(first) {
    if (busy) return;
    busy = true;
    document.querySelectorAll("button:not(#relimit)").forEach(function (b) { b.disabled = true; });
    say("Working...");
    (first ? first().then(load) : load()).catch(function (e) { say(e.message); }).then(function () {
      busy = false;
      document.querySelectorAll("button:not(#relimit)").forEach(function (b) { b.disabled = false; });
    });
  }

  $("open").onclick = function () {
    key = $("key").value.trim();
    if (!/^[ -~]+$/.test(key)) { say(WHY.key); return; }
    $("key").value = "";
    run();
  };
  $("key").onkeydown = function (e) { if (e.key === "Enter") $("open").click(); };
  $("refresh").onclick = function () { run(); };
  $("switch").onclick = function () { run(function () { return call("/owner/setting", { auto: !auto }); }); };
  $("seen").onclick = function () { run(function () { return call("/owner/seen", {}); }); };
  $("rebuild").onclick = function () { run(function () { return call("/owner/rebuild", {}); }); };
  $("nswitch").onclick = function () { run(function () { return call("/owner/fswitch", { kind: "name", on: !namesOnce }); }); };
  $("nblockgo").onclick = function () {
    var v = $("nblock").value.trim().toLowerCase();
    if (v) run(function () { return call("/owner/nact", { action: "block", name: v }).then(function (r) { $("nblock").value = ""; return r; }); });
  };
})();
</script></body></html>`;

// ---------- the desk in the game ----------

// The game sends { w: the key as typed } and gets back a token that lasts an
// hour, and the code of the desk. After that it sends { t: token, p: call, b: body }
// for the same calls as /owner makes. Every refusal is the answer of an unknown
// path. No Authorization header, so the browser asks nothing beforehand.
// Wrong keys, here and at /owner together: 5 per visitor and 100 in all, each 15 minutes, kept in the memory
// of one running instance (the free KV limits allow too few writes to keep them
// there). A visitor who has used them up is refused with the right key too.
const DOOR = "/q";
const TRIES_EACH = 5;
const TRIES_ALL = 100;
const TRIES_MS = 900000;
const TOKEN_MS = HOUR_MS;
const NOTHING_MS = 600;
const tries = new Map(); // salted hash of the address, or "" for everyone -> { until, count }

// The answer of an unknown path. The wait is the same for all of them, so a wrong
// key cannot be told from a path that is not there.
async function nothing() {
  await new Promise((done) => setTimeout(done, NOTHING_MS));
  return json(404, { error: "not_found" }, { "Access-Control-Allow-Origin": "*" });
}

// May this caller in, now that its key has been compared? null: no tries are
// left, whatever the key was. false: a wrong key, and it has been counted. Right
// keys are not counted. Nothing is awaited between reading and adding, so tries
// sent together all count.
async function mayEnter(request, right) {
  if (!salt) salt = crypto.randomUUID();
  const who = await sha(salt + address(request));
  const now = Date.now();
  if (tries.size > 5000) for (const [k, v] of tries) if (now >= v.until) tries.delete(k);
  const live = (k) => {
    const e = tries.get(k);
    return e && now < e.until ? e : { until: now + TRIES_MS, count: 0 };
  };
  const mine = live(who);
  const all = live("");
  if (mine.count >= TRIES_EACH || all.count >= TRIES_ALL) return null;
  if (right) return true;
  mine.count++;
  all.count++;
  tries.set(who, mine);
  tries.set("", all);
  return false;
}

async function mac(key, text) {
  const bytes = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", bytes.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(new Uint8Array(await crypto.subtle.sign("HMAC", k, bytes.encode(text))));
}

async function sign(key, until) {
  return until + "." + (await mac(await mac(key, "babel desk token 1"), "desk until " + until));
}

async function goodToken(token, key) {
  const m = /^(\d{13})\.[0-9a-f]{64}$/.exec(token);
  if (!m) return false;
  const until = Number(m[1]);
  const now = Date.now();
  return until > now && until <= now + TOKEN_MS + 60000 && sameKey(token, await sign(key, until));
}

async function door(request, env, origin) {
  const key = ownerKey(env);
  if (!originAllowed(origin) || !key || !hasStore(env)) return nothing();
  const raw = await readLimited(request.body, 4000);
  let body = null;
  try {
    body = JSON.parse(new TextDecoder().decode(raw));
  } catch (e) {}
  if (!body) return nothing();
  const cors = { "Access-Control-Allow-Origin": origin, Vary: "Origin" };

  if (typeof body.w === "string") {
    if (!(await mayEnter(request, await sameKey(body.w, key)))) return nothing();
    return json(200, { t: await sign(key, Date.now() + TOKEN_MS), u: TOKEN_MS, c: DESK_CODE + VISITS_DESK }, cors);
  }

  if (typeof body.t !== "string" || typeof body.p !== "string" || !(await goodToken(body.t, key))) return nothing();
  if (!/^[a-z]+(\/[2-9A-Z]{10})?$/.test(body.p)) return nothing();
  const post = body.b !== undefined;
  const call = new Request("https://desk.invalid/owner/" + body.p, {
    method: post ? "POST" : "GET",
    body: post ? JSON.stringify(body.b) : undefined,
  });
  const answer = await ownerCall("/owner/" + body.p, call, env);
  const headers = new Headers(answer.headers);
  for (const [name, value] of Object.entries(cors)) headers.set(name, value);
  return new Response(answer.body, { status: answer.status, headers });
}

// The desk as the game shows it: the body of a function of one argument,
// { sheet: the menu, at: the address to send to, token, lasts: ms }.
// Sent only to someone who has given the key. No back quotes or dollar braces.
const DESK_CODE = String.raw`
"use strict";
var sheet = o.sheet, body = sheet.querySelector(".sh-body"), head = sheet.querySelector(".sh-head");
if (sheet.shut) sheet.shut();
var token = o.token, busy = false, auto = true, seen = 0, pictures = new Map(), ticker = 0, ender = 0;

function el(tag, cls, text) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
function btn(text, cls) { var b = el("button", cls, text); b.type = "button"; return b; }

var host = el("div"), root = host.attachShadow({ mode: "closed" });
host.style.cssText = "margin:0;min-height:0;display:flex;flex-direction:column";
var css = el("style");
css.textContent = [
  "*{box-sizing:border-box;min-width:0}",
  "[hidden]{display:none!important}",
  "#tabs{display:flex;gap:4px;padding:8px 12px 0;border-bottom:1px solid var(--brassd)}",
  "button{min-height:44px;min-width:44px;border:1px solid #b7a47c;background:var(--cardc);color:var(--ink);border-radius:3px;padding:2px 12px;cursor:pointer;font:400 15px/1.15 var(--cond);letter-spacing:.02em;touch-action:manipulation}",
  "button:disabled{opacity:.42;cursor:default}",
  "button:focus-visible{outline:2px solid var(--ox);outline-offset:2px}",
  "#tabs button{border-bottom:0;border-radius:4px 4px 0 0;padding:2px 22px}",
  "#tabs button[aria-selected=true]{background:var(--ox);color:var(--ivory);border-color:#4a0f11}",
  "#desk{flex:1;overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:12px 12px 28px;color:var(--ink);font:14px/1.45 var(--mono)}",
  ".card,.sec{background:var(--cardc);border-radius:3px;padding:11px 12px 12px;margin:0 0 12px;box-shadow:0 0 0 1px rgba(150,120,70,.26),0 1px 4px rgba(70,45,15,.2)}",
  "h3,h4{margin:0 0 8px;font:500 18px/1.25 var(--cond);letter-spacing:.02em}",
  "h3{padding-bottom:7px;border-bottom:1px solid rgba(110,26,28,.62)}",
  "h4{margin-top:18px}",
  ".info{color:var(--mute);font-size:13px;overflow-wrap:anywhere;margin:4px 0}",
  ".wide{display:block;width:100%;margin-top:8px}",
  ".top{display:flex;gap:8px;margin:0 0 12px}.top button{flex:1}",
  ".grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,240px),1fr));gap:12px;align-items:start}",
  ".grid .card{margin:0}",
  "input,select,textarea{display:block;resize:vertical;width:100%;min-height:44px;margin-top:8px;padding:6px 8px;font:400 16px/1.2 var(--mono);background:#fffcf4;color:var(--ink);border:1px solid #b7a47c;border-radius:2px}",
  "canvas{display:block;width:100%;aspect-ratio:1;object-fit:contain;background:#17130f;border-radius:2px}",
  "canvas.board{max-width:340px;margin:10px auto 0;aspect-ratio:878/1090;object-fit:fill;background:#ece9e3;border:5px solid #9a9b98}",
  ".title{font:500 16px/1.3 var(--cond);margin-top:8px;overflow-wrap:anywhere}",
  ".row{display:flex;gap:8px;margin-top:8px}.row button{flex:1}",
  ".new{display:inline-block;margin-right:6px;padding:0 6px;border-radius:3px;background:var(--ox);color:var(--ivory);font-size:12px}",
  "#say:empty{display:none}#say{margin:0 0 10px;color:var(--ox);font:500 15px/1.3 var(--cond)}",
  ".lim{margin-top:10px;font:400 14px/1.3 var(--cond)}.lim div:first-child{display:flex;gap:8px;justify-content:space-between}",
  ".lim span:last-child{white-space:nowrap}",
  ".track{height:9px;border-radius:5px;background:#d9cbaa;overflow:hidden;margin-top:3px}.track i{display:block;height:100%;background:#5d7d49}",
  ".warn{color:#8a5a00}.warn .track i{background:#c8861a}.bad{color:var(--ox)}.bad .track i{background:var(--ox)}"
].join("");

var tabs = el("div"), tMenu = btn("Menu"), tDesk = btn("Desk"), desk = el("div");
tabs.id = "tabs"; desk.id = "desk";
tabs.setAttribute("role", "tablist");
tMenu.setAttribute("role", "tab"); tDesk.setAttribute("role", "tab");
tabs.append(tMenu, tDesk);

var say = el("p"), top = el("div", "top"), refresh = btn("Refresh"), lockB = btn("Lock"), rebuild = btn("Rebuild the wall", "wide");
say.id = "say"; say.setAttribute("role", "status");
top.append(refresh, lockB);
var mode = el("div", "sec"), now = el("h3"), nowmore = el("div", "info"), swap = btn("", "wide"), mark = btn("", "wide");
mode.append(now, nowmore, swap, mark);
var lists = [["waiting", "Waiting on the desk"], ["reported", "Reported and hidden"], ["shown", "On the wall"]].map(function (s) {
  var h = el("h4"), grid = el("div", "grid");
  return { key: s[0], words: s[1], h: h, grid: grid };
});
// Found by visitors: the books that were sent in.
var fsec = el("div", "sec"), fsay = el("div", "info"), fswitches = el("div"), flists = el("div");
var fform = el("div", "sec"), fkind = el("select"), fbits = {}, fsend = btn("Add it to the shelf", "wide");
var FKINDS = [["place", "Places in the library"], ["source", "Real books"], ["text", "Own texts and passages"], ["link", "Links"]];
[["link", "Link"], ["place", "Place in the library (share code)"], ["source", "Real book"]].forEach(function (k) { var op = el("option", "", k[1]); op.value = k[0]; fkind.append(op); });
fsec.append(el("h3", "", "Found by visitors"), fsay, fswitches);
fform.append(el("h3", "", "Add a chosen book"), fkind);
[["url", "Web address", "link"], ["code", "Share code or the end of a link", "place"], ["src", "Source: ia, gutenberg or wikisource", "source"], ["id", "Its number at the source", "source"], ["title", "Title", ""], ["line", "Why it is worth a look", ""], ["name", "Name (may be empty)", ""]].forEach(function (f) {
  var i = el("input"); i.placeholder = f[1]; i.setAttribute("aria-label", f[1]); i.autocomplete = "off"; i.dataset.of = f[2]; fbits[f[0]] = i; fform.append(i);
});
function ffields() { Object.keys(fbits).forEach(function (k) { var i = fbits[k]; i.hidden = !!i.dataset.of && i.dataset.of !== fkind.value; }); }
fkind.onchange = ffields; ffields(); fform.append(fsend);
fsend.onclick = function () {
  var body = { kind: fkind.value };
  Object.keys(fbits).forEach(function (k) { var i = fbits[k], v = i.value.trim(); if (!i.hidden && (v || k === "title")) body[k] = v; });
  if (body.code && body.code.indexOf("#") >= 0) body.code = body.code.slice(body.code.lastIndexOf("#") + 1);
  run(function () { return call("fadd", body).then(function (r) { Object.keys(fbits).forEach(function (k) { fbits[k].value = ""; }); return r; }); });
};
function fact(label, what, e, sure) {
  var b = btn(label), armed = false;
  b.onclick = function () {
    if (sure && !armed) {
      armed = true; b.textContent = "Tap again";
      setTimeout(function () { armed = false; b.textContent = label; }, 3000);
      return;
    }
    run(function () { return call("fact", { action: what, id: e.id }); });
  };
  return b;
}
function fcard(e, kind) {
  var box = el("div", "card"), row = el("div", "row"), row2 = el("div", "row"), title = el("div", "title", e.title);
  box.dataset.fid = e.id;
  if (e.chosen) title.prepend(el("span", "new", "CHOSEN"));
  box.append(title);
  if (e.line) box.append(el("div", "info", e.line));
  box.append(el("div", "info", (e.name || "no name") + ", " + e.kind + ", " + e.day + (e.pin ? ", pinned" : "") + (e.over ? ", reported by 3 visitors" : "")),
    el("div", "info", e.url || e.code || (e.src + " " + e.sid + (e.author ? ", " + e.author : ""))));
  if (kind !== "shown") row.append(fact("Yes", "yes", e), fact("No", "no", e, true));
  else {
    row.append(e.pin ? fact("Unpin", "unpin", e) : fact("Pin", "pin", e), fact("Move up", "up", e));
    row2.append(e.chosen ? fact("Not chosen", "unchoose", e) : fact("Choose", "choose", e), fact("Remove", "remove", e, true));
  }
  box.append(row);
  if (kind === "shown" && e.over) row2.append(fact("Keep", "yes", e));
  if (row2.firstChild) box.append(row2);
  return box;
}
function floadInto(data) {
  fswitches.replaceChildren.apply(fswitches, FKINDS.map(function (k) {
    var on = data.once[k[0]], b = btn(k[1] + ": " + (on ? "show at once" : "wait for me"), "wide");
    b.dataset.kind = k[0];
    b.onclick = function () { run(function () { return call("fswitch", { kind: k[0], on: !on }); }); };
    return b;
  }));
  fsay.textContent = data.today + " sent in today. A switch changes what is sent from now on; what waits keeps waiting.";
  flists.replaceChildren();
  [["waiting", "Waiting"], ["hidden", "Reported and hidden"], ["shown", "Shown"]].forEach(function (s) {
    var grid = el("div", "grid"), list = data[s[0]];
    grid.dataset.list = s[0];
    grid.append.apply(grid, list.map(function (e) { return fcard(e, s[0]); }));
    flists.append(el("h4", "", s[1] + " (" + list.length + ")"), grid);
  });
}
// A store that does not have it yet answers as for a path that is not there.
function fload() {
  return call("flist").then(function (r) { return r.json(); }).then(floadInto).catch(function () { fsay.textContent = "Not read."; });
}

// The rule board: what hangs on it in every rest area. The picture is drawn by the
// page itself (BabelRuleBoard), so it is the board as it will look.
var bsec = el("div", "sec"), bnow = el("div", "info"), bhead = el("input"), btext = el("textarea"), bcount = el("div", "info"), bpic = el("canvas"), bnone = el("div", "info", "No picture: this page is older than the board."), brow = el("div", "row"), bput = btn("Put it up"), bblank = btn("Make it blank");
var RULE = window.BabelRuleBoard, bmax = { head: 30, line: 40, lines: 10 }, bhung = null, btouched = false;
bsec.dataset.sec = "board"; bnow.setAttribute("role", "status"); bhead.placeholder = "Heading"; bhead.setAttribute("aria-label", "Heading of the board"); bhead.autocomplete = "off";
btext.placeholder = "One rule on each line"; btext.setAttribute("aria-label", "Lines of the board"); btext.rows = 8;
bpic.className = "board"; bpic.setAttribute("role", "img"); bpic.setAttribute("aria-label", "The board as it will look"); bpic.hidden = !RULE; bnone.hidden = !!RULE;
brow.append(bput, bblank);
bsec.append(el("h3", "", "Rule board"), bnow, bhead, btext, bcount, bpic, bnone, brow);
function btyped() {
  return { h: bhead.value.replace(/\s+/g, " ").trim(), l: btext.value.split(/\r?\n/).map(function (s) { return s.replace(/\s+/g, " ").trim(); }).filter(Boolean) };
}
function bdraw() {
  var v = btyped(), size = function (s) { return Array.from(s.normalize("NFC")).length; }, bad = "";
  var long = v.l.findIndex(function (s) { return size(s) > bmax.line; });
  if (size(v.h) > bmax.head) bad = "The heading is " + (size(v.h) - bmax.head) + " letters too long.";
  else if (long >= 0) bad = "Line " + (long + 1) + " is " + (size(v.l[long]) - bmax.line) + " letters too long.";
  else if (v.l.length > bmax.lines) bad = "Too many lines: " + bmax.lines + " at most.";
  bcount.textContent = bad || "Up to " + bmax.lines + " lines of " + bmax.line + " letters. " + v.l.length + " written.";
  bcount.className = bad ? "info warn" : "info";
  bput.dataset.no = bad || !v.h && !v.l.length ? "1" : ""; bput.disabled = busy || !!bput.dataset.no;
  if (!bad && RULE) RULE.paint(bpic, v);
}
bhead.oninput = btext.oninput = function () { btouched = true; bdraw(); };
function bshow(d) {
  bhung = d; if (d.limits) bmax = d.limits;
  var when = d.at ? new Date(d.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "", full = d.h || d.l.length;
  bnow.textContent = full ? "Hangs now, since " + when + ": " + [d.h].concat(d.l).filter(Boolean).join(" / ") : when ? "The board is blank since " + when + "." : "The board is blank.";
  if (!btouched) { bhead.value = d.h; btext.value = d.l.join("\n"); }
  bblank.dataset.no = full ? "" : "1"; bdraw();
}
function bsend(v) {
  run(function () {
    return call("board", v).then(function (r) { return r.json(); }).then(function (d) {
      btouched = false; if (RULE) RULE.take(d.h || d.l.length ? { h: d.h, l: d.l } : null);
    });
  });
}
bput.onclick = function () { bsend(btyped()); };
bblank.onclick = function () {
  if (!bblank.dataset.sure) { bblank.dataset.sure = "1"; bblank.textContent = "Tap again"; setTimeout(function () { delete bblank.dataset.sure; bblank.textContent = "Make it blank"; }, 3000); return; }
  bsend({ h: "", l: [] });
};
function bload() {
  return call("board").then(function (r) { return r.json(); }).then(bshow).catch(function () { bnow.textContent = "Not read."; });
}

// Names for books: what visitors have called their books.
var nsec = el("div", "sec"), nsay = el("div", "info"), nswitch = btn("", "wide"), nblock = el("input"), nblockgo = btn("Block this name", "wide"), nlists = el("div"), namesOnce = true;
nblock.placeholder = "A name to block"; nblock.setAttribute("aria-label", "A name to block"); nblock.autocomplete = "off";
nsec.append(el("h3", "", "Names for books"), nsay, nswitch, nblock, nblockgo);
nswitch.onclick = function () { run(function () { return call("fswitch", { kind: "name", on: !namesOnce }); }); };
nblockgo.onclick = function () {
  var v = nblock.value.trim().toLowerCase();
  if (v) run(function () { return call("nact", { action: "block", name: v }).then(function (r) { nblock.value = ""; return r; }); });
};
function nact(label, what, name, sure) {
  var b = btn(label), armed = false;
  b.onclick = function () {
    if (sure && !armed) {
      armed = true; b.textContent = "Tap again";
      setTimeout(function () { armed = false; b.textContent = label; }, 3000);
      return;
    }
    run(function () { return call("nact", { action: what, name: name }); });
  };
  return b;
}
function ncard(n, kind) {
  var box = el("div", "card"), row = el("div", "row");
  box.dataset.name = n.name;
  box.append(el("div", "title", n.name));
  if (n.code) box.append(el("div", "info", n.code));
  if (kind === "blocked") row.append(nact("Unblock", "unblock", n.name));
  else {
    if (kind === "waiting") row.append(nact("Approve", "yes", n.name));
    row.append(nact("Remove", "remove", n.name, true), nact("Block", "block", n.name, true));
  }
  box.append(row);
  return box;
}
function nload() {
  return call("names").then(function (r) { return r.json(); }).then(function (data) {
    namesOnce = data.once;
    nsay.textContent = "New names: " + (namesOnce ? "work at once" : "wait for me");
    nswitch.textContent = namesOnce ? "Make names wait for me" : "Let names work at once";
    nlists.replaceChildren();
    [["waiting", "Waiting"], ["shown", "In use"], ["blocked", "Blocked"]].forEach(function (s) {
      var grid = el("div", "grid"), list = data[s[0]];
      grid.dataset.names = s[0];
      grid.append.apply(grid, list.map(function (n) { return ncard(n, s[0]); }));
      nlists.append(el("h4", "", s[1] + " (" + (s[0] === "shown" ? data.total : list.length) + ")"), grid);
    });
  }).catch(function () { nsay.textContent = "Not read."; });
}

var lim = el("div", "sec"), reset = el("div", "info"), source = el("div", "info"), bars = el("div"), problems = el("div", "info"), relimit = btn("Refresh limits", "wide");
lim.append(el("h3", "", "Free limits today"), reset, source, bars, problems,
  el("div", "info", "A daily limit that runs out stops only that part until midnight UTC (the calls limit stops both servers). Room used does not reset."), relimit);
desk.append(top, say, mode, rebuild);
lists.forEach(function (l) { desk.append(l.h, l.grid); });
desk.append(el("h4"), fsec, flists, fform);
desk.append(el("h4"), bsec);
desk.append(el("h4"), nsec, nlists);
desk.append(el("h4"), lim);
rebuild.hidden = true; mark.hidden = true;
root.append(css, tabs, desk);
head.after(host);

function show(on) {
  desk.hidden = !on;
  body.style.display = on ? "none" : "";
  host.style.flex = on ? "1" : "none";
  tDesk.setAttribute("aria-selected", on ? "true" : "false");
  tMenu.setAttribute("aria-selected", on ? "false" : "true");
}
tMenu.onclick = function () { show(false); };
tDesk.onclick = function () { show(true); };

// Forgets the token and takes everything away. Nothing was kept anywhere else.
function lock() {
  if (!token) return;
  token = null;
  clearInterval(ticker); clearTimeout(ender);
  pictures.clear();
  root.replaceChildren();
  host.remove();
  body.style.display = "";
  delete sheet.shut;
}
sheet.shut = lock;
lockB.onclick = lock;
ender = setTimeout(lock, o.lasts);

var WHY = { bad_rule: "The heading or a line is too long.", bad_field: "A field was not accepted. Addresses are not taken in titles, lines or names.", not_shown: "Only for what is shown.", full: "The free daily limit is used up.", busy: "The store is busy. Try again.", wait: "Wait two minutes after the last change, then rebuild.",
  gone: "That painting was already refused or removed.", wall_full: "The wall is full. Remove something first." };

function call(path, data) {
  if (!token) return Promise.reject(new Error("Locked."));
  return fetch(o.at, { method: "POST", credentials: "omit", cache: "no-store", body: JSON.stringify({ t: token, p: path, b: data }) }).then(function (r) {
    if (r.ok) return r;
    // The store says nothing more than "not there" to a token it no longer takes.
    if (r.status === 404 && (path === "list" || path === "limits")) lock();
    return r.json().catch(function () { return {}; }).then(function (e) { throw new Error(WHY[e.error] || "Failed (" + r.status + ")."); });
  }, function () { throw new Error("No connection."); });
}
function bytes(path) {
  if (!pictures.has(path)) pictures.set(path, call(path).then(function (r) { return r.arrayBuffer(); }).then(function (b) { return new Uint8Array(b); }));
  return pictures.get(path);
}
function dots(canvas, u, w, h, from) {
  canvas.width = w; canvas.height = h;
  var c = canvas.getContext("2d"), image = c.createImageData(w, h);
  for (var i = 0; i < w * h; i++) {
    var v = (i % 2 ? u[from + (i >> 1)] & 15 : u[from + (i >> 1)] >> 4) * 17;
    image.data.set([v, v, v, 255], i * 4);
  }
  c.putImageData(image, 0, 0);
  canvas.dataset.drawn = "1";
}
function paint(canvas, id) {
  bytes("preview/" + id).then(function (u) { dots(canvas, u, u[0] * 256 + u[1], u[2] * 256 + u[3], 4); })
    .catch(function () { pictures.delete("preview/" + id); });
}
// A GIF moves here too. Its file: width, height, frames, a time for each, dots.
function move(canvas, id) {
  bytes("film/" + id).then(function (u) {
    var w = u[0] * 256 + u[1], h = u[2] * 256 + u[3], n = u[4] * 256 + u[5], step = Math.ceil(w * h / 2), at = 0;
    (function next() {
      if (!token || !canvas.isConnected) return;
      dots(canvas, u, w, h, 6 + 2 * n + at * step);
      var wait = u[6 + 2 * at] * 256 + u[7 + 2 * at];
      at = (at + 1) % n;
      setTimeout(next, wait);
    })();
  }).catch(function () { pictures.delete("film/" + id); paint(canvas, id); });
}

function action(label, what, p, sure) {
  var b = btn(label), armed = false;
  b.onclick = function () {
    if (sure && !armed) {
      armed = true; b.textContent = "Tap again";
      setTimeout(function () { armed = false; b.textContent = label; }, 3000);
      return;
    }
    run(function () { return call("act", { action: what, id: p.id }); });
  };
  return b;
}
function card(p, kind) {
  var box = el("div", "card"), canvas = el("canvas"), row = el("div", "row"), title = el("div", "title", p.title);
  box.dataset.id = p.id;
  if (p.auto && !p.looked && p.at > seen) { title.prepend(el("span", "new", "NEW")); box.dataset.fresh = "1"; }
  box.append(canvas, title,
    el("div", "info", (p.painter || "no name") + ", " + p.across + " x " + p.down + " pages" + (p.shots ? ", GIF of " + p.frames + " frames" : "") + (p.pin ? ", pinned" : "")),
    el("div", "info", p.code));
  if (kind !== "shown") row.append(action("Approve", "approve", p), action("Refuse", "refuse", p, true));
  if (kind === "shown") row.append(p.pin ? action("Unpin", "unpin", p) : action("Pin", "pin", p));
  if (kind !== "waiting") row.append(action("Remove", "remove", p, true));
  box.append(row);
  requestAnimationFrame(function () { if (p.shots) move(canvas, p.id); else paint(canvas, p.id); });
  return box;
}

function load() {
  return call("list").then(function (r) { return r.json(); }).then(function (data) {
    auto = data.auto; seen = data.seen;
    now.textContent = "New pictures: " + (auto ? "show at once" : "wait for me");
    nowmore.textContent = auto
      ? "They hang on the wall as soon as they are sent. NEW marks those you have not looked at."
      : "They stay off the wall until you approve them.";
    swap.textContent = auto ? "Make them wait for me" : "Show them at once";
    lists.forEach(function (l) {
      var list = data[l.key];
      l.h.textContent = l.words + " (" + list.length + ")";
      l.grid.replaceChildren.apply(l.grid, list.map(function (p) { return card(p, l.key); }));
    });
    var fresh = root.querySelectorAll(".card[data-fresh]").length;
    mark.hidden = !fresh;
    mark.textContent = "Mark all " + fresh + " NEW as seen";
    rebuild.hidden = !data.wrong;
    say.textContent = data.wrong ? "The wall does not match the saved paintings (" + data.wrong + "). Rebuild it." : "";
  }).then(function () { nload(); return Promise.all([bload(), fload()]); });
}

var resetAt = 0, skew = 0, reading = false;
function number(n) { return Math.round(n).toLocaleString("en-US"); }
function size(n) { if (n < 1e5) return +(n / 1e3).toFixed(0) + " KB"; return n >= 1e9 ? +(n / 1e9).toFixed(2) + " GB" : +(n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + " MB"; }
function countdown() {
  if (!resetAt) return;
  var left = resetAt - (Date.now() + skew);
  if (left <= 0) { reset.textContent = "A new day has started. Refresh the limits."; return; }
  var min = Math.ceil(left / 60000);
  reset.textContent = "Resets at 00:00 UTC, in " + Math.floor(min / 60) + " h " + (min % 60) + " min.";
}
function bar(l, atLeast) {
  var percent = l.used / l.max * 100, box = el("div", "lim" + (percent >= 90 ? " bad" : percent >= 70 ? " warn" : ""));
  var used = l.kind === "b" ? size(l.used) : number(l.used);
  var max = l.kind === "b" ? size(l.max) : number(l.max) + (l.kind === "s" ? " GB\u2011s" : "");
  var share = percent > 0 && percent < 1 ? "<1%" : Math.floor(percent) + "%";
  var row = el("div"), track = el("div", "track"), fill = el("i");
  row.append(el("span", "", l.label + ": " + (atLeast ? "at least " : "") + used + " of " + max), el("span", "", share));
  fill.style.width = Math.min(100, percent) + "%";
  track.append(fill);
  box.dataset.id = l.id;
  box.append(row, track);
  return box;
}
function limits() {
  if (reading) return;
  reading = true;
  relimit.disabled = true;
  source.textContent = "Reading...";
  call("limits").then(function (r) { return r.json(); }).then(function (d) {
    var mine = d.source === "own";
    resetAt = d.resetAt;
    skew = d.now - Date.now();
    countdown();
    source.textContent = mine
      ? "PARTIAL: only what this running copy of the store has seen since " + new Date(d.since).toISOString().slice(11, 16) + " UTC. The true numbers are higher, and the live lobby is not counted. " + d.note
      : "Cloudflare's own numbers for the whole account, read " + Math.max(0, Math.round((d.now - d.at) / 60000)) + " min ago (kept 5 minutes; they can lag a few minutes).";
    bars.replaceChildren.apply(bars, d.rows.map(function (l) { return bar(l, mine); }));
    problems.replaceChildren.apply(problems, d.problems.map(function (p) { return el("div", "warn", p[0] + ": not read. " + p[1]); }));
  }).catch(function (e) { source.textContent = "Limits not read. " + e.message; }).then(function () {
    reading = false;
    relimit.disabled = false;
  });
}

// One request at a time, so two changes never write the wall together.
function run(first) {
  if (busy || !token) return;
  busy = true;
  var all = function () { return Array.prototype.filter.call(desk.querySelectorAll("button"), function (b) { return b !== relimit && b !== lockB; }); };
  all().forEach(function (b) { b.disabled = true; });
  say.textContent = "Working...";
  (first ? first().then(load, function (e) { return load().then(function () { throw e; }); }) : load()).catch(function (e) { say.textContent = e.message; }).then(function () {
    busy = false;
    all().forEach(function (b) { b.disabled = !!b.dataset.no; });
  });
}
refresh.onclick = function () { run(); };
relimit.onclick = limits;
rebuild.onclick = function () { run(function () { return call("rebuild", {}); }); };
swap.onclick = function () { run(function () { return call("setting", { auto: !auto }); }); };
mark.onclick = function () { run(function () { return call("seen", {}); }); };
ticker = setInterval(countdown, 30000);
show(true);
run();
limits();
`;

function json(status, body, headers) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...headers,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
