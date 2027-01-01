(function () {
  "use strict";

  const STORAGE_KEY = "cookieImporterPrefs";
  const DEFAULT_PREFS = {
    activeTab: "get",
    targetUrl: "",
    clearBeforeImport: false,
    shareSubdomains: true,
    overrideDomain: false,
    autoRefresh: true
  };

  const FORMAT_LABELS = {
    "json-array": "JSON 数组",
    "json-wrapper": "JSON cookies 对象",
    "json-single": "单个 JSON Cookie",
    "json-map": "JSON 键值映射",
    netscape: "Netscape cookies.txt",
    "header-string": "Cookie 字符串"
  };

  let clearConfirmTimer = null;
  let activeContext = { tab: null, storeId: undefined, isIncognito: false };
  let currentTab = "get";

  function el(id) {
    return document.getElementById(id);
  }

  function showImportStatus(type, message) {
    const box = el("importStatus");
    box.className = "status " + type;
    box.style.display = "block";
    box.textContent = message;
  }

  function hideImportStatus() {
    const box = el("importStatus");
    box.className = "status";
    box.style.display = "none";
    box.textContent = "";
  }

  function switchTab(tabName) {
    currentTab = tabName === "import" ? "import" : "get";
    const isImport = currentTab === "import";

    el("tabBtnGet").classList.toggle("active", !isImport);
    el("tabBtnImport").classList.toggle("active", isImport);
    el("panelGet").style.display = isImport ? "none" : "block";
    el("panelImport").style.display = isImport ? "block" : "none";

    if (isImport) {
      refreshCookieCount();
    }
  }

  function getOptionsFromUI() {
    return {
      activeTab: currentTab,
      targetUrl: el("importTargetUrl").value.trim(),
      clearBeforeImport: el("clearBeforeImport").checked,
      shareSubdomains: el("shareSubdomains").checked,
      overrideDomain: el("overrideDomain").checked,
      autoRefresh: el("autoRefresh").checked
    };
  }

  async function savePrefs() {
    const prefs = getOptionsFromUI();
    try {
      await chrome.storage.local.set({ [STORAGE_KEY]: prefs });
    } catch (e) {
      // Ignore storage failures
    }
  }

  async function loadPrefs() {
    try {
      const data = await chrome.storage.local.get(STORAGE_KEY);
      const saved = Object.assign({}, DEFAULT_PREFS, data[STORAGE_KEY] || {});
      el("importTargetUrl").value = saved.targetUrl || "";
      el("clearBeforeImport").checked = Boolean(saved.clearBeforeImport);
      el("shareSubdomains").checked = Boolean(saved.shareSubdomains);
      el("overrideDomain").checked = Boolean(saved.overrideDomain);
      el("autoRefresh").checked = Boolean(saved.autoRefresh);
      switchTab(saved.activeTab || "get");
    } catch (e) {
      el("importTargetUrl").value = DEFAULT_PREFS.targetUrl;
      switchTab("get");
    }
    syncPresetButtons();
  }

  function syncPresetButtons() {
    const norm = CookieParser.normalizeTargetUrl(el("importTargetUrl").value);
    const tabNorm =
      activeContext.tab && activeContext.tab.url
        ? CookieParser.normalizeTargetUrl(activeContext.tab.url)
        : { ok: false };
    const isTab = norm.ok && tabNorm.ok && norm.hostname === tabNorm.hostname;
    el("presetTabBtn").classList.toggle("active", isTab);
  }

  async function refreshActiveContext() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const stores = await chrome.cookies.getAllCookieStores();
      const store = tab ? stores.find((s) => Array.isArray(s.tabIds) && s.tabIds.includes(tab.id)) : null;
      activeContext = {
        tab: tab || null,
        storeId: store ? store.id : undefined,
        isIncognito: Boolean(tab && tab.incognito)
      };
    } catch (e) {
      activeContext = { tab: null, storeId: undefined, isIncognito: false };
    }

    const storeBadge = el("storeBadge");
    storeBadge.textContent = activeContext.isIncognito ? "隐私窗口" : "普通窗口";
    storeBadge.classList.toggle("incognito", activeContext.isIncognito);
  }

  async function getSiteCookies(hostname) {
    const query = { domain: hostname };
    if (activeContext.storeId) {
      query.storeId = activeContext.storeId;
    }
    return chrome.cookies.getAll(query);
  }

  async function refreshCookieCount() {
    const badge = el("countBadge");
    const norm = CookieParser.normalizeTargetUrl(el("importTargetUrl").value);
    if (!norm.ok) {
      badge.textContent = "域名无效";
      return;
    }
    try {
      const list = await getSiteCookies(norm.hostname);
      badge.textContent = `${norm.hostname}: ${list.length} 条`;
    } catch (e) {
      badge.textContent = "读取失败";
    }
  }

  function updateLiveDetection() {
    const raw = el("importCookieInput").value;
    const infoEl = el("detectInfo");
    if (!raw.trim()) {
      infoEl.textContent = "等待输入 Cookie";
      infoEl.className = "";
      return;
    }
    const parsed = CookieParser.parseCookieInput(raw);
    if (!parsed.ok) {
      infoEl.textContent = parsed.error;
      infoEl.className = "detect-tag err";
      return;
    }
    const label = FORMAT_LABELS[parsed.format] || parsed.format;
    const warnSuffix = parsed.warnings.length ? `（${parsed.warnings.length} 条提示）` : "";
    infoEl.textContent = `已识别：${label} · ${parsed.cookies.length} 条${warnSuffix}`;
    infoEl.className = "detect-tag";
  }

  function formatFlags(c) {
    const flags = [];
    if (c.secure) flags.push("Secure");
    if (c.httpOnly) flags.push("HttpOnly");
    if (c.sameSite && c.sameSite !== "unspecified") flags.push(`SS:${c.sameSite}`);
    flags.push(c.expirationDate ? "持久" : "会话");
    return flags.join(" / ");
  }

  function renderImportTable(rows) {
    const wrap = el("importTableWrap");
    const tbody = el("importDetailBody");
    tbody.textContent = "";

    if (!rows || rows.length === 0) {
      wrap.style.display = "none";
      return;
    }

    rows.forEach((row) => {
      const tr = document.createElement("tr");

      const tdName = document.createElement("td");
      tdName.textContent = row.name;

      const tdVal = document.createElement("td");
      tdVal.className = "val-cell";
      tdVal.textContent = row.value;
      tdVal.title = row.value;

      const tdDomain = document.createElement("td");
      tdDomain.textContent = row.domain || "(host-only)";

      const tdFlags = document.createElement("td");
      tdFlags.className = "flags-cell";
      tdFlags.textContent = row.flags || "";

      const tdStatus = document.createElement("td");
      const span = document.createElement("span");
      span.className = row.statusClass || "tag-info";
      span.textContent = row.statusText || "";
      if (row.statusTitle) span.title = row.statusTitle;
      tdStatus.appendChild(span);

      tr.appendChild(tdName);
      tr.appendChild(tdVal);
      tr.appendChild(tdDomain);
      tr.appendChild(tdFlags);
      tr.appendChild(tdStatus);
      tbody.appendChild(tr);
    });

    wrap.style.display = "block";
  }

  async function clearTargetCookies(hostname) {
    const existing = await getSiteCookies(hostname);
    let removed = 0;
    let failed = 0;

    for (const c of existing) {
      const cleanDomain = (c.domain || hostname).replace(/^\.+/, "");
      const protocol = c.secure ? "https:" : "http:";
      const path = c.path || "/";
      const removeOpts = {
        url: `${protocol}//${cleanDomain}${path}`,
        name: c.name
      };
      if (activeContext.storeId) {
        removeOpts.storeId = activeContext.storeId;
      }
      try {
        const res = await chrome.cookies.remove(removeOpts);
        if (res) removed++;
        else failed++;
      } catch (e) {
        failed++;
      }
    }
    return { total: existing.length, removed, failed };
  }

  function isHostMatch(tabUrl, targetHost) {
    const norm = CookieParser.normalizeTargetUrl(tabUrl);
    if (!norm.ok) return false;
    return norm.hostname === targetHost || norm.hostname.endsWith("." + targetHost);
  }

  async function refreshOrOpenTarget(targetInfo) {
    try {
      if (activeContext.tab && activeContext.tab.url && isHostMatch(activeContext.tab.url, targetInfo.hostname)) {
        await chrome.tabs.reload(activeContext.tab.id);
        return "已刷新当前标签页";
      }

      const tabs = await chrome.tabs.query({ currentWindow: true });
      const matched = tabs.find((t) => t.url && isHostMatch(t.url, targetInfo.hostname));
      if (matched) {
        await chrome.tabs.update(matched.id, { active: true });
        await chrome.tabs.reload(matched.id);
        return `已切回并刷新 ${targetInfo.hostname} 标签页`;
      }

      await chrome.tabs.create({ url: targetInfo.url, active: true });
      return `已在新标签页打开 ${targetInfo.url}`;
    } catch (e) {
      return `自动刷新/打开页面失败：${e.message}`;
    }
  }

  async function copyToClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (e) {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
  }

  function handlePreview() {
    hideImportStatus();
    const opts = getOptionsFromUI();
    const parsed = CookieParser.parseCookieInput(el("importCookieInput").value);
    if (!parsed.ok) {
      showImportStatus("error", parsed.error);
      renderImportTable([]);
      return;
    }

    const built = CookieParser.buildChromeSetPayloads(parsed.cookies, {
      targetUrl: opts.targetUrl,
      shareSubdomains: opts.shareSubdomains,
      overrideDomain: opts.overrideDomain,
      storeId: activeContext.storeId
    });
    if (!built.ok) {
      showImportStatus("error", built.error);
      renderImportTable([]);
      return;
    }

    const rows = [];
    built.payloads.forEach((p) => {
      rows.push({
        name: p.name,
        value: p.value,
        domain: p.domain || new URL(p.url).hostname + " (host-only)",
        flags: formatFlags(p),
        statusText: "待写入",
        statusClass: "tag-info"
      });
    });
    built.skipped.forEach((s) => {
      rows.push({
        name: s.name,
        value: "",
        domain: "-",
        flags: "-",
        statusText: "跳过",
        statusClass: "tag-skip",
        statusTitle: s.reason
      });
    });

    renderImportTable(rows);
    const label = FORMAT_LABELS[parsed.format] || parsed.format;
    const msgLines = [
      `预览完成（${label}）：待写入 ${built.payloads.length} 条，跳过 ${built.skipped.length} 条，目标站点 ${built.target.origin}`
    ];
    const allWarnings = parsed.warnings.concat(built.warnings);
    if (allWarnings.length > 0) {
      msgLines.push("提示：" + allWarnings.slice(0, 3).join("；"));
    }
    showImportStatus(allWarnings.length || built.skipped.length ? "warning" : "success", msgLines.join("\n"));
  }

  async function handleImport() {
    hideImportStatus();
    const importBtn = el("importBtn");
    const opts = getOptionsFromUI();
    await savePrefs();

    const parsed = CookieParser.parseCookieInput(el("importCookieInput").value);
    if (!parsed.ok) {
      showImportStatus("error", parsed.error);
      return;
    }

    const built = CookieParser.buildChromeSetPayloads(parsed.cookies, {
      targetUrl: opts.targetUrl,
      shareSubdomains: opts.shareSubdomains,
      overrideDomain: opts.overrideDomain,
      storeId: activeContext.storeId
    });
    if (!built.ok) {
      showImportStatus("error", built.error);
      return;
    }
    if (built.payloads.length === 0) {
      const reasons = built.skipped.map((s) => `${s.name}: ${s.reason}`).slice(0, 3).join("；");
      showImportStatus("error", `没有可写入的 Cookie（已跳过 ${built.skipped.length} 条）。${reasons}`);
      return;
    }

    importBtn.disabled = true;
    importBtn.textContent = "正在导入...";

    try {
      let clearedNote = "";
      if (opts.clearBeforeImport) {
        const clr = await clearTargetCookies(built.target.hostname);
        clearedNote = `导入前已清空 ${clr.removed} 条旧 Cookie。`;
      }

      const rows = [];
      let okCount = 0;
      let failCount = 0;
      const failDetails = [];

      for (const payload of built.payloads) {
        const domainLabel = payload.domain || new URL(payload.url).hostname + " (host-only)";
        try {
          const result = await chrome.cookies.set(payload);
          if (result) {
            okCount++;
            rows.push({
              name: payload.name,
              value: payload.value,
              domain: result.domain || domainLabel,
              flags: formatFlags(payload),
              statusText: "成功",
              statusClass: "tag-ok"
            });
          } else {
            const reason = (chrome.runtime.lastError && chrome.runtime.lastError.message) || "浏览器拒绝写入";
            failCount++;
            failDetails.push(`${payload.name} (${reason})`);
            rows.push({
              name: payload.name,
              value: payload.value,
              domain: domainLabel,
              flags: formatFlags(payload),
              statusText: "失败",
              statusClass: "tag-fail",
              statusTitle: reason
            });
          }
        } catch (err) {
          const reason = err && err.message ? err.message : String(err);
          failCount++;
          failDetails.push(`${payload.name} (${reason})`);
          rows.push({
            name: payload.name,
            value: payload.value,
            domain: domainLabel,
            flags: formatFlags(payload),
            statusText: "失败",
            statusClass: "tag-fail",
            statusTitle: reason
          });
        }
      }

      built.skipped.forEach((s) => {
        rows.push({
          name: s.name,
          value: "",
          domain: "-",
          flags: "-",
          statusText: "跳过",
          statusClass: "tag-skip",
          statusTitle: s.reason
        });
      });

      renderImportTable(rows);
      await refreshCookieCount();

      let navNote = "";
      if (opts.autoRefresh && okCount > 0) {
        navNote = await refreshOrOpenTarget(built.target);
      }

      const lines = [
        `${clearedNote}导入完成：成功 ${okCount} 条，失败 ${failCount} 条，跳过 ${built.skipped.length} 条。`
      ];
      if (navNote) lines.push(navNote);
      if (failDetails.length > 0) {
        lines.push("失败原因：" + failDetails.slice(0, 3).join("；"));
      }
      const allWarnings = parsed.warnings.concat(built.warnings);
      if (allWarnings.length > 0) {
        lines.push("提示：" + allWarnings.slice(0, 2).join("；"));
      }

      const statusType = okCount === 0 ? "error" : failCount > 0 || built.skipped.length > 0 ? "warning" : "success";
      showImportStatus(statusType, lines.join("\n"));
    } finally {
      importBtn.disabled = false;
      importBtn.textContent = "一键导入 Cookie";
    }
  }

  async function handleInspectCurrent() {
    hideImportStatus();
    const norm = CookieParser.normalizeTargetUrl(el("importTargetUrl").value);
    if (!norm.ok) {
      showImportStatus("error", norm.error);
      return;
    }
    try {
      const list = await getSiteCookies(norm.hostname);
      await refreshCookieCount();
      if (list.length === 0) {
        renderImportTable([]);
        showImportStatus("warning", `${norm.hostname} 当前没有已存储的 Cookie`);
        return;
      }
      const rows = list.map((c) => ({
        name: c.name,
        value: c.value,
        domain: c.hostOnly ? `${c.domain} (host-only)` : c.domain,
        flags: formatFlags(c),
        statusText: "已生效",
        statusClass: "tag-ok"
      }));
      renderImportTable(rows);
      showImportStatus("success", `当前 ${norm.hostname} 共读取到 ${list.length} 条 Cookie`);
    } catch (e) {
      showImportStatus("error", "读取 Cookie 失败：" + e.message);
    }
  }

  async function handleExport(mode) {
    hideImportStatus();
    const norm = CookieParser.normalizeTargetUrl(el("importTargetUrl").value);
    if (!norm.ok) {
      showImportStatus("error", norm.error);
      return;
    }
    try {
      const list = await getSiteCookies(norm.hostname);
      if (list.length === 0) {
        showImportStatus("warning", `${norm.hostname} 当前没有可导出的 Cookie`);
        return;
      }
      const text =
        mode === "json"
          ? JSON.stringify(list, null, 2)
          : CookieParser.formatCookiesAsHeader(list);
      await copyToClipboard(text);
      showImportStatus(
        "success",
        `已复制 ${norm.hostname} 的 ${list.length} 条 Cookie（${mode === "json" ? "JSON" : "字符串"} 格式）`
      );
    } catch (e) {
      showImportStatus("error", "导出失败：" + e.message);
    }
  }

  async function handleClearSite() {
    const btn = el("clearSiteBtn");
    if (!btn.classList.contains("confirming")) {
      btn.classList.add("confirming");
      btn.textContent = "再次点击确认清空";
      clearConfirmTimer = setTimeout(() => {
        btn.classList.remove("confirming");
        btn.textContent = "清空站点 Cookie";
      }, 3500);
      return;
    }

    clearTimeout(clearConfirmTimer);
    btn.classList.remove("confirming");
    btn.textContent = "清空站点 Cookie";

    const norm = CookieParser.normalizeTargetUrl(el("importTargetUrl").value);
    if (!norm.ok) {
      showImportStatus("error", norm.error);
      return;
    }
    try {
      const res = await clearTargetCookies(norm.hostname);
      await refreshCookieCount();
      renderImportTable([]);
      if (res.total === 0) {
        showImportStatus("warning", `${norm.hostname} 当前没有可清空的 Cookie`);
      } else {
        showImportStatus(
          res.failed > 0 ? "warning" : "success",
          `已清空 ${norm.hostname} 的 ${res.removed} 条 Cookie` + (res.failed ? `（失败 ${res.failed} 条）` : "")
        );
      }
    } catch (e) {
      showImportStatus("error", "清空失败：" + e.message);
    }
  }

  function loadFileContent(file) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showImportStatus("error", "文件超过 2MB 限制，请确认是否为正确的 Cookie 文件");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      el("importCookieInput").value = String(reader.result || "");
      updateLiveDetection();
      showImportStatus("success", `已载入文件：${file.name}`);
    };
    reader.onerror = () => {
      showImportStatus("error", "读取文件失败");
    };
    reader.readAsText(file, "utf-8");
  }

  function bindEvents() {
    el("tabBtnGet").addEventListener("click", async () => {
      switchTab("get");
      await savePrefs();
    });

    el("tabBtnImport").addEventListener("click", async () => {
      switchTab("import");
      await savePrefs();
    });

    el("presetTabBtn").addEventListener("click", async () => {
      await refreshActiveContext();
      const tabUrl = activeContext.tab && activeContext.tab.url;
      const norm = CookieParser.normalizeTargetUrl(tabUrl);
      if (!norm.ok) {
        showImportStatus("error", "当前标签页不是 http/https 网页，无法设为目标站点");
        return;
      }
      el("importTargetUrl").value = norm.origin + "/";
      syncPresetButtons();
      await savePrefs();
      await refreshCookieCount();
      hideImportStatus();
    });

    el("importTargetUrl").addEventListener("input", syncPresetButtons);
    el("importTargetUrl").addEventListener("change", async () => {
      await savePrefs();
      await refreshCookieCount();
    });

    ["clearBeforeImport", "shareSubdomains", "overrideDomain", "autoRefresh"].forEach((id) => {
      el(id).addEventListener("change", savePrefs);
    });

    const inputEl = el("importCookieInput");
    inputEl.addEventListener("input", updateLiveDetection);

    inputEl.addEventListener("dragover", (e) => {
      e.preventDefault();
      inputEl.classList.add("drag-over");
    });
    inputEl.addEventListener("dragleave", () => {
      inputEl.classList.remove("drag-over");
    });
    inputEl.addEventListener("drop", (e) => {
      e.preventDefault();
      inputEl.classList.remove("drag-over");
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) loadFileContent(file);
    });

    el("loadFileBtn").addEventListener("click", () => el("fileInput").click());
    el("fileInput").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) loadFileContent(file);
      e.target.value = "";
    });

    el("clearImportInputBtn").addEventListener("click", () => {
      el("importCookieInput").value = "";
      updateLiveDetection();
      renderImportTable([]);
      hideImportStatus();
    });

    el("importBtn").addEventListener("click", handleImport);
    el("previewImportBtn").addEventListener("click", handlePreview);
    el("inspectSiteBtn").addEventListener("click", handleInspectCurrent);
    el("exportJsonBtn").addEventListener("click", () => handleExport("json"));
    el("exportHeaderBtn").addEventListener("click", () => handleExport("header"));
    el("clearSiteBtn").addEventListener("click", handleClearSite);
  }

  document.addEventListener("DOMContentLoaded", async () => {
    bindEvents();
    await refreshActiveContext();
    await loadPrefs();
    await refreshCookieCount();
    updateLiveDetection();
  });
})();
