/**
 * Route 0 — Bonus Portal Gate Controller (bonus.html 専用 / 多言語対応)
 * - 【表ルート：案1 × 方式A】3匹のAIマスコット認証（SHA-256 + AES-256-GCM）
 * - ネタバレ防止のため、published_schedule.json で全14話公開完了（is_series_completed）になるまで
 *   クイズ問題文は表示せず、ロック画面を表示する（?preview=all またはローカル確認ボタンでプレビュー可）
 */
document.addEventListener('DOMContentLoaded', async () => {
  'use strict';

  const I18N = window.Route0I18n;
  const t = (k, vars, fb) => (I18N ? I18N.t(k, vars, fb) : (fb || k));
  const locUrl = (href) => (I18N ? I18N.url(href) : href);

  if (I18N && I18N.ready) {
    try { await I18N.ready; } catch (_) {}
  }

  const V = window.Route0Vault;
  const mount = document.getElementById('trinity-gate-mount');
  const tmuxStatus = document.getElementById('gate-tmux-status');
  if (!V || !mount) return;

  const params = new URLSearchParams(window.location.search);
  const isLocalHost = ['localhost', '127.0.0.1', '::1', ''].includes(window.location.hostname);
  const forcePreview = params.get('preview') === 'all';

  const ENC_MAGIC = [0x52, 0x30, 0x45, 0x4e, 0x43, 0x31]; // "R0ENC1"

  function b64ToBytes(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function formatBytes(bytes) {
    if (!bytes || bytes < 1024) return `${bytes || 0} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  function trackBonusEvent(eventName, label) {
    if (typeof window.gtag === 'function') {
      try {
        window.gtag('event', eventName, { bonus_name: label });
      } catch (_) {}
    }
  }

  /* ---------- Pure JS Uncompressed ZIP (STORE method 0, IEEE CRC-32) ---------- */
  const CRC32_TABLE = (() => {
    const tbl = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      tbl[n] = c >>> 0;
    }
    return tbl;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function buildUncompressedZip(files) {
    const encoder = new TextEncoder();
    const now = new Date();
    const dosTime =
      ((now.getHours() & 0x1f) << 11) |
      ((now.getMinutes() & 0x3f) << 5) |
      ((now.getSeconds() >> 1) & 0x1f);
    const dosDate =
      (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
      (((now.getMonth() + 1) & 0x0f) << 5) |
      (now.getDate() & 0x1f);

    const localChunks = [];
    const centralChunks = [];
    let offset = 0;

    for (const f of files) {
      const nameBytes = encoder.encode(f.filename);
      const data = f.bytes;
      const crc = crc32(data);
      const size = data.length;

      // Local File Header (30 bytes + name)
      const lh = new Uint8Array(30 + nameBytes.length);
      const lhv = new DataView(lh.buffer);
      lhv.setUint32(0, 0x04034b50, true);
      lhv.setUint16(4, 20, true);        // version needed
      lhv.setUint16(6, 0x0800, true);    // UTF-8 filename flag
      lhv.setUint16(8, 0, true);         // method 0 = STORE
      lhv.setUint16(10, dosTime, true);
      lhv.setUint16(12, dosDate, true);
      lhv.setUint32(14, crc, true);
      lhv.setUint32(18, size, true);
      lhv.setUint32(22, size, true);
      lhv.setUint16(26, nameBytes.length, true);
      lhv.setUint16(28, 0, true);
      lh.set(nameBytes, 30);

      localChunks.push(lh, data);

      // Central Directory Header (46 bytes + name)
      const ch = new Uint8Array(46 + nameBytes.length);
      const chv = new DataView(ch.buffer);
      chv.setUint32(0, 0x02014b50, true);
      chv.setUint16(4, 20, true);        // version made by
      chv.setUint16(6, 20, true);        // version needed
      chv.setUint16(8, 0x0800, true);    // UTF-8 filename flag
      chv.setUint16(10, 0, true);        // method 0 = STORE
      chv.setUint16(12, dosTime, true);
      chv.setUint16(14, dosDate, true);
      chv.setUint32(16, crc, true);
      chv.setUint32(20, size, true);
      chv.setUint32(24, size, true);
      chv.setUint16(28, nameBytes.length, true);
      chv.setUint16(30, 0, true);        // extra length
      chv.setUint16(32, 0, true);        // comment length
      chv.setUint16(34, 0, true);        // disk number
      chv.setUint16(36, 0, true);        // internal attrs
      chv.setUint32(38, 0, true);        // external attrs
      chv.setUint32(42, offset, true);   // local header offset
      ch.set(nameBytes, 46);

      centralChunks.push(ch);
      offset += lh.length + size;
    }

    const centralOffset = offset;
    let centralSize = 0;
    for (const c of centralChunks) centralSize += c.length;

    // End of Central Directory Record (22 bytes)
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, centralOffset, true);
    ev.setUint16(20, 0, true);

    return new Blob([...localChunks, ...centralChunks, eocd], { type: 'application/zip' });
  }

  /* ---------- AES-256-GCM .enc Image Decryption & Lightbox ---------- */
  async function importGalleryKey(b64Key) {
    return crypto.subtle.importKey(
      'raw',
      b64ToBytes(b64Key),
      { name: 'AES-GCM' },
      false,
      ['decrypt']
    );
  }

  async function fetchAndDecryptImage(aesKey, item) {
    const res = await fetch(item.url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${item.url}`);
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.length < 34) throw new Error('Corrupted encrypted image');
    for (let i = 0; i < ENC_MAGIC.length; i++) {
      if (buf[i] !== ENC_MAGIC[i]) throw new Error('Invalid R0ENC1 header');
    }
    const iv = buf.slice(6, 18);
    const ct = buf.slice(18);
    const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, ct);
    const bytes = new Uint8Array(plainBuf);
    const blob = new Blob([bytes], { type: item.mime || 'image/jpeg' });
    const objectUrl = URL.createObjectURL(blob);
    return { bytes, blob, objectUrl };
  }

  let activeLightboxCleanup = null;

  function ensureLightbox() {
    let lb = document.getElementById('r0-gallery-lightbox');
    if (lb) return lb;
    lb = document.createElement('div');
    lb.id = 'r0-gallery-lightbox';
    lb.className = 'r0-lightbox';
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.innerHTML = `
      <div class="r0-lb-backdrop"></div>
      <div class="r0-lb-shell">
        <div class="r0-lb-top">
          <div class="r0-lb-meta">
            <span class="r0-lb-tag" id="r0-lb-tag"></span>
            <h4 class="r0-lb-title" id="r0-lb-title"></h4>
            <p class="r0-lb-desc" id="r0-lb-desc" hidden></p>
          </div>
          <button type="button" class="r0-lb-close" id="r0-lb-close" aria-label="閉じる">✕ CLOSE</button>
        </div>
        <div class="r0-lb-stage">
          <button type="button" class="r0-lb-nav r0-lb-prev" id="r0-lb-prev" aria-label="前の画像">‹</button>
          <img id="r0-lb-img" alt="">
          <button type="button" class="r0-lb-nav r0-lb-next" id="r0-lb-next" aria-label="次の画像">›</button>
        </div>
        <div class="r0-lb-bottom">
          <p class="r0-lb-info" id="r0-lb-info"></p>
          <div class="r0-lb-actions">
            <button type="button" class="btn btn-cyan btn-sm" id="r0-lb-save"></button>
          </div>
        </div>
        <p class="r0-lb-mobile-hint" id="r0-lb-hint"></p>
      </div>
    `;
    document.body.appendChild(lb);
    return lb;
  }

  function mountEncryptedGallery(containerEl, payload) {
    const items = payload.gallery || [];
    if (!items.length || !payload.gallery_key) return;

    const total = items.length;
    const totalBytes = items.reduce((acc, it) => acc + (it.size || 0), 0);
    const zipFilename = payload.gallery_zip_name || 'route0_special_gallery.zip';

    const zipBtnIdle = t(
      'bonus.galleryZipBtn',
      { count: total, size: formatBytes(totalBytes) },
      `全${total}枚をまとめてダウンロード (.zip / 約${formatBytes(totalBytes)})`
    );
    const saveSingleLabel = t('bonus.gallerySaveSingle', null, '画像を保存 (.jpg)');

    const cardsHtml = items.map((item, idx) => {
      const badgeCls = item.is_wallpaper ? 'gallery-badge is-wallpaper' : 'gallery-badge';
      const thumbCls = item.is_wallpaper ? 'gallery-thumb is-portrait' : 'gallery-thumb';
      const dimText = (item.width && item.height) ? `${item.width}×${item.height}` : '';
      const sizeText = formatBytes(item.size);
      return `
        <article class="gallery-card" data-idx="${idx}">
          <button type="button" class="${thumbCls}" data-action="zoom" data-idx="${idx}" aria-label="${V.escapeHtml(item.title)} を拡大表示">
            <div class="gallery-placeholder">
              <span class="mono">DECRYPTING...</span>
            </div>
            <img alt="${V.escapeHtml(item.title)}" loading="lazy" hidden>
            <span class="${badgeCls}">${V.escapeHtml(item.tag || 'SPECIAL')}</span>
          </button>
          <div class="gallery-card-body">
            <h5 class="gallery-card-title">${V.escapeHtml(item.title)}</h5>
            ${item.desc ? `<p class="gallery-card-desc">${V.escapeHtml(item.desc)}</p>` : ''}
            <p class="gallery-card-meta mono">${V.escapeHtml(dimText)}${dimText && sizeText ? ' / ' : ''}${V.escapeHtml(sizeText)}</p>
            <div class="gallery-card-actions">
              <button type="button" class="btn btn-cyan btn-sm js-save-one" data-idx="${idx}" disabled>${V.escapeHtml(saveSingleLabel)}</button>
            </div>
          </div>
        </article>
      `;
    }).join('');

    containerEl.innerHTML = `
      <div class="reward-gallery">
        <div class="gallery-head">
          <div>
            <p class="mono gallery-kicker">VISUAL ARCHIVE // AES-256-GCM IN-BROWSER DECRYPTION</p>
            <h4 class="gallery-title">${V.escapeHtml(t('bonus.galleryTitle', null, 'キャラクタースペシャル画像集＆スマホ壁紙'))}</h4>
            <p class="gallery-desc">${V.escapeHtml(t('bonus.galleryDesc', null, '認証キーでブラウザ内に自動復号しました。スマホ壁紙も元解像度のまま保存できます。画像をタップすると拡大表示されます。'))}</p>
          </div>
          <div class="gallery-head-actions">
            <span class="gallery-status mono" id="js-gallery-status">[DECRYPTING] 0 / ${total}</span>
            <button type="button" class="btn btn-pink btn-sm" id="js-gallery-zip">${V.escapeHtml(zipBtnIdle)}</button>
          </div>
        </div>
        <p class="gallery-tip">${V.escapeHtml(t('bonus.galleryTip', null, '※ iPhone / Android で写真アプリへ保存したい場合は、「画像を保存」または画像をタップして拡大後に長押し→「写真に保存」をご利用ください。'))}</p>
        <div class="gallery-grid">${cardsHtml}</div>
      </div>
    `;

    const statusEl = containerEl.querySelector('#js-gallery-status');
    const zipBtn = containerEl.querySelector('#js-gallery-zip');
    const cache = new Array(total).fill(null);
    const inFlight = new Array(total).fill(null);
    let decryptedCount = 0;

    const keyPromise = importGalleryKey(payload.gallery_key);

    function ensureDecrypted(idx) {
      if (cache[idx]) return Promise.resolve(cache[idx]);
      if (inFlight[idx]) return inFlight[idx];

      const item = items[idx];
      const p = keyPromise
        .then(aesKey => fetchAndDecryptImage(aesKey, item))
        .then(result => {
          cache[idx] = result;
          decryptedCount += 1;
          updateCardReady(idx, result);
          updateStatus();
          return result;
        })
        .catch(err => {
          updateCardError(idx);
          throw err;
        });

      inFlight[idx] = p;
      return p;
    }

    function updateStatus() {
      if (!statusEl) return;
      if (decryptedCount >= total) {
        statusEl.textContent = `[DECRYPTED] ${total} / ${total} READY`;
        statusEl.classList.add('is-ready');
      } else {
        statusEl.textContent = `[DECRYPTING] ${decryptedCount} / ${total}`;
      }
    }

    function updateCardReady(idx, result) {
      const card = containerEl.querySelector(`.gallery-card[data-idx="${idx}"]`);
      if (!card) return;
      const img = card.querySelector('img');
      const ph = card.querySelector('.gallery-placeholder');
      const btn = card.querySelector('.js-save-one');
      if (img) {
        img.src = result.objectUrl;
        img.hidden = false;
      }
      if (ph) ph.hidden = true;
      if (btn) btn.disabled = false;
    }

    function updateCardError(idx) {
      const card = containerEl.querySelector(`.gallery-card[data-idx="${idx}"]`);
      if (!card) return;
      const ph = card.querySelector('.gallery-placeholder');
      if (ph) ph.innerHTML = '<span class="mono" style="color:var(--red);">DECRYPT FAILED</span>';
    }

    // 同時3並列で順次復号（スマホ回線を圧迫しない）
    (async () => {
      const concurrency = 3;
      let cursor = 0;
      async function worker() {
        while (cursor < total) {
          const i = cursor++;
          try {
            await ensureDecrypted(i);
          } catch (_) {}
        }
      }
      await Promise.all(Array.from({ length: Math.min(concurrency, total) }, worker));
    })();

    // Lightbox制御
    const lb = ensureLightbox();
    let lbIndex = 0;

    function renderLightbox(idx) {
      lbIndex = (idx + total) % total;
      const item = items[lbIndex];
      const tagEl = lb.querySelector('#r0-lb-tag');
      const titleEl = lb.querySelector('#r0-lb-title');
      const descEl = lb.querySelector('#r0-lb-desc');
      const imgEl = lb.querySelector('#r0-lb-img');
      const infoEl = lb.querySelector('#r0-lb-info');
      const saveEl = lb.querySelector('#r0-lb-save');
      const hintEl = lb.querySelector('#r0-lb-hint');

      tagEl.textContent = `${lbIndex + 1} / ${total} // ${item.tag || 'SPECIAL'}`;
      titleEl.textContent = item.title;
      if (descEl) {
        descEl.textContent = item.desc || '';
        descEl.hidden = !item.desc;
      }
      infoEl.textContent = `${item.filename} (${item.width}×${item.height} / ${formatBytes(item.size)})`;
      saveEl.textContent = saveSingleLabel;
      hintEl.textContent = t('bonus.galleryLightboxHint', null, 'スマホの方は上の画像を長押しして「写真に保存」することもできます。');

      if (cache[lbIndex]) {
        imgEl.src = cache[lbIndex].objectUrl;
        imgEl.alt = item.title;
      } else {
        imgEl.removeAttribute('src');
        ensureDecrypted(lbIndex).then(res => {
          if (lb.classList.contains('is-open') && lbIndex === idx) {
            imgEl.src = res.objectUrl;
            imgEl.alt = item.title;
          }
        }).catch(() => {});
      }
    }

    function openLightbox(idx) {
      renderLightbox(idx);
      lb.classList.add('is-open');
      document.body.style.overflow = 'hidden';
    }

    function closeLightbox() {
      lb.classList.remove('is-open');
      document.body.style.overflow = '';
    }

    if (activeLightboxCleanup) activeLightboxCleanup();
    const onKeyDown = (e) => {
      if (!lb.classList.contains('is-open')) return;
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowLeft') renderLightbox(lbIndex - 1);
      else if (e.key === 'ArrowRight') renderLightbox(lbIndex + 1);
    };
    document.addEventListener('keydown', onKeyDown);

    const lbClose = lb.querySelector('#r0-lb-close');
    const lbBackdrop = lb.querySelector('.r0-lb-backdrop');
    const lbPrev = lb.querySelector('#r0-lb-prev');
    const lbNext = lb.querySelector('#r0-lb-next');
    const lbSave = lb.querySelector('#r0-lb-save');

    const onPrev = () => renderLightbox(lbIndex - 1);
    const onNext = () => renderLightbox(lbIndex + 1);
    const onSaveCurrent = async () => {
      try {
        const res = await ensureDecrypted(lbIndex);
        triggerBlobDownload(res.blob, items[lbIndex].filename);
        trackBonusEvent('bonus_gallery_download', items[lbIndex].filename);
      } catch (_) {}
    };

    lbClose.addEventListener('click', closeLightbox);
    lbBackdrop.addEventListener('click', closeLightbox);
    lbPrev.addEventListener('click', onPrev);
    lbNext.addEventListener('click', onNext);
    lbSave.addEventListener('click', onSaveCurrent);

    activeLightboxCleanup = () => {
      document.removeEventListener('keydown', onKeyDown);
      lbClose.removeEventListener('click', closeLightbox);
      lbBackdrop.removeEventListener('click', closeLightbox);
      lbPrev.removeEventListener('click', onPrev);
      lbNext.removeEventListener('click', onNext);
      lbSave.removeEventListener('click', onSaveCurrent);
    };

    // カードのクリック（拡大＆個別保存）
    containerEl.addEventListener('click', async (e) => {
      const saveBtn = e.target.closest('.js-save-one');
      if (saveBtn) {
        const idx = Number(saveBtn.dataset.idx);
        saveBtn.disabled = true;
        try {
          const res = await ensureDecrypted(idx);
          triggerBlobDownload(res.blob, items[idx].filename);
          trackBonusEvent('bonus_gallery_download', items[idx].filename);
        } finally {
          saveBtn.disabled = false;
        }
        return;
      }
      const zoomBtn = e.target.closest('[data-action="zoom"]');
      if (zoomBtn) {
        openLightbox(Number(zoomBtn.dataset.idx));
      }
    });

    // 全画像一括ZIPダウンロード
    if (zipBtn) {
      zipBtn.addEventListener('click', async () => {
        zipBtn.disabled = true;
        try {
          const zipEntries = [];
          for (let i = 0; i < total; i++) {
            zipBtn.textContent = t(
              'bonus.galleryZipProgress',
              { done: i + 1, total },
              `ZIP作成中… (${i + 1} / ${total})`
            );
            const res = await ensureDecrypted(i);
            zipEntries.push({
              filename: items[i].filename,
              bytes: res.bytes,
            });
          }
          const zipBlob = buildUncompressedZip(zipEntries);
          triggerBlobDownload(zipBlob, zipFilename);
          trackBonusEvent('bonus_gallery_zip', zipFilename);
          zipBtn.textContent = t('bonus.galleryZipDone', null, '一括ZIPをダウンロードしました ✓');
          setTimeout(() => {
            zipBtn.textContent = zipBtnIdle;
            zipBtn.disabled = false;
          }, 2600);
        } catch (err) {
          zipBtn.textContent = t('bonus.galleryZipError', null, 'ZIP生成に失敗しました（再試行）');
          zipBtn.disabled = false;
        }
      });
    }
  }

  function renderRewardPanel(targetEl, payload, shareText, fragLabel) {
    const dlLabel = V.escapeHtml(t('bonus.downloadPdf', null, 'PDFをダウンロード'));
    const filesHtml = (payload.files || []).map(f => `
      <div class="reward-file-card">
        <h4>${V.escapeHtml(f.title)}</h4>
        <p>${V.escapeHtml(f.desc)}</p>
        <a href="${V.escapeHtml(f.url)}" download="${V.escapeHtml(f.filename)}" class="btn btn-cyan btn-sm" data-track="bonus_download" data-bonus-name="${V.escapeHtml(f.filename)}">
          ${dlLabel}
        </a>
      </div>
    `).join('');

    const hasGallery = Array.isArray(payload.gallery) && payload.gallery.length > 0 && payload.gallery_key;
    const fragHtml = (fragLabel && payload.ring2_fragment)
      ? `<p class="reward-frag">${V.escapeHtml(fragLabel)} 0x${V.escapeHtml(payload.ring2_fragment)}</p>`
      : '';

    targetEl.innerHTML = `
      <div class="reward-box">
        <p class="mono" style="font-size:0.74rem;color:var(--green);letter-spacing:0.16em;">ACCESS GRANTED // DECRYPTION COMPLETE</p>
        <h4 style="font-size:1.15rem;color:#fff;margin-top:4px;">${V.escapeHtml(t('bonus.rewardTitle', null, '認証に成功しました。特典アーカイブを解放しました。'))}</h4>
        <div class="reward-pass-row">
          <span class="mono" style="font-size:0.74rem;color:var(--mute);">PDF PASSWORD:</span>
          <span class="reward-pass-code">${V.escapeHtml(payload.pdf_password)}</span>
          <button type="button" class="btn btn-ghost btn-sm js-copy-pass">${V.escapeHtml(t('bonus.copyBtn', null, 'コピー'))}</button>
        </div>
        <div class="reward-files">${filesHtml}</div>
        ${hasGallery ? '<div id="js-reward-gallery-mount"></div>' : ''}
        <div style="margin-top:20px;display:flex;gap:10px;flex-wrap:wrap;">
          <button type="button" class="btn btn-pink btn-sm js-share-reward">${V.escapeHtml(t('bonus.shareReward', null, '𝕏 で突破を報告（ネタバレなし）'))}</button>
        </div>
        ${fragHtml}
      </div>
    `;
    targetEl.hidden = false;

    if (hasGallery) {
      const galleryMount = targetEl.querySelector('#js-reward-gallery-mount');
      if (galleryMount) mountEncryptedGallery(galleryMount, payload);
    }

    const copyBtn = targetEl.querySelector('.js-copy-pass');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        navigator.clipboard.writeText(payload.pdf_password).then(() => {
          copyBtn.textContent = t('bonus.copiedBtn', null, 'コピー済み');
        });
      });
    }
    const shareBtn = targetEl.querySelector('.js-share-reward');
    if (shareBtn) {
      shareBtn.addEventListener('click', () => V.openShareX(shareText));
    }
  }

  /* ========================================================================
     1. 全話公開前：ネタバレ防止ロック画面
     ======================================================================== */
  function mountLockedGate(schedule) {
    if (tmuxStatus) {
      tmuxStatus.textContent = 'tmux | GATE LOCKED // WAIT FOR EP.14';
    }

    const totalEps = (schedule && schedule.total_episodes) ? schedule.total_episodes : 14;
    const pubCount = (schedule && typeof schedule.published_count === 'number') ? schedule.published_count : 0;
    const isStarted = !!(schedule && schedule.is_series_started);
    const ep14 = schedule && Array.isArray(schedule.episodes)
      ? schedule.episodes.find(e => e.ep === totalEps)
      : null;

    const progressLine = isStarted
      ? t('bonus.lockedProgressLive', { pub: pubCount, total: totalEps }, `現在 <strong>第${pubCount}話 ／ 全${totalEps}話</strong> まで公開中です。`) +
        (ep14 && ep14.publish_date ? t('bonus.lockedProgressDate', { total: totalEps, date: V.escapeHtml(ep14.publish_date) }, `（最終第${totalEps}話 公開予定：${V.escapeHtml(ep14.publish_date)} 20:00）`) : '')
      : t('bonus.lockedProgressPre', { total: totalEps }, `本編（全${totalEps}話）の公開完了と同時に、この認証ゲートが自動で解禁されます。`);

    const primaryReadHref = locUrl(isStarted ? `read.html?ep=${pubCount}` : 'read.html?ep=1');
    const primaryReadLabel = isStarted
      ? t('bonus.lockedReadLatest', { ep: pubCount }, `最新話（第${pubCount}話）を読む`)
      : t('bonus.lockedReadEp1', null, '第1話を読む');

    const localPreviewHtml = isLocalHost
      ? `<div style="margin-top:20px;padding-top:16px;border-top:1px dashed var(--line-strong);">
           <button type="button" id="js-preview-unlock-gate" class="btn btn-ghost btn-sm" style="font-family:var(--font-mono);font-size:0.74rem;color:var(--cyan);border-color:rgba(70,227,255,0.4);">
             ${V.escapeHtml(t('bonus.localPreviewBtn', null, '[LOCAL PREVIEW] 完結後の認証ゲート（クイズ）を確認する'))}
           </button>
         </div>`
      : '';

    mount.innerHTML = `
      <div class="spoiler-shield" style="border-color:rgba(255,79,154,0.38);padding:32px 24px;">
        <p class="mono" style="color:var(--pink);font-size:0.76rem;letter-spacing:0.18em;margin-bottom:10px;">
          GATE SEALED // UNLOCKS AFTER EPISODE ${totalEps} RELEASE
        </p>
        <h3 style="font-family:var(--font-serif);font-size:1.3rem;color:#fff;margin-bottom:12px;">
          ${V.escapeHtml(t('bonus.lockedTitle', { total: totalEps }, `全${totalEps}話の公開完了後に解禁されます`))}
        </h3>
        <p style="max-width:620px;margin:0 auto 12px;color:var(--paper-dim);line-height:1.9;">
          ${V.escapeHtml(t('bonus.lockedDesc', { total: totalEps }, `「3匹のAIマスコット認証」のクイズ問題文には物語終盤の核心に関わる内容が含まれるため、連載完結（最終第${totalEps}話公開）まで封印しています。`))}
        </p>
        <p style="font-size:0.86rem;color:var(--mute);margin-bottom:22px;">
          ${progressLine}
        </p>
        <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;">
          <a href="${primaryReadHref}" class="btn btn-primary btn-sm" data-track="read_novel">${V.escapeHtml(primaryReadLabel)}</a>
          <a href="${locUrl('index.html#read')}" class="btn btn-ghost btn-sm">${V.escapeHtml(t('bonus.lockedEpList', null, 'エピソード一覧を見る'))}</a>
        </div>
        ${localPreviewHtml}
      </div>
    `;

    const previewBtn = document.getElementById('js-preview-unlock-gate');
    if (previewBtn) {
      previewBtn.addEventListener('click', () => mountAuthGate(true));
    }
  }

  /* ========================================================================
     2. 全話公開後：3匹のAIマスコット認証（案1 × 方式A）
     ======================================================================== */
  function mountAuthGate(isPreviewMode) {
    if (tmuxStatus) {
      tmuxStatus.textContent = isPreviewMode
        ? 'tmux | LOCAL PREVIEW // SHA-256 + AES-256-GCM'
        : 'tmux | SHA-256 // AES-256-GCM';
    }

    const hintBtnLabel = V.escapeHtml(t('bonus.hintBtn', null, 'ヒント（該当話数を見る）'));

    mount.innerHTML = `
      <form id="main-gate-form" autocomplete="off">
        <div class="gate-ai-grid">
          <!-- Gate 1: Fenrir -->
          <div class="ai-gate-card" data-ai="fenrir">
            <div class="ai-gate-head">
              <span class="ai-gate-name">GATE 01 // FENRIR</span>
              <span class="ai-gate-badge">LOCKED</span>
            </div>
            <p class="ai-gate-q">${t('bonus.q1Html', null, '第1話でねむがブートロゴに「雪の結晶」を忍ばせ、第13話でウロボロスの基底イメージになっていた東欧C2サーバーのIPアドレス（<code>198.51.100.???</code>）の<strong>下3桁の数字</strong>は？')}</p>
            <input type="text" id="gate-fenrir" class="ai-gate-input" placeholder="${V.escapeHtml(t('bonus.q1Ph', null, '半角数字 3桁'))}" inputmode="numeric" required>
            <button type="button" class="ai-gate-hint-btn">${hintBtnLabel}</button>
            <p class="ai-gate-hint-text">${V.escapeHtml(t('bonus.q1Hint', null, '第1話 Scene 1（お礼参り直前）、または第13話 Scene 6 のコンソールログを確認してみてください。'))}</p>
          </div>

          <!-- Gate 2: Mimir -->
          <div class="ai-gate-card" data-ai="mimir">
            <div class="ai-gate-head">
              <span class="ai-gate-name">GATE 02 // MIMIR</span>
              <span class="ai-gate-badge">LOCKED</span>
            </div>
            <p class="ai-gate-q">${t('bonus.q2Html', null, '第12話、視界を失ったステラとねむが同時Enterで打ち込んだ、<strong>4バイト（半角英数字8文字）のワンタイム確認コード</strong>は？（中点・ハイフンなし）')}</p>
            <input type="text" id="gate-mimir" class="ai-gate-input" placeholder="${V.escapeHtml(t('bonus.q2Ph', null, '半角英数字 8文字'))}" required>
            <button type="button" class="ai-gate-hint-btn">${hintBtnLabel}</button>
            <p class="ai-gate-hint-text">${V.escapeHtml(t('bonus.q2Hint', null, '第12話 Scene 6「視界ゼロの連弾」の同時Enter直前のセリフとコマンドログを確認してみてください。'))}</p>
          </div>

          <!-- Gate 3: Aegis -->
          <div class="ai-gate-card" data-ai="aegis">
            <div class="ai-gate-head">
              <span class="ai-gate-name">GATE 03 // AEGIS</span>
              <span class="ai-gate-badge">LOCKED</span>
            </div>
            <p class="ai-gate-q">${t('bonus.q3Html', null, '最終第14話で世界中へ一斉配信した武装解除プロトコル（<code>○○○○_PROTOCOL</code>）の<strong>前半英字4文字</strong>に、エピローグで届いた特製金箔プリンの<strong>個数（数字1桁）</strong>を続けた5文字は？')}</p>
            <input type="text" id="gate-aegis" class="ai-gate-input" placeholder="${V.escapeHtml(t('bonus.q3Ph', null, '半角英字4文字＋数字1桁'))}" required>
            <button type="button" class="ai-gate-hint-btn">${hintBtnLabel}</button>
            <p class="ai-gate-hint-text">${V.escapeHtml(t('bonus.q3Hint', null, '第14話 Scene 3 のプロトコル名（英語）と、Scene 6（ラストシーン）の特大プリンの個数を確認してみてください。'))}</p>
          </div>
        </div>

        <div class="honeycomb-actions">
          <p class="honeycomb-status" id="main-gate-status">${V.escapeHtml(t('bonus.statusStandby', null, '[STANDBY] 3体の光結晶コアが入力を待機しています。'))}</p>
          <button type="submit" class="btn btn-primary">${V.escapeHtml(t('bonus.submitBtn', null, 'ハニカム同期・認証を実行'))}</button>
        </div>

        <div id="main-gate-reward" hidden></div>
      </form>
    `;

    const mainForm = document.getElementById('main-gate-form');
    const mainStatus = document.getElementById('main-gate-status');
    const mainReward = document.getElementById('main-gate-reward');

    mount.querySelectorAll('.ai-gate-hint-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const box = btn.nextElementSibling;
        if (box) box.classList.toggle('is-open');
      });
    });

    if (mainForm) {
      mainForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const norm = (val) => String(val || '').trim().toLowerCase().replace(/[\s\-・_]/g, '');
        const fVal = norm(document.getElementById('gate-fenrir').value);
        const mVal = norm(document.getElementById('gate-mimir').value);
        const aVal = norm(document.getElementById('gate-aegis').value);

        mainStatus.textContent = t('bonus.statusVerifying', null, '[VERIFYING] 3体の光結晶コアでSHA-256照合を実行中...');
        mainStatus.className = 'honeycomb-status';

        try {
          const vault = await V.loadVault();
          const mc = vault.routes.main_clear;

          const [hF, hM, hA] = await Promise.all([
            V.sha256Hex(fVal),
            V.sha256Hex(mVal),
            V.sha256Hex(aVal)
          ]);

          const checks = [
            { ai: 'fenrir', ok: hF === mc.gate_hashes.fenrir },
            { ai: 'mimir', ok: hM === mc.gate_hashes.mimir },
            { ai: 'aegis', ok: hA === mc.gate_hashes.aegis }
          ];

          checks.forEach(c => {
            const card = mount.querySelector(`.ai-gate-card[data-ai="${c.ai}"]`);
            const badge = card && card.querySelector('.ai-gate-badge');
            if (!card) return;
            card.classList.toggle('is-ok', c.ok);
            card.classList.toggle('is-err', !c.ok);
            if (badge) badge.textContent = c.ok ? 'SYNCED' : 'DENIED';
          });

          if (!checks.every(c => c.ok)) {
            mainStatus.textContent = t('bonus.statusDenied', null, '[ACCESS DENIED] 一致しない関門があります。ヒントの話数を確認して再入力してください。');
            mainStatus.className = 'honeycomb-status is-err';
            return;
          }

          const combined = fVal + mVal + aVal;
          const payload = await V.decryptVault(mc.vault, combined);
          if (typeof V.trackRouteUnlock === 'function') {
            V.trackRouteUnlock('route0_unlock_main', 'main_clear');
          }
          mainStatus.textContent = t('bonus.statusGranted', null, '[TRINITY SYNC 100%] フェンリル・ミーミル・イージス全関門突破！');
          mainStatus.className = 'honeycomb-status is-ok';
          renderRewardPanel(
            mainReward,
            payload,
            t('bonus.shareMainText', null, '[ACCESS GRANTED] 『Route 0』全14話を読了し、3匹のAIマスコット認証を突破しました！\n#Route0 #Route0読了\n'),
            null
          );
        } catch (err) {
          mainStatus.textContent = t('bonus.statusError', null, '[ERROR] 復号処理に失敗しました。ローカルサーバーまたは公開サイト上で実行してください。');
          mainStatus.className = 'honeycomb-status is-err';
        }
      });
    }
  }

  /* ========================================================================
     初期化：スケジュールを参照してロック／解禁を自動切替
     ======================================================================== */
  let schedule = null;
  try {
    const res = await fetch('assets/data/published_schedule.json', { cache: 'no-store' });
    if (res.ok) {
      schedule = await res.json();
      if (window.Route0Schedule) window.Route0Schedule.applyTimeFallback(schedule);
    }
  } catch (_) {}

  const isCompleted = !!(schedule && schedule.is_series_completed);
  if (isCompleted || forcePreview) {
    mountAuthGate(!isCompleted && forcePreview);
  } else {
    mountLockedGate(schedule);
  }
});
