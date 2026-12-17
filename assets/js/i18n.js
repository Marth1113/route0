/**
 * Route 0 — Core Internationalization (i18n) Engine
 * ---------------------------------------------------------------------------
 * 8-Language Architecture:
 *   ja (default) | en | zh-tw | zh-cn | ko | es | fr | pt-br
 *
 * Responsibilities:
 *   1. Resolve active language (?lang= > localStorage > cookie > default 'ja')
 *   2. Load assets/i18n/<lang>.json (with JA fallback & in-memory cache)
 *   3. Apply data-i18n / data-i18n-html / data-i18n-attr across static HTML
 *   4. Dynamically load script-appropriate Google Fonts on demand (zero cost for JA)
 *   5. Propagate ?lang=<code> onto internal links & transfer URLs
 *   6. Show a non-intrusive first-visit language suggestion banner for overseas visitors
 */
(function (root) {
  'use strict';

  const DEFAULT_LANG = 'ja';
  const LS_KEY = 'route0_lang';
  const COOKIE_KEY = 'r0_lang';
  const BANNER_DISMISS_KEY = 'r0_lang_banner_dismissed';
  const DICT_VERSION = '20261201';
  const DICT_CACHE_PREFIX = 'r0_i18n_' + DICT_VERSION + '_';
  const PROD_ORIGIN = 'https://route0.ecolifechallenge.com';

  const LANGUAGES = [
    {
      code: 'ja',
      htmlLang: 'ja',
      ogLocale: 'ja_JP',
      shortLabel: 'JA',
      nativeName: '日本語',
      readingUnit: 'chars',
      readingRate: 600,
      fontHref: ''
    },
    {
      code: 'en',
      htmlLang: 'en',
      ogLocale: 'en_US',
      shortLabel: 'EN',
      nativeName: 'English',
      readingUnit: 'words',
      readingRate: 240,
      fontHref: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;900&family=Newsreader:ital,opsz,wght@0,6..72,500;0,6..72,700;1,6..72,500&display=swap'
    },
    {
      code: 'zh-tw',
      htmlLang: 'zh-Hant',
      ogLocale: 'zh_TW',
      shortLabel: '繁體',
      nativeName: '繁體中文',
      readingUnit: 'chars',
      readingRate: 550,
      fontHref: 'https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;700;900&family=Noto+Serif+TC:wght@500;700;900&display=swap'
    },
    {
      code: 'zh-cn',
      htmlLang: 'zh-Hans',
      ogLocale: 'zh_CN',
      shortLabel: '简体',
      nativeName: '简体中文',
      readingUnit: 'chars',
      readingRate: 550,
      fontHref: 'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;700;900&family=Noto+Serif+SC:wght@500;700;900&display=swap'
    },
    {
      code: 'ko',
      htmlLang: 'ko',
      ogLocale: 'ko_KR',
      shortLabel: '한국어',
      nativeName: '한국어',
      readingUnit: 'chars',
      readingRate: 520,
      fontHref: 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;500;600;700&family=Noto+Serif+KR:wght@500;700;900&display=swap'
    },
    {
      code: 'es',
      htmlLang: 'es',
      ogLocale: 'es_LA',
      shortLabel: 'ES',
      nativeName: 'Español',
      readingUnit: 'words',
      readingRate: 230,
      fontHref: 'https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,500;0,700;1,500&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap'
    },
    {
      code: 'fr',
      htmlLang: 'fr',
      ogLocale: 'fr_FR',
      shortLabel: 'FR',
      nativeName: 'Français',
      readingUnit: 'words',
      readingRate: 230,
      fontHref: 'https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,500;0,6..72,700;1,6..72,500&family=Source+Sans+3:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap'
    },
    {
      code: 'pt-br',
      htmlLang: 'pt-BR',
      ogLocale: 'pt_BR',
      shortLabel: 'PT-BR',
      nativeName: 'Português (BR)',
      readingUnit: 'words',
      readingRate: 230,
      fontHref: 'https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,500;0,700;1,500&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap'
    }
  ];

  const LANG_MAP = Object.create(null);
  LANGUAGES.forEach(function (l) { LANG_MAP[l.code] = l; });

  // First-visit suggestion banner messages (shown in visitor's detected browser language)
  const SUGGEST_BANNER_COPY = {
    'en': { text: 'English edition is available.', btn: 'Switch to English' },
    'zh-tw': { text: '提供繁體中文版。', btn: '切換至繁體中文' },
    'zh-cn': { text: '提供简体中文版。', btn: '切换至简体中文' },
    'ko': { text: '한국어 버전을 이용하실 수 있습니다.', btn: '한국어로 전환' },
    'es': { text: 'Edición en español disponible.', btn: 'Cambiar a Español' },
    'fr': { text: 'Version française disponible.', btn: 'Passer en Français' },
    'pt-br': { text: 'Edição em Português (BR) disponível.', btn: 'Mudar para Português' }
  };

  function normalizeLang(raw) {
    if (!raw) return '';
    const s = String(raw).trim().toLowerCase().replace(/_/g, '-');
    if (LANG_MAP[s]) return s;
    if (s === 'zh-hant' || s === 'zh-hk' || s === 'zh-mo' || s.startsWith('zh-tw')) return 'zh-tw';
    if (s === 'zh-hans' || s === 'zh-sg' || s === 'zh' || s.startsWith('zh-cn')) return 'zh-cn';
    if (s === 'pt' || s.startsWith('pt-')) return 'pt-br';
    const base = s.split('-')[0];
    if (LANG_MAP[base]) return base;
    return '';
  }

  function readCookie(name) {
    try {
      const parts = document.cookie ? document.cookie.split(';') : [];
      for (let i = 0; i < parts.length; i++) {
        const idx = parts[i].indexOf('=');
        if (idx < 0) continue;
        if (parts[i].slice(0, idx).trim() === name) {
          return decodeURIComponent(parts[i].slice(idx + 1).trim());
        }
      }
    } catch (_) {}
    return '';
  }

  function savePreference(code) {
    try { localStorage.setItem(LS_KEY, code); } catch (_) {}
    try {
      const secure = window.location.protocol === 'https:' ? '; Secure' : '';
      document.cookie = `${COOKIE_KEY}=${encodeURIComponent(code)}; Max-Age=31536000; Path=/; SameSite=Lax${secure}`;
    } catch (_) {}
  }

  function resolveInitialLang() {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = normalizeLang(params.get('lang'));
    if (fromQuery) {
      savePreference(fromQuery);
      return { lang: fromQuery, explicit: true };
    }
    let fromLs = '';
    try { fromLs = normalizeLang(localStorage.getItem(LS_KEY)); } catch (_) {}
    if (fromLs) return { lang: fromLs, explicit: true };

    const fromCookie = normalizeLang(readCookie(COOKIE_KEY));
    if (fromCookie) return { lang: fromCookie, explicit: true };

    return { lang: DEFAULT_LANG, explicit: false };
  }

  const initial = resolveInitialLang();
  const activeLang = initial.lang;
  const activeMeta = LANG_MAP[activeLang] || LANG_MAP[DEFAULT_LANG];

  // Apply <html> language attributes immediately (before body paint)
  document.documentElement.lang = activeMeta.htmlLang;
  document.documentElement.dataset.lang = activeLang;

  // Prevent flash of Japanese copy while non-JA dictionary loads (auto-releases after 600ms max)
  let releaseTimer = null;
  if (activeLang !== DEFAULT_LANG) {
    document.documentElement.classList.add('i18n-loading');
    releaseTimer = setTimeout(function () {
      document.documentElement.classList.remove('i18n-loading');
    }, 600);
  }

  // Inject language-specific web fonts on demand without blocking initial render
  function ensureLanguageFont(meta) {
    if (!meta || !meta.fontHref) return;
    const id = 'r0-i18n-font-' + meta.code;
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.media = 'print';
    link.href = meta.fontHref;
    link.onload = function () { link.media = 'all'; };
    document.head.appendChild(link);
  }
  ensureLanguageFont(activeMeta);

  // Inject hreflang alternate links for SEO discoverability
  function injectHreflangLinks() {
    if (document.querySelector('link[rel="alternate"][hreflang]')) return;
    const pathName = (window.location.pathname || '/').replace(/^\/+/, '');
    const pagePath = pathName || '';
    const params = new URLSearchParams(window.location.search);
    const ep = params.get('ep');
    const frag = document.createDocumentFragment();

    LANGUAGES.forEach(function (l) {
      const u = new URL('/' + pagePath, PROD_ORIGIN);
      if (ep) u.searchParams.set('ep', ep);
      if (l.code !== DEFAULT_LANG) u.searchParams.set('lang', l.code);
      const el = document.createElement('link');
      el.rel = 'alternate';
      el.hreflang = l.htmlLang;
      el.href = u.toString();
      frag.appendChild(el);
    });

    const xDef = document.createElement('link');
    xDef.rel = 'alternate';
    xDef.hreflang = 'x-default';
    const defUrl = new URL('/' + pagePath, PROD_ORIGIN);
    if (ep) defUrl.searchParams.set('ep', ep);
    xDef.href = defUrl.toString();
    frag.appendChild(xDef);
    document.head.appendChild(frag);
  }
  injectHreflangLinks();

  // Dictionary store
  let dict = {};
  let fallbackDict = {};

  function getNested(obj, key) {
    if (!obj || !key) return undefined;
    if (Object.prototype.hasOwnProperty.call(obj, key)) return obj[key];
    const parts = String(key).split('.');
    let cur = obj;
    for (let i = 0; i < parts.length; i++) {
      if (cur == null || typeof cur !== 'object') return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  }

  function interpolate(str, vars) {
    if (typeof str !== 'string' || !vars) return str;
    return str.replace(/\{(\w+)\}/g, function (_, k) {
      return Object.prototype.hasOwnProperty.call(vars, k) && vars[k] !== undefined && vars[k] !== null
        ? String(vars[k])
        : '{' + k + '}';
    });
  }

  function t(key, vars, fallback) {
    let val = getNested(dict, key);
    if (val === undefined) val = getNested(fallbackDict, key);
    if (val === undefined) val = fallback !== undefined ? fallback : key;
    if (typeof val === 'string') return interpolate(val, vars);
    return val;
  }

  function getEpisodeMeta(epNum, origMeta) {
    const epKey = String(epNum);
    const localEp = getNested(dict, 'episodes.' + epKey);
    if (!localEp) return origMeta || {};
    const isUnpublished = origMeta && origMeta.is_published === false;
    const localTeaser = localEp.teaser || localEp.summary || '';
    const localSummary = isUnpublished ? localTeaser : (localEp.summary || localTeaser);
    return Object.assign({}, origMeta || {}, {
      title: localEp.title || (origMeta && origMeta.title) || '',
      summary: localSummary || (origMeta && origMeta.summary) || '',
      teaser: localTeaser || (origMeta && origMeta.teaser) || ''
    });
  }

  function url(href, overrideLang) {
    const langCode = normalizeLang(overrideLang) || activeLang;
    if (!href) return href;
    const s = String(href).trim();
    if (!s || s.startsWith('#') || /^(mailto:|tel:|javascript:|data:)/i.test(s)) return s;
    if (/^https?:\/\//i.test(s) && !s.startsWith(window.location.origin) && !s.startsWith(PROD_ORIGIN)) {
      return s;
    }
    if (/\.(pdf|webp|png|jpe?g|svg|ico|json|css|js)(\?|#|$)/i.test(s)) return s;

    try {
      const base = window.location.protocol === 'file:' ? PROD_ORIGIN + '/' : window.location.href;
      const parsed = new URL(s, base);
      if (langCode === DEFAULT_LANG) {
        parsed.searchParams.delete('lang');
      } else {
        parsed.searchParams.set('lang', langCode);
      }
      if (/^https?:\/\//i.test(s)) {
        return parsed.toString();
      }
      const relPath = s.split('?')[0].split('#')[0];
      const qs = parsed.searchParams.toString();
      const hash = parsed.hash || '';
      return relPath + (qs ? '?' + qs : '') + hash;
    } catch (_) {
      return s;
    }
  }

  function buildSwitchUrl(targetLang) {
    const code = normalizeLang(targetLang) || DEFAULT_LANG;
    const params = new URLSearchParams(window.location.search);
    if (code === DEFAULT_LANG) {
      params.delete('lang');
    } else {
      params.set('lang', code);
    }
    const qs = params.toString();
    return window.location.pathname + (qs ? '?' + qs : '') + window.location.hash;
  }

  function switchLanguage(targetLang) {
    const code = normalizeLang(targetLang) || DEFAULT_LANG;
    savePreference(code);
    window.location.href = buildSwitchUrl(code);
  }

  function decorateLinks(scope) {
    if (activeLang === DEFAULT_LANG) return;
    const container = scope || document;
    const anchors = container.querySelectorAll('a[href]');
    anchors.forEach(function (a) {
      if (a.dataset.i18nNoLang === '1') return;
      const raw = a.getAttribute('href');
      if (!raw || raw.startsWith('#')) return;
      const next = url(raw);
      if (next && next !== raw) a.setAttribute('href', next);
    });
  }

  function applyDomTranslations(scope) {
    const container = scope || document;

    container.querySelectorAll('[data-i18n]').forEach(function (el) {
      const key = el.getAttribute('data-i18n');
      const val = getNested(dict, key);
      if (typeof val === 'string') el.textContent = val;
    });

    container.querySelectorAll('[data-i18n-html]').forEach(function (el) {
      const key = el.getAttribute('data-i18n-html');
      const val = getNested(dict, key);
      if (typeof val === 'string') el.innerHTML = val;
    });

    container.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
      const key = el.getAttribute('data-i18n-placeholder');
      const val = getNested(dict, key);
      if (typeof val === 'string') el.setAttribute('placeholder', val);
    });

    container.querySelectorAll('[data-i18n-aria]').forEach(function (el) {
      const key = el.getAttribute('data-i18n-aria');
      const val = getNested(dict, key);
      if (typeof val === 'string') el.setAttribute('aria-label', val);
    });

    container.querySelectorAll('[data-i18n-alt]').forEach(function (el) {
      const key = el.getAttribute('data-i18n-alt');
      const val = getNested(dict, key);
      if (typeof val === 'string') el.setAttribute('alt', val);
    });

    container.querySelectorAll('[data-i18n-title]').forEach(function (el) {
      const key = el.getAttribute('data-i18n-title');
      const val = getNested(dict, key);
      if (typeof val === 'string') el.setAttribute('title', val);
    });

    // Update page <head> metadata for non-reader pages (read.html updates dynamically per episode)
    const pageType = (document.body && document.body.dataset.page) || '';
    if (pageType && pageType !== 'read') {
      const pageMeta = getNested(dict, 'meta.' + pageType);
      if (pageMeta) {
        if (pageMeta.title) document.title = pageMeta.title;
        const setMeta = function (sel, attr, val) {
          if (!val) return;
          const node = document.querySelector(sel);
          if (node) node.setAttribute(attr, val);
        };
        setMeta('meta[name="description"]', 'content', pageMeta.description);
        setMeta('meta[property="og:title"]', 'content', pageMeta.ogTitle || pageMeta.title);
        setMeta('meta[property="og:description"]', 'content', pageMeta.ogDescription || pageMeta.description);
        setMeta('meta[property="og:locale"]', 'content', activeMeta.ogLocale);
        setMeta('meta[property="og:site_name"]', 'content', getNested(dict, 'brand.siteName'));
        setMeta('meta[name="twitter:title"]', 'content', pageMeta.ogTitle || pageMeta.title);
        setMeta('meta[name="twitter:description"]', 'content', pageMeta.ogDescription || pageMeta.description);
      }
    }

    decorateLinks(container);
  }

  // First-visit language suggestion banner for non-Japanese browser locales
  function detectBrowserLang() {
    const list = Array.isArray(navigator.languages) && navigator.languages.length
      ? navigator.languages
      : [navigator.language || navigator.userLanguage || ''];
    for (let i = 0; i < list.length; i++) {
      const code = normalizeLang(list[i]);
      if (code) return code;
    }
    return DEFAULT_LANG;
  }

  function maybeShowLanguageBanner() {
    if (initial.explicit || activeLang !== DEFAULT_LANG) return;
    try {
      if (sessionStorage.getItem(BANNER_DISMISS_KEY) === '1') return;
    } catch (_) {}

    const detected = detectBrowserLang();
    if (!detected || detected === DEFAULT_LANG || !SUGGEST_BANNER_COPY[detected]) return;

    const copy = SUGGEST_BANNER_COPY[detected];
    const mount = function () {
      if (document.getElementById('r0-lang-suggest')) return;
      const bar = document.createElement('div');
      bar.id = 'r0-lang-suggest';
      bar.className = 'r0-lang-suggest';
      bar.setAttribute('role', 'region');
      bar.setAttribute('aria-label', 'Language suggestion');
      bar.innerHTML =
        '<span class="r0-lang-suggest-text">' + copy.text + '</span>' +
        '<div class="r0-lang-suggest-actions">' +
          '<button type="button" class="r0-lang-suggest-go">' + copy.btn + '</button>' +
          '<button type="button" class="r0-lang-suggest-close" aria-label="Close">✕</button>' +
        '</div>';

      bar.querySelector('.r0-lang-suggest-go').addEventListener('click', function () {
        switchLanguage(detected);
      });
      bar.querySelector('.r0-lang-suggest-close').addEventListener('click', function () {
        try { sessionStorage.setItem(BANNER_DISMISS_KEY, '1'); } catch (_) {}
        bar.remove();
      });
      document.body.appendChild(bar);
    };

    if (document.body) mount();
    else document.addEventListener('DOMContentLoaded', mount, { once: true });
  }

  async function fetchDictionary(code) {
    const cacheKey = DICT_CACHE_PREFIX + code;
    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (_) {}

    try {
      const res = await fetch('assets/i18n/' + code + '.json?v=' + DICT_VERSION);
      if (res.ok) {
        const data = await res.json();
        try { sessionStorage.setItem(cacheKey, JSON.stringify(data)); } catch (_) {}
        return data;
      }
    } catch (_) {}
    return {};
  }

  // Load JSON dictionaries in parallel (with sessionStorage cache for instant switching)
  async function loadDictionaries() {
    if (activeLang !== DEFAULT_LANG) {
      const [primary, fb] = await Promise.all([
        fetchDictionary(activeLang),
        fetchDictionary(DEFAULT_LANG)
      ]);
      dict = primary;
      fallbackDict = fb;
    } else {
      dict = await fetchDictionary(activeLang);
      fallbackDict = dict;
    }

    if (document.readyState === 'loading') {
      await new Promise(function (resolve) {
        document.addEventListener('DOMContentLoaded', resolve, { once: true });
      });
    }

    if (releaseTimer) clearTimeout(releaseTimer);

    if (activeLang !== DEFAULT_LANG) {
      applyDomTranslations(document);
    }
    document.documentElement.classList.remove('i18n-loading');
    document.dispatchEvent(new CustomEvent('route0:i18n-ready', { detail: { lang: activeLang } }));
    maybeShowLanguageBanner();

    return dict;
  }

  const readyPromise = loadDictionaries();

  // Compute reading time naturally per script (CJK chars vs Latin words)
  function estimateReadingTime(plainText) {
    const clean = String(plainText || '').trim();
    if (!clean) return { minutes: 1, count: 0, unit: activeMeta.readingUnit };
    if (activeMeta.readingUnit === 'words') {
      const words = clean.split(/\s+/).filter(Boolean).length;
      return {
        minutes: Math.max(1, Math.round(words / activeMeta.readingRate)),
        count: words,
        unit: 'words'
      };
    }
    const chars = clean.replace(/\s+/g, '').length;
    return {
      minutes: Math.max(1, Math.round(chars / activeMeta.readingRate)),
      count: chars,
      unit: 'chars'
    };
  }

  function getEpisodePath(slug, langCode) {
    const code = normalizeLang(langCode) || activeLang;
    if (code === DEFAULT_LANG) return 'contents/episodes/' + slug + '.md';
    return 'contents/episodes/' + code + '/' + slug + '.md';
  }

  function getGlossaryPath(langCode) {
    const code = normalizeLang(langCode) || activeLang;
    if (code === DEFAULT_LANG) return 'assets/data/glossary.json';
    return 'assets/data/glossary.' + code + '.json';
  }

  root.Route0I18n = {
    DEFAULT_LANG: DEFAULT_LANG,
    LANGUAGES: LANGUAGES,
    lang: activeLang,
    meta: activeMeta,
    isDefault: activeLang === DEFAULT_LANG,
    ready: readyPromise,
    t: t,
    getEpisodeMeta: getEpisodeMeta,
    url: url,
    buildSwitchUrl: buildSwitchUrl,
    switchLanguage: switchLanguage,
    decorateLinks: decorateLinks,
    applyDomTranslations: applyDomTranslations,
    estimateReadingTime: estimateReadingTime,
    getEpisodePath: getEpisodePath,
    getGlossaryPath: getGlossaryPath,
    normalizeLang: normalizeLang
  };

  function resolveNowMs(nowMs) {
    if (typeof nowMs === 'number' && Number.isFinite(nowMs)) return nowMs;
    if (typeof window !== 'undefined' && window.location) {
      const host = window.location.hostname;
      if (host === 'localhost' || host === '127.0.0.1') {
        try {
          const sim = new URLSearchParams(window.location.search).get('sim_time');
          if (sim) {
            const parsed = Date.parse(sim);
            if (!Number.isNaN(parsed)) return parsed;
          }
        } catch (_) {}
      }
    }
    return Date.now();
  }

  function applyTimeFallback(data, nowMs) {
    if (!data || !Array.isArray(data.episodes)) return data;
    const effectiveNowMs = resolveNowMs(nowMs);
    const DAY_MS = 24 * 60 * 60 * 1000;
    const unlockMsList = data.episodes.map(function (ep) {
      if (!ep || typeof ep.publish_date !== 'string') return NaN;
      const dateStr = ep.publish_date.trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return NaN;
      return Date.parse(dateStr + 'T20:00:00+09:00');
    });

    let maxPublishedEp = -1;
    data.episodes.forEach(function (ep, idx) {
      if (!ep) return;
      const epUnlockMs = unlockMsList[idx];
      const unlockedByTime = Number.isFinite(epUnlockMs) && effectiveNowMs >= epUnlockMs;
      ep.is_published = ep.is_published === true || unlockedByTime;
      if (ep.is_published && Number(ep.ep) > maxPublishedEp) {
        maxPublishedEp = Number(ep.ep);
      }
    });

    data.episodes.forEach(function (ep, idx) {
      if (!ep) return;
      const epUnlockMs = unlockMsList[idx];
      const isLatest = ep.is_published === true && Number(ep.ep) === maxPublishedEp;
      const within24h = Number.isFinite(epUnlockMs) && effectiveNowMs >= epUnlockMs && (effectiveNowMs - epUnlockMs) <= DAY_MS;
      ep.is_new = isLatest && (ep.is_new === true || within24h);
    });

    data.published_count = data.episodes.filter(function (ep) {
      return ep && ep.is_published === true;
    }).length;
    data.is_series_started = data.published_count > 0;
    data.is_series_completed = data.episodes.length > 0 && data.published_count >= data.episodes.length;
    return data;
  }

  root.Route0Schedule = {
    applyTimeFallback: applyTimeFallback
  };
})(window);
