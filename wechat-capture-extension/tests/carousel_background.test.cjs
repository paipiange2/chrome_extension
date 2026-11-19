const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.resolve(__dirname, '../background.js'), 'utf8');
const wait = (ms) => new Promise(r => setTimeout(r,ms));
async function caseRun({ same = false, failDownload = false, count = 7 } = {}) {
  let handler, badge, done, seq = [], downloads = [], revokes = [], restore = 0, attached = 0, detached = 0;
  let nextId = 50, last = 0;
  const chrome = {
    runtime: {
      onMessage:{addListener:fn=>handler=fn},
      getURL:f=>'chrome-extension://test/'+f,
      getContexts:async()=>[{contextType:'OFFSCREEN_DOCUMENT'}],
      sendMessage:async m=>{
        if(m.action==='CREATE_URL')return {ok:true,key:'key'+nextId,url:'blob:chrome-extension://test/'+nextId};
        if(m.action==='REVOKE_URL'){revokes.push(m.key);return {ok:true}};
        throw new Error('invalid message');
      }
    },
    storage:{local:{set:async obj=>{done=obj.captureStatus}}},
    action:{setBadgeText:async o=>badge=o,setBadgeBackgroundColor:async()=>{}},
    scripting:{executeScript:async()=>[]},
    tabs:{sendMessage:async(_id,m)=>{
      if(m.action==='RESTORE'){restore++;return {ok:true}};
      if(m.action==='PREPARE')return {ok:true,data:{kind:'carousel',title:'图片贴文',count,text:'正文有内容',url:'https://mp.weixin.qq.com/s/test'}};
      if(m.action==='CAROUSEL_SELECT'){
        seq.push(m.index);
        last=m.index;
        return {ok:true,data:{clip:{x:100,y:20,width:480,height:630}}};
      }
      throw new Error('Unexpected content action '+m.action);
    }},
    debugger:{
      attach:async()=>{attached++},
      detach:async()=>{detached++},
      sendCommand:async (_id,cmd,obj)=>cmd==='Page.enable'?{}:({data: same ? 'same-image-base64' : 'unique-image-base64-'+last})
    },
    downloads:{
      download:async f=>{if(failDownload)throw new Error('disk full');downloads.push(f);return ++nextId},
      search:async ({id})=>[{id,state:'complete'}],
      onChanged:{addListener:()=>{},removeListener:()=>{}}
    }
  };
  vm.runInNewContext(source,{chrome,Promise,setTimeout,clearTimeout,Number,Date,Error,Math, String});
  let response;
  handler({type:'START_CAPTURE',tabId:3,mode:'auto'}, {}, res=>response=res);
  assert.equal(response.ok,true);
  for(let tries=0;tries<350;tries++){
    if(done?.state==='done'||done?.state==='error'){
      await wait(15);
      if(restore)break;
    }
    await wait(5);
  }
  assert.equal(restore,1,'should restore previous slide');
  assert.equal(attached,1);assert.equal(detached,1);
  assert.equal(revokes.length, downloads.length+(failDownload?1:0));
  return {done, seq, downloads};
}
(async()=>{
  let x=await caseRun();
  assert.equal(x.done.state,'done',JSON.stringify(x.done));
  assert.deepEqual(x.seq,[0,1,2,3,4,5,6]);
  assert.equal(x.downloads.length,8,'7 png + 1 txt');
  assert.equal(x.downloads.filter(f=>f.filename.endsWith('.png')).length,7);
  assert.ok(x.downloads[7].filename.endsWith('_文案.txt'));
  console.log('PASS background carousel: seven distinct screenshots and one text file');
  x=await caseRun({same:true});
  assert.equal(x.done.state,'error');
  assert.equal(x.downloads.length,1,'should stop when screenshots are identical');
  assert.ok(x.done.message.includes('完全相同'));
  console.log('PASS background carousel: no false success on repeated slide');
  x=await caseRun({failDownload:true});
  assert.equal(x.done.state,'error');
  assert.equal(x.downloads.length,0);
  console.log('PASS background carousel: download failure cleaned up');
})().catch(e=>{console.error(e);process.exitCode=1});
