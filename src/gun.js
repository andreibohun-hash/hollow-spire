'use strict';
// ---------------------------------------------------------------------------
// Магия от первого лица: рука с палочкой, жезл-веер, посох-астролябия. Живёт в группе, которая повторяет камеру.
// Отдача кистью, качание, росчерк перезарядки, руны-счётчик, вспышка, огонёк-фонарь. Детали палочки меняются картами:
// core — кристалл на острие, runes — парящие рунные кольца, eye — око над рукоятью (tools/assets/wands.py).
// Все позы — в метрах от глаз: x вправо, y вверх, z назад. Острие смотрит в −z, начало координат — у кончиков пальцев.
// ---------------------------------------------------------------------------
const GUN_POSE = {
  // at — где пальцы; tilt — наклон к центру кадра; tip — откуда летит заклинание; back / up — отдача; bench — осмотр между волнами [x, y, z, rx, ry, rz]
  wand:  { at: [0.066, -0.150, -0.455], tilt: [0.235, 0.165, -0.10], tip: [0, 0, -0.31], back: 0.014, up: 0.055, bench: [0.045, 0.205, -0.86, 0.50, 1.22, 0.05] },
  fan:   { at: [0.070, -0.165, -0.470], tilt: [0.250, 0.150, -0.06], tip: [0, 0.012, -0.34], back: 0.050, up: 0.200, bench: [0.05, 0.215, -0.92, 0.50, 1.02, -0.30] },
  storm: { at: [0.078, -0.205, -0.500], tilt: [0.230, 0.140, -0.04], tip: [0, 0, -0.345], back: 0.006, up: 0.012, bench: [0.03, 0.205, -1.02, 0.46, 1.12, 0.0] },
};
const WAND_TIP = [-0.318, -0.340, -0.353, -0.368], RING_Z = [-0.115, -0.170, -0.222];
function createGun(g) {
  const { THREE, scene, U, near } = g, R = g.R, V3 = THREE.Vector3, T = g.tex, root = new THREE.Group(), hold = new THREE.Group(), body = new THREE.Group(); scene.add(root); root.add(hold); hold.add(body);
  const gl = { uLp: { value: near.uLp.value.map((v) => v.clone()) }, uLc: { value: near.uLc.value.map((v) => v.clone()) } }, KEY = [[[-0.75, 0.85, -0.45], [1.5, 1.20, 0.90]], [[0.95, 0.5, -1.0], [0.45, 0.75, 1.35]], [[-0.6, -0.45, -0.7], [0.35, 0.75, 0.50]], [[0.2, 1.1, -2.0], [1.4, 0.85, 0.42]]];
  const mk = (k, o = {}) => { const m = g.objMat(T[k], { gun: true, side: THREE.DoubleSide, ...o }); m.uniforms.uLp = gl.uLp; m.uniforms.uLc = gl.uLc; return m; };
  const M = { wand: mk('wand', { rune: true }), part: mk('wand', { rune: true }), hand: mk('hand'), gem: mk(null, { tint: [0.85, 0.42, 0.10], ro: 0.10, emis: [0.9, 0.40, 0.08] }) };
  const mesh = (geo, m, p = body) => { const o = new THREE.Mesh(g.models[geo], m); o.frustumCulled = false; o.layers.set(1); p.add(o); return o; }, grp = (p = body) => { const o = new THREE.Group(); p.add(o); return o; };
  const sets = { wand: grp(), fan: grp(), storm: grp() }; mesh('wand_base', M.wand, sets.wand); mesh('fan_base', M.wand, sets.fan); mesh('fan_gem', M.gem, sets.fan); mesh('storm_base', M.wand, sets.storm);
  const alt = { core: [0, 1, 2, 3].map((i) => { const q = grp(sets.wand); mesh('core' + i, M.part, q); mesh('gem' + i, M.gem, q); return q; }), runes: [0, 1, 2, 3].map((i) => { const q = grp(sets.wand); for (let k = 0; k < i; k++) { const r = mesh('ring' + k, M.part, q); r.position.z = RING_Z[k]; } return q; }), eye: [0, 1, 2, 3].map((i) => { const q = grp(sets.wand); if (i) mesh('eye' + i, M.part, q); return q; }) };
  const orb = grp(sets.storm); orb.position.z = -0.345; const rot = grp(orb), rot2 = grp(orb), rot3 = grp(orb); mesh('storm_rotor', M.wand, rot); mesh('storm_band', M.part, rot2); mesh('storm_gem', M.gem, rot3);
  const hr = mesh('hand', M.hand);
  // Вспышка заклинания: звезда с кольцом, мягкое свечение и постоянный огонёк на острие
  const fxm = (c) => new THREE.MeshBasicMaterial({ map: T.fx, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false, color: new THREE.Color(...c) }), cell = (i) => { const q = new THREE.PlaneGeometry(1, 1), u = q.attributes.uv; for (let k = 0; k < 4; k++) u.setXY(k, ((i % 4) + 0.5 + (u.getX(k) - 0.5) * 0.97) / 4, (Math.floor(i / 4) + 0.5 + (u.getY(k) - 0.5) * 0.97) / 4); return q; };
  const bill = (i, c) => { const o = new THREE.Mesh(cell(i), fxm(c)); o.layers.set(1); o.renderOrder = 45; o.frustumCulled = false; root.add(o); return o; }, fl = [bill(6, [4.4, 2.2, 0.72]), bill(13, [3.2, 1.9, 0.8])], glow = bill(1, [1, 0.55, 0.18]);
  const st = { kick: 0, kv: 0, up: 0, uv: 0, side: 0, sv: 0, fire: 0, spin: 0, sp: 0, heat: 0, sway: [0, 0], ly: 0, lp: 0, id: 'wand', show: 1, light: 0, charge: 1, tr: 0 }, A = new V3(), B = new V3(); const lerp = (a, b, k) => a + (b - a) * k, ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const gun = { root, hold, body, st, visible: true, M, sets, alt, hr, pose: GUN_POSE, tip: new V3() };
  gun.set = (id, parts) => { st.id = id; for (const k in sets) sets[k].visible = k === id; for (const k in alt) alt[k].forEach((o, i) => { o.visible = i === (parts[k] || 0); }); gun.parts = parts; };
  gun.flashPart = (k) => { st.part = k; st.partT = 1; };
  gun.set('wand', { core: 0, runes: 0, eye: 0, tip: 0 });
  g.muzzleW = () => { const p = GUN_POSE[st.id].tip; return new V3(p[0], p[1], st.id === 'wand' ? WAND_TIP[gun.parts.core || 0] : p[2]).applyMatrix4(body.matrixWorld); };
  gun.frame = (W, dt, ev) => {
    const c = GUN_POSE[st.id], cam = g.cam, v = g.view; root.visible = gun.visible; if (!gun.visible) { U.uMuzC.value.set(0, 0, 0); U.uTorC.value.multiplyScalar(0.9); return; } root.position.copy(cam.position); root.quaternion.copy(cam.quaternion); st.bench = (st.bench || 0) + ((gun.bench ? 1 : 0) - (st.bench || 0)) * Math.min(1, dt * 7);
    for (const e of ev) if (e.k === 'shot') { const k = e.gun === 'fan' ? 1 : e.gun === 'storm' ? 0.5 : 0.8; st.kv += c.back * 38; st.uv += c.up * 34 * (0.8 + R() * 0.4); st.sv += (R() - 0.5) * 1.6 * k; st.fire = 1; st.light = 1; st.fr = R() * 6.28; st.fs = 0.75 + R() * 0.5; const p = g.muzzleW(); for (let i = 0; i < (e.gun === 'fan' ? 7 : 2); i++) g.puff({ x: p.x, y: p.y, z: p.z, vx: (R() - 0.5) * 1.4, vy: (R() - 0.3) * 1.2, vz: -0.6 - R() * 1.2, r: 0.0035 + R() * 0.004, life: 0.25 + R() * 0.4, tex: 14, c: [9, 4.8, 1.4], add: 1, grav: 1.5, sw: 1, inA: 0 }); }
    // пружины отдачи
    st.kv += (-st.kick * 420 - st.kv * 27) * dt; st.kick += st.kv * dt; st.uv += (-st.up * 330 - st.uv * 24) * dt; st.up += st.uv * dt; st.sv += (-st.side * 300 - st.sv * 22) * dt; st.side += st.sv * dt; st.fire = Math.max(0, st.fire - dt * 14); st.light = Math.max(0, st.light - dt * 12); st.heat += (W.heat - st.heat) * Math.min(1, dt * 2);
    // куда смотрит палочка: к точке под прицелом
    const dy = W.aim.yaw - v.yaw, dp = W.aim.pitch - v.pitch, vy = (W.aim.yaw - st.ly) / Math.max(dt, 1e-3), vp = (W.aim.pitch - st.lp) / Math.max(dt, 1e-3); st.ly = W.aim.yaw; st.lp = W.aim.pitch; st.sway[0] += (Math.max(-0.07, Math.min(0.07, -vy * 0.020)) - st.sway[0]) * Math.min(1, dt * 9); st.sway[1] += (Math.max(-0.06, Math.min(0.06, vp * 0.018)) - st.sway[1]) * Math.min(1, dt * 9);
    const br = Math.sin(g.t * 1.35), wk = v.walk || 0, w1 = Math.sin(g.t * 8.4) * wk, w2 = Math.abs(Math.cos(g.t * 8.4)) * wk; let x = c.at[0] + dy * 0.18 + st.sway[0] * 0.25 + w1 * 0.010, y = c.at[1] + dp * 0.12 + br * 0.0028 - w2 * 0.014 + st.sway[1] * 0.2, z = c.at[2] + st.kick, rx = dp + c.tilt[0] + st.up * 1.4 + br * 0.006 + st.sway[1], ry = -dy * 0.9 + c.tilt[1] + st.sway[0] + st.side * 0.5, rz = c.tilt[2] - st.sway[0] * 2.0 + st.side * 0.9 + w1 * 0.02 + Math.sin(g.t * 0.9) * 0.012;
    // перезарядка: кисть чертит в воздухе круг, за острием тянется свет, руны загораются одна за другой
    const u = W.reload > 0 ? 1 - W.reload / W.reloadT : 0; let ring = 0;
    if (W.reload > 0) { const a = ss(0, 0.16, u) * (1 - ss(0.80, 1, u)), t = u * 6.283 * 1.6; ring = a; rx += a * (0.20 + Math.sin(t) * 0.24); ry += a * (Math.cos(t) * 0.30 - 0.02); rz += a * 0.35 * Math.sin(t * 0.5); x -= a * 0.012; y += a * (0.030 + Math.sin(t) * 0.012); const snap = Math.exp(-(((u - 0.90) / 0.05) ** 2)); rx -= snap * 0.16; z -= snap * 0.02; }
    const full = W.gun.mag ? W.ammo / W.gun.mag : 1, tgt = W.reload > 0 ? u : full; st.charge += (tgt - st.charge) * Math.min(1, dt * 16);
    if (W.done === 'lose') { st.drop = Math.min(1, (st.drop || 0) + dt * 1.2); } else st.drop = 0; const low = Math.max(st.drop || 0, 1 - st.show); y -= low * 0.28; rx -= low * 0.6; rz += low * 0.5;
    for (let i = 0; i < 4; i++) { gl.uLp.value[i].copy(near.uLp.value[i]); gl.uLc.value[i].copy(near.uLc.value[i]); if (st.bench > 0.01) { gl.uLp.value[i].lerp(A.fromArray(KEY[i][0]).applyQuaternion(cam.quaternion).add(cam.position), st.bench); gl.uLc.value[i].lerp(A.fromArray(KEY[i][1]), st.bench); } }
    // осмотр между волнами: палочка боком, во всю ширину кадра
    if (st.bench > 0.002) { const b = st.bench, q = c.bench, s0 = Math.sin(g.t * 0.6); x = lerp(x, q[0], b); y = lerp(y, q[1] + Math.max(0, cam.aspect - 0.48) * 0.9 + s0 * 0.004, b); z = lerp(z, q[2], b); rx = lerp(rx, q[3] + s0 * 0.04, b); ry = lerp(ry, q[4] + Math.sin(g.t * 0.43) * 0.16, b); rz = lerp(rz, q[5] + Math.sin(g.t * 0.31) * 0.5, b); st.charge = Math.max(st.charge, b); } st.partT = Math.max(0, (st.partT || 0) - dt * 1.6); hr.visible = st.bench < 0.35;
    { const e = Math.pow(st.partT, 2) * 1.4; for (const k in alt) alt[k].forEach((o) => { o.scale.setScalar(st.part === k ? 1 + 0.10 * Math.sin(st.partT * Math.PI) * st.partT : 1); }); M.part.uniforms.uEmis.value.set(e, e * 0.5, e * 0.12); }
    hold.position.set(x, y, z); hold.rotation.set(rx, ry, rz, 'YXZ');
    // кольца парят и крутятся, астролябия разгоняется вместе со спуском
    alt.runes.forEach((q) => q.children.forEach((o, i) => { o.rotation.z = g.t * (0.7 + i * 0.3) * (i % 2 ? -1 : 1) + st.kick * 20; o.position.z = RING_Z[i] + Math.sin(g.t * 1.7 + i * 2) * 0.004 + st.kick * (0.5 + i * 0.3); })); st.sp += ((W.spin || 0) * 22 + 0.6 - st.sp) * Math.min(1, dt * 6); st.spin += st.sp * dt; rot.rotation.set(0, 0, -st.spin); rot2.rotation.set(st.spin * 0.6 + 0.5, st.spin * 0.25, 0); rot3.rotation.set(0, st.spin * 0.4, st.spin * 1.5);
    const rw = M.wand.uniforms, rp = M.part.uniforms; rw.uRune.value = rp.uRune.value = st.charge; rw.uRuneN.value = rp.uRuneN.value = 16; const lowA = full <= 0.25 && W.reload <= 0 && !gun.bench, pulse = lowA ? 0.6 + 0.6 * Math.sin(g.t * 14) : 1 + st.fire * 0.6; for (const q of [rw, rp]) q.uRuneC.value.set(1.0 * pulse, (lowA ? 0.26 : 0.58) * pulse, (lowA ? 0.06 : 0.18) * pulse);
    const gm = (0.35 + 0.65 * st.charge) * (1 + st.fire * 2.6 + st.heat * 1.2 + ring * 0.8) + 0.08 * Math.sin(g.t * 4.1); M.gem.uniforms.uEmis.value.set(1.0 * gm, 0.44 * gm, 0.09 * gm);
    root.updateMatrixWorld(true); const m = g.muzzleW(); gun.tip.copy(m); A.copy(m); root.worldToLocal(A); const fr = st.fire > 0.30, bg = st.id === 'fan' ? 0.42 : st.id === 'storm' ? 0.20 : 0.20;
    fl.forEach((o, i) => { o.visible = fr; if (fr) { o.position.copy(A); o.position.z -= 0.01 + i * 0.03; o.rotation.set(0, 0, st.fr * (i ? -1 : 1) + g.t * 2); o.scale.setScalar(bg * st.fs * (i ? 1.35 : 1) * (0.5 + 0.5 * st.fire)); } }); glow.position.copy(A); const gs = (st.id === 'storm' ? 0.20 : 0.105) * (0.7 + 0.5 * st.charge) * (1 + st.fire * 0.7 + ring * 0.5) * (1 + 0.05 * Math.sin(g.t * 9)); glow.scale.setScalar(gs); const gk = (0.35 + 0.35 * st.charge + st.fire * 0.8) * (1 - (st.drop || 0)); glow.material.color.setRGB(1.0 * gk, 0.55 * gk, 0.18 * gk);
    // росчерк перезарядки: искры с острия
    if (ring > 0.2) { st.tr += dt * 95; while (st.tr > 1) { st.tr--; g.puff({ x: m.x + (R() - 0.5) * 0.006, y: m.y + (R() - 0.5) * 0.006, z: m.z, vx: (R() - 0.5) * 0.08, vy: -0.03 - R() * 0.10, vz: 0, r: 0.0030 + R() * 0.0035, life: 0.35 + R() * 0.45, tex: 14, c: [9, 4.8, 1.5], add: 1, inA: 0 }); } }
    U.uMuzP.value.copy(m).add(A.set(0, 0.05, -0.20).applyQuaternion(cam.quaternion)); const li = st.light * st.light * (st.id === 'fan' ? 17 : st.id === 'storm' ? 5.5 : 9) * (0.8 + 0.4 * R()); U.uMuzC.value.set(1, 0.60, 0.25).multiplyScalar(li);
    // огонёк на острие освещает дорогу
    A.set(Math.sin(W.aim.yaw) * Math.cos(W.aim.pitch), Math.sin(W.aim.pitch) + st.up * 0.2, -Math.cos(W.aim.yaw) * Math.cos(W.aim.pitch)); U.uTorP.value.copy(cam.position).add(B.set(0.06, -0.06, -0.45).applyQuaternion(cam.quaternion)); U.uTorD.value.lerp(A, Math.min(1, dt * 22)).normalize(); const tk = (gun.torch === undefined ? 1 : gun.torch) * (15 + 5 * (g.dk || 0)); U.uTorC.value.set(1.0, 0.84, 0.60).multiplyScalar(tk);
  };
  return gun;
}
