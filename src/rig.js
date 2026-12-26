'use strict';
// ---------------------------------------------------------------------------
// Скелеты чудовищ: перенос клипов Mixamo на пять разных скелетов, смешивание, отдача от попаданий, крылья и свисающие рукава.
// Клип хранит повороты костей в пространстве модели относительно Т-позы (tools/blender/anims.py).
// Кости размечены в tools/assets/rig.py. Модели Tripo стоят в А-позе, поэтому руки и ноги сначала доворачиваются до Т-позы источника (align).
// Кватернионы лежат в плоских массивах [x, y, z, w]; лицо модели смотрит в +z, то есть на игрока.
// ---------------------------------------------------------------------------
const Q = {
  mul(o, i, a, j, b, k) { const ax = a[j], ay = a[j + 1], az = a[j + 2], aw = a[j + 3], bx = b[k], by = b[k + 1], bz = b[k + 2], bw = b[k + 3]; o[i] = aw * bx + ax * bw + ay * bz - az * by; o[i + 1] = aw * by - ax * bz + ay * bw + az * bx; o[i + 2] = aw * bz + ax * by - ay * bx + az * bw; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz; },
  inv(a) { return [-a[0], -a[1], -a[2], a[3]]; },
  rot(q, j, v) { const x = q[j], y = q[j + 1], z = q[j + 2], w = q[j + 3], tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; },
  slerp(o, i, a, j, b, k, t) { let d = a[j] * b[k] + a[j + 1] * b[k + 1] + a[j + 2] * b[k + 2] + a[j + 3] * b[k + 3]; const s = d < 0 ? -1 : 1; d *= s; let p, q; if (d > 0.9995) { p = 1 - t; q = t; } else { const h = Math.acos(d), r = 1 / Math.sin(h); p = Math.sin((1 - t) * h) * r; q = Math.sin(t * h) * r; } q *= s; let x = a[j] * p + b[k] * q, y = a[j + 1] * p + b[k + 1] * q, z = a[j + 2] * p + b[k + 2] * q, w = a[j + 3] * p + b[k + 3] * q; const m = 1 / Math.hypot(x, y, z, w); o[i] = x * m; o[i + 1] = y * m; o[i + 2] = z * m; o[i + 3] = w * m; },
  axis(x, y, z, a) { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; },
  from(a, b) { const m = Math.hypot(...a), n = Math.hypot(...b), u = a.map((v) => v / m), w = b.map((v) => v / n), d = u[0] * w[0] + u[1] * w[1] + u[2] * w[2]; if (d < -0.9999) return [0, 0, 1, 0]; const q = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0], 1 + d], l = Math.hypot(...q); return q.map((v) => v / l); },
  mat(m) { const k = Math.hypot(m[0], m[4], m[8]), a = m[0] / k, b = m[1] / k, c = m[2] / k, d = m[4] / k, e = m[5] / k, f = m[6] / k, g = m[8] / k, h = m[9] / k, i = m[10] / k, t = a + e + i; let q; if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(h - f) / s, (c - g) / s, (d - b) / s, s / 4]; } else if (a > e && a > i) { const s = Math.sqrt(1 + a - e - i) * 2; q = [s / 4, (b + d) / s, (c + g) / s, (h - f) / s]; } else if (e > i) { const s = Math.sqrt(1 + e - a - i) * 2; q = [(b + d) / s, s / 4, (f + h) / s, (c - g) / s]; } else { const s = Math.sqrt(1 + i - a - e) * 2; q = [(c + g) / s, (f + h) / s, s / 4, (d - b) / s]; } const l = Math.hypot(...q); return q.map((v) => v / l); },
};
const LIMB = { LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', RightArm: 'RightForeArm', RightForeArm: 'RightHand', LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', RightUpLeg: 'RightLeg', RightLeg: 'RightFoot' };

class Anims {                              // клипы: повороты 22 костей по кадрам + смещение таза
  constructor(meta, buf) { this.m = meta; this.q = new Int16Array(buf); this.n = meta.bones.length; }
  // Поза клипа в момент t: повороты в out (22×4), смещение таза в off; walk = true — без продвижения вперёд
  sample(name, t, out, off, loop) {
    const c = this.m.clips[name], N = this.n, dur = (c.n - 1) / this.m.fps; let u = loop ? ((t % dur) + dur) % dur : Math.min(Math.max(t, 0), dur - 1e-4); const f = u * this.m.fps, i = Math.floor(f), k = f - i, base = c.off / 2, a = base + i * N * 4, b = base + Math.min(i + 1, c.n - 1) * N * 4, q = this.q;   // off в файле — в байтах
    for (let j = 0; j < N * 4; j += 4) Q.slerp(out, j, q, a + j, q, b + j, k);
    const o = base + c.n * N * 4 + i * 3, p = base + c.n * N * 4 + Math.min(i + 1, c.n - 1) * 3; for (let j = 0; j < 3; j++) off[j] = (q[o + j] + (q[p + j] - q[o + j]) * k) / 8000;
    if (loop) { off[0] -= c.move[0] * u / dur; off[2] -= c.move[2] * u / dur; }
  }
}

// ---------------------------------------------------------------------------
// ПОЛЁТ. Игрок швыряет врагов: корпус — твёрдое тело (Toss), руки, ноги, рукава и шлейф волочатся за ним по инерции (Pose.rag).
//   Состояния: float (он же hang) висит и барахтается · fly кувырком · down рухнул и встаёт (вставать начинает на 45%) · stuck прилип или насажен · dead тряпкой
//   topple валится бревном вокруг стоп по n (u: медленно тронулся, быстро рухнул); следующий down лежит там же, а встаёт обратно на стопы
//   o = { v: [vx, vy, vz] м/с в осях Three (vz = −vs), y: низ тела над полом, м, yaw, u: доля состояния, n: [nx, nz] нормаль стены у stuck или куда падать у topple, why: wall|web|spike }
// ---------------------------------------------------------------------------
const TOSSED = { float: 1, hang: 1, fly: 1, down: 1, stuck: 1, topple: 1 };
// kill.how: тело улетело целым; нормаль удара — пол, потолок или стена n = [nx, −ns]
const AWAY = { void: 1, glass: 1 }, hitN = (n, how) => (/^(floor|slam|topple|lamp|shelf)$/.test(how) ? [0, 1, 0] : how === 'ceil' ? [0, -1, 0] : n && (n[0] || n[1]) ? [n[0], 0, n[1]] : null);
class Toss {                               // поворот тела целиком, в осях модели (рыскание уже вычтено); капсула не проваливается сквозь пол
  constructor(h, r, seed = 0) { this.h = h; this.r = r; this.s = seed; this.q = new Float32Array([0, 0, 0, 1]); this.w = [0, 0, 0]; this.t = 0; this.st = ''; this.on = false; this.v = [0, 0, 0]; this.bump = 0; this.m = new Float32Array(4); }
  start() { this.on = true; this.q.set([0, 0, 0, 1]); this.w = [0, 0, 0]; this.t = 0; this.st = ''; this.up = 0; this.pv = this.ox = this.oz = 0; }
  // Кратчайший поворот от нынешнего положения к цели, в виде вектора
  err(b) { const m = this.m; Q.mul(m, 0, b, 0, Q.inv(this.q), 0); const g = m[3] < 0 ? -1 : 1, l = Math.hypot(m[0], m[1], m[2]) || 1e-6, a = 2 * Math.atan2(l, Math.abs(m[3])) / l * g; return [m[0] * a, m[1] * a, m[2] * a]; }
  spring(b, k, d, dt) { const e = this.err(b), n = Math.max(1, Math.ceil(dt * 60 - 0.01)), h = dt / n; for (let i = 0; i < 3; i++) for (let j = 0; j < n; j++) { this.w[i] += (e[i] * k - this.w[i] * d) * h; } }
  // Лежачее положение: ось тела на пол, спиной или животом — что ближе
  lie(dir) { if (this.flat) { const u = Q.rot(this.q, 0, [0, 1, 0]), h = new Float32Array(4); if (u[1] > 0 && !(this.back && this.st === 'dead')) return [0, 0, 0, 1]; Q.mul(h, 0, Q.from(u, [0, -1, 0]), 0, this.q, 0); return h; } const a = Q.rot(this.q, 0, [0, 1, 0]), f = Q.rot(this.q, 0, [0, 0, 1]); let x = a[0], z = a[2], l = Math.hypot(x, z); if (l < 0.35) { x = dir[0]; z = dir[1]; l = Math.hypot(x, z) || 1; } x /= l; z /= l; const up = f[1] >= -0.05 ? 1 : -1, Y = [x, 0, z], Z = [0, up, 0], X = [Y[1] * Z[2] - Y[2] * Z[1], Y[2] * Z[0] - Y[0] * Z[2], Y[0] * Z[1] - Y[1] * Z[0]]; this.face = up; this.az = Math.atan2(x, z); return Q.mat([X[0], Y[0], Z[0], 0, X[1], Y[1], Z[1], 0, X[2], Y[2], Z[2], 0]); }
  step(dt, st, o) {
    const c = Math.cos(o.yaw || 0), s = Math.sin(o.yaw || 0), V = o.v || [0, 0, 0], v = [V[0] * c - V[2] * s, V[1], V[0] * s + V[2] * c], was = this.st, nu = st !== was, sp = Math.hypot(v[0], v[2]), t = (this.t += dt), S = this.s; if (nu) { this.st = st; this.t0 = t; }
    this.v = v; this.V = V; const sl = Math.sin(S * 7.3), cl = Math.cos(S * 5.1);
    if (st === 'float') {                  // лежит на воздухе, медленно поворачивается
      const a = t - this.t0, yw = Q.axis(0, 1, 0, sl * 0.9 + a * 0.55 * (cl < 0 ? -1 : 1)), lean = Q.axis(1, 0, 0, -0.75 - 0.28 * Math.sin(t * 1.9 + S)), rl = Q.axis(0, 0, 1, 0.38 * Math.sin(t * 1.4 + S * 2)), b = new Float32Array(4); Q.mul(b, 0, yw, 0, lean, 0); Q.mul(b, 0, b.slice(), 0, rl, 0); this.spring(b, 26, 6.5, dt);
    } else if (st === 'fly') {             // кувырок вперёд по ходу броска; вниз летит плашмя, спиной
      if (v[1] < -7 && sp < -v[1] * 0.6) this.spring(this.lie([sl, cl]), 130, 16, dt);
      else { const k = 1 - Math.exp(-dt * (t - this.t0 < 0.12 ? 26 : 9)), n = Math.min(10.5, 2.2 + sp * 0.78 + Math.abs(v[1]) * 0.12), l = sp || 1, T = [v[2] / l * n + sl * 1.3, cl * 2.4, -v[0] / l * n + cl * 1.1]; for (let i = 0; i < 3; i++) this.w[i] += (T[i] - this.w[i]) * k; }
    } else if (st === 'stuck') {           // спиной к стене, наискось; на пике — обмяк поперёк неё
      if (nu) { const n = o.n || [0, 0], a = Math.atan2(n[0], n[1]) - (o.yaw || 0), f = Q.axis(0, 1, 0, n[0] || n[1] ? a * 0.62 : 0)   /* лицом не строго от стены, а чуть к игроку */, b = new Float32Array(4); Q.mul(b, 0, f, 0, Q.axis(1, 0, 0, o.why === 'spike' ? 0.75 : -0.10), 0); Q.mul(b, 0, b.slice(), 0, Q.axis(0, 0, 1, sl * (o.why === 'web' ? 0.7 : 0.45)), 0); this.to = b; this.w = this.w.map((x) => x * 0.25); } this.spring(this.to, 260, 24, dt);
    } else if (st === 'topple') {          // качнулся назад, перевалился через край стопы, рухнул
      if (nu) { const n = o.n && (o.n[0] || o.n[1]) ? o.n : [0, -1], l = Math.hypot(n[0], n[1]); this.nm = [(n[0] * c - n[1] * s) / l, (n[0] * s + n[1] * c) / l]; this.q0 = this.q.slice(); this.pv = 1; } const [x, z] = this.nm, u = Math.min(1, o.u || 0), a = Math.PI / 2 * (u * u * (0.22 + 0.78 * u) - 0.05 * Math.sin(Math.PI * Math.min(1, u / 0.35))), b = new Float32Array(4); Q.slerp(b, 0, this.q0, 0, [0, 0, 0, 1], 0, Math.min(1, u * 2.5)); Q.mul(this.q, 0, Q.axis(z, 0, -x, a), 0, b, 0); this.w = [0, 0, 0]; this.to = Q.axis(z, 0, -x, Math.PI / 2); this.az = Math.atan2(x, z); this.face = z > 0.05 ? -1 : 1;
    } else if (st === 'down' || st === 'dead') { if (nu && was === 'topple') { if (st === 'down') this.w = [-this.nm[1] * 1.9, 0, this.nm[0] * 1.9]; } else if (nu) this.to = this.lie([sl, cl]); this.spring(this.to, o.y > 0.35 ? 40 : 210, 19, dt); }
    else this.spring([0, 0, 0, 1], 90, 15, dt);                                        // встаёт
    const w = this.w, l = Math.hypot(w[0], w[1], w[2]); if (l > 1e-4 && dt > 0) { const b = new Float32Array(4); Q.mul(b, 0, Q.axis(w[0] / l, w[1] / l, w[2] / l, l * dt), 0, this.q, 0); const n = 1 / Math.hypot(b[0], b[1], b[2], b[3]); for (let i = 0; i < 4; i++) this.q[i] = b[i] * n; }
    if (st === 'fly' || st === 'float' || st === 'stuck') this.pv *= Math.exp(-dt * 8); const Y = Q.rot(this.q, 0, [0, 1, 0]), a = Math.abs(Y[1]), H = this.h / 2, pv = this.pv, g = Math.hypot(Y[0], Y[2]), j = pv * (H + (g > 1e-3 ? this.r * (1 - Y[1]) / g : 0)); this.ox = Y[0] * j; this.oz = Y[2] * j; this.c = a * (H - this.r) + this.r + pv * this.r * (a + g - 1);        // высота середины над нижней точкой капсулы
  }
}
const LIMBS = [['LeftArm', 'LeftForeArm', 'LeftHand', 1, 1], ['RightArm', 'RightForeArm', 'RightHand', -1, 1], ['LeftUpLeg', 'LeftLeg', 'LeftFoot', 1, 0], ['RightUpLeg', 'RightLeg', 'RightFoot', -1, 0]];

class Skeleton {                           // подготовленный скелет одной модели
  constructor(meta, A, minY, height) {
    const names = meta.bones, n = names.length, src = A.m.rest, ix = Object.fromEntries(names.map((b, i) => [b, i])); this.n = n; this.names = names; this.ix = ix; this.parent = meta.parent; this.A = A; this.height = height;
    this.R0 = new Float32Array(n * 4); this.P0 = meta.rest.map((m) => [m[3], m[7], m[11]]); meta.rest.forEach((m, i) => this.R0.set(Q.mat(m), i * 4));
    const P = (b) => this.P0[ix[b]], al = names.map(() => null);
    for (const [b, c] of Object.entries(LIMB)) if (ix[b] !== undefined) { const d = [0, 1, 2].map((k) => P(c)[k] - P(b)[k]), s = [0, 1, 2].map((k) => src[c][k] - src[b][k]); al[ix[b]] = Q.from(d, s); }
    this.T0 = new Float32Array(n * 4); this.map = new Int16Array(n).fill(-1); this.off = []; this.loose = {}; this.fing = new Int8Array(n); this.order = [];
    const seen = new Set(), visit = (i) => { if (seen.has(i)) return; if (this.parent[i] >= 0) visit(this.parent[i]); seen.add(i); this.order.push(i); }; for (let i = 0; i < n; i++) visit(i);
    for (const i of this.order) {
      const p = this.parent[i], b = names[i]; if (!al[i]) al[i] = p >= 0 && /Hand|Foot|Toe/.test(b) && !/Foot|Toe/.test(b) ? al[p] : [0, 0, 0, 1]; Q.mul(this.T0, i * 4, al[i], 0, this.R0, i * 4); this.map[i] = A.m.bones.indexOf(b);
      this.off[i] = p >= 0 ? Q.rot(Q.inv(this.R0.slice(p * 4, p * 4 + 4)), 0, [0, 1, 2].map((k) => this.P0[i][k] - this.P0[p][k])) : [0, 0, 0];
      const m = /(Left|Right)Hand(Index|Middle|Ring|Pinky|Thumb)([123])/.exec(b); if (m) this.fing[i] = (m[1] === 'Left' ? -1 : 1) * (m[2] === 'Thumb' ? 9 : +m[3]); const w = /(Left|Right)(Wing|Sleeve|Train)(\d?)/.exec(b); if (w) this.loose[i] = { side: w[1] === 'Left' ? 1 : -1, wing: w[2] === 'Wing' ? +w[3] : 0, train: w[2] === 'Train' ? +w[3] : 0 }; if (w && w[2] === 'Train') this.train = true;
    }
    this.pieces = Object.entries(meta.pieces || {}).map(([b, c]) => ({ i: ix[b], c, side: Math.sign(c[0]) }));   // куски расколотой модели: [x, y, z, радиус]
    this.hip = P('Hips')[1] - minY; this.k = this.hip / src.Hips[1];
    // кукла: длины звеньев, направления Т-позы, цепочки ткани (рукав, шлейф, крыло)
    const dist = (a, b) => Math.hypot(...[0, 1, 2].map((k) => P(a)[k] - P(b)[k])), dir = (a, b) => { const v = [0, 1, 2].map((k) => src[b][k] - src[a][k]), l = Math.hypot(...v); return v.map((x) => x / l); }; this.limbs = LIMBS.map(([a, b, c, sd, arm]) => ({ a, b, c, sd, arm, ia: ix[a], j: [a, b, c].map((q) => A.m.bones.indexOf(q) * 4), l1: dist(a, b), l2: dist(b, c), d1: dir(a, b), d2: dir(b, c) }));
    this.mid = [0, (minY + height) * 0.5, 0]; this.chains = {}; for (const i in this.loose) { const b = names[i], m = /^(\D+)(\d?)$/.exec(b); if (+m[2] > 1) continue; const ids = [+i]; for (let k = 2; ix[m[1] + k] !== undefined; k++) ids.push(ix[m[1] + k]); const d = ids.map((q, k) => { const n = ids[k + 1]; return n === undefined ? null : [0, 1, 2].map((c) => this.P0[n][c] - this.P0[q][c]); }); const e = d.length > 1 ? d[d.length - 2] : [0, -0.3, 0]; d[d.length - 1] = e; this.chains[i] = { ids, len: d.map((v) => Math.hypot(...v)), dir: d.map((v) => { const l = Math.hypot(...v); return v.map((x) => x / l); }), wing: /Wing/.test(b) }; }
  }
}

// Поза одного чудовища: смешивает клипы, добавляет отдачу и тянущиеся руки, считает матрицы костей
class Pose {
  constructor(sk) {
    const N = sk.A.n; this.sk = sk; this.d = new Float32Array(N * 4); this.from = new Float32Array(N * 4); this.fo = [0, 0, 0]; this.off = [0, 0, 0]; this.R = new Float32Array(sk.n * 4); this.P = new Float32Array(sk.n * 3); this.S = new Float32Array(sk.n * 4);
    this.clip = 'idle'; this.t = 0; this.rate = 1; this.loop = true; this.fade = 1; this.fadeT = 0.2; this.reach = 0; this.hang = 0; this.curl = 0.55; this.stride = 1; this.fx = 0; this.fy = 0; this.vx = 0; this.vy = 0; this.hx = 0; this.hy = 0; this.look = [0, 0]; this.first = true; this.wing = 0; this.face = 0; this.stand = 0; this.hd = new Float32Array([0, 0, 0, 1]); this.tr = 0; this.wt = Math.random() * 9; this.seed = this.wt * 3.7; this.toss = null; this.flut = 0; this.slump = 0;
  }
  // Полёт: звать вместо play каждый кадр, пока тело не своё; потом update как обычно. k — масштаб модели, r — толщина тела в метрах модели
  fling(st, o, k = 1, r = 0.2) {
    if (st === 'hang') st = 'float'; if (st === 'dead') st = this.away ? 'fly' : o.why === 'spike' ? 'stuck' : st;   // мёртвый: улетает в пропасть или окно, висит на пиках или падает — роняет его ядро
    const T = this.toss || (this.toss = new Toss(this.sk.height, r, this.seed)); if (!T.on) { if (this.first) this.update(0); T.start(); const P = this.P, ix = this.sk.ix, at = (n) => [P[ix[n] * 3], P[ix[n] * 3 + 1], P[ix[n] * 3 + 2]]; this.pts = this.sk.limbs.map((l) => [at(l.b), at(l.b), at(l.c), at(l.c)]); this.tail = {}; this.bend = [0, 0]; this.rise = 0; this.y0 = this.P[ix.Hips * 3 + 1]; this.ent = 0; }
    this.rag = { st, o, k }; if (st !== 'down') this.rise = 0;
  }
  free() { if (!this.toss || !this.toss.on) return; this.toss.on = false; this.rag = null; this.clip = ''; this.flut = 0; this.tp = null; this.hk = 0; }
  // Раскололся: куски (геометрия broken) разлетаются по скорости удара. o = { v, n, y, yaw, how }; после этого кости больше не считаются
  burst(o, k = 1) {
    if (this.shards || !this.sk.pieces.length) return false; if (this.first) this.update(0); this.write(new Float32Array(this.sk.n * 12), 0); const c = Math.cos(o.yaw || 0), s = Math.sin(o.yaw || 0), R = Math.random, L = (a) => [(a[0] * c - a[2] * s) / k, a[1] / k, (a[0] * s + a[2] * c) / k]; let V = o.v || [0, 0, 0]; const sp = Math.hypot(...V), nm = hitN(o.n, o.how);
    if (nm) { const d = V[0] * nm[0] + V[1] * nm[1] + V[2] * nm[2]; if (d < 0) V = V.map((x, i) => (x - 1.45 * d * nm[i]) * 0.55); } V = L(V); const P = this.P, S = this.S, mid = [0, 0, 0]; this.shards = this.sk.pieces.map((q) => { const v = Q.rot(S, q.i * 4, [0, 1, 2].map((j) => q.c[j] - this.sk.P0[q.i][j])); return { i: q.i, c: q.c, r: Math.max(0.05, q.c[3] * 0.7), p: [0, 1, 2].map((j) => P[q.i * 3 + j] + v[j]), q: S.slice(q.i * 4, q.i * 4 + 4) }; });
    for (const q of this.shards) for (let j = 0; j < 3; j++) mid[j] += q.p[j] / this.shards.length; const e = (1.1 + sp * 0.16) / k; for (const q of this.shards) { const d = [0, 1, 2].map((j) => q.p[j] - mid[j]), a = 0.65 + R() * 0.7; q.v = [0, 1, 2].map((j) => V[j] * a + d[j] * e * 2.6 + (R() - 0.5) * e * 1.6); q.v[1] += (0.7 + R() * 1.2) / k; q.w = [0, 1, 2].map(() => (R() - 0.5) * (6 + sp * 1.2)); }
    this.rag = null; this.floor = -(o.y || 0) / k; this.g = 11 / k; return true;
  }
  scatter(dt) { const m = new Float32Array(4); for (const q of this.shards) { q.v[1] -= this.g * dt; for (let j = 0; j < 3; j++) q.p[j] += q.v[j] * dt; const f = this.floor + q.r; if (q.p[1] < f) { q.p[1] = f; if (q.v[1] < -1.2) { q.v[1] *= -0.28; q.w = q.w.map((x) => x * 0.55); } else { q.v[1] = 0; q.w = q.w.map((x) => x * Math.exp(-dt * 14)); } q.v[0] *= 1 - dt * 5; q.v[2] *= 1 - dt * 5; } const w = q.w, l = Math.hypot(...w); if (l > 0.01 && dt) { Q.mul(m, 0, Q.axis(w[0] / l, w[1] / l, w[2] / l, l * dt), 0, q.q, 0); const n = 1 / Math.hypot(...m); for (let j = 0; j < 4; j++) q.q[j] = m[j] * n; } this.P.set(q.p, q.i * 3); } }
  doll(dt) {
    const sk = this.sk, T = this.toss, { st, o, k } = this.rag, d = this.d, b = sk.A.m.bones, gl = sk.train || this.glide, u = o.u || 0; this.wt += dt; this.ent += dt;
    if (st === 'topple') {                         // бревном: поза застыла, всё тело едет одним поворотом
      const tp = this.tp || (this.tp = { d: d.slice(), h: [this.P[sk.ix.Hips * 3], this.P[sk.ix.Hips * 3 + 1] - T.h / 2, this.P[sk.ix.Hips * 3 + 2]], q: Q.inv(T.q) }), q = new Float32Array(4); T.step(dt, st, { ...o, y: o.y || 0, k }); Q.mul(q, 0, T.q, 0, tp.q, 0); for (let i = 0; i < d.length; i += 4) Q.mul(d, i, q, 0, tp.d, i); const e = Q.rot(q, 0, tp.h); this.off[0] = (e[0] + T.ox) / sk.k; this.off[1] = (e[1] + T.c - sk.hip) / sk.k; this.off[2] = (e[2] + T.oz) / sk.k; const s0 = this.stand; this.stand = 0; this.face = 0; this.flut = 0.5; this.solve(dt); this.stand = s0; const P = this.P, at = (n) => { const i = sk.ix[n] * 3; return [P[i], P[i + 1], P[i + 2]]; }; sk.limbs.forEach((l, i) => { const X = this.pts[i]; X[1] = X[0]; X[0] = at(l.b); X[3] = X[2]; X[2] = at(l.c); }); return;
    } if (this.tp) { this.tp = null; this.hk = 1; this.ho = d.slice(); this.hf = this.off.slice(); }
    if (st === 'down' && u > 0.45 && !gl) {        // встаёт: клип падения задом наперёд, развёрнутый туда, куда лёг
      const c = T.face > 0 ? 'death_back' : 'death_forward', D = sk.A.m.clips[c].dur; if (!this.rise) { this.rise = 1; this.from.set(d); this.px = [T.ox / sk.k, T.oz / sk.k]; this.fo = this.off.slice(); this.fo[0] -= this.px[0]; this.fo[2] -= this.px[1]; const q = new Float32Array(sk.A.n * 4), f = [0, 0, 0]; sk.A.sample(c, D - 0.05, q, f, false); const a = Q.rot(q, b.indexOf('Spine1') * 4, [0, 1, 0]); let y = T.az - Math.atan2(a[0], a[2]); y = Math.atan2(Math.sin(y), Math.cos(y)); this.yo = y; }
      const w = Math.min(1, (u - 0.45) / 0.55), e = w * w * (3 - 2 * w), m = Math.min(1, w * 3.2), h = m * m * (3 - 2 * m); sk.A.sample(c, (D - 0.05) * (1 - e) + 0.25 * e, d, this.off, false); this.off[0] *= 0.15; this.off[2] *= 0.15; const y = Q.axis(0, 1, 0, this.yo * (1 - e)); for (let i = 0; i < d.length; i += 4) Q.mul(d, i, y, 0, d.slice(i, i + 4), 0); if (h < 1) { for (let i = 0; i < d.length; i += 4) Q.slerp(d, i, this.from, i, d, i, h); for (let i = 0; i < 3; i++) this.off[i] = this.fo[i] + (this.off[i] - this.fo[i]) * h; } this.off[0] += this.px[0] * (1 - e); this.off[2] += this.px[1] * (1 - e); this.flut = 0.6; this.solve(dt); return;
    }
    const n = Math.max(1, Math.ceil(dt / 0.0095)), h = dt / n, iv = 1 / k, y0 = -(o.y || 0) * iv; T.step(dt, st === 'down' && u > 0.45 ? '' : st, { ...o, y: o.y || 0, k }); const v = T.v, q = T.q;
    // корпус: выгибается против ветра, голова болтается
    const wl = Q.rot(Q.inv(q), 0, [-v[0], -v[1], -v[2]]), K = st === 'fly' ? 0.055 : 0.03, cl = (x, m) => Math.max(-m, Math.min(m, x)), bx = cl(wl[2] * K, 0.5) + (st === 'float' ? 0.18 * Math.sin(this.wt * 3.1) : 0) + (st === 'stuck' && o.why === 'spike' ? 0.5 : 0), bz = cl(-wl[0] * K, 0.4) + (st === 'float' ? 0.14 * Math.sin(this.wt * 2.3 + 1) : 0), kb = 1 - Math.exp(-dt * 10); this.bend[0] += (bx - this.bend[0]) * kb; this.bend[1] += (bz - this.bend[1]) * kb;
    const set = (nm, a, c) => { const i = b.indexOf(nm) * 4, t = Q.axis(1, 0, 0, this.bend[0] * a), z = Q.axis(0, 0, 1, this.bend[1] * a); Q.mul(d, i, q, 0, t, 0); Q.mul(d, i, d.slice(i, i + 4), 0, z, 0); }; set('Hips', -0.4); set('Spine', 0); set('Spine1', 0.5); set('Spine2', 1); set('Neck', 1.7); set('Head', 2.3); for (const s of ['Left', 'Right']) set(s + 'Shoulder', 1);
    const m = sk.mid, hp = sk.P0[sk.ix.Hips], e = Q.rot(q, 0, [hp[0] - m[0], hp[1] - m[1], hp[2] - m[2]]), t0 = Math.min(1, this.ent * 9), cy = T.c; this.off[0] = (e[0] + T.ox) / sk.k; this.off[1] = ((cy + e[1]) * t0 + this.y0 * (1 - t0) - sk.hip) / sk.k; this.off[2] = (e[2] + T.oz) / sk.k; if (this.hk > 0) { this.hk = Math.max(0, this.hk - dt * 4); const w = 1 - this.hk * this.hk; for (const n of ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'RightShoulder']) { const i = b.indexOf(n) * 4; Q.slerp(d, i, this.ho, i, d, i, w); } for (let i = 0; i < 3; i++) this.off[i] = this.hf[i] + (this.off[i] - this.hf[i]) * w; } const st0 = this.stand; this.stand = 0; this.face = 0; this.solve(0);
    const chest = d.slice(b.indexOf('Spine2') * 4, b.indexOf('Spine2') * 4 + 4), hips = d.slice(b.indexOf('Hips') * 4, b.indexOf('Hips') * 4 + 4), P = this.P, G = st === 'float' ? 3.5 : 9.8, t = this.wt, fl = st === 'float', web = o.why === 'web' && st === 'stuck', mu = fl ? 0.06 : st === 'fly' ? 0.012 : web ? 0.10 : st === 'down' && u > 0.45 ? 0.02 : 0.0006;
    sk.limbs.forEach((L, li) => {
      const R = L.arm ? chest : hips, A = [P[L.ia * 3], P[L.ia * 3 + 1], P[L.ia * 3 + 2]], X = this.pts[li], f = t * (L.arm ? 8.2 : 6.6) + li * 2.2, sd = L.sd; let r1, r2;
      if (fl || web) { const a = web ? 0.25 : 1; r1 = L.arm ? [0.80 * sd, 0.45 + 0.55 * a * Math.sin(f), 0.15 + 0.65 * a * Math.cos(f)] : [0.24 * sd, -0.80, 0.20 + 0.75 * a * Math.sin(f)]; r2 = L.arm ? [0.45 * sd, 0.75 + 0.35 * Math.sin(f - 1), 0.35 + 0.5 * a * Math.cos(f - 0.9)] : [0.08 * sd, -0.85, -0.45 + 0.55 * a * Math.sin(f - 1.1)]; } else { r1 = L.arm ? [0.85 * sd, 0.40, -0.10] : [0.34 * sd, -0.85, 0.28]; r2 = L.arm ? [0.6 * sd, 0.62, 0.30] : [0.14 * sd, -0.72, -0.55]; }
      const u1 = Q.rot(R, 0, r1), u2 = Q.rot(R, 0, r2), n1 = L.l1 / Math.hypot(...r1), n2 = L.l2 / Math.hypot(...r2), fw = Q.rot(R, 0, [0, 0, 1]), [p, pp, w, wp] = X, dr = Math.exp(-h * (fl ? 3.5 : 1.6)), rf = L.arm ? 0.05 : 0.07;
      for (let s = 0; s < n; s++) {
        for (const [a, c] of [[p, pp], [w, wp]]) for (let i = 0; i < 3; i++) { const vv = (a[i] - c[i]) * dr, g = i === 1 ? -G * iv * h * h : 0, sh = v[i] * iv * h; c[i] = a[i] - sh; a[i] += vv + g - sh; }
        for (let i = 0; i < 3; i++) { p[i] += (A[i] + u1[i] * n1 - p[i]) * mu; w[i] += (p[i] + u2[i] * n2 - w[i]) * mu; }
        // колено гнётся вперёд, локоть назад
        const gx = p[0] - (A[0] + w[0]) / 2, gy = p[1] - (A[1] + w[1]) / 2, gz = p[2] - (A[2] + w[2]) / 2, sg = L.arm ? -1 : 1, gd = (gx * fw[0] + gy * fw[1] + gz * fw[2]) * sg; if (gd < 0.05) { const z = (0.05 - gd) * 0.5 * sg; for (let i = 0; i < 3; i++) { p[i] += fw[i] * z; w[i] -= fw[i] * z * 0.5; } }
        for (let it = 0; it < 2; it++) { this.link(A, p, L.l1, 0, 1); this.link(p, w, L.l2, 0.35, 0.65); const x = w[0] - A[0], y = w[1] - A[1], z = w[2] - A[2], l = Math.hypot(x, y, z) || 1, mn = (L.l1 + L.l2) * 0.42; if (l < mn) { const e = (mn - l) / l; w[0] += x * e; w[1] += y * e; w[2] += z * e; } for (const a of X.length ? [p, w] : []) { this.out(a, L.arm ? 0.16 : 0.10); if (a[1] < y0 + rf) { a[1] = y0 + rf; const c = a === p ? pp : wp; c[0] += (a[0] - v[0] * iv * h - c[0]) * 0.3; c[2] += (a[2] - v[2] * iv * h - c[2]) * 0.3; } } }
        this.link(A, p, L.l1, 0, 1); this.link(p, w, L.l2, 0, 1);
      }
      const j = L.j, q1 = new Float32Array(4), q2 = new Float32Array(4); Q.mul(q1, 0, Q.from(Q.rot(R, 0, L.d1), [p[0] - A[0], p[1] - A[1], p[2] - A[2]]), 0, R, 0); Q.mul(q2, 0, Q.from(Q.rot(q1, 0, L.d2), [w[0] - p[0], w[1] - p[1], w[2] - p[2]]), 0, q1, 0); d.set(q1, j[0]); d.set(q2, j[1]); if (L.arm) d.set(q2, j[2]); else { Q.mul(d, j[2], q2, 0, Q.axis(1, 0, 0, 0.45), 0); d.set(d.slice(j[2], j[2] + 4), j[2] + 4); }
    });
    this.flut = 0.8 + Math.min(1.4, Math.hypot(v[0], v[1], v[2]) * 0.12); this.solve(dt); this.stand = st0;
  }
  link(a, b, l, ka, kb) { const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], r = Math.hypot(x, y, z) || 1e-5, e = (r - l) / r; if (ka) { a[0] += x * e * ka; a[1] += y * e * ka; a[2] += z * e * ka; } b[0] -= x * e * kb; b[1] -= y * e * kb; b[2] -= z * e * kb; }
  out(a, r) { const P = this.P, i = this.sk.ix.Hips * 3, j = this.sk.ix.Neck * 3, x = P[j] - P[i], y = P[j + 1] - P[i + 1], z = P[j + 2] - P[i + 2], l2 = x * x + y * y + z * z, t = Math.max(0, Math.min(1, ((a[0] - P[i]) * x + (a[1] - P[i + 1]) * y + (a[2] - P[i + 2]) * z) / l2)), u = a[0] - P[i] - x * t, v = a[1] - P[i + 1] - y * t, w = a[2] - P[i + 2] - z * t, l = Math.hypot(u, v, w) || 1e-5; if (l < r) { const e = (r - l) / l; a[0] += u * e; a[1] += v * e; a[2] += w * e; } }
  // Ткань в полёте: точки цепочки догоняют корень, ветер их полощет
  cloth(i, dt) {
    const sk = this.sk, C = sk.chains[i], P = this.P, R = this.R, T = this.toss, o = this.rag.o, iv = 1 / this.rag.k, v = T.v, pr = sk.parent[i], t = new Float32Array(4), y0 = -(o.y || 0) * iv + 0.02; Q.mul(t, 0, R, pr * 4, Q.inv(sk.T0.subarray(pr * 4, pr * 4 + 4)), 0); let X = this.tail[i], a = [P[pr * 3], P[pr * 3 + 1], P[pr * 3 + 2]]; const f = Q.rot(R, pr * 4, sk.off[i]); for (let k = 0; k < 3; k++) a[k] += f[k];
    if (!X) { X = this.tail[i] = []; let c = a; C.ids.forEach((id, n) => { const w = Q.rot(t, 0, C.dir[n]); c = [0, 1, 2].map((k) => c[k] + w[k] * C.len[n]); X.push(c.slice(), c.slice()); }); } const dr = Math.exp(-dt * (C.wing ? 7 : 5)), sp = Math.hypot(v[0], v[1], v[2]), g = (this.rag.st === 'float' ? 1.8 : 6) * iv * dt * dt, fl = (0.6 + sp * 0.32) * iv * dt * 0.35, tw = this.wt; let q = t.slice(); this.cq = this.cq || {};
    C.ids.forEach((id, n) => {
      const p = X[n * 2], c = X[n * 2 + 1], w = Q.rot(q, 0, C.dir[n]), L = C.len[n], kk = C.wing ? 0.22 : n ? 0.035 : 0.10; for (let k = 0; k < 3; k++) { const vv = (p[k] - c[k]) * dr, sh = v[k] * iv * dt; c[k] = p[k] - sh; p[k] += vv - sh - (k === 1 ? g : 0) + Math.sin(tw * (13 + k * 3.1) - n * 1.5 + i * 2 + k * 2) * fl; p[k] += (a[k] + w[k] * L - p[k]) * kk; } if (p[1] < y0) p[1] = y0;
      const D = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], l = Math.hypot(...D) || 1e-5; for (let k = 0; k < 3; k++) D[k] /= l; let m = D[0] * w[0] + D[1] * w[1] + D[2] * w[2]; const lim = C.wing ? 0.3 : n ? 0.05 : -0.2; if (m < lim) { const z = lim - m + 0.1; for (let k = 0; k < 3; k++) D[k] += w[k] * z; const z1 = Math.hypot(...D); for (let k = 0; k < 3; k++) D[k] /= z1; } for (let k = 0; k < 3; k++) p[k] = a[k] + D[k] * L;
      const r = new Float32Array(4); Q.mul(r, 0, Q.from(w, D), 0, q, 0); q = r; this.cq[id] = r; a = p;
    });
  }
  play(clip, o = {}) { if (this.clip === clip && !o.again) { if (o.rate !== undefined) this.rate = o.rate; return; } this.from.set(this.d); this.fo = this.off.slice(); this.clip = clip; this.t = o.at || 0; this.rate = o.rate === undefined ? 1 : o.rate; this.loop = !!o.loop; this.fade = this.first ? 1 : 0; this.fadeT = o.fade || 0.22; }
  punch(yaw, pitch, head) { this.vx += pitch * 9; this.vy += yaw * 9; if (head) { this.hx += pitch * 1.1; this.hy += yaw * 1.4; } }
  update(dt) {
    if (this.shards) return this.scatter(dt); if (this.rag) { this.first = false; return this.doll(dt); } const sk = this.sk, A = sk.A, b = A.m.bones, d = this.d; this.t += dt * this.rate; this.fade = Math.min(1, this.fade + dt / this.fadeT); this.first = false;
    A.sample(this.clip, this.t, d, this.off, this.loop);
    if (this.stride !== 1) for (const n of ['LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg']) { const i = b.indexOf(n) * 4, w = Math.acos(Math.min(1, Math.abs(d[i + 3]))) * this.stride, s = Math.hypot(d[i], d[i + 1], d[i + 2]) || 1, g = Math.sign(d[i + 3]) || 1, z = Math.sin(w) / s * g; d[i] *= z; d[i + 1] *= z; d[i + 2] *= z; d[i + 3] = Math.cos(w); }
    if (this.fade < 1) { const u = this.fade * this.fade * (3 - 2 * this.fade); for (let i = 0; i < d.length; i += 4) Q.slerp(d, i, this.from, i, d, i, u); for (let k = 0; k < 3; k++) this.off[k] = this.fo[k] + (this.off[k] - this.fo[k]) * u; }
    if (this.reach > 0.01) for (const [n, x, w] of [['LeftArm', 1, 0.8], ['LeftForeArm', 1, 0.75], ['RightArm', -1, 0.66], ['RightForeArm', -1, 0.7]]) { const fo = n.includes('Fore'), q = Q.from([x, 0, 0], [x * (fo ? -0.10 : 0.30), (fo ? 0.16 : -0.12) + Math.sin(this.t * 1.7 + x * 2) * 0.07, 1]), i = b.indexOf(n) * 4; Q.slerp(d, i, d, i, q, 0, this.reach * w); }
    // Тяжёлые руки (тролль): висят и раскачиваются в такт шагу, кулак с дубиной внизу
    if (this.hang > 0.01) for (const [n, x] of [['LeftArm', 1], ['LeftForeArm', 1], ['RightArm', -1], ['RightForeArm', -1]]) { const l = d[b.indexOf(x > 0 ? 'RightUpLeg' : 'LeftUpLeg') * 4], fo = n.includes('Fore'), q = Q.from([x, 0, 0], [x * (fo ? 0.12 : 0.42), -1, (fo ? 0.34 : 0.05) - l * (fo ? 1.5 : 1.1)]), i = b.indexOf(n) * 4; Q.slerp(d, i, d, i, q, 0, this.hang); }
    // Парящая мантия: ноги не шагают, а висят и чуть отстают, корпус подаётся вперёд, шлейф поднимается на ходу; после смерти клип берёт своё
    if (sk.train) { this.wt += dt; const go = this.clip === 'walk' ? Math.min(1, this.rate) : 0, k = this.stand; this.tr += (go - this.tr) * Math.min(1, dt * 2.2); if (k > 0.01) { const sw = Math.sin(this.wt * 1.3) * 0.05, le = this.tr * 0.20; for (const [n, a] of [['LeftUpLeg', 0.10 + sw], ['RightUpLeg', 0.16 - sw], ['LeftLeg', 0.30 + sw], ['RightLeg', 0.36 - sw], ['Spine', le * 0.5], ['Spine1', le], ['Spine2', le * 1.25]]) { const i = b.indexOf(n) * 4, q = Q.axis(1, 0, 0, a); if (/Leg/.test(n)) Q.slerp(d, i, d, i, q, 0, k); else Q.mul(d, i, Q.axis(1, 0, 0, a * k), 0, d.slice(i, i + 4), 0); } const i = b.indexOf('Hips') * 4; Q.slerp(d, i, d, i, [0, 0, 0, 1], 0, 0.7 * k); } }
    // открыт для удара: колени подогнуты, грудь и голова падают, руки висят и дрожат
    if (this.slump > 0.01) { const k = this.slump, w = Math.sin(this.t * 23) * 0.02; for (const [n, a] of [['Spine', 0.16], ['Spine1', 0.40], ['Spine2', 0.62], ['Neck', 0.80], ['Head', 1.0]]) { const i = b.indexOf(n) * 4; Q.mul(d, i, Q.axis(1, 0, 0, (a + w) * k), 0, d.slice(i, i + 4), 0); } for (const [n, x] of [['LeftArm', 1], ['LeftForeArm', 1], ['RightArm', -1], ['RightForeArm', -1]]) { const i = b.indexOf(n) * 4; Q.slerp(d, i, d, i, Q.from([x, 0, 0], [x * 0.16 + w, -1, 0.42 + w]), 0, 0.9 * k); } for (const [n, a] of [['LeftUpLeg', -1.05], ['RightUpLeg', -0.36], ['LeftLeg', 1.00], ['RightLeg', 1.10]]) { const i = b.indexOf(n) * 4; Q.slerp(d, i, d, i, Q.axis(1, 0, 0, a), 0, k); } this.off[1] -= 0.30 * k; }
    // пружина отдачи: грудь и голова
    this.vx += (-this.fx * 130 - this.vx * 13) * dt; this.vy += (-this.fy * 130 - this.vy * 13) * dt; this.fx += this.vx * dt; this.fy += this.vy * dt; const e = Math.exp(-dt * 7); this.hx *= e; this.hy *= e;
    const tor = Q.axis(1, 0, 0, this.fx), t2 = new Float32Array(4); Q.mul(t2, 0, Q.axis(0, 1, 0, this.fy), 0, tor, 0); const hd = new Float32Array(4); Q.mul(hd, 0, Q.axis(0, 1, 0, this.hy + this.look[0]), 0, Q.axis(1, 0, 0, this.hx + this.look[1]), 0);
    for (const n of ['Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand']) { const i = b.indexOf(n) * 4; Q.mul(d, i, t2, 0, d.slice(i, i + 4), 0); if (n === 'Neck' || n === 'Head') Q.mul(d, i, hd, 0, d.slice(i, i + 4), 0); } this.hd = hd;
    this.solve();
  }
  solve(dt) {                               // dt задан только в полёте: там ткань считается точками
    const sk = this.sk, R = this.R, P = this.P, T0 = sk.T0, d = this.d, t = new Float32Array(4), fly = this.rag && dt > 0;
    for (const i of sk.order) {
      const p = sk.parent[i], m = sk.map[i], f = sk.fing[i];
      if (m >= 0) { Q.mul(R, i * 4, d, m * 4, T0, i * 4); const fc = this.face && (sk.names[i] === 'Head' ? this.face : sk.names[i] === 'Neck' ? this.face * 0.5 : 0) * (1 - 0.62 * this.slump); if (fc > 0.01) { Q.mul(t, 0, this.hd, 0, T0, i * 4); Q.slerp(R, i * 4, R, i * 4, t, 0, fc); } }   // лицо к игроку, даже когда клип роняет голову
      else if (p >= 0) { Q.mul(t, 0, R, p * 4, Q.inv(T0.subarray(p * 4, p * 4 + 4)), 0); if (f) { const a = Math.abs(f) === 9 ? 0.35 : this.curl * (0.9 + 0.35 * Math.sin(i * 2.4)); Q.mul(t, 0, t.slice(), 0, Q.axis(0, Math.abs(f) === 9 ? Math.sign(f) : 0, Math.abs(f) === 9 ? 0 : Math.sign(f), a), 0); } const lo = sk.loose[i]; if (lo && this.rag) { if (fly && sk.chains[i]) this.cloth(i, dt); if (this.cq && this.cq[i]) t.set(this.cq[i]); } else if (lo) { if (lo.train) { const n = lo.train, a = this.tr, w = this.wt * 2.3 - n * 1.15 + lo.side * 0.5; if (n === 1) t.set([0, 0, 0, 1]); Q.mul(t, 0, Q.axis(1, 0, 0, a * [0, 0.30, -0.10, -0.16, -0.10][n] + Math.sin(w) * (0.03 + 0.05 * n) * (0.35 + 0.65 * a)), 0, t.slice(), 0); Q.mul(t, 0, Q.axis(0, 1, 0, Math.sin(w * 0.63 + n) * 0.045 * n + lo.side * 0.05 * a), 0, t.slice(), 0); } else if (lo.wing) { const a = this.wing * [0, 1, 0.55, 0.45][lo.wing]; Q.mul(t, 0, t.slice(), 0, Q.axis(0, 0, 1, lo.side * a), 0); if (lo.wing === 1) Q.mul(t, 0, t.slice(), 0, Q.axis(0, 1, 0, lo.side * -this.wing * 0.35), 0); } else Q.slerp(t, 0, t.slice(), 0, [0, 0, 0, 1], 0, 0.78); } Q.mul(R, i * 4, t, 0, T0, i * 4); }
      else R.set(T0.subarray(i * 4, i * 4 + 4), i * 4);
      if (p >= 0 && sk.names[i] !== 'Hips') { const v = Q.rot(R, p * 4, sk.off[i]); P[i * 3] = P[p * 3] + v[0]; P[i * 3 + 1] = P[p * 3 + 1] + v[1]; P[i * 3 + 2] = P[p * 3 + 2] + v[2]; }
      else { P[i * 3] = this.off[0] * sk.k; const oy = this.off[1]; P[i * 3 + 1] = sk.hip + (oy + (Math.max(oy, -0.07) - oy) * this.stand * (1 - this.slump)) * sk.k; /* stand: парящие в мантиях не приседают */ P[i * 3 + 2] = this.off[2] * sk.k; }
    }
  }
  // Матрицы 3×4 для шейдера: поворот R·R0⁻¹, сдвиг P − Q·P0
  write(out, o) {
    const sk = this.sk, S = this.S; if (this.shards) { out.fill(0, o, o + sk.n * 12); for (const s of this.shards) { const X = Q.rot(s.q, 0, [1, 0, 0]), Y = Q.rot(s.q, 0, [0, 1, 0]), Z = Q.rot(s.q, 0, [0, 0, 1]), c = s.c, k = o + s.i * 12; for (let r = 0; r < 3; r++) { out[k + r * 4] = X[r]; out[k + r * 4 + 1] = Y[r]; out[k + r * 4 + 2] = Z[r]; out[k + r * 4 + 3] = s.p[r] - X[r] * c[0] - Y[r] * c[1] - Z[r] * c[2]; } } return; }
    for (let i = 0; i < sk.n; i++) {
      Q.mul(S, i * 4, this.R, i * 4, Q.inv(sk.R0.subarray(i * 4, i * 4 + 4)), 0); const x = S[i * 4], y = S[i * 4 + 1], z = S[i * 4 + 2], w = S[i * 4 + 3], p = sk.P0[i], k = o + i * 12;
      const a = 1 - 2 * (y * y + z * z), b = 2 * (x * y - z * w), c = 2 * (x * z + y * w), d = 2 * (x * y + z * w), e = 1 - 2 * (x * x + z * z), f = 2 * (y * z - x * w), g = 2 * (x * z - y * w), h = 2 * (y * z + x * w), l = 1 - 2 * (x * x + y * y);
      out[k] = a; out[k + 1] = b; out[k + 2] = c; out[k + 3] = this.P[i * 3] - (a * p[0] + b * p[1] + c * p[2]); out[k + 4] = d; out[k + 5] = e; out[k + 6] = f; out[k + 7] = this.P[i * 3 + 1] - (d * p[0] + e * p[1] + f * p[2]); out[k + 8] = g; out[k + 9] = h; out[k + 10] = l; out[k + 11] = this.P[i * 3 + 2] - (g * p[0] + h * p[1] + l * p[2]);
    }
  }
  at(name) { const i = this.sk.ix[name] * 3; return [this.P[i], this.P[i + 1], this.P[i + 2]]; }
  // Точка модели в покое, жёстко привязанная к кости → координаты в текущей позе
  fromRest(name, p) { const sk = this.sk, i = sk.ix[name], c = sk.P0[i], v = Q.rot(this.S, i * 4, [p[0] - c[0], p[1] - c[1], p[2] - c[2]]); return [this.P[i * 3] + v[0], this.P[i * 3 + 1] + v[1], this.P[i * 3 + 2] + v[2]]; }
  // Точка модели → координаты в позе покоя (сюда ложится рана); кость — ближайшая из списка
  toRest(p) { let best = 0, m = 1e9; const sk = this.sk; for (let i = 0; i < sk.n; i++) { if (sk.map[i] < 0) continue; const x = this.P[i * 3] - p[0], y = this.P[i * 3 + 1] - p[1], z = this.P[i * 3 + 2] - p[2], q = x * x + y * y + z * z; if (q < m) { m = q; best = i; } } const S = Q.inv(this.S.subarray(best * 4, best * 4 + 4)), v = Q.rot(S, 0, [p[0] - this.P[best * 3], p[1] - this.P[best * 3 + 1], p[2] - this.P[best * 3 + 2]]); return [v[0] + sk.P0[best][0], v[1] + sk.P0[best][1], v[2] + sk.P0[best][2]]; }
}
if (typeof module !== 'undefined') module.exports = { Q, Anims, Skeleton, Pose, Toss, TOSSED, AWAY, hitN };
