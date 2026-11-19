// Content script is injected only after user clicks the extension.
(() => {
  if (globalThis.__wechatScreenshotInjected) return;
  globalThis.__wechatScreenshotInjected = true;

  let savedState = null;
  let gallery = null;
  let articleBounds = null;
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  const docHeight = () => Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight || 0);
  const docWidth = () => Math.max(document.documentElement.scrollWidth, document.body?.scrollWidth || 0);
  const visible = node => {
    if (!(node instanceof Element)) return false;
    const r = node.getBoundingClientRect();
    const st = getComputedStyle(node);
    return r.width > 0 && r.height > 0 && st.display !== 'none' && st.visibility !== 'hidden' && Number(st.opacity) !== 0;
  };
  const imageUrl = node => {
    const bg = getComputedStyle(node).backgroundImage;
    return (bg && bg !== 'none') || node.querySelector('img, picture img') || node.hasAttribute('data-src');
  };
  const getTitle = () => document.querySelector('#activity-name')?.textContent?.trim()
    || document.querySelector('meta[property="og:title"]')?.getAttribute('content')?.trim()
    || document.querySelector('h1')?.textContent?.trim() || document.title || '公众号内容';

  function findMainContent() {
    const selectors = [
      '#js_article .rich_media_area_primary', '.rich_media_area_primary',
      '.rich_media_area_primary_inner', '.rich_media', '#js_article',
      '.rich_media_content', '#js_content', '[class*="picture_page"]',
      '[class*="picture-wrap"]', 'article', 'main', '[role="main"]'
    ];
    for (const selector of selectors) {
      const element = document.querySelector(selector);
      if (!element || !visible(element)) continue;
      const rect = element.getBoundingClientRect();
      if (rect.width >= 200 && rect.height >= 100) return element;
    }
    return null;
  }

  function eagerLoadImages() {
    for (const img of document.images) {
      try {
        img.loading = 'eager';
        const source = ['data-src', 'data-original', 'data-actualsrc', 'data-lazy-src']
          .map(a => img.getAttribute(a))
          .find(v => v && /^(https?:\/\/|\/\/|data:image\/|\/(?!\/)|\.\/)/.test(v));
        const current = img.getAttribute('src') || '';
        if (source && (!current || current.startsWith('data:image/') || current === 'about:blank')) img.src = source;
      } catch (_) { /* don't abort entire run for a blocked image */ }
    }
  }

  // Locate thumbnail strips (typically ol > li backgrounds on WeChat picture pages).
  // Restrict by dimensions and image contents to avoid mistaking normal article lists for galleries.
  function detectGallery() {
    const containers = [...document.querySelectorAll('ol, ul, [class*="thumbnail"], [class*="thumb-list"], [class*="thumbs"], [class*="indicator"], [class*="pagination"]')];
    const candidates = [];
    for (const container of containers) {
      if (!visible(container)) continue;
      const items = [...container.children].filter(el => el instanceof Element);
      if (items.length < 2 || items.length > 30) continue;
      const sizes = items.map(el => el.getBoundingClientRect());
      const good = items.filter((el, i) => {
        const r = sizes[i];
        return r.width >= 20 && r.width <= 230 && r.height >= 18 && r.height <= 230 && imageUrl(el);
      });
      if (good.length < 2 || good.length < items.length * .65) continue;
      const first = sizes[0], last = sizes[sizes.length - 1];
      const horizontal = Math.abs(first.top - last.top) <= 50 || container.scrollWidth > container.clientWidth + 40;
      if (!horizontal) continue;
      const rect = container.getBoundingClientRect();
      if (rect.width < 100) continue;
      candidates.push({ container, items, score: good.length * 15 + Math.min(rect.width, 700) / 25 });
    }
    candidates.sort((a, b) => b.score - a.score);
    for (const choice of candidates) {
      const main = findSlideImage(choice.container);
      if (main) return { ...choice, main, activeIndex: getActiveIndex(choice.items), initialIndex: getActiveIndex(choice.items) };
    }
    return null;
  }

  function getActiveIndex(items) {
    let idx = items.findIndex(el => el.matches('[aria-selected="true"], [aria-current="true"], .active, .current, .selected, .on, .swiper-pagination-bullet-active') ||
      /(^|\s)(active|current|selected|on)(\s|$)/.test(el.className?.baseVal || el.className || ''));
    if (idx === -1) idx = items.findIndex(el => el.querySelector('[aria-selected="true"], .active, .current, .selected, .on'));
    return Math.max(0, idx);
  }

  // Find the large rendered slide, excluding any pictures inside the thumbnail strip.
  function findSlideImage(strip) {
    const elements = [...document.querySelectorAll('img, canvas, [style*="background-image"], [class*="slide"], [class*="swiper"], [class*="picture"], [class*="photo"]')];
    let best = null;
    for (const el of elements) {
      if (strip.contains(el) || !visible(el) || el.closest('[aria-hidden="true"]')) continue;
      const r = el.getBoundingClientRect();
      if (r.right < 0 || r.left > innerWidth || r.bottom < 0 || r.top > innerHeight * 2) continue;
      if (r.width < 180 || r.height < 180 || r.width > 1400 || r.height > 3000) continue;
      const isImage = el.matches('img, canvas') || getComputedStyle(el).backgroundImage !== 'none';
      if (!isImage) continue;
      // Prefer a distinct large image above (or beside) the thumbnails.
      const thumb = strip.getBoundingClientRect();
      const distance = Math.abs((r.left + r.right) / 2 - (thumb.left + thumb.right) / 2);
      const vertical = r.top < thumb.bottom + 250;
      const inWeChatGallery = !!el.closest('#page_top_area');
      const score = r.width * r.height / 1200 - distance / 8 + (vertical ? 90 : 0) + (inWeChatGallery ? 220 : 0);
      if (!best || score > best.score) best = { el, score };
    }
    return best?.el || null;
  }

  function screenshotBounds(mode) {
    const target = mode === 'smart' ? findMainContent() : null;
    const fullWidth = docWidth(), fullHeight = docHeight();
    if (!target) return { x: 0, y: 0, width: fullWidth, height: fullHeight, kind: 'whole-page' };
    const r = target.getBoundingClientRect();
    const x = Math.max(0, Math.floor(r.left + scrollX));
    const y = Math.max(0, Math.floor(r.top + scrollY));
    return { x, y, width: Math.max(1, Math.min(fullWidth - x, Math.ceil(r.width))),
      height: Math.max(1, Math.min(fullHeight - y, Math.ceil(Math.max(r.height, target.scrollHeight)))), kind: 'article' };
  }

  function galleryClip() {
    if (!gallery) throw new Error('未识别到贴图列表');
    const el = findSlideImage(gallery.container) || gallery.main;
    if (!el || !visible(el)) throw new Error('无法找到当前大图，请切换到第一张再重试');
    const r = el.getBoundingClientRect();
    const x = Math.max(0, Math.floor(r.left + scrollX));
    const y = Math.max(0, Math.floor(r.top + scrollY));
    return { x, y, width: Math.min(docWidth() - x, Math.ceil(r.width)), height: Math.min(docHeight() - y, Math.ceil(r.height)) };
  }

  function galleryText() {
    const selectors = [
      '#js_image_desc', '[class*="picture_page"] [class*="desc"]', '[class*="picture"] [class*="desc"]',
      '#js_content', '.rich_media_content', '[class*="article_desc"]', '[class*="article_content"]',
      '[class*="content_area"]', '[class*="detail_content"]', '[class*="desc_content"]'
    ];
    for (const selector of selectors) {
      const el = document.querySelector(selector);
      if (el && !gallery?.container.contains(el)) {
        const text = (el.innerText || '').trim();
        if (text.length >= 20 && text.length < 15000) return text;
      }
    }
    // Generic fallback: find the longest coherent text block near the slide.
    const container = gallery?.container;
    let best = '';
    for (const el of document.querySelectorAll('article, main, section, [class*="content"], [class*="description"]')) {
      if (!visible(el) || container?.contains(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 220 || r.width > 1500) continue;
      const text = (el.innerText || '').trim();
      if (text.length >= 40 && text.length < 8000 && text.length > best.length) best = text;
    }
    return best;
  }

  async function gallerySelect(index) {
    if (!gallery) throw new Error('未识别到横向贴图');
    if (!Number.isInteger(index) || index < 0 || index >= gallery.items.length) throw new Error('贴图序号超出范围');
    const item = gallery.items[index];
    item.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    // Real click also works for delegated WeChat handlers; mouse click, not CSS transform.
    (item.querySelector('a, button, img') || item).click();
    gallery.activeIndex = index;
    await pause(480);
    eagerLoadImages();
    const el = findSlideImage(gallery.container) || gallery.main;
    if (el instanceof HTMLImageElement && !el.complete) {
      await Promise.race([el.decode().catch(() => {}), pause(1300)]);
    }
    await pause(170);
    return { clip: galleryClip(), index };
  }

  async function prepare(mode) {
    if (savedState) throw new Error('页面已在截图中');
    savedState = { x: scrollX, y: scrollY, htmlScroll: document.documentElement.style.scrollBehavior,
      bodyScroll: document.body?.style.scrollBehavior || '' };
    document.documentElement.style.scrollBehavior = 'auto';
    if (document.body) document.body.style.scrollBehavior = 'auto';
    try {
      articleBounds = null;
      eagerLoadImages();
      gallery = mode === 'full' || mode === 'smart' ? null : detectGallery();
      if (mode === 'carousel' && !gallery) throw new Error('没有找到横向贴图缩略图；请打开贴图详情页，或选「文章长截图」');
      if (gallery) {
        return { kind: 'carousel', title: getTitle(), count: gallery.items.length,
          initialIndex: gallery.initialIndex, text: galleryText(), url: location.href };
      }
      const jump = Math.max(400, Math.round(innerHeight * .82));
      for (let pos = 0, i = 0; i < 260; i++, pos += jump) {
        const max = Math.min(docHeight(), 170000);
        window.scrollTo(0, Math.min(pos, Math.max(0, max - innerHeight)));
        await pause(110);
        eagerLoadImages();
        if (pos + innerHeight >= max) break;
      }
      await pause(450);
      const imgs = [...document.images].filter(img => !img.complete);
      await Promise.race([Promise.allSettled(imgs.map(img => img.decode().catch(() => {}))), pause(2200)]);
      window.scrollTo(0, 0);
      await pause(220);
      articleBounds = screenshotBounds(mode === 'full' ? 'full' : 'smart');
      return { kind: 'article', bounds: articleBounds, title: getTitle(), url: location.href };
    } catch (error) { await restore(); throw error; }
  }

  // Take a *visible viewport* screenshot after physically moving the page.
  // Unlike CDP off-viewport clips, this works for layouts whose pixels are only
  // rasterized near the visible viewport (lazy-rendered / dynamic articles).
  async function scrollTile(offsetY, offsetX = 0) {
    if (!savedState || !articleBounds) throw new Error('尚未准备好文章截图');
    if (!Number.isFinite(offsetY) || !Number.isFinite(offsetX) || offsetY < 0 || offsetX < 0) {
      throw new Error('无效的滚动位置');
    }
    const desiredY = articleBounds.y + offsetY;
    const desiredX = articleBounds.x + offsetX;
    // Keep the target below sticky page headers whenever scrolling is possible.
    const safeTop = Math.min(110, Math.floor(innerHeight * 0.15));
    const safeLeft = 0;
    window.scrollTo({left: Math.max(0, desiredX - safeLeft), top: Math.max(0, desiredY - safeTop), behavior: 'instant'});
    await pause(125);
    const sourceX = desiredX - scrollX;
    const sourceY = desiredY - scrollY;
    const availableWidth = Math.min(articleBounds.width - offsetX, innerWidth - sourceX);
    const availableHeight = Math.min(articleBounds.height - offsetY, innerHeight - sourceY);
    if (![sourceX, sourceY, availableWidth, availableHeight].every(Number.isFinite) ||
      sourceX < -0.5 || sourceY < -0.5 || availableWidth < 1 || availableHeight < 1) {
      throw new Error(`网页没有滚动到正文第 ${Math.round(offsetY)}px；当前滚动位置 ${Math.round(scrollY)}px。可能是内嵌滚动区域。`);
    }
    eagerLoadImages();
    // Image decode waits are bounded so a blocked request cannot stall capture.
    const pending = [...document.images].filter(img => {
      const r = img.getBoundingClientRect();
      return r.top < innerHeight && r.bottom > 0 && !img.complete;
    });
    if (pending.length) await Promise.race([Promise.allSettled(pending.map(i => i.decode().catch(() => {}))), pause(1100)]);
    // Allow the compositor two rendering frames after the last scroll/lazy-image change.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await pause(75);
    const probeX = Math.max(5, Math.min(innerWidth - 5, sourceX + Math.min(200, availableWidth / 2)));
    const probeY = Math.max(5, Math.min(innerHeight - 5, sourceY + Math.min(250, availableHeight * 0.55)));
    const hit = document.elementFromPoint(probeX, probeY);
    const anchor = hit?.closest('p,li,h1,h2,h3,figure,section,article,img') || hit;
    const visualSignature = anchor ? `${anchor.tagName}:${(anchor instanceof HTMLImageElement ? anchor.currentSrc : anchor.textContent || '').trim().slice(0, 120)}` : '';
    return { sourceX: Math.max(0, sourceX), sourceY: Math.max(0, sourceY), visualSignature,
      availableWidth: Math.floor(availableWidth + 0.001), availableHeight: Math.floor(availableHeight + 0.001),
      viewportWidth: innerWidth, viewportHeight: innerHeight,
      scrollX, scrollY, targetX: desiredX, targetY: desiredY };
  }

  async function restore() {
    if (!savedState) return;
    const prior = savedState;
    savedState = null;
    if (gallery && gallery.activeIndex !== gallery.initialIndex) {
      try { await gallerySelect(gallery.initialIndex); } catch (_) { /* best effort */ }
    }
    gallery = null;
    articleBounds = null;
    window.scrollTo({ left: prior.x, top: prior.y, behavior: 'instant' });
    document.documentElement.style.scrollBehavior = prior.htmlScroll;
    if (document.body) document.body.style.scrollBehavior = prior.bodyScroll;
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type !== 'WX_SCREENSHOT_CONTENT') return false;
    const action = msg.action;
    if (action === 'PREPARE' || action === 'CAROUSEL_SELECT' || action === 'SCROLL_TILE' || action === 'RESTORE') {
      const task = action === 'PREPARE' ? prepare(msg.mode)
        : action === 'CAROUSEL_SELECT' ? gallerySelect(msg.index)
        : action === 'SCROLL_TILE' ? scrollTile(msg.offsetY, msg.offsetX) : restore();
      Promise.resolve(task).then(data => sendResponse({ ok: true, data })).catch(e => sendResponse({ ok: false, error: e.message }));
      return true;
    }
    return false;
  });
})();
