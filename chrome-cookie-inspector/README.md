# Cookie Inspector · 拍片哥

一个 Manifest V3 Chrome 插件，用于开发者和用户查看自己当前网页的 Cookie。

🔗 **开源地址**：[https://github.com/paipiange2/chrome_extension](https://github.com/paipiange2/chrome_extension)

## 安装

1. 解压 ZIP，得到 `cookie-inspector` 文件夹。
2. 在 Chrome 地址栏打开 `chrome://extensions/`。
3. 开启右上角「开发者模式」。
4. 点击「加载已解压的扩展程序」，选择含有 `manifest.json` 的文件夹。
5. 打开任意普通网站，点击扩展图标，选择 Cookie Inspector。
6. 点击「授权并读取」，在 Chrome 的授权提示中允许访问当前网站。

## 功能

- 查看匹配当前网页 URL 的普通 Cookie，包括 HttpOnly 标记的 Cookie。
- 按名称、域名和路径搜索。
- 默认遮挡 Cookie 值；可单个显示/隐藏或复制。
- 显示域名、路径、Secure、HttpOnly、Session、SameSite 和有效期。
- 刷新当前网页的 Cookie 数据、撤销当前网站授权。
- 无后台脚本，无网络请求，无数据库，无 Cookie 持久化。

## 注意

- Cookie 如含登录会话令牌，请保密，不要分享或粘贴到不可信网站。
- 插件只读取匹配当前 URL 的未分区 Cookie，不读取整个浏览器、其他站点、其他路径下不适用于当前 URL 的 Cookie。
- chrome:// 内部页面、扩展页面等不支持读取。
- Chrome 权限 API 按协议和主机匹配授权，插件只将访问限定在当前网页 URL。
- 使用官方 `chrome.cookies.getAll` API。参考：https://developer.chrome.com/docs/extensions/reference/api/cookies
- 此版本不包含自动导出、批量复制、修改 Cookie 或第三方服务器同步功能。
