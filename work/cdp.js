const { spawn } = require('child_process');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function open(opts = {}) {
  const port = opts.port || 9333, width = 1200, height = 700;
  const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, '--no-sandbox',
    '--disable-dev-shm-usage', `--window-size=${width},${height}`, '--mute-audio',
    '--enable-unsafe-swiftshader', '--use-angle=swiftshader', `--user-data-dir=/tmp/rtprof-${port}`],
    { stdio: ['ignore', 'pipe', 'pipe'] });
  proc.stderr.on('data', () => {});
  let wsUrl = null;
  for (let i = 0; i < 60 && !wsUrl; i++) {
    try { wsUrl = (await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl; }
    catch (e) { await sleep(300); }
  }
  if (!wsUrl) { proc.kill(); throw new Error('chrome not ready'); }
  const ws = new WebSocket(wsUrl);
  let id = 0; const pending = new Map(); const logs = [];
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id); pending.delete(m.id);
      m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); return;
    }
    if (m.method === 'Runtime.consoleAPICalled') {
      const t = (m.params.args || []).map(a => a.value !== undefined ? a.value : a.description).join(' ');
      if (t) logs.push(t);
    }
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      logs.push('EXC ' + ((d.exception && (d.exception.description || d.exception.value)) || d.text));
    }
  });
  await new Promise(r => ws.addEventListener('open', r));
  const send = (method, params = {}, sid) => new Promise((res, rej) => {
    const mid = ++id; pending.set(mid, { res, rej });
    ws.send(JSON.stringify({ id: mid, method, params, sessionId: sid }));
  });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  await S('Runtime.enable'); await S('Page.enable');
  await S('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const evaluate = async (expr) => {
    const r = await S('Runtime.evaluate', { expression: `(function(){try{return (${expr});}catch(e){return 'ERR '+e.message;}})()`, returnByValue: true, awaitPromise: true });
    return r.exceptionDetails ? 'THROW ' : r.result.value;
  };
  const b = {
    S, evaluate, logs, sleep,
    navigate: async (u) => { await S('Page.navigate', { url: u }); },
    waitFor: async (expr, ms = 120000, step = 500) => {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        const v = await evaluate(expr);
        if (v && v !== 'ERR ' && v !== false) return v;
        await sleep(step);
      }
      return null;
    },
    close: async () => { try { ws.close(); } catch (e) {} proc.kill(); }
  };
  return b;
}
module.exports = { open };
