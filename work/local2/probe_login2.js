const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const ORIGIN = 'http://127.0.0.1:8081';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const state = page => page.evaluate(() => {
  const rt = window.xfruntime;
  const ts = (rt && rt.types_by_index) || [];
  const vis = n => {
    const t = ts.find(x => x && x.name === n);
    if (!t || !t.instances) return null;
    for (const o of t.instances) {
      if (!o || o.isDestroyed || o.visible === false || o.visible === 0) continue;
      if (!o.layer || o.layer.visible === false) continue;
      const hx = typeof o.hotspotX === 'number' ? o.hotspotX : 0.5;
      const hy = typeof o.hotspotY === 'number' ? o.hotspotY : 0.5;
      return { x: Math.round(o.x), y: Math.round(o.y), w: Math.round(o.width), h: Math.round(o.height),
        cx: Math.round(o.x + (0.5 - hx) * o.width), cy: Math.round(o.y + (0.5 - hy) * o.height) };
    }
    return null;
  };
  return { lay: rt && rt.running_layout && rt.running_layout.name, ann: vis('版本更新公告'), close: vis('版本更新按钮关闭'), login: vis('账号登录按钮') };
}).catch(() => null);

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 300000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 700 });
  await page.evaluateOnNewDocument(() => { window.xf = window.xf || {}; window.xf.gameInfo = { projectId: 'tianqi001', playerId: 'p1' }; });
  await page.goto(ORIGIN + '/index.html', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  for (let i = 0; i < 40; i++) { await sleep(5000); const l = await page.evaluate(() => { const rt = window.xfruntime; return rt && rt.running_layout ? rt.running_layout.name : null; }).catch(() => null); if (l) break; }
  await sleep(3000);
  console.log('S0', JSON.stringify(await state(page)));
  await page.screenshot({ path: '/workspace/work/local2/l0.png' });

  let s = await state(page);
  if (s && s.close) {
    await page.mouse.click(s.close.cx, s.close.cy);
    await sleep(1500);
    console.log('S1 after close', JSON.stringify(await state(page)));
    await page.screenshot({ path: '/workspace/work/local2/l1.png' });
  }

  for (let k = 0; k < 5; k++) {
    s = await state(page);
    if (!s || s.lay !== '登录界面') break;
    if (!s.login) { console.log('no login btn'); break; }
    await page.mouse.click(s.login.cx, s.login.cy);
    await sleep(5000);
    console.log('S2 try', k, JSON.stringify(await state(page)));
  }
  await page.screenshot({ path: '/workspace/work/local2/l2.png' });
  console.log('FINAL', JSON.stringify(await state(page)));
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
