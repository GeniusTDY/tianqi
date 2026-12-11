const { spawn } = require('child_process');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const proc = spawn(CHROME, ['--headless=new','--remote-debugging-port=9230','--no-sandbox','--disable-dev-shm-usage','--window-size=1400,900','--user-data-dir=/tmp/cp_qf'], { stdio: ['ignore','pipe','pipe'] });
proc.stderr.on('data', () => {});
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let wsUrl;
  for (let i = 0; i < 60; i++) { try { const r = await fetch('http://127.0.0.1:9230/json/version'); wsUrl = (await r.json()).webSocketDebuggerUrl; break; } catch (e) { await sleep(300); } }
  const ws = new WebSocket(wsUrl); let id = 0; const pending = new Map();
  const send = (m, p = {}, s) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p, sessionId: s })); });
  await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
    else if (m.method === 'Network.requestWillBeSent') {
      const u = m.params.request.url;
      if (!/\.(js|css|png|jpg|webp|svg|woff2?|ico)(\?|$)/.test(u)) console.log('REQ', m.params.request.method, u.slice(0, 220));
    }
    else if (m.method === 'Network.responseReceived') {
      const r = m.params.response;
      if (!/\.(js|css|png|jpg|webp|svg|woff2?|ico)(\?|$)/.test(r.url)) console.log('RES', r.status, r.mimeType, r.url.slice(0, 200));
    }
  });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  await S('Network.enable'); await S('Page.enable'); await S('Runtime.enable');
  await S('Page.navigate', { url: process.argv[2] || 'https://qfile.qq.com/q/NT1vJ33RQu' });
  await sleep(15000);
  const html = await S('Runtime.evaluate', { expression: `document.body.innerText.slice(0,300)`, returnByValue: true });
  console.log('TEXT:', JSON.stringify(html.result && html.result.value));
  proc.kill(); process.exit(0);
})().catch(e => { console.error(e); proc.kill(); process.exit(1); });
