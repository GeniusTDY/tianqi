const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const ORIGIN = 'http://127.0.0.1:8081';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const layOf = page => page.evaluate(() => { const rt = window.xfruntime; return rt && rt.running_layout ? rt.running_layout.name : null; }).catch(() => null);

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 300000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 700 });
  await page.evaluateOnNewDocument(() => { window.xf = window.xf || {}; window.xf.gameInfo = { projectId: 'tianqi001', playerId: 'p1' }; });
  await page.goto(ORIGIN + '/index.html', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  for (let i = 0; i < 40; i++) { await sleep(5000); if (await layOf(page)) break; }
  await sleep(2000);
  await page.evaluate(() => { const rt = window.xfruntime; rt.changelayout = rt.layouts['我的家园']; });
  await sleep(9000);
  console.log('HOME', await layOf(page));

  // 直接隐藏更新公告（测试用，不改游戏逻辑）
  const hid = await page.evaluate(() => {
    const rt = window.xfruntime;
    let n = 0;
    for (const t of (rt.types_by_index || [])) {
      if (!t || !t.instances || !t.name) continue;
      if (!/版本更新/.test(t.name)) continue;
      for (const o of t.instances) { if (o && !o.isDestroyed) { o.visible = false; n++; } }
    }
    return n;
  });
  console.log('HIDE', hid);
  await sleep(1500);
  await page.screenshot({ path: '/workspace/work/local2/home3.png' });

  const list = await page.evaluate(() => {
    const rt = window.xfruntime;
    const out = [];
    for (const t of (rt.types_by_index || [])) {
      if (!t || !t.instances || !t.name) continue;
      for (const o of t.instances) {
        if (!o || o.isDestroyed || o.visible === false || o.visible === 0) continue;
        if (!o.layer || o.layer.visible === false) continue;
        if (o.y < 520) continue;
        out.push({ type: t.name, x: Math.round(o.x), y: Math.round(o.y), w: Math.round(o.width), h: Math.round(o.height) });
      }
    }
    return out;
  });
  console.log('BOTTOM', JSON.stringify(list).slice(0, 1800));
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
