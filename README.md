# Chrome 扩展插件合集 (Chrome Extensions)

实用、高效、开源的 Chrome / Chromium 浏览器扩展插件库。

---

## 📦 插件列表

| 插件目录 | 插件名称 | 说明 | 状态 |
| :--- | :--- | :--- | :--- |
| **[`pan-link-sniffer`](./pan-link-sniffer)** | **网盘链接助手** | 智能嗅探网页中网盘链接与提取码，支持一键直达与提取码自动复制 | ✅ 已就绪 |
| **[`wechat-capture-extension`](./wechat-capture-extension)** | **公众号一键长截图** | 微信公众号长文章滚动逐屏截图拼接，横向轮播贴图逐张截图，支持导出文案 TXT，纯本地运行 | ✅ 已就绪 |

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

## 🛠️ 本地测试与校验

插件包含单元测试与语法校验，在根目录执行测试：

```bash
# 验证核心解析模块
node pan-link-sniffer/test/test-extractor.js

# 验证 Manifest 配置与 JavaScript 语法
node pan-link-sniffer/test/test-manifest.js
```

---

## 📄 License

MIT License
