const { spawn } = require('child_process');
const fs = require('fs');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const args = ['--headless=new','--remote-debugging-port=9224','--no-sandbox','--disable-dev-shm-usage',
  '--window-size=1200,700','--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader',
  '--user-data-dir=/tmp/chromeprof3'];
const proc = spawn(CHROME, args, { stdio: ['ignore','pipe','pipe'] });
proc.stderr.on('data', () => {});
(async () => {
  let url;
  for (let i=0;i<60;i++){ try{ const r=await fetch('http://127.0.0.1:9224/json/version'); url=(await r.json()).webSocketDebuggerUrl; break;}catch(e){await sleep(300);} }
  const ws = new WebSocket(url);
  let id=0; const pending=new Map();
  await new Promise(r=>ws.addEventListener('open',r));
  ws.addEventListener('message',(ev)=>{
    const m=JSON.parse(ev.data);
    if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}
    else if(m.method==='Runtime.exceptionThrown'){const d=m.params.exceptionDetails;console.log('!!EXC',((d.exception&&d.exception.description)||d.text||'').slice(0,300));}
    else if(m.method==='Runtime.consoleAPICalled'){console.log('LOG',(m.params.args||[]).map(a=>a.value!==undefined?a.value:a.description).join(' ').slice(0,240));}
    else if(m.method==='Network.loadingFailed'){console.log('NETFAIL',m.params.errorText);}
    else if(m.method==='Network.responseReceived'&&m.params.response.status>=400){console.log('HTTP',m.params.response.status,m.params.response.url.slice(-100));}
  });
  const send=(me,pa={},sid)=>new Promise((res,rej)=>{const mid=++id;pending.set(mid,{res,rej});ws.send(JSON.stringify({id:mid,method:me,params:pa,sessionId:sid}));});
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const S=(m,p)=>send(m,p,sessionId);
  await S('Runtime.enable'); await S('Page.enable'); await S('Network.enable');
  await S('Page.navigate',{url:'http://127.0.0.1:8099/index.html'});
  await sleep(20000);
  const ev=async(e)=>{const r=await S('Runtime.evaluate',{expression:e,returnByValue:true});return r.result&&r.result.value;};
  console.log('title', await ev('document.title'));
  console.log('scripts', await ev(`JSON.stringify(Array.from(document.scripts).map(s=>s.src.split('/').pop()))`));
  console.log('globals', await ev(`JSON.stringify(Object.keys(window).filter(k=>/xf|drama|c2|rt/i.test(k)).slice(0,40))`));
  console.log('body', await ev('document.body.innerHTML.length'));
  console.log('err', await ev(`(window.__err||'')+'|'+(window.drama?'drama-ok':'no-drama')+'|'+(window.xfruntime?'rt-ok':'no-rt')`));
  const shot=await S('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync('/workspace/work/tmp/diag.png',Buffer.from(shot.data,'base64'));
  proc.kill(); process.exit(0);
})().catch(e=>{console.error(e);proc.kill();process.exit(1);});
