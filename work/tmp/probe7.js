const { spawn } = require('child_process');
const fs = require('fs');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('python3', ['-m', 'http.server', '8110'], { cwd: '/workspace/work/tmp/web', stdio: 'ignore' });
const args = ['--headless=new','--remote-debugging-port=9235','--no-sandbox','--disable-dev-shm-usage',
  '--window-size=1200,700','--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader',
  '--user-data-dir=/tmp/chromeprof7'];
const proc = spawn(CHROME, args, { stdio: ['ignore','ignore','ignore'] });
(async () => {
  let url;
  for (let i=0;i<60;i++){ try{ const r=await fetch('http://127.0.0.1:9235/json/version'); url=(await r.json()).webSocketDebuggerUrl; break;}catch(e){await sleep(300);} }
  if(!url){ console.log('no chrome'); proc.kill(); srv.kill(); process.exit(1); }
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
  await S('Page.navigate',{url:'http://127.0.0.1:8110/index.html'});
  await sleep(25000);
  const ev=async(e)=>{const r=await S('Runtime.evaluate',{expression:e,returnByValue:true});if(r.exceptionDetails)return 'EXC '+JSON.stringify(r.exceptionDetails).slice(0,240);return r.result&&r.result.value;};
  console.log('ready', await ev(`(typeof window.cr_getC2Runtime)+'|'+(window.xfruntime?'rt':'')`));
  console.log('tag', await ev(`(function(){
    var rt=window.xfruntime||(window.cr_getC2Runtime?window.cr_getC2Runtime():null);
    if(!rt) return 'no-runtime';
    var ty=null,i,t;
    for(i=0;i<rt.types_by_index.length;i++){t=rt.types_by_index[i];if(t&&t.name==='已领取标识'){ty=t;break;}}
    if(!ty) return 'no-type';
    var f=ty.animations[0].frames[0];
    var o={fw:f.width,fh:f.height,iw:(f.image&&f.image.width)||0,ih:(f.image&&f.image.height)||0};
    var lay=rt.running_layout.getLayerByName('功能界面放置');
    if(!lay) return JSON.stringify(o)+'|no-layer';
    var inst=rt.createInstance(ty,lay,1040,135);
    o.iw2=inst.width; o.ih2=inst.height; o.cw=inst.getCurrentWidth?inst.getCurrentWidth():0;
    try{inst.destroy();}catch(e){}
    return JSON.stringify(o);
  })()`));
  console.log('icons', await ev(`(function(){
    var rt=window.xfruntime||(window.cr_getC2Runtime?window.cr_getC2Runtime():null);
    var names=['副本背包按钮','副本仓库按钮','副本治疗按钮'],res={},i,t;
    for(var n=0;n<names.length;n++){
      for(i=0;i<rt.types_by_index.length;i++){t=rt.types_by_index[i];if(t&&t.name===names[n]){
        var f=t.animations[0].frames[0];
        res[names[n]]={fw:f.width,fh:f.height,iw:(f.image&&f.image.width)||0,ih:(f.image&&f.image.height)||0};
      }}
    }
    return JSON.stringify(res);
  })()`));
  proc.kill(); srv.kill(); process.exit(0);
})().catch(e=>{console.error('FATAL',e&&e.message);proc.kill();srv.kill();process.exit(1);});
