# HTTP 调试助手

一个简单的 Chrome Manifest V3 扩展，用来快速调试 HTTP 请求。

🔗 **开源地址**：[https://github.com/paipiange2/chrome_extension](https://github.com/paipiange2/chrome_extension)

## 功能

- 发送 GET、POST 请求
- 选择常见 `Content-Type`
- 编辑并校验 JSON 请求体
- 展示状态码、耗时、响应大小和响应类型
- 自动格式化 JSON 响应，普通文本按原样显示
- 复制或清空响应内容
- 使用 `Ctrl + Enter`（macOS 为 `Command + Enter`）快速发送

## 安装

1. 打开 Chrome，在地址栏进入 `chrome://extensions/`。
2. 打开右上角的“开发者模式”。
3. 点击“加载已解压的扩展程序”。
4. 选择本项目目录：`D:\code\code_ai\chajian\http-request`。
5. 点击浏览器工具栏中的扩展图标即可使用。

## 权限说明

扩展声明了 `http://*/*` 和 `https://*/*` 主机权限，仅用于从扩展弹窗发送用户填写的 HTTP 请求。请求内容和响应不会上传到其他服务。

## 注意事项

- 仅支持 `http://` 和 `https://` 请求。
- 部分网站可能需要登录 Cookie、特定请求头或服务端鉴权；本最小版本暂不提供自定义 Header 编辑。
- 浏览器禁止设置的请求头仍然无法手动覆盖。
