const fs=require('fs'); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const r=await fetch('http://127.0.0.1:9224/json/version'); const ws=new WebSocket((await r.json()).webSocketDebuggerUrl); let id=0; const pending=new Map();
 const send=(m,p={},s)=>new Promise((res,rej)=>{const i=++id;pending.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p,sessionId:s}));});
 await new Promise(r=>ws.addEventListener('open',r));
 ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);return;}
  if(m.method==='Page.javascriptDialogOpening'){send('Page.handleJavaScriptDialog',{accept:true},m.sessionId).catch(()=>{});}
 });
 // reuse existing game target if any else create
 let targets=await send('Target.getTargets'); let tg=targets.targetInfos.find(t=>t.url.includes('127.0.0.1:8098'));
 if(!tg){ const {targetId}=await send('Target.createTarget',{url:'about:blank'}); tg={targetId}; }
 const {sessionId}=await send('Target.attachToTarget',{targetId:tg.targetId,flatten:true}); const S=(m,p)=>send(m,p,sessionId);
 await S('Runtime.enable'); await S('Page.enable');
 await S('Emulation.setDeviceMetricsOverride',{width:1200,height:700,deviceScaleFactor:1,mobile:false});
 let ev=await S('Runtime.evaluate',{expression:'typeof window.xfruntime',returnByValue:true}).catch(()=>({result:{value:'undef'}}));
 if(ev.result.value==='undef'||ev.result.value==='undefined'){
   S('Page.navigate',{url:'http://127.0.0.1:8098/index.html'}).catch(()=>{});
   await sleep(2500);
   await S('Runtime.evaluate',{expression:`window.cr_createRuntime({projectDataUrl:'',exportType:'h5'})`});
 }
 for(let i=0;i<60;i++){
  await sleep(2000);
  const q=await S('Runtime.evaluate',{expression:`JSON.stringify({layout:window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name,splash:window.xfruntime&&window.xfruntime.isSplashing,loading:window.xfruntime&&window.xfruntime.isloading,prog:window.xfruntime&&Math.round(window.xfruntime.progress||0)})`,returnByValue:true}).catch(()=>({result:{value:'{}'}}));
  if(i%5===0) console.log(i*2,q.result.value);
  if(q.result.value&&/"layout":"(?!null)/.test(q.result.value)&&/"splash":false/.test(q.result.value)){ console.log('READY',targetId||tg.targetId,q.result.value); break; }
 }
 fs.writeFileSync('/tmp/game_target.json',JSON.stringify({targetId:tg.targetId}));
 const rect=await S('Runtime.evaluate',{expression:`(function(){var c=window.xfruntime.canvas;var r=c.getBoundingClientRect();return JSON.stringify({w:innerWidth,h:innerHeight,dpr:devicePixelRatio,rect:[r.left,r.top,r.width,r.height],cw:c.width,ch:c.height,layout:xfruntime.running_layout.name})})()`,returnByValue:true});
 console.log(rect.result.value);
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
