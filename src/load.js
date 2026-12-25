'use strict';
// Распаковка .gz — одна на места, модели и существ. В Safari до 16.4 нет DecompressionStream: там, и только там, подгружается vendor/fflate.js
let inflater = null;
const inflate = () => inflater || (inflater = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/fflate.js'; s.onload = () => ok(window.fflate); s.onerror = () => { inflater = null; s.remove(); no(new Error('fflate')); }; document.head.append(s); }));
async function unzip(p, onBytes) {         // onBytes(n) — сколько сжатых байт пришло
  const r = await fetch(p); if (!r.ok) throw new Error(p + ' ' + r.status); const say = onBytes || (() => {});
  if (typeof DecompressionStream === 'function') return new Response(r.body.pipeThrough(new TransformStream({ transform(c, q) { say(c.byteLength); q.enqueue(c); } })).pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const [b, f] = await Promise.all([r.arrayBuffer(), inflate()]), z = new Uint8Array(b); say(z.length); const u = await new Promise((ok, no) => { f.gunzip(z, (e, d) => (e ? no(e) : ok(d))); }).catch(() => f.gunzipSync(z));   // в воркере: кадр не встаёт; воркер запрещён — на месте
  return u.byteLength === u.buffer.byteLength ? u.buffer : u.slice().buffer;
}
