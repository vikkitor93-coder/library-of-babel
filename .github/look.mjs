// look 3
import { createHash } from "node:crypto";
const STORE = "https://babel-share.vikkitor93.workers.dev", LIVE = "https://babel-live.vikkitor93.workers.dev", WEB = "https://vikkitor93-coder.github.io";
const sum = (b) => createHash("sha256").update(b).digest("hex").slice(0, 12);
const heads = ["access-control-allow-origin", "access-control-allow-methods", "content-type", "cache-control"];
const ask = async (name, url, o = {}) => {
  const r = await fetch(url, { method: o.method || "GET", headers: { Origin: WEB, ...o.headers } });
  const b = Buffer.from(await r.arrayBuffer());
  let j = null;
  try { j = JSON.parse(b.toString()); } catch (e) {}
  console.log("LOOK " + name + " | " + r.status + " | " + b.length + " bytes, sum " + sum(b) + " | " + heads.map((h) => r.headers.get(h) || "-").join(" ; ") + (o.tell && j ? " | " + JSON.stringify(o.tell(j)) : "") + (o.text ? " | " + b.toString().slice(0, 90).replace(/\s+/g, " ") : ""));
  return j;
};
await ask("store /", STORE + "/", { text: true });
const g = await ask("wall page 1", STORE + "/g?page=1", { tell: (j) => ({ total: j.total, pages: j.pages, here: j.paintings.length, fields: [...new Set(j.paintings.flatMap(Object.keys))] }) });
if (g && g.pages > 1) await ask("wall last page", STORE + "/g?page=" + g.pages, { tell: (j) => ({ here: j.paintings.length }) });
if (g && g.paintings.length) await ask("a small picture", STORE + g.paintings[0].preview);
const film = g && g.paintings.find((p) => p.film);
if (film) await ask("a moving picture", STORE + film.film);
await ask("found by visitors", STORE + "/f", { tell: (j) => ({ entries: j.list.length, once: j.once, fields: [...new Set(j.list.flatMap(Object.keys))] }) });
await ask("a free name", STORE + "/n/a-name-nobody-has-taken", { text: true });
await ask("a name, only its head", STORE + "/n/a-name-nobody-has-taken", { method: "HEAD" });
await ask("a reserved name", STORE + "/n/library", { text: true });
const long = g && g.paintings.map((p) => p.code).find((c) => c[0] === "~");
if (long) await ask("the share behind a picture", STORE + "/s/" + long.split("~")[1]);
await ask("a real book by its number", STORE + "/b/pg/number/1342", { tell: (j) => ({ found: j.response && j.response.numFound }) });
await ask("an unknown share", STORE + "/s/2222222", { text: true });
await ask("an unknown path", STORE + "/nothing-here", { text: true });
await ask("may the page send", STORE + "/g", { method: "OPTIONS", headers: { "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type" } });
await ask("the owner's page", STORE + "/owner");
await ask("the owner's list without a key", STORE + "/owner/list", { text: true });
await ask("lobby /", LIVE + "/", { text: true });
