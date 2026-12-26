'use strict';
// ---------------------------------------------------------------------------
// Живой герой в меню: один холст WebGL2, который переезжает из экрана в экран. Рисунок прежний (assets/ui/hero_*, seat_*, on_*), плюс две позы: read_* (читает) и rub_* (трёт лоб). Героев двое (save.who): у девочки те же листы с приставкой g_ и стоят точка в точку (tools/girl_cut.py), поэтому кукла одна; своё у неё — волосы до плеч и две косы.
// Экран ставит место: <div class="hero" data-act="home"> — холст сам находит его в #ui и играет занятие. Нет места — кадров нет вовсе, счёт стоит.
// Берёт из home.js: wornIn(), pic(), HCOL, UI, stillHero(); из ядра mulberry32. Отдаёт HERO: ok, act(жест, данные), look(селектор), drive(сек), stat(), freeze(да).
// Как гнётся: сетка поверх склеенного рисунка; у каждой вершины веса по областям (OPS), области крутятся от кончиков к корню. Волосы, шарф, полы и вещи догоняют тело пружинами.
// ---------------------------------------------------------------------------
const HERO_CFG = {
  DPR: 2,                  // плотность холста не выше
  GRID: [30, 54],          // клеток сетки по ширине и высоте рисунка
  GLIDE: 0.34,             // с — переезд между экранами
  MELT: 0.17,              // с — смена рисунка (стоит → читает → сидит)
  JUMP: 92,                // высота прыжка победы, в единицах рисунка (герой — 1000)
  BLINK: [1.9, 4.6],       // с между морганиями
  CALM: 0.12,              // доля движения при «меньше движения» в системе
};
const HERO = (() => {
  const C = HERO_CFG, RAD = Math.PI / 180, cl = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), sm = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); }, bell = (x, y, cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2) - ((y - cy) / ry) ** 2), hill = (u) => Math.sin(Math.PI * cl(u));
  const calmQ = matchMedia('(prefers-reduced-motion: reduce)'); let rnd = null; const R = (a, b) => a + (rnd || (rnd = mulberry32(20261226)))() * (b - a);

  // ---------- Рисунки и их области ----------
  // ops — от кончиков к корню: [имя, ось x, ось y, вес(x, y)]. Координаты — точки самого рисунка. S — во сколько раз рисунок мельче стоячего
  // Косы девочки: [ось, где кончаются, левый и правый край] — качаются от шеи, как хвосты шарфа. LOCK — откуда и докуда сходят на нет волосы: у мальчика они кончаются над плечом, у девочки ниже
  const BRAID = { stand: [[270, 345, 545, 505, 226, 330], [388, 345, 545, 505, 344, 436]], read: [], seat: [[160, 178, 292, 268, 138, 184], [210, 178, 292, 268, 190, 230]], rub: [] }, LOCK = { stand: [430, 330], read: [212, 150], seat: [232, 176], rub: [236, 184] };
  const HEM = { rags: [470, 640, 700, 760, 0.55], pupil: [570, 830, 868, 884, 1], shadow: [560, 800, 850, 885, 1.5], ember: [570, 810, 846, 862, 1], silver: [570, 810, 838, 856, 1] };   // полы: откуда гнутся, где уже вовсю, где кончаются; сила
  const KIT = {
    stand: { W: 544, H: 1000, S: 1, pad: [190, 250, 190, 34], art: 'hero_', head: [315, 235], foot: [300, 985], cut: [175, 185],
      ops: (r) => { const h = HEM[r]; return [
        ['hair', 312, 220, (x, y) => (y < 335 ? sm(78, 138, Math.hypot(x - 312, (y - 215) * 1.05)) * (1 - bell(x, y, 325, 275, 60, 50)) : 0)],
        ['turn', 325, 262, (x, y) => bell(x, y, 325, 268, 74, 58)],
        ['back', 312, 220, (x, y) => (y < 335 ? sm(70, 140, Math.hypot(x - 325, y - 250)) : 0)],
        ['head', 322, 340, (x, y) => sm(356, 322, y)],
        ['wrist', 84, 452, (x, y) => (x < 170 ? sm(462, 428, y + (x - 80) * 0.35) : 0)],
        ['fore', 122, 492, (x, y) => (y < 545 ? sm(150, 96, x) : 0)],
        ['arm', 262, 412, (x, y) => sm(276, 205, x) * sm(640, 560, y) * sm(300, 345, y)],
        ['handL', 448, 572, (x, y) => (x > 405 ? sm(560, 600, y) * sm(405, 432, x) * sm(730, 700, y) : 0)],
        ['armL', 392, 418, (x, y) => sm(392, 440, x + (y - 560) * 0.06) * sm(400, 500, y) * sm(740, 700, y)],
        ...(r === 'pupil' ? [['tailA', 292, 450, (x, y) => sm(455, 600, y) * sm(660, 636, y) * sm(246, 266, x) * sm(330, 312, x)], ['tailB', 384, 450, (x, y) => sm(455, 590, y) * sm(640, 616, y) * sm(352, 366, x) * sm(424, 408, x)]] : r === 'rags' ? [['tailA', 355, 535, (x, y) => sm(540, 610, y) * sm(665, 640, y) * bell(x, 0, 355, 0, 26, 1)]] : []),
        ['hem', 318, h[0], (x, y) => sm(h[0], h[1], y) * sm(h[3], h[2], y) * sm(26, 104, Math.abs(x - 318)) * h[4]],
        ['chest', 322, 560, (x, y) => sm(660, 440, y) * (1 - 0.25 * sm(420, 300, y))],
        ['lean', 316, 660, (x, y) => sm(760, 520, y)],
        ['body', 312, 900, (x, y) => sm(896, 730, y)]]; },
      eyes: { l: [294, 257, 20, 15], r: [361, 253, 15.5, 15], rot: 0, il: [299, 256, 11.5], ir: [356, 252.5, 10.5], g: [6.5, 4.5] }, brow: [[318, 240], [282, 231], [348, 238], [372, 223], 13], mouth: [334.5, 290.5, 23, 7.5, 0],
      items: { wand: [73, 295, 239, -36, 'back', 58, 398], book: [506, 705, 185, 10, 'back', 466, 640], hat: [302, 100, 315, -2, 'front', 302, 160], hat_iron: [302, 128, 326, -2, 'front', 302, 160], amulet: [313, 415, 114, 0, 'front', 313, 372], satchel: [180, 640, 196, 0, 'front', 196, 560] }, strap: 'M393 315Q332 470 191 590' },
    read: { W: 300, H: 568, S: 0.6, pad: [40, 130, 44, 16], art: 'read_', head: [148, 85], foot: [150, 562], cut: [52, 58],
      ops: (r) => { const q = { rags: [300, 390, 410, 440, 0.6], pupil: [350, 470, 494, 504, 1], shadow: [350, 460, 492, 512, 1.5], ember: [350, 465, 490, 500, 1], silver: [350, 465, 490, 500, 1] }[r]; return [
        ['hair', 146, 78, (x, y) => (y < 160 ? sm(48, 82, Math.hypot(x - 146, y - 78)) * (1 - bell(x, y, 156, 125, 36, 32)) : 0)],
        ['turn', 156, 122, (x, y) => bell(x, y, 156, 124, 44, 34)],
        ['back', 146, 78, (x, y) => (y < 160 ? sm(42, 84, Math.hypot(x - 152, y - 100)) : 0)],
        ['head', 147, 168, (x, y) => sm(178, 158, y)],
        ['bookY', 150, 290, (x, y) => sm(196, 222, y) * sm(372, 336, y)],
        ...(r === 'pupil' ? [['tailA', 112, 300, (x, y) => sm(318, 376, y) * sm(400, 386, y) * sm(78, 90, x) * sm(142, 132, x)], ['tailB', 186, 300, (x, y) => sm(318, 370, y) * sm(394, 380, y) * sm(156, 166, x) * sm(212, 204, x)]] : []),
        ['hem', 148, q[0], (x, y) => sm(q[0], q[1], y) * sm(q[3], q[2], y) * sm(16, 62, Math.abs(x - 148)) * q[4]],
        ['chest', 148, 320, (x, y) => sm(380, 240, y)],
        ['lean', 148, 390, (x, y) => sm(440, 300, y)],
        ['body', 148, 512, (x, y) => sm(512, 410, y)]]; },
      eyes: { l: [136, 119.5, 12.5, 7], r: [177, 119.5, 10.5, 7], rot: 0, il: [0, 0, 0], ir: [0, 0, 0], g: [0, 0] }, brow: [[153, 107], [127, 101], [171, 108], [190, 103], 8], mouth: [156, 141, 15, 6, -0.06],
      items: { wand: [262, 172, 112, 172, 'front', 262, 230], hat: [146, 7, 190, -2, 'front', 146, 45], hat_iron: [146, 24, 197, -2, 'front', 146, 45], amulet: [148, 196, 62, 0, 'front', 148, 180], satchel: [222, 376, 104, 0, 'front', 214, 325] }, strap: 'M98 180Q108 200 126 216' },
    seat: { W: 322, H: 500, S: 0.62, pad: [40, 40, 40, 10], art: 'seat_', head: [152, 112], foot: [165, 488],
      ops: () => [
        ['smoke', 150, 95, (x, y) => sm(96, 30, y)],
        ['hair', 150, 112, (x, y) => (y < 180 ? sm(52, 88, Math.hypot(x - 150, y - 112)) * (1 - bell(x, y, 175, 145, 38, 32)) : 0)],
        ['turn', 174, 146, (x, y) => bell(x, y, 174, 146, 44, 34)],
        ['head', 166, 188, (x, y) => sm(200, 174, y)],
        ['handR', 128, 288, (x, y) => sm(292, 326, y) * sm(372, 356, y) * bell(x, 0, 146, 0, 24, 1)],
        ['handL', 222, 288, (x, y) => sm(292, 326, y) * sm(372, 356, y) * bell(x, 0, 208, 0, 24, 1)],
        ['hem', 165, 290, (x, y) => sm(290, 340, y) * sm(402, 372, y) * sm(92, 142, Math.abs(x - 165))],
        ['chest', 165, 285, (x, y) => sm(292, 205, y)],
        ['lean', 165, 300, (x, y) => sm(318, 225, y)]],
      eyes: { l: [159, 144.5, 11.5, 7], r: [193, 134.5, 10.5, 7], rot: -16 * RAD, il: [161.5, 144, 6.2], ir: [191, 134.5, 5.6], g: [3, 1.6] }, brow: [[160, 127], [142, 136], [181, 118], [203, 117], 8], mouth: [185, 162, 15, 4.5, -16 * RAD], items: {} },
    rub: { W: 322, H: 500, S: 0.62, pad: [40, 40, 40, 10], art: 'rub_', head: [112, 118], foot: [165, 488],
      ops: () => [
        ['hair', 112, 120, (x, y) => (y < 190 && x > 20 ? sm(54, 90, Math.hypot(x - 112, y - 118)) * (1 - bell(x, y, 122, 160, 44, 38)) * (1 - bell(x, y, 70, 160, 26, 50)) : 0)],
        ['palm', 72, 250, (x, y) => bell(x, y, 74, 148, 26, 30)],
        ['head', 140, 212, (x, y) => sm(224, 192, y) * (x < 98 ? sm(236, 150, y) : 1)],
        ['handL', 222, 288, (x, y) => sm(296, 330, y) * sm(374, 358, y) * bell(x, 0, 184, 0, 26, 1)],
        ['hem', 165, 290, (x, y) => sm(290, 340, y) * sm(402, 372, y) * sm(92, 142, Math.abs(x - 165))],
        ['chest', 165, 285, (x, y) => sm(292, 205, y)],
        ['lean', 165, 300, (x, y) => sm(318, 225, y)]],
      eyes: null, brow: null, mouth: null, items: {} },
  };
  // Кончик палочки на её картинке, цвет огонька, ровный он или искрит через раз
  const TIP = { wand_stick: [240, 22, [1, 0.62, 0.25], 0.6, 1], wand_ash: [278, 32, [1, 0.8, 0.36], 1, 0], wand_thorn: [250, 32, [1, 0.24, 0.3], 0.95, 0], wand_willow: [286, 33, [0.45, 1, 0.8], 0.8, 0], wand_star: [254, 42, [1, 0.84, 0.36], 1.15, 0] };
  const ACT = { home: 'stand', gear: 'stand', map: 'stand', house: 'stand', calm: 'stand', win: 'stand', less: 'read', over: 'seat' };

  // ---------- Холст и шейдеры ----------
  const cv = document.createElement('canvas'); cv.className = 'live'; cv.setAttribute('aria-hidden', 'true'); let gl = null, P1, P2, fxBuf, ok = false; const IMG = new Map(), TEX = new Map(), MESH = new Map(), fx = new Float32Array(9 * 6 * 160);
  const VS = `#version 300 es
in vec2 p; in vec2 t; uniform vec4 A; uniform vec2 T; out vec2 v; void main() { v = t * T; gl_Position = vec4(p * A.xy + A.zw, 0., 1.); }`;
  const FS = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D M; uniform vec2 T; uniform float a, flash; uniform bool face;
uniform vec4 L, Q; uniform vec2 rot, gaze; uniform vec3 IL, IR; uniform float lid, joy, S, open_, smile; uniform vec2 brow; uniform vec4 B1, B2; uniform float Bs; uniform vec4 Mo; uniform vec2 Mr;
vec4 tx(vec2 p) { return texture(M, p / T); }
float gs(vec2 p, vec2 c, float s) { vec2 d = (p - c) / s; return exp(-dot(d, d)); }
void eye(inout vec4 c, vec4 E, vec3 I) {
  vec2 d = v - E.xy, e = vec2(d.x * rot.x + d.y * rot.y, d.y * rot.x - d.x * rot.y) / E.zw; float r = length(e); if (r > 1.35) return;
  if (I.z > 0. && r < 1.) {                                              // зрачок едет за взглядом, белок под ним дорисован
    float in_ = 1. - smoothstep(.80, .95, r); vec2 q = v - gaze; float was = 1. - smoothstep(I.z * .98, I.z * 1.16, distance(v, I.xy)), is = 1. - smoothstep(I.z * .90, I.z * 1.02, distance(q, I.xy));
    vec3 w = vec3(.93, .89, .87) * (1. - .22 * smoothstep(.1, -.9, e.y)); vec3 k = mix(mix(c.rgb, w, was), tx(q).rgb, is); c.rgb = mix(c.rgb, k, in_ * smoothstep(0., .6, length(gaze)));
  }
  if (lid > .01 || joy > .01) {                                          // веко опускается сверху; от радости — дужкой
    float R_ = 1.18, u = clamp(e.x / R_, -1., 1.), h = sqrt(1. - u * u), top = -h * R_, bot = h * R_ * .74, shut = smoothstep(0., .55, joy), arc = smoothstep(.55, 1., joy), y0 = mix(top, bot, max(lid, shut)), y1 = .42 - .95 * h, y = mix(y0, y1, arc), px = 1.1 / E.w * S;
    vec2 un = vec2(e.x * .86, 1.62) * E.zw; vec4 sk = textureLod(M, (E.xy + vec2(un.x * rot.x - un.y * rot.y, un.x * rot.y + un.y * rot.x)) / T, 2.6 + log2(S) ); vec3 skin = sk.rgb / max(sk.a, .5); skin *= 1. - .10 * smoothstep(1., -.6, e.y); float inn = 1. - smoothstep(R_ * .93, R_ * 1.02, r);
    float cover = max(step(.55, joy), 1. - smoothstep(y - px, y + px, e.y)) * inn; c.rgb = mix(c.rgb, skin, cover * smoothstep(.06, .2, max(lid, joy))); float w = (1.5 + joy) * S / E.w; c.rgb = mix(c.rgb, vec3(.17, .075, .05), (1. - smoothstep(w * .7, w * 1.5, abs(e.y - y))) * smoothstep(1.06, .95, abs(e.x) / 1.02) * smoothstep(.25, .45, max(lid, joy)) * .95);
  }
}
void main() {
  vec2 p = v;
  if (face) {
    vec2 el = (v - L.xy) / L.zw, er = (v - Q.xy) / Q.zw; float far = smoothstep(1.05, 1.4, min(length(el), length(er)));
    float up = brow.x * (gs(v, B1.xy, Bs) + gs(v, B2.xy, Bs)) + brow.y * (gs(v, B1.zw, Bs) + gs(v, B2.zw, Bs)); p.y += up * far;
    vec2 m = v - Mo.xy; float cs = Mo.z * .55; p.y += smile * (gs(m, vec2(-Mo.z, 0.), cs) + gs(m, vec2(Mo.z, 0.), cs)) * far;
  }
  vec4 c = tx(p);
  if (face) {
    eye(c, L, IL); eye(c, Q, IR);
    if (open_ > .02) { vec2 d = v - Mo.xy, e = vec2(d.x * Mr.x + d.y * Mr.y, d.y * Mr.x - d.x * Mr.y); float u = e.x / (Mo.z * .86), h = 1. - u * u; if (h > 0.) { float y = e.y - Mo.w * (1. - e.x * e.x / Mo.z / Mo.z) + smile * u * u, H = open_ * 17. * S * pow(h, .7), px = .9 * S, k = smoothstep(-px, px, y) * smoothstep(px, -px, y - H); vec3 q = mix(vec3(.98, .95, .90), vec3(.34, .07, .07), smoothstep(.30, .40, y / max(H, .01))); q = mix(q, vec3(.86, .36, .34), smoothstep(.62, .75, y / max(H, .01))); c.rgb = mix(c.rgb, q, k); } }
  }
  c.rgb += flash * c.a * vec3(1., .86, .55); o = c * a;
}`;
  const VS2 = `#version 300 es
in vec2 p; in vec3 q; in vec4 c; uniform vec4 A; out vec3 v; out vec4 k; void main() { v = q; k = c; gl_Position = vec4(p * A.xy + A.zw, 0., 1.); }`;
  const FS2 = `#version 300 es
precision highp float; in vec3 v; in vec4 k; out vec4 o; void main() { float r = length(v.xy); vec4 c = k; if (v.z < .5) { float g = max(0., 1. - r); c *= g * g * .75 + smoothstep(.22, .0, r) * .8; } else if (v.z < 1.5) { vec2 q = abs(v.xy); float s = max(0., 1. - (q.x + q.y) - 3.2 * q.x * q.y * 4.); c *= smoothstep(0., .35, s); } o = c; }`;
  const prog = (vs, fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error('hero.js: ' + gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); const U = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(p, i).name; U[u] = gl.getUniformLocation(p, u); } return { p, U, at: (a) => gl.getAttribLocation(p, a) }; };
  function build() {
    TEX.clear(); MESH.clear(); P1 = prog(VS, FS); P2 = prog(VS2, FS2); fxBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, fxBuf); gl.bufferData(gl.ARRAY_BUFFER, fx.byteLength, gl.DYNAMIC_DRAW); fxVao = gl.createVertexArray(); gl.bindVertexArray(fxVao); for (const [n, s, o] of [['p', 2, 0], ['q', 3, 8], ['c', 4, 20]]) { const a = P2.at(n); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, s, gl.FLOAT, false, 36, o); } gl.bindVertexArray(null);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); ok = true;
  }
  let fxVao = null; try { gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, depth: false, stencil: false, powerPreference: 'low-power' }); if (gl) build(); } catch (e) { console.error(e); ok = false; }
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ok = false; stop(); if (box) box.innerHTML = stillHero(box.dataset.act); }); cv.addEventListener('webglcontextrestored', () => { try { build(); if (box && box.isConnected) { const b = box; box = null; b.innerHTML = ''; mount(b); } } catch (e) { ok = false; } });

  // ---------- Картинки ----------
  const img = (src) => { let q = IMG.get(src); if (!q) { q = { i: new Image(), ready: false }; q.p = new Promise((done) => { q.i.onload = () => { q.ready = true; done(true); }; q.i.onerror = () => { IMG.delete(src); done(false); }; }); q.i.src = src; IMG.set(src, q); } return q; };
  const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  function tex(key, src, paint) {                 // склеенный рисунок → текстура; пока картинка не пришла — null, и кадр остаётся прежним
    const had = TEX.get(key); if (had) { had.used = clock; return had; } const q = src.map(img); if (!q.every((i) => i.ready)) return null;
    const c = paint(...q.map((i) => i.i)), t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const o = { t, w: c.width, h: c.height, used: clock }; TEX.set(key, o); if (TEX.size > 22) { const old = [...TEX].sort((a, b) => a[1].used - b[1].used)[0]; gl.deleteTexture(old[1].t); TEX.delete(old[0]); } return o;
  }
  function bodyTex(k, W) {                        // мантия, цвет дома на шарфе, под шляпой срезана макушка, ремень сумки
    const K = KIT[k], r = W.robe, dye = r === 'pupil', hat = K.cut && W.hat, strap = K.strap && W.satchel, n = UI + W.who + K.art + r;
    return tex([k, W.who, r, dye && W.house, !!hat, !!strap].join(), dye ? [n + '.webp', n + '_a.webp', n + '_b.webp'] : [n + '.webp'], (a, m1, m2) => {
      const [c, x] = sheet(K.W, K.H); x.drawImage(a, 0, 0, K.W, K.H);
      if (dye) { const lay = (m, col, op, al) => { const [d, y] = sheet(K.W, K.H); y.drawImage(m, 0, 0, K.W, K.H); y.globalCompositeOperation = 'source-in'; y.fillStyle = col; y.fillRect(0, 0, K.W, K.H); x.globalCompositeOperation = op; x.globalAlpha = al; x.drawImage(d, 0, 0); x.globalAlpha = 1; }, [h1, h2] = HCOL[W.house]; lay(m1, h1, 'color', 1); lay(m2, h2, 'color', 1); const up = { fox: 0.62, owl: 0.2 }[W.house]; if (up) lay(m1, h1, 'screen', up); x.globalCompositeOperation = 'destination-in'; x.drawImage(a, 0, 0, K.W, K.H); x.globalCompositeOperation = 'source-over'; }
      if (hat) { const g = x.createLinearGradient(0, K.cut[0], 0, K.cut[1]); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.globalCompositeOperation = 'destination-out'; x.fillStyle = g; x.fillRect(0, 0, K.W, K.cut[1]); x.globalCompositeOperation = 'source-over'; }
      if (strap) { x.globalCompositeOperation = 'source-atop'; x.strokeStyle = '#5d3a22'; x.lineWidth = 10.5 * K.S; x.lineCap = 'round'; x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 3; x.shadowOffsetY = 3 * K.S; x.stroke(new Path2D(K.strap)); }
      return c; });
  }
  const icoOf = (id) => /src="([^"]+)"/.exec(pic(id))[1], itemSrc = (s, id) => (s === 'wand' || s === 'hat' ? `${UI}on_${id}.webp` : icoOf(id)), EDGE = 0.07;   // поле вокруг вещи — под её тень
  const itemTex = (s, id, k, wide) => tex('it' + id + k, [itemSrc(s, id)], (a) => { const w = a.naturalWidth, h = a.naturalHeight, p = Math.round(w * EDGE), [c, x] = sheet(w + 2 * p, h + 2 * p); if (s === 'amulet') { const [d, y] = sheet(w, h); y.drawImage(a, 0, 0); const g = y.createLinearGradient(0, h * 0.06, 0, h * 0.34); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000'); y.globalCompositeOperation = 'destination-in'; y.fillStyle = g; y.fillRect(0, 0, w, h); a = d; } const u = w / wide * KIT[k].S; if (s !== 'wand' && s !== 'book') { x.shadowColor = 'rgba(0,0,0,.42)'; x.shadowBlur = 9 * u; x.shadowOffsetY = 7 * u; } x.drawImage(a, p, p); return c; });

  // ---------- Сетка ----------
  function mesh(key, nx, ny, at, uv, ops) {       // at(u, v) → точка рисунка; ops: [имя, ось x, ось y, вес]
    const had = MESH.get(key); if (had) return had; const n = (nx + 1) * (ny + 1), rest = new Float32Array(n * 2), pos = new Float32Array(n * 2), t = new Float32Array(n * 2), ph = new Float32Array(n), idx = [];
    for (let j = 0, i = 0; j <= ny; j++) for (let q = 0; q <= nx; q++, i++) { const [x, y] = at(q / nx, j / ny); rest[2 * i] = x; rest[2 * i + 1] = y; const w = uv(q / nx, j / ny); t[2 * i] = w[0]; t[2 * i + 1] = w[1]; ph[i] = y * 0.021 + x * 0.013; if (q < nx && j < ny) idx.push(i, i + 1, i + nx + 1, i + 1, i + nx + 2, i + nx + 1); }
    const list = ops.map(([name, px, py, w]) => { const id = [], ws = []; for (let i = 0; i < n; i++) { const k = typeof w === 'number' ? w : w(rest[2 * i], rest[2 * i + 1]); if (k > 0.004) { id.push(i); ws.push(k); } } return { name, px, py, id: Uint16Array.from(id), w: Float32Array.from(ws) }; });
    const vao = gl.createVertexArray(), b1 = gl.createBuffer(), b2 = gl.createBuffer(), b3 = gl.createBuffer(), ap = P1.at('p'), at_ = P1.at('t'); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b1); gl.bufferData(gl.ARRAY_BUFFER, pos.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, b2); gl.bufferData(gl.ARRAY_BUFFER, t, gl.STATIC_DRAW); gl.enableVertexAttribArray(at_); gl.vertexAttribPointer(at_, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b3); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, Uint16Array.from(idx), gl.STATIC_DRAW); gl.bindVertexArray(null);
    const m = { rest, pos, ph, list, vao, buf: b1, all: [b1, b2, b3], n: idx.length }; MESH.set(key, m); if (MESH.size > 40) { const [k0, o] = MESH.entries().next().value; o.all.forEach((b) => gl.deleteBuffer(b)); gl.deleteVertexArray(o.vao); MESH.delete(k0); } return m;
  }
  function bend(m, V, t) {                        // V[имя] = [угол, dx, dy, растяжение x, растяжение y, волна, частота волны]
    const p = m.pos, ph = m.ph; p.set(m.rest);
    for (const o of m.list) { const v = V[o.name]; if (!v) continue; const [a, dx, dy, sx = 0, sy = 0, wa = 0, wf = 0] = v; if (!a && !dx && !dy && !sx && !sy && !wa) continue; const { id, w, px, py } = o, full = Math.cos(a), fs = Math.sin(a);
      for (let q = 0; q < id.length; q++) { const i = id[q] * 2, k = w[q]; let x = p[i] - px, y = p[i + 1] - py; if (sx) x *= 1 + sx * k; if (sy) y *= 1 + sy * k; if (a) { const c = k === 1 ? full : Math.cos(a * k), s = k === 1 ? fs : Math.sin(a * k), X = x * c - y * s; y = x * s + y * c; x = X; } p[i] = x + px + (dx + (wa ? wa * Math.sin(t * wf - ph[id[q]]) : 0)) * k; p[i + 1] = y + py + dy * k; } }
    gl.bindBuffer(gl.ARRAY_BUFFER, m.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, p);
  }
  function point(m, V, x, y) { for (const o of m.list) { const v = V[o.name]; if (!v || typeof o.k !== 'number') continue; const [a, dx, dy] = v, k = o.k, c = Math.cos(a * k), s = Math.sin(a * k), X = x - o.px, Y = y - o.py; x = X * c - Y * s + o.px + dx * k; y = X * s + Y * c + o.py + dy * k; } return [x, y]; }
  function opsOf(k, r, who) {                     // области рисунка; у девочки волосы ниже и косы
    const L = KIT[k].ops(r); if (!who) return L; const [y1, y0] = LOCK[k], cut = { stand: 335, read: 160, seat: 180, rub: 190 }[k], soft = L.map(([n, px, py, w]) => (n === 'hair' || n === 'back' ? [n, px, py, (x, y) => w(x, Math.min(y, cut - 1)) * sm(y1, y0, y)] : [n, px, py, w]));
    return [...BRAID[k].map(([px, py, end, low, a, b], i) => ['braid' + 'AB'[i], px, py, (x, y) => sm(py, low, y) * sm(end, low, y) * sm(a, a + 16 * KIT[k].S, x) * sm(b, b - 16 * KIT[k].S, x)]), ...soft];
  }
  const bodyMesh = (k, r, who) => mesh(k + r + who, ...C.GRID, (u, v) => [u * KIT[k].W, v * KIT[k].H], (u, v) => [u, v], opsOf(k, r, who));
  function itemMesh(k, r, s, id, tx) {            // вещь держится за точку тела: веса области берутся там
    const K = KIT[k], [cx, cy, w, rot, , hx, hy] = K.items[id] || K.items[s], key = [k, r, s, id].join('/'), p = EDGE * w, W = w + 2 * p, H = W * tx.h / tx.w, c = Math.cos(rot * RAD), q = Math.sin(rot * RAD), at = (u, v) => { const x = (u - 0.5) * W, y = (v - 0.5) * H; return [cx + x * c - y * q, cy + x * q + y * c]; };
    const own = { wand: [['wand', hx, hy, 1]], hat: [['tip', hx, cy, (x, y) => sm(cy + 10 * K.S, cy - H * 0.55, y) ** 1.4], ['hat', hx, hy, 1]], amulet: [['amu', hx, hy, 1]], satchel: [['bag', hx, hy, 1]], book: [['held', hx, hy, 1]] }[s], ax = s === 'amulet' ? hx : hx, ay = s === 'amulet' ? hy + 30 * K.S : hy;
    const skip = { hat: ['hair', 'turn', 'back'], amulet: ['turn', 'hair', 'back', 'tailA', 'tailB'], satchel: ['hem', 'tailA', 'arm', 'fore'] }[s] || [], ops = [...own, ...K.ops(r).filter((o) => !skip.includes(o[0])).map(([n, x, y, f]) => [n, x, y, s === 'wand' && k === 'stand' && (n === 'wrist' || n === 'fore' || n === 'arm') ? 1 : s === 'wand' && k === 'read' ? 0 : s === 'hat' && n === 'head' ? 1 : s === 'book' && (n === 'handL' || n === 'armL') ? 1 : Math.min(1, f(ax, ay))])];
    const m = mesh(key, s === 'hat' ? 6 : 1, s === 'hat' ? 8 : 1, at, (u, v) => [u, v], ops); m.list.forEach((o, i) => { o.k = ops[i][3]; }); m.at = at; return m;
  }

  // ---------- Состояние ----------
  // Всё, к чему герой стремится, — в T; X догоняет его пружинами, поэтому смена занятия всегда плавная
  const ZERO = { turn: 0, nod: 0, tilt: 0, lean: 0, sway: 0, sink: 0, armU: 0, armF: 0, wrist: 0, armL: 0, handL: 0, gx: 0, gy: 0, lid: 0, browI: 0, browO: 0, smile: 0, open: 0, joy: 0, bookY: 0, glow: 0, rub: 0 }, FAST = { gx: 26, gy: 26, lid: 22, joy: 24, open: 22, armU: 13, armF: 16, wrist: 22, sink: 20, browI: 16, browO: 16, smile: 14, rub: 9 };
  const X = { ...ZERO }, Vx = { ...ZERO }, T = { ...ZERO }, LAG = {}; let clock = 0, box = null, kit = 'stand', from = null, melt = 1, act = 'calm', since = 0, raf = 0, last = 0, frozen = false, moves = [], idle = { at: 0 }, blink = 1.4, jump = null, air = 0, airV = 0, flip = null, nextFlip = 2, flash = 0, flashOf = '', sparks = [], look = null, lookAt = null, wear = null, lastRect = null, of = '', view = { s: 1, w: 0, h: 0 };
  const ms = { n: 0, sum: 0, max: 0 }, rnds = (a) => a[Math.min(a.length - 1, Math.floor(R(0, a.length)))];
  const lag = (n, x, k = 60, c = 9, dt = 1 / 60) => { const q = LAG[n] || (LAG[n] = { x, v: 0 }); q.v += ((x - q.x) * k - q.v * c) * dt; q.x += q.v * dt; return q.x - x; };   // отставание от тела: пружина с перелётом
  const go = (n, d, f, o = {}) => { moves = moves.filter((q) => q.n !== n); moves.push({ n, t: clock + (o.wait || 0), d, f }); }, hop = (h, wait = 0) => { jump = { at: clock + wait, h }; };

  // Жесты: добавка к цели на время. u — доля пройденного 0…1
  const MOVE = {
    wave: () => { go('wave', 1.25, (u, s) => { const k = sm(0, 0.16, u) * sm(1, 0.82, u); T.armU += 27 * k; T.armF += k * (-9 + 13 * Math.sin(s * 14)); T.wrist += k * (-8 + 12 * Math.sin(s * 14 - 0.7)); T.lean += 2 * k; T.tilt -= 4 * k; T.smile += 5 * k; T.open += 0.55 * k; T.browO += 4 * k; T.browI += 4 * k; T.glow += k; T.gx *= 1 - k; T.gy *= 1 - k; T.turn *= 1 - k; }); burst(9, 0.18); },
    joy: () => { hop(act === 'gear' || act === 'less' ? 44 : C.JUMP, 0.02); go('joy', 1.15, (u) => { const k = sm(0, 0.12, u) * sm(1, 0.75, u); T.armU += 34 * k; T.armF -= 17 * k; T.wrist -= 17 * k; T.joy += k > 0.35 ? 1 : 0; T.open += k; T.smile += 5 * k; T.browO += 5 * k; T.browI += 10 * k; T.armL -= 10 * k; T.handL -= 16 * k; T.glow += 1.5 * k; T.bookY -= 5 * k; T.nod -= 5 * k; }); burst(20, 0.2); },
    cheer: () => { hop(C.JUMP, 0.08); go('joy', 0.95, (u) => { const k = sm(0, 0.12, u) * sm(1, 0.72, u); T.armU += 32 * k; T.armF -= 16 * k; T.wrist += k * (-16 + 8 * Math.sin(u * 24)); T.joy += k > 0.4 ? 1 : 0; T.open += 1.1 * k; T.smile += 5 * k; T.browO += 5 * k; T.browI += 10 * k; T.armL -= 13 * k; T.handL -= 20 * k; T.glow += 1.6 * k; }); burst(16, 0.26); },
    nod: () => { go('nod', 0.8, (u) => { const k = hill(u); T.nod += 9 * k * Math.sin(u * 9); T.smile += 5 * k; T.browO += 4 * k; T.browI += 5 * k; T.joy += u > 0.2 && u < 0.7 ? 1 : 0; }); hop(26, 0.04); },
    // надел вещь — рассматривает именно её; сама вещь садится на место с перелётом
    wear: (s) => {
      flash = s === 'robe' ? 0.32 : 0.5; flashOf = s === 'robe' ? 'body' : s; const q = LAG.drop || (LAG.drop = { x: 0, v: 0 }); q.x = s === 'hat' ? -70 : 0; q.v = 0; if (s === 'amulet' || s === 'satchel') { const l = LAG[s === 'amulet' ? 'amu' : 'bag'] || (LAG[s === 'amulet' ? 'amu' : 'bag'] = { x: 0, v: 0 }); l.v += 190; }
      const D = { wand: (k, t) => { T.turn -= 15 * k; T.gx -= k; T.gy -= 0.35 * k; T.tilt -= 5 * k; T.armU += 9 * k; T.wrist += 13 * k * Math.sin(t * 5.2); T.glow += k; T.browO += 4 * k; T.browI += 4 * k; }, robe: (k, t) => { T.nod += 11 * k; T.gy += k; T.gx += 0.7 * k * Math.sin(t * 2.6); T.turn += 9 * k * Math.sin(t * 2.6); T.sway += 13 * k * Math.sin(t * 2.6); T.armL -= 8 * k; T.lid += 0.12 * k; T.armF -= 7 * k; }, hat: (k, t) => { T.nod -= 9 * k; T.gy -= 1.1 * k; T.tilt += 5 * k * Math.sin(t * 4); T.browO += 6 * k; T.browI += 6 * k; }, amulet: (k, t) => { T.nod += 12 * k; T.gy += 1.1 * k; T.gx += 0.12 * k; T.lean += 1.5 * k * Math.sin(t * 5); T.browO += 4 * k; }, satchel: (k, t) => { T.nod += 9 * k; T.gy += k; T.gx -= 0.8 * k; T.turn -= 10 * k; T.lean -= 2.5 * k; T.sway += 5 * k * Math.sin(t * 6); }, book: (k) => { T.turn += 14 * k; T.nod += 7 * k; T.gx += 0.9 * k; T.gy += 0.8 * k; T.handL -= 16 * k; T.armL -= 7 * k; T.browO += 4 * k; } }[s];
      go('wear', 2.3, (u, t) => { const k = sm(0, 0.1, u) * sm(1, 0.86, u); D(k, t); T.smile += 4 * sm(0.45, 0.6, u) * k; T.browI += 4 * k; }); burst(8, 0.05);
    },
    twirl: () => { go('twirl', 2.1, (u, s) => { const k = sm(0, 0.15, u) * sm(1, 0.8, u); T.wrist += 24 * k * Math.sin(s * 7); T.armF += 9 * k * Math.cos(s * 7); T.armU += 7 * k; T.gx -= k; T.gy -= 0.5 * k; T.turn -= 15 * k; T.tilt -= 4 * k; T.smile += 5 * k; T.browO += 4 * k; T.glow += 1.2 * k; }); burst(5, 0.3); burst(5, 0.8); burst(6, 1.3); },
    toes: () => { go('toes', 1.5, (u) => { const k = hill(u); T.sink -= 13 * Math.abs(Math.sin(u * 9.4)) * k; T.sway += 9 * k; T.turn += 14 * k; T.gx += 0.9 * k; T.gy -= 0.2 * k; T.tilt += 3 * k; T.lean += 1.5 * k; }); },
    page: (q) => { if (!flip) flip = { at: clock, dir: q === -1 ? -1 : 1 }; },
    point: () => { go('point', 0.7, (u) => { const k = hill(u); T.armF += 9 * k; T.armU += 5 * k; T.wrist -= 16 * k; T.glow += 1.4 * k; T.smile += 3 * k; T.browO += 3 * k; }); burst(5, 0.18); },
    sigh: () => { go('sigh', 2.6, (u) => { const a = sm(0, 0.34, u) * sm(0.55, 0.36, u), b = sm(0.36, 0.55, u) * sm(1, 0.78, u); T.breath = 1.9 * a - 1.2 * b; T.nod += -5 * a + 9 * b; T.lid += 0.25 * a + 0.72 * b; T.browI += 4 * b; T.smile -= 3 * b; }); },
    rub: () => { go('rub', 3.2, (u) => { T.rub = u > 0.04 && u < 0.9 ? 1 : 0; }); },
  };
  let bursts = []; const burst = (n, wait) => bursts.push({ at: clock + wait, n });

  // Чем занят на каждом экране. Вызывается каждый кадр: кладёт цель в T; случайные мелочи — по расписанию idle.at
  const pickIdle = (a, b, list) => { if (clock > idle.at) { idle = { at: clock + R(a, b), k: rnds(list) }; } return idle.k; }, glance = { you: [0, 0, 0], left: [-0.9, -0.05, -17, -3], down: [-0.6, 0.8, -11, -2], up: [0.1, -0.9, 0, 3], right: [0.9, 0, 15, 3], wand: [-1, -0.45, -18, -5] }, eyesTo = (k, w = 1) => { const g = glance[k] || glance.you; T.gx += g[0] * w; T.gy += g[1] * w; T.turn += g[2] * w; T.tilt += (g[3] || 0) * w; T.nod += g[1] * 6 * w; };
  const gazeAt = (w = 1) => { if (!look) return; T.gx += look[0] * w; T.gy += look[1] * w; T.turn += look[0] * 21 * w; T.nod += look[1] * 13 * w; T.tilt += -look[0] * look[1] * 11 * w; T.lean += look[0] * 1.8 * w; };
  const DO = {
    home: (t) => { const k = pickIdle(1.5, 3.2, ['you', 'left', 'you', 'right', 'you', 'down']); eyesTo(k); if (clock > (DO.fun || 0)) { if (DO.fun) MOVE[(DO.funN = (DO.funN | 0) + 1) % 3 ? 'twirl' : 'toes'](); DO.fun = clock + R(4.5, 7); } T.browI += 5; T.sway += 8 * Math.sin(t * 0.62); T.lean += 1.1 * Math.sin(t * 0.62 - 0.5); T.tilt += 1.4 * Math.sin(t * 0.8); T.armF += 3 * Math.sin(t * 0.9); T.wrist += k === 'wand' ? 10 * Math.sin(t * 4) : 2.5 * Math.sin(t * 1.3); T.smile += k === 'you' ? 2.5 : 0; },
    gear: (t) => { const k = pickIdle(2.2, 4.2, ['you', 'you', 'wand', 'down', 'you']); if (k === 'at') gazeAt(0.9); else eyesTo(k, 0.8); T.browI += 5; T.sway += 4 * Math.sin(t * 0.7); T.armF += 3 * Math.sin(t * 1.1); T.wrist += 2.5 * Math.sin(t * 1.6); T.smile += 1.5; },
    house: (t) => { T.browI += 6; T.browO += 2; T.sway += 3.5 * Math.sin(t * 0.7); if (look) gazeAt(idle.k === 'you' ? 0.25 : 1); pickIdle(1.6, 2.8, ['at', 'at', 'you']); if (!look) eyesTo(['left', 'up', 'right'][Math.floor(t / 1.1) % 3]); T.smile += look ? 3 : 0; T.armF += 2.5 * Math.sin(t); },
    map: (t) => { T.browI += 4; T.sway += 3 * Math.sin(t * 0.7); const k = pickIdle(2, 3.4, ['at', 'at', 'at', 'you']); gazeAt(k === 'you' ? 0.2 : 1); T.armU += look ? cl(-look[1] * 16, -14, 20) : 0; T.armF -= look ? 9 + look[1] * 8 : 0; T.wrist -= look ? 12 : 0; T.wrist += 2 * Math.sin(t * 1.7); T.glow += 0.3; },
    calm: (t) => { const k = pickIdle(3.5, 6.5, ['you', 'you', 'left', 'down']); eyesTo(k, 0.6); T.browI += 6; T.sway += 2 * Math.sin(t * 0.5); T.smile += 1; T.lid += 0.08; },
    win: (t) => { T.browI += 6; T.browO += 3; T.smile += 4; T.armU += 8; T.armF -= 4; T.wrist += 4 * Math.sin(t * 2.4); T.sway += 6 * Math.sin(t * 1.9); T.glow += 0.5; if (clock > idle.at) { idle = { at: clock + (idle.n | 0 ? ((idle.n % 3) ? 1.12 : R(2.4, 3.4)) : 1.12), n: (idle.n | 0) + 1 }; MOVE.cheer(); } },
    less: (t) => { const line = (t * 0.42) % 1; T.turn += (line < 0.86 ? line / 0.86 : (1 - line) / 0.14) * 9 - 4.5; T.nod += 1.5 * Math.sin(t * 0.42 * 2); T.bookY += 1.6 * Math.sin(t * 1.5); T.browI += 3; T.sway += 1.6 * Math.sin(t * 0.6); if (clock > nextFlip) { nextFlip = clock + R(3, 4.6); MOVE.page(); } },
    over: (t) => { T.browI += 4; T.lid += 0.05; T.smile -= 1; const c = pickIdle(2.6, 4, ['you', 'down', 'left', 'down']); eyesTo(c, 0.7); T.tilt += 1.5 * Math.sin(t * 0.5); T.handL += 3 * Math.sin(t * 0.8); if (idle.go === undefined) idle.go = 1; if (clock > (DO.next || 0)) { DO.n = (DO.n | 0) + 1; if (DO.n % 2) { MOVE.sigh(); DO.next = clock + 3; } else { MOVE.rub(); DO.next = clock + 5.4; } } },
  };

  function step(dt) {
    clock += dt; const calm = calmQ.matches, m = calm ? C.CALM : 1; Object.assign(T, ZERO); T.breath = 0; const t = clock - since; (DO[act] || DO.calm)(t);
    moves = moves.filter((q) => clock < q.t + q.d); for (const q of moves) if (clock >= q.t) q.f((clock - q.t) / q.d, clock - q.t);
    if (clock > blink) { if (clock > blink + 0.15) blink = clock + (R(0, 1) < 0.18 ? 0.12 : R(...C.BLINK)); else T.lid = 1.6; }
    for (const k in X) { const w = FAST[k] || 9, a = calm && !['lid', 'browI', 'browO', 'smile', 'gx', 'gy', 'rub'].includes(k) ? m : 1; Vx[k] += ((T[k] * a - X[k]) * w * w - Vx[k] * 2 * w * 0.92) * dt; X[k] += Vx[k] * dt; }
    if (jump && clock >= jump.at) { if (calm) jump = null; else if (!jump.up) { jump.up = true; jump.load = clock + 0.11; } if (jump && jump.up) { T.sink = 0; if (clock < jump.load) X.sink += (34 - X.sink) * 0.3; else { airV = Math.sqrt(2 * 2300 * jump.h); air = 0.01; jump = null; } } }
    if (air > 0) { air += airV * dt; airV -= 2300 * dt; if (air <= 0) { air = 0; X.sink = Math.min(46, -airV * 0.06); Vx.sink = 0; LAG.hem && (LAG.hem.v += 30); airV = 0; } }
    if (flash > 0) flash = Math.max(0, flash - dt * 1.7); for (const b of bursts) if (clock >= b.at) { b.done = true; if (!calm) for (let i = 0; i < b.n; i++) spark(true); } bursts = bursts.filter((b) => !b.done);
    if (!calm && (clock * 60 | 0) % 14 === 0 && R(0, 1) < 0.35 + X.glow * 0.4) spark(false); for (const p of sparks) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.vx *= 1 - 1.6 * dt; } sparks = sparks.filter((p) => p.t < p.d);
    if (puff) { if (calm) puff = false; else cloud(); }
    if (melt < 1) melt = Math.min(1, melt + dt / C.MELT);
    // запаздывания: всё мягкое тянется за телом
    const px = X.sway + X.lean * 5, py = X.sink * 0.8 - air, hr = X.tilt + X.lean + X.turn * 0.25; LAG.o = { hair: lag('hair', hr, 130, 9, dt), hairY: lag('hairY', py + X.nod, 170, 13, dt), hem: lag('hem', px, 42, 5.5, dt), hemY: lag('hemY', py, 60, 7, dt), tail: lag('tail', px * 1.3 + X.turn * 0.3, 55, 5, dt), tailY: lag('tailY', py, 80, 7, dt), tip: lag('tip', hr * 1.3, 60, 6, dt), tipY: lag('tipY', py + X.nod * 1.4, 90, 8, dt), amu: lag('amu', px * 0.9 + X.turn * 0.3, 70, 4.2, dt), bag: lag('bag', px, 60, 5, dt), bagY: lag('bagY', py, 110, 9, dt), drop: lag('drop', 0, 260, 15, dt) };
  }
  function spark(big) { if (sparks.length > 70) return; const a = R(0, Math.PI * 2), v = big ? R(70, 330) : R(5, 34), from_ = kit === 'read' && big && R(0, 1) < 0.6 ? [R(90, 215), R(205, 225)] : tipAt; if (!from_) return; const S = KIT[kit].S; sparks.push({ x: from_[0] + R(-5, 5) * S, y: from_[1] + R(-5, 5) * S, vx: Math.cos(a) * v * S, vy: (Math.sin(a) * v - (big ? 90 : 16)) * S, g: (big ? 260 : -14) * S, t: 0, d: big ? R(0.45, 1) : R(0.7, 1.4), r: (big ? R(9, 19) : R(5, 10)) * S, s: R(0, 6) }); }
  let tipAt = null, puff = false; const cloud = () => { const K = KIT[kit]; puff = false; for (let i = 0; i < 26; i++) { const a = R(0, Math.PI * 2), q = R(0.2, 1); sparks.push({ x: K.W / 2 + Math.cos(a) * K.W * 0.30 * q, y: K.H * 0.52 + Math.sin(a) * K.H * 0.30 * q, vx: Math.cos(a) * 120 * K.S, vy: (Math.sin(a) * 120 - 60) * K.S, g: 60 * K.S, t: 0, d: R(0.35, 0.8), r: R(9, 24) * K.S, s: R(0, 6) }); } };

  // Углы и сдвиги областей из X. Единицы — точки стоячего рисунка, K.S уменьшает их для остальных поз
  function pose(k) {
    const K = KIT[k], S = K.S, o = LAG.o || {}, calm = calmQ.matches ? C.CALM : 1, t = clock, sit = k === 'seat' || k === 'rub', slow = sit ? 1.5 : 2.05, br = Math.sin(t * slow) * (sit ? 1.15 : 1) + (T.breath || 0) * 2.2, bs = (calmQ.matches ? 0.45 : 1) * br, r = X.rub, q = k === 'seat' ? -r : k === 'rub' ? 1 - r : 0;
    const V = {
      hair: [o.hair * 1.1 * RAD * calm, 0, o.hairY * 0.16 * S * calm, 0, 0, 1.5 * S * calm, 2.3], turn: [0, X.turn * S, X.nod * 0.62 * S], back: [0, -X.turn * 0.42 * S, 0], head: [X.tilt * RAD, 0, (X.nod * 0.42 - bs * 0.7) * S],
      wrist: [X.wrist * RAD, 0, 0], fore: [X.armF * RAD, 0, 0], arm: [X.armU * RAD, 0, 0], handL: [X.handL * RAD, 0, 0], handR: [-X.handL * 0.7 * RAD, 0, 0], armL: [(X.armL - bs * 0.5) * RAD, 0, 0],
      tailA: [(o.tail * 0.62 + 0.8 * Math.sin(t * 1.7)) * RAD * calm, 0, o.tailY * 0.12 * S * calm], tailB: [(o.tail * 0.55 + 0.8 * Math.sin(t * 1.7 + 1.1)) * RAD * calm, 0, o.tailY * 0.10 * S * calm], hem: [0, o.hem * 1.1 * S * calm, o.hemY * 0.10 * S * calm, cl(-o.hemY * 0.0026, -0.10, 0.22) * calm, 0, (sit ? 2 : 4.2) * S * calm, 1.55],
      braidA: [(o.tip * 0.5 + o.tail * 0.5 + 1.1 * Math.sin(t * 1.55 + 0.6)) * RAD * calm, 0, o.tipY * 0.10 * S * calm], braidB: [(o.tip * 0.45 + o.tail * 0.5 + 1.1 * Math.sin(t * 1.55 + 1.9)) * RAD * calm, 0, o.tipY * 0.10 * S * calm],
      chest: [0, 0, -bs * 3.1 * S, bs * 0.011, 0], lean: [(X.lean + q * 12.5) * RAD, 0, 0], body: [0, X.sway * S, X.sink * S], bookY: [0, 0, (X.bookY - bs * 1.2) * S], smoke: [0, 0, -2 * S, 0, 0, 7 * calm, 1.25], palm: [0, 3.4 * Math.sin(t * 8.5) * calm, 2.2 * Math.cos(t * 8.5) * calm],
      wand: k === 'read' ? [(5 * Math.sin(t * 1.3) + flipK() * -24) * RAD, -flipK() * 34, 5 * Math.sin(t * 1.9) * calm] : [0, 0, 0], tip: [o.tip * 1.5 * RAD * calm, 0, o.tipY * 0.2 * S * calm], hat: [o.drop * 0.10 * RAD, 0, (o.drop + (air > 0 ? -air * 0.10 : 0)) * S], amu: [(o.amu * 1.3 + 1.2 * Math.sin(t * 1.4)) * RAD * calm, 0, 0], bag: [(o.bag * 0.75 + 0.7 * Math.sin(t * 1.2)) * RAD * calm, 0, o.bagY * 0.14 * S * calm], held: [o.bag * 0.4 * RAD * calm, 0, 0],
    };
    if (k === 'seat') V.head[0] = (X.tilt - r * 4) * RAD; if (k === 'rub') { V.head[0] = (X.tilt * 0.4 + (1 - r) * 4 + 1.6 * Math.sin(t * 4.25) * calm) * RAD; } return V;
  }
  const flipK = () => (flip ? hill((clock - flip.at) / 0.62) : 0);

  // ---------- Рисование ----------
  const looks = () => ({ robe: (wornIn('robe') || 'robe_rags').slice(5), wand: wornIn('wand') || 'wand_stick', hat: wornIn('hat'), amulet: wornIn('amulet'), satchel: wornIn('satchel'), book: wornIn('book'), house: save.house || 'dragon', who: whoP() });
  const fxAt = { n: 0 }; function quad(x, y, r, kind, c) { if (fxAt.n > 158) return; let i = fxAt.n++ * 54; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, -1], [1, 1], [-1, 1]]) { fx[i++] = x + a * r; fx[i++] = y + b * r; fx[i++] = a; fx[i++] = b; fx[i++] = kind; fx[i++] = c[0]; fx[i++] = c[1]; fx[i++] = c[2]; fx[i++] = c[3]; } }
  function strip(a, b, c, d, k1, k2) { if (fxAt.n > 158) return; let i = fxAt.n++ * 54; for (const [p, k] of [[a, k1], [b, k1], [c, k2], [b, k1], [d, k2], [c, k2]]) { fx[i++] = p[0]; fx[i++] = p[1]; fx[i++] = 0; fx[i++] = 0; fx[i++] = 2; fx[i++] = k[0]; fx[i++] = k[1]; fx[i++] = k[2]; fx[i++] = k[3]; } }
  function flushFx(A) { if (!fxAt.n) return; gl.useProgram(P2.p); gl.uniform4f(P2.U.A, ...A); gl.bindVertexArray(fxVao); gl.bindBuffer(gl.ARRAY_BUFFER, fxBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, fx.subarray(0, fxAt.n * 54)); gl.drawArrays(gl.TRIANGLES, 0, fxAt.n * 6); fxAt.n = 0; }
  function drawMesh(m, x, A, al, fl, K) {
    const U = P1.U; gl.useProgram(P1.p); gl.uniform4f(U.A, ...A); gl.bindTexture(gl.TEXTURE_2D, x.t); gl.uniform1f(U.a, al); gl.uniform1f(U.flash, fl);
    if (K && K.eyes) { const E = K.eyes, B = K.brow, Q = K.mouth, S = K.S; gl.uniform1i(U.face, 1); gl.uniform2f(U.T, K.W, K.H); gl.uniform4f(U.L, ...E.l); gl.uniform4f(U.Q, ...E.r); gl.uniform2f(U.rot, Math.cos(E.rot), Math.sin(E.rot)); gl.uniform3f(U.IL, ...E.il); gl.uniform3f(U.IR, ...E.ir); gl.uniform2f(U.gaze, cl(X.gx, -1.1, 1.1) * E.g[0], cl(X.gy, -1.1, 1.1) * E.g[1]); gl.uniform1f(U.lid, cl(X.lid)); gl.uniform1f(U.joy, cl(X.joy)); gl.uniform1f(U.S, S); gl.uniform1f(U.open_, cl(X.open, 0, 1.1)); gl.uniform1f(U.smile, X.smile * S); gl.uniform2f(U.brow, X.browI * S, X.browO * S); gl.uniform4f(U.B1, ...B[0], ...B[1]); gl.uniform4f(U.B2, ...B[2], ...B[3]); gl.uniform1f(U.Bs, B[4]); gl.uniform4f(U.Mo, Q[0], Q[1], Q[2], Q[3]); gl.uniform2f(U.Mr, Math.cos(Q[4]), Math.sin(Q[4])); } else { gl.uniform1i(U.face, 0); gl.uniform2f(U.T, 1, 1); }
    gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
  }
  function figure(k, W, al) {                     // одна фигура целиком: спина, тело, вещи спереди, огонёк, страница
    const K = KIT[k], S = K.S, bt = bodyTex(k, W); if (!bt) return false; const items = []; for (const s of ['wand', 'book', 'hat', 'amulet', 'satchel']) { const id = W[s], q = id && (K.items[id] || K.items[s]); if (!q) continue; const x = itemTex(s, id, k, q[2]); if (!x) return false; items.push([s, id, x, q[4]]); }
    const V = pose(k), sq = cl(X.sink * 0.0011 - (air > 0 ? airV * 0.00006 : 0), -0.05, 0.07), kx = view.s * (1 + sq * 0.8), ky = view.s * (1 - sq), fx_ = view.x + K.foot[0] * view.s * view.k, fy = view.y + K.foot[1] * view.s * view.k - air * S * view.s * view.k, zx = kx * view.k, zy = ky * view.k, A = [2 * zx / view.w, -2 * zy / view.h, 2 * (fx_ - K.foot[0] * zx) / view.w - 1, 1 - 2 * (fy - K.foot[1] * zy) / view.h];
    const put = (layer) => { for (const [s, id, x, l] of items) if (l === layer) { const m = itemMesh(k, W.robe, s, id, x); bend(m, V, clock); drawMesh(m, x, A, al, flashOf === s ? flash : 0); if (s === 'wand') { const q = TIP[id] || TIP.wand_ash, src = img(itemSrc('wand', id)).i, p = EDGE * src.naturalWidth, u = m.at((q[0] + p) / x.w, (q[1] + p) / x.h); tipAt = point(m, V, ...u); tipAt.q = q; } } };
    put('back'); const m = bodyMesh(k, W.robe, W.who); bend(m, V, clock); drawMesh(m, bt, A, al, flashOf === 'body' ? flash : 0, K); const wandUp = items.some((i) => i[0] === 'wand');
    if (k === 'read') page(V, al), flushFx(A); put('front');
    if (wandUp && tipAt && tipAt.q) { const [, , c, pw, fizz] = tipAt.q, on = fizz ? (Math.sin(clock * 2.1) + Math.sin(clock * 5.3) > 0.4 ? 1 : 0.25) : 1, f = (0.62 + 0.08 * Math.sin(clock * 9) + 0.06 * Math.sin(clock * 23) + 0.5 * X.glow) * pw * on * al, g = (v) => [c[0] * v, c[1] * v, c[2] * v, 0]; quad(tipAt[0], tipAt[1], (54 + 34 * X.glow) * S, 0, g(f * 0.8)); quad(tipAt[0], tipAt[1], (17 + 9 * X.glow) * S * (0.9 + 0.1 * Math.sin(clock * 17)), 0, [f, f * 0.95, f * 0.8, 0]); if (k === kit) for (const p of sparks) { const u = p.t / p.d, z = (1 - u * u) * al * (0.75 + 0.25 * Math.sin(p.t * 24 + p.s)); quad(p.x, p.y, p.r * (1 - 0.5 * u), 1, [(c[0] * 0.6 + 0.4) * z, (c[1] * 0.6 + 0.4) * z, (c[2] * 0.6 + 0.3) * z, 0]); } flushFx(A); }
    return true;
  }
  function page(V, al) {                          // страница книги переворачивается: корешок на месте, край идёт дугой
    if (!flip) return; const u = (clock - flip.at) / 0.62; if (u >= 1) { flip = null; return; } const e = sm(0, 1, u), a = Math.PI * (flip.dir > 0 ? e : 1 - e), dy = V.bookY[2] + V.chest[2] * 0.5, c = Math.cos(a), s = Math.sin(a), N = 7, top = [], low = [], lit = 0.80 + 0.18 * Math.abs(c), tone = (k) => { const z = (lit - 0.13 * (1 - k)) * al; return [0.98 * z, 0.93 * z, 0.82 * z, al]; };
    for (let i = 0; i <= N; i++) { const k = i / N, b = Math.sin(Math.PI * k) * 13; top.push([149 + 72 * c * k - b * s * c, 239 - (28 + 60 * s) * k - b * Math.abs(c) * (1 - s * 0.6) + dy]); low.push([150 + 86 * c * k - b * s * c, 259 - (37 + 40 * s) * k - b * Math.abs(c) * 0.35 + dy]); }
    for (let i = 0; i < N; i++) strip(top[i], top[i + 1], low[i], low[i + 1], tone(i / N), tone((i + 1) / N)); const ink = [0.42 * al, 0.27 * al, 0.13 * al, al]; for (let i = 0; i < N; i++) strip(top[i], top[i + 1], [top[i][0], top[i][1] + 0.9], [top[i + 1][0], top[i + 1][1] + 0.9], ink, ink); strip(top[N], low[N], [top[N][0] - 0.9 * Math.sign(c || 1), top[N][1]], [low[N][0] - 0.9 * Math.sign(c || 1), low[N][1]], ink, ink);
  }
  function draw() {
    if (!ok || !box || !view.w) return; const t0 = performance.now(), W = looks(); gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0);
    // новая вещь: пока картинка не готова, держим прежний наряд, чтобы герой не мигал
    const now_ = JSON.stringify(W), ready = (k) => bodyTex(k, W) && ['wand', 'book', 'hat', 'amulet', 'satchel'].every((s) => { const q = W[s] && (KIT[k].items[W[s]] || KIT[k].items[s]); return !q || itemTex(s, W[s], k, q[2]); }); if (now_ !== wear && ready(kit)) { if (wear && JSON.parse(wear).who !== W.who) puff = true; wear = now_; } const A = wear ? JSON.parse(wear) : W;
    gl.clear(gl.COLOR_BUFFER_BIT); const sit = kit === 'seat', m = sm(0, 1, melt), nw = from ? sm(0, 0.65, m) : 1, od = from ? 1 - sm(0.35, 1, m) : 0;
    if (from && od > 0.01) { const K = KIT[from.kit], s = view.s, x = view.x, y = view.y, N = KIT[kit]; view.s = s * N.S / K.S; view.x = x + (N.foot[0] * s - K.foot[0] * view.s) * view.k; view.y = y + (N.foot[1] * s - K.foot[1] * view.s) * view.k; figure(from.kit, A, od); view.s = s; view.x = x; view.y = y; } if (melt >= 1) from = null;
    if (sit) { const r = sm(0.40, 0.62, X.rub); if (r < 0.98) figure('seat', A, nw * (1 - sm(0.5, 1, r))); if (r > 0.02) figure('rub', A, nw * sm(0, 0.5, r)); } else figure(kit, A, nw); const d = performance.now() - t0; ms.n++; ms.sum += d; ms.max = Math.max(ms.max, d);
  }

  // ---------- Место на экране ----------
  function fit() {                                // место [data-act] держит рисунок целиком; холст шире него на поля pad — под прыжок, палочку и искры
    if (!box) return; const K = KIT[kit], w = box.clientWidth, h = box.clientHeight; if (!w || !h) { view.w = 0; return; } const s = Math.min(w / K.W, h / K.H), k = Math.min(C.DPR, devicePixelRatio || 1), [l, t, r, b] = K.pad, cw = Math.ceil((K.W + l + r) * s), ch = Math.ceil((K.H + t + b) * s), W = Math.round(cw * k), H = Math.round(ch * k); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    Object.assign(cv.style, { width: cw + 'px', height: ch + 'px', left: (w - K.W * s) / 2 - l * s + 'px', top: h - K.H * s - t * s + 'px' }); view = { s, k, w: W, h: H, x: l * s * k, y: t * s * k };
  }
  function aim() { look = null; if (!lookAt || !box) return; const e = $(lookAt), b = box.getBoundingClientRect(); if (!e) return; const q = e.getBoundingClientRect(), K = KIT[kit], hx = b.left + (b.width - K.W * view.s) / 2 + K.head[0] * view.s, hy = b.bottom - (K.H - K.head[1]) * view.s, dx = q.left + q.width / 2 - hx, dy = q.top + q.height / 2 - hy, d = Math.hypot(dx, dy) || 1; look = [cl(dx / d * 1.15, -1, 1), cl(dy / d * 1.15, -1, 1)]; }
  const feet = () => { const r = box.getBoundingClientRect(), K = KIT[kit]; return { x: r.left + r.width / 2 + (K.foot[0] - K.W / 2) * view.s, y: r.bottom - (K.H - K.foot[1]) * view.s, s: view.s * K.S, at: performance.now() }; };
  function mount(b) {
    const a = b.dataset.act, k = ACT[a] || 'stand', fresh = !box; if (a !== act || fresh) { if (a !== act) { idle = { at: 0 }; since = clock; look = null; lookAt = null; moves = moves.filter((q) => q.n === 'wave'); DO.next = clock + 0.9; nextFlip = clock + 1.1; flip = null; if (a !== 'win' && a !== 'gear') jump = null; } if (a === 'home') DO.fun = clock + 2.6; if (a === 'win') idle = { at: clock + 0.35 }; act = a; }
    if (b.dataset.of && b.dataset.of !== of) { if (of && !fresh) idle = { at: clock + 1.5, k: 'at' }; of = b.dataset.of; }
    if (k !== kit) { from = fresh ? null : { kit }; melt = fresh ? 1 : 0; kit = k; sparks = []; X.rub = Vx.rub = 0; if (from) { X.sink = 30; Vx.sink = -260; puff = true; } } box = b; b.append(cv); fit(); if (b.dataset.look) lookAt = b.dataset.look; aim(); if (!raf && !frozen) { last = performance.now(); raf = requestAnimationFrame(loop); } if (fresh) { for (let i = 0; i < 40; i++) step(1 / 60); } draw();
    if (lastRect && performance.now() - lastRect.at < 500 && cv.animate && !calmQ.matches && b.dataset.glide !== '0') { const n = feet(), dx = lastRect.x - n.x, dy = lastRect.y - n.y, z = lastRect.s / n.s; if (Math.hypot(dx, dy) > 3 || Math.abs(z - 1) > 0.02) { const K = KIT[kit]; cv.style.transformOrigin = `${(K.pad[0] + K.foot[0]) * view.s}px ${(K.pad[1] + K.foot[1]) * view.s}px`; cv.animate([{ transform: `translate(${dx}px,${dy}px) scale(${z})` }, { transform: 'none' }], { duration: C.GLIDE * 1000, easing: 'cubic-bezier(.3,.9,.3,1)' }); } }
    lastRect = feet(); setTimeout(() => { if (box === b && b.isConnected) { fit(); aim(); lastRect = feet(); } }, 380);
  }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
  function scan() {                               // экран сменился: есть место — переехать, нет — встать
    if (screen === 'pause' && !$('#ui [data-act]')) { const s = $('#pausev .scroll'); if (s) s.insertAdjacentHTML('beforebegin', `<div class="hero seatp" data-act="calm">${stillHero('calm')}</div>`); }
    const b = $('#ui [data-act]'); if (b === box && b && b.contains(cv)) return; if (lastRect && box) lastRect.at = performance.now(); if (!b || !ok) { box = null; stop(); cv.remove(); return; } mount(b);
  }
  function loop(now) { raf = 0; if (!box || !box.isConnected || frozen || !ok) return; raf = requestAnimationFrame(loop); if (document.hidden) { last = now; return; } const real = Math.min(0.1, Math.max(0, (now - last) / 1000)); if (real < 0.004) return; last = now; for (let left = real; left > 0.0005;) { const d = Math.min(left, 1 / 60); step(d); left -= d; } draw(); }
  function start() { new MutationObserver(scan).observe($('#ui'), { childList: true }); addEventListener('resize', () => { fit(); aim(); draw(); }); setInterval(() => { if (box && box.isConnected) { const w = view.w, s = view.s; fit(); if (view.w !== w || view.s !== s) { aim(); draw(); } } }, 800); scan(); }
  addEventListener('DOMContentLoaded', start, { once: true });
  return {
    get ok() { return ok; }, scan: () => scan(), act: (n, v) => { if (MOVE[n]) { MOVE[n](v); log('hero', { move: n, ...(v && { of: v }) }); } }, look: (q) => { const was = lookAt; lookAt = q; aim(); return was !== q; }, load: (list) => list.map((n) => img(`${UI}${n}.webp`).p),
    freeze: (on) => { frozen = on; if (on) stop(); else if (box && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); } }, drive: (sec) => { for (let left = sec; left > 0.0005; left -= 1 / 60) step(Math.min(left, 1 / 60)); draw(); }, stat: (zero) => { const o = { act, kit, on: !!raf, frames: ms.n, avg: +(ms.sum / (ms.n || 1)).toFixed(3), max: +ms.max.toFixed(2), px: [cv.width, cv.height], tex: TEX.size }; if (zero) ms.n = ms.sum = ms.max = 0; return o; }, gl: () => gl, x: X,
  };
})();
