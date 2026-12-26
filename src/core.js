/* ЯДРО */
'use strict';
// ---------------------------------------------------------------------------
// Правила «Hollow Spire» без графики. Один и тот же код исполняют игра, sim.mjs и test.mjs.
// Координаты: x — вправо, y — вверх, s — вперёд по месту, метры. Герой идёт сам по линии path, прицел ведёт палец.
// Главное действие — взмах: то, что под прицелом, летит туда, куда махнул палец (VZMAH.md). Искры — фон.
// Поход (run) живёт от гостиной до смерти или возврата; место (W) — от входа до двери за боссом. Шаг фиксированный (CFG.DT).
// Случайность только через mulberry32. События для картинки и звука — W.ev, договор — EVENTS.md.
// ---------------------------------------------------------------------------
const CFG = {
  DT: 1 / 60,            // шаг симуляции, с
  EYE: 1.62,             // высота глаз, м
  HP: 100,               // здоровье в настоящей мантии; в обносках — ITEMS.robe_rags
  YAW_MAX: 0.46,         // предел прицела вбок, рад
  PITCH_MIN: -0.46,      // предел прицела вниз, рад
  PITCH_MAX: 0.50,       // предел прицела вверх, рад
  AIM_GAIN: 1.5,         // ход пальца → ход прицела
  AIM_SPAN: 0.60,        // угол, который прицел проходит за сдвиг на ширину кадра при AIM_GAIN = 1, рад
  ASSIST_R: 0.075,       // радиус прилипания прицела, рад
  ASSIST_SLOW: 0.55,     // чувствительность внутри радиуса прилипания
  ASSIST_PULL: 2.6,      // скорость подтягивания к цели, 1/с
  // шаг героя
  V_FREE: 2.0, V_NEAR: 0.7, V_ACC: 3.2, V_BRAKE: 5.0,   // свободный шаг, шаг при враге рядом, разгон и торможение, м/с
  NEAR: 9, STAND: 4.5,   // враг ближе — идём медленно; ещё ближе — стоим, м
  STRIDE: [0.55, 0.22],  // длина шага: 0,55 м + 0,22 за каждый м/с
  // враг рядом: вплотную не больше двух, остальные ждут полукругом и видны целиком
  FENCE: 2.6, LOW: 2.8,  // ближе чудовища не подходят, м от героя (в узком портрете бьющий должен быть в кадре); ползущие — дальше, иначе прицел до них не опустится
  REACH: 0.5,            // бьёт с этой дистанции за оградой, м
  SLOTS: [-0.5, 0.5],    // места вплотную к герою, x: оба видны при взгляде прямо
  CAM_K: 0.55, VIEW: 0.17, LOOK_T: 0.9,   // камера идёт за прицелом на эту долю (как UI_CFG.CAM_FOLLOW); дальше этого угла от середины кадра бьющий считается невидимым, рад; за столько секунд до удара прицел сам поворачивается к нему
  RING: [4.9, 1.6, 0.28, 0.04],   // полукруг ожидания: радиус первого ряда и шаг между рядами, м; шаг по углу в первом ряду и его убыль с рядом, рад. По четыре в ряд — прицел достаёт до каждого
  HEAD_R: 0.155,         // радиус головы для попадания, м
  HEAD_MUL: 2.2,         // множитель урона в голову
  LEG_MUL: 0.7,          // множитель урона в ноги
  PLATE_MUL: 0.35,       // доля урона искры, проходящая через нагрудник и каменную броню
  STAGGER: 0.5,          // насколько попадание сбивает шаг (доля скорости)
  STAG_HP: 0.15, STAG_MIN: 0.1,   // искра сбивает шаг и толкает в полную силу, если сняла такую долю здоровья тела; слабее — в меру; крепких почти не держит
  PUSH_MAX: 0.9, PUSH_TOUGH: 0.3, PUSH_BLAST: 3, // предел отброса, м: обычный, тяжёлый враг, взрыв и ветер
  PUSH_END: 16,          // дальше этой дистанции попадания не отталкивают, м (в полную силу — на 9 м ближе)
  RAGE_AT: 14, RAGE_T: 10, RAGE_V: 0.8, RAGE_HURT: 2.2, // напор: через столько секунд после выхода последнего врага группы остальные звереют — быстрее и открытее
  RELEASE_RELOAD: 0.16,  // через сколько после отпускания пальца начинается зарядка, с
  HURT_SAFE: 1.0,        // неуязвимость после удара, с
  STEP: { strike: 2.2, wave: [1.8, 2], mend: 5, safe: 2, heal: 8, keep: 0.25 },   // ступени вещей: брошенное тело сбивает ещё одного не дальше стольких метров; взмах вверх и вниз задевает соседей (радиус, сколько); отражение лечит; неуязвимость после удара длиннее во столько раз; страж лечит; доля монет, что теряется при гибели
  HIT_CAP: [0.35, 0.45, 0.50],   // потолок одного удара в долях полного здоровья героя: обычный враг, элита, босс
  HIT0: [0.28, 2],       /* замок первого курса щадит: потолок обычного удара в долях здоровья; сколько врагов замахивается разом */
  PAIR: [0.5, 0.7, 0.5], // второй у ограды замахивается через столько секунд после первого (от и до); шанс пары — число на (темп − 1)
  POT_HP: 150, POT_R: 3.5, POT_DMG: 210,
  CORPSE_T: 7,           // сколько тело лежит, с
  ALIVE_MAX: 13,         // живых чудовищ одновременно
  BEHIND: [0.9, 6, 2.5, 3],   // живой враг не остаётся за спиной: ближе стольких метров перед героем он не стоит и не летит; так быстро обегает героя, так отходит к ограде, м/с; не бьёт и не виден прицелу дольше стольких секунд — переставляется вперёд
  HURRY: [1.0, 7.5, 7, 9, 22],   // бег по пустой дороге: через сколько секунд без врагов, предел м/с (бег человека: быстрее от первого лица укачивает), разгон и торможение м/с²; хвост участка длиннее стольких метров — выбегает пара догоняющих
  GAP_T: 2.0, CHASE: [6, 8, 3], SIDE: [1.7, 2.2, 0.6],   // пусто на дороге дольше стольких секунд — следующая встреча участка выходит сразу; погоня за дверью: от и до, м за порогом, и сколько в ней (ещё один — через раз); свита босса: держится от середины не ближе, бьёт не дальше, стоит на столько дальше ограды
  WARN: 1.0,             // за сколько секунд предупреждает близкое появление
  // ---- взмах ----
  FLICKS: 3,             // взмахов с настоящей палочкой; с веткой — ITEMS.wand_stick
  FLICK_T: 3.5,          // один взмах возвращается за столько секунд
  FLICK_KILL: 0.5,       // убийство взмахом или окружением возвращает столько
  FLICK_SPARK: 0.035,    // каждая попавшая искра копит столько
  GEST_T: 0.11, GEST_D: 0.085, GEST_V: 1.45, GEST_W: 0.05, GEST_LINE: 0.72, GEST_REST: 0.045, GEST_TAIL: 0.03, GEST_KEEP: 0.6,   // бросок при отрыве: окно, с; путь в окне, ширин кадра; скорость в конце, ширин/с, и окно её замера; прямота (путь по прямой к пройденному); сколько палец может простоять перед отрывом, с; скорость в последние GEST_TAIL секунд не ниже этой доли пиковой
  JERK_V: 1.25, JERK_W: 0.045, JERK_T: 0.17,   // рывок: палец быстрее стольких ширин/с (замер за окно) — прицел замирает на цели, но не дольше JERK_T
  UP_A: 0.61, DOWN_A: 0.75,   // в этих пределах от вертикали взмах считается «вверх» и «вниз», рад (35° и 43°)
  CONE: 0.61, CONE_FAR: 9,   // доводка: цель в конусе 35° от броска и не дальше стольких метров от тела
  G: 15,                 // тяжесть для тел в полёте, м/с²
  THROW: 12.5, THROW_K: [0.84, 0.34], MASS_K: 0.4,   // скорость броска тела весом 1; слабый…сильный жест; тяжёлое летит медленнее (вес в этой степени)
  FREE: [0.80, 0.55, 0.35, 0.34, 0.50, 0.40],   // свободный бросок, доли скорости: вбок; от героя и прибавка за жест вверх; вверх, прибавка за жест вверх и убыль за жест вниз. Тело летит наискось вглубь: удар о стену виден в кадре
  HAZ_AHEAD: 3,          // доводка в стену с опасностью: точка удара на столько метров дальше тела
  FLOAT_H: 1.25, FLOAT_UP: 0.30, FLOAT_T: 1.3, FLOAT_MUL: 1.6,   // взлёт: высота ног над полом, время подъёма, время виса, урон по висящему
  SKY_V: 10.5,           // второй взмах вверх по висящему: скорость в потолок
  SLAM_V: 17, SLAM_R: 2.5, SLAM: [190, 0.85], WAVE: 75,   // вбивание: скорость вниз, радиус волны, урон себе (число и доля здоровья), урон волной
  TRIP: 35, TRIP_T: 1.6, // взмах вниз по стоящему: урон и сколько лежит
  HIT_V0: 2.5, HIT_SELF: [150, 0.35], FINISH: 0.15,   // бросок решает: удар о стену, потолок или соседа бьёт силой палочки — обычное тело своего места гибнет с одного броска; упавшее в пустоту лежит и добивается, если осталось меньше FINISH здоровья
   HIT_FOE: 88, HIT_LOSS: 0.55, BOUNCE: 0.3,   // удар: скорость, с которой он начинает ранить; урон себе о преграду на полной скорости (число и доля здоровья); урон тому, в кого попал; что остаётся от скорости после чужого тела; отскок
  SOFT: 0.3,             // падение с виса и после отскока ранит во столько раз слабее
  DOWN_T: 1.5, DOWN_MUL: 1.25,   // сколько лежит сбитый и урон по лежащему
  CEIL: 7.5,             // потолок там, где нет неба, м
  SOLID_H: 1.05,         // высота столов и бортов из solids; узкие (r < 0,6) — колонны во весь рост
  CRACK: 0.42, CRACK_FLICK: 0.5, TOPPLE: [0.6, 0.45, 210, 2.6],   // трещины тяжёлого: доля здоровья до полной; сколько даёт отражение; падение: время, урон себе долей, урон придавленным, сколько лежит
  PARRY: 0.30, SHIELD_T: 0.6, SHIELD_K: 0.4, SHIELD_CD: 0.45, HELD_MIN: 0.12,   // отражение: окно перед ударом; щит после отпускания; доля удара сквозь щит; пауза до нового щита; сколько надо держать палец, чтобы щит поднялся
  PARRY_HIT: 0.35, PARRY_SLOW: [0.35, 0.25], PARRY_BOSS: 120, BACK_BOSS: 260, BACK_HIT: 130,   // отражение: урон нападавшему долей здоровья; вязкое время (с, ход); боссу за ближний удар и за свой снаряд (числа × сила палочки: вещи двигают босса); обычному за его снаряд
  STYLE_T: 6, STYLE_MAX: 5, STYLE_K: 0.2,   // стиль: пауза, предел, прибавка опыта и искр за каждую ступень
  DUEL: [3.6, 2.2, 0.075, 14, 5, 0.66, 0.33, 9],   // поединок лучей: время, сколько надо продержать, допуск (рад), урон за проигрыш (не убивает), сколько босс открыт, пороги здоровья, пауза до повтора после проигрыша
  RUSH: [0.45, 1.35],    // бросок босса издалека: прибавка к замаху, с; множитель удара
  BOOK_T: 14, BOOK_FAR: 8,   // книга открывается в затишье: не чаще раза в столько секунд и когда враг не ближе стольких метров
  BOSS_SPARK: 0.15, BOSS_BODY: 2.6, BOSS_OPEN: 2.2, BOSS_LAMP: 1.3, BOSS_DUEL: 0.15, BOSS_K: [[1.9, 3.25, 4.0], [8, 10, 12]], BOSS_DMG: 0.95, BOSS_CONE: 0.80, BOSS_PROP: [2, 9],   // босс: доля урона искр (искры — добивание); множитель урона брошенным; множитель, пока открыт; люстре; доля здоровья за выигранный поединок; здоровье босса по местам и курсам (своя ручка: бой 40–70 с) и его удар в долях удара места; конус доводки брошенного в босса, рад; сколько предметов держать в зале и пауза до нового, с
  ELITE: [2.2, 3, 0.07], // элита: здоровье, опыт, шанс в группе начиная со второго места
  // Трудность. Здоровье и скорость мелочи (боссов не касается); место идёт в гору: здоровье встреч на первом, втором и третьем участке
  FOE_HP: 1.0, FOE_V: 1.0, LEG: [1, 1, 1],
  K0: 1, K_IN: 0.5, K: [[22.5, 56, 92], [100, 115, 130]], K_P: 1.5, K_LAP: 1.5, K_DMG: 0.3, V_K: 0.15, T_K: 0.5, T_MAX: 5, V_MAX: 1.6,   // одна ручка на место и курс: трудность у босса этого места (у входа — доля K_IN от неё; у порога первого замка K0), между ними растёт как доля пути в степени K_P: после босса передышка, к следующему — круче. K — множитель здоровья врагов; удар растёт как K в степени K_DMG, шаг — в степени V_K, темп ударов (пауза до замаха и смена у ограды) — в степени T_K; курсы дальше таблицы — ещё ×K_LAP каждый
  DMG: 1.15,             // общий множитель удара
  SPARK: 0.32, PAY: [1, 1.25, 1.45], PAY_LAP: 1.6,   // искр за вес убитого в замке; место платит во столько раз больше замка; следующий курс — ещё во столько
  PAY_BOSS: 10, PAY_COINS: 13, PAY_GIFT: 4, PAY_KEY: 3.5, PAY_CHEST: 0.35,   // искры (в замке): за босса, за дверь с монетами, подарок привала, ключ, доля от числа в сундуке
  GROUP: [3.2, 0.085, 10.5, 0.3], GROUP_MAX: 12, WAVE_T: [0.25, 0.4],   // толпа растёт плавно: вес встречи у входа и прибавка за метр пути по месту; шаг между встречами, м; прибавка за каждое пройденное место; предел тел во встрече; пауза между выходами тел одной встречи, с (число и случайная прибавка): встреча приходит волной
  GROUP_IN: 0.85,        // встреча в конце места тяжелее, чем в начале, на столько (доля прибавки места)
  STOP_HEAL: 22, STOP_POINT: 1, BOSS_POINT: 3, BOSS_HEAL: 25, BOSS_PRE: 30,   // лечение: привал, после босса и вдох у дверей его зала
  PRICE: [9, 5, 0.85],   // цена уровня места на герое: a + b·l + c·l², искр
  XP: [3, 5],        // опыт до первого уровня и прибавка за каждый следующий
  PICK: 3,               // страниц на выбор с книгой; без книги — на одну меньше
  SKIP_PAGES: [3, 1],    // старт не из замка: сильных страниц на пороге за первое пропущенное место и за каждое следующее (выбор подряд; пока есть пустое направление, в каждой книге есть слово). Сильная страница берётся вдвойне: слово сразу рангом 2, карта — из редких и в двух экземплярах. Подобрано так, чтобы шанс пройти место был как у дошедшего ногами
  SKIP_GIFT: [8, 0.7],    // старт не из замка не беднее замка за минуту: на первом привале сова приносит столько искр (× плата места) и с таким шансом за каждое пропущенное место — вещь
  LORE: [0.05, 10, 0.5],   // «Знаток места»: прибавка к урону и здоровью за проигранный здесь поход, сколько походов в счёт, с какой доли пути до босса поход считается
  LOSE_K: 0.5,           // смерть отбирает эту долю искр, не отправленных совой с привала
  RARITY: [0.62, 0.30, 0.08],  // шансы обычной, редкой и особой страницы; с местами сдвигаются к редким
  DROP: { chest: [0.10, [70, 24, 5, 1]], door: [1, [45, 40, 12, 3]], key: [0.30, [30, 46, 19, 5]], elite: [1, [18, 50, 25, 7]], boss: [1, [28, 44, 22, 6]], deal: [1, [0, 60, 32, 8]], owl: [1, [45, 40, 12, 3]] },   // находка: шанс и веса редкостей
  STAR_SPARKS: 60,       // шестой дубль вещи отдаётся искрами
  GUARD: 22,             // сколько веса врагов заполняет стража
  GUARD_R: 24,           // сколько метров пробегает страж
  SIGN_NEAR: 4, SIGN_WAIT: 6,   // знак стража не начинается, пока враг в замахе или ближе стольких метров; но не ждёт дольше стольких секунд
  SIGN_T: 2.5, SIGN_SLOW: 0.04, SIGN_TOL: 0.085, SIGN_GAIN: 1.25,   // росчерк: время, ход мира, допуск (доли ширины кадра), ход пальца
  FREE_T: 5,             // сколько секунд сундук колдует без зарядки
  LESSON: [7, 0.12, 0.6],   // урок: с какой дистанции вязнет время, во сколько раз, здоровье учебной мантии
};
// Искра: 4,25 вспышки в секунду. Она ослабляет и копит взмахи, а не убивает толпу
const WAND = { rpm: 255, dmg: 30, mag: 13, spread: 0.0030, kick: 0.0070, fast: 0.90, slow: 1.70, push: 0.4 };

// Слова взмаха: в каждом направлении живёт одно. up — столб (цель и все рядом), side — снаряд (брошенное тело несёт слово), down — кольцо (волна от удара).
// Урон — число × ранг (RANK) × сила слов; r — радиус, м; n — сколько берёт; T — сколько длится, с
const RANK = [1, 1.3, 1.65];
const WORDS = {
  ignis:   { burn: 26, T: 3.4, up: { dmg: 55, r: 1.5 }, side: { dmg: 120, r: 2.3 }, down: { dmg: 45, r: 3.2, T: 3 } },
  glacies: { T: 2.6, break: 150, up: { r: 1.5, T: 1.0 }, side: { dmg: 95, far: 6, w: 0.9 }, down: { dmg: 20, r: 3.2, T: 4, slow: 0.4 } },
  fulmen:  { up: { dmg: 46, n: 3, every: 0.42, r: 5 }, side: { dmg: 78, n: 4, r: 5.5 }, down: { dmg: 92, r: 3.6, T: 0.8 } },
  ventus:  { up: { dmg: 20, n: 2, r: 2.8 }, side: { dmg: 40, w: 0.35 }, down: { dmg: 36, r: 3.6, v: 8.5 } },
  levo:    { up: { n: 4, r: 2.4, T: 0.9 }, side: { n: 2, r: 2.4, k: 0.8 }, down: { dmg: 62, r: 5.0 } },
  cometa:  { up: { dmg: 210, r: 2.4, t: 0.75 }, side: { dmg: 190, r: 2.8, v: 1.35 }, down: { dmg: 200, r: 3.0 } },
};
const WORD_ORDER = Object.keys(WORDS), DIRS = ['up', 'side', 'down'];
const pageOf = (id) => { const i = id.indexOf(':'); return i < 0 ? { card: id } : { word: id.slice(0, i), dir: id.slice(i + 1) }; };

// Страницы похода. r — редкость 0…2; max — сколько раз можно взять; m — открывается рекордом в метрах. Слова приходят страницами «слово:направление»
const CARDS = {
  core:   { r: 0, max: 3 },                  // сердцевина: искра, взмах и страж бьют сильнее
  runes:  { r: 0, max: 3 },                  // руны на древке: заряд
  eye:    { r: 0, max: 3 },                  // всевидящее око: прилипание и урон в голову
  haste:  { r: 0, max: 3 },                  // скороговорка: темп искры
  flick:  { r: 0, max: 3 },                  // лёгкая кисть: взмах возвращается быстрее
  storm:  { r: 0, max: 3 },                  // астролябия: слова взмаха сильнее
  calling:{ r: 0, max: 3 },                  // зов: страж копится быстрее
  potion: { r: 0, max: 99 },                 // красное зелье: лечение
  pierce: { r: 1, max: 1 },                  // игла света: насквозь и сквозь шлем
  mirror: { r: 1, max: 2 },                  // искра отскакивает в соседа
  breath: { r: 1, max: 2 },                  // полный вдох: после своей зарядки урон выше
  thorns: { r: 1, max: 2 },                  // терновник встаёт там, где ты остановился
  pots:   { r: 1, max: 2 },                  // больше котлов, взрыв шире
  ward:   { r: 1, max: 1 },                  // оберег: первый удар на участке не считается
  glass:  { r: 1, max: 1 },                  // песочные часы: замах чудовища замедляет время — отражать легче
  amulet: { r: 1, max: 2 },                  // живое сердце: здоровья больше
  stride: { r: 1, max: 2, m: 60 },           // на ходу: пока идёшь, урон выше
  scout:  { r: 1, max: 2, m: 100 },          // следопыт: сундуков и ключей больше
  aegis:  { r: 1, max: 1, m: 120 },          // серебряная шкура: страж оставляет щит от одного удара
  last:   { r: 1, max: 1, m: 160 },          // последние искры заряда бьют сильнее
  burst:  { r: 2, max: 2 },                  // лопнувший огонёк: убийство в голову взрывает
  wisps:  { r: 2, max: 1 },                  // сбор огоньков: убийства лечат
  fan:    { r: 2, max: 1, m: 200 },          // веер: к искре две боковые
  double: { r: 2, max: 1, m: 240 },          // двойной след: страж бежит и обратно
  shatter:{ r: 2, max: 1, m: 150, need: ['glacies', 'fulmen'] },   // осколки: молния по льду бьёт вдвое шире и сильнее
  wildfire: { r: 2, max: 1, m: 150, need: ['ignis', 'ventus'] },   // пожар: ветер по огню — огонь остаётся на полу и перекидывается
  fury:   { r: 2, max: 1, m: 340 },          // кураж: убийства ускоряют искру
};
const SPARKY = new Set(['runes', 'eye', 'haste', 'pierce', 'mirror', 'breath', 'last', 'burst', 'fan', 'fury']);   // страницы только про искру: под обетом молчания их не предлагают
const CARD_ORDER = Object.keys(CARDS);
const FX = {
  core: [1, 1.20, 1.42, 1.66], runes: [1, 1.34, 1.70, 2.15], eye: [1, 1.22, 1.45, 1.75], haste: 0.09, flick: 0.85, storm: 0.16, calling: 0.30, potion: 35, amulet: 25,
  mirror: [0, 0.35, 0.60], breath: 0.40, breathT: 3, last: 1.9, lastPart: 0.25, thornSlow: 0.24, thornDps: 26, thornT: 9, thornR: 1.7, potR: 0.22, stride: 0.20, scout: 1,
  burst: [[0, 0], [1.9, 90], [2.6, 150]], wisps: 14, wispsHp: 12, fury: 0.05, furyMax: 8, furyT: 3.2, slowT: 1.1, slowK: 0.4, slowCd: 5, burnerR: 2.5, burnerDmg: 130,
  double: 0.6, fan: 0.34, fanA: 0.050, shatter: 1.8, wildfire: 1.6, guard: 200, guardWeak: 0.55, guardBoss: 1.7, echoT: 0.45,
};

// Дома: черта и страж
const HOUSES = { dragon: { rage: 1.30 }, owl: { four: 1 }, fox: { loot: 1.25 }, unicorn: { heal: 1.5 } }, HOUSE_ORDER = Object.keys(HOUSES);
// Шесть мест на герое. Уровень места (1–20 за искры) общий для всех его вещей: k — прибавка за уровень. Пустое место не качается
const GEAR = { wand: { k: 0.05, first: 0.07 }, robe: { k: 4 }, hat: { k: 0.04 }, book: { k: 0.03 }, amulet: { k: 0.03 }, satchel: { k: 0.03 } };   // урон искры и взмаха; здоровье; урон в голову; сила слов; страж; добыча
const GEAR_ORDER = Object.keys(GEAR), SLOT_ORDER = GEAR_ORDER, GEAR_CAP = [5, 10, 15, 20];
// Ступени вещей: на уровнях 2, 5 и 10 место на герое меняет сам бой, а не проценты. Слова по ключам — в гостиной (TXT.step)
const STEPS = { wand: { 2: 'flick', 5: 'strike', 10: 'wave' }, robe: { 2: 'ward', 5: 'mend', 10: 'safe' }, hat: { 2: 'daze', 5: 'slow', 10: 'env' }, book: { 2: 'roll', 5: 'page', 10: 'rank' }, amulet: { 2: 'call', 5: 'heal', 10: 'twice' }, satchel: { 2: 'gift', 5: 'keep', 10: 'key' } };
const ENV_KILL = new Set(['void', 'lamp', 'glass', 'fire', 'shelf', 'web', 'spike']);
const gearPrice = (l) => 5 * Math.round((CFG.PRICE[0] + CFG.PRICE[1] * l + CFG.PRICE[2] * l * l) / 5);   // искры за переход с уровня l на l + 1
// Вещи. r — редкость: 0 рванина, 1 обычная, 2 редкая, 3 особая, 4 легендарная. p — число свойства на первой звезде, ps — прибавка за звезду (itemPow)
const ITEMS = {
  wand_stick:  { slot: 'wand', r: 0, flicks: 2, dmg: 0.62, rpm: 0.78, spread: 2.4 },                 // кривая ветка: искрит через раз
  wand_ash:    { slot: 'wand', r: 1, p: 1, ps: 0.04 },                                              // ясень: ровная; p — урон
  wand_thorn:  { slot: 'wand', r: 2, dmg: 2.1, rpm: 0.5, p: 22, ps: 5 },                             // терновник: искры реже и вдвое сильнее, брошенный оставляет шипы; p — урон шипов в секунду
  wand_willow: { slot: 'wand', r: 3, p: 2, ps: 0.5 },                                               // ива: взмах вверх берёт двоих; p — скольких (дробь — шанс на ещё одного)
  wand_star:   { slot: 'wand', r: 4, p: 1, ps: 0.12 },                                              // звёздный дуб: каждый третий взмах бесплатный и кометой; p — сила кометы
  robe_rags:   { slot: 'robe', r: 0, hp: 70 },                                                      // обноски
  robe_pupil:  { slot: 'robe', r: 1, p: 0, ps: 5 },                                                 // мантия ученика; p — прибавка здоровья
  robe_shadow: { slot: 'robe', r: 2, p: 1, ps: 0.5 },                                               // тень: первый удар на участке мимо; p — сколько ударов (дробь — шанс на ещё один)
  robe_ember:  { slot: 'robe', r: 3, hp: 105, p: 30, ps: 8 },                                       // угольная: ударивший тебя загорается; p — урон огня в секунду
  robe_silver: { slot: 'robe', r: 4, hp: 110, p: 70, ps: 16 },                                      // серебряная нить: отражение ранит всех рядом; p — урон
  hat_bent:    { slot: 'hat', r: 1, p: 0.10, ps: 0.03 },                                            // гнутая: стрелка к опасности у прицела; p — урон в голову
  hat_owl:     { slot: 'hat', r: 2, p: 2, ps: 0.25 },                                               // совиная: опасности подсвечены издалека, пропасть даёт вдвое; p — множитель
  hat_iron:    { slot: 'hat', r: 3, p: 30, ps: 5, throw: 0.88 },                                    // котелок: здоровье +30, взмах слабее
  hat_storm:   { slot: 'hat', r: 4, p: 110, ps: 22 },                                               // грозовая: голова отвечает молнией; p — урон
  book_plain:  { slot: 'book', r: 1, p: 0, ps: 0.05 },                                              // конспект; p — сила слов
  book_chain:  { slot: 'book', r: 2, p: 0.5, ps: 0.1 },                                             // на цепи: слово вниз действует дважды; p — сила второго раза
  book_ink:    { slot: 'book', r: 3, p: 1, ps: 0.05 },                                              // чернильная: на страницу больше; p — число страниц (дробь — сила слов)
  book_red:    { slot: 'book', r: 4, hp: -20, p: 1, ps: 0.06 },                                     // красная: ранги слов +1, здоровье −20; p — сила слов сверх ранга
  amul_sun:    { slot: 'amulet', r: 1, p: 6, ps: 2 },                                               // солнце: страж лечит; p — сколько
  amul_tooth:  { slot: 'amulet', r: 2, p: 2, ps: 0.5 },                                             // клык: убийство взмахом лечит; p — сколько
  amul_clock:  { slot: 'amulet', r: 3, p: 1, ps: 0.15 },                                            // часы: отражение останавливает время; p — секунд
  amul_moon:   { slot: 'amulet', r: 4, p: 0.6, ps: 0.05 },                                          // луна: страж вдвое чаще и слабее; p — его сила
  bag_school:  { slot: 'satchel', r: 1, p: 0.15, ps: 0.03, reroll: 1 },                             // школьная: лишний переброс страниц; p — добыча
  bag_smith:   { slot: 'satchel', r: 2, p: 2, ps: 0.2 },                                            // кузнеца: брошенные предметы бьют вдвое; p — множитель
  bag_luck:    { slot: 'satchel', r: 3, p: 1, ps: 0.25 },                                           // счастливая: вещи чаще редкие; p — удача
  bag_well:    { slot: 'satchel', r: 4, p: 1, ps: 0.04 },                                           // бездонная: четвёртый взмах; p — дробь ускоряет возврат взмаха
};
const ITEM_ORDER = Object.keys(ITEMS), RAGS = { wand: 'wand_stick', robe: 'robe_rags' };
const itemPow = (id, stars) => { const d = ITEMS[id]; return d.p === undefined ? 0 : d.p + (d.ps || 0) * (Math.max(1, stars || 1) - 1); };
// Уроки: три ранга за очки дома
const LESSONS = {
  focus: { of: 'charm', v: [0, 0.16, 0.32, 0.50] }, spark: { of: 'charm', v: [0, 0.35, 0.60, 0.90] }, echo: { of: 'charm', v: [0, 0.14, 0.24, 0.36] },
  brew:  { of: 'brew', v: [0, 10, 20, 32] }, second: { of: 'brew', v: [0, 0.40, 0.70, 1] }, grit: { of: 'brew', v: [0, 0.12, 0.22, 0.34] },
  omen:  { of: 'omen', v: [0, 0.35, 0.75, 1.2] }, fortune: { of: 'omen', v: [0, 0.12, 0.24, 0.40] }, ready: { of: 'omen', v: [0, 1, 2, 3] },
};   // focus — прицел липнет; spark — первые искры заряда; echo — слово взмаха звучит дважды; brew — привал лечит; second — второй шанс; grit — мало здоровья, больше урона; omen — редкие страницы; fortune — искры; ready — страницы на старте
const LESSON_ORDER = Object.keys(LESSONS), LESSON_PRICE = [1, 4, 7];

// hp — здоровье; v — скорость, м/с; h — рост; m — вес (бросок и удар); dmg — удар; xp — опыт и вес в составе встречи; wind, again — замах и повтор удара, с; form — силуэт;
// tough — тяжёлый: не поднимается, пока не треснул; shoot — бьёт издалека: [снаряд, ближе и дальше стольких метров не бросает, пауза, замах, полёт, урон]
const FOES = {
  walker:  { hp: 100, v: 1.42, h: 1.95, r: 0.24, m: 1.0, dmg: 15, xp: 1.0, wind: 0.80, again: 1.8, cold: true },
  runner:  { hp: 74,  v: 3.70, h: 1.72, r: 0.22, m: 0.8, dmg: 11, xp: 1.2, wind: 0.60, again: 1.6, weave: 0.85 },
  crawler: { hp: 85,  v: 1.40, h: 1.70, r: 0.24, m: 0.9, dmg: 12, xp: 1.0, wind: 0.80, again: 1.8, low: true, near: 2.8 },
  armored: { hp: 150, v: 1.10, h: 1.90, r: 0.27, m: 1.5, dmg: 18, xp: 2.4, wind: 0.95, again: 2.0, helmet: 120, plate: true },
  burner:  { hp: 90,  v: 1.85, h: 1.90, r: 0.24, m: 0.9, dmg: 13, xp: 1.6, wind: 0.75, again: 1.8, aflame: true, shoot: ['candle', 6.5, 16, 4.6, 0.95, 0.85, 11] },
  brute:   { hp: 620, v: 0.95, h: 2.20, r: 0.33, m: 5.0, dmg: 28, xp: 4.6, wind: 1.05, again: 2.2, tough: true, near: 4.3 },
  boss:    { hp: 4000, v: 0.95, h: 2.55, r: 0.42, m: 9, dmg: 16, xp: 0, wind: 1.15, again: 2.3, boss: true, throwT: [4.8, 3.6], call: ['walker', 3] },
  book:    { hp: 34,  v: 3.00, h: 0.50, r: 0.20, m: 0.25, dmg: 6, xp: 0.45, wind: 0.45, again: 1.5, weave: 0.7, fly: true, form: 'book' },
  pawn:    { hp: 90,  v: 1.05, h: 1.25, r: 0.26, m: 1.6, dmg: 15, xp: 1.6, wind: 0.90, again: 2.0, shell: 150, form: 'stone', near: 2.6 },
  knight:  { hp: 300, v: 1.0,  h: 2.10, r: 0.36, m: 4.5, dmg: 24, xp: 3.6, wind: 0.80, again: 2.2, tough: true, hop: true, form: 'horse', near: 4.2 },
  queen:   { hp: 4400, v: 0.9, h: 3.10, r: 0.50, m: 9, dmg: 18, xp: 0, wind: 1.10, again: 2.4, boss: true, throwT: [5.2, 4.0], call: ['pawn', 3], form: 'stone' },
  spider:  { hp: 46,  v: 3.00, h: 0.55, r: 0.26, m: 0.4, dmg: 7,  xp: 0.65, wind: 0.50, again: 1.6, weave: 0.6, form: 'spider', near: 2.7 },
  spiderb: { hp: 230, v: 1.70, h: 1.20, r: 0.45, m: 2.2, dmg: 18, xp: 2.6, wind: 0.85, again: 2.1, form: 'spider', near: 2.8, shoot: ['web', 6, 15, 5.5, 0.9, 0.8, 7] },
  troll:   { hp: 760, v: 0.90, h: 2.80, r: 0.45, m: 6.0, dmg: 32, xp: 5.2, wind: 1.20, again: 2.5, tough: true, near: 4.5 },
  weaver:  { hp: 4800, v: 0.9, h: 2.90, r: 0.80, m: 9, dmg: 19, xp: 0, wind: 1.10, again: 2.4, boss: true, throwT: [4.6, 3.4], call: ['spider', 4], form: 'spider' },
};
// Предметы, которые можно швырнуть. m — вес; r, h — размер; hp — сколько искр держит; boom — взрывается; loot — с добычей; fire — поджигает; keep — не бьётся
const PROPS = {
  pot: { m: 1.2, r: 0.34, h: 0.75, hp: CFG.POT_HP, boom: 1 }, chest: { m: 2.0, r: 0.42, h: 0.6, hp: 60, loot: 1 }, trunk: { m: 2.2, r: 0.42, h: 0.6, hp: 90 }, books: { m: 0.7, r: 0.32, h: 0.55, hp: 40 },
  candelabra: { m: 1.0, r: 0.26, h: 1.5, hp: 50, fire: 1 }, armor: { m: 2.6, r: 0.36, h: 1.8, hp: 160 }, boulder: { m: 3.5, r: 0.48, h: 0.95, hp: 1e9, keep: 1 }, pumpkin: { m: 0.8, r: 0.36, h: 0.6, hp: 40 },
  key: { m: 0.2, r: 0.42, h: 0.2, hp: 1 }, candle: { m: 0.5, r: 0.25, h: 0.3, hp: 1, fire: 1 }, web: { m: 0.5, r: 0.3, h: 0.3, hp: 1 }, curse: { m: 1.4, r: 0.42, h: 0.5, hp: 1 },
};
// Составы встреч по местам: доли по весу; from — с какой доли пути места бывает
const THEMES = {
  castle:  [{ id: 'robes', from: 0, mix: { walker: 1 } }, { id: 'mix', from: 0.10, mix: { walker: 0.65, runner: 0.35 } }, { id: 'rush', from: 0.25, mix: { runner: 0.7, walker: 0.3 } }, { id: 'crawl', from: 0.2, mix: { crawler: 0.5, walker: 0.5 } }, { id: 'candle', from: 0.22, mix: { burner: 0.3, walker: 0.7 } }, { id: 'armor', from: 0.45, mix: { armored: 0.5, walker: 0.5 } }, { id: 'brute', from: 0.55, mix: { brute: 0.5, walker: 0.5 } }],
  library: [{ id: 'books', from: 0, mix: { book: 1 } }, { id: 'pawns', from: 0.05, mix: { pawn: 0.7, book: 0.3 } }, { id: 'robes', from: 0, mix: { walker: 0.7, book: 0.3 } }, { id: 'candle', from: 0.1, mix: { burner: 0.4, walker: 0.6 } }, { id: 'knight', from: 0.4, mix: { knight: 0.6, pawn: 0.4 } }, { id: 'armor', from: 0.5, mix: { armored: 0.5, book: 0.5 } }],
  forest:  [{ id: 'spiders', from: 0, mix: { spider: 1 } }, { id: 'robes', from: 0, mix: { walker: 0.75, spider: 0.25 } }, { id: 'spiderb', from: 0.1, mix: { spiderb: 0.55, spider: 0.45 } }, { id: 'rush', from: 0.2, mix: { runner: 0.6, spider: 0.4 } }, { id: 'troll', from: 0.45, mix: { troll: 0.6, spider: 0.4 } }],
};
const PLACE_ORDER = ['castle', 'library', 'forest'], BOSS_OF = { castle: 'boss', library: 'queen', forest: 'weaver' }, CHASE_OF = { castle: 'runner', library: 'book', forest: 'spider' };   // кто гонится за героем сразу за дверью
// Двери привала: знак — что ждёт в конце участка; mod — условие опасности, с ним награда лучше. Элита: зеркальный, неподъёмный, с тенью
const SIGNS = ['book', 'chest', 'potion', 'coins', 'skull', 'portrait'], MODS = { dark: {}, fog: {}, fast: { v: 1.22 }, horde: { n: 1.40, hp: 0.92 }, tough: { hp: 1.35 } }, MOD_ORDER = Object.keys(MODS), ELITES = ['mirror', 'anchor', 'shade'], GIFTS = ['potion', 'guard', 'sparks', 'free'];
// Сделки портретов. Числа — в W.deal: hp, sparks, n
const DEALS = {
  blood: { hp: 20 },       // отдам редкую страницу за 20 здоровья
  swap:  {},               // поменяю слова местами, одно станет сильнее на ранг
  bet:   {},               // следующий удар твой (щит и отражение не спасут), но награда участка двойная
  toll:  { part: 0.4, min: 20 },   // вещь за долю искр, не отправленных совой
  oath:  { hp: 15, n: 1 }, // взмах сверх меры до конца похода за 15 здоровья навсегда (на поход)
  hush:  { n: 2 },         // палочка молчит весь участок (искр нет), зато две страницы сразу
};
const DEAL_ORDER = Object.keys(DEALS);

// ---------- Места ----------
// Договор — assets/loc/FORMAT.md. Настоящие места приходят из assets/loc/<id>.json через setPlace; эти простые нужны тестам и на случай, если файла нет.
const PLACES = {};
function plainPlace(name, length, bend) {
  const path = [], spawns = [], props = [], solids = []; for (let s = 0; s <= length; s += 5) path.push([s, s < 4 || s > length - 16 ? 0 : bend * Math.sin(s * 0.19)]);
  for (let s = 12; s < length; s += 4) { const k = s / 4 % 3, side = s / 4 % 2 ? -1 : 1; spawns.push({ s, x: side * (k ? 3.6 : 1), y: k === 1 ? 3.2 : 0, kind: k === 1 ? (name === 'library' ? 'shelf' : name === 'forest' ? 'tree' : 'portrait') : k === 2 ? 'side' : 'far' }); }
  for (let s = 10; s < length - 18; s += 9) { const x = bend * Math.sin(s * 0.19); props.push({ s, x: x + (s % 2 ? 2.6 : -2.6), y: 0, kind: s % 3 === 1 ? 'chest' : s % 3 ? 'pot' : name === 'forest' ? 'boulder' : 'books' }); solids.push([x + (s % 2 ? -3.4 : 3.4), s + 4, 0.8]); }
  props.push({ s: 24, x: 0, y: 2.4, kind: 'key' }, { s: 60, x: 0, y: 2.4, kind: 'key' }, { s: 86, x: 0, y: 2.6, kind: 'key' });
  const hazards = [{ kind: 'void', s0: 44, s1: 60, x: -3.2, side: -1, y: -12 }, { kind: 'lamp', s0: 19, s1: 21, x: 0, side: 0, y: 4.6, r: 1.2 }, { kind: 'lamp', s0: 80, s1: 82, x: 0, side: 0, y: 4.6, r: 1.2 }, { kind: 'fire', s0: 28, s1: 29.5, x: 3.9, side: 1, y: 1 }, { kind: 'spike', s0: 66, s1: 70, x: 4.4, side: 1, y: 1.6 }, { kind: name === 'forest' ? 'web' : 'glass', s0: 8, s1: 11, x: -4.5, side: -1, y: 2.4 }];
  return { name, length, path, stops: [38, 74], boss: length - 14, exit: length, spawns, props, solids, hazards, walls: [[-6, -4.5, 4.5], [44, -3.2, 4.5], [60, -4.5, 4.5]], ground: [[0, name === 'forest' ? 'leaves' : name === 'library' ? 'wood' : 'stone']], mood: {} };
}
const clampN = (v, a, b) => v < a ? a : v > b ? b : v;
// Линия героя: сглаженная таблица через 0,25 м
function tabOf(p, length) {
  const n = Math.ceil(length * 4) + 9, tab = new Float32Array(n), at = (i) => p[clampN(i, 0, p.length - 1)];
  for (let i = 0, k = 0; i < n; i++) { const s = i / 4; while (k < p.length - 2 && s >= p[k + 1][0]) k++; const [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)], l = c[0] - b[0], u = clampN((s - b[0]) / l, 0, 1), m = (c[1] - a[1]) / (c[0] - a[0]) * l, w = (d[1] - b[1]) / (d[0] - b[0]) * l, q = u * u; tab[i] = (2 * q * u - 3 * q + 1) * b[1] + (q * u - 2 * q + u) * m + (3 * q - 2 * q * u) * c[1] + (q * u - q) * w; }
  return tab;
}
function setPlace(id, j) {
  const near = [...Array(Math.ceil(j.length) + 40)].map((_, s) => j.solids.filter((q) => s + 1 > q[1] - q[2] - 0.3 && s < q[1] + q[2] + 3));   // препятствия по метрам: в шаге чудовища перебирать весь список дорого
  const fl = j.floor || [], sl = fl.filter((q, i) => (fl[i - 1] && Math.abs(fl[i - 1][1] - q[1]) > 0.02) || (fl[i + 1] && Math.abs(fl[i + 1][1] - q[1]) > 0.02)), calm = sl.length ? [sl[0][0] - 14, sl[sl.length - 1][0] - 1.5] : null;   // лестница: встреч на ней нет
  const dm = (j.mark && j.mark.doors) || [], doors = j.stops.map((st, i) => { const a = dm.filter((d, k) => (d.stop === undefined ? k === i : d.stop === i)); return a.length > 1 ? a : a.length ? [-1, 1].map((q) => ({ ...a[0], x: a[0].x + q * a[0].w / 4, w: a[0].w / 2, path: null })) : [-1, 1].map((q) => ({ s: st + 9, x: q * 1.2, y: 0, w: 1.6, h: 3.6 })); });   // двери привала; одна на привал — её створки и есть две двери
  return (PLACES[id] = { ...j, id, tab: tabOf(j.path, j.length), near, calm, doors, haz: j.hazards || [], walls: (j.walls || []).slice().sort((a, b) => a[0] - b[0]), spawns: j.spawns.slice().sort((a, b) => a.s - b.s) });
}
// Выбрана дверь со своим обходом: линия героя на её отрезке другая
const viaDoor = (P, d) => { if (!d || !d.path || !d.path.length) return P; const a = d.path[0][0], b = d.path[d.path.length - 1][0]; return { ...P, tab: tabOf(P.path.filter((q) => q[0] < a - 0.5).concat(d.path, P.path.filter((q) => q[0] > b + 0.5)), P.length) }; };
const pathX = (P, s) => { const f = clampN(s * 4, 0, P.tab.length - 2), i = Math.floor(f); return P.tab[i] + (P.tab[i + 1] - P.tab[i]) * (f - i); };
const floorAt = (P, s) => { const f = P.floor; if (!f || !f.length) return 0; if (s <= f[0][0]) return f[0][1]; for (let i = 1; i < f.length; i++) if (s < f[i][0]) return f[i - 1][1] + (f[i][1] - f[i - 1][1]) * (s - f[i - 1][0]) / (f[i][0] - f[i - 1][0]); return f[f.length - 1][1]; };   // высота пола; y у врагов и точек выхода считается от него
const groundAt = (P, s) => { let g = 'stone'; for (const [a, k] of P.ground || []) if (s >= a) g = k; return g; };
const wallAt = (P, s) => { let w = null; for (const q of P.walls) { if (q[0] > s) break; w = q; } return w || [0, -99, 99]; };
const ceilAt = (P, s) => { let z = null; for (const q of P.zones || []) if (s >= q.s) z = q; return z ? (z.ceil !== undefined ? z.ceil : z.out ? 0 : CFG.CEIL) : CFG.CEIL; };   // потолок над полом, м; 0 — небо
/* длины — как у настоящих мест: метры пройденного считаются и до загрузки файла */ setPlace('castle', plainPlace('castle', 112, 0.7)); setPlace('library', plainPlace('library', 118, 0.8)); setPlace('forest', plainPlace('forest', 120, 0.9));

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- Гостиная: что дают вещи, уровни мест, уроки и дом ----------
const gearOf = (m, id) => (m.gear && m.gear[id]) || 1, lessonOf = (m, id) => (m.less && m.less[id]) || 0, gearCap = (passed) => GEAR_CAP[clampN(passed | 0, 0, 3)];
const isOpen = (id, m) => !CARDS[id].m || m.all || (m.best || 0) >= CARDS[id].m || !!(m.opened && m.opened[id]);
const wornOf = (m, slot) => (m.wear && m.wear[slot]) || null, starsOf = (m, id) => (m.own && m.own[id]) || 0;
const stepsOf = (m) => { const o = {}; for (const s of SLOT_ORDER) if (wornOf(m, s)) for (const l in STEPS[s]) if (gearOf(m, s) >= +l) o[STEPS[s][l]] = true; return o; };   // какие ступени вещей действуют: { ключ: true }
/* «Знаток места»: доля прибавки к урону и здоровью в месте n (0 замок, 1 библиотека, 2 лес, 3 — замок второго курса…); s — сохранение или снимок похода */
const loreOf = (s, n) => CFG.LORE[0] * Math.min(CFG.LORE[1], Math.max(0, (s && s.lore && s.lore[Math.max(0, n | 0)]) | 0));   /* ключ — номер места похода подряд: 0–2 первый курс, 3–5 второй */
const RUN_V = 5;   /* версия снимка похода (run.v): снимок другой версии не продолжается, а рассчитывается (migrate → settle) */
function statsOf(m) {
  const L = (id) => LESSONS[id].v[lessonOf(m, id)], H = HOUSES[m.house] || {}, it = {}, lv = {}, st = stepsOf(m); for (const s of SLOT_ORDER) { const id = wornOf(m, s); lv[s] = id ? gearOf(m, s) - 1 : 0; if (id && ITEMS[id]) it[id] = Math.max(1, starsOf(m, id)); }
  const P = (id) => (it[id] ? itemPow(id, it[id]) : 0), D = (k, def) => { let v = def; for (const id in it) if (ITEMS[id][k] !== undefined) v = ITEMS[id][k]; return v; }, wand = wornOf(m, 'wand'), robe = wornOf(m, 'robe'), book = wornOf(m, 'book'), am = wornOf(m, 'amulet');
  const hp = (robe ? (ITEMS[robe].hp !== undefined ? ITEMS[robe].hp : CFG.HP) : ITEMS.robe_rags.hp) + (it.book_red ? ITEMS.book_red.hp + 2 * (it.book_red - 1) : 0) + P('robe_pupil') + P('hat_iron') + GEAR.robe.k * lv.robe;
  return { it, hp, dmg: (1 + GEAR.wand.k * lv.wand + (lv.wand > 0 ? GEAR.wand.first : 0)) * (it.wand_ash ? P('wand_ash') : 1), spark: wand ? ITEMS[wand].dmg || 1 : ITEMS.wand_stick.dmg, rpm: wand ? ITEMS[wand].rpm || 1 : ITEMS.wand_stick.rpm, spread: wand ? ITEMS[wand].spread || 1 : ITEMS.wand_stick.spread,
    flicks: (wand && ITEMS[wand].flicks ? ITEMS[wand].flicks : wand ? CFG.FLICKS : ITEMS.wand_stick.flicks) + (it.bag_well ? 1 : 0) + (st.flick ? 1 : 0), flickK: 1 + (it.bag_well ? P('bag_well') - 1 : 0), throw: D('throw', 1),
    head: 1 + GEAR.hat.k * lv.hat + P('hat_bent'), hint: wornOf(m, 'hat') ? (it.hat_owl ? 2 : 1) : 0, voidK: it.hat_owl ? P('hat_owl') : 1,
    word: (1 + GEAR.book.k * lv.book + P('book_plain') + (it.book_ink ? P('book_ink') - 1 : 0) + (it.book_red ? P('book_red') - 1 : 0)), rankUp: it.book_red ? 1 : 0, twice: P('book_chain'), pick: CFG.PICK - (book ? 0 : 1) + (it.book_ink ? 1 : 0),
    guard: (am ? 1 : 0.7) * (1 + GEAR.amulet.k * lv.amulet) * (it.amul_moon ? 2 : 1), guardPow: it.amul_moon ? P('amul_moon') : 1, guardHeal: P('amul_sun') + (st.heal ? CFG.STEP.heal : 0), leech: P('amul_tooth'), clock: P('amul_clock'),
    loot: (1 + GEAR.satchel.k * lv.satchel + P('bag_school') + (it.bag_smith || it.bag_luck || it.bag_well ? 0.1 : 0) + L('fortune')) * (H.loot || 1), smith: it.bag_smith ? P('bag_smith') : 1, luck: P('bag_luck'),
    thorn: P('wand_thorn'), willow: it.wand_willow ? P('wand_willow') : 1, star: P('wand_star'), dodge: P('robe_shadow'), reroll: D('reroll', 0) + (st.roll ? 1 : 0), ember: P('robe_ember'), silver: P('robe_silver'), bolt: P('hat_storm'),
    st, heal: H.heal || 1, rage: H.rage || 1, four: !!H.four, focus: 1 + L('focus'), first: L('spark'), echo: L('echo'), brew: L('brew'), second: L('second'), grit: L('grit'), omen: L('omen'), ready: L('ready') };
}

// ---------- Поход ----------
const rngOf = (run, salt) => mulberry32(((run.seed >>> 0) * 7919 + (run.n * 8 + run.leg) * 104729 + salt * 15485863) >>> 0), pickOf = (a, r) => a[Math.floor(r() * a.length)];
// meta: { house, gear, less, own, wear, best, opened, all, runs, learn, n } — снимок гостиной на момент выхода; n — с какого места начать (не дальше пройденных)
function createRun(seed, meta) {
  const m = { house: 'dragon', gear: {}, less: {}, best: 0, opened: {}, runs: 0, ...(meta || {}) }; m.own = { wand_stick: 1, robe_rags: 1, ...(m.own || {}) }; m.wear = { ...(m.wear || RAGS) }; const M = statsOf(m), n = Math.max(0, m.n | 0);
  const run = { v: RUN_V, seed: seed || 1, meta: m, M, n, n0: n, leg: 0, at: 0, hp: M.hp, maxHp: M.hp, cards: {}, order: [], forms: { up: null, side: null, down: null }, pool: CARD_ORDER.filter((k) => isOpen(k, m)), xp: 0, lvl: 0, picks: 0, rolled: 0, took: 0, rerolls: 1 + (m.opened.reroll ? 1 : 0) + M.reroll, four: M.four, path: null, guard: 0, second: M.second > 0,
    sparks: 0, sent: 0, on: 0, points: 0, kills: 0, heads: 0, flung: 0, found: [], kept: 0, best: { k: null, n: 0 }, extra: 0, time: 0, vk: 0, dist: 0, places: 0, learn: { ...(m.learn || {}) }, tries: {}, tried: {}, jinx: false, jinxLeg: false, over: null,
    atDoor: false, doors: null, after: false, beaten: -1, got: {}, card: null, cardQ: [], dup: 0, dupIn: 0, mhp: M.hp };   // для «Продолжить»: у дверей привала (и какие двери); босс места побеждён; какие источники уже отдали находку; карточка, которую ещё не закрыли; искры за шестые дубли
  run.slots = run.forms; run.strong = (n ? CFG.SKIP_PAGES[0] + CFG.SKIP_PAGES[1] * (Math.min(n, 3) - 1) : 0) + (M.st.page ? 1 : 0); run.picks += M.ready + run.strong + (m.runs ? 1 : 0); for (let i = 0; i < n; i++) run.dist += PLACES[PLACE_ORDER[i % 3]].exit; run.d0 = run.atD = run.dist; return run;   /* со второго похода страница ждёт прямо на пороге */
}
const has = (run, id) => run.cards[id] || 0, placeOf = (run) => PLACE_ORDER[run.n % 3], lapOf = (run) => Math.floor(run.n / 3) + 1;
const partsOf = (run) => ({ core: has(run, 'core'), runes: has(run, 'runes'), eye: has(run, 'eye'), lvl: gearOf(run.meta, 'wand'), wand: wornOf(run.meta, 'wand') });
const depth = (run, s) => run.n + Math.min(0.99, s / 112);       // сколько мест пройдено, дробью
// Трудность: у каждого места первого курса свой множитель здоровья и удара, курс умножает ещё раз; внутри места растёт к боссу
const rowOf = (T, n) => { const lap = Math.floor(n / 3), k = n % 3; return lap < T.length ? T[lap][k] : T[T.length - 1][k] * Math.pow(CFG.K_LAP, lap - T.length + 1); }, payOf = (n) => CFG.PAY[n % 3] * Math.pow(CFG.PAY_LAP, Math.floor(n / 3));
const kAt = (n) => (n < 0 ? CFG.K0 : rowOf(CFG.K, n)), hardOf = (d) => { const n = Math.floor(d + 1e-9), u = d - n, a = n ? kAt(n) * CFG.K_IN : CFG.K0, K = a + (kAt(n) - a) * Math.pow(u, CFG.K_P); return { k: K, hp: K, v: Math.min(CFG.V_MAX, Math.pow(K, CFG.V_K)), dmg: Math.pow(K, CFG.K_DMG), tm: Math.min(CFG.T_MAX, Math.pow(K, CFG.T_K)) }; };
function gunStats(run) {
  const n = (k) => has(run, k), s = FX.eye[n('eye')], M = run.M, f = 1;
  return { ...WAND, dmg: WAND.dmg * FX.core[n('core')] * M.dmg * M.spark, mag: Math.round(WAND.mag * FX.runes[n('runes')]), rpm: WAND.rpm * M.rpm * (1 + FX.haste * n('haste')), spread: WAND.spread * M.spread, fast: WAND.fast * f, slow: WAND.slow * f, headMul: CFG.HEAD_MUL * (1 + (s - 1) * 0.55) * M.head, assist: s * M.focus, pierce: n('pierce') > 0, through: n('pierce') ? 3 : 1 };
}
const powOf = (run) => run.M.dmg * (1 + 0.10 * has(run, 'core') + 0.06 * run.lvl);   // сила взмаха, слов, стража и взрывов растёт вместе с палочкой и уровнем
const wordPow = (run, r) => RANK[clampN(r + run.M.rankUp, 1, 3) - 1] * (r + run.M.rankUp > 3 ? 1.2 : 1) * run.M.word * (1 + FX.storm * has(run, 'storm')) * powOf(run);
const flickMax = (run) => run.M.flicks + run.extra, flickT = (run) => CFG.FLICK_T * Math.pow(FX.flick, has(run, 'flick')) / run.M.flickK;
const wordsOf = (run) => DIRS.filter((d) => run.forms[d]).map((d) => ({ id: run.forms[d], r: has(run, run.forms[d]), dir: d }));
const setForm = (run, dir, id) => { run.forms[dir] = id; run.slots = run.forms; };
function canTake(run, id) {
  const p = pageOf(id); if (p.word) { const cur = run.forms[p.dir], at = DIRS.find((d) => run.forms[d] === p.word); return !!WORDS[p.word] && DIRS.includes(p.dir) && (cur === p.word ? has(run, p.word) < 3 : !at); }   // слово живёт в одном направлении; чужое место занимает с заменой
  const c = CARDS[id]; if (!c || has(run, id) >= c.max || !run.pool.includes(id)) return false;
  if (id === 'potion') return run.hp < run.maxHp - 5; if (c.need) return c.need.every((w) => has(run, w)); if (id === 'storm') return wordsOf(run).length > 0; return true;
}
// Страницы книги. Набор зависит только от сида, участка, уровня и числа перебросов. Пока есть пустое направление, одна страница — новое слово; своё слово приходит рангом
function offer(run) {
  const r = rngOf(run, 31 + run.rolled * 7 + run.lvl * 101 + run.took * 977), rare = run.rareNext || (run.strong > 0 ? 'rare' : false), hush = !!(run.path && run.path.hush), out = [], N = run.M.pick + (run.four ? 1 : 0), w = CFG.RARITY.map((q, i) => (i ? q * (1 + (run.n + run.M.omen) * (i === 2 ? 0.9 : 0.5)) : rare ? 0 : q)); if (rare === 'boss') w[1] *= 0.25;
  const mine = wordsOf(run), free = DIRS.filter((d) => !run.forms[d]), fresh = WORD_ORDER.filter((id) => !mine.some((q) => q.id === id)), push = (id) => { if (!out.includes(id) && canTake(run, id)) out.push(id); };
  if (free.length && fresh.length) for (let k = mine.length ? 1 : Math.min(2, N - 1); k > 0 && fresh.length; k--) push(fresh.splice(Math.floor(r() * fresh.length), 1)[0] + ':' + pickOf(free, r));
  const up = mine.filter((q) => q.r < 3); if (up.length && r() < (rare ? 0.9 : 0.45)) { const q = pickOf(up, r); push(q.id + ':' + q.dir); } if (!free.length && fresh.length && r() < 0.22) push(pickOf(fresh, r) + ':' + pickOf(DIRS, r));   // изредка — замена
  for (let guard = 0; out.length < N && guard < 200; guard++) { let t = r() * (w[0] + w[1] + w[2]), k = 0; while (k < 2 && t > w[k]) { t -= w[k]; k++; } const pool = run.pool.filter((id) => CARDS[id].r === k && canTake(run, id) && !out.includes(id) && !(hush && SPARKY.has(id))); if (pool.length) out.push(pickOf(pool, r)); }
  return out.slice(0, N);
}
function reroll(run) { if (run.rerolls <= 0) return false; run.rerolls--; run.rolled++; return true; }
const healRun = (run, n) => { const a = run.hp; run.hp = Math.min(run.maxHp, run.hp + n * run.M.heal); return run.hp - a; };
function give(run, id) {
  const p = pageOf(id); if (p.word) { const old = run.forms[p.dir]; if (old && old !== p.word) { delete run.cards[old]; delete run.cards[old + ':' + p.dir]; } setForm(run, p.dir, p.word); const n = old === p.word ? has(run, p.word) + 1 : 1; run.cards[p.word] = run.cards[id] = n; run.order.push(id); return; }
  run.cards[id] = has(run, id) + 1; run.order.push(id); if (id === 'amulet') { run.maxHp += FX.amulet; run.hp += FX.amulet; }
}
function take(run, id) { if (!canTake(run, id)) return false; const n = takeN(run, id); run.picks--; run.rolled = 0; run.took++; run.rareNext = false; run.four = false; if (run.strong > 0) run.strong--; if (id === 'potion') healRun(run, FX.potion); else for (let i = 0; i < n; i++) give(run, id); return true; }
// Сколько раз ляжет страница, если взять её сейчас: сильная (run.strong > 0, порог похода не из замка) — дважды, пока позволяет предел
function takeN(run, id) { if (id === 'potion') return 1; const p = pageOf(id), strong = run.strong > 0; if (p.word) { const cur = run.forms[p.dir] === p.word ? has(run, p.word) : 0; return (strong || (run.M.st.rank && !cur)) && cur + 2 <= 3 ? 2 : 1; } return strong && has(run, id) + 2 <= CARDS[id].max ? 2 : 1; }
const xpNeed = (run) => CFG.XP[0] + CFG.XP[1] * run.lvl;
// Двери привала: знак и, если есть, условие опасности. На первых трёх местах дверей две (или сколько стоит в месте), глубже — три
function doorsOf(run, P) {
  const r = rngOf(run, 57), list = THEMES[P.id] || THEMES.castle, D = P.doors[run.leg - 1] || [], n = Math.max(2, Math.min(D.length || 2, run.n >= 3 ? 3 : D.length || 2)), signs = SIGNS.filter((q) => (q !== 'potion' || run.hp < run.maxHp * 0.85) && (q !== 'portrait' || run.leg === 1 || run.n > 0)), out = [];
  for (let i = 0; i < n; i++) { const sign = signs.splice(Math.floor(r() * signs.length), 1)[0], risky = sign !== 'skull' && sign !== 'portrait' && r() < 0.3 + 0.08 * run.n; out.push({ door: D.length ? (P.mark && P.mark.doors ? P.mark.doors.indexOf(D[i % D.length]) : i) : i, sign, mod: risky ? pickOf(MOD_ORDER, r) : null, theme: pickOf(list, r).id }); }
  if (!run.meta.runs && run.leg === 1 && !run.n) { const j = out.findIndex((q, i) => i && q.sign === 'chest'); if (j > 0) { out[j].sign = out[0].sign; if (out[j].sign === 'skull' || out[j].sign === 'portrait') out[j].mod = null; } out[0].sign = 'chest'; out[0].mod = null; }   // в первом походе за первой дверью всегда вещь
  return out;
}

// Встречи участка: метка на пути, состав по весу, откуда выходят. Толпа растёт плавно от входа к боссу; полное вступление с уроками — только в первом походе
function planLeg(run, P) {
  const r = rngOf(run, 11), leg = run.leg, a = leg ? P.stops[leg - 1] : 0, b = leg < P.stops.length ? P.stops[leg] : P.boss, p = run.path || {}, mod = MODS[p.mod] || {}, list = THEMES[P.id] || THEMES.castle, G = [], L = !leg && !run.n && !run.meta.runs ? ['side', 'combo', 'parry'].filter((k) => run.learn[k]) : [], used = new Set(), a0 = a + (leg ? 1.5 : L.length ? 3 : 4.5), chase = leg && !L.length && P.doors[leg - 1] && P.doors[leg - 1][0].s > a ? CHASE_OF[P.id] || 'runner' : null;   // уроки: одинокая мантия вместо встречи; без уроков первая встреча ждёт на шестом метре
  // Где на участке можно воевать: от привала до 10,5 м перед следующим, кроме тихого места (calm) и проёма двери [d − 7, d + 1] — косяк закрывает обзор. До двери воюют с теми, кто вышел до неё
  const d0 = leg && P.doors[leg - 1] && P.doors[leg - 1][0].s > a ? P.doors[leg - 1][0].s : null, lim = leg < P.stops.length && P.doors[leg] ? P.doors[leg][0].s - 1 : 1e9, cut = []; if (d0 !== null) cut.push([d0 - 7, d0 + 1]); if (P.calm && P.calm[1] > a && P.calm[0] < b) cut.push(P.calm);
  let segs = [[a0, b - 10.5]]; for (const c of cut) segs = segs.flatMap(([u, v]) => [[u, Math.min(v, c[0])], [Math.max(u, c[1]), v]]); segs = segs.filter(([u, v]) => v - u >= 3); if (!segs.length) segs = [[a0, a0]];
  const total = segs.reduce((q, [u, v]) => q + v - u, 0), n0 = Math.max(total >= 8 ? 2 : 1, 1 + Math.round(total / CFG.GROUP[2])), n = L.length ? Math.max(n0, L.length + 1) : n0, where = (t) => { for (const [u, v] of segs) { if (t <= v - u + 1e-6) return u + t; t -= v - u; } return segs[segs.length - 1][1]; };
  for (let i = 0; i < n; i++) {
    const at = where(total * (n > 1 ? i / (n - 1) : 0)), pre = d0 !== null && at < d0, lm = pre ? d0 - 0.5 : lim, u = at / P.length, H = hardOf(run.n + u * CFG.GROUP_IN), first = L.length > 0 && i <= L.length, open = list.filter((t) => t.from <= u + (run.meta.runs ? 0.17 : 0.02)), th = (i === 1 && p.theme && list.find((t) => t.id === p.theme)) || (first ? list[0] : pickOf(open, r));   /* со второго похода составы открываются раньше: начало не повторяется */
    let w = (CFG.GROUP[0] + CFG.GROUP[1] * at) * (1 + CFG.GROUP[3] * Math.min(run.n, 6)) * (mod.n || 1) * (i === n - 1 && n > 1 ? 1.1 : 0.9 + r() * 0.2); if (chase && !i) w = Math.max(w * 0.4, w - (CFG.CHASE[2] + 0.5) * FOES[chase].xp);   /* вес погони вынут из первой встречи: всего врагов на участке столько же */ const units = [], lesson = L[i];
    while (w > 0.3 && units.length < CFG.GROUP_MAX) { let t = r(), type = Object.keys(th.mix)[0]; for (const [k, q] of Object.entries(th.mix)) { if (t < q) { type = k; break; } t -= q; } if ((FOES[type].tough && units.filter((q) => FOES[q].tough).length >= 1 + (run.n > 2)) || FOES[type].xp > w + 1.4 || (FOES[type].shoot && units.filter((q) => FOES[q].shoot).length >= 2)) type = Object.keys(th.mix).reduce((x, y) => (FOES[y].xp < FOES[x].xp ? y : x)); units.push(type); w -= FOES[type].xp; }
    if (lesson) { units.length = 0; units.push('walker'); } units.sort((x, y) => FOES[x].xp - FOES[y].xp + (r() - 0.5) * 1.5);
    const near = P.spawns.filter((q) => q.kind !== 'far' && q.s > at + 7.5 && q.s < Math.min(at + 19, b + 4, lm)), far = P.spawns.filter((q) => q.kind === 'far' && q.s > at + (pre ? 5 : 15) && q.s < Math.min(at + 34, lm)), any = { s: Math.min(at + 25, P.length + 6, lm - 0.5), x: pathX(P, Math.min(at + 25, lm - 0.5)), y: 0, kind: 'far' };
    let t = 0; const q = units.map((type, k) => { const d = FOES[type], fit = d.tough || d.plate || d.shell || lesson ? [] : near.filter((z) => (z.y > 1 ? d.weave || d.fly : true)); let sp = fit.length && (d.weave ? r() < 0.75 : r() < 0.35) ? pickOf(fit, r) : far.length ? pickOf(far, r) : any; if (sp !== any && used.has(sp) && r() < 0.6) sp = far.length ? pickOf(far, r) : any; used.add(sp); t += k ? (d.fly || d.xp < 0.7 ? 0.5 : 1) * CFG.WAVE_T[0] + r() * CFG.WAVE_T[1] : 0; return { t, type, sp }; });
    const elite = !lesson && ((p.sign === 'skull' && !pre && !G.some((g) => g.elite)) || (run.n > 0 && r() < CFG.ELITE[2])) ? pickOf(ELITES, r) : null; if (elite) { const k = q.findIndex((u2) => !FOES[u2.type].tough && !FOES[u2.type].fly && FOES[u2.type].xp >= 1); if (k >= 0) q[k].elite = elite; else q.push({ t: t + 0.6, type: 'walker', sp: far.length ? pickOf(far, r) : any, elite }); }   /* за дверью с черепом элита ждёт в первой же встрече: награда — с неё */
    G.push({ at, theme: th.id, q, n: q.length, hp: H.hp * (mod.hp || 1) * CFG.LEG[Math.min(leg, 2)], v: H.v * (mod.v || 1), dmg: H.dmg, id: leg * 10 + i, done: false, left: q.length, t0: 0, last: 0, lesson, elite: !!elite });
  }
  if (chase) { const d = FOES[chase], k = CFG.CHASE[2] + (r() < 0.5 ? 1 : 0), H = hardOf(run.n + a / P.length * CFG.GROUP_IN), q = []; for (let i = 0; i < k; i++) { const s = d0 + CFG.CHASE[0] + (CFG.CHASE[1] - CFG.CHASE[0]) * i / (k - 1); q.push({ t: i * 0.25, type: chase, sp: { s, x: pathX(P, s) + (i % 2 ? 0.5 : -0.5), y: d.fly ? 1.4 : 0, kind: 'far' } }); }
    G.unshift({ at: a, theme: list[0].id, q, n: k, hp: H.hp * (mod.hp || 1) * CFG.LEG[Math.min(leg, 2)], v: H.v * (mod.v || 1), dmg: H.dmg, id: leg * 10 + 9, done: false, left: k, t0: 0, last: 0, lesson: undefined, elite: false, chase: true }); }   /* погоня: быстрые выбегают из-за двери, как только она открылась, — после привала не пусто */
  return G;
}

// ---------- Место ----------
function createPlace(run) {
  { const M = statsOf(run.meta); run.lore = loreOf(run.meta, run.n); M.hp = Math.round(M.hp * (1 + run.lore)); if (run.mhp !== undefined && M.hp !== run.mhp) { const d = M.hp - run.mhp; run.maxHp += d; run.hp = clampN(run.hp + Math.max(0, d), 1, run.maxHp); } run.M = M; run.mhp = M.hp; dupPay(run); if (run.atD !== undefined) run.dist = run.atD; if (run.jinxLeg) run.jinx = true; run.slots = run.forms; }   /* метры считаются от той же точки, что и место героя (run.at): повтор участка их не набегает; спор, принятый на этом участке, снова в силе */   /* снимок мог быть собран из начала участка и «кармана» (pocket): надетое пересчитывается, искры за дубли доплачиваются */
  const P0 = PLACES[placeOf(run)], P = !run.atDoor && !run.after && run.via !== undefined && run.via !== null && run.leg > 0 ? viaDoor(P0, (P0.doors[run.leg - 1] || [])[run.via]) : P0, g = gunStats(run), s0 = run.at || 0;
  const W = { run, P, place: P.id, lap: lapOf(run), rnd: rngOf(run, 3), t: 0, clk: 0, base: s0, px: pathX(P, s0), fy: floorAt(P, s0), v: 0, foot: 0, mode: 'walk', walked: 0, stood: 0, z: [], nid: 1, ev: [], q: [], groups: [], junk: [], orbs: [], fuses: [], props: [], zones: [], boss: null, open: false, stop: null, sign: null, signs: 0, beast: null, thorn: null, deal: null, card: null, duel: null, lesson: null,
    aim: { yaw: 0, pitch: -0.02 }, hold: false, heldT: 0, freeT: 0, gun: g, ammo: g.mag, cd: 0, reload: 0, reloadT: 0, kick: 0, fresh: 0, fury: 0, furyT: 0, slow: 0, slowCd: 0, free: 0, casts: 0,
    flicks: flickMax(run), flickMax: flickMax(run), flung: 0, charge: null, parry: null, danger: null, style: { k: null, x: 1, t: 0 }, sh: null, shCd: 0, hush: 0, halt: 0, jinx: !!run.jinx, mute: false, web: 0, lock: 0, grab: null, in: { x: 0, y: 0, pts: [], d: [], hist: [] },
    shield: false, dodge: 0, safe: 0, slots: [null, null], ring: [], rage: 0, weary: 0, shots: 0, hits: 0, done: null, shapes: simShapes, target: null, look: 0, cold: 0, H: hardOf(depth(run, s0)) };
  { const best = +run.meta.best || 0, at = s0 + best - run.dist; W.record = best > 0 && !run.rec && at > s0 && at <= P.exit ? at : null; }   /* метка рекорда на пути этого места */
  W.haz = P.haz.map((h, i) => { const s = h.at ? h.at[1] : (h.s0 + h.s1) / 2, fy = floorAt(P, s); return { id: i + 1, kind: h.kind, s0: h.s0, s1: h.s1, s, x: h.at ? h.at[0] : h.x, side: h.side || 0, y: (h.at && h.at.length > 2 ? h.at[2] : h.y) - fy, fy, w: h.s1 - h.s0, r: h.r || 1.2, part: h.part || null, dead: false, t: 0 }; });   // y в файле места абсолютная; здесь — над своим полом (fy)
  // «Продолжить»: после босса — у открытого выхода, без босса и встреч; у дверей — привал с теми же дверьми, без лечения и наград; иначе участок с начала
  if (run.after) { W.open = true; W.gate = 1e9; W.door0 = null; } else if (run.atDoor && run.doors) { W.gate = 1e9; W.door0 = null; W.mode = 'stop'; W.stop = stopOf(W, 0, [], 0); W.stop.seen = true; } else startLeg(W);
  if (run.card) { W.card = run.card; W.cards = (run.cardQ || []).slice(); } return W;
}
// Привал: двери из run.doors, у каждой — куда смотреть
function stopOf(W, heal, gifts, sent) { const run = W.run, P = W.P, D = PLACES[W.place].doors[run.leg - 1] || [], doors = run.doors.map((d) => ({ ...d })); doors.forEach((d, i) => { const q = D[i % (D.length || 1)] || { x: (i - (doors.length - 1) / 2) * 2.4, s: W.base + 9, y: 0, h: 3.6 }, g = angles(W, q.x, floorAt(P, q.s) + (q.y || 0) + q.h * 0.5, q.s); d.x = q.x; d.s = q.s; d.yaw = g[0]; d.pitch = g[1]; }); return { i: run.leg - 1, heal, gifts, sent, doors, aim: -1, t: 0 }; }
function startLeg(W) {
  const run = W.run, P = W.P, leg = run.leg, a = leg ? P.stops[leg - 1] : 0, b = leg < P.stops.length ? P.stops[leg] : P.boss, r = rngOf(run, 77); W.shield = has(run, 'ward') > 0 || !!run.M.st.ward; W.dodge = Math.floor(run.M.dodge) + (r() < run.M.dodge % 1 ? 1 : 0); W.legSparks = run.sparks; W.groups = W.groups.filter((g) => !g.done).concat(planLeg(run, P)); W.mute = !!(run.path && run.path.hush); W.gate = leg < P.stops.length && P.doors[leg] ? P.doors[leg][0].s : 1e9; W.door0 = leg && P.doors[leg - 1] && P.doors[leg - 1][0].s > a ? P.doors[leg - 1][0].s : null;
  for (const p of P.props) if (p.s >= a && p.s < b && p.s > W.base - 1) { if (p.kind === 'key') W.props.push(keyAt(W, p.x, p.y || 2.3, p.s)); else if (PROPS[p.kind]) W.props.push(propAt(W, p.kind, p.x, p.s, p.y || 0)); }
  const spot = (kind, n) => { for (let i = 0, g = 0; i < n && g < 60; g++) { const s = a + 8 + r() * (b - a - 14), x = pathX(P, s) + (r() < 0.5 ? -1 : 1) * (1.6 + r() * 0.6); if (P.solids.some(([u, v, q]) => Math.hypot(u - x, v - s) < q + 0.4) || W.props.some((q) => Math.hypot(q.x - x, q.s - s) < 1.6) || inVoid(W, x, s)) continue; W.props.push(kind === 'key' ? keyAt(W, 0, 2.4, s) : propAt(W, kind, x, s, 0)); i++; } };
  { const pa = run.path, d1 = W.door0; W.pay = pa && pa.sign && !pa.paid && leg ? (d1 !== null ? d1 : a) + 1 : null; }   /* награда двери — сразу за ней, на первом шаге: страница, монеты и вещь */
  spot('pot', has(run, 'pots') * 2); spot('chest', has(run, 'scout')); if ((has(run, 'scout') || run.M.st.key) && !W.props.some((q) => q.kind === 'key')) spot('key', 1);
}
const keyAt = (W, x, h, s, y = h + floorAt(W.P, s)) => ({ id: W.nid++, src: 'key' + Math.round(s * 10), kind: 'key', x, y, s, x0: x, y0: y, s0: s, t: -1, hp: 1, dead: false, fy: floorAt(W.P, s) });
const propAt = (W, kind, x, s, h) => ({ id: W.nid++, src: kind + Math.round(s * 10), kind, x, y: floorAt(W.P, s) + h, s, fy: floorAt(W.P, s), hp: PROPS[kind].hp, dead: false, state: '', st: 0, T: 0, vx: 0, vy: 0, vs: 0 });   // y у предмета — низ, от нуля места (как было у котла)
function emit(W, k, o) { W.ev.push(Object.assign({ k, t: W.t }, o)); }

function spawn(W, type, sp, g, elite) {
  const d = FOES[type], r = W.rnd, m = g || { hp: 1, v: 1, dmg: 1, id: -1 }, eh = (elite ? CFG.ELITE[0] : 1) * (d.boss ? 1 : CFG.FOE_HP);
  const z = { id: W.nid++, type, d, g: m.id, x: sp.x + (r() - 0.5) * 0.5, y: sp.y || 0, s: sp.s + (r() - 0.5) * 0.8, y0: sp.y || 0, fy: floorAt(W.P, sp.s), vx: 0, vy: 0, vs: 0, hp: d.hp * m.hp * eh, hp0: d.hp * m.hp * eh, helmet: (d.helmet || 0) * m.hp, shell: (d.shell || 0) * m.hp, state: 'walk', st: 0, T: 0, low: !!d.low, dmg: d.dmg * m.dmg * CFG.DMG, age: 0, from: sp.kind || 'far', elite: elite || null, crack: 0, fw: null,
    v: d.v * m.v * (d.boss ? 1 : CFG.FOE_V) * (0.9 + r() * 0.22), slow: 0, burn: 0, bd: 0, ice: 0, slot: -1, ring: -1, lane: (r() - 0.5) * 2.2, ph: r() * 6.28, look: Math.floor(r() * 1e6), throws: 0, calls: 0, duels: 0, open: 0, push: 0, hop: 0.6 + r() * 0.6, hy: d.fly ? 1.15 + r() * 0.75 : 0, shootT: d.shoot ? 1.2 + r() * 2 : 0 };
  if (z.y > 1 && !d.fly) { z.state = 'window'; z.enter = 0.55; } if (d.fly && z.y < 0.5) z.y = z.hy; if (d.boss) { z.state = 'entry'; W.boss = z; }
  W.z.push(z); emit(W, 'spawn', { id: z.id, type, from: z.from, elite: z.elite }); return z;
}

// Формы для попадания в симуляторе. Игра подставляет W.shapes по настоящим костям модели; порядок и имена частей те же: [0] — голова, [1] — корпус.
const cap = (part, ax, ay, as, bx, by, bs, r) => ({ part, ax, ay, as, bx, by, bs, r }), ball = (part, x, y, s, r) => cap(part, x, y, s, x, y, s, r);
function simShapes(z) {
  const h = z.d.h, k = h / 1.8, sw = Math.sin(z.ph + z.s * 2.2) * 0.05, x = z.x, y = z.y + z.fy, s = z.s, f = z.d.form;
  if (f === 'book') return [ball('torso', x, y, s, 0.27), ball('torso', x, y, s, 0.27)];
  if (z.state === 'fly' || z.state === 'stuck') return [ball('head', x, y + h * 0.5, s, 0.3 * k + 0.08), ball('torso', x, y + h * 0.5, s, 0.3 * k + 0.08)];
  if (f === 'spider') return [ball('head', x, y + h * 0.52, s - h * 0.55, 0.17 * h + 0.06), ball('torso', x, y + h * 0.60, s + h * 0.35, 0.36 * h + 0.06)];
  if (z.state === 'down') return [ball('head', x, y + 0.24 * k, s - 0.5 * k, CFG.HEAD_R), cap('torso', x, y + 0.2 * k, s - 0.3 * k, x, y + 0.2 * k, s + 0.5 * k, 0.22 * k)];
  if (f === 'stone' || f === 'horse') return [ball('head', x, y + h * 0.86, s - (f === 'horse' ? 0.18 : 0), 0.105 * h + 0.03), cap('torso', x, y + h * 0.62, s, x, y + h * 0.18, s, 0.16 * h + 0.02)];
  if (z.low) return [ball('head', x + sw, y + 0.40 * k, s - 0.52, CFG.HEAD_R), cap('torso', x, y + 0.27 * k, s - 0.34, x, y + 0.2 * k, s + 0.3, 0.22 * k), cap('legs', x, y + 0.14 * k, s + 0.35, x, y + 0.12 * k, s + 1.0, 0.15 * k)];
  return [ball('head', x + sw, y + 1.64 * k, s - 0.1, CFG.HEAD_R * (z.d.boss ? 1.25 : 1)), cap('torso', x + sw * 0.5, y + 1.38 * k, s, x, y + 0.95 * k, s, 0.23 * k), cap('legs', x, y + 0.85 * k, s, x, y + 0.12 * k, s, 0.18 * k)];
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
const eye = (W) => [W.px, CFG.EYE + W.fy, W.base];
function angles(W, x, y, s) { const dx = x - W.px, dy = y - CFG.EYE - W.fy, ds = Math.max(0.05, s - W.base); return [Math.atan2(dx, ds), Math.atan2(dy, Math.hypot(dx, ds)), Math.hypot(dx, dy, ds)]; }
const hittable = (z) => z.state !== 'dead' && z.state !== 'hidden', alive = (W) => W.z.filter(hittable), propR = (p) => PROPS[p.kind].r, standing = (z) => hittable(z) && z.state !== 'fly' && z.state !== 'hang' && z.state !== 'stuck' && z.state !== 'window';
const closeN = (W, R) => alive(W).filter((z) => z.s - W.base < R).length;
const midOf = (b) => (b.d ? [b.x, b.fy + b.y + b.d.h * (b.state === 'down' ? 0.15 : 0.5), b.s] : b.back !== undefined || !PROPS[b.kind] ? [b.x, b.y, b.s] : [b.x, b.y + PROPS[b.kind].h * 0.5, b.s]);   // середина тела или предмета; у летящего снаряда (junk: проклятие босса, свеча, паутина) — он сам

function trace(W, o, d, skip) {
  let best = null;
  for (const z of W.z) { if (!hittable(z) || (skip && skip.includes(z.id))) continue; for (const c of W.shapes(z)) { const t = rayCapsule(o, d, c); if (t >= 0 && (!best || t < best.t - (c.part === 'head' ? 0.2 : 0))) best = { t, z, part: c.part }; } }
  for (const b of W.props) { if (b.dead || b.s < W.base - 0.5 || (b.kind === 'key' && b.t < 0)) continue; const low = b.kind === 'key' ? b.y : b.y + 0.25, t = rayCapsule(o, d, { ax: b.x, ay: low, as: b.s, bx: b.x, by: b.kind === 'key' ? low : b.y + PROPS[b.kind].h, bs: b.s, r: propR(b) }); if (t >= 0 && (!best || t < best.t)) best = { t, prop: b }; }
  for (const j of W.junk) { if (j.dead || j.back) continue; const t = rayCapsule(o, d, ball('', j.x, j.y, j.s, 0.42)); if (t >= 0 && (!best || t < best.t)) best = { t, junk: j }; }
  return best;
}

// ---------- Урон ----------
// info: p, d — точка и направление; push — отброс, м; blast — взрыв; burn — тление (без событий); word — слово; spark — искра палочки; how — чем убит (для стиля, звука и обломков);
// v — скорость удара [vx, vy, vs]; n — нормаль [nx, ns]; quiet — без события hit
function hurt(W, z, dmg, part, info) {
  if (W.run.lore) dmg *= 1 + W.run.lore;   /* «Знаток места» */
  if (z.state === 'dead') return 0;
  const g = W.gun, d = z.d; let real = dmg, armor = false;
  if (info.spark && z.elite === 'mirror') { emit(W, 'mirror', { id: z.id, p: info.p }); return 0; }
  if (z.ice > 0 && !info.burn && !info.ice) shatter(W, z, info); if (z.state === 'dead') return 0;
  if (part === 'head') { if (z.helmet > 0 && !info.blast) { z.helmet -= dmg * (g.pierce ? 2.6 : 1); armor = true; real = g.pierce ? dmg * 0.6 : 0; if (z.helmet <= 0) emit(W, 'helmet', { id: z.id }); } else real = dmg * g.headMul * (d.boss ? 0.72 : 1); }
  else if (part === 'legs') real = dmg * CFG.LEG_MUL;
  else if (d.plate && info.spark) { armor = !g.pierce; real = dmg * (g.pierce ? 0.85 : CFG.PLATE_MUL); }
  if (z.shell > 0 && !info.burn) { z.shell -= dmg * (info.spark ? 1 : 2.2); if (info.spark && !g.pierce) { real *= CFG.PLATE_MUL; armor = true; } if (z.shell <= 0) emit(W, 'crack', { id: z.id, shell: true }); }
  if (z.lesson && !z.ctx && info.spark && W.run.learn[z.lesson]) real = Math.min(real, Math.max(0, z.hp - z.hp0 * 0.34));   // учебную мантию искры только толкают, пока жест не сделан
  if (d.boss) real *= (info.spark ? CFG.BOSS_SPARK : 1) * (z.open > 0 ? CFG.BOSS_OPEN : 1) * (z.state === 'wind' ? 1.5 : 1); else if (W.rage) real *= 1 + CFG.RAGE_HURT * W.rage + W.weary;
  if (z.state === 'hang' || z.state === 'stuck') real *= CFG.FLOAT_MUL; else if (z.state === 'down') real *= CFG.DOWN_MUL;
  if (info.spark && part === 'head' && W.run.M.st.daze && !z.dazed && !d.boss && !d.tough && !z.lesson && z.state === 'strike' && !z.did) { z.dazed = true; releaseSlot(W, z); z.state = 'back'; z.st = 0; z.rush = false; emit(W, 'stagger', { id: z.id, p: info.p || midOf(z) }); }   /* ступень шляпы: искра в голову сбивает замах, раз на врага */
  const rel = d.boss || !info.spark ? 1 : clampN(real / (z.hp0 * CFG.STAG_HP), CFG.STAG_MIN, 1); z.hp -= real; z.slow = Math.min(1, z.slow + (info.burn ? 0 : d.boss ? 0.04 : d.tough ? 0.15 : CFG.STAGGER) * (part === 'head' ? 1.2 : 1) * rel);
  if ((d.tough || z.elite === 'anchor') && z.crack < 1 && !info.burn) { z.crack = Math.min(1, z.crack + real / (z.hp0 * CFG.CRACK)); if (z.crack >= 1) emit(W, 'crack', { id: z.id }); }
  if (!d.boss && info.push && standing(z) && z.state !== 'strike') {   // замахнувшегося искры не сдвигают: удар придёт, его надо отразить
     const far = info.blast ? 1 : clampN((CFG.PUSH_END - (z.s - W.base)) / 9, 0, 1), lim = d.tough ? CFG.PUSH_TOUGH : info.blast ? CFG.PUSH_BLAST : CFG.PUSH_MAX; z.push = Math.max(z.push, Math.min(z.push + info.push * (part === 'torso' ? 1 : 0.6) * far * rel, lim) * (1 - W.rage)); }   // издалека искра не толкает, а разъярённого — почти совсем
  if (info.spark) W.flicks = Math.min(W.flickMax, W.flicks + CFG.FLICK_SPARK);
  if (!info.burn && !info.quiet) emit(W, 'hit', { id: z.id, part, armor, dmg: real, p: info.p, d: info.d, blast: info.blast, word: info.word });
  if (z.hp <= 0) kill(W, z, part, info); return real;
}
function shatter(W, z, info) {     // лёд раскалывается от любого удара: о стену — вдребезги, от молнии — осколки по соседям
  const run = W.run, r = Math.max(1, has(run, 'glacies')), wall = info.how && info.how !== 'wand', arc = info.word === 'fulmen', D = WORDS.glacies.break * wordPow(run, r) * (arc ? (has(run, 'shatter') ? FX.shatter : 1.3) : wall ? 1.5 : 1); z.ice = 0; emit(W, 'shatter', { id: z.id, x: z.x, y: z.y + z.fy + z.d.h * 0.5, s: z.s, how: arc ? 'arc' : wall ? 'wall' : 'hit' });
  hurt(W, z, D * (z.d.boss ? 1.5 : 1), 'torso', { blast: true, ice: true, word: 'glacies', how: 'word', d: [0, 0.3, 0.6], push: 0.4 });
  if (arc || wall || r > 1) for (const o of alive(W)) if (o !== z && Math.hypot(o.x - z.x, o.s - z.s) < (arc ? (has(run, 'shatter') ? 4.2 : 2.6) : 2.2)) hurt(W, o, D * 0.45, 'torso', { blast: true, ice: true, word: 'glacies', how: 'word', d: [0, 0.2, 0.4], push: 0.3 });
}
/* сколько врагов сейчас замахнулось (кроме z); замок первого курса: больше HIT0[1] разом не замахиваются */
const windsOf = (W, z) => { let n = 0; for (const q of W.z) if (q !== z && q.state !== 'dead' && ((q.state === 'strike' && !q.did) || q.state === 'wind')) n++; return n; }, calm = (W, z) => W.run.n === 0 && windsOf(W, z) >= CFG.HIT0[1];
function releaseSlot(W, z) { if ((z.state === 'strike' && !z.did) || z.state === 'wind') emit(W, 'windoff', { id: z.id, zid: z.id, ranged: z.state === 'wind' }); const i = W.slots.indexOf(z.id); if (i >= 0) W.slots[i] = null; const k = W.ring.indexOf(z.id); if (k >= 0) W.ring[k] = null; z.ring = -1; z.slot = -1; return -1; }   // и у врага, и в списке: иначе на одном месте дерутся двое
const STYLE_OF = { wall: 'smash', floor: 'smash', ceil: 'smash', door: 'smash', solid: 'smash', slam: 'slam', body: 'strike', prop: 'strike', void: 'void', lamp: 'lamp', glass: 'glass', fire: 'fire', shelf: 'shelf', web: 'web', spike: 'spike', reflect: 'reflect', boom: 'boom', word: 'word', topple: 'topple', guard: 'guard' };
const busy = (W, g) => W.z.some((z) => z.g === g.id && z.state !== 'dead') || W.q.some((q) => q.g && q.g.id === g.id);   // встреча ещё идёт: кто-то из неё жив или не вышел
function kill(W, z, part, info) {
  const head = part === 'head', run = W.run, d = z.d, how = info.how || (info.burn ? 'fire' : info.blast ? 'boom' : 'wand'), v = info.v || (z.state === 'fly' ? [z.vx, z.vy, z.vs] : [0, 0, 0]), n = info.n || [0, 0];
  if (z.elite === 'shade' && !z.twice) { z.twice = true; z.hp = z.hp0 * 0.6; z.v *= 1.3; z.burn = 0; z.ice = 0; z.crack = 0; if (z.state !== 'fly') { z.state = 'down'; z.st = 0; z.T = 1.1; } emit(W, 'shade', { id: z.id }); return; }   // хозяин-тень встаёт второй раз
  z.slot = releaseSlot(W, z); z.air = z.y > 0.05 && !z.pin; if (z.state !== 'fly') { z.vx = z.vs = 0; z.vy = Math.min(0, z.vy); } z.state = 'dead'; z.st = 0; z.ice = 0; z.fw = null; run.kills++; if (head) run.heads++; const G = W.groups.find((g) => g.id === z.g); if (G) G.left--;
  const sk = STYLE_OF[how] || null, S = W.style; if (sk) { if (sk !== 'guard') run.flung++; if (S.t <= 0) S.x = 1; else if (S.k !== sk) S.x = Math.min(CFG.STYLE_MAX, S.x + 1); S.k = sk; S.t = CFG.STYLE_T; if (S.x > run.best.n || !run.best.k) run.best = { k: sk, n: S.x }; emit(W, 'style', { name: sk, x: S.x, n: S.x }); W.flicks = Math.min(W.flickMax, W.flicks + (run.M.st.env && ENV_KILL.has(sk) ? 1 : CFG.FLICK_KILL)); if (run.M.leech) { const h = healRun(run, run.M.leech); if (h > 0.5) emit(W, 'heal', { n: h }); } }
  const sm = sk && S.t > 0 ? 1 + CFG.STYLE_K * (S.x - 1) : 1, ex = (z.elite ? CFG.ELITE[1] : 1) * sm * (how === 'void' ? run.M.voidK : 1);
  emit(W, 'kill', { id: z.id, type: z.type, part, head, x: z.x, y: z.y + z.fy + (z.low ? 0.4 : d.h * 0.6), s: z.s, xp: d.xp, p: info.p, d: info.d, blast: info.blast, burn: info.burn, word: info.word, how, vx: v[0], vy: v[1], vs: v[2], nx: n[0], ns: n[1], style: sk, elite: z.elite });
  earn(W, (CFG.SPARK * d.xp + (head ? 0.4 * CFG.SPARK : 0)) * payOf(run.n) * ex * (how === 'void' ? 2 : 1)); run.xp += d.xp * ex; if (W.mode !== 'boss' || !d.boss) while (run.xp >= xpNeed(run)) { run.xp -= xpNeed(run); run.lvl++; run.picks++; emit(W, 'level', { lvl: run.lvl }); }
  if (!W.beast) run.guard = Math.min(1, run.guard + d.xp / CFG.GUARD * run.M.guard * (1 + FX.calling * (has(run, 'calling') + (run.M.st.call ? 1 : 0))));
  const bm = has(run, 'burst'), K = powOf(run) * (d.h / 1.8); if (d.aflame) W.fuses.push({ t: 0.10, x: z.x, y: z.fy + z.y + 0.8, s: z.s, r: FX.burnerR, dmg: FX.burnerDmg * powOf(run), src: 'burner' }); if (head && bm && !info.blast) W.fuses.push({ t: 0.04, x: z.x, y: z.fy + (z.low ? 0.4 : d.h * 0.9), s: z.s, r: FX.burst[bm][0], dmg: FX.burst[bm][1] * K, src: 'head' });
  if (z.burn > 0 && has(run, 'ignis') > 2) for (const o of alive(W)) if (Math.hypot(o.x - z.x, o.s - z.s) < 2.4) ignite(W, o, 0.8);
  if (has(run, 'fury')) { W.fury = Math.min(FX.furyMax, W.fury + 1); W.furyT = FX.furyT; } if (has(run, 'wisps') && ++run.vk >= FX.wisps) { run.vk = 0; const h = healRun(run, FX.wispsHp); if (h > 0) emit(W, 'heal', { n: h }); }
  if (z.elite) findItem(W, 'elite', z); if (z.lesson) lessonEnd(W, z);
  if (d.boss) { W.q.length = 0; W.duel = null; for (const o of alive(W)) if (o !== z) { o.twice = true; hurt(W, o, 1e6, 'torso', { blast: true, how: 'end', d: [0, 0.4, 0.6] }); } for (const j of W.junk) j.dead = true; bossDown(W, z); }
}
const earn = (W, n) => { W.run.sparks += n * W.run.M.loot; };
function ignite(W, z, k = 1, dps) { if (z.d.aflame || z.state === 'dead') return; const r = Math.max(1, has(W.run, 'ignis')); z.burn = Math.max(z.burn, WORDS.ignis.T * k); z.bd = Math.max(z.bd, dps || WORDS.ignis.burn * wordPow(W.run, r)); }
function explode(W, x, y, s, src, r, dmg, how) {
  const RR = r || CFG.POT_R * (1 + FX.potR * has(W.run, 'pots')), D = dmg || CFG.POT_DMG * powOf(W.run); emit(W, 'boom', { x, y, s, src, r: RR });
  for (const z of alive(W)) { const dx = z.x - x, ds = z.s - s, m = Math.hypot(dx, ds); if (m > RR) continue; const k = 1 - 0.65 * m / RR, fire = z.burn > 0 && src === 'pot'; hurt(W, z, D * k * (fire ? 2 : 1), 'torso', { blast: true, push: (z.d.tough ? 1 : 3) * k, d: [dx / (m + 0.1), 0.7, ds / (m + 0.1)], word: src === 'cometa' || src === 'ignis' ? src : undefined, how: how || (src === 'pot' || src === 'burner' ? 'boom' : 'word'), v: [dx / (m + 0.1) * 6, 5, ds / (m + 0.1) * 6] }); if (src === 'ignis' || src === 'burner') ignite(W, z, 0.7); }
  for (const b of W.props) if (b.kind === 'pot' && !b.dead && !b.state && Math.hypot(b.x - x, b.s - s) < RR) b.fuse = b.fuse || 0.16;
}
const nearest = (W, p, n, R, skip) => alive(W).filter((z) => !skip.includes(z.id) && Math.hypot(z.x - p[0], z.s - p[2]) < R).sort((a, b) => Math.hypot(a.x - p[0], a.s - p[2]) - Math.hypot(b.x - p[0], b.s - p[2])).slice(0, n);
const chestOf = (W, z) => { const c = W.shapes(z)[1]; return [(c.ax + c.bx) / 2, (c.ay + c.by) / 2, (c.as + c.bs) / 2]; };

// ---------- Искра ----------
function bonusOf(W) {
  const run = W.run, M = run.M, h = run.hp / run.maxHp, n = W.gun.mag - W.ammo;
  return (W.fresh > 0 ? 1 + FX.breath * has(run, 'breath') : 1) * (has(run, 'last') && W.ammo <= W.gun.mag * FX.lastPart ? FX.last : 1) * (M.first && n <= 3 ? 1 + M.first : 1) * (h < 0.5 ? M.rage : 1) * (h < 0.4 ? 1 + M.grit : 1) * (W.v > 0.3 ? 1 + FX.stride * has(run, 'stride') : 1) * (run.potT > 0 ? 1.25 : 1);
}
function hitProp(W, p, dmg, at) {
  p.hp -= dmg; emit(W, p.kind === 'pot' ? 'clang' : 'knock', { p: at, id: p.id, kind: p.kind }); if (p.hp > 0) return;
  if (p.kind === 'pot') { p.fuse = p.fuse || 0.02; return; } breakProp(W, p, at);
}
// Предмет разбит (искрами или ударом): сундук отдаёт добычу, ключ — находку, канделябр — огонь
function breakProp(W, p, at, how) {
  if (p.dead) return; p.dead = true; p.state = ''; const run = W.run, at2 = at || [p.x, p.y + 0.3, p.s]; emit(W, 'break', { id: p.id, kind: p.kind, p: at2, how: how || 'wand' });
  if (p.kind === 'pot') return explode(W, p.x, p.y + 0.4, p.s, 'pot', how ? CFG.POT_R * 1.2 * (1 + FX.potR * has(run, 'pots')) : 0, how ? CFG.POT_DMG * (p.hot ? 2 : 1.3) * powOf(run) * run.M.smith : 0);
  if (PROPS[p.kind].fire) { W.zones.push({ kind: 'fire', x: p.x, s: p.s, r: 1.6, t: 4, dps: WORDS.ignis.burn * powOf(run) }); for (const z of nearest(W, at2, 6, 1.8, [])) ignite(W, z); emit(W, 'form', { word: 'ignis', p: at2, form: 'down', rank: 0, r: 1.6 }); return; }
  if (p.kind === 'key') { earn(W, CFG.PAY_KEY * payOf(run.n)); emit(W, 'loot', { what: 'key', x: p.x, y: p.y, s: p.s }); if (!findItem(W, 'key', p)) { run.picks++; run.rareNext = run.rareNext || 'rare'; } return; }
  if (!PROPS[p.kind].loot) return; if (p.gift) { const pa = run.path || {}, k = pa.k || 1; pa.paid = true; findItem(W, pa.mod || k > 1 ? 'elite' : 'door', p); if (k > 1) earn(W, CFG.PAY_COINS * payOf(run.n)); emit(W, 'reward', { what: 'chest', x: k }); return; } if (findItem(W, 'chest', p)) return;
  const r = W.rnd(), what = run.hp < run.maxHp * 0.55 && r < 0.7 ? 'potion' : r < 0.45 ? 'sparks' : r < 0.72 ? 'free' : 'potion', n = Math.round(7 + W.rnd() * 6); gain(W, what, n); emit(W, 'loot', { what, x: p.x, y: p.y + 0.5, s: p.s, n });
}
function gain(W, what, n) { const run = W.run; if (what === 'sparks') earn(W, n * CFG.PAY_CHEST * payOf(run.n)); else if (what === 'free') { W.free = CFG.FREE_T; W.reload = 0; W.ammo = W.gun.mag; } else if (what === 'guard') run.guard = Math.min(1, run.guard + 0.6); else healRun(run, 18); }
function fire(W) {
  const g = W.gun, o = eye(W), run = W.run; if (W.free <= 0) W.ammo--; W.shots++; W.casts++; W.cd += 60 / (g.rpm * (1 + FX.fury * W.fury)); const bonus = bonusOf(W), hits = [], rays = has(run, 'fan') ? 3 : 1; let any = false;
  for (let i = 0; i < rays; i++) {
    const a = W.rnd() * 6.283, r = Math.sqrt(W.rnd()) * g.spread * 0.6, d = aimDir(W.aim.yaw + Math.cos(a) * r + (i ? (i === 1 ? -1 : 1) * FX.fanA : 0), W.aim.pitch + Math.sin(a) * r), skip = []; let n = g.through, dmg = g.dmg * bonus * (i ? FX.fan : 1);
    while (n-- > 0) {
      const h = trace(W, o, d, skip); if (!h) { hits.push({ t: 0, d }); break; } const p = [o[0] + d[0] * h.t, o[1] + d[1] * h.t, o[2] + d[2] * h.t]; any = true; hits.push({ t: h.t, d, p, z: h.z ? h.z.id : 0 });
      if (h.prop) { hitProp(W, h.prop, dmg, p); break; } if (h.junk) { h.junk.hp -= dmg; emit(W, 'chip', { p, id: h.junk.id }); if (h.junk.hp <= 0) { h.junk.dead = true; emit(W, 'junkbreak', { id: h.junk.id, p }); } break; }
      hurt(W, h.z, dmg, h.part, { p, d, push: g.push, spark: true }); const rc = has(run, 'mirror'); if (!skip.length && rc && W.rnd() < FX.mirror[rc] * (i ? 0.3 : 1)) { const q = nearest(W, p, 1, 5, [h.z.id])[0]; if (q) { const c = chestOf(W, q); emit(W, 'rico', { a: p, b: c }); hurt(W, q, dmg * 0.75, 'torso', { p: c, d: [(c[0] - p[0]) * 0.3, 0, (c[2] - p[2]) * 0.3], push: 0.2, spark: true }); } } skip.push(h.z.id); dmg *= 0.65;
    }
  }
  if (any) W.hits++; W.kick = Math.min(1, W.kick + 0.6); if (!W.grab) { W.aim.pitch = clampN(W.aim.pitch + g.kick * (0.7 + W.rnd() * 0.6), CFG.PITCH_MIN, CFG.PITCH_MAX); W.aim.yaw = clampN(W.aim.yaw + (W.rnd() - 0.5) * g.kick, -CFG.YAW_MAX, CFG.YAW_MAX); }
  emit(W, 'shot', { hits, ammo: W.ammo, hot: bonus > 1.2 });
}
function startReload(W, fast) { if (W.reload > 0 || W.ammo >= W.gun.mag) return; W.reloadT = W.reload = fast ? W.gun.fast : W.gun.slow; W.quickOk = fast; emit(W, 'reload', { fast, time: W.reload }); }

// ---------- Взмах: тело в полёте ----------
// Летит честное тело: скорость, тяжесть, удар о стену, пол, потолок, дверь, столы, соседей и предметы. У врага y — низ тела над его полом, у предмета — низ от нуля места.
const bodyR = (b) => (b.d ? b.d.r + 0.22 : PROPS[b.kind].r), bodyH = (b) => (b.d ? b.d.h : PROPS[b.kind].h), massOf = (b) => (b.d ? b.d.m : PROPS[b.kind].m), botY = (b) => (b.d ? b.fy + b.y : b.y), setY = (b, Y) => { b.y = b.d ? Y - b.fy : Y; };
const inVoid = (W, x, s) => (W.haz || []).find((h) => h.kind === 'void' && s > h.s0 && s < h.s1 && (h.side < 0 ? x < h.x : x > h.x)) || null;
const heavy = (z) => z.d.boss || ((z.d.tough || z.elite === 'anchor') && z.crack < 1), HAZ_H = { glass: 1.9, fire: 1.3, spike: 1.5, web: 1.7, shelf: 2.6 };
const hitK = (v) => clampN((v - CFG.HIT_V0) / (CFG.THROW - CFG.HIT_V0), 0, 1.3);
function toss(W, b, v, by) { if (b.d) b.slot = releaseSlot(W, b); b.state = 'fly'; b.st = 0; b.T = 0; b.vx = v[0]; b.vy = v[1]; b.vs = v[2]; b.hit = new Set(); b.n = 0; b.soft = false; b.bounced = false; b.slam = false; b.comet = false; b.how = null; b.by = by || b.id; b.seen = null; if (b.d && b.d.fly) b.hy = 0; }
// Удар о преграду. vn — скорость по нормали n = [x, y, s]. true — тело на этом кончилось
function impact(W, b, into, vn, n) {
  const run = W.run, p = midOf(b), v = [b.vx, b.vy, b.vs], fr = hitK(Math.max(vn, into === 'floor' || into === 'ceil' ? 0 : 0.85 * Math.hypot(b.vx, b.vs))), word = b.fw, rank = b.fr || 0; if (b.fw && b.fw !== 'ventus') carry(W, b, p, into, null); else if (b.fw && into !== 'floor') b.fw = null;
  if (!b.d) { if (fr > 0.05) emit(W, 'slam', { id: b.id, prop: b.kind, p, n, into, v: vn, kill: !PROPS[b.kind].keep, word, rank }); if (fr > 0.12 && !PROPS[b.kind].keep) { breakProp(W, b, p, into); return true; } return b.dead; }
  if (b.state === 'dead') return true; if (fr > 0) hurt(W, b, (CFG.HIT_SELF[0] * powOf(run) + CFG.HIT_SELF[1] * b.hp0) * fr * (b.soft ? CFG.SOFT : into === 'floor' && !b.slam ? 0.35 : 1), 'torso', { blast: true, quiet: true, how: b.how || into, v, n: [n[0], n[2]], p });   /* упавшее на пол само (в пустоту) ранится слабо: оно лежит */
  const dead = b.state === 'dead'; if (fr > 0.05 || into === 'floor') emit(W, 'slam', { id: b.id, p, n, into, v: vn, kill: dead, word, rank, r: 0 }); b.soft = true; if (run.M.thorn && into !== 'ceil' && !W.zones.some((q) => q.kind === 'thorn' && Math.hypot(q.x - b.x, q.s - b.s) < 1)) W.zones.push({ kind: 'thorn', x: b.x, s: b.s, r: 1.6, t: 4, dps: run.M.thorn * powOf(run) });
  return dead;
}
// Летящее тело попало в стоящего: «Страйк». Лёгкого сбивает в полёт, тяжёлый трескается
function bump(W, b, o, sp) {
  const run = W.run, m = massOf(b), fr = hitK(sp); b.hit.add(o.id); if (fr <= 0) return; const p = midOf(o), v = [b.vx, b.vy, b.vs], how = b.how === 'reflect' ? 'reflect' : b.d ? 'body' : 'prop', wind = b.fw === 'ventus';
  b.n++; emit(W, 'strike', { id: b.id, hit: o.id, n: b.n, p, v: sp }); if (b.fw && !wind) carry(W, b, p, 'foe', o); if (wind && b.n === 1) emit(W, 'form', { word: 'ventus', p, form: 'side', rank: b.fr || 1, r: 2, id: b.id }); if (wind && (o.burn > 0 || b.burn > 0)) wildfire(W, p);
  const dmg = CFG.HIT_FOE * powOf(run) * fr * Math.pow(m, 0.6) * (b.d ? 1 : run.M.smith) * (o.d.boss ? CFG.BOSS_BODY : 1) + (wind ? WORDS.ventus.side.dmg * wordPow(run, b.fr) : 0);
  hurt(W, o, dmg, 'torso', { blast: true, quiet: true, how, v, p, d: [v[0] * 0.1, 0.3, v[2] * 0.1] }); if (b.burn > 0) ignite(W, o, 0.8);
  if (run.M.st.strike && b.n === 1) { const e = nearest(W, p, 1, CFG.STEP.strike, [o.id, b.id]).filter((q) => standing(q) && !heavy(q) && !q.d.tough)[0]; if (e) { b.n++; emit(W, 'strike', { id: b.id, hit: e.id, n: b.n, p: midOf(e), v: sp }); hurt(W, e, dmg * 0.6, 'torso', { blast: true, quiet: true, how, v, p: midOf(e) }); if (e.state !== 'dead') knock(W, e, 0.9); } }   /* ступень палочки: брошенное тело сбивает ещё одного рядом */
  if (o.d.boss && ((o.state === 'strike' && !o.did) || o.state === 'wind') && fr > 0.2) { releaseSlot(W, o); o.state = 'back'; o.st = 0; o.rush = false; emit(W, 'stagger', { id: o.id, p }); }   // прилетело в замахнувшегося босса — удар сорван
  if (o.state !== 'dead' && !heavy(o) && !o.d.tough && o.state !== 'window' && o.state !== 'entry') { if (m * sp > 3 * o.d.m) { toss(W, o, [b.vx * 0.55, 2.6 + sp * 0.14, b.vs * 0.55 + 1], b.by); o.how = how; } else if (standing(o)) knock(W, o, 0.9); } else if (o.state !== 'dead') o.slow = 1;
  if (b.d) { if (b.state !== 'dead') { const self = (CFG.HIT_SELF[0] * powOf(run) + CFG.HIT_SELF[1] * b.hp0) * fr * (b.soft ? CFG.SOFT : 0.8) * Math.min(1.3, Math.sqrt(o.d.m / m)); hurt(W, b, self, 'torso', { blast: true, quiet: true, how: 'body', v, p: midOf(b) }); } } else if (!PROPS[b.kind].keep) { emit(W, 'slam', { id: b.id, prop: b.kind, p, n: [0, 0, -1], into: 'foe', v: sp, kill: true, word: null, rank: 0 }); return breakProp(W, b, p, 'foe'); }
  const k = wind ? 0.94 : o.d.boss || o.d.tough ? 0.3 : CFG.HIT_LOSS; b.vx *= k; b.vs *= k; b.vy = b.vy * k + 1.2;
}
function knock(W, z, T) { if (z.state === 'dead' || heavy(z) || z.d.tough) { z.slow = 1; return; } z.slot = releaseSlot(W, z); z.state = 'down'; z.st = 0; z.T = (T || CFG.DOWN_T) * (0.85 + 0.15 * z.d.m); z.vx = z.vy = z.vs = 0; if (z.d.fly) z.hy = 0; z.y = 0; }
// Опасность у стены или на пути. true — тело на этом кончилось
function hazHit(W, b, h, sp) {
  const p = midOf(b), run = W.run, n = [-h.side, 0, 0], v = [b.vx, b.vy, b.vs]; if (b.seen === h.id) return false; b.seen = h.id;
  if (h.kind === 'glass') { if (!h.dead) { h.dead = true; emit(W, 'hazfall', { id: h.id, part: h.part, kind: 'glass', p }); } emit(W, 'slam', { id: b.id, prop: b.d ? undefined : b.kind, p, n, into: 'glass', v: sp, kill: true, word: b.fw, rank: b.fr || 0 }); if (b.d) { b.gone = true; hurt(W, b, 1e7, 'torso', { blast: true, quiet: true, how: 'glass', v, n: [n[0], 0], p }); b.state = 'dead'; } else b.dead = true; return true; }
  if (h.kind === 'fire') { emit(W, 'slam', { id: b.id, prop: b.d ? undefined : b.kind, p, n, into: 'fire', v: sp, kill: false, word: b.fw, rank: b.fr || 0 }); if (b.d) { ignite(W, b, 1.6, Math.max(WORDS.ignis.burn * 1.6 * powOf(run), b.hp0 * 0.22)); b.lit = true; } else if (b.kind === 'pot') { b.hot = true; breakProp(W, b, p, 'fire'); return true; } return false; }
  if (!b.d) return false;
  if (h.kind === 'spike') { emit(W, 'slam', { id: b.id, p, n, into: 'spike', v: sp, kill: !b.d.tough, word: b.fw, rank: b.fr || 0 }); if (b.d.tough) { hurt(W, b, b.hp0 * 0.4, 'torso', { blast: true, quiet: true, how: 'spike', v, p }); return false; } b.nx = -h.side; b.ns = 0; b.why = 'spike'; b.x = h.x - h.side * 0.25; b.pin = true; hurt(W, b, 1e7, 'torso', { blast: true, quiet: true, how: 'spike', v, n: [-h.side, 0], p }); b.state = 'dead'; return true; }
  if (h.kind === 'web') { if (b.webT > W.t) return false;   /* только что отлип: второй раз подряд не липнет */ emit(W, 'slam', { id: b.id, p, n, into: 'web', v: sp, kill: false, word: b.fw, rank: b.fr || 0 }); stick(W, b, 'web', -h.side, 0, 4.2); b.x = h.x - h.side * 0.3; return true; }
  if (h.kind === 'shelf' && !h.dead) hazDrop(W, h); return false;
}
function stick(W, z, why, nx, ns, T) { const g = angles(W, z.x, z.fy + z.y + z.d.h * 0.5, z.s); if (Math.abs(g[0]) > CFG.YAW_MAX - 0.04 || g[1] > CFG.PITCH_MAX - 0.03) T = Math.min(T, 1);   // прилип там, куда прицел не достаёт, — висит недолго
  z.slot = releaseSlot(W, z); z.webT = W.t + T + 4; z.state = 'stuck'; z.st = 0; z.T = T; z.why = why; z.nx = nx; z.ns = ns; z.vx = z.vy = z.vs = 0; z.fw = null; }
// Люстра или стеллаж падают: через миг бьют всех под собой
function hazDrop(W, h) { if (h.dead) return; h.dead = true; h.t = h.kind === 'lamp' ? 0.5 : 0.7; emit(W, 'hazfall', { id: h.id, part: h.part, kind: h.kind, p: [h.x, h.fy + h.y, h.s], T: h.t }); }
function hazLand(W, h) {
  const run = W.run, K = powOf(run), p = [h.x, h.fy + 0.2, h.s], lamp = h.kind === 'lamp', R = lamp ? h.r + 1.5 : 0; emit(W, 'hazhit', { id: h.id, part: h.part, kind: h.kind, p, r: R || h.w / 2 });
  for (const z of alive(W)) { const dx = z.x - h.x, ds = z.s - h.s, m = Math.hypot(dx, ds), inb = lamp ? m < R && z.y < 3 : z.s > h.s0 - 0.6 && z.s < h.s1 + 0.6 && (h.x - z.x) * h.side < 4.6 && (h.x - z.x) * h.side > -0.5; if (!inb) continue; hurt(W, z, (lamp ? 300 : 260) * K * (z.d.boss ? CFG.BOSS_LAMP : lamp ? 1 - 0.4 * m / R : 1), 'torso', { blast: true, how: h.kind, p: midOf(z), v: [dx, -9, ds], d: [0, -1, 0] }); if (z.state !== 'dead') { if (lamp) ignite(W, z, 0.6); knock(W, z, 1.5); } }
  for (const b of W.props) if (b.kind === 'pot' && !b.dead && lamp && Math.hypot(b.x - h.x, b.s - h.s) < R) b.fuse = b.fuse || 0.1;
}
function flyStep(W, b, dt) {
  const P = W.P, r = bodyR(b), hh = bodyH(b); if (b.comet && (b.st > 1.6 || !b.fw)) b.comet = false;   /* комета летит прямо, пока слово при ней и не дольше 1,6 с: дальше — обычное тело */
  if (!b.comet) b.vy -= CFG.G * dt; b.st += dt;
  let x = b.x + b.vx * dt, s = b.s + b.vs * dt, Y = botY(b) + b.vy * dt; const sp = Math.hypot(b.vx, b.vy, b.vs), fl = floorAt(P, s), vd = inVoid(W, x, s), end = (dead) => { b.x = x; b.s = s; if (b.d) b.fy = fl; setY(b, Y); return dead; };
  for (const h of W.haz) {
    if (h.kind === 'void' || s < h.s0 - 0.25 || s > h.s1 + 0.25) continue;
    if (h.side === 0) { if (h.kind === 'lamp' && !h.dead && Math.hypot(x - h.x, s - h.s) < h.r + r && Y + hh > h.fy + h.y - 0.7) { hazDrop(W, h); b.vy = -Math.abs(b.vy) * 0.3; emit(W, 'slam', { id: b.id, p: [x, Y + hh, s], n: [0, -1, 0], into: 'lamp', v: sp, kill: false, word: null, rank: 0 }); } continue; }
    if ((h.side > 0 ? x + r < h.x - 0.1 || x - r > h.x + 1 : x - r > h.x + 0.1 || x + r < h.x - 1) || Y > h.fy + h.y + HAZ_H[h.kind] || Y + hh < h.fy + h.y - HAZ_H[h.kind]) continue; if (hazHit(W, b, h, sp)) return end(true);
  }
  if (vd) { if (Y < fl - 1.4) { emit(W, 'slam', { id: b.id, prop: b.d ? undefined : b.kind, p: [x, Y, s], n: [0, 1, 0], into: 'void', v: sp, kill: true, word: b.fw, rank: b.fr || 0 }); if (b.d) { b.gone = true; hurt(W, b, 1e7, 'torso', { blast: true, quiet: true, how: 'void', v: [b.vx, b.vy, b.vs], p: [x, Y, s] }); b.state = 'dead'; } else b.dead = true; return end(true); } return end(false); }
  const w = wallAt(P, s), lat = x - r < w[1] ? -1 : x + r > w[2] ? 1 : 0;
  if (lat) { const was = b.x - r >= w[1] - 0.02 && b.x + r <= w[2] + 0.02, edge = (W.haz || []).some((h) => h.kind === 'void' && h.side === lat && s > h.s0 && s < h.s1 && Math.abs(h.x - (lat < 0 ? w[1] : w[2])) < 0.6);
    if (!edge) { if (was) { x = lat < 0 ? w[1] + r : w[2] - r; const vn = Math.abs(b.vx), dead = impact(W, b, 'wall', vn, [-lat, 0, 0]); b.vx = -b.vx * CFG.BOUNCE; b.vs *= 0.7; b.vy *= 0.8; if (dead) return end(true); } else { s = b.s; x = clampN(x, w[1] + r, w[2] - r); const vn = Math.abs(b.vs), sg = Math.sign(b.vs) || 1, dead = impact(W, b, 'wall', vn, [0, 0, -sg]); b.vs = -b.vs * CFG.BOUNCE; b.vx *= 0.7; if (dead) return end(true); } } }
  if (b.vs > 0 && s + r > W.gate && b.s + r <= W.gate + 0.3) { s = W.gate - r; const dead = impact(W, b, 'door', b.vs, [0, 0, -1]); b.vs = -b.vs * CFG.BOUNCE; if (dead) return end(true); }
  if (s < W.base + CFG.BEHIND[0]) { s = W.base + CFG.BEHIND[0]; if (b.vs < 0) b.vs = -b.vs * 0.25; }   /* за спину тело не улетает и не остаётся там, когда герой идёт вперёд под летящим: итоговое место проверяется при любом знаке скорости */ if (s > P.length + 5) { s = P.length + 5; b.vs = -Math.abs(b.vs) * 0.3; }
  const ce = ceilAt(P, s); if (b.vy > 0 && ce && Y + hh > fl + ce) { Y = fl + ce - hh; const dead = impact(W, b, 'ceil', b.vy, [0, -1, 0]); b.vy = -b.vy * 0.3; if (dead) return end(true); }
  for (const q of P.near[clampN(Math.floor(s), 0, P.near.length - 1)]) { if (q[2] < 0.3) continue; const dx = x - q[0], ds = s - q[1], m = Math.hypot(dx, ds) || 0.01, R = q[2] + r * 0.6; if (m >= R || Y - fl > (q[2] < 0.6 ? 4 : CFG.SOLID_H)) continue; const nx = dx / m, ns = ds / m, vn = -(b.vx * nx + b.vs * ns); if (vn <= 0) continue; x = q[0] + nx * R; s = q[1] + ns * R; const dead = impact(W, b, 'solid', vn, [nx, 0, ns]); b.vx += (1 + CFG.BOUNCE) * vn * nx; b.vs += (1 + CFG.BOUNCE) * vn * ns; if (dead) return end(true); }
  for (const o of W.z) { if (o === b || !hittable(o) || o.state === 'window' || o.by === b.by && o.state === 'fly' || b.hit.has(o.id)) continue; const ds = o.s - s; if (ds > 2.2 || ds < -2.2) continue; const c = midOf(o); if (Math.hypot(o.x - x, ds) < r + bodyR(o) && Math.abs(c[1] - Y - hh * 0.5) < (hh + o.d.h) * 0.5) { bump(W, b, o, sp); if (b.d ? b.state === 'dead' : b.dead) return end(true); } }
  for (const p of W.props) { if (p === b || p.dead || p.state || p.kind === 'key' || Math.abs(p.s - s) > 1.2 || Math.hypot(p.x - x, p.s - s) > r + propR(p) || Y > p.y + PROPS[p.kind].h || Y + hh < p.y) continue; if (sp < CFG.HIT_V0) continue; if (p.kind === 'pot') { if (b.burn > 0 || b.fw === 'ignis') p.hot = true; p.fuse = p.fuse || 0.02; } else if (PROPS[p.kind].keep) { b.vx *= -0.3; b.vs *= 0.5; if (impact(W, b, 'prop', sp * 0.7, [-Math.sign(b.vx) || 1, 0, 0])) return end(true); } else { breakProp(W, p, null, 'body'); b.vx *= 0.8; b.vs *= 0.8; } }
  if (Y <= fl) { Y = fl; const vn = -b.vy; if (vn > 0) { if (b.slam) slamHit(W, b, [x, fl, s]); const dead = impact(W, b, 'floor', vn, [0, 1, 0]); if (dead || (b.d ? b.state !== 'fly' : b.dead)) { end(true); if (b.d) b.y = 0; return true; }
    if (vn > 6.5 && !b.bounced) { b.bounced = true; b.vy = vn * 0.26; b.vx *= 0.6; b.vs *= 0.6; } else { b.vx = b.vy = b.vs = 0; b.fw = null; if (b.d) { end(false); knock(W, b); if (b.state !== 'down') { b.state = 'walk'; b.st = 0; } if (b.hp < b.hp0 * CFG.FINISH && !b.d.boss) hurt(W, b, b.hp + 1, 'torso', { blast: true, quiet: true, how: b.how || 'floor', p: midOf(b), v: [0, -2, 0] });   /* упал в пустоту еле живым — добит */ return true; } b.state = ''; } } }
  return end(false);
}

// ---------- Взмах: жест ----------
// Бросок при отрыве пальца. pts — история касания [[t, x, y], …]: секунды и доли ширины кадра, y вниз; tUp — миг отрыва.
// Вернёт null или { dx, dy (единичный вектор, y вверх), v (ширин/с), d (путь в окне), k (сила 0…1) }
function flickOf(pts, tUp) {
  if (!pts || pts.length < 2) return null; const tl = pts[pts.length - 1][0]; if (tUp !== undefined && tUp - tl > CFG.GEST_REST) return null;   // палец постоял перед отрывом — это не бросок
  const t1 = tl, at = (t) => { if (t <= pts[0][0]) return pts[0]; for (let i = pts.length - 1; i >= 0; i--) if (pts[i][0] <= t) { const a = pts[i], b = pts[i + 1]; if (!b) return a; const u = (t - a[0]) / (b[0] - a[0] || 1); return [t, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; } return pts[0]; };
  const e = pts[pts.length - 1], a = at(t1 - CFG.GEST_T), b = at(t1 - CFG.GEST_W), dx = e[1] - a[1], dy = e[2] - a[2], d = Math.hypot(dx, dy), v = Math.hypot(e[1] - b[1], e[2] - b[2]) / CFG.GEST_W; if (d < CFG.GEST_D || v < CFG.GEST_V) return null;
  let len = 0, q = a; for (const p of pts) if (p[0] > a[0]) { len += Math.hypot(p[1] - q[1], p[2] - q[2]); q = p; } if (d < len * CFG.GEST_LINE) return null;   // каракули и круги — не бросок
  let peak = v; for (const p of pts) if (p[0] > t1 - 0.25 && p[0] < t1) { const o = at(p[0] - CFG.GEST_W), w = Math.hypot(p[1] - o[1], p[2] - o[2]) / CFG.GEST_W; if (w > peak) peak = w; } const tl2 = at(t1 - CFG.GEST_TAIL); if (Math.hypot(e[1] - tl2[1], e[2] - tl2[2]) / CFG.GEST_TAIL < peak * CFG.GEST_KEEP) return null;   // палец к отрыву тормозил: это перенос прицела, а не бросок
  const fx = e[1] - b[1], fy = e[2] - b[2], fl = Math.hypot(fx, fy) || 1, mx = dx / d * 0.6 + fx / fl * 0.4, my = dy / d * 0.6 + fy / fl * 0.4, m = Math.hypot(mx, my) || 1;   // направление: хорда окна и чуть больше веса концу — так читается и кривой бросок большим пальцем
  return { dx: mx / m, dy: -my / m, v, d, k: clampN((v - CFG.GEST_V) / 4.5, 0, 1) };
}
const dirOf = (f) => { const a = Math.atan2(f.dy, f.dx); return Math.abs(a - 1.5708) < CFG.UP_A ? 'up' : Math.abs(a + 1.5708) < CFG.DOWN_A ? 'down' : 'side'; };
// Куда целить в опасность из точки c: чуть дальше тела вглубь, чтобы удар был виден
const hazPoint = (h, c) => { if (h.side === 0) return h.kind === 'lamp' ? [h.x, h.fy + h.y - 0.3, h.s] : null; const s = clampN(c[2] + CFG.HAZ_AHEAD, h.s0 + 0.3, h.s1 - 0.3); if (Math.abs(s - c[2]) > 6.5) return null; return h.kind === 'void' ? [h.x + h.side * 1.3, h.fy - 0.4, s] : [h.x, h.fy + h.y, s]; };
// Куда полетит: свободно по жесту или с доводкой в цель, если она в конусе 25° от броска на экране
function aimThrow(W, b, f, V) {
  const c = midOf(b), g0 = angles(W, c[0], c[1], c[2]); let best = null;
  const see = (x, y, s, w, what, cone, far) => { const g = angles(W, x, y, s), ex = (g[0] - g0[0]) * Math.cos(g0[1]), ey = g[1] - g0[1], l = Math.hypot(ex, ey), D = Math.hypot(x - c[0], s - c[2]); if (l < 0.01 || D > (far || CFG.CONE_FAR) || D < 0.5) return; const a = Math.acos(clampN((ex * f.dx + ey * f.dy) / l, -1, 1)); if (a < (cone || CFG.CONE) && (!best || a * w < best.q)) best = { q: a * w, p: [x, y, s], what }; };   // босс притягивает брошенное шире и издалека: жест наискось вверх отправляет тело в него
  for (const o of W.z) if (o !== b && standing(o) && o.s > W.base + 0.6) see(o.x, o.fy + o.y + o.d.h * 0.55, o.s, o.d.boss ? 0.5 : 1, 'foe', o.d.boss ? CFG.BOSS_CONE : 0, o.d.boss ? 14 : 0);
  for (const p of W.props) if (p !== b && !p.dead && !p.state && p.kind === 'pot' && alive(W).some((o) => o !== b && Math.hypot(o.x - p.x, o.s - p.s) < CFG.POT_R)) see(p.x, p.y + 0.4, p.s, 0.9, 'pot');
  for (const h of W.haz) { if (h.dead && h.kind !== 'glass') continue; const q = hazPoint(h, c); if (!q) continue; if (h.kind === 'void') see(q[0], q[1], q[2], 0.5, 'void'); else if (h.kind === 'lamp') see(q[0], q[1], q[2], 0.8, 'lamp'); else if (b.d || h.kind === 'fire' || h.kind === 'glass') see(q[0], q[1], q[2], 0.55, h.kind); }
  if (best) { const p = best.p, dx = p[0] - c[0], dy = p[1] - c[1], ds = p[2] - c[2], D = Math.hypot(dx, ds), T = Math.max(0.2, D / (V * 0.94)), up = (dy + 0.5 * CFG.G * T * T) / T; if (up < V * 1.25) return { v: [dx / T, up, ds / T], to: best.what, p }; }
  const F = CFG.FREE, u = Math.max(0, f.dy), dn = Math.min(0, f.dy); return { v: [V * f.dx * F[0], V * (F[3] + F[4] * u + F[5] * dn), V * (F[1] + F[2] * u)], to: null, p: null };
}
// Взмах по цели T (как в W.target) жестом f. true — взмах потрачен
function fling(W, T, f) {
  const run = W.run, dir = dirOf(f), star = run.M.star > 0 && (W.flung + 1) % 3 === 0, z = T && T.id ? W.z.find((q) => q.id === T.id) : null, b = z || (T && (T.prop || T.junk)) || null, h = T && T.haz;
  const none = (why) => { emit(W, 'whiff', { why, dx: f.dx, dy: f.dy, id: z ? z.id : 0 }); return false; };
  if (!T || (!b && !h) || (z && !hittable(z)) || (b && !z && b.dead) || (h && h.dead)) return none('none'); if (W.flicks < 1 && !star) return none('empty');
  if (z && (heavy(z) || z.state === 'window' || z.state === 'entry' || z.state === 'hop')) { emit(W, 'heavy', { id: z.id, crack: z.crack, dx: f.dx, dy: f.dy }); return false; }
  const word0 = run.forms[dir], word = star ? 'cometa' : word0, rank = star ? Math.max(1, word0 === 'cometa' ? has(run, 'cometa') : 1) : word ? has(run, word) : 0, combo = !!(b && b.state === 'hang'), c = b ? midOf(b) : [h.x, h.fy + h.y, h.s];
  if (!star) W.flicks -= 1; W.flung++; W.lock = 0; const ev = { id: z ? z.id : 0, what: z ? 'foe' : h ? 'haz' : T.junk ? 'junk' : 'prop', kind: z ? z.type : h ? h.kind : b.kind, pid: !z && b ? b.id : 0, haz: h ? h.id : 0, part: h ? h.part : null, dx: f.dx, dy: f.dy, form: dir, dir, word, rank, combo, star, p: c, force: f.k, to: null, v: [0, 0, 0] };
  if (h) { hazDrop(W, h); emit(W, 'fling', ev); return true; }
  let p = b; if (T.junk) { const j = T.junk; j.dead = true; p = b2prop(W, j); W.props.push(p); ev.pid = p.id; ev.kind = p.kind; }
  if (!z && p.kind === 'key') { breakProp(W, p, c, 'flick'); emit(W, 'fling', ev); return true; }
  const V = CFG.THROW * (CFG.THROW_K[0] + CFG.THROW_K[1] * f.k) * Math.pow(massOf(p), -CFG.MASS_K) * run.M.throw * (combo ? 1.12 : 1);
  if (z && z.d.tough) { topple(W, z, dir, f); emit(W, 'fling', ev); return true; }
  if (dir === 'up') {
    if (combo) { toss(W, p, [0, CFG.SKY_V, 0.6]); ev.v = [0, CFG.SKY_V, 0.6]; }
    else { const nw = Math.floor(run.M.willow) + (W.rnd() < run.M.willow % 1 ? 1 : 0) + (run.M.st.wave ? CFG.STEP.wave[1] : 0), also = z && nw > 1 ? nearest(W, c, nw - 1, 2.8, [z.id]).filter((o) => !heavy(o) && !o.d.tough && standing(o)) : []; lift(W, p); for (const o of also) lift(W, o); if (z) W.lock = z.id; if (word && z) wordUp(W, z, word, rank, star ? run.M.star : 1); }
  } else if (dir === 'down') {
    if (combo) { toss(W, p, [0, -CFG.SLAM_V, 0]); p.slam = true; p.how = 'slam'; p.sw = word ? [word, rank, star ? run.M.star : 1] : null; ev.v = [0, -CFG.SLAM_V, 0]; }
    else if (z) { const fl = [z.x, z.fy, z.s]; hurt(W, z, CFG.TRIP * powOf(run), 'torso', { blast: true, quiet: true, how: 'slam', p: c, v: [0, -6, 0] }); emit(W, 'slam', { id: z.id, p: fl, n: [0, 1, 0], into: 'floor', v: 6, kill: z.state === 'dead', word, rank, r: 0 }); if (z.state !== 'dead') knock(W, z, CFG.TRIP_T); if (run.M.st.wave) for (const o of nearest(W, c, CFG.STEP.wave[1], CFG.STEP.wave[0], [z.id]).filter((q) => standing(q) && !heavy(q) && !q.d.tough)) { hurt(W, o, CFG.TRIP * powOf(run) * 0.6, 'torso', { blast: true, quiet: true, how: 'slam', p: midOf(o), v: [0, -6, 0] }); if (o.state !== 'dead') knock(W, o, CFG.TRIP_T); }   /* ступень палочки: подсечка валит и соседей */ if (word) wordDown(W, fl, word, rank, 0.7 * (star ? run.M.star : 1)); }
    else breakProp(W, p, c, 'slam');
  } else {
    const A = aimThrow(W, p, f, V * (word === 'cometa' ? WORDS.cometa.side.v : 1)); toss(W, p, A.v); ev.v = A.v; ev.to = A.to; if (word) { p.fw = word; p.fr = rank; p.fk = star ? run.M.star : 1; if (word === 'cometa') { p.comet = true; if (A.p) { const m = Math.hypot(A.p[0] - c[0], A.p[1] - c[1], A.p[2] - c[2]) || 1, v = Math.hypot(A.v[0], A.v[1], A.v[2]); p.vx = (A.p[0] - c[0]) / m * v; p.vy = (A.p[1] - c[1]) / m * v; p.vs = (A.p[2] - c[2]) / m * v; } else p.vy = Math.max(0.5, p.vy * 0.3); }
      if (word === 'levo' && z) { const w = WORDS.levo.side; for (const o of nearest(W, c, w.n + rank - 1, w.r, [z.id]).filter((q) => !heavy(q) && !q.d.tough && standing(q))) { toss(W, o, [A.v[0] * w.k, A.v[1] * w.k + 1, A.v[2] * w.k], p.by); } emit(W, 'form', { word, p: c, form: 'side', rank, r: w.r }); p.fw = null; } }
  }
  if (z && z.lesson === 'parry' && !z.ctx && (z.thrown = (z.thrown || 0) + 1) >= 2) z.hp = Math.min(z.hp, 1);   /* урок отражения не держит у стены: со второго броска мантия гибнет */
  const L = W.lesson; if (L && z && L.id === z.id) { if (L.kind === 'side' && dir === 'side') learned(W, 'side'); else if (L.kind === 'combo') { if (dir === 'up') L.step = 'down'; else if (dir === 'down' && combo) learned(W, 'combo'); } }
  emit(W, 'fling', ev); return true;
}
const b2prop = (W, j) => ({ id: W.nid++, kind: PROPS[j.kind] ? j.kind : 'curse', x: j.x, y: j.y - 0.2, s: j.s, fy: floorAt(W.P, j.s), hp: 1, dead: false, state: '', st: 0, T: 0, vx: 0, vy: 0, vs: 0, own: j.own, dmg: j.dmg });
function lift(W, b) { if (b.d) b.slot = releaseSlot(W, b); b.state = 'hang'; b.st = 0; b.T = CFG.FLOAT_UP + CFG.FLOAT_T; b.y0 = b.d ? b.y : b.y - b.fy; b.vx = b.vs = 0; b.vy = 0; b.zap = null; b.spin = false; }
// Тяжёлый треснул: взмах роняет его целиком — вбок, от героя (вверх) или на героя (вниз), и он давит всех под собой
function topple(W, z, dir, f) { z.slot = releaseSlot(W, z); z.state = 'topple'; z.st = 0; z.T = CFG.TOPPLE[0]; z.crack = 0; z.nx = dir === 'side' ? Math.sign(f.dx) || 1 : 0; z.ns = dir === 'up' ? 1 : dir === 'down' ? -1 : 0; z.vx = z.vy = z.vs = 0; }
function toppled(W, z) {
  const run = W.run, K = powOf(run), L = z.d.h, p = [z.x + z.nx * L * 0.5, z.fy, z.s + z.ns * L * 0.5]; hurt(W, z, z.hp0 * CFG.TOPPLE[1], 'torso', { blast: true, quiet: true, how: 'topple', p: midOf(z), v: [z.nx * 5, -6, z.ns * 5] }); emit(W, 'slam', { id: z.id, p, n: [0, 1, 0], into: 'floor', v: 12, kill: z.state === 'dead', word: null, rank: 0, r: L });
  for (const o of alive(W)) { if (o === z) continue; const ax = o.x - z.x, as = o.s - z.s, u = clampN(ax * z.nx + as * z.ns, 0, L), m = Math.hypot(ax - z.nx * u, as - z.ns * u); if (m > 0.9 + o.d.r) continue; hurt(W, o, CFG.TOPPLE[2] * K * (o.d.boss ? CFG.BOSS_BODY : 1), 'torso', { blast: true, how: 'topple', p: midOf(o), v: [z.nx * 3, -8, z.ns * 3], d: [0, -1, 0] }); if (o.state !== 'dead') knock(W, o, 1.4); }
  if (z.state !== 'dead') { z.state = 'down'; z.st = 0; z.T = CFG.TOPPLE[3]; }
}
// Вбил висящего в пол: волна и слово-кольцо
function slamHit(W, b, p) {
  const run = W.run, K = powOf(run); b.slam = false; emit(W, 'form', { word: null, p, form: 'down', rank: 0, r: CFG.SLAM_R });
  if (b.d) { const dmg = CFG.SLAM[0] * K + CFG.SLAM[1] * b.hp0; hurt(W, b, dmg, 'torso', { blast: true, quiet: true, how: 'slam', p, v: [0, -CFG.SLAM_V, 0] }); } else if (b.kind === 'pot') b.hot = b.hot || false;
  for (const o of alive(W)) { if (o === b) continue; const m = Math.hypot(o.x - p[0], o.s - p[2]); if (m > CFG.SLAM_R || o.y > 2.2) continue; hurt(W, o, CFG.WAVE * K * (1 - 0.45 * m / CFG.SLAM_R) * (b.d ? Math.sqrt(b.d.m) : run.M.smith * 1.4), 'torso', { blast: true, how: 'slam', p: midOf(o), v: [(o.x - p[0]) * 3, 4, (o.s - p[2]) * 3], d: [0, 0.5, 0.5] }); if (o.state !== 'dead') knock(W, o, 1.0); }
  if (b.sw) { wordDown(W, p, b.sw[0], b.sw[1], b.sw[2]); b.sw = null; }
}

// ---------- Слова взмаха ----------
const around = (W, p, R, skip) => alive(W).filter((z) => z !== skip && Math.hypot(z.x - p[0], z.s - p[2]) < R && z.state !== 'window');
function arc(W, from, list, dmg, how) { const pts = [from]; list.forEach((o, i) => { const c = chestOf(W, o); pts.push(c); hurt(W, o, dmg * Math.pow(0.9, i) * (o.d.boss ? 1.3 : 1), 'torso', { p: c, d: [0, 0, 0.3], push: 0.1, blast: true, word: 'fulmen', how: how || 'word' }); }); if (pts.length > 1) emit(W, 'arc', { pts }); }
function wildfire(W, p) { const run = W.run, k = has(run, 'wildfire') ? FX.wildfire : 1; W.zones.push({ kind: 'fire', x: p[0], s: p[2], r: 2.2 * k, t: 3 * k, dps: WORDS.ignis.burn * wordPow(run, Math.max(1, has(run, 'ignis'))) * k }); for (const o of around(W, p, 3 * k)) ignite(W, o, 0.8 * k); emit(W, 'form', { word: 'wildfire', p, form: 'down', rank: 0, r: 2.2 * k }); }
function wordUp(W, z, id, r, k, again) {     // столб: цель и все в 1,5 м вокруг неё
  const run = W.run, w = WORDS[id].up, K = wordPow(run, r) * k, p = [z.x, z.fy, z.s], near = w.r ? around(W, p, w.r + 0.2 * (r - 1), z) : []; emit(W, 'form', { word: id, p, form: 'up', rank: r, r: w.r || 1.5, id: z.id });
  if (id === 'ignis') { for (const o of [z, ...near]) { hurt(W, o, w.dmg * K, 'torso', { blast: true, word: id, how: 'word', p: midOf(o), d: [0, 1, 0] }); ignite(W, o); } }
  else if (id === 'glacies') { z.ice = WORDS.glacies.T + 0.4 * (r - 1); z.T += w.T; for (const o of near) if (!o.d.boss) o.ice = Math.max(o.ice, w.T + 0.3 * (r - 1)); }
  else if (id === 'fulmen') z.zap = { n: w.n + r - 1, t: 0.25, every: w.every, dmg: w.dmg * K, r: w.r };
  else if (id === 'ventus') { z.spin = true; const fire = z.burn > 0 || near.some((o) => o.burn > 0); for (const o of near.filter((q) => !heavy(q) && !q.d.tough && standing(q)).slice(0, w.n + r - 1)) { lift(W, o); o.spin = true; } for (const o of [z, ...near]) hurt(W, o, w.dmg * K, 'torso', { blast: true, word: id, how: 'word', p: midOf(o), d: [0, 1, 0] }); if (fire) wildfire(W, p); }
  else if (id === 'levo') { z.T += w.T; for (const o of near.filter((q) => !heavy(q) && !q.d.tough && standing(q)).slice(0, w.n + r - 1)) { lift(W, o); o.T += w.T; } }
  else if (id === 'cometa') W.fuses.push({ t: w.t, x: z.x, y: z.fy + CFG.FLOAT_H + 0.8, s: z.s, r: w.r + 0.2 * (r - 1), dmg: w.dmg * K, src: 'cometa', zid: z.id });
  if (!again && run.M.echo && W.rnd() < run.M.echo && id !== 'levo' && id !== 'glacies') W.fuses.push({ t: FX.echoT, go: () => { if (hittable(z)) wordUp(W, z, id, r, k * 0.6, true); } });
}
// Слово на брошенном теле отдаётся там, куда оно попало
function carry(W, b, p, into, o) {
  const run = W.run, id = b.fw, r = b.fr || 1, w = WORDS[id].side, K = wordPow(run, r) * (b.fk || 1); b.fw = null; b.comet = false; emit(W, 'form', { word: id, p, form: 'side', rank: r, r: w.r || 2, id: b.id });
  if (id === 'ignis') explode(W, p[0], p[1], p[2], 'ignis', w.r + 0.25 * (r - 1), w.dmg * K);
  else if (id === 'cometa') explode(W, p[0], p[1], p[2], 'cometa', w.r + 0.25 * (r - 1), w.dmg * K);
  else if (id === 'glacies') { const m = Math.hypot(b.vx, b.vs) || 1, ux = b.vx / m, us = b.vs / m; if (b.d && b.state !== 'dead') b.ice = Math.max(b.ice, 0.6); for (const q of alive(W)) { if (q === b) continue; const ax = q.x - p[0], as = q.s - p[2], u = ax * ux + as * us; if (u < -0.5 || u > w.far + r || Math.hypot(ax - ux * u, as - us * u) > w.w + q.d.r) continue; hurt(W, q, w.dmg * K, 'torso', { blast: true, ice: true, word: id, how: 'word', p: midOf(q), d: [ux, 0.1, us] }); if (q.state !== 'dead' && !q.d.boss) q.ice = Math.max(q.ice, 0.9); } }
  else if (id === 'fulmen') arc(W, p, nearest(W, p, w.n + r - 1, w.r, b.d ? [b.id] : []), w.dmg * K);
}
function wordDown(W, p, id, r, k, again) {   // кольцо: волна от точки удара
  const run = W.run, w = WORDS[id].down, K = wordPow(run, r) * k, R = w.r + 0.3 * (r - 1), near = around(W, p, R); emit(W, 'form', { word: id, p, form: 'down', rank: r, r: R });
  if (id === 'ignis') { for (const o of near) { hurt(W, o, w.dmg * K, 'torso', { blast: true, word: id, how: 'word', p: midOf(o), d: [0, 0.5, 0.5] }); ignite(W, o); } W.zones.push({ kind: 'fire', x: p[0], s: p[2], r: R * 0.8, t: w.T, dps: WORDS.ignis.burn * K }); }
  else if (id === 'glacies') { for (const o of near) { hurt(W, o, w.dmg * K, 'torso', { blast: true, ice: true, word: id, how: 'word', p: midOf(o), d: [0, 0.2, 0.4] }); if (o.state !== 'dead' && !o.d.boss && Math.hypot(o.x - p[0], o.s - p[2]) < 1.3) o.ice = Math.max(o.ice, 1.2); } W.zones.push({ kind: 'ice', x: p[0], s: p[2], r: R, t: w.T + r - 1, slow: w.slow, seen: {} }); }
  else if (id === 'fulmen') { arc(W, [p[0], p[1] + 0.3, p[2]], near, w.dmg * K); for (const o of near) if (o.state !== 'dead' && !o.d.boss) o.stun = Math.max(o.stun || 0, w.T); }
  else if (id === 'ventus') { const fire = near.some((o) => o.burn > 0); for (const o of near) { const dx = o.x - p[0], ds = o.s - p[2], m = Math.hypot(dx, ds) || 0.5; hurt(W, o, w.dmg * K, 'torso', { blast: true, word: id, how: 'word', p: midOf(o), d: [dx / m, 0.4, ds / m] }); if (o.state !== 'dead' && !heavy(o) && !o.d.tough && o.state !== 'entry') { toss(W, o, [dx / m * w.v, 3.6, ds / m * w.v + 1.5]); } else o.slow = 1; } if (fire) wildfire(W, p); }
  else if (id === 'levo') for (const o of near) { hurt(W, o, w.dmg * K, 'torso', { blast: true, word: id, how: 'word', p: midOf(o), d: [0, 0.5, 0.5] }); if (o.state !== 'dead') knock(W, o, 1.7); }
  else if (id === 'cometa') explode(W, p[0], p[1] + 0.3, p[2], 'cometa', R, w.dmg * K);
  if (again) return; if (run.M.twice) W.fuses.push({ t: 0.5, go: () => wordDown(W, p, id, r, run.M.twice * k, true) }); else if (run.M.echo && W.rnd() < run.M.echo) W.fuses.push({ t: FX.echoT, go: () => wordDown(W, p, id, r, 0.6 * k, true) });
}

// ---------- Щит и отражение ----------
// Отпустил палец — палочка рисует круг: щит на SHIELD_T. Удар в первые PARRY секунд щита отбит, позже — погашен на 60%
function reflect(W, z, j) {
  const run = W.run; W.flicks = Math.min(W.flickMax, W.flicks + 1); W.hush = CFG.PARRY_SLOW[0]; W.safe = Math.max(W.safe, 0.6); if (run.M.clock) W.halt = run.M.clock; if (run.M.st.mend) { const h = healRun(run, CFG.STEP.mend); if (h > 0.5) emit(W, 'heal', { n: h }); }
  if (j) { j.back = true; j.t = 0; j.T = 0.42; j.x0 = j.x; j.y0 = j.y; j.s0 = j.s; emit(W, 'parry', { id: j.own || 0, junk: j.id, p: [j.x, j.y, j.s] }); }
  else if (z) { const p = midOf(z); emit(W, 'parry', { id: z.id, junk: 0, p });
    if (z.d.boss) { z.rush = false; hurt(W, z, CFG.PARRY_BOSS * powOf(run), 'torso', { blast: true, quiet: true, how: 'reflect', p }); if (z.state !== 'dead') { z.state = 'back'; z.st = 0; } }
    else if (heavy(z) || z.d.tough) { z.crack = Math.min(1, z.crack + CFG.CRACK_FLICK); if (z.crack >= 1) emit(W, 'crack', { id: z.id }); hurt(W, z, z.hp0 * 0.1, 'torso', { blast: true, quiet: true, how: 'reflect', p }); z.stun = 1.4; z.push = 1.2; if (z.state !== 'dead') { z.state = 'walk'; z.st = 0; } }
    else { hurt(W, z, z.hp0 * CFG.PARRY_HIT, 'torso', { blast: true, quiet: true, how: 'reflect', p, v: [0, 3, 8] }); if (z.state !== 'dead') { toss(W, z, [clampN((z.x - W.px) * 2.2, -3.5, 3.5), 4.2, 8.5]); z.how = 'reflect'; } } }
  if (run.M.silver) for (const o of alive(W)) if (o !== z && o.s - W.base < 4.6) { hurt(W, o, run.M.silver * powOf(run), 'torso', { blast: true, how: 'reflect', p: midOf(o), d: [0, 0.4, 1], push: 1 }); if (o.state !== 'dead') knock(W, o, 0.9); }
  if (W.lesson && W.lesson.kind === 'parry') learned(W, 'parry');
}
function strike(W, dmg, z, j) {
  const run = W.run, x = z ? z.x - W.px : j ? j.x0 - W.px : 0; if (W.safe > 0 || W.done || W.beast) return;
  { const ci = (z ? z.d.boss : j && j.who && FOES[j.who] && FOES[j.who].boss) ? 2 : z && z.elite ? 1 : 0; dmg = Math.min(dmg, (!ci && run.n === 0 ? CFG.HIT0[0] : CFG.HIT_CAP[ci]) * run.maxHp / (1 + (run.lore || 0))); }   /* один удар не снимает больше потолка: трудность — в здоровье врагов и частоте замахов */
  let blocked = false; if (W.sh && !W.jinx) { const S = W.sh; W.sh = null; W.shCd = CFG.SHIELD_CD; if (S.t <= CFG.PARRY) return reflect(W, z, j); dmg *= CFG.SHIELD_K; blocked = true; emit(W, 'block', { id: z ? z.id : 0, junk: j ? j.id : 0 }); }
  W.safe = CFG.HURT_SAFE * (run.M.st.safe ? CFG.STEP.safe : 1); if (!W.jinx) { if (W.dodge > 0) { W.dodge--; emit(W, 'dodge', { x }); return; } if (W.shield) { W.shield = false; emit(W, 'ward', { x }); return; } } W.jinx = false; run.jinx = false;
  run.hp -= dmg; if (z && run.M.ember && z.state !== 'dead') ignite(W, z, 1, run.M.ember * powOf(run)); if (z && run.M.bolt) arc(W, [W.px, W.fy + CFG.EYE + 0.2, W.base + 0.2], [z, ...nearest(W, [z.x, 0, z.s], 2, 4.5, [z.id])].filter(hittable), run.M.bolt * powOf(run));
  if (run.hp <= 0 && run.second) { run.second = false; run.hp = run.maxHp * run.M.second; W.safe = 3; for (const o of alive(W)) hurt(W, o, 60 * powOf(run), 'torso', { blast: true, push: 3, d: [0, 0.3, 1] }); emit(W, 'revive', {}); return; }
  run.hp = Math.max(0, run.hp); emit(W, 'hurt', { id: z ? z.id : 0, hp: run.hp, dmg, x }); if (run.hp <= 0) { run.killer = { kind: z ? z.type : j ? j.who || null : null, how: j ? 'shot' : 'melee', n: closeN(W, 5), block: blocked, off: !!(z && Math.abs(angles(W, z.x, z.fy + z.d.h * 0.6, z.s)[0] - W.aim.yaw * CFG.CAM_K) > CFG.VIEW) }; run.bossLeft = W.mode === 'boss' && W.boss && W.boss.state !== 'dead' ? clampN(W.boss.hp / W.boss.hp0, 0, 1) : null; run.half = W.base >= W.P.boss * CFG.LORE[2]; W.done = 'lose'; run.over = 'lose'; emit(W, 'lose', { killer: run.killer, bossLeft: run.bossLeft }); }   /* кто погасил: вид врага (у снаряда — кто бросил), чем, сколько врагов было ближе 5 м, стоял ли щит (поднят рано), бил ли из-за края кадра */
}

// ---------- Росчерк и страж ----------
// Знак одной линией от прицела, в долях ширины кадра (x вправо, y вниз); flip уводит его к середине экрана
function signShape(kind, flip) {
  const P = [], n = 40; for (let i = 0; i <= n; i++) { const u = i / n; let x, y; if (kind === 'loop') { const a = Math.PI / 2 + u * 6.283; x = 0.17 * Math.cos(a); y = -0.17 + 0.17 * Math.sin(a); } else if (kind === 'wave') { x = 0.44 * u; y = -0.10 * Math.sin(u * 6.283 * 1.0); } else { const q = u * 3, k = Math.floor(Math.min(q, 2.999)), f = q - k, V = [[0, 0], [0.18, -0.30], [0.36, 0], [0, 0]]; x = V[k][0] + (V[k + 1][0] - V[k][0]) * f; y = V[k][1] + (V[k + 1][1] - V[k][1]) * f; } P.push([x * flip, y]); } return P;
}
const SIGN_KINDS = ['loop', 'wave', 'triangle'];
function startSign(W, why) { if (W.sign) return false; const kind = SIGN_KINDS[(W.run.seed + W.run.n + W.signs++) % 3]; W.grab = null; W.sign = { why, kind, pts: signShape(kind, W.aim.yaw > 0.02 ? -1 : 1), i: 0, x: 0, y: 0, t: 0, T: CFG.SIGN_T * (W.run.meta.runs ? 1 : 3), off: 0 }; emit(W, 'sign', { kind, why }); return true; }
function signMove(W, dx, dy) {
  const S = W.sign, G = CFG.SIGN_GAIN, m = Math.hypot(dx, dy) * G, n = Math.max(1, Math.ceil(m / 0.02));
  if (!S.set && S.i < 2) { S.mx = (S.mx || 0) + dx * G; if (Math.abs(S.mx) > 0.03) { S.set = true; const way = S.pts[Math.min(6, S.pts.length - 1)][0] - S.pts[0][0]; if (way * S.mx < 0) { for (const q of S.pts) q[0] = -q[0]; S.x = -S.x; emit(W, 'signflip', { kind: S.kind }); } } }   /* вести можно в любую сторону: знак зеркалится под первое движение пальца */
  for (let k = 0; k < n && W.sign === S; k++) { S.x += dx * G / n; S.y += dy * G / n; const T = CFG.SIGN_TOL; for (let j = Math.min(S.pts.length - 1, S.i + 5); j > S.i; j--) if (Math.hypot(S.pts[j][0] - S.x, S.pts[j][1] - S.y) < T) { S.i = j; break; } const q = S.pts[S.i], d = Math.hypot(q[0] - S.x, q[1] - S.y); if (d > T * 1.6) { const e = (d - T * 1.6) / d; S.x += (q[0] - S.x) * e; S.y += (q[1] - S.y) * e; } /* след не убегает от знака */ if (S.i >= S.pts.length - 2) endSign(W, true); }
}
function endSign(W, full) { const S = W.sign; W.sign = null; W.slowOut = 0.35; emit(W, 'signed', { full, why: S.why, kind: S.kind }); runBeast(W, full ? 1 : FX.guardWeak); }
function runBeast(W, pow, again) { const run = W.run; run.guard = 0; W.beast = { id: run.meta.house, s0: W.base + 0.6, s: W.base + 0.6, x: W.px, t: 0, T: 1.7, far: CFG.GUARD_R, pow: pow * (again ? 1 : run.M.guardPow), hit: new Set(), again: !!again }; if (!again) { const h = run.M.guardHeal; if (h && healRun(run, h * pow) > 0) emit(W, 'heal', { n: h }); if (has(run, 'aegis')) W.shield = true; } emit(W, 'guard', { id: run.meta.house, pow, again: !!again }); }
function beastStep(W, dt) {
  const B = W.beast; if (!B) return; B.t += dt; const u = Math.min(1, B.t / B.T), run = W.run; B.s = B.s0 + B.far * (u * u * 0.35 + u * 0.65); B.x += (pathX(W.P, B.s) - B.x) * Math.min(1, dt * 5);
  for (const z of alive(W)) if (z.s < B.s + 0.5 && !B.hit.has(z.id)) { B.hit.add(z.id); hurt(W, z, z.d.boss ? FX.guard * powOf(run) * B.pow * FX.guardBoss : FX.guard * powOf(run) * B.pow, 'torso', { p: chestOf(W, z), d: [0, 0.4, 1], blast: true, word: 'guard', how: 'guard', v: [0, 4, 9] }); if (z.state !== 'dead' && !heavy(z) && !z.d.tough && standing(z)) { toss(W, z, [(z.x - B.x) * 2.5, 4.5, 7.5 * B.pow]); z.how = 'guard'; } }
  for (const j of W.junk) if (!j.dead && j.s < B.s + 0.5) { j.dead = true; emit(W, 'junkbreak', { id: j.id, p: [j.x, j.y, j.s] }); }
  if (u >= 1) { const back = (has(run, 'double') || run.M.st.twice) && !B.again; W.beast = null; if (back) runBeast(W, B.pow * FX.double, true); }
}

// ---------- Прицел и палец ----------
// Ближайшая к прицелу цель: враг (голова, если прицел выше груди), предмет, снаряд, люстра или стеллаж
function pickAssist(W) {
  let best = null; const R = CFG.ASSIST_R * W.gun.assist, look = (x, y, s, w, o, r = 0.2) => { const [ya, pi, m] = angles(W, x, y, s), a = Math.hypot(ya - W.aim.yaw, pi - W.aim.pitch), rr = Math.max(R, r / m); if (a < rr && (!best || a * w < best.q)) best = Object.assign({ q: a * w, a, yaw: ya, pitch: pi, m, id: 0 }, o); };
  for (const z of W.z) { if (!hittable(z) || z.state === 'fly') continue; const [hd, to] = W.shapes(z), k = W.lock === z.id ? 0.35 : 1; if (z.state === 'walk' || z.state === 'ready' || z.state === 'strike') look(hd.ax, hd.ay, hd.as, 0.85 * k, { id: z.id }); look((to.ax + to.bx) / 2, (to.ay + to.by) / 2, (to.as + to.bs) / 2, k, { id: z.id }, z.state === 'hang' ? 0.5 : 0.2); }
  for (const p of W.props) if (!p.dead && p.state !== 'fly' && p.s > W.base + 1 && p.s < W.base + 22 && !(p.kind === 'key' && p.t < 0)) look(p.x, p.kind === 'key' ? p.y : p.y + PROPS[p.kind].h * 0.5, p.s, p.kind === 'key' ? 1.25 : 1.5, { prop: p }, p.kind === 'key' ? 0.8 : 0.3);
  for (const j of W.junk) if (!j.dead && !j.back) look(j.x, j.y, j.s, 0.9, { junk: j }, 0.5);
  for (const h of W.haz) if (!h.dead && (h.kind === 'lamp' || h.kind === 'shelf') && h.s > W.base + 1.5 && h.s < W.base + 20) look(h.x, h.fy + h.y - (h.kind === 'lamp' ? 0.4 : 0), h.s, 1.7, { haz: h }, 0.55);
  return best;
}
const aimBy = (W, dx, dy, k) => { W.aim.yaw = clampN(W.aim.yaw + dx * k, -CFG.YAW_MAX, CFG.YAW_MAX); W.aim.pitch = clampN(W.aim.pitch - dy * k, CFG.PITCH_MIN, CFG.PITCH_MAX); };
const ungrab = (W, keep) => { const G = W.grab; W.grab = null; if (G && !keep) aimBy(W, G.dx, G.dy, CFG.AIM_SPAN * CFG.AIM_GAIN); };
// Сдвиг пальца в долях ширины кадра; t — время события, с (без него — часы ядра).
// Рывок: палец полетел быстро, а под прицелом есть за что схватиться — прицел замирает на цели до отрыва (или пока рывок не кончится)
function moveAim(W, dx, dy, t) {
  if (W.sign) return signMove(W, dx, dy); const I = W.in, now = t === undefined ? W.clk : t, gain = CFG.AIM_SPAN * CFG.AIM_GAIN * (W.web > 0 ? 0.45 : 1);
  I.d.push([now, dx, dy]); while (I.d.length > 1 && I.d[0][0] < now - 0.25) I.d.shift(); let sx = 0, sy = 0; for (const q of I.d) if (q[0] > now - CFG.JERK_W) { sx += q[1]; sy += q[2]; } const v = Math.hypot(sx, sy) / CFG.JERK_W; W.moved = 0.12;
  if (W.grab) { const G = W.grab; G.dx += dx; G.dy += dy; if (now - G.t0 > CFG.JERK_T || v < CFG.JERK_V * 0.4) ungrab(W); return; }
  const T = W.target; if (v >= CFG.JERK_V && W.mode !== 'stop' && !W.duel && T && T.a < CFG.ASSIST_R * 1.2 && (W.flicks >= 1 || W.run.M.star)) { W.grab = { t0: now, c0: W.clk, dx, dy, T }; return; }
  aimBy(W, dx, dy, gain * (T && !W.duel ? CFG.ASSIST_SLOW + 0.45 * clampN(T.a / CFG.ASSIST_R, 0, 1) : 1));
}
function setHold(W, on, bare) {     // bare — отрыв броском: щит не поднимается
  if (W.hold === on) return; W.hold = on; W.freeT = 0; emit(W, on ? 'press' : 'release', { flick: !!bare });
  if (!on && !bare && !W.sign && W.mode !== 'stop' && !W.duel && !W.done && W.heldT >= CFG.HELD_MIN && W.shCd <= 0 && !W.sh) { W.sh = { t: 0 }; emit(W, 'shield', { T: CFG.SHIELD_T, parry: CFG.PARRY }); if (W.lesson && W.lesson.kind === 'parry') (W.run.tried || (W.run.tried = {})).parry = true; }
}
// Отрыв пальца: f — жест (flickOf) или null. Бросок швыряет то, на чём замер прицел; прицел после броска остаётся там же
function letGo(W, f, at) {     // at — цель явно (бот, тесты)
  const G = W.grab, I = W.in; let T = at || (G ? G.T : null);
  if (f && !W.sign && !W.done) {
    if (W.mode === 'stop') { const h = I.hist.find((q) => q[0] >= W.clk - CFG.GEST_T - 0.07) || I.hist[0], i = h && h[4] >= 0 ? h[4] : W.stop ? W.stop.aim : -1; ungrab(W); if (h) { W.aim.yaw = h[1]; W.aim.pitch = h[2]; } if (W.stop && i >= 0 && !W.deal && !W.card) openDoor(W, i); setHold(W, false, true); return; }   // бросок сам уводит прицел: открывается дверь, что горела в начале рывка
    if (!G && !at) { const h = I.hist.find((q) => q[0] >= W.clk - CFG.GEST_T - 0.07) || I.hist[0]; if (h) { if (h[3]) { W.aim.yaw = h[1]; W.aim.pitch = h[2]; T = h[3]; } else T = W.target; } else T = W.target; }
    if (W.lesson && W.lesson.kind !== 'parry') (W.run.tried || (W.run.tried = {}))[W.lesson.kind] = true;   /* первая попытка жеста урока: с неё мантия урока бьёт по-настоящему */
    ungrab(W, true); if (!W.duel) fling(W, T, f); else emit(W, 'whiff', { why: 'duel', dx: f.dx, dy: f.dy, id: 0 });
  } else ungrab(W);
  setHold(W, false, !!f);   // щит — только когда отпустил без жеста
}
// Палец сырьём: type — 'down' | 'move' | 'up' | 'cancel'; x, y — в долях ширины кадра (y вниз); t — секунды
function pointer(W, type, x, y, t) {
  const I = W.in, now = t === undefined ? W.clk : t;
  if (type === 'down') { I.x = x; I.y = y; I.pts = [[now, x, y]]; I.d.length = 0; if (!W.done) setHold(W, true); return; }
  if (type === 'move') { if (!I.pts.length) return; const dx = x - I.x, dy = y - I.y; I.x = x; I.y = y; I.pts.push([now, x, y]); while (I.pts.length > 3 && I.pts[1][0] < now - 0.5) I.pts.shift(); if (!W.done) moveAim(W, dx, dy, now); return; }
  const f = type === 'up' && I.pts.length ? flickOf(I.pts, now) : null; I.pts = []; if (W.done) { W.hold = false; return; } letGo(W, f);
}

// ---------- Чудовища ----------
const hopK = (a, b, u) => { const t = clampN((u - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// Место на полукруге ожидания: первый ряд у́же, второй шире и дальше
const ringAt = (W, j) => { const row = Math.floor(j / 4), i = j % 4, a = (Math.floor(i / 2) + 0.5) * (CFG.RING[2] - CFG.RING[3] * row) * (i % 2 ? -1 : 1), R = CFG.RING[0] + CFG.RING[1] * row; return [W.px + R * Math.sin(a), W.base + R * Math.cos(a)]; };
function shoot(W, z, kind, T, dmg, hp) { const j = { id: W.nid++, own: z.id, who: z.type, kind, x: z.x + 0.3, y: z.fy + z.y + Math.min(z.d.h, 2.6) * (z.d.boss ? 1 : 0.85), s: z.s - 0.6, t: 0, T, hp, dmg, dead: false, back: false, arc: z.d.boss ? 6 : 2.2 }; j.x0 = j.x; j.y0 = j.y; j.s0 = j.s; W.junk.push(j); emit(W, 'throw', { id: z.id, jid: j.id, kind, T }); return j; }
function stepFoe(W, z, dt) {
  const d = z.d, run = W.run, P = W.P; if (W.slow > 0) dt *= FX.slowK; z.st += dt; z.age += dt; z.slow = Math.max(0, z.slow - dt * 2.2); if (z.open > 0) z.open -= dt;
  if (z.burn > 0) { z.burn -= dt; hurt(W, z, z.bd * dt * (d.boss ? 0.6 : 1), 'torso', { burn: true, blast: true, how: 'fire', v: [z.vx, z.vy, z.vs] }); if (z.state === 'dead') return; if (z.burn <= 0) z.bd = 0; else if ((has(run, 'ignis') > 2 || z.lit) && W.rnd() < dt * 0.8) { const o = nearest(W, [z.x, 0, z.s], 1, 1.8, [z.id])[0]; if (o && o.burn <= 0) ignite(W, o, 0.7); } }
  if (z.ice > 0) z.ice -= dt;
  if (z.state === 'fly') { flyStep(W, z, dt); return; }
  if (z.state === 'hang') {                 // взлетел и висит беспомощный
    if (z.s < W.base + CFG.BEHIND[0] + 0.6) z.s = W.base + CFG.BEHIND[0] + 0.6;   /* герой прошёл вперёд — висящий плывёт перед ним, а не остаётся за спиной */
    const u = Math.min(1, z.st / CFG.FLOAT_UP), H = Math.max(z.y0, CFG.FLOAT_H * (d.h < 1 ? 1.25 : 1)), y1 = z.y0 + (H - z.y0) * (1 - (1 - u) * (1 - u)) + (u >= 1 ? 0.07 * Math.sin((z.st - CFG.FLOAT_UP) * 5 + z.ph) : 0); z.vy = dt > 0 ? (y1 - z.y) / dt : 0; z.y = y1;
    if (z.zap && z.zap.n > 0 && (z.zap.t -= dt) <= 0) { z.zap.n--; z.zap.t = z.zap.every; const o = nearest(W, [z.x, 0, z.s], 5, z.zap.r, [z.id]).filter(standing)[0]; if (o) arc(W, midOf(z), [o], z.zap.dmg); }
    if (z.st >= z.T) { const sp = z.spin, a = z.ph + z.id; toss(W, z, sp ? [Math.cos(a) * 5.5, 2.5, Math.abs(Math.sin(a)) * 5 + 1.5] : [0, 0, 0]); z.soft = !sp; } return;
  }
  if (z.state === 'stuck') { if (z.st >= z.T) { toss(W, z, [z.nx * 1.2, 0, z.ns * 1.2]); z.soft = true; } return; }
  if (z.state === 'down') { if (z.st >= z.T) { z.state = 'walk'; z.st = 0; } return; }
  if (z.state === 'topple') { if (z.st >= z.T) toppled(W, z); return; }
  if (z.push > 0.01) { const p = Math.min(z.push, dt * 9 * z.push + 0.002); z.s += p; z.push -= p; }
  if (z.ice > 0) { if (!d.boss) { z.st -= dt; if (d.fly && z.y > 0.2) z.y = Math.max(0.2, z.y - dt * 3); return; } dt *= 0.45; }
  if (z.stun > 0) { z.stun -= dt; z.st -= dt; return; }
  const side = W.mode === 'boss' && !d.boss, dist = z.s - W.base, fence = (z.low ? CFG.LOW : (d.near || CFG.FENCE) + (d.boss ? 0.9 : 0)) + (side ? CFG.SIDE[2] : 0), reach = fence + CFG.REACH - (d.boss ? 0.2 : 0);   /* свита босса держится по бокам: середина с боссом и его снарядом открыта */
  if (z.state === 'window') { if (z.st > z.enter) { const u = z.st - z.enter, side = Math.sign(z.x) || 1; z.y = Math.max(0, z.y0 + 0.9 * u - 7.5 * u * u); if (u < 0.75) z.x -= side * 2.3 * dt; if (z.y <= 0) { z.y = 0; z.state = 'land'; z.st = 0; emit(W, 'land', { id: z.id }); } } return; }   // вылезает из портрета и спрыгивает
  if (z.state === 'land') { if (z.st > 0.45) { z.state = 'walk'; z.st = 0; } return; }
  if (z.state === 'hop') { const u = Math.min(1, z.st / 0.55); z.x = z.hx + (z.tx - z.hx) * hopK(0.56, 0.78, u); z.s = z.hs + (z.ts - z.hs) * hopK(0.20, 0.62, u); z.y = 1.1 * 4 * u * (1 - u); if (u >= 1) { z.y = 0; z.state = 'walk'; z.st = 0; z.hop = 0.75; emit(W, 'land', { id: z.id, heavy: true }); } return; }
  if (z.state === 'strike') { const wT = z.wT || d.wind; if (z.rush && !z.did) { const to = W.base + fence; if (z.s > to) z.s = Math.max(to, z.s - (z.s - to) * Math.min(1, dt / Math.max(dt, wT - z.st - 0.1))); }   // бросок босса: за время замаха долетает до героя
    if (!z.did && z.st >= wT) { z.did = true; if (z.s - W.base < reach + 0.5) { if (z.lesson && run.learn[z.lesson] && !(run.tried && run.tried[z.lesson]) && !W.sh) emit(W, 'spare', { id: z.id, kind: z.lesson }); else strike(W, z.dmg * (z.lesson ? 0.25 : z.rush ? CFG.RUSH[1] : 1), z); }   /* пока жест урока не пробовали ни разу, мантия урока не ранит */ if (z.state !== 'strike') return; } if (z.st > wT + 0.55) { z.state = d.boss ? 'back' : 'ready'; z.st = 0; z.rush = false; z.wT = 0; } return; }
  if (z.state === 'back') { const u = z.st / 1.5; if (dist < 8.5) z.s += 6 * dt * Math.max(0, 1 - u * 0.6); if (u >= 1) { z.state = 'walk'; z.st = 0; } return; }   // босс ударил и отплыл: бой дышит, в упор не запирает
  if (z.state === 'ready') { if (dist > reach + 0.35 || Math.abs(z.x - W.px) > (d.boss ? 1.3 : side ? CFG.SIDE[1] : 0.95)) { z.state = 'walk'; z.st = 0; } else if ((z.st > (d.again - d.wind) / (d.boss ? 1 : W.H.tm) || (!d.boss && W.pair && W.pair.id !== z.id && W.t >= W.pair.t && z.st > 0.15)) && !W.beast && !W.duel && !(!d.boss && calm(W, z)) && !W.z.some((q) => q !== z && q.d.tough && q.state === 'strike' && !q.did)) { const second = !d.boss && !!W.pair && W.pair.id !== z.id && W.t >= W.pair.t; z.state = 'strike'; z.st = 0; z.did = false; z.wT = 0; z.rush = false; if (run.learn.parry && !z.lesson && !d.boss && W.mode === 'walk' && (run.tries.parry || 0) < 6 && !W.z.some((q) => q.lesson && hittable(q)) && !W.q.some((q) => q.lesson)) { z.lesson = 'parry'; z.ctx = true; run.tries.parry = (run.tries.parry || 0) + 1; }   /* урок отражения не пропадает: ждёт первого замаха любого ближнего врага */ if (!d.boss) W.pair = !second && !z.lesson && !d.tough && W.rnd() < CFG.PAIR[2] * (W.H.tm - 1) ? { id: z.id, t: W.t + CFG.PAIR[0] + W.rnd() * (CFG.PAIR[1] - CFG.PAIR[0]) } : null;   /* пара: второй у ограды замахнётся следом */ emit(W, 'windup', { id: z.id, zid: z.id, time: d.wind, second }); if ((has(run, 'glass') || run.M.st.slow) && W.slowCd <= 0) { W.slow = FX.slowT; W.slowCd = FX.slowCd; emit(W, 'slowmo', {}); } } return; }
  if (d.boss) { if (stepBoss(W, z, dt, dist)) return; }
  else if (d.shoot) {                       // бьёт издалека: встал, замахнулся, бросил — снаряд можно отбить или схватить взмахом
    if (z.state === 'wind') { if (z.st >= d.shoot[4]) { z.state = 'throw'; z.st = 0; z.shootT = d.shoot[3] * (0.85 + W.rnd() * 0.4); shoot(W, z, d.shoot[0], d.shoot[5], d.shoot[6] * z.dmg / d.dmg, 20); } return; }
    if (z.state === 'throw') { if (z.st > 0.5) { z.state = 'walk'; z.st = 0; } return; }
    z.shootT -= dt; if (z.shootT <= 0 && dist > d.shoot[1] && dist < d.shoot[2] && !W.beast && !W.duel && !z.lesson && !calm(W, z) && W.junk.filter((j) => !j.dead).length < 2) { z.state = 'wind'; z.st = 0; emit(W, 'windup', { id: z.id, zid: z.id, time: d.shoot[4] + d.shoot[5], ranged: true, kind: d.shoot[0] }); return; }
  }
  // шаг: двоим ближним — место вплотную к герою, остальные ждут полукругом на 5–6,5 м; издалека идут по той же линии, что и герой
  const far = d.shoot && dist > 5.2 && W.slots.some((q) => q !== null); if (z.slot < 0 && (dist < 7.5 || (W.stood > 2 && dist < 20)) && !d.boss && !far) { const free = W.slots[0] === null && W.slots[1] === null, i = free ? (z.x >= W.px ? 1 : 0) : W.slots.indexOf(null);   /* герой стоит (например, перед проёмом двери), а ждущий в полукруге дальше 7,5 м — он подходит сам, иначе оба ждут вечно; ближнее место — со своей стороны */ if (i >= 0 && z.ring < 0 || i >= 0 && W.slotT <= 0) { releaseSlot(W, z); W.slots[i] = z.id; z.slot = i; W.slotT = 0.5 / W.H.tm; } else if (z.ring < 0) { let k = 0; while (W.ring[k]) k++; if (k < 12) { W.ring[k] = z.id; z.ring = k; } } }
  const k = clampN((dist - 3) / 6, 0, 1), mid = W.px + (pathX(P, z.s - 1.2) - W.px) * k, rg = z.ring >= 0 && z.slot < 0 ? ringAt(W, z.ring) : null, wl = wallAt(P, z.s);
  const goal = d.boss ? mid : z.slot >= 0 && dist < 7.5 ? W.px + CFG.SLOTS[z.slot] : rg ? clampN(rg[0], wl[1] + d.r + 0.4, wl[2] - d.r - 0.4) : mid + z.lane * (0.4 + 0.6 * k), stop = z.slot >= 0 || d.boss ? fence : rg ? rg[1] - W.base : far ? 8.6 : 7.2;
  if (d.hop && dist > stop + 1.2) { z.hop -= dt; if (z.hop <= 0) { const wide = W.rnd() < 0.5, side = Math.sign(mid - z.x + (W.rnd() - 0.5) * 1.6) || 1; z.state = 'hop'; z.st = 0; z.hx = z.x; z.hs = z.s; z.tx = clampN(z.x + side * (wide ? 2.2 : 1.1), mid - 1.7, mid + 1.7); z.ts = Math.max(W.base + stop, z.s - (wide ? 1.3 : 2.5)); emit(W, 'hop', { id: z.id }); } return; }
  let v = z.v * (1 + (d.boss ? 0 : CFG.RAGE_V * W.rage)) * (1 - 0.85 * z.slow * (1 - 0.7 * W.rage)), want = goal; const T = W.thorn;
  if (T && !d.fly && Math.abs(z.s - T.s) < FX.thornR) { v *= 1 - FX.thornSlow * T.n; hurt(W, z, FX.thornDps * T.n * powOf(run) * dt * (d.boss ? 0.5 : 1), 'torso', { burn: true, blast: true, how: 'word' }); if (z.state === 'dead') return; }
  if (d.weave && dist > 4 && !rg) want += Math.sin(z.st * 2.6 + z.ph) * d.weave; if (d.fly) { const hy = dist < 3.5 ? 1.35 : z.hy || 1.3; z.y += (hy + 0.14 * Math.sin(z.age * 5 + z.ph) - z.y) * Math.min(1, dt * 2.6); }
  if (!d.fly && z.age > 1.5 && dist > 3) for (const q of P.near[clampN(Math.floor(z.s), 0, P.near.length - 1)]) { const bx = q[0], bs = q[1], br = q[2]; if (z.s > bs - br - 0.3 && z.s < bs + br + 3 && Math.abs(want - bx) < br + d.r + 0.2) want = bx + (Math.sign(pathX(P, bs) - bx) || 1) * (br + d.r + 0.35); }
  if (side && !d.fly) { const sd = z.sd || (z.sd = (z.slot >= 0 ? CFG.SLOTS[z.slot] : z.x - W.px) >= 0 ? 1 : -1); want = clampN(W.px + sd * Math.max(CFG.SIDE[0], Math.abs(want - W.px)), wl[1] + d.r + 0.4, wl[2] - d.r - 0.4); }
  const vh = inVoid(W, want, z.s); if (vh) want = vh.x - vh.side * (d.r + 0.5);   // по своей воле за край не ходят
  let ax = clampN((want - z.x) * 1.6, -v * 0.85 - 0.3, v * 0.85 + 0.3); const off = Math.abs(want - z.x); if (dist < 5.5 && off > 0.9 && z.slot >= 0) v *= Math.max(0.12, 1 - (off - 0.9) * 0.6);   // сбоку сперва выходит на линию
  for (const o of W.z) { if (o === z || !standing(o)) continue; const ex = z.x - o.x, es = z.s - o.s, m = ex * ex + es * es, R = d.r + o.d.r + 0.16; if (m < R * R && m > 1e-5) { const q = (R - Math.sqrt(m)) / R; ax += Math.sign(ex || z.ph - 3) * q * 1.6; if (es > 0) v *= 1 - 0.6 * q; } }
  z.vx += (ax - z.vx) * Math.min(1, dt * 6); z.x += z.vx * dt; if (dist > stop) z.s = Math.max(W.base + stop, z.s - v * dt); else if (rg && dist < stop - 0.3) z.s += Math.min(stop - dist, 1.2 * dt);   // герой подошёл — ждущие пятятся, держат полукруг
  else if (!rg && !d.boss && dist < stop - 0.3) z.s += Math.min(stop - dist, CFG.BEHIND[dist < 1.2 ? 1 : 2] * dt);   /* оказался за спиной или вплотную (упал после броска, герой прошёл мимо) — обегает героя и встаёт у ограды */
  if (z.slot >= 0 && !d.boss) { const o = W.slots[1 - z.slot], q = o !== null && W.z.find((e) => e.id === o); if (q && q.state === 'walk' && q.slot === 1 - z.slot && (z.x - q.x) * (CFG.SLOTS[z.slot] - CFG.SLOTS[q.slot]) < 0 && Math.abs(z.x - q.x) > 0.15) { W.slots[z.slot] = q.id; W.slots[q.slot] = z.id; const t = z.slot; z.slot = q.slot; q.slot = t; } }   /* двое у ограды стоят крест-накрест — меняются местами, иначе тела держат друг друга и никто не бьёт */
  if (dist <= reach && (dist > stop - 0.6 || d.boss) && off < 0.5 && z.y < 1.9 && (z.slot >= 0 || d.boss)) { z.state = 'ready'; z.st = d.again - d.wind - 0.15; }
}
function stepBoss(W, z, dt, dist) {     // true — стоит на месте и занят
  const d = z.d, hp = z.hp / z.hp0; if (z.state === 'entry') { if (z.st > 2.4) { z.state = 'walk'; z.st = 0; z.tick = 0; } return true; }
  if (z.state === 'duel') return true; if (z.state === 'open') { if (z.open <= 0) { z.state = 'walk'; z.st = 0; } return true; }
  if (z.state === 'wind') { if (z.st > 1.35) { z.state = 'throw'; z.st = 0; const H = hardOf(depth(W.run, W.base)); shoot(W, z, z.type, 1.9, 0.69 * z.dmg, 60 * H.hp); } return true; }
  if (z.state === 'throw') { if (z.st > 0.8) { z.state = 'walk'; z.st = 0; } return true; } if (z.state === 'call') { if (z.st > 1.5) { z.state = 'walk'; z.st = 0; } return true; }
  if (z.duelT > 0) z.duelT -= dt; if (z.duels < 2 && hp < CFG.DUEL[5 + z.duels] && !(z.duelT > 0) && !W.sign && !W.beast) { startDuel(W, z); return true; }
  z.tick = (z.tick || 0) + dt; if ((hp < 0.80 && z.calls < 1) || (hp < 0.50 && z.calls < 2) || (hp < 0.22 && z.calls < 3)) { z.calls++; z.state = 'call'; z.st = 0; const [type, n] = d.call; bossGroup(W, type, n + (z.calls > 1 ? 1 : 0), 0.8, 0.7); emit(W, 'call', { id: z.id }); return true; }
  if (dist > 4.5 && z.tick > d.throwT[hp < 0.45 ? 1 : 0]) { z.tick = 0; z.st = 0; if (z.throws++ % 2 && dist < 11) { const wT = d.wind + CFG.RUSH[0]; z.state = 'strike'; z.did = false; z.rush = true; z.wT = wT; emit(W, 'windup', { id: z.id, zid: z.id, time: wT, kind: 'rush' }); return true; }   // через раз вместо проклятия — бросок через весь зал
    z.state = 'wind'; emit(W, 'bosswind', { id: z.id, time: 1.35 }); emit(W, 'windup', { id: z.id, zid: z.id, time: 1.35 + 1.9, ranged: true, kind: z.type }); return true; } return false;
}
function bossGroup(W, type, n, at, gap) {
  const P = W.P, s0 = W.base, near = P.spawns.filter((q) => q.s > s0 + 6 && q.s < s0 + 20 && (q.y < 1 || FOES[type].weave || FOES[type].fly)), H = hardOf(depth(W.run, s0)); for (let i = 0; i < n; i++) { const sp = near.length ? near[(i * 2 + W.nid) % near.length] : { s: s0 + 13, x: pathX(P, s0) + (i % 2 ? -3 : 3), y: 0, kind: 'side' }; W.q.push({ t: W.t + at + i * gap, type, sp, g: { id: -1, hp: H.hp, v: H.v, dmg: H.dmg } }); } W.q.sort((a, b) => a.t - b.t);
}
function startBoss(W) { const P = W.P, n = W.run.n, H = hardOf(depth(W.run, P.boss)), type = BOSS_OF[P.id] || 'boss', s = Math.min(P.boss + 15, P.exit + 1); legReward(W, true); W.mode = 'boss'; W.bossT = 0; W.propT = 1.5; { const h = healRun(W.run, CFG.BOSS_PRE); if (h > 0.5) emit(W, 'heal', { n: h }); } spawn(W, type, { s, x: pathX(P, s), y: 0, kind: 'far' }, { id: -1, hp: rowOf(CFG.BOSS_K, n), v: 1, dmg: CFG.BOSS_DMG * Math.pow(kAt(n), CFG.K_DMG) }); emit(W, 'boss', { type }); bossGroup(W, FOES[type].call[0], 2, 4, 1.2); }
function bossDown(W, z) { const run = W.run, first = run.beaten !== run.n; run.beaten = run.n; run.after = true; markAt(run, W.base); if (run.meta.lore) delete run.meta.lore[run.n]; if (first) { run.points += CFG.BOSS_POINT; run.places++; run.picks++; run.rareNext = 'boss'; earn(W, CFG.PAY_BOSS * payOf(run.n)); healRun(run, CFG.BOSS_HEAL); } W.open = true; W.mode = 'walk'; emit(W, 'bossdown', { id: z.id, type: z.type }); findItem(W, 'boss', z); }   /* победа засчитывается один раз на место похода; run.after — «Продолжить» вернёт к открытому выходу, а не к живому боссу */
// Поединок лучей: узел дрожит между героем и боссом, палец держит на нём прицел. k: −1 — узел у героя, 1 — у босса
function duelNode(W, z) { const D = W.duel, c = midOf(z), a = [W.px + 0.15, W.fy + CFG.EYE - 0.25, W.base + 0.9], u = 0.5 + 0.3 * D.k, w = 0.5 + 0.5 * Math.min(1, D.t / 1.5); D.x = a[0] + (c[0] - a[0]) * u + (Math.sin(D.t * 2.9 + 1) * 0.40 + Math.sin(D.t * 7.1) * 0.05) * w; D.y = a[1] + (c[1] + 0.3 - a[1]) * u + (Math.sin(D.t * 3.7) * 0.24 + Math.sin(D.t * 8.3 + 2) * 0.04) * w; D.s = a[2] + (c[2] - a[2]) * u; const g = angles(W, D.x, D.y, D.s); D.yaw = g[0]; D.pitch = g[1]; }
function startDuel(W, z) { z.duels++; releaseSlot(W, z); z.state = 'duel'; z.st = 0; W.grab = null; W.sh = null; W.duel = { id: z.id, t: 0, T: CFG.DUEL[0], k: 0, hold: 0, on: false, x: 0, y: 0, s: 0, yaw: 0, pitch: 0 }; for (const j of W.junk) j.dead = true; duelNode(W, z); emit(W, 'duel', { id: z.id, T: CFG.DUEL[0] }); }
function duelStep(W, dt) {
  const D = W.duel, z = W.z.find((q) => q.id === D.id); if (!z || !hittable(z)) { W.duel = null; return; } D.t += dt; duelNode(W, z); D.on = W.hold && Math.hypot(D.yaw - W.aim.yaw, D.pitch - W.aim.pitch) < CFG.DUEL[2]; D.k = clampN(D.k + (D.on ? dt / CFG.DUEL[1] : -dt * 0.45), -1, 1); D.hold = clampN(D.k, 0, 1);
  if (D.k < 1 && D.t < D.T) return; const win = D.k >= 1; W.duel = null; emit(W, 'duelend', { id: z.id, win });
  if (win) { z.state = 'open'; z.st = 0; z.open = CFG.DUEL[4]; z.lost = 0; W.flicks = W.flickMax; z.hp = Math.max(1, z.hp - z.hp0 * CFG.BOSS_DUEL); emit(W, 'hit', { id: z.id, part: 'torso', armor: false, dmg: z.hp0 * CFG.BOSS_DUEL, p: midOf(z), blast: true, duel: true }); }
  else { const run = W.run, dmg = Math.min(CFG.DUEL[3], run.hp - 1); z.state = 'walk'; z.st = 0; z.tick = 0; z.lost = (z.lost || 0) + 1; if (z.lost < 3) { z.duels--; z.duelT = CFG.DUEL[7]; } else z.lost = 0;   // проигрыш не убивает: урон и повтор (до трёх раз)
    W.safe = CFG.HURT_SAFE; if (dmg > 0) { run.hp -= dmg; emit(W, 'hurt', { id: z.id, hp: run.hp, dmg, x: 0, duel: true }); } }
}

// ---------- Привал, двери, сделки ----------
const unsent = (run) => Math.max(0, run.sparks - run.sent);
/* искры за шестой экземпляр вещи: run.dup — сколько положено всего, run.dupIn — сколько уже лежит в run.sparks; доплата разницы (снимок участка мог быть собран с «карманом», где dup новее) */
function dupPay(run) { const d = (run.dup || 0) - (run.dupIn || 0); if (d > 0) run.sparks = (run.sparks || 0) + d; run.dupIn = Math.max(run.dup || 0, run.dupIn || 0); return Math.max(0, d); }
/* точка «Продолжить»: место героя, метры и условие спора записываются вместе */
function markAt(run, s) { run.at = s; run.atD = run.dist; run.jinxLeg = !!run.jinx; }
// Награда за дверью приходит в конце участка: книга, вещь или искры. Зелье и сделка — сразу за дверью, череп — элитой на пути
// Награда двери. Страница и монеты — на первом шаге за дверью (end = false); вещь лежит в сундуке за дверью, а не разбил его — отдаётся в конце участка (end = true)
function legReward(W, end) { const run = W.run, p = run.path; if (!p || !p.sign || p.paid) return; p.paid = true; const k = p.k || 1; if (p.sign === 'book') { run.picks += k; if (p.mod) run.rareNext = run.rareNext || 'rare'; } else if (p.sign === 'chest') { findItem(W, p.mod || k > 1 ? 'elite' : 'door', end ? null : { x: W.px, fy: W.fy, s: W.base + 2 }); if (k > 1) earn(W, CFG.PAY_COINS * payOf(run.n)); } else if (p.sign === 'coins') earn(W, CFG.PAY_COINS * payOf(run.n) * (p.mod ? 1.5 : 1) * k); else if (p.sign === 'skull' && k > 1) run.picks++; else return; emit(W, 'reward', { what: p.sign, x: k }); }
function reachStop(W) {
  const run = W.run, r = rngOf(run, 91), P = W.P; W.mode = 'stop'; W.v = 0; W.grab = null; W.sh = null; legReward(W, true); if (run.meta.runs >= 2 && !run.meta.own.robe_pupil) findItem(W, 'owl', null); if (run.n0 > 0 && run.n === run.n0 && !run.leg && !run.far) { run.far = true; earn(W, CFG.SKIP_GIFT[0] * payOf(run.n)); if (W.rnd() < CFG.SKIP_GIFT[1] * run.n0) findItem(W, 'owl', null); }   /* начал не из замка: сова несёт посылку за пройденные места — искры и, если повезёт, вещь */   /* вторая вещь обещана к третьему походу: сова приносит мантию на первый же привал */ run.points += CFG.STOP_POINT; const heal = healRun(run, CFG.STOP_HEAL + run.M.brew), gifts = [pickOf(GIFTS, r)]; if (run.M.st.gift) gifts.push(pickOf(GIFTS.filter((g) => g !== gifts[0]), r)); gifts.forEach((g) => gain(W, g, CFG.PAY_GIFT / CFG.PAY_CHEST)); run.leg++; markAt(run, W.base); run.via = null; const sent = Math.round(unsent(run)); run.sent = run.sparks;
  run.doors = doorsOf(run, P); run.atDoor = true; W.stop = stopOf(W, heal, gifts, sent); const doors = W.stop.doors; emit(W, 'stop', { i: run.leg - 1, heal, gifts, sent, doors });   /* двери решены один раз и лежат в run: «Продолжить» у дверей покажет те же */
  if (Object.keys(run.meta.own).length <= 2) findItem(W, 'owl', null);   // первая настоящая вещь обещана до первого привала: не нашёл в сундуке — принесла сова
}
// Дверь выбирают прицелом и открывают взмахом (letGo); эту же функцию зовёт касание по знаку
function openDoor(W, i) {
  if (W.mode !== 'stop' || !W.stop || W.deal || W.card || !W.stop.doors[i] || W.stop.open !== undefined) return false; const run = W.run, d = W.stop.doors[i], P0 = PLACES[W.place]; W.stop.open = i; run.path = { sign: d.sign, mod: d.mod, theme: d.theme, k: 1 }; run.via = i;
  W.P = viaDoor(P0, (P0.doors[run.leg - 1] || [])[i]); startLeg(W); W.gate = run.leg < P0.stops.length && P0.doors[run.leg] ? P0.doors[run.leg][0].s : 1e9; emit(W, 'door', { i, door: d.door, sign: d.sign, mod: d.mod });
  if (d.sign === 'potion') { const h = healRun(run, d.mod ? 45 : 30); run.potT = 45; emit(W, 'heal', { n: h }); }
  if (d.sign === 'portrait') { const D = dealOf(W); if (D) { W.deal = D; emit(W, 'deal', D); return true; } }
  run.atDoor = false; W.mode = 'walk'; W.stop = null; return true;
}
function dealOf(W) {
  const run = W.run, r = rngOf(run, 133), ws = wordsOf(run), u = Math.round(unsent(run)), ok = DEAL_ORDER.filter((k) => (k === 'blood' ? run.hp > DEALS.blood.hp + 12 : k === 'swap' ? ws.length >= 2 : k === 'toll' ? u >= DEALS.toll.min : k === 'oath' ? run.maxHp > 55 && run.extra < 2 : true)), kind = pickOf(ok, r), d = DEALS[kind];
  return { kind, who: Math.floor(r() * 8), hp: d.hp || 0, sparks: kind === 'toll' ? Math.max(d.min, Math.round(u * d.part)) : 0, n: d.n || 0 };
}
function answerDeal(W, yes) {
  const run = W.run, D = W.deal; if (!D) return false; W.deal = null;
  if (yes) { if (D.kind === 'blood') { run.hp = Math.max(1, run.hp - D.hp); run.picks++; run.rareNext = run.rareNext || 'rare'; } else if (D.kind === 'bet') { W.jinx = true; run.jinx = run.jinxLeg = true; run.path.sign = 'book'; run.path.k = 2; run.path.paid = false; W.pay = W.base; }   /* спор: следующий удар твой, зато две страницы сразу за дверью */ else if (D.kind === 'toll') { run.sparks -= D.sparks; findItem(W, 'deal', null); } else if (D.kind === 'oath') { run.maxHp -= D.hp; run.hp = Math.min(run.hp, run.maxHp); run.extra += D.n; W.flickMax = flickMax(run); W.flicks = Math.min(W.flickMax, W.flicks + D.n); } else if (D.kind === 'hush') { run.path.hush = true; W.mute = true; run.picks += D.n; }
    else if (D.kind === 'swap') { const ws = wordsOf(run), a = ws[0], b = ws[1], up = a.r <= b.r ? a : b; for (const q of [a, b]) delete run.cards[q.id + ':' + q.dir]; setForm(run, a.dir, b.id); setForm(run, b.dir, a.id); if (up.r < 3) run.cards[up.id] = up.r + 1; run.cards[b.id + ':' + a.dir] = has(run, b.id); run.cards[a.id + ':' + b.dir] = has(run, a.id); } }
  emit(W, 'dealt', { kind: D.kind, yes: !!yes }); run.atDoor = false; W.mode = 'walk'; W.stop = null; return true;
}

// ---------- Находки ----------
// Что выпало: первые две вещи обещаны (палочка в первом походе, мантия за первого босса или к третьему походу), дальше — по шансу и редкости
function rollItem(run, from, r) {
  const m = run.meta, n = Object.keys(m.own).length, D = CFG.DROP[from] || CFG.DROP.chest; if (n <= 2) return 'wand_ash'; if (!m.own.robe_pupil && (from === 'owl' || from === 'boss' || (n === 3 && m.runs >= 2))) return 'robe_pupil';   /* мантия ученика: за первого босса — всегда, если её ещё нет */
  if (r() > D[0]) return null; const L = run.M.luck, w = [D[1][0] / (1 + 0.6 * L + 0.15 * run.n), D[1][1], D[1][2] * (1 + 0.5 * L + 0.2 * run.n), D[1][3] * (1 + 0.8 * L + 0.25 * run.n)]; let t = r() * (w[0] + w[1] + w[2] + w[3]), k = 0; while (k < 3 && t > w[k]) { t -= w[k]; k++; }
  const ws = SLOT_ORDER.map((s) => (wornOf(m, s) && ITEMS[wornOf(m, s)].r > 0 ? 1 : 3)); let q = r() * ws.reduce((a, b) => a + b, 0), si = 0; while (si < 5 && q > ws[si]) { q -= ws[si]; si++; } return ITEM_ORDER.find((id) => ITEMS[id].slot === SLOT_ORDER[si] && ITEMS[id].r === k + 1) || null;
}
// Вещь в сумку: новая или звезда к имеющейся (до 5); шестой дубль — искрами
function gainItem(o, id) { const own = o.own || (o.own = {}), was = own[id] || 0; if (was >= 5) { o.sparks = (o.sparks || 0) + CFG.STAR_SPARKS; return { id, isNew: false, stars: 5, was, sparks: CFG.STAR_SPARKS }; } own[id] = was + 1; (o.fresh || (o.fresh = {}))[id] = 1; return { id, isNew: !was, stars: was + 1, was }; }
// Находка в бою: событие find, мир стоит, пока карточку не закроют (closeFind)
function findItem(W, from, at) {
  const run = W.run, src = run.n + '/' + from + '/' + (from === 'boss' ? '' : at && at.d ? 'g' + at.g : at && at.src ? at.src : 'leg' + run.leg), got = run.got || (run.got = {}); if (src in got) return !!got[src];   /* источник уже сыграл (до «Продолжить»): второй раз не даёт ничего */
  const id = rollItem(run, from, W.rnd); got[src] = id || 0; if (!id) return false; const m = run.meta, g = gainItem(m, id); if (g.sparks) { run.dup = (run.dup || 0) + g.sparks; dupPay(run); delete m.sparks; } delete m.fresh; run.found.push(id);
  const slot = ITEMS[id].slot, c = { ...g, from: from === 'door' || from === 'owl' || from === 'deal' ? 'chest' : from, src: from, slot, cur: wornOf(m, slot), r: ITEMS[id].r, p: at ? [at.x, (at.fy || 0) + 0.7, at.s] : null }; (W.cards || (W.cards = [])).push(c); if (!W.card) W.card = W.cards.shift(); run.card = W.card; run.cardQ = W.cards.slice(); emit(W, 'find', c); return true;
}
function wearItem(s, id, run) {     // надеть: в сохранении и, если идёт поход, в его снимке — числа пересчитываются сразу
  const slot = ITEMS[id] && ITEMS[id].slot; if (!slot) return false; if (s) { if (!starsOf(s, id)) return false; s.wear = { ...(s.wear || {}), [slot]: id }; if (s.fresh) delete s.fresh[id]; }
  const r = run || (s && s.run); if (r && r.meta && starsOf(r.meta, id)) { r.meta.wear = { ...r.meta.wear, [slot]: id }; const was = r.M.hp; r.M = statsOf(r.meta); r.M.hp = Math.round(r.M.hp * (1 + (r.lore || 0))); r.mhp = r.M.hp; const d = r.M.hp - was; r.maxHp += d; r.hp = Math.max(1, Math.min(r.maxHp, r.hp + Math.max(0, d))); } return true;
}
function closeFind(W, wear) { const c = W.card, run = W.run; if (!c) return false; if (wear) { wearItem(null, c.id, run); refit(W); } W.card = W.cards && W.cards.length ? W.cards.shift() : null; run.card = W.card; run.cardQ = (W.cards || []).slice(); return true; }
// «Карман» похода: то, что нельзя потерять и что не зависит от места. Снимок посреди участка = снимок его начала + pocket(run): метры и искры не смешиваются с началом того же участка
const pocket = (run) => JSON.parse(JSON.stringify({ found: run.found, kept: run.kept, got: run.got || {}, card: run.card || null, cardQ: run.cardQ || [], dup: run.dup || 0, learn: run.learn, tries: run.tries, meta: run.meta }));
// Найденное сразу твоё: перенос находок похода в сохранение (можно звать после каждой находки, повтор не удваивает)
function keep(s, run) { for (let i = run.kept || 0; i < run.found.length; i++) { const g = gainItem(s, run.found[i]); if (g.sparks) s.sparks -= g.sparks; } run.kept = run.found.length; for (const k in run.learn) if (run.learn[k] === false) (s.tips || (s.tips = {}))['l_' + k] = 1;   /* искры за шестой дубль уже лежат в run.sparks */ for (const k of SLOT_ORDER) { const id = run.meta.wear[k]; if (id && starsOf(s, id)) s.wear[k] = id; } }

// ---------- Уроки первого похода ----------
// Одинокая мантия, время вязнет, пока жест не сделан: взмах вбок, вверх и вниз, отражение. Повторяется, пока не получится
function lessonStep(W) {
  const z = W.z.find((q) => q.lesson && hittable(q)); if (z && z.ctx && !(z.state === 'strike' && !z.did)) { z.lesson = null; z.ctx = false; if (W.lesson) W.lesson = null; return 1; }   /* урок на обычном враге живёт один замах */
  if (!z || !W.run.learn[z.lesson]) { if (W.lesson) W.lesson = null; return 1; } let L = W.lesson;
  if (!L || L.id !== z.id) { L = W.lesson = { kind: z.lesson, id: z.id, step: '', slow: 1, aim: false, t: 0 }; emit(W, 'lesson', { kind: L.kind, id: z.id }); }
  const dist = z.s - W.base, wind = z.state === 'strike' && !z.did, step = L.kind === 'parry' ? (wind && z.st > z.d.wind - 0.45 ? 'release' : 'hold') : L.kind === 'combo' ? (z.state === 'hang' ? 'down' : 'up') : 'side'; if (L.kind !== 'parry') W.flicks = Math.max(W.flicks, 1); L.t += CFG.DT; L.aim = !!(W.target && W.target.id === z.id);
  if (step !== L.step) { L.step = step; emit(W, 'lesson', { kind: L.kind, id: z.id, step }); }
  L.slow = L.kind === 'parry' ? (wind && z.st > z.d.wind - 0.5 ? 0.2 : 1) : z.state === 'hang' ? 0.3 : dist < CFG.LESSON[0] && standing(z) ? CFG.LESSON[1] : 1; return L.slow;
}
function learned(W, kind) { if (!W.run.learn[kind]) return; W.run.learn[kind] = false; emit(W, 'learned', { kind }); }
function lessonEnd(W, z) { const k = z.lesson, run = W.run; if (!k || !run.learn[k]) return; const n = run.tries[k] = (run.tries[k] || 0) + 1; if (n >= 3) return;   // три попытки — и идём дальше; урок вернётся в следующем походе
  if (z.ctx || k === 'parry') return;   /* урок шёл на обычном враге или мантия отражения погибла: новую не зовём, урок перейдёт на ближайший обычный замах */ W.q.push({ t: W.t + 1.3, type: 'walker', sp: ahead(W, 'walker'), g: { id: -1, hp: 1, v: 1, dmg: 1 }, lesson: k }); W.q.sort((a, b) => a.t - b.t); }

// Герой успел пройти место выхода: чудовище выйдет из следующего впереди
function ahead(W, type) { const d = FOES[type], a = W.P.spawns.filter((q) => q.s > W.base + 9 && q.s < W.base + 24 && q.s < W.gate - 1 && (q.y < 1 || d.weave || d.fly)); return a.length ? a[Math.floor(W.rnd() * a.length)] : { s: Math.min(W.base + 20, W.gate - 1.5), x: pathX(W.P, W.base + 20), y: 0, kind: 'far' }; }
// Куда швырнуть того, кто под прицелом: ближайшая опасность. Вернёт { dx, dy (оси экрана, y вверх), kind, p, id } или null
function dangerOf(W, z, far) {
  const c = midOf(z), g0 = angles(W, c[0], c[1], c[2]); let best = null;
  for (const h of W.haz) { if (h.side === 0 || (h.dead && h.kind !== 'glass')) continue; const q = hazPoint(h, c); if (!q) continue; const x = q[0], y = q[1], s = q[2], D = Math.hypot(x - c[0], s - c[2]); if (D > far) continue; const w = D * (h.kind === 'void' || h.kind === 'spike' ? 0.6 : h.kind === 'glass' ? 1.3 : 1); if (!best || w < best.w) best = { w, kind: h.kind, p: [x, y, s], id: h.id }; }
  if (!best) return null; const g = angles(W, best.p[0], best.p[1], best.p[2]), ex = (g[0] - g0[0]) * Math.cos(g0[1]), ey = g[1] - g0[1], l = Math.hypot(ex, ey) || 1; return { dx: ex / l, dy: ey / l, kind: best.kind, p: best.p, id: best.id };
}

function step(W) {
  const real = CFG.DT, run = W.run; W.clk += real; if (W.done) { W.t += real; return; }
  if ((W.card || W.deal) && !W.sign) return;  // находка или сделка на экране: мир стоит; начатый росчерк доигрывает или выходит по времени, иначе его некому снять
  if (W.grab && W.clk - W.grab.c0 > CFG.JERK_T + 0.12) ungrab(W);
  if (W.sign) { const S = W.sign; S.t += real; if (!W.hold) { S.x += (S.pts[S.i][0] - S.x) * 0.2; S.y += (S.pts[S.i][1] - S.y) * 0.2; } if (S.t >= S.T) endSign(W, false); }
  W.slowOut = Math.max(0, (W.slowOut || 0) - real); W.hush = Math.max(0, W.hush - real); W.halt = Math.max(0, W.halt - real); const ls = W.sign || W.mode === 'stop' ? 1 : lessonStep(W);
  const dt = real * (W.sign ? CFG.SIGN_SLOW : W.slowOut > 0 ? 1 - W.slowOut * 1.8 : 1) * (W.hush > 0 ? CFG.PARRY_SLOW[1] : 1) * ls, P = W.P, I = W.in;
  W.t += dt; run.time += real; W.safe = Math.max(0, W.safe - dt); W.kick = Math.max(0, W.kick - dt * 5); W.moved = Math.max(0, (W.moved || 0) - real); W.fresh = Math.max(0, W.fresh - dt); W.slow = Math.max(0, W.slow - dt); W.slowCd = Math.max(0, W.slowCd - dt); W.free = Math.max(0, W.free - dt); W.web = Math.max(0, W.web - dt); W.slotT = Math.max(0, (W.slotT || 0) - dt); if (run.potT > 0) run.potT -= dt; if (W.furyT > 0 && (W.furyT -= dt) <= 0) W.fury = 0;
  if (run.picks < (W.picks0 || 0)) W.bookAt = W.t; W.picks0 = run.picks;
  W.flickMax = flickMax(run); if (W.flicks < W.flickMax) W.flicks = Math.min(W.flickMax, W.flicks + dt / flickT(run)); if (W.sh) { W.sh.t += dt; if (W.sh.t > CFG.SHIELD_T) { W.sh = null; W.shCd = CFG.SHIELD_CD; } } else W.shCd = Math.max(0, W.shCd - dt);
  const S = W.style; if (S.t > 0 && (S.t -= dt) <= 0) { S.x = 1; S.k = null; emit(W, 'style', { name: null, x: 1, n: 1 }); }
  if (W.mode === 'stop') { const st = W.stop; if (st) { st.t += real; let a = -1, m = 9; st.doors.forEach((d, i) => { const q = Math.abs(d.yaw - W.aim.yaw); if (q < m) { m = q; a = i; } }); if (a !== st.aim) { st.aim = a; emit(W, 'doorpick', { i: a }); } I.hist.push([W.clk, W.aim.yaw, W.aim.pitch, null, a]); if (I.hist.length > 14) I.hist.shift(); }   /* горит ближайшая к прицелу дверь */ W.target = null; W.parry = null; W.danger = null; W.charge = null; return; }
  if (W.duel) duelStep(W, real); const fdt = W.halt > 0 ? 0 : W.duel ? dt * 0.12 : dt;
  // шаг героя
  const live = alive(W); let near = 99; for (const z of live) if (z.state !== 'fly') near = Math.min(near, z.s - W.base); const hold = W.door0 !== null && W.door0 !== undefined && W.base > W.door0 - 7.3 && W.base < W.door0 + 0.6 && (live.length > 0 || W.q.length > 0), was = W.v, RU = CFG.HURRY; let goal = W.mode === 'boss' || near < CFG.STAND || hold ? 0 : near < CFG.NEAR ? CFG.V_NEAR : CFG.V_FREE;   /* в проём двери с живыми врагами герой не идёт: косяк закрывает обзор */ W.near = near;
  /* предохранитель: герой стоит из-за врага, который не бьёт и не виден прицелу (за спиной, вплотную сбоку) дольше BEHIND[3] с — враг переставляется вперёд, к ограде */
  if (W.mode === 'walk') for (const z of live) { const dz = z.s - W.base, on = (z.state === 'walk' || z.state === 'ready' || z.state === 'land') && !z.d.boss && dz < CFG.STAND && W.v < 0.05 && (dz < 0.6 || Math.abs(Math.atan2(z.x - W.px, Math.max(0.1, dz))) > CFG.YAW_MAX + 0.12); z.lost = on ? (z.lost || 0) + real : 0;
    if (z.lost > CFG.BEHIND[3]) { const d = z.d, s = W.base + (z.low ? CFG.LOW : d.near || CFG.FENCE) + 0.4, wl = wallAt(P, s); releaseSlot(W, z); z.s = s; z.x = clampN(W.px + (z.x >= W.px ? 0.5 : -0.5), wl[1] + d.r + 0.4, wl[2] - d.r - 0.4); z.vx = 0; z.fy = floorAt(P, s); z.state = 'walk'; z.st = 0; z.lost = 0; emit(W, 'regroup', { id: z.id, p: [z.x, z.fy, z.s] }); } }
  /* бег: впереди пусто и встреч на участке не осталось — герой бежит до привала, зала босса или выхода, а не бредёт; если до привала дальше, чем добежать за четыре секунды, выбегает пара догоняющих */
  W.empty = W.mode === 'walk' && !live.length && !W.q.length && !W.sign ? (W.empty || 0) + real : 0; let rush = false; if (W.empty > RU[0] && (W.open || !W.groups.some((q) => !q.done && !q.lesson))) { const g = W.groups.find((q) => !q.done), st = P.stops[run.leg], rem = Math.min(W.open ? P.exit : st !== undefined ? st : P.boss, g && !W.open ? Math.max(g.at, W.base) : 1e9) - W.base;
    if (!W.open && !g && st !== undefined && rem > RU[4]) { const type = CHASE_OF[P.id] || 'runner'; W.tails = (W.tails || 0) + 1; W.groups.push({ at: W.base, theme: (THEMES[P.id] || THEMES.castle)[0].id, q: [0, 1].map((i) => ({ t: i * 0.3, type, sp: null })), n: 2, hp: W.H.hp, v: W.H.v, dmg: W.H.dmg, id: 900 + run.leg * 10 + W.tails, done: false, left: 2, t0: 0, last: 0, lesson: undefined, elite: false, chase: true, pull: true }); }
    else if (rem > 0.05) { rush = true; goal = Math.max(goal, Math.min(RU[1], Math.sqrt(CFG.V_FREE * CFG.V_FREE + 2 * RU[3] * rem))); } } if (rush && !W.rush) emit(W, 'rush', {}); W.rush = rush;
  W.v += clampN(goal - W.v, -(W.v > CFG.V_FREE + 0.1 ? RU[3] * 1.5 : CFG.V_BRAKE) * dt, (rush ? RU[2] : CFG.V_ACC) * dt); if (Math.abs(W.v) < 0.01 && !goal) W.v = 0;
  if (W.v > 0) { const a = W.base, lim = W.open ? P.exit : P.boss; W.base = Math.min(lim, a + W.v * dt); const m = W.base - a; W.walked += m; run.dist += m; W.px = pathX(P, W.base); W.fy = floorAt(P, W.base); W.head = Math.atan2(pathX(P, W.base + 1.2) - W.px, 1.2); const f = W.foot; W.foot += m / (CFG.STRIDE[0] + CFG.STRIDE[1] * W.v); if (Math.floor(W.foot) !== Math.floor(f)) emit(W, 'step', { ground: groundAt(P, W.base), n: Math.floor(W.foot), v: W.v }); if (Math.floor(run.dist / 10) > Math.floor((run.dist - m) / 10)) emit(W, 'ten', { m: Math.floor(run.dist / 10) * 10 }); W.stood = 0; W.H = hardOf(depth(run, W.base)); if (W.pay !== null && W.pay !== undefined && W.base >= W.pay) { W.pay = null; legReward(W, false); } if (W.record !== null && W.record !== undefined && W.base >= W.record) { W.record = null; run.rec = true; emit(W, 'record', { m: Math.floor(run.dist), p: [W.px, W.fy, W.base] }); } }
  else { W.stood += dt; if (was > 0) { emit(W, 'halt', {}); const n = has(run, 'thorns'); if (n) { W.thorn = { s: W.base + 2.5, x: W.px, t: FX.thornT, n }; emit(W, 'thorn', {}); } } } if (was === 0 && W.v > 0) emit(W, 'go', {}); if (W.thorn && ((W.thorn.t -= dt) <= 0 || W.thorn.s < W.base)) W.thorn = null;
  if (W.mode === 'walk') {
    const tutor = W.z.some((z) => z.lesson && !z.ctx && hittable(z)) || W.q.some((q) => q.lesson);   // уроки идут по одному, и встреча ждёт, пока урок не кончится
    W.idle = live.length || W.q.length || W.open || W.sign ? 0 : (W.idle || 0) + real; if (W.idle > CFG.GAP_T) { const g = W.groups.find((q) => !q.done); if (g && !g.lesson && g.at > W.base) { g.at = W.base; g.pull = true; } }   /* пусто на дороге: следующая встреча не ждёт своей метки */
    for (const g of W.groups) if (!g.done && W.base >= g.at && !W.open && !tutor) { g.done = true; g.t0 = W.t; if (g.pull) for (const q of g.q) q.sp = ahead(W, q.type); const wait = g.q.some((q) => q.sp.kind !== 'far') ? CFG.WARN : 0; for (const q of g.q) { W.q.push({ t: W.t + q.t + (q.sp.kind === 'far' ? 0 : wait), type: q.type, sp: q.sp, g, elite: q.elite, lesson: g.lesson, warned: false }); g.last = Math.max(g.last, W.t + q.t + wait); } W.q.sort((a, b) => a.t - b.t); emit(W, 'group', { theme: g.theme, n: g.n, chase: !!g.chase }); if (g.lesson) break; }
    const st = P.stops[run.leg]; if (st !== undefined && W.base >= st && !live.length && !W.q.length) { reachStop(W); return; } if (st !== undefined && W.base >= st) { W.base = st; W.v = 0; }
    if (!W.open && run.leg >= P.stops.length && W.base >= P.boss && !live.length && !W.q.length) startBoss(W); if (W.open && W.base >= P.exit) { W.done = 'exit'; markAt(run, W.base); emit(W, 'exit', {}); return; }   /* снимок на выходе: место и метры из одной точки */
  } else if (W.mode === 'boss') { W.bossT += dt; if ((W.propT -= dt) <= 0 && W.boss && W.boss.state !== 'entry') { W.propT = CFG.BOSS_PROP[1]; const k = W.props.filter((p) => !p.dead && !p.state && p.kind !== 'key' && p.s > W.base + 2.5 && p.s < W.base + 12).length; if (k < CFG.BOSS_PROP[0]) { const s = W.base + 4 + W.rnd() * 5, w = wallAt(P, s), side = W.rnd() < 0.5 ? -1 : 1, x = clampN(pathX(P, s) + side * (1.6 + W.rnd() * 1.2), w[1] + 0.8, w[2] - 0.8), kind = ['books', 'trunk', 'pumpkin', 'armor'][Math.floor(W.rnd() * 4)]; if (!inVoid(W, x, s)) { const p = propAt(W, kind, x, s, 0); W.props.push(p); emit(W, 'drop', { id: p.id, kind, p: [x, p.y, s] }); } } } }   // в зале босса всегда есть что швырять: предмет подлетает, как только их меньше двух
  // напор: группа, которая засиделась, звереет
  let rage = 0; W.weary = 0; for (const g of W.groups) if (g.done && g.left > 0 && !g.lesson && busy(W, g)) { const q = W.t - g.last - CFG.RAGE_AT; rage = Math.max(rage, clampN(q / CFG.RAGE_T, 0, 1)); W.weary = Math.max(W.weary, clampN((q - 12) / 4, 0, 8)); } if (rage > 0 && !W.rage && live.length > 2) emit(W, 'rage', {}); W.rage = rage;
  if (W.fuses.length) { const go = []; W.fuses = W.fuses.filter((f) => (f.t -= fdt) > 0 || (go.push(f), false)); for (const f of go) { if (f.go) f.go(); else { const z = f.zid && W.z.find((q) => q.id === f.zid && hittable(q)); if (z) explode(W, z.x, z.fy + z.y + z.d.h * 0.5, z.s, f.src, f.r, f.dmg); else explode(W, f.x, f.y, f.s, f.src, f.r, f.dmg); } } }
  for (const h of W.haz) { if (h.dead && h.t > 0 && (h.t -= dt) <= 0) { hazLand(W, h); h.lie = 3; } else if (h.lie > 0 && ((h.lie -= dt) <= 0 || Math.abs(h.s - W.base) < 4)) { h.lie = 0; emit(W, 'hazgone', { id: h.id, part: h.part, kind: h.kind }); } }   // упавшее через 3 с (или когда герой рядом) рассыпается: проход свободен
  for (const q of W.q) { if (q.t - W.t > CFG.WARN) break; if (q.sp.s < W.base + (q.warned ? 6 : 8.5) || q.sp.s > W.gate - 0.5) q.sp = ahead(W, q.type); if (!q.warned && q.sp.kind !== 'far') { q.warned = true; emit(W, 'warn', { x: q.sp.x, y: q.sp.y || 0, s: q.sp.s, kind: q.sp.kind, type: q.type }); } }
  if (W.mode === 'walk' && !live.length && W.q.length && !W.q[0].lesson && W.q[0].t > W.t + CFG.WARN) { const d = W.q[0].t - W.t - CFG.WARN; for (const q of W.q) q.t -= d; }   /* на дороге никого, а следующий в очереди ещё не скоро: очередь не ждёт */
  while (W.q.length && W.q[0].t <= W.t && live.length < CFG.ALIVE_MAX) { const n = W.q.shift(), z = spawn(W, n.type, n.sp, n.g, n.elite); if (n.lesson) { z.lesson = n.lesson; z.hp = z.hp0 = z.hp0 * CFG.LESSON[2]; } live.push(z); }
  for (const z of W.z) { if (z.state !== 'dead') stepFoe(W, z, fdt); else { z.st += dt; if (z.air) { z.vy -= CFG.G * dt; z.x += z.vx * dt; z.s += z.vs * dt; z.y += z.vy * dt; if (!z.gone) { const w = wallAt(P, z.s); if (z.x < w[1] + 0.3 || z.x > w[2] - 0.3) { z.x = clampN(z.x, w[1] + 0.3, w[2] - 0.3); z.vx = 0; } if (z.y <= 0) { emit(W, 'thud', { id: z.id, p: [z.x, z.fy, z.s], v: -z.vy }); z.y = 0; z.air = false; z.vx = z.vy = z.vs = 0; } } } } if (!z.gone) z.fy = floorAt(P, z.s); }
  if (W.z.some((z) => z.state === 'dead' && (z.st > CFG.CORPSE_T || (z.gone && z.st > 1.6)))) W.z = W.z.filter((z) => { const out = z.state === 'dead' && (z.st > CFG.CORPSE_T || (z.gone && z.st > 1.6)); if (out) emit(W, 'gone', { id: z.id }); return !out; });
  for (const q of W.zones) { q.t -= dt; for (const z of live) { if (!standing(z) || z.d.fly || Math.hypot(z.x - q.x, z.s - q.s) > q.r) continue; if (q.kind === 'fire') { if (z.burn < 0.6) ignite(W, z, 0.5, q.dps); } else if (q.kind === 'thorn') { z.slow = Math.max(z.slow, 0.5); hurt(W, z, q.dps * dt, 'torso', { burn: true, blast: true, how: 'word' }); } else if (q.kind === 'ice') { z.slow = Math.max(z.slow, 1 - q.slow); if (!q.seen[z.id] && !z.d.boss && !z.d.tough) { q.seen[z.id] = 1; knock(W, z, 1.2); } } } } if (W.zones.length) W.zones = W.zones.filter((q) => q.t > 0);
  for (const b of W.props) {
    if (b.dead) continue; if (b.state === 'fly') { flyStep(W, b, dt); continue; } if (b.state === 'hang') { b.st += dt; const u = Math.min(1, b.st / CFG.FLOAT_UP); b.y = b.fy + b.y0 + (Math.max(b.y0, CFG.FLOAT_H + 0.3) - b.y0) * (1 - (1 - u) * (1 - u)); if (b.st >= b.T) { toss(W, b, [0, 0, 0]); b.soft = true; } continue; }
    if (b.kind === 'pot' && b.fuse) { b.fuse -= dt; if (b.fuse <= 0) { b.dead = true; const k = b.hot ? 1 : 0, R = CFG.POT_R * (1 + FX.potR * has(run, 'pots')); explode(W, b.x, b.y + 0.5, b.s, 'pot', k ? R * 1.25 : 0, k ? CFG.POT_DMG * 2 * powOf(run) : 0); } }
    if (b.kind === 'key') { if (b.t < 0) { if (b.s0 - W.base < 13) { b.t = 0; emit(W, 'key', { id: b.id }); } } else { b.t += dt; const t = b.t; b.x = b.x0 + 1.5 * Math.sin(t * 1.7) + 0.35 * Math.sin(t * 5.1); b.y = b.y0 + 0.5 * Math.sin(t * 2.3 + 1); b.s = b.s0 + 1.2 * Math.sin(t * 1.1); if (t > 7) { b.dead = true; emit(W, 'keygone', { id: b.id }); } } }
  }
  if (W.props.some((b) => b.s < W.base - 4 || (b.dead && b.kind !== 'pot'))) W.props = W.props.filter((b) => b.s > W.base - 4 && !(b.dead && b.kind !== 'pot'));
  if (fdt > 0) for (const j of W.junk) {
    if (j.dead) continue; j.t += fdt; const u = Math.min(1, j.t / j.T);
    if (j.back) { const o = W.z.find((q) => q.id === j.own && hittable(q)); if (o) { const c = midOf(o); j.bx = c[0]; j.by = c[1]; j.bs = c[2]; } else if (j.bx === undefined) { j.bx = j.x0; j.by = j.y0; j.bs = j.s0 + 6; } j.x = j.x0 + (j.bx - j.x0) * u; j.s = j.s0 + (j.bs - j.s0) * u; j.y = j.y0 + (j.by - j.y0) * u + 1.2 * u * (1 - u); if (u >= 1) { j.dead = true; backHit(W, j, o); } continue; }
    j.x = j.x0 + (W.px - j.x0) * u; j.s = j.s0 + (W.base + 0.4 - j.s0) * u; j.y = j.y0 + (CFG.EYE + W.fy - j.y0) * u + j.arc * u * (1 - u); if (u >= 1) { const hp = run.hp; strike(W, j.dmg, null, j); if (!j.back) { j.dead = true; emit(W, 'junkhit', { id: j.id, kind: j.kind }); if (j.kind === 'web' && run.hp < hp) { W.web = 2.5; emit(W, 'webbed', { T: 2.5 }); } } }
  } if (W.junk.length) W.junk = W.junk.filter((j) => !j.dead);
  beastStep(W, dt); if (W.done) return;
  W.cold = 0; for (const z of live) if (z.d.cold && standing(z)) W.cold = Math.max(W.cold, 1 - (z.s - W.base - 1.5) / 4.5);
  // свободное место вплотную занимает ближайший из ждущих
  if (W.slotT <= 0 && W.slots.includes(null)) { let b = null; for (const z of live) if (z.slot < 0 && standing(z) && !z.d.boss && !(z.d.shoot && z.s - W.base > 5.2) && z.s - W.base < 7.5 && z.state === 'walk' && (!b || z.s < b.s)) b = z; if (b) { releaseSlot(W, b); const i = W.slots.indexOf(null); W.slots[i] = b.id; b.slot = i; W.slotT = 0.5 / W.H.tm; } }
  // страж готов: врагов трое или босс — время почти встаёт, загорается знак
  if (run.guard >= 1 && !W.beast && !W.sign && !W.duel && !W.lesson && live.length) { const n = live.filter((z) => z.s - W.base < 18).length, wind = live.some((z) => (z.state === 'strike' && !z.did) || z.state === 'wind'), busy = wind || W.near < CFG.SIGN_NEAR; W.signWait = busy ? (W.signWait || 0) + dt : 0;   /* знак не начинается под замахом и вплотную; но и не ждёт вечно */
    if ((n >= 3 || (W.mode === 'boss' && W.boss && W.boss.state !== 'entry' && W.boss.state !== 'dead')) && (!busy || (!wind && W.signWait > CFG.SIGN_WAIT))) { W.signWait = 0; startSign(W, 'guard'); return; } }
  // прицел: мягко держится за цель; за висящим после взмаха вверх и за схваченным рывком идёт сам
  if (W.lock) { const z = W.z.find((q) => q.id === W.lock); if (!z || z.state !== 'hang') W.lock = 0; }
  const T = W.target = W.duel ? null : pickAssist(W), G = W.grab; if (G) { const o = G.T.id ? W.z.find((q) => q.id === G.T.id) : G.T.prop || G.T.junk; if (o && (o.d ? hittable(o) : !o.dead)) { const c = o.d ? chestOf(W, o) : o.kind ? midOf(o) : [o.x, o.y, o.s], g = angles(W, c[0], c[1], c[2]), k = Math.min(1, real * 14); W.aim.yaw += (g[0] - W.aim.yaw) * k; W.aim.pitch += (clampN(g[1], CFG.PITCH_MIN, CFG.PITCH_MAX) - W.aim.pitch) * k; } }
  else if (T && !W.sign && (W.hold || W.moved > 0 || (T.id && T.id === W.lock))) { const lk = T.id && T.id === W.lock ? 5 : 1, k = Math.min(1, CFG.ASSIST_PULL * W.gun.assist * lk * real * (1 - 0.5 * Math.min(1, T.a / (CFG.ASSIST_R * W.gun.assist + 0.02)))); W.aim.yaw += clampN(T.yaw - W.aim.yaw, -0.05 * lk, 0.05 * lk) * k; W.aim.pitch += clampN(clampN(T.pitch, CFG.PITCH_MIN, CFG.PITCH_MAX) - W.aim.pitch, -0.05 * lk, 0.05 * lk) * k; }
  I.hist.push([W.clk, W.aim.yaw, W.aim.pitch, T]); if (I.hist.length > 14) I.hist.shift();
  // что видно картинке: ближайший замах, подсказка у прицела, зарядка
  let pr = null; for (const z of live) { const wT = z.wT || z.d.wind; if (z.state === 'strike' && !z.did && (!pr || wT - z.st < pr.T - pr.t)) pr = { id: z.id, t: z.st, T: wT, junk: 0 }; } for (const j of W.junk) if (!j.back && (!pr || j.T - j.t < pr.T - pr.t)) pr = { id: j.own || 0, t: j.t, T: j.T, junk: j.id }; W.parry = pr;
  // удар из-за края кадра нечестен: пока палец не ведёт, прицел сам поворачивается к тому, кто вот-вот ударит
  if (pr && pr.T - pr.t < CFG.LOOK_T && W.moved <= 0 && !W.grab && !W.sign && !W.duel) { const o = pr.junk ? W.junk.find((j) => j.id === pr.junk) : W.z.find((q) => q.id === pr.id); if (o && o.s - W.base > 0.8) { const c = o.d ? midOf(o) : [o.x, o.y, o.s], g = angles(W, c[0], c[1], c[2]), off = g[0] - W.aim.yaw * CFG.CAM_K; if (Math.abs(off) > CFG.VIEW) { const a = clampN((g[0] - Math.sign(off) * CFG.VIEW * 0.6) / CFG.CAM_K, -CFG.YAW_MAX, CFG.YAW_MAX); W.aim.yaw += (a - W.aim.yaw) * Math.min(1, real * 10); W.turn = 0.3; } } } W.turn = Math.max(0, (W.turn || 0) - real);
 
  if (((W.casts + Math.round(W.clk * 60)) % 6) === 0 || !T) { const z = T && T.id && run.M.hint ? W.z.find((q) => q.id === T.id) : null; W.danger = z && !heavy(z) && standing(z) ? dangerOf(W, z, run.M.hint > 1 ? 9 : 6) : null; }
  W.charge = !W.hold && W.reload > 0 ? { t: W.reloadT - W.reload, T: W.reloadT } : null;
  if (W.sign) return;
  // палочка: искры летят сами, пока палец ведёт; отпустил — круг зарядки и щит
  if (W.reload > 0) { W.reload -= dt; if (W.reload <= 0) { W.reload = 0; W.ammo = W.gun.mag; W.cd = 0; if (W.quickOk && has(run, 'breath')) W.fresh = FX.breathT; emit(W, 'loaded', { fresh: W.fresh > 0 }); } }
  W.cd = Math.max(W.hold ? -0.05 : 0, W.cd - dt); if (W.hold) W.heldT += dt; else { W.heldT = 0; W.freeT += dt; if (W.freeT > CFG.RELEASE_RELOAD && W.ammo < W.gun.mag && !W.reload) startReload(W, W.ammo > 0); }
  if (W.hold && !W.reload && !W.duel && !W.mute && (W.target || live.length || W.heldT > 0.25)) { if (W.ammo > 0) { while (W.cd <= 0 && W.ammo > 0) fire(W); } else startReload(W, false); } if (W.ammo <= 0 && !W.reload) startReload(W, false);
}
function backHit(W, j, o) {     // отбитый снаряд вернулся к хозяину
  const run = W.run, p = [j.x, j.y, j.s]; emit(W, 'junkback', { id: j.id, hit: o ? o.id : 0, kind: j.kind, p }); if (!o) return;
  if (o.d.boss) { hurt(W, o, CFG.BACK_BOSS * powOf(run), 'torso', { blast: true, how: 'reflect', p, d: [0, 0.2, 1], v: [0, 2, 8] }); if (o.state !== 'dead' && o.state !== 'open' && o.state !== 'duel') o.stun = 0.9; return; }
  hurt(W, o, CFG.BACK_HIT * powOf(run), 'torso', { blast: true, how: 'reflect', p, d: [0, 0.2, 1], v: [0, 3, 8] }); if (o.state === 'dead') return; if (j.kind === 'web') stick(W, o, 'web', 0, -1, 3.2); else { toss(W, o, [0, 3.5, 6]); o.how = 'reflect'; }
}
// Книга открывается в затишье: враг не ближе BOOK_FAR, никто не висит и не летит, снарядов нет — и не чаще раза в BOOK_T секунд. На привале — всегда
const canBook = (W) => W.run.picks > 0 && !W.done && !W.sign && !W.beast && !W.duel && !W.card && !W.deal && (W.mode === 'stop' || (W.t - (W.bookAt === undefined ? -99 : W.bookAt) >= CFG.BOOK_T && !W.junk.length && !W.z.some((z) => hittable(z) && (z.s - W.base < CFG.BOOK_FAR || z.state === 'hang' || z.state === 'fly'))));
// Страница взята или вещь надета посреди боя: палочка пересчитывается
function refit(W) { const a = W.gun.mag; W.gun = gunStats(W.run); if (W.gun.mag > a) W.ammo = Math.min(W.gun.mag, W.ammo + W.gun.mag - a); W.ammo = Math.min(W.ammo, W.gun.mag); W.flickMax = flickMax(W.run); }
// «Дальше» после босса: следующее место по кругу, здоровье и сборка остаются, добыча растёт
function nextPlace(run) { run.n++; run.leg = 0; markAt(run, 0); run.path = null; run.via = null; run.after = false; run.atDoor = false; run.doors = null; run.on++; run.four = run.M.four; return createPlace(run); }

// ---------- Итог похода и гостиная ----------
const freshSave = () => ({ v: 3, house: null, sparks: 0, points: 0, gear: {}, less: {}, own: { wand_stick: 1, robe_rags: 1 }, wear: { ...RAGS }, fresh: {}, best: 0, passed: 0, opened: {}, runs: 0, run: null, mute: false, sway: true, all: false, tips: {}, boss: {}, lore: {} });
// Перевод сохранений первой и второй версии: искры, очки, уровни мест и открытое остаются; вещи — рванина, как у всех
/* Снимок похода другой версии не продолжается (двери, источники находок и босс в нём записаны иначе), а рассчитывается: искры без штрафа, очки, найденное, метры и пройденные места остаются, награды не повторяются. Итог — save.settled, интерфейс показывает его один раз и стирает */
function settle(s, r) {
  if (!r || typeof r !== 'object') return null; const n0 = Math.max(0, r.n0 | 0), sparks = Math.max(0, Math.round(+r.sparks || 0) + Math.max(0, (r.dup | 0) - (r.dupIn | 0))), points = Math.max(0, r.points | 0), m = Math.max(0, Math.floor(+r.dist || 0)), places = Math.max(0, r.places | 0, (r.n | 0) - n0 + (r.after === true || (typeof r.beaten === 'number' && r.beaten === r.n) ? 1 : 0));
  try { if (Array.isArray(r.found) && r.meta) keep(s, { found: r.found, kept: r.kept | 0, learn: r.learn || {}, meta: { wear: r.meta.wear || {} } }); } catch (e) { /* битый снимок: остальное всё равно сохраняется */ }
  s.sparks = (+s.sparks || 0) + sparks; s.points = (s.points | 0) + points; s.best = Math.max(+s.best || 0, m); s.passed = Math.max(s.passed | 0, n0 + places); for (let i = 0; i < places; i++) if (s.lore) delete s.lore[n0 + i]; s.runs = (s.runs | 0) + 1; s.run = null; return (s.settled = { m, sparks, points, places, found: Array.isArray(r.found) ? r.found.length : 0 });
}
function migrate(old) {
  const s = freshSave(); if (!old || typeof old !== 'object') return s; if (old.v >= 2) { const o = { ...s, ...old, v: 3, run: null }; o.own = { ...s.own, ...(old.own || {}) }; o.wear = { ...(old.wear || s.wear) }; o.fresh = old.fresh || {}; if (old.v === 3 && old.run && old.run.v === RUN_V) o.run = old.run; else if (old.v === 3 && old.run) settle(o, old.run); return o; }
  const u = old.unlocks || {}, map = { last: 'last', fury: 'fury', reroll: 'reroll', startFan: 'fan' };
  for (const k in map) if (u[k]) s.opened[map[k]] = 1; s.sparks = Math.max(0, Math.round(old.tokens || 0)) + (u.startStorm ? 600 : 0) + (old.run && !old.run.over ? Math.round(old.run.tokens || 0) : 0); s.best = Math.min(110, Math.round((old.best || 0) * 11)); s.passed = clampN((old.nights | 0) - 1, 0, PLACE_ORDER.length); s.runs = old.runs || 0;   /* в первой версии nights — номер открытой ночи: пройденных на одну меньше */ s.mute = !!old.mute; if (old.lang) s.lang = old.lang; s.all = !!old.unlockAll; return s;
}
const metaOf = (s, n) => ({ house: s.house || 'dragon', gear: { ...s.gear }, less: { ...s.less }, own: { ...s.own }, wear: { ...s.wear }, best: s.best, opened: { ...s.opened }, all: s.all, runs: s.runs, lore: { ...(s.lore || {}) }, learn: { side: !s.tips.l_side, combo: !s.tips.l_combo, parry: !s.tips.l_parry }, n: clampN(n | 0, 0, s.passed) });
// Поход кончился: смерть отбирает половину искр, не отправленных совой; «Домой» после босса — всё с собой
function bank(s, run) {
  dupPay(run); const lose = run.over === 'lose', m = Math.floor(run.dist), was = s.best, lost = lose ? Math.round(unsent(run) * (run.M.st && run.M.st.keep ? CFG.STEP.keep : CFG.LOSE_K)) : 0, sparks = Math.max(0, Math.round(run.sparks) - lost); keep(s, run);
  if (!s.runs && run.points < 1) run.points = 1;   /* за первый поход очков на первый урок хватает всегда */
  const B = s.boss || (s.boss = {}), bn = run.n, bossLeft = lose && run.bossLeft !== undefined && run.bossLeft !== null ? run.bossLeft : null, bossPrev = bossLeft !== null && B[bn] !== undefined ? B[bn] : null; if (bossLeft !== null) B[bn] = bossLeft;   /* погас у босса: доля его здоровья сейчас и в прошлый раз */
  /* «Знаток места»: проигранный поход, дошедший до второй половины места, прибавляет здесь 5% к урону и здоровью (до 50%); победа над боссом места обнуляет */
  const L = s.lore || (s.lore = {}), loreWas = lose ? loreOf(s, bn) : null; for (let i = 0; i < run.places; i++) delete L[run.n0 + i]; if (lose && run.half && run.beaten !== run.n) L[bn] = Math.min(CFG.LORE[1], (L[bn] | 0) + 1); const lore = lose ? loreOf(s, bn) : null;
  const got = { m, was, record: m > was, killer: lose ? run.killer || null : null, bossLeft, bossPrev, loreWas, lore, sparks, lost, points: run.points, places: run.places, found: run.found.slice(), best: run.best, kills: run.kills, flung: run.flung, opened: CARD_ORDER.filter((id) => CARDS[id].m && CARDS[id].m > was && CARDS[id].m <= m && !s.opened[id]) };
  s.sparks += sparks; s.points += run.points; s.best = Math.max(was, m); s.passed = Math.max(s.passed, run.n0 + run.places); s.runs++; s.run = null; return got;
}
const canGear = (s, id) => { const l = gearOf(s, id); return !!wornOf(s, id) && l < gearCap(s.passed) && s.sparks >= gearPrice(l); }, canLesson = (s, id) => { const r = lessonOf(s, id); return r < 3 && s.points >= LESSON_PRICE[r]; };
function buyGear(s, id) { if (!canGear(s, id)) return false; const l = gearOf(s, id); s.sparks -= gearPrice(l); s.gear[id] = l + 1; return true; }
function buyLesson(s, id) { if (!canLesson(s, id)) return false; const r = lessonOf(s, id); s.points -= LESSON_PRICE[r]; s.less[id] = r + 1; return true; }

// ---------- Боты для проверки ----------
// react — пауза между решениями, с; speed — ход прицела, рад/с; err — промах, рад; head — доля прицела в голову; flick: 0 — не машет, 1 — машет куда попало, 2 — выбирает направление;
// parry — насколько умеет отражать; sign, trace — росчерк; loot — внимание к предметам; rate — как скоро решается на взмах, раз в секунду; build — как берёт страницы
const BOTS = {
  none:   { hold: false },
  still:  { hold: true, still: true },
  sparks: { react: 0.28, speed: 1.6,  err: 0.030, head: 0.4,  flick: 0, parry: 0,    sign: 0.75, trace: 0.55, loot: 0.7 },
  novice: { react: 0.42, speed: 0.95, err: 0.050, head: 0.12, flick: 1, parry: 0.15, sign: 0.30, trace: 0.30, loot: 0.35, rate: 1.6, build: 'rand' },
  normal: { react: 0.28, speed: 1.6,  err: 0.030, head: 0.3,  flick: 1, parry: 0.35, sign: 0.75, trace: 0.55, loot: 0.7, rate: 2.5 },
  smart:  { react: 0.28, speed: 1.6,  err: 0.030, head: 0.4,  flick: 2, parry: 0.55, sign: 0.75, trace: 0.55, loot: 0.7 },
  expert: { react: 0.16, speed: 2.8,  err: 0.012, head: 0.85, flick: 2, parry: 0.90, sign: 0.97, trace: 0.90, loot: 0.95 },
};
// Куда бот с головой швырнёт z: к опасности, в соседа, в ближнюю стену; некуда — вверх (и следом вниз)
const sideOf = (ex, ey) => { const l = Math.hypot(ex, ey) || 1, f = { dx: ex / l, dy: ey / l }; return dirOf(f) === 'side' ? f : null; };
// Жест от точки c в босса: наискось, чтобы не вышло «вверх» или «вниз»; доводка сделает остальное
function toBoss(W, c, bs) { const g0 = angles(W, c[0], c[1], c[2]), g = angles(W, bs.x, bs.fy + bs.d.h * 0.55, bs.s), ex = (g[0] - g0[0]) * Math.cos(g0[1]), ey = g[1] - g0[1], a = Math.atan2(ey, ex), lim = Math.PI / 2 - CFG.UP_A - 0.06, lo = Math.PI / 2 - CFG.DOWN_A - 0.06, b = ey > 0 && Math.abs(a - Math.PI / 2) < CFG.UP_A + 0.06 ? (a < Math.PI / 2 ? lim : Math.PI - lim) : ey < 0 && Math.abs(a + Math.PI / 2) < CFG.DOWN_A + 0.06 ? (a > -Math.PI / 2 ? -lo : -Math.PI + lo) : a; return sideOf(Math.cos(b), Math.sin(b)); }
function botDir(W, z, r) {
  const c = midOf(z), g0 = angles(W, c[0], c[1], c[2]), side = sideOf;
  const bs = W.boss && standing(W.boss) && W.boss !== z ? W.boss : null; if (bs) { const f = toBoss(W, c, bs); if (f) return f; }   // у босса — в босса
  const d = dangerOf(W, z, 8); if (d) { const f = side(d.dx, d.dy); if (f) return f; }
  let best = null; for (const o of W.z) { if (o === z || !standing(o) || o.s < W.base + 0.6) continue; const D = Math.hypot(o.x - z.x, o.s - z.s); if (D > 6 || D < 0.5) continue; const g = angles(W, o.x, o.fy + o.y + o.d.h * 0.55, o.s), f = side((g[0] - g0[0]) * Math.cos(g0[1]), g[1] - g0[1]); if (f && (!best || D < best.D)) best = { D, f }; } if (best) return best.f;
  const w = wallAt(W.P, z.s), L = z.x - w[1], R = w[2] - z.x; if (Math.min(L, R) < 4.2 && !inVoid(W, L < R ? w[1] - 0.5 : w[2] + 0.5, z.s)) return { dx: L < R ? -1 : 1, dy: 0.12 * (r() - 0.3) };
  return { dx: 0, dy: 1 };
}
// Рука бота: один вызов на шаг симуляции. Та же рука играет в браузере. Книгу, двери, сделки и находки решает не она (botRun)
function makeBot(name, seed) {
  const B = BOTS[name], r = mulberry32((seed || 1) * 31 + 5); let tgt = null, prop = null, special = null, think = 0, ex = 0, ey = 0, head = false, sg = null, good = false, up = 0, fl = 0, pk = 0, pOk = false, pAt = 0, wait = 0; const dull = { id: 0, hp: 0, n: 0 };
  const turn = (W, yaw, pitch, k) => { const m = B.speed * CFG.DT * (k || 1); W.aim.yaw = clampN(W.aim.yaw + clampN(yaw - W.aim.yaw, -m, m), -CFG.YAW_MAX, CFG.YAW_MAX); W.aim.pitch = clampN(W.aim.pitch + clampN(pitch - W.aim.pitch, -m, m), CFG.PITCH_MIN, CFG.PITCH_MAX); };
  return (W) => {
    if (B.still) return setHold(W, true); if (!B.react || W.done || W.card || W.deal || W.mode === 'stop') return;
    if (W.sign) { if (sg !== W.sign) { sg = W.sign; good = r() < B.sign; } setHold(W, true); if (good && W.sign.t > B.react) { const S = W.sign, q = S.pts[Math.min(S.pts.length - 1, S.i + 3)], dx = q[0] - S.x, dy = q[1] - S.y, m = Math.hypot(dx, dy) || 1, v = Math.min(m, B.trace * CFG.DT) / CFG.SIGN_GAIN; signMove(W, dx / m * v + (r() - 0.5) * 0.004, dy / m * v + (r() - 0.5) * 0.004); } return; }
    if (W.duel) { const D = W.duel; setHold(W, true); turn(W, D.yaw + ex * 1.4, D.pitch + ey * 1.4); if ((think -= CFG.DT) <= 0) { think = B.react; ex = (r() - 0.5) * 2 * B.err; ey = (r() - 0.5) * 2 * B.err; } return; }
    think -= CFG.DT; up -= CFG.DT; fl -= CFG.DT; wait -= CFG.DT; const live = alive(W), run = W.run;
    if (think <= 0) {
      think = B.react * (0.7 + r() * 0.6); ex = (r() - 0.5) * 2 * B.err; ey = (r() - 0.5) * 2 * B.err; head = r() < B.head; const danger = (z) => (z.s - W.base) / (0.4 + z.v) + (z.d.boss ? 6 : 0) + (z.ice > 0 ? -1 : 0) + (z.state === 'hang' ? -3 : z.state === 'down' || z.state === 'stuck' ? 2.5 : 0) + (z.id === tgt ? -0.6 : 0), can = live.filter((z) => z.state !== 'fly' && z.state !== 'window');
      tgt = can.length ? can.reduce((a, b) => (danger(b) < danger(a) ? b : a)).id : null; prop = W.near > 7 && r() < B.loot * 0.5 ? W.props.find((p) => !p.dead && !p.state && PROPS[p.kind].loot && p.s > W.base + 1.5 && p.s < W.base + 12) || W.props.find((p) => !p.dead && p.kind === 'key' && p.t >= 0 && p.s > W.base + 1.5 && p.s < W.base + 14) || null : prop && !prop.dead && prop.s > W.base + 1 && W.near > 6 ? prop : null;
      special = null; if (B.flick > 1 && W.flicks >= 1 && r() < 0.7) {   // люстра над толпой или котёл в толпе: взмах по ним самим
        const crowd = (x, s, R) => live.filter((z) => standing(z) && Math.hypot(z.x - x, z.s - s) < R).reduce((n, z) => n + (z.d.boss ? 3 : z.d.xp), 0);
        for (const h of W.haz) if (!h.dead && (h.kind === 'lamp' || h.kind === 'shelf') && h.s > W.base + 6 && h.s < W.base + 17 && crowd(h.x - (h.kind === 'shelf' ? h.side * 2 : 0), h.s, h.r + 1.3) >= 2) special = { haz: h, p: [h.x, h.fy + h.y - (h.kind === 'lamp' ? 0.4 : 0), h.s] };
        if (!special) for (const p of W.props) if (!p.dead && !p.state && p.kind === 'pot' && p.s > W.base + 3.5 && p.s < W.base + 16 && crowd(p.x, p.s, CFG.POT_R * 0.8) >= 2) special = { prop: p, p: [p.x, p.y + 0.4, p.s] };
      }
      const bs = W.mode === 'boss' && W.boss && standing(W.boss) ? W.boss : null; if (!special && bs && B.flick && W.flicks >= 1 && W.near > 3.4 && r() < 0.25 + 0.75 * B.loot) {   // в зале босса: швырнуть в него то, что лежит рядом
        const p = W.props.find((q) => !q.dead && !q.state && q.kind !== 'key' && q.s > W.base + 2.5 && q.s < W.base + 12 && Math.abs(angles(W, q.x, q.y + 0.3, q.s)[0]) < CFG.YAW_MAX - 0.03); if (p) special = { prop: p, p: [p.x, p.y + 0.3, p.s], at: bs };
      }
    }
    // отражение: заметил замах — отпускает палец за миг до удара
    const P = W.parry, key = P ? (P.junk ? -P.junk : P.id * 1000 + Math.round((W.t - P.t) * 4)) : 0; if (P && key !== pk) { pk = key; pOk = (r() < 0.3 + 0.7 * B.parry || !!(W.lesson && W.lesson.kind === 'parry')) && B.parry > 0; pAt = 0.06 + r() * (0.5 - 0.3 * B.parry); }
    if (P && pOk && P.T - P.t <= pAt && W.hold && W.heldT >= CFG.HELD_MIN && W.shCd <= 0 && !W.sh && !W.jinx) { letGo(W, null); up = Math.max(up, pAt + 0.12); pOk = false; return; }
    const z = live.find((q) => q.id === tgt), junk = W.junk.find((j) => !j.dead && !j.back && j.t > 0.35); let g = null, on = null;
    if (special) { g = angles(W, special.p[0], special.p[1], special.p[2]); on = special; }
    else if (junk && !B.parry && (junk.id * 7919 % 100) / 100 < B.loot) g = angles(W, junk.x, junk.y, junk.s);
    else if (z && !(prop && W.near > 7)) { const c = W.shapes(z)[head && standing(z) ? 0 : 1]; g = angles(W, (c.ax + c.bx) / 2, (c.ay + c.by) / 2, (c.as + c.bs) / 2); on = z; }
    else if (prop) g = angles(W, prop.x, prop.kind === 'key' ? prop.y : prop.y + 0.3, prop.s);
    if (!g) { if (W.hold && wait <= 0) { setHold(W, false); wait = 0.4; } return; }
    if (up > 0) return; if (!W.hold) { setHold(W, true); return; } turn(W, g[0] + ex, g[1] + ey);
    // взмах
    const T = W.target; if (!B.flick || fl > 0 || !T || W.heldT < 0.1 || (W.flicks < 1 && !(run.M.star > 0 && (W.flung + 1) % 3 === 0))) return; let f = null;
    const LS = W.lesson && z && W.lesson.id === z.id ? W.lesson : null;
    if (LS) { if (T.id === z.id && z.st > 0.25) f = LS.step === 'side' && standing(z) ? { dx: r() < 0.5 ? -1 : 1, dy: 0.1 } : LS.step === 'up' && standing(z) ? { dx: 0, dy: 1 } : LS.step === 'down' && z.state === 'hang' ? { dx: 0, dy: -1 } : null; }   // на уроке делает то, что показано
    else if (special) { if ((special.haz && T.haz === special.haz) || (special.prop && T.prop === special.prop)) { f = special.at ? toBoss(W, special.p, special.at) : { dx: 0, dy: -1 }; if (f && special.at && B.flick < 2) { const a = Math.atan2(f.dy, f.dx) + (r() - 0.5) * 0.7; f = { dx: Math.cos(a), dy: Math.sin(a) }; } } }
    else if (z && T.id === z.id && z.state !== 'window' && z.state !== 'entry' && z.state !== 'hop' && !heavy(z)) {
      if (z.state === 'hang') { if (z.st > 0.28 + B.react * 0.5 && (B.flick > 1 || r() < 0.06)) f = { dx: (r() - 0.5) * 0.3, dy: -1 }; }
      else if (z.state === 'down' || z.state === 'stuck') f = null;
      else if (B.flick > 1) { f = z.d.tough ? (() => { const o = nearest(W, [z.x, 0, z.s], 1, 3.2, [z.id])[0]; return o ? { dx: Math.sign(o.x - z.x) || 1, dy: 0 } : { dx: 0, dy: -1 }; })() : botDir(W, z, r); if (dull.id === z.id && z.hp >= dull.hp - 1e-6) dull.n++; else dull.n = 0; dull.id = z.id; dull.hp = z.hp; if (dull.n >= 2 && !z.d.tough) f = { dx: 0, dy: 1 }; }   /* два броска подряд не ранили того же врага (летит вбок на уступ и падает мягко) — человек сменил бы приём: вверх и об пол */
      else if (r() < (B.rate || 7) * CFG.DT) { const q = r(), a = r() * 6.283; f = q < 0.5 ? { dx: Math.cos(a) > 0 ? 1 : -1, dy: (r() - 0.5) * 0.8 } : q < 0.82 ? { dx: (r() - 0.5) * 0.5, dy: 1 } : { dx: (r() - 0.5) * 0.5, dy: -1 }; }
    }
    if (!f) return; const l = Math.hypot(f.dx, f.dy) || 1, k = clampN(0.35 + r() * 0.6 + (B.flick > 1 ? 0.15 : 0), 0, 1); letGo(W, { dx: f.dx / l, dy: f.dy / l, v: CFG.GEST_V + 4.5 * k, d: 0.2, k }, T); up = 0.10 + B.react * 0.45; fl = 0.3 + B.react * 0.5; special = null;
  };
}
// Сборка бота: 'rand' — берёт что попало; 'wise' — слова, урон и взмах вперёд, зелье при нужде; 'plain' — без слов
const WISE = { ignis: 8, glacies: 8, fulmen: 9, ventus: 7, levo: 8, cometa: 9, fan: 6, burst: 6, double: 7, shatter: 9, wildfire: 8, fury: 5, wisps: 7, core: 8, haste: 5, pierce: 5, mirror: 5, amulet: 7, stride: 5, storm: 7, runes: 4, ward: 6, breath: 4, glass: 6, thorns: 6, calling: 5, aegis: 6, last: 4, pots: 5, scout: 5, flick: 8, eye: 5, potion: 2 };
function botPick(run, how, r) { while (run.picks > 0) { const o = how === 'plain' ? offer(run).filter((k) => !pageOf(k).word) : offer(run); if (!o.length) { run.picks = 0; break; } const low = run.hp < run.maxHp * 0.4, w = (k) => (k === 'potion' && low ? 9.5 : WISE[pageOf(k).word || k] + (pageOf(k).word && has(run, pageOf(k).word) ? 0.5 : 0)); take(run, how === 'rand' ? pickOf(o, r) : o.slice().sort((a, b) => w(b) - w(a))[0]); } }
// Один поход бота. opt: meta — снимок гостиной, force — стартовые страницы, build, places — не дальше стольких мест, maxT — предел времени, с; on(e, W) — слушатель событий
function botRun(name, seed, opt) {
  const o = opt || {}, run = createRun(seed, o.meta), r = mulberry32(seed * 77 + 3), bot = makeBot(name, seed), log = [], wise = (o.build || BOTS[name].build) !== 'rand'; for (const id of o.force || []) if (canTake(run, id)) give(run, id); let W = createPlace(run), t0 = 0, held = 0, held0 = 0, idle = 0, gap = 0, gapT = 0; const T = o.maxT || 3600, how = o.build || BOTS[name].build || 'wise', st = { parry: 0, block: 0, hurt: 0, fling: 0, whiff: 0, duel: [0, 0], how: {} };
  const SIGN_W = { book: 6, chest: 6.5, potion: 2, coins: 4, skull: 4, portrait: 5 };
  while (!run.over && run.time < T) {
    if (run.picks > 0 && canBook(W)) { botPick(run, how, r); refit(W); W.bookAt = W.t; }
    if (W.card) { const c = W.card; closeFind(W, !c.cur || ITEMS[c.id].r > ITEMS[c.cur].r || (c.id === c.cur)); }
    else if (W.deal) { const D = W.deal; answerDeal(W, wise ? (D.kind === 'blood' ? run.hp > run.maxHp * 0.6 : D.kind === 'oath' ? run.maxHp > 80 : D.kind === 'swap' || D.kind === 'toll') : r() < 0.5); }
    else if (W.mode === 'stop' && W.stop && W.stop.open === undefined) { const D = W.stop.doors, w = (d) => SIGN_W[d.sign] + (d.sign === 'potion' && run.hp < run.maxHp * 0.5 ? 6 : 0) + (d.sign === 'skull' && run.hp < run.maxHp * 0.6 ? -3 : 0) + (d.mod && run.hp < run.maxHp * 0.5 ? -2 : d.mod ? 0.5 : 0); openDoor(W, wise ? D.indexOf(D.slice().sort((a, b) => w(b) - w(a))[0]) : Math.floor(r() * D.length)); }
    const d0 = run.dist, k0 = run.kills, sum = () => { let h = 0; for (const z of W.z) if (z.state !== 'dead') h += z.hp; return h; }, bh = sum(), bn = W.z.length; bot(W); step(W); idle = run.dist > d0 || run.kills > k0 || W.card || W.deal || (W.z.length === bn && sum() < bh - 1e-6) ? 0 : idle + 1;   /* долгий бой — не зависание, пока враги теряют здоровье (на дальних курсах один враг живёт дольше двух минут); долгий бой с боссом — не зависание, пока он теряет здоровье */
    if (W.mode !== 'walk' || W.open || W.card || W.deal || W.done || W.sign || alive(W).length) gapT = 0; else gap = Math.max(gap, (gapT += CFG.DT));   /* самая долгая пауза без врагов на дороге; после босса — победный замедленный кадр и бег к выходу, они не в счёт, как и время знака стража */
    for (const e of W.ev) { if (e.k === 'level' && o.levels) o.levels.push(run.time); else if (e.k === 'kill') st.how[e.how] = (st.how[e.how] || 0) + 1; else if (e.k === 'parry') st.parry++; else if (e.k === 'block') st.block++; else if (e.k === 'hurt') st.hurt++; else if (e.k === 'fling') st.fling++; else if (e.k === 'whiff' || e.k === 'heavy') st.whiff++; else if (e.k === 'duelend') st.duel[e.win ? 0 : 1]++; if (o.on) o.on(e, W); } W.ev.length = 0;
    for (const g of W.groups) if (g.done && g.left > 0 && W.mode === 'walk' && busy(W, g)) held = Math.max(held, W.t - g.t0);
    if (W.done === 'exit') { log.push({ place: W.place, n: run.n, t: run.time - t0, hp: Math.round(run.hp), lvl: run.lvl, held: Math.max(held, held0) }); t0 = run.time; held0 = Math.max(held0, held); if (run.places >= (o.places || 1e9)) { run.over = 'win'; break; } W = nextPlace(run); held = 0; }
    if (idle > 60 * 120) { run.over = 'stuck'; break; }   // две минуты ни шага, ни убийства: зависло
  }
  if (!run.over) run.over = 'time'; return { run, W, log, m: run.dist, held: Math.max(held, held0), st, gap };
}
// Карьера: походы подряд с тратами. Бот надевает самое редкое, качает самое дешёвое из доступного, уроки — по кругу
function spend(s, r) {
  for (const id of ITEM_ORDER) if (starsOf(s, id)) { const cur = wornOf(s, ITEMS[id].slot); if (!cur || ITEMS[id].r > ITEMS[cur].r) wearItem(s, id); }
  for (let g = 0; g < 200; g++) { const a = GEAR_ORDER.filter((id) => canGear(s, id)).sort((x, y) => gearOf(s, x) - gearOf(s, y) || (r() - 0.5)); if (!a.length) break; buyGear(s, a[0]); } for (let g = 0; g < 30; g++) { const a = LESSON_ORDER.filter((id) => canLesson(s, id)).sort((x, y) => lessonOf(s, x) - lessonOf(s, y) || (r() - 0.5)); if (!a.length) break; buyLesson(s, a[0]); }
}
function career(name, seed, runs, opt) {
  const s = freshSave(), r = mulberry32(seed * 131 + 9), out = [], o = opt || {}; s.house = o.house || pickOf(HOUSE_ORDER, r);
  for (let i = 0; i < runs; i++) { const q = botRun(name, seed * 1000 + i, { ...o, meta: metaOf(s, Math.min(s.passed, o.top === undefined ? 2 : o.top)) }), got = bank(s, q.run);   /* поход начинается с самого дальнего открытого места */ out.push({ m: got.m, places: q.run.places, sparks: got.sparks, lost: got.lost, points: got.points, t: q.run.time, lvl: q.run.lvl, over: q.run.over, kills: q.run.kills, flung: q.run.flung, found: got.found.length, items: Object.keys(s.own).length, gear: GEAR_ORDER.reduce((n, id) => n + gearOf(s, id), 0), held: q.held }); if (!o.still) spend(s, r); }
  return { s, out };
}
/* КОНЕЦ ЯДРА */
