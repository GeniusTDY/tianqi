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

const listVis = (page, src, ymin) => page.evaluate((s, ym) => {
  const rt = window.xfruntime;
  const re = new RegExp(s);
  const out = [];
  for (const t of (rt.types_by_index || [])) {
    if (!t || !t.instances || !t.name || !re.test(t.name)) continue;
    for (const o of t.instances) {
      if (!o || o.isDestroyed || o.visible === false || o.visible === 0) continue;
      if (!o.layer || o.layer.visible === false) continue;
      if (o.y < ym) continue;
      out.push({ type: t.name, x: Math.round(o.x), y: Math.round(o.y), w: Math.round(o.width), h: Math.round(o.height) });
    }
  }
  return out.slice(0, 30);
}, src, ymin);

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 1800000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 700 });
  page.on('console', m => { const t = m.text(); if (t.indexOf('[TQ]') === 0) console.log('PAGE', t.slice(0, 140)); });
  page.on('pageerror', e => { if (!/frames/.test(e.message)) console.log('ERR', e.message.slice(0, 120)); });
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
  while (Date.now() - t0 < 1700000) {
    if ((await layOf(page)) === '我的家园') break;
    await sleep(5000);
  }
  console.log('HOME', await layOf(page), 'in', Math.round((Date.now() - t0) / 1000), 's');
  await hideAnn();
  await page.screenshot({ path: '/workspace/work/local2/v_home.png' });

  console.log('BOTTOM', JSON.stringify(await listVis(page, '.', 560)));
  const bag = await clickTypeLike(page, '亚比背包');
  console.log('BAG', JSON.stringify(bag));
  await sleep(4000);
  await page.screenshot({ path: '/workspace/work/local2/v_bag.png' });
  console.log('BAGTYPES', JSON.stringify(await listVis(page, '道具|信息|资料|背包', 0)));
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
