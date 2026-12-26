const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const list = await (await fetch('http://127.0.0.1:9242/json/list')).json();
  const t = list.find(x => x.type === 'page');
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  let id = 0; const pend = new Map(); const logs = []; const errs = [];
  const send = (method, params={}) => new Promise((res, rej) => { const i=++id; pend.set(i,{res,rej}); ws.send(JSON.stringify({id:i,method,params})); setTimeout(()=>{ if(pend.has(i)){pend.delete(i); rej(new Error('timeout '+method));}}, 20000); });
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); return; }
    if (m.method === 'Runtime.consoleAPICalled') { const line=m.params.type+': '+(m.params.args||[]).map(a=>a.value!==undefined?a.value:a.description||'').join(' '); logs.push(line); if(/Assertion|BADEXPR|Error fetching|Unknown parameter/.test(line)) console.log('LOG',line.slice(0,220)); }
    else if (m.method === 'Runtime.exceptionThrown') { const ex=m.params.exceptionDetails; const e=String((ex.exception&&(ex.exception.description||ex.exception.value))||ex.text); errs.push(e); console.log('PAGEERR',e.slice(0,200)); }
    else if (m.method === 'Page.javascriptDialogOpening') { send('Page.handleJavaScriptDialog',{accept:true}).catch(()=>{}); }
  };
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const ev = async expr => { const r = await send('Runtime.evaluate', {expression: expr, returnByValue: true, awaitPromise: true}); if (r.exceptionDetails) throw new Error('EVAL: '+JSON.stringify(r.exceptionDetails).slice(0,500)); return r.result.value; };
  await send('Runtime.enable'); await send('Page.enable');
  await send('Page.navigate', {url: 'http://127.0.0.1:8091/index.html'});
  await sleep(4000);
  await ev(`(function(){ window.xf=window.xf||{}; window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'}; window.xfruntime=window.cr_createRuntime({exportType:'html5',isMiniGame:false}); window.xfruntime.requestProjectData && window.xfruntime.requestProjectData(); return typeof window.xfruntime; })()`);
  let last=null;
  for (let i=0;i<20;i++) {
    await sleep(2000);
    const state = await ev(`(function(){ var rt=window.xfruntime; if(!rt) return {rt:false}; return {lay:rt.running_layout&&rt.running_layout.name, loading:rt.loading, layouts:rt.layouts&&rt.layouts.length, err:rt.load_error}; })()`);
    if (i%3===0 || state.lay) console.log('STATE',i,JSON.stringify(state));
    if (state.lay) { last=state; break; }
  }
  console.log('COUNTS logs',logs.length,'errs',errs.length,'assert',logs.filter(x=>/Unknown parameter/.test(x)).length);
  await ws.close();
})().catch(e=>{ console.log('FATAL', String(e)); process.exit(1); });
