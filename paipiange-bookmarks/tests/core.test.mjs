import {test} from "node:test";
import assert from "node:assert/strict";
import {analyze,classify,searchMatches,exportHTML,checkEligibility,checkLink} from "../core.mjs";
const tree=[{id:"0",title:"",children:[{id:"1",parentId:"0",title:"书签栏",index:0,children:[{id:"2",parentId:"1",title:"GitHub Vue",url:"https://github.com/vuejs/core",index:0},{id:"3",parentId:"1",title:"Vue core",url:"https://github.com/vuejs/core",index:1},{id:"4",parentId:"1",title:"另一个片段",url:"https://github.com/vuejs/core#readme",index:2},{id:"5",parentId:"1",title:"视频剪辑素材",url:"https://example.com/video",index:3},{id:"6",parentId:"1",title:"未知站点",url:"https://example.org",index:4},{id:"7",parentId:"1",title:"普通",url:"javascript:alert(1)",index:5}]}]}];
test("分类、重复与相似 URL 边界",()=>{
 const {items,duplicateGroups}=analyze(tree);assert.equal(duplicateGroups,1);
 assert.equal(items[0].category,"github");assert.equal(items[1].extra,true);assert.equal(items[2].duplicate,false);
 assert.equal(items[3].category,"creative");assert.equal(items[4].category,"other");assert.equal(items[5].category,"other");
 assert.ok(searchMatches(items[3],"做视频"));assert.ok(searchMatches(items[0],"github vue"));
 assert.ok(!searchMatches(items[0],"没有匹配"));
});
test("书签 HTML 备份转义，不把 URL 当作代码执行",()=>{
 const html=exportHTML([{children:[{title:'A <B> & "C"',url:'https://example.org/a?x=1&y=2'}]}]);
 assert.match(html,/A &lt;B&gt; &amp; &quot;C&quot;/);assert.match(html,/x=1&amp;y=2/);assert.match(html,/NETSCAPE-Bookmark-file/);
});
test("链接检测私密地址及危险路径不发请求",async()=>{
 for(const url of ["http://localhost/","http://192.168.1.1","https://a.local/","https://example.com/?token=secret","https://example.com/logout","https://a.example.com:8080","https://example.com/#test","file:///abc","https://user:p@foo.com/"]){
  assert.equal(checkEligibility(url).ok,false);
  assert.equal((await checkLink(url,()=>{throw Error("must not call");})).type,"skip");
 }
});
test("链接状态与不携带凭据",async()=>{
 const url="https://example.com/page";
 for(const [status,type] of [[200,"ok"],[404,"broken"],[410,"broken"],[403,"uncertain"],[405,"uncertain"],[302,"uncertain"],[500,"uncertain"]]){
  assert.equal((await checkLink(url,async (u,opts)=>{assert.equal(u,url);assert.equal(opts.credentials,"omit");assert.equal(opts.method,"HEAD");assert.equal(opts.redirect,"manual");return {status,ok:status===200};})).type,type);
 }
});
test("域名匹配防止子串误识别",()=>{assert.equal(classify({title:"Unknown",url:"https://github.com.example.org/"}).category,"other");});
