// A KV namespace in memory, as much of it as the store uses.
module.exports = () => { const mem = new Map(), val = (e, t) => !e ? null : t === 'json' ? JSON.parse(Buffer.from(e.v).toString()) : t === 'stream' ? new Response(e.v).body : e.v;
  const kv = { writes: 0, get: async (k, o) => val(mem.get(k), o && o.type), getWithMetadata: async (k, o) => ({ value: val(mem.get(k), o && o.type), metadata: mem.has(k) ? mem.get(k).m : null }),
    put: async (k, v, o) => { kv.writes++; mem.set(k, { v: typeof v === 'string' ? Buffer.from(v) : new Uint8Array(v), m: o && o.metadata }); }, delete: async k => { mem.delete(k); },
    list: async o => ({ keys: [...mem].filter(([k]) => k.startsWith(o.prefix)).map(([k, e]) => ({ name: k, metadata: e.m })), list_complete: true }) };
  return kv; };
