'use strict';
// ---------------------------------------------------------------------------
// Картинка «Hollow Spire»: загрузка, замок, отражение в полу, чудовища, частицы, постобработка.
// Правил игры здесь нет: на вход идёт состояние волны W из ядра и её события. Мир Three: x, y как в ядре, z = −s.
// Палочка от первого лица — src/gun.js (в том же проходе, глубина сжата к камере).
// ---------------------------------------------------------------------------
const GFX_CFG = {
  FOV: 62,                 // вертикальный угол обзора, °
  REFL: 0.40,              // размер отражения относительно кадра
  LOD_FAR: 11.5,           // дальше — лёгкая модель чудовища, м
  FX_MAX: 520,             // частиц одновременно
  MOTES: 420,              // пылинок в замке (снежинок во дворе)
  DECALS: 90,              // пятен на полу (пепел и тени вместе)
  SLOTS: 22,               // чудовищ в кадре вместе с телами
  EXPOSURE: 1.12,          // экспозиция
  DPR_MAX: 1.5, DPR_MIN: 0.7, // границы масштаба пикселей
  POW: { fire: 15.7, neon: 3.2, lamp: 1.5 },   // яркость точечных светов: камин и жаровни, проклятие, свечи
  DIE: 1.35,               // за сколько секунд тело рассыпается в искры
  STAIR_T: 13,             // лестница поворачивается раз в столько секунд
};
// Кто как выглядит: skin — модель; hue — подкраска ткани или камня; vein — прожилки проклятия; flame — огонь внутри (e изумруд, f живой)
const LOOKS = {
  walker: { skin: 'robe', hues: [null, [0.40, 0.42, 0.52], [0.52, 0.36, 0.34], [0.34, 0.46, 0.40], null, [0.50, 0.44, 0.30]], flame: 'e', glide: 0.6, face: 0.95 },
  runner: { skin: 'gargoyle', hues: [[0.30, 0.33, 0.40], [0.26, 0.30, 0.38], [0.34, 0.33, 0.35]], vein: 0.40, face: 0.8 },
  crawler: { skin: 'armor', hues: [[0.52, 0.34, 0.22]], flame: 'e', bare: true, vein: 0.25 },
  armored: { skin: 'armor', hues: [null, [0.42, 0.45, 0.52]], flame: 'e', face: 0.7 },
  burner: { skin: 'robe', hues: [[0.44, 0.24, 0.14]], flame: 'f', glide: 0.7, crown: true, face: 0.95 },
  brute: { skin: 'golem', hues: [null], vein: 0.7, fat: 2.0, face: 0.6 },
  boss: { skin: 'rector', hues: [null], vein: 0.30, face: 0.95, glide: 0.45, fat: 1.25, crown: true },
};
// Свечи: корона ректора (в координатах модели) и венец свечника
const CROWN = {
  rector: [[-0.40, 2.10, -0.06], [-0.385, 2.11, -0.15], [-0.31, 2.13, 0], [-0.255, 2.12, -0.17], [-0.217, 2.145, 0.05], [-0.16, 2.12, -0.217], [-0.127, 2.17, 0.11], [-0.067, 2.105, -0.256], [-0.017, 2.205, 0.175], [0.035, 2.11, -0.255], [0.098, 2.17, 0.108], [0.128, 2.12, -0.216], [0.187, 2.145, 0.05], [0.225, 2.12, -0.173], [0.28, 2.13, 0], [0.355, 2.11, -0.15], [0.37, 2.10, -0.06]],
  robe: [[-0.115, 1.905, 0.10], [-0.06, 1.955, 0.17], [0, 1.985, 0.19], [0.06, 1.955, 0.17], [0.115, 1.905, 0.10]],
};

function createGfx(canvas, THREE) {
  const S = window.HS_SH, V3 = THREE.Vector3, G3 = THREE.GLSL3, rnd = mulberry32(20261225), R = () => rnd();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }); renderer.autoClear = false; renderer.info.autoReset = false; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(GFX_CFG.FOV, 0.5, 0.035, 260), reCam = new THREE.PerspectiveCamera(GFX_CFG.FOV, 0.5, 0.08, 200);
  scene.matrixWorldAutoUpdate = true; cam.rotation.order = 'YXZ'; cam.layers.enable(1); reCam.layers.enable(2);
  const v3 = (x = 0, y = 0, z = 0) => ({ value: new V3(x, y, z) }), f1 = (v = 0) => ({ value: v }), arr = (n, C = V3) => ({ value: Array.from({ length: n }, () => new C()) });
  // Общие величины света: одни и те же объекты во всех материалах
  const U = { uT: f1(), uCam: v3(), uSkyK: f1(1), uFireK: f1(1), uNeonK: f1(1), uLampK: f1(1), uFlash: f1(), uFlashD: v3(0.3, 0.6, -0.7), uAmbU: v3(0.016, 0.022, 0.040), uAmbD: v3(0.020, 0.013, 0.008), uMuzP: v3(), uMuzC: v3(), uBoomP: v3(), uBoomC: v3(), uTorP: v3(), uTorD: v3(0, 0, -1), uTorC: v3(), uFogC: v3(0.013, 0.018, 0.030), uFogK: f1(0.014), uEvD: arr(6, THREE.Vector4), uEvC: arr(6) };
  const near = { uLp: arr(4), uLc: arr(4) };         // четыре главных света у игрока (палочка, пылинки, туман, пятна)
  const mat = (vs, fs, u, o = {}) => new THREE.RawShaderMaterial(Object.assign({ glslVersion: G3, vertexShader: 'precision highp float; precision highp int;\n' + vs, fragmentShader: fs, uniforms: Object.assign({}, U, u) }, o));
  const quad = new THREE.PlaneGeometry(1, 1), full = new THREE.BufferGeometry(); full.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const g = { THREE, renderer, scene, cam, U, near, mat, view: { s: 0, x: 0, y: CFG.EYE, yaw: 0, pitch: 0, roll: 0, shake: 0, fov: GFX_CFG.FOV }, tex: {}, models: {}, chars: {}, quality: 1, stats: {}, hurt: 0, low: 0, fade: 1, cine: null };

  // ---------- Загрузка ----------
  const url = (p) => (g.base || '') + 'assets/' + p; let done = 0, total = 1; const tick = () => { done++; if (g.onProgress) g.onProgress(Math.min(1, done / total)); };
  const need = async (p, how) => { const r = await fetch(url(p)); if (!r.ok) throw new Error(p + ' ' + r.status); return r[how](); };
  async function gz(p) { const r = await fetch(url(p)); if (!r.ok) throw new Error(p + ' ' + r.status); const b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); tick(); return b; }
  const json = async (p) => { const j = await need(p, 'json'); tick(); return j; };
  async function image(p) { const im = new Image(); im.src = url(p); await im.decode(); tick(); return im; }
  async function tex(p, o = {}) { const t = new THREE.Texture(await image(p)); t.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.flipY = !!o.flip; t.anisotropy = o.aniso || 4; t.generateMipmaps = o.mip !== false; t.minFilter = o.mip === false ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter; t.needsUpdate = true; renderer.initTexture(t); return t; }
  async function layers(p, srgb) {                   // полоса квадратов → массив текстур
    const im = await image(p), w = im.width, n = im.height / w, c = document.createElement('canvas'); c.width = w; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const d = new Uint8Array(x.getImageData(0, 0, w, im.height).data.buffer), row = w * 4;
    for (let k = 0; k < n; k++) for (let y = 0; y < w / 2; y++) { const a = (k * w + y) * row, b = (k * w + w - 1 - y) * row, t = d.slice(a, a + row); d.copyWithin(a, b, b + row); d.set(t, b); }   // v снизу вверх, как в Blender
    const t = new THREE.DataArrayTexture(d, w, w, n); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 6; t.needsUpdate = true; renderer.initTexture(t); t.image.data = null; c.width = c.height = 1; return t;
  }
  const attr = (a, n, norm) => new THREE.BufferAttribute(a, n, norm);
  function decode(m, buf, flip) { const P = new Uint16Array(buf, m.pos, m.n * 3), p = new Float32Array(m.n * 3); for (let i = 0; i < m.n; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] = m.lo[k] + P[i * 3 + k] * (m.dir !== undefined && k === 2 ? -m.sp : m.sp); /* у замка глубина записана вперёд, в Three она идёт в −z */ const u = new Uint16Array(buf, m.uv, m.n * 2), q = new Float32Array(m.n * 2); for (let i = 0; i < q.length; i++) q[i] = flip && i & 1 ? 1 - u[i] / m.uvs : u[i] / m.uvs; const ge = new THREE.BufferGeometry(); ge.setAttribute('position', attr(p, 3)); ge.setAttribute('aUv', attr(q, 2)); ge.setIndex(attr(m.wide ? new Uint32Array(buf, m.idx, m.i) : new Uint16Array(buf, m.idx, m.i), 1)); return ge; }

  async function load(onProgress) {
    g.onProgress = onProgress; total = 62;
    const [caJ, caB, chJ, chB, moJ, moB, anJ, anB] = await Promise.all([json('castle.json'), gz('castle.bin.gz'), json('chars.json'), gz('chars.bin.gz'), json('models.json'), gz('models.bin.gz'), json('anims.json'), need('anims.bin', 'arrayBuffer')]); tick();
    const T = g.tex; await Promise.all([['Ad', 'A_d', 1], ['An', 'A_n', 0], ['Bd', 'B_d', 1], ['Bn', 'B_n', 0], ['Cd', 'C_d', 1], ['Cn', 'C_n', 0], ['Pd', 'P_d', 1], ['Pn', 'P_n', 0]].map(async ([k, f, s]) => { T[k] = await layers('t/' + f + '.webp', !!s); }));
    [T.gh, T.ls, T.ld, T.glass, T.fire, T.boom] = await Promise.all([tex('t/ground_h.webp', { flip: true }), tex('t/lm_sky.webp', { clamp: true, flip: true }), tex('t/lm_dyn.webp', { clamp: true, flip: true }), tex('t/glass.webp', { clamp: true, flip: true, aniso: 8 }), tex('fx/fire.webp', { clamp: true, flip: true }), tex('fx/boom.webp', { clamp: true, flip: true })]);
    const three = async (d, k, o) => { const [b, n, m] = await Promise.all([tex(d + k + '.webp', o), tex(d + k + '_n.webp', o), tex(d + k + '_m.webp', o)]); return { b, n, m }; };
    await Promise.all([...Object.keys(chJ).map(async (k) => { g.chars[k] = await three('z/', k, { clamp: true, flip: true }); }), ...(moJ.tex || []).map(async (k) => { T[k] = await three('g/', k, { flip: true }); })]);
    T.fx = fxAtlas(); T.rune = runeTex(); buildCastle(caJ, caB); buildChars(chJ, chB, new Anims(anJ, anB)); for (const [k, m] of Object.entries(moJ)) if (k !== 'tex') { const ge = decode(m, moB, true); ge.setAttribute('aNor', attr(new Int8Array(moB, m.nor, m.n * 4), 4, true)); g.models[k] = ge; }
    buildFx(caJ); buildPost(); buildProps(); if (g.onLoad) g.onLoad(); if (g.onProgress) g.onProgress(1);
  }

  // ---------- Рисованные текстуры: меловой круг и атлас частиц ----------
  function runeTex() {                               // круг защиты: кольца, выдуманные знаки, семилучевая звезда
    const N = 1024, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), r = mulberry32(77); x.translate(N / 2, N / 2); x.strokeStyle = x.fillStyle = '#fff'; x.lineCap = 'round';
    const ring = (q, w, a = 1) => { x.globalAlpha = a; x.lineWidth = w; for (let k = 0; k < 3; k++) { x.beginPath(); for (let i = 0; i <= 200; i++) { const t = i / 200 * 6.2832, e = q + (r() - 0.5) * 2.4; x[i ? 'lineTo' : 'moveTo'](Math.cos(t) * e, Math.sin(t) * e); } x.stroke(); } };
    ring(488, 4); ring(470, 2, 0.8); ring(392, 3); ring(250, 3, 0.9); ring(96, 3, 0.9);
    x.globalAlpha = 0.9; x.lineWidth = 4; x.beginPath(); for (let i = 0; i <= 7; i++) { const t = i * 3 / 7 * 6.2832 - Math.PI / 2; x[i ? 'lineTo' : 'moveTo'](Math.cos(t) * 390, Math.sin(t) * 390); } x.stroke();
    for (let i = 0; i < 28; i++) { x.save(); x.rotate(i / 28 * 6.2832); x.translate(0, -431); x.lineWidth = 5; x.beginPath(); const n = 2 + Math.floor(r() * 3); x.moveTo(0, -24); x.lineTo(0, 24); for (let k = 0; k < n; k++) { const y = -22 + r() * 40, s = r() < 0.5 ? -1 : 1; x.moveTo(0, y); x.lineTo(s * (9 + r() * 9), y + (r() - 0.5) * 24); if (r() < 0.3) { x.moveTo(s * 13, y + 9); x.arc(s * 13, y, 5, 0, 6.3); } } x.stroke(); x.restore(); }
    for (let i = 0; i < 7; i++) { const t = i / 7 * 6.2832 - Math.PI / 2; x.save(); x.translate(Math.cos(t) * 318, Math.sin(t) * 318); x.lineWidth = 4; x.beginPath(); x.arc(0, 0, 26, 0, 6.3); x.stroke(); x.beginPath(); x.arc((i % 3 - 1) * 7, 0, 14, 0.6 * i, 0.6 * i + 4.2); x.stroke(); x.restore(); }
    x.lineWidth = 5; x.beginPath(); x.ellipse(0, 0, 66, 34, 0, 0, 6.3); x.stroke(); x.beginPath(); x.arc(0, 0, 15, 0, 6.3); x.fill(); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
  }
  function fxAtlas() {                                // 4×4: 0 дым, 1 свечение, 2 россыпь, 3 облачко пепла, 4 кольцо, 5 осколок, 6 звезда вспышки, 7 трасса, 8–11 пепел, 12 тень, 13 вспышка-2, 14 искра, 15 пыль
    const N = 256, c = document.createElement('canvas'); c.width = c.height = N * 4; const x = c.getContext('2d', { willReadFrequently: true }), at = (i, f) => { x.save(); x.translate((i % 4) * N + N / 2, Math.floor(i / 4) * N + N / 2); x.beginPath(); x.rect(-N / 2, -N / 2, N, N); x.clip(); f(); x.restore(); };
    const rad = (r, st, X = 0, Y = 0) => { const q = x.createRadialGradient(X, Y, 0, X, Y, r); st.forEach(([p, a]) => q.addColorStop(p, `rgba(255,255,255,${a})`)); x.fillStyle = q; x.beginPath(); x.arc(X, Y, r, 0, 7); x.fill(); };
    const puff = (n, r0, r1, sp, a) => { for (let i = 0; i < n; i++) { const t = R() * 6.28, d = Math.sqrt(R()) * sp; rad(r0 + R() * (r1 - r0), [[0, a], [0.5, a * 0.5], [1, 0]], Math.cos(t) * d, Math.sin(t) * d); } };
    at(0, () => puff(46, 18, 50, 66, 0.20)); at(1, () => rad(122, [[0, 1], [0.08, 0.72], [0.25, 0.25], [0.55, 0.06], [1, 0]]));
    at(2, () => { for (let i = 0; i < 70; i++) { const t = R() * 6.28, d = R() * 108, r = (1 - d / 128) * 9 + 2; rad(r, [[0, 1], [0.4, 0.8], [1, 0]], Math.cos(t) * d, Math.sin(t) * d); } });
    at(3, () => puff(70, 5, 26, 74, 0.26)); at(4, () => { for (const [r, w, a] of [[100, 3, 0.9], [96, 10, 0.35], [88, 2, 0.6]]) { x.strokeStyle = `rgba(255,255,255,${a})`; x.lineWidth = w; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); } }); at(5, () => { x.fillStyle = '#fff'; x.beginPath(); [[-46, -20], [-10, -52], [40, -30], [52, 18], [6, 48], [-38, 30]].forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a, b)); x.fill(); });
    // вспышка заклинания: тонкая звезда с кольцом, а не пороховые языки
    const star = (n, k, ring) => { rad(60, [[0, 1], [0.22, 0.6], [0.6, 0.12], [1, 0]]); for (let i = 0; i < n; i++) { const t = i / n * 6.283, l = (i % 2 ? 62 : 122) * k; x.save(); x.rotate(t); const q = x.createLinearGradient(0, 0, l, 0); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.35, 'rgba(255,255,255,.55)'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.beginPath(); x.moveTo(0, -6); x.quadraticCurveTo(l * 0.3, -2, l, 0); x.quadraticCurveTo(l * 0.3, 2, 0, 6); x.fill(); x.restore(); } if (ring) { x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 2.5; x.beginPath(); x.arc(0, 0, 58, 0, 7); x.stroke(); x.strokeStyle = 'rgba(255,255,255,.3)'; x.setLineDash([5, 9]); x.beginPath(); x.arc(0, 0, 72, 0, 7); x.stroke(); } }; at(6, () => star(12, 1, true)); at(13, () => star(8, 0.8, false));
    at(7, () => { const q = x.createLinearGradient(-124, 0, 124, 0); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(0.8, 'rgba(255,255,255,.9)'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; for (let i = 0; i < 14; i++) { x.globalAlpha = 0.12; x.fillRect(-124, -i, 248, i * 2); } });
    for (let k = 8; k < 12; k++) at(k, () => { for (let i = 0; i < 90; i++) { const t = R() * 6.28, d = Math.pow(R(), 0.7) * 104, r = (1 - d / 130) * 22 * R() + 4; rad(r, [[0, 0.5], [0.6, 0.35], [1, 0]], Math.cos(t) * d, Math.sin(t) * d * (0.8 + R() * 0.2)); } });
    at(12, () => rad(124, [[0, 1], [0.3, 0.78], [0.7, 0.22], [1, 0]])); at(14, () => rad(124, [[0, 1], [0.18, 1], [0.3, 0.25], [1, 0]])); at(15, () => puff(60, 10, 38, 70, 0.14));
    const t = new THREE.CanvasTexture(c); t.premultiplyAlpha = false; t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
  }

  // ---------- Замок ----------
  function buildCastle(j, buf) {
    const T = g.tex, sc = { value: new THREE.Vector4(j.scale.sky, j.scale.fire, j.scale.neon, j.scale.lamp) }; g.castle = j; g.reU = { tRe: { value: null }, uReM: { value: new THREE.Matrix4() }, uReOn: f1(1) };
    g.rift = j.mark.rift.map((q) => ({ p: new V3(q[0], q[2], -q[1]), k: 0 })); const rift = { uRift: { value: Array.from({ length: 3 }, (_, i) => new THREE.Vector4(...(g.rift[i] ? g.rift[i].p.toArray() : [0, -99, 0]), 0)) } }; g.riftU = rift.uRift.value;
    const lm = { tLs: { value: T.ls }, tLd: { value: T.ld }, tH: { value: T.gh }, uScale: sc, ...g.reU }, mk = (d, n, def, u) => mat(S.VS_STATIC, S.FS_STATIC, { tD: { value: d }, tN: { value: n }, uScale: sc, ...u }, { defines: def });
    const M = { lmA: mk(T.Ad, T.An, { LM: 1 }, lm), lmB: mk(T.Bd, T.Bn, { LM: 1, BMAT: 1 }, lm), vcA: mk(T.Ad, T.An, { CLOTH: 1 }, rift), vcB: mk(T.Bd, T.Bn, { BMAT: 1 }), prC: mk(T.Cd, T.Cn, {}), prP: mk(T.Pd, T.Pn, {}), vcE: mat(S.VS_STATIC, S.FS_EMIT, { tGl: { value: T.glass } }) };
    // движущиеся лестницы: у каждой своя матрица поворота вокруг площадки
    g.stairs = j.mark.stairs.map(([name, x, y, z, a], i) => { const u = { uMv: { value: new THREE.Matrix4() } }, m = { mvA: mk(T.Ad, T.An, { MOVE: 1 }, u), mvB: mk(T.Bd, T.Bn, { BMAT: 1, MOVE: 1 }, u), mvE: mat(S.VS_STATIC, S.FS_EMIT, { tGl: { value: T.glass }, ...u }, { defines: { MOVE: 1 } }) }; return { name, p: new V3(x, z, -y), side: Math.sign(x), a: 0, i, u: u.uMv.value, m }; });
    for (const m of j.groups) {
      const ge = decode(m, buf, m.kind.startsWith('pr')); ge.setAttribute('aNor', attr(new Int8Array(buf, m.nor, m.n * 4), 4)); ge.setAttribute('aDir', attr(new Int8Array(buf, m.dir, m.n * 4), 4));
      if (m.kind.startsWith('lm')) ge.setAttribute('aLm', attr(new Uint16Array(buf, m.ex, m.n * 2), 2, true)); else { const b = new THREE.InterleavedBuffer(new Uint8Array(buf, m.ex, m.n * 8), 8); ge.setAttribute('aC0', new THREE.InterleavedBufferAttribute(b, 4, 0, true)); ge.setAttribute('aC1', new THREE.InterleavedBufferAttribute(b, 4, 4, true)); }
      ge.computeBoundingSphere(); const st = g.stairs.find((q) => m.name.startsWith(q.name)), o = new THREE.Mesh(ge, st ? st.m[m.kind] : M[m.kind]); if (st) ge.boundingSphere.radius += 3; o.matrixAutoUpdate = false; o.name = m.name; if (['vcB', 'prP'].includes(m.kind)) o.layers.set(1); o.renderOrder = m.kind.startsWith('lm') ? 1 : 0; scene.add(o);
    }
    const sky = new THREE.Mesh(full, g.skyM = mat(S.VS_QUAD, S.FS_SKY, { uC2W: { value: new THREE.Matrix3() }, uTan: { value: new THREE.Vector2() } }, { depthWrite: false, depthFunc: THREE.LessEqualDepth })); sky.frustumCulled = false; sky.renderOrder = 5; scene.add(sky);
    g.lights = []; for (const [k, L] of Object.entries(j.lights)) L.forEach((p, i) => g.lights.push({ k, p: new V3(...p), c: k === 'fire' ? [1, 0.40, 0.11] : k === 'neon' ? [0.07, 1, 0.40] : [1, 0.60, 0.245], w: GFX_CFG.POW[k] * (k === 'neon' && p[2] < -100 ? 3 : 1), ph: i * 1.7 }));
  }
  function moveStairs() { for (const s of g.stairs || []) { const t = g.t / GFX_CFG.STAIR_T + s.i * 0.37, n = Math.floor(t), f = t - n, k = Math.min(1, f / 0.42), e = k * k * (3 - 2 * k), h = (i) => ((i * 7 + s.i * 3) % 5 + 5) % 5 / 2 - 1, a = (h(n) + (h(n + 1) - h(n)) * e) * 0.42; s.w = k < 1 && Math.abs(h(n + 1) - h(n)) > 0.1; s.a = a; M4.makeTranslation(s.p.x, 0, s.p.z); M5.makeRotationY(a); s.u.copy(M4).multiply(M5); M4.makeTranslation(-s.p.x, 0, -s.p.z); s.u.multiply(M4); } }
  // Четыре самых заметных света в точке → массивы для шейдера
  const best4 = [null, null, null, null];
  function pick(p, out, k = 1) {
    let a = -1, b = -1, c = -1, d = -1; best4.fill(null); for (const l of g.lights) { const v = l.w / (l.p.distanceToSquared(p) + 1.2); if (v > a) { d = c; c = b; b = a; a = v; best4[3] = best4[2]; best4[2] = best4[1]; best4[1] = best4[0]; best4[0] = l; } else if (v > b) { d = c; c = b; b = v; best4[3] = best4[2]; best4[2] = best4[1]; best4[1] = l; } else if (v > c) { d = c; c = v; best4[3] = best4[2]; best4[2] = l; } else if (v > d) { d = v; best4[3] = l; } }
    for (let i = 0; i < 4; i++) { const l = best4[i], f = l.k === 'fire' ? U.uFireK.value * (0.86 + 0.22 * Math.sin(g.t * 11 + l.ph * 5) * Math.sin(g.t * 7.3 + l.ph)) : l.k === 'neon' ? U.uNeonK.value : U.uLampK.value; out.uLp.value[i].copy(l.p); out.uLc.value[i].set(l.c[0], l.c[1], l.c[2]).multiplyScalar(l.w * f * k); }
  }

  // ---------- Чудовища ----------
  function buildChars(j, buf, A) {
    g.A = A; const tw = 80 * 3; g.boneData = new Float32Array(tw * GFX_CFG.SLOTS * 4); g.boneT = new THREE.DataTexture(g.boneData, tw, GFX_CFG.SLOTS, THREE.RGBAFormat, THREE.FloatType); g.boneT.needsUpdate = true; g.boneRow = tw * 4;
    const full3 = (m) => { const ge = decode(m, buf, true); ge.setAttribute('aNor', attr(new Int8Array(buf, m.nor, m.n * 4), 4, true)); return ge; };
    for (const [k, c] of Object.entries(j)) { const q = g.chars[k]; q.lod = c.lod.map((m) => { const ge = full3(m); ge.setAttribute('aJo', attr(new Uint8Array(buf, m.jo, m.n * 4), 4)); ge.setAttribute('aWe', attr(new Uint8Array(buf, m.we, m.n * 4), 4, true)); return ge; }); q.h = c.h; q.eye = c.eye; q.sk = new Skeleton(c, A, 0, c.h); q.up = c.eye[1] - q.sk.P0[q.sk.ix.Head][1]; if (c.helmet) g.helmetG = full3(c.helmet); }
    g.slots = Array.from({ length: GFX_CFG.SLOTS }, (_, i) => {
      const u = { tBone: { value: g.boneT }, uSlot: f1(i), tB: { value: null }, tNr: { value: null }, tM: { value: null }, uLp: arr(4), uLc: arr(4), uWo: arr(8, THREE.Vector4), uEye: { value: new THREE.Vector4() }, uBurn: f1(), uChar: f1(), uHit: f1(), uSeed: f1(), uDis: f1(), uVein: f1(), uTop: f1(2), uFlut: f1(), uSkinY: f1(), uTint: v3(1, 1, 1), uHueC: v3() }, m = mat(S.VS_CHAR, S.FS_CHAR, u, { defines: { SKIN: 1, TORK: '0.45' }, side: THREE.DoubleSide });
      const a = new THREE.Mesh(quad, m), b = new THREE.Mesh(quad, m); for (const o of [a, b]) { o.frustumCulled = false; o.visible = false; o.matrixAutoUpdate = false; scene.add(o); } a.layers.set(1); b.layers.set(2); return { i, u, a, b, z: null };
    });
  }
  function plain(ge) { const o = new THREE.BufferGeometry(), n = ge.attributes.normal; o.setAttribute('position', ge.attributes.position); const N = new Int8Array(n.count * 4); for (let i = 0; i < n.count; i++) { N[i * 4] = n.getX(i) * 127; N[i * 4 + 1] = n.getY(i) * 127; N[i * 4 + 2] = n.getZ(i) * 127; } o.setAttribute('aNor', attr(N, 4, true)); o.setAttribute('aUv', ge.attributes.uv || attr(new Float32Array(n.count * 2), 2)); if (ge.index) o.setIndex(ge.index); return o; }
  g.plain = plain;
  // Материал предмета мира (котлы, шлемы, сгустки): тот же шейдер, что у палочки, но в мировых координатах
  function objMat(t, o = {}) { const u = { tB: { value: t && t.b }, tNr: { value: t && t.n }, tM: { value: t && t.m }, uLp: arr(4), uLc: arr(4), uTint: v3(...(o.tint || [1, 1, 1])), uEmis: v3(...(o.emis || [0, 0, 0])), uMetK: f1(o.met || 0), uRoK: f1(o.ro || 0.5), uFlat: f1(t ? 0 : 1), uRune: f1(1), uRuneN: f1(1), uRuneC: v3(1, 0.62, 0.20) }; return mat(S.VS_CHAR, S.FS_GUN, u, { side: o.side || THREE.FrontSide, defines: Object.assign({}, o.gun ? { GUN: 1 } : {}, o.rune ? { RUNE: 1 } : {}) }); }
  g.objMat = objMat;
  function buildProps() {
    const T = g.tex, add = (ge, m, l) => { const o = new THREE.Mesh(ge, m); o.visible = false; if (l) o.layers.set(l); scene.add(o); return o; };
    // котёл: чугун и светящееся зелье
    g.potM = Array.from({ length: 8 }, () => { const o = add(g.models.pot, objMat(T.pot)), l = new THREE.Mesh(g.models.brew, objMat(null, { tint: [0.10, 0.02, 0.14], ro: 0.25, emis: [0.75, 0.10, 1.35] })); o.add(l); return o; });
    // проклятие ректора: рваный изумрудный сгусток
    const ob = new THREE.IcosahedronGeometry(0.15, 3), P = ob.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + 0.07 * Math.sin(x * 37 + 1) * Math.sin(y * 31 + 2) * Math.sin(z * 41 + 3); P.setXYZ(i, x * k, y * k, z * k); } ob.computeVertexNormals(); g.orbG = plain(ob);
    g.orbM = Array.from({ length: 3 }, () => add(g.orbG, objMat(null, { tint: [0.01, 0.05, 0.03], ro: 0.3, emis: [0.03, 0.62, 0.25] })));
    g.gibs = Array.from({ length: 4 }, () => { const o = add(g.helmetG, objMat(g.chars.armor, { side: THREE.DoubleSide })); return { o, v: new V3(), w: new V3(), on: false }; });
    // терновник у баррикады: три сплетённые плети с шипами
    const w = new THREE.Group(), wm = objMat(null, { tint: [0.055, 0.045, 0.030], met: 0, ro: 0.55 }), tm = objMat(null, { tint: [0.30, 0.16, 0.05], met: 0.2, ro: 0.4, emis: [0.10, 0.045, 0.008] }), cone = new THREE.ConeGeometry(0.011, 0.075, 5), th = new THREE.InstancedMesh(cone, null, 1); th.dispose(); const sp = [];
    for (let k = 0; k < 3; k++) { const p = []; for (let i = 0; i <= 150; i++) { const u = i / 150, a = u * 6.283 * (4 + k) + k * 2.1; p.push(new V3(-3.4 + 6.8 * u, 0.24 + Math.sin(a) * (0.16 + 0.05 * k) + 0.07 * Math.sin(u * 23 + k), Math.cos(a) * 0.20 + (k - 1) * 0.07)); } const c = new THREE.CatmullRomCurve3(p); w.add(new THREE.Mesh(plain(new THREE.TubeGeometry(c, 420, 0.016 - k * 0.003, 6)), wm)); for (let i = 0; i < 90; i++) { const u = (i + 0.5) / 90, q = c.getPoint(u), d = new V3(R() - 0.5, R() * 0.9 - 0.2, R() - 0.5).normalize(); sp.push([q, d]); } }
    const all = [], ix = [], base = plain(cone), bp = base.attributes.position, bi = base.index; sp.forEach(([q, d], n) => { M4.makeRotationFromQuaternion(qt.setFromUnitVectors(tv.set(0, 1, 0), d)); for (let i = 0; i < bp.count; i++) { tw.fromBufferAttribute(bp, i); tw.y += 0.03; tw.applyMatrix4(M4).add(q); all.push(tw.x, tw.y, tw.z); } for (let i = 0; i < bi.count; i++) ix.push(bi.getX(i) + n * bp.count); }); const sg = new THREE.BufferGeometry(); sg.setAttribute('position', attr(new Float32Array(all), 3)); sg.setIndex(ix); sg.computeVertexNormals(); w.add(new THREE.Mesh(plain(sg), tm)); w.visible = false; scene.add(w); g.thorn = w; g.thornM = [wm, tm];
    // меловой круг перед баррикадой
    const ru = new THREE.Mesh(quad, mat(S.VS_RUNE, S.FS_RUNE, { tRu: { value: T.rune }, uOn: f1(0), uRc: v3(1, 0.62, 0.20) }, { ...prem, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -9 })); ru.rotation.x = -Math.PI / 2; ru.renderOrder = 7; ru.layers.set(1); scene.add(ru); g.rune = ru;
    // небесная сфера над двором: кольца вращаются, внутри тлеет шар
    const gold = objMat(null, { tint: [0.80, 0.52, 0.20], met: 1, ro: 0.34 }), sph = new THREE.Group(); sph.position.set(0, 11.5, -92); g.sphere = sph; g.sphereM = gold; g.rings = [[3.3, 0.085], [2.8, 0.06], [2.35, 0.055], [1.75, 0.05]].map(([r, w2], i) => { const o = new THREE.Mesh(plain(new THREE.TorusGeometry(r, w2, 6, 90)), gold); const q = new THREE.Group(); q.add(o); if (i < 3) { const b = new THREE.Mesh(plain(new THREE.SphereGeometry(0.16 + i * 0.05, 16, 12)), gold); b.position.x = r; q.add(b); } sph.add(q); return q; }); const co = new THREE.Mesh(plain(new THREE.IcosahedronGeometry(0.62, 3)), objMat(null, { tint: [0.02, 0.1, 0.05], ro: 0.4, emis: [0.08, 0.95, 0.40] })); sph.add(co); scene.add(sph);
  }

  const gone = new Set();                            // тела, которые уже рассыпались
  const zv = new Map();                              // вид чудовища по id
  g.zv = zv; const prem = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, side: THREE.DoubleSide };
  function addZ(z) {
    let slot = g.slots.find((s) => !s.z); if (!slot) { const old = [...zv.values()].filter((q) => q.z.state === 'dead').sort((a, b) => b.dead - a.dead)[0]; if (!old) return null; slot = old.slot; dropZ(old); gone.add(old.z.id); }
    const lk = LOOKS[z.type], k = lk.skin, ch = g.chars[k], pose = new Pose(ch.sk), v = { z, slot, k, lk, ch, pose, scale: z.d.h / ch.h, yaw: 0, wi: 0, hit: 0, sink: 0, helmet: null, shapes: null, pos: new V3(), bob: 0, state: '', dead: 0, dis: 0, burn: 0, char: 0, flare: 0 };
    slot.z = v; const u = slot.u, hue = lk.hues[z.look % lk.hues.length]; u.tB.value = ch.b; u.tNr.value = ch.n; u.tM.value = ch.m; u.uSeed.value = z.look % 97; for (const w of u.uWo.value) w.set(0, 0, 0, 0); const t = 0.85 + (z.look % 100) / 100 * 0.35; u.uTint.value.set(t, t * (0.95 + (z.look % 7) * 0.012), t * (0.93 + (z.look % 5) * 0.02)); u.uHueC.value.set(...(hue || [0, 0, 0])); if (z.d.aflame) { v.char = 0.25; v.burn = 0.42; } u.uBurn.value = v.burn; u.uChar.value = v.char; u.uDis.value = 0; u.uTop.value = ch.h; u.uFlut.value = 0; u.uVein.value = lk.vein || 0; const e = ch.eye; u.uEye.value.set(e[0], e[1], e[2], lk.bare ? 0 : e[3]);
    slot.a.geometry = ch.lod[0]; slot.b.geometry = ch.lod[1]; slot.a.visible = slot.b.visible = true; pose.curl = 0.45; pose.t = (z.look % 40) / 10;
    if (z.helmet > 0) { v.helmet = new THREE.Mesh(g.helmetG, objMat(g.chars.armor, { side: THREE.DoubleSide })); v.helmet.matrixAutoUpdate = false; scene.add(v.helmet); }
    zv.set(z.id, v); return v;
  }
  function dropZ(v) { v.slot.z = null; v.slot.a.visible = v.slot.b.visible = false; if (v.helmet) { scene.remove(v.helmet); v.helmet.material.dispose(); v.helmet = null; } zv.delete(v.z.id); }
  const M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ'), sc3 = new V3(), tv = new V3(), tw = new V3();
  const toW = (v, p) => { const c = Math.cos(v.yaw), s = Math.sin(v.yaw), k = v.scale; return new V3(v.pos.x + (p[0] * c + p[2] * s) * k, v.pos.y + p[1] * k, v.pos.z + (-p[0] * s + p[2] * c) * k); };
  const toL = (v, w) => { const c = Math.cos(v.yaw), s = Math.sin(v.yaw), k = 1 / v.scale, x = (w.x - v.pos.x) * k, y = (w.y - v.pos.y) * k, z = (w.z - v.pos.z) * k; return [x * c - z * s, y, x * s + z * c]; };
  const fromRest = (v, bone, p) => toW(v, v.pose.fromRest(bone, p));   // точка модели в покое → мир, жёстко за костью
  function anim(W, v, dt) {                          // какой клип играет чудовище: смотрит только на состояние из ядра
    const z = v.z, p = v.pose, d = z.d, lk = v.lk, dist = z.s - W.base, st = z.state, sp = v.speed || 0, ch = st !== v.state; let reach = 0;
    if (st === 'dead') { if (ch) { const k = v.kill || {}, back = k.blast ? 'enemy_death_back' : z.low ? null : k.part === 'head' ? 'enemy_death_headshot' : ['death_back', 'enemy_death_back', 'death_forward', 'enemy_death_front'][(z.look + z.id) % 4]; if (back) p.play(back, { again: true, fade: 0.12, rate: d.boss ? 0.55 : k.blast ? 1.5 : 1.15, at: k.blast ? 0.25 : 0.05 }); else { p.rate = 0; } } }
    else if (st === 'window') p.play(z.st < z.enter ? 'idle' : 'enemy_jump_down', { rate: 1.5, at: 0.35 });
    else if (st === 'land') p.play('enemy_jump_down', { rate: 1.3 });
    else if (st === 'fall') p.play('death_forward', { rate: 1.6, fade: 0.1 });
    else if (st === 'entry' || st === 'call') p.play('scream', { fade: 0.3, rate: st === 'call' ? 1.5 : 1.15 });
    else if (st === 'wind') { if (ch) p.play('attack', { again: true, rate: 0.62, at: 0.2, fade: 0.25 }); }
    else if (st === 'throw') { if (ch) p.rate = 2.4; }
    else if (z.low) { p.play('crawl', { loop: true, fade: 0.3, rate: st === 'walk' ? Math.max(0.25, sp / 0.435 * 0.62) : st === 'strike' ? 1.9 : 0.35 }); }
    else if (st === 'strike') { if (ch) p.play('attack_swipe', { again: true, fade: 0.2, at: Math.max(0, 1.02 - d.wind * 1.15), rate: 1.15 }); }
    else if (st === 'ready') { p.play('idle', { loop: true, rate: 1.2, fade: 0.35 }); reach = 0.85; }
    else if (d.weave) { p.stride = 1; p.play(z.look % 2 ? 'run' : 'run_b', { loop: true, rate: Math.max(0.35, sp / 3.1), fade: 0.2 }); reach = dist < 6 ? 0.45 : 0.12; }
    else { p.stride = lk.glide || (d.tough ? 1.1 : 1.35); p.play('walk', { loop: true, rate: Math.max(0.3, sp / 0.46 * 0.86) * (lk.glide ? 0.72 : 1), fade: 0.3 }); reach = 0.18 + 0.62 * Math.max(0, Math.min(1, (9 - dist) / 5)) * (0.7 + (z.look % 4) * 0.1); if (d.tough) reach *= 0.3; }
    if (st !== 'walk' && !z.low) p.stride += ((lk.glide && st !== 'dead' && st !== 'fall' ? 0.28 : 1) - p.stride) * Math.min(1, dt * 8);   // под мантией ноги не расставляют
    // крылья: на бегу мах, в прыжке раскрыты, у баррикады — угроза
    const wg = st === 'dead' ? -0.35 : st === 'window' || st === 'land' ? 0.75 : st === 'strike' || st === 'wind' ? 0.55 : d.weave ? 0.30 + 0.38 * Math.sin(g.t * (5 + sp * 1.6) + z.ph * 3) : 0.1; p.wing += (wg - p.wing) * Math.min(1, dt * 12);
    p.reach += (reach - p.reach) * Math.min(1, dt * 3.5); v.state = st; const fc = st === 'dead' || st === 'fall' || z.low ? 0 : lk.face || 0; p.face += (fc - p.face) * Math.min(1, dt * (st === 'dead' ? 9 : 5)); p.stand = lk.glide ? Math.min(1, p.face * 1.06) : 0;
  }
  // Формы для заклинаний по настоящим костям (подменяет simShapes ядра)
  function shapes(z) {
    const v = zv.get(z.id); if (!v || !v.ready) return simShapes(z); if (v.shapes) return v.shapes; const p = v.pose, k = v.scale, f = v.lk.fat || 1, h = toW(v, p.at('Head')), n = toW(v, p.at('Neck')), c = toW(v, p.at('Spine2')), hip = toW(v, p.at('Hips')), H = fromRest(v, 'Head', [0, v.ch.eye[1], v.ch.eye[2] - 0.09]);
    const cap = (part, a, b, r) => ({ part, ax: a.x, ay: a.y, as: -a.z, bx: b.x, by: b.y, bs: -b.z, r }), L = [cap('head', H, H, CFG.HEAD_R * k * (z.helmet > 0 ? 1.12 : v.lk.skin === 'robe' ? 1.12 : 1)), cap('torso', c, hip, 0.20 * k * f)], robe = v.lk.skin === 'robe' || z.d.boss;
    for (const s of ['Left', 'Right']) L.push(cap('legs', toW(v, p.at(s + 'UpLeg')), toW(v, p.at(s + 'Leg')), (robe ? 0.15 : 0.105) * k * (f > 1.5 ? 1.7 : 1)), cap('legs', toW(v, p.at(s + 'Leg')), toW(v, p.at(s + 'Foot')), (robe ? 0.17 : 0.09) * k * (f > 1.5 ? 1.9 : 1)), cap('torso', toW(v, p.at(s + 'Arm')), toW(v, p.at(s + 'ForeArm')), 0.075 * k * f), cap('torso', toW(v, p.at(s + 'ForeArm')), toW(v, p.at(s + 'Hand')), 0.065 * k * f));
    return (v.shapes = L);
  }
  g.shapes = shapes;
  const BONES = ['Head', 'Spine2', 'Spine1', 'Hips', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg'];
  function dissolve(v, dt) {                         // смерть: тело тлеет сверху вниз и рассыпается искрами и пеплом
    const boss = v.z.d.boss, from = boss ? 1.1 : v.kill && v.kill.blast ? 0.10 : 0.30, T = GFX_CFG.DIE * (boss ? 1.9 : 1), was = v.dis; v.dis = Math.max(0, Math.min(1, (v.dead - from) / T)); v.slot.u.uDis.value = v.dis; if (v.dis <= 0) return;
    if (was <= 0) { const p = toW(v, v.pose.at('Spine1')); puff({ x: p.x, y: p.y, z: p.z, r: 0.35, gr: 1.6, life: 0.55, tex: 1, c: [0.7, 0.38, 0.12], add: 1, inA: 0 }); }
    v.em = (v.em || 0) + dt * (boss ? 220 : v.lk.fat ? 130 : 85) * (1 - v.dis * 0.7); while (v.em > 1) { v.em--; const b = BONES[Math.floor(R() * BONES.length)], p = toW(v, v.pose.at(b)), w = (boss ? 0.34 : v.lk.fat ? 0.40 : 0.20), q = R(); p.x += (R() - 0.5) * w * 2; p.y += (R() - 0.5) * w; p.z += (R() - 0.5) * w * 2; p.y = Math.max(0.04, p.y);
      if (q < 0.70) { const e = R() < 0.38; puff({ x: p.x, y: p.y, z: p.z, vx: (R() - 0.5) * 0.7, vy: 0.5 + R() * 1.5, vz: (R() - 0.5) * 0.7, r: 0.007 + R() * 0.013, life: 0.8 + R() * 1.3, tex: 14, c: e ? [0.6, 7, 2.8] : [9, 4.2, 1.0], add: 1, drag: 0.8, sw: 1, inA: 0.05 }); }
      else puff({ x: p.x, y: p.y, z: p.z, vx: (R() - 0.5) * 0.4, vy: 0.2 + R() * 0.6, vz: (R() - 0.5) * 0.4, r: 0.10 + R() * 0.10, gr: 0.35, life: 0.9 + R() * 0.8, tex: 3, c: [0.026, 0.024, 0.024], a: 0.42, drag: 1, inA: 0.15 }); }
    if (v.dis >= 1) { splat(v.pos.x, v.pos.z - 0.4, 0.75 * v.scale); gone.add(v.z.id); dropZ(v); }
  }
  function stepZ(W, dt, vis) {
    for (const z of W.z) if (!zv.has(z.id) && !gone.has(z.id)) addZ(z);
    const ids = new Set(W.z.map((z) => z.id)); moveStairs();
    for (const r of g.rift) r.k = Math.max(0, r.k - dt * 0.75); 
    for (const v of [...zv.values()]) {
      const z = v.z; if (!ids.has(z.id)) { dropZ(v); continue; }
      const px = v.px === undefined ? z.x : v.px, ps = v.ps === undefined ? z.s : v.ps; if (dt > 0) { const sp = Math.hypot(z.x - px, z.s - ps) / dt; v.speed = (v.speed || 0) + (Math.min(sp, 6) - (v.speed || 0)) * Math.min(1, dt * 9); } v.px = z.x; v.ps = z.s;
      if (z.state !== 'dead') { const vx = Math.max(-0.5, Math.min(0.5, (z.vx || 0) * 0.35)); v.yaw += ((z.state === 'window' ? -Math.sign(z.x) * 1.35 * Math.max(0, 1 - z.st / 1.1) : Math.atan2(-z.x, Math.max(1.2, z.s - W.base)) + vx) - v.yaw) * Math.min(1, dt * 6 + (v.ready ? 0 : 1)); } else v.dead += dt;
      if (z.state === 'window') { let b = null, m = 9; for (const r of g.rift) { const d = Math.hypot(r.p.z + z.s, (r.p.x - z.x) * 0.5); if (d < m) { m = d; b = r; } } if (b && m < 3) b.k = Math.min(1, b.k + dt * 3.2); }
      anim(W, v, dt); v.pos.set(z.x, z.y - (z.low && z.state !== 'dead' ? 0.02 : 0) + (v.lk.glide && !z.low && z.state !== 'dead' ? 0.05 + 0.03 * Math.sin(g.t * 1.9 + z.ph) : 0), -z.s); v.pose.look[0] = Math.sin(g.t * 0.7 + z.ph) * 0.10; v.pose.look[1] = (v.lk.skin === 'robe' ? -0.14 : 0.03) + Math.sin(g.t * 1.1 + z.ph * 2) * 0.05; v.pose.update(dt); v.shapes = null; v.ready = true;
      v.pose.write(g.boneData, v.slot.i * g.boneRow); const u = v.slot.u; v.hit = Math.max(0, v.hit - dt * 7); u.uHit.value = v.hit; v.burn += ((z.burn > 0 ? 1 : z.d.aflame && z.state !== 'dead' ? 0.42 : 0) - v.burn) * Math.min(1, dt * 4); u.uBurn.value = v.burn; if (z.burn > 0 || (v.kill && v.kill.blast)) v.char = Math.min(1, v.char + dt * (v.kill && v.kill.blast ? 3 : 0.45)); u.uChar.value = v.char; if (v.lk.glide) u.uFlut.value = z.low ? 0.4 : 0.7 + Math.min(1, v.speed || 0) * 0.45;
      M4.compose(v.pos, qt.setFromEuler(eu.set(0, v.yaw, 0)), sc3.setScalar(v.scale)); v.slot.a.matrix.copy(M4); v.slot.b.matrix.copy(M4); v.slot.a.matrixWorldNeedsUpdate = v.slot.b.matrixWorldNeedsUpdate = true; const dist = z.s - g.view.s; v.slot.a.geometry = v.ch.lod[dist > GFX_CFG.LOD_FAR && !z.d.boss ? 1 : 0]; tv.copy(v.pos); tv.y += 1.1; pick(tv, u);
      if (v.helmet) { const i = v.ch.sk.ix.Head, P = v.pose.P, S0 = v.pose.S; qt.set(S0[i * 4], S0[i * 4 + 1], S0[i * 4 + 2], S0[i * 4 + 3]); M5.compose(tw.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), qt, sc3.setScalar(1)); v.helmet.matrix.multiplyMatrices(M4, M5); v.helmet.matrixWorldNeedsUpdate = true; const m = v.helmet.material.uniforms; m.uLp.value.forEach((q, k) => q.copy(u.uLp.value[k])); m.uLc.value.forEach((q, k) => q.copy(u.uLc.value[k])); if (z.state === 'dead' && v.dead > 0.3) { knock(v, 0.5); } }
      if (z.state === 'dead') dissolve(v, dt);
    }
    for (let i = 0; i < 3; i++) g.riftU[i].w = g.rift[i] ? g.rift[i].k : 0; g.boneT.needsUpdate = true;
  }
  function knock(v, k = 1) { const q = g.gibs.find((a) => !a.on) || g.gibs[0]; q.on = true; q.t = 0; q.o.visible = true; v.helmet.matrix.decompose(q.o.position, q.o.quaternion, q.o.scale); q.v.set((R() - 0.5) * 2 * k, 3.4 * k, -1.6 * k); q.w.set(R() * 9 * k, R() * 6 * k, R() * 9 * k); scene.remove(v.helmet); v.helmet = null; }
  function wound(v, w, r) { const p = v.pose.toRest(toL(v, w)), q = v.slot.u.uWo.value[v.wi++ % 8]; q.set(p[0], p[1], p[2], r / v.scale); }

  // ---------- Частицы, свечи, огонь, лучи, снег, туман, пепел ----------
  const inst = (n, names, base = quad) => { const ge = new THREE.InstancedBufferGeometry(); ge.index = base.index; for (const k of Object.keys(base.attributes)) if (k === 'position' || k === 'normal') ge.setAttribute(k, base.attributes[k]); const a = {}; for (const nk of names) { const [k, c] = nk.split(':'), w = +(c || 4); a[k] = new Float32Array(n * w); const t = new THREE.InstancedBufferAttribute(a[k], w); t.setUsage(THREE.DynamicDrawUsage); ge.setAttribute(k, t); } ge.instanceCount = 0; return { ge, a, up: () => names.forEach((k) => { ge.attributes[k.split(':')[0]].needsUpdate = true; }) }; };
  const parts = []; g.parts = parts;
  function puff(o) { if (parts.length >= GFX_CFG.FX_MAX) parts.shift(); parts.push(Object.assign({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 1, r: 0.1, gr: 0, rot: R() * 6.28, w: 0, st: 1, tex: 0, c: [1, 1, 1], a: 1, add: 0, grav: 0, drag: 0, inA: 0.08 }, o)); }
  g.puff = puff; const decals = []; g.decals = decals;
  function buildFx(j) {
    const T = g.tex, K = j.mark, add = (ge, m, o, l = 0) => { const q = new THREE.Mesh(ge, m); q.frustumCulled = false; q.renderOrder = o; q.layers.set(l); scene.add(q); return q; };
    g.fx = inst(GFX_CFG.FX_MAX, ['iP', 'iR', 'iC']); add(g.fx.ge, mat(S.VS_FX, S.FS_FX, { tFx: { value: T.fx } }, prem), 30);
    g.dec = inst(GFX_CFG.DECALS + GFX_CFG.SLOTS * 3, ['iP', 'iR', 'iC']); add(g.dec.ge, mat(S.VS_DECAL, S.FS_DECAL, { tFx: { value: T.fx }, ...near }, { ...prem, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), 8, 1);
    // парящие свечи и все огоньки: у парящих фаза качания положительная, у настенных отрицательная
    const cy = new THREE.CylinderGeometry(0.017, 0.021, 0.2, 8, 3); cy.translate(0, -0.1, 0); const C = K.candle.map((p, i) => [p[0], p[2], -p[1], ((i * 0.61803) % 1) * 0.98 + 0.01]), ci = inst(C.length, ['iP'], cy); C.forEach((c, i) => ci.a.iP.set(c, i * 4)); ci.ge.instanceCount = C.length; ci.up(); add(ci.ge, mat(S.VS_CANDLE, S.FS_CANDLE, near), 2);
    const F0 = [...C.map((c, i) => [...c, 1.15, i]), ...K.flame.map((p, i) => [p[0], p[2], -p[1], -(((i * 0.377) % 1) * 0.98 + 0.01), 0.9, i * 1.7])]; g.flN = F0.length; g.flI = inst(F0.length + 64, ['iP', 'iS:2']); F0.forEach((f, i) => { g.flI.a.iP.set(f.slice(0, 4), i * 4); g.flI.a.iS.set(f.slice(4), i * 2); }); g.flI.ge.instanceCount = F0.length; g.flI.up(); add(g.flI.ge, mat(S.VS_FLAME, S.FS_FLAME, {}, prem), 22);
    // огни: по нескольку языков на очаг
    const F = []; for (const [i, q] of K.brazier.entries()) { const hearth = i === 0, n = hearth ? 6 : 4; for (let k = 0; k < n; k++) F.push([q[0] + (R() - 0.5) * (hearth ? 0.25 : q[3] * 0.55), q[2] - 0.05 + (R() - 0.5) * 0.06, -q[1] + (hearth ? (k / (n - 1) - 0.5) * q[3] : (R() - 0.5) * q[3] * 0.5), q[4] * (0.85 + R() * 0.45), 0.62, 1, F.length * 3.7 % 90, R() < 0.5 ? -1 : 1]); } g.flames = F;
    const fi = inst(F.length + 44, ['iP', 'iR']); F.forEach((f, i) => { fi.a.iP.set(f.slice(0, 4), i * 4); fi.a.iR.set(f.slice(4), i * 4); }); fi.ge.instanceCount = F.length; fi.up(); g.fireI = fi; g.fireN = F.length; const fm = (a) => mat(S.VS_FIRE, S.FS_FIRE, { tF: { value: T.fire }, tX: { value: T.boom }, uBoomA: f1(a), uTone: f1(0) }, prem); add(fi.ge, fm(-1), 20);
    g.booms = Array.from({ length: 4 }, () => { const b = inst(1, ['iP', 'iR']); b.ge.instanceCount = 1; const m = fm(0), o = add(b.ge, m, 24); o.visible = false; return { b, m, o, t: 9 }; });
    // пылинки в замке, снег во дворе
    const mo = inst(GFX_CFG.MOTES, ['iP']); for (let i = 0; i < GFX_CFG.MOTES * 4; i++) mo.a.iP[i] = R(); mo.ge.instanceCount = GFX_CFG.MOTES; g.moteM = mat(S.VS_MOTE, S.FS_MOTE, { ...near, uSnow: f1(0) }, prem); add(mo.ge, g.moteM, 40, 1);
    const mi = inst(6, ['iP']); [[5, 9, 1.7, 0.1], [9, 12, 2.4, 0.7], [15, 16, 3.4, 0.25], [24, 22, 5, 0.85], [38, 30, 8, 0.4], [58, 44, 13, 0.6]].forEach((q, i) => mi.a.iP.set(q, i * 4)); mi.ge.instanceCount = 6; g.mistM = mat(S.VS_MIST, S.FS_MIST, { ...near, uMist: f1(0.5) }, prem); add(mi.ge, g.mistM, 26, 1);
    rays(K.win, add);
    g.halo = []; for (const l of g.lights) if (l.k === 'fire') g.halo.push([l.p, 2.6, l.c, 'fire']); else if (l.k === 'neon' && l.p.z < -100 && l.p.y < 4) g.halo.push([l.p, 6.5, l.c, 'neon']);
  }
  function rays(win, add) {                          // лучи месяца: 5 листов на окно вдоль света, до пола
    const B = [[0.0135, 0.013, 0.2425, 0.993], [0.2555, 0.013, 0.4845, 0.993]], P = [], A = [], X = [], I = [], L = tv.set(-0.466, -0.752, 0.466).clone(), N = 5; let hi = 0;
    win.forEach((w, i) => { const tall = w[2] > 10, box = B[tall ? (hi++ === 1 ? 1 : 0) : i % 2]; for (let n = 0; n < N; n++) { const u = (n + 0.5) / N, y = w[1] + (w[3] - w[1]) * u, at = P.length / 3; for (const [v, l] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const h = w[2] + (w[4] - w[2]) * v, len = l * Math.min(tall ? 16 : 11, h / 0.752 + 0.2); P.push(w[0] - 0.15 + L.x * len, h + L.y * len, -y + L.z * len); A.push(v, len, u, tall ? 0.30 : 0.42); X.push(...box); } I.push(at, at + 1, at + 2, at, at + 2, at + 3); } });
    const ge = new THREE.BufferGeometry(); ge.setAttribute('position', attr(new Float32Array(P), 3)); ge.setAttribute('aRay', attr(new Float32Array(A), 4)); ge.setAttribute('aBox', attr(new Float32Array(X), 4)); ge.setIndex(I); add(ge, mat(S.VS_RAY, S.FS_RAY, { tGl: { value: g.tex.glass } }, prem), 27, 1);
  }
  function sparks(p, d, n, gold = 1, k = 1) {         // попадание: искры заклинания и щепоть пепла
    for (let i = 0; i < n; i++) { const e = R() > gold; puff({ x: p.x, y: p.y, z: p.z, vx: d.x * -1.2 + (R() - 0.5) * 3.6 * k, vy: 0.5 + R() * 2.4 * k, vz: -d.z * 1.4 + (R() - 0.5) * 3 * k, r: 0.010 + R() * 0.014, life: 0.28 + R() * 0.45, tex: 14, c: e ? [0.6, 8, 3.2] : [11, 5.6, 1.6], add: 1, grav: 4.5, drag: 1.2, inA: 0 }); }
    puff({ x: p.x, y: p.y, z: p.z + 0.06, r: 0.10 * k, gr: 0.9, life: 0.13, tex: 13, c: [5, 2.9, 1.0], add: 1, inA: 0 }); puff({ x: p.x, y: p.y, z: p.z + 0.03, vx: (R() - 0.5) * 0.5, vy: 0.35, r: 0.10 * k, gr: 0.55, life: 0.45, tex: 3, c: [0.022, 0.020, 0.019], a: 0.55, inA: 0 });
  }
  function ringFx(p, r, c, life = 0.4) { puff({ x: p.x, y: p.y, z: p.z, r: r * 0.2, gr: r / life, life, tex: 4, c, add: 1, inA: 0 }); }
  function splat(x, z, r) { decals.push({ x: Math.max(-4, Math.min(4, x)), z, r, rot: R() * 6.28, tex: 8 + Math.floor(R() * 4), t: 0 }); if (decals.length > GFX_CFG.DECALS) decals.shift(); }
  function impact(o, d) {                            // промах: искры и пыль о камень
    const c = []; if (d.y < -0.004) c.push(-o.y / d.y); if (Math.abs(d.x) > 0.01) c.push((Math.sign(d.x) * (o.z < -72 ? 9 : o.z < -53 ? 4.4 : 3.95) - o.x) / d.x); const t = Math.min(...c, 70); if (t > 60) return; const p = tv.copy(d).multiplyScalar(t).add(o), k = Math.min(2.2, 0.7 + t * 0.05);
    puff({ x: p.x, y: p.y + 0.04, z: p.z, vy: 0.5, vx: -d.x * 0.6, vz: 0.4, r: 0.10 * k, gr: 0.7 * k, life: 0.55, tex: 15, c: [0.07, 0.066, 0.062], a: 0.5 }); puff({ x: p.x, y: p.y + 0.02, z: p.z + 0.02, r: 0.12 * k, gr: 0.5, life: 0.16, tex: 1, c: [2.4, 1.3, 0.42], add: 1, inA: 0 }); for (let i = 0; i < 5; i++) puff({ x: p.x, y: p.y + 0.03, z: p.z, vx: (R() - 0.5) * 3.4, vy: 1 + R() * 2.6, vz: (R() - 0.2) * 2.6, r: 0.012 * k, life: 0.25 + R() * 0.4, tex: 14, c: [9, 4.4, 1.2], add: 1, grav: 7, inA: 0 });
  }
  // tone: 0 огонь, 1 зелье (фиолетовый), 2 золотая искра
  function boom(x, y, z, k = 1, tone = 0) {
    const b = g.booms.reduce((a, q) => (q.t > a.t ? q : a)); b.t = 0; b.b.a.iP.set([x, 0.0, z, 4.9 * k]); b.b.a.iR.set([1.0, 1, R() * 9, R() < 0.5 ? -1 : 1]); b.b.up(); b.o.visible = true; b.m.uniforms.uTone.value = tone; U.uBoomP.value.set(x, 1.3, z); g.boomI = 58 * k; g.boomC = [[1, 0.45, 0.14], [0.80, 0.18, 1], [1, 0.66, 0.24]][tone]; g.view.shake = Math.min(1, g.view.shake + 0.75 * Math.min(1, k * 1.2) / (1 + Math.abs(z + g.view.s) * 0.05)); const sc = [[10, 3.6, 0.8], [6, 1.2, 9], [11, 6, 1.8]][tone];
    ringFx(tw.set(x, 0.9, z), 3.4 * k, sc.map((q) => q * 0.22), 0.5);
    for (let i = 0; i < 14; i++) puff({ x: x + (R() - 0.5), y: 0.5 + R() * 1.2, z: z + (R() - 0.5), vx: (R() - 0.5) * 3.2, vy: 1.2 + R() * 2.2, vz: (R() - 0.5) * 3.2, r: (0.50 + R() * 0.5) * k, gr: 1.4, life: 1.4 + R() * 1.4, tex: 0, c: tone === 1 ? [0.036, 0.020, 0.046] : [0.030, 0.027, 0.026], a: 0.55, drag: 1.6, inA: 0.12 });
    for (let i = 0; i < 38; i++) { const a = R() * 6.28, s = 2.5 + R() * 7; puff({ x, y: 0.7, z, vx: Math.cos(a) * s, vy: 2 + R() * 6, vz: Math.sin(a) * s, r: 0.016 + R() * 0.026, life: 0.6 + R() * 1.1, tex: 14, c: R() < 0.25 ? [11, 7, 3] : sc, add: 1, grav: 7, drag: 0.7, inA: 0 }); }
    if (tone === 1) for (let i = 0; i < 9; i++) { const a = R() * 6.28, s = 2 + R() * 4; puff({ x, y: 0.7, z, vx: Math.cos(a) * s, vy: 3 + R() * 4, vz: Math.sin(a) * s, r: 0.05 + R() * 0.06, life: 1.1, tex: 5, c: [0.03, 0.026, 0.026], a: 1, grav: 9.5, w: 9, inA: 0 }); } decals.push({ x, z, r: 1.7 * Math.min(1, k * 1.2), rot: 0, tex: 12, t: 0, black: 0.75 });
  }
  g.boom = boom;
  // События ядра → картинка
  function events(W, ev) {
    const cv = g.view;
    for (const e of ev) {
      const v = e.id ? zv.get(e.id) : null;
      if (e.k === 'spawn') { const z = W.z.find((q) => q.id === e.id); if (z && !zv.has(z.id)) addZ(z); }
      else if (e.k === 'hit' && v) {
        const p = e.p ? new V3(e.p[0], e.p[1], -e.p[2]) : null, d = e.d ? new V3(e.d[0], e.d[1], -e.d[2]) : new V3(0, 0, -1); v.hit = 1; const s = p ? Math.sign(p.x - v.pos.x) || 1 : 1; v.pose.punch(s * 0.09 * (e.part === 'torso' ? 1.5 : 0.7), (e.part === 'head' ? 0.10 : 0.06) * -1.2, e.part === 'head');
        if (p) { if (e.armor) { for (let i = 0; i < 6; i++) puff({ x: p.x, y: p.y, z: p.z + 0.1, vx: (R() - 0.5) * 5, vy: R() * 3.5, vz: 1 + R() * 3, r: 0.018, life: 0.25, tex: 14, c: [10, 6, 2.6], add: 1, grav: 8, inA: 0 }); puff({ x: p.x, y: p.y, z: p.z + 0.1, r: 0.12, gr: 0.6, life: 0.09, tex: 13, c: [6, 4, 2], add: 1, inA: 0 }); } else { sparks(p, d, e.part === 'head' ? 8 : 5, 0.62, e.part === 'head' ? 1.3 : 1); wound(v, p, e.part === 'head' ? 0.050 : 0.058); if (v.lk.skin === 'golem' || v.lk.skin === 'gargoyle') for (let i = 0; i < 2; i++) puff({ x: p.x, y: p.y, z: p.z + 0.05, vx: (R() - 0.5) * 3, vy: 1 + R() * 2, vz: 1 + R() * 2, r: 0.016 + R() * 0.018, life: 0.7, tex: 5, c: [0.06, 0.056, 0.05], a: 1, grav: 9, w: 9, inA: 0 }); } }
      } else if (e.k === 'kill' && v) { v.kill = e; const h = fromRest(v, 'Head', v.ch.eye); if (e.head && !e.blast) { sparks(h, new V3(0, 0, -1), 20, 0.45, 1.8); ringFx(h, 1.0, [1.2, 2.6, 1.3], 0.32); puff({ x: h.x, y: h.y, z: h.z + 0.1, r: 0.35, gr: 1.2, life: 0.22, tex: 6, c: [2.4, 3.4, 1.6], add: 1, inA: 0 }); } if (z0(v)) sparks(h, new V3(0, 0, -1), 40, 0.4, 2.4); }
      else if (e.k === 'helmet' && v && v.helmet) { const h = fromRest(v, 'Head', v.ch.eye); knock(v); sparks(h, new V3(0, 0, -1), 10, 0.3, 1.4); ringFx(h, 0.7, [2.4, 1.6, 0.7], 0.25); }
      else if (e.k === 'shot') { const o = g.muzzleW ? g.muzzleW() : cam.position.clone(); let i = 0; for (const h of e.hits) { const d = new V3(h.d[0], h.d[1], -h.d[2]); if (!h.p) impact(cam.position, d); if (i++ < 9 && (e.gun !== 'storm' || R() < 0.75)) { const far = h.t || 45, q = d.clone().multiplyScalar(far).add(cam.position).sub(o), l = q.length(); q.normalize(); g.tracer(o, q, l, Math.min(7, far * 0.5), e.gun); } } }
      else if (e.k === 'boom') boom(e.x, e.y, -e.s, Math.max(0.42, (e.r || 3.7) / 3.7), e.src === 'pot' ? 1 : e.src === 'burner' ? 0 : 2); else if (e.k === 'rico') { const a = new V3(e.a[0], e.a[1], -e.a[2]), b = new V3(e.b[0], e.b[1], -e.b[2]).sub(a), l = b.length(); b.normalize(); g.tracer(a, b, l, l * 0.8, 'mirror'); ringFx(a, 0.4, [1.6, 2.2, 3], 0.2); }
      else if (e.k === 'arc') { for (let i = 0; i + 1 < e.pts.length; i++) { const a = new V3(e.pts[i][0], e.pts[i][1], -e.pts[i][2]), b = new V3(e.pts[i + 1][0], e.pts[i + 1][1], -e.pts[i + 1][2]); for (let q = 0; q < 2; q++) { let o = a; const n = 5; for (let j = 1; j <= n; j++) { const m = a.clone().lerp(b, j / n); if (j < n) m.add(new V3((R() - 0.5) * 0.42, (R() - 0.5) * 0.42, (R() - 0.5) * 0.3)); puff({ sg: [o, m], x: o.x, y: o.y, z: o.z, r: q ? 0.012 : 0.026, life: 0.12 + R() * 0.10, tex: 7, c: q ? [6, 9, 14] : [2.4, 4.6, 9], a: 1, add: 1, inA: 0 }); o = m; } } puff({ x: b.x, y: b.y, z: b.z, r: 0.34, life: 0.16, tex: 1, c: [2, 4, 8], add: 2, inA: 0 }); } U.uBoomP.value.set(e.pts[1][0], 1.6, -e.pts[1][2]); } else if (e.k === 'clang') { const p = e.p; for (let i = 0; i < 7; i++) puff({ x: p[0], y: p[1], z: -p[2] + 0.05, vx: (R() - 0.5) * 5, vy: R() * 4, vz: R() * 3, r: 0.018, life: 0.3, tex: 14, c: [10, 5, 1.6], add: 1, grav: 9, inA: 0 }); }
      else if (e.k === 'land' && v) { puff({ x: v.pos.x, y: 0.15, z: v.pos.z, r: 0.5, gr: 1.2, life: 0.7, tex: 15, c: [0.07, 0.068, 0.066], a: 0.5 }); cv.shake = Math.min(1, cv.shake + 0.08); }
      else if (e.k === 'chip' || e.k === 'junkbreak') { const p = e.p, big = e.k !== 'chip'; for (let i = 0; i < (big ? 34 : 6); i++) puff({ x: p[0], y: p[1], z: -p[2], vx: (R() - 0.5) * 7, vy: R() * 4 - 0.5, vz: (R() - 0.5) * 7, r: 0.012 + R() * 0.022, life: 0.6 + R() * 0.5, tex: 14, c: R() < 0.7 ? [0.6, 9, 3.6] : [11, 6, 2], add: 1, grav: 5, inA: 0 }); if (big) { ringFx(tw.set(p[0], p[1], -p[2]), 2.2, [0.5, 4, 1.7], 0.4); U.uBoomP.value.set(p[0], p[1], -p[2]); g.boomI = 22; g.boomC = [0.12, 1, 0.45]; } }
      else if (e.k === 'hurt') { g.hurt = 1; cv.shake = Math.min(1, cv.shake + 0.6); cv.kr = (e.x || 0) > 0 ? -1 : 1; } else if (e.k === 'junkhit') { cv.shake = 1; } else if (e.k === 'shield') { g.wardT = 1; ringFx(tw.set(0, 1.2, -W.base - 1.6), 2.6, [1.4, 2.2, 3.4], 0.5); }
      else if (e.k === 'legs' && v) { const p = toW(v, v.pose.at('LeftLeg')); sparks(p, new V3(0, 0, -1), 14, 0.5, 1.3); }
      else if (e.k === 'throw' && v) { const p = toW(v, v.pose.at('RightHand')); ringFx(p, 0.9, [0.4, 3, 1.3], 0.3); }
      else if (e.k === 'bossdown') cv.shake = 1;
    }
  }
  const z0 = (v) => v.z.d.boss;
  g.events = events;
  const TRC = { wand: [10, 5.4, 1.7], fan: [10, 6.2, 2.4], storm: [9, 4.6, 1.5], mirror: [4, 6.5, 9] };
  // Заклинание летит: яркая голова, хвост и редкие искры за ней
  g.tracer = (o, d, l, m, gun) => { const c = TRC[gun] || TRC.wand, V = 150; puff({ tr: 1, v: V, x: o.x, y: o.y, z: o.z, vx: d.x * V, vy: d.y * V, vz: d.z * V, len: m, max: l, r: 0.011, life: l / V + 0.02, tex: 7, c, a: 0.85, add: 1, inA: 0 }); puff({ x: o.x, y: o.y, z: o.z, vx: d.x * V, vy: d.y * V, vz: d.z * V, r: 0.055, life: l / V, tex: 1, c: c.map((q) => q * 0.55), add: 1, inA: 0 }); if (gun !== 'storm') for (let i = 0; i < 3; i++) { const t = (0.1 + R() * 0.9) * Math.min(l, 16); puff({ x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t, vx: (R() - 0.5) * 0.5, vy: R() * 0.4 - 0.2, vz: (R() - 0.5) * 0.5, r: 0.007 + t * 0.0006, life: 0.35 + R() * 0.5, tex: 14, c, add: 1, grav: 0.7, inA: 0.2 }); } };

  // ---------- Постобработка ----------
  function buildPost() {
    const mk = (fs, u) => new THREE.RawShaderMaterial({ glslVersion: G3, vertexShader: 'precision highp float;\n' + S.VS_QUAD, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
    g.ps = new THREE.Scene(); g.pc = new THREE.Camera(); g.pq = new THREE.Mesh(full, null); g.pq.frustumCulled = false; g.ps.add(g.pq); const px = () => ({ value: new THREE.Vector2() });
    g.mBright = mk(S.FS_BRIGHT, { tI: { value: null }, uPx: px() }); g.mDown = mk(S.FS_DOWN, { tI: { value: null }, uPx: px() }); g.mUp = mk(S.FS_UP, { tI: { value: null }, uPx: px(), uK: f1(1) }); g.mUp.blending = THREE.CustomBlending; g.mUp.blendSrc = THREE.OneFactor; g.mUp.blendDst = THREE.OneFactor; g.mUp.transparent = true;
    g.mComp = mk(S.FS_COMPOSITE, { tI: { value: null }, tBl: { value: null }, uT: U.uT, uHurt: f1(), uExp: f1(GFX_CFG.EXPOSURE), uLow: f1(), uFade: f1(1), uKick: f1(), uRes: { value: new THREE.Vector2() } }); size(true);
  }
  let W0 = 0, H0 = 0, dpr = 1; const HF = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter };
  function size(force) {
    const r = canvas.parentElement.getBoundingClientRect(), w = Math.max(80, Math.round(r.width)), h = Math.max(120, Math.round(r.height)), d = Math.max(GFX_CFG.DPR_MIN, Math.min(window.devicePixelRatio || 1, GFX_CFG.DPR_MAX) * g.quality); if (!force && w === W0 && h === H0 && Math.abs(d - dpr) < 0.01) return; W0 = w; H0 = h; dpr = d; renderer.setPixelRatio(d); renderer.setSize(w, h, false); const pw = Math.round(w * d), ph = Math.round(h * d);
    for (const t of [g.rt, g.re, ...(g.bl || [])]) if (t) t.dispose(); g.rt = new THREE.WebGLRenderTarget(pw, ph, { ...HF, depthBuffer: true, samples: 4 }); g.re = new THREE.WebGLRenderTarget(Math.round(pw * GFX_CFG.REFL), Math.round(ph * GFX_CFG.REFL), { ...HF, depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); g.bl = []; let a = pw >> 1, b = ph >> 1; for (let i = 0; i < 6; i++) { g.bl.push(new THREE.WebGLRenderTarget(Math.max(2, a), Math.max(2, b), HF)); a >>= 1; b >>= 1; }
    for (const c of [cam, reCam]) { c.aspect = w / h; c.updateProjectionMatrix(); } if (g.reU) g.reU.tRe.value = g.re.texture; if (g.mComp) g.mComp.uniforms.uRes.value.set(pw, ph);
  }
  g.size = size;
  const pass = (m, to) => { g.pq.material = m; renderer.setRenderTarget(to); renderer.render(g.ps, g.pc); };

  // ---------- Кадр ----------
  g.t = 0; let fl = 0, flT = 6, avg = 16, qT = 0; const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function atmosphere(dt) {                          // мерцание огней, дыхание проклятия, молния за витражами
    const t = g.t; U.uT.value = t; U.uFireK.value = 0.92 + 0.13 * Math.sin(t * 9.1) * Math.sin(t * 5.3) + 0.09 * Math.sin(t * 17.7 + Math.sin(t * 3)); U.uNeonK.value = 1 + 0.16 * Math.sin(t * 1.7) + 0.07 * Math.sin(t * 4.3 + 1); U.uLampK.value = 1 + 0.035 * Math.sin(t * 7.1) * Math.sin(t * 3.3) + 0.02 * Math.sin(t * 19); const c = g.cond || {}, ck = Math.min(1, dt * 1.6); g.dk = (g.dk || 0) + ((c.dark ? 1 : 0) - (g.dk || 0)) * ck; g.fk = (g.fk || 0) + ((c.fog ? 1 : 0) - (g.fk || 0)) * ck;
    // «Свечи погасли»: свечи задувает одну за другой, остаются месяц и палочка
    const gust = c.dark && g.dk < 0.9 ? 0.55 + 0.45 * Math.sin(t * 31) * Math.sin(t * 13) : 1; U.uLampK.value *= (1 - 0.97 * g.dk) * gust; U.uFireK.value *= 1 - 0.55 * g.dk; U.uSkyK.value = 1 - 0.30 * g.dk; U.uFogK.value = 0.014 * (1 + 2.6 * g.fk);
    const o = smooth(48, 56, g.view.s); g.out = o; U.uFogC.value.set(0.013 + 0.008 * o + 0.012 * g.fk, 0.017 + 0.013 * o + 0.022 * g.fk, 0.027 + 0.022 * o + 0.022 * g.fk); U.uAmbU.value.set(0.016 + 0.006 * o, 0.021 + 0.012 * o, 0.036 + 0.026 * o); g.moteM.uniforms.uSnow.value = o; g.mistM.uniforms.uMist.value = 0.32 + 0.5 * o + 0.6 * g.fk;
    flT -= dt; if (flT < 0) { flT = 10 + R() * 14; fl = 1; g.thunder = 0.7 + R() * 1.6; U.uFlashD.value.set(0.55 + R() * 0.4, 0.62, -0.55).normalize(); if (g.onFlash) g.onFlash(g.thunder); } if (fl > 0) { fl = Math.max(0, fl - dt * 1.9); const k = fl > 0.82 ? 1 : fl > 0.72 ? 0.15 : fl > 0.6 ? 0.85 : fl; U.uFlash.value = k * k * 0.85; } else U.uFlash.value = 0;
    if (g.boomI > 0.05) { g.boomI *= Math.exp(-dt * 7.5); U.uBoomC.value.set(...(g.boomC || [1, 0.45, 0.14])).multiplyScalar(g.boomI); } else U.uBoomC.value.set(0, 0, 0);
  }
  g.flash = () => { flT = 0; };
  function particles(W, dt) {
    // дым и искры над очагами, пузыри над котлами, изумруд над сгустками
    g.em = (g.em || 0) + dt; while (g.em > 0.05) { g.em -= 0.05; const f = g.flames[Math.floor(R() * g.flames.length)], near_ = -f[2] - g.view.s; if (near_ > -3 && near_ < 60) { if (R() < 0.35) puff({ x: f[0], y: f[1] + f[3] * 0.7, z: f[2], vx: 0.08 + R() * 0.12, vy: 0.8 + R() * 0.5, vz: (R() - 0.5) * 0.2, r: 0.25, gr: 0.36, life: 3.0, tex: 0, c: [0.022, 0.020, 0.020], a: 0.26, w: 0.2, inA: 0.25 }); else puff({ x: f[0] + (R() - 0.5) * 0.4, y: f[1] + 0.2 + R() * 0.4, z: f[2], vx: (R() - 0.4) * 0.6, vy: 1.0 + R() * 1.5, vz: (R() - 0.5) * 0.6, r: 0.006 + R() * 0.008, life: 1.2 + R() * 1.4, tex: 14, c: [8, 2.8, 0.55], add: 1, drag: 0.3, sw: 1, inA: 0 }); }
      const pot = W.pots[Math.floor(R() * W.pots.length)]; if (pot && !pot.dead && R() < 0.6) { const a = R() * 6.28, q = Math.sqrt(R()) * 0.2; if (R() < 0.6) puff({ x: pot.x + Math.cos(a) * q, y: 0.80, z: -pot.s + Math.sin(a) * q, vy: 0.35 + R() * 0.5, vx: (R() - 0.5) * 0.15, vz: (R() - 0.5) * 0.15, r: 0.008 + R() * 0.012, life: 0.7 + R() * 0.7, tex: 14, c: [5, 0.9, 8], add: 1, sw: 0.5, inA: 0.1 }); else puff({ x: pot.x, y: 0.86, z: -pot.s, vy: 0.4, vx: (R() - 0.5) * 0.1, r: 0.14, gr: 0.22, life: 1.5, tex: 0, c: [0.085, 0.022, 0.12], a: 0.22, inA: 0.3 }); } }
    for (const j of W.junk) if (!j.dead) for (let i = 0; i < 2; i++) puff({ x: j.x + (R() - 0.5) * 0.2, y: j.y + (R() - 0.5) * 0.2, z: -j.s - 0.1, vx: (R() - 0.5) * 0.6, vy: (R() - 0.3) * 0.8, vz: -0.6 - R(), r: 0.012 + R() * 0.02, life: 0.4 + R() * 0.4, tex: 14, c: [0.5, 8, 3.2], add: 1, sw: 1, inA: 0 });
    // огонь по кадрам: горящие, изумруд под капюшоном и в пустом вороте
    let fn = g.fireN; const fp = (x, y, z, h, w, a, seed, fx) => { if (fn >= g.fireN + 44) return; const i = fn * 4; g.fireI.a.iP.set([x, y, z, h], i); g.fireI.a.iR.set([w, a, seed, fx], i); fn++; }, Z = [...zv.values()].sort((a, b) => a.z.s - b.z.s);
    for (const v of Z.filter((q) => q.burn > 0.08 && q.dis < 0.7).slice(0, 10)) { const p = toW(v, v.pose.at('Spine')), hd = toW(v, v.pose.at('Head')), hgt = Math.max(1.15, hd.y - v.pos.y + 0.75) * (0.55 + 0.45 * v.burn) * (1 - v.dis), o = v.z.look % 13; fp(p.x * 0.6 + hd.x * 0.4, v.pos.y + 0.12, p.z + 0.16, hgt, 0.62, v.burn, o * 1.7, o % 2 ? 1 : -1); }
    for (const v of Z.slice(0, 16)) { const L = v.lk; if (!L.flame || v.helmet || v.dis > 0.4) continue; const e = v.ch.eye, dead = v.z.state === 'dead' ? Math.max(0, 1 - v.dead * 3) : 1; if (!dead) continue; if (L.skin === 'robe') { const p = fromRest(v, 'Head', [0, 1.655, 0.175]); fp(p.x, p.y, p.z, 0.15 * v.scale * dead, 0.80, 1, (L.flame === 'e' ? 100 : 0) + (v.z.look % 23), 1); } else { const p = fromRest(v, 'Neck', [0, 1.55, 0.02]); fp(p.x, p.y, p.z, 0.46 * v.scale * dead, 0.60, 1, 100 + (v.z.look % 23), 1); } }
    g.fireI.ge.instanceCount = fn; g.fireI.up();
    let ln = g.flN; for (const v of Z) if (v.lk.crown && v.dis < 0.25) { const e = v.z.state === 'dead' && v.dead > 0.25; if (e) continue; CROWN[v.lk.skin].forEach((c, i) => { if (ln >= g.flN + 64) return; const p = fromRest(v, 'Head', c); g.flI.a.iP.set([p.x, p.y + 0.01, p.z, -(0.01 + (i * 0.377) % 0.98)], ln * 4); g.flI.a.iS.set([0.95 * v.scale, i * 2.3 + v.z.id], ln * 2); ln++; }); } g.flI.ge.instanceCount = ln; g.flI.up();
    for (const v of zv.values()) if (v.burn > 0.2 && v.dis < 0.5 && R() < dt * 9) { const b = BONES[Math.floor(R() * BONES.length)], p = toW(v, v.pose.at(b)); puff({ x: p.x, y: p.y, z: p.z + 0.08, vy: 1.1 + R(), r: 0.007 + R() * 0.009, life: 0.6 + R() * 0.6, vx: (R() - 0.5) * 0.8, tex: 14, c: [8, 2.6, 0.5], add: 1, sw: 1, inA: 0 }); }
    else if (v.lk.flame === 'e' && v.z.state !== 'dead' && R() < dt * 5) { const p = v.lk.bare ? fromRest(v, 'Neck', [0, 1.62, 0]) : fromRest(v, 'Head', [0, 1.76, 0.22]); puff({ x: p.x, y: p.y, z: p.z, vy: 0.6 + R() * 0.6, vx: (R() - 0.5) * 0.4, vz: -0.2, r: 0.004 + R() * 0.004, life: 0.7 + R() * 0.6, tex: 14, c: [0.25, 3.6, 1.4], add: 1, sw: 1, inA: 0.1 }); }
    const A = g.fx.a; let n = 0; const cx = cam.position, L = [];
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.t += dt; if (p.t >= p.life) { parts.splice(i, 1); continue; } if (p.sg) { L.push(p); p.dz = 0; continue; } if (p.tr) { p.d = (p.d || 0) + p.v * dt; L.push(p); p.dz = 0; continue; } const dr = Math.exp(-p.drag * dt); p.vx *= dr; p.vz *= dr; p.vy = p.vy * dr - p.grav * dt; if (p.sw) { p.vx += Math.sin(p.t * 7 + p.rot * 9) * 2.4 * p.sw * dt; p.vz += Math.cos(p.t * 6 + p.rot * 7) * 2.0 * p.sw * dt; } p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.gr * dt; p.rot += p.w * dt; if (p.grav > 0 && p.y < 0.03) { if (p.vy < -1) { p.vy *= -0.32; p.vx *= 0.5; p.vz *= 0.5; } p.y = 0.03; } p.dz = (p.x - cx.x) ** 2 + (p.y - cx.y) ** 2 + (p.z - cx.z) ** 2; L.push(p); }
    for (const [p, r, c, k] of g.halo) { const f = k === 'fire' ? U.uFireK.value : U.uNeonK.value; if (-p.z < g.view.s - 1) continue; L.push({ x: p.x, y: p.y, z: p.z + 0.25, r, rot: 0, st: 1, tex: 1, c: c.map((q) => q * f * (k === 'neon' ? 0.60 : 0.34)), a: 1, add: 2, t: 1, life: 1e9, inA: 0, dz: (p.x - cx.x) ** 2 + (p.z - cx.z) ** 2 }); }
    for (const j of W.junk) if (!j.dead) L.push({ x: j.x, y: j.y, z: -j.s + 0.2, r: 0.95 + 0.1 * Math.sin(g.t * 23), rot: 0, st: 1, tex: 1, c: [0.07, 0.95, 0.38], a: 1, add: 2, t: 1, life: 1e9, inA: 0, dz: (j.s - g.view.s) ** 2 });
    L.sort((a, b) => b.dz - a.dz);
    for (const p of L) { if (n >= GFX_CFG.FX_MAX) break; const i = n * 4, u = p.t / p.life; let al = p.a * Math.min(1, p.inA ? u / p.inA : 1) * Math.min(1, (1 - u) * 2.2), x = p.x, y = p.y, z = p.z, st = p.st, rot = p.rot, r = p.r * 2; if (!p.add) { const dc = Math.sqrt(p.dz); if (dc < 2.6) { al *= Math.max(0, (dc - 0.6) / 2.0); r *= 0.45 + 0.21 * dc; } } else if (p.tex === 14) r *= 1 + Math.sqrt(p.dz) * 0.035;
      if (p.sg) { tv.copy(p.sg[0]).applyMatrix4(cam.matrixWorldInverse); tw.copy(p.sg[1]).applyMatrix4(cam.matrixWorldInverse); x = (p.sg[0].x + p.sg[1].x) / 2; y = (p.sg[0].y + p.sg[1].y) / 2; z = (p.sg[0].z + p.sg[1].z) / 2; const zm = (tv.z + tw.z) / 2, ax = tw.x / tw.z * zm - tv.x / tv.z * zm, ay = tw.y / tw.z * zm - tv.y / tv.z * zm; rot = Math.atan2(ay, ax); r = Math.max(0.03, Math.hypot(ax, ay) * 1.15); st = Math.min(1, p.r * 7 / r); }
      if (p.tr) { const h = Math.min(p.max, p.d + 1.0), t0 = Math.max(0.3, h - p.len), m = (h + t0) / 2, q = 1 / p.v; tv.set(p.x + p.vx * q * t0, p.y + p.vy * q * t0, p.z + p.vz * q * t0).applyMatrix4(cam.matrixWorldInverse); tw.set(p.x + p.vx * q * h, p.y + p.vy * q * h, p.z + p.vz * q * h).applyMatrix4(cam.matrixWorldInverse); if (h - t0 < 0.3) continue; x = p.x + p.vx * q * m; y = p.y + p.vy * q * m; z = p.z + p.vz * q * m; const zm = (tv.z + tw.z) / 2, ax = tw.x / tw.z * zm - tv.x / tv.z * zm, ay = tw.y / tw.z * zm - tv.y / tv.z * zm; rot = Math.atan2(ay, ax); r = Math.max(0.03, Math.hypot(ax, ay)); st = Math.min(1, (0.08 + 0.0030 * -zm) / r); al = p.a; }
      A.iP[i] = x; A.iP[i + 1] = y; A.iP[i + 2] = z; A.iP[i + 3] = r; A.iR[i] = rot; A.iR[i + 1] = st; A.iR[i + 2] = p.tex; A.iR[i + 3] = p.add; A.iC[i] = p.c[0]; A.iC[i + 1] = p.c[1]; A.iC[i + 2] = p.c[2]; A.iC[i + 3] = al; n++; }
    g.fx.ge.instanceCount = n; g.fx.up();
    // пепел с тлеющими искрами и тени под ногами
    const D = g.dec.a; let m = 0; const put = (x, z, r, rot, st, tex_, c, a) => { const i = m * 4; D.iP[i] = x; D.iP[i + 1] = 0.012; D.iP[i + 2] = z; D.iP[i + 3] = r * 2; D.iR[i] = rot; D.iR[i + 1] = st; D.iR[i + 2] = tex_; D.iC[i] = c[0]; D.iC[i + 1] = c[1]; D.iC[i + 2] = c[2]; D.iC[i + 3] = a; m++; };
    for (const d of decals) { d.t += dt; const e = 5 * Math.exp(-d.t * 0.55); put(d.x, d.z, d.r * Math.min(1, 0.55 + d.t * 1.6), d.rot, 1, d.tex, d.black ? [0, 0, 0] : [e + 0.004, e * 0.42 + 0.003, e * 0.10 + 0.002], d.black || 0.85); }
    for (const v of zv.values()) { if (v.z.state === 'window') continue; const a = 0.72 * (1 - v.dis), k = v.scale; if (!v.lk.glide) for (const b of ['LeftFoot', 'RightFoot']) { const p = toW(v, v.pose.at(b)); put(p.x, p.z, (v.lk.fat ? 0.42 : 0.24) * k, 0, 1, 12, [0, 0, 0], a * Math.max(0, 1 - p.y * 1.6)); } const p = toW(v, v.pose.at('Spine')); put(p.x, p.z, (v.lk.fat ? 0.95 : 0.66) * k, 0, 1, 12, [0, 0, 0], a * 0.8); }
    g.dec.ge.instanceCount = m; g.dec.up();
    for (const b of g.booms) if (b.t < 1.1) { b.t += dt; b.m.uniforms.uBoomA.value = Math.min(1, b.t / 0.95); b.o.visible = b.t < 0.95; }
    for (const q of g.gibs) if (q.on) { q.t += dt; q.v.y -= 9.8 * dt; q.o.position.addScaledVector(q.v, dt); q.o.rotation.x += q.w.x * dt; q.o.rotation.z += q.w.z * dt; if (q.o.position.y < 0.10 && q.v.y < 0) { if (q.v.y < -1.2 && g.onClank) g.onClank(q.v.y); q.v.y *= -0.35; q.v.x *= 0.6; q.v.z *= 0.6; q.w.multiplyScalar(0.5); q.o.position.y = 0.10; } if (q.t > 6) { q.on = false; q.o.visible = false; } }
  }
  function lobes() { const c = cam.position, E = []; for (const l of g.lights) { tv.copy(l.p).sub(c); tv.y -= 0.1; const d = tv.length(); if (d > 34 && l.k === 'lamp') continue; const f = l.k === 'fire' ? U.uFireK.value : l.k === 'neon' ? U.uNeonK.value : U.uLampK.value; E.push([tv.clone().divideScalar(d), l, l.w * f / (d * d + 5) * (l.k === 'neon' ? 2 : 1)]); } E.sort((a, b) => b[2] - a[2]); const F = E.filter((e) => e[1].k === 'fire').slice(0, 1), N = E.filter((e) => e[1].k !== 'fire').slice(0, 4), A = [...F, ...N]; for (let i = 0; i < 5; i++) { const e = A[i]; if (!e) { U.uEvC.value[i].set(0, 0, 0); continue; } U.uEvD.value[i].set(e[0].x, e[0].y, e[0].z, 0); U.uEvC.value[i].set(...e[1].c).multiplyScalar(Math.min(1.4, 0.10 + e[2] * 1.5)); } U.uEvD.value[5].set(0.466, 0.752, -0.466, 0); U.uEvC.value[5].set(0.20, 0.27, 0.40).multiplyScalar(U.uSkyK.value * (0.6 + 0.4 * (g.out || 0))); }
  function props(W, dt) {
    g.potM.forEach((o, i) => { const b = W.pots[i]; o.visible = !!b && !b.dead; if (b) { o.position.set(b.x, b.fuse ? Math.abs(Math.sin(g.t * 60)) * 0.02 : 0, -b.s); o.rotation.y = i * 1.9; pick(o.position, o.material.uniforms); const k = (b.fuse ? 4 : 1) * (0.85 + 0.25 * Math.sin(g.t * 3 + i * 2)); o.children[0].material.uniforms.uEmis.value.set(0.75 * k, 0.10 * k, 1.35 * k); } });
    g.orbM.forEach((o, i) => { const j = W.junk[i]; o.visible = !!j && !j.dead; if (j) { o.position.set(j.x, j.y, -j.s); o.rotation.set(j.t * 7, j.t * 5, 0); o.scale.setScalar(1.25 + 0.18 * Math.sin(j.t * 31)); pick(o.position, o.material.uniforms); if (g.boomI < 9 || !g.boomI) { U.uBoomP.value.copy(o.position); g.boomI = 9; g.boomC = [0.10, 1, 0.42]; } } });
    for (const q of g.gibs) if (q.on) pick(q.o.position, q.o.material.uniforms);
    g.thorn.visible = !!(W.run && W.run.cards.thorns); if (g.thorn.visible) { g.thorn.position.set(0, 0, -W.base - 2.35); for (const m of g.thornM) pick(g.thorn.position, m.uniforms); }
    // круг: горит ярче, когда рядом чудовище; оберег красит его в холодный свет
    const cl = W.z.reduce((a, z) => (z.state === 'dead' ? a : Math.min(a, z.s - W.base)), 99), on = smooth(8, 2, cl) * 0.42 + (W.shield ? 0.45 : 0.16), u = g.rune.material.uniforms; g.wardT = Math.max(0, (g.wardT || 0) - dt * 1.2); u.uOn.value += (on + g.wardT * 3 - u.uOn.value) * Math.min(1, dt * 5); g.wc = (g.wc || 0) + ((W.shield ? 1 : 0) - (g.wc || 0)) * Math.min(1, dt * 3); u.uRc.value.set(1 - 0.55 * g.wc, 0.60 + 0.12 * g.wc, 0.20 + 0.85 * g.wc); g.rune.position.set(0, 0.008, -W.base - 2.7); g.rune.scale.set(4.4, 4.4, 1); g.rune.rotation.z = g.t * 0.06;
    if (g.view.s > 20) { g.sphere.visible = true; pick(g.sphere.position, g.sphereM.uniforms); const t = g.t; g.rings[0].rotation.set(0.3 + t * 0.11, t * 0.07, 0.4); g.rings[1].rotation.set(1.2 - t * 0.13, 0.5, t * 0.09); g.rings[2].rotation.set(t * 0.17, 1.1 + t * 0.1, 0.2); g.rings[3].rotation.set(0.7, -t * 0.22, 1.3 + t * 0.12); } else g.sphere.visible = false;
  }

  g.frame = (W, dt, ev) => {
    if (!g.mComp) return; const t0 = performance.now(); size(); g.t += dt; const v = g.view; v.shake = Math.max(0, v.shake - dt * 2.4); g.hurt = Math.max(0, g.hurt - dt * 1.5); atmosphere(dt);
    const sh = v.shake * v.shake, sx = Math.sin(g.t * 61) * sh, sy = Math.sin(g.t * 53 + 2) * sh; cam.fov = v.fov; cam.position.set(v.x + sx * 0.06, v.y + sy * 0.06, -v.s); cam.rotation.set(v.pitch + sy * 0.022, -v.yaw + sx * 0.022, (v.roll || 0) + Math.sin(g.t * 47) * sh * 0.03 + (v.kr || 0) * g.hurt * g.hurt * 0.09); if (g.cine) g.cine(cam); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); U.uCam.value.copy(cam.position);
    if (ev && ev.length) events(W, ev); stepZ(W, dt); pick(tv.set(v.x, 1.3, -v.s - 1.2).clone(), near); lobes(); props(W, dt);
    for (const o of g.pieces || (g.pieces = scene.children.filter((q) => q.name && q.geometry.boundingBox === null ? (q.geometry.computeBoundingBox(), true) : !!q.name))) o.visible = -o.geometry.boundingBox.min.z > v.s - 2.5;   // залы за спиной не рисуем
    if (g.gun) g.gun.frame(W, dt, ev || []); particles(W, dt);
    const C2 = new THREE.Matrix3().setFromMatrix4(cam.matrixWorld), th = Math.tan(cam.fov * Math.PI / 360); renderer.info.reset();
    // отражение: камера под полом смотрит вверх
    const su = g.skyM.uniforms, fw = tv.set(0, 0, -1).applyQuaternion(cam.quaternion).clone(), up = tw.set(0, 1, 0).applyQuaternion(cam.quaternion).clone(); fw.y *= -1; up.y *= -1; reCam.fov = cam.fov; reCam.position.set(cam.position.x, -cam.position.y, cam.position.z); reCam.up.copy(up).multiplyScalar(-1); reCam.lookAt(reCam.position.x + fw.x, reCam.position.y + fw.y, reCam.position.z + fw.z); reCam.updateProjectionMatrix(); reCam.updateMatrixWorld(true); g.reU.uReM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(reCam.projectionMatrix).multiply(reCam.matrixWorldInverse);
    if (!g.noRefl) { su.uC2W.value.setFromMatrix4(reCam.matrixWorld); su.uTan.value.set(th * cam.aspect, th); U.uCam.value.copy(reCam.position); g.reU.tRe.value = null; renderer.setRenderTarget(g.re); renderer.clear(); renderer.render(scene, reCam); g.reU.tRe.value = g.re.texture; U.uCam.value.copy(cam.position); }
    su.uC2W.value.copy(C2); su.uTan.value.set(th * cam.aspect, th); renderer.setRenderTarget(g.rt); renderer.clear(); renderer.render(scene, cam);
    const B = g.bl, set = (m, t, k) => { m.uniforms.tI.value = t.texture; m.uniforms.uPx.value.set(k / t.width, k / t.height); return m; }; pass(set(g.mBright, g.rt, 1), B[0]); for (let i = 1; i < B.length; i++) pass(set(g.mDown, B[i - 1], 1), B[i]); renderer.autoClear = false; for (let i = B.length - 1; i > 0; i--) { g.mUp.uniforms.uK.value = 0.80; pass(set(g.mUp, B[i], 1), B[i - 1]); }
    const c = g.mComp.uniforms; c.tI.value = g.rt.texture; c.tBl.value = B[0].texture; c.uHurt.value = g.hurt; c.uLow.value = g.low; c.uFade.value = g.fade; c.uKick.value = W.kick || 0; pass(g.mComp, null); g.stats.calls = renderer.info.render.calls; g.stats.tris = renderer.info.render.triangles; g.stats.cpu = performance.now() - t0; g.stats.dpr = dpr;
  };
  // Прогон без отрисовки: для drive() в скрытой вкладке
  g.sim = (W, dt, ev) => { g.t += dt; g.fade = Math.max(0, g.fade - dt * 1.1); const v = g.view; v.shake = Math.max(0, v.shake - dt * 2.4); g.hurt = Math.max(0, g.hurt - dt * 1.5); atmosphere(dt); cam.position.set(v.x, v.y, -v.s); cam.rotation.set(v.pitch, -v.yaw, v.roll || 0); cam.updateMatrixWorld(true); U.uCam.value.copy(cam.position); if (ev && ev.length) events(W, ev); stepZ(W, dt); props(W, dt); if (g.gun) g.gun.frame(W, dt, ev || []); particles(W, dt); };
  // Подстройка качества по частоте кадров: сначала масштаб пикселей, затем отражение
  g.adapt = (ms) => { if (ms > 120) return; avg += (ms - avg) * 0.04; qT += ms; g.stats.ms = avg; if (qT < 1600) return; qT = 0; if (avg > 21 && g.quality > 0.5) g.quality = Math.max(0.5, g.quality - 0.12); else if (avg < 15.5 && g.quality < 1 && !g.lockQ) { g.quality = Math.min(1, g.quality + 0.06); if (g.quality > 0.95) g.lockQ = true; } };
  g.reset = () => { for (const v of [...zv.values()]) dropZ(v); gone.clear(); parts.length = 0; decals.length = 0; g.gibs.forEach((q) => { q.on = false; q.o.visible = false; }); };
  g.load = load; g.toW = toW; g.pick = pick; g.R = R; g.f1 = f1; g.v3 = v3; return g;
}
