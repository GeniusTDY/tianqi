const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const ORIGIN = 'http://127.0.0.1:8081';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const layOf = page => page.evaluate(() => { const rt = window.xfruntime; return rt && rt.running_layout ? rt.running_layout.name : null; }).catch(() => null);

const visList = (page, ymin) => page.evaluate((ym) => {
  const rt = window.xfruntime;
  const out = [];
  for (const t of (rt.types_by_index || [])) {
    if (!t || !t.instances || !t.name) continue;
    for (const o of t.instances) {
      if (!o || o.isDestroyed || o.visible === false || o.visible === 0) continue;
      if (!o.layer || o.layer.visible === false) continue;
      if (o.y < ym) continue;
      out.push({ type: t.name, x: Math.round(o.x), y: Math.round(o.y), w: Math.round(o.width), h: Math.round(o.height) });
    }
  }
  return out;
}, ymin).catch(() => []);

async function clickType(page, name) {
  const b = await page.evaluate((n) => {
    const rt = window.xfruntime;
    for (const t of (rt.types_by_index || [])) {
      if (!t || !t.instances || t.name !== n) continue;
      for (const o of t.instances) {
        if (!o || o.isDestroyed || o.visible === false || o.visible === 0) continue;
        if (!o.layer || o.layer.visible === false) continue;
        const hx = typeof o.hotspotX === 'number' ? o.hotspotX : 0.5;
        const hy = typeof o.hotspotY === 'number' ? o.hotspotY : 0.5;
        return { x: Math.round(o.x + (0.5 - hx) * o.width), y: Math.round(o.y + (0.5 - hy) * o.height) };
      }
    }
    return null;
  }, name).catch(() => null);
  if (b) await page.mouse.click(b.x, b.y);
  return b;
}

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 600000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 700 });
  await page.evaluateOnNewDocument(() => { window.xf = window.xf || {}; window.xf.gameInfo = { projectId: 'tianqi001', playerId: 'p1' }; });
  await page.goto(ORIGIN + '/index.html', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  for (let i = 0; i < 40; i++) { await sleep(5000); if (await layOf(page)) break; }
  await sleep(2500);
  await page.evaluate(() => {
    const rt = window.xfruntime;
    for (const t of (rt.types_by_index || [])) {
      if (!t || !t.name || !/版本更新/.test(t.name)) continue;
      for (const o of (t.instances || [])) if (o && !o.isDestroyed) o.visible = false;
    }
  });
  for (let k = 0; k < 10; k++) {
    const l = await layOf(page);
    if (l !== '登录界面') break;
    const b = await clickType(page, '账号登录按钮');
    if (!b) break;
    await sleep(3500);
  }
  const t0 = Date.now();
  while (Date.now() - t0 < 480000) {
    const l = await layOf(page);
    if (l === '我的家园') break;
    await sleep(4000);
  }
  console.log('HOME', await layOf(page));
  await page.screenshot({ path: '/workspace/work/local2/home631.png' });
  const bottom = await visList(page, 560);
  console.log('BOTTOM', JSON.stringify(bottom).slice(0, 1600));
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
