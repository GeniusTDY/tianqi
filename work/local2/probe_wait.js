const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const ORIGIN = 'http://127.0.0.1:8081';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 300000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 700 });
  const hosts = {};
  page.on('request', r => { const u = new URL(r.url()); hosts[u.host] = (hosts[u.host] || 0) + 1; });
  await page.evaluateOnNewDocument(() => { window.xf = window.xf || {}; window.xf.gameInfo = { projectId: 'tianqi001', playerId: 'p1' }; });
  await page.goto(ORIGIN + '/index.html', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  for (let i = 0; i < 50; i++) {
    await sleep(5000);
    const s = await page.evaluate(() => { const rt = window.xfruntime; return rt ? { p: rt.progress, lay: rt.running_layout && rt.running_layout.name, splash: rt.isSplashing } : null; }).catch(() => null);
    if (s && s.lay) { console.log('READY', JSON.stringify(s), 'at', i * 5, 's'); break; }
    if (i % 6 === 0) console.log('t', i * 5, JSON.stringify(s));
  }
  console.log('HOSTS', JSON.stringify(hosts));
  await page.screenshot({ path: '/workspace/work/local2/boot2.png' });
  await browser.close();
})();
