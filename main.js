const sendMetrikaGoal = (goal, params = {}) => {
  if (typeof window.ym !== 'function') return;
  try { window.ym(110117997, 'reachGoal', goal, params); } catch (_) {}
};

document.addEventListener('DOMContentLoaded', () => {
  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  const burger = document.getElementById('burger');
  const nav = document.getElementById('nav');

  const setMenuOpen = (open) => {
    if (!nav || !burger) return;
    nav.classList.toggle('open', open);
    document.body.classList.toggle('mobile-menu-open', open);
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    burger.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    burger.innerHTML = open
      ? '<svg class="ui-icon ui-icon--close-line" aria-hidden="true"><use href="/icons/site-icons.svg#icon-close-line" xlink:href="/icons/site-icons.svg#icon-close-line"></use></svg>'
      : '<svg class="ui-icon ui-icon--menu-line" aria-hidden="true"><use href="/icons/site-icons.svg#icon-menu-line" xlink:href="/icons/site-icons.svg#icon-menu-line"></use></svg>';
  };

  const closeNav = () => {
    setMenuOpen(false);
    document.querySelectorAll('.nav .has-dropdown.open').forEach((item) => {
      item.classList.remove('open');
      const trigger = item.querySelector(':scope > a');
      if (trigger) trigger.setAttribute('aria-expanded', 'false');
    });
  };

  if (burger && nav && !burger.dataset.menuBound) {
    burger.dataset.menuBound = 'true';

    let lastPointerToggleAt = 0;
    const toggleMenu = () => setMenuOpen(!nav.classList.contains('open'));

    // On touch devices pointerup is the primary activation. The synthetic click
    // that follows is ignored, preventing a double toggle on iOS/Safari.
    if ('PointerEvent' in window) {
      burger.addEventListener('pointerup', (event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        if (event.pointerType !== 'touch' && event.pointerType !== 'pen' && event.pointerType !== 'mouse') return;
        event.preventDefault();
        lastPointerToggleAt = Date.now();
        toggleMenu();
      }, { passive: false });
    }

    // Keyboard activation and browsers without Pointer Events use click.
    burger.addEventListener('click', (event) => {
      event.preventDefault();
      if (Date.now() - lastPointerToggleAt < 700) return;
      toggleMenu();
    });
  }

  if (nav) {
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && nav.classList.contains('open')) closeNav();
    });
    document.addEventListener('click', (event) => {
      if (!nav.classList.contains('open')) return;
      const target = event.target;
      if (!(nav.contains(target) || (burger && burger.contains(target)))) closeNav();
    });
  }

  document.querySelectorAll('.nav .has-dropdown > a').forEach((trigger) => {
    trigger.addEventListener('click', (event) => {
      if (window.matchMedia('(max-width: 800px)').matches) {
        event.preventDefault();
        const parent = trigger.parentElement;
        const open = parent.classList.toggle('open');
        trigger.setAttribute('aria-expanded', String(open));
      }
    });
  });

  if (nav) {
    nav.querySelectorAll('a[href]').forEach((link) => {
      link.addEventListener('click', () => {
        if (!link.parentElement.classList.contains('has-dropdown')) closeNav();
      });
    });
  }

  // Mark the current navigation area without changing canonical URLs.
  const path = window.location.pathname.replace(/index\.html$/, '');
  document.querySelectorAll('.nav a[href]').forEach((link) => {
    const href = link.getAttribute('href') || '';
    if (!href.startsWith('/') || href === '/#services') return;
    const clean = href.replace(/index\.html$/, '');
    if ((clean === '/' && path === '/') || (clean !== '/' && path.startsWith(clean))) {
      link.classList.add('is-current');
      const parent = link.closest('.has-dropdown');
      if (parent) {
        const trigger = parent.querySelector(':scope > a');
        if (trigger) trigger.classList.add('is-current');
      }
    }
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 900) closeNav();
  }, { passive: true });

  const topBtn = document.getElementById('topBtn');
  if (topBtn) {
    window.addEventListener('scroll', () => topBtn.classList.toggle('visible', window.scrollY > 500), { passive: true });
    topBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  }

  // Analytics: PHONE_CLICK and MESSENGER_CLICK goals were configured in Metrika.
  document.querySelectorAll('a[href^="tel:"]').forEach((link) => {
    link.addEventListener('click', () => sendMetrikaGoal('PHONE_CLICK', { page: window.location.pathname }));
  });
  document.querySelectorAll('a[href*="vk.me/"], a[href*="max.ru/"], a[href*="wa.me/"], a[href*="t.me/"]').forEach((link) => {
    link.addEventListener('click', () => {
      const href = link.href || '';
      const channel = href.includes('vk.me/') ? 'vk' : href.includes('max.ru/') ? 'max' : href.includes('wa.me/') ? 'whatsapp' : 'telegram';
      sendMetrikaGoal('MESSENGER_CLICK', { page: window.location.pathname, channel });
    });
  });

  // Existing form endpoint, consent and anti-spam checks are preserved.
  document.querySelectorAll('form').forEach((form) => {
    let formStartSent = false;
    form.addEventListener('focusin', (event) => {
      if (formStartSent || !event.target.matches('input:not([type="hidden"]), textarea, select')) return;
      formStartSent = true;
      sendMetrikaGoal('FORM_START', { page: window.location.pathname, form_id: form.id || 'unnamed' });
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const honeypot = form.querySelector('input[name="website"]');
      if (honeypot && honeypot.value.trim() !== '') return;
      const consent = form.querySelector('input[name="consent"]');
      if (consent && !consent.checked) {
        alert('Пожалуйста, согласитесь с обработкой персональных данных.');
        return;
      }
      const data = new FormData(form);
      data.set('page_url', window.location.href);
      const submitBtn = form.querySelector('button[type="submit"]');
      const originalText = submitBtn ? submitBtn.innerHTML : 'Отправить';
      if (submitBtn) { submitBtn.disabled = true; submitBtn.innerHTML = 'Отправка...'; }
      const endpoint = form.getAttribute('action') || '/send.php';
      try {
        const response = await fetch(endpoint, { method: 'POST', body: data });
        let json = null;
        try { json = await response.json(); } catch (_) {}
        if (response.ok && json && json.status === 'success') {
          const typeField = form.querySelector('[name="type"]');
          const formType = typeField ? typeField.value : 'client';
          // Count only customer service requests as leads; reviews and vacancy forms are not sales leads.
          if (formType === 'client' && form.id !== 'reviewForm') {
            sendMetrikaGoal('ZAYAVKA', {
              page: window.location.pathname,
              form_id: form.id || 'unnamed',
              form_type: formType
            });
          }
          form.style.display = 'none';
          const container = form.closest('.form-card') || form.parentElement;
          const successMsg = (container && container.querySelector('[id$="-success"]')) || document.getElementById('order-success') || document.getElementById('form-success');
          if (successMsg) {
            successMsg.style.display = 'block';
            successMsg.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          } else {
            alert('Заявка отправлена! Мы свяжемся с вами.');
          }
        } else {
          alert(json && json.message ? json.message : 'Ошибка при отправке. Позвоните: 8 (902) 767-88-81');
          if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = originalText; }
        }
      } catch (error) {
        console.error('Form send error:', error);
        alert('Ошибка сети. Позвоните: 8 (902) 767-88-81');
        if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = originalText; }
      }
    });
  });

  const cookieBanner = document.getElementById('cookie-banner');
  const cookieAccept = document.getElementById('cookie-accept');
  if (cookieBanner && cookieAccept) {
    let accepted = false;
    try { accepted = Boolean(localStorage.getItem('cookieAccepted')); } catch (_) {}
    if (!accepted) setTimeout(() => cookieBanner.classList.add('show'), 1000);
    cookieAccept.addEventListener('click', () => {
      try { localStorage.setItem('cookieAccepted', 'true'); } catch (_) {}
      cookieBanner.classList.remove('show');
    });
  }

  document.querySelectorAll('.faq-q').forEach((item) => {
    item.addEventListener('click', () => {
      const parent = item.parentElement;
      if (!parent) return;
      const isOpen = parent.classList.contains('open');
      document.querySelectorAll('.faq-item').forEach((entry) => entry.classList.remove('open'));
      if (!isOpen) parent.classList.add('open');
    });
  });

  const animatedElements = document.querySelectorAll('.section, .card, .cta');
  if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) { entry.target.classList.add('is-visible'); observer.unobserve(entry.target); }
      });
    }, { threshold: 0, rootMargin: '0px 0px 40px 0px' });
    animatedElements.forEach((element) => { element.classList.add('animate-on-scroll'); observer.observe(element); });
  } else {
    animatedElements.forEach((element) => element.classList.add('is-visible'));
  }
});
