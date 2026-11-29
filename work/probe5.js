const { spawn } = require('child_process');
const fs = require('fs');
const ROOT = '/workspace/work/slim/assets/www';
const PORT = 8102;
const DBG = process.env.DBG_PORT || String(9300 + (process.pid % 500));
const WAIT = parseInt(process.argv[2] || '45000', 10);
const EXPR_FILE = process.argv[3];
const SHOT = process.argv[4] || '/workspace/work/probe5.png';

const CHROME = '/root/.cache/puppeteer/chrome-headless-shell/linux-155.0.8059.39/chrome-headless-shell-linux64/chrome-headless-shell';
const TAG = String(process.pid);
const LOG=(...a)=>fs.appendFileSync('/tmp/p5.log', a.join(' ')+'\n');
LOG('start', String(process.pid));
const srv = spawn('python3', ['-m','http.server', String(PORT), '--bind','127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
const chrome = spawn(CHROME, ['--no-sandbox','--disable-dev-shm-usage',`--remote-debugging-port=${DBG}`,
  `--user-data-dir=/tmp/cp_${TAG}`,'--window-size=1400,900','--mute-audio',
  '--autoplay-policy=no-user-gesture-required','about:blank'], { stdio: ['ignore','pipe','pipe'] });
chrome.stderr.on('data', d=>{ const t=String(d).trim(); if(t) fs.appendFileSync('/tmp/p5c.log', t.slice(0,300)+'\n'); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
LOG('chrome spawned');
async function getWs(){ for(let i=0;i<20;i++){ try{ const r=await fetch(`http://127.0.0.1:${DBG}/json/version`); return (await r.json()).webSocketDebuggerUrl; }catch(e){ await sleep(500);} } throw new Error('no chrome on '+DBG); }
(async () => {
  const _u=await getWs(); LOG('ws', _u);
  const ws = new WebSocket(_u);
  let id = 0; const pending = new Map();
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const msgId = ++id; pending.set(msgId,{res,rej}); ws.send(JSON.stringify({id:msgId,method,params,sessionId})); });
  await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); return; }
    if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; console.log('!!EXC', ((d.exception && (d.exception.description||d.exception.value)) || d.text||'').slice(0,200)); }
  });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m,p) => send(m,p,sessionId);
  LOG('attached', sessionId);
  await S('Runtime.enable'); await S('Page.enable');
  await S('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__alerts=[];window.alert=function(m){window.__alerts.push(String(m));};' });
  S('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html` }).catch(()=>{});
  LOG('waiting', WAIT);
  await sleep(WAIT);
  LOG('eval now');
  const ev = async (expr) => { const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); return r.result && r.result.value; };
  const expr = EXPR_FILE ? fs.readFileSync(EXPR_FILE,'utf8') : `(()=>{const rt=window.xfruntime; if(!rt) return 'no rt'; return JSON.stringify({layout:rt.running_layout&&rt.running_layout.name, loading:rt.isXfLoading, keys:Object.keys(rt).slice(0,80)});})()`;
  info = await ev(expr);
  LOG('RESULT:'); LOG('RESULT:', typeof info === 'string' ? info : JSON.stringify(info));
  try { const shot = await S('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(SHOT, Buffer.from(shot.data,'base64')); LOG('shot ok'); } catch(e) { console.log('shot fail', e.message); }
  chrome.kill(); srv.kill(); process.exit(0);
})().catch(e => { console.error('ERR', e.message); chrome.kill(); srv.kill(); process.exit(1); });
