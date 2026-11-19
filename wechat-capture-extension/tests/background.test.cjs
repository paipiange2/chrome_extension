// Run with node tests/background.test.cjs; no third party dependencies.
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const src = fs.readFileSync(path.join(__dirname,'../background.js'),'utf8');
const sleep = ms => new Promise(r => setTimeout(r,ms));

async function simulate({height, failAttach=false, failDownload=false, staleFrames=false, failStitch=false}={}) {
  let listener, status, files=[], attached=0, detached=0, restored=0;
  let currentScroll=0, scrollPositions=[], offscreenParts=[], cropTiles=[], revokeCount=0;
  let activeJob=null, jobCount=0, captured=0;
  let id=20;
  const chrome={
    runtime:{
      onMessage:{addListener(fn){listener=fn}},
      getURL(f){return 'chrome-extension://test/'+f},
      getContexts:async()=>[{contextType:'OFFSCREEN_DOCUMENT'}],
      sendMessage:async m=>{
        if (m.action === 'CREATE_URL') return {ok:true,key:'k-text',url:'blob:fake'};
        if (m.action === 'REVOKE_URL') {revokeCount++; return {ok:true};}
        if (m.action === 'START_ASSEMBLY') {assert.equal(activeJob,null);activeJob=m.id;jobCount++;offscreenParts.push({width:m.width,height:m.height});return {ok:true};}
        if (m.action === 'PUT_TILE') {
          if(failStitch) return {ok:false,error:'拼接失败'};
          assert.equal(m.id,activeJob);
          cropTiles.push(m);
          return {ok:true};
        }
        if (m.action === 'FINISH_ASSEMBLY') {
          assert.equal(m.id,activeJob); activeJob=null;
          return {ok:true,key:'k'+jobCount,url:'blob:fake'};
        }
        if (m.action === 'ABORT_ASSEMBLY') {if(m.id===activeJob) activeJob=null;return {ok:true};}
        throw Error(`unrecognized offscreen action ${m.action}`);
      }
    },
    action:{setBadgeText:async()=>{},setBadgeBackgroundColor:async()=>{}},
    storage:{local:{set:async obj=>{status=obj.captureStatus}}},
    scripting:{executeScript:async()=>[]},
    tabs:{sendMessage:async (_tab,m)=>{
      if(m.action==='RESTORE'){restored++;return {ok:true};}
      if(m.action==='PREPARE') return {ok:true,data:{kind:'article',bounds:{x:100,y:0,width:700,height},title:'Test article',url:'https://mp.weixin.qq.com/s/test'}};
      if(m.action==='SCROLL_TILE') {
        currentScroll=Math.max(0,m.offsetY-80);
        scrollPositions.push(currentScroll);
        return {ok:true,data:{sourceX:100,sourceY:m.offsetY-currentScroll,availableWidth:700,availableHeight:600-(m.offsetY-currentScroll),viewportWidth:1024,viewportHeight:600,scrollX:0,scrollY:currentScroll,visualSignature:`paragraph${Math.floor(m.offsetY/400)}`}};
      }
      throw Error(`unexpected content action ${m.action}`);
    }},
    debugger:{attach:async()=>{if(failAttach) throw Error('debugger denied');attached++},
      sendCommand:async (_tab,cmd,opts)=>{
        if(cmd==='Page.enable')return {};
        assert.equal(cmd,'Page.captureScreenshot');
        assert.equal(opts.captureBeyondViewport,false,'must render visible viewport, not page offscreen');
        assert.equal(opts.clip,undefined,'must not use page-relative CDP clip');
        captured++;
        return {data:staleFrames ? 'SAME_FIRST_PAGE' : `PNG-FRAME-scrollY=${currentScroll}`};
      },detach:async()=>{detached++}},
    downloads:{download:async p=>{if(failDownload)throw Error('Disk full');files.push(p);return ++id},
      search:async({id})=>[{id,state:'complete'}],onChanged:{addListener(){},removeListener(){}}}
  };
  vm.runInNewContext(src,{chrome, console, Date, Number, Math, Promise, setTimeout, clearTimeout, Error, String});
  let response;
  listener({type:'START_CAPTURE',tabId:42,mode:'smart'},{},r=>response=r);
  assert.equal(response.ok,true);
  for(let i=0;i<2000;i++){
    if(status && ['error','done'].includes(status.state) && restored) break;
    await sleep(2);
  }
  assert.ok(status, 'missing capture status');
  assert.equal(restored,1,'restore should always happen');
  assert.equal(detached,attached);
  assert.equal(activeJob,null);
  assert.equal(revokeCount,files.length+(failDownload ? 1 : 0));
  return {status,files,attached,captured,scrollPositions,offscreenParts,cropTiles};
}

(async()=>{
  let r=await simulate({height:3500});
  assert.equal(r.status.state,'done');
  assert.equal(r.files.length,1);
  assert.ok(r.scrollPositions.some(y=>y>600),'must scroll after first viewport');
  assert.equal(r.cropTiles.reduce((n,t)=>n+t.crop.height,0),3500,'every CSS row should be present');
  console.log('PASS long article: real scrolling, crop+stitch, one downloadable PNG');
  r=await simulate({height:10000});
  assert.equal(r.status.state,'done');
  assert.equal(r.files.length,3);
  assert.deepEqual(r.offscreenParts.map(p=>p.height),[4200,4200,1600]);
  assert.equal(r.cropTiles.reduce((n,t)=>n+t.crop.height,0),10000);
  console.log('PASS 10,000 CSS px: 3 pieces, full row coverage and correct naming');
  r=await simulate({height:2500,staleFrames:true});
  assert.equal(r.status.state,'error');
  assert.ok(r.status.message.includes('完全相同'));
  assert.equal(r.files.length,0);
  console.log('PASS stale compositor: identical first page with changed DOM -> reject after retries');
  r=await simulate({height:2000,failAttach:true});
  assert.equal(r.status.state,'error');
  assert.equal(r.files.length,0);
  console.log('PASS denied debugger permission cleaned up');
  r=await simulate({height:2000,failDownload:true});
  assert.equal(r.status.state,'error');
  assert.equal(r.files.length,0);
  console.log('PASS failed download cleanup/revocation');
  r=await simulate({height:2000,failStitch:true});
  assert.equal(r.status.state,'error');
  assert.equal(r.files.length,0);
  console.log('PASS image assembly failure cleanup');
  console.log('ALL BACKGROUND UNIT TESTS PASSED');
})().catch(e=>{console.error(e);process.exitCode=1});
