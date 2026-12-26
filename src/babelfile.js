// =====================================================================
// The .babel file: parts, checksums, an optional password. Used by the profile (profile.js, version 1) and by a collection of books (coll.js, version 2).
//
//   "BABELPF\n", u32 length, header JSON {v, zip, lock: null | {rounds, salt}}
//   then one record a part: u32 length, SHA-256 of the payload, payload;   then u32 0xffffffff, u32 number of parts, SHA-256 of header and all those.
//   A part is  u32 length, JSON {t, k, v}, bytes  -  packed with gzip where the browser can, then (with a password) 12 bytes of nonce and AES-GCM,
//   bound to the header and to its number. Part 0 says what the file holds. Parts are made and read one at a time: a big file never sits in memory whole.
// =====================================================================
const BabelFile = (function () {
  'use strict';
  const MAGIC = 'BABELPF\n', NEWEST = 2, ROUNDS = 600000, PART_MAX = 96 * 1048576;
  const enc = new TextEncoder(), dec = new TextDecoder('utf-8', { fatal: true });
  const BAD = k => k === '__proto__' || k === 'constructor' || k === 'prototype';
  const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const fail = why => Object.assign(new Error(why), { why });
  const BROKEN = 'This file is damaged or cut off. Nothing was changed.';
  const rest = () => new Promise(r => setTimeout(r, 0));

  // ---------- values with bytes in them <-> JSON and one run of bytes ----------
  const VIEWS = { Uint8Array, Uint8ClampedArray, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array, Float64Array };
  async function pack(v, bins, at) {
    if (v === null || typeof v !== 'object') return v;
    let type = null, bytes = null, mime;
    if (ArrayBuffer.isView(v)) { type = Object.keys(VIEWS).find(n => v instanceof VIEWS[n]) || 'Uint8Array'; bytes = new Uint8Array(v.buffer, v.byteOffset, v.byteLength); }
    else if (v instanceof ArrayBuffer) { type = 'ArrayBuffer'; bytes = new Uint8Array(v); }
    else if (typeof Blob !== 'undefined' && v instanceof Blob) { type = 'Blob'; mime = v.type; bytes = new Uint8Array(await v.arrayBuffer()); }
    if (type) { const o = { $bin: [type, at.n, bytes.length].concat(mime != null ? [mime] : []) }; bins.push(bytes); at.n += bytes.length; return o; }
    if (Array.isArray(v)) { const out = []; for (const x of v) out.push(await pack(x, bins, at)); return out; }
    const out = {}; for (const k of Object.keys(v)) if (k !== '$bin' && !BAD(k)) out[k] = await pack(v[k], bins, at); return out;
  }
  function unpack(v, bin) {
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(x => unpack(x, bin));
    if (v.$bin) {
      const [type, off, len, mime] = v.$bin; if (!(Number.isInteger(off) && Number.isInteger(len) && off >= 0 && len >= 0 && off + len <= bin.length)) throw fail(BROKEN);
      const b = bin.slice(off, off + len);
      if (type === 'ArrayBuffer') return b.buffer; if (type === 'Blob') return new Blob([b], { type: /^[\w.+-]+\/[\w.+-]+$/.test(mime) && !/html|svg|xml|script/i.test(mime) ? mime : '' });
      if (!Object.prototype.hasOwnProperty.call(VIEWS, type) || len % VIEWS[type].BYTES_PER_ELEMENT) throw fail(BROKEN);
      return new VIEWS[type](b.buffer);
    }
    const out = {}; for (const k of Object.keys(v)) out[k] = unpack(v[k], bin); return out;
  }
  const parse = s => JSON.parse(s, (k, v) => { if (BAD(k)) throw fail('This file has names in it that are not allowed. Nothing was changed.'); return v; });
  const join = L => { const u = new Uint8Array(L.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of L) { u.set(x, at); at += x.length; } return u; };
  const u32 = n => { const u = new Uint8Array(4); new DataView(u.buffer).setUint32(0, n >>> 0); return u; };
  const sha = async u => new Uint8Array(await crypto.subtle.digest('SHA-256', u));
  async function through(u, stream) { // bytes through gzip and back, never more than PART_MAX out
    const r = new Blob([u]).stream().pipeThrough(stream).getReader(), out = []; let n = 0;
    for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > PART_MAX) throw fail(BROKEN); out.push(value); }
    return join(out);
  }
  async function keyFrom(password, salt, rounds) {
    const base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  const b64 = u => btoa(String.fromCharCode(...u)), unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const job = () => ({ stop: false, say() { } });
  const going = async (J, part) => { await rest(); if (J.stop) throw Object.assign(fail('Cancelled. Nothing was changed.'), { cancelled: true }); J.say(part); };

  // ---------- writing a file. parts: [{ t, k, load() }] ----------
  async function write(parts, about, password, J, version) {
    J = J || job();
    const zip = typeof CompressionStream === 'function' ? 'gzip' : '', head = { v: version || 1, zip, lock: null }; let key = null;
    if (password) { const salt = crypto.getRandomValues(new Uint8Array(16)); head.lock = { rounds: ROUNDS, salt: b64(salt) }; J.say(0); key = await keyFrom(password, salt, ROUNDS); }
    const h = enc.encode(JSON.stringify(head)), start = join([enc.encode(MAGIC), u32(h.length), h]), out = [start], shas = [start];
    const all = [{ t: 'about', k: '', load: () => Object.assign({ parts: parts.length }, about) }].concat(parts);
    for (let i = 0; i < all.length; i++) {
      await going(J, i / all.length);
      const p = all[i], bins = [], v = await pack(await p.load(), bins, { n: 0 }), j = enc.encode(JSON.stringify({ t: p.t, k: p.k, v }));
      let body = join([u32(j.length), j].concat(bins));
      if (zip) body = await through(body, new CompressionStream(zip));
      if (key) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: join([start, u32(i)]) }, key, body)); body = join([iv, c]); }
      const d = await sha(body); shas.push(d); out.push(new Blob([u32(body.length), d, body]));
    }
    out.push(new Blob([u32(0xffffffff), u32(all.length), await sha(join(shas))])); J.say(1);
    return new Blob(out, { type: 'application/octet-stream' });
  }

  // ---------- reading one: every byte is checked; each part is handed to take({ t, k, v }) ----------
  const read32 = async (f, at) => new DataView(await f.slice(at, at + 4).arrayBuffer()).getUint32(0);
  const bytes = async (f, at, n) => { if (at + n > f.size) throw fail(BROKEN); return new Uint8Array(await f.slice(at, at + n).arrayBuffer()); };
  async function header(f) {
    const m = new Uint8Array(await f.slice(0, 8).arrayBuffer());
    if (f.size < 12 || String.fromCharCode(...m) !== MAGIC) throw fail('This is not a profile file or a collection of the Library of Babel. Nothing was changed.');
    const n = await read32(f, 8); if (n > 4096) throw fail(BROKEN);
    const h = await bytes(f, 12, n); let head; try { head = parse(dec.decode(h)); } catch (e) { throw fail(BROKEN); }
    if (!head || !Number.isInteger(head.v)) throw fail(BROKEN);
    if (head.v > NEWEST) throw fail('This file was made by a newer version of the library. Load this page again to get the newest one, then restore it. Nothing was changed.');
    if (head.zip !== '' && head.zip !== 'gzip') throw fail(BROKEN);
    if (head.zip && typeof DecompressionStream !== 'function') throw fail('This browser cannot unpack the file. Try a newer Chrome. Nothing was changed.');
    if (head.lock && !(Number.isInteger(head.lock.rounds) && head.lock.rounds >= ROUNDS && head.lock.rounds <= 5000000 && typeof head.lock.salt === 'string' && /^[A-Za-z0-9+/=]{8,64}$/.test(head.lock.salt))) throw fail(BROKEN);
    return { head, at: 12 + n, start: join([m, u32(n), h]) };
  }
  // want: { v: 1 (a profile) or 2 (a collection), check(part) throws on a part that is not what it says }
  async function read(f, password, J, take, onlyAbout, want) {
    J = J || job();
    const H = await header(f), shas = [H.start];
    if (H.head.v !== want.v) throw fail(H.head.v === 2 ? 'This file is a collection of books, not a profile. Nothing was changed.' : 'This is not a collection of books. It may be a profile: restore it under Your profile. Nothing was changed.'); let at = H.at, i = 0, about = null, key = null;
    if (H.head.lock) { if (!password) throw Object.assign(fail('This file is locked. Type its password.'), { locked: true }); key = await keyFrom(password, unb64(H.head.lock.salt), H.head.lock.rounds); }
    for (;;) {
      await going(J, at / f.size);
      if (at + 4 > f.size) throw fail(BROKEN);
      const n = await read32(f, at); at += 4;
      if (n === 0xffffffff) {
        const count = await read32(f, at).catch(() => -1), d = await bytes(f, at + 4, 32), want = await sha(join(shas));
        if (count !== i || at + 36 !== f.size || !about || i !== about.parts + 1 || d.some((x, k) => x !== want[k])) throw fail(BROKEN);
        return about;
      }
      if (n > PART_MAX) throw fail(BROKEN);
      const d = await bytes(f, at, 32); let body = await bytes(f, at + 32, n); at += 32 + n;
      if ((await sha(body)).some((x, k) => x !== d[k])) throw fail(BROKEN);
      shas.push(d);
      if (key) {
        try { body = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: body.subarray(0, 12), additionalData: join([H.start, u32(i)]) }, key, body.subarray(12))); }
        catch (e) { throw i ? fail(BROKEN) : Object.assign(fail('That password does not open this file. Nothing was changed.'), { password: true }); }
      }
      let part;
      try {
        if (H.head.zip) body = await through(body, new DecompressionStream(H.head.zip));
        const jn = new DataView(body.buffer, body.byteOffset).getUint32(0); if (4 + jn > body.length) throw fail(BROKEN);
        const o = parse(dec.decode(body.subarray(4, 4 + jn))); part = { t: o.t, k: o.k, v: unpack(o.v, body.subarray(4 + jn)) };
      } catch (e) { throw e.why ? e : fail(BROKEN); }
      if (i === 0) { if (part.t !== 'about' || !isObj(part.v) || !Number.isInteger(part.v.parts)) throw fail(BROKEN); about = part.v; about.locked = !!H.head.lock; if (onlyAbout) return about; }
      else { try { want.check(part); } catch (e) { e.part = part.t + ' ' + part.k; throw e; } if (take) await take(part); }
      i++;
    }
  }

  return { MAGIC, ROUNDS, PART_MAX, BAD, isObj, fail, BROKEN, rest, parse, join, u32, sha, job, going, write, header, read };
})();
if (typeof window !== 'undefined') window.BabelFile = BabelFile;
