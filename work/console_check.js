const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const list=await (await fetch('http://127.0.0.1:9224/json/list')).json();
 const t=list.find(x=>x.type==='page' && x.url.includes('index.html'))||list.find(x=>x.type==='page');
 const ws=new WebSocket(t.webSocketDebuggerUrl); let id=0;
 const send=(method,params={})=>new Promise(r=>{const i=++id; ws.send(JSON.stringify({id:i,method,params})); setTimeout(()=>r(),50);});
 ws.onmessage=ev=>{const m=JSON.parse(ev.data); if(m.method==='Runtime.exceptionThrown') console.log('EXC', JSON.stringify(m.params.exceptionDetails).slice(0,300)); if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error') console.log('ERR', m.params.args.map(a=>a.value||a.description).join(' ').slice(0,300));};
 await new Promise(r=>ws.addEventListener('open',r));
 await send('Runtime.enable');
 await sleep(2500);
 console.log('checked'); ws.close();
})();
