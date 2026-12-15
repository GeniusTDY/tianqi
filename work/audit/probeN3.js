// 探针3：导航前注入 prompt/alert 桩，解除 cordova android 桥的模态框阻塞
const { spawn } = require('child_process');
const CHROME='/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const PORT=9257;
const proc=spawn(CHROME,['--headless=new','--remote-debugging-port='+PORT,'--no-sandbox','--disable-dev-shm-usage','--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader','--user-data-dir=/tmp/cp9257'],{stdio:['ignore','pipe','pipe']});
proc.stderr.on('data',()=>{});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const log=(...a)=>console.log(new Date().toISOString().slice(11,19),...a);
const STUB=`
  window.prompt = function(){ return null; };
  window.alert = function(){};
  window.confirm = function(){ return true; };
`;
(async()=>{
  let bw=null;
  for(let i=0;i<80;i++){ try{const r=await fetch('http://127.0.0.1:'+PORT+'/json/version'); bw=(await r.json()).webSocketDebuggerUrl; break;}catch(e){await sleep(250);} }
  if(!bw){ log('no browser'); proc.kill(); process.exit(0); }
  const ws=new WebSocket(bw); let id=0; const pending=new Map();
  const send=(m,p={},sid)=>new Promise((res,rej)=>{const i=++id;pending.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p,sessionId:sid}));});
  const openRes=await Promise.race([new Promise(r=>{ws.addEventListener('open',()=>r('open'));ws.addEventListener('error',()=>r('err'));}),sleep(10000).then(()=>'timeout')]);
  if(openRes!=='open'){ log('ws '+openRes); proc.kill(); process.exit(0); }

  const cnt={imgReq:0,imgDone:0,imgFail:0}; const typeOf={}; const t0=Date.now(); let S=null;
  ws.addEventListener('message',e=>{
    const m=JSON.parse(e.data);
    if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);return;}
    if(!m.sessionId) return;
    const P=m.params||{};
    switch(m.method){
      case 'Network.requestWillBeSent':{ const u=P.request.url,ty=P.type;
        if(/\/assets\/images\//.test(u)||ty==='Image') cnt.imgReq++; else typeOf[ty]=(typeOf[ty]||0)+1; break;}
      case 'Network.loadingFinished': if(P.type==='Image') cnt.imgDone++; break;
      case 'Network.loadingFailed': if(P.type==='Image') cnt.imgFail++; break;
      case 'Page.javascriptDialogOpening':
        log('DIALOG type='+P.type+' msg='+JSON.stringify((P.message||'').slice(0,80)));
        (S?S('Page.handleJavaScriptDialog',{accept:true}):Promise.resolve()).catch(()=>{}); break;
      case 'Page.frameNavigated': log('FRAME_NAV',(P.frame&&P.frame.url||'').slice(0,50)); break;
      case 'Page.loadEventFired': log('LOAD_EVENT',((Date.now()-t0)/1000).toFixed(1)+'s'); break;
      case 'Runtime.consoleAPICalled':{ const s=(P.args||[]).map(a=>a.value!==undefined?a.value:(a.description||'')).join(' ');
        if(s) log('CONSOLE',s.slice(0,140)); break;}
      case 'Runtime.exceptionThrown':{ const d=P.exceptionDetails||{};
        log('EXC',(d.text||'')+' '+((d.exception&&d.exception.description)||'').slice(0,240)); break;}
    }
  });

  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const att=await send('Target.attachToTarget',{targetId,flatten:true});
  S=(m,p)=>send(m,p,att.sessionId);
  await S('Page.enable'); await S('Runtime.enable'); await S('Network.enable');
  await S('Page.addScriptToEvaluateOnNewDocument',{source:STUB});
  log('navigate');
  await S('Page.navigate',{url:'http://127.0.0.1:8080/index.html'});

  const ev=async(x,to=6000)=>{
    const r=await Promise.race([S('Runtime.evaluate',{expression:x,returnByValue:true}).then(v=>v).catch(err=>({error:err.message})), sleep(to).then(()=>({timeout:true}))]);
    if(r.timeout) return 'T-OUT';
    if(r.error) return 'CDPERR '+r.error.slice(0,60);
    if(r.exceptionDetails) return 'EXC '+(r.exceptionDetails.text||'');
    return r.result&&r.result.value;
  };

  for(let i=0;i<14;i++){
    await sleep(4000);
    const s=((Date.now()-t0)/1000).toFixed(0);
    const probe=await ev('JSON.stringify({crc:typeof window.cr_createRuntime,xf:typeof window.xf,rt:!!window.xfruntime,canv:!!document.querySelector("canvas"),sc:document.scripts.length,rs:document.readyState,lay:window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name,p:window.xfruntime&&Math.round(window.xfruntime.progress||0)})',6000);
    log(s+'s','img='+cnt.imgReq+'/'+cnt.imgDone+'/'+cnt.imgFail,'other='+JSON.stringify(typeOf),'page='+probe);
  }
  proc.kill(); process.exit(0);
})().catch(e=>{log('FAIL',e.message);proc.kill();process.exit(1);});
