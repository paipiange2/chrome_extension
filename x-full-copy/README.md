# X 全文复制助手 v1.0.0

Chrome / Edge Manifest V3 扩展，中文界面，无需 API Key。用于保存本人有权复制、使用的 X / Twitter 内容。

🔗 **开源地址**：[https://github.com/paipiange2/chrome_extension](https://github.com/paipiange2/chrome_extension)

## Windows 安装（无需发布到 Chrome 商店）

1. 将 ZIP 完整解压，保留解压目录。
2. Chrome 地址栏输入 `chrome://extensions/`（Edge 为 `edge://extensions/`）。
3. 打开「开发者模式」，点击「加载已解压的扩展程序」。
4. 选择包含 `manifest.json` 的 `x-full-copy` 文件夹。
5. 刷新 X 网页。每条识别到的普通帖子下方会出现工具栏；长文章打开阅读页后，右下角会显示工具栏。

## 使用方法

- **复制全文+图**：剪贴板同时写入 HTML 富文本及纯文本。配图优先使用 X CDN 原图并嵌入 base64；在支持富文本的编辑器中粘贴。编辑器可能过滤内嵌图片，请尝试 HTML 导出或手动上传配图。
- **Markdown**：正文、作者、来源与 Markdown 图片链接（不保证保留全部长文章排版）。
- **纯文本**：正文及图片 URL，适合粘贴给 AI。
- **导出 HTML**：保存图文 HTML 文件，成功嵌入的图片可离线查看。未能下载的图片保留网络链接，操作提示会显示失败数量。

长帖如有「显示更多」，先点开；X Articles 请进入完整阅读页，滚动加载图片后再复制。按钮只读取当前帖子或文章，不会批量抓取全站、回复、未加载内容或绕过登录/权限限制。视频不下载（可能保留已识别到的封面图片）。引用帖可能与主帖一起被读取。识别依据 X 网页 DOM，网站改版后可能需要更新选择器。

## 权限与隐私

- `clipboardWrite`：将用户主动选择的内容写入剪贴板。
- 仅在 X / Twitter 页面注入复制按钮。
- `https://pbs.twimg.com/*`：从 X 图片 CDN 获取图片；不发送 Cookie，不上传正文，不收集登录凭证，无第三方服务器、统计或外部脚本。
- 单张图片最多 12 MiB，全部内嵌图片合计最多 32 MiB，单次请求超时 12 秒；失败时保留原链接。

## 源码

- manifest.json：扩展配置
- content.js：识别、净化、复制及导出
- background.js：受限图片下载
- popup.html / popup.css：扩展说明窗口
- icons：本地扩展图标

## 验证与限制

安装包进行了 JSON、JavaScript 语法和本地浏览器模拟页面检查（见随包 TEST.md）。未登录真实 X 账号进行端到端测试，真实 X DOM、图片服务器和微信公众号等编辑器的粘贴表现需在实际环境确认。请尊重原作者版权及平台规则。
