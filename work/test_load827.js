const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const list = await (await fetch('http://127.0.0.1:9241/json/list')).json();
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
    }
  };
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const send = (method, params={}) => new Promise((res, rej) => { const i = ++id; pend.set(i,{res,rej}); ws.send(JSON.stringify({id:i,method,params})); });
  const ev = async expr => {
    const r = await send('Runtime.evaluate', {expression: expr, returnByValue: true, awaitPromise: true});
    if (r.exceptionDetails) throw new Error('EVAL: ' + JSON.stringify(r.exceptionDetails).slice(0,800));
    return r.result.value;
  };
  await send('Runtime.enable'); await send('Page.enable');
  await send('Page.navigate', {url: 'http://127.0.0.1:8091/index.html'});
  await sleep(3000);
  await ev(`(function(){
    window.xf = window.xf || {};
    window.xf.gameInfo = {projectId:'tianqi001', playerId:'p1'};
    window.xfruntime = window.cr_createRuntime({exportType:'html5', isMiniGame:false});
    window.xfruntime.requestProjectData && window.xfruntime.requestProjectData();
    return !!window.xfruntime;
  })()`);
  let lay = null;
  for (let i=0;i<40;i++) {
    await sleep(2000);
    lay = await ev(`(window.xfruntime && window.xfruntime.running_layout && window.xfruntime.running_layout.name) || null`);
    if (lay) break;
  }
  console.log('LAYOUT', lay);
  const info = await ev(`(function(){
    var rt=window.xfruntime; if(!rt) return {err:'no rt'};
    var L=rt.running_layout;
    var out={layout:L&&L.name, types:(rt.types_by_index||[]).length, errors:[]};
    if(!L) return out;
    function findArr(name){
      var t=(rt.types_by_index||[]).find(function(x){return x&&x.name===name;});
      if(!t) return {err:'no type '+name};
      var o=t.instances&&t.instances[0];
      if(!o) return {err:'no inst '+name};
      var arr=o.arr&&o.arr[0];
      if(!arr) return {err:'no arr '+name, keys:Object.keys(o)};
      return {w:arr.width,h:arr.height,data:arr};
    }
    function gridFromInst(tid){
      // find by type id in layout instances?
      return null;
    }
    return out;
  })()`);
  console.log('INFO', JSON.stringify(info));
  console.log('ERRORS', JSON.stringify(errs.slice(0,10)));
  console.log('LOGS', JSON.stringify(logs.slice(-20)));
  await ws.close();
})();
