const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const list = await (await fetch('http://127.0.0.1:9244/json/list')).json();
  const t = list.find(x => x.type === 'page');
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  let id = 0; const pend = new Map(); const logs = []; const errs = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) {
      const p = pend.get(m.id); pend.delete(m.id);
      m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result);
    } else {
      if (m.method === 'Runtime.consoleAPICalled') {
        const txt = (m.params.args||[]).map(a=>a.value!==undefined?a.value:a.description||'').join(' ');
        logs.push(m.params.type + ': ' + txt);
      }
      if (m.method === 'Runtime.exceptionThrown') {
        const ex = m.params.exceptionDetails;
        errs.push((ex.exception && (ex.exception.description||ex.exception.value)) || ex.text);
      }
      if (m.method === 'Page.javascriptDialogOpening') {
        send('Page.handleJavaScriptDialog', {accept: true}).catch(()=>{});
      }
    }
  };
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const send = (method, params={}) => new Promise((res, rej) => { const i = ++id; pend.set(i,{res,rej}); ws.send(JSON.stringify({id:i,method,params})); setTimeout(()=>{ if(pend.has(i)){pend.delete(i); rej(new Error('timeout '+method));}}, 20000); });
  const ev = async expr => {
    const r = await send('Runtime.evaluate', {expression: expr, returnByValue: true, awaitPromise: true});
    if (r.exceptionDetails) throw new Error('EVAL: ' + JSON.stringify(r.exceptionDetails).slice(0,800));
    return r.result.value;
  };
  await send('Runtime.enable'); await send('Page.enable');
  await send('Page.navigate', {url: 'http://127.0.0.1:8093/index.html'});
  await sleep(4000);
  await ev(`(function(){
    window.xf = window.xf || {};
    window.xf.gameInfo = {projectId:'tianqi001', playerId:'p1'};
    window.xfruntime = window.cr_createRuntime({exportType:'html5', isMiniGame:false});
    window.xfruntime.requestProjectData && window.xfruntime.requestProjectData();
    return !!window.xfruntime;
  })()`);
  let lay = null;
  for (let i=0;i<30;i++) {
    await sleep(2000);
    lay = await ev(`(window.xfruntime && window.xfruntime.running_layout && window.xfruntime.running_layout.name) || null`);
    if (lay) break;
  }
  console.log('LAYOUT', lay);
  const bad = logs.filter(l => /BADEXPR|ERRS|Unknown parameter|error/i.test(l));
  console.log('BADLOGS', JSON.stringify(bad.slice(0,12)));
  console.log('ERRS', JSON.stringify(errs.slice(0,8)));
  console.log('LOGTAIL', JSON.stringify(logs.slice(-8)));
  await ws.close();
  if (lay !== '登录界面') process.exit(2);
})().catch(e=>{ console.log('FATAL', String(e)); process.exit(1); });
