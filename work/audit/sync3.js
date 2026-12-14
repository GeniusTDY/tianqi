const { spawn } = require('child_process');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = 'http://127.0.0.1:8080/index.html';

const args = ['--headless=new', '--remote-debugging-port=9224', '--no-sandbox',
  '--disable-dev-shm-usage', '--window-size=1200,700', '--mute-audio',
  '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
  '--autoplay-policy=no-user-gesture-required', '--user-data-dir=/tmp/chromeprof9'];
const proc = spawn(CHROME, args, { stdio: ['ignore', 'pipe', 'pipe'] });
proc.stderr.on('data', () => {});
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function wsUrl() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch('http://127.0.0.1:9224/json/version');
      return (await r.json()).webSocketDebuggerUrl;
    } catch (e) { await sleep(300); }
  }
  throw new Error('chrome not ready');
}

(async () => {
  const bw = await wsUrl();
  const ws = new WebSocket(bw);
  let id = 0; const pending = new Map();
  const send = (m, p = {}, sid) => new Promise((res, rej) => {
    const i = ++id; pending.set(i, { res, rej });
    ws.send(JSON.stringify({ id: i, method: m, params: p, sessionId: sid }));
  });
  await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
  });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  await S('Runtime.enable'); await S('Page.enable');
  await S('Page.navigate', { url: URL });
  const ev = async (expr) => {
    const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) return 'EXC ' + JSON.stringify(r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text);
    return r.result && r.result.value;
  };
  for (let i = 0; i < 60; i++) {
    await sleep(3000);
    const st = await ev('(function(){var rt=window.xfruntime;return JSON.stringify({l:rt&&rt.running_layout&&rt.running_layout.name});})()');
    if (st && st.indexOf('"l":"') >= 0) { console.log('STATE', st); break; }
  }
  await sleep(2000);

  console.log('hook1', await ev(`(function(){
    var d=window.drama, P=d&&d.plugins_&&d.plugins_.Function&&d.plugins_.Function.prototype;
    var fn=P&&P.acts&&P.acts.CallFunction; if(!fn) return 'no CallFunction';
    window.__inCall=false; window.__calls=[]; window.__log=[];
    var orig=fn;
    P.acts.CallFunction=function(){
      var nm=String(arguments[0]), arg=String(arguments[1]);
      var hit = (nm==='功能界面创建');
      if(hit){ window.__inCall=true; window.__calls.push(nm+'|'+arg+'|'+Date.now()); }
      try { return orig.apply(this,arguments); }
      finally { if(hit) window.__inCall=false; }
    };
    var rt=window.xfruntime, ci=rt.createInstance;
    rt.createInstance=function(){
      var during=window.__inCall;
      var inst=ci.apply(this,arguments);
      try{ if(inst&&inst.type) window.__log.push(inst.type.name+'|'+(during?'IN':'OUT')+'|'+Date.now()); }catch(e){}
      return inst;
    };
    return 'ok';
  })()`));

  await ev(`(function(){ try{ window.c2_callFunction('功能界面创建',['天启勋章商店']); }catch(e){ return 'err '+e.message; } })()`);
  await sleep(2000);
  const r = await ev(`JSON.stringify({calls:window.__calls, log:(window.__log||[]).slice(0,80)})`);
  console.log(r);
  proc.kill();
  process.exit(0);
})().catch(e => { console.error(e); proc.kill(); process.exit(1); });
