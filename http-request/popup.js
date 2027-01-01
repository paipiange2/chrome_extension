const form = document.querySelector("#request-form");
const methodSelect = document.querySelector("#method");
const urlInput = document.querySelector("#url");
const contentTypeSelect = document.querySelector("#content-type");
const bodySection = document.querySelector("#body-section");
const requestBody = document.querySelector("#request-body");
const sendButton = document.querySelector("#send-button");
const formatRequestButton = document.querySelector("#format-request");
const urlError = document.querySelector("#url-error");
const bodyError = document.querySelector("#body-error");
const responseMeta = document.querySelector("#response-meta");
const responseEmpty = document.querySelector("#response-empty");
const responseOutput = document.querySelector("#response-output");
const copyResponseButton = document.querySelector("#copy-response");
const clearResponseButton = document.querySelector("#clear-response");
const toast = document.querySelector("#toast");

const STORAGE_KEY = "http-debugger-draft";
let displayedResponse = "";
let toastTimer;

function restoreDraft() {
  try {
    const draft = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!draft) return;

    methodSelect.value = draft.method === "POST" ? "POST" : "GET";
    urlInput.value = draft.url || "";
    contentTypeSelect.value = draft.contentType ?? "application/json";
    requestBody.value = draft.body || "";
  } catch {
    localStorage.removeItem(STORAGE_KEY);
  }
}

function saveDraft() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      method: methodSelect.value,
      url: urlInput.value,
      contentType: contentTypeSelect.value,
      body: requestBody.value,
    }),
  );
}

function syncMethodUI() {
  const isPost = methodSelect.value === "POST";
  bodySection.hidden = !isPost;

  if (isPost && !requestBody.value && contentTypeSelect.value === "application/json") {
    requestBody.value = "{\n  \n}";
  }

  if (!isPost) bodyError.textContent = "";
  saveDraft();
}

function showToast(message) {
  window.clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.add("visible");
  toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 2200);
}

function validateUrl(rawUrl) {
  if (!rawUrl.trim()) throw new Error("请输入请求地址");

  let url;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    throw new Error("请输入完整的 URL，例如 https://api.example.com/data");
  }

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error("仅支持 http:// 或 https:// 地址");
  }

  return url.toString();
}

function formatJson(text) {
  return JSON.stringify(JSON.parse(text), null, 2);
}

function formatBytes(text) {
  const bytes = new TextEncoder().encode(text).length;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function setLoading(isLoading) {
  sendButton.disabled = isLoading;
  sendButton.querySelector("span").textContent = isLoading ? "发送中" : "发送";
}

function clearResponse() {
  displayedResponse = "";
  responseMeta.replaceChildren();
  responseOutput.textContent = "";
  responseOutput.hidden = true;
  responseEmpty.hidden = false;
  copyResponseButton.disabled = true;
  clearResponseButton.disabled = true;
}

function addMetaItem(text, className = "") {
  const item = document.createElement("span");
  item.className = className ? `meta-item ${className}` : "meta-item";
  item.textContent = text;
  responseMeta.append(item);
}

function showResponse({ status, statusText, elapsed, contentType, text }) {
  let output = text;
  let isJson = contentType.toLowerCase().includes("json");

  if (text.trim()) {
    try {
      output = formatJson(text);
      isJson = true;
    } catch {
      // Non-JSON responses are intentionally displayed as plain text.
    }
  } else {
    output = "（响应体为空）";
  }

  displayedResponse = output;
  responseMeta.replaceChildren();
  addMetaItem(`${status} ${statusText}`.trim(), `status-badge ${status >= 200 && status < 400 ? "success" : "error"}`);
  addMetaItem(`${elapsed} ms`);
  addMetaItem(formatBytes(text));
  addMetaItem(isJson ? "JSON" : contentType.split(";")[0] || "TEXT");

  responseOutput.textContent = output;
  responseOutput.hidden = false;
  responseEmpty.hidden = true;
  copyResponseButton.disabled = false;
  clearResponseButton.disabled = false;
}

function showRequestError(error, elapsed) {
  displayedResponse = error.message;
  responseMeta.replaceChildren();
  addMetaItem("请求失败", "status-badge error");
  addMetaItem(`${elapsed} ms`);
  responseOutput.textContent = `${error.name}: ${error.message}`;
  responseOutput.hidden = false;
  responseEmpty.hidden = true;
  copyResponseButton.disabled = false;
  clearResponseButton.disabled = false;
}

async function sendRequest(event) {
  event.preventDefault();
  urlError.textContent = "";
  bodyError.textContent = "";

  let url;
  try {
    url = validateUrl(urlInput.value);
  } catch (error) {
    urlError.textContent = error.message;
    urlInput.focus();
    return;
  }

  const method = methodSelect.value;
  const contentType = contentTypeSelect.value;
  const options = { method, headers: {} };

  if (contentType) options.headers["Content-Type"] = contentType;

  if (method === "POST") {
    if (contentType === "application/json" && requestBody.value.trim()) {
      try {
        requestBody.value = formatJson(requestBody.value);
      } catch {
        bodyError.textContent = "JSON 格式有误，请检查括号、引号或逗号";
        requestBody.focus();
        return;
      }
    }

    options.body = requestBody.value;
  }

  saveDraft();
  setLoading(true);
  const startedAt = performance.now();

  try {
    const response = await fetch(url, options);
    const text = await response.text();
    showResponse({
      status: response.status,
      statusText: response.statusText,
      elapsed: Math.round(performance.now() - startedAt),
      contentType: response.headers.get("content-type") || "",
      text,
    });
  } catch (error) {
    showRequestError(error, Math.round(performance.now() - startedAt));
  } finally {
    setLoading(false);
  }
}

methodSelect.addEventListener("change", syncMethodUI);
urlInput.addEventListener("input", () => {
  urlError.textContent = "";
  saveDraft();
});
contentTypeSelect.addEventListener("change", () => {
  bodyError.textContent = "";
  saveDraft();
});
requestBody.addEventListener("input", () => {
  bodyError.textContent = "";
  saveDraft();
});
form.addEventListener("submit", sendRequest);

formatRequestButton.addEventListener("click", () => {
  bodyError.textContent = "";
  try {
    requestBody.value = formatJson(requestBody.value);
    saveDraft();
    showToast("JSON 已格式化");
  } catch {
    bodyError.textContent = "JSON 格式有误，请检查括号、引号或逗号";
    requestBody.focus();
  }
});

copyResponseButton.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(displayedResponse);
    showToast("响应内容已复制");
  } catch {
    showToast("复制失败，请手动选择内容");
  }
});

clearResponseButton.addEventListener("click", clearResponse);

document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    form.requestSubmit();
  }
});

restoreDraft();
syncMethodUI();
urlInput.focus();
