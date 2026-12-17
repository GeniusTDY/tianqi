const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = process.argv[2] || 'http://127.0.0.1:8083/index.html';

(async () => {
  const b = await puppeteer.launch({
    executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--window-size=1200,700', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1200, height: 700, deviceScaleFactor: 1 },
  });
  const p = await b.newPage();
  p.on('console', m => { const t = m.text(); if (/STUB|登录|就绪|layout/i.test(t)) console.log('C:', t.slice(0, 160)); });
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await new Promise(r => setTimeout(r, 90000));
  const pre = await p.evaluate(() => {
    const rt = window.xfruntime || {};
    return {
      layout: rt.running_layout && rt.running_layout.name,
      isloading: rt.isloading, isXfLoading: rt.isXfLoading, progress: rt.progress,
      layouts: rt.layouts ? rt.layouts.map(l => l.name) : null,
      hasGo: typeof rt.go_to_layout, hasStart: typeof rt.startLayout, hasGoLayout: typeof rt.go_to_layout_by_name,
    };
  });
  console.log('PRE', JSON.stringify(pre));
  const res = await p.evaluate(() => {
    const rt = window.xfruntime;
    try {
      if (rt.isloading) rt.isloading = false;
      const L = (rt.layouts || []).find(l => l.name === '登录界面') || rt.layouts[0];
      if (typeof rt.go_to_layout === 'function') rt.go_to_layout(L);
      else if (typeof rt.startLayout === 'function') rt.startLayout(L);
      return 'called ' + (L && L.name);
    } catch (e) { return 'ERR ' + e.message; }
  });
  console.log('CALL', res);
  await new Promise(r => setTimeout(r, 8000));
  const post = await p.evaluate(() => {
    const rt = window.xfruntime || {};
    return {
      layout: rt.running_layout && rt.running_layout.name,
      layers: rt.running_layout ? rt.running_layout.layers.map(l => l.name + ':' + l.visible) : null,
    };
  });
  console.log('POST', JSON.stringify(post));
  await p.screenshot({ path: '/workspace/work/lv/boot4.png' });
  await b.close();
})();
