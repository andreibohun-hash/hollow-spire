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
      const m = /(Left|Right)Hand(Index|Middle|Ring|Pinky|Thumb)([123])/.exec(b); if (m) this.fing[i] = (m[1] === 'Left' ? -1 : 1) * (m[2] === 'Thumb' ? 9 : +m[3]); const w = /(Left|Right)(Wing|Sleeve)(\d?)/.exec(b); if (w) this.loose[i] = { side: w[1] === 'Left' ? 1 : -1, wing: w[2] === 'Wing' ? +w[3] : 0 };
    }
    this.hip = P('Hips')[1] - minY; this.k = this.hip / src.Hips[1];
  }
}

// Поза одного чудовища: смешивает клипы, добавляет отдачу и тянущиеся руки, считает матрицы костей
class Pose {
  constructor(sk) {
    const N = sk.A.n; this.sk = sk; this.d = new Float32Array(N * 4); this.from = new Float32Array(N * 4); this.fo = [0, 0, 0]; this.off = [0, 0, 0]; this.R = new Float32Array(sk.n * 4); this.P = new Float32Array(sk.n * 3); this.S = new Float32Array(sk.n * 4);
    this.clip = 'idle'; this.t = 0; this.rate = 1; this.loop = true; this.fade = 1; this.fadeT = 0.2; this.reach = 0; this.curl = 0.55; this.stride = 1; this.fx = 0; this.fy = 0; this.vx = 0; this.vy = 0; this.hx = 0; this.hy = 0; this.look = [0, 0]; this.first = true; this.wing = 0; this.face = 0; this.stand = 0; this.hd = new Float32Array([0, 0, 0, 1]);
  }
  play(clip, o = {}) { if (this.clip === clip && !o.again) { if (o.rate !== undefined) this.rate = o.rate; return; } this.from.set(this.d); this.fo = this.off.slice(); this.clip = clip; this.t = o.at || 0; this.rate = o.rate === undefined ? 1 : o.rate; this.loop = !!o.loop; this.fade = this.first ? 1 : 0; this.fadeT = o.fade || 0.22; }
  punch(yaw, pitch, head) { this.vx += pitch * 9; this.vy += yaw * 9; if (head) { this.hx += pitch * 1.1; this.hy += yaw * 1.4; } }
  update(dt) {
    const sk = this.sk, A = sk.A, b = A.m.bones, d = this.d; this.t += dt * this.rate; this.fade = Math.min(1, this.fade + dt / this.fadeT); this.first = false;
    A.sample(this.clip, this.t, d, this.off, this.loop);
    if (this.stride !== 1) for (const n of ['LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg']) { const i = b.indexOf(n) * 4, w = Math.acos(Math.min(1, Math.abs(d[i + 3]))) * this.stride, s = Math.hypot(d[i], d[i + 1], d[i + 2]) || 1, g = Math.sign(d[i + 3]) || 1, z = Math.sin(w) / s * g; d[i] *= z; d[i + 1] *= z; d[i + 2] *= z; d[i + 3] = Math.cos(w); }
    if (this.fade < 1) { const u = this.fade * this.fade * (3 - 2 * this.fade); for (let i = 0; i < d.length; i += 4) Q.slerp(d, i, this.from, i, d, i, u); for (let k = 0; k < 3; k++) this.off[k] = this.fo[k] + (this.off[k] - this.fo[k]) * u; }
    if (this.reach > 0.01) for (const [n, x, w] of [['LeftArm', 1, 0.8], ['LeftForeArm', 1, 0.75], ['RightArm', -1, 0.66], ['RightForeArm', -1, 0.7]]) { const fo = n.includes('Fore'), q = Q.from([x, 0, 0], [x * (fo ? -0.10 : 0.30), (fo ? 0.16 : -0.12) + Math.sin(this.t * 1.7 + x * 2) * 0.07, 1]), i = b.indexOf(n) * 4; Q.slerp(d, i, d, i, q, 0, this.reach * w); }
    // пружина отдачи: грудь и голова
    this.vx += (-this.fx * 130 - this.vx * 13) * dt; this.vy += (-this.fy * 130 - this.vy * 13) * dt; this.fx += this.vx * dt; this.fy += this.vy * dt; const e = Math.exp(-dt * 7); this.hx *= e; this.hy *= e;
    const tor = Q.axis(1, 0, 0, this.fx), t2 = new Float32Array(4); Q.mul(t2, 0, Q.axis(0, 1, 0, this.fy), 0, tor, 0); const hd = new Float32Array(4); Q.mul(hd, 0, Q.axis(0, 1, 0, this.hy + this.look[0]), 0, Q.axis(1, 0, 0, this.hx + this.look[1]), 0);
    for (const n of ['Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand']) { const i = b.indexOf(n) * 4; Q.mul(d, i, t2, 0, d.slice(i, i + 4), 0); if (n === 'Neck' || n === 'Head') Q.mul(d, i, hd, 0, d.slice(i, i + 4), 0); } this.hd = hd;
    this.solve();
  }
  solve() {
    const sk = this.sk, R = this.R, P = this.P, T0 = sk.T0, d = this.d, t = new Float32Array(4);
    for (const i of sk.order) {
      const p = sk.parent[i], m = sk.map[i], f = sk.fing[i];
      if (m >= 0) { Q.mul(R, i * 4, d, m * 4, T0, i * 4); const fc = this.face && (sk.names[i] === 'Head' ? this.face : sk.names[i] === 'Neck' ? this.face * 0.5 : 0); if (fc > 0.01) { Q.mul(t, 0, this.hd, 0, T0, i * 4); Q.slerp(R, i * 4, R, i * 4, t, 0, fc); } }   // лицо к игроку, даже когда клип роняет голову
      else if (p >= 0) { Q.mul(t, 0, R, p * 4, Q.inv(T0.subarray(p * 4, p * 4 + 4)), 0); if (f) { const a = Math.abs(f) === 9 ? 0.35 : this.curl * (0.9 + 0.35 * Math.sin(i * 2.4)); Q.mul(t, 0, t.slice(), 0, Q.axis(0, Math.abs(f) === 9 ? Math.sign(f) : 0, Math.abs(f) === 9 ? 0 : Math.sign(f), a), 0); } const lo = sk.loose[i]; if (lo) { if (lo.wing) { const a = this.wing * [0, 1, 0.55, 0.45][lo.wing]; Q.mul(t, 0, t.slice(), 0, Q.axis(0, 0, 1, lo.side * a), 0); if (lo.wing === 1) Q.mul(t, 0, t.slice(), 0, Q.axis(0, 1, 0, lo.side * -this.wing * 0.35), 0); } else Q.slerp(t, 0, t.slice(), 0, [0, 0, 0, 1], 0, 0.78); } Q.mul(R, i * 4, t, 0, T0, i * 4); }
      else R.set(T0.subarray(i * 4, i * 4 + 4), i * 4);
      if (p >= 0 && sk.names[i] !== 'Hips') { const v = Q.rot(R, p * 4, sk.off[i]); P[i * 3] = P[p * 3] + v[0]; P[i * 3 + 1] = P[p * 3 + 1] + v[1]; P[i * 3 + 2] = P[p * 3 + 2] + v[2]; }
      else { P[i * 3] = this.off[0] * sk.k; const oy = this.off[1]; P[i * 3 + 1] = sk.hip + (oy + (Math.max(oy, -0.07) - oy) * this.stand) * sk.k; /* stand: парящие в мантиях не приседают */ P[i * 3 + 2] = this.off[2] * sk.k; }
    }
  }
  // Матрицы 3×4 для шейдера: поворот R·R0⁻¹, сдвиг P − Q·P0
  write(out, o) {
    const sk = this.sk, S = this.S;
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
if (typeof module !== 'undefined') module.exports = { Q, Anims, Skeleton, Pose };
