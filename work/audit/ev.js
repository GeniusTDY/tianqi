// 在常驻页面上求值：node ev.js '<expr>'  或  node ev.js -f file.js
const PORT=Number(process.env.CDP_PORT||9300);
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  let expr=process.argv[2]==='-f'?fs.readFileSync(process.argv[3],'utf8'):process.argv[2];
  if(!expr){ console.log('usage: node ev.js <expr> | -f <file>'); process.exit(2); }
  let list=null;
  for(let i=0;i<20;i++){ try{ list=await (await fetch('http://127.0.0.1:'+PORT+'/json/list')).json(); break;}catch(e){ await sleep(300);} }
  const page=(list||[]).find(t=>t.type==='page' && /127\.0\.0\.1:8080/.test(t.url||''));
  if(!page){ console.log('NO_PAGE'); process.exit(3); }
  const ws=new WebSocket(page.webSocketDebuggerUrl); let id=0; const pending=new Map();
  const send=(m,p={})=>new Promise((res,rej)=>{const i=++id;pending.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p}));});
  await new Promise(r=>{ws.addEventListener('open',r);ws.addEventListener('error',r);});
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}});
  await send('Runtime.enable');
  const r=await Promise.race([
    send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true}).catch(err=>({error:err.message})),
    sleep(20000).then(()=>({timeout:true}))
  ]);
  if(r.timeout) console.log('T-OUT');
  else if(r.error) console.log('CDPERR '+r.error);
  else if(r.exceptionDetails) console.log('EXC '+((r.exceptionDetails.exception&&r.exceptionDetails.exception.description)||r.exceptionDetails.text));
  else console.log(typeof r.result.value==='string'?r.result.value:JSON.stringify(r.result.value));
  process.exit(0);
})().catch(e=>{console.log('FAIL '+e.message);process.exit(1);});
