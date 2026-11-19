const btn = document.getElementById('start');
const exportBtn = document.getElementById('export');
const exportHtmlBtn = document.getElementById('export-html');
const mode = document.getElementById('mode');
const page = document.getElementById('page');
const statusEl = document.getElementById('status');
const indicator = document.getElementById('indicator');
let currentTab = null;

function setStatus(text, state) {
  statusEl.textContent = text;
  statusEl.className = `status ${state || ''}`;
  indicator.textContent = state === 'success' ? '已完成' : state === 'error' ? '出错' : '';
}
function isSupportedUrl(url) {
  return /^https?:\/\//i.test(url || '');
}
function applyStatus(item) {
  if (!item || !currentTab || item.tabId !== currentTab.id) return;
  setStatus(item.message || '正在处理…', item.state === 'error' ? 'error' : item.state === 'done' ? 'success' : '');
  const running = item.state === 'running';
  btn.disabled = running;
  exportBtn.disabled = running;
  exportHtmlBtn.disabled = running;
  btn.textContent = running ? '⏳ 正在截图…' : '📸 一键截图并保存';
  exportBtn.textContent = running ? '⏳ 正在导出…' : '📄 转 Word 文档';
  exportHtmlBtn.textContent = running ? '⏳ 正在导出…' : '🌐 转 HTML 文件';
}
async function init() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  currentTab = tabs[0] || null;
  if (!currentTab || !isSupportedUrl(currentTab.url)) {
    page.textContent = '请先打开微信公众号文章的网页链接';
    btn.disabled = true;
    exportBtn.disabled = true;
    exportHtmlBtn.disabled = true;
    setStatus('无法截取 chrome:// 页面、商店或内置新标签页。', 'error');
    return;
  }
  page.textContent = currentTab.title || currentTab.url;
  const data = await chrome.storage.local.get('captureStatus');
  if (data.captureStatus && Date.now() - data.captureStatus.updatedAt < 10 * 60 * 1000) {
    applyStatus(data.captureStatus);
  }
}
btn.addEventListener('click', async () => {
  if (!currentTab || btn.disabled) return;
  btn.disabled = true;
  exportBtn.disabled = true;
  exportHtmlBtn.disabled = true;
  btn.textContent = '⏳ 正在截图…';
  setStatus('正在启动，请保持原网页打开…');
  try {
    const result = await chrome.runtime.sendMessage({ type: 'START_CAPTURE', tabId: currentTab.id, mode: mode.value });
    if (!result?.ok) throw new Error(result?.error || '启动失败');
  } catch (err) {
    btn.disabled = false;
    exportBtn.disabled = false;
    exportHtmlBtn.disabled = false;
    btn.textContent = '📸 一键截图并保存';
    setStatus(String(err.message || err), 'error');
  }
});
exportBtn.addEventListener('click', async () => {
  if (!currentTab || exportBtn.disabled) return;
  exportBtn.disabled = true;
  btn.disabled = true;
  exportHtmlBtn.disabled = true;
  exportBtn.textContent = '⏳ 正在导出…';
  setStatus('正在提取正文，请保持原网页打开…');
  try {
    const result = await chrome.runtime.sendMessage({ type: 'EXPORT_DOCX', tabId: currentTab.id, mode: mode.value });
    if (!result?.ok) throw new Error(result?.error || '导出失败');
  } catch (err) {
    exportBtn.disabled = false;
    btn.disabled = false;
    exportHtmlBtn.disabled = false;
    exportBtn.textContent = '📄 转 Word 文档';
    setStatus(String(err.message || err), 'error');
  }
});
exportHtmlBtn.addEventListener('click', async () => {
  if (!currentTab || exportHtmlBtn.disabled) return;
  exportHtmlBtn.disabled = true;
  btn.disabled = true;
  exportBtn.disabled = true;
  exportHtmlBtn.textContent = '⏳ 正在导出…';
  setStatus('正在提取正文，请保持原网页打开…');
  try {
    const result = await chrome.runtime.sendMessage({ type: 'EXPORT_HTML', tabId: currentTab.id, mode: mode.value });
    if (!result?.ok) throw new Error(result?.error || '导出失败');
  } catch (err) {
    exportHtmlBtn.disabled = false;
    btn.disabled = false;
    exportBtn.disabled = false;
    exportHtmlBtn.textContent = '🌐 转 HTML 文件';
    setStatus(String(err.message || err), 'error');
  }
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.captureStatus) applyStatus(changes.captureStatus.newValue);
});
init().catch((err) => setStatus('初始化失败：' + err.message, 'error'));
