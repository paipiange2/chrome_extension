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
        // 容差放宽到 2px，兼容 DPR 取整与滚动条导致的细微差异
        if (sx < -2 || sy < -2 || sx + sw > bitmap.width + 2 || sy + sh > bitmap.height + 2) {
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
  if (message.action === 'GENERATE_DOCX') {
    (async () => {
      const { title, blocks } = message;
      if (!Array.isArray(blocks) || blocks.length === 0) throw new Error('没有可导出的正文内容');
      const docx = globalThis.docx;
      if (!docx || typeof docx.Document !== 'function') throw new Error('Word 文档组件未加载');
      const { Document, Packer, Paragraph, TextRun, HeadingLevel, ImageRun, AlignmentType, convertInchesToTwip } = docx;

      // 内容宽度（可用宽度），图片按比例缩放适配
      const CONTENT_WIDTH = 560;   // 逻辑像素
      const MAX_IMG_WIDTH = 560;
      const MAX_IMG_HEIGHT = 720;

      function fitImage(w, h) {
        if (!w || !h) return { width: MAX_IMG_WIDTH, height: MAX_IMG_HEIGHT / 2 };
        const scale = Math.min(MAX_IMG_WIDTH / w, MAX_IMG_HEIGHT / h, 1);
        return { width: Math.round(w * scale), height: Math.round(h * scale) };
      }

      const children = [];
      if (title) {
        children.push(new Paragraph({
          heading: HeadingLevel.TITLE,
          alignment: AlignmentType.CENTER,
          spacing: { after: convertInchesToTwip(0.2) },
          children: [new TextRun({ text: String(title).slice(0, 200), bold: true })]
        }));
      }

      for (const block of blocks) {
        if (!block) continue;
        if (block.type === 'image') {
          const { width, height } = fitImage(block.width, block.height);
          try {
            children.push(new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: convertInchesToTwip(0.08), after: convertInchesToTwip(0.08) },
              children: [new ImageRun({
                data: typeof block.data === 'string' ? base64ToBytes(block.data) : block.data,
                transformation: { width, height }
              })]
            }));
          } catch (_) { /* 跳过无法内嵌的图片 */ }
        } else if (block.type === 'heading') {
          children.push(new Paragraph({
            heading: HeadingLevel.HEADING_2,
            spacing: { before: convertInchesToTwip(0.2), after: convertInchesToTwip(0.1) },
            children: [new TextRun({ text: String(block.text || '').slice(0, 300), bold: true })]
          }));
        } else if (block.type === 'text') {
          const text = String(block.text || '').replace(/\r\n/g, '\n').trim();
          if (!text) continue;
          for (const line of text.split('\n')) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            children.push(new Paragraph({
              spacing: { after: convertInchesToTwip(0.1), line: 300 },
              children: [new TextRun({ text: trimmed.slice(0, 5000), size: 24 })]
            }));
          }
        }
      }
      if (!children.length) throw new Error('正文内容为空，无法生成 Word 文档');
      const doc = new Document({
        creator: '公众号一键长截图',
        title: String(title || '公众号文章').slice(0, 120),
        styles: {
          default: {
            document: { run: { font: 'Microsoft YaHei', size: 24 } }
          }
        },
        sections: [{
          properties: {
            page: { margin: { top: convertInchesToTwip(1), bottom: convertInchesToTwip(1), left: convertInchesToTwip(1), right: convertInchesToTwip(1) } }
          },
          children
        }]
      });
      const blob = await Packer.toBlob(doc);
      const key = crypto.randomUUID();
      const url = URL.createObjectURL(blob);
      blobs.set(key, url);
      sendResponse({ ok: true, key, url });
    })().catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message.action === 'GENERATE_HTML') {
    (async () => {
      const { title, blocks } = message;
      if (!Array.isArray(blocks) || blocks.length === 0) throw new Error('没有可导出的正文内容');
      const esc = (s) => String(s == null ? '' : s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

      const parts = [];
      if (title) parts.push(`<h1>${esc(String(title).slice(0, 200))}</h1>`);
      let imgCount = 0;
      for (const block of blocks) {
        if (!block) continue;
        if (block.type === 'image') {
          if (!block.data) continue;
          const mime = /^iVBOR/.test(block.data) ? 'image/png'
            : /^\/9j\//.test(block.data) ? 'image/jpeg'
            : /^R0lGOD/.test(block.data) ? 'image/gif'
            : 'image/png';
          parts.push(`<figure><img src="data:${mime};base64,${block.data}" alt="" loading="lazy"></figure>`);
          imgCount++;
        } else if (block.type === 'heading') {
          parts.push(`<h2>${esc(String(block.text || '').slice(0, 300))}</h2>`);
        } else if (block.type === 'text') {
          const text = String(block.text || '').replace(/\r\n/g, '\n').trim();
          if (!text) continue;
          for (const line of text.split('\n')) {
            const t = line.trim();
            if (!t) continue;
            parts.push(`<p>${esc(t.slice(0, 5000))}</p>`);
          }
        }
      }
      if (!parts.length) throw new Error('正文内容为空，无法生成 HTML');

      const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(String(title || '公众号文章').slice(0, 120))}</title>
<style>
:root{color:#222;background:#fff}
*{box-sizing:border-box}
body{margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;line-height:1.85;color:#333;background:#fff}
.wrap{max-width:720px;margin:0 auto;padding:32px 20px 64px}
h1{font-size:26px;line-height:1.4;margin:0 0 24px;font-weight:700;text-align:center}
h2{font-size:20px;line-height:1.5;margin:32px 0 16px;font-weight:700}
p{margin:0 0 18px;font-size:16px;text-align:justify}
figure{margin:20px auto;text-align:center}
figure img{max-width:100%;height:auto;border-radius:6px;display:inline-block}
</style>
</head>
<body>
<div class="wrap">
${parts.join('\n')}
</div>
</body>
</html>`;

      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const key = crypto.randomUUID();
      const url = URL.createObjectURL(blob);
      blobs.set(key, url);
      sendResponse({ ok: true, key, url, imgCount });
    })().catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  return false;
});

function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
