// 探针B：桩 prompt + 触发 deviceready（失败则手动建 runtime），测量到 running_layout 的完整过程
const { spawn } = require('child_process');
const CHROME='/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const PORT=9258;
const proc=spawn(CHROME,['--headless=new','--remote-debugging-port='+PORT,'--no-sandbox','--disable-dev-shm-usage','--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader','--user-data-dir=/tmp/cp9258'],{stdio:['ignore','pipe','pipe']});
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

  const cnt={imgReq:0,imgDone:0,imgFail:0}; const t0=Date.now(); let S=null;
  const failMsg=[];
  ws.addEventListener('message',e=>{
    const m=JSON.parse(e.data);
    if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);return;}
    if(!m.sessionId) return;
    const P=m.params||{};
    switch(m.method){
      case 'Network.requestWillBeSent':{ const ty=P.type; if(ty==='Image') cnt.imgReq++; break;}
      case 'Network.loadingFinished': if(P.type==='Image') cnt.imgDone++; break;
      case 'Network.loadingFailed':{ if(P.type==='Image'){cnt.imgFail++; if(failMsg.length<3) failMsg.push(P.errorText);} break;}
      case 'Page.javascriptDialogOpening':
        log('DIALOG', P.type, JSON.stringify((P.message||'').slice(0,60)));
        (S?S('Page.handleJavaScriptDialog',{accept:true}):Promise.resolve()).catch(()=>{}); break;
      case 'Page.loadEventFired': log('LOAD_EVENT',((Date.now()-t0)/1000).toFixed(1)+'s'); break;
      case 'Runtime.consoleAPICalled':{ const s=(P.args||[]).map(a=>a.value!==undefined?a.value:(a.description||'')).join(' ');
        if(s && !/processMessage failed|deviceready has not/.test(s)) log('CONSOLE',s.slice(0,150)); break;}
      case 'Runtime.exceptionThrown':{ const d=P.exceptionDetails||{};
        log('EXC',(d.text||'')+' '+((d.exception&&d.exception.description)||'').slice(0,200)); break;}
    }
  });

  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const att=await send('Target.attachToTarget',{targetId,flatten:true});
  S=(m,p)=>send(m,p,att.sessionId);
  await S('Page.enable'); await S('Runtime.enable'); await S('Network.enable');
  await S('Page.addScriptToEvaluateOnNewDocument',{source:STUB});
  log('navigate');
  await S('Page.navigate',{url:'http://127.0.0.1:8080/index.html'});

  const ev=async(x,to=15000)=>{
    const r=await Promise.race([S('Runtime.evaluate',{expression:x,returnByValue:true}).then(v=>v).catch(err=>({error:err.message})), sleep(to).then(()=>({timeout:true}))]);
    if(r.timeout) return 'T-OUT';
    if(r.error) return 'CDPERR '+r.error.slice(0,60);
    if(r.exceptionDetails) return 'EXC '+(r.exceptionDetails.text||'');
    return r.result&&r.result.value;
  };

  await sleep(4000);
  log('fire deviceready:', await ev("(function(){try{if(!window.cordova)return 'no cordova';window.cordova.fireDocumentEvent('deviceready');return 'fired platform='+cordova.platformId}catch(e){return 'err '+e.message}})()"));
  await sleep(6000);
  let st=await ev("JSON.stringify({rt:!!window.xfruntime,lay:window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name,p:window.xfruntime&&Math.round(window.xfruntime.progress||0)})");
  log('after deviceready:', st);
  if(String(st).indexOf('"rt":true')<0){
    log('manual boot:', await ev("(function(){try{var rt=window.cr_createRuntime({projectDataUrl:window.cr_previewProjectDataUrl,exportType:'h5'});window.xfruntime=rt;rt.requestProjectData&&rt.requestProjectData();return 'booted'}catch(e){return 'err '+e.message}})()"));
  }
  for(let i=0;i<28;i++){
    await sleep(4000);
    const s=((Date.now()-t0)/1000).toFixed(0);
    st=await ev("(function(){var rt=window.xfruntime;return JSON.stringify({lay:rt&&rt.running_layout&&rt.running_layout.name,p:rt&&Math.round(rt.progress||0),splash:!!(rt&&rt.isSplashing),lays:rt&&rt.layouts&&rt.layouts.length});})()");
    log(s+'s','img='+cnt.imgReq+'/'+cnt.imgDone+'/f'+cnt.imgFail,'st='+st);
    if(st && st.indexOf('"lay":"')>=0){ log('READY at '+s+'s'); break; }
  }
  log('failText', JSON.stringify(failMsg));
  proc.kill(); process.exit(0);
})().catch(e=>{log('FAIL',e.message);proc.kill();process.exit(1);});
