const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  console.log('start');
  const list = await (await fetch('http://127.0.0.1:9242/json/list')).json();
  const t = list.find(x => x.type === 'page');
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  let id = 0; const pend = new Map(); const logs = []; const errs = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
    else if (m.method === 'Runtime.consoleAPICalled') { logs.push(m.params.type+': '+(m.params.args||[]).map(a=>a.value!==undefined?a.value:a.description||'').join(' ')); console.log('CONSOLE', logs[logs.length-1].slice(0,200)); }
    else if (m.method === 'Runtime.exceptionThrown') { const ex=m.params.exceptionDetails; const e=(ex.exception&&(ex.exception.description||ex.exception.value))||ex.text; errs.push(e); console.log('PAGEERR', String(e).slice(0,300)); }
  };
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  console.log('ws open');
  const send = (method, params={}) => new Promise((res, rej) => { const i=++id; pend.set(i,{res,rej}); ws.send(JSON.stringify({id:i,method,params})); setTimeout(()=>{ if(pend.has(i)){pend.delete(i); rej(new Error('timeout '+method));}}, 15000); });
  const ev = async expr => {
    const r = await send('Runtime.evaluate', {expression: expr, returnByValue: true, awaitPromise: true});
    if (r.exceptionDetails) throw new Error('EVAL: ' + JSON.stringify(r.exceptionDetails).slice(0,500));
    return r.result.value;
  };
  await send('Runtime.enable'); await send('Page.enable');
  await send('Page.navigate', {url: 'http://127.0.0.1:8091/index.html'});
  console.log('navigated');
  await sleep(5000);
  console.log('title', await ev('document.title'));
  console.log('ready', await ev('document.readyState'));
  console.log('cr', await ev('typeof window.cr_createRuntime'));
  console.log('xf', await ev('typeof window.xf'));
  try {
    console.log('boot', await ev(`(function(){ window.xf=window.xf||{}; window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'}; window.xfruntime=window.cr_createRuntime({exportType:'html5',isMiniGame:false}); window.xfruntime.requestProjectData && window.xfruntime.requestProjectData(); return typeof window.xfruntime; })()`));
  } catch(e) { console.log('BOOTERR', e.message); }
  for (let i=0;i<20;i++) {
    await sleep(2000);
    try {
      const lay = await ev(`(window.xfruntime && window.xfruntime.running_layout && window.xfruntime.running_layout.name) || null`);
      console.log('poll', i, lay, 'logs', logs.length, 'errs', errs.length);
      if (lay) break;
    } catch(e) { console.log('POLLERR', i, e.message); break; }
  }
  console.log('END');
  await ws.close();
})().catch(e=>{ console.log('FATAL', e); process.exit(1); });
