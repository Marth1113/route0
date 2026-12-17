/**
 * Route 0（ルート・ゼロ）共通ヘッダー＆フッター描画・制御モジュール
 * 全5ページ（index / world / glossary / bonus / read）で同一のナビゲーション・
 * 言語切替UI・ハンバーガーメニューを提供
 */
(function () {
  'use strict';

  const I18N = window.Route0I18n;
  const t = (k, vars, fb) => (I18N ? I18N.t(k, vars, fb) : (fb || k));
  const locUrl = (href) => (I18N ? I18N.url(href) : href);

  const pageType = (document.body && document.body.dataset.page) || 'top';
  const isTop = pageType === 'top';
  const isReader = pageType === 'read';

  const brandHref = isTop ? '#hero' : locUrl('index.html');
  const navItems = [
    { key: 'story', label: 'STORY', href: isTop ? '#story' : locUrl('index.html#story') },
    { key: 'world', label: 'WORLD', href: locUrl('world.html') },
    { key: 'glossary', label: 'GLOSSARY', href: locUrl('glossary.html'), id: isReader ? 'reader-top-glossary' : '' },
    { key: 'episodes', label: 'EPISODES', href: isTop ? '#read' : locUrl('index.html#read') },
    { key: 'bonus', label: 'BONUS', href: locUrl('bonus.html') },
    { key: 'support', label: 'SUPPORT', href: isTop ? '#ofuse' : locUrl('index.html#ofuse') }
  ];

  const GLOBE_SVG =
    '<svg class="lang-globe" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="10"/>' +
      '<path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>' +
    '</svg>';

  function buildNavLinks(includeCta) {
    const itemsHtml = navItems.map(item => {
      const isActive = item.key === pageType ? ' class="is-active"' : '';
      const idAttr = item.id ? ` id="${item.id}"` : '';
      return `<li><a href="${item.href}"${idAttr}${isActive}>${item.label}</a></li>`;
    }).join('');

    const readLabel = t('nav.readEp1', null, '第1話を読む');
    const ctaHtml = includeCta && !isReader
      ? `<li class="nav-cta"><a href="${locUrl('read.html?ep=1')}" data-track="read_novel" data-i18n="nav.readEp1">${readLabel}</a></li>`
      : '';

    return itemsHtml + ctaHtml;
  }

  function buildLangSwitcherHtml() {
    if (!I18N || !Array.isArray(I18N.LANGUAGES)) return '';
    const active = I18N.meta;
    const optionsHtml = I18N.LANGUAGES.map(l => {
      const isCurrent = l.code === I18N.lang;
      return `
        <button type="button" class="lang-option${isCurrent ? ' is-current' : ''}" role="menuitemradio" aria-checked="${isCurrent ? 'true' : 'false'}" data-lang-select="${l.code}">
          <span class="lang-opt-name">${l.nativeName}</span>
          <span class="lang-opt-code">${l.code.toUpperCase()}</span>
        </button>
      `;
    }).join('');

    return `
      <div class="lang-switcher" id="lang-switcher">
        <button type="button" class="lang-trigger" id="lang-trigger" aria-haspopup="menu" aria-expanded="false" aria-controls="lang-menu" aria-label="${t('nav.langAria', null, '言語を切り替え')}">
          ${GLOBE_SVG}
          <span class="lang-trigger-code">${active.shortLabel}</span>
          <span class="lang-caret" aria-hidden="true">▾</span>
        </button>
        <div class="lang-menu" id="lang-menu" role="menu" hidden>
          ${optionsHtml}
        </div>
      </div>
    `;
  }

  function buildFooterLangsHtml() {
    if (!I18N || !Array.isArray(I18N.LANGUAGES)) return '';
    const links = I18N.LANGUAGES.map(l => {
      const isCurrent = l.code === I18N.lang;
      return `<button type="button" class="footer-lang-btn${isCurrent ? ' is-current' : ''}" data-lang-select="${l.code}" aria-pressed="${isCurrent ? 'true' : 'false'}">${l.nativeName}</button>`;
    }).join('');

    return `
      <div class="footer-langs" aria-label="${t('nav.langAria', null, '言語を切り替え')}">
        <span class="footer-author-label" data-i18n="nav.langLabel">${t('nav.langLabel', null, 'LANGUAGE')}</span>
        <div class="footer-lang-list">${links}</div>
      </div>
    `;
  }

  function renderHeader() {
    const header = document.getElementById('site-header');
    if (!header) return;

    const brandSub = isReader ? '<span class="brand-sub">CONSOLE READER</span>' : '';
    const actionEl = isReader
      ? `<button type="button" id="hud-restore-btn" class="hud-restore-top-btn" data-i18n="nav.hudRestore" hidden>${t('nav.hudRestore', null, '進捗表示')}</button>`
      : `<a href="${locUrl('read.html?ep=1')}" class="header-mobile-cta" data-track="read_novel" data-i18n="nav.readEp1">${t('nav.readEp1', null, '第1話を読む')}</a>`;

    header.innerHTML = `
      <div class="header-inner">
        <a href="${brandHref}" class="brand" aria-label="${t('nav.brandAria', null, 'Route 0 トップへ')}">
          <picture>
            <source srcset="assets/images/favicon.webp" type="image/webp">
            <img src="assets/images/favicon-192x192.png" alt="" class="brand-mark" width="30" height="30">
          </picture>
          <span class="brand-name">ROUTE<span>0</span></span>${brandSub}
        </a>

        <div class="header-actions">
          ${actionEl}
          ${buildLangSwitcherHtml()}
          <button type="button" class="mobile-menu-btn" data-icon="css" aria-label="${t('nav.menuAria', null, 'メニューを開く')}" aria-expanded="false" aria-controls="global-nav">
            <span></span><span></span><span></span>
          </button>
        </div>

        <nav aria-label="${t('nav.mainNavAria', null, 'メインナビゲーション')}">
          <ul class="nav-links" id="global-nav">
            ${buildNavLinks(true)}
          </ul>
        </nav>
      </div>
    `;
  }

  function renderFooter() {
    const footer = document.getElementById('site-footer');
    if (!footer) return;

    footer.innerHTML = `
      <div class="footer-inner">
        <a href="${brandHref}" class="brand" aria-label="${t('nav.brandAria', null, 'Route 0 トップへ')}">
          <picture>
            <source srcset="assets/images/favicon.webp" type="image/webp">
            <img src="assets/images/favicon-32x32.png" alt="" class="brand-mark" width="28" height="28">
          </picture>
          <span class="brand-name">ROUTE<span>0</span> PROJECT</span>
        </a>
        <ul class="footer-nav">
          ${buildNavLinks(false)}
        </ul>
        ${buildFooterLangsHtml()}
        <div class="footer-author" aria-label="${t('nav.authorAria', null, '作者公式リンク')}">
          <span class="footer-author-label">AUTHOR</span>
          <a href="https://x.com/lAZbgzxF1rLaZuW" target="_blank" rel="noopener noreferrer">X (Twitter) ↗</a>
          <a href="https://www.ecolifechallenge.com/" target="_blank" rel="noopener noreferrer">Blogger ↗</a>
          <a href="https://note.com/ecolifechallenge" target="_blank" rel="noopener noreferrer">note ↗</a>
        </div>
        <div class="footer-copy">
          <p>&copy; 2026 Route 0 Project / Marth. All rights reserved.</p>
          <p>route0.ecolifechallenge.com</p>
        </div>
      </div>
    `;
  }

  function setupBehavior() {
    const header = document.querySelector('.site-header');
    if (header) {
      const onScroll = () => {
        if (window.scrollY > 40) header.classList.add('scrolled');
        else header.classList.remove('scrolled');
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
    }

    // Language Switcher dropdown & footer language buttons
    const langTrigger = document.getElementById('lang-trigger');
    const langMenu = document.getElementById('lang-menu');
    const closeLangMenu = () => {
      if (!langTrigger || !langMenu) return;
      langMenu.hidden = true;
      langTrigger.setAttribute('aria-expanded', 'false');
    };

    if (langTrigger && langMenu) {
      langTrigger.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = langMenu.hidden;
        langMenu.hidden = !willOpen;
        langTrigger.setAttribute('aria-expanded', String(willOpen));
      });
      document.addEventListener('click', (e) => {
        if (!langMenu.hidden && !e.target.closest('#lang-switcher')) {
          closeLangMenu();
        }
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !langMenu.hidden) {
          closeLangMenu();
          langTrigger.focus();
        }
      });
    }

    document.querySelectorAll('[data-lang-select]').forEach(btn => {
      btn.addEventListener('click', () => {
        const code = btn.getAttribute('data-lang-select');
        closeLangMenu();
        if (I18N && code) I18N.switchLanguage(code);
      });
    });

    const menuBtn = document.querySelector('.mobile-menu-btn');
    const navLinks = document.querySelector('.nav-links');
    if (!menuBtn || !navLinks) return;

    const closeMenu = () => {
      menuBtn.setAttribute('aria-expanded', 'false');
      navLinks.classList.remove('active');
      document.documentElement.style.overflow = '';
    };

    menuBtn.addEventListener('click', () => {
      const isExpanded = menuBtn.getAttribute('aria-expanded') === 'true';
      menuBtn.setAttribute('aria-expanded', String(!isExpanded));
      navLinks.classList.toggle('active', !isExpanded);
      document.documentElement.style.overflow = isExpanded ? '' : 'hidden';
    });

    navLinks.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', closeMenu);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && navLinks.classList.contains('active')) {
        closeMenu();
        menuBtn.focus();
      }
    });
  }

  renderHeader();
  renderFooter();
  setupBehavior();

  // Re-apply localized labels inside chrome once i18n dictionary resolves
  if (I18N && I18N.ready) {
    I18N.ready.then(() => {
      const hdr = document.getElementById('site-header');
      const ftr = document.getElementById('site-footer');
      if (hdr) I18N.applyDomTranslations(hdr);
      if (ftr) I18N.applyDomTranslations(ftr);
    });
  }

  window.Route0Chrome = { renderHeader, renderFooter };
})();
