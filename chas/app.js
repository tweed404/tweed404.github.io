/* Слабый час — приложение.
 * Тест (10 вопросов) → карта часов и тип покупателя → «Импульс»: отметка «захотелось купить»,
 * три вопроса перед оплатой, пауза на сутки, счётчик «не потратил», карта 7×24 по отметкам.
 * Экраны — функции в SCREENS, действия — ACT по data-act. Без сборки, без сервера.
 */
(() => {
  'use strict';
  const tg = window.Telegram && window.Telegram.WebApp;
  const inTG = !!(tg && tg.initData);
  const FROM_DOOR = /[?&]from=dver(&|$)/.test(location.search);  // открыли из хаба «За дверью» — «назад» с первого экрана ведёт туда
  const ver = v => !!(tg && tg.isVersionAtLeast && tg.isVersionAtLeast(v));
  const C = window.Chas;
  const view = document.getElementById('view');

  // ===== Настройки. Ссылки — только сюда. =====
  const CONFIG = {
    door: 'https://t.me/tweed404door_bot?start=chas',   // «за дверью»: бот Твида с меткой «chas»
    share: 'https://t.me/tweed404door_bot?start=chas',  // что уходит другу вместе с результатом
    pauseH: 24,                                         // пауза на импульс, часов
    mapMin: 5,                                          // со скольких отметок карта «твоя», а не по тесту
    // ── подписка. Решает бот-дверь (chas.py): он подписывает ключ, приложение только проверяет подпись.
    bot: 'tweed404door_bot',
    pub: 'BIJIQTvi7l9ONK2LGsDHa7qigpl4Gl5glaLQi8lEqbgDvsXojmIdw8jw88qZzWXN+n1gGVBn5SyH17rdYytsTY8=', // data/chas_pub.txt бота
    trialDays: 30,                                      // если ключа нет (открыли не из бота) — месяц от теста
    price: 250,                                         // для показа, если ключа нет; настоящая цена — в ключе
    graceDays: 2,                                       // запас после конца оплаченного периода (продление приходит не мгновенно)
  };
  const DAY = 864e5;

  const TRIG = [
    ['ad', 'Реклама / пуш'], ['sale', 'Скидка / таймер'], ['blog', 'Блогер / друг'],
    ['call', 'Звонок / сообщение'], ['tired', 'Устал, «заслужил»'], ['bored', 'Скучно'], ['need', 'Правда нужно'],
  ];
  const TRIG_N = Object.fromEntries(TRIG);
  const TRIG_TYPE = { sale: 'pressure', call: 'pressure', blog: 'social', tired: 'reward', bored: 'bored' };
  const STATE = ['Устал', 'Нормально', 'Бодр'];
  const CHECK = [
    'Хотел это до того, как увидел?',
    'Без таймера, карты и подписки цена всё ещё ок?',
    'Купил бы это за ту же цену через неделю?',
  ];
  const DOW = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  const DOW_V = ['в понедельник', 'во вторник', 'в среду', 'в четверг', 'в пятницу', 'в субботу', 'в воскресенье'];
  const RISK = ['var(--r0)', 'var(--r1)', 'var(--r2)', 'var(--r3)', 'var(--r4)'];

  // ===== состояние
  const S = { test: null, items: [], cfg: {}, res: null, ans: {}, draft: null, seg: null, mview: null, cell: null,
    pass: null,       // проверенный ключ от бота: { u, t, x, d, p } (время — unix-секунды)
    paidNow: false }; // только что оплатил внутри приложения (до нового ключа от бота — на эту сессию)
  let stack = [];

  // ===== мелочи
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => Math.round(n || 0).toLocaleString('ru-RU') + ' ₽';
  const plural = (n, f) => { const a = Math.abs(n) % 100, b = a % 10; return a > 10 && a < 20 ? f[2] : b > 1 && b < 5 ? f[1] : b === 1 ? f[0] : f[2]; };
  const two = n => String(n).padStart(2, '0');
  const dow = ts => (new Date(ts).getDay() + 6) % 7;
  const hourOf = ts => new Date(ts).getHours();
  const hm = ts => { const d = new Date(ts); return two(d.getHours()) + ':' + two(d.getMinutes()); };
  const mkey = ts => { const d = new Date(ts); return 'im_' + d.getFullYear() + '_' + two(d.getMonth() + 1); };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const sod = ts => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
  function dayName(ts) {
    const t = sod(Date.now()), d = sod(ts);
    if (d === t) return 'Сегодня';
    if (d === t - 864e5) return 'Вчера';
    return new Date(ts).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'short' });
  }
  function left(ms) {
    if (ms <= 0) return 'сутки прошли';
    const h = Math.ceil(ms / 36e5);
    if (ms >= 36e5) return 'ещё ' + h + ' ' + plural(h, ['час', 'часа', 'часов']);
    const m = Math.max(1, Math.ceil(ms / 6e4));
    return 'ещё ' + m + ' мин';
  }

  const vib = {
    tap() { try { if (ver('6.1')) tg.HapticFeedback.impactOccurred('light'); } catch (e) {} },
    soft() { try { if (ver('6.1')) tg.HapticFeedback.selectionChanged(); } catch (e) {} },
    ok() { try { if (ver('6.1')) tg.HapticFeedback.notificationOccurred('success'); } catch (e) {} },
  };
  let toastT = 0;
  function toast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => el.classList.remove('on'), 2800);
  }
  function ask(msg, cb) {
    if (inTG && ver('6.2')) tg.showConfirm(msg, ok => { if (ok) cb(); });
    else if (window.confirm(msg)) cb();
  }
  function openLink(url) {
    if (inTG && /^https:\/\/t\.me\//.test(url)) { try { tg.openTelegramLink(url); return; } catch (e) {} }
    if (inTG) { try { tg.openLink(url); return; } catch (e) {} }
    window.open(url, '_blank', 'noopener');
  }

  // ===== данные
  function apply(st) {
    S.test = st.test && st.test.a ? st.test : null;
    S.items = (st.items || []).filter(it => it && it.id && it.at && it.s > 0);
    S.cfg = st.cfg || {};
    S.res = S.test ? C.score(S.test.a) : null;
    if (S.res && !S.seg) S.seg = S.res.head ? S.res.head.d : 'wd';
  }
  function saveMonthOf(ts) {
    const k = mkey(ts);
    const arr = S.items.filter(it => mkey(it.at) === k).sort((a, b) => a.at - b.at);
    Store.saveMonth(k, arr);
  }
  function upsert(it) {
    const i = S.items.findIndex(x => x.id === it.id);
    if (i >= 0) S.items[i] = it; else S.items.push(it);
    S.items.sort((a, b) => b.at - a.at);
    saveMonthOf(it.at);
  }
  function removeItem(id) {
    const it = S.items.find(x => x.id === id);
    if (!it) return;
    S.items = S.items.filter(x => x.id !== id);
    saveMonthOf(it.at);
  }
  const waiting = () => S.items.filter(it => it.r === 'wait').sort((a, b) => a.u - b.u);
  const saved = () => S.items.reduce((s, it) => s + (it.r === 'skip' ? it.s : 0), 0);

  function decide(it, r) {
    if (it.r === 'wait') it.p = 1;
    it.r = r; it.d = Date.now(); delete it.u;
    upsert(it);
  }

  // ===== доступ. Тест, результат, «не потратил» и история — бесплатно всегда.
  // «Импульс» (новые отметки) и карта по отметкам — пробный месяц, дальше подписка в звёздах.
  // Кто сколько оплатил, решает бот: он подписывает ключ (ECDSA P-256), здесь только проверка подписи.
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const b64u = s => b64(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  let pubKey = null;
  async function verifyPass(str) {
    const m = typeof str === 'string' && str.length < 800 && /^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(str);
    if (!m) return null;
    let body, d;
    try { body = b64u(m[1]); d = JSON.parse(new TextDecoder().decode(body)); } catch (e) { return null; }
    if (!d || ![d.u, d.t, d.x].every(v => typeof v === 'number')) return null;
    // ключ выдан одному аккаунту Telegram; вне Telegram не действует (кроме localhost — для проверки)
    const me = inTG && tg.initDataUnsafe && tg.initDataUnsafe.user ? tg.initDataUnsafe.user.id : null;
    if (me !== d.u && !(!inTG && location.hostname === 'localhost')) return null;
    const subtle = window.crypto && window.crypto.subtle;
    if (!subtle) return d; // древний WebView без WebCrypto: проверить нечем, адрес кнопки там не подменить
    try {
      if (!pubKey) pubKey = await subtle.importKey('raw', b64(CONFIG.pub), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      return (await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pubKey, b64u(m[2]), body)) ? d : null;
    } catch (e) { return null; }
  }
  /** Ключ из адреса (кнопка бота) или сохранённый — берём самый свежий, сохраняем к себе. */
  async function loadPass() {
    const qs = new URLSearchParams(location.search);
    const qp = qs.get('p'), qi = qs.get('i');
    let changed = false;
    if (qi && /^[A-Za-z0-9_-]{8,128}$/.test(qi) && S.cfg.inv !== qi) { S.cfg.inv = qi; changed = true; }
    let best = null;
    for (const s of [qp, S.cfg.pass]) {
      if (!s) continue;
      const d = await verifyPass(s);
      if (d && (!best || (d.i || 0) > (best.d.i || 0))) best = { s, d };
    }
    if (best && S.cfg.pass !== best.s) { S.cfg.pass = best.s; changed = true; }
    S.pass = best ? best.d : null;
    if (changed) Store.saveCfg(S.cfg);
  }
  function access() {
    const now = Date.now(), P = S.pass;
    const price = P && P.p ? P.p : CONFIG.price;
    const days = P && typeof P.d === 'number' ? P.d : CONFIG.trialDays;
    if (!S.test) {  // теста ещё нет: оплатил сразу — подписка идёт, иначе «пока ничего»
      const pe = P && P.x ? P.x * 1000 : 0;
      if (S.paidNow) return { st: 'paid', until: Math.max(pe, now + 30 * DAY), price, days };
      if (pe && now < pe + CONFIG.graceDays * DAY) return { st: 'paid', until: pe, price, days };
      return { st: 'none', price, days };
    }
    // месяц — от теста; но с ключом бота не раньше первого открытия и не позже чем через месяц после него
    // (иначе «стёр данные — прошёл тест заново — ещё месяц» работал бы бесконечно)
    const start = P ? Math.min(Math.max(S.test.at, P.t * 1000), P.t * 1000 + days * DAY) : S.test.at;
    const trialEnd = start + days * DAY;
    const paidEnd = P && P.x ? P.x * 1000 : 0;
    const paidOn = paidEnd && now < paidEnd + CONFIG.graceDays * DAY;
    if (S.paidNow) return { st: 'paid', until: Math.max(paidEnd, now + 30 * DAY), price, days };
    if (paidOn && paidEnd >= trialEnd) return { st: 'paid', until: paidEnd, price, days };
    if (now < trialEnd) return { st: 'trial', until: trialEnd, left: Math.max(1, Math.ceil((trialEnd - now) / DAY)), price, days };
    if (paidOn) return { st: 'paid', until: paidEnd, price, days };
    return { st: 'locked', was: paidEnd ? 'paid' : 'trial', price, days };
  }
  const isOpen = () => { const s = access().st; return s === 'trial' || s === 'paid'; };
  const dateLong = ts => new Date(ts).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  const daysW = n => n + ' ' + plural(n, ['день', 'дня', 'дней']);

  // ===== статистика по отметкам
  function stats() {
    const it = S.items;
    const n = it.length;
    const cell = Array.from({ length: 7 }, () => new Array(24).fill(0));
    const cellSum = Array.from({ length: 7 }, () => new Array(24).fill(0));
    const byH = new Array(24).fill(0), byD = new Array(7).fill(0), byG = {}, typ = {};
    let st0 = 0, stN = 0, sum = 0, paused = 0, pausedSkip = 0;
    for (const x of it) {
      const d = dow(x.at), h = hourOf(x.at);
      cell[d][h]++; cellSum[d][h] += x.s; byH[h]++; byD[d]++; sum += x.s;
      if (x.g) byG[x.g] = (byG[x.g] || 0) + 1;
      if (x.st != null) { stN++; if (x.st === 0) st0++; }
      if (x.p && x.r !== 'wait') { paused++; if (x.r === 'skip') pausedSkip++; }
      // на кого похож по отметкам
      if (h >= 22 || h < 4) typ.night = (typ.night || 0) + 1;
      if (TRIG_TYPE[x.g]) typ[TRIG_TYPE[x.g]] = (typ[TRIG_TYPE[x.g]] || 0) + 1;
      if (x.g === 'ad' && d >= 5 && h >= 11 && h < 19) typ.bored = (typ.bored || 0) + 1;
    }
    // пик по часу со сглаживанием соседей
    let peakH = -1, best = 0;
    for (let h = 0; h < 24; h++) {
      const v = byH[h] + 0.5 * (byH[(h + 23) % 24] + byH[(h + 1) % 24]);
      if (v > best) { best = v; peakH = h; }
    }
    const maxD = Math.max(...byD);
    const peakD = maxD >= 2 && byD.filter(v => v === maxD).length === 1 ? byD.indexOf(maxD) : -1;
    const gs = Object.entries(byG).sort((a, b) => b[1] - a[1]);
    const topG = gs.length && gs[0][0] !== 'need' ? gs[0] : gs.find(g => g[0] !== 'need') || null;
    const ts = Object.entries(typ).sort((a, b) => b[1] - a[1]);
    const mx = Math.max(0, ...cell.flat());
    const lv = cell.map(r => r.map(c => (c ? Math.max(1, Math.min(4, Math.ceil((4 * c) / mx))) : 0)));
    return {
      n, cell, cellSum, lv, peakH, peakD, topG, sum, avg: n ? sum / n : 0,
      tired: stN >= 3 ? { k: st0, n: stN } : null,
      paused, pausedSkip,
      seen: n >= 7 && ts.length && ts[0][1] >= 3 ? ts[0][0] : null,
    };
  }
  function insight(st) {
    if (st.n < 3) return '';
    const parts = [];
    let first = 'Чаще всего тебя ловят';
    if (st.peakH >= 0) first += ' около ' + two(st.peakH) + ':00';
    if (st.peakD >= 0) first += ', ' + DOW_V[st.peakD];
    parts.push(first + '.');
    if (st.topG) parts.push('Толкает чаще всего «' + TRIG_N[st.topG[0]] + '».');
    if (st.tired && st.tired.k * 2 >= st.tired.n) parts.push('В ' + st.tired.k + ' из ' + st.tired.n + ' раз ты был уставшим.');
    return parts.join(' ');
  }

  // ===== графика
  const P = (cx, cy, r, a) => { const t = ((a - 90) * Math.PI) / 180; return [+(cx + r * Math.cos(t)).toFixed(2), +(cy + r * Math.sin(t)).toFixed(2)]; };
  function sector(cx, cy, r0, r1, a0, a1) {
    const [x0, y0] = P(cx, cy, r1, a0), [x1, y1] = P(cx, cy, r1, a1), [x2, y2] = P(cx, cy, r0, a1), [x3, y3] = P(cx, cy, r0, a0);
    const L = a1 - a0 > 180 ? 1 : 0;
    return `M${x0} ${y0}A${r1} ${r1} 0 ${L} 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 ${L} 0 ${x3} ${y3}Z`;
  }
  /** Циферблат на 24 часа: сектор = час, цвет = риск, штриховка = сон, латунная дуга = слабый час. */
  function dial(lv, asleep, core, anim) {
    const cx = 140, cy = 140;
    let s = '';
    for (let h = 0; h < 24; h++) {
      const z = asleep && asleep(h);
      const fill = z ? 'url(#hz)' : RISK[lv ? lv[h] : 0];
      s += `<path class="s" style="--i:${h}" d="${sector(cx, cy, 84, 118, h * 15 + 0.9, (h + 1) * 15 - 0.9)}" fill="${fill}"/>`;
    }
    if (core) {
      const a0 = core.a * 15, a1 = (core.b <= core.a ? core.b + 24 : core.b) * 15;
      s += `<path d="${sector(cx, cy, 123, 128, a0 + 0.9, a1 - 0.9)}" fill="var(--gold)"/>`;
    }
    for (let h = 0; h < 24; h += 3) {
      const [x, y] = P(cx, cy, 71, h * 15);
      const big = h % 6 === 0;
      s += `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-family="ui-monospace,Consolas,monospace" font-size="${big ? 12 : 9}" font-weight="700" fill="${big ? 'var(--mute)' : 'var(--dim)'}">${two(h)}</text>`;
    }
    // стрелки всегда на 13:37
    const [hx, hy] = P(cx, cy, 46, (13 + 37 / 60) * 15), [mx, my] = P(cx, cy, 60, (37 / 60) * 360);
    s += `<g stroke="var(--gold)" stroke-linecap="round" opacity=".6"><line x1="${cx}" y1="${cy}" x2="${hx}" y2="${hy}" stroke-width="3.5"/><line x1="${cx}" y1="${cy}" x2="${mx}" y2="${my}" stroke-width="2"/></g>`;
    s += `<circle cx="${cx}" cy="${cy}" r="6" fill="var(--gold)"/><circle cx="${cx}" cy="${cy}" r="2.2" fill="var(--bg)"/>`;
    return `<svg class="dial dialw${anim ? ' anim' : ''}" viewBox="0 0 280 280" role="img" aria-label="Сутки по часам: чем ярче сектор, тем проще тебе продать">
      <defs><pattern id="hz" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="#171513"/><rect width="2" height="5" fill="#2a2622"/></pattern></defs>${s}</svg>`;
  }
  /** Карта недели 7×24. lv[d][h] — 0..4, zz(d,h) — сон (только для карты по тесту). */
  function heat(lv, zz, mini, sel) {
    let s = '<div class="dl"></div>';
    for (let h = 0; h < 24; h++) s += `<div class="hl">${h % 6 === 0 ? two(h) : ''}</div>`;
    for (let d = 0; d < 7; d++) {
      s += `<div class="dl">${DOW[d]}</div>`;
      for (let h = 0; h < 24; h++) {
        const z = zz && zz(d, h);
        const on = sel && sel.d === d && sel.h === h ? ' sel' : '';
        s += mini
          ? `<i class="c ${z ? 'z' : 'l' + lv[d][h]}"></i>`
          : `<button class="c ${z ? 'z' : 'l' + lv[d][h]}${on}" data-act="cell" data-d="${d}" data-h="${h}" aria-label="${DOW[d]} ${two(h)}:00"></button>`;
      }
    }
    return `<div class="hm${mini ? ' mini' : ''}" role="img" aria-label="Неделя по часам: чем ярче клетка, тем чаще">${s}</div>`;
  }
  const legend = withSleep => `<div class="legend">меньше <i style="background:var(--r1)"></i><i style="background:var(--r2)"></i><i style="background:var(--r3)"></i><i style="background:var(--r4)"></i> больше${withSleep ? '<span class="gap"></span><i class="hatch"></i> сон' : ''}</div>`;

  // карта недели по тесту
  const testLv = () => Array.from({ length: 7 }, (_, d) => S.res.map[d < 5 ? 'wd' : 'we'].slice());
  const testZz = () => (d, h) => S.res.asleep(d < 5 ? 'wd' : 'we', h);

  // ===== шапки
  const top = (title) => {
    const bk = !inTG && stack.length > 1 ? '<button class="back" data-act="back" aria-label="Назад">‹</button>' : '';
    return `<header class="top">${bk}${title ? `<span class="ttl">${title}</span>` : '<span class="logo">За дверью · Слабый час</span>'}<span class="clock">13:37</span></header>`;
  };

  // ===== экраны
  const SCREENS = {
    intro() {
      // Вход: главная кнопка — подписка; «Попробовать бесплатно» — маленькая в углу → тест → месяц бесплатно.
      // Оплатил, а теста ещё нет — подписка уже идёт, осталось пройти тест.
      const a = access(), paid = a.st === 'paid';
      const cta = paid ? '<button class="btn gold big" data-act="start">Пройти тест</button>'
        : inTG ? `<button class="btn gold big" data-act="buy">Оформить за ${a.price} ⭐ в месяц</button>`
          : '<button class="btn gold big" data-act="repass">Оформить в Telegram</button>';
      return `${top()}
        <section class="intro">
          ${paid ? '' : '<div class="corner"><button class="tryfree" data-act="start">Попробовать бесплатно</button></div>'}
          <div class="dialw">${dial(null, null, null, false)}</div>
          <h1>В котором часу тебе проще всего продать?</h1>
          ${paid
            ? `<p class="lead">Подписка до ${dateLong(a.until)}. Осталось пройти тест — 10 вопросов, пара минут.</p>`
            : `<p class="lead">Тест покажет твои красные часы, тип покупателя и три правила под тебя. «Импульс» ловит покупки в слабый час: пауза на сутки — и решаешь на холодную.</p>`}
          <div class="btns">${cta}</div>
          <p class="fine">${paid ? '' : 'Звёзды Telegram, раз в 30 дней. Отменить можно в любой момент. '}Ответы остаются у тебя: в Telegram — в твоём облаке Telegram, в браузере — на этом устройстве. Никуда не отправляются.</p>
        </section>`;
    },

    q(p) {
      const i = p.i, q = C.Q[i];
      const bar = C.Q.map((_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('');
      const opts = q.o.map((o, k) => `<button class="opt${S.ans[q.id] === k ? ' on' : ''}" data-act="ans" data-k="${k}">${esc(o.x)}</button>`).join('');
      const bk = i > 0 || stack.length > 1 ? '<button class="back" data-act="qback" aria-label="Назад">‹</button>' : '';
      return `<header class="top">${inTG ? '' : bk}<span class="qn">${i + 1} / ${C.Q.length}</span></header>
        <div class="prog">${bar}</div>
        <h2>${esc(q.t)}</h2>
        <div class="opts">${opts}</div>`;
    },

    res(p) {
      const r = S.res;
      if (!r) return SCREENS.intro();
      const T = C.TYPES[r.type];
      const d = S.seg || 'wd';
      const core = r.head && r.head.d === d ? r.head.core : (r.wins.find(w => w.d === d) || {}).core || null;
      const chips = r.wins.map(w => `<span class="chip"><i></i>${C.DAYS[w.d]} · ${C.span(w)}</span>`).join('')
        + (r.payday ? '<span class="chip"><i></i>1–3 дня после зарплаты</span>' : '');
      const second = r.second ? `<p class="second">и немного «${esc(C.TYPES[r.second].n)}»</p>` : '';
      const head = core ? `Слабый час${d === 'we' ? ' в выходные' : ' в будни'}<b>${C.span(core)}</b>` : `${d === 'we' ? 'В выходные' : 'В будни'} ярких окон нет<b>—</b>`;
      const riskBar = [0, 1, 2].map(k => `<i class="${k <= r.risk ? 'on' : ''}"></i>`).join('');
      return `${top()}
        <div class="res">
          <div class="res-k">Твой тип</div>
          <h1>${T.ic} ${esc(T.n)}</h1>${second}
          <div style="text-align:center"><div class="seg" role="tablist">
            <button class="${d === 'wd' ? 'on' : ''}" data-act="seg" data-v="wd" role="tab">Будни</button>
            <button class="${d === 'we' ? 'on' : ''}" data-act="seg" data-v="we" role="tab">Выходные</button>
          </div></div>
          <div class="dialbox">${dial(r.map[d], h => r.asleep(d, h), core, p.fresh && !p.drawn)}</div>
          ${legend(true)}
          <p class="headline">${head}</p>
          <div class="chips">${chips}</div>
          <div class="card tweed"><p style="margin:0">${esc(T.why)}</p></div>
          <div class="card">
            <div class="row"><span class="card-k">Насколько тебя легко продать</span><span class="sp"></span><b>${r.riskName}</b></div>
            <div class="risk">${riskBar}</div>
          </div>
          <h3>Три правила под тебя</h3>
          <ol class="rules">${T.rules.map(x => `<li>${esc(x)}</li>`).join('')}</ol>
          <div class="btns">
            <button class="btn gold" data-act="share">Поделиться результатом</button>
            ${p.fresh ? '<button class="btn line" data-act="home">Проверить на себе — «Импульс»</button>' : ''}
            <button class="btn text" data-act="door">Больше о том, как тебе продают, — за дверью</button>
          </div>
          <p class="fine">Карта — по твоим ответам, а не по чужой статистике. Отмечай настоящие импульсы в «Импульсе» — и она станет точнее.</p>
          ${p.fresh ? `<p class="fine">Тест и результат — бесплатно всегда. «Импульс» и карта по отметкам — ${daysW(access().days)} бесплатно, дальше ${access().price} ⭐ в месяц.</p>` : ''}
        </div>`;
    },

    home() {
      if (!S.res) return SCREENS.intro();
      const st = stats();
      const sv = saved();
      const now = Date.now();
      const w = waiting();
      const T = C.TYPES[S.res.type];
      const sub = st.n
        ? `${st.n} ${plural(st.n, ['импульс', 'импульса', 'импульсов'])} отмечено · не купил ${S.items.filter(x => x.r === 'skip').length}`
        : 'Захотелось что-то купить — отметь. Отложишь на сутки и не купишь — сумма ляжет сюда.';
      const waitHtml = w.length ? `<div class="sec-h"><h3>На паузе</h3></div>` + w.map(it => {
        const due = now >= it.u;
        return `<div class="card${due ? ' due' : ''}">
          <div class="item"><div class="it-b"><div class="it-t">${esc(it.w || TRIG_N[it.g] || 'Покупка')}</div>
            <div class="it-s">${due ? 'Сутки прошли. Ещё нужно?' : left(it.u - now) + ' · захотелось ' + dayName(it.at).toLowerCase() + ' в ' + hm(it.at)}</div></div>
            <div class="it-m">${money(it.s)}</div></div>
          <div class="pair"><button class="btn line" data-act="rbuy" data-id="${esc(it.id)}">Купил</button><button class="btn ${due ? 'gold' : 'line'}" data-act="rskip" data-id="${esc(it.id)}">Уже не нужно</button></div>
        </div>`;
      }).join('') : '';
      const a = access();
      const locked = a.st === 'locked';
      const mine = st.n >= CONFIG.mapMin && !locked;
      const ins = insight(st);
      const strip = a.st === 'trial'
        ? `<button class="strip${a.left <= 3 ? ' warn' : ''}" data-act="pay"><span>Бесплатный месяц · ещё ${daysW(a.left)}</span><span class="strip-r">${a.left <= 3 ? 'Продлить' : 'Подписка'} ›</span></button>`
        : a.st === 'paid' ? `<button class="strip ok" data-act="pay"><span>Подписка до ${dateLong(a.until)}</span><span class="strip-r">›</span></button>` : '';
      const act = locked
        ? `<div class="card lock tweed"><div class="card-k">🔒 ${a.was === 'paid' ? 'Подписка закончилась' : 'Бесплатный месяц закончился'}</div>
            <p>Тест, «не потратил» и все твои отметки остаются с тобой. Чтобы отмечать новые импульсы и видеть карту по ним — подписка.</p>
            <button class="btn gold" data-act="pay">Продолжить за ${a.price} ⭐ в месяц</button></div>`
        : '<button class="btn gold big" data-act="log">⚡ Захотелось купить</button>';
      return `${top()}
        <div class="card saved tweed">
          <div class="card-k">Не потратил</div>
          <div class="num">${money(sv)}</div>
          <div class="sub">${sub}</div>
        </div>
        ${act}
        ${strip}
        ${waitHtml}
        <div class="sec-h"><h3>Мои часы</h3><button data-act="map">Открыть ›</button></div>
        <button class="card link" data-act="map">
          ${mine ? heat(st.lv, null, true) : heat(testLv(), testZz(), true)}
          <p class="fine" style="margin:10px 0 0">${mine ? esc(ins) : locked ? 'Карта по тесту. Карта по твоим отметкам — в подписке.' : `Пока это карта по тесту. Отметь ${CONFIG.mapMin - st.n} ${plural(CONFIG.mapMin - st.n, ['импульс', 'импульса', 'импульсов'])} — и она станет твоей.`}</p>
        </button>
        <button class="card link" data-act="res"><div class="row"><div class="sp"><div class="card-k">Мой тип</div><div style="font-weight:700;margin-top:2px">${T.ic} ${esc(T.n)}</div></div><span class="chev">›</span></div></button>
        ${st.n ? `<button class="card link" data-act="list"><div class="row"><span class="sp">Все отметки</span><span class="g" style="font-weight:700">${st.n}</span><span class="chev">›</span></div></button>` : ''}
        <div class="btns"><button class="btn text" data-act="door">Как тебе продают — за дверью</button></div>
        <div class="foot"><button data-act="about">Где мои данные</button></div>`;
    },

    log() {
      const D = S.draft;
      const trig = TRIG.map(([k, n]) => `<button class="${D.g === k ? 'on' : ''}" data-act="dg" data-v="${k}">${n}</button>`).join('');
      const stt = STATE.map((n, k) => `<button class="${D.st === k ? 'on' : ''}" data-act="dst" data-v="${k}">${n}</button>`).join('');
      const quick = [500, 1000, 3000, 10000].map(v => `<button data-act="dsum" data-v="${v}">${v.toLocaleString('ru-RU')}</button>`).join('');
      return `${top('Захотелось купить')}
        <div class="lbl">Сколько стоит</div>
        <label class="money"><input id="fs" type="text" inputmode="numeric" autocomplete="off" placeholder="0" value="${D.s ? D.s : ''}" aria-label="Сумма в рублях"><span>₽</span></label>
        <div class="pick" style="margin-top:8px">${quick}</div>
        <div class="lbl">Что это <span style="text-transform:none;letter-spacing:0;font-weight:400">— можно не писать</span></div>
        <input id="fw" class="inp" type="text" maxlength="60" autocomplete="off" placeholder="кроссовки, курс, подписка…" value="${esc(D.w || '')}">
        <div class="lbl">Что подтолкнуло</div>
        <div class="pick">${trig}</div>
        <div class="lbl">Как ты сейчас</div>
        <div class="pick">${stt}</div>
        <div class="lbl">Когда</div>
        <div class="pick"><button class="${D.past ? '' : 'on'}" data-act="dnow" data-v="0">Сейчас</button><button class="${D.past ? 'on' : ''}" data-act="dnow" data-v="1">Было раньше</button></div>
        <div class="when${D.past ? ' on' : ''}"><input id="fd" class="inp" type="datetime-local" value="${D.past ? esc(D.past) : ''}" max="${localISO(Date.now())}"></div>
        <div class="btns"><button class="btn gold" data-act="dnext">Дальше</button></div>`;
    },

    check() {
      const D = S.draft;
      const no = D.q.filter(v => v === 0).length;
      const done = D.q.every(v => v != null);
      const qs = CHECK.map((t, k) => `<div class="cq"><p>${t}</p><div class="pick q">
        <button class="${D.q[k] === 1 ? 'on' : ''}" data-act="dq" data-k="${k}" data-v="1">Да</button>
        <button class="${D.q[k] === 0 ? 'on' : ''}" data-act="dq" data-k="${k}" data-v="0">Нет</button></div></div>`).join('');
      const verdict = !done ? '' : no >= 2
        ? '<div class="verdict hot">Похоже на импульс. Отложи на сутки: захочешь завтра — значит, хотел.</div>'
        : no === 1
          ? '<div class="verdict">Есть сомнение. Сутки паузы ничего не стоят.</div>'
          : '<div class="verdict">Похоже, правда нужно. Решать тебе.</div>';
      return `${top('Три вопроса перед оплатой')}
        <p class="sum-line">${esc(D.w || TRIG_N[D.g] || 'Покупка')} · <b>${money(D.s)}</b></p>
        <div class="card">${qs}</div>
        ${verdict}
        <div class="btns">
          <button class="btn gold" data-act="dwait">⏸ Отложить на сутки</button>
          <button class="btn line" data-act="dskip">Передумал — не беру</button>
          <button class="btn text" data-act="dbuy">Всё равно беру</button>
        </div>`;
    },

    map() {
      const st = stats();
      const open = isOpen();
      const canMine = st.n > 0;
      const v = open ? S.mview || (st.n >= CONFIG.mapMin ? 'mine' : 'test') : 'test';
      const mine = v === 'mine' && canMine;
      const seg = canMine ? `<div style="text-align:center;margin:0 0 14px"><div class="seg">
        <button class="${mine ? 'on' : ''}" data-act="mview" data-v="mine">По отметкам · ${st.n}</button>
        <button class="${mine ? '' : 'on'}" data-act="mview" data-v="test">По тесту</button></div></div>` : '';
      const sel = S.cell;
      let tip = 'Нажми на клетку — покажу, что там.';
      if (sel) {
        const lbl = `<b>${DOW[sel.d]} ${two(sel.h)}:00</b> — `;
        if (mine) {
          const c = st.cell[sel.d][sel.h];
          tip = lbl + (c ? `${c} ${plural(c, ['импульс', 'импульса', 'импульсов'])} на ${money(st.cellSum[sel.d][sel.h])}` : 'пусто');
        } else {
          const z = testZz()(sel.d, sel.h);
          const l = testLv()[sel.d][sel.h];
          tip = lbl + (z ? 'ты спишь' : ['спокойно', 'низкий риск', 'средний риск', 'высокий риск', 'самый слабый час'][l]);
        }
      }
      let body = '';
      if (st.n < 3) {
        body = `<div class="card"><div class="card-k">Пока мало отметок</div>
          <div class="meter"><i style="width:${Math.round((st.n / CONFIG.mapMin) * 100)}%"></i></div>
          <p class="fine" style="margin:6px 0 0">${st.n} из ${CONFIG.mapMin}. Отмечай каждый раз, когда захотелось купить, — даже если не купил. Через пару недель тут будет твоя настоящая картина.</p></div>`;
      } else {
        const T = st.seen ? C.TYPES[st.seen] : null;
        const rows = [
          ['Средний импульс', money(st.avg)],
          st.topG ? ['Чаще толкает', `${TRIG_N[st.topG[0]]} · ${st.topG[1]} из ${st.n}`] : null,
          st.tired ? ['Был уставшим', `${st.tired.k} из ${st.tired.n}`] : null,
          st.paused ? ['Отложил → не купил', `${st.pausedSkip} из ${st.paused}`] : null,
          ['Не потратил', money(saved())],
        ].filter(Boolean).map(([a, b]) => `<div class="stat"><span>${a}</span><b>${esc(b)}</b></div>`).join('');
        body = `<div class="card tweed"><p class="insight">${esc(insight(st))}</p></div>
          ${T ? `<div class="card"><div class="card-k">По отметкам ты больше похож на</div><div style="font-weight:700;margin-top:4px">${T.ic} ${esc(T.n)}</div>
            <p class="fine" style="margin:6px 0 0">${st.seen === S.res.type ? 'Тест угадал.' : 'Тест думал иначе. Верь отметкам — они честнее ответов.'}</p></div>` : ''}
          <div class="card">${rows}</div>`;
      }
      return `${top('Мои часы')}
        ${seg}
        <div class="card">${mine ? heat(st.lv, null, false, sel) : heat(testLv(), testZz(), false, sel)}
          ${legend(!mine)}<p class="tip">${tip}</p></div>
        ${body}`;
    },

    list() {
      if (!S.items.length) return `${top('Все отметки')}<p class="lead">Пока пусто.</p>`;
      let s = '', cur = '';
      for (const it of S.items) {
        const dn = dayName(it.at);
        if (dn !== cur) { s += `<div class="day-h">${esc(dn)}</div>`; cur = dn; }
        const b = it.r === 'wait' ? '<span class="badge w">на паузе</span>'
          : it.r === 'skip' ? '<span class="badge ok">не купил</span>'
            : `<span class="badge">${it.p ? 'купил после паузы' : 'купил'}</span>`;
        s += `<div class="card"><div class="item"><div class="it-b">
          <div class="it-t">${esc(it.w || TRIG_N[it.g] || 'Покупка')}</div>
          <div class="it-s">${hm(it.at)}${it.g && it.w ? ' · ' + TRIG_N[it.g] : ''}${it.st != null ? ' · ' + STATE[it.st].toLowerCase() : ''} ${b}</div></div>
          <div class="it-m">${money(it.s)}</div><button class="del" data-act="idel" data-id="${esc(it.id)}" aria-label="Удалить отметку">×</button></div></div>`;
      }
      return `${top('Все отметки')}${s}`;
    },

    pay() {
      const a = access();
      const head = a.st === 'locked' ? (a.was === 'paid' ? 'Подписка закончилась' : 'Бесплатный месяц закончился')
        : a.st === 'trial' ? 'Бесплатно ещё ' + daysW(a.left)
          : a.st === 'paid' ? 'Подписка до ' + dateLong(a.until) : 'Подписка';
      const main = a.st === 'paid' ? ''
        : inTG ? `<button class="btn gold" data-act="buy">Подписаться за ${a.price} ⭐</button>`
          : '<button class="btn gold" data-act="repass">Оформить в Telegram</button>';
      return `${top('Подписка')}
        <div class="card tweed paycard">
          <div class="card-k">${head}</div>
          <div class="price"><b>${a.price}</b><span class="star">⭐</span> в месяц</div>
          <p class="sub">Звёзды Telegram. Продлевается сама раз в 30 дней, отменить можно в любой момент в настройках Telegram, в разделе со звёздами.</p>
        </div>
        <h3>Бесплатно всегда</h3>
        <ul class="ticks"><li>Тест, твой тип и карта часов</li><li>Три правила под тебя</li><li>«Не потратил» и все отметки, что уже есть</li></ul>
        <h3>В подписке</h3>
        <ul class="ticks g"><li>⚡ Новые отметки и три вопроса перед оплатой</li><li>Пауза на сутки и «ещё нужно?»</li><li>Карта по твоим отметкам и выводы</li></ul>
        <div class="btns">${main}
          ${inTG ? '<button class="btn text" data-act="repass">Уже оплатил — обновить доступ</button>' : ''}
        </div>
        <p class="fine">Вопросы по оплате — команда /paysupport в боте.</p>`;
    },

    about() {
      return `${top('Где мои данные')}
        <div class="card">
          <p>${inTG ? 'Ответы теста и отметки лежат в облаке Telegram на твоём аккаунте — видны тебе с телефона и компьютера.' : 'Ответы теста и отметки лежат в этом браузере, на этом устройстве.'}</p>
          <p style="margin:0">Своего сервера у приложения нет: никуда, кроме ${inTG ? 'твоего Telegram' : 'твоего браузера'}, ничего не уходит. Никто, кроме тебя, их не видит.</p>
        </div>
        <div class="card"><p style="margin:0">Подписку ведёт бот Твида: он знает только, оплатил ли ты и до какого числа. Удаление данных подписку не отменяет — она отменяется в настройках Telegram, в разделе со звёздами.</p></div>
        <div class="btns">
          <button class="btn line" data-act="retake">Пройти тест заново</button>
          <button class="btn text" data-act="wipe" style="color:var(--r4)">Удалить все мои данные</button>
        </div>`;
    },
  };

  function localISO(ts) {
    const d = new Date(ts);
    return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + 'T' + two(d.getHours()) + ':' + two(d.getMinutes());
  }

  // ===== навигация
  function draw(anim) {
    const cur = stack[stack.length - 1];
    view.innerHTML = SCREENS[cur.n](cur.p || {});
    if (anim) { view.classList.remove('enter'); void view.offsetWidth; view.classList.add('enter'); }
    else view.classList.remove('enter');
    if (cur.p && cur.p.fresh) cur.p.drawn = 1;
    if (inTG && ver('6.1')) { if (stack.length > 1 || FROM_DOOR) tg.BackButton.show(); else tg.BackButton.hide(); }
    bindInputs(cur.n);
  }
  function go(n, p) { stack.push({ n, p: p || {} }); S.cell = null; draw(true); window.scrollTo(0, 0); }
  function reset(n, p) { stack = [{ n, p: p || {} }]; S.cell = null; draw(true); window.scrollTo(0, 0); }
  function back() {
    const cur = stack[stack.length - 1];
    if (cur && cur.n === 'q') return ACT.qback();
    if (stack.length > 1) { stack.pop(); S.cell = null; draw(true); window.scrollTo(0, 0); }
    else if (FROM_DOOR) location.href = '../dver/';
  }
  const redraw = () => { const y = window.scrollY; draw(false); window.scrollTo(0, y); };

  function bindInputs(n) {
    if (n !== 'log') return;
    const fs = document.getElementById('fs'), fw = document.getElementById('fw'), fd = document.getElementById('fd');
    fs.addEventListener('input', () => {
      const v = fs.value.replace(/\D/g, '').slice(0, 8);
      if (fs.value !== v) fs.value = v;
      S.draft.s = v ? Math.min(+v, 10000000) : 0;
    });
    fw.addEventListener('input', () => { S.draft.w = fw.value.slice(0, 60); });
    fd.addEventListener('change', () => { S.draft.past = fd.value; });
  }

  // ===== действия
  const ACT = {
    back,
    start() { S.ans = {}; go('q', { i: 0 }); },
    ans(el) {
      const cur = stack[stack.length - 1], i = cur.p.i, q = C.Q[i];
      S.ans[q.id] = +el.dataset.k;
      vib.soft();
      el.classList.add('on');
      setTimeout(() => {
        if (i + 1 < C.Q.length) { cur.p.i = i + 1; draw(true); window.scrollTo(0, 0); }
        else finishTest();
      }, 170);
    },
    qback() {
      const cur = stack[stack.length - 1];
      if (cur.p.i > 0) { cur.p.i--; draw(true); window.scrollTo(0, 0); }
      else if (stack.length > 1) { stack.pop(); draw(true); }
    },
    seg(el) { S.seg = el.dataset.v; vib.soft(); redraw(); },
    home() { reset('home'); },
    res() { go('res'); },
    map() { S.mview = null; go('map'); },
    list() { go('list'); },
    about() { go('about'); },
    door() { openLink(CONFIG.door); },
    share() {
      const r = S.res, T = C.TYPES[r.type];
      const when = r.head ? `${C.span(r.head.core)}, ${C.DAYS[r.head.d].toLowerCase()}` : 'не нашёлся';
      const text = `Мой слабый час — ${when}. Тип: ${T.n}. А твой?`;
      if (inTG) { openLink('https://t.me/share/url?url=' + encodeURIComponent(CONFIG.share) + '&text=' + encodeURIComponent(text)); return; }
      if (navigator.share) { navigator.share({ text, url: CONFIG.share }).catch(() => {}); return; }
      const full = text + ' ' + CONFIG.share;
      (navigator.clipboard ? navigator.clipboard.writeText(full) : Promise.reject()).then(() => toast('Скопировал — вставь другу'), () => toast(full));
    },
    retake() { S.ans = Object.assign({}, S.test ? S.test.a : {}); go('q', { i: 0 }); },
    wipe() {
      ask('Удалить ответы теста и все отметки? Вернуть не получится.', async () => {
        await Store.wipe();
        apply({ test: null, items: [], cfg: {} });
        S.seg = null;
        reset('intro');
        toast('Удалил. Чисто.');
      });
    },

    // «Импульс»
    log() { if (!isOpen()) { go('pay'); return; } S.draft = { s: 0, w: '', g: null, st: null, past: '', q: [null, null, null] }; go('log'); },
    dsum(el) { S.draft.s = +el.dataset.v; const fs = document.getElementById('fs'); if (fs) fs.value = S.draft.s; vib.soft(); },
    dg(el) { S.draft.g = S.draft.g === el.dataset.v ? null : el.dataset.v; vib.soft(); redraw(); },
    dst(el) { const v = +el.dataset.v; S.draft.st = S.draft.st === v ? null : v; vib.soft(); redraw(); },
    dnow(el) {
      if (el.dataset.v === '1') S.draft.past = S.draft.past || localISO(Date.now() - 36e5);
      else S.draft.past = '';
      redraw();
    },
    dnext() {
      const D = S.draft;
      if (!(D.s > 0)) { toast('Сколько стоит? Хотя бы примерно.'); document.getElementById('fs').focus(); return; }
      if (!D.g) { toast('Что подтолкнуло? Выбери, что ближе.'); return; }
      if (D.past) {
        const t = new Date(D.past).getTime();
        if (!(t > 0) || t > Date.now() + 6e4) { toast('Это время ещё не наступило.'); return; }
      }
      go('check');
    },
    dq(el) { S.draft.q[+el.dataset.k] = +el.dataset.v; vib.soft(); redraw(); },
    dwait() { commit('wait'); },
    dskip() { commit('skip'); },
    dbuy() { commit('buy'); },
    rbuy(el) { const it = S.items.find(x => x.id === el.dataset.id); if (!it) return; decide(it, 'buy'); vib.tap(); toast('Записал. Купил после паузы — уже осознанно.'); redraw(); },
    rskip(el) { const it = S.items.find(x => x.id === el.dataset.id); if (!it) return; decide(it, 'skip'); vib.ok(); toast('+' + money(it.s) + ' в «не потратил»'); redraw(); },
    idel(el) {
      ask('Удалить эту отметку?', () => { removeItem(el.dataset.id); redraw(); });
    },
    mview(el) { if (el.dataset.v === 'mine' && !isOpen()) { go('pay'); return; } S.mview = el.dataset.v; S.cell = null; vib.soft(); redraw(); },
    pay() { go('pay'); },
    buy() {
      const inv = S.cfg.inv;
      if (inTG && ver('6.1') && inv) {
        try {
          tg.openInvoice('https://t.me/$' + inv, status => {
            if (status === 'paid') {
              S.paidNow = true; vib.ok();
              toast(S.res ? 'Оплачено ✓ Бот прислал ключ — дальше открывай приложение из его сообщения.'
                : 'Оплачено ✓ Осталось пройти тест — 10 вопросов.');
              reset(S.res ? 'home' : 'intro');
            } else if (status === 'failed') toast('Оплата не прошла. Попробуй ещё раз или напиши /paysupport в боте.');
          });
          return;
        } catch (e) { /* старый клиент — через бота */ }
      }
      openLink('https://t.me/' + CONFIG.bot + '?start=chas_pay');
    },
    repass() { openLink('https://t.me/' + CONFIG.bot + '?start=chas'); },
    cell(el) {
      const d = +el.dataset.d, h = +el.dataset.h;
      S.cell = S.cell && S.cell.d === d && S.cell.h === h ? null : { d, h };
      redraw();
    },
  };

  function finishTest() {
    S.test = { v: 1, at: Date.now(), a: Object.assign({}, S.ans) };
    Store.saveTest(S.test);
    S.res = C.score(S.test.a);
    S.seg = S.res.head ? S.res.head.d : 'wd';
    vib.ok();
    stack = [{ n: 'home', p: {} }, { n: 'res', p: { fresh: 1 } }];
    draw(true);
    window.scrollTo(0, 0);
  }

  function commit(r) {
    const D = S.draft;
    const at = D.past ? new Date(D.past).getTime() : Date.now();
    const it = { id: uid(), at, s: D.s, g: D.g };
    if (D.w && D.w.trim()) it.w = D.w.trim().slice(0, 60);
    if (D.st != null) it.st = D.st;
    if (D.q.some(v => v != null)) it.q = D.q;
    it.r = r;
    if (r === 'wait') { it.u = Date.now() + CONFIG.pauseH * 36e5; it.p = 1; } else it.d = Date.now();
    upsert(it);
    S.draft = null;
    if (r === 'wait') { vib.ok(); toast('На паузе до завтра, ' + hm(it.u) + '. Захочешь завтра — значит, хотел.'); }
    else if (r === 'skip') { vib.ok(); toast('+' + money(it.s) + ' в «не потратил»'); }
    else { vib.tap(); toast('Записал. Карта это учтёт.'); }
    reset('home');
  }

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el || !view.contains(el)) return;
    const fn = ACT[el.dataset.act];
    if (fn) { e.preventDefault(); fn(el, e); }
  });

  // ===== старт
  if (tg) {
    try {
      tg.ready();
      tg.expand();
      if (ver('6.1')) tg.BackButton.onClick(back);
      if (ver('6.9')) { tg.setHeaderColor('#0c0b0a'); tg.setBackgroundColor('#0c0b0a'); }
      if (ver('7.7')) tg.disableVerticalSwipes();
    } catch (e) {}
  }
  let cloudWarned = false;
  Store.onError(() => { if (!cloudWarned) { cloudWarned = true; toast('Облако Telegram не ответило — сохранил на устройстве, дошлю позже.'); } });

  apply(Store.load());
  reset(S.res ? 'home' : 'intro');
  loadPass().then(() => { if (S.pass) redraw(); }).catch(() => {});
  if (location.hostname === 'localhost') window.__dev = { S, access, verifyPass, loadPass, redraw, reset };
  Store.sync().then(async st => {
    if (!st) return;
    const had = !!S.res;
    apply(st);
    await loadPass().catch(() => {});
    const cur = stack[stack.length - 1].n;
    if (!had && S.res && cur === 'intro') reset('home');
    else if (cur !== 'log' && cur !== 'check' && cur !== 'q') redraw();
  }).catch(() => {});

  // пауза закончилась, пока экран открыт, — обновить дом
  setInterval(() => { if (stack[stack.length - 1].n === 'home' && waiting().length) redraw(); }, 60e3);
})();
