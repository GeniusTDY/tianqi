// 对照：同一份 STUB 注入到真实 index.html，导航后 3s 检查
const { spawn } = require('child_process');
const fs=require('fs');
const CHROME='/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const PORT=9312;
const proc=spawn(CHROME,['--headless=new','--remote-debugging-port='+PORT,'--no-sandbox','--disable-dev-shm-usage','--mute-audio',
  '--enable-unsafe-swiftshader','--use-angle=swiftshader','--window-size=1280,720','--user-data-dir=/tmp/cp'+PORT],{stdio:['ignore','pipe','pipe']});
proc.stderr.on('data',()=>{});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  let bw=null;
  for(let i=0;i<80;i++){ try{ bw=(await (await fetch('http://127.0.0.1:'+PORT+'/json/version')).json()).webSocketDebuggerUrl; break;}catch(e){await sleep(250);} }
  const ws=new WebSocket(bw); let id=0; const pending=new Map();
  const send=(m,p={},sid)=>new Promise((res,rej)=>{const i=++id;pending.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p,sessionId:sid}));});
  await new Promise(r=>{ws.addEventListener('open',r);ws.addEventListener('error',r);});
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}});

  const raw=fs.readFileSync('/workspace/work/audit/boot.js','utf8');
  const stubSrc=raw.match(/const STUB=`([\s\S]*?)`;\n/)[1].replace(/\$\{[^}]*\}/g,'null');

  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const att=await send('Target.attachToTarget',{targetId,flatten:true});
  const S=(m,p)=>send(m,p,att.sessionId);
  ws.addEventListener('message',e=>{
    const m=JSON.parse(e.data);
    if(m.sessionId && m.method==='Page.javascriptDialogOpening'){
      console.log('DIALOG', m.params.type, JSON.stringify(m.params.message||''));
      S('Page.handleJavaScriptDialog',{accept:true}).catch(()=>{});
    }
  });
  await S('Page.enable'); await S('Runtime.enable');
  const inj=await S('Page.addScriptToEvaluateOnNewDocument',{source:stubSrc}).catch(e=>({err:String(e.message||e)}));
  await S('Page.navigate',{url:'http://127.0.0.1:8080/index.html'});
  for (const d of [800, 2000, 3000]) {
    await sleep(d);
    const r=await S('Runtime.evaluate',{expression:'JSON.stringify({promptNative:String(window.prompt).indexOf("native")>=0,allow:window.__TQ_TEX_ALLOW__&&window.__TQ_TEX_ALLOW__.length,blocked:window.__TQ_TEX_BLOCKED__,scripts:document.scripts.length})',returnByValue:true}).catch(e=>({error:e.message}));
    console.log('t+'+d, 'inj='+JSON.stringify(inj), r.result?r.result.value:JSON.stringify(r));
  }
  proc.kill(); process.exit(0);
})().catch(e=>{console.log('FAIL',e.message);proc.kill();process.exit(1);});
