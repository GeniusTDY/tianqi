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

  const keys = await page.evaluate(() => {
    const rt = window.xfruntime;
    const out = {};
    for (const k in rt) { if (/mouse|touch|input|click|pointer|key/i.test(k)) { try { out[k] = typeof rt[k]; } catch (e) {} } }
    return { keys: out, hasGo: typeof rt.go_to_layout, hasGo2: typeof rt.go_to_layout_by_name, layoutsType: typeof rt.layouts, isArr: Array.isArray(rt.layouts), layoutKeys: rt.layouts ? Object.keys(rt.layouts).slice(0,8) : null };
  });
  console.log('RT', JSON.stringify(keys));

  const r = await page.evaluate(() => {
    const rt = window.xfruntime;
    try {
      let tgt = null;
      if (Array.isArray(rt.layouts)) tgt = rt.layouts.find(l => l && l.name === '我的家园');
      else if (rt.layouts) tgt = rt.layouts['我的家园'] || (rt.layoutsByName && rt.layoutsByName['我的家园']);
      if (!tgt && typeof rt.getLayoutByName === 'function') tgt = rt.getLayoutByName('我的家园');
      if (!tgt) return 'no layout';
      rt.go_to_layout(tgt);
      return 'ok';
    } catch (e) { return 'err:' + e.message; }
  });
  console.log('GOTO', r);
  await sleep(6000);
  const after = await page.evaluate(() => { const rt = window.xfruntime; return { lay: rt.running_layout && rt.running_layout.name, n: rt.types_by_index.length }; });
  console.log('AFTER', JSON.stringify(after));
  await page.screenshot({ path: '/workspace/work/local2/goto.png' });
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
