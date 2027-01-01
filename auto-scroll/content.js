(() => {
  if (window.__AUTO_SCROLLER_INITIALIZED__) return;
  window.__AUTO_SCROLLER_INITIALIZED__ = true;

  let state = {
    isRunning: false,
    currentPage: 0,
    totalPages: 100,
    intervalSec: 4,
    nextIntervalSec: null,
    timerId: null
  };

  let hudElement = null;

  function createHud() {
    if (hudElement) return;
    hudElement = document.createElement('div');
    hudElement.id = '__auto_scroll_hud__';
    Object.assign(hudElement.style, {
      position: 'fixed',
      bottom: '24px',
      right: '24px',
      zIndex: '2147483647',
      background: 'rgba(15, 23, 42, 0.85)',
      color: '#fff',
      padding: '8px 14px',
      borderRadius: '20px',
      boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
      fontSize: '13px',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      display: 'flex',
      alignItems: 'center',
      gap: '10px',
      backdropFilter: 'blur(4px)',
      userSelect: 'none'
    });

    const infoSpan = document.createElement('span');
    infoSpan.id = '__auto_scroll_info__';
    infoSpan.textContent = `下拉中: ${state.currentPage} / ${state.totalPages}`;

    const stopBtn = document.createElement('button');
    stopBtn.textContent = '停止';
    Object.assign(stopBtn.style, {
      background: '#ef4444',
      color: '#fff',
      border: 'none',
      borderRadius: '12px',
      padding: '2px 10px',
      cursor: 'pointer',
      fontSize: '12px',
      lineHeight: '18px'
    });

    stopBtn.addEventListener('click', () => {
      stopScrolling();
    });

    hudElement.appendChild(infoSpan);
    hudElement.appendChild(stopBtn);
    document.body.appendChild(hudElement);
  }

  function updateHud(text) {
    if (!hudElement) return;
    const infoSpan = hudElement.querySelector('#__auto_scroll_info__');
    if (infoSpan) {
      infoSpan.textContent = text || `下拉中: ${state.currentPage} / ${state.totalPages}`;
    }
  }

  function removeHud(delay = 0) {
    if (!hudElement) return;
    if (delay > 0) {
      setTimeout(() => {
        if (hudElement && !state.isRunning) {
          hudElement.remove();
          hudElement = null;
        }
      }, delay);
    } else {
      hudElement.remove();
      hudElement = null;
    }
  }

  function doScroll() {
    const scrollAmount = window.innerHeight * 0.85;
    const prevY = window.scrollY || document.documentElement.scrollTop;
    window.scrollBy({ top: scrollAmount, behavior: 'smooth' });

    // Fallback if window.scrollBy didn't change position (custom scrollable containers)
    requestAnimationFrame(() => {
      const currentY = window.scrollY || document.documentElement.scrollTop;
      if (currentY === prevY && document.scrollingElement) {
        document.scrollingElement.scrollTop += scrollAmount;
      }
    });
  }

  function getRandomJitterInterval(baseSec) {
    // 每次上下浮动 1-3 秒
    const sign = Math.random() < 0.5 ? -1 : 1;
    const jitter = 1 + Math.random() * 2; // 1.0 ~ 3.0 秒
    const actual = baseSec + sign * jitter;
    return Math.max(0.5, Math.round(actual * 10) / 10);
  }

  function step() {
    if (!state.isRunning) return;

    doScroll();
    state.currentPage += 1;

    if (state.currentPage >= state.totalPages) {
      updateHud(`已完成全部 ${state.totalPages} 页`);
      stopScrolling(false);
      removeHud(2500);
      return;
    }

    const nextSec = getRandomJitterInterval(state.intervalSec);
    state.nextIntervalSec = nextSec;
    updateHud(`下拉中: ${state.currentPage} / ${state.totalPages} (${nextSec}s后翻页)`);
    state.timerId = setTimeout(step, nextSec * 1000);
  }

  function startScrolling(totalPages, intervalSec) {
    stopScrolling(true);

    state.isRunning = true;
    state.currentPage = 0;
    state.totalPages = totalPages;
    state.intervalSec = intervalSec;

    createHud();
    step(); // Immediate first scroll
  }

  function stopScrolling(immediateClean = true) {
    if (state.timerId) {
      clearTimeout(state.timerId);
      state.timerId = null;
    }
    state.isRunning = false;
    state.nextIntervalSec = null;
    if (immediateClean) {
      removeHud();
    }
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    function buildResponse() {
      return {
        isRunning: state.isRunning,
        currentPage: state.currentPage,
        totalPages: state.totalPages,
        intervalSec: state.intervalSec,
        nextIntervalSec: state.nextIntervalSec
      };
    }

    if (msg.action === 'ping') {
      sendResponse({ status: 'ok' });
    } else if (msg.action === 'start') {
      startScrolling(msg.totalPages, msg.intervalSec);
      sendResponse(buildResponse());
    } else if (msg.action === 'stop') {
      stopScrolling(true);
      sendResponse(buildResponse());
    } else if (msg.action === 'getStatus') {
      sendResponse(buildResponse());
    }
    return true;
  });
})();
