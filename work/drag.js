const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const [,,x1,y1,x2,y2,steps]=process.argv;
 const list=await (await fetch('http://127.0.0.1:9224/json/list')).json();
 const t=list.find(x=>x.type==='page' && x.url.includes('index.html'))||list.find(x=>x.type==='page');
 const ws=new WebSocket(t.webSocketDebuggerUrl); let id=0; const pend=new Map();
 ws.onmessage=ev=>{const m=JSON.parse(ev.data); if(m.id&&pend.has(m.id)){pend.get(m.id)(m.result);pend.delete(m.id);}};
 await new Promise(r=>ws.addEventListener('open',r));
 const send=(method,params={})=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params}));});
 const ax=+x1, ay=+y1, bx=+x2, by=+y2, n=+(steps||8);
 await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:ax,y:ay});
 await send('Input.dispatchMouseEvent',{type:'mousePressed',x:ax,y:ay,button:'left',buttons:1,clickCount:1});
 for(let i=1;i<=n;i++){
   const x=Math.round(ax+(bx-ax)*i/n), y=Math.round(ay+(by-ay)*i/n);
   await send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y,button:'left',buttons:1});
   await sleep(120);
   if(process.env.SNAP && i===Math.ceil(n/2)){
     const r=await send('Runtime.evaluate',{expression:"JSON.stringify({uid:window.xfruntime.varsByName['装备悬停UID'].data,keep:window.xfruntime.varsByName['装备提示保持'].data,bg:[Math.round((window.xfruntime.types_by_index.find(x=>x.name==='装备详细信息').instances[0])||{x:-999}).x,Math.round((window.xfruntime.types_by_index.find(x=>x.name==='装备详细信息').instances[0])||{y:-999}).y)]})",returnByValue:true});
     console.log('MID', r.result && r.result.value);
   }
 }
 await sleep(250);
 await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:bx,y:by,button:'left',buttons:0,clickCount:1});
 console.log('dragged'); ws.close();
})();
