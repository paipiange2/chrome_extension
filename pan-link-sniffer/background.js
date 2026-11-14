/**
 * PanLinkSniffer - Service Worker Background Script
 */

chrome.runtime.onInstalled.addListener(() => {
  console.log('网盘链接助手已安装');
  // Set default storage preferences
  chrome.storage.local.get(['enableFloatingButton', 'autoCopyCode'], (res) => {
    if (res.enableFloatingButton === undefined) {
      chrome.storage.local.set({ enableFloatingButton: true });
    }
    if (res.autoCopyCode === undefined) {
      chrome.storage.local.set({ autoCopyCode: true });
    }
  });
});

// Handle messages from content script or popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'updateBadge') {
    const tabId = sender.tab ? sender.tab.id : null;
    if (tabId) {
      const count = message.count || 0;
      const text = count > 0 ? (count > 99 ? '99+' : String(count)) : '';
      chrome.action.setBadgeText({ text, tabId });
      chrome.action.setBadgeBackgroundColor({ color: '#2563eb', tabId });
    }
    sendResponse({ success: true });
    return true;
  }

  if (message.action === 'openTab') {
    if (message.url) {
      chrome.tabs.create({ url: message.url, active: message.active !== false });
      sendResponse({ success: true });
    }
    return true;
  }
});
