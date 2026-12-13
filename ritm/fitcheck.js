/* Ритм — стартовый замер формы.
 *
 * 10 минут: анкета (пол, возраст, рост, вес, где и сколько тренируешься, цель) и 4 простых теста —
 * отжимания, приседания за минуту, планка, подтягивания (+ пульс в покое, по желанию).
 * Каждый тест можно пропустить. По тестам — уровень (новичок / средний / продвинутый) и программа:
 * сплит под уровень, упражнения под место, подходы и повторы — из цифр самого замера.
 *
 * Пороги уровней — ориентир, чтобы подобрать старт программы, а не норматив и не оценка человека.
 * Главное — сравнение с собой: повторный замер раз в 4 недели.
 * После первого замера открывается пробный месяц всего Ритма (доступ решает бот — см. app.js, «доступ»).
 *
 * Запись замера: { at, sex: 'm'|'f', age, ht, wt, waist?, place: 'gym'|'street'|'home', per: 2–5,
 *                  goal: 'mass'|'lose'|'fit'|'health', push?, pv: 'floor'|'knee', squat?, plank?, pull?, pulse? }
 * Пропущенный тест — поля нет (null).
 */
window.FIT = (() => {
  const LV = ['Новичок', 'Средний', 'Продвинутый'];
  const LV_S = ['новичок', 'средний', 'продвинутый'];

  const PLACES = [
    ['gym', 'Зал', 'штанга, гантели, тренажёры'],
    ['street', 'Площадка', 'турник и брусья'],
    ['home', 'Дома', 'без снарядов'],
  ];
  const GOALS = [
    ['mass', '💪', 'Сила и масса', 'тяжелее и меньше повторов'],
    ['lose', '🔥', 'Сбросить вес', 'больше повторов + кардио в конце'],
    ['fit', '⚡', 'Форма и выносливость', 'средний вес, короткий отдых'],
    ['health', '🌿', 'Здоровье и тонус', 'спокойно и регулярно'],
  ];

  // тесты по порядку мастера. cat — что показывает тест; kind — как вводить
  const TESTS = [
    {
      id: 'push', cat: 'Верх тела', icon: '💪', t: 'Отжимания', unit: 'раз', kind: 'reps', max: 200,
      how: 'Сколько сделаешь подряд, без остановки. Тело прямое — от пяток до макушки. Опускайся, пока грудь не окажется в кулаке от пола, наверху руки выпрямлены. Остановился больше чем на 2 секунды или прогнулся — стоп.',
      ex: 'pushup',
    },
    {
      id: 'squat', cat: 'Ноги', icon: '🦵', t: 'Приседания за минуту', unit: 'раз', kind: 'timer', sec: 60, max: 150,
      how: 'Ноги на ширине плеч, руки перед собой. Садись до параллели бёдер с полом, пятки не отрываются, вставай до конца. Жми «Старт» и считай вслух — через минуту телефон даст сигнал.',
      ex: 'air_squat',
    },
    {
      id: 'plank', cat: 'Кор', icon: '🧱', t: 'Планка', unit: 'секунд', kind: 'watch', max: 900,
      how: 'На локтях, локти под плечами, тело прямое — таз не проваливается и не торчит вверх. Жми «Старт», держи сколько сможешь, «Стоп» — когда форма поплыла.',
      ex: 'plank',
    },
    {
      id: 'pull', cat: 'Спина', icon: '🧗', t: 'Подтягивания', unit: 'раз', kind: 'reps', max: 100, opt: 'Нет турника',
      how: 'Хват сверху чуть шире плеч. Из виса на прямых руках — подбородок выше перекладины, без раскачки и рывков. Сколько подряд? Ноль — тоже результат.',
      ex: 'pullup',
    },
    {
      id: 'pulse', cat: 'Сердце', icon: '❤️', t: 'Пульс в покое', unit: 'уд/мин', kind: 'pulse', max: 220, extra: true,
      how: 'Лучше утром, сидя, через пару минут покоя — не сразу после тестов. Два пальца на запястье или на шее сбоку. Жми «Старт», считай удары 30 секунд — приложение само умножит на 2.',
    },
  ];
  const TEST = Object.fromEntries(TESTS.map(x => [x.id, x]));
  const MAIN = ['push', 'squat', 'plank', 'pull']; // из них уровень; пульс — просто цифра для сравнения

  // пороги [средний с, продвинутый с]. Ориентир для старта, а не норматив
  const LIM = {
    push: { m: [10, 25], f: [5, 15] },
    knee: { m: [20, Infinity], f: [15, Infinity] }, // с колен — максимум «средний», дальше — от пола
    squat: { m: [25, 40], f: [20, 35] },
    plank: { m: [45, 120], f: [45, 120] },
    pull: { m: [3, 10], f: [1, 5] },
  };
  const has = v => typeof v === 'number' && isFinite(v);

  function level(id, v, rec) {
    if (!has(v)) return null;
    const sex = rec.sex === 'f' ? 'f' : 'm';
    const L = LIM[id === 'push' && rec.pv === 'knee' ? 'knee' : id];
    if (!L) return null;
    const [a, b] = L[sex];
    return v >= b ? 2 : v >= a ? 1 : 0;
  }

  /** Итог замера: уровни по тестам, общий уровень, сильная и слабая сторона, ИМТ, талия к росту. */
  function score(rec) {
    const lv = {};
    for (const id of MAIN) lv[id] = level(id, rec[id], rec);
    const done = MAIN.filter(id => lv[id] != null);
    const avg = done.length ? done.reduce((a, id) => a + lv[id], 0) / done.length : 0;
    // ровно посередине — в меньшую сторону: стартовать легче безопаснее, догнать успеешь
    const overall = Math.max(0, Math.min(2, Math.ceil(avg - 0.5)));
    let strong = null, weak = null;
    if (done.length >= 2) {
      const sorted = done.slice().sort((a, b) => lv[b] - lv[a]);
      if (lv[sorted[0]] > lv[sorted[sorted.length - 1]]) { strong = sorted[0]; weak = sorted[sorted.length - 1]; }
    }
    const bmi = has(rec.wt) && has(rec.ht) && rec.ht > 0 ? rec.wt / ((rec.ht / 100) ** 2) : null;
    const whtr = has(rec.waist) && has(rec.ht) && rec.ht > 0 ? rec.waist / rec.ht : null;
    return { lv, done, overall, strong, weak, bmi, whtr };
  }
  // ИМТ — категории ВОЗ; без оценок «плохо/хорошо»: мышцы тоже весят
  function bmiText(b) {
    if (b == null) return '';
    return b < 18.5 ? 'ниже нормы ВОЗ' : b < 25 ? 'в норме ВОЗ' : b < 30 ? 'выше нормы ВОЗ' : 'сильно выше нормы ВОЗ';
  }
  // талия меньше половины роста — общий ориентир по здоровью
  const whtrText = r => (r == null ? '' : r < 0.5 ? 'меньше половины роста — в ориентире' : 'половина роста и больше — выше ориентира');

  // ===== программы: место × уровень → дни (упражнения — id из data.js)
  const SPLIT = [
    { t: 'Всё тело', s: 'по кругу А → Б', why: 'Каждую мышцу — дважды в неделю, объём небольшой: связки и техника успевают за силой.' },
    { t: 'Верх / Низ', s: 'по кругу Верх → Низ', why: 'Больше упражнений на группу, а мышцы успевают восстановиться к следующему кругу.' },
    { t: 'Толкай / Тяни / Ноги', s: 'по кругу', why: 'Каждой группе — свой день и полный объём: так растут дальше, когда база уже есть.' },
  ];
  const PROG = {
    gym: [
      [['Всё тело А', 'Ноги, грудь, спина', ['goblet', 'db_press', 'latpull', 'hip_thrust', 'plank']],
        ['Всё тело Б', 'Ноги, спина, плечи', ['leg_press', 'cable_row', 'db_shoulder', 'leg_curl', 'crunch']]],
      [['Верх', 'Грудь, спина, плечи, руки', ['bench', 'bb_row', 'ohp', 'latpull', 'db_curl', 'pushdown']],
        ['Низ', 'Ноги, ягодицы, кор', ['squat', 'rdl', 'leg_press', 'leg_curl', 'calf_stand', 'plank']]],
      [['Толкай', 'Грудь, плечи, трицепс', ['bench', 'incl_db', 'ohp', 'lat_raise', 'french', 'dips']],
        ['Тяни', 'Спина, бицепс, задняя дельта', ['pullup', 'bb_row', 'latpull', 'rear_raise', 'bb_curl', 'hammer']],
        ['Ноги', 'Ноги, ягодицы, пресс', ['squat', 'rdl', 'leg_press', 'leg_curl', 'calf_stand', 'hang_raise']]],
    ],
    street: [
      [['Всё тело А', 'Турник, отжимания, ноги', ['aus_pullup', 'pushup', 'air_squat', 'bw_lunge', 'plank']],
        ['Всё тело Б', 'Вис, брусья, ноги, пресс', ['dead_hang', 'bench_dips', 'bw_lunge', 'calf_bw', 'lying_raise']]],
      [['Верх', 'Турник и брусья', ['pullup', 'dips', 'wide_push', 'chinup', 'diamond']],
        ['Низ и кор', 'Ноги и пресс', ['jump_squat', 'bw_lunge', 'stepup_bench', 'calf_bw', 'hang_raise', 'plank']]],
      [['Тяни', 'Турник', ['pullup', 'wide_pullup', 'chinup', 'aus_pullup', 'toes_bar']],
        ['Толкай', 'Брусья и отжимания', ['dips', 'pike_push', 'diamond', 'clap_push', 'lsit']],
        ['Ноги', 'Ноги и кор', ['pistol', 'jump_squat', 'bw_lunge', 'calf_bw', 'side_plank']]],
    ],
    home: [
      [['Всё тело А', 'Отжимания, присед, спина', ['pushup', 'air_squat', 'superman', 'plank', 'jacks']],
        ['Всё тело Б', 'Трицепс, ноги, кор', ['bench_dips', 'bw_lunge', 'deadbug', 'side_plank', 'climbers']]],
      [['Верх', 'Грудь, плечи, трицепс', ['pushup', 'diamond', 'pike_push', 'bench_dips', 'superman', 'plank']],
        ['Низ', 'Ноги и пресс', ['air_squat', 'bw_lunge', 'jump_squat', 'calf_bw', 'bicycle']]],
      [['Толкай', 'Отжимания всех видов', ['clap_push', 'pike_push', 'diamond', 'wide_push', 'superman']],
        ['Ноги', 'Ноги на одной и двух', ['pistol', 'jump_squat', 'bw_lunge', 'stepup_bench', 'calf_bw']],
        ['Кор и кардио', 'Пресс и пульс', ['burpee', 'climbers', 'scissors', 'bicycle', 'side_plank']]],
    ],
  };
  const FINISH = { gym: 'treadmill', street: 'run', home: 'jacks' }; // кардио в конце — для «сбросить вес»

  // изолирующие — в «массе» им не нужен тяжёлый диапазон; у некоторых упражнений свой привычный план
  const ISO = new Set(['lat_raise', 'rear_raise', 'db_curl', 'bb_curl', 'hammer', 'pushdown', 'french', 'leg_curl', 'crunch']);
  const FIX = {
    calf_stand: '4 × 12–15', calf_bw: '3 × 15–20', stepup_bench: '3 × 10 на ногу', bw_lunge: '3 × 10 на ногу',
    crunch: '3 × 15–20', lying_raise: '3 × 10–15', hang_raise: '3 × 8–12', toes_bar: '3 × 5–8', bicycle: '3 × 20',
    scissors: '3 × 30', jacks: '3 × 30', climbers: '3 × 20', burpee: '3 × 8–12', superman: '3 × 20–30 с',
    dead_hang: '3 × 20–40 с', lsit: '3 × 10–20 с', pistol: '3 × 3–6 на ногу', deadbug: '3 × 10 на сторону',
  };
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const r5 = n => Math.round(n / 5) * 5;

  /** План на упражнение: из цифр замера, где есть с чем считать, иначе — по типу записи и цели. */
  function planFor(id, type, rec) {
    const P = rec.push, Q = rec.squat, K = rec.plank, U = rec.pull, g = rec.goal;
    if (id === 'pushup' && has(P)) return `3 × ${Math.max(4, Math.round(P * 0.6))}${rec.pv === 'knee' ? ' с колен' : ''}`;
    if (id === 'wide_push' && has(P) && rec.pv !== 'knee') return `3 × ${Math.max(4, Math.round(P * 0.5))}`;
    if (['diamond', 'pike_push', 'clap_push'].includes(id) && has(P) && rec.pv !== 'knee') return `3 × ${Math.max(3, Math.round(P * 0.35))}`;
    if (id === 'air_squat' && has(Q)) return `3 × ${clamp(Math.round(Q * 0.5), 10, 30)}`;
    if ((id === 'bw_lunge' || id === 'jump_squat') && has(Q)) return `3 × ${clamp(Math.round(Q * 0.25), 6, 15)}${id === 'bw_lunge' ? ' на ногу' : ''}`;
    if (id === 'plank' && has(K)) return `3 × ${clamp(r5(K * 0.6), 15, 120)} с`;
    if (id === 'side_plank' && has(K)) return `3 × ${clamp(r5(K * 0.35), 10, 60)} с на сторону`;
    if (['pullup', 'chinup', 'wide_pullup'].includes(id) && has(U)) {
      return U >= 3 ? `${U >= 10 ? 5 : 4} × ${Math.max(2, Math.round(U * 0.6))}` : '4 × 1–3 + медленный спуск';
    }
    if (FIX[id]) return FIX[id];
    if (type === 'w' && ISO.has(id)) return g === 'mass' ? '3 × 10–12' : '3 × 12–15';
    if (type === 'w') return g === 'mass' ? '4 × 6–10' : g === 'health' ? '3 × 10–12' : '3 × 12–15';
    if (type === 'bw') return g === 'mass' ? '4 × 6–12' : '3 × 10–15';
    if (type === 'h') return '3 × 30–45 с';
    if (type === 'c' || type === 'cn') return '15–20 мин';
    if (type === 't') return '15 мин';
    return '3 × 10–12';
  }

  /** Программа по замеру. typeOf(id) — тип записи упражнения из дерева; неизвестные id выкидываются. */
  function program(rec, sc, typeOf) {
    const lv = sc.overall, place = PROG[rec.place] ? rec.place : 'home';
    const fin = FINISH[place], lose = rec.goal === 'lose';
    const days = PROG[place][lv].map(([t, s, ids]) => {
      const list = ids.filter(id => typeOf(id));
      if (lose && typeOf(fin) && !list.includes(fin)) list.push(fin);
      return { t, s, ex: list.map(id => [id, lose && id === fin ? (place === 'home' ? '3 × 45 с, быстро' : '10–15 мин') : planFor(id, typeOf(id), rec)]) };
    });
    const per = clamp(rec.per || 3, 2, 5);
    const sp = SPLIT[lv];
    const note = [
      sp.why,
      lv === 0 ? 'Вес бери такой, чтобы 2 повтора оставались в запасе. Техника важнее цифр.' : 'Последний подход — почти до отказа, но без потери техники.',
      rec.goal === 'lose' ? 'Худеют на кухне: следи за калориями в «Питании», а тренировка держит мышцы.' : '',
      rec.goal === 'mass' ? 'Расти будешь, только если ешь с небольшим запасом и спишь 7–9 часов — «Питание» и «Сон» здесь же.' : '',
    ].filter(Boolean);
    return { t: sp.t, s: sp.s, per, days, note, place, lv };
  }

  /** Подсказка к слабой стороне: что добавить. */
  const WEAK_TIP = {
    push: 'Верх отстаёт: отжимания каждый день по 2–3 подхода «почти до отказа» — через месяц цифра вырастет заметно.',
    squat: 'Ноги отстают: в каждую тренировку — приседания, а между ними ходи пешком и по лестнице.',
    plank: 'Кор отстаёт: планка 3 раза в день по 20–30 секунд — коротко, но регулярно.',
    pull: 'Спина отстаёт: вис на турнике и австралийские подтягивания, потом медленный спуск сверху вниз.',
  };

  const NEXT_DAYS = 28; // повтор замера

  return { LV, LV_S, PLACES, GOALS, TESTS, TEST, MAIN, level, score, bmiText, whtrText, program, planFor, WEAK_TIP, NEXT_DAYS };
})();
