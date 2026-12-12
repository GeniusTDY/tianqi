const { spawn } = require('child_process');
const fs = require('fs');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const args = ['--headless=new','--remote-debugging-port=9226','--no-sandbox','--disable-dev-shm-usage',
  '--window-size=1200,700','--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader',
  '--user-data-dir=/tmp/cp6','--no-first-run'];
const proc = spawn(CHROME, args, { stdio: ['ignore','pipe','pipe'] });
proc.stderr.on('data', () => {});
process.on('unhandledRejection', (e) => console.log('UNHANDLED', e && e.message));
(async () => {
  let url;
  for (let i=0;i<80;i++){ try{ const r=await fetch('http://127.0.0.1:9226/json/version'); url=(await r.json()).webSocketDebuggerUrl; break;}catch(e){await sleep(300);} }
  console.log('ws', !!url);
  const ws = new WebSocket(url);
  let id=0; const pending=new Map();
  await new Promise(r=>ws.addEventListener('open',r));
  console.log('ws open');
  ws.addEventListener('message',(ev)=>{
    const m=JSON.parse(ev.data);
    if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}
  });
  const send=(me,pa={},sid)=>new Promise((res,rej)=>{
    const mid=++id;pending.set(mid,{res,rej});
    ws.send(JSON.stringify({id:mid,method:me,params:pa,sessionId:sid}));
    setTimeout(()=>{ if(pending.has(mid)){pending.delete(mid);res({result:{value:'TIMEOUT'}});} }, 30000);
  });
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const S=(m,p)=>send(m,p,sessionId);
  await S('Page.enable');
  await S('Page.navigate',{url:'http://127.0.0.1:8099/index.html'});
  console.log('navigated');
  await sleep(45000);
  console.log('awake');
  await S('Runtime.enable');
  const ev=async(e)=>{const r=await S('Runtime.evaluate',{expression:e,returnByValue:true});return r.result&&r.result.value;};
  console.log('state', await ev(`(function(){try{var rt=window.xfruntime;return JSON.stringify({L:rt&&rt.running_layout&&rt.running_layout.name,p:rt&&Math.round(rt.progress||0),fn:typeof window.c2_callFunction,t:rt&&rt.types_by_index&&rt.types_by_index.length});}catch(e){return 'ERR '+e.message}})()`));
  console.log('switch', await ev(`(function(){var rt=window.xfruntime;var L=rt.layouts['太阳神殿'];if(!L)return 'no-layout';rt.changelayout=L;return 'switched';})()`));
  await sleep(4000);
  console.log('layers', await ev(`(function(){var rt=window.xfruntime;return JSON.stringify({L:rt.running_layout&&rt.running_layout.name,ly:(rt.running_layout.layers||[]).map(function(l){return l.name}).slice(0,8)});})()`));
  console.log('call', await ev(`(function(){try{window.c2_callFunction('功能界面创建',['王牌风暴挑战界面','君焰狼王']);return 'called';}catch(e){return 'ERR '+e.message}})()`));
  await sleep(2500);
  console.log('tag', await ev(`(function(){var rt=window.xfruntime;var t=rt.types_by_index[2541];var a=(t&&t.instances)||[];return JSON.stringify(a.map(function(i){return {x:i.x,y:i.y,w:i.width,h:i.height,vis:i.visible,layer:i.layer&&i.layer.name};}));})()`));
  console.log('panel', await ev(`(function(){var rt=window.xfruntime;var t=rt.types_by_index[2406];var a=(t&&t.instances)||[];return JSON.stringify(a.map(function(i){return {x:i.x,y:i.y,w:i.width,h:i.height,vis:i.visible,layer:i.layer&&i.layer.name};}));})()`));
  const shot=await S('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync('/workspace/work/tmp/probe_result.png',Buffer.from(shot.data,'base64'));
  console.log('shot ok');
  proc.kill(); process.exit(0);
})().catch(e=>{console.log('FATAL',e&&e.message);proc.kill();process.exit(1);});
