const { spawn } = require('child_process');
const fs = require('fs');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = process.argv[2] || 'http://127.0.0.1:8099/index.html';
const proc = spawn(CHROME, ['--headless=new','--remote-debugging-port=9226','--no-sandbox','--disable-dev-shm-usage','--window-size=1600,900','--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader','--user-data-dir=/tmp/chromeprof6'], { stdio: ['ignore','pipe','pipe'] });
proc.stderr.on('data', () => {});
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let wsUrl;
  for (let i=0;i<60;i++){ try{ const r=await fetch('http://127.0.0.1:9226/json/version'); wsUrl=(await r.json()).webSocketDebuggerUrl; break;}catch(e){await sleep(300);} }
  const ws = new WebSocket(wsUrl); let id=0; const pending=new Map();
  const send=(m,p={},s)=>new Promise((res,rej)=>{const i=++id;pending.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p,sessionId:s}));});
  await new Promise(r=>ws.addEventListener('open',r));
  ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data);
    if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}
    else if(m.method==='Runtime.exceptionThrown'){const d=m.params.exceptionDetails;console.log('EXC:',((d.exception&&(d.exception.description||d.exception.value))||d.text||'').split('\n')[0]);}
    else if(m.method==='Runtime.consoleAPICalled'){const t=(m.params.args||[]).map(a=>a.value!==undefined?a.value:a.description).join(' ');if(t&&!/^\[/.test(t))console.log('C:',t.slice(0,150));}
  });
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const S=(m,p)=>send(m,p,sessionId);
  await S('Runtime.enable'); await S('Page.enable');
  await S('Page.addScriptToEvaluateOnNewDocument',{source:`window.alert=function(){};`});
  await S('Page.navigate',{url:URL});
  const t0=Date.now();
  const state=`(function(){try{var rt=window.xfruntime;if(!rt)return '{"state":"nort"}';return JSON.stringify({state:'ok',prog:rt.progress,loading:rt.isXfLoading,layout:rt.running_layout&&rt.running_layout.name,types:rt.types_by_index&&rt.types_by_index.length});}catch(e){return 'ERR '+e.message}})()`;
  while(Date.now()-t0<300000){
    await sleep(4000);
    let r; try{ r=await S('Runtime.evaluate',{expression:state,returnByValue:true}); }catch(e){ continue; }
    const v=r.result&&r.result.value; console.log('S', v);
    try{ const j=JSON.parse(v); if(j.state==='ok'&&j.types>=2485&&j.layout&&j.loading===false){ break; } }catch(e){}
  }
  const r1=await S('Runtime.evaluate',{expression:`(function(){try{var rt=window.xfruntime;var names=rt.layouts.map(function(l){return l.name});var ok=rt.goToLayout('我的家园');return JSON.stringify({names:names,ok:!!ok,now:rt.running_layout&&rt.running_layout.name});}catch(e){return 'ERR '+e.message+' '+e.stack}})()`,returnByValue:true});
  console.log('GOTO:', r1.result&&r1.result.value);
  await sleep(4000);
  let shot=await S('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync('/workspace/work/home.png', Buffer.from(shot.data,'base64'));
  const mk=`(function(){try{var rt=window.xfruntime;var L=rt.running_layout;if(!L)return 'no layout';var layer=null;for(var i=0;i<L.layers.length;i++){if(L.layers[i].name==='功能界面放置')layer=L.layers[i];}if(!layer)layer=L.layers[L.layers.length-1];var res=[];
  var ids=[2394,2478,2482,2483,2504,2401];
  ids.forEach(function(id,k){try{var t=rt.types_by_index[id];var inst=rt.createInstance(t,layer);if(!inst){res.push(id+':null');return;}inst.x=180+ (k%3)*300; inst.y=120+Math.floor(k/3)*260; inst.visible=true;inst.set_visible&&inst.set_visible(true);
   res.push(id+':w='+inst.width+'x'+inst.height+' tex='+!!(t.all_frames[0]&&t.all_frames[0].texture_img)+' map='+(inst.buttonImgMap?Object.keys(inst.buttonImgMap).map(function(k2){return k2+':'+(!!inst.buttonImgMap[k2])}).join('|'):'none')+' text='+JSON.stringify(inst.text)+' dis='+inst.disabled);}catch(e){res.push(id+':ERR '+e.message);}});
  rt.redraw=true;return res.join('\\n');}catch(e){return 'ERR '+e.message}})()`;
  const r2=await S('Runtime.evaluate',{expression:mk,returnByValue:true});
  console.log('MK:\n'+(r2.result&&r2.result.value));
  await sleep(2500);
  shot=await S('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync('/workspace/work/mkbuttons.png', Buffer.from(shot.data,'base64'));
  proc.kill(); process.exit(0);
})().catch(e=>{console.error(e);proc.kill();process.exit(1);});
