const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const ORIGIN = 'http://127.0.0.1:8081';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 300000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 700 });
  page.on('pageerror', e => console.log('ERR', e.message.slice(0, 120)));
  page.on('console', m => { const t = m.text(); if (t.indexOf('[TQ]') === 0 || /error/i.test(t)) console.log('C', t.slice(0, 140)); });
  await page.evaluateOnNewDocument(() => { window.xf = window.xf || {}; window.xf.gameInfo = { projectId: 'tianqi001', playerId: 'p1' }; });
  await page.goto(ORIGIN + '/index.html', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(e => console.log('goto', e.message));
  await sleep(35000);
  const st = await page.evaluate(() => {
    const c = document.querySelector('canvas');
    return { url: location.href, title: document.title, rt: typeof window.xfruntime, c2: typeof window._C2_rt,
      canvas: c ? { w: c.clientWidth, h: c.clientHeight, ow: c.width, oh: c.height, rect: c.getBoundingClientRect().toJSON() } : null,
      body: document.body.className };
  });
  console.log(JSON.stringify(st));
  await page.screenshot({ path: '/workspace/work/local2/boot.png' });
  await browser.close();
})();
