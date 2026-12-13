const { spawn } = require('child_process');
const fs = require('fs');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = 'http://127.0.0.1:8099/index.html';
const WAIT = 40000;

const args = [
  '--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--remote-debugging-port=9223', '--no-proxy-server',
  '--window-size=1560,910', '--mute-audio',
  '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
  '--autoplay-policy=no-user-gesture-required',
  '--user-data-dir=/tmp/chromeprof2'
];
const proc = spawn(CHROME, args, { stdio: ['ignore', 'pipe', 'pipe'] });
proc.stderr.on('data', d => { const s = d.toString(); if (/error|fail/i.test(s)) console.log('CHROME:', s.slice(0, 200)); });
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  // wait for devtools port
  let version = null;
  for (let i = 0; i < 80 && !version; i++) {
    try { const r = await fetch('http://127.0.0.1:9223/json/version'); version = await r.json(); }
    catch (e) { await sleep(250); }
  }
  if (!version) throw new Error('no devtools port');
  const ws = new WebSocket(version.webSocketDebuggerUrl);
  console.log('WS created, state', ws.readyState);
  let id = 0; const pending = new Map();
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const mid = ++id; pending.set(mid, { res, rej });
    ws.send(JSON.stringify({ id: mid, method, params, sessionId }));
  });
  if (ws.readyState !== 1) await new Promise(r => ws.addEventListener('open', r));
  console.log('WS open');
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails; console.log('EXC:', ((d.exception && d.exception.description) || d.text || '').slice(0, 300));
    } else if (m.method === 'Runtime.consoleAPICalled') {
      const t = (m.params.args || []).map(a => a.value !== undefined ? a.value : a.description).join(' ');
      if (t) console.log('CON:', m.params.type, t.slice(0, 200));
    }
  });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  console.log('target', targetId);
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  console.log('session', sessionId);
  const S = (m, p) => send(m, p, sessionId);
  await S('Runtime.enable'); console.log('rt enabled'); await S('Page.enable'); console.log('pg enabled');
  await S('Page.navigate', { url: URL }); console.log('nav sent');
  const t0 = Date.now();
  for (const s of [3, 6, 10, 15, 20, 28, 36]) {
    await sleep(s * 1000 - (Date.now() - t0));
    try {
      const r = await S('Runtime.evaluate', {
        expression: `(function(){try{var rt=window.xfruntime;return JSON.stringify({layout:rt&&rt.running_layout&&rt.running_layout.name,prog:rt&&Math.round(rt.progress||0),splash:rt&&rt.isSplashing,layers:document.querySelectorAll('canvas').length});}catch(e){return 'ERR '+e.message}})()`,
        returnByValue: true
      });
      console.log(`[${s}s]`, r.result.value);
    } catch (e) { console.log(e.message); }
    const shot = await S('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(`/workspace/work/dlg_${s}.png`, Buffer.from(shot.data, 'base64'));
  }
  proc.kill(); process.exit(0);
})().catch(e => { console.error(e); proc.kill(); process.exit(1); });
