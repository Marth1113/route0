/**
 * Route 0 (ルート・ゼロ) 公式Webサイト メインJavaScript
 * 機能: ヘッダー状態、モバイルメニュー、スクロール表示、キャラ切り替え、
 *       連載スケジュール連動、GA4/GTM計測、SNSシェア、特典ヒント開閉
 */

const _i18nT = (key, vars, fb) => (window.Route0I18n ? window.Route0I18n.t(key, vars, fb) : (fb || key));
const _i18nUrl = (href) => (window.Route0I18n ? window.Route0I18n.url(href) : href);
const _i18nEp = (epNum, orig) => (window.Route0I18n ? window.Route0I18n.getEpisodeMeta(epNum, orig) : (orig || {}));

document.addEventListener('DOMContentLoaded', async () => {
  if (!window.Route0Chrome) {
    initHeader();
    initMobileMenu();
  }
  initScrollReveal();
  initCharacterSwitcher();
  initAnalyticsTracking();
  initBonusInteractions();

  const hasScheduleConsumers = Boolean(
    document.querySelector('#episodes-list') ||
    document.querySelector('#hero-latest-btn') ||
    document.querySelector('.nav-cta a') ||
    document.querySelector('.header-mobile-cta')
  );
  const schedulePromise = hasScheduleConsumers
    ? fetch('assets/data/published_schedule.json').catch(() => null)
    : null;

  if (window.Route0I18n && window.Route0I18n.ready) {
    try { await window.Route0I18n.ready; } catch (_) {}
  }

  initRivalNameReveal();
  initShareFeatures();
  await initEpisodeSchedule(schedulePromise);
  realignInitialHash();
});

/* ========================================================
   Initial Hash Scroll Realignment
   非同期描画（エピソード一覧・i18n・既読バー等）によるレイアウト変化後に
   別ページからのアンカー遷移位置（#ofuse 等）を正確に再配置する
   ======================================================== */
let _initialHashUserInteracted = false;
if (window.location.hash) {
  const markInteracted = () => { _initialHashUserInteracted = true; };
  ['wheel', 'touchstart', 'pointerdown'].forEach(ev => {
    window.addEventListener(ev, markInteracted, { once: true, passive: true });
  });
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) {
      _initialHashUserInteracted = true;
    }
  }, { passive: true });
}

function realignInitialHash() {
  const hash = window.location.hash;
  if (!hash || hash.length < 2 || _initialHashUserInteracted) return;
  let id = '';
  try {
    id = decodeURIComponent(hash.slice(1));
  } catch (_) {
    id = hash.slice(1);
  }
  const target = document.getElementById(id);
  if (!target) return;

  const jumpToTarget = () => {
    if (_initialHashUserInteracted) return;
    const htmlEl = document.documentElement;
    const prevBehavior = htmlEl.style.scrollBehavior;
    htmlEl.style.scrollBehavior = 'auto';
    target.scrollIntoView({ behavior: 'instant', block: 'start' });
    htmlEl.style.scrollBehavior = prevBehavior;
  };

  requestAnimationFrame(() => {
    jumpToTarget();
    requestAnimationFrame(jumpToTarget);
  });

  if (document.readyState !== 'complete') {
    window.addEventListener('load', () => {
      requestAnimationFrame(jumpToTarget);
    }, { once: true });
  }
}

/* ========================================================
   Rival True Name Reveal (EP.06 読了後に「ゼロデイ」→「ステラ・アークライト」へ変化)
   ======================================================== */
function initRivalNameReveal() {
  const nameNodes = document.querySelectorAll('[data-rival-name]');
  const altNodes = document.querySelectorAll('[data-rival-alt]');
  if (!nameNodes.length && !altNodes.length) return;

  let completedEps = [];
  let readEps = [];
  if (window.Route0Progress) {
    const st = window.Route0Progress.load();
    completedEps = Array.from(st.completedSet);
    readEps = Array.from(st.readSet);
  } else {
    const parseEpList = (key) => {
      try {
        const raw = JSON.parse(localStorage.getItem(key) || '[]');
        return Array.isArray(raw) ? raw.map(Number).filter(Boolean) : [];
      } catch (_) {
        return [];
      }
    };
    completedEps = parseEpList('route0_completed_eps');
    readEps = parseEpList('route0_read_eps');
  }

  const params = new URLSearchParams(window.location.search);
  const hasReachedEp6 =
    params.get('reveal') === 'stella' ||
    completedEps.some(ep => ep >= 6) ||
    readEps.some(ep => ep >= 7);

  if (!hasReachedEp6) return;

  const textMap = {
    'full': _i18nT('rival.full', null, 'ステラ・アークライト'),
    'short': _i18nT('rival.short', null, 'ステラ'),
    'roman': _i18nT('rival.roman', null, 'STELLA ARCLIGHT'),
    'role-top': _i18nT('rival.roleTop', null, 'RIVAL — CODENAME『ZERO-DAY』'),
    'role-world': _i18nT('rival.roleWorld', null, 'RIVAL // CODE NAME: ZERO-DAY'),
    'en-bio': _i18nT('rival.enBio', null, 'Stella Arclight — 14歳 / アメリカの天才ハッカー'),
    'env-tag': _i18nT('rival.envTag', null, "STELLA'S ENVIRONMENT"),
    'env-heading': _i18nT('rival.envHeading', null, 'ステラ・アークライトの環境'),
    'fav': _i18nT('rival.fav', null, '焦がしカラメルの特選王様プリン')
  };
  const altMap = {
    'kv': _i18nT('rival.altKv', null, 'Route 0 公式キービジュアル。キーボードに向かう白夜ねむ、相棒の春夏冬あかり、鳴海弦、そしてライバルのステラ・アークライト。'),
    'portrait': _i18nT('rival.altPortrait', null, 'ステラ・アークライト'),
    'sheet': _i18nT('rival.altSheet', null, 'ステラ・アークライト 公式設定画')
  };

  nameNodes.forEach(el => {
    const val = textMap[el.dataset.rivalName];
    if (val) el.textContent = val;
  });
  altNodes.forEach(el => {
    const val = altMap[el.dataset.rivalAlt];
    if (val) el.setAttribute('alt', val);
  });
}

/* ========================================================
   Header Scroll State
   ======================================================== */
function initHeader() {
  const header = document.querySelector('.site-header');
  if (!header) return;

  const onScroll = () => {
    if (window.scrollY > 40) {
      header.classList.add('scrolled');
    } else {
      header.classList.remove('scrolled');
    }
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

/* ========================================================
   Mobile Menu
   ======================================================== */
function initMobileMenu() {
  const menuBtn = document.querySelector('.mobile-menu-btn');
  const navLinks = document.querySelector('.nav-links');

  if (!menuBtn || !navLinks) return;

  const useCssIcon = menuBtn.dataset.icon === 'css';

  const closeMenu = () => {
    navLinks.classList.remove('active');
    menuBtn.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
    if (!useCssIcon) menuBtn.innerHTML = '☰';
  };

  menuBtn.addEventListener('click', () => {
    const isActive = navLinks.classList.toggle('active');
    menuBtn.setAttribute('aria-expanded', isActive ? 'true' : 'false');
    document.body.style.overflow = isActive ? 'hidden' : '';
    if (!useCssIcon) menuBtn.innerHTML = isActive ? '✕' : '☰';
  });

  navLinks.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', closeMenu);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && navLinks.classList.contains('active')) {
      closeMenu();
    }
  });
}

/* ========================================================
   Scroll Reveal (.reveal -> .is-visible)
   ======================================================== */
function initScrollReveal() {
  const targets = Array.from(document.querySelectorAll('.reveal'));
  if (!targets.length) return;

  const revealAll = () => {
    targets.forEach(el => el.classList.add('is-visible'));
  };

  if (!('IntersectionObserver' in window)) {
    revealAll();
    return;
  }

  const remaining = new Set(targets);

  const revealEl = (el) => {
    el.classList.add('is-visible');
    remaining.delete(el);
    observer.unobserve(el);
  };

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        revealEl(entry.target);
      }
    });
  }, {
    threshold: 0,
    rootMargin: '200px 0px 260px 0px'
  });

  targets.forEach(el => observer.observe(el));

  // 初回表示・高速スクロール・アンカージャンプ時に通過済み／画面付近の要素を即時表示
  const sweepVisible = () => {
    const vh = window.innerHeight || document.documentElement.clientHeight;
    remaining.forEach(el => {
      const rect = el.getBoundingClientRect();
      if (rect.top < vh + 240) {
        revealEl(el);
      }
    });
    if (remaining.size === 0) {
      window.removeEventListener('scroll', sweepVisible);
      window.removeEventListener('hashchange', sweepVisible);
    }
  };

  requestAnimationFrame(sweepVisible);
  window.addEventListener('scroll', sweepVisible, { passive: true });
  window.addEventListener('hashchange', sweepVisible);
}

/* ========================================================
   Character Switcher ([data-chara-switcher])
   ======================================================== */
function initCharacterSwitcher() {
  const stage = document.querySelector('[data-chara-switcher]');
  if (!stage) return;

  const tabs = Array.from(stage.querySelectorAll('.chara-tab[role="tab"]'));
  const panels = Array.from(stage.querySelectorAll('.chara-panel[role="tabpanel"]'));
  const images = Array.from(stage.querySelectorAll('.chara-visual-frame img[data-chara]'));
  const codeBadge = document.getElementById('chara-code');

  if (!tabs.length || !panels.length) return;

  const activate = (targetKey) => {
    tabs.forEach(tab => {
      const active = tab.dataset.target === targetKey;
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
      tab.setAttribute('tabindex', active ? '0' : '-1');
    });

    images.forEach(img => {
      img.classList.toggle('is-active', img.dataset.chara === targetKey);
    });

    panels.forEach(panel => {
      const active = panel.id === `chara-${targetKey}`;
      panel.classList.toggle('is-active', active);
      if (active) {
        panel.removeAttribute('hidden');
        if (codeBadge && panel.dataset.code) {
          codeBadge.textContent = panel.dataset.code;
        }
      } else {
        panel.setAttribute('hidden', '');
      }
    });
  };

  tabs.forEach((tab, idx) => {
    tab.addEventListener('click', () => activate(tab.dataset.target));

    tab.addEventListener('keydown', (e) => {
      let nextIdx = -1;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        nextIdx = (idx + 1) % tabs.length;
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        nextIdx = (idx - 1 + tabs.length) % tabs.length;
      }
      if (nextIdx >= 0) {
        e.preventDefault();
        tabs[nextIdx].focus();
        activate(tabs[nextIdx].dataset.target);
      }
    });
  });
}

/* ========================================================
   Analytics & Marketing Event Tracking (GA4 / GTM対応)
   ======================================================== */
function initAnalyticsTracking() {
  const sendAnalyticsEvent = (eventName, params = {}) => {
    if (typeof window.gtag === 'function') {
      window.gtag('event', eventName, params);
    }
    if (window.dataLayer && Array.isArray(window.dataLayer)) {
      window.dataLayer.push({ event: eventName, ...params });
    }
  };

  // 小説閲覧リンク（動的生成されたリンクも含めて委譲で追跡）
  document.addEventListener('click', (e) => {
    const readLink = e.target.closest('a[data-track="read_novel"]');
    if (readLink) {
      sendAnalyticsEvent('novel_read_click', {
        link_url: readLink.getAttribute('href'),
        link_text: readLink.innerText.trim()
      });
    }
  });

  // 読了特典ダウンロードクリック追跡
  document.querySelectorAll('a[data-track="bonus_download"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const fileName = btn.getAttribute('data-bonus-name') || btn.getAttribute('href');
      sendAnalyticsEvent('bonus_pdf_download', {
        bonus_file: fileName,
        timestamp: new Date().toISOString()
      });
    });
  });

  // OFUSE 寄付ボタンクリック追跡
  document.querySelectorAll('a[data-track="ofuse_click"]').forEach(btn => {
    btn.addEventListener('click', () => {
      sendAnalyticsEvent('ofuse_support_click', {
        location: btn.getAttribute('data-location') || 'unknown'
      });
    });
  });

  // 読了率・スクロール深度追跡 (25%, 50%, 75%, 90%)
  const scrollMilestones = [25, 50, 75, 90];
  const reachedMilestones = new Set();

  window.addEventListener('scroll', () => {
    const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;
    if (scrollHeight <= 0) return;

    const scrollPercent = Math.round((window.scrollY / scrollHeight) * 100);

    scrollMilestones.forEach(milestone => {
      if (scrollPercent >= milestone && !reachedMilestones.has(milestone)) {
        reachedMilestones.add(milestone);
        sendAnalyticsEvent('scroll_depth', {
          depth_percentage: milestone
        });
      }
    });
  }, { passive: true });
}

/* ========================================================
   SNS Share & Copy URL
   ======================================================== */
function initShareFeatures() {
  const pageUrl = window.location.href;

  // X (Twitter) シェア
  const xShareBtn = document.querySelector('.share-btn.x-twitter');
  if (xShareBtn) {
    xShareBtn.addEventListener('click', (e) => {
      e.preventDefault();
      const text = encodeURIComponent(_i18nT('top.shareXText', null, '『Route 0（ルート・ゼロ）』― 夜明けのベルが鳴るまで、放課後は終わらない！\n#Route0 #アニメ原作小説\n'));
      const shareUrl = `https://twitter.com/intent/tweet?text=${text}&url=${encodeURIComponent(pageUrl)}`;
      window.open(shareUrl, '_blank', 'noopener,noreferrer,width=550,height=420');
    });
  }

  // URL コピーボタン
  const copyBtn = document.querySelector('.share-btn.copy-url');
  if (copyBtn) {
    copyBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      try {
        await navigator.clipboard.writeText(pageUrl);
        showToast(_i18nT('top.shareCopied', null, 'URLをクリップボードにコピーしました'));
      } catch (err) {
        const textarea = document.createElement('textarea');
        textarea.value = pageUrl;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        showToast(_i18nT('top.shareCopiedShort', null, 'URLをコピーしました'));
      }
    });
  }
}

/* ========================================================
   Bonus Section Interactive Hints
   ======================================================== */
function initBonusInteractions() {
  const toggleBtn = document.querySelector('#toggle-password-hint');
  const hintContent = document.querySelector('#password-hint-box');

  if (toggleBtn && hintContent) {
    toggleBtn.addEventListener('click', () => {
      const isHidden = hintContent.style.display === 'none' || !hintContent.style.display;
      hintContent.style.display = isHidden ? 'block' : 'none';
      toggleBtn.innerText = isHidden ? '▲ パスワードのヒントを隠す' : '▼ パスワードのヒントを確認する';
    });
  }

  const bonusTransferBtn = document.querySelector('#bonus-copy-transfer');
  if (bonusTransferBtn && window.Route0Progress) {
    bonusTransferBtn.addEventListener('click', () => {
      window.Route0Progress.copyTransferUrl('bonus.html', bonusTransferBtn);
    });
  }
}

/* ========================================================
   Toast Notification Utility
   ======================================================== */
function showToast(message) {
  let toast = document.querySelector('.cyber-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.className = 'cyber-toast';
    document.body.appendChild(toast);

    Object.assign(toast.style, {
      position: 'fixed',
      bottom: '24px',
      left: '50%',
      transform: 'translateX(-50%) translateY(100px)',
      background: 'rgba(5, 7, 13, 0.96)',
      color: '#46e3ff',
      border: '1px solid rgba(70, 227, 255, 0.45)',
      boxShadow: '0 12px 30px rgba(0, 0, 0, 0.6)',
      padding: '12px 24px',
      borderRadius: '999px',
      fontSize: '0.88rem',
      fontWeight: '700',
      zIndex: '9999',
      transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
      pointerEvents: 'none',
      opacity: '0'
    });
  }

  toast.innerText = message;
  toast.style.opacity = '1';
  toast.style.transform = 'translateX(-50%) translateY(0)';

  clearTimeout(toast._timeout);
  toast._timeout = setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(-50%) translateY(100px)';
  }, 2500);
}

/* ========================================================
   Episode Release Schedule Dynamic Loader
   ======================================================== */
function escapeHtmlStr(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function initEpisodeSchedule(prefetchedSchedulePromise) {
  const container = document.querySelector('#episodes-list');
  const statusBadge = document.querySelector('#episodes-status-badge');
  const heroStatus = document.querySelector('#hero-status');
  const heroLatestBtn = document.querySelector('#hero-latest-btn');
  const heroLatestLabel = document.querySelector('#hero-latest-label');
  const navCtaLinks = document.querySelectorAll('.nav-cta a');
  const mobileCtaLinks = document.querySelectorAll('.header-mobile-cta');

  if (!container && !heroLatestBtn && !navCtaLinks.length && !mobileCtaLinks.length) return;

  try {
    const res = prefetchedSchedulePromise
      ? await prefetchedSchedulePromise
      : await fetch('assets/data/published_schedule.json');
    if (!res.ok) return;
    const data = await res.json();
    if (window.Route0Schedule) window.Route0Schedule.applyTimeFallback(data);

    const params = new URLSearchParams(window.location.search);
    const isLocalHost = ['localhost', '127.0.0.1', '::1', ''].includes(window.location.hostname);
    const forcePreview = params.get('preview') === 'all' || isLocalHost;
    const previewParam = params.get('preview') === 'all' ? '&preview=all' : '';

    // 連載進行中に応じた「最新話を読む」CTAの自動切替（全ページ共通）
    const publishedEps = (data.episodes || []).filter(e => e.is_published);
    const latestEp = publishedEps.length > 0 ? Math.max(...publishedEps.map(e => e.ep)) : 0;

    if (latestEp >= 2) {
      const latestHref = _i18nUrl(`read.html?ep=${latestEp}${previewParam}`);
      if (heroLatestBtn && heroLatestLabel) {
        heroLatestBtn.href = latestHref;
        heroLatestLabel.textContent = data.is_series_completed
          ? _i18nT('top.heroLatestFinal', { ep: latestEp }, `最終 第${latestEp}話を読む`)
          : _i18nT('top.heroLatestRead', { ep: latestEp }, `最新 第${latestEp}話を読む`);
        heroLatestBtn.hidden = false;
      }
      if (!data.is_series_completed) {
        navCtaLinks.forEach(a => {
          a.href = latestHref;
          a.textContent = _i18nT('nav.readLatest', { ep: latestEp }, `最新 第${latestEp}話を読む`);
        });
        mobileCtaLinks.forEach(a => {
          a.href = latestHref;
          a.textContent = _i18nT('nav.readLatestMobile', { ep: latestEp }, `最新 第${latestEp}話`);
        });
      }
    }

    if (!container) return;

    if (statusBadge) {
      if (data.is_series_completed) {
        statusBadge.innerText = _i18nT('top.epStatusDone', { total: data.total_episodes || 14 }, '全14話 連載完結 // ALL EPISODES UNLOCKED');
        statusBadge.className = 'ep-status is-done';
      } else if (data.is_series_started) {
        statusBadge.innerText = _i18nT('top.epStatusLive', { count: data.published_count }, `連載進行中 // 第 ${data.published_count} 話まで公開中`);
        statusBadge.className = 'ep-status is-live';
      } else if (forcePreview) {
        statusBadge.innerText = _i18nT('top.epStatusPreview', { date: data.start_date }, `LOCAL PREVIEW // ${data.start_date} 開始予定（ローカル全話閲覧可能）`);
        statusBadge.className = 'ep-status is-preview';
      } else {
        statusBadge.innerText = _i18nT('top.epStatusComing', { date: data.start_date }, `連載開始予定 // ${data.start_date} より毎日20:00解禁`);
        statusBadge.className = 'ep-status';
      }
    }

    if (heroStatus) {
      if (data.is_series_completed) {
        heroStatus.textContent = _i18nT('top.heroStatusDone', null, 'ANIME ORIGINAL NOVEL // 全14話完結');
      } else if (data.is_series_started) {
        heroStatus.textContent = _i18nT('top.heroStatusLive', { count: data.published_count }, `SERIALIZING NOW // 第 ${data.published_count} 話まで公開中`);
      } else if (forcePreview) {
        heroStatus.textContent = _i18nT('top.heroStatusPreview', { date: data.start_date }, `LOCAL PREVIEW // ${data.start_date} 毎日20:00連載開始`);
      } else {
        heroStatus.textContent = _i18nT('top.heroStatusComing', { date: data.start_date }, `COMING ${data.start_date} // 毎日20:00連載開始`);
      }
    }

    if (data.episodes && data.episodes.length > 0) {
      const localEpisodes = data.episodes.map(e => _i18nEp(e.ep, e));
      // 読書履歴の読み込み（既読バッジ＆「続きから読む」導線）
      const progState = window.Route0Progress ? window.Route0Progress.load() : null;
      const readSet = progState ? progState.readSet : (() => {
        try { return new Set(JSON.parse(localStorage.getItem('route0_read_eps') || '[]').map(Number)); } catch (_) { return new Set(); }
      })();
      const completedSet = progState ? progState.completedSet : (() => {
        try { return new Set(JSON.parse(localStorage.getItem('route0_completed_eps') || '[]').map(Number)); } catch (_) { return new Set(); }
      })();
      const lastEp = progState ? progState.lastEp : (() => {
        try { return parseInt(localStorage.getItem('route0_last_ep') || '0', 10) || 0; } catch (_) { return 0; }
      })();

      const totalEps = localEpisodes.length;
      const resumeBar = document.getElementById('resume-bar');
      const heroPrimaryRead = document.getElementById('hero-primary-read');
      const heroPrimaryLabel = document.getElementById('hero-primary-label');
      const bonusBanner = document.getElementById('bonus-banner');
      const bonusBadge = document.getElementById('bonus-banner-badge');
      const bonusBtn = document.getElementById('bonus-banner-btn');

      if (bonusBanner && bonusBadge) {
        if (completedSet.size >= totalEps) {
          bonusBanner.classList.add('is-unlocked');
          bonusBadge.textContent = _i18nT('top.bonusBadgeCleared', null, 'ALL EPISODES CLEARED // 認証可能');
          if (bonusBtn) {
            bonusBtn.classList.remove('btn-ghost');
            bonusBtn.classList.add('btn-pink');
          }
        } else if (data.is_series_completed) {
          bonusBadge.textContent = _i18nT('top.bonusBadgeCompleted', null, '全14話公開済み // 読了後に認証解禁');
        }
      }

      if (lastEp > 0 || readSet.size > 0) {
        const lastCompleted = completedSet.has(lastEp);
        let resumeEp = lastEp || Math.max(...Array.from(readSet));
        let resumeState = 'continue'; // continue | next | wait | all_done

        if (completedSet.size >= totalEps) {
          resumeState = 'all_done';
        } else if (lastCompleted) {
          const nextCandidate = localEpisodes.find(e => e.ep === resumeEp + 1);
          if (nextCandidate && (nextCandidate.is_published || forcePreview)) {
            resumeEp = nextCandidate.ep;
            resumeState = 'next';
          } else if (nextCandidate) {
            resumeEp = nextCandidate.ep;
            resumeState = 'wait';
          }
        }

        const resumeMeta = localEpisodes.find(e => e.ep === resumeEp);
        if (resumeBar) {
          const doneCount = completedSet.size;
          const progressText = _i18nT('top.resumeProgress', { done: doneCount, total: totalEps }, `読書進捗：${doneCount} / ${totalEps}話 読了`);
          const subToolsHtml = `
            <div class="resume-tools">
              <button type="button" id="js-copy-transfer-url" class="resume-tool-btn is-copy">${escapeHtmlStr(_i18nT('top.resumeCopyTransfer', null, '引き継ぎURLをコピー（PC・別端末へ）'))}</button>
              <button type="button" id="js-reset-progress" class="resume-tool-btn is-reset">${escapeHtmlStr(_i18nT('top.resumeReset', null, '記録をリセット'))}</button>
            </div>
          `;
          if (resumeState === 'all_done') {
            resumeBar.innerHTML = `
              <div class="resume-main">
                <div class="resume-meta">
                  <span class="resume-kicker">ALL EPISODES COMPLETED</span>
                  <p>${_i18nT('top.resumeAllDoneHtml', { total: totalEps }, `<strong>全${totalEps}話 読了済みです！</strong> 読了特典ポータルから限定アーカイブを受け取れます。`)}</p>
                </div>
                <a href="${_i18nUrl('bonus.html')}" class="btn btn-pink btn-sm">${escapeHtmlStr(_i18nT('top.resumeAllDoneBtn', null, '読了特典ポータルへ →'))}</a>
              </div>
              ${subToolsHtml}
            `;
          } else if (resumeState === 'wait' && resumeMeta) {
            resumeBar.innerHTML = `
              <div class="resume-main">
                <div class="resume-meta">
                  <span class="resume-kicker">${escapeHtmlStr(progressText)} // UP TO DATE</span>
                  <p>${_i18nT('top.resumeWaitHtml', { ep: resumeMeta.ep, title: escapeHtmlStr(resumeMeta.title), date: escapeHtmlStr(resumeMeta.publish_date) }, `最新公開話まで読了済みです。次回 <strong>第${resumeMeta.ep}話『${escapeHtmlStr(resumeMeta.title)}』</strong> は ${escapeHtmlStr(resumeMeta.publish_date)} 20:00 公開予定です。`)}</p>
                </div>
                <a href="${_i18nUrl(`read.html?ep=${lastEp}${previewParam}`)}" class="btn btn-ghost btn-sm" data-track="read_novel">${escapeHtmlStr(_i18nT('top.resumeRereadBtn', { ep: lastEp }, `第${lastEp}話を読み返す`))}</a>
              </div>
              ${subToolsHtml}
            `;
          } else if (resumeMeta) {
            const label = resumeState === 'next'
              ? _i18nT('top.resumeNextBtn', { ep: resumeMeta.ep }, `続き（第${resumeMeta.ep}話）を読む`)
              : _i18nT('top.resumeContinueBtn', { ep: resumeMeta.ep }, `第${resumeMeta.ep}話の続きを読む`);
            const href = _i18nUrl(`read.html?ep=${resumeMeta.ep}${previewParam}`);
            resumeBar.innerHTML = `
              <div class="resume-main">
                <div class="resume-meta">
                  <span class="resume-kicker">${escapeHtmlStr(progressText)} // RESUME READING</span>
                  <p>${_i18nT('top.resumeNextHtml', { ep: resumeMeta.ep, title: escapeHtmlStr(resumeMeta.title) }, `次は <strong>第${resumeMeta.ep}話『${escapeHtmlStr(resumeMeta.title)}』</strong> からお読みいただけます。`)}</p>
                </div>
                <a href="${href}" class="btn btn-primary btn-sm" data-track="read_novel">${escapeHtmlStr(label)} →</a>
              </div>
              ${subToolsHtml}
            `;
            if (heroPrimaryRead && heroPrimaryLabel) {
              heroPrimaryRead.href = href;
              heroPrimaryLabel.textContent = label;
            }
          }
          resumeBar.hidden = false;

          const transferBtn = document.getElementById('js-copy-transfer-url');
          if (transferBtn && window.Route0Progress) {
            transferBtn.addEventListener('click', () => {
              window.Route0Progress.copyTransferUrl('index.html', transferBtn);
            });
          }
          const resetBtn = document.getElementById('js-reset-progress');
          if (resetBtn && window.Route0Progress) {
            resetBtn.addEventListener('click', () => {
              if (window.confirm(_i18nT('top.resumeResetConfirm', null, '読書記録（既読・読了・しおり）を初期化して最初の状態に戻しますか？'))) {
                window.Route0Progress.resetAll();
                window.location.reload();
              }
            });
          }
        }
      }

      const usesNewLayout = container.classList.contains('ep-list');
      let html = '';

      const firstUpcoming = localEpisodes.find(e => !e.is_published);
      const nextUpcomingEp = firstUpcoming ? firstUpcoming.ep : -1;

      localEpisodes.forEach(ep => {
        const isPub = ep.is_published;
        const canRead = isPub || forcePreview;
        const isNextUp = !isPub && ep.ep === nextUpcomingEp;
        const isCompleted = completedSet.has(ep.ep);
        const isRead = readSet.has(ep.ep);
        const epNumStr = String(ep.ep).padStart(2, '0');
        const safeTitle = escapeHtmlStr(ep.title);
        const safeSummary = escapeHtmlStr(ep.summary);
        const safeDate = escapeHtmlStr(ep.publish_date);
        const epHref = _i18nUrl(`read.html?ep=${ep.ep}${previewParam}`);

        if (usesNewLayout) {
          const newBadge = ep.is_new
            ? '<span class="ep-new">NEW</span>'
            : (isNextUp ? '<span class="ep-next-tag">NEXT UP</span>' : '');
          const readBadge = isCompleted
            ? `<span class="ep-read-tag is-done">${escapeHtmlStr(_i18nT('top.epReadDone', null, '✓ 読了'))}</span>`
            : (isRead ? `<span class="ep-read-tag">${escapeHtmlStr(_i18nT('top.epReading', null, '閲覧中'))}</span>` : '');
          const actionLabel = isPub ? 'READ' : 'PREVIEW';
          const rowStateClass = canRead
            ? (isNextUp ? 'is-readable is-next-up' : 'is-readable')
            : (isNextUp ? 'is-locked is-next-up' : 'is-locked');
          const dateDisplay = isPub ? safeDate : `${safeDate} 20:00`;
          html += `
            <article class="ep-row ${rowStateClass}">
              <p class="ep-no">EP.<b>${epNumStr}</b></p>
              <div>
                <h3 class="ep-title">
                  ${canRead
                    ? `<a href="${epHref}" data-track="read_novel">${safeTitle}</a>`
                    : safeTitle
                  }${newBadge}${readBadge}
                </h3>
                <p class="ep-summary">${safeSummary}</p>
              </div>
              <p class="ep-date">${dateDisplay}</p>
              <p class="ep-action">
                ${canRead
                  ? `<span class="go">${actionLabel} <svg aria-hidden="true"><use href="#i-arrow"/></svg></span>`
                  : (isNextUp ? `<span class="soon is-next">NEXT UP</span>` : `<span class="soon">COMING</span>`)
                }
              </p>
            </article>
          `;
        } else {
          const newBadge = ep.is_new ? '<span class="code-badge pink" style="margin-left: 8px;">NEW!</span>' : '';
          const statusClass = canRead ? 'published' : 'upcoming';
          const cardBorder = canRead ? 'border-color: var(--border-cyan);' : 'border-color: rgba(255,255,255,0.08); opacity: 0.75;';
          html += `
            <div class="episode-card ${statusClass}" style="background: var(--bg-card); border: 1px solid; ${cardBorder} border-radius: var(--radius-md); padding: 24px; text-align: left; display: flex; flex-direction: column; gap: 12px;">
              <div style="display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 8px;">
                <span class="code-badge ${isPub ? 'green' : ''}">EP.${epNumStr}</span>
                <span style="font-family: var(--font-code); font-size: 0.85rem; color: var(--text-tertiary);">${safeDate}</span>
              </div>
              <h4 style="font-size: 1.15rem; color: ${canRead ? '#fff' : 'var(--text-secondary)'}; margin-top: 4px;">${safeTitle}${newBadge}</h4>
              <p style="font-size: 0.92rem; color: var(--text-secondary); line-height: 1.7; flex-grow: 1;">${safeSummary}</p>
              <div style="margin-top: 8px;">
                ${canRead
                  ? `<a href="${epHref}" class="btn btn-primary" style="padding: 8px 18px; font-size: 0.9rem;" data-track="read_novel">READ →</a>`
                  : `<span class="code-badge">COMING SOON</span>`
                }
              </div>
            </div>
          `;
        }
      });

      container.innerHTML = html;
    }
  } catch (err) {
    console.log('Published schedule JSON load skipped (static mode).');
  }
}
