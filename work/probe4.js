const { spawn } = require('child_process');
const fs = require('fs');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = process.argv[2] || 'http://127.0.0.1:8099/index.html';
const WAIT = parseInt(process.argv[3] || '90000', 10);
const TAG = process.argv[4] || 't1shot';
const proc = spawn(CHROME, ['--headless=new','--remote-debugging-port=9224','--no-sandbox','--disable-dev-shm-usage','--window-size=1400,900','--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader','--autoplay-policy=no-user-gesture-required','--user-data-dir=/tmp/chromeprof4'], { stdio: ['ignore','pipe','pipe'] });
proc.stderr.on('data', () => {});
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let wsUrl;
  for (let i=0;i<40;i++){ try{ const r=await fetch('http://127.0.0.1:9224/json/version'); wsUrl=(await r.json()).webSocketDebuggerUrl; break;}catch(e){await sleep(300);} }
  if(!wsUrl) throw new Error('chrome not ready');
  const ws = new WebSocket(wsUrl); let id=0; const pending=new Map();
  const send=(m,p={},s)=>new Promise((res,rej)=>{const i=++id;pending.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p,sessionId:s}));});
  await new Promise(r=>ws.addEventListener('open',r));
  ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data);
    if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}
    else if(m.method==='Page.javascriptDialogOpening'){console.log('DIALOG:',JSON.stringify(m.params.message).slice(0,200));send('Page.handleJavaScriptDialog',{accept:true},m.sessionId).catch(()=>{});}
    else if(m.method==='Runtime.exceptionThrown'){const d=m.params.exceptionDetails;console.log('EXC:',((d.exception&&(d.exception.description||d.exception.value))||d.text||'').split('\n').slice(0,3).join(' | '));}
    else if(m.method==='Runtime.consoleAPICalled'){const t=(m.params.args||[]).map(a=>a.value!==undefined?a.value:a.description).join(' ');if(t&&!/^\[/.test(t))console.log('C:',t.slice(0,200));}
  });
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const S=(m,p)=>send(m,p,sessionId);
  await S('Runtime.enable'); await S('Page.enable');
  await S('Page.addScriptToEvaluateOnNewDocument',{source:`window.__alerts=[];window.alert=function(m){window.__alerts.push(String(m));};`});
  await S('Page.navigate',{url:URL});
  const t0=Date.now();
  let done=false;
  const probe=`(function(){try{var rt=window.xfruntime;if(!rt||!rt.types_by_index||rt.types_by_index.length<2485)return JSON.stringify({state:'waiting'});var t=rt.types_by_index[2482];var out={state:'ready',layout:rt.running_layout&&rt.running_layout.name,loading:rt.isXfLoading,progress:Math.round(rt.progress||0),alerts:(window.__alerts||[]).slice(-3)};out.frames=(t.all_frames||[]).map(function(f){return [f.texture_file,!!f.texture_img,f.xf_src||'']});out.anims=(t.animations||[]).map(function(a){return a.name+':'+(a.frames?a.frames.length:0)});var cache=window.xfHost&&window.xfHost.cache?window.xfHost.cache():{};out.cacheHit=Object.keys(cache).filter(function(k){return k.indexOf('2396376796')>=0||k.indexOf('4123579858')>=0||k.indexOf('1709637709')>=0});out.hasLayout=!!rt.running_layout;return JSON.stringify(out);}catch(e){return 'ERR '+e.message}})()`;
  while(Date.now()-t0<WAIT){
    await sleep(3000);
    let r; try{ r=await S('Runtime.evaluate',{expression:probe,returnByValue:true}); }catch(e){ continue; }
    const v=r.result&&r.result.value;
    if(!v) continue;
    let j; try{ j=JSON.parse(v); }catch(e){ console.log('RAW',v.slice(0,300)); continue; }
    if(j.state==='ready' && !done){
      console.log('READY', JSON.stringify(j,null,1).slice(0,2000));
      done=true;
      break;
    }
  }
  // create test instances on current layout
  const mk=`(function(){try{var rt=window.xfruntime;var L=rt.running_layout;if(!L)return 'no layout';var layer=null;for(var i=0;i<L.layers.length;i++){if(L.layers[i].name==='功能界面放置')layer=L.layers[i];}if(!layer)layer=L.layers[0];var ids=[2478,2482,2483,2484,2401,2394];var res=[];ids.forEach(function(id){var t=rt.types_by_index[id];var inst=rt.createInstance(t,layer);if(!inst){res.push(id+':null');return;}inst.x=300+res.length*120;inst.y=300;res.push(id+':ok w='+inst.width+' map='+(inst.buttonImgMap?Object.keys(inst.buttonImgMap).map(function(k){return k+'='+!!inst.buttonImgMap[k]}).join(','):'none')+' text='+JSON.stringify(inst.text)+' dis='+inst.disabled);});return res.join(' | ');}catch(e){return 'ERR '+e.message+'\\n'+e.stack}})()`;
  let r2=await S('Runtime.evaluate',{expression:mk,returnByValue:true});
  console.log('MK:', r2.result&&r2.result.value);
  await sleep(1500);
  const shot=await S('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync('/workspace/work/'+TAG+'.png', Buffer.from(shot.data,'base64'));
  proc.kill(); process.exit(0);
})().catch(e=>{console.error(e);proc.kill();process.exit(1);});
