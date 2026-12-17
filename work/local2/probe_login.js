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
  for (let i = 0; i < 40; i++) {
    await sleep(5000);
    const s = await page.evaluate(() => { const rt = window.xfruntime; return rt && rt.running_layout ? rt.running_layout.name : null; }).catch(() => null);
    if (s) { console.log('layout', s, 'at', i * 5); break; }
  }
  const info = await page.evaluate(() => {
    const rt = window.xfruntime;
    const c = document.querySelector('canvas');
    const r = c && c.getBoundingClientRect();
    const out = [];
    for (const t of (rt.types_by_index || [])) {
      if (!t || !t.instances || !t.name) continue;
      for (const o of t.instances) {
        if (!o || o.isDestroyed || o.visible === false || o.visible === 0) continue;
        if (!o.layer || o.layer.visible === false) continue;
        out.push({ type: t.name, x: Math.round(o.x), y: Math.round(o.y), w: Math.round(o.width), h: Math.round(o.height), text: o.text ? String(o.text).slice(0, 12) : '' });
      }
    }
    const el = document.elementFromPoint(808, 533);
    return { canvas: r ? { l: r.left, t: r.top, w: r.width, h: r.height } : null, dpr: devicePixelRatio, hit: el ? el.tagName + '#' + el.id + '.' + el.className : null, n: out.length, list: out.slice(0, 6) };
  });
  console.log('INFO', JSON.stringify(info).slice(0, 2500));
  await page.screenshot({ path: '/workspace/work/local2/login.png' });
  await browser.close();
})();
