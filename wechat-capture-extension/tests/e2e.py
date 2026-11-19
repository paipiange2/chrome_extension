"""Run with python tests/e2e.py; needs playwright + system Chromium.
Creates an isolated test extension copy with permission for http://127.0.0.1.
Uses mock WeChat-like content only, not real WeChat credentials.
"""
import json
import os
import shutil
import socket
import tempfile
import threading
import time
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path

from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

EXT_ROOT = Path(__file__).resolve().parent.parent


def wait_until(fn, timeout=75, step=.25):
    started = time.monotonic()
    last = None
    while time.monotonic() - started < timeout:
        last = fn()
        if last:
            return last
        time.sleep(step)
    raise AssertionError(f'timeout after {timeout}s; last={last}')


def main():
    work = Path(tempfile.mkdtemp(prefix='wx-capture-e2e-'))
    print('Test work:', work, flush=True)
    www = work / 'www'
    www.mkdir()
    ext = work / 'extension'
    shutil.copytree(EXT_ROOT, ext, ignore=shutil.ignore_patterns('tests', '__pycache__'))
    manifest_file = ext / 'manifest.json'
    manifest = json.loads(manifest_file.read_text())
    manifest['host_permissions'] = ['http://127.0.0.1/*']
    manifest_file.write_text(json.dumps(manifest))

    im = Image.new('RGB', (500, 300), (27, 183, 155))
    draw = ImageDraw.Draw(im)
    draw.text((100, 100), 'LAZY IMAGE LOADED', fill='black')
    im.save(www/'lazy.png')
    (www/'article.html').write_text('''<!doctype html><html><head><meta charset="utf-8"><title>浏览器测试页</title>
<style>html{background:#f1f1f1} body{margin:0;font-family:Arial} .rich_media_area_primary{box-sizing:border-box;margin:0 auto;max-width:700px;padding:26px;background:#fff}h1{font-size:29px}p{line-height:2;font-size:20px;margin:0 0 24px}.loader{width:500px;height:300px;background:#ddd} </style></head>
<body><article id="js_article"><section class="rich_media_area_primary"><h1 id="activity-name">测试公众号文章</h1>
<div id="js_content"><p>这是文章开头。</p><p>无关的页面左右空白应该裁剪。</p>
<script>for(let i=0;i<75;i++)document.write(`<p>测试正文第 ${i} 段，长截图不应该遗漏这个位置。</p>`);</script>
<img width="500" height="300" class="loader" data-src="/lazy.png" alt="lazy" />
<script>document.addEventListener('scroll',()=>{for(const img of document.querySelectorAll('img[data-src]'))if(img.getBoundingClientRect().top<innerHeight+250){img.src=img.dataset.src;img.removeAttribute('data-src')}})</script>
<p>文章结束文字：这是文章底部。</p></div></section></article>
</body></html>''', encoding='utf-8')
    (www/'long.html').write_text('''<!doctype html><html><head><meta charset="utf-8"><title>超长截图测试</title>
<style>body{margin:0;background:#eee}.rich_media_area_primary{max-width:720px;margin:auto;background:white;padding:25px;box-sizing:border-box}.segment{height:1900px;background:linear-gradient(#e2efff,#f1fff0);border-top:12px solid #5832c8;padding:20px;font-size:25px;box-sizing:border-box}</style></head>
<body><section class="rich_media_area_primary"><h1 id="activity-name">超长文章的分段测试</h1>
<div class="segment">第一屏</div><div class="segment">第二屏</div><div class="segment">第三屏</div><div class="segment">第四屏</div><div class="segment">第五屏</div></section></body></html>''', encoding='utf-8')
    (www/'image.html').write_text('''<!doctype html><html><head><meta charset="utf-8"><title>公众号图片消息示例</title>
<style>body{margin:0;background:#ddd}.rich_media_area_primary{width:660px;margin:auto;background:#fff;padding:20px;box-sizing:border-box}img{width:500px;height:300px;display:block;margin:100px auto}</style></head>
<body><div id="js_article"><div class="rich_media_area_primary"><h1 id="activity-name">图片消息长截图测试</h1><img src="/lazy.png"/><img src="/lazy.png"/><img src="/lazy.png"/></div></div></body></html>''', encoding='utf-8')
    class Handler(SimpleHTTPRequestHandler):
        def log_message(self, fmt, *args):
            pass
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=www))
    port=server.server_port
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as p:
            ctx = p.chromium.launch_persistent_context(
                user_data_dir=str(work/'profile'), executable_path='/usr/bin/chromium', headless=True,
                accept_downloads=True, downloads_path=str(work/'downloads'),
                args=[f'--disable-extensions-except={ext}', f'--load-extension={ext}', '--no-sandbox', '--disable-dev-shm-usage']
            )
            try:
                worker = wait_until(lambda: next((w for w in ctx.service_workers if w.url.startswith('chrome-extension://')), None),timeout=20)
                extension_id = worker.url.split('/')[2]
                print('Loaded extension ID:', extension_id, flush=True)
                page = ctx.new_page()
                extension_page=ctx.new_page()
                extension_page.goto(f'chrome-extension://{extension_id}/popup.html')
                status_js = 'async () => (await chrome.storage.local.get("captureStatus")).captureStatus'
                def run_case(name, path, mode, expect_min_parts, expect_max_parts, expected_width_range):
                    page.goto(f'http://127.0.0.1:{port}/{path}')
                    page.wait_for_load_state('load')
                    page.evaluate('window.scrollTo(0, 240)')
                    initial_scroll = page.evaluate('window.scrollY')
                    tid = extension_page.evaluate('async (url) => (await chrome.tabs.query({})).find(t => t.url === url)?.id', page.url)
                    assert tid is not None, 'tab not found'
                    before = {x['id'] for x in extension_page.evaluate('async () => await chrome.downloads.search({state:"complete"})')}
                    extension_page.evaluate('chrome.storage.local.remove("captureStatus")')
                    resp = extension_page.evaluate('async ([tabId, mode]) => chrome.runtime.sendMessage({type:"START_CAPTURE",tabId,mode})', [tid, mode])
                    assert resp.get('ok'), f'START_CAPTURE failed {resp}'
                    print(f'[{name}] started', flush=True)
                    def complete():
                        s = extension_page.evaluate(status_js)
                        if s and s.get('tabId') == tid and s.get('state') in ('done', 'error'):
                            return s
                        return None
                    s = wait_until(complete, timeout=115)
                    print(f'[{name}] result:', s['message'], flush=True)
                    assert s['state'] == 'done', s
                    count = int(s['message'].split('已保存 ')[1].split(' 张')[0])
                    assert expect_min_parts <= count <= expect_max_parts, (count, name)
                    downloads = extension_page.evaluate('async () => (await chrome.downloads.search({state:"complete"})).map(x=>({filename:x.filename,id:x.id}))')
                    related = [Path(x['filename']) for x in downloads if x['id'] not in before and name in Path(x['filename']).name]
                    # Images can have article titles, not test scenario labels.
                    print(f'[{name}] files:', [str(x) for x in related], flush=True)
                    assert len(related) == count, (related, count)
                    for filename in related:
                        assert filename.exists(), f'missing download {filename}'
                        with Image.open(filename) as f:
                            assert f.format == 'PNG'
                            assert expected_width_range[0] <= f.width <= expected_width_range[1], (name, f.size)
                            assert f.height >= 150, (name, f.size)
                            print(f'[{name}] image: {f.width}x{f.height}',flush=True)
                    # Restore happens just after the `done` status; allow a moment.
                    wait_until(lambda: abs(page.evaluate('window.scrollY') - initial_scroll) <= 1, timeout=5)
                    return related, page
                # output files carry Chinese article title, match with an identifying substring
                run_case('测试公众号文章', 'article.html', 'smart', 1, 3, (600, 800))
                # Explicitly check that lazy image has loaded after scrolling.
                assert page.locator('img').evaluate('(img) => img.complete && img.naturalWidth > 0'), 'lazy image not loaded'
                run_case('超长文章的分段测试', 'long.html', 'smart', 2, 3, (650, 800))
                run_case('图片消息长截图测试', 'image.html', 'smart', 1, 1, (600, 800))
                run_case('测试公众号文章', 'article.html', 'full', 1, 3, (900, 2000))
                print('ALL E2E TESTS PASSED', flush=True)
            finally:
                ctx.close()
    finally:
        server.shutdown()
        # Leave generated files in /tmp only when debugging enabled.
        if os.environ.get('KEEP_E2E') != '1':
            shutil.rmtree(work, ignore_errors=True)

if __name__=='__main__': main()
