const puppeteer = require('puppeteer-core');

const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = process.argv[2] || 'http://127.0.0.1:8083/index.html';

(async () => {
  const b = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--window-size=1200,700', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1200, height: 700, deviceScaleFactor: 1 },
  });
  const p = await b.newPage();
  p.on('console', m => {
    const t = m.text();
    if (/\[STUB|error|Error|登录|就绪/.test(t)) console.log('PAGE:', t.slice(0, 300));
  });
  p.on('pageerror', e => console.log('PAGEERR:', String(e).slice(0, 300)));
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await new Promise(r => setTimeout(r, 15000));
  const info = await p.evaluate(() => {
    const out = {};
    out.rt = typeof window.xfruntime;
    out.rtKeys = window.xfruntime ? Object.keys(window.xfruntime).slice(0, 40) : null;
    out.xfKeys = window.xf ? Object.keys(window.xf).slice(0, 60) : null;
    out.layout = window.xfruntime && window.xfruntime.running_layout && window.xfruntime.running_layout.name;
    out.layers = window.xfruntime && window.xfruntime.running_layout
      ? window.xfruntime.running_layout.layers.map(l => [l.name, l.visible])
      : null;
    out.evk = window.xf && window.xf.EvkLogin ? (typeof window.xf.EvkLogin.start) : null;
    out.canvas = [...document.querySelectorAll('canvas')].map(c => [c.width, c.height, c.style.width, c.style.height]);
    return out;
  });
  console.log(JSON.stringify(info, null, 1));
  await p.screenshot({ path: '/workspace/work/lv/probe1.png' });
  await b.close();
})();
