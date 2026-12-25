const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const [,,a,b]=process.argv;
 const list=await (await fetch('http://127.0.0.1:9224/json/list')).json();
 const t=list.find(x=>x.type==='page' && x.url.includes('index.html'))||list.find(x=>x.type==='page');
 const ws=new WebSocket(t.webSocketDebuggerUrl); let id=0; const pend=new Map();
 ws.onmessage=ev=>{const m=JSON.parse(ev.data); if(m.id&&pend.has(m.id)){pend.get(m.id)(m.result);pend.delete(m.id);}};
 await new Promise(r=>ws.addEventListener('open',r));
 const send=(method,params={})=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params}));});
 await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:+a,y:+b});
 console.log('moved',a,b); ws.close();
})();
