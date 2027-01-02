(() => {
  'use strict';

  const DEFAULT_SETTINGS = {
    enabled: true,
    mode: 'stock-price', // stock-price | price | stock-sales
    dimOutOfStock: true,
    museOnly: false
  };

  let settings = { ...DEFAULT_SETTINGS };
  let orderCounter = 0;
  let observer = null;
  let debounceTimer = null;
  let sorting = false;
  let lastStats = { total: 0, inStock: 0, outOfStock: 0, noPrice: 0 };

  /* ---------- 纯逻辑（可单测） ---------- */

  function parsePrice(text) {
    if (!text) return null;
    const amounts = [];
    const re = /[¥￥]\s*([0-9][0-9,]*(?:\.[0-9]+)?)/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      const v = parseFloat(m[1].replace(/,/g, ''));
      if (Number.isFinite(v)) amounts.push(v);
    }
    if (!amounts.length) {
      const yuan = text.match(/([0-9][0-9,]*(?:\.[0-9]+)?)\s*元/);
      if (yuan) amounts.push(parseFloat(yuan[1].replace(/,/g, '')));
    }
    if (!amounts.length) return null;
    // 有划线原价时取最低的那个，一般是现价
    return Math.min(...amounts);
  }

  function parseSales(text) {
    if (!text) return 0;
    const m = text.match(/([0-9][0-9,]*)\s*人付款/) ||
              text.match(/已售\s*([0-9][0-9,]*)/) ||
              text.match(/销量\s*[:：]?\s*([0-9][0-9,]*)/);
    return m ? parseInt(m[1].replace(/,/g, ''), 10) || 0 : 0;
  }

  // 返回 'in' | 'out' | 'unknown'
  // 16688 店铺页的规律：缺货商品带「缺货」角标，没角标就是有货。
  function stockStatusFromText(text, badgeTexts) {
    const badges = (badgeTexts || []).map((t) => (t || '').trim());
    const outWords = ['缺货', '售罄', '已售罄', '无货', '已下架', '下架', '库存不足', '暂时缺货'];
    for (const b of badges) {
      if (b.length <= 8 && outWords.some((w) => b.includes(w))) return 'out';
    }
    const clean = (text || '')
      .replace(/缺货联系[^，。¥￥0-9]*/g, '')
      .replace(/缺货补货/g, '')
      .replace(/断货补货/g, '')
      .replace(/先看库存再下单/g, '');
    const stockNum = clean.match(/(?:库存|剩余|现货)\s*[:：]?\s*([0-9][0-9,]*)/);
    if (stockNum) {
      return parseInt(stockNum[1].replace(/,/g, ''), 10) > 0 ? 'in' : 'out';
    }
    if (/(^|[\s|｜])缺货($|[\s|｜])|已售罄|售罄|暂时无货|已下架/.test(clean)) return 'out';
    if (/有货|现货|库存充足|立即购买|马上购买/.test(clean)) return 'in';
    // 有价格又没有缺货标记，按 16688 店铺页规律算有货
    if (parsePrice(clean) !== null) return 'in';
    return 'unknown';
  }

  function compareCards(a, b, mode) {
    const rank = (s) => (s === 'in' ? 0 : s === 'unknown' ? 1 : 2);
    const price = (p) => (p === null || p === undefined ? Number.POSITIVE_INFINITY : p);
    if (mode === 'price') {
      return price(a.price) - price(b.price) ||
             rank(a.status) - rank(b.status) ||
             b.sales - a.sales ||
             a.order - b.order;
    }
    if (mode === 'stock-sales') {
      return rank(a.status) - rank(b.status) ||
             b.sales - a.sales ||
             price(a.price) - price(b.price) ||
             a.order - b.order;
    }
    // 默认：有货在前 -> 价格低在前 -> 销量高在前 -> 保持原顺序
    return rank(a.status) - rank(b.status) ||
           price(a.price) - price(b.price) ||
           b.sales - a.sales ||
           a.order - b.order;
  }

  /* ---------- 商品卡片识别 ---------- */

  function isVisible(el) {
    if (!el || !el.getBoundingClientRect) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function goodsLinksIn(el) {
    return el.querySelectorAll ? el.querySelectorAll('a[href*="/goods/"]').length : 0;
  }

  // 从商品链接往上爬，找到「父级里有多个同类兄弟」的那个卡片根节点
  function cardRootForLink(link) {
    let el = link;
    let best = null;
    for (let depth = 0; depth < 7 && el && el.parentElement; depth++) {
      const parent = el.parentElement;
      const siblings = [...parent.children].filter((c) => goodsLinksIn(c) > 0);
      if (siblings.length >= 2 && goodsLinksIn(el) <= 2) best = el;
      if (parent === document.body) break;
      el = parent;
    }
    return best;
  }

  function findCards() {
    const cards = new Set();

    // 1) 带 /goods/ 链接的商品卡（店铺页、搜索页的主形态）
    document.querySelectorAll('a[href*="/goods/"]').forEach((link) => {
      const root = cardRootForLink(link);
      if (root && isVisible(root)) cards.add(root);
    });

    // 2) 后台表格行：含价格的 tr
    document.querySelectorAll('tr').forEach((tr) => {
      const text = tr.innerText || '';
      if (parsePrice(text) !== null && tr.parentElement &&
          [...tr.parentElement.children].filter((c) => c.tagName === 'TR').length >= 2 &&
          isVisible(tr)) {
        cards.add(tr);
      }
    });

    // 3) 兜底：class 像商品卡、含价格、父级有多个同类兄弟的块
    if (cards.size < 2) {
      document.querySelectorAll('[class*="goods"],[class*="product"],[class*="item"],[class*="card"]')
        .forEach((el) => {
          if (el.closest('#s16688-panel')) return;
          const text = el.innerText || '';
          if (parsePrice(text) === null || !el.parentElement || !isVisible(el)) return;
          const siblings = [...el.parentElement.children]
            .filter((c) => parsePrice(c.innerText || '') !== null);
          if (siblings.length >= 2 && text.length < 600) cards.add(el);
        });
    }

    // 去掉互相嵌套的重复卡，只留最外层
    const list = [...cards];
    return list.filter((el) => !list.some((other) => other !== el && other.contains(el)));
  }

  function describeCard(el) {
    if (!el.dataset.s16688Order) el.dataset.s16688Order = String(orderCounter++);
    const text = el.innerText || el.textContent || '';
    const badgeTexts = [...el.querySelectorAll('span,div,em,i,b,button,a')]
      .filter((n) => n.children.length === 0)
      .map((n) => (n.textContent || '').trim())
      .filter((t) => t.length > 0 && t.length <= 8);
    const classHint = `${el.className || ''} ${[...el.querySelectorAll('[class]')]
      .map((n) => n.className).join(' ')}`.toLowerCase();
    let status = stockStatusFromText(text, badgeTexts);
    if (/sold[-_]?out|out[-_]?of[-_]?stock|no[-_]?stock/.test(classHint)) status = 'out';
    return {
      el,
      text,
      price: parsePrice(text),
      sales: parseSales(text),
      status,
      order: parseInt(el.dataset.s16688Order, 10)
    };
  }

  /* ---------- 排序与恢复 ---------- */

  function groupByParent(cards) {
    const groups = new Map();
    for (const c of cards) {
      const parent = c.el.parentElement;
      if (!parent) continue;
      if (!groups.has(parent)) groups.set(parent, []);
      groups.get(parent).push(c);
    }
    return [...groups.values()].filter((g) => g.length >= 2);
  }

  function applySort() {
    if (sorting) return lastStats;
    sorting = true;
    try {
      const cards = findCards().map(describeCard);
      lastStats = {
        total: cards.length,
        inStock: cards.filter((c) => c.status === 'in').length,
        outOfStock: cards.filter((c) => c.status === 'out').length,
        noPrice: cards.filter((c) => c.price === null).length
      };

      for (const group of groupByParent(cards)) {
        const sorted = [...group].sort((a, b) => compareCards(a, b, settings.mode));
        const parent = group[0].el.parentElement;
        // 只移动卡片本身，其他节点（分页、标题等）不动
        for (const c of sorted) parent.appendChild(c.el);
        // 标出每组里最便宜的有货商品
        group.forEach((c) => c.el.classList.remove('s16688-cheapest'));
        const cheapest = sorted.find((c) => c.status === 'in' && c.price !== null);
        if (cheapest && settings.enabled) cheapest.el.classList.add('s16688-cheapest');
      }

      for (const c of cards) {
        c.el.classList.toggle('s16688-out', settings.enabled && settings.dimOutOfStock && c.status === 'out');
        if (settings.museOnly) {
          c.el.style.display = /muse/i.test(c.text) ? '' : 'none';
        } else if (c.el.dataset.s16688Hidden === '1') {
          c.el.style.display = '';
        }
        c.el.dataset.s16688Hidden = settings.museOnly && !/muse/i.test(c.text) ? '1' : '0';
      }
      updatePanel();
      return lastStats;
    } finally {
      sorting = false;
    }
  }

  function restoreOriginal() {
    const cards = findCards().map(describeCard);
    for (const group of groupByParent(cards)) {
      const parent = group[0].el.parentElement;
      [...group].sort((a, b) => a.order - b.order).forEach((c) => {
        parent.appendChild(c.el);
        c.el.classList.remove('s16688-out', 's16688-cheapest');
        c.el.style.display = '';
        c.el.dataset.s16688Hidden = '0';
      });
    }
    updatePanel('已恢复原顺序');
  }

  /* ---------- 页面右下角小面板 ---------- */

  function ensurePanel() {
    if (document.getElementById('s16688-panel') || !document.body) return;
    const panel = document.createElement('div');
    panel.id = 's16688-panel';
    panel.innerHTML = `
      <div class="s16688-title">16688 有货低价优先</div>
      <div class="s16688-stats" id="s16688-stats">识别中…</div>
      <label class="s16688-check"><input type="checkbox" id="s16688-muse"> 只看 Muse</label>
      <div class="s16688-row">
        <button type="button" id="s16688-sort">重新排序</button>
        <button type="button" id="s16688-restore">恢复原序</button>
        <button type="button" id="s16688-hide" title="收起">×</button>
      </div>
      <a class="s16688-source" href="https://github.com/paipiange2/chrome_extension" target="_blank" rel="noopener noreferrer">GitHub 开源地址 ↗</a>`;
    document.body.appendChild(panel);
    panel.querySelector('#s16688-sort').addEventListener('click', () => applySort());
    panel.querySelector('#s16688-restore').addEventListener('click', restoreOriginal);
    panel.querySelector('#s16688-hide').addEventListener('click', () => panel.remove());
    const museBox = panel.querySelector('#s16688-muse');
    museBox.checked = !!settings.museOnly;
    museBox.addEventListener('change', () => {
      settings.museOnly = museBox.checked;
      saveSettings();
      applySort();
    });
  }

  function updatePanel(note) {
    ensurePanel();
    const el = document.getElementById('s16688-stats');
    if (!el) return;
    el.textContent = note ||
      `共 ${lastStats.total} 件 · 有货 ${lastStats.inStock} · 缺货 ${lastStats.outOfStock}` +
      (lastStats.noPrice ? ` · 无价 ${lastStats.noPrice}` : '');
    const museBox = document.getElementById('s16688-muse');
    if (museBox) museBox.checked = !!settings.museOnly;
  }

  /* ---------- 设置与自动重排 ---------- */

  function saveSettings() {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ s16688Settings: settings });
    }
  }

  function scheduleSort() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => { if (settings.enabled) applySort(); }, 400);
  }

  function startObserver() {
    if (observer || !document.body) return;
    observer = new MutationObserver((mutations) => {
      if (sorting) return;
      const relevant = mutations.some((m) =>
        !(m.target.closest && m.target.closest('#s16688-panel')));
      if (relevant) scheduleSort();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  function init() {
    ensurePanel();
    if (settings.enabled) applySort(); else updatePanel('已暂停自动排序');
    startObserver();
  }

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get('s16688Settings', (res) => {
      settings = { ...DEFAULT_SETTINGS, ...((res && res.s16688Settings) || {}) };
      init();
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.s16688Settings) {
        settings = { ...DEFAULT_SETTINGS, ...(changes.s16688Settings.newValue || {}) };
        if (settings.enabled) applySort(); else restoreOriginal();
      }
    });
  } else if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }

  // 供本地测试页调用
  if (typeof window !== 'undefined') {
    window.__16688Sort = { parsePrice, parseSales, stockStatusFromText, compareCards, applySort, restoreOriginal, findCards };
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { parsePrice, parseSales, stockStatusFromText, compareCards };
  }
})();
