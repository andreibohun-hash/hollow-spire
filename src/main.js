'use strict';
// ---------------------------------------------------------------------------
// Игра: экраны, управление одним пальцем, походка камеры, цикл с фиксированным шагом, интерфейс, хук HOLLOW_SPIRE.
// Правила — src/core.js, картинка — src/gfx.js, src/beasts.js и src/gun.js, звук — src/audio.js.
// ---------------------------------------------------------------------------
const UI_CFG = {
  CAM_FOLLOW: CFG.CAM_K,   // доля поворота прицела, которую повторяет камера: ядро считает по ней край кадра
  HEAD: 0.85,              // доля поворота пути, за которой смотрит герой
  AIM_EDGE: 0.66,          // дальше этой доли полукадра прицел от середины не уходит
  BOB: [0.014, 0.017],     // подъём головы за шаг: a + b·v, м
  SWAY: 0.021,             // качание вбок, м
  ROLL: 0.0145,            // крен горизонта, рад (0,83°)
  EYE_MAX: 0.14, EYE_LEAD: 0.10, // взгляд провожает брошенного: не дальше (рад) и с каким упреждением, с
  EDGE_T: 0.8,            // за сколько секунд до удара из-за кромки загорается дуга
  BACK: 28,                 // px у левого и правого края, где Safari ловит жест «назад»
  LOSE_HOLD: 2.0,          // от последнего удара до итога, с
  OWL_IN: 0.62,            // привал: сова не дальше этой доли полукадра от середины
  LOSE_LOOK: 0.55,         // из них взгляд на того, кто погасил; потом падение и темнота
  SAVE: 'hollow-spire.v2', OLD: 'hollow-spire.v1',
  PLACES: 3,               // сколько мест открыто в этой сборке; дальше — победа
};
const $ = (s, r = document) => r.querySelector(s), log = (type, data) => console.log('[game] ' + JSON.stringify({ t: Math.round(performance.now()), type, ...data })), pic = (id, c = '') => `<img class="pic ${c}" src="assets/ico/${id}.webp" alt="" draggable="false">`, cpic = (k) => { const w = k.split(':')[0]; return WORDS[w] ? 'w_' + w : w; };
// Пройденные ночи старой игры засчитываются один раз: отметка лежит отдельно от сохранения, сброс прогресса их не возвращает
const readSave = () => { try { const a = localStorage.getItem(UI_CFG.SAVE), old = localStorage.getItem(UI_CFG.OLD), s = migrate(JSON.parse(a || old || 'null')); if (old && !localStorage.getItem(UI_CFG.OLD + '.done')) { if (a) s.passed = Math.max(s.passed || 0, migrate(JSON.parse(old)).passed || 0); localStorage.setItem(UI_CFG.OLD + '.done', '1'); localStorage.setItem(UI_CFG.SAVE, JSON.stringify(s)); } return s; } catch (e) { return freshSave(); } };
let save = readSave(); const store = () => { try { localStorage.setItem(UI_CFG.SAVE, JSON.stringify(save)); } catch (e) { /* приватный режим */ } };
const want = save.lang || new URLSearchParams(location.search).get('lang') || (/^(ru|uk|be|kk)/i.test(navigator.language || '') ? 'ru' : 'en'), HUD = {};
let run = null, W = null, screen = 'load', gfx = null, scale = 1, acc = 0, last = 0, frozen = false, until = 0, clock = 0, evq = [], auto = null, sel = { gear: null, less: null };
const el = { hud: $('#hud'), dist: $('#dist b'), zone: $('#dist span'), hp: $('#hp'), hpI: $('#hp i'), hpG: $('#hp u'), hpN: $('#hp b'), xp: $('#xp i'), lv: $('#lv'), cash: $('#cash b'), cross: $('#cross'), ticks: $('.ticks'), rl: $('.rl'), am: $('#cross .am'), hm: $('.hm'), fl: $('#cross .fl'), dg: $('#cross .dg'), inc: $('#cross .in'), edge: [...document.querySelectorAll('.edge')], toast: $('#toast'), hint: $('#hint'), ui: $('#ui'), boss: $('#boss'), stage: $('#stage'), dev: $('#dev'), word: $('#word'), belt: $('#belt'), hand: $('#hand'), free: $('#free'), tags: $('#tags'), trail: $('#hand i') };
Object.assign(TXT.ru, { lostWay: 'Дорога не загрузилась', lostWayP: 'Проверь связь. Поход не пропадёт.', slowWay: 'Дорога грузится долго', again: 'Повторить' }); Object.assign(TXT.en, { lostWay: 'The way did not load', lostWayP: 'Check your connection. Your run is safe.', slowWay: 'The way is slow to load', again: 'Try again' });
let L = TXT.ru; const setLang = (k) => { L = TXT[k] || TXT.ru; FAULT.ru = L === TXT.ru; document.documentElement.lang = FAULT.ru ? 'ru' : 'en'; el.free.textContent = L.free; for (const q in HUD) delete HUD[q]; }; setLang(want);
const buzz = (p) => { try { if (!save.mute && navigator.vibrate) navigator.vibrate(p); } catch (e) { /* нет вибрации */ } }, calmMo = matchMedia('(prefers-reduced-motion: reduce)');
const clampU = (v, a, b) => Math.max(a, Math.min(b, v)), mixU = (a, b, k) => a + (b - a) * k, stepU = (a, b, x) => { const t = clampU((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- Экраны ----------
// Экраны поверх стоящей сцены: сколько от скорости мира остаётся и насколько он темнеет
const SLOW = { pause: 0, book: 0.05, find: 0.05, deal: 0.05, bossend: 0.3, rest: 1, stop: 1 }, DIM = { find: 0.75, deal: 0.75 };
const LIVE = ['play', ...Object.keys(SLOW)];
function show(name) { screen = name; log('screen', { screen: name }); el.hud.hidden = !LIVE.includes(name); el.hud.classList.toggle('quiet', name !== 'play'); el.ui.innerHTML = ''; el.hint.hidden = true; el.hand.hidden = true; if (!LIVE.includes(name)) el.toast.hidden = true; if (gfx && gfx.gun) { gfx.gun.visible = ['play', 'pause', 'book', 'find', 'deal'].includes(name); gfx.gun.bench = false; } }
const add = (html, acts) => { el.ui.insertAdjacentHTML('beforeend', html); const born = performance.now(); el.ui.querySelectorAll('[data-a]').forEach((b) => { if (!b.onclick) b.onclick = () => { if (performance.now() - born < 180) return; SND.init(); SND.ui('tap'); acts[b.dataset.a](b.dataset.v, b); }; }); };
let later = []; const after = (sec, f) => { later.push({ t: clock + sec, f }); }, sure = (b, f) => { if (b.dataset.sure) return f(); b.dataset.sure = 1; b.textContent = L.sure; };
const shake = (b) => { if (b && b.animate) b.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 220 }); };
function toast(a, b, sec, big) { el.toast.hidden = false; el.toast.className = 'layer' + (big ? ' title' : ''); el.toast.children[0].textContent = a; el.toast.children[1].textContent = b || ''; el.toast.until = clock + sec; if (el.toast.animate) el.toast.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
function hint(t, sec, key, swipe) { if (key && save.tips[key]) return; if (key) { save.tips[key] = 1; store(); } el.hint.hidden = false; el.hint.children[1].textContent = t; el.hint.children[0].style.display = swipe ? '' : 'none'; el.hint.until = clock + sec; }
const paintHouse = () => { const c = HCOL[save.house || 'dragon']; el.stage.style.setProperty('--h1', c[0]); el.stage.style.setProperty('--h2', c[1]); if (gfx) { const at = W && W.room, k = at && !save.passed ? 0.5 : 1; gfx.cozy = save.passed || 0; gfx.U.uHouse.value.set(...hex3(c[0])).multiplyScalar(k); gfx.U.uHouseB.value.set(...hex3(c[1])).multiplyScalar(k); gfx.U.uEmb.value = W && W.room ? HOUSE_ORDER.indexOf(save.house || 'dragon') : -1; if (gfx.gun) { gfx.gun.setHouse(save.house || 'dragon'); const w = { wand: null, robe: null, hat: null, book: null, amul: null, bag: null, ...((run && !(W && W.room) && run.meta.wear) || save.wear || {}) }; if (gfx.gun.setGear) gfx.gun.setGear(w); else gfx.gun.setWand(1); } } };


// Гостиная на сцене: камера, огонь, ткани дома. Экраны поверх неё — src/home.js
function room() {
  if (!gfx || (W && W.room)) return; gfx.reset(); W = createPlace(createRun(77, metaOf(save))); W.room = true; W.mode = 'stop'; W.props = []; W.base = 0; W.P = PLACES.home; gfx.use('home'); gfx.loadPlace(homePlace()).catch(() => {}); paintHouse(); gfx.gun.visible = false; gfx.fade = 1; gfx.white = 0; gfx.whiteHold = false; gfx.low = 0;
}
// ---------- Поход ----------
// Снимок — вход в место, привал, дверь, смерть босса. Посреди участка в снимок его начала кладётся только «карман»: метры и искры не считаются дважды
const snap = () => { save.run = JSON.parse(JSON.stringify(run)); store(); }, snapFind = () => { keep(save, run); if (W.mode === 'stop' || run.after || !save.run) return snap(); Object.assign(save.run, pocket(run)); store(); };
// start(зерно, место): место 0…3, пройденные открыты навсегда
function start(seed, from = 0) { run = createRun(seed || ((Date.now() ^ (save.runs * 2654435761)) >>> 0), metaOf(save, +from || 0)); log('run', { seed: run.seed, house: save.house }); travel(placeOf(run), () => createPlace(run), true); }
function resume() { run = save.run; log('resume', { at: run.at, n: run.n }); travel(placeOf(run), () => createPlace(run), false); }
// Ядро строит место по его настоящим полу, ловушкам и стенам, поэтому сперва место загружается целиком. Обычно оно уже в памяти
let trip = 0; const homePlace = () => (save.run ? placeOf(save.run) : PLACE_ORDER[clampU(save.from | 0, 0, Math.min(save.passed | 0, UI_CFG.PLACES - 1)) % 3]);
function travel(id, make, title) {
  const k = ++trip, old = W && !W.room ? W.place : null, away = () => { for (const q of [...gfx.loaded]) if (q !== id && q !== 'home' && gfx.loaded.size > 2) gfx.use(id).then(() => gfx.drop(q)); }; const in_ = () => { enter(make(), title); if (W.mode === 'stop') { W.safe = 1; rest(); } away(); }; if (gfx.loaded.has(id)) return in_();
  // не загрузилось — решает игрок: повторить или домой. Сам поход не кончается и сохранённый не трогается
  const card = (h, p, again) => { if (k !== trip || screen !== 'trip') return; el.ui.innerHTML = ''; el.toast.until = 0; add(`<div id="pausev" class="screen"><div class="grow"></div><div class="scroll"><h2>${h}</h2><p>${p}</p>${again ? `<button class="big" data-a="a">${L.again}</button>` : ''}<div class="two"><button class="flat" data-a="h">${L.quit}</button></div></div><div class="grow"></div></div>`, { a: () => travel(id, make, title), h: () => { trip++; if (old) { snap(); gfx.reset(); W = null; } home(); } }); };
  show('trip'); gfx.fade = 1; toast(L[id][0], '', 99, true); after(15, () => card(L.slowWay, L.lostWayP, false)); gfx.loadPlace(id).then(() => { if (k === trip) in_(); }, () => card(L.lostWay, L.lostWayP, true));
}
function enter(w, title) {                    // место начинается из темноты или из белой мглы
  gfx.use(w.place); gfx.fling.unit = L.m; gfx.year = w.lap; W = w; W.shapes = gfx.shapes; gfx.reset(); evq.length = 0; later = []; acc = 0; gfx.doorsTo(run.leg - (run.atDoor ? 1 : 0)); gfx.fade = gfx.white > 0.5 ? 0 : 1; gfx.whiteHold = false; Object.assign(cam_, { w: 0, look: 0, dead: 0, fall: 0, foe: null, lean: 0, y: 0, vy: 0, px: 0, vp: 0, r: 0, vr: 0, first: true, eye: null, ey: 0, ep: 0 }); gfx.killer = 0; snap(); show('play'); hudAll(); paintHouse();
  toast(L[W.place][0], L.course[Math.min(6, W.lap - 1)], 2.4, true); if (run.picks > 0) after(1.6, openBook);
}
function openBook() { if (screen !== 'play' || !run.picks || W.done || W.sign) return; setHold(W, false); book(); }
function closeBook() { W.safe = Math.max(W.safe, 0.9); if (W.mode === 'stop' && W.stop) return rest(); show('play'); hudAll(); if (pid !== null) setHold(W, true); }
// Привал: взгляд уходит к камину, сова отдаёт посылку, потом герой поворачивается к дверям и выбирает прицелом
function rest() {
  const S = W.stop; snap(); if (!S) { show('play'); return hudAll(); } if (!S.seen) { S.seen = true; show('rest'); return after(0.6, () => { if (screen === 'rest') restCard(S, rest); }); }
  if (W.card) return found(rest); if (run.picks > 0) { show('stop'); return after(0.3, () => { if (screen === 'stop') book(); }); } doorsOn();
}
// Вещь сразу твоя: в сохранении она раньше, чем сыграет сцена
function found(next) { const c = W.card; setHold(W, false); snapFind(); find(c, (on) => { closeFind(W, on); snapFind(); paintHouse(); W.safe = Math.max(W.safe, 0.9); if (W.card) return found(next); next(); }); }
const back = () => { show('play'); hudAll(); };
function doorsOn() { show('play'); hudAll(); const S = W.stop; if (!S || !S.doors) return; W.aim.yaw = S.doors.reduce((a, d) => a + d.yaw, 0) / S.doors.length; W.aim.pitch = 0.05; el.tags.innerHTML = S.doors.map((d) => `<div class="tag">${doorTag(d)}</div>`).join(''); el.tags.hidden = false; log('doors', { n: S.doors.length }); }
function doorTags() {                       // таблички под знаками идут за дверьми, выбранная горит
  const S = W.stop, on = W.mode === 'stop' && S && S.doors && screen === 'play'; if (!on || S.open !== undefined) { if (!el.tags.hidden) { el.tags.hidden = true; gfx.fling.signs(null); } return; }
  const D = W.P.mark && W.P.mark.doors; if (!D) return; gfx.fling.signs(S.doors.map((d) => ({ sign: d.sign, at: D[d.door].sign })), S.aim === undefined ? -1 : S.aim);
  S.doors.forEach((d, i) => { const q = D[d.door], p = project(q.x, floorAt(W.P, q.s) + q.h * 0.42, -q.s), t = el.tags.children[i]; if (!t) return; const hw = (t.wd || (t.wd = t.firstElementChild ? t.firstElementChild.offsetWidth : 90)) / 2 + 7; t.style.transform = `translate(${clampU(p[0], hw, el.stage.clientWidth - hw).toFixed(1)}px,${p[1].toFixed(1)}px)`; t.classList.toggle('on', i === S.aim); });
}
// Следующее место грузится, пока герой греется на втором привале, прошлое выгружается уже за белой мглой
const nextId = () => (run.n + 1 < UI_CFG.PLACES ? PLACE_ORDER[(run.n + 1) % 3] : null), onStage = () => gfx.place && gfx.place.id === (W.room ? 'home' : W.place);
const tally = (win) => ({ win, m: Math.floor(run.dist), kills: run.kills, t: Math.round(run.time), sparks: Math.round(run.sparks), n: run.n, best: run.best, found: run.found });
function placeDone() { setHold(W, false); const more = nextId(), sum = { ...tally(true), place: W.place, next: more }; if (!more) return finish(true); show('bossend'); if (typeof bossEnd === 'function') bossEnd(sum, () => finish(true), more ? () => { travel(more, () => nextPlace(run), true); } : null); else finish(true); }
function finish(win) {
  const kills = run.kills, t = Math.round(run.time), b = bank(save, run); store(); log('runEnd', { win, m: b.m, sparks: b.sparks, points: b.points, kills, t }); over({ ...b, win, kills, t });
}
const soundSet = () => { try { SND.set({ music: save.music !== false, sound: save.sound !== false, mute: !!save.mute }); } catch (e) { SND.muted = !!save.mute; } };
function pause() {
  if (screen !== 'play' || W.done) return; setHold(W, false); show('pause'); add(`<div id="pausev" class="screen"><div class="grow"></div><div class="scroll"><h2>${L.pause}</h2><p>${L.course[Math.min(6, W.lap - 1)]}. ${Math.floor(run.dist)} ${L.m}</p><div class="got">${[...new Set(run.order)].map((k) => `<span>${pic(cpic(k))}${has(run, k) > 1 ? `<u>${has(run, k)}</u>` : ''}</span>`).join('')}</div><button class="big" data-a="c">${L.res}</button><div class="two"><button class="flat" data-a="s">${L.sound}: ${save.mute ? L.off : L.on}</button><button class="flat" data-a="w">${L.sway}: ${save.sway ? L.on : L.off}</button></div><div class="two"><button class="flat" data-a="h">${L.quit}</button><button class="flat" data-a="g">${L.giveUp}</button></div></div><div class="grow"></div></div>`, { c: () => show('play'), h: () => { gfx.reset(); W = null; home(); }, g: (v, b) => sure(b, () => { run.over = 'lose'; finish(false); }), s: () => { save.mute = !save.mute; SND.set(save.mute); store(); show('play'); pause(); }, w: () => { save.sway = !save.sway; store(); show('play'); pause(); } });
}
$('#pause').onclick = () => { SND.init(); SND.ui('tap'); pause(); };

// ---------- Интерфейс боя ----------
const put = (k, v, f) => { if (HUD[k] !== v) { HUD[k] = v; f(v); } }; let ghost = 1;
// Три направления взмаха: слово живёт в своём, пустое — только стрелка. В середине зверь дома и сколько ему осталось
const WAYS = ['up', 'side', 'down'], wordAt = (d) => { const w = run.forms ? run.forms[d] : null; return w ? { id: w, r: has(run, w) || 1 } : null; };
function hudAll() {
  for (const k in HUD) delete HUD[k]; ghost = run.hp / run.maxHp; const ws = WAYS.map(wordAt), any = ws.some(Boolean);
  el.belt.innerHTML = `<svg viewBox="0 0 136 136">${any ? (ws[0] ? '' : '<path d="M68 34V14M61 21l7-7 7 7"/>') + (ws[1] ? '<path d="M38 68H18M25 61l-7 7 7 7"/>' : '<path d="M38 68H18M25 61l-7 7 7 7M98 68h20M111 61l7 7-7 7"/>') + (ws[2] ? '' : '<path d="M68 102v20M61 115l7 7 7-7"/>') : ''}</svg><span class="g">${pic('house_' + save.house)}</span>` + ws.map((w, i) => (w ? `<span class="w ${WAYS[i]}" style="--c:${WCOL[w.id]}">${pic('w_' + w.id)}${w.r > 1 ? `<u>${w.r}</u>` : ''}</span>` : '')).join('');
}
function hud(dt) {
  put('m', Math.floor(run.dist), (v) => { el.dist.textContent = `${v} ${L.m}`; }); const z = gfx.zone && L.zone[gfx.zone.name]; put('z', z || L[W.place][0], (v) => { el.zone.textContent = v; });
  const h = clampU(run.hp / run.maxHp, 0, 1); ghost = h > ghost ? h : Math.max(h, ghost - dt * 0.35); put('hp', h.toFixed(3), (v) => { el.hpI.style.transform = `scaleX(${v})`; el.hp.classList.toggle('low', h < 0.3); }); put('hg', ghost.toFixed(2), (v) => { el.hpG.style.transform = `scaleX(${v})`; }); put('hn', Math.ceil(run.hp), (v) => { el.hpN.textContent = v; }); put('sh', !!W.shield, (v) => el.hp.classList.toggle('shield', v));
  put('xp', clampU(run.xp / xpNeed(run), 0, 1).toFixed(2), (v) => { el.xp.style.transform = `scaleX(${v})`; }); put('lv', run.lvl + 1, (v) => { el.lv.textContent = v; }); put('c', Math.floor(run.sparks), (v) => { el.cash.textContent = v; });
  put('ws', WAYS.map((d) => { const w = wordAt(d); return w ? w.id + w.r : ''; }).join(), (v) => { hudAll(); HUD.ws = v; }); const g = W.beast ? 0 : run.guard; put('g', Math.round(g * 50), (v) => { const c = $('#belt .g'); c.style.setProperty('--p', v / 50); c.classList.toggle('full', v >= 50); });
  el.cross.classList.toggle('low', W.ammo <= W.gun.mag * 0.25); beads(W.reload > 0 ? 0 : W.ammo, W.gun.mag); put('f', W.free > 0, (v) => { el.free.hidden = !v; }); const b = W.boss && W.boss.state !== 'dead' && W.boss.state !== 'entry' ? W.boss : null; put('b', !!b, (v) => { el.boss.hidden = !v; if (v) el.boss.children[0].textContent = L.boss[b.type]; }); if (b) put('bh', (Math.max(0, b.hp / b.hp0)).toFixed(3), (v) => { $('#boss i').style.transform = `scaleX(${v})`; });
}
const tmpV = () => new THREE.Vector3(), project = (x, y, z) => { const v = tmpV().set(x, y, z).project(gfx.cam); return [(v.x * 0.5 + 0.5) * el.stage.clientWidth, (0.5 - v.y * 0.5) * el.stage.clientHeight, v.z]; };
// Заряд — бусины вокруг прицела: гаснут по одной
const BEADS = 26; let bk = ''; function beads(n, mag) { const k = n + '|' + mag; if (k === bk) return; bk = k; const m = Math.min(mag, BEADS), on = Math.ceil(n / mag * m); el.am.setAttribute('pathLength', m); el.am.setAttribute('stroke-dasharray', on ? '0.01 0.99 '.repeat(on) + `0 ${m * 2}` : `0 ${m * 2}`); }
let hmT = 0, hmK = false, cx_ = 0, cy_ = 0;
// Бьют из-за края кадра: дуга со стрелкой на кромке с той стороны. Алая, к удару белеет
const edK = [0, 0]; function edges(dt) {
  const half = Math.atan(Math.tan(gfx.view.fov * Math.PI / 360) * gfx.cam.aspect), c = gfx.cam.position, H = [null, null], see = (x, y, s, left, r) => { const a = Math.atan2(x - c.x, Math.max(0.05, s + c.z)) - gfx.view.yaw; if (Math.abs(a) < half - r) return; const i = a < 0 ? 0 : 1; if (!H[i] || left < H[i].left) H[i] = { left, y: s + c.z > 0.6 ? project(x, y, -s)[1] : 0 }; };
  if (!W.sign && !W.done && W.mode !== 'stop') { for (const z of W.z) if (z.state === 'strike' && !z.did) { const left = (z.wT || z.d.wind) - z.st; if (left < UI_CFG.EDGE_T) see(z.x, z.fy + z.y + z.d.h * 0.6, z.s, left, 0.03); } for (const j of W.junk) if (!j.dead && !j.back && j.T - j.t < UI_CFG.EDGE_T * 1.3) see(j.x, j.y, j.s, j.T - j.t, 0); }
  for (let i = 0; i < 2; i++) { const q = H[i], e = el.edge[i]; edK[i] = q ? Math.min(1, edK[i] + dt * 12) : Math.max(0, edK[i] - dt * 7); put('ed' + i, Math.round(edK[i] * 20), (v) => { e.style.opacity = v / 20; }); if (!q) continue; const w = clampU((0.5 - q.left / UI_CFG.EDGE_T) * 2, 0, 1); put('ey' + i, Math.round(clampU(q.y || el.stage.clientHeight * 0.46, 190, el.stage.clientHeight - 230)), (v) => { e.style.top = v + 'px'; }); put('ew' + i, Math.round(w * 12), (v) => { e.style.setProperty('--w', (v / 12).toFixed(2)); }); put('eg' + i, q.left < CFG.PARRY, (v) => e.classList.toggle('now', v)); }
}
function crosshair(dt) {
  const d = aimDir(W.aim.yaw, W.aim.pitch), c = gfx.cam.position, V_ = W.mode === 'stop' && cam_.door > 0.3 && cam_.dv, m = V_ ? (V_.d - V_.back) / d[2] : 30, p = V_ ? project(pathX(W.P, W.base) + d[0] * m, W.fy + CFG.EYE + d[1] * m, -W.base - d[2] * m) : project(c.x + d[0] * 30, c.y + d[1] * 30, c.z - d[2] * 30); cx_ = p[0]; cy_ = p[1]; el.cross.style.opacity = W.sign || W.done ? 0 : 1; el.cross.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`; const sp = 1 + W.kick * 0.42 + Math.min(0.35, W.v * 0.10); el.ticks.style.transform = `scale(${sp.toFixed(3)})`; el.cross.classList.toggle('on', !!W.target && W.target.a < 0.035);
  const u = W.reload > 0 ? (1 - W.reload / W.reloadT) * 100 : 0; el.rl.setAttribute('stroke-dasharray', `${u.toFixed(1)} 200`); hmT = Math.max(0, hmT - dt); el.hm.setAttribute('class', 'hm' + (hmT > 0 ? hmK ? ' kill' : ' hit' : ''));
  // огни взмахов дугой под прицелом; стрелка — куда швырнуть, чтобы убило; кольцо сходится к моменту удара
  const n = W.flickMax || 0, f = W.flicks || 0; put('fm', n, (v) => { el.fl.innerHTML = Array.from({ length: v }, (_, i) => { const a = (90 - (i - (v - 1) / 2) * 24) * Math.PI / 180, x = (60 + 38 * Math.cos(a)).toFixed(1), y = (60 + 38 * Math.sin(a)).toFixed(1); return `<circle cx="${x}" cy="${y}" r="4.6"/><circle class="on" cx="${x}" cy="${y}" r="4.2"/>`; }).join(''); }); for (let i = 0; i < n; i++) put('f' + i, Math.round(clampU(f - i, 0, 1) * 24), (v) => { const c = el.fl.children[i * 2 + 1]; c.style.transform = `scale(${(v / 24).toFixed(2)})`; c.style.opacity = v >= 24 ? 1 : 0.55; c.classList.toggle('full', v >= 24); });
  const D = W.danger; put('dg', !!D, (v) => { el.dg.classList.toggle('on', v); }); if (D) put('da', Math.round(Math.atan2(-D.dy, D.dx) * 57.3 / 4) * 4, (v) => { el.dg.setAttribute('transform', `rotate(${v} 60 60)`); });
  const at = gfx.fling && gfx.fling.at, ap = at ? project(at.x, at.y, at.z) : null, aw = el.stage.clientWidth, ah = el.stage.clientHeight; if (ap && ap[2] < 1) { el.inc.setAttribute('cx', (60 + clampU(ap[0], 26, aw - 26) - cx_).toFixed(1)); el.inc.setAttribute('cy', (60 + clampU(ap[1], 110, ah - 60) - cy_).toFixed(1)); } else if (W.parry) { el.inc.setAttribute('cx', 60); el.inc.setAttribute('cy', 60); }
  const I = W.parry, left = I ? Math.max(0, I.T - I.t) : 9, gold = left < CFG.PARRY; el.inc.style.opacity = I && left < 1.1 ? (gold ? 1 : 0.35 + 0.5 * (1 - left / 1.1)).toFixed(2) : 0; if (I) { el.inc.setAttribute('r', (20 + 62 * clampU(left / 1.1, 0, 1)).toFixed(1)); el.inc.setAttribute('stroke-width', gold ? 6 : 3); el.inc.classList.toggle('gold', gold); } put('gold', !!I && gold, (v) => { if (v) { buzz(14); SND.ui('ready'); } });
  edges(dt);
  // рука-подсказка ведёт по знаку, пока он незнакомый
  if (W.lesson && !W.sign) return teach(W.lesson); el.trail.style.opacity = 0;
  const S = W.sign; el.hand.hidden = !S || !!save.tips.sign2 || S.i > 14 || W.hold && S.i > 1; if (S && !el.hand.hidden) { const u2 = (clock * 0.42) % 1, m = u2 * (S.pts.length - 1), i = Math.floor(m), a = S.pts[i], b = S.pts[Math.min(S.pts.length - 1, i + 1)], q = gfx.signNdc(mixU(a[0], b[0], m - i), mixU(a[1], b[1], m - i)); el.hand.style.transform = `translate(${((q[0] * 0.5 + 0.5) * el.stage.clientWidth).toFixed(1)}px,${((0.5 - q[1] * 0.5) * el.stage.clientHeight).toFixed(1)}px)`; el.hand.style.opacity = Math.min(1, Math.sin(u2 * Math.PI) * 3); }
}
// Урок без слов: светящаяся рука ведёт прицел к цели, потом тянет её куда надо и отпускает. release — держит палец и отрывает его, когда кольцо стало золотым
function teach(q) {
  const u = (performance.now() / 1500) % 1, z = W.z.find((o) => o.id === q.id); if (!z) { el.hand.hidden = true; el.trail.style.opacity = 0; return; } const p = project(z.x, z.fy + z.y + z.d.h * 0.55, -z.s), step = q.step, press = step === 'release' || step === 'hold'; let a = p, dx = 0, dy = 0, len = 118, m = 0, o = 1, k = 1;
  if (!press && z.s - W.base > 12) { el.hand.hidden = true; el.trail.style.opacity = 0; return; }   // далеко — просто стреляй
  if (press) { const I = W.parry, left = I ? I.T - I.t : 9; a = [el.stage.clientWidth * 0.5, el.stage.clientHeight * 0.66]; k = step === 'hold' ? 1 : left < CFG.PARRY ? 1.4 : 1; o = step === 'release' && left < CFG.PARRY ? 0.45 + 0.4 * Math.sin(performance.now() / 45) : 1; }
  else { if (!q.aim) { a = [cx_, cy_]; dx = p[0] - cx_; dy = cy_ - p[1]; len = Math.min(170, Math.hypot(dx, dy)); const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; } else if (step === 'side') { const d = W.danger || dangerOf(W, z, 9); dx = d ? Math.sign(d.dx) || 1 : z.x < W.px ? -1 : 1; } else dy = step === 'up' ? 1 : -1;
    if (q.aim) a = [p[0], p[1] + 34];   // рука тянет из-под цели и лица не закрывает
    m = u < 0.28 ? 0 : u < 0.62 ? 1 - Math.pow(1 - (u - 0.28) / 0.34, 3) : 1; o = u < 0.10 ? u / 0.10 : u > 0.72 ? Math.max(0, 1 - (u - 0.72) / 0.18) : 1; k = u < 0.12 ? 1.35 - 0.35 * u / 0.12 : u > 0.62 && q.aim ? 1 + 0.3 * Math.min(1, (u - 0.62) / 0.12) : 1; }
  const x = clampU(a[0], 60, el.stage.clientWidth - 60) + dx * len * m, y = a[1] - dy * len * m; el.hand.hidden = false; el.hand.style.opacity = o.toFixed(2); el.hand.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${k.toFixed(2)})`;
  el.trail.style.opacity = m > 0 ? (o * 0.9).toFixed(2) : 0; el.trail.style.width = (len * m).toFixed(0) + 'px'; el.trail.style.transform = `rotate(${(Math.atan2(dy, -dx) * 57.3).toFixed(1)}deg)`;
}
// Единственная надпись в бою: одна строка у прицела
function say(text, col) { if (W.sign || !text) return; const w = el.word, W0 = el.stage.clientWidth; w.textContent = text; w.style.color = col || ''; w.hidden = false; const h = Math.min(W0 / 2, 24 + w.offsetWidth / 2); w.style.left = clampU(cx_, h, W0 - h) + 'px'; w.style.top = clampU(cy_ - 84, 150, el.stage.clientHeight - 240) + 'px'; if (w.animate) { w.getAnimations().forEach((a) => a.cancel()); w.animate([{ opacity: 0, transform: 'translate(-50%,-30%) scale(.7)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1.14)', offset: 0.14 }, { opacity: 1, transform: 'translate(-50%,-54%) scale(1)', offset: 0.6 }, { opacity: 0, transform: 'translate(-50%,-90%) scale(1)' }], { duration: 1000, easing: 'ease-out' }).onfinish = () => { w.hidden = true; }; } }
let hurtBy = 0;
function feel(ev) {                         // отклик интерфейса и игры на события ядра
  const slow = (k, ms) => { scale = k; until = performance.now() + ms; };
  for (const e of ev) {
    if (e.k === 'fling') { cam_.eye = { b: W.z.find((q) => q.id === e.id) || W.props.find((q) => q.id === e.pid) || null, t: 0 }; buzz(18); slow(0.06, 45); cam_.vp += e.dy * 0.30; cam_.vy += e.dy * 0.10; cam_.vr += (e.dx || 0) * 0.55; const c = 'shot-' + (Math.abs(e.dx) > Math.abs(e.dy) * 1.2 ? 'side' : e.dy > 0 ? 'up' : 'down'); el.belt.className = ''; void el.belt.offsetWidth; el.belt.className = c; log('fling', { form: e.form, word: e.word }); }
    else if (e.k === 'slam') { const v = clampU((e.v || 8) / 12, 0.3, 1.5); buzz(Math.round(18 + 30 * v)); slow(0.05, 40 + 22 * v); log('slam', { into: e.into, v: Math.round(e.v || 0) }); }
    else if (e.k === 'strike') { buzz([14, 18, 34]); slow(0.05, 60); } else if (e.k === 'parry') { buzz([10, 20, 60]); slow(0.10, 220); log('parry', { id: e.id }); } else if (e.k === 'block') { buzz(26); slow(0.25, 60); } else if (e.k === 'heavy') { buzz([12, 16, 12]); slow(0.10, 40); cam_.vr += (e.dx || 0) * 0.35; cam_.vp += (e.dy || 0) * 0.16; } else if (e.k === 'whiff') { buzz(6); if (e.why === 'empty') { el.fl.classList.remove('no'); void el.fl.getBoundingClientRect(); el.fl.classList.add('no'); } } else if (e.k === 'shield') buzz(7); else if (e.k === 'ward' || e.k === 'dodge') { buzz(24); slow(0.4, 70); } else if (e.k === 'hazfall') { buzz(20); log('haz', { part: e.part }); } else if (e.k === 'style') { if (e.x > 1 && L.style && L.style[e.name]) say(`${L.style[e.name]} ×${e.x}`); }
    if (e.k === 'hit' && !e.blast) hmT = Math.max(hmT, 0.09); else if (e.k === 'kill') { hmT = 0.20; hmK = true; if (e.head) slow(0.35, 55); log('kill', { type: e.type, head: e.head, word: e.word }); if (FOES[e.type].boss) slow(0.22, 1500); }
    else if (e.k === 'shot') { if (hmT < 0.05) hmK = false; } else if (e.k === 'word' && !e.again) log('word', { id: e.id }); else if (e.k === 'level') { buzz(25); SND.ui('level'); }
    else if (e.k === 'hurt') { hurtBy = e.id; buzz([40, 30, 70]); slow(0.3, 150); log('hurt', { hp: Math.round(e.hp) }); el.hp.classList.remove('hit'); void el.hp.offsetWidth; el.hp.classList.add('hit'); } else if (e.k === 'boom') { buzz(e.r > 3 ? 45 : 20); if (e.r > 3) slow(0.4, 70); }
    else if (e.k === 'sign') { el.word.hidden = true; log('sign', { kind: e.kind, why: e.why }); if (e.why === 'guard') buzz([15, 40, 15]); } else if (e.k === 'signed') { el.hint.hidden = true; if (e.full) { save.tips.sign2 = (save.tips.sign2 || 0) + 1; store(); buzz([20, 30, 60]); } log('signed', { full: e.full, why: e.why }); } else if (e.k === 'guard' && !e.again) slow(0.55, 260);
    else if (e.k === 'helmet') buzz(15);
    else if (e.k === 'boss') { toast(L.boss[e.type], '', 2.2, true); log('boss', { type: e.type }); } else if (e.k === 'bossdown') { snap(); log('bossdown', {}); } else if (e.k === 'cheat') toast(L.cheat, '', 1.2); else if (e.k === 'revive') toast(L.revive, '', 1.6); else if (e.k === 'rage') buzz([20, 60, 20]);
    else if (e.k === 'webbed') { buzz([20, 30, 20]); cam_.vr += 0.5; cam_.vp -= 0.2; } else if (e.k === 'doorpick') { if (e.i >= 0) buzz(5); }
    else if (e.k === 'halt') { cam_.vy -= 0.20; cam_.vp -= 0.16; } else if (e.k === 'go') { cam_.vy -= 0.10; cam_.vp -= 0.10; } else if (e.k === 'step') { cam_.vy -= 0.035 + 0.040 * e.v; } else if (e.k === 'door') { if (!W.deal) snap(); } else if (e.k === 'dealt') snap(); else if (e.k === 'stop') { log('stop', { i: e.i, heal: Math.round(e.heal || 0), gifts: e.gifts }); setHold(W, false); if (e.i > 0 && nextId()) gfx.loadPlace(nextId()).catch(() => {}); rest(); }
    else if (e.k === 'learned') { save.tips['l_' + e.kind] = 1; store(); el.hand.hidden = true; el.trail.style.opacity = 0; } else if (e.k === 'junkback') { buzz([10, 20, 40]); slow(0.12, 90); } else if (e.k === 'duel') { buzz([20, 40, 20]); log('duel', {}); } else if (e.k === 'duelend') { buzz(e.win ? [30, 40, 90] : [60, 40, 60]); slow(0.2, e.win ? 420 : 160); log('duelend', { win: e.win }); } else if (e.k === 'find') log('found', { id: e.id, from: e.src }); else if (e.k === 'dealt') log('dealt', { kind: e.kind, yes: e.yes });
    else if (e.k === 'record') { buzz([12, 30, 12, 30, 40]); log('record', { m: e.m }); if (el.dist.animate) el.dist.animate([{ transform: 'scale(1.35)', color: '#dfe9ff' }, { transform: 'scale(1)' }], { duration: 700, easing: 'ease-out' }); } else if (e.k === 'ten') { if (el.dist.animate) el.dist.animate([{ transform: 'scale(1.18)', color: '#ffd98c' }, { transform: 'scale(1)' }], { duration: 320 }); } else if (e.k === 'lose') { const shot = W.junk.filter((j) => !j.back).sort((a, b) => b.t / b.T - a.t / a.T)[0], id = hurtBy || (shot && shot.own); hurtBy = 0; cam_.foe = W.z.find((z) => z.id === id && z.state !== 'dead') || W.z.find((z) => z.type === run.killer.kind && z.state !== 'dead') || null; gfx.killer = cam_.foe ? cam_.foe.id : 0; gfx.hurt = 0.5; log('lose', {}); }
  }
}
// ---------- Ввод ----------
// Палец уходит в ядро сырьём: жест, прилипание и бросок считает оно. Время — настоящее, даже когда мир замер
let pid = null, pidAt = 0; const touch = (type, e) => { const b = el.stage.getBoundingClientRect(), w = b.width; for (const q of type === 'move' && e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]) { const S = W.sign, i = S && S.i, x0 = W.in.x, y0 = W.in.y; pointer(W, type, (q.clientX - b.left) / w, (q.clientY - b.top) / w, (q.timeStamp || performance.now()) / 1000); if (type === 'move' && gfx) { gfx.fling.moved = performance.now() / 1000; if (S) gfx.signPush(Math.hypot(W.in.x - x0, W.in.y - y0), W.sign !== S || S.i > i); } } };
// Привал: короткое касание по половине с дверью (створка, знак, подпись) открывает её; взмах — ту, на которую наведён, а от середины ту, в чью сторону махнули
let tapAt = null;
function doorUp(e) {
  const S = W.stop, now = (e.timeStamp || performance.now()) / 1000, pts = W.in.pts, f = pts.length ? flickOf(pts, now) : null, t = tapAt, h = W.in.hist.find((q) => q[0] >= W.clk - CFG.GEST_T - 0.07) || W.in.hist[0], yaw = h ? h[1] : W.aim.yaw; pointer(W, 'cancel', 0, 0, now); if (!S || !S.doors || S.open !== undefined || !t) return; const n = S.doors.length; let i = -1;
  if (t.d < 18 && now - t.t < 0.6) { const xs = [...el.tags.children].map((q) => { const b = q.getBoundingClientRect(); return b.x + b.width / 2; }); i = xs.reduce((a, x, k) => (Math.abs(x - e.clientX) < Math.abs(xs[a] - e.clientX) ? k : a), 0); }
  else if (f) { const ord = S.doors.map((d, k) => k).sort((a, b) => S.doors[a].yaw - S.doors[b].yaw), near = S.doors.findIndex((d) => Math.abs(d.yaw - yaw) < 0.09); i = near >= 0 ? near : f.dx < -0.35 ? ord[0] : f.dx > 0.35 ? ord[n - 1] : W.stop.aim >= 0 ? W.stop.aim : ord[n >> 1]; }
  if (i >= 0) openDoor(W, i);
}
const letPid = () => { if (pid === null) return; pid = null; if (W && !W.room) pointer(W, 'cancel', 0, 0, performance.now() / 1000); };
// палец, который молчит дольше 0,4 с, система могла потерять (звонок, шторка): новый его сменяет
el.stage.addEventListener('pointerdown', (e) => { wary = false; SND.init(); if (screen !== 'play' || e.target.closest('button')) return; if (pid !== null) { if (pid !== e.pointerId && performance.now() - pidAt < 400) return; letPid(); } pid = e.pointerId; pidAt = performance.now(); try { el.stage.setPointerCapture(pid); } catch (x) { /* синтетический палец */ } if (!W.done) { tapAt = { x: e.clientX, y: e.clientY, t: (e.timeStamp || performance.now()) / 1000, d: 0 }; touch('down', e); } });
el.stage.addEventListener('pointermove', (e) => { if (e.pointerId === pid) pidAt = performance.now(); if (e.pointerId === pid && screen === 'play' && !W.done) { if (tapAt) { tapAt.d = Math.max(tapAt.d, Math.hypot(e.clientX - tapAt.x, e.clientY - tapAt.y)); } touch('move', e); } });
el.stage.addEventListener('pointerup', (e) => { if (e.pointerId !== pid) return; pid = null; if (W && screen === 'play' && !W.done) { if (W.mode === 'stop') doorUp(e); else touch('up', e); } }); el.stage.addEventListener('pointercancel', (e) => { if (e.pointerId === pid) letPid(); }); addEventListener('contextmenu', (e) => e.preventDefault());
// Safari: палец, поставленный у самого края, начинает «назад» по истории. На pointer-события отмена не влияет
el.stage.addEventListener('touchstart', (e) => { if (!e.cancelable || e.target.closest('button, a, input, select, [data-a]')) return; for (const q of e.changedTouches) if (q.clientX < UI_CFG.BACK || q.clientX > innerWidth - UI_CFG.BACK) return e.preventDefault(); }, { passive: false });
addEventListener('keydown', (e) => { if (e.key === 'Escape') pause(); if (e.key === ' ' && screen === 'play') setHold(W, true); }); addEventListener('keyup', (e) => { if (e.key === ' ' && screen === 'play') setHold(W, false); });
// Игры не видно — она стоит на любом экране: ни шагов, ни отложенных сцен. Вернулись — бой ждёт касания (wary)
let gone = false, wary = false; const leave = () => { gone = wary = true; letPid(); if (W && !W.room) setHold(W, false); pause(); }, come = () => { if (document.hidden) return; gone = false; last = performance.now(); acc = 0; };
document.addEventListener('visibilitychange', () => (document.hidden ? leave() : come())); addEventListener('pagehide', leave); addEventListener('pageshow', come);

// ---------- Походка ----------
// Голова: ниже всего в миг касания, выше всего над опорной ногой; тело уходит на эту ногу. Тронулись, замедлились, встали — толчок пружины
const cam_ = { w: 0, look: 0, dead: 0, lean: 0, y: 0, vy: 0, px: 0, vp: 0, r: 0, vr: 0, v: 0, yaw: 0, pitch: 0, head: 0, s: 0, first: true, eye: null, ey: 0, ep: 0 };
// Откуда видно все двери привала: на сколько отойти, угол и наклон. x — середина между крайними, d — до знаков
function doorView(S) {
  const D = W.P.mark && W.P.mark.doors; if (!D) return null; const q = S.doors.map((d) => D[d.door]), l = Math.min(...q.map((d) => d.x - d.w * 0.62)), r = Math.max(...q.map((d) => d.x + d.w * 0.62)), z = Math.min(...q.map((d) => d.sign[1])), fl = floorAt(W.P, W.base), top = Math.max(...q.map((d) => d.sign[2] + d.sign[3] * 0.75)) - fl - CFG.EYE, a = gfx.cam.aspect, half = (r - l) / 2 / 0.97;
  const d0 = z - W.base, T = (f) => Math.tan(f * Math.PI / 360), need = Math.max(half / (T(74) * a), top / (T(74) * 1.12)), back = clampU(need - d0, 0, 6), d = d0 + back, fov = clampU(Math.atan(Math.max(half / a, top / 1.12) / d) * 360 / Math.PI, 58, 84); return { x: (l + r) / 2, d, back, fov, pitch: Math.atan(top / d) - Math.atan(0.70 * T(fov)) };
}
function walkCam(dt, part) {
  const v = gfx.view, c = cam_, q = (save.sway ? 1 : 0.22) * (calmMo.matches ? 0.35 : 1), k = (r) => 1 - Math.exp(-dt * r), s = W.base - W.v * CFG.DT * (1 - part), ph = W.foot * Math.PI + (W.v > 0 ? part * W.v * CFG.DT / (CFG.STRIDE[0] + CFG.STRIDE[1] * W.v) * Math.PI : 0) - W.v * CFG.DT / (CFG.STRIDE[0] + CFG.STRIDE[1] * W.v) * Math.PI;
  c.w += (Math.min(1, W.v / CFG.V_FREE) - c.w) * k(W.v > c.v ? 5 : 7); const acc_ = dt > 0 ? clampU((W.v - c.v) / dt, -6, 6) : 0; c.v = W.v; c.lean += (acc_ - c.lean) * k(9); const g0 = !run.meta.runs && !run.leg && !run.kills && !run.flung && W.z.find((z) => z.state !== 'dead' && z.s - W.base < 32); c.head += ((g0 ? Math.atan2(g0.x - W.px, g0.s - W.base) : Math.atan2(pathX(W.P, W.base + 7) - W.px, 7)) - c.head) * k(3.2); c.dip = (c.dip || 0) + (Math.atan2(floorAt(W.P, W.base + 7) - W.fy, 7) * 0.55 - (c.dip || 0)) * k(3.2);   // герой смотрит туда, где будет через семь метров: на винтовом спуске — в арку, а не в стену
  if (!W.hold && W.v > 0.2 && W.mode !== 'stop' && (g0 ? g0.s - W.base > 8 : !W.z.some((z) => z.state !== 'dead'))) W.aim.yaw += (c.head - W.aim.yaw) * k(2.2);   // никого рядом и палец поднят — прицел идёт за дорогой, в самом первом походе — за первым привидением
 
  for (let i = 0; i < 2; i++) { const h = dt / 2; c.vy += (-c.y * 150 - c.vy * 15) * h; c.y += c.vy * h; c.vp += (-c.px * 130 - c.vp * 13) * h; c.px += c.vp * h; c.vr += (-c.r * 120 - c.vr * 12) * h; c.r += c.vr * h; }
  const up_ = Math.pow(Math.abs(Math.sin(ph)), 0.85), sd = Math.sin(ph + 0.35), A = (UI_CFG.BOB[0] + UI_CFG.BOB[1] * W.v) * c.w * q, br = Math.sin(clock * 1.35) * 0.0035 * (1 - c.w), stop_ = screen === 'stop' || screen === 'rest' || screen === 'book' && W.mode === 'stop'; c.look += ((stop_ ? 1 : 0) - c.look) * k(stop_ ? 2.6 : 3.4);
  const near_ = 2.3 * c.look * c.look * (3 - 2 * c.look);   // на привале герой подходит к огню: стул уходит за край кадра
  const off = near_ - (c.door && c.dv ? c.dv.back * c.door : 0);
  v.s = s + off + 0.016 * Math.sin(ph * 2) * c.w * q; v.x = pathX(W.P, s + off) + UI_CFG.SWAY * sd * c.w * q; v.fy = floorAt(W.P, s); v.y = v.fy + CFG.EYE + A * (up_ * 2 - 1.15) + c.y * (0.35 + 0.65 * q) + br; v.walk = c.w; v.gait = ph;
  const f = UI_CFG.CAM_FOLLOW, kk = k(11); let ty = W.aim.yaw * f + c.head * UI_CFG.HEAD * (1 - Math.abs(W.aim.yaw) * 0.8), tp = W.aim.pitch * f + 0.020 + c.dip; if (c.look > 0.01) { const r = W.P.mark && W.P.mark.rest && W.P.mark.rest.find((o) => Math.abs(o.s - W.base) < 6), L_ = r ? r.look : [0, W.base + 6, 1.5], e = c.look * c.look * (3 - 2 * c.look); ty = mixU(ty, Math.atan2(L_[0] - v.x, L_[1] - v.s), e * 0.92); tp = mixU(tp, Math.atan2(L_[2] - v.y, Math.hypot(L_[0] - v.x, L_[1] - v.s)) - 0.14, e); if (r && r.owl) { const h = GFX_CFG.FOV * Math.PI / 360, a = Math.atan2(r.owl[0] - v.x, r.owl[1] - v.s), m = UI_CFG.OWL_IN * Math.atan(Math.tan(h) * gfx.cam.aspect), up = Math.atan2(r.owl[2] + 0.72 - v.y, Math.hypot(r.owl[0] - v.x, r.owl[1] - v.s)) - h * 0.80; ty = mixU(ty, clampU(ty, a - m, a + m), e); tp = mixU(tp, Math.max(tp, up), e); } }   // сова с посылкой всегда в кадре
  // у дверей кадр держит их все вместе со знаками: камера отходит назад и раскрывает угол, сколько нужно экрану; прицел ходит по кадру
  const S = W.stop, at = W.mode === 'stop' && S && S.doors && screen === 'play' && S.seen, DV = S && S.doors ? doorView(S) : null; c.door = (c.door || 0) + ((at ? 1 : 0) - (c.door || 0)) * k(5); if (c.door < 0.002) c.door = 0; if (DV) c.dv = DV; const V_ = c.door && c.dv; if (V_) { ty = mixU(ty, Math.atan2(V_.x - v.x, V_.d) + W.aim.yaw * 0.03, c.door); tp = mixU(tp, V_.pitch + W.aim.pitch * 0.04, c.door); }
  // взгляд провожает брошенного: удар о стену должен быть виден. Прицел при этом стоит на месте
  let ey = 0, ep = 0; const E = c.eye, b = E && E.b; if (E && (E.t += dt) > 1.1) c.eye = null; else if (b && (b.state === 'fly' || E.t < 0.45 || b.state === 'dead' && E.t < 0.8)) { const u = b.state === 'fly' ? UI_CFG.EYE_LEAD : 0; ey = clampU((Math.atan2(b.x + (b.vx || 0) * u - v.x, Math.max(1.2, b.s + (b.vs || 0) * u - s)) - ty) * 0.8, -UI_CFG.EYE_MAX, UI_CFG.EYE_MAX); ep = clampU(Math.atan2((b.d ? b.fy + b.y : b.y) + 0.9 - v.y, Math.max(1, b.s - s)) - tp, -0.20, 0.24) * 0.5; } c.ey += (ey - c.ey) * k(ey ? 20 : 4.2); c.ep += (ep - c.ep) * k(ep ? 9 : 3.6); ty += c.ey; tp += c.ep;
  // прицел не прижимается к кромке кадра, куда бы ни вёл путь и ни летело тело
  const free = 1 - Math.max(c.look, c.door), lim = UI_CFG.AIM_EDGE * Math.atan(Math.tan(GFX_CFG.FOV * Math.PI / 360) * gfx.cam.aspect); if (W.mode !== 'stop' && free > 0.5) ty = clampU(ty, W.aim.yaw - lim, W.aim.yaw + lim);
  const F_ = W.done === 'lose' && c.foe, kl = F_ ? k(15) : kk; if (W.done === 'lose') { c.fall = (c.fall || 0) + dt; if (F_) { ty = Math.atan2(F_.x - v.x, F_.s - v.s); tp = Math.atan2(F_.fy + F_.y + F_.d.h * 0.62 - v.y, Math.max(1, F_.s - v.s)); } } else c.fall = 0;
  if (c.first) { c.yaw = ty; c.pitch = tp; c.first = false; } c.yaw += (ty - c.yaw) * kl; c.pitch += (tp - c.pitch) * kl; v.yaw = c.yaw + 0.0045 * Math.sin(ph + 0.9) * c.w * q; v.pitch = c.pitch - 0.0055 * (1 - up_) * c.w * q + c.px * (0.35 + 0.65 * q) - c.lean * 0.0035 * q; v.roll = -UI_CFG.ROLL * sd * c.w * q + c.r * 0.6 * (0.35 + 0.65 * q); v.fov = GFX_CFG.FOV + 2.4 * stepU(0.8, 2, W.v) * q + (V_ ? (V_.fov - GFX_CFG.FOV) * c.door : 0) - (F_ ? 9 * stepU(0, UI_CFG.LOSE_LOOK, c.fall) : 0);
  if (W.done === 'lose') { if (c.fall > UI_CFG.LOSE_LOOK || !c.foe) c.dead = Math.min(1, c.dead + dt * 0.8); const d = c.dead * c.dead; v.y -= d * 1.05; v.roll += d * 0.42; v.pitch += d * 0.16; gfx.fade = Math.max(gfx.fade, stepU(0.75, 1, c.dead)); }
  if (W.open) { const u = stepU(W.P.exit - 7, W.P.exit - 0.4, W.base); if (u > 0) { gfx.white = Math.max(gfx.white, u); gfx.whiteHold = true; } }
}
function roomCam() { const v = gfx.view, K = PLACES.home.mark.cam, [x, s, y] = K.pos, L_ = K.look, a = Math.sin(clock * 0.21), b = Math.sin(clock * 0.17 + 1); v.fy = 0; v.x = x + a * 0.03; v.s = s + b * 0.02; v.y = y + Math.sin(clock * 0.9) * 0.004; v.yaw = Math.atan2(L_[0] - v.x, L_[1] - v.s); v.pitch = Math.atan2(L_[2] - v.y, Math.hypot(L_[0] - v.x, L_[1] - v.s)); v.roll = 0; v.walk = 0; v.fov = K.fov; }

// ---------- Цикл ----------
function advance(dt) {                      // dt — игровые секунды
  clock += dt; if (later.length) { const go = later.filter((q) => clock >= q.t); if (go.length) { later = later.filter((q) => clock < q.t); for (const q of go) q.f(); } } if (wary && screen === 'play') { wary = false; pause(); } if (!W || !gfx) return;
  if (W.room) return roomCam(); if (!onStage()) return;
  if (screen === 'play') {
    acc += dt; let n = 0; while (acc >= CFG.DT && n++ < 12) { acc -= CFG.DT; if (auto) auto(W); step(W); if (W.ev.length) { evq.push(...W.ev); W.ev.length = 0; } if (W.mode === 'stop' && !W.sign) break; } if (n >= 12) acc = 0; walkCam(dt, clampU(acc / CFG.DT, 0, 1));
    gfx.low = clampU(gfx.low + (run.hp < run.maxHp * 0.3 && !W.done ? dt : -dt) * 2, 0, 1);
    if (W.done && W.end === undefined) { W.end = clock + (W.done === 'exit' ? 0.5 : UI_CFG.LOSE_HOLD); } if (W.done && clock > W.end) { return W.done === 'exit' ? placeDone() : finish(false); }
    if ((W.card || W.deal) && !W.done && !W.sign) { W.wait = (W.wait || 0) + dt; if (W.wait > (W.deal ? 0.35 : W.card.from === 'boss' ? 1.6 : 0.4)) { W.wait = 0; if (W.deal) deal(W.deal, (y) => { answerDeal(W, y); hudAll(); if (W.card) found(back); else back(); }); else found(back); } return; }
    if (run.picks > 0 && !W.done && !W.sign && !W.beast && W.mode !== 'stop') { W.wait = (W.wait || 0) + dt; if (W.wait > (run.rareNext === 'boss' ? 1.8 : 0.45)) { W.wait = 0; openBook(); } }
  } else if (SLOW[screen]) walkCam(dt, 0);
}
function draw(dt) {
  if (!gfx || !W) return; const ev = evq.splice(0); if (ev.length && screen === 'play') feel(ev); SND.ev(ev, W); SND.frame(W, dt, screen); if (W.done !== 'lose' && screen !== 'trip' && onStage()) gfx.fade = Math.max(0, gfx.fade - dt * 1.6); gfx.frame(W, SLOW[screen] !== undefined ? dt * SLOW[screen] : W.sign ? dt * 0.12 : dt, ev); gfx.dim = (gfx.dim || 0) + ((DIM[screen] || 0) - (gfx.dim || 0)) * Math.min(1, dt * 7); if (!W.room) doorTags(); if (screen === 'play' && !W.room) { hud(dt); crosshair(dt); }
  if (!el.toast.hidden && clock > el.toast.until) el.toast.hidden = true; if (!el.hint.hidden && clock > el.hint.until) el.hint.hidden = true; if (!el.dev.hidden) { const s = gfx.stats; el.dev.textContent = `${(1000 / (s.ms || 16)).toFixed(0)} к/с  cpu ${s.cpu.toFixed(1)} мс\n${s.calls} вызовов  ${(s.tris / 1000).toFixed(0)}k\nмасштаб ${s.dpr.toFixed(2)}`; }
}
function loop(now) { if (frozen || !gfx) return; if (gone || gfx.lost) { if (gone) { if (gfx.lost) gfx.lost = now; } else if (now - gfx.lost > 5000) FAULT.show('lost'); last = now; return; } const real = Math.min(0.1, (now - last) / 1000); if (real <= 0.001) return; last = now; if (now > until) scale = 1; gfx.adapt(real * 1000); const dt = real * scale; if (screen !== 'pause') advance(dt); draw(dt); }
const raf = (t) => { requestAnimationFrame(raf); loop(t); };   // следующий кадр заказан раньше шага: ошибка в шаге не гасит отрисовку

// ---------- Запуск и хук ----------
window.HOLLOW_SPIRE = {
  state: () => ({ screen, ...(run && { m: +run.dist.toFixed(1), hp: Math.round(run.hp), maxHp: run.maxHp, lvl: run.lvl, xp: +run.xp.toFixed(1), picks: run.picks, sparks: Math.round(run.sparks), points: run.points, guard: +run.guard.toFixed(2), words: run.words, build: run.order, leg: run.leg, n: run.n, seed: run.seed, over: run.over }), ...(W && !W.room && { place: W.place, mode: W.mode, base: +W.base.toFixed(2), v: +W.v.toFixed(2), foot: +W.foot.toFixed(2), sign: W.sign && { kind: W.sign.kind, i: W.sign.i, why: W.sign.why }, beast: !!W.beast, foes: W.z.filter((z) => z.state !== 'dead').map((z) => [z.type, z.state, +z.x.toFixed(1), +(z.s - W.base).toFixed(1), Math.round(z.hp)]), ammo: W.ammo, aim: { ...W.aim }, done: W.done, t: +W.t.toFixed(2) }), stats: gfx && { ...gfx.stats }, save: { house: save.house, sparks: save.sparks, points: save.points, best: save.best, gear: save.gear, less: save.less, runs: save.runs } }),
  // play({ n, s, cards, seed, hp, guard, leg }) — поход с любой точки места с готовой сборкой
  play: (o = {}) => { if (!save.house) { save.house = 'dragon'; } run = createRun(o.seed || 7, { ...metaOf(save, o.n), all: true }); for (const k of o.cards || []) give(run, k); if (o.guard !== undefined) run.guard = o.guard; if (o.n) run.n = o.n; const r = run, id = placeOf(r), go = () => { if (o.s) { r.leg = o.leg !== undefined ? o.leg : PLACES[id].stops.filter((q) => q <= o.s).length; if (r.leg > 0) r.via = o.via || 0; r.at = o.s; r.dist = o.s; } enter(createPlace(r), !o.s); if (o.hp) r.hp = o.hp; gfx.fade = 0; }; return gfx.loaded.has(id) ? go() : gfx.loadPlace(id).then(go); },   // место ещё не загружено — вернёт обещание: ждать
  goto: (s) => { ({ house, home, map: mapScreen, gear, less: lessons, set: settings, pause, book: () => { run.picks = Math.max(1, run.picks); book(); }, over: () => over({ m: 97, sparks: 74, points: 2, kills: 21, t: 130, record: true, opened: ['stride'] }), win: () => over({ m: 112, sparks: 140, points: 5, kills: 44, t: 180, record: true, opened: [], win: true }) }[s])(); }, unlockAll: () => { save.all = true; store(); },
  drive: (sec, fps = 60) => { frozen = true; const n = Math.max(1, Math.round(sec * fps)); for (let i = 0; i < n; i++) { advance(1 / fps); if (i === n - 1) draw(1 / fps); else { const ev = evq.splice(0); if (ev.length && screen === 'play') feel(ev); gfx.sim(W, screen === 'book' ? 0 : W.sign ? 0.12 / fps : 1 / fps, ev); gfx.fade = Math.max(0, gfx.fade - 1.6 / fps); } } return window.HOLLOW_SPIRE.state(); }, freeze: (v) => { frozen = v; last = performance.now(); }, get W() { return W; }, get run() { return run; }, get gfx() { return gfx; }, bot: (name) => { auto = typeof name === 'function' ? name : name && typeof makeBot === 'function' ? makeBot(name, 5) : null; }, dev: (v) => { el.dev.hidden = !v; }, save: () => save, step: () => { frozen = true; },
};
(async () => {
  $('#load p').textContent = L.load; if (location.hash.includes('dev')) el.dev.hidden = false; if (location.hash.includes('unlock')) save.all = true; if (save.run && (save.run.over || !save.run.pool || !save.run.M)) save.run = null;
  try { await Promise.all([document.fonts.load('600 20px Alegreya', 'Aя'), document.fonts.load('40px Kurale', 'Aя')]).catch(() => {}); gfx = createGfx($('#view'), window.THREE); if (location.hash.includes('loc=')) gfx.alias = { castle: location.hash.split('loc=')[1] }; gfx.onFall = () => { buzz([50, 20, 30]); scale = 0.12; until = performance.now() + 90; }; gfx.onLoad = () => { gfx.gun = createGun(gfx); }; gfx.onFlash = (d) => SND.ui('thunder', d); gfx.onClank = (v) => SND.clank(v); gfx.onWisp = () => SND.ui('wisp'); gfx.onLost = () => { letPid(); pause(); }; gfx.onBack = (e) => { if (e) return FAULT.show('lost'); FAULT.hide(); last = performance.now(); acc = 0; }; await Promise.all([gfx.load(LOAD.step, 'castle', ['home']), typeof homeLoad === 'function' ? homeLoad() : null]); } catch (e) { console.error(e); $('#load p').textContent = ''; return FAULT.show('load'); }
  gfx.verbose = location.hash.includes('dev'); SND.muted = save.mute; soundSet(); paintHouse(); home(); gfx.fade = 0; gfx.loadPlace(homePlace()).catch(() => {}); $('#load').classList.add('gone'); setTimeout(() => { $('#load').hidden = true; }, 480); last = performance.now(); requestAnimationFrame(raf); setInterval(() => { if (performance.now() - last > 200) loop(performance.now()); }, 250); FAULT.ready = true; log('ready', {});
})().catch((e) => { console.error(e); FAULT.show('load'); });
