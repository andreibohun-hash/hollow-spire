'use strict';
// ---------------------------------------------------------------------------
// Шейдеры «Hollow Spire». Общий свет и туман для замка, чудовищ и палочки: всё считается в линейном HDR,
// тон и цвет собирает последний проход (COMPOSITE). Четыре запечённых света живут множителями:
// uSkyK — месяц, uFireK — камины и жаровни, uNeonK — проклятие (изумруд), uLampK — свечи.
// ---------------------------------------------------------------------------
const GL_COMMON = `
#ifndef TORK
#define TORK 1.
#endif
precision highp float; precision highp int; precision highp sampler2DArray;
uniform float uT; uniform vec3 uCam; uniform float uSkyK, uFireK, uNeonK, uLampK, uFlash; uniform vec3 uFlashD, uAmbU, uAmbD;
uniform vec3 uMuzP, uMuzC, uBoomP, uBoomC, uTorP, uTorD, uTorC, uFogC; uniform float uFogK; uniform vec4 uEvD[6]; uniform vec3 uEvC[6];
float sst(float a, float b, float x) { x = clamp((x - a) / (b - a), 0., 1.); return x * x * (3. - 2. * x); }   // своя: встроенная не определена при a > b
const vec3 FIRE = vec3(1., .40, .11), CURSE = vec3(.07, 1., .40), LAMP = vec3(1., .60, .245), MOONC = vec3(.50, .69, 1.), MOOND = vec3(.466, .752, -.466);
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.), f.x), f.y); }
float fb(vec2 p) { return ns(p) * .5 + ns(p * 2.13 + 7.1) * .27 + ns(p * 4.31 + 3.7) * .15 + ns(p * 8.7 + 1.3) * .08; }
vec3 bumpN(vec3 N, vec3 nm, vec3 p, vec2 uv) { vec3 q0 = dFdx(p), q1 = dFdy(p); vec2 s0 = dFdx(uv), s1 = dFdy(uv); vec3 a = cross(q1, N), b = cross(N, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float m = max(dot(T, T), dot(B, B)); return normalize((T * nm.x + B * nm.y) * (m > 0. ? inversesqrt(m) : 0.) + N * nm.z); }
vec3 unpackN(vec2 t, float k) { vec2 q = (t * 2. - 1.) * k; return vec3(q, sqrt(max(.05, 1. - dot(q, q)))); }
float ggx(vec3 n, vec3 v, vec3 l, float r) { vec3 h = normalize(v + l); float a = r * r, a2 = a * a, nh = max(dot(n, h), 0.), d = nh * nh * (a2 - 1.) + 1., lh = max(dot(l, h), .05); return a2 / (3.1416 * d * d * max(.1, lh * lh) * (r * 4. + 2.)); }
// точечный свет: рассеянная часть + блик
void pt(vec3 P, vec3 C, vec3 w, vec3 n, vec3 v, float r, float wrap, float f0, inout vec3 D, inout vec3 S) { vec3 l = P - w; float d2 = dot(l, l); l *= inversesqrt(d2); vec3 c = C / (d2 + .35); float nl = dot(n, l); D += c * max(0., (nl + wrap) / (1. + wrap)); nl = max(nl, 0.); S += c * nl * ggx(n, v, l, r) * (f0 + (1. - f0) * pow(1. - max(dot(normalize(v + l), v), 0.), 5.)) * 3.1416; }
// живой свет: вспышка заклинания, взрыв и огонёк на кончике палочки (мягкий широкий конус)
void live(vec3 w, vec3 n, vec3 v, float r, float wrap, float f0, inout vec3 D, inout vec3 S) {
  if (uMuzC.r > .001) { vec3 q = uMuzP - w; float m = dot(q, q); pt(uMuzP, uMuzC * TORK * m / (m + 1.6), w, n, v, r, wrap, f0, D, S); }
  if (uBoomC.r + uBoomC.g > .001) pt(uBoomP, uBoomC, w, n, v, r, wrap, f0, D, S);
  vec3 l = uTorP - w; float d2 = dot(l, l), d = sqrt(d2); l /= d; float c = dot(-l, uTorD), cone = sst(.90, .995, c) * .8 + sst(.70, .95, c) * .2; vec3 tc = uTorC * TORK * cone / (d2 * .55 + 11. + 14. * exp(-d * .45)); float nl = max(dot(n, l), 0.); D += tc * (nl * .85 + .06); S += tc * nl * ggx(n, v, l, r) * f0 * 3.1416; }
vec3 env(vec3 r, float rough) { vec3 c = mix(uAmbD, uAmbU, sst(-.35, .75, r.y)) * .8 + vec3(.5, .6, .8) * uFlash * .06 * max(r.y, 0.); float k = 1.6 / (rough * rough + .012); for (int i = 0; i < 6; i++) c += uEvC[i] * exp(k * (dot(r, uEvD[i].xyz) - 1.)) * (k * .055 + .10); return c; }
vec3 fogIt(vec3 c, vec3 w) { vec3 d = w - uCam; float m = length(d); d /= m; float h = mix(1., .42, sst(0., 18., w.y)), f = 1. - exp(-uFogK * m * h - uFogK * uFogK * m * m * .55 * h); vec3 g = uFogC * (1. + .45 * d.y) + vec3(.55, .66, .9) * uFlash * .05; g += FIRE * uFireK * .012 * pow(max(0., dot(d, uEvD[0].xyz)), 14.) + CURSE * uNeonK * .0045 * sst(-52., -96., w.z); return mix(c, g, clamp(f, 0., 1.)); }
// проклятие: клубящийся изумрудный огонь в плоскости p
vec3 curse(vec2 p, float t) { float a = fb(p * 1.6 + vec2(0., -t * .9)), b = fb(p * 3.1 + vec2(a * 2.2, -t * 1.7) + 4.); float r = sst(.30, .85, a * .55 + b * .6); return vec3(.012, .16, .07) + CURSE * r * r * 2.6 + vec3(.55, 1., .72) * pow(r, 7.) * 5.; }
`;
const VS_STATIC = `
in vec3 position; in vec4 aNor; in vec4 aDir; in vec2 aUv; uniform float uT;
#ifdef LM
in vec2 aLm; out vec2 vLm;
#else
in vec4 aC0; in vec4 aC1; out vec4 vC0; out vec4 vC1;
#endif
#ifdef MOVE
uniform mat4 uMv;
#endif
uniform mat4 viewMatrix, projectionMatrix; out vec3 vW; out vec3 vN; out vec3 vD; out vec2 vUv; flat out float vL;
void main() { vW = position; vN = aNor.xyz / 127.; vL = aNor.w; vD = aDir.xyz / 127.; vUv = aUv;
#ifdef LM
  vLm = aLm;
#else
  vC0 = aC0; vC1 = aC1;
#ifdef CLOTH
  if (abs(vL - 8.) < .5) { float k = 1. - aUv.y, s = position.x * 1.7 + position.z * .9; k *= k; vW.z += k * (.085 * sin(uT * 1.1 + s) + .045 * sin(uT * 2.3 + s * 2. + k * 4.)); vW.x += k * .05 * sin(uT * .8 + s * 1.3); vN = normalize(vN + vec3(k * .35 * cos(uT * 1.1 + s + position.x * 6.), 0., 0.)); }
#endif
#endif
#ifdef MOVE
  vW = (uMv * vec4(vW, 1.)).xyz; vN = mat3(uMv) * vN; vD = mat3(uMv) * vD;
#endif
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`;
const FS_STATIC = GL_COMMON + `
in vec3 vW; in vec3 vN; in vec3 vD; in vec2 vUv; flat in float vL; uniform sampler2DArray tD, tN; uniform vec4 uScale;
#ifdef LM
in vec2 vLm; uniform sampler2D tLs, tLd, tH, tRe; uniform mat4 uReM; uniform float uReOn;
#else
in vec4 vC0; in vec4 vC1;
#endif
#ifdef CLOTH
uniform vec4 uRift[3];
#endif
out vec4 o;
void main() {
  vec2 u = vUv; vec3 glow = vec3(0.);
#ifdef CLOTH
  if (vL > 8.5) {                                   // живой портрет: дышит, качает головой, моргает светом; через проклятый лезет изумруд
    vec2 c = floor(u * vec2(4., 2.)), p = u * vec2(4., 2.) - c; float s = h21(floor(vW.zy * 1.3) + c * 7.) * 40.; float hd = sst(.30, .72, p.y), br = sin(uT * 1.25 + s); p.x += hd * (.014 * sin(uT * .43 + s) + .007 * sin(uT * 1.07 + s * 3.)); p.y += hd * .006 * br + (1. - hd) * .004 * br * sst(.0, .3, p.y); p.y += .004 * sin(p.x * 9. + uT * .6 + s) * hd; u = (c + clamp(p, .008, .992)) / vec2(4., 2.);
    for (int i = 0; i < 3; i++) if (uRift[i].w > .01) { vec3 q = vW - uRift[i].xyz; float d = length(q * vec3(0., .75, 1.)); if (abs(q.y) > 1.3 || abs(q.z) > 1.1) continue; float k = sst(1.5, .2, d + (1. - uRift[i].w) * 1.5); glow += curse(q.zy * 1.6, uT * 1.6) * k * 1.6; }
  }
#endif
  vec3 N = normalize(vN), V = normalize(uCam - vW), uv = vec3(u, vL); vec3 alb = texture(tD, uv).rgb, nt = texture(tN, uv).rgb; float rough = nt.b;
  float mac = fb(vW.xz * .55 + vW.y * vec2(.37, .61)); alb *= .70 + .56 * mac;
#ifdef LM
  vec3 ls = texture(tLs, vLm).rgb, ld = texture(tLd, vLm).rgb; vec3 sky = ls * ls * uScale.x; vec3 dyn = ld * ld * uScale.yzw;
#else
  vec3 sky = vC0.rgb * vC0.rgb * uScale.x, dyn = vec3(vC0.a, vC1.rg); dyn *= dyn * uScale.yzw;
#endif
  vec3 n = bumpN(N, unpackN(nt.rg, 1.35), vW, vUv);
  float out_ = sst(-52.6, -53.4, vW.z), up = sst(.42, .85, N.y);
#ifndef LM
  if (out_ > 0. && up > .01) { float sn = up * sst(.36, .52, fb(vW.xz * 1.9 + 3.) + n.y * .12); alb = mix(alb, vec3(.44, .50, .60), sn * .9); rough = mix(rough, .75, sn); n = normalize(mix(n, N, sn * .6)); }   // снег на всём, что смотрит вверх
#endif
  vec3 D = normalize(vD + N * .001); float flat_ = max(dot(N, D), .22), k = mix(1., max(dot(n, D), 0.) / flat_, .88);
  vec3 E = sky * uSkyK * mix(3.0, 2.0, out_) / (1. + dot(sky, vec3(.3, .5, .2)) * mix(1.3, 2.9, out_)) + FIRE * dyn.x * uFireK * mix(.80, .42, out_) + CURSE * dyn.y * uNeonK * 1.2 + LAMP * dyn.z * uLampK * 1.55, spec = vec3(0.);
  float open = clamp(dot(sky, vec3(1.)) * 3.2, 0., 1.);
  vec3 dif = E * k + (uAmbU * .5 + uAmbD * .5) * .55 + vec3(.55, .68, 1.) * uFlash * open * (.18 + .7 * max(dot(n, uFlashD), 0.));
  spec += E * k * ggx(n, V, D, max(rough, .16)) * .045 * 3.1416; live(vW, n, V, max(rough, .2), 0., .045, dif, spec);
  vec3 col; float nv = max(dot(n, V), 0.);
#ifdef LM
  if (vL < 1.5 && N.y > .7) {                       // пол: в замке полированный камень, снаружи плиты под снегом и льдом
    vec4 q = uReM * vec4(vW, 1.); vec2 ru = q.xy / q.w; float far = sst(2., 30., length(vW - uCam)), wet = 1., sn = 0.;
    if (vL > .5) { float hgt = texture(tH, vUv).r, low = fb(vW.xz * vec2(.42, .30) + 3.1), path = sst(.4, 2.6, abs(vW.x + .5 * sin(vW.z * .35))); sn = sst(.38, .56, low + .16 * path - hgt * .16 + .10 * fb(vW.xz * 5.)) ; wet = sst(.50, .30, low) * .6 * (1. - sn); float g = ns(vW.xz * 38.); alb = mix(alb, vec3(.58, .66, .80) * (.86 + .14 * g), sn); rough = mix(mix(rough, .12, wet), .62, sn); n = normalize(mix(n, vec3((ns(vW.xz * 7.) - .5) * .34, 1., (ns(vW.xz * 7. + 5.) - .5) * .34), sn)); if (g > .965) spec += E * sn * 1.6 * step(.97, h21(floor(vW.xz * 60. + V.xz * 9.))); }
    vec2 dst = (n.xz - N.xz) * vec2(.10, .30) * mix(1., .35, far); float lod = .6 + rough * 6.5;
    vec3 re = textureLod(tRe, ru + dst, lod).rgb * .5 + textureLod(tRe, ru + dst * 1.6 + vec2(0., .014), lod + .7).rgb * .3 + textureLod(tRe, ru + dst * .5 - vec2(0., .016), lod + .7).rgb * .2; float F = .045 + .955 * pow(1. - max(dot(N, V), 0.), 3.7); re = mix(re, env(reflect(-V, n), .5), 1. - uReOn);
    col = alb * dif + spec * 1.6 + re * F * (vL < .5 ? sst(.75, .15, rough) * 1.05 : wet * .9);
  } else
#endif
  { float F = .04 + .96 * pow(1. - nv, 5.), occ = clamp(dot(E, vec3(1.6)) + .12, 0., 1.); col = alb * dif + spec * 1.5 + env(reflect(-V, n), rough) * F * occ * .9; }
#ifdef CLOTH
  if (vL > 8.5) col = mix(col * 3.2, glow,   clamp(dot(glow, vec3(.6)), 0., 1.));
#endif
#ifdef BMAT
  if (abs(vL - 7.) < .5 || abs(vL - 10.) < .5) { vec3 r = reflect(-V, n); float al = dot(alb, vec3(.4)); alb = mix(vec3(.46, .27, .13), vec3(.62, .43, .24), sst(.10, .28, al)) * (.25 + 1.9 * al); col = alb * dif * .40 + alb * (env(r, max(rough, .34)) * 1.0 * clamp(dot(E, vec3(1.2)) + .10, 0., 1.) + min(spec * 7., vec3(1.1))); }   // золото и бронза
  if (abs(vL - 9.) < .5) col += alb * LAMP * dyn.z * uLampK * 1.6;                                                                  // воск светится насквозь
#endif
  o = vec4(fogIt(col, vW), 1.);
}`;
// Витражи, горящие окна, проклятый свет, угли (слой: 0 витраж, 1 окно, 2 проклятие, 3 угли)
const FS_EMIT = GL_COMMON + `
in vec3 vW; in vec3 vN; in vec3 vD; in vec2 vUv; flat in float vL; in vec4 vC0; in vec4 vC1; uniform sampler2D tGl; out vec4 o;
void main() { vec3 N = normalize(vN), V = normalize(uCam - vW), c; float nv = max(dot(N, V), 0.);
  if (vL < .5) { vec3 g = texture(tGl, vUv).rgb; g = g * g * (g * .35 + .65); float px = ns(vUv * 150.) * .5 + ns(vUv * 47.) * .7 + .35; vec3 L = N.x < -.5 ? MOONC * 5.2 : N.x > .5 ? MOONC * 1.5 : vW.z > -30. ? vec3(1., .80, .62) * 1.7 : vW.z > -60. ? MOONC * 3.4 : mix(vec3(.75, .85, 1.) * 1.6, CURSE * 3.2 + .4, .55 + .25 * sin(uT * .9)) * uNeonK;
    c = g * px * (L * (vW.z < -60. ? 1. : uSkyK) + vec3(.8, .9, 1.2) * uFlash * 5.) + vec3(.004) + env(reflect(-V, N), .2) * .10; }
  else if (vL < 1.5) { vec2 p = vW.xy * vec2(1., 1.) + vW.z; float bar = sst(.05, .09, abs(fract(p.x * 1.6) - .5)) * sst(.04, .08, abs(fract(vW.y * 1.25) - .5)); c = vec3(1., .52, .17) * (1.1 + .5 * ns(vec2(uT * 2.3, floor(p.x * .5)))) * (.12 + .88 * bar) * (.55 + .45 * ns(vW.xy * .9)) * 1.7 * mix(1., uLampK, .5); }
  else if (vL < 2.5) { vec2 p = vW.xy - vec2(0., 2.7); float r = length(p * vec2(1., .72)), a = atan(p.y, p.x); vec2 q = vec2(a * 1.3 + log(r + .2) * 2.2 - uT * .35, log(r + .15) * 2.4 - uT * .5); c = curse(q, uT * .6) * sst(3.4, .4, r) * 1.25 * uNeonK + vec3(.02, .16, .07); c *= .35 + .65 * sst(.15, 1.7, r) ; c += vec3(.5, 1., .7) * .9 * sst(.9, .0, r) * (.6 + .4 * sin(uT * 1.7)); }
  else { float a = fb(vW.zx * 9. + vec2(0., uT * .06)), b = fb(vW.zx * 21. - uT * .1); c = vec3(.012, .006, .004) + vec3(1., .20, .03) * sst(.42, .72, a * .6 + b * .5) * (1.8 + 1.2 * sin(uT * 2.1 + a * 20.)) * uFireK; }
  o = vec4(fogIt(c, vW), 1.); }`;
const VS_CHAR = `
in vec3 position; in vec4 aNor; in vec2 aUv;
#ifdef SKIN
in vec4 aJo; in vec4 aWe; uniform highp sampler2D tBone; uniform float uSlot, uFlut, uT, uSeed;
#endif
uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec3 vW; out vec3 vN; out vec3 vR; out vec2 vUv; out float vHy;
void main() { vec4 p = vec4(position, 1.); vec3 n = aNor.xyz; vR = position; vUv = aUv;
#ifdef SKIN
  if (uFlut > 0.) { float k = max(0., .95 - position.y) * uFlut; k *= k; float a = atan(position.x, position.z), s = uSeed; p.xyz += vec3(sin(a), 0., cos(a)) * k * .10 * (sin(a * 5. + uT * 4.6 + s) * .6 + sin(a * 9. - uT * 6.3 + position.y * 11.) * .4) + vec3(0., 0., -k * .16 * (1. + .4 * sin(uT * 3.1 + s))); }   // подол летит за шагом
  int s = int(uSlot); vec4 a = vec4(0.), b = a, c = a; for (int i = 0; i < 4; i++) { int j = int(aJo[i] + .5) * 3; float w = aWe[i]; if (w > .001) { a += texelFetch(tBone, ivec2(j, s), 0) * w; b += texelFetch(tBone, ivec2(j + 1, s), 0) * w; c += texelFetch(tBone, ivec2(j + 2, s), 0) * w; } }
  p = vec4(dot(a, p), dot(b, p), dot(c, p), 1.); n = vec3(dot(a.xyz, n), dot(b.xyz, n), dot(c.xyz, n));
#endif
  vec4 w = modelMatrix * p; vW = w.xyz; vHy = p.y; vN = mat3(modelMatrix) * n; gl_Position = projectionMatrix * viewMatrix * w;
#ifdef GUN
  gl_Position.z = (gl_Position.z / gl_Position.w * .03 - .97) * gl_Position.w;   // палочка всегда поверх мира
#endif
}`;
// Чудовище: раны — тлеющие дыры, смерть — рассыпание в искры (uDis), прожилки проклятия (uVein), глаза (uEye)
const FS_CHAR = GL_COMMON + `
in vec3 vW; in vec3 vN; in vec3 vR; in vec2 vUv; in float vHy; uniform sampler2D tB, tNr, tM; uniform vec3 uLp[4], uLc[4]; uniform vec4 uWo[8], uEye; uniform float uBurn, uChar, uHit, uSeed, uDis, uVein, uTop, uSkinY; uniform vec3 uTint, uHueC; out vec4 o;
float n3(vec3 p, float k) { return fb(p.xy * k + p.z * k * .7) * .5 + fb(p.zy * k * 1.1 - p.x * k * .6 + 5.) * .5; }
void main() { float dg = 0.;
  if (uDis > 0.) { float h = vR.y / uTop, m = n3(vR, 7.) * .75 + n3(vR, 23.) * .25, q = uDis * 1.55 - .28 - (1. - h) * .30; float d = m - q; if (d < 0.) discard; dg = sst(.060, .0, d); }
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N; vec3 V = normalize(uCam - vW), alb = texture(tB, vUv).rgb, nt = texture(tNr, vUv).rgb; alb *= alb; float g0 = dot(alb, vec3(.3, .59, .11)); alb = mix(alb, g0 * uHueC * 2.2, .55 * step(.001, uHueC.r + uHueC.g)) * uTint; vec3 n = bumpN(N, unpackN(nt.rg, 1.25), vW, vUv); float met = texture(tM, vUv).r, rough = clamp(nt.b * mix(.55, .80, met) + mix(.40, .10, met), .26, .95), hole = 0., rim = 0.;
  for (int i = 0; i < 8; i++) { if (uWo[i].w <= 0.) continue; float d = length(vR - uWo[i].xyz) / uWo[i].w; if (d > 2.4) continue; d += (ns(vR.xy * 55. + float(i)) + ns(vR.zy * 90.) - 1.) * .55; hole = max(hole, sst(1.05, .75, d)); rim = max(rim, sst(1.75, 1.0, d) * sst(.55, 1.0, d)); }
  alb = mix(alb, vec3(.010, .009, .008), max(hole, rim * .6)); float ch = uChar * sst(.75, .30, fb(vR.xy * 9. + vR.z * 7.) + (1. - uChar) * .5); alb = mix(alb, vec3(.010, .009, .008), ch); met *= 1. - max(hole, ch);
  float ao = .55 + .45 * sst(-.6, .5, n.y + N.z * .4), f0 = mix(.045, .55, met);
  vec3 D = vec3(0.), S = vec3(0.); for (int i = 0; i < 4; i++) pt(uLp[i], uLc[i], vW, n, V, rough, .18, f0, D, S); live(vW, n, V, rough, .10, f0, D, S);
  D += mix(uAmbD, uAmbU, n.y * .5 + .5) * 1.5 * ao + vec3(.5, .65, 1.) * uFlash * (.06 + .5 * max(dot(n, uFlashD), 0.)); float ml = max(dot(n, MOOND), 0.), mk = uSkyK * mix(.10, .42, sst(-52., -56., vW.z)); D += MOONC * ml * mk; S += MOONC * ml * ggx(n, V, MOOND, rough) * f0 * mk * 3.;
  float nv = max(dot(n, V), 0.), F = f0 + (1. - f0) * pow(1. - nv, 5.); vec3 tint = mix(vec3(1.), alb * 2.2 + .12, met); vec3 c = alb * D * ao * 1.3 * (1. - met * .7) + S * tint * mix(.62, .85, met) * ao + env(reflect(-V, n), rough) * F * tint * ao * mix(.55, 2.6, met);
  c += CURSE * uNeonK * pow(1. - nv, 3.) * .035 * (.4 + .6 * sst(.0, 1.2, vHy));      // изумрудный контур отделяет силуэт от темноты
  if (uVein > 0.) { float a = abs(fb(vR.xy * 5.2 + vR.z * 3.1 + 2.) - .5), b = abs(fb(vR.zy * 6.3 - vR.x * 2.7) - .5), v = sst(.020, .003, min(a, b)) * sst(.50, .66, n3(vR, 2.7)); c += CURSE * v * uVein * (1.6 + .8 * sin(uT * 2.2 + vR.y * 5. + uSeed)); }
  if (uEye.w > 0.) { vec3 q = vec3(abs(vR.x) - uEye.x, vR.yz - uEye.yz); float d = dot(q, q) / (uEye.w * uEye.w); float hb = sst(.1, .35, uBurn); c += (mix(vec3(.6, 1., .75), vec3(1., .80, .45), hb) * exp(-d * 5.) * 7. + mix(CURSE, FIRE, hb) * exp(-d * .9) * 1.0) * (1. - uDis); }
  float em = uBurn * sst(.47, .80, fb(vR.xy * vec2(17., 8.) + vec2(vR.z * 11., -uT * 1.5)) + .16 * sst(1.3, .1, vR.y)); c += mix(vec3(.9, .20, .03), vec3(1., .55, .16), em) * em * 1.7 + vec3(1., .72, .32) * uHit * .055 * (.4 + pow(1. - nv, 2.) * 3.);
  c += mix(vec3(1., .62, .20), CURSE, .35) * rim * 1.7 * (.7 + .3 * sin(uT * 9. + vR.y * 40.)) + CURSE * hole * .10; c = mix(c, vec3(.012, .010, .009), sst(.0, .5, dg)); c += mix(CURSE * 1.3, vec3(1., .52, .14) * 1.6, .5 + .5 * sin(vR.y * 5. + uSeed)) * dg * dg * 2.6; o = vec4(fogIt(c, vW), 1.); }`;
const FS_GUN = GL_COMMON + `
in vec3 vW; in vec3 vN; in vec3 vR; in vec2 vUv; in float vHy; uniform sampler2D tB, tNr, tM; uniform vec3 uLp[4], uLc[4]; uniform vec3 uTint, uEmis; uniform float uMetK, uRoK, uFlat, uRune, uRuneN; uniform vec3 uRuneC; out vec4 o;
void main() { vec3 N = normalize(vN), wp = vW; if (!gl_FrontFacing) N = -N; vec3 V = normalize(uCam - wp), alb = uTint, n = N; float rough = .5, met = 0.; vec3 em = uEmis;
  if (uFlat < .5) { alb = texture(tB, vUv).rgb; alb *= alb * uTint; vec3 nt = texture(tNr, vUv).rgb; n = bumpN(N, unpackN(nt.rg, 1.15), wp, vUv); rough = nt.b; vec3 m = texture(tM, vUv).rgb; met = m.r;
#ifdef RUNE
    if (m.g > .05) { float id = m.b * 32., on = step(id, uRune * uRuneN + .01), pu = .75 + .25 * sin(uT * 3. + id * 1.7); em += uRuneC * m.g * mix(.05, 3.4 * pu, on); }   // руны на древке: горят по остатку заряда
#endif
  } else { rough = uRoK; met = uMetK; }
  float sm = fb(vR.zy * 38.) * .5 + fb(vR.xz * 90.) * .5; rough = clamp(rough + (sm - .5) * .12, .12, .95);
  vec3 f0 = mix(vec3(.045), alb, met), D = vec3(0.), S = vec3(0.); float f = max(f0.r, max(f0.g, f0.b));
  for (int i = 0; i < 4; i++) pt(uLp[i], uLc[i], wp, n, V, rough, .12, 1., D, S); if (uMuzC.r > .001) pt(uMuzP, uMuzC * .20, wp, n, V, rough, .1, 1., D, S); if (uBoomC.r + uBoomC.g > .001) { vec3 q = uBoomP - wp; float m = dot(q, q); pt(uBoomP, uBoomC * .7 * m * m / (m * m + 40.), wp, n, V, rough, .1, 1., D, S); }
  D += mix(uAmbD, uAmbU, n.y * .5 + .5) * 2.2 + vec3(.5, .65, 1.) * uFlash * (.06 + .4 * max(n.y, 0.)); float ml = max(dot(n, MOOND), 0.); D += MOONC * ml * .16 * uSkyK; S += MOONC * ml * ggx(n, V, MOOND, rough) * .8 * uSkyK;
  vec3 F = f0 + (max(vec3(1. - rough), f0) - f0) * pow(1. - max(dot(n, V), 0.), 5.); vec3 c = alb * (1. - met) * D + S * f0 * .55 + env(reflect(-V, n), rough) * F * 2.0 + em;
#ifndef GUN
  c = fogIt(c, vW);
#endif
  o = vec4(c, 1.); }`;
const FS_SKY = GL_COMMON + `
in vec2 vQ; uniform mat3 uC2W; uniform vec2 uTan; out vec4 o;
void main() { vec3 d = normalize(uC2W * vec3(vQ * uTan, -1.)); float y = max(d.y, 0.); vec2 p = d.xz / (y + .22) * 1.15; vec2 w = vec2(uT * .008, uT * .003); float a = fb(p * 1.2 + w), b = fb(p * 2.9 + w * 2.3 + a * .9), cl = sst(.40, .82, a * .62 + b * .42); vec3 M = normalize(vec3(.215, .50, -.84)); float md = dot(d, M), ang = acos(clamp(md, -1., 1.));
  vec3 c = mix(vec3(.0050, .0078, .0165), vec3(.026, .036, .060), sst(.5, .0, y)); vec2 g = floor(d.xz / (abs(d.y) + .35) * 150.); float st = step(.9965, h21(g)) * h21(g + 7.); c += vec3(.8, .9, 1.) * st * .55 * (.6 + .4 * sin(uT * 2. + st * 90.)) * sst(.04, .3, y);
  vec2 mp = vec2(dot(d, normalize(cross(M, vec3(0., 1., 0.)))), d.y - M.y) / .072; float R = length(mp); float cr = fb(mp * 1.7 + 3.) * .6 + fb(mp * 4.1) * .4; c += sst(1.03, .97, R) * MOONC * mix(vec3(1.), vec3(1.25, 1.12, .95), .45) * (.10 + .30 * sst(.32, .62, cr)); c += MOONC * (.13 * exp(-ang * 11.) + .045 * exp(-ang * 2.6));
  vec3 cc = mix(vec3(.010, .014, .024), MOONC * (.10 + .9 * exp(-ang * 4.)) * .42, .35 + .65 * b); c = mix(c, cc, cl * .86); c += CURSE * .022 * uNeonK * exp(-abs(d.x) * 5.) * sst(.75, .1, y) * (.5 + b); c *= uSkyK; c += vec3(.55, .66, 1.) * uFlash * (.03 + .5 * pow(b, 2.)); o = vec4(mix(c, uFogC * 1.1, sst(.22, .0, d.y) * .8), 1.); }`;
const VS_QUAD = `in vec3 position; out vec2 vQ; void main() { vQ = position.xy; gl_Position = vec4(position.xy, .99999, 1.); }`;
// Частицы: одна отрисовка на всё, цвет умножен на прозрачность (add = 1 — чистое свечение)
const VS_FX = `in vec3 position; in vec4 iP; in vec4 iR; in vec4 iC; uniform mat4 viewMatrix, projectionMatrix; out vec2 vU, vL; out vec4 vC; out float vA, vS; out vec3 vW;
void main() { vL = position.xy * 2.; vS = iR.z; vec4 v = viewMatrix * vec4(iP.xyz, 1.); float c = cos(iR.x), s = sin(iR.x); vec2 q = position.xy * vec2(1., iR.y); float st = step(13.5, vS) * step(vS, 14.5); q *= 1. + 2.6 * st; if (iR.y == 1.) { c = mix(c, 1., st); s *= 1. - st; } v.xy += mat2(c, s, -s, c) * q * iP.w; vec2 cell = vec2(mod(iR.z, 4.), floor(iR.z / 4.)); vU = (cell + position.xy * .485 + .5) / 4.; vC = iC; vA = iR.w; vW = iP.xyz; gl_Position = projectionMatrix * v; }`;
const FS_FX = GL_COMMON + `in vec2 vU, vL; in vec4 vC; in float vA, vS; in vec3 vW; uniform sampler2D tFx; out vec4 o; void main() { if (vA > 1.5) { float d = length(vL), h = .014 / (d * d + .012) * pow(max(0., 1. - d), 2.2); o = vec4(vC.rgb * h, 0.); return; } vec4 t = texture(tFx, vU); float a = t.a * vC.a; vec3 c = vC.rgb; if (abs(vS - 14.) < .5) { vec2 q = abs(vL); float d = length(vL); a = vC.a * (exp(-d * d * 26.) + .55 * exp(-q.x * 26. - q.y * 4.2) + .55 * exp(-q.y * 26. - q.x * 4.2)) * sst(1., .5, d); } /* искра — четырёхлучевая звёздочка */ if (vS < .5 || vS == 3. || vS == 15.) a *= sst(1., .45, length(vL)); float f = exp(-uFogK * length(vW - uCam)); o = vec4(c * a * mix(f, 1., .35), a * (1. - vA)); }`;
const VS_FIRE = `in vec3 position; in vec4 iP; in vec4 iR; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uCam; out vec2 vU; out vec4 vR; out vec3 vW;
void main() { vec3 f = uCam - iP.xyz; f.y = 0.; f = normalize(f); vec3 r = vec3(f.z, 0., -f.x), w = iP.xyz + r * position.x * iP.w * iR.x * iR.w + vec3(0., 1., 0.) * (position.y + .5) * iP.w * iR.y; vU = position.xy + .5; vR = iR; vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`;
// Огонь по кадрам: seed ≥ 100 — изумрудное пламя проклятия; взрыв берёт оттенок uTone (0 огонь, 1 зелье, 2 искра)
const FS_FIRE = GL_COMMON + `in vec2 vU; in vec4 vR; in vec3 vW; uniform sampler2D tF, tX; uniform float uBoomA, uTone; out vec4 o;
float fr(sampler2D t, vec2 u, float i, vec2 g) { i = mod(i, g.x * g.y); vec2 c = vec2(mod(i, g.x), g.y - 1. - floor(i / g.x)); return texture(t, (c + clamp(u, .01, .99)) / g).r; }
void main() { float l; vec2 u = vU; if (uBoomA < 0.) { u.x += (ns(vec2(u.y * 3. - uT * 2.2, vR.z)) - .5) * .10 * u.y; float t = uT * 17. + vR.z * 7.; l = mix(fr(tF, u, floor(t), vec2(8., 3.)), fr(tF, u, floor(t) + 1., vec2(8., 3.)), fract(t)); l *= .86 + .24 * ns(vec2(uT * 9., vR.z)); } else { float t = uBoomA * 15.; l = mix(fr(tX, u, floor(t), vec2(4.)), fr(tX, u, min(15., floor(t) + 1.), vec2(4.)), fract(t)) * 1.25; }
  vec3 A = vec3(1., .16, .018), B = vec3(1., .42, .07), C = vec3(1., .78, .36); if (vR.z >= 99.5 && uBoomA < 0.) { A = vec3(.01, .55, .20); B = vec3(.06, 1., .40); C = vec3(.62, 1., .78); } if (uBoomA >= 0. && uTone > .5) { if (uTone < 1.5) { A = vec3(.50, .04, 1.); B = vec3(.95, .16, 1.); C = vec3(1., .66, 1.); } else { A = vec3(1., .34, .04); B = vec3(1., .66, .20); C = vec3(1., .92, .66); } }
  vec3 c = A * sst(.02, .35, l) + B * sst(.22, .75, l) * 3.4 + C * sst(.62, 1., l) * 4.5; float a = sst(.04, .5, l) * .35; if (uBoomA >= 0.) { float k = sst(.0, .16, uBoomA) * sst(1., .45, uBoomA); c = (A * sst(.03, .40, l) * .9 + B * sst(.40, .85, l) * 1.5 + C * sst(.80, 1.05, l) * 1.9) * mix(.55, 1.15, k); a = sst(.03, .35, l) * .82; } o = vec4(c * mix(1., exp(-uFogK * length(vW - uCam)), .6) * uFireK, a); }`;
// Свечи: парящие качаются, пламя и ореол — одна отрисовка на все огоньки
const GL_BOB = `vec3 bob(vec4 p, float t) { return p.xyz + (p.w < 0. ? vec3(0.) : vec3(.05 * sin(t * .31 + p.w * 5.), .10 * sin(t * .55 + p.w * 9.) + .04 * sin(t * 1.3 + p.w * 3.), .05 * cos(t * .27 + p.w * 7.))); }`;
const VS_CANDLE = GL_BOB + `in vec3 position; in vec3 normal; in vec4 iP; uniform float uT; uniform mat4 viewMatrix, projectionMatrix; out vec3 vW, vN; out float vY, vD; void main() { float h = .65 + .75 * fract(iP.w * 7.31); vec3 b = bob(iP, uT), p = position; p.y *= h; vY = position.y * h; vD = fract(iP.w * 3.7); vW = b + p; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`;
const FS_CANDLE = GL_COMMON + `in vec3 vW, vN; in float vY, vD; out vec4 o; void main() { vec3 N = normalize(vN), V = normalize(uCam - vW); float g = exp(vY * 13.); vec3 a = vec3(.62, .52, .38), c = a * (uAmbU + LAMP * .10 * uLampK + LAMP * .22 * max(-N.y, 0.) * uLampK) + vec3(1., .50, .17) * g * 1.5 * uLampK * (.7 + .3 * max(dot(N, V), 0.)) + a * MOONC * max(dot(N, MOOND), 0.) * .10 * uSkyK; o = vec4(fogIt(c, vW), 1.); }`;
const VS_FLAME = GL_BOB + `in vec3 position; in vec4 iP; in vec2 iS; uniform float uT; uniform mat4 viewMatrix, projectionMatrix; out vec2 vU; out float vS, vK; out vec3 vW; void main() { vec3 b = bob(iP, uT); b.y += .028 * iS.x; vec4 v = viewMatrix * vec4(b, 1.); float d = -v.z, r = .30 * iS.x * (1. + d * .020); v.xy += position.xy * 2. * r; v.z += .03; vU = position.xy * 2. * r / iS.x; vS = abs(iP.w) * 17. + iS.y; vK = 1. / (1. + d * .020); vW = b; gl_Position = projectionMatrix * v; }`;
const FS_FLAME = GL_COMMON + `in vec2 vU; in float vS, vK; in vec3 vW; out vec4 o; void main() { vec2 p = vU / .030; float t = uT * 5. + vS * 9., f = .86 + .22 * ns(vec2(t, vS)); p.x += (ns(vec2(t * .7, vS + 3.)) - .5) * .55 * max(p.y + .6, 0.); p.y /= f; float y = p.y * .5, w = .52 * sqrt(max(0., 1. - pow((y + .10) / .92, 2.))) * mix(1., .18, sst(-.35, .95, y)); float b = sst(1., .25, abs(p.x) / (w + .001)) * step(abs(y + .10), .92); vec3 c = mix(vec3(1., .40, .07) * 5., vec3(1., .82, .46) * 13., b) * b; c += vec3(.10, .22, 1.) * sst(-.55, -.9, y) * b * 1.6; float d = length(vU); c += vec3(1., .46, .15) * (.00038 / (d * d + .0011) + .035 * exp(-d * 13.)) * sst(.30, .10, d) * f; o = vec4(c * uLampK * mix(1., exp(-uFogK * length(vW - uCam)), .7), 0.); }`;
// Лучи месяца из витражей: листы вдоль света, цвет снят с самого витража
const VS_RAY = `in vec3 position; in vec4 aRay; in vec4 aBox; uniform mat4 viewMatrix, projectionMatrix; out vec3 vW; out vec4 vR; flat out vec4 vB; void main() { vW = position; vR = aRay; vB = aBox; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
const FS_RAY = GL_COMMON + `in vec3 vW; in vec4 vR; flat in vec4 vB; uniform sampler2D tGl; out vec4 o; void main() { float v = vR.x, l = vR.y, d = length(vW - uCam); vec3 g = textureLod(tGl, vec2(mix(vB.x, vB.z, vR.z), mix(vB.y, vB.w, v)), 3.5).rgb; g = g * g + .035; float du = ns(vec2(l * 1.1 - uT * .06, v * 5. + vR.z * 7.)) * .6 + ns(vW.xy * 2.3 + vec2(uT * .11, uT * .05)) * .4; float a = sst(0., .10, v) * sst(1., .88, v) * exp(-l * .15) * sst(0., .7, vW.y) * sst(.5, 3., d) * (.45 + .75 * du); o = vec4(g * MOONC * a * vR.w * (uSkyK * .44 + uFlash * 1.6), 0.); }`;
// Пылинки в замке и снег во дворе: одна сетка, uSnow переключает
const VS_MOTE = `float sst(float a, float b, float x) { x = clamp((x - a) / (b - a), 0., 1.); return x * x * (3. - 2. * x); } in vec3 position; in vec4 iP; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uCam; uniform float uT, uSnow; out float vA; out vec2 vU; out vec3 vW;
void main() { vec3 p; float sn = step(iP.w, uSnow * 1.01); float sp = mix(.05, 1.15 + iP.w * .7, uSnow); p.x = uCam.x + (iP.x - .5) * 14. + sin(uT * (.4 + iP.w) + iP.y * 40.) * .35; p.z = uCam.z - .7 - iP.z * iP.z * 26.; p.y = mod(iP.y * 9. - uT * sp + sin(uT * .3 + iP.x * 30.) * .2, 9.) - .05; float tw = .5 + .5 * sin(uT * (1. + iP.w * 2.) + iP.x * 50.); vec4 v = viewMatrix * vec4(p, 1.); float d = -v.z, r = mix(.0045 + d * .00075, .011 + iP.w * .012 + d * .0008, uSnow); v.xy += position.xy * 2. * r; vA = sst(.6, 1.8, d) * mix(tw * .8, .85, uSnow) * mix(step(iP.w, .5), 1., uSnow); vU = position.xy * 2.; vW = p; gl_Position = projectionMatrix * v; }`;
const FS_MOTE = GL_COMMON + `in float vA; in vec2 vU; in vec3 vW; uniform float uSnow; uniform vec3 uLp[4], uLc[4]; out vec4 o; void main() { float a = sst(1., .15, length(vU)) * vA; vec3 c = mix(LAMP * .14 * uLampK, vec3(.30, .38, .52) * uSkyK, uSnow); for (int i = 0; i < 4; i++) { vec3 l = uLp[i] - vW; c += uLc[i] / (dot(l, l) + 1.) * .55; } vec3 l = uTorP - vW; float d2 = dot(l, l); c += uTorC * sst(.88, .99, dot(-l * inversesqrt(d2), uTorD)) / (d2 * .55 + 6.) * .35; if (uMuzC.r > .001) { l = uMuzP - vW; c += uMuzC / (dot(l, l) + .8) * .08; } o = vec4(c * a, a * .5 * uSnow); }`;
const VS_MIST = `in vec3 position; in vec4 iP; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uCam; out vec2 vU; out float vK; out vec3 vW; void main() { vec3 w = vec3(position.x * iP.y + uCam.x * .6, position.y * iP.z + iP.z * .5 - .6, uCam.z - iP.x); vU = position.xy; vK = iP.w; vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`;
const FS_MIST = GL_COMMON + `in vec2 vU; in float vK; in vec3 vW; uniform vec3 uLp[4], uLc[4]; uniform float uMist; out vec4 o; void main() { vec2 p = vW.xy * vec2(.22, .34) + vK * 9.1 + vec2(uT * .055 * (vK > .5 ? 1. : -1.), 0.); float a = sst(.42, .95, fb(p) * .7 + fb(p * 2.3 - uT * .05) * .5) * sst(.5, .12, vU.y) * sst(-.5, -.30, vU.y) * sst(.5, .3, abs(vU.x)) * sst(.02, .75, vW.y) * uMist; vec3 c = uFogC * 1.9 + vec3(.55, .66, .9) * uFlash * .10; for (int i = 0; i < 4; i++) { vec3 l = uLp[i] - vW; c += uLc[i] / (dot(l, l) + 5.) * .16; } if (uMuzC.r > .001) { vec3 l = uMuzP - vW; c += uMuzC / (dot(l, l) + 6.) * .10; } o = vec4(c * a, a); }`;
const VS_DECAL = `in vec3 position; in vec4 iP; in vec4 iR; in vec4 iC; uniform mat4 viewMatrix, projectionMatrix; out vec2 vU; out vec4 vC; out vec3 vW; void main() { float c = cos(iR.x), s = sin(iR.x); vec2 q = mat2(c, s, -s, c) * (position.xy * vec2(1., iR.y)) * iP.w; vW = iP.xyz + vec3(q.x, 0., q.y); vec2 cell = vec2(mod(iR.z, 4.), floor(iR.z / 4.)); vU = (cell + position.xy * .485 + .5) / 4.; vC = iC; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`;
// Пятна на полу: тень (чёрный цвет) или пепел с тлеющими искрами; яркость тления — в цвете
const FS_DECAL = GL_COMMON + `in vec2 vU; in vec4 vC; in vec3 vW; uniform sampler2D tFx; out vec4 o; void main() { float t = texture(tFx, vU).a; if (vC.r < .001) { o = vec4(0., 0., 0., t * vC.a); return; } float a = sst(.12, .6, t) * vC.a; float e = sst(.60, .80, fb(vW.xz * 23.) + t * .12); o = vec4(vC.rgb * e * a * (.7 + .3 * sin(uT * 5. + vW.x * 9.)), a * .82); }`;
// Меловой круг у баррикады: рисунок из текстуры, светится, разгорается от угрозы
const VS_RUNE = `in vec3 position; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec2 vU; out vec3 vW; void main() { vU = position.xy + .5; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FS_RUNE = GL_COMMON + `in vec2 vU; in vec3 vW; uniform sampler2D tRu; uniform float uOn; uniform vec3 uRc; out vec4 o; void main() { vec2 p = vU - .5; float r = length(p); vec4 t = texture(tRu, vU); float w = .55 + .45 * sin(atan(p.y, p.x) * 3. - uT * .8), n = .6 + .8 * ns(vW.xz * 21.); float a = max(0., t.a - .02) * n * sst(.5, .485, r); o = vec4(uRc * a * (.12 + uOn * (.75 + .8 * w)) + uRc * t.r * uOn * .06, a * .35); }`;
const FS_BRIGHT = `precision highp float; float sst(float a, float b, float x) { x = clamp((x - a) / (b - a), 0., 1.); return x * x * (3. - 2. * x); } in vec2 vQ; uniform sampler2D tI; uniform vec2 uPx; out vec4 o; void main() { vec2 u = vQ * .5 + .5; vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec2 d = vec2(i % 2, i / 2) * 2. - 1.; vec3 s = min(texture(tI, u + d * uPx).rgb, vec3(24.)); c += s / (1. + max(s.r, max(s.g, s.b)) * .35); } c *= .25; float m = max(c.r, max(c.g, c.b)); o = vec4(c * sst(.10, .75, m), 1.); }`;
const FS_DOWN = `precision highp float; in vec2 vQ; uniform sampler2D tI; uniform vec2 uPx; out vec4 o; void main() { vec2 u = vQ * .5 + .5; vec3 c = texture(tI, u).rgb * 4.; c += texture(tI, u + uPx).rgb + texture(tI, u - uPx).rgb + texture(tI, u + uPx * vec2(1, -1)).rgb + texture(tI, u - uPx * vec2(1, -1)).rgb; o = vec4(c / 8., 1.); }`;
const FS_UP = `precision highp float; in vec2 vQ; uniform sampler2D tI; uniform vec2 uPx; uniform float uK; out vec4 o; void main() { vec2 u = vQ * .5 + .5, p = uPx; vec3 c = (texture(tI, u + vec2(p.x, 0)).rgb + texture(tI, u - vec2(p.x, 0)).rgb + texture(tI, u + vec2(0, p.y)).rgb + texture(tI, u - vec2(0, p.y)).rgb) * 2.; c += texture(tI, u + p).rgb + texture(tI, u - p).rgb + texture(tI, u + p * vec2(1, -1)).rgb + texture(tI, u - p * vec2(1, -1)).rgb; o = vec4(c / 12. * uK, 1.); }`;
const FS_COMPOSITE = `precision highp float; float sst(float a, float b, float x) { x = clamp((x - a) / (b - a), 0., 1.); return x * x * (3. - 2. * x); } in vec2 vQ; uniform sampler2D tI, tBl; uniform float uT, uHurt, uExp, uLow, uFade, uKick; uniform vec2 uRes; out vec4 o;
float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main() { vec2 u = vQ * .5 + .5, c = u - .5; float ca = (.0009 + uHurt * .006 + uKick * .0010) * (dot(c, c) * 4. + .15); vec3 x = vec3(texture(tI, u + c * ca).r, texture(tI, u).g, texture(tI, u - c * ca).b); vec3 b = texture(tBl, u).rgb; x += b * .92; x *= uExp;
  x = mix(x, vec3(dot(x, vec3(.3, .55, .15))), uLow * .45); x = aces(x * 1.05); float y = dot(x, vec3(.3, .59, .11)); x = mix(vec3(y), x, 1.12); x = mix(x * vec3(.92, .99, 1.12) + vec3(.002, .0025, .0090), x * vec3(1.05, 1.0, .92), sst(.04, .50, y)); x = pow(max(x, 0.), vec3(1. / 2.2)); x = mix(x, x * x * (3. - 2. * x), .24);
  float v = dot(c * vec2(1.0, .82), c * vec2(1.0, .82)); x *= 1. - sst(.10, .62, v) * .60; float e = sst(.05, .42, v); x = mix(x, vec3(.36, .0, .03) * (.35 + y), clamp(uHurt * 1.1 + uLow * (.35 + .18 * sin(uT * 5.)), 0., 1.) * e); x += (h(gl_FragCoord.xy + fract(uT) * 91.7) - .5) * (.024 + .018 * (1. - y)); o = vec4(x * (1. - uFade), 1.); }`;
if (typeof window !== 'undefined') window.HS_SH = { VS_STATIC, FS_STATIC, FS_EMIT, VS_CHAR, FS_CHAR, FS_GUN, FS_SKY, VS_QUAD, VS_FX, FS_FX, VS_FIRE, FS_FIRE, VS_CANDLE, FS_CANDLE, VS_FLAME, FS_FLAME, VS_RAY, FS_RAY, VS_MOTE, FS_MOTE, VS_MIST, FS_MIST, VS_DECAL, FS_DECAL, VS_RUNE, FS_RUNE, FS_BRIGHT, FS_DOWN, FS_UP, FS_COMPOSITE };
