const { spawn } = require('child_process');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = 'http://127.0.0.1:8080/index.html';
const args = ['--headless=new', '--remote-debugging-port=9225', '--no-sandbox',
  '--disable-dev-shm-usage', '--window-size=1200,700', '--mute-audio',
  '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--user-data-dir=/tmp/chromeprof10'];
const proc = spawn(CHROME, args, { stdio: ['ignore', 'pipe', 'pipe'] });
proc.stderr.on('data', () => {});
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function wsUrl() {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch('http://127.0.0.1:9225/json/version'); return (await r.json()).webSocketDebuggerUrl; } catch (e) { await sleep(300); }
  }
  throw new Error('chrome not ready');
}
(async () => {
  const bw = await wsUrl(); const ws = new WebSocket(bw);
  let id = 0; const pending = new Map();
  const send = (m, p = {}, sid) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p, sessionId: sid })); });
  await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); } });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  await S('Runtime.enable'); await S('Page.enable'); await S('Page.navigate', { url: URL });
  const ev = async (expr) => { const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true }); return r.result && r.result.value; };
  for (let i = 0; i < 60; i++) { await sleep(3000); const st = await ev('(function(){var rt=window.xfruntime;return (rt&&rt.running_layout&&rt.running_layout.name)||"";})()'); if (st) { console.log('layout', st); break; } }
  await sleep(3000);
  console.log(await ev(`JSON.stringify({
    drama: typeof window.drama,
    plugins: !!(window.drama && window.drama.plugins_),
    fnPlugin: !!(window.drama && window.drama.plugins_ && window.drama.plugins_.Function),
    acts: !!(window.drama && window.drama.plugins_ && window.drama.plugins_.Function && window.drama.plugins_.Function.prototype.acts),
    keys: window.drama && window.drama.plugins_ && window.drama.plugins_.Function ? Object.keys(window.drama.plugins_.Function.prototype.acts||{}).slice(0,10) : null,
    sysActs: window.drama && window.drama.system_object ? Object.keys(window.drama.system_object.prototype.acts||{}).filter(k=>/Create/.test(k)) : null
  })`));
  proc.kill(); process.exit(0);
})().catch(e => { console.error(e); proc.kill(); process.exit(1); });
