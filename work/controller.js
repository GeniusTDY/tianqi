const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const RUN = path.join(__dirname, 'runtime');
const LOGS = path.join(RUN, 'logs');
fs.mkdirSync(LOGS, { recursive: true });
const PROFILE = path.join(RUN, 'chromeprof');
fs.mkdirSync(PROFILE, { recursive: true });
for (const f of ['SingletonLock', 'SingletonSocket', 'SingletonCookie']) {
  try { fs.unlinkSync(path.join(PROFILE, f)); } catch (e) {}
}

function findChrome() {
  if (process.env.CHROME_BIN && fs.existsSync(process.env.CHROME_BIN)) return process.env.CHROME_BIN;
  const local = path.join(__dirname, 'env', 'chrome', 'chrome-linux64', 'chrome');
  if (fs.existsSync(local)) return local;
  const cacheRoot = '/root/.cache/puppeteer/chrome';
  if (fs.existsSync(cacheRoot)) {
    for (const d of fs.readdirSync(cacheRoot)) {
      const c = path.join(cacheRoot, d, 'chrome-linux64', 'chrome');
      if (fs.existsSync(c)) return c;
    }
  }
  for (const c of ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome']) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error('Chrome binary not found');
}
const CHROME = findChrome();

const errFd = fs.openSync(path.join(LOGS, 'chrome_err.log'), 'w');
const proc = spawn(CHROME, [
  '--headless=new', '--remote-debugging-port=9224', '--no-sandbox', '--disable-dev-shm-usage',
  '--window-size=1200,700', '--mute-audio', '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
  '--no-proxy-server', '--user-data-dir=' + PROFILE
], { stdio: ['ignore', 'ignore', errFd] });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => fs.appendFileSync(path.join(LOGS, 'controller.log'), a.join(' ') + '\n');

(async () => {
  fs.writeFileSync(path.join(LOGS, 'controller.log'), '');
  try { fs.unlinkSync(path.join(RUN, 'ctrl_ready')); } catch (e) {}
  let wsUrl;
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch('http://127.0.0.1:9224/json/version');
      const j = await r.json();
      wsUrl = j.webSocketDebuggerUrl;
      if (wsUrl) break;
    } catch (e) {
      if (i % 10 === 0) log('wait', i, String(e));
      await sleep(200);
    }
  }
  log('wsUrl', wsUrl);
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  const eventHandlers = [];
  const send = (m, p = {}, s) => new Promise((res, rej) => {
    const i = ++id;
    pending.set(i, { res, rej });
    ws.send(JSON.stringify({ id: i, method: m, params: p, sessionId: s }));
  });
  await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result);
      return;
    }
    if (m.method === 'Page.javascriptDialogOpening') {
      log('DIALOG', JSON.stringify(m.params.message).slice(0, 100));
      send('Page.handleJavaScriptDialog', { accept: true }, m.sessionId).catch(() => {});
    }
    for (const h of eventHandlers) h(m);
  });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  await S('Runtime.enable');
  await S('Page.enable');
  await S('Network.enable');
  await S('Network.setCacheDisabled', { cacheDisabled: true });
  await S('Emulation.setDeviceMetricsOverride', { width: 1200, height: 700, deviceScaleFactor: 1, mobile: false });
  S('Page.navigate', { url: 'http://127.0.0.1:8098/index.html' }).catch(() => {});
  await sleep(2500);
  await S('Runtime.evaluate', { expression: `window.cr_createRuntime({projectDataUrl:'',exportType:'h5'})` });
  log('runtime created');
  for (let i = 0; i < 150; i++) {
    await sleep(2000);
    const q = await S('Runtime.evaluate', {
      expression: `JSON.stringify({layout:window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name,splash:window.xfruntime&&window.xfruntime.isSplashing,loading:window.xfruntime&&window.xfruntime.isloading,prog:window.xfruntime&&Math.round(window.xfruntime.progress||0)})`,
      returnByValue: true
    }).catch(() => ({ result: { value: '{}' } }));
    if (i % 5 === 0) log('boot', i * 2, q.result.value);
    if (q.result.value && /"layout":"(?!null)/.test(q.result.value) && /"splash":false/.test(q.result.value)) {
      log('READY', q.result.value);
      break;
    }
  }
  fs.writeFileSync(path.join(RUN, 'cmd.json'), JSON.stringify({ seq: 0, expr: '1+1' }));
  fs.writeFileSync(path.join(RUN, 'res.json'), JSON.stringify({ seq: 0, result: 'ready' }));
  fs.writeFileSync(path.join(RUN, 'seq'), '0');
  fs.writeFileSync(path.join(RUN, 'ctrl_ready'), '1');
  let seq = 0;
  setInterval(async () => {
    let cmd;
    try { cmd = JSON.parse(fs.readFileSync(path.join(RUN, 'cmd.json'), 'utf8')); } catch (e) { return; }
    if (!cmd || cmd.seq === seq) return;
    seq = cmd.seq;
    try {
      const r = await S('Runtime.evaluate', { expression: cmd.expr, returnByValue: true, awaitPromise: true });
      const out = { seq, result: r.result && r.result.value !== undefined ? r.result.value : (r.exceptionDetails || r) };
      if (cmd.shot) {
        await sleep(cmd.wait || 250);
        const sh = await S('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(cmd.shot, Buffer.from(sh.data, 'base64'));
        out.shot = cmd.shot;
      }
      fs.writeFileSync(path.join(RUN, 'res.json'), JSON.stringify(out));
    } catch (e) {
      fs.writeFileSync(path.join(RUN, 'res.json'), JSON.stringify({ seq, error: String(e) }));
    }
  }, 150);
})().catch(e => {
  log('FATAL', String(e));
  process.exit(1);
});
