# Chrome 扩展插件合集 (Chrome Extensions)

实用、高效、开源的 Chrome / Chromium 浏览器扩展插件库。

🔗 **开源地址**：[https://github.com/paipiange2/chrome_extension](https://github.com/paipiange2/chrome_extension)

---

## 📦 插件列表

| 插件目录 | 插件名称 | 说明 | 状态 |
| :--- | :--- | :--- | :--- |
| **[`pan-link-sniffer`](./pan-link-sniffer)** | **网盘链接助手** | 智能嗅探网页中网盘链接与提取码，支持一键直达与提取码自动复制 | ✅ 已就绪 |
| **[`wechat-capture-extension`](./wechat-capture-extension)** | **公众号一键长截图** | 微信公众号长文章滚动逐屏截图拼接，横向轮播贴图逐张截图，支持导出文案 TXT，纯本地运行 | ✅ 已就绪 |
| **[`paipiange-bookmarks`](./paipiange-bookmarks)** | **拍片哥 AI 收藏夹管家** | 本地规则智能分类、重复书签检测、搜索与整理预览，确认后移动并自动备份，支持一键撤销，不上传收藏夹 | ✅ 已就绪 |
| **[`auto-scroll`](./auto-scroll)** | **网页自动下拉助手** | 任意网页自动向下滚动翻页，支持自定义下拉页数与间隔速度 | ✅ 已就绪 |
| **[`md2html`](./md2html)** | **Markdown 转公众号排版助手** | Markdown 一键转为公众号内联样式排版，富文本剪贴板粘贴即用 | ✅ 已就绪 |
| **[`google_chajian_guanjia`](./google_chajian_guanjia)** | **扩展管家** | 集中查看、排序与管理 Chrome 扩展，启用中置顶，支持按名称与时间排序 | ✅ 已就绪 |
| **[`chrome-cookie-inspector`](./chrome-cookie-inspector)** | **Cookie Inspector** | 按站点授权查看当前网页 Cookie，默认遮挡取值、无网络请求、无持久化 | ✅ 已就绪 |
| **[`cookie-getter`](./cookie-getter)** | **Cookie 获取查看器** | 获取、查看、复制与导入任意站点 Cookie，支持字符串 / JSON / Netscape 格式与站点 Cookie 清空 | ✅ 已就绪 |
| **[`http-request`](./http-request)** | **HTTP 调试助手** | 浏览器内快速发送 GET / POST 请求并格式化 JSON 响应 | ✅ 已就绪 |
| **[`x-full-copy`](./x-full-copy)** | **X 全文复制助手** | 一键复制 X / Twitter 帖子与长文章正文、配图，支持富文本 / Markdown / 离线 HTML | ✅ 已就绪 |
| **[`x-article-importer`](./x-article-importer)** | **X 图文导入助手** | 将 HTML / Markdown / ZIP 图文导入 X Articles 草稿并自动上传配图，发布由你确认 | 🧪 v0.1.0 |
| **[`16688-sort-extension`](./16688-sort-extension)** | **16688 有货低价优先** | 在 16688 商品列表自动排序：有货优先、低价优先、缺货沉底，支持只看指定品牌、翻页重排与恢复原序，纯本地无网络请求 | ✅ 已就绪 |

---

## 🤖 一句话让 Agent 帮你安装

把下面这句话直接发给你的 AI Agent（如 WorkBuddy、Claude Code、Cursor 等），它会自动克隆仓库并完成安装：

> 请帮我安装 Chrome 插件：把 https://github.com/paipiange2/chrome_extension.git 克隆到本地，用浏览器打开 `chrome://extensions/` 并开启右上角「开发者模式」，点击「加载已解压的扩展程序」，依次选择 `pan-link-sniffer`、`wechat-capture-extension`、`paipiange-bookmarks`、`auto-scroll`、`md2html`、`google_chajian_guanjia`、`chrome-cookie-inspector`、`cookie-getter`、`http-request`、`x-full-copy`、`x-article-importer`、`16688-sort-extension` 文件夹，最后确认这些扩展都已加载并启用，并简要告诉我每个插件的用法。

---

## 🌟 推荐插件：网盘链接助手 (Pan Link Sniffer)

一款强大、智能且轻量的 Chrome 谷歌浏览器扩展，专为快速提取并直接打开网页中的各类网盘链接而设计。无论是论坛、贴吧、知乎、微信文章、资源网站还是个人博客，插件都能自动识别夸克网盘、百度网盘、阿里云盘等各类链接与对应提取码，支持一键复制与直达。

### 🖼️ 界面预览

<div align="center">
  <img src="pan-link-sniffer/test.png" alt="网盘链接助手界面预览" width="380" />
</div>

### ✨ 核心特性

- **⚡ 全面支持主流网盘**：
  - 夸克网盘 (`pan.quark.cn` / `drive.quark.cn`)
  - 百度网盘 (`pan.baidu.com` / `yun.baidu.com`)
  - 阿里云盘 (`alipan.com` / `aliyundrive.com`)
  - 迅雷云盘 (`pan.xunlei.com`)
  - 天翼云盘 (`cloud.189.cn`)
  - 移动云盘 (`caiyun.139.com`)
  - 115网盘 (`115.com`)
  - 蓝奏云 (`lanzou*.com`)
  - UC网盘 (`drive.uc.cn`)
  - 腾讯微云 (`share.weiyun.com`)
- **🔍 超链接与纯文本双重嗅探**：既支持标准 `<a>` 标签超链接，也能扫描帖子与段落中的无链接纯文本内容。
- **🛡️ 外链重定向智能解包**：自动解析并还原知乎、CSDN、掘金、QQ 保护页面等外链中转包裹，直接提取真实网盘原地址。
- **🔑 提取码智能识别与一键直达**：自动匹配上下文提取码，点击「直接打开」在新标签页打开网盘，并自动将提取码复制到系统剪贴板。
- **🎯 浏览器弹窗与页面气泡双模支持**：支持弹窗分类检索、批量打开、批量复制，同时支持网页右下角轻量气泡交互。

### 🚀 安装方法

1. 下载或克隆本项目到本地：
   ```bash
   git clone https://github.com/paipiange2/chrome_extension.git
   ```
2. 打开 Chrome 谷歌浏览器（或 Edge、Brave 等基于 Chromium 的浏览器），在地址栏访问：
   ```
   chrome://extensions/
   ```
3. 打开页面右上角的 **「开发者模式」** 开关。
4. 点击左上角的 **「加载已解压的扩展程序」**。
5. 选择本项目中的 `pan-link-sniffer` 文件夹即可完成安装。

---

## 🗂️ 新插件：拍片哥 AI 收藏夹管家 (Paipiange Bookmarks)

一个默认本地运行的 Chrome 书签整理工作台：用本地站点/关键词规则与中文同义词完成智能分类、重复检测、搜索和整理预览，先确认再移动，自带 HTML 备份与一键撤销。无需账户、模型 API Key 或联网，不上传收藏夹。

### ✨ 核心特性

- **🧠 本地智能分类与中文搜索**：内置 GitHub 开源、AI 工具、编程文档、视频设计、运营商业、知识阅读、日常生活、待确认等分类，按域名 + 关键词打分；支持「做视频」「写代码」「人工智能」「做短剧」等口语化同义词搜索。
- **🔁 重复收藏检测**：只识别 URL 完全相同的书签，标出保留候选与重复待处理项，只做标记和移动，从不删除。
- **👀 预览确认后再修改**：展开每组明细核对并选择目标位置，确认后自动下载当前收藏夹的 HTML 备份，再在目标位置新建「拍片哥 · 整理」文件夹移动选中书签，原文件夹与其他书签保持不动。
- **↩️ 事务日志与一键撤销**：记录每项的旧目录、旧顺序与新位置，可恢复原层级与顺序；同步冲突、手动改动过的书签会被跳过并提示，只移除本次生成且仍为空的目录。
- **🔗 可选链接失效检测**：每次最多 50 项，需主动勾选并在 Chrome 授权弹窗中批准对应域名后才发送不携带凭据（`credentials: omit`）的 HEAD 请求，不跟随跳转；自动跳过带参数、凭证、自定义端口、非 HTTP(S)、内网及敏感路径的链接。
- **🔒 隐私优先**：仅申请 `bookmarks`、`storage` 权限，网站访问权限为可选且用后即撤，无远程代码、无埋点；导出的备份 HTML 含个人书签，请自行妥善保存。

### 🚀 安装方法

1. 按上方步骤克隆本项目到本地；打开 Chrome（109+）访问 `chrome://extensions/`。
2. 打开右上角 **「开发者模式」**，点击左上角 **「加载已解压的扩展程序」**。
3. 选择本项目中的 `paipiange-bookmarks` 文件夹。
4. 点击工具栏上的插件图标，即可在新标签页打开收藏夹管家工作台。

> 本地开发版，未上架 Chrome 应用商店；详细用法、权限说明与验收范围见 [`paipiange-bookmarks/README.md`](./paipiange-bookmarks/README.md) 与 [`paipiange-bookmarks/TEST-REPORT.md`](./paipiange-bookmarks/TEST-REPORT.md)。

---

## 🧩 更多插件

- **[`auto-scroll`](./auto-scroll)** — **网页自动下拉助手**：任意网页自动向下滚动翻页，支持自定义下拉总页数与间隔时间，适合长列表、无限滚动和长文章。
- **[`md2html`](./md2html)** — **Markdown 转公众号排版助手**：把 Markdown 一键转成公众号可识别的全量内联样式，通过富文本剪贴板粘贴即用。
- **[`google_chajian_guanjia`](./google_chajian_guanjia)** — **扩展管家**：集中查看、排序和管理已安装扩展，启用中的始终置顶，并记录首次发现时间与版本更新时间。
- **[`chrome-cookie-inspector`](./chrome-cookie-inspector)** — **Cookie Inspector**：按站点授权查看当前网页 Cookie（含 HttpOnly），默认遮挡取值、可单项显示复制，无后台、无网络请求、无持久化。
- **[`cookie-getter`](./cookie-getter)** — **Cookie 获取查看器**：获取当前站点 Cookie（含 HttpOnly，支持隐私窗口对照）、按名称筛选提取，支持字符串 / JSON / Netscape 格式导入导出与目标站点 Cookie 清空，纯本地无网络请求；`firefox/` 内含 Firefox 简化版。
- **[`http-request`](./http-request)** — **HTTP 调试助手**：在浏览器内快速发送 GET / POST 请求，支持常见 Content-Type，并格式化 JSON 响应。
- **[`x-full-copy`](./x-full-copy)** — **X 全文复制助手**：一键复制 X / Twitter 帖子和长文章正文、配图与来源，支持富文本、Markdown、纯文本和离线 HTML 导出，不发送 Cookie、无需 API Key。
- **[`x-article-importer`](./x-article-importer)** — **X 图文导入助手**（v0.1.0）：把 HTML / Markdown / ZIP 图文包导入 X Articles 草稿并自动上传配图，发布由你确认。
- **[`16688-sort-extension`](./16688-sort-extension)** — **16688 有货低价优先**：在 16688 商品列表按「有货优先 → 低价优先」自动排序，缺货商品变灰沉底，支持翻页 / 下拉加载后自动重排与一键恢复原序；仅申请 `storage` 权限，无网络请求。

---

## 🛠️ 本地测试与校验

插件包含单元测试与语法校验，在根目录执行测试：

```bash
# 验证核心解析模块
node pan-link-sniffer/test/test-extractor.js

# 验证 Manifest 配置与 JavaScript 语法
node pan-link-sniffer/test/test-manifest.js

# 收藏夹管家：分类、搜索、备份转义与事务撤销测试
node --test paipiange-bookmarks/tests/*.test.mjs
```

---

## 📄 License

MIT License
