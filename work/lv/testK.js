const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = process.argv[2] || 'http://127.0.0.1:8097/index.html';
const TAG = process.argv[3] || 'k';
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--disable-gpu', '--window-size=1200,700', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1200, height: 700, deviceScaleFactor: 1 },
  });
  const p = await b.newPage();
  p.on('pageerror', e => console.log('PAGEERR:', String(e).slice(0, 160)));
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  const waitLayout = async (name, maxMs) => {
    const t0 = Date.now();
    while (Date.now() - t0 < maxMs) {
      await sleep(2000);
      try { const cur = await p.evaluate(() => (window.xfruntime && window.xfruntime.running_layout) ? window.xfruntime.running_layout.name : null); if (cur === name) return true; } catch (e) {}
    }
    return false;
  };
  if (!await waitLayout('登录界面', 180000)) { console.log('no login'); await b.close(); return; }
  await sleep(3000);
  for (let i = 0; i < 12; i++) {
    const close = await p.evaluate(() => {
      const rt = window.xfruntime; const out = [];
      (rt.types_by_index || []).forEach(t => {
        if (!t || !t.instances || !/关闭/.test(t.name)) return;
        t.instances.forEach(i => { if (i.isDestroyed || !i.bbox) return; out.push({ x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2), v: i.visible !== false, lv: i.layer && i.layer.visible }); });
      });
      return out;
    });
    const cls = close.filter(x => x.v && x.lv !== false && x.lv !== 0 && x.x > 800).sort((a, c) => a.y - c.y)[0];
    if (cls) { await p.mouse.click(cls.x, cls.y); break; }
    await sleep(1000);
  }
  await sleep(1200);
  await p.mouse.click(808, 533);
  await sleep(2500);
  if (!await waitLayout('我的家园', 150000)) { console.log('no home'); await b.close(); return; }
  await sleep(1500);
  const ent = await p.evaluate(() => {
    const rt = window.xfruntime; let best = null;
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances || t.name !== '天启之塔入口UI') return;
      t.instances.forEach(i => { if (i.isDestroyed || !i.bbox || i.visible === false) return; best = { x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2) }; });
    });
    return best;
  });
  await p.mouse.click(ent ? ent.x : 1124, ent ? ent.y : 190);
  await sleep(4500);
  const entry = await p.evaluate(() => {
    const rt = window.xfruntime; let best = null;
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances || t.name !== '天启之塔兑换商店按钮') return;
      t.instances.forEach(i => { if (i.isDestroyed || !i.bbox || i.visible === false) return; if (i.layer && (i.layer.visible === false || i.layer.visible === 0)) return; best = { x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2) }; });
    });
    return best;
  });
  if (entry) { await p.mouse.click(entry.x, entry.y); await sleep(5000); }

  // 背包 909 结构
  const bag = await p.evaluate(() => {
    const rt = window.xfruntime; const out = {};
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances) return;
      if (t.name !== '背包物品数组') return;
      t.instances.forEach(i => {
        if (i.isDestroyed) return;
        const cols = {};
        Object.keys(i.arr || {}).forEach(k => {
          const c = i.arr[k];
          cols[k] = Array.isArray(c) ? c.slice(0, 8) : String(c).slice(0, 20);
        });
        out['bag#' + i.uid] = cols;
      });
    });
    return out;
  });
  console.log('BAG', JSON.stringify(bag));

  const inject = await p.evaluate(() => {
    const rt = window.xfruntime; let res = null;
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances || t.name !== '背包物品数组') return;
      t.instances.forEach(i => {
        if (i.isDestroyed) return;
        const a = i.arr;
        if (!a || !a[0]) return;
        const names = a[0], cnts = a[1];
        let found = -1;
        Object.keys(names).forEach(k => { if (names[k] === '暗星碎晶') found = +k; });
        if (found < 0) {
          found = names.length;
          names[found] = '暗星碎晶';
          cnts[found] = 1000;
        } else {
          cnts[found] = 1000;
        }
        res = { row: found, name: names[found], count: cnts[found], h: names.length - 1 };
      });
    });
    return res;
  });
  console.log('INJECT', JSON.stringify(inject));

  const snap = () => p.evaluate(() => {
    const rt = window.xfruntime; const out = { bagDark: null, stock: [], incub: null };
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances) return;
      if (t.name === '背包物品数组') t.instances.forEach(i => {
        if (i.isDestroyed) return;
        const a = i.arr; if (!a) return;
        Object.keys(a[0] || {}).forEach(k => { if (a[0][k] === '暗星碎晶') out.bagDark = a[1][k]; });
      });
      if (t.name === '天启之塔商店珍稀货架') t.instances.forEach(i => {
        if (i.isDestroyed) return;
        out.stock = (i.arr[4] || []).slice(0, 6);
        out.qty = (i.arr[1] || []).slice(0, 6);
      });
    });
    return out;
  });

  const clickBtn = async (cardNo) => {
    const bt = await p.evaluate((c) => {
      const rt = window.xfruntime; let best = null;
      (rt.types_by_index || []).forEach(t => {
        if (!t || !t.instances || t.name !== '天启之塔商店兑换') return;
        t.instances.forEach(i => {
          if (i.isDestroyed || !i.bbox || i.visible === false) return;
          const iv = (i.instance_vars || []).map(v => (v && v.data !== undefined) ? v.data : v);
          if (iv[1] === c) best = { x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2) };
        });
      });
      return best;
    }, cardNo);
    if (!bt) return null;
    await p.mouse.click(bt.x, bt.y);
    await sleep(900);
    const ok = await p.evaluate(() => {
      const rt = window.xfruntime; let best = null;
      (rt.types_by_index || []).forEach(t => {
        if (!t || !t.instances || t.name !== '通知界面确定') return;
        t.instances.forEach(i => { if (i.isDestroyed || i.visible === false || !i.bbox) return; if (i.layer && (i.layer.visible === false || i.layer.visible === 0)) return; best = { x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2) }; });
      });
      return best;
    });
    if (!ok) return { dlg: false };
    await p.mouse.click(ok.x, ok.y);
    await sleep(1200);
    return { dlg: true };
  };

  console.log('BEFORE', JSON.stringify(await snap()));
  console.log('BUY1', JSON.stringify(await clickBtn(10)));
  console.log('AFTER1', JSON.stringify(await snap()));
  console.log('BUY2', JSON.stringify(await clickBtn(10)));
  console.log('AFTER2', JSON.stringify(await snap()));
  await p.screenshot({ path: '/workspace/work/lv/' + TAG + '_buy.png' });
  await b.close();
})();
