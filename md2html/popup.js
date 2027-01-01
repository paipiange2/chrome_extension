/**
 * Markdown 转微信公众号排版引擎
 */

// 主题配置
const THEMES = {
  green: {
    primary: '#07c160',
    sub: '#e8f8f0',
    border: '#b8eed1',
    codeColor: '#07c160',
    quoteBg: '#f6faf7',
    tagBg: '#e8f8f0'
  },
  blue: {
    primary: '#1e80ff',
    sub: '#e8f3ff',
    border: '#bcdcff',
    codeColor: '#1e80ff',
    quoteBg: '#f4f8fc',
    tagBg: '#e8f3ff'
  },
  purple: {
    primary: '#722ed1',
    sub: '#f9f0ff',
    border: '#d3adf7',
    codeColor: '#722ed1',
    quoteBg: '#faf6fd',
    tagBg: '#f9f0ff'
  },
  orange: {
    primary: '#fa8c16',
    sub: '#fff7e6',
    border: '#ffd591',
    codeColor: '#fa8c16',
    quoteBg: '#fdf9f4',
    tagBg: '#fff7e6'
  },
  dark: {
    primary: '#262626',
    sub: '#f0f0f0',
    border: '#d9d9d9',
    codeColor: '#595959',
    quoteBg: '#f7f7f7',
    tagBg: '#f0f0f0'
  }
};

/**
 * 转义基础 HTML 实体
 */
function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * 行内样式解析（粗体、斜体、删除线、行内代码、图片、链接）
 */
function parseInline(text, theme, fontSize) {
  // 行内代码 `code`
  text = text.replace(/`([^`]+)`/g, (match, code) => {
    return `<code style="font-size: 0.88em; font-family: Consolas, Monaco, monospace; background-color: ${theme.tagBg}; color: ${theme.primary}; padding: 2px 5px; border-radius: 3px; margin: 0 2px;">${escapeHtml(code)}</code>`;
  });

  // 图片 ![alt](url)
  text = text.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (match, alt, url) => {
    return `<span style="display: block; text-align: center; margin: 16px 0;"><img src="${escapeHtml(url)}" alt="${escapeHtml(alt)}" style="display: block; max-width: 100%; height: auto; margin: 0 auto; border-radius: 6px; box-shadow: 0 2px 10px rgba(0, 0, 0, 0.08);" />${alt ? `<span style="display: block; font-size: 12px; color: #888888; margin-top: 6px;">${escapeHtml(alt)}</span>` : ''}</span>`;
  });

  // 链接 [text](url) -> 转换为带有强调与链接角标样式的文本（微信中外部链接通常不支持跳转）
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (match, linkText, url) => {
    return `<span style="color: ${theme.primary}; border-bottom: 1px dashed ${theme.primary}; word-break: break-all;">${linkText}</span><span style="font-size: 11px; color: #999; margin-left: 2px;">🔗</span>`;
  });

  // 粗体 **bold** 或 __bold__
  text = text.replace(/(\*\*|__)(.*?)\1/g, (match, p1, content) => {
    return `<strong style="font-weight: 600; color: #111;">${content}</strong>`;
  });

  // 斜体 *italic* 或 _italic_
  text = text.replace(/(\*|_)(.*?)\1/g, (match, p1, content) => {
    return `<em style="font-style: italic;">${content}</em>`;
  });

  // 删除线 ~~del~~
  text = text.replace(/~~(.*?)~~/g, (match, content) => {
    return `<del style="text-decoration: line-through; color: #999;">${content}</del>`;
  });

  return text;
}

/**
 * 将 Markdown 转换为微信公众号兼容的带内联样式的 HTML
 */
function mdToWechatHtml(markdown, options = {}) {
  const themeKey = options.theme || 'green';
  const fontSize = options.fontSize || '15px';
  const theme = THEMES[themeKey] || THEMES.green;

  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const htmlParts = [];

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    // 1. 空行
    if (!trimmed) {
      i++;
      continue;
    }

    // 2. 多行代码块 ```lang
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // 跳过结束的 ```

      const codeContent = escapeHtml(codeLines.join('\n'));
      htmlParts.push(
        `<section style="margin: 16px 0; background-color: #282c34; border-radius: 6px; padding: 12px 14px; overflow-x: auto; -webkit-overflow-scrolling: touch; box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08);">` +
          `${lang ? `<div style="font-size: 11px; color: #7f848e; margin-bottom: 6px; font-family: Consolas, Monaco, monospace; text-transform: uppercase;">${escapeHtml(lang)}</div>` : ''}` +
          `<pre style="margin: 0; padding: 0; font-family: Consolas, Monaco, 'Courier New', Courier, monospace; font-size: 13px; line-height: 1.6; color: #abb2bf; white-space: pre; overflow-x: auto;"><code>${codeContent}</code></pre>` +
        `</section>`
      );
      continue;
    }

    // 3. 表格检测 (| a | b |)
    if (trimmed.startsWith('|') && trimmed.endsWith('|') && i + 1 < lines.length && lines[i + 1].includes('---')) {
      const tableLines = [];
      while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
        tableLines.push(lines[i].trim());
        i++;
      }

      if (tableLines.length >= 2) {
        const headerCells = tableLines[0].slice(1, -1).split('|').map(s => s.trim());
        // 第二行是分隔行如 |---|:---:|---:|
        const rows = tableLines.slice(2);

        let tableHtml = `<section style="margin: 16px 0; overflow-x: auto;"><table style="width: 100%; border-collapse: collapse; font-size: 13px; text-align: left; border: 1px solid #ebebeb;">`;
        tableHtml += `<thead style="background-color: ${theme.sub};"><tr>`;
        headerCells.forEach(cell => {
          tableHtml += `<th style="padding: 9px 12px; border: 1px solid #e0e0e0; color: ${theme.primary}; font-weight: 600;">${parseInline(cell, theme, fontSize)}</th>`;
        });
        tableHtml += `</tr></thead><tbody>`;

        rows.forEach((r, idx) => {
          const cells = r.slice(1, -1).split('|').map(s => s.trim());
          const bg = idx % 2 === 1 ? 'background-color: #fafafa;' : '';
          tableHtml += `<tr style="${bg}">`;
          cells.forEach(cell => {
            tableHtml += `<td style="padding: 8px 12px; border: 1px solid #e0e0e0; color: #353535;">${parseInline(cell, theme, fontSize)}</td>`;
          });
          tableHtml += `</tr>`;
        });

        tableHtml += `</tbody></table></section>`;
        htmlParts.push(tableHtml);
        continue;
      }
    }

    // 4. 分割线 (--- / ***)
    if (/^(\-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      htmlParts.push(
        `<hr style="border: none; height: 1px; background-color: #e5e6eb; margin: 24px 0;" />`
      );
      i++;
      continue;
    }

    // 5. 标题 (H1 ~ H6)
    const headerMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (headerMatch) {
      const level = headerMatch[1].length;
      const titleText = parseInline(headerMatch[2], theme, fontSize);

      if (level === 1) {
        // H1 微信大标题样式（居中大字，下方加装饰线）
        htmlParts.push(
          `<section style="margin: 28px 0 18px; text-align: center;">` +
            `<h1 style="display: inline-block; font-size: 20px; font-weight: 700; color: #222222; margin: 0; padding: 0 8px 6px; border-bottom: 3px solid ${theme.primary}; line-height: 1.4;">${titleText}</h1>` +
          `</section>`
        );
      } else if (level === 2) {
        // H2 微信公众号经典排版（左侧主题色粗线 + 背景徽标）
        htmlParts.push(
          `<section style="margin: 22px 0 12px;">` +
            `<h2 style="margin: 0; font-size: 16px; font-weight: 700; color: ${theme.primary}; border-left: 4px solid ${theme.primary}; padding-left: 10px; line-height: 1.4;">${titleText}</h2>` +
          `</section>`
        );
      } else if (level === 3) {
        // H3 标段主题色小标题
        htmlParts.push(
          `<section style="margin: 18px 0 10px;">` +
            `<h3 style="margin: 0; font-size: 15px; font-weight: 600; color: ${theme.primary}; line-height: 1.4;">● ${titleText}</h3>` +
          `</section>`
        );
      } else {
        htmlParts.push(
          `<section style="margin: 14px 0 8px;">` +
            `<h4 style="margin: 0; font-size: 14px; font-weight: 600; color: #333333; line-height: 1.4;">${titleText}</h4>` +
          `</section>`
        );
      }
      i++;
      continue;
    }

    // 6. 引用块 (> line)
    if (trimmed.startsWith('>')) {
      const quoteLines = [];
      while (i < lines.length && (lines[i].trim().startsWith('>') || (lines[i].trim() && quoteLines.length > 0 && !lines[i].trim().startsWith('#')))) {
        if (lines[i].trim().startsWith('>')) {
          quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        } else if (!lines[i].trim()) {
          break;
        } else {
          quoteLines.push(lines[i].trim());
        }
        i++;
      }

      const quoteContent = quoteLines.map(line => parseInline(line, theme, fontSize)).join('<br />');
      htmlParts.push(
        `<blockquote style="margin: 14px 0; padding: 12px 14px; background-color: ${theme.quoteBg}; border-left: 4px solid ${theme.primary}; color: #555555; font-size: 14px; line-height: 1.65; border-radius: 0 4px 4px 0;">${quoteContent}</blockquote>`
      );
      continue;
    }

    // 7. 无序列表 (- or * or +)
    if (/^[-*+]\s+/.test(trimmed)) {
      const listItems = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        listItems.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
        i++;
      }

      let ulHtml = `<ul style="margin: 10px 0; padding-left: 20px; list-style-type: disc;">`;
      listItems.forEach(item => {
        ulHtml += `<li style="margin: 4px 0; font-size: ${fontSize}; line-height: 1.7; color: #353535;">${parseInline(item, theme, fontSize)}</li>`;
      });
      ulHtml += `</ul>`;
      htmlParts.push(ulHtml);
      continue;
    }

    // 8. 有序列表 (1. 2.)
    if (/^\d+\.\s+/.test(trimmed)) {
      const listItems = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        listItems.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }

      let olHtml = `<ol style="margin: 10px 0; padding-left: 22px; list-style-type: decimal;">`;
      listItems.forEach(item => {
        olHtml += `<li style="margin: 4px 0; font-size: ${fontSize}; line-height: 1.7; color: #353535;">${parseInline(item, theme, fontSize)}</li>`;
      });
      olHtml += `</ol>`;
      htmlParts.push(olHtml);
      continue;
    }

    // 9. 普通段落
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('>') &&
      !lines[i].trim().startsWith('|') &&
      !/^[-*+]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !/^(\-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }

    if (paraLines.length > 0) {
      const paraText = parseInline(paraLines.join('<br />'), theme, fontSize);
      htmlParts.push(
        `<p style="margin: 10px 0; font-size: ${fontSize}; line-height: 1.75; color: #353535; text-align: justify; letter-spacing: 0.5px;">${paraText}</p>`
      );
    }
  }

  // 包裹在最外层 section 容器中
  return (
    `<section style="font-family: -apple-system-font, BlinkMacSystemFont, 'Helvetica Neue', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei UI', 'Microsoft YaHei', Arial, sans-serif; font-size: ${fontSize}; line-height: 1.75; color: #353535; text-align: justify; word-break: break-word; letter-spacing: 0.5px;">` +
      htmlParts.join('\n') +
    `</section>`
  );
}

// 示例 Markdown 文本
const SAMPLE_MARKDOWN = `# 微信公众号排版助手使用指南

将 Markdown 快速转为微信公众号原生支持的精美样式，复制即粘贴！

## 为什么选择本插件？

微信公众号后台不支持外部样式表，直接粘贴普通 Markdown 或网页内容容易导致样式丢失或乱码。本助手将每个标签直接编译为**原生行内样式（inline style）**，确保粘贴即所得。

> 提示：在微信公众号后台按 Ctrl+V 粘贴即可完美呈现排版效果，无需二次手动调整。

## 常用特性支持

### 1. 代码展示
支持常用语言的高亮样式包裹：
\`\`\`javascript
function wechatCopy(text) {
  console.log("准备复制到微信公众号编辑器...");
  return true;
}
\`\`\`

也可以使用行内代码 \`const status = 'success'\`。

### 2. 表格展示
表格会自动生成公众号支持的整齐边框与表头颜色：

| 功能特性 | 原生编辑器 | 本排版助手 |
| --- | --- | --- |
| 标题胶囊样式 | 需手动修改 | 自动应用 |
| 代码高亮容器 | 无 | 自动内联暗色背景 |
| 样式复制保真 | 容易错位 | 100% 保持一致 |

### 3. 图文与列表排版
- 支持经典绿、科技蓝、雅致紫、活力橙等多种主色调
- 支持调节 14px / 15px / 16px 等正文字号
- 自动适配段落间距与文字字间距

---
欢迎使用，开启优雅高效的微信文章写作体验！`;

// DOM 交互与初始化
if (typeof document !== 'undefined') {
  const markdownInput = document.getElementById('markdownInput');
  const previewArea = document.getElementById('previewArea');
  const themeSelect = document.getElementById('themeSelect');
  const fontSizeSelect = document.getElementById('fontSizeSelect');
  const btnSample = document.getElementById('btnSample');
  const btnClear = document.getElementById('btnClear');
  const btnCopy = document.getElementById('btnCopy');
  const charCount = document.getElementById('charCount');
  const toast = document.getElementById('toast');

  let toastTimer = null;

  function showToast(msg) {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('show');
    }, 2200);
  }

  function updatePreview() {
    const md = markdownInput.value;
    const theme = themeSelect.value;
    const fontSize = fontSizeSelect.value;

    const html = mdToWechatHtml(md, { theme, fontSize });
    previewArea.innerHTML = html;

    // 字数统计
    const count = md.replace(/\s+/g, '').length;
    charCount.textContent = `${count} 字`;

    // 存储草稿
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({
          'md2wechat_draft': md,
          'md2wechat_theme': theme,
          'md2wechat_fontSize': fontSize
        });
      } else {
        localStorage.setItem('md2wechat_draft', md);
        localStorage.setItem('md2wechat_theme', theme);
        localStorage.setItem('md2wechat_fontSize', fontSize);
      }
    } catch (e) {
      // 忽略本地存储异常
    }
  }

  // 复制富文本至剪贴板
  async function copyToClipboard(htmlContent, plainText) {
    // 方案 1: ClipboardItem 写 text/html（最推荐，现代浏览器及 Chrome 插件标准）
    if (navigator.clipboard && window.ClipboardItem) {
      try {
        const blobHtml = new Blob([htmlContent], { type: 'text/html' });
        const blobText = new Blob([plainText], { type: 'text/plain' });
        const item = new ClipboardItem({
          'text/html': blobHtml,
          'text/plain': blobText
        });
        await navigator.clipboard.write([item]);
        return true;
      } catch (err) {
        console.warn('ClipboardItem 写入失败，尝试降级复制模式:', err);
      }
    }

    // 方案 2: 降级到 document.execCommand('copy')
    try {
      const container = document.createElement('div');
      container.innerHTML = htmlContent;
      container.style.position = 'fixed';
      container.style.left = '-9999px';
      container.style.top = '-9999px';
      document.body.appendChild(container);

      const range = document.createRange();
      range.selectNodeContents(container);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);

      const ok = document.execCommand('copy');
      selection.removeAllRanges();
      document.body.removeChild(container);
      return ok;
    } catch (err) {
      console.error('降级复制也失败:', err);
      return false;
    }
  }

  // 事件监听
  markdownInput.addEventListener('input', updatePreview);
  themeSelect.addEventListener('change', updatePreview);
  fontSizeSelect.addEventListener('change', updatePreview);

  btnSample.addEventListener('click', () => {
    markdownInput.value = SAMPLE_MARKDOWN;
    updatePreview();
    showToast('已载入示例');
  });

  btnClear.addEventListener('click', () => {
    markdownInput.value = '';
    updatePreview();
    markdownInput.focus();
  });

  btnCopy.addEventListener('click', async () => {
    const md = markdownInput.value;
    if (!md.trim()) {
      showToast('内容为空，请先输入 Markdown');
      return;
    }

    const theme = themeSelect.value;
    const fontSize = fontSizeSelect.value;
    const html = mdToWechatHtml(md, { theme, fontSize });

    btnCopy.disabled = true;
    const success = await copyToClipboard(html, md);
    btnCopy.disabled = false;

    if (success) {
      showToast('复制成功！请在微信公众号直接 Ctrl+V 粘贴');
    } else {
      showToast('复制失败，请检查浏览器剪贴板权限');
    }
  });

  // 初始化加载草稿
  function init() {
    function applySaved(draft, theme, fontSize) {
      if (theme && THEMES[theme]) {
        themeSelect.value = theme;
      }
      if (fontSize) {
        fontSizeSelect.value = fontSize;
      }
      markdownInput.value = draft || SAMPLE_MARKDOWN;
      updatePreview();
    }

    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(['md2wechat_draft', 'md2wechat_theme', 'md2wechat_fontSize'], (res) => {
        applySaved(res.md2wechat_draft, res.md2wechat_theme, res.md2wechat_fontSize);
      });
    } else {
      applySaved(
        localStorage.getItem('md2wechat_draft'),
        localStorage.getItem('md2wechat_theme'),
        localStorage.getItem('md2wechat_fontSize')
      );
    }
  }

  init();
}

// 供 Node 环境运行单测导出
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    escapeHtml,
    parseInline,
    mdToWechatHtml,
    THEMES,
    SAMPLE_MARKDOWN
  };
}
