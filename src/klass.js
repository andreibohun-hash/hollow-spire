'use strict';
// ---------------------------------------------------------------------------
// Класс: первый поход начинается не с боя, а с урока на соломенных чучелах (UPRAVLENIE.md, «Первый урок»). Правила — в ядре (src/core.js, событие class), здесь то, что видно:
// Дама с совой в рамке говорит, что сделать, под строкой — точки пройденных уроков, здоровье и счёт спрятаны, внизу справа «Пропустить». Кончился класс — она прощается, и только тогда всплывает название места.
// Берёт из main.js: W, run, save, store, el, L, put, toast, after, gfx, SND, log. Отдаёт: KL, classAhead, classOn, classEnd, classOff, classSay, classTips
// ---------------------------------------------------------------------------
Object.assign(TXT.ru, { cls: { hi: 'Сначала потренируйся на чучелах', end: 'Отлично! Дальше враги настоящие', skip: 'Пропустить' }, touch: { ignis: 'Коснись огня', glacies: 'Коснись льда', fulmen: 'Коснись молнии', ventus: 'Коснись вихря', cometa: 'Коснись кометы' },
  lesK: { spark: 'Держи палец на чучеле', levo: 'Коснись пера', throw: 'Тяни чучело вбок', up: 'Швыряй его', mate: 'Швырни одно в другое', red: 'Краснеет\u00a0— сейчас ударит. Ткни в него', word2: 'Видишь такой же знак? Ткни в чучело' }, lesF: { throw: 'Коснись чучела и швырни', mate: 'Швырни одно в другое', red: 'Краснеет\u00a0— сейчас ударит. Хватай' } });
Object.assign(TXT.en, { cls: { hi: 'Practise on the dummies first', end: 'Well done! Now for real foes', skip: 'Skip' }, touch: { ignis: 'Tap the fire', glacies: 'Tap the ice', fulmen: 'Tap the lightning', ventus: 'Tap the gale', cometa: 'Tap the comet' },
  lesK: { spark: 'Hold your finger on the dummy', levo: 'Tap the feather', throw: 'Pull it sideways', up: 'Fling it', mate: 'Fling one at the other', red: 'It turns red\u00a0— a blow is coming. Tap it', word2: 'See the same badge? Tap that dummy' }, lesF: { throw: 'Touch the dummy and fling it', mate: 'Fling one at the other', red: 'It turns red\u00a0— a blow is coming. Grab it' } });
{ const css = document.createElement('style'); css.textContent = `#cls { position: absolute; left: 10px; right: 10px; top: calc(8px + var(--safe-t)); display: flex; align-items: center; gap: 0; transition: opacity .28s, translate .28s; } #cls[hidden] { display: none; } #cls.gone { opacity: 0; translate: 0 -40px; }
#cls .frame { height: 132px; margin: 0; z-index: 1; } #cls .frame .fr { filter: drop-shadow(0 5px 10px rgba(0, 0, 0, .6)); } #cls .face::after { box-shadow: inset 0 0 16px rgba(0, 0, 0, .7); } #cls .face img { width: 168%; height: 168%; left: -20%; top: -5%; } #cls.oh .f1 { opacity: 1; }
#cls .tx { position: relative; flex: 1; min-width: 0; margin: 0 48px 0 -9px; min-height: 84px; padding: 10px 12px 12px 19px; display: flex; flex-direction: column; justify-content: center; gap: 9px; border-radius: 4px 14px 14px 4px; background: linear-gradient(rgba(38, 28, 44, .93), rgba(17, 13, 26, .93)); box-shadow: 0 0 0 1.5px rgba(224, 170, 90, .62), 0 4px 14px rgba(0, 0, 0, .5); }
#cls .tx b { display: block; font: 25px/1.08 Kurale, serif; color: #ffeecb; text-wrap: balance; } #cls.yes .tx b { color: #ffd45e; font-size: 34px; } #cls .tx p { display: flex; gap: 8px; } #cls .tx i { width: 9px; height: 9px; border-radius: 50%; background: rgba(255, 238, 203, .16); box-shadow: 0 0 0 1.5px rgba(255, 226, 160, .6); transition: background .2s; } #cls .tx i.on { background: #ffc24a; box-shadow: 0 0 0 1.5px #ffe9bd, 0 0 8px #ffae2e; }
#skip { position: absolute; right: 12px; bottom: calc(14px + var(--safe-b)); min-height: 50px; padding: 0 18px 2px; border: 0; border-radius: 13px; pointer-events: auto; font: 21px/1 Kurale, serif; color: #f4e6c6; background: rgba(20, 17, 32, .74); box-shadow: 0 0 0 1.5px rgba(236, 220, 180, .42); } #skip[hidden] { display: none; }
#hp, #xp, #lv, #dist, #cash { transition: opacity .35s; } #hud.cls #hp, #hud.cls #xp, #hud.cls #lv, #hud.cls #dist, #hud.cls #cash { opacity: 0; }
@media (max-width: 350px) { #cls .frame { height: 112px; } #cls .tx b { font-size: 21px; } #cls .tx { padding: 8px 8px 10px 16px; } }`; document.head.append(css); }
const KL = { on: false, bye: false, s: '', list: [], box: null };
const classAhead = (w) => w.mode === 'walk' && w.groups.some((g) => g.lesson && !g.done), classTips = (k) => { save.tips[tipOf(run.ctl) + k] = 1; };
function classInit() {
  if (KL.box) return; el.hud.insertAdjacentHTML('beforeend', `<div id="cls" hidden><div class="frame"><div class="face"><img class="f0" src="${UI}face_1.webp" alt=""><img class="f1" src="${UI}face_1b.webp" alt=""></div><img class="fr" src="${UI}frame.webp" alt=""></div><div class="tx"><b></b><p></p></div></div><button id="skip" hidden></button>`); KL.box = $('#cls'); KL.txt = $('#cls b'); KL.dot = $('#cls p'); KL.btn = $('#skip');
  KL.btn.onclick = () => { if (!KL.on || KL.bye) return; const K = skipClass(W); K.forEach(classTips); store(); log('skip', { left: K.length }); drop(); noHand(); gfx.spot = null; SND.ui('tap'); classEnd(true); };
}
const classDots = () => { const n = KL.list.filter((k) => !run.learn[k]).length, c = KL.dot.children; for (let i = 0; i < c.length; i++) c[i].classList.toggle('on', i < n); };
function classText(s, yes) { if (KL.s === s && KL.yes === !!yes) return; KL.s = s; KL.yes = !!yes; KL.txt.textContent = s; KL.box.classList.toggle('yes', !!yes); if (KL.txt.animate) KL.txt.animate([{ opacity: 0, transform: 'translateX(-12px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' }); }
function classOn() {
  classInit(); if (KL.on && !KL.bye) return; KL.on = true; KL.bye = false; KL.s = ''; KL.list = teachOf(run).filter((k) => run.learn[k]); KL.dot.innerHTML = '<i></i>'.repeat(KL.list.length); KL.box.className = ''; KL.box.hidden = KL.btn.hidden = false; KL.btn.textContent = L.cls.skip; el.hud.classList.add('cls'); el.les.hidden = true; HUD.les = ''; el.hint.until = 0; el.toast.until = 0; classText(L.cls.hi); classDots(); SND.ui('deal');
}
// Строка урока: пустая — держится прошлая, чтобы Дама не молчала с пустой табличкой
function classSay(s, yes) { classDots(); KL.box.classList.toggle('oh', !!(W.lesson && W.lesson.kind === 'red' && !yes)); if (s && !KL.bye) classText(s, yes); }
function classEnd(now) {
  if (!KL.on || KL.bye) return; KL.bye = true; KL.btn.hidden = true; KL.box.classList.remove('oh'); classDots(); const w = W, out = () => { if (W !== w || !KL.on || !KL.bye) return; KL.box.classList.add('gone'); el.hud.classList.remove('cls'); toast(L[W.place][0], L.course[Math.min(6, W.lap - 1)], 2.4, true); after(0.3, () => { if (KL.bye) classOff(); }); };
  if (now) return out(); classText(L.cls.end); SND.ui('yes'); after(1.9, out);
}
function classOff() { KL.on = KL.bye = false; if (KL.box) KL.box.hidden = KL.btn.hidden = true; el.hud.classList.remove('cls'); }
