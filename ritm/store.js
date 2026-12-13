/* Ритм — хранилище.
 *
 * Внутри Telegram: облако Telegram (CloudStorage) — данные привязаны к аккаунту,
 * видны с телефона и компьютера, сервер не нужен. localStorage — мгновенный кэш.
 * В обычном браузере (разработка): только localStorage.
 *
 * Ключи: cur — идущая тренировка, w_<id> — завершённые, cx — свои упражнения, cfg — настройки;
 *        sl_ГГГГ_ММ — сон за месяц (массив записей), sl_cur — «лёг спать», sl_cfg — цель сна;
 *        fd_ГГГГ_ММ — питание за месяц ({ день: { i: [записи], w: вода мл } }), fd_cx — свои продукты,
 *        fd_cfg — цели питания;
 *        rh_ГГГГ_ММ — ритм дня за месяц ({ день: { h: [отмеченные привычки], e: [[минута, энергия, настроение]] } }),
 *        rh_cfg — список привычек;
 *        tr — тренер: какие разделы подключены (в демо — и сам «доступ»; в боевой версии доступ решает сервер);
 *        fz — стартовые замеры формы (массив, последние 24); pay — ключ доступа от бота и счёт на подписку.
 * Сон лежит по месяцам, а не по ключу на ночь: у облака лимит 1024 ключа, ночь на ключ съела бы его за пару лет.
 * Лимит облака: 4096 символов на значение — длинное режем на части key__1, key__2…
 * Не дошедшие до облака записи копятся в «хвосте» и досылаются при следующем запуске.
 */
window.Store = (() => {
  const tg = window.Telegram && window.Telegram.WebApp;
  const cs = tg && tg.CloudStorage;
  const cloud = !!(tg && tg.initData && cs && tg.isVersionAtLeast && tg.isVersionAtLeast('6.9'));

  const LS = 'ritm:';
  const MAX = 4000;
  const PART = /__\d+$/;
  const SLM = /^sl_\d{4}_\d{2}$/;
  const FDM = /^fd_\d{4}_\d{2}$/;
  const RHM = /^rh_\d{4}_\d{2}$/;

  // ---------- localStorage (может бросать в приватных режимах — глушим)
  const lsGet = k => { try { return localStorage.getItem(LS + k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(LS + k, v); } catch (e) {} };
  const lsDel = k => { try { localStorage.removeItem(LS + k); } catch (e) {} };
  const lsKeys = () => {
    try { return Object.keys(localStorage).filter(k => k.startsWith(LS)).map(k => k.slice(LS.length)); }
    catch (e) { return []; }
  };
  const parse = s => { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } };

  // ---------- облако
  const call = (method, ...args) => new Promise((res, rej) => {
    try { cs[method](...args, (err, val) => (err ? rej(err) : res(val))); }
    catch (e) { rej(e); }
  });
  const parts = {}; // key -> сколько частей лежит в облаке сейчас

  async function cloudPut(key, str) {
    const chunks = [];
    for (let i = 0; i < str.length; i += MAX) chunks.push(str.slice(i, i + MAX));
    if (!chunks.length) chunks.push('');
    for (let i = 1; i < chunks.length; i++) await call('setItem', key + '__' + i, chunks[i]);
    await call('setItem', key, chunks.length > 1 ? '#' + chunks.length + '|' + chunks[0] : chunks[0]);
    const old = parts[key] || 1;
    for (let i = chunks.length; i < old; i++) await call('removeItem', key + '__' + i).catch(() => {});
    parts[key] = chunks.length;
  }

  async function cloudDel(key) {
    const n = parts[key] || 1;
    const keys = [key];
    for (let i = 1; i < n; i++) keys.push(key + '__' + i);
    await call('removeItems', keys).catch(() => Promise.all(keys.map(k => call('removeItem', k))));
    delete parts[key];
  }

  async function cloudAll() {
    const keys = await call('getKeys');
    const vals = {};
    for (let i = 0; i < keys.length; i += 20) {
      Object.assign(vals, await call('getItems', keys.slice(i, i + 20)));
    }
    const out = {};
    for (const k of keys) {
      if (PART.test(k)) continue;
      let v = vals[k] || '';
      const m = /^#(\d+)\|/.exec(v);
      if (m) {
        const n = +m[1];
        v = v.slice(m[0].length);
        for (let i = 1; i < n; i++) v += vals[k + '__' + i] || '';
        parts[k] = n;
      } else parts[k] = 1;
      out[k] = v;
    }
    return out;
  }

  // ---------- хвост недосланного
  const pending = () => parse(lsGet('_pending')) || {};
  const setPending = p => lsSet('_pending', JSON.stringify(p));
  function mark(key, op) { const p = pending(); p[key] = op; setPending(p); }
  function unmark(key) { const p = pending(); delete p[key]; setPending(p); }

  let onError = () => {};
  function push(key, str) {
    if (!cloud) return;
    mark(key, 'set');
    cloudPut(key, str).then(() => unmark(key)).catch(err => onError(err));
  }
  function drop(key) {
    if (!cloud) return;
    mark(key, 'del');
    cloudDel(key).then(() => unmark(key)).catch(err => onError(err));
  }
  async function flush() {
    const p = pending();
    for (const [key, op] of Object.entries(p)) {
      try {
        if (op === 'del') await cloudDel(key);
        else { const v = lsGet(key); if (v != null) await cloudPut(key, v); }
        unmark(key);
      } catch (e) { /* досылаем в следующий раз */ }
    }
  }

  // ---------- сборка состояния из пар ключ→строка
  function assemble(get, keys) {
    const workouts = [];
    for (const k of keys) {
      if (!k.startsWith('w_')) continue;
      const w = parse(get(k));
      if (w && w.id) workouts.push(w);
    }
    workouts.sort((a, b) => b.start - a.start);
    const nights = [];
    for (const k of keys) {
      if (!SLM.test(k)) continue;
      const arr = parse(get(k));
      if (Array.isArray(arr)) nights.push(...arr);
    }
    const months = {};
    for (const k of keys) if (FDM.test(k)) months[k] = parse(get(k));
    const rmonths = {};
    for (const k of keys) if (RHM.test(k)) rmonths[k] = parse(get(k));
    return {
      cur: parse(get('cur')),
      workouts,
      cx: parse(get('cx')) || [],
      cfg: parse(get('cfg')) || {},
      sleep: { nights, cur: parse(get('sl_cur')), cfg: parse(get('sl_cfg')) || {} },
      food: { months, cx: parse(get('fd_cx')) || [], cfg: parse(get('fd_cfg')) || {} },
      rhythm: { months: rmonths, cfg: parse(get('rh_cfg')) || {} },
      trainer: parse(get('tr')),
      fz: parse(get('fz')),
      pay: parse(get('pay')),
    };
  }

  function load() {
    return assemble(lsGet, lsKeys());
  }

  /** Тянет облако, кладёт в кэш, возвращает свежее состояние (или null без облака). */
  async function sync() {
    if (!cloud) return null;
    await flush();
    const all = await cloudAll();
    const still = pending();
    // облако — источник правды; ключи, что ещё в пути, берём из кэша
    for (const k of lsKeys()) {
      if (k.startsWith('_') || still[k]) continue;
      if (!(k in all)) lsDel(k);
    }
    for (const [k, v] of Object.entries(all)) if (!still[k]) lsSet(k, v);
    return load();
  }

  const save = (key, obj) => {
    if (obj == null) { lsDel(key); drop(key); return; }
    const s = JSON.stringify(obj);
    lsSet(key, s);
    push(key, s);
  };

  return {
    cloud,
    load,
    sync,
    onError(fn) { onError = fn; },
    saveCur: cur => save('cur', cur),
    saveWorkout: w => save('w_' + w.id, w),
    removeWorkout: id => save('w_' + id, null),
    saveCx: cx => save('cx', cx),
    saveCfg: cfg => save('cfg', cfg),
    /** Сон за месяц целиком: key = sl_ГГГГ_ММ, пустой массив — ключ удаляется. */
    saveNights(key, arr) { if (SLM.test(key)) save(key, arr && arr.length ? arr : null); },
    saveSleepCur: cur => save('sl_cur', cur),
    saveSleepCfg: cfg => save('sl_cfg', cfg),
    /** Питание за месяц целиком: key = fd_ГГГГ_ММ, null — ключ удаляется. */
    saveFoodMonth(key, obj) { if (FDM.test(key)) save(key, obj || null); },
    saveFoodCx: cx => save('fd_cx', cx),
    saveFoodCfg: cfg => save('fd_cfg', cfg),
    /** Ритм дня за месяц целиком: key = rh_ГГГГ_ММ, null — ключ удаляется. */
    saveRhythmMonth(key, obj) { if (RHM.test(key)) save(key, obj || null); },
    saveRhythmCfg: cfg => save('rh_cfg', cfg),
    /** Тренер: выбор разделов; null — ключ удаляется. */
    saveTrainer: t => save('tr', t || null),
    /** Замеры формы: массив записей, пустой — ключ удаляется. */
    saveFz: arr => save('fz', arr && arr.length ? arr : null),
    /** Ключ доступа и счёт: { pass, inv }. */
    savePay: o => save('pay', o || null),
  };
})();
