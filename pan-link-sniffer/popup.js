/**
 * PanLinkSniffer - Popup Logic
 */

document.addEventListener('DOMContentLoaded', async () => {
  let allLinks = [];
  let currentPlatform = 'all';
  let searchQuery = '';
  let autoCopyCode = true;
  let enableFloating = true;
  let activeTabId = null;

  // DOM Elements
  const linksContainer = document.getElementById('links-container');
  const emptyState = document.getElementById('empty-state');
  const statCount = document.getElementById('stat-count');
  const tabsContainer = document.getElementById('tabs-container');
  const searchInput = document.getElementById('search-input');
  const searchClear = document.getElementById('search-clear');
  const btnRefresh = document.getElementById('btn-refresh');
  const btnSettings = document.getElementById('btn-settings');
  const settingsPanel = document.getElementById('settings-panel');
  const toggleFloating = document.getElementById('toggle-floating');
  const toggleAutocopy = document.getElementById('toggle-autocopy');
  const btnCopyAll = document.getElementById('btn-copy-all');
  const btnOpenAll = document.getElementById('btn-open-all');
  const btnEmptyRescan = document.getElementById('btn-empty-rescan');
  const toast = document.getElementById('toast');

  let toastTimer = null;

  function showToast(msg) {
    if (toastTimer) clearTimeout(toastTimer);
    toast.textContent = msg;
    toast.classList.remove('hidden');
    toastTimer = setTimeout(() => {
      toast.classList.add('hidden');
    }, 2200);
  }

  async function copyToClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      const res = document.execCommand('copy');
      document.body.removeChild(textarea);
      return res;
    }
  }

  // Load user settings
  chrome.storage.local.get(['enableFloatingButton', 'autoCopyCode'], (res) => {
    if (res.enableFloatingButton !== undefined) {
      enableFloating = res.enableFloatingButton;
      toggleFloating.checked = enableFloating;
    }
    if (res.autoCopyCode !== undefined) {
      autoCopyCode = res.autoCopyCode;
      toggleAutocopy.checked = autoCopyCode;
    }
  });

  // Settings listeners
  btnSettings.addEventListener('click', () => {
    settingsPanel.classList.toggle('hidden');
  });

  toggleFloating.addEventListener('change', () => {
    enableFloating = toggleFloating.checked;
    chrome.storage.local.set({ enableFloatingButton: enableFloating });
    if (activeTabId) {
      chrome.tabs.sendMessage(activeTabId, {
        action: 'toggleFloating',
        enabled: enableFloating
      }, () => {
        if (chrome.runtime.lastError) {}
      });
    }
  });

  toggleAutocopy.addEventListener('change', () => {
    autoCopyCode = toggleAutocopy.checked;
    chrome.storage.local.set({ autoCopyCode });
  });

  // Fetch links from active tab
  async function loadLinks(isRescan = false) {
    if (isRescan) {
      btnRefresh.classList.add('rotating');
    }

    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || !tab.id) {
        renderLinks();
        return;
      }
      activeTabId = tab.id;

      // Try sending message to content script
      const action = isRescan ? 'rescan' : 'getLinks';
      chrome.tabs.sendMessage(tab.id, { action }, async (response) => {
        btnRefresh.classList.remove('rotating');

        if (chrome.runtime.lastError || !response || !response.links) {
          // Content script not ready or page is a restricted chrome:// page
          // Try manual fallback injection if supported
          try {
            const results = await chrome.scripting.executeScript({
              target: { tabId: tab.id },
              func: () => {
                if (typeof PanExtractor !== 'undefined') {
                  return PanExtractor.extractFromDOM(document);
                }
                return [];
              }
            });
            if (results && results[0] && results[0].result) {
              allLinks = results[0].result;
              renderUI();
              return;
            }
          } catch (err) {}

          allLinks = [];
          renderUI();
        } else {
          allLinks = response.links || [];
          renderUI();
        }
      });
    } catch (e) {
      btnRefresh.classList.remove('rotating');
      renderUI();
    }
  }

  // Filter links by platform and search query
  function getFilteredLinks() {
    return allLinks.filter(item => {
      // Platform filter
      if (currentPlatform !== 'all' && item.platform !== currentPlatform) {
        return false;
      }
      // Search filter
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const matchTitle = item.title && item.title.toLowerCase().includes(q);
        const matchUrl = item.url && item.url.toLowerCase().includes(q);
        const matchCode = item.code && item.code.toLowerCase().includes(q);
        const matchPlat = item.platformName && item.platformName.toLowerCase().includes(q);
        return matchTitle || matchUrl || matchCode || matchPlat;
      }
      return true;
    });
  }

  // Build filter tabs
  function renderTabs() {
    // Count per platform
    const counts = { all: allLinks.length };
    allLinks.forEach(item => {
      counts[item.platform] = (counts[item.platform] || 0) + 1;
    });

    tabsContainer.innerHTML = '';

    // "All" tab
    const allTab = document.createElement('button');
    allTab.className = `tab ${currentPlatform === 'all' ? 'active' : ''}`;
    allTab.dataset.platform = 'all';
    allTab.innerHTML = `全部 <span class="tab-count">${allLinks.length}</span>`;
    allTab.addEventListener('click', () => {
      currentPlatform = 'all';
      renderTabs();
      renderLinks();
    });
    tabsContainer.appendChild(allTab);

    // Platform-specific tabs
    const platformsPresent = Object.keys(counts).filter(k => k !== 'all' && counts[k] > 0);
    platformsPresent.forEach(platKey => {
      const sampleItem = allLinks.find(x => x.platform === platKey);
      const name = sampleItem ? sampleItem.platformName : platKey;
      const count = counts[platKey];

      const tab = document.createElement('button');
      tab.className = `tab ${currentPlatform === platKey ? 'active' : ''}`;
      tab.dataset.platform = platKey;
      tab.innerHTML = `${name} <span class="tab-count">${count}</span>`;
      tab.addEventListener('click', () => {
        currentPlatform = platKey;
        renderTabs();
        renderLinks();
      });
      tabsContainer.appendChild(tab);
    });
  }

  // Render cards list
  function renderLinks() {
    const filtered = getFilteredLinks();
    statCount.textContent = filtered.length;

    if (allLinks.length === 0 || filtered.length === 0) {
      linksContainer.innerHTML = '';
      emptyState.classList.remove('hidden');
      if (allLinks.length > 0 && filtered.length === 0) {
        emptyState.querySelector('.empty-title').textContent = '未找到匹配的链接';
        emptyState.querySelector('.empty-desc').textContent = '请尝试调整搜索关键词或选择其他平台分类';
      } else {
        emptyState.querySelector('.empty-title').textContent = '当前页面未检测到网盘链接';
        emptyState.querySelector('.empty-desc').textContent = '支持夸克、百度、阿里、迅雷、天翼、移动、115、蓝奏云等网盘';
      }
      return;
    }

    emptyState.classList.add('hidden');
    linksContainer.innerHTML = '';

    filtered.forEach((item, index) => {
      const card = document.createElement('div');
      card.className = 'link-card';

      // Top row: platform tag & code badge
      const topRow = document.createElement('div');
      topRow.className = 'card-top';

      const platPill = document.createElement('span');
      platPill.className = 'platform-pill';
      platPill.style.backgroundColor = item.platformBgColor;
      platPill.style.color = item.platformTextColor;
      platPill.textContent = item.platformName;
      topRow.appendChild(platPill);

      if (item.code) {
        const codePill = document.createElement('span');
        codePill.className = 'code-pill';
        codePill.title = '点击直接复制提取码';
        codePill.innerHTML = `🔑 提取码: <strong>${item.code}</strong>`;
        codePill.addEventListener('click', async (e) => {
          e.stopPropagation();
          await copyToClipboard(item.code);
          showToast(`已复制提取码: ${item.code}`);
        });
        topRow.appendChild(codePill);
      } else {
        const noCode = document.createElement('span');
        noCode.className = 'no-code-pill';
        noCode.textContent = '无需提取码';
        topRow.appendChild(noCode);
      }

      card.appendChild(topRow);

      // Title
      const titleEl = document.createElement('div');
      titleEl.className = 'card-title';
      titleEl.title = item.title;
      titleEl.textContent = item.title;
      card.appendChild(titleEl);

      // URL display
      const urlEl = document.createElement('div');
      urlEl.className = 'card-url';
      urlEl.title = item.url;
      urlEl.textContent = item.url;
      card.appendChild(urlEl);

      // Action buttons
      const actionsRow = document.createElement('div');
      actionsRow.className = 'card-actions';

      // 1. Primary "Direct Open" Button
      const openBtn = document.createElement('button');
      openBtn.className = 'btn-open-link';
      openBtn.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
          <polyline points="15 3 21 3 21 9"/>
          <line x1="10" y1="14" x2="21" y2="3"/>
        </svg>
        直接打开
      `;
      openBtn.addEventListener('click', async () => {
        if (item.code && autoCopyCode) {
          await copyToClipboard(item.code);
          showToast(`已打开网盘！提取码 [${item.code}] 已复制`);
        } else {
          showToast('已打开网盘链接');
        }
        chrome.tabs.create({ url: item.directUrl });
      });
      actionsRow.appendChild(openBtn);

      // 2. Copy Link Button
      const copyBtn = document.createElement('button');
      copyBtn.className = 'btn-sub-action';
      copyBtn.innerHTML = `
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
        </svg>
        复制链接
      `;
      copyBtn.addEventListener('click', async () => {
        const text = item.code ? `${item.url} 提取码: ${item.code}` : item.url;
        await copyToClipboard(text);
        showToast('已复制链接与提取码');
      });
      actionsRow.appendChild(copyBtn);

      // 3. Copy Code Button (if code exists)
      if (item.code) {
        const copyCodeBtn = document.createElement('button');
        copyCodeBtn.className = 'btn-sub-action';
        copyCodeBtn.innerHTML = `
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 2l-2 2m-1-1l-3 3m2-2l-3 3m2-2l-3 3M7 11a5 5 0 1 1 5-5 5 5 0 0 1-5 5zm0 0l-5 5v3h3l2-2"/>
          </svg>
          复制提取码
        `;
        copyCodeBtn.addEventListener('click', async () => {
          await copyToClipboard(item.code);
          showToast(`已复制提取码: ${item.code}`);
        });
        actionsRow.appendChild(copyCodeBtn);
      }

      card.appendChild(actionsRow);
      linksContainer.appendChild(card);
    });
  }

  function renderUI() {
    renderTabs();
    renderLinks();
  }

  // Refresh / Rescan
  btnRefresh.addEventListener('click', () => loadLinks(true));
  btnEmptyRescan.addEventListener('click', () => loadLinks(true));

  // Search input
  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value.trim();
    if (searchQuery) {
      searchClear.classList.remove('hidden');
    } else {
      searchClear.classList.add('hidden');
    }
    renderLinks();
  });

  searchClear.addEventListener('click', () => {
    searchInput.value = '';
    searchQuery = '';
    searchClear.classList.add('hidden');
    renderLinks();
  });

  // Batch Copy All
  btnCopyAll.addEventListener('click', async () => {
    const list = getFilteredLinks();
    if (list.length === 0) {
      showToast('当前没有可复制的链接');
      return;
    }

    const textLines = list.map((item, idx) => {
      const codePart = item.code ? ` 提取码: ${item.code}` : '';
      return `${idx + 1}. [${item.platformName}] ${item.title}\n   链接: ${item.url}${codePart}`;
    }).join('\n\n');

    await copyToClipboard(textLines);
    showToast(`已复制全部 ${list.length} 条网盘链接！`);
  });

  // Batch Open All
  btnOpenAll.addEventListener('click', () => {
    const list = getFilteredLinks();
    if (list.length === 0) {
      showToast('当前没有可打开的链接');
      return;
    }

    if (list.length > 5) {
      const confirmed = window.confirm(`检测到共有 ${list.length} 个链接，是否全部在后台标签页中打开？`);
      if (!confirmed) return;
    }

    list.forEach(item => {
      chrome.tabs.create({ url: item.directUrl, active: false });
    });
    showToast(`正在打开全部 ${list.length} 个链接...`);
  });

  // Initialize
  loadLinks(false);
});
