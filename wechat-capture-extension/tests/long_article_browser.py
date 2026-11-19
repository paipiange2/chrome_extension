"""Verify real Chrome scrolling + viewport captures + real offscreen Canvas PNG assembly.
Run: python tests/long_article_browser.py (Playwright, Chromium and Pillow required).
No extension installation and no WeChat content is used.
"""
import base64
import hashlib
import io
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
CONTENT_BOOT = '''
window.__captureHandlers=[];
window.chrome={runtime:{onMessage:{addListener:(fn)=>window.__captureHandlers.push(fn)}}};
'''
OFFSCREEN_BOOT = '''
if (!crypto.randomUUID) crypto.randomUUID = () => 'test-uuid-' + Math.random().toString(36).slice(2);
window.__offscreenHandlers=[];
window.chrome={runtime:{onMessage:{addListener:(fn)=>window.__offscreenHandlers.push(fn)}}};
'''


def request(page, action, **args):
    return page.evaluate('''([action, args])=>new Promise(resolve=>
        window.__captureHandlers[0]({type:'WX_SCREENSHOT_CONTENT',action,...args},null,resolve))''', [action,args])


def offrequest(page, action, **args):
    return page.evaluate('''([action, args])=>new Promise(resolve=>
        window.__offscreenHandlers[0]({target:'wx-capture-offscreen',action,...args},null,resolve))''', [action,args])


def make_html():
    sections=''.join(
        f'<section id="section-{i}" style="height:1350px;background:rgb({(i*31)%220+20},{(i*17)%220+20},{(i*53)%220+20})"><h2>第{i}段 - 独立页面内容</h2><p>这一段不能被第一段覆盖。</p></section>'
        for i in range(1,10)
    )
    return f'''<!doctype html><html><head><meta charset="utf-8"><title>测试长文章</title>
    <style>html{{scroll-behavior:smooth}}body{{margin:0;background:#f5f6f7}}
    header{{position:fixed;top:0;left:0;width:100%;height:80px;background:#222;color:white;z-index:10}}
    .rich_media_area_primary{{width:680px;margin:auto;background:white;box-sizing:border-box;}}
    section{{padding:30px;box-sizing:border-box;font-size:32px;border-top:7px dashed white}}
    </style></head><body><header>固定顶部栏（应被跳过）</header>
    <div id="js_article"><div class="rich_media_area_primary">
    <h1 id="activity-name">长图分段测试</h1>{sections}<p style="font-size:30px">文章结尾</p>
    </div></div></body></html>'''


def render(browser, viewport_width, viewport_height, scroll_start=200):
    ctx=browser.new_context(viewport={'width':viewport_width,'height':viewport_height},device_scale_factor=1)
    page=ctx.new_page()
    page.set_content(make_html(),wait_until='load')
    page.evaluate(CONTENT_BOOT)
    page.add_script_tag(path=str(ROOT/'content.js'))
    offpage=ctx.new_page()
    offpage.set_content('<html><body></body></html>')
    offpage.evaluate(OFFSCREEN_BOOT)
    offpage.add_script_tag(path=str(ROOT/'offscreen.js'))
    page.evaluate('(y)=>window.scrollTo({top:y,behavior:"instant"})',scroll_start)
    original=page.evaluate('window.scrollY')
    preparation=request(page,'PREPARE',mode='smart')
    assert preparation['ok'],preparation
    info=preparation['data']; bounds=info['bounds']
    assert info['kind']=='article',info
    width=round(bounds['width']); height=round(bounds['height'])
    assert height>=11000,info
    cdp=ctx.new_cdp_session(page)
    cdp.send('Page.enable')
    hashes=[]
    stitched=[]
    for partIndex, offset in enumerate(range(0,height,3500)):
        partHeight=min(3500,height-offset)
        job=f'case-{viewport_width}-{partIndex}'
        started=offrequest(offpage,'START_ASSEMBLY',id=job,width=width,height=partHeight)
        assert started['ok'],started
        localY=0
        while localY<partHeight:
            rowY=offset+localY
            pos=request(page,'SCROLL_TILE',offsetY=rowY,offsetX=0)
            assert pos['ok'],pos
            v=pos['data']
            tileHeight=min(partHeight-localY,v['availableHeight'])
            assert tileHeight>0,(partIndex,rowY,v)
            shot=cdp.send('Page.captureScreenshot',{'format':'png','fromSurface':True,'captureBeyondViewport':False})
            frame=base64.b64decode(shot['data'])
            frame_hash=hashlib.sha256(frame).hexdigest()
            # Visible frames that represent successive different scroll positions must differ.
            if hashes and abs(hashes[-1][1]-v['scrollY'])>20 and hashes[-1][2]!=v['visualSignature']:
                assert frame_hash!=hashes[-1][0],f'Duplicate raster with changed DOM at y={rowY}'
            hashes.append((frame_hash,v['scrollY'],v['visualSignature']))
            add=offrequest(offpage,'PUT_TILE',id=job,data=shot['data'],
                crop={'x':v['sourceX'],'y':v['sourceY'],'width':width,'height':tileHeight,
                      'viewportWidth':v['viewportWidth'],'viewportHeight':v['viewportHeight']},
                destX=0,destY=localY)
            assert add['ok'],add
            localY+=tileHeight
        result=offrequest(offpage,'FINISH_ASSEMBLY',id=job)
        assert result['ok'],result
        b64=offpage.evaluate('''async url=>{const b=await (await fetch(url)).blob();
          const d=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(b)});
          return d.split(',')[1]}''',result['url'])
        image=Image.open(io.BytesIO(base64.b64decode(b64))).convert('RGB')
        assert image.size==(width,partHeight),image.size
        stitched.append(image)
        rv=offrequest(offpage,'REVOKE_URL',key=result['key']); assert rv['ok']
    # RGB colors in distinct bands must survive when all pieces are joined.
    whole=Image.new('RGB',(width,height))
    y=0
    for im in stitched:
        whole.paste(im,(0,y)); y+=im.height
    for i in range(1,10):
        # Every colored block starts after the title and is 1350 CSS px tall.
        sampleY=int((page.evaluate('document.getElementById("section-'+str(i)+'").getBoundingClientRect().top+window.scrollY')-bounds['y'])+350)
        pixel=whole.getpixel((width//2,sampleY))
        expected=((i*31)%220+20,(i*17)%220+20,(i*53)%220+20)
        assert all(abs(a-b)<=1 for a,b in zip(pixel,expected)),f'section {i}: got {pixel}, expected {expected}, y={sampleY}'
    request(page,'RESTORE')
    assert abs(page.evaluate('window.scrollY')-original)<2,'Original scroll not restored'
    print(f'PASS viewport={viewport_width}x{viewport_height}: {len(stitched)} PNG parts, {len(hashes)} real viewport screenshots, 9 distinct section colors, original scroll restored')
    ctx.close()


def main():
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
        try:
            render(browser,1000,760)
            render(browser,760,600)
        finally:
            browser.close()
    print('ALL LONG ARTICLE BROWSER TESTS PASSED')

if __name__=='__main__': main()
