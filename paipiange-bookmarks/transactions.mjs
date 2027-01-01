import {flatten,CATEGORY_MAP} from "./core.mjs";

export const JOURNAL_KEY="lastTransaction";
export async function getJournal(storage){return (await storage.get(JOURNAL_KEY))[JOURNAL_KEY]||null;}
const writeJournal=(storage,journal)=>storage.set({[JOURNAL_KEY]:journal});
const same=(node,e)=>node&&node.url===e.url&&(node.title||"")===e.title;
const unique=()=>new Date().toISOString().replace(/T/," ").slice(0,19).replace(/:/g,"-")+" "+crypto.randomUUID().slice(0,4);

export async function validatePlan(api,selected,rootId) {
  const flat=flatten(await api.getTree());
  if(!flat.roots.some(r=>r.id===rootId))throw new Error("目标书签根文件夹已改变，请重新扫描。");
  if(!selected.length)throw new Error("请先选择要整理的书签。");
  if(new Set(selected.map(e=>e.id)).size!==selected.length)throw new Error("选择存在重复 ID。");
  const sourceMap=new Map(flat.items.map(b=>[b.id,b]));
  for(const e of selected){
    const live=sourceMap.get(e.id);
    if(!live||live.managed||!same(live,e)||live.parentId!==e.parentId||live.index!==e.index)
      throw new Error("书签已在其他窗口或设备变化。请重新扫描并确认："+e.title);
    if(!CATEGORY_MAP.has(e.category))throw new Error("分类无效："+e.category);
  }
  return flat;
}

export async function applyPlan(api,storage,selected,rootId,progress=()=>{}){
  if(await getJournal(storage))throw new Error("已有整理记录，请先撤销或明确结束该记录。");
  await validatePlan(api,selected,rootId);
  const journal={schema:1,createdAt:new Date().toISOString(),state:"running",rootId,createdFolders:[],
    entries:selected.map(e=>({id:e.id,title:e.title,url:e.url,originalParentId:e.parentId,originalIndex:e.index,category:e.category,targetId:null}))};
  // Durable intent BEFORE any bookmark mutation.
  await writeJournal(storage,journal);
  try{
    const root=await api.create({parentId:rootId,title:"拍片哥 · 整理 "+unique()});
    journal.organizedRootId=root.id;
    journal.createdFolders.push({id:root.id,parentId:rootId,title:root.title});
    await writeJournal(storage,journal);
    const categoryIds=new Map();
    for(const category of new Set(selected.map(e=>e.category))){
      const folder=await api.create({parentId:root.id,title:CATEGORY_MAP.get(category).name});
      journal.createdFolders.push({id:folder.id,parentId:root.id,title:folder.title});
      categoryIds.set(category,folder.id);
      await writeJournal(storage,journal);
    }
    for(const e of journal.entries)e.targetId=categoryIds.get(e.category);
    await writeJournal(storage,journal);
    let count=0;
    for(const e of journal.entries){
      // Avoid moving an externally changed bookmark. Original indices of siblings may shift.
      const curr=(await api.get(e.id))[0];
      if(!same(curr,e)||curr.parentId!==e.originalParentId)throw new Error("书签在整理过程中变化："+e.title);
      await api.move(e.id,{parentId:e.targetId});
      progress(++count,journal.entries.length);
    }
    journal.state="complete";
    await writeJournal(storage,journal);
    return {count,journal};
  }catch(error){
    journal.state="stopped";journal.error=String(error.message||error);
    try{await writeJournal(storage,journal);}catch(_){}
    throw new Error("整理已停止，原书签未被删除。可使用撤销；原因："+journal.error);
  }
}

export async function undoPlan(api,storage,progress=()=>{}){
  const journal=await getJournal(storage);
  if(!journal)throw new Error("没有可撤销的记录。");
  journal.state="undoing";await writeJournal(storage,journal);
  const skipped=[];
  const entries=[...journal.entries].sort((a,b)=>a.originalParentId.localeCompare(b.originalParentId)||a.originalIndex-b.originalIndex);
  let processed=0,restored=0;
  for(const e of entries){
    try{
      const curr=(await api.get(e.id))[0];
      if(!same(curr,e))throw new Error("书签已修改或删除");
      if(curr.parentId===e.originalParentId){ /* already in place */ }
      else if(e.targetId&&curr.parentId===e.targetId) {
        const p=(await api.get(e.originalParentId))[0];
        if(!p||p.url!==undefined||p.unmodifiable==="managed")throw new Error("原文件夹已不存在或不可写");
        const children=await api.getChildren(e.originalParentId);
        await api.move(e.id,{parentId:e.originalParentId,index:Math.min(e.originalIndex,children.length)});
        restored++;
      } else throw new Error("书签已由你或同步服务移动");
    }catch(err){skipped.push({id:e.id,title:e.title,reason:err.message});}
    progress(++processed,entries.length);
  }
  // Only remove newly created folders if unchanged and empty; never remove existing folders or URLs.
  for(const f of [...journal.createdFolders].reverse()){
    try{
      const n=(await api.get(f.id))[0];
      if(n&&n.url===undefined&&n.title===f.title&&n.parentId===f.parentId&&(await api.getChildren(f.id)).length===0)await api.remove(f.id);
    }catch(_){}
  }
  if(skipped.length){journal.state="undo_partial";journal.skipped=skipped;await writeJournal(storage,journal);}
  else await storage.remove(JOURNAL_KEY);
  return {restored,skipped};
}
