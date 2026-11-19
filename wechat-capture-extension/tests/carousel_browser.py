"""Browser integration test for image carousel using actual injected content.js + Chromium CDP.
Does not require installing an extension (managed Chromium blocks extension installation).
Run: python tests/carousel_browser.py
"""
import base64
import hashlib
from io import BytesIO
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent

MOCK = '''delete window.__wechatScreenshotInjected;
window.__captureHandlers=[];
window.chrome={runtime:{onMessage:{addListener:(fn)=>window.__captureHandlers.push(fn)}}};'''

def request(page, action, **kwargs):
    return page.evaluate('''([action, payload])=> new Promise(resolve=>{
      window.__captureHandlers[0]({type:'WX_SCREENSHOT_CONTENT',action,...payload},null,resolve);
    })''', [action, kwargs])


def html(count=7, carousel=True):
    items=''.join(f'<li class="thumb {"active" if n==2 else ""}" data-index="{n}" style="background-image:url(\'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22200%22 height=%22300%22%3E%3Crect fill=%22rgb({20+n*29},100,{180-n*14})%22 width=%22200%22 height=%22300%22/%3E%3C/svg%3E\')"></li>' for n in range(count))
    card=f'''<div class="left">
      <img id="mainPicture" src="/not-found" width="490" height="640" />
      <ol id="thumbs">{items}</ol>
      </div>''' if carousel else '''<div class="left"><img id="mainPicture" width="490" height="640" src="data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'490\' height=\'640\'%3E%3Crect fill=\'green\' width=\'490\' height=\'640\'/%3E%3C/svg%3E"/></div>'''
    return f'''<!doctype html><html><head><meta charset="utf-8"><title>七张贴图测试</title>
    <style>
    body{{margin:0;background:#fefefe;font-family:sans-serif}}
    #shell{{width:1200px;margin:0 auto;display:flex;gap:145px}}
    .left{{width:700px}} #mainPicture{{display:block; margin:20px auto 28px;object-fit:contain}}
    #thumbs{{display:flex;overflow-x:auto;gap:12px; padding:0;margin:0;list-style:none;width:700px;height:120px}}
    .thumb{{list-style:none;box-sizing:border-box;cursor:pointer;flex:0 0 82px;width:82px;height:110px;background-size:cover;background-position:center;border:2px solid #aaa}}
    .thumb.active{{border-color:green}}
    .right{{width:400px;padding-top:5px}}.text{{line-height:2;font-size:20px}}
    </style></head><body>
    <main id="shell">{card}<section class="right"><h1 id="activity-name">WorkBuddy七张贴图</h1>
    <p class="text">公众号图片内容要包含完整多图，右侧文案也必须保存。模拟用户展示的公众号页面样式。</p></section></main>
    <script>
    function img(i) {{
      let colors=['red','lime','blue','purple','orange','cyan','yellow','pink'];
      const url='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="490" height="640"><rect width="490" height="640" fill="'+colors[i%colors.length]+'"/><text x="120" y="320" font-size="150">'+(i+1)+'</text></svg>');
      document.getElementById('mainPicture').src=url;
    }}
    document.querySelectorAll('.thumb').forEach(el=>el.addEventListener('click',()=>{{
      document.querySelectorAll('.thumb').forEach(e=>e.classList.remove('active'));
      el.classList.add('active');img(+el.dataset.index);
    }}));
    img(2);
    </script></body></html>'''


def run():
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
        try:
            page=browser.new_page(viewport={'width':1450,'height':900},device_scale_factor=1)
            cdp=page.context.new_cdp_session(page)
            page.set_content(html(),wait_until='load')
            page.evaluate(MOCK)
            page.add_script_tag(path=str(ROOT/'content.js'))
            res=request(page,'PREPARE',mode='auto')
            assert res['ok'],res
            data=res['data']
            assert data['kind']=='carousel' and data['count']==7,data
            assert data['initialIndex']==2,data
            assert '右侧文案' in data['text'],data
            seen=set()
            for i in range(7):
                sel=request(page,'CAROUSEL_SELECT',index=i)
                assert sel['ok'],sel
                clip=sel['data']['clip']
                assert 450 <= clip['width'] <= 500,clip
                assert 600 <= clip['height'] <= 650,clip
                shot=cdp.send('Page.captureScreenshot',{'format':'png','captureBeyondViewport':True,'fromSurface':True,'clip':{**clip,'scale':1}})
                pic=Image.open(BytesIO(base64.b64decode(shot['data'])))
                assert pic.width==490 and pic.height==640,(i,pic.size)
                key=hashlib.sha256(base64.b64decode(shot['data'])).hexdigest()
                assert key not in seen,f'repeated slide {i+1}'
                seen.add(key)
            request(page,'RESTORE')
            assert page.locator('.thumb.active').get_attribute('data-index')=='2','Original slide was not restored'
            print('PASS: 7-slide WeChat-like carousel, 7 distinct PNG shots, text extraction, original slide restored',flush=True)
            page.set_content(html(carousel=False),wait_until='load')
            page.evaluate(MOCK)
            page.add_script_tag(path=str(ROOT/'content.js'))
            res=request(page,'PREPARE',mode='auto')
            assert res['ok'] and res['data']['kind']=='article',res
            request(page,'RESTORE')
            print('PASS: no carousel -> original article screenshot branch',flush=True)
            page.set_content(html(carousel=False),wait_until='load')
            page.evaluate(MOCK)
            page.add_script_tag(path=str(ROOT/'content.js'))
            res=request(page,'PREPARE',mode='carousel')
            assert not res['ok'] and '横向贴图' in res['error'],res
            print('PASS: carousel-only mode does not silently screenshot wrong page',flush=True)
        finally: browser.close()

if __name__=='__main__':run()
