# 扩展管家

一个基于 Manifest V3 的 Chrome 扩展管理器。启用中的扩展始终置顶，并支持按名称、首次发现时间和版本更新时间排序。

🔗 **开源地址**：[https://github.com/paipiange2/chrome_extension](https://github.com/paipiange2/chrome_extension)

## 安装

1. 在 Chrome 地址栏打开 `chrome://extensions/`。
2. 打开右上角“开发者模式”。
3. 点击“加载已解压的扩展程序”，选择本目录。
4. 点击工具栏中的“扩展管家”图标打开管理页。

## 时间字段

Chrome Management API 不提供真实的安装时间或更新时间。管理器将首次发现扩展的时间作为“创建时间”，并在检测到版本号变化时更新“更新时间”。
