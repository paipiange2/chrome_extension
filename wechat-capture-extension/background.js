const MAX_PART_CSS_HEIGHT = 4200;
const MAX_TOTAL_CSS_HEIGHT = 170000;
const MAX_PARTS = 80;
const MAX_CAROUSEL_IMAGES = 30;
let activeCapture = null;
let offscreenCreation = null;

const safeFileName = (s) => String(s || '网页长截图')
  .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
  .replace(/[.\s]+$/g, '')
  .trim()
  .slice(0, 72) || '网页长截图';

async function status(tabId, state, message) {
  await chrome.storage.local.set({ captureStatus: { tabId, state, message, updatedAt: Date.now() } });
  try { await chrome.action.setBadgeText({ tabId, text: state === 'done' ? '✓' : state === 'error' ? '!' : '…' }); } catch (_) {}
  try { await chrome.action.setBadgeBackgroundColor({ tabId, color: state === 'error' ? '#c1394b' : '#6942dc' }); } catch (_) {}
}

async function offscreenReady() {
  if (offscreenCreation) return offscreenCreation;
  offscreenCreation = (async () => {
    const url = chrome.runtime.getURL('offscreen.html');
    const contexts = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'], documentUrls: [url] });
    if (!contexts.length) {
      await chrome.offscreen.createDocument({
        url: 'offscreen.html',
        reasons: ['BLOBS'],
        justification: '把 Chrome 截图数据转为 Blob URL，可靠地下载大尺寸 PNG 文件'
      });
    }
  })();
  try { await offscreenCreation; } finally { offscreenCreation = null; }
}

async function saveDownloadUrl(result, filename) {
  if (!result?.ok || !result.url || !result.key) throw new Error(result?.error || '创建下载链接失败');
  try {
    const id = await chrome.downloads.download({ url: result.url, filename, conflictAction: 'uniquify', saveAs: false });
    if (!Number.isInteger(id)) throw new Error('Chrome 下载任务未创建');
    const item = await waitDownload(id);
    if (item?.state !== 'complete') throw new Error(`下载未完成：${item?.error || '未知原因'}`);
  } finally {
    await chrome.runtime.sendMessage({ target: 'wx-capture-offscreen', action: 'REVOKE_URL', key: result.key }).catch(() => {});
  }
}

async function saveBlob(payload, filename, mimeType = 'image/png') {
  await offscreenReady();
  const result = await chrome.runtime.sendMessage({
    target: 'wx-capture-offscreen', action: 'CREATE_URL', data: payload, mimeType
  });
  await saveDownloadUrl(result, filename);
}

async function assembleCall(action, payload = {}) {
  await offscreenReady();
  const result = await chrome.runtime.sendMessage({ target: 'wx-capture-offscreen', action, ...payload });
  if (!result?.ok) throw new Error(result?.error || `图片拼接失败：${action}`);
  return result;
}

function waitDownload(id) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => finish(new Error('文件下载超时（120 秒）')), 120000);
    function finish(error, item) {
      clearTimeout(timeout);
      chrome.downloads.onChanged.removeListener(onChange);
      if (error) reject(error); else resolve(item);
    }
    async function check() {
      try {
        const [item] = await chrome.downloads.search({ id });
        if (item?.state === 'complete' || item?.state === 'interrupted') finish(null, item);
      } catch (err) { finish(err); }
    }
    function onChange(delta) { if (delta.id === id && (delta.state?.current === 'complete' || delta.state?.current === 'interrupted')) check(); }
    chrome.downloads.onChanged.addListener(onChange);
    check();
  });
}

async function savePng(base64, filename) { return saveBlob(base64, filename); }
async function saveText(text, filename) { return saveBlob(text, filename, 'text/plain;charset=utf-8'); }

async function runCapture(tabId, mode) {
  let attached = false;
  let initialized = false;
  try {
    await status(tabId, 'running', '正在触发图片懒加载，请保持网页打开…');
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
    initialized = true;
    const preparation = await chrome.tabs.sendMessage(tabId, { type: 'WX_SCREENSHOT_CONTENT', action: 'PREPARE', mode });
    if (!preparation?.ok) throw new Error(preparation?.error || '准备网页截图失败');
    const { title, kind } = preparation.data;
    const name = safeFileName(title);
    const date = new Date();
    const stamp = `${date.getFullYear()}${String(date.getMonth()+1).padStart(2,'0')}${String(date.getDate()).padStart(2,'0')}_${String(date.getHours()).padStart(2,'0')}${String(date.getMinutes()).padStart(2,'0')}`;
    const stem = `${stamp}_${name}`;
    const fileDir = '公众号长截图/';

    if (kind === 'carousel') {
      const count = preparation.data.count;
      if (!Number.isInteger(count) || count < 2 || count > MAX_CAROUSEL_IMAGES) throw new Error('贴图数量不正确');
      await status(tabId, 'running', `识别到 ${count} 张横向贴图，正在逐张切换并截图…`);
      await chrome.debugger.attach({ tabId }, '1.3');
      attached = true;
      await chrome.debugger.sendCommand({ tabId }, 'Page.enable');
      let prev = null;
      for (let i = 0; i < count; i++) {
        const selected = await chrome.tabs.sendMessage(tabId, { type: 'WX_SCREENSHOT_CONTENT', action: 'CAROUSEL_SELECT', index: i });
        if (!selected?.ok) throw new Error(`第 ${i+1} 张切换失败：${selected?.error || '未知错误'}`);
        const clip = selected.data?.clip;
        if (!clip || ![clip.x, clip.y, clip.width, clip.height].every(Number.isFinite) || clip.width < 100 || clip.height < 100 || clip.width > 12000) {
          throw new Error(`第 ${i+1} 张图片的截图区域异常`);
        }
        let shot;
        try {
          shot = await chrome.debugger.sendCommand({ tabId }, 'Page.captureScreenshot', {
            format: 'png', fromSurface: true, captureBeyondViewport: true,
            clip: { x: clip.x, y: clip.y, width: clip.width, height: clip.height, scale: 1 }
          });
        } catch (e) { throw new Error(`第 ${i+1} 张截图失败：${e.message}`); }
        if (!shot?.data) throw new Error(`第 ${i+1} 张截图返回空图片`);
        // If two screenshots are byte-identical, the carousel probably did not change.
        // Don't report success while silently writing duplicate pictures.
        if (prev === shot.data) throw new Error(`第 ${i+1} 张和上一张截图完全相同，网页可能没有响应缩略图点击。已保存前 ${i} 张，请改用其他页面或反馈链接。`);
        prev = shot.data;
        await status(tabId, 'running', `横向贴图：正在保存 ${i+1}/${count} 张…`);
        await savePng(shot.data, `${fileDir}${stem}_贴图_${String(i+1).padStart(3,'0')}.png`);
      }
      const copy = preparation.data.text?.trim();
      if (copy) {
        const text = `${title}\n\n原文：${preparation.data.url || ''}\n\n${copy}\n`;
        await saveText(text, `${fileDir}${stem}_文案.txt`);
      }
      await status(tabId, 'done', `完成！已保存全部 ${count} 张贴图 PNG${copy ? '和 1 份文案 TXT' : ''}，位于「下载/公众号长截图」。`);
      return;
    }

    const { bounds } = preparation.data;
    if (![bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isFinite)) throw new Error('页面尺寸异常');
    if (bounds.width < 1 || bounds.height < 1) throw new Error('页面内容为空');
    if (bounds.width > 12000) throw new Error('页面太宽，请缩小浏览器窗口后重试');
    const totalHeight = Math.min(Math.ceil(bounds.height), MAX_TOTAL_CSS_HEIGHT);
    const truncated = Math.ceil(bounds.height) > MAX_TOTAL_CSS_HEIGHT;
    const startX = Math.max(0, Math.floor(bounds.x));
    const startY = Math.max(0, Math.floor(bounds.y));
    const width = Math.ceil(bounds.width);
    await status(tabId, 'running', `图片加载完成，正在准备截图（高度 ${totalHeight}px）…`);
    await chrome.debugger.attach({ tabId }, '1.3');
    attached = true;
    await chrome.debugger.sendCommand({ tabId }, 'Page.enable');
    // Important: CDP's captureBeyondViewport with off-screen clip can return
    // the same initial raster on dynamic webpages. Force real scrolling and
    // capture ONLY the currently rendered viewport, then crop/stitch locally.
    const maxPartHeight = Math.max(600, Math.min(MAX_PART_CSS_HEIGHT, Math.floor(16000000 / width)));
    let offset = 0;
    let parts = 0;
    let previousFrame = null;
    while (offset < totalHeight) {
      if (parts >= MAX_PARTS) throw new Error(`文章过长，已保存 ${parts} 张 PNG，请分段保存`);
      const partHeight = Math.min(maxPartHeight, totalHeight - offset);
      const jobId = `article-${tabId}-${parts}-${Date.now()}`;
      await assembleCall('START_ASSEMBLY', { id: jobId, width, height: partHeight });
      try {
        let coveredY = 0;
        while (coveredY < partHeight) {
          const contentY = offset + coveredY;
          let coveredX = 0;
          let rowHeight = partHeight - coveredY;
          while (coveredX < width) {
            const position = await chrome.tabs.sendMessage(tabId, {
              type: 'WX_SCREENSHOT_CONTENT', action: 'SCROLL_TILE',
              offsetY: contentY, offsetX: coveredX
            });
            if (!position?.ok) throw new Error(position?.error || `滚动到 ${contentY}px 失败`);
            const v = position.data;
            if (!v || ![v.sourceX, v.sourceY, v.availableWidth, v.availableHeight, v.viewportWidth, v.viewportHeight, v.scrollX, v.scrollY].every(Number.isFinite)) {
              throw new Error('无法获取当前截图的实际滚动位置');
            }
            const tileW = Math.min(width - coveredX, v.availableWidth);
            rowHeight = Math.min(rowHeight, v.availableHeight);
            if (tileW < 1 || rowHeight < 1) throw new Error('网页无法向下滚动，截图已中止以免重复保存第一页');
            const frameKey = `${v.scrollX}/${v.scrollY}`;
            let result;
            for (let attempt = 0; attempt < 4; attempt++) {
              if (attempt) await new Promise(resolve => setTimeout(resolve, 150 * attempt));
              result = await chrome.debugger.sendCommand({ tabId }, 'Page.captureScreenshot', {
                format: 'png', fromSurface: true, captureBeyondViewport: false
              });
              if (!result?.data) throw new Error('浏览器未返回可见画面的截图');
              // Sometimes the compositor returns the previous frame briefly
              // even though window.scrollY has changed. Retry before failing.
              if (!(previousFrame && previousFrame.data === result.data && previousFrame.key !== frameKey && previousFrame.anchor !== v.visualSignature)) break;
            }
            if (previousFrame && previousFrame.data === result.data && previousFrame.key !== frameKey && previousFrame.anchor !== v.visualSignature) {
              throw new Error(`网页滚动后画面仍与上一屏完全相同（${Math.round(v.scrollY)}px），截图已停止以避免重复保存第一页`);
            }
            previousFrame = { data: result.data, key: frameKey, anchor: v.visualSignature };
            await assembleCall('PUT_TILE', {
              id: jobId, data: result.data,
              crop: { x: v.sourceX, y: v.sourceY, width: tileW, height: rowHeight,
                viewportWidth: v.viewportWidth, viewportHeight: v.viewportHeight },
              destX: coveredX, destY: coveredY
            });
            coveredX += tileW;
          }
          coveredY += rowHeight;
          await status(tabId, 'running', `长文章：正在拼接第 ${parts + 1} 张（总进度 ${Math.round((offset + coveredY) / totalHeight * 100)}%）…`);
        }
        const assembled = await assembleCall('FINISH_ASSEMBLY', { id: jobId });
        const filename = `${fileDir}${stem}_${String(parts + 1).padStart(3, '0')}.png`;
        await saveDownloadUrl(assembled, filename);
      } finally {
        await chrome.runtime.sendMessage({ target: 'wx-capture-offscreen', action: 'ABORT_ASSEMBLY', id: jobId }).catch(() => {});
      }
      parts++;
      offset += partHeight;
    }
    await status(tabId, 'done', `完成！已保存 ${parts} 张 PNG 到「下载/公众号长截图」文件夹。${truncated ? ' 注意：原页面超过 170000px，仅保存了前 170000px。' : ''}`);
  } catch (error) {
    await status(tabId, 'error', `截图失败：${error.message || error}\n建议刷新文章再试；如已有 PNG，已成功的部分会保留。`);
  } finally {
    if (attached) await chrome.debugger.detach({ tabId }).catch(() => {});
    if (initialized) await chrome.tabs.sendMessage(tabId, { type: 'WX_SCREENSHOT_CONTENT', action: 'RESTORE' }).catch(() => {});
    activeCapture = null;
  }
}

async function runExport(tabId, mode, fileType) {
  const isDocx = fileType === 'docx';
  const isHtml = fileType === 'html';
  const kindLabel = isDocx ? 'Word 文档' : isHtml ? 'HTML 文件' : '文件';
  const ext = isDocx ? '.docx' : isHtml ? '.html' : '.txt';
  const genAction = isDocx ? 'GENERATE_DOCX' : 'GENERATE_HTML';

  await status(tabId, 'running', '正在提取正文内容…');
  let initialized = false;
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
    initialized = true;
    const extraction = await chrome.tabs.sendMessage(tabId, { type: 'WX_SCREENSHOT_CONTENT', action: 'EXTRACT_DOC' });
    if (!extraction?.ok) throw new Error(extraction?.error || '提取正文失败');
    const { title, blocks, diag } = extraction.data;
    if (!Array.isArray(blocks) || !blocks.length) throw new Error('没有找到可导出的正文内容');

    // 下载图片（background service worker 的 fetch 不受页面 CORS 限制，可带 Referer 通过微信防盗链）
    const imageBlocks = blocks.filter(b => b && b.type === 'image' && b.url);
    if (imageBlocks.length) {
      await status(tabId, 'running', `正在下载 ${imageBlocks.length} 张图片…`);
      let done = 0;
      await Promise.all(imageBlocks.map(async (b) => {
        try {
          const resp = await fetch(b.url, { credentials: 'include' });
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const buf = await resp.arrayBuffer();
          if (!buf || buf.byteLength < 100) throw new Error('图片数据为空');
          const bytes = new Uint8Array(buf);
          let binary = '';
          const CHUNK = 0x8000;
          for (let i = 0; i < bytes.length; i += CHUNK) {
            binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
          }
          b.data = btoa(binary);
          delete b.url;
        } catch (e) {
          // 单张图片下载失败不阻断整体导出，仅丢弃该图片
          b.failed = true;
        }
        done++;
        if (done % 5 === 0 || done === imageBlocks.length) {
          await status(tabId, 'running', `正在下载图片 ${done}/${imageBlocks.length}…`);
        }
      }));
    }
    const cleanBlocks = blocks.filter(b => b && !(b.type === 'image' && (b.failed || !b.data)));
    const imgOk = cleanBlocks.filter(b => b.type === 'image').length;
    let diagInfo = '';
    if (diag) {
      diagInfo = `（页面共 ${diag.imgTotal} 张图）`;
      if (diag.imgTotal > 0 && imgOk === 0) {
        diagInfo = `（页面有 ${diag.imgTotal} 张图但都未导出，可能是图片地址或防盗链问题）`;
      }
    }

    await status(tabId, 'running', `正文 ${cleanBlocks.length} 块、图片 ${imgOk} 张${diagInfo}，正在生成 ${kindLabel}…`);
    await offscreenReady();
    const result = await chrome.runtime.sendMessage({
      target: 'wx-capture-offscreen', action: genAction, title, blocks: cleanBlocks
    });
    if (!result?.ok || !result.url || !result.key) throw new Error(result?.error || `生成 ${kindLabel} 失败`);
    const date = new Date();
    const stamp = `${date.getFullYear()}${String(date.getMonth()+1).padStart(2,'0')}${String(date.getDate()).padStart(2,'0')}_${String(date.getHours()).padStart(2,'0')}${String(date.getMinutes()).padStart(2,'0')}`;
    const name = safeFileName(title);
    const filename = `公众号长截图/${stamp}_${name}${ext}`;
    try {
      const id = await chrome.downloads.download({ url: result.url, filename, conflictAction: 'uniquify', saveAs: false });
      if (!Number.isInteger(id)) throw new Error('下载任务未创建');
      const item = await waitDownload(id);
      if (item?.state !== 'complete') throw new Error(`下载未完成：${item?.error || '未知原因'}`);
    } finally {
      await chrome.runtime.sendMessage({ target: 'wx-capture-offscreen', action: 'REVOKE_URL', key: result.key }).catch(() => {});
    }
    await status(tabId, 'done', `完成！${kindLabel}已保存，含图片 ${imgOk} 张${diagInfo}。`);
  } catch (error) {
    await status(tabId, 'error', `导出失败：${error.message || error}`);
  } finally {
    if (initialized) await chrome.tabs.sendMessage(tabId, { type: 'WX_SCREENSHOT_CONTENT', action: 'RESTORE' }).catch(() => {});
    activeCapture = null;
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'EXPORT_DOCX' || message.type === 'EXPORT_HTML') {
    const { tabId, mode } = message;
    if (!Number.isInteger(tabId)) { sendResponse({ ok: false, error: '无效的标签页参数' }); return false; }
    if (activeCapture) { sendResponse({ ok: false, error: '还有任务正在运行，请完成后再试' }); return false; }
    activeCapture = { tabId, mode };
    sendResponse({ ok: true });
    runExport(tabId, mode, message.type === 'EXPORT_HTML' ? 'html' : 'docx');
    return false;
  }
  if (message.type !== 'START_CAPTURE') return false;
  const { tabId, mode } = message;
  if (!Number.isInteger(tabId) || !['auto', 'carousel', 'smart', 'full'].includes(mode)) {
    sendResponse({ ok: false, error: '无效的截图参数' });
    return false;
  }
  if (activeCapture) {
    sendResponse({ ok: false, error: '还有截图任务正在运行，请完成后再试' });
    return false;
  }
  activeCapture = { tabId, mode };
  sendResponse({ ok: true });
  runCapture(tabId, mode);
  return false;
});
