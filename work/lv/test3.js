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

  async function findBtn(re) {
    return await p.evaluate((src) => {
      const rt = window.xfruntime; if (!rt || !rt.types_by_index) return null;
      const rx = new RegExp(src);
      let best = null;
      rt.types_by_index.forEach(t => {
        if (!t || !t.instances || !rx.test(t.name)) return;
        t.instances.forEach(i => {
          if (i.isDestroyed || !i.bbox || i.visible === false) return;
          if (i.layer && (i.layer.visible === false || i.layer.visible === 0)) return;
          const cx = (i.bbox.left + i.bbox.right) / 2, cy = (i.bbox.top + i.bbox.bottom) / 2;
          if (!best || cx > best.x) best = { n: t.name, x: Math.round(cx), y: Math.round(cy) };
        });
      });
      return best;
    }, re.source);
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
    console.log(label, JSON.stringify(d));
  }

  if (!await waitLayout('登录界面', 180000)) { console.log('no login layout'); await b.close(); return; }
  const cls = await findBtn(/版本更新按钮关闭/);
  if (cls) await p.mouse.click(cls.x, cls.y); else await p.mouse.click(1030, 140);
  await sleep(1200);
  await p.mouse.click(808, 533);
  await sleep(2500);
  if (!await waitLayout('我的家园', 150000)) { console.log('no home layout'); await b.close(); return; }
  await sleep(1500);
  await p.mouse.click(514, 633);
  await sleep(3500);
  await p.screenshot({ path: SHOT + 'mall1.png' });
  await dump('商城P1');

  for (const page of ['P2', 'P3', 'P1', 'P2']) {
    const btn = await p.evaluate(() => {
      const rt = window.xfruntime;
      let arr = [];
      rt.types_by_index.forEach(t => {
        if (!t || t.name !== '页数按钮' || !t.instances) return;
        t.instances.forEach(i => {
          if (i.isDestroyed || !i.bbox || i.visible === false) return;
          arr.push({ x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2) });
        });
      });
      return arr.sort((a, b2) => a.x - b2.x);
    });
    if (!btn.length) { console.log('no page btn'); break; }
    const target = page === 'P1' ? btn[0] : btn[Math.min(1, btn.length - 1)];
    await p.mouse.click(target.x, target.y);
    await sleep(1500);
    await p.screenshot({ path: SHOT + 'mall_' + page + '.png' });
    await dump('商城' + page);
  }

  fs.writeFileSync(OUT, JSON.stringify(report, null, 1));
  await b.close();
})();
