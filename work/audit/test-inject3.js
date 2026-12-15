// 在已运行的浏览器上做注入对照：新 target 注入 stub_run.js 后导航
const fs=require('fs');
const PORT=Number(process.env.CDP_PORT||9321);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const bw=(await (await fetch('http://127.0.0.1:'+PORT+'/json/version')).json()).webSocketDebuggerUrl;
  const ws=new WebSocket(bw); let id=0; const pending=new Map();
  const send=(m,p={},sid)=>new Promise((res,rej)=>{const i=++id;pending.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p,sessionId:sid}));});
  await new Promise(r=>{ws.addEventListener('open',r);ws.addEventListener('error',r);});
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}});
  const src=fs.readFileSync('/workspace/work/audit/stub_run.js','utf8');
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const att=await send('Target.attachToTarget',{targetId,flatten:true});
  const S=(m,p)=>send(m,p,att.sessionId);
  ws.addEventListener('message',e=>{
    const m=JSON.parse(e.data);
    if(m.sessionId && m.method==='Page.javascriptDialogOpening'){
      console.log('DIALOG', m.params.type);
      S('Page.handleJavaScriptDialog',{accept:true}).catch(()=>{});
    }
  });
  await S('Page.enable'); await S('Runtime.enable');
  await S('Page.navigate',{url:'http://127.0.0.1:8080/index.html'});
  await sleep(1200);
  const inj=await S('Page.addScriptToEvaluateOnNewDocument',{source:src}).catch(e=>({err:String(e.message||e)}));
  await S('Page.reload',{ignoreCache:false});
  for (const d of [900, 2000]) {
    await sleep(d);
    const r=await S('Runtime.evaluate',{expression:'JSON.stringify({ts:window.__TQ_STUB_TS__||0,promptNative:String(window.prompt).indexOf("native")>=0,blocked:window.__TQ_TEX_BLOCKED__})',returnByValue:true}).catch(e=>({error:e.message}));
    console.log('t+'+d,'inj='+JSON.stringify(inj), r.result?r.result.value:JSON.stringify(r));
  }
  await send('Target.closeTarget',{targetId});
  process.exit(0);
})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});
