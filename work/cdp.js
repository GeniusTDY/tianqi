const fs=require('fs'); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const TID=process.env.TID||'7465EDF5A9E954D1975969884F0B21CB';
async function connect(){
 const list=await (await fetch('http://127.0.0.1:9224/json/list')).json();
 const tg=list.find(t=>t.id===TID)||list.find(t=>t.url.includes('8098'));
 const ws=new WebSocket(tg.webSocketDebuggerUrl); let id=0; const pending=new Map();
 const send=(m,p={})=>new Promise((res,rej)=>{const i=++id;pending.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p}));});
 await new Promise(r=>ws.addEventListener('open',r));
 ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);return;}
  if(m.method==='Page.javascriptDialogOpening'){send('Page.handleJavaScriptDialog',{accept:true}).catch(()=>{});}
 });
 await send('Runtime.enable'); await send('Page.enable');
 return {send, close:()=>ws.close()};
}
module.exports={connect,sleep};
if(require.main===module){(async()=>{
 const {send,close}=await connect();
 const expr=process.argv[2]; const shot=process.argv[3];
 const r=await send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});
 console.log(JSON.stringify(r.result&&r.result.value!==undefined?r.result.value:r,null,2));
 if(shot){const sh=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(shot,Buffer.from(sh.data,'base64'));console.log('SHOT',shot);}
 close();process.exit(0);
})().catch(e=>{console.error('CDPERR',e);process.exit(1)});}
