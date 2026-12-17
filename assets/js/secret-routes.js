/**
 * Route 0 — Crypto Vault & Secret Routes Engine
 * ------------------------------------------------------------
 * - Web Crypto API (PBKDF2-SHA256 + AES-256-GCM) によるクライアント復号
 * - 【裏ルート①：案4】F12 DevTools「鳴海弦のツッコミ＆コンソールミニCTF」
 * - 【裏ルート②：案2】トップページ起動一瞬の「小さな白い雪の結晶」キャッチ
 * - 【裏ルート③：案3】公式用語集（MIMIR.INDEX）検索窓からの分散ログ照合
 * - 【裏ルート④：MAX】Ring -2 Master（非公開メソッド・告知なし）
 */
(function (root) {
  'use strict';

  let vaultCache = null;
  const _t = (k, vars, fb) => (window.Route0I18n ? window.Route0I18n.t(k, vars, fb) : (fb || k));

  async function loadVault() {
    if (vaultCache) return vaultCache;
    const res = await fetch('assets/data/secret_vault.json', { cache: 'no-store' });
    if (!res.ok) throw new Error('Vault load failed');
    vaultCache = await res.json();
    return vaultCache;
  }

  function b64ToBytes(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  async function sha256Hex(text) {
    const enc = new TextEncoder().encode(String(text));
    const buf = await crypto.subtle.digest('SHA-256', enc);
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  async function decryptVault(vaultObj, passphrase) {
    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      enc.encode(passphrase),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );
    const aesKey = await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: b64ToBytes(vaultObj.salt),
        iterations: vaultObj.iterations || 120000,
        hash: 'SHA-256'
      },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: b64ToBytes(vaultObj.iv) },
      aesKey,
      b64ToBytes(vaultObj.ct)
    );
    return JSON.parse(new TextDecoder().decode(plainBuf));
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function ensureModal() {
    let modal = document.getElementById('r0-secret-modal');
    if (modal) return modal;

    // どのページ（index/read/world/glossary/bonus）からでも表示できるよう最小限のフォールバックスタイルも付与
    if (!document.getElementById('r0-modal-inline-style')) {
      const style = document.createElement('style');
      style.id = 'r0-modal-inline-style';
      style.textContent = `
        #r0-secret-modal {
          position: fixed; inset: 0; z-index: 99998;
          background: rgba(3, 5, 10, 0.9); backdrop-filter: blur(10px);
          display: none; align-items: center; justify-content: center; padding: 20px;
          font-family: 'Noto Sans JP', sans-serif; color: #eef1f6;
        }
        #r0-secret-modal.is-open { display: flex; }
        #r0-secret-modal .r0-mcard {
          width: min(760px, 100%); max-height: 88vh; overflow-y: auto;
          background: #090d17; border: 1px solid #46e3ff; border-radius: 8px;
          padding: 28px; position: relative; box-shadow: 0 28px 80px -20px #000;
        }
        #r0-secret-modal .r0-mcard.is-ring2 {
          background: linear-gradient(160deg, #07101f 0%, #0b1829 52%, #131126 100%);
          border: 1.5px solid #a7f3d0;
          box-shadow: 0 0 70px -15px rgba(70, 227, 255, 0.5);
        }
        #r0-secret-modal .r0-mclose {
          position: absolute; top: 14px; right: 16px; cursor: pointer;
          font-family: 'JetBrains Mono', monospace; font-size: 0.78rem;
          color: #9aa1ae; background: transparent; border: 1px solid rgba(255,255,255,0.22);
          padding: 4px 10px; border-radius: 4px;
        }
        #r0-secret-modal .r0-mclose:hover { color: #fff; border-color: #fff; }
        #r0-secret-modal .r0-pass {
          display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
          background: #000; border: 1px solid rgba(52,211,153,0.45); border-radius: 4px;
          padding: 12px 14px; margin: 14px 0; font-family: 'JetBrains Mono', monospace;
        }
        #r0-secret-modal .r0-btn {
          display: inline-flex; align-items: center; gap: 8px; cursor: pointer;
          padding: 9px 16px; border-radius: 999px; font-weight: 700; font-size: 0.84rem;
          text-decoration: none; border: 1px solid rgba(255,255,255,0.25); color: #fff; background: rgba(255,255,255,0.06);
        }
        #r0-secret-modal .r0-btn-cyan { background: #46e3ff; color: #05070d; border-color: #46e3ff; }
        #r0-secret-modal .r0-btn-pink { background: #ff4f9a; color: #fff; border-color: #ff4f9a; }
        #r0-secret-modal .r0-fcard {
          background: rgba(0,0,0,0.55); border: 1px solid rgba(255,255,255,0.14);
          border-radius: 6px; padding: 14px 16px; margin-top: 10px;
        }
        #r0-secret-modal .r0-cmsg {
          background: rgba(0,0,0,0.45); border: 1px solid rgba(255,255,255,0.1);
          border-left: 3px solid #46e3ff; border-radius: 4px; padding: 12px 14px; margin-top: 10px;
        }
      `;
      document.head.appendChild(style);
    }

    modal = document.createElement('div');
    modal.id = 'r0-secret-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML = '<div class="r0-mcard" id="r0-secret-modal-card"></div>';
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.remove('is-open');
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal.classList.contains('is-open')) {
        modal.classList.remove('is-open');
      }
    });
    document.body.appendChild(modal);
    return modal;
  }

  function renderFilesHtml(files) {
    return (files || []).map(f => `
      <div class="r0-fcard">
        <div style="font-weight:700;color:#fff;margin-bottom:4px;">${escapeHtml(f.title)}</div>
        <div style="font-size:0.84rem;color:#c3c9d6;line-height:1.7;margin-bottom:10px;">${escapeHtml(f.desc)}</div>
        <a href="${escapeHtml(f.url)}" download="${escapeHtml(f.filename)}" class="r0-btn r0-btn-cyan">${escapeHtml(_t('secret.downloadPdf', { filename: f.filename }, `PDFをダウンロード (${f.filename})`))}</a>
      </div>
    `).join('');
  }

  function openShareX(shareText) {
    const baseUrl = (window.Route0I18n && !window.Route0I18n.isDefault)
      ? `https://route0.ecolifechallenge.com/?lang=${encodeURIComponent(window.Route0I18n.lang)}`
      : 'https://route0.ecolifechallenge.com/';
    const url = encodeURIComponent(baseUrl);
    window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${url}`, '_blank', 'noopener,noreferrer,width=560,height=440');
  }

  function trackRouteUnlock(eventName, routeId) {
    try {
      const host = (window.location && window.location.hostname) || '';
      if (['localhost', '127.0.0.1', '::1', ''].includes(host)) return;
      const params = { route_id: routeId, timestamp: new Date().toISOString() };
      if (typeof window.gtag === 'function') {
        window.gtag('event', eventName, params);
      }
      if (window.dataLayer && Array.isArray(window.dataLayer)) {
        window.dataLayer.push({ event: eventName, ...params });
      }
    } catch (_) {}
  }

  function showRoute1Modal(payload) {
    const modal = ensureModal();
    const card = document.getElementById('r0-secret-modal-card');
    card.className = 'r0-mcard';
    card.style.borderColor = '';
    card.innerHTML = `
      <button type="button" class="r0-mclose" id="r0-mclose-btn">ESC / CLOSE</button>
      <div style="font-family:'JetBrains Mono',monospace;font-size:0.74rem;letter-spacing:0.18em;color:#34d399;margin-bottom:6px;">
        WHITE HAT CERTIFIED // UID=0 (SECRET ROUTE 01)
      </div>
      <h2 style="font-size:1.45rem;color:#fff;margin-bottom:10px;">${escapeHtml(_t('secret.r1Title', null, 'ホワイトハッカー認定（UID=0）'))}</h2>
      <p style="font-size:0.9rem;color:#c3c9d6;line-height:1.8;">
        ${escapeHtml(_t('secret.r1Speech', null, '「へっ……やるじゃねえか！ 鳴海弦だ。コンソールの裏口まできっちり解析して突破したお前の腕前、認めてやるよ。秋葉原の地下作業台から、秘蔵の『公式プロダクション・バイブル』を解禁してやるぜ！」'))}
      </p>
      <div class="r0-pass">
        <span><span style="color:#8a93a6;font-size:0.75rem;">PDF PASSWORD:</span> <strong style="color:#34d399;font-size:1rem;">${escapeHtml(payload.pdf_password)}</strong></span>
        <button type="button" class="r0-btn" id="r0-copy-pass">${escapeHtml(_t('secret.copyBtn', null, 'コピー'))}</button>
      </div>
      ${renderFilesHtml(payload.files)}
      <div style="margin-top:18px;display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
        <button type="button" class="r0-btn r0-btn-pink" id="r0-share-r1">${escapeHtml(_t('secret.r1ShareBtn', null, '𝕏 で「ホワイトハッカー認定（UID=0）」を報告'))}</button>
      </div>
      <div style="margin-top:16px;font-family:'JetBrains Mono',monospace;font-size:0.68rem;color:#5b6375;letter-spacing:0.14em;">
        [MEM-0x01] 0x${escapeHtml(payload.ring2_fragment || '')}
      </div>
    `;
    modal.classList.add('is-open');

    document.getElementById('r0-mclose-btn').onclick = () => modal.classList.remove('is-open');
    document.getElementById('r0-copy-pass').onclick = () => {
      navigator.clipboard.writeText(payload.pdf_password).then(() => {
        document.getElementById('r0-copy-pass').textContent = _t('secret.copiedBtn', null, 'コピー済み');
      });
    };
    document.getElementById('r0-share-r1').onclick = () => {
      openShareX(_t('secret.r1ShareText', null, '[UID=0 CERTIFIED] 『Route 0』公式サイトの裏口で鳴海弦のミニCTFを突破し、ホワイトハッカー認定を受けました！\n#Route0 #Route0_CTF\n'));
    };
  }

  function showRoute2Modal(payload) {
    const modal = ensureModal();
    const card = document.getElementById('r0-secret-modal-card');
    card.className = 'r0-mcard';
    card.style.borderColor = '';
    card.innerHTML = `
      <button type="button" class="r0-mclose" id="r0-mclose-btn">ESC / CLOSE</button>
      <div style="font-family:'JetBrains Mono',monospace;font-size:0.74rem;letter-spacing:0.18em;color:#46e3ff;margin-bottom:6px;">
        RING -2 // SNOWFLAKE CAUGHT (SECRET ROUTE 02)
      </div>
      <h2 style="font-family:var(--font-serif,'Shippori Mincho B1',serif);font-size:1.45rem;color:#fff;margin-bottom:10px;">${escapeHtml(_t('secret.r2Title', null, '小さな白い雪の結晶を捕捉しました'))}</h2>
      <p style="font-size:0.9rem;color:#c3c9d6;line-height:1.85;">
        ${escapeHtml(_t('secret.r2Speech', null, '「……っ。本当に、見つけたんだ。ページが目覚める前の、ほんの一瞬だけ降る雪の結晶。……ふふ、すごいね。私たちが駆け抜けた秋葉原の記録、あなたにも渡しておくよ。」'))}
      </p>
      <div class="r0-pass">
        <span><span style="color:#8a93a6;font-size:0.75rem;">PDF PASSWORD:</span> <strong style="color:#46e3ff;font-size:1rem;">${escapeHtml(payload.pdf_password)}</strong></span>
        <button type="button" class="r0-btn" id="r0-copy-pass">${escapeHtml(_t('secret.copyBtn', null, 'コピー'))}</button>
      </div>
      ${renderFilesHtml(payload.files)}
      <div style="margin-top:18px;display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
        <button type="button" class="r0-btn r0-btn-pink" id="r0-share-r2">${escapeHtml(_t('secret.r2ShareBtn', null, '𝕏 で雪の結晶の捕捉を報告（ネタバレなし）'))}</button>
      </div>
      <div style="margin-top:16px;font-family:'JetBrains Mono',monospace;font-size:0.68rem;color:#5b6375;letter-spacing:0.14em;">
        [MEM-0x02] 0x${escapeHtml(payload.ring2_fragment || '')}
      </div>
    `;
    modal.classList.add('is-open');

    document.getElementById('r0-mclose-btn').onclick = () => modal.classList.remove('is-open');
    document.getElementById('r0-copy-pass').onclick = () => {
      navigator.clipboard.writeText(payload.pdf_password).then(() => {
        document.getElementById('r0-copy-pass').textContent = _t('secret.copiedBtn', null, 'コピー済み');
      });
    };
    document.getElementById('r0-share-r2').onclick = () => {
      openShareX(_t('secret.r2ShareText', null, '[RING -2 UNLOCKED] 『Route 0』公式サイトが開く一瞬だけ降る『小さな白い雪の結晶』を捕捉しました…！\n#Route0 #RingMinus2\n'));
    };
  }

  function showRoute3Modal(payload) {
    const modal = ensureModal();
    const card = document.getElementById('r0-secret-modal-card');
    card.className = 'r0-mcard';
    card.style.borderColor = '#34d399';
    card.innerHTML = `
      <button type="button" class="r0-mclose" id="r0-mclose-btn">ESC / CLOSE</button>
      <div style="font-family:'JetBrains Mono',monospace;font-size:0.74rem;letter-spacing:0.18em;color:#34d399;margin-bottom:6px;">
        MIMIR.INDEX // TRACE COMPLETE (SECRET ROUTE 03)
      </div>
      <h2 style="font-family:var(--font-serif,'Shippori Mincho B1',serif);font-size:1.45rem;color:#fff;margin-bottom:10px;">${escapeHtml(_t('secret.r3Title', null, 'ミーミル分散ログ：完全照合完了'))}</h2>
      <p style="font-size:0.9rem;color:#c3c9d6;line-height:1.85;">
        ${escapeHtml(_t('secret.r3Speech', null, '「ホー……お見事です。全14話の膨大なログノイズに紛れ込ませた私の4つの欠片を、すべて拾い上げてこの索引へ持ち込んでくださるとは。約束通り、秘蔵の『公式ビジュアル設定資料集＆アートワークス』の鍵をお渡ししましょう。」'))}
      </p>
      <div class="r0-pass">
        <span><span style="color:#8a93a6;font-size:0.75rem;">PDF PASSWORD:</span> <strong style="color:#34d399;font-size:1rem;">${escapeHtml(payload.pdf_password)}</strong></span>
        <button type="button" class="r0-btn" id="r0-copy-pass">${escapeHtml(_t('secret.copyBtn', null, 'コピー'))}</button>
      </div>
      ${renderFilesHtml(payload.files)}
      <div style="margin-top:18px;display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
        <button type="button" class="r0-btn r0-btn-pink" id="r0-share-r3">${escapeHtml(_t('secret.r3ShareBtn', null, '𝕏 でミーミルARG突破を報告（ネタバレなし）'))}</button>
      </div>
      <div style="margin-top:16px;font-family:'JetBrains Mono',monospace;font-size:0.68rem;color:#5b6375;letter-spacing:0.14em;">
        [MEM-0x03] 0x${escapeHtml(payload.ring2_fragment || '')}
      </div>
    `;
    modal.classList.add('is-open');

    document.getElementById('r0-mclose-btn').onclick = () => modal.classList.remove('is-open');
    document.getElementById('r0-copy-pass').onclick = () => {
      navigator.clipboard.writeText(payload.pdf_password).then(() => {
        document.getElementById('r0-copy-pass').textContent = _t('secret.copiedBtn', null, 'コピー済み');
      });
    };
    document.getElementById('r0-share-r3').onclick = () => {
      openShareX(_t('secret.r3ShareText', null, '[MIMIR-ARG SOLVED] 『Route 0』全話のコンソールログに隠されたミーミルの4つの欠片をすべて解読しました！\n#Route0 #Route0_ARG\n'));
    };
  }

  async function tryUnlockMimir(rawQuery) {
    const normalized = String(rawQuery || '').trim().toLowerCase().replace(/[\s\-_・/]/g, '');
    if (normalized.length < 12) return false;
    try {
      const vault = await loadVault();
      const r3 = vault.routes.secret_r3_arg;
      const hash = await sha256Hex(normalized);
      if (hash !== r3.key_hash) return false;
      const payload = await decryptVault(r3.vault, normalized);
      try { localStorage.setItem('route0_r3_cleared', '1'); } catch (_) {}
      trackRouteUnlock('route0_unlock_r3_mimir', 'secret_r3_arg');
      if (typeof console !== 'undefined' && console.log) {
        console.log(
          '%c[MIMIR-TRACE COMPLETE]\n%c全4欠片の統合完了！公式ビジュアル設定資料集＆アートワークスを復号しました。\nPDF PASSWORD: ' + payload.pdf_password + '\n[MEM-0x03] 0x' + payload.ring2_fragment,
          'color:#34d399;font-weight:bold;font-size:13px;',
          'color:#ffffff;font-size:12px;line-height:1.8;'
        );
      }
      showRoute3Modal(payload);
      return true;
    } catch (_) {
      return false;
    }
  }

  function showRoute4Modal(payload) {
    const modal = ensureModal();
    const card = document.getElementById('r0-secret-modal-card');
    card.className = 'r0-mcard is-ring2';
    card.style.borderColor = '';
    const cr = payload.credits || {};
    const msgsHtml = (cr.messages || []).map(m => `
      <div class="r0-cmsg" style="border-left-color:${escapeHtml(m.color || '#46e3ff')};">
        <div style="font-family:'JetBrains Mono',monospace;font-size:0.78rem;font-weight:700;color:${escapeHtml(m.color || '#46e3ff')};margin-bottom:4px;">${escapeHtml(m.speaker)}</div>
        <p style="font-size:0.88rem;color:#eef1f6;line-height:1.85;margin:0;">${escapeHtml(m.text)}</p>
      </div>
    `).join('');
    const staffHtml = (cr.staff || []).map(s => `<div>${escapeHtml(s)}</div>`).join('');

    card.innerHTML = `
      <button type="button" class="r0-mclose" id="r0-mclose-btn">ESC / CLOSE</button>
      <div style="font-family:'JetBrains Mono',monospace;font-size:0.74rem;letter-spacing:0.2em;color:#a7f3d0;margin-bottom:8px;">
        ${escapeHtml(cr.badge || 'RING -2 MASTER')}
      </div>
      <h2 style="font-family:'Shippori Mincho B1',serif;font-size:1.6rem;color:#fff;margin-bottom:8px;">
        ${escapeHtml(cr.headline || 'Route 0 真の解読者')}
      </h2>
      <p style="font-size:0.9rem;color:#c3c9d6;line-height:1.8;margin-bottom:14px;">
        ${escapeHtml(cr.subtitle || '')}
      </p>
      ${msgsHtml}
      <div class="r0-pass" style="margin-top:18px;">
        <span><span style="color:#8a93a6;font-size:0.75rem;">SECRET ARCHIVE PASSWORD:</span> <strong style="color:#a7f3d0;font-size:1rem;">${escapeHtml(payload.pdf_password)}</strong></span>
        <button type="button" class="r0-btn" id="r0-copy-pass">${escapeHtml(_t('secret.copyBtn', null, 'コピー'))}</button>
      </div>
      ${renderFilesHtml(payload.files)}
      <div style="margin-top:18px;padding-top:14px;border-top:1px solid rgba(255,255,255,0.12);font-family:'JetBrains Mono',monospace;font-size:0.72rem;color:#8a93a6;line-height:1.8;">
        ${staffHtml}
      </div>
      <div style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap;">
        <button type="button" class="r0-btn r0-btn-pink" id="r0-share-r4">${escapeHtml(_t('secret.r4ShareBtn', null, '𝕏 で「Ring -2 Master」到達を報告（ネタバレなし）'))}</button>
      </div>
    `;
    modal.classList.add('is-open');

    document.getElementById('r0-mclose-btn').onclick = () => modal.classList.remove('is-open');
    document.getElementById('r0-copy-pass').onclick = () => {
      navigator.clipboard.writeText(payload.pdf_password).then(() => {
        document.getElementById('r0-copy-pass').textContent = _t('secret.copiedBtn', null, 'コピー済み');
      });
    };
    document.getElementById('r0-share-r4').onclick = () => {
      openShareX(_t('secret.r4ShareText', null, '[RING -2 MASTER] 『Route 0』公式サイトに隠された4重のゼロをすべて統合し、原点（Route 0）の隠しエンドクレジットへ到達しました。\n#Route0 #RingMinus2\n'));
    };
  }

  // ---------- DevTools Console API (route0) ----------
  const consoleApi = {
    help: function () {
      console.log(
        '%c[NARUMI-LAB // CONSOLE CTF]\n%c' + _t('secret.consoleHelp', null, '使えるコマンド:\n  1. route0.scan()         - 地下作業台の暗号メモを走査する\n  2. route0.unlock("key")  - 解読した鍵を送信してロック解除する'),
        'color:#34d399;font-weight:bold;font-size:13px;',
        'color:#e6e8ec;font-size:12px;line-height:1.8;'
      );
      return 'READY';
    },
    scan: function () {
      console.log(
        '%c[MIMIR-SCAN // SECRET ROUTE 01]\n%c' + _t('secret.consoleScan', null, '暗号ペイロード (Base64): Uk9VVEVfMF9VSUQwX0dFTg==\nメモ（鳴海弦）: 「まずこいつを Base64 デコードしろ。出てきた文字列の先頭 "ROUTE_" を、俺の苗字のローマ字 "NARUMI_" に書き換えて、全部小文字にして route0.unlock("...") に渡してみな！」'),
        'color:#46e3ff;font-weight:bold;font-size:13px;',
        'color:#eef1f6;font-size:12px;line-height:1.8;'
      );
      return 'SCAN_COMPLETE';
    },
    unlock: async function (key) {
      const normalized = String(key || '').trim().toLowerCase();
      if (!normalized) {
        console.warn(_t('secret.consoleEmpty', null, '[AEGIS-WAF] 鍵が空だぞ。まずは route0.scan() を見てみな。'));
        return false;
      }
      try {
        const vault = await loadVault();
        const r1 = vault.routes.secret_r1_f12;
        const hash = await sha256Hex(normalized);
        if (hash !== r1.key_hash) {
          console.warn(_t('secret.consoleDenied', null, '[AEGIS-WAF] ACCESS DENIED. 文字列が違うみてえだ。もう一度確認してみな。'));
          return false;
        }
        const payload = await decryptVault(r1.vault, normalized);
        console.log(
          '%c[ACCESS GRANTED // UID=0 WHITE HAT CERTIFIED]\n%c' + _t('secret.consoleGranted', null, '鳴海弦: 「お見事だ！ 特典PDFのパスワードを復号したぜ。」') + '\nPDF PASSWORD: ' + payload.pdf_password + '\n[MEM-0x01] 0x' + payload.ring2_fragment,
          'color:#34d399;font-weight:bold;font-size:13px;',
          'color:#ffffff;font-size:12px;line-height:1.8;'
        );
        try { localStorage.setItem('route0_r1_cleared', '1'); } catch (_) {}
        trackRouteUnlock('route0_unlock_r1_f12', 'secret_r1_f12');
        showRoute1Modal(payload);
        return true;
      } catch (err) {
        console.error('[ERROR] Decryption failed:', err);
        return false;
      }
    }
  };

  // 【裏ルート④：難易度MAX】非列挙メソッドとして隠蔽（告知なし）
  Object.defineProperty(consoleApi, '__ring2__', {
    enumerable: false,
    configurable: false,
    writable: false,
    value: async function (vectorStr) {
      const normalized = String(vectorStr || '').trim().toLowerCase();
      if (!normalized) return 'INVALID_VECTOR';
      try {
        const vault = await loadVault();
        const r4 = vault.routes.secret_r4_ring2;
        const hash = await sha256Hex(normalized);
        if (hash !== r4.key_hash) {
          console.warn(_t('secret.consoleRing2Mismatch', null, '[RING -2] VECTOR MISMATCH. 4つのゼロがまだ揃っていないようだ。'));
          return false;
        }
        const payload = await decryptVault(r4.vault, normalized);
        console.log(
          '%c[RING -2 MASTER // CRYSTAL DREAM CAGE OPENED]\n%c原点（Route 0）の暗号アーカイブを完全復号しました。\nARCHIVE PASSWORD: ' + payload.pdf_password,
          'color:#a7f3d0;font-weight:bold;font-size:14px;',
          'color:#ffffff;font-size:12px;line-height:1.8;'
        );
        try { localStorage.setItem('route0_r4_cleared', '1'); } catch (_) {}
        trackRouteUnlock('route0_unlock_r4_ring2', 'secret_r4_ring2');
        showRoute4Modal(payload);
        return true;
      } catch (err) {
        console.error('[RING -2 ERROR]', err);
        return false;
      }
    }
  });

  root.route0 = consoleApi;
  root.Route0Vault = {
    loadVault: loadVault,
    sha256Hex: sha256Hex,
    decryptVault: decryptVault,
    escapeHtml: escapeHtml,
    openShareX: openShareX,
    trackRouteUnlock: trackRouteUnlock,
    tryUnlockMimir: tryUnlockMimir
  };

  // 【裏ルート②：案2】トップページ起動直後に一瞬だけ現れる極小の白い雪の結晶
  function initTopBootSnowflake() {
    if (!document.getElementById('hero')) return;

    let tries = 0;
    let alreadyCleared = false;
    try {
      tries = parseInt(sessionStorage.getItem('r0_frost_tries') || '0', 10) || 0;
      alreadyCleared = localStorage.getItem('route0_r2_cleared') === '1';
    } catch (_) {}

    const slowAssist = !alreadyCleared && tries >= 2;
    const durMs = slowAssist ? 2300 : 1450;
    const delayMs = 250;

    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'kv-frost';
    el.tabIndex = -1;
    el.setAttribute('aria-hidden', 'true');
    el.style.setProperty('--frost-dur', `${durMs}ms`);
    el.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<g><path d="M12 2.2v19.6M9.6 4.8L12 7.2l2.4-2.4M9.6 19.2L12 16.8l2.4 2.4"/></g>' +
        '<g transform="rotate(60 12 12)"><path d="M12 2.2v19.6M9.6 4.8L12 7.2l2.4-2.4M9.6 19.2L12 16.8l2.4 2.4"/></g>' +
        '<g transform="rotate(120 12 12)"><path d="M12 2.2v19.6M9.6 4.8L12 7.2l2.4-2.4M9.6 19.2L12 16.8l2.4 2.4"/></g>' +
      '</svg>';

    let caught = false;
    const removeTimer = setTimeout(() => {
      if (caught) return;
      el.remove();
      if (!alreadyCleared) {
        try { sessionStorage.setItem('r0_frost_tries', String(tries + 1)); } catch (_) {}
      }
    }, delayMs + durMs + 60);

    async function handleCatch(e) {
      if (caught) return;
      caught = true;
      e.preventDefault();
      e.stopPropagation();
      clearTimeout(removeTimer);
      el.classList.add('is-caught');
      try { sessionStorage.removeItem('r0_frost_tries'); } catch (_) {}

      try {
        const vault = await loadVault();
        const r2 = vault.routes.secret_r2_uefi;
        const payload = await decryptVault(r2.vault, 'snowflake_ring_minus_2');
        try { localStorage.setItem('route0_r2_cleared', '1'); } catch (_) {}
        trackRouteUnlock('route0_unlock_r2_snow', 'secret_r2_uefi');
        if (typeof console !== 'undefined' && console.log) {
          console.log(
            '%c[RING -2 // SNOWFLAKE HOOKED]\n%c0.5秒の夢を捕捉しました。公式ロケーションマップを復号しました。\nPDF PASSWORD: ' + payload.pdf_password + '\n[MEM-0x02] 0x' + payload.ring2_fragment,
            'color:#46e3ff;font-weight:bold;font-size:13px;',
            'color:#ffffff;font-size:12px;line-height:1.8;'
          );
        }
        setTimeout(() => {
          el.remove();
          showRoute2Modal(payload);
        }, 340);
      } catch (err) {
        el.remove();
        if (typeof console !== 'undefined' && console.error) {
          console.error('[RING -2 ERROR]', err);
        }
      }
    }

    el.addEventListener('pointerdown', handleCatch);
    el.addEventListener('click', handleCatch);
    document.body.appendChild(el);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTopBootSnowflake);
  } else {
    initTopBootSnowflake();
  }

  // 初回コンソールバナー出力（F12を開いた読者への鳴海弦のツッコミ・多言語対応）
  function printConsoleBanner() {
    if (typeof console === 'undefined' || !console.log) return;
    const msg = _t(
      'secret.consoleWelcome',
      null,
      'おい、F12でソース覗いてるそこのお前！ 鳴海弦だ。\nさすがに特典の平文パスワードは置いてねえぞ。……だが、そのハッカー根性は気に入った。\n腕に覚えがあるならコンソールで route0.help() と打ってみな。'
    );
    console.log(
      '%c[AEGIS-WAF // ROUTE 0]%c ' + msg,
      'background:#0b2619;color:#34d399;font-weight:bold;padding:3px 8px;border-radius:3px;',
      'color:#c3c9d6;font-size:12px;line-height:1.8;'
    );
  }
  if (window.Route0I18n && window.Route0I18n.ready) {
    window.Route0I18n.ready.then(printConsoleBanner);
  } else {
    printConsoleBanner();
  }
})(window);
