const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const list=await (await fetch('http://127.0.0.1:9224/json/list')).json();
 const t=list.find(x=>x.type==='page' && x.url.includes('index.html'));
 const ws=new WebSocket(t.webSocketDebuggerUrl); let id=0; const c={};
 const send=(method,params={})=>new Promise(r=>{const i=++id; ws.send(JSON.stringify({id:i,method,params})); setTimeout(()=>r(),40);});
 ws.onmessage=ev=>{const m=JSON.parse(ev.data); if(m.method==='Runtime.exceptionThrown'){const d=m.params.exceptionDetails; const k=(d.exception&&d.exception.description||'').split('\n')[0]; c[k]=(c[k]||0)+1;}};
 await new Promise(r=>ws.addEventListener('open',r));
 await send('Runtime.enable');
 await sleep(2500);
 console.log(JSON.stringify(c)); ws.close();
})();
