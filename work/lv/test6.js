const puppeteer = require('puppeteer-core');
const fs = require('fs');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = process.argv[2] || 'http://127.0.0.1:8085/index.html';
const TAG = process.argv[3] || 'b';
const SHOT = '/workspace/work/lv/' + TAG + '_';
const OUT = '/workspace/work/lv/' + TAG + '_my.json';
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--disable-gpu', '--window-size=1200,700', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1200, height: 700, deviceScaleFactor: 1 },
  });
  const p = await b.newPage();
  p.on('pageerror', e => console.log('PAGEERR:', String(e).slice(0, 200)));
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });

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

  const dump = async (label) => {
    const d = await p.evaluate(() => {
      const rt = window.xfruntime;
      const names = ['圣域描述', '圣域技能描述', '圣域名', '圣域技能名'];
      const out = { layout: rt.running_layout && rt.running_layout.name, items: [] };
      rt.types_by_index.forEach(t => {
        if (!t || names.indexOf(t.name) < 0 || !t.instances) return;
        t.instances.forEach(i => {
          if (i.isDestroyed) return;
          out.items.push({
            n: t.name, x: Math.round(i.x * 100) / 100, y: Math.round(i.y * 100) / 100,
            w: Math.round(i.width * 100) / 100, h: Math.round(i.height * 100) / 100,
            v: i.visible !== false, ly: i.layer && i.layer.name,
            fs: (i.style && i.style.$style && i.style.$style[3]) || null,
            pre: !!i.__tqX, wid: !!i.__tqWidened
          });
        });
      });
      return out;
    });
    console.log(label, JSON.stringify(d));
  };

  // 关公告
  if (!await waitLayout('登录界面', 180000)) { console.log('no login'); await b.close(); return; }
  await sleep(3000);
  for (let i = 0; i < 12; i++) {
    const close = await p.evaluate(() => {
      const rt = window.xfruntime; const out = [];
      if (!rt || !rt.types_by_index) return out;
      rt.types_by_index.forEach(t => {
        if (!t || !t.instances || !/关闭/.test(t.name)) return;
        t.instances.forEach(i => {
          if (i.isDestroyed || !i.bbox) return;
          out.push({ n: t.name, x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2), v: i.visible !== false, lv: i.layer && i.layer.visible });
        });
      });
      return out;
    });
    const cls = close.filter(x => x.v && x.lv !== false && x.lv !== 0 && x.x > 800).sort((a, c) => a.y - c.y)[0];
    if (cls) { await p.mouse.click(cls.x, cls.y); break; }
    await sleep(1000);
  }
  await sleep(1200);
  await p.mouse.click(808, 533);          // 登录
  await sleep(2500);
  if (!await waitLayout('我的家园', 150000)) { console.log('no home'); await b.close(); return; }
  await sleep(1500);

  const ent = await p.evaluate(() => {
    const rt = window.xfruntime; let best = null;
    rt.types_by_index.forEach(t => {
      if (!t || !t.instances || t.name !== '装备秘境UI') return;
      t.instances.forEach(i => {
        if (i.isDestroyed || !i.bbox || i.visible === false) return;
        best = { x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2) };
      });
    });
    return best;
  });
  console.log('ENTRY', JSON.stringify(ent));
  await p.mouse.click(ent ? ent.x : 340, ent ? ent.y : 60);
  await sleep(4000);
  await p.screenshot({ path: SHOT + 'my1.png' });
  const all = await p.evaluate(() => {
    const rt = window.xfruntime; const out = [];
    rt.types_by_index.forEach(t => {
      if (!t || !t.instances) return;
      t.instances.forEach(i => {
        if (i.isDestroyed || !i.bbox || i.visible === false) return;
        if (i.layer && (i.layer.visible === false || i.layer.visible === 0)) return;
        out.push([t.name, Math.round((i.bbox.left + i.bbox.right) / 2), Math.round((i.bbox.top + i.bbox.bottom) / 2)]);
      });
    });
    return out;
  });
  console.log('ALL1', JSON.stringify(all).slice(0, 2000));
  const shop = await p.evaluate(() => {
    const rt = window.xfruntime; let best = null;
    rt.types_by_index.forEach(t => {
      if (!t || !t.instances || !/兑换/.test(t.name || '')) return;
      t.instances.forEach(i => {
        if (i.isDestroyed || !i.bbox || i.visible === false) return;
        if (i.layer && (i.layer.visible === false || i.layer.visible === 0)) return;
        best = { n: t.name, x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2) };
      });
    });
    return best;
  });
  console.log('SHOP', JSON.stringify(shop));
  const cand = await p.evaluate(() => {
    const rt = window.xfruntime; const out = [];
    rt.types_by_index.forEach(t => {
      if (!t || !t.instances || !/商店|结晶|兑换|秘境/.test(t.name || '')) return;
      t.instances.forEach(i => {
        if (i.isDestroyed || i.visible === false) return;
        if (i.layer && (i.layer.visible === false || i.layer.visible === 0)) return;
        out.push([t.name, i.bbox ? Math.round((i.bbox.left + i.bbox.right) / 2) : null, i.bbox ? Math.round((i.bbox.top + i.bbox.bottom) / 2) : null]);
      });
    });
    return out;
  });
  console.log('CAND', JSON.stringify(cand).slice(0, 3000));
  if (shop) await p.mouse.click(shop.x, shop.y);
  else if (cand.filter(c => c[1] > 800 && c[2] > 480).length) { const c = cand.filter(c => c[1] > 800 && c[2] > 480).sort((a, b) => (b[2] || 0) - (a[2] || 0))[0]; console.log('CLICK', JSON.stringify(c)); await p.mouse.click(c[1], c[2]); }
  else await p.mouse.click(1037, 660);
  await sleep(3500);
  await p.screenshot({ path: SHOT + 'shop.png' });
  const d1 = await p.evaluate(() => {
    const rt = window.xfruntime; const out = {};
    const want = ['紫星结晶价格', '装备秘境兑换按钮', '装备秘境UI', '装备秘境', '紫星结晶'];
    rt.types_by_index.forEach(t => {
      if (!t || !t.instances || want.indexOf(t.name) < 0) return;
      const arr = t.instances.filter(i => !i.isDestroyed);
      if (arr.length) out[t.name] = arr.map(i => [Math.round(i.x * 100) / 100, Math.round(i.y * 100) / 100, i.visible !== false, i.layer && i.layer.name]);
    });
    return { layout: rt.running_layout && rt.running_layout.name, items: out };
  });
  console.log('MY1', JSON.stringify(d1));
  await sleep(1500);
  await p.screenshot({ path: SHOT + 'my2.png' });
  const d2 = await p.evaluate(() => {
    const rt = window.xfruntime; const out = {};
    const want = ['紫星结晶价格', '装备秘境兑换按钮', '装备秘境UI', '装备秘境', '紫星结晶'];
    rt.types_by_index.forEach(t => {
      if (!t || !t.instances || want.indexOf(t.name) < 0) return;
      const arr = t.instances.filter(i => !i.isDestroyed);
      if (arr.length) out[t.name] = arr.map(i => [Math.round(i.x * 100) / 100, Math.round(i.y * 100) / 100, i.visible !== false, i.layer && i.layer.name]);
    });
    return { layout: rt.running_layout && rt.running_layout.name, items: out };
  });
  console.log('MY2', JSON.stringify(d2));
  await b.close();
})();
