const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const ORIGIN = 'http://127.0.0.1:8081';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const layOf = page => page.evaluate(() => { const rt = window.xfruntime; return rt && rt.running_layout ? rt.running_layout.name : null; }).catch(() => null);

const clickTypeLike = (page, src) => page.evaluate((s) => {
  const rt = window.xfruntime;
  const re = new RegExp(s);
  for (const t of (rt.types_by_index || [])) {
    if (!t || !t.instances || !t.name || !re.test(t.name)) continue;
    for (const o of t.instances) {
      if (!o || o.isDestroyed || o.visible === false || o.visible === 0) continue;
      if (!o.layer || o.layer.visible === false) continue;
      const hx = typeof o.hotspotX === 'number' ? o.hotspotX : 0.5;
      const hy = typeof o.hotspotY === 'number' ? o.hotspotY : 0.5;
      return { type: t.name, x: Math.round(o.x + (0.5 - hx) * o.width), y: Math.round(o.y + (0.5 - hy) * o.height) };
    }
  }
  return null;
}, src);

(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 3600000,
    userDataDir: '/tmp/chromeprof',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 700 });
  page.on('console', m => { const t = m.text(); if (t.indexOf('[TQ]') === 0) console.log('PAGE', t.slice(0, 140)); });
  await page.evaluateOnNewDocument(() => { window.xf = window.xf || {}; window.xf.gameInfo = { projectId: 'tianqi001', playerId: 'p1' }; });
  await page.goto(ORIGIN + '/index.html', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  for (let i = 0; i < 40; i++) { await sleep(5000); if (await layOf(page)) break; }
  await sleep(2500);

  const hideAnn = () => page.evaluate(() => {
    const rt = window.xfruntime;
    let n = 0;
    for (const t of (rt.types_by_index || [])) {
      if (!t || !t.name || !/版本更新/.test(t.name)) continue;
      for (const o of (t.instances || [])) if (o && !o.isDestroyed) { o.visible = false; n++; }
    }
    return n;
  });
  await hideAnn();
  for (let k = 0; k < 10; k++) {
    if ((await layOf(page)) !== '登录界面') break;
    const b = await clickTypeLike(page, '^账号登录按钮$');
    if (!b) break;
    await sleep(3500);
  }
  console.log('LOGIN', await layOf(page));

  const t0 = Date.now();
  let lastLog = 0;
  while (Date.now() - t0 < 2400000) {
    const l = await layOf(page);
    if (l === '我的家园') break;
    if (Date.now() - lastLog > 60000) { lastLog = Date.now(); console.log('wait', l, Math.round((Date.now() - t0) / 1000)); }
    await sleep(5000);
  }
  console.log('HOME', await layOf(page), Math.round((Date.now() - t0) / 1000), 's');
  await hideAnn();
  await sleep(1500);
  await page.screenshot({ path: '/workspace/work/local2/v_home.png' });

  const bag = await clickTypeLike(page, '^亚比背包$');
  console.log('BAG', JSON.stringify(bag));
  await sleep(4000);
  await page.screenshot({ path: '/workspace/work/local2/v_bag.png' });

  const tabs = await page.evaluate(() => {
    const rt = window.xfruntime;
    const out = [];
    for (const t of (rt.types_by_index || [])) {
      if (!t || !t.instances || !t.name) continue;
      if (!/道具|信息|资料|页码|换页/.test(t.name)) continue;
      for (const o of t.instances) {
        if (!o || o.isDestroyed || o.visible === false || o.visible === 0) continue;
        if (!o.layer || o.layer.visible === false) continue;
        out.push({ type: t.name, x: Math.round(o.x), y: Math.round(o.y), w: Math.round(o.width), h: Math.round(o.height) });
      }
    }
    return out.slice(0, 25);
  });
  console.log('TABS', JSON.stringify(tabs));

  const tab = await clickTypeLike(page, '^道具$');
  console.log('TAB', JSON.stringify(tab));
  await sleep(2500);
  await page.screenshot({ path: '/workspace/work/local2/v_item.png' });
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
