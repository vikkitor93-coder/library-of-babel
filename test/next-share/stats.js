// The visit counter of babel-share: where players come from and how long they play, as sums. Nothing personal.
//
//   POST /v        a few small messages a visit from the game's page (src/visits.js in the game), answered with nothing
//   "visits"       the desk's page "Visitors" asks for the sums, or deletes them (needs the owner's token, through /q)
//
// What is kept (one SQLite table in the Durable Object VisitCounter, sums(k, j)):
//   k = a day (year-month-day)  j = that day's sums: v visits, s seconds played, len[5] visits by length (under 1, 1-5, 5-20,
//                      20-60, over 60 minutes), dev[3] phone/tablet/computer, h[24] visits by the UTC hour they began,
//                      p[4] seconds in library/lobby/reading/painting, u[5] books opened/searches/books shown to all/
//                      pictures hung/collections shared, ver{} visits by page version, q{} far{} fps{} seconds of play by
//                      picture quality, far view and pictures a second, r starts after one that broke off, x pictures lost.
//                      The newest day also has: msg (messages taken, for the daily limit), live{minute: count} pages heard
//                      from in the last few minutes (the last one stays until the next message), and wk, the open week.
//   wk = the week that runs     m its Monday (UTC), v, s, c{country: [visits, seconds, seconds when it last had a multiple of 3]}
//   k = "w:" + a Monday         a week that is over: v, s, c{country: [visits, seconds]} of the countries with 3 visits or more.
//                      The others go into v and s only: their names are deleted when the week closes (by an alarm, on Monday)
//   k = a month (year-month)    days older than 400 days, summed into their month
//
// Countries, and why by weeks: no country is kept with a day, an hour or a device. To know when a country has reached 3
// visits the counter must remember the first two by name, so for the week that runs, at most 7 days, it does; after that
// what was under 3 is gone for good. The numbers that are given out are made of whole weeks, each of 3 visits or more, so
// no span taken from another shows a country with 1 or 2. The week that runs is given out in threes (3, 6, 9 ...), so that
// looking twice does not show it either. What is left: somebody who looks at the desk every minute can see which visit
// made the third. Only the owner has the desk. A country that never has 3 visits in one week is never named, however long
// it goes on: that is the price.
//
// There is no IP address, no browser name, no visitor or visit number, no time finer than the hour (but for the live
// count), no city, only the country as Cloudflare names it. It counts visits, not people. Nothing is written to a log.
//
// What the protections can NOT stop: the origin check only binds browsers, so a script can send made-up visits. It can
// add at most what the limits below allow: VISITOR_HOUR messages an hour from one address (in the memory of one running
// instance only), and DAY_MESSAGES messages a day from everyone, after which the day's counting stops. Each message is
// one call of the Worker and one of the Durable Object and writes one row (rarely two). The free plan's calls, and the
// Durable Objects' calls and rows, are shared with the live lobby: when the rows of the day are used up no Durable Object
// of the account starts any more, so the counter stops at a fifth of them, and an instance that has heard "enough", or
// got no answer, does not ask again for a while.

import { WORLD } from "./worldmap.js";

export const VISIT_PATH = "/v";
export const VISITOR_HOUR = 120;
// false: the messages are answered and forgotten, everything else goes on. This is the way to switch the counter off:
// once it has been deployed, its class and its lines in wrangler.jsonc have to stay.
const COUNTING = true;
const MESSAGE_MAX = 700; // bytes
const DAY_MESSAGES = 20000; // the free plan has 100,000 calls and rows a day for everything together
const PAUSE_MS = 60000; // after a counter that failed
const DAY = 86400000;
const KEEP_DAYS = 400;
const FEW = 3;
const LIVE_MIN = 6;
const S_MAX = 420; // seconds one message can bring
const USE_MAX = [40, 40, 10, 10, 10];
const QUALITIES = ["Auto", "Safe", "Low", "Medium", "High", "Ultra"];
const VERSIONS_MAX = 12;

// ---------- the Worker's side ----------

let restUntil = 0; // the counter has enough for today, or failed: this instance leaves it alone until then

async function readSmall(request) {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MESSAGE_MAX) {
      reader.cancel().catch(() => {});
      return null;
    }
    parts.push(value);
  }
  return new TextDecoder().decode(await new Blob(parts).arrayBuffer());
}

const int = (v, max) => (Number.isInteger(v) && v > 0 ? Math.min(v, max) : 0);

// Only known fields, each within sane bounds. null: not a message of the game.
export function clean(m) {
  if (!m || typeof m !== "object" || m.k !== 1) return null;
  const s = int(m.s, S_MAX);
  let left = s;
  const p = [0, 1, 2, 3].map((i) => {
    const n = int(Array.isArray(m.p) ? m.p[i] : 0, left);
    left -= n;
    return n;
  });
  const out = {
    n: m.n === 1 ? 1 : 0,
    a: int(m.a, 2 * 86400),
    s,
    p,
    u: USE_MAX.map((max, i) => int(Array.isArray(m.u) ? m.u[i] : 0, max)),
    dev: int(m.dev, 2),
    ver: typeof m.ver === "string" && /^[0-9][0-9 h.-]{0,15}$/.test(m.ver) ? m.ver : "",
    q: QUALITIES.includes(m.q) ? m.q : "",
    f: m.f === 1 || m.f === 0 ? m.f : -1,
    fps: Number.isInteger(m.fps) && m.fps >= 0 ? Math.min(m.fps, 12) : -1,
    r: m.r === 1 ? 1 : 0,
    x: int(m.x, 5),
    len: null,
    on: Number.isInteger(m.on) && m.on >= 0 && m.on <= LIVE_MIN * 60 ? m.on : -1,
  };
  const l = m.len;
  if (Array.isArray(l) && Number.isInteger(l[0]) && Number.isInteger(l[1]) && l[0] >= 0 && l[1] > l[0] && l[1] <= 4) out.len = [l[0], l[1]];
  return out;
}

const counter = (env) => env.VISITS.get(env.VISITS.idFromName("all"));

// POST /v. Nothing is told to the page but that it may go on; a failure of the counter is not the visitor's business.
// may(): is this address within its limit?
export async function visit(request, env, origin, allowed, may) {
  const answer = (status) => new Response(null, { status, headers: allowed ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : { Vary: "Origin" } });
  if (request.method !== "POST") return answer(405);
  if (!allowed) return answer(403);
  try {
    if (!(await may())) return answer(429);
    const text = await readSmall(request);
    if (text === null) return answer(413);
    let m = null;
    try {
      m = clean(JSON.parse(text));
    } catch (e) {}
    if (!m) return answer(400);
    if (COUNTING && env.VISITS && Date.now() >= restUntil) {
      const run = count(env, m, String((request.cf && request.cf.country) || ""));
      if (env.finish) env.finish(run); // the last message of a visit comes from a page that is closing
      await run;
    }
  } catch (e) {}
  return answer(204);
}

async function count(env, m, cc) {
  try {
    const r = await counter(env).fetch("https://visits.invalid/add", { method: "POST", body: JSON.stringify({ m, cc: named(cc) ? cc : "??" }) });
    if ((await r.json()).capped) restUntil = (Math.floor(Date.now() / DAY) + 1) * DAY;
  } catch (e) {
    restUntil = Date.now() + PAUSE_MS;
  }
}

// The desk's call, after the owner's token has been checked.
const SPANS = ["today", "week", "weeks", "all"]; // weeks: this one and the four before it
export async function visitsOwner(request, env) {
  const say = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  if (request.method !== "POST") return say(405, { error: "method" });
  if (!env.VISITS) return say(503, { error: "no_counter" });
  let body = {};
  try {
    body = JSON.parse(await request.text());
  } catch (e) {}
  const wipe = !!body && body.wipe === true;
  const span = body && SPANS.includes(body.span) ? body.span : "weeks";
  try {
    const r = await counter(env).fetch("https://visits.invalid/" + (wipe ? "wipe" : "read?span=" + span), { method: wipe ? "POST" : "GET" });
    return say(r.status, await r.json());
  } catch (e) {
    return say(503, { error: /exceeded|limit/i.test(String(e && e.message)) ? "full" : "busy" });
  }
}

// ---------- the counter ----------

const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
const mondayOf = (ms) => dayOf(ms - ((new Date(ms).getUTCDay() + 6) % 7) * DAY);
const zeros = (n) => new Array(n).fill(0);
const blank = () => ({ v: 0, s: 0, len: zeros(5), dev: zeros(3), h: zeros(24), p: zeros(4), u: zeros(5), ver: {}, q: {}, far: {}, fps: {}, r: 0, x: 0 });
const SUMS = Object.keys(blank());
const newWeek = (now) => ({ m: mondayOf(now), v: 0, s: 0, c: {} });

// b added to a: numbers, lists and maps alike
function add(a, b) {
  for (const k in b) {
    if (typeof b[k] === "number") a[k] = (a[k] || 0) + b[k];
    else {
      if (!a[k]) a[k] = Array.isArray(b[k]) ? [] : {};
      add(a[k], b[k]);
    }
  }
  return a;
}
const addSums = (a, b) => {
  for (const k of SUMS) if (b[k] !== undefined) add(a, { [k]: b[k] });
  return a;
};
const named = (cc) => /^[A-Z][A-Z0-9]$/.test(cc) && cc !== "XX" && cc !== "T1";

export class VisitCounter {
  constructor(state) {
    this.store = state.storage;
    this.sql = state.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS sums (k TEXT PRIMARY KEY, j TEXT NOT NULL) WITHOUT ROWID");
  }
  get(k) {
    const r = this.sql.exec("SELECT j FROM sums WHERE k = ?", k).toArray();
    return r.length ? JSON.parse(r[0].j) : null;
  }
  put(k, o) {
    this.sql.exec("INSERT OR REPLACE INTO sums (k, j) VALUES (?, ?)", k, JSON.stringify(o));
  }
  all() {
    return this.sql.exec("SELECT k, j FROM sums ORDER BY k").toArray().map((r) => [r.k, JSON.parse(r.j)]);
  }

  async fetch(request) {
    const url = new URL(request.url);
    const json = (body) => new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
    if (url.pathname === "/add") {
      const { m, cc } = await request.json();
      return json(this.take(m, cc, Date.now()));
    }
    if (url.pathname === "/wipe") {
      this.sql.exec("DELETE FROM sums");
      return json({ ok: true });
    }
    return json(this.read(url.searchParams.get("span"), Date.now()));
  }

  // on Monday: the week that is over is closed also if nobody comes
  async alarm() {
    this.closeOld(Date.now());
  }

  // one message into the sums
  take(m, cc, now) {
    const today = dayOf(now);
    let row = this.get(today);
    if (!row) {
      const wk = this.upkeep(now);
      row = blank();
      row.wk = wk || newWeek(now);
    }
    if ((row.msg || 0) >= DAY_MESSAGES) return { capped: true };
    row.msg = (row.msg || 0) + 1;

    // everything of a visit is booked to the day it began (yesterday at the earliest)
    const began = now - m.a * 1000;
    const day = dayOf(began) >= dayOf(now - DAY) ? dayOf(began) : today;
    const kept = day === today ? row : this.get(day);
    const to = kept || (m.n ? blank() : row);

    // the live count: this page's earlier sign is taken back and a new one put
    const minute = Math.floor(now / 60000);
    const live = row.live || {};
    if (m.on >= 0) {
      const was = Math.floor((now - m.on * 1000) / 60000);
      const at = [was, was - 1, was + 1].find((x) => live[x] > 0);
      if (at !== undefined && --live[at] <= 0) delete live[at];
    }
    for (const k in live) if (+k < minute - LIVE_MIN) delete live[k];
    live[minute] = (live[minute] || 0) + 1;
    row.live = live;

    if (m.n) {
      to.v++;
      to.h[new Date(began).getUTCHours()]++;
      to.dev[m.dev]++;
      to.r += m.r;
      to.len[0]++;
      if (m.ver) {
        const ver = m.ver in to.ver || Object.keys(to.ver).length < VERSIONS_MAX ? m.ver : "other";
        to.ver[ver] = (to.ver[ver] || 0) + 1;
      }
    }
    if (m.len && to.len[m.len[0]] > 0) {
      to.len[m.len[0]]--;
      to.len[m.len[1]]++;
    }
    to.s += m.s;
    add(to, { p: m.p, u: m.u });
    to.x += m.x;
    const view = m.p[0] + m.p[1]; // seconds with the 3D picture: how it runs is weighed by these
    if (view) {
      if (m.q) to.q[m.q] = (to.q[m.q] || 0) + view;
      if (m.f >= 0) to.far[m.f ? "full" : "simple"] = (to.far[m.f ? "full" : "simple"] || 0) + view;
      if (m.fps >= 0) to.fps[m.fps * 10] = (to.fps[m.fps * 10] || 0) + view;
    }
    // the country, into the week that runs (row.wk is always of this week: a new week begins with a new day)
    if (m.n || m.s) {
      const wk = row.wk || (row.wk = newWeek(now));
      const first = !Object.keys(wk.c).length;
      const c = wk.c[cc] || (wk.c[cc] = [0, 0, 0]);
      wk.v += m.n;
      wk.s += m.s;
      c[0] += m.n;
      c[1] += m.s;
      if (m.n && c[0] % FEW === 0) c[2] = c[1];
      if (first && this.store.setAlarm) this.store.setAlarm(Date.parse(wk.m) + 7 * DAY + 60000);
    }
    if (to !== row) this.put(day, to);
    this.put(today, row);
    return { ok: true };
  }

  // A week that is over keeps the countries with 3 visits or more; the names of the others go.
  close(wk) {
    const c = {};
    for (const cc in wk.c) if (named(cc) && wk.c[cc][0] >= FEW) c[cc] = wk.c[cc].slice(0, 2);
    this.put("w:" + wk.m, { v: wk.v, s: wk.s, c });
  }
  closeOld(now) {
    const monday = mondayOf(now);
    for (const [k, j] of this.all()) {
      if (!j.wk || j.wk.m >= monday) continue;
      this.close(j.wk);
      delete j.wk;
      this.put(k, j);
    }
  }

  // once a day, with the first message of it: the days before are tidied up. Gives back the open week, if it goes on.
  upkeep(now) {
    this.closeOld(now);
    const today = dayOf(now);
    const old = dayOf(now - KEEP_DAYS * DAY);
    let wk = null;
    for (const [k, j] of this.all()) {
      if (k.length !== 10 || k >= today) continue;
      if (j.wk) wk = j.wk;
      if (k < old) {
        const month = k.slice(0, 7);
        this.put(month, addSums(this.get(month) || blank(), j));
        this.sql.exec("DELETE FROM sums WHERE k = ?", k);
      } else if (j.live || j.msg || j.wk) {
        delete j.live;
        delete j.msg;
        delete j.wk;
        this.put(k, j);
      }
    }
    return wk;
  }

  // the sums of a span. Countries: only whole weeks, and the one that runs in threes (see above).
  read(span, now) {
    this.closeOld(now);
    const today = dayOf(now);
    const monday = mondayOf(now);
    const from = span === "today" ? today : span === "week" ? monday : span === "weeks" ? dayOf(Date.parse(monday) - 28 * DAY) : "";
    const total = blank();
    const days = [];
    const weeks = [];
    const all = {};
    const base = [0, 0]; // visits and seconds of those weeks, all countries
    const minute = Math.floor(now / 60000);
    let live = 0;
    let capped = false;
    let first = "";
    const week = (d, j, c) => {
      let v = j.v, s = j.s;
      for (const cc in c) {
        v -= c[cc][0];
        s -= c[cc][1];
      }
      weeks.push({ d, v: j.v, s: j.s, c, o: [Math.max(0, v), Math.max(0, s)] });
      add(all, c);
      add(base, [j.v, j.s]);
    };
    for (const [k, j] of this.all()) {
      if (k.startsWith("w:")) {
        if (span !== "today" && k.slice(2) >= from) week(k.slice(2), j, j.c);
        continue;
      }
      if (j.live) for (const m in j.live) if (+m >= minute - LIVE_MIN) live += j.live[m];
      if (k === today) capped = (j.msg || 0) >= DAY_MESSAGES;
      if (j.wk && span !== "today") {
        const c = {};
        for (const cc in j.wk.c) {
          const [v, , s] = j.wk.c[cc];
          if (named(cc) && v >= FEW) c[cc] = [v - (v % FEW), s];
        }
        week(j.wk.m, j.wk, c);
      }
      if (!first) first = k;
      if (from && !(k.length === 10 && k >= from)) continue;
      addSums(total, j);
      days.push({ d: k, v: j.v, s: j.s });
    }
    weeks.sort((a, b) => (a.d < b.d ? -1 : 1));
    const countries = Object.keys(all).map((cc) => [cc, all[cc][0], all[cc][1]]).sort((a, b) => b[1] - a[1] || b[2] - a[2]);
    const sum = (i) => countries.reduce((n, c) => n + c[i + 1], 0);
    return {
      span,
      today,
      from: from || first,
      first,
      live,
      capped,
      total,
      countries,
      base,
      other: [Math.max(0, base[0] - sum(0)), Math.max(0, base[1] - sum(1))],
      days,
      weeks,
    };
  }
}

// ---------- the desk's page "Visitors" ----------
// Added behind the desk's own code (worker.js, DESK_CODE), so it uses what that made: el, btn, call, tabs, desk, show,
// root, css, host, body, tMenu, tDesk, token. No back quotes or dollar braces.
const PAGE = String.raw`
;(function () {
var RAMP = ["#ecd48f", "#d9a04c", "#bb6a2b", "#8c3020", "#4a0810"], NONE = "#d9d4c8", SVG = "http://www.w3.org/2000/svg";
var DEVICES = ["Phone", "Tablet", "Computer"], LENGTHS = ["under 1 min", "1 to 5 min", "5 to 20 min", "20 to 60 min", "over 60 min"];
var PLACES = ["In the library", "In the lobby", "Reading", "Painting"], USES = ["Books opened", "Searches made", "Found books shown to all", "Pictures hung", "Collections shared"];
var SPANS = [["today", "Today"], ["week", "This week"], ["weeks", "5 weeks"], ["all", "All"]];
var span = "weeks", data = null, mode = 0, picked = "", frames = [], at = -1, playing = 0, edges = [], reading = 0, armed = 0;
var names = null;
try { names = new Intl.DisplayNames(["en"], { type: "region" }); } catch (e) {}
function nameOf(c) { try { return names && names.of(c) || c; } catch (e) { return c; } }
function flag(c) { return /^[A-Z]{2}$/.test(c) ? String.fromCodePoint(127397 + c.charCodeAt(0), 127397 + c.charCodeAt(1)) : ""; }
function num(n) { return Math.round(n).toLocaleString("en-US"); }
function time(s) { if (s < 60) return s ? "under 1 min" : "0 min"; var m = Math.round(s / 60); if (m < 60) return m + " min"; var h = s / 3600; return (h < 100 ? +h.toFixed(1) : num(h)) + " h"; }
function share(n, of) { if (!of) return "0 %"; var p = n / of * 100; return p > 0 && p < 1 ? "<1 %" : Math.round(p) + " %"; }
function s(n, one) { return num(n) + " " + one + (Math.round(n) === 1 ? "" : "s"); }
function dayName(d) { if (!d) return ""; var t = new Date(d.length === 7 ? d + "-01T00:00:00Z" : d + "T00:00:00Z"); return t.toLocaleDateString("en-GB", d.length === 7 ? { month: "short", year: "numeric", timeZone: "UTC" } : { day: "numeric", month: "short", timeZone: "UTC" }); }
function svg(tag, attrs) { var e = document.createElementNS(SVG, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; }

css.textContent += [
  "#tabs button{padding:2px 14px}",
  "#vis{flex:1;overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:12px 12px 28px;color:var(--ink);font:400 15px/1.4 var(--cond);font-variant-numeric:tabular-nums;letter-spacing:.02em}",
  "#vis .info{font-size:14px}",
  "#vis h3{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap}",
  ".spans{display:flex;gap:4px;margin:0 0 10px}.spans button{flex:1;padding:2px 4px}",
  "#vis button[aria-pressed=true]{background:var(--ox);color:var(--ivory);border-color:#4a0f11}",
  ".tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:0 0 12px}.tiles .card{margin:0}",
  ".big{font:500 26px/1.15 var(--cond)}",
  ".tools{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 6px}.tools button{padding:2px 10px}.tools .gap{flex:1}@media (max-width:560px){.tools .gap{flex-basis:100%}}",
  ".map{display:block;width:calc(100% + 16px);margin:0 -8px;height:auto;touch-action:pan-y;cursor:pointer;user-select:none;-webkit-user-select:none}",
  ".map.zoomed{touch-action:none;cursor:grab}",
  ".map path,.map circle{stroke:#f8f2e4;stroke-width:.7;vector-effect:non-scaling-stroke}",
  ".map circle{stroke:#231b13;stroke-width:1}",
  ".map path.sea{fill:#e7ebe9;stroke:#a9b0ac;stroke-width:1}",
  ".map .sel{stroke:#0b5f8a;stroke-width:1.6}",
  ".legend{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:14px;margin:6px 0 0}.legend span{display:flex;align-items:center;gap:5px}.legend i{width:14px;height:14px;border-radius:2px;border:1px solid rgba(35,27,19,.35)}",
  ".pick{min-height:40px;margin:6px 0 0;font:400 15px/1.3 var(--cond)}",
  ".bars{display:flex;align-items:flex-end;gap:1px;height:90px;border-bottom:1px solid var(--brassd)}.bars button{flex:1;min-width:0;min-height:0;height:100%;padding:0;border:0;border-radius:0;background:none;display:flex;align-items:flex-end}.bars i{display:block;width:100%;background:#8c3020;border-radius:2px 2px 0 0}",
  ".ends{display:flex;justify-content:space-between;font-size:13px;color:var(--mute)}",
  "#vis table{width:100%;border-collapse:collapse;font-size:15px}#vis th{font-weight:400;color:var(--mute);text-align:right;padding:0 0 4px 6px}#vis td{text-align:right;padding:0 0 0 6px;border-top:1px solid rgba(150,120,70,.26);white-space:nowrap}",
  "#vis th:first-child,#vis td:first-child{text-align:left;padding-left:0;white-space:normal;overflow-wrap:anywhere}",
  "#vis td button{width:100%;text-align:left;border:0;background:none;padding:2px 0;min-height:36px;font:400 15px/1.2 var(--cond)}",
  "#vis tr.sel td{background:#eadfc2}",
  ".line{display:flex;justify-content:space-between;gap:8px;font-size:14px}.line span:last-child{white-space:nowrap}",
  "#vis .track{margin:2px 0 7px}",
  ".chk{display:flex;gap:9px;align-items:center;min-height:44px;cursor:pointer}.chk input{width:22px;height:22px;flex:none}",
  "#vis textarea{width:100%;height:120px;font:14px/1.4 var(--cond);margin-top:8px}"
].join("");

var tVis = btn("Visitors"), vis = el("div");
tVis.setAttribute("role", "tab"); tVis.setAttribute("aria-selected", "false");
vis.id = "vis"; vis.hidden = true;
tabs.append(tVis); root.append(vis);
function toVis() {
  desk.hidden = true; vis.hidden = false; body.style.display = "none"; host.style.flex = "1";
  tMenu.setAttribute("aria-selected", "false"); tDesk.setAttribute("aria-selected", "false"); tVis.setAttribute("aria-selected", "true");
  read();
}
function away(on) { stop(); vis.hidden = true; tVis.setAttribute("aria-selected", "false"); show(on); }
tVis.onclick = toVis;
tMenu.onclick = function () { away(false); };
tDesk.onclick = function () { away(true); };

var say = el("p", "info"), spans = el("div", "spans"), page = el("div");
say.setAttribute("role", "status");
SPANS.forEach(function (x) {
  var b = btn(x[1]); b.dataset.span = x[0];
  b.onclick = function () { span = x[0]; read(); };
  spans.append(b);
});
var tiles = el("div", "tiles"), empty = el("div", "sec");
empty.append(el("h3", "", "No visits yet"),
  el("p", "info", "The game's public page sends a few small messages while somebody plays: the country, the minutes played, the kind of device and which parts were used. They show here as sums, within a minute."),
  el("p", "info", "Visits from devices where this desk was opened are not counted, and neither are visitors who switched counting off or whose browser asks not to be tracked."));

// ----- the map -----
var mapSec = el("div", "sec"), mapHead = el("h3"), tools = el("div", "tools"), byVisits = btn("Visits"), byTime = btn("Time"), play = btn("Play weeks"), zin = btn("+"), zout = btn("\u2212"), zall = btn("World");
var map = svg("svg", { "class": "map", role: "img", "aria-label": "World map of visits" }), legend = el("div", "legend"), pickLine = el("p", "pick"), otherLine = el("div", "info"), frameName = el("span", "info");
zin.setAttribute("aria-label", "Zoom in"); zout.setAttribute("aria-label", "Zoom out"); pickLine.setAttribute("role", "status");
mapHead.append(el("span", "", "Map"), frameName);
var gap = el("span", "gap"); tools.append(byVisits, byTime, play, gap, zout, zin, zall);
mapSec.append(mapHead, tools, map, legend, pickLine, otherLine);
var shapes = {}, dots = {}, view = { k: 1, x: 0, y: 0 }, land = svg("g", {}), points = svg("g", {});
for (var code in WORLD.c) { var p = svg("path", { d: WORLD.c[code], fill: NONE, "fill-rule": "evenodd" }); p.dataset.c = code; shapes[code] = p; land.append(p); }
for (var d in WORLD.dot) { var c = svg("circle", { cx: WORLD.dot[d][0], cy: WORLD.dot[d][1], r: 4, fill: NONE }); c.dataset.c = d; c.style.display = "none"; dots[d] = c; points.append(c); }
map.append(svg("path", { d: WORLD.edge, "class": "sea" }), land, points);
function look() {
  var w = WORLD.w / view.k, h = WORLD.h / view.k;
  view.x = Math.max(0, Math.min(WORLD.w - w, view.x)); view.y = Math.max(0, Math.min(WORLD.h - h, view.y));
  map.setAttribute("viewBox", (view.x - 1) + " " + (view.y - 1) + " " + (w + 2) + " " + (h + 2));
  map.classList.toggle("zoomed", view.k > 1.01);
  var px = w / (map.clientWidth || 336);
  for (var k in dots) dots[k].setAttribute("r", (k === picked ? 5.5 : 3.5) * px);
  zout.disabled = zall.disabled = view.k <= 1.01; zin.disabled = view.k >= 11.9;
}
// zoom by f, keeping the point under (cx, cy) of the screen where it is
function zoom(f, cx, cy) {
  var r = map.getBoundingClientRect(), u = cx === undefined ? 0.5 : (cx - r.left) / r.width, v = cy === undefined ? 0.5 : (cy - r.top) / r.height;
  var x = view.x + u * WORLD.w / view.k, y = view.y + v * WORLD.h / view.k;
  view.k = Math.max(1, Math.min(12, view.k * f));
  view.x = x - u * WORLD.w / view.k; view.y = y - v * WORLD.h / view.k;
  look();
}
function home() { view.k = 1; view.x = view.y = 0; look(); }
zin.onclick = function () { zoom(1.7); }; zout.onclick = function () { zoom(1 / 1.7); }; zall.onclick = home;
var fingers = new Map(), down = null, lastTap = 0;
map.addEventListener("pointerdown", function (e) {
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  down = fingers.size === 1 ? { x: e.clientX, y: e.clientY, c: e.target.dataset.c || "", moved: false } : null;
  try { map.setPointerCapture(e.pointerId); } catch (x) {}
});
map.addEventListener("pointermove", function (e) {
  var was = fingers.get(e.pointerId);
  if (!was) { if (e.pointerType === "mouse") tell(e.target.dataset.c || picked); return; }
  if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) down.moved = true;
  var r = map.getBoundingClientRect(), unit = WORLD.w / view.k / r.width;
  if (fingers.size === 1) {
    if (view.k > 1.01) { view.x -= (e.clientX - was[0]) * unit; view.y -= (e.clientY - was[1]) * unit; look(); }
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    return;
  }
  var before = Array.from(fingers.values()), d0 = Math.hypot(before[0][0] - before[1][0], before[0][1] - before[1][1]);
  var mx = (before[0][0] + before[1][0]) / 2, my = (before[0][1] + before[1][1]) / 2;
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  var after = Array.from(fingers.values()), d1 = Math.hypot(after[0][0] - after[1][0], after[0][1] - after[1][1]);
  var nx = (after[0][0] + after[1][0]) / 2, ny = (after[0][1] + after[1][1]) / 2;
  view.x -= (nx - mx) * unit; view.y -= (ny - my) * unit;
  zoom(d0 > 0 ? d1 / d0 : 1, nx, ny);
});
function lift(e) {
  if (!fingers.delete(e.pointerId)) return;
  if (e.type === "pointerup" && down && !down.moved) {
    var now = Date.now();
    if (now - lastTap < 350) { home(); lastTap = 0; }
    else { lastTap = now; pick(down.c === picked ? "" : down.c); }
  }
  down = null;
}
map.addEventListener("pointerup", lift); map.addEventListener("pointercancel", lift);
map.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse" && !fingers.size) tell(picked); });
map.addEventListener("wheel", function (e) { if (!e.ctrlKey && view.k <= 1.01 && e.deltaY > 0) return; e.preventDefault(); zoom(e.deltaY < 0 ? 1.25 : 0.8, e.clientX, e.clientY); }, { passive: false });

// what the map shows now: the weeks of the span, or one of them while they run through
function shown() {
  if (at >= 0) { var f = frames[at], c = {}; for (var k in f.c) c[k] = f.c[k]; return { c: c, v: f.v, s: f.s, other: f.o }; }
  var all = {}; data.countries.forEach(function (x) { all[x[0]] = [x[1], x[2]]; });
  return { c: all, v: data.base[0], s: data.base[1], other: data.other };
}
function value(x) { return mode ? x[1] / 60 : x[0]; }
function nice(x) { var m = Math.pow(10, Math.floor(Math.log10(x))), r = x / m; return m * (r < 1.5 ? 1 : r < 2.5 ? 2 : r < 4 ? 3 : r < 7.5 ? 5 : 10); }
// five steps, each a factor above the one before, so one big country does not make all the others look alike
function steps() {
  var max = 0, lo = mode ? 1 : 3;
  var sets = at >= 0 || playing ? frames.map(function (f) { return f.c; }) : [shown().c];
  sets.forEach(function (c) { for (var k in c) max = Math.max(max, value(c[k])); });
  max = Math.max(max, lo * 16);
  var out = [], last = lo;
  for (var i = 1; i < 5; i++) {
    var want = lo * Math.pow(max / lo, i / 5);
    last = mode ? nextTime(want, last) : Math.max(Math.round(nice(want)), last + 1);
    out.push(last);
  }
  return out;
}
// minutes that read well: the one of these nearest to what is wanted, and above the one before
var TIMES = [2, 5, 10, 20, 30, 60, 120, 180, 300, 600, 1200, 1800, 3000, 6000, 12000, 18000, 30000, 60000, 120000, 300000, 600000, 1200000];
function nextTime(want, last) {
  var best = 0;
  TIMES.forEach(function (t) { if (t > last && (!best || Math.abs(Math.log(t / want)) < Math.abs(Math.log(best / want)))) best = t; });
  return best || last * 2;
}
function step(v) { var i = 0; while (i < 4 && v >= edges[i]) i++; return i; }
function paintMap() {
  var now = shown(); edges = steps();
  for (var k in shapes) shapes[k].setAttribute("fill", now.c[k] ? RAMP[step(value(now.c[k]))] : NONE);
  for (var k2 in dots) { var has = now.c[k2]; dots[k2].style.display = has || k2 === picked ? "" : "none"; dots[k2].setAttribute("fill", has ? RAMP[step(value(has))] : NONE); }
  var unit = function (n) { return mode ? time(n * 60) : num(n); };
  var words = [["none", NONE]], lo = mode ? 0 : 3;
  for (var i = 0; i < 5; i++) {
    var a = i ? edges[i - 1] : lo, b = i < 4 ? edges[i] : 0;
    var text = i === 4 ? unit(a) + " and more" : mode ? (i ? unit(a) + " to " + unit(b) : "under " + unit(b)) : b - 1 > a ? unit(a) + " to " + unit(b - 1) : unit(a);
    words.push([text, RAMP[i]]);
  }
  legend.replaceChildren.apply(legend, words.map(function (w) { var x = el("span"), box = el("i"); box.style.background = w[1]; x.append(box, document.createTextNode(w[0])); return x; }));
  byVisits.setAttribute("aria-pressed", mode ? "false" : "true"); byTime.setAttribute("aria-pressed", mode ? "true" : "false");
  otherLine.textContent = now.other[0] || now.other[1] ? "Other countries: " + s(now.other[0], "visit") + ", " + time(now.other[1]) + " (fewer than 3 visits in a week, or country unknown)." : "Other countries: none.";
  frameName.textContent = at >= 0 ? "Week of " + dayName(frames[at].d) + ": " + s(frames[at].v, "visit") : "";
  look(); tell(picked);
}
function tell(c) {
  if (!data) return;
  if (!c) { pickLine.textContent = "Tap a country. Pinch or use + to zoom, double tap to see the world again."; return; }
  var now = shown(), x = now.c[c];
  pickLine.textContent = flag(c) + " " + nameOf(c) + ": " + (x ? s(x[0], "visit") + ", " + time(x[1]) + " played, " + share(x[0], now.v) + " of visits" : "never 3 visits in a week here");
}
function pick(c) {
  if (picked && shapes[picked]) shapes[picked].classList.remove("sel");
  if (picked && dots[picked]) dots[picked].classList.remove("sel");
  picked = c;
  if (c && shapes[c]) { shapes[c].classList.add("sel"); land.append(shapes[c]); }
  if (c && dots[c]) dots[c].classList.add("sel");
  Array.prototype.forEach.call(vis.querySelectorAll("tr[data-c]"), function (r) { r.classList.toggle("sel", r.dataset.c === c); });
  paintMap();
}
byVisits.onclick = function () { mode = 0; paintMap(); }; byTime.onclick = function () { mode = 1; paintMap(); };
function stop() { if (!playing) return; clearInterval(playing); playing = 0; at = -1; play.textContent = "Play weeks"; if (data) paintMap(); }
play.onclick = function () {
  if (playing) { stop(); return; }
  play.textContent = "Stop"; at = 0;
  playing = setInterval(function () { if (!token) { clearInterval(playing); return; } if (at >= frames.length - 1) stop(); else { at++; paintMap(); } }, Math.max(150, Math.min(800, 9000 / frames.length)));
  paintMap();
};
// every day of the span, also those without a visit
function everyDay() {
  var out = [], have = {};
  data.days.forEach(function (x) { have[x.d] = x; });
  data.days.forEach(function (x) { if (x.d.length === 7) out.push(x); });
  var first = data.span === "week" || data.span === "weeks" ? data.from : (data.days.filter(function (x) { return x.d.length === 10; })[0] || {}).d;
  for (var t = Date.parse(first || data.today); t <= Date.parse(data.today); t += 86400000) { var d = new Date(t).toISOString().slice(0, 10); out.push(have[d] || { d: d, v: 0, s: 0 }); }
  return out;
}

// ----- the rest -----
function box(title, more) { var x = el("div", "sec"), h = el("h3", "", title); x.append(h); if (more) x.append(el("p", "info", more)); return x; }
function lines(sec, rows, of, how) {
  rows.forEach(function (r) {
    var line = el("div", "line"), track = el("div", "track"), fill = el("i");
    line.append(el("span", "", r[0]), el("span", "", how(r[1]) + (of ? " \u00b7 " + share(r[1], of) : "")));
    fill.style.width = (of ? Math.min(100, r[1] / of * 100) : 0) + "%"; track.append(fill); sec.append(line, track);
  });
}
function byShare(map, words) { var keys = Object.keys(map), sum = 0; keys.forEach(function (k) { sum += map[k]; }); return { sum: sum, rows: keys.map(function (k) { return [words ? words(k) : k, map[k]]; }) }; }
function chart(title, items, label) {
  var sec = box(title), bars = el("div", "bars"), tip = el("p", "info"), ends = el("div", "ends"), max = 1;
  items.forEach(function (x) { max = Math.max(max, x[1]); });
  items.forEach(function (x) {
    var b = btn(""), i = el("i"); b.setAttribute("aria-label", x[0] + ": " + label(x)); b.title = x[0] + ": " + label(x);
    i.style.height = (x[1] ? Math.max(3, x[1] / max * 100) : 0) + "%"; b.append(i);
    b.onclick = b.onpointerenter = function () { tip.textContent = x[0] + ": " + label(x); };
    bars.append(b);
  });
  ends.append(el("span", "", items.length ? items[0][0] : ""), el("span", "", "most: " + num(max)), el("span", "", items.length ? items[items.length - 1][0] : ""));
  sec.append(bars, ends, tip);
  return sec;
}
function typical(len) { var sum = 0, i = 0, n = 0; len.forEach(function (x) { sum += x; }); if (!sum) return "none"; while (i < 4 && (n += len[i]) * 2 < sum) i++; return LENGTHS[i]; }

function draw() {
  var t = data.total, list = data.countries;
  Array.prototype.forEach.call(spans.children, function (b) { b.setAttribute("aria-pressed", b.dataset.span === span ? "true" : "false"); });
  tiles.replaceChildren.apply(tiles, [["Visits", num(t.v)], ["Hours played", t.s && t.s < 360 ? "under 0.1" : num1(t.s / 3600)], ["Usual length", typical(t.len)], ["Active now (6 min)", num(data.live)]].map(function (x) {
    var card = el("div", "card"); card.append(el("div", "info", x[0]), el("div", "big", x[1])); return card;
  }));
  empty.hidden = !!(t.v || t.s);
  var parts = [];
  if (data.capped) parts.push(el("p", "warn", "Today's limit of messages is reached: counting goes on again after midnight UTC."));
  if (t.v || t.s) {
    var days = everyDay(); frames = data.weeks; play.hidden = frames.length < 2;
    var groups = days.map(function (x) { return [x.d, x.v, x.s]; });
    if (groups.length > 62) { var by = {}; groups.forEach(function (g) { var m = g[0].slice(0, 7); if (!by[m]) by[m] = [m, 0, 0]; by[m][1] += g[1]; by[m][2] += g[2]; }); groups = Object.keys(by).sort().map(function (k) { return by[k]; }); }
    groups = groups.map(function (g) { return [dayName(g[0]), g[1], g[2]]; });
    if (span === "today") parts.push(el("p", "info", "Countries are counted by whole weeks: see This week."));
    else parts.push(mapSec);
    if (groups.length > 1) parts.push(chart("Visits by day", groups, function (x) { return s(x[1], "visit") + ", " + time(x[2]) + " played"; }));

    var cs = box("Countries", "Those with 3 visits or more in a week. The week that runs is shown in threes (3, 6, 9)."), table = el("table"), head = el("tr");
    ["Country", "Visits", "Time", "Share"].forEach(function (h) { head.append(el("th", "", h)); });
    table.append(head);
    list.forEach(function (x) {
      var row = el("tr"), name = el("td"), b = btn(flag(x[0]) + " " + nameOf(x[0]));
      row.dataset.c = x[0]; b.onclick = function () { pick(picked === x[0] ? "" : x[0]); if (picked) map.scrollIntoView({ block: "center" }); };
      name.append(b); row.append(name, el("td", "", num(x[1])), el("td", "", time(x[2])), el("td", "", share(x[1], data.base[0]))); table.append(row);
    });
    if (data.other[0] || data.other[1]) { var o = el("tr"); o.append(el("td", "", "Other"), el("td", "", num(data.other[0])), el("td", "", time(data.other[1])), el("td", "", share(data.other[0], data.base[0]))); table.append(o); }
    cs.append(table); if (span !== "today") parts.push(cs);

    var dv = box("Devices"); lines(dv, DEVICES.map(function (n, i) { return [n, t.dev[i]]; }), t.v, num); parts.push(dv);
    var ln = box("Length of a visit", "Minutes played: the page seen, and something done in the last 2 minutes."); lines(ln, LENGTHS.map(function (n, i) { return [n, t.len[i]]; }), t.v, num); parts.push(ln);
    parts.push(chart("Hour a visit began (UTC)", t.h.map(function (n, i) { return [(i < 10 ? "0" : "") + i + ":00", n]; }), function (x) { return s(x[1], "visit"); }));
    var pl = box("Where the time went"); lines(pl, PLACES.map(function (n, i) { return [n, t.p[i]]; }), t.s, time); parts.push(pl);
    var us = box("What is used", "How often, never what was searched or read."); lines(us, USES.map(function (n, i) { return [n, t.u[i]]; }), 0, num); parts.push(us);
    var vr = box("Versions of the page", "By the date the page was published, UTC."), v = byShare(t.ver); v.rows.sort(function (a, b) { return a[0] < b[0] ? 1 : -1; }); lines(vr, v.rows, v.sum, num); parts.push(vr);
    var run = box("How it runs", "Shares of the time with the library or lobby on the screen.");
    var q = byShare(t.q), far = byShare(t.far, function (k) { return k === "full" ? "Far view full" : "Far view simple"; });
    var fps = byShare(t.fps, function (k) { return +k >= 120 ? "120 and more a second" : k + " to " + (+k + 9) + " pictures a second"; });
    run.append(el("h4", "", "Picture quality")); lines(run, q.rows, q.sum, time);
    run.append(el("h4", "", "Far view")); lines(run, far.rows, far.sum, time);
    run.append(el("h4", "", "Speed")); lines(run, fps.rows, fps.sum, time);
    run.append(el("p", "info", "Starts after one that did not finish: " + num(t.r) + ". Pictures lost while playing: " + num(t.x) + "."));
    parts.push(run);
  } else stop();
  var end = box("These numbers"), copy = btn("Copy as text", "wide"), wipe = btn("Delete all numbers", "wide"), out = el("textarea");
  out.hidden = true; out.readOnly = true;
  end.append(el("p", "info", "They count visits, not people: one person who opens the page twice is two visits. No names, addresses or cookies are kept. Countries are kept by week, never by day; when a week is over, those with fewer than 3 visits in it are deleted and count as Other. Days older than 400 days are kept as months."));
  if (window.BabelVisits) {
    var label = el("label", "chk"), own = el("input"); own.type = "checkbox"; own.checked = BabelVisits.own();
    own.onchange = function () { BabelVisits.setOwn(own.checked); };
    label.append(own, el("span", "", "Do not count this device")); end.append(label);
  }
  copy.onclick = function () {
    var text = words();
    var fail = function () { out.value = text; out.hidden = false; out.focus(); out.select(); say.textContent = "Copy was blocked: the text is below."; };
    try { navigator.clipboard.writeText(text).then(function () { say.textContent = ""; copy.textContent = "Copied"; }, fail); } catch (e) { fail(); }
  };
  wipe.onclick = function () {
    if (!armed) { armed = setTimeout(function () { armed = 0; wipe.textContent = "Delete all numbers"; }, 4000); wipe.textContent = "Tap again: this cannot be undone"; return; }
    clearTimeout(armed); armed = 0; say.textContent = "Deleting...";
    call("visits", { wipe: true }).then(function () { read(); }, function (e) { say.textContent = e.message; });
  };
  end.append(copy, wipe, out);
  parts.push(end);
  page.replaceChildren.apply(page, parts);
  if (t.v || t.s) { pick(list.some(function (x) { return x[0] === picked; }) ? picked : ""); }
}
function num1(n) { return n < 100 ? String(+n.toFixed(1)) : num(n); }
function words() {
  var t = data.total, out = ["Library of Babel, visitors, " + SPANS.filter(function (x) { return x[0] === data.span; })[0][1] + " (to " + data.today + " UTC)",
    "Visits: " + num(t.v), "Time played: " + time(t.s), "Usual length: " + typical(t.len), "", "Countries:"];
  data.countries.forEach(function (x) { out.push("  " + nameOf(x[0]) + ": " + s(x[1], "visit") + ", " + time(x[2]) + ", " + share(x[1], data.base[0])); });
  if (span === "today") out.push("  (counted by whole weeks)"); else out.push("  Other: " + s(data.other[0], "visit") + ", " + time(data.other[1]));
  var group = function (title, names, list, how) { out.push("", title + ":"); names.forEach(function (n, i) { out.push("  " + n + ": " + how(list[i])); }); };
  group("Devices", DEVICES, t.dev, num); group("Length of a visit", LENGTHS, t.len, num); group("Where the time went", PLACES, t.p, time); group("What is used", USES, t.u, num);
  out.push("", "By day (visits, time):"); data.days.forEach(function (x) { out.push("  " + x.d + ": " + x.v + ", " + time(x.s)); });
  out.push("", "Visits by UTC hour they began: " + t.h.join(" "));
  var map = function (title, m, how) { out.push(title + ": " + (Object.keys(m).map(function (k) { return k + " " + how(m[k]); }).join(", ") || "none")); };
  map("Versions (visits)", t.ver, num); map("Picture quality", t.q, time); map("Far view", t.far, time); map("Pictures a second, from", t.fps, time);
  out.push("Starts after one that did not finish: " + t.r + ", pictures lost: " + t.x);
  return out.join("\n");
}

function read() {
  if (!token) return;
  var mine = ++reading; stop(); say.textContent = "Reading...";
  call("visits", { span: span }).then(function (r) { return r.json(); }).then(function (d) {
    if (mine !== reading) return;
    data = d; at = -1; say.textContent = ""; home(); draw(); look();
  }).catch(function (e) { if (mine === reading) say.textContent = "Not read. " + e.message; });
}
var again = btn("Refresh", "wide"); again.onclick = read;
WHY.no_counter = "The counter is not set up on the server.";
vis.append(spans, say, tiles, empty, page, again);
if (window.BabelVisits) BabelVisits.ownDevice();
})();
`;

export const VISITS_DESK = "\n;var WORLD = " + JSON.stringify(WORLD) + ";" + PAGE;
