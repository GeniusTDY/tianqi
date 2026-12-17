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
  p.on('console', m => { const t = m.text(); if (/STUB|登录|就绪|layout|加载/i.test(t)) console.log('C:', t.slice(0, 160)); });
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await new Promise(r => setTimeout(r, 45000));
  const pre = await p.evaluate(() => {
    const rt = window.xfruntime || {};
    let lay = rt.layouts;
    let names = null;
    if (lay && typeof lay.map === 'function') names = lay.map(l => l.name);
    else if (lay) names = Object.keys(lay).slice(0, 80);
    return {
      layout: rt.running_layout && rt.running_layout.name,
      isloading: rt.isloading, isXfLoading: rt.isXfLoading,
      progress: rt.progress, loadSections: rt.loadSections,
      layoutNames: names,
      tools: ['go_to_layout', 'startLayout', 'go_to_layout_by_name', 'createInstance'].map(k => k + ':' + typeof rt[k]),
    };
  });
  console.log('PRE', JSON.stringify(pre).slice(0, 1200));
  const res = await p.evaluate(() => {
    const rt = window.xfruntime;
    try {
      const arr = typeof rt.layouts.map === 'function' ? rt.layouts : Object.values(rt.layouts);
      const L = arr.find(l => l && l.name === '登录界面') || arr[0];
      if (rt.isloading) rt.isloading = false;
      if (typeof rt.go_to_layout === 'function') rt.go_to_layout(L);
      else if (typeof rt.startLayout === 'function') rt.startLayout(L);
      return 'called ' + (L && L.name);
    } catch (e) { return 'ERR ' + e.message; }
  });
  console.log('CALL', res);
  await new Promise(r => setTimeout(r, 10000));
  const post = await p.evaluate(() => {
    const rt = window.xfruntime || {};
    return {
      layout: rt.running_layout && rt.running_layout.name,
      layers: rt.running_layout ? rt.running_layout.layers.map(l => l.name + ':' + l.visible) : null,
    };
  });
  console.log('POST', JSON.stringify(post).slice(0, 900));
  await p.screenshot({ path: '/workspace/work/lv/boot5.png' });
  await b.close();
})();
