/**
 * PanLinkSniffer - Extractor Module
 * Supports Quark, Baidu, Alibaba Cloud, Xunlei, Tianyi 189, Mobile 139, 115, Lanzou, UC, Weiyun
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PanExtractor = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Platforms configuration
  const PLATFORMS = {
    quark: {
      id: 'quark',
      name: '夸克网盘',
      color: '#0284c7',
      bgColor: '#e0f2fe',
      textColor: '#0369a1',
      matchRegex: /(?:https?:\/\/)?(?:pan|drive)\.quark\.cn\/s\/([a-zA-Z0-9]+)/i,
      fullRegex: /(?:https?:\/\/)?(?:pan|drive)\.quark\.cn\/s\/[a-zA-Z0-9]+(?:\?[^\s"'<>]*)?/gi,
      formatUrl: (url, code) => {
        let clean = ensureHttps(url);
        if (code && !clean.includes('pwd=')) {
          clean += (clean.includes('?') ? '&' : '?') + 'pwd=' + encodeURIComponent(code);
        }
        return clean;
      }
    },
    baidu: {
      id: 'baidu',
      name: '百度网盘',
      color: '#2563eb',
      bgColor: '#dbeafe',
      textColor: '#1d4ed8',
      matchRegex: /(?:https?:\/\/)?(?:pan|yun)\.baidu\.com\/(?:s\/([a-zA-Z0-9_-]+)|share\/init\?surl=([a-zA-Z0-9_-]+))/i,
      fullRegex: /(?:https?:\/\/)?(?:pan|yun)\.baidu\.com\/(?:s\/[a-zA-Z0-9_-]+|share\/init\?surl=[a-zA-Z0-9_-]+)(?:\?[^\s"'<>]*)?/gi,
      formatUrl: (url, code) => {
        let clean = ensureHttps(url);
        if (code && !clean.includes('pwd=')) {
          clean += (clean.includes('?') ? '&' : '?') + 'pwd=' + encodeURIComponent(code);
        }
        return clean;
      }
    },
    aliyun: {
      id: 'aliyun',
      name: '阿里云盘',
      color: '#f97316',
      bgColor: '#ffedd5',
      textColor: '#c2410c',
      matchRegex: /(?:https?:\/\/)?(?:www\.)?(?:alipan|aliyundrive)\.com\/s\/([a-zA-Z0-9]+)(?:\/folder\/([a-zA-Z0-9]+))?/i,
      fullRegex: /(?:https?:\/\/)?(?:www\.)?(?:alipan|aliyundrive)\.com\/s\/[a-zA-Z0-9]+(?:\/folder\/[a-zA-Z0-9]+)?(?:\?[^\s"'<>]*)?/gi,
      formatUrl: (url, code) => {
        let clean = ensureHttps(url);
        if (code && !clean.includes('pwd=')) {
          clean += (clean.includes('?') ? '&' : '?') + 'pwd=' + encodeURIComponent(code);
        }
        return clean;
      }
    },
    xunlei: {
      id: 'xunlei',
      name: '迅雷云盘',
      color: '#0284c7',
      bgColor: '#e0f2fe',
      textColor: '#0284c7',
      matchRegex: /(?:https?:\/\/)?pan\.xunlei\.com\/s\/([a-zA-Z0-9_-]+)/i,
      fullRegex: /(?:https?:\/\/)?pan\.xunlei\.com\/s\/[a-zA-Z0-9_-]+(?:\?[^\s"'<>]*)?/gi,
      formatUrl: (url, code) => {
        let clean = ensureHttps(url);
        if (code && !clean.includes('pwd=')) {
          clean += (clean.includes('?') ? '&' : '?') + 'pwd=' + encodeURIComponent(code);
        }
        return clean;
      }
    },
    tianyi: {
      id: 'tianyi',
      name: '天翼云盘',
      color: '#ea580c',
      bgColor: '#ffedd5',
      textColor: '#c2410c',
      matchRegex: /(?:https?:\/\/)?cloud\.189\.cn\/(?:t\/([a-zA-Z0-9]+)|web\/share\?code=([a-zA-Z0-9]+)|u\/([a-zA-Z0-9]+))/i,
      fullRegex: /(?:https?:\/\/)?cloud\.189\.cn\/(?:t\/[a-zA-Z0-9]+|web\/share\?code=[a-zA-Z0-9]+|u\/[a-zA-Z0-9]+)(?:\?[^\s"'<>]*)?/gi,
      formatUrl: (url, code) => {
        let clean = ensureHttps(url);
        if (code && !clean.includes('code=')) {
          clean += (clean.includes('?') ? '&' : '?') + 'code=' + encodeURIComponent(code);
        }
        return clean;
      }
    },
    caiyun: {
      id: 'caiyun',
      name: '移动云盘',
      color: '#16a34a',
      bgColor: '#dcfce7',
      textColor: '#15803d',
      matchRegex: /(?:https?:\/\/)?(?:caiyun|yun)\.139\.com\/(?:w\/#\/detail\/([a-zA-Z0-9]+)|([a-zA-Z0-9/_-]+))/i,
      fullRegex: /(?:https?:\/\/)?(?:caiyun|yun)\.139\.com\/(?:w\/#\/detail\/[a-zA-Z0-9]+|[a-zA-Z0-9/_-]+)(?:\?[^\s"'<>]*)?/gi,
      formatUrl: (url, code) => ensureHttps(url)
    },
    115: {
      id: '115',
      name: '115网盘',
      color: '#0891b2',
      bgColor: '#cffafe',
      textColor: '#0e7490',
      matchRegex: /(?:https?:\/\/)?(?:115|anxia)\.com\/s\/([a-zA-Z0-9]+)/i,
      fullRegex: /(?:https?:\/\/)?(?:115|anxia)\.com\/s\/[a-zA-Z0-9]+(?:\?[^\s"'<>]*)?/gi,
      formatUrl: (url, code) => {
        let clean = ensureHttps(url);
        if (code && !clean.includes('password=')) {
          clean += (clean.includes('?') ? '&' : '?') + 'password=' + encodeURIComponent(code);
        }
        return clean;
      }
    },
    lanzou: {
      id: 'lanzou',
      name: '蓝奏云',
      color: '#7c3aed',
      bgColor: '#ede9fe',
      textColor: '#6d28d9',
      matchRegex: /(?:https?:\/\/)?(?:[a-zA-Z0-9-]+\.)?lanzou[a-z]?\.(?:com|net|org|xyz|vip|cc)\/([a-zA-Z0-9_-]+)/i,
      fullRegex: /(?:https?:\/\/)?(?:[a-zA-Z0-9-]+\.)?lanzou[a-z]?\.(?:com|net|org|xyz|vip|cc)\/[a-zA-Z0-9_-]+(?:\?[^\s"'<>]*)?/gi,
      formatUrl: (url, code) => {
        let clean = ensureHttps(url);
        if (code && !clean.includes('pwd=')) {
          clean += (clean.includes('?') ? '&' : '?') + 'pwd=' + encodeURIComponent(code);
        }
        return clean;
      }
    },
    uc: {
      id: 'uc',
      name: 'UC网盘',
      color: '#ca8a04',
      bgColor: '#fef9c3',
      textColor: '#854d0e',
      matchRegex: /(?:https?:\/\/)?drive\.uc\.cn\/s\/([a-zA-Z0-9]+)/i,
      fullRegex: /(?:https?:\/\/)?drive\.uc\.cn\/s\/[a-zA-Z0-9]+(?:\?[^\s"'<>]*)?/gi,
      formatUrl: (url, code) => ensureHttps(url)
    },
    weiyun: {
      id: 'weiyun',
      name: '腾讯微云',
      color: '#0284c7',
      bgColor: '#e0f2fe',
      textColor: '#0369a1',
      matchRegex: /(?:https?:\/\/)?share\.weiyun\.com\/([a-zA-Z0-9]+)/i,
      fullRegex: /(?:https?:\/\/)?share\.weiyun\.com\/[a-zA-Z0-9]+(?:\?[^\s"'<>]*)?/gi,
      formatUrl: (url, code) => {
        let clean = ensureHttps(url);
        if (code && !clean.includes('pwd=')) {
          clean += (clean.includes('?') ? '&' : '?') + 'pwd=' + encodeURIComponent(code);
        }
        return clean;
      }
    }
  };

  /**
   * Ensure URL starts with https://
   */
  function ensureHttps(url) {
    if (!url) return '';
    let trimmed = url.trim();
    if (!/^https?:\/\//i.test(trimmed)) {
      trimmed = 'https://' + trimmed;
    }
    return trimmed;
  }

  /**
   * Strip trailing punctuation from extracted URL string
   */
  function cleanTrailingPunctuation(str) {
    if (!str) return '';
    // Characters that commonly stick to the end of a URL in Chinese / English text
    return str.replace(/[，。！？；：、“”‘’"'）\)】\]》〉\s,;!?]+$/u, '');
  }

  /**
   * Unwrap redirect URLs (Zhihu, CSDN, Juejin, QQ, Tieba, etc.)
   */
  function unwrapRedirectUrl(rawUrl) {
    if (!rawUrl) return '';
    let current = rawUrl.trim();

    // Check if current is already a direct netdisk URL
    for (const key of Object.keys(PLATFORMS)) {
      if (PLATFORMS[key].matchRegex.test(current)) {
        return cleanTrailingPunctuation(current);
      }
    }

    try {
      const parsed = new URL(ensureHttps(current));
      const redirectParams = ['target', 'url', 'u', 'dest', 'link', 'to', 'goto', 'redirect', 'redirect_url', 'pfurl'];

      for (const param of redirectParams) {
        const val = parsed.searchParams.get(param);
        if (val) {
          try {
            let decoded = decodeURIComponent(val);
            if (decoded.includes('%')) {
              try { decoded = decodeURIComponent(decoded); } catch (e) {}
            }
            for (const key of Object.keys(PLATFORMS)) {
              if (PLATFORMS[key].matchRegex.test(decoded)) {
                return cleanTrailingPunctuation(decoded);
              }
            }
          } catch (e) {}
        }
      }
    } catch (e) {}

    // Fallback regex search inside rawUrl
    for (const key of Object.keys(PLATFORMS)) {
      const match = rawUrl.match(PLATFORMS[key].fullRegex);
      if (match && match.length > 0) {
        let decoded = decodeURIComponent(match[0]);
        return cleanTrailingPunctuation(decoded);
      }
    }

    return cleanTrailingPunctuation(current);
  }

  /**
   * Identify which platform a URL belongs to
   */
  function identifyPlatform(url) {
    for (const key of Object.keys(PLATFORMS)) {
      if (PLATFORMS[key].matchRegex.test(url)) {
        return PLATFORMS[key];
      }
    }
    return null;
  }

  /**
   * Extract code from URL query params or surrounding text
   * Prioritize text immediately following the link, then text immediately before the link
   */
  function findExtractionCode(url, contextText = '', textAfter = '', textBefore = '') {
    // 1. Check URL query string first
    try {
      const parsed = new URL(ensureHttps(url));
      const urlCode = parsed.searchParams.get('pwd') || parsed.searchParams.get('code') || parsed.searchParams.get('password');
      if (urlCode && /^[a-zA-Z0-9]{2,8}$/.test(urlCode)) {
        return urlCode;
      }
    } catch (e) {}

    const codePatterns = [
      /(?:提取[码碼]|访问[码碼]|密[码碼]|口令|pwd|code)[：:\s]*([a-zA-Z0-9]{4,6})(?![a-zA-Z0-9])/i,
      /(?:提取[码碼]|访问[码碼]|密[码碼]|口令|pwd|code)[：:\s]*([a-zA-Z0-9]{2,8})/i,
      /(?:提取|密[码碼])[：:\s]*([a-zA-Z0-9]{4})(?![a-zA-Z0-9])/i,
      /【(?:提取[码碼]|密[码碼])[：:\s]*([a-zA-Z0-9]{2,8})】/i,
      /(?:pwd=)([a-zA-Z0-9]{2,8})/i
    ];

    function searchPattern(text) {
      if (!text) return '';
      for (const regex of codePatterns) {
        const match = text.match(regex);
        if (match && match[1]) {
          const candidate = match[1].trim();
          const invalidWords = ['http', 'https', 'html', 'null', 'link', 'none', 'down', 'www', 'share'];
          if (!invalidWords.includes(candidate.toLowerCase())) {
            return candidate;
          }
        }
      }
      return '';
    }

    // Check text immediately following the link first (most common format)
    if (textAfter) {
      const afterCode = searchPattern(textAfter);
      if (afterCode) return afterCode;
    }

    // Check text immediately before the link
    if (textBefore) {
      const beforeCode = searchPattern(textBefore);
      if (beforeCode) return beforeCode;
    }

    // Fallback to full context slice
    if (contextText) {
      const ctxCode = searchPattern(contextText);
      if (ctxCode) return ctxCode;
    }

    return '';
  }

  /**
   * Extract clean title or context description
   */
  function cleanTitle(rawTitle, fallback = '') {
    if (!rawTitle) return fallback;
    let title = rawTitle.replace(/\s+/g, ' ').trim();

    // Remove leading bullet numbers: e.g. "1.", "1、", "[1]"
    title = title.replace(/^[\d+、.·\-—\[\]【】()]+\s*/, '');

    // Remove generic download texts
    const generic = /^(点击下载|网盘下载|立即下载|下载地址|下载链接|网盘链接|下载|链接|百度网盘|夸克网盘|阿里云盘|资源链接)$/i;
    if (generic.test(title)) {
      return fallback;
    }

    if (title.length > 80) {
      title = title.substring(0, 80) + '...';
    }

    return title || fallback;
  }

  /**
   * Extract links from arbitrary raw text
   */
  function extractFromText(text, sourceTitle = '') {
    if (!text || typeof text !== 'string') return [];
    const results = [];
    const seen = new Set();

    for (const key of Object.keys(PLATFORMS)) {
      const platform = PLATFORMS[key];
      const matches = text.matchAll(platform.fullRegex);

      for (const match of matches) {
        const rawMatch = match[0];
        const matchIndex = match.index;
        const cleanUrl = cleanTrailingPunctuation(ensureHttps(rawMatch));

        // Canonical deduplication key (scheme + host + pathname)
        let canonKey = cleanUrl;
        try {
          const u = new URL(cleanUrl);
          canonKey = (u.host + u.pathname).toLowerCase();
        } catch (e) {}

        if (seen.has(canonKey)) continue;

        // Context slice around the match
        const start = Math.max(0, matchIndex - 60);
        const matchEnd = matchIndex + rawMatch.length;
        const end = Math.min(text.length, matchEnd + 60);
        const textBefore = text.substring(start, matchIndex);
        const textAfter = text.substring(matchEnd, end);
        const contextSlice = text.substring(start, end);

        // Preceding text for title extraction
        const preceding = text.substring(Math.max(0, matchIndex - 120), matchIndex).trim();
        let titleCandidate = '';
        const lines = preceding.split(/[\r\n]+/);
        const lastLine = lines[lines.length - 1] || '';
        if (lastLine.length > 2) {
          titleCandidate = lastLine;
        }

        const code = findExtractionCode(cleanUrl, contextSlice, textAfter, textBefore);
        const platformObj = PLATFORMS[key];

        seen.add(canonKey);
        results.push({
          url: cleanUrl,
          canonicalKey: canonKey,
          platform: platformObj.id,
          platformName: platformObj.name,
          platformColor: platformObj.color,
          platformBgColor: platformObj.bgColor,
          platformTextColor: platformObj.textColor,
          code: code,
          title: cleanTitle(titleCandidate, sourceTitle || platformObj.name + ' 分享链接'),
          directUrl: platformObj.formatUrl(cleanUrl, code),
          context: contextSlice.trim()
        });
      }
    }

    return results;
  }

  /**
   * Extract links from DOM Document or Element
   */
  function extractFromDOM(rootDoc = (typeof document !== 'undefined' ? document : null)) {
    if (!rootDoc) return [];
    const results = [];
    const seen = new Map(); // canonKey -> item

    const pageTitle = (rootDoc.title || '').trim();

    // Helper to add or merge item
    function recordItem(item) {
      if (!item || !item.url) return;
      const key = item.canonicalKey;
      if (!seen.has(key)) {
        seen.set(key, item);
      } else {
        const existing = seen.get(key);
        // Merge code if missing
        if (!existing.code && item.code) {
          existing.code = item.code;
          const plat = PLATFORMS[existing.platform];
          if (plat) {
            existing.directUrl = plat.formatUrl(existing.url, existing.code);
          }
        }
        // Merge title if existing has only fallback
        if (item.title && (!existing.title || existing.title.endsWith('分享链接'))) {
          existing.title = item.title;
        }
      }
    }

    // 1. Scan <a> elements
    const anchors = rootDoc.querySelectorAll ? rootDoc.querySelectorAll('a[href]') : [];
    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      const href = a.getAttribute('href') || '';
      if (!href || href.startsWith('javascript:') || href.startsWith('#')) continue;

      const unwrapped = unwrapRedirectUrl(href);
      const plat = identifyPlatform(unwrapped);
      if (!plat) continue;

      const cleanUrl = cleanTrailingPunctuation(ensureHttps(unwrapped));
      let canonKey = cleanUrl;
      try {
        const u = new URL(cleanUrl);
        canonKey = (u.host + u.pathname).toLowerCase();
      } catch (e) {}

      // Get surrounding text for extraction code
      let context = '';
      let textAfter = '';
      let textBefore = '';

      // Check next sibling node / element for text (e.g. <a>...</a> 提取码: xxxx)
      if (a.nextSibling && a.nextSibling.textContent) {
        textAfter = a.nextSibling.textContent.substring(0, 60);
      } else if (a.nextElementSibling && a.nextElementSibling.textContent) {
        textAfter = a.nextElementSibling.textContent.substring(0, 60);
      }

      if (a.previousSibling && a.previousSibling.textContent) {
        const prevText = a.previousSibling.textContent;
        textBefore = prevText.substring(Math.max(0, prevText.length - 60));
      }

      let parent = a.parentElement;
      if (parent) {
        context = parent.textContent || '';
        if (context.length < 30 && parent.parentElement) {
          context = parent.parentElement.textContent || '';
        }
      } else {
        context = a.textContent || '';
      }

      const code = findExtractionCode(cleanUrl, context, textAfter, textBefore);

      // Determine title
      let title = '';
      const textContent = (a.textContent || '').trim();
      const aTitle = (a.getAttribute('title') || '').trim();

      if (aTitle && aTitle.length > 2) {
        title = aTitle;
      } else if (textContent && !textContent.includes('http') && textContent.length > 2) {
        title = textContent;
      } else if (parent) {
        // Look for preceding text or heading
        const prev = a.previousSibling;
        if (prev && prev.nodeType === 3 && prev.textContent.trim().length > 2) {
          title = prev.textContent.trim();
        } else {
          // Look for closest preceding heading
          let cur = parent;
          while (cur && cur !== rootDoc.body) {
            const heading = cur.querySelector('h1, h2, h3, h4, h5');
            if (heading && heading.textContent.trim()) {
              title = heading.textContent.trim();
              break;
            }
            cur = cur.parentElement;
          }
        }
      }

      recordItem({
        url: cleanUrl,
        canonicalKey: canonKey,
        platform: plat.id,
        platformName: plat.name,
        platformColor: plat.color,
        platformBgColor: plat.bgColor,
        platformTextColor: plat.textColor,
        code: code,
        title: cleanTitle(title, pageTitle || plat.name + ' 分享链接'),
        directUrl: plat.formatUrl(cleanUrl, code),
        context: context.substring(0, 150)
      });
    }

    // 2. Scan text in document body (for plain text links not wrapped in <a>)
    if (rootDoc.body) {
      // Gather text from common content containers or entire body
      const bodyText = rootDoc.body.innerText || rootDoc.body.textContent || '';
      const plainResults = extractFromText(bodyText, pageTitle);
      for (const item of plainResults) {
        recordItem(item);
      }
    }

    // Convert map to array
    results.push(...seen.values());
    return results;
  }

  return {
    PLATFORMS,
    ensureHttps,
    cleanTrailingPunctuation,
    unwrapRedirectUrl,
    identifyPlatform,
    findExtractionCode,
    cleanTitle,
    extractFromText,
    extractFromDOM
  };
});
