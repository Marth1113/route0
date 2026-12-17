/**
 * Route 0 — Official Glossary Renderer (glossary.html 専用 / 多言語対応)
 * - 選択言語の assets/data/glossary.<lang>.json を優先読み込みし、未配置時は ja 版へフォールバック
 * - published_schedule.json と連動し、未公開話数の用語はデフォルトで折りたたみ（任意で解除可）
 */
document.addEventListener('DOMContentLoaded', async () => {
  'use strict';

  const I18N = window.Route0I18n;
  const t = (k, vars, fb) => (I18N ? I18N.t(k, vars, fb) : (fb || k));
  const localEpTitle = (epNum, fallbackTitle) => {
    if (!I18N) return fallbackTitle;
    const meta = I18N.getEpisodeMeta(epNum, { title: fallbackTitle });
    return meta.title || fallbackTitle;
  };

  const primaryGlossaryPath = I18N ? I18N.getGlossaryPath() : 'assets/data/glossary.json';
  const glossaryFetchPromise = Promise.all([
    fetch(primaryGlossaryPath + '?v=20261202').catch(() => null),
    fetch('assets/data/published_schedule.json?v=20261202').catch(() => null)
  ]);

  if (I18N && I18N.ready) {
    try { await I18N.ready; } catch (_) {}
  }

  const container = document.getElementById('glossary-list');
  const searchInput = document.getElementById('glossary-search');
  const searchWrap = document.getElementById('mimir-search-wrap');
  const epSelect = document.getElementById('glossary-ep-select');
  const spoilerCheck = document.getElementById('glossary-show-spoilers');
  const statsEl = document.getElementById('glossary-stats-text');
  if (!container) return;

  let glossaryData = null;
  let usedFallbackJa = false;
  let publishedMaxEp = 14;
  const revealedEps = new Set();
  let mimirCheckSeq = 0;
  let lastMimirUnlocked = '';

  function esc(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatDesc(text) {
    return esc(text).replace(/`([^`]+)`/g, '<code>$1</code>');
  }

  try {
    const [gResPrimary, sRes] = await glossaryFetchPromise;

    let gRes = gResPrimary;
    if ((!gRes || !gRes.ok) && primaryGlossaryPath !== 'assets/data/glossary.json') {
      usedFallbackJa = true;
      gRes = await fetch('assets/data/glossary.json?v=20261202');
    }
    if (!gRes || !gRes.ok) throw new Error('glossary.json not found');
    glossaryData = await gRes.json();

    if (sRes && sRes.ok) {
      const sched = await sRes.json();
      if (window.Route0Schedule) window.Route0Schedule.applyTimeFallback(sched);
      const isLocal = ['localhost', '127.0.0.1', '::1', ''].includes(window.location.hostname);
      if (isLocal || sched.is_series_completed) {
        publishedMaxEp = 14;
      } else {
        const pubEps = (sched.episodes || []).filter(e => e.is_published).map(e => e.ep);
        publishedMaxEp = pubEps.length ? Math.max(...pubEps) : 0;
      }
    }
  } catch (err) {
    container.innerHTML = `<div class="spoiler-shield">${esc(t('glossary.loadError', null, '用語集データの読み込みに失敗しました。'))}</div>`;
    return;
  }

  // エピソードプルダウン生成
  if (epSelect && glossaryData.episodes) {
    epSelect.innerHTML = `<option value="all">${esc(t('glossary.allEpisodes', null, 'すべてのエピソード（全14話）'))}</option>` +
      glossaryData.episodes.map(e => {
        const epTitle = localEpTitle(e.ep, e.title);
        return `<option value="${e.ep}">${esc(t('glossary.epOption', { ep: e.ep, title: epTitle }, `第${e.ep}話：${epTitle}`))}</option>`;
      }).join('');

    const epParam = new URLSearchParams(window.location.search).get('ep');
    if (epParam) {
      const epNum = parseInt(String(epParam).replace(/^ep/i, ''), 10);
      if (glossaryData.episodes.some(e => e.ep === epNum)) {
        epSelect.value = String(epNum);
        revealedEps.add(epNum);
      }
    }
  }

  function render() {
    const q = (searchInput ? searchInput.value : '').trim().toLowerCase();
    const epFilter = epSelect ? epSelect.value : 'all';
    const allowSpoilers = spoilerCheck ? spoilerCheck.checked : false;

    let visibleCount = 0;
    let html = '';

    const fallbackNotice = usedFallbackJa ? t('glossary.fallbackNotice', null, '') : '';
    if (fallbackNotice) {
      html += `<div class="spoiler-shield" style="margin-bottom:20px;border-color:rgba(70,227,255,0.35);padding:14px 18px;font-size:0.84rem;">${esc(fallbackNotice)}</div>`;
    }

    let matchedAny = false;
    (glossaryData.episodes || []).forEach(ep => {
      if (epFilter !== 'all' && String(ep.ep) !== epFilter) return;

      const matchedTerms = ep.terms.filter(item => {
        if (!q) return true;
        return item.term.toLowerCase().includes(q) || item.description.toLowerCase().includes(q);
      });
      if (!matchedTerms.length) return;
      matchedAny = true;

      const isSpoilerGuarded = !allowSpoilers && !revealedEps.has(ep.ep) && (ep.ep > publishedMaxEp || Boolean(ep.spoiler));
      const epStr = String(ep.ep).padStart(2, '0');
      const epTitle = localEpTitle(ep.ep, ep.title);
      const epHeading = t('glossary.epHeading', { ep: ep.ep, title: epTitle }, `第${ep.ep}話：${epTitle}`);

      if (isSpoilerGuarded) {
        const isUnpublished = ep.ep > publishedMaxEp;
        const guardMsg = isUnpublished
          ? t('glossary.guardUnpublished', { count: matchedTerms.length }, `このエピソードは公開前のため、ネタバレ防止として技術用語（${matchedTerms.length}件）を折りたたんでいます。`)
          : t('glossary.guardSpoiler', { count: matchedTerms.length }, `物語の核心・後半展開に関わる技術用語（${matchedTerms.length}件）が含まれるため、ネタバレ防止のため折りたたんでいます。`);
        html += `
          <section class="glossary-ep-group" data-ep="${ep.ep}">
            <div class="glossary-ep-head">
              <div>
                <span class="ep-code">EPISODE ${epStr}</span>
                <h3>${esc(epHeading)}</h3>
              </div>
              <span class="ep-lock-pill">${isUnpublished ? 'UPCOMING' : 'SPOILER GUARD'} // ${matchedTerms.length} TERMS</span>
            </div>
            <div class="spoiler-shield">
              <p>${esc(guardMsg)}</p>
              <button type="button" class="js-reveal-ep" data-ep="${ep.ep}">${esc(t('glossary.revealBtn', { ep: ep.ep }, `第${ep.ep}話の用語を表示する`))}</button>
            </div>
          </section>
        `;
      } else {
        visibleCount += matchedTerms.length;
        const cards = matchedTerms.map(item => `
          <article class="term-card">
            <div class="term-card-top">
              <span class="term-no">#${String(item.id).padStart(3, '0')}</span>
              <h4 class="term-name">${esc(item.term)}</h4>
            </div>
            <p class="term-desc">${formatDesc(item.description)}</p>
          </article>
        `).join('');

        html += `
          <section class="glossary-ep-group" data-ep="${ep.ep}">
            <div class="glossary-ep-head">
              <div>
                <span class="ep-code">EPISODE ${epStr}</span>
                <h3>${esc(epHeading)}</h3>
              </div>
              <span class="mono" style="font-size:0.72rem;color:var(--mute);">${matchedTerms.length} TERMS</span>
            </div>
            <div class="glossary-grid">${cards}</div>
          </section>
        `;
      }
    });

    if (!matchedAny) {
      html += `<div class="spoiler-shield">${esc(t('glossary.noMatch', null, '該当する用語が見つかりませんでした。別のキーワードをお試しください。'))}</div>`;
    }

    container.innerHTML = html;
    if (statsEl) {
      statsEl.style.color = '';
      statsEl.textContent = t('glossary.stats', { total: glossaryData.total_terms, visible: visibleCount }, `TOTAL: ${glossaryData.total_terms} TERMS / DISPLAYED: ${visibleCount} TERMS`);
    }

    container.querySelectorAll('.js-reveal-ep').forEach(btn => {
      btn.addEventListener('click', () => {
        revealedEps.add(Number(btn.dataset.ep));
        render();
      });
    });
  }

  async function checkMimirTrace(forceOpen) {
    if (!searchInput) return;
    const raw = searchInput.value || '';
    const norm = raw.trim().toLowerCase().replace(/[\s\-_・/]/g, '');

    if (searchWrap) searchWrap.classList.remove('is-mimir-match');
    if (norm.length < 12) {
      lastMimirUnlocked = '';
      return;
    }
    if (!forceOpen && norm === lastMimirUnlocked) {
      if (searchWrap) searchWrap.classList.add('is-mimir-match');
      return;
    }

    const V = window.Route0Vault;
    if (!V || typeof V.tryUnlockMimir !== 'function') return;

    const mySeq = ++mimirCheckSeq;
    const ok = await V.tryUnlockMimir(raw);
    if (mySeq !== mimirCheckSeq) return;

    if (ok) {
      lastMimirUnlocked = norm;
      if (searchWrap) searchWrap.classList.add('is-mimir-match');
      if (statsEl) {
        statsEl.style.color = 'var(--green)';
        statsEl.textContent = '[MIMIR.INDEX] 4/4 FRAGMENTS VERIFIED // SECRET ARCHIVE UNLOCKED';
      }
      container.innerHTML = `
        <div class="spoiler-shield" style="border-color:rgba(52,211,153,0.55);color:var(--paper);">
          <p class="mono" style="color:var(--green);font-size:0.78rem;letter-spacing:0.16em;margin-bottom:8px;">MIMIR.INDEX // TRACE COMPLETE</p>
          <p>${esc(t('glossary.mimirSolved', null, 'ミーミルの分散ログ4欠片の完全照合に成功しました。秘蔵アーカイブの復号ウィンドウを開いています。'))}</p>
          <button type="button" id="js-reopen-mimir" style="border-color:var(--green);color:var(--green);">${esc(t('glossary.mimirReopen', null, '秘蔵アーカイブをもう一度開く'))}</button>
        </div>
      `;
      const reopenBtn = document.getElementById('js-reopen-mimir');
      if (reopenBtn) {
        reopenBtn.addEventListener('click', () => checkMimirTrace(true));
      }
    }
  }

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      render();
      checkMimirTrace(false);
    });
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        checkMimirTrace(true);
      }
    });
  }
  if (epSelect) epSelect.addEventListener('change', render);
  if (spoilerCheck) spoilerCheck.addEventListener('change', render);

  render();
});
