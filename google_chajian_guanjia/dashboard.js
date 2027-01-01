const state = { extensions: [], records: {}, filter: "all", query: "", sort: "name-asc" };
const $ = (selector) => document.querySelector(selector);
const list = $("#extensionList");
const ownId = chrome.runtime.id;
let toastTimer;

const storage = {
  async get() { return (await chrome.storage.local.get("extensionRecords")).extensionRecords || {}; },
  async set(value) { await chrome.storage.local.set({ extensionRecords: value }); }
};

function iconFor(extension) {
  const icons = extension.icons || [];
  return [...icons].sort((a, b) => b.size - a.size)[0]?.url || "icons/extension-placeholder.png";
}

function formatDate(timestamp) {
  return new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" }).format(timestamp);
}

function escapeHtml(value = "") {
  const div = document.createElement("div");
  div.textContent = value;
  return div.innerHTML;
}

async function loadExtensions() {
  const [allItems, records] = await Promise.all([chrome.management.getAll(), storage.get()]);
  const extensions = allItems.filter((item) => item.type === "extension");
  const now = Date.now();
  let changed = false;

  for (const extension of extensions) {
    const previous = records[extension.id];
    if (!previous) {
      records[extension.id] = { createdAt: now, updatedAt: now, version: extension.version };
      changed = true;
    } else if (previous.version !== extension.version) {
      records[extension.id] = { ...previous, updatedAt: now, version: extension.version };
      changed = true;
    }
  }
  if (changed) await storage.set(records);
  state.extensions = extensions;
  state.records = records;
  render();
}

function getVisibleExtensions() {
  const query = state.query.trim().toLocaleLowerCase("zh-CN");
  return state.extensions
    .filter((extension) => state.filter === "all" || (state.filter === "enabled" ? extension.enabled : !extension.enabled))
    .filter((extension) => !query || [extension.name, extension.description, extension.id].some((v) => v?.toLocaleLowerCase("zh-CN").includes(query)))
    .sort((a, b) => {
      if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
      const [field, direction] = state.sort.split("-");
      const multiplier = direction === "asc" ? 1 : -1;
      if (field === "name") return a.name.localeCompare(b.name, "zh-CN", { numeric: true }) * multiplier;
      const key = field === "created" ? "createdAt" : "updatedAt";
      return ((state.records[a.id]?.[key] || 0) - (state.records[b.id]?.[key] || 0)) * multiplier;
    });
}

function render() {
  const visible = getVisibleExtensions();
  const enabledCount = state.extensions.filter((item) => item.enabled).length;
  $("#summary").textContent = `${state.extensions.length} 个扩展 · ${enabledCount} 个正在使用`;
  $("#resultCount").textContent = `${visible.length} 项`;
  $("#listTitle").textContent = ({ all: "全部扩展", enabled: "正在使用", disabled: "已停用" })[state.filter];
  list.replaceChildren(...visible.map(createExtensionItem));
  $("#emptyState").hidden = visible.length > 0;
}

function createExtensionItem(extension) {
  const record = state.records[extension.id];
  const item = document.createElement("article");
  item.className = `extension-item${extension.enabled ? "" : " disabled"}`;
  const cannotDisable = extension.id === ownId || !extension.mayDisable;
  item.innerHTML = `
    <div class="extension-main">
      <img class="extension-icon" src="${escapeHtml(iconFor(extension))}" alt="" />
      <div class="extension-copy">
        <div class="name-row"><span class="status-dot ${extension.enabled ? "on" : ""}"></span><h3>${escapeHtml(extension.name)}</h3></div>
        <p>${escapeHtml(extension.description || "暂无描述")}</p>
        <div class="meta"><span>版本 ${escapeHtml(extension.version)}</span><span>记录于 ${formatDate(record?.createdAt || Date.now())}</span></div>
      </div>
    </div>
    <div class="extension-actions">
      <button class="detail-button" type="button">详情</button>
      ${extension.id !== ownId && extension.mayDisable ? '<button class="remove-button" type="button">卸载</button>' : ""}
      <label class="toggle" title="${cannotDisable ? "此扩展不可停用" : extension.enabled ? "停用" : "启用"}">
        <input type="checkbox" ${extension.enabled ? "checked" : ""} ${cannotDisable ? "disabled" : ""} aria-label="启用 ${escapeHtml(extension.name)}" />
        <span></span>
      </label>
    </div>`;
  item.querySelector(".detail-button").addEventListener("click", () => showDetails(extension));
  item.querySelector(".remove-button")?.addEventListener("click", () => uninstallExtension(extension));
  item.querySelector("input")?.addEventListener("change", (event) => setEnabled(extension, event.target.checked));
  return item;
}

async function setEnabled(extension, enabled) {
  try {
    await chrome.management.setEnabled(extension.id, enabled);
    showToast(`${extension.name} 已${enabled ? "启用" : "停用"}`);
    await loadExtensions();
  } catch (error) {
    showToast(`操作失败：${error.message}`);
    await loadExtensions();
  }
}

async function uninstallExtension(extension) {
  try {
    await chrome.management.uninstall(extension.id, { showConfirmDialog: true });
    showToast(`${extension.name} 已卸载`);
    await loadExtensions();
  } catch (error) {
    if (!error.message.toLowerCase().includes("cancel")) showToast(`卸载失败：${error.message}`);
  }
}

function showDetails(extension) {
  const record = state.records[extension.id];
  $("#dialogIcon").src = iconFor(extension);
  $("#dialogName").textContent = extension.name;
  $("#dialogVersion").textContent = `版本 ${extension.version} · ${extension.enabled ? "正在使用" : "已停用"}`;
  $("#dialogDescription").textContent = extension.description || "暂无描述";
  $("#dialogId").textContent = extension.id;
  $("#dialogInstallType").textContent = ({ admin: "管理员安装", development: "开发者模式", normal: "Chrome 商店", sideload: "外部安装", other: "其他" })[extension.installType] || extension.installType;
  $("#dialogCreated").textContent = formatDate(record?.createdAt || Date.now());
  $("#dialogUpdated").textContent = formatDate(record?.updatedAt || Date.now());
  const homepage = $("#dialogHomepage");
  homepage.replaceChildren();
  if (extension.homepageUrl) {
    const link = document.createElement("a");
    link.href = extension.homepageUrl; link.target = "_blank"; link.textContent = extension.homepageUrl;
    homepage.append(link);
  } else homepage.textContent = "未提供";
  $("#dialogPermissions").textContent = extension.permissions?.length ? extension.permissions.join("、") : "无额外权限";
  $("#detailDialog").showModal();
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2500);
}

$("#searchInput").addEventListener("input", (event) => { state.query = event.target.value; render(); });
$("#sortSelect").addEventListener("change", (event) => { state.sort = event.target.value; render(); });
document.querySelectorAll(".filter-tab").forEach((button) => button.addEventListener("click", () => {
  document.querySelector(".filter-tab.active").classList.remove("active");
  button.classList.add("active");
  state.filter = button.dataset.filter;
  render();
}));
$("#refreshButton").addEventListener("click", loadExtensions);
$("#nativePageButton").addEventListener("click", () => chrome.tabs.create({ url: "chrome://extensions/" }));
$("#closeDialog").addEventListener("click", () => $("#detailDialog").close());
$("#detailDialog").addEventListener("click", (event) => { if (event.target === event.currentTarget) event.currentTarget.close(); });
$("#dismissNotice").addEventListener("click", () => $("#timeNotice").remove());
document.addEventListener("keydown", (event) => {
  if (event.key === "/" && document.activeElement.tagName !== "INPUT") { event.preventDefault(); $("#searchInput").focus(); }
});
chrome.management.onInstalled.addListener(loadExtensions);
chrome.management.onUninstalled.addListener(loadExtensions);
chrome.management.onEnabled.addListener(loadExtensions);
chrome.management.onDisabled.addListener(loadExtensions);

loadExtensions().catch((error) => {
  $("#summary").textContent = "读取失败";
  showToast(`无法读取扩展：${error.message}`);
});
