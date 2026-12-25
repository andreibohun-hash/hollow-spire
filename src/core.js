/* ЯДРО */
'use strict';
// ---------------------------------------------------------------------------
// Правила «Hollow Spire» без графики. Один и тот же код исполняют игра, sim.mjs и test.mjs.
// Координаты: x — вправо, y — вверх, s — вперёд по замку, метры. Игрок стоит на точке STATIONS[i], x = 0.
// Шаг фиксированный (CFG.DT). Случайность только через mulberry32. События для картинки и звука — W.ev.
// ---------------------------------------------------------------------------
const CFG = {
  DT: 1 / 60,            // шаг симуляции, с
  EYE: 1.62,             // высота глаз, м
  HEARTS: 3,             // сердец на старте
  YAW_MAX: 0.46,         // предел прицела вбок, рад
  PITCH_MIN: -0.42,      // предел прицела вниз, рад
  PITCH_MAX: 0.50,       // предел прицела вверх, рад
  AIM_GAIN: 1.5,         // ход пальца → ход прицела (как в Garage Flip, 1,52)
  AIM_SPAN: 0.60,        // угол, который прицел проходит за сдвиг на ширину кадра при AIM_GAIN = 1, рад
  ASSIST_R: 0.075,       // радиус прилипания прицела, рад
  ASSIST_SLOW: 0.55,     // чувствительность внутри радиуса прилипания
  ASSIST_PULL: 2.6,      // скорость подтягивания к цели, 1/с
  FENCE: 1.55,           // книжная баррикада: ближе чудовища не подходят, м от игрока
  REACH: 2.05,           // с этой дистанции чудовище бьёт, м
  SLOTS: [-0.62, 0.62, 0],   // места у баррикады, x
  HEAD_R: 0.155,         // радиус головы для попадания, м
  HEAD_MUL: 2.6,         // множитель урона в голову
  LEG_MUL: 0.7,          // множитель урона в ноги
  LEG_HP: 0.62,          // доля здоровья, после которой ноги подламываются
  PLATE_MUL: 0.35,        // доля урона, проходящая через нагрудник
  STAGGER: 0.55,         // насколько попадание сбивает шаг (доля скорости)
  PUSH_MAX: 1.3, PUSH_TOUGH: 0.5, // предел отброса, м: осколки веера складываются, без предела залп в упор уносил врага на ползала
  PUSH_END: 16,          // дальше этой дистанции попадания не отталкивают, м (в полную силу — на 9 м ближе)
  RAGE_AT: 45, RAGE_T: 30, RAGE_V: 0.4, // напор: через столько секунд после выхода последнего врага остальные звереют — быстрее и хуже отбрасываются
  RELEASE_RELOAD: 0.16,  // через сколько после отпускания пальца начинается перезарядка, с
  HURT_SAFE: 0.9,        // неуязвимость после удара, с
  POT_HP: 40, POT_R: 3.7, POT_DMG: 280,
  BURN_DPS: 26, BURN_T: 2.2,   // карта «Живой огонь»
  CORPSE_T: 7,           // сколько тело лежит, с
  HEAL_ON_MOVE: 1,       // сердец при переходе на новую точку
  WAVE_TOKENS: 6,        // жетонов за пройденную волну
  PICK: 3,               // карт на выбор
  RARITY: [0.62, 0.30, 0.08],  // шансы обычной, редкой и особой карты; с волнами сдвигаются к редким
  HP_WAVE: 0.13,         // прирост здоровья чудовищ за волну
  HP_WAVE2: 0.15,        // и ускорение этого прироста
  V_WAVE: 0.04,          // прирост скорости за волну
  ALIVE_MAX: 13,         // живых чудовищ одновременно
  BUDGET: [13, 5.6],   // вес первой волны и прибавка за волну
  BOSS_HP: 1.9,          // множитель здоровья в волне босса
  GAP: [3.6, 0.16],      // пауза между группами и её убыль за волну, с
  NIGHT: { hp: 0.30, v: 0.05, n: 0.10 },   // насколько каждая следующая ночь тяжелее
  CLEAR_PAUSE: 1.6,      // пауза после последнего чудовища, с
};

const GUNS = {
  // rpm — темп; dmg — урон искры; mag — заряд рун; pellets — искр за взмах; fast/slow — зарядка (сам отпустил / руны погасли), с; gl — доля счётчика кометы
  wand:  { rpm: 400,  dmg: 49, mag: 20,  pellets: 1, spread: 0.0030, kick: 0.0050, fast: 0.90, slow: 1.85, spin: 0,    push: 0.38, gl: 0.7 },    // палочка
  fan:   { rpm: 92,   dmg: 34, mag: 8,   pellets: 9, spread: 0.0330, kick: 0.0300, fast: 1.05, slow: 2.00, spin: 0,    push: 1.6,  gl: 0.25 },   // жезл-веер
  storm: { rpm: 1000, dmg: 42, mag: 125, pellets: 1, spread: 0.0110, kick: 0.0018, fast: 1.40, slow: 2.30, spin: 0.25, push: 0.26, gl: 1.7 },    // астролябия
};
const GUN_ORDER = ['wand', 'fan', 'storm'];

// Карты забега. r — редкость 0…2; max — сколько раз можно взять; from — с какой волны выпадает; lock — открывается за жетоны
const CARDS = {
  core:  { r: 0, max: 3, kind: 'part' },   // сердцевина: урон
  runes:     { r: 0, max: 3, kind: 'part' },   // руны на древке: ёмкость
  eye:   { r: 0, max: 3, kind: 'part' },   // всевидящее око: прилипание и урон в голову
  haste:   { r: 0, max: 3 },                 // скороговорка: темп
  flick:   { r: 0, max: 3 },                 // лёгкая кисть: перезарядка
  weight:   { r: 0, max: 2 },                 // отталкивает и тормозит
  potion:   { r: 0, max: 9 },                 // красное зелье: вернуть сердце
  fire:    { r: 1, max: 2 },                 // поджигает; второй раз — огонь перекидывается
  pierce:  { r: 1, max: 1 },                 // игла света: насквозь и сквозь шлем
  mirror:    { r: 1, max: 2 },                 // искра отскакивает в соседа
  breath:   { r: 1, max: 2 },                 // полный вдох: после быстрой перезарядки урон выше
  thorns:    { r: 1, max: 2 },                 // терновник у баррикады
  pots: { r: 1, max: 2 },                 // больше котлов, взрыв шире
  ward:  { r: 1, max: 1 },                 // оберег: первый удар в волне не считается
  glass:  { r: 1, max: 1 },                 // песочные часы: замах чудовища замедляет время
  amulet:    { r: 1, max: 2 },                 // амулет: ещё одно сердце
  last:    { r: 1, max: 1, lock: true },     // последние искры заряда бьют сильнее
  burst:    { r: 2, max: 2 },                 // лопнувший огонёк: убийство в голову взрывает
  wisps:    { r: 2, max: 1, from: 2 },        // сбор огоньков: убийства возвращают сердца
  fan: { r: 2, max: 1, from: 2, kind: 'gun' },
  storm: { r: 2, max: 1, from: 4, kind: 'gun' },
  comet: { r: 2, max: 2, lock: true },     // каждый N-й выстрел — комета
  chain:   { r: 2, max: 2, lock: true },     // разряд между целями
  fury:    { r: 2, max: 1, lock: true },     // убийства ускоряют стрельбу
};
const CARD_ORDER = Object.keys(CARDS);
const FX = {
  core: [1, 1.28, 1.62, 2.05], runes: [1, 1.34, 1.70, 2.35], eye: [1, 1.22, 1.45, 1.75], haste: 0.16, flick: 0.78,
  mirror: [0, 0.35, 0.60], breath: 0.45, breathT: 3, last: 2.4, lastPart: 0.2, thornSlow: 0.20, thornDps: 13, potR: 0.22,
  burst: [[0, 0], [1.9, 120], [2.6, 210]], comet: [0, 13, 8], cometR: 2.2, cometDmg: 125, chain: [0, 8, 5], chainN: [0, 3, 5], chainDmg: 1.5,
  wisps: 26, fury: 0.05, furyMax: 10, furyT: 3.2, slowT: 1.1, slowK: 0.4, slowCd: 5, burnerR: 2.5, burnerDmg: 170,
};
// Открывается за жетоны между забегами
const UNLOCKS = [
  { id: 'last', price: 40 }, { id: 'comet', price: 90 }, { id: 'reroll', price: 130 }, { id: 'chain', price: 180 }, { id: 'startFan', price: 240 }, { id: 'fury', price: 320 }, { id: 'startStorm', price: 600 },
];

const FOES = {
  // hp — здоровье; v — скорость, м/с; h — рост; cash — жетоны; cost — вес в составе волны; wind, again — замах и повтор удара, с
  walker:  { hp: 100,  v: 1.20, h: 1.80, r: 0.24, cash: 1, cost: 1.0, wind: 0.75, again: 1.7 },
  runner:  { hp: 72,   v: 3.60, h: 1.72, r: 0.22, cash: 1, cost: 1.3, wind: 0.55, again: 1.5, weave: 0.85 },
  crawler: { hp: 85,   v: 1.25, h: 1.70, r: 0.24, cash: 1, cost: 1.1, wind: 0.80, again: 1.7, low: true },
  armored: { hp: 150,  v: 1.10, h: 1.90, r: 0.27, cash: 2, cost: 2.6, wind: 0.90, again: 1.9, helmet: 120, plate: true },
  burner:  { hp: 90,   v: 1.75, h: 1.80, r: 0.24, cash: 2, cost: 1.5, wind: 0.70, again: 1.7, aflame: true },   // свечник: горит и взрывается
  brute:   { hp: 640,  v: 0.95, h: 2.20, r: 0.33, cash: 6, cost: 5.0, wind: 1.00, again: 2.0, tough: true },    // голем: ноги не подломить
  boss:    { hp: 5200, v: 0.95, h: 2.55, r: 0.42, cash: 40, wind: 1.05, again: 2.2, boss: true },
};

// Замок — одна анфилада (0…112 м): трапезная, лестничная шахта, разбитый неф с двором. Точки, завалы, котлы и места появления — в метрах мира;
// геометрия в tools/blender/castle.py построена под эти числа.
const STATIONS = [
  { s: 0,  name: 'hall',   pots: [[1.45, 9.5], [-0.75, 17.5]], blocks: [[-2.45, 12.6, 1.35], [2.6, 20.5, 1.25]] },
  { s: 27, name: 'stairs', pots: [[1.55, 36.0], [-1.5, 41.5], [0.6, 48]], blocks: [[-2.6, 45.0, 1.25], [-2.6, 50.2, 1.1]] },
  { s: 56, name: 'court',  pots: [[-1.7, 65.5], [1.85, 68.5], [-0.2, 75], [3.2, 80]], blocks: [[-2.6, 71, 1.2]] },
];
const SPAWNS = [   // door — боковые двери, win — портреты, из которых вылезают; третье число — высота
  { near: [0.3, 17, 0], nearL: [-1.0, 20, 0], nearR: [1.2, 22.5, 0], farC: [0, 33, 0], farL: [-1.3, 35, 0], farR: [1.3, 34, 0], doorL: [-4.7, 21.5, 0], doorR: [4.7, 16.5, 0] },
  { near: [0.2, 45, 0], farC: [0, 60, 0], farL: [-1.3, 62, 0], farR: [1.4, 61, 0], doorR: [4.7, 48.1, 0], winA: [3.95, 38.2, 3.80], winB: [3.95, 42.6, 3.80], winC: [-3.95, 40.2, 3.80] },
  { near: [0, 76, 0], farC: [0, 96, 0], farL: [-6, 94, 0], farR: [6, 94, 0], sideL: [-9, 82, 0], sideR: [9, 82, 0], gate: [0, 101, 0] },
];

// Забег: десять волн. На каждой точке две обычные и сильная; последняя — босс.
const RUN_LEN = 10, ELITE = [2, 5, 8], STATION_OF = [0, 0, 0, 1, 1, 1, 2, 2, 2, 2], EXTRA_POTS = [[[0.55, 13], [-1.9, 21.5], [2.1, 26], [-0.4, 29.5]], [[0.2, 39], [1.9, 46], [1.4, 50.5], [-1.2, 55]], [[0.7, 70], [-1.9, 73], [2.2, 77], [-2.8, 82]]];
// Состав волн: доли по весу. from — с какой волны бывает
const THEMES = {
  walkers: { from: 0, mix: { walker: 1 } },
  mix:     { from: 1, mix: { walker: 0.6, runner: 0.25, crawler: 0.15 } },
  crawl:   { from: 1, mix: { crawler: 0.55, walker: 0.45 } },
  rush:    { from: 2, mix: { runner: 0.6, walker: 0.4 } },
  blaze:   { from: 3, mix: { burner: 0.35, walker: 0.5, runner: 0.15 } },
  armor:   { from: 3, mix: { armored: 0.45, walker: 0.55 } },
  brute:   { from: 4, mix: { brute: 0.35, walker: 0.5, runner: 0.15 } },
};
// Условия опасного пути и награды за него
const MODS = { dark: {}, fog: {}, fast: { v: 1.22 }, horde: { n: 1.45, hp: 0.9 }, tough: { hp: 1.35 } }, MOD_ORDER = Object.keys(MODS);
const REWARDS = ['rare', 'heart', 'two', 'tokens'];
const BOSS_WAVE = [[0, 'walker', 4, 0.9, 'near', 'farL', 'farR', 'farC'], [5, 'runner', 3, 1.0, 'sideL', 'sideR', 'farC'], [11, 'boss', 1, 0, 'gate'], [22, 'walker', 4, 1.4, 'sideL', 'sideR', 'farL', 'farR'],
  [34, 'burner', 3, 1.4, 'farC', 'sideL', 'sideR'], [46, 'armored', 2, 2.0, 'farL', 'farR'], [56, 'walker', 5, 1.2, 'sideL', 'sideR', 'farL', 'farR', 'farC'], [70, 'burner', 4, 1.4, 'sideL', 'sideR', 'farC'], [84, 'runner', 5, 1.0, 'sideL', 'sideR', 'farC']];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const clampN = (v, a, b) => v < a ? a : v > b ? b : v;

// ---------- Забег ----------
const rngOf = (run, salt) => mulberry32(((run.seed >>> 0) * 7919 + run.wave * 104729 + salt * 15485863) >>> 0), pickOf = (a, r) => a[Math.floor(r() * a.length)];
// meta: { night, unlocks: {id: true}, start: 'wand' | 'fan' | 'storm' }
function createRun(seed, meta) {
  const m = meta || {}, u = m.unlocks || {};
  const run = { seed: seed || 1, night: m.night || 1, wave: 0, hearts: CFG.HEARTS, maxHearts: CFG.HEARTS, cards: {}, order: [], gun: m.start || 'wand', pool: CARD_ORDER.filter((k) => !CARDS[k].lock || u[k]), rerolls: 1 + (u.reroll ? 1 : 0), rolled: 0, picks: 0, path: null, kills: 0, heads: 0, tokens: 0, time: 0, vk: 0, over: null };
  return run;
}
const has = (run, id) => run.cards[id] || 0;
const partsOf = (run) => ({ core: has(run, 'core'), runes: has(run, 'runes'), eye: has(run, 'eye'), tip: (has(run, 'pierce') ? 1 : 0) + (has(run, 'fire') ? 2 : 0) });
function gunStats(run) {
  const g = GUNS[run.gun], n = (k) => has(run, k), q = Math.pow(FX.flick, n('flick')), s = FX.eye[n('eye')];
  return { ...g, id: run.gun, dmg: g.dmg * FX.core[n('core')], mag: Math.round(g.mag * FX.runes[n('runes')]), rpm: g.rpm * (1 + FX.haste * n('haste')), fast: g.fast * q, slow: g.slow * q, headMul: CFG.HEAD_MUL * (1 + (s - 1) * 0.55), assist: s, pierce: n('pierce') > 0, fire: n('fire') > 0, push: g.push * (1 + 1.2 * n('weight')) };
}
function canTake(run, id) { const c = CARDS[id]; if (!c || has(run, id) >= c.max || (c.from || 0) > run.wave) return false; if (id === 'potion') return run.hearts < run.maxHearts; if (c.kind === 'gun') return run.gun !== id && run.gun !== 'storm'; return true; }
// Три карты после волны. Набор зависит только от сида забега, номера волны и числа перебросов
function offer(run) {
  const r = rngOf(run, 31 + run.rolled * 7 + run.picks * 101), rare = !!run.rareNext, out = [], w = CFG.RARITY.map((q, i) => i ? q * (1 + run.wave * 0.12) : rare ? 0 : q);
  for (let guard = 0; out.length < CFG.PICK && guard < 200; guard++) {
    let t = r() * (w[0] + w[1] + w[2]), k = 0; while (k < 2 && t > w[k]) { t -= w[k]; k++; }
    const pool = run.pool.filter((id) => CARDS[id].r === k && canTake(run, id) && !out.includes(id)); if (!pool.length) continue;
    const id = run.wave === 1 && !out.length && !rare ? pickOf(['core', 'runes', 'eye'], r) : pickOf(pool, r); if (!out.includes(id)) out.push(id);
  }
  return out;
}
function reroll(run) { if (run.rerolls <= 0) return false; run.rerolls--; run.rolled++; return true; }
function take(run, id) {
  if (!canTake(run, id)) return false; run.picks--; run.rolled = 0; if (id === 'potion') { run.hearts++; return true; }
  run.cards[id] = has(run, id) + 1; run.order.push(id); if (CARDS[id].kind === 'gun') run.gun = id; if (id === 'amulet') { run.maxHearts++; run.hearts++; } return true;
}
// Развилка перед волной: спокойный путь и опасный с наградой. На сильной волне и боссе развилки нет
function paths(run) {
  if (run.wave < 1 || run.wave >= RUN_LEN - 1 || ELITE.includes(run.wave)) return null;
  const r = rngOf(run, 57), open = Object.keys(THEMES).filter((k) => THEMES[k].from <= run.wave), a = pickOf(open, r), b = pickOf(open.filter((k) => k !== a), r), rw = REWARDS.filter((q) => q !== 'heart' || run.hearts < run.maxHearts);
  return [{ theme: a, mod: null, reward: null }, { theme: b, mod: pickOf(MOD_ORDER, r), reward: pickOf(rw, r) }];
}
function nightMul(run) { const n = run.night - 1, N = CFG.NIGHT; return { hp: 1 + N.hp * n, v: 1 + N.v * n, n: 1 + N.n * n }; }
// Состав волны из сида: группы по 2–5 чудовищ, паузы между группами короче к концу
function planWave(run) {
  const w = run.wave, r = rngOf(run, 11), st = STATION_OF[w], sp = Object.keys(SPAWNS[st]), nm = nightMul(run), path = run.path || {}, mod = MODS[path.mod] || {}, elite = ELITE.includes(w), q = [];
  if (w === RUN_LEN - 1) { for (const [at, type, n, gap, ...from] of BOSS_WAVE) for (let i = 0; i < n; i++) q.push({ t: at + i * gap, type, from: from[i % from.length] }); return { station: st, q, elite: false, boss: true, theme: 'boss', mod: null, hp: CFG.BOSS_HP * nm.hp, v: 1.12 * nm.v }; }
  const open = Object.keys(THEMES).filter((k) => THEMES[k].from <= w), theme = w === 0 ? 'walkers' : path.theme || (elite ? pickOf(w < 4 ? ['mix', 'rush', 'crawl'] : ['armor', 'blaze', 'brute', 'rush'], r) : pickOf(open, r)), mix = THEMES[theme].mix;
  let budget = (CFG.BUDGET[0] + CFG.BUDGET[1] * w) * (elite ? 1.18 : 1) * (mod.n || 1) * nm.n; const list = [];
  if (elite) { const k = w < 4 ? 1 : 2; for (let i = 0; i < k; i++) { list.push('brute'); budget -= 3; } }
  while (budget > 0.4) { let t = r(), type = 'walker'; for (const [k, p] of Object.entries(mix)) { if (t < p) { type = k; break; } t -= p; } if (type === 'brute' && list.filter((q2) => q2 === 'brute').length >= 1 + (w > 5) + elite) type = 'walker'; list.push(type); budget -= FOES[type].cost; }
  // первая волна — плавный вход; тяжёлые идут во второй половине
  const heavy = list.filter((k) => k === 'brute' || k === 'armored'), light = list.filter((k) => k !== 'brute' && k !== 'armored'); heavy.forEach((k, i) => light.splice(Math.floor(light.length * (0.30 + 0.55 * (i + r() * 0.5) / Math.max(1, heavy.length))), 0, k));
  let at = 0, i = 0; const near = sp.filter((k) => k.startsWith('near')), far = sp.filter((k) => !k.startsWith('near')), wins = sp.filter((k) => k.startsWith('win'));
  while (i < light.length) { const g = i === 0 ? (w === 0 ? 1 : 3) : 2 + Math.floor(r() * (w === 0 ? 2 : 3.6)), pool = i === 0 ? near : far; for (let k = 0; k < g && i < light.length; k++, i++) { const type = light[i], from = type === 'runner' && wins.length && r() < 0.55 ? pickOf(wins, r) : type === 'brute' || type === 'armored' ? pickOf(far.filter((f) => f.startsWith('far')), r) : pickOf(pool.length ? pool : far, r); q.push({ t: at + k * (0.55 + r() * 0.7), type, from }); } at += (w === 0 ? 5.6 : CFG.GAP[0] - CFG.GAP[1] * w) + g * 0.35; }
  return { station: st, q, elite, boss: false, theme, mod: path.mod || null, hp: (1 + CFG.HP_WAVE * w + CFG.HP_WAVE2 * w * w) * (mod.hp || 1) * nm.hp, v: (1 + CFG.V_WAVE * w) * (mod.v || 1) * nm.v };
}

// ---------- Бой ----------
function createWave(run) {
  const def = planWave(run), st = STATIONS[def.station], q = def.q.sort((a, b) => a.t - b.t), g = gunStats(run), nb = has(run, 'pots');
  const pots = st.pots.concat(EXTRA_POTS[def.station].slice(0, nb * 2)).map(([x, s], i) => ({ id: i, x, s, hp: CFG.POT_HP, dead: false }));
  return { run, def, station: def.station, base: st.s, rnd: rngOf(run, 3), t: 0, q, left: q.length, total: q.length, z: [], nid: 1, ev: [], junk: [], fuses: [], pots, blocks: st.blocks,
    aim: { yaw: 0, pitch: -0.02 }, hold: false, heldT: 0, freeT: 0, gun: g, ammo: g.mag, cd: 0, spin: 0, reload: 0, reloadT: 0, heat: 0, kick: 0, fresh: 0, fury: 0, furyT: 0, slow: 0, slowCd: 0, gl: 0, cn: 0,
    shield: has(run, 'ward') > 0, hearts: run.hearts, safe: 0, cash: 0, kills: 0, heads: 0, shots: 0, hits: 0, slots: [null, null, null], due: q.length ? q[q.length - 1].t : 0, rage: 0, done: null, clearT: 0, shapes: simShapes, target: null };
}
function emit(W, k, o) { W.ev.push(Object.assign({ k, t: W.t }, o)); }

function spawn(W, type, from) {
  const d = FOES[type], p = SPAWNS[W.station][from] || SPAWNS[W.station].farC, r = W.rnd;
  const z = { id: W.nid++, type, d, x: p[0] + (r() - 0.5) * 0.5, y: p[2], s: p[1] + (r() - 0.5) * 0.8, vx: 0, hp: d.hp * W.def.hp, hp0: d.hp * W.def.hp, legs: d.tough ? 1e9 : d.hp * W.def.hp * CFG.LEG_HP, helmet: (d.helmet || 0) * W.def.hp, state: 'walk', st: 0, low: !!d.low,
    v: d.v * W.def.v * (0.9 + r() * 0.22), slow: 0, burn: 0, slot: -1, lane: (r() - 0.5) * 2.6, ph: r() * 6.28, look: Math.floor(r() * 1e6), from, seen: false, throws: 0, calls: 0, push: 0, enter: 0 };
  if (p[2] > 1) { z.state = 'window'; z.st = 0; z.enter = 0.55; }
  if (type === 'boss') z.state = 'entry';
  W.z.push(z); emit(W, 'spawn', { id: z.id, type, from }); return z;
}

// Формы для попадания в симуляторе. Игра подставляет W.shapes по настоящим костям модели; порядок и имена частей те же.
function simShapes(z) {
  const h = z.d.h, k = h / 1.8, sw = Math.sin(z.ph + z.s * 2.2) * 0.05;
  if (z.low || z.state === 'fall') return [
    { part: 'head', ax: z.x + sw, ay: z.y + 0.40 * k, as: z.s - 0.52, bx: z.x + sw, by: z.y + 0.40 * k, bs: z.s - 0.52, r: CFG.HEAD_R },
    { part: 'torso', ax: z.x, ay: z.y + 0.27 * k, as: z.s - 0.34, bx: z.x, by: z.y + 0.2 * k, bs: z.s + 0.3, r: 0.22 * k },
    { part: 'legs', ax: z.x, ay: z.y + 0.14 * k, as: z.s + 0.35, bx: z.x, by: z.y + 0.12 * k, bs: z.s + 1.0, r: 0.15 * k }];
  return [
    { part: 'head', ax: z.x + sw, ay: z.y + 1.64 * k, as: z.s - 0.1, bx: z.x + sw, by: z.y + 1.64 * k, bs: z.s - 0.1, r: CFG.HEAD_R * (z.d.boss ? 1.25 : 1) },
    { part: 'torso', ax: z.x + sw * 0.5, ay: z.y + 1.38 * k, as: z.s, bx: z.x, by: z.y + 0.95 * k, bs: z.s, r: 0.23 * k },
    { part: 'legs', ax: z.x, ay: z.y + 0.85 * k, as: z.s, bx: z.x, by: z.y + 0.12 * k, bs: z.s, r: 0.18 * k }];
}

// Луч против капсулы: расстояние вдоль луча до ближайшего подхода, если прошёл внутри радиуса; иначе -1.
function rayCapsule(o, d, c) {
  const ux = c.bx - c.ax, uy = c.by - c.ay, us = c.bs - c.as, wx = o[0] - c.ax, wy = o[1] - c.ay, ws = o[2] - c.as;
  const b = ux * d[0] + uy * d[1] + us * d[2], a = ux * ux + uy * uy + us * us, dd = d[0] * wx + d[1] * wy + d[2] * ws, e = ux * wx + uy * wy + us * ws, den = a - b * b;
  let sc = den > 1e-6 ? clampN((e - b * dd) / den, 0, 1) : 0;
  const tc = b * sc - dd; if (tc < 0) return -1;
  const px = o[0] + d[0] * tc - (c.ax + ux * sc), py = o[1] + d[1] * tc - (c.ay + uy * sc), ps = o[2] + d[2] * tc - (c.as + us * sc), m = px * px + py * py + ps * ps;
  return m <= c.r * c.r ? Math.max(0, tc - Math.sqrt(c.r * c.r - m)) : -1;
}
function aimDir(yaw, pitch) { const c = Math.cos(pitch); return [Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c]; }
function eye(W) { return [0, CFG.EYE, W.base]; }
function angles(W, x, y, s) { const dx = x, dy = y - CFG.EYE, ds = s - W.base; return [Math.atan2(dx, ds), Math.atan2(dy, Math.hypot(dx, ds)), Math.hypot(dx, dy, ds)]; }
const hittable = (z) => z.state !== 'dead' && z.state !== 'hidden';

function trace(W, o, d, skip) {
  let best = null;
  for (const z of W.z) {
    if (!hittable(z) || (skip && skip.includes(z.id))) continue;
    for (const c of W.shapes(z)) { const t = rayCapsule(o, d, c); if (t >= 0 && (!best || t < best.t - (c.part === 'head' ? 0.2 : 0))) best = { t, z, part: c.part }; }
  }
  for (const b of W.pots) { if (b.dead) continue; const t = rayCapsule(o, d, { ax: b.x, ay: 0.2, as: b.s, bx: b.x, by: 0.75, bs: b.s, r: 0.32 }); if (t >= 0 && (!best || t < best.t)) best = { t, pot: b }; }
  for (const j of W.junk) { if (j.dead) continue; const t = rayCapsule(o, d, { ax: j.x, ay: j.y, as: j.s, bx: j.x, by: j.y, bs: j.s, r: 0.42 }); if (t >= 0 && (!best || t < best.t)) best = { t, junk: j }; }
  return best;
}

function hurt(W, z, dmg, part, info) {
  if (z.state === 'dead') return;
  let real = dmg, armor = false;
  const g = W.gun;
  if (part === 'head') {
    if (z.helmet > 0 && !info.blast) { z.helmet -= dmg * (g.pierce ? 2.6 : 1); armor = true; real = g.pierce ? dmg * 0.6 : 0; if (z.helmet <= 0) emit(W, 'helmet', { id: z.id }); }
    else real = dmg * g.headMul * (z.d.boss ? 0.72 : 1);
  } else if (part === 'legs') { real = dmg * CFG.LEG_MUL; if (!z.low && !z.d.boss) { z.legs -= dmg; if (z.legs <= 0) { z.low = true; z.state = 'fall'; z.st = 0; z.slot = releaseSlot(W, z); emit(W, 'legs', { id: z.id }); } } }
  else if (z.d.plate && !info.blast) { armor = !g.pierce; real = dmg * (g.pierce ? 0.85 : CFG.PLATE_MUL); }
  if (z.d.boss && z.state === 'wind') real *= 1.8;
  z.hp -= real; z.slow = Math.min(1, z.slow + (z.d.boss ? 0.04 : CFG.STAGGER) * (part === 'head' ? 1.2 : 1)); if (!z.d.boss && info.push) z.push = Math.max(z.push, Math.min(z.push + info.push * (part === 'torso' ? 1 : 0.6) * (info.blast ? 1 : clampN((CFG.PUSH_END - (z.s - W.base)) / 9, 0, 1)), z.d.tough ? CFG.PUSH_TOUGH : info.blast ? 3 : CFG.PUSH_MAX) * (1 - W.rage));   // издалека искра не толкает, а разъярённого — почти совсем
  z.slow = Math.min(1, z.slow + (info.blast || z.d.boss ? 0 : 0.18 * has(W.run, 'weight')));
  if (g.fire && !info.blast && !info.burn && !z.d.aflame) z.burn = CFG.BURN_T;
  if (!info.burn) emit(W, 'hit', { id: z.id, part, armor, dmg: real, p: info.p, d: info.d, blast: info.blast });
  if (z.hp <= 0) kill(W, z, part, info);
}
function releaseSlot(W, z) { const i = W.slots.indexOf(z.id); if (i >= 0) W.slots[i] = null; return -1; }
function kill(W, z, part, info) {
  const head = part === 'head', cash = z.d.cash + (head ? 1 : 0);
  z.state = 'dead'; z.st = 0; z.slot = releaseSlot(W, z); W.left--; W.kills++; if (head) W.heads++; W.cash += cash;
  emit(W, 'kill', { id: z.id, type: z.type, part, head, cash, p: info.p, d: info.d, blast: info.blast, burn: info.burn });
  const run = W.run, bm = has(run, 'burst'), K = Math.sqrt(W.def.hp) * (z.d.h / 1.8);
  if (z.d.aflame) W.fuses.push({ t: 0.10, x: z.x, y: 0.8, s: z.s, r: FX.burnerR, dmg: FX.burnerDmg * K, src: 'burner' });
  if (head && bm && !info.blast) W.fuses.push({ t: 0.04, x: z.x, y: z.low ? 0.4 : 1.6, s: z.s, r: FX.burst[bm][0], dmg: FX.burst[bm][1] * K, src: 'head' });
  if (z.burn > 0 && has(run, 'fire') > 1) for (const o of W.z) if (o !== z && hittable(o) && !o.d.aflame && Math.hypot(o.x - z.x, o.s - z.s) < 2.4) o.burn = CFG.BURN_T;
  if (has(run, 'fury')) { W.fury = Math.min(FX.furyMax, W.fury + 1); W.furyT = FX.furyT; }
  if (has(run, 'wisps') && ++run.vk >= FX.wisps) { run.vk = 0; if (W.hearts < run.maxHearts) { W.hearts++; emit(W, 'heal', { hearts: W.hearts }); } }
  if (z.d.boss) { W.q.length = 0; for (const o of W.z) if (o !== z && hittable(o)) { hurt(W, o, 9999, 'torso', { blast: true, d: [0, 0.4, 0.6] }); } W.left = 0; emit(W, 'bossdown', { id: z.id }); }
}
function explode(W, x, y, s, src, r, dmg) {
  const RR = r || CFG.POT_R * (1 + FX.potR * has(W.run, 'pots')), D = dmg || CFG.POT_DMG * Math.sqrt(W.def.hp); emit(W, 'boom', { x, y, s, src, r: RR });
  for (const z of W.z) { if (!hittable(z)) continue; const dx = z.x - x, ds = z.s - s, m = Math.hypot(dx, ds); if (m > RR) continue; const k = 1 - 0.65 * m / RR; hurt(W, z, D * k, 'torso', { blast: true, push: (z.d.tough ? 1 : 3) * k, d: [dx / (m + 0.1), 0.7, ds / (m + 0.1)] }); if (W.gun.fire && src !== 'pot' && !z.d.aflame) z.burn = Math.max(z.burn, CFG.BURN_T * 0.6); }
  for (const b of W.pots) if (!b.dead && Math.hypot(b.x - x, b.s - s) < RR) { b.fuse = b.fuse || 0.16; }
}
const nearest = (W, p, n, R, skip) => W.z.filter((z) => hittable(z) && !skip.includes(z.id) && Math.hypot(z.x - p[0], z.s - p[2]) < R).sort((a, b) => Math.hypot(a.x - p[0], a.s - p[2]) - Math.hypot(b.x - p[0], b.s - p[2])).slice(0, n);
const chestOf = (W, z) => { const c = W.shapes(z)[1]; return [(c.ax + c.bx) / 2, (c.ay + c.by) / 2, (c.as + c.bs) / 2]; };
// Карты, которые срабатывают от попадания: рикошет, разряд, комета
function onHit(W, z, p, d, dmg) {
  const run = W.run, g = W.gun, rc = has(run, 'mirror'), ch = has(run, 'chain'), pel = g.pellets > 1 ? 0.4 : g.id === 'storm' ? 0.5 : 1;
  if (rc && W.rnd() < FX.mirror[rc] * pel) { const o = nearest(W, p, 1, 5, [z.id])[0]; if (o) { const q = chestOf(W, o); emit(W, 'rico', { a: p, b: q }); hurt(W, o, dmg * 0.75, 'torso', { p: q, d: [(q[0] - p[0]) * 0.3, 0, (q[2] - p[2]) * 0.3], push: 0.2 }); } }
  if (ch && ++W.cn >= FX.chain[ch] * (g.id === 'storm' ? 2.4 : 1)) { W.cn = 0; let a = p; const pts = [p], seen = [z.id]; for (let i = 0; i < FX.chainN[ch]; i++) { const o = nearest(W, a, 1, 5.5, seen)[0]; if (!o) break; seen.push(o.id); const q = chestOf(W, o); pts.push(q); hurt(W, o, 32 * FX.chainDmg * Math.sqrt(W.def.hp) * FX.core[has(run, 'core')], 'torso', { p: q, d: [0, 0, 0.3], push: 0.1 }); a = q; } if (pts.length > 1) emit(W, 'arc', { pts }); }
}

function fire(W) {
  const g = W.gun, o = eye(W); W.ammo--; W.shots++; W.cd += 60 / (g.rpm * (1 + FX.fury * W.fury)); const run = W.run, gn = has(run, 'comet'), bonus = (W.fresh > 0 ? 1 + FX.breath * has(run, 'breath') : 1) * (has(run, 'last') && W.ammo < Math.ceil(g.mag * FX.lastPart) ? FX.last : 1); let nade = false; if (gn && ++W.gl >= Math.max(2, FX.comet[gn] * g.gl)) nade = true; W.heat = Math.min(1, W.heat + 0.03);
  const hits = []; let any = false;
  for (let i = 0; i < g.pellets; i++) {
    const a = W.rnd() * 6.283, r = Math.sqrt(W.rnd()) * g.spread * (i ? 1 : 0.6), d = aimDir(W.aim.yaw + Math.cos(a) * r, W.aim.pitch + Math.sin(a) * r);
    const skip = []; let n = g.pierce ? 3 : 1, dmg = g.dmg * bonus;
    while (n-- > 0) {
      const h = trace(W, o, d, skip); if (!h) { hits.push({ t: 0, d }); if (nade && i === 0 && d[1] < -0.02) { const t = CFG.EYE / -d[1]; if (t < 32) { nade = false; W.gl = 0; explode(W, o[0] + d[0] * t, 0.3, o[2] + d[2] * t, 'comet', FX.cometR, FX.cometDmg * Math.sqrt(W.def.hp)); } } break; }
      const p = [o[0] + d[0] * h.t, o[1] + d[1] * h.t, o[2] + d[2] * h.t]; any = true; hits.push({ t: h.t, d, p, z: h.z ? h.z.id : 0 });
      if (h.pot) { h.pot.hp -= dmg; emit(W, 'clang', { p, id: h.pot.id }); if (h.pot.hp <= 0) h.pot.fuse = h.pot.fuse || 0.02; break; }
      if (h.junk) { h.junk.hp -= dmg; emit(W, 'chip', { p, id: h.junk.id }); if (h.junk.hp <= 0) { h.junk.dead = true; emit(W, 'junkbreak', { id: h.junk.id, p }); } break; }
      hurt(W, h.z, dmg, h.part, { p, d, push: g.push }); if (!skip.length) onHit(W, h.z, p, d, dmg); if (nade && i === 0) { nade = false; W.gl = 0; explode(W, p[0], p[1], p[2], 'comet', FX.cometR, FX.cometDmg * Math.sqrt(W.def.hp)); } skip.push(h.z.id); dmg *= 0.6;
    }
  }
  if (any) W.hits++;
  W.kick = Math.min(1, W.kick + (g.pellets > 1 ? 1 : 0.35));
  W.aim.pitch = clampN(W.aim.pitch + g.kick * (0.7 + W.rnd() * 0.6), CFG.PITCH_MIN, CFG.PITCH_MAX); W.aim.yaw = clampN(W.aim.yaw + (W.rnd() - 0.5) * g.kick, -CFG.YAW_MAX, CFG.YAW_MAX);
  emit(W, 'shot', { gun: g.id, hits, ammo: W.ammo, hot: bonus > 1.2 });
}
function startReload(W, fast) { if (W.reload > 0 || W.ammo >= W.gun.mag) return; W.reloadT = W.reload = fast ? W.gun.fast : W.gun.slow; W.quickOk = fast; emit(W, 'reload', { fast, time: W.reload }); }

// Ближайшая к прицелу цель: точка (голова, если прицел выше груди) и её угол
function pickAssist(W) {
  let best = null, R = CFG.ASSIST_R * W.gun.assist;
  for (const z of W.z) {
    if (!hittable(z)) continue;
    const sh = W.shapes(z), hd = sh[0], to = sh[1]; const cand = [[hd.ax, hd.ay, hd.as, 0.85], [(to.ax + to.bx) / 2, (to.ay + to.by) / 2, (to.as + to.bs) / 2, 1]];
    for (const [x, y, s, w] of cand) { const [ya, pi, m] = angles(W, x, y, s), a = Math.hypot(ya - W.aim.yaw, pi - W.aim.pitch), rr = Math.max(R, 0.2 / m); if (a < rr && (!best || a * w < best.a)) best = { a: a * w, yaw: ya, pitch: pi, id: z.id, m }; }
  }
  return best;
}
// Сдвиг пальца в долях ширины кадра
function moveAim(W, dx, dy) {
  const k = CFG.AIM_SPAN * CFG.AIM_GAIN * (W.target ? CFG.ASSIST_SLOW + 0.45 * clampN(W.target.a / CFG.ASSIST_R, 0, 1) : 1);
  W.aim.yaw = clampN(W.aim.yaw + dx * k, -CFG.YAW_MAX, CFG.YAW_MAX); W.aim.pitch = clampN(W.aim.pitch - dy * k, CFG.PITCH_MIN, CFG.PITCH_MAX); W.moved = 0.12;
}
function setHold(W, on) { if (W.hold === on) return; W.hold = on; W.freeT = 0; emit(W, on ? 'press' : 'release', {}); }

function strike(W, z) { if (W.safe > 0) return; if (W.shield) { W.shield = false; W.safe = CFG.HURT_SAFE; emit(W, 'shield', { x: z ? z.x : 0 }); return; } W.hearts--; W.safe = CFG.HURT_SAFE; emit(W, 'hurt', { id: z ? z.id : 0, hearts: W.hearts, x: z ? z.x : 0 }); if (W.hearts <= 0) { W.done = 'lose'; emit(W, 'lose', {}); } }

function stepFoe(W, z, dt) {
  const d = z.d; if (W.slow > 0) dt *= FX.slowK; z.st += dt; z.slow = Math.max(0, z.slow - dt * 2.2);
  if (z.burn > 0) { z.burn -= dt; hurt(W, z, CFG.BURN_DPS * Math.sqrt(W.def.hp) * (1 + 0.5 * (has(W.run, 'fire') - 1)) * dt * (d.boss ? 0.5 : 1), 'torso', { burn: true, blast: true }); if (z.state === 'dead') return; }
  if (z.push > 0.01) { const p = Math.min(z.push, dt * 9 * z.push + 0.002); z.s += p; z.push -= p; }
  const dist = z.s - W.base;
  if (z.state === 'window') {           // вылезает из портрета и спрыгивает
    if (z.st > z.enter) { const u = z.st - z.enter, side = Math.sign(z.x), y0 = SPAWNS[W.station][z.from][2]; z.y = Math.max(0, y0 + 0.9 * u - 7.5 * u * u); if (u < 0.75) z.x -= side * 2.3 * dt; if (z.y <= 0) { z.y = 0; z.state = 'land'; z.st = 0; emit(W, 'land', { id: z.id }); } }
    return;
  }
  if (z.state === 'land') { if (z.st > 0.45) { z.state = 'walk'; z.st = 0; } return; }
  if (z.state === 'fall') { if (z.st > 0.95) { z.state = 'walk'; z.st = 0; z.v = Math.min(z.v, 1.0); } return; }
  if (z.state === 'strike') {
    if (!z.did && z.st >= d.wind) { z.did = true; if (z.s - W.base < CFG.REACH + 0.5) strike(W, z); }
    if (z.st > d.wind + 0.55) { z.state = 'ready'; z.st = 0; } return;
  }
  if (z.state === 'ready') { if (dist > CFG.REACH + 0.35) { z.state = 'walk'; z.st = 0; } else if (z.st > d.again - d.wind) { z.state = 'strike'; z.st = 0; z.did = false; emit(W, 'windup', { id: z.id, time: d.wind }); if (has(W.run, 'glass') && W.slowCd <= 0) { W.slow = FX.slowT; W.slowCd = FX.slowCd; emit(W, 'slowmo', {}); } } return; }
  if (d.boss) { if (stepBoss(W, z, dt, dist)) return; }
  // шаг: место у баррикады достаётся ближним, остальные ждут за ними
  if (z.slot < 0 && dist < 6 && !d.boss) for (let i = 0; i < W.slots.length; i++) if (W.slots[i] === null) { W.slots[i] = z.id; z.slot = i; break; }
  const goalX = d.boss ? 0 : z.slot >= 0 ? CFG.SLOTS[z.slot] : dist > 9 ? z.lane : z.lane * 0.6, stop = z.slot >= 0 || d.boss ? CFG.FENCE + (d.boss ? 0.6 : 0) : CFG.FENCE + 1.7;
  let v = z.v * (1 + (d.boss ? 0 : CFG.RAGE_V * W.rage)) * (1 - 0.85 * z.slow * (1 - 0.7 * W.rage)) * (z.low && !d.low ? 0.75 : 1), wantX = goalX; const wr = has(W.run, 'thorns');
  if (wr && dist < 5.5) { v *= 1 - FX.thornSlow * wr; if (dist < 3.4) { hurt(W, z, FX.thornDps * wr * Math.sqrt(W.def.hp) * dt * (d.boss ? 0.4 : 1), 'torso', { burn: true, blast: true }); if (z.state === 'dead') return; } }
  if (d.weave && dist > 4) wantX += Math.sin(z.st * 2.6 + z.ph) * d.weave;
  for (const [bx, bs, br] of W.blocks) if (z.s > bs - 0.6 && z.s < bs + 5 && Math.abs(wantX - bx) < br + 0.35) wantX = bx + Math.sign(-bx) * (br + 0.5);
  let ax = clampN((wantX - z.x) * 1.4, -v * 0.75, v * 0.75);
  for (const o of W.z) { if (o === z || !hittable(o)) continue; const ex = z.x - o.x, es = z.s - o.s, m = ex * ex + es * es, R = d.r + o.d.r + 0.18; if (m < R * R && m > 1e-5) { const q = (R - Math.sqrt(m)) / R; ax += Math.sign(ex || z.ph - 3) * q * 1.6; if (es > 0) v *= 1 - 0.6 * q; } }
  z.vx += (ax - z.vx) * Math.min(1, dt * 6); z.x += z.vx * dt;
  if (dist > stop) z.s = Math.max(W.base + stop, z.s - v * dt);
  if (dist <= CFG.REACH && (z.slot >= 0 || d.boss)) { z.state = 'ready'; z.st = d.again - d.wind - 0.15; }
}

function stepBoss(W, z, dt, dist) {     // true — стоит на месте и занят
  if (z.state === 'entry') { if (z.st > 2.2) { z.state = 'walk'; z.st = 0; } return true; }
  if (z.state === 'wind') {
    if (z.st > 1.35) { z.state = 'throw'; z.st = 0; const T = 1.9; W.junk.push({ id: W.nid++, x: z.x + 0.5, y: 2.5, s: z.s - 0.6, x0: z.x + 0.5, s0: z.s - 0.6, t: 0, T, hp: 70 * Math.sqrt(W.def.hp), dead: false }); emit(W, 'throw', { id: z.id }); } return true;
  }
  if (z.state === 'throw') { if (z.st > 0.8) { z.state = 'walk'; z.st = 0; } return true; }
  if (z.state === 'call') { if (z.st > 1.5) { z.state = 'walk'; z.st = 0; } return true; }
  const hp = z.hp / z.hp0;
  if ((hp < 0.68 && z.calls < 1) || (hp < 0.36 && z.calls < 2)) { z.calls++; z.state = 'call'; z.st = 0; for (let i = 0; i < 3; i++) { W.q.push({ t: W.t + 0.8 + i * 0.7, type: 'runner', from: ['sideL', 'sideR', 'farC'][i] }); W.left++; } W.q.sort((a, b) => a.t - b.t); emit(W, 'call', { id: z.id }); return true; }
  if (dist < 30 && dist > 6 && z.st > (hp < 0.4 ? 3.4 : 4.6)) { z.state = 'wind'; z.st = 0; z.throws++; emit(W, 'bosswind', { id: z.id, time: 1.35 }); return true; }
  return false;
}

function step(W) {
  const dt = CFG.DT; if (W.done) { W.t += dt; return; }
  W.t += dt; W.safe = Math.max(0, W.safe - dt); W.kick = Math.max(0, W.kick - dt * 5); W.heat = Math.max(0, W.heat - dt * 0.12); W.moved = Math.max(0, (W.moved || 0) - dt);
  W.fresh = Math.max(0, W.fresh - dt); W.slow = Math.max(0, W.slow - dt); W.slowCd = Math.max(0, W.slowCd - dt); if (W.furyT > 0 && (W.furyT -= dt) <= 0) W.fury = 0;
  if (!W.def.boss) { const r = clampN((W.t - W.due - CFG.RAGE_AT) / CFG.RAGE_T, 0, 1); if (r > 0 && !W.rage && W.left > 2) emit(W, 'rage', {}); W.rage = r; }
  if (W.fuses.length) { const go = []; W.fuses = W.fuses.filter((f) => (f.t -= dt) > 0 || (go.push(f), false)); for (const f of go) explode(W, f.x, f.y, f.s, f.src, f.r, f.dmg); }
  while (W.q.length && W.z.reduce((n, z) => n + (z.state !== 'dead'), 0) < CFG.ALIVE_MAX && (W.q[0].t <= W.t || (W.z.every((z) => z.state === 'dead') && W.q[0].t - W.t < 6 && (W.t += 0, W.skip = (W.skip || 0) + dt) > 0.8))) { const n = W.q.shift(), sh = Math.max(0, n.t - W.t); if (sh > 0) for (const o of W.q) o.t -= sh; W.skip = 0; spawn(W, n.type, n.from); }
  for (const z of W.z) if (z.state === 'dead') z.st += dt; else stepFoe(W, z, dt);
  if (W.z.length && W.z[0].state === 'dead' && W.z[0].st > CFG.CORPSE_T) { emit(W, 'gone', { id: W.z[0].id }); W.z.shift(); }
  for (const b of W.pots) if (b.fuse && !b.dead) { b.fuse -= dt; if (b.fuse <= 0) { b.dead = true; explode(W, b.x, 0.5, b.s, 'pot'); } }
  for (const j of W.junk) { if (j.dead) continue; j.t += dt; const u = j.t / j.T; j.x = j.x0 * (1 - u); j.s = j.s0 + (W.base + 0.4 - j.s0) * u; j.y = 2.5 + (CFG.EYE - 2.5) * u + 3.0 * 4 * u * (1 - u) * 0.5; if (u >= 1) { j.dead = true; emit(W, 'junkhit', { id: j.id }); strike(W, null); } }
  W.junk = W.junk.filter((j) => !j.dead || j.t < 9);
  // прицел: мягко держится за цель
  const T = W.target = pickAssist(W);
  if (T && (W.hold || W.moved > 0)) { const k = Math.min(1, CFG.ASSIST_PULL * W.gun.assist * dt * (1 - 0.5 * T.a / (CFG.ASSIST_R * W.gun.assist + 0.02))); W.aim.yaw += clampN(T.yaw - W.aim.yaw, -0.05, 0.05) * k; W.aim.pitch += clampN(T.pitch - W.aim.pitch, -0.05, 0.05) * k; }
  // оружие
  if (W.reload > 0) { W.reload -= dt; if (W.reload <= 0) { W.reload = 0; W.ammo = W.gun.mag; W.cd = 0; if (W.quickOk && has(W.run, 'breath')) W.fresh = FX.breathT; emit(W, 'loaded', { fresh: W.fresh > 0 }); } }
  W.cd = Math.max(W.hold ? -0.05 : 0, W.cd - dt);
  if (W.hold) { W.heldT += dt; W.spin = Math.min(1, W.spin + dt / (W.gun.spin || 0.001)); } else { W.heldT = 0; W.freeT += dt; W.spin = Math.max(0, W.spin - dt / 0.6); if (W.freeT > CFG.RELEASE_RELOAD && W.ammo < W.gun.mag && !W.reload) startReload(W, W.ammo > 0); }
  if (W.hold && !W.reload && W.spin >= 1) { if (W.ammo > 0) { while (W.cd <= 0 && W.ammo > 0) fire(W); } else startReload(W, false); }
  if (W.ammo <= 0 && !W.reload) startReload(W, false);
  if (!W.done && W.left <= 0 && !W.q.length && W.z.every((z) => z.state === 'dead')) { W.clearT += dt; if (W.clearT > CFG.CLEAR_PAUSE) { W.done = 'win'; emit(W, 'win', {}); } }
}

// Итог волны переносится в забег. Поражение заканчивает забег; жетоны остаются в любом случае.
function finishWave(run, W) {
  const p = run.path || {}; run.kills += W.kills; run.heads += W.heads; run.time += W.t; let tok = W.cash; run.rareNext = false; run.path = null; run.rolled = 0;
  if (W.done !== 'win') { run.tokens += tok; run.over = 'lose'; run.hearts = 0; return tok; }
  tok += CFG.WAVE_TOKENS; if (p.reward === 'tokens') tok *= 2; run.tokens += tok; run.hearts = W.hearts; if (p.reward === 'heart') run.hearts = Math.min(run.maxHearts, run.hearts + 1);
  run.rareNext = p.reward === 'rare' || W.def.elite; run.wave++; if (run.wave >= RUN_LEN) { run.over = 'win'; return tok; }
  if (STATION_OF[run.wave] !== STATION_OF[run.wave - 1]) run.hearts = Math.min(run.maxHearts, run.hearts + CFG.HEAL_ON_MOVE); run.picks = p.reward === 'two' ? 2 : 1; return tok;
}

// ---------- Боты для проверки ----------
const BOTS = {
  none:   { hold: false },
  still:  { hold: true, still: true },
  novice: { react: 0.42, speed: 0.95, err: 0.050, head: 0.12, tactical: 0.25 },
  normal: { react: 0.28, speed: 1.6,  err: 0.030, head: 0.4,  tactical: 0.6 },
  expert: { react: 0.16, speed: 2.8,  err: 0.012, head: 0.85, tactical: 0.95 },
};
function botWave(run, name, seed, maxT) {
  const B = BOTS[name], W = createWave(run), r = mulberry32((seed || run.seed) * 31 + run.wave * 977 + 5); let tgt = null, think = 0, ex = 0, ey = 0, head = false, rest = 0;
  while (!W.done && W.t < (maxT || 240)) {
    if (B.still) setHold(W, true);
    else if (B.react) {
      think -= CFG.DT;
      const live = W.z.filter((z) => hittable(z)), junk = W.junk.find((j) => !j.dead && j.t > 0.35);
      if (think <= 0) {
        think = B.react * (0.7 + r() * 0.6); ex = (r() - 0.5) * 2 * B.err; ey = (r() - 0.5) * 2 * B.err; head = r() < B.head;
        const danger = (z) => (z.s - W.base) / (0.4 + z.v) + (z.type === 'boss' ? 6 : 0); tgt = live.length ? live.reduce((a, b) => danger(b) < danger(a) ? b : a).id : null;
      }
      const z = live.find((q) => q.id === tgt); let g = null;
      if (junk && B.react < 0.4) g = angles(W, junk.x, junk.y, junk.s);
      else if (z) { const c = W.shapes(z)[head ? 0 : 1]; g = angles(W, (c.ax + c.bx) / 2, (c.ay + c.by) / 2, (c.as + c.bs) / 2); }
      const calm = !live.some((q) => q.s - W.base < 7);
      if (rest > 0) rest -= CFG.DT; else if (W.ammo < W.gun.mag * 0.3 && calm && !W.reload && r() < B.tactical * 0.06) rest = W.gun.fast + 0.2;
      if (g) { const m = B.speed * CFG.DT; W.aim.yaw += clampN(g[0] + ex - W.aim.yaw, -m, m); W.aim.pitch += clampN(g[1] + ey - W.aim.pitch, -m, m); setHold(W, rest <= 0 && Math.hypot(g[0] - W.aim.yaw, g[1] - W.aim.pitch) < 0.09); } else setHold(W, false);
    }
    step(W); W.ev.length = 0;
  }
  if (!W.done) W.done = 'lose';
  return W;
}
// Сборка бота: 'rand' — берёт что попало; 'wise' — урон и темп вперёд, сердце при нужде. force — карта, которую бот берёт первой (проверка пользы карт)
const WISE = { storm: 9, fury: 8, burst: 8, comet: 8, chain: 8, wisps: 7, fan: 5, fire: 7, pierce: 6, core: 7, haste: 7, mirror: 6, amulet: 6, thorns: 5, runes: 5, ward: 6, breath: 5, glass: 5, last: 4, pots: 5, flick: 4, eye: 4, weight: 3, potion: 3 };
function botBuild(run, how, r) { while (run.picks > 0) { const o = offer(run); if (!o.length) { run.picks = 0; break; } const id = how === 'wise' ? o.slice().sort((a, b) => (b === 'potion' && run.hearts < 2 ? 9 : WISE[b]) - (a === 'potion' && run.hearts < 2 ? 9 : WISE[a]))[0] : pickOf(o, r); take(run, id); } const p = paths(run); run.path = p ? p[(how === 'wise' ? run.hearts >= 2 : r() < 0.5) ? 1 : 0] : null; }
function botRun(name, seed, opt) {
  const o = opt || {}, run = createRun(seed, o), log = [], r = mulberry32(seed * 77 + 3); if (o.force) { run.cards[o.force] = 1; run.order.push(o.force); if (CARDS[o.force].kind === 'gun') run.gun = o.force; if (o.force === 'amulet') { run.maxHearts++; run.hearts++; } }
  while (!run.over && run.wave < (o.waves || RUN_LEN)) { const w = run.wave, W = botWave(run, name, seed); log.push({ wave: w + 1, res: W.done, theme: W.def.theme, mod: W.def.mod, n: W.total, t: W.t, hearts: W.hearts, acc: W.shots ? W.hits / W.shots : 0, heads: W.heads, kills: W.kills }); finishWave(run, W); if (!run.over) botBuild(run, o.build || 'rand', r); }
  return { run, log, win: run.over === 'win' };
}
/* КОНЕЦ ЯДРА */
