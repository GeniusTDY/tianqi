const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = process.argv[2] || 'http://127.0.0.1:8083/index.html';

(async () => {
  const b = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--disable-gpu', '--window-size=1200,700', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1200, height: 700, deviceScaleFactor: 1 },
  });
  const p = await b.newPage();
  p.on('console', m => {
    const t = m.text();
    if (/加载|失败|Go to|STUB|登录|存档|Error/i.test(t)) console.log('C:', t.replace(/\n/g, ' ').slice(0, 180));
  });
  p.on('response', r => { if (r.status() >= 400) console.log('HTTP', r.status(), r.url().slice(-40)); });
  const t0 = Date.now();
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  let lastPr = -1;
  for (let i = 0; i < 100; i++) {
    await new Promise(r => setTimeout(r, 3000));
    let st;
    try {
      st = await p.evaluate(() => {
        const rt = window.xfruntime || {};
        return { pr: Math.round((rt.progress || 0) * 100) / 100, ld: !!rt.isloading, lay: rt.running_layout ? rt.running_layout.name : null };
      });
    } catch (e) { console.log(((Date.now() - t0) / 1000).toFixed(0) + 's BUSY'); continue; }
    if (st.pr !== lastPr || st.lay) {
      console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', JSON.stringify(st));
      lastPr = st.pr;
    }
    if (st.lay) break;
  }
  await p.screenshot({ path: '/workspace/work/lv/p9.png' });
  await b.close();
})();
