/* 极简 CDP 驱动：不依赖 puppeteer/playwright，用 Node 自带的 WebSocket。
   用法：
     const { open } = require('./cdp');
     const b = await open({ url, port, width, height, headless });
     await b.eval('1+1');
     await b.click(x, y);          // 页面 CSS 像素坐标
     await b.shot('/path.png');
     await b.close();
*/
const { spawn } = require('child_process');
const fs = require('fs');

const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function open(opts = {}) {
  const port = opts.port || 9333;
  const width = opts.width || 1200;
  const height = opts.height || 700;
  const args = [
    '--headless=new', `--remote-debugging-port=${port}`, '--no-sandbox',
    '--disable-dev-shm-usage', `--window-size=${width},${height}`, '--mute-audio',
    '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
    '--autoplay-policy=no-user-gesture-required',
    `--user-data-dir=${opts.profile || '/tmp/tqprof-' + port}`
  ];
  const proc = spawn(CHROME, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  proc.stderr.on('data', () => {});
  let wsUrl = null;
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/version`);
      wsUrl = (await r.json()).webSocketDebuggerUrl;
      break;
    } catch (e) { await sleep(300); }
  }
  if (!wsUrl) { proc.kill(); throw new Error('chrome not ready'); }

  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  const logs = [];
  const listeners = {};
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.method && listeners[m.method]) {
      for (const fn of listeners[m.method]) { try { fn(m.params); } catch (e) {} }
    }
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id); pending.delete(m.id);
      m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result);
      return;
    }
    if (m.method === 'Runtime.consoleAPICalled') {
      const txt = (m.params.args || []).map(a => a.value !== undefined ? a.value : a.description).join(' ');
      if (txt) { logs.push(txt); if (opts.verbose) console.log('CONSOLE:', txt.slice(0, 300)); }
    }
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      const t = (d.exception && (d.exception.description || d.exception.value)) || d.text;
      logs.push('EXC ' + t);
      if (opts.verbose) console.log('!! EXC:', String(t).slice(0, 400));
    }
  });
  await new Promise(r => ws.addEventListener('open', r));
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const msgId = ++id; pending.set(msgId, { res, rej });
    ws.send(JSON.stringify({ id: msgId, method, params, sessionId }));
  });

  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  await S('Runtime.enable'); await S('Page.enable');
  try { await S('Network.enable'); await S('Network.setCacheDisabled', { cacheDisabled: true }); } catch (e) {}
  await S('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await S('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.__alerts=[];window.alert=function(m){window.__alerts.push(String(m));};
             window.__errs=[];window.addEventListener('error',function(e){window.__errs.push(String(e.message));});`
  });

  /* 原生弹窗（alert/confirm/prompt）会阻塞渲染进程，导致所有 CDP 调用挂起：
     这里自动接受，并把文案记进 logs，便于发现“卡住”的真实原因。 */
  listeners['Page.javascriptDialogOpening'] = [(p) => {
    logs.push('DIALOG ' + p.type + ': ' + p.message);
    S('Page.handleJavaScriptDialog', { accept: true, promptText: '' }).catch(() => {});
  }];

  async function evaluate(expr) {
    const r = await S('Runtime.evaluate', {
      expression: `(function(){try{ return (${expr}); }catch(e){ return 'ERR '+e.message; }})()`,
      returnByValue: true, awaitPromise: true
    });
    if (r.exceptionDetails) return 'THROW ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description);
    return r.result.value;
  }

  async function shot(path) {
    const s = await S('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path, Buffer.from(s.data, 'base64'));
    return path;
  }

  async function click(x, y) {
    await S('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', clickCount: 0 });
    await sleep(60);
    await S('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await sleep(60);
    await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    await sleep(120);
  }

  async function moveTo(x, y) {
    await S('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
  }

  /* 触摸事件：引擎的「鼠标操作」插件在 isEnableTouch 时只认 touch 系列 */
  async function tap(x, y) {
    await S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
    await sleep(80);
    await S('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(120);
  }

  async function navigate(url) { await S('Page.navigate', { url }); }
  async function waitFor(expr, timeout = 120000, step = 1000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const v = await evaluate(expr);
      if (v) return v;
      await sleep(step);
    }
    return null;
  }

  async function close() { try { ws.close(); } catch (e) {} proc.kill(); }

  function on(method, fn) { (listeners[method] = listeners[method] || []).push(fn); }

  return { S, evaluate, eval: evaluate, shot, click, moveTo, tap, navigate, waitFor, close, logs, proc, sleep, on };
}

module.exports = { open };
