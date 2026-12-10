/* Мастер+ PWA install UI. No intrusive modal: inline home card + mobile menu action. */
(function () {
  'use strict';

  var DISMISS_KEY = 'masterPlusInstallPromptDismissedUntil';
  var INSTALLED_KEY = 'masterPlusPwaInstalled';
  var DISMISS_DAYS = 21;
  var deferredInstallPrompt = null;
  var promo = null;
  var menuItem = null;
  var helpLayer = null;

  function isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true ||
      document.referrer.indexOf('android-app://') === 0;
  }

  function isIOS() {
    return /iphone|ipad|ipod/i.test(window.navigator.userAgent) ||
      (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
  }

  function isAndroid() {
    return /android/i.test(window.navigator.userAgent);
  }

  function isDismissed() {
    try {
      var until = Number(localStorage.getItem(DISMISS_KEY) || 0);
      return until > Date.now();
    } catch (e) {
      return false;
    }
  }

  function setInstalled() {
    try { localStorage.setItem(INSTALLED_KEY, '1'); } catch (e) {}
    hideInstallUI();
  }

  function hideInstallUI() {
    if (promo) promo.hidden = true;
    if (menuItem) menuItem.hidden = true;
    if (helpLayer) helpLayer.hidden = true;
  }

  function createMenuItem() {
    var navLinks = document.querySelector('.nav-links');
    if (!navLinks || navLinks.querySelector('[data-pwa-menu-item]')) return;

    menuItem = document.createElement('li');
    menuItem.className = 'nav-install-item';
    menuItem.setAttribute('data-pwa-menu-item', '');

    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'nav-install-button';
    button.setAttribute('data-pwa-install-trigger', '');
    button.innerHTML = '<svg class="ui-icon ui-icon--smartphone-line" aria-hidden="true"><use href="/icons/site-icons.svg#icon-smartphone-line" xlink:href="/icons/site-icons.svg#icon-smartphone-line"></use></svg><span>Установить приложение</span>';
    menuItem.appendChild(button);

    var phoneLink = navLinks.querySelector('.nav-mobile-phone');
    if (phoneLink) navLinks.insertBefore(menuItem, phoneLink);
    else navLinks.appendChild(menuItem);
  }

  function createHelpLayer() {
    if (helpLayer) return;
    helpLayer = document.createElement('div');
    helpLayer.className = 'pwa-help-layer';
    helpLayer.hidden = true;
    helpLayer.innerHTML = [
      '<button class="pwa-help-backdrop" type="button" aria-label="Закрыть инструкцию" data-pwa-close></button>',
      '<section class="pwa-help-dialog" role="dialog" aria-modal="true" aria-labelledby="pwa-help-title">',
      '  <button class="pwa-help-close" type="button" aria-label="Закрыть" data-pwa-close>×</button>',
      '  <div class="pwa-help-mark" aria-hidden="true">М<span>+</span></div>',
      '  <h2 id="pwa-help-title">Установить Мастер+</h2>',
      '  <p class="pwa-help-intro"></p>',
      '  <ol class="pwa-help-steps"></ol>',
      '  <p class="pwa-help-note">После добавления на экран появится фирменная иконка Мастер+.</p>',
      '</section>'
    ].join('');
    document.body.appendChild(helpLayer);

    helpLayer.addEventListener('click', function (event) {
      if (event.target.closest('[data-pwa-close]')) closeHelp();
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && helpLayer && !helpLayer.hidden) closeHelp();
    });
  }

  function openHelp() {
    createHelpLayer();
    var intro = helpLayer.querySelector('.pwa-help-intro');
    var steps = helpLayer.querySelector('.pwa-help-steps');
    steps.innerHTML = '';

    var instructions;
    if (isIOS()) {
      intro.textContent = 'На iPhone приложение добавляется через меню Safari:';
      instructions = [
        'Откройте master-irkutsk.ru именно в Safari.',
        'Нажмите кнопку «Поделиться» (квадрат со стрелкой вверх).',
        'Выберите «На экран Домой». При наличии включите «Открывать как веб-приложение».',
        'Нажмите «Добавить». Иконка Мастер+ появится на экране.'
      ];
    } else if (isAndroid()) {
      intro.textContent = 'На Android откройте меню браузера и выберите установку сайта:';
      instructions = [
        'Откройте master-irkutsk.ru в Chrome.',
        'Нажмите меню с тремя точками в правом верхнем углу.',
        'Выберите «Установить приложение» или «Добавить на главный экран».',
        'Подтвердите установку. Иконка Мастер+ появится среди приложений.'
      ];
    } else {
      intro.textContent = 'Откройте меню браузера на телефоне или компьютере и выберите установку сайта:';
      instructions = [
        'В Chrome или Edge откройте меню браузера.',
        'Найдите пункт «Установить Мастер+» или «Установить страницу как приложение».',
        'Подтвердите установку. После этого Мастер+ будет открываться в отдельном окне.'
      ];
    }

    instructions.forEach(function (line) {
      var li = document.createElement('li');
      li.textContent = line;
      steps.appendChild(li);
    });
    helpLayer.hidden = false;
    var closeButton = helpLayer.querySelector('.pwa-help-close');
    if (closeButton) closeButton.focus();
  }

  function closeHelp() {
    if (helpLayer) helpLayer.hidden = true;
  }

  async function runInstall() {
    if (deferredInstallPrompt) {
      var promptEvent = deferredInstallPrompt;
      deferredInstallPrompt = null;
      try {
        await promptEvent.prompt();
        var choice = await promptEvent.userChoice;
        if (choice && choice.outcome === 'accepted') setInstalled();
      } catch (error) {
        console.warn('Мастер+ PWA: не удалось открыть системную установку.', error);
        openHelp();
      }
      return;
    }
    openHelp();
  }

  function init() {
    if (isStandalone()) {
      setInstalled();
      return;
    }

    try {
      if (localStorage.getItem(INSTALLED_KEY) === '1') {
        // If the user removed the app from the home screen, allow the prompt to appear again
        // in a regular browser visit instead of permanently hiding it.
        localStorage.removeItem(INSTALLED_KEY);
      }
    } catch (e) {}

    createMenuItem();
    promo = document.getElementById('pwa-promo');
    createHelpLayer();

    document.addEventListener('click', function (event) {
      var trigger = event.target.closest('[data-pwa-install-trigger]');
      if (trigger) {
        event.preventDefault();
        runInstall();
      }
      if (event.target.closest('[data-pwa-dismiss]')) {
        if (promo) promo.hidden = true;
        try { localStorage.setItem(DISMISS_KEY, String(Date.now() + DISMISS_DAYS * 86400000)); } catch (e) {}
      }
    });

    if (promo && !isDismissed()) {
      window.setTimeout(function () {
        if (!isStandalone() && promo && !isDismissed()) promo.hidden = false;
      }, 2500);
    }
  }

  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    deferredInstallPrompt = event;
  });

  window.addEventListener('appinstalled', setInstalled);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
