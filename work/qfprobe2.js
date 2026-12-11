const { spawn } = require('child_process');
const fs = require('fs');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const proc = spawn(CHROME, ['--headless=new','--remote-debugging-port=9231','--no-sandbox','--disable-dev-shm-usage','--window-size=1400,900','--user-data-dir=/tmp/cp_qf2'], { stdio: ['ignore','pipe','pipe'] });
proc.stderr.on('data', () => {});
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let wsUrl;
  for (let i = 0; i < 60; i++) { try { const r = await fetch('http://127.0.0.1:9231/json/version'); wsUrl = (await r.json()).webSocketDebuggerUrl; break; } catch (e) { await sleep(300); } }
  const ws = new WebSocket(wsUrl); let id = 0; const pending = new Map();
  const send = (m, p = {}, s) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p, sessionId: s })); });
  await new Promise(r => ws.addEventListener('open', r));
  const want = [];
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
    else if (m.method === 'Network.responseReceived' && /GetFileList|multimedia\.qfile/.test(m.params.response.url)) {
      want.push({ url: m.params.response.url, rid: m.params.requestId, sid: m.params.sessionId || '' });
      console.log('HIT', m.params.response.url.length, m.params.response.url);
    }
  });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  await S('Network.enable'); await S('Page.enable'); await S('Runtime.enable');
  await S('Page.navigate', { url: 'https://qfile.qq.com/q/NT1vJ33RQu' });
  await sleep(12000);
  for (const w of want) {
    try {
      const r = await send('Network.getResponseBody', { requestId: w.rid }, sessionId);
      const body = r.base64Encoded ? Buffer.from(r.body, 'base64').toString() : r.body;
      console.log('=== BODY of', w.url.slice(0, 80), 'len', body.length);
      fs.writeFileSync('/workspace/work/qf_' + (w.url.includes('GetFileList') ? 'list' : 'dl') + '.txt', body);
      console.log(body.slice(0, 3000));
    } catch (e) { console.log('body err', e.message); }
  }
  proc.kill(); process.exit(0);
})().catch(e => { console.error(e); proc.kill(); process.exit(1); });
