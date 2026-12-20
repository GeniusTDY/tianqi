const { spawn } = require('child_process'); const fs=require('fs');
const CHROME='/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const proc=spawn(CHROME,['--headless=new','--remote-debugging-port=9224','--no-sandbox','--disable-dev-shm-usage','--window-size=1300,760','--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-proxy-server','--user-data-dir=/tmp/chromeprof_b4'],{stdio:['ignore','pipe','pipe']}); proc.stderr.on('data',()=>{});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let wsUrl; for(let i=0;i<50;i++){try{const r=await fetch('http://127.0.0.1:9224/json/version');wsUrl=(await r.json()).webSocketDebuggerUrl;break;}catch(e){await sleep(200);}}
 const ws=new WebSocket(wsUrl); let id=0; const pending=new Map();
 const send=(m,p={},s)=>new Promise((res,rej)=>{const i=++id;pending.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p,sessionId:s}));});
 await new Promise(r=>ws.addEventListener('open',r));
 ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data);
  if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);return;}
  if(m.method==='Page.javascriptDialogOpening'){console.log('DIALOG',JSON.stringify(m.params.message).slice(0,120));send('Page.handleJavaScriptDialog',{accept:true},m.sessionId).catch(()=>{});}
  if(m.method==='Runtime.exceptionThrown'){const d=m.params.exceptionDetails;console.log('EXC',d.text,JSON.stringify(d.exception&&d.exception.description||'').slice(0,600));}
  if(m.method==='Runtime.consoleAPICalled'){const t=(m.params.args||[]).map(a=>a.value!==undefined?a.value:a.description).join(' ');if(!/Redefining LocalForage|baseline fix/.test(t))console.log('C['+m.params.type+']',t.slice(0,400));}
  if(m.method==='Log.entryAdded'){console.log('LOG',m.params.entry.level,m.params.entry.text.slice(0,250));}
  if(m.method==='Network.loadingFailed'){console.log('NETFAIL',m.params.errorText);}
  if(m.method==='Network.responseReceived'&&m.params.response.status>=400){console.log('HTTP',m.params.response.status,m.params.response.url.slice(-90));}
 });
 const {targetId}=await send('Target.createTarget',{url:'about:blank'}); const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true}); const S=(m,p)=>send(m,p,sessionId);
 await S('Runtime.enable'); await S('Page.enable'); await S('Log.enable'); await S('Network.enable');
 await S('Page.addScriptToEvaluateOnNewDocument',{source:`window.__errs=[];window.addEventListener('error',e=>{window.__errs.push(String(e.message)+' @ '+(e.filename||'')+':'+e.lineno)});window.addEventListener('unhandledrejection',e=>{window.__errs.push('REJ '+String(e.reason))});`});
 S('Page.navigate',{url:'http://127.0.0.1:8099/index.html'}).catch(()=>{});
 await sleep(2500);
 let rr=await S('Runtime.evaluate',{expression:`(function(){try{ var r=window.cr_createRuntime({projectDataUrl:'',exportType:'h5'}); return 'created '+(!!r)+' xfruntime='+(!!window.xfruntime); }catch(e){return 'ERR '+e.message+' '+e.stack}})()`,returnByValue:true});
 console.log('CREATE',rr.result.value);
 for(let i=0;i<12;i++){
  await sleep(2000);
  const ev=await S('Runtime.evaluate',{expression:`JSON.stringify({errs:window.__errs,rt:!!window.xfruntime,layout:window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name,prog:window.xfruntime&&Math.round(window.xfruntime.progress||0),splash:window.xfruntime&&window.xfruntime.isSplashing,loading:window.xfruntime&&window.xfruntime.isloading,canvas:!!(window.xfruntime&&window.xfruntime.canvas)})`,returnByValue:true});
  console.log(i*2+2,ev.result.value);
  if(i===1||i===5||i===11){const sh=await S('Page.captureScreenshot',{format:'png'});fs.writeFileSync(`/workspace/work/b4_${i}.png`,Buffer.from(sh.data,'base64'));}
 }
 proc.kill(); process.exit(0);
})().catch(e=>{console.error(e);proc.kill();process.exit(1)});
