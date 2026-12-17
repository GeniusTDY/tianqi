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
}, src.source || src).catch(() => null);

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 300000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 700 });
  page.on('pageerror', e => { if (!/frames/.test(e.message)) console.log('ERR', e.message.slice(0, 100)); });
  await page.evaluateOnNewDocument(() => { window.xf = window.xf || {}; window.xf.gameInfo = { projectId: 'tianqi001', playerId: 'p1' }; });
  await page.goto(ORIGIN + '/index.html', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  for (let i = 0; i < 40; i++) { await sleep(5000); if (await layOf(page)) break; }
  await sleep(2500);
  const cl = await findBtn(page, '版本更新按钮关闭');
  if (cl) { await page.mouse.click(cl.x, cl.y); await sleep(1200); }
  for (let k = 0; k < 8; k++) {
    const b = await findBtn(page, '账号登录按钮');
    if (!b) break;
    await page.mouse.click(b.x, b.y);
    await sleep(4000);
    const l = await layOf(page);
    console.log('login', k, l);
    if (l && l !== '登录界面') break;
  }
  // 等在加载界面时强行切到家园
  for (let i = 0; i < 12; i++) {
    const l = await layOf(page);
    if (i % 3 === 0) console.log('cur', l);
    if (l === '加载界面') break;
    await sleep(3000);
  }
  const r = await page.evaluate(() => {
    const rt = window.xfruntime;
    const t = rt.layouts && rt.layouts['我的家园'];
    if (!t) return 'no layout';
    rt.changelayout = t;
    return 'set';
  });
  console.log('SWITCH', r);
  await sleep(10000);
  console.log('AFTER', await layOf(page));
  await page.screenshot({ path: '/workspace/work/local2/home2.png' });
  const info = await page.evaluate(() => {
    const rt = window.xfruntime;
    const ts = rt.types_by_index || [];
    return { lay: rt.running_layout && rt.running_layout.name, n: ts.length };
  });
  console.log('INFO', JSON.stringify(info));
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
