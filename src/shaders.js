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
uniform float uT, uOutZ, uOutE, uFy, uSnowK; uniform vec3 uCam; uniform float uSkyK, uFireK, uNeonK, uLampK, uFlash; uniform vec3 uFlashD, uAmbU, uAmbD;
uniform vec3 uMuzP, uMuzC, uBoomP, uBoomC, uTorP, uTorD, uTorC, uFogC; uniform float uFogK, uLeaf, uFxK, uBurnK; uniform vec2 uBack; uniform vec3 uMoonC, uCov;   // курс: цвет месяца, покров под небом
#define MOONC uMoonC
#define SKYT (uMoonC * vec3(2., 1.449, 1.))
uniform vec4 uEvD[6]; uniform vec3 uEvC[6];
float sst(float a, float b, float x) { x = clamp((x - a) / (b - a), 0., 1.); return x * x * (3. - 2. * x); }   // своя: встроенная не определена при a > b
float back(float z) { return 1. - uBack.y * sst(uBack.x, uBack.x - 2.5, z); }   // за спиной босса темнее: силуэт читается первым
const vec3 FIRE = vec3(1., .40, .11), CURSE = vec3(.07, 1., .40), LAMP = vec3(1., .60, .245), MOOND = vec3(.466, .752, -.466);
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.), f.x), f.y); }
float fb(vec2 p) { return ns(p) * .5 + ns(p * 2.13 + 7.1) * .27 + ns(p * 4.31 + 3.7) * .15 + ns(p * 8.7 + 1.3) * .08; }
vec3 bumpN(vec3 N, vec3 nm, vec3 p, vec2 uv) { vec3 q0 = dFdx(p), q1 = dFdy(p); vec2 s0 = dFdx(uv), s1 = dFdy(uv); vec3 a = cross(q1, N), b = cross(N, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float m = max(dot(T, T), dot(B, B)); return normalize((T * nm.x + B * nm.y) * (m > 0. ? inversesqrt(m) : 0.) + N * nm.z); }
vec3 unpackN(vec2 t, float k) { vec2 q = (t * 2. - 1.) * k; return vec3(q, sqrt(max(.05, 1. - dot(q, q)))); }
float ggx(vec3 n, vec3 v, vec3 l, float r) { vec3 h = normalize(v + l); float a = r * r, a2 = a * a, nh = max(dot(n, h), 0.), d = nh * nh * (a2 - 1.) + 1., lh = max(dot(l, h), .05); return a2 / (3.1416 * d * d * max(.1, lh * lh) * (r * 4. + 2.)); }
// точечный свет: рассеянная часть + блик
void pt(vec3 P, vec3 C, vec3 w, vec3 n, vec3 v, float r, float wrap, float f0, inout vec3 D, inout vec3 S) { vec3 l = P - w; float d2 = dot(l, l); l *= inversesqrt(d2); vec3 c = C / (d2 + .35); float nl = dot(n, l); D += c * max(0., (nl + wrap) / (1. + wrap)); nl = max(nl, 0.); S += c * nl * ggx(n, v, l, r) * (f0 + (1. - f0) * pow(1. - clamp(dot(normalize(v + l), v), 0., 1.), 5.)) * 3.1416; }
// живой свет: вспышка заклинания, взрыв и огонёк на кончике палочки (мягкий широкий конус)
void live(vec3 w, vec3 n, vec3 v, float r, float wrap, float f0, inout vec3 D, inout vec3 S) {
  if (uMuzC.r > .001) { vec3 q = uMuzP - w; float m = dot(q, q); pt(uMuzP, uMuzC * TORK * m / (m + 1.6), w, n, v, r, wrap, f0, D, S); }
  if (uBoomC.r + uBoomC.g > .001) { vec3 s0 = vec3(0.), q = uBoomP - w; float m = dot(q, q), e = 0.;
#ifdef SKIN
    e = 1.6 * max(uBoomC.r, max(uBoomC.g, uBoomC.b)) / (m + 1.1);   // вспышка лепит тело, но не белит его
#endif
    pt(uBoomP, uBoomC * m / (m + 1.1) / (1. + e), w, n, v, r, wrap, f0, D, s0); S += min(s0 * .30, vec3(1.4)); }   // пол не выгорает: блик мягче самого света
  vec3 l = uTorP - w; float d2 = dot(l, l), d = sqrt(d2); l /= d; float c = dot(-l, uTorD), cone = sst(.90, .995, c) * .8 + sst(.70, .95, c) * .2; vec3 tc = uTorC * TORK * cone / (d2 * .55 + 11. + 14. * exp(-d * .45)); float nl = max(dot(n, l), 0.); D += tc * (nl * .85 + .06); S += tc * nl * ggx(n, v, l, r) * f0 * 3.1416; }
vec3 env(vec3 r, float rough) { vec3 c = mix(uAmbD, uAmbU, sst(-.35, .75, r.y)) * .8 + vec3(.5, .6, .8) * uFlash * .06 * max(r.y, 0.); float k = 1.6 / (rough * rough + .012); for (int i = 0; i < 6; i++) c += uEvC[i] * exp(k * (dot(r, uEvD[i].xyz) - 1.)) * (k * .055 + .10); return c; }
// покров под открытым небом: снег, на втором курсе листья, на третьем лепестки — три слоя повёрнутых овалов, вдали ровный тон
vec3 cover(vec2 p, float g) { vec3 c = uCov * (1.13 + .18 * g); if (uLeaf < .5) return c;
  vec2 q = p * 11. + vec2(ns(p * 1.3), ns(p * 1.3 + 31.)) * 1.5; float far = sst(.22, .95, length(fwidth(q))); vec3 l = uCov * .30;
  for (int i = 0; i < 3; i++) { float t = float(i) * 1.9 + .4; vec2 u = mat2(cos(t), sin(t), -sin(t), cos(t)) * q * (1. + .27 * float(i)) + float(i) * 7.3, id = floor(u); float a = h21(id + float(i) * 3.1), b = h21(id + 17.), an = a * 6.28; vec2 f = fract(u) - .5 - (vec2(b, a) - .5) * .45; f = mat2(cos(an), sin(an), -sin(an), cos(an)) * f; l = mix(l, uCov * (.55 + 1.05 * b) * mix(vec3(1.), vec3(1.1, 1.75, 1.3), a * a * .8), sst(.48, .38, length(f * vec2(1., 1.9))) * step(.18, h21(id + 5.))); }
  return mix(l, uCov * .92, far); }
float outK(float z) { return sst(uOutZ + .4, uOutZ - .4, z) * sst(uOutE - .4, uOutE + .4, z); }   // 1 — под открытым небом
vec3 fogIt(vec3 c, vec3 w) { vec3 d = w - uCam; float m = length(d); d /= m; float h = mix(1., .42, sst(0., 18., w.y)), f = 1. - exp(-uFogK * m * h - uFogK * uFogK * m * m * .55 * h); vec3 g = uFogC * (1. + .45 * d.y) + vec3(.55, .66, .9) * uFlash * .05; g += FIRE * uFireK * .012 * pow(max(0., dot(d, uEvD[0].xyz)), 14.) ; return mix(c, g, clamp(f, 0., 1.)) * back(w.z); }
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
#ifdef CLOTH
uniform float uEmb;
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
  if (abs(vL - 8.) < .5) { float k = uEmb > -.5 ? (aUv.y > .5 ? .7 - .7 * aUv.y : 0.) : 1. - aUv.y, s = position.x * 1.7 + position.z * .9; k *= k; vW.z += k * (.085 * sin(uT * 1.1 + s) + .045 * sin(uT * 2.3 + s * 2. + k * 4.)); vW.x += k * .05 * sin(uT * .8 + s * 1.3); vN = normalize(vN + vec3(k * .35 * cos(uT * 1.1 + s + position.x * 6.), 0., 0.)); }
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
uniform vec4 uRift[3]; uniform vec3 uHouse, uHouseB; uniform float uEmb, uPb;
#endif
#ifdef MOVE
uniform float uGone;
#endif
out vec4 o;
void main() {
  vec2 u = vUv; vec3 glow = vec3(0.);
#ifdef MOVE
  if (uGone > .001) { float q = fb(vW.xz * 5. + vW.y * 7.); if (q < uGone * 1.1) discard; glow = vec3(4.5, 1.7, .35) * sst(uGone * 1.1 + .10, uGone * 1.1, q); }   // тает в искры
#endif
#ifdef CLOTH
  float pb = 0.; if (abs(vL - 9.) < .5) {                                   // живой портрет: дышит, качает головой, моргает светом; через проклятый лезет изумруд
    vec2 c = floor(u * vec2(4., 2.)), p = u * vec2(4., 2.) - c; float s = h21(floor(vW.zy * 1.3) + c * 7.) * 40.; float hd = sst(.30, .72, p.y), br = sin(uT * 1.25 + s); p.x += hd * (.014 * sin(uT * .43 + s) + .007 * sin(uT * 1.07 + s * 3.)); p.y += hd * .006 * br + (1. - hd) * .004 * br * sst(.0, .3, p.y); p.y += .004 * sin(p.x * 9. + uT * .6 + s) * hd; u = (c + clamp(p, .008, .992)) / vec2(4., 2.); pb = uPb > .5 ? sst(-.35, .35, sin(uT * .55 + s * 1.7)) : 0.;
    for (int i = 0; i < 3; i++) if (uRift[i].w > .01) { vec3 q = vW - uRift[i].xyz; float d = length(q * vec3(0., .75, 1.)); if (abs(q.y) > 1.3 || abs(q.z) > 1.1) continue; float k = sst(1.5, .2, d + (1. - uRift[i].w) * 1.5); glow += curse(q.zy * 1.6, uT * 1.6) * k * 1.6; }
  }
#endif
#ifdef CLOTH
  if (abs(vL - 8.) < .5 && uEmb > .5 && u.y > .5) u.x += uEmb * .25;
#endif
  vec3 N = normalize(vN), V = normalize(uCam - vW), uv = vec3(u, vL); float dist = length(uCam - vW), fr = sst(6., 17., dist); vec3 alb = texture(tD, uv, fr * 1.6).rgb, nt = texture(tN, uv, fr * 1.6).rgb; float rough = mix(nt.b, .62, fr * .5); { vec3 av = textureLod(tD, uv, 7.).rgb; alb = mix(alb, av * (.55 + .45 * dot(alb, vec3(.33)) / max(dot(av, vec3(.33)), .01)), fr * .72); }   // дальше второго плана стены идут ровным тоном
#ifdef CLOTH
  if (pb > .003) alb = mix(alb, texture(tD, vec3(u, uPb), fr * 1.6).rgb, pb);   // второй кадр портрета проступает растворением
  if (abs(vL - 8.) < .5 && uEmb > -.5) { float l = dot(alb, vec3(.33)); alb = mix(uHouse, uHouseB, sst(.35, .62, l)) * (.62 + 1.2 * abs(l - .45)); }   // ткань гостиной серая: поле и шитьё красит дом
#endif
  float mac = fb(vW.xz * .55 + vW.y * vec2(.37, .61)); alb *= mix(.70 + .56 * mac, .96, fr * .7);
#ifdef LM
  vec3 ls = texture(tLs, vLm).rgb, ld = texture(tLd, vLm).rgb; vec3 sky = ls * ls * uScale.x; vec3 dyn = ld * ld * uScale.yzw;
#else
  vec3 sky = vC0.rgb * vC0.rgb * uScale.x, dyn = vec3(vC0.a, vC1.rg); dyn *= dyn * uScale.yzw;
#endif
  sky *= SKYT;
#ifdef BMAT
  if (abs(vL - 11.) < .5) alb = mix(alb, cover(vW.xz + vW.y * .7, 0.) * 1.2, uLeaf);
#endif
  vec3 n = bumpN(N, unpackN(nt.rg, 1.35 * (1. - .72 * fr)), vW, vUv);
  float out_ = outK(vW.z) * uSnowK, up = sst(.42, .85, N.y);
#ifndef LM
  if (out_ > 0. && up > .01) { float sn = up * sst(.36, .52, fb(vW.xz * 1.9 + 3.) + n.y * .12); alb = mix(alb, mix(uCov, cover(vW.xz, 0.), uLeaf), sn * .9); rough = mix(rough, .75, sn); n = normalize(mix(n, N, sn * .6)); }   // снег на всём, что смотрит вверх
#endif
  vec3 D = normalize(vD + N * .001); float flat_ = max(dot(N, D), .22), k = mix(1., max(dot(n, D), 0.) / flat_, .88);
  vec3 E = sky * uSkyK * mix(3.0, 2.0, out_) / (1. + dot(sky, vec3(.3, .5, .2)) * mix(1.3, 2.9, out_)) + FIRE * dyn.x * uFireK * mix(.80, .42, out_) + CURSE * dyn.y * uNeonK * 1.2 + LAMP * dyn.z * uLampK * 1.55, spec = vec3(0.);
  float open = clamp(dot(sky, vec3(1.)) * 3.2, 0., 1.);
  vec3 dif = E * k + (uAmbU * .5 + uAmbD * .5) * .55 + uFogC * .5 * fr + vec3(.55, .68, 1.) * uFlash * open * (.18 + .7 * max(dot(n, uFlashD), 0.));
  spec += E * k * ggx(n, V, D, max(rough, .16)) * .045 * 3.1416; live(vW, n, V, max(rough, .2), 0., .045, dif, spec);
  vec3 col; float nv = clamp(dot(n, V), 0., 1.);
#ifdef LM
  if (vL < 1.5 && N.y > .7) {                       // пол: в замке полированный камень тихой клеткой, снаружи плиты под снегом и льдом
    vec4 q = uReM * vec4(vW, 1.); vec2 ru = q.xy / q.w; float far = sst(2., 30., length(vW - uCam)), wet = 1., sn = 0.; { vec3 av = textureLod(tD, uv, 5.5).rgb; float q2 = sst(1.5, 9., dist); alb = mix(alb, av * .92, .30 + .42 * q2); n = normalize(mix(n, N, .35 + .5 * q2)); }
    if (vL > .5) { float hgt = texture(tH, vUv).r, low = fb(vW.xz * vec2(.42, .30) + 3.1), path = sst(.4, 2.6, abs(vW.x + .5 * sin(vW.z * .35))); sn = sst(.38, .56, low + .16 * path - hgt * .16 + .10 * fb(vW.xz * 5.)) * out_; wet = sst(.50, .30, low) * .6 * (1. - sn); float g = ns(vW.xz * 38.); alb = mix(alb, cover(vW.xz, g), sn); rough = mix(mix(rough, .12, wet), .62, sn); n = normalize(mix(n, vec3((ns(vW.xz * 7.) - .5) * .34, 1., (ns(vW.xz * 7. + 5.) - .5) * .34), sn)); if (g > .965 && uLeaf < .5) spec += E * sn * 1.6 * step(.97, h21(floor(vW.xz * 60. + V.xz * 9.))); }
    vec2 dst = (n.xz - N.xz) * vec2(.10, .30) * mix(1., .35, far); float lod = 1.7 + rough * 6.0;
    vec3 re = textureLod(tRe, ru + dst, lod).rgb * .5 + textureLod(tRe, ru + dst * 1.6 + vec2(0., .014), lod + .7).rgb * .3 + textureLod(tRe, ru + dst * .5 - vec2(0., .016), lod + .7).rgb * .2; float F = .045 + .955 * pow(1. - max(dot(N, V), 0.), 3.7); re = mix(re, env(reflect(-V, n), .5), 1. - uReOn * sst(.30, .06, abs(vW.y - uFy)));
    col = alb * dif + spec * 1.1 + re * F * (vL < .5 ? sst(.75, .15, rough) * .72 : wet * .75);
    if (vL > .5) { float mx = max(col.r, max(col.g, col.b)); col /= 1. + max(0., mx - .22) * 2.6; }   // снег под огнём и луной не ярче врагов
  } else
#endif
  { float F = .04 + .96 * pow(1. - nv, 5.), occ = clamp(dot(E, vec3(1.6)) + .12, 0., 1.); col = alb * dif + spec * 1.5 + env(reflect(-V, n), rough) * F * occ * .9; }
#ifdef CLOTH
  if (abs(vL - 9.) < .5) col = mix(col * 3.2, glow,   clamp(dot(glow, vec3(.6)), 0., 1.));
#endif
#ifdef BMAT
  if (abs(vL - 7.) < .5 || abs(vL - 10.) < .5) { vec3 r = reflect(-V, n); float al = dot(alb, vec3(.4)); alb = mix(vec3(.46, .27, .13), vec3(.62, .43, .24), sst(.10, .28, al)) * (.25 + 1.9 * al); col = alb * dif * .40 + alb * (env(r, max(rough, .34)) * 1.0 * clamp(dot(E, vec3(1.2)) + .10, 0., 1.) + min(spec * 7., vec3(1.1))); }   // золото и бронза
  if (abs(vL - 9.) < .5) col += alb * LAMP * dyn.z * uLampK * 1.6;                                                                  // воск светится насквозь
#endif
#ifdef MOVE
  col += glow;
#endif
  o = vec4(fogIt(col, vW), 1.);
}`;
// Витражи, горящие окна, проклятый свет, угли (слой: 0 витраж, 1 окно, 2 проклятие, 3 угли)
const FS_EMIT = GL_COMMON + `
in vec3 vW; in vec3 vN; in vec3 vD; in vec2 vUv; flat in float vL; in vec4 vC0; in vec4 vC1; uniform sampler2D tGl; out vec4 o;
#ifdef MOVE
uniform float uGone;
#endif
void main() {
#ifdef MOVE
  if (uGone > .4) discard;
#endif
  vec3 N = normalize(vN), V = normalize(uCam - vW), c; float nv = max(dot(N, V), 0.);
  if (vL < .5) { vec3 g = texture(tGl, vUv).rgb; g = g * g * (g * .35 + .65); float px = ns(vUv * 150.) * .5 + ns(vUv * 47.) * .7 + .35; vec3 L = N.x < -.5 ? MOONC * 5.2 : N.x > .5 ? MOONC * 1.5 : mix(vec3(1., .80, .62) * 1.7, MOONC * 2.6, step(.5, fract(floor(-vW.z / 30.) * .5)));
    c = g * px * (L * uSkyK + vec3(.8, .9, 1.2) * uFlash * 5.) + vec3(.004) + env(reflect(-V, N), .2) * .10; }
  else if (vL < 1.5) { vec2 p = vW.xy * vec2(1., 1.) + vW.z; float bar = sst(.05, .09, abs(fract(p.x * 1.6) - .5)) * sst(.04, .08, abs(fract(vW.y * 1.25) - .5)); c = vec3(1., .52, .17) * (1.1 + .5 * ns(vec2(uT * 2.3, floor(p.x * .5)))) * (.12 + .88 * bar) * (.55 + .45 * ns(vW.xy * .9)) * 1.7 * mix(1., uLampK, .5); }
  else if (vL < 2.5) { vec2 p = vW.xy - vec2(0., 2.7); float r = length(p * vec2(1., .72)), a = atan(p.y, p.x); vec2 q = vec2(a * 1.3 + log(r + .2) * 2.2 - uT * .35, log(r + .15) * 2.4 - uT * .5); c = curse(q, uT * .6); float sm = .5 * sst(2.5, 3.1416, abs(a)); if (sm > 0.) c = mix(c, curse(q - vec2(sign(a) * 8.1681, 0.), uT * .6), sm);   /* шов вихря слева сшит */ c *= sst(3.4, .4, r) * 1.25 * uNeonK + vec3(.02, .16, .07); c *= .35 + .65 * sst(.15, 1.7, r) ; c += vec3(.5, 1., .7) * .9 * sst(.9, .0, r) * (.6 + .4 * sin(uT * 1.7)); c *= 1. - .6 * uBack.y; }
  else if (vL > 4.5) { c = vC0.rgb * vC0.rgb * 2.6 * (.35 + .65 * nv); }
  else if (vL > 3.5) { vec2 p = vUv * .55; float a = fb(p + vec2(uT * .02, uT * .015)), b = fb(p * 2.1 - vec2(uT * .03, 0.) + a * 1.4), ca = pow(sst(.35, .75, b), 2.); c = mix(vec3(.004, .030, .055), vec3(.03, .20, .30), sst(.2, .8, a + vUv.y * .10)) + vec3(.10, .45, .55) * ca * .35; }
  else { float a = fb(vW.zx * 9. + vec2(0., uT * .06)), b = fb(vW.zx * 21. - uT * .1); c = vec3(.012, .006, .004) + vec3(1., .20, .03) * sst(.42, .72, a * .6 + b * .5) * (1.8 + 1.2 * sin(uT * 2.1 + a * 20.)) * uFireK; }
  o = vec4(fogIt(c, vW), 1.); }`;
// Контур сквозь своих: рисуется только там, где врага закрыли, до его собственного тела
const FS_XRAY = GL_COMMON + `in vec3 vW, vN, vR; in vec2 vUv; in float vHy; uniform float uK, uWpx; out vec4 o; void main() { float nv = abs(dot(normalize(vN), normalize(uCam - vW))), px = nv / (2. * max(fwidth(nv), 1e-4)) + 40. * sst(.55, .8, nv), e = pow(1. - nv, 1.7); o = vec4(vec3(1., .10, .05) * (sst(uWpx, uWpx * .35, px) * 1.5 + e * .55 + .05) * uK, 0.); }`;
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
in vec3 vW; in vec3 vN; in vec3 vR; in vec2 vUv; in float vHy; uniform sampler2D tB, tNr, tM; uniform vec3 uLp[4], uLc[4]; uniform vec4 uWo[8], uEye; uniform float uBurn, uChar, uHit, uSeed, uDis, uVein, uTop, uSkinY, uIce; uniform float uCrack, uWarn, uWpx; uniform vec3 uTint, uHueC, uElite; uniform vec4 uRim; out vec4 o;
#ifdef BEAST
uniform float uGlow;
#endif
float n3(vec3 p, float k) { return fb(p.xy * k + p.z * k * .7) * .5 + fb(p.zy * k * 1.1 - p.x * k * .6 + 5.) * .5; }
void main() { float dg = 0.;
  if (uDis > 0.) { float h = vR.y / uTop, m = n3(vR, 7.) * .75 + n3(vR, 23.) * .25, q = uDis * 1.55 - .28 - (1. - h) * .30; float d = m - q; if (d < 0.) discard; dg = sst(.060, .0, d); }
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N; vec3 V = normalize(uCam - vW), alb = texture(tB, vUv).rgb, nt = texture(tNr, vUv).rgb; alb *= alb; float g0 = dot(alb, vec3(.3, .59, .11)); alb = mix(alb, g0 * uHueC * 2.2, .55 * step(.001, uHueC.r + uHueC.g)) * uTint; vec3 n = bumpN(N, unpackN(nt.rg, 1.25), vW, vUv); float met = texture(tM, vUv).r, rough = clamp(nt.b * mix(.55, .80, met) + mix(.40, .10, met), .26, .95), hole = 0., rim = 0.;
  for (int i = 0; i < 8; i++) { if (uWo[i].w <= 0.) continue; float d = length(vR - uWo[i].xyz) / uWo[i].w; if (d > 2.4) continue; d += (ns(vR.xy * 55. + float(i)) + ns(vR.zy * 90.) - 1.) * .55; hole = max(hole, sst(1.05, .75, d)); rim = max(rim, sst(1.75, 1.0, d) * sst(.55, 1.0, d)); }
  alb = mix(alb, vec3(.010, .009, .008), max(hole, rim * .6)); float ch = uChar * sst(.75, .30, fb(vR.xy * 9. + vR.z * 7.) + (1. - uChar) * .5); alb = mix(alb, vec3(.010, .009, .008), ch); met *= 1. - max(hole, ch);
  float ck = 0., cv = uCrack;   // трещины: у новых существ — карта (uCrack > 0), у остальных и у тролля (uCrack < 0) — шум по модели
#ifdef BEAST
  vec3 bm = texture(tM, vUv).rgb; if (cv > 0.) { float q = pow(cv, .6) * .80; ck = sst(.98 - q, 1.04 - q, bm.b); alb *= 1. - .92 * ck; } cv = -cv;
#endif
  if (cv > 0.) { float w = .005 + .012 * cv, a = min(abs(fb(vR.xy * 3.3 + vR.z * 2.1 + uSeed) - .5), abs(fb(vR.zy * 3.7 - vR.x * 1.9 + uSeed + 3.) - .5)), m = sst(.70 - cv * .38, .78 - cv * .38, n3(vR, 2.3)); ck = sst(w, w * .25, a) * m; alb *= 1. - .85 * sst(w * 3., w, a) * m; }
  if (uIce > 0.) { float fz = sst(1.05 - uIce, 1.35 - uIce, n3(vR, 6.) + .35 * n.y + .25); alb = mix(alb, alb * .35 + vec3(.05, .13, .22), fz * .88); rough = mix(rough, .16, fz); met *= 1. - fz; }
  float ao = .55 + .45 * sst(-.6, .5, n.y + N.z * .4), f0 = mix(.045, .55, met);
  vec3 D = vec3(0.), S = vec3(0.); for (int i = 0; i < 4; i++) pt(uLp[i], uLc[i], vW, n, V, rough, .18, f0, D, S); live(vW, n, V, rough, .10, f0, D, S);
  D += mix(uAmbD, uAmbU, n.y * .5 + .5) * 1.5 * ao + vec3(.5, .65, 1.) * uFlash * (.06 + .5 * max(dot(n, uFlashD), 0.)); float ml = max(dot(n, MOOND), 0.), mk = uSkyK * mix(.12, .42, outK(vW.z)); D += MOONC * ml * mk; S += MOONC * ml * ggx(n, V, MOOND, rough) * f0 * mk * 3.;
  float nv = clamp(dot(n, V), 0., 1.), F = f0 + (1. - f0) * pow(1. - nv, 5.); vec3 tint = mix(vec3(1.), alb * 2.2 + .12, met); vec3 c = alb * D * ao * 1.3 * (1. - met * .7) + S * tint * mix(.62, .85, met) * ao + env(reflect(-V, n), rough) * F * tint * ao * mix(.55, 2.6, met);
  { float mx = max(c.r, max(c.g, c.b)); c /= 1. + max(0., mx - .35) * mix(1.3, .55, met); }   // светлый камень под люстрой не выгорает, металл блестит
#ifdef BEAST
  vec3 eb = texture(tB, vUv).rgb; c += eb * eb * bm.g * uGlow * 6. * (1. - uDis);
#endif
  float dc_ = length(uCam - vW), sv = clamp(dot(N, V), 0., 1.), ed = pow(1. - sv, 1.7), eb_ = sst(.10, .55, ed), px = sv / (2. * max(fwidth(sv), 1e-4)) + 40. * sst(.55, .8, sv);   // ed — контур по гладкой нормали: он не рябит от складок; px — сколько точек экрана до края силуэта
  c += vec3(1., .46, .10) * ck * (.6 + .9 * abs(uCrack)) * mix(.20, .85, eb_) * (.8 + .2 * sin(uT * 5. + vR.y * 6. + uSeed)) * (1. - uDis);   // трещина горит по краю, внутри тлеет: силуэт цел
  { float rm = pow(1. - nv, 2.6), dk = sst(2.5, 9., length(uCam - vW)), side = .45 + .55 * sst(-.2, .8, n.y * .7 + abs(n.x) * .6); vec3 rc = uFogC * 5.5 + MOONC * .045 + CURSE * .030 * uNeonK; c += rc * rm * side * (.35 + .65 * dk) * (1. - uDis) + uFogC * .55 * dk; float fr = .85 * sst(10., 18., dc_) * (1. - sst(38., 52., dc_)); c += (uFogC * 4. + vec3(.10, .15, .24)) * (sst(3.4, .8, px) + ed * .10) * (.5 + .5 * side) * fr * (1. - uDis); }   // контровой свет: силуэт отделён от фона и чуть светлее его
  if (uIce > 0.) { float mi = max(c.r, max(c.g, c.b)); c /= 1. + uIce * max(0., mi - .22) * 2.2; c += vec3(.06, .22, .40) * uIce * (.06 + pow(1. - nv, 2.2) * .9); }   // лёд тёмно-синий внутри и светлый по краю
  if (uVein > 0. || uElite.b > 0.) { float a = abs(fb(vR.xy * 5.2 + vR.z * 3.1 + 2.) - .5), b = abs(fb(vR.zy * 6.3 - vR.x * 2.7) - .5), v = sst(.020, .003, min(a, b)) * sst(.50, .66, n3(vR, 2.7)); c += (uElite.b > 0. ? uElite : CURSE) * v * max(uVein, uElite.b > 0. ? .9 : 0.) * (1.6 + .8 * sin(uT * 2.2 + vR.y * 5. + uSeed)); }
  if (uEye.w > 0.) { float fe = 1. + 1.1 * sst(8., 20., dc_) + .8 * uWarn; vec3 q = vec3(abs(vR.x) - uEye.x, vR.yz - uEye.yz); float d = dot(q, q) / (uEye.w * uEye.w * fe); float hb = sst(.1, .35, uBurn); vec3 el = uElite.b > 0. ? uElite : CURSE; c += (mix(uElite.b > 0. ? uElite * .6 + .3 : vec3(.6, 1., .75), vec3(1., .80, .45), hb) * exp(-d * 5.) * 7. + mix(el, FIRE, hb) * exp(-d * .9) * 1.0) * (1. + 1.2 * uWarn) * (1. - uDis); }
  float em = uBurn * sst(.47, .80, fb(vR.xy * vec2(17., 8.) + vec2(vR.z * 11., -uT * 1.5)) + .16 * sst(1.3, .1, vR.y)); c += mix(vec3(.9, .20, .03), vec3(1., .55, .16), em) * em * .76 * uBurnK * max(eb_, .75 * sst(.95, .35, vR.y)) + vec3(1., .72, .32) * uHit * .055 * (.4 + pow(1. - nv, 2.) * 3.);
  c += mix(vec3(1., .62, .20), CURSE, .35) * rim * 1.7 * uFxK * (.7 + .3 * sin(uT * 9. + vR.y * 40.)) + CURSE * hole * .10; { float mx = max(c.r, max(c.g, c.b)); c /= 1. + max(0., mx - .5) * .85; } c = mix(c, vec3(.012, .010, .009), sst(.0, .5, dg)); c += mix(CURSE * 1.3, vec3(1., .52, .14) * 1.6, .5 + .5 * sin(vR.y * 5. + uSeed)) * dg * dg * 2.6; c = fogIt(c, vW);
  if (uRim.w > 0.) { float m = max(c.r, max(c.g, c.b)); c *= (1. - .45 * uRim.w) / (1. + 2.2 * uRim.w * max(0., m - .16)); }   // брошенный и мёртвый темнее живого и от огня не белеет
  c += uRim.rgb * (sst(uWpx * .85, uWpx * .30, px) + ed * ed * .16) * mix(.45, 1., sst(1.4, 5.5, dc_)) * (1. - min(1., uWarn)) * (1. - uDis);   // свой контур: босс всегда, пауки на земле, живые в толпе
  if (uWarn > 0.) { float k = min(1., uWarn), wh = sst(.62, 1., uWarn), l = sst(uWpx, uWpx * .35, px) + ed * ed * .22; c = c * (1. - .30 * k) + mix(vec3(1., .05, .03) * 1.7, vec3(1., .82, .70) * 1.9, wh) * l * k * mix(.45, 1., sst(1.4, 5.5, dc_)); } o = vec4(c, 1.); }`;
const FS_GUN = GL_COMMON + `
in vec3 vW; in vec3 vN; in vec3 vR; in vec2 vUv; in float vHy; uniform sampler2D tB, tNr, tM; uniform vec3 uLp[4], uLc[4]; uniform vec3 uTint, uEmis; uniform float uMetK, uRoK, uFlat, uRune, uRuneN; uniform vec3 uRuneC; out vec4 o;
void main() { vec3 N = normalize(vN), wp = vW; if (!gl_FrontFacing) N = -N; vec3 V = normalize(uCam - wp), alb = uTint, n = N; float rough = .5, met = 0.; vec3 em = uEmis;
  if (uFlat < .5) { alb = texture(tB, vUv).rgb; alb *= alb * uTint; vec3 nt = texture(tNr, vUv).rgb; n = bumpN(N, unpackN(nt.rg, 1.15), wp, vUv); rough = nt.b; vec3 m = texture(tM, vUv).rgb; met = m.r;
#ifdef RUNE
    if (m.g > .05) { float id = m.b * 32., on = step(id, uRune * uRuneN + .01), pu = .75 + .25 * sin(uT * 3. + id * 1.7); em += uRuneC * m.g * mix(.05, 3.4 * pu, on); }   // руны на древке: горят по остатку заряда
#endif
  } else { rough = uRoK; met = uMetK; }
  float sm = fb(vR.zy * 38.) * .5 + fb(vR.xz * 90.) * .5; rough = clamp(rough + (sm - .5) * .12, .12, .95);
  vec3 f0 = mix(vec3(.045), alb, met), D = vec3(0.), S = vec3(0.); float f = max(f0.r, max(f0.g, f0.b)), ex = 1.;
#ifdef GUN
  { float E = 0.; for (int i = 0; i < 4; i++) { vec3 q = uLp[i] - uCam; E += max(uLc[i].r, uLc[i].b) / (dot(q, q) + .35); } { vec3 q = uBoomP - uCam; E += .7 * max(uBoomC.r, uBoomC.b) / (dot(q, q) + 2.); } ex = 1. / (1. + max(0., E - .55) * .62); }   // у самой лампы глаз привыкает: рука темнеет целиком и не теряет объёма
#endif
  for (int i = 0; i < 4; i++) pt(uLp[i], uLc[i], wp, n, V, rough, .12, 1., D, S); if (uMuzC.r > .001) pt(uMuzP, uMuzC * .20, wp, n, V, rough, .1, 1., D, S); if (uBoomC.r + uBoomC.g > .001) { vec3 q = uBoomP - wp; float m = dot(q, q); pt(uBoomP, uBoomC * .7 * m * m / (m * m + 40.), wp, n, V, rough, .1, 1., D, S); }
  D += mix(uAmbD, uAmbU, n.y * .5 + .5) * 2.2 + vec3(.5, .65, 1.) * uFlash * (.06 + .4 * max(n.y, 0.)); float ml = max(dot(n, MOOND), 0.); D += MOONC * ml * .16 * uSkyK; S += MOONC * ml * ggx(n, V, MOOND, rough) * .8 * uSkyK;
  D *= ex; S *= ex; vec3 F = f0 + (max(vec3(1. - rough), f0) - f0) * pow(1. - clamp(dot(n, V), 0., 1.), 5.); vec3 c = alb * (1. - met) * D + S * f0 * .55 + env(reflect(-V, n), rough) * F * 2.0 + em;
#ifdef GUN
  { float mx = max(c.r - em.r, max(c.g - em.g, c.b - em.b)); c = em + (c - em) / (1. + max(0., mx - .55) * 1.1); }   // рука и рукав не выгорают от вспышки у кончика
#endif
#ifndef GUN
  c = fogIt(c, vW);
#endif
  o = vec4(c, 1.); }`;
const FS_SKY = GL_COMMON + `
in vec2 vQ; uniform mat3 uC2W; uniform vec2 uTan; out vec4 o;
void main() { vec3 d = normalize(uC2W * vec3(vQ * uTan, -1.)); float y = max(d.y, 0.); vec2 p = d.xz / (y + .22) * 1.15; vec2 w = vec2(uT * .008, uT * .003); float a = fb(p * 1.2 + w), b = fb(p * 2.9 + w * 2.3 + a * .9), cl = sst(.40, .82, a * .62 + b * .42); vec3 M = normalize(vec3(.215, .50, -.84)); float md = dot(d, M), ang = acos(clamp(md, -1., 1.));
  vec3 c = mix(vec3(.0050, .0078, .0165), vec3(.026, .036, .060), sst(.5, .0, y)) * mix(vec3(1.), SKYT, .8); vec2 g = floor(d.xz / (abs(d.y) + .35) * 150.); float st = step(.9965, h21(g)) * h21(g + 7.); c += vec3(.8, .9, 1.) * st * .55 * (.6 + .4 * sin(uT * 2. + st * 90.)) * sst(.04, .3, y);
  vec2 mp = vec2(dot(d, normalize(cross(M, vec3(0., 1., 0.)))), d.y - M.y) / .072; float R = length(mp); float cr = fb(mp * 1.7 + 3.) * .6 + fb(mp * 4.1) * .4; c += sst(1.03, .97, R) * MOONC * mix(vec3(1.), vec3(1.25, 1.12, .95), .45) * (.10 + .30 * sst(.32, .62, cr)); c += MOONC * (.13 * exp(-ang * 11.) + .045 * exp(-ang * 2.6));
  vec3 cc = mix(vec3(.010, .014, .024) * mix(vec3(1.), SKYT, .8), MOONC * (.10 + .9 * exp(-ang * 4.)) * .42, .35 + .65 * b); c = mix(c, cc, cl * .86); c += CURSE * .022 * uNeonK * exp(-abs(d.x) * 5.) * sst(.75, .1, y) * (.5 + b); c *= uSkyK; c += vec3(.55, .66, 1.) * uFlash * (.03 + .5 * pow(b, 2.)); o = vec4(mix(c, uFogC * 1.1, sst(.22, .0, d.y) * .8) * (1. - uBack.y), 1.); }`;
const VS_QUAD = `in vec3 position; out vec2 vQ; void main() { vQ = position.xy; gl_Position = vec4(position.xy, .99999, 1.); }`;
// Частицы: одна отрисовка на всё, цвет умножен на прозрачность (add = 1 — чистое свечение)
const VS_FX = `in vec3 position; in vec4 iP; in vec4 iR; in vec4 iC; uniform mat4 viewMatrix, projectionMatrix; out vec2 vU, vL; out vec4 vC; out float vA, vS; out vec3 vW;
void main() { vL = position.xy * 2.; vS = iR.z; vec4 v = viewMatrix * vec4(iP.xyz, 1.); float c = cos(iR.x), s = sin(iR.x); vec2 q = position.xy * vec2(1., iR.y); float st = step(13.5, vS) * step(vS, 14.5); float hf = step(vS, .5) + step(abs(vS - 3.), .5) + step(14.5, vS); q *= 1. + 2.6 * st; if (hf + st < .5 && iR.w < 1.5) q *= abs(vS - 7.) < .5 || abs(vS - 11.) < .5 ? vec2(1., 2.) : vec2(abs(vS - 4.) < .5 ? 1.15 : 1.8); if (iR.y == 1.) { c = mix(c, 1., st); s *= 1. - st; } v.xy += mat2(c, s, -s, c) * q * iP.w; vec2 cell = vec2(mod(iR.z, 4.), floor(iR.z / 4.)); vU = (cell + position.xy * (hf > .5 ? .485 : .97) + .5) / 4.; vC = iC; vA = iR.w; vW = iP.xyz; gl_Position = projectionMatrix * v; }`;
const FS_FX = GL_COMMON + `in vec2 vU, vL; in vec4 vC; in float vA, vS; in vec3 vW; uniform sampler2D tFx; out vec4 o; void main() { if (vA > 1.5) { float d = length(vL), h = .014 / (d * d + .012) * pow(max(0., 1. - d), 2.2); o = vec4(vC.rgb * h * uFxK * back(vW.z), 0.); return; } vec4 t = texture(tFx, vU); float a = t.a * vC.a; vec3 c = vA > .5 ? vC.rgb * uFxK : vC.rgb * .6 + uFogC * 1.5 * step(max(vC.r, vC.b), .3); if (abs(vS - 14.) < .5) { vec2 q = abs(vL); float d = length(vL); a = vC.a * (exp(-d * d * 30.) + .26 * exp(-q.x * 30. - q.y * 6.) + .26 * exp(-q.y * 30. - q.x * 6.)) * sst(1., .5, d); } /* искра — четырёхлучевая звёздочка */ if (vS < .5 || vS == 3. || vS == 15.) a *= sst(1., .45, length(vL)); if (vS < .5 || vS == 15.) a *= sst(1.2, 4., length(vW - uCam));   /* пыль у самого лица не застит кадр */ float f = exp(-uFogK * length(vW - uCam)); vec3 e = c * a; if (vA > .5 && abs(vS - 14.) > .5) e /= 1. + 2.3 * max(e.r, max(e.g, e.b));   /* у вспышек и колец потолок: слои складываются, но силуэт под ними цел */ o = vec4(e * mix(f, 1., .35) * back(vW.z), a * (1. - vA)); }`;
const VS_FIRE = `in vec3 position; in vec4 iP; in vec4 iR; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uCam; out vec2 vU; out vec4 vR; out vec3 vW;
void main() { vec3 f = uCam - iP.xyz; f.y = 0.; f = normalize(f); vec3 r = vec3(f.z, 0., -f.x), w = iP.xyz + r * position.x * iP.w * iR.x * iR.w + vec3(0., 1., 0.) * (position.y + .5) * iP.w * iR.y; vU = position.xy + .5; vR = iR; vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`;
// Огонь по кадрам: seed ≥ 100 — изумрудное пламя проклятия; взрыв берёт оттенок uTone (0 огонь, 1 зелье, 2 искра)
const FS_FIRE = GL_COMMON + `in vec2 vU; in vec4 vR; in vec3 vW; uniform sampler2D tF, tX; uniform float uBoomA, uTone; out vec4 o;
float fr(sampler2D t, vec2 u, float i, vec2 g) { i = mod(i, g.x * g.y); vec2 c = vec2(mod(i, g.x), g.y - 1. - floor(i / g.x)); return texture(t, (c + clamp(u, .01, .99)) / g).r; }
void main() { float l; vec2 u = vU; if (uBoomA < 0.) { u.x += (ns(vec2(u.y * 3. - uT * 2.2, vR.z)) - .5) * .10 * u.y; float t = uT * 17. + vR.z * 7.; l = mix(fr(tF, u, floor(t), vec2(8., 3.)), fr(tF, u, floor(t) + 1., vec2(8., 3.)), fract(t)); l *= .86 + .24 * ns(vec2(uT * 9., vR.z)); float bx = vU.x * 2. - 1.; l *= sst(.0, .13, vU.y - .16 * bx * bx); } else { float t = uBoomA * 15.; l = mix(fr(tX, u, floor(t), vec2(4.)), fr(tX, u, min(15., floor(t) + 1.), vec2(4.)), fract(t)) * (uTone > .5 ? 1.25 : 1.05); }
  vec3 A = vec3(1., .16, .018), B = vec3(1., .42, .07), C = uBoomA < 0. ? vec3(1., .78, .36) : vec3(1., .62, .20); if (vR.z >= 99.5 && uBoomA < 0.) { A = vec3(.01, .55, .20); B = vec3(.06, 1., .40); C = vec3(.62, 1., .78); } if (uBoomA >= 0. && uTone > .5) { if (uTone < 1.5) { A = vec3(.50, .04, 1.); B = vec3(.95, .16, 1.); C = vec3(1., .66, 1.); } else { A = vec3(1., .34, .04); B = vec3(1., .60, .16); C = vec3(1., .86, .50); } }
  vec3 c = A * sst(.02, .35, l) + B * sst(.22, .75, l) * 3.4 + C * sst(.62, 1., l) * 4.5; float a = sst(.04, .5, l) * .35; if (uBoomA >= 0.) { float k = sst(.0, .16, uBoomA) * sst(1., .45, uBoomA); c = (A * sst(.03, .40, l) * .9 + B * sst(.40, .85, l) * 1.3 + C * sst(.80, 1.05, l) * (uTone > .5 ? 1.9 : .8)) * mix(.55, 1.15, k); a = sst(.03, .35, l) * .60; float pu = step(.5, uTone) * step(uTone, 1.5); c *= mix(uTone > .5 ? .34 : .27, .24, pu); c *= uFxK / (1. + mix(.55, 1.05, pu) * max(c.r, max(c.g, c.b))); a *= mix(1., uFxK, .6); } else if (abs(vR.w) > 1.5) { float ed = mix(.30, 1., sst(.10, .75, abs(vU.x * 2. - 1.))), g = abs(vR.w) > 2.5 ? 1. : ed; c = (A * sst(.05, .45, l) * .95 + B * sst(.35, .95, l) * .85 + vec3(1., .55, .14) * sst(.80, 1.05, l) * .35) * g * .62 * uBurnK; a = sst(.05, .6, l) * .30 * g * uBurnK; } else { c *= .75 * mix(1., uFxK, .7); c /= 1. + .20 * max(c.r, max(c.g, c.b)); } o = vec4(c * mix(1., exp(-uFogK * length(vW - uCam)), .6) * uFireK * back(vW.z), a); }`;
// Свечи: парящие качаются, пламя и ореол — одна отрисовка на все огоньки
const GL_BOB = `vec3 bob(vec4 p, float t) { return p.xyz + (p.w < 0. ? vec3(0.) : vec3(.05 * sin(t * .31 + p.w * 5.), .10 * sin(t * .55 + p.w * 9.) + .04 * sin(t * 1.3 + p.w * 3.), .05 * cos(t * .27 + p.w * 7.))); }`;
const VS_CANDLE = GL_BOB + `in vec3 position; in vec3 normal; in vec4 iP; uniform float uT; uniform mat4 viewMatrix, projectionMatrix; out vec3 vW, vN; out float vY, vD; void main() { float h = .65 + .75 * fract(iP.w * 7.31); vec3 b = bob(iP, uT), p = position; p.y *= h; vY = position.y * h; vD = fract(iP.w * 3.7); vW = b + p; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`;
const FS_CANDLE = GL_COMMON + `in vec3 vW, vN; in float vY, vD; out vec4 o; void main() { vec3 N = normalize(vN), V = normalize(uCam - vW); float g = exp(vY * 13.); vec3 a = vec3(.62, .52, .38), c = a * (uAmbU + LAMP * .10 * uLampK + LAMP * .22 * max(-N.y, 0.) * uLampK) + vec3(1., .50, .17) * g * 1.5 * uLampK * (.7 + .3 * max(dot(N, V), 0.)) + a * MOONC * max(dot(N, MOOND), 0.) * .10 * uSkyK; o = vec4(fogIt(c, vW), 1.); }`;
const VS_FLAME = GL_BOB + `in vec3 position; in vec4 iP; in vec2 iS; uniform float uT; uniform mat4 viewMatrix, projectionMatrix; out vec2 vU; out float vS, vK; out vec3 vW; void main() { vec3 b = bob(iP, uT); b.y += .028 * iS.x; vec4 v = viewMatrix * vec4(b, 1.); float d = -v.z, r = .30 * iS.x * (1. + d * .020); v.xy += position.xy * 2. * r; v.z += .03; vU = position.xy * 2. * r / iS.x; vS = abs(iP.w) * 17. + iS.y; vK = 1. / (1. + d * .020); vW = b; gl_Position = projectionMatrix * v; }`;
const FS_FLAME = GL_COMMON + `in vec2 vU; in float vS, vK; in vec3 vW; out vec4 o; void main() { vec2 p = vU / .030; float t = uT * 5. + vS * 9., f = .86 + .22 * ns(vec2(t, vS)); p.x += (ns(vec2(t * .7, vS + 3.)) - .5) * .55 * max(p.y + .6, 0.); p.y /= f; float y = p.y * .5, w = .52 * sqrt(max(0., 1. - pow((y + .10) / .92, 2.))) * mix(1., .18, sst(-.35, .95, y)); float b = sst(1., .25, abs(p.x) / (w + .001)) * step(abs(y + .10), .92); vec3 c = mix(vec3(1., .40, .07) * 5., vec3(1., .82, .46) * 13., b) * b; c += vec3(.10, .22, 1.) * sst(-.55, -.9, y) * b * 1.6; float d = length(vU); c += vec3(1., .46, .15) * (.00038 / (d * d + .0011) + .035 * exp(-d * 13.)) * sst(.30, .10, d) * f; o = vec4(c * uLampK * mix(1., exp(-uFogK * length(vW - uCam)), .7) * back(vW.z), 0.); }`;
// Лучи месяца из витражей: листы вдоль света, цвет снят с самого витража
const VS_RAY = `in vec3 position; in vec4 aRay; in vec4 aBox; uniform mat4 viewMatrix, projectionMatrix; out vec3 vW; out vec4 vR; flat out vec4 vB; void main() { vW = position; vR = aRay; vB = aBox; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
const FS_RAY = GL_COMMON + `in vec3 vW; in vec4 vR; flat in vec4 vB; uniform sampler2D tGl; out vec4 o; void main() { float v = vR.x, l = vR.y, d = length(vW - uCam); vec3 g = textureLod(tGl, vec2(mix(vB.x, vB.z, vR.z), mix(vB.y, vB.w, v)), 3.5).rgb; g = g * g + .035; float du = ns(vec2(l * 1.1 - uT * .06, v * 5. + vR.z * 7.)) * .6 + ns(vW.xy * 2.3 + vec2(uT * .11, uT * .05)) * .4; float a = sst(0., .10, v) * sst(1., .88, v) * exp(-l * .15) * sst(0., .7, vW.y) * sst(.5, 3., d) * (.45 + .75 * du); o = vec4(g * MOONC * a * vR.w * (uSkyK * .44 + uFlash * 1.6) * back(vW.z), 0.); }`;
// Пылинки в замке и снег во дворе: одна сетка, uSnow переключает
const VS_MOTE = `float sst(float a, float b, float x) { x = clamp((x - a) / (b - a), 0., 1.); return x * x * (3. - 2. * x); } in vec3 position; in vec4 iP; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uCam; uniform float uT, uSnow; uniform float uFy, uSnowY, uLeaf; out float vA; out vec2 vU; out vec3 vW;
void main() { vec3 p; float sn = step(iP.w, uSnow * 1.01), lf = uLeaf * step(.1, uSnow); float sp = mix(.05, (1.15 + iP.w * .7) * (1. - .42 * lf), uSnow); p.x = uCam.x + (iP.x - .5) * 14. + sin(uT * (.4 + iP.w) + iP.y * 40.) * (.35 + .5 * lf); p.z = uCam.z - .7 - iP.z * iP.z * 26.; p.y = mod(iP.y * 9. - uT * sp + sin(uT * .3 + iP.x * 30.) * .2, 9.) - .05 + uFy; float tw = .5 + .5 * sin(uT * (1. + iP.w * 2.) + iP.x * 50.); vec4 v = viewMatrix * vec4(p, 1.); float d = -v.z, r = mix(.0045 + d * .00075, .0045 + iP.w * .005 + d * .0009, uSnow); { float a = uT * (1.4 + iP.w * 2.) + iP.x * 60.; vec2 q = position.xy * mix(vec2(1.), vec2(2.6, 2.6 * (.25 + .75 * abs(sin(a * 1.3)))), lf); q = mix(q, mat2(cos(a), sin(a), -sin(a), cos(a)) * q, lf); v.xy += q * 2. * r; } vA = sst(mix(.6, 1.6, uSnow), mix(1.8, 4., uSnow), d) * mix(tw * .7, .62, uSnow) * mix(step(iP.w, .28), step(iP.w, mix(.62, .34, lf)), uSnow); if (uSnow > .1) vA *= sst(uSnowY - .4, uSnowY + 1.2, p.y - uFy); vU = position.xy * 2.; vW = p; gl_Position = projectionMatrix * v; }`;
const FS_MOTE = GL_COMMON + `in float vA; in vec2 vU; in vec3 vW; uniform float uSnow; uniform vec3 uLp[4], uLc[4]; out vec4 o; void main() { float a = sst(1., .15, length(vU)) * vA; vec3 c = mix(LAMP * .14 * uLampK, mix(vec3(.30, .38, .52), uCov * (.5 + 1.1 * MOONC), uLeaf) * uSkyK, uSnow); for (int i = 0; i < 4; i++) { vec3 l = uLp[i] - vW; c += uLc[i] / (dot(l, l) + 1.) * .55; } c *= mix(vec3(1.), uCov * 2., uLeaf * uSnow); vec3 l = uTorP - vW; float d2 = dot(l, l); c += uTorC * sst(.88, .99, dot(-l * inversesqrt(d2), uTorD)) / (d2 * .55 + 6.) * .35; if (uMuzC.r > .001) { l = uMuzP - vW; c += uMuzC / (dot(l, l) + .8) * .08; } o = vec4(c * a, a * .5 * uSnow); }`;
const VS_MIST = `in vec3 position; uniform float uFy; in vec4 iP; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uCam; out vec2 vU; out float vK; out vec3 vW; void main() { vec3 w = vec3(position.x * iP.y + uCam.x * .6, uFy + position.y * iP.z + iP.z * .5 - .6, uCam.z - iP.x); vU = position.xy; vK = iP.w; vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`;
const FS_MIST = GL_COMMON + `in vec2 vU; in float vK; in vec3 vW; uniform vec3 uLp[4], uLc[4]; uniform float uMist; out vec4 o; void main() { vec2 p = vW.xy * vec2(.22, .34) + vK * 9.1 + vec2(uT * .055 * (vK > .5 ? 1. : -1.), 0.); float a = sst(.42, .95, fb(p) * .7 + fb(p * 2.3 - uT * .05) * .5) * sst(.5, .12, vU.y) * sst(-.5, -.30, vU.y) * sst(.5, .3, abs(vU.x)) * sst(.02, .75, vW.y - uFy) * uMist; vec3 c = uFogC * 1.9 + vec3(.55, .66, .9) * uFlash * .10; for (int i = 0; i < 4; i++) { vec3 l = uLp[i] - vW; c += uLc[i] / (dot(l, l) + 5.) * .16; } if (uMuzC.r > .001) { vec3 l = uMuzP - vW; c += uMuzC / (dot(l, l) + 6.) * .10; } o = vec4(c * a, a); }`;
const VS_DECAL = `in vec3 position; in vec4 iP; in vec4 iR; in vec4 iC; uniform mat4 viewMatrix, projectionMatrix; out vec2 vU; out vec4 vC; out vec3 vW; void main() { float c = cos(iR.x), s = sin(iR.x); vec2 q = mat2(c, s, -s, c) * (position.xy * vec2(1., iR.y)) * iP.w * 1.6; vW = iP.xyz + vec3(q.x, 0., q.y); vec2 cell = vec2(mod(iR.z, 4.), floor(iR.z / 4.)); vU = (cell + position.xy * .97 + .5) / 4.; vC = iC; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`;
// Пятна на полу: тень (чёрный цвет) или пепел с тлеющими искрами; яркость тления — в цвете
const FS_DECAL = GL_COMMON + `in vec2 vU; in vec4 vC; in vec3 vW; uniform sampler2D tFx; uniform float uCrowd; out vec4 o; void main() { float t = texture(tFx, vU).a; if (vC.b > .5) { o = vec4(vC.rgb * t * vC.a * .22, t * vC.a * .3); return; } if (vC.r < .001) { o = vec4(0., 0., 0., t * vC.a); return; } float a = sst(.12, .6, t) * vC.a; float e = sst(.60, .80, fb(vW.xz * 23.) + t * .12); if (vC.r > vC.g * 3.2) e *= sst(.50, .72, fb(vW.xz * 5. + 9.));   /* угли в луже огня — россыпью, не сплошь */ o = vec4(vC.rgb * e * a * (.7 + .3 * sin(uT * 5. + vW.x * 9.)) * (1. - .5 * uCrowd), a * .82); }`;
const FS_BRIGHT = `precision highp float; float sst(float a, float b, float x) { x = clamp((x - a) / (b - a), 0., 1.); return x * x * (3. - 2. * x); } in vec2 vQ; uniform sampler2D tI; uniform vec2 uPx; out vec4 o; void main() { vec2 u = vQ * .5 + .5; vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec2 d = vec2(i % 2, i / 2) * 2. - 1.; vec3 s = min(texture(tI, u + d * uPx).rgb, vec3(24.)); if (!(dot(s, s) >= 0.)) s = vec3(0.); c += s / (1. + max(s.r, max(s.g, s.b)) * .35); } c *= .25; float m = max(c.r, max(c.g, c.b)); o = vec4(c * sst(.10, .75, m), 1.); }`;
const FS_DOWN = `precision highp float; in vec2 vQ; uniform sampler2D tI; uniform vec2 uPx; out vec4 o; void main() { vec2 u = vQ * .5 + .5; vec3 c = texture(tI, u).rgb * 4.; c += texture(tI, u + uPx).rgb + texture(tI, u - uPx).rgb + texture(tI, u + uPx * vec2(1, -1)).rgb + texture(tI, u - uPx * vec2(1, -1)).rgb; o = vec4(c / 8., 1.); }`;
const FS_UP = `precision highp float; in vec2 vQ; uniform sampler2D tI; uniform vec2 uPx; uniform float uK; out vec4 o; void main() { vec2 u = vQ * .5 + .5, p = uPx; vec3 c = (texture(tI, u + vec2(p.x, 0)).rgb + texture(tI, u - vec2(p.x, 0)).rgb + texture(tI, u + vec2(0, p.y)).rgb + texture(tI, u - vec2(0, p.y)).rgb) * 2.; c += texture(tI, u + p).rgb + texture(tI, u - p).rgb + texture(tI, u + p * vec2(1, -1)).rgb + texture(tI, u - p * vec2(1, -1)).rgb; o = vec4(c / 12. * uK, 1.); }`;
const FS_COMPOSITE = `precision highp float; float sst(float a, float b, float x) { x = clamp((x - a) / (b - a), 0., 1.); return x * x * (3. - 2. * x); } in vec2 vQ; uniform sampler2D tI, tBl, tFrost; uniform float uT, uHurt, uExp, uLow, uFade, uCold, uWhite, uSign; uniform vec2 uRes; out vec4 o;
float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main() { vec2 u = vQ * .5 + .5, c = u - .5; vec3 x = texture(tI, u).rgb; if (uHurt > .01) { float ca = uHurt * .006 * (dot(c, c) * 4. + .15); x.r = texture(tI, u + c * ca).r; x.b = texture(tI, u - c * ca).b; } vec3 b = texture(tBl, u).rgb; if (uSign > .01) { float L = dot(x, vec3(.3, .55, .15)); x = mix(x, vec3(L) * vec3(.42, .58, .95) * .62 * sst(6., 1., L) + x * sst(1.2, 3., L), uSign * .72); } x += b * .92; if (uSign > .01) x = mix(x, min(x, vec3(2.4)) * .34, uSign); x *= uExp;
  x = mix(x, vec3(dot(x, vec3(.3, .55, .15))), uLow * .45); x = aces(x * 1.05); float y = dot(x, vec3(.3, .59, .11)); x = mix(vec3(y), x, 1.12); x = mix(x * vec3(.92, .99, 1.12) + vec3(.002, .0025, .0090), x * vec3(1.05, 1.0, .92), sst(.04, .50, y)); x = pow(max(x, 0.), vec3(1. / 2.2)); x = mix(x, x * x * (3. - 2. * x), .24);
  float v = dot(c * vec2(1.0, .82), c * vec2(1.0, .82)); x *= 1. - sst(.10, .62, v) * .60; float e = sst(.05, .42, v); x = mix(x, vec3(.36, .0, .03) * (.35 + y), clamp(uHurt * 1.1 + uLow * (.35 + .18 * sin(uT * 5.)), 0., 1.) * e); if (uCold > .01) { vec2 q = texture(tFrost, u).rg; float gr = q.r > .004 ? q.g / q.r : 1., k = uCold * 1.15, a = q.r * sst(k + .02, k - .10, gr); vec2 ed = abs(c) * 2.; float e2 = max(ed.x, ed.y), hz = pow(sst(.80, 1.04, e2), 2.) * .34 * uCold; x = mix(x, vec3(.50, .64, .82), hz); x += vec3(.62, .80, 1.) * a * (.30 + .30 * h(floor(u * uRes * .5))) * (1. - .55 * x); }
  x += (h(gl_FragCoord.xy) - .5) / 255.; x = mix(x, vec3(.88, .93, 1.), uWhite); o = vec4(x * (1. - uFade), 1.); }`;
const VS_SIGN = `in vec3 position; in vec3 aS; uniform mat4 uCw, viewMatrix, projectionMatrix; out vec3 vS; void main() { vS = aS; gl_Position = projectionMatrix * viewMatrix * uCw * vec4(position, 1.); }`;
const FS_SIGN = `precision highp float; in vec3 vS; uniform float uT, uI, uOn, uM, uN, uBad; out vec4 o; float sst(float a, float b, float x) { x = clamp((x - a) / (b - a), 0., 1.); return x * x * (3. - 2. * x); }
void main() { float L = fract(vS.z) * 16., t = clamp(vS.x, 0., L), y = length(vec2(vS.x - t, vS.y)), d = y * 22., u = floor(vS.z) + t / L, show = sst(uOn, uOn - 2., u); float done = sst(uI + .2, uI - .3, u), pu = .82 + .18 * sin(uT * 8.), hd = exp(-pow((u - uM) * .60, 2.)) + exp(min(0., u - uM) * .22) * step(u, uM) * step(uI, u) * .55, fl = .75 + .25 * sin(u * .9 - uT * 9.);
  float thin = exp(-pow(d / 2.1, 2.)), wide = exp(-pow(d / 3.0, 2.)), gl = exp(-d / 4.8) * sst(22., 12., d); vec3 c = mix(vec3(.70, .84, 1.) * (thin * pu + gl * .30), vec3(.95, .98, 1.) * wide + vec3(.25, .46, 1.) * gl * .75 * fl, done) + vec3(1., .90, .62) * hd * (wide * 1.3 + gl * .8);
  float q = u - uI + y * 3.4 - uT * 5., ch = sst(.17, .07, abs(fract(q / 4.) - .5)) * sst(.46, .36, y) * step(abs(vS.x - t), 1e-4) * sst(uI + 1., uI + 2.4, u) * sst(uI + 12., uI + 6., u) * sst(7., 3., uI); c = mix(c, vec3(1., .62, .16) * .95, ch);   // стрелки бегут от начала туда, куда вести
  c = mix(c, vec3(1., .10, .05) * (thin + wide * .5 + gl * .55) * (1. - .55 * done), uBad); float a = mix(thin * .55, wide * .8, done) * show; o = vec4(c * show, a); }`;
const FS_PEN = `precision highp float; in vec3 vS; uniform float uT; uniform vec3 uC; out vec4 o; void main() { vec2 p = vS.xy; float d = length(p), q = exp(-d * d * 60.) * 1.4 + exp(-d * 6.) * .55 + (exp(-abs(p.x) * 30. - abs(p.y) * 5.) + exp(-abs(p.y) * 30. - abs(p.x) * 5.)) * (.5 + .12 * sin(uT * 31.)); q *= clamp(1.6 - d * 1.6, 0., 1.); o = vec4(uC * q, 0.); }`;
// Тонкий мягкий контур в плоскости: прямоугольник со скруглением, по нему бежит блик. Метры в vP, uB — половины сторон и радиус угла
const VS_HINT = `in vec3 position; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform vec3 uB; out vec2 vP; void main() { vP = position.xy * 2. * (uB.xy + .5); gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(vP, 0., 1.); }`;
const FS_HINT = `precision highp float; in vec2 vP; uniform vec3 uB, uC; uniform float uK, uT; out vec4 o; void main() { vec2 q = abs(vP) - uB.xy + uB.z; float d = abs(length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uB.z), w = fwidth(vP.x) + fwidth(vP.y), a = atan(vP.y, vP.x), r = .30 + .70 * pow(.5 + .5 * sin(a * 2. - uT * 3.2), 2.); float l = exp(-pow(d / (.014 + w * .8), 2.)) * .55 + exp(-d * 9.) * .24 + exp(-d * 3.4) * .06; l *= clamp((.5 - d) * 5., 0., 1.); o = vec4(uC * l * r * uK, 0.); }`;
// Метка рекорда: серебряная черта поперёк дороги и мерцающая завеса над ней
const FS_MARK = `precision highp float; float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } in vec2 vP; uniform vec3 uB, uC; uniform float uK, uT; out vec4 o; void main() { float x = vP.x / uB.x, y = (vP.y + uB.y) / (2. * uB.y), e = clamp((1. - abs(x)) * 5., 0., 1.); vec2 g = vec2(vP.x * 26., vP.y * 26. - uT * 5.), f = fract(g) - .5; float s = step(.93, h(floor(g))) * exp(-dot(f, f) * 26.) * exp(-y * 2.6); float l = exp(-y * 34.) * 2.2 + exp(-y * 7.) * (.26 + .10 * sin(vP.x * 5. + uT * 2.)) + s * 1.7; l *= y < 0. ? 0. : e * clamp((1. - y) * 4., 0., 1.); o = vec4(uC * l * uK, exp(-y * 34.) * .5 * e * uK * step(0., y)); }`;
// Вмятина: трещины звездой от удара тела, лежит на стене или на полу
const VS_DENT = `in vec3 position; in vec4 iP; in vec4 iN; in vec2 iD; uniform mat4 viewMatrix, projectionMatrix; out vec2 vU; out float vS, vA; out vec3 vW; void main() { vec3 n = iN.xyz, a = normalize(abs(n.y) > .7 ? cross(n, vec3(0., 0., 1.)) : cross(vec3(0., 1., 0.), n)), b = cross(n, a); vec2 q = position.xy * 2.; vU = q; vS = iN.w; vA = iD.x; vW = iP.xyz + (a * q.x + b * q.y) * iP.w + n * .015; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`;
const FS_DENT = GL_COMMON + `in vec2 vU; in float vS, vA; in vec3 vW; out vec4 o; void main() { float d = length(vU), a = atan(vU.y, vU.x) + .35 * fb(vU * 3. + vS), n = 9. + floor(h21(vec2(vS)) * 4.), f = a / 6.2832 * n, c = floor(f), l = .45 + .55 * h21(vec2(c, vS)), k = abs(fract(f) - .5) * 6.2832 / n * d; float cr = sst(.020 + .02 * (1. - d), .004, k) * sst(l, l * .6, d), ring = sst(.035, .008, abs(d - .30 - .10 * fb(vU * 4. + vS))) * .7 * step(.3, h21(vec2(c + 3., vS))), mid = sst(.26, .05, d + .12 * (ns(vU * 9. + vS) - .5)); float m = clamp(cr + ring + mid * .75, 0., 1.) * vA; o = vec4(vec3(.010, .009, .010) * m + LAMP * .02 * cr * vA, m * .82); }`;
// Столб света за телом (форма «вверх»): видна только задняя стенка, лицо врага остаётся чистым
const VS_COL = `in vec3 position; in vec2 uv; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec2 vU; out vec3 vW; void main() { vU = uv; vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`;
const FS_COL = GL_COMMON + `in vec2 vU; in vec3 vW; uniform vec3 uC; uniform float uK, uSeed; out vec4 o; void main() { vec2 p = vec2(vU.x * 14. + uSeed, vU.y * 3.2 - uT * 3.4); float n = fb(p) * .6 + fb(p * vec2(2.1, 1.4) + 4.) * .4, up = uK * 1.6, h = sst(up, up - .5, vU.y) * sst(1., .25, vU.y), st = sst(.42, .75, n); float fade = sst(1., .45, uK); vec3 c = uC * (st * 1.7 + .22) * h * fade + vec3(1.) * pow(st, 5.) * h * fade * .8; o = vec4(c, 0.); }`;
// Кольцо по полу (форма «вниз»): фронт с рваным краем и след за ним
const FS_WAVE = GL_COMMON + `in vec2 vU; in vec3 vW; uniform vec3 uC; uniform float uK, uSeed; out vec4 o; void main() { vec2 q = vU * 2. - 1.; float d = length(q), a = atan(q.y, q.x), n = fb(vec2(a * 3., d * 5. - uT * .8) + uSeed), r = mix(.12, .96, 1. - pow(1. - uK, 2.4)); float fr = exp(-pow((d - r + (n - .5) * .08) * 27., 2.)), tr = sst(r - .30, r, d) * step(d, r) * sst(.35, .75, n) * .16; float f = pow(1. - uK, 1.2); o = vec4((uC * (fr * .55 + tr * .7) + vec3(.9) * pow(fr, 4.) * .16) * f * sst(1., .94, d) * uFxK, fr * f * .25); }`;
// Щит: палочка рисует круг. uBad — кривой круг дешёвой палки, uHot — пора отбивать
const FS_SHIELD = `precision highp float; in vec3 vS; uniform float uT, uK, uBad, uHot, uA; uniform vec3 uC; out vec4 o; float sst(float a, float b, float x) { x = clamp((x - a) / (b - a), 0., 1.); return x * x * (3. - 2. * x); }
void main() { vec2 p = vS.xy; float a = atan(p.x, p.y) / 6.2832 + .5, w = uBad * (.035 * sin(a * 19. + 2.) + .022 * sin(a * 43. + uT * 2.)), d = length(p) - .80 - w, on = sst(a - .015, a + .015, uK * 1.03); float fr = fract(a * 7. + .1), gap = mix(1., sst(.05, .24, fr) * sst(0., .10, 1. - fr), uBad), line = exp(-pow(d * 62., 2.)), ln2 = exp(-pow((d + .115) * 90., 2.)) * (1. - uBad), g = exp(-abs(d) * 15.) * .28; float c = abs(fract(a * 24. - uT * .04) - .5), rn = (1. - uBad) * step(abs(d + .057), .034) * step(.12, c) * step(c, .30 + .1 * sin(floor(a * 24. - uT * .04) * 7.3)) * .55; float hd = exp(-pow((a - uK) * 40., 2.)) * step(uK, .995) * exp(-abs(d) * 30.) * 1.6; vec3 col = mix(uC, vec3(1., .86, .45), uHot); float q = (line * 1.1 + ln2 * .6 + rn + g) * on * gap * (.75 + .5 * uHot) + hd; o = vec4((col * q + vec3(.8) * line * on * gap * uHot) * uA, q * .15 * uA); }`;
if (typeof window !== 'undefined') window.HS_SH = { VS_HINT, FS_HINT, FS_MARK, VS_DENT, FS_DENT, VS_COL, FS_COL, FS_WAVE, FS_SHIELD, VS_SIGN, FS_SIGN, FS_PEN, VS_STATIC, FS_STATIC, FS_EMIT, VS_CHAR, FS_CHAR, FS_XRAY, FS_GUN, FS_SKY, VS_QUAD, VS_FX, FS_FX, VS_FIRE, FS_FIRE, VS_CANDLE, FS_CANDLE, VS_FLAME, FS_FLAME, VS_RAY, FS_RAY, VS_MOTE, FS_MOTE, VS_MIST, FS_MIST, VS_DECAL, FS_DECAL, FS_BRIGHT, FS_DOWN, FS_UP, FS_COMPOSITE };
