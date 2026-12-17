/**
 * Route 0（ルート・ゼロ）読書記録 共通永続化＆引き継ぎモジュール
 *
 * 機能:
 *  1. localStorage + First-Party Cookie（有効期限1年）の同期2重化（和集合マージでデータ消失・古い上書きを防止）
 *  2. navigator.storage.persist() によるストレージ自動削除の抑止
 *  3. 引き継ぎURL（?save=<cHex>-<rHex>-<lastEp>）の発行・1タップコピー・自動マージ復元
 *  4. 初期化（resetAll() および ?reset_progress=1）で localStorage + Cookie + しおりを一括消去
 *  5. X / LINE / Instagram 等のアプリ内ブラウザ検知時の1行案内バー
 */
(function () {
  'use strict';

  const LS_READ = 'route0_read_eps';
  const LS_COMPLETED = 'route0_completed_eps';
  const LS_LAST = 'route0_last_ep';
  const COOKIE_NAME = 'r0_prog';
  const COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year
  const MAX_EP_BIT = 30;
  const PROD_ORIGIN = 'https://route0.ecolifechallenge.com';
  const t = (k, vars, fb) => (window.Route0I18n ? window.Route0I18n.t(k, vars, fb) : (fb || k));

  function parseLsEpArray(key) {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || '[]');
      if (!Array.isArray(raw)) return [];
      return raw.map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= MAX_EP_BIT);
    } catch (_) {
      return [];
    }
  }

  function encodeMask(epIterable) {
    let mask = 0;
    for (const ep of epIterable) {
      if (Number.isInteger(ep) && ep >= 1 && ep <= MAX_EP_BIT) {
        mask |= (1 << (ep - 1));
      }
    }
    return mask.toString(16);
  }

  function decodeMask(hex) {
    const num = parseInt(String(hex || '0'), 16);
    if (!Number.isFinite(num) || num <= 0) return [];
    const list = [];
    for (let ep = 1; ep <= MAX_EP_BIT; ep++) {
      if (num & (1 << (ep - 1))) list.push(ep);
    }
    return list;
  }

  function readCookieState() {
    try {
      const parts = document.cookie ? document.cookie.split(';') : [];
      for (const part of parts) {
        const idx = part.indexOf('=');
        if (idx < 0) continue;
        const name = part.slice(0, idx).trim();
        if (name !== COOKIE_NAME) continue;
        const val = decodeURIComponent(part.slice(idx + 1).trim());
        const m = val.match(/^c\.([0-9a-f]+)_r\.([0-9a-f]+)_l\.(\d+)$/i);
        if (!m) return null;
        return {
          completed: decodeMask(m[1]),
          read: decodeMask(m[2]),
          lastEp: parseInt(m[3], 10) || 0
        };
      }
    } catch (_) {}
    return null;
  }

  function writeCookieState(completedArr, readArr, lastEp) {
    try {
      const val = `c.${encodeMask(completedArr)}_r.${encodeMask(readArr)}_l.${Math.max(0, lastEp | 0)}`;
      const secureFlag = window.location.protocol === 'https:' ? '; Secure' : '';
      document.cookie = `${COOKIE_NAME}=${val}; Max-Age=${COOKIE_MAX_AGE}; Path=/; SameSite=Lax${secureFlag}`;
    } catch (_) {}
  }

  function clearCookieState() {
    try {
      const secureFlag = window.location.protocol === 'https:' ? '; Secure' : '';
      document.cookie = `${COOKIE_NAME}=; Max-Age=0; Path=/; SameSite=Lax${secureFlag}`;
    } catch (_) {}
  }

  function saveState(completedSet, readSet, lastEp) {
    const completedArr = Array.from(completedSet).sort((a, b) => a - b);
    // 読了済みの話は必ず既読にも含める
    completedArr.forEach(ep => readSet.add(ep));
    const readArr = Array.from(readSet).sort((a, b) => a - b);
    const safeLast = lastEp > 0 ? lastEp : (readArr.length ? readArr[readArr.length - 1] : 0);

    try {
      localStorage.setItem(LS_COMPLETED, JSON.stringify(completedArr));
      localStorage.setItem(LS_READ, JSON.stringify(readArr));
      if (safeLast > 0) {
        localStorage.setItem(LS_LAST, String(safeLast));
      } else {
        localStorage.removeItem(LS_LAST);
      }
    } catch (_) {}

    if (readArr.length > 0 || completedArr.length > 0 || safeLast > 0) {
      writeCookieState(completedArr, readArr, safeLast);
    } else {
      clearCookieState();
    }

    return {
      completedSet: new Set(completedArr),
      readSet: new Set(readArr),
      lastEp: safeLast
    };
  }

  function loadState() {
    const lsCompleted = parseLsEpArray(LS_COMPLETED);
    const lsRead = parseLsEpArray(LS_READ);
    let lsLast = 0;
    try {
      lsLast = parseInt(localStorage.getItem(LS_LAST) || '0', 10) || 0;
    } catch (_) {}

    const ck = readCookieState();
    const completedSet = new Set(lsCompleted);
    const readSet = new Set(lsRead);
    let lastEp = lsLast;

    let needsSync = false;
    if (ck) {
      ck.completed.forEach(ep => {
        if (!completedSet.has(ep)) needsSync = true;
        completedSet.add(ep);
      });
      ck.read.forEach(ep => {
        if (!readSet.has(ep)) needsSync = true;
        readSet.add(ep);
      });
      if (!lastEp && ck.lastEp) {
        lastEp = ck.lastEp;
        needsSync = true;
      }
    }

    // 読了は既読へ自動包含
    completedSet.forEach(ep => {
      if (!readSet.has(ep)) {
        readSet.add(ep);
        needsSync = true;
      }
    });

    const hasAny = completedSet.size > 0 || readSet.size > 0 || lastEp > 0;
    // 片方（Cookie または localStorage）にしか無い場合は自動ミラー同期
    if (hasAny && (needsSync || !ck || (lsRead.length === 0 && readSet.size > 0))) {
      return saveState(completedSet, readSet, lastEp);
    }

    return { completedSet, readSet, lastEp };
  }

  function markRead(ep) {
    const n = Number(ep);
    if (!Number.isInteger(n) || n < 1 || n > MAX_EP_BIT) return loadState();
    const st = loadState();
    st.readSet.add(n);
    return saveState(st.completedSet, st.readSet, n);
  }

  function markCompleted(ep) {
    const n = Number(ep);
    if (!Number.isInteger(n) || n < 1 || n > MAX_EP_BIT) return loadState();
    const st = loadState();
    st.completedSet.add(n);
    st.readSet.add(n);
    return saveState(st.completedSet, st.readSet, st.lastEp || n);
  }

  function resetAll() {
    try {
      localStorage.removeItem(LS_READ);
      localStorage.removeItem(LS_COMPLETED);
      localStorage.removeItem(LS_LAST);
      for (let ep = 1; ep <= 20; ep++) {
        localStorage.removeItem(`route0_bookmark_ep${ep}`);
      }
    } catch (_) {}
    clearCookieState();
  }

  function buildTransferCode() {
    const st = loadState();
    if (st.completedSet.size === 0 && st.readSet.size === 0 && st.lastEp === 0) return '';
    return `${encodeMask(st.completedSet)}-${encodeMask(st.readSet)}-${st.lastEp}`;
  }

  function buildTransferUrl(targetFile) {
    const code = buildTransferCode();
    const isLocal = ['localhost', '127.0.0.1', '::1', ''].includes(window.location.hostname);
    const origin = (window.location.protocol === 'file:' || !window.location.origin || window.location.origin === 'null')
      ? PROD_ORIGIN
      : (isLocal ? window.location.origin : PROD_ORIGIN);
    const path = targetFile ? `/${targetFile.replace(/^\/+/, '')}` : '/';
    const url = new URL(path, origin);
    if (window.Route0I18n && !window.Route0I18n.isDefault) {
      url.searchParams.set('lang', window.Route0I18n.lang);
    }
    if (code) url.searchParams.set('save', code);
    return url.toString();
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) {}
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (_) {
      return false;
    }
  }

  async function copyTransferUrl(targetFile, triggerBtn) {
    const url = buildTransferUrl(targetFile);
    const ok = await copyText(url);
    if (triggerBtn) {
      const orig = triggerBtn.dataset.origLabel || triggerBtn.textContent;
      triggerBtn.dataset.origLabel = orig;
      triggerBtn.textContent = ok
        ? t('progress.copiedShort', null, '✓ 引き継ぎURLをコピーしました')
        : t('progress.copyFail', null, 'コピーできませんでした');
      clearTimeout(triggerBtn._r0Timer);
      triggerBtn._r0Timer = setTimeout(() => {
        triggerBtn.textContent = orig;
      }, 2600);
    }
    if (ok) {
      const hasCode = Boolean(buildTransferCode());
      showToast(
        hasCode
          ? t('progress.toastCopiedWithCode', null, '引き継ぎURLをコピーしました。PCや別ブラウザで開くと読書記録が復元されます。')
          : t('progress.toastCopiedNoCode', null, 'URLをコピーしました（読書記録がつくと記録入りの引き継ぎURLになります）。')
      );
    }
    return { ok, url };
  }

  function showToast(message) {
    const mount = () => {
      let el = document.getElementById('r0-progress-toast');
      if (!el) {
        el = document.createElement('div');
        el.id = 'r0-progress-toast';
        el.setAttribute('role', 'status');
        el.setAttribute('aria-live', 'polite');
        Object.assign(el.style, {
          position: 'fixed',
          left: '50%',
          bottom: '24px',
          transform: 'translateX(-50%)',
          zIndex: '9990',
          maxWidth: 'min(92vw, 520px)',
          padding: '12px 18px',
          borderRadius: '8px',
          background: 'rgba(9, 13, 23, 0.96)',
          border: '1px solid rgba(52, 211, 153, 0.5)',
          color: '#eef1f6',
          fontSize: '0.82rem',
          lineHeight: '1.6',
          boxShadow: '0 14px 36px rgba(0, 0, 0, 0.72)',
          textAlign: 'center',
          transition: 'opacity 0.25s ease'
        });
        document.body.appendChild(el);
      }
      el.textContent = message;
      el.style.opacity = '1';
      clearTimeout(el._hideTimer);
      el._hideTimer = setTimeout(() => {
        el.style.opacity = '0';
        setTimeout(() => { if (el.parentNode) el.remove(); }, 280);
      }, 4200);
    };
    if (document.body) mount();
    else document.addEventListener('DOMContentLoaded', mount, { once: true });
  }

  function handleQueryActions() {
    const params = new URLSearchParams(window.location.search);
    let urlChanged = false;

    // 1. テスト・初期化用 URLパラメータ: ?reset_progress=1
    if (params.get('reset_progress') === '1') {
      resetAll();
      params.delete('reset_progress');
      urlChanged = true;
      const show = () => showToast(t('progress.toastReset', null, '読書記録を初期化しました。'));
      if (window.Route0I18n && window.Route0I18n.ready) window.Route0I18n.ready.then(show);
      else show();
    }

    // 2. 引き継ぎURLからの自動マージ復元: ?save=<cHex>-<rHex>-<lastEp>
    const saveCode = params.get('save');
    if (saveCode) {
      const m = saveCode.trim().match(/^([0-9a-f]+)-([0-9a-f]+)-(\d+)$/i);
      if (m) {
        const cur = loadState();
        decodeMask(m[1]).forEach(ep => cur.completedSet.add(ep));
        decodeMask(m[2]).forEach(ep => cur.readSet.add(ep));
        const incomingLast = parseInt(m[3], 10) || 0;
        const mergedLast = incomingLast > 0 ? incomingLast : cur.lastEp;
        const merged = saveState(cur.completedSet, cur.readSet, mergedLast);
        const show = () => showToast(t('progress.toastMerged', { count: merged.completedSet.size }, `読書記録を引き継ぎました（読了 ${merged.completedSet.size} / 14話）`));
        if (window.Route0I18n && window.Route0I18n.ready) window.Route0I18n.ready.then(show);
        else show();
      }
      params.delete('save');
      urlChanged = true;
    }

    if (urlChanged && window.history && typeof window.history.replaceState === 'function') {
      const qs = params.toString();
      const nextUrl = window.location.pathname + (qs ? '?' + qs : '') + window.location.hash;
      window.history.replaceState(null, '', nextUrl);
    }
  }

  function isInAppBrowser() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('test_iab') === '1') return true;
    const ua = navigator.userAgent || '';
    return /Twitter|Line\/|FBAN|FBAV|Instagram|MicroMessenger/i.test(ua);
  }

  function initInAppBrowserNotice() {
    if (!isInAppBrowser()) return;
    try {
      if (sessionStorage.getItem('r0_iab_dismissed') === '1') return;
    } catch (_) {}

    const mount = () => {
      if (document.getElementById('r0-iab-bar')) return;
      const bar = document.createElement('div');
      bar.id = 'r0-iab-bar';
      bar.setAttribute('role', 'region');
      bar.setAttribute('aria-label', '外部ブラウザ推奨のご案内');
      Object.assign(bar.style, {
        position: 'fixed',
        left: '12px',
        right: '12px',
        bottom: '12px',
        zIndex: '9980',
        maxWidth: '640px',
        marginInline: 'auto',
        padding: '10px 12px 10px 14px',
        borderRadius: '8px',
        background: 'rgba(9, 13, 23, 0.96)',
        border: '1px solid rgba(70, 227, 255, 0.42)',
        boxShadow: '0 14px 36px rgba(0, 0, 0, 0.78)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        fontSize: '0.78rem',
        lineHeight: '1.55',
        color: '#eef1f6'
      });

      const msg = document.createElement('span');
      msg.innerHTML = t('progress.iabMsgHtml', null, 'アプリ内ブラウザは記録が消えやすいため、メニューから <strong style="color:#46e3ff;">Safari / Chrome で開く</strong> と読書記録・しおりが安定して残ります。');

      const controls = document.createElement('div');
      Object.assign(controls.style, {
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        flex: 'none'
      });

      if (buildTransferCode()) {
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.textContent = t('progress.iabCopyBtn', null, '引き継ぎURL');
        Object.assign(copyBtn.style, {
          minHeight: '36px',
          padding: '0 10px',
          borderRadius: '6px',
          color: '#05070d',
          background: '#46e3ff',
          fontWeight: '700',
          fontSize: '0.72rem',
          border: '0',
          cursor: 'pointer',
          whiteSpace: 'nowrap'
        });
        copyBtn.addEventListener('click', () => {
          const pathName = window.location.pathname.replace(/^\/+/, '') || 'index.html';
          copyTransferUrl(pathName, copyBtn);
        });
        controls.appendChild(copyBtn);
      }

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', '案内を閉じる');
      closeBtn.textContent = '✕';
      Object.assign(closeBtn.style, {
        flex: 'none',
        minWidth: '36px',
        minHeight: '36px',
        borderRadius: '6px',
        color: '#8a93a6',
        border: '1px solid rgba(238, 241, 246, 0.18)',
        background: 'transparent',
        cursor: 'pointer',
        fontSize: '0.85rem'
      });
      closeBtn.addEventListener('click', () => {
        try { sessionStorage.setItem('r0_iab_dismissed', '1'); } catch (_) {}
        bar.remove();
      });

      controls.appendChild(closeBtn);
      bar.appendChild(msg);
      bar.appendChild(controls);
      document.body.appendChild(bar);
    };

    if (document.body) mount();
    else document.addEventListener('DOMContentLoaded', mount, { once: true });
  }

  // 永続ストレージ要求（対応ブラウザでの自動削除を抑止）
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      navigator.storage.persist().catch(() => {});
    }
  } catch (_) {}

  // 初期化：URLリセット・引き継ぎ復元を即座に処理（main.js等のDOMContentLoadedより前に完了）
  handleQueryActions();
  // 初回同期（片方欠損時の自動ミラー復元）
  loadState();
  // アプリ内ブラウザ案内
  initInAppBrowserNotice();

  window.Route0Progress = {
    load: loadState,
    markRead,
    markCompleted,
    resetAll,
    buildTransferCode,
    buildTransferUrl,
    copyTransferUrl,
    showToast
  };
})();
