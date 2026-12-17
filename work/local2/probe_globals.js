const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const ORIGIN = 'http://127.0.0.1:8081';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 300000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 700 });
  const failed = [];
  page.on('requestfailed', r => failed.push(r.url().split('/').pop() + ':' + (r.failure() || {}).errorText));
  page.on('pageerror', e => console.log('ERR', e.message.slice(0, 160)));
  page.on('console', m => { const t = m.text(); if (t.indexOf('[TQ]') !== 0) console.log('C', t.slice(0, 140)); });
  await page.evaluateOnNewDocument(() => { window.xf = window.xf || {}; window.xf.gameInfo = { projectId: 'tianqi001', playerId: 'p1' }; });
  await page.goto(ORIGIN + '/index.html', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(e => console.log('goto', e.message));
  await sleep(25000);
  const st = await page.evaluate(() => ({
    rt: typeof window.xfruntime, C2: typeof window.C2, cr: typeof window.cr_createRuntime,
    canvas: !!document.querySelector('canvas'), scripts: document.scripts.length,
    boot: !!document.getElementById('tq-boot'), html: document.documentElement.className,
    lf: typeof window.localforage
  }));
  console.log('STATE', JSON.stringify(st), 'FAILED', JSON.stringify(failed.slice(0, 8)));
  await browser.close();
})();
