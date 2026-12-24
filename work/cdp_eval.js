const expr = process.argv[2];
(async () => {
  const ver = await (await fetch('http://127.0.0.1:9224/json/version')).json();
  const ws = new WebSocket(ver.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  const send = (m,p={},s) => new Promise((res,rej)=>{const i=++id; pending.set(i,{res,rej}); ws.send(JSON.stringify({id:i,method:m,params:p,sessionId:s}));});
  await new Promise(r=>ws.addEventListener('open',r));
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p=pending.get(m.id); pending.delete(m.id); m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result); }
    else if (m.method === 'Runtime.consoleAPICalled') console.error('CONSOLE', m.params.type, m.params.args.map(a=>a.value||a.description).join(' ').slice(0,500));
    else if (m.method === 'Runtime.exceptionThrown') console.error('EXCEPTION', JSON.stringify(m.params.exceptionDetails).slice(0,800));
  });
  const { targetInfos } = await send('Target.getTargets');
  const t = targetInfos.find(x => x.type === 'page' && x.url.includes('8098'));
  const { sessionId } = await send('Target.attachToTarget', { targetId: t.targetId, flatten: true });
  await send('Runtime.enable', {}, sessionId);
  await send('Log.enable', {}, sessionId);
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true }, sessionId);
  console.log(JSON.stringify(r.result && r.result.value !== undefined ? r.result.value : r));
  ws.close();
})().catch(e=>{ console.error('ERR', e); process.exit(1); });
