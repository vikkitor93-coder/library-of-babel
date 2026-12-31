// Runs live.js in the local Workers runtime (miniflare 4). No account needed.
//   npm install miniflare@4   (anywhere; set MINIFLARE_DIR to that folder if it is not this one)
//   node test.mjs
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import { dirname, join as path } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(path(process.env.MINIFLARE_DIR || here, "noop.js"));
const { Miniflare } = require("miniflare");
const WebSocket = require("ws"); // comes with miniflare

const SITE = "https://vikkitor93-coder.github.io";
const source = readFileSync(path(here, "live.js"), "utf8");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Test-only wrapper: logs each time the object is built, and can fake a used-up limit.
const wrapper = `
import worker, { Lobby as Real } from "./live.js";
export class Lobby extends Real { constructor(c, e) {
  const put = c.storage.put.bind(c.storage);
  c.storage.put = (k, v) => { if (k === "world") console.log("WORLDPUT"); return put(k, v); };
  super(c, e); console.log("BOOT"); } }
let fail = null;
export default { fetch(request, env, ctx) {
  const url = new URL(request.url);
  if (url.pathname === "/__fail") { fail = url.searchParams.get("m"); return new Response("ok"); }
  if (fail) env = { LOBBY: { idFromName: () => 0, get: () => ({ fetch() { throw new Error(fail); } }) } };
  return worker.fetch(request, env, ctx);
} };`;

let boots = 0, worldPuts = 0;
const problems = [];
async function start(bindings = {}, extra = {}) {
  const mf = new Miniflare({
    ...extra,
    modules: [
      { type: "ESModule", path: "wrapper.js", contents: wrapper },
      { type: "ESModule", path: "live.js", contents: source },
    ],
    compatibilityDate: "2026-07-01",
    durableObjects: { LOBBY: { className: "Lobby", useSQLite: true } },
    bindings,
    handleRuntimeStdio(out, err) {
      out.on("data", (d) => { boots += (String(d).match(/BOOT/g) || []).length; worldPuts += (String(d).match(/WORLDPUT/g) || []).length; });
      err.on("data", (d) => problems.push(String(d)));
    },
  });
  const url = (await mf.ready).origin.replace("http", "ws") + "/ws";
  return { mf, url };
}

class Player {
  constructor(url, origin = SITE) {
    this.text = [];
    this.binary = [];
    this.bytesIn = 0;
    this.bytesOut = 0;
    this.closed = null;
    this.ws = new WebSocket(url, { origin });
    this.open = new Promise((ok, no) => { this.ws.on("open", ok); this.ws.on("error", no); });
    this.ws.on("message", (data, isBinary) => {
      this.bytesIn += data.length + 2; // 2 = WebSocket frame header for short messages
      if (isBinary) this.binary.push(data);
      else this.text.push(data.toString() === "q" ? ["q"] : JSON.parse(data.toString()));
    });
    this.ws.on("close", (code) => { this.closed = code; });
  }
  send(...message) { this.ws.send(JSON.stringify(message)); }
  move(x, z, h = 0, s = 1) {
    const b = Buffer.alloc(7);
    b.writeUInt8(1, 0); b.writeInt16LE(x, 1); b.writeInt16LE(z, 3); b.writeUInt8(h, 5); b.writeUInt8(s, 6);
    this.bytesOut += b.length + 6; // header plus client mask
    this.ws.send(b);
  }
  // version 2: o = { y, v, b, p }
  move2(x, z, h, s, o = {}) {
    const b = Buffer.alloc(11);
    b.writeUInt8(3, 0); b.writeInt16LE(x, 1); b.writeInt16LE(z, 3); b.writeUInt8(h, 5); b.writeUInt8(s, 6);
    b.writeUInt8(o.y || 0, 7); b.writeInt8(o.v || 0, 8); b.writeUInt8(o.b || 0, 9); b.writeInt8(o.p || 0, 10);
    this.bytesOut += b.length + 6;
    this.ws.send(b);
  }
  async until(check, what, ms = 4000) {
    const end = Date.now() + ms;
    for (;;) {
      const found = check();
      if (found) return found;
      assert(Date.now() < end, "timed out waiting for " + what);
      await sleep(10);
    }
  }
  async next(type, ms) {
    const i = await this.until(() => this.text.findIndex((m) => m[0] === type) + 1, type, ms);
    return this.text.splice(i - 1, 1)[0];
  }
  async closedWith(code) { await this.until(() => this.closed !== null, "close " + code, 8000); assert.equal(this.closed, code); }
}

async function join(url, hello = {}) {
  const p = new Player(url);
  await p.open;
  p.send("hi", { name: "Ann", look: [1, 2, 3, 4], ...hello });
  p.clock = (await p.next("c"))[1];
  p.me = (await p.next("w"))[1];
  return p;
}
const records = (buf) => {
  assert.equal(buf[0], 2);
  assert.equal(buf.length, 2 + buf[1] * 7);
  return Array.from({ length: buf[1] }, (_, i) => {
    const at = 2 + i * 7;
    return { slot: buf[at], x: buf.readInt16LE(at + 1), z: buf.readInt16LE(at + 3), h: buf[at + 5], s: buf[at + 6] };
  });
};
const records2 = (buf) => {
  assert.equal(buf[0], 4);
  assert.equal(buf.length, 2 + buf[1] * 11);
  return Array.from({ length: buf[1] }, (_, i) => {
    const at = 2 + i * 11;
    return { slot: buf[at], x: buf.readInt16LE(at + 1), z: buf.readInt16LE(at + 3), h: buf[at + 5], s: buf[at + 6], y: buf[at + 7], v: buf.readInt8(at + 8), b: buf[at + 9], p: buf.readInt8(at + 10) };
  });
};
const leave = (...list) => Promise.all(list.map((p) => { if (p.closed === null) p.send("bye"); return p.until(() => p.closed !== null, "bye"); }));

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test("status page, origin allow-list", async ({ url }) => {
  const http = url.replace("ws", "http").replace(/\/ws$/, "/");
  assert.match(await (await fetch(http)).text(), /LOBBY binding: present/);
  const bad = new Player(url, "https://evil.example");
  await assert.rejects(bad.open, /403/);
});

test("25 players: 20 in lobby 1, 5 in lobby 2, fullest with room is filled first", async ({ url }) => {
  const all = [];
  for (let i = 0; i < 25; i++) all.push(await join(url, { name: "P" + i }));
  assert.deepEqual(all.map((p) => p.me.lobby), [...Array(20).fill(1), ...Array(5).fill(2)]);
  assert.equal(new Set(all.slice(0, 20).map((p) => p.me.slot)).size, 20);
  assert.equal(all[19].me.players.length, 19);
  await leave(all[3], all[4]);
  const a = await join(url), b = await join(url), c = await join(url);
  assert.deepEqual([a.me.lobby, b.me.lobby, c.me.lobby], [1, 1, 2]);
  await leave(...all, a, b, c);
});

test("private invite code, names cleaned, private lobby full", async ({ url }) => {
  const host = await join(url, { code: "new", name: "  Jón   Þór  " });
  assert.match(host.me.code, /^[2-9A-HJKMNP-Z]{8}$/);
  assert.equal(host.me.lobby, 0);
  const friend = await join(url, { code: host.me.code.toLowerCase(), name: "visit www.x.com" });
  assert.equal(friend.me.code, host.me.code);
  assert.equal(friend.me.players[0][2], "Jón Þór");
  assert.equal((await host.next("j"))[1][2], "Reader");
  const stranger = await join(url);
  assert.equal(stranger.me.players.length, 0);
  for (const [name, want] of [["sh1t head", "Reader"], ["example.com", "Reader"], ["A".repeat(40), "A".repeat(16)], ["<b>Bo</b>", "bBob"], [42, "Reader"], ["Mr. Smith", "Mr. Smith"]]) {
    await sleep(520);
    friend.send("me", { name, look: [99, 5] });
    const m = await host.next("me");
    assert.equal(m[2], want, String(name));
    assert.deepEqual(m[3], [0, 5, 0, 0]);
  }
  const more = [];
  for (let i = 0; i < 18; i++) more.push(await join(url, { code: host.me.code }));
  const late = new Player(url);
  await late.open;
  late.send("hi", { code: host.me.code });
  await late.closedWith(4002);
  await leave(host, friend, stranger, ...more);
});

test("movement: combined, clamped, throttled, last change never stuck", async ({ url }) => {
  const a = await join(url), b = await join(url), c = await join(url);
  b.move(30000, -30000, 9, 1 | 4);
  await c.until(() => c.binary.length, "update");
  assert.deepEqual(records(c.binary[0]), [{ slot: b.me.slot, x: 1180, z: -700, h: 9, s: 5 }]);
  c.binary.length = 0;
  a.move(1, 1); b.move(2, 2); a.move(3, 3); // within 200 ms of the last send
  await sleep(500);
  assert.equal(c.binary.length, 1, "one combined update");
  assert.deepEqual(records(c.binary[0]).map((r) => r.x).sort(), [2, 3]);
  await leave(a, b, c);
});

test("version 2: height, jump, crouch, seat and look, each page in its own form", async ({ url }) => {
  const old = await join(url), a = await join(url, { v: 2 }), b = await join(url, { v: 2 });
  assert.equal(old.me.v, 3); // an old page does not look at it
  assert.equal(old.me.players.length, 0);
  assert.deepEqual(a.me.players.map((r) => r.length), [12], "a new page gets long rows");
  const j = await old.until(() => old.text.find((m) => m[0] === "j" && m[1][1] === b.me.id), "b joins");
  assert.equal(j[1].length, 8, "an old one the short rows");
  assert.equal((await a.until(() => a.text.find((m) => m[0] === "j" && m[1][1] === b.me.id), "b joins"))[1].length, 12);
  // new page moves: the new one gets everything, the old one what it knows
  a.move2(100, -240, 7, 1 | 4, { y: 84, v: 49, b: 3 | 4, p: -30 });
  await b.until(() => b.binary.length, "long update"); await old.until(() => old.binary.length, "short update");
  assert.deepEqual(records2(b.binary[0]), [{ slot: a.me.slot, x: 100, z: -240, h: 7, s: 5, y: 84, v: 49, b: 7, p: -30 }]);
  assert.deepEqual(records(old.binary[0]), [{ slot: a.me.slot, x: 100, z: -240, h: 7, s: 5 }]);
  // old page moves: the new one gets it in the long form, on the floor
  b.binary.length = 0; old.move(5, 6, 8, 1);
  await b.until(() => b.binary.length, "update of the old page");
  assert.deepEqual(records2(b.binary[0]), [{ slot: old.me.slot, x: 5, z: 6, h: 8, s: 1, y: 0, v: 0, b: 0, p: 0 }]);
  // everything is limited: too high, too fast, unknown bits, speed without being in the air
  b.binary.length = 0; await sleep(250); a.move2(30000, -30000, 255, 255, { y: 255, v: -128, b: 255, p: 127 });
  await b.until(() => b.binary.length, "update");
  assert.deepEqual(records2(b.binary[0]), [{ slot: a.me.slot, x: 1180, z: -700, h: 255, s: 15, y: 250, v: -60, b: 7, p: 90 }]);
  b.binary.length = 0; await sleep(250); a.move2(0, 0, 0, 0, { y: 46, v: 55, b: 2, p: -128 });
  await b.until(() => b.binary.length, "update");
  assert.deepEqual(records2(b.binary[0]), [{ slot: a.me.slot, x: 0, z: 0, h: 0, s: 0, y: 46, v: 0, b: 2, p: -90 }]);
  // who joins later sees how they are now; an old page only the short row
  const c = await join(url, { v: 2 }), d = await join(url, { v: "2" });
  assert.deepEqual(c.me.players.find((r) => r[1] === a.me.id).slice(8), [46, 0, 2, -90]);
  assert.equal(d.me.players.find((r) => r[1] === a.me.id).length, 8, "v must be a number");
  // a page that sends the short form after the long one stands on the floor again
  b.binary.length = 0; await sleep(250); a.move(10, 10); await b.until(() => b.binary.length, "update");
  assert.deepEqual(records2(b.binary[0]).map((r) => [r.y, r.v, r.b, r.p]), [[0, 0, 0, 0]]);
  await leave(old, a, b, c, d);
});

test("version 2: a look of six numbers, older pages get the first four", async ({ url }) => {
  const six = [1, 31, 3, 4, 5, 6];
  const old = await join(url), a = await join(url, { v: 2, look: six }), b = await join(url, { v: 2, look: [1, 32, "3", 4.5, -1, 6, 7, 8] });
  const joined = async (who, id) => (await who.until(() => who.text.find((m) => m[0] === "j" && m[1][1] === id), "joins"))[1][3];
  assert.deepEqual(await joined(old, a.me.id), [1, 31, 3, 4]);
  assert.deepEqual(await joined(a, b.me.id), [1, 0, 0, 0, 0, 6], "bad numbers are 0, never more than six");
  assert.deepEqual(b.me.players.find((r) => r[1] === a.me.id)[3], six);
  assert.deepEqual(b.me.players.find((r) => r[1] === old.me.id)[3], [1, 2, 3, 4], "four stay four");
  const late = await join(url);
  assert.deepEqual(late.me.players.find((r) => r[1] === a.me.id)[3], [1, 31, 3, 4]);
  a.send("me", { look: [9, 8, 7, 6, 5, 4] });
  for (const [who, want] of [[a, [9, 8, 7, 6, 5, 4]], [b, [9, 8, 7, 6, 5, 4]], [old, [9, 8, 7, 6]], [late, [9, 8, 7, 6]]]) assert.deepEqual((await who.next("me"))[3], want);
  a.send("me", { look: [2, 2, 2, 2] }); // back to a short one
  assert.deepEqual((await b.next("me"))[3], [2, 2, 2, 2]);
  await leave(old, a, b, late);
});

test("version 2: wrong sizes and marks are refused, the limit is the same", async ({ url }) => {
  const a = await join(url, { v: 2 }), watch = await join(url, { v: 2 });
  for (const bytes of [[3, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [3, 0, 0, 0, 0, 0, 0, 0, 0, 0], [4, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]]) a.ws.send(Buffer.from(bytes));
  await sleep(400);
  assert.equal(watch.binary.length, 0);
  assert.equal(a.closed, null);
  a.ws.send(Buffer.from([9]));
  await a.closedWith(4003);
  const fast = await join(url, { v: 2 });
  for (let i = 0; i < 100; i++) fast.move2(i, i, 0, 1, { y: i, b: 3 });
  await fast.closedWith(4004);
  assert(watch.binary.length <= 3);
  await leave(watch);
});

test("lobby bounds and arrival places", async ({ url }) => {
  const a = await join(url), b = await join(url);
  assert.deepEqual(a.me.bounds, [-600, 1180, -700, 700]);
  assert.deepEqual(b.me.players[0].slice(4, 6), [0, 575]); // no x, z in "hi": the seat's place
  const c = await join(url, { x: -30000, z: 30000 });
  const row = (await a.until(() => a.text.find((m) => m[0] === "j" && m[1][1] === c.me.id), "c joins"))[1];
  assert.deepEqual(row.slice(4, 6), [-600, 700]);
  const d = await join(url);
  assert.deepEqual(d.me.players.find((r) => r[1] === b.me.id).slice(4, 6), [-85, 575]);
  await leave(a, b, c, d);
});

test("gestures and phrases are numbers only", async ({ url }) => {
  const a = await join(url), b = await join(url);
  a.send("g", 0); a.send("f", 3);
  assert.deepEqual(await b.next("g"), ["g", a.me.slot, 0]);
  assert.deepEqual(await b.next("f"), ["f", a.me.slot, 3]);
  a.send("f", "hello there");
  a.send("chat", "hello");
  await sleep(200);
  assert(!b.text.some((m) => m[0] === "f" || m[0] === "chat"));
  await leave(a, b);
});

test("party: invite, accept, same destination, go to friend; no invite no join", async ({ url }) => {
  const a = await join(url), b = await join(url), c = await join(url);
  c.send("pa", a.me.id);
  assert.deepEqual(await c.next("e"), ["e", "no_invite"]);
  a.send("pi", b.me.id);
  assert.deepEqual(await b.next("pi"), ["pi", a.me.id]);
  b.send("pa", a.me.id);
  assert.deepEqual((await a.next("pt"))[1].sort(), [a.me.id, b.me.id].sort());
  await b.next("pt");
  const dest = "door:hex-17/shelf:3".padEnd(200, "x");
  a.send("pg", dest);
  assert.deepEqual(await a.next("pg"), ["pg", a.me.id, dest]);
  assert.deepEqual(await b.next("pg"), ["pg", a.me.id, dest]);
  await sleep(100);
  assert(!c.text.some((m) => m[0] === "pg"));
  a.move(120, -40);
  await sleep(300);
  b.send("go", a.me.id);
  assert.deepEqual(await b.next("go"), ["go", a.me.id, 120, -40, 0, 1, dest]);
  c.send("go", a.me.id);
  assert.equal((await c.next("go"))[6], "");
  c.send("go", "nobody00");
  assert.deepEqual(await c.next("e"), ["e", "not_here"]);
  b.send("pl");
  assert.deepEqual(await b.next("pt"), ["pt", []]);
  assert.deepEqual(await a.next("pt"), ["pt", [a.me.id]]);
  await leave(a, b, c);
});

test("table: put, limits, take only your own, newcomers see it", async ({ url }) => {
  const a = await join(url), b = await join(url), c = await join(url);
  for (const code of ["BOOK-1", "BOOK-2", "BOOK-3"]) a.send("tp", code);
  await a.until(() => a.text.filter((m) => m[0] === "t").length === 3, "3 items");
  await sleep(5200);
  a.send("tp", "BOOK-4");
  assert.deepEqual(await a.next("e"), ["e", "table_full"]);
  for (const code of ["b1", "b2", "b3"]) b.send("tp", code);
  await a.until(() => a.text.filter((m) => m[0] === "t").length === 6, "6 items"); // order across two sockets is not fixed
  for (const code of ["c1", "c2", "c3"]) c.send("tp", code);
  assert.deepEqual(await c.next("e"), ["e", "table_full"]);
  const d = await join(url);
  assert.equal(d.me.table.length, 8);
  assert(d.me.table[0][2] > 1700);
  d.send("tt", 0);
  assert.deepEqual(await d.next("e"), ["e", "not_yours"]);
  d.text.length = 0;
  a.send("tt", 0);
  assert.equal((await d.next("t"))[1].length, 7);
  d.send("tp", "has a space");
  d.send("tp", "x".repeat(121));
  await sleep(200);
  assert(!d.text.some((m) => m[0] === "t"));
  await leave(a, b, c, d);
});

test("bad messages and rate limit close the connection", async ({ url }) => {
  const a = await join(url), watch = await join(url);
  for (let i = 0; i < 6; i++) a.ws.send("not json {");
  await a.closedWith(4003);
  assert.deepEqual(await watch.next("l"), ["l", a.me.slot]);
  const big = await join(url);
  big.ws.send("x".repeat(5000));
  await big.closedWith(4003);
  const shortb = await join(url);
  for (let i = 0; i < 6; i++) shortb.ws.send(Buffer.from([1, 2]));
  await shortb.closedWith(4003);
  const early = new Player(url);
  await early.open;
  for (let i = 0; i < 6; i++) early.send("g", 0);
  await early.closedWith(4003);
  const fast = await join(url);
  watch.binary.length = 0;
  for (let i = 0; i < 100; i++) fast.move(i, i);
  await fast.closedWith(4004);
  assert(watch.binary.length <= 3);
  await leave(watch);
});

test("reconnect within 30 s keeps id, seat and party; half-dead socket is replaced", async ({ url }) => {
  const a = await join(url), b = await join(url);
  a.send("pi", b.me.id); await b.next("pi");
  b.send("pa", a.me.id); await a.next("pt");
  b.ws.terminate(); // phone loses signal
  assert.deepEqual(await a.next("l"), ["l", b.me.slot]);
  const c = await join(url);
  assert.notEqual(c.me.slot, b.me.slot, "seat is held");
  const again = await join(url, { key: b.me.key, name: "Ben" });
  assert.deepEqual([again.me.id, again.me.slot, again.me.resumed, again.me.party.length], [b.me.id, b.me.slot, true, 2]);
  const twice = await join(url, { key: again.me.key });
  await again.closedWith(4007);
  assert.equal(twice.me.id, b.me.id);
  const wrong = await join(url, { key: "nope" });
  assert.notEqual(wrong.me.id, b.me.id);
  await leave(a, c, twice, wrong);
});

test("hibernation: state, seats and table survive the object being put to sleep", async ({ url }) => {
  const a = await join(url, { name: "Sleepy" }), b = await join(url), c = await join(url);
  a.send("tp", "KEPT");
  await a.next("t");
  a.move(77, 88);
  c.ws.terminate();
  await a.next("l");
  const before = boots;
  await sleep(13000); // workerd hibernates after about 10 quiet seconds
  b.send("go", a.me.id);
  assert.deepEqual((await b.next("go")).slice(2, 4), [77, 88]);
  assert(boots > before, "the object was not rebuilt, so hibernation was not exercised");
  const d = await join(url, { key: c.me.key });
  assert.equal(d.me.id, c.me.id);
  assert.equal(d.me.table[0][1], "KEPT");
  assert(d.me.players.some((p) => p[2] === "Sleepy"));
  a.ws.send("p");
  await a.next("q");
  await leave(a, b, d);
});

test("world clock: real time (UTC) for all from a fixed start, the stored moment left alone, the same through hibernation and restart", async () => {
  const dir = mkdtempSync(path(tmpdir(), "live-"));
  let server;
  try {
    worldPuts = 0;
    const START = Date.UTC(2026, 11, 24, 6); // 06:00 of day 1: a page adds its 360 minutes to it
    server = await start({}, { durableObjectsPersist: dir });
    const a = await join(server.url);
    await sleep(1100);
    const b = await join(server.url, { code: "new" }); // another lobby, the same world
    assert.deepEqual([a.clock.start, a.clock.speed], [b.clock.start, b.clock.speed]);
    assert.equal(a.clock.speed, 1 / 60);
    assert.equal(a.clock.start, START);
    assert(Math.abs(a.clock.now - Date.now()) < 2000, "the true time");
    // what a page works out: the true time of day (UTC), and days since 24 December 2026
    const minute = 360 + ((a.clock.now - a.clock.start) / 1000) * a.clock.speed, t = new Date(a.clock.now);
    assert.equal(Math.floor(minute) % 1440, ((t.getUTCHours() * 60 + t.getUTCMinutes()) + 1440) % 1440);
    assert.equal(Math.floor(minute / 1440), Math.floor((a.clock.now - Date.UTC(2026, 11, 24)) / 86400000));
    assert(b.clock.now - a.clock.now >= 1000, "the server's time goes on");
    a.move(5, 5);
    const boot = boots;
    await sleep(13000); // hibernates
    const c = await join(server.url);
    assert(boots > boot, "the object was not rebuilt, so hibernation was not exercised");
    assert.equal(c.clock.start, a.clock.start);
    await leave(a, b, c);
    await sleep(300);
    await server.mf.dispose();
    server = await start({}, { durableObjectsPersist: dir }); // as after a new deploy
    const d = await join(server.url);
    assert.equal(d.clock.start, a.clock.start);
    assert(d.clock.now - a.clock.now >= 14000, "it ran while nobody was online");
    await leave(d);
    await sleep(100);
    assert.equal(worldPuts, 0, "the stored moment is neither written nor changed");
  } finally {
    await server?.mf.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("idle players are dropped; short resume and table expiry", async () => {
  const { mf, url } = await start({ IDLE_MS: "2000", RESUME_MS: "800", TABLE_MS: "1500" });
  try {
    const idle = await join(url), busy = await join(url);
    const silent = new Player(url);
    await silent.open;
    idle.send("tp", "OLD");
    const timer = setInterval(() => busy.move(1, 1), 400);
    await idle.closedWith(4001);
    // Local workerd does not deliver the close frame to a socket that never sent anything,
    // so here (and in the page) ["x",...] is what counts.
    assert.deepEqual(await silent.next("x"), ["x", "idle"]);
    silent.ws.terminate();
    assert.equal(busy.closed, null);
    const lost = await join(url);
    assert.equal(lost.me.table.length, 0);
    lost.ws.terminate();
    await sleep(1200);
    const back = await join(url, { key: lost.me.key });
    assert.notEqual(back.me.id, lost.me.id);
    clearInterval(timer);
    await leave(busy, back);
  } finally { await mf.dispose(); }
});

test("day limit: own budget and Cloudflare refusing are both told plainly", async () => {
  const { mf, url } = await start({ DAY_BUDGET: "3" }); // 60 message units
  try {
    const a = await join(url);
    for (let i = 0; i < 9; i++) { await sleep(5); a.move(i, i); }
    for (let i = 0; i < 4 && a.closed === null; i++) { await sleep(250); for (let j = 0; j < 9; j++) a.move(j, j); await sleep(1600); }
    await a.closedWith(4005);
    const said = await a.next("x");
    assert(said[1] === "day_limit" && said[2] > 0 && said[2] <= 86400);
    const b = new Player(url);
    await b.closedWith(4005);
    const http = url.replace("ws", "http").replace(/\/ws$/, "");
    await fetch(http + "/__fail?m=" + encodeURIComponent("Exceeded allowed duration in Durable Objects free tier."));
    const c = new Player(url);
    await c.closedWith(4005);
    assert.equal(c.text[0][1], "day_limit");
    await fetch(http + "/__fail?m=Network+connection+lost");
    const d = new Player(url);
    await d.closedWith(4006);
  } finally { await mf.dispose(); }
});

for (const two of [false, true]) test("measure: 20 players all moving 5 times a second" + (two ? ", version 2" : ""), async ({ url }) => {
  const all = [];
  for (let i = 0; i < 20; i++) all.push(await join(url, two ? { v: 2 } : {}));
  await sleep(300);
  for (const p of all) { p.bytesIn = 0; p.bytesOut = 0; p.binary.length = 0; }
  const seconds = 10, started = Date.now(), timers = [];
  all.forEach((p, i) => timers.push(setTimeout(() => {
    let n = 0;
    const t = setInterval(() => { const x = (n++ % 900) - 450; two ? p.move2(x, i * 20 - 200, n & 255, 1, { y: n & 127, v: 9, b: 3 }) : p.move(x, i * 20 - 200, n & 255, 1); }, 200);
    timers.push(t);
  }, i * 10)));
  await sleep(seconds * 1000);
  timers.forEach((t) => { clearTimeout(t); clearInterval(t); });
  await sleep(300);
  const took = (Date.now() - started - 300) / 1000;
  const avg = (f) => all.reduce((s, p) => s + f(p), 0) / all.length / took;
  assert(all.every((p) => p.closed === null), "nobody hit the rate limit");
  console.log("    per player: down " + Math.round(avg((p) => p.bytesIn)) + " B/s, up " + Math.round(avg((p) => p.bytesOut)) +
    " B/s, " + avg((p) => p.binary.length).toFixed(1) + " updates/s (WebSocket frames; TCP/TLS overhead not counted)");
  await leave(...all);
});

test("version 3: friends in the library, private lobbies only", async ({ url }) => {
  const join = async (hi) => { const p = new Player(url); await p.open; p.send("hi", hi); await sleep(200); p.w = p.text.find((m) => m[0] === "w")[1]; return p; };
  const frame = () => { const b = Buffer.alloc(26, 7); b.writeUInt8(5, 0); return b; };
  const lib = (p) => p.binary.filter((b) => b[0] === 6);
  const A = await join({ v: 3, code: "new" }), B = await join({ v: 3, code: A.w.code }), Old = await join({ v: 2, code: A.w.code });
  assert.equal(A.w.v, 3);
  A.ws.send(frame()); await sleep(200);
  assert.equal(lib(B).length, 1); assert.equal(lib(B)[0].length, 27); assert.equal(lib(B)[0][1], A.w.slot);
  assert.equal(lib(Old).length, 0);
  const C = await join({ v: 3, code: A.w.code });
  assert.equal(lib(C).length, 1, "a newcomer gets where friends are");
  B.send("ask", A.w.id); await sleep(150);
  assert.deepEqual(A.text.at(-1), ["ask", B.w.id]);
  C.send("here", B.w.id, "nobody-asked"); A.send("here", B.w.id, "%7B%7D"); await sleep(200);
  assert.deepEqual(B.text.filter((m) => m[0] === "here"), [["here", A.w.id, "%7B%7D"]]);
  A.move2(0, 0, 0, 0); await sleep(300);
  const D = await join({ v: 3, code: A.w.code });
  assert.equal(lib(D).length, 0, "back in the lobby: no library place kept");
  const X = await join({ v: 3 }), Y = await join({ v: 3 });
  X.ws.send(frame()); X.send("ask", Y.w.id); await sleep(200);
  assert.equal(lib(Y).length, 0, "open lobby: nothing");
  assert.equal(Y.text.filter((m) => m[0] === "ask").length, 0);
  await leave(A, B, C, D, Old, X, Y);
});

let failed = 0;
for (const [name, fn] of tests) {
  // a fresh server for each test
  const server = await start();
  try {
    await fn(server);
    console.log("ok   " + name);
  } catch (err) {
    failed++;
    console.log("FAIL " + name + "\n" + (err.stack || err));
  } finally {
    await server.mf.dispose();
  }
}
const errors = problems.join("").split("\n").filter((l) => /error|exception/i.test(l));
if (errors.length) console.log("runtime messages:\n" + errors.slice(0, 10).join("\n"));
console.log(failed ? failed + " FAILED" : "all " + tests.length + " passed");
process.exit(failed ? 1 : 0);
