const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = process.argv[2] || 'http://127.0.0.1:8083/index.html';
const TAG = process.argv[3] || 'x';
const SHOT = '/workspace/work/lv/' + TAG + '_';

const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 600000,
    args: ['--no-sandbox', '--disable-gpu', '--window-size=1200,700', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1200, height: 700, deviceScaleFactor: 1 },
  });
  const p = await b.newPage();
  p.on('console', m => { const t = m.text(); if (/游戏不需要登录|Go to layout|STUB|加载失败/.test(t)) console.log('C:', t.slice(0, 120)); });
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });

  async function waitLayout(name, maxMs) {
    const t0 = Date.now();
    while (Date.now() - t0 < maxMs) {
      await sleep(3000);
      let cur = null;
      try {
        cur = await p.evaluate(() => (window.xfruntime && window.xfruntime.running_layout) ? window.xfruntime.running_layout.name : null);
      } catch (e) { continue; }
      if (cur && (!name || cur === name)) return cur;
    }
    return null;
  }

  const lay1 = await waitLayout('登录界面', 190000);
  console.log('layout1', lay1);
  await p.screenshot({ path: SHOT + 'login.png' });

  // 登录层不可见导致点不到：临时打开可见性，并藏掉“版本更新”遮挡
  const fix = await p.evaluate(() => {
    const rt = window.xfruntime;
    const L = rt.running_layout;
    const out = [];
    L.layers.forEach(l => {
      if (l.name === '登录UI层' || l.name === '版本更新') { l.visible = true; out.push(l.name + ':on'); }
    });
    rt.types_by_index.forEach(t => {
      if (t && t.name === '版本更新' && t.instances) t.instances.forEach(i => { i.visible = false; });
    });
    return out;
  });
  console.log('fixlayers', JSON.stringify(fix));
  await sleep(1500);
  await p.screenshot({ path: SHOT + 'login2.png' });
  await p.mouse.click(808, 533);
  await sleep(2000);
  await p.screenshot({ path: SHOT + 'afterclick.png' });

  const lay2 = await waitLayout('我的家园', 120000);
  console.log('layout2', lay2);
  await p.screenshot({ path: SHOT + 'home.png' });

  await p.mouse.click(514, 633);
  await sleep(3000);
  await p.screenshot({ path: SHOT + 'mall.png' });

  const dump = await p.evaluate(() => {
    const rt = window.xfruntime;
    const names = ['商城背景框', '商品名称', '价格', '商品价格数字', '商品总价格数字', '货币符号', '购买按钮', '页数按钮'];
    const res = { layout: rt.running_layout && rt.running_layout.name, items: {} };
    rt.types_by_index.forEach(t => {
      if (!t || names.indexOf(t.name) < 0 || !t.instances) return;
      res.items[t.name] = t.instances.filter(i => !i.isDestroyed).map(i => ({
        x: Math.round(i.x * 100) / 100, y: Math.round(i.y * 100) / 100,
        l: Math.round(i.bbox.left * 100) / 100, t: Math.round(i.bbox.top * 100) / 100,
        vis: i.visible !== false,
      }));
    });
    return res;
  });
  console.log('DUMP', JSON.stringify(dump));
  await b.close();
})();
