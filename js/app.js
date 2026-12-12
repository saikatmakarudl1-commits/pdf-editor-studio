/* ==========================================================================
   PDF Editor Studio v3.2 — App Bootstrap, Router, Theme, Auto-Update Engine,
   Dedicated WebAPK Installer & Action-Capable Bottom-Left AI Assistant
   ========================================================================== */

(function () {
  'use strict';

  const LAST_CHECK_KEY = 'pdfstudio_last_update_check';
  const LOOP_BUILD_KEY = 'pdfstudio_last_auto_update_build';
  const LOOP_TS_KEY = 'pdfstudio_last_auto_update_ts';
  const LOOP_COOLDOWN_MS = 30000;
  const RUNTIME_RECHECK_MS = 15 * 60 * 1000;

  let lastRuntimeCheckAt = Date.now();
  let latestServerMeta = null;

  // ==================== ROUTER ====================
  window.AppRouter = {
    switchView(viewName) {
      window.AppState.view = viewName;
      document.querySelectorAll('.app-view').forEach((v) => {
        v.classList.toggle('active', v.id === `view-${viewName}`);
      });
      document.querySelectorAll('.nav-pill[data-view], .mobile-tab[data-view]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.view === viewName);
      });
      if (viewName === 'files' || viewName === 'recents') {
        window.AppHome?.refreshLibraries();
      }
      if (viewName === 'settings') {
        updateStorageStats();
        refreshSettingsVersionSummary();
      }
      window.UI.refreshIcons();
    }
  };

  // ==================== HOME & RECENTS LIBRARIES ====================
  window.AppHome = {
    async refreshLibraries() {
      try {
        const docs = await window.LocalVault.getAll();
        const query = (document.getElementById('librarySearchInput')?.value || '').trim().toLowerCase();
        const filtered = query ? docs.filter((d) => d.name.toLowerCase().includes(query)) : docs;

        this.renderGrid('savedFilesGrid', filtered, 'No saved PDFs yet. Upload or create a PDF to start editing offline.');
        this.renderGrid('recentsList', docs.slice(0, 12), 'No recent documents yet.');
      } catch (err) {
        console.warn('IndexedDB unavailable:', err);
      }
    },

    renderGrid(containerId, items, emptyMessage) {
      const grid = document.getElementById(containerId);
      if (!grid) return;
      if (!items.length) {
        grid.innerHTML = `<div class="empty-state-inline">${window.UI.escapeHtml(emptyMessage)}</div>`;
        return;
      }

      grid.innerHTML = items
        .map(
          (doc) => `
        <div class="file-item-card">
          <div class="file-item-top">
            <div class="file-thumb-icon">PDF</div>
            <div class="file-item-info">
              <div class="file-item-name" title="${window.UI.escapeHtml(doc.name)}">${window.UI.escapeHtml(doc.name)}</div>
              <div class="file-item-meta">${Number(doc.pages) || 1} page${Number(doc.pages) > 1 ? 's' : ''} • ${window.UI.formatBytes(doc.size)} • ${new Date(doc.updatedAt).toLocaleDateString()}</div>
            </div>
          </div>
          <div class="file-item-actions">
            <button class="btn-primary btn-sm" data-open-doc="${window.UI.escapeHtml(doc.id)}">Open</button>
            <button class="btn-outline btn-sm" data-dl-doc="${window.UI.escapeHtml(doc.id)}">Download</button>
            <button class="btn-outline btn-sm" data-del-doc="${window.UI.escapeHtml(doc.id)}" title="Delete" style="flex:0 0 auto;padding:7px 10px;">×</button>
          </div>
        </div>`
        )
        .join('');

      grid.querySelectorAll('[data-open-doc]').forEach((b) => {
        b.addEventListener('click', async () => {
          const rec = await window.LocalVault.getById(b.dataset.openDoc);
          if (rec) await window.EditorCore.loadPdfBytes(rec.bytes, rec.name, rec.id, true);
        });
      });

      grid.querySelectorAll('[data-dl-doc]').forEach((b) => {
        b.addEventListener('click', async () => {
          const rec = await window.LocalVault.getById(b.dataset.dlDoc);
          if (rec) window.UI.downloadBlob(new Blob([rec.bytes], { type: 'application/pdf' }), rec.name);
        });
      });

      grid.querySelectorAll('[data-del-doc]').forEach((b) => {
        b.addEventListener('click', async () => {
          await window.LocalVault.deleteById(b.dataset.delDoc);
          this.refreshLibraries();
          window.UI.toast('Removed from local storage', 'info', 1800);
        });
      });
    }
  };

  // ==================== THEME MANAGEMENT ====================
  function applyTheme(theme) {
    const t = theme === 'dark' ? 'dark' : 'light';
    window.AppState.settings.theme = t;
    try { localStorage.setItem('pdfstudio_theme', t); } catch (_) {}
    document.documentElement.setAttribute('data-theme', t);
    const icon = document.getElementById('themeIcon');
    if (icon) {
      icon.setAttribute('data-lucide', t === 'dark' ? 'sun' : 'moon');
      window.UI.refreshIcons();
    }
  }

  // ==================== STORAGE STATS ====================
  async function updateStorageStats() {
    const el = document.getElementById('storageUsageText');
    if (!el) return;
    try {
      const docs = await window.LocalVault.getAll();
      const totalBytes = docs.reduce((acc, d) => acc + (d.size || 0), 0);
      el.textContent = `${docs.length} document(s) stored offline (${window.UI.formatBytes(totalBytes)}).`;
    } catch {
      el.textContent = 'Offline storage ready.';
    }
  }

  // ==================== AUTO-UPDATE ENGINE & VERSION MODAL ====================
  function getConnectionStability() {
    if (!navigator.onLine) return { stable: false, reason: 'offline' };
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (conn) {
      if (conn.saveData === true) return { stable: false, reason: 'save-data' };
      if (conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g') {
        return { stable: false, reason: 'slow-2g' };
      }
      if (typeof conn.rtt === 'number' && conn.rtt > 1200) {
        return { stable: false, reason: 'high-rtt' };
      }
    }
    return { stable: true, reason: 'online' };
  }

  async function fetchRemoteVersion(timeoutMs = 1800) {
    if (!navigator.onLine) return null;
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const res = await fetch(`/version.json?t=${Date.now()}`, {
        cache: 'no-store',
        signal: ctrl ? ctrl.signal : undefined
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (!data || data.offline || !data.version || !data.build) return null;
      latestServerMeta = data;
      try { localStorage.setItem(LAST_CHECK_KEY, String(Date.now())); } catch (_) {}
      lastRuntimeCheckAt = Date.now();
      return data;
    } catch (_) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function isVersionNewerOrChanged(remote) {
    if (!remote) return false;
    return remote.version !== window.APP_VERSION || remote.build !== window.APP_BUILD;
  }

  function shouldBreakReloadLoop(targetKey) {
    try {
      const lastBuild = sessionStorage.getItem(LOOP_BUILD_KEY);
      const lastTs = parseInt(sessionStorage.getItem(LOOP_TS_KEY) || '0', 10);
      return lastBuild === targetKey && Date.now() - lastTs < LOOP_COOLDOWN_MS;
    } catch (_) {
      return false;
    }
  }

  function markAutoUpdateAttempt(targetKey) {
    try {
      sessionStorage.setItem(LOOP_BUILD_KEY, targetKey);
      sessionStorage.setItem(LOOP_TS_KEY, String(Date.now()));
    } catch (_) {}
  }

  async function getSwAndCacheInfo() {
    let swState = 'Unsupported';
    let reg = null;
    if ('serviceWorker' in navigator) {
      try {
        reg = await navigator.serviceWorker.getRegistration('/');
        if (!reg) swState = 'Not registered';
        else if (reg.waiting) swState = 'Update waiting';
        else if (reg.installing) swState = 'Installing';
        else if (reg.active) swState = 'Active';
        else swState = 'Registered';
      } catch (_) {
        swState = 'Unavailable';
      }
    }

    let cacheName = `pdf-editor-studio-v${window.APP_VERSION}`;
    let totalCount = 0;
    let appCount = 0;
    let cdnCount = 0;
    if ('caches' in window) {
      try {
        const keys = await caches.keys();
        const studioKeys = keys.filter((k) => k.startsWith('pdf-editor-studio-'));
        const activeKey = studioKeys[studioKeys.length - 1] || keys[0];
        if (activeKey) {
          cacheName = activeKey;
          const cache = await caches.open(activeKey);
          const reqs = await cache.keys();
          totalCount = reqs.length;
          for (const req of reqs) {
            try {
              const u = new URL(req.url);
              if (u.origin === location.origin) appCount++;
              else cdnCount++;
            } catch (_) {
              appCount++;
            }
          }
        }
      } catch (_) {}
    }

    return { swState, reg, cacheName, totalCount, appCount, cdnCount };
  }

  async function refreshAppShellInCache(cacheName) {
    if (!('caches' in window)) return;
    const shellUrls = [
      '/',
      '/index.html',
      '/manifest.json',
      '/css/styles.css',
      '/js/pwa-boot.js',
      '/js/config.js',
      '/js/editor-core.js',
      '/js/editor-tools.js',
      '/js/pdf-export.js',
      '/js/converters.js',
      '/js/app.js'
    ];
    try {
      const cache = await caches.open(cacheName || `pdf-editor-studio-v${window.APP_VERSION}`);
      await Promise.allSettled(
        shellUrls.map((url) =>
          fetch(url, { cache: 'reload' }).then((res) => {
            if (res && res.ok) return cache.put(url, res);
          })
        )
      );
    } catch (_) {}
  }

  async function activateWaitingOrReload(reg) {
    let reloaded = false;
    const reloadOnce = () => {
      if (reloaded) return;
      reloaded = true;
      window.AppState.allowUnloadForUpdate = true;
      window.location.reload();
    };

    if ('serviceWorker' in navigator && reg) {
      try {
        await reg.update();
      } catch (_) {}

      const waitWorker = reg.waiting || reg.installing;
      if (waitWorker && waitWorker.state !== 'installed' && !reg.waiting) {
        await new Promise((resolve) => {
          const timer = setTimeout(resolve, 4500);
          waitWorker.addEventListener('statechange', () => {
            if (waitWorker.state === 'installed' || waitWorker.state === 'redundant') {
              clearTimeout(timer);
              resolve();
            }
          });
        });
      }

      if (reg.waiting) {
        navigator.serviceWorker.addEventListener('controllerchange', reloadOnce, { once: true });
        try {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        } catch (_) {}
        setTimeout(reloadOnce, 2200);
        return;
      }

      if (reg.active) {
        try {
          reg.active.postMessage({ type: 'REFRESH_SHELL' });
        } catch (_) {}
      }
    }

    await refreshAppShellInCache();
    reloadOnce();
  }

  function refreshSettingsVersionSummary() {
    const el = document.getElementById('settingsVersionSummary');
    if (el) {
      el.textContent = `Installed v${window.APP_VERSION} (Build ${window.APP_BUILD}) • Check release notes, offline cache & force update`;
    }
  }

  function showRuntimeUpdateBanner(remote) {
    const banner = document.getElementById('runtimeUpdateBanner');
    const txt = document.getElementById('runtimeUpdateBannerText');
    if (!banner || !txt) return;
    const verLabel = remote?.version ? `v${remote.version}` : 'New Build';
    txt.textContent = window.AppState.dirty
      ? `Update Ready (${verLabel}) — Reload When Saved`
      : `Update Ready (${verLabel}) — Click Reload to apply`;
    banner.classList.remove('hidden');
  }

  async function runBootUpdateCheck() {
    const splashText = document.getElementById('bootSplashText');
    const dismissSplash = () => {
      window.__bootSplashUpdating = false;
      window.__dismissBootSplashNow?.();
    };

    const stability = getConnectionStability();
    if (!stability.stable) {
      if (splashText) {
        splashText.textContent =
          stability.reason === 'offline' ? 'Starting in offline mode...' : 'Opening cached studio...';
      }
      setTimeout(dismissSplash, 40);
      return;
    }

    const normalFailSafe = setTimeout(() => {
      if (!window.__bootSplashUpdating) dismissSplash();
    }, 2050);

    try {
      const [remoteRes, regRes] = await Promise.allSettled([
        fetchRemoteVersion(1800),
        'serviceWorker' in navigator ? navigator.serviceWorker.getRegistration('/') : Promise.resolve(null)
      ]);
      const remote = remoteRes.status === 'fulfilled' ? remoteRes.value : null;
      const reg = regRes.status === 'fulfilled' ? regRes.value : null;

      const hasUpdate = isVersionNewerOrChanged(remote) || !!reg?.waiting;
      if (!hasUpdate) {
        clearTimeout(normalFailSafe);
        dismissSplash();
        return;
      }

      const targetKey = remote ? `${remote.version}|${remote.build}` : 'waiting-sw';
      if (shouldBreakReloadLoop(targetKey)) {
        clearTimeout(normalFailSafe);
        dismissSplash();
        return;
      }

      window.__bootSplashUpdating = true;
      clearTimeout(normalFailSafe);
      markAutoUpdateAttempt(targetKey);

      if (splashText) {
        splashText.textContent = `Updating PDF Editor to v${remote?.version || window.APP_VERSION}...`;
      }

      // Bounded 8-second cap so a mid-download network drop can never hang boot
      const hardCap = setTimeout(() => dismissSplash(), 8000);
      try {
        await activateWaitingOrReload(reg);
      } finally {
        clearTimeout(hardCap);
      }
    } catch (_) {
      clearTimeout(normalFailSafe);
      dismissSplash();
    }
  }

  async function runQuietRuntimeUpdateCheck() {
    if (!getConnectionStability().stable) return;
    try {
      const [remote, reg] = await Promise.all([
        fetchRemoteVersion(1800),
        'serviceWorker' in navigator ? navigator.serviceWorker.getRegistration('/') : Promise.resolve(null)
      ]);
      if (isVersionNewerOrChanged(remote) || reg?.waiting) {
        showRuntimeUpdateBanner(remote);
      }
    } catch (_) {}
  }

  function initUpdatesUi() {
    refreshSettingsVersionSummary();

    const modal = document.getElementById('updatesModal');
    const openBtns = [
      document.getElementById('btnOpenUpdatesModal'),
      document.getElementById('updatesInfoRow')
    ];
    const closeBtns = [
      document.getElementById('btnCloseUpdatesModal'),
      document.getElementById('btnFooterCloseUpdatesModal')
    ];

    const renderUpdatesModalInfo = async (probeRemote = true) => {
      const installedEl = document.getElementById('updInstalledVersion');
      const serverEl = document.getElementById('updServerVersion');
      const checkedEl = document.getElementById('updLastChecked');
      const notesEl = document.getElementById('updReleaseNotes');
      const cacheEl = document.getElementById('updCacheStatus');
      const bannerEl = document.getElementById('updStatusBanner');

      if (bannerEl) {
        bannerEl.classList.add('hidden');
        bannerEl.textContent = '';
      }

      if (installedEl) {
        installedEl.textContent = `v${window.APP_VERSION} (Build ${window.APP_BUILD})`;
      }
      if (notesEl) {
        notesEl.textContent = latestServerMeta?.notes || window.APP_UPDATE_NOTES;
      }

      const lastTs = parseInt((() => { try { return localStorage.getItem(LAST_CHECK_KEY) || '0'; } catch (_) { return '0'; } })(), 10);
      if (checkedEl) {
        checkedEl.textContent = lastTs > 0 ? new Date(lastTs).toLocaleString() : 'Never';
      }

      if (serverEl) {
        serverEl.textContent = navigator.onLine ? 'Checking server...' : 'Offline — running local build';
      }

      const swPromise = getSwAndCacheInfo();
      const remote = probeRemote && navigator.onLine ? await fetchRemoteVersion(3500) : latestServerMeta;
      const swInfo = await swPromise;

      if (serverEl) {
        if (!navigator.onLine) {
          serverEl.textContent = 'Offline — running local build';
        } else if (remote) {
          const badge = isVersionNewerOrChanged(remote) ? ' (Update available)' : ' (Up to date)';
          serverEl.textContent = `v${remote.version} (Build ${remote.build})${badge}`;
        } else {
          serverEl.textContent = 'Server unreachable — using local build';
        }
      }

      const updatedTs = parseInt((() => { try { return localStorage.getItem(LAST_CHECK_KEY) || '0'; } catch (_) { return '0'; } })(), 10);
      if (checkedEl) {
        checkedEl.textContent = updatedTs > 0 ? new Date(updatedTs).toLocaleString() : 'Just now';
      }

      if (notesEl) {
        notesEl.textContent = remote?.notes || window.APP_UPDATE_NOTES;
      }

      if (cacheEl) {
        cacheEl.textContent = `${swInfo.swState} • ${swInfo.totalCount} cached (${swInfo.appCount} app + ${swInfo.cdnCount} CDN)`;
      }
    };

    const openUpdatesModal = async () => {
      modal?.classList.remove('hidden');
      window.UI.refreshIcons();
      await renderUpdatesModalInfo(true);
    };

    const closeUpdatesModal = () => modal?.classList.add('hidden');

    openBtns.forEach((el) => {
      el?.addEventListener('click', (e) => {
        if (e.currentTarget === document.getElementById('updatesInfoRow') && e.target.closest('#btnOpenUpdatesModal')) {
          return;
        }
        openUpdatesModal();
      });
    });
    document.getElementById('updatesInfoRow')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openUpdatesModal();
      }
    });

    closeBtns.forEach((b) => b?.addEventListener('click', closeUpdatesModal));
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) closeUpdatesModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal && !modal.classList.contains('hidden')) {
        closeUpdatesModal();
      }
    });

    document.getElementById('btnCheckUpdatesNow')?.addEventListener('click', async () => {
      await renderUpdatesModalInfo(true);
      if (!navigator.onLine) {
        window.UI.toast('Offline — running local build.', 'info');
      } else if (isVersionNewerOrChanged(latestServerMeta)) {
        window.UI.toast(`Update v${latestServerMeta.version} is available!`, 'info');
      } else {
        window.UI.toast('You are on the latest version.', 'success', 2200);
      }
    });

    document.getElementById('btnForceUpdateNow')?.addEventListener('click', async () => {
      const bannerEl = document.getElementById('updStatusBanner');
      const forceBtn = document.getElementById('btnForceUpdateNow');
      const showNote = (msg) => {
        if (!bannerEl) return;
        bannerEl.textContent = msg;
        bannerEl.classList.remove('hidden');
      };

      // 1. Verify online connectivity first — NEVER wipe offline caches while offline
      if (!navigator.onLine) {
        const msg = 'You are offline. Connect to a stable internet connection before forcing an update — offline caches were kept intact.';
        showNote(msg);
        window.UI.toast('Offline: cannot force update right now.', 'error', 4500);
        return;
      }

      // 2. Check unsaved edits before reloading
      if (window.AppState.dirty) {
        const proceed = window.confirm(
          'You have unsaved edits in the PDF Editor. Force updating will reload the app and discard unsaved edits unless you save first. Continue?'
        );
        if (!proceed) return;
      }

      if (forceBtn) forceBtn.disabled = true;
      showNote('Verifying server connectivity & latest manifest...');

      try {
        // 3. Fetch /version.json?t=... with cache: 'no-store' and 5s AbortController timeout
        const remote = await fetchRemoteVersion(5000);
        if (!remote) {
          showNote('Could not reach update server within 5s. Offline caches were preserved safely.');
          window.UI.toast('Update server unreachable. Offline cache preserved.', 'error', 4500);
          return;
        }

        showNote(`Applying v${remote.version} (Build ${remote.build})...`);

        const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration('/') : null;
        if (reg) {
          try { await reg.update(); } catch (_) {}
        }

        // Clear only stale Service Worker caches (keep IndexedDB LocalVault, signatures, and settings safe!)
        if ('caches' in window) {
          try {
            const keys = await caches.keys();
            const currentCache = `pdf-editor-studio-v${remote.version}`;
            await Promise.all(
              keys
                .filter((k) => k !== currentCache && k !== `pdf-editor-studio-v${window.APP_VERSION}`)
                .map((k) => caches.delete(k))
            );
          } catch (_) {}
        }

        await activateWaitingOrReload(reg);
      } catch (err) {
        showNote(`Update failed safely: ${err.message}. Offline data was kept intact.`);
        window.UI.toast(`Update failed: ${err.message}`, 'error', 4500);
      } finally {
        if (forceBtn) forceBtn.disabled = false;
      }
    });

    // Non-intrusive runtime update banner actions
    document.getElementById('btnApplyRuntimeUpdate')?.addEventListener('click', async () => {
      if (window.AppState.dirty) {
        const ok = window.confirm('You have unsaved edits in the Editor. Reload now to apply the update?');
        if (!ok) return;
      }
      const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration('/') : null;
      await activateWaitingOrReload(reg);
    });

    document.getElementById('btnDismissRuntimeUpdate')?.addEventListener('click', () => {
      document.getElementById('runtimeUpdateBanner')?.classList.add('hidden');
    });

    window.addEventListener('online', () => {
      runQuietRuntimeUpdateCheck();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - lastRuntimeCheckAt > RUNTIME_RECHECK_MS) {
        runQuietRuntimeUpdateCheck();
      }
    });
  }

  // ==================== DEDICATED WEBAPK / PWA INSTALL MANAGER ====================
  function isRunningStandalone() {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: window-controls-overlay)').matches ||
      window.navigator.standalone === true
    );
  }

  function detectDeviceOs() {
    const ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
      return 'ios';
    }
    if (/Android/i.test(ua)) return 'android';
    return 'desktop';
  }

  function isInAppWebView() {
    const ua = navigator.userAgent || '';
    return /FBAN|FBAV|Instagram|Line\/|MicroMessenger|Telegram|WhatsApp|; wv\)/i.test(ua);
  }

  function initOfflineAndPwa() {
    const headerInstallBtn = document.getElementById('btnOfflineInstall');
    const settingsInstallBtn = document.getElementById('btnSettingsInstallPwa');
    const settingsInstallHint = document.getElementById('pwaInstallHint');
    const modal = document.getElementById('installAppModal');
    const modalOneTapBtn = document.getElementById('btnModalOneTapInstall');
    const readyBadge = document.getElementById('installReadyBadge');
    const statusNote = document.getElementById('installStatusNote');
    const selfCheckList = document.getElementById('installSelfCheckList');
    const closeBtns = [
      document.getElementById('btnCloseInstallModal'),
      document.getElementById('btnFooterCloseInstallModal')
    ];

    if (window.__deferredPwaPrompt) {
      window.AppState.deferredInstallPrompt = window.__deferredPwaPrompt;
    }

    if (
      'serviceWorker' in navigator &&
      (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')
    ) {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .catch(() => navigator.serviceWorker.register('./sw.js'))
        .catch((e) => console.warn('SW register:', e));
    }

    const currentOs = detectDeviceOs();
    document.querySelectorAll('.install-guide-card[data-os-card]').forEach((card) => {
      card.classList.toggle('is-current-os', card.dataset.osCard === currentOs);
    });

    const runInstallSelfCheck = async () => {
      if (!selfCheckList) return;
      const rows = [];

      const secureOk = !!window.isSecureContext;
      rows.push({
        label: 'HTTPS / Secure Origin',
        status: secureOk ? 'Pass' : 'Blocked',
        cls: secureOk ? 'check-ok' : 'check-fail'
      });

      let swStatusText = 'Missing';
      let swCls = 'check-fail';
      if ('serviceWorker' in navigator) {
        try {
          const reg = await navigator.serviceWorker.getRegistration('/');
          if (reg?.active) {
            swStatusText = navigator.serviceWorker.controller ? 'Active & Controlling' : 'Active';
            swCls = 'check-ok';
          } else if (reg?.installing || reg?.waiting) {
            swStatusText = 'Installing';
            swCls = 'check-warn';
          }
        } catch (_) {}
      }
      rows.push({ label: 'Service Worker (/sw.js)', status: swStatusText, cls: swCls });

      let manifestText = 'Checking...';
      let manifestCls = 'check-warn';
      try {
        const res = await fetch('/manifest.json', { cache: 'no-cache' });
        if (res.ok) {
          const mf = await res.json();
          const has192 = Array.isArray(mf.icons) && mf.icons.some((ic) => ic.sizes?.includes('192x192'));
          const has512 = Array.isArray(mf.icons) && mf.icons.some((ic) => ic.sizes?.includes('512x512'));
          const hasMaskable = Array.isArray(mf.icons) && mf.icons.some((ic) => String(ic.purpose || '').includes('maskable'));
          if (mf.display === 'standalone' && mf.start_url && has192 && has512 && hasMaskable) {
            manifestText = 'Valid (Standalone + Icons)';
            manifestCls = 'check-ok';
          } else {
            manifestText = 'Incomplete icons/display';
            manifestCls = 'check-warn';
          }
        } else {
          manifestText = `HTTP ${res.status}`;
          manifestCls = 'check-fail';
        }
      } catch (_) {
        manifestText = 'Unavailable';
        manifestCls = 'check-warn';
      }
      rows.push({ label: 'WebAPK Manifest & Icons', status: manifestText, cls: manifestCls });

      selfCheckList.innerHTML = rows
        .map(
          (r) =>
            `<div class="check-item"><span>${window.UI.escapeHtml(r.label)}</span><span class="${r.cls}">${window.UI.escapeHtml(r.status)}</span></div>`
        )
        .join('');
    };

    const syncInstallUi = () => {
      const standalone = isRunningStandalone();
      const hasNativePrompt = !!(window.AppState.deferredInstallPrompt || window.__deferredPwaPrompt);

      if (headerInstallBtn) {
        headerInstallBtn.style.display = standalone ? 'none' : 'grid';
      }

      if (settingsInstallBtn) {
        if (standalone) {
          settingsInstallBtn.textContent = 'Installed as Dedicated App';
          settingsInstallBtn.disabled = true;
          if (settingsInstallHint) {
            settingsInstallHint.textContent = 'You are running the dedicated offline PDF Editor WebAPK.';
          }
        } else {
          settingsInstallBtn.textContent = hasNativePrompt ? 'Install App (Ready)' : 'Install App';
          settingsInstallBtn.disabled = false;
        }
      }

      if (readyBadge) {
        readyBadge.className = 'status-pill-neutral';
        if (standalone) {
          readyBadge.textContent = 'Dedicated App Active';
          readyBadge.className = 'status-pill-on';
        } else if (hasNativePrompt) {
          readyBadge.textContent = 'Native WebAPK Ready';
          readyBadge.className = 'status-pill-neutral status-pill-ready';
        } else if (currentOs === 'ios') {
          readyBadge.textContent = 'Safari Manual Add';
        } else {
          readyBadge.textContent = 'Browser Menu Install';
        }
      }

      if (modalOneTapBtn) {
        modalOneTapBtn.classList.remove('installed', 'hidden');
        if (standalone) {
          modalOneTapBtn.textContent = 'Installed as Dedicated App';
          modalOneTapBtn.disabled = true;
          modalOneTapBtn.classList.add('installed');
        } else if (hasNativePrompt) {
          modalOneTapBtn.textContent = 'Install App Now (One-Tap)';
          modalOneTapBtn.disabled = false;
        } else if (currentOs === 'ios') {
          // Do not show a misleading one-tap install button on iOS/iPadOS Safari
          modalOneTapBtn.classList.add('hidden');
        } else {
          modalOneTapBtn.textContent = 'Install via Browser Menu (See Status)';
          modalOneTapBtn.disabled = false;
        }
      }

      if (statusNote && !standalone && !hasNativePrompt) {
        if (currentOs === 'ios') {
          statusNote.textContent =
            'iOS/iPadOS Safari requires manual installation: tap the Share icon at the bottom of Safari and choose "Add to Home Screen".';
          statusNote.classList.remove('hidden');
        } else if (isInAppWebView()) {
          statusNote.textContent =
            'You opened this inside an in-app browser/WebView, which blocks WebAPK installs. Open in Chrome or Edge, then tap ⋮ → "Install app".';
          statusNote.classList.remove('hidden');
        }
      }
    };

    const openInstallModal = () => {
      if (statusNote) {
        statusNote.classList.add('hidden');
        statusNote.textContent = '';
      }
      syncInstallUi();
      runInstallSelfCheck();
      modal?.classList.remove('hidden');
      window.UI.refreshIcons();
    };

    const closeInstallModal = () => {
      modal?.classList.add('hidden');
    };

    window.addEventListener('pwa-prompt-ready', () => {
      window.AppState.deferredInstallPrompt = window.__deferredPwaPrompt;
      syncInstallUi();
    });

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      window.__deferredPwaPrompt = e;
      window.AppState.deferredInstallPrompt = e;
      syncInstallUi();
    });

    window.addEventListener('appinstalled', () => {
      window.__deferredPwaPrompt = null;
      window.AppState.deferredInstallPrompt = null;
      syncInstallUi();
      closeInstallModal();
      window.UI.toast('PDF Editor App installed! You can now launch it offline from your home screen.', 'success', 5000);
    });

    headerInstallBtn?.addEventListener('click', openInstallModal);
    settingsInstallBtn?.addEventListener('click', openInstallModal);
    closeBtns.forEach((btn) => btn?.addEventListener('click', closeInstallModal));
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) closeInstallModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal && !modal.classList.contains('hidden')) {
        closeInstallModal();
      }
    });

    modalOneTapBtn?.addEventListener('click', async () => {
      if (isRunningStandalone()) return;

      const promptEvt = window.AppState.deferredInstallPrompt || window.__deferredPwaPrompt;
      if (promptEvt) {
        try {
          await promptEvt.prompt();
          const choice = await promptEvt.userChoice;
          if (choice.outcome === 'accepted') {
            window.UI.toast('Installing dedicated PDF Editor WebAPK...', 'success', 4500);
            window.__deferredPwaPrompt = null;
            window.AppState.deferredInstallPrompt = null;
            closeInstallModal();
          } else if (statusNote) {
            statusNote.textContent =
              'Install prompt dismissed. Browsers may enforce a short cooldown before showing one-tap again — you can install anytime from the browser ⋮ menu → "Install app".';
            statusNote.classList.remove('hidden');
          }
          syncInstallUi();
          return;
        } catch (err) {
          console.warn('Native install prompt error:', err);
        }
      }

      if (statusNote) {
        if (currentOs === 'ios') {
          statusNote.textContent =
            'Safari on iOS/iPadOS requires manual adding: tap the Share button, then select "Add to Home Screen".';
        } else if (isInAppWebView()) {
          statusNote.textContent =
            'In-app WebViews cannot mint WebAPKs. Open this URL in Chrome, Edge, or Brave and choose menu → "Install app".';
        } else if (currentOs === 'android') {
          statusNote.textContent =
            'One-tap prompt has not fired yet (either the WebAPK is already installed, recently dismissed during cooldown, or not Chromium). Open Chrome\'s ⋮ menu → "Install app" — choose "Install", NOT "Create shortcut".';
        } else {
          statusNote.textContent =
            'Native one-tap prompt is not active (app may already be installed, in Incognito/non-Chromium, or in cooldown). Use your browser menu → "Install app" (choose Install, not Create shortcut).';
        }
        statusNote.classList.remove('hidden');
      }
    });

    syncInstallUi();
  }

  // ========================================================================
  // ACTION-CAPABLE FLOATING AI ASSISTANT (BOTTOM-LEFT)
  // ========================================================================
  function initAiAssistant() {
    const fab = document.getElementById('aiFabBtn');
    const drawer = document.getElementById('aiDrawer');
    const closeBtn = document.getElementById('btnCloseAiDrawer');
    const form = document.getElementById('aiChatForm');
    const input = document.getElementById('aiChatInput');
    const messages = document.getElementById('aiMessages');
    const attachBtn = document.getElementById('btnAiAttach');
    const fileInput = document.getElementById('aiFileInput');
    const attachedBar = document.getElementById('aiAttachedBar');

    let aiFiles = [];

    const updateAiLabel = () => {
      const lbl = document.getElementById('aiModeLabel');
      if (lbl) {
        lbl.textContent = window.AppState.settings.geminiKey
          ? 'Gemini Cloud + Local Actions'
          : 'Action Agent • Works Offline';
      }
    };
    updateAiLabel();
    window.refreshAiModeLabel = updateAiLabel;

    const renderAttachedBar = () => {
      if (!attachedBar) return;
      if (!aiFiles.length) {
        attachedBar.classList.add('hidden');
        attachedBar.innerHTML = '';
        return;
      }
      attachedBar.classList.remove('hidden');
      attachedBar.innerHTML = aiFiles
        .map(
          (f, i) => `
        <span class="ai-file-chip" title="${window.UI.escapeHtml(f.name)}">
          <span>📄 ${window.UI.escapeHtml(f.name)}</span>
          <button type="button" data-ai-rm="${i}" style="font-weight:800;padding:0 2px;">×</button>
        </span>`
        )
        .join('');
      attachedBar.querySelectorAll('[data-ai-rm]').forEach((b) => {
        b.addEventListener('click', () => {
          aiFiles.splice(parseInt(b.dataset.aiRm, 10), 1);
          renderAttachedBar();
        });
      });
    };

    const appendMsg = (text, role = 'bot') => {
      const div = document.createElement('div');
      div.className = `ai-msg ${role}`;
      div.textContent = text;
      messages.appendChild(div);
      messages.scrollTop = messages.scrollHeight;
      return div;
    };

    const attachDownloadCard = (msgEl, pkg, summaryText) => {
      msgEl.textContent = summaryText;
      const card = document.createElement('div');
      card.className = 'ai-download-card';
      card.innerHTML = `
        <div style="min-width:0;flex:1;">
          <div style="font-weight:700;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${window.UI.escapeHtml(pkg.fileName)}</div>
          <div style="font-size:11px;color:var(--text-muted);">${window.UI.formatBytes(pkg.blob.size)}</div>
        </div>
        <button type="button" class="btn-primary btn-sm" style="flex-shrink:0;">Download</button>
      `;
      card.querySelector('button').addEventListener('click', () => window.UI.downloadBlob(pkg.blob, pkg.fileName));
      msgEl.appendChild(card);
      messages.scrollTop = messages.scrollHeight;
    };

    fab?.addEventListener('click', () => {
      drawer?.classList.toggle('hidden');
      if (!drawer?.classList.contains('hidden')) input?.focus();
    });
    closeBtn?.addEventListener('click', () => drawer?.classList.add('hidden'));

    attachBtn?.addEventListener('click', () => fileInput?.click());
    fileInput?.addEventListener('change', (e) => {
      const added = Array.from(e.target.files || []);
      e.target.value = '';
      if (!added.length) return;
      aiFiles.push(...added);
      renderAttachedBar();
      appendMsg(
        `Attached ${added.length} file(s): ${added.map((f) => f.name).join(', ')}. Tell me what you want to do (e.g. "convert to Word", "merge", "compress", "split", "convert to PDF", "zip").`,
        'bot'
      );
    });

    drawer?.addEventListener('dragover', (e) => e.preventDefault());
    drawer?.addEventListener('drop', (e) => {
      e.preventDefault();
      const dropped = Array.from(e.dataTransfer.files || []);
      if (dropped.length) {
        aiFiles.push(...dropped);
        renderAttachedBar();
        appendMsg(`Added ${dropped.length} dropped file(s). What operation should I run?`, 'bot');
      }
    });

    const detectActionIntent = (prompt, files) => {
      const low = prompt.toLowerCase();
      const exts = files.map((f) => (f.name.split('.').pop() || '').toLowerCase());
      const hasImages = exts.some((e) => ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'].includes(e));
      const hasWord = exts.some((e) => e === 'docx');
      const hasExcel = exts.some((e) => ['xlsx', 'xls', 'csv'].includes(e));
      const hasPpt = exts.some((e) => e === 'pptx');
      const hasMd = exts.some((e) => ['md', 'markdown'].includes(e));
      const hasRtf = exts.some((e) => e === 'rtf');
      const hasTxt = exts.some((e) => ['txt', 'log'].includes(e));

      if (/\b(to|into|as)\s+pdf\b/.test(low) || /\bconvert\b.*\bpdf\b/.test(low)) {
        if (/\bword\b|\bdocx?\b/.test(low) || hasWord) return { tool: 'word-to-pdf', opts: {} };
        if (/\bexcel\b|\bxlsx?\b|\bcsv\b/.test(low) || hasExcel) return { tool: 'excel-to-pdf', opts: {} };
        if (/\bpptx?\b|\bpowerpoint\b|\bslide/.test(low) || hasPpt) return { tool: 'ppt-to-pdf', opts: {} };
        if (/\bmarkdown\b|\b\.?md\b/.test(low) || hasMd) return { tool: 'md-to-pdf', opts: {} };
        if (/\brtf\b/.test(low) || hasRtf) return { tool: 'rtf-to-pdf', opts: {} };
        if (/\btxt\b|\btext\b/.test(low) || hasTxt) return { tool: 'txt-to-pdf', opts: {} };
        if (/\bimage|\bjpg\b|\bjpeg\b|\bpng\b|\bphoto|\bpic/.test(low) || hasImages) return { tool: 'images-to-pdf', opts: { mergeSingle: true } };
      }

      if (/\bword\b|\bdocx?\b/.test(low)) return { tool: 'pdf-to-word', opts: {} };
      if (/\bexcel\b|\bxlsx?\b|\bspreadsheet/.test(low)) return { tool: 'pdf-to-excel', opts: {} };
      if (/\bpowerpoint\b|\bpptx?\b|\bslides?\b/.test(low)) return { tool: 'pdf-to-ppt', opts: {} };
      if (/\b(to|as|into)\s+(txt|text)\b|\bplain text\b/.test(low)) return { tool: 'pdf-to-txt', opts: {} };
      if (/\brtf\b/.test(low)) return { tool: 'pdf-to-rtf', opts: {} };
      if (/\bjpg\b|\bjpeg\b/.test(low)) return { tool: 'pdf-to-jpg', opts: {} };
      if (/\bpng\b/.test(low)) return { tool: 'pdf-to-png', opts: {} };

      if (/\bmerge\b|\bcombine\b|\bjoin\b/.test(low)) {
        if (hasImages && !exts.includes('pdf')) return { tool: 'images-to-pdf', opts: { mergeSingle: true } };
        return { tool: 'merge-pdf', opts: {} };
      }
      if (/\bsplit\b|\bseparate\b/.test(low)) {
        const rangeMatch = prompt.match(/\b(\d+\s*-\s*\d+(?:\s*,\s*\d+(?:\s*-\s*\d+)?)*)\b/);
        return { tool: 'split-pdf', opts: rangeMatch ? { splitRanges: rangeMatch[1] } : {} };
      }
      if (/\bextract\b.*\bpage/.test(low) || /\bkeep\s+pages?\b/.test(low)) {
        const rangeMatch = prompt.match(/(\d+(?:\s*-\s*\d+)?(?:\s*,\s*\d+(?:\s*-\s*\d+)?)*)/);
        return { tool: 'extract-pages', opts: { extractRanges: rangeMatch ? rangeMatch[1] : '1' } };
      }
      if (/\bzip\b|\barchive\b|\bbundle\b/.test(low)) return { tool: 'compress-zip', opts: {} };
      if (/\bcompress\b|\breduce\b|\bshrink\b|\bsmaller\b/.test(low)) {
        const level = /\bmax|\bheavy|\bextreme|\bsmallest/.test(low)
          ? 'maximum'
          : /\blossless|\bvector/.test(low)
          ? 'lossless'
          : 'balanced';
        return { tool: 'compress-pdf', opts: { compressLevel: level } };
      }
      if (/\bcrop\b|\btrim\b/.test(low)) {
        const pctMatch = prompt.match(/(\d{1,2})\s*%/);
        return { tool: 'crop-pages', opts: { cropPercent: pctMatch ? Math.min(40, parseInt(pctMatch[1], 10)) : 6 } };
      }
      if (/\bremove\b.*\bwatermark|\bclear\b.*\bwatermark|\bstrip\b.*\bwatermark/.test(low)) {
        const quoted = prompt.match(/["']([^"']+)["']/);
        return { tool: 'remove-watermark', opts: { watermarkTerm: quoted ? quoted[1] : '' } };
      }
      if (/\bwatermark\b/.test(low)) {
        const quoted = prompt.match(/["']([^"']+)["']/);
        const trailing = prompt.match(/watermark\s+(?:with\s+|text\s+)?([A-Za-z0-9 _-]{2,28})/i);
        const wmText = (quoted?.[1] || trailing?.[1] || 'CONFIDENTIAL').trim().toUpperCase();
        return { tool: 'add-watermark', opts: { watermarkText: wmText } };
      }
      return null;
    };

    const resolveTargetFiles = async () => {
      if (aiFiles.length) return [...aiFiles];
      if (window.AppState.pdfBytes && window.PdfExporter) {
        const bytes = await window.PdfExporter.exportEditedPdfBytes();
        return [new File([bytes], window.AppState.fileName, { type: 'application/pdf' })];
      }
      return [];
    };

    const handlePrompt = async (prompt) => {
      const q = prompt.trim();
      if (!q) return;
      appendMsg(q, 'user');
      const statusMsg = appendMsg('Working on it...', 'bot');

      try {
        const action = detectActionIntent(q, aiFiles);
        if (action) {
          const targetFiles = await resolveTargetFiles();
          if (!targetFiles.length) {
            statusMsg.textContent =
              `I'm ready to run "${window.Converters.TOOL_META[action.tool].title}", but no files are attached or loaded yet. Tap the 📎 paperclip button below to attach your file(s) and try again!`;
            return;
          }
          if (action.tool === 'merge-pdf' && targetFiles.length < 2) {
            statusMsg.textContent =
              'To merge PDFs, please attach at least 2 PDF files using the 📎 paperclip button below, then say "merge".';
            return;
          }

          const toolTitle = window.Converters.TOOL_META[action.tool].title;
          statusMsg.textContent = `Running ${toolTitle} on ${targetFiles.length} file(s)...`;

          const pkg = await window.Converters.runProgrammatic(
            action.tool,
            targetFiles,
            action.opts,
            (pct, msg) => { statusMsg.textContent = `${msg} (${Math.round(pct)}%)`; }
          );

          window.UI.downloadBlob(pkg.blob, pkg.fileName);
          attachDownloadCard(
            statusMsg,
            pkg,
            `Done! Executed ${toolTitle} on ${targetFiles.length} file(s) and started your download.`
          );
          if (aiFiles.length) {
            aiFiles = [];
            renderAttachedBar();
          }
          return;
        }

        let docText = '';
        if (aiFiles.length && aiFiles[0].name.toLowerCase().endsWith('.pdf')) {
          const pages = await window.Converters.extractPdfPagesText(aiFiles[0]);
          docText = pages.map((t, i) => `--- Page ${i + 1} ---\n${t}`).join('\n\n');
        } else if (window.AppState.pdfJsDoc) {
          docText = await window.EditorCore.extractAllDocumentText();
        }

        if (window.AppState.settings.geminiKey && navigator.onLine) {
          const docLabel = aiFiles.length ? aiFiles.map((f) => f.name).join(', ') : window.AppState.fileName;
          const ctxStr = docText
            ? `\n\nDocument ("${docLabel}") content:\n${docText.slice(0, 14000)}`
            : '\n\nNo PDF loaded yet.';
          const geminiModel = window.AppState.settings.geminiModel || 'gemini-2.5-flash';
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': window.AppState.settings.geminiKey
              },
              body: JSON.stringify({
                contents: [{
                  parts: [{
                    text: `You are the friendly AI assistant inside PDF Editor Studio. Help the user concisely. Mention they can attach files with the paperclip icon to convert, merge, split, compress, crop, watermark, or zip directly.${ctxStr}\n\nUser: ${q}`
                  }]
                }]
              })
            }
          );
          if (res.ok) {
            const json = await res.json();
            const reply = json?.candidates?.[0]?.content?.parts?.[0]?.text;
            if (reply) {
              statusMsg.textContent = reply.trim();
              return;
            }
            window.UI.toast('Gemini returned an empty response.', 'error', 4000);
          } else {
            let errMsg = `HTTP ${res.status}`;
            try {
              const errJson = await res.json();
              if (errJson?.error?.message) errMsg = `HTTP ${res.status}: ${errJson.error.message}`;
            } catch (_) {}
            window.UI.toast(`Gemini API error: ${errMsg}`, 'error', 5000);
            statusMsg.textContent = `Gemini API error (${errMsg}).\n\nOffline fallback:\n${generateLocalAiResponse(q, docText, aiFiles)}`;
            return;
          }
        }

        statusMsg.textContent = generateLocalAiResponse(q, docText, aiFiles);
      } catch (err) {
        statusMsg.textContent = `Could not complete that: ${err.message}`;
      }
    };

    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = input.value;
      input.value = '';
      handlePrompt(val);
    });

    document.querySelectorAll('.ai-chip[data-ai-prompt]').forEach((chip) => {
      chip.addEventListener('click', () => handlePrompt(chip.dataset.aiPrompt));
    });
  }

  function generateLocalAiResponse(question, docText, attachedFiles) {
    const low = question.toLowerCase();

    if (/^(hi|hello|hey|yo|sup|help)\b/.test(low)) {
      return (
        'Hey! Here is what I can do right here in chat:\n' +
        '• Convert PDF → Word (.docx with tables, colors & images), Excel, PowerPoint, TXT, RTF, JPG, PNG\n' +
        '• Convert Word, Excel, PowerPoint, TXT, RTF, Markdown, or Images → PDF\n' +
        '• Merge PDFs, Split pages (e.g. "split 1-2, 3-4"), Extract pages, Compress / Reduce size, Crop margins, Add/Remove Watermarks, or Pack to ZIP\n' +
        '• Summarize or extract emails, dates, and reference numbers from your PDF.\n\n' +
        'Tap 📎 to attach files or open a PDF in the Editor and tell me what to run!'
      );
    }

    if (low.includes('edit') && (low.includes('text') || low.includes('how') || low.includes('font'))) {
      return (
        'To edit PDF text directly:\n' +
        '1. Open your PDF in the Editor tab with "Edit Text" active.\n' +
        '2. Tap any outlined text block to type inline — the original font, size, exact vector color, and background fill are matched automatically.\n' +
        '3. Highlight any portion of text to make just that part Bold, Italic, or a different color.'
      );
    }

    if (!docText) {
      return (
        'I can run any PDF operation for you (convert to Word/Excel/PPT/JPG/PNG, convert files to PDF, merge, split, compress, watermark, zip) or analyze a document.\n' +
        'Attach file(s) with 📎 below or load a PDF in the Editor first!'
      );
    }

    const clean = docText.replace(/--- Page \d+ ---/g, '').trim();
    const words = clean.split(/\s+/).filter(Boolean);
    const sentences = clean.split(/(?<=[.!?])\s+/).filter((s) => s.length > 18);
    const docTitle = attachedFiles.length ? attachedFiles[0].name : window.AppState.fileName;

    if (low.includes('summar')) {
      if (!sentences.length) return `"${docTitle}" has very little selectable text (it may be scanned images).`;
      return `Summary of "${docTitle}" (~${words.length} words):\n\n${sentences.slice(0, 4).map((s) => `• ${s.trim()}`).join('\n')}`;
    }

    if (low.includes('extract') || low.includes('email') || low.includes('date') || low.includes('pnr') || low.includes('number')) {
      const emails = [...new Set(clean.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || [])];
      const dates = [...new Set(clean.match(/\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+'?\d{2,4})\b/gi) || [])];
      const codes = [...new Set(clean.match(/\b[A-Z0-9]{6,16}\b/g) || [])].filter((x) => /\d/.test(x) && /[A-Z]/.test(x)).slice(0, 8);
      return (
        `Key details found in "${docTitle}":\n` +
        `• Emails: ${emails.length ? emails.join(', ') : 'None'}\n` +
        `• Dates: ${dates.length ? dates.slice(0, 6).join(', ') : 'None'}\n` +
        `• Codes / IDs: ${codes.length ? codes.join(', ') : 'None'}`
      );
    }

    if (low.includes('stat') || low.includes('word') || low.includes('count')) {
      return `Document Stats for "${docTitle}":\n• Words: ~${words.length}\n• Characters: ${clean.length}`;
    }

    const terms = low.split(/\s+/).filter((w) => w.length > 3 && !['what', 'where', 'when', 'this', 'that', 'about', 'from', 'with'].includes(w));
    const hits = sentences.filter((s) => terms.some((t) => s.toLowerCase().includes(t))).slice(0, 3);
    if (hits.length) {
      return `Found in "${docTitle}":\n\n${hits.map((h) => `• ${h.trim()}`).join('\n')}`;
    }

    return `I read "${docTitle}" (~${words.length} words). You can tell me to "convert to Word", "compress PDF", "split pages", "add watermark DRAFT", "summarize", or "extract dates & codes".`;
  }

  // ==================== PRIMARY UPLOAD HANDLER ====================
  async function handleMainPdfUpload(file) {
    if (!file) return;
    const check = await window.Validator.validateFile(file, 'pdf');
    if (!check.valid) return window.UI.toast(check.error, 'error', 5200);
    const bytes = new Uint8Array(await file.arrayBuffer());
    await window.EditorCore.loadPdfBytes(bytes, file.name, null, true);
  }

  // ==================== BOOTSTRAP ====================
  function bootstrap() {
    applyTheme(window.AppState.settings.theme);

    document.querySelectorAll('.nav-pill[data-view], .mobile-tab[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => window.AppRouter.switchView(btn.dataset.view));
    });
    document.getElementById('brandHomeBtn')?.addEventListener('click', () => window.AppRouter.switchView('files'));
    document.getElementById('btnQuickConvertNav')?.addEventListener('click', () => window.AppRouter.switchView('tools'));
    document.getElementById('btnResumeEditor')?.addEventListener('click', () => window.AppRouter.switchView('editor'));

    const toggleTheme = () => applyTheme(window.AppState.settings.theme === 'dark' ? 'light' : 'dark');
    document.getElementById('btnThemeToggle')?.addEventListener('click', toggleTheme);
    document.getElementById('btnSettingsThemeToggle')?.addEventListener('click', toggleTheme);

    const mainUpload = document.getElementById('mainPdfUpload');
    const mainDropzone = document.getElementById('mainDropzone');
    document.getElementById('btnBrowsePdf')?.addEventListener('click', () => mainUpload?.click());
    document.getElementById('btnEditorUploadPrompt')?.addEventListener('click', () => mainUpload?.click());
    document.getElementById('btnCreateBlankPdf')?.addEventListener('click', () => window.EditorCore.createBlankPdf());
    document.getElementById('btnEditorBlankPrompt')?.addEventListener('click', () => window.EditorCore.createBlankPdf());

    mainUpload?.addEventListener('change', (e) => {
      handleMainPdfUpload(e.target.files?.[0]);
      e.target.value = '';
    });

    mainDropzone?.addEventListener('dragover', (e) => {
      e.preventDefault();
      mainDropzone.classList.add('drag-over');
    });
    mainDropzone?.addEventListener('dragleave', () => mainDropzone.classList.remove('drag-over'));
    mainDropzone?.addEventListener('drop', (e) => {
      e.preventDefault();
      mainDropzone.classList.remove('drag-over');
      handleMainPdfUpload(e.dataTransfer.files?.[0]);
    });

    const docNameInput = document.getElementById('docNameInput');
    document.getElementById('btnRenameFocus')?.addEventListener('click', () => {
      docNameInput?.focus();
      docNameInput?.select();
    });
    docNameInput?.addEventListener('change', () => {
      const renamed = window.UI.ensurePdfExtension(docNameInput.value);
      docNameInput.value = renamed;
      window.AppState.fileName = renamed;
      const bannerTitle = document.getElementById('activeBannerTitle');
      if (bannerTitle) bannerTitle.textContent = renamed;
      window.HistoryManager.push();
      window.UI.toast(`Renamed to "${renamed}"`, 'info', 2000);
    });

    document.getElementById('btnUndo')?.addEventListener('click', () => window.HistoryManager.undo());
    document.getElementById('btnRedo')?.addEventListener('click', () => window.HistoryManager.redo());
    document.getElementById('btnSaveLocal')?.addEventListener('click', () => window.PdfExporter.saveToLocalLibrary());
    document.getElementById('btnDownloadPdf')?.addEventListener('click', () => window.PdfExporter.downloadEditedPdf());

    document.getElementById('librarySearchInput')?.addEventListener('input', () => window.AppHome.refreshLibraries());
    document.getElementById('btnClearRecents')?.addEventListener('click', async () => {
      await window.LocalVault.clearAll();
      window.AppHome.refreshLibraries();
      updateStorageStats();
      window.UI.toast('Cleared local document history', 'info');
    });

    document.querySelectorAll('#toolsFilterTabs .filter-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const cat = tab.dataset.cat;
        document.querySelectorAll('#toolsFilterTabs .filter-tab').forEach((t) => t.classList.toggle('active', t === tab));
        document.querySelectorAll('.tool-category').forEach((sec) => {
          sec.classList.toggle('hidden', cat !== 'all' && sec.dataset.category !== cat);
        });
      });
    });

    document.getElementById('toolsSearchInput')?.addEventListener('input', (e) => {
      const q = e.target.value.trim().toLowerCase();
      document.querySelectorAll('.tool-card').forEach((card) => {
        card.classList.toggle('hidden', !card.textContent.toLowerCase().includes(q));
      });
      document.querySelectorAll('.tool-category').forEach((sec) => {
        sec.classList.toggle('hidden', sec.querySelectorAll('.tool-card:not(.hidden)').length === 0);
      });
    });

    const exportSel = document.getElementById('settingExportScale');
    if (exportSel) {
      exportSel.value = String(window.AppState.settings.exportScale);
      exportSel.addEventListener('change', () => {
        window.AppState.settings.exportScale = parseFloat(exportSel.value) || 2;
        try { localStorage.setItem('pdfstudio_export_scale', String(window.AppState.settings.exportScale)); } catch (_) {}
        window.UI.toast('Export quality updated', 'success', 1800);
      });
    }

    const showBoxesChk = document.getElementById('settingShowTextBoxes');
    if (showBoxesChk) {
      showBoxesChk.checked = window.AppState.settings.showTextBoxes;
      showBoxesChk.addEventListener('change', () => {
        window.AppState.settings.showTextBoxes = showBoxesChk.checked;
        try { localStorage.setItem('pdfstudio_show_boxes', String(showBoxesChk.checked)); } catch (_) {}
        document.getElementById('textScanLayer')?.classList.toggle('hide-text-boxes', !showBoxesChk.checked);
      });
    }

    const keyInput = document.getElementById('settingGeminiKey');
    if (keyInput && window.AppState.settings.geminiKey) keyInput.value = window.AppState.settings.geminiKey;
    document.getElementById('btnSaveApiKey')?.addEventListener('click', () => {
      const val = (keyInput?.value || '').trim();
      window.AppState.settings.geminiKey = val;
      try {
        if (val) localStorage.setItem('pdfstudio_gemini_key', val);
        else localStorage.removeItem('pdfstudio_gemini_key');
      } catch (_) {}
      window.refreshAiModeLabel?.();
      window.UI.toast(val ? 'API key saved locally in browser' : 'Switched to Offline Action Agent mode', 'success');
    });

    document.getElementById('btnClearApiKey')?.addEventListener('click', () => {
      if (keyInput) keyInput.value = '';
      window.AppState.settings.geminiKey = '';
      try { localStorage.removeItem('pdfstudio_gemini_key'); } catch (_) {}
      window.refreshAiModeLabel?.();
      window.UI.toast('Gemini API key cleared — using Offline Action Agent mode', 'info');
    });

    const modelSel = document.getElementById('settingGeminiModel');
    if (modelSel) {
      modelSel.value = window.AppState.settings.geminiModel || 'gemini-2.5-flash';
      modelSel.addEventListener('change', () => {
        window.AppState.settings.geminiModel = modelSel.value || 'gemini-2.5-flash';
        try { localStorage.setItem('pdfstudio_gemini_model', window.AppState.settings.geminiModel); } catch (_) {}
        window.UI.toast(`Gemini model set to ${window.AppState.settings.geminiModel}`, 'success', 1800);
      });
    }

    document.getElementById('btnClearAllStorage')?.addEventListener('click', async () => {
      await window.LocalVault.clearAll();
      try { localStorage.removeItem('pdfstudio_signatures'); } catch (_) {}
      window.AppHome.refreshLibraries();
      updateStorageStats();
      window.UI.toast('Cleared all locally saved PDFs and signatures', 'info');
    });

    window.addEventListener('beforeunload', (e) => {
      if (window.AppState.dirty && !window.AppState.allowUnloadForUpdate) {
        e.preventDefault();
        e.returnValue = '';
      }
    });

    if (window.innerWidth <= 900) {
      document.getElementById('editorRightPanel')?.classList.add('collapsed');
    }

    // Handle WebAPK launcher shortcut deep links (?view=editor or ?view=tools)
    const params = new URLSearchParams(window.location.search);
    const startView = params.get('view');
    if (startView && ['files', 'recents', 'tools', 'editor', 'settings'].includes(startView)) {
      window.AppRouter.switchView(startView);
    }

    window.EditorTools?.init();
    window.Converters?.init();
    initOfflineAndPwa();
    initUpdatesUi();
    initAiAssistant();
    window.AppHome.refreshLibraries();
    window.UI.refreshIcons();

    runBootUpdateCheck();
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})();
