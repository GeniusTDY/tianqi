const { spawn } = require('child_process');
const fs = require('fs');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('python3', ['-m', 'http.server', '8100'], { cwd: '/workspace/work/tmp/web', stdio: 'ignore' });
const proc = spawn(CHROME, ['--headless=new','--remote-debugging-port=9230','--no-sandbox','--disable-dev-shm-usage',
  '--window-size=1200,700','--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader',
  '--user-data-dir=/tmp/chromeprof5'], { stdio: ['ignore','ignore','ignore'] });
(async () => {
  let url;
  for (let i=0;i<80;i++){ try{ const r=await fetch('http://127.0.0.1:9230/json/version'); url=(await r.json()).webSocketDebuggerUrl; break;}catch(e){await sleep(300);} }
  const ws = new WebSocket(url);
  let id=0; const pending=new Map();
  await new Promise(r=>ws.addEventListener('open',r));
  ws.addEventListener('message',(ev)=>{
    const m=JSON.parse(ev.data);
    if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}
  });
  const send=(me,pa={},sid)=>new Promise((res,rej)=>{const mid=++id;pending.set(mid,{res,rej});ws.send(JSON.stringify({id:mid,method:me,params:pa,sessionId:sid}));});
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const S=(m,p)=>send(m,p,sessionId);
  await S('Runtime.enable'); await S('Page.enable');
  await S('Page.navigate',{url:'http://127.0.0.1:8100/index.html'});
  await sleep(28000);
  const ev=async(e)=>{const r=await S('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)return 'EXC:'+JSON.stringify(r.exceptionDetails).slice(0,300);return r.result&&r.result.value;};
  console.log('boot', await ev(`typeof window.cr_getC2Runtime + '|' + (window.xfruntime?'xfruntime':'')`));
  const code = `(function(){
    var rt = window.xfruntime || (window.cr_getC2Runtime?window.cr_getC2Runtime():null);
    if(!rt) return 'no-runtime';
    var ty=null;
    for(var i=0;i<rt.types_by_index.length;i++){var t=rt.types_by_index[i]; if(t&&t.name==='已领取标识'){ty=t;break;}}
    if(!ty) return 'no-type';
    var f=ty.animations[0].frames[0];
    var out={frameW:f.width,frameH:f.height,imgW:(f.image&&f.image.width)||0,imgH:(f.image&&f.image.height)||0};
    var lay=rt.running_layout.getLayerByName('功能界面放置');
    var inst=rt.createInstance(ty, lay, 1040,135);
    out.instW=inst.width; out.instH=inst.height;
    try{inst.destroy();}catch(e){}
    return JSON.stringify(out);
  })()`;
  console.log('tag', await ev(code));
  const icons = `(function(){
    var rt = window.xfruntime || (window.cr_getC2Runtime?window.cr_getC2Runtime():null);
    var names=['副本背包按钮','副本仓库按钮','副本治疗按钮'];
    var res={};
    for(var n=0;n<names.length;n++){
      for(var i=0;i<rt.types_by_index.length;i++){var t=rt.types_by_index[i]; if(t&&t.name===names[n]){
        var f=t.animations[0].frames[0];
        res[names[n]]={fw:f.width,fh:f.height,iw:(f.image&&f.image.width)||0,ih:(f.image&&f.image.height)||0};
      }}
    }
    return JSON.stringify(res);
  })()`;
  console.log('icons', await ev(icons));
  const shot=await S('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync('/workspace/work/tmp/probe5.png',Buffer.from(shot.data,'base64'));
  proc.kill(); srv.kill(); process.exit(0);
})().catch(e=>{console.error(e);proc.kill();srv.kill();process.exit(1);});
