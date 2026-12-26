'use strict';
// Распаковка .gz — одна на места, модели и существ. В Safari до 16.4 нет DecompressionStream: там, и только там, подгружается vendor/fflate.js
let inflater = null;
const inflate = () => inflater || (inflater = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/fflate.js'; s.onload = () => ok(window.fflate); s.onerror = () => { inflater = null; s.remove(); no(new Error('fflate')); }; document.head.append(s); }));
// Один потерянный ответ из полутора сотен — не повод просить обновить страницу: файл запрашивается ещё дважды, через 0,4 и 1,6 с. Нет файла (4xx) — повторять нечего
const again = async (f) => { for (let i = 1; ; i++) { try { return await f(); } catch (e) { if (i > 2 || e.gone) throw e; await new Promise((r) => setTimeout(r, 400 * i * i)); } } };
const getFile = (p) => again(async () => { const r = await fetch(p); if (!r.ok) throw Object.assign(new Error(p + ' ' + r.status), { gone: r.status < 500 && r.status !== 429 }); return r; });
const getImage = (p) => again(async () => { const im = new Image(); im.src = p; await im.decode(); return im; });
addEventListener('error', (e) => { const t = e.target; if (t && t.tagName === 'IMG' && !t.dataset.re) { t.dataset.re = 1; const q = t.src; setTimeout(() => { t.src = q + (q.includes('?') ? '&' : '?') + 'r'; }, 600); } }, true);   // картинки экранов
async function unzip(p, onBytes) {         // onBytes(n) — сколько сжатых байт пришло
  const r = await getFile(p), say = onBytes || (() => {});
  if (typeof DecompressionStream === 'function') return new Response(r.body.pipeThrough(new TransformStream({ transform(c, q) { say(c.byteLength); q.enqueue(c); } })).pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const [b, f] = await Promise.all([r.arrayBuffer(), inflate()]), z = new Uint8Array(b); say(z.length); const u = await new Promise((ok, no) => { f.gunzip(z, (e, d) => (e ? no(e) : ok(d))); }).catch(() => f.gunzipSync(z));   // в воркере: кадр не встаёт; воркер запрещён — на месте
  return u.byteLength === u.buffer.byteLength ? u.buffer : u.slice().buffer;
}
