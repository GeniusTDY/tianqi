// 截图：node shot.js /path/out.png
const fs=require('fs');
const PORT=Number(process.env.CDP_PORT||9300);
const out=process.argv[2]||'/workspace/work/audit/shot.png';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const list=await (await fetch('http://127.0.0.1:'+PORT+'/json/list')).json();
  const page=list.find(t=>t.type==='page' && /127\.0\.0\.1:8080/.test(t.url||''));
  if(!page){ console.log('NO_PAGE'); process.exit(3); }
  const ws=new WebSocket(page.webSocketDebuggerUrl); let id=0; const pending=new Map();
  const send=(m,p={})=>new Promise((res,rej)=>{const i=++id;pending.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p}));});
  await new Promise(r=>{ws.addEventListener('open',r);ws.addEventListener('error',r);});
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}});
  await send('Page.enable');
  const r=await Promise.race([send('Page.captureScreenshot',{format:'png'}), sleep(20000).then(()=>({timeout:true}))]);
  if(r.timeout){ console.log('SHOT_T-OUT'); process.exit(4); }
  fs.writeFileSync(out, Buffer.from(r.data,'base64'));
  console.log('saved '+out+' '+fs.statSync(out).size+'B');
  process.exit(0);
})().catch(e=>{console.log('FAIL '+e.message);process.exit(1);});
