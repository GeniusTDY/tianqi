const { spawn } = require('child_process');
const fs = require('fs');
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
    return r.result && r.result.value;
  };
  for (let i = 0; i < 60; i++) {
    await sleep(3000);
    const st = await ev('(function(){var rt=window.xfruntime;return JSON.stringify({l:rt&&rt.running_layout&&rt.running_layout.name});})()');
    if (st && st.indexOf('"l":"') >= 0) { console.log('STATE', st); break; }
  }
  await sleep(2000);
  console.log('hook', await ev(`(function(){
    var d=window.drama, P=d&&d.plugins_&&d.plugins_.Function&&d.plugins_.Function.prototype;
    var fn=P&&P.acts&&P.acts.CallFunction; if(!fn) return 'none';
    window.__calls=[];
    var orig=fn; P.acts.CallFunction=function(){
      try{window.__calls.push(String(arguments[0])+'|'+String(arguments[1])+'|'+Date.now());}catch(e){}
      return orig.apply(this,arguments);
    };
    return 'ok';
  })()`));
  await ev(`(function(){ try{ window.c2_callFunction('功能界面创建',['天启勋章商店']); }catch(e){ return 'err'; } })()`);
  await sleep(2000);
  console.log(await ev(`(function(){
    var rt=window.xfruntime, list=rt.types_by_index||[], out=[];
    var N=['高级摇摇果实','超级摇摇果实','天赋增强精华','性格改造卡','性格改造卡_特攻','双刃电子鼠亚比蛋','阿努比斯亚比蛋','寒冰公主亚比蛋','天启勋章兑换界面','天启勋章数量文本'];
    for(var i=0;i<list.length;i++){var t=list[i]; if(!t||!t.instances||N.indexOf(t.name)<0) continue;
      for(var j=0;j<t.instances.length;j++){var o=t.instances[j]; if(!o||o.isDestroyed) continue;
        out.push(t.name+' @'+o.x.toFixed(1)+','+o.y.toFixed(1)+' '+o.width.toFixed(1)+'x'+o.height.toFixed(1)+(o.__tqExOwn?' OWN':''));}}
    return 'CALLS '+JSON.stringify(window.__calls||[])+'\\n'+out.join('\\n');
  })()`));
  proc.kill();
  process.exit(0);
})().catch(e => { console.error(e); proc.kill(); process.exit(1); });
