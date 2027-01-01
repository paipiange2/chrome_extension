import {test} from "node:test";
import assert from "node:assert/strict";
import {analyze,flatten} from "../core.mjs";
import {applyPlan,undoPlan,getJournal,JOURNAL_KEY} from "../transactions.mjs";

class FakeBookmarks {
 constructor(){
  this.nodes=new Map();this.seq=20;this.deleted=[];this.failAt=null;this.moves=0;
  const add=(id,parentId,title,url)=>{const n={id,title,...(parentId!==null?{parentId}:{}),...(url?{url}:{children:[]})};this.nodes.set(id,n);if(parentId!==null)this.nodes.get(parentId).children.push(id);};
  add("0",null,"");add("1","0","书签栏");add("2","0","其他收藏");
  add("3","1","旧资料");add("4","3","GitHub one","https://github.com/a");
  add("5","3","保留在原处","https://example.com/keep");add("6","3","Claude AI","https://claude.ai/");
  add("7","3","子文件夹");add("8","7","视频素材","https://example.com/video");add("9","7","另一个 GitHub","https://github.com/b");
  add("10","1","最后","https://example.com/last");
 }
 node(id){const n=this.nodes.get(id);if(!n)throw Error("Not found "+id);return n;}
 copy(id,deep=false){const n=this.node(id), p=n.parentId==null?null:this.node(n.parentId);return {id:n.id,title:n.title,...(p?{parentId:p.id,index:p.children.indexOf(id)}:{}),...(n.url!==undefined?{url:n.url}:deep?{children:n.children.map(c=>this.copy(c,true))}:{})};}
 async getTree(){return [this.copy("0",true)];}
 async get(id){return [this.copy(id)];}
 async getChildren(id){return this.node(id).children.map(c=>this.copy(c));}
 async create({parentId,title,url}){const parent=this.node(parentId),id=String(this.seq++);const node={id,parentId,title,...(url?{url}:{children:[]})};this.nodes.set(id,node);parent.children.push(id);return this.copy(id);}
 async move(id,{parentId,index}){this.moves++;if(this.moves===this.failAt)throw Error("simulated API failure");const n=this.node(id),old=this.node(n.parentId),next=this.node(parentId);old.children.splice(old.children.indexOf(id),1);next.children.splice(index??next.children.length,0,id);n.parentId=parentId;return this.copy(id);}
 async remove(id){const n=this.node(id);assert.equal(n.url,undefined,"must not remove a bookmark URL");assert.equal(n.children.length,0);this.deleted.push(id);this.node(n.parentId).children.splice(this.node(n.parentId).children.indexOf(id),1);this.nodes.delete(id);}
}
class FakeStore {
 data={};
 async get(key){return {[key]:structuredClone(this.data[key])};}
 async set(obj){Object.assign(this.data,structuredClone(obj));}
 async remove(key){delete this.data[key];}
}
async function fixture(){const api=new FakeBookmarks(),store=new FakeStore(),original=await api.getTree(),plan=analyze(original).items.filter(b=>["4","6","8","9"].includes(b.id));return {api,store,original,plan};}
test("确认后移动、无书签丢失、撤销恢复完整层级和次序",async()=>{
 const {api,store,original,plan}=await fixture();
 const r=await applyPlan(api,store,plan,"2");assert.equal(r.count,4);assert.equal((await getJournal(store)).state,"complete");
 assert.deepEqual(flatten(await api.getTree()).items.map(b=>b.id).sort(),flatten(original).items.map(b=>b.id).sort());
 assert.equal(api.deleted.length,0);assert.equal(api.node("3").children.length,2);
 const undo=await undoPlan(api,store);assert.equal(undo.restored,4);assert.equal(undo.skipped.length,0);
 assert.deepEqual(await api.getTree(),original);assert.equal(await getJournal(store),null);
 assert.ok(api.deleted.every(x=>+x>=20));
});
test("过期预览：外部改变标题后阻止所有修改",async()=>{
 const {api,store,plan}=await fixture();api.node("4").title="后改的标题";
 const before=await api.getTree();
 await assert.rejects(applyPlan(api,store,plan,"2"),/变化/);
 assert.deepEqual(await api.getTree(),before);assert.equal(await getJournal(store),null);
});
test("中途移动失败留下日志，撤销恢复已移动项",async()=>{
 const {api,store,original,plan}=await fixture();api.failAt=3;
 await assert.rejects(applyPlan(api,store,plan,"2"),/整理已停止/);
 assert.equal((await getJournal(store)).state,"stopped");
 const undo=await undoPlan(api,store);assert.equal(undo.restored,2);assert.deepEqual(await api.getTree(),original);
});
test("撤销时不覆盖手动移动或新添加的收藏",async()=>{
 const {api,store,plan}=await fixture();await applyPlan(api,store,plan,"2");
 await api.move("4",{parentId:"1"});const j=await getJournal(store);
 const newItem=await api.create({parentId:j.organizedRootId,title:"手动新收藏",url:"https://example.org/new"});
 const r=await undoPlan(api,store);assert.equal(r.restored,3);assert.equal(r.skipped.length,1);assert.equal(api.node("4").parentId,"1");assert.ok(api.node(newItem.id));
 assert.equal((await getJournal(store)).state,"undo_partial");
});
test("保留一键撤销日志：不覆盖上次记录",async()=>{
 const {api,store,plan}=await fixture();await applyPlan(api,store,plan,"2");
 await assert.rejects(applyPlan(api,store,plan,"2"),/已有整理记录/);
});
test("持久化失败时不修改任何书签",async()=>{
 const {api,store,plan,original}=await fixture();store.set=async()=>{throw Error("quota");};
 await assert.rejects(applyPlan(api,store,plan,"2"),/quota/);assert.deepEqual(await api.getTree(),original);
});
