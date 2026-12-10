/* Регистрирует PWA service worker с областью действия всего сайта. */
(function () {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js', { scope: '/' })
      .catch(function (error) {
        console.warn('Мастер+ PWA: не удалось зарегистрировать service worker.', error);
      });
  });
})();
