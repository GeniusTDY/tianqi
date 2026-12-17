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
  await page.evaluateOnNewDocument(() => { window.xf = window.xf || {}; window.xf.gameInfo = { projectId: 'tianqi001', playerId: 'p1' }; });
  await page.goto(ORIGIN + '/index.html', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  for (let i = 0; i < 40; i++) { await sleep(5000); const l = await page.evaluate(() => { const rt = window.xfruntime; return rt && rt.running_layout ? rt.running_layout.name : null; }).catch(() => null); if (l) break; }

  const dump = await page.evaluate(() => {
    const rt = window.xfruntime;
    const ks = Object.keys(rt);
    return { n: ks.length, keys: ks.filter(k => !/^_/.test(k)).slice(0, 120) };
  });
  console.log('KEYS', JSON.stringify(dump));

  // 尝试直接切到「我的家园」
  const go = await page.evaluate(() => {
    const rt = window.xfruntime;
    if (!rt.layouts || !rt.layouts['我的家园']) return 'no layout';
    rt.changelayout = rt.layouts['我的家园'];
    return 'set';
  });
  console.log('GOTO', go);
  await sleep(8000);
  console.log('AFTER', JSON.stringify(await page.evaluate(() => { const rt = window.xfruntime; return { lay: rt.running_layout && rt.running_layout.name }; })));
  await page.screenshot({ path: '/workspace/work/local2/goto2.png' });

  // 再试一次点击：点一下屏幕中央，看 had_a_click 是否变化
  const before = await page.evaluate(() => ({ c: window.xfruntime.had_a_click, u: window.xfruntime.isInUserInputEvent }));
  await page.mouse.click(600, 400);
  await sleep(300);
  const after = await page.evaluate(() => ({ c: window.xfruntime.had_a_click, u: window.xfruntime.isInUserInputEvent }));
  console.log('CLICKFLAG', JSON.stringify({ before, after }));
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
