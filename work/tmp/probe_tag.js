const { spawn } = require('child_process');
const fs = require('fs');

const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = 'http://127.0.0.1:8099/index.html';

const args = [
  '--headless=new', '--remote-debugging-port=9223', '--no-sandbox',
  '--disable-dev-shm-usage', '--window-size=1200,700', '--mute-audio',
  '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
  '--autoplay-policy=no-user-gesture-required',
  '--user-data-dir=/tmp/chromeprof2'
];
const proc = spawn(CHROME, args, { stdio: ['ignore', 'pipe', 'pipe'] });
proc.stderr.on('data', () => {});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function wsUrl() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch('http://127.0.0.1:9223/json/version');
      return (await r.json()).webSocketDebuggerUrl;
    } catch (e) { await sleep(300); }
  }
  throw new Error('chrome not ready');
}

(async () => {
  const ws = new WebSocket(await wsUrl());
  let id = 0; const pending = new Map();
  await new Promise((r) => ws.addEventListener('open', r));
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id); pending.delete(m.id);
      m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result);
    } else if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      console.log('!! EXC:', (d.exception && (d.exception.description || d.exception.value)) || d.text);
    } else if (m.method === 'Runtime.consoleAPICalled') {
      const t = (m.params.args || []).map((a) => (a.value !== undefined ? a.value : a.description)).join(' ');
      if (/error|fail|失败/i.test(t)) console.log('CONSOLE:', t.slice(0, 300));
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const mid = ++id; pending.set(mid, { res, rej });
    ws.send(JSON.stringify({ id: mid, method, params, sessionId }));
  });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  await S('Runtime.enable'); await S('Page.enable');
  await S('Page.navigate', { url: URL });

  const ev = async (expr) => {
    const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    return r.result && r.result.value;
  };

  for (let i = 0; i < 90; i++) {
    await sleep(1000);
    const st = await ev(`(function(){try{var rt=window.xfruntime;return JSON.stringify({layout:rt&&rt.running_layout&&rt.running_layout.name,p:rt&&Math.round(rt.progress||0),splash:rt&&rt.isSplashing,fn:typeof window.c2_callFunction});}catch(e){return 'ERR'}})()`);
    console.log(i, st);
    try {
      const o = JSON.parse(st);
      if (o.layout && o.layout !== '入口' && o.fn === 'function') break;
      if (o.layout === '入口' && o.splash === false && i > 8) break;
    } catch (e) {}
  }

  console.log('--- switch layout');
  console.log(await ev(`(function(){var rt=window.xfruntime;var names=Object.keys(rt.layouts||{});var pick=names.filter(function(n){return /太阳神殿|天启之塔/.test(n)});return JSON.stringify(pick);})()`));
  console.log(await ev(`(function(){var rt=window.xfruntime;var L=rt.layouts['太阳神殿']||rt.layouts['天启之塔'];if(!L)return 'nolayout';rt.changelayout=L;return 'ok '+L.name;})()`));
  await sleep(2500);
  console.log('layout now', await ev(`(function(){var rt=window.xfruntime;return rt.running_layout&&rt.running_layout.name;})()`));
  console.log('layers', await ev(`(function(){var rt=window.xfruntime;return JSON.stringify((rt.running_layout.layers||[]).map(function(l){return l.name}));})()`));

  console.log('--- call 功能界面创建');
  console.log(await ev(`(function(){try{window.c2_callFunction('功能界面创建',['王牌风暴挑战界面','君焰狼王']);return 'called';}catch(e){return 'ERR '+e.message}})()`));
  await sleep(1500);

  console.log('--- instances of 2541');
  console.log(await ev(`(function(){var rt=window.xfruntime;var t=rt.types_by_index[2541];var out=(t&&t.instances)||[];var r=out.map(function(i){return {x:i.x,y:i.y,w:i.width,h:i.height,vis:i.visible,d:i.isDestroyed,layer:i.layer&&i.layer.name,op:i.opacity};});return JSON.stringify({type:t?t.name:null,count:r.length,list:r});})()`));
  console.log('--- instances of 2406');
  console.log(await ev(`(function(){var rt=window.xfruntime;var t=rt.types_by_index[2406];var out=(t&&t.instances)||[];return JSON.stringify(out.map(function(i){return {x:i.x,y:i.y,w:i.width,h:i.height,vis:i.visible,layer:i.layer&&i.layer.name};}));})()`));

  const shot = await S('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('/workspace/work/tmp/probe_result.png', Buffer.from(shot.data, 'base64'));
  proc.kill();
  process.exit(0);
})().catch((e) => { console.error(e); proc.kill(); process.exit(1); });
