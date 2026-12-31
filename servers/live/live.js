// Library of Babel live lobby. Cloudflare Worker "babel-live", Durable Object class "Lobby".
// Binding: LOBBY -> Lobby (SQLite backed). The messages are described in PROTOCOL.md.
//
// One Durable Object ("hub") holds every lobby. That keeps the free plan cheap:
// one object can never use more than about 11,100 of the 13,000 GB-s in a day,
// matchmaking needs no calls between objects, and movement is never written to storage.
//
// What this can NOT stop: the Origin check only binds web browsers. A script can send
// any Origin, so someone determined can use up the day's free messages.

const ORIGINS = ["https://vikkitor93-coder.github.io"];

const LOBBY_SIZE = 20;
const MAX_SOCKETS = 200;
// The lobby of the page (src/lobby-geo.js, LOBBY.BOUNDS and LOBBY.SPAWN): main room and gallery, in cm
const BOUNDS = [-600, 1180, -700, 700]; // x0, x1, z0, z1
// arrival places, one per seat, for a "hi" that names none
const SPAWN = Array.from({ length: 20 }, (_, i) => [[0, -85, 85, -170, 170][i % 5], 575 - Math.floor(i / 5) * 80]);
// Version 2 of the movement: also how high one's feet are, how fast up or down, what one does and where one looks. A page
// asks for it with v: 2 in "hi"; every other page goes on getting the 7 byte form, whoever sent the movement.
const HIGHEST = 250; // cm: a jump from the highest thing one can stand on ends below that
const FASTEST = 60; // 0.1 m/s, up or down
// Version 3, private lobbies only: where one is in the library, so that friends see each other there. The page sends 26
// bytes (u8 5, then 25 that only pages read: place inside a segment, and hashes of the floor and segment numbers) and the
// others of version 3 get 27 (u8 6, u8 slot, the same 25). The server relays them and reads nothing in them.
const LIB_LEN = 26;
const PHRASES = 16; // phrase numbers 0..15, the words live in the page
const GESTURES = 3; // 0 wave, 1 point, 2 nod
const FLUSH_MS = 200;
const TABLE_MAX = 8;
const TABLE_PER_PLAYER = 3;
const PERSIST_EVERY = 200;
// The lobby's clock runs on real time (UTC): a minute of it is a real minute, and day 1 is 24 December 2026, 00:00 UTC.
// A page takes the game minute as 360 + (now - start) / 1000 * speed (the pages from before this did so too), so `start`
// is sent as 06:00 of day 1. (The start moment of the earlier, quicker clock stays in storage under "world", unused.)
const DAY_ONE = Date.UTC(2026, 11, 24);
const WORLD_START = DAY_ONE + 360 * 60000;
const WORLD_SPEED = 1 / 60; // game minutes per real second
const CODE_ABC = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const OPAQUE = /^[\x21-\x7e]+$/; // printable, no spaces: not usable as free text chat
const BLOCK = ["fuck", "shit", "cunt", "nigger", "nigga", "faggot", "bitch", "whore", "slut", "rapist", "nazi", "hitler", "penis", "vagina", "porn"];
const CLOSE = { idle: 4001, full: 4002, bad: 4003, rate: 4004, day_limit: 4005, busy: 4006, replaced: 4007 };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/") {
      return new Response("Library of Babel live lobby: ok\nLOBBY binding: " + (env.LOBBY ? "present" : "MISSING") + "\n", {
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" },
      });
    }
    if (url.pathname !== "/ws") return new Response("not found", { status: 404 });
    if (request.headers.get("Upgrade") !== "websocket") return new Response("websocket only", { status: 426 });
    const origin = request.headers.get("Origin");
    if (!origin || (!ORIGINS.includes(origin) && origin !== env.EXTRA_ORIGIN)) return new Response("origin", { status: 403 });
    try {
      return await env.LOBBY.get(env.LOBBY.idFromName("hub")).fetch(request);
    } catch (err) {
      // Cloudflare refuses Durable Object calls once a free daily limit is used up.
      const limit = /exceeded|limit|quota/i.test(String((err && err.message) || err));
      return refuse(limit ? "day_limit" : "busy");
    }
  },
};

// Accept, say why, close. A browser cannot read the status of a failed upgrade, but it can read this.
function refuse(why) {
  const [client, server] = Object.values(new WebSocketPair());
  server.accept();
  server.send(JSON.stringify(why === "day_limit" ? ["x", why, secondsToReset()] : ["x", why]));
  server.close(CLOSE[why], why);
  return new Response(null, { status: 101, webSocket: client });
}

const today = () => new Date().toISOString().slice(0, 10);
const secondsToReset = () => 86400 - (Math.floor(Date.now() / 1000) % 86400); // 00:00 UTC

export class Lobby {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.idleMs = Number(env.IDLE_MS) || 300000;
    this.resumeMs = Number(env.RESUME_MS) || 30000;
    this.tableMs = Number(env.TABLE_MS) || 1800000;
    this.budget = (Number(env.DAY_BUDGET) || 90000) * 20; // counted in incoming messages
    this.limits = new WeakMap(); // ws -> rate buckets
    this.pending = new Map(); // room -> { set: Set<ws>, timer }
    this.lastFlush = new Map(); // room -> ms
    this.gone = new Map(); // resume key -> { id, room, slot, party, dest, until }
    this.tables = new Map(); // room -> [{ n, code, by, until }]
    this.use = { day: today(), n: 0 };
    this.unsaved = 0;
    this.alarmAt = null;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("p", "q"));
    ctx.blockConcurrencyWhile(async () => {
      for (const [k, v] of await ctx.storage.list()) {
        if (k.startsWith("g:")) this.gone.set(k.slice(2), v);
        else if (k.startsWith("t:")) this.tables.set(k.slice(2), v);
        else if (k === "use") this.use = v;
      }
      this.alarmAt = await ctx.storage.getAlarm();
    });
  }

  async fetch() {
    this.count(20); // a connection is one request
    if (this.spent()) return refuse("day_limit");
    if (this.ctx.getWebSockets().length >= MAX_SOCKETS) return refuse("full");
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ seen: Date.now() });
    this.ensureAlarm(Date.now() + this.idleMs);
    return new Response(null, { status: 101, webSocket: client });
  }

  // ---------- incoming ----------

  async webSocketMessage(ws, msg) {
    const a = ws.deserializeAttachment();
    if (!a || a.dead) return;
    this.count(1);
    if (this.spent()) return this.shutForToday();

    if (typeof msg !== "string") {
      if (a.id && msg.byteLength === LIB_LEN && new Uint8Array(msg)[0] === 5) return this.library(ws, a, new Uint8Array(msg));
      const long = msg.byteLength === 11;
      if (!a.id || (!long && msg.byteLength !== 7)) return this.strike(ws, 10);
      if (!this.allow(ws, "move", 5, 10)) return this.strike(ws, 1);
      const v = new DataView(msg);
      if (v.getUint8(0) !== (long ? 3 : 1)) return this.strike(ws, 10);
      a.x = clamp(v.getInt16(1, true), BOUNDS[0], BOUNDS[1]);
      a.z = clamp(v.getInt16(3, true), BOUNDS[2], BOUNDS[3]);
      a.h = v.getUint8(5);
      a.s = v.getUint8(6) & 15;
      if (!(a.s & 8)) delete a.lib; // back in the lobby
      a.b = long ? v.getUint8(9) & 7 : 0; // 0 stand, 1 crouch, 2 sit, 3 in the air; 4 more: running
      const air = (a.b & 3) === 3;
      a.y = long ? Math.min(HIGHEST, v.getUint8(7)) : 0;
      a.v = air ? clamp(v.getInt8(8), -FASTEST, FASTEST) : 0;
      a.p = long ? clamp(v.getInt8(10), -90, 90) : 0;
      a.seen = Date.now();
      ws.serializeAttachment(a);
      return this.queue(a.room, ws);
    }

    if (msg.length > 600) return this.drop(ws, "bad");
    if (!this.allow(ws, "text", 2, 8)) return this.strike(ws, 1);
    let m;
    try { m = JSON.parse(msg); } catch { return this.strike(ws, 10); }
    if (!Array.isArray(m) || typeof m[0] !== "string") return this.strike(ws, 10);
    const [type, arg] = m;
    if (!a.id) {
      if (type !== "hi" || !arg || typeof arg !== "object") return this.strike(ws, 10);
      return this.join(ws, arg);
    }
    a.seen = Date.now();

    switch (type) {
      case "g":
      case "f": {
        if (!isInt(arg, 0, (type === "g" ? GESTURES : PHRASES) - 1)) return this.strike(ws, 10);
        ws.serializeAttachment(a);
        if (!this.allow(ws, "act", 1, 3)) return;
        return this.broadcast(a.room, [type, a.slot, arg], ws);
      }
      case "me": {
        if (!arg || typeof arg !== "object") return this.strike(ws, 10);
        if (arg.name !== undefined) a.name = cleanName(arg.name);
        if (arg.look !== undefined) a.look = cleanLook(arg.look);
        ws.serializeAttachment(a);
        for (const p of this.players(a.room)) send(p.ws, ["me", a.slot, a.name, lookFor(a, p.a.two)]);
        return;
      }
      case "tp": return this.tablePut(ws, a, arg);
      case "tt": return this.tableTake(ws, a, arg);
      case "pi": { // invite to my party
        const t = this.find(a.room, arg);
        if (!t || t.ws === ws) return this.fail(ws, a, "not_here");
        if (!a.party) a.party = randomText(8);
        ws.serializeAttachment(a);
        t.a.inv = [...(t.a.inv || []).filter((i) => i !== a.id), a.id].slice(-5);
        t.ws.serializeAttachment(t.a);
        return send(t.ws, ["pi", a.id]);
      }
      case "pa": { // accept an invite
        const from = this.find(a.room, arg);
        if (!from || !from.a.party || !(a.inv || []).includes(arg)) return this.fail(ws, a, "no_invite");
        const old = a.party;
        a.party = from.a.party;
        a.dest = from.a.dest;
        a.inv = a.inv.filter((i) => i !== arg);
        ws.serializeAttachment(a);
        if (old && old !== a.party) this.tellParty(a.room, old);
        return this.tellParty(a.room, a.party);
      }
      case "pl": {
        const old = a.party;
        delete a.party;
        delete a.dest;
        ws.serializeAttachment(a);
        send(ws, ["pt", []]);
        if (old) this.tellParty(a.room, old);
        return;
      }
      case "pg": { // everyone in the party gets the same destination
        if (typeof arg !== "string" || arg.length > 200 || !OPAQUE.test(arg)) return this.strike(ws, 10);
        if (!a.party) return this.fail(ws, a, "no_party");
        ws.serializeAttachment(a);
        for (const p of this.players(a.room)) {
          if (p.a.party !== a.party) continue;
          p.a.dest = arg;
          p.ws.serializeAttachment(p.a);
          send(p.ws, ["pg", a.id, arg]);
        }
        return;
      }
      case "go": {
        const t = this.find(a.room, arg);
        if (!t) return this.fail(ws, a, "not_here");
        ws.serializeAttachment(a);
        const dest = a.party && t.a.party === a.party ? t.a.dest || "" : "";
        return send(ws, ["go", t.a.id, t.a.x, t.a.z, t.a.h, t.a.s, dest]);
      }
      case "ask": { // friends: may I come to you? Only in a private lobby
        const t = a.three && isPrivate(a.room) && this.find(a.room, arg);
        if (!t || !t.a.three || t.ws === ws) return this.fail(ws, a, "not_here");
        ws.serializeAttachment(a);
        t.a.asked = [...(t.a.asked || []).filter((i) => i !== a.id), a.id].slice(-5);
        t.ws.serializeAttachment(t.a);
        return send(t.ws, ["ask", a.id]);
      }
      case "here": { // the answer: where I am, as the pages write it
        const text = m[2];
        if (typeof text !== "string" || text.length > 400 || (text && !OPAQUE.test(text))) return this.strike(ws, 10);
        ws.serializeAttachment(a);
        const t = isPrivate(a.room) && this.find(a.room, arg);
        if (!t || !(a.asked || []).includes(arg)) return;
        a.asked = a.asked.filter((i) => i !== arg);
        ws.serializeAttachment(a);
        return send(t.ws, ["here", a.id, text]);
      }
      case "bye": return this.remove(ws, false, 1000, "bye");
      default: return this.strike(ws, 10);
    }
  }

  async webSocketClose(ws, code) {
    this.remove(ws, true, code === 1005 || code === 1006 ? 1000 : code, "closed");
    if (this.unsaved) this.saveUse();
  }

  async webSocketError(ws) {
    this.remove(ws, true, 1011, "error");
  }

  async alarm() {
    this.alarmAt = null;
    this.count(20);
    const now = Date.now();
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (a && !a.dead && now - a.seen >= this.idleMs) this.drop(ws, "idle");
    }
    for (const [key, g] of this.gone) if (g.until <= now) this.forget(key);
    for (const room of [...this.tables.keys()]) this.table(room);
    let next = Infinity;
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (a && !a.dead) next = Math.min(next, a.seen + this.idleMs);
    }
    for (const g of this.gone.values()) next = Math.min(next, g.until);
    for (const items of this.tables.values()) for (const i of items) next = Math.min(next, i.until);
    if (next < Infinity) this.ensureAlarm(Math.max(next, now + 1000));
    this.saveUse();
  }

  // ---------- joining and leaving ----------

  join(ws, hello) {
    const now = Date.now();
    for (const [key, g] of this.gone) if (g.until <= now) this.forget(key);

    let code = null; // wanted private room
    if (hello.code === "new") code = randomText(8, CODE_ABC);
    else if (typeof hello.code === "string" && hello.code !== "") {
      code = hello.code.toUpperCase();
      if (code.length !== 8 || ![...code].every((c) => CODE_ABC.includes(c))) return this.drop(ws, "bad");
    }

    // Resume: a seat held after a lost connection, or a half-dead socket still open.
    let old = null;
    const key = typeof hello.key === "string" ? hello.key : "";
    if (key) {
      const live = this.ctx.getWebSockets().find((w) => w !== ws && w.deserializeAttachment()?.key === key && !w.deserializeAttachment().dead);
      if (live) {
        old = live.deserializeAttachment();
        this.drop(live, "replaced");
      } else if (this.gone.has(key)) {
        old = this.gone.get(key);
        this.forget(key);
      }
    }

    let room = old && (!code || old.room === "c:" + code) ? old.room : null;
    const resumed = room !== null;
    if (!room) {
      const counts = this.counts();
      if (code) {
        room = "c:" + code;
        if ((counts.get(room) || 0) >= LOBBY_SIZE) return this.drop(ws, "full");
      } else {
        let best = -1;
        for (const [r, n] of counts) {
          if (r.startsWith("o:") && n < LOBBY_SIZE && (n > best || (n === best && Number(r.slice(2)) < Number(room.slice(2))))) {
            room = r;
            best = n;
          }
        }
        if (!room) {
          let i = 1;
          while (counts.has("o:" + i)) i++;
          room = "o:" + i;
        }
      }
    }

    let slot = resumed ? old.slot : 0;
    if (!resumed) {
      const used = new Set(this.players(room).map((p) => p.a.slot));
      for (const g of this.gone.values()) if (g.room === room) used.add(g.slot);
      while (used.has(slot)) slot++;
    }

    const a = {
      id: old ? old.id : randomText(8),
      key: randomText(20),
      room,
      slot,
      name: cleanName(hello.name),
      look: cleanLook(hello.look),
      x: Number.isFinite(hello.x) ? clamp(hello.x, BOUNDS[0], BOUNDS[1]) : SPAWN[slot % SPAWN.length][0],
      z: Number.isFinite(hello.z) ? clamp(hello.z, BOUNDS[2], BOUNDS[3]) : SPAWN[slot % SPAWN.length][1],
      h: isInt(hello.h, 0, 255) ? hello.h : 0,
      s: 0,
      y: 0, v: 0, b: 0, p: 0,
      seen: now,
    };
    if (isInt(hello.v, 2, 99)) a.two = 1; // this page wants the long form
    if (isInt(hello.v, 3, 99)) a.three = 1; // and the library messages
    if (resumed && old.party) { a.party = old.party; a.dest = old.dest; }
    ws.serializeAttachment(a);

    const party = a.party ? this.players(room).filter((p) => p.a.party === a.party).map((p) => p.a.id) : [];
    send(ws, ["c", { now: Date.now(), start: WORLD_START, speed: WORLD_SPEED }]); // before "w"
    send(ws, ["w", {
      v: 3,
      id: a.id,
      slot,
      key: a.key,
      code: room.startsWith("c:") ? room.slice(2) : "",
      lobby: room.startsWith("o:") ? Number(room.slice(2)) : 0,
      resumed: !!old,
      bounds: BOUNDS,
      players: this.players(room).filter((p) => p.ws !== ws).map((p) => row(p.a, a.two)),
      table: this.tableRows(room),
      party,
      dest: a.dest || "",
    }]);
    if (a.three && isPrivate(room)) for (const p of this.players(room)) if (p.ws !== ws && p.a.lib) try { ws.send(libFrame(p.a)); } catch {}
    for (const p of this.players(room)) if (p.ws !== ws) send(p.ws, ["j", row(a, p.a.two)]);
    if (a.party) this.tellParty(room, a.party);
  }

  // hold: keep the seat for a reconnect
  remove(ws, hold, code, reason, silent) {
    const a = ws.deserializeAttachment();
    try { ws.close(code, reason); } catch {}
    if (!a || a.dead) return;
    ws.serializeAttachment({ dead: true });
    this.pending.get(a.room)?.set.delete(ws);
    if (!a.id || silent) return;
    if (hold) {
      const g = { id: a.id, room: a.room, slot: a.slot, party: a.party, dest: a.dest, until: Date.now() + this.resumeMs };
      this.gone.set(a.key, g);
      this.ctx.storage.put("g:" + a.key, g); // random ids only, no name, no address
      this.ensureAlarm(g.until);
    }
    this.broadcast(a.room, ["l", a.slot]);
    if (a.party) this.tellParty(a.room, a.party);
    if (!this.players(a.room).length) this.lastFlush.delete(a.room);
  }

  drop(ws, why, silent) { // silent: tell nobody else
    send(ws, why === "day_limit" ? ["x", why, secondsToReset()] : ["x", why]);
    this.remove(ws, false, CLOSE[why], why, silent);
  }

  forget(key) {
    this.gone.delete(key);
    this.ctx.storage.delete("g:" + key);
  }

  library(ws, a, msg) {
    if (!a.three || !isPrivate(a.room)) return this.strike(ws, 1);
    if (!this.allow(ws, "move", 5, 10)) return this.strike(ws, 1);
    a.lib = Array.from(msg.subarray(1));
    a.s |= 8; // not in the lobby
    a.seen = Date.now();
    ws.serializeAttachment(a);
    const out = libFrame(a);
    for (const p of this.players(a.room)) if (p.ws !== ws && p.a.three) try { p.ws.send(out); } catch {}
  }

  // ---------- movement: one combined update, sent at most every FLUSH_MS ----------

  // No repeating timer. A message that arrives after a quiet spell goes out at once;
  // otherwise one short one-shot timer collects the rest, and then the object may sleep.
  queue(room, ws) {
    let p = this.pending.get(room);
    if (!p) this.pending.set(room, (p = { set: new Set(), timer: null }));
    p.set.add(ws);
    if (p.timer !== null) return;
    const wait = (this.lastFlush.get(room) || 0) + FLUSH_MS - Date.now();
    if (wait <= 0) this.flush(room);
    else p.timer = setTimeout(() => this.flush(room), Math.min(wait, FLUSH_MS));
  }

  flush(room) {
    const p = this.pending.get(room);
    if (!p) return;
    this.pending.delete(room);
    this.lastFlush.set(room, Date.now());
    const moved = [];
    for (const ws of p.set) {
      const a = ws.deserializeAttachment();
      if (a && !a.dead && a.room === room) moved.push({ ws, a });
    }
    if (!moved.length) return;
    const forms = [null, null]; // each form is made once, and only if somebody here wants it
    for (const q of this.players(room)) {
      if (moved.length === 1 && moved[0].ws === q.ws) continue; // no echo of only yourself
      const two = q.a.two ? 1 : 0;
      try { q.ws.send(forms[two] || (forms[two] = moves(moved, two))); } catch {}
    }
  }

  // ---------- table ----------

  table(room) {
    const now = Date.now();
    const all = this.tables.get(room) || [];
    const live = all.filter((i) => i.until > now);
    if (live.length !== all.length) this.saveTable(room, live);
    return live;
  }

  tableRows(room) {
    const now = Date.now();
    return this.table(room).map((i) => [i.n, i.code, Math.round((i.until - now) / 1000), i.by]);
  }

  saveTable(room, items) {
    if (items.length) {
      this.tables.set(room, items);
      this.ctx.storage.put("t:" + room, items);
    } else {
      this.tables.delete(room);
      this.ctx.storage.delete("t:" + room);
    }
  }

  tablePut(ws, a, code) {
    if (typeof code !== "string" || code.length > 120 || !OPAQUE.test(code)) return this.strike(ws, 10);
    ws.serializeAttachment(a);
    if (!this.allow(ws, "table", 0.2, 3)) return send(ws, ["e", "slow"]);
    const items = this.table(a.room);
    if (items.some((i) => i.code === code)) return send(ws, ["e", "on_table"]);
    if (items.length >= TABLE_MAX || items.filter((i) => i.by === a.id).length >= TABLE_PER_PLAYER) return send(ws, ["e", "table_full"]);
    let n = 0;
    while (items.some((i) => i.n === n)) n++;
    const item = { n, code, by: a.id, until: Date.now() + this.tableMs };
    this.saveTable(a.room, [...items, item]);
    this.ensureAlarm(item.until);
    this.broadcast(a.room, ["t", this.tableRows(a.room)]);
  }

  tableTake(ws, a, n) {
    ws.serializeAttachment(a);
    const items = this.table(a.room);
    const item = items.find((i) => i.n === n);
    if (!item || item.by !== a.id) return send(ws, ["e", "not_yours"]);
    this.saveTable(a.room, items.filter((i) => i !== item));
    this.broadcast(a.room, ["t", this.tableRows(a.room)]);
  }

  // ---------- helpers ----------

  players(room) {
    const out = [];
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (a && a.id && !a.dead && (room === undefined || a.room === room)) out.push({ ws, a });
    }
    return out;
  }

  counts() {
    const m = new Map();
    for (const { a } of this.players()) m.set(a.room, (m.get(a.room) || 0) + 1);
    for (const g of this.gone.values()) m.set(g.room, (m.get(g.room) || 0) + 1);
    return m;
  }

  find(room, id) {
    return this.players(room).find((p) => p.a.id === id);
  }

  broadcast(room, message, except) {
    const text = JSON.stringify(message);
    for (const p of this.players(room)) if (p.ws !== except) try { p.ws.send(text); } catch {}
  }

  tellParty(room, party) {
    const members = this.players(room).filter((p) => p.a.party === party);
    const ids = members.map((p) => p.a.id);
    for (const p of members) send(p.ws, ["pt", ids]);
  }

  fail(ws, a, why) {
    ws.serializeAttachment(a);
    send(ws, ["e", why]);
  }

  allow(ws, kind, perSecond, burst) {
    let all = this.limits.get(ws);
    if (!all) this.limits.set(ws, (all = {}));
    const now = Date.now();
    const b = all[kind] || (all[kind] = { tokens: burst, at: now });
    b.tokens = Math.min(burst, b.tokens + ((now - b.at) / 1000) * perSecond);
    b.at = now;
    if (b.tokens < 1) return false;
    b.tokens -= 1;
    return true;
  }

  // Bad or too frequent messages add up; 50 points within a minute closes the connection.
  strike(ws, points) {
    let all = this.limits.get(ws);
    if (!all) this.limits.set(ws, (all = {}));
    const now = Date.now();
    if (!all.strikes || now - all.strikes.at > 60000) all.strikes = { at: now, n: 0 };
    all.strikes.n += points;
    if (all.strikes.n >= 50) this.drop(ws, points === 1 ? "rate" : "bad");
  }

  ensureAlarm(at) {
    if (this.alarmAt !== null && this.alarmAt <= at) return;
    this.alarmAt = at;
    this.ctx.storage.setAlarm(at);
  }

  // Own estimate of the day's requests, so players are told before Cloudflare cuts off.
  count(n) {
    const day = today();
    if (this.use.day !== day) this.use = { day, n: 0 };
    this.use.n += n;
    this.unsaved += n;
    if (this.unsaved >= PERSIST_EVERY) this.saveUse();
  }

  saveUse() {
    this.unsaved = 0;
    this.ctx.storage.put("use", this.use);
  }

  spent() {
    return this.use.n > this.budget;
  }

  shutForToday() {
    this.saveUse();
    for (const ws of this.ctx.getWebSockets()) this.drop(ws, "day_limit", true);
  }
}

function send(ws, message) {
  try { ws.send(JSON.stringify(message)); } catch {}
}

const row = (a, two) => [a.slot, a.id, a.name, lookFor(a, two), a.x, a.z, a.h, a.s, ...(two ? [a.y || 0, a.v || 0, a.b || 0, a.p || 0] : [])];

// one update for a whole lobby: 7 bytes a player, or 11 for the pages of version 2
function moves(moved, two) {
  const size = two ? 11 : 7;
  const buf = new ArrayBuffer(2 + moved.length * size);
  const v = new DataView(buf);
  v.setUint8(0, two ? 4 : 2);
  v.setUint8(1, moved.length);
  moved.forEach(({ a }, i) => {
    const at = 2 + i * size;
    v.setUint8(at, a.slot);
    v.setInt16(at + 1, a.x, true);
    v.setInt16(at + 3, a.z, true);
    v.setUint8(at + 5, a.h);
    v.setUint8(at + 6, a.s);
    if (!two) return;
    v.setUint8(at + 7, a.y || 0);
    v.setInt8(at + 8, a.v || 0);
    v.setUint8(at + 9, a.b || 0);
    v.setInt8(at + 10, a.p || 0);
  });
  return buf;
}
const isPrivate = (room) => room.startsWith("c:");
const libFrame = (a) => { const o = new Uint8Array(LIB_LEN + 1); o[0] = 6; o[1] = a.slot; o.set(a.lib, 2); return o.buffer; };
const isInt = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, Math.round(n)));

function randomText(length, abc = "abcdefghijkmnpqrstuvwxyz23456789") {
  let out = "";
  for (const b of crypto.getRandomValues(new Uint8Array(length))) out += abc[b % abc.length];
  return out;
}

// 4 numbers, or 6 from a page of version 2. The first four alone are a whole look: all that older pages know, and get.
const lookFor = (a, two) => (two ? a.look : a.look.slice(0, 4));

function cleanLook(look) {
  return Array.from({ length: Array.isArray(look) && look.length > 4 ? 6 : 4 }, (_, i) => (Array.isArray(look) && isInt(look[i], 0, 31) ? look[i] : 0));
}

function cleanName(raw) {
  if (typeof raw !== "string") return "Reader";
  const name = raw.slice(0, 100).normalize("NFKC").replace(/[^\p{L}\p{M}\p{N} _.'-]/gu, "").replace(/(\p{M}{2})\p{M}+/gu, "$1").replace(/\s+/g, " ").trim();
  const link = /www\.|https?|\p{L}{2,}\s?\.\s?(com|net|org|io|gg|is|ru|uk|de|me|ly|app|xyz|tv|co)(?![\p{L}])/iu;
  const plain = name.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")
    .replace(/0/g, "o").replace(/1/g, "i").replace(/3/g, "e").replace(/4/g, "a").replace(/5/g, "s").replace(/[^a-z]/g, "");
  if (!name || link.test(raw) || link.test(name) || BLOCK.some((w) => plain.includes(w))) return "Reader";
  return [...name].slice(0, 16).join("").trim();
}
