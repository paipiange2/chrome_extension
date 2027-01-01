// Local rule-based classifier. No network, model or telemetry.
export const CATEGORIES = [
  {id:"github",name:"GitHub 开源项目",icon:"GH",color:"#635bdb",domains:["github.com","gitlab.com","codeberg.org","gitee.com"],terms:["github","gitlab","开源项目","repository","源码仓库"]},
  {id:"ai",name:"AI 工具与模型",icon:"AI",color:"#7c3aed",domains:["chatgpt.com","openai.com","claude.ai","anthropic.com","gemini.google.com","huggingface.co","muse.ai","comfy.org","civitai.com","perplexity.ai","deepseek.com","doubao.com","kimi.com","modelscope.cn"],terms:["chatgpt","claude","gemini","comfyui","模型","大模型","人工智能","ai工具","ai 工具","prompt","提示词","agent","muse","skill","llm","gpt"]},
  {id:"dev",name:"编程与技术文档",icon:"DEV",color:"#0369a1",domains:["developer.chrome.com","stackoverflow.com","developer.mozilla.org","go.dev","nodejs.org","vuejs.org","docs.docker.com","pkg.go.dev","learn.microsoft.com","python.org","npmjs.com","vercel.com","cloudflare.com","aws.amazon.com"],terms:["go语言","goframe","typescript","javascript","python","docker","mysql","redis","vue","前端","后端","开发文档","技术文档","api documentation","programming","教程","nginx","服务器","kubernetes"]},
  {id:"creative",name:"视频、设计与素材",icon:"ART",color:"#c2410c",domains:["bilibili.com","youtube.com","vimeo.com","figma.com","behance.net","dribbble.com","pexels.com","unsplash.com","pixabay.com","canva.com","motionarray.com","capcut.com"],terms:["视频","剪辑","分镜","短剧","素材","字体","海报","摄影","动画","设计","blender","剪映","绘画","音乐","配音","video","animation","design"]},
  {id:"business",name:"运营与商业",icon:"BIZ",color:"#047857",domains:["mp.weixin.qq.com","xiaohongshu.com","douyin.com","fiverr.com","gumroad.com","adspower.com","analytics.google.com","stripe.com"],terms:["公众号","运营","变现","营销","商业","推广","跨境","电商","流量","fiverr","小红书","seo","marketing","monetization"]},
  {id:"learning",name:"知识与阅读",icon:"READ",color:"#a16207",domains:["wikipedia.org","zhihu.com","medium.com","arxiv.org","readthedocs.io","notion.so","douban.com","coursera.org"],terms:["阅读","文章","百科","课程","知识","论文","研究","ebook","paper","course"]},
  {id:"daily",name:"日常与生活",icon:"LIFE",color:"#be185d",domains:["taobao.com","jd.com","amazon.com","maps.google.com","booking.com","trip.com","12306.cn","weather.com"],terms:["购物","旅游","美食","健康","医院","地图","天气","酒店","生活","快递","亲子"]},
  {id:"other",name:"待确认 / 其他",icon:"?",color:"#64748b",domains:[],terms:[]},
  {id:"duplicates",name:"重复待处理",icon:"DUP",color:"#b45309",domains:[],terms:[]}
];
export const CATEGORY_MAP = new Map(CATEGORIES.map(c => [c.id,c]));
const lower = s => (s||"").toLocaleLowerCase().normalize("NFKC");
const domainMatch = (h, d) => h===d || h.endsWith("."+d);
export function parseHttpURL(raw) {
  try {const u=new URL(raw);return ["http:","https:"].includes(u.protocol)?u:null;} catch{return null;}
}
export function classify(bookmark) {
  const u=parseHttpURL(bookmark.url);
  if(!u)return {category:"other",reason:"非 HTTP(S) 书签，需手动确认",confidence:0};
  const host=lower(u.hostname), title=lower(bookmark.title);
  const path=lower(u.pathname).replace(/[-_/.]/g," ");
  const candidates=CATEGORIES.filter(c=>c.id!=="other"&&c.id!=="duplicates").map(c=>{
    const domain=c.domains.find(d=>domainMatch(host,d));
    const terms=c.terms.filter(t=>title.includes(t)||path.includes(t));
    return {category:c.id,score:(domain?100:0)+terms.reduce((sum,t)=>sum+(title.includes(t)?8:3),0),reason:domain?"站点："+domain:terms.length?"关键词："+terms.slice(0,3).join("、"):""};
  }).sort((a,b)=>b.score-a.score);
  const top=candidates[0], next=candidates[1];
  if(!top.score||top.score===next.score)return {category:"other",reason:"缺少明确分类线索",confidence:0};
  return {category:top.category,reason:top.reason,confidence:top.score>=100?3:top.score>=8?2:1};
}
export function flatten(tree) {
  const items=[], folders=new Map(), nodes=new Map(), roots=[];
  const visit=(node,path=[],parentManaged=false,depth=0)=>{
    const managed=parentManaged || node.unmodifiable==="managed" || node.folderType==="managed";
    const id=String(node.id); nodes.set(id,node);
    if(node.url!==undefined) {
      items.push({id,title:node.title||"",url:node.url,parentId:String(node.parentId),index:node.index??0,path:path.join(" / "),managed,dateAdded:node.dateAdded||0});
    } else {
      folders.set(id,{id,title:node.title||"",parentId:node.parentId==null?null:String(node.parentId),path:path.concat(node.title||[]).filter(Boolean).join(" / "),managed});
      if(depth===1 && !managed)roots.push({id,title:node.title||"书签文件夹"});
      const next=path.concat(node.title||[]).filter(Boolean);
      for(const child of node.children||[])visit(child,next,managed,depth+1);
    }
  };
  for(const root of tree||[])visit(root);
  return {items,folders,nodes,roots};
}
export function analyze(tree){
  const flat=flatten(tree), groups=new Map();
  for(const b of flat.items) {
    // Do not conflate query strings, #fragments, HTTP and HTTPS, or trailing slashes.
    const key=b.url;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(b);
  }
  const result=flat.items.map(b=>{
    const g=groups.get(b.url), keep=g.find(x=>x.managed)||g[0];const duplicate=g.length>1;
    return {...b,...classify(b),duplicate,extra:duplicate&&b.id!==keep.id,duplicateCount:g.length};
  });
  return {...flat,items:result,duplicateGroups:[...groups.values()].filter(g=>g.length>1).length};
}
const synonyms = {
  "写代码":["编程","开发","技术","dev","github","代码","javascript","python"],
  "做视频":["视频","剪辑","分镜","素材","创意","creative","video"],
  "画图":["设计","图片","comfyui","绘画","ai","素材"],
  "赚钱":["运营","变现","商业","business","电商","营销"],
  "人工智能":["ai","模型","gpt","claude","agent","人工智能"],
  "找资料":["阅读","知识","学习","文档","learning","教程"],
  "开源":["github","gitlab","开源","源码","repository"],
  "剪视频":["视频","剪辑","分镜","素材","creative","video"],
  "做短剧":["短剧","分镜","视频","素材","creative"],
  "找模型":["模型","huggingface","comfyui","ai 工具","gpt","llm"],
  "开发文档":["开发","技术","文档","dev","documentation","api"]
};
export function searchMatches(item, query) {
  const q=lower(query).trim();if(!q)return true;
  const cat=CATEGORY_MAP.get(item.category);
  const hay=lower([item.title,item.url,item.path,cat?.name,item.reason].join(" "));
  const expanded=Object.entries(synonyms).find(([alias])=>q===alias||q===alias+"的"||q===alias+"的收藏"||q==="找"+alias)?.[1];
  if(expanded&&expanded.some(x=>hay.includes(x)))return true;
  return q.split(/\s+/).every(t=>hay.includes(t));
}
export function escapeHTML(value) {return String(value??"").replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[x]);}
export function exportHTML(tree) {
  const render=(n,depth)=>{
    const pad="  ".repeat(depth), date=n.dateAdded? ' ADD_DATE="'+Math.floor(n.dateAdded/1000)+'"':"";
    if(n.url!==undefined)return pad+'<DT><A HREF="'+escapeHTML(n.url)+'"'+date+'>'+escapeHTML(n.title||n.url)+'</A>\n';
    const children=(n.children||[]).map(c=>render(c,depth+1)).join("");
    return pad+'<DT><H3'+date+'>'+escapeHTML(n.title||"书签")+'</H3>\n'+pad+'<DL><p>\n'+children+pad+'</DL><p>\n';
  };
  const content=(tree||[]).flatMap(r=>r.children||[]).map(n=>render(n,1)).join("");
  return '<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>拍片哥收藏夹备份</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n'+content+'</DL><p>\n';
}
export function checkEligibility(raw){
  const u=parseHttpURL(raw);
  if(!u)return {ok:false,reason:"非 HTTP(S) 链接"};
  const h=u.hostname.toLowerCase();
  if(u.username||u.password||u.search||u.hash||u.port)return {ok:false,reason:"含参数、凭证、片段或自定义端口，出于隐私不探测"};
  if(!h.includes(".")||h.endsWith(".local")||h.endsWith(".internal")||h.endsWith(".localhost")||h.endsWith(".lan")||h.endsWith(".home")||/^[\d.]+$/.test(h)||h.includes(":"))return {ok:false,reason:"可能是本地、内网或 IP 地址，不探测"};
  if(/(?:^|\/)(?:logout|signout|delete|remove|unsubscribe|reset|token|activate|callback|confirm)(?:[\/_-]|$)/i.test(u.pathname))return {ok:false,reason:"可能是敏感操作链接，不探测"};
  return {ok:true,url:u.href,permission:u.protocol+"//"+u.hostname+"/*"};
}
export async function checkLink(raw, fetcher=fetch){
  const e=checkEligibility(raw);if(!e.ok)return {type:"skip",label:e.reason};
  const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),8000);
  try{
    const r=await fetcher(e.url,{method:"HEAD",credentials:"omit",referrerPolicy:"no-referrer",cache:"no-store",redirect:"manual",signal:controller.signal});
    if(r.type==="opaqueredirect"||(r.status>=300&&r.status<400))return {type:"uncertain",label:"发生跳转（未跟随）"};
    if(r.ok)return {type:"ok",label:"可访问："+r.status};
    if([404,410].includes(r.status))return {type:"broken",label:"可能失效："+r.status};
    return {type:"uncertain",label:"需人工检查："+r.status};
  }catch(err){return {type:"uncertain",label:err.name==="AbortError"?"超时，需人工检查":"网络受限或无法访问"};}
  finally{clearTimeout(timer);}
}
