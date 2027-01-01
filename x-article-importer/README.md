# X 图文导入助手 v0.1.0

独立 Chrome Manifest V3 扩展，简体中文，无后端、不需要 API Key、不读取 Cookie，不自动发布文章。源代码可自行修改。

🔗 **开源地址**：[https://github.com/paipiange2/chrome_extension](https://github.com/paipiange2/chrome_extension)

## 安装（Windows / Mac）

1. 解压插件 ZIP。
2. Chrome 地址栏输入 `chrome://extensions/`。
3. 打开右上角「开发者模式」→「加载已解压的扩展程序」。选择包含 `manifest.json` 的 `x-article-importer` 目录。
4. 打开或刷新 https://x.com/compose/articles ，登录具备 Articles 功能的账号，创建空白草稿。
5. 右下角点击「导入图文」。拖入整个文章 ZIP（推荐），或者 HTML/Markdown + 对应的图片目录。点击「导入到草稿」。
6. 确认封面、标题、正文以及每一张图片的位置，再自行点击 X 的发布按钮。

## 文章包格式

ZIP 内按 x-article.md、x-article.html、article.md、article.html 的顺序选择。支持子目录。将图片实际打包在相对路径中，而不是只写外链。

```markdown
---
title: 开源工具推荐
cover: images/cover.png
---

这里是正文，支持 **加粗**、小标题、列表、链接。

![软件截图](images/screenshot.png)

继续正文。
```

HTML 支持 `<h1>` 作为标题、正文中的 img 相对路径及 PNG/JPEG/WebP/GIF base64 图片。封面可以使用 `images/cover.png` 文件，或 alt 为「封面」的 img。

如果只拖入单个 MD 或 HTML，相对路径的图片无法凭空读取，请拖入完整 ZIP 或使用「选择完整文章目录」。远程图片需先下载到包中并更新引用，不会自动向远程站点请求图片。ZIP 仅支持常规 Store/Deflate 格式（非加密、非 ZIP64，UTF-8 文件名，解压总量不超过 100MB）。

## 配图失败怎么办

- 本插件通过模拟编辑器粘贴事件尝试自动输入正文与上传正文图片；封面尝试通过可识别的文件输入框上传。X 可能拒绝模拟事件，界面变更也可能导致定位失败。不要重复提交未经确认的图片。
- 正文中的每张图先以「〔配图 01〕」形式保留位置。图片行的「复制图」会尝试将真实图片写入剪贴板、选中占位符。按 Ctrl+V（Mac 为 Cmd+V）实际粘贴。若图插入成功但占位符残留，请删除残留文字；如图片实际已经上传，请不要重试同一张。
- 如果正文自动导入失败，点击「复制正文」，在正文框选中目标范围并粘贴，随后点击「继续配图」。标题亦可复制。
- 封面自动识别失败时，使用「下载」按钮后在 X 封面区域手动选择文件；若出现裁剪确认框，先处理再点「继续配图」。
- 「检测到媒体」只是页面 DOM 中出现新媒体元素，并非服务器确认成功，发布前需人工确认。不要在已有重要内容的草稿中测试。刷新页面会清除插件导入进度（X 自身已保存的草稿不受影响）。

## 版本与限制

本版本为可安装 MVP，不是经过实站兼容认证的成品。Markdown 支持普通标题、段落、粗体、斜体、列表、引用、链接、代码块和常用图片语法；复杂嵌套列表、表格、Mermaid、复杂 HTML 样式并不保证还原。X 可能简化排版。没有绕过平台限制或自动提交发布的功能。

权限：仅 X/Twitter 域名内容脚本、clipboardWrite（复制图文）；不接入自建服务器，不上传文件到第三方，不读取账号凭据。图片上传走 X 页面自身编辑器。实际使用仍须遵守 X 规则。

## 测试

`node --check parser.js` 和 `node --check content.js` 已通过。`tests/test_mock.py` 是本地 Playwright + Chromium 模拟编辑器测试，覆盖 ZIP、HTML、Markdown、恶意 HTML 清理、标题/富文本导入和模拟图像粘贴；测试通过。真实 X 登录环境未测试，封面/媒体上传、实际草稿保存、剪贴板回退路径需要实站确认。测试环境使用打开的 Shadow DOM 和模拟路由，正式插件使用关闭的 Shadow DOM。

公开参考（仅参考编辑器工作流，未复制其源码）：https://github.com/wshuyi/x-article-publisher-skill
