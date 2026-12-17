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
  page.on('pageerror', e => { if (!/frames/.test(e.message)) console.log('ERR', e.message.slice(0, 120)); });
  await page.evaluateOnNewDocument(() => { window.xf = window.xf || {}; window.xf.gameInfo = { projectId: 'tianqi001', playerId: 'p1' }; });
  await page.goto(ORIGIN + '/index.html', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  for (let i = 0; i < 40; i++) { await sleep(5000); if (await layOf(page)) break; }
  await sleep(2500);

  const hid = await page.evaluate(() => {
    const rt = window.xfruntime;
    let n = 0;
    for (const t of (rt.types_by_index || [])) {
      if (!t || !t.name || !/版本更新/.test(t.name)) continue;
      for (const o of (t.instances || [])) if (o && !o.isDestroyed) { o.visible = false; n++; }
    }
    return n;
  });
  console.log('HID', hid);
  await sleep(800);

  for (let k = 0; k < 10; k++) {
    const b = await page.evaluate(() => {
      const rt = window.xfruntime;
      for (const t of (rt.types_by_index || [])) {
        if (!t || t.name !== '账号登录按钮' || !t.instances) continue;
        for (const o of t.instances) {
          if (!o || o.isDestroyed || o.visible === false) continue;
          const hx = typeof o.hotspotX === 'number' ? o.hotspotX : 0.5;
          const hy = typeof o.hotspotY === 'number' ? o.hotspotY : 0.5;
          return { x: Math.round(o.x + (0.5 - hx) * o.width), y: Math.round(o.y + (0.5 - hy) * o.height) };
        }
      }
      return null;
    }).catch(() => null);
    if (!b) { console.log('no login btn'); break; }
    await page.mouse.click(b.x, b.y);
    await sleep(4000);
    const l = await layOf(page);
    console.log('try', k, l);
    if (l === '我的家园') break;
  }
  for (let i = 0; i < 20; i++) {
    await sleep(4000);
    const l = await layOf(page);
    if (i % 2 === 0) console.log('w', i, l);
    if (l === '我的家园') break;
  }
  console.log('END', await layOf(page));
  await page.screenshot({ path: '/workspace/work/local2/login3.png' });
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
