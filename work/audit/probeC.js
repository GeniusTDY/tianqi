const { spawn } = require('child_process');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = 'http://127.0.0.1:8080/index.html';
const args = ['--headless=new', '--remote-debugging-port=9227', '--no-sandbox',
  '--disable-dev-shm-usage', '--window-size=1200,700', '--mute-audio',
  '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--user-data-dir=/tmp/chromeprof12'];
const proc = spawn(CHROME, args, { stdio: ['ignore', 'pipe', 'pipe'] });
proc.stderr.on('data', () => {});
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function wsUrl() {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch('http://127.0.0.1:9227/json/version'); return (await r.json()).webSocketDebuggerUrl; } catch (e) { await sleep(300); }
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
  const ev = async (expr) => {
    const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true });
    if (r.exceptionDetails) return 'EXC ' + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
    return r.result && r.result.value;
  };
  for (let i = 0; i < 130; i++) {
    await sleep(3000);
    const st = await ev('(function(){var rt=window.xfruntime;return (rt&&rt.running_layout&&rt.running_layout.name)||"";})()');
    if (st) { console.log('layout', st); break; }
    if (i % 10 === 9) console.log('waiting', (i + 1) * 3 + 's');
  }
  await sleep(2500);
  console.log(await ev(`(function(){
    var rt=window.xfruntime, list=rt.types_by_index||[];
    var t=null; for(var i=0;i<list.length;i++){ if(list[i]&&list[i].name==='关闭天启勋章商店'){ t=list[i]; break; } }
    if(!t) return 'type missing';
    var p=t.plugin;
    return JSON.stringify({
      trigger: typeof rt.trigger,
      plugin: !!p,
      hasCnds: !!(p&&p.cnds),
      onClicked: !!(p&&p.cnds&&p.cnds.OnClicked),
      cndKeys: p&&p.cnds?Object.keys(p.cnds).slice(0,12):null,
      actKeys: p&&p.acts?Object.keys(p.acts).slice(0,6):null
    });
  })()`));
  proc.kill(); process.exit(0);
})().catch(e => { console.error(e); proc.kill(); process.exit(1); });
