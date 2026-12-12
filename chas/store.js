/* Слабый час — хранилище.
 *
 * Внутри Telegram: облако Telegram (CloudStorage) — данные привязаны к аккаунту человека,
 * видны с телефона и компьютера. Своего сервера нет: на «нашу сторону» не уходит ничего.
 * localStorage — мгновенный кэш. В обычном браузере (сайт, разработка): только localStorage.
 *
 * Ключи: t — ответы теста; im_ГГГГ_ММ — импульсы за месяц (массив); cfg — мелкие настройки.
 * Импульсы лежат по месяцам: у облака лимит 1024 ключа и 4096 символов на значение —
 * длинное режем на части key__1, key__2… Недошедшее до облака досылается при следующем запуске.
 */
window.Store = (() => {
  const tg = window.Telegram && window.Telegram.WebApp;
  const cs = tg && tg.CloudStorage;
  const cloud = !!(tg && tg.initData && cs && tg.isVersionAtLeast && tg.isVersionAtLeast('6.9'));

  const LS = 'chas:';
  const MAX = 4000;
  const PART = /__\d+$/;
  const IMM = /^im_\d{4}_\d{2}$/;
  const KEYOK = k => k === 't' || k === 'cfg' || IMM.test(k);

  const lsGet = k => { try { return localStorage.getItem(LS + k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(LS + k, v); } catch (e) {} };
  const lsDel = k => { try { localStorage.removeItem(LS + k); } catch (e) {} };
  const lsKeys = () => {
    try { return Object.keys(localStorage).filter(k => k.startsWith(LS)).map(k => k.slice(LS.length)); }
    catch (e) { return []; }
  };
  const parse = s => { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } };

  const call = (method, ...args) => new Promise((res, rej) => {
    try { cs[method](...args, (err, val) => (err ? rej(err) : res(val))); }
    catch (e) { rej(e); }
  });
  const parts = {};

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
    for (let i = 0; i < keys.length; i += 20) Object.assign(vals, await call('getItems', keys.slice(i, i + 20)));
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

  const pending = () => parse(lsGet('_pending')) || {};
  const setPending = p => lsSet('_pending', JSON.stringify(p));
  const mark = (key, op) => { const p = pending(); p[key] = op; setPending(p); };
  const unmark = key => { const p = pending(); delete p[key]; setPending(p); };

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
    for (const [key, op] of Object.entries(pending())) {
      try {
        if (op === 'del') await cloudDel(key);
        else { const v = lsGet(key); if (v != null) await cloudPut(key, v); }
        unmark(key);
      } catch (e) { /* дошлём в следующий раз */ }
    }
  }

  function assemble(get, keys) {
    const items = [];
    for (const k of keys) {
      if (!IMM.test(k)) continue;
      const arr = parse(get(k));
      if (Array.isArray(arr)) items.push(...arr);
    }
    items.sort((a, b) => b.at - a.at);
    return { test: parse(get('t')), items, cfg: parse(get('cfg')) || {} };
  }
  const load = () => assemble(lsGet, lsKeys());

  async function sync() {
    if (!cloud) return null;
    await flush();
    const all = await cloudAll();
    const still = pending();
    for (const k of lsKeys()) {
      if (k.startsWith('_') || still[k]) continue;
      if (!(k in all)) lsDel(k);
    }
    for (const [k, v] of Object.entries(all)) if (!still[k] && KEYOK(k)) lsSet(k, v);
    return load();
  }

  const save = (key, obj) => {
    if (!KEYOK(key)) return;
    if (obj == null) { lsDel(key); drop(key); return; }
    const s = JSON.stringify(obj);
    lsSet(key, s);
    push(key, s);
  };

  /** Стереть всё: и кэш, и облако. */
  async function wipe() {
    const keys = lsKeys().filter(k => !k.startsWith('_'));
    for (const k of keys) lsDel(k);
    lsDel('_pending');
    if (cloud) {
      try {
        const all = await call('getKeys');
        for (let i = 0; i < all.length; i += 20) await call('removeItems', all.slice(i, i + 20));
      } catch (e) { onError(e); }
    }
  }

  return {
    cloud, load, sync, wipe,
    onError(fn) { onError = fn; },
    saveTest: t => save('t', t || null),
    saveCfg: c => save('cfg', c),
    /** Импульсы за месяц целиком; пустой массив — ключ удаляется. */
    saveMonth(key, arr) { if (IMM.test(key)) save(key, arr && arr.length ? arr : null); },
  };
})();
