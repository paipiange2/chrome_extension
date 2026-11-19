const assemblies = new Map();
const blobs = new Map();
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.target !== 'wx-capture-offscreen') return false;
  if (message.action === 'START_ASSEMBLY') {
    try {
      const { id, width, height } = message;
      if (typeof id !== 'string' || !id || !Number.isInteger(width) || !Number.isInteger(height) ||
          width < 1 || height < 1 || width > 12000 || height > 7200 || width * height > 24000000 || assemblies.has(id)) {
        throw new Error('创建长图画布失败：尺寸、任务 ID 不正确或画布过大');
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) throw new Error('浏览器无法创建画布');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      assemblies.set(id, { canvas, ctx, painted: 0 });
      sendResponse({ ok: true });
    } catch (e) { sendResponse({ ok: false, error: e.message }); }
    return false;
  }
  if (message.action === 'PUT_TILE') {
    (async () => {
      const item = assemblies.get(message.id);
      if (!item) throw new Error('长图画布不存在');
      const { data, crop, destX, destY } = message;
      if (!crop || ![crop.x, crop.y, crop.width, crop.height, crop.viewportWidth, crop.viewportHeight, destX, destY].every(Number.isFinite) ||
          crop.width <= 0 || crop.height <= 0 || destX < 0 || destY < 0 ||
          destX + crop.width > item.canvas.width + 0.5 || destY + crop.height > item.canvas.height + 0.5) {
        throw new Error('拼接图片边界异常');
      }
      const response = await fetch(`data:image/png;base64,${data}`);
      const bitmap = await createImageBitmap(await response.blob());
      try {
        const scaleX = bitmap.width / crop.viewportWidth;
        const scaleY = bitmap.height / crop.viewportHeight;
        const sx = crop.x * scaleX, sy = crop.y * scaleY;
        const sw = crop.width * scaleX, sh = crop.height * scaleY;
        if (sx < -0.5 || sy < -0.5 || sx + sw > bitmap.width + 1 || sy + sh > bitmap.height + 1) {
          throw new Error(`截图裁剪超出视口边界：${bitmap.width}x${bitmap.height}`);
        }
        item.ctx.drawImage(bitmap, sx, sy, sw, sh, destX, destY, crop.width, crop.height);
        item.painted += crop.width * crop.height;
      } finally { bitmap.close(); }
      sendResponse({ ok: true });
    })().catch(e => sendResponse({ ok: false, error: e.message }));
    return true;
  }
  if (message.action === 'FINISH_ASSEMBLY') {
    (async () => {
      const item = assemblies.get(message.id);
      if (!item) throw new Error('长图画布不存在');
      if (!item.painted) throw new Error('没有截取到任何画面');
      const blob = await new Promise((resolve, reject) => item.canvas.toBlob(v => v ? resolve(v) : reject(new Error('PNG 编码失败')), 'image/png'));
      const key = crypto.randomUUID();
      const url = URL.createObjectURL(blob);
      blobs.set(key, url);
      assemblies.delete(message.id);
      item.canvas.width = 0;
      item.canvas.height = 0;
      sendResponse({ ok: true, key, url });
    })().catch(e => sendResponse({ ok: false, error: e.message }));
    return true;
  }
  if (message.action === 'ABORT_ASSEMBLY') {
    const item = assemblies.get(message.id);
    if (item) { item.canvas.width = 0; item.canvas.height = 0; assemblies.delete(message.id); }
    sendResponse({ok:true});
    return false;
  }
  if (message.action === 'CREATE_URL') {
    (async () => {
      // Blob URL must be created in a document: MV3 service workers cannot call URL.createObjectURL.
      const mimeType = message.mimeType || 'image/png';
      let blob;
      if (mimeType.startsWith('text/')) blob = new Blob([message.data], { type: mimeType });
      else {
        const response = await fetch(`data:${mimeType};base64,${message.data}`);
        blob = await response.blob();
      }
      const key = crypto.randomUUID();
      const url = URL.createObjectURL(blob);
      blobs.set(key, url);
      sendResponse({ ok: true, key, url });
    })().catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message.action === 'REVOKE_URL') {
    const url = blobs.get(message.key);
    if (url) {
      URL.revokeObjectURL(url);
      blobs.delete(message.key);
    }
    sendResponse({ ok: true });
  }
  return false;
});
