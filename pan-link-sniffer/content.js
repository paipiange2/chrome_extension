/**
 * PanLinkSniffer - Content Script
 */

(() => {
  if (window.__PAN_SNIFFER_INITIALIZED__) return;
  window.__PAN_SNIFFER_INITIALIZED__ = true;

  let currentLinks = [];
  let floatingBtnEl = null;
  let panelEl = null;
  let enableFloating = true;
  let autoCopyCode = true;
  let rescanTimeout = null;

  // Read user settings
  chrome.storage.local.get(['enableFloatingButton', 'autoCopyCode'], (res) => {
    if (res.enableFloatingButton !== undefined) enableFloating = res.enableFloatingButton;
    if (res.autoCopyCode !== undefined) autoCopyCode = res.autoCopyCode;
    initScan();
  });

  // Watch for storage changes
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local') {
      if (changes.enableFloatingButton) {
        enableFloating = changes.enableFloatingButton.newValue;
        updateFloatingWidget();
      }
      if (changes.autoCopyCode) {
        autoCopyCode = changes.autoCopyCode.newValue;
      }
    }
  });

  // Main scan function
  function scanLinks() {
    if (typeof PanExtractor === 'undefined') return [];
    const links = PanExtractor.extractFromDOM(document);
    currentLinks = links;

    // Notify background script to update badge
    try {
      chrome.runtime.sendMessage({
        action: 'updateBadge',
        count: links.length
      }, () => {
        // ignore errors if background is unloaded
        if (chrome.runtime.lastError) {}
      });
    } catch (e) {}

    updateFloatingWidget();
    return links;
  }

  function initScan() {
    scanLinks();

    // Observe dynamic changes with debounce
    const observer = new MutationObserver((mutations) => {
      let hasAddedNodes = false;
      for (const m of mutations) {
        if (m.addedNodes && m.addedNodes.length > 0) {
          // Check if it's our own elements
          let isOwn = false;
          for (let i = 0; i < m.addedNodes.length; i++) {
            const node = m.addedNodes[i];
            if (node.id && node.id.startsWith('__pan_sniffer_')) {
              isOwn = true;
              break;
            }
          }
          if (!isOwn) {
            hasAddedNodes = true;
            break;
          }
        }
      }

      if (hasAddedNodes) {
        if (rescanTimeout) clearTimeout(rescanTimeout);
        rescanTimeout = setTimeout(() => {
          scanLinks();
        }, 1200);
      }
    });

    observer.observe(document.body || document.documentElement, {
      childList: true,
      subtree: true
    });
  }

  // Toast notification in page
  function showToast(text) {
    const existing = document.getElementById('__pan_sniffer_toast__');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = '__pan_sniffer_toast__';
    toast.textContent = text;
    document.body.appendChild(toast);

    setTimeout(() => {
      if (toast.parentElement) toast.remove();
    }, 2400);
  }

  // Copy text to clipboard
  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      // Fallback
      const input = document.createElement('textarea');
      input.value = text;
      input.style.position = 'fixed';
      input.style.opacity = '0';
      document.body.appendChild(input);
      input.select();
      const success = document.execCommand('copy');
      document.body.removeChild(input);
      return success;
    }
  }

  // Handle open link
  async function handleOpenLink(item) {
    if (item.code && autoCopyCode) {
      await copyText(item.code);
      showToast(`已打开网盘！提取码 [${item.code}] 已复制到剪贴板`);
    } else {
      showToast('已打开网盘链接');
    }
    window.open(item.directUrl, '_blank');
  }

  // Update floating button
  function updateFloatingWidget() {
    if (!enableFloating || currentLinks.length === 0) {
      if (floatingBtnEl) {
        floatingBtnEl.remove();
        floatingBtnEl = null;
      }
      if (panelEl) {
        panelEl.remove();
        panelEl = null;
      }
      return;
    }

    if (!floatingBtnEl) {
      floatingBtnEl = document.createElement('div');
      floatingBtnEl.id = '__pan_sniffer_floating_btn__';
      floatingBtnEl.title = '点击查看当前页面提取到的网盘链接';
      floatingBtnEl.addEventListener('click', togglePanel);
      document.body.appendChild(floatingBtnEl);
    }

    floatingBtnEl.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>
      </svg>
      <span>网盘链接</span>
      <span class="__pan_badge__">${currentLinks.length}</span>
    `;
  }

  // Toggle in-page panel
  function togglePanel() {
    if (panelEl) {
      panelEl.remove();
      panelEl = null;
      return;
    }

    panelEl = document.createElement('div');
    panelEl.id = '__pan_sniffer_panel__';

    // Build panel HTML
    const header = document.createElement('div');
    header.className = '__pan_header__';
    header.innerHTML = `
      <div class="__pan_title__">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2563eb" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>
        </svg>
        <span>网盘链接 (${currentLinks.length})</span>
      </div>
      <div class="__pan_actions__">
        <button class="__pan_icon_btn__" id="__pan_btn_refresh__" title="重新扫描">🔄</button>
        <button class="__pan_icon_btn__" id="__pan_btn_close__" title="关闭">✕</button>
      </div>
    `;

    const list = document.createElement('div');
    list.className = '__pan_list__';

    currentLinks.forEach((item, idx) => {
      const card = document.createElement('div');
      card.className = '__pan_card__';

      const codeHtml = item.code
        ? `<span class="__pan_code_tag__" title="点击复制提取码" data-code="${item.code}">🔑 提取码: ${item.code}</span>`
        : `<span style="color:#94a3b8;font-size:11px;">无提取码</span>`;

      card.innerHTML = `
        <div class="__pan_card_meta__">
          <span class="__pan_tag__" style="background:${item.platformBgColor};color:${item.platformTextColor};">${item.platformName}</span>
          ${codeHtml}
        </div>
        <div class="__pan_card_title__" title="${item.title}">${item.title}</div>
        <div class="__pan_card_url__" title="${item.url}">${item.url}</div>
        <div class="__pan_card_btns__">
          <button class="__pan_btn_primary__" data-idx="${idx}">🚀 直接打开</button>
          <button class="__pan_btn_secondary__ __pan_copy_link__" data-url="${item.url}" data-code="${item.code || ''}">复制链接</button>
        </div>
      `;

      // Event listeners
      const openBtn = card.querySelector('.__pan_btn_primary__');
      openBtn.addEventListener('click', () => handleOpenLink(item));

      const copyBtn = card.querySelector('.__pan_copy_link__');
      copyBtn.addEventListener('click', async () => {
        const textToCopy = item.code ? `${item.url} 提取码: ${item.code}` : item.url;
        await copyText(textToCopy);
        showToast('链接已复制到剪贴板');
      });

      const codeTag = card.querySelector('.__pan_code_tag__');
      if (codeTag) {
        codeTag.addEventListener('click', async (e) => {
          e.stopPropagation();
          await copyText(item.code);
          showToast(`提取码 [${item.code}] 已复制到剪贴板`);
        });
      }

      list.appendChild(card);
    });

    panelEl.appendChild(header);
    panelEl.appendChild(list);
    document.body.appendChild(panelEl);

    // Header buttons
    panelEl.querySelector('#__pan_btn_close__').addEventListener('click', () => {
      if (panelEl) {
        panelEl.remove();
        panelEl = null;
      }
    });

    panelEl.querySelector('#__pan_btn_refresh__').addEventListener('click', () => {
      scanLinks();
      if (panelEl) {
        panelEl.remove();
        panelEl = null;
      }
      togglePanel();
      showToast('已重新扫描网页');
    });
  }

  // Listen for messages from popup
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'getLinks') {
      if (currentLinks.length === 0) {
        scanLinks();
      }
      sendResponse({ links: currentLinks });
      return true;
    }

    if (request.action === 'rescan') {
      const freshLinks = scanLinks();
      sendResponse({ links: freshLinks });
      return true;
    }

    if (request.action === 'toggleFloating') {
      enableFloating = !!request.enabled;
      chrome.storage.local.set({ enableFloatingButton: enableFloating });
      updateFloatingWidget();
      sendResponse({ success: true });
      return true;
    }
  });
})();
