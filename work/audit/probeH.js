const { spawn } = require('child_process');
const CHROME='/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const proc=spawn(CHROME,['--headless=new','--remote-debugging-port=9240','--no-sandbox','--disable-dev-shm-usage','--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader','--user-data-dir=/tmp/cp9240'],{stdio:['ignore','pipe','pipe']});
proc.stderr.on('data',()=>{});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  let bw=null;
  for(let i=0;i<80;i++){ try{const r=await fetch('http://127.0.0.1:9240/json/version'); bw=(await r.json()).webSocketDebuggerUrl; break;}catch(e){await sleep(250);} }
  console.log('WS_URL', bw?bw.slice(0,40):'null');
  if(!bw){ proc.kill(); process.exit(0); }
  const ws=new WebSocket(bw); let id=0; const pending=new Map();
  const send=(m,p={},sid)=>new Promise((res,rej)=>{const i=++id;pending.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p,sessionId:sid}));});
  const opened=await Promise.race([new Promise(r=>{ws.addEventListener('open',()=>r('open'));ws.addEventListener('error',()=>r('err'));}),sleep(10000).then(()=>'timeout')]);
  console.log('WS', opened);
  if(opened!=='open'){ proc.kill(); process.exit(0); }
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}});
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const S=(m,p)=>send(m,p,sessionId);
  await S('Runtime.enable'); await S('Page.enable');
  await S('Page.navigate',{url:'http://127.0.0.1:8080/index.html'});
  const ev=async(x)=>{const r=await S('Runtime.evaluate',{expression:x,returnByValue:true});return r.exceptionDetails?'EXC '+((r.exceptionDetails.exception&&r.exceptionDetails.exception.description)||r.exceptionDetails.text):(r.result&&r.result.value);};
  await sleep(6000);
  console.log('PAGE', await ev('JSON.stringify({crc:typeof window.cr_createRuntime,xf:typeof window.xf,canvas:!!document.querySelector("canvas"),scripts:document.scripts.length})'));
  console.log('BOOT', await ev("(function(){try{window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'};var rt=window.cr_createRuntime({exportType:'html5',isMiniGame:false});window.xfruntime=rt;rt.requestProjectData&&rt.requestProjectData();return 'ok'}catch(e){return 'err '+e.message}})()"));
  for(let i=0;i<85;i++){
    await sleep(3000);
    const st=await ev('(function(){var rt=window.xfruntime;return JSON.stringify({lay:rt&&rt.running_layout&&rt.running_layout.name,p:rt&&Math.round(rt.progress||0),load:!!(rt&&rt.isXfLoading)});})()');
    if((i+1)%5===0||(st||'').indexOf('"lay":"')>=0) console.log(((i+1)*3)+'s',st);
    if(st&&st.indexOf('"lay":"')>=0) break;
  }
  proc.kill(); process.exit(0);
})().catch(e=>{console.log('FAIL',e.message);proc.kill();process.exit(1);});
