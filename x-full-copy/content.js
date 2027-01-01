'use strict';
(() => {
  const TWEET = 'article[data-testid="tweet"],article[role="article"]';
  const LONG = '[data-testid="twitterArticleRichTextView"],.x-article-body,[data-testid="articleRichTextView"],.longform-unstyled';
  const TITLE = '[data-testid="twitterArticleTitle"],[data-testid="articleTitle"],.x-article-title';
  const UI = '[data-xcopy-ui],button,[role="button"],[data-testid="socialContext"],script,style,svg,iframe,video,audio,form,input,textarea';
  const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const text = el => (el?.innerText || el?.textContent || '').trim();
  const imgKey = url => {try {return new URL(url).pathname.replace(/\.(jpg|jpeg|png|webp|gif)$/i,'');}catch{return url;}};
  function imageUrl(raw) {
    try { const u=new URL(raw,location.href); if(u.protocol!=='https:'||u.hostname!=='pbs.twimg.com'||!/^\/(media|card_img|article_cover_img|article_media|ext_tw_video_thumb|amplify_video_thumb|tweet_video_thumb)\//.test(u.pathname)) return ''; if(u.pathname.startsWith('/media/')) u.searchParams.set('name','orig'); return u.href; } catch{return '';}
  }
  function safeLink(raw) {try {const u=new URL(raw,location.href); return ['http:','https:'].includes(u.protocol)?u.href:'';}catch{return '';}}
  function statusUrl(root) {
    const time=root.querySelector('a[href*="/status/"] time'); const a=time?.closest('a')||root.querySelector('a[href*="/status/"]');
    const raw=a?.getAttribute('href')||location.href; const u=new URL(raw,location.href); const match=u.pathname.match(/\/(?:[^/]+\/status|i\/article)\/\d+/); return match?'https://x.com'+match[0]:u.origin+u.pathname;
  }
  function makeImage(url,alt,ctx) {
    const key=imgKey(url); if(!url||ctx.seen.has(key))return ''; ctx.seen.add(key); const idx=ctx.images.length; ctx.images.push({url,alt:alt||`配图 ${idx+1}`}); return `<figure style="margin:16px 0"><img data-xcopy-image="${idx}" src="${esc(url)}" alt="${esc(alt||'配图')}" style="max-width:100%;height:auto;display:block;border-radius:6px"></figure>`;
  }
  function mediaFrom(el,ctx) {
    let out=''; const candidates=el.matches('img')?[el]:Array.from(el.querySelectorAll('img')); for(const im of candidates) { if(im.closest('[data-testid="Tweet-User-Avatar"],[data-testid="UserAvatar-Container"]')) continue; const u=imageUrl(im.currentSrc||im.getAttribute('src')); if(u)out+=makeImage(u,im.getAttribute('alt'),ctx); }
    return out;
  }
  function clean(node,ctx) {
    if(node.nodeType===3) return esc(node.nodeValue);
    if(node.nodeType!==1) return ''; const el=node, tag=el.tagName.toLowerCase();
    if(el.matches('[data-xcopy-ui],script,style,svg,iframe,video,audio,form,input,textarea,[aria-hidden="true"]'))return '';
    if(tag==='img') { const u=imageUrl(el.currentSrc||el.getAttribute('src')); if(u)return makeImage(u,el.getAttribute('alt'),ctx); const alt=el.getAttribute('alt')||''; return alt && !/^https?:/.test(alt) && !/avatar/i.test(alt)?esc(alt):''; }
    if(el.matches('button,[role="button"]') && !el.querySelector('img'))return '';
    let inner=Array.from(el.childNodes).map(n=>clean(n,ctx)).join(''); if(tag==='br')return '<br>'; if(tag==='hr')return '<hr>'; if(!inner.trim())return '';
    if(tag==='a') {const href=safeLink(el.getAttribute('href'));return href?`<a href="${esc(href)}">${inner}</a>`:inner;}
    const style=el.getAttribute('style')||''; if(tag==='span' && (/font-weight:\s*(bold|[6-9]00)/i.test(style)))return `<strong>${inner}</strong>`;
    if(['p','h1','h2','h3','h4','h5','h6','ul','ol','li','blockquote','pre','code','strong','b','em','i','u','s','del','table','thead','tbody','tr','td','th','figcaption'].includes(tag))return `<${tag}>${inner}</${tag}>`;
    if(tag==='div' || tag==='section')return `<div>${inner}</div>`; return inner;
  }
  function collect(root,longMode=false) {
    const ctx={images:[],seen:new Set()}; const owner=root.closest(TWEET)||root;
    const articleBody=longMode?(root.matches(LONG)?root:root.querySelector(LONG)):root.querySelector(LONG);
    const isLong=!!articleBody; const scope=isLong?(articleBody.closest(TWEET)||articleBody.closest('main')||root):owner;
    const nameEl=scope.querySelector('[data-testid="User-Name"]')||owner.querySelector('[data-testid="User-Name"]');
    const author=text(nameEl).split('\n').map(x=>x.trim()).filter(x=>x && x!=='·').filter((x,i,a)=>a.indexOf(x)===i).slice(0,2).join(' ');
    const time=scope.querySelector('time'); const date=time?.getAttribute('datetime')||'';
    let url=statusUrl(owner); if(isLong&&/\/(status|article)\/\d+/.test(location.pathname))url='https://x.com'+location.pathname.replace(/\/(photo|video)\/\d+.*$/,'');
    let title='',body='',plain='';
    if(isLong){
      const titleEl=scope.querySelector(TITLE)||articleBody.querySelector('h1'); title=text(titleEl);
      const covers=scope.querySelectorAll('[data-testid="twitterArticleCoverImage"],[data-testid="articleCoverImage"],img[src*="/article_cover_img/"]');
      for(const cover of covers) if(!articleBody.contains(cover))body+=mediaFrom(cover,ctx);
      body+=Array.from(articleBody.childNodes).filter(n=>n!==titleEl).map(n=>clean(n,ctx)).join(''); plain=text(articleBody);
    } else {
      const parts=Array.from(owner.querySelectorAll('[data-testid="tweetText"]')).filter(e=>!e.closest('[data-testid="card.wrapper"]'));
      if(!parts.length){const fallback=owner.querySelector('[lang][dir="auto"]');if(fallback)parts.push(fallback);}
      for(const p of parts){body+=`<div style="white-space:pre-wrap;margin:10px 0">${clean(p,ctx)}</div>`;plain+=(plain?'\n\n':'')+text(p);}
      const photos=owner.querySelectorAll('[data-testid="tweetPhoto"],[data-testid="card.wrapper"] img,img[src*="pbs.twimg.com/media/"]'); for(const photo of photos)body+=mediaFrom(photo,ctx);
    }
    const truncated=Array.from(scope.querySelectorAll('[data-testid="tweet-text-show-more-link"],a,button,[role="button"]')).some(e=>/^(show more|显示更多|顯示更多|さらに表示|もっと見る|展开全文|查看全文)$/i.test(text(e)) && (e.closest(TWEET)===owner || articleBody?.contains(e)));
    if(!plain&&!ctx.images.length&&!title)throw new Error('没有识别到正文，请打开帖子详情或长文章阅读页。');
    const meta=[author,date].filter(Boolean).join(' · '); const header=`${title?`<h1>${esc(title)}</h1>`:''}${meta?`<p style="color:#666;font-size:14px">${esc(meta)}</p>`:''}`;
    const footer=`<p style="font-size:13px;color:#777">来源：<a href="${esc(url)}">${esc(url)}</a></p>`;
    const html=`<section style="font-family:Arial,sans-serif;line-height:1.8;font-size:16px;color:#222;overflow-wrap:anywhere">${header}${body}${footer}</section>`;
    const plainText=[title,meta,plain,...ctx.images.map(i=>i.url),`来源：${url}`].filter(Boolean).join('\n\n');
    const markdown=[title?'# '+title:'',meta,plain,...ctx.images.map(i=>`![${i.alt.replace(/[\[\]\\]/g,'')}](${i.url})`),`来源：${url}`].filter(Boolean).join('\n\n');
    return {title,author,url,html,plainText,markdown,images:ctx.images,truncated};
  }
  async function embed(data) {
    let used=0,failed=0; const results=[];
    // Sequential requests keep transient memory and network load bounded.
    for(const im of data.images) {
      if(used>=32*1024*1024){results.push(null);failed++;continue;}
      try {const r=await chrome.runtime.sendMessage({type:'xcopy-image',url:im.url}); if(!r?.ok||used+r.size>32*1024*1024)throw new Error('图片未嵌入');used+=r.size;results.push(r.data);} catch{results.push(null);failed++;}
    }
    const doc=new DOMParser().parseFromString(data.html,'text/html'); doc.querySelectorAll('[data-xcopy-image]').forEach(im=>{const i=Number(im.getAttribute('data-xcopy-image')); if(results[i])im.setAttribute('src',results[i]);im.removeAttribute('data-xcopy-image');});
    return {html:doc.body.innerHTML,failed};
  }
  function toast(message,warning=false) {
    document.querySelector('[data-xcopy-toast]')?.remove(); const el=document.createElement('div');el.dataset.xcopyToast='';el.dataset.xcopyUi=''; const sh=el.attachShadow({mode:'open'}); const div=document.createElement('div');div.textContent=message;div.style.cssText=`position:fixed;left:50%;bottom:32px;transform:translateX(-50%);z-index:2147483647;background:${warning?'#854d0e':'#17212e'};color:white;padding:13px 20px;border-radius:12px;font:14px/1.5 system-ui;box-shadow:0 5px 24px #0004;max-width:85vw;white-space:normal`;sh.append(div);document.body.append(el);setTimeout(()=>el.remove(),4500);
  }
  function legacyCopy(html,plain) {
    const handler=e=>{e.preventDefault();e.clipboardData.setData('text/html',html);e.clipboardData.setData('text/plain',plain);};document.addEventListener('copy',handler,{once:true});let ok=false;try{ok=document.execCommand('copy');}finally{document.removeEventListener('copy',handler);}if(!ok)throw new Error('浏览器未允许剪贴板写入');
  }
  let busy=false;
  async function run(root,longMode,action) {
    if(busy){toast('正在处理上一条内容');return;} busy=true;
    try {
      const data=collect(root,longMode);const hint=data.truncated?'；检测到折叠内容，请展开后再复制':'';
      if(action==='markdown'){await navigator.clipboard.writeText(data.markdown);toast('Markdown 已复制（图片为链接）'+hint,!!hint);return;}
      if(action==='text'){await navigator.clipboard.writeText(data.plainText);toast('纯文本已复制'+hint,!!hint);return;}
      toast(`正在处理 ${data.images.length} 张配图…`);
      const pending=embed(data);
      if(action==='html') {
        const result=await pending;const doc=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(data.title||'X 帖子')}</title></head><body style="max-width:800px;margin:36px auto;padding:0 20px">${result.html}</body></html>`;
        const blob=new Blob([doc],{type:'text/html;charset=utf-8'}); const href=URL.createObjectURL(blob);const a=document.createElement('a');a.href=href;a.download=`x-${data.url.match(/\d+/g)?.at(-1)||Date.now()}.html`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),30000);toast(`HTML 已导出${result.failed?`；${result.failed} 张图片保留网络链接`:''}${hint}`,!!(result.failed||hint));return;
      }
      try {
        // Start the Clipboard API call inside the click gesture; resolve HTML asynchronously.
        await navigator.clipboard.write([new ClipboardItem({'text/html':pending.then(r=>new Blob([r.html],{type:'text/html'})),'text/plain':new Blob([data.plainText],{type:'text/plain'})})]);
      } catch { const r=await pending;legacyCopy(r.html,data.plainText); }
      const r=await pending;toast(`已复制全文与 ${data.images.length-r.failed} 张嵌入图片${r.failed?`；${r.failed} 张保留链接`:''}${hint}`,!!(r.failed||hint));
    }catch(e){toast('操作失败：'+(e.message||e)+'。可尝试导出 HTML。',true);}finally{busy=false;}
  }
  function toolbar(root,longMode=false) {
    const el=document.createElement('div');el.dataset.xcopyUi='';const sh=el.attachShadow({mode:'open'});
    const style=document.createElement('style');style.textContent=`:host{display:block!important;margin:8px 0;position:relative;z-index:1} .bar{display:flex;align-items:center;flex-wrap:wrap;gap:6px;font:12px/1.4 system-ui} button{font:inherit;cursor:pointer;border:1px solid #1d9bf0;border-radius:16px;padding:5px 10px;background:transparent;color:#1d9bf0;white-space:nowrap} button:first-child{background:#1d9bf0;color:white;font-weight:650} button:hover{filter:brightness(.88)} button:focus-visible{outline:2px solid #777;outline-offset:2px} .label{color:#82909e;font-size:11px} :host([data-floating]){position:fixed!important;bottom:20px;right:20px;z-index:2147483646;background:#15202b;padding:10px;border-radius:14px;box-shadow:0 5px 24px #0004;max-width:calc(100vw - 40px)} `;
    const bar=document.createElement('div');bar.className='bar';const buttons=[['复制全文+图','rich'],['Markdown','markdown'],['纯文本','text'],['导出 HTML','html']];
    for(const [label,action] of buttons){const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',e=>{e.stopPropagation();e.preventDefault();run(root,longMode,action);});bar.append(b);}
    const label=document.createElement('span');label.className='label';label.textContent='X 全文复制';bar.append(label);el.addEventListener('click',e=>e.stopPropagation());el.addEventListener('pointerdown',e=>e.stopPropagation());sh.append(style,bar);return el;
  }
  let queued=false;let floating=null;let floatingRoot=null;let lastUrl='';
  function scan(){queued=false;const url=location.href;if(url!==lastUrl){floating?.remove();floating=null;floatingRoot=null;lastUrl=url;}
    for(const article of document.querySelectorAll(TWEET)){if(article.querySelector(':scope > [data-xcopy-ui]')||article.querySelector(LONG))continue;article.append(toolbar(article));}
    const longRoot=Array.from(document.querySelectorAll(LONG)).find(e=>text(e).length>0||e.querySelector('img'));
    if(longRoot){if(floatingRoot!==longRoot||!floating?.isConnected){floating?.remove();floating=toolbar(longRoot,true);floating.dataset.floating='';document.body.append(floating);floatingRoot=longRoot;}}else if(floating){floating.remove();floating=null;floatingRoot=null;}
  }
  function queue(){if(!queued){queued=true;setTimeout(scan,250);}}
  const observer=new MutationObserver(records=>{if(records.some(r=>!r.target.closest?.('[data-xcopy-ui]')&&Array.from(r.addedNodes).some(n=>n.nodeType===1&&!n.matches('[data-xcopy-ui]'))||r.type==='characterData'))queue();});
  observer.observe(document.body,{childList:true,subtree:true,characterData:true});window.addEventListener('popstate',queue);scan();
})();
