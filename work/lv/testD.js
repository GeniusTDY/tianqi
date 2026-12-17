const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = process.argv[2] || 'http://127.0.0.1:8097/index.html';
const TAG = process.argv[3] || 'a';
const SHOT = '/workspace/work/lv/' + TAG + '_';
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
  const findClick = async (re, opt) => p.evaluate((res, o) => {
    const rt = window.xfruntime, rx = new RegExp(res); let best = null;
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances || !rx.test(t.name || '')) return;
      t.instances.forEach(i => {
        if (i.isDestroyed || !i.bbox || i.visible === false) return;
        if (i.layer && (i.layer.visible === false || i.layer.visible === 0)) return;
        best = { n: t.name, x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2) };
      });
    });
    return best;
  }, re, opt);

  if (!await waitLayout('登录界面', 180000)) { console.log('no login'); await b.close(); return; }
  await sleep(3000);
  for (let i = 0; i < 12; i++) {
    const close = await p.evaluate(() => {
      const rt = window.xfruntime; const out = [];
      (rt.types_by_index || []).forEach(t => {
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
  await p.mouse.click(808, 533);
  await sleep(2500);
  if (!await waitLayout('我的家园', 150000)) { console.log('no home'); await b.close(); return; }
  await sleep(1500);

  const ent = await findClick('^天启之塔入口UI$');
  console.log('TOWER', JSON.stringify(ent));
  await p.mouse.click(ent ? ent.x : 1124, ent ? ent.y : 190);
  await sleep(4500);
  await p.screenshot({ path: SHOT + 'tower.png' });

  const cands = await p.evaluate(() => {
    const rt = window.xfruntime, out = [];
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances || !/兑换|奖励/.test(t.name || '')) return;
      t.instances.forEach(i => {
        if (i.isDestroyed || !i.bbox || i.visible === false) return;
        if (i.layer && (i.layer.visible === false || i.layer.visible === 0)) return;
        out.push([t.name, Math.round((i.bbox.left + i.bbox.right) / 2), Math.round((i.bbox.top + i.bbox.bottom) / 2)]);
      });
    });
    return out;
  });
  console.log('CAND', JSON.stringify(cands));
  const entry = await p.evaluate(() => {
    const rt = window.xfruntime; let best = null;
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances || t.name !== '天启之塔兑换商店按钮') return;
      t.instances.forEach(i => {
        if (i.isDestroyed || !i.bbox || i.visible === false) return;
        if (i.layer && (i.layer.visible === false || i.layer.visible === 0)) return;
        best = { n: t.name, x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2) };
      });
    });
    return best;
  });
  console.log('ENTRY', JSON.stringify(entry));
  if (entry) { await p.mouse.click(entry.x, entry.y); await sleep(5000); }
  await p.screenshot({ path: SHOT + 'king.png' });

  const snap = async () => p.evaluate(() => {
    const rt = window.xfruntime; const m = {};
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances) return;
      let n = 0;
      t.instances.forEach(i => { if (!i.isDestroyed && i.visible !== false) n++; });
      if (n) m[t.name] = n;
    });
    return m;
  });
  const btns = await p.evaluate(() => {
    const rt = window.xfruntime; const out = [];
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances || t.name !== '天启之塔商店兑换') return;
      t.instances.forEach(i => { if (!i.isDestroyed && i.bbox) out.push([Math.round((i.bbox.left + i.bbox.right) / 2), Math.round((i.bbox.top + i.bbox.bottom) / 2)]); });
    });
    out.sort((a, c) => (a[1] - c[1]) || (a[0] - c[0]));
    return out;
  });
  console.log('BTNS', JSON.stringify(btns));
  for (const [x, y] of btns) {
    const before = await snap();
    await p.mouse.click(x, y);
    await sleep(900);
    const after = await snap();
    const added = Object.keys(after).filter(k => !before[k] || after[k] > before[k]);
    const removed = Object.keys(before).filter(k => !after[k] || after[k] < before[k]);
    console.log('CLICK', x, y, 'ADD', JSON.stringify(added), 'DEL', JSON.stringify(removed));
    if (added.length) {
      await p.screenshot({ path: SHOT + 'c' + x + '_' + y + '.png' });
      for (let k = 0; k < 3; k++) {
        const d = await p.evaluate(() => {
          const rt = window.xfruntime; let b = null;
          (rt.types_by_index || []).forEach(t => {
            if (!t || !t.instances || !/^(确定|关闭|取消|关闭信息栏)$/.test(t.name)) return;
            t.instances.forEach(i => { if (i.isDestroyed || !i.bbox || i.visible === false) return; b = { x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2) }; });
          });
          return b;
        });
        if (!d) break;
        await p.mouse.click(d.x, d.y); await sleep(600);
      }
    }
  }
  await b.close();
})();
