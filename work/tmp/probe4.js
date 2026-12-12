const { spawn } = require('child_process');
const fs = require('fs');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const args = ['--headless=new','--remote-debugging-port=9227','--no-sandbox','--disable-dev-shm-usage',
  '--window-size=1200,700','--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader',
  '--user-data-dir=/tmp/cp7','--no-first-run'];
const proc = spawn(CHROME, args, { stdio: ['ignore','pipe','pipe'] });
proc.stderr.on('data', () => {});
(async () => {
  let url;
  for (let i=0;i<80;i++){ try{ const r=await fetch('http://127.0.0.1:9227/json/version'); url=(await r.json()).webSocketDebuggerUrl; break;}catch(e){await sleep(300);} }
  const ws = new WebSocket(url);
  let id=0; const pending=new Map();
  await new Promise(r=>ws.addEventListener('open',r));
  ws.addEventListener('message',(ev)=>{
    const m=JSON.parse(ev.data);
    if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}
    else if(m.method==='Network.requestWillBeSent'){
      const u=m.params.request.url;
      if(!/\.(webp|png|jpg|mp3|ogg|ttf|json)$/.test(u)||/data\.json/.test(u)) global.reqs=global.reqs||[]; 
      (global.reqs=global.reqs||[]).push(u);
    }
    else if(m.method==='Network.loadingFailed'){ console.log('FAIL', m.params.errorText, (global.reqs||[]).slice(-1)[0]); }
  });
  const send=(me,pa={},sid)=>new Promise((res,rej)=>{const mid=++id;pending.set(mid,{res,rej});ws.send(JSON.stringify({id:mid,method:me,params:pa,sessionId:sid}));});
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const S=(m,p)=>send(m,p,sessionId);
  await S('Page.enable'); await S('Network.enable'); await S('Runtime.enable');
  await S('Page.navigate',{url:'http://127.0.0.1:8099/index.html'});
  await sleep(60000);
  const shot=await S('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync('/workspace/work/tmp/boot60.png',Buffer.from(shot.data,'base64'));
  const r=await S('Runtime.evaluate',{expression:`(function(){try{var rt=window.xfruntime;return JSON.stringify({L:rt&&rt.running_layout&&rt.running_layout.name,p:rt&&Math.round(rt.progress||0),splash:rt&&rt.isSplashing,fn:typeof window.c2_callFunction});}catch(e){return 'ERR'}})()`,returnByValue:true});
  console.log('state', r.result && r.result.value);
  const files=(global.reqs||[]).filter(u=>!/assets\/images\//.test(u));
  console.log('nonimage reqs', JSON.stringify(files.slice(-15)));
  proc.kill(); process.exit(0);
})().catch(e=>{console.log('FATAL',e&&e.message);proc.kill();process.exit(1);});
