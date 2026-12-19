/* 极简 CDP 驱动（无 puppeteer 依赖） */
const { spawn } = require('child_process');
const fs = require('fs');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function open(opts = {}) {
  const port = opts.port || 9333, width = 1200, height = 700;
  const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, '--no-sandbox',
    '--disable-dev-shm-usage', `--window-size=${width},${height}`, '--mute-audio',
    '--enable-unsafe-swiftshader', '--use-angle=swiftshader', `--user-data-dir=/tmp/rtprof-${port}`],
    { stdio: ['ignore', 'pipe', 'pipe'] });
  proc.stderr.on('data', () => {});
  let wsUrl = null;
  for (let i = 0; i < 60 && !wsUrl; i++) {
    try { wsUrl = (await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl; }
    catch (e) { await sleep(300); }
  }
  if (!wsUrl) { proc.kill(); throw new Error('chrome not ready'); }
  const ws = new WebSocket(wsUrl);
  let id = 0; const pending = new Map(); const logs = []; const listeners = {};
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.method && listeners[m.method]) for (const f of listeners[m.method]) { try { f(m.params); } catch (e) {} }
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); return; }
    if (m.method === 'Runtime.consoleAPICalled') {
      const t = (m.params.args || []).map(a => a.value !== undefined ? a.value : a.description).join(' ');
      if (t) logs.push(t);
    }
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      logs.push('EXC ' + ((d.exception && (d.exception.description || d.exception.value)) || d.text));
    }
  });
  await new Promise(r => ws.addEventListener('open', r));
  const send = (method, params = {}, sid) => new Promise((res, rej) => {
    const mid = ++id; pending.set(mid, { res, rej });
    ws.send(JSON.stringify({ id: mid, method, params, sessionId: sid }));
  });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  await S('Runtime.enable'); await S('Page.enable');
  try { await S('Network.enable'); await S('Network.setCacheDisabled', { cacheDisabled: true }); } catch (e) {}
  await S('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await S('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__alerts=[];window.alert=function(m){window.__alerts.push(String(m));};' });
  listeners['Page.javascriptDialogOpening'] = [(p) => { logs.push('DIALOG ' + p.type + ': ' + p.message); S('Page.handleJavaScriptDialog', { accept: true, promptText: '' }).catch(() => {}); }];
  const evaluate = async (expr) => {
    const r = await S('Runtime.evaluate', { expression: `(function(){try{return (${expr});}catch(e){return 'ERR '+e.message;}})()`, returnByValue: true, awaitPromise: true });
    return r.exceptionDetails ? 'THROW ' : r.result.value;
  };
  const b = {
    S, evaluate, logs, sleep,
    navigate: async (u) => { await S('Page.navigate', { url: u }); },
    shot: async (p) => { const s = await S('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(p, Buffer.from(s.data, 'base64')); },
    map: async () => JSON.parse(await evaluate(`JSON.stringify((function(){var c=window.xfruntime.canvas,r=c.getBoundingClientRect();return {left:r.left,top:r.top,w:r.width,h:r.height,gw:1200,gh:700};})())`)),
    clickGame: async (gx, gy, settle = 250) => {
      const m = await b.map();
      const px = m.left + gx * (m.w / m.gw), py = m.top + gy * (m.h / m.gh);
      await S('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px, y: py, button: 'none' });
      await sleep(60);
      await S('Input.dispatchMouseEvent', { type: 'mousePressed', x: px, y: py, button: 'left', clickCount: 1 });
      await sleep(60);
      await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: px, y: py, button: 'left', clickCount: 1 });
      await sleep(settle);
    },
    moveGame: async (gx, gy) => { const m = await b.map(); await S('Input.dispatchMouseEvent', { type: 'mouseMoved', x: m.left + gx, y: m.top + gy, button: 'none' }); },
    fixBBoxes: async () => await evaluate(`(function(){var lay=window.xfruntime.running_layout,n=0;lay.layers.forEach(function(L){(L.instances||[]).forEach(function(o){if(o&&!o.isDestroyed&&typeof o.update_bbox==='function'){try{o.bbox_changed=true;o.update_bbox();n++;}catch(e){}}});});return n;})()`),
    waitFor: async (expr, ms = 120000, step = 1500) => {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) { const v = await evaluate(expr); if (v) return v; await sleep(step); }
      return null;
    },
    close: async () => { try { ws.close(); } catch (e) {} proc.kill(); }
  };
  return b;
}
module.exports = { open };
