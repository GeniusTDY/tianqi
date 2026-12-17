const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const ORIGIN = 'http://127.0.0.1:8081';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const layOf = page => page.evaluate(() => { const rt = window.xfruntime; return rt && rt.running_layout ? rt.running_layout.name : null; }).catch(() => null);
const findBtn = (page, src) => page.evaluate((s) => {
  const rt = window.xfruntime;
  if (!rt || !rt.types_by_index) return null;
  const re = new RegExp(s);
  for (const t of rt.types_by_index) {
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
}, src).catch(() => null);

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 300000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 700 });
  page.on('console', m => { const t = m.text(); if (t.indexOf('[TQ]') === 0) console.log('PAGE', t.slice(0, 140)); });
  await page.evaluateOnNewDocument(() => { window.xf = window.xf || {}; window.xf.gameInfo = { projectId: 'tianqi001', playerId: 'p1' }; });
  await page.goto(ORIGIN + '/index.html', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  for (let i = 0; i < 40; i++) { await sleep(5000); if (await layOf(page)) break; }
  await sleep(2000);
  // 关闭更新公告 → 登录（点不动就直接切布局）
  let c = await findBtn(page, '版本更新按钮关闭');
  if (c) { await page.mouse.click(c.x, c.y); await sleep(1000); }
  let logined = false;
  for (let k = 0; k < 6; k++) {
    const b = await findBtn(page, '账号登录按钮');
    if (!b) break;
    await page.mouse.click(b.x, b.y); await sleep(4000);
    const l = await layOf(page);
    if (l && l !== '登录界面') { logined = true; break; }
  }
  if (!logined) {
    await page.evaluate(() => { const rt = window.xfruntime; rt.changelayout = rt.layouts['我的家园']; });
    await sleep(8000);
  }
  for (let i = 0; i < 10 && (await layOf(page)) !== '我的家园'; i++) await sleep(2000);
  console.log('HOME', await layOf(page));
  c = await findBtn(page, '版本更新按钮关闭');
  if (c) { await page.mouse.click(c.x, c.y); await sleep(1200); }

  const bag = await findBtn(page, '^亚比背包$') || await findBtn(page, '亚比背包');
  console.log('BAGBTN', JSON.stringify(bag));
  if (bag) { await page.mouse.click(bag.x, bag.y); await sleep(3000); }
  await page.screenshot({ path: '/workspace/work/local2/bag631.png' });

  const dump = await page.evaluate(() => {
    const rt = window.xfruntime;
    const out = [];
    for (const t of (rt.types_by_index || [])) {
      if (!t || !t.instances || !t.name) continue;
      if (!/道具|背包|信息|资料|亚比/.test(t.name)) continue;
      for (const o of t.instances) {
        if (!o || o.isDestroyed || o.visible === false || o.visible === 0) continue;
        if (!o.layer || o.layer.visible === false) continue;
        out.push({ type: t.name, x: Math.round(o.x), y: Math.round(o.y), w: Math.round(o.width), h: Math.round(o.height) });
      }
    }
    return out.slice(0, 40);
  });
  console.log('DUMP', JSON.stringify(dump));
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
