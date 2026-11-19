const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const {URL}=require('node:url');
let fn;
const chrome={runtime:{onMessage:{addListener:f=>{fn=f}}}};
const source=fs.readFileSync(path.join(__dirname,'../offscreen.js'),'utf8');
vm.runInNewContext(source,{chrome,fetch,URL,crypto:webcrypto,Map,Blob,console});
function message(m){return new Promise(resolve=>fn(m,null,resolve));}
(async()=>{
 const res=await message({target:'wx-capture-offscreen',action:'CREATE_URL',data:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO5/jAAAAABJRU5ErkJggg=='});
 assert.equal(res.ok,true);assert.ok(res.url.startsWith('blob:'));
 const image=await fetch(res.url); assert.equal(image.status,200);assert.ok((await image.arrayBuffer()).byteLength>40);
 const released=await message({target:'wx-capture-offscreen',action:'REVOKE_URL',key:res.key});assert.equal(released.ok,true);
 const t=await message({target:'wx-capture-offscreen',action:'CREATE_URL',data:'文本内容 123',mimeType:'text/plain;charset=utf-8'});
 assert.equal(t.ok,true);
 const textResponse=await fetch(t.url);assert.equal(await textResponse.text(),'文本内容 123');
 await message({target:'wx-capture-offscreen',action:'REVOKE_URL',key:t.key});
 console.log('PASS offscreen Blob -> PNG/TXT download URL -> revoke');
})().catch(e=>{console.error(e);process.exitCode=1});
