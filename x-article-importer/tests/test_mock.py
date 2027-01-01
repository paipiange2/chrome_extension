from playwright.sync_api import sync_playwright
from pathlib import Path
import json, zipfile, io
base=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
 page=b.new_page()
 page.set_content('''<html><body><input placeholder="添加标题"><div class="public-DraftEditor-content" contenteditable="true" role="textbox" style="height:300px;border:1px solid black"></div><script>document.querySelector('[contenteditable]').addEventListener('paste',e=>{e.preventDefault();if(e.clipboardData.files.length){let img=document.createElement('img');img.src=URL.createObjectURL(e.clipboardData.files[0]);let r=getSelection().getRangeAt(0);r.deleteContents();r.insertNode(img)}else{document.querySelector('[contenteditable]').innerHTML=e.clipboardData.getData('text/html')}})</script></body></html>''')
 page.add_script_tag(path=str(base/'parser.js'))
 page.add_script_tag(content=(base/'content.js').read_text().replace("mode:'closed'","mode:'open'").replace("if(articleRoute())","if(true)").replace("if(stop||!articleRoute())","if(stop)"))
 page.get_by_role('button',name='导入图文',exact=True).click()
 data=io.BytesIO();png=bytes.fromhex('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000000020001e221bc330000000049454e44ae426082')
 with zipfile.ZipFile(data,'w',compression=zipfile.ZIP_DEFLATED) as z:
  z.writestr('x-article.md','---\ntitle: 测试文章\n---\n\n# 开头\n\n**测试正文内容**，图文导入。\n\n![截图](images/test.png)\n\n## 结尾\n\n第二段。');z.writestr('images/test.png',png)
 page.locator('#pick').set_input_files({'name':'sample.zip','mimeType':'application/zip','buffer':data.getvalue()})
 page.wait_for_function("document.querySelector('#x-import-host').shadowRoot.querySelector('#summary').textContent.includes('测试文章')")
 page.get_by_role('button',name='导入到草稿',exact=True).click()
 page.wait_for_function("document.querySelector('.public-DraftEditor-content img') !== null",timeout=10000)
 assert page.locator('input[placeholder="添加标题"]').input_value()=='测试文章'
 assert page.locator('.public-DraftEditor-content strong').inner_text()=='测试正文内容'
 assert page.locator('.public-DraftEditor-content').inner_text().find('第二段')>=0
 result=page.evaluate('''() => {const a=XImportParser.parse('<html><title>HTML test</title><body><h1>示例</h1><script>evil()</script><p><strong>粗体</strong><img src="images/a.png" onerror="evil()"></p><a href="javascript:evil()">链接</a></body></html>','article.html');return a}''')
 assert result['title']=='示例' and len(result['pics'])==1 and 'evil' not in result['html']
 print('PASS: ZIP/Markdown/HTML parsing, sanitation, title and formatted text insertion, mock image paste.')
 b.close()
