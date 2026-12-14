const { spawn } = require('child_process');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = 'http://127.0.0.1:8080/index.html';
const args = ['--headless=new','--remote-debugging-port=9229','--no-sandbox','--disable-dev-shm-usage','--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader','--user-data-dir=/tmp/chromeprof14'];
const proc = spawn(CHROME, args, { stdio: ['ignore','pipe','pipe'] });
proc.stderr.on('data', () => {});
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let bw;
  for (let i=0;i<60;i++){ try{ const r=await fetch('http://127.0.0.1:9229/json/version'); bw=(await r.json()).webSocketDebuggerUrl; break;}catch(e){ await sleep(300);} }
  const ws = new WebSocket(bw); let id=0; const pending=new Map();
  const send=(m,p={},sid)=>new Promise((res,rej)=>{const i=++id;pending.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p,sessionId:sid}));});
  await new Promise(r=>ws.addEventListener('open',r));
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}});
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const S=(m,p)=>send(m,p,sessionId);
  await S('Runtime.enable'); await S('Page.enable');
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data); if(m.method==='Runtime.exceptionThrown'){console.log('EXC', JSON.stringify(m.params.exceptionDetails.exception&&m.params.exceptionDetails.exception.description||m.params.exceptionDetails.text).slice(0,300));}});
  await S('Page.navigate',{url:URL});
  await sleep(6000);
  const ev=async(x)=>{const r=await S('Runtime.evaluate',{expression:x,returnByValue:true});return r.exceptionDetails?'EXC '+((r.exceptionDetails.exception&&r.exceptionDetails.exception.description)||r.exceptionDetails.text):(r.result&&r.result.value);};
  console.log(await ev('JSON.stringify({crc:typeof window.cr_createRuntime, xf:typeof window.xf, rt:typeof window.xfruntime, rt2:typeof window._C2_rt, scripts:document.scripts.length, canvas:!!document.querySelector("canvas")})'));
  proc.kill(); process.exit(0);
})().catch(e=>{console.error(e);proc.kill();process.exit(1);});
