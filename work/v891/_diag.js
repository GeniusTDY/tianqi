const http = require('http');
const fs = require('fs');
const LOG = '/workspace/work/v891/_diag.log';
function log(...a){ const s=a.map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' '); fs.appendFileSync(LOG, s+'\n'); console.log(s); }
function makeTab(){return new Promise((res,rej)=>{const req=http.request({host:'127.0.0.1',port:9333,path:'/json/new?about:blank',method:'PUT'},r=>{let b='';r.on('data',d=>b+=d);r.on('end',()=>res(JSON.parse(b)));});req.on('error',rej);req.end();});}
(async()=>{
 try{ fs.writeFileSync(LOG,''); }catch(e){}
 const tab=await makeTab();
 const ws=new WebSocket(tab.webSocketDebuggerUrl);
 let id=0; const pending=new Map();
 const send=(method,params={})=>new Promise((resolve)=>{ const i=++id; pending.set(i,resolve); ws.send(JSON.stringify({id:i,method,params})); setTimeout(()=>{ if(pending.has(i)){ pending.delete(i); resolve({__timeout:true}); } }, 15000); });
 ws.onmessage=ev=>{ const m=JSON.parse(ev.data); if(m.id){ const q=pending.get(m.id); if(q){ pending.delete(m.id); q(m); } } else if(m.method==='Page.javascriptDialogOpening'){ send('Page.handleJavaScriptDialog',{accept:true,promptText:''}); } else if(m.method==='Runtime.exceptionThrown'){ log('[EXC]', JSON.stringify(m.params.exceptionDetails).slice(0,300)); } else if(m.method==='Runtime.consoleAPICalled'){ try{ log('[CON]', m.params.type, m.params.args.map(a=>a.value||a.description||'').join(' ').slice(0,200)); }catch(e){} } else if(m.method==='Network.loadingFailed'){ log('[NETFAIL]', JSON.stringify(m.params).slice(0,200)); } };
 await new Promise(r=>ws.onopen=r);
 await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
 const ev = async expr => { const m = await send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true}); if (m.__timeout) return '__TIMEOUT__'; const r = m.result; if (!r) return JSON.stringify(m); if (r.exceptionDetails) return 'ERR '+(r.exceptionDetails.exception&&r.exceptionDetails.exception.description||''); return r.result ? r.result.value : JSON.stringify(r); };
 await send('Page.navigate',{url:'http://127.0.0.1:18100/index.html'});
 await new Promise(r=>setTimeout(r,4000));
 log('EVAL1', await ev(`typeof window.cr_createRuntime+'/'+typeof window.xf+'/'+document.readyState`));
 log('INJECT', await ev(`(() => { try { window.xf = window.xf || {}; window.xf.gameInfo = {projectId:'tianqi001',playerId:'p1'}; const rt = window.cr_createRuntime({exportType:'html5', isMiniGame:false}); window.xfruntime = rt; rt.requestProjectData && rt.requestProjectData(); return 'ok'; } catch(e){ return 'ERR '+e.message; } })()`));
 for (let i=0;i<30;i++){ await new Promise(r=>setTimeout(r,2000)); const st=await ev(`(window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name)||null`); if (st && st!=='null') { log('LOADED',i,st); break; } }
 log('RT', await ev(`(() => { try { const rt=window.xfruntime; const es=rt.eventsheets; return JSON.stringify({esType: Object.prototype.toString.call(es), esKeys: es?Object.keys(es).slice(0,8):null, es0: es&&es[0]?Object.keys(es[0]).slice(0,15):null, layKeys: rt.running_layout?Object.keys(rt.running_layout).slice(0,50):null, laySheet: rt.running_layout&&rt.running_layout.sheet}); } catch(e){ return 'ERR '+e.message; } })()`));
 ws.close(); process.exit(0);
})().catch(e=>{ console.error('FATAL', e); process.exit(1); });
