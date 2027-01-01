import {CATEGORIES,CATEGORY_MAP,analyze,searchMatches,parseHttpURL,exportHTML,checkEligibility,checkLink} from "./core.mjs";
import {getJournal,applyPlan,undoPlan,JOURNAL_KEY} from "./transactions.mjs";
const $=id=>document.getElementById(id), api=chrome.bookmarks, storage=chrome.storage.local;
const state={tree:[],items:[],roots:[],folders:new Map(),selected:new Set(),checked:new Map(),view:"all",page:0,busy:false,journal:null};
const PAGE_SIZE=50;
let toastTimer, pendingCheck=[];
const el=(tag,attrs={},text)=>{let e=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(k==="class")e.className=v;else e.setAttribute(k,v);}if(text!==undefined)e.textContent=text;return e;};
function toast(message,error=false,sticky=false){const t=$("toast");clearTimeout(toastTimer);t.textContent=message;t.className="toast"+(error?" error":"");if(!sticky)toastTimer=setTimeout(()=>t.classList.add("hidden"),5500);}
function selectedItems(){return state.items.filter(b=>state.selected.has(b.id)&&!b.managed);}
function validSelected(){const valid=new Set(state.items.filter(b=>!b.managed).map(b=>b.id));state.selected=new Set([...state.selected].filter(id=>valid.has(id)));}
function filtered(){
  const q=$("query").value,scope=$("scope").value;
  const result=state.items.filter(b=>{
    if(state.view==="duplicates"&&!b.duplicate)return false;
    if(state.view==="checked"&&!state.checked.has(b.id))return false;
    if(state.view==="broken"&&state.checked.get(b.id)?.type!=="broken")return false;
    if(state.view!=="all"&&state.view!=="duplicates"&&state.view!=="checked"&&state.view!=="broken"&&b.category!==state.view)return false;
    if(scope!=="all"&&b.parentId!==scope)return false;
    return searchMatches(b,q);
  });
  if($("sort").value==="title")result.sort((a,b)=>a.title.localeCompare(b.title,"zh-CN"));
  else if($("sort").value==="newest")result.sort((a,b)=>b.dateAdded-a.dateAdded);
  else if($("sort").value==="category")result.sort((a,b)=>a.category.localeCompare(b.category)||a.title.localeCompare(b.title,"zh-CN"));
  return result;
}
function renderNav(){
  $("count-all").textContent=state.items.length;
  $("count-duplicates").textContent=state.items.filter(b=>b.duplicate).length;
  $("count-other").textContent=state.items.filter(b=>b.category==="other").length;
  $("count-checked").textContent=state.checked.size;
  $("count-broken").textContent=[...state.checked.values()].filter(s=>s.type==="broken").length;
  const cats=$("catNav");cats.replaceChildren();
  for(const c of CATEGORIES.filter(c=>c.id!=="other")){
    const b=el("button",{class:"nav-item"+(state.view===c.id?" active":""),"data-view":c.id});
    b.append(el("span",{},c.icon),document.createTextNode(" "+c.name),el("b",{},String(state.items.filter(b=>b.category===c.id).length)));
    cats.append(b);
  }
  document.querySelectorAll("#nav [data-view]").forEach(b=>b.classList.toggle("active",b.dataset.view===state.view));
}
function renderStats(){
  $("stat-total").textContent=state.items.length.toLocaleString();
  $("stat-classified").textContent=state.items.filter(b=>b.category!=="other"&&b.category!=="duplicates").length.toLocaleString();
  $("stat-duplicates").textContent=new Set(state.items.filter(b=>b.duplicate).map(b=>b.url)).size.toLocaleString();
  $("stat-review").textContent=state.items.filter(b=>b.category==="other").length.toLocaleString();
}
function renderJournal(){
  const j=state.journal;
  $("journalPanel").classList.toggle("hidden",!j);
  if(!j)return;
  $("journalTitle").textContent=j.state==="complete"?"上次整理已完成，可撤销":j.state==="undo_partial"?"部分书签未恢复，请检查记录":"整理记录尚未结束，可安全撤销";
  $("journalInfo").textContent=j.entries.length+" 项 · "+new Date(j.createdAt).toLocaleString("zh-CN")+(j.skipped?" · "+j.skipped.length+" 项需人工确认":"");
}
function renderTable(){
  const list=filtered(), pages=Math.max(1,Math.ceil(list.length/PAGE_SIZE));
  state.page=Math.min(state.page,pages-1);
  const subset=list.slice(state.page*PAGE_SIZE,(state.page+1)*PAGE_SIZE);
  $("viewTitle").textContent=state.view==="all"?"全部收藏":state.view==="duplicates"?"重复收藏":state.view==="checked"?"链接检测":state.view==="broken"?"可能失效":CATEGORY_MAP.get(state.view)?.name||"收藏";
  $("resultCount").textContent=list.length+" 项";
  const rows=$("rows");rows.replaceChildren();
  for(const b of subset){
    const tr=el("tr"),c=el("td");
    const checkbox=el("input",{type:"checkbox","aria-label":"选择 "+b.title});
    checkbox.checked=state.selected.has(b.id);checkbox.disabled=b.managed||state.busy;checkbox.addEventListener("change",()=>{checkbox.checked?state.selected.add(b.id):state.selected.delete(b.id);renderSelection();});
    c.append(checkbox);tr.append(c);
    const info=el("td"), title=el("span",{class:"bookmark-title",title:b.title||b.url},b.title||"(无标题)");
    if(parseHttpURL(b.url)){const link=el("a",{class:"bookmark-title",href:b.url,target:"_blank",rel:"noopener noreferrer",title:b.title||b.url},b.title||"(无标题)");info.append(link);}
    else info.append(title);
    info.append(el("span",{class:"url",title:b.url},b.url));
    if(b.duplicate)info.append(el("span",{class:"badge"},b.extra?"重复候选 ×"+b.duplicateCount:"重复组 · 保留候选"));
    if(b.managed)info.append(el("span",{class:"badge"},"受管理 · 只读"));
    const path=el("td");path.append(el("span",{class:"path",title:b.path},b.path||"根目录"));
    const category=el("td"),select=el("select",{class:"category-select","aria-label":"修改分类 "+b.title});
    for(const cat of CATEGORIES){const opt=el("option",{value:cat.id},cat.name);select.add(opt);}
    select.value=b.category;select.disabled=b.managed||state.busy;
    select.addEventListener("change",()=>{b.category=select.value;b.reason="手动指定";render();});
    category.append(select,el("span",{class:"reason",title:b.reason},b.reason));
    const st=state.checked.get(b.id),status=el("td");status.append(el("span",{class:"status "+(st?.type||""),title:st?.label||"尚未检测"},st?.label||"未检测"));
    tr.append(info,path,category,status);rows.append(tr);
  }
  $("empty").classList.toggle("hidden",subset.length>0);
  $("pageInfo").textContent=list.length?(`${state.page*PAGE_SIZE+1}–${Math.min((state.page+1)*PAGE_SIZE,list.length)} / ${list.length} · 第 ${state.page+1} / ${pages} 页`):"0 项";
  $("prev").disabled=state.page===0||state.busy;$("next").disabled=state.page>=pages-1||state.busy;
}
function renderSelection(){
  const n=state.selected.size;
  $("selectedCount").textContent="已选 "+n+" 项";
  $("selectionNote").textContent=state.busy?"正在处理，请保持页面打开":state.journal?"结束或撤销上次记录后可再次整理":n?"仅移动已选书签，原目录保留":"选择书签即可检测或整理";
  $("preview").disabled=!n||state.busy||!!state.journal;
  $("checkLinks").disabled=!n||state.busy;
  $("refresh").disabled=state.busy;$("backup").disabled=state.busy;$("undo").disabled=state.busy;$("finishJournal").disabled=state.busy;
  for(const id of ["selectVisible","clearSelection","duplicateStage","selectSuggested"])$(id).disabled=state.busy;
  const page=filtered().slice(state.page*PAGE_SIZE,(state.page+1)*PAGE_SIZE).filter(b=>!b.managed);
  const count=page.filter(b=>state.selected.has(b.id)).length;
  $("selectPage").checked=page.length>0&&count===page.length;
  $("selectPage").indeterminate=count>0&&count<page.length;$("selectPage").disabled=state.busy||!page.length;
}
function render(){validSelected();renderNav();renderStats();renderJournal();renderTable();renderSelection();}
async function scan(preserve=false){
  state.tree=await api.getTree();const a=analyze(state.tree);
  const previous=new Map(state.items.map(b=>[b.id,b]));
  state.items=a.items.map(b=>{const old=previous.get(b.id);if(preserve&&old?.reason==="手动指定"&&b.url===old.url)return {...b,category:old.category,reason:old.reason};return b;});
  state.roots=a.roots;state.folders=a.folders;
  if(!preserve){state.selected.clear();state.checked.clear();state.page=0;}
  else for(const id of [...state.checked.keys()])if(!state.items.some(b=>b.id===id))state.checked.delete(id);
  const scope=$("scope"),oldScope=scope.value;scope.replaceChildren(el("option",{value:"all"},"全部位置"));
  for(const f of a.folders.values())if(f.parentId!==null)scope.append(el("option",{value:f.id},f.path||f.title));
  scope.value=[...scope.options].some(o=>o.value===oldScope)?oldScope:"all";
  state.journal=await getJournal(storage);render();
}
function downloadBackup(tree){
  const blob=new Blob([exportHTML(tree)],{type:"text/html;charset=utf-8"});
  const url=URL.createObjectURL(blob),a=el("a",{href:url,download:"bookmarks-backup-"+new Date().toISOString().replace(/[:.]/g,"-")+".html"});
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
async function withExclusive(fn){
  if(state.busy)return;
  if(!navigator.locks){toast("当前 Chrome 不支持安全锁，请升级后再执行整理。",true);return;}
  return navigator.locks.request("paipiange-bookmark-mutation",{ifAvailable:true},async lock=>{
    if(!lock){toast("另一窗口正在整理，请等待完成。",true);return;}
    state.busy=true;render();
    try{await fn();}catch(e){toast(e.message||String(e),true,true);}
    finally{state.busy=false;try{await scan(true);}catch(e){toast("请重新扫描："+e.message,true);}render();}
  });
}
document.body.addEventListener("click",e=>{const b=e.target.closest("[data-view]");if(!b)return;state.view=b.dataset.view;state.page=0;render();});
for(const id of ["query","scope","sort"])$(id).addEventListener(id==="query"?"input":"change",()=>{state.page=0;renderTable();renderSelection();});
$("refresh").addEventListener("click",async()=>{try{await scan();toast("扫描完成");}catch(e){toast(e.message,true);}});
$("backup").addEventListener("click",async()=>{try{downloadBackup(await api.getTree());toast("HTML 备份下载已发起，检查浏览器下载记录。");}catch(e){toast(e.message,true);}});
$("prev").onclick=()=>{state.page=Math.max(0,state.page-1);renderTable();renderSelection();};
$("next").onclick=()=>{state.page++;renderTable();renderSelection();};
$("selectPage").onchange=e=>{for(const b of filtered().slice(state.page*PAGE_SIZE,(state.page+1)*PAGE_SIZE))if(!b.managed)e.target.checked?state.selected.add(b.id):state.selected.delete(b.id);renderTable();renderSelection();};
$("selectVisible").onclick=()=>{for(const b of filtered())if(!b.managed)state.selected.add(b.id);renderTable();renderSelection();};
$("clearSelection").onclick=()=>{state.selected.clear();renderTable();renderSelection();};
$("selectSuggested").onclick=()=>{for(const b of filtered())if(!b.managed&&b.category!=="other"&&b.confidence>=2&&!b.path.includes("拍片哥 · 整理"))state.selected.add(b.id);renderTable();renderSelection();toast("已选中筛选范围内较明确的分类建议。");};
$("duplicateStage").onclick=()=>{
  let n=0;for(const b of filtered())if(b.extra&&!b.managed){b.category="duplicates";b.reason="手动指定";state.selected.add(b.id);n++;}
  render();toast(n?"已标记 "+n+" 个重复候选，将在预览确认后移入待处理，不会删除。":"当前筛选结果没有可移动的重复候选。");
};
$("preview").onclick=async()=>{
  const selected=selectedItems();if(!selected.length)return;
  try{state.previewTree=await api.getTree();}catch(e){toast("无法建立预览备份："+e.message,true);return;}
  $("previewSummary").textContent="将 "+selected.length+" 项书签移动到新建的分类目录。不同意的项目可返回取消勾选或修改分类。";
  const counts=new Map();for(const b of selected){if(!counts.has(b.category))counts.set(b.category,[]);counts.get(b.category).push(b);}
  const list=$("planList");list.replaceChildren();
  for(const [id,group] of counts){const details=el("details",{class:"plan-details"}),row=el("summary",{class:"plan-row"});row.append(el("strong",{},CATEGORY_MAP.get(id).name),el("span",{},group.length+" 项 · 展开明细"));details.append(row);const items=el("ul",{class:"preview-items"});for(const b of group){const li=el("li");li.append(el("strong",{},b.title||b.url),el("div",{class:"path",title:b.path},b.path||"根目录"),el("div",{class:"url",title:b.url},b.url));items.append(li);}details.append(items);list.append(details);}
  const dest=$("destination");dest.replaceChildren();
  for(const r of state.roots)dest.add(el("option",{value:r.id},r.title));
  if(!state.roots.length){toast("无可写的书签根文件夹。",true);return;}
  $("confirmApply").checked=false;$("apply").disabled=true;$("previewDialog").showModal();
};
$("confirmApply").onchange=()=>{$("apply").disabled=!$("confirmApply").checked;};
$("closePreview").onclick=$("cancelApply").onclick=()=>$("previewDialog").close();
$("apply").onclick=async()=>{
  if(!$("confirmApply").checked)return;
  const plan=selectedItems().map(b=>({...b})),root=$("destination").value;
  // Trigger the download directly from the click using the scanned tree, then revalidate before mutation.
  downloadBackup(state.previewTree||state.tree);$("previewDialog").close();
  await withExclusive(async()=>{
    const r=await applyPlan(api,storage,plan,root,(n,total)=>toast("正在整理 "+n+" / "+total,false,true));
    state.selected.clear();toast("已整理 "+r.count+" 项。原有书签没有被删除，可撤销。",false,true);
  });
};
$("undo").onclick=()=>{
  if(!confirm("撤销上一次整理？只恢复仍位于本次生成目录的原书签；其他手动改动不会被覆盖。"))return;
  withExclusive(async()=>{
    const r=await undoPlan(api,storage,(n,total)=>toast("正在撤销 "+n+" / "+total,false,true));
    state.selected.clear();
    if(r.skipped.length)toast("已恢复 "+r.restored+" 项，"+r.skipped.length+" 项变化需人工确认：\n"+r.skipped.slice(0,5).map(s=>s.title+"："+s.reason).join("\n"),true,true);
    else toast("撤销完成，恢复 "+r.restored+" 项。",false,true);
  });
};
$("finishJournal").onclick=()=>{
  if(!confirm("结束本次撤销记录？收藏夹不会被修改，但插件将不能再自动撤销这次整理。请确保已保留 HTML 备份。"))return;
  withExclusive(async()=>{await storage.remove(JOURNAL_KEY);toast("已结束记录，书签没有变化。");});
};
$("checkLinks").onclick=async()=>{
  const selected=selectedItems();
  if(selected.length>50){toast("为减少对网站的请求，每次最多检测 50 项。请缩小选择范围。",true);return;}
  pendingCheck=selected.map(b=>({b,elig:checkEligibility(b.url)}));
  const eligible=pendingCheck.filter(x=>x.elig.ok),origins=[...new Set(eligible.map(x=>x.elig.permission))];
  let existing;try{existing=(await chrome.permissions.getAll()).origins||[];}catch(e){toast("无法读取站点权限："+e.message,true);return;}
  // Compute existing grants before the final authorization click.
  pendingCheck.origins=origins;pendingCheck.newOrigins=origins.filter(x=>!existing.includes(x)&&!existing.includes("<all_urls>")&&!existing.includes(x.startsWith("https")?"https://*/*":"http://*/*"));
  $("checkSummary").textContent="已选 "+selected.length+" 项，可探测 "+eligible.length+" 项，涉及 "+origins.length+" 个域名。";
  $("checkDialog").showModal();
};
$("closeCheck").onclick=$("cancelCheck").onclick=()=>$("checkDialog").close();
$("startCheck").onclick=async()=>{
  const tasks=pendingCheck,origins=tasks.origins||[],newOrigins=tasks.newOrigins||[];
  $("startCheck").disabled=true;
  try{
    const allowed=!origins.length||await chrome.permissions.request({origins});
    if(!allowed){toast("未授权，没有发送任何检测请求。");$("checkDialog").close();return;}
    $("checkDialog").close();state.busy=true;render();
    let cursor=0,done=0;const worker=async()=>{while(cursor<tasks.length){const task=tasks[cursor++];const result=task.elig.ok?await checkLink(task.b.url):{type:"skip",label:task.elig.reason};state.checked.set(task.b.id,result);toast("检测 "+(++done)+" / "+tasks.length,false,true);}};
    try{await Promise.all(Array.from({length:Math.min(3,tasks.length)},worker));state.view="checked";state.page=0;toast("检测完成。可能失效的链接请手动确认，不会自动删除。");}
    finally{if(newOrigins.length)try{await chrome.permissions.remove({origins:newOrigins});}catch(_){}state.busy=false;render();}
  }catch(e){toast("检测未完成："+e.message,true);state.busy=false;render();}
  finally{$("startCheck").disabled=false;}
};
// Local mutation conflicts are checked again immediately before executing and each move.
// UI doesn't silently modify bookmarks on browser sync events.
scan().catch(e=>toast("读取收藏夹失败："+e.message,true,true));
