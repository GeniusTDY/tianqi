const { spawn } = require('child_process');
const fs = require('fs');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = 'https://qfile.qq.com/q/GRyJxJkBCC';
const args = ['--headless=new','--remote-debugging-port=9231','--no-sandbox','--disable-dev-shm-usage','--window-size=1400,1000','--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader','--user-data-dir=/tmp/chromeprofq'];
const proc = spawn(CHROME, args, { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let ws;
  for (let i=0;i<40;i++){ try { const r=await fetch('http://127.0.0.1:9231/json/version'); const j=await r.json(); ws=new WebSocket(j.webSocketDebuggerUrl); break;} catch(e){ await sleep(300);} }
  let id=0; const pending=new Map(); const send=(m,p={},s)=>new Promise((res,rej)=>{const i=++id;pending.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p,sessionId:s}));});
  await new Promise(r=>ws.addEventListener('open',r));
  const dl=[];
  ws.addEventListener('message', ev=>{ const m=JSON.parse(ev.data);
    if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);return;}
    if(m.method==='Network.requestWillBeSent'){const u=m.params.request.url; if(/download|\.apk|\.zip|rkey/i.test(u)) {dl.push(u); console.log('REQ', u.slice(0,400));}}
  });
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const S=(m,p)=>send(m,p,sessionId);
  await S('Runtime.enable'); await S('Page.enable'); await S('Network.enable');
  await S('Page.navigate',{url:URL});
  await sleep(8000);
  const r=await S('Runtime.evaluate',{expression:`JSON.stringify([...document.querySelectorAll('a,button,div')].filter(e=>/下载|立即下载|保存/.test(e.innerText||'')&&(e.innerText||'').length<20).slice(0,8).map(e=>({tag:e.tagName,text:e.innerText,href:e.href||'',cls:e.className})))`,returnByValue:true});
  console.log('BTNS', r.result.value);
  const t=await S('Runtime.evaluate',{expression:`document.body.innerText.slice(0,600)`,returnByValue:true});
  console.log('TEXT', t.result.value);
  // try click download
  await S('Runtime.evaluate',{expression:`(function(){const el=[...document.querySelectorAll('a,button,div')].find(e=>/下载/.test(e.innerText||'')&&(e.innerText||'').length<20); if(el) el.click();})()`});
  await sleep(8000);
  const t2=await S('Runtime.evaluate',{expression:`document.body.innerText.slice(0,800)`,returnByValue:true});
  console.log('TEXT2', t2.result.value);
  fs.writeFileSync('/workspace/work/tmp/dl.txt', dl.join('\n'));
  proc.kill(); process.exit(0);
})().catch(e=>{console.error(e);proc.kill();process.exit(1);});
