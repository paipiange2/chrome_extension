# 验证记录

- manifest.json JSON 解析：通过。
- content.js / background.js Node.js 语法检查：通过。
- Chromium 模拟 DOM：普通帖子工具栏、正文、原图 URL、来源链接、Markdown 生成通过。
- Chromium 模拟 DOM + 模拟剪贴板及图片响应：富文本、加粗和内嵌图片生成通过。
- Chromium 模拟 DOM：长文章标题与正文、动态工具栏识别通过。
- 未完成：真实扩展安装后的端到端测试（测试环境导航被浏览器管理策略阻止）、真实 CDN 获取、真实系统剪贴板以及第三方编辑器粘贴测试。上述模拟通过不代表真实 X 页面全部兼容。
