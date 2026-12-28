const http = require('http');
const fs = require('fs');
const LOG = '/workspace/work/v891/_diag2.log';
function log(...a){ const s=a.map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' '); fs.appendFileSync(LOG, s+'\n'); console.log(s); }
function makeTab(){return new Promise((res,rej)=>{const req=http.request({host:'127.0.0.1',port:9333,path:'/json/new?about:blank',method:'PUT'},r=>{let b='';r.on('data',d=>b+=d);r.on('end',()=>res(JSON.parse(b)));});req.on('error',rej);req.end();});}
(async()=>{
 try{ fs.writeFileSync(LOG,''); }catch(e){}
 const tab=await makeTab();
 const ws=new WebSocket(tab.webSocketDebuggerUrl);
 let id=0; const pending=new Map();
 const send=(method,params={})=>new Promise((resolve)=>{ const i=++id; pending.set(i,resolve); ws.send(JSON.stringify({id:i,method,params})); setTimeout(()=>{ if(pending.has(i)){ pending.delete(i); resolve({__timeout:true}); } }, 20000); });
 ws.onmessage=ev=>{ const m=JSON.parse(ev.data); if(m.id){ const q=pending.get(m.id); if(q){ pending.delete(m.id); q(m); } } else if(m.method==='Page.javascriptDialogOpening'){ send('Page.handleJavaScriptDialog',{accept:true,promptText:''}); } };
 await new Promise(r=>ws.onopen=r);
 await send('Page.enable'); await send('Runtime.enable');
 const ev = async expr => { const m = await send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true}); if (m.__timeout) return '__TIMEOUT__'; const r = m.result; if (!r) return JSON.stringify(m); if (r.exceptionDetails) return 'ERR '+(r.exceptionDetails.exception&&r.exceptionDetails.exception.description||''); return r.result ? r.result.value : JSON.stringify(r); };
 await send('Page.navigate',{url:'http://127.0.0.1:18100/index.html'});
 await new Promise(r=>setTimeout(r,4000));
 await ev(`(() => { window.xf = window.xf || {}; window.xf.gameInfo = {projectId:'tianqi001',playerId:'p1'}; const rt = window.cr_createRuntime({exportType:'html5', isMiniGame:false}); window.xfruntime = rt; rt.requestProjectData(); return 'ok'; })()`);
 for (let i=0;i<40;i++){ await new Promise(r=>setTimeout(r,2000)); const st=await ev(`(window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name)||null`); if (st && st!=='null') { log('LOADED',i,st); break; } }
 log('ES', await ev(`(() => { const rt=window.xfruntime; const es=rt.eventsheets; const o={}; for (const k of Object.keys(es)) { if (/获得|战斗结算|战斗系统|数据保存|亚比仓库/.test(k)) { const s=es[k]; o[k]={keys:Object.keys(s).slice(0,20), includes: s.includes? Object.keys(s.includes).slice(0,10):null, parent: s.parent?1:0}; } } return JSON.stringify(o); })()`));
 log('LAY48', await ev(`(() => { const rt=window.xfruntime; rt.changelayout=rt.layouts_by_index[48]; return 'set'; })()`));
 await new Promise(r=>setTimeout(r,5000));
 log('AFTER', await ev(`(() => { const rt=window.xfruntime; const L=rt.running_layout; const s=L&&L.event_sheet; return JSON.stringify({name:L&&L.name, sheetname:L&&L.sheetname, esKeys: s?Object.keys(s).slice(0,20):null, inc: s&&s.includes?Object.keys(s.includes):null, parent: s&&s.parent?1:0}); })()`));
 ws.close(); process.exit(0);
})().catch(e=>{ console.error('FATAL', e); process.exit(1); });
