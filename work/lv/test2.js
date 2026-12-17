const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = process.argv[2] || 'http://127.0.0.1:8083/index.html';
const TAG = process.argv[3] || 'x';
const SHOT = '/workspace/work/lv/' + TAG + '_';
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--disable-gpu', '--window-size=1200,700', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1200, height: 700, deviceScaleFactor: 1 },
  });
  const p = await b.newPage();
  p.on('console', m => { const t = m.text(); if (/Go to layout|不需要登录|加载完成/.test(t)) console.log('C:', t.slice(0, 100)); });
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });

  async function waitLayout(name, maxMs) {
    const t0 = Date.now();
    while (Date.now() - t0 < maxMs) {
      await sleep(2000);
      try {
        const cur = await p.evaluate(() => (window.xfruntime && window.xfruntime.running_layout) ? window.xfruntime.running_layout.name : null);
        if (cur === name) return cur;
      } catch (e) {}
    }
    return null;
  }

  console.log('layout1', await waitLayout('登录界面', 180000));
  await p.screenshot({ path: SHOT + 'a.png' });

  // 关掉“版本更新”公告：优先点右上角的关闭按钮实例
  const closeBtn = await p.evaluate(() => {
    const rt = window.xfruntime;
    if (!rt || !rt.types_by_index) return [];
    const out = [];
    rt.types_by_index.forEach(t => {
      if (!t || !t.instances || !/关闭|公告|更新/.test(t.name)) return;
      t.instances.forEach(i => {
        if (i.isDestroyed || !i.bbox) return;
        const cx = (i.bbox.left + i.bbox.right) / 2, cy = (i.bbox.top + i.bbox.bottom) / 2;
        out.push({ n: t.name, x: Math.round(cx), y: Math.round(cy), v: i.visible !== false, l: i.layer && i.layer.name, lv: i.layer && i.layer.visible });
      });
    });
    return out;
  });
  console.log('CLOSE', JSON.stringify(closeBtn).slice(0, 600));
  const cls = closeBtn.filter(b2 => b2.v && b2.lv !== false && b2.lv !== 0 && b2.x > 800).sort((a, b2) => a.y - b2.y)[0];
  if (cls) { await p.mouse.click(cls.x, cls.y); console.log('close at', cls.x, cls.y); }
  else { await p.mouse.click(1040, 136); console.log('close fallback 1040,136'); }
  await sleep(1200);
  await p.screenshot({ path: SHOT + 'b.png' });

  const btns = await p.evaluate(() => {
    const rt = window.xfruntime;
    const out = [];
    rt.types_by_index.forEach(t => {
      if (!t || !t.instances) return;
      if (!/登录|开始|进入/.test(t.name)) return;
      t.instances.forEach(i => {
        if (i.isDestroyed || !i.bbox) return;
        out.push({ n: t.name, x: Math.round(i.bbox.left + (i.bbox.right - i.bbox.left) / 2), y: Math.round(i.bbox.top + (i.bbox.bottom - i.bbox.top) / 2), v: i.visible !== false, l: i.layer && i.layer.name, lv: i.layer && i.layer.visible });
      });
    });
    return out;
  });
  console.log('BTNS', JSON.stringify(btns).slice(0, 800));

  const target = btns.find(b2 => b2.n === '账号登录按钮' && b2.v && b2.lv !== false && b2.lv !== 0)
    || btns.find(b2 => /账号登录/.test(b2.n)) || null;
  if (target) {
    await p.mouse.click(target.x, target.y);
    console.log('click login at', target.x, target.y);
  } else {
    await p.mouse.click(808, 533);
    console.log('fallback click 808,533');
  }
  await sleep(2500);
  await p.screenshot({ path: SHOT + 'c.png' });

  const l2 = await waitLayout('我的家园', 120000);
  console.log('layout2', l2);
  await p.screenshot({ path: SHOT + 'home.png' });

  await p.mouse.click(514, 633);
  await sleep(3500);
  await p.screenshot({ path: SHOT + 'mall.png' });

  const dump = await p.evaluate(() => {
    const rt = window.xfruntime;
    const names = ['商城背景框', '商品名称', '价格', '商品价格数字', '商品总价格数字', '货币符号', '购买按钮', '页数按钮'];
    const res = { layout: rt.running_layout && rt.running_layout.name, items: {} };
    rt.types_by_index.forEach(t => {
      if (!t || names.indexOf(t.name) < 0 || !t.instances) return;
      const arr = t.instances.filter(i => !i.isDestroyed && i.visible !== false);
      if (!arr.length) return;
      res.items[t.name] = arr.map(i => [Math.round(i.x * 100) / 100, Math.round(i.y * 100) / 100]);
    });
    return res;
  });
  console.log('DUMP', JSON.stringify(dump));
  await b.close();
})();
