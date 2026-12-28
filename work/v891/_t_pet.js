const http = require('http');
const fs = require('fs');
const LOG = '/workspace/work/v891/_t_pet.log';
function log(...a){ const s=a.map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' '); fs.appendFileSync(LOG, s+'\n'); console.log(s); }
function makeTab(){return new Promise((res,rej)=>{const req=http.request({host:'127.0.0.1',port:9333,path:'/json/new?about:blank',method:'PUT'},r=>{let b='';r.on('data',d=>b+=d);r.on('end',()=>res(JSON.parse(b)));});req.on('error',rej);req.end();});}
(async()=>{
 try{ fs.writeFileSync(LOG,''); }catch(e){}
 const tab=await makeTab();
 const ws=new WebSocket(tab.webSocketDebuggerUrl);
 let id=0; const pending=new Map();
 const send=(method,params={})=>new Promise((resolve)=>{ const i=++id; pending.set(i,resolve); ws.send(JSON.stringify({id:i,method,params})); setTimeout(()=>{ if(pending.has(i)){ pending.delete(i); resolve({__timeout:true}); } }, 25000); });
 ws.onmessage=ev=>{ const m=JSON.parse(ev.data); if(m.id){ const q=pending.get(m.id); if(q){ pending.delete(m.id); q(m); } } else if(m.method==='Page.javascriptDialogOpening'){ send('Page.handleJavaScriptDialog',{accept:true,promptText:''}); } else if(m.method==='Runtime.exceptionThrown'){ try{ log('[exc]', JSON.stringify(m.params.exceptionDetails).slice(0,260)); }catch(e){} } else if(m.method==='Runtime.consoleAPICalled'){ try{ log('[con]', m.params.type, m.params.args.map(a=>a.value||a.description||'').join(' ').slice(0,200)); }catch(e){} } };
 await new Promise(r=>ws.onopen=r);
 await send('Page.enable'); await send('Runtime.enable');
 const ev = async expr => { const m = await send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true}); if (m.__timeout) return '__TIMEOUT__'; const r = m.result; if (!r) return JSON.stringify(m); if (r.exceptionDetails) return 'ERR '+(r.exceptionDetails.exception&&r.exceptionDetails.exception.description||''); return r.result ? r.result.value : JSON.stringify(r); };
 await send('Page.navigate',{url:'http://127.0.0.1:18100/index.html'});
 let ready=false;
 for (let i=0;i<30;i++){ await new Promise(r=>setTimeout(r,1000)); const has=await ev(`typeof window.cr_createRuntime`); if (has==='function'){ ready=true; log('RUNTIME_READY',i); break; } if (i%5===0) log('WAIT_READY',i,has); }
 log('INJECT', await ev(`(() => { try { window.xf = window.xf || {}; window.xf.gameInfo = {projectId:'tianqi001',playerId:'p1'}; const rt = window.cr_createRuntime({exportType:'html5', isMiniGame:false}); window.xfruntime = rt; rt.requestProjectData && rt.requestProjectData(); return 'ok'; } catch(e){ return 'ERR '+e.message; } })()`));
 for (let i=0;i<60;i++){ await new Promise(r=>setTimeout(r,2000)); const st = await ev(`(window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name)||null`); if (i%5===0) log('POLL',i,st); if (st && st!=='null' && !String(st).startsWith('ERR') && st!=='__TIMEOUT__') { log('LOADED',i,st); break; } }
 log('KEYS', await ev(`(() => { const rt=window.xfruntime; return JSON.stringify(Object.keys(rt).filter(k=>/func|sheet/i.test(k))); })()`));
 log('LAYOUTS', await ev(`(() => { const rt=window.xfruntime; return JSON.stringify((rt.layouts_by_index||[]).map((l,i)=>l&&l.name?i+':'+l.name:null).filter(x=>x&&/仓库|背包/.test(x))); })()`));
 log('GO', await ev(`(() => { const rt=window.xfruntime; rt.changelayout=rt.layouts_by_index[48]; return 'ok'; })()`));
 await new Promise(r=>setTimeout(r,4000));
 log('SHEETS', await ev(`(() => { const rt=window.xfruntime; const es=rt.eventsheets||{}; const s=es['战斗系统<builtin>']; const di=s&&s.deep_includes; return JSON.stringify({lay:rt.running_layout&&rt.running_layout.name, diType:Object.prototype.toString.call(di), diKeys:di?Object.keys(di):null}); })()`));
 log('TEST_ADD', await ev(`(() => { try { const a=window.__arr('敌方局内异常状态'), im=window.__arr('敌方亚比异常状态免疫'); const before=[im.arr[1].map(r=>r[0]).slice(1,12), a.cy]; window.c2_callFunction('添加异常状态',['束缚',3,'BOSS',1]); return JSON.stringify({before, after:[im.arr[1].map(r=>r[0]).slice(1,12), a.cy, a.arr.map(c=>c[a.cy-1]&&c[a.cy-1][0])]}); } catch(e){ return 'ERR '+e.message; } })()`));
 log('STATE0', await ev(`(() => { const rt=window.xfruntime; const T=n=>(rt.types_by_index||[]).find(x=>x&&x.name===n); window.__arr=n=>{const t=T(n);return t&&t.instances&&t.instances[0]?t.instances[0]:null;};
   const a14=window.__arr('亚比数据'),a17=window.__arr('亚比仓库数组'),a16=window.__arr('亚比背包携带亚比'),a02=window.__arr('仓库显示数组'),a99=window.__arr('亚比精英标记');
   const info={};
   for (const [k,v] of Object.entries({a14,a17,a16,a02,a99})) info[k]= v? v.cx+'x'+v.cy : 'null';
   return JSON.stringify(info); })()`));
 log('CALL', await ev(`(() => { try {
   window.c2_callFunction('获得亚比直接仓库',['龙·帝卡']);
   const a14=window.__arr('亚比数据'), a17=window.__arr('亚比仓库数组'), a16=window.__arr('亚比背包携带亚比'), a478=window.__arr('亚比信息数组'), a1541=window.__arr('亚比携带技能数组');
   const dumpA=a=>a? Array.from({length:a.cy},(_,y)=>y+':'+JSON.stringify(Array.from({length:a.cx},(_,x)=>a.arr[x][y]&&a.arr[x][y][0]))).slice(0,8):null;
   return JSON.stringify({a14:dumpA(a14),a17:dumpA(a17),a16:dumpA(a16),r478:a478&&Array.from({length:a478.cy},(_,y)=>y+':'+JSON.stringify(Array.from({length:a478.cx},(_,x)=>a478.arr[x][y]&&a478.arr[x][y][0]))).slice(0,5),r1541:a1541&&Array.from({length:a1541.cy},(_,y)=>y+':'+JSON.stringify(Array.from({length:a1541.cx},(_,x)=>a1541.arr[x][y]&&a1541.arr[x][y][0]))).slice(0,5)});
 } catch(e){ return 'ERR '+e.message+' @ '+(e.stack||'').split('\\n')[1]; } })()`));
 log('STATE1', await ev(`(() => { try { window.c2_callFunction('仓库列表刷新',[]);
   const a02=window.__arr('仓库显示数组');
   return JSON.stringify({a02: a02&&Array.from({length:a02.cy},(_,y)=>Array.from({length:a02.cx},(_,x)=>a02.arr[x][y]&&a02.arr[x][y][0]))});
 } catch(e){ return 'ERR '+e.message; } })()`));
 ws.close(); process.exit(0);
})().catch(e=>{ console.error('FATAL', e); process.exit(1); });
