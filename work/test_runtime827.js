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
    if (m.method === 'Runtime.consoleAPICalled') { const line=m.params.type+': '+(m.params.args||[]).map(a=>a.value!==undefined?a.value:a.description||'').join(' '); logs.push(line); }
    else if (m.method === 'Runtime.exceptionThrown') { const ex=m.params.exceptionDetails; errs.push(String((ex.exception&&(ex.exception.description||ex.exception.value))||ex.text)); }
    else if (m.method === 'Page.javascriptDialogOpening') { send('Page.handleJavaScriptDialog',{accept:true}).catch(()=>{}); }
  };
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const ev = async expr => { const r = await send('Runtime.evaluate', {expression: expr, returnByValue: true, awaitPromise: true}); if (r.exceptionDetails) throw new Error('EVAL: '+JSON.stringify(r.exceptionDetails).slice(0,500)); return r.result.value; };
  await send('Runtime.enable'); await send('Page.enable');
  await send('Page.navigate', {url: 'http://127.0.0.1:8091/index.html'});
  await sleep(4000);
  await ev(`(function(){ window.xf=window.xf||{}; window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'}; window.xfruntime=window.cr_createRuntime({exportType:'html5',isMiniGame:false}); window.xfruntime.requestProjectData && window.xfruntime.requestProjectData(); return typeof window.xfruntime; })()`);
  let lay=null;
  for (let i=0;i<25;i++) { await sleep(2000); lay = await ev(`(window.xfruntime && window.xfruntime.running_layout && window.xfruntime.running_layout.name) || null`); if (lay) break; }
  console.log('LAYOUT', lay);
  const data = await ev(`(function(){
    var rt=window.xfruntime;
    var out={types:(rt.types_by_index||[]).map(function(t){return t&&t.name;}).filter(function(n){return n&&/技能|特征|状态/.test(n);})};
    function arrByName(name){
      var t=(rt.types_by_index||[]).find(function(x){return x&&x.name===name;});
      if(!t) return null;
      var o=t.instances&&t.instances[0];
      if(!o) return {err:'no inst'};
      var keys=Object.keys(o).filter(function(k){return /arr|cur|width|height|data/i.test(k);});
      var arr=o.arr;
      return {isArr:Array.isArray(arr), arrKeys:arr&&Object.keys(arr).slice(0,20), len:arr&&arr.length, arrType:typeof arr, instKeys:Object.keys(o).slice(0,40)};
    }
    out.arrays={};
    ['通用技能信息','特殊技能列表_玩家','特殊技能列表_BOSS','技能特征参数数组'].forEach(function(n){ out.arrays[n]=arrByName(n); });
    return out;
  })()`);
  console.log('DATA', JSON.stringify(data));
  // inspect array instances deeper
  const info = await ev(`(function(){
    var rt=window.xfruntime;
    var I=(rt.running_layout&&rt.running_layout.instances)||[];
    var res=[];
    function walk(list){ for(var i=0;i<(list||[]).length;i++){ var o=list[i]; if(o&&o.type&&/通用技能信息|特殊技能列表_玩家|特殊技能列表_BOSS|技能特征参数数组/.test(o.type.name)){ var a=o.arr&&o.arr[0]; res.push({name:o.type.name, w:a&&a.width,h:a&&a.height, data:(a&&a.data)?[a.data[0].slice(0,3), a.data[a.data.length-1].slice(0,3)]:null}); } } }
    if(I.length) walk(I);
    if(!res.length && rt.types_by_index){ rt.types_by_index.forEach(function(t){ if(t&&/通用技能信息|特殊技能列表_玩家|特殊技能列表_BOSS|技能特征参数数组/.test(t.name)&&t.instances){ walk(t.instances); } }); }
    return res;
  })()`);
  console.log('ARRS', JSON.stringify(info));
  console.log('ERRS', JSON.stringify(errs.slice(0,5)));
  await ws.close();
})().catch(e=>{ console.log('FATAL', String(e)); process.exit(1); });
