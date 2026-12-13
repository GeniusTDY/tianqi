const http = require('http');
function get(url){return new Promise((res,rej)=>{http.get(url,r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>res(d));}).on('error',rej);});}
(async()=>{
  const list = JSON.parse(await get('http://127.0.0.1:9223/json/list'));
  const page = list.find(t=>t.type==='page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id=0; const pend={};
  const send=(method,params={})=>new Promise((res,rej)=>{const i=++id;pend[i]={res,rej};ws.send(JSON.stringify({id:i,method,params}));});
  const logs=[];
  ws.onmessage=(e)=>{
    const m=JSON.parse(e.data);
    if(m.id&&pend[m.id]){pend[m.id].res(m.result);delete pend[m.id];}
    else if(m.method==='Runtime.consoleAPICalled'){try{logs.push(m.params.args.map(a=>a.value!==undefined?a.value:a.description).join(' '));}catch(_){}}
    else if(m.method==='Runtime.exceptionThrown'){logs.push('EXC '+JSON.stringify(m.params.exceptionDetails.text));}
  };
  await new Promise(r=>ws.onopen=r);
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate',{url:'http://127.0.0.1:8124/index.html'});
  await new Promise(r=>setTimeout(r,15000));
  const expr = `(function(){
    var rt=window.xfruntime;
    if(!rt) return JSON.stringify({rt:false});
    var out={rt:true, layout: rt.running_layout&&rt.running_layout.name, splash: !!rt.isSplashing, progress: rt.progress};
    out.text=[]; var types=rt.types_by_index||[];
    for(var i=0;i<types.length;i++){
      var t=types[i]; if(!t||['加载提示','加载地点','加载进度','加载界面百分号'].indexOf(t.name)<0) continue;
      var arr=[];
      for(var j=0;j<(t.instances||[]).length;j++){
        var o=t.instances[j];
        arr.push({x:o.x,y:o.y,w:o.width,h:o.height,ml:o.multiline,th:o.layout&&o.layout.textHeight,off:o.offsetDistance,vis:o.visible,layer:o.layer&&o.layer.name});
      }
      out.text.push({name:t.name,inst:arr});
    }
    return JSON.stringify(out);
  })()`;
  const r = await send('Runtime.evaluate',{expression:expr,returnByValue:true});
  console.log('EVAL',r.result&&r.result.value);
  console.log('LOGS', JSON.stringify(logs.slice(-30)));
  const shot = await send('Page.captureScreenshot',{format:'png'});
  require('fs').writeFileSync('/workspace/work/game_boot.png', Buffer.from(shot.data,'base64'));
  ws.close();
})();
