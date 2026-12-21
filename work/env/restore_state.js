const fs = require('fs');
const path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ENV = __dirname;
const OUT = process.argv.find(a => a.startsWith('--shot=')) ? process.argv.find(a => a.startsWith('--shot=')).slice(7) : '/workspace/work/env_last.png';

(async () => {
  const list = await (await fetch('http://127.0.0.1:9224/json/list')).json();
  const t = list.find(x => x.type === 'page' && x.url.includes('index.html')) || list.find(x => x.type === 'page');
  if (!t) throw new Error('no page target');
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  let id = 0;
  const pend = new Map();
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  };
  await new Promise(r => ws.addEventListener('open', r));
  const send = (method, params = {}) => new Promise(r => {
    const i = ++id; pend.set(i, r);
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  const evalJS = async expr => {
    const m = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (m.error) throw new Error(JSON.stringify(m.error));
    if (m.result && m.result.exceptionDetails) throw new Error(JSON.stringify(m.result.exceptionDetails).slice(0, 400));
    return m.result && m.result.result ? m.result.result.value : undefined;
  };
  const click = async (x, y) => {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    await sleep(60);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
  };
  const layout = async () => {
    try { return await evalJS("(function(){var r=window.xfruntime;return (r&&r.running_layout&&r.running_layout.name)||'';})()") || ''; }
    catch (e) { return ''; }
  };

  await send('Runtime.enable');
  await send('Page.enable');

  const injectPath = path.join(ENV, 'inject_save.js');
  if (!fs.existsSync(injectPath)) {
    console.log('NO_SAVE_INJECT: env/inject_save.js 不存在，仅启动到登录界面');
    return;
  }

  let cur = await layout();
  if (cur !== '登录界面') {
    console.log('reloading page (current layout:', cur || 'booting', ')');
    await send('Page.reload', { ignoreCache: true });
    await sleep(2500);
    await evalJS("window.cr_createRuntime({projectDataUrl:'',exportType:'h5'})");
    for (let i = 0; i < 180; i++) {
      await sleep(1000);
      cur = await layout();
      if (cur === '登录界面' || cur === '我的家园') break;
    }
    if (cur !== '登录界面' && cur !== '我的家园') throw new Error('login screen not reached, layout=' + cur);
  }

  const inject = fs.readFileSync(injectPath, 'utf8');
  console.log('inject save:', await evalJS(inject));

  let loggedIn = false;
  for (let i = 0; i < 25; i++) {
    cur = await layout();
    if (cur === '我的家园') { loggedIn = true; break; }
    if (cur === '登录界面') {
      await click(1035, 138);
      await sleep(300);
      await click(808, 533);
    }
    await sleep(1800);
  }
  if (!loggedIn) throw new Error('failed to enter map, layout=' + (await layout()));
  console.log('entered map');
  await sleep(1000);

  const loadArrays = fs.readFileSync(path.join(ENV, 'load_runtime_arrays.js'), 'utf8');
  const arrRes = await evalJS(loadArrays);
  console.log('load arrays:', String(arrRes).slice(0, 200));

  await click(1079, 638); await sleep(1200);
  await click(864, 85); await sleep(900);
  await click(937, 325); await sleep(800);
  await click(967, 339); await sleep(1200);

  const info = await evalJS(`(function(){
    var rt=window.xfruntime, L=rt.running_layout, out=[];
    L.layers.forEach(function(l){(l.instances||[]).forEach(function(i){
      if([1511,1512,1514,1510,970].indexOf(i.type.index)>=0){
        out.push({id:i.type.index,x:i.x,y:i.y,text:i.layout&&i.layout.text});
      }
    });});
    return JSON.stringify(out);
  })()`);
  console.log('popup instances:', info);
  if (!/"id":1511/.test(info)) {
    const sh = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync('/workspace/work/env_restore_debug.png', Buffer.from(sh.result.data, 'base64'));
    throw new Error('fruit popup not found; debug screenshot saved');
  }

  await evalJS(`(function(){
    var rt=window.xfruntime, L=rt.running_layout;
    L.layers.forEach(function(l){
      (l.instances||[]).slice().forEach(function(i){
        if(['亚比道具物品说明','亚比道具物品名','亚比道具物品描述','使用道具小面板'].indexOf(i.type.name)>=0){
          try{rt.DestroyInstance(i);}catch(e){}
        }
      });
    });
    rt.redraw=true;
  })()`);
  await sleep(350);

  const sh = await send('Page.captureScreenshot', { format: 'png' });
  if (!sh.result || !sh.result.data) throw new Error('screenshot failed: ' + JSON.stringify(sh).slice(0, 200));
  fs.writeFileSync(OUT, Buffer.from(sh.result.data, 'base64'));
  console.log('RESTORED', 'screenshot=' + OUT, 'layout=' + (await layout()));
  ws.close();
})().catch(e => { console.error('RESTORE_FAILED', String(e)); process.exit(1); });
