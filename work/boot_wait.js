const { spawn } = require('child_process'); const fs=require('fs');
const CHROME='/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const proc=spawn(CHROME,['--headless=new','--remote-debugging-port=9224','--no-sandbox','--disable-dev-shm-usage','--window-size=1300,760','--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-proxy-server','--user-data-dir=/tmp/chromeprof_wait'],{stdio:['ignore','pipe','pipe']}); proc.stderr.on('data',()=>{});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let wsUrl; for(let i=0;i<50;i++){try{const r=await fetch('http://127.0.0.1:9224/json/version');wsUrl=(await r.json()).webSocketDebuggerUrl;break;}catch(e){await sleep(200);}}
 const ws=new WebSocket(wsUrl); let id=0; const pending=new Map();
 const send=(m,p={},s)=>new Promise((res,rej)=>{const i=++id;pending.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p,sessionId:s}));});
 await new Promise(r=>ws.addEventListener('open',r));
 let errCount=0;
 ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data);
  if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);return;}
  if(m.method==='Page.javascriptDialogOpening'){console.log('DIALOG',JSON.stringify(m.params.message).slice(0,100));send('Page.handleJavaScriptDialog',{accept:true},m.sessionId).catch(()=>{});}
  if(m.method==='Runtime.exceptionThrown'){const d=m.params.exceptionDetails;if(errCount++<5)console.log('EXC',d.text,JSON.stringify(d.exception&&d.exception.description||'').slice(0,300));}
  if(m.method==='Runtime.consoleAPICalled'){const t=(m.params.args||[]).map(a=>a.value!==undefined?a.value:a.description).join(' ');if(/Unknown parameter/.test(t))return;if(!/Redefining LocalForage|baseline fix/.test(t))console.log('C['+m.params.type+']',t.slice(0,300));}
  if(m.method==='Network.responseReceived'&&m.params.response.status>=400){console.log('HTTP',m.params.response.status,m.params.response.url.slice(-90));}
 });
 const {targetId}=await send('Target.createTarget',{url:'about:blank'}); const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true}); const S=(m,p)=>send(m,p,sessionId);
 await S('Runtime.enable'); await S('Page.enable'); await S('Log.enable'); await S('Network.enable');
 S('Page.navigate',{url:'http://127.0.0.1:8099/index.html'}).catch(()=>{});
 await sleep(2500);
 let rr=await S('Runtime.evaluate',{expression:`(function(){try{ var r=window.cr_createRuntime({projectDataUrl:'',exportType:'h5'}); return 'created'; }catch(e){return 'ERR '+e.message}})()`,returnByValue:true});
 console.log('CREATE',rr.result.value);
 for(let i=0;i<40;i++){
  await sleep(2000);
  const ev=await S('Runtime.evaluate',{expression:`JSON.stringify({layout:window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name,prog:window.xfruntime&&Math.round(window.xfruntime.progress||0),splash:window.xfruntime&&window.xfruntime.isSplashing,loading:window.xfruntime&&window.xfruntime.isloading,changelayout:window.xfruntime&&window.xfruntime.changelayout&&window.xfruntime.changelayout.name})`,returnByValue:true});
  if(i%2===0||i>35)console.log(i*2+2,ev.result.value);
  if(ev.result.value&&/"layout":"(?!null)/.test(ev.result.value)&&/"splash":false/.test(ev.result.value)){ console.log('READY at',i*2+2); break; }
 }
 const sh=await S('Page.captureScreenshot',{format:'png'}); fs.writeFileSync('/workspace/work/boot_wait.png',Buffer.from(sh.data,'base64'));
 // save html/body info
 const info=await S('Runtime.evaluate',{expression:`JSON.stringify({html:document.documentElement.className,body:document.body.innerText.slice(0,200),canvas:!!(window.xfruntime&&window.xfruntime.canvas),rect:(function(){var c=window.xfruntime&&window.xfruntime.canvas;if(!c)return null;var r=c.getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()})`,returnByValue:true});
 console.log('INFO',info.result.value);
 proc.kill(); process.exit(0);
})().catch(e=>{console.error(e);proc.kill();process.exit(1)});
