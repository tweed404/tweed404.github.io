/* Ритм — Telegram Mini App. Разделы: «Тренировки», «Сон», «Питание», «Ритм дня».
 *
 * Экраны — стек (home → train → node… → ex). Назад — нативная кнопка Telegram,
 * в браузере — стрелка в шапке. Вся отрисовка — строками в #view, клики — через data-act.
 */
(() => {
  'use strict';

  const tg = window.Telegram && window.Telegram.WebApp;
  const inTG = !!(tg && tg.initData);
  const ver = v => !!(tg && tg.isVersionAtLeast && tg.isVersionAtLeast(v));

  // ======================================================== утилиты
  const $ = (s, r = document) => r.querySelector(s);
  const view = $('#view');
  const dock = $('#dock');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.').replace(/\s/g, '')); return isFinite(n) ? n : NaN; };
  const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;
  const fmtN = n => round(n, 2).toLocaleString('ru-RU');
  const fmtIn = n => String(n).replace('.', ',');
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const pad = n => String(n).padStart(2, '0');
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  const DAY = 864e5;
  const MON = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const MON_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  const WD_FULL = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
  const WD_SHORT = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];

  const startOfDay = ts => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const sameDay = (a, b) => startOfDay(a) === startOfDay(b);
  const fmtTime = ts => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const fmtDayLong = ts => { const d = new Date(ts); return `${WD_FULL[d.getDay()]}, ${d.getDate()} ${MON_GEN[d.getMonth()]}`; };
  function fmtDay(ts) {
    if (sameDay(ts, Date.now())) return 'сегодня';
    if (sameDay(ts, Date.now() - DAY)) return 'вчера';
    const d = new Date(ts);
    return `${d.getDate()} ${MON[d.getMonth()]}`;
  }
  function ago(ts) {
    const days = Math.round((startOfDay(Date.now()) - startOfDay(ts)) / DAY);
    if (days <= 0) return 'сегодня';
    if (days === 1) return 'вчера';
    if (days < 7) return `${days} ${plural(days, ['день', 'дня', 'дней'])} назад`;
    return fmtDay(ts);
  }
  function fmtDur(ms) {
    const m = Math.max(1, Math.round(ms / 6e4));
    if (m < 60) return `${m} мин`;
    const h = Math.floor(m / 60), r = m % 60;
    return r ? `${h} ч ${r} мин` : `${h} ч`;
  }
  function fmtClock(sec) {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  }
  const fmtSec = s => (s < 60 ? `${s} с` : fmtClock(s));
  function plural(n, f) {
    n = Math.abs(n) % 100;
    const n1 = n % 10;
    if (n > 10 && n < 20) return f[2];
    if (n1 > 1 && n1 < 5) return f[1];
    if (n1 === 1) return f[0];
    return f[2];
  }
  const P_EX = ['упражнение', 'упражнения', 'упражнений'];
  const P_SET = ['подход', 'подхода', 'подходов'];
  const P_W = ['тренировка', 'тренировки', 'тренировок'];
  const P_REP = ['повтор', 'повтора', 'повторов'];

  function hueVars(hex) {
    const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return `--hue:${hex};--hue-rgb:${r},${g},${b};--on-hue:${lum > 0.55 ? '#170E07' : '#FFFFFF'}`;
  }

  // ======================================================== отклик
  const H = {
    tap() { if (ver('6.1')) tg.HapticFeedback.impactOccurred('light'); },
    soft() { if (ver('6.1')) tg.HapticFeedback.selectionChanged(); },
    ok() { if (ver('6.1')) tg.HapticFeedback.notificationOccurred('success'); },
    warn() { if (ver('6.1')) tg.HapticFeedback.notificationOccurred('warning'); },
  };
  const buzz = () => { try { if (navigator.vibrate) navigator.vibrate([180, 90, 180]); } catch (e) {} };

  function toast(msg, kind = '') {
    const t = $('#toast');
    t.textContent = msg;
    t.className = 'toast show ' + kind;
    clearTimeout(toast.t);
    toast.t = setTimeout(() => { t.className = 'toast ' + kind; }, 2400);
  }
  const warn = msg => { H.warn(); toast(msg, 'warn'); };
  const ask = msg => new Promise(res => {
    if (inTG && ver('6.2')) tg.showConfirm(msg, ok => res(!!ok));
    else res(window.confirm(msg));
  });

  // ======================================================== значки
  const svg = (p, s = 24) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const IC = {
    dumbbell: '<path d="M6.5 6.5v11M3.5 9v6M17.5 6.5v11M20.5 9v6M6.5 12h11"/>',
    bar: '<path d="M4 21V4M20 21V4M2.5 6h19M9.3 6l1.2 4.6h3L14.7 6M12 10.6v4.6M12 15.2l-1.9 4.3M12 15.2l1.9 4.3"/><circle cx="12" cy="8.5" r="1.1"/>',
    kettlebell: '<path d="M8.4 11.2V8.2a3.6 3.6 0 0 1 7.2 0v3"/><path d="M6.5 15.5a5.5 5.5 0 0 1 11 0c0 2.2-.9 3.5-2.2 4.5H8.7c-1.3-1-2.2-2.3-2.2-4.5Z"/>',
    pulse: '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>',
    food: '<path d="M7 3v18M4.5 3v5a2.5 2.5 0 0 0 5 0V3M17 21V3c-2 1.5-3 4-3 7s1 4 3 4"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    chevron: '<path d="M9.5 6l6 6-6 6"/>',
    back: '<path d="M14.5 6l-6 6 6 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    x: '<path d="M7 7l10 10M17 7L7 17"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5.5a2.5 2.5 0 0 0 2.6 3.6M16 6h2.5a2.5 2.5 0 0 1-2.6 3.6M12 13v3.5M8.5 20h7M10 16.5h4V20h-4z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.1M12 19.1v2.1M4.9 4.9l1.5 1.5M17.6 17.6l1.5 1.5M2.8 12h2.1M19.1 12h2.1M4.9 19.1l1.5-1.5M17.6 6.4l1.5-1.5"/>',
    coach: '<circle cx="12" cy="7.2" r="3.5"/><path d="M5.2 20.5c.7-4 3.4-6.3 6.8-6.3s6.1 2.3 6.8 6.3"/>',
    play: '<path d="M8 5.2v13.6L19 12z" fill="currentColor" stroke="none"/>',
    bell: '<path d="M6.2 16.5v-5a5.8 5.8 0 0 1 11.6 0v5l1.7 2H4.5l1.7-2ZM10 21a2.2 2.2 0 0 0 4 0"/>',
    chat: '<path d="M4.5 5.5h15V16H10l-5.5 4V5.5Z"/>',
    ruler: '<path d="M3.6 15.6 15.6 3.6l4.8 4.8-12 12z"/><path d="M7.2 12l1.8 1.8M9.6 9.6l1.2 1.2M12 7.2l1.8 1.8M14.4 4.8l1.2 1.2"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V7.8a3.5 3.5 0 0 1 7 0v2.7"/>',
  };

  // ======================================================== дерево и справочник упражнений
  const TRAIN = window.TRAIN, SECTIONS = window.SECTIONS;
  const SEC_HUE = SECTIONS[0].hue;
  // справочники без прототипа: ключ вроде '__proto__' или 'constructor' из данных ничего не найдёт
  const NODE = Object.create(null);   // 'gym/upper/chest' → узел
  const KIND = Object.create(null);   // 'gym' → вид нагрузки
  const REG = Object.create(null);    // id упражнения → { id, name, type, path }

  (function index(nodes, path, kind, type) {
    for (const n of nodes) {
      const p = path ? path + '/' + n.id : n.id;
      const k = kind || n;
      const t = n.type || type;
      n._path = p; n._kind = k; n._type = t;
      NODE[p] = n;
      if (!kind) KIND[n.id] = n;
      if (n.children) index(n.children, p, k, t);
      if (n.ex) for (const [id, name, et] of n.ex) if (!REG[id]) REG[id] = { id, name, type: et || t, path: p };
    }
  })(TRAIN, '', null, null);

  const hueOf = path => { const k = KIND[String(path || '').split('/')[0]]; return k ? k.hue : SEC_HUE; };

  // карта мышц: фигура из body.js, мышца = узел зала с тем же id
  const BODY = window.BODY;
  const MOVES = window.MOVES; // анимации упражнений: свой человечек, moves.js
  const MUS_PATH = Object.create(null); // мышца → узел зала с упражнениями на неё
  for (const p in NODE) if (NODE[p].ex && p.startsWith('gym/') && has(BODY.names, NODE[p].id)) MUS_PATH[NODE[p].id] = p;
  // какие мышцы грузит узел: mus из data.js или сама мышца зала
  function musOf(path) {
    const n = NODE[path];
    if (!n) return [];
    if (n.mus) return n.mus;
    return MUS_PATH[n.id] === path ? [n.id] : [];
  }

  // сон: справочники из data.js
  const SLEEP = window.SLEEP;
  const SL_HUE = SECTIONS.find(s => s.id === 'sleep').hue;
  const STAG = Object.create(null); // id фактора → { id, e, t }
  for (const t of SLEEP.tags) STAG[t.id] = t;

  // питание: справочники из food.js
  const FOOD = window.FOOD;
  const FD_HUE = SECTIONS.find(s => s.id === 'food').hue;
  const FCAT = Object.create(null);  // id категории → категория
  const REGF = Object.create(null);  // id продукта → { id, n, k, p, fa, c, u, cat, ml, custom?, h? }
  const MEAL = Object.create(null);  // 1..4 → приём пищи
  for (const m of FOOD.meals) MEAL[m.id] = m;
  for (const c of FOOD.cats) {
    FCAT[c.id] = c;
    for (const [id, n, k, pr, fa, cb, u] of c.items) REGF[id] = { id, n, k, p: pr, fa, c: cb, u: u || null, cat: c.id, ml: !!c.ml };
  }

  // ритм дня: справочники из data.js
  const RHYTHM = window.RHYTHM;
  const RH_HUE = SECTIONS.find(s => s.id === 'rhythm').hue;
  // в светлой теме бирюзовый на белом почти не читается — берём глубже
  const rhHue = () => (document.documentElement.dataset.theme === 'light' ? '#0A93AD' : RH_HUE);
  const RHB = Object.create(null);   // id привычки из справочника → { id, e, t, auto, cat }
  const RHCAT = Object.create(null); // id категории → категория
  for (const c of RHYTHM.cats) {
    RHCAT[c.id] = c;
    for (const [id, e, t, auto] of c.items) RHB[id] = { id, e, t, auto: auto || null, cat: c.id };
  }
  const RH_EMOJI = new Set(RHYTHM.emoji);
  const EN = RHYTHM.energy, MOOD = RHYTHM.mood;

  // тренеры (ДЕМО): каталог из trainer.js. В боевой версии каталог и пакет тренера отдаёт сервер — по факту оплаты
  const TRAINER = Object.create(null);
  for (const t of window.TRAINERS || []) TRAINER[t.id] = t;
  const TR_SECS = ['train', 'food', 'sleep', 'rhythm'];
  // золото плашки «Твой тренер»; на белом светлое золото не читается — берём глубже
  const trHue = () => (document.documentElement.dataset.theme === 'light' ? '#93640F' : '#EBC17A');

  function indexCustom() {
    for (const c of S.cx) REG[c.id] = { id: c.id, name: c.name, type: c.type, path: c.path, custom: true };
  }
  function exOf(node) {
    const ids = (node.ex || []).map(x => x[0]);
    for (const c of S.cx) if (c.path === node._path) ids.push(c.id);
    return ids.map(id => REG[id]).filter(Boolean);
  }
  function exInfo(id) {
    if (REG[id]) return REG[id];
    const all = S.cur ? [S.cur, ...S.workouts] : S.workouts;
    for (const w of all) for (const it of w.items) if (it.ex === id) return { id, name: it.n, type: it.t, path: it.p };
    return null;
  }
  function crumbsOf(path, withSelf) {
    const segs = path.split('/');
    const out = [];
    for (let i = 0; i < segs.length - (withSelf ? 0 : 1); i++) {
      const n = NODE[segs.slice(0, i + 1).join('/')];
      if (n) out.push(i === 0 ? n.short || n.title : n.title);
    }
    return out.map(esc).join(' · ');
  }

  // ======================================================== состояние
  const S = { cur: null, workouts: [], cx: [], cfg: {}, nights: [], slcur: null, slcfg: {}, fmon: Object.create(null), fcx: [], fcfg: {}, rmon: Object.create(null), rhcfg: { hb: [] }, tr: null,
    fz: [], pay: {}, pass: null, paidNow: false }; // замеры формы; ключ от бота; «только что оплатил» — до нового ключа
  const CFG = { rest: 90, step: 2.5 };
  const SL_CFG = { goal: 480 };
  const FD_CFG = { kcal: 2000, p: 100, fa: 70, c: 250, water: 2000, sex: 'm', age: 30, ht: 178, wt: 75, act: 2, aim: 0 };
  function applyState(st) {
    const cur = cleanWorkout(st.cur, true);
    S.cur = cur && cur.items.length ? cur : null;
    const seen = new Set();
    S.workouts = (Array.isArray(st.workouts) ? st.workouts : [])
      .map(w => cleanWorkout(w, false))
      .filter(w => w && !seen.has(w.id) && seen.add(w.id))
      .sort((a, b) => b.start - a.start);
    S.cx = (Array.isArray(st.cx) ? st.cx : []).slice(0, 500).map(cleanCx).filter(Boolean);
    S.cfg = cleanCfg(st.cfg);
    indexCustom();
    const sl = st.sleep && typeof st.sleep === 'object' ? st.sleep : {};
    const seenN = new Set();
    S.nights = (Array.isArray(sl.nights) ? sl.nights : []).slice(0, 10000)
      .map(cleanNight)
      .filter(n => n && !seenN.has(n.id) && seenN.add(n.id))
      .sort((a, b) => b.wake - a.wake);
    S.slcur = cleanSlCur(sl.cur);
    S.slcfg = cleanSlCfg(sl.cfg);

    const fd = st.food && typeof st.food === 'object' ? st.food : {};
    S.fcx = (Array.isArray(fd.cx) ? fd.cx : []).slice(0, 500).map(cleanFoodCx).filter(Boolean);
    indexFoodCx();
    S.fmon = Object.create(null);
    const months = fd.months && typeof fd.months === 'object' ? fd.months : {};
    for (const k of Object.keys(months)) {
      if (!FDM_RE.test(k)) continue;
      const m = cleanFoodMonth(months[k]);
      if (m) S.fmon[k] = m;
    }
    S.fcfg = cleanFoodCfg(fd.cfg);

    const rh = st.rhythm && typeof st.rhythm === 'object' ? st.rhythm : {};
    S.rmon = Object.create(null);
    const rms = rh.months && typeof rh.months === 'object' ? rh.months : {};
    for (const k of Object.keys(rms)) {
      if (!RHM_RE.test(k)) continue;
      const m = cleanRhMonth(rms[k]);
      if (m) S.rmon[k] = m;
    }
    S.rhcfg = cleanRhCfg(rh.cfg);
    S.tr = cleanTr(st.trainer);
    S.fz = cleanFzList(st.fz);
    S.pay = cleanPay(st.pay);
  }
  function indexFoodCx() {
    for (const c of S.fcx) REGF[c.id] = { id: c.id, n: c.n, k: c.k, p: c.p, fa: c.fa, c: c.c, u: null, cat: c.cat, ml: !!FCAT[c.cat].ml, custom: true, h: c.h };
  }

  // ======================================================== проверка всего, что пришло из хранилища
  // Данные из облака и кэша считаем чужими: приводим типы, режем длину, мусор выбрасываем.
  // Сейчас писать туда может только сам владелец аккаунта, но как только появятся общие данные
  // (сервер, тренер, друзья) — это первая линия защиты от подстановки кода в страницу и от падений.
  const ID_RE = /^[a-z0-9_]{1,40}$/;
  const PATH_RE = /^[a-z0-9_]{1,40}(\/[a-z0-9_]{1,40}){0,5}$/;
  const TS_MIN = Date.UTC(2020, 0, 1), TS_MAX = Date.UTC(2100, 0, 1);
  const numIn = (v, min, max) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null);
  const strIn = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

  function cleanSet(t, s) {
    if (!s || typeof s !== 'object') return null;
    const o = {};
    if (t === 'w' || t === 'bw') {
      const r = numIn(s.r, 1, 10000);
      if (r == null) return null;
      o.r = Math.round(r);
      const w = numIn(s.w, 0, 2000);
      if (t === 'w') o.w = w == null ? 0 : round(w);
      else if (w) o.w = round(w);
    } else if (t === 'h') {
      const sec = numIn(s.s, 1, 86400);
      if (sec == null) return null;
      o.s = Math.round(sec);
    } else {
      const m = numIn(s.m, 1, 1440);
      if (m == null) return null;
      o.m = Math.round(m);
      const km = numIn(s.km, 0, 1000);
      if (t === 'c' && km) o.km = round(km);
      const hr = numIn(s.hr, 20, 260);
      if ((t === 'c' || t === 'cn') && hr) o.hr = Math.round(hr);
      if (t === 't') o.lvl = [1, 2, 3].includes(s.lvl) ? s.lvl : 2;
    }
    if (s.pr === 1) o.pr = 1;
    return o;
  }
  function cleanItem(it) {
    if (!it || typeof it !== 'object' || typeof it.ex !== 'string' || !ID_RE.test(it.ex) || !has(TF, it.t) || !Array.isArray(it.sets)) return null;
    const sets = it.sets.slice(0, 200).map(s => cleanSet(it.t, s)).filter(Boolean);
    if (!sets.length) return null;
    const known = REG[it.ex];
    const p = typeof it.p === 'string' && PATH_RE.test(it.p) ? it.p : known ? known.path : 'gym';
    return { ex: it.ex, n: strIn(it.n, 80).trim() || (known ? known.name : 'Упражнение'), t: it.t, p, sets };
  }
  function cleanWorkout(w, live) {
    if (!w || typeof w !== 'object' || typeof w.id !== 'string' || !ID_RE.test(w.id)) return null;
    const start = numIn(w.start, TS_MIN, TS_MAX);
    if (start == null) return null;
    const items = (Array.isArray(w.items) ? w.items.slice(0, 100) : []).map(cleanItem).filter(Boolean);
    const o = { id: w.id, start, items };
    if (live) { o.last = numIn(w.last, start, TS_MAX) || start; return o; }
    if (!items.length) return null;
    o.end = numIn(w.end, start, TS_MAX) || start;
    if ([1, 2, 3].includes(w.feel)) o.feel = w.feel;
    const note = strIn(w.note, 500).trim();
    if (note) o.note = note;
    return o;
  }
  function cleanCx(c) {
    if (!c || typeof c.id !== 'string' || !ID_RE.test(c.id) || !has(TF, c.type) || !NODE[c.path]) return null;
    const name = strIn(c.name, 60).trim();
    return name ? { id: c.id, name, type: c.type, path: c.path } : null;
  }
  function cleanCfg(c) {
    c = c && typeof c === 'object' ? c : {};
    return {
      rest: [0, 60, 90, 120, 180].includes(c.rest) ? c.rest : CFG.rest,
      step: [1, 2.5, 5].includes(c.step) ? c.step : CFG.step,
    };
  }
  function cleanNight(n) {
    if (!n || typeof n !== 'object' || typeof n.id !== 'string' || !ID_RE.test(n.id)) return null;
    const bed = numIn(n.bed, TS_MIN, TS_MAX), wake = numIn(n.wake, TS_MIN, TS_MAX);
    if (bed == null || wake == null || wake - bed < 5 * 6e4 || wake - bed > 20 * 3600e3) return null;
    const o = { id: n.id, bed, wake };
    if (n.nap === 1) o.nap = 1;
    if ([1, 2, 3, 4, 5].includes(n.q)) o.q = n.q;
    if ([1, 2, 3].includes(n.lat)) o.lat = n.lat;
    if ([0, 1, 2, 3].includes(n.aw)) o.aw = n.aw;
    if (Array.isArray(n.tags)) {
      const t = [...new Set(n.tags.filter(x => typeof x === 'string' && has(STAG, x)))].slice(0, 30);
      if (t.length) o.tags = t;
    }
    const note = strIn(n.note, 300).trim();
    if (note) o.note = note;
    return o;
  }
  function cleanSlCur(c) {
    if (!c || typeof c !== 'object' || typeof c.id !== 'string' || !ID_RE.test(c.id)) return null;
    const bed = numIn(c.bed, TS_MIN, TS_MAX);
    return bed == null ? null : { id: c.id, bed };
  }
  function cleanSlCfg(c) {
    c = c && typeof c === 'object' ? c : {};
    return { goal: SLEEP.goals.includes(c.goal) ? c.goal : SL_CFG.goal };
  }
  const FDM_RE = /^fd_\d{4}_\d{2}$/;
  const DAY_RE = /^([1-9]|[12]\d|3[01])$/;
  function cleanFoodItem(it) {
    if (!it || typeof it !== 'object' || ![1, 2, 3, 4].includes(it.m)) return null;
    const t = numIn(it.t, 0, 1439);
    const o = { m: it.m, t: t == null ? 720 : Math.round(t) };
    if (typeof it.id === 'string') { // продукт из базы или свой: храним только id и граммы
      if (!ID_RE.test(it.id)) return null;
      const g = numIn(it.g, 1, 5000);
      if (g == null) return null;
      o.id = it.id;
      o.g = Math.round(g);
      return o;
    }
    const k = numIn(it.k, 0, 10000); // запись «по калориям»
    if (k == null) return null;
    o.n = strIn(it.n, 60).trim() || 'Без названия';
    o.k = Math.round(k);
    const pr = numIn(it.p, 0, 1000);
    if (pr) o.p = round(pr, 1);
    return o;
  }
  function cleanFoodMonth(m) {
    if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
    const out = Object.create(null);
    let any = false;
    for (const d of Object.keys(m)) {
      if (!DAY_RE.test(d)) continue;
      const r = m[d];
      if (!r || typeof r !== 'object') continue;
      const items = (Array.isArray(r.i) ? r.i.slice(0, 300) : []).map(cleanFoodItem).filter(Boolean);
      const w = numIn(r.w, 0, 20000);
      if (!items.length && !w) continue;
      out[d] = { i: items, w: w ? Math.round(w) : 0 };
      any = true;
    }
    return any ? out : null;
  }
  function cleanFoodCx(c) {
    if (!c || typeof c !== 'object' || typeof c.id !== 'string' || !ID_RE.test(c.id) || !has(FCAT, c.cat)) return null;
    const n = strIn(c.n, 60).trim();
    const k = numIn(c.k, 0, 900);
    if (!n || k == null) return null;
    const g = v => { const x = numIn(v, 0, 100); return x == null ? 0 : round(x, 1); };
    const o = { id: c.id, n, cat: c.cat, k: Math.round(k), p: g(c.p), fa: g(c.fa), c: g(c.c) };
    if (c.h === 1) o.h = 1;
    return o;
  }
  function cleanFoodCfg(c) {
    c = c && typeof c === 'object' ? c : {};
    const n = (v, a, b, d) => { const x = numIn(v, a, b); return x == null ? d : x; };
    return {
      set: c.set === 1 ? 1 : 0,
      kcal: Math.round(n(c.kcal, 800, 6000, FD_CFG.kcal)),
      p: Math.round(n(c.p, 0, 400, FD_CFG.p)),
      fa: Math.round(n(c.fa, 0, 300, FD_CFG.fa)),
      c: Math.round(n(c.c, 0, 900, FD_CFG.c)),
      water: FOOD.water.includes(c.water) ? c.water : FD_CFG.water,
      sex: c.sex === 'f' ? 'f' : 'm',
      age: Math.round(n(c.age, 14, 90, FD_CFG.age)),
      ht: Math.round(n(c.ht, 120, 230, FD_CFG.ht)),
      wt: round(n(c.wt, 30, 250, FD_CFG.wt), 1),
      act: [1, 2, 3, 4].includes(c.act) ? c.act : FD_CFG.act,
      aim: [-1, 0, 1].includes(c.aim) ? c.aim : FD_CFG.aim,
    };
  }

  const RHM_RE = /^rh_\d{4}_\d{2}$/;
  const EN_V = [0, 1, 2, 3, 4, 5];
  function cleanRhMonth(m) { // { день: { h: [id привычек], e: [[минута, энергия 0–5, настроение 0–5]] } }
    if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
    const out = Object.create(null);
    let any = false;
    for (const d of Object.keys(m)) {
      if (!DAY_RE.test(d)) continue;
      const r = m[d];
      if (!r || typeof r !== 'object') continue;
      const h = [...new Set((Array.isArray(r.h) ? r.h.slice(0, 100) : []).filter(x => typeof x === 'string' && ID_RE.test(x)))].slice(0, 60);
      const e = (Array.isArray(r.e) ? r.e.slice(0, 48) : []).map(x => {
        if (!Array.isArray(x)) return null;
        const t = numIn(x[0], 0, 1439);
        const en = EN_V.includes(x[1]) ? x[1] : 0, mo = EN_V.includes(x[2]) ? x[2] : 0;
        return t == null || (!en && !mo) ? null : [Math.round(t), en, mo];
      }).filter(Boolean).sort((a, b) => a[0] - b[0]);
      if (!h.length && !e.length) continue;
      out[d] = { h, e };
      any = true;
    }
    return any ? out : null;
  }
  function cleanRhCfg(c) { // список привычек: из справочника — { id, d, at }, своя — ещё { cx: 1, n, e }
    c = c && typeof c === 'object' ? c : {};
    const hb = [], seen = new Set();
    for (const x of Array.isArray(c.hb) ? c.hb.slice(0, 60) : []) {
      if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !ID_RE.test(x.id) || seen.has(x.id)) continue;
      const o = {
        id: x.id,
        d: Number.isInteger(x.d) && x.d >= 1 && x.d <= 127 ? x.d : 127,
        at: startOfDay(numIn(x.at, TS_MIN, TS_MAX) || Date.now()),
      };
      if (x.cx === 1) {
        const n = strIn(x.n, 40).trim();
        if (!n) continue;
        o.cx = 1;
        o.n = n;
        o.e = typeof x.e === 'string' && RH_EMOJI.has(x.e) ? x.e : RHYTHM.emoji[0];
      } else if (!has(RHB, x.id)) continue;
      if (x.off === 1) o.off = 1;
      seen.add(x.id);
      hb.push(o);
    }
    return { hb };
  }

  const curItem = ex => (S.cur ? S.cur.items.find(i => i.ex === ex) : null);
  function cleanTr(t) { // { id, since, until, on: { раздел: 1 }, share, asked, vid }
    if (!t || typeof t !== 'object' || typeof t.id !== 'string' || !TRAINER[t.id]) return null;
    const since = numIn(t.since, TS_MIN, TS_MAX), until = numIn(t.until, TS_MIN, TS_MAX);
    if (since == null || until == null || until < since) return null;
    const on = {};
    if (t.on && typeof t.on === 'object') for (const k of TR_SECS) if (t.on[k] === 1) on[k] = 1;
    return { id: t.id, since, until, on, share: t.share === 1 ? 1 : 0, asked: t.asked === 1 ? 1 : 0, vid: t.vid === 'anim' ? 'anim' : 'tr' };
  }

  // ======================================================== слой тренера
  // Всё, что может дать тренер, приложение берёт через эти функции: раздел тренера подключён — его значение,
  // нет — своё. Свои цели при этом не трогаем: выключил тренера — вернулись. Кончился доступ — то же самое.
  // В боевой версии пакет (program/food/sleep/habits/media) приходит с сервера только после оплаты.
  const myTr = () => (S.tr && S.tr.until > Date.now() ? TRAINER[S.tr.id] || null : null);
  const trOn = sec => !!(myTr() && S.tr.on[sec]);
  const trPack = () => myTr().pack;
  const FG = () => { // цели питания, которые действуют сейчас
    if (!trOn('food')) return S.fcfg;
    const f = trPack().food;
    return Object.assign({}, S.fcfg, { kcal: f.kcal, p: f.p, fa: f.fa, c: f.c, water: f.water, set: 1 });
  };
  const slGoal = () => (trOn('sleep') ? trPack().sleep.goal : S.slcfg.goal);
  const trMedia = id => { if (!trOn('train')) return null; const m = trPack().media; return has(m, id) ? m[id] : null; };
  const trHabitIds = () => (trOn('rhythm') ? trPack().habits.filter(id => has(RHB, id)) : []);
  function trPlan(id) { // план тренера на упражнение: «4 × 6–8»
    if (!trOn('train')) return null;
    for (const d of trPack().program.days) for (const [x, plan] of d.ex) if (x === id) return plan;
    return null;
  }
  function trNext() { // какой день программы сегодня: идущая тренировка или следующий после последней по программе
    const days = trPack().program.days;
    const all = S.cur && S.cur.items.length ? [S.cur, ...S.workouts] : S.workouts;
    for (const w of all) {
      if (w.start < S.tr.since) break;
      let best = -1, bn = 0;
      days.forEach((d, i) => {
        const n = d.ex.filter(([x]) => w.items.some(it => it.ex === x && it.sets.length)).length;
        if (n > bn) { bn = n; best = i; }
      });
      if (best >= 0) return w === S.cur ? best : (best + 1) % days.length;
    }
    return 0;
  }

  function lastFor(ex) {
    for (const w of S.workouts) {
      const it = w.items.find(i => i.ex === ex);
      if (it && it.sets.length) return { w, it };
    }
    return null;
  }
  function metric(t, s) {
    if (t === 'w') return s.w * 1e3 + s.r;
    if (t === 'bw') return (s.w || 0) * 1e3 + s.r;
    if (t === 'h') return s.s;
    return -1;
  }
  function bestSet(ex) {
    let best = null;
    const all = S.cur ? [S.cur, ...S.workouts] : S.workouts;
    for (const w of all) for (const it of w.items) {
      if (it.ex !== ex || !['w', 'bw', 'h'].includes(it.t)) continue;
      for (const s of it.sets) if (!best || metric(it.t, s) > metric(best.t, best.s)) best = { t: it.t, s };
    }
    return best;
  }
  function isPR(ex, t, set) {
    if (!['w', 'bw', 'h'].includes(t)) return false;
    let best = -1, had = false;
    for (const w of S.workouts) for (const it of w.items) {
      if (it.ex !== ex || it.t !== t) continue;
      for (const s of it.sets) { had = true; best = Math.max(best, metric(t, s)); }
    }
    if (!had) return false;
    const it = curItem(ex);
    if (it) for (const s of it.sets) best = Math.max(best, metric(t, s));
    return metric(t, set) > best;
  }
  function stats(w) {
    let sets = 0, ton = 0, min = 0, km = 0;
    for (const it of w.items) for (const s of it.sets) {
      if (['w', 'bw', 'h'].includes(it.t)) sets++;
      if (s.w && s.r) ton += s.w * s.r;
      if (s.m) min += s.m;
      if (s.km) km += s.km;
    }
    const items = w.items.filter(i => i.sets.length).length;
    return { dur: (w.end || Date.now()) - w.start, ex: items, sets, ton: Math.round(ton), min, km: round(km, 1) };
  }
  const findW = id => S.workouts.find(w => w.id === id);
  const weekStart = () => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };

  // ======================================================== сон: расчёты
  // Сон относится к дню подъёма: «ночь на 9 ноября» = проснулся 9-го.
  const P_N = ['ночь', 'ночи', 'ночей'];
  const P_REC = ['запись', 'записи', 'записей'];
  const mKey = ts => { const d = new Date(ts); return `sl_${d.getFullYear()}_${pad(d.getMonth() + 1)}`; };
  const minOf = ts => { const d = new Date(ts); return d.getHours() * 60 + d.getMinutes(); };
  const fmtHM = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };
  function parseHM(v) {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(v || ''));
    if (!m) return null;
    const h = +m[1], mi = +m[2];
    return h < 24 && mi < 60 ? h * 60 + mi : null;
  }
  // полночь дня day, сдвинутая на shift дней, + m минут (через Date — переход на летнее время не ломает)
  function atMin(day, m, shift = 0) { const d = new Date(day); d.setDate(d.getDate() + shift); d.setHours(0, m, 0, 0); return d.getTime(); }
  const slDur = n => n.wake - n.bed;
  const fmtHrs = ms => { const m = Math.round(ms / 6e4); return `${Math.floor(m / 60)}:${pad(m % 60)}`; };
  const goalMs = () => slGoal() * 6e4;
  const goalMet = n => slDur(n) >= goalMs() - 15 * 6e4;
  const goalLabel = g => (g % 60 ? `${Math.floor(g / 60)}½ ч` : `${g / 60} ч`);
  const findN = id => S.nights.find(n => n.id === id);
  const lastDays = k => { const t = startOfDay(Date.now()); const out = []; for (let i = k - 1; i >= 0; i--) out.push(atMin(t, 0, -i)); return out; };
  const wdShort = ts => WD_SHORT[(new Date(ts).getDay() + 6) % 7];
  function nightOf(day) { // главный сон суток — самый длинный не дневной
    let best = null;
    for (const n of S.nights) if (!n.nap && sameDay(n.wake, day) && (!best || slDur(n) > slDur(best))) best = n;
    return best;
  }
  const weekNights = () => lastDays(7).map(nightOf).filter(Boolean);
  // последняя ночь = главный сон самого свежего дня (короткий утренний досып её не подменит)
  const lastNight = () => { const n = S.nights.find(x => !x.nap); return n ? nightOf(n.wake) : null; };
  function slStats(ns) {
    if (!ns.length) return null;
    const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
    // отбой считаем от полудня, подъём — от 18:00, чтобы 23:30 и 00:30 усреднялись в полночь, а не в полдень
    const beds = ns.map(n => (minOf(n.bed) - 720 + 1440) % 1440);
    const wakes = ns.map(n => (minOf(n.wake) - 1080 + 1440) % 1440);
    const mb = avg(beds);
    const sd = Math.sqrt(avg(beds.map(b => (b - mb) ** 2)));
    return {
      n: ns.length,
      dur: avg(ns.map(slDur)),
      bed: (mb + 720) % 1440,
      wake: (avg(wakes) + 1080) % 1440,
      sd: ns.length > 1 ? Math.round(sd / 5) * 5 : null,
      debt: ns.reduce((a, n) => a + Math.max(0, goalMs() - slDur(n)), 0),
    };
  }
  // тренировка в последние 16 часов перед отбоем — считаем сами, отмечать не надо
  const trainedBefore = n => S.workouts.some(w => w.start <= n.bed && w.start > n.bed - 16 * 3600e3);
  function factors(ns) {
    const qAvg = a => { const q = a.filter(n => n.q); return q.length >= 2 ? q.reduce((x, n) => x + n.q, 0) / q.length : null; };
    const dAvg = a => a.reduce((x, n) => x + slDur(n), 0) / a.length;
    const list = SLEEP.tags.map(t => ({ e: t.e, t: t.t, test: n => !!(n.tags && n.tags.includes(t.id)) || (t.id === 'late_food' && lateFoodAuto(n)) }));
    list.push({ e: '🏋️', t: 'День с тренировкой', auto: true, test: trainedBefore });
    const rows = [], wait = [];
    for (const f of list) {
      const yes = ns.filter(f.test), no = ns.filter(n => !f.test(n));
      if (yes.length < 3 || no.length < 3) { if (yes.length && yes.length < 3) wait.push({ e: f.e, t: f.t, n: yes.length }); continue; }
      const qy = qAvg(yes), qn = qAvg(no);
      rows.push({ e: f.e, t: f.t, auto: f.auto, n: yes.length, dq: qy != null && qn != null ? qy - qn : null, dd: dAvg(yes) - dAvg(no) });
    }
    const score = r => Math.abs(r.dq || 0) + Math.abs(r.dd) / 36e5; // 1 балл качества ≈ час сна
    rows.sort((a, b) => score(b) - score(a));
    return { rows, wait };
  }
  const fmtDelta = (v, d = 1) => (v > 0 ? '+' : v < 0 ? '−' : '') + fmtN(round(Math.abs(v), d));
  function fxBadge(r) {
    if (r.dq != null) {
      const flat = Math.abs(r.dq) < 0.3;
      return `<span class="fx-badge${flat ? '' : r.dq < 0 ? ' bad' : ' good'}">${flat ? '≈' : fmtDelta(r.dq)}</span>`;
    }
    const m = Math.round(r.dd / 6e4);
    const flat = Math.abs(m) < 15;
    return `<span class="fx-badge${flat ? '' : m < 0 ? ' bad' : ' good'}">${flat ? '≈' : (m > 0 ? '+' : '−') + Math.abs(m) + ' мин'}</span>`;
  }

  // ======================================================== питание: расчёты
  // День хранится в месяце: S.fmon['fd_2026_11']['9'] = { i: [записи], w: вода мл }.
  const fdKey = day => { const d = new Date(day); return `fd_${d.getFullYear()}_${pad(d.getMonth() + 1)}`; };
  function dayRec(day, make) {
    const k = fdKey(day), d = String(new Date(day).getDate());
    let m = S.fmon[k];
    if (!m) { if (!make) return null; m = S.fmon[k] = Object.create(null); }
    if (!m[d]) { if (!make) return null; m[d] = { i: [], w: 0 }; }
    return m[d];
  }
  function saveDay(day) {
    const k = fdKey(day), m = S.fmon[k];
    if (m) for (const d of Object.keys(m)) if (!m[d].i.length && !m[d].w) delete m[d];
    const empty = !m || !Object.keys(m).length;
    if (empty) delete S.fmon[k];
    Store.saveFoodMonth(k, empty ? null : m);
  }
  function nut(it) {
    if (it.id) {
      const P = REGF[it.id];
      if (!P) return { k: 0, p: 0, fa: 0, c: 0 };
      const f = it.g / 100;
      return { k: P.k * f, p: P.p * f, fa: P.fa * f, c: P.c * f };
    }
    return { k: it.k, p: it.p || 0, fa: 0, c: 0 };
  }
  function sumNut(items) {
    const s = { k: 0, p: 0, fa: 0, c: 0 };
    for (const it of items) { const n = nut(it); s.k += n.k; s.p += n.p; s.fa += n.fa; s.c += n.c; }
    return s;
  }
  const itName = it => (it.id ? (REGF[it.id] ? REGF[it.id].n : 'Продукт удалён') : it.n);
  const fmtK = k => Math.round(k).toLocaleString('ru-RU');
  const fmtG1 = v => fmtN(round(v, v < 10 ? 1 : 0));
  const fmtL = ml => `${fmtN(round(ml / 1000, 2))} л`;
  const unitG = P => (P.ml ? 'мл' : 'г');
  function mealByTime() {
    const h = new Date().getHours();
    return h < 11 ? 1 : h < 16 ? 2 : h < 18 ? 4 : h < 23 ? 3 : 4;
  }
  // время записи: сегодня — сейчас, за прошлый день — обычное время этого приёма пищи
  const nowMinFor = (day, m) => (sameDay(day, Date.now()) ? minOf(Date.now()) : { 1: 480, 2: 780, 3: 1140, 4: 960 }[m]);
  function recentFoods(limit = 8) {
    const out = [], seen = new Set();
    for (const day of lastDays(30).reverse()) {
      const r = dayRec(day);
      if (!r) continue;
      for (let j = r.i.length - 1; j >= 0; j--) {
        const it = r.i[j];
        if (!it.id || seen.has(it.id) || !REGF[it.id] || REGF[it.id].h) continue;
        seen.add(it.id);
        out.push({ id: it.id, g: it.g });
        if (out.length >= limit) return out;
      }
    }
    return out;
  }
  function lastGrams(id) {
    for (const day of lastDays(60).reverse()) {
      const r = dayRec(day);
      if (!r) continue;
      for (let j = r.i.length - 1; j >= 0; j--) if (r.i[j].id === id) return r.i[j].g;
    }
    return null;
  }
  const norm = v => String(v).toLowerCase().replace(/ё/g, 'е');
  function searchFoods(q) {
    const words = norm(q).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const res = [];
    for (const id in REGF) {
      const P = REGF[id];
      if (P.h) continue;
      const n = norm(P.n);
      if (words.every(w => n.includes(w))) res.push(P);
    }
    const pos = P => norm(P.n).indexOf(words[0]);
    res.sort((a, b) => pos(a) - pos(b) || a.n.localeCompare(b.n, 'ru'));
    return res.slice(0, 40);
  }
  // цели по формуле Миффлина — Сан Жеора
  function calcGoals(p) {
    const age = num(p.age), ht = num(p.ht), wt = num(p.wt);
    if (!(age >= 14 && age <= 90 && ht >= 120 && ht <= 230 && wt >= 30 && wt <= 250)) return null;
    const bmr = 10 * wt + 6.25 * ht - 5 * age + (p.sex === 'f' ? -161 : 5);
    const tdee = bmr * [1.2, 1.375, 1.55, 1.725][(p.act || 2) - 1];
    const aim = +p.aim || 0;
    let kcal = Math.round((tdee * (aim < 0 ? 0.85 : aim > 0 ? 1.1 : 1)) / 50) * 50;
    kcal = Math.max(kcal, p.sex === 'f' ? 1200 : 1500); // ниже — уже не дефицит, а голодовка
    const pr = Math.round((wt * (aim < 0 ? 2 : aim > 0 ? 1.8 : 1.6)) / 5) * 5;
    const fa = Math.round((wt * 0.9) / 5) * 5;
    const c = Math.max(50, Math.round((kcal - pr * 4 - fa * 9) / 40) * 10);
    return { kcal, p: pr, fa, c };
  }

  // ======================================================== ритм дня: расчёты
  // День хранится в месяце: S.rmon['rh_2026_11']['9'] = { h: [отмеченные вручную привычки], e: [[минута, энергия, настроение]] }.
  // Авто-привычки (тренировка, сон, вода, белок…) не хранятся — считаются по другим разделам на лету.
  const P_DAY = ['день', 'дня', 'дней'];
  const P_HAB = ['привычка', 'привычки', 'привычек'];
  const P_MARK = ['отметка', 'отметки', 'отметок'];
  const rhKey = day => { const d = new Date(day); return `rh_${d.getFullYear()}_${pad(d.getMonth() + 1)}`; };
  function rhDay(day, make) {
    const k = rhKey(day), d = String(new Date(day).getDate());
    let m = S.rmon[k];
    if (!m) { if (!make) return null; m = S.rmon[k] = Object.create(null); }
    if (!m[d]) { if (!make) return null; m[d] = { h: [], e: [] }; }
    return m[d];
  }
  function saveRhDay(day) {
    const k = rhKey(day), m = S.rmon[k];
    if (m) for (const d of Object.keys(m)) if (!m[d].h.length && !m[d].e.length) delete m[d];
    const empty = !m || !Object.keys(m).length;
    if (empty) delete S.rmon[k];
    Store.saveRhythmMonth(k, empty ? null : m);
  }
  const saveRhCfg = () => Store.saveRhythmCfg(S.rhcfg);

  // ---------- привычки
  const ALL_DAYS = 127;
  const wdBit = day => 1 << ((new Date(day).getDay() + 6) % 7); // пн = 1 … вс = 64
  const hInfo = h => (h.cx ? { id: h.id, e: h.e, t: h.n, auto: null, cat: null } : RHB[h.id]);
  // привычки тренера — виртуальные: в свой список не пишутся, уходят вместе с подключением раздела
  const trHab = id => ({ id, d: ALL_DAYS, at: startOfDay(S.tr.since), tr: 1 });
  function activeHabits() {
    const own = S.rhcfg.hb.filter(h => !h.off && hInfo(h));
    for (const id of trHabitIds()) if (!own.some(h => h.id === id)) own.push(trHab(id));
    return own;
  }
  const findH = id => S.rhcfg.hb.find(h => h.id === id && !h.off) || (trHabitIds().includes(id) ? trHab(id) : S.rhcfg.hb.find(h => h.id === id));
  const isTrH = id => trHabitIds().includes(id);
  const scheduled = (h, day) => !!(h.d & wdBit(day)) && day >= h.at;
  const dayHabits = day => activeHabits().filter(h => scheduled(h, day));
  function schedText(d) {
    if (d === ALL_DAYS) return 'каждый день';
    if (d === 31) return 'по будням';
    if (d === 96) return 'по выходным';
    return WD_SHORT.filter((_, i) => d & (1 << i)).join(', ');
  }
  const AUTO_TXT = {
    train: 'когда запишешь тренировку',
    sleep: 'когда сон дотянет до цели',
    water: 'когда выпьешь воду по цели',
    protein: 'когда наберёшь белок по цели',
    kcal: 'когда калории попадут в цель ±10%',
    nolate: 'по записям еды и отбоя',
  };
  const AUTO_SHORT = {
    train: 'отмечу сам по тренировкам', sleep: 'отмечу сам по сну', water: 'отмечу сам по воде',
    protein: 'отмечу сам по питанию', kcal: 'отмечу сам по питанию', nolate: 'отмечу сам по еде и сну',
  };
  let AUTO = Object.create(null); // кэш авто-отметок на одну отрисовку (чистится в draw)
  const trainedOn = day => S.workouts.some(w => sameDay(w.start, day)) || !!(S.cur && S.cur.items.length && sameDay(S.cur.start, day));
  const eveOf = ts => startOfDay(ts - 6 * 3600e3); // отбой в 01:00 — это ещё вечер прошлого дня
  function bedOf(day) { // отбой вечером этого дня
    const n = nightOf(atMin(day, 0, 1));
    if (n && sameDay(eveOf(n.bed), day)) return n.bed;
    if (S.slcur && sameDay(eveOf(S.slcur.bed), day)) return S.slcur.bed;
    return null;
  }
  function lastFoodBefore(day, bed) { // последняя записанная еда вечером day до отбоя bed (учитывая перекус после полуночи)
    let last = null;
    for (const d of [day, atMin(day, 0, 1)]) {
      const r = dayRec(d);
      if (r) for (const it of r.i) { const ts = atMin(d, it.t); if (ts <= bed && (last == null || ts > last)) last = ts; }
    }
    return last;
  }
  function foodGap(n) { // от последней еды до отбоя, мс; null — в тот вечер еда не записана
    const last = lastFoodBefore(eveOf(n.bed), n.bed);
    return last == null ? null : n.bed - last;
  }
  const lateFoodAuto = n => { const g = foodGap(n); return g != null && g < 2 * 3600e3; };
  function autoDone(src, day) {
    const key = src + day;
    if (key in AUTO) return AUTO[key];
    let v = false;
    if (src === 'train') v = trainedOn(day);
    else if (src === 'sleep') { const n = nightOf(day); v = !!(n && goalMet(n)); }
    else if (src === 'nolate') {
      const bed = bedOf(day);
      if (bed) { const l = lastFoodBefore(day, bed); v = l != null && bed - l >= 3 * 3600e3; }
    } else {
      const r = dayRec(day), G = FG();
      if (r && src === 'water') v = r.w >= G.water;
      else if (r && r.i.length) {
        const sn = sumNut(r.i);
        if (src === 'protein') v = sn.p >= G.p * 0.95;
        else if (src === 'kcal') v = Math.abs(sn.k - G.kcal) <= G.kcal * 0.1;
      }
    }
    return (AUTO[key] = v);
  }
  const manualDone = (id, day) => { const r = rhDay(day); return !!(r && r.h.includes(id)); };
  function isDone(h, day) {
    const I = hInfo(h);
    return manualDone(h.id, day) || !!(I && I.auto && autoDone(I.auto, day));
  }
  function hStats(h) { // серия, лучшая серия, процент за 30 дней — только по дням из расписания
    const today = startOfDay(Date.now());
    const marks = [];
    for (let day = Math.max(h.at, atMin(today, 0, -400)); day <= today; day = atMin(day, 0, 1)) {
      if (!scheduled(h, day)) continue;
      const ok = isDone(h, day);
      if (day === today && !ok) continue; // сегодня ещё не вечер — серию не рвёт
      marks.push({ day, ok });
    }
    let cur = 0;
    for (let i = marks.length - 1; i >= 0 && marks[i].ok; i--) cur++;
    let best = 0, run = 0;
    for (const m of marks) { run = m.ok ? run + 1 : 0; best = Math.max(best, run); }
    const m30 = marks.filter(m => m.day > atMin(today, 0, -30));
    const done30 = m30.filter(m => m.ok).length;
    return { cur, best, n30: m30.length, rate: m30.length ? Math.round((done30 / m30.length) * 100) : null };
  }

  // ---------- энергия
  function dayEnergy(day) {
    const r = rhDay(day);
    const v = r ? r.e.filter(x => x[1]) : [];
    return v.length ? v.reduce((a, x) => a + x[1], 0) / v.length : null;
  }
  const EN_BK = [360, 480, 600, 720, 840, 960, 1080, 1200, 1320]; // по 2 часа с 6:00; последняя — 22:00–6:00
  const bkOf = m => (m < 360 || m >= 1320 ? 8 : Math.floor((m - 360) / 120));
  const bkLabel = i => (i === 8 ? '22:00–6:00' : `${fmtHM(EN_BK[i])}–${fmtHM(EN_BK[i] + 120)}`);
  function enProfile() { // средняя энергия по часам дня за 30 дней
    const b = EN_BK.map(() => ({ s: 0, n: 0 }));
    let total = 0;
    const days = new Set();
    for (const day of lastDays(30)) {
      const r = rhDay(day);
      if (!r) continue;
      for (const x of r.e) if (x[1]) { const k = bkOf(x[0]); b[k].s += x[1]; b[k].n++; total++; days.add(day); }
    }
    const avg = b.map(x => (x.n ? x.s / x.n : null));
    const idx = avg.map((a, i) => (b[i].n >= 2 ? i : -1)).filter(i => i >= 0);
    let peak = -1, low = -1;
    if (idx.length >= 2) {
      peak = idx.reduce((p, i) => (avg[i] > avg[p] ? i : p), idx[0]);
      low = idx.reduce((p, i) => (avg[i] < avg[p] ? i : p), idx[0]);
      if (avg[peak] - avg[low] < 0.5) { peak = -1; low = -1; } // разница меньше полбалла — это не пик
    }
    return { b, avg, peak, low, total, days: days.size };
  }
  function enFactors() { // средняя энергия в дни с фактором и без
    const days = lastDays(90).map(day => ({ day, e: dayEnergy(day) })).filter(x => x.e != null);
    for (const x of days) x.n = nightOf(x.day);
    const list = [
      { e: '🌙', t: 'Сон по цели', src: 'считаю сам', test: x => (x.n ? goalMet(x.n) : null) },
      { e: '🏋️', t: 'День с тренировкой', src: 'считаю сам', test: x => trainedOn(x.day) },
    ];
    for (const t of SLEEP.tags) list.push({ e: t.e, t: t.t, src: 'отметка во сне', test: x => (x.n ? !!(x.n.tags && x.n.tags.includes(t.id)) : null) });
    for (const h of activeHabits()) {
      const I = hInfo(h);
      if (I.auto === 'train' || I.auto === 'sleep') continue; // уже есть выше
      list.push({ e: I.e, t: I.t, src: 'привычка', test: x => (scheduled(h, x.day) ? isDone(h, x.day) : null) });
    }
    const avg = a => a.reduce((s2, v) => s2 + v, 0) / a.length;
    const rows = [], wait = [];
    for (const f of list) {
      const yes = [], no = [];
      for (const x of days) { const v = f.test(x); if (v === true) yes.push(x.e); else if (v === false) no.push(x.e); }
      if (yes.length < 3 || no.length < 3) { if (yes.length && yes.length < 3) wait.push({ e: f.e, t: f.t, n: yes.length }); continue; }
      rows.push({ e: f.e, t: f.t, src: f.src, n: yes.length, d: avg(yes) - avg(no) });
    }
    rows.sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
    return { n: days.length, rows, wait };
  }

  // ---------- режим: якоря дня
  function dayAnchors(day) {
    const a = {};
    const n = nightOf(day);
    if (n) a.wake = minOf(n.wake);
    const r = dayRec(day);
    if (r && r.i.length) { const ts = r.i.map(i => i.t); a.first = Math.min(...ts); a.last = Math.max(...ts); }
    const ws = S.workouts.filter(w => sameDay(w.start, day));
    if (S.cur && S.cur.items.length && sameDay(S.cur.start, day)) ws.push(S.cur);
    if (ws.length) a.train = Math.min(...ws.map(w => minOf(w.start)));
    const bed = bedOf(day);
    if (bed) {
      a.bed = minOf(bed);
      const l = lastFoodBefore(day, bed);
      if (l != null) a.gap = (bed - l) / 6e4;
    }
    return a;
  }
  function avgTime(vals, pivot) { // pivot — с какой минуты считаем «сутки», чтобы 23:50 и 00:10 усреднились в полночь
    if (!vals.length) return null;
    const sh = vals.map(v => (v - pivot + 1440) % 1440);
    const m = sh.reduce((a, b) => a + b, 0) / sh.length;
    const sd = Math.sqrt(sh.reduce((a, b) => a + (b - m) ** 2, 0) / sh.length);
    return { avg: (m + pivot) % 1440, sd: Math.round(sd / 5) * 5, n: vals.length };
  }
  const ANCH = [
    { k: 'wake', e: '🌅', t: 'Подъём', pv: 1080 },
    { k: 'first', e: '🍳', t: 'Первая еда', pv: 240 },
    { k: 'train', e: '🏋️', t: 'Тренировка', pv: 240 },
    { k: 'last', e: '🍽', t: 'Последняя еда', pv: 240 },
    { k: 'bed', e: '🌙', t: 'Отбой', pv: 720 },
  ];
  function rhAnchors() { // 14 прошлых дней, без сегодняшнего (он ещё не закончился)
    const all = lastDays(15).slice(0, 14).map(dayAnchors);
    const out = {};
    for (const A of ANCH) out[A.k] = avgTime(all.map(a => a[A.k]).filter(v => v != null), A.pv);
    const gaps = all.map(a => a.gap).filter(v => v != null);
    out.gap = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null;
    out.gapN = gaps.length;
    return out;
  }

  // ======================================================== подходы: формат и поля
  const LVL = { 1: 'легко', 2: 'средне', 3: 'тяжело' };
  const PACE = new Set(['run', 'treadmill', 'walk']);
  function speed(ex, m, km) {
    if (PACE.has(ex)) { const t = Math.round((m * 60) / km); return `${Math.floor(t / 60)}:${pad(t % 60)} /км`; }
    return `${fmtN(round((km / m) * 60, 1))} км/ч`;
  }
  function setText(t, s, ex) {
    switch (t) {
      case 'w': return `${fmtN(s.w)} кг × ${s.r}`;
      case 'bw': return `${s.r} ${plural(s.r, P_REP)}` + (s.w ? ` · +${fmtN(s.w)} кг` : '');
      case 'h': return fmtSec(s.s);
      case 'c': case 'cn':
        return [`${s.m} мин`, s.km ? `${fmtN(s.km)} км` : '', s.km && s.m ? speed(ex, s.m, s.km) : '', s.hr ? `♥ ${s.hr}` : '']
          .filter(Boolean).join(' · ');
      case 't': return `${s.m} мин · ${LVL[s.lvl || 2]}`;
    }
    return '';
  }
  function setChip(t, s) {
    switch (t) {
      case 'w': return `${fmtN(s.w)}×${s.r}`;
      case 'bw': return s.w ? `${s.r} (+${fmtN(s.w)})` : `${s.r}`;
      case 'h': return fmtSec(s.s);
      case 'c': return s.km ? `${s.m} мин · ${fmtN(s.km)} км` : `${s.m} мин`;
      default: return `${s.m} мин`;
    }
  }

  const FIELDS = {
    w: { label: 'Вес', unit: 'кг', dec: true },
    r: { label: 'Повторы', unit: 'раз' },
    s: { label: 'Время', unit: 'секунд' },
    m: { label: 'Время', unit: 'минут' },
    km: { label: 'Дистанция', unit: 'км', dec: true },
    hr: { label: 'Пульс', unit: 'средний', opt: true },
  };
  const STEP = { w: () => S.cfg.step, r: () => 1, s: () => 5, m: () => 1, km: () => 0.5, hr: () => 5 };
  const TF = { w: ['w', 'r'], bw: ['r', 'w'], h: ['s'], c: ['m', 'km', 'hr'], cn: ['m', 'hr'], t: ['m'] };
  const DEF = { w: 20, r: 10, s: 30, m: 20, km: 3, hr: '' };
  const draft = Object.create(null); // ex → значения полей, пока не записаны

  function valuesFor(ex, t) {
    if (draft[ex]) return draft[ex];
    const it = curItem(ex);
    const prev = it && it.sets[it.sets.length - 1];
    const lf = !prev && lastFor(ex);
    const src = prev || (lf && lf.it.t === t && lf.it.sets[0]) || {};
    const v = {};
    for (const f of TF[t]) v[f] = src[f] != null ? src[f] : t === 'bw' && f === 'w' ? '' : DEF[f];
    if (t === 't') v.lvl = src.lvl || 2;
    return v;
  }

  function field(f, val, t) {
    const sp = FIELDS[f];
    const extra = t === 'bw' && f === 'w';
    const label = extra ? 'Доп. вес' : sp.label;
    const unit = extra ? 'кг, если с весом' : sp.unit;
    const shown = val === '' || val == null ? '' : fmtIn(val);
    return `<div class="field">
      <div class="field-l">${label}<small>${unit}</small></div>
      <div class="stepper">
        <button type="button" data-step="-1" data-f="${f}" aria-label="${label}: меньше">${svg(IC.minus, 22)}</button>
        <input data-f="${f}" inputmode="${sp.dec ? 'decimal' : 'numeric'}" enterkeyhint="done" autocomplete="off"
          value="${esc(shown)}" placeholder="${sp.opt || extra ? '—' : '0'}" aria-label="${label}">
        <button type="button" data-step="1" data-f="${f}" aria-label="${label}: больше">${svg(IC.plus, 22)}</button>
      </div>
    </div>`;
  }

  function stepField(f, dir) {
    const inp = view.querySelector(`input[data-f="${f}"]`);
    if (!inp) return;
    if (inp.type === 'time') { // время отбоя/подъёма — шаг 5 минут, по кругу через полночь
      let m = parseHM(inp.value);
      if (m == null) m = f === 'bed' ? 23 * 60 : 7 * 60;
      inp.value = fmtHM(Math.round(m / 5) * 5 + dir * 5);
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      H.soft();
      return;
    }
    let n = num(inp.value);
    const step = inp.dataset.s ? +inp.dataset.s : STEP[f]();
    if (isNaN(n)) n = inp.dataset.b ? +inp.dataset.b - dir * step : f === 'hr' ? 120 - dir * STEP.hr() : 0;
    let next = Math.max(0, round(n + dir * step, 2));
    if (inp.dataset.s ? !inp.dataset.dec : f !== 'w' && f !== 'km') next = Math.round(next);
    inp.value = fmtIn(next);
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    H.soft();
  }

  // ======================================================== тренировка: запись
  function ensureSession() {
    if (!S.cur) S.cur = { id: uid(), start: Date.now(), last: Date.now(), items: [] };
    return S.cur;
  }

  function addSet(p) {
    const e = exInfo(p.ex);
    if (!e) return;
    const it0 = curItem(p.ex);
    const t = it0 ? it0.t : e.type;
    const v = {};
    for (const f of TF[t]) v[f] = num((view.querySelector(`input[data-f="${f}"]`) || {}).value);
    const set = {};
    if (t === 'w' || t === 'bw') {
      if (!(v.r >= 1)) return warn('Сколько повторов?');
      set.r = Math.round(v.r);
      if (t === 'w') set.w = round(Math.max(0, v.w || 0));
      else if (v.w > 0) set.w = round(v.w);
    } else if (t === 'h') {
      if (!(v.s >= 1)) return warn('Сколько секунд?');
      set.s = Math.round(v.s);
    } else {
      if (!(v.m >= 1)) return warn('Сколько минут?');
      set.m = Math.round(v.m);
      if (t === 'c' && v.km > 0) set.km = round(v.km);
      if ((t === 'c' || t === 'cn') && v.hr > 0) set.hr = Math.round(v.hr);
      if (t === 't') set.lvl = (draft[p.ex] && draft[p.ex].lvl) || 2;
    }

    const pr = isPR(p.ex, t, set);
    if (pr) set.pr = 1;
    const fresh = !S.cur;
    ensureSession();
    let it = curItem(p.ex);
    if (!it) { it = { ex: p.ex, n: e.name, t, p: p.path, sets: [] }; S.cur.items.push(it); }
    it.sets.push(set);
    S.cur.last = Date.now();
    Store.saveCur(S.cur);
    draft[p.ex] = Object.assign({}, v, { lvl: set.lvl });

    if (pr) { H.ok(); toast('Новый рекорд — ' + setText(t, set, p.ex), 'pr'); }
    else { H.tap(); if (fresh) toast('Тренировка началась — время пошло'); }
    if (['w', 'bw', 'h'].includes(t) && S.cfg.rest > 0) startRest(S.cfg.rest);
    redraw();
  }

  function delSet(ex, i) {
    const it = curItem(ex);
    if (!it) return;
    it.sets.splice(i, 1);
    if (!it.sets.length) S.cur.items = S.cur.items.filter(x => x !== it);
    if (!S.cur.items.length) { S.cur = null; stopRest(); }
    else S.cur.last = Date.now();
    Store.saveCur(S.cur);
    H.warn();
    redraw();
  }

  function finishSession(feel, note) {
    const c = S.cur;
    if (!c) return null;
    const items = c.items.filter(i => i.sets.length);
    const now = Date.now();
    const last = c.last || now;
    // забыл нажать «завершить» и вспомнил через час — не растягиваем тренировку до утра
    const end = now - last > 30 * 6e4 ? last + 5 * 6e4 : now;
    const w = { id: c.id, start: c.start, end, items };
    if (feel) w.feel = feel;
    if (note && note.trim()) w.note = note.trim().slice(0, 500);
    S.cur = null;
    Store.saveCur(null);
    stopRest();
    if (!items.length) return null;
    Store.saveWorkout(w);
    S.workouts.push(w);
    S.workouts.sort((a, b) => b.start - a.start);
    return w;
  }

  // ======================================================== таймер отдыха
  let rest = null; // { end, total, done, doneAt }
  try { rest = JSON.parse(localStorage.getItem('ritm:_rest')); } catch (e) { rest = null; }
  if (!rest || numIn(rest.end, TS_MIN, TS_MAX) == null || numIn(rest.total, 1, 3600) == null) rest = null;
  const saveRest = () => { try { localStorage.setItem('ritm:_rest', JSON.stringify(rest)); } catch (e) {} };
  function startRest(sec) { rest = { end: Date.now() + sec * 1000, total: sec }; saveRest(); tick(); }
  function stopRest() { rest = null; saveRest(); tick(); }

  // ======================================================== замер формы и доступ
  // Стартовый замер (fitcheck.js) — вход в Ритм: после первого замера весь Ритм открыт на пробный месяц,
  // дальше — подписка в звёздах Telegram. Бесплатно всегда: замер, результат, программа и ВСЕ свои записи (смотреть,
  // править цели, удалять). По подписке — только новые записи: подходы, сон, еда и вода, привычки и энергия.
  // Кто сколько оплатил, решает бот: он подписывает ключ доступа закрытым ключом (ECDSA P-256, лежит только у бота),
  // здесь — проверка подписи открытым ключом и что ключ выдан этому аккаунту Telegram.
  // Честно: замок в приложении без своего сервера обходится через инструменты разработчика — для подписки это приемлемо.
  const PAY = {
    bot: 'prostoiritmlifebbot',  // бот, который продаёт подписку и выдаёт ключ
    pub: 'BHiF+p6f/8xQL5WqwOWLCKStopp8sUVjUjaWN7oftPhYhpSJxjzEWi8pCG8d3ndnPuWXA6Ou4ax0FK1iM2ISXzQ=',         // открытый ключ бота — bot/data/ritm_pub.txt (сменил ключ — перепиши здесь)
    trialDays: 30, price: 555,   // по умолчанию; настоящие цифры приходят в ключе от бота
    graceDays: 2,                // запас после конца оплаченного: продление приходит не мгновенно
  };
  const FZ_HUE = '#5B9DFF';
  const FIT = window.FIT;

  function cleanFz(r) {
    if (!r || typeof r !== 'object') return null;
    const at = numIn(r.at, TS_MIN, TS_MAX);
    if (at == null) return null;
    const pick = (v, list, d) => (list.includes(v) ? v : d);
    const o = {
      at, sex: r.sex === 'f' ? 'f' : 'm', pv: r.pv === 'knee' ? 'knee' : 'floor',
      place: pick(r.place, ['gym', 'street', 'home'], 'home'),
      goal: pick(r.goal, ['mass', 'lose', 'fit', 'health'], 'fit'),
      per: pick(r.per, [2, 3, 4, 5], 3),
    };
    const N = { age: [10, 100], ht: [100, 250], wt: [25, 350], waist: [40, 250], push: [0, 200], squat: [0, 150], plank: [0, 900], pull: [0, 100], pulse: [30, 220] };
    for (const k of Object.keys(N)) { const v = numIn(r[k], N[k][0], N[k][1]); if (v != null) o[k] = round(v, 1); }
    return o;
  }
  const cleanFzList = a => (Array.isArray(a) ? a : []).slice(-24).map(cleanFz).filter(Boolean).sort((x, y) => x.at - y.at);
  function cleanPay(p) {
    const o = {};
    if (p && typeof p === 'object') {
      if (typeof p.pass === 'string' && p.pass.length < 800 && /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(p.pass)) o.pass = p.pass;
      if (typeof p.inv === 'string' && /^[A-Za-z0-9_-]{8,128}$/.test(p.inv)) o.inv = p.inv;
    }
    return o;
  }

  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const b64url = s => b64(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  let pubKey = null;
  /** Ключ «тело.подпись» → данные { u, t, x, d, p, i, o? } или null. t, x, i — unix-секунды. */
  async function verifyPass(str) {
    const m = typeof str === 'string' && str.length < 800 && /^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(str);
    if (!m) return null;
    let body, d;
    try { body = b64url(m[1]); d = JSON.parse(new TextDecoder().decode(body)); } catch (e) { return null; }
    if (!d || ![d.u, d.t, d.x].every(v => typeof v === 'number')) return null;
    // ключ выдан одному аккаунту Telegram; вне Telegram не действует (кроме localhost — для проверки)
    const me = inTG && tg.initDataUnsafe && tg.initDataUnsafe.user ? tg.initDataUnsafe.user.id : null;
    if (me !== d.u && !(!inTG && location.hostname === 'localhost')) return null;
    const subtle = window.crypto && window.crypto.subtle;
    if (!subtle) return d; // древний WebView без WebCrypto: проверить нечем, адрес кнопки там не подменить
    try {
      if (!pubKey) pubKey = await subtle.importKey('raw', b64(PAY.pub), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      return (await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pubKey, b64url(m[2]), body)) ? d : null;
    } catch (e) { return null; }
  }
  /** Ключ из адреса (кнопка бота, кнопка меню) или сохранённый — берём самый свежий и сохраняем к себе. */
  async function loadPass() {
    const qs = new URLSearchParams(location.search);
    const qp = qs.get('p'), qi = qs.get('i');
    let changed = false;
    if (qi && /^[A-Za-z0-9_-]{8,128}$/.test(qi) && S.pay.inv !== qi) { S.pay.inv = qi; changed = true; }
    let best = null;
    for (const s of [qp, S.pay.pass]) {
      if (!s) continue;
      const d = await verifyPass(s);
      if (d && (!best || (d.i || 0) > (best.d.i || 0))) best = { s, d };
    }
    if (best && S.pay.pass !== best.s) { S.pay.pass = best.s; changed = true; }
    S.pass = best ? best.d : null;
    if (changed) Store.savePay(S.pay);
  }

  const fzFirst = () => S.fz[0] || null;
  const fzLast = () => S.fz[S.fz.length - 1] || null;
  /** Кто сейчас: own — владелец, paid, trial, locked (месяц прошёл), none — замера ещё не было. */
  function access() {
    const P = S.pass, now = Date.now();
    const price = P && P.p ? P.p : PAY.price;
    const days = P && typeof P.d === 'number' ? P.d : PAY.trialDays;
    if (P && P.o) return { st: 'own', price, days };
    const paidEnd = P && P.x ? P.x * 1000 : 0;
    const paidOn = paidEnd && now < paidEnd + PAY.graceDays * DAY;
    if (S.paidNow) return { st: 'paid', until: Math.max(paidEnd, now + 30 * DAY), price, days };
    const f = fzFirst();
    if (!f) return paidOn ? { st: 'paid', until: paidEnd, price, days } : { st: 'none', price, days };
    // месяц — от первого замера; с ключом бота не раньше первого открытия и не позже чем через месяц после него
    // (иначе «стёр данные — замерился заново — ещё месяц» работало бы бесконечно)
    const start = P ? Math.min(Math.max(f.at, P.t * 1000), P.t * 1000 + days * DAY) : f.at;
    const trialEnd = start + days * DAY;
    if (paidOn && paidEnd >= trialEnd) return { st: 'paid', until: paidEnd, price, days };
    if (now < trialEnd) return { st: 'trial', until: trialEnd, left: Math.max(1, Math.ceil((trialEnd - now) / DAY)), price, days };
    if (paidOn) return { st: 'paid', until: paidEnd, price, days };
    return { st: 'locked', was: paidEnd ? 'paid' : 'trial', price, days };
  }
  const isOpen = () => ['own', 'paid', 'trial'].includes(access().st);

  // новые записи — после пробного месяца по подписке. Смотреть, править цели и удалять можно всегда
  const PAID_ACTS = new Set(['add', 'cxsave', 'slbed', 'slnew', 'fdsave', 'fdqadd', 'fdwater', 'fdqsave', 'fdcxsave',
    'rhnow', 'rhtog', 'rhmark', 'rhcksave', 'rhadd', 'rhcxsave']);
  function gated(act, d) {
    if (!PAID_ACTS.has(act) || isOpen()) return false;
    if (act === 'add' && S.cur && S.cur.items.length) return false; // начатую тренировку даём дописать
    if (act === 'fdwater' && +d.d < 0) return false;                // убрать лишний стакан — можно
    H.warn();
    if (access().st === 'none') { toast('Сначала стартовый замер — после него месяц всего Ритма бесплатно'); go('fz'); }
    else go('pay');
    return true;
  }
  function openBot(arg) {
    const u = 'https://t.me/' + PAY.bot + (arg ? '?start=' + arg : '');
    if (inTG && ver('6.1')) tg.openTelegramLink(u);
    else window.open(u, '_blank', 'noopener');
  }

  // программа по последнему замеру
  const fzTypeOf = id => (REG[id] ? REG[id].type : null);
  let fzCache = null;
  function fzProg() {
    const L = fzLast();
    if (!L) return null;
    if (!fzCache || fzCache.at !== L.at) fzCache = { at: L.at, P: FIT.program(L, FIT.score(L), fzTypeOf) };
    return fzCache.P;
  }
  function fzPlan(id) {
    const P = fzProg();
    if (!P) return null;
    for (const d of P.days) for (const [x, plan] of d.ex) if (x === id) return plan;
    return null;
  }
  // какой день программы сегодня: идущая тренировка или следующий после последней по программе (с момента since)
  function progNext(days, since) {
    const all = S.cur && S.cur.items.length ? [S.cur, ...S.workouts] : S.workouts;
    for (const w of all) {
      if (w.start < since) break;
      let best = -1, bn = 0;
      days.forEach((d, i) => {
        const n = d.ex.filter(([x]) => w.items.some(it => it.ex === x && it.sets.length)).length;
        if (n > bn) { bn = n; best = i; }
      });
      if (best >= 0) return w === S.cur ? best : (best + 1) % days.length;
    }
    return 0;
  }

  // мастер замера
  const FZ_STEPS = ['body', 'plan', 'push', 'squat', 'plank', 'pull', 'pulse'];
  function fzNew() {
    const L = fzLast(), F = S.fcfg;
    const v = L ? { sex: L.sex, age: L.age, ht: L.ht, wt: L.wt, waist: L.waist, place: L.place, per: L.per, goal: L.goal, pv: L.pv }
      : F.set ? { sex: F.sex, age: F.age, ht: F.ht, wt: F.wt, per: 3, pv: 'floor' } : { sex: 'm', per: 3, pv: 'floor' };
    return { step: 0, v };
  }
  function fzField(f, label, unit, val, step, base, dec) {
    const shown = val === '' || val == null ? '' : fmtIn(val);
    return `<div class="field">
      <div class="field-l">${label}<small>${unit}</small></div>
      <div class="stepper">
        <button type="button" data-step="-1" data-f="fz_${f}" aria-label="${label}: меньше">${svg(IC.minus, 22)}</button>
        <input data-f="fz_${f}" data-s="${step}" data-b="${base}"${dec ? ' data-dec="1"' : ''} inputmode="${dec ? 'decimal' : 'numeric'}"
          enterkeyhint="done" autocomplete="off" value="${esc(shown)}" placeholder="—" aria-label="${label}">
        <button type="button" data-step="1" data-f="fz_${f}" aria-label="${label}: больше">${svg(IC.plus, 22)}</button>
      </div>
    </div>`;
  }
  const fzOpt = (k, v, t, sub, on) => `<button class="row fzopt" data-act="fzset" data-k="${k}" data-v="${v}" aria-pressed="${on}">
      <div class="row-main"><div class="row-t">${t}</div><div class="row-s">${sub}</div></div><span class="fzradio${on ? ' on' : ''}"></span></button>`;

  // таймеры замера: минута приседаний, секундомер планки, 30 секунд пульса
  let fzT = null, fzDone = null;
  function fzClock(id, val) {
    const T = FIT.TEST[id], run = fzT && fzT.id === id, done = !run && fzDone === id;
    const init = T.kind === 'watch' ? fmtClock(done && val > 0 ? val : 0) : fmtClock(T.kind === 'pulse' ? 30 : T.sec);
    const lab = !done ? '' : T.kind === 'watch' ? 'Записал — поправь ниже, если нужно'
      : T.kind === 'pulse' ? 'Время! Впиши, сколько ударов насчитал' : 'Время! Впиши, сколько успел';
    const btn = run
      ? `<button class="btn${T.kind === 'watch' ? '' : ' ghost'}" data-act="fzstop">${T.kind === 'watch' ? 'Стоп' : 'Сбросить'}</button>`
      : `<button class="btn" data-act="fzgo">${fzDone === id ? 'Ещё раз' : 'Старт'}</button>`;
    return `<section class="card fzclockc"><div class="fzclock" id="fzClock">${init}</div><div class="fzclock-l" id="fzClockL">${lab}</div>${btn}</section>`;
  }
  function fzTick(now) {
    if (!fzT) return;
    const el = $('#fzClock'), lab = $('#fzClockL'), cur = top();
    if (!el || !cur || cur.name !== 'fzq' || FZ_STEPS[cur.p.step] !== fzT.id) { fzT = null; return; }
    if (now < fzT.at) {
      el.textContent = String(Math.ceil((fzT.at - now) / 1000));
      lab.textContent = fzT.kind === 'watch' ? 'Встань в планку…' : 'Приготовься…';
      return;
    }
    if (!fzT.go) { fzT.go = 1; H.tap(); }
    const t = now - fzT.at;
    if (fzT.dur) {
      const left = fzT.dur - t;
      if (left <= 0) { const id = fzT.id; fzT = null; fzDone = id; H.ok(); buzz(); redraw(); const i = $('input[data-f^="fz_"]'); if (i) i.focus(); return; }
      el.textContent = fmtClock(Math.ceil(left / 1000));
      lab.textContent = fzT.kind === 'pulse' ? 'Считай удары' : 'Приседай и считай';
    } else {
      el.textContent = fmtClock(t / 1000);
      lab.textContent = 'Держи';
    }
  }
  const FZ_LIM = { age: [10, 100, 'Возраст — от 10 до 100'], ht: [100, 250, 'Рост — от 100 до 250 см'], wt: [25, 350, 'Вес — от 25 до 350 кг'] };
  function fzSave(p) {
    const v = p.v, n = x => num(x);
    const rec = cleanFz({
      at: Date.now(), sex: v.sex, pv: v.pv, place: v.place, goal: v.goal, per: v.per,
      age: n(v.age), ht: n(v.ht), wt: n(v.wt), waist: n(v.waist),
      push: n(v.push), squat: n(v.squat), plank: n(v.plank), pull: n(v.pull), pulse: n(v.pulse),
    });
    if (!rec) return warn('Не получилось сохранить — проверь цифры');
    S.fz = cleanFzList([...S.fz, rec]);
    Store.saveFz(S.fz);
    fzT = null; fzDone = null;
    H.ok();
    const first = S.fz.length === 1;
    reset([HOME(), { name: 'fzres', p: { id: String(S.fz.length - 1), fresh: 1 } }]);
    toast(first ? 'Замер записан — весь Ритм открыт' : 'Замер записан — программа пересчитана');
  }

  // главная: пробный месяц / замок / вход через замер
  function accCard() {
    const A = access(), st = hueVars(FZ_HUE);
    if (A.st === 'none') return `<button class="sec-main fzmain" data-act="go" data-to="fz" style="${st}">
        <div class="sec-head">
          <span class="ico">${svg(IC.ruler, 24)}</span>
          <div class="row-main"><div class="sec-title">Стартовый замер</div><div class="sec-sub">10 минут — твой уровень, программа под тебя и месяц всего Ритма бесплатно</div></div>
          <span class="chev">${svg(IC.chevron, 20)}</span>
        </div>
      </button>`;
    if (A.st === 'locked') return `<section class="card acc-lock" style="${st}">
        <div class="fzcat">${svg(IC.lock, 15)} Бесплатный месяц закончился</div>
        <p>Замер, программа и все твои записи остаются с тобой. Чтобы записывать новое — подписка.</p>
        <button class="btn" data-act="pay">Продолжить за ${A.price} ⭐ в месяц</button>
      </section>`;
    if (A.st === 'trial') return `<button class="acc-strip${A.left <= 3 ? ' warn' : ''}" data-act="pay" style="${st}">
        <span>Бесплатный месяц · ещё ${A.left} ${plural(A.left, ['день', 'дня', 'дней'])}</span><b>${A.left <= 3 ? 'Продлить' : 'Подписка'} ›</b></button>`;
    if (A.st === 'paid' && !fzFirst()) return `<button class="sec-main fzmain" data-act="go" data-to="fz" style="${st}">
        <div class="sec-head">
          <span class="ico">${svg(IC.ruler, 24)}</span>
          <div class="row-main"><div class="sec-title">Стартовый замер</div><div class="sec-sub">Подписка до ${dateGen(A.until)}. Осталось 10 минут замера — по нему уровень и программа под тебя</div></div>
          <span class="chev">${svg(IC.chevron, 20)}</span>
        </div>
      </button>`;
    return '';
  }
  // Вход для нового человека: главная кнопка — подписка, в углу маленькая «Попробовать бесплатно» → замер → месяц бесплатно.
  // Новый = ни замера, ни оплаты, ни одной записи (у кого записи уже есть — обычная главная, их видно всегда).
  const isNew = () => access().st === 'none' && !S.fz.length && !S.cur && !S.slcur
    && !S.workouts.length && !S.nights.length && !Object.keys(S.fmon).length && !Object.keys(S.rmon).length;
  const SEC_NOTE = { train: 'Подходы, таймер отдыха, рекорды', sleep: 'Отбой, подъём и что мешает спать',
    food: 'Приёмы пищи, вода, КБЖУ', rhythm: 'Режим, привычки, энергия' };
  function introHome() {
    const A = access();
    return `<div class="corner"><button class="tryfree" data-act="go" data-to="fz" style="${hueVars(FZ_HUE)}">Попробовать бесплатно</button></div>
      <header class="hero intro"><div class="date">Ритм</div><h1>Тренировки, сон, питание и режим дня — в одном месте</h1>
        <p class="intro-p">Начинаешь с замера формы на 10 минут — по нему уровень и программа под тебя. Дальше каждый день: записал — и видно, что меняется.</p></header>
      <section class="list">${SECTIONS.map(s => `<div class="row" style="${hueVars(s.hue)}">
        <span class="ico sm">${svg(IC[s.icon], 20)}</span>
        <div class="row-main"><div class="row-t">${s.title}</div><div class="row-s">${SEC_NOTE[s.id] || s.note || ''}</div></div></div>`).join('')}</section>
      <button class="btn intro-btn" data-act="buy">${inTG ? `Оформить за ${A.price} ⭐ в месяц` : 'Оформить в Telegram'}</button>
      <p class="hint">Звёзды Telegram, раз в 30 дней. Отменить можно в любой момент в настройках Telegram, в разделе со звёздами.</p>`;
  }

  function fzRow() {
    const L = fzLast();
    if (!L) return '';
    const sc = FIT.score(L), due = Date.now() >= L.at + FIT.NEXT_DAYS * DAY;
    return `<section class="list fzrowl" style="${hueVars(FZ_HUE)}"><button class="row" data-act="go" data-to="fz">
        <span class="ico sm">${svg(IC.ruler, 20)}</span>
        <div class="row-main"><div class="row-t">Замер формы: ${FIT.LV_S[sc.overall]}</div><div class="row-s">${due ? 'Прошло 4 недели — пора повторить и сравнить' : `Программа «${esc(fzProg().t)}» · повтор с ${dateGen(L.at + FIT.NEXT_DAYS * DAY)}`}</div></div>
        <span class="chev">${svg(IC.chevron, 18)}</span>
      </button></section>`;
  }
  const lvBar = l => `<div class="fzlv">${[0, 1, 2].map(i => `<i class="${i <= l ? 'on' : ''}"></i>`).join('')}</div>`;
  const perTxt = n => `${n} ${plural(n, ['раз', 'раза', 'раз'])} в неделю`;

  // ======================================================== роутер
  const stack = [];
  const top = () => stack[stack.length - 1];
  const HOME = () => ({ name: 'home', p: {} });
  const TRAIN_HUB = () => ({ name: 'train', p: {} });
  const SLEEP_HUB = () => ({ name: 'sleep', p: {} });
  const FOOD_HUB = () => ({ name: 'food', p: {} });
  const RH_HUB = () => ({ name: 'rhythm', p: {} });
  function backTo(name) { // назад до экрана name (например, после добавления продукта — к приёму пищи)
    if (top()) top().scroll = window.scrollY;
    while (stack.length > 1 && top().name !== name) stack.pop();
    draw('pop');
  }

  function go(name, p = {}) {
    if (top()) top().scroll = window.scrollY;
    stack.push({ name, p });
    draw('push');
  }
  function back() {
    if (stack.length < 2) return;
    stack.pop();
    draw('pop');
  }
  function reset(entries) {
    stack.length = 0;
    stack.push(...entries);
    draw('pop');
  }
  const redraw = () => draw(null);

  function draw(dir) {
    const cur = top();
    const scr = SCREENS[cur.name];
    AUTO = Object.create(null); // авто-отметки привычек считаем заново: данные разделов могли поменяться
    drawDir = dir || null;
    view.style.cssText = hueVars(scr.hue ? scr.hue(cur.p) : SEC_HUE);
    view.innerHTML = scr.render(cur.p);
    MOVES.play(view);
    if (dir) {
      view.classList.remove('in-push', 'in-pop');
      void view.offsetWidth;
      view.classList.add('in-' + dir);
      window.scrollTo(0, dir === 'pop' ? cur.scroll || 0 : 0);
    }
    if (inTG && ver('6.1')) { if (stack.length > 1) tg.BackButton.show(); else tg.BackButton.hide(); }
    dockMode = null;
    tick();
  }

  function head(title, crumbs, right = '') {
    const backBtn = !inTG && stack.length > 1
      ? `<button class="iconbtn" data-act="back" aria-label="Назад">${svg(IC.back, 22)}</button>` : '';
    return `<header class="top">${backBtn}<div class="top-txt">${crumbs ? `<div class="crumbs">${crumbs}</div>` : ''}<h1>${title}</h1></div>${right}</header>`;
  }

  // ======================================================== карта мышц
  let bodySide = 'front', bodyGo = null, drawDir = null;
  const MAP_X = 80, MAP_Y = 2; // фигура 200×420 по центру карты 360×424, по бокам — подписи
  const MAIN_MUS = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'abs', 'quads', 'hams', 'glutes', 'calves'];

  // нагрузка за 7 дней: подходы на мышцу и насколько свежая (3 — сегодня, 2 — 1–3 дня, 1 — 4–6 дней)
  function bodyLoad() {
    const today = startOfDay(Date.now()), from = today - 6 * 864e5;
    const sets = Object.create(null), last = Object.create(null), lvl = Object.create(null);
    const all = S.cur && S.cur.items.length ? [S.cur, ...S.workouts] : S.workouts;
    for (const w of all) {
      if (w.start < from) continue;
      for (const it of w.items) {
        if (!it.sets.length) continue;
        for (const m of musOf(it.p)) {
          sets[m] = (sets[m] || 0) + it.sets.length;
          if (!last[m] || w.start > last[m]) last[m] = w.start;
        }
      }
    }
    for (const m in last) {
      const days = Math.round((today - startOfDay(last[m])) / 864e5);
      lvl[m] = days === 0 ? 3 : days <= 3 ? 2 : 1;
    }
    return { sets, lvl, any: Object.keys(last).length > 0 };
  }

  function bodyLabels(view, L) {
    return BODY[view].labels.map(([m, side, ly, ax, ay, txt], i) => {
      const l = side === 'l', x = ax + MAP_X, y = ay + MAP_Y;
      const tx = l ? 100 : 260, lx = l ? 105 : 255, n = L.sets[m] || 0, lv = L.lvl[m] || 0;
      const anchor = `text-anchor="${l ? 'end' : 'start'}"`;
      return `<g class="bm-lab${lv ? ' l' + lv : ''}" data-act="bmus" data-m="${m}" role="button" aria-label="${esc(BODY.names[m])}" style="--i:${i}">
        <rect class="bm-hit" x="${l ? 0 : 250}" y="${ly - 16}" width="110" height="${n ? 34 : 26}" rx="8"/>
        <path class="bm-ln" d="M${lx} ${ly - 4}L${x} ${y}" pathLength="1"/>
        <circle class="bm-dot" cx="${x}" cy="${y}" r="2.6"/>
        <text x="${tx}" y="${ly}" ${anchor}>${esc(txt || BODY.names[m])}</text>
        ${n ? `<text class="bm-n" x="${tx}" y="${ly + 14}" ${anchor}>${n} ${plural(n, P_SET)}</text>` : ''}
      </g>`;
    }).join('');
  }

  function bodyMap() {
    const L = bodyLoad();
    const face = v => `<svg class="bface ${v === 'front' ? 'f' : 'b'}" viewBox="0 0 360 424" aria-label="Карта мышц ${v === 'front' ? 'спереди' : 'сзади'}">
      <g transform="translate(${MAP_X} ${MAP_Y})">${BODY.figure(v, { act: true, lvl: L.lvl })}</g>${bodyLabels(v, L)}</svg>`;
    let foot;
    if (L.any) {
      const idle = MAIN_MUS.filter(m => !L.sets[m]).map(m => BODY.names[m].toLowerCase());
      foot = `<div class="bm-legend"><span><i class="l3"></i>сегодня</span><span><i class="l2"></i>1–3 дня назад</span><span><i class="l1"></i>4–6 дней</span></div>
        <div class="bm-note">${idle.length ? `Неделю не грузил: <b>${idle.join(', ')}</b>` : 'За неделю прошёл все основные группы 💪'}</div>`;
    } else {
      foot = `<div class="bm-note">Нажми на мышцу — откроются упражнения на неё. Что грузил за неделю, подсветится здесь же.</div>`;
    }
    return `<section class="bmap${drawDir ? ' enter' : ''}">
      <div class="seg bside">${['front', 'back'].map(v => `<button class="${bodySide === v ? 'on' : ''}" data-act="bside" data-v="${v}">${v === 'front' ? 'Спереди' : 'Сзади'}</button>`).join('')}</div>
      <div class="bflip${bodySide === 'back' ? ' back' : ''}"><div class="bflip-in">${face('front')}${face('back')}</div></div>
      ${foot}
    </section>`;
  }

  // мини-значок: кусок фигуры, нужные мышцы подсвечены
  function bodyMini(ms) {
    const c = ms.length ? BODY.crop[ms[0]] : null;
    if (!c) return '';
    return `<span class="bmini" aria-hidden="true"><svg viewBox="${c[1]} ${c[2]} ${c[3]} ${c[3]}">${BODY.figure(c[0], { on: ms })}</svg></span>`;
  }

  // ======================================================== общие куски
  function weekStrip(mini) {
    const mon = weekStart();
    const byDay = {};
    const all = S.cur && S.cur.items.length ? [S.cur, ...S.workouts] : S.workouts;
    for (const w of all) { const k = startOfDay(w.start); if (!byDay[k]) byDay[k] = w; }
    const now = Date.now();
    let cells = '';
    for (let i = 0; i < 7; i++) {
      const d = new Date(mon); d.setDate(d.getDate() + i);
      const k = d.getTime();
      const w = byDay[k];
      const cls = (w ? ' on' : '') + (sameDay(k, now) ? ' today' : '') + (k > now ? ' future' : '');
      const st = w && w.items[0] ? ` style="${hueVars(hueOf(w.items[0].p))}"` : '';
      cells += `<div class="wd${cls}"${st}><span>${WD_SHORT[i]}</span><i>${d.getDate()}</i></div>`;
    }
    return `<div class="week${mini ? ' mini' : ''}">${cells}</div>`;
  }
  const weekCount = () => { const mon = weekStart(); return S.workouts.filter(w => w.start >= mon).length; };

  function groupsOf(w) {
    const t = [...new Set(w.items.map(i => (NODE[i.p] ? NODE[i.p].title : i.n)))];
    return t.length > 3 ? t.slice(0, 3).join(', ') + '…' : t.join(', ');
  }
  function wRow(w) {
    const st = stats(w), d = new Date(w.start);
    const kinds = [...new Set(w.items.map(i => i.p.split('/')[0]))].map(id => KIND[id]).filter(Boolean);
    const parts = [fmtDur(st.dur), `${st.ex} упр`];
    if (st.sets) parts.push(`${st.sets} подх`);
    if (st.ton) parts.push(`${fmtN(st.ton)} кг`);
    if (st.km) parts.push(`${fmtN(st.km)} км`);
    return `<button class="row" data-act="go" data-to="workout" data-id="${esc(w.id)}">
      <span class="rdate"><b>${d.getDate()}</b><span>${MON[d.getMonth()]}</span></span>
      <div class="row-main">
        <div class="row-t">${kinds.map(k => `<i class="kdot" style="background:${k.hue}"></i>`).join('')}${esc(groupsOf(w) || 'Тренировка')}</div>
        <div class="row-s">${parts.join(' · ')}${w.feel ? ' · ' + FEEL[w.feel - 1].e : ''}</div>
      </div>
      <span class="chev">${svg(IC.chevron, 18)}</span>
    </button>`;
  }
  function itemRow(it) {
    return `<button class="row" data-act="go" data-to="ex" data-ex="${esc(it.ex)}" data-path="${esc(it.p)}" style="${hueVars(hueOf(it.p))}">
      <span class="kbar"></span>
      <div class="row-main"><div class="row-t">${esc(it.n)}</div><div class="row-s">${esc(it.sets.map(s => setChip(it.t, s)).join(' · '))}</div></div>
      <span class="chev">${svg(IC.chevron, 18)}</span>
    </button>`;
  }
  function statsGrid(st, live) {
    const cells = [];
    if (!live) {
      const m = Math.max(1, Math.round(st.dur / 6e4));
      cells.push(m < 60 ? [m, plural(m, ['минута', 'минуты', 'минут'])] : [`${Math.floor(m / 60)}:${pad(m % 60)}`, 'часы : минуты']);
    }
    cells.push([st.ex, plural(st.ex, P_EX)]);
    if (st.sets) cells.push([st.sets, plural(st.sets, P_SET)]);
    if (st.ton) cells.push([fmtN(st.ton), 'кг тоннаж']);
    if (st.km) cells.push([fmtN(st.km), 'км']);
    else if (st.min) cells.push([st.min, 'мин активности']);
    return cellsGrid(cells);
  }
  function cellsGrid(cells) {
    const cols = cells.length === 4 ? 2 : Math.min(cells.length, 3);
    return `<div class="stats" style="grid-template-columns:repeat(${cols},1fr)">${cells.map(([v, l]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('')}</div>`;
  }
  const FEEL = [{ e: '😮‍💨', t: 'Тяжело' }, { e: '🙂', t: 'Нормально' }, { e: '🔥', t: 'Огонь' }];

  // ---------- сон: полоска 7 дней на главной, график «окно сна», строки
  function sleepStrip() {
    const now = Date.now();
    return `<div class="week mini sl">${lastDays(7).map(day => {
      const n = nightOf(day);
      const cls = (n ? (goalMet(n) ? ' on' : ' part') : '') + (sameDay(day, now) ? ' today' : '');
      return `<div class="wd${cls}"><span>${wdShort(day)}</span><i>${n ? fmtHrs(slDur(n)) : '–'}</i></div>`;
    }).join('')}</div>`;
  }

  // Окно сна: столбик от отбоя до подъёма, время идёт сверху вниз. Видно сразу и длительность, и режим.
  function sleepChart() {
    const days = lastDays(7), now = Date.now();
    const cols = days.map(day => {
      const n = nightOf(day);
      if (!n) return { day };
      const base = atMin(day, 18 * 60, -1); // 18:00 накануне
      return { day, n, a: (n.bed - base) / 6e4, b: (n.wake - base) / 6e4 };
    });
    const has7 = cols.filter(c => c.n);
    let lo = Math.min(240, ...has7.map(c => c.a));  // шкала не уже 22:00…
    let hi = Math.max(840, ...has7.map(c => c.b));  // …08:00, дальше — по данным
    lo = Math.max(0, Math.floor(lo / 60) * 60);
    hi = Math.min(1260, Math.ceil(hi / 60) * 60);
    const span = hi - lo;
    const stepH = span > 840 ? 180 : 120;
    const pct = v => Math.max(0, Math.min(100, ((v - lo) / span) * 100));
    let lines = '', labels = '';
    for (let t = Math.ceil(lo / stepH) * stepH; t <= hi; t += stepH) {
      lines += `<i style="top:${pct(t)}%"></i>`;
      labels += `<span style="top:${pct(t)}%">${fmtHM(1080 + t)}</span>`;
    }
    const body = cols.map(c => {
      const today = sameDay(c.day, now) ? ' today' : '';
      const d = `<span class="slc-d">${wdShort(c.day)}</span>`;
      if (!c.n) return `<div class="slc-col${today}"><div class="slc-track"></div><span class="slc-v none">—</span>${d}</div>`;
      const top = pct(c.a), h = Math.max(2, pct(c.b) - top);
      const tip = `${cap(wdShort(c.day))}, ${new Date(c.day).getDate()} ${MON[new Date(c.day).getMonth()]}: ${fmtTime(c.n.bed)}–${fmtTime(c.n.wake)}, ${fmtDur(slDur(c.n))}`;
      return `<button class="slc-col${today}" data-act="go" data-to="night" data-id="${esc(c.n.id)}" title="${esc(tip)}" aria-label="${esc(tip)}">
        <div class="slc-track"><i class="slc-bar${goalMet(c.n) ? '' : ' low'}" style="top:${top}%;height:${h}%"></i></div>
        <span class="slc-v">${fmtHrs(slDur(c.n))}</span>${d}
      </button>`;
    }).join('');
    return `<section class="slchart">
      <div class="slc-plot"><div class="slc-axis">${labels}</div><div class="slc-grid">${lines}</div><div class="slc-cols">${body}</div></div>
      <div class="slc-legend"><span><i></i>цель ${goalLabel(slGoal())}</span><span><i class="low"></i>меньше цели</span></div>
    </section>`;
  }

  const qOf = n => (n.q ? SLEEP.quality[n.q - 1] : null);
  function nTitle(n) {
    const d = new Date(n.wake);
    return n.nap ? `Дневной сон, ${d.getDate()} ${MON_GEN[d.getMonth()]}` : `Ночь на ${d.getDate()} ${MON_GEN[d.getMonth()]}`;
  }
  function nRow(n) {
    const d = new Date(n.wake), q = qOf(n);
    const tags = (n.tags || []).map(t => STAG[t].e).join('');
    return `<button class="row" data-act="go" data-to="night" data-id="${esc(n.id)}">
      <span class="rdate"><b>${d.getDate()}</b><span>${MON[d.getMonth()]}</span></span>
      <div class="row-main">
        <div class="row-t">${n.nap ? 'Днём · ' : ''}${fmtDur(slDur(n))}${q ? ' ' + q.e : ''}</div>
        <div class="row-s">${fmtTime(n.bed)} → ${fmtTime(n.wake)}${tags ? ' · ' + tags : ''}</div>
      </div>
      <span class="chev">${svg(IC.chevron, 18)}</span>
    </button>`;
  }
  function lastNightCard(n) {
    const q = qOf(n), diff = slDur(n) - goalMs();
    const ok = goalMet(n);
    const label = sameDay(n.wake, Date.now()) ? 'Прошлая ночь' : 'Последний сон';
    return `<button class="card slast" data-act="go" data-to="night" data-id="${esc(n.id)}">
      <div class="last-h"><span>${label}</span><b>${fmtDay(n.wake)}</b></div>
      <div class="slast-main"><b>${fmtDur(slDur(n))}</b>${q ? `<span>${q.e} ${q.t}</span>` : ''}</div>
      <div class="slast-s">${fmtTime(n.bed)} → ${fmtTime(n.wake)} · ${ok ? `цель ${goalLabel(slGoal())} есть` : `до цели −${fmtDur(-diff)}`}</div>
      <div class="goalbar"><i style="width:${Math.min(100, (slDur(n) / goalMs()) * 100)}%"></i></div>
    </button>`;
  }

  // ---------- сон: форма записи (состояние формы живёт в p экрана)
  function dayLabel(day) {
    const d = new Date(day);
    const tail = `${d.getDate()} ${MON[d.getMonth()]}`;
    if (sameDay(day, Date.now())) return `сегодня, ${tail}`;
    if (sameDay(day, Date.now() - DAY)) return `вчера, ${tail}`;
    return `${wdShort(day)}, ${tail}`;
  }
  function slWindow(p) {
    const bm = parseHM(p.bed), wm = parseHM(p.wake);
    if (bm == null || wm == null) return null;
    const wake = atMin(p.day, wm);
    let bed = atMin(p.day, bm);
    if (bed >= wake) bed = atMin(p.day, bm, -1); // лёг до полуночи — значит накануне
    return { bed, wake };
  }
  function durText(p) {
    const w = slWindow(p);
    if (!w) return '<span>Укажи отбой и подъём</span>';
    const future = w.wake > Date.now() + 5 * 6e4;
    return `<span>${future ? 'Подъём ещё не наступил' : 'Спал'}</span><b>${fmtDur(w.wake - w.bed)}</b>`;
  }
  function timeField(f, label, val) {
    return `<div class="field">
      <div class="field-l">${label}</div>
      <div class="stepper">
        <button type="button" data-step="-1" data-f="${f}" aria-label="${label}: на 5 минут раньше">${svg(IC.minus, 22)}</button>
        <input type="time" data-f="${f}" value="${esc(val)}" aria-label="${label}">
        <button type="button" data-step="1" data-f="${f}" aria-label="${label}: на 5 минут позже">${svg(IC.plus, 22)}</button>
      </div>
    </div>`;
  }
  function grab(p) { // перед перерисовкой забираем то, что введено руками
    const b = view.querySelector('input[data-f="bed"]'), w = view.querySelector('input[data-f="wake"]'), nt = $('#slNote');
    if (b) p.bed = b.value;
    if (w) p.wake = w.value;
    if (nt) p.note = nt.value;
  }
  function recNew() {
    const now = Date.now();
    const st = slStats(S.nights.filter(n => !n.nap).slice(0, 14));
    const bed = st ? Math.round(st.bed / 5) * 5 : 23 * 60;
    let wake = st ? Math.round(st.wake / 5) * 5 % 1440 : 7 * 60;
    const day = startOfDay(now);
    if (atMin(day, wake) > now) wake = Math.floor(minOf(now) / 5) * 5;
    return { day, bed: fmtHM(bed), wake: fmtHM(wake), tags: [], aw: null };
  }
  function recLive() {
    const c = S.slcur, now = Date.now();
    const stale = now - c.bed > 16 * 3600e3; // забыл нажать «Проснулся»
    const wake = stale ? Math.min(now, c.bed + goalMs()) : now;
    const bh = new Date(c.bed).getHours();
    const nap = wake - c.bed < 4 * 3600e3 && bh >= 9 && bh < 20 ? 1 : 0;
    return { live: 1, day: startOfDay(wake), bed: fmtTime(c.bed), wake: fmtTime(wake), nap, tags: [], aw: null };
  }
  function recFrom(n) {
    return {
      id: n.id, day: startOfDay(n.wake), bed: fmtTime(n.bed), wake: fmtTime(n.wake), nap: n.nap || 0,
      q: n.q || 0, lat: n.lat || 0, aw: n.aw != null ? n.aw : null, tags: (n.tags || []).slice(), note: n.note || '',
    };
  }
  function persistMonths(keys) {
    for (const k of new Set(keys)) Store.saveNights(k, S.nights.filter(n => mKey(n.wake) === k));
  }
  function dataCard() {
    return `<div class="h2"><span>Данные</span></div>
      <section class="card">
        <div class="row-t">${Store.cloud ? 'Облако Telegram' : 'Только этот браузер'}</div>
        <div class="hint" style="margin:4px 0 0">${Store.cloud
          ? 'Тренировки, сон, питание и ритм дня привязаны к твоему аккаунту и видны с телефона и компьютера.'
          : 'Открой приложение через бота в Telegram — тогда данные будут в облаке и не потеряются.'}</div>
        <button class="btn ghost" data-act="export">Скопировать все данные</button>
      </section>`;
  }

  // ---------- питание: куски экранов
  function numField(f, label, unit, val, step, dec, opt) {
    const shown = val === '' || val == null || (typeof val === 'number' && isNaN(val)) ? '' : fmtIn(val);
    return `<div class="field">
      <div class="field-l">${label}<small>${unit}</small></div>
      <div class="stepper">
        <button type="button" data-step="-1" data-f="${f}" aria-label="${label}: меньше">${svg(IC.minus, 22)}</button>
        <input data-f="${f}" data-s="${step}"${dec ? ' data-dec="1"' : ''} inputmode="${dec ? 'decimal' : 'numeric'}" enterkeyhint="done" autocomplete="off"
          value="${esc(shown)}" placeholder="${opt ? '—' : '0'}" aria-label="${label}">
        <button type="button" data-step="1" data-f="${f}" aria-label="${label}: больше">${svg(IC.plus, 22)}</button>
      </div>
    </div>`;
  }
  const mealSeg = cur => `<div class="seg">${FOOD.meals.map(m => `<button class="${cur === m.id ? 'on' : ''}" data-act="fdmeal" data-v="${m.id}">${m.t}</button>`).join('')}</div>`;
  const per100 = P => `${P.k} ккал · Б ${fmtG1(P.p)} · Ж ${fmtG1(P.fa)} · У ${fmtG1(P.c)}`;
  function prodRow(P, sub, plusG) {
    return `<div class="row prod">
      <button class="rowbtn" data-act="fdgo" data-to="fdprod" data-id="${esc(P.id)}">
        <div class="row-t">${esc(P.n)}</div><div class="row-s">${esc(sub)}</div>
      </button>
      ${plusG ? `<button class="qadd" data-act="fdqadd" data-id="${esc(P.id)}" data-g="${plusG}" aria-label="Добавить ${plusG} ${unitG(P)}">${svg(IC.plus, 20)}</button>` : ''}
    </div>`;
  }
  function portionHtml(P, g) {
    if (!(g > 0)) return `<span>Укажи, сколько ${P.ml ? 'мл' : 'грамм'}</span>`;
    const f = g / 100;
    return `<b>${fmtK(P.k * f)} ккал</b><span>Б ${fmtG1(P.p * f)} · Ж ${fmtG1(P.fa * f)} · У ${fmtG1(P.c * f)}</span>`;
  }
  function calcHtml(p) {
    const r = calcGoals(p);
    if (!r) return '<span class="hint" style="margin:0">Заполни возраст, рост и вес</span>';
    return `<div class="calc-k"><b>${fmtK(r.kcal)}</b> ккал в день</div><div class="row-s">Белки ${r.p} г · Жиры ${r.fa} г · Углеводы ${r.c} г</div>`;
  }
  const quickRows = () => `<section class="list" style="margin-top:12px">
    <button class="row add" data-act="fdgo" data-to="fdquick">
      <span class="ico sm">${svg(IC.plus, 18)}</span>
      <div class="row-main"><div class="row-t">Записать по калориям</div><div class="row-s">Поел в кафе — знаешь только ккал</div></div>
    </button>
    <button class="row add" data-act="fdgo" data-to="fdcx">
      <span class="ico sm">${svg(IC.plus, 18)}</span>
      <div class="row-main"><div class="row-t">Свой продукт</div><div class="row-s">КБЖУ с этикетки — запомню</div></div>
    </button>
  </section>`;
  function addBody(p) { // тело экрана «добавить»: результаты поиска или недавние + категории
    const q = String(p.q || '').trim();
    if (q) {
      const res = searchFoods(q);
      return (res.length
        ? `<section class="list" style="margin-top:12px">${res.map(P => prodRow(P, per100(P) + (P.ml ? ' / 100 мл' : ''), 0)).join('')}</section>`
        : `<div class="empty" style="margin-top:12px">Не нашёл «${esc(q)}».<br>Добавь свой продукт или запиши по калориям.</div>`) + quickRows();
    }
    let h = '';
    const r = dayRec(p.day);
    const its = r ? r.i.map((it, i) => ({ it, i })).filter(x => x.it.m === p.m) : [];
    if (its.length) {
      const s = sumNut(its.map(x => x.it));
      h += `<div class="h2"><span>Уже в приёме</span><span class="h2-r">${fmtK(s.k)} ккал</span></div>
        <section class="list">${its.map(({ it, i }) => itemRow(it, i)).join('')}</section>
        <button class="btn" data-act="fddone">${svg(IC.check, 20)} Готово</button>`;
    }
    const rec = recentFoods();
    if (rec.length) {
      h += `<div class="h2"><span>Недавние</span></div><section class="list">${rec.map(x => {
        const P = REGF[x.id];
        return prodRow(P, `${x.g} ${unitG(P)} · ${fmtK((P.k * x.g) / 100)} ккал`, x.g);
      }).join('')}</section>`;
    }
    h += `<div class="h2"><span>Продукты</span></div><section class="list">${FOOD.cats.map(c => `
      <button class="row" data-act="fdgo" data-to="fdcat" data-cat="${c.id}">
        <span class="meal-e">${c.e}</span>
        <div class="row-main"><div class="row-t">${c.title}</div><div class="row-s">${esc(c.sub)}</div></div>
        <span class="chev">${svg(IC.chevron, 18)}</span>
      </button>`).join('')}</section>`;
    return h + quickRows();
  }
  function itemRow(it, i) {
    const P = it.id ? REGF[it.id] : null;
    return `<button class="row fitem" data-act="fdgo" data-to="${it.id ? 'fdprod' : 'fdquick'}" data-id="${esc(it.id || '')}" data-i="${i}" data-m="${it.m}">
      <div class="row-main"><div class="row-t">${esc(itName(it))}</div><div class="row-s">${it.id ? `${it.g} ${P ? unitG(P) : 'г'}` : 'по калориям'}</div></div>
      <span class="fk">${fmtK(nut(it).k)}</span>
    </button>`;
  }
  function foodStrip() {
    const now = Date.now(), g = FG().kcal;
    return `<div class="week mini sl">${lastDays(7).map(day => {
      const r = dayRec(day), s = r && r.i.length ? sumNut(r.i) : null;
      const cls = (s ? (Math.abs(s.k - g) <= g * 0.1 ? ' on' : ' part') : '') + (sameDay(day, now) ? ' today' : '');
      return `<div class="wd${cls}"><span>${wdShort(day)}</span><i>${s ? Math.round(s.k) : '–'}</i></div>`;
    }).join('')}</div>`;
  }
  // калории за 7 дней: столбик от нуля, пунктир — цель
  function foodChart(sel) {
    const now = Date.now(), g = FG().kcal, TH = 140;
    const data = lastDays(7).map(day => { const r = dayRec(day); return { day, s: r && r.i.length ? sumNut(r.i) : null }; });
    const max = Math.max(g * 1.3, ...data.map(d => (d.s ? d.s.k : 0)));
    const cols = data.map(d => {
      const cls = (sameDay(d.day, sel) ? ' sel' : '') + (sameDay(d.day, now) ? ' today' : '');
      const dt = new Date(d.day);
      const tip = `${cap(wdShort(d.day))}, ${dt.getDate()} ${MON[dt.getMonth()]}: ${d.s ? fmtK(d.s.k) + ' ккал' : 'нет записей'}`;
      return `<button class="fdc-col${cls}" data-act="fdpick" data-day="${d.day}" title="${esc(tip)}" aria-label="${esc(tip)}">
        <div class="fdc-track">${d.s ? `<i class="fdc-bar" style="height:${Math.max(2, (d.s.k / max) * 100)}%"></i>` : ''}</div>
        <span class="slc-v${d.s ? '' : ' none'}">${d.s ? Math.round(d.s.k) : '—'}</span><span class="slc-d">${wdShort(d.day)}</span>
      </button>`;
    }).join('');
    return `<section class="fdchart">
      <div class="fdc-plot"><i class="fdc-goal" style="top:${Math.round(TH * (1 - g / max))}px"></i><div class="fdc-cols">${cols}</div></div>
      <div class="slc-legend"><span><i class="dash"></i>цель ${fmtK(g)} ккал</span></div>
    </section>`;
  }
  // ---------- ритм дня: куски экранов
  function enCard() { // отметка энергии и настроения в одно касание
    const now = Date.now(), r = rhDay(now), m = minOf(now);
    const last = r && r.e.length ? r.e[r.e.length - 1] : null;
    const open = last && m - last[0] >= 0 && m - last[0] <= 20 ? last : null; // 20 минут — это одна отметка
    const row = (list, k, cur) => `<div class="feel q5">${list.map((x, i) => `<button class="${cur === i + 1 ? 'on' : ''}" data-act="rhnow" data-k="${k}" data-v="${i + 1}" aria-pressed="${cur === i + 1}"><span class="e">${x.e}</span>${x.t}</button>`).join('')}</div>`;
    let s;
    if (open) s = `Записал в <b>${fmtHM(open[0])}</b> — можно поправить или добавить ${open[2] ? 'энергию' : 'настроение'}`;
    else if (last) s = `Последняя отметка — <b>${fmtHM(last[0])}</b>${last[1] ? ' · ' + EN[last[1] - 1].e : ''}${last[2] ? ' ' + MOOD[last[2] - 1].e : ''}`;
    else s = 'Отмечай 3–4 раза в день — покажу твой пик и спад энергии';
    if (open && open[1] && open[2]) s = `Записал в <b>${fmtHM(open[0])}</b> ✓`;
    return `<section class="card encard">
      <div class="en-l">Энергия сейчас</div>${row(EN, 'e', open ? open[1] : 0)}
      <div class="en-l">Настроение</div>${row(MOOD, 'o', open ? open[2] : 0)}
      <div class="en-s">${s}</div>
    </section>`;
  }
  function habitRow(h, day) {
    const I = hInfo(h);
    const au = !!(I.auto && autoDone(I.auto, day)), done = au || manualDone(h.id, day);
    let sub;
    if (au) sub = 'отмечено само';
    else if (done && I.auto) sub = 'отмечено вручную';
    else {
      const st = hStats(h);
      sub = st.cur >= 2 ? `🔥 ${st.cur} ${plural(st.cur, P_DAY)} подряд` : I.auto ? AUTO_SHORT[I.auto] : schedText(h.d);
    }
    return `<div class="row hrow${done ? ' done' : ''}">
      <button class="rowbtn" data-act="rhgo" data-to="rhh" data-id="${esc(h.id)}">
        <span class="meal-e">${esc(I.e)}</span>
        <div class="row-main"><div class="row-t">${esc(I.t)}${isTrH(h.id) ? '<span class="trtag">тренер</span>' : ''}</div><div class="row-s">${esc(sub)}</div></div>
      </button>
      <button class="hcheck${done ? ' on' : ''}${au ? ' auto' : ''}" data-act="rhtog" data-id="${esc(h.id)}" data-day="${day}" aria-pressed="${done}" aria-label="${esc(I.t)}: ${done ? 'выполнено' : 'отметить'}">${svg(IC.check, 20)}</button>
    </div>`;
  }
  function hLink(x, sub) {
    const I = hInfo(x);
    return `<button class="row" data-act="rhgo" data-to="rhh" data-id="${esc(x.id)}">
      <span class="meal-e">${esc(I.e)}</span>
      <div class="row-main"><div class="row-t">${esc(I.t)}${isTrH(x.id) ? '<span class="trtag">тренер</span>' : ''}</div><div class="row-s">${esc(sub)}</div></div>
      <span class="chev">${svg(IC.chevron, 18)}</span>
    </button>`;
  }
  const linkRow = (to, t, sub) => `<button class="row" data-act="go" data-to="${to}">
      <div class="row-main"><div class="row-t">${t}</div><div class="row-s">${esc(sub)}</div></div>
      <span class="chev">${svg(IC.chevron, 18)}</span>
    </button>`;
  // ---------- тренер: аватар, плашки, видео
  const trAva = (T, cls = '') => `<span class="trava${cls ? ' ' + cls : ''}" aria-hidden="true">${esc(T.ini)}</span>`;
  const trStyle = () => hueVars(trHue());
  const trFoodTxt = f => `${fmtK(f.kcal)} ккал · Б ${f.p} · Ж ${f.fa} · У ${f.c} · вода ${fmtL(f.water)}`;
  const dateGen = ts => { const d = new Date(ts); return `${d.getDate()} ${MON_GEN[d.getMonth()]}`; };
  function trPlate() { // главная: «ТВОЙ ТРЕНЕР»
    if (!S.tr) return '';
    const T = TRAINER[S.tr.id];
    let sub;
    if (!myTr()) sub = 'Доступ закончился — продлить';
    else if (S.tr.on.train) { const d = T.pack.program.days[trNext()]; sub = `Сегодня: ${d.t} · ${d.s.toLowerCase()}`; }
    else if (TR_SECS.some(k => S.tr.on[k])) sub = 'Его цели — в твоих разделах';
    else sub = 'План пока не подключён';
    return `<button class="trplate" data-act="go" data-to="trme" style="${trStyle()}">
      ${trAva(T)}
      <div class="row-main"><div class="trplate-k">Твой тренер${T.demo ? ' · демо' : ''}</div><div class="trplate-n">${esc(T.name)}</div><div class="trplate-s">${esc(sub)}</div></div>
      <span class="chev">${svg(IC.chevron, 20)}</span>
    </button>`;
  }
  const trEntry = () => `<div class="h2"><span>Тренеры</span></div>
    <section class="list"><button class="row" data-act="go" data-to="trlist" style="${trStyle()}">
      <span class="ico sm">${svg(IC.coach, 20)}</span>
      <div class="row-main"><div class="row-t">Найти тренера</div><div class="row-s">Программа, питание и режим от живого тренера</div></div>
      <span class="chev">${svg(IC.chevron, 18)}</span>
    </button></section>`;
  // строка «это от тренера» в разделах; касание — к тренеру
  const trNote = text => {
    const T = myTr();
    return T ? `<button class="trnote" data-act="go" data-to="trme" style="${trStyle()}">${trAva(T, 'xs')}<span class="trn-t">${esc(text)} · ${esc(T.short)}</span>${svg(IC.chevron, 16)}</button>` : '';
  };
  // настройки раздела, пока его ведёт тренер: что действует сейчас и что своё вернётся
  function trOver(sec, what) {
    if (!trOn(sec)) return '';
    const T = myTr();
    return `<section class="card trover" style="${trStyle()}">
      <div class="trover-h">${trAva(T, 'sm')}<div class="row-main"><div class="row-t">Сейчас действует план тренера</div><div class="row-s wrap">${esc(T.name)} · ${esc(what)}</div></div></div>
      <p class="hint" style="margin:10px 0 0">Ниже — твои цели. Они не пропали: отключишь тренера в этом разделе — вернутся.</p>
      <button class="btn ghost" data-act="trsec" data-k="${sec}">Вернуть мои цели</button>
    </section>`;
  }
  const trInc = (e, t, sub) => `<div class="row"><span class="meal-e">${e}</span><div class="row-main"><div class="row-t">${esc(t)}</div><div class="row-s wrap">${esc(sub)}</div></div></div>`;
  // упражнение: видео тренера (подключён и снял это упражнение) или наша анимация — по выбору человека
  function exMedia(id) {
    const m = trMedia(id), anim = MOVES.has(id);
    if (!m && !anim) return '';
    const mode = m && (!anim || S.tr.vid !== 'anim') ? 'tr' : 'anim';
    let h = '';
    if (m && anim) h += `<div class="seg mvseg" style="${trStyle()}">
        <button class="${mode === 'tr' ? 'on' : ''}" data-act="trvid" data-v="tr" aria-pressed="${mode === 'tr'}">Видео тренера</button>
        <button class="${mode === 'anim' ? 'on' : ''}" data-act="trvid" data-v="anim" aria-pressed="${mode === 'anim'}">Анимация</button>
      </div>`;
    if (mode === 'anim') return h + `<section class="card mvcard">${MOVES.svg(id, true)}<p class="mv-cue">${esc(MOVES.cue(id))}</p></section>`;
    const T = myTr();
    // m.v — временная ссылка на видео с сервера (выдаётся только оплатившим); в демо её нет — обложка
    const frame = m.v
      ? `<video class="trvid-v" src="${esc(m.v)}" controls playsinline preload="none"></video>`
      : `<button class="trvid-f" data-act="trplay" aria-label="Смотреть видео техники">
          ${trAva(T, 'xl')}
          <span class="trvid-play">${svg(IC.play, 28)}</span>
          <span class="trvid-who">Техника · ${esc(T.short)}</span>
          <span class="trvid-len">${esc(m.len)}</span>
        </button>`;
    return h + `<section class="card trvid" style="${trStyle()}">${frame}<p class="mv-cue"><b>${esc(T.short)}:</b> ${esc(m.cue)}</p></section>`;
  }
  const addHabitRow = () => `<button class="row add" data-act="go" data-to="rhcats">
      <span class="ico sm">${svg(IC.plus, 18)}</span>
      <div class="row-main"><div class="row-t">Добавить привычку</div><div class="row-s">Из списка или своя</div></div>
    </button>`;
  function rhythmStrip() {
    const now = Date.now();
    return `<div class="week mini sl">${lastDays(7).map(day => {
      const hs = dayHabits(day), done = hs.filter(h => isDone(h, day)).length;
      const cls = (hs.length && done ? (done >= hs.length ? ' on' : ' part') : '') + (sameDay(day, now) ? ' today' : '');
      return `<div class="wd${cls}"><span>${wdShort(day)}</span><i>${hs.length ? `${done}/${hs.length}` : '–'}</i></div>`;
    }).join('')}</div>`;
  }
  const daysPick = (d, act) => `<div class="seg days">${WD_SHORT.map((w, i) => `<button class="${d & (1 << i) ? 'on' : ''}" data-act="${act}" data-v="${i}" aria-pressed="${!!(d & (1 << i))}">${w}</button>`).join('')}</div>
    <div class="chips dpre">${[[ALL_DAYS, 'Каждый день'], [31, 'Будни'], [96, 'Выходные']].map(([m, l]) => `<button class="chip${d === m ? ' on' : ''}" data-act="${act}" data-m="${m}">${l}</button>`).join('')}</div>`;
  function hGrid(x) { // 5 недель, с понедельника; касание — отметить день вручную
    const today = startOfDay(Date.now()), start = atMin(weekStart(), 0, -28);
    let cells = WD_SHORT.map(w => `<span class="hg-h">${w}</span>`).join('');
    for (let i = 0; i < 35; i++) {
      const day = atMin(start, 0, i), dn = new Date(day).getDate();
      if (day > today) { cells += `<span class="hg-c future">${dn}</span>`; continue; }
      const sch = !!(x.d & wdBit(day)), before = day < x.at, ok = isDone(x, day), isT = day === today;
      const cls = ok ? ' on' : before ? ' before' : !sch ? ' rest' : isT ? '' : ' miss';
      const st = ok ? 'выполнено' : before ? 'до начала привычки' : !sch ? 'не по расписанию' : isT ? 'ещё не отмечено' : 'пропуск';
      const tip = `${cap(fmtDayLong(day))}: ${st}`;
      cells += `<button class="hg-c${cls}${isT ? ' today' : ''}" data-act="rhmark" data-day="${day}" title="${esc(tip)}" aria-label="${esc(tip)}">${dn}</button>`;
    }
    return `<div class="hgrid">${cells}</div>
      <div class="slc-legend hg-legend"><span><i></i>выполнено</span><span><i class="miss"></i>пропуск</span><span><i class="rest"></i>выходной</span></div>`;
  }

  // Неделя ритма: каждая строка — сутки 00–24. Сон — полосой, тренировка — полосой, еда — точками.
  function rhChart(sel) {
    const now = Date.now();
    const pc = v => (Math.max(0, Math.min(1440, v)) / 14.4).toFixed(2);
    const seg = (cls, a, b) => { a = Math.max(0, a); b = Math.min(1440, b); return b > a ? `<i class="${cls}" style="left:${pc(a)}%;width:${pc(b - a)}%"></i>` : ''; };
    const rows = lastDays(7).map(day => {
      const end = atMin(day, 0, 1), mm = ts => (ts - day) / 6e4;
      let h = '';
      const tip = [];
      for (const n of S.nights) {
        if (n.wake <= day || n.bed >= end) continue;
        h += seg(n.nap ? 'sl nap' : 'sl', mm(n.bed), mm(n.wake));
      }
      if (S.slcur && S.slcur.bed < end && now > day) h += seg('sl live', mm(S.slcur.bed), mm(Math.min(now, end)));
      const ws = S.workouts.filter(w => sameDay(w.start, day));
      if (S.cur && S.cur.items.length && sameDay(S.cur.start, day)) ws.push(S.cur);
      for (const w of ws) {
        h += seg('tr', mm(w.start), mm(w === S.cur ? now : w.end));
        tip.push(`тренировка ${fmtTime(w.start)}${w === S.cur ? '' : '–' + fmtTime(w.end)}`);
      }
      const r = dayRec(day);
      const ts = r ? [...new Set(r.i.map(i => i.t))].sort((a, b) => a - b) : [];
      let prev = -99, meals = 0;
      for (const t of ts) { if (t - prev < 25) continue; prev = t; meals++; h += `<i class="fd" style="left:${pc(t)}%"></i>`; }
      const isT = sameDay(day, now);
      if (isT) h += `<i class="now" style="left:${pc(minOf(now))}%"></i>`;
      const a = dayAnchors(day);
      if (a.wake != null) tip.unshift(`подъём ${fmtHM(a.wake)}`);
      if (meals) tip.push(`еда ${meals} ${plural(meals, ['раз', 'раза', 'раз'])}`);
      if (a.bed != null) tip.push(`отбой ${fmtHM(a.bed)}`);
      const dt = new Date(day);
      const label = `${cap(wdShort(day))}, ${dt.getDate()} ${MON[dt.getMonth()]}: ${tip.length ? tip.join(', ') : 'нет записей'}`;
      return `<button class="rhc-row${sameDay(day, sel) ? ' sel' : ''}${isT ? ' today' : ''}" data-act="rhpick" data-day="${day}" title="${esc(label)}" aria-label="${esc(label)}">
        <span class="rhc-d">${wdShort(day)}<b>${dt.getDate()}</b></span>
        <div class="rhc-track">${h}</div>
      </button>`;
    }).join('');
    return `<section class="rhchart">
      <div class="rhc-axis">${[0, 6, 12, 18, 24].map(x => `<span style="left:${(x / 24) * 100}%">${pad(x)}</span>`).join('')}</div>
      ${rows}
      <div class="slc-legend"><span><i class="sl"></i>сон</span><span><i class="tr"></i>тренировка</span><span><i class="fd"></i>еда</span></div>
    </section>`;
  }
  function timeline(day) { // лента дня: всё, что записано в разделах, по времени
    const ev = [];
    const today = sameDay(day, Date.now());
    const n = nightOf(day);
    if (n) ev.push({ m: minOf(n.wake), e: '🌅', t: 'Подъём', s: `сон ${fmtDur(slDur(n))}${qOf(n) ? ' · ' + qOf(n).t.toLowerCase() : ''}`, a: `data-act="rhopen" data-k="night" data-id="${esc(n.id)}"` });
    for (const x of S.nights) if (x.nap && sameDay(x.wake, day)) ev.push({ m: minOf(x.bed), e: '😴', t: 'Дневной сон', s: `${fmtTime(x.bed)}–${fmtTime(x.wake)} · ${fmtDur(slDur(x))}`, a: `data-act="rhopen" data-k="night" data-id="${esc(x.id)}"` });
    const r = dayRec(day);
    if (r) for (const M of FOOD.meals) {
      const its = r.i.filter(i => i.m === M.id);
      if (!its.length) continue;
      ev.push({ m: Math.min(...its.map(i => i.t)), e: M.e, t: M.t, s: `${fmtK(sumNut(its).k)} ккал · ${its.length} ${plural(its.length, P_REC)}`, a: `data-act="rhopen" data-k="food" data-day="${day}"` });
    }
    const ws = S.workouts.filter(w => sameDay(w.start, day));
    for (const w of ws) ev.push({ m: minOf(w.start), e: '🏋️', t: groupsOf(w) || 'Тренировка', s: `${fmtTime(w.start)}–${fmtTime(w.end)} · ${fmtDur(w.end - w.start)}`, a: `data-act="rhopen" data-k="workout" data-id="${esc(w.id)}"` });
    if (S.cur && S.cur.items.length && sameDay(S.cur.start, day)) ev.push({ m: minOf(S.cur.start), e: '🏋️', t: groupsOf(S.cur) || 'Тренировка', s: 'идёт сейчас', a: 'data-act="go" data-to="session"' });
    const rr = rhDay(day);
    if (rr) rr.e.forEach((x, i) => {
      const E = x[1] ? EN[x[1] - 1] : null, M = x[2] ? MOOD[x[2] - 1] : null;
      ev.push({ m: x[0], e: E ? E.e : M.e, t: E ? `Энергия: ${E.t.toLowerCase()}` : `Настроение: ${M.t.toLowerCase()}`, s: E && M ? `настроение: ${M.t.toLowerCase()} ${M.e}` : 'отметка', a: `data-act="rhopen" data-k="check" data-day="${day}" data-i="${i}"` });
    });
    const bed = bedOf(day);
    if (bed) {
      const live = S.slcur && S.slcur.bed === bed;
      const nn = live ? null : nightOf(atMin(day, 0, 1));
      const bm = minOf(bed);
      ev.push({ m: bm < 360 ? bm + 1440 : bm, e: '🌙', t: 'Отбой', s: live ? 'спишь сейчас' : nn ? `сон ${fmtDur(slDur(nn))}` : '', a: live ? 'data-act="go" data-to="sleep"' : `data-act="rhopen" data-k="night" data-id="${esc(nn.id)}"` });
    }
    ev.sort((a, b) => a.m - b.m);
    let h = ev.length
      ? `<section class="list">${ev.map(x => `<button class="row tl" ${x.a}>
          <span class="tl-t">${fmtHM(x.m)}</span><span class="meal-e">${x.e}</span>
          <div class="row-main"><div class="row-t">${esc(x.t)}</div>${x.s ? `<div class="row-s">${esc(x.s)}</div>` : ''}</div>
          <span class="chev">${svg(IC.chevron, 18)}</span>
        </button>`).join('')}</section>`
      : `<div class="empty">${today ? 'Сегодня пока пусто.' : 'За этот день записей нет.'}<br>Сон, еда, тренировки и отметки энергии сами собираются в ленту.</div>`;
    const hs = dayHabits(day);
    if (hs.length) {
      const dn = hs.filter(x => isDone(x, day)).length;
      h += `<div class="h2"><span>Привычки за день</span><span class="h2-r">${dn} из ${hs.length}</span></div>
        <div class="chips">${hs.map(x => { const I = hInfo(x); return `<span class="chip${isDone(x, day) ? ' hdone' : ' auto'}">${esc(I.e)} ${esc(I.t)}</span>`; }).join('')}</div>`;
    }
    return h;
  }
  function anchorsHtml() {
    const A = rhAnchors(), td = dayAnchors(startOfDay(Date.now()));
    const rows = [], wait = [];
    for (const x of ANCH) {
      const a = A[x.k];
      if (!a || a.n < 3) { if (x.k !== 'train') wait.push(`${x.t.toLowerCase()} — ${a ? a.n : 0} из 3`); continue; }
      const tv = x.k === 'last' ? null : td[x.k]; // последняя еда сегодня ещё впереди
      const cls = a.sd <= 30 ? ' good' : a.sd > 60 ? ' bad' : '';
      rows.push(`<div class="row fx"><span class="fx-e">${x.e}</span>
        <div class="row-main"><div class="row-t">${x.t}</div><div class="row-s">обычно ${fmtHM(a.avg)}${tv != null ? ` · сегодня ${fmtHM(tv)}` : ''} · ${a.n} ${plural(a.n, P_DAY)}</div></div>
        <span class="fx-badge${cls}" title="разброс по дням">±${a.sd}</span></div>`);
    }
    if (A.gap != null && A.gapN >= 3) {
      const g = A.gap, cls = g < 120 ? ' bad' : g >= 180 ? ' good' : '';
      rows.push(`<div class="row fx"><span class="fx-e">⏳</span>
        <div class="row-main"><div class="row-t">От еды до сна</div><div class="row-s">последняя еда в среднем за ${fmtDur(g * 6e4)} до отбоя</div></div>
        <span class="fx-badge${cls}">${fmtHrs(g * 6e4)}</span></div>`);
    }
    if (!rows.length) {
      return `<div class="empty">Записывай сон и еду — через 3 дня здесь появится твой режим: во сколько обычно встаёшь, ешь и ложишься и насколько это время гуляет.</div>`;
    }
    return `<section class="list">${rows.join('')}</section>
      <p class="hint">Справа — разброс в минутах: насколько время гуляет от дня ко дню. До ±30 — ровный режим, больше часа — сбитый.
      От еды до сна лучше 3 часа и больше.${wait.length ? `<br>Копим данные: ${wait.join(' · ')}.` : ''}</p>`;
  }
  function enChart(P) { // средняя энергия по часам: столбик от нуля, шкала 1–5
    const flat = P.peak < 0;
    const cols = P.avg.map((a, i) => {
      const tip = `${bkLabel(i)}: ${a != null ? `энергия ${fmtN(round(a, 1))} из 5 · ${P.b[i].n} ${plural(P.b[i].n, P_MARK)}` : 'нет отметок'}`;
      return `<div class="fdc-col enc-col${i === P.peak ? ' peak' : ''}" title="${esc(tip)}" role="img" aria-label="${esc(tip)}">
        <div class="fdc-track">${a != null ? `<i class="fdc-bar" style="height:${Math.max(3, (a / 5) * 100)}%"></i>` : ''}</div>
        <span class="slc-v${a != null ? '' : ' none'}">${a != null ? fmtN(round(a, 1)) : '—'}</span><span class="slc-d">${i === 8 ? '22+' : EN_BK[i] / 60}</span>
      </div>`;
    }).join('');
    return `<section class="fdchart enchart${flat ? ' flat' : ''}">
      <div class="fdc-plot"><div class="fdc-cols">${cols}</div></div>
      ${flat ? '' : '<div class="slc-legend"><span><i></i>пик</span><span><i class="low"></i>остальные часы</span></div>'}
    </section>
    <p class="hint">Под столбиком — средняя энергия (1–5) и начало двух часов: «10» — это 10:00–12:00.</p>`;
  }
  function checkRow(day, x, i) {
    const E = x[1] ? EN[x[1] - 1] : null, M = x[2] ? MOOD[x[2] - 1] : null;
    return `<button class="row tl" data-act="rhopen" data-k="check" data-day="${day}" data-i="${i}">
      <span class="tl-t">${fmtHM(x[0])}</span><span class="meal-e">${E ? E.e : M.e}</span>
      <div class="row-main"><div class="row-t">${E ? E.t : 'Энергия не отмечена'}</div><div class="row-s">${M ? `настроение: ${M.t.toLowerCase()} ${M.e}` : 'без настроения'}</div></div>
      <span class="chev">${svg(IC.chevron, 18)}</span>
    </button>`;
  }
  const enBadge = d => { const flat = Math.abs(d) < 0.3; return `<span class="fx-badge${flat ? '' : d < 0 ? ' bad' : ' good'}">${flat ? '≈' : fmtDelta(d)}</span>`; };

  const sessionHue = () => (S.cur && S.cur.items[0] ? hueOf(S.cur.items[0].p) : SEC_HUE);
  const doneIn = path => (S.cur ? S.cur.items.filter(i => i.sets.length && (i.p === path || i.p.startsWith(path + '/'))).length : 0);

  // ======================================================== экраны
  const SCREENS = {
    // ---------------------------------------------------- главная
    home: {
      render() {
        if (isNew()) return introHome();
        const user = inTG && tg.initDataUnsafe && tg.initDataUnsafe.user;
        const name = user && user.first_name ? ', ' + esc(user.first_name) : '';
        const hr = new Date().getHours();
        const hello = hr < 5 ? 'Доброй ночи' : hr < 12 ? 'Доброе утро' : hr < 18 ? 'Добрый день' : 'Добрый вечер';
        let sub;
        if (S.cur && S.cur.items.length) sub = `Идёт тренировка · <span data-since="${S.cur.start}"></span>`;
        else if (S.workouts[0]) sub = `Последняя — ${ago(S.workouts[0].start)} · за неделю ${weekCount()}`;
        else sub = 'Начни первую тренировку';
        let ssub;
        const ln = lastNight();
        if (S.slcur) ssub = `Спишь · <span data-since="${S.slcur.bed}"></span>`;
        else if (ln && sameDay(ln.wake, Date.now())) ssub = `Ночью ${fmtDur(slDur(ln))}${qOf(ln) ? ' · ' + qOf(ln).e : ''}`;
        else if (hr >= 4 && hr < 14) ssub = 'Как спалось? Запиши ночь';
        else if (ln) ssub = `Последний сон — ${ago(ln.wake)}`;
        else ssub = 'Отбой, подъём и что мешает спать';
        let fsub;
        const tr = dayRec(Date.now());
        if (tr && (tr.i.length || tr.w)) fsub = `Сегодня ${fmtK(sumNut(tr.i).k)} из ${fmtK(FG().kcal)} ккал${tr.w ? ' · 💧 ' + fmtL(tr.w) : ''}`;
        else fsub = 'Запиши, что ешь сегодня';
        let rsub;
        const td = startOfDay(Date.now()), hsT = dayHabits(td);
        const rrT = rhDay(td), lastE = rrT ? rrT.e.filter(x => x[1]).pop() : null;
        if (hsT.length) rsub = `Привычки ${hsT.filter(x => isDone(x, td)).length} из ${hsT.length}${lastE ? ' · энергия ' + EN[lastE[1] - 1].e : ''}`;
        else if (lastE) rsub = `Энергия: ${EN[lastE[1] - 1].t.toLowerCase()} в ${fmtHM(lastE[0])}`;
        else rsub = 'Привычки, энергия и режим дня';
        const card = (sec, to, text, strip) => `
          <button class="sec-main" data-act="go" data-to="${to}" style="${hueVars(sec.hue)}">
            <div class="sec-head">
              <span class="ico">${svg(IC[sec.icon], 24)}</span>
              <div class="row-main"><div class="sec-title">${sec.title}</div><div class="sec-sub">${text}</div></div>
              <span class="chev">${svg(IC.chevron, 20)}</span>
            </div>
            ${strip}
          </button>`;
        const sec = id => SECTIONS.find(s => s.id === id);
        return `<header class="hero"><div class="date">${cap(fmtDayLong(Date.now()))}</div><h1>${hello}${name}</h1></header>
          ${accCard()}
          ${trPlate()}
          ${card(sec('train'), 'train', sub, weekStrip(true))}
          ${card(sec('sleep'), 'sleep', ssub, sleepStrip())}
          ${card(sec('food'), 'food', fsub, foodStrip())}
          ${card(sec('rhythm'), 'rhythm', rsub, S.rhcfg.hb.length || trHabitIds().length ? rhythmStrip() : '')}
          ${SECTIONS.some(s => !s.live) ? `<div class="h2"><span>Следом</span></div>
          <section class="list">${SECTIONS.filter(s => !s.live).map(s => `
            <button class="row soon" data-act="soon" data-t="${esc(s.title)}" style="${hueVars(s.hue)}">
              <span class="ico sm">${svg(IC[s.icon], 20)}</span>
              <div class="row-main"><div class="row-t">${s.title}</div><div class="row-s">${s.note}</div></div>
              <span class="badge">скоро</span>
            </button>`).join('')}
          </section>` : ''}
          ${fzRow()}
          ${S.tr || !Object.keys(TRAINER).length ? '' : trEntry()}`;  // без trainer.js (боевая версия) раздела «Тренеры» нет
      },
    },

    // ==================================================== ЗАМЕР ФОРМЫ И ПОДПИСКА
    // ---------------------------------------------------- замер: вход или последний результат + история
    fz: {
      hue: () => FZ_HUE,
      render() {
        const L = fzLast();
        let h = head('Замер формы');
        if (!L) {
          const A = access();
          h += `<section class="card fzhero">
            <div class="fzcat">10 минут · дома, на площадке или в зале</div>
            <div class="fzlv-t">Стартовый замер</div>
            <p class="fzp">Четыре простых теста. По ним — твой уровень и программа под тебя: какие упражнения, сколько подходов и повторов. Через 4 недели повторишь — и увидишь, что выросло.</p>
          </section>
          <section class="list">${FIT.TESTS.map(T => `<div class="row"><span class="meal-e">${T.icon}</span>
            <div class="row-main"><div class="row-t">${T.t}</div><div class="row-s">${T.cat}${T.extra ? ' · по желанию' : ''}</div></div></div>`).join('')}</section>
          <p class="hint">Нужно немного места на полу. Турника нет — подтягивания пропустишь. Таймеры встроены, любой тест можно пропустить.</p>
          ${A.st === 'none' ? `<div class="acc">🎁 После замера весь Ритм — тренировки, сон, питание, ритм дня — <b>${A.days} дней бесплатно</b>. Дальше ${A.price} ⭐ в месяц. Замер и программа остаются бесплатными всегда.</div>` : ''}
          <button class="btn" data-act="fzstart">Начать замер</button>`;
          return h;
        }
        const sc = FIT.score(L), nx = L.at + FIT.NEXT_DAYS * DAY, P = fzProg(), soon = nx > Date.now();
        h += `<button class="card fzhero fzbtn" data-act="go" data-to="fzres" data-id="${S.fz.length - 1}">
            <div class="fzcat">Последний замер · ${fmtDay(L.at)}</div>
            <div class="fzlv-t">${FIT.LV[sc.overall]}</div>
            ${lvBar(sc.overall)}
            <div class="row-s wrap">Программа «${esc(P.t)}» · ${perTxt(P.per)} · подробнее ›</div>
          </button>`;
        if (S.fz.length > 1) {
          h += `<div class="h2"><span>Все замеры</span></div><section class="list">${S.fz.map((r, i) => [r, i]).reverse().map(([r, i]) => {
            const c = FIT.score(r);
            const bits = FIT.MAIN.filter(k => r[k] != null).map(k => `${FIT.TEST[k].icon} ${fmtIn(r[k])}`).join('  ');
            return `<button class="row" data-act="go" data-to="fzres" data-id="${i}">
              <div class="row-main"><div class="row-t">${cap(fmtDay(r.at))} · ${FIT.LV_S[c.overall]}</div><div class="row-s">${bits || 'тесты пропущены'}</div></div>
              <span class="chev">${svg(IC.chevron, 18)}</span></button>`;
          }).join('')}</section>`;
        }
        h += `<p class="hint">${soon ? `Повторный замер — с ${dateGen(nx)}. Раньше можно, но за пару недель цифры почти не меняются.` : 'Прошло 4 недели — самое время повторить и сравнить.'}</p>
          <button class="btn${soon ? ' ghost' : ''}" data-act="fzstart">Новый замер</button>`;
        return h;
      },
    },

    // ---------------------------------------------------- замер: мастер по шагам
    fzq: {
      hue: () => FZ_HUE,
      render(p) {
        if (!p.v) Object.assign(p, fzNew());
        const id = FZ_STEPS[p.step], v = p.v, last = p.step === FZ_STEPS.length - 1;
        const T = FIT.TEST[id];
        let h = head(id === 'body' ? 'О тебе' : id === 'plan' ? 'Как будешь заниматься' : T.t, `Замер · шаг ${p.step + 1} из ${FZ_STEPS.length}`);
        h += `<div class="fzsteps">${FZ_STEPS.map((_, i) => `<i class="${i < p.step ? 'on' : i === p.step ? 'cur' : ''}"></i>`).join('')}</div>`;
        if (id === 'body') {
          h += `<section class="card">
            <div class="seg">${[['m', 'Мужчина'], ['f', 'Женщина']].map(([k, t]) => `<button class="${v.sex === k ? 'on' : ''}" data-act="fzset" data-k="sex" data-v="${k}">${t}</button>`).join('')}</div>
            <div class="seg-wrap">
              ${fzField('age', 'Возраст', 'лет', v.age, 1, 30)}
              ${fzField('ht', 'Рост', 'см', v.ht, 1, 172)}
              ${fzField('wt', 'Вес', 'кг', v.wt, 0.5, 72, true)}
              ${fzField('waist', 'Талия', 'см · можно пропустить', v.waist, 1, 82)}
            </div>
          </section>
          <p class="hint">Талию меряй на уровне пупка, на выдохе, живот не втягивай. Цифры видишь только ты — они лежат в твоём облаке Telegram.</p>
          <button class="btn" data-act="fznext">Дальше</button>`;
          return h;
        }
        if (id === 'plan') {
          h += `<div class="h2"><span>Где</span></div>
            <section class="list">${FIT.PLACES.map(([k, t, sub]) => fzOpt('place', k, t, sub, v.place === k)).join('')}</section>
            <div class="h2"><span>Сколько раз в неделю</span></div>
            <div class="seg days">${[2, 3, 4, 5].map(k => `<button class="${v.per === k ? 'on' : ''}" data-act="fzset" data-k="per" data-v="${k}">${k}</button>`).join('')}</div>
            <div class="h2"><span>Цель</span></div>
            <section class="list">${FIT.GOALS.map(([k, e, t, sub]) => fzOpt('goal', k, `${e} ${t}`, sub, v.goal === k)).join('')}</section>
            <button class="btn" data-act="fznext">Дальше — тесты</button>`;
          return h;
        }
        h += `<section class="card fzhow">
            <div class="fzhow-h"><span class="fzico">${T.icon}</span><div class="fzcat">${T.cat}</div></div>
            <p>${T.how}</p>
          </section>`;
        if (T.ex && MOVES.has(T.ex)) h += `<section class="card mvcard fzmv">${MOVES.svg(T.ex, true)}</section>`;
        if (id === 'push') {
          h += `<div class="seg fzpv">${[['floor', 'От пола'], ['knee', 'С колен']].map(([k, t]) => `<button class="${v.pv === k ? 'on' : ''}" data-act="fzset" data-k="pv" data-v="${k}">${t}</button>`).join('')}</div>`;
        }
        if (T.kind === 'timer' || T.kind === 'watch' || T.kind === 'pulse') h += fzClock(id, num(v[id]));
        if (id === 'pulse') {
          const b = num(v.pulse30);
          h += `<section class="card">${fzField('pulse30', 'Ударов за 30 секунд', 'приложение умножит на 2', v.pulse30, 1, 35)}
            <div class="fzbpm" id="fzBpm">${b > 0 ? `= ${Math.round(b * 2)} уд/мин` : ''}</div></section>`;
        } else {
          h += `<section class="card">${fzField(id, id === 'plank' ? 'Продержался' : 'Сделал', T.unit, v[id], id === 'plank' ? 5 : 1, 0)}</section>`;
        }
        h += `<button class="btn" data-act="fznext">${last ? 'Готово — посчитать' : 'Дальше'}</button>
          <button class="btn text muted" data-act="fzskip">${T.opt || 'Пропустить'}</button>`;
        return h;
      },
    },

    // ---------------------------------------------------- замер: результат
    fzres: {
      hue: () => FZ_HUE,
      render(p) {
        const i = p.id != null && p.id !== '' ? +p.id : S.fz.length - 1;
        const rec = S.fz[i];
        if (!rec) return head('Замер') + `<div class="empty">Замера нет.</div>`;
        const sc = FIT.score(rec), prev = S.fz[i - 1] || null, A = access(), latest = i === S.fz.length - 1;
        let h = head('Твой замер', cap(fmtDayLong(rec.at)));
        h += `<section class="card fzhero">
            <div class="fzcat">Уровень для старта</div>
            <div class="fzlv-t">${FIT.LV[sc.overall]}</div>
            ${lvBar(sc.overall)}
            <div class="row-s wrap">${sc.done.length ? `По ${sc.done.length} ${plural(sc.done.length, ['тесту', 'тестам', 'тестам'])} из 4. Это ориентир, чтобы подобрать старт, а не оценка тебя.` : 'Тесты пропущены — уровень по умолчанию. В следующий раз сделай хотя бы отжимания и планку.'}</div>
          </section>`;
        if (p.fresh && A.st === 'trial') h += `<div class="acc ok">✓ Весь Ритм открыт на ${A.days} дней — до ${dateGen(A.until)}. Дальше ${A.price} ⭐ в месяц. Замер, результат и программа — бесплатно всегда.</div>`;
        h += `<div class="h2"><span>Тесты</span>${prev ? `<span class="h2-r">к ${fmtDay(prev.at)}</span>` : ''}</div><section class="list">${FIT.TESTS.map(T => {
          const val = rec[T.id], l = FIT.MAIN.includes(T.id) ? sc.lv[T.id] : null;
          const pv = prev && prev[T.id] != null && !(T.id === 'push' && prev.pv !== rec.pv) ? prev[T.id] : null;
          const d = val != null && pv != null ? round(val - pv, 1) : 0;
          const good = T.id === 'pulse' ? d < 0 : d > 0;
          const unit = T.id === 'plank' ? ' с' : T.id === 'pulse' ? ' уд/мин' : T.id === 'push' && rec.pv === 'knee' ? ' с колен' : '';
          return `<div class="row"><span class="meal-e">${T.icon}</span>
            <div class="row-main"><div class="row-t">${T.t}</div><div class="row-s">${T.cat}${l != null ? ' · ' + FIT.LV_S[l] : ''}</div></div>
            <div class="fzval">${val == null ? '<span class="muted">пропущен</span>' : fmtIn(val) + unit}${d ? `<span class="fzd ${good ? 'up' : 'down'}">${d > 0 ? '+' : ''}${fmtIn(d)}</span>` : ''}</div>
          </div>`;
        }).join('')}</section>`;
        if (sc.weak) h += `<section class="card fztip"><div class="fzcat">Сильнее всего — ${FIT.TEST[sc.strong].cat.toLowerCase()}, отстаёт — ${FIT.TEST[sc.weak].cat.toLowerCase()}</div><p>${FIT.WEAK_TIP[sc.weak]}</p></section>`;
        const cells = [];
        if (rec.wt != null) cells.push([`${fmtIn(rec.wt)} кг`, 'вес']);
        if (sc.bmi != null) cells.push([fmtIn(round(sc.bmi, 1)), 'ИМТ']);
        if (sc.whtr != null) cells.push([`${fmtIn(round(sc.whtr * 100, 1))} %`, 'талия от роста']);
        if (cells.length) {
          h += `<div class="h2"><span>Тело</span></div>${cellsGrid(cells)}`;
          const notes = [sc.bmi != null ? `ИМТ ${FIT.bmiText(sc.bmi)} — для тех, у кого много мышц, он врёт в большую сторону` : '', sc.whtr != null ? `талия ${FIT.whtrText(sc.whtr)}` : ''].filter(Boolean);
          if (notes.length) h += `<p class="hint">${cap(notes.join('; '))}.</p>`;
        }
        if (latest) {
          const P = fzProg();
          h += `<div class="h2"><span>Твоя программа</span></div>
            <section class="card fzprogc"><div class="row-t">${esc(P.t)}</div><div class="row-s wrap">${perTxt(P.per)}, ${esc(P.s)} · ${FIT.PLACES.find(x => x[0] === P.place)[1].toLowerCase()}</div></section>
            <section class="list fzdays">${P.days.map((d, j) => `<button class="row" data-act="go" data-to="fzday" data-id="${j}">
              <span class="fzday-n">${j + 1}</span>
              <div class="row-main"><div class="row-t">${esc(d.t)}</div><div class="row-s">${esc(d.s)} · ${d.ex.length} ${plural(d.ex.length, P_EX)}</div></div>
              <span class="chev">${svg(IC.chevron, 18)}</span></button>`).join('')}</section>
            ${P.note.map(t => `<p class="hint">${esc(t)}</p>`).join('')}`;
          const nx = rec.at + FIT.NEXT_DAYS * DAY;
          h += `<p class="hint">Повторный замер — ${nx > Date.now() ? 'с ' + dateGen(nx) : 'уже можно'}: те же тесты, и увидишь, что выросло. Программа пересчитается сама.</p>`;
        } else {
          h += `<p class="hint">Программа — по последнему замеру.</p>`;
        }
        if (p.fresh) h += `<button class="btn" data-act="hub">К тренировкам</button>`;
        return h;
      },
    },

    // ---------------------------------------------------- программа по замеру: день
    fzday: {
      hue: () => FZ_HUE,
      render(p) {
        const P = fzProg(), d = P && P.days[+p.id];
        if (!d) return head('Не найдено') + `<div class="empty">Программы пока нет — сначала замер.</div>`;
        let h = head(esc(d.t), `Программа по замеру · ${esc(P.t)}`);
        h += `<section class="list">${d.ex.map(([id, plan]) => {
          const e = REG[id];
          if (!e) return '';
          const it = curItem(id), on = !!(it && it.sets.length);
          const ic = MOVES.has(id) ? `<span class="bmini mvt">${MOVES.svg(id)}</span>` : bodyMini(musOf(e.path));
          const sub = on ? 'Сегодня: ' + it.sets.map(s => setChip(it.t, s)).join(' · ') : `План: ${plan}`;
          return `<button class="row mrow" data-act="go" data-to="ex" data-ex="${esc(id)}" data-path="${esc(e.path)}">
            ${ic}
            <div class="row-main"><div class="row-t">${esc(e.name)}</div><div class="row-s${on ? ' on' : ''}">${esc(sub)}</div></div>
            ${on ? `<span class="tick">${svg(IC.check, 18)}</span>` : ''}
            <span class="chev">${svg(IC.chevron, 18)}</span>
          </button>`;
        }).join('')}</section>
        <p class="hint">По кругу: ${P.days.map(x => esc(x.t)).join(' → ')}. Подходы записываешь как обычно — следующий день приложение посчитает само. Отдых между подходами — 1,5–2 минуты.</p>`;
        return h;
      },
    },

    // ---------------------------------------------------- подписка
    pay: {
      hue: () => FZ_HUE,
      render() {
        const A = access();
        const kick = A.st === 'locked' ? 'Бесплатный месяц закончился'
          : A.st === 'trial' ? `Бесплатный месяц · ещё ${A.left} ${plural(A.left, ['день', 'дня', 'дней'])}`
            : A.st === 'paid' ? `Подписка до ${dateGen(A.until)}`
              : A.st === 'own' ? 'Ритм открыт навсегда' : 'Сначала — стартовый замер';
        const li = t => `<div class="row"><span class="tick">${svg(IC.check, 18)}</span><div class="row-main"><div class="row-t">${t}</div></div></div>`;
        let h = head('Подписка', 'Ритм');
        h += `<section class="card paycard">
            <div class="fzcat">${kick}</div>
            <div class="price"><b>${A.price} ⭐</b><span>в месяц</span></div>
            <div class="row-s wrap">Звёзды Telegram. Продлевается сама раз в 30 дней, отменить можно в любой момент в настройках Telegram, в разделе со звёздами.</div>
          </section>
          <div class="h2"><span>Бесплатно всегда</span></div>
          <section class="list">${li('Стартовый замер, уровень и программа')}${li('Все твои записи — смотреть, искать, удалять')}${li('Цели, настройки, экспорт данных')}</section>
          <div class="h2"><span>В подписке</span></div>
          <section class="list fzin">${li('Новые тренировки: подходы, таймер отдыха, рекорды')}${li('Сон, питание и вода — новые записи')}${li('Привычки, энергия и режим дня')}</section>`;
        if (A.st === 'none') h += `<button class="btn" data-act="buy">${inTG ? `Оформить за ${A.price} ⭐` : 'Оформить в Telegram'}</button>
            <button class="btn text muted" data-act="go" data-to="fz">Попробовать бесплатно — сначала замер</button>`;
        else if (A.st !== 'paid' && A.st !== 'own') {
          h += `<button class="btn" data-act="buy">${inTG && S.pay.inv ? `Оформить за ${A.price} ⭐` : 'Оформить в Telegram'}</button>
            <button class="btn text muted" data-act="repass">Уже оплатил — обновить доступ</button>`;
        }
        h += `<p class="hint">Вопросы по оплате — команда /paysupport в боте.</p>`;
        return h;
      },
    },

    // ---------------------------------------------------- хаб тренировок
    train: {
      render() {
        let h = head('Тренировки', null, `<button class="iconbtn" data-act="go" data-to="settings" aria-label="Настройки">${svg(IC.sliders, 20)}</button>`);
        if (S.cur && S.cur.items.length) {
          const st = stats(S.cur);
          const stale = Date.now() - (S.cur.last || S.cur.start) > 6 * 3600e3;
          h += `<button class="live" data-act="go" data-to="session" style="${hueVars(sessionHue())}">
            <span class="dot-live"></span>
            <div class="row-main">
              <div class="row-t">${stale ? 'Незавершённая тренировка' : 'Тренировка идёт'}</div>
              <div class="row-s">${stale ? `${fmtDay(S.cur.start)} · заверши или отмени` : `${st.ex} упр · ${st.sets} подх`}</div>
            </div>
            ${stale ? '' : `<span class="clock" data-since="${S.cur.start}"></span>`}
            <span class="chev">${svg(IC.chevron, 18)}</span>
          </button>`;
        }
        if (trOn('train')) {
          const T = myTr(), P = T.pack.program, i = trNext(), d = P.days[i];
          const names = d.ex.slice(0, 3).map(([x]) => (REG[x] || {}).name).filter(Boolean).join(', ');
          h += `<button class="trplate" data-act="go" data-to="trday" data-id="${i}" style="${trStyle()}">
            ${trAva(T)}
            <div class="row-main"><div class="trplate-k">План тренера · ${esc(P.t)}</div><div class="row-t">${esc(d.t)} — ${esc(d.s.toLowerCase())}</div><div class="row-s">${esc(names)}…</div></div>
            <span class="chev">${svg(IC.chevron, 18)}</span>
          </button>`;
        } else if (fzLast()) {
          const P = fzProg(), i = progNext(P.days, fzLast().at), d = P.days[i];
          const names = d.ex.slice(0, 3).map(([x]) => (REG[x] || {}).name).filter(Boolean).join(', ');
          h += `<button class="trplate fzplate" data-act="go" data-to="fzday" data-id="${i}" style="${hueVars(FZ_HUE)}">
            <span class="ico">${svg(IC.ruler, 22)}</span>
            <div class="row-main"><div class="trplate-k">Программа по замеру · ${esc(P.t)}</div><div class="row-t">${esc(d.t)} — ${esc(d.s.toLowerCase())}</div><div class="row-s">${esc(names)}…</div></div>
            <span class="chev">${svg(IC.chevron, 18)}</span>
          </button>`;
        }
        h += weekStrip(false);
        h += `<div class="h2"><span>Чем занимаешься сегодня?</span></div><div class="tiles">${TRAIN.map(k => {
          const lw = S.workouts.find(w => w.items.some(i => i.p.split('/')[0] === k.id));
          const today = doneIn(k.id);
          const note = today ? `сегодня: ${today} упр` : lw ? `был ${ago(lw.start)}` : '';
          return `<button class="tile" data-act="go" data-to="node" data-path="${k.id}" style="${hueVars(k.hue)}">
            <span class="ico">${svg(IC[k.icon], 24)}</span>
            <div><div class="tile-t">${k.title}</div><div class="tile-s">${k.sub}</div>${note ? `<div class="tile-last">${note}</div>` : ''}</div>
          </button>`;
        }).join('')}</div>`;
        h += `<div class="h2"><span>История</span>${S.workouts.length > 3 ? '<button class="link" data-act="go" data-to="history">Вся</button>' : ''}</div>`;
        h += S.workouts.length
          ? `<section class="list">${S.workouts.slice(0, 3).map(wRow).join('')}</section>`
          : `<div class="empty">Тут будут твои тренировки.<br>Выбери вид нагрузки — время пойдёт с первого подхода.</div>`;
        return h;
      },
    },

    // ---------------------------------------------------- узел дерева: группы или упражнения
    node: {
      hue: p => hueOf(p.path),
      render(p) {
        const n = NODE[p.path];
        if (!n) return head('Не найдено');
        const crumbs = p.path.includes('/') ? crumbsOf(p.path, false) : 'Тренировки';
        let h = head(esc(n.title), crumbs);
        if (p.path === 'gym') h += bodyMap() + '<div class="h2"><span>Или по группам</span></div>';
        if (n.children) {
          const minis = n.children.every(c => musOf(c._path).length);
          h += `<section class="list">${n.children.map(c => {
            const done = doneIn(c._path);
            const sub = done ? `Сегодня: ${done} ${plural(done, P_EX)}`
              : c.sub || (c.ex ? `${exOf(c).length} ${plural(exOf(c).length, P_EX)}` : c.children.map(x => x.title).join(', '));
            return `<button class="row${minis ? ' mrow' : ''}" data-act="go" data-to="node" data-path="${c._path}">
              ${minis ? bodyMini(musOf(c._path)) : ''}
              <div class="row-main"><div class="row-t">${esc(c.title)}</div><div class="row-s${done ? ' on' : ''}">${esc(sub)}</div></div>
              <span class="chev">${svg(IC.chevron, 18)}</span>
            </button>`;
          }).join('')}</section>`;
        }
        if (n.ex) {
          h += `<section class="list">${exOf(n).map(e => {
            const it = curItem(e.id);
            let sub, on = false;
            if (it && it.sets.length) { on = true; sub = 'Сегодня: ' + it.sets.map(s => setChip(it.t, s)).join(' · '); }
            else {
              const l = lastFor(e.id);
              sub = l ? `${cap(fmtDay(l.w.start))}: ${l.it.sets.slice(0, 4).map(s => setChip(l.it.t, s)).join(' · ')}` : 'пока без записей';
            }
            // значок: кадр анимации, если она есть, иначе — мышца
            const ic = MOVES.has(e.id) ? `<span class="bmini mvt">${MOVES.svg(e.id)}</span>` : bodyMini(musOf(n._path));
            return `<button class="row${ic ? ' mrow' : ''}" data-act="go" data-to="ex" data-ex="${esc(e.id)}" data-path="${n._path}">
              ${ic}
              <div class="row-main"><div class="row-t">${esc(e.name)}${trMedia(e.id) ? '<span class="trtag">видео</span>' : ''}</div><div class="row-s${on ? ' on' : ''}">${esc(sub)}</div></div>
              ${on ? `<span class="tick">${svg(IC.check, 18)}</span>` : ''}
              <span class="chev">${svg(IC.chevron, 18)}</span>
            </button>`;
          }).join('')}
            <button class="row add" data-act="go" data-to="addex" data-path="${n._path}">
              <span class="ico sm">${svg(IC.plus, 18)}</span>
              <div class="row-main"><div class="row-t">Своё упражнение</div><div class="row-s">Нет в списке — добавь</div></div>
            </button>
          </section>`;
        }
        return h;
      },
    },

    // ---------------------------------------------------- упражнение: запись подходов
    ex: {
      hue: p => hueOf(p.path),
      render(p) {
        const e = exInfo(p.ex);
        if (!e) return head('Не найдено');
        const it = curItem(p.ex);
        const t = it ? it.t : e.type;
        const last = lastFor(p.ex);
        const best = bestSet(p.ex);
        let h = head(esc(e.name), crumbsOf(p.path, true));
        h += exMedia(p.ex);
        const plan = trPlan(p.ex);
        if (plan) h += `<div class="trplan" style="${trStyle()}">${trAva(myTr(), 'xs')}<span>План тренера</span><b>${esc(plan)}</b></div>`;
        else {
          const fp = fzPlan(p.ex);
          if (fp) h += `<div class="trplan fzplan" style="${hueVars(FZ_HUE)}">${svg(IC.ruler, 18)}<span>По замеру</span><b>${esc(fp)}</b></div>`;
        }

        if (last) {
          h += `<section class="card">
            <div class="last-h"><span>Прошлый раз</span><b>${fmtDay(last.w.start)}</b></div>
            <div class="chips">${last.it.sets.map(s => `<span class="chip">${esc(setChip(last.it.t, s))}</span>`).join('')}</div>
            ${best ? `<div class="rec">${svg(IC.trophy, 16)} Рекорд: <b>${esc(setText(best.t, best.s, p.ex))}</b></div>` : ''}
          </section>`;
        } else {
          h += `<p class="first">Первый раз — запиши стартовые цифры, дальше будет с чем сравнить.</p>`;
        }

        const v = valuesFor(p.ex, t);
        const n = it ? it.sets.length : 0;
        const label = ['w', 'bw', 'h'].includes(t) ? `Записать подход ${n + 1}` : 'Записать';
        h += `<section class="card entry">
          ${TF[t].map(f => field(f, v[f], t)).join('')}
          ${t === 't' ? `<div class="seg-wrap"><div class="seg">${[1, 2, 3].map(l => `<button class="${(v.lvl || 2) === l ? 'on' : ''}" data-act="lvl" data-v="${l}">${cap(LVL[l])}</button>`).join('')}</div></div>` : ''}
          <button class="btn" data-act="add">${svg(IC.plus, 20)} ${label}</button>
        </section>`;

        if (it && it.sets.length) {
          const ton = it.sets.reduce((a, s) => a + (s.w && s.r ? s.w * s.r : 0), 0);
          const right = ton ? `${fmtN(ton)} кг` : `${it.sets.length} ${plural(it.sets.length, ['запись', 'записи', 'записей'])}`;
          h += `<div class="h2"><span>Сегодня</span><span class="h2-r">${right}</span></div>
            <section class="list">${it.sets.map((s, i) => `
              <div class="set">
                <span class="set-n">${i + 1}</span>
                <span class="set-v">${esc(setText(t, s, p.ex))}${s.pr ? `<span class="set-pr" title="Рекорд">${svg(IC.trophy, 16)}</span>` : ''}</span>
                <button class="set-del" data-act="delset" data-i="${i}" aria-label="Удалить подход ${i + 1}">${svg(IC.x, 18)}</button>
              </div>`).join('')}
            </section>`;
        }
        if (e.custom) h += `<button class="btn text" data-act="delcx">Убрать упражнение из списка</button>`;
        return h;
      },
    },

    // ---------------------------------------------------- идущая тренировка
    session: {
      hue: () => sessionHue(),
      render() {
        const c = S.cur;
        if (!c || !c.items.length) {
          return head('Тренировка') + `<div class="empty">Сейчас тренировки нет.<br>Выбери вид нагрузки — время пойдёт с первого подхода.</div>
            <button class="btn" data-act="hub">К выбору</button>`;
        }
        const st = stats(c);
        let h = head('Тренировка', `${cap(fmtDayLong(c.start))} · с ${fmtTime(c.start)}`);
        h += `<div class="bigclock" data-since="${c.start}"></div>`;
        h += statsGrid(st, true);
        h += `<div class="h2"><span>Упражнения</span></div><section class="list">${c.items.map(itemRow).join('')}</section>`;
        h += `<button class="btn ghost" data-act="hub">${svg(IC.plus, 20)} Добавить упражнение</button>`;
        h += `<button class="btn" data-act="go" data-to="finish">${svg(IC.check, 20)} Завершить тренировку</button>`;
        h += `<button class="btn text" data-act="discard">Отменить тренировку</button>`;
        return h;
      },
    },

    // ---------------------------------------------------- завершение
    finish: {
      hue: () => sessionHue(),
      render(p) {
        const c = S.cur;
        if (!c) return head('Финиш') + `<div class="empty">Тренировка уже записана.</div><button class="btn" data-act="hub">К тренировкам</button>`;
        const st = stats(c);
        let h = head('Финиш', `<span data-since="${c.start}"></span> · ${st.ex} ${plural(st.ex, P_EX)}`);
        h += `<div class="h2"><span>Как прошло?</span></div>
          <div class="feel">${FEEL.map((f, i) => `<button class="${p.feel === i + 1 ? 'on' : ''}" data-act="feel" data-v="${i + 1}"><span class="e">${f.e}</span>${f.t}</button>`).join('')}</div>
          <div class="h2"><span>Заметка</span></div>
          <textarea class="note" id="note" maxlength="500" placeholder="Самочувствие, что поменять в следующий раз…">${esc(p.note || '')}</textarea>
          <button class="btn" data-act="save">Сохранить тренировку</button>`;
        return h;
      },
    },

    // ---------------------------------------------------- одна тренировка (итог / из истории)
    workout: {
      hue: p => { const w = findW(p.id); return w && w.items[0] ? hueOf(w.items[0].p) : SEC_HUE; },
      render(p) {
        const w = findW(p.id);
        if (!w) return head('Не найдено') + `<div class="empty">Тренировка удалена.</div>`;
        const st = stats(w);
        let h = p.fresh
          ? head('Записано 💪', `${cap(fmtDayLong(w.start))}`)
          : head(cap(fmtDayLong(w.start)), `${fmtTime(w.start)}–${fmtTime(w.end)}`);
        h += statsGrid(st, false);
        if (w.feel || w.note) {
          h += `<section class="card feelcard">${w.feel ? `<span>${FEEL[w.feel - 1].e} ${FEEL[w.feel - 1].t}</span>` : ''}${w.note ? `<p>${esc(w.note)}</p>` : ''}</section>`;
        }
        h += `<div class="h2"><span>Упражнения</span></div><section class="list">${w.items.map(itemRow).join('')}</section>`;
        h += p.fresh
          ? `<button class="btn" data-act="hub">Готово</button>`
          : `<button class="btn text" data-act="delw" data-id="${esc(w.id)}">Удалить тренировку</button>`;
        return h;
      },
    },

    // ---------------------------------------------------- история
    history: {
      render() {
        const ws = S.workouts;
        let h = head('История', ws.length ? `${ws.length} ${plural(ws.length, P_W)}` : '');
        if (!ws.length) return h + `<div class="empty">Здесь появятся завершённые тренировки</div>`;
        let month = '';
        for (const w of ws) {
          const d = new Date(w.start);
          const m = `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
          if (m !== month) { h += `${month ? '</section>' : ''}<div class="h2"><span>${m}</span></div><section class="list">`; month = m; }
          h += wRow(w);
        }
        return h + '</section>';
      },
    },

    // ---------------------------------------------------- своё упражнение
    addex: {
      hue: p => hueOf(p.path),
      render(p) {
        const n = NODE[p.path];
        const type = p.type || (n && n._type) || 'w';
        const opts = [
          ['w', 'Вес × повторы', 'штанга, гантели, тренажёр'],
          ['bw', 'Повторы', 'свой вес, можно с отягощением'],
          ['h', 'Время удержания', 'планка, вис, статика'],
          ['c', 'Кардио', 'минуты, километры, пульс'],
          ['t', 'Занятие', 'минуты и интенсивность'],
        ];
        return head('Своё упражнение', crumbsOf(p.path, true)) +
          `<input class="inp" id="cxName" maxlength="60" autocomplete="off" placeholder="Название упражнения" value="${esc(p.name || '')}">
          <div class="h2"><span>Как записывать</span></div>
          <section class="list">${opts.map(([v, t, s]) => `
            <button class="row" data-act="cxtype" data-v="${v}">
              <div class="row-main"><div class="row-t">${t}</div><div class="row-s">${s}</div></div>
              <span class="radio${type === v ? ' on' : ''}"></span>
            </button>`).join('')}
          </section>
          <button class="btn" data-act="cxsave">Добавить упражнение</button>`;
      },
    },

    // ---------------------------------------------------- настройки
    settings: {
      render() {
        const seg = (k, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="${S.cfg[k] === v ? 'on' : ''}" data-act="cfg" data-k="${k}" data-v="${v}">${l}</button>`).join('')}</div>`;
        return head('Настройки', 'Тренировки') +
          `<div class="h2"><span>Отдых между подходами</span></div>
          ${seg('rest', [[0, 'Выкл'], [60, '1:00'], [90, '1:30'], [120, '2:00'], [180, '3:00']])}
          <p class="hint">Таймер запускается сам после каждого подхода, в конце — вибрация.</p>
          <div class="h2"><span>Шаг веса на кнопках ±</span></div>
          ${seg('step', [[1, '1 кг'], [2.5, '2,5 кг'], [5, '5 кг']])}
          ${dataCard()}`;
      },
    },

    // ==================================================== СОН
    // ---------------------------------------------------- хаб сна
    sleep: {
      hue: () => SL_HUE,
      render() {
        const now = Date.now(), hr = new Date().getHours();
        let h = head('Сон', null, `<button class="iconbtn" data-act="go" data-to="slset" aria-label="Цель сна">${svg(IC.sliders, 20)}</button>`);
        if (S.slcur) {
          const c = S.slcur, stale = now - c.bed > 16 * 3600e3;
          h += `<section class="card slnow">
            <div class="slnow-l">${stale ? 'Похоже, забыл отметить подъём' : `Спишь с ${fmtTime(c.bed)}${sameDay(c.bed, now) ? '' : ', ' + fmtDay(c.bed)}`}</div>
            ${stale
              ? `<p class="hint" style="margin:6px 0 0">Отбой был ${fmtDay(c.bed)} в ${fmtTime(c.bed)} — укажи, во сколько встал.</p>`
              : `<div class="bigclock" data-since="${c.bed}"></div>`}
            <button class="btn" data-act="slwake">${svg(IC.sun, 20)} ${stale ? 'Указать подъём' : 'Проснулся'}</button>
            <button class="btn text" data-act="slcancel">Отменить отбой</button>
          </section>`;
        } else if (hr >= 4 && hr < 14 && !nightOf(now)) {
          h += `<section class="card slask">
            <div class="row-t">Как спалось?</div>
            <p class="hint" style="margin:4px 0 0">Запиши прошедшую ночь — полминуты.</p>
            <button class="btn" data-act="slnew">Записать ночь</button>
          </section>
          <button class="btn ghost" data-act="slbed">${svg(IC.moon, 20)} Ложусь спать</button>`;
        } else {
          h += `<button class="btn first-btn" data-act="slbed">${svg(IC.moon, 20)} Ложусь спать</button>
            <p class="hint">Нажми перед сном, утром — «Проснулся». Забыл — запиши вручную.</p>
            <button class="btn ghost" data-act="slnew">Записать вручную</button>`;
        }

        if (trOn('sleep')) { const sp = trPack().sleep; h += trNote(`План тренера: отбой до ${fmtHM(sp.bed)}, сон ${goalLabel(sp.goal)}`); }
        const last = lastNight();
        if (!last) {
          return h + `<div class="h2"><span>7 дней</span></div>
            <div class="empty">Здесь будет твоя неделя сна: во сколько ложишься, во сколько встаёшь, сколько спишь и что мешает.</div>`;
        }
        h += `<div style="margin-top:16px">${lastNightCard(last)}</div>`;
        const ws = slStats(weekNights());
        const debt = ws ? ws.debt : 0;
        h += `<div class="h2"><span>7 дней</span><span class="h2-r">${!ws ? '' : debt > 15 * 6e4 ? `недосып ${fmtDur(debt)}` : 'без недосыпа'}</span></div>`;
        h += sleepChart();
        if (ws) {
          const cells = [[fmtDur(ws.dur), 'сон в среднем'], [fmtHM(ws.bed), 'средний отбой'], [fmtHM(ws.wake), 'средний подъём']];
          if (ws.sd != null) cells.push([`±${ws.sd}`, 'минут разброс отбоя']);
          h += `<div style="margin-top:10px">${cellsGrid(cells)}</div>`;
        }
        const ns = S.nights.filter(n => !n.nap);
        let fxSub;
        if (ns.length < 7) fxSub = `откроется через ${7 - ns.length} ${plural(7 - ns.length, P_N)}`;
        else {
          const top1 = factors(ns).rows[0];
          fxSub = top1 ? `сильнее всего: ${top1.e} ${top1.t.toLowerCase()}` : 'пока без явных закономерностей';
        }
        h += `<div class="h2"><span>Подробнее</span></div><section class="list">
          <button class="row" data-act="go" data-to="slfx">
            <div class="row-main"><div class="row-t">Что влияет на сон</div><div class="row-s">${esc(fxSub)}</div></div>
            <span class="chev">${svg(IC.chevron, 18)}</span>
          </button>
          <button class="row" data-act="go" data-to="slhist">
            <div class="row-main"><div class="row-t">История</div><div class="row-s">${S.nights.length} ${plural(S.nights.length, P_REC)}</div></div>
            <span class="chev">${svg(IC.chevron, 18)}</span>
          </button>
        </section>`;
        return h;
      },
    },

    // ---------------------------------------------------- запись / правка сна
    slrec: {
      hue: () => SL_HUE,
      render(p) {
        const title = p.id ? 'Изменить запись' : p.live ? (p.nap ? 'Подъём' : 'Доброе утро') : 'Записать сон';
        const today = sameDay(p.day, Date.now());
        let h = head(title, p.live ? `Отбой в ${esc(p.bed)}` : 'Сон');
        h += `<div class="seg">${[[0, 'Ночной сон'], [1, 'Днём']].map(([v, l]) => `<button class="${(p.nap || 0) === v ? 'on' : ''}" data-act="slkind" data-v="${v}">${l}</button>`).join('')}</div>`;
        h += `<section class="card entry" style="margin-top:10px">
          <div class="field">
            <div class="field-l">${p.nap ? 'День' : 'Ночь на'}<small>день подъёма</small></div>
            <div class="daystep">
              <button type="button" data-act="slday" data-d="-1" aria-label="День раньше">${svg(IC.back, 20)}</button>
              <b>${dayLabel(p.day)}</b>
              <button type="button" data-act="slday" data-d="1" aria-label="День позже"${today ? ' disabled' : ''}>${svg(IC.chevron, 20)}</button>
            </div>
          </div>
          ${timeField('bed', p.nap ? 'Уснул' : 'Отбой', p.bed)}
          ${timeField('wake', 'Подъём', p.wake)}
          <div class="sldur" id="slDur">${durText(p)}</div>
        </section>`;
        h += `<div class="h2"><span>Как спалось?</span></div>
          <div class="feel q5">${SLEEP.quality.map((q, i) => `<button class="${p.q === i + 1 ? 'on' : ''}" data-act="slq" data-v="${i + 1}"><span class="e">${q.e}</span>${q.t}</button>`).join('')}</div>`;
        if (!p.nap) {
          h += `<div class="h2"><span>Засыпание</span></div>
            <div class="seg">${SLEEP.latency.map((l, i) => `<button class="${p.lat === i + 1 ? 'on' : ''}" data-act="sllat" data-v="${i + 1}">${l}</button>`).join('')}</div>
            <div class="h2"><span>Просыпался ночью</span></div>
            <div class="seg">${SLEEP.awake.map((l, i) => `<button class="${p.aw === i ? 'on' : ''}" data-act="slaw" data-v="${i}">${l}</button>`).join('')}</div>
            <div class="h2"><span>Что было накануне</span></div>
            <div class="tags">${SLEEP.tags.map(t => `<button class="tag${p.tags.includes(t.id) ? ' on' : ''}" data-act="sltag" data-v="${t.id}">${t.e} ${t.t}</button>`).join('')}</div>
            <p class="hint">Отмечай, что было — через неделю покажу, что реально влияет на твой сон. Тренировки и поздний ужин (по записям питания) учитываются сами.</p>`;
        }
        h += `<div class="h2"><span>Заметка</span></div>
          <textarea class="note" id="slNote" maxlength="300" placeholder="Сны, самочувствие, что помешало…">${esc(p.note || '')}</textarea>
          <button class="btn" data-act="slsave">${p.id ? 'Сохранить' : 'Записать сон'}</button>`;
        return h;
      },
    },

    // ---------------------------------------------------- одна запись сна
    night: {
      hue: () => SL_HUE,
      render(p) {
        const n = findN(p.id);
        if (!n) return head('Не найдено') + `<div class="empty">Запись удалена.</div>`;
        const d = new Date(n.wake), q = qOf(n);
        let h = p.fresh
          ? head(n.nap ? 'Записано' : new Date().getHours() < 14 ? 'Доброе утро ☀️' : 'Записано 🌙', nTitle(n))
          : head(nTitle(n), `${cap(WD_FULL[d.getDay()])} · ${fmtTime(n.bed)}–${fmtTime(n.wake)}`);
        const cells = [[fmtHrs(slDur(n)), 'часы : минуты сна']];
        if (q) cells.push([q.e, q.t.toLowerCase()]);
        if (n.lat) cells.push([SLEEP.latency[n.lat - 1], 'засыпание']);
        if (n.aw != null) cells.push([n.aw === 3 ? '3+' : n.aw, n.aw === 0 ? 'не просыпался' : 'просыпался']);
        h += cellsGrid(cells);
        if (!n.nap) {
          const diff = slDur(n) - goalMs();
          h += `<p class="hint">${p.fresh ? `${fmtTime(n.bed)} → ${fmtTime(n.wake)}. ` : ''}Цель ${goalLabel(slGoal())}: ${goalMet(n) ? 'выполнена' : `не добрал ${fmtDur(-diff)}`}.</p>`;
        }
        const chips = (n.tags || []).map(t => `<span class="chip">${STAG[t].e} ${esc(STAG[t].t)}</span>`);
        if (!n.nap && trainedBefore(n)) chips.push(`<span class="chip auto">🏋️ Тренировка накануне</span>`);
        if (!n.nap && !(n.tags || []).includes('late_food') && lateFoodAuto(n)) chips.push(`<span class="chip auto">🍔 Ел за ${fmtDur(foodGap(n))} до сна</span>`);
        if (chips.length) h += `<div class="h2"><span>Накануне</span></div><div class="chips">${chips.join('')}</div>`;
        if (n.note) h += `<section class="card feelcard"><p>${esc(n.note)}</p></section>`;
        if (p.fresh) {
          h += `<button class="btn" data-act="slhub">Готово</button>
            <button class="btn ghost" data-act="sledit" data-id="${esc(n.id)}">Изменить</button>`;
        } else {
          h += `<button class="btn ghost" data-act="sledit" data-id="${esc(n.id)}">Изменить</button>
            <button class="btn text" data-act="sldel" data-id="${esc(n.id)}">Удалить запись</button>`;
        }
        return h;
      },
    },

    // ---------------------------------------------------- история сна
    slhist: {
      hue: () => SL_HUE,
      render() {
        const ns = S.nights;
        let h = head('История сна', ns.length ? `${ns.length} ${plural(ns.length, P_REC)}` : 'Сон');
        if (!ns.length) return h + `<div class="empty">Здесь появятся записанные ночи</div>`;
        let month = '';
        for (const n of ns) {
          const d = new Date(n.wake);
          const m = `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
          if (m !== month) { h += `${month ? '</section>' : ''}<div class="h2"><span>${m}</span></div><section class="list">`; month = m; }
          h += nRow(n);
        }
        return h + '</section>';
      },
    },

    // ---------------------------------------------------- что влияет на сон
    slfx: {
      hue: () => SL_HUE,
      render() {
        const ns = S.nights.filter(n => !n.nap);
        let h = head('Что влияет на сон', 'По твоим записям');
        if (ns.length < 7) {
          return h + `<div class="empty">Нужна хотя бы неделя записей — сейчас ${ns.length} из 7.<br>
            В конце записи отмечай, что было накануне: кофе, алкоголь, телефон в кровати.
            Здесь появится, что реально меняет твой сон.</div>`;
        }
        const { rows, wait } = factors(ns);
        if (rows.length) {
          h += `<section class="list">${rows.map(r => {
            const parts = [];
            if (r.dq != null) parts.push(`качество ${Math.abs(r.dq) < 0.05 ? 'то же' : fmtDelta(r.dq)}`);
            const dm = Math.round(r.dd / 6e4);
            parts.push(Math.abs(dm) < 5 ? 'сон столько же' : `сон ${dm > 0 ? '+' : '−'}${fmtDur(Math.abs(dm) * 6e4)}`);
            parts.push(`${r.n} ${plural(r.n, P_N)}${r.auto ? ', считаю сам' : ''}`);
            return `<div class="row fx">
              <span class="fx-e">${r.e}</span>
              <div class="row-main"><div class="row-t">${esc(r.t)}</div><div class="row-s">${esc(parts.join(' · '))}</div></div>
              ${fxBadge(r)}
            </div>`;
          }).join('')}</section>
          <p class="hint">Сравниваю ночи с фактором и без него. Справа — разница в качестве сна по шкале 1–5 (или в минутах, если качество не отмечено). Это подсказка, а не диагноз: чем больше записей, тем точнее.</p>`;
        } else {
          h += `<div class="empty">Пока ни один фактор не отмечен хотя бы в 3 ночах.<br>Отмечай в записи, что было накануне.</div>`;
        }
        if (wait.length) {
          h += `<div class="h2"><span>Копим данные</span></div>
            <p class="hint" style="margin-top:0">${wait.map(w => `${w.e} ${esc(w.t.toLowerCase())} — ${w.n} из 3`).join(' · ')}</p>`;
        }
        return h;
      },
    },

    // ---------------------------------------------------- цель сна
    slset: {
      hue: () => SL_HUE,
      render() {
        return head('Цель сна', 'Сон') + trOver('sleep', `сон ${goalLabel(slGoal())}`) +
          `<div class="h2"><span>Сколько хочешь спать</span></div>
          <div class="seg">${SLEEP.goals.map(g => `<button class="${S.slcfg.goal === g ? 'on' : ''}" data-act="slgoal" data-v="${g}">${goalLabel(g)}</button>`).join('')}</div>
          <p class="hint">По цели считается недосып за неделю и цвет столбиков на графике. Взрослым обычно нужно 7–9 часов.</p>
          ${dataCard()}`;
      },
    },

    // ==================================================== ПИТАНИЕ
    // ---------------------------------------------------- день: итог, вода, приёмы пищи, неделя
    food: {
      hue: () => FD_HUE,
      render(p) {
        if (p.day == null) p.day = startOfDay(Date.now());
        const C = FG(), today = sameDay(p.day, Date.now());
        const r = dayRec(p.day), items = r ? r.i : [], s = sumNut(items);
        let h = head('Питание', null, `<button class="iconbtn" data-act="go" data-to="fdset" aria-label="Цели питания">${svg(IC.sliders, 20)}</button>`);
        h += `<div class="dayhead daystep">
          <button type="button" data-act="fdday" data-d="-1" aria-label="День раньше">${svg(IC.back, 20)}</button>
          <b>${dayLabel(p.day)}</b>
          <button type="button" data-act="fdday" data-d="1" aria-label="День позже"${today ? ' disabled' : ''}>${svg(IC.chevron, 20)}</button>
        </div>`;
        const left = C.kcal - s.k;
        h += `<section class="card fdsum">
          <div class="fdsum-top">
            <div><b class="fdk">${fmtK(s.k)}</b><span class="fdk-of"> / ${fmtK(C.kcal)} ккал</span></div>
            <span class="fdleft${left < 0 ? ' over' : ''}">${left >= 0 ? `осталось ${fmtK(left)}` : `сверх цели ${fmtK(-left)}`}</span>
          </div>
          <div class="goalbar"><i style="width:${Math.min(100, (s.k / C.kcal) * 100)}%"></i></div>
          <div class="macros">${[['Белки', s.p, C.p], ['Жиры', s.fa, C.fa], ['Углеводы', s.c, C.c]].map(([l, v, g]) => `
            <div class="macro">
              <div class="macro-l">${l}</div>
              <div class="macro-v"><b>${Math.round(v)}</b> / ${g} г</div>
              <div class="minibar"><i style="width:${g ? Math.min(100, (v / g) * 100) : 0}%"></i></div>
            </div>`).join('')}</div>
          ${trOn('food') ? trNote('Цели от тренера') : C.set ? '' : `<button class="link fdsetlink" data-act="go" data-to="fdset">Цели стоят по умолчанию — посчитать под себя</button>`}
        </section>`;
        const w = r ? r.w : 0, cups = Math.round(C.water / 250), filled = Math.min(cups, Math.floor(w / 250));
        h += `<section class="card fdwater">
          <div class="fdw-top">
            <div class="row-main"><div class="row-t">💧 Вода</div><div class="row-s">${fmtL(w)} из ${fmtL(C.water)}</div></div>
            <button class="iconbtn" data-act="fdwater" data-d="-250" aria-label="Убрать стакан"${w ? '' : ' disabled'}>${svg(IC.minus, 20)}</button>
            <button class="btn-sm" data-act="fdwater" data-d="250">+ стакан</button>
          </div>
          <div class="cups">${Array.from({ length: cups }, (_, i) => `<i class="${i < filled ? 'on' : ''}"></i>`).join('')}</div>
        </section>`;
        for (const m of FOOD.meals) {
          const its = items.map((it, i) => ({ it, i })).filter(x => x.it.m === m.id);
          const ms = sumNut(its.map(x => x.it));
          h += `<section class="list meal">
            <button class="row meal-h" data-act="fdgo" data-to="fdadd" data-m="${m.id}">
              <span class="meal-e">${m.e}</span>
              <div class="row-main"><div class="row-t">${m.t}</div><div class="row-s">${!its.length ? 'Добавить'
                : its.some(x => x.it.id) ? `${fmtK(ms.k)} ккал · Б ${Math.round(ms.p)} · Ж ${Math.round(ms.fa)} · У ${Math.round(ms.c)}`
                : `${fmtK(ms.k)} ккал${ms.p ? ' · Б ' + Math.round(ms.p) : ''}`}</div></div>
              <span class="tick">${svg(IC.plus, 22)}</span>
            </button>
            ${its.map(({ it, i }) => itemRow(it, i)).join('')}
          </section>`;
        }
        const week = lastDays(7).map(day => { const rr = dayRec(day); return rr && rr.i.length ? sumNut(rr.i) : null; }).filter(Boolean);
        if (week.length) {
          const avgK = week.reduce((a, x) => a + x.k, 0) / week.length;
          const avgP = week.reduce((a, x) => a + x.p, 0) / week.length;
          const inGoal = week.filter(x => Math.abs(x.k - C.kcal) <= C.kcal * 0.1).length;
          h += `<div class="h2"><span>7 дней</span><span class="h2-r">в среднем ${fmtK(avgK)} ккал</span></div>`;
          h += foodChart(p.day);
          h += `<div style="margin-top:10px">${cellsGrid([
            [fmtK(avgK), 'ккал в среднем'],
            [`${Math.round(avgP)} г`, 'белка в среднем'],
            [`${inGoal} из ${week.length}`, 'дней в цели ±10%'],
          ])}</div>`;
        }
        return h;
      },
    },

    // ---------------------------------------------------- добавить в приём пищи: поиск, недавние, категории
    fdadd: {
      hue: () => FD_HUE,
      render(p) {
        if (!MEAL[p.m]) p.m = mealByTime();
        const m = MEAL[p.m];
        return head(`${m.e} ${m.t}`, cap(dayLabel(p.day))) + mealSeg(p.m) +
          `<input class="inp search" id="fdq" type="search" maxlength="40" autocomplete="off" enterkeyhint="search"
            placeholder="Найти: гречка, яйцо, шаурма…" value="${esc(p.q || '')}" aria-label="Поиск продукта">
          <div id="fdRes">${addBody(p)}</div>`;
      },
    },

    // ---------------------------------------------------- категория продуктов
    fdcat: {
      hue: () => FD_HUE,
      render(p) {
        const c = FCAT[p.cat];
        if (!c) return head('Не найдено');
        const list = [...c.items.map(x => REGF[x[0]]), ...S.fcx.filter(x => x.cat === c.id && !x.h).map(x => REGF[x.id])];
        return head(`${c.e} ${esc(c.title)}`, `${MEAL[p.m].t} · ${c.ml ? 'на 100 мл' : 'на 100 г'}`) +
          `<section class="list">${list.map(P => prodRow(P, per100(P) + (P.custom ? ' · свой' : ''), 0)).join('')}
            <button class="row add" data-act="fdgo" data-to="fdcx" data-cat="${c.id}">
              <span class="ico sm">${svg(IC.plus, 18)}</span>
              <div class="row-main"><div class="row-t">Свой продукт</div><div class="row-s">Нет в списке — добавь с этикетки</div></div>
            </button>
          </section>`;
      },
    },

    // ---------------------------------------------------- продукт: сколько грамм
    fdprod: {
      hue: () => FD_HUE,
      render(p) {
        const P = REGF[p.id];
        if (!P) return head('Не найдено') + `<div class="empty">Продукта нет в базе.</div>`;
        let it = null;
        if (p.i != null) {
          const r = dayRec(p.day);
          it = r && r.i[p.i];
          if (!it || it.id !== p.id) return head('Не найдено') + `<div class="empty">Запись уже удалена.</div>`;
        }
        if (p.g == null) p.g = it ? it.g : lastGrams(P.id) || (P.u ? P.u[1] : 100);
        if (!MEAL[p.m]) p.m = it ? it.m : mealByTime();
        const ug = unitG(P), g = num(p.g);
        const chips = P.u ? [1, 2, 3].map(n => [n * P.u[1], `${n} ${P.u[0]} · ${n * P.u[1]} ${ug}`]) : [50, 100, 150, 200].map(v => [v, `${v} ${ug}`]);
        let h = head(esc(P.n), esc(FCAT[P.cat].title) + (P.custom ? ' · свой продукт' : ''));
        h += `<p class="first">На 100 ${ug}: ${per100(P)}</p>`;
        h += `<section class="card entry">
          ${numField('g', 'Сколько', P.ml ? 'миллилитров' : 'грамм', p.g, 10)}
          <div class="chips gchips">${chips.map(([v, l]) => `<button class="chip${g === v ? ' on' : ''}" data-act="fdgram" data-v="${v}">${l}</button>`).join('')}</div>
          <div class="fdportion" id="fdSum">${portionHtml(P, g)}</div>
        </section>`;
        h += `<div class="h2"><span>Приём пищи</span></div>${mealSeg(p.m)}`;
        h += `<button class="btn" data-act="fdsave">${it ? 'Сохранить' : `${svg(IC.plus, 20)} Добавить — ${MEAL[p.m].t.toLowerCase()}`}</button>`;
        if (it) h += `<button class="btn text" data-act="fdrm">Удалить из дневника</button>`;
        else if (P.custom) h += `<button class="btn text" data-act="fdhide">Убрать продукт из списка</button>`;
        return h;
      },
    },

    // ---------------------------------------------------- запись «по калориям»
    fdquick: {
      hue: () => FD_HUE,
      render(p) {
        let it = null;
        if (p.i != null) {
          const r = dayRec(p.day);
          it = r && r.i[p.i];
          if (!it || it.id) return head('Не найдено') + `<div class="empty">Запись уже удалена.</div>`;
          if (!p.init) Object.assign(p, { init: 1, n: it.n, k: it.k, pr: it.p || '', m: it.m });
        }
        if (!MEAL[p.m]) p.m = mealByTime();
        let h = head(it ? 'Изменить запись' : 'По калориям', cap(dayLabel(p.day)));
        h += `<input class="inp" data-f="n" maxlength="60" autocomplete="off" placeholder="Что ел: бизнес-ланч, кофе с пирогом…" value="${esc(p.n || '')}" aria-label="Что ел">`;
        h += `<section class="card entry" style="margin-top:10px">
          ${numField('k', 'Калории', 'ккал', p.k == null ? '' : p.k, 10)}
          ${numField('pr', 'Белки', 'г, если знаешь', p.pr == null ? '' : p.pr, 1, false, true)}
        </section>`;
        h += `<div class="h2"><span>Приём пищи</span></div>${mealSeg(p.m)}`;
        h += `<button class="btn" data-act="fdqsave">${it ? 'Сохранить' : 'Записать'}</button>`;
        if (it) h += `<button class="btn text" data-act="fdrm">Удалить из дневника</button>`;
        return h;
      },
    },

    // ---------------------------------------------------- свой продукт
    fdcx: {
      hue: () => FD_HUE,
      render(p) {
        if (!has(FCAT, p.cat || '')) p.cat = 'dishes';
        const opt = v => (v == null ? '' : v);
        return head('Свой продукт', 'Питание') +
          `<input class="inp" data-f="n" maxlength="60" autocomplete="off" placeholder="Название: «Творог Простоквашино 5%»" value="${esc(p.n || '')}" aria-label="Название продукта">
          <div class="h2"><span>На 100 ${FCAT[p.cat].ml ? 'мл' : 'г'} — с этикетки</span></div>
          <section class="card entry">
            ${numField('fk', 'Калории', 'ккал', opt(p.fk), 10)}
            ${numField('fp', 'Белки', 'г', opt(p.fp), 1, true)}
            ${numField('ff', 'Жиры', 'г', opt(p.ff), 1, true)}
            ${numField('fc', 'Углеводы', 'г', opt(p.fc), 1, true)}
          </section>
          <div class="h2"><span>Категория</span></div>
          <div class="tags">${FOOD.cats.map(c => `<button class="tag${p.cat === c.id ? ' on' : ''}" data-act="fdcxcat" data-v="${c.id}">${c.e} ${c.title}</button>`).join('')}</div>
          <button class="btn" data-act="fdcxsave">Сохранить продукт</button>`;
      },
    },

    // ---------------------------------------------------- цели питания
    fdset: {
      hue: () => FD_HUE,
      render(p) {
        const C = S.fcfg;
        if (!p.init) Object.assign(p, { init: 1, kcal: C.kcal, gp: C.p, gf: C.fa, gc: C.c, sex: C.sex, age: C.age, ht: C.ht, wt: C.wt, act: C.act, aim: C.aim });
        const seg = (k, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="${String(p[k]) === String(v) ? 'on' : ''}" data-act="fdcalc" data-k="${k}" data-v="${v}">${l}</button>`).join('')}</div>`;
        return head('Цели питания', 'Питание') + trOver('food', trOn('food') ? trFoodTxt(trPack().food) : '') +
          `<div class="h2"><span>Посчитать под себя</span></div>
          ${seg('sex', [['m', 'Мужчина'], ['f', 'Женщина']])}
          <section class="card entry" style="margin-top:10px">
            ${numField('age', 'Возраст', 'лет', p.age, 1)}
            ${numField('ht', 'Рост', 'см', p.ht, 1)}
            ${numField('wt', 'Вес', 'кг', p.wt, 0.5, true)}
          </section>
          <div class="h2"><span>Активность</span></div>
          ${seg('act', [[1, 'Сижу'], [2, '1–3 трен.'], [3, '3–5 трен.'], [4, 'Каждый день']])}
          <div class="h2"><span>Цель</span></div>
          ${seg('aim', [[-1, 'Сбросить'], [0, 'Держать'], [1, 'Набрать']])}
          <section class="card calcres" id="fdCalc">${calcHtml(p)}</section>
          <button class="btn" data-act="fdcalcset">Поставить эти цели</button>
          <p class="hint">Формула Миффлина — Сан Жеора с поправкой на активность: ориентир, а не назначение врача.
            Сброс — минус 15%, набор — плюс 10%. Белок: 1,6–2 г на кг веса.</p>
          <div class="h2"><span>Цели на день — вручную</span></div>
          <section class="card entry">
            ${numField('kcal', 'Калории', 'ккал', p.kcal, 50)}
            ${numField('gp', 'Белки', 'г', p.gp, 5)}
            ${numField('gf', 'Жиры', 'г', p.gf, 5)}
            ${numField('gc', 'Углеводы', 'г', p.gc, 10)}
            <button class="btn ghost" data-act="fdgoals">Сохранить цели</button>
          </section>
          <div class="h2"><span>Вода в день</span></div>
          <div class="seg">${FOOD.water.map(v => `<button class="${C.water === v ? 'on' : ''}" data-act="fdwgoal" data-v="${v}">${fmtL(v)}</button>`).join('')}</div>
          <p class="hint">Вес, рост и возраст хранятся только в облаке Telegram на твоём аккаунте — нужны для расчёта.</p>
          ${dataCard()}`;
      },
    },
    // ==================================================== ТРЕНЕРЫ (демо)
    // ---------------------------------------------------- каталог
    trlist: {
      hue: trHue,
      render() {
        let h = head('Тренеры', 'Демо');
        h += `<p class="hint lead">Так будет выглядеть каталог. Тренер здесь вымышленный — чтобы потрогать, как всё работает.</p>`;
        h += Object.values(TRAINER).map(T => `
          <button class="card trcardbtn" data-act="go" data-to="trcard" data-id="${esc(T.id)}">
            <div class="trc-top">${trAva(T, 'lg')}
              <div class="row-main"><div class="row-t">${esc(T.name)}${T.demo ? '<span class="trtag">демо</span>' : ''}</div><div class="row-s">${esc(T.tag)}</div></div>
              <span class="chev">${svg(IC.chevron, 18)}</span>
            </div>
            <div class="chips">${T.form.map(([v, l]) => `<span class="chip">${esc(v)} <small>${esc(l)}</small></span>`).join('')}</div>
            <div class="trc-price"><span>${esc(T.pack.program.t)} · ${T.pack.program.weeks} недель</span><b>${fmtK(T.price)} ⭐</b></div>
          </button>`).join('');
        return h;
      },
    },

    // ---------------------------------------------------- карточка тренера
    trcard: {
      hue: trHue,
      render(p) {
        const T = TRAINER[p.id];
        if (!T) return head('Не найдено');
        const P = T.pack, mine = !!(S.tr && S.tr.id === T.id && myTr());
        const nm = Object.keys(P.media).length;
        let h = head(esc(T.name), T.demo ? 'Тренеры · демо' : 'Тренеры');
        h += `<section class="card trhero">${trAva(T, 'xl')}
          <div class="row-main"><div class="trhero-t">${esc(T.tag)}</div><div class="row-s wrap">${T.clients} ${plural(T.clients, ['клиент', 'клиента', 'клиентов'])} в Ритме</div></div>
        </section>`;
        h += cellsGrid(T.form);
        h += `<p class="hint lead" style="margin-top:14px">${esc(T.about)}</p>`;
        h += `<div class="h2"><span>Соцсети</span></div><section class="list">${T.soc.map(([n, v]) => `
          <button class="row" data-act="trsoc"><div class="row-main"><div class="row-t">${esc(n)}</div><div class="row-s">${esc(v)}</div></div><span class="chev">${svg(IC.chevron, 18)}</span></button>`).join('')}</section>`;
        h += `<div class="h2"><span>Что входит</span></div><section class="list">
          ${trInc('🏋️', `Программа «${P.program.t}»`, `${P.program.weeks} недель · ${P.program.per} тренировки в неделю`)}
          ${trInc('▶️', 'Видео техники', `${nm} ${plural(nm, P_EX)} — вместо анимации, остальные с анимацией`)}
          ${trInc('🍽', 'Цели питания', trFoodTxt(P.food))}
          ${trInc('🌙', 'Режим сна', `отбой до ${fmtHM(P.sleep.bed)}, сон ${goalLabel(P.sleep.goal)}`)}
          ${trInc('✅', 'Привычки', `${P.habits.length} ${plural(P.habits.length, P_HAB)} на каждый день`)}
        </section>`;
        h += mine
          ? `<button class="btn" data-act="go" data-to="trme">Это твой тренер — открыть</button>`
          : `<button class="btn" data-act="trbuy" data-id="${esc(T.id)}">Доступ на ${T.days} дней · ${fmtK(T.price)} ⭐</button>
            <p class="hint">Оплата звёздами Telegram — карта через приложение не проходит. После оплаты тренер получит уведомление, а ты сам выберешь, что из его плана подключить.</p>`;
        return h;
      },
    },

    // ---------------------------------------------------- подключить план тренера: по разделам
    trconnect: {
      hue: trHue,
      render(p) {
        const T = myTr();
        if (!T) return head('Тренер') + `<div class="empty">Доступа к тренеру сейчас нет.</div>`;
        const P = T.pack, own = S.fcfg;
        if (!p.sel) {
          p.sel = {};
          for (const k of TR_SECS) p.sel[k] = p.fresh || S.tr.on[k] ? 1 : 0;
          p.sel.share = p.fresh ? 0 : S.tr.share;
        }
        const row = (k, e, t, now, was) => `<button class="row trsel" data-act="trsel" data-k="${k}" aria-pressed="${!!p.sel[k]}">
            <span class="meal-e">${e}</span>
            <div class="row-main"><div class="row-t">${t}</div><div class="row-s wrap">${esc(now)}${was ? `<br><span class="trwas">${esc(was)}</span>` : ''}</div></div>
            <span class="tgl${p.sel[k] ? ' on' : ''}"></span>
          </button>`;
        const hs = P.habits.filter(id => has(RHB, id)).map(id => `${RHB[id].e} ${RHB[id].t}`).join(', ');
        let h = head(p.fresh ? 'Подключить план тренера?' : 'Что подключено', esc(T.name));
        h += `<p class="hint lead">Выбери, где жить по плану ${esc(T.gen || T.short)}. Свои цели не стираются, а откладываются: выключишь раздел — они вернутся.</p>`;
        h += `<section class="list">
          ${row('train', '🏋️', 'Тренировки', `Программа «${P.program.t}»: ${P.program.days.map(d => d.t).join(', ')} + видео техники`, 'Без него — свои тренировки и наша анимация')}
          ${row('food', '🍽', 'Питание', trFoodTxt(P.food), `Сейчас твои: ${fmtK(own.kcal)} ккал · Б ${own.p} · Ж ${own.fa} · У ${own.c}`)}
          ${row('sleep', '🌙', 'Сон', `Отбой до ${fmtHM(P.sleep.bed)}, сон ${goalLabel(P.sleep.goal)}`, `Сейчас твоя цель: ${goalLabel(S.slcfg.goal)}`)}
          ${row('rhythm', '✅', 'Ритм дня', hs, 'Добавятся к твоим привычкам')}
        </section>
        <div class="h2"><span>Доступ к записям</span></div>
        <section class="list">${row('share', '👁', 'Тренер видит мои записи', 'Тренировки, сон, питание и привычки — чтобы править план', 'Выключить можно в любой момент')}</section>
        <p class="hint">В демо ничего никуда не отправляется. В боевой версии это отдельное согласие: без него тренер видит только факт покупки.</p>
        <button class="btn" data-act="trapply">${p.fresh ? 'Подключить выбранное' : 'Сохранить'}</button>
        ${p.fresh ? '<button class="btn text muted" data-act="trapply" data-v="none">Пока не надо</button>' : ''}`;
        return h;
      },
    },

    // ---------------------------------------------------- твой тренер
    trme: {
      hue: trHue,
      render() {
        if (!S.tr) return head('Твой тренер') + `<div class="empty">Тренер не подключён.</div><button class="btn" data-act="go" data-to="trlist">К тренерам</button>`;
        const T = TRAINER[S.tr.id], P = T.pack, live = !!myTr();
        let h = head(esc(T.name), `Твой тренер${T.demo ? ' · демо' : ''}`);
        h += `<section class="card trme-top">${trAva(T, 'lg')}
          <div class="row-main"><div class="row-t">${esc(T.tag)}</div><div class="row-s wrap">${live ? `Доступ до ${dateGen(S.tr.until)}` : `Доступ закончился ${dateGen(S.tr.until)}`}</div></div>
        </section>`;
        if (!live) {
          return h + `<p class="hint lead" style="margin-top:14px">Записи на месте, во всех разделах снова твои цели и наша анимация.</p>
            <button class="btn" data-act="trrenew">Продлить · ${fmtK(T.price)} ⭐</button>
            <button class="btn text" data-act="troff">Отключить тренера</button>`;
        }
        h += `<div class="trbell">${svg(IC.bell, 16)}<span>${esc(T.short)} получил уведомление о покупке · ${fmtDay(S.tr.since)}</span></div>`;
        const on = S.tr.on, nx = on.train ? trNext() : -1;
        const st = k => `<span class="badge${on[k] ? '' : ' off'}">${on[k] ? 'вкл' : 'выкл'}</span>`;
        h += `<div class="h2"><span>Программа · ${esc(P.program.t)}</span><span class="h2-r">${on.train ? 'подключена' : 'не подключена'}</span></div>
          <section class="list">${P.program.days.map((d, i) => `
            <button class="row" data-act="go" data-to="trday" data-id="${i}">
              <span class="trdn">${esc(d.t.slice(-1))}</span>
              <div class="row-main"><div class="row-t">${esc(d.s)}</div><div class="row-s${i === nx ? ' on' : ''}">${i === nx ? 'сегодня · ' : ''}${d.ex.length} ${plural(d.ex.length, P_EX)}</div></div>
              <span class="chev">${svg(IC.chevron, 18)}</span>
            </button>`).join('')}
          </section>`;
        h += `<div class="h2"><span>План по разделам</span></div>
          <section class="list">
            <button class="row" data-act="go" data-to="trconnect"><span class="meal-e">🏋️</span><div class="row-main"><div class="row-t">Тренировки</div><div class="row-s">программа + видео техники</div></div>${st('train')}</button>
            <button class="row" data-act="go" data-to="trconnect"><span class="meal-e">🍽</span><div class="row-main"><div class="row-t">Питание</div><div class="row-s">${esc(trFoodTxt(P.food))}</div></div>${st('food')}</button>
            <button class="row" data-act="go" data-to="trconnect"><span class="meal-e">🌙</span><div class="row-main"><div class="row-t">Сон</div><div class="row-s">отбой до ${fmtHM(P.sleep.bed)}, сон ${goalLabel(P.sleep.goal)}</div></div>${st('sleep')}</button>
            <button class="row" data-act="go" data-to="trconnect"><span class="meal-e">✅</span><div class="row-main"><div class="row-t">Привычки</div><div class="row-s">${esc(P.habits.filter(id => has(RHB, id)).map(id => RHB[id].e).join(' '))}</div></div>${st('rhythm')}</button>
          </section>
          <p class="hint">${esc(P.food.note)} ${esc(P.sleep.note)}</p>
          <p class="hint">Тренер ${S.tr.share ? 'видит твои записи — это можно выключить' : 'не видит твоих записей — только факт покупки'}.</p>
          <button class="btn" data-act="go" data-to="trconnect">${svg(IC.sliders, 20)} Что подключено</button>
          <button class="btn ghost" data-act="trmsg">${svg(IC.chat, 20)} Написать ${esc(T.dat || T.short)}</button>
          <button class="btn text" data-act="troff">Отключить демо-тренера</button>`;
        return h;
      },
    },

    // ---------------------------------------------------- день программы тренера
    trday: {
      hue: trHue,
      render(p) {
        const T = myTr(), d = T && T.pack.program.days[+p.id];
        if (!d) return head('Не найдено') + `<div class="empty">Доступа к программе сейчас нет.</div>`;
        let h = head(`${esc(d.t)} — ${esc(d.s.toLowerCase())}`, `${esc(T.pack.program.t)} · ${esc(T.short)}`);
        h += `<section class="list">${d.ex.map(([id, plan]) => {
          const e = REG[id];
          if (!e) return '';
          const it = curItem(id), on = !!(it && it.sets.length);
          const ic = MOVES.has(id) ? `<span class="bmini mvt">${MOVES.svg(id)}</span>` : bodyMini(musOf(e.path));
          const sub = on ? 'Сегодня: ' + it.sets.map(s => setChip(it.t, s)).join(' · ') : `План: ${plan}`;
          return `<button class="row mrow" data-act="go" data-to="ex" data-ex="${esc(id)}" data-path="${esc(e.path)}">
            ${ic}
            <div class="row-main"><div class="row-t">${esc(e.name)}${trMedia(id) ? '<span class="trtag">видео</span>' : ''}</div><div class="row-s${on ? ' on' : ''}">${esc(sub)}</div></div>
            ${on ? `<span class="tick">${svg(IC.check, 18)}</span>` : ''}
            <span class="chev">${svg(IC.chevron, 18)}</span>
          </button>`;
        }).join('')}</section>
        <p class="hint">${esc(T.short)} ведёт по кругу: ${T.pack.program.days.map(x => x.t.slice(-1)).join(' → ')}. Подходы записываешь как обычно — следующий день программы приложение посчитает само.</p>`;
        return h;
      },
    },

    // ==================================================== РИТМ ДНЯ
    // ---------------------------------------------------- хаб: энергия, привычки сегодня, режим
    rhythm: {
      hue: rhHue,
      render() {
        const today = startOfDay(Date.now());
        let h = head('Ритм дня', null, `<button class="iconbtn" data-act="go" data-to="rhhab" aria-label="Привычки">${svg(IC.sliders, 20)}</button>`);
        h += enCard();
        if (!S.rhcfg.hb.length && !trHabitIds().length) {
          h += `<div class="h2"><span>Привычки</span></div>
            <section class="card rhstart">
              <div class="row-t">Собери свои привычки</div>
              <p class="hint" style="margin:4px 0 0">Отмечаешь одним касанием, серии и процент считаю сам. Тренировку, сон, воду и белок отмечу без тебя — по другим разделам.</p>
              <button class="btn" data-act="rhstart">Быстрый старт: 5 привычек</button>
              <button class="btn ghost" data-act="go" data-to="rhcats">Выбрать из списка</button>
            </section>`;
        } else {
          const hs = dayHabits(today), done = hs.filter(x => isDone(x, today)).length;
          h += `<div class="h2"><span>Привычки сегодня</span><span class="h2-r">${hs.length ? `${done} из ${hs.length}` : ''}</span></div>`;
          h += hs.length
            ? `<section class="list">${hs.map(x => habitRow(x, today)).join('')}</section>${done === hs.length ? '<p class="hint">Все привычки на сегодня закрыты 💪</p>' : ''}`
            : `<div class="empty">На сегодня по расписанию привычек нет — отдыхай.</div>`;
        }
        const a = dayAnchors(today), A = rhAnchors();
        const chip = (e, v, usual) => `<span class="chip${v == null ? ' auto' : ''}">${e} ${v != null ? fmtHM(v) : usual != null ? 'обычно ' + fmtHM(usual) : '—'}</span>`;
        const us = k => (A[k] && A[k].n >= 3 ? A[k].avg : null);
        h += `<div class="h2"><span>Режим сегодня</span></div>
          <button class="card rhmode" data-act="go" data-to="rhday">
            <div class="chips">${chip('🌅', a.wake, us('wake'))}${chip('🍳', a.first, us('first'))}${a.train != null ? chip('🏋️', a.train) : ''}${chip('🌙', a.bed, us('bed'))}</div>
            <div class="rhmode-s"><span>Неделя ритма и лента дня</span>${svg(IC.chevron, 18)}</div>
          </button>`;
        const P = enProfile(), act = activeHabits();
        const enSub = P.peak >= 0 ? `пик энергии ${bkLabel(P.peak)}` : P.total ? `${P.total} ${plural(P.total, P_MARK)} за 30 дней` : 'пик и спад за день, что влияет';
        h += `<div class="h2"><span>Подробнее</span></div><section class="list">
          ${linkRow('rhday', 'Режим дня', 'во сколько встаёшь, ешь и ложишься')}
          ${linkRow('rhenergy', 'Энергия', enSub)}
          ${linkRow('rhhab', 'Все привычки', act.length ? `${act.length} ${plural(act.length, P_HAB)}` : 'добавь первые')}
        </section>`;
        return h;
      },
    },

    // ---------------------------------------------------- список привычек
    rhhab: {
      hue: rhHue,
      render() {
        const act = activeHabits(), off = S.rhcfg.hb.filter(x => x.off && hInfo(x));
        let h = head('Привычки', 'Ритм дня');
        h += `<section class="list">${act.map(x => {
          const I = hInfo(x), st = hStats(x), parts = [schedText(x.d)];
          if (st.cur) parts.push(`серия ${st.cur}`);
          if (st.rate != null) parts.push(`30 дней ${st.rate}%`);
          if (I.auto) parts.push('отмечаю сам');
          return hLink(x, parts.join(' · '));
        }).join('')}${addHabitRow()}</section>`;
        if (trHabitIds().length) h += trNote('Привычки с меткой «тренер» назначил тренер');
        if (off.length) h += `<div class="h2"><span>На паузе</span></div><section class="list">${off.map(x => hLink(x, 'серии и история сохранены')).join('')}</section>`;
        h += `<p class="hint">Привычку можно поставить на паузу — история останется. Пропуск по расписанию рвёт серию, выходные дни — нет.</p>`;
        return h + dataCard();
      },
    },

    // ---------------------------------------------------- добавить: категории
    rhcats: {
      hue: rhHue,
      render() {
        let h = head('Добавить привычку', 'Привычки');
        h += `<section class="list">${RHYTHM.cats.map(c => {
          const n = c.items.filter(([id]) => { const x = findH(id); return x && !x.off; }).length;
          return `<button class="row" data-act="rhgo" data-to="rhcat" data-cat="${c.id}">
            <span class="meal-e">${c.e}</span>
            <div class="row-main"><div class="row-t">${c.title}</div><div class="row-s${n ? ' on' : ''}">${n ? `в списке: ${n} из ${c.items.length}` : esc(c.sub)}</div></div>
            <span class="chev">${svg(IC.chevron, 18)}</span>
          </button>`;
        }).join('')}</section>
        <section class="list" style="margin-top:12px">
          <button class="row add" data-act="go" data-to="rhcx">
            <span class="ico sm">${svg(IC.plus, 18)}</span>
            <div class="row-main"><div class="row-t">Своя привычка</div><div class="row-s">Название, значок и дни недели</div></div>
          </button>
        </section>`;
        return h;
      },
    },

    // ---------------------------------------------------- категория привычек
    rhcat: {
      hue: rhHue,
      render(p) {
        const c = RHCAT[p.cat];
        if (!c) return head('Не найдено');
        let h = head(c.title, 'Добавить привычку');
        h += `<section class="list">${c.items.map(([id, e, t, auto]) => {
          const x = findH(id), on = x && !x.off;
          const sub = on ? 'в списке' : x ? 'на паузе — вернуть' : auto ? 'отмечу сам по другим разделам' : 'каждый день';
          return `<button class="row" data-act="rhadd" data-id="${id}">
            <span class="meal-e">${e}</span>
            <div class="row-main"><div class="row-t">${esc(t)}</div><div class="row-s${on ? ' on' : ''}">${sub}</div></div>
            <span class="tick">${svg(on ? IC.check : IC.plus, on ? 18 : 20)}</span>
          </button>`;
        }).join('')}</section>`;
        h += `<p class="hint">${c.id === 'fuel'
          ? 'Эти привычки отмечаются сами — по записям сна и питания. Забыл записать — отметь день вручную.'
          : 'Касание — добавить на каждый день. Дни недели поменяешь в самой привычке.'}</p>`;
        return h;
      },
    },

    // ---------------------------------------------------- своя привычка
    rhcx: {
      hue: rhHue,
      render(p) {
        if (p.e == null) { p.e = RHYTHM.emoji[0]; p.d = ALL_DAYS; p.n = ''; }
        return head('Своя привычка', 'Привычки') +
          `<input class="inp" id="rhName" data-f="n" maxlength="40" autocomplete="off" enterkeyhint="done"
            placeholder="Например: позвонить родителям" value="${esc(p.n)}" aria-label="Название привычки">
          <div class="h2"><span>Значок</span></div>
          <div class="emo">${RHYTHM.emoji.map(e => `<button class="${p.e === e ? 'on' : ''}" data-act="rhcxe" data-v="${e}" aria-pressed="${p.e === e}">${e}</button>`).join('')}</div>
          <div class="h2"><span>По каким дням</span></div>
          ${daysPick(p.d, 'rhcxday')}
          <button class="btn" data-act="rhcxsave">Добавить привычку</button>`;
      },
    },

    // ---------------------------------------------------- одна привычка
    rhh: {
      hue: rhHue,
      render(p) {
        const x = findH(p.id), I = x && hInfo(x);
        if (!I) return head('Не найдено') + `<div class="empty">Привычка удалена.</div>`;
        const st = hStats(x);
        let h = head(`${esc(I.e)} ${esc(I.t)}`, x.off ? 'На паузе' : I.cat ? RHCAT[I.cat].title : 'Своя привычка');
        h += cellsGrid([[st.cur, `${plural(st.cur, P_DAY)} подряд`], [st.best, 'лучшая серия'], [st.rate != null ? st.rate + '%' : '—', 'за 30 дней']]);
        if (I.auto) h += `<p class="hint">Отмечается сама, ${AUTO_TXT[I.auto]}. Забыл записать — отметь день вручную.</p>`;
        h += `<div class="h2"><span>5 недель</span></div>${hGrid(x)}
          <p class="hint">Касание по дню — отметить или снять отметку.</p>`;
        if (x.tr) return h + trNote('Назначил тренер — каждый день; убрать можно в «Твой тренер»');
        h += `<div class="h2"><span>По каким дням</span></div>${daysPick(x.d, 'rhdays')}`;
        h += x.off
          ? `<button class="btn" data-act="rhpause">Вернуть в список</button>`
          : `<button class="btn ghost" data-act="rhpause">Поставить на паузу</button>`;
        h += `<button class="btn text" data-act="rhdel">Удалить привычку</button>`;
        return h;
      },
    },

    // ---------------------------------------------------- энергия: сегодня, профиль дня, что влияет
    rhenergy: {
      hue: rhHue,
      render() {
        const today = startOfDay(Date.now()), r = rhDay(today);
        let h = head('Энергия', 'Ритм дня') + enCard();
        const addPast = `<button class="row add" data-act="rhopen" data-k="check" data-day="${today}">
            <span class="ico sm">${svg(IC.plus, 18)}</span>
            <div class="row-main"><div class="row-t">Отметить за другое время</div><div class="row-s">Забыл — укажи, во сколько</div></div>
          </button>`;
        h += `<div class="h2"><span>Сегодня</span>${r && r.e.length ? `<span class="h2-r">${r.e.length} ${plural(r.e.length, P_MARK)}</span>` : ''}</div>
          <section class="list">${r ? r.e.map((x, i) => checkRow(today, x, i)).join('') : ''}${addPast}</section>`;
        const P = enProfile();
        h += `<div class="h2"><span>Профиль дня · 30 дней</span></div>`;
        if (P.total >= 6 && P.days >= 3) {
          h += P.peak >= 0
            ? `<p class="hint lead">Пик — <b>${bkLabel(P.peak)}</b>, спад — <b>${bkLabel(P.low)}</b>. Сложное ставь на пик, рутину — на спад.</p>`
            : `<p class="hint lead">Энергия ровная весь день — явного пика пока нет.</p>`;
          h += enChart(P);
        } else {
          h += `<div class="empty">Отмечай энергию 3–4 раза в день: утром, днём, вечером. Через пару дней здесь появятся твой пик и спад${P.total ? ` — сейчас ${P.total} из 6 отметок` : ''}.</div>`;
        }
        const F = enFactors();
        h += `<div class="h2"><span>Что влияет на энергию</span></div>`;
        if (F.n < 7) {
          h += `<div class="empty">Нужна неделя с отметками энергии — сейчас ${F.n} из 7 ${plural(7, P_DAY)}.<br>Потом сравню дни: после хорошего сна и без, с тренировкой и без, с привычками и без.</div>`;
        } else if (F.rows.length) {
          h += `<section class="list">${F.rows.map(x => `<div class="row fx">
              <span class="fx-e">${esc(x.e)}</span>
              <div class="row-main"><div class="row-t">${esc(x.t)}</div><div class="row-s">${x.n} ${plural(x.n, P_DAY)} · ${x.src}</div></div>
              ${enBadge(x.d)}
            </div>`).join('')}</section>
            <p class="hint">Сравниваю среднюю энергию в дни с фактором и без него, по шкале 1–5. Это подсказка, а не диагноз: чем больше отметок, тем точнее.</p>`;
        } else {
          h += `<div class="empty">Пока не с чем сравнить — нужно хотя бы 3 дня с фактором и 3 без.</div>`;
        }
        if (F.n >= 7 && F.wait.length) {
          h += `<p class="hint">Копим данные: ${F.wait.map(w => `${w.e} ${esc(w.t.toLowerCase())} — ${w.n} из 3`).join(' · ')}</p>`;
        }
        return h;
      },
    },

    // ---------------------------------------------------- отметка энергии за другое время / правка
    rhcheck: {
      hue: rhHue,
      render(p) {
        const today = sameDay(p.day, Date.now());
        let h = head(p.i != null ? 'Изменить отметку' : 'Отметить энергию', 'Энергия');
        h += `<section class="card entry">
          <div class="field">
            <div class="field-l">День</div>
            <div class="daystep">
              <button type="button" data-act="rhckday" data-d="-1" aria-label="День раньше">${svg(IC.back, 20)}</button>
              <b>${dayLabel(p.day)}</b>
              <button type="button" data-act="rhckday" data-d="1" aria-label="День позже"${today ? ' disabled' : ''}>${svg(IC.chevron, 20)}</button>
            </div>
          </div>
          ${timeField('t', 'Время', p.t)}
        </section>
        <div class="h2"><span>Энергия</span></div>
        <div class="feel q5">${EN.map((x, i) => `<button class="${p.e === i + 1 ? 'on' : ''}" data-act="rhck" data-k="e" data-v="${i + 1}" aria-pressed="${p.e === i + 1}"><span class="e">${x.e}</span>${x.t}</button>`).join('')}</div>
        <div class="h2"><span>Настроение</span></div>
        <div class="feel q5">${MOOD.map((x, i) => `<button class="${p.o === i + 1 ? 'on' : ''}" data-act="rhck" data-k="o" data-v="${i + 1}" aria-pressed="${p.o === i + 1}"><span class="e">${x.e}</span>${x.t}</button>`).join('')}</div>
        <button class="btn" data-act="rhcksave">${p.i != null ? 'Сохранить' : 'Записать'}</button>`;
        if (p.i != null) h += `<button class="btn text" data-act="rhckdel">Удалить отметку</button>`;
        return h;
      },
    },

    // ---------------------------------------------------- режим дня: неделя ритма, лента дня, якоря
    rhday: {
      hue: rhHue,
      render(p) {
        if (p.day == null) p.day = startOfDay(Date.now());
        const today = sameDay(p.day, Date.now());
        let h = head('Режим дня', 'Ритм дня');
        h += `<div class="h2 first-h2"><span>Неделя ритма</span><span class="h2-r">касание — день</span></div>${rhChart(p.day)}`;
        h += `<div class="h2"><span>Лента дня</span></div>
          <div class="dayhead daystep">
            <button type="button" data-act="rhdstep" data-d="-1" aria-label="День раньше">${svg(IC.back, 20)}</button>
            <b>${dayLabel(p.day)}</b>
            <button type="button" data-act="rhdstep" data-d="1" aria-label="День позже"${today ? ' disabled' : ''}>${svg(IC.chevron, 20)}</button>
          </div>`;
        h += timeline(p.day);
        h += `<div class="h2"><span>Якоря режима · 14 дней</span></div>${anchorsHtml()}`;
        return h;
      },
    },
  };

  // ======================================================== действия
  function rhMask(cur, d) { // дни недели привычки: кнопка дня переключает, «Будни»/«Выходные» ставят набор
    const m = d.m != null && d.m !== '' ? +d.m : cur ^ (1 << +d.v);
    if (!(Number.isInteger(m) && m >= 1 && m <= ALL_DAYS)) { if (m === 0) warn('Хотя бы один день в неделю'); return 0; }
    return m;
  }
  const ACT = {
    back,
    go(d) { H.tap(); go(d.to, { path: d.path, ex: d.ex, id: d.id }); },
    hub() { H.tap(); reset([HOME(), TRAIN_HUB()]); },
    soon(d) { H.tap(); toast(`«${d.t}» строим следующим разделом`); },
    // карта мышц: разворот без перерисовки — иначе анимация оборвётся
    bside(d, el) {
      if (d.v !== 'front' && d.v !== 'back') return;
      if (d.v === bodySide) return;
      H.soft();
      bodySide = d.v;
      const fl = view.querySelector('.bflip');
      if (fl) fl.classList.toggle('back', bodySide === 'back');
      for (const b of el.parentNode.children) b.classList.toggle('on', b === el);
    },
    bmus(d, el) {
      if (!has(MUS_PATH, d.m) || bodyGo) return;
      H.tap();
      const face = el.closest('svg');
      if (face) for (const x of face.querySelectorAll(`[data-m="${d.m}"]`)) x.classList.add('hit');
      bodyGo = setTimeout(() => { bodyGo = null; go('node', { path: MUS_PATH[d.m] }); }, 190);
    },
    add() { addSet(top().p); },
    delset(d, el) {
      if (!el.classList.contains('arm')) {
        H.tap();
        el.classList.add('arm');
        el.textContent = 'Удалить';
        setTimeout(() => { if (el.isConnected) { el.classList.remove('arm'); el.innerHTML = svg(IC.x, 18); } }, 4000);
        return;
      }
      delSet(top().p.ex, +d.i);
    },
    lvl(d) {
      const p = top().p;
      const e = exInfo(p.ex);
      const t = (curItem(p.ex) || {}).t || e.type;
      const v = {};
      for (const f of TF[t]) v[f] = (view.querySelector(`input[data-f="${f}"]`) || {}).value;
      draft[p.ex] = Object.assign(draft[p.ex] || {}, v, { lvl: +d.v });
      H.soft();
      redraw();
    },
    rest(d) {
      if (!rest) return;
      const delta = +d.d;
      if (!delta) { stopRest(); return; }
      rest.end += delta * 1000;
      rest.total = Math.max(5, rest.total + delta);
      saveRest();
      H.soft();
      tick();
    },
    feel(d) { top().p.feel = +d.v; top().p.note = ($('#note') || {}).value; H.soft(); redraw(); },
    save() {
      const p = top().p;
      const w = finishSession(p.feel, ($('#note') || {}).value || '');
      H.ok();
      if (w) reset([HOME(), TRAIN_HUB(), { name: 'workout', p: { id: w.id, fresh: true } }]);
      else reset([HOME(), TRAIN_HUB()]);
    },
    async discard() {
      if (!(await ask('Отменить тренировку? Все подходы этой тренировки удалятся.'))) return;
      S.cur = null;
      Store.saveCur(null);
      stopRest();
      reset([HOME(), TRAIN_HUB()]);
      toast('Тренировка отменена');
    },
    async delw(d) {
      if (!(await ask('Удалить тренировку из истории? Вернуть будет нельзя.'))) return;
      S.workouts = S.workouts.filter(w => w.id !== d.id);
      Store.removeWorkout(d.id);
      back();
      toast('Тренировка удалена');
    },
    cxtype(d) { const p = top().p; p.type = d.v; p.name = ($('#cxName') || {}).value; H.soft(); redraw(); },
    cxsave() {
      const p = top().p;
      const name = (($('#cxName') || {}).value || '').trim();
      if (!name) return warn('Как называется упражнение?');
      const n = NODE[p.path];
      const c = { id: 'c' + uid(), name: name.slice(0, 60), type: p.type || (n && n._type) || 'w', path: p.path };
      S.cx.push(c);
      Store.saveCx(S.cx);
      indexCustom();
      H.ok();
      stack.pop();
      go('ex', { ex: c.id, path: c.path });
    },
    async delcx() {
      const id = top().p.ex;
      if (!(await ask('Убрать упражнение из списка? Записанные тренировки с ним останутся в истории.'))) return;
      S.cx = S.cx.filter(c => c.id !== id);
      Store.saveCx(S.cx);
      delete REG[id];
      back();
    },
    cfg(d) { S.cfg[d.k] = +d.v; Store.saveCfg(S.cfg); H.soft(); redraw(); },

    // ---------- сон
    slhub() { H.tap(); reset([HOME(), SLEEP_HUB()]); },
    slbed() {
      S.slcur = { id: uid(), bed: Date.now() };
      Store.saveSleepCur(S.slcur);
      H.ok();
      toast('Спокойной ночи 🌙 Утром нажми «Проснулся»');
      redraw();
    },
    slwake() { if (!S.slcur) return; H.tap(); go('slrec', recLive()); },
    async slcancel() {
      if (!(await ask('Отменить отбой? Этот сон не запишется.'))) return;
      S.slcur = null;
      Store.saveSleepCur(null);
      redraw();
    },
    slnew() { H.tap(); go('slrec', recNew()); },
    sledit(d) { const n = findN(d.id); if (n) { H.tap(); go('slrec', recFrom(n)); } },
    slkind(d) { const p = top().p; grab(p); p.nap = +d.v ? 1 : 0; H.soft(); redraw(); },
    slday(d) {
      const p = top().p;
      grab(p);
      const nd = atMin(p.day, 0, +d.d);
      if (nd > startOfDay(Date.now())) return;
      p.day = nd;
      H.soft();
      redraw();
    },
    slq(d) { const p = top().p; grab(p); p.q = p.q === +d.v ? 0 : +d.v; H.soft(); redraw(); },
    sllat(d) { const p = top().p; grab(p); p.lat = p.lat === +d.v ? 0 : +d.v; H.soft(); redraw(); },
    slaw(d) { const p = top().p; grab(p); p.aw = p.aw === +d.v ? null : +d.v; H.soft(); redraw(); },
    sltag(d) {
      const p = top().p;
      grab(p);
      if (!has(STAG, d.v)) return;
      p.tags = p.tags.includes(d.v) ? p.tags.filter(t => t !== d.v) : [...p.tags, d.v];
      H.soft();
      redraw();
    },
    async slsave() {
      const p = top().p;
      grab(p);
      const win = slWindow(p);
      if (!win) return warn('Укажи отбой и подъём');
      const dur = win.wake - win.bed;
      if (win.wake > Date.now() + 5 * 6e4) return warn('Подъём ещё не наступил — проверь день и время');
      if (dur < 10 * 6e4) return warn('Меньше 10 минут — проверь время');
      if (dur > 20 * 3600e3) return warn('Больше 20 часов — проверь время');
      const id = p.id || (p.live && S.slcur ? S.slcur.id : uid());
      const n = { id, bed: win.bed, wake: win.wake };
      if (p.nap) n.nap = 1;
      if (p.q) n.q = p.q;
      if (!p.nap && p.lat) n.lat = p.lat;
      if (!p.nap && p.aw != null) n.aw = p.aw;
      const tags = p.nap ? [] : p.tags.filter(t => has(STAG, t));
      if (tags.length) n.tags = tags;
      const note = String(p.note || '').trim().slice(0, 300);
      if (note) n.note = note;
      const clash = S.nights.find(x => x.id !== id && x.bed < n.wake && x.wake > n.bed);
      if (clash && !(await ask(`Уже есть сон ${fmtTime(clash.bed)}–${fmtTime(clash.wake)} (${fmtDay(clash.wake)}). Заменить его этой записью?`))) return;
      const touched = [mKey(n.wake)];
      const old = findN(id);
      if (old) touched.push(mKey(old.wake));
      if (clash) touched.push(mKey(clash.wake));
      S.nights = S.nights.filter(x => x.id !== id && x !== clash);
      S.nights.push(n);
      S.nights.sort((a, b) => b.wake - a.wake);
      persistMonths(touched);
      if (p.live) { S.slcur = null; Store.saveSleepCur(null); }
      H.ok();
      reset([HOME(), SLEEP_HUB(), { name: 'night', p: { id, fresh: !p.id } }]);
    },
    async sldel(d) {
      const n = findN(d.id);
      if (!n || !(await ask('Удалить запись сна? Вернуть будет нельзя.'))) return;
      S.nights = S.nights.filter(x => x.id !== n.id);
      persistMonths([mKey(n.wake)]);
      back();
      toast('Запись удалена');
    },
    slgoal(d) {
      const g = +d.v;
      if (!SLEEP.goals.includes(g)) return;
      S.slcfg.goal = g;
      Store.saveSleepCfg(S.slcfg);
      H.soft();
      redraw();
    },

    // ---------- питание
    fdgo(d) {
      H.tap();
      const cp = top().p;
      const p = { day: cp.day != null ? cp.day : startOfDay(Date.now()), m: d.m ? +d.m : cp.m || mealByTime() };
      if (d.id) p.id = d.id;
      if (d.cat) p.cat = d.cat;
      else if (d.to === 'fdcx' && cp.cat) p.cat = cp.cat;
      if (d.i != null && d.i !== '') p.i = +d.i;
      go(d.to, p);
    },
    fdday(d) {
      const p = top().p;
      const nd = atMin(p.day, 0, +d.d);
      if (nd > startOfDay(Date.now())) return;
      p.day = nd;
      H.soft();
      redraw();
    },
    fdpick(d) {
      const day = +d.day;
      if (!numIn(day, TS_MIN, TS_MAX) || day > Date.now()) return;
      top().p.day = startOfDay(day);
      H.soft();
      redraw();
      window.scrollTo(0, 0);
    },
    fdwater(d) {
      const p = top().p;
      const r = dayRec(p.day, true);
      r.w = Math.max(0, Math.min(20000, r.w + (+d.d || 0)));
      saveDay(p.day);
      if (+d.d > 0) H.tap(); else H.soft();
      redraw();
    },
    fdmeal(d) { const p = top().p; p.m = +d.v; H.soft(); redraw(); },
    fdgram(d) { top().p.g = +d.v; H.soft(); redraw(); },
    fdsave() {
      const p = top().p;
      const P = REGF[p.id];
      if (!P) return;
      const g = Math.round(num(p.g));
      if (!(g >= 1 && g <= 5000)) return warn(P.ml ? 'Сколько миллилитров?' : 'Сколько грамм?');
      const r = dayRec(p.day, true);
      if (p.i != null) {
        const it = r.i[p.i];
        if (!it || it.id !== p.id) return;
        it.g = g;
        it.m = p.m;
      } else r.i.push({ m: p.m, t: nowMinFor(p.day, p.m), id: P.id, g });
      saveDay(p.day);
      H.ok();
      toast(`${P.n}: ${g} ${unitG(P)} · ${fmtK((P.k * g) / 100)} ккал`);
      if (p.i != null) back();
      else { backTo('fdadd'); top().p.q = ''; redraw(); }
    },
    fdqadd(d) { // «+» у недавних: добавить с прошлой порцией в одно касание
      const p = top().p;
      const P = REGF[d.id];
      const g = Math.round(+d.g);
      if (!P || !(g >= 1 && g <= 5000)) return;
      dayRec(p.day, true).i.push({ m: p.m, t: nowMinFor(p.day, p.m), id: P.id, g });
      saveDay(p.day);
      H.ok();
      toast(`${P.n}: ${g} ${unitG(P)} · ${fmtK((P.k * g) / 100)} ккал`);
      redraw();
    },
    async fdrm() {
      const p = top().p;
      const r = dayRec(p.day);
      if (!r || !r.i[p.i] || !(await ask('Удалить запись из дневника?'))) return;
      r.i.splice(p.i, 1);
      saveDay(p.day);
      back();
      toast('Запись удалена');
    },
    async fdhide() {
      const p = top().p;
      const c = S.fcx.find(x => x.id === p.id);
      if (!c || !(await ask('Убрать продукт из списка? Записи с ним останутся в дневнике.'))) return;
      c.h = 1;
      Store.saveFoodCx(S.fcx);
      indexFoodCx();
      back();
    },
    fddone() { H.tap(); backTo('food'); },
    fdqsave() {
      const p = top().p;
      const k = Math.round(num(p.k));
      if (!(k >= 1 && k <= 10000)) return warn('Сколько калорий?');
      const n = String(p.n || '').trim().slice(0, 60) || 'Без названия';
      const pr = num(p.pr);
      const r = dayRec(p.day, true);
      let it;
      if (p.i != null) { it = r.i[p.i]; if (!it || it.id) return; }
      else { it = { t: nowMinFor(p.day, p.m) }; r.i.push(it); }
      Object.assign(it, { m: p.m, n, k });
      if (pr > 0 && pr <= 1000) it.p = round(pr, 1); else delete it.p;
      saveDay(p.day);
      H.ok();
      toast(`${n}: ${fmtK(k)} ккал`);
      if (p.i != null) back();
      else { backTo('fdadd'); top().p.q = ''; redraw(); }
    },
    fdcxcat(d) { if (has(FCAT, d.v)) { top().p.cat = d.v; H.soft(); redraw(); } },
    fdcxsave() {
      const p = top().p;
      const n = String(p.n || '').trim().slice(0, 60);
      if (!n) return warn('Как называется продукт?');
      const k = num(p.fk), pr = num(p.fp) || 0, fa = num(p.ff) || 0, c = num(p.fc) || 0;
      if (!(k >= 0 && k <= 900)) return warn('Калории на 100 г — от 0 до 900');
      if ([pr, fa, c].some(v => v < 0 || v > 100) || pr + fa + c > 100) return warn('Белки + жиры + углеводы — не больше 100 г на 100 г');
      const cx = { id: 'c' + uid(), n, cat: p.cat, k: Math.round(k), p: round(pr, 1), fa: round(fa, 1), c: round(c, 1) };
      S.fcx.push(cx);
      Store.saveFoodCx(S.fcx);
      indexFoodCx();
      H.ok();
      stack.pop();
      go('fdprod', { day: p.day, m: p.m, id: cx.id });
    },
    fdcalc(d) {
      const p = top().p;
      p[d.k] = d.k === 'sex' ? (d.v === 'f' ? 'f' : 'm') : +d.v;
      H.soft();
      redraw();
    },
    fdcalcset() {
      const p = top().p;
      const r = calcGoals(p);
      if (!r) return warn('Заполни возраст, рост и вес');
      S.fcfg = cleanFoodCfg(Object.assign({}, S.fcfg, {
        set: 1, kcal: r.kcal, p: r.p, fa: r.fa, c: r.c,
        sex: p.sex, age: num(p.age), ht: num(p.ht), wt: num(p.wt), act: +p.act, aim: +p.aim,
      }));
      Store.saveFoodCfg(S.fcfg);
      Object.assign(p, { kcal: S.fcfg.kcal, gp: S.fcfg.p, gf: S.fcfg.fa, gc: S.fcfg.c });
      H.ok();
      toast(`Цель: ${fmtK(S.fcfg.kcal)} ккал · белок ${S.fcfg.p} г`);
      redraw();
    },
    fdgoals() {
      const p = top().p;
      const v = { kcal: num(p.kcal), p: num(p.gp), fa: num(p.gf), c: num(p.gc) };
      if (!(v.kcal >= 800 && v.kcal <= 6000)) return warn('Калории — от 800 до 6000');
      if (!(v.p >= 0 && v.p <= 400 && v.fa >= 0 && v.fa <= 300 && v.c >= 0 && v.c <= 900)) return warn('Проверь белки, жиры и углеводы');
      S.fcfg = cleanFoodCfg(Object.assign({}, S.fcfg, v, { set: 1 }));
      Store.saveFoodCfg(S.fcfg);
      H.ok();
      toast('Цели сохранены');
      redraw();
    },
    fdwgoal(d) {
      const v = +d.v;
      if (!FOOD.water.includes(v)) return;
      S.fcfg.water = v;
      Store.saveFoodCfg(S.fcfg);
      H.soft();
      redraw();
    },

    // ---------- ритм дня
    rhgo(d) { H.tap(); go(d.to, { id: d.id, cat: d.cat }); },
    rhnow(d) { // отметка «сейчас»: в течение 20 минут касания правят ту же отметку
      const v = +d.v, k = d.k === 'o' ? 2 : 1;
      if (![1, 2, 3, 4, 5].includes(v)) return;
      const now = Date.now(), day = startOfDay(now), m = minOf(now);
      const r = rhDay(day, true);
      const last = r.e[r.e.length - 1];
      let x = last && m - last[0] >= 0 && m - last[0] <= 20 ? last : null;
      if (!x) {
        if (r.e.length >= 48) return warn('На сегодня отметок хватит');
        x = [m, 0, 0];
        r.e.push(x);
      }
      const off = x[k] === v; // повторное касание — снять
      x[k] = off ? 0 : v;
      if (!x[1] && !x[2]) r.e.splice(r.e.indexOf(x), 1);
      saveRhDay(day);
      if (off) H.soft();
      else { H.tap(); toast(`${k === 1 ? 'Энергия' : 'Настроение'}: ${(k === 1 ? EN : MOOD)[v - 1].t.toLowerCase()} · ${fmtHM(x[0])}`); }
      redraw();
    },
    rhtog(d) {
      const x = findH(d.id), day = +d.day;
      if (!x || numIn(day, TS_MIN, TS_MAX) == null || day > Date.now()) return;
      const I = hInfo(x);
      if (I.auto && autoDone(I.auto, day) && !manualDone(x.id, day)) { H.soft(); return toast('Отмечено само — по записям в приложении'); }
      const r = rhDay(day, true), i = r.h.indexOf(x.id);
      if (i >= 0) { r.h.splice(i, 1); H.soft(); } else { r.h.push(x.id); H.ok(); }
      saveRhDay(day);
      if (i < 0) {
        const hs = dayHabits(day);
        if (hs.length > 1 && hs.every(h => isDone(h, day))) toast('Все привычки на сегодня — есть 💪');
      }
      redraw();
    },
    rhstart() {
      const at = startOfDay(Date.now());
      let n = 0;
      for (const id of RHYTHM.starter) if (has(RHB, id) && !findH(id)) { S.rhcfg.hb.push({ id, d: ALL_DAYS, at }); n++; }
      saveRhCfg();
      H.ok();
      toast(`Добавил ${n} ${plural(n, P_HAB)} — поменять можно в «Привычках»`);
      redraw();
    },
    rhadd(d) {
      if (!has(RHB, d.id)) return;
      const x = findH(d.id);
      if (x && !x.off) { H.tap(); return go('rhh', { id: x.id }); }
      if (x) delete x.off;
      else {
        if (S.rhcfg.hb.length >= 40) return warn('Больше 40 привычек — это уже не привычки, а план на жизнь');
        S.rhcfg.hb.push({ id: d.id, d: ALL_DAYS, at: startOfDay(Date.now()) });
      }
      saveRhCfg();
      H.ok();
      toast(`${x ? 'Вернул' : 'Добавил'}: ${RHB[d.id].t}`);
      redraw();
    },
    rhcxe(d) { if (RH_EMOJI.has(d.v)) { top().p.e = d.v; H.soft(); redraw(); } },
    rhcxday(d) {
      const p = top().p, m = rhMask(p.d, d);
      if (m) { p.d = m; H.soft(); redraw(); }
    },
    rhcxsave() {
      const p = top().p;
      const n = String(p.n || '').trim().slice(0, 40);
      if (!n) return warn('Как называется привычка?');
      if (S.rhcfg.hb.length >= 40) return warn('Больше 40 привычек — это уже не привычки, а план на жизнь');
      const x = { id: 'c' + uid(), d: p.d || ALL_DAYS, at: startOfDay(Date.now()), cx: 1, n, e: RH_EMOJI.has(p.e) ? p.e : RHYTHM.emoji[0] };
      S.rhcfg.hb.push(x);
      saveRhCfg();
      H.ok();
      while (stack.length > 1 && ['rhcx', 'rhcats', 'rhcat'].includes(top().name)) stack.pop();
      go('rhh', { id: x.id });
    },
    rhdays(d) {
      const x = findH(top().p.id);
      if (!x || x.tr) return;
      const m = rhMask(x.d, d);
      if (!m) return;
      x.d = m;
      saveRhCfg();
      H.soft();
      redraw();
    },
    rhpause() {
      const x = findH(top().p.id);
      if (!x || x.tr) return;
      if (x.off) delete x.off; else x.off = 1;
      saveRhCfg();
      H.soft();
      toast(x.off ? 'На паузе — серии сохранены' : 'Снова в списке');
      redraw();
    },
    async rhdel() {
      const x = findH(top().p.id);
      if (!x || x.tr || !(await ask('Удалить привычку? Её серии и проценты пропадут. Если просто надоела — лучше поставь на паузу.'))) return;
      S.rhcfg.hb = S.rhcfg.hb.filter(h => h !== x);
      saveRhCfg();
      back();
      toast('Привычка удалена');
    },
    rhmark(d) { // отметить прошлый день в сетке привычки
      const x = findH(top().p.id), day = +d.day;
      if (!x || numIn(day, TS_MIN, TS_MAX) == null || day > Date.now()) return;
      const I = hInfo(x);
      if (I.auto && autoDone(I.auto, day) && !manualDone(x.id, day)) { H.soft(); return toast('Этот день отмечен сам — по записям'); }
      const r = rhDay(day, true), i = r.h.indexOf(x.id);
      if (i >= 0) r.h.splice(i, 1);
      else {
        r.h.push(x.id);
        if (day < x.at) { x.at = startOfDay(day); saveRhCfg(); } // отметил день до начала — значит, начал раньше
      }
      saveRhDay(day);
      H.soft();
      redraw();
    },
    rhpick(d) {
      const day = +d.day;
      if (numIn(day, TS_MIN, TS_MAX) == null || day > Date.now()) return;
      top().p.day = startOfDay(day);
      H.soft();
      redraw();
    },
    rhdstep(d) {
      const p = top().p, nd = atMin(p.day, 0, +d.d);
      if (nd > startOfDay(Date.now()) || nd < atMin(startOfDay(Date.now()), 0, -400)) return;
      p.day = nd;
      H.soft();
      redraw();
    },
    rhopen(d) { // из ленты дня — в запись нужного раздела
      H.tap();
      if (d.k === 'night' && findN(d.id)) return go('night', { id: d.id });
      if (d.k === 'workout' && findW(d.id)) return go('workout', { id: d.id });
      const day = +d.day;
      if (numIn(day, TS_MIN, TS_MAX) == null) return;
      if (d.k === 'food') return go('food', { day: startOfDay(day) });
      if (d.k !== 'check') return;
      const r = rhDay(day), i = d.i != null && d.i !== '' ? +d.i : null;
      if (i != null) {
        const x = r && r.e[i];
        if (!x) return;
        return go('rhcheck', { day: startOfDay(day), od: startOfDay(day), i, t: fmtHM(x[0]), e: x[1], o: x[2] });
      }
      const t = sameDay(day, Date.now()) ? fmtHM(Math.floor(minOf(Date.now()) / 5) * 5) : '12:00';
      go('rhcheck', { day: startOfDay(day), i: null, t, e: 0, o: 0 });
    },
    rhck(d) {
      const v = +d.v, p = top().p;
      if (![1, 2, 3, 4, 5].includes(v) || (d.k !== 'e' && d.k !== 'o')) return;
      p[d.k] = p[d.k] === v ? 0 : v;
      H.soft();
      redraw();
    },
    rhckday(d) {
      const p = top().p, nd = atMin(p.day, 0, +d.d);
      if (nd > startOfDay(Date.now()) || nd < atMin(startOfDay(Date.now()), 0, -400)) return;
      p.day = nd;
      H.soft();
      redraw();
    },
    rhcksave() {
      const p = top().p, m = parseHM(p.t);
      if (m == null) return warn('Укажи время');
      if (!p.e && !p.o) return warn('Отметь энергию или настроение');
      if (atMin(p.day, m) > Date.now() + 60e3) return warn('Это время ещё не наступило');
      if (p.i != null) { // правка: убираем старую отметку (день мог поменяться)
        const ro = rhDay(p.od);
        if (!ro || !ro.e[p.i]) return;
        ro.e.splice(p.i, 1);
        saveRhDay(p.od);
      }
      const r = rhDay(p.day, true);
      if (r.e.length >= 48) return warn('На этот день отметок хватит');
      r.e.push([m, p.e || 0, p.o || 0]);
      r.e.sort((a, b) => a[0] - b[0]);
      saveRhDay(p.day);
      H.ok();
      toast('Отметка сохранена');
      back();
    },
    async rhckdel() {
      const p = top().p, ro = rhDay(p.od);
      if (!ro || !ro.e[p.i] || !(await ask('Удалить отметку?'))) return;
      ro.e.splice(p.i, 1);
      saveRhDay(p.od);
      back();
      toast('Отметка удалена');
    },

    // ---------- тренер (демо)
    async trbuy(d) {
      const T = TRAINER[d.id];
      if (!T) return;
      if (S.tr && S.tr.id === T.id && myTr()) { H.tap(); return go('trme'); }
      if (!(await ask(`Это демо — оплаты не будет. В боевой версии здесь откроется оплата ${fmtK(T.price)} ⭐ в Telegram, а доступ выдаст сервер. Подключить демо-доступ на ${T.days} дней?`))) return;
      const now = Date.now();
      S.tr = { id: T.id, since: now, until: now + T.days * DAY, on: {}, share: 0, asked: 0, vid: 'tr' };
      Store.saveTrainer(S.tr);
      H.ok();
      toast(`Оплачено (демо) · ${T.short} получил уведомление о новом клиенте`);
      go('trconnect', { fresh: 1 });
    },
    trsel(d, el) { // переключатель без перерисовки — чтобы рычажок доехал
      const p = top().p;
      if (!p.sel || (!TR_SECS.includes(d.k) && d.k !== 'share')) return;
      p.sel[d.k] = p.sel[d.k] ? 0 : 1;
      H.soft();
      el.setAttribute('aria-pressed', String(!!p.sel[d.k]));
      const t = el.querySelector('.tgl');
      if (t) t.classList.toggle('on', !!p.sel[d.k]);
    },
    trapply(d) {
      const p = top().p;
      if (!S.tr || !p.sel) return;
      const none = d.v === 'none';
      S.tr.on = {};
      if (!none) for (const k of TR_SECS) if (p.sel[k]) S.tr.on[k] = 1;
      S.tr.share = !none && p.sel.share ? 1 : 0;
      S.tr.asked = 1;
      Store.saveTrainer(S.tr);
      H.ok();
      const n = Object.keys(S.tr.on).length;
      toast(n ? `Подключено разделов: ${n} из 4 — твои цели отложены, не стёрты` : 'План не подключён — включишь в «Твой тренер»');
      if (p.fresh) reset([HOME(), { name: 'trme', p: {} }]);
      else back();
    },
    trsec(d) {
      if (!S.tr || !TR_SECS.includes(d.k)) return;
      delete S.tr.on[d.k];
      Store.saveTrainer(S.tr);
      H.soft();
      toast('Вернул твои цели — план тренера здесь выключен');
      redraw();
    },
    trvid(d) {
      if (!S.tr || (d.v !== 'tr' && d.v !== 'anim') || S.tr.vid === d.v) return;
      S.tr.vid = d.v;
      Store.saveTrainer(S.tr);
      H.soft();
      redraw();
    },
    trplay() { H.tap(); toast('Демо: тут будет видео тренера — он загрузит его, просто отправив боту'); },
    trsoc() { H.tap(); toast('Демо: ссылки на соцсети тренера никуда не ведут'); },
    trmsg() { H.tap(); toast('Демо: в боевой версии откроется чат с тренером в Telegram'); },
    trrenew() {
      if (!S.tr) return;
      S.tr.until = Date.now() + TRAINER[S.tr.id].days * DAY;
      Store.saveTrainer(S.tr);
      H.ok();
      toast('Продлено (демо) — план тренера снова в разделах');
      redraw();
    },
    async troff() {
      if (!S.tr || !(await ask('Отключить демо-тренера? Его план уйдёт из разделов, твои цели и все записи останутся.'))) return;
      S.tr = null;
      Store.saveTrainer(null);
      H.soft();
      reset([HOME()]);
      toast('Тренер отключён — всё как было');
    },

    // ---------- замер формы
    fzstart() { H.tap(); fzT = null; fzDone = null; go('fzq', fzNew()); },
    fzset(d) {
      const p = top().p;
      if (!p.v) return;
      const k = d.k, v = d.v;
      if (k === 'sex' && (v === 'm' || v === 'f')) p.v.sex = v;
      else if (k === 'per' && [2, 3, 4, 5].includes(+v)) p.v.per = +v;
      else if (k === 'place' && FIT.PLACES.some(x => x[0] === v)) p.v.place = v;
      else if (k === 'goal' && FIT.GOALS.some(x => x[0] === v)) p.v.goal = v;
      else if (k === 'pv' && (v === 'floor' || v === 'knee')) p.v.pv = v;
      else return;
      H.soft();
      redraw();
    },
    fznext() {
      const p = top().p, v = p.v, id = FZ_STEPS[p.step];
      if (id === 'body') {
        for (const k of ['age', 'ht', 'wt']) {
          const x = num(v[k]);
          if (!(x >= FZ_LIM[k][0] && x <= FZ_LIM[k][1])) return warn(FZ_LIM[k][2]);
        }
        const w = num(v.waist);
        if (String(v.waist == null ? '' : v.waist).trim() !== '' && !(w >= 40 && w <= 250)) return warn('Талия — от 40 до 250 см, или оставь пустой');
      } else if (id === 'plan') {
        if (!v.place) return warn('Где будешь заниматься?');
        if (!v.goal) return warn('Какая цель?');
      } else if (id === 'pulse') {
        const b = num(v.pulse30);
        if (!(b >= 15 && b <= 110)) return warn('Впиши, сколько ударов насчитал за 30 секунд, или пропусти');
        v.pulse = Math.round(b * 2);
      } else {
        const T = FIT.TEST[id], x = num(v[id]);
        if (!(x >= 0 && x <= T.max)) return warn('Впиши результат или нажми «' + (T.opt || 'Пропустить') + '»');
      }
      fzT = null; fzDone = null;
      if (p.step === FZ_STEPS.length - 1) return fzSave(p);
      H.tap();
      p.step++;
      draw('push');
    },
    fzskip() {
      const p = top().p, id = FZ_STEPS[p.step];
      if (!FIT.TEST[id]) return;
      delete p.v[id];
      if (id === 'pulse') { delete p.v.pulse; delete p.v.pulse30; }
      fzT = null; fzDone = null;
      if (p.step === FZ_STEPS.length - 1) return fzSave(p);
      H.soft();
      p.step++;
      draw('push');
    },
    fzgo() {
      const id = FZ_STEPS[top().p.step], T = FIT.TEST[id];
      if (!T || !['timer', 'watch', 'pulse'].includes(T.kind)) return;
      H.tap();
      fzDone = null;
      fzT = { id, kind: T.kind, at: Date.now() + (T.kind === 'watch' ? 5000 : 3000), dur: T.kind === 'watch' ? 0 : (T.kind === 'pulse' ? 30 : T.sec) * 1000 };
      redraw();
    },
    fzstop() {
      if (!fzT) return;
      const p = top().p;
      if (fzT.kind === 'watch' && Date.now() > fzT.at) {
        p.v.plank = Math.round((Date.now() - fzT.at) / 1000);
        fzDone = fzT.id;
        H.ok();
      } else H.soft();
      fzT = null;
      redraw();
    },

    // ---------- подписка
    pay() { H.tap(); go('pay'); },
    buy() {
      const inv = S.pay.inv;
      if (inTG && ver('6.1') && inv) {
        try {
          tg.openInvoice('https://t.me/$' + inv, status => {
            if (status === 'paid') {
              S.paidNow = true;
              H.ok();
              toast(fzFirst() ? 'Оплачено ✓ Бот прислал новый ключ — дальше открывай Ритм из его сообщения или кнопкой меню'
                : 'Оплачено ✓ Начни со стартового замера — 10 минут, и программа под тебя');
              reset([HOME()]);
            } else if (status === 'failed') warn('Оплата не прошла. Попробуй ещё раз или напиши /paysupport в боте');
          });
          return;
        } catch (e) { /* старый клиент — через бота */ }
      }
      openBot('pay');
    },
    repass() { H.tap(); openBot(''); },

    export() {
      const data = JSON.stringify({
        app: 'ritm', v: 2, exported: new Date().toISOString(),
        workouts: S.workouts, current: S.cur, custom: S.cx, settings: S.cfg,
        sleep: { nights: S.nights, current: S.slcur, settings: S.slcfg },
        food: { months: S.fmon, custom: S.fcx, settings: S.fcfg },
        rhythm: { months: S.rmon, habits: S.rhcfg },
        trainer: S.tr,
        fitcheck: S.fz,
      });
      const fdays = Object.values(S.fmon).reduce((a, m) => a + Object.keys(m).length, 0);
      const done = () => toast(`Скопировано: ${S.workouts.length} ${plural(S.workouts.length, P_W)}, ${S.nights.length} ${plural(S.nights.length, P_REC)} сна, ${fdays} ${plural(fdays, ['день', 'дня', 'дней'])} питания`);
      const fallback = () => {
        const ta = document.createElement('textarea');
        ta.value = data; document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { warn('Не вышло скопировать'); }
        ta.remove();
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(data).then(done, fallback);
      else fallback();
    },
  };

  document.addEventListener('click', e => {
    const step = e.target.closest('[data-step]');
    if (step) { if (e.detail === 0) stepField(step.dataset.f, +step.dataset.step); return; } // клавиатура
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const fn = has(ACT, el.dataset.act) ? ACT[el.dataset.act] : null;
    if (fn) { e.preventDefault(); if (gated(el.dataset.act, el.dataset)) return; fn(el.dataset, el); }
  });

  // кнопки ± : тап — шаг, удержание — быстро крутит
  let hold = null;
  const stopHold = () => { clearTimeout(hold); hold = null; };
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-step]');
    if (!b || e.button > 0) return;
    e.preventDefault();
    const f = b.dataset.f, dir = +b.dataset.step;
    stepField(f, dir);
    let speedMs = 120;
    const rep = () => { stepField(f, dir); speedMs = Math.max(45, speedMs * 0.9); hold = setTimeout(rep, speedMs); };
    stopHold();
    hold = setTimeout(rep, 420);
  });
  ['pointerup', 'pointercancel'].forEach(ev => window.addEventListener(ev, stopHold, true));
  window.addEventListener('blur', stopHold);

  // ввод цифр: запоминаем черновик, выделяем при фокусе, Enter — спрятать клавиатуру
  view.addEventListener('input', e => {
    const f = e.target.dataset && e.target.dataset.f;
    const cur = top();
    if (f && f.startsWith('fz_') && cur.name === 'fzq') {
      cur.p.v[f.slice(3)] = e.target.value;
      if (f === 'fz_pulse30') { const b = num(e.target.value), box = $('#fzBpm'); if (box) box.textContent = b > 0 ? `= ${Math.round(b * 2)} уд/мин` : ''; }
      return;
    }
    if (e.target.id === 'fdq' && cur.name === 'fdadd') { // поиск продукта: обновляем только результаты
      cur.p.q = e.target.value;
      const box = $('#fdRes');
      if (box) box.innerHTML = addBody(cur.p);
      return;
    }
    if (f && FD_FORMS.has(cur.name)) {
      cur.p[f] = e.target.value;
      if (cur.name === 'fdprod' && f === 'g') {
        const P = REGF[cur.p.id], g = num(e.target.value), box = $('#fdSum');
        if (P && box) box.innerHTML = portionHtml(P, g);
        view.querySelectorAll('.gchips .chip').forEach(c => c.classList.toggle('on', +c.dataset.v === g));
      }
      if (cur.name === 'fdset') { const box = $('#fdCalc'); if (box) box.innerHTML = calcHtml(cur.p); }
      return;
    }
    if (f && RH_FORMS.has(cur.name)) { cur.p[f] = e.target.value; return; } // своя привычка, время отметки
    if (f && cur.name === 'slrec') { // отбой/подъём: считаем длительность на лету, без перерисовки
      cur.p[f] = e.target.value;
      const out = $('#slDur');
      if (out) out.innerHTML = durText(cur.p);
      return;
    }
    if (!f || cur.name !== 'ex') return;
    const e2 = exInfo(cur.p.ex);
    const t = (curItem(cur.p.ex) || {}).t || e2.type;
    draft[cur.p.ex] = Object.assign({}, draft[cur.p.ex] || valuesFor(cur.p.ex, t), { [f]: e.target.value });
  });
  const FD_FORMS = new Set(['fdprod', 'fdquick', 'fdcx', 'fdset']);
  const RH_FORMS = new Set(['rhcx', 'rhcheck']);
  // выделяем всё только в числовых полях — название продукта при фокусе не трогаем
  view.addEventListener('focusin', e => {
    const t = e.target;
    if (t.dataset && t.dataset.f && (t.inputMode === 'numeric' || t.inputMode === 'decimal')) setTimeout(() => t.select(), 0);
  });
  view.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) e.target.blur(); });

  // ======================================================== тик: часы, отдых, док
  let dockMode = null;
  function tick() {
    const now = Date.now();
    fzTick(now);
    if (rest && !rest.done && now >= rest.end) {
      rest.done = true; rest.doneAt = now; saveRest();
      H.ok(); buzz();
    }
    if (rest && rest.done && now - rest.doneAt > 4500) { rest = null; saveRest(); }

    const scr = top() && top().name;
    let mode = '';
    if (rest) mode = rest.done ? 'restdone' : 'rest';
    else if (S.cur && S.cur.items.length && !['session', 'finish', 'workout', 'train'].includes(scr)) mode = 'session';
    else if (S.slcur && !['sleep', 'slrec'].includes(scr)) mode = 'sleep';

    if (mode !== dockMode) {
      dockMode = mode;
      dock.hidden = !mode;
      dock.className = 'dock' + (mode === 'restdone' ? ' done' : '');
      dock.style.cssText = hueVars(mode === 'sleep' ? SL_HUE : sessionHue());
      if (mode === 'rest') {
        dock.innerHTML = `<div class="dock-prog"><i></i></div><div class="dock-row">
          <div class="dock-main"><div class="clock" id="restT"></div><div class="dock-l">Отдых</div></div>
          <button class="dock-btn" data-act="rest" data-d="-15">−15</button>
          <button class="dock-btn" data-act="rest" data-d="15">+15</button>
          <button class="dock-btn main" data-act="rest" data-d="0">Хватит</button>
        </div>`;
      } else if (mode === 'restdone') {
        dock.innerHTML = `<div class="dock-row"><div class="dock-main"><div class="clock">Погнали!</div><div class="dock-l">Отдых окончен — следующий подход</div></div></div>`;
      } else if (mode === 'session') {
        dock.innerHTML = `<button class="dock-row" data-act="go" data-to="session">
          <span class="dot-live"></span>
          <div class="dock-main"><div class="clock" data-since="${S.cur.start}"></div><div class="dock-l" id="dockSub"></div></div>
          <span class="dock-btn main">Тренировка</span>
        </button>`;
      } else if (mode === 'sleep') {
        dock.innerHTML = `<div class="dock-row">
          <span class="dock-ico">${svg(IC.moon, 22)}</span>
          <div class="dock-main"><div class="clock" data-since="${S.slcur.bed}"></div><div class="dock-l">Спишь с ${fmtTime(S.slcur.bed)}</div></div>
          <button class="dock-btn main" data-act="slwake">Проснулся</button>
        </div>`;
      } else dock.innerHTML = '';
    }
    if (mode === 'rest') {
      const left = (rest.end - now) / 1000;
      $('#restT').textContent = fmtClock(Math.ceil(left));
      $('.dock-prog i', dock).style.width = Math.min(100, 100 * (1 - left / rest.total)) + '%';
    } else if (mode === 'session') {
      const st = stats(S.cur);
      $('#dockSub').textContent = `${st.ex} упр · ${st.sets} подх`;
    }
    document.querySelectorAll('[data-since]').forEach(el => { el.textContent = fmtClock((now - +el.dataset.since) / 1000); });
  }

  // ======================================================== тема и Telegram
  function applyTheme() {
    const light = inTG ? tg.colorScheme === 'light' : window.matchMedia('(prefers-color-scheme: light)').matches;
    document.documentElement.dataset.theme = light ? 'light' : 'dark';
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    if (inTG) {
      try { if (ver('6.9')) { tg.setHeaderColor(bg); tg.setBackgroundColor(bg); } } catch (e) {}
      try { if (ver('7.10')) tg.setBottomBarColor(bg); } catch (e) {}
    }
  }

  // ======================================================== старт
  applyTheme();
  applyState(Store.load());
  if (tg) {
    tg.ready();
    if (inTG) {
      tg.expand();
      if (ver('7.7')) tg.disableVerticalSwipes(); // чтобы скролл в зале не сворачивал приложение
      if (ver('6.1')) tg.BackButton.onClick(back);
      tg.onEvent('themeChanged', () => { applyTheme(); redraw(); });
    }
  }
  if (!inTG) window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { applyTheme(); redraw(); });

  // куда открыть: ?s=train|sleep|food|rhythm (кнопка бота), start_param (t.me/бот/app?startapp=sleep), #sleep (браузер)
  const startParam = (inTG && tg.initDataUnsafe && tg.initDataUnsafe.start_param)
    || new URLSearchParams(location.search).get('s') || location.hash.slice(1);
  stack.push(HOME());
  // утром, если с вечера нажат «Ложусь спать», — сразу к кнопке «Проснулся»
  if (startParam === 'fz') stack.push({ name: 'fz', p: {} });
  else if (startParam === 'pay') stack.push({ name: 'pay', p: {} });
  else if (startParam === 'food') stack.push(FOOD_HUB());
  else if (startParam === 'rhythm') stack.push(RH_HUB());
  else if (startParam === 'sleep' || (S.slcur && startParam !== 'train')) stack.push(SLEEP_HUB());
  else if (startParam === 'train' || (S.cur && S.cur.items.length)) stack.push(TRAIN_HUB());
  draw(null);

  Store.onError(() => toast('Облако не ответило — сохранено на телефоне, дошлю позже'));
  loadPass().then(() => { if (S.pass) redraw(); }).catch(() => {});
  Store.sync().then(async st => { if (st) { applyState(st); await loadPass().catch(() => {}); redraw(); } }).catch(() => {});
  if (!inTG && location.hostname === 'localhost') window.__dev = { S, access, verifyPass, loadPass, redraw, reset, go, HOME };

  setInterval(tick, 250);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
})();
