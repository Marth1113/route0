/**
 * Route 0 Novel Parser
 * ------------------------------------------------------------
 * contents/episodes/epXX.md（NotebookLMエクスポート形式）を
 * 読書用のHTMLに変換するパーサー。
 *
 * エクスポート時の崩れを以下のように復元する:
 *  - コードフェンスが消え、言語タグ（bash / text / python 等）だけが
 *    コードの「直後」に単独行で残っている → 直前のコード行をまとめて
 *    ターミナルウィンドウ化する
 *  - 文中のインラインコードが別段落に分断されている
 *    （例: 「パスワードなしで / env / コマンドが…」）→ 1段落に再結合する
 *  - 「――『TIME LIMIT：00:05:00』」のようなシステム表示 → システム行
 *  - 【Scene N：タイトル】 → シーン見出し
 *
 * ブラウザでは window.Route0NovelParser、Node では module.exports として使える。
 */
(function (root) {
  'use strict';

  var LANG_TAG = /^(bash|text|python|sh|shell|console|json|yaml|c|cpp|powershell|plaintext|javascript|js|sql|go|rust|diff|log|ini|toml)$/i;
  // 日本語（かな・カナ・漢字・全角記号）
  var JP = /[\u3000-\u303f\u3040-\u30ff\u3400-\u9fff\uff01-\uff60]/;
  // 地の文・セリフの書き出し記号
  var PROSE_START = /^[\u3000「『（【―…〈《“〔｜]/;
  // 段落が「文として閉じている」末尾
  var TERMINAL_END = /[。」』！？!?）)…―〉》”]$/;
  // 再結合時に「新しい段落」とみなす書き出し
  var NEW_PARA_START = /^[\u3000「]/;
  // 日本語を含んでいてもコード行とみなす書き出し
  var CODE_START_WITH_JP = /^\s*(#|\/\/|\[|\$ |>>?\s|\||--?[a-z]|[A-Za-z_][\w.]*\s*=|[A-Za-z_][\w.]*\(|print\(|echo |sudo |cat |curl |from |import |def |return )/;
  // 標準Markdown画像行 (![alt](path))
  var IMAGE_LINE = /^!\[([^\]]*)\]\(([^)\s]+)\)$/;

  function isBlank(line) {
    return line.replace(/[\s\u3000\u00a0]/g, '') === '';
  }

  function isCodeish(line) {
    var t = line.replace(/\s+$/, '');
    if (isBlank(t)) return false;
    if (IMAGE_LINE.test(t.trim())) return false;
    if (PROSE_START.test(t)) return false;
    if (!JP.test(t)) return true;
    // 半角スペースでインデントされた行（地の文は全角スペース字下げ）
    if (/^ {2,}\S/.test(t)) return true;
    // 日本語が行末コメント（ # ... ）の中にしか無い行
    var beforeComment = t.split(/\s#\s/)[0];
    if (beforeComment !== t && !JP.test(beforeComment)) return true;
    return CODE_START_WITH_JP.test(t) && !/[。」]$/.test(t);
  }

  // エクスポートで先頭の「# 」が消えたコードコメント行
  // （日本語の短い説明行で、地の文の書き出し・文末記号を持たないもの）
  function isLostComment(line) {
    var t = line.trim();
    if (!t || PROSE_START.test(line) || IMAGE_LINE.test(t)) return false;
    if (!JP.test(t) || t.length > 100) return false;
    return !/[。」』！？!?、]$/.test(t);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatInline(str) {
    var codeTokens = [];
    var protectedStr = String(str).replace(/`([^`]+)`/g, function (_, code) {
      var idx = codeTokens.length;
      codeTokens.push('<code>' + escapeHtml(code) + '</code>');
      return '\u0000CODE' + idx + '\u0000';
    });
    var s = escapeHtml(protectedStr);
    s = s.replace(/[｜|]([^｜|《》\n]+)《([^《》\n]+)》/g, '<ruby>$1<rp>（</rp><rt>$2</rt><rp>）</rp></ruby>');
    s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^\*])\*([^*\n]+?)\*(?!\*)/g, '$1<em>$2</em>');
    s = s.replace(/\u0000CODE(\d+)\u0000/g, function (_, i) { return codeTokens[Number(i)]; });
    return s;
  }

  /* ---------- ターミナルブロックの1行ハイライト ---------- */
  var LEVEL_ERR = /(CRITICAL|ERROR|FATAL|FAIL(ED|URE)?|LOST|DENIED|PANIC|ABORT|TERMINATED|INVALID|DROPPED|BREACH)/i;
  var LEVEL_WARN = /(WARN(ING)?|ALERT|SUSPECT(ED)?|ANOMALY|LOCKED|TIMEOUT|JITTER)/i;
  var LEVEL_OK = /(SUCCESS|COMPLETE(D)?|\bOK\b|VALID|MATCH|FOUND|JOINED|RECOVERED|ESTABLISHED|ENGAGED|READY|\bDONE\b)/i;
  var INLINE_PROMPT = /^(\s*)((?:[\w.-]+@[\w.-]+:[^\s#$]*[#$])|(?:\$ )|(?:PS [^>]*> ))(.*)$/;

  function levelClass(text) {
    if (LEVEL_ERR.test(text) && !/\bVALID\b/.test(text.replace(/INVALID/g, ''))) return 't-err';
    if (LEVEL_ERR.test(text)) return 't-err';
    if (LEVEL_WARN.test(text)) return 't-warn';
    if (LEVEL_OK.test(text)) return 't-ok';
    return '';
  }

  function renderTerminalLines(lines, lang) {
    var isShell = /^(bash|sh|shell|console|powershell)$/i.test(lang);
    var isCode = /^(python|c|cpp|javascript|js|go|rust|sql|json|yaml|toml|ini)$/i.test(lang);
    var html = [];
    var prevContinues = false;

    lines.forEach(function (raw) {
      var line = raw.replace(/\s+$/, '');
      var trimmed = line.trim();
      var cls = '';
      var body = escapeHtml(line);
      var prompt = '';

      if (!trimmed) {
        cls = 't-out';
        body = '';
      } else if (/^(#|\/\/)/.test(trimmed)) {
        cls = 't-comment';
      } else if (/^\[/.test(trimmed) || /^[A-Z][A-Z0-9 _\-\/().]{3,}\s*:/.test(trimmed)) {
        cls = 't-out ' + levelClass(trimmed);
      } else {
        var m = line.match(INLINE_PROMPT);
        if (m) {
          prompt = '<span class="t-prompt">' + escapeHtml(m[1] + m[2]) + '</span>';
          body = escapeHtml(m[3]);
          cls = 't-cmd';
        } else if (isShell) {
          var isContinuation = prevContinues || /^\s/.test(raw) || /^(\||--|&&)/.test(trimmed);
          if (!isContinuation) {
            prompt = '<span class="t-prompt t-prompt-auto" aria-hidden="true">$ </span>';
          }
          cls = 't-cmd';
        } else if (isCode) {
          cls = 't-code';
        } else {
          cls = 't-out ' + levelClass(trimmed);
        }
      }

      prevContinues = /\\$/.test(trimmed);
      html.push('<span class="t-line ' + cls.trim() + '">' + prompt + body + '</span>');
    });

    return html.join('\n');
  }

  function terminalLabel(lang) {
    var l = (lang || '').toLowerCase();
    if (l === 'text' || l === 'output' || l === 'log' || l === 'plaintext') return 'output';
    return l || 'output';
  }

  function renderTerminal(lines, lang) {
    var label = terminalLabel(lang);
    var winName = label === 'output' ? 'tty0' : label;
    return (
      '<figure class="term" data-lang="' + escapeHtml(label) + '">' +
        '<figcaption class="term-bar">' +
          '<span class="term-tmux-left">' +
            '<span class="term-tmux-session">[0]</span>' +
            '<span class="term-tmux-win">0:' + escapeHtml(winName) + '*</span>' +
          '</span>' +
          '<span class="term-tmux-right">' +
            '<span class="term-tmux-tag">tmux</span>' +
            '<span class="term-title">' + escapeHtml(label) + '</span>' +
          '</span>' +
        '</figcaption>' +
        '<pre class="term-body"><code>' + renderTerminalLines(lines, label) + '</code></pre>' +
      '</figure>'
    );
  }

  /* ---------- メイン ---------- */
  var SERIES_HEADER_RE = /^(?:#\s*)?[『《「“"']?Route\s*0(?:[（(][^）)]+[）)])?[』》」”"']?$/i;
  var EP_HEADER_RE = /^(?:#\s*)?(?:第\s*\d+\s*[話话](?:[（(][^）)]+[）)])?|제\s*\d+\s*화(?:\([^)]+\))?|(?:Episode|Ep\.?|Episodio|Épisode|Episódio)\s*\d+(?:\s*\([^)]+\))?)\s*[：:]/i;
  var SCENE_LABEL_RE = /^(?:Scene|SCENE|場景|场景|장면|Escena|Scène|Cena)\s*(\d+)\s*[：:—–\-]\s*(.+)$/i;
  var DIALOGUE_START_JA_RE = /^[「『]/;
  var DIALOGUE_START_INTL_RE = /^(?:\*{1,2})?(?:[「『"“«]|—(?![—\[『「]))/;

  function parse(rawText, options) {
    var lang = (options && options.lang) ? String(options.lang).toLowerCase() : 'ja';
    var isJa = lang === 'ja';
    var lines = String(rawText).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');

    // 1) 冒頭のヘッダー（『Route 0』 / 第N話・Episode N / ----）を抽出
    var title = '';
    var start = 0;
    for (var h = 0; h < Math.min(lines.length, 20); h++) {
      var ht = lines[h].trim();
      if (!ht) { start = h + 1; continue; }
      if (SERIES_HEADER_RE.test(ht)) { start = h + 1; continue; }
      if (EP_HEADER_RE.test(ht)) { title = ht.replace(/^#\s*/, ''); start = h + 1; continue; }
      if (!isJa && /^#\s+/.test(ht) && !title) { title = ht.replace(/^#\s+/, '').trim(); start = h + 1; continue; }
      if (/^-{3,}$/.test(ht)) { start = h + 1; break; }
      break;
    }
    lines = lines.slice(start);

    // 2a) 標準Markdownのコードフェンス（```bash ... ```）をブロック化
    var consumed = new Array(lines.length);
    var blocksAt = {};
    for (var f = 0; f < lines.length; f++) {
      var fenceOpen = lines[f].trim().match(/^```([A-Za-z0-9_-]*)\s*$/);
      if (!fenceOpen) continue;
      var fenceClose = -1;
      for (var fc = f + 1; fc < lines.length; fc++) {
        if (/^```\s*$/.test(lines[fc].trim())) { fenceClose = fc; break; }
      }
      if (fenceClose === -1) continue;
      var fencedLines = lines.slice(f + 1, fenceClose);
      while (fencedLines.length && isBlank(fencedLines[0])) fencedLines.shift();
      while (fencedLines.length && isBlank(fencedLines[fencedLines.length - 1])) fencedLines.pop();
      for (var fk = f; fk <= fenceClose; fk++) consumed[fk] = true;
      if (fencedLines.length) {
        blocksAt[f] = { lines: fencedLines, lang: (fenceOpen[1] || 'text').toLowerCase() };
      }
      f = fenceClose;
    }

    // 2b) NotebookLMエクスポート形式（日本語版のみ：コード直後の単独言語タグ）をブロック化
    if (isJa) {
      var lastConsumed = -1;
      for (var i = 0; i < lines.length; i++) {
        if (consumed[i]) { lastConsumed = i; continue; }
        if (!LANG_TAG.test(lines[i].trim())) continue;
        var j = i - 1;
        while (j > lastConsumed && !consumed[j] && (isBlank(lines[j]) || isCodeish(lines[j]) || isLostComment(lines[j]))) j--;
        var blockLines = [];
        for (var k = j + 1; k < i; k++) {
          if (isBlank(lines[k])) continue;
          // エクスポートで先頭の # が消えたコメント行は、コメントとして復元
          blockLines.push(isCodeish(lines[k]) ? lines[k] : '# ' + lines[k].trim());
        }
        // 先頭・末尾がコメントだけ、または実コードが無い場合は言語タグではない（例: 文中の変数名 c）
        if (!blockLines.some(function (l) { return !/^#\s/.test(l.trim()) || isCodeish(l.trim().replace(/^#\s/, '')); })) continue;
        if (!blockLines.length) continue;
        for (var k2 = j + 1; k2 <= i; k2++) consumed[k2] = true;
        blocksAt[j + 1] = { lines: blockLines, lang: lines[i].trim().toLowerCase() };
        lastConsumed = i;
      }
    }

    // 3) トークン化
    var tokens = [];
    for (var n = 0; n < lines.length; n++) {
      if (blocksAt[n]) tokens.push({ type: 'block', lines: blocksAt[n].lines, lang: blocksAt[n].lang });
      if (consumed[n]) continue;
      var line = lines[n].replace(/\s+$/, '');
      var t = line.trim();
      if (isBlank(line)) continue;

      var imgMatch = t.match(IMAGE_LINE);
      var mdHeading = !isJa ? t.match(/^##\s+(.+)$/) : null;
      var bracketScene = !isJa ? t.match(/^\[((?:Scene|SCENE|Escena|Scène|Cena)\s*\d+[^\]]*)\]$/) : null;
      var sysJa = t.match(/^――『(.+)』[。、]?$/) || t.match(/^『\s*([^『』]+?)\s*』[。、]?$/);
      var sysIntl = !isJa ? (t.match(/^>\s*(.+)$/) || t.match(/^(?:――|—|--)\s*[\[\『「](.+)[\]』」]\s*$/)) : null;

      if (imgMatch && !/^(javascript|data|vbscript):/i.test(imgMatch[2])) {
        tokens.push({ type: 'image', alt: imgMatch[1].trim(), src: imgMatch[2].trim() });
      } else if (/^-{3,}$/.test(t)) {
        tokens.push({ type: 'divider' });
      } else if (/^(?:[＊*][\s\u3000]*){2,}$/.test(t)) {
        tokens.push({ type: 'scene-break' });
      } else if (/^【[^【】]+】$/.test(t)) {
        tokens.push({ type: 'heading', text: t.slice(1, -1) });
      } else if (mdHeading) {
        tokens.push({ type: 'heading', text: mdHeading[1].trim() });
      } else if (bracketScene) {
        tokens.push({ type: 'heading', text: bracketScene[1].trim() });
      } else if (sysIntl) {
        tokens.push({ type: 'system', text: sysIntl[1].trim() });
      } else if (isJa && sysJa && (/^――/.test(t) || !JP.test(sysJa[1].replace(/[：…]/g, '')))) {
        tokens.push({ type: 'system', text: sysJa[1].trim() });
      } else if (isJa && isCodeish(line)) {
        tokens.push({ type: 'code', text: t });
      } else {
        tokens.push({ type: 'para', raw: line });
      }
    }

    // 4) 日本語版のみ分断コード再結合、多言語版は標準段落処理
    var out = [];
    tokens.forEach(function (tok) {
      var last = out[out.length - 1];
      if (isJa && tok.type === 'code') {
        if (last && last.type === 'para' && !TERMINAL_END.test(last.tail) && tok.text.length <= 120) {
          last.html += '<code>' + escapeHtml(tok.text) + '</code>';
          last.tail = tok.text;
          last.open = true;
          return;
        }
        if (last && last.type === 'console') { last.lines.push(tok.text); return; }
        out.push({ type: 'console', lines: [tok.text] });
        return;
      }
      if (tok.type === 'para') {
        var trimmedPara = tok.raw.replace(/^[\s\u3000]+/, '');
        if (isJa) {
          var continuesPrev = last && last.type === 'para' && !NEW_PARA_START.test(tok.raw) &&
            (last.open || /^[。、，）)]/.test(trimmedPara) || !TERMINAL_END.test(last.tail));
          if (continuesPrev) {
            var isTerm = !last.open && /^[A-Za-z0-9]/.test(trimmedPara) && trimmedPara.length <= 48 && !/[。」』！？]$/.test(trimmedPara);
            last.html += isTerm ? '<code>' + escapeHtml(trimmedPara) + '</code>' : formatInline(trimmedPara);
            last.tail = trimmedPara;
            last.open = isTerm;
            return;
          }
        }
        out.push({
          type: 'para',
          html: formatInline(tok.raw),
          tail: tok.raw.trim(),
          open: false,
          isDialogue: (isJa ? DIALOGUE_START_JA_RE : DIALOGUE_START_INTL_RE).test(trimmedPara)
        });
        return;
      }
      out.push(tok);
    });

    // 5) HTML化
    var sceneCount = 0;
    var html = out.map(function (b) {
      switch (b.type) {
        case 'para':
          return '<p' + (b.isDialogue ? ' class="is-dialogue"' : '') + '>' + b.html + '</p>';
        case 'heading': {
          var m = b.text.match(SCENE_LABEL_RE);
          if (m) {
            sceneCount++;
            var num = ('0' + m[1]).slice(-2);
            return '<h2 class="scene-heading" id="scene-' + m[1] + '"><span class="scene-no">SCENE ' + num + '</span><span class="scene-title">' + formatInline(m[2]) + '</span></h2>';
          }
          return '<h2 class="scene-heading"><span class="scene-title">' + formatInline(b.text) + '</span></h2>';
        }
        case 'divider':
          return '<hr class="novel-divider">';
        case 'scene-break':
          return '<p class="novel-scene-break" aria-hidden="true">＊　　＊　　＊</p>';
        case 'system':
          return '<div class="sys-line" role="note"><span class="sys-mark" aria-hidden="true">&gt;</span><span class="sys-text">' + formatInline(b.text) + '</span></div>';
        case 'block':
          return renderTerminal(b.lines, b.lang);
        case 'console':
          return renderTerminal(b.lines, 'text');
        case 'image':
          return '<figure class="scene-illus"><img src="' + escapeHtml(b.src) + '" alt="' + escapeHtml(b.alt) + '" loading="lazy"></figure>';
        default:
          return '';
      }
    }).join('\n');

    return { title: title, html: html, sceneCount: sceneCount, blocks: out };
  }

  var api = { parse: parse, escapeHtml: escapeHtml };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Route0NovelParser = api;
})(typeof window !== 'undefined' ? window : this);
