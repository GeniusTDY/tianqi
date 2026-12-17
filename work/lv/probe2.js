const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = process.argv[2] || 'http://127.0.0.1:8083/index.html';
const OUT = process.argv[3] || '/workspace/work/lv/boot.png';

(async () => {
  const b = await puppeteer.launch({
    executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--window-size=1200,700', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1200, height: 700, deviceScaleFactor: 1 },
  });
  const p = await b.newPage();
  p.on('console', m => { const t = m.text(); if (/STUB|error|Error|登录/.test(t)) console.log('PAGE:', t.slice(0, 200)); });
  p.on('pageerror', e => console.log('PAGEERR:', String(e).slice(0, 200)));
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });

  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 5000));
    const st = await p.evaluate(() => {
      const rt = window.xfruntime;
      const pct = (document.querySelector('#tq-boot-pct') || {}).textContent || '';
      return {
        pct: pct.trim(),
        layout: rt && rt.running_layout ? rt.running_layout.name : null,
        loading: rt ? !!rt.isloading : null,
      };
    });
    console.log(i * 5 + 's', JSON.stringify(st));
    if (st.layout) break;
  }
  await p.screenshot({ path: OUT });
  const info = await p.evaluate(() => {
    const rt = window.xfruntime;
    return {
      layout: rt && rt.running_layout && rt.running_layout.name,
      layers: rt && rt.running_layout ? rt.running_layout.layers.map(l => [l.name, l.visible]) : null,
    };
  });
  console.log(JSON.stringify(info));
  await b.close();
})();
