const { spawn } = require('child_process');
const fs = require('fs');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = process.argv[2] || 'http://127.0.0.1:8099/index.html';
const proc = spawn(CHROME, ['--headless=new','--remote-debugging-port=9227','--no-sandbox','--disable-dev-shm-usage','--window-size=1600,900','--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader','--user-data-dir=/tmp/chromeprof7'], { stdio: ['ignore','pipe','pipe'] });
proc.stderr.on('data', () => {});
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let wsUrl;
  for (let i=0;i<60;i++){ try{ const r=await fetch('http://127.0.0.1:9227/json/version'); wsUrl=(await r.json()).webSocketDebuggerUrl; break;}catch(e){await sleep(300);} }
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
    await sleep(5000);
    let r; try{ r=await S('Runtime.evaluate',{expression:state,returnByValue:true}); }catch(e){ continue; }
    const v=r.result&&r.result.value; process.stdout.write('.');
    try{ const j=JSON.parse(v); if(j.state==='ok'&&j.types>=2485&&j.layout&&j.loading===false){ console.log('\nREADY',v); break; } }catch(e){}
  }
  const r1=await S('Runtime.evaluate',{expression:`(function(){var rt=window.xfruntime;var ks=Object.keys(rt.layouts).slice(0,80);var found=ks.filter(function(k){return rt.layouts[k].name==='我的家园'});return JSON.stringify({count:ks.length,sample:ks.slice(0,5).map(function(k){return rt.layouts[k].name}),found:found});})()`,returnByValue:true});
  console.log('LAYOUTS:', r1.result&&r1.result.value);
  const go=`(async function(){var rt=window.xfruntime;var L=null;Object.keys(rt.layouts).forEach(function(k){if(rt.layouts[k].name==='我的家园')L=rt.layouts[k];});if(!L)return 'not found';
    var imgs={};var urls=['assets/images/2396376796.png','assets/images/2444113805.png','assets/images/1377691242.png','assets/images/1834191827.png','assets/images/4123579858.png'];
    await Promise.all(urls.map(function(u){return new Promise(function(res){var im=new Image();im.onload=function(){imgs[u]=im;res()};im.onerror=function(){res()};im.src=u;});}));
    var setT=function(tid){var t=rt.types_by_index[tid];t.all_frames.forEach(function(f){if(imgs[f.texture_file]){f.texture_img=imgs[f.texture_file];}});};
    [2482,2483,2478].forEach(setT);
    rt.goToLayout('我的家园');
    return 'ok '+Object.keys(imgs).length;})()`;
  const r2=await S('Runtime.evaluate',{expression:go,awaitPromise:true,returnByValue:true});
  console.log('GO:', r2.result&&r2.result.value);
  await sleep(4000);
  let shot=await S('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync('/workspace/work/home2.png', Buffer.from(shot.data,'base64'));
  const mk=`(function(){try{var rt=window.xfruntime;var L=rt.running_layout;if(!L)return 'no layout';var layer=L.layers[L.layers.length-1];var res=[];
  var ids=[2482,2483,2504];
  ids.forEach(function(tid,k){var t=rt.types_by_index[tid];var inst=rt.createInstance(t,layer);if(!inst){res.push(tid+':null');return;}inst.x=120+k*150;inst.y=80;inst.visible=true;res.push(tid+' map='+(inst.buttonImgMap?Object.keys(inst.buttonImgMap).map(function(k2){return k2+':'+(!!inst.buttonImgMap[k2])}).join('|'):'none')+' text='+JSON.stringify(inst.text));});
  rt.redraw=true;return res.join(' | ')+' layout='+L.name;}catch(e){return 'ERR '+e.message}})()`;
  const r3=await S('Runtime.evaluate',{expression:mk,returnByValue:true});
  console.log('MK:', r3.result&&r3.result.value);
  await sleep(2500);
  shot=await S('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync('/workspace/work/buttons_tex.png', Buffer.from(shot.data,'base64'));
  proc.kill(); process.exit(0);
})().catch(e=>{console.error(e);proc.kill();process.exit(1);});
