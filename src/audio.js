'use strict';
// ---------------------------------------------------------------------------
// Звук «Hollow Spire»: всё синтезируется в WebAudio, файлов нет. Включается по первому касанию.
// Слои: сквозняк и треск свечей, пульс боя, заклинания с эхом зала, голоса чудовищ, взрывы, интерфейс.
// Мелодий нет намеренно: только барабаны, гул и колокол, чтобы не напоминать чужую музыку.
// ---------------------------------------------------------------------------
const SND = (() => {
  const S = { ready: false, muted: false, out: 0 }, rnd = mulberry32(4242), R = (a = 0, b = 1) => a + rnd() * (b - a); let C = null, master, sfx, amb, mus, rev, white, brown, spinO, spinG, beat = 0, beatN = 0, groan = 0, hb = 0, live = 0, crack = 0, bell = 9, shotN = 0;
  const now = () => C.currentTime, buf = (sec, f) => { const b = C.createBuffer(1, Math.ceil(C.sampleRate * sec), C.sampleRate), d = b.getChannelData(0); f(d, C.sampleRate); return b; };
  const G = (v, to) => { const g = C.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, F = (type, f, q, to) => { const b = C.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  const env = (p, t, a, v, d) => { p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(v, t + a); p.exponentialRampToValueAtTime(0.0001, t + a + d); };
  const pan = (x, to) => { if (!C.createStereoPanner) return to; const p = C.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, x)); p.connect(to); return p; };
  // шумовой удар: src — буфер, полоса f0 → f1
  function noise(t, dur, v, type, f0, f1, q, to, b, a = 0.001, rate = 1) { const s = C.createBufferSource(); s.buffer = b || white; s.playbackRate.value = rate; const g = G(0, to), f = F(type, f0, q, g); f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); env(g.gain, t, a, v, dur); s.connect(f); s.start(t, R(0, 1.2), dur + a + 0.05); return g; }
  function tone(t, dur, v, type, f0, f1, to, a = 0.001) { f0 = Math.min(f0, 12000); f1 = Math.min(f1, 12000); const o = C.createOscillator(), g = G(0, to); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + dur); env(g.gain, t, a, v, dur); o.connect(g); o.start(t); o.stop(t + dur + a + 0.05); return o; }
  // частотная модуляция: стекло, колокола, вспышки
  function fm(t, dur, v, f0, f1, ratio, depth, to, a = 0.001) { f0 = Math.min(f0, 9000); f1 = Math.min(f1, 9000); ratio = Math.min(ratio, 20000 / Math.max(f0, f1)); const o = C.createOscillator(), m = C.createOscillator(), mg = G(0, o.frequency), g = G(0, to); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + dur); m.frequency.setValueAtTime(f0 * ratio, t); m.frequency.exponentialRampToValueAtTime(Math.max(10, f1 * ratio), t + dur); mg.gain.setValueAtTime(f0 * depth, t); mg.gain.exponentialRampToValueAtTime(1, t + dur); env(g.gain, t, a, v, dur); m.connect(mg); o.connect(g); o.start(t); m.start(t); o.stop(t + dur + a + 0.05); m.stop(t + dur + a + 0.05); }
  const out = (x, wet, v = 1) => { const g = G(v, pan(x, sfx)); if (wet) { const w = G(wet); g.connect(w); w.connect(rev); } return g; };
  const click = (t, f, v, to, d = 0.03) => { noise(t, d, v, 'bandpass', f, f * 0.8, 3, to); tone(t, d * 0.8, v * 0.3, 'triangle', f * 0.5, f * 0.42, to); };
  const metal = (t, v, to, k = 1, d = 0.3) => { for (const [f, g] of [[2130, 1], [3170, 0.7], [4710, 0.45], [6240, 0.25]]) tone(t, d * R(0.7, 1.2), v * g, 'sine', f * k * R(0.98, 1.02), f * k * 0.995, to); };
  const glass = (t, v, to, f, d = 0.5) => { for (const [k, g] of [[1, 1], [2.76, 0.5], [5.4, 0.25], [8.9, 0.12]]) tone(t, d / Math.sqrt(k), v * g, 'sine', f * k, f * k, to, 0.002); };
  const stone = (t, v, to, k = 1) => { noise(t, 0.09, v, 'lowpass', 1500 * k, 260, 1.4, to); noise(t + 0.012, 0.05, v * 0.6, 'bandpass', 2400 * k, 1500, 2.5, to); tone(t, 0.07, v * 0.5, 'sine', 210 * k, 90, to); };

  S.init = () => {
    if (C) { if (C.state === 'suspended') C.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; try { C = new A(); } catch (e) { return; }
    const lim = C.createDynamicsCompressor(); lim.threshold.value = -12; lim.knee.value = 8; lim.ratio.value = 9; lim.attack.value = 0.002; lim.release.value = 0.14; lim.connect(C.destination); master = G(S.muted ? 0 : 0.85, lim); sfx = G(1, master); amb = G(0.9, master); mus = G(0.5, master);
    white = buf(2, (d) => { for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1; }); brown = buf(4, (d) => { let l = 0; for (let i = 0; i < d.length; i++) { l = (l + (rnd() * 2 - 1) * 0.02) / 1.02; d[i] = l * 3.2; } const n = 4000; for (let i = 0; i < n; i++) { const k = i / n; d[i] = d[i] * k + d[d.length - n + i] * (1 - k); } });
    // каменный зал: долгий мягкий хвост, ранние отражения от сводов
    rev = C.createConvolver(); rev.buffer = buf(3.2, (d, sr) => { let l = 0; for (let i = 0; i < d.length; i++) { const t = i / sr; let er = 0; for (const [q, a] of [[0.031, 1.6], [0.047, 1.2], [0.071, 1.1], [0.113, 0.8]]) if (Math.abs(t - q) < 0.0022) er += a; l += ((rnd() * 2 - 1) - l) * Math.max(0.05, 0.42 - t * 0.14); d[i] = l * (Math.exp(-t * 1.9) * 0.42 + er * 0.35) * (t < 0.014 ? 0 : 1); } }); rev.connect(G(0.8, sfx));
    // сквозняк: два свистящих тона, гул башни, камин
    const loop = (b, type, f, q, v) => { const s = C.createBufferSource(); s.buffer = b; s.loop = true; const g = G(v, amb), x = F(type, f, q, g); s.connect(x); s.start(); return { g, x }; }, lfo = (hz, d, p) => { const o = C.createOscillator(), g = G(d, p); o.frequency.value = hz; o.connect(g); o.start(); };
    loop(brown, 'lowpass', 300, 0.3, 0.16); const w1 = loop(white, 'bandpass', 520, 9, 0.030), w2 = loop(white, 'bandpass', 940, 12, 0.014); lfo(0.083, 120, w1.x.frequency); lfo(0.13, 0.018, w1.g.gain); lfo(0.057, 210, w2.x.frequency); lfo(0.19, 0.009, w2.g.gain); S.gale = loop(brown, 'bandpass', 420, 0.7, 0.02); lfo(0.11, 160, S.gale.x.frequency); S.fireG = loop(brown, 'bandpass', 240, 0.8, 0.07).g; lfo(0.31, 0.035, S.fireG.gain);
    // низкий гудящий тон под боем
    S.dr = G(0, mus); const lp = F('lowpass', 210, 1.2, S.dr); for (const [f, v] of [[36.7, 0.5], [36.95, 0.45], [55.1, 0.24], [87.3, 0.09]]) { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const g = G(v, lp); o.connect(g); o.start(); } S.dl = lp;
    spinO = C.createOscillator(); spinO.type = 'triangle'; spinO.frequency.value = 90; spinG = G(0, sfx); spinO.connect(F('bandpass', 1100, 1.4, spinG)); spinO.start(); S.ready = true;
  };
  S.set = (m) => { S.muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : 0.85, now(), 0.03); };

  const PIT = [1, 1.122, 0.944, 1.059, 1, 1.189];   // соседние заклинания чуть разной высоты — очередь не звучит пулемётом
  function shot(e, W) {
    const t = now(), p = W.run ? partsOf(W.run) : { core: 0 }, k = PIT[shotN++ % 6] * R(0.985, 1.015), hot = e.hot ? 1.2 : 1;
    if (e.gun === 'fan') { const o = out(0.05, 0.6); noise(t, 0.34, 0.85, 'bandpass', 3400, 420, 0.7, o); for (const q of [1, 1.26, 1.5, 2.02]) fm(t + R(0, 0.012), 0.34, 0.20 * hot, 620 * q, 170 * q, 1.41, 1.6, o); tone(t, 0.26, 1.15 * hot, 'sine', 120, 34, o); glass(t + 0.10, 0.06, o, 1480, 0.6); return; }
    if (e.gun === 'storm') { const o = out(0.05, 0.16); fm(t, 0.07, 0.24, 1180 * k, 380 * k, 1.41, 1.2, o); noise(t, 0.045, 0.30, 'bandpass', 3600 * k, 1500, 1, o); tone(t, 0.05, 0.42, 'sine', 160 * k, 62, o); return; }
    const o = out(0.05, 0.36); fm(t, 0.17, 0.34, 920 * k, 210 * k, 1.5, 1.9 + p.core * 0.25, o); noise(t, 0.11, 0.42, 'bandpass', 4200 * k, 900, 0.9, o); tone(t, 0.11 + p.core * 0.015, (0.62 + p.core * 0.08) * hot, 'sine', (190 - p.core * 14) * k, 52, o); if (R() < 0.4) glass(t + 0.03, 0.022, o, 2350 * k, 0.32);
  }
  const KIND = { walker: 'robe', burner: 'robe', runner: 'garg', crawler: 'iron', armored: 'iron', brute: 'golem', boss: 'boss' };
  // Голоса: мантия шепчет, горгулья визжит, доспех гудит изнутри, голем скрежещет, ректор — хор и шёпот
  function voice(x, dist, type, attack) {
    if (live > 5) return; live++; setTimeout(() => { live--; }, 1100); const k = KIND[type] || 'robe', t = now(), v = Math.min(0.9, 2.4 / (1.6 + dist * 0.42)), o = out(x * 0.22, k === 'boss' ? 0.7 : 0.45);
    if (k === 'robe') { const n = attack ? 1 : 2 + Math.floor(R(0, 3)); for (let i = 0; i < n; i++) { const q = t + i * R(0.13, 0.22), f = R(900, 2600); noise(q, attack ? 0.5 : R(0.10, 0.22), v * (attack ? 0.8 : 0.42), 'bandpass', f, f * R(0.6, 1.5), 5, o, white, attack ? 0.10 : 0.04); } noise(t, 0.9, v * 0.30, 'bandpass', 420, 260, 3, o, white, 0.25); if (attack) tone(t, 0.55, v * 0.16, 'sawtooth', 170, 88, F('bandpass', 700, 3, o), 0.08); return; }
    if (k === 'garg') { const b = R(520, 720); fm(t, attack ? 0.38 : 0.55, v * 0.34, b, b * 1.5, 0.51, 1.8, F('bandpass', 1900, 1.2, o), 0.05); noise(t, 0.45, v * 0.42, 'bandpass', 2400, 1300, 3, o, white, 0.05); if (!attack) for (let i = 0; i < 2; i++) noise(t + 0.18 + i * 0.16, 0.11, v * 0.5, 'lowpass', 620, 160, 1, o, brown, 0.03); return; }
    if (k === 'iron') { const b = R(74, 96), f = F('bandpass', attack ? 620 : 430, 7, o), f2 = F('bandpass', 1240, 9, G(0.6, o)); for (const q of [f, f2]) { tone(t, attack ? 0.5 : 1.0, v * 1.3, 'sawtooth', b, b * (attack ? 1.35 : 0.8), q, 0.12); } metal(t + R(0, 0.3), 0.028 * v, o, R(0.28, 0.42), 0.35); return; }
    if (k === 'golem') { for (let i = 0; i < 3; i++) stone(t + i * R(0.10, 0.18), v * 0.8, o, 0.5); noise(t, attack ? 0.7 : 1.1, v * 1.4, 'lowpass', 260, 90, 3, o, brown, 0.15); tone(t, 0.9, v * 0.5, 'sawtooth', 48, 36, F('lowpass', 240, 2, o), 0.12); return; }
    for (const q of [1, 1.19, 1.498, 2.01]) { const g = G(0.8, o); for (const [f, w] of [[430, 6], [860, 9]]) tone(t, 2.0, v * 0.42, 'sawtooth', 73 * q * R(0.995, 1.005), 69 * q, F('bandpass', f, w, g), 0.35); } for (let i = 0; i < 5; i++) noise(t + i * 0.24, 0.2, v * 0.6, 'bandpass', R(1200, 3000), R(900, 2200), 5, o, white, 0.06);
  }
  function boom(d, k, src) { const t = now(), v = Math.min(1.3, 7 / (4 + d * 0.45)) * k, o = out(0, 0.9); noise(t, 0.05, 0.8 * v, 'highpass', 1200, 500, 0.5, o); noise(t, 1.0 * k + 0.2, 1.3 * v, 'lowpass', 1700, 60, 0.7, o); tone(t, 0.75, 1.4 * v, 'sine', 84, 24, o); if (src === 'pot') { for (let i = 0; i < 7; i++) tone(t + 0.06 + R(0, 0.5), 0.09, 0.22 * v, 'sine', R(260, 700), R(700, 1400), o); metal(t, 0.10 * v, o, 0.22, 0.9); } else for (let i = 0; i < 6; i++) glass(t + 0.08 + R(0, 0.5), 0.05 * v, o, R(1200, 3200), 0.4); noise(t + 0.12, 1.5, 0.35 * v, 'bandpass', 700, 200, 0.6, o, brown); }
  const zs = (W, id) => W.z.find((z) => z.id === id);

  S.ev = (ev, W) => {
    if (!S.ready || S.muted) return; const t = now(); let hits = 0;
    for (const e of ev) {
      const z = e.id && W ? zs(W, e.id) : null, x = z ? z.x : 0, d = z ? z.s - W.base : 8, kd = z ? KIND[z.type] : 'robe';
      if (e.k === 'shot') shot(e, W);
      else if (e.k === 'hit' && e.p && hits++ < 3) { const o = out(x * 0.2, 0.10), v = Math.min(0.8, 4 / (3 + d * 0.5)); if (e.armor || kd === 'iron') metal(t, (e.armor ? 0.13 : 0.07) * v, o, R(0.7, 0.95), 0.18); else if (kd === 'golem' || kd === 'garg') stone(t, 0.75 * v, o, R(0.85, 1.2)); else { noise(t, 0.07, 0.6 * v, 'lowpass', 1300, 240, 1.4, o); noise(t + 0.004, 0.10, 0.22 * v, 'highpass', 5200, 3400, 0.7, o); } if (e.part === 'head') glass(t, 0.05 * v, o, R(1500, 1900), 0.22); }
      else if (e.k === 'kill') { const o = out(x * 0.2, 0.4), v = Math.min(1, 5 / (3 + d)); if (e.head) { glass(t, 0.16, o, 1320, 0.5); noise(t, 0.12, 0.6, 'bandpass', 2300, 500, 1.2, o); } if (kd === 'iron') for (let i = 0; i < 4; i++) metal(t + 0.25 + i * R(0.07, 0.13), 0.07 * v, o, R(0.35, 0.6), 0.25); else if (kd === 'golem') for (let i = 0; i < 7; i++) stone(t + 0.2 + i * R(0.06, 0.11), 0.9 * v, o, R(0.4, 0.9)); noise(t + 0.3, 1.0, 0.30 * v, 'bandpass', 5200, 1100, 0.9, o, white, 0.12); for (let i = 0; i < 4; i++) tone(t + 0.35 + i * 0.09, 0.3, 0.035 * v, 'sine', R(2400, 3600) * (1 - i * 0.12), 1400, o); }
      else if (e.k === 'helmet') { metal(t, 0.24, out(x * 0.2, 0.4), 0.55, 0.7); metal(t + 0.55, 0.12, out(x * 0.2, 0.4), 0.48, 0.4); }
      else if (e.k === 'spawn') { if (e.type === 'runner' || e.type === 'boss' || e.type === 'brute' || R() < 0.35) voice(x, d, e.type); }
      else if (e.k === 'windup') voice(x, d, z && z.type, true); else if (e.k === 'call' || e.k === 'bosswind') { voice(x, 3, 'boss'); if (e.k === 'bosswind') noise(t, 1.2, 0.5, 'bandpass', 300, 1500, 2, out(x * 0.2, 0.5), white, 0.9); } else if (e.k === 'throw') { const o = out(x * 0.2, 0.5); noise(t, 0.7, 0.8, 'bandpass', 1500, 380, 1.4, o, white, 0.05); fm(t, 0.8, 0.22, 190, 420, 0.5, 2.5, o, 0.05); } else if (e.k === 'bossdown') { voice(0, 1, 'boss'); boom(8, 1.2); }
      else if (e.k === 'boom') boom(e.s - W.base, Math.min(1, (e.r || 3.7) / 3.7), e.src); else if (e.k === 'clang') metal(t, 0.10, out(0, 0.2), 0.3, 0.3); else if (e.k === 'chip') glass(t, 0.10, out(0, 0.2), R(900, 1300), 0.2);
      else if (e.k === 'junkbreak') { const o = out(0, 0.6); noise(t, 0.4, 0.8, 'bandpass', 2600, 300, 0.9, o); for (let i = 0; i < 6; i++) glass(t + i * 0.035, 0.09, o, 2200 - i * 230, 0.5); tone(t, 0.3, 0.7, 'sine', 140, 40, o); }
      else if (e.k === 'land') { if (kd === 'garg' || kd === 'golem') stone(t, 0.8, out(x * 0.2, 0.2), 0.6); else noise(t, 0.3, 0.5, 'bandpass', 700, 240, 1, out(x * 0.2, 0.2), white, 0.03); }
      else if (e.k === 'legs') { const o = out(x * 0.2, 0.2); if (kd === 'iron') metal(t, 0.12, o, 0.4, 0.4); else noise(t, 0.25, 0.6, 'bandpass', 1300, 400, 1, o); }
      else if (e.k === 'arc') { const o = out(0, 0.3); for (let i = 0; i < 5; i++) noise(t + i * 0.028, 0.03, 0.5, 'highpass', R(2500, 5200), 2000, 1, o); tone(t, 0.18, 0.2, 'sawtooth', 118, 86, o); } else if (e.k === 'rico') glass(t, 0.06, out(0.2, 0.4), R(2100, 2800), 0.25);
      else if (e.k === 'reload') { const o = out(0.12, 0.35), T = e.time, L = [294, 349, 392, 440, 523, 587, 698]; noise(t, T * 0.85, 0.10, 'bandpass', 700, 3800, 2.5, o, white, T * 0.6); L.forEach((f, i) => glass(t + T * (0.12 + 0.095 * i), 0.030 + i * 0.004, o, f * 2, 0.35)); noise(t + T * 0.86, 0.10, 0.34, 'bandpass', 2600, 1100, 1.2, o); }
      else if (e.k === 'loaded') { if (e.fresh) glass(t, 0.10, out(0, 0.4), 1174, 0.7); else click(t, 1500, 0.2, out(0.1, 0.2), 0.03); } else if (e.k === 'hurt') { const o = out((e.x || 0) * 0.4, 0.2); noise(t, 0.18, 1.1, 'lowpass', 900, 90, 1, o); tone(t, 0.3, 1.0, 'sine', 95, 34, o); tone(t + 0.02, 1.2, 0.05, 'sine', 3100, 3000, o); }
      else if (e.k === 'shield') { const o = out(0, 0.6); glass(t, 0.26, o, 660, 1.1); tone(t, 0.25, 0.7, 'sine', 120, 45, o); } else if (e.k === 'heal') S.ui('heal'); else if (e.k === 'slowmo') { tone(t, 0.7, 0.35, 'sine', 210, 48, out(0, 0.4)); } else if (e.k === 'win') S.ui('win'); else if (e.k === 'lose') { tone(t, 2.2, 0.5, 'sine', 90, 26, out(0, 0.5)); noise(t + 0.7, 0.25, 0.9, 'lowpass', 500, 70, 1, out(0, 0.2)); }
    }
  };
  // Каждый кадр: гул астролябии, шёпот, треск свечей, далёкий колокол, пульс боя, сердце
  S.frame = (W, dt, screen) => {
    if (!S.ready || !W || S.muted) return; const t = now(), play = screen === 'play', sp = play ? W.spin : 0; spinO.frequency.setTargetAtTime(90 + sp * 330, t, 0.05); spinG.gain.setTargetAtTime(W.gun && W.gun.spin ? sp * 0.16 : 0, t, 0.04); S.gale.g.gain.setTargetAtTime(0.02 + 0.20 * S.out, t, 0.8);
    const alive = play ? W.z.filter((z) => z.state !== 'dead') : [], near = alive.reduce((m, z) => Math.min(m, z.s - W.base), 40), heat = play ? Math.min(1, alive.length / 9) * 0.6 + Math.max(0, 1 - near / 12) * 0.4 : 0; S.dr.gain.setTargetAtTime(play && !W.done ? 0.10 + heat * 0.20 : 0.05, t, 0.8); S.dl.frequency.setTargetAtTime(150 + heat * 320, t, 0.6);
    crack -= dt; if (crack < 0) { crack = R(0.05, 0.45); noise(t, 0.012, R(0.02, 0.07) * (1 - 0.7 * S.out), 'bandpass', R(1800, 5200), 1500, 2, out(R(-1, 1), 0.2)); } bell -= dt; if (bell < 0) { bell = R(38, 70); const o = G(0.5, pan(R(-0.5, 0.5), rev)); for (const [k, g, d] of [[1, 1, 5], [2.0, 0.6, 3.6], [2.4, 0.5, 3], [3.01, 0.3, 2.2], [4.5, 0.18, 1.4]]) tone(t, d, 0.20 * g, 'sine', 98 * k, 97.6 * k, o, 0.006); }
    groan -= dt; if (alive.length && groan < 0) { groan = R(0.8, 2.1); const z = alive[Math.floor(R(0, alive.length))]; voice(z.x, z.s - W.base, z.type); }
    if (play && !W.done && t > beat - 0.05) { const bpm = W.def.boss ? 108 : 80 + W.run.wave * 2.4, st = 60 / bpm / 2; if (beat < t - 0.3) beat = t; const n = beatN++ % 16; if (heat > 0.12) { const o = G(0.34 + heat * 0.5, mus); if ([0, 3, 8, 11].includes(n)) tone(beat, 0.30, 0.95, 'sine', 98, 41, o); if (n === 14 && heat > 0.35) { tone(beat, 0.22, 0.6, 'sine', 131, 62, o); noise(beat, 0.10, 0.18, 'bandpass', 500, 260, 0.8, o); } if (heat > 0.5 && n % 2 === 0) click(beat, n % 4 ? 2900 : 3500, 0.10, o, 0.018); if (n === 0 && beatN % 32 < 16) tone(beat, 1.8, 0.14, 'sawtooth', 73.4, 72.6, F('lowpass', 480, 2, o), 0.05); } beat += st; }
    hb -= dt; if (play && W.hearts === 1 && !W.done && hb < 0) { hb = 0.86; tone(t, 0.12, 0.6, 'sine', 66, 40, sfx); tone(t + 0.17, 0.12, 0.42, 'sine', 58, 36, sfx); }
  };
  S.clank = (v) => { if (S.ready && !S.muted) metal(now(), Math.min(0.12, Math.abs(v) * 0.02), out(0, 0.3), R(0.42, 0.55), 0.3); };
  S.ui = (k, a) => {
    if (!S.ready || S.muted) return; const t = now(), o = out(0, 0.22, 0.8);
    if (k === 'tap') { click(t, 1900, 0.16, o, 0.02); glass(t, 0.035, o, 980, 0.14); } else if (k === 'buy') { noise(t, 0.16, 0.28, 'bandpass', 900, 3200, 1.2, o, white, 0.05); glass(t + 0.08, 0.13, o, 784, 0.6); glass(t + 0.15, 0.09, o, 1174, 0.6); } else if (k === 'epic') { noise(t, 0.5, 0.35, 'bandpass', 500, 4200, 1.1, o, white, 0.25); [262, 349, 440, 587].forEach((f, i) => glass(t + 0.10 + i * 0.075, 0.13, o, f * 2, 1.0)); tone(t, 0.6, 0.6, 'sine', 90, 40, o); }
    else if (k === 'roll') for (let i = 0; i < 5; i++) noise(t + i * 0.05, 0.05, 0.26, 'bandpass', 1500 + i * 260, 900, 1.2, o); else if (k === 'no') tone(t, 0.16, 0.28, 'triangle', 130, 95, F('lowpass', 700, 1, o)); else if (k === 'heal') [349, 440, 587].forEach((f, i) => glass(t + i * 0.09, 0.13, o, f * 2, 0.6)); else if (k === 'win') [220, 294, 440].forEach((f, i) => { tone(t + 0.15 + i * 0.13, 1.0, 0.13, 'triangle', f, f * 1.002, o, 0.02); glass(t + 0.15 + i * 0.13, 0.05, o, f * 4, 0.7); });
    else if (k === 'thunder') { const s = t + (a || 1), g = out(R(-1, 1), 0.7, 0.75); noise(s, 0.25, 0.35, 'lowpass', 1500, 200, 0.6, g); noise(s + 0.08, 3.4, 1.4, 'lowpass', 220, 45, 0.7, g, brown, 0.12, 0.7); noise(s + 0.9, 2.4, 0.9, 'lowpass', 150, 40, 0.7, g, brown, 0.3, 0.6); }
  };
  document.addEventListener('visibilitychange', () => { if (C) { if (document.hidden) C.suspend(); else C.resume(); } });
  return S;
})();
