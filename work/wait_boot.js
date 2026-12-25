const sleep = ms => new Promise(r => setTimeout(r, ms));
async function conn(port) {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const t = list.find(x => x.type === 'page' && /index\.html/.test(x.url)) || list.find(x => x.type === 'page');
      if (t) {
        const ws = new WebSocket(t.webSocketDebuggerUrl);
        let id = 0; const pend = new Map();
        ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); p(m); } };
        await new Promise(r => ws.addEventListener('open', r));
        const ev = expr => new Promise(res => { const i = ++id; pend.set(i, m => res(m.result && m.result.result && m.result.result.value)); ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } })); });
        return { ev, close: () => ws.close() };
      }
    } catch (e) {}
    await sleep(500);
  }
  throw new Error('no target ' + port);
}
(async () => {
  const ds = [await conn(9224), await conn(9225)];
  const started = Date.now();
  const ready = [false, false];
  for (let k = 0; k < 150 && !(ready[0] && ready[1]); k++) {
    for (let i = 0; i < 2; i++) {
      if (ready[i]) continue;
      const v = await ds[i].ev(`JSON.stringify({rt:!!window.xfruntime,l:(window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name)||'',s:window.xfruntime&&window.xfruntime.isSplashing,ld:window.xfruntime&&window.xfruntime.isloading})`).catch(() => null);
      if (k % 10 === 0) console.log(i, k * 2, v);
      try { const o = JSON.parse(v); if (o.rt && o.l && !o.s && !o.ld) { ready[i] = true; console.log('READY', i, JSON.stringify(o), 'after', ((Date.now() - started) / 1000).toFixed(0) + 's'); } } catch (e) {}
    }
    await sleep(2000);
  }
  console.log('done', ready);
  ds.forEach(d => d.close()); process.exit(ready[0] && ready[1] ? 0 : 2);
})();
