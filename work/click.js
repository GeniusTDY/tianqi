const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const [,,kind,a,b]=process.argv;
 const list=await (await fetch('http://127.0.0.1:9224/json/list')).json();
 const t=list.find(x=>x.type==='page' && x.url.includes('index.html'))||list.find(x=>x.type==='page');
 const ws=new WebSocket(t.webSocketDebuggerUrl); let id=0; const pend=new Map();
 ws.onmessage=ev=>{const m=JSON.parse(ev.data); if(m.id&&pend.has(m.id)){pend.get(m.id)(m.result);pend.delete(m.id);}};
 await new Promise(r=>ws.addEventListener('open',r));
 const send=(method,params={})=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params}));});
 if(kind==='click'){
  const x=+a,y=+b;
  await send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});
  await send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1});
  await sleep(60);
  await send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',buttons:0,clickCount:1});
 } else if(kind==='type'){
  await send('Input.insertText',{text:a});
 } else if(kind==='key'){
  const key=a, code=b||a;
  await send('Input.dispatchKeyEvent',{type:'keyDown',key,code});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key,code});
 }
 console.log('done',kind,a,b); ws.close();
})();
