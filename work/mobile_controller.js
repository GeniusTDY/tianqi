const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const RUN = path.join(__dirname, 'runtime');
const LOGS = path.join(RUN, 'logs');
fs.mkdirSync(LOGS, { recursive: true });
const PROFILE = path.join(RUN, 'chromeprof_mobile');
fs.mkdirSync(PROFILE, { recursive: true });
for (const f of ['SingletonLock', 'SingletonSocket', 'SingletonCookie']) {
  try { fs.unlinkSync(path.join(PROFILE, f)); } catch (e) {}
}
const PORT = 9225;
const UA = process.env.MOBILE_UA || 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Mobile Safari/537.36';
const VW = Number(process.env.MOBILE_W || 915);
const VH = Number(process.env.MOBILE_H || 412);
const DPR = Number(process.env.MOBILE_DPR || 2.625);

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

const logFile = path.join(LOGS, 'mobile_controller.log');
fs.writeFileSync(logFile, '');
const log = (...a) => fs.appendFileSync(logFile, a.join(' ') + '\n');
const errFd = fs.openSync(path.join(LOGS, 'mobile_chrome_err.log'), 'w');
const proc = spawn(CHROME, [
  '--headless=new', '--remote-debugging-port=' + PORT, '--no-sandbox', '--disable-dev-shm-usage',
  '--window-size=' + VW + ',' + VH, '--mute-audio', '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
  '--no-proxy-server', '--user-data-dir=' + PROFILE, '--touch-events=enabled',
  '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding', '--disable-features=CalculateNativeWinOcclusion'
], { stdio: ['ignore', 'ignore', errFd] });
const sleep = ms => new Promise(r => setTimeout(r, ms));

let ws = null;
(async () => {
  try { fs.unlinkSync(path.join(RUN, 'mobile_ctrl_ready')); } catch (e) {}
  let wsUrl;
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch('http://127.0.0.1:' + PORT + '/json/version');
      const j = await r.json();
      wsUrl = j.webSocketDebuggerUrl;
      if (wsUrl) break;
    } catch (e) { await sleep(200); }
  }
  log('wsUrl', wsUrl);
  ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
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
      send('Page.handleJavaScriptDialog', { accept: true }, m.sessionId).catch(() => {});
    }
  });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  await S('Runtime.enable');
  await S('Page.enable');
  await S('Network.enable');
  await S('Network.setCacheDisabled', { cacheDisabled: true });
  await S('Network.setUserAgentOverride', { userAgent: UA, acceptLanguage: 'zh-CN,zh;q=0.9,en;q=0.8', platform: 'Linux armv8l' });
  await S('Emulation.setUserAgentOverride', { userAgent: UA, acceptLanguage: 'zh-CN,zh;q=0.9,en;q=0.8', platform: 'Linux armv8l' });
  await S('Emulation.setDeviceMetricsOverride', {
    width: VW, height: VH, deviceScaleFactor: DPR, mobile: true,
    screenWidth: VW, screenHeight: VH,
    screenOrientation: { type: 'landscapePrimary', angle: 90 },
    dontSetVisibleSize: false
  });
  await S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await S('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  S('Page.navigate', { url: 'http://127.0.0.1:8098/index.html' }).catch(() => {});
  await sleep(2500);
  try {
    await S('Runtime.evaluate', { expression: `window.cr_createRuntime({projectDataUrl:'',exportType:'h5'})` });
  } catch (e) { log('createRuntime err', String(e)); }
  log('runtime created');
  for (let i = 0; i < 150; i++) {
    await sleep(1500);
    const q = await S('Runtime.evaluate', {
      expression: `JSON.stringify({layout:window.xfruntime&&window.xfruntime.running_layout&&window.xfruntime.running_layout.name,splash:window.xfruntime&&window.xfruntime.isSplashing,prog:window.xfruntime&&Math.round(window.xfruntime.progress||0),ua:navigator.userAgent,isMobile:window.xfruntime&&window.xfruntime.isMobile,iw:innerWidth,ih:innerHeight,dpr:devicePixelRatio,touch:('ontouchstart' in window)})`,
      returnByValue: true
    }).catch(() => ({ result: { value: '{}' } }));
    const v = q && q.result && q.result.value || '{}';
    if (i % 3 === 0) log('boot', i, v);
    if (/"layout":"(?!null)/.test(v) && /"splash":false/.test(v)) { log('READY', v); break; }
  }
  fs.writeFileSync(path.join(RUN, 'mobile_ctrl_ready'), '1');
  log('ready file written');
  setInterval(() => {}, 60000);
})().catch(e => {
  log('FATAL', String(e && e.stack || e));
  process.exit(1);
});
const shutdown = () => { try { proc.kill('SIGTERM'); } catch (e) {} try { ws && ws.close(); } catch (e) {} process.exit(0); };
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
process.on('exit', () => { try { proc.kill('SIGTERM'); } catch (e) {} });
