const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = process.argv[2] || 'http://127.0.0.1:8083/index.html';

(async () => {
  const b = await puppeteer.launch({
    executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--window-size=1200,700', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1200, height: 700, deviceScaleFactor: 1 },
  });
  const p = await b.newPage();
  const errs = new Set();
  p.on('response', r => { if (r.status() >= 400) errs.add(r.status() + ' ' + r.url().replace('http://127.0.0.1:8083', '')); });
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await new Promise(r => setTimeout(r, 120000));
  console.log('--- 404/错误资源:'); [...errs].slice(0, 20).forEach(x => console.log('  ', x));
  const st = await p.evaluate(() => {
    const rt = window.xfruntime || {};
    const out = {
      layout: rt.running_layout && rt.running_layout.name,
      isloading: rt.isloading,
      rtKeys: Object.keys(rt).filter(k => /load|status|start|boot|ready|progress/i.test(k)),
      gameInfo: window.xf && window.xf.gameInfo ? Object.keys(window.xf.gameInfo).slice(0, 15) : null,
      loginStatus: window.xf && window.xf.EvkLogin ? window.xf.EvkLogin.loginStatus : null,
      sdkStatus: window.xf && window.xf.EvkLogin ? window.xf.EvkLogin.sdkStatus : null,
      overlays: [...document.querySelectorAll('div')].filter(d => d.offsetParent && d.innerText && d.innerText.trim()).slice(0, 8).map(d => (d.id || d.className || 'div') + ':' + d.innerText.trim().slice(0, 40)),
      loops: rt.loops ? Object.keys(rt.loops).length : null,
    };
    if (rt.assetManager) out.assets = Object.keys(rt.assetManager).slice(0, 15);
    return out;
  });
  console.log(JSON.stringify(st, null, 1));
  await p.screenshot({ path: '/workspace/work/lv/boot3.png' });
  await b.close();
})();
