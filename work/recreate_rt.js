const sleep = ms => new Promise(r => setTimeout(r, ms));
async function conn(port) {
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const t = list.find(x => x.type === 'page' && /index\.html/.test(x.url)) || list.find(x => x.type === 'page');
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  let id = 0; const pend = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); p(m); } };
  await new Promise(r => ws.addEventListener('open', r));
  return { t, close: () => ws.close(), cmd: (method, params) => new Promise(res => { const i = ++id; pend.set(i, m => res(m.result)); ws.send(JSON.stringify({ id: i, method, params })); }) };
}
(async () => {
  for (const port of [9224, 9225]) {
    const c = await conn(port);
    console.log(port, c.t.url.slice(-30));
    // 等页面加载完成
    for (let i = 0; i < 30; i++) {
      const r = await c.cmd('Runtime.evaluate', { expression: 'document.readyState + "|" + (typeof window.cr_createRuntime) + "|" + !!window.xfruntime', returnByValue: true });
      const v = r && r.result && r.result.value;
      console.log(port, i, v);
      if (v && /^complete\|function/.test(v)) break;
      await sleep(1000);
    }
    const r = await c.cmd('Runtime.evaluate', { expression: `(async()=>{try{ if(window.xfruntime) return 'exists'; await window.cr_createRuntime({projectDataUrl:"",exportType:"h5"}); return 'started'; }catch(e){ return 'err '+e; }})()`, returnByValue: true, awaitPromise: true });
    console.log(port, 'create ->', JSON.stringify(r && r.result && r.result.value));
    c.close();
  }
})();
