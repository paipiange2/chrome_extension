# Cookie 获取查看器（Cookie Getter）

一个本地运行的 Chrome / Edge Manifest V3 扩展，用于获取、查看、复制和导入任意网站的 Cookie。支持按名称筛选、隐私窗口对照、字符串 / JSON / Netscape 格式互转，以及目标站点的 Cookie 导出与清空。

🔗 **开源地址**：[https://github.com/paipiange2/chrome_extension](https://github.com/paipiange2/chrome_extension)

## 功能

- **获取当前网站 Cookie**：在目标网站页面点击扩展图标即可读取当前域名下的 Cookie（含 HttpOnly），可留空获取全部，或填写 `sessionid, token` 等名称只提取指定项。
- **隐私窗口对照**：在无痕窗口中使用时，同时显示隐私窗口与普通窗口两套 Cookie，便于区分登录态。
- **粘贴字符串提取**：粘贴 `name=value; name2=value2` 形式的 Cookie 字符串，提取目标名称并输出标准 `name=value; ...` 结果。
- **导入任意站点 Cookie**：在「导入 / 管理 Cookie」页输入目标站点（或一键取当前标签页作为目标），粘贴或拖入 Cookie 字符串、JSON（EditThisCookie / Cookie-Editor / Playwright）或 Netscape `cookies.txt`，可先「预览解析」查看将写入的域名、属性与状态，再一键导入。
- **目标站点管理**：查看当前 Cookie、复制为 JSON 或请求头字符串、两步确认清空目标站点 Cookie。

## 安装

1. 打开 Chrome 或 Edge，访问 `chrome://extensions/`。
2. 开启右上角「开发者模式」，点击「加载已解压的扩展程序」。
3. 选择本目录（包含 `manifest.json` 的 `cookie-getter` 文件夹）。
4. 打开任意网站，点击工具栏中的扩展图标即可使用。

`firefox/` 子目录是适配 Firefox 的简化版（仅获取与提取，不含导入管理），在 `about:debugging` 中临时载入或按需打包。

## 权限说明

- `cookies` / `host_permissions: <all_urls>`：读取并写入用户所选网站的 Cookie。
- `activeTab` / `tabs`：识别当前标签页域名、刷新或打开目标站点。
- `storage`：仅保存本扩展的界面偏好（当前选中的页签、目标站点、勾选项）。

## 隐私与安全提醒

- 所有数据处理都在本地浏览器内完成，无后台服务器、无网络请求、无统计埋点，也不会把 Cookie 上传到任何地方。
- Cookie 可能包含登录会话凭证，等同于账号密码：请勿把导出的 Cookie 分享给不可信的人或粘贴到不可信网站；使用完毕后可在目标站点页面点击「清空站点 Cookie」或退出登录。
- 导入他人 Cookie 可能使你登录他人账号，请仅用于本人账号的本地调试、迁移或格式转换。
- 「清空站点 Cookie」会删除目标站点当前浏览器的全部 Cookie 并可能导致退出登录，操作前会要求二次点击确认。
