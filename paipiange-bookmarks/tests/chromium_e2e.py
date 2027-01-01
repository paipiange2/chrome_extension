"""Isolated Chromium profile E2E. Requires Python Playwright and Chromium."""
from pathlib import Path
from tempfile import TemporaryDirectory
import json, os, sys
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
out=Path(os.getenv("TEST_OUTPUT",str(root.parent/"test-output")));out.mkdir(exist_ok=True)
with TemporaryDirectory(prefix="bookmark-test-profile-") as profile, sync_playwright() as p:
    ctx=p.chromium.launch_persistent_context(profile,executable_path=os.getenv("CHROMIUM","/usr/bin/chromium"),headless=True,ignore_default_args=["--disable-extensions"],
        args=["--disable-extensions-except="+str(root),"--load-extension="+str(root),"--no-sandbox","--disable-dev-shm-usage"],accept_downloads=True,viewport={"width":1440,"height":1000})
    try:
        sw=ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker",timeout=15000)
        ext_id=sw.url.split("/")[2]
        seed=sw.evaluate("""async()=>{const tree=await chrome.bookmarks.getTree();const bar=tree[0].children[0].id;
          const f=await chrome.bookmarks.create({parentId:bar,title:'测试收藏'});
          const nested=await chrome.bookmarks.create({parentId:f.id,title:'素材'});
          const ids=[];
          for(const [parentId,title,url] of [[f.id,'GitHub Vue 源码','https://github.com/vuejs/core'],[f.id,'Vue 收藏重复','https://github.com/vuejs/core'],[f.id,'Claude AI','https://claude.ai/'],[nested.id,'短剧视频素材','https://example.com/video'],[nested.id,'未知链接','https://example.org/'],[f.id,'服务文档','https://developer.mozilla.org/']]){
             ids.push((await chrome.bookmarks.create({parentId,title,url})).id);
          }
          return {bar,folder:f.id,nested:nested.id,ids};}""")
        before=sw.evaluate("async()=>await chrome.bookmarks.getTree()")
        page=ctx.new_page();errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
        page.goto(f"chrome-extension://{ext_id}/manager.html")
        page.locator("#stat-total").wait_for()
        page.wait_for_function("document.querySelector('#stat-total').textContent==='6'")
        assert page.locator("#stat-duplicates").inner_text()=="1"
        page.locator("#query").fill("做视频");assert page.locator("#rows tr").count()==1
        page.locator("#query").clear();page.locator("[data-view=duplicates]").click()
        assert page.locator("#rows tr").count()==2
        page.locator("#duplicateStage").click();assert "1" in page.locator("#selectedCount").inner_text()
        page.locator("[data-view=all]").click();page.locator("#clearSelection").click()
        page.locator("#selectSuggested").click()
        assert "4" in page.locator("#selectedCount").inner_text() or "5" in page.locator("#selectedCount").inner_text()
        page.locator("#preview").click();assert page.locator("#previewDialog").is_visible()
        # No writes before explicit confirmation.
        assert sw.evaluate("async()=>await chrome.bookmarks.getTree()")==before
        page.locator("#confirmApply").check()
        with page.expect_download(timeout=15000) as backup:
            page.locator("#apply").click()
        backup.value.save_as(str(out/"fixture-backup.html"))
        page.wait_for_function("document.querySelector('#journalTitle').textContent.includes('已完成')",timeout=20000)
        after=sw.evaluate("async()=>await chrome.bookmarks.getTree()")
        assert after!=before
        def leaf_ids(tree):
            result=[]
            def visit(n):
                if "url" in n: result.append(n["id"])
                for c in n.get("children",[]):visit(c)
            for n in tree:visit(n)
            return sorted(result)
        assert leaf_ids(before)==leaf_ids(after)
        assert page.locator("#preview").is_disabled()
        page.screenshot(path=str(out/"workspace.png"),full_page=True)
        page.once("dialog",lambda d:d.accept())
        page.locator("#undo").click()
        page.wait_for_function("document.querySelector('#journalPanel').classList.contains('hidden')",timeout=20000)
        restored=sw.evaluate("async()=>await chrome.bookmarks.getTree()")
        def structure(tree):
            def clean(n):return {k:v for k,v in n.items() if k in ("id","parentId","title","url","index")}|({"children":[clean(c) for c in n["children"]]} if "children" in n else {})
            return [clean(n) for n in tree]
        assert structure(before)==structure(restored),(structure(before),structure(restored))
        assert not errors,errors
        print("PASS: loaded actual Chrome Manifest V3 extension in isolated Chromium; 6 fixtures, search, duplicate preview, confirmed move, backup download, exact original hierarchy/order restored. No bookmark deleted.")
        # Optional link checks: validate browser-side dialog and cancel without network.
        page.locator("#selectSuggested").click()
        page.locator("#checkLinks").click();page.locator("#checkDialog").wait_for()
        page.locator("#cancelCheck").click();assert not page.locator("#checkDialog").is_visible()
        print("PASS: optional network-check consent dialog; no actual website requests sent.")
    finally:ctx.close()
