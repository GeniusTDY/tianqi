const { spawn } = require('child_process');
const fs = require('fs');
const ROOT = '/workspace/work/slim/assets/www';
const PORT = 8111;
const DBG = String(9311);
const WAIT = parseInt(process.argv[2] || '45000', 10);
const SHOT = process.argv[3] || '/workspace/work/probe_boot.png';

const CHROME = '/root/.cache/puppeteer/chrome-headless-shell/linux-155.0.8059.39/chrome-headless-shell-linux64/chrome-headless-shell';
const LOG = (...a) => fs.appendFileSync('/tmp/pb.log', a.join(' ') + '\n');
const OUT = (...a) => console.log(...a);
const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
const chrome = spawn(CHROME, ['--no-sandbox', '--disable-dev-shm-usage', `--remote-debugging-port=${DBG}`,
  `--user-data-dir=/tmp/cpb_${process.pid}`, '--window-size=1400,900', '--mute-audio',
  '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function getWs() { for (let i = 0; i < 20; i++) { try { const r = await fetch(`http://127.0.0.1:${DBG}/json/version`); return (await r.json()).webSocketDebuggerUrl; } catch (e) { await sleep(500); } } throw new Error('no chrome'); }
(async () => {
  const _u = await getWs();
  const ws = new WebSocket(_u);
  let id = 0; const pending = new Map();
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const msgId = ++id; pending.set(msgId, { res, rej }); ws.send(JSON.stringify({ id: msgId, method, params, sessionId })); });
  await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); return; }
    if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; OUT('!!EXC', ((d.exception && (d.exception.description || d.exception.value)) || d.text || '').slice(0, 300)); }
    if (m.method === 'Runtime.consoleAPICalled') { const t = (m.params.args || []).map(a => a.value !== undefined ? a.value : (a.description || a.type)).join(' '); OUT('LOG', t.slice(0, 300)); }
    if (m.method === 'Log.entryAdded') { const e = m.params.entry; OUT('NET', e.level, String(e.text).slice(0, 200)); }
  });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  await S('Runtime.enable'); await S('Page.enable'); await S('Log.enable');
  await S('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__errs=[];window.addEventListener("error",e=>window.__errs.push(String(e.message)));window.alert=function(m){window.__errs.push("ALERT:"+m)};' });
  S('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html` }).catch(() => { });
  const ev = async (expr) => { const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); return r.result && r.result.value; };
  const sample = `(()=>{const rt=window.xfruntime;if(!rt)return 'no-rt';const L=rt.running_layout;const o={lay:L&&L.name,load:rt.isXfLoading};try{const txt=[];if(rt.set_text){} }catch(e){}return JSON.stringify(o)})()`;
  for (let t = 0; t < WAIT; t += 5000) {
    await sleep(5000);
    const s = await ev(sample);
    OUT('T+' + (t + 5) + 's', s);
  }
  const errs = await ev('JSON.stringify(window.__errs||[])');
  OUT('ERRS', errs);
  try { const shot = await S('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(SHOT, Buffer.from(shot.data, 'base64')); OUT('shot', SHOT); } catch (e) { }
  chrome.kill(); srv.kill(); process.exit(0);
})().catch(e => { console.error('ERR', e.message); chrome.kill(); srv.kill(); process.exit(1); });
