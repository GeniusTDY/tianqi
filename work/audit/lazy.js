const { spawn } = require('child_process');
const CHROME='/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const PORT=9251;
const proc=spawn(CHROME,['--headless=new','--remote-debugging-port='+PORT,'--no-sandbox','--disable-dev-shm-usage','--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader','--user-data-dir=/tmp/cp9251'],{stdio:['ignore','pipe','pipe']});
proc.stderr.on('data',()=>{});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==','base64').toString('base64');
const log=(...a)=>{console.log(new Date().toISOString().slice(11,19),...a);};
(async()=>{
  let bw=null;
  for(let i=0;i<80;i++){ try{const r=await fetch('http://127.0.0.1:'+PORT+'/json/version'); bw=(await r.json()).webSocketDebuggerUrl; break;}catch(e){await sleep(250);} }
  if(!bw){ log('no browser'); proc.kill(); process.exit(0); }
  const ws=new WebSocket(bw); let id=0; const pending=new Map();
  const send=(m,p={},sid)=>new Promise((res,rej)=>{const i=++id;pending.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p,sessionId:sid}));});
  const openRes=await Promise.race([new Promise(r=>{ws.addEventListener('open',()=>r('open'));ws.addEventListener('error',()=>r('err'));}),sleep(10000).then(()=>'timeout')]);
  if(openRes!=='open'){ log('ws '+openRes); proc.kill(); process.exit(0); }
  let imgs=0, local=0, ext=0;
  ws.addEventListener('message',e=>{
    const m=JSON.parse(e.data);
    if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);return;}
    if(m.method==='Fetch.requestPaused'){
      const u=m.params.request.url;
      if(/assets\/images\//.test(u)){
        imgs++;
        send('Fetch.fulfillRequest',{requestId:m.params.requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'image/png'}],body:PNG},m.sessionId).catch(()=>{});
      } else if(/^http:\/\/127\.0\.0\.1:8080\//.test(u)){
        local++;
        send('Fetch.continueRequest',{requestId:m.params.requestId},m.sessionId).catch(()=>{});
      } else {
        ext++; if(ext<8) log('BLOCK-EXT',u.slice(0,100));
        send('Fetch.fulfillRequest',{requestId:m.params.requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'text/javascript'}],body:''},m.sessionId).catch(()=>{});
      }
    }
  });
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const att=await send('Target.attachToTarget',{targetId,flatten:true});
  const S=(m,p)=>send(m,p,att.sessionId);
  await S('Runtime.enable'); await S('Page.enable'); await S('Network.enable');
  await S('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'}]});
  log('navigate');
  await S('Page.navigate',{url:'http://127.0.0.1:8080/index.html'});
  const ev=async(x)=>{const r=await Promise.race([S('Runtime.evaluate',{expression:x,returnByValue:true}),sleep(8000).then(()=>({timeout:true}))]); if(r.timeout) return 'T-OUT'; if(r.exceptionDetails) return 'EXC'; return r.result&&r.result.value;};
  await sleep(5000);
  log('PAGE', await ev('JSON.stringify({crc:typeof window.cr_createRuntime,canvas:!!document.querySelector("canvas"),scripts:document.scripts.length})'), 'img='+imgs);
  log('BOOT', await ev("(function(){try{window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'};var rt=window.cr_createRuntime({exportType:'html5',isMiniGame:false});window.xfruntime=rt;rt.requestProjectData&&rt.requestProjectData();return 'ok'}catch(e){return 'err '+e.message}})()"));
  for(let i=0;i<90;i++){
    await sleep(3000);
    const st=await ev('(function(){var rt=window.xfruntime;return JSON.stringify({lay:rt&&rt.running_layout&&rt.running_layout.name,p:rt&&Math.round(rt.progress||0),load:!!(rt&&rt.isXfLoading)});})()');
    if((i+1)%4===0||(st||'').indexOf('"lay":"')>=0) log(((i+1)*3)+'s',st,'img='+imgs);
    if(st&&st.indexOf('"lay":"')>=0){ log('READY'); break; }
  }
  proc.kill(); process.exit(0);
})().catch(e=>{log('FAIL',e.message);proc.kill();process.exit(1);});
