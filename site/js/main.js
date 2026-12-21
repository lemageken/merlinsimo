/* ==========================================================================
   MERLIN SIMO — Main JavaScript
   Vanilla JS — No dependencies
   ========================================================================== */

(function () {
  'use strict';

  /* --------------------------------------------------------------------------
     1. MOBILE MENU TOGGLE
     -------------------------------------------------------------------------- */
  function initMobileMenu() {
    const hamburger = document.querySelector('.hamburger');
    const nav = document.querySelector('.nav');
    if (!hamburger || !nav) return;

    function closeMenu() {
      hamburger.setAttribute('aria-expanded', 'false');
      nav.setAttribute('data-open', 'false');
      document.body.style.overflow = '';
    }

    function openMenu() {
      hamburger.setAttribute('aria-expanded', 'true');
      nav.setAttribute('data-open', 'true');
      document.body.style.overflow = 'hidden';
    }

    hamburger.addEventListener('click', function (e) {
      e.stopPropagation();
      const isOpen = hamburger.getAttribute('aria-expanded') === 'true';
      if (isOpen) {
        closeMenu();
      } else {
        openMenu();
      }
    });

    // Close menu when any link inside nav is clicked
    nav.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', function () {
        closeMenu();
      });
    });

    // Close on click outside
    document.addEventListener('click', function (e) {
      if (nav.getAttribute('data-open') === 'true' && !nav.contains(e.target) && !hamburger.contains(e.target)) {
        closeMenu();
      }
    });

    // Close on Escape key
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.getAttribute('data-open') === 'true') {
        closeMenu();
        hamburger.focus();
      }
    });

    // Close when window resized to desktop
    window.addEventListener('resize', function () {
      if (window.innerWidth >= 992 && nav.getAttribute('data-open') === 'true') {
        closeMenu();
      }
    });
  }

  /* --------------------------------------------------------------------------
     2. SMOOTH SCROLLING (for same-page anchors)
     -------------------------------------------------------------------------- */
  function initSmoothScrolling() {
    document.querySelectorAll('a[href^="#"]').forEach(function (anchor) {
      anchor.addEventListener('click', function (e) {
        var targetId = this.getAttribute('href');
        if (targetId === '#') return;
        var target = document.querySelector(targetId);
        if (target) {
          e.preventDefault();
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          // Update URL without scroll jump
          history.pushState(null, '', targetId);
        }
      });
    });
  }

  /* --------------------------------------------------------------------------
     3. SCROLL-TRIGGERED FADE-IN ANIMATIONS (IntersectionObserver)
     -------------------------------------------------------------------------- */
  function initFadeInAnimations() {
    // Respect prefers-reduced-motion
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.querySelectorAll('.fade-in').forEach(function (el) {
        el.classList.add('fade-in--visible');
      });
      return;
    }

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('fade-in--visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -40px 0px' }
    );

    document.querySelectorAll('.fade-in').forEach(function (el) {
      observer.observe(el);
    });
  }

  /* --------------------------------------------------------------------------
     4. ACTIVE NAV LINK HIGHLIGHTING
     -------------------------------------------------------------------------- */
  function initActiveNavLink() {
    // If an active link is already explicitly defined in the HTML, respect it
    if (document.querySelector('.nav__link--active')) return;

    var currentPath = window.location.pathname;
    // Normalize: remove trailing slash, get filename
    var filename = currentPath.split('/').pop() || 'index.html';

    document.querySelectorAll('.nav__link').forEach(function (link) {
      var href = link.getAttribute('href');
      if (!href) return;
      var linkFile = href.split('/').pop().split('#')[0].split('?')[0];

      // Match index
      if (
        (filename === '' || filename === 'index.html') &&
        (linkFile === '' || linkFile === 'index.html' || href === './' || href === '/')
      ) {
        link.classList.add('nav__link--active');
      } else if (linkFile && filename === linkFile) {
        link.classList.add('nav__link--active');
      } else if (filename.indexOf('articles') !== -1 && linkFile === 'articles.html') {
        // Also highlight "Articles" when on an article sub-page
        link.classList.add('nav__link--active');
      }
    });
  }

  /* --------------------------------------------------------------------------
     5. BACK TO TOP BUTTON
     -------------------------------------------------------------------------- */
  function initBackToTop() {
    var btn = document.querySelector('.back-to-top');
    if (!btn) return;

    var threshold = 400;

    function toggle() {
      if (window.scrollY > threshold) {
        btn.classList.add('back-to-top--visible');
      } else {
        btn.classList.remove('back-to-top--visible');
      }
    }

    window.addEventListener('scroll', throttle(toggle, 100), { passive: true });
    toggle();

    btn.addEventListener('click', function (e) {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* --------------------------------------------------------------------------
     6. READING PROGRESS BAR (article pages)
     -------------------------------------------------------------------------- */
  function initReadingProgress() {
    var bar = document.querySelector('.reading-progress');
    if (!bar) return;

    var article = document.querySelector('.article-body') || document.querySelector('.main-content');
    if (!article) return;

    function update() {
      var rect = article.getBoundingClientRect();
      var articleTop = rect.top + window.scrollY;
      var articleHeight = article.offsetHeight;
      var scrolled = window.scrollY - articleTop;
      var progress = Math.min(Math.max(scrolled / (articleHeight - window.innerHeight), 0), 1);
      bar.style.width = (progress * 100).toFixed(1) + '%';
    }

    window.addEventListener('scroll', throttle(update, 50), { passive: true });
    update();
  }

  /* --------------------------------------------------------------------------
     7. SIDEBAR TABLE OF CONTENTS — active section tracking
     -------------------------------------------------------------------------- */
  function initTOCTracking() {
    var tocLinks = document.querySelectorAll('.toc__list a');
    if (!tocLinks.length) return;

    var headings = [];
    tocLinks.forEach(function (link) {
      var id = link.getAttribute('href');
      if (id && id.startsWith('#')) {
        var heading = document.querySelector(id);
        if (heading) headings.push({ el: heading, link: link });
      }
    });

    if (!headings.length) return;

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          var match = headings.find(function (h) { return h.el === entry.target; });
          if (!match) return;
          if (entry.isIntersecting) {
            tocLinks.forEach(function (l) { l.classList.remove('active'); });
            match.link.classList.add('active');
          }
        });
      },
      { rootMargin: '-80px 0px -60% 0px', threshold: 0 }
    );

    headings.forEach(function (h) { observer.observe(h.el); });
  }

  /* --------------------------------------------------------------------------
     8. IMAGE LAZY LOADING (fallback for browsers without native support)
     -------------------------------------------------------------------------- */
  function initLazyLoading() {
    // If native lazy-loading is supported, do nothing — the HTML already has loading="lazy"
    if ('loading' in HTMLImageElement.prototype) return;

    var images = document.querySelectorAll('img[loading="lazy"]');
    if (!images.length) return;

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            var img = entry.target;
            if (img.dataset.src) {
              img.src = img.dataset.src;
              img.removeAttribute('data-src');
            }
            observer.unobserve(img);
          }
        });
      },
      { rootMargin: '200px' }
    );

    images.forEach(function (img) { observer.observe(img); });
  }

  /* --------------------------------------------------------------------------
     9. FILTER TABS (Articles page)
     -------------------------------------------------------------------------- */
  function initFilterTabs() {
    var tabs = document.querySelectorAll('.filter-tab');
    var cards = document.querySelectorAll('[data-category]');
    if (!tabs.length || !cards.length) return;

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        // Update active tab
        tabs.forEach(function (t) { t.classList.remove('filter-tab--active'); });
        tab.classList.add('filter-tab--active');

        var filter = tab.getAttribute('data-filter');

        cards.forEach(function (card) {
          if (filter === 'all' || card.getAttribute('data-category') === filter) {
            card.style.display = '';
            // Re-trigger fade-in
            card.classList.remove('fade-in--visible');
            void card.offsetWidth; // force reflow
            card.classList.add('fade-in--visible');
          } else {
            card.style.display = 'none';
          }
        });
      });
    });

    // Check URL query parameter (?cat=xxx) on page load
    try {
      var urlParams = new URLSearchParams(window.location.search);
      var initialCat = urlParams.get('cat');
      if (initialCat) {
        var matchingTab = document.querySelector('.filter-tab[data-filter="' + initialCat + '"]');
        if (matchingTab) {
          matchingTab.click();
        }
      }
    } catch (e) {
      // Graceful fallback for older environments
    }
  }

  /* --------------------------------------------------------------------------
     UTILITY: Throttle
     -------------------------------------------------------------------------- */
  function throttle(fn, wait) {
    var lastTime = 0;
    return function () {
      var now = Date.now();
      if (now - lastTime >= wait) {
        lastTime = now;
        fn.apply(this, arguments);
      }
    };
  }

  /* --------------------------------------------------------------------------
     10. SOCIAL SHARING & CLIPBOARD COPY
     -------------------------------------------------------------------------- */
  function copyToClipboard(text, cb) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(cb).catch(function () {
        fallbackCopy(text, cb);
      });
    } else {
      fallbackCopy(text, cb);
    }
  }

  function fallbackCopy(text, cb) {
    var textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.left = '-9999px';
    textArea.style.top = '0';
    textArea.style.opacity = '0';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    try {
      document.execCommand('copy');
      if (cb) cb();
    } catch (err) {
      console.error('Fallback copy failed', err);
    }
    document.body.removeChild(textArea);
  }

  window.copyArticleLink = function (btn, url) {
    var targetUrl = url || window.location.href.split('#')[0];
    var originalHTML = btn.innerHTML;
    copyToClipboard(targetUrl, function () {
      btn.classList.add('btn-share--copied');
      btn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg> <span>Lien copié !</span>';
      setTimeout(function () {
        btn.classList.remove('btn-share--copied');
        btn.innerHTML = originalHTML;
      }, 2500);
    });
  };

  function initSocialSharing() {
    // Popup window for desktop social shares
    document.querySelectorAll('.btn-share:not(.btn-share--whatsapp):not(.btn-share--copy):not(.btn-share--native)').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        var href = this.getAttribute('href');
        if (!href || href.startsWith('#') || href.startsWith('mailto:')) return;
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        var width = 640;
        var height = 520;
        var left = Math.max(0, (window.innerWidth - width) / 2 + window.screenX);
        var top = Math.max(0, (window.innerHeight - height) / 2 + window.screenY);
        window.open(href, 'share-dialog', 'width=' + width + ',height=' + height + ',top=' + top + ',left=' + left + ',toolbar=0,status=0,menubar=0');
      });
    });

    // Native Web Share API on mobile
    if (navigator.share) {
      document.querySelectorAll('.btn-share--native').forEach(function (btn) {
        btn.style.display = 'inline-flex';
        btn.addEventListener('click', function (e) {
          e.preventDefault();
          var shareBar = this.closest('.article-share-bar') || this.closest('.social-share');
          var title = (shareBar && shareBar.getAttribute('data-article-title')) || document.title;
          var url = (shareBar && shareBar.getAttribute('data-article-url')) || window.location.href;
          navigator.share({
            title: title,
            text: title + ' - par Merlin SIMO',
            url: url
          }).catch(function () {});
        });
      });
    }
  }

  /* --------------------------------------------------------------------------
     11. COOKIE CONSENT BANNER & PRIVACY-FIRST AUDIENCE MEASUREMENT
     -------------------------------------------------------------------------- */
  var CONSENT_KEY = 'ms_cookie_consent_v1';

  function recordPageViewIfAllowed() {
    try {
      if (localStorage.getItem(CONSENT_KEY) !== 'all') return;
      var rawPath = (window.location.pathname || '/').replace(/^\/+|\/+$/g, '') || 'accueil';
      var slug = rawPath.replace(/\.html$/i, '').replace(/[^a-zA-Z0-9/_-]/g, '-').slice(0, 150);
      var seenKey = 'ms_viewed_' + slug;
      if (sessionStorage.getItem(seenKey)) return;
      sessionStorage.setItem(seenKey, '1');
      fetch('/api/views', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: slug }),
        keepalive: true
      }).catch(function () {});
    } catch (e) {}
  }

  function renderCookieBanner() {
    if (document.getElementById('msCookieBanner')) return;
    var banner = document.createElement('div');
    banner.id = 'msCookieBanner';
    banner.setAttribute('role', 'region');
    banner.setAttribute('aria-label', 'Préférences de confidentialité et cookies');
    banner.style.cssText = 'position:fixed;bottom:16px;left:16px;right:16px;max-width:720px;margin:0 auto;z-index:9999;background:#0f172a;color:#f8fafc;padding:16px 20px;border-radius:14px;box-shadow:0 18px 40px rgba(0,0,0,0.35);border:1px solid rgba(255,255,255,0.14);font-size:14px;line-height:1.55;';
    banner.innerHTML =
      '<div style="display:flex;flex-direction:column;gap:12px;">' +
      '<p style="margin:0;color:#e2e8f0;">Nous utilisons des cookies essentiels au bon fonctionnement du site et, avec votre accord, une mesure d\u2019audience interne anonyme sans pistage publicitaire. <a href="/politique-confidentialite.html" style="color:#fbbf24;text-decoration:underline;font-weight:600;">Politique de confidentialit\u00e9</a>.</p>' +
      '<div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:flex-end;">' +
      '<button type="button" id="msCookieEssential" style="background:transparent;color:#f8fafc;border:1px solid #64748b;padding:8px 14px;border-radius:8px;font-weight:600;cursor:pointer;font-size:13px;">Essentiels uniquement</button>' +
      '<button type="button" id="msCookieAccept" style="background:#fbbf24;color:#0f172a;border:none;padding:8px 16px;border-radius:8px;font-weight:700;cursor:pointer;font-size:13px;">Accepter</button>' +
      '</div></div>';
    document.body.appendChild(banner);

    document.getElementById('msCookieAccept').addEventListener('click', function () {
      try { localStorage.setItem(CONSENT_KEY, 'all'); } catch (e) {}
      banner.remove();
      recordPageViewIfAllowed();
    });
    document.getElementById('msCookieEssential').addEventListener('click', function () {
      try { localStorage.setItem(CONSENT_KEY, 'essential'); } catch (e) {}
      banner.remove();
    });
  }

  function initCookieConsent() {
    var saved = null;
    try { saved = localStorage.getItem(CONSENT_KEY); } catch (e) {}
    if (!saved) {
      renderCookieBanner();
    } else if (saved === 'all') {
      recordPageViewIfAllowed();
    }
    document.querySelectorAll('[data-open-cookies]').forEach(function (el) {
      el.addEventListener('click', function (e) {
        e.preventDefault();
        renderCookieBanner();
      });
    });
  }

  /* --------------------------------------------------------------------------
     12. VALIDATED FORMS WITH ANTI-SPAM HONEYPOT
     -------------------------------------------------------------------------- */
  function initValidatedForms() {
    document.querySelectorAll('form[data-ms-form]').forEach(function (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var kind = form.getAttribute('data-ms-form');
        var statusEl = form.querySelector('[data-ms-status]');
        var submitBtn = form.querySelector('button[type="submit"]');
        var fd = new FormData(form);
        var payload = {};
        fd.forEach(function (val, key) { payload[key] = String(val).trim(); });

        if (!payload.email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(payload.email)) {
          if (statusEl) {
            statusEl.textContent = 'Veuillez saisir une adresse e-mail valide.';
            statusEl.style.color = '#b91c1c';
          }
          return;
        }
        if (kind === 'contact' && (!payload.name || payload.name.length < 2 || !payload.message || payload.message.length < 10)) {
          if (statusEl) {
            statusEl.textContent = 'Veuillez renseigner votre nom (2+ caractères) et un message d\u2019au moins 10 caractères.';
            statusEl.style.color = '#b91c1c';
          }
          return;
        }

        var endpoint = kind === 'newsletter' ? '/api/newsletter' : '/api/contact';
        if (submitBtn) submitBtn.disabled = true;
        if (statusEl) {
          statusEl.textContent = 'Envoi sécurisé en cours...';
          statusEl.style.color = '#334155';
        }

        fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        })
          .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
          .then(function (res) {
            if (!res.ok) {
              if (statusEl) {
                statusEl.textContent = (res.data && res.data.error) || 'Une erreur est survenue.';
                statusEl.style.color = '#b91c1c';
              }
              return;
            }
            form.reset();
            if (statusEl) {
              statusEl.textContent = (res.data && res.data.message) || 'Envoyé avec succès !';
              statusEl.style.color = '#15803d';
            }
          })
          .catch(function () {
            if (statusEl) {
              statusEl.textContent = 'Connexion momentanément indisponible. Vous pouvez nous joindre sur WhatsApp.';
              statusEl.style.color = '#b91c1c';
            }
          })
          .finally(function () {
            if (submitBtn) submitBtn.disabled = false;
          });
      });
    });
  }

  /* --------------------------------------------------------------------------
     INIT ON DOM READY
     -------------------------------------------------------------------------- */
  document.addEventListener('DOMContentLoaded', function () {
    initMobileMenu();
    initSmoothScrolling();
    initFadeInAnimations();
    initActiveNavLink();
    initBackToTop();
    initReadingProgress();
    initTOCTracking();
    initLazyLoading();
    initFilterTabs();
    initSocialSharing();
    initCookieConsent();
    initValidatedForms();
  });
})();
