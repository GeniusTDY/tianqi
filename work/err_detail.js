const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const list=await (await fetch('http://127.0.0.1:9224/json/list')).json();
 const t=list.find(x=>x.type==='page' && x.url.includes('index.html'));
 const ws=new WebSocket(t.webSocketDebuggerUrl); let id=0;
 const send=(method,params={})=>new Promise(r=>{const i=++id; ws.send(JSON.stringify({id:i,method,params})); setTimeout(()=>r(),40);});
 ws.onmessage=ev=>{const m=JSON.parse(ev.data); if(m.method==='Runtime.exceptionThrown'){const d=m.params.exceptionDetails; console.log('EXC', (d.exception&&d.exception.description||'').slice(0,600));}};
 await new Promise(r=>ws.addEventListener('open',r));
 await send('Runtime.enable');
 await sleep(2500);
 ws.close();
})();
