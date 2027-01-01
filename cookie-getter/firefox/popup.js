const ext = globalThis.browser || globalThis.chrome;

// 清空状态的占位文本
const PLACEHOLDER = '点击"获取 Cookie"按钮开始获取，或粘贴 Cookie 后点击"提取 Cookie"';

function normalizeDomain(input) {
  let s = (input || "").trim();
  if (!s) return "";
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = "https://" + s;
  try {
    return new URL(s).hostname.replace(/^\./, "").toLowerCase().replace(/\.$/, "");
  } catch (e) {
    return "";
  }
}

// 返回目标 Cookie 名数组；输入框为空时返回 null 表示获取全部
function getTargetNames() {
  const raw = document.getElementById("cookieNames").value.trim();
  if (!raw) return null;
  return raw.split(/[\s,，;]+/).map(s => s.trim()).filter(Boolean);
}

function getEls() {
  return {
    statusEl: document.getElementById("status"),
    resultEl: document.getElementById("result"),
    dualEl: document.getElementById("dualResult"),
    resultPrivateEl: document.getElementById("resultPrivate"),
    resultNormalEl: document.getElementById("resultNormal"),
    tableEl: document.getElementById("detailTable"),
    tbodyEl: document.getElementById("detailBody"),
    winColEl: document.getElementById("winCol")
  };
}

// 从 cookies API 结果中提取目标 Cookie，同名优先保留 .domain 共享域的
function collectCookies(allCookies, targetNames) {
  const map = {};
  const shared = {};
  allCookies.forEach(c => {
    if (!c.value) return;
    if (targetNames && !targetNames.includes(c.name)) return;
    const isShared = c.domain.startsWith(".");
    if (map[c.name] !== undefined && (shared[c.name] || !isShared)) return;
    map[c.name] = c.value;
    shared[c.name] = isShared;
  });
  const names = targetNames || Object.keys(map).sort();
  return names.filter(n => map[n] !== undefined).map(n => ({ name: n, value: map[n] }));
}

function isInvalidText(text) {
  return !text || text === PLACEHOLDER || text === "正在获取..." || text === "获取失败" || text === "无 Cookie 数据";
}

// 按目标名称整理 Cookie 列表为展示文本、缺失名称与明细行
function buildCookieData(cookieList, targetNames) {
  const map = {};
  cookieList.forEach(c => { map[c.name] = c.value; });

  const orderedNames = targetNames || cookieList.map(c => c.name);
  const parts = [];
  const missing = [];
  const rows = [];
  orderedNames.forEach(name => {
    const val = map[name];
    if (val !== undefined && val !== "") {
      const displayName = name.replace(/^__Secure-/, "");
      parts.push(`${displayName}=${val}`);
      rows.push({ name, value: val });
    } else if (targetNames) {
      missing.push(name);
    }
  });
  return { text: parts.join("; "), missing, rows };
}

function appendRow(tbodyEl, winLabel, row) {
  const tr = document.createElement("tr");
  if (winLabel !== null) {
    const tdWin = document.createElement("td");
    tdWin.textContent = winLabel;
    tr.appendChild(tdWin);
  }
  const tdName = document.createElement("td");
  tdName.textContent = row.name;
  const tdVal = document.createElement("td");
  tdVal.textContent = row.value;
  tr.appendChild(tdName);
  tr.appendChild(tdVal);
  tbodyEl.appendChild(tr);
}

// 根据 cookieList 渲染结果和详情表格；targetNames 为 null 时表示全量模式（不报缺失）
function renderResult(cookieList, targetNames, els) {
  const { statusEl, resultEl, dualEl, tableEl, tbodyEl, winColEl } = els;
  dualEl.style.display = "none";
  resultEl.style.display = "";
  const { text, missing, rows } = buildCookieData(cookieList, targetNames);
  tbodyEl.innerHTML = "";

  if (!text) {
    statusEl.className = "status error";
    statusEl.textContent = "未找到任何目标 Cookie";
    resultEl.textContent = "无 Cookie 数据";
    tableEl.style.display = "none";
    winColEl.style.display = "none";
    return false;
  }

  resultEl.textContent = text;
  winColEl.style.display = "none";
  rows.forEach(r => appendRow(tbodyEl, null, r));
  tableEl.style.display = "table";

  if (targetNames && missing.length > 0) {
    statusEl.className = "status error";
    statusEl.textContent = "部分 Cookie 未找到: " + missing.join(", ");
  } else {
    statusEl.className = "status success";
    statusEl.textContent = "成功获取全部 Cookie";
  }
  return true;
}

// 隐私窗口下同时渲染隐私窗口与普通窗口两套 Cookie
function renderDual(privateList, normalList, targetNames, domain, els) {
  const { statusEl, resultEl, dualEl, resultPrivateEl, resultNormalEl, tableEl, tbodyEl, winColEl } = els;
  const p = buildCookieData(privateList, targetNames);
  const n = buildCookieData(normalList, targetNames);

  resultEl.style.display = "none";
  dualEl.style.display = "block";
  resultPrivateEl.textContent = p.text || "无 Cookie 数据";
  resultPrivateEl.classList.toggle("empty", !p.text);
  resultNormalEl.textContent = n.text || "无 Cookie 数据";
  resultNormalEl.classList.toggle("empty", !n.text);

  tbodyEl.innerHTML = "";
  winColEl.style.display = "";
  p.rows.forEach(r => appendRow(tbodyEl, "隐私窗口", r));
  n.rows.forEach(r => appendRow(tbodyEl, "普通窗口", r));
  tableEl.style.display = p.rows.length || n.rows.length ? "table" : "none";

  if (!p.text && !n.text) {
    statusEl.className = "status error";
    statusEl.textContent =
      targetNames
        ? `未在 ${domain} 找到目标 Cookie，请确认已登录且 Cookie 名称正确`
        : `未在 ${domain} 找到任何 Cookie，请确认已登录该网站`;
    return false;
  }

  const missingMsgs = [];
  if (p.missing.length) missingMsgs.push("隐私窗口缺失: " + p.missing.join(", "));
  if (n.missing.length) missingMsgs.push("普通窗口缺失: " + n.missing.join(", "));
  if (missingMsgs.length) {
    statusEl.className = "status error";
    statusEl.textContent = missingMsgs.join("；");
  } else {
    statusEl.className = "status success";
    statusEl.textContent =
      "成功获取：" + (p.text ? "隐私窗口" : "隐私窗口无 Cookie") + " / " + (n.text ? "普通窗口" : "普通窗口无 Cookie");
  }
  return true;
}

// 方式一：自动获取当前标签页域名下的 Cookie
document.getElementById("getBtn").addEventListener("click", async () => {
  const els = getEls();
  const { statusEl, resultEl, dualEl } = els;
  const targetNames = getTargetNames();

  statusEl.className = "status";
  statusEl.textContent = "";
  dualEl.style.display = "none";
  resultEl.style.display = "";
  resultEl.textContent = "正在获取...";

  try {
    // 火狐 MV3 中主机权限属于可选权限，需在用户点击时申请
    const granted = await ext.permissions.request({ origins: ["<all_urls>"] });
    if (!granted) {
      statusEl.className = "status error";
      statusEl.textContent = "未授权访问网站数据，无法读取 Cookie";
      resultEl.textContent = "无 Cookie 数据";
      return;
    }

    const tabs = await ext.tabs.query({ active: true, currentWindow: true });
    const tab = tabs && tabs[0];
    const domain = tab && tab.url ? normalizeDomain(tab.url) : "";
    if (!domain) {
      statusEl.className = "status error";
      statusEl.textContent = "当前标签页不是网站页面，请切到目标网站后再点击获取";
      resultEl.textContent = "无 Cookie 数据";
      return;
    }

    // 隐私窗口下弹出页仍挂在原 profile 上，需按标签页定位所属的 cookie store
    const stores = await ext.cookies.getAllCookieStores();
    const store = stores.find(s => s.tabIds.includes(tab.id));
    const query = { domain };
    if (store) query.storeId = store.id;
    const cookieList = collectCookies(await ext.cookies.getAll(query), targetNames);

    if (tab.incognito) {
      const normalStore = stores.find(s => s.id === "0" || s.id === "firefox-default");
      let normalList = [];
      try {
        normalList = collectCookies(
          await ext.cookies.getAll({ domain, storeId: normalStore ? normalStore.id : "0" }),
          targetNames
        );
      } catch (e) {
        // 没有普通窗口存储时忽略
      }
      renderDual(cookieList, normalList, targetNames, domain, els);
      return;
    }

    renderResult(cookieList, targetNames, els);
    if (cookieList.length === 0) {
      statusEl.className = "status error";
      statusEl.textContent =
        targetNames
          ? `未在 ${domain} 找到目标 Cookie，请确认已登录且 Cookie 名称正确`
          : `未在 ${domain} 找到任何 Cookie，请确认已登录该网站`;
      resultEl.textContent = "无 Cookie 数据";
    }
  } catch (err) {
    statusEl.className = "status error";
    statusEl.textContent = "获取失败: " + (err && err.message ? err.message : String(err));
    resultEl.textContent = "获取失败";
  }
});

// 方式二：从输入框粘贴的 cookie 字符串中提取
document.getElementById("extractBtn").addEventListener("click", () => {
  const els = getEls();
  const { statusEl, resultEl } = els;
  const inputEl = document.getElementById("cookieInput");
  const raw = (inputEl.value || "").trim();
  const targetNames = getTargetNames();

  statusEl.className = "status";
  statusEl.textContent = "";

  if (!raw) {
    statusEl.className = "status error";
    statusEl.textContent = "请先粘贴 Cookie 字符串";
    return;
  }

  const map = {};
  const pairs = raw.split(/[;\r\n]+/).map(s => s.trim()).filter(Boolean);

  pairs.forEach(pair => {
    const idx = pair.indexOf("=");
    if (idx === -1) return;
    const name = pair.substring(0, idx).trim();
    const val = pair.substring(idx + 1).trim();
    if (!name || !val) return;
    if (!targetNames || targetNames.includes(name)) {
      map[name] = val;
    }
  });

  const names = targetNames || Object.keys(map).sort();
  const cookieList = names.filter(n => map[n] !== undefined).map(n => ({ name: n, value: map[n] }));

  const ok = renderResult(cookieList, targetNames, els);
  if (!ok && Object.keys(map).length === 0) {
    statusEl.className = "status error";
    statusEl.textContent = "输入的字符串中未找到任何目标 Cookie";
  }
});

async function copyText(text) {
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

// 复制结果（隐私窗口模式下复制两段）
document.getElementById("copyBtn").addEventListener("click", async () => {
  const { resultEl, dualEl, resultPrivateEl, resultNormalEl, statusEl } = getEls();
  let text = "";
  if (dualEl.style.display === "block") {
    const parts = [];
    if (!isInvalidText(resultPrivateEl.textContent)) parts.push("隐私窗口: " + resultPrivateEl.textContent);
    if (!isInvalidText(resultNormalEl.textContent)) parts.push("普通窗口: " + resultNormalEl.textContent);
    text = parts.join("\n");
  } else if (!isInvalidText(resultEl.textContent)) {
    text = resultEl.textContent;
  }

  if (!text) {
    statusEl.className = "status error";
    statusEl.textContent = "没有可复制的内容，请先获取或提取 Cookie";
    return;
  }
  await copyText(text);
  statusEl.className = "status success";
  statusEl.textContent = "已复制到剪贴板";
});

// 复制单个窗口的 Cookie
function bindBlockCopy(btnId, resultId, label) {
  document.getElementById(btnId).addEventListener("click", async () => {
    const { statusEl } = getEls();
    const text = document.getElementById(resultId).textContent;
    if (isInvalidText(text)) {
      statusEl.className = "status error";
      statusEl.textContent = label + "没有可复制的内容";
      return;
    }
    await copyText(text);
    statusEl.className = "status success";
    statusEl.textContent = "已复制" + label + " Cookie";
  });
}
bindBlockCopy("copyPrivateBtn", "resultPrivate", "隐私窗口");
bindBlockCopy("copyNormalBtn", "resultNormal", "普通窗口");
