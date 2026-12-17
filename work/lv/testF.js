const puppeteer = require('puppeteer-core');
const CHROME = '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome';
const URL = process.argv[2] || 'http://127.0.0.1:8097/index.html';
const TAG = process.argv[3] || 'f';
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
  p.on('console', m => { const t = m.text(); if (t.indexOf('[TQ]') === 0) console.log('CONSOLE', t.slice(0, 160)); });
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

  const ent = await p.evaluate(() => {
    const rt = window.xfruntime; let best = null;
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances || t.name !== '天启之塔入口UI') return;
      t.instances.forEach(i => {
        if (i.isDestroyed || !i.bbox || i.visible === false) return;
        best = { x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2) };
      });
    });
    return best;
  });
  await p.mouse.click(ent ? ent.x : 1124, ent ? ent.y : 190);
  await sleep(4500);

  const entry = await p.evaluate(() => {
    const rt = window.xfruntime; let best = null;
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances || t.name !== '天启之塔兑换商店按钮') return;
      t.instances.forEach(i => {
        if (i.isDestroyed || !i.bbox || i.visible === false) return;
        if (i.layer && (i.layer.visible === false || i.layer.visible === 0)) return;
        best = { x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2) };
      });
    });
    return best;
  });
  console.log('ENTRY', JSON.stringify(entry));
  if (entry) { await p.mouse.click(entry.x, entry.y); await sleep(5000); }
  await p.screenshot({ path: SHOT + 'king.png' });

  // 数组内容 + 全局变量
  const arr = await p.evaluate(() => {
    const rt = window.xfruntime; const out = { vars: {}, arrays: {} };
    ['天启之塔商店刷新', '天启之塔商店刷新2', '天启之塔商店兑换指针', '交互事件', '天启之塔层数指针'].forEach(n => {
      const v = rt.varsByName && rt.varsByName[n];
      out.vars[n] = v ? v.data : null;
    });
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances) return;
      if (t.name !== '天启之塔商店货架' && t.name !== '天启之塔商店珍稀货架') return;
      t.instances.forEach(i => {
        if (i.isDestroyed) return;
        const a = i.arr || i.array || null;
        const rec = { keys: Object.keys(i).filter(k => /arr|data|width|height/i.test(k)).slice(0, 8) };
        if (a) {
          rec.width = a.width; rec.height = a.height;
          const rows = [];
          for (let y = 0; y < Math.min(a.height || 0, 14); y++) {
            const r = [];
            for (let x = 0; x < Math.min(a.width || 0, 5); x++) {
              const v = a.data && a.data[y] && a.data[y][x];
              r.push(v === undefined || v === null ? null : v);
            }
            rows.push(r);
          }
          rec.rows = rows;
        }
        out.arrays[t.name + '#' + i.uid] = rec;
      });
    });
    return out;
  });
  console.log('ARR', JSON.stringify(arr));

  const btns = await p.evaluate(() => {
    const rt = window.xfruntime; const out = [];
    (rt.types_by_index || []).forEach(t => {
      if (!t || !t.instances || t.name !== '天启之塔商店兑换') return;
      t.instances.forEach(i => {
        if (i.isDestroyed || !i.bbox) return;
        out.push({
          x: Math.round((i.bbox.left + i.bbox.right) / 2), y: Math.round((i.bbox.top + i.bbox.bottom) / 2),
          iv: (i.instance_vars || []).map(v => (v && v.data !== undefined) ? v.data : v), v: i.visible !== false,
        });
      });
    });
    return out.sort((a, c) => (a.y - c.y) || (a.x - c.x));
  });
  console.log('BTNS', JSON.stringify(btns));

  const results = [];
  for (const bt of btns) {
    if (bt.v === false) { results.push({ at: [bt.x, bt.y], iv: bt.iv, skip: 'hidden' }); continue; }
    await p.mouse.click(bt.x, bt.y);
    await sleep(900);
    const dlg = await p.evaluate(() => {
      const rt = window.xfruntime; const out = [];
      (rt.types_by_index || []).forEach(t => {
        if (!t || !t.instances) return;
        if (!/^通知|^确定|^取消/.test(t.name || '')) return;
        t.instances.forEach(i => {
          if (i.isDestroyed || i.visible === false) return;
          if (i.layer && (i.layer.visible === false || i.layer.visible === 0)) return;
          let txt = '';
          try { txt = (typeof i.getText === 'function' && i.getText()) || i.value || ''; } catch (e) {}
          out.push({ n: t.name, t: String(txt).slice(0, 80), x: i.bbox ? Math.round((i.bbox.left + i.bbox.right) / 2) : 0, y: i.bbox ? Math.round((i.bbox.top + i.bbox.bottom) / 2) : 0 });
        });
      });
      return out;
    });
    results.push({ at: [bt.x, bt.y], iv: bt.iv, dlg });
    // 关掉确认框
    const cancel = dlg.find(d => /取消|关闭/.test(d.n));
    if (cancel) { await p.mouse.click(cancel.x, cancel.y); await sleep(700); }
    else {
      const conf = dlg.find(d => /^通知界面确定/.test(d.n));
      if (conf) { await p.mouse.click(conf.x, conf.y); await sleep(700); }
    }
  }
  console.log('RESULT', JSON.stringify(results));
  await p.screenshot({ path: SHOT + 'end.png' });
  await b.close();
})();
