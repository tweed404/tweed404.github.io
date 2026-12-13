/* За дверью — хаб, который открывает кнопка меню бота-двери.
   Сервера нет. Ссылку-заявку в канал бот кладёт в адрес кнопки (?d=<код из t.me/+код>),
   хаб запоминает её, чтобы она осталась и после возврата из курса.
   Ссылки меняются только здесь, в CONFIG. */
(() => {
  "use strict";

  const CONFIG = {
    bot: "tweed404door_bot",
    course: "../kod-rukami/?from=dver",       // курс на том же сайте; кнопка «назад» вернёт сюда
    chas: "../chas/?from=dver",               // «Слабый час» — тоже Mini App на этом сайте, открывается здесь же
    // Ритм — через СВОЕГО бота, не внутри хаба: облако Telegram у каждого бота своё, и ключ подписки выдаёт бот Ритма.
    // Открой Ритм здесь — записи легли бы в облако бота-двери, а оплаченный доступ не увиделся бы.
    ritm: "https://t.me/prostoiritmlifebbot?start=dver",
    ext: {
      yt: "https://www.youtube.com/@tweed404/videos",
      tt: "https://www.tiktok.com/@tweed404",
      th: "https://www.threads.com/@tweed_404",
    },
  };

  const TG = window.Telegram && window.Telegram.WebApp;
  const IN_TG = !!(TG && TG.initData);
  if (TG) {
    try { TG.ready(); TG.expand(); TG.setHeaderColor("#0c0b0a"); TG.setBackgroundColor("#0c0b0a"); TG.BackButton.hide(); } catch (e) {}
  }
  const haptic = () => { try { TG.HapticFeedback.impactOccurred("light"); } catch (e) {} };

  // ── ссылка-заявка в канал ───────────────────────────────────────────────
  const CODE = /^[A-Za-z0-9_-]{5,64}$/;
  function doorCode() {
    let c = "";
    try { c = new URLSearchParams(location.search).get("d") || ""; } catch (e) {}
    if (CODE.test(c)) {
      try { localStorage.setItem("dver_d", c); } catch (e) {}
      return c;
    }
    try { c = localStorage.getItem("dver_d") || ""; } catch (e) { c = ""; }
    return CODE.test(c) ? c : "";
  }

  // ── переходы ────────────────────────────────────────────────────────────
  const botLink = arg => `https://t.me/${CONFIG.bot}?start=${arg}`;

  // Ссылка внутри Telegram. В чат бота — закрываем хаб, чтобы человек увидел ответ.
  function tg(url, closeAfter) {
    if (IN_TG && TG.openTelegramLink) {
      TG.openTelegramLink(url);
      if (closeAfter) setTimeout(() => { try { TG.close(); } catch (e) {} }, 400);
    } else {
      location.href = url;
    }
  }
  function ext(url) {
    if (IN_TG && TG.openLink) TG.openLink(url);
    else window.open(url, "_blank", "noopener");
  }

  const ACTS = {
    join() {
      const c = doorCode();
      if (c) tg("https://t.me/+" + c, false);   // окно «Подать заявку» поверх хаба
      else tg(botLink("open"), true);            // адреса нет — бот сам даст кнопку в канал
    },
    it() { location.href = CONFIG.course; },
    polka() { tg(botLink("polka"), true); },
    chas() { location.href = CONFIG.chas; },
    ritm() { tg(CONFIG.ritm, true); },
    gift() { tg(botLink("gift"), true); },
    razbor() { tg(botLink("p_razbor"), true); },
  };

  doorCode();  // запомнить ссылку сразу, пока она в адресе

  document.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    const act = b.dataset.act, out = b.dataset.ext;
    if (act && ACTS[act]) { haptic(); ACTS[act](); }
    else if (out && CONFIG.ext[out]) { haptic(); ext(CONFIG.ext[out]); }
  });
})();
