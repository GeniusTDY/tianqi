const puppeteer = require('puppeteer-core');
const fs = require('fs');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = process.argv[2] || 'http://127.0.0.1:8083/index.html';
const TAG = process.argv[3] || 'x';
const SHOT = '/workspace/work/lv/' + TAG + '_';
const OUT = '/workspace/work/lv/' + TAG + '.json';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TYPES = ['商城背景框', '商品名称', '价格', '商品价格数字', '商品总价格数字', '货币符号', '购买按钮'];

(async () => {
  const b = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--disable-gpu', '--window-size=1200,700', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1200, height: 700, deviceScaleFactor: 1 },
  });
  const p = await b.newPage();
  p.on('pageerror', e => console.log('PAGEERR:', String(e).slice(0,200)));
  p.on('console', m => { const t = m.text(); if (/Go to layout|不需要登录/.test(t)) console.log('C:', t.slice(0, 80)); });
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  const report = { tag: TAG, steps: [] };

  async function waitLayout(name, maxMs) {
    const t0 = Date.now();
    while (Date.now() - t0 < maxMs) {
      await sleep(2000);
      try {
        const cur = await p.evaluate(() => (window.xfruntime && window.xfruntime.running_layout) ? window.xfruntime.running_layout.name : null);
        if (cur === name) return true;
      } catch (e) {}
    }
    return false;
  }
  async function dump(label) {
    const d = await p.evaluate((names) => {
      const rt = window.xfruntime;
      const res = { layout: rt.running_layout && rt.running_layout.name, items: {} };
      rt.types_by_index.forEach(t => {
        if (!t || names.indexOf(t.name) < 0 || !t.instances) return;
        const arr = t.instances.filter(i => !i.isDestroyed && i.visible !== false);
        if (!arr.length) return;
        res.items[t.name] = arr.map(i => [Math.round(i.x * 100) / 100, Math.round(i.y * 100) / 100]);
      });
      return res;
    }, TYPES);
    report.steps.push({ label, data: d });
    console.log(label, JSON.stringify(d).slice(0, 700));
  }

  if (!await waitLayout('登录界面', 180000)) { console.log('no login'); await b.close(); return; }

  await sleep(3000);
  let closeBtn = [];
  for (let k = 0; k < 12; k++) {
    closeBtn = await p.evaluate(() => {
    const rt = window.xfruntime;
    if (!rt || !rt.types_by_index) return [];
    const out = [];
    rt.types_by_index.forEach(t => {
      if (!t || !t.instances || !/关闭|公告|更新/.test(t.name)) return;
      t.instances.forEach(i => {
        if (i.isDestroyed || !i.bbox) return;
        const cx = (i.bbox.left + i.bbox.right) / 2, cy = (i.bbox.top + i.bbox.bottom) / 2;
        out.push({ n: t.name, x: Math.round(cx), y: Math.round(cy), v: i.visible !== false, lv: i.layer && i.layer.visible });
      });
    });
    return out;
    });
    if (closeBtn.length) break;
    await sleep(1000);
  }
  const cls = closeBtn.filter(x => x.v && x.lv !== false && x.lv !== 0 && x.x > 800).sort((a, c) => a.y - c.y)[0];
  console.log('CLOSE', cls ? cls.n + '@' + cls.x + ',' + cls.y : 'none');
  if (cls) await p.mouse.click(cls.x, cls.y); else await p.mouse.click(1030, 140);
  await sleep(1200);
  await p.mouse.click(808, 533);
  await sleep(2500);
  await p.screenshot({ path: SHOT + 'c.png' });

  if (!await waitLayout('我的家园', 150000)) { console.log('no home'); await b.close(); return; }
  await sleep(1500);
  await p.mouse.click(514, 633);
  await sleep(3500);
  await p.screenshot({ path: SHOT + 'mall1.png' });
  await dump('商城P1');

  for (const page of ['2', '3', '4', '1', '2', '3']) {
    const btn = await p.evaluate(() => {
      const rt = window.xfruntime; const arr = [];
      rt.types_by_index.forEach(t => {
        if (!t || t.name !== '页数按钮' || !t.instances) return;
        t.instances.forEach(i => {
          if (i.isDestroyed || !i.bbox || i.visible === false) return;
          arr.push({ x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2) });
        });
      });
      return arr.sort((a, c) => a.x - c.x);
    });
    console.log('pageBtns', JSON.stringify(btn));
    if (!btn.length) break;
    const idx = Math.max(0, Math.min(parseInt(page, 10) - 1, btn.length - 1));
    const target = btn[idx];
    await p.mouse.click(target.x, target.y);
    await sleep(1600);
    await p.screenshot({ path: SHOT + 'mall_' + page + '.png' });
    await dump('商城P' + page);
  }

  fs.writeFileSync(OUT, JSON.stringify(report, null, 1));
  await b.close();
})();
