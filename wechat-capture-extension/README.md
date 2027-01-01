# 拍片哥公众号一键长截图 — Chrome / Edge 插件

**当前版本：1.4.0（新增一键转 HTML 文件）**。无后端、无账号、无费用，完整源码可本地修改。

🔗 **开源地址**：[https://github.com/paipiange2/chrome_extension](https://github.com/paipiange2/chrome_extension)

## 效果展示

一键长截图（横向贴图逐张保存 + 长文章滚动拼接）：

![长截图示例](https://raw.githubusercontent.com/paipiange2/chrome_extension/main/wechat-capture-extension/demo/screenshot-demo.png)

一键转 Word / HTML 文档（标题 + 正文段落 + 内嵌图片）：

> 打开任意公众号文章，点「📄 转 Word 文档」得到标准 `.docx`；点「🌐 转 HTML 文件」得到自包含的 `.html`（图片以 base64 内嵌，双击即开、可发邮件或贴到公众号编辑器）。文档保存在 `下载/公众号长截图/` 目录。

## 支持功能

- **普通公众号长文章**：自动触发图片懒加载，逐屏实际滚动并截取可见画面，再按正文范围裁剪、拼接并保存 PNG。
- **横向多图贴文**：识别页面底部可点击的缩略图，逐张切换并保存 `贴图_001.png`、`贴图_002.png`……；可提取时另外保存 `文案.txt`。
- **超长文章**：按约 4200 像素一张分段保存 `_001.png`、`_002.png`……，避免超大 PNG 导致 Chrome 内存或尺寸限制。
- **长图重复保护**：当页面滚动位置及可见 DOM 内容变化，而浏览器仍反复返回相同的渲染画面时，重试再报错；不会一直保存第一页并显示成功。
- **一键转 Word 文档**：把公众号正文导出为 `.docx`，自动提取标题、小节标题、段落文字，正文图片由后台下载（通过微信防盗链）后内嵌进文档，按原始比例显示；横向贴图按「标题 + 文案 + 逐张图」导出。
- **一键转 HTML 文件**：把公众号正文导出为自包含的 `.html`，图片以 base64 内嵌，公众号阅读风排版，双击即可用浏览器打开，可发邮件或贴到公众号编辑器；正文文字全部 HTML 转义，安全无脚本注入。
- 截图与文档仅保存在本地 `下载/公众号长截图/`，没有远程 API。

## Windows 11 安装和升级

1. 下载 ZIP，解压到一个固定目录（例：`D:\Tools\wechat-capture-extension`）。
2. 在 Chrome 输入 `chrome://extensions`，打开右上角「开发者模式」。
3. **先删除旧的 v1.0 / v1.1**；再点击「加载已解压的扩展程序」，选择包含 `manifest.json` 的文件夹。
4. 刷新已打开的公众号文章，等待页面加载。打开插件，选「文章正文长截图」再点「一键截图并保存」。
5. 等待显示「完成」，到 `下载/公众号长截图/` 检查所有分段 PNG。**截图期间不要切换标签页、关闭网页或改变窗口尺寸。**

> Chrome 可能提示「正在调试此标签页」。这是插件使用 `chrome.debugger` 读取浏览器可见画面的权限提醒；结束后会主动断开。

## v1.2.0 修复原理

以前的长文模式调用 `Page.captureScreenshot` 并指定 *屏幕外* 的 `clip.y`，但没有确认截图中实际显示的是哪一屏。某些微信页面可能只渲染首屏，导致第二、第三段出现重复。

新版改为：

1. **真实滚动到待截图位置**，验证该位置落在当前浏览器视口内；等待页面绘制和图片加载。
2. 调用 `Page.captureScreenshot({captureBeyondViewport:false})` **只截取当前已经渲染的屏幕**，不依赖屏幕外截图。
3. 在本地 offscreen Canvas 中按坐标裁剪、逐屏拼接；宽度超出视口时也会尝试横向滚动拼接。
4. 若相邻截图完全一样、但滚动位置和对应正文 DOM 内容已变化，会重试，失败则明确报错。
5. 保存前完成每段 PNG 编码，下载后释放本地 Blob URL；任务结束尽量恢复原来滚动位置。

## 模式说明

- 「自动识别（推荐）」：优先识别横向缩略图贴文，否则按文章正文截图。
- 「横向贴图（逐张保存）」：强制尝试识别横向贴图，找不到可点击缩略图时直接提示。
- 「文章正文长截图」：只截图正文区域，不自动切换多图。
- 「整个网页」：尝试保存浏览器网页的全部宽高（可能包含无关顶部栏和底部推荐）。

## 已通过测试（仅针对模拟页面）

- Chromium 144，1000×760 与 760×600 两种视口：约 1.2 万 CSS px 的模拟长文，分别拼接为 4 张 PNG。按像素采样对照正文 9 个不同位置的底色，全部匹配，滚动位置恢复正常。
- 后台模拟：10,000 CSS px 生成 3 段（4200/4200/1600）；无遗漏；反复返回第一页时能停止；覆盖调试器拒绝、下载失败和 Canvas 拼接失败。
- 横向贴图：7 个缩略图依次切换，7 张不同图片，右侧文字、恢复原选中状态测试通过。
- 测试不涉及真实微信账号和实际微信文章。**受测试环境 Chromium 管理策略限制，无法在该环境安装真实扩展，尚未在真实微信公众号 URL 上完成端到端验证。**

测试命令（需要 Node.js，Python / Playwright / Chromium / Pillow）：

```sh
node tests/background.test.cjs
node tests/carousel_background.test.cjs
node tests/offscreen.test.cjs
python tests/long_article_browser.py
python tests/carousel_browser.py
python tests/verification.py
```

## 其他限制

- 只能截取 Chrome / Edge 标签页**实际显示**的内容，不会下载原始高清图片、视频、GIF。
- 网页有登录限制、图片加载失败、跨域 iframe、独立的内部滚动容器、虚拟化大列表等情况，可能需要针对页面适配。
- 有特别高的固定导航栏、页面不停发生动画或高度变化时，可能出现遮挡或拼接误差。
- 如果页面本身非常高/宽，会按大小限制自动分段；极端网页可能被限制中断，不代表所有内容已保存。
- 请尊重原作者版权，截图用于备份不意味着拥有公开转载/商用权。

## 文件结构

```text
wechat-capture-extension/
  manifest.json        Chrome MV3 声明和权限
  popup.html/css/js     界面、操作模式、进度
  content.js            正文/贴图识别、懒加载、实际滚动、正文提取
  background.js         CDP 截图、分段控制、下载、转 Word 流程
  offscreen.html/js     Canvas 图片拼接、PNG 下载链接、docx / html 生成
  libs/docx.umd.js      docx 库（离线生成 Word 文档）
  icons/                图标
  tests/                单元测试及模拟文章 Chromium 回归测试
  LICENSE               MIT
```

这是一款本地自用扩展，未经过 Chrome Web Store 审核。源码可直接审计；插件不会向外部服务上传文章、图片或浏览历史。
