/* ==========================================================================
   PDF Editor Studio — Early Boot Script (No inline scripts needed for CSP)
   Applies saved theme before paint, captures beforeinstallprompt early, and
   arms an unconditional splash fail-safe timer so boot can never deadlock.
   ========================================================================== */
(function () {
  'use strict';

  try {
    var savedTheme = localStorage.getItem('pdfstudio_theme');
    if (savedTheme === 'dark' || savedTheme === 'light') {
      document.documentElement.setAttribute('data-theme', savedTheme);
    }
  } catch (_) {}

  window.__deferredPwaPrompt = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    window.__deferredPwaPrompt = e;
    window.dispatchEvent(new CustomEvent('pwa-prompt-ready'));
  });

  window.__bootSplashUpdating = false;
  window.__dismissBootSplashNow = function () {
    var splash = document.getElementById('bootSplash');
    if (!splash || splash.dataset.dismissed === '1') return;
    splash.dataset.dismissed = '1';
    splash.classList.add('dismissed');
    setTimeout(function () {
      splash.classList.add('hidden');
    }, 260);
  };

  setTimeout(function () {
    if (!window.__bootSplashUpdating) {
      window.__dismissBootSplashNow();
    }
  }, 2150);

  setTimeout(function () {
    window.__dismissBootSplashNow();
  }, 8000);
})();
