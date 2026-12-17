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
  p.on('console', m => { const t = m.text(); if (/加载失败|STUB|登录|Error/i.test(t)) console.log('C:', t.slice(0, 200)); });
  p.on('pageerror', e => console.log('ERR:', String(e).slice(0, 300)));
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  for (let i = 0; i < 60; i++) {
    await new Promise(r => setTimeout(r, 5000));
    const st = await p.evaluate(() => {
      const rt = window.xfruntime || {};
      return {
        pr: rt.progress === undefined ? null : Math.round(rt.progress * 10) / 10,
        loading: rt.isloading,
        layout: rt.running_layout ? rt.running_layout.name : null,
      };
    });
    console.log((i + 1) * 5 + 's', JSON.stringify(st));
    if (st.layout) break;
  }
  await p.screenshot({ path: '/workspace/work/lv/boot6.png' });
  await b.close();
})();
