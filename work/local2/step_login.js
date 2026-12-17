const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const ORIGIN = 'http://127.0.0.1:8081';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function bootAndLogin(page) {
  await page.goto(ORIGIN + '/index.html', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  for (let i = 0; i < 40; i++) { await sleep(5000); const l = await page.evaluate(() => { const rt = window.xfruntime; return rt && rt.running_layout ? rt.running_layout.name : null; }).catch(() => null); if (l) break; }
  await sleep(2500);
  const btn = async re => page.evaluate((src) => {
    const rt = window.xfruntime;
    if (!rt || !rt.types_by_index) return null;
    const re2 = new RegExp(src);
    for (const t of rt.types_by_index) {
      if (!t || !t.instances || !t.name || !re2.test(t.name)) continue;
      for (const o of t.instances) {
        if (!o || o.isDestroyed || o.visible === false || o.visible === 0) continue;
        if (!o.layer || o.layer.visible === false) continue;
        const hx = typeof o.hotspotX === 'number' ? o.hotspotX : 0.5;
        const hy = typeof o.hotspotY === 'number' ? o.hotspotY : 0.5;
        return { type: t.name, x: Math.round(o.x + (0.5 - hx) * o.width), y: Math.round(o.y + (0.5 - hy) * o.height) };
      }
    }
    return null;
  }, re.source).catch(() => null);
  const cl = await btn(/版本更新按钮关闭/);
  if (cl) { await page.mouse.click(cl.x, cl.y); await sleep(1500); }
  for (let k = 0; k < 10; k++) {
    const l0 = await btn(/账号登录按钮/);
    if (!l0) break;
    await page.mouse.click(l0.x, l0.y);
    await sleep(4500);
    const now = await page.evaluate(() => { const rt = window.xfruntime; return rt && rt.running_layout ? rt.running_layout.name : null; }).catch(() => null);
    console.log('clicklogin', k, now);
    if (now && now !== '登录界面') break;
    const cl = await btn(/版本更新按钮关闭/);
    if (cl) { await page.mouse.click(cl.x, cl.y); await sleep(800); }
  }
  for (let i = 0; i < 40; i++) {
    await sleep(4000);
    const l = await page.evaluate(() => { const rt = window.xfruntime; return rt && rt.running_layout ? rt.running_layout.name : null; }).catch(() => null);
    if (l === '我的家园') return l;
    if (i % 3 === 0) console.log('wait', i, l);
  }
  return await page.evaluate(() => { const rt = window.xfruntime; return rt && rt.running_layout && rt.running_layout.name; });
}

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 300000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 700 });
  page.on('console', m => { const t = m.text(); if (t.indexOf('[TQ]') === 0) console.log('PAGE', t.slice(0, 140)); });
  page.on('request', r => { const u = r.url(); if (u.indexOf('127.0.0.1:8081') < 0) console.log('REQ', r.resourceType(), u.slice(0, 100)); });
  page.on('requestfailed', r => { const u = r.url(); if (u.indexOf('127.0.0.1:8081') < 0) console.log('REQFAIL', u.slice(0, 90), (r.failure()||{}).errorText); });
  page.on('response', r => { const u = r.url(); if (r.status() >= 400) console.log('HTTP', r.status(), u.slice(0, 90)); });
  await page.evaluateOnNewDocument(() => { window.xf = window.xf || {}; window.xf.gameInfo = { projectId: 'tianqi001', playerId: 'p1' }; });
  console.log('LAY', await bootAndLogin(page));
  await page.screenshot({ path: '/workspace/work/local2/home.png' });
  const tg = await page.evaluate(() => {
    const rt = window.xfruntime;
    const out = [];
    for (const t of (rt.types_by_index || [])) {
      if (!t || !t.instances || !t.name) continue;
      if (!/亚比|背包|道具|物品/.test(t.name)) continue;
      for (const o of t.instances) {
        if (!o || o.isDestroyed || o.visible === false || o.visible === 0) continue;
        if (!o.layer || o.layer.visible === false) continue;
        out.push({ type: t.name, x: Math.round(o.x), y: Math.round(o.y), w: Math.round(o.width), h: Math.round(o.height) });
      }
    }
    return out.slice(0, 30);
  });
  console.log('TARGETS', JSON.stringify(tg));
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
