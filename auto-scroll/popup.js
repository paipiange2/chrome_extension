const pagesInput = document.getElementById('pagesInput');
const intervalInput = document.getElementById('intervalInput');
const statusBadge = document.getElementById('statusBadge');
const statusText = document.getElementById('statusText');
const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');

let activeTabId = null;
let pollTimer = null;

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function ensureContentScript(tabId) {
  try {
    await chrome.tabs.sendMessage(tabId, { action: 'ping' });
  } catch {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content.js']
    });
  }
}

function updateUI(status) {
  if (status && status.isRunning) {
    statusBadge.textContent = '运行中';
    statusBadge.className = 'badge running';
    const nextInfo = status.nextIntervalSec ? `（下次约 ${status.nextIntervalSec}s）` : '';
    statusText.textContent = `已滚动 ${status.currentPage} / ${status.totalPages} 页 ${nextInfo}`;
    startBtn.disabled = true;
    stopBtn.disabled = false;
    pagesInput.disabled = true;
    intervalInput.disabled = true;
  } else {
    statusBadge.textContent = '就绪';
    statusBadge.className = 'badge';
    if (status && status.currentPage > 0) {
      statusText.textContent = `已停止（完成 ${status.currentPage} 页）`;
    } else {
      statusText.textContent = '等待开始';
    }
    startBtn.disabled = false;
    stopBtn.disabled = true;
    pagesInput.disabled = false;
    intervalInput.disabled = false;
  }
}

async function refreshStatus() {
  if (!activeTabId) return;
  try {
    const status = await chrome.tabs.sendMessage(activeTabId, { action: 'getStatus' });
    updateUI(status);
  } catch {
    // Content script may not be responsive if navigated
  }
}

async function init() {
  const tab = await getActiveTab();
  if (!tab || !tab.id || tab.url?.startsWith('chrome://') || tab.url?.startsWith('edge://')) {
    statusText.textContent = '当前页面不支持自动滚动';
    startBtn.disabled = true;
    return;
  }
  activeTabId = tab.id;

  try {
    await ensureContentScript(activeTabId);
    const status = await chrome.tabs.sendMessage(activeTabId, { action: 'getStatus' });
    if (status && status.isRunning) {
      pagesInput.value = status.totalPages;
      intervalInput.value = status.intervalSec;
      updateUI(status);
    }
  } catch {
    statusText.textContent = '初始化失败，请刷新页面后重试';
    startBtn.disabled = true;
    return;
  }

  pollTimer = setInterval(refreshStatus, 800);
}

startBtn.addEventListener('click', async () => {
  const totalPages = parseInt(pagesInput.value, 10) || 100;
  const intervalSec = parseFloat(intervalInput.value) || 4;

  if (totalPages < 1) {
    alert('页数必须大于0');
    return;
  }
  if (intervalSec <= 0) {
    alert('间隔时间必须大于0');
    return;
  }

  try {
    await ensureContentScript(activeTabId);
    const res = await chrome.tabs.sendMessage(activeTabId, {
      action: 'start',
      totalPages,
      intervalSec
    });
    updateUI(res);
  } catch (err) {
    alert('启动失败：' + (err.message || '请刷新页面后重试'));
  }
});

stopBtn.addEventListener('click', async () => {
  try {
    const res = await chrome.tabs.sendMessage(activeTabId, { action: 'stop' });
    updateUI(res);
  } catch {
    updateUI({ isRunning: false, currentPage: 0, totalPages: 0 });
  }
});

window.addEventListener('unload', () => {
  if (pollTimer) clearInterval(pollTimer);
});

init();
