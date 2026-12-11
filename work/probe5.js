const { spawn } = require('child_process');
const fs = require('fs');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = process.argv[2] || 'http://127.0.0.1:8099/index.html';
const WAIT = parseInt(process.argv[3] || '240000', 10);
const TAG = process.argv[4] || 't2shot';
const proc = spawn(CHROME, ['--headless=new','--remote-debugging-port=9225','--no-sandbox','--disable-dev-shm-usage','--window-size=1400,900','--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader','--autoplay-policy=no-user-gesture-required','--user-data-dir=/tmp/chromeprof5'], { stdio: ['ignore','pipe','pipe'] });
proc.stderr.on('data', () => {});
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let wsUrl;
  for (let i=0;i<60;i++){ try{ const r=await fetch('http://127.0.0.1:9225/json/version'); wsUrl=(await r.json()).webSocketDebuggerUrl; break;}catch(e){await sleep(300);} }
  if(!wsUrl) throw new Error('chrome not ready');
  const ws = new WebSocket(wsUrl); let id=0; const pending=new Map();
  const send=(m,p={},s)=>new Promise((res,rej)=>{const i=++id;pending.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p,sessionId:s}));});
  await new Promise(r=>ws.addEventListener('open',r));
  ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data);
    if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}
    else if(m.method==='Page.javascriptDialogOpening'){console.log('DIALOG:',JSON.stringify(m.params.message).slice(0,160));send('Page.handleJavaScriptDialog',{accept:true},m.sessionId).catch(()=>{});}
    else if(m.method==='Network.responseReceived'&&m.params.response.status>=400&&/assets\/images/.test(m.params.response.url)){bad.add(m.params.response.url.replace('http://127.0.0.1:8099/',''));}
    else if(m.method==='Runtime.exceptionThrown'){const d=m.params.exceptionDetails;console.log('EXC:',((d.exception&&(d.exception.description||d.exception.value))||d.text||'').split('\n').slice(0,2).join(' | '));}
    else if(m.method==='Runtime.consoleAPICalled'){const t=(m.params.args||[]).map(a=>a.value!==undefined?a.value:a.description).join(' ');if(t&&!/^\[/.test(t))console.log('C:',t.slice(0,160));}
  });
  const bad=new Set();
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const S=(m,p)=>send(m,p,sessionId);
  await S('Runtime.enable'); await S('Page.enable'); await S('Network.enable');
  await S('Page.addScriptToEvaluateOnNewDocument',{source:`window.__alerts=[];window.alert=function(m){window.__alerts.push(String(m));};`});
  await S('Page.navigate',{url:URL});
  const t0=Date.now();
  const state=`(function(){try{var rt=window.xfruntime;if(!rt)return '{"state":"nort"}';return JSON.stringify({state:'ok',prog:rt.progress,loading:rt.isXfLoading,layout:rt.running_layout&&rt.running_layout.name,types:rt.types_by_index&&rt.types_by_index.length,alerts:(window.__alerts||[]).slice(-2)});}catch(e){return 'ERR '+e.message}})()`;
  let finalState=null;
  while(Date.now()-t0<WAIT){
    await sleep(4000);
    let r; try{ r=await S('Runtime.evaluate',{expression:state,returnByValue:true}); }catch(e){ continue; }
    const v=r.result&&r.result.value;
    console.log('S', v);
    try{ const j=JSON.parse(v); if(j.state==='ok'&&j.types>=2485&&j.loading===false){ finalState=j; break; } }catch(e){}
  }
  const dump=`(function(){var rt=window.xfruntime;var out={};[2482,2483,2478,2504].forEach(function(id){var t=rt.types_by_index[id];out[id]={frames:(t.all_frames||[]).map(function(f){return [f.texture_file,!!f.texture_img]}),loaded:!!t.has_loaded_textures};});var c=window.xfHost.cache();out.cache=Object.keys(c).filter(function(k){return /2396376796|4123579858|1709637709|1834191827/.test(k)});out.cacheCount=Object.keys(c).length;out.layout=rt.running_layout&&rt.running_layout.name;out.loading=rt.isXfLoading;out.prog=rt.progress;return JSON.stringify(out);})()`;
  const badList=Array.from(bad);fs.writeFileSync('/tmp/badurls.json',JSON.stringify(badList));console.log('BADCOUNT',badList.length);console.log('BAD',badList.slice(0,10));
  const r3=await S('Runtime.evaluate',{expression:dump,returnByValue:true});
  console.log('DUMP:', r3.result&&r3.result.value);
  const mk=`(function(){var rt=window.xfruntime;var L=rt.running_layout;if(!L)return 'no layout';var layer=null;for(var i=0;i<L.layers.length;i++){if(L.layers[i].name==='功能界面放置')layer=L.layers[i];}if(!layer)layer=L.layers[L.layers.length-1];var res=[];[2478,2482,2483,2401].forEach(function(id,k){var t=rt.types_by_index[id];var inst=rt.createInstance(t,layer);if(!inst){res.push(id+':null');return;}inst.x=200+k*180;inst.y=200;inst.visible=true;res.push(id+':w='+inst.width+' x'+inst.height+' map='+(inst.buttonImgMap?Object.keys(inst.buttonImgMap).map(function(k2){return k2+'='+(!!inst.buttonImgMap[k2])}).join(','):'none')+' text='+JSON.stringify(inst.text)+' dis='+inst.disabled);});rt.redraw=true;return res.join(' | ');})()`;
  const r4=await S('Runtime.evaluate',{expression:mk,returnByValue:true});
  console.log('MK:', r4.result&&r4.result.value);
  await sleep(2000);
  const shot=await S('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync('/workspace/work/'+TAG+'.png', Buffer.from(shot.data,'base64'));
  proc.kill(); process.exit(0);
})().catch(e=>{console.error(e);proc.kill();process.exit(1);});
