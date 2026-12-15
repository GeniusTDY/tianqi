// 常驻启动器：启动 headless Chrome、注入 prompt 桩、触发 deviceready、等待 running_layout 后保持存活
const { spawn } = require('child_process');
const fs=require('fs');
const CHROME='/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const PORT=Number(process.env.CDP_PORT||9300);
const URL='http://127.0.0.1:8080/index.html';
const proc=spawn(CHROME,['--headless=new','--remote-debugging-port='+PORT,'--no-sandbox','--disable-dev-shm-usage','--mute-audio',
  '--enable-unsafe-swiftshader','--use-angle=swiftshader','--window-size=1280,720','--user-data-dir=/tmp/cp'+PORT],{stdio:['ignore','pipe','pipe']});
proc.stderr.on('data',()=>{});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const t0=Date.now();
const log=(...a)=>console.log(new Date().toISOString().slice(11,19),...a);
const TEX_ONLY=process.env.TEX_ALLOW?process.env.TEX_ALLOW.split(',').map(s=>s.trim()).filter(Boolean):null;
const TEX_TYPES=process.env.TEX_TYPES?process.env.TEX_TYPES.split(',').map(s=>s.trim()).filter(Boolean):null;
let ALLOW=TEX_ONLY;
if(!ALLOW && TEX_TYPES){
  const d=JSON.parse(fs.readFileSync('/workspace/work/slim/assets/www/data.json','utf8')).project[3];
  const set=new Set();
  for(const t of d){
    if(!Array.isArray(t)||TEX_TYPES.indexOf(t[0])<0) continue;
    const m=JSON.stringify(t).match(/assets\/images\/[^"]+?\.webp/g)||[];
    for(const u of m) set.add(u.replace(/^.*\//,''));
  }
  ALLOW=Array.from(set);
  log('tex allow', TEX_TYPES.join('|'), '->', ALLOW.length, 'files');
}
const STUB=`
  window.prompt = function(){ return null; };
  window.alert = function(){};
  window.confirm = function(){ return true; };
  (function(){
    var ONE='data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
    var allow=${ALLOW?JSON.stringify(ALLOW):'null'};
    window.__TQ_TEX_ALLOW__=allow;
    var d=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
    Object.defineProperty(HTMLImageElement.prototype,'src',{configurable:true,get:d.get,set:function(v){
      try{
        if(typeof v==='string' && v.indexOf('assets/images/')>=0){
          var ok=false;
          if(allow){
            if(typeof allow.test==='function') ok=allow.test(v);
            else ok=allow.indexOf(v.replace(/^.*\\//,'').split('?')[0])>=0;
          }
          if(!ok){ window.__TQ_TEX_BLOCKED__=(window.__TQ_TEX_BLOCKED__||0)+1; v=ONE; }
          else { window.__TQ_TEX_LOADED__=(window.__TQ_TEX_LOADED__||0)+1; }
        }
      }catch(e){}
      d.set.call(this,v);
    }});
  })();
`;
(async()=>{
  let bw=null;
  for(let i=0;i<80;i++){ try{const r=await fetch('http://127.0.0.1:'+PORT+'/json/version'); bw=(await r.json()).webSocketDebuggerUrl; break;}catch(e){await sleep(250);} }
  if(!bw){ log('no browser'); proc.kill(); process.exit(1); }
  const ws=new WebSocket(bw); let id=0; const pending=new Map();
  const send=(m,p={},sid)=>new Promise((res,rej)=>{const i=++id;pending.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p,sessionId:sid}));});
  const openRes=await Promise.race([new Promise(r=>{ws.addEventListener('open',()=>r('open'));ws.addEventListener('error',()=>r('err'));}),sleep(10000).then(()=>'timeout')]);
  if(openRes!=='open'){ log('ws '+openRes); proc.kill(); process.exit(1); }
  let S=null;
  ws.addEventListener('message',e=>{
    const m=JSON.parse(e.data);
    if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);return;}
    if(!m.sessionId) return;
    if(m.method==='Page.javascriptDialogOpening'){
      log('DIALOG', m.params.type, JSON.stringify((m.params.message||'').slice(0,60)));
      (S?S('Page.handleJavaScriptDialog',{accept:true}):Promise.resolve()).catch(()=>{});
    }
  });
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const att=await send('Target.attachToTarget',{targetId,flatten:true});
  S=(m,p)=>send(m,p,att.sessionId);
  await S('Page.enable'); await S('Runtime.enable');
  await S('Page.addScriptToEvaluateOnNewDocument',{source:STUB});
  log('navigate');
  await S('Page.navigate',{url:URL});
  const ev=async(x,to=20000)=>{
    const r=await Promise.race([S('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true}).then(v=>v).catch(err=>({error:err.message})), sleep(to).then(()=>({timeout:true}))]);
    if(r.timeout) return {timeout:true};
    if(r.error) return {error:r.error};
    if(r.exceptionDetails) return {exc:(r.exceptionDetails.exception&&r.exceptionDetails.exception.description)||r.exceptionDetails.text};
    return {value:r.result&&r.result.value};
  };
  await sleep(3500);
  log('deviceready:', JSON.stringify(await ev("(function(){try{if(!window.cordova)return 'no cordova';window.cordova.fireDocumentEvent('deviceready');return 'fired '+cordova.platformId}catch(e){return 'err '+e.message}})()")));
  await sleep(5000);
  const chk=await ev("JSON.stringify({rt:!!window.xfruntime,lay:window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name})");
  if(!chk.value || chk.value.indexOf('"rt":true')<0){
    log('manual boot:', JSON.stringify(await ev("(function(){try{var rt=window.cr_createRuntime({projectDataUrl:window.cr_previewProjectDataUrl,exportType:'h5'});window.xfruntime=rt;rt.requestProjectData&&rt.requestProjectData();return 'booted'}catch(e){return 'err '+e.message}})()")));
  }
  for(let i=0;i<60;i++){
    await sleep(3000);
    const st=await ev("(function(){var rt=window.xfruntime;return JSON.stringify({lay:rt&&rt.running_layout&&rt.running_layout.name,p:rt&&Math.round(rt.progress||0)});})()");
    const v=st.value||'';
    if(i%4===3) log(((i+1)*3)+'s', v);
    if(v.indexOf('"lay":"')>=0 && v.indexOf('"lay":null')<0){
      await ev("window.__TQ_READY__=true");
      const tc=await ev("JSON.stringify({blocked:window.__TQ_TEX_BLOCKED__||0,loaded:window.__TQ_TEX_LOADED__||0})");
      log('READY', v, 'tex='+tc.value, 'port='+PORT, 'elapsed='+((Date.now()-t0)/1000).toFixed(0)+'s');
      break;
    }
  }
  log('HARNESS_ALIVE port='+PORT);
  setInterval(()=>{}, 1<<30);
})().catch(e=>{log('FAIL',e.message);proc.kill();process.exit(1);});
