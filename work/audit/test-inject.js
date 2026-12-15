// 最小注入实验：trivial 脚本 vs 当前 STUB
const { spawn } = require('child_process');
const CHROME='/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const PORT=9311;
const proc=spawn(CHROME,['--headless=new','--remote-debugging-port='+PORT,'--no-sandbox','--disable-dev-shm-usage','--user-data-dir=/tmp/cp'+PORT],{stdio:['ignore','pipe','pipe']});
proc.stderr.on('data',()=>{});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  let bw=null;
  for(let i=0;i<80;i++){ try{ bw=(await (await fetch('http://127.0.0.1:'+PORT+'/json/version')).json()).webSocketDebuggerUrl; break;}catch(e){await sleep(250);} }
  const ws=new WebSocket(bw); let id=0; const pending=new Map();
  const send=(m,p={},sid)=>new Promise((res,rej)=>{const i=++id;pending.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p,sessionId:sid}));});
  await new Promise(r=>{ws.addEventListener('open',r);ws.addEventListener('error',r);});
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}});

  const fs=require('fs');
  const raw=fs.readFileSync('/workspace/work/audit/boot.js','utf8');
  const mm=raw.match(/const STUB=`([\s\S]*?)`;\n/);
  const stubSrc=mm[1].replace(/\$\{[^}]*\}/g,'null');
  fs.writeFileSync('/workspace/work/audit/stub_dump.js', stubSrc);
  console.log('stubLen', stubSrc.length);

  for (const [tag, src] of [
      ['trivial', 'window.__ZZ=1;'],
      ['stub', stubSrc]
  ]) {
    const {targetId}=await send('Target.createTarget',{url:'about:blank'});
    const att=await send('Target.attachToTarget',{targetId,flatten:true});
    const S=(m,p)=>send(m,p,att.sessionId);
    await S('Page.enable'); await S('Runtime.enable');
    const inj=await S('Page.addScriptToEvaluateOnNewDocument',{source:src}).catch(e=>({err:String(e.message||e)}));
    await S('Page.navigate',{url:'data:text/html,<html><body>x</body></html>'});
    await sleep(800);
    const r=await S('Runtime.evaluate',{expression:'JSON.stringify({zz:window.__ZZ,promptNative:String(window.prompt).indexOf("native")>=0,allow:window.__TQ_TEX_ALLOW__})',returnByValue:true}).catch(e=>({error:e.message}));
    console.log(tag, 'inj='+JSON.stringify(inj), '=>', r.result?r.result.value:JSON.stringify(r));
    await send('Target.closeTarget',{targetId});
  }
  proc.kill(); process.exit(0);
})().catch(e=>{console.log('FAIL',e.message);proc.kill();process.exit(1);});
