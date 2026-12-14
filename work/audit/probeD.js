const { spawn } = require('child_process');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = 'http://127.0.0.1:8080/index.html';
const args = ['--headless=new', '--remote-debugging-port=9228', '--no-sandbox',
  '--disable-dev-shm-usage', '--window-size=1200,700', '--mute-audio',
  '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--user-data-dir=/tmp/chromeprof13'];
const proc = spawn(CHROME, args, { stdio: ['ignore', 'pipe', 'pipe'] });
proc.stderr.on('data', () => {});
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function wsUrl() {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch('http://127.0.0.1:9228/json/version'); return (await r.json()).webSocketDebuggerUrl; } catch (e) { await sleep(300); }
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
  await S('Runtime.enable'); await S('Page.enable');
  await S('Page.navigate', { url: URL });
  const ev = async (expr) => {
    const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true });
    if (r.exceptionDetails) return 'EXC ' + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
    return r.result && r.result.value;
  };
  await sleep(1500);
  await ev(`(function(){ window.xf.gameInfo={projectId:'tianqi001',playerId:'p1'};
    var rt=window.cr_createRuntime({exportType:'html5',isMiniGame:false}); window.xfruntime=rt;
    rt.requestProjectData&&rt.requestProjectData(); })()`);
  for (let i = 0; i < 130; i++) {
    await sleep(3000);
    const st = await ev('(function(){var rt=window.xfruntime;return (rt&&rt.running_layout&&rt.running_layout.name)||"";})()');
    if (st && st.indexOf('EXC') !== 0 && st) { console.log('layout', st); break; }
    if (i % 10 === 9) console.log('waiting', (i + 1) * 3 + 's');
  }
  await sleep(2000);
  console.log('PLUGIN', await ev(`(function(){
    var rt=window.xfruntime, list=rt.types_by_index||[], t=null;
    for(var i=0;i<list.length;i++){ if(list[i]&&list[i].name==='关闭天启勋章商店'){ t=list[i]; break; } }
    if(!t) return 'type missing';
    var p=t.plugin;
    return JSON.stringify({drama:typeof window.drama, plugin:!!p,
      onClickedFromPlugin:!!(p&&p.cnds&&p.cnds.OnClicked),
      trigger:typeof rt.trigger});
  })()`));
  // 先造「别的界面」的 4 个图标，再开兑换界面
  console.log('PRE', await ev(`(function(){
    var rt=window.xfruntime, list=rt.types_by_index||[];
    var lay=rt.running_layout.layers.filter(function(l){return l.name==='功能界面放置';})[0];
    var N=['高级摇摇果实','超级摇摇果实','天赋增强精华','性格改造卡'], X=[413,558,703,848], out=[];
    for(var i=0;i<4;i++){ var t=null; for(var k=0;k<list.length;k++){ if(list[k]&&list[k].name===N[i]){t=list[k];break;} }
      var o=rt.createInstance(t,lay,X[i],205); out.push(o?[o.x,o.y,o.width,o.height].join(','):'null'); }
    return out.join(' | ');
  })()`));
  await sleep(800);
  await ev(`(function(){ window.c2_callFunction('功能界面创建',['天启勋章商店']); })()`);
  await sleep(2000);
  console.log('AFTER', await ev(`(function(){
    var rt=window.xfruntime, list=rt.types_by_index||[], out=[];
    var N=['高级摇摇果实','超级摇摇果实','天赋增强精华','性格改造卡','寒冰公主亚比蛋','天启勋章兑换界面'];
    for(var i=0;i<list.length;i++){var t=list[i]; if(!t||!t.instances||N.indexOf(t.name)<0) continue;
      for(var j=0;j<t.instances.length;j++){var o=t.instances[j]; if(!o||o.isDestroyed) continue;
        out.push(t.name+' @'+o.x.toFixed(1)+','+o.y.toFixed(1)+' '+o.width.toFixed(1)+'x'+o.height.toFixed(1)+(o.__tqExOwn?' OWN':''));}}
    return out.join('\\n');
  })()`));
  proc.kill(); process.exit(0);
})().catch(e => { console.error(e); proc.kill(); process.exit(1); });
