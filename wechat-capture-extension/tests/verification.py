"""Real Chromium screenshot+content-script test that does NOT install an extension.
The sandbox Chrome has managed policies blocking extension installs and all navigation;
page.set_content and CDP still permit testing the actual screenshot command and injected
scrolling/content-selection script. No external network/WeChat needed.
"""
import base64
import json
from io import BytesIO
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent

MOCK_CHROME = '''delete window.__wechatScreenshotInjected; window.__captureHandlers = [];
window.chrome = window.chrome || {};
chrome.runtime = {onMessage:{addListener:(fn) => window.__captureHandlers.push(fn)}};'''


def make_html(height, pics=False):
    # Draw article in center; separate body background proves the content crop works.
    blocks = ''.join(f'<div class="block" style="height:{height//5}px">第{i+1}屏截图测试</div>' for i in range(5))
    image = '''<img id="lazy" width="260" height="100" data-src="data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'260\' height=\'100\'%3E%3Crect width=\'260\' height=\'100\' fill=\'red\'/%3E%3C/svg%3E" />''' if pics else ''
    return f'''<!doctype html><html><head><meta charset="utf-8"><title>测试网页</title>
<style>body{{margin:0;background:rgb(230,230,230)}}.rich_media_area_primary{{width:660px;margin:auto;background:#fff;padding:20px;box-sizing:border-box}}.block{{background:linear-gradient(#e9eeff,#fcf4ff);border-top:6px solid purple;margin:3px}}</style></head><body>
<div id="js_article"><div class="rich_media_area_primary"><h1 id="activity-name">截图流程自动测试</h1>{blocks}{image}</div></div></body></html>'''


def request(page, action, **kwargs):
    return page.evaluate('''([action, obj]) => new Promise(resolve => {
        const msg = {type:'WX_SCREENSHOT_CONTENT', action, ...obj};
        const received = window.__captureHandlers[0](msg, null, resolve);
        if (received === false) resolve(null);
    })''', [action, kwargs])


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path='/usr/bin/chromium', headless=True, args=['--no-sandbox'])
        try:
            page = browser.new_page(viewport={'width': 1220, 'height': 800})
            cdp = page.context.new_cdp_session(page)
            print('CHROMIUM:', browser.version)
            for height, mode, expect_parts in [(3500, 'smart', 1), (10000, 'smart', 2), (3500, 'full', 1)]:
                page.set_content(make_html(height, pics=True), wait_until='load')
                page.evaluate(MOCK_CHROME)
                page.add_script_tag(path=str(ROOT/'content.js'))
                page.evaluate('window.scrollTo(0, 220)')
                scroll_y = page.evaluate('window.scrollY')
                result = request(page, 'PREPARE', mode=mode)
                assert result['ok'], result
                data = result['data']
                bounds = data['bounds']
                assert bounds['height'] > height-100
                if mode == 'smart':
                    assert 650 <= bounds['width'] <= 670, bounds
                    assert bounds['x'] > 200
                    assert bounds['kind'] == 'article'
                else:
                    assert bounds['width'] == 1220, bounds
                    assert bounds['kind'] == 'whole-page'
                # Same CDP Page.captureScreenshot command parameters as extension background.js
                chunks=[]
                offset=0
                while offset < bounds['height']:
                    h=min(7200,bounds['height']-offset)
                    image = cdp.send('Page.captureScreenshot',{
                        'format':'png','captureBeyondViewport':True,'fromSurface':True,
                        'clip':{'x':bounds['x'],'y':bounds['y']+offset,'width':bounds['width'],'height':h,'scale':1}
                    })
                    raw=base64.b64decode(image['data'])
                    pic=Image.open(BytesIO(raw))
                    pic.verify()
                    pic=Image.open(BytesIO(raw))
                    assert abs(pic.width-bounds['width'])<=1, (pic.size,bounds)
                    assert abs(pic.height-h)<=1, (pic.size,h)
                    chunks.append(pic.size)
                    offset+=h
                assert len(chunks)==expect_parts, chunks
                if mode == 'smart':
                    # Main article white top; this pixel should not be grey side margin.
                    screenshot = cdp.send('Page.captureScreenshot',{
                        'format':'png','captureBeyondViewport':True,
                        'clip':{'x':bounds['x'],'y':bounds['y'],'width':bounds['width'],'height':min(400,bounds['height']),'scale':1}
                    })
                    pic=Image.open(BytesIO(base64.b64decode(screenshot['data'])))
                    pixel=pic.getpixel((2,2))[:3]
                    assert pixel==(255,255,255), pixel
                lazy=page.locator('#lazy').evaluate('(img) => img.complete && img.naturalWidth > 0')
                assert lazy, 'lazy-loaded image did not finish'
                request(page,'RESTORE')
                assert abs(page.evaluate('window.scrollY')-scroll_y)<=1, 'scroll position not restored'
                print(f'PASS: mode={mode}; content={bounds["width"]}×{bounds["height"]}; images={chunks}; lazy loaded=yes; scroll restored=yes')
            print('ALL SCREENSHOT ENGINE TESTS PASSED')
        finally:
            browser.close()
if __name__=='__main__': run()
