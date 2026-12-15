const { spawn } = require('child_process');
const CHROME='/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const proc=spawn(CHROME,['--headless=new','--remote-debugging-port=9260','--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader','--user-data-dir=/tmp/cp9260'],{stdio:['ignore','pipe','pipe']});
let err=''; proc.stderr.on('data',d=>{err+=d.toString();});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  let bw=null;
  for(let i=0;i<80;i++){ try{const r=await fetch('http://127.0.0.1:9260/json/version'); bw=(await r.json()).webSocketDebuggerUrl; break;}catch(e){await sleep(250);} }
  console.log('bw', !!bw);
  const ws=new WebSocket(bw); let id=0; const pending=new Map();
  const send=(m,p={},sid)=>new Promise((res,rej)=>{const i=++id;pending.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p,sessionId:sid}));});
  await new Promise(r=>{ws.addEventListener('open',r);ws.addEventListener('error',r);});
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}});
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const att=await send('Target.attachToTarget',{targetId,flatten:true});
  const S=(m,p)=>send(m,p,att.sessionId);
  await S('Runtime.enable');
  const r=await Promise.race([S('Runtime.evaluate',{expression:'1+1',returnByValue:true}),sleep(6000).then(()=>({timeout:true}))]);
  console.log('eval', JSON.stringify(r));
  console.log('stderr', err.split('\n').filter(l=>/ERROR|error|Fail/.test(l)).slice(0,4).join(' | ').slice(0,400));
  proc.kill(); process.exit(0);
})().catch(e=>{console.log('FAIL',e.message);proc.kill();process.exit(1);});
